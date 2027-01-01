"use client";

import TeamLogo from "@/components/TeamLogo";
import { useState } from "react";
import Link from "@/components/AppLink";
import { useRouter } from "next/navigation";
import PlayerPhoto from "@/components/PlayerPhoto";
import PlayerAutocomplete, { type PlayerAutocompleteSelection } from "@/components/PlayerAutocomplete";
import StatusPanel from "@/components/StatusPanel";
import LimitationsNote from "@/components/LimitationsNote";
import { FeatureBars } from "@/components/live/StyleMatches";
import { findPlayerSeason } from "@/lib/dataLoader";
import { useLoad } from "@/lib/useLoad";
import { explainMatch } from "@/lib/explain";
import { similarityIndex } from "@/lib/similarity";
import { styleMatchBand } from "@/lib/styleMatchScale";
import { teamLabel } from "@/lib/format";
import { formatLeagueDate } from "@/lib/live/dates";
import type { PlayerSeasonRecord } from "@/lib/types";
import type { PlayerStyleSnapshot, StyleMatchState } from "@/lib/style/season";

interface Props {
  season: number;
  seasonText: string;
  nbaId: string;
  name: string;
  team?: string | null;
  teamId?: string | null;
  historicalId: string | null;
  snapshot: PlayerStyleSnapshot | null;
  closedState: StyleMatchState | null;
  hist: { id: string; season: number } | null;
  replay: boolean;
  evolutionHref: string;
}

export default function CompareHistory(p: Props) {
  const router = useRouter();
  const histKey = p.hist ? `${p.hist.id}_${p.hist.season}` : "none";
  const [state, retry] = useLoad<PlayerSeasonRecord | null>(`hist-${histKey}`, () => (p.hist ? findPlayerSeason(p.hist.id, p.hist.season) : Promise.resolve(null)));
  const [picking, setPicking] = useState(false);
  const qs = (b: string) => `/compare/history?a=${p.nbaId}&b=${b}${p.snapshot ? `&at=${p.snapshot.through}` : ""}${p.replay ? `&season=${p.season}` : ""}`;

  const pick = (sel: PlayerAutocompleteSelection) => {
    if (sel.season >= p.season) return; // only earlier seasons are historical matches
    setPicking(false);
    router.push(qs(`${sel.id}_${sel.season}`));
  };

  const header = (
    <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-4xl text-ink">This season vs history</h1>
        <p className="mt-1 text-sm text-stone">
          {p.replay ? `QA replay of ${p.seasonText}. ` : ""}How does this season stack up against a season from NBA history? <Link href="/compare" className="underline underline-offset-2 hover:text-ink">Two historical seasons</Link>
        </p>
      </div>
    </div>
  );

  if (!p.snapshot) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-12 md:px-8">
        {header}
        <p className="rounded-lg border border-line bg-arena-panel/60 p-4 text-ink-light" data-testid="compare-history-closed">
          {p.name} doesn&rsquo;t have a Style Match profile yet
          {p.closedState?.kind === "cohort" ? `: Style Match opens when ${p.closedState.minCohort} players have qualified (${p.closedState.qualifiedNow} so far).` : p.closedState?.kind === "player" ? ": it needs 20 games and 500 minutes." : "."}{" "}
          <Link href={p.evolutionHref} className="link-accent">Player Evolution</Link>
        </p>
      </div>
    );
  }

  const s = p.snapshot;
  const h = state.status === "ready" ? state.data : null;
  const notHistorical = p.hist && p.hist.season >= p.season;

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-10 md:px-8">
      {header}
      {!p.hist || notHistorical || state.status === "notfound" ? (
        <div className="max-w-xl">
          <p className="mb-3 text-sm text-stone">{notHistorical ? "Choose a season before this one." : state.status === "notfound" ? "That historical player-season isn't in COURT DNA." : "Choose a historical player-season."}</p>
          <PlayerAutocomplete onSelect={pick} seasonPool="all" placeholder="Search historical players…" label="Historical player" />
        </div>
      ) : state.status === "error" ? (
        <StatusPanel inline tone="error" title="Couldn't load that historical season." message="Try again." onRetry={retry} />
      ) : !h ? (
        <div className="h-64 animate-pulse rounded-lg bg-arena-panel" role="status" aria-label="Loading" />
      ) : (
        <Comparison p={p} s={s} h={h} onChange={() => setPicking(true)} picking={picking} pick={pick} />
      )}
    </div>
  );
}

