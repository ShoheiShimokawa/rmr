import { render, screen } from "@testing-library/react";
import { BookShelf } from "./BookShelf";
import { useReadingsByUser } from "../../hooks/useReading";

jest.mock("../../hooks/useReading", () => ({
  useReadingsByUser: jest.fn(),
}));
jest.mock("./BookDetail", () => ({
  BookDetail: () => null,
}));
jest.mock("./BookArray", () => ({
  BookArray: ({ books }) => (
    <ul>
      {books.map((r) => (
        <li key={r.readingId}>{r.book.title}</li>
      ))}
    </ul>
  ),
}));

const reading = (readingId, statusType, largeGenre, title) => ({
  readingId,
  statusType,
  book: { bookId: readingId, title, largeGenre },
});

const renderShelf = (result) => {
  useReadingsByUser.mockReturnValue({
    isPending: false,
    isError: false,
    ...result,
  });
  return render(<BookShelf account={{ userId: 1 }} />);
};

describe("BookShelf", () => {
  test("読み終えた本、読書中、読みたい本の順に並べる", () => {
    const { container } = renderShelf({
      data: [
        reading(1, "NONE", "FICTION", "Wish"),
        reading(2, "DOING", "FICTION", "Current"),
        reading(3, "DONE", "FICTION", "Finished"),
        reading(4, "DONE", "UNKNOWN", "Unknown genre"),
        reading(5, "DONE", null, "No genre"),
      ],
    });

    expect(container.textContent).toMatch(
      /読み終えた本.*Fiction.*Finished.*分野なし.*Unknown genre.*No genre.*Reading Now.*Current.*Want To Read.*Wish/
    );
  });

  test("本がない区分の見出しは出さない", () => {
    renderShelf({ data: [reading(1, "DOING", "FICTION", "Current")] });

    expect(screen.getByText("Reading Now")).toBeInTheDocument();
    expect(screen.queryByText("読み終えた本")).not.toBeInTheDocument();
    expect(screen.queryByText("Want To Read")).not.toBeInTheDocument();
    expect(screen.queryByText("まだ本がありません")).not.toBeInTheDocument();
  });

  test("読み込み中は読み込みの印だけを出す", () => {
    renderShelf({ data: undefined, isPending: true });

    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByText("まだ本がありません")).not.toBeInTheDocument();
  });

  test("1冊もないときは空の案内を出す", () => {
    renderShelf({ data: [] });

    expect(screen.getByText("まだ本がありません")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  test("読み込みに失敗したときは失敗の案内を出す", () => {
    renderShelf({ data: undefined, isError: true });

    expect(screen.getByText("本棚を読み込めませんでした")).toBeInTheDocument();
    expect(screen.queryByText("まだ本がありません")).not.toBeInTheDocument();
  });
});
