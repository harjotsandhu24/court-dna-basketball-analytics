import { latinHomoglyphs } from "../latinName";
/** Name normalization shared by identity links and validation tooling. */
/** Lowercase, accents removed, punctuation and generational suffixes dropped: "Luka Dončić" = "luka doncic". */
export function normalizeName(name: string): string {
  return latinHomoglyphs(name)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.'’`-]/g, " ")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
