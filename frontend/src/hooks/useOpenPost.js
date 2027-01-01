import { useNavigate } from "react-router-dom";
import { currentSearch, holdHandoff, takeHandoff } from "./bookHandoff";

/**
 * 投稿ボタンの処理を返します。本を探す画面の検索は投稿画面へ引き継ぎます。
 */
export const useOpenPost = (isLoggedIn) => {
  const navigate = useNavigate();

  return () => {
    const search = currentSearch();
    const handoff = search ? { search } : null;
    if (!isLoggedIn()) {
      if (handoff) holdHandoff(handoff);
      return false;
    }
    navigate("/postRegister", { state: takeHandoff(handoff) });
    return true;
  };
};
