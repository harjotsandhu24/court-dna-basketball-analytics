import "server-only";
import { unstable_cache } from "next/cache";
import { ARCHIVE_TAG, CURRENT_TAG, isArchiveSeason, rethrowFrameworkSignal } from "./sources/llimllib";

/**
 * Attaches the refresh tag to the page or route being generated (Jan 2027, Vercel Hobby budget). Live pages are
 * regenerated only when their tag is marked stale (app/api/cron/refresh), so every page must carry its tag even when
 * its data came from this instance's in-memory copy, which makes no tagged request of its own.
 *
 * - Current season, or any failed load: the current tag, so the page is rebuilt when the source next publishes
 *   (a failure or "unavailable" state therefore never stays cached).
 * - Completed season, loaded successfully: the archive tag, which is never marked stale.
 */
export async function tagForRefresh(season?: number, failed = false): Promise<void> {
  const tag = !failed && season != null && isArchiveSeason(season) ? ARCHIVE_TAG : CURRENT_TAG;
  try {
    await unstable_cache(async () => tag, ["refresh-tag", tag], { revalidate: false, tags: [tag] })();
  } catch (e) {
    rethrowFrameworkSignal(e);
  }
}
