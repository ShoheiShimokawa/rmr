import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import UserContext from "../UserProvider";
import { BookExploreRoute, ReturnToBook } from "./ReturnToBook";
import { useBookLogin } from "./useBookLogin";
import { takeReturnBook } from "../../hooks/bookHandoff";

jest.mock("../Login", () => ({
  Login: ({ updated }) => {
    const { useContext } = require("react");
    const context = require("../UserProvider").default;
    const { setUser } = useContext(context);
    return (
      <button
        onClick={() => {
          setUser({ userId: 1 });
          updated();
        }}
      >
        sign in
      </button>
    );
  },
}));
jest.mock("./BookExplore", () => ({
  BookExplore: ({ resume }) => <p>explore: {resume?.book.title ?? "none"}</p>,
}));

const Detail = () => {
  const { openLogin, loginDialog } = useBookLogin({ title: "見本の本" });
  return (
    <>
      {loginDialog}
      <button onClick={openLogin}>open login</button>
    </>
  );
};

const App = () => {
  const [user, setUser] = useState(null);
  return (
    <UserContext.Provider value={{ user, setUser }}>
      <MemoryRouter>
        <ReturnToBook />
        <Routes>
          <Route path="/" element={<Detail />} />
          <Route path="/book" element={<BookExploreRoute />} />
        </Routes>
      </MemoryRouter>
    </UserContext.Provider>
  );
};

beforeEach(() => {
  takeReturnBook();
});

test("ログインできたら、見ていた本を本を探す画面で開き直す", () => {
  render(<App />);

  fireEvent.click(screen.getByText("open login"));
  fireEvent.click(screen.getByText("sign in"));

  expect(screen.getByText("explore: 見本の本")).toBeInTheDocument();
  expect(takeReturnBook()).toBeNull();
});

test("ログインをやめたら、覚えた本は忘れる", () => {
  render(<App />);

  fireEvent.click(screen.getByText("open login"));
  fireEvent.click(screen.getByTestId("CloseIcon"));

  expect(takeReturnBook()).toBeNull();
});
