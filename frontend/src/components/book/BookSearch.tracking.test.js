import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import UserContext from "../UserProvider";
import { findBooks } from "../../api/book";
import { BookSearch } from "./BookSearch";

jest.mock("../../api/book");
jest.mock("./BookDetail", () => ({ BookDetail: () => null }));
jest.mock("../../hooks/useReading", () => ({ useReadingsByUser: () => ({}) }));
jest.mock("../../hooks/usePost", () => ({ usePostCounts: () => new Map() }));
jest.mock("../../hooks/useBookSuggestions", () => ({ useBookSuggestions: () => ({}) }));
jest.mock("../../hooks/NotifyProvider", () => ({ useNotify: () => ({ notify: jest.fn() }) }));

afterEach(() => {
  delete window.gtag;
});

test("検索すると回数の合図だけを送る。検索の言葉は送らない", async () => {
  window.gtag = jest.fn();
  findBooks.mockResolvedValue({ data: { items: [] } });
  render(
    <UserContext.Provider value={{ user: null }}>
      <BookSearch />
    </UserContext.Provider>
  );

  fireEvent.change(document.querySelector("form input"), { target: { value: "星の旅" } });
  fireEvent.click(screen.getByRole("button", { name: "search" }));

  await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "book_search", undefined));
  expect(window.gtag).toHaveBeenCalledTimes(1);
});
