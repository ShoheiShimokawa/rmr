import { registerBook } from "../api/book";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Box, CircularProgress, Divider, IconButton } from "@mui/material";
import { PrimaryButton } from "../ui/PrimaryButton";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import { Book } from "./book/Book";
import { BookArray } from "./book/BookArray";
import { BookSearch } from "./book/BookSearch";
import { ReadingRegister } from "./ReadingRegister";
import { ReadDateDialog, readDateParams } from "./ReadDate";
import { ReadingStatusChip } from "./book/ReadingStatusChip";
import UserContext from "./UserProvider";
import { toBookFromSearchResult } from "../util";
import { motion } from "framer-motion";
import { useReading, useReadingsByUser } from "../hooks/useReading";
import { useNotify } from "../hooks/NotifyProvider";
import { RecordModeToggle } from "./highlight/RecordModeToggle";
import { HighlightComposer } from "./highlight/HighlightComposer";
import { HighlightList } from "./highlight/HighlightList";
import { QuotePicker } from "./highlight/QuotePicker";
import { QuotesIntroDialog } from "./highlight/QuotesIntroDialog";
import { useFilledBook } from "../hooks/useFilledBook";
import { useMyHighlights } from "../hooks/useHighlight";
import { usePostsByBook } from "../hooks/usePost";
import { filterHighlights, hasSeenQuotesIntro, markQuotesIntroSeen } from "./highlight/highlightUtils";
import {
  draftStatusLabel,
  hasDraftContent,
  useReadingDraft,
  useReadingDrafts,
} from "../hooks/useReadingDraft";

const lastTouchedAt = (reading) => {
  const dates = [
    reading.updateDate,
    reading.readingDate,
    reading.toReadDate,
    reading.registerDate,
  ]
    .map((d) => (d ? new Date(d).getTime() : NaN))
    .filter((t) => !Number.isNaN(t));
  return dates.length > 0 ? Math.max(...dates) : 0;
};

const SHELF_LIMIT = 30;

// バックエンド(ReadingService)がPostを作る条件と同じ基準。DONEでもrate/thoughtsが
// 空(＝Skipで完了しただけ)ならPostはまだ作られていないので、棚に残す。
const isAlreadyPosted = (reading) =>
  reading.statusType === "DONE" &&
  hasDraftContent({ rate: reading.rate, thoughts: reading.thoughts });

/**
 * 棚に並べる読書を、最後にさわった日時の新しい順に返します。
 * まだPostしていない本だけを対象にする(投稿済みの読了本は棚から外れる。
 * 検索からは引き続き開けるので、編集・削除自体は可能)。
 */
export const recentShelf = (readings = [], limit = SHELF_LIMIT) => {
  return readings
    .filter((r) => r.statusType !== "INVALID" && !isAlreadyPosted(r))
    .slice()
    .sort((a, b) => lastTouchedAt(b) - lastTouchedAt(a))
    .slice(0, limit);
};

