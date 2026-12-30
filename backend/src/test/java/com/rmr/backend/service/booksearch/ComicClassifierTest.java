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
    void detectsComicByGoogleCategory() {
        assertTrue(ComicClassifier.fromGoogleCategory("Comics & Graphic Novels"));
        assertFalse(ComicClassifier.fromGoogleCategory("Fiction"));
        assertFalse(ComicClassifier.fromGoogleCategory(null));
    }
}
