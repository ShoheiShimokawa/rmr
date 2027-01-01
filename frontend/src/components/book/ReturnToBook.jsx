import { useContext, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import UserContext from "../UserProvider";
import { BookExplore } from "./BookExplore";
import { takeReturnBook } from "../../hooks/bookHandoff";

/** ログインできたら、覚えた本を本を探す画面で開き直す。 */
export const ReturnToBook = () => {
  const { user } = useContext(UserContext);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    const resume = takeReturnBook();
    if (resume) navigate("/book", { state: { resume } });
  }, [user, navigate]);

  return null;
};

export const BookExploreRoute = () => {
  const { state, key } = useLocation();
  const resume = state?.resume;
  return <BookExplore key={resume ? key : "book"} resume={resume} />;
};
