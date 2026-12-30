import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import UserContext from "./UserProvider";
import { registerAccount } from "../api/account";
import { HandleRegister } from "./HandleRegister";

jest.mock("../api/account");
jest.mock("../hooks/NotifyProvider", () => ({ useNotify: () => ({ notify: jest.fn() }) }));

afterEach(() => {
  delete window.gtag;
});

test("登録できたら合図を送る。IDは送らない", async () => {
  window.gtag = jest.fn();
  registerAccount.mockResolvedValue({ data: { user: {}, sessionToken: "dummy" } });
  render(
    <UserContext.Provider value={{ setUser: jest.fn(), setToken: jest.fn() }}>
      <HandleRegister account={{ registrationToken: "dummy" }} />
    </UserContext.Provider>
  );

  fireEvent.change(screen.getByLabelText("your ID"), { target: { value: "reader_one" } });
  fireEvent.click(screen.getByRole("button", { name: "create!" }));

  await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "sign_up", undefined));
});
