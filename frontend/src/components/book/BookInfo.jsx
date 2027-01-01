import { Book } from "./Book";
import { needsFill } from "./bookGrouping";
import { useFilledBook } from "../../hooks/useFilledBook";

const BookInfoRow = ({ book, onClick, rowRef }) => (
  <div className="flex" ref={rowRef}>
    <div className="flex-shrink-0">
      <Book book={book} onClick={onClick} />
    </div>
    <div className="ml-2 mt-2 text-xs text-zinc-800 dark:text-zinc-200 font-soft">
      <div className="font-soft">{book.title}</div>
      <div className="text-zinc-500 dark:text-zinc-300 mt-2 text-xs font-soft">
        {book.author}
      </div>
    </div>
  </div>
);

const FilledBookInfo = ({ book: original, onClick }) => {
  const { book, ref } = useFilledBook(original);
  return <BookInfoRow book={book} onClick={onClick} rowRef={ref} />;
};

export const BookInfo = ({ book, onClick }) => {
  if (!book) return null;
  return needsFill(book) ? (
    <FilledBookInfo book={book} onClick={onClick} />
  ) : (
    <BookInfoRow book={book} onClick={onClick} />
  );
};
