import { useEffect, useState } from "react";
import { useBookVolumes } from "./useBookVolumes";
import {
  fillBookFromResults,
  needsFill,
  titleWithoutVolume,
} from "../components/book/bookGrouping";

/**
 * 著者名か表紙が欠けた本を書名で検索し直し、表示用に補った本を返します。
 * refを付けた要素が画面に見えるまでは検索しません。
 */
export const useFilledBook = (book) => {
  const [node, ref] = useState(null);
  const [seen, setSeen] = useState(false);
  const incomplete = needsFill(book);

  useEffect(() => {
    setSeen(false);
    if (!node || !incomplete) return;
    if (!window.IntersectionObserver) {
      setSeen(true);
      return;
    }
    const observer = new window.IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setSeen(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, incomplete, book?.title]);

  const { data: results } = useBookVolumes(
    incomplete && seen ? titleWithoutVolume(book.title) : null
  );

  return {
    book: incomplete && results ? fillBookFromResults(book, results) : book,
    ref,
  };
};
