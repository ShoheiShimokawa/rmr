import { useQuery } from "@tanstack/react-query";
import { getPostAll } from "../api/post";
import { queryKeys } from "../api/queryKeys";

/** みんなの感想(文章かおすすめの投稿)を新しい順に返します。 */
export const useCommunityPosts = () =>
  useQuery({
    queryKey: queryKeys.posts(),
    queryFn: async () => {
      const result = await getPostAll();
      const sorted = result.data
        .slice()
        .sort((a, b) => new Date(b.registerDate) - new Date(a.registerDate));
      return sorted.filter(
        (post) =>
          post.postType === "WITH_THOUGHTS" || post.postType === "RECOMMENDED"
      );
    },
  });
