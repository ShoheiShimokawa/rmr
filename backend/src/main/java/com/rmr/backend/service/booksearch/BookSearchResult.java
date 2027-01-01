package com.rmr.backend.service.booksearch;

import java.util.List;

/**
 * プロバイダ非依存の本の検索結果。
 *
 * @param provider     取得元プロバイダ名 (例: "GOOGLE_BOOKS")
 * @param sourceId     プロバイダ内でのID
 * @param isbn         ISBN-13。取得できない場合はnull
 * @param title        タイトル
 * @param titleKana    タイトルの読み(カタカナ)
 * @param author       著者(先頭1名)
 * @param authorKana   著者の読み(カタカナ)
 * @param description  概要
 * @param thumbnail    サムネイル画像URL
 * @param publishedDate 出版日
 * @param genre        プロバイダ固有のジャンル/カテゴリ文字列
 * @param language     ISO 639-1言語コード
 * @param volume       巻次(例: "上")。取得できない場合はnull
 * @param comic        漫画版と判定できた場合はtrue
 * @param editionLabels 版の種類(例: "児童向け")。判定できない場合は空
 * @param magazine     雑誌と判定できた場合はtrue
 * @param subtitle     副題。無い場合はnull
 * @param authors      著者全員の氏名。分からない場合は空
 */
public record BookSearchResult(
        String provider,
        String sourceId,
        String isbn,
        String title,
        String titleKana,
        String author,
        String authorKana,
        String description,
        String thumbnail,
        String publishedDate,
        String genre,
        String language,
        String volume,
        boolean comic,
        List<String> editionLabels,
        boolean magazine,
        String subtitle,
        List<String> authors) {

    /** 版の種類と副題を持たず、雑誌ではない検索結果を作る。 */
    public BookSearchResult(String provider, String sourceId, String isbn, String title, String titleKana,
            String author, String authorKana, String description, String thumbnail, String publishedDate,
            String genre, String language, String volume, boolean comic) {
        this(provider, sourceId, isbn, title, titleKana, author, authorKana,
                description, thumbnail, publishedDate, genre, language, volume, comic, List.of(),
                false, null, author == null ? List.of() : List.of(author));
    }

    /** 巻の情報を持たず、漫画版ではない検索結果を作る。 */
    public BookSearchResult(String provider, String sourceId, String isbn, String title, String titleKana,
            String author, String authorKana, String description, String thumbnail, String publishedDate,
            String genre, String language) {
        this(provider, sourceId, isbn, title, titleKana, author, authorKana,
                description, thumbnail, publishedDate, genre, language, null, false);
    }

    /** サムネイルだけを差し替えた新しいインスタンスを返す(書影補完で使用)。 */
    public BookSearchResult withThumbnail(String newThumbnail) {
        return new BookSearchResult(provider, sourceId, isbn, title, titleKana, author, authorKana,
                description, newThumbnail, publishedDate, genre, language, volume, comic, editionLabels,
                magazine, subtitle, authors);
    }

    /** 巻次だけを差し替えた新しいインスタンスを返す。 */
    public BookSearchResult withVolume(String newVolume) {
        return new BookSearchResult(provider, sourceId, isbn, title, titleKana, author, authorKana,
                description, thumbnail, publishedDate, genre, language, newVolume, comic, editionLabels,
                magazine, subtitle, authors);
    }

    /** 概要だけを差し替えた新しいインスタンスを返す(内容紹介の補完で使用)。 */
    public BookSearchResult withDescription(String newDescription) {
        return new BookSearchResult(provider, sourceId, isbn, title, titleKana, author, authorKana,
                newDescription, thumbnail, publishedDate, genre, language, volume, comic, editionLabels,
                magazine, subtitle, authors);
    }
}
