import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FeedbackForm } from "./FeedbackForm";
import UserContext from "./UserProvider";
import { sendFeedback } from "../api/feedback";

jest.mock("../api/feedback", () => ({ sendFeedback: jest.fn() }));
jest.mock("./Login", () => ({ Login: () => <div>login form</div> }));

const renderForm = (user) =>
  render(
    <UserContext.Provider value={{ user }}>
      <FeedbackForm />
    </UserContext.Provider>
  );

const write = (text) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), {
    target: { value: text },
  });
const sendButton = () => screen.getByRole("button", { name: "Send" });

describe("FeedbackForm", () => {
  beforeEach(() => sendFeedback.mockReset());

  test("前後の空白を除いて送り、送れたら欄を空にしてお礼を出す", async () => {
    sendFeedback.mockResolvedValue({});
    renderForm({ userId: 1 });
    expect(sendButton()).toBeDisabled();

    write("  本棚が使いやすい  ");
    fireEvent.click(sendButton());

    expect(await screen.findByRole("status")).toHaveTextContent("Thank you!");
    expect(sendFeedback).toHaveBeenCalledWith("本棚が使いやすい");
    expect(screen.getByRole("textbox", { name: "Your message" })).toHaveValue("");
  });

  test.each([
    [429, "today's limit"],
    [502, "Couldn't send"],
  ])("送れなかったら(%i)理由を出し、書いた文は残す", async (status, text) => {
    sendFeedback.mockRejectedValue({ response: { status } });
    renderForm({ userId: 1 });

    write("ひとこと");
    fireEvent.click(sendButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("textbox", { name: "Your message" })).toHaveValue("ひとこと");
    await waitFor(() => expect(sendButton()).toBeEnabled());
  });

  test("ログインしていない人には入力欄を出さず、ログインの案内を出す", async () => {
    renderForm(null);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Log in to send a message" }));

    expect(await screen.findByText("login form")).toBeInTheDocument();
    expect(sendFeedback).not.toHaveBeenCalled();
  });
});
