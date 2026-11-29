/**
 * Team identity colors (primary, secondary) by the abbreviations COURT DNA's data uses, historical ones included.
 * Used only as small accents (a stripe, a monogram field), never as logos. Unknown or multi-team rows ("2TM",
 * "TOT") get the neutral slate pair.
 */
const C: Record<string, [string, string]> = {
  ATL: ["#C8102E", "#FDB927"], BOS: ["#007A33", "#BA9653"], BKN: ["#000000", "#FFFFFF"], BRK: ["#000000", "#FFFFFF"], NJN: ["#002A60", "#CD1041"],
  CHA: ["#1D1160", "#00788C"], CHO: ["#1D1160", "#00788C"], CHH: ["#00778B", "#280071"], CHI: ["#CE1141", "#000000"], CLE: ["#860038", "#FDBB30"],
  DAL: ["#00538C", "#B8C4CA"], DEN: ["#0E2240", "#FEC524"], DET: ["#C8102E", "#1D42BA"], GSW: ["#1D428A", "#FFC72C"], HOU: ["#CE1141", "#C4CED4"],
  IND: ["#002D62", "#FDBB30"], LAC: ["#C8102E", "#1D428A"], LAL: ["#552583", "#FDB927"], MEM: ["#5D76A9", "#12173F"], VAN: ["#00B2A9", "#E43C40"],
  MIA: ["#98002E", "#F9A01B"], MIL: ["#00471B", "#EEE1C6"], MIN: ["#0C2340", "#78BE20"], NOP: ["#0C2340", "#C8102E"], NOH: ["#00778B", "#280071"],
  NOK: ["#00778B", "#280071"], NYK: ["#006BB6", "#F58426"], OKC: ["#007AC1", "#EF3B24"], SEA: ["#00653A", "#FFC200"], ORL: ["#0077C0", "#C4CED4"],
  PHI: ["#006BB6", "#ED174C"], PHX: ["#1D1160", "#E56020"], PHO: ["#1D1160", "#E56020"], POR: ["#E03A3E", "#000000"], SAC: ["#5A2D81", "#63727A"],
  SAS: ["#C4CED4", "#000000"], TOR: ["#CE1141", "#000000"], UTA: ["#002B5C", "#F9A01B"], WAS: ["#002B5C", "#E31837"], WSB: ["#002B5C", "#E31837"],
};
const NEUTRAL: [string, string] = ["#2a3140", "#8b93a3"];

export function teamColors(abbrev: string | null | undefined): [string, string] {
  return (abbrev && C[abbrev.toUpperCase()]) || NEUTRAL;
}
