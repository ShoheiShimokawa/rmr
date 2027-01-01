import { categoryOf, filterByQuery } from "./searchFilter";

const ids = (items) => items.map((item) => item.sourceId);

describe("filterByQuery", () => {
  const items = [
    { sourceId: "title", title: "星の旅", author: "見本太郎" },
    { sourceId: "subtitle", title: "記録", subtitle: "星の旅" },
    { sourceId: "second", title: "別の本", authors: ["著者甲", "星野旅人"] },
    { sourceId: "kana", title: "旅路", titleKana: "ホシ ノ タビ" },
    { sourceId: "none", title: "関係ない本", author: "著者乙" },
  ];

  test("書名か副題に言葉がある本だけを残す", () => {
    expect(ids(filterByQuery(items, "星の旅"))).toEqual(["title", "subtitle"]);
  });

  test("2人目以降の著者名と読みも照らし合わせる", () => {
    expect(ids(filterByQuery(items, "星野旅人"))).toEqual(["second"]);
    expect(ids(filterByQuery(items, "ほしのたび"))).toEqual(["kana"]);
  });

  test("複数の言葉は、すべて含む本を残し、記号と全角半角を無視する", () => {
    expect(ids(filterByQuery(items, "星の・旅　見本太郎"))).toEqual(["title"]);
  });
});

test("雑誌の印を漫画より優先して分ける", () => {
  expect(categoryOf({})).toBe("book");
  expect(categoryOf({ comic: true })).toBe("comic");
  expect(categoryOf({ comic: true, magazine: true })).toBe("magazine");
});
