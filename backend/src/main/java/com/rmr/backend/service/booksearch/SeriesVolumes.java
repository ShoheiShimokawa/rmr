package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.util.StringUtils;

/** 上下巻や続き物の巻を読み取り、足りない巻や同じ作品のほかの巻を候補から選ぶ。 */
final class SeriesVolumes {

    private static final String NUMBER = "number";
    private static final Map<String, Integer> WORD_RANKS = Map.of("上", 1, "前", 1, "中", 2, "下", 3, "後", 3);
    private static final String TOKEN = "\\d{1,3}|[上中下前後][巻編篇]?|[IVX]+";
    private static final List<Pattern> TITLE_PATTERNS = List.of(
            Pattern.compile("\\s*[(\\[【〔]\\s*(?:第|[Vv]ol\\.?\\s*)?(" + TOKEN + ")\\s*[巻集]?\\s*[)\\]】〕]$"),
            Pattern.compile("\\s*第\\s*(\\d{1,3})\\s*[巻集部]$"),
            Pattern.compile("\\s*(\\d{1,3})\\s*巻$"),
            Pattern.compile("(?:(?<!\\d)\\s*[.,:]\\s*|\\s+)(?:[Vv]ol\\.?\\s*)?"
                    + "(\\d{1,3}|[上中下前後][巻編篇]?|II|III|IV|VI|VII|VIII|IX)$"),
            Pattern.compile("(?<=[\\p{IsHiragana}\\p{IsKatakana}\\p{IsHan}ー])\\s*(\\d{1,2}|[IVX]+)$"));
    private static final Pattern PARALLEL_TITLE = Pattern.compile("\\s+=\\s+.*$");
    private static final Pattern SUBTITLE_SEPARATOR = Pattern.compile("\\s:\\s");
    private static final Pattern KEY_STRIP = Pattern.compile("[^\\p{L}\\p{M}\\p{N}+#]");

    private SeriesVolumes() {
    }

    record Volume(String kind, int rank) {
        boolean countable() {
            return NUMBER.equals(kind) || WORD_RANKS.containsKey(kind);
        }
    }

    /** 巻を除いた書名、その比較用キー、巻の並び。 */
    record Parsed(String title, String base, List<Volume> volumes) {
    }

    /** 巻を除いて同じ作品とみなす単位。prefixは最後の巻より上の階層(部など)。 */
    private record Work(String base, String author, boolean comic, String language, List<Volume> prefix) {
    }

    /** 抜けのある作品。 */
    record Gap(String queryTitle, String author, Work work, int firstIndex, List<Volume> present,
            List<String> isbns) {
    }

    static Parsed parse(String title, String volumeField) {
        String rest = nfkc(title);
        Extracted extracted = extract(rest);
        rest = PARALLEL_TITLE.matcher(extracted.rest()).replaceFirst("");
        Volume volume = extracted.volume();
        if (volume == null) {
            Extracted again = extract(rest);
            rest = again.rest();
            volume = again.volume();
        }
        List<Volume> volumes = new ArrayList<>();
        if (volume != null) {
            volumes.add(volume);
        }
        Volume fromField = parseField(volumeField);
        if (fromField != null && !fromField.equals(volume)) {
            volumes.add(fromField);
        }
        return new Parsed(rest, key(rest), volumes);
    }

    /** 巻次が空の本に、書名から読み取った巻を巻次として入れる。 */
    static BookSearchResult labelVolume(BookSearchResult book) {
        List<Volume> volumes = parse(book.title(), null).volumes();
        if (StringUtils.hasText(book.volume()) || volumes.isEmpty()) {
            return book;
        }
        Volume volume = volumes.get(0);
        return book.withVolume(NUMBER.equals(volume.kind()) ? String.valueOf(volume.rank()) : volume.kind());
    }

    /** 検索に使う、巻と副題を除いた書名。 */
    static String queryTitle(String title) {
        return SUBTITLE_SEPARATOR.split(parse(title, null).title(), 2)[0].trim();
    }

