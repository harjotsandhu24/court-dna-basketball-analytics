"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import CourtPrint from "@/components/CourtPrint";
import ShotDna from "@/components/ShotDna";
import LimitationsNote from "@/components/LimitationsNote";
import PlayerAutocomplete, { type PlayerAutocompleteSelection } from "@/components/PlayerAutocomplete";
import { findPlayerSeason, loadPlayersIndex } from "@/lib/dataLoader";
import { SMALL_SAMPLE_LABEL } from "@/lib/lineup";
import { isSamePlayerSeason, parsePlayerSeasonKey, playerSeasonKey, similarityIndex } from "@/lib/similarity";
import { explainMatch } from "@/lib/explain";
import { TRAIT_DIMENSIONS, seasonLabel } from "@/lib/config";
import { DIMENSION_DISPLAY_LABEL } from "@/lib/courtPrint";
import type { PlayerSeasonRecord } from "@/lib/types";
import { fmt1, teamLabel } from "@/lib/format";
import StatusPanel from "@/components/StatusPanel";
import { useLoad } from "@/lib/useLoad";
import { DataError, type LoadState } from "@/lib/loadState";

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
}: {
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
        const seasons = idx[sel.id]?.seasons ?? [sel.season];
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
        <PlayerAutocomplete onSelect={handleSelect} seasonPool="all" label={placeholder} placeholder={placeholder} autoFocus />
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
}: {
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
    return (
      <div data-testid={testId}>
        <p className="text-eyebrow mb-2">{label}</p>
        <div className="flex items-center justify-between rounded-md border border-line-strong bg-arena-panel px-4 py-3">
          <span className="text-sm font-medium text-ink-light">{state.data.player} · {state.data.season_label}</span>
          <button type="button" onClick={onClear} className="tap-target-44 text-xs text-stone-light hover:text-court-orange-bright">Change</button>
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
    <div data-testid={testId}>
      <p className="text-eyebrow mb-2">{label} — search to choose</p>
      {parsed && state.status === "notfound" && (
        <div className="mb-3"><StatusPanel inline tone="notfound" title={`That ${label.toLowerCase()} isn't available.`} message="Choose a different player or season." testId={`${testId}-notfound`} /></div>
      )}
      <SlotPicker placeholder={placeholder} confirmLabel={confirmLabel} blockedKey={blockedKey} onConfirm={onPick} />
    </div>
  );
}

