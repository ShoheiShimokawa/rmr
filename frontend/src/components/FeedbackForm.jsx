import { useState } from "react";
import { Button, TextField } from "@mui/material";
import { sendFeedback } from "../api/feedback";
import { useRequireLogin } from "../hooks/useRequireLogin";

/** ひとことの最大文字数(サーバー側と同じ) */
export const MAX_FEEDBACK_LENGTH = 500;

const errorMessage = (error) =>
  error.response?.status === 429
    ? "You've reached today's limit. Please try again tomorrow."
    : "Couldn't send your message. Please try again later.";

/** 運営者に「ひとこと」を送る入力欄。送れるのはログインした人だけ。 */
export const FeedbackForm = () => {
  const { user, LoginDialog, showLoginDialog, isLoggedIn } = useRequireLogin();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isLoggedIn()) return;
    setSending(true);
    setResult(null);
    try {
      await sendFeedback(message.trim());
      setMessage("");
      setResult({ ok: true, text: "Thank you! Your message has been sent." });
    } catch (error) {
      setResult({ ok: false, text: errorMessage(error) });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="font-soft mt-5">
      {showLoginDialog && <LoginDialog />}
      <div className="mb-2 text-3xl font-bold">Tell us one thing</div>
      <div className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
        Something you noticed, wished for, or got stuck on. Japanese is fine
        too. Your message goes to the developer with your user ID, so please
        don't include personal information.
      </div>
      {user ? (
        <form onSubmit={handleSubmit} className="max-w-xl">
          <TextField
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            multiline
            minRows={3}
            fullWidth
            placeholder="Your message"
            helperText={`${message.length} / ${MAX_FEEDBACK_LENGTH}`}
            slotProps={{ htmlInput: { maxLength: MAX_FEEDBACK_LENGTH, "aria-label": "Your message" } }}
          />
          <div className="mt-2">
            <Button
              type="submit"
              variant="contained"
              disabled={sending || !message.trim()}
            >
              {sending ? "Sending..." : "Send"}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outlined" onClick={isLoggedIn}>
          Log in to send a message
        </Button>
      )}
      {result && (
        <div
          role={result.ok ? "status" : "alert"}
          className={`mt-2 text-sm ${result.ok ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
        >
          {result.text}
        </div>
      )}
    </div>
  );
};
