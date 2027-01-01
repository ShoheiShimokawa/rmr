package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/** 書名・版の表示・シリーズ名・児童書の分類から、版の種類を判定する。 */
final class EditionClassifier {

    static final String TRIAL = "お試し版";
    static final String CHILDREN = "児童向け";
    static final String MOVIE_COVER = "映画カバー";
    static final String COLLECTORS = "愛蔵版";
    static final String NEW_BINDING = "新装版";

    private static final Pattern TRIAL_TEXT = Pattern.compile(
            "(?:お試し|おためし)(?:版|読み)|(?:試し|ためし)読み|試読版|無料(?:お試し|おためし)");
    private static final Pattern CHILDREN_TEXT = Pattern.compile(
            "(?:つばさ|青い鳥|みらい|ジュニア|少年|ポプラポケット|フォア|偕成社|KK)文庫|ポプラキミノベル"
                    + "|10歳までに読みたい|(?:児童|こども|子ども|子供|ジュニア)(?:向け)?版");
    private static final Pattern CHILDREN_SERIES = Pattern.compile("少年少女|児童文庫|児童文学(?:館|全集)");
    private static final Pattern MOVIE_COVER_TEXT =
            Pattern.compile("映画化?(?:版|記念|公開記念)?(?:特別|限定)?(?:カバー|タイアップ)");
    private static final Pattern COLLECTORS_TEXT = Pattern.compile("愛蔵版");
    private static final Pattern NEW_BINDING_TEXT = Pattern.compile("新装(?:改訂|増補)?版");
    private static final Pattern WHITESPACE = Pattern.compile("[\\s\\p{Z}]+");

    private EditionClassifier() {
    }

    /**
     * 当てはまる版の種類を返す。無ければ空。
     *
     * @param titles   書名と副題
     * @param editions 版の表示
     * @param series   シリーズ名
     * @param juvenile 情報提供元の分類が児童書ならtrue
     */
    static List<String> classify(List<String> titles, List<String> editions, List<String> series, boolean juvenile) {
        List<String> seriesTexts = normalize(series.stream());
        List<String> texts = normalize(Stream.of(titles, editions, series).flatMap(List::stream));
        List<String> labels = new ArrayList<>();
        if (matches(TRIAL_TEXT, texts)) {
            labels.add(TRIAL);
        }
        if (juvenile || matches(CHILDREN_TEXT, texts) || matches(CHILDREN_SERIES, seriesTexts)) {
            labels.add(CHILDREN);
        }
        if (matches(MOVIE_COVER_TEXT, texts)) {
            labels.add(MOVIE_COVER);
        }
        if (matches(COLLECTORS_TEXT, texts)) {
            labels.add(COLLECTORS);
        }
        if (matches(NEW_BINDING_TEXT, texts)) {
            labels.add(NEW_BINDING);
        }
        return List.copyOf(labels);
    }

    /** Google Booksのカテゴリが児童書であればtrue。 */
    static boolean isJuvenileCategory(String category) {
        return "Juvenile Fiction".equalsIgnoreCase(category) || "Juvenile Nonfiction".equalsIgnoreCase(category);
    }

    private static List<String> normalize(Stream<String> texts) {
        return texts.filter(Objects::nonNull)
                .map(text -> Normalizer.normalize(text, Normalizer.Form.NFKC))
                .map(text -> WHITESPACE.matcher(text).replaceAll(""))
                .toList();
    }

    private static boolean matches(Pattern pattern, List<String> texts) {
        return texts.stream().anyMatch(text -> pattern.matcher(text).find());
    }
}
