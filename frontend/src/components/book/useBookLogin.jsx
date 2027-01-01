import { useEffect, useRef, useState } from "react";
import { CustomDialog } from "../../ui/CustomDialog";
import { Login } from "../Login";
import {
  currentSearch,
  holdReturnBook,
  takeReturnBook,
} from "../../hooks/bookHandoff";

/**
 * 本の画面からのログイン。ログインできたら開き直せるように本を覚え、
 * 途中でやめたら忘れる。loginDialogは描画する場所に置く。
 */
export const useBookLogin = (book, editionBookIds) => {
  const [open, setOpen] = useState(false);
  const pending = useRef(false);

  useEffect(
    () => () => {
      if (pending.current) takeReturnBook();
    },
    []
  );

  const openLogin = () => {
    holdReturnBook({ book, editionBookIds, search: currentSearch() });
    pending.current = true;
    setOpen(true);
  };

  const finish = () => {
    pending.current = false;
    setOpen(false);
  };

  const cancel = () => {
    takeReturnBook();
    finish();
  };

  const loginDialog = open && (
    <CustomDialog open title="Login is Required" onClose={cancel} width="400px">
      <Login updated={finish} />
    </CustomDialog>
  );

  return { openLogin, loginDialog };
};