    /** 抜けのある日本語の作品を、検索結果に現れた順に最大limit件返す。 */
    static List<Gap> findGaps(List<BookSearchResult> results, int limit) {
        Map<Work, List<Integer>> works = new LinkedHashMap<>();
        for (int i = 0; i < results.size(); i++) {
            BookSearchResult result = results.get(i);
            Parsed parsed = parse(result.title(), result.volume());
            Work work = workOf(result, parsed);
            if (work != null && JapaneseTextUtils.containsJapanese(result.title())) {
                works.computeIfAbsent(work, k -> new ArrayList<>()).add(i);
            }
        }

        List<Gap> gaps = new ArrayList<>();
        for (Map.Entry<Work, List<Integer>> entry : works.entrySet()) {
            if (gaps.size() >= limit) {
                break;
            }
            List<BookSearchResult> members = entry.getValue().stream().map(results::get).toList();
            List<Volume> present = members.stream().map(SeriesVolumes::lastVolume).distinct().toList();
            if (hasNumberGap(present) || hasWordGap(present)) {
                BookSearchResult first = members.get(0);
                gaps.add(new Gap(queryTitle(first.title()), first.author(), entry.getKey(), entry.getValue().get(0),
                        present, members.stream().map(BookSearchResult::isbn).filter(Objects::nonNull).toList()));
            }
        }
        return gaps;
    }

    /** 候補から、抜けている巻を1巻につき1冊ずつ巻順で返す。 */
    static List<BookSearchResult> missingVolumes(Gap gap, List<BookSearchResult> candidates, int limit) {
        boolean numberGap = hasNumberGap(gap.present());
        boolean wordGap = hasWordGap(gap.present());
        boolean zengo = isZengo(gap.present());
        List<BookSearchResult> matches = candidates.stream()
                .filter(candidate -> gap.work().equals(workOf(candidate, parse(candidate.title(), candidate.volume()))))
                .filter(candidate -> {
                    Volume volume = lastVolume(candidate);
                    if (gap.present().contains(volume)) {
                        return false;
                    }
                    if (NUMBER.equals(volume.kind())) {
                        return numberGap && volume.rank() > 0;
                    }
                    return wordGap && ("中".equals(volume.kind()) || zengo == isZengo(List.of(volume)));
                })
                .toList();
        return onePerVolume(matches, gap.isbns(), limit);
    }

    /**
     * 指定の本と同じ作品の、ほかの巻を巻順で返す。指定の本の巻が分からない場合や、
     * 小説と漫画のどちらか判別できない場合は空を返す。
     */
    static List<BookSearchResult> otherVolumes(String title, String author, String isbn, String sourceId,
            List<BookSearchResult> candidates, int limit) {
        Parsed requested = parse(title, null);
        String authorKey = BookMatchKeys.normalize(author);
        BookSearchResult current = candidates.stream()
                .filter(c -> (isbn != null && isbn.equals(c.isbn()))
                        || (sourceId != null && sourceId.equals(c.sourceId())))
                .findFirst()
                .orElse(null);
        List<Volume> currentVolumes = current != null
                ? parse(current.title(), current.volume()).volumes()
                : requested.volumes();
        if (currentVolumes.isEmpty()) {
            return List.of();
        }
        Volume own = currentVolumes.get(currentVolumes.size() - 1);
        List<Volume> prefix = currentVolumes.subList(0, currentVolumes.size() - 1);

        List<BookSearchResult> matches = candidates.stream()
                .filter(c -> {
                    Work work = workOf(c, parse(c.title(), c.volume()));
                    return work != null
                            && work.base().equals(requested.base())
                            && work.author().equals(authorKey)
                            && work.prefix().equals(prefix)
                            && (current == null || work.comic() == current.comic());
                })
                .filter(c -> {
                    Volume volume = lastVolume(c);
                    return !volume.equals(own) && NUMBER.equals(volume.kind()) == NUMBER.equals(own.kind());
                })
                .toList();
        Set<Boolean> kinds = matches.stream().map(BookSearchResult::comic).collect(Collectors.toSet());
        if (kinds.size() > 1) {
            return List.of();
        }
        return onePerVolume(matches, isbn == null ? List.of() : List.of(isbn), limit);
    }

    /** 巻ごとに、手元の巻とISBNが近い(同じ版とみられる)もの、次いで刊行の新しいものを選ぶ。 */
    private static List<BookSearchResult> onePerVolume(List<BookSearchResult> books, List<String> isbns, int limit) {
        Comparator<BookSearchResult> preference = Comparator
                .<BookSearchResult>comparingInt(book -> book.isbn() == null ? 0 : 1)
                .thenComparingInt(book -> closeness(book.isbn(), isbns))
                .thenComparing(book -> Objects.toString(book.publishedDate(), ""));
        Comparator<Volume> order = Comparator.comparingInt(Volume::rank).thenComparing(Volume::kind);
        Map<Volume, BookSearchResult> best = new TreeMap<>(order);
        for (BookSearchResult book : books) {
            best.merge(lastVolume(book), book, (a, b) -> preference.compare(a, b) >= 0 ? a : b);
        }
        return best.values().stream().limit(limit).toList();
    }

