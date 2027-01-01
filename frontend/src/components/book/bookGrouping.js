/** 検索結果を同じ本ごとにまとめ、シリーズを巻順に並べる。 */

const WORD_VOLUMES = { 上: 1, 前: 1, 中: 2, 下: 3, 後: 3 };
const ROMAN_VALUES = { I: 1, V: 5, X: 10 };
const JAPANESE = "\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Han}ー";
const TOKEN = "\\d{1,3}|[上中下前後][巻編篇]?|[IVX]+";

const TITLE_VOLUME_PATTERNS = [
  new RegExp(`\\s*[(\\[【〔]\\s*(?:第|[Vv]ol\\.?\\s*)?(${TOKEN})\\s*[巻集]?\\s*[)\\]】〕]$`, "u"),
  /\s*第\s*(\d{1,3})\s*[巻集部]$/u,
  /\s*(\d{1,3})\s*巻$/u,
  /(?:(?<!\d)\s*[.,:]\s*|\s+)(?:[Vv]ol\.?\s*)?(\d{1,3}|[上中下前後][巻編篇]?|II|III|IV|VI|VII|VIII|IX)$/u,
  new RegExp(`(?<=[${JAPANESE}])\\s*(\\d{1,2}|[IVX]+)$`, "u"),
];

const normalize = (text) =>
  (text || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}+#]/gu, "");

const romanToNumber = (roman) =>
  [...roman].reduce((sum, char, i) => {
    const value = ROMAN_VALUES[char];
    return value < ROMAN_VALUES[roman[i + 1]] ? sum - value : sum + value;
  }, 0);

/** 巻を表す語を {kind, rank} にする。読み取れなければnull。 */
const parseToken = (token) => {
  if (/^\d{1,3}$/.test(token)) return { kind: "number", rank: Number(token) };
  if (/^[IVX]+$/.test(token))
    return { kind: "number", rank: romanToNumber(token) };
  const word = token.match(/^([上中下前後])[巻編篇]?$/)?.[1];
  return word ? { kind: word, rank: WORD_VOLUMES[word] } : null;
};

const parseVolumeField = (text) => {
  const value = (text || "").normalize("NFKC").trim();
  if (!value) return null;
  const token = value
    .replace(/^[([【〔]\s*|\s*[)\]】〕]$/g, "")
    .replace(/^(第|vol(ume)?\.?|no\.?|#)\s*/i, "")
    .replace(/\s*[巻集部]$/, "");
  return (
    parseToken(token) || {
      kind: normalize(value),
      rank: Number.MAX_SAFE_INTEGER,
    }
  );
};

const extractTitleVolume = (title) => {
  for (const pattern of TITLE_VOLUME_PATTERNS) {
    const match = title.match(pattern);
    if (!match) continue;
    const volume = parseToken(match[1]);
    const rest = title.slice(0, match.index).trim();
    if (volume && rest) return { rest, volume };
  }
  return { rest: title, volume: null };
};

const splitTitle = (title, volumeField) => {
  const stripParallel = (text) => text.replace(/\s+=\s+.*$/, "");
  let { rest, volume } = extractTitleVolume((title || "").normalize("NFKC").trim());
  rest = stripParallel(rest);
  if (!volume) {
    ({ rest, volume } = extractTitleVolume(rest));
  }
  const volumes = volume ? [volume] : [];
  const fromField = parseVolumeField(volumeField);
  if (
    fromField &&
    !(volume?.kind === fromField.kind && volume.rank === fromField.rank)
  ) {
    volumes.push(fromField);
  }
  return { rest, volumes };
};

/** 書名を、巻を除いた書名と巻の並びに分ける。 */
export const parseTitleAndVolume = (title, volumeField) => {
  const { rest, volumes } = splitTitle(title, volumeField);
  return { base: normalize(rest), volumes };
};

/** 書名があり、著者名か表紙が欠けている本かどうか。 */
export const needsFill = (book) =>
  Boolean(book?.title && (!book.author || !book.thumbnail));

/** 巻の表記を除いた、表示用の書名。 */
export const titleWithoutVolume = (title) => splitTitle(title).rest;

// 欧文の書名は単語も空白で区切るため、空白とハイフンは日本語の後ろだけを区切りとする
const SUBTITLE_BOUNDARY = new RegExp(
  `\\s*[:;~〜―—–(\\[【「『〈《]|\\s+-|(?<=[${JAPANESE}])[\\s-]`,
  "gu"
);

const startsWithSeries = (title, series) =>
  [...title.matchAll(SUBTITLE_BOUNDARY)].some(
    ({ index }) =>
      normalize(titleWithoutVolume(title.slice(0, index))) === series
  );

/** 著者が同じで、巻を除いた書名が同じか、片方に副題が付いただけならtrue。 */
export const isSameSeries = (a, b) => {
  const author = normalize(a.author);
  if (!author || author !== normalize(b.author)) return false;
  const restA = titleWithoutVolume(a.title);
  const restB = titleWithoutVolume(b.title);
  const baseA = normalize(restA);
  const baseB = normalize(restB);
  if (!baseA || !baseB) return false;
  return (
    baseA === baseB ||
    startsWithSeries(restA, baseB) ||
    startsWithSeries(restB, baseA)
  );
};

const volumeLabel = ({ kind, rank }) => {
  if (kind === "number") return `${rank}巻`;
  if (["上", "中", "下"].includes(kind)) return `${kind}巻`;
  if (["前", "後"].includes(kind)) return `${kind}編`;
  return kind;
};

/** 「書名 · 巻 · 発行年」の見出し。分からない項目は省く。 */
export const editionHeading = ({ title, publishedDate }, volumes) =>
  [
    titleWithoutVolume(title),
    ...volumes.map(volumeLabel),
    publishedDate?.match(/^\d{4}/)?.[0],
  ]
    .filter(Boolean)
    .join(" · ");

export const compareVolumes = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i].rank !== b[i].rank) return a[i].rank - b[i].rank;
  }
  return a.length - b.length;
};

