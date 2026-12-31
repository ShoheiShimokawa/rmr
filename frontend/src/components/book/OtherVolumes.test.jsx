import { fireEvent, render, screen } from "@testing-library/react";
import UserContext from "../UserProvider";
import { BookDetail } from "./BookDetail";
import { useOtherVolumes } from "../../hooks/useOtherVolumes";
import { useRequireLogin } from "../../hooks/useRequireLogin";
import { useReading, useReadingsByBook } from "../../hooks/useReading";
import { useReadingDraft, useReadingDrafts } from "../../hooks/useReadingDraft";
import { usePostsByBook } from "../../hooks/usePost";

jest.mock("../../api/book", () => ({ registerBook: jest.fn() }));
jest.mock("../../hooks/useFilledBook", () => ({
  useFilledBook: (book) => ({ book }),
}));
jest.mock("../../hooks/useOtherVolumes", () => ({ useOtherVolumes: jest.fn() }));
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
  useNotify: () => ({ notify: jest.fn() }),
}));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("../Post", () => ({ Post: () => null }));
jest.mock("./RelatedComments", () => ({
  RelatedComments: () => null,
  hasThoughts: (post) => Boolean(post.reading?.thoughts?.trim()),
}));
jest.mock("../ReadingRegister", () => ({ ReadingRegister: () => null }));
jest.mock("../ReadingTimeline", () => ({ ReadingTimeline: () => null }));
jest.mock("../highlight/BookHighlightsSection", () => ({
  BookHighlightsSection: () => null,
}));
jest.mock("./BookWithDesc", () => ({
  BookWithDesc: ({ book }) => <div>showing {book.id}</div>,
}));

const lower = { id: "lower", title: "物語", author: "著者甲" };
const upper = {
  sourceId: "upper",
  title: "物語",
  author: "著者甲",
  volume: "上",
};

const renderDetail = () =>
  render(
    <UserContext.Provider value={{ user: null }}>
      <BookDetail book={lower} />
    </UserContext.Provider>
  );

describe("ほかの巻", () => {
  beforeEach(() => {
    useRequireLogin.mockReturnValue({
      isLoggedIn: () => false,
      LoginDialog: () => null,
      showLoginDialog: false,
    });
    useReading.mockReturnValue({});
    useReadingsByBook.mockReturnValue({ data: [] });
    useReadingDrafts.mockReturnValue({ data: [] });
    useReadingDraft.mockReturnValue({});
    usePostsByBook.mockReturnValue({ data: [] });
  });

  test("巻を押すと、その巻の画面に切り替わる", () => {
    useOtherVolumes.mockImplementation((book) => ({
      data: book.id === "lower" ? [upper] : [],
    }));
    renderDetail();

    fireEvent.click(screen.getByRole("button", { name: "物語 上巻" }));

    expect(screen.getByText("showing upper")).toBeInTheDocument();
    expect(useReadingsByBook).toHaveBeenLastCalledWith("upper", undefined);
  });

  test("ほかの巻が無ければ欄を出さない", () => {
    useOtherVolumes.mockReturnValue({ data: [] });
    renderDetail();

    expect(screen.queryByText("同じ作品のほかの巻")).not.toBeInTheDocument();
  });
});
