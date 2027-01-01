import { useState } from "react";
import { Button, ButtonBase, Card, CardContent, Chip } from "@mui/material";
import { motion } from "framer-motion";
import { Book } from "./Book";
import { formatVolumeAndYear } from "../../util";

/** 感想の件数。0件や未取得のときは何も表示しない。 */
const CommentCount = ({ count }) =>
  count > 0 ? (
    <div className="mt-1 text-xs font-soft text-zinc-500 dark:text-zinc-400">
      {count === 1 ? "1 comment" : `${count} comments`}
    </div>
  ) : null;

const VolumeAndYear = ({ book }) => {
  const text = formatVolumeAndYear(book);
  return text ? (
    <div className="text-zinc-500 dark:text-zinc-400 mt-1 text-xs font-soft">
      {text}
    </div>
  ) : null;
};

/** 漫画や版の種類の札。当てはまるものが無ければ何も表示しない。 */
const EditionChips = ({ comic, labels = [] }) => {
  const all = comic ? ["漫画", ...labels] : labels;
  return all.length > 0 ? (
    <div className="flex flex-wrap gap-1 mt-2">
      {all.map((label) => (
        <Chip key={label} label={label} size="small" variant="outlined" />
      ))}
    </div>
  ) : null;
};

/**
 * 検索結果の1冊分のカード。editionsに版が複数あるときは、代表以外を開いて選べる。
 * 代表は本棚にある版で、無ければ先頭の版。
 */
export const SearchResultCard = ({
  editions,
  comic,
  judgeRead,
  postCounts,
  onSelect,
}) => {
  const [expanded, setExpanded] = useState(false);
  const book = editions.find((edition) => judgeRead(edition)) || editions[0];
  const others = editions.filter((edition) => edition !== book);

  return (
    <motion.div whileTap={{ scale: 0.98 }}>
      <Card
        className="cursor-pointer"
        elevation={0}
        sx={{
          maxWidth: 800,
          bgcolor: "transparent",
          backgroundImage: "none",
          transition: "0.3s ease",
          "&:hover": {
            filter: (theme) =>
              theme.palette.mode === "dark"
                ? "brightness(1.2)"
                : "brightness(0.9)",
          },
        }}
        onClick={() => onSelect(book)}
      >
        <CardContent sx={{ px: 0 }}>
          <div className="flex gap-4">
            <div className="flex-shrink-0">
              <Book key={book.thumbnail} src={book.thumbnail} />
            </div>
            <div className="min-w-0 text-sm">
              <div className="text-base font-soft font-bold leading-snug">{book.title}</div>
              <div className="text-zinc-500 dark:text-zinc-300 mt-2 text-sm font-soft">
                {book.author || ""}
              </div>
              <VolumeAndYear book={book} />
              <EditionChips comic={comic} labels={book.editionLabels} />
              <div className="mt-3 font-soft">{judgeRead(book)}</div>
              <CommentCount count={postCounts.get(book.sourceId)} />
            </div>
          </div>
          {others.length > 0 && (
            <div onClick={(event) => event.stopPropagation()}>
              <Button
                size="small"
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
                sx={{ mt: 1, textTransform: "none" }}
              >
                Other editions ({others.length})
              </Button>
              {expanded &&
                others.map((edition, index) => (
                  <ButtonBase
                    key={edition.sourceId || index}
                    component="div"
                    onClick={() => onSelect(edition)}
                    sx={{
                      display: "flex",
                      justifyContent: "flex-start",
                      alignItems: "flex-start",
                      textAlign: "left",
                      gap: 2,
                      width: "100%",
                      py: 1,
                    }}
                  >
                    <div className="flex-shrink-0">
                      <Book src={edition.thumbnail} width="50px" height="75px" />
                    </div>
                    <div className="text-sm">
                      <div className="font-soft">{edition.title}</div>
                      {edition.author && (
                        <div className="text-zinc-500 dark:text-zinc-300 mt-1 text-xs font-soft">
                          {edition.author}
                        </div>
                      )}
                      <VolumeAndYear book={edition} />
                      <EditionChips labels={edition.editionLabels} />
                      <div className="mt-1 font-soft">{judgeRead(edition)}</div>
                      <CommentCount count={postCounts.get(edition.sourceId)} />
                    </div>
                  </ButtonBase>
                ))}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
};
