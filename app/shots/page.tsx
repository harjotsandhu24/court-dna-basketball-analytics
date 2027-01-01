"use client";

import Link from "@/components/AppLink";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { compareBackLabel, parseCompareContext } from "@/lib/playerViews";
import PageHeader from "@/components/PageHeader";
import PlayerAutocomplete from "@/components/PlayerAutocomplete";
import PlayerViews from "@/components/nav/PlayerViews";
import SearchContext from "@/components/nav/SearchContext";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import ShotDna from "@/components/ShotDna";
import SeasonShootingDnaPanel, { DNA_HASHES, ShotPatternsReveal, usePatternFile } from "@/components/shooting/SeasonShootingDna";
import { zoneCounts7, type EvolutionSeason } from "@/lib/shotPatterns";
import { decodeShots } from "@/lib/shotLocations";
import { findPlayerSeason, loadPlayersIndex } from "@/lib/dataLoader";
import { seasonLabel } from "@/lib/config";
import { playerSeasonOptions, resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { teamLabel } from "@/lib/format";
import { SHOT_FEATURE } from "@/lib/showcase";
import type { PlayerSeasonRecord, PlayersIndex } from "@/lib/types";
import FitName from "@/components/FitName";
import { SEASON_MAX, SEASON_MIN, SEASON_RANGE } from "@/lib/config";
import { LIVE_SEASON, liveRecord, liveSeasonsOn, loadLiveSeason, throughLabel, type LiveSeasonPayload } from "@/lib/liveSeason";

const ID_RE = /^[a-z.'-]{1,9}\d{2}$/;
const isDna = (h: string) => DNA_HASHES.includes(h);
/** What follows ?player=&season= when either changes: the Compare context, a chosen comparison (?vs=) and the view. */
function tailFor(keep: string): string {
  if (typeof window === "undefined") return keep;
  const vs = new URLSearchParams(window.location.search).get("vs");
  return `${keep}${vs ? `&vs=${encodeURIComponent(vs)}` : ""}${window.location.hash}`;
}

/**
 * Shot Profiles: choose a player, choose a season, explore the shots. The court is the site's Shooting Profile
 * (same zones, deep-three line, season-correct three-point line, tooltips, Escape to clear) with every recorded
 * shot drawn from the start. Only the chosen player-season's file is fetched. With no player in the link the page
 * opens on a labelled example; a shared link (?player=&season=) opens that exact season.
 */
function ShotsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const qp = params.get("player");
  const qs = seasonParam(params.get("season"));
  const linked = !!(qp && ID_RE.test(qp));
  // Opened from a two-player Compare (?compare=a_season,b_season): kept while exploring here, with a link back to it.
  const pair = parseCompareContext(params.get("compare"));
  const keep = pair ? `&compare=${pair.raw}` : "";
  // A chosen comparison (?vs=) and the open view (#shooting-dna, #shooting-compare...) stay when the player or season
  // changes, so both views keep the same selections (owner, Dec 28).
  const tail = () => tailFor(keep);
  // Shot Chart | Shooting DNA: two views of the same player and season. Any Shooting DNA address opens the second.
  // The server can't see the hash, so the first render is always the chart and the address is read after hydration
  // (reading it during render caused a hydration mismatch on every Shooting DNA link).
  const [view, setView] = useState<"chart" | "dna">("chart");
  useEffect(() => {
    const sync = () => setView(isDna(window.location.hash) ? "dna" : "chart");
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); };
  }, []);
  const pickView = (v: "chart" | "dna") => {
    if (v === view) return;
    // A history entry per switch, so Back returns to the other view; no hash for the chart (its plain address).
    window.history.pushState(window.history.state, "", v === "dna" ? `${window.location.pathname}${window.location.search}#shooting-dna` : `${window.location.pathname}${window.location.search}`);
    setView(v);
  };
  const playerId = linked ? qp! : SHOT_FEATURE.id;
  const [index, setIndex] = useState<PlayersIndex | null>(null);
  useEffect(() => {
    loadPlayersIndex().then(setIndex).catch(() => setIndex({}));
  }, []);
  const entry = index ? index[playerId] ?? null : null;
  // The season in progress (owner, Dec 15, 2026: Phase A): offered for an active player with a verified current-season
  // link and games this season, on deployments with current-season data. Its shots come from the current-season source.
  const wantsLive = linked && liveSeasonsOn() && !!entry && Math.max(...entry.seasons) >= SEASON_MAX - 2;
  const [liveState, setLiveState] = useState<{ id: string; payload: LiveSeasonPayload | null; error?: boolean } | null>(null);
  const [liveAttempt, setLiveAttempt] = useState(0);
  useEffect(() => {
    if (!wantsLive) return;
    let on = true;
    loadLiveSeason(playerId)
      .then((payload) => on && setLiveState({ id: playerId, payload }))
      .catch(() => on && setLiveState({ id: playerId, payload: null, error: true }));
    return () => { on = false; };
  }, [wantsLive, playerId, liveAttempt]);
  const liveCur = wantsLive && liveState?.id === playerId ? liveState : null;
  const livePayload = liveCur?.payload ?? null;
  const livePending = wantsLive && !liveCur;
  // Only the player's own seasons (each has a shot file); a linked season he didn't play opens his latest, and the
  // address is corrected so Back/Forward and sharing agree with what's on screen.
  const done = useMemo(() => [...playerSeasonOptions(entry, "shots")].reverse(), [entry]);
  const seasons = useMemo(() => (livePayload ? [LIVE_SEASON, ...done] : done), [done, livePayload]);
  // A link to the season in progress waits for it to load before falling back to his latest completed season; with no
  // season asked for, the page still opens on his latest completed season.
  const waitLive = linked && qs === LIVE_SEASON && (livePending || !!liveCur?.error);
  const season = linked ? (waitLive || (qs === LIVE_SEASON && livePayload) ? LIVE_SEASON : resolvePlayerSeason(done, qs).season) : SHOT_FEATURE.season;
  const isLive = season === LIVE_SEASON;
  useEffect(() => {
    if (linked && entry && !waitLive && season != null && qs !== season) router.replace(`/shots?player=${playerId}&season=${season}${tailFor(keep)}`, { scroll: false });
  }, [linked, entry, waitLive, season, qs, playerId, router, keep]);

  const key = season ? `${playerId}_${season}` : null;
  const [state, setState] = useState<{ key: string; rec: PlayerSeasonRecord | null; error?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key || !season || season === LIVE_SEASON) return;
    let live = true;
    findPlayerSeason(playerId, season)
      .then((rec) => live && setState({ key, rec }))
      .catch(() => live && setState({ key, rec: null, error: true }));
    return () => {
      live = false;
    };
  }, [key, playerId, season, attempt]);
  const liveRec = useMemo(() => (isLive && livePayload ? liveRecord(livePayload) : null), [isLive, livePayload]);
  const cur = isLive
    ? livePayload ? { key: key!, rec: liveRec } : liveCur?.error ? { key: key!, rec: null, error: true } : null
    : state && state.key === key ? state : null;
  const rec = cur?.rec ?? null;
  const unknown = index && linked && !entry;
  // Season Shooting DNA (Phase C): the completed season's Shot Patterns file; the season in progress has none (Phase D,
  // historical matching for 2026-27, is not approved) and joins Shooting Evolution as a dashed season.
  const patternFile = usePatternFile(playerId, season ?? 0, !!rec && !isLive && season != null);
  const liveEvolution = useMemo<EvolutionSeason | null>(() => {
    if (!isLive || !livePayload) return null;
    const { z } = zoneCounts7(decodeShots(livePayload.file));
    return { season: LIVE_SEASON, team: livePayload.team, g: livePayload.basic.g, mp: livePayload.minutes ?? undefined, n: livePayload.file.attempts, z, live: { through: throughLabel(livePayload.dataThrough) } };
  }, [isLive, livePayload]);

  const go = (id: string, s: number) => router.push(`/shots?player=${id}&season=${s}${tail()}`, { scroll: false });
  // The way back, while the player on screen is one of the pair (names from the players index).
  const back = pair && index && (pair.a.id === playerId || pair.b.id === playerId) && index[pair.a.id] && index[pair.b.id]
    ? { href: `/compare?a=${pair.a.id}_${pair.a.season}&b=${pair.b.id}_${pair.b.season}`, label: compareBackLabel(pair, index[pair.a.id].name, index[pair.b.id].name) }
    : null;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
      <PageHeader title="Shot Profiles" eyebrow="Where players take their shots" sub="See where NBA players shoot, make and miss." />


      {/* Step 1 and 2: the player and the season */}
      <div className="grid gap-3 rounded-3xl bg-arena-panel/60 p-4 sm:p-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-6" data-shots-controls>
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-stone">1 · Player</p>
          <PlayerAutocomplete seasonPool="all" label="Search for a player" placeholder={liveSeasonsOn() ? `Search any player, ${seasonLabel(SEASON_MIN)} to ${seasonLabel(LIVE_SEASON)}…` : `Search any player, ${SEASON_RANGE}…`} clearOnSelect onSelect={(sel) => go(sel.id, sel.season)} />
        </div>
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-stone">2 · Season</p>
          {seasons.length > 0 ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${entry?.name ?? "Player"}'s seasons`} data-season-chips>
              {seasons.map((s) => (
                <button key={s} type="button" aria-pressed={s === season} onClick={() => go(playerId, s)} className={`seg tabular ${s === season ? "seg-on" : ""}`} data-season-live={s === LIVE_SEASON ? "true" : undefined}>
                  {seasonLabel(s)}{s === LIVE_SEASON && <span className="ml-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-court-orange-bright">so far</span>}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-stone">{unknown ? `That player isn't in COURT DNA (${SEASON_RANGE}).` : index ? "No seasons to show." : "Loading seasons…"}</p>
          )}
        </div>
      </div>
      {/* The same player's other views, keeping this season (replaces "Open his season" / "Compare him"). */}
      {entry && season != null && (
        <div className="mt-3" data-shots-views>
          {back && (
            <Link href={back.href} className="link-accent mb-2 inline-flex min-h-11 items-center text-sm font-semibold" data-shots-back-compare>
              <span aria-hidden="true" className="mr-1.5">←</span>{back.label}
            </Link>
          )}
          <PlayerViews playerId={playerId} name={entry.name} season={season} latestSeason={Math.max(...entry.seasons)} current="shots" live={process.env.NEXT_PUBLIC_LIVE_ENABLED === "1"} />
          <SearchContext current={{ id: playerId, season }} />
        </div>
      )}

      {/* Shot Chart | Shooting DNA (owner, Dec 28): two views of the same player and season, one tap apart, so nobody has
          to scroll past the court to find Shooting DNA. Shooting DNA is offered when the season has located shots. */}
      {rec?.shot_dna.locations && (
        <div id="shot-views" role="tablist" aria-label="Shot Profiles view" className="mt-5 grid scroll-mt-20 grid-cols-2 gap-1.5 sm:max-w-md" data-shot-views>
          {(["chart", "dna"] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} aria-controls={`shot-view-${v}`} onClick={() => pickView(v)} className={`min-h-12 rounded-xl border px-3 text-[15px] font-semibold transition-colors ${view === v ? "border-court-orange bg-court-orange text-arena-bg" : "border-white/10 bg-arena-panel/60 text-ink hover:border-court-orange/60"}`} data-shot-view={v}>
              {v === "chart" ? "Shot Chart" : "Shooting DNA"}
            </button>
          ))}
        </div>
      )}
      {view === "dna" && rec?.shot_dna.locations && (
        <div id="shot-view-dna" role="tabpanel" className="mt-4 min-w-0">
          <SeasonShootingDnaPanel key={key!} playerId={rec.player_id} playerName={rec.player} season={rec.season} seasonLbl={isLive ? `${rec.season_label} so far` : rec.season_label} trustedFga={rec.shot_dna.locations.trusted_fga ?? null} live={liveEvolution ? { season: liveEvolution } : null} file={isLive ? null : patternFile} located={rec.shot_dna.locations.attempts} qualified={!!rec.qualified} />
        </div>
      )}

      {/* Step 3: the shots */}
      {/* Order (owner, Dec 15, Phase C): player card, the concise Shooting DNA match reveal, the interactive court, then the
          full Shooting DNA (Shot Patterns, Shooting Identity, Shooting Evolution) across the width. Wide screens keep the
          court on the left with the card and the reveal beside it (explicit grid positions); phones read top to bottom. */}
      {view === "chart" && (
      <div id="shot-view-chart" role={rec?.shot_dna.locations ? "tabpanel" : undefined} className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <aside className="min-w-0 lg:col-start-2 lg:row-start-1" aria-label="Player-season">
          <div className="rounded-3xl bg-arena-panel/60 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="w-20 shrink-0"><PlayerPhoto playerId={playerId} name={rec?.player ?? entry?.name ?? ""} team={rec?.team} season={rec?.season ?? null} size={80} rounded="lg" decorative fluid /></div>
              <div className="min-w-0">
                <p className="name-fit-box masthead font-display text-3xl leading-none text-ink" data-shots-name><FitName name={rec?.player ?? entry?.name ?? " "} /></p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-stone">{rec ? <><TeamLogo abbrev={rec.team} season={rec.season} size={18} /><span className="tabular">{rec.season_label}</span> · {teamLabel(rec.team)}</> : " "}</p>
                {isLive && livePayload && (
                  <p className="mt-1 text-xs font-semibold text-court-orange-bright tabular" data-shots-live>
                    Season in progress · {livePayload.basic.g} game{livePayload.basic.g === 1 ? "" : "s"} through {throughLabel(livePayload.dataThrough)}
                  </p>
                )}
              </div>
            </div>
            {rec && (
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-arena-bg/60 px-2 py-2"><dt className="text-[11px] text-stone">Points</dt><dd className="font-display text-xl text-ink tabular">{rec.basic.pts?.toFixed(1) ?? "—"}</dd></div>
                <div className="rounded-xl bg-arena-bg/60 px-2 py-2"><dt className="text-[11px] text-stone">FG%</dt><dd className="font-display text-xl text-ink tabular">{rec.basic.fg_percent != null ? `${(rec.basic.fg_percent * 100).toFixed(1)}` : "—"}</dd></div>
                <div className="rounded-xl bg-arena-bg/60 px-2 py-2"><dt className="text-[11px] text-stone">3P%</dt><dd className="font-display text-xl text-ink tabular">{rec.basic.x3p_percent != null ? `${(rec.basic.x3p_percent * 100).toFixed(1)}` : "—"}</dd></div>
              </dl>
            )}
            {/* Court help: beside the court on wide screens; on phones the court carries its own legend and tap hint. */}
            <ul className="mt-4 hidden space-y-1 text-sm text-stone-light lg:block">
              <li>Filled circle: made. ×: missed.</li>
              <li>Hover or tap a zone for its shooting. Press Escape to clear.</li>
              <li>Zones and the 30-foot deep-three line are the same everywhere on COURT DNA.</li>
            </ul>
          </div>
        </aside>
        {rec && patternFile && (
          <div className="min-w-0 lg:col-start-2 lg:row-start-2 lg:self-start">
            <ShotPatternsReveal key={key!} file={patternFile} seasonLbl={rec.season_label} />
          </div>
        )}
        <div className="min-w-0 rounded-3xl bg-arena-panel/40 p-3 sm:p-5 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start" data-shots-court>
          {!linked && <p className="mb-3 inline-flex rounded-full bg-court-orange/15 px-3 py-1 text-xs font-semibold text-court-orange-bright" data-shots-example>Example · pick any player above</p>}
          {cur?.error ? (
            <p role="alert" className="text-sm text-stone-light">Couldn&rsquo;t load this season. <button type="button" className="btn btn-secondary ml-2 min-h-11 px-4" onClick={() => (isLive ? setLiveAttempt((n) => n + 1) : setAttempt((n) => n + 1))}>Retry</button></p>
          ) : rec ? (
            <ShotDna key={key!} data={rec.shot_dna} season={rec.season} playerId={rec.player_id} defaultDots wide liveSource={isLive && livePayload ? { through: throughLabel(livePayload.dataThrough), games: livePayload.basic.g } : undefined} />
          ) : cur && !rec ? (
            <p className="text-sm text-stone">That season isn&rsquo;t in the data.</p>
          ) : (
            <div className="mx-auto aspect-[5/4] w-full max-w-[760px] animate-pulse rounded-md bg-arena-panel" role="status" aria-label="Loading shots" />
          )}
        </div>
      </div>
      )}
    </div>
  );
}

export default function ShotsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1400px] px-4 py-9"><div className="h-[38rem] animate-pulse rounded-3xl bg-arena-panel/60" /></div>}>
      <ShotsInner />
    </Suspense>
  );
}
