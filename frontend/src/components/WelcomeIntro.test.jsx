import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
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

test("未ログインなら紹介文と About へのリンクを出し、Log In でログイン画面を開く", () => {
  renderAs(null);

  expect(screen.getByText(/is your reading hub/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "About" })).toHaveAttribute(
    "href",
    "/information"
  );
  expect(screen.queryByText("login form")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Log In" }));

  expect(screen.getByText("login form")).toBeInTheDocument();
});

test("ログイン済みなら Log In ボタンも紹介文も出さない", () => {
  renderAs({ userId: 1, handle: "reader" });

  expect(
    screen.queryByRole("button", { name: "Log In" })
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/is your reading hub/)).not.toBeInTheDocument();
});
