package com.rmr.backend.service.booksearch;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

class SeriesVolumesTest {

    static BookSearchResult book(String id, String title, String author, String volume, boolean comic) {
        return new BookSearchResult("NDL_SEARCH", id, null, title, null, author, null,
                null, null, "2004", null, "ja", volume, comic);
    }

    private static List<String> ids(List<BookSearchResult> books) {
        return books.stream().map(BookSearchResult::sourceId).toList();
    }

    @Test
    void volumeIsReadFromTitleOrVolumeField() {
        assertEquals(SeriesVolumes.parse("物語 下", null).volumes(), SeriesVolumes.parse("物語", "下").volumes());
        assertEquals("物語", SeriesVolumes.parse("物語 (2)", null).title());
        assertTrue(SeriesVolumes.parse("1Q84", null).volumes().isEmpty());
    }

    @Test
    void onlyLastVolumeOfPairIsFilledWithSameAuthorAndSameKind() {
        List<SeriesVolumes.Gap> gaps = SeriesVolumes.findGaps(List.of(book("lower", "物語", "著者甲", "下", false)), 3);

        List<BookSearchResult> added = SeriesVolumes.missingVolumes(gaps.get(0), List.of(
                book("lower2", "物語", "著者甲", "下", false),
                book("other-author", "物語", "著者乙", "上", false),
                book("comic", "物語", "著者甲", "上", true),
                book("other-title", "物語の続き", "著者甲", "上", false),
                book("upper", "物語 上", "著者甲", null, false)), 10);

        assertEquals(List.of("upper"), ids(added));
    }

    @Test
    void skippedNumbersAreFilledInOrder() {
        List<SeriesVolumes.Gap> gaps = SeriesVolumes.findGaps(List.of(
                book("2", "物語", "著者甲", "2", false),
                book("4", "物語", "著者甲", "4", false)), 3);

        List<BookSearchResult> added = SeriesVolumes.missingVolumes(gaps.get(0), List.of(
                book("3", "物語", "著者甲", "3", false),
                book("1", "物語", "著者甲", "1", false),
                book("4b", "物語", "著者甲", "4", false)), 10);

        assertEquals(List.of("1", "3"), ids(added));
    }

    @Test
    void completeSetsHaveNoGap() {
        assertTrue(SeriesVolumes.findGaps(List.of(
                book("u", "物語", "著者甲", "上", false),
                book("l", "物語", "著者甲", "下", false),
                book("1", "続き物", "著者甲", "1", false),
                book("2", "続き物", "著者甲", "2", false),
                book("s", "単巻", "著者甲", null, false)), 3).isEmpty());
    }

    @Test
    void otherVolumesExcludeCurrentAndFollowItsKind() {
        List<BookSearchResult> candidates = List.of(
                book("lower", "物語", "著者甲", "下", false),
                book("upper", "物語", "著者甲", "上", false),
                book("comic", "物語", "著者甲", "上", true));

        assertEquals(List.of("upper"),
                ids(SeriesVolumes.otherVolumes("物語", "著者甲", null, "lower", candidates, 30)));
    }

    @Test
    void otherVolumesAreEmptyWhenKindIsUnknown() {
        List<BookSearchResult> candidates = List.of(
                book("upper", "物語", "著者甲", "上", false),
                book("comic", "物語", "著者甲", "上", true));

        assertTrue(SeriesVolumes.otherVolumes("物語 下", "著者甲", null, "unknown", candidates, 30).isEmpty());
    }
}
