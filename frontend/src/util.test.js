import {
  formatDescription,
  formatVolumeAndYear,
  toBookFromSearchResult,
} from "./util";

describe("formatVolumeAndYear", () => {
  test("巻と発行年を並べる", () => {
    expect(formatVolumeAndYear({ volume: "上", publishedDate: "2009" })).toBe(
      "上 · 2009"
    );
  });

  test("日付の形が違っても年だけにする", () => {
    expect(formatVolumeAndYear({ publishedDate: "2009-05-29" })).toBe("2009");
    expect(formatVolumeAndYear({ publishedDate: "2009.5" })).toBe("2009");
  });

  test("分かる方だけを出し、どちらも無ければ空文字", () => {
    expect(formatVolumeAndYear({ volume: "下", publishedDate: null })).toBe(
      "下"
    );
    expect(formatVolumeAndYear({ volume: null, publishedDate: null })).toBe("");
    expect(formatVolumeAndYear({})).toBe("");
  });
});

describe("formatDescription", () => {
  test("空・未定義の場合はそのまま返す", () => {
    expect(formatDescription("")).toBe("");
    expect(formatDescription(undefined)).toBe(undefined);
    expect(formatDescription(null)).toBe(null);
  });

  test("文末記号を含まないテキストはそのまま返す", () => {
    const text = "no terminal punctuation here";
    expect(formatDescription(text)).toBe(text);
  });

  test("英語の文を2文ごとに段落分けする", () => {
    const text =
      "A special new edition in celebration of the anniversary. Harry Potter has never been the star of a Quidditch team. He knows no spells.";
    expect(formatDescription(text)).toBe(
      "A special new edition in celebration of the anniversary. Harry Potter has never been the star of a Quidditch team.\n\nHe knows no spells."
    );
  });

  test("日本語の文を2文ごとに段落分けし、文間に余計な空白を入れない", () => {
    const text =
      "青豆はそう決めた。Qはquestion markのQだ。疑問を背負ったもの。彼女は歩きながら一人で肯いた。";
    expect(formatDescription(text)).toBe(
      "青豆はそう決めた。Qはquestion markのQだ。\n\n疑問を背負ったもの。彼女は歩きながら一人で肯いた。"
    );
  });
});

describe("toBookFromSearchResult", () => {
  test("検索結果(sourceId等)をbook形式(id等)に変換し、genreを内部enumに変換する", () => {
    const result = {
      sourceId: "abc123",
      isbn: "9784000000001",
      title: "Title",
      author: "Author",
      genre: "Fiction",
      description: "desc",
      thumbnail: "thumb.jpg",
      publishedDate: "2020",
    };

    expect(toBookFromSearchResult(result)).toEqual({
      id: "abc123",
      isbn: "9784000000001",
      title: "Title",
      author: "Author",
      genre: "FICTION",
      description: "desc",
      thumbnail: "thumb.jpg",
      publishedDate: "2020",
    });
  });

  test("未知のgenreはUNKNOWNになる", () => {
    const result = { sourceId: "x", title: "T", author: "A", genre: "Nonsense" };

    expect(toBookFromSearchResult(result).genre).toBe("UNKNOWN");
  });
});
