import { NextResponse } from "next/server";
import { liveSeasonFor } from "@/lib/live/seasonProfile";
import { LiveDataError } from "@/lib/live/types";

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

/** No pages are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

const ID_RE = /^[a-z.'-]{1,9}\d{2}$/;

/**
 * A COURT DNA player's season in progress (box-score averages, located shots, the season's shooting context), for
 * Career Explorer and Shot Profiles. Read-only and typed; 404 when current-season data is off, the player isn't
 * verifiably linked, or he has no games this season.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params;
  if (!ID_RE.test(playerId)) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  try {
    const r = await liveSeasonFor(playerId);
    if (!r.ok) return NextResponse.json({ error: "unavailable", reason: r.reason }, { status: 404 });
    return NextResponse.json(r.payload);
  } catch (e) {
    const reason = e instanceof LiveDataError ? e.reason : "source_unreachable";
    // a thrown error keeps any previously cached good response; this response itself is not cached
    return NextResponse.json({ error: "unavailable", reason }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
