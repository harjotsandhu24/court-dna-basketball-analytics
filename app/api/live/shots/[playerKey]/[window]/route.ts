import { NextResponse } from "next/server";
import { playerLines } from "@/lib/live/derive";
import { playerShotProfile } from "@/lib/live/events";
import { parsePlayerKey } from "@/lib/live/ids";
import { packShots } from "@/lib/live/pbp";
import { getLiveSeason, liveConfig } from "@/lib/live/snapshot";
import { LiveDataError } from "@/lib/live/types";

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

/** No pages are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ playerKey: string; window: string }>;

/**
 * Plotted current-season shots for one player and window: last 5 / 10 / 20 regular-season appearances, the
 * season, or one game ("g0022600123"). A window can end at a given game ("10-0022600123": the 10 through it). Read-only, typed response shape, no raw source rows.
 */
export async function GET(_req: Request, { params }: { params: Params }) {
  const { playerKey, window } = await params;
  const id = parsePlayerKey(playerKey);
  // "10" = last 10 appearances; "10-0022600313" = the 10 ending at that game (Player Evolution's selected game).
  const m = /^(5|10|20|season)(?:-(00[1-6]\d{7}))?$/.exec(window);
  const n = m ? (m[1] === "season" ? null : Number(m[1])) : undefined;
  const endId = m?.[2] ?? null;
  const gameId = /^g00[1-6]\d{7}$/.test(window) ? window.slice(1) : null;
  if (!id || (n === undefined && !gameId)) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  if (liveConfig().provider === "off" || !liveConfig().shots) return NextResponse.json({ error: "shots disabled", reason: "disabled" }, { status: 404 });
  try {
    const s = await getLiveSeason();
    if (!s.capabilities.shots) return NextResponse.json({ error: "shots unavailable", reason: "unsupported" }, { status: 404 });
    const all = playerLines(s, id);
    const end = endId ? all.findIndex((l) => l.gameId === endId) : all.length - 1;
    if (endId && end < 0) return NextResponse.json({ error: "no games", reason: "no_games" }, { status: 404 });
    const upto = all.slice(0, end + 1);
    const lines = gameId ? all.filter((l) => l.gameId === gameId) : n == null ? upto : upto.slice(-n);
    if (!lines.length) return NextResponse.json({ error: "no games", reason: "no_games" }, { status: 404 });
    const p = await playerShotProfile(s.season, id, lines);
    const packed = packShots(p.shots);
    return NextResponse.json({
      packed,
      attempts: packed.length / 5,
      makes: p.shots.filter((x) => x.made).length,
      boxAttempts: p.boxAttempts,
      boxMakes: p.boxMakes,
      unlocated: p.unlocated,
      games: lines.length,
      zones: p.zones,
    });
  } catch (e) {
    const reason = e instanceof LiveDataError ? e.reason : "source_unreachable";
    // a thrown error keeps any previously cached good response; this response itself is not cached
    return NextResponse.json({ error: "unavailable", reason }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
