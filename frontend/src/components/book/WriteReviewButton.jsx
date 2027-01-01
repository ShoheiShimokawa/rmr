import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaPenNib } from "react-icons/fa";
import { PrimaryButton } from "../../ui/PrimaryButton";
import UserContext from "../UserProvider";
import { LoginPrompt } from "../LoginPrompt";
import {
  currentSearch,
  holdHandoff,
  takeHandoff,
} from "../../hooks/bookHandoff";

/** この本を選んだ状態で投稿画面を開くボタン。 */
export const WriteReviewButton = ({ book, editionBookIds }) => {
  const navigate = useNavigate();
  const { user } = useContext(UserContext);
  const [asked, setAsked] = useState(false);

  const handleClick = () => {
    const handoff = { book, search: currentSearch() };
    if (!user) {
      holdHandoff(handoff);
      setAsked(true);
      return;
    }
    takeHandoff();
    navigate("/postRegister", { state: handoff });
  };

  return (
    <div className="flex flex-col items-center my-2">
      <PrimaryButton lang="ja" endIcon={<FaPenNib />} onClick={handleClick}>
        この本の感想を書く
      </PrimaryButton>
      {asked && !user && (
        <LoginPrompt
          reason="星や感想を残すにはログインが必要です"
          returnTo={{ book, editionBookIds, search: currentSearch() }}
        />
      )}
    </div>
  );
};
