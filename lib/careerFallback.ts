import { SEASON_MAX, seasonLabel } from "./config";
import type { LiveMissReason } from "./liveSeason";

/**
 * Why a current-season Career link shows a completed season instead (owner, Dec 29). Three cases, never guessed:
 *  - "unavailable": current-season data is off here, or could not be loaded. Says nothing about the player.
 *  - "no_games": current-season data works and confirms no games for him this season; he played recently.
 *  - "former": the same confirmation, and his last COURT DNA season is two or more seasons before the archive's last.
 *    Neither signal alone decides it (a disabled provider or an old last season is not enough), and even together they
 *    don't prove retirement, so the wording states only the facts: no 2026-27 games, and his most recent season.
 * `reason` is undefined while the season is still loading or when it loaded: no notice then.
 */
export type CareerFallback = "unavailable" | "no_games" | "former";

export function careerFallback(o: { asked: boolean; liveOn: boolean; reason: LiveMissReason | undefined; lastSeason: number }): CareerFallback | null {
  if (!o.asked) return null;
  if (!o.liveOn || o.reason === "disabled" || o.reason === "error") return "unavailable";
  if (o.reason === "no_games" || o.reason === "not_linked") return o.lastSeason <= SEASON_MAX - 2 ? "former" : "no_games";
  return null;
}

export function careerFallbackText(kind: CareerFallback, player: string, shownLabel: string): string {
  const live = seasonLabel(SEASON_MAX + 1);
  if (kind === "unavailable") return `${live} so far isn\u2019t available here, so this shows ${shownLabel}, his most recent season in COURT DNA.`;
  if (kind === "no_games") return `${player} has no recorded ${live} games yet, so this shows ${shownLabel}, his latest completed season.`;
  return `${player} has no recorded ${live} games. His most recent NBA season in COURT DNA is ${shownLabel}.`;
}
