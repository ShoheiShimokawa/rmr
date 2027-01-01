import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import UserContext from "../UserProvider";
import { BookDetail } from "./BookDetail";
import { registerBook } from "../../api/book";
import { useRequireLogin } from "../../hooks/useRequireLogin";
import { useReading, useReadingsByBook } from "../../hooks/useReading";
import { useReadingDraft, useReadingDrafts } from "../../hooks/useReadingDraft";
import { usePostsByBook } from "../../hooks/usePost";

jest.mock("../../api/book", () => ({ registerBook: jest.fn() }));
jest.mock("../../hooks/useFilledBook", () => ({
  useFilledBook: (book) => ({ book }),
}));
jest.mock("../../hooks/useRequireLogin", () => ({ useRequireLogin: jest.fn() }));
jest.mock("../../hooks/useReading", () => ({
  useReading: jest.fn(),
  useReadingsByBook: jest.fn(),
}));
jest.mock("../../hooks/useReadingDraft", () => ({
  draftStatusLabel: () => "",
  useReadingDraft: jest.fn(),
  useReadingDrafts: jest.fn(),
}));
jest.mock("../../hooks/usePost", () => ({ usePostsByBook: jest.fn() }));
const mockNotify = jest.fn();
jest.mock("../../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: mockNotify }),
}));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("../Post", () => ({ Post: () => null }));
jest.mock("../ReadingRegister", () => ({
  ReadingRegister: () => <div>review form</div>,
}));
jest.mock("../ReadingTimeline", () => ({
  ReadingTimeline: ({ onEditReadDate }) =>
    onEditReadDate ? <button onClick={onEditReadDate}>edit date</button> : null,
}));
jest.mock("../highlight/BookHighlightsSection", () => ({
  BookHighlightsSection: () => null,
}));
jest.mock("./BookWithDesc", () => ({ BookWithDesc: () => null }));
jest.mock("./RelatedComments", () => ({
  RelatedComments: () => <div>related comments</div>,
  hasThoughts: (post) => Boolean(post.reading?.thoughts?.trim()),
}));
jest.mock("./OtherVolumes", () => ({ OtherVolumes: () => null }));
jest.mock("./WriteReviewButton", () => ({
  WriteReviewButton: () => <div>write review button</div>,
}));

const JA = "本棚・星・感想は、プロフィールなどで誰でも見られます";
const EN =
  "Your bookshelf, ratings and reviews are visible to anyone, on your profile and elsewhere.";

const book = { id: "sample-id", title: "Title" };

const renderAs = (user) =>
  render(
    <UserContext.Provider value={{ user }}>
      <BookDetail book={book} />
    </UserContext.Provider>
  );

const readingOf = (statusType) => ({
  readingId: 10,
  statusType,
  rate: 0,
  thoughts: "",
  user: { userId: 1, name: "reader" },
  book: { bookId: 1 },
});

const completed = {
  bookId: 1,
  userId: 1,
  rate: 0,
  thoughts: "",
  description: "",
  statusType: "DONE",
  readDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  zone: expect.any(String),
};

const saveDate = () =>
  fireEvent.click(screen.getByRole("button", { name: "保存" }));

