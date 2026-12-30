package com.rmr.backend.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rmr.backend.model.Good;
import com.rmr.backend.model.Post.BookPostCount;
import com.rmr.backend.model.Post.PostWithGoodCount;
import com.rmr.backend.model.Post.YearlyPostRecord;
import com.rmr.backend.service.GoodService;
import com.rmr.backend.service.PostService;

import lombok.AllArgsConstructor;

@RestController
@AllArgsConstructor
@RequestMapping("/api")
public class PostController {
	private final PostService service;
	private final GoodService goService;

	@GetMapping("/post")
	public List<PostWithGoodCount> getPostAll() {
		return service.getPostAll();
	}

	@GetMapping("/post/book/id")
	public List<PostWithGoodCount> findPostByBookId(@RequestParam String id, @RequestParam(required = false) String isbn) {
		return service.findByBookIdOrIsbn(id, isbn);
	}

	/** 本ごとの投稿件数。idとisbnを本の数だけ同じ順で繰り返して指定する(ISBNが無ければ空文字列)。 */
	@GetMapping("/post/book/counts")
	public List<BookPostCount> countPostsByBooks(@RequestParam MultiValueMap<String, String> params) {
		return service.countByBooks(params.getOrDefault("id", List.of()), params.getOrDefault("isbn", List.of()));
	}

	@GetMapping("/post/user")
	public List<PostWithGoodCount> getPostAllByUser(@RequestParam Integer userId) {
		return service.getPostAllByUser(userId);
	}

	@GetMapping("/post/good")
	public List<Good> getGooder(@RequestParam Integer postId) {
		return goService.getGooder(postId);
	}

	@GetMapping("/post/good/user")
	public List<Good> getGoodPostAll(@RequestParam Integer userId) {
		return goService.getGoodPostAll(userId);
	}

	@GetMapping("/post/record")
	public List<YearlyPostRecord> getPostRecord(@RequestParam Integer userId) {
		return service.getPostRecord(userId);
	}

	@PostMapping("/post/good")
	public Good good(@AuthenticationPrincipal Integer currentUserId, @RequestBody SpecifyGood params) {
		return goService.good(params.postId, currentUserId);
	}

	@PostMapping("/post/good/delete")
	public ResponseEntity<Void> delete(@AuthenticationPrincipal Integer currentUserId, @RequestBody SpecifyGood params) {
		goService.delete(params.postId, currentUserId);
		return ResponseEntity.ok().build();
	}
	/** いいね対象のポスト。いいねした本人(userId)は認証済みトークンから復元するためクライアント入力は使わない。 */
	public static record SpecifyGood(Integer postId) {
    }

}
