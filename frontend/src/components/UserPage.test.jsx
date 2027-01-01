import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import UserContext from "./UserProvider";
import { UserPage } from "./UserPage";
import { getByHandle } from "../api/account";
import { getPostAllByUser, getGoodPostAll } from "../api/post";

jest.mock("../api/account", () => ({ getByHandle: jest.fn() }));
jest.mock("../api/post", () => ({
  getPostAllByUser: jest.fn(),
  getGoodPostAll: jest.fn(),
}));
const mockNotify = jest.fn();
jest.mock("../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: mockNotify }),
}));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("react-helmet-async", () => ({ Helmet: () => null }));
jest.mock("./Profile", () => {
  const { useContext } = require("react");
  const Context = require("./UserProvider").default;
  return {
    Profile: ({ extraAction }) => (
      <>
        <button>{useContext(Context).user ? "Edit" : "Follow"}</button>
        {extraAction}
      </>
    ),
  };
});
jest.mock("./book/BookShelf", () => {
  const { useContext } = require("react");
  const Context = require("./UserProvider").default;
  return {
    BookShelf: () => (
      <div>{useContext(Context).user ? "own shelf" : "public shelf"}</div>
    ),
  };
});
jest.mock("./Post", () => ({ Post: () => null }));
jest.mock("./highlight/ProfileHighlights", () => ({
  ProfileHighlights: () => <div>my quotes</div>,
}));

const BUTTON = "ほかの人からの見え方";
const RETURN = "自分の表示に戻る";

const owner = { userId: 1, handle: "reader" };
const other = { userId: 2, handle: "visitor" };

const BrowserBack = () => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>browser back</button>;
};

const renderAs = (user, url = "/reader") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <UserContext.Provider value={{ user }}>
        <Routes>
          <Route path="/:handle" element={<UserPage />} />
        </Routes>
        <BrowserBack />
      </UserContext.Provider>
    </MemoryRouter>
  );

beforeEach(() => {
  getByHandle.mockResolvedValue({ data: { userId: 1, handle: "reader" } });
  getPostAllByUser.mockResolvedValue({ data: [] });
  getGoodPostAll.mockResolvedValue({ data: [] });
});

test.each([
  ["ほかの人", other],
  ["ログインしていない人", null],
])("%sには、見え方を確かめるボタンを出さない", async (_, user) => {
  renderAs(user);

  expect(await screen.findByRole("tab", { name: "Shelf" })).toBeInTheDocument();
  expect(await screen.findByText(/shelf$/)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: BUTTON })
  ).not.toBeInTheDocument();
});

test("本人がボタンを押すと未ログインの表示になり、戻るボタンで元に戻る", async () => {
  renderAs(owner);

  fireEvent.click(await screen.findByRole("button", { name: BUTTON }));

  expect(screen.getByRole("button", { name: "Follow" })).toBeInTheDocument();
  expect(screen.getByText("public shelf")).toBeInTheDocument();
  expect(
    screen.queryByRole("tab", { name: "Quotes" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: BUTTON })
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: RETURN }));

  expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  expect(screen.getByText("own shelf")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Quotes" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: RETURN })
  ).not.toBeInTheDocument();
});

test("Quotesタブで切り替えるとShelfを出し、ブラウザの戻るでQuotesに戻る", async () => {
  renderAs(owner, "/reader?tab=highlights");

  fireEvent.click(await screen.findByRole("button", { name: BUTTON }));

  expect(screen.getByRole("tab", { name: "Shelf" })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  expect(screen.queryByText("my quotes")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "browser back" }));

  expect(screen.getByText("my quotes")).toBeInTheDocument();
});

test("プロフィールが届くまで下のタブを出さず、届いたら一緒に出す", async () => {
  let arrive;
  getByHandle.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  renderAs(other);

  expect(screen.getByRole("progressbar")).toBeInTheDocument();
  expect(screen.queryByRole("tab")).not.toBeInTheDocument();

  arrive({ data: { userId: 1, handle: "reader" } });

  expect(await screen.findByRole("tab", { name: "Shelf" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
});

test("プロフィールを取得できなくても、読み込み中のままにしない", async () => {
  getByHandle.mockRejectedValue(new Error("offline"));
  renderAs(other);

  expect(await screen.findByRole("tab", { name: "Shelf" })).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});
