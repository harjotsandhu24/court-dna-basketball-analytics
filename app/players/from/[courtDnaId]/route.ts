import { NextResponse } from "next/server";
import { nbaIdFor } from "@/lib/live/identity";
import { isValidPlayerId } from "@/lib/routes";
import { liveEnabled } from "@/lib/live/snapshot";

/**
 * From a historical COURT DNA id to that player's current-season page, using the same reviewed id map as
 * the reverse link (the current page itself 404s if the player has no games this season).
 */
export async function GET(req: Request, { params }: { params: Promise<{ courtDnaId: string }> }) {
  const { courtDnaId } = await params;
  const nba = liveEnabled() && isValidPlayerId(courtDnaId) ? nbaIdFor(courtDnaId) : null;
  if (!nba) return NextResponse.json({ error: "No current-season link for this player" }, { status: 404 });
  return NextResponse.redirect(new URL(`/players/${nba}/current`, req.url), 307);
}