describe("BookDetail", () => {
  let registerReading;

  beforeEach(() => {
    registerReading = jest.fn().mockResolvedValue({});
    useRequireLogin.mockReturnValue({
      isLoggedIn: () => true,
      LoginDialog: () => null,
      showLoginDialog: false,
    });
    useReading.mockReturnValue({ registerReading });
    useReadingsByBook.mockReturnValue({ data: [] });
    useReadingDrafts.mockReturnValue({ data: [] });
    useReadingDraft.mockReturnValue({});
    usePostsByBook.mockReturnValue({ data: [] });
  });

  test.each([
    ["感想がない本", [], true],
    ["星だけの本", [{ postId: 1, reading: { thoughts: "" } }], true],
    ["文章の感想がある本", [{ postId: 1, reading: { thoughts: "good" } }], false],
  ])("%sで、関連する感想の欄を出すか決める", (_, data, shown) => {
    usePostsByBook.mockReturnValue({ data });

    render(
      <UserContext.Provider value={{ user: null }}>
        <BookDetail book={{ ...book, author: "見本著者" }} />
      </UserContext.Provider>
    );

    expect(screen.queryByText("related comments") !== null).toBe(shown);
  });

  test("版が複数ある本は、この版に感想があっても関連する感想の欄を出す", () => {
    usePostsByBook.mockReturnValue({
      data: [{ postId: 1, reading: { thoughts: "good" } }],
    });

    render(
      <UserContext.Provider value={{ user: null }}>
        <BookDetail book={book} editionBookIds={[1, 2]} />
      </UserContext.Provider>
    );

    expect(screen.getByText("related comments")).toBeInTheDocument();
  });

  test("未ログインでも、ボタンを押す前に公開範囲の説明が見える", () => {
    renderAs(null);

    expect(screen.getByText("Add bookshelf")).toBeInTheDocument();
    expect(screen.getByText(JA)).toBeVisible();
    expect(screen.getByText(EN)).toBeVisible();
  });

  test("未ログインでAdd bookshelfを押すと、理由とログインへのリンクを出す", () => {
    render(
      <MemoryRouter>
        <UserContext.Provider value={{ user: null }}>
          <BookDetail book={book} />
        </UserContext.Provider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Add bookshelf"));

    expect(
      screen.getByText("本棚に残すにはログインが必要です")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "ログインする" })
    ).toHaveAttribute("href", "/login");
    expect(screen.queryByText("To Read")).not.toBeInTheDocument();
  });

  test("感想の窓にも公開範囲の説明を出す", async () => {
    useReadingsByBook.mockReturnValue({ data: [readingOf("DONE")] });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByRole("button", { name: "感想を書く" }));

    expect(await screen.findByText("review form")).toBeInTheDocument();
    expect(screen.getByText(JA)).toBeInTheDocument();
    expect(screen.getByText(EN)).toBeInTheDocument();
  });

  test("本棚にない本は、Completed!のあと日付を保存すると読了になり、感想の窓は出さない", async () => {
    registerBook.mockResolvedValue({ data: { bookId: 1 } });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByText("Add bookshelf"));
    fireEvent.click(screen.getByText("Completed!"));
    expect(registerReading).not.toHaveBeenCalled();
    saveDate();

    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith("Marked as completed.", "success")
    );
    expect(registerReading).toHaveBeenCalledWith(completed, {
      sourceId: "sample-id",
    });
    expect(screen.queryByText("review form")).not.toBeInTheDocument();
  });

  test.each(["NONE", "DOING"])(
    "本棚の%sの本も、Completed!のあと日付を保存すると読了になる",
    async (statusType) => {
      useReadingsByBook.mockReturnValue({ data: [readingOf(statusType)] });
      renderAs({ userId: 1 });

      fireEvent.click(screen.getByRole("button", { name: "more" }));
      fireEvent.click(screen.getByText("Completed!"));
      saveDate();

      await waitFor(() =>
        expect(mockNotify).toHaveBeenCalledWith(
          "Marked as completed.",
          "success"
        )
      );
      expect(registerReading).toHaveBeenCalledWith(completed, {
        sourceId: "sample-id",
      });
      expect(screen.queryByText("review form")).not.toBeInTheDocument();
    }
  );

  test("星も感想もない読了の本は、感想を書くを押したときだけ感想の窓を出す", async () => {
    useReadingsByBook.mockReturnValue({ data: [readingOf("DONE")] });
    renderAs({ userId: 1 });

    expect(screen.queryByText("review form")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "感想を書く" }));

    expect(await screen.findByText("review form")).toBeInTheDocument();
    expect(registerReading).not.toHaveBeenCalled();
  });

  test.each([
    ["読みたい本", readingOf("NONE")],
    ["読んでいる本", readingOf("DOING")],
    ["星を付けた本", { ...readingOf("DONE"), rate: 4 }],
    ["感想を書いた本", { ...readingOf("DONE"), thoughts: "good" }],
  ])("%sには、感想を書くボタンを出さない", (_, reading) => {
    useReadingsByBook.mockReturnValue({ data: [reading] });
    renderAs({ userId: 1 });

    expect(
      screen.queryByRole("button", { name: "感想を書く" })
    ).not.toBeInTheDocument();
  });

  test("本を探す画面から開いた本には、感想を書くボタンを重ねて出さない", () => {
    useReadingsByBook.mockReturnValue({ data: [readingOf("DONE")] });
    render(
      <UserContext.Provider value={{ user: { userId: 1 } }}>
        <BookDetail book={book} canWriteReview />
      </UserContext.Provider>
    );

    expect(
      screen.queryByRole("button", { name: "感想を書く" })
    ).not.toBeInTheDocument();
  });

  test("保存に失敗したら失敗を知らせ、感想の窓は出さない", async () => {
    registerReading.mockRejectedValue(new Error("Network Error"));
    useReadingsByBook.mockReturnValue({ data: [readingOf("DOING")] });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByRole("button", { name: "more" }));
    fireEvent.click(screen.getByText("Completed!"));
    saveDate();

    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith(
        "Failed to mark as completed.",
        "error"
      )
    );
    expect(screen.queryByText("review form")).not.toBeInTheDocument();
  });

  test("読了の本は、選んだ過去の日付だけを直して保存する", async () => {
    const updateReadDate = jest.fn().mockResolvedValue({});
    useReading.mockReturnValue({ registerReading, updateReadDate });
    useReadingsByBook.mockReturnValue({
      data: [{ ...readingOf("DONE"), readDate: "2026-02-10T12:00:00" }],
    });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByText("edit date"));
    const field = screen.getByLabelText("読み終えた日");
    expect(field).toHaveValue("2026-02-10");
    fireEvent.change(field, { target: { value: "2026-01-05" } });
    saveDate();

    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith(
        "読み終えた日を直しました",
        "success"
      )
    );
    expect(updateReadDate).toHaveBeenCalledWith(
      { readingId: 10, readDate: "2026-01-05", zone: expect.any(String) },
      { bookId: 1, sourceId: "sample-id", userId: 1 }
    );
    expect(registerReading).not.toHaveBeenCalled();
  });

  test("未来の日付は保存できない", () => {
    useReadingsByBook.mockReturnValue({ data: [readingOf("DOING")] });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByRole("button", { name: "more" }));
    fireEvent.click(screen.getByText("Completed!"));
    fireEvent.change(screen.getByLabelText("読み終えた日"), {
      target: { value: "2999-01-01" },
    });

    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled();
  });

  test("読了の本のreviewは、保存し直さずに感想の窓を出す", async () => {
    useReadingsByBook.mockReturnValue({ data: [readingOf("DONE")] });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByRole("button", { name: "more" }));
    fireEvent.click(screen.getByText("review"));

    expect(await screen.findByText("review form")).toBeInTheDocument();
    expect(registerReading).not.toHaveBeenCalled();
  });
});

