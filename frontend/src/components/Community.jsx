import { useContext, useEffect, useRef, useState } from "react";
import { useCommunityPosts } from "../hooks/useCommunityPosts";
import { Post } from "./Post";
import { Skeleton, Box, Button } from "@mui/material";
import { useNotify } from "../hooks/NotifyProvider";
import UserContext from "./UserProvider";
import { Divider } from "@mui/material";
import { useGoodPostIds } from "../hooks/usePost";

const PAGE_SIZE = 10;

export const Community = () => {
  const { user } = useContext(UserContext);
  const { notify } = useNotify();

  const {
    data: posts,
    isLoading: loadingPosts,
    isError: isPostsError,
  } = useCommunityPosts();

  const { isLoading: loadingGood, isError: isGoodError } = useGoodPostIds(
    user?.userId
  );

  useEffect(() => {
    if (isPostsError || isGoodError) {
      notify("Failed to load.Please try later.", "error");
    }
  }, [isPostsError, isGoodError, notify]);

  const isLoading = loadingPosts || (user && loadingGood);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const hasMore = !isLoading && posts?.length > visibleCount;
  const sentinelRef = useRef(null);

  // 件数が増えるたびに監視し直し、下の端が画面の近くに残っていれば続けて足す
  useEffect(() => {
    if (!hasMore || !window.IntersectionObserver) return;
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount(visibleCount + PAGE_SIZE);
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, visibleCount]);

  return (
    <div>
      <Box
        sx={{
          bgcolor: "background.paper",
          borderRadius: 2,
          boxShadow: 1,
          p: 2,
        }}
      >
        <div className="container space-y-1 w-xl">
          {isLoading
            ? Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="mb-6">
                  <div className="flex items-start gap-4">
                    <Skeleton variant="circular" width={40} height={40} />
                    <div className="flex-1 space-y-1 mb-2">
                      <Skeleton variant="text" width="60%" height={20} />
                      <Skeleton variant="text" width="40%" height={20} />
                      <div className="flex ">
                        <Skeleton variant="rounded" width={95} height={130} />
                        <div className="flex-1 gap-3 ml-2 ">
                          <Skeleton variant="text" width="70%" height={20} />
                          <Skeleton variant="text" width="30%" height={20} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <Divider className="mt-4" />
                </div>
              ))
            : posts?.length > 0 &&
              posts.slice(0, visibleCount).map((post) => (
                <div key={post.postId}>
                  <Post post={post} visible={true} />
                  <Divider />
                </div>
              ))}
          {hasMore && (
            <div ref={sentinelRef} className="flex justify-center pt-2">
              <Button onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}>
                Show more
              </Button>
            </div>
          )}
        </div>
      </Box>
    </div>
  );
};
