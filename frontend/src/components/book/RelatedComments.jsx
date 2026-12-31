import { Box, Divider } from "@mui/material";
import { Post } from "../Post";
import { useCommunityPosts } from "../../hooks/useCommunityPosts";
import { useBookVolumes } from "../../hooks/useBookVolumes";
import {
  compareVolumes,
  editionHeading,
  isSameSeries,
  parseTitleAndVolume,
  titleWithoutVolume,
} from "./bookGrouping";

export const hasThoughts = (post) => Boolean(post.reading?.thoughts?.trim());

const findSameBook = (results, book) =>
  results.find(
    (result) =>
      (book.isbn && result.isbn === book.isbn) ||
      (book.id && result.sourceId === book.id)
  );

// 巻が分からない本は後ろに置く
const byVolume = (a, b) =>
  !a.volumes.length - !b.volumes.length ||
  compareVolumes(a.volumes, b.volumes);

/** 同じ本の別の版と、同じシリーズのほかの巻に付いた感想。 */
export const RelatedComments = ({
  book,
  editionBookIds = [],
  shownPostIds = [],
}) => {
  const { data: posts = [] } = useCommunityPosts();
  const related = posts.filter(
    (post) =>
      hasThoughts(post) &&
      !shownPostIds.includes(post.postId) &&
      (editionBookIds.includes(post.reading.book.bookId) ||
        isSameSeries(book, post.reading.book))
  );

  const needsSearch = related.some(
    ({ reading }) =>
      !parseTitleAndVolume(reading.book.title).volumes.length
  );
  const seriesTitle = [book, ...related.map((post) => post.reading.book)]
    .map(({ title }) => titleWithoutVolume(title))
    .sort((a, b) => a.length - b.length)[0];
  const { data: results = [] } = useBookVolumes(
    needsSearch ? seriesTitle : null
  );

  if (!related.length) return null;

  const items = related
    .map((post) => {
      const target = post.reading.book;
      let { volumes } = parseTitleAndVolume(target.title);
      if (!volumes.length) {
        const found = findSameBook(results, target);
        if (found) {
          volumes = parseTitleAndVolume(found.title, found.volume).volumes;
        }
      }
      return { post, volumes, heading: editionHeading(target, volumes) };
    })
    .sort(byVolume);

  return (
    <div className="mt-4">
      <div className="font-soft font-bold text-sm mb-2">
        From other editions and volumes
      </div>
      {items.map(({ post, heading }) => (
        <Box key={post.postId} sx={{ width: "100%" }}>
          <h3 className="mt-2 text-xs font-soft font-bold text-stone-600 dark:text-stone-300">
            {heading}
          </h3>
          <Post post={post} fromDetail={true} />
          <Divider sx={{ width: "100%" }} />
        </Box>
      ))}
    </div>
  );
};
