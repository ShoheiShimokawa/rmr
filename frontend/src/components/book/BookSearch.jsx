import React, { useState, useEffect } from "react";
import { statusTypeStr, judgeIcon } from "../../badge/index";
import { useContext } from "react";
import UserContext from "../UserProvider";
import { findBooks } from "../../api/book";
import { Paper, CircularProgress } from "@mui/material";
import { SearchResultCard } from "./SearchResultCard";
import {
  compareVolumes,
  fillFromEditions,
  groupSearchResults,
  parseWorkTitle,
} from "./bookGrouping";
import {
  CATEGORIES,
  categoryOf,
  filterByQuery,
  normalizeForMatch,
} from "./searchFilter";
import { isBlank, toBookFromSearchResult } from "../../util";
import InputBase from "@mui/material/InputBase";
import IconButton from "@mui/material/IconButton";
import SearchIcon from "@mui/icons-material/Search";
import CloseIcon from "@mui/icons-material/Close";
import { useReadingsByUser } from "../../hooks/useReading";
import { usePostCounts } from "../../hooks/usePost";
import { BookDetail } from "./BookDetail";
import { CustomDialog } from "../../ui/CustomDialog";
import {
  Button,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import { useNotify } from "../../hooks/NotifyProvider";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useBookSuggestions } from "../../hooks/useBookSuggestions";
import { FaBook } from "react-icons/fa";

const SUGGEST_DEBOUNCE_MS = 300;

const TitleSuggestionIcon = (props) => (
  <FaBook className="w-4 h-4 shrink-0" {...props} />
);

const AuthorSuggestionIcon = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    className="w-4 h-4 shrink-0"
    {...props}
  >
    <path
      fillRule="evenodd"
      d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z"
      clipRule="evenodd"
    />
  </svg>
);

/**
 * ブラウザのlocale(例: "ja-JP")から地域コード(例: "JP")を推定する。
 * Google Books APIのcountryパラメータは入手可否・版元情報の絞り込みであり、
 * 言語のランキングには影響しない(言語を絞るにはlangRestrictが別途必要)。
 */
const getCountryCodeFromLanguage = (lang) => {
  lang = lang || navigator.language;
  const parts = lang.split("-");
  if (parts.length === 2 && parts[1].length === 2) {
    return parts[1].toUpperCase();
  }
  return "JP";
};

/**
 * ブラウザのlocale(例: "ja-JP")から言語コード(例: "ja")を推定する。
 * Google Books APIのlangRestrictに渡し、検索結果を言語で絞り込む。
 */
const getLanguageCodeFromLocale = (lang) => {
  lang = lang || navigator.language;
  const parts = lang.split("-");
  return parts[0] ? parts[0].toLowerCase() : "ja";
};

/**
 * 検索結果を、優先言語(preferredLanguage)に一致する本が先に来るよう並べ替える。
 * Google Books APIのlangRestrictは指定してもGoogle側で無視されることがあるため、
 * 取得後にクライアント側で確実に反映させるためのソート。関連度順(元の並び)は
 * 同じ言語同士の本の中では保たれる(Array#sortは安定ソート)。
 */
export const sortByLanguagePreference = (items, preferredLanguage) => {
  const score = (item) => (item?.language === preferredLanguage ? 0 : 1);
  return [...items].sort((a, b) => score(a) - score(b));
};

/**
 * 検索結果を、優先言語の本、その中で題名が検索の言葉そのものの本、次に検索の言葉が
 * すべて書名か著者名に含まれる本の順に並べ替える。それぞれの中では表紙と著者名が
 * そろった本を先にする。題名が一致する本は巻順に、ほかの同順位は元の順序を保つ。
 * 題名の一致は巻や版の表記を除いて比べ、著者名に含まれる言葉は除いてもよい。
 */
export const sortSearchResults = (items, preferredLanguage, query) => {
  const words = query.split(/\s+/).map(normalizeForMatch).filter(Boolean);
  const rank = (item) => {
    const title = normalizeForMatch(item.title);
    const author = normalizeForMatch(item.author);
    const incomplete = item.thumbnail && author ? 0 : 1;
    const work = parseWorkTitle(item.title, item.volume);
    const wanted = [words, words.filter((word) => !author.includes(word))]
      .map((list) => list.join(""))
      .filter(Boolean);
    if (work.titles.some((t) => wanted.includes(normalizeForMatch(t)))) {
      return { score: incomplete, volumes: work.volumes };
    }
    const matches =
      words.length > 0 &&
      words.every((word) => title.includes(word) || author.includes(word));
    return { score: matches ? 2 + incomplete : 4, volumes: [] };
  };
  const byQuery = items
    .map((item) => ({ item, ...rank(item) }))
    .sort((a, b) => a.score - b.score || compareVolumes(a.volumes, b.volumes))
    .map(({ item }) => item);
  return sortByLanguagePreference(byQuery, preferredLanguage);
};

