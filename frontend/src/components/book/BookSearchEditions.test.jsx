import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import UserContext from "../UserProvider";
import { BookSearch, splitByEdition } from "./BookSearch";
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

const book = (sourceId, title, language, editionLabels = []) => ({
  sourceId,
  title,
  author: "見本著者",
  language,
  editionLabels,
});

const japanese = book("ja", "星の旅", "ja");
const unknown = book("unknown", "星の旅の手引き", null);
const chinese = book("zh", "星の旅 中文", "zh");
const trial = book("trial", "星の旅 見本", "ja", ["お試し版"]);

describe("splitByEdition", () => {
  test("日本語の言葉では、外国語版とお試し版を分け、言語不明は残す", () => {
    const { main, others } = splitByEdition(
      [japanese, chinese, unknown, trial],
      "星の旅"
    );

    expect(main).toEqual([japanese, unknown]);
    expect(others).toEqual([chinese, trial]);
  });

  test("日本語を含まない言葉では分けない", () => {
    const items = [japanese, chinese, trial];

    expect(splitByEdition(items, "star")).toEqual({ main: items, others: [] });
  });
});

describe("BookSearch の外国語版・お試し版", () => {
  const toggleName = "外国語版・お試し版も見る";

  const search = () =>
    fireEvent.click(screen.getByRole("button", { name: "search" }));

  const renderAndSearch = (items) => {
    findBooks.mockResolvedValue({ data: { items } });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <UserContext.Provider value={{ user: null }}>
          <BookSearch />
        </UserContext.Provider>
      </QueryClientProvider>
    );
    fireEvent.change(
      screen.getByPlaceholderText("Search books by title or author"),
      { target: { value: "星の旅" } }
    );
    search();
  };

  beforeEach(() => {
    jest.resetAllMocks();
    getPostCounts.mockResolvedValue({ data: [] });
  });

  test("ボタンで開閉し、探し直すと閉じる", async () => {
    renderAndSearch([japanese, chinese, trial]);

    const toggle = await screen.findByRole("button", { name: toggleName });
    expect(screen.queryByText("星の旅 中文")).not.toBeInTheDocument();
    expect(screen.queryByText("星の旅 見本")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText("星の旅 中文")).toBeInTheDocument();
    expect(screen.getByText("お試し版")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.queryByText("星の旅 中文")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    search();
    expect(
      await screen.findByRole("button", { name: toggleName, expanded: false })
    ).toBeInTheDocument();
    expect(screen.queryByText("星の旅 中文")).not.toBeInTheDocument();
  });

  test("日本語の製品版が無いときは、その旨とボタンを出す", async () => {
    renderAndSearch([chinese]);

    expect(
      await screen.findByText("日本語の製品版は見つかりませんでした。")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: toggleName })
    ).toBeInTheDocument();
  });

  test("日本語の版に足りない著者名は、一覧に出さない外国語版からも補う", async () => {
    renderAndSearch([
      { ...japanese, author: null },
      book("zh-same", "星の旅", "zh"),
    ]);

    expect(
      await screen.findByRole("button", { name: toggleName, expanded: false })
    ).toBeInTheDocument();
    expect(screen.getByText("見本著者")).toBeInTheDocument();
  });

  test("漫画は切り替えて見て、探し直すと本に戻る", async () => {
    renderAndSearch([
      japanese,
      { ...book("comic", "星の旅 漫画の巻", "ja"), comic: true },
    ]);

    const comicTab = await screen.findByRole("button", { name: "漫画 (1)" });
    expect(screen.queryByText("星の旅 漫画の巻")).not.toBeInTheDocument();

    fireEvent.click(comicTab);
    expect(screen.getByText("星の旅 漫画の巻")).toBeInTheDocument();

    search();
    expect(
      await screen.findByRole("button", { name: "本 (1)", pressed: true })
    ).toBeInTheDocument();
  });

  test("本が無く漫画があれば、切り替え先を案内する", async () => {
    renderAndSearch([{ ...japanese, comic: true }]);

    expect(
      await screen.findByText(/漫画に結果があります/)
    ).toBeInTheDocument();
  });

  test("外国語版もお試し版も無ければボタンを出さない", async () => {
    renderAndSearch([japanese]);

    expect(await screen.findByText("星の旅")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: toggleName })
    ).not.toBeInTheDocument();
  });
});