function Comparison({ p, s, h, onChange, picking, pick }: { p: Props; s: PlayerStyleSnapshot; h: PlayerSeasonRecord; onChange: () => void; picking: boolean; pick: (sel: PlayerAutocompleteSelection) => void }) {
  const sim = similarityIndex(s.vector, h.vector);
  const { similarities, differences } = explainMatch(p.name, s.vector, h.player, h.vector);
  const asOf = formatLeagueDate(s.through, { weekday: false });
  return (
    <>
      {/* Both identities stay side by side at every width, with the score between them. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 sm:gap-6" data-testid="compare-history">
        <div className="min-w-0">
          <span className="hidden sm:block"><PlayerPhoto playerId={p.historicalId ?? `nba-${p.nbaId}`} name={p.name} posGroup={h.pos_group} team={p.team ?? null} teamId={p.teamId ?? null} season={p.team ? "current" : null} size={112} rounded="lg" current /></span>
          <h2 className="font-display text-xl leading-none text-court-orange-bright sm:mt-2 sm:text-3xl sm:text-ink">{p.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-stone sm:text-sm">{p.team ? <TeamLogo abbrev={p.team} teamId={p.teamId ?? null} size={14} /> : null}{p.seasonText}{p.team ? ` · ${p.team}` : ""} · <span className="text-ink-light">So far this season</span></p>
          <p className="mt-1 text-xs text-stone tabular">Through {asOf}: {s.g} G, {s.mp.toLocaleString()} MP</p>
          <p className="mt-1 text-xs text-stone-light">vs {s.qualified} qualified players · <Link href={p.evolutionHref} className="underline underline-offset-2">Player Evolution</Link></p>
        </div>
        <div className="flex flex-col items-center">
          <div className="rounded-full border border-court-orange/40 bg-court-orange/10 px-3 py-2 text-center sm:px-4">
            <div className="font-display text-3xl text-court-orange-bright tabular">{Math.round(sim)}</div>
            <div className="text-[10px] tracking-wide text-stone-light">Style Match</div>
          </div>
          <span className="mt-1.5 max-w-[7rem] text-center text-[11px] font-semibold leading-tight text-ink-light" data-style-match-band>{styleMatchBand(sim).label}</span>
        </div>
        <div className="flex min-w-0 flex-col items-end text-right">
          <span className="hidden sm:block"><PlayerPhoto playerId={h.player_id} name={h.player} posGroup={h.pos_group} team={h.team} season={h.season} size={112} rounded="lg" /></span>
          <h2 className="font-display text-xl leading-none text-[var(--series-b)] sm:mt-2 sm:text-3xl sm:text-ink">{h.player}</h2>
          <p className="mt-1 flex items-center gap-1 text-xs text-stone sm:text-sm"><TeamLogo abbrev={h.team} season={h.season} size={14} />{h.season_label} · {teamLabel(h.team)}</p>
          <p className="mt-1 text-xs text-stone tabular">{h.g ?? "—"} G, {h.mp == null ? "—" : Math.round(h.mp).toLocaleString()} MP{h.small_sample ? " · small sample" : ""}</p>
          <p className="mt-1 text-xs"><Link href={`/player/${h.player_id}/${h.season}`} className="underline underline-offset-2 text-stone-light hover:text-ink">Historical profile</Link></p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        {picking ? (
          <div className="w-full max-w-xl"><PlayerAutocomplete onSelect={pick} seasonPool="all" placeholder="Search historical players…" label="Historical player" autoFocus /></div>
        ) : (
          <button type="button" className="btn btn-secondary min-h-11 px-4 py-2 text-sm" onClick={onChange}>Change historical season</button>
        )}
      </div>

      <div className="mt-10 border-t border-line pt-8">
        <h3 className="mb-1 text-xl font-semibold text-ink">The 12 stats behind the score</h3>
        <p className="mb-5 max-w-prose text-sm text-stone">Each player is measured against his own season, so different eras compare fairly.</p>
        <FeatureBars a={s.vector} b={h.vector} aLabel={`${p.name} ${p.seasonText}`} bLabel={`${h.player} ${h.season_label}`} />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 border-t border-line pt-8 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-lg font-semibold text-ink">Where they match</h3>
          <ul className="divide-y divide-line border-y border-line text-sm text-ink-light">
            {similarities.map((x) => <li key={x} className="py-2.5"><span aria-hidden="true" className="mr-2 text-stone">✓</span>{x}</li>)}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-lg font-semibold text-ink">Where they separate</h3>
          <ul className="divide-y divide-line border-y border-line text-sm text-ink-light">
            {differences.map((x) => <li key={x} className="py-2.5"><span aria-hidden="true" className="mr-2 text-stone">↔</span>{x}</li>)}
          </ul>
        </div>
      </div>
      <p className="mt-6 max-w-prose text-xs text-stone-light">
        {p.name}&rsquo;s profile is provisional: it covers games through {asOf} and is measured against the {s.qualified} players qualified by then, so it will change. A high score means similar statistical tendencies, not an identical player.
      </p>
      <LimitationsNote className="mt-4" />
    </>
  );
}
