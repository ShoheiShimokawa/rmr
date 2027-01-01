import {
  fillBookFromResults,
  fillFromEditions,
  groupSearchResults,
  isSameSeries,
  parseTitleAndVolume,
} from "./bookGrouping";

const book = (sourceId, title, extra = {}) => ({
  sourceId,
  title,
  author: "見本著者",
  language: "ja",
  ...extra,
});
const ids = (groups) =>
  groups.map((group) => group.editions.map((item) => item.sourceId));

describe("parseTitleAndVolume", () => {
  const ranks = (title, volume) =>
    parseTitleAndVolume(title, volume).volumes.map((v) => v.rank);

  test("巻の欄と書名の終わりから巻を読み取る", () => {
    expect(ranks("有頂天家族", "4")).toEqual([4]);
    expect(ranks("有頂天家族", "第2巻")).toEqual([2]);
    expect(ranks("有頂天家族 3")).toEqual([3]);
    expect(ranks("有頂天家族（１）")).toEqual([1]);
    expect(ranks("三体", "下")).toEqual([3]);
    expect(ranks("三体II")).toEqual([2]);
    expect(ranks("三体Ⅲ", "上")).toEqual([3, 1]);
    expect(ranks("三体 2", "2")).toEqual([2]);
  });

  test("巻ではない数字や文字は書名に残す", () => {
    expect(ranks("1984")).toEqual([]);
    expect(ranks("Web 2.0")).not.toEqual([2]);
    expect(ranks("地下")).toEqual([]);
    expect(ranks("Malcolm X")).toEqual([]);
  });

  test("並列書名を除いて同じ書名とする", () => {
    expect(parseTitleAndVolume("有頂天家族 = Sample Family. 2")).toEqual(
      parseTitleAndVolume("有頂天家族 2")
    );
  });
});

describe("isSameSeries", () => {
  const same = (a, b) =>
    isSameSeries(
      { title: a, author: "見本著者" },
      { title: b, author: "見本 著者" }
    );

  test("巻の違いと副題を同じシリーズとする", () => {
    expect(same("有頂天家族 2", "有頂天家族")).toBe(true);
    expect(same("有頂天家族　二代目の帰朝", "有頂天家族（1）")).toBe(true);
    expect(same("Sample: A Sequel", "Sample")).toBe(true);
  });

  test("別の書名や、著者が分からない本は分ける", () => {
    expect(same("有頂天家族の話", "有頂天家族")).toBe(false);
    expect(same("Sample Days", "Sample")).toBe(false);
    expect(isSameSeries({ title: "有頂天家族" }, { title: "有頂天家族" })).toBe(
      false
    );
  });
});

describe("fillFromEditions", () => {
  const bare = (extra) =>
    book("bare", "星の旅", { author: null, publishedDate: "2018", ...extra });
  const full = (extra) =>
    book("full", "星の旅", {
      thumbnail: "cover.jpg",
      publishedDate: "2020",
      ...extra,
    });

  test("足りない著者名と表紙を補い、発行年は変えない", () => {
    const [filled, source] = fillFromEditions([bare(), full()]);

    expect(filled).toEqual(
      bare({ author: "見本著者", thumbnail: "cover.jpg" })
    );
    expect(source).toEqual(full());
  });

  test("もともとある著者名と表紙は変えない", () => {
    const own = bare({ author: "見本 著者", thumbnail: "own.jpg" });

    expect(fillFromEditions([own, full()])[0]).toBe(own);
  });

  test("同じ書名の著者が2人以上なら補わない", () => {
    const target = bare();
    const items = [target, full(), book("x", "星の旅", { author: "別の著者" })];

    expect(fillFromEditions(items)[0]).toBe(target);
  });

  test.each([
    ["巻", { volume: "2" }],
    ["言語", { language: "en" }],
    ["漫画かどうか", { comic: true }],
  ])("%sが違う版の表紙は借りない", (_, difference) => {
    const [filled] = fillFromEditions([bare(), full(difference)]);

    expect(filled.author).toBe("見本著者");
    expect(filled.thumbnail).toBeUndefined();
  });

  test("登録済みの本は、検索結果に自身があるときだけ表紙も補う", () => {
    const saved = { id: "bare", title: "星の旅", author: null };

    expect(fillBookFromResults(saved, [bare(), full()])).toEqual({
      ...saved,
      author: "見本著者",
      thumbnail: "cover.jpg",
    });
    expect(fillBookFromResults(saved, [full()])).toEqual({
      ...saved,
      author: "見本著者",
    });
    expect(fillBookFromResults(saved, [])).toBe(saved);
  });
});

