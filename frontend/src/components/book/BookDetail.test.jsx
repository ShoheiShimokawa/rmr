import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
jest.mock("../ReadingTimeline", () => ({ ReadingTimeline: () => null }));
jest.mock("../highlight/BookHighlightsSection", () => ({
  BookHighlightsSection: () => null,
}));
jest.mock("./BookWithDesc", () => ({ BookWithDesc: () => null }));
jest.mock("./RelatedComments", () => ({
  RelatedComments: () => <div>related comments</div>,
  hasThoughts: (post) => Boolean(post.reading?.thoughts?.trim()),
}));
jest.mock("./OtherVolumes", () => ({ OtherVolumes: () => null }));
jest.mock("./WriteReviewButton", () => ({ WriteReviewButton: () => null }));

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
};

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

  test("感想の窓にも公開範囲の説明を出す", async () => {
    useReadingsByBook.mockReturnValue({ data: [readingOf("DONE")] });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByRole("button", { name: "感想を書く" }));

    expect(await screen.findByText("review form")).toBeInTheDocument();
    expect(screen.getByText(JA)).toBeInTheDocument();
    expect(screen.getByText(EN)).toBeInTheDocument();
  });

  test("本棚にない本は、Completed!を押すと読了として保存し、感想の窓は出さない", async () => {
    registerBook.mockResolvedValue({ data: { bookId: 1 } });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByText("Add bookshelf"));
    fireEvent.click(screen.getByText("Completed!"));

    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith("Marked as completed.", "success")
    );
    expect(registerReading).toHaveBeenCalledWith(completed, {
      sourceId: "sample-id",
    });
    expect(screen.queryByText("review form")).not.toBeInTheDocument();
  });

  test.each(["NONE", "DOING"])(
    "本棚の%sの本も、Completed!を押した時点で読了として保存する",
    async (statusType) => {
      useReadingsByBook.mockReturnValue({ data: [readingOf(statusType)] });
      renderAs({ userId: 1 });

      fireEvent.click(screen.getByRole("button", { name: "more" }));
      fireEvent.click(screen.getByText("Completed!"));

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

    await waitFor(() =>
      expect(mockNotify).toHaveBeenCalledWith(
        "Failed to mark as completed.",
        "error"
      )
    );
    expect(screen.queryByText("review form")).not.toBeInTheDocument();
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
