import { NextResponse } from "next/server";
import { gameShootingFor } from "@/lib/live/gameShootingServer";
import { parseGameId } from "@/lib/live/ids";
import { LiveDataError } from "@/lib/live/types";

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

export async function generateStaticParams() {
  return [];
}

/**
 * Game Shooting DNA for one player in one game: his located shots tonight against his own season (before this game, and
 * the whole season with this game left out). Never a historical player. 404 when current-season data is off, shots are
 * unavailable or he didn't play in the game.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ gameId: string; playerId: string }> }) {
  const { gameId, playerId } = await params;
  const g = parseGameId(gameId);
  if (!g || !/^\d{1,10}$/.test(playerId)) return NextResponse.json({ error: "invalid request" }, { status: 400 });
  try {
    const r = await gameShootingFor(g.id, playerId, g.season);
    if (!r.ok) return NextResponse.json({ error: "unavailable", reason: r.reason }, { status: 404 });
    return NextResponse.json(r.payload);
  } catch (e) {
    const reason = e instanceof LiveDataError ? e.reason : "source_unreachable";
    return NextResponse.json({ error: "unavailable", reason }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