function CompareSkeleton() {
  return (
    <div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8" data-testid="compare-loading" role="status" aria-label="Loading comparison">
      <div className="mb-8 h-10 w-64 animate-pulse rounded bg-arena-panel" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div className="h-28 animate-pulse rounded-lg bg-arena-panel" />
        <div className="mx-auto h-28 w-28 animate-pulse rounded-full bg-arena-panel" />
        <div className="h-28 animate-pulse rounded-lg bg-arena-panel" />
      </div>
      <div className="mt-10 grid grid-cols-1 gap-6 border-t border-line pt-10 lg:grid-cols-2">
        <div className="mx-auto h-[300px] w-full max-w-[300px] animate-pulse rounded-lg bg-arena-panel" />
        <div className="mx-auto h-[300px] w-full max-w-[300px] animate-pulse rounded-lg bg-arena-panel" />
      </div>
      <div className="mt-10 h-72 animate-pulse rounded-lg bg-arena-panel" />
    </div>
  );
}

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

  if (!a || !b || duplicate) {
    const bothLoading = !duplicate && pa && pb && [sideA.state.status, sideB.state.status].every((x) => x === "loading" || x === "ready");
    if (bothLoading) return <CompareSkeleton />;

    // The valid side is kept in the link whichever side is replaced.
    const keepA = pa && sideA.state.status === "ready" ? aSlug : null;
    const keepB = pb && sideB.state.status === "ready" && !duplicate ? bSlug : null;
    const go = (na: string | null, nb: string | null) => {
      const q = [na ? `a=${na}` : null, nb ? `b=${nb}` : null].filter(Boolean).join("&");
      router.push(q ? `/compare?${q}` : "/compare");
    };
    const effB: Side = duplicate ? { ...sideB, parsed: null } : sideB;

    return (
      <div className="mx-auto max-w-2xl px-5 py-20 md:px-8">
        <h1 className="font-display text-4xl text-ink mb-2 text-center">Compare Players</h1>
        <p className="mb-8 text-center text-stone">Pick two player-seasons to compare side by side.</p>

        {duplicate && (
          <p role="status" className="mb-5 rounded-md border border-line-strong bg-arena-panel px-4 py-3 text-sm text-ink-light">
            Player 2 is the same player-season as Player 1. Choose a different season or player.
          </p>
        )}

        <div className="flex flex-col gap-5">
          <SlotView
            label="Player 1"
            slug={aSlug}
            side={sideA}
            invalidMessage="The first player-season in that link isn't valid."
            blockedKey={keepB ?? undefined}
            placeholder="Search for the first player…"
            confirmLabel={keepB ? "Compare" : "Select"}
            onPick={(id, season) => go(playerSeasonKey(id, season), keepB)}
            onClear={() => go(null, keepB)}
          />
          <SlotView
            label="Player 2"
            slug={duplicate ? null : bSlug}
            side={effB}
            invalidMessage="The second player-season in that link isn't valid."
            blockedKey={keepA ?? undefined}
            placeholder="Search for the second player…"
            confirmLabel="Compare"
            onPick={(id, season) => go(keepA ?? aSlug, playerSeasonKey(id, season))}
            onClear={() => go(keepA, null)}
          />
          {!keepA && !keepB && (
            <p className="text-sm text-stone">
              Example:{" "}
              <a href="/compare?a=jamesle01_2009&b=wadedw01_2009" className="link-accent">LeBron James 2008-09 vs Dwyane Wade 2008-09</a>
            </p>
          )}
          <p className="text-xs text-stone-light">
            Small-sample seasons are included and labelled. Tip: open any player&rsquo;s Similar Players list and click a card to jump straight into a comparison.
          </p>
        </div>
      </div>
    );
  }

  const sim = similarityIndex(a.vector, b.vector);
  const { similarities, differences } = explainMatch(a.player, a.vector, b.player, b.vector);

  function swap() {
    router.push(`/compare?a=${bSlug}&b=${aSlug}`);
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display text-4xl text-ink">Compare Players</h1>
        <button onClick={swap} className="btn btn-secondary min-h-11 self-start px-4 py-2 text-sm sm:self-auto">Swap sides ⇄</button>
      </div>

      {/* Split header: both identities stay side by side at every width */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
        <PlayerHeader record={a} align="left" />
        <div className="flex flex-col items-center justify-center py-2 sm:py-4">
          <div key={`${aSlug}|${bSlug}`} className="score-ring arrive h-24 w-24 sm:h-36 sm:w-36" aria-label={`Style Match ${Math.round(sim)} out of 100`}>
            <div className="font-display text-5xl leading-none text-court-orange-bright tabular sm:text-7xl">{Math.round(sim)}</div>
            <div className="mt-1 text-[10px] tracking-wide text-stone-light sm:text-xs">Style Match</div>
          </div>
          <p className="mt-3 hidden max-w-[200px] text-center text-xs text-stone-light sm:block">
            Out of 100. Higher means more alike; 100 would be identical numbers.
          </p>
        </div>
        <PlayerHeader record={b} align="right" />
      </div>

      {/* Pinned identities while scrolling on phones (the split header scrolls away) */}
      <div className="sticky top-[4.25rem] z-10 -mx-5 mt-6 grid grid-cols-2 gap-3 border-y border-line bg-arena-bg/95 px-5 py-2 text-sm backdrop-blur lg:hidden" aria-hidden="true">
        <span className="truncate font-semibold text-court-orange-bright">■ {a.player} <span className="font-normal text-stone">{a.season_label}</span></span>
        <span className="truncate text-right font-semibold text-[var(--series-b)]">{b.player} <span className="font-normal text-stone">{b.season_label}</span> ▨</span>
      </div>

      {/* Similarities / differences */}
      <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-lg font-semibold text-ink">Where they match</h3>
          <ul className="divide-y divide-line border-y border-line text-sm text-ink-light">
            {similarities.map((s, i) => <li key={i} className="py-2.5"><span aria-hidden="true" className="mr-2 text-stone">✓</span>{s}</li>)}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-lg font-semibold text-ink">Where they separate</h3>
          <ul className="divide-y divide-line border-y border-line text-sm text-ink-light">
            {differences.map((d, i) => <li key={i} className="py-2.5"><span aria-hidden="true" className="mr-2 text-stone">↔</span>{d}</li>)}
          </ul>
        </div>
      </div>

      {/* Trait comparison bars */}
      <div className="mt-10 rounded-3xl border border-line bg-arena-panel/50 p-5 sm:p-8">
        <h2 className="font-display mb-1 text-3xl text-ink">How their styles compare</h2>
        <p className="mb-6 text-sm text-stone">Each bar ranks the player against everyone from his own season, from 0 to 100 (50 is average). <span className="text-court-orange-bright">■ {a.player}</span> on the left, <span className="text-[var(--series-b)]">▨ {b.player}</span> on the right.</p>
        <div className="flex flex-col gap-4">
          {TRAIT_DIMENSIONS.map((dim) => {
            const aRaw = a.traits[dim];
            const bRaw = b.traits[dim];
            const av = aRaw == null ? 0 : Math.max(0, Math.min(100, aRaw));
            const bv = bRaw == null ? 0 : Math.max(0, Math.min(100, bRaw));
            return (
              <div key={dim}>
                <div className="mb-1.5 flex items-center justify-between text-sm text-stone">
                  <span className="tabular">{aRaw == null ? "Unavailable" : Math.round(av)}</span>
                  <span>{DIMENSION_DISPLAY_LABEL[dim]}</span>
                  <span className="tabular">{bRaw == null ? "Unavailable" : Math.round(bv)}</span>
                </div>
                <div className="flex h-4 w-full gap-1">
                  <div className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-arena-panel-strong">
                    <motion.div
                      className="h-full bg-court-orange-bright"
                      initial={false}
                      animate={{ width: `${av}%` }}
                      transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }}
                    />
                  </div>
                  <div className="flex-1 overflow-hidden rounded-r-full bg-arena-panel-strong">
                    <motion.div
                      className="compare-bar-b h-full"
                      initial={false}
                      animate={{ width: `${bv}%` }}
                      transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Court Prints: the same ranks as a shape, kept as a secondary view */}
      <h2 className="mt-12 text-lg font-semibold text-ink">Style shapes</h2>
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex justify-center"><CourtPrint traits={a.traits} posGroup={a.pos_group} archetype={a.archetype} size={200} showLegend /></div>
        <div className="flex justify-center"><CourtPrint traits={b.traits} posGroup={b.pos_group} archetype={b.archetype} size={200} showLegend /></div>
      </div>

      {/* Shot DNA comparison: two courts side by side on desktop, one court with an A/B switch on smaller screens */}
      <CourtPair a={a} b={b} />

      <LimitationsNote className="mt-6" />

      {/* Raw stats table */}
      <div className="mt-10 border-t border-line pt-10">
        <h3 className="font-display text-xl text-ink mb-4">Basic Stats</h3>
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
        <div className={side === "a" ? "" : "hidden lg:block"}><ShotDna data={a.shot_dna} season={a.season} playerId={a.player_id} /></div>
        <div className={side === "b" ? "" : "hidden lg:block"}><ShotDna data={b.shot_dna} season={b.season} playerId={b.player_id} /></div>
      </div>
    </div>
  );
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

function PlayerHeader({ record, align }: { record: PlayerSeasonRecord; align: "left" | "right" }) {
  // Centered when the grid is stacked to one column on mobile; only
  // actually left/right-aligned once the sm:+ three-column split layout
  // kicks in (see the grid className below) -- previously these stayed
  // left/right-aligned even while stacked, which read oddly on phones.
  const alignClasses = align === "right" ? "items-end text-right" : "items-start text-left";
  return (
    <div className={`flex min-w-0 flex-col ${alignClasses} gap-2`}>
      <ResponsivePhoto playerId={record.player_id} name={record.player} team={record.team} mobile={84} desktop={176} priority />
      <h2 className={`font-display text-2xl leading-[0.95] sm:text-5xl ${align === "left" ? "text-court-orange-bright sm:text-ink" : "text-[var(--series-b)] sm:text-ink"}`}>{record.player}</h2>
      <p className="text-xs text-stone sm:text-base">{record.season_label} · {teamLabel(record.team)} · {record.pos}</p>
      <p className="text-xs font-medium text-ink-light">{record.archetype}</p>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1400px] px-5 py-20 md:px-8 text-stone">Loading…</div>}>
      <ComparePageInner />
    </Suspense>
  );
}
