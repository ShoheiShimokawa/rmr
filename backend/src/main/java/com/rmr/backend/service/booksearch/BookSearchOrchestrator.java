package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClientException;

/**
 * クエリを正規化し、日本語クエリはNDLサーチ、それ以外はGoogle Booksを優先して検索する。
 * 優先プロバイダの結果が空または失敗した場合のみ、もう一方にフォールバックする。
 * 結果はキャッシュし、Google Booksの結果は言語と地域の指定ごとに分ける。
 *
 * <p>日本語クエリでは、NDLサーチが一定時間(hedge delay)内に返らない場合にGoogle Booksを並行して開始し、
 * Google Booksの結果が日本語の本を半分以上含んでいれば、NDLサーチを待たずに返し、
 * 後から届いたNDLサーチの結果は次の検索のためにキャッシュする。日本語の本が少なければ、
 * NDLサーチを時間予算まで待つ。
 * NDLサーチの結果には openBD(書影・内容紹介) と Google Books Dynamic Links(書影) を並列に問い合わせて補完し、
 * NDLサーチの結果のキャッシュは、Google Booksの結果より長い期限を持つ。
 *
 * <p>NDLサーチの結果で上下巻や続き物に抜けがあれば、上位の作品に限って同じ書名・著者で問い合わせ直し、
 * 足りない巻を加える。
 */
