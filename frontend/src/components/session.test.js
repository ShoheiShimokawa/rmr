import { render, screen, act } from "@testing-library/react";
import { useContext } from "react";
import UserContext, { UserProvider } from "./UserProvider";
import { clearExpiredSession, SESSION_EXPIRED } from "../api/session";

const unauthorized = (token) => ({
  response: { status: 401 },
  config: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
});

const login = () => {
  localStorage.setItem("token", "old-token");
  localStorage.setItem("user", JSON.stringify({ userId: 1, name: "reader" }));
};

let expired;
const onExpired = () => expired++;

beforeEach(() => {
  localStorage.clear();
  expired = 0;
  window.addEventListener(SESSION_EXPIRED, onExpired);
});
afterEach(() => window.removeEventListener(SESSION_EXPIRED, onExpired));

describe("clearExpiredSession", () => {
  test("いまのトークンへの 401 は、認証情報を消して一度だけ知らせる", () => {
    login();

    clearExpiredSession(unauthorized("old-token"));
    clearExpiredSession(unauthorized("old-token"));

    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(expired).toBe(1);
  });

  test("ログインし直したあとに届いた古い 401 では、消さない", () => {
    login();
    localStorage.setItem("token", "new-token");

    clearExpiredSession(unauthorized("old-token"));

    expect(localStorage.getItem("token")).toBe("new-token");
    expect(expired).toBe(0);
  });

  test("401 以外と、ログインしていないときは何もしない", () => {
    clearExpiredSession(unauthorized());
    login();
    clearExpiredSession({ response: { status: 409 }, config: { headers: {} } });
    clearExpiredSession({});

    expect(localStorage.getItem("token")).toBe("old-token");
    expect(expired).toBe(0);
  });
});

test("ログインが切れると、画面もログアウトした状態になる", () => {
  login();
  const Name = () => <span>{useContext(UserContext).user?.name ?? "signed out"}</span>;
  render(
    <UserProvider>
      <Name />
    </UserProvider>
  );
  expect(screen.getByText("reader")).toBeInTheDocument();

  act(() => clearExpiredSession(unauthorized("old-token")));

  expect(screen.getByText("signed out")).toBeInTheDocument();
});
