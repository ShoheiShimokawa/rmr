import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import UserContext from "./UserProvider";
import { LoginPrompt } from "./LoginPrompt";
import { ReturnAfterLogin } from "./ReturnAfterLogin";

const returnTo = { book: { id: "a" }, search: null };

const Place = () => {
  const { pathname, state } = useLocation();
  return <p>{`${pathname} ${JSON.stringify(state)}`}</p>;
};

const App = () => {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();
  return (
    <UserContext.Provider value={{ user }}>
      <ReturnAfterLogin />
      <Place />
      <Routes>
        <Route
          path="/"
          element={<LoginPrompt reason="理由" returnTo={returnTo} />}
        />
      </Routes>
      {/* ログインはホームへの移動と同時に、新規登録はその場で終わる */}
      <button
        onClick={() => {
          setUser({ userId: 1 });
          navigate("/");
        }}
      >
        login
      </button>
      <button onClick={() => setUser({ userId: 1 })}>register</button>
      <button onClick={() => navigate("/information")}>leave</button>
    </UserContext.Provider>
  );
};

const renderApp = () =>
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>
  );

const openLogin = () =>
  fireEvent.click(screen.getByRole("link", { name: "ログインする" }));

test.each(["login", "register"])(
  "案内から進んで%sが終わると、本を探す画面へ本を渡して戻る",
  (action) => {
    renderApp();
    openLogin();

    fireEvent.click(screen.getByText(action));

    expect(
      screen.getByText(`/book ${JSON.stringify(returnTo)}`)
    ).toBeInTheDocument();
  }
);

test("ログインせずに離れたら、後でログインしても本へは移らない", () => {
  renderApp();
  openLogin();
  fireEvent.click(screen.getByText("leave"));

  fireEvent.click(screen.getByText("login"));

  expect(screen.getByText("/ null")).toBeInTheDocument();
});
