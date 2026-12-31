package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.util.StringUtils;

/**
 * 読書記録・検索結果に含まれる本を同一視するための正規化キーを組み立てる。
 * ISBNがあればISBNで、無ければ正規化したタイトル+著者で束ねる。
 */
public final class BookMatchKeys {

    private static final Pattern NORMALIZE_STRIP = Pattern.compile("[\\s\\p{P}\\p{S}]+");

    private static final Pattern BRACKETED = Pattern
            .compile("[(\\[【〔〈《<]([^()\\[\\]【】〔〕〈〉《》<>]*)[)\\]】〕〉》>]");
    private static final Pattern EDITION_LABEL = Pattern
            .compile("(文庫|新書|選書|ブックス|(?i:books)|単行本|文庫版|新装版|新版|改訂版|増補版)\\s*$");
    private static final Pattern COMIC_LABEL = Pattern.compile("漫画|まんが|マンガ|コミック");

    private BookMatchKeys() {
    }

    /** {@link #titleAuthorKey}から、書名の括弧書きのレーベル名・版の表記を除いたキー。タイトルが無ければnullを返す。 */
    public static String workKey(String title, String author) {
        if (!StringUtils.hasText(title)) {
            return null;
        }
        String nfkc = Normalizer.normalize(title, Normalizer.Form.NFKC);
        String stripped = BRACKETED.matcher(nfkc).replaceAll(match -> {
            String content = match.group(1);
            boolean label = EDITION_LABEL.matcher(content).find() && !COMIC_LABEL.matcher(content).find();
            return label ? "" : Matcher.quoteReplacement(match.group());
        });
        return titleAuthorKey(normalize(stripped).isEmpty() ? title : stripped, author);
    }

    /** 全角/半角の表記ゆれを吸収し、記号・空白を除いて小文字化する。 */
    public static String normalize(String text) {
        if (!StringUtils.hasText(text)) {
            return "";
        }
        String nfkc = Normalizer.normalize(text, Normalizer.Form.NFKC);
        return NORMALIZE_STRIP.matcher(nfkc).replaceAll("").toLowerCase();
    }

    /** ISBNを束ねるキー。ISBNが無ければnullを返す。 */
    public static String isbnKey(String isbn) {
        if (!StringUtils.hasText(isbn)) {
            return null;
        }
        return "isbn:" + isbn.trim();
    }

    /** タイトル+著者を束ねるキー。タイトルが無ければnullを返す。 */
    public static String titleAuthorKey(String title, String author) {
        String normalizedTitle = normalize(title);
        if (normalizedTitle.isEmpty()) {
            return null;
        }
        return "ta:" + normalizedTitle + "|" + normalize(author);
    }
}
