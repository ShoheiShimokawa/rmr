package com.rmr.backend.service.booksearch;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTimeout;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.web.client.RestClientException;

import com.rmr.backend.service.booksearch.OpenBdClient.OpenBdBook;

class BookSearchOrchestratorTest {

    private static final BookSearchResult NDL_RESULT = new BookSearchResult(
            "NDL_SEARCH", "ndl-1", "9784101010014", "吾輩は猫である", "ワガハイハネコデアル",
            "夏目漱石", "ナツメソウセキ", null, null, "1905", null, "ja");

    private static final BookSearchResult GOOGLE_RESULT = new BookSearchResult(
            "GOOGLE_BOOKS", "google-1", "9780439708180", "Harry Potter", null,
            "J.K. Rowling", null, "desc", "https://example.com/thumb.jpg", "1997", "Fiction", "en");

    private static final BookSearchResult GOOGLE_JAPANESE_RESULT = new BookSearchResult(
            "GOOGLE_BOOKS", "google-2", "9784101010021", "坊っちゃん", null,
            "夏目漱石", null, null, null, "1906", null, "ja");

    private static final BookSearchContext JAPANESE = new BookSearchContext("ja", "JP");

    private static BookSearchResult googleBook(String id, String title, String author, String language) {
        return new BookSearchResult("GOOGLE_BOOKS", id, null, title, null, author, null, null, null, null, null, language);
    }

    private BookSearchProvider ndlProvider;
    private BookSearchProvider googleBooksProvider;
    private OpenBdClient openBdClient;
    private GoogleBooksCoverClient googleBooksCoverClient;
    private BookSearchOrchestrator orchestrator;

    private void setUp() {
        setUp(Runnable::run, 2000);
    }

    private void setUp(Executor executor, long googleBudgetMillis) {
        ndlProvider = mock(BookSearchProvider.class);
        googleBooksProvider = mock(BookSearchProvider.class);
        openBdClient = mock(OpenBdClient.class);
        googleBooksCoverClient = mock(GoogleBooksCoverClient.class);
        orchestrator = new BookSearchOrchestrator(ndlProvider, googleBooksProvider, openBdClient, googleBooksCoverClient, executor, googleBudgetMillis);
    }

    @ParameterizedTest
    @CsvSource({"夏目漱石, ", "夏目漱石, ja", "natsume soseki, ja", "Harry Potter, en"})
    void googleBooksResultIsReturnedWithoutCallingNdl(String query, String languageHint) {
        setUp();
        when(googleBooksProvider.search(anyString(), any())).thenReturn(List.of(GOOGLE_JAPANESE_RESULT));

        List<BookSearchResult> results = orchestrator.search(query, new BookSearchContext(languageHint, null));

        assertEquals(List.of(GOOGLE_JAPANESE_RESULT), results);
        verify(ndlProvider, never()).search(anyString(), any());
        // Google Books採用時は書影補完を行わない
        verify(openBdClient, never()).fetchBooks(anyList());
        verify(googleBooksCoverClient, never()).fetchThumbnails(anyList());
    }

    @Test
    void englishQueryPrefersGoogleBooksAndDoesNotCallNdl() {
        setUp();
        when(googleBooksProvider.search(anyString(), any())).thenReturn(List.of(GOOGLE_RESULT));

        List<BookSearchResult> results = orchestrator.search("Harry Potter", new BookSearchContext(null, null));

        assertEquals(1, results.size());
        assertEquals("GOOGLE_BOOKS", results.get(0).provider());
        verify(ndlProvider, never()).search(anyString(), any());
    }

