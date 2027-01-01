package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClientException;

/**
 * クエリを正規化してGoogle Booksを検索し、結果が空または失敗した場合のみNDLサーチにフォールバックする。
 * 結果は言語と地域の指定ごとにキャッシュする。
 *
 * <p>言語の指定が日本語で、クエリが漢字を含みかなを含まず、Google Booksの結果に日本語の本が半分未満のときは、
 * クエリに「小説」を足してGoogle Booksにもう一度だけ問い合わせ、クエリの言葉を書名か著者名に含む日本語の本を、
 * 元の結果の後ろに加える。
 *
 * <p>NDLサーチの結果には openBD(書影・内容紹介) と Google Books Dynamic Links(書影) を並列に問い合わせて補完する。
 * 上下巻や続き物に抜けがあれば、上位の作品に限って同じ書名・著者で問い合わせ直し、足りない巻を加える。
 */
@Service
public class BookSearchOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(BookSearchOrchestrator.class);
    private static final int CACHE_MAX_ENTRIES = 500;
    private static final Duration CACHE_TTL = Duration.ofMinutes(10);
    private static final Duration VOLUME_CACHE_TTL = Duration.ofHours(6);

    private static final String NOVEL_KEYWORD = "小説";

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
    private final long googleBudgetMillis;
    private final ResultCache cache = new ResultCache();

    public BookSearchOrchestrator(
            @Qualifier("ndlSearchProvider") BookSearchProvider ndlProvider,
            @Qualifier("googleBooksProvider") BookSearchProvider googleBooksProvider,
            OpenBdClient openBdClient,
            GoogleBooksCoverClient googleBooksCoverClient,
            @Qualifier("applicationTaskExecutor") Executor executor,
            @Value("${booksearch.google-time-budget-ms}") long googleBudgetMillis) {
        this.ndlProvider = ndlProvider;
        this.googleBooksProvider = googleBooksProvider;
        this.openBdClient = openBdClient;
        this.googleBooksCoverClient = googleBooksCoverClient;
        this.executor = executor;
        this.googleBudgetMillis = googleBudgetMillis;
    }

    public List<BookSearchResult> search(String rawQuery, BookSearchContext context) {
        String query = normalize(rawQuery);
        String key = String.join("\n",
                String.valueOf(context == null ? null : context.languageHint()),
                String.valueOf(context == null ? null : context.countryHint()),
                query);
        List<BookSearchResult> cached = cache.get(key);
        if (cached != null) {
            return cached;
        }
        List<BookSearchResult> results = searchGoogle(query, context);
        if (results.isEmpty()) {
            results = enrich(completeVolumes(safeSearch(ndlProvider, query, context)));
        }
        if (!results.isEmpty()) {
            cache.put(key, results, CACHE_TTL);
        }
        return results;
    }

    /** Google Booksを検索し、日本語の本が足りなければ、もう一度だけ、半分の時間予算で問い合わせて補う。 */
    private List<BookSearchResult> searchGoogle(String query, BookSearchContext context) {
        List<BookSearchResult> results = searchGoogleWithin(googleBudgetMillis, query, context);
        if (results.isEmpty() || isMostlyJapanese(results) || !canSupplement(query, context)) {
            return results;
        }
        List<BookSearchResult> candidates =
                searchGoogleWithin(googleBudgetMillis / 2, query + " " + NOVEL_KEYWORD, context);
        return Stream.concat(results.stream(), japaneseMatches(query, results, candidates).stream()).toList();
    }

    /** 時間内に応答が無い場合や失敗した場合は空を返す。 */
    private List<BookSearchResult> searchGoogleWithin(long budgetMillis, String query, BookSearchContext context) {
        return CompletableFuture.supplyAsync(() -> safeSearch(googleBooksProvider, query, context), executor)
                .completeOnTimeout(List.of(), budgetMillis, TimeUnit.MILLISECONDS)
                .exceptionally(e -> {
                    log.warn("Google Books search failed unexpectedly", e);
                    return List.of();
                })
                .join();
    }

    /** 中国語の本と区別が付きにくい、かなを含まない漢字のクエリを、日本語を指定して検索していればtrue。 */
    private static boolean canSupplement(String query, BookSearchContext context) {
        return context != null
                && "ja".equalsIgnoreCase(context.languageHint())
                && JapaneseTextUtils.containsKanjiWithoutKana(query)
                && !query.contains(NOVEL_KEYWORD);
    }

    /** 候補のうち、元の結果に無く、クエリの言葉をすべて書名か著者名に含む日本語の本。 */
    private static List<BookSearchResult> japaneseMatches(
            String query, List<BookSearchResult> results, List<BookSearchResult> candidates) {
        List<String> words = Stream.of(query.split("\\s+"))
                .map(BookMatchKeys::normalize)
                .filter(word -> !word.isEmpty())
                .toList();
        Set<String> knownIds = new HashSet<>();
        results.forEach(result -> knownIds.add(result.sourceId()));
        return candidates.stream()
                .filter(candidate -> "ja".equals(candidate.language()))
                .filter(candidate -> {
                    String title = BookMatchKeys.normalize(candidate.title());
                    String author = BookMatchKeys.normalize(candidate.author());
                    return words.stream().allMatch(word -> title.contains(word) || author.contains(word));
                })
                .filter(candidate -> knownIds.add(candidate.sourceId()))
                .toList();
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
        volumeCache.put(key, others, VOLUME_CACHE_TTL);
        return others;
    }

    /** 抜けのある作品の巻を、その作品の最初の本の後ろに加える。 */
    private List<BookSearchResult> completeVolumes(List<BookSearchResult> results) {
        List<SeriesVolumes.Gap> gaps = SeriesVolumes.findGaps(results, MAX_COMPLETED_WORKS);
        if (gaps.isEmpty()) {
            return results;
        }
        long deadline = System.nanoTime() + COMPLETION_BUDGET.toNanos();
        Map<Integer, List<BookSearchResult>> additions = new HashMap<>();
        for (SeriesVolumes.Gap gap : gaps) {
            long remaining = deadline - System.nanoTime();
            List<BookSearchResult> candidates = remaining > 0
                    ? lookupVolumes(gap.queryTitle(), gap.author(), Duration.ofNanos(remaining))
                    : null;
            if (candidates != null) {
                additions.put(gap.firstIndex(), SeriesVolumes.missingVolumes(gap, candidates, MAX_ADDED_PER_WORK));
            }
        }
        List<BookSearchResult> completed = new ArrayList<>(results.size());
        for (int i = 0; i < results.size(); i++) {
            completed.add(results.get(i));
            completed.addAll(additions.getOrDefault(i, List.of()));
        }
        return completed;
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
            volumeCache.put(key, found, VOLUME_CACHE_TTL);
            return found;
        } catch (RestClientException e) {
            log.warn("book volume lookup failed", e);
            return null;
        }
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
