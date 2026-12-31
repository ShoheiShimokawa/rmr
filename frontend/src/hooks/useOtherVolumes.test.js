import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { useOtherVolumes } from "./useOtherVolumes";
import * as api from "../api/book";

jest.mock("../api/book");

const createWrapper = () => {
  const queryClient = new QueryClient();
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe("useOtherVolumes", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test("書名と著者があればリクエストし、ほかの巻の一覧をそのまま返す", async () => {
    const items = [{ id: "vol-2", volumeInfo: { title: "作品 2" } }];
    api.getOtherVolumes.mockResolvedValue({ data: { items } });
    const book = { title: "作品 1", author: "著者A", isbn: "9780000000001", id: "vol-1" };

    const { result } = renderHook(() => useOtherVolumes(book), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toEqual(items));
    expect(api.getOtherVolumes).toHaveBeenCalledWith(
      book,
      expect.objectContaining({ signal: expect.anything() })
    );
  });

  test.each([
    ["著者", { author: "著者B" }],
    ["ISBN", { isbn: "9780000000002" }],
    ["id", { id: "vol-9" }],
  ])("書名が同じでも%sが違う本には、前の本の結果を使い回さない", async (_label, difference) => {
    const firstItems = [{ id: "first" }];
    const secondItems = [{ id: "second" }];
    api.getOtherVolumes
      .mockResolvedValueOnce({ data: { items: firstItems } })
      .mockResolvedValueOnce({ data: { items: secondItems } });
    const book = { title: "作品", author: "著者A", isbn: "9780000000001", id: "vol-1" };

    const { result, rerender } = renderHook((props) => useOtherVolumes(props.book), {
      wrapper: createWrapper(),
      initialProps: { book },
    });
    await waitFor(() => expect(result.current.data).toEqual(firstItems));

    rerender({ book: { ...book, ...difference } });

    await waitFor(() => expect(result.current.data).toEqual(secondItems));
    expect(api.getOtherVolumes).toHaveBeenCalledTimes(2);
  });
});
