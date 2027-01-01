import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import UserContext from "../UserProvider";
import { BookExplore } from "./BookExplore";
import {
  useTopRatedBooks,
  usePopularBooks,
  useFollowingBooks,
} from "../../hooks/useBookDiscovery";

jest.mock("../../hooks/useBookDiscovery", () => ({
  useTopRatedBooks: jest.fn(),
  usePopularBooks: jest.fn(),
  useFollowingBooks: jest.fn(),
}));
jest.mock("./BookSearch", () => ({ BookSearch: () => null }));
jest.mock("./Book", () => ({ Book: () => null }));
jest.mock("./BookDetail", () => ({
  BookDetail: ({ editionBookIds }) => (
    <div>editions: {(editionBookIds || []).join(",")}</div>
  ),
}));

const renderExplore = (state) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/book", state }]}>
      <UserContext.Provider value={{ user: null }}>
        <BookExplore />
      </UserContext.Provider>
    </MemoryRouter>
  );

test("人気欄に読んだ人と感想の数を出し、詳細にまとめた版を渡す", () => {
  useTopRatedBooks.mockReturnValue({ data: [] });
  useFollowingBooks.mockReturnValue({ data: [] });
  usePopularBooks.mockReturnValue({
    data: [
      {
        book: { bookId: 1, title: "Title" },
        readerCount: 2,
        postCount: 1,
        editionBookIds: [1, 2],
      },
    ],
  });

  renderExplore();

  expect(screen.getByText("2 readers · 1 review")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Title"));
  expect(screen.getByText("editions: 1,2")).toBeInTheDocument();
});

test("渡された本は、詳細を開いた状態で出す", () => {
  useTopRatedBooks.mockReturnValue({ data: [] });
  useFollowingBooks.mockReturnValue({ data: [] });
  usePopularBooks.mockReturnValue({ data: [] });

  renderExplore({ book: { id: "a" }, editionBookIds: [3, 4], search: null });

  expect(screen.getByText("editions: 3,4")).toBeInTheDocument();
});