describe("groupSearchResults", () => {
  test("小説と漫画を分け、漫画は巻順に並べる", () => {
    const comic = (volume) =>
      book(`comic-${volume}`, "有頂天家族", { volume, comic: true });
    const items = [
      comic("4"),
      comic("1"),
      book("novel", "有頂天家族"),
      comic("3"),
      comic("2"),
    ];

    const groups = groupSearchResults(items);

    expect(ids(groups)).toEqual([
      ["novel"],
      ["comic-1"],
      ["comic-2"],
      ["comic-3"],
      ["comic-4"],
    ]);
    expect(groups.map((g) => g.comic)).toEqual([false, true, true, true, true]);
  });

  test("版違いは入力の順のまま1つにまとめる", () => {
    const items = [
      book("new", "三体", { publishedDate: "2024" }),
      book("old", "三体", { publishedDate: "2019", author: "見本 著者" }),
    ];

    expect(ids(groupSearchResults(items))).toEqual([["new", "old"]]);
  });

  test("巻、言語、著者が違う本はまとめない", () => {
    const items = [
      book("a", "三体", { volume: "上" }),
      book("b", "三体", { volume: "下" }),
      book("c", "三体", { volume: "上", language: "en" }),
      book("d", "三体", { volume: "上", author: "別の著者" }),
    ];

    expect(groupSearchResults(items)).toHaveLength(4);
  });

  test("著者名がない本は、同じ書名の著者が1人のときだけまとめる", () => {
    const single = [book("a", "星の旅"), book("b", "星の旅", { author: null })];
    expect(ids(groupSearchResults(single))).toEqual([["a", "b"]]);

    const ambiguous = [
      book("a", "星の旅"),
      book("b", "星の旅", { author: "別の著者" }),
      book("c", "星の旅", { author: null }),
    ];
    expect(ids(groupSearchResults(ambiguous))).toEqual([["a"], ["b"], ["c"]]);

    const unknown = [
      book("a", "星の旅", { author: null }),
      book("b", "星の旅", { author: null }),
    ];
    expect(ids(groupSearchResults(unknown))).toEqual([["a"], ["b"]]);
  });

  const forChildren = { editionLabels: ["児童向け"] };

  test("著者名の書き方が違っても、同じ書名は一般向けを先にする", () => {
    const items = [
      book("child", "見本の物語 (角川つばさ文庫)", {
        ...forChildren,
        author: "見本著者 原作",
      }),
      book("other", "別の本"),
      book("general", "見本の物語"),
    ];

    expect(ids(groupSearchResults(items))).toEqual([
      ["general"],
      ["other"],
      ["child"],
    ]);
  });

  test("同じカードの中では一般向けの版を代表にする", () => {
    const items = [
      book("child", "見本の物語", forChildren),
      book("general", "見本の物語"),
    ];

    expect(ids(groupSearchResults(items))).toEqual([["general", "child"]]);
  });

  test("児童向けしかない作品と、漫画の位置は変えない", () => {
    const items = [
      book("child", "児童の見本", forChildren),
      book("other", "別の本"),
      book("novel", "見本の物語", forChildren),
      book("comic", "見本の物語", { comic: true }),
    ];

    expect(ids(groupSearchResults(items))).toEqual([
      ["child"],
      ["other"],
      ["novel"],
      ["comic"],
    ]);
  });

  test("シリーズは続けて並べる", () => {
    const items = [
      book("3", "三体III"),
      book("other", "別の本"),
      book("1", "三体"),
      book("2", "三体II"),
    ];

    expect(ids(groupSearchResults(items))).toEqual([
      ["1"],
      ["2"],
      ["3"],
      ["other"],
    ]);
  });
});
