import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PostRegister, recentShelf } from "./PostRegister";
import UserContext from "./UserProvider";
import { registerBook } from "../api/book";
import { useReading, useReadingsByUser } from "../hooks/useReading";
import { useReadingDraft, useReadingDrafts } from "../hooks/useReadingDraft";
import { useMyHighlights } from "../hooks/useHighlight";
import { usePostsByBook } from "../hooks/usePost";

jest.mock("../api/book", () => ({ registerBook: jest.fn() }));
jest.mock("../hooks/useFilledBook", () => ({
  useFilledBook: (book) => ({ book }),
}));
jest.mock("../hooks/useReading", () => ({
  useReading: jest.fn(),
  useReadingsByUser: jest.fn(),
}));
jest.mock("../hooks/useReadingDraft", () => ({
  draftStatusLabel: () => "",
  hasDraftContent: ({ rate, thoughts }) => !!rate || !!thoughts,
  useReadingDraft: jest.fn(),
  useReadingDrafts: jest.fn(),
}));
jest.mock("../hooks/useHighlight", () => ({ useMyHighlights: jest.fn() }));
jest.mock("../hooks/usePost", () => ({ usePostsByBook: jest.fn() }));
jest.mock("../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: () => {} }),
}));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("./book/Book", () => ({ Book: () => null }));
jest.mock("./book/BookArray", () => ({
  BookArray: ({ books, handleSelect }) =>
    books.map((r) => (
      <button key={r.book.bookId} onClick={() => handleSelect(r)}>
        {r.book.title}
      </button>
    )),
}));
jest.mock("./book/BookSearch", () => ({
  BookSearch: ({ fromPost }) => (
    <button onClick={() => fromPost({ title: "Sample Book" })}>pick from search</button>
  ),
}));
jest.mock("./book/ReadingStatusChip", () => ({ ReadingStatusChip: () => null }));
jest.mock("./highlight/RecordModeToggle", () => ({ RecordModeToggle: () => null }));
jest.mock("./highlight/HighlightComposer", () => ({ HighlightComposer: () => null }));
jest.mock("./highlight/HighlightList", () => ({ HighlightList: () => null }));
jest.mock("./highlight/QuotePicker", () => ({ QuotePicker: () => null }));
jest.mock("./highlight/QuotesIntroDialog", () => ({ QuotesIntroDialog: () => null }));

const reading = (overrides) => ({
  readingId: 1,
  statusType: "NONE",
  book: { bookId: 1 },
  ...overrides,
});