const JAPANESE_CHARACTER = /[\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Han}]/u;

/**
 * 検索の言葉が日本語を含むときは、外国語版とお試し版をothersに分ける。
 * 言語が分からない本はmainに残す。
 */
export const splitByEdition = (items, query) => {
  if (!JAPANESE_CHARACTER.test(query)) return { main: items, others: [] };
  const isOther = (item) =>
    Boolean(item.language && item.language !== "ja") ||
    Boolean(item.editionLabels?.includes("お試し版"));
  return {
    main: items.filter((item) => !isOther(item)),
    others: items.filter(isOther),
  };
};

/**
 * 本の検索窓と結果一覧。embeddedを渡すと見出しを省き、幅いっぱいに広がる
 * (PostRegisterへの埋め込み用)。onResultsChangeで検索結果を表示中かどうかを
 * 呼び出し元へ伝える(入力が空の間はfalse)。
 * onSearchChangeは検索の言葉と結果を伝え、それをinitialSearchに渡すと復元する
 * (言葉に対する結果がなければ検索する)。
 */
export const BookSearch = ({
  fromPost,
  embedded,
  onResultsChange,
  initialSearch,
  onSearchChange,
  canWriteReview,
}) => {
  const restored =
    initialSearch && initialSearch.searchedQuery === initialSearch.query
      ? initialSearch
      : null;
  const [query, setQuery] = useState(initialSearch?.query ?? "");
  const { notify } = useNotify();
  const [books, setBooks] = useState(restored?.books ?? []);
  const [searchedQuery, setSearchedQuery] = useState(
    restored?.searchedQuery ?? ""
  );
  const [showOthers, setShowOthers] = useState(restored?.showOthers ?? false);
  const [category, setCategory] = useState(restored?.category ?? "book");
  const [selectedBook, setSelectedBook] = useState();
  const [loading, setLoading] = useState(false);
  const { user } = useContext(UserContext);
  const { data: myReadings = [] } = useReadingsByUser(user?.userId);
  const postCounts = usePostCounts(books);
  const [myReading, setMyReading] = useState();
  const [open, setOpen] = useState(false);
  const [iniSearch, setIniSearch] = useState(Boolean(restored));
  // ログイン状態に関係なく、ブラウザのlocaleから一度だけ算出する
  // (以前はログイン時にしか算出しておらず、未ログイン時の検索でcountryが
  // 送られず壊れていた)。セッション中に変わるものではないのでsetterは使わない
  const [country] = useState(() => getCountryCodeFromLanguage());
  const [langRestrict] = useState(() => getLanguageCodeFromLocale());

  // 予測変換(登録済みの本のタイトル・著者からの候補)の状態
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [isComposing, setIsComposing] = useState(false);
  const debouncedQuery = useDebouncedValue(query, SUGGEST_DEBOUNCE_MS);
  const { data: suggestions = [] } = useBookSuggestions(debouncedQuery, {
    enabled: suggestOpen && !isComposing,
  });

  useEffect(() => {
    onResultsChange && onResultsChange(!isBlank(query));
  }, [query, onResultsChange]);

  useEffect(() => {
    onSearchChange &&
      onSearchChange(
        isBlank(query)
          ? null
          : {
              query,
              books,
              searchedQuery: iniSearch ? searchedQuery : null,
              showOthers,
              category,
            }
      );
  }, [
    query,
    books,
    searchedQuery,
    iniSearch,
    showOthers,
    category,
    onSearchChange,
  ]);

  const handleOpenDetail = (selectedBook) => {
    setSelectedBook(toBookFromSearchResult(selectedBook));
    const reading = judgeRead(selectedBook);
    setMyReading(reading);
    setOpen(true);
  };

  const handleCloseDetail = () => {
    setOpen(false);
  };

  const judgeRead = (book) => {
    const a = myReadings.find((b) => {
      if (book.isbn && b.book.isbn) {
        return b.book.isbn === book.isbn;
      }
      return b.book.id === book.sourceId;
    });
    if (a) {
      return (
        <Chip
          icon={judgeIcon(a.statusType)}
          label={statusTypeStr(a.statusType)}
          size="small"
        />
      );
    } else {
      return null;
    }
  };

  const searchBooks = async (searchQuery) => {
    try {
      setLoading(true);
      const result = await findBooks(searchQuery, country, langRestrict);
      const items = result.data.items || [];
      setBooks(sortSearchResults(items, langRestrict, searchQuery));
      setSearchedQuery(searchQuery);
      setShowOthers(false);
      setCategory("book");
      setIniSearch(true);
    } catch (error) {
      notify("Failed to search books.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialSearch && !restored) searchBooks(initialSearch.query);
    // マウント時に一度だけ実行する
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 引数を省略すると入力欄の現在値で検索する(候補選択時は選んだ文字列を明示的に渡す)。
  const handleSearch = (searchQuery = query) => {
    if (isBlank(searchQuery)) return;
    setSuggestOpen(false);
    setActiveSuggestionIndex(-1);
    searchBooks(searchQuery);
  };

  const handleSelectSuggestion = (suggestion) => {
    setQuery(suggestion.text);
    handleSearch(suggestion.text);
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent?.isComposing) return;

    if (suggestOpen && suggestions.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveSuggestionIndex((i) => (i + 1) % suggestions.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveSuggestionIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSuggestOpen(false);
        setActiveSuggestionIndex(-1);
        return;
      }
      if (event.key === "Enter" && activeSuggestionIndex >= 0) {
        event.preventDefault();
        handleSelectSuggestion(suggestions[activeSuggestionIndex]);
        return;
      }
    }

    if (!isBlank(query) && event.key === "Enter") {
      event.preventDefault();
      handleSearch();
    }
  };

  const handleQueryChange = (event) => {
    const next = event.target.value;
    setQuery(next);
    setActiveSuggestionIndex(-1);
    if (isBlank(next)) {
      setBooks([]);
      setIniSearch(false);
      setSuggestOpen(false);
    } else {
      setSuggestOpen(true);
    }
  };

  const handleClear = () => {
    setQuery("");
    setBooks([]);
    setIniSearch(false);
    setSuggestOpen(false);
    setActiveSuggestionIndex(-1);
  };

  const matched = filterByQuery(fillFromEditions(books), searchedQuery);
  const categories = CATEGORIES.map(({ value, label }) => {
    const split = splitByEdition(
      matched.filter((item) => categoryOf(item) === value),
      searchedQuery
    );
    return {
      value,
      label,
      ...split,
      count: groupSearchResults(split.main).length,
    };
  });
  const current = categories.find(({ value }) => value === category);
  const { main, others } = current;
  // 「本」に1件も無いときに、結果がある切り替え先
  const elsewhere =
    category === "book" && main.length === 0 && others.length === 0
      ? categories.filter((c) => c.main.length + c.others.length > 0)
      : [];

  const renderCards = (items) => (
    <div className={`container mx-auto ${embedded ? "" : "px-3"}`}>
      {groupSearchResults(items).map(({ key, comic, editions }) => (
        <SearchResultCard
          key={key}
          comic={comic}
          editions={editions}
          judgeRead={judgeRead}
          postCounts={postCounts}
          onSelect={(book) =>
            !fromPost ? handleOpenDetail(book) : fromPost(book)
          }
        />
      ))}
    </div>
  );

  return (
    <div>
      <CustomDialog open={open} title="detail" onClose={handleCloseDetail}>
        <BookDetail
          reading={myReading}
          book={selectedBook}
          canWriteReview={canWriteReview}
        />
      </CustomDialog>
      {!embedded && (
        <h1 className="text-2xl font-soft font-bold mx-3 mt-4 mb-4">
          Explore Books
        </h1>
      )}
      <div className="my-1">
        <div
          style={{
            position: "relative",
            ...(embedded ? undefined : { margin: "0 12px" }),
          }}
        >
          <Paper
            component="form"
            elevation={0}
            sx={{
              p: "2px 8px",
              display: "flex",
              alignItems: "center",
              minHeight: 48,
              borderRadius: 999,
              bgcolor: "action.hover",
              backgroundImage: "none",
              mb: 2,
            }}
          >
            <InputBase
              sx={{
                ml: 1,
                flex: 1,
                fontFamily: "inherit",
                "& input::placeholder": { color: "text.secondary", opacity: 1 },
              }}
              placeholder="Search books by title or author"
              value={query}
              onChange={handleQueryChange}
              onKeyDown={handleKeyDown}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              onFocus={() => !isBlank(query) && setSuggestOpen(true)}
              onBlur={() => {
                // 候補クリックはonMouseDownでpreventDefaultしてフォーカスを保つため、
                // ここで閉じても選択のクリックは先に処理される。
                setTimeout(() => setSuggestOpen(false), 100);
              }}
              role="combobox"
              aria-expanded={suggestOpen && suggestions.length > 0}
              aria-autocomplete="list"
            />
            {!isBlank(query) && (
              <IconButton
                type="button"
                sx={{ p: "10px" }}
                aria-label="clear search"
                onClick={handleClear}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton
              type="button"
              sx={{ p: "10px" }}
              aria-label="search"
              onClick={() => {
                handleSearch();
              }}
            >
              <SearchIcon />
            </IconButton>
          </Paper>
          {suggestOpen && !isComposing && suggestions.length > 0 && (
            <Paper
              role="listbox"
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                zIndex: 10,
                mt: "-4px",
                maxHeight: 280,
                overflowY: "auto",
              }}
            >
              {suggestions.map((suggestion, index) => (
                <div
                  key={`${suggestion.type}-${suggestion.text}`}
                  role="option"
                  aria-selected={index === activeSuggestionIndex}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleSelectSuggestion(suggestion)}
                  onMouseEnter={() => setActiveSuggestionIndex(index)}
                  className="px-3 py-2 text-sm font-soft cursor-pointer flex items-center gap-2"
                  style={{
                    backgroundColor:
                      index === activeSuggestionIndex ? "rgba(127,127,127,0.15)" : undefined,
                  }}
                >
                  <span className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    {suggestion.type === "AUTHOR" ? (
                      <AuthorSuggestionIcon aria-hidden="true" />
                    ) : (
                      <TitleSuggestionIcon aria-hidden="true" />
                    )}
                    <span className="sr-only">
                      {suggestion.type === "AUTHOR" ? "Author" : "Title"}
                    </span>
                  </span>
                  <span className="truncate">{suggestion.text}</span>
                </div>
              ))}
            </Paper>
          )}
        </div>
      </div>
      {loading && (
        <div className="flex justify-center items-center min-h-[300px]">
          <CircularProgress />
        </div>
      )}
      <>
        {!iniSearch ? (
          <div></div>
        ) : (
          <>
            {matched.length > 0 && (
              <div className="flex justify-center mb-3">
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={category}
                  onChange={(event, value) => value && setCategory(value)}
                  sx={{
                    gap: 1,
                    "& .MuiToggleButton-root": {
                      border: 0,
                      borderRadius: 999,
                      minHeight: 44,
                      textTransform: "none",
                    },
                  }}
                >
                  {categories.map(({ value, label, count }) => (
                    <ToggleButton key={value} value={value} sx={{ px: 2 }}>
                      {label} ({count})
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
              </div>
            )}
            {matched.length === 0 ? (
              <div className="font-soft text-center text-sm text-zinc-600 dark:text-zinc-400">
                No results were found. Try fewer keywords, check for typos,
                or search using the original title.
              </div>
            ) : main.length === 0 ? (
              <div className="font-soft text-center text-sm text-zinc-600 dark:text-zinc-400">
                {others.length > 0
                  ? "日本語の製品版は見つかりませんでした。"
                  : `${current.label}は見つかりませんでした。`}
                {elsewhere.length > 0 && (
                  <div>
                    {elsewhere.map(({ label }) => label).join("と")}
                    に結果があります。上の切り替えで見られます。
                  </div>
                )}
              </div>
            ) : (
              renderCards(main)
            )}
            {others.length > 0 && (
              <>
                <div className="flex justify-center my-3">
                  <Button
                    aria-expanded={showOthers}
                    onClick={() => setShowOthers((value) => !value)}
                  >
                    外国語版・お試し版も見る
                  </Button>
                </div>
                {showOthers && renderCards(others)}
              </>
            )}
          </>
        )}
      </>
    </div>
  );
};
