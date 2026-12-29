import { NextResponse } from "next/server";
import { nbaIdFor } from "@/lib/live/identity";
import { isValidPlayerId } from "@/lib/routes";
import { liveEnabled } from "@/lib/live/snapshot";
import { loadLive } from "@/lib/live/page";
import { playerLines } from "@/lib/live/derive";

/**
 * From a historical COURT DNA id to that player's current-season page, using the same reviewed id map as
 * the reverse link. A player with no current-season games (or no reviewed link) is sent to his Career Explorer with a
 * note saying so, rather than to a missing page (Phase 2 navigation review).
 */
export async function GET(req: Request, { params }: { params: Promise<{ courtDnaId: string }> }) {
  const { courtDnaId } = await params;
  if (!liveEnabled() || !isValidPlayerId(courtDnaId)) return NextResponse.json({ error: "No current-season link for this player" }, { status: 404 });
  const nba = nbaIdFor(courtDnaId);
  const live = nba ? await loadLive().catch(() => null) : null;
  // When the live data can't be read, still try his page: it explains that live data is unavailable.
  const hasGames = nba && (!live || !live.ok || playerLines(live.season, nba).length > 0 || live.season.players.has(nba));
  if (nba && hasGames) return NextResponse.redirect(new URL(`/players/${nba}/current`, req.url), 307);
  return NextResponse.redirect(new URL(`/career/${courtDnaId}?nocurrent=1`, req.url), 307);
}
