import { Skeleton } from "@mui/material";
import { Book } from "./Book";

const SKELETON_COUNT = 6;

/**
 * 見出し付きの横スクロール本棚。itemsは{key, book, caption, footer}の配列。
 * loading中はSkeletonを表示し、空のときはemptyTextが無ければ何も描画しない。
 * 背景や枠は持たない。
 */
export const BookRow = ({ title, items = [], loading, emptyText, onSelect }) => {
  if (!loading && items.length === 0 && !emptyText) {
    return null;
  }

  return (
    <div>
      <h2 className="text-xl font-soft font-bold mb-4">{title}</h2>
      {loading ? (
        <div className="flex overflow-x-auto gap-4">
          {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
            <div key={i} className="flex-shrink-0 w-[108px] space-y-1">
              <Skeleton variant="rounded" width={108} height={162} />
              <Skeleton variant="text" width="90%" />
              <Skeleton variant="text" width="60%" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="font-soft text-sm text-zinc-500 dark:text-zinc-400">{emptyText}</div>
      ) : (
        <div className="flex overflow-x-auto gap-4 pb-1">
          {items.map((item) => (
            <div
              key={item.key}
              className="flex-shrink-0 w-[108px] cursor-pointer"
              onClick={() => onSelect && onSelect(item.book)}
            >
              <Book book={item.book} width="108px" height="162px" />
              <div className="mt-3 text-sm font-soft font-bold leading-snug line-clamp-2">{item.book?.title}</div>
              {item.caption && (
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{item.caption}</div>
              )}
              {item.footer}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
