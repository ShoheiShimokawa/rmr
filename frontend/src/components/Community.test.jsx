import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getPostAll } from "../api/post";
import { Community } from "./Community";

const mockNotify = jest.fn();

jest.mock("../api/post", () => ({ getPostAll: jest.fn() }));
jest.mock("./Post", () => ({ Post: () => null }));
jest.mock("./UserProvider", () => {
  const { createContext } = require("react");
  return createContext({ user: null });
});
jest.mock("../hooks/NotifyProvider", () => ({ useNotify: () => ({ notify: mockNotify }) }));
jest.mock("../hooks/usePost", () => ({ useGoodPostIds: () => ({ isLoading: false, isError: false }) }));

test("投稿を取得できなくても画面は表示し、失敗を知らせる", async () => {
  getPostAll.mockRejectedValue(new Error("Network Error"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

  const { container } = render(
    <QueryClientProvider client={client}>
      <Community />
    </QueryClientProvider>
  );

  await waitFor(() => expect(mockNotify).toHaveBeenCalledWith("Failed to load.Please try later.", "error"));
  expect(container.querySelector(".container")).not.toBeNull();
});
