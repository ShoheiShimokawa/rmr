import { useContext, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import UserContext from "./UserProvider";

/**
 * ログイン画面にreturnToが渡されていれば、ログイン後に本を探す画面でその本を開き直す。
 * ログインせずにログイン画面を離れたら忘れる。
 */
export const ReturnAfterLogin = () => {
  const { user } = useContext(UserContext);
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const pending = useRef(null);

  useEffect(() => {
    if (!user) {
      pending.current =
        pathname === "/login" ? state?.returnTo ?? null : null;
      return;
    }
    const returnTo = pending.current;
    pending.current = null;
    if (returnTo) navigate("/book", { replace: true, state: returnTo });
  }, [user, pathname, state, navigate]);

  return null;
};
