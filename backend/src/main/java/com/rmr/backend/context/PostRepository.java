package com.rmr.backend.context;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.rmr.backend.model.Post;
import com.rmr.backend.type.PostType;

public interface PostRepository extends JpaRepository<Post,Integer>{
	@Query("SELECT p FROM Post p WHERE p.user.userId = :userId")
	List<Post> findByUserId(@Param("userId") Integer userId);

	@Query("SELECT p FROM Post p WHERE p.reading.book.id = :id OR (:isbn IS NOT NULL AND p.reading.book.isbn = :isbn)")
	List<Post> findByBookIdOrIsbn(@Param("id") String id, @Param("isbn") String isbn);

	/** 本のIDかISBNが一致する投稿の件数を、[本のID, ISBN, 件数]の組で返します。 */
	@Query("SELECT p.reading.book.id, p.reading.book.isbn, COUNT(p) FROM Post p "
			+ "WHERE p.reading.book.id IN :ids OR p.reading.book.isbn IN :isbns "
			+ "GROUP BY p.reading.book.id, p.reading.book.isbn")
	List<Object[]> countByBookIdsOrIsbns(@Param("ids") List<String> ids, @Param("isbns") List<String> isbns);

	@Query("SELECT p FROM Post p WHERE p.reading.readingId = :readingId")
	List<Post> findByReadingId(@Param("readingId") Integer readingId);

	/** 指定した種別の投稿が付いている読書IDの集合(重複排除)を返します。 */
	@Query("SELECT DISTINCT p.reading.readingId FROM Post p WHERE p.postType = :postType")
	List<Integer> findReadingIdsByPostType(@Param("postType") PostType postType);

	/** 文章の感想がある投稿の読書IDを返します。 */
	@Query("SELECT DISTINCT p.reading.readingId FROM Post p "
			+ "WHERE p.reading.thoughts IS NOT NULL AND TRIM(p.reading.thoughts) <> ''")
	List<Integer> findReadingIdsWithThoughts();

}
