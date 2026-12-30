import { fireEvent, render, screen } from "@testing-library/react";
import UserContext from "../UserProvider";
import { BookDetail } from "./BookDetail";
import { registerBook } from "../../api/book";
import { useRequireLogin } from "../../hooks/useRequireLogin";
import { useReading, useReadingsByBook } from "../../hooks/useReading";
import { useReadingDraft, useReadingDrafts } from "../../hooks/useReadingDraft";
import { usePostsByBook } from "../../hooks/usePost";

jest.mock("../../api/book", () => ({ registerBook: jest.fn() }));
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
jest.mock("../../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: () => {} }),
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

describe("BookDetail", () => {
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
    usePostsByBook.mockReturnValue({ data: [] });
  });

  test("未ログインでも、ボタンを押す前に公開範囲の説明が見える", () => {
    renderAs(null);

    expect(screen.getByText("Add bookshelf")).toBeInTheDocument();
    expect(screen.getByText(JA)).toBeVisible();
    expect(screen.getByText(EN)).toBeVisible();
  });

  test("感想の窓にも公開範囲の説明を出す", async () => {
    registerBook.mockResolvedValue({ data: { bookId: 1 } });
    renderAs({ userId: 1 });

    fireEvent.click(screen.getByText("Add bookshelf"));
    fireEvent.click(screen.getByText("Completed!"));

    expect(await screen.findByText("review form")).toBeInTheDocument();
    expect(screen.getAllByText(JA)).toHaveLength(2);
    expect(screen.getAllByText(EN)).toHaveLength(2);
  });
});
