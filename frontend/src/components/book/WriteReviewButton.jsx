import { useNavigate } from "react-router-dom";
import { FaPenNib } from "react-icons/fa";
import { PrimaryButton } from "../../ui/PrimaryButton";
import { useRequireLogin } from "../../hooks/useRequireLogin";
import {
  currentSearch,
  holdHandoff,
  takeHandoff,
} from "../../hooks/bookHandoff";

/** この本を選んだ状態で投稿画面を開くボタン。 */
export const WriteReviewButton = ({ book }) => {
  const navigate = useNavigate();
  const { isLoggedIn, LoginDialog, showLoginDialog } = useRequireLogin();

  const handleClick = () => {
    const handoff = { book, search: currentSearch() };
    if (!isLoggedIn()) {
      holdHandoff(handoff);
      return;
    }
    takeHandoff();
    navigate("/postRegister", { state: handoff });
  };

  return (
    <div className="flex justify-center my-2">
      {showLoginDialog && <LoginDialog />}
      <PrimaryButton lang="ja" endIcon={<FaPenNib />} onClick={handleClick}>
        この本の感想を書く
      </PrimaryButton>
    </div>
  );
};