const getOrCreate = (map, key, create) => {
  if (!map.has(key)) map.set(key, create());
  return map.get(key);
};

/** 書名と、表紙を借りられる版の区分(巻・言語・漫画かどうか)。 */
const toEdition = (item) => {
  const { base, volumes } = parseTitleAndVolume(item.title, item.volume);
  const coverKey = JSON.stringify([
    volumes.map(({ kind, rank }) => [kind, rank]),
    item.language || "",
    Boolean(item.comic),
  ]);
  return { item, base, coverKey };
};

/**
 * 足りない著者名と表紙を、同じ書名の版から補う。著者が1人に決まらなければ補わない。
 * 表紙はcoverKeyが同じ版からだけ借りる。補うものが無ければ引数のitemをそのまま返す。
 */
const fillEdition = (item, coverKey, sameTitle) => {
  const authors = new Map();
  [item, ...sameTitle.map((edition) => edition.item)].forEach(({ author }) => {
    if (normalize(author)) authors.set(normalize(author), author);
  });
  if (authors.size !== 1) return item;
  const thumbnail =
    !item.thumbnail &&
    sameTitle.find(
      (edition) => edition.coverKey === coverKey && edition.item.thumbnail
    )?.item.thumbnail;
  if (item.author && !thumbnail) return item;
  return {
    ...item,
    author: item.author || [...authors.values()][0],
    ...(thumbnail && { thumbnail }),
  };
};

const isIncomplete = ({ author, thumbnail }) => !author || !thumbnail;

/** 検索結果の各版に、足りない著者名と表紙をほかの版から補う。順序は変えない。 */
export const fillFromEditions = (items) => {
  const editions = items.map(toEdition);
  const byTitle = new Map();
  editions.forEach((edition) =>
    getOrCreate(byTitle, edition.base, () => []).push(edition)
  );
  return editions.map(({ item, base, coverKey }) =>
    base && isIncomplete(item)
      ? fillEdition(item, coverKey, byTitle.get(base))
      : item
  );
};

/**
 * 登録済みの本に、足りない著者名と表紙を検索結果から補う。
 * 表紙は、検索結果にこの本自身があって版の区分が分かるときだけ補う。
 */
export const fillBookFromResults = (book, results) => {
  if (!isIncomplete(book)) return book;
  const own = results.find(
    (result) =>
      (book.isbn && result.isbn === book.isbn) ||
      (book.id && result.sourceId === book.id)
  );
  const { base } = parseTitleAndVolume(book.title, own?.volume);
  if (!base) return book;
  const sameTitle = results
    .map(toEdition)
    .filter((edition) => edition.base === base);
  return fillEdition(book, own ? toEdition(own).coverKey : null, sameTitle);
};

const BRACKETED = /[([【〔〈《<][^()[\]【】〔〕〈〉《》<>]*[)\]】〕〉》>]/g;
const EDITION_WORDS =
  /(?:児童|こども|子ども|子供|ジュニア)(?:向け)?版|映画化?(?:版|記念)?カバー版?|愛蔵版|新装版/g;

