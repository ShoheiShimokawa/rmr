import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Box, IconButton, InputBase } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import UserContext from "./UserProvider";
import { isBlank } from "../util";

const OPEN_FEATURES = ["本を探す", "本の詳細を見る", "著者名から作品を探す"];

/** 未ログインの人に向けた先頭の案内。検索窓から、本を探す画面の検索結果へ進める。 */
export const WelcomeIntro = () => {
  const { user } = useContext(UserContext);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  if (user) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isBlank(query)) return;
    navigate("/book", {
      state: { search: { query, searchedQuery: null, books: [] } },
    });
  };

  // 日本語入力の確定のEnterでは送信しない
  const handleKeyDown = (event) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      if (event.key === "Enter") event.preventDefault();
    }
  };

  return (
    <Box
      component="section"
      lang="ja"
      sx={{
        textAlign: "center",
        px: 2,
        pt: { xs: 5, md: 9 },
        mb: { xs: 8, md: 12 },
      }}
    >
      <h1 className="text-2xl md:text-3xl font-soft font-bold">
        次に読む本を、見つけよう。
      </h1>
      <Box
        component="form"
        role="search"
        onSubmit={handleSubmit}
        sx={{
          display: "flex",
          maxWidth: 480,
          mx: "auto",
          mt: 4,
          pl: 3,
          pr: 1,
          py: 0.75,
          borderRadius: 999,
          bgcolor: "action.hover",
        }}
      >
        <InputBase
          sx={{ flex: 1 }}
          placeholder="題名や著者名を入力"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          inputProps={{ "aria-label": "題名や著者名" }}
        />
        <IconButton type="submit" aria-label="検索">
          <SearchIcon />
        </IconButton>
      </Box>
      <div className="mt-8 text-xs font-soft text-zinc-500 dark:text-zinc-400">
        ログインなしで使えます
      </div>
      <ul className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm font-soft">
        {OPEN_FEATURES.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      <div className="mt-6 text-xs font-soft">
        <Link
          to="/information"
          className="underline text-zinc-500 dark:text-zinc-400"
        >
          About
        </Link>
      </div>
    </Box>
  );
};
