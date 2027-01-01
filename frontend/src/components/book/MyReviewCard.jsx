import { useNavigate } from "react-router-dom";
import { Rating } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { currentSearch } from "../../hooks/bookHandoff";

const postedAt = (post) => new Date(post.updateDate ?? post.registerDate ?? 0);

/** この本への自分の投稿のうち、いちばん新しいもの。なければundefined。 */
export const latestPostBy = (posts, userId) =>
  posts
    .filter((post) => userId != null && post.user?.userId === userId)
    .sort((a, b) => postedAt(b) - postedAt(a))[0];

/** 投稿済みの本で、自分の星と感想の冒頭を見せ、投稿画面で直せるようにする。 */
export const MyReviewCard = ({ post, keepSearch }) => {
  const navigate = useNavigate();
  const { rate, thoughts, book } = post.reading;
  const text = thoughts?.trim();
  // 投稿画面は本棚から消した本の記録を読めないので、編集の入口は出さない
  const editable = post.reading.statusType !== "INVALID";

  const handleEdit = () => {
    // 投稿した版を開く。本を探す画面から来たときは、戻れるように検索も渡す
    navigate(
      `/postRegister?bookId=${book.bookId}`,
      keepSearch ? { state: { search: currentSearch() } } : undefined
    );
  };

  return (
    <div
      lang="ja"
      className="my-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 font-soft"
    >
      <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <span className="flex items-center gap-0.5">
          <CheckRoundedIcon sx={{ fontSize: 14 }} />
          投稿済み
        </span>
        {rate > 0 && (
          <Rating
            value={rate}
            precision={0.5}
            size="small"
            readOnly
            sx={{ "& .MuiRating-icon": { fontSize: "14px" } }}
          />
        )}
        {editable && (
          <button
            type="button"
            onClick={handleEdit}
            className="ml-auto flex items-center gap-0.5 py-1 hover:underline"
          >
            <EditOutlinedIcon sx={{ fontSize: 14 }} />
            {text ? "編集" : "感想を書き足す"}
          </button>
        )}
      </div>
      {text && (
        <p className="mt-1 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 line-clamp-2 break-words">
          {text}
        </p>
      )}
    </div>
  );
};
