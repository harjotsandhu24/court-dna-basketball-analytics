import { revalidateTag } from "next/cache";
import { cronAuthorized, REFRESH_TAGS } from "@/lib/cronRefresh";

/**
 * Daily morning refresh (Jan 2027, Vercel Hobby budget). Live pages now regenerate at most every six hours instead of
 * every 15 minutes, so this job (vercel.json, 13:15 UTC, just after the source's 12:43 UTC full rebuild) marks every
 * current-season page and computation stale. Each page is then regenerated once, on its next visit, with the night's
 * final data. Completed seasons are not touched. Vercel calls it with `Authorization: Bearer $CRON_SECRET` when that
 * variable is set; without it only Vercel's cron user agent is accepted. Marking data stale twice is harmless.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAuthorized(req.headers)) return new Response("Forbidden", { status: 403 });
  for (const tag of REFRESH_TAGS) revalidateTag(tag, "max");
  return Response.json({ ok: true, tags: REFRESH_TAGS, at: new Date().toISOString() });
}
