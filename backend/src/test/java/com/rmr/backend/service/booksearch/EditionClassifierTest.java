package com.rmr.backend.service.booksearch;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import org.junit.jupiter.api.Test;

class EditionClassifierTest {

    private static List<String> ofTitle(String title) {
        return EditionClassifier.classify(List.of(title), List.of(), List.of(), false);
    }

    @Test
    void readsLabelsFromTitle() {
        assertEquals(List.of("映画カバー"), ofTitle("見本の物語 映画化記念カバー版"));
        assertEquals(List.of("愛蔵版"), ofTitle("見本の物語(愛蔵版)"));
        assertEquals(List.of("児童向け", "新装版"), ofTitle("見本の物語 こども版 新装版"));
    }

    @Test
    void marksTrialEditions() {
        assertEquals(List.of("お試し版"), ofTitle("見本の物語 【お試し版】"));
        assertEquals(List.of("お試し版"), ofTitle("見本の物語 試し読み"));
        assertEquals(List.of("お試し版"), ofTitle("見本の物語 : 無料お試し"));
        assertEquals(List.of("お試し版"), EditionClassifier.classify(
                List.of("見本の物語"), List.of("お試し版"), List.of(), false));
        assertEquals(List.of(), ofTitle("お試し結婚の物語"));
    }

    @Test
    void readsLabelsFromSeriesAndEdition() {
        assertEquals(List.of("児童向け"), EditionClassifier.classify(
                List.of("見本の物語"), List.of(), List.of("角川つばさ文庫 ; Aあ1-1"), false));
        assertEquals(List.of("児童向け", "新装版"), EditionClassifier.classify(
                List.of("見本の物語"), List.of("新装版"), List.of("講談社青い鳥文庫"), false));
    }

    @Test
    void marksJuvenileClassification() {
        assertEquals(List.of("児童向け"),
                EditionClassifier.classify(List.of("見本の物語"), List.of(), List.of(), true));
    }

    @Test
    void leavesUnmarkedWithoutClues() {
        assertEquals(List.of(), ofTitle("見本の物語"));
        assertEquals(List.of(), ofTitle("少年少女の見本"));
        assertEquals(List.of(), ofTitle("映画の見方"));
    }
}