    @Test
    void fallsBackToNdlWhenGoogleBooksEmptyAndEnrichesWithThumbnail() {
        setUp();
        when(googleBooksProvider.search(anyString(), any())).thenReturn(List.of());
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT));
        when(openBdClient.fetchBooks(List.of("9784101010014")))
                .thenReturn(Map.of("9784101010014", new OpenBdBook("https://cover.openbd.jp/9784101010014.jpg", null)));

        List<BookSearchResult> results = orchestrator.search("Harry Potter", new BookSearchContext(null, null));

        assertEquals(1, results.size());
        assertEquals("NDL_SEARCH", results.get(0).provider());
        assertEquals("https://cover.openbd.jp/9784101010014.jpg", results.get(0).thumbnail());
    }

    @Test
    void googleBooksFailureFallsBackToNdl() {
        setUp();
        when(googleBooksProvider.search(anyString(), any())).thenThrow(new RestClientException("429"));
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT));

        List<BookSearchResult> results = orchestrator.search("夏目漱石", new BookSearchContext("ja", "JP"));

        assertEquals(1, results.size());
        assertEquals("NDL_SEARCH", results.get(0).provider());
    }

    @Test
    void coverLookupFailuresStillReturnSearchResultsWithoutThumbnail() {
        setUp();
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT));
        when(openBdClient.fetchBooks(anyList())).thenThrow(new RestClientException("timeout"));
        when(googleBooksCoverClient.fetchThumbnails(anyList())).thenThrow(new RestClientException("timeout"));

        List<BookSearchResult> results = orchestrator.search("夏目漱石", new BookSearchContext(null, null));

        assertEquals(1, results.size());
        assertEquals(null, results.get(0).thumbnail());
    }

    @Test
    void openBdCoverTakesPrecedenceOverGoogleAndBothSourcesAreQueriedOnce() {
        setUp();
        BookSearchResult second = new BookSearchResult(
                "NDL_SEARCH", "ndl-2", "9784103048718", "こころ", null, "夏目漱石", null, null, null, "1914", null, "ja");
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT, second));
        when(openBdClient.fetchBooks(List.of("9784101010014", "9784103048718")))
                .thenReturn(Map.of("9784101010014", new OpenBdBook("https://cover.openbd.jp/9784101010014.jpg", null)));
        when(googleBooksCoverClient.fetchThumbnails(List.of("9784101010014", "9784103048718")))
                .thenReturn(Map.of(
                        "9784101010014", "https://books.google.com/books/content?id=a&img=1",
                        "9784103048718", "https://books.google.com/books/content?id=x&img=1"));

        List<BookSearchResult> results = orchestrator.search("夏目漱石", new BookSearchContext(null, null));

        assertEquals("https://cover.openbd.jp/9784101010014.jpg", results.get(0).thumbnail());
        assertEquals("https://books.google.com/books/content?id=x&img=1", results.get(1).thumbnail());
        verify(openBdClient, times(1)).fetchBooks(anyList());
        verify(googleBooksCoverClient, times(1)).fetchThumbnails(anyList());
    }

    @Test
    void repeatedJapaneseQueryIsServedFromCache() {
        setUp();
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT));
        when(openBdClient.fetchBooks(anyList())).thenReturn(Map.of());
        when(googleBooksCoverClient.fetchThumbnails(anyList())).thenReturn(Map.of());

        List<BookSearchResult> first = orchestrator.search("夏目漱石", new BookSearchContext(null, null));
        List<BookSearchResult> second = orchestrator.search("夏目漱石", new BookSearchContext(null, null));

        assertEquals(first, second);
        verify(ndlProvider, times(1)).search(anyString(), any());
        verify(openBdClient, times(1)).fetchBooks(anyList());
    }

    @Test
    void openBdDescriptionFillsMissingDescriptionOnly() {
        setUp();
        BookSearchResult withDescription = new BookSearchResult(
                "NDL_SEARCH", "ndl-3", "9784103048718", "こころ", null, "夏目漱石", null, "既存の概要", null, "1914", null, "ja");
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT, withDescription));
        when(openBdClient.fetchBooks(anyList())).thenReturn(Map.of(
                "9784101010014", new OpenBdBook(null, "openBDの内容紹介"),
                "9784103048718", new OpenBdBook(null, "上書きされない紹介")));
        when(googleBooksCoverClient.fetchThumbnails(anyList())).thenReturn(Map.of());

        List<BookSearchResult> results = orchestrator.search("夏目漱石", new BookSearchContext(null, null));

        assertEquals("openBDの内容紹介", results.get(0).description());
        assertEquals("既存の概要", results.get(1).description());
        assertEquals(null, results.get(0).thumbnail());
    }

    @Test
    void unresponsiveGoogleBooksFallsBackToNdlWithinItsBudget() {
        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch release = new CountDownLatch(1);
        try {
            setUp(pool, 200);
            when(googleBooksProvider.search(anyString(), any())).thenAnswer(inv -> {
                release.await(10, TimeUnit.SECONDS);
                return List.of(GOOGLE_JAPANESE_RESULT);
            });
            when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT));

            List<BookSearchResult> results = assertTimeout(
                    Duration.ofSeconds(5), () -> orchestrator.search("夏目漱石", JAPANESE));

            assertEquals("NDL_SEARCH", results.get(0).provider());
            verify(googleBooksProvider, times(1)).search(anyString(), any());
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
    }

    @Test
    void fallbackResultIsCachedToo() {
        setUp();
        when(googleBooksProvider.search(anyString(), any())).thenReturn(List.of());
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(NDL_RESULT));

        orchestrator.search("夏目漱石", new BookSearchContext(null, null));
        orchestrator.search("夏目漱石", new BookSearchContext(null, null));

        verify(ndlProvider, times(1)).search(anyString(), any());
        verify(googleBooksProvider, times(1)).search(anyString(), any());
    }

    @Test
    void repeatedEnglishQueryIsServedFromCache() {
        setUp();
        when(googleBooksProvider.search(anyString(), any())).thenReturn(List.of(GOOGLE_RESULT));

        orchestrator.search("Harry Potter", new BookSearchContext("en", "US"));
        orchestrator.search("Harry Potter", new BookSearchContext("en", "US"));

        verify(googleBooksProvider, times(1)).search(anyString(), any());
    }

    @ParameterizedTest
    @CsvSource({"en, JP", "ja, US"})
    void cachedResultIsNotSharedWhenOnlyLanguageOrCountryDiffers(String language, String country) {
        setUp();
        BookSearchContext other = new BookSearchContext(language, country);
        when(googleBooksProvider.search("Harry Potter", other)).thenReturn(List.of(GOOGLE_RESULT));
        when(googleBooksProvider.search("Harry Potter", JAPANESE)).thenReturn(List.of(GOOGLE_JAPANESE_RESULT));

        orchestrator.search("Harry Potter", other);

        assertEquals(List.of(GOOGLE_JAPANESE_RESULT), orchestrator.search("Harry Potter", JAPANESE));
    }

    @Test
    void googleResultsAreCachedPerLanguageAndCountry() {
        setUp();
        BookSearchContext english = new BookSearchContext("en", "US");
        BookSearchContext japanese = new BookSearchContext("ja", "JP");
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search("夏目漱石", english)).thenReturn(List.of(GOOGLE_RESULT));
        when(googleBooksProvider.search("夏目漱石", japanese)).thenReturn(List.of(GOOGLE_JAPANESE_RESULT));

        orchestrator.search("夏目漱石", english);
        List<BookSearchResult> results = orchestrator.search("夏目漱石", japanese);

        assertEquals(List.of(GOOGLE_JAPANESE_RESULT), results);
    }

    @Test
    void kanjiQueryWithFewJapaneseBooksIsSupplementedOnce() {
        setUp();
        BookSearchResult chinese = googleBook("zh-1", "火花", "作者甲", "zh");
        BookSearchResult alreadyFound = googleBook("ja-1", "火花の記録", "著者一", "ja");
        BookSearchResult otherChinese = googleBook("zh-2", "点燃火花", "作者乙", "zh-CN");
        BookSearchResult added = googleBook("ja-2", "火 花(文庫)", "著者二", "ja");
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search("火花", JAPANESE)).thenReturn(List.of(chinese, alreadyFound, otherChinese));
        when(googleBooksProvider.search("火花 小説", JAPANESE)).thenReturn(List.of(
                alreadyFound,
                googleBook("ja-3", "近代小説事典", "著者三", "ja"),
                googleBook("zh-3", "火花小説集", "作者丙", "zh"),
                added));

        List<BookSearchResult> results = orchestrator.search("火花", JAPANESE);
        orchestrator.search("火花", JAPANESE);

        assertEquals(List.of(chinese, alreadyFound, otherChinese, added), results);
        verify(googleBooksProvider, times(2)).search(anyString(), any());
    }

    @Test
    void supplementMatchesEveryWordAgainstTitleOrAuthor() {
        setUp();
        BookSearchResult chinese = googleBook("zh-1", "火花", "作者甲", "zh");
        BookSearchResult added = googleBook("ja-1", "火花", "著者 一郎", "ja");
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search("火花 著者一郎", JAPANESE)).thenReturn(List.of(chinese));
        when(googleBooksProvider.search("火花 著者一郎 小説", JAPANESE)).thenReturn(List.of(
                googleBook("ja-2", "火花", "別人", "ja"), added));

        assertEquals(List.of(chinese, added), orchestrator.search("火花 著者一郎", JAPANESE));
    }

    @ParameterizedTest
    @CsvSource({
            "舟を編む, ja, zh",
            "重力ピエロ, ja, zh",
            "Harry Potter, ja, en",
            "火花 小説, ja, zh",
            "火花, zh, zh",
            "火花, en, zh",
            "火花, ja, ja",
    })
    void googleBooksIsAskedOnlyOnceWhenSupplementIsNotNeeded(String query, String languageHint, String resultLanguage) {
        setUp();
        List<BookSearchResult> found = List.of(googleBook("g-1", query, "著者", resultLanguage));
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search(anyString(), any())).thenReturn(found);

        assertEquals(found, orchestrator.search(query, new BookSearchContext(languageHint, "JP")));
        verify(googleBooksProvider, times(1)).search(anyString(), any());
    }

    @Test
    void emptyGoogleResultIsNotSupplemented() {
        setUp();
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search(anyString(), any())).thenThrow(new RestClientException("429"));

        assertTrue(orchestrator.search("火花", JAPANESE).isEmpty());
        verify(googleBooksProvider, times(1)).search(anyString(), any());
    }

    @Test
    void firstGoogleResultIsKeptWhenSupplementFails() {
        setUp();
        BookSearchResult chinese = googleBook("zh-1", "火花", "作者甲", "zh");
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search("火花", JAPANESE)).thenReturn(List.of(chinese));
        when(googleBooksProvider.search("火花 小説", JAPANESE)).thenThrow(new RestClientException("429"));

        assertEquals(List.of(chinese), orchestrator.search("火花", JAPANESE));
    }

    @Test
    void slowSupplementIsNotWaitedForBeyondItsBudget() {
        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch release = new CountDownLatch(1);
        try {
            setUp(pool, 400);
            BookSearchResult chinese = googleBook("zh-1", "火花", "作者甲", "zh");
            when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
            when(googleBooksProvider.search("火花", JAPANESE)).thenReturn(List.of(chinese));
            when(googleBooksProvider.search("火花 小説", JAPANESE)).thenAnswer(inv -> {
                release.await(10, TimeUnit.SECONDS);
                return List.of(googleBook("ja-1", "火花", "著者一", "ja"));
            });

            List<BookSearchResult> results = assertTimeout(
                    Duration.ofSeconds(5), () -> orchestrator.search("火花", JAPANESE));

            assertEquals(List.of(chinese), results);
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
    }

    @Test
    void bothProvidersEmptyReturnsEmptyList() {
        setUp();
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of());
        when(googleBooksProvider.search(anyString(), any())).thenReturn(List.of());

        List<BookSearchResult> results = orchestrator.search("該当なし", new BookSearchContext(null, null));

        assertTrue(results.isEmpty());
        verify(ndlProvider, times(1)).search(anyString(), any());
        verify(googleBooksProvider, times(1)).search(anyString(), any());
    }
}
