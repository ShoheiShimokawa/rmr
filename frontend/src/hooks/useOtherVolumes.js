import { useQuery } from "@tanstack/react-query";
import * as api from "../api/book";
import { queryKeys } from "../api/queryKeys";

/** 同じ作品のほかの巻(検索結果と同じ形)を返す。書名か著者が無い本は問い合わせない。 */
export const useOtherVolumes = (book) => {
  const params = {
    title: book?.title,
    author: book?.author,
    isbn: book?.isbn,
    id: book?.id,
  };

  return useQuery({
    queryKey: queryKeys.otherVolumes(params),
    queryFn: async ({ signal }) => {
      const result = await api.getOtherVolumes(params, { signal });
      return result.data.items || [];
    },
    enabled: !!params.title && !!params.author,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
};
