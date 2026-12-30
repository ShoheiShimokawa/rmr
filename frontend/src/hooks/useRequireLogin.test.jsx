import { fireEvent, render, screen } from "@testing-library/react";
import UserContext from "../components/UserProvider";
import { useRequireLogin } from "./useRequireLogin";

jest.mock("../components/Login", () => ({
  Login: ({ updated }) => <button onClick={() => updated && updated()}>sign in</button>,
}));

const Probe = () => {
  const { isLoggedIn, LoginDialog, showLoginDialog } = useRequireLogin();
  return (
    <>
      <button onClick={() => isLoggedIn()}>post</button>
      {showLoginDialog && <LoginDialog />}
    </>
  );
};

const renderAs = (user) =>
  render(
    <UserContext.Provider value={{ user }}>
      <Probe />
    </UserContext.Provider>
  );

describe("useRequireLogin", () => {
  test("未ログインの操作でログインの小窓を開き、ログインできたら閉じる", () => {
    renderAs(null);
    expect(screen.queryByText("Login is Required")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("post"));
    expect(screen.getByText("Login is Required")).toBeInTheDocument();

    fireEvent.click(screen.getByText("sign in"));
    expect(screen.queryByText("Login is Required")).not.toBeInTheDocument();
  });

  test("ログイン済みなら小窓を開かない", () => {
    renderAs({ userId: 1 });
    fireEvent.click(screen.getByText("post"));
    expect(screen.queryByText("Login is Required")).not.toBeInTheDocument();
  });
});
