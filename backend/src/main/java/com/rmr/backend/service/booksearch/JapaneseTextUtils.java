package com.rmr.backend.service.booksearch;

/** 文字列に含まれる日本語の文字（ひらがな・カタカナ・漢字・半角カナ）の種類を判定する。 */
public final class JapaneseTextUtils {

    private JapaneseTextUtils() {
    }

    public static boolean containsJapanese(String text) {
        if (text == null) {
            return false;
        }
        return text.codePoints().anyMatch(JapaneseTextUtils::isJapaneseCodePoint);
    }

    /** 漢字を含み、ひらがなとカタカナを含まなければtrue。 */
    public static boolean containsKanjiWithoutKana(String text) {
        return text != null
                && text.codePoints().anyMatch(JapaneseTextUtils::isKanji)
                && text.codePoints().noneMatch(JapaneseTextUtils::isKana);
    }

    private static boolean isJapaneseCodePoint(int cp) {
        return isKana(cp) || isKanji(cp);
    }

    private static boolean isKana(int cp) {
        return (cp >= 0x3040 && cp <= 0x309F)   // ひらがな
                || (cp >= 0x30A0 && cp <= 0x30FF)   // カタカナ
                || (cp >= 0xFF66 && cp <= 0xFF9D);  // 半角カナ
    }

    private static boolean isKanji(int cp) {
        return cp >= 0x4E00 && cp <= 0x9FFF;   // CJK統合漢字
    }
}
