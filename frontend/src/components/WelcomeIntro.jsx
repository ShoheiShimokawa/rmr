import { useContext } from "react";
import { Link } from "react-router-dom";
import { Box } from "@mui/material";
import UserContext from "./UserProvider";

/** 未ログインの人に向けたサービス紹介。 */
export const WelcomeIntro = () => {
  const { user } = useContext(UserContext);
  if (user) return null;

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: 2,
        boxShadow: 1,
        p: 2,
        mb: 2,
      }}
    >
      <div className="font-soft font-bold">
        ReadMyReads, or rmr, is your reading hub — simple, honest, and
        shareable.
      </div>
      <div className="font-soft mt-1">
        Create your own digital bookshelf, share your favorite books, and
        capture the phrases that moved you.
      </div>
      <div className="font-soft mt-2">
        <Link to="/information" className="underline">
          About
        </Link>
      </div>
    </Box>
  );
};
