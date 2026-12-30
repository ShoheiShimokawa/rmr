import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getPostAll } from "../api/post";
import { Community } from "./Community";

const mockNotify = jest.fn();

jest.mock("../api/post", () => ({ getPostAll: jest.fn() }));
jest.mock("./Post", () => {
  const { createElement } = require("react");
  return {
    Post: ({ post }) => createElement("p", { "data-testid": "post" }, post.postId),
  };
});
jest.mock("./UserProvider", () => {
  const { createContext } = require("react");
  return createContext({ user: null });
});
jest.mock("../hooks/NotifyProvider", () => ({ useNotify: () => ({ notify: mockNotify }) }));
jest.mock("../hooks/usePost", () => ({ useGoodPostIds: () => ({ isLoading: false, isError: false }) }));

const renderCommunity = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <Community />
    </QueryClientProvider>
  );
};

// postId が大きいほど新しい投稿を、古い順に返す
const mockPosts = (count) =>
  getPostAll.mockResolvedValue({
    data: Array.from({ length: count }, (_, i) => ({
      postId: i + 1,
      postType: "WITH_THOUGHTS",
      registerDate: new Date(2026, 0, i + 1).toISOString(),
    })),
  });

const shownIds = () => screen.queryAllByTestId("post").map((el) => Number(el.textContent));

const newestIds = (total, count) => Array.from({ length: count }, (_, i) => total - i);

let observers;

beforeEach(() => {
  observers = [];
  window.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.active = false;
      observers.push(this);
    }
    observe() {
      this.active = true;
    }
    disconnect() {
      this.active = false;
    }
  };
});

afterEach(() => {
  delete window.IntersectionObserver;
});

const reachBottom = () =>
  act(() => {
    observers
      .filter((observer) => observer.active)
      .forEach((observer) => observer.callback([{ isIntersecting: true }]));
  });

test("投稿を取得できなくても画面は表示し、失敗を知らせる", async () => {
  getPostAll.mockRejectedValue(new Error("Network Error"));

  const { container } = renderCommunity();

  await waitFor(() => expect(mockNotify).toHaveBeenCalledWith("Failed to load.Please try later.", "error"));
  expect(container.querySelector(".container")).not.toBeNull();
});

test("最初は新しい順に10件だけ出す", async () => {
  mockPosts(25);

  renderCommunity();

  await waitFor(() => expect(shownIds()).toEqual(newestIds(25, 10)));
});

test("下まで進むと10件ずつ増え、全部出したら止まる", async () => {
  mockPosts(25);

  renderCommunity();
  await waitFor(() => expect(shownIds()).toHaveLength(10));

  reachBottom();
  expect(shownIds()).toEqual(newestIds(25, 20));

  reachBottom();
  expect(shownIds()).toEqual(newestIds(25, 25));
  expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  expect(observers.some((observer) => observer.active)).toBe(false);
});

test("自動で足せない環境では、ボタンで続きを出す", async () => {
  delete window.IntersectionObserver;
  mockPosts(15);

  renderCommunity();
  fireEvent.click(await screen.findByRole("button", { name: "Show more" }));

  expect(shownIds()).toEqual(newestIds(15, 15));
  expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
});
