import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import UserContext from "./UserProvider";
import { Header } from "./Header";
import { WelcomeIntro } from "./WelcomeIntro";

jest.mock("./Login", () => ({ Login: () => <div>login form</div> }));
jest.mock("../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: () => {} }),
}));
jest.mock("../hooks/useNotification", () => ({
  useHasUnreadNotification: () => false,
  useMarkNotificationsAsDoneMutation: () => ({ mutate: () => {} }),
}));
jest.mock("../hooks/ThemeModeProvider", () => ({
  useThemeMode: () => ({ resolvedMode: "light", setMode: () => {} }),
}));

const renderAs = (user) =>
  render(
    <MemoryRouter>
      <UserContext.Provider value={{ user, logout: () => {} }}>
        <Header />
        <WelcomeIntro />
      </UserContext.Provider>
    </MemoryRouter>
  );

const Destination = () => <p>state: {JSON.stringify(useLocation().state)}</p>;

const renderIntro = () =>
  render(
    <MemoryRouter>
      <UserContext.Provider value={{ user: null }}>
        <Routes>
          <Route path="/" element={<WelcomeIntro />} />
          <Route path="/book" element={<Destination />} />
        </Routes>
      </UserContext.Provider>
    </MemoryRouter>
  );

const submit = (value) => {
  fireEvent.change(screen.getByRole("textbox", { name: "題名や著者名" }), {
    target: { value },
  });
  fireEvent.click(screen.getByRole("button", { name: "検索" }));
};

test("検索すると、その言葉を本を探す画面へ渡す", () => {
  renderIntro();

  submit("星の旅");

  const state = { search: { query: "星の旅", searchedQuery: null, books: [] } };
  expect(
    screen.getByText(`state: ${JSON.stringify(state)}`)
  ).toBeInTheDocument();
});

test("空白だけでは画面を移らない", () => {
  renderIntro();

  submit("  ");

  expect(screen.getByText("ログインなしで使えます")).toBeInTheDocument();
});

test("未ログインならログインなしでできることと About へのリンクを出し、Log In でログイン画面を開く", () => {
  renderAs(null);

  expect(screen.getByText("ログインなしで使えます")).toBeInTheDocument();
  expect(screen.getByText("著者名から作品を探す")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "About" })).toHaveAttribute(
    "href",
    "/information"
  );
  expect(screen.queryByText("login form")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Log In" }));

  expect(screen.getByText("login form")).toBeInTheDocument();
});

test("ログイン済みなら Log In ボタンも案内も出さない", () => {
  renderAs({ userId: 1, handle: "reader" });

  expect(
    screen.queryByRole("button", { name: "Log In" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText("ログインなしで使えます")
  ).not.toBeInTheDocument();
});
