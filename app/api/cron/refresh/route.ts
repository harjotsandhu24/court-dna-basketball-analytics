import { revalidateTag, unstable_cache } from "next/cache";
import { cronAuthorized, publicationStamp, REFRESH_TAGS } from "@/lib/cronRefresh";
import { readMetadata } from "@/lib/live/sources/llimllib";

/**
 * Refreshes current-season pages when the source publishes (Jan 2027, Vercel Hobby budget). Live pages are not rebuilt
 * on a timer; they carry a refresh tag (lib/live/refreshTag.ts) that this route marks stale. Each page is then rebuilt
 * once, on its next visit. Completed seasons carry a different tag and are never touched.
 *
 * - `?check=1` (a free GitHub Actions schedule, every 15 minutes): reads the source's metadata and refreshes only if it
 *   shows a publication not seen before. Harmless to call by anyone, so it needs no secret: without new data it does
 *   nothing. "Seen" is kept in Next's data cache under the publication's own key, so no database is needed.
 *   Its answer is cached at the CDN for 4 minutes and any other query string is refused, so repeated or varied calls by
 *   scrapers cost no function time (the firewall also rate-limits this path per IP).
 * - No parameter (Vercel cron, once a day at 13:15 UTC after the source's full morning rebuild): refreshes
 *   unconditionally, as a backstop. Requires `Authorization: Bearer $CRON_SECRET` when that variable is set; otherwise
 *   only Vercel's cron user agent is accepted.
 */
export const dynamic = "force-dynamic";

function refresh(reason: string): Response {
  for (const tag of REFRESH_TAGS) revalidateTag(tag, "max");
  return Response.json({ ok: true, refreshed: true, reason, tags: REFRESH_TAGS, at: new Date().toISOString() });
}

/** True the first time a publication is seen (the cached function runs only on a miss). */
async function isNewPublication(stamp: string): Promise<boolean> {
  let firstSeen = false;
  await unstable_cache(
    async () => {
      firstSeen = true;
      return true;
    },
    ["source-publication", stamp],
    { revalidate: false },
  )();
  return firstSeen;
}

/** The check's answer may be served from the CDN for 4 minutes; the 15-minute schedule never needs it fresher. */
const CHECK_CACHE = { "cache-control": "public, max-age=0, s-maxage=240" };

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.search && url.search !== "?check=1") return new Response("Bad request", { status: 400, headers: CHECK_CACHE });
  if (url.search === "?check=1") {
    let stamp: string;
    try {
      stamp = publicationStamp(await readMetadata(undefined, true));
    } catch {
      return Response.json({ ok: false, refreshed: false, reason: "source_unreachable" }, { status: 503, headers: { "cache-control": "no-store" } });
    }
    const res = (await isNewPublication(stamp)) ? refresh("new publication") : Response.json({ ok: true, refreshed: false, reason: "no new data" });
    res.headers.set("cache-control", CHECK_CACHE["cache-control"]);
    return res;
  }
  if (!cronAuthorized(req.headers)) return new Response("Forbidden", { status: 403 });
  return refresh("daily");
}
