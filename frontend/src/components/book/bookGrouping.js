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

/** 書名を、巻を除いた書名と巻の並びに分ける。 */
export const parseTitleAndVolume = (title, volumeField) => {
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
  return { base: normalize(rest), volumes };
};

const compareVolumes = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i].rank !== b[i].rank) return a[i].rank - b[i].rank;
  }
  return a.length - b.length;
};

const getOrCreate = (map, key, create) => {
  if (!map.has(key)) map.set(key, create());
  return map.get(key);
};

/**
 * 書名・著者・巻・言語・漫画かどうかが同じ本を1つにまとめる。同じ書名の本は
 * 小説、漫画の順に続けて、それぞれ巻順に並べる。書名の順は入力で最初に現れた順。
 * 戻り値は {key, comic, editions} の配列で、editionsは入力の順を保つ。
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

  return [...titles.values()].flatMap((series) =>
    series.flatMap((groups) =>
      [...groups.values()]
        .sort((a, b) => compareVolumes(a.volumes, b.volumes))
        .map(({ key, comic, editions }) => ({ key, comic, editions }))
    )
  );
};
