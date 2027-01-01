// 本を探す画面から投稿画面へ渡す内容({ search, book })を預かる。
let current = null;
let held = null;

/** 本を探す画面で表示中の検索を控える。 */
export const setCurrentSearch = (search) => {
  current = search;
};

export const currentSearch = () => current;

/** ログインを待つ間、引き継ぐ内容を預かる。 */
export const holdHandoff = (handoff) => {
  held = handoff;
};

/** 引き継ぐ内容を返し、預かっていた分は捨てる。指定がなければ預かっていた分を返す。 */
export const takeHandoff = (handoff) => {
  const result = handoff ?? held;
  held = null;
  return result;
};
