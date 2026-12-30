import { useQuery, useQueries, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  getPostCounts,
  getGoodPostAll,
  getGooder,
  findPostByBookId,
  good,
  deleteGood,
} from "../api/post";
import { queryKeys } from "../api/queryKeys";

// 他人の操作で頻繁に変わりうる社交的データなので、投稿フィード等より短め
const SOCIAL_STALE_TIME = 1000 * 30;

/** 自分がいいねした投稿のID一覧を返します。(Community.jsxと同じキー・ロジックを共有し、キャッシュを一本化する) */
export const useGoodPostIds = (userId) => {
  return useQuery({
    queryKey: queryKeys.goodPosts(userId),
    queryFn: async () => {
      if (!userId) return [];
      const res = await getGoodPostAll(userId);
      return res.data.map((g) => g.post.postId);
    },
    enabled: !!userId,
  });
};

/** ある投稿にいいねした人達を返します。 */
export const usePostGooders = (postId) => {
  return useQuery({
    queryKey: queryKeys.postGooders(postId),
    queryFn: async () => {
      const result = await getGooder(postId);
      return result.data;
    },
    enabled: !!postId,
    staleTime: SOCIAL_STALE_TIME,
  });
};

/** ある本に紐づく投稿(感想)を返します。isbnを渡すとISBN一致でも検索する。 */
export const usePostsByBook = (bookId, isbn) => {
  return useQuery({
    queryKey: queryKeys.postsByBook(bookId),
    queryFn: async () => {
      const result = await findPostByBookId(bookId, isbn);
      return result.data;
    },
    enabled: !!bookId,
  });
};

const COUNT_CHUNK_SIZE = 20;

/** 本の検索結果ごとの投稿(感想)件数を、sourceIdをキーにしたMapで返します。取得できた分だけ入る。 */
export const usePostCounts = (searchResults) => {
  const books = searchResults
    .filter((book) => book.sourceId)
    .map((book) => ({ id: book.sourceId, isbn: book.isbn || "" }));
  const chunks = [];
  for (let i = 0; i < books.length; i += COUNT_CHUNK_SIZE) {
    chunks.push(books.slice(i, i + COUNT_CHUNK_SIZE));
  }

  const results = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: queryKeys.postCounts(chunk),
      queryFn: async () => {
        const result = await getPostCounts(chunk);
        return result.data;
      },
      staleTime: SOCIAL_STALE_TIME,
    })),
  });

  return new Map(
    results.flatMap(({ data }) => (data || []).map(({ id, count }) => [id, count]))
  );
};

/** 投稿にいいねします。 */
export const useGoodMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ postId }) => good(postId),
    onMutate: async ({ postId, userId }) => {
      const key = queryKeys.goodPosts(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (old = []) =>
        old.includes(postId) ? old : [...old, postId]
      );
      return { previous, userId };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(queryKeys.goodPosts(context.userId), context.previous);
    },
    onSettled: (_result, _err, { postId, userId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.postGooders(postId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.goodPosts(userId) });
    },
  });
};

/** いいねを取り消します。 */
export const useUnGoodMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ postId }) => deleteGood(postId),
    onMutate: async ({ postId, userId }) => {
      const key = queryKeys.goodPosts(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (old = []) => old.filter((id) => id !== postId));
      return { previous, userId };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(queryKeys.goodPosts(context.userId), context.previous);
    },
    onSettled: (_result, _err, { postId, userId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.postGooders(postId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.goodPosts(userId) });
    },
  });
};
