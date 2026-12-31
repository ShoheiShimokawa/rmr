import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getPostAll } from "../../api/post";
import { findBooks } from "../../api/book";
import { RelatedComments } from "./RelatedComments";

jest.mock("../../api/post", () => ({ getPostAll: jest.fn() }));
jest.mock("../../api/book", () => ({ findBooks: jest.fn() }));
jest.mock("../Post", () => ({
  Post: ({ post }) => <p>{post.reading.thoughts}</p>,
}));

const current = { id: "vol-2", title: "有頂天家族 2", author: "見本著者" };

const post = (postId, thoughts, book) => ({
  postId,
  postType: "WITH_THOUGHTS",
  registerDate: "2026-01-01T00:00:00Z",
  reading: {
    thoughts,
    book: { id: `id-${postId}`, author: "見本著者", ...book },
  },
});

const renderRelated = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <RelatedComments book={current} />
    </QueryClientProvider>
  );
};

const headings = () =>
  screen.queryAllByRole("heading").map((el) => el.textContent);

beforeEach(() => {
  findBooks.mockResolvedValue({ data: { items: [] } });
});

test("同じシリーズの感想を、見出しを付けて巻順に並べる", async () => {
  getPostAll.mockResolvedValue({
    data: [
      post(1, "sequel", {
        title: "有頂天家族 二代目の帰朝",
        publishedDate: "2015-02",
      }),
      post(2, "third", { title: "有頂天家族 3" }),
      post(3, "first", { title: "有頂天家族", publishedDate: "2009" }),
      post(4, "other author", { title: "有頂天家族 4", author: "別の著者" }),
      post(5, "other title", { title: "別の本" }),
      post(6, "", { title: "有頂天家族 5" }),
    ],
  });
  findBooks.mockResolvedValue({
    data: {
      items: [{ sourceId: "id-3", title: "有頂天家族", volume: "1" }],
    },
  });

  renderRelated();

  await waitFor(() =>
    expect(headings()).toEqual([
      "有頂天家族 · 1巻 · 2009",
      "有頂天家族 · 3巻",
      "有頂天家族 二代目の帰朝 · 2015",
    ])
  );
  expect(findBooks).toHaveBeenCalledWith("有頂天家族");
  expect(screen.queryByText("other author")).not.toBeInTheDocument();
  expect(screen.queryByText("other title")).not.toBeInTheDocument();
});

test("巻を調べられなければ、書名と発行年だけを出す", async () => {
  getPostAll.mockResolvedValue({
    data: [post(1, "first", { title: "有頂天家族", publishedDate: "2009" })],
  });
  findBooks.mockRejectedValue(new Error("Network Error"));

  renderRelated();

  await waitFor(() => expect(findBooks).toHaveBeenCalled());
  expect(headings()).toEqual(["有頂天家族 · 2009"]);
});

test("まとめた版の感想は書名が違っても出し、表示済みの感想は除く", async () => {
  getPostAll.mockResolvedValue({
    data: [
      post(1, "other edition", { bookId: 7, title: "別の表記" }),
      post(2, "already shown", { bookId: 8, title: "有頂天家族 2" }),
    ],
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });

  render(
    <QueryClientProvider client={client}>
      <RelatedComments
        book={current}
        editionBookIds={[7, 8]}
        shownPostIds={[2]}
      />
    </QueryClientProvider>
  );

  expect(await screen.findByText("other edition")).toBeInTheDocument();
  expect(screen.queryByText("already shown")).not.toBeInTheDocument();
});

test("シリーズに感想がなければ、何も出さない", async () => {
  getPostAll.mockResolvedValue({
    data: [post(1, "other", { title: "別の本" })],
  });

  const { container } = renderRelated();

  await waitFor(() => expect(getPostAll).toHaveBeenCalled());
  expect(container).toBeEmptyDOMElement();
  expect(findBooks).not.toHaveBeenCalled();
});
