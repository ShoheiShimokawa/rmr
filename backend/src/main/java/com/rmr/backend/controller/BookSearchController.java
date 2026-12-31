package com.rmr.backend.controller;

import java.util.List;
import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rmr.backend.model.Book;
import com.rmr.backend.service.BookService;
import com.rmr.backend.service.booksearch.BookSearchContext;
import com.rmr.backend.service.booksearch.BookSearchOrchestrator;
import com.rmr.backend.service.booksearch.BookSearchResult;

import lombok.RequiredArgsConstructor;

/** 本の検索エンドポイント。{@link BookSearchOrchestrator}に委譲する。 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/books")
public class BookSearchController {

    private final BookSearchOrchestrator orchestrator;
    private final BookService bookService;

    @GetMapping
    public Map<String, List<BookSearchResult>> searchBooks(
            @RequestParam String query,
            @RequestParam(required = false) String country,
            @RequestParam(required = false) String langRestrict) {
        List<BookSearchResult> results = orchestrator.search(query, new BookSearchContext(langRestrict, country));
        return Map.of("items", results);
    }

    /** 指定の本と同じ作品のほかの巻を返す。 */
    @GetMapping("/volumes")
    public Map<String, List<BookSearchResult>> otherVolumes(
            @RequestParam String title,
            @RequestParam(required = false) String author,
            @RequestParam(required = false) String isbn,
            @RequestParam(required = false) String id) {
        return Map.of("items", orchestrator.otherVolumes(title, author, isbn, id));
    }

    /** RMRに登録済みの本のタイトル・著者から予測変換候補を返す(外部APIは呼ばない)。 */
    @GetMapping("/suggest")
    public Map<String, List<Book.Suggestion>> suggestBooks(@RequestParam String query) {
        return Map.of("items", bookService.suggest(query));
    }
}
