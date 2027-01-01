import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import UserContext from "../UserProvider";
import { BookSearch } from "./BookSearch";
import { findBooks } from "../../api/book";
import { getPostCounts } from "../../api/post";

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
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("./Book", () => ({ Book: () => null }));
jest.mock("./BookDetail", () => ({ BookDetail: () => null }));

const items = Array.from({ length: 21 }, (_, i) => ({
  sourceId: `id-${i}`,
  title: `Sample ${i}`,
}));

const search = (fromPost) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <UserContext.Provider value={{ user: null }}>
        <BookSearch fromPost={fromPost} />
      </UserContext.Provider>
    </QueryClientProvider>
  );
  fireEvent.change(
    screen.getByPlaceholderText("Search books by title or author"),
    { target: { value: "sample" } }
  );
  fireEvent.click(screen.getByRole("button", { name: "search" }));
};

describe("BookSearch の感想件数", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    findBooks.mockResolvedValue({ data: { items } });
  });

  test("20冊ずつ問い合わせ、0件の本には何も出さない", async () => {
    getPostCounts.mockImplementation(async (books) => ({
      data: books.map(({ id }) => ({
        id,
        count: { "id-0": 3, "id-20": 1 }[id] ?? 0,
      })),
    }));

    search();

    expect(await screen.findByText("3 comments")).toBeInTheDocument();
    expect(await screen.findByText("1 comment")).toBeInTheDocument();
    expect(screen.queryByText("0 comments")).not.toBeInTheDocument();
    expect(getPostCounts.mock.calls.map(([books]) => books.length)).toEqual([
      20, 1,
    ]);
  });

  test("版違いは1枚のカードにまとめ、開いて選べる", async () => {
    const editions = [
      { sourceId: "a", title: "Sample", author: "見本著者", publishedDate: "2024" },
      { sourceId: "b", title: "Sample", author: "見本著者", publishedDate: "2019" },
    ];
    findBooks.mockResolvedValue({ data: { items: editions } });
    getPostCounts.mockResolvedValue({ data: [] });
    const fromPost = jest.fn();

    search(fromPost);

    const toggle = await screen.findByRole("button", {
      name: "Other editions (1)",
    });
    expect(screen.queryByText("2019")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(fromPost).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("2019"));
    expect(fromPost).toHaveBeenCalledTimes(1);
    expect(fromPost).toHaveBeenCalledWith(editions[1]);
  });

  test("件数が取れなくても検索結果を選べる", async () => {
    getPostCounts.mockRejectedValue(new Error("failed"));
    const fromPost = jest.fn();

    search(fromPost);

    fireEvent.click(await screen.findByText("Sample 0"));
    await waitFor(() => expect(getPostCounts).toHaveBeenCalled());
    expect(fromPost).toHaveBeenCalledWith(items[0]);
    expect(screen.queryByText(/comment/)).not.toBeInTheDocument();
  });
});
