import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { findBooks } from "../api/book";
import { BookInfo } from "../components/book/BookInfo";

jest.mock("../api/book", () => ({ findBooks: jest.fn() }));
jest.mock("../components/book/Book", () => ({ Book: () => null }));

const renderBooks = (...books) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      {books.map((book) => (
        <BookInfo key={book.id} book={book} />
      ))}
    </QueryClientProvider>
  );
};

beforeEach(() => {
  findBooks.mockResolvedValue({
    data: { items: [{ sourceId: "other", title: "星の旅", author: "見本著者" }] },
  });
});

afterEach(() => {
  delete window.IntersectionObserver;
});

test("著者名がない本は書名で検索し、同じ書名の結果を使い回す", async () => {
  renderBooks({ id: "a", title: "星の旅" }, { id: "b", title: "星の旅" });

  expect(await screen.findAllByText("見本著者")).toHaveLength(2);
  expect(findBooks).toHaveBeenCalledTimes(1);
  expect(findBooks).toHaveBeenCalledWith("星の旅");
});

test("画面に見えるまでは検索しない", async () => {
  let show;
  window.IntersectionObserver = class {
    constructor(callback) {
      show = () => callback([{ isIntersecting: true }]);
    }
    observe() {}
    disconnect() {}
  };
  renderBooks({ id: "a", title: "星の旅" });

  expect(findBooks).not.toHaveBeenCalled();

  act(() => show());

  expect(await screen.findByText("見本著者")).toBeInTheDocument();
});

test("著者名と表紙がそろった本は検索しない", () => {
  renderBooks({
    id: "a",
    title: "星の旅",
    author: "見本著者",
    thumbnail: "cover.jpg",
  });

  expect(findBooks).not.toHaveBeenCalled();
});
