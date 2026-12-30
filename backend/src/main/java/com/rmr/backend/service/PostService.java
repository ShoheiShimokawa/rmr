package com.rmr.backend.service;

import java.util.List;
import java.util.stream.IntStream;

import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import com.rmr.backend.context.GoodRepository;
import com.rmr.backend.context.PostRepository;
import com.rmr.backend.model.Post;
import com.rmr.backend.model.Post.BookKey;
import com.rmr.backend.model.Post.BookPostCount;
import com.rmr.backend.model.Post.PostWithGoodCount;
import com.rmr.backend.model.Post.YearlyPostRecord;
import com.rmr.backend.util.BadRequestException;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PostService {
	/** 件数を一度に数えられる本の上限 */
	private static final int MAX_COUNT_BOOKS = 20;

	private final PostRepository rep;
	private final GoodRepository gRep;

	/** ユーザに紐づくポストを全て返します。(いいね数含む) */
	public List<PostWithGoodCount> getPostAllByUser(Integer userId) {
		return Post.getPostWithGoodCount(rep, gRep,userId);
	}

	/** 本のIDまたはISBNに紐付くポストを全て返します。ISBNが空文字列の場合は未指定として扱う。 */
	public List<PostWithGoodCount> findByBookIdOrIsbn(String id, String isbn) {
		return Post.findByBookIdOrIsbn(rep, gRep, id, StringUtils.hasText(isbn) ? isbn : null);
	}

	/** 複数の本の投稿件数を返します。idsとisbnsは同じ順で対応し、空のISBNは未指定として扱う。 */
	public List<BookPostCount> countByBooks(List<String> ids, List<String> isbns) {
		if (ids.size() != isbns.size()) {
			throw new BadRequestException("id and isbn must be specified in pairs");
		}
		if (ids.size() > MAX_COUNT_BOOKS) {
			throw new BadRequestException("Too many books");
		}
		if (ids.isEmpty()) {
			return List.of();
		}
		List<BookKey> books = IntStream.range(0, ids.size())
				.mapToObj(i -> new BookKey(ids.get(i), StringUtils.hasText(isbns.get(i)) ? isbns.get(i) : null))
				.toList();
		return Post.countByBooks(rep, books);
	}

	/** ポストを返却します。（タイムライン用） */
	public List<PostWithGoodCount> getPostAll() {
		return Post.getPostAll(rep,gRep);
	}

	/** 年間ポスト数を返します。 */
	public List<YearlyPostRecord> getPostRecord(Integer userId) {
		return Post.getPostRecord(rep, userId);
	}

}
