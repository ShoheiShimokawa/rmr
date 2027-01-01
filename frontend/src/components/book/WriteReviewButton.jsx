import { useContext } from "react";
import { useNavigate } from "react-router-dom";
import { FaPenNib } from "react-icons/fa";
import UserContext from "../UserProvider";
import { PrimaryButton } from "../../ui/PrimaryButton";
import { useRequireLogin } from "../../hooks/useRequireLogin";
import { useBookLogin } from "./useBookLogin";
import {
  currentSearch,
  holdHandoff,
  takeHandoff,
} from "../../hooks/bookHandoff";

/** この本を選んだ状態で投稿画面を開くボタン。 */
export const WriteReviewButton = ({ book, editionBookIds }) => {
  const navigate = useNavigate();
  const user = useContext(UserContext)?.user;
  const { isLoggedIn } = useRequireLogin();
  const { openLogin, loginDialog } = useBookLogin(book, editionBookIds);

  const handleClick = () => {
    const handoff = { book, search: currentSearch() };
    if (!isLoggedIn()) {
      holdHandoff(handoff);
      openLogin();
      return;
    }
    takeHandoff();
    navigate("/postRegister", { state: handoff });
  };

  return (
    <div className="flex flex-col items-center my-2">
      {loginDialog}
      <PrimaryButton lang="ja" endIcon={<FaPenNib />} onClick={handleClick}>
        この本の感想を書く
      </PrimaryButton>
      {!user && (
        <div lang="ja" className="mt-1 text-sm font-soft font-bold">
          ログインすると星や感想を残せます
        </div>
      )}
    </div>
  );
};
