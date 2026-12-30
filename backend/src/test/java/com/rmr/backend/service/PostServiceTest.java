package com.rmr.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Collections;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.rmr.backend.context.GoodRepository;
import com.rmr.backend.context.PostRepository;
import com.rmr.backend.model.Post;
import com.rmr.backend.model.Post.BookPostCount;
import com.rmr.backend.model.Post.PostWithGoodCount;
import com.rmr.backend.util.BadRequestException;

class PostServiceTest {

	@Test
	void findByBookIdOrIsbnPassesIdAndIsbnToRepository() {
		PostRepository rep = mock(PostRepository.class);
		GoodRepository gRep = mock(GoodRepository.class);
		Post post = Post.builder().postId(1).build();
		when(rep.findByBookIdOrIsbn("new-source-id", "9784000000001")).thenReturn(List.of(post));
		when(gRep.countGroupByPostIdRaw()).thenReturn(Collections.emptyList());

		PostService service = new PostService(rep, gRep);
		List<PostWithGoodCount> result = service.findByBookIdOrIsbn("new-source-id", "9784000000001");

		assertThat(result).extracting(PostWithGoodCount::getPostId).containsExactly(1);
	}

	@Test
	void findByBookIdOrIsbnTreatsBlankIsbnAsUnspecifiedToAvoidMatchingUnrelatedBooks() {
		PostRepository rep = mock(PostRepository.class);
		GoodRepository gRep = mock(GoodRepository.class);
		Post post = Post.builder().postId(1).build();
		when(rep.findByBookIdOrIsbn("new-source-id", null)).thenReturn(List.of(post));
		when(gRep.countGroupByPostIdRaw()).thenReturn(Collections.emptyList());

		PostService service = new PostService(rep, gRep);
		List<PostWithGoodCount> result = service.findByBookIdOrIsbn("new-source-id", "");

		assertThat(result).extracting(PostWithGoodCount::getPostId).containsExactly(1);
	}

	@Test
	void countByBooksCountsPostsMatchingIdOrIsbnForEachBook() {
		PostRepository rep = mock(PostRepository.class);
		when(rep.countByBookIdsOrIsbns(List.of("a", "b", "c"), List.of("isbn-a"))).thenReturn(List.of(
				new Object[] { "a", "isbn-a", 2L },
				new Object[] { "other", "isbn-a", 1L },
				new Object[] { "b", null, 4L }));

		PostService service = new PostService(rep, mock(GoodRepository.class));
		List<BookPostCount> result = service.countByBooks(List.of("a", "b", "c"), List.of("isbn-a", "", ""));

		assertThat(result).containsExactly(
				new BookPostCount("a", 3), new BookPostCount("b", 4), new BookPostCount("c", 0));
	}

	@Test
	void countByBooksReturnsNothingForNoBooks() {
		PostRepository rep = mock(PostRepository.class);
		PostService service = new PostService(rep, mock(GoodRepository.class));

		assertThat(service.countByBooks(List.of(), List.of())).isEmpty();
		verifyNoInteractions(rep);
	}

	@Test
	void countByBooksRejectsUnpairedOrTooManyBooks() {
		PostService service = new PostService(mock(PostRepository.class), mock(GoodRepository.class));
		List<String> tooMany = Collections.nCopies(21, "a");

		assertThatThrownBy(() -> service.countByBooks(List.of("a"), List.of()))
				.isInstanceOf(BadRequestException.class);
		assertThatThrownBy(() -> service.countByBooks(tooMany, tooMany))
				.isInstanceOf(BadRequestException.class);
	}
}
