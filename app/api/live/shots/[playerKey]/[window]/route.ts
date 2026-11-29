import { NextResponse } from "next/server";
import { playerLines } from "@/lib/live/derive";
import { playerShotProfile } from "@/lib/live/events";
import { parsePlayerKey } from "@/lib/live/ids";
import { packShots } from "@/lib/live/pbp";
import { getLiveSeason, liveConfig } from "@/lib/live/snapshot";
import { LiveDataError } from "@/lib/live/types";

export const revalidate = 900;

/** No pages are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ playerKey: string; window: string }>;

/**
 * Plotted current-season shots for one player and window: last 5 / 10 / 20 regular-season appearances, the
 * season, or one game ("g0022600123"). Read-only, typed response shape, no raw source rows.
 */
export async function GET(_req: Request, { params }: { params: Params }) {
  const { playerKey, window } = await params;
  const id = parsePlayerKey(playerKey);
  const n = window === "season" ? null : window === "5" || window === "10" || window === "20" ? Number(window) : undefined;
  const gameId = /^g00[1-6]\d{7}$/.test(window) ? window.slice(1) : null;
  if (!id || (n === undefined && !gameId)) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  if (liveConfig().provider === "off" || !liveConfig().shots) return NextResponse.json({ error: "shots disabled", reason: "disabled" }, { status: 404 });
  try {
    const s = await getLiveSeason();
    if (!s.capabilities.shots) return NextResponse.json({ error: "shots unavailable", reason: "unsupported" }, { status: 404 });
    const all = playerLines(s, id);
    const lines = gameId ? all.filter((l) => l.gameId === gameId) : n == null ? all : all.slice(-n);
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
