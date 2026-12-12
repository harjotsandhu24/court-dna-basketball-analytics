/**
 * Display-name fitting, shared by every big name in the display face (owner, Dec 8 2026: long names such as
 * "Kristaps Porziņģis" or "Nickeil Alexander-Walker" broke mid-word, "KRISTAP / S", in narrow hero columns).
 *
 * A name keeps its designed size unless its longest unbreakable piece would not fit the line; then it is drawn just
 * small enough to fit (CSS: min(1em, 100cqi / width)). Names break only between words or after a hyphen, never inside a
 * word. Widths come from Anton's own advance widths (em, uppercase; accented capitals are as wide as their base letter),
 * plus slack for the synthetic italic's lean. Pure, so the server sends the right size in the HTML (no layout shift).
 */
const ANTON_EM: Record<string, number> = {
  A: 0.485, B: 0.479, C: 0.474, D: 0.493, E: 0.412, F: 0.399, G: 0.485, H: 0.499, I: 0.227, J: 0.466, K: 0.472, L: 0.397, M: 0.746,
  N: 0.498, O: 0.486, P: 0.472, Q: 0.494, R: 0.477, S: 0.461, T: 0.396, U: 0.474, V: 0.469, W: 0.712, X: 0.484, Y: 0.446, Z: 0.41,
  "0": 0.494, "1": 0.331, "2": 0.494, "3": 0.494, "4": 0.494, "5": 0.494, "6": 0.494, "7": 0.494, "8": 0.494, "9": 0.494,
  "-": 0.311, "'": 0.214, "’": 0.232, ".": 0.229,
};
const ITALIC_SLACK = 0.2; // the synthetic oblique leans the last letter ~0.2em past its advance

export function charEm(ch: string): number {
  const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()[0] ?? ch;
  return ANTON_EM[base] ?? 0.5;
}

/** Width in em of the widest piece a line can't break inside: words split at spaces, and after hyphens. */
export function longestPieceEm(text: string): number {
  const pieces = text.split(/\s+/).flatMap((w) => w.split(/(?<=-)/));
  return Math.max(0, ...pieces.map((p) => [...p].reduce((s, c) => s + charEm(c), 0)));
}

/** The CSS variable the .name-fit class reads. */
export function nameFitVars(text: string): Record<string, string> {
  return { ["--name-em" as string]: (longestPieceEm(text) + ITALIC_SLACK).toFixed(3) };
}
