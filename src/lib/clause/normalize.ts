export type Normalized = {
  text: string;
  // map[i] is the offset in the raw input that produced text[i]
  map: number[];
};

const INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/u;
const MARK = /\p{M}/u;
const LETTER = /\p{L}/u;
const NEWLINE = /[\n\r\u2028\u2029]/u;

const FOLD: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201a": "'",
  "\u201b": "'",
  "\u2032": "'",
  "\u02bc": "'",
  "\u00b4": "'",
  "\u0060": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u201e": '"',
  "\u201f": '"',
  "\u2033": '"',
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2212": "-",
};

type Entry = { c: string; raw: number };

// NFKC, case and quote folding, per cluster (a base character plus its
// combining marks) so every output character keeps its raw offset.
function fold(raw: string): Entry[] {
  const out: Entry[] = [];
  let cluster = "";
  let start = 0;
  const flush = () => {
    for (const c of cluster.normalize("NFKC").toLowerCase()) {
      out.push({ c: FOLD[c] ?? c, raw: start });
    }
    cluster = "";
  };
  for (let i = 0; i < raw.length; ) {
    const original = String.fromCodePoint(raw.codePointAt(i)!);
    // Folded before NFKC, which would turn U+00B4 into a space plus an accent.
    const c = FOLD[original] ?? original;
    const at = i;
    i += original.length;
    if (INVISIBLE.test(c)) continue;
    if (cluster && !MARK.test(c)) flush();
    if (!cluster) start = at;
    cluster += c;
  }
  flush();
  return out;
}

export function normalizeWithMap(raw: string): Normalized {
  const entries = fold(raw);
  const out: Entry[] = [];
  for (let i = 0; i < entries.length; ) {
    if (!/\s/u.test(entries[i].c)) {
      out.push(entries[i++]);
      continue;
    }
    let end = i;
    while (end < entries.length && /\s/u.test(entries[end].c)) end++;
    const hyphen = out[out.length - 1];
    const before = out[out.length - 2];
    const after = entries[end];
    const brokenWord =
      hyphen?.c === "-" &&
      before !== undefined &&
      LETTER.test(before.c) &&
      after !== undefined &&
      LETTER.test(after.c) &&
      entries.slice(i, end).some((e) => NEWLINE.test(e.c));
    if (brokenWord) out.pop();
    else if (out.length > 0) out.push({ c: " ", raw: entries[i].raw });
    i = end;
  }
  if (out[out.length - 1]?.c === " ") out.pop();

  const map: number[] = [];
  for (const { c, raw: at } of out) for (let k = 0; k < c.length; k++) map.push(at);
  return { text: out.map((e) => e.c).join(""), map };
}

export const normalize = (raw: string): string => normalizeWithMap(raw).text;

// Fallback for compounds the extractor or a line break split differently from the quote:
// "non-returnable" and "nonreturnable" both become "nonreturnable". Only a hyphen with a
// letter on each side goes, so "10-15" never collapses into "1015".
export function dropWordHyphens({ text, map }: Normalized): Normalized {
  const keep: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const wordHyphen =
      text[i] === "-" && i > 0 && i < text.length - 1 && LETTER.test(text[i - 1]) && LETTER.test(text[i + 1]);
    if (!wordHyphen) keep.push(i);
  }
  return { text: keep.map((i) => text[i]).join(""), map: keep.map((i) => map[i]) };
}
