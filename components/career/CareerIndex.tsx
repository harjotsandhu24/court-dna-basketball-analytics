"use client";

import Link from "@/components/AppLink";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import PlayerPhoto from "@/components/PlayerPhoto";
import PlayerAutocomplete from "@/components/PlayerAutocomplete";
import { loadPlayersIndex } from "@/lib/dataLoader";
import { SEASON_MAX, seasonLabel } from "@/lib/config";
import type { PlayersIndex } from "@/lib/types";

/** Long careers that cover the whole data window's eras. Shown only if they are in the players index. */
const STARTERS = ["jamesle01", "curryst01", "duncati01", "nowitdi01", "bryanko01", "garneke01", "nashst01", "piercpa01", "paulch01", "duranke01"];

export default function CareerIndex() {
  const router = useRouter();
  const [index, setIndex] = useState<PlayersIndex | null>(null);
  useEffect(() => {
    let off = false;
    loadPlayersIndex().then((i) => !off && setIndex(i)).catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  const starters = index ? STARTERS.filter((id) => index[id]) : [];

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-8 md:px-8 md:py-10">
      <PageHeader title="Career Explorer" sub="Follow how a player’s game changed, one season at a time." />
      <div className="max-w-xl">
        <PlayerAutocomplete
          placeholder="Find a player…"
          label="Find a player's career"
          seasonPool="qualified"
          preferredSeason={SEASON_MAX}
          onSelect={(p) => router.push(`/career/${p.id}`)}
          className="w-full"
        />
      </div>

      <h2 className="mt-10 text-sm font-semibold uppercase tracking-[0.08em] text-stone-light">Start with a long career</h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {starters.map((id) => {
          const p = index![id];
          const first = p.seasons[0];
          const last = p.seasons[p.seasons.length - 1];
          return (
            <li key={id}>
              <Link href={`/career/${id}`} className="ix-card group block h-full rounded-2xl bg-arena-panel/70 p-3">
                {/* A whole career, no single season: no team mark (a career's last team would mislabel most of it). */}
                <PlayerPhoto playerId={id} name={p.name} team={p.latest_team} size={260} shape="wide" rounded="lg" decorative fluid />
                <p className="ix-title mt-3 truncate font-display text-xl leading-tight text-ink">{p.name}</p>
                <p className="text-xs text-stone tabular">
                  {seasonLabel(first)} – {seasonLabel(last)} · {p.seasons.length} seasons
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
