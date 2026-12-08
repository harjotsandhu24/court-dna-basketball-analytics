"use client";

import TeamLogo from "@/components/TeamLogo";
import { useSeasonTeam } from "@/lib/useSeasonTeam";

/** The team badge for a match-pool entry (no team on the entry): that season's team, era-correct, beside its season line. */
export default function SeasonTeamBadge({ playerId, season, size = 14, className = "" }: { playerId: string; season: number; size?: number; className?: string }) {
  const team = useSeasonTeam(playerId, season);
  if (!team) return null;
  return <TeamLogo abbrev={team} season={season} size={size} className={className} />;
}
