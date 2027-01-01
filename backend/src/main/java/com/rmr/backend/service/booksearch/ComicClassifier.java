package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/** 書誌の分類と担当表記から、漫画版かどうかを判定する。 */
final class ComicClassifier {

    private static final String COMIC_NDC = "726.1";
    private static final String COMIC_CATEGORY = "Comics & Graphic Novels";
    private static final Pattern STATEMENT_SEPARATOR = Pattern.compile("[,;、/]");
    private static final String ROLE = "(?:漫画|まんが|マンガ|劇画|作画|コミック)";
    /** 氏名の後ろに置かれた役割語、または "漫画:" のように前に置かれた役割語。 */
    private static final Pattern COMIC_ROLE = Pattern.compile(
            "(?:^|[\\s\\[(〔・])" + ROLE + "[\\])〕]?\\s*$|^\\s*[\\[(〔]?" + ROLE + "\\s*[\\])〕:・]");

    /** 書名にある漫画の版やレーベルの表記。 */
    private static final Pattern COMIC_TITLE = Pattern.compile(
            "コミックス(?=$|[\\s)\\]】〉》・:]|版|DIGITAL)"
                    + "|[(\\[【〈《][^()\\[\\]【】〈〉《》]*(?:コミックス?|COMICS?)(?:版|\\s*DIGITAL)?[)\\]】〉》]"
                    + "|(?:コミック|漫画|まんが|マンガ)版"
                    + "|THE COMIC(?![A-Z])",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern COMIC_SERIES = Pattern.compile("コミック|COMIC", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOVEL = Pattern.compile("小説|ノベライズ");

    private ComicClassifier() {
    }

    /** 書名かシリーズ名に漫画の表記があればtrue。小説版の表記があればfalse。nullの要素は無視する。 */
    static boolean fromLabels(List<String> titles, List<String> seriesTitles) {
        List<String> normalizedTitles = normalizeAll(titles);
        List<String> normalizedSeries = normalizeAll(seriesTitles);
        if (Stream.concat(normalizedTitles.stream(), normalizedSeries.stream())
                .anyMatch(text -> NOVEL.matcher(text).find())) {
            return false;
        }
        return normalizedTitles.stream().anyMatch(title -> COMIC_TITLE.matcher(title).find())
                || normalizedSeries.stream().anyMatch(series -> COMIC_SERIES.matcher(series).find());
    }

    private static List<String> normalizeAll(List<String> texts) {
        return texts.stream()
                .filter(Objects::nonNull)
                .map(text -> Normalizer.normalize(text, Normalizer.Form.NFKC))
                .toList();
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
