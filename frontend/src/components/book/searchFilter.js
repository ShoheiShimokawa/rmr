/** 検索結果を、検索の言葉で絞り込み、本・漫画・雑誌に分ける。 */

export const CATEGORIES = [
  { value: "book", label: "本" },
  { value: "comic", label: "漫画" },
  { value: "magazine", label: "雑誌" },
];

/** 全角と半角、大文字と小文字をそろえ、記号と空白を取り除く。 */
export const normalizeForMatch = (text) =>
  (text || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]/gu, "");

const toHiragana = (text) =>
  text.replace(/[\u30a1-\u30f6]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60)
  );

const normalizeKana = (text) => toHiragana(normalizeForMatch(text));

/** 検索の言葉がすべて、書名・副題・著者名かそれらの読みに含まれる本だけを返す。 */
export const filterByQuery = (items, query) => {
  const words = query.split(/\s+/).map(normalizeKana).filter(Boolean);
  return items.filter((item) => {
    const fields = [
      `${item.title || ""}${item.volume || ""}`,
      item.subtitle,
      item.titleKana,
      item.author,
      item.authorKana,
      ...(item.authors || []),
    ].map(normalizeKana);
    return words.every((word) => fields.some((field) => field.includes(word)));
  });
};

export const categoryOf = (item) => {
  if (item.magazine) return "magazine";
  return item.comic ? "comic" : "book";
};
