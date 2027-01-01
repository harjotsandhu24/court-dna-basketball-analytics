"use client";

import { displayArchetype, sharedArchetypeLine } from "@/lib/archetypeRules";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { usePairSelection, type Pair } from "@/lib/usePairSelection";
import { motion } from "framer-motion";
import Link from "@/components/AppLink";
import TeamLogo from "@/components/TeamLogo";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import FeaturedMatchup from "@/components/FeaturedMatchup";
import PlayerPhoto from "@/components/PlayerPhoto";
import { pairColors, seriesVars } from "@/lib/teamChartColors";
import ShotDna from "@/components/ShotDna";
import LimitationsNote from "@/components/LimitationsNote";
import PlayerAutocomplete, { type PlayerAutocompleteSelection } from "@/components/PlayerAutocomplete";
import { findPlayerSeason, loadPlayersIndex } from "@/lib/dataLoader";
import { SMALL_SAMPLE_LABEL } from "@/lib/lineup";
import { isSamePlayerSeason, parsePlayerSeasonKey, playerSeasonKey, similarityIndex } from "@/lib/similarity";
import { playerSeasonOptions, resolvePlayerSeason } from "@/lib/playerSeasons";
import { styleMatchBand, styleMatchContext } from "@/lib/styleMatchScale";
import { explainMatch, shortNames } from "@/lib/explain";
import PageHeader from "@/components/PageHeader";
import { teamColors } from "@/lib/teamColors";
import { TRAIT_DIMENSIONS, seasonLabel } from "@/lib/config";
import { DIMENSION_DISPLAY_LABEL } from "@/lib/courtPrint";
import type { PlayerSeasonRecord } from "@/lib/types";
import { fmt1, teamLabel } from "@/lib/format";
import StatusPanel from "@/components/StatusPanel";
import { useLoad } from "@/lib/useLoad";
import { DataError, type LoadState } from "@/lib/loadState";
import FitName from "@/components/FitName";
import PlayerViews from "@/components/nav/PlayerViews";
import { compareContextParam } from "@/lib/playerViews";
import { surname } from "@/lib/names";
import { SEASON_RANGE } from "@/lib/config";

const SELECT_CLASS =
  "rounded-md border border-line-strong bg-arena-panel px-3 py-2 text-base text-ink-light outline-none focus:border-court-orange sm:text-sm";

/** One comparison slot's search. Picking a player lets the user confirm the
 * exact season (defaulting to the season search resolves to) before it is
 * used; a player with a single season is used immediately. The same
 * player-season as `blockedKey` is never accepted. */
function SlotPicker({
  placeholder,
  confirmLabel,
  blockedKey,
  onConfirm,
  autoFocus = true,
}: {
  autoFocus?: boolean;
  placeholder: string;
  confirmLabel: string;
  blockedKey?: string;
  onConfirm: (id: string, season: number) => void;
}) {
  const [pick, setPick] = useState<{ id: string; name: string; seasons: number[]; qualified: number[] } | null>(null);
  const [season, setSeason] = useState(0);
  const [message, setMessage] = useState("");

  function commit(id: string, s: number) {
    if (blockedKey === playerSeasonKey(id, s)) {
      setMessage("That is the same player-season as Player 1. Choose a different season or player.");
      return;
    }
    setMessage("");
    onConfirm(id, s);
  }

  function handleSelect(sel: PlayerAutocompleteSelection) {
    loadPlayersIndex()
      .then((idx) => {
        const own = playerSeasonOptions(idx[sel.id], "compare");
        const seasons = own.length ? own : [sel.season];
        if (seasons.length <= 1) {
          commit(sel.id, sel.season);
          return;
        }
        setPick({ id: sel.id, name: sel.name, seasons, qualified: idx[sel.id]?.qualified_seasons ?? [] });
        setSeason(sel.season);
        setMessage("");
      })
      .catch(() => commit(sel.id, sel.season));
  }

  return (
    <div>
      {pick ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-line-strong bg-arena-panel px-4 py-3">
          <span className="mr-auto text-sm font-medium text-ink-light">{pick.name}</span>
          <select
            aria-label={`Season for ${pick.name}`}
            value={season}
            onChange={(e) => setSeason(parseInt(e.target.value, 10))}
            className={SELECT_CLASS}
          >
            {[...pick.seasons].reverse().map((s) => (
              <option key={s} value={s} disabled={blockedKey === playerSeasonKey(pick.id, s)}>
                {seasonLabel(s)}{pick.qualified.includes(s) ? "" : ` (${SMALL_SAMPLE_LABEL.toLowerCase()})`}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => commit(pick.id, season)} className="btn btn-primary min-h-11 px-4 py-2 text-sm">
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              setPick(null);
              setMessage("");
            }}
            className="tap-target-44 text-xs text-stone-light hover:text-court-orange-bright"
          >
            Change
          </button>
        </div>
      ) : (
        <PlayerAutocomplete onSelect={handleSelect} seasonPool="all" label={placeholder} placeholder={placeholder} autoFocus={autoFocus} />
      )}
      {message && (
        <p role="status" className="mt-2 text-sm text-court-orange-bright">
          {message}
        </p>
      )}
    </div>
  );
}

