package com.rmr.backend.service.booksearch;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

class ComicClassifierTest {

    @Test
    void detectsComicByNdc() {
        assertTrue(ComicClassifier.fromNdl("726.1", List.of()));
        assertFalse(ComicClassifier.fromNdl("726.101", List.of()));
        assertFalse(ComicClassifier.fromNdl("913.6", List.of()));
        assertFalse(ComicClassifier.fromNdl(null, List.of()));
    }

    @Test
    void detectsComicByRoleInStatement() {
        assertTrue(ComicClassifier.fromNdl(null, List.of("森見登美彦 原作 ; 見本花子 漫画")));
        assertTrue(ComicClassifier.fromNdl(null, List.of("森見登美彦 原作", "見本花子 [作画]")));
        assertTrue(ComicClassifier.fromNdl(null, List.of("漫画:見本花子")));
        assertTrue(ComicClassifier.fromNdl(null, List.of("見本花子 まんが")));
    }

    @Test
    void ignoresRoleWordsThatArePartOfAName() {
        assertFalse(ComicClassifier.fromNdl("913.6", List.of("森見登美彦 著")));
        assertFalse(ComicClassifier.fromNdl("913.6", List.of("日本漫画家協会 編")));
    }

    @Test
    void detectsComicByTitleAndSeriesLabels() {
        assertTrue(ComicClassifier.fromLabels(List.of("星の旅 1 (見本コミックス)"), List.of()));
        assertTrue(ComicClassifier.fromLabels(List.of("星の旅 コミック版"), List.of()));
        assertTrue(ComicClassifier.fromLabels(List.of("星の旅"), List.of("見本コミックス・エース")));
        assertTrue(ComicClassifier.fromLabels(List.of("星の旅"), List.of("SAMPLE COMICS")));
        assertFalse(ComicClassifier.fromLabels(List.of("アメリカン・コミックスの歴史"), List.of()));
        assertFalse(ComicClassifier.fromLabels(List.of("小説 星の旅"), List.of("見本コミックス")));
        assertFalse(ComicClassifier.fromLabels(List.of("星の旅"), List.of("見本文庫")));
    }

    @Test
    void detectsMagazineByIssueInTitle() {
        assertTrue(MagazineClassifier.fromTitles(List.of("月刊見本 2024年5月号")));
        assertTrue(MagazineClassifier.fromTitles(List.of("見本 ５・６月合併号")));
        assertFalse(MagazineClassifier.fromTitles(List.of("5月の風")));
        assertFalse(MagazineClassifier.fromTitles(List.of("星の旅")));
    }

    @Test
    void detectsComicByGoogleCategory() {
        assertTrue(ComicClassifier.fromGoogleCategory("Comics & Graphic Novels"));
        assertFalse(ComicClassifier.fromGoogleCategory("Fiction"));
        assertFalse(ComicClassifier.fromGoogleCategory(null));
    }
}
