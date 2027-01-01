import { Link } from "react-router-dom";

/** ログインが必要な理由と、ログイン画面へのリンク。returnToはログイン後に開き直す本と検索。 */
export const LoginPrompt = ({ reason, returnTo }) => (
  <div
    lang="ja"
    role="status"
    className="my-2 text-center text-xs font-soft text-zinc-600 dark:text-zinc-400"
  >
    {reason}
    <Link to="/login" state={{ returnTo }} className="ml-2 underline">
      ログインする
    </Link>
  </div>
);