/** One side of the comparison, loaded on its own so a failure on one side never takes the other down. */
function useSide(slug: string | null) {
  const parsed = parsePlayerSeasonKey(slug);
  const [state, retry] = useLoad<PlayerSeasonRecord>(parsed ? `compare/${slug}` : null, async () => {
    const rec = await findPlayerSeason(parsed!.id, parsed!.season);
    if (!rec) throw new DataError("That player-season isn't in the dataset.", "not-found");
    return rec;
  });
  return { parsed, state, retry };
}

type Side = { parsed: { id: string; season: number } | null; state: LoadState<PlayerSeasonRecord>; retry: () => void };

function SlotView({
  label,
  slug,
  side,
  invalidMessage,
  blockedKey,
  placeholder,
  confirmLabel,
  onPick,
  onClear,
  autoFocus = true,
}: {
  autoFocus?: boolean;
  label: string;
  slug: string | null;
  side: Side;
  invalidMessage: string;
  blockedKey?: string;
  placeholder: string;
  confirmLabel: string;
  onPick: (id: string, season: number) => void;
  onClear: () => void;
}) {
  const { parsed, state, retry } = side;
  const testId = label === "Player 1" ? "compare-slot-a" : "compare-slot-b";
  if (slug && !parsed) {
    return (
      <div data-testid={testId}>
        <p className="text-eyebrow mb-2">{label}</p>
        <StatusPanel inline tone="invalid" title={invalidMessage} message="Search below to choose a player." testId={`${testId}-invalid`} />
        <div className="mt-3"><SlotPicker placeholder={placeholder} confirmLabel={confirmLabel} blockedKey={blockedKey} onConfirm={onPick} /></div>
      </div>
    );
  }
  if (parsed && state.status === "ready") {
    const r = state.data;
    return (
      <div data-testid={testId} className="flex h-full flex-col">
        <p className="text-eyebrow mb-2">{label}</p>
        <div className="flex flex-1 items-center gap-4 rounded-2xl bg-arena-bg/50 p-3 pr-4">
          <div className="w-32 shrink-0 sm:w-40"><PlayerPhoto playerId={r.player_id} name={r.player} team={r.team} season={r.season} size={160} shape="wide" rounded="lg" decorative fluid /></div>
          <div className="min-w-0 flex-1">
            <p className="name-fit-box masthead font-display text-2xl leading-[0.95] text-ink sm:text-3xl"><FitName name={r.player} /></p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-stone"><TeamLogo abbrev={r.team} season={r.season} size={18} /><span className="tabular">{r.season_label}</span> · {teamLabel(r.team)}</p>
            <div className="mt-2 flex gap-3">
              <button type="button" onClick={onClear} className="tap-target-44 text-xs font-semibold text-stone-light hover:text-white" aria-label={`Change ${label}`}>Change</button>
              <button type="button" onClick={onClear} className="tap-target-44 text-xs text-stone hover:text-white" aria-label={`Clear ${label}`}>Clear</button>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (parsed && state.status === "loading") {
    return (
      <div data-testid={testId}>
        <p className="text-eyebrow mb-2">{label}</p>
        <div className="h-[54px] animate-pulse rounded-md border border-line bg-arena-panel" role="status" aria-label={`Loading ${label}`} />
      </div>
    );
  }
  if (parsed && state.status === "error") {
    return (
      <div data-testid={testId}>
        <p className="text-eyebrow mb-2">{label}</p>
        <StatusPanel inline tone="error" title={`Couldn't load ${label.toLowerCase()}.`} message="Check your connection and retry." onRetry={retry} testId={`${testId}-error`}
          actions={<button type="button" onClick={onClear} className="tap-target-44 text-xs text-stone-light hover:text-court-orange-bright">Choose another</button>} />
      </div>
    );
  }
  return (
    <div data-testid={testId} className="flex h-full items-center gap-4">
      {/* An empty portrait frame the same size as a picked player's, so the two areas stay balanced. */}
      <div className="hidden aspect-[1040/760] w-32 shrink-0 items-center justify-center rounded-2xl border border-dashed border-line-strong text-stone sm:flex sm:w-40" aria-hidden="true">
        <svg viewBox="0 0 64 64" className="h-12 w-12" fill="currentColor" opacity="0.6"><circle cx="32" cy="22" r="11" /><path d="M10 58c2-13 11-20 22-20s20 7 22 20z" /></svg>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-eyebrow mb-2">{label}</p>
        {parsed && state.status === "notfound" && (
          <div className="mb-3"><StatusPanel inline tone="notfound" title={`That ${label.toLowerCase()} isn't available.`} message="Choose a different player or season." testId={`${testId}-notfound`} /></div>
        )}
        <SlotPicker placeholder={placeholder} confirmLabel={confirmLabel} blockedKey={blockedKey} onConfirm={onPick} autoFocus={autoFocus} />
        <p className="mt-2 text-xs text-stone">Type a name, then pick the season.</p>
      </div>
    </div>
  );
}

// Shown while the page script or the two player-seasons load (several seconds on a slow phone connection).
// It keeps the real page title and says in words what is happening, so the page never looks empty.
function CompareSkeleton({ message = "Loading player data…", testId = "compare-loading" }: { message?: string; testId?: string }) {
  const pulse = "animate-pulse border border-line-strong bg-arena-panel";
  const block = `rounded-lg ${pulse}`;
  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9" data-testid={testId}>
      <PageHeader title="Compare Players" sub="How two players’ styles, roles and production stack up." />
      <p role="status" aria-live="polite" className="mb-6 flex items-center gap-2 text-sm text-ink-light">
        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-court-orange" />
        {message}
      </p>
      <div aria-hidden="true">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <div className={`h-28 ${block}`} />
          <div className={`mx-auto h-28 w-28 rounded-full ${pulse}`} />
          <div className={`h-28 ${block}`} />
        </div>
        <div className="mt-10 grid grid-cols-1 gap-6 border-t border-line pt-10 lg:grid-cols-2">
          <div className={`mx-auto h-[300px] w-full max-w-[300px] ${block}`} />
          <div className={`mx-auto h-[300px] w-full max-w-[300px] ${block}`} />
        </div>
        <div className={`mt-10 h-72 ${block}`} />
      </div>
    </div>
  );
}

/** Where the last address correction's note is kept for this tab (see ComparePageInner). */
const REPAIR_KEY = "courtdna.compare.repair";

function ComparePageInner() {
  const params = useSearchParams();
  const router = useRouter();
  const aSlug = params.get("a");
  const bSlug = params.get("b");
  const sideA = useSide(aSlug);
  const sideB = useSide(bSlug);
  const pa = sideA.parsed;
  const pb = sideB.parsed;
  const duplicate = !!(pa && pb && isSamePlayerSeason(pa, pb));
  const a = sideA.state.status === "ready" ? sideA.state.data : null;
  const b = sideB.state.status === "ready" ? sideB.state.data : null;
  // When either photo is a full-bleed portrait, both sides use the same portrait frame, so the pair reads as one set.
  const [kinds, setKinds] = useState<{ a: string; b: string }>({ a: "tile", b: "tile" });
  const kindA = useCallback((k: string) => setKinds((s) => (s.a === k ? s : { ...s, a: k })), []);
  const kindB = useCallback((k: string) => setKinds((s) => (s.b === k ? s : { ...s, b: k })), []);
  const framedPair = kinds.a === "portrait" || kinds.b === "portrait";
  // Every pick builds on the latest requested pair, not the last rendered URL, so a second pick made before the first
  // navigation lands can't drop the first player (owner / ChatGPT Work, Dec 8 2026). Back/Forward and links still win.
  const navigate = useCallback((p: Pair) => {
    const q = [p.a ? `a=${p.a}` : null, p.b ? `b=${p.b}` : null].filter(Boolean).join("&");
    router.push(q ? `/compare?${q}` : "/compare");
  }, [router]);
  const { set: setPair } = usePairSelection({ a: aSlug, b: bSlug }, navigate);

  // A link naming a real player with a season he never played (or one outside the archive’s range) opens his latest
  // season instead of an empty slot, and says so once; the address is corrected in place, so Back skips the bad link.
  // Kept in the tab's session storage too: correcting the address soon after load can remount this component or, before
  // the router is ready, reload the page, which would otherwise drop the note before it is ever shown (reproduced 3 in 20
  // loads, Dec 10). Read back after mount (no hydration mismatch), shown only on the corrected pair itself.
  const [repair, setRepairState] = useState<{ text: string; pair: string } | null>(null);
  const setRepair = useCallback((r: { text: string; pair: string } | null) => {
    try { if (r) sessionStorage.setItem(REPAIR_KEY, JSON.stringify(r)); else sessionStorage.removeItem(REPAIR_KEY); } catch { /* storage off: the in-page note still works */ }
    setRepairState(r);
  }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(REPAIR_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring a note saved before a remount or reload
      if (saved && typeof saved.text === "string" && typeof saved.pair === "string") setRepairState(saved);
    } catch { /* nothing saved */ }
  }, []);
  // Primitive inputs only: the parsed sides are new objects on every render, which would cancel the lookup each time.
  const okA = !!pa, okB = !!pb, statusA = sideA.state.status, statusB = sideB.state.status;
  useEffect(() => {
    const loose = (raw: string | null) => (raw ? /^([a-z0-9]+)_(\d{1,4})$/.exec(raw) : null);
    const la = loose(aSlug), lb = loose(bSlug);
    const badA = la && (!okA || statusA === "notfound");
    const badB = lb && (!okB || statusB === "notfound");
    if (!badA && !badB) return;
    let off = false;
    loadPlayersIndex().then((idx) => {
      if (off) return;
      const notes: string[] = [];
      const fix = (m: RegExpExecArray, avoid: string | null) => {
        const entry = idx[m[1]];
        const options = playerSeasonOptions(entry, "compare").filter((y) => playerSeasonKey(m[1], y) !== avoid);
        const { season } = resolvePlayerSeason(options, Number(m[2]));
        if (!entry || season == null) return null;
        notes.push(`COURT DNA has no ${/^\d{4}$/.test(m[2]) ? seasonLabel(Number(m[2])) : "such"} season for ${entry.name}, so this shows ${seasonLabel(season)}, his latest.`);
        return playerSeasonKey(m[1], season);
      };
      const nextA = badA ? fix(la!, bSlug) : aSlug;
      const nextB = badB ? fix(lb!, nextA) : bSlug;
      if (nextA === aSlug && nextB === bSlug) return;
      setRepair({ text: notes.join(" "), pair: `${nextA}|${nextB}` });
      const q = [nextA ? `a=${nextA}` : null, nextB ? `b=${nextB}` : null].filter(Boolean).join("&");
      router.replace(q ? `/compare?${q}` : "/compare");
    }).catch(() => {});
    return () => {
      off = true;
    };
  }, [aSlug, bSlug, okA, okB, statusA, statusB, router, setRepair]);
  // Shown only on the corrected pair itself: another pick, Back or Forward leaves it behind.
  const repairNote = repair && repair.pair === `${aSlug}|${bSlug}` ? (
    <p role="status" className="mb-4 text-sm text-court-orange-bright" data-compare-repair>{repair.text}</p>
  ) : null;

  if (!a || !b || duplicate) {
    const bothLoading = !duplicate && pa && pb && [sideA.state.status, sideB.state.status].every((x) => x === "loading" || x === "ready");
    if (bothLoading) return <CompareSkeleton />;

    // The valid side is kept in the link whichever side is replaced.
    const keepA = pa && sideA.state.status === "ready" ? aSlug : null;
    const keepB = pb && sideB.state.status === "ready" && !duplicate ? bSlug : null;
    // A side still as rendered keeps the page's rule (an invalid or duplicate side isn't carried over); a side picked
    // since then (its navigation still on the way) is kept as picked.
    const keepOr = (p: Pair, side: "a" | "b") => (p[side] === (side === "a" ? aSlug : bSlug) ? (side === "a" ? keepA : keepB) : p[side]);
    const effB: Side = duplicate ? { ...sideB, parsed: null } : sideB;

    return (
      <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
        <PageHeader title="Compare Players" sub={`Pick any two players’ seasons from ${SEASON_RANGE} and see how alike they played.`} />
        {repairNote}
        {/* Arrived with one player (e.g. from his Player DNA): his other views stay one tap away. */}
        <CompareViews a={sideA.state.status === "ready" ? sideA.state.data : null} b={!duplicate && sideB.state.status === "ready" ? sideB.state.data : null} />

        {duplicate && (
          <p role="status" className="mb-5 rounded-md border border-line-strong bg-arena-panel px-4 py-3 text-sm text-ink-light">
            Player 2 is the same player-season as Player 1. Choose a different season or player.
          </p>
        )}

        {/* Two large, balanced picking areas with the score ring between them, the same shape as a finished matchup. */}
        <div className="grid gap-4 rounded-3xl bg-arena-panel/60 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-stretch lg:gap-6" data-compare-pickers>
          <div className="min-w-0 rounded-2xl border border-white/5 bg-arena-bg/30 p-4">
            <SlotView
              label="Player 1"
              slug={aSlug}
              side={sideA}
              invalidMessage="The first player-season in that link isn't valid."
              blockedKey={keepB ?? undefined}
              placeholder="Search for the first player…"
              confirmLabel={keepB ? "Compare" : "Select"}
              onPick={(id, season) => setPair((p) => ({ a: playerSeasonKey(id, season), b: keepOr(p, "b") }))}
              onClear={() => setPair((p) => ({ a: null, b: keepOr(p, "b") }))}
            />
          </div>
          <div className="flex items-center justify-center" aria-hidden="true">
            <span className="score-ring h-16 w-16 text-stone-light lg:h-24 lg:w-24"><span className="font-display text-2xl leading-none lg:text-3xl">VS</span></span>
          </div>
          <div className="min-w-0 rounded-2xl border border-white/5 bg-arena-bg/30 p-4">
            <SlotView
              label="Player 2"
              slug={duplicate ? null : bSlug}
              side={effB}
              invalidMessage="The second player-season in that link isn't valid."
              blockedKey={keepA ?? undefined}
              placeholder="Search for the second player…"
              confirmLabel="Compare"
              onPick={(id, season) => setPair((p) => ({ a: p.a === aSlug ? keepA ?? aSlug : p.a, b: playerSeasonKey(id, season) }))}
              onClear={() => setPair((p) => ({ a: keepOr(p, "a"), b: null }))}
              autoFocus={!!keepA}
            />
          </div>
        </div>
        <p className="mt-2 px-1 text-xs text-stone-light">Small-sample seasons are included and labelled. The comparison opens as soon as both players are picked.</p>

        {/* A real matchup to explore while nothing is picked: actual Style Match scores, labelled as an example. */}
        {!keepA && !keepB && (
          <div className="mt-10 border-t border-white/5 pt-8" data-compare-example>
            <FeaturedMatchup eyebrow="Example matchup" title="Or start with a classic" id="example-h" />
          </div>
        )}
      </div>
    );
  }

  const sim = similarityIndex(a.vector, b.vector);
  const band = styleMatchBand(sim);
  const [shortA, shortB] = shortNames(a.player, b.player, a.season_label, b.season_label);
  const { similarities, differences } = explainMatch(shortA, a.vector, shortB, b.vector);

  function swap() {
    setPair((p) => ({ a: p.b, b: p.a }));
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9" style={seriesVars(a.team, b.team) as React.CSSProperties} data-series-a={pairColors(a.team, b.team).a} data-series-b={pairColors(a.team, b.team).b}>
      <PageHeader
        title="Compare Players"
        sub="How two players’ styles, roles and production stack up."
        aside={<button onClick={swap} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Swap sides ⇄</button>}
      />
      {repairNote}
      {/* Each player's other views, right under the title, so Compare is never a dead end (owner, Dec 10). */}
      <CompareViews a={a} b={b} />

      {/* The matchup: both players face each other, the Style Match score between them. Both stay visible at every width.
          On phones the score sits in its own row above the two players, so each player gets half the width for a
          readable name, season and team; from sm up it stands between them. */}
      <section aria-label="Matchup" key={`${aSlug}|${bSlug}`} className="arrive relative overflow-hidden rounded-3xl bg-arena-panel/70" data-compare-matchup>
        {/* Phones (owner, Dec 16): one connected graphic like Shooting DNA, with the Style Match ring over the seam and the
            band beneath; from 640px the score stands between the players, unchanged. */}
        <div className="relative grid grid-cols-2 items-stretch sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <MatchSide record={a} side="a" framed={framedPair} onKind={kindA} />
          <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex aspect-[2/0.73] translate-y-[6%] items-end justify-center sm:pointer-events-auto sm:static sm:z-auto sm:aspect-auto sm:translate-y-0 sm:flex-col sm:items-center sm:justify-center sm:gap-0 sm:px-4 sm:py-4" data-style-match>
            <div className="score-ring h-[5.5rem] w-[5.5rem] shrink-0 shadow-[0_6px_24px_rgb(0_0_0/0.45)] sm:h-40 sm:w-40 sm:shadow-none" role="img" aria-label={`Style Match ${Math.round(sim)} out of 100: ${band.label}. ${styleMatchContext(sim)}.`}>
              <div className="font-display text-[2.5rem] leading-none text-ink tabular sm:text-8xl">{Math.round(sim)}</div>
              <div className="mt-0.5 text-[10px] text-stone-light sm:mt-1 sm:text-sm">Style Match</div>
            </div>
            <div className="hidden min-w-0 max-w-[12rem] text-center sm:mt-3 sm:block" aria-hidden="true">
              <p className="text-[15px] font-semibold leading-snug text-ink" data-style-match-band={band.band}>{band.label}</p>
              <p className="mt-0.5 text-xs leading-snug text-stone-light">{styleMatchContext(sim)}</p>
            </div>
          </div>
          <MatchSide record={b} side="b" framed={framedPair} onKind={kindB} />
        </div>
        <div className="border-t border-line/60 px-4 py-3 text-center sm:hidden" aria-hidden="true" data-compare-band-phone>
          {/* Orange only for a real resemblance (very similar / similar), so weak pairs never look like strong ones. */}
          <p className={`font-display text-lg uppercase italic leading-tight tracking-wide ${band.band === "very" || band.band === "similar" ? "text-court-orange-bright" : "text-ink-light"}`}>{band.label}</p>
          <p className="mt-0.5 text-xs leading-snug text-stone-light">{styleMatchContext(sim)}</p>
          {sharedArchetypeLine(a, b) && <p className="mt-0.5 text-[13px] text-ink-light">{sharedArchetypeLine(a, b)}</p>}
        </div>
      </section>
      {/* Change either side without starting over: its season, or a different player (the other side is kept). */}
      <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-6" data-compare-controls>
        <SideControls record={a} other={b} side="a" onSeason={(s) => setPair((p) => ({ ...p, a: playerSeasonKey(a.player_id, s) }))} changeHref={`/compare?b=${bSlug}`} />
        <SideControls record={b} other={a} side="b" onSeason={(s) => setPair((p) => ({ ...p, b: playerSeasonKey(b.player_id, s) }))} changeHref={`/compare?a=${aSlug}`} />
      </div>
      <details className="mt-2 px-1 text-xs text-stone-light" data-style-match-help>
        <summary className="inline-flex min-h-8 cursor-pointer items-center underline decoration-dotted underline-offset-2 hover:text-ink-light">How Style Match works</summary>
        <p className="mt-1 max-w-[46rem] leading-relaxed">
          A score out of 100 for how alike two players&rsquo; seasons look in the stats: scoring, efficiency, playmaking, rebounding, steals and blocks,
          and where their shots came from. Each player is measured against the league in his own season, so different eras compare fairly. 100 would mean
          identical. Most pairs land between about 60 and 85, so we also say how a score ranks against every pair of players since 1996-97. It compares
          two whole seasons; DNA Daily&rsquo;s match compares one game with a season. It&rsquo;s a similarity score, not a percentage or a
          probability. The Playing Style bars below are different again: percentiles showing where each player ranks in his own season (50 is the middle player).
        </p>
      </details>

      <p className="mt-2 px-1 text-[11px] text-stone-light">Photos are studio portraits from each player&rsquo;s playing career, so the jersey can be from another season; the season and team shown come from the data.</p>

      {/* Pinned identities while scrolling on phones (the matchup scrolls away) */}
      <div className="sticky top-[4.25rem] z-10 -mx-4 mt-4 grid grid-cols-2 gap-3 border-y border-line bg-arena-bg/95 px-4 py-2 text-sm backdrop-blur lg:hidden" aria-hidden="true">
        <span className="min-w-0 font-semibold leading-tight text-[var(--series-a)] [overflow-wrap:anywhere]" data-compare-pin="a">■ {a.player}<span className="block text-xs font-normal text-stone">{a.season_label}</span></span>
        <span className="min-w-0 text-right font-semibold leading-tight text-[var(--series-b)] [overflow-wrap:anywhere]" data-compare-pin="b">{b.player} ▨<span className="block text-xs font-normal text-stone">{b.season_label}</span></span>
      </div>

      {/* Answer first: what matches and what doesn't, in a few words */}
      <div className="mt-6 grid grid-cols-1 gap-x-12 gap-y-6 px-1 sm:grid-cols-2">
        <div>
          <h3 className="section-label text-[1.1rem]"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Where they match</h3>
          <ul className="mt-2 space-y-1.5 text-[15px] text-ink-light">
            {similarities.map((x, i) => <li key={i} className="flex gap-2"><span aria-hidden="true" className="text-court-orange-bright">✓</span><span>{x}</span></li>)}
          </ul>
        </div>
        <div>
          <h3 className="section-label text-[1.1rem]"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Where they differ</h3>
          <ul className="mt-2 space-y-1.5 text-[15px] text-ink-light">
            {differences.map((d, i) => <li key={i} className="flex gap-2"><span aria-hidden="true" className="text-stone">→</span><span>{d}</span></li>)}
          </ul>
        </div>
      </div>

      {/* Main visualization: the same 0-100 scale for both, side by side per trait */}
      <section aria-labelledby="traits-h" className="mt-8 rounded-3xl bg-arena-panel/60 px-4 py-5 sm:px-8 sm:py-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="traits-h" className="section-label"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Playing style <span className="text-stone-light">(percentile, 0–100)</span></h2>
            <p className="mt-1 text-sm text-stone">Each player ranked among his own season&rsquo;s rotation players (500+ minutes). 50 is the middle player; higher means more of it, not better.</p>
          </div>
          <p className="flex gap-4 text-sm">
            <span className="text-ink-light"><span aria-hidden="true" className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[var(--series-a)] align-middle" />{a.player}</span>
            <span className="text-ink-light"><span aria-hidden="true" className="compare-bar-b mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle" />{b.player}</span>
          </p>
        </div>
        {/* The scale, aligned with the bars: the dashed line through every row is the 50th percentile (the middle player). */}
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_2.5rem] gap-x-3 text-[11px] text-stone sm:grid-cols-[11rem_minmax(0,1fr)_3rem]" aria-hidden="true" data-compare-scale>
          <span className="hidden sm:block" />
          <span className="relative flex justify-between tabular"><span>0</span><span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-ink-light">50 · middle</span><span>100</span></span>
        </div>
        <ul className="mt-2 flex flex-col gap-3.5">
          {TRAIT_DIMENSIONS.map((dim) => {
            const aRaw = a.traits[dim];
            const bRaw = b.traits[dim];
            const av = aRaw == null ? 0 : Math.max(0, Math.min(100, aRaw));
            const bv = bRaw == null ? 0 : Math.max(0, Math.min(100, bRaw));
            return (
              <li key={dim} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-3 sm:grid-cols-[11rem_minmax(0,1fr)_3rem]">
                <span className="col-span-2 text-sm text-ink-light sm:col-span-1">{DIMENSION_DISPLAY_LABEL[dim]}{(aRaw == null || bRaw == null) && <span className="ml-1.5 text-xs text-stone">· Unavailable for {aRaw == null && bRaw == null ? "both" : (aRaw == null ? a : b).player}</span>}</span>
                <div className="relative flex flex-col gap-1" aria-hidden="true">
                  <span className="absolute inset-y-[-3px] left-1/2 w-0 border-l border-dashed border-white/40" />
                  <div className="h-2.5 overflow-hidden rounded-full bg-arena-panel-strong">
                    <motion.div className="h-full rounded-full bg-[var(--series-a)]" initial={false} animate={{ width: `${av}%` }} transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }} />
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-arena-panel-strong">
                    <motion.div className="compare-bar-b h-full rounded-full" initial={false} animate={{ width: `${bv}%` }} transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }} />
                  </div>
                </div>
                <span className="flex flex-col text-right text-sm leading-[1.05rem] tabular">
                  <span className="text-[var(--series-a)]"><span className="sr-only">{a.player}: </span>{aRaw == null ? "—" : Math.round(av)}</span>
                  <span className="text-[var(--series-b)]"><span className="sr-only">{b.player}: </span>{bRaw == null ? "—" : Math.round(bv)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Phase 2: the two radar "Style shapes" repeated the bars above in a harder-to-read form, so they're gone. */}

      {/* Shot DNA comparison: two courts side by side on desktop, one court with an A/B switch on smaller screens */}
      <CourtPair a={a} b={b} />

      <LimitationsNote className="mt-6" />

      {/* Raw stats table */}
      <div className="mt-10 max-w-3xl pt-4">
        <h3 className="section-label mb-4"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Basic stats</h3>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <div />
          <div className="text-center font-semibold text-ink-light">{a.player}</div>
          <div className="text-center font-semibold text-ink-light">{b.player}</div>
          {(["pts", "trb", "ast", "stl", "blk"] as const).map((k) => (
            <RowStat key={k} label={k.toUpperCase()} a={a.basic[k]} b={b.basic[k]} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CourtPair({ a, b }: { a: PlayerSeasonRecord; b: PlayerSeasonRecord }) {
  const [side, setSide] = useState<"a" | "b">("a");
  return (
    <div className="mt-10 border-t border-line pt-10">
      <div role="group" aria-label="Shooting profile for" className="mb-4 flex gap-1 lg:hidden">
        <button type="button" className="seg min-w-0 flex-1" aria-pressed={side === "a"} onClick={() => setSide("a")}><span className="truncate">{a.player} {a.season_label}</span></button>
        <button type="button" className="seg min-w-0 flex-1" aria-pressed={side === "b"} onClick={() => setSide("b")}><span className="truncate">{b.player} {b.season_label}</span></button>
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className={side === "a" ? "" : "hidden lg:block"}><ShotDna data={a.shot_dna} season={a.season} playerId={a.player_id} /><ShotsLink r={a} pair={compareContextParam(a, b)} /></div>
        <div className={side === "b" ? "" : "hidden lg:block"}><ShotDna data={b.shot_dna} season={b.season} playerId={b.player_id} /><ShotsLink r={b} pair={compareContextParam(a, b)} /></div>
      </div>
    </div>
  );
}

function ShotsLink({ r, pair }: { r: PlayerSeasonRecord; pair: string }) {
  return <Link href={`/shots?player=${r.player_id}&season=${r.season}&compare=${pair}`} className="link-accent mt-2 inline-flex min-h-11 items-center text-sm" data-shots-link>{surname(r.player)}&rsquo;s full shot profile <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>;
}

function RowStat({ label, a, b }: { label: string; a: number | null; b: number | null }) {
  return (
    <>
      <div className="text-stone-light">{label}</div>
      <div className="tabular text-center text-ink-light">{fmt1(a)}</div>
      <div className="tabular text-center text-ink-light">{fmt1(b)}</div>
    </>
  );
}

/** Season picker and "Change player" for one side of a finished comparison. */
function SideControls({ record, other, side, onSeason, changeHref }: { record: PlayerSeasonRecord; other: PlayerSeasonRecord; side: "a" | "b"; onSeason: (season: number) => void; changeHref: string }) {
  const [seasons, setSeasons] = useState<number[] | null>(null);
  useEffect(() => {
    let off = false;
    loadPlayersIndex()
      .then((idx) => { const own = playerSeasonOptions(idx[record.player_id], "compare"); if (!off) setSeasons(own.length ? own : [record.season]); })
      .catch(() => !off && setSeasons([record.season]));
    return () => {
      off = true;
    };
  }, [record.player_id, record.season]);
  const list = seasons ?? [record.season];
  const blocked = other.player_id === record.player_id ? other.season : null;
  const right = side === "b";
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3 ${right ? "items-end sm:justify-end" : "items-start"}`}>
      {/* Phones: the two pickers sit side by side away from their players, so each names its player (Dec 16 audit, finding 15). */}
      <span className="-mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone sm:hidden" aria-hidden="true" data-compare-season-label={side}>{surname(record.player)}</span>
      <select
        aria-label={`Season for ${record.player}`}
        value={record.season}
        onChange={(e) => onSeason(parseInt(e.target.value, 10))}
        disabled={list.length <= 1}
        className={`${SELECT_CLASS} min-h-11 w-full max-w-[11rem] sm:w-auto`}
        data-compare-season={side}
      >
        {[...list].reverse().map((s) => (
          <option key={s} value={s} disabled={s === blocked}>
            {seasonLabel(s)}
          </option>
        ))}
      </select>
      <Link href={changeHref} className="tap-target-44 inline-flex min-h-11 items-center text-[13px] font-semibold text-stone-light underline decoration-dotted underline-offset-2 hover:text-court-orange-bright" data-compare-change={side}>
        Change player
      </Link>
    </div>
  );
}

function MatchSide({ record, side, framed, onKind }: { record: PlayerSeasonRecord; side: "a" | "b"; framed: boolean; onKind: (k: "cutout" | "portrait" | "tile") => void }) {
  const [c1] = teamColors(record.team);
  const right = side === "b";
  // One continuous team-color field per side; the cut-out portrait stands on it rather than in a box of its own. Phones
  // (owner, Dec 16): the colour runs top to bottom behind both players, as in the Shooting DNA face-off.
  const bg = {
    "--face-m": `linear-gradient(180deg, color-mix(in srgb, ${c1} 52%, transparent) 0%, color-mix(in srgb, ${c1} 30%, transparent) 58%, color-mix(in srgb, ${c1} 6%, transparent) 100%)`,
    "--face-d": `linear-gradient(${right ? "270deg" : "90deg"}, color-mix(in srgb, ${c1} 46%, transparent) 0%, color-mix(in srgb, ${c1} 26%, transparent) 55%, transparent 100%)`,
  } as React.CSSProperties;
  return (
    <div
      className="face-side group/side relative flex min-w-0 flex-col justify-start transition-[filter] xl:justify-end duration-150 [@media(hover:hover)]:hover:brightness-110"
      data-compare-side={side}
      style={bg}
    >
      <div className={`flex min-w-0 flex-col items-center gap-2 pt-4 text-center sm:gap-0 sm:px-3 xl:flex-row xl:items-end xl:px-0 xl:pt-0 ${right ? "sm:items-end sm:text-right xl:flex-row-reverse" : "sm:items-start sm:text-left"}`}>
        {/* Painted above the photo with room for accents (Č, Ć sit above the capitals; the photo hid them, Dec 2026); taps
            still go through to the card's link (pointer-events), except on links of its own. */}
        <div className={`pointer-events-none relative z-10 order-2 w-full min-w-0 px-2 pb-4 pt-[0.35rem] sm:px-0 [&_a]:pointer-events-auto [&_button]:pointer-events-auto xl:order-none xl:w-auto xl:flex-1 xl:self-center xl:pb-6 xl:pt-0 ${right ? "xl:pr-8" : "xl:pl-8"}`}>
          <h2 className={`name-fit-box masthead font-display text-[1.45rem] leading-[0.95] text-ink sm:text-4xl 2xl:text-6xl xl:text-5xl ${right ? "sm:text-[var(--series-b)]" : "sm:text-[var(--series-a)]"}`} data-compare-name={side}><FitName name={record.player} /></h2>
          <p className={`mt-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[13px] text-ink-light [@media(max-width:22.4em)]:flex-nowrap [@media(max-width:22.4em)]:gap-x-1 [@media(max-width:22.4em)]:text-[12px] sm:mt-3 sm:text-base ${right ? "sm:justify-end" : "sm:justify-start"}`}>
            <span className="whitespace-nowrap tabular">{record.season_label}</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><TeamLogo abbrev={record.team} season={record.season} size={20} />{teamLabel(record.team)}</span>
          </p>
          <p className="mt-0.5 text-xs leading-snug text-ink-light sm:text-sm sm:text-stone" data-compare-archetype={side}><span className="whitespace-nowrap">{record.pos}</span> · {displayArchetype(record)}</p>
          <span className={`ix-arrow mt-1 inline-flex min-h-11 items-center text-[13px] font-semibold text-stone-light group-hover/side:text-court-orange-bright sm:min-h-8 sm:text-xs`} aria-hidden="true">Season profile →</span>
        </div>
        {/* Phones (owner's iPhone, Dec 8 2026: White vs Hendricks sat at different heights and Hendricks was cut off at
            320px): both sides start at the top, so a two-line name can't push one portrait up, and the portrait fills its
            half of the card (never wider), as on the home page's featured matchup. Desktop is unchanged. */}
        <div className={`stand order-1 flex w-full justify-center xl:order-none xl:w-auto ${right ? "sm:justify-end" : "sm:justify-start"}`}>
          <ResponsivePhoto playerId={record.player_id} name={record.player} team={record.team} season={record.season} mobile={132} desktop={320} shape="wide" priority bare framed={framed} onKind={onKind} logoSide={side === "b" ? "right" : "left"} fluid fluidMax={240} className="photo-blend-sides-m" />
        </div>
      </div>
      {/* The whole side opens that player-season's profile. */}
      <Link href={`/player/${record.player_id}/${record.season}`} className="absolute inset-0 z-[1] focus-visible:outline-offset-[-3px]" aria-label={`Open ${record.player}'s ${record.season_label} season profile`} />
    </div>
  );
}

/** One view strip per selected player, each labelled with his surname (lib/playerViews.ts; existing routes only). */
function CompareViews({ a, b }: { a: PlayerSeasonRecord | null; b: PlayerSeasonRecord | null }) {
  const [idx] = useLoad("index", loadPlayersIndex);
  const latest = (r: PlayerSeasonRecord) => (idx.status === "ready" && idx.data[r.player_id]?.seasons.length ? Math.max(...idx.data[r.player_id].seasons) : r.season);
  const lastOfRec = (r: PlayerSeasonRecord) => surname(r.player);
  const sides = [{ r: a, side: "a" }, { r: b, side: "b" }].filter((x): x is { r: PlayerSeasonRecord; side: string } => x.r != null);
  if (!sides.length) return null;
  const same = sides.length === 2 && lastOfRec(sides[0].r) === lastOfRec(sides[1].r);
  return (
    <div className="mb-4 grid gap-1 sm:grid-cols-2 sm:gap-6" data-compare-views>
      {sides.map(({ r, side }) => (
        <div key={side} className="min-w-0" data-compare-views-side={side}>
          <PlayerViews playerId={r.player_id} name={r.player} season={r.season} latestSeason={latest(r)} current={null} live={process.env.NEXT_PUBLIC_LIVE_ENABLED === "1"} omit={["compare"]} label={`${same ? r.player : lastOfRec(r)}:`} shotsCompare={a && b ? compareContextParam(a, b) : undefined} />
        </div>
      ))}
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<CompareSkeleton message="Loading Compare…" testId="compare-loading-page" />}>
      <ComparePageInner />
    </Suspense>
  );
}