export const PostRegister = () => {
  const { user } = useContext(UserContext);
  const userId = user?.userId;
  const { notify } = useNotify();
  const { registerReading, deleteReading } = useReading();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedBook, setSelectedBook] = useState(null);
  // 本を探す画面から引き継いだ本と検索
  const handedBook = useRef(location.state?.book ?? null);
  const handedSearch = useRef(location.state?.search ?? null);
  const [tracksSearch, setTracksSearch] = useState(() => !!location.state?.search);
  const [preparing, setPreparing] = useState(() => !!location.state?.book);
  // 直前に投稿した本の題名。次の本を選ぶまでお知らせに出す。
  const [postedTitle, setPostedTitle] = useState(null);
  // Review/Quotesはここからワンタップで切り替える。初期タブは選んだ本の読書状態で決める。
  const [mode, setMode] = useState("review");
  const [showingSearchResults, setShowingSearchResults] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [changingStatus, setChangingStatus] = useState(false);
  const [pickingReadDate, setPickingReadDate] = useState(false);
  // Discard後にReadingRegisterを再マウントして入力欄をその場で空にするためのカウンタ。
  // react-hook-formはinitialValuesを初回マウント時にしか読まないため、keyを変えて強制的に作り直す。
  const [discardVersion, setDiscardVersion] = useState(0);
  // ?bookId= の本選択は初回の1回だけ適用する
  const appliedBookIdParam = useRef(false);
  // Quotesタブの「Use in review」から、Review側の感想欄に直接挿入するための参照。
  const reviewRef = useRef(null);
  const [showQuotesIntro, setShowQuotesIntro] = useState(false);

  const {
    data: readings = [],
    isLoading: loadingReadings,
    isError: readingsFailed,
  } = useReadingsByUser(userId);
  const { data: drafts = [], isLoading: loadingDrafts } =
    useReadingDrafts(userId);
  const { saveDraft, deleteDraft, status: draftStatus } =
    useReadingDraft(userId);
  const { data: myHighlights = [] } = useMyHighlights();

  const shelf = useMemo(() => recentShelf(readings), [readings]);
  const hasBooks = readings.some((r) => r.statusType !== "INVALID");
  const draftBookIds = useMemo(
    () => new Set(drafts.map((d) => d.book.bookId)),
    [drafts]
  );

  const { book: headerBook, ref: headerRef } = useFilledBook(selectedBook);

  const selectedBookId = selectedBook?.bookId;
  const selectedReading = selectedBook
    ? readings.find((r) => r.book.bookId === selectedBook.bookId) ?? null
    : null;
  const selectedDraft = selectedBook
    ? drafts.find((d) => d.book.bookId === selectedBook.bookId)
    : undefined;
  // 投稿済みの本を直すときに「おすすめ」を引き継ぐため、この本の投稿も読む
  const { data: bookPosts = [], isLoading: loadingPosts } = usePostsByBook(
    selectedBook?.id,
    selectedBook?.isbn
  );
  const recommendedBefore = bookPosts.some(
    (post) =>
      post.reading?.readingId === selectedReading?.readingId &&
      post.postType === "RECOMMENDED"
  );
  const draftLabel = draftStatusLabel(draftStatus, !!selectedDraft);
  const displayedStatus = pendingStatus ?? selectedReading?.statusType ?? null;
  const bookHighlights = useMemo(
    () =>
      selectedBook
        ? filterHighlights(myHighlights, { bookId: selectedBook.bookId })
        : [],
    [myHighlights, selectedBook]
  );

  // ?bookId= があれば、その本を一度だけ選択済みにする(ホームの誘導からの遷移用)
  useEffect(() => {
    if (appliedBookIdParam.current || loadingReadings) return;
    const requestedBookId = searchParams.get("bookId");
    if (!requestedBookId) return;
    appliedBookIdParam.current = true;
    const reading = readings.find(
      (r) => String(r.book.bookId) === requestedBookId
    );
    if (reading) {
      setSelectedBook(reading.book);
    }
  }, [searchParams, readings, loadingReadings]);

  useEffect(() => {
    const book = handedBook.current;
    if (!book) return;
    handedBook.current = null;
    const prepare = async () => {
      try {
        const result = await registerBook(book);
        setSelectedBook(result.data);
      } catch (error) {
        notify("Failed to add this book.", "error");
      } finally {
        setPreparing(false);
      }
    };
    prepare();
  }, [notify]);

  const handleSearchChange = useCallback((search) => {
    handedSearch.current = search;
  }, []);

  // 本を選び直したら、前の本の楽観的なステータス表示を引き継がず、初期タブは常にReviewにする。
  useEffect(() => {
    setPendingStatus(null);
    setDiscardVersion(0);
    setMode("review");
    setPickingReadDate(false);
    if (selectedBookId) setPostedTitle(null);
  }, [selectedBookId]);

  useLayoutEffect(() => {
    if (postedTitle) window.scrollTo(0, 0);
  }, [postedTitle]);

  // Quotesタブを開いたのが初めてなら、使い方ヒントを一度だけ自動で出す。
  useEffect(() => {
    if (mode === "highlight" && !hasSeenQuotesIntro()) {
      setShowQuotesIntro(true);
    }
  }, [mode]);

  const handleBookFromSearch = async (pickedBook) => {
    const book = toBookFromSearchResult(pickedBook);
    try {
      const result = await registerBook(book);
      setSelectedBook(result.data);
    } catch (error) {
      notify("Failed to add this book.", "error");
    }
  };

  const handleSelectFromShelf = (reading) => {
    setSelectedBook(reading.book);
  };

  const handleChangeBook = () => {
    setSelectedBook(null);
  };

  // Quotesタブのカードから、その一節をReviewの感想欄へ挿入してReviewタブへ切り替える。
  const handleUseInReview = (highlight) => {
    setMode("review");
    reviewRef.current?.insertQuote(highlight);
  };

  const handleCloseQuotesIntro = () => {
    setShowQuotesIntro(false);
    markQuotesIntroSeen();
  };

  // 読了は日付を選んでから、ほかの状態は選んだ時点で書き込む
  const handleStatusChange = (status) => {
    if (!selectedBook || changingStatus || status === displayedStatus) return;
    if (status === "DONE") {
      setPickingReadDate(true);
      return;
    }
    writeStatus(status);
  };

  const writeStatus = async (status, dateParams) => {
    if (selectedReading?.statusType === "DONE") {
      const ok = window.confirm(
        `This book is already marked as finished. Your rating and review will stay, but it will move back to ${
          status === "NONE" ? "To Read" : "Reading"
        }. Continue?`
      );
      if (!ok) return;
    }
    setPendingStatus(status);
    setChangingStatus(true);
    try {
      await registerReading(
        {
          bookId: selectedBook.bookId,
          userId,
          statusType: status,
          rate: 0,
          thoughts: "",
          ...dateParams,
        },
        { sourceId: selectedBook.id }
      );
      notify(
        status === "NONE"
          ? "Added to your to-read list."
          : status === "DOING"
            ? "Marked as reading now."
            : "Marked as completed.",
        "success"
      );
      setPickingReadDate(false);
    } catch (error) {
      setPendingStatus(null);
      notify("Something went wrong.", "error");
    } finally {
      setChangingStatus(false);
    }
  };

  const handleDeleteReading = async () => {
    if (!selectedReading) return;
    if (!window.confirm("Remove this book from your shelf?")) return;
    setChangingStatus(true);
    try {
      await deleteReading(selectedReading.readingId, {
        bookId: selectedBook.id,
        userId,
      });
      notify("Removed from your shelf.", "success");
      handleChangeBook();
    } catch (error) {
      notify("Something went wrong.", "error");
    } finally {
      setChangingStatus(false);
    }
  };

  const handleDraftChange = useCallback(
    (values) => {
      if (selectedBook) {
        saveDraft({ bookId: selectedBook.bookId, ...values });
      }
    },
    [selectedBook, saveDraft]
  );

  // 投稿が完了したら、その本の下書きを消して選択を解除し、お知らせを出す
  const handlePosted = () => {
    if (selectedBook) {
      deleteDraft(selectedBook.bookId);
      setPostedTitle(selectedBook.title);
    }
    setSelectedBook(null);
    handedSearch.current = null;
    setTracksSearch(false);
    if (location.state) {
      navigate(location.pathname, { replace: true, state: null });
    }
  };

  // Discardは下書きだけ消し、本の選択は解除しない(押し間違いやすいので確認を挟む)
  const handleDiscardDraft = async () => {
    if (!selectedBook) return;
    if (!window.confirm("Discard this draft? Your thoughts so far will be lost.")) {
      return;
    }
    // 削除がキャッシュに反映されるのを待ってから再マウントする(先に再マウントすると
    // 古い下書きをinitialValuesとして読み込み直してしまい、その場では変化して見えない)
    await deleteDraft(selectedBook.bookId);
    setDiscardVersion((v) => v + 1);
  };

  return (
    <div>
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <Box
          sx={{
            bgcolor: "background.paper",
            borderRadius: 2,
            boxShadow: 1,
            p: 2,
          }}
        >
          {preparing && (
            <div className="flex justify-center items-center min-h-[300px]">
              <CircularProgress />
            </div>
          )}

          {!preparing && !selectedBook && (
            <>
              {postedTitle ? (
                <Alert severity="success" sx={{ mb: 2 }}>
                  <div lang="ja" className="font-soft font-bold break-words mb-2">
                    「{postedTitle}」を記録しました
                  </div>
                  <PrimaryButton
                    size="small"
                    lang="ja"
                    onClick={() => navigate(`/${user.handle}`)}
                  >
                    マイページで見る
                  </PrimaryButton>
                </Alert>
              ) : (
                <div className="text-2xl font-soft font-bold mb-3">
                  Record Your Reading ✍🏻
                </div>
              )}
              <BookSearch
                embedded
                fromPost={handleBookFromSearch}
                onResultsChange={setShowingSearchResults}
                initialSearch={handedSearch.current}
                onSearchChange={tracksSearch ? handleSearchChange : undefined}
              />
              {!showingSearchResults && (
                <div className="mt-1 mb-2">
                  <div className="mb-2 ml-1 font-soft font-bold text-stone-800 dark:text-stone-200">
                    Your shelf
                  </div>
                  {loadingReadings ? (
                    <div className="flex justify-center items-center min-h-[100px]">
                      <CircularProgress size={20} />
                    </div>
                  ) : shelf.length >= 1 ? (
                    <div className="w-full overflow-x-auto">
                      <BookArray
                        books={shelf}
                        handleSelect={handleSelectFromShelf}
                        width={"70px"}
                        height={"100px"}
                        draftBookIds={draftBookIds}
                      />
                    </div>
                  ) : postedTitle || hasBooks ? (
                    <div lang="ja" className="ml-1 text-sm font-soft text-zinc-500 dark:text-zinc-400">
                      上の検索から、次の本を記録できます
                    </div>
                  ) : readingsFailed ? null : (
                    <div className="ml-1 text-sm font-soft text-zinc-500 dark:text-zinc-400">
                      Search above to add your first book.
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {selectedBook && (
            <div>
              <Box
                sx={{
                  position: "sticky",
                  top: "65px",
                  zIndex: 1,
                  bgcolor: "background.paper",
                  pt: 0.25,
                  pb: 1,
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    bgcolor: "background.default",
                    borderRadius: 2,
                    p: 1,
                  }}
                >
                  <motion.div whileTap={{ scale: 0.9 }}>
                    <IconButton
                      size="small"
                      onClick={handleChangeBook}
                      aria-label="Back to your shelf"
                    >
                      <ArrowBackRoundedIcon />
                    </IconButton>
                  </motion.div>
                  <Book
                    key={selectedBook.bookId}
                    book={headerBook}
                    width={"44px"}
                    height={"62px"}
                  />
                  <div className="min-w-0 flex-1" ref={headerRef}>
                    <div className="font-soft font-bold text-base truncate">
                      {selectedBook.title}
                    </div>
                    <div className="font-soft text-sm text-zinc-500 dark:text-zinc-400 truncate mb-1">
                      {headerBook.author}
                    </div>
                    <ReadingStatusChip
                      value={displayedStatus}
                      onChange={handleStatusChange}
                      onDelete={handleDeleteReading}
                      canDelete={!!selectedReading}
                      disabled={changingStatus || loadingReadings}
                    />
                  </div>
                </Box>
              </Box>

              <Divider sx={{ mt: 1, mb: 1 }} />

              <div className="mt-2 mb-1">
                <RecordModeToggle value={mode} onChange={setMode} quoteCount={bookHighlights.length} />
              </div>

              {/* 両パネルともmountしたまま非表示で切り替える。作り直すと下書きの自動保存(800ms)と競合するため。 */}
              <div
                className="mt-2"
                style={{ display: mode === "review" ? "block" : "none" }}
              >
                {selectedReading?.statusType !== "DONE" && (
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 font-soft mb-2">
                    Posting is public on your profile, and marks this book as Completed.
                  </div>
                )}
                {loadingDrafts || loadingPosts ? (
                  <div className="flex justify-center items-center min-h-[150px]">
                    <CircularProgress size={20} />
                  </div>
                ) : (
                  <ReadingRegister
                    ref={reviewRef}
                    key={`${selectedBook.bookId}-${discardVersion}`}
                    book={selectedBook}
                    reading={selectedReading}
                    isRecommended={recommendedBefore}
                    statusType="DONE"
                    initialValues={
                      selectedDraft && {
                        rate: selectedDraft.rate,
                        thoughts: selectedDraft.thoughts,
                        recommended: selectedDraft.recommended,
                      }
                    }
                    onDraftChange={handleDraftChange}
                    updated={handlePosted}
                    showReadDate
                    draftStatusSlot={
                      <span
                        className={`font-soft text-zinc-500 dark:text-zinc-400 hover:no-underline ${draftStatus === "error" ? "text-red-500" : ""}`}
                      >
                        {draftLabel}
                      </span>
                    }
                    draftDiscardSlot={
                      selectedDraft && (
                        <button
                          type="button"
                          className="font-soft text-xs underline text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                          onClick={handleDiscardDraft}
                        >
                          Discard
                        </button>
                      )
                    }
                    renderQuotePicker={(onInsert) => (
                      <QuotePicker bookId={selectedBook.bookId} onInsert={onInsert} />
                    )}
                  />
                )}
              </div>

              <div
                className="mt-2"
                style={{ display: mode === "highlight" ? "block" : "none" }}
              >
                <div className="flex justify-end -mt-1 mb-1">
                  <IconButton
                    size="small"
                    aria-label="How Quotes work"
                    onClick={() => setShowQuotesIntro(true)}
                  >
                    <HelpOutlineRoundedIcon fontSize="small" />
                  </IconButton>
                </div>
                <HighlightComposer
                  book={selectedBook}
                  reading={selectedReading}
                  entryPoint="record"
                  autoFocus={false}
                  showBookInfo={false}
                />
                {bookHighlights.length > 0 && (
                  <div className="mt-3">
                    <HighlightList
                      highlights={bookHighlights}
                      isOwner
                      ownerId={userId}
                      showBook={false}
                      onUseInReview={handleUseInReview}
                    />
                  </div>
                )}
                <QuotesIntroDialog open={showQuotesIntro} onClose={handleCloseQuotesIntro} />
              </div>
            </div>
          )}
        </Box>
      </motion.div>
      {pickingReadDate && (
        <ReadDateDialog
          onClose={() => setPickingReadDate(false)}
          onSave={(date) => writeStatus("DONE", readDateParams(date))}
        />
      )}
    </div>
  );
};