    private static int closeness(String isbn, List<String> others) {
        if (isbn == null) {
            return 0;
        }
        int best = 0;
        for (String other : others) {
            int length = 0;
            while (length < Math.min(isbn.length(), other.length()) && isbn.charAt(length) == other.charAt(length)) {
                length++;
            }
            best = Math.max(best, length);
        }
        return best;
    }

    /** お試し版と、著者と数えられる巻がそろわない本はnull。 */
    private static Work workOf(BookSearchResult book, Parsed parsed) {
        String author = BookMatchKeys.normalize(book.author());
        List<Volume> volumes = parsed.volumes();
        if (book.editionLabels().contains(EditionClassifier.TRIAL) || parsed.base().isEmpty() || author.isEmpty() || volumes.isEmpty()
                || !volumes.get(volumes.size() - 1).countable()) {
            return null;
        }
        return new Work(parsed.base(), author, book.comic(), Objects.toString(book.language(), ""),
                List.copyOf(volumes.subList(0, volumes.size() - 1)));
    }

    private static Volume lastVolume(BookSearchResult book) {
        List<Volume> volumes = parse(book.title(), book.volume()).volumes();
        return volumes.get(volumes.size() - 1);
    }

    private static boolean hasNumberGap(List<Volume> present) {
        List<Integer> ranks = present.stream()
                .filter(v -> NUMBER.equals(v.kind()) && v.rank() > 0)
                .map(Volume::rank)
                .distinct()
                .toList();
        if (ranks.isEmpty()) {
            return false;
        }
        int max = ranks.stream().mapToInt(Integer::intValue).max().getAsInt();
        return max == 1 || ranks.size() < max;
    }

    private static boolean hasWordGap(List<Volume> present) {
        Set<String> words = present.stream()
                .map(Volume::kind)
                .filter(WORD_RANKS::containsKey)
                .collect(Collectors.toSet());
        if (words.isEmpty()) {
            return false;
        }
        return !words.containsAll(isZengo(present) ? List.of("前", "後") : List.of("上", "下"));
    }

    private static boolean isZengo(List<Volume> volumes) {
        return volumes.stream().anyMatch(v -> "前".equals(v.kind()) || "後".equals(v.kind()));
    }

    private record Extracted(String rest, Volume volume) {
    }

    private static Extracted extract(String title) {
        for (Pattern pattern : TITLE_PATTERNS) {
            Matcher matcher = pattern.matcher(title);
            if (!matcher.find()) {
                continue;
            }
            Volume volume = parseToken(matcher.group(1));
            String rest = title.substring(0, matcher.start()).trim();
            if (volume != null && !rest.isEmpty()) {
                return new Extracted(rest, volume);
            }
        }
        return new Extracted(title, null);
    }

    private static Volume parseToken(String token) {
        if (token.matches("\\d{1,3}")) {
            return new Volume(NUMBER, Integer.parseInt(token));
        }
        if (token.matches("[IVX]+")) {
            return new Volume(NUMBER, romanToNumber(token));
        }
        if (token.matches("[上中下前後][巻編篇]?")) {
            String word = token.substring(0, 1);
            return new Volume(word, WORD_RANKS.get(word));
        }
        return null;
    }

    private static Volume parseField(String field) {
        String value = nfkc(field);
        if (value.isEmpty()) {
            return null;
        }
        String token = value
                .replaceAll("^[(\\[【〔]\\s*|\\s*[)\\]】〕]$", "")
                .replaceFirst("(?i)^(第|vol(ume)?\\.?|no\\.?|#)\\s*", "")
                .replaceFirst("\\s*[巻集部]$", "");
        Volume volume = parseToken(token);
        return volume != null ? volume : new Volume(key(value), Integer.MAX_VALUE);
    }

    private static int romanToNumber(String roman) {
        int sum = 0;
        for (int i = 0; i < roman.length(); i++) {
            int value = romanValue(roman.charAt(i));
            boolean subtract = i + 1 < roman.length() && value < romanValue(roman.charAt(i + 1));
            sum += subtract ? -value : value;
        }
        return sum;
    }

    private static int romanValue(char c) {
        return c == 'I' ? 1 : c == 'V' ? 5 : 10;
    }

    private static String nfkc(String text) {
        return text == null ? "" : Normalizer.normalize(text, Normalizer.Form.NFKC).trim();
    }

    private static String key(String text) {
        return KEY_STRIP.matcher(nfkc(text).toLowerCase()).replaceAll("");
    }
}
