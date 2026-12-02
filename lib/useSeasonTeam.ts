"use client";

import { useEffect, useState } from "react";
import { findPlayerSeason } from "@/lib/dataLoader";

/** A historical player-season's team, looked up from its own season file (the similarity pool doesn't carry teams). */
export function useSeasonTeam(playerId: string, season: number): string | null {
  const [t, setT] = useState<{ key: string; team: string | null } | null>(null);
  const key = `${playerId}_${season}`;
  useEffect(() => {
    let off = false;
    findPlayerSeason(playerId, season)
      .then((r) => !off && setT({ key, team: r?.team ?? null }))
      .catch(() => !off && setT({ key, team: null }));
    return () => {
      off = true;
    };
  }, [playerId, season, key]);
  return t && t.key === key ? t.team : null;
}
