import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  BookSearch,
  sortByLanguagePreference,
  sortSearchResults,
  splitSearchResults,
} from "./BookSearch";
import UserContext from "../UserProvider";
import { findBooks } from "../../api/book";
import { useReadingsByUser } from "../../hooks/useReading";
import { useBookSuggestions } from "../../hooks/useBookSuggestions";

jest.mock("../../api/book", () => ({ findBooks: jest.fn() }));
jest.mock("../../hooks/useReading", () => ({ useReadingsByUser: jest.fn() }));
jest.mock("../../hooks/usePost", () => ({ usePostCounts: () => new Map() }));
jest.mock("../../hooks/useBookSuggestions", () => ({
  useBookSuggestions: jest.fn(),
}));
jest.mock("../../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: () => {} }),
}));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("./Book", () => ({ Book: () => null }));
jest.mock("./BookDetail", () => ({ BookDetail: () => null }));

const book = (sourceId, language) => ({ sourceId, language });

describe("sortByLanguagePreference", () => {
  test("優先言語の本を先頭に、それ以外は元の順序を保ったまま並べる", () => {
    const items = [
      book("en-1", "en"),
      book("ja-1", "ja"),
      book("en-2", "en"),
      book("ja-2", "ja"),
    ];

    const sorted = sortByLanguagePreference(items, "ja");

    expect(sorted.map((b) => b.sourceId)).toEqual([
      "ja-1",
      "ja-2",
      "en-1",
      "en-2",
    ]);
  });

  test("優先言語の本が無ければ元の順序のまま返す", () => {
    const items = [book("en-1", "en"), book("fr-1", "fr")];

    const sorted = sortByLanguagePreference(items, "ja");

    expect(sorted.map((b) => b.sourceId)).toEqual(["en-1", "fr-1"]);
  });

  test("元の配列を破壊しない", () => {
    const items = [book("en-1", "en"), book("ja-1", "ja")];

    sortByLanguagePreference(items, "ja");

    expect(items.map((b) => b.sourceId)).toEqual(["en-1", "ja-1"]);
  });

  test("空配列を渡してもエラーにならない", () => {
    expect(sortByLanguagePreference([], "ja")).toEqual([]);
  });
});

describe("sortSearchResults", () => {
  const result = (sourceId, title, author, thumbnail, language = "ja") => ({
    sourceId,
    title,
    author,
    thumbnail,
    language,
  });
  const cover = "https://example.com/cover.jpg";
  const ids = (items) => items.map((b) => b.sourceId);

  test("書名が合う本を先に、その中では表紙と著者名がそろった本を先に並べる", () => {
    const items = [
      result("bare", "星の旅", undefined, undefined),
      result("magazine-1", "月刊誌 1月号", "編集部", cover),
      result("magazine-2", "月刊誌 2月号", "編集部", cover),
      result("magazine-3", "月刊誌 3月号", "編集部", cover),
      result("no-cover", "星の旅 下", "見本著者", null),
      result("no-author", "星の旅 外伝", "", cover),
      result("full", "星の旅 上", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅"))).toEqual([
      "full",
      "bare",
      "no-cover",
      "no-author",
      "magazine-1",
      "magazine-2",
      "magazine-3",
    ]);
  });

  test("記号、空白、全角と半角、大文字と小文字の違いを無視する", () => {
    const items = [
      result("other", "別の本", "別の著者", cover),
      result("kana", "ハリー・ポッター", "見本著者", cover),
      result("latin", "ＡＢＣ: Guide", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "ハリーポッター"))[0]).toBe("kana");
    expect(ids(sortSearchResults(items, "ja", "ﾊﾘｰﾎﾟｯﾀｰ"))[0]).toBe("kana");
    expect(ids(sortSearchResults(items, "ja", "abcguide"))[0]).toBe("latin");
  });

  test("空白で区切った言葉は、すべて書名か著者名に含まれる本を合う本とする", () => {
    const items = [
      result("title-only", "星の旅", "別の著者", cover),
      result("both", "星の旅", "見本 太郎", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅　見本太郎"))).toEqual([
      "both",
      "title-only",
    ]);
  });

  test("言語の一致を、検索の言葉の一致より優先する", () => {
    const items = [
      result("en-match", "星の旅", "見本著者", cover, "en"),
      result("ja-other", "別の本", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅"))).toEqual([
      "ja-other",
      "en-match",
    ]);
  });

  test("検索の言葉が記号だけのときは言語だけで並べる", () => {
    const items = [
      result("en", "A", "B", cover, "en"),
      result("ja-bare", "星", undefined, undefined),
      result("ja-full", "旅", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "・!?"))).toEqual([
      "ja-bare",
      "ja-full",
      "en",
    ]);
  });
});

