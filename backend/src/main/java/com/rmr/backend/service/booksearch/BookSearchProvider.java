package com.rmr.backend.service.booksearch;

import java.time.Duration;
import java.util.List;

/** 書籍検索プロバイダの共通インターフェース。 */
public interface BookSearchProvider {

    List<BookSearchResult> search(String query, BookSearchContext context);

    /** 書名と著者が一致する本を、巻の候補として返す。対応しないプロバイダは空を返す。 */
    default List<BookSearchResult> searchVolumes(String title, String author, Duration budget) {
        return List.of();
    }
}