describe("PostRegister", () => {
  const FIRST_BOOK = "Search above to add your first book.";
  const NEXT_BOOK = "上の検索から、次の本を記録できます";
  const POSTED = "「Sample Book」を記録しました";

  let registerReading;

  const setReadings = (result) =>
    useReadingsByUser.mockReturnValue({ data: [], isLoading: false, ...result });

  beforeEach(() => {
    window.scrollTo = jest.fn();
    registerReading = jest.fn().mockResolvedValue({});
    useReading.mockReturnValue({ registerReading });
    useReadingDrafts.mockReturnValue({ data: [] });
    useReadingDraft.mockReturnValue({ saveDraft: jest.fn(), deleteDraft: jest.fn() });
    useMyHighlights.mockReturnValue({ data: [] });
    usePostsByBook.mockReturnValue({ data: [] });
    registerBook.mockResolvedValue({ data: { bookId: 1, title: "Sample Book" } });
    setReadings({});
  });

  const renderPage = (state) =>
    render(
      <UserContext.Provider value={{ user: { userId: 1, handle: "sample" } }}>
        <MemoryRouter initialEntries={[{ pathname: "/postRegister", state }]}>
          <Routes>
            <Route path="/postRegister" element={<PostRegister />} />
            <Route path="/sample" element={<p>my page</p>} />
          </Routes>
        </MemoryRouter>
      </UserContext.Provider>
    );

  const post = async () => {
    // 入力欄の購読(effect)まで反映してから書き込む
    await act(async () => {
      fireEvent.click(screen.getByText("pick from search"));
    });
    fireEvent.change(screen.getByPlaceholderText("Share your thoughts or feelings!"), {
      target: { value: "good" },
    });
    const button = screen.getByRole("button", { name: "Post" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
  };

  test("投稿すると題名と「記録しました」を出し、最初の本の案内は出さない", async () => {
    renderPage();

    await post();

    expect(await screen.findByText(POSTED)).toBeInTheDocument();
    expect(screen.getByText(NEXT_BOOK)).toBeInTheDocument();
    expect(screen.queryByText(FIRST_BOOK)).not.toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  test("おすすめにした投稿は、直して投稿してもおすすめのままにする", async () => {
    const updateReading = jest.fn().mockResolvedValue({});
    useReading.mockReturnValue({ registerReading, updateReading });
    setReadings({
      data: [reading({ statusType: "DONE", rate: 5, thoughts: "before" })],
    });
    usePostsByBook.mockReturnValue({
      data: [{ postId: 1, postType: "RECOMMENDED", reading: { readingId: 1 } }],
    });
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByText("pick from search"));
    });

    fireEvent.change(
      screen.getByPlaceholderText("Tell us why you'd recommend this book!"),
      { target: { value: "good" } }
    );
    const button = screen.getByRole("button", { name: "Post" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() =>
      expect(updateReading).toHaveBeenCalledWith(
        expect.objectContaining({ recommended: true, thoughts: "good" }),
        expect.anything()
      )
    );
  });

  test("選んだ過去の日付を付けて投稿する", async () => {
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByText("pick from search"));
    });

    fireEvent.change(screen.getByLabelText("読み終えた日"), {
      target: { value: "2026-01-05" },
    });
    fireEvent.change(screen.getByPlaceholderText("Share your thoughts or feelings!"), {
      target: { value: "good" },
    });
    const button = screen.getByRole("button", { name: "Post" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() =>
      expect(registerReading).toHaveBeenCalledWith(
        expect.objectContaining({ readDate: "2026-01-05" }),
        expect.anything()
      )
    );
  });

  test("読了の本は記録済みの日付を入れておき、変えなければ日付を送らない", async () => {
    const updateReading = jest.fn().mockResolvedValue({});
    useReading.mockReturnValue({ registerReading, updateReading });
    setReadings({
      data: [
        reading({
          statusType: "DONE",
          rate: 0,
          thoughts: "",
          readDate: "2026-02-10T12:00:00",
          book: { bookId: 1, title: "Sample Book" },
        }),
      ],
    });
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sample Book" }));
    });

    expect(screen.getByLabelText("読み終えた日")).toHaveValue("2026-02-10");
    fireEvent.change(screen.getByPlaceholderText("Share your thoughts or feelings!"), {
      target: { value: "good" },
    });
    const button = screen.getByRole("button", { name: "Post" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() => expect(updateReading).toHaveBeenCalled());
    expect(updateReading.mock.calls[0][0]).not.toHaveProperty("readDate");
  });

  test("「マイページで見る」で自分のページへ移る", async () => {
    renderPage();
    await post();

    fireEvent.click(await screen.findByRole("button", { name: "マイページで見る" }));

    expect(screen.getByText("my page")).toBeInTheDocument();
  });

  test("次の本を選ぶと、お知らせは消える", async () => {
    renderPage();
    await post();
    await screen.findByText(POSTED);

    fireEvent.click(screen.getByText("pick from search"));
    fireEvent.click(await screen.findByRole("button", { name: "Back to your shelf" }));

    expect(screen.queryByText(POSTED)).not.toBeInTheDocument();
  });

  test("投稿に失敗したら「記録しました」を出さず、書いた内容を残す", async () => {
    registerReading.mockRejectedValue(new Error("Network Error"));
    renderPage();

    await post();

    await waitFor(() => expect(registerReading).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Post" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("good")).toBeInTheDocument();
    expect(screen.queryByText(POSTED)).not.toBeInTheDocument();
  });

  test("引き継いだ本は、選ばれた状態で感想の入力から始まる", async () => {
    renderPage({ book: { id: "sample-id" } });

    expect(
      await screen.findByPlaceholderText("Share your thoughts or feelings!")
    ).toBeInTheDocument();
    expect(registerBook).toHaveBeenCalledWith({ id: "sample-id" });
  });

  test("引き継いだ本を準備できなければ、本を選ぶ画面を出す", async () => {
    registerBook.mockRejectedValue(new Error("Network Error"));

    renderPage({ book: { id: "sample-id" } });

    expect(await screen.findByText("pick from search")).toBeInTheDocument();
  });

  test("本棚に1冊もなければ、最初の本の案内を出す", () => {
    renderPage();

    expect(screen.getByText(FIRST_BOOK)).toBeInTheDocument();
  });

  test("本がすべて投稿済みなら、次の本の案内を出す", () => {
    setReadings({
      data: [reading({ statusType: "DONE", rate: 4, thoughts: "" })],
    });

    renderPage();

    expect(screen.getByText(NEXT_BOOK)).toBeInTheDocument();
    expect(screen.queryByText(FIRST_BOOK)).not.toBeInTheDocument();
  });

  test("本棚を読み込めなければ、最初の本の案内を出さない", () => {
    setReadings({ data: undefined, isError: true });

    renderPage();

    expect(screen.queryByText(FIRST_BOOK)).not.toBeInTheDocument();
  });
});

