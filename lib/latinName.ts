/**
 * Cyrillic letters that look identical to Latin ones, mapped back to Latin inside names that are otherwise written in
 * Latin script (Dec 2026: the historical data spelled Egor Dëmin with a Cyrillic "ё" (U+0451), so his name drew that
 * letter from a fallback font, a search for "Demin" couldn't match -- accent-stripping leaves a Cyrillic "е" -- and
 * the identity check refused to link his current season to his history). Genuine accents are kept (ё -> ë, not e), and
 * a name written entirely in Cyrillic is left alone. Mirrored in analysis/utils.py (latin_homoglyphs) for the data
 * pipeline. Pure.
 */
const MAP: Record<string, string> = {
  "а": "a", "е": "e", "ё": "ë", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ї": "ï", "ј": "j", "ѕ": "s", "һ": "h",
  "А": "A", "В": "B", "Е": "E", "Ё": "Ë", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X", "І": "I", "Ї": "Ï", "Ј": "J", "Ѕ": "S",
};
const CYRILLIC = /[Ѐ-ӿ]/;
const LATIN = /[A-Za-zÀ-ɏ]/;

export function latinHomoglyphs(name: string): string {
  if (!CYRILLIC.test(name) || !LATIN.test(name)) return name;
  return [...name].map((c) => MAP[c] ?? c).join("");
}
