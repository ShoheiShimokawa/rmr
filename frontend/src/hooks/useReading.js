import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/reading";
import { useCallback } from "react";
import { queryKeys } from "../api/queryKeys";
import { EVENTS, track } from "../tracking";

/** ある本に紐づく全ユーザの読書記録を返します。isbnを渡すとISBN一致でも検索する。 */
export const useReadingsByBook = (bookId, isbn) => {
  return useQuery({
    queryKey: queryKeys.readingsByBook(bookId),
    queryFn: async () => {
      const result = await api.findReadingById(bookId, isbn);
      return result.data;
    },
    enabled: !!bookId,
  });
};

/** ユーザに紐づく全ての読書記録を返します。 */
export const useReadingsByUser = (userId) => {
  return useQuery({
    queryKey: queryKeys.readingsByUser(userId),
    queryFn: async () => {
      const result = await api.findReadingByUser(userId);
      return result.data;
    },
    enabled: !!userId,
  });
};

/** ユーザの読書統計を返します。 */
export const useAnalytics = (userId) => {
  return useQuery({
    queryKey: queryKeys.analytics(userId),
    queryFn: async () => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const result = await api.getAnalytics(userId, zone);
      return result.data;
    },
    enabled: !!userId,
  });
};

export const useReading = () => {
  const queryClient = useQueryClient();

  const getByUserIdAndBookId = useCallback(async (userId, bookId) => {
    return await api.getByUserIdAndBookId(userId, bookId);
  }, []);
  const findReadingById = useCallback(async (id) => {
    return await api.findReadingById(id);
  }, []);
  const findReadingByUser = useCallback(async (userId) => {
    return await api.findReadingByUser(userId);
  }, []);

  const getReading = useCallback(async (bookId) => {
    return await api.getReading(bookId);
  }, []);

  const registerReading = useCallback(
    async (params, { sourceId } = {}) => {
      const result = await api.registerReading(params);
      // 回数だけを数える。本の名前や感想の中身は送らない。
      // すでに本棚にある本の保存し直し(updateDateが入る)は、本棚に入れた数に含めない
      if (result.data && !result.data.updateDate) track(EVENTS.BOOKSHELF_ADD);
      if (params.thoughts?.trim()) track(EVENTS.REVIEW_WRITE);
      queryClient.invalidateQueries({ queryKey: queryKeys.posts() });
      queryClient.invalidateQueries({ queryKey: queryKeys.postCountsAll() });
      queryClient.invalidateQueries({
        queryKey: queryKeys.readingsByBook(params.bookId),
      });
      if (sourceId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.readingsByBook(sourceId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.postsByBook(sourceId),
        });
      }
      queryClient.invalidateQueries({
        queryKey: queryKeys.readingsByUser(params.userId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics(params.userId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.readingDrafts(params.userId),
      });
      return result;
    },
    [queryClient]
  );

  const updateReading = useCallback(
    async (params, { sourceId } = {}) => {
      const result = await api.updateReading(params);
      if (params.thoughts?.trim()) track(EVENTS.REVIEW_WRITE);
      queryClient.invalidateQueries({ queryKey: queryKeys.posts() });
      queryClient.invalidateQueries({ queryKey: queryKeys.postCountsAll() });
      queryClient.invalidateQueries({
        queryKey: queryKeys.readingsByBook(params.bookId),
      });
      if (sourceId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.readingsByBook(sourceId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.postsByBook(sourceId),
        });
      }
      queryClient.invalidateQueries({
        queryKey: queryKeys.readingsByUser(params.userId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics(params.userId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.readingDrafts(params.userId),
      });
      return result;
    },
    [queryClient]
  );

  // readingId単体の操作は対象のbookId/userIdを呼び出し元から渡してもらい、
  // 該当するキャッシュだけを無効化する(渡されなければキャッシュは無効化しない)。
  const toDoing = useCallback(
    async (readingId, { bookId, userId } = {}) => {
      const result = await api.toDoing(readingId);
      if (bookId) queryClient.invalidateQueries({ queryKey: queryKeys.readingsByBook(bookId) });
      if (userId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.readingsByUser(userId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.analytics(userId) });
      }
      return result;
    },
    [queryClient]
  );

  const deleteReading = useCallback(
    async (readingId, { bookId, userId } = {}) => {
      const result = await api.deleteReading(readingId);
      queryClient.invalidateQueries({ queryKey: queryKeys.postCountsAll() });
      if (bookId) queryClient.invalidateQueries({ queryKey: queryKeys.readingsByBook(bookId) });
      if (userId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.readingsByUser(userId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.analytics(userId) });
      }
      return result;
    },
    [queryClient]
  );

  return {
    registerReading,
    getByUserIdAndBookId,
    findReadingById,
    findReadingByUser,
    getReading,
    updateReading,
    toDoing,
    deleteReading,
  };
};
