package com.rmr.backend.service.booksearch;

import java.text.Normalizer;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;

/** 書名の号数表記から、雑誌かどうかを判定する。 */
final class MagazineClassifier {

    private static final String MONTH = "(?:1[0-2]|0?[1-9])";
    /** "2024年5月号" や "5・6月合併号" のような号の表記。 */
    private static final Pattern ISSUE = Pattern.compile(
            "(?<!\\d)" + MONTH + "(?:\\s*[・/\\-]\\s*" + MONTH + ")?\\s*月(?:\\s*\\d{1,2}日)?"
                    + "(?:\\s|合併|特大|特別|臨時|増刊|・)*号(?![室車機棟線泊])");

    private MagazineClassifier() {
    }

    /** 書名か副題に号の表記があればtrue。nullの要素は無視する。 */
    static boolean fromTitles(List<String> titles) {
        return titles.stream()
                .filter(Objects::nonNull)
                .map(title -> Normalizer.normalize(title, Normalizer.Form.NFKC))
                .anyMatch(title -> ISSUE.matcher(title).find());
    }
}
