import { sortByLanguagePreference, sortSearchResults } from "./BookSearch";

const book = (sourceId, language) => ({ sourceId, language });

describe("sortByLanguagePreference", () => {
  test("優先言語の本を先頭に、それ以外は元の順序を保ったまま並べる", () => {
    const items = [
      book("en-1", "en"),
      book("ja-1", "ja"),
      book("en-2", "en"),
      book("ja-2", "ja"),
    ];

    const sorted = sortByLanguagePreference(items, "ja");

    expect(sorted.map((b) => b.sourceId)).toEqual([
      "ja-1",
      "ja-2",
      "en-1",
      "en-2",
    ]);
  });

  test("優先言語の本が無ければ元の順序のまま返す", () => {
    const items = [book("en-1", "en"), book("fr-1", "fr")];

    const sorted = sortByLanguagePreference(items, "ja");

    expect(sorted.map((b) => b.sourceId)).toEqual(["en-1", "fr-1"]);
  });

  test("元の配列を破壊しない", () => {
    const items = [book("en-1", "en"), book("ja-1", "ja")];

    sortByLanguagePreference(items, "ja");

    expect(items.map((b) => b.sourceId)).toEqual(["en-1", "ja-1"]);
  });

  test("空配列を渡してもエラーにならない", () => {
    expect(sortByLanguagePreference([], "ja")).toEqual([]);
  });
});

describe("sortSearchResults", () => {
  const result = (sourceId, title, author, thumbnail, language = "ja") => ({
    sourceId,
    title,
    author,
    thumbnail,
    language,
  });
  const cover = "https://example.com/cover.jpg";
  const ids = (items) => items.map((b) => b.sourceId);

  test("書名が合う本を先に、その中では表紙と著者名がそろった本を先に並べる", () => {
    const items = [
      result("bare", "星の旅", undefined, undefined),
      result("magazine-1", "月刊誌 1月号", "編集部", cover),
      result("magazine-2", "月刊誌 2月号", "編集部", cover),
      result("magazine-3", "月刊誌 3月号", "編集部", cover),
      result("no-cover", "星の旅 下", "見本著者", null),
      result("no-author", "星の旅 外伝", "", cover),
      result("full", "星の旅 上", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅"))).toEqual([
      "full",
      "bare",
      "no-cover",
      "no-author",
      "magazine-1",
      "magazine-2",
      "magazine-3",
    ]);
  });

  test("記号、空白、全角と半角、大文字と小文字の違いを無視する", () => {
    const items = [
      result("other", "別の本", "別の著者", cover),
      result("kana", "ハリー・ポッター", "見本著者", cover),
      result("latin", "ＡＢＣ: Guide", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "ハリーポッター"))[0]).toBe("kana");
    expect(ids(sortSearchResults(items, "ja", "ﾊﾘｰﾎﾟｯﾀｰ"))[0]).toBe("kana");
    expect(ids(sortSearchResults(items, "ja", "abcguide"))[0]).toBe("latin");
  });

  test("空白で区切った言葉は、すべて書名か著者名に含まれる本を合う本とする", () => {
    const items = [
      result("title-only", "星の旅", "別の著者", cover),
      result("both", "星の旅", "見本 太郎", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅　見本太郎"))).toEqual([
      "both",
      "title-only",
    ]);
  });

  test("題名が検索の言葉そのものの本を、解説本より先に巻順で並べる", () => {
    const items = [
      result("guide", "『星の旅』を読む", "評論家", cover),
      result("study", "星の旅の研究", "研究者", cover),
      result("second", "星の旅 下 (見本文庫)", "見本著者", cover),
      result("first", "星の旅（上） (見本文庫)", "見本著者", cover),
      result("renewed", "新装版 星の旅 1巻", "見本著者", null),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅"))).toEqual([
      "first",
      "second",
      "renewed",
      "guide",
      "study",
    ]);
  });

  test("題名と著者名で探したときも、題名が一致する本を先にする", () => {
    const items = [
      result("guide", "星の旅を読む 見本太郎の世界", "評論家", cover),
      result("work", "星の旅", "見本 太郎", null),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅 見本太郎"))).toEqual([
      "work",
      "guide",
    ]);
  });

  test("著者名だけで探したときは、元の順序を保つ", () => {
    const items = [
      result("second", "星の旅 下", "見本太郎", cover),
      result("other", "別の本", "見本太郎", cover),
      result("first", "星の旅 上", "見本太郎", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "見本太郎"))).toEqual([
      "second",
      "other",
      "first",
    ]);
  });

  test("括弧で始まる題名も、巻を除いて一致とする", () => {
    const items = [
      result("guide", "【星の子】の研究", "研究者", cover),
      result("work", "【星の子】 1", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の子"))).toEqual([
      "work",
      "guide",
    ]);
  });

  test("言語の一致を、検索の言葉の一致より優先する", () => {
    const items = [
      result("en-match", "星の旅", "見本著者", cover, "en"),
      result("ja-other", "別の本", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "星の旅"))).toEqual([
      "ja-other",
      "en-match",
    ]);
  });

  test("検索の言葉が記号だけのときは言語だけで並べる", () => {
    const items = [
      result("en", "A", "B", cover, "en"),
      result("ja-bare", "星", undefined, undefined),
      result("ja-full", "旅", "見本著者", cover),
    ];

    expect(ids(sortSearchResults(items, "ja", "・!?"))).toEqual([
      "ja-bare",
      "ja-full",
      "en",
    ]);
  });
});
