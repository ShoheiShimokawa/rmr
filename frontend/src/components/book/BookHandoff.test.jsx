import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import UserContext from "../UserProvider";
import { BookSearch } from "./BookSearch";
import { WriteReviewButton } from "./WriteReviewButton";
import { findBooks } from "../../api/book";
import { getPostCounts } from "../../api/post";
import { useRequireLogin } from "../../hooks/useRequireLogin";
import { useOpenPost } from "../../hooks/useOpenPost";
import { setCurrentSearch, takeHandoff } from "../../hooks/bookHandoff";

jest.mock("../../api/book", () => ({ findBooks: jest.fn() }));
jest.mock("../../api/post", () => ({ getPostCounts: jest.fn() }));
jest.mock("../../hooks/useReading", () => ({
  useReadingsByUser: () => ({ data: [] }),
}));
jest.mock("../../hooks/useBookSuggestions", () => ({
  useBookSuggestions: () => ({ data: [] }),
}));
jest.mock("../../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: () => {} }),
}));
jest.mock("../../hooks/useRequireLogin", () => ({ useRequireLogin: jest.fn() }));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("./Book", () => ({ Book: () => null }));
jest.mock("./BookDetail", () => ({ BookDetail: () => null }));

const found = { sourceId: "a", title: "星の旅", author: "見本著者", language: "ja" };
const search = {
  query: "星の旅",
  searchedQuery: "星の旅",
  books: [found],
  showOthers: false,
};

const loggedIn = (value) =>
  useRequireLogin.mockReturnValue({
    isLoggedIn: () => value,
    LoginDialog: () => null,
    showLoginDialog: false,
  });

beforeEach(() => {
  getPostCounts.mockResolvedValue({ data: [] });
  findBooks.mockResolvedValue({ data: { items: [found] } });
  setCurrentSearch(null);
  takeHandoff();
});

const renderSearch = (initialSearch) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserContext.Provider value={{ user: null }}>
        <BookSearch initialSearch={initialSearch} />
      </UserContext.Provider>
    </QueryClientProvider>
  );

test("引き継いだ結果は、検索し直さずに出す", () => {
  renderSearch(search);

  expect(screen.getByDisplayValue("星の旅")).toBeInTheDocument();
  expect(screen.getByText("見本著者")).toBeInTheDocument();
  expect(findBooks).not.toHaveBeenCalled();
});

test("結果がまだない言葉は、その言葉で検索する", async () => {
  renderSearch({ query: "星の旅", searchedQuery: null, books: [] });

  expect(await screen.findByText("見本著者")).toBeInTheDocument();
  expect(findBooks.mock.calls[0][0]).toBe("星の旅");
});

const Destination = () => (
  <p>state: {JSON.stringify(useLocation().state)}</p>
);

const PostButton = () => {
  const openPost = useOpenPost(useRequireLogin().isLoggedIn);
  return <button onClick={openPost}>post</button>;
};

const renderAt = (element, user = { userId: 1 }) =>
  render(
    <UserContext.Provider value={{ user }}>
      <MemoryRouter initialEntries={["/book"]}>
        <Routes>
          <Route path="/book" element={element} />
          <Route path="/postRegister" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </UserContext.Provider>
  );

test("本の詳細のボタンは、本と検索を投稿画面へ渡す", () => {
  loggedIn(true);
  setCurrentSearch(search);
  renderAt(<WriteReviewButton book={{ id: "a" }} />);

  fireEvent.click(screen.getByRole("button", { name: "この本の感想を書く" }));

  expect(
    screen.getByText(`state: ${JSON.stringify({ book: { id: "a" }, search })}`)
  ).toBeInTheDocument();
});

test("ログイン前に押した内容は、ログイン後の投稿ボタンで一度だけ引き継ぐ", () => {
  const view = renderAt(<WriteReviewButton book={{ id: "a" }} />, null);
  expect(
    screen.queryByRole("link", { name: "ログインする" })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "この本の感想を書く" }));
  expect(
    screen.getByRole("link", { name: "ログインする" })
  ).toHaveAttribute("href", "/login");
  view.unmount();

  loggedIn(true);
  renderAt(<PostButton />);
  fireEvent.click(screen.getByText("post"));

  expect(
    screen.getByText(
      `state: ${JSON.stringify({ book: { id: "a" }, search: null })}`
    )
  ).toBeInTheDocument();
  expect(takeHandoff()).toBeNull();
});
