import { Box, CircularProgress, Divider } from "@mui/material";
import { useState } from "react";
import { CustomDialog } from "../../ui/CustomDialog";
import React from "react";
import { BookDetail } from "./BookDetail";
import { useReadingsByUser } from "../../hooks/useReading";
import { BookArray } from "./BookArray";

const GENRES = [
  { key: "FICTION", label: "Fiction" },
  { key: "NON_FICTION", label: "Non Fiction" },
  { key: "PROFESSIONAL_TECHNICAL", label: "Professional & Technical" },
  { key: "ARTS_CULTURE", label: "Arts & Culture" },
  { key: "EDUCATION_STUDYAIDS", label: "Education & Study-aids" },
  { key: "ENTERTAINMENT", label: "Entertainment" },
  { key: "ACADEMICS_RESEARCH", label: "Academics & Research" },
  { key: "PRACTICAL_HOBBIES", label: "Practical & Hobbies" },
];

const Message = ({ children }) => (
  <Box
    sx={{
      minHeight: "120px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {children}
  </Box>
);

export const BookShelf = ({ account, onClick }) => {
  const {
    data: readings,
    isPending,
    isError,
  } = useReadingsByUser(account.userId);
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState();
  const [book, setBook] = useState();

  const handleSelect = (selectedReading) => {
    setReading(selectedReading);
    setBook(selectedReading.book);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  const booksOf = (statusType) =>
    (readings ?? []).filter((r) => r.statusType === statusType);

  const done = booksOf("DONE");
  const genreRows = [
    ...GENRES.map(({ key, label }) => ({
      label,
      books: done.filter((r) => r.book.largeGenre === key),
    })),
    {
      label: "分野なし",
      books: done.filter(
        (r) => !GENRES.some(({ key }) => key === r.book.largeGenre)
      ),
    },
  ].filter((row) => row.books.length !== 0);

  const statusRows = [
    { label: "Reading Now", books: booksOf("DOING") },
    { label: "Want To Read", books: booksOf("NONE") },
  ].filter((row) => row.books.length !== 0);

  const renderRow = ({ label, books }) => (
    <div className="w-full overflow-x-auto py-1">
      <div className="text-lg mb-2 font-medium font-soft">{label}</div>
      <div className="-ml-2">
        <BookArray
          books={books}
          handleSelect={handleSelect}
          onClick={onClick}
          width={"80px"}
          height={"120px"}
        />
      </div>
    </div>
  );

  const renderShelf = () => {
    if (isError && !readings) {
      return (
        <Message>
          <div className="font-soft text-zinc-500 dark:text-zinc-400">
            本棚を読み込めませんでした
          </div>
        </Message>
      );
    }
    if (isPending) {
      return (
        <Message>
          <CircularProgress aria-label="読み込み中" />
        </Message>
      );
    }
    if (genreRows.length === 0 && statusRows.length === 0) {
      return (
        <Message>
          <div className="font-soft text-zinc-500 dark:text-zinc-400">
            まだ本がありません
          </div>
        </Message>
      );
    }
    return (
      <>
        {genreRows.length !== 0 && (
          <div className="text-xl font-bold font-soft mb-2">読み終えた本</div>
        )}
        {[...genreRows, ...statusRows].map((row, index) => (
          <React.Fragment key={row.label}>
            {index !== 0 && <Divider sx={{ height: "auto", my: 1 }} />}
            {renderRow(row)}
          </React.Fragment>
        ))}
      </>
    );
  };

  return (
    <>
      {!onClick && (
        <CustomDialog open={open} title="Detail" onClose={handleClose}>
          <BookDetail book={book} reading={reading} />
        </CustomDialog>
      )}
      {renderShelf()}
    </>
  );
};