describe("投稿済みの本", () => {
  const me = { userId: 1, name: "reader" };
  const postOf = (reading, overrides) => ({
    postId: 1,
    user: { userId: 1 },
    registerDate: "2026-01-01T00:00:00Z",
    reading: {
      readingId: 10,
      statusType: "DONE",
      rate: 4,
      thoughts: "何度も読み返したくなる話",
      book: { bookId: 7 },
      ...reading,
    },
    ...overrides,
  });

  const Destination = () => {
    const { pathname, search, state } = useLocation();
    return <p>{`${pathname}${search} ${JSON.stringify(state)}`}</p>;
  };

  const renderWith = (posts, props) => {
    usePostsByBook.mockReturnValue({ data: posts });
    return render(
      <UserContext.Provider value={{ user: me }}>
        <MemoryRouter initialEntries={["/book"]}>
          <Routes>
            <Route path="/book" element={<BookDetail book={book} {...props} />} />
            <Route path="/postRegister" element={<Destination />} />
          </Routes>
        </MemoryRouter>
      </UserContext.Provider>
    );
  };

  beforeEach(() => {
    useRequireLogin.mockReturnValue({
      isLoggedIn: () => true,
      LoginDialog: () => null,
      showLoginDialog: false,
    });
    useReading.mockReturnValue({});
    useReadingsByBook.mockReturnValue({ data: [] });
    useReadingDrafts.mockReturnValue({ data: [] });
    useReadingDraft.mockReturnValue({});
  });

  test("書くボタンの代わりに、自分の感想と編集の入口を出す", () => {
    renderWith([postOf()], { canWriteReview: true });

    expect(screen.getByText("投稿済み")).toBeInTheDocument();
    expect(screen.getByText("何度も読み返したくなる話")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "編集" })).toBeInTheDocument();
    expect(screen.queryByText("write review button")).not.toBeInTheDocument();
  });

  test("星だけの投稿は、感想を書き足す入口にする", () => {
    renderWith([postOf({ thoughts: "" })], { canWriteReview: true });

    expect(
      screen.getByRole("button", { name: "感想を書き足す" })
    ).toBeInTheDocument();
  });

  test("他の人の投稿しかない本は、今までどおり書くボタンを出す", () => {
    renderWith([postOf({}, { user: { userId: 2 } })], { canWriteReview: true });

    expect(screen.getByText("write review button")).toBeInTheDocument();
    expect(screen.queryByText("投稿済み")).not.toBeInTheDocument();
  });

  test("本棚から消した本の投稿は、編集の入口なしで投稿済みを出す", () => {
    renderWith([postOf({ statusType: "INVALID" })], { canWriteReview: true });

    expect(screen.getByText("投稿済み")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "編集" })).not.toBeInTheDocument();
    expect(screen.queryByText("write review button")).not.toBeInTheDocument();
  });

  test("編集は、投稿した版を指定して投稿画面を開く", () => {
    renderWith([postOf()]);

    fireEvent.click(screen.getByRole("button", { name: "編集" }));

    expect(screen.getByText("/postRegister?bookId=7 null")).toBeInTheDocument();
  });

  test("本を探す画面からの編集は、検索も渡す", () => {
    renderWith([postOf()], { canWriteReview: true });

    fireEvent.click(screen.getByRole("button", { name: "編集" }));

    expect(
      screen.getByText('/postRegister?bookId=7 {"search":null}')
    ).toBeInTheDocument();
  });
});
