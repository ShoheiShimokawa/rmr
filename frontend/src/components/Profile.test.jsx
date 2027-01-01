import { render, screen } from "@testing-library/react";
import UserContext from "./UserProvider";
import { Profile } from "./Profile";
import { getProfile } from "../api/account";

jest.mock("../api/account", () => ({ getProfile: jest.fn() }));
jest.mock("../hooks/useFollow", () => ({
  useFollowers: () => ({ data: [] }),
  useFollows: () => ({ data: [] }),
  useFollowMutation: () => ({}),
  useUnfollowMutation: () => ({}),
}));
jest.mock("../hooks/useRequireLogin", () => ({
  useRequireLogin: () => ({ isLoggedIn: () => true }),
}));
jest.mock("../hooks/NotifyProvider", () => ({
  useNotify: () => ({ notify: () => {} }),
}));
jest.mock("framer-motion", () => ({
  motion: { div: ({ children }) => <div>{children}</div> },
}));
jest.mock("../components/Follower", () => ({ Follower: () => null }));
jest.mock("../components/Follow", () => ({ Follow: () => null }));
jest.mock("./ProfileChange", () => ({ ProfileChange: () => null }));
jest.mock("./ContributionMap", () => ({ ContributionMap: () => null }));

test("渡されたプロフィールは、取得し直さず最初から出す", () => {
  render(
    <UserContext.Provider value={{ user: null }}>
      <Profile account={{ userId: 1, name: "見本の読者", handle: "sample" }} />
    </UserContext.Provider>
  );

  expect(screen.getByText("見本の読者")).toBeInTheDocument();
  expect(screen.getByText("@sample")).toBeInTheDocument();
  expect(getProfile).not.toHaveBeenCalled();
});

test("本人には、Editと渡された操作を並べて出す", () => {
  render(
    <UserContext.Provider value={{ user: { userId: 1 } }}>
      <Profile
        account={{ userId: 1, name: "見本の読者", handle: "sample" }}
        extraAction={<button>preview</button>}
      />
    </UserContext.Provider>
  );

  expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "preview" })).toBeInTheDocument();
});
