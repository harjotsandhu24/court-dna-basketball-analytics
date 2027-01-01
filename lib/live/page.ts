import "server-only";
import { getLiveSeason } from "./snapshot";
import type { AssembledSeason } from "./assemble";
import { LiveDataError, type LiveUnavailableReason } from "./types";
import { rethrowFrameworkSignal } from "./sources/llimllib";

/**
 * Live pages regenerate at most every 6 hours (Jan 2027, Vercel Hobby budget; was 15 minutes). The source publishes every
 * 30 minutes overnight and rebuilds fully at 12:43 UTC; a daily job (app/api/cron/refresh) marks every current-season
 * page stale right after that rebuild, so the morning edition is current. Completed seasons' data never changes.
 */
export const LIVE_REVALIDATE_SECONDS = 21600;

export type LoadResult = { ok: true; season: AssembledSeason } | { ok: false; reason: LiveUnavailableReason; message: string };

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * Loads the season for a page. A failure (after the data layer has already fallen back to this instance's
 * last validated season, when it has one) renders the explicit unavailable state rather than an error page,
 * during `next build` too, so a source outage can never fail a deploy or show a blank error. That state is
 * regenerated like any page (at most six hours later, or at the next morning refresh). "disabled" and "offseason" are states, not failures.
 */
export async function loadLive(season?: number): Promise<LoadResult> {
  try {
    return { ok: true, season: await getLiveSeason(season) };
  } catch (e) {
    rethrowFrameworkSignal(e);
    const reason: LiveUnavailableReason = e instanceof LiveDataError ? e.reason : "source_unreachable";
    const message = e instanceof Error ? e.message : String(e);
    if (reason !== "disabled") (isBuildPhase() || reason === "offseason" ? console.warn : console.error)(`[live] ${reason}: ${message}`);
    return { ok: false, reason, message };
  }
}

export const UNAVAILABLE_COPY: Record<LiveUnavailableReason, { title: string; body: string }> = {
  disabled: { title: "Current-season data is off", body: "This deployment has current-season data turned off. The historical tools below work as usual." },
  offseason: { title: "No games this season yet", body: "The new season's schedule hasn't been published by the data source yet." },
  source_unreachable: { title: "Scores are temporarily unavailable", body: "COURT DNA couldn't reach its data source. The last good edition is kept when there is one; this page will try again shortly." },
  rate_limited: { title: "Scores are temporarily unavailable", body: "The data source asked us to slow down. This page will try again shortly." },
  schema_changed: { title: "Scores are paused for a data check", body: "The data source changed its format, so current-season pages are paused rather than shown incorrectly." },
  invalid_payload: { title: "Scores are paused for a data check", body: "The latest data from the source didn't pass validation, so it isn't shown." },
};
