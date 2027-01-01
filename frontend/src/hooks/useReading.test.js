import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as api from "../api/reading";
import { useReading } from "./useReading";

jest.mock("../api/reading");

const setup = () => {
  const client = new QueryClient();
  const wrapper = ({ children }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useReading(), { wrapper }).result;
};
const sent = () => window.gtag.mock.calls.map(([, name, params]) => [name, params]);

beforeEach(() => {
  window.gtag = jest.fn();
  api.registerReading.mockResolvedValue({ data: { readingId: 1, updateDate: null } });
  api.updateReading.mockResolvedValue({});
});
afterEach(() => {
  delete window.gtag;
});

test("本棚に入れると合図を送り、感想があれば感想の合図も送る。中身は送らない", async () => {
  const hook = setup();

  await act(() => hook.current.registerReading({ bookId: 1, userId: 2, thoughts: "" }));
  expect(sent()).toEqual([["bookshelf_add", undefined]]);

  window.gtag.mockClear();
  await act(() => hook.current.registerReading({ bookId: 1, userId: 2, thoughts: "よかった" }));
  expect(sent()).toEqual([["bookshelf_add", undefined], ["review_write", undefined]]);
});

test("すでに本棚にある本を保存し直しても、本棚に入れた合図は送らない", async () => {
  api.registerReading.mockResolvedValue({
    data: { readingId: 1, updateDate: "2026-12-31T00:00:00Z" },
  });
  const hook = setup();

  await act(() => hook.current.registerReading({ bookId: 1, userId: 2, thoughts: "よかった" }));
  expect(sent()).toEqual([["review_write", undefined]]);
});

test("更新は、感想があるときだけ合図を送る", async () => {
  const hook = setup();

  await act(() => hook.current.updateReading({ bookId: 1, userId: 2, thoughts: " " }));
  expect(sent()).toEqual([]);
  await act(() => hook.current.updateReading({ bookId: 1, userId: 2, thoughts: "よかった" }));
  expect(sent()).toEqual([["review_write", undefined]]);
});

test("保存に失敗したら合図を送らない", async () => {
  api.registerReading.mockRejectedValue(new Error("x"));
  const hook = setup();

  await expect(hook.current.registerReading({ bookId: 1, userId: 2 })).rejects.toThrow();
  expect(sent()).toEqual([]);
});