describe("splitSearchResults", () => {
  const result = (sourceId, title, author) => ({ sourceId, title, author });
  const ids = (items) => items.map((b) => b.sourceId);

  test("言葉が合い著者名もある本を先に、残りをほかの本に、順序を保って分ける", () => {
    const items = [
      result("no-author", "星の旅", undefined),
      result("match-1", "星の旅 上", "見本著者"),
      result("other", "月刊誌", "編集部"),
      result("match-2", "星の旅 下", "見本著者"),
    ];

    const { primary, others } = splitSearchResults(items, "星の旅");

    expect(ids(primary)).toEqual(["match-1", "match-2"]);
    expect(ids(others)).toEqual(["no-author", "other"]);
  });

  test("先に見せる本が無ければ、すべてを先に見せる", () => {
    const items = [
      result("no-author", "星の旅", ""),
      result("other", "月刊誌", "編集部"),
    ];

    const { primary, others } = splitSearchResults(items, "星の旅");

    expect(ids(primary)).toEqual(["no-author", "other"]);
    expect(others).toEqual([]);
  });
});

describe("BookSearch の検索結果", () => {
  const TOGGLE = /ほかの結果を見る/;
  const result = (sourceId, title, author) => ({
    sourceId,
    title,
    author,
    language: "ja",
  });
  const items = [
    result("match", "星の旅 上", "見本著者"),
    result("bare", "星の旅", undefined),
    result("magazine", "月刊誌", "編集部"),
  ];

  beforeEach(() => {
    useReadingsByUser.mockReturnValue({ data: [] });
    useBookSuggestions.mockReturnValue({ data: [] });
    findBooks.mockResolvedValue({ data: { items } });
  });

  const search = (query) => {
    fireEvent.change(
      screen.getByPlaceholderText("Search books by title or author"),
      { target: { value: query } }
    );
    fireEvent.click(screen.getByRole("button", { name: "search" }));
  };

  const renderSearch = () =>
    render(
      <UserContext.Provider value={{ user: null }}>
        <BookSearch />
      </UserContext.Provider>
    );

  test("ほかの結果は件数つきでまとめ、押すと開き、もう一度押すと閉じる", async () => {
    renderSearch();
    search("星の旅");

    const toggle = await screen.findByRole("button", {
      name: "ほかの結果を見る(2件)",
    });
    expect(screen.getByText("星の旅 上")).toBeInTheDocument();
    expect(screen.queryByText("月刊誌")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText("星の旅")).toBeInTheDocument();
    expect(screen.getByText("月刊誌")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.queryByText("月刊誌")).not.toBeInTheDocument();
  });

  test("先に見せる本が無ければ全部出し、ボタンは出さない", async () => {
    renderSearch();
    search("海");

    expect(await screen.findByText("月刊誌")).toBeInTheDocument();
    expect(screen.getByText("星の旅 上")).toBeInTheDocument();
    expect(screen.getByText("星の旅")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: TOGGLE })).not.toBeInTheDocument();
  });

  test("新しく検索すると、閉じた状態に戻る", async () => {
    renderSearch();
    search("星の旅");
    fireEvent.click(await screen.findByRole("button", { name: TOGGLE }));

    search("星の旅 上");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: TOGGLE })).toHaveAttribute(
        "aria-expanded",
        "false"
      )
    );
    expect(screen.queryByText("月刊誌")).not.toBeInTheDocument();
  });
});