describe("recentShelf", () => {
  test("削除済み(INVALID)を除外する", () => {
    const readings = [
      reading({ readingId: 1, statusType: "NONE", book: { bookId: 1 } }),
      reading({ readingId: 3, statusType: "DOING", book: { bookId: 3 } }),
      reading({ readingId: 4, statusType: "INVALID", book: { bookId: 4 } }),
    ];

    const result = recentShelf(readings);

    expect(result.map((r) => r.readingId).sort()).toEqual([1, 3]);
  });

  test("Post済み(DONEでrateかthoughtsがある)は棚から除外し、未投稿(DONEだが空)は含める", () => {
    const readings = [
      reading({ readingId: 1, statusType: "DONE", book: { bookId: 1 }, rate: 4, thoughts: "" }),
      reading({
        readingId: 2,
        statusType: "DONE",
        book: { bookId: 2 },
        rate: 0,
        thoughts: "great read",
      }),
      reading({ readingId: 3, statusType: "DONE", book: { bookId: 3 }, rate: 0, thoughts: "" }),
    ];

    const result = recentShelf(readings);

    expect(result.map((r) => r.readingId)).toEqual([3]);
  });

  test("最後にさわった日時(updateDate優先)の新しい順に並べる", () => {
    const readings = [
      reading({
        readingId: 1,
        book: { bookId: 1 },
        registerDate: "2026-01-01T00:00:00Z",
        toReadDate: "2026-01-01T00:00:00Z",
        updateDate: "2026-01-01T00:00:00Z",
      }),
      reading({
        readingId: 2,
        statusType: "DOING",
        book: { bookId: 2 },
        registerDate: "2026-01-02T00:00:00Z",
        readingDate: "2026-01-05T00:00:00Z",
      }),
      reading({
        readingId: 3,
        statusType: "DONE",
        book: { bookId: 3 },
        registerDate: "2026-01-03T00:00:00Z",
        updateDate: "2026-01-10T00:00:00Z",
      }),
    ];

    const result = recentShelf(readings);

    expect(result.map((r) => r.readingId)).toEqual([3, 2, 1]);
  });

  test("日付が全く無い読書は末尾に回す(新しい方が先)", () => {
    const readings = [
      reading({ readingId: 1, book: { bookId: 1 } }),
      reading({
        readingId: 2,
        book: { bookId: 2 },
        toReadDate: "2026-01-01T00:00:00Z",
      }),
    ];

    const result = recentShelf(readings);

    expect(result.map((r) => r.readingId)).toEqual([2, 1]);
  });

  test("上限を超えた分は新しい順に切り捨てる", () => {
    const readings = Array.from({ length: 5 }, (_, i) =>
      reading({
        readingId: i + 1,
        book: { bookId: i + 1 },
        updateDate: `2026-01-0${i + 1}T00:00:00Z`,
      })
    );

    const result = recentShelf(readings, 3);

    expect(result.map((r) => r.readingId)).toEqual([5, 4, 3]);
  });

  test("元の配列を破壊しない", () => {
    const readings = [
      reading({ readingId: 1, book: { bookId: 1 } }),
      reading({ readingId: 2, book: { bookId: 2 } }),
    ];
    const original = [...readings];

    recentShelf(readings);

    expect(readings).toEqual(original);
  });

  test("空配列やundefinedを渡してもエラーにならない", () => {
    expect(recentShelf([])).toEqual([]);
    expect(recentShelf(undefined)).toEqual([]);
  });
});
