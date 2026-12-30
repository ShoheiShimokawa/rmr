package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.util.List;
import java.util.regex.Pattern;

/** 書誌の分類と担当表記から、漫画版かどうかを判定する。 */
final class ComicClassifier {

    private static final String COMIC_NDC = "726.1";
    private static final String COMIC_CATEGORY = "Comics & Graphic Novels";
    private static final Pattern STATEMENT_SEPARATOR = Pattern.compile("[,;、/]");
    private static final String ROLE = "(?:漫画|まんが|マンガ|劇画|作画|コミック)";
    /** 氏名の後ろに置かれた役割語、または "漫画:" のように前に置かれた役割語。 */
    private static final Pattern COMIC_ROLE = Pattern.compile(
            "(?:^|[\\s\\[(〔・])" + ROLE + "[\\])〕]?\\s*$|^\\s*[\\[(〔]?" + ROLE + "\\s*[\\])〕:・]");

    private ComicClassifier() {
    }

    /** NDC分類記号が漫画であるか、責任表示に漫画の担当があればtrue。 */
    static boolean fromNdl(String ndc, List<String> statements) {
        if (ndc != null && COMIC_NDC.equals(ndc.trim())) {
            return true;
        }
        return statements.stream()
                .map(statement -> Normalizer.normalize(statement, Normalizer.Form.NFKC))
                .flatMap(STATEMENT_SEPARATOR::splitAsStream)
                .anyMatch(segment -> COMIC_ROLE.matcher(segment.trim()).find());
    }

    /** Google Booksのカテゴリが漫画であればtrue。 */
    static boolean fromGoogleCategory(String category) {
        return COMIC_CATEGORY.equalsIgnoreCase(category);
    }
}
