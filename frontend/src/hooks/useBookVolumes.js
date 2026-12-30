import { useQuery } from "@tanstack/react-query";
import { findBooks } from "../api/book";
import { queryKeys } from "../api/queryKeys";

/** 巻の番号を調べるために、書名で本を検索します。titleが無ければ検索しない。 */
export const useBookVolumes = (title) =>
  useQuery({
    queryKey: queryKeys.bookVolumes(title),
    queryFn: async () => {
      const result = await findBooks(title);
      return result.data.items || [];
    },
    enabled: !!title,
    staleTime: 1000 * 60 * 60,
  });