@Service
public class BookSearchOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(BookSearchOrchestrator.class);
    private static final int CACHE_MAX_ENTRIES = 500;
    private static final Duration CACHE_TTL = Duration.ofHours(6);
    private static final Duration FALLBACK_CACHE_TTL = Duration.ofMinutes(10);

    private static final int MAX_COMPLETED_WORKS = 3;
    private static final int MAX_ADDED_PER_WORK = 10;
    private static final Duration COMPLETION_BUDGET = Duration.ofSeconds(3);
    private static final int MAX_OTHER_VOLUMES = 30;
    private static final Duration OTHER_VOLUMES_BUDGET = Duration.ofSeconds(5);
    private static final int MAX_TITLE_LENGTH = 200;
    private static final int MAX_AUTHOR_LENGTH = 100;

    private final ResultCache volumeCache = new ResultCache();
    private final BookSearchProvider ndlProvider;
    private final BookSearchProvider googleBooksProvider;
    private final OpenBdClient openBdClient;
    private final GoogleBooksCoverClient googleBooksCoverClient;
    private final Executor executor;
    private final long hedgeDelayMillis;
    private final ResultCache cache = new ResultCache();

    public BookSearchOrchestrator(
            @Qualifier("ndlSearchProvider") BookSearchProvider ndlProvider,
            @Qualifier("googleBooksProvider") BookSearchProvider googleBooksProvider,
            OpenBdClient openBdClient,
            GoogleBooksCoverClient googleBooksCoverClient,
            @Qualifier("applicationTaskExecutor") Executor executor,
            @Value("${booksearch.hedge-delay-ms}") long hedgeDelayMillis) {
        this.ndlProvider = ndlProvider;
        this.googleBooksProvider = googleBooksProvider;
        this.openBdClient = openBdClient;
        this.googleBooksCoverClient = googleBooksCoverClient;
        this.executor = executor;
        this.hedgeDelayMillis = hedgeDelayMillis;
    }

    public List<BookSearchResult> search(String rawQuery, BookSearchContext context) {
        String query = normalize(rawQuery);
        String ndlKey = String.join("\n", "ndl", query);
        String googleKey = String.join("\n", "google",
                String.valueOf(context == null ? null : context.languageHint()),
                String.valueOf(context == null ? null : context.countryHint()),
                query);
        if (!shouldPreferNdl(query, context)) {
            List<BookSearchResult> cached = cache.get(googleKey);
            if (cached != null) {
                return cached;
            }
            List<BookSearchResult> results = safeSearch(googleBooksProvider, query, context);
            if (!results.isEmpty()) {
                cache.put(googleKey, results, FALLBACK_CACHE_TTL);
                return results;
            }
            results = safeSearch(ndlProvider, query, context);
            if (!results.isEmpty()) {
                results = enrich(completeVolumes(results).results());
            }
            return results;
        }

        List<BookSearchResult> cached = cache.get(ndlKey);
        if (cached == null) {
            cached = cache.get(googleKey);
        }
        if (cached != null) {
            return cached;
        }

        CompletableFuture<List<BookSearchResult>> ndlFuture = searchAsync(ndlProvider, query, context);
        CompletableFuture<List<BookSearchResult>> googleFuture = null;
        List<BookSearchResult> ndlResults = awaitUpTo(ndlFuture, hedgeDelayMillis);
        if (ndlResults == null) {
            googleFuture = searchAsync(googleBooksProvider, query, context);
            CompletableFuture.anyOf(ndlFuture, googleFuture).join();
            if (!ndlFuture.isDone() && isMostlyJapanese(googleFuture.join())) {
                List<BookSearchResult> googleResults = googleFuture.join();
                cache.put(googleKey, googleResults, FALLBACK_CACHE_TTL);
                cacheWhenReady(ndlKey, ndlFuture);
                return googleResults;
            }
            ndlResults = ndlFuture.join();
        }

        if (!ndlResults.isEmpty()) {
            return completeAndCache(ndlKey, ndlResults);
        }
        List<BookSearchResult> googleResults = googleFuture != null
                ? googleFuture.join()
                : safeSearch(googleBooksProvider, query, context);
        if (!googleResults.isEmpty()) {
            cache.put(googleKey, googleResults, FALLBACK_CACHE_TTL);
        }
        return googleResults;
    }

    /** NDLサーチの結果に足りない巻と書影を補い、キャッシュに入れて返す。 */
    private List<BookSearchResult> completeAndCache(String key, List<BookSearchResult> ndlResults) {
        Completion completion = completeVolumes(ndlResults);
        List<BookSearchResult> enriched = enrich(completion.results());
        cache.put(key, enriched, completion.succeeded() ? CACHE_TTL : FALLBACK_CACHE_TTL);
        return enriched;
    }

    /** 応答を返した後に届くNDLサーチの結果を、キャッシュに入れる。 */
    private void cacheWhenReady(String key, CompletableFuture<List<BookSearchResult>> ndlFuture) {
        // 補完は共有のexecutorの完了を待つため、別のスレッドプールで実行する
        ndlFuture.thenAcceptAsync(results -> {
            if (!results.isEmpty()) {
                completeAndCache(key, results);
            }
        }).exceptionally(e -> {
            log.warn("book search cache update failed", e);
            return null;
        });
    }

    /** 日本語の本が半分以上を占めていればtrue。 */
    private static boolean isMostlyJapanese(List<BookSearchResult> results) {
        return !results.isEmpty()
                && results.stream().filter(result -> "ja".equals(result.language())).count() * 2 >= results.size();
    }

    /** 指定の本と同じ作品のほかの巻を、巻順で返す。見つからない場合や問い合わせの失敗時は空。 */
    public List<BookSearchResult> otherVolumes(String rawTitle, String rawAuthor, String isbn, String sourceId) {
        if (!StringUtils.hasText(rawTitle) || !StringUtils.hasText(rawAuthor)
                || rawTitle.length() > MAX_TITLE_LENGTH || rawAuthor.length() > MAX_AUTHOR_LENGTH) {
            return List.of();
        }
        String title = normalize(rawTitle);
        String author = normalize(rawAuthor);
        if (!JapaneseTextUtils.containsJapanese(title)) {
            return List.of();
        }
        String isbnValue = StringUtils.hasText(isbn) ? isbn : null;
        String idValue = StringUtils.hasText(sourceId) ? sourceId : null;
        String key = String.join("\n", "others", title, author,
                String.valueOf(isbnValue), String.valueOf(idValue));
        List<BookSearchResult> cached = volumeCache.get(key);
        if (cached != null) {
            return cached;
        }
        List<BookSearchResult> candidates =
                lookupVolumes(SeriesVolumes.queryTitle(title), author, OTHER_VOLUMES_BUDGET);
        if (candidates == null) {
            return List.of();
        }
        List<BookSearchResult> others = enrich(SeriesVolumes
                .otherVolumes(title, author, isbnValue, idValue, candidates, MAX_OTHER_VOLUMES)
                .stream()
                .map(SeriesVolumes::labelVolume)
                .toList());
        volumeCache.put(key, others, CACHE_TTL);
        return others;
    }

    /** 抜けのある作品の巻を、その作品の最初の本の後ろに加える。 */
    private Completion completeVolumes(List<BookSearchResult> results) {
        List<SeriesVolumes.Gap> gaps = SeriesVolumes.findGaps(results, MAX_COMPLETED_WORKS);
        if (gaps.isEmpty()) {
            return new Completion(results, true);
        }
        long deadline = System.nanoTime() + COMPLETION_BUDGET.toNanos();
        boolean succeeded = true;
        Map<Integer, List<BookSearchResult>> additions = new HashMap<>();
        for (SeriesVolumes.Gap gap : gaps) {
            long remaining = deadline - System.nanoTime();
            List<BookSearchResult> candidates = remaining > 0
                    ? lookupVolumes(gap.queryTitle(), gap.author(), Duration.ofNanos(remaining))
                    : null;
            if (candidates == null) {
                succeeded = false;
                continue;
            }
            additions.put(gap.firstIndex(), SeriesVolumes.missingVolumes(gap, candidates, MAX_ADDED_PER_WORK));
        }
        List<BookSearchResult> completed = new ArrayList<>(results.size());
        for (int i = 0; i < results.size(); i++) {
            completed.add(results.get(i));
            completed.addAll(additions.getOrDefault(i, List.of()));
        }
        return new Completion(completed, succeeded);
    }

    /** 巻の候補を問い合わせる。失敗した場合はnull。 */
    private List<BookSearchResult> lookupVolumes(String title, String author, Duration budget) {
        String key = String.join("\n", "candidates", title, author);
        List<BookSearchResult> cached = volumeCache.get(key);
        if (cached != null) {
            return cached;
        }
        try {
            List<BookSearchResult> found = ndlProvider.searchVolumes(title, author, budget);
            volumeCache.put(key, found, CACHE_TTL);
            return found;
        } catch (RestClientException e) {
            log.warn("book volume lookup failed", e);
            return null;
        }
    }

    private record Completion(List<BookSearchResult> results, boolean succeeded) {
    }

    private CompletableFuture<List<BookSearchResult>> searchAsync(
            BookSearchProvider provider, String query, BookSearchContext context) {
        return CompletableFuture.supplyAsync(() -> safeSearch(provider, query, context), executor)
                .exceptionally(e -> {
                    log.warn("book search provider failed unexpectedly: {}", provider.getClass().getSimpleName(), e);
                    return List.of();
                });
    }

    /** 指定時間だけ完了を待つ。時間内に完了しなければnullを返し、処理自体は継続させる。 */
    private List<BookSearchResult> awaitUpTo(CompletableFuture<List<BookSearchResult>> future, long millis) {
        try {
            return future.get(millis, TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            return null;
        } catch (ExecutionException e) {
            return List.of();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return List.of();
        }
    }

    /** クエリ文字列に日本語が含まれるかを最優先のシグナルとし、次点でlanguageHintを見る。 */
    private boolean shouldPreferNdl(String query, BookSearchContext context) {
        if (JapaneseTextUtils.containsJapanese(query)) {
            return true;
        }
        return context != null && "ja".equalsIgnoreCase(context.languageHint());
    }

    /** HTTPレベルの例外(タイムアウト・接続失敗等)を吸収し、検索全体を失敗させない。 */
    private List<BookSearchResult> safeSearch(BookSearchProvider provider, String query, BookSearchContext context) {
        try {
            List<BookSearchResult> results = provider.search(query, context);
            return results != null ? results : List.of();
        } catch (RestClientException e) {
            log.warn("book search provider failed: {}", provider.getClass().getSimpleName(), e);
            return List.of();
        }
    }

    /** ISBNをまとめて openBD と Google Books に並列に問い合わせ、書影は openBD を優先、内容紹介は openBD で補完する。 */
    private List<BookSearchResult> enrich(List<BookSearchResult> results) {
        List<String> isbns = results.stream()
                .filter(result -> result.thumbnail() == null || result.description() == null)
                .map(BookSearchResult::isbn)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (isbns.isEmpty()) {
            return results;
        }

        CompletableFuture<Map<String, OpenBdClient.OpenBdBook>> openBdFuture =
                CompletableFuture.supplyAsync(() -> safeFetch(() -> openBdClient.fetchBooks(isbns), "openBD"), executor);
        CompletableFuture<Map<String, String>> googleFuture =
                CompletableFuture.supplyAsync(() -> safeFetch(() -> googleBooksCoverClient.fetchThumbnails(isbns), "Google Books"), executor);

        Map<String, String> thumbnails = new HashMap<>(googleFuture.join());
        Map<String, String> descriptions = new HashMap<>();
        openBdFuture.join().forEach((isbn, book) -> {
            if (book.cover() != null) {
                thumbnails.put(isbn, book.cover());
            }
            if (book.description() != null) {
                descriptions.put(isbn, book.description());
            }
        });
        if (thumbnails.isEmpty() && descriptions.isEmpty()) {
            return results;
        }

        List<BookSearchResult> enriched = new ArrayList<>(results.size());
        for (BookSearchResult result : results) {
            BookSearchResult updated = result;
            if (result.isbn() != null) {
                if (updated.thumbnail() == null && thumbnails.containsKey(result.isbn())) {
                    updated = updated.withThumbnail(thumbnails.get(result.isbn()));
                }
                if (updated.description() == null && descriptions.containsKey(result.isbn())) {
                    updated = updated.withDescription(descriptions.get(result.isbn()));
                }
            }
            enriched.add(updated);
        }
        return enriched;
    }

    private <T> Map<String, T> safeFetch(Supplier<Map<String, T>> source, String sourceName) {
        try {
            Map<String, T> fetched = source.get();
            return fetched != null ? fetched : Map.of();
        } catch (RestClientException e) {
            log.warn("{} lookup failed", sourceName, e);
            return Map.of();
        }
    }

    /** 全角/半角の表記ゆれを吸収するためNFKC正規化する。 */
    private String normalize(String query) {
        if (!StringUtils.hasText(query)) {
            return query;
        }
        return Normalizer.normalize(query, Normalizer.Form.NFKC);
    }

    /** 正規化クエリをキーとする、有効期限付きのLRUキャッシュ。 */
    private static final class ResultCache {
        private record Entry(List<BookSearchResult> results, long expiresAt) {
        }

        private final Map<String, Entry> entries = new LinkedHashMap<>(64, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Entry> eldest) {
                return size() > CACHE_MAX_ENTRIES;
            }
        };

        synchronized List<BookSearchResult> get(String key) {
            Entry entry = entries.get(key);
            if (entry == null) {
                return null;
            }
            if (System.nanoTime() > entry.expiresAt()) {
                entries.remove(key);
                return null;
            }
            return entry.results();
        }

        synchronized void put(String key, List<BookSearchResult> results, Duration ttl) {
            entries.put(key, new Entry(List.copyOf(results), System.nanoTime() + ttl.toNanos()));
        }
    }
}