const isForChildren = (item) =>
  Boolean(item.editionLabels?.includes("児童向け"));

/**
 * 作品の題名と比べるための書名の候補と、巻の並びを返す。候補はそのままの書名、
 * 巻を除いた書名、さらに括弧書きと版の表記を除いた書名。
 */
export const parseWorkTitle = (title, volumeField) => {
  const full = (title || "").normalize("NFKC");
  // 巻を表す括弧書きは残す
  const plain = full
    .replace(BRACKETED, (part) =>
      parseVolumeField(part)?.rank < Number.MAX_SAFE_INTEGER ? part : " "
    )
    .replace(EDITION_WORDS, " ")
    .replace(/文庫版|改訂版|新版|改版/g, " ")
    .trim();
  const { rest, volumes } = splitTitle(plain || full, volumeField);
  return { titles: [full, titleWithoutVolume(full), rest], volumes };
};

/** 版の違いを除いた書名と言語、漫画かどうかのキー。 */
const workKey = ({ comic, editions: [{ title, language }] }) => {
  const full = (title || "").normalize("NFKC");
  const plain = full.replace(BRACKETED, " ").replace(EDITION_WORDS, " ").trim();
  return JSON.stringify([
    parseTitleAndVolume(plain || full).base,
    language || "",
    comic,
  ]);
};

/**
 * 同じ作品のカードが占める位置の中で、児童向けだけのカードを後ろに回す。
 * ほかのカードの位置は変えない。
 */
const putGeneralFirst = (groups) => {
  const works = new Map();
  groups.forEach((group, index) => {
    getOrCreate(works, workKey(group), () => []).push(index);
  });
  const result = [...groups];
  works.forEach((positions) => {
    const childrenOnly = (group) => group.editions.every(isForChildren);
    const members = positions.map((position) => groups[position]);
    const sorted = [
      ...members.filter((group) => !childrenOnly(group)),
      ...members.filter(childrenOnly),
    ];
    positions.forEach((position, i) => {
      result[position] = sorted[i];
    });
  });
  return result;
};

/**
 * 書名・著者・巻・言語・漫画かどうかが同じ本を1つにまとめる。同じ書名の本は
 * 小説、漫画の順に続けて、それぞれ巻順に並べる。書名の順は入力で最初に現れた順。
 * 同じ作品では一般向けを児童向けより先にする。
 * 戻り値は {key, comic, editions} の配列で、editionsは一般向け、児童向けの順に
 * それぞれ入力の順を保つ。
 */
export const groupSearchResults = (items) => {
  const entries = items.map((item) => ({
    item,
    author: normalize(item.author),
    ...parseTitleAndVolume(item.title, item.volume),
  }));
  const titleKey = ({ base, item }) => JSON.stringify([base, item.language || ""]);

  const authorsByTitle = new Map();
  entries.forEach((entry) => {
    const authors = getOrCreate(authorsByTitle, titleKey(entry), () => new Set());
    if (entry.author) authors.add(entry.author);
  });

  const titles = new Map();
  entries.forEach((entry, index) => {
    const authors = authorsByTitle.get(titleKey(entry));
    const author = entry.author || (authors.size === 1 ? [...authors][0] : "");
    // 書名か著者が決まらない本は、ほかの本とまとめない
    const key =
      entry.base && author
        ? JSON.stringify([titleKey(entry), author])
        : JSON.stringify([titleKey(entry), index]);
    const series = getOrCreate(titles, key, () => [new Map(), new Map()]);
    const comic = Boolean(entry.item.comic);
    const groupKey = JSON.stringify([
      key,
      comic,
      entry.volumes.map(({ kind, rank }) => [kind, rank]),
    ]);
    const group = getOrCreate(series[comic ? 1 : 0], groupKey, () => ({
      key: groupKey,
      comic,
      volumes: entry.volumes,
      editions: [],
    }));
    group.editions.push(entry.item);
  });

  const cards = [...titles.values()].flatMap((series) =>
    series.flatMap((groups) =>
      [...groups.values()]
        .sort((a, b) => compareVolumes(a.volumes, b.volumes))
        .map(({ key, comic, editions }) => ({
          key,
          comic,
          editions: [...editions].sort(
            (a, b) => isForChildren(a) - isForChildren(b)
          ),
        }))
    )
  );
  return putGeneralFirst(cards);
};
