package com.rmr.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import com.rmr.backend.context.AccountRepository;
import com.rmr.backend.context.GoodRepository;
import com.rmr.backend.context.PostRepository;
import com.rmr.backend.model.Account;
import com.rmr.backend.model.Good;
import com.rmr.backend.model.Post;
import com.rmr.backend.type.GoodStatusType;
import com.rmr.backend.type.NotificationType;

class GoodServiceTest {

	private static final int POST_ID = 10;
	private static final int AUTHOR_ID = 1;
	private static final int USER_ID = 2;

	private final GoodRepository rep = mock(GoodRepository.class);
	private final PostRepository pRep = mock(PostRepository.class);
	private final AccountRepository aRep = mock(AccountRepository.class);
	private final NotificationService notifications = mock(NotificationService.class);
	private final GoodService service = new GoodService(rep, pRep, aRep, notifications);

	/** 保存されているいいね */
	private final List<Good> stored = new ArrayList<>();

	@BeforeEach
	void setUp() {
		Account author = Account.builder().userId(AUTHOR_ID).build();
		when(pRep.findById(POST_ID)).thenReturn(Optional.of(Post.builder().postId(POST_ID).user(author).build()));
		when(aRep.findByUserId(USER_ID)).thenReturn(Optional.of(Account.builder().userId(USER_ID).build()));
		when(rep.findByPostPostIdAndUserUserId(POST_ID, USER_ID)).thenAnswer(i -> List.copyOf(stored));
		when(rep.save(any(Good.class))).thenAnswer(i -> {
			Good good = i.getArgument(0);
			if (!stored.contains(good)) {
				stored.add(good);
			}
			return good;
		});
	}

	private Good row(int id, GoodStatusType status) {
		Good good = Good.builder().goodId(id).statusType(status).build();
		stored.add(good);
		return good;
	}

	@Test
	void firstLikeSavesOneRowAndNotifiesAuthor() {
		service.good(POST_ID, USER_ID);

		assertThat(stored).extracting(Good::getStatusType).containsExactly(GoodStatusType.VALID);
		verify(notifications, times(1)).register(AUTHOR_ID, USER_ID, NotificationType.GOOD, POST_ID);
	}

	@Test
	void likeAgainAfterUnlikeReusesTheRowWithoutNotifyingAgain() {
		service.good(POST_ID, USER_ID);
		service.delete(POST_ID, USER_ID);
		service.good(POST_ID, USER_ID);
		service.delete(POST_ID, USER_ID);
		service.good(POST_ID, USER_ID);

		assertThat(stored).extracting(Good::getStatusType).containsExactly(GoodStatusType.VALID);
		verify(notifications, times(1)).register(AUTHOR_ID, USER_ID, NotificationType.GOOD, POST_ID);
	}

	@Test
	void likingTwiceIsRejectedAsConflict() {
		row(1, GoodStatusType.VALID);

		assertThatThrownBy(() -> service.good(POST_ID, USER_ID))
				.isInstanceOfSatisfying(ResponseStatusException.class,
						e -> assertThat(e.getStatusCode().value()).isEqualTo(409));
		verify(rep, never()).save(any(Good.class));
	}

	@Test
	void duplicatedRowsCanBeUnlikedAndLikedAgain() {
		row(1, GoodStatusType.INVALID);
		row(2, GoodStatusType.VALID);

		service.delete(POST_ID, USER_ID);
		assertThat(stored).extracting(Good::getStatusType).containsOnly(GoodStatusType.INVALID);

		service.good(POST_ID, USER_ID);
		assertThat(stored).extracting(Good::getStatusType)
				.containsExactlyInAnyOrder(GoodStatusType.VALID, GoodStatusType.INVALID);
		verify(notifications, never()).register(any(), any(), any(), any());
	}
}
