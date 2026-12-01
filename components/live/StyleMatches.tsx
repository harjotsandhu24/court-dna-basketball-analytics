"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { findPlayerSeason, loadSimilarityPool } from "@/lib/dataLoader";
import { teamColors } from "@/lib/teamColors";
import { teamLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { explainMatch, shortNames } from "@/lib/explain";
import { SIMILARITY_FEATURES } from "@/lib/config";
import type { FeatureVector, SimilarityPoolEntry } from "@/lib/similarity";
import { HISTORY_WINDOWS, closerNow, currentMatches, profileShifts, type HistoryWindow } from "@/lib/style/matching";
import { formatInstantET, formatLeagueDate } from "@/lib/live/dates";
import StatusPanel from "@/components/StatusPanel";
import Explain from "@/components/Explain";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import { PLAIN_FEATURES, STANDING_PLAIN, STYLE_MATCH_PLAIN } from "@/lib/plain";
import type { PlayerStyleSnapshot, StyleMatchState } from "@/lib/style/season";

export type { PlayerStyleSnapshot, StyleMatchState };

interface Props {
  season: number;
  seasonText: string;
  nbaId: string;
  name: string;
  historicalId: string | null;
  state: StyleMatchState;
  /** Extra query string for links (replay mode), e.g. "&season=2026". */
  linkSuffix?: string;
  /** Current team abbreviation, for the player's fallback tile. */
  team?: string | null;
}

const SCALE = 3; // bars show standardized values on a shared -3..+3 scale

export default function StyleMatches(props: Props) {
  const { state } = props;
  return (
    <section aria-labelledby="style-matches" className="border-t border-line pt-8">
      <p className="text-sm text-stone">Historical Style Match · <span className="text-ink-light">Provisional</span></p>
      <h2 id="style-matches" className="masthead font-display mt-1 text-3xl leading-[0.95] text-ink sm:text-4xl">Who in NBA history played like {props.name}?</h2>
      <p className="mt-2 max-w-prose text-sm text-stone">
        His closest statistical matches from 1996-97 to {seasonLabelBefore(props.season)}. The season isn&rsquo;t over, so they can change.
      </p>
      <Explain label="How Style Match works">
        <p>{STYLE_MATCH_PLAIN}</p>
        <p className="mt-2">It&rsquo;s the same model COURT DNA uses for every historical season, unchanged.</p>
      </Explain>
      <div className="mt-5">{state.kind === "open" ? <OpenView {...props} snapshots={state.snapshots} updatedAt={state.updatedAt} /> : <ClosedView {...props} />}</div>
      <p className="mt-6 max-w-prose text-xs leading-relaxed text-stone-light">
        Similar numbers, not identical players: defense beyond steals and blocks and off-ball movement aren&rsquo;t measured.{" "}
        <Link href="/methodology#current-style-match" className="underline underline-offset-2 hover:text-ink">Full method</Link>
      </p>
    </section>
  );
}

function seasonLabelBefore(season: number) {
  return `${season - 2}-${String(season - 1).slice(2)}`;
}

function ClosedView({ state, name }: Props) {
  if (state.kind === "unavailable") {
    return <p className="text-sm text-stone">Style Match data isn&rsquo;t available right now. The rest of this page works as usual.</p>;
  }
  if (state.kind === "open") return null;
  const [g, mp] = state.progress ?? [0, 0];
  const through = state.through ? formatLeagueDate(state.through, { weekday: false }) : null;
  return (
    <div className="max-w-prose rounded-lg border border-line bg-arena-panel/60 p-4" data-testid="style-closed">
      {state.kind === "cohort" ? (
        <>
          <p className="text-lg font-semibold text-ink">Historical matches will appear when enough players qualify.</p>
          <p className="mt-1 text-sm text-stone">A player qualifies after 20 games and 500 minutes. Waiting for {state.minCohort} keeps this season as fair a comparison as past seasons.</p>
          <div className="mt-3" data-testid="style-cohort-progress">
            <div className="flex items-center gap-4">
              <PoolRing value={state.qualifiedNow} max={state.minCohort} />
              <p className="text-sm text-ink-light tabular">
                <span className="font-display block text-4xl leading-none text-ink">{state.qualifiedNow} <span className="text-stone">/ {state.minCohort}</span></span>
                players qualified{through ? <span className="text-stone"> · games through {through}</span> : null}
              </p>
            </div>
            <div className="mt-1 h-2 rounded-full bg-arena-panel-strong" role="progressbar" aria-label="Qualified players" aria-valuemin={0} aria-valuemax={state.minCohort} aria-valuenow={Math.min(state.qualifiedNow, state.minCohort)}>
              <div className="h-full rounded-full bg-court-orange" style={{ width: `${Math.min(100, (state.qualifiedNow / state.minCohort) * 100)}%` }} />
            </div>
            <p className="mt-1 text-xs text-stone-light">Matches turn on by themselves once {state.minCohort} players qualify.</p>
          </div>
        </>
      ) : (
        <p className="text-lg font-semibold text-ink">{name} needs 20 games and 500 minutes for a match.</p>
      )}
      <dl className="mt-3 grid max-w-sm grid-cols-2 gap-3 text-sm">
        <Progress label="Games" value={g} target={20} />
        <Progress label="Minutes" value={mp} target={500} />
      </dl>
      <p className="mt-3 text-xs text-stone-light">Last updated {formatInstantET(state.updatedAt)}</p>
    </div>
  );
}

function Progress({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = Math.min(100, (value / target) * 100);
  return (
    <div>
      <dt className="text-xs text-stone">{label}</dt>
      <dd className="tabular text-ink-light">
        {value.toLocaleString()} <span className="text-stone">of {target}</span>
        <div className="mt-1 h-1.5 rounded-full bg-arena-panel-strong" aria-hidden="true">
          <div className="h-full rounded-full bg-court-orange" style={{ width: `${pct}%` }} />
        </div>
      </dd>
    </div>
  );
}

function OpenView({ season, nbaId, name, historicalId, snapshots, updatedAt, team, linkSuffix = "" }: Props & { snapshots: PlayerStyleSnapshot[]; updatedAt: string }) {
  const [poolState, retry] = useLoad<SimilarityPoolEntry[]>("similarity-pool", loadSimilarityPool);
  const pool = useMemo(() => (poolState.status === "ready" ? poolState.data : []), [poolState]);
  const [win, setWin] = useState<HistoryWindow>("all");
  const [idx, setIdx] = useState(snapshots.length - 1);
  const snap = snapshots[Math.min(idx, snapshots.length - 1)];
  const first = snapshots[0];

  const matches = useMemo(
    () => (pool.length ? currentMatches({ nbaId, name, season, vector: snap.vector, historicalId }, pool, win) : []),
    [pool, nbaId, name, season, snap, historicalId, win],
  );
  const firstMatches = useMemo(
    () => (pool.length && first !== snap ? currentMatches({ nbaId, name, season, vector: first.vector, historicalId }, pool, win, { topN: 1 }) : []),
    [pool, nbaId, name, season, first, snap, historicalId, win],
  );

  const topAt = useCallback(
    (v: FeatureVector) => currentMatches({ nbaId, name, season, vector: v, historicalId }, pool, win, { topN: 1 })[0],
    [pool, nbaId, name, season, historicalId, win],
  );

  if (poolState.status === "error" || poolState.status === "notfound") {
    return <StatusPanel inline tone="error" title="Couldn't load the historical seasons." message="The rest of this page still works." onRetry={retry} />;
  }
  const top = matches[0];
  const asOf = formatLeagueDate(snap.through, { weekday: false });

  return (
    <div>
      <p className="text-sm text-stone tabular" data-testid="style-sample">
        <span className="font-semibold text-ink-light">Provisional</span> · {snap.g} games · {snap.mp.toLocaleString()} minutes · games through {asOf} · vs {snap.qualified} qualified players · updated {formatInstantET(updatedAt)}
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div role="group" aria-label="Historical seasons to search" className="flex flex-wrap gap-1">
          {HISTORY_WINDOWS.map((w) => (
            <button key={w.id} type="button" className="seg" aria-pressed={win === w.id} onClick={() => setWin(w.id)}>
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {snapshots.length > 1 && pool.length > 0 && (
        <MatchTimeline snapshots={snapshots} idx={idx} onSelect={setIdx} topAt={topAt} />
      )}

      {poolState.status !== "ready" ? (
        <div className="mt-6 h-40 animate-pulse rounded-lg bg-arena-panel" role="status" aria-label="Loading historical seasons" />
      ) : !top ? (
        <p className="mt-6 text-sm text-stone">No historical seasons in this window.</p>
      ) : (
        <>
          <Matchup name={name} photoId={historicalId ?? `nba-${nbaId}`} team={team ?? null} season={season} top={top} />
          <p className="mt-2 px-1 text-[11px] text-stone-light">Photos are from each player&rsquo;s playing career (the same team where one is available); the season and team shown come from the data.</p>
          <PrimaryMatch name={name} vector={snap.vector} top={top} compareHref={`/compare/history?a=${nbaId}&b=${top.player_id}_${top.season}&at=${snap.through}${linkSuffix}`} />
          {snapshots.length > 1 && first !== snap && firstMatches[0] && (
            <Evolution name={name} first={first} snap={snap} firstTop={firstMatches[0]} top={top} matches={matches} />
          )}
          <h3 className="mt-8 text-sm font-semibold text-ink-light">Next closest</h3>
          <ol className="mt-2 divide-y divide-line border-y border-line" data-testid="style-list">
            {matches.slice(1).map((m, i) => (
              <li key={`${m.player_id}_${m.season}`} className="ix-row group relative -mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-2.5 text-sm">
                <span className="w-5 text-right text-stone tabular">{i + 2}</span>
                <Link href={`/player/${m.player_id}/${m.season}`} className="ix-hit min-w-0 flex-1 truncate text-ink-light group-hover:text-ink">
                  {m.player} <span className="text-stone">{m.season_label}</span>
                </Link>
                <Link href={`/compare/history?a=${nbaId}&b=${m.player_id}_${m.season}&at=${snap.through}${linkSuffix}`} className="ix-above link-accent hidden text-xs sm:inline">
                  Compare
                </Link>
                <span className="font-display w-9 text-right text-lg text-court-orange-bright tabular">{Math.round(m.similarity)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function PrimaryMatch({ name, vector, top, compareHref }: { name: string; vector: FeatureVector; top: ReturnType<typeof currentMatches>[number]; compareHref: string }) {
  const [sa, sb] = shortNames(name, top.player);
  const { similarities, differences } = explainMatch(sa, vector, sb, top.vector);
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" data-testid="style-top">
      <div key={`${top.player_id}_${top.season}`} className="arrive" aria-live="polite">
        <p className="text-sm font-semibold text-ink">Why they match</p>
        <p className="mt-1 text-sm text-stone">{top.player} {top.season_label} · {top.archetype}</p>
        <ul className="mt-4 space-y-1 text-sm text-ink-light">
          {similarities.slice(0, 2).map((s) => <li key={s}><span aria-hidden="true" className="mr-2 text-stone">✓</span>{s}</li>)}
          {differences.slice(0, 2).map((d) => <li key={d}><span aria-hidden="true" className="mr-2 text-stone">↔</span>{d}</li>)}
        </ul>
        <div className="mt-4 flex flex-wrap gap-x-5 text-sm">
          <Link href={`/player/${top.player_id}/${top.season}`} className="link-accent inline-flex min-h-11 items-center">{top.player}&rsquo;s {top.season_label} profile</Link>
          <Link href={compareHref} className="link-accent inline-flex min-h-11 items-center">Compare side by side <span aria-hidden="true" className="ml-1">→</span></Link>
        </div>
      </div>
      <FeatureBars a={vector} b={top.vector} aLabel={name} bLabel={`${top.player} ${top.season_label}`} />
    </div>
  );
}

/** Both players' standardized values on one shared scale; widths animate when the match or snapshot changes. */
export function FeatureBars({ a, b, aLabel, bLabel }: { a: FeatureVector; b: FeatureVector; aLabel: string; bLabel: string }) {
  return (
    <figure>
      <figcaption className="mb-2 flex flex-wrap gap-x-4 text-xs text-stone">
        <span><span aria-hidden="true" className="mr-1 inline-block h-2 w-3 rounded-sm bg-court-orange-bright align-middle" />{aLabel}</span>
        <span><span aria-hidden="true" className="compare-bar-b mr-1 inline-block h-2 w-3 rounded-sm align-middle" />{bLabel}</span>
        <span>{STANDING_PLAIN}</span>
      </figcaption>
      <ul className="space-y-2">
        {SIMILARITY_FEATURES.map((f) => (
          <li key={f} className="grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)] items-center gap-3 text-xs">
            <span className="truncate text-stone" title={`${PLAIN_FEATURES[f].stat}: ${PLAIN_FEATURES[f].plain}`}>{PLAIN_FEATURES[f].name}</span>
            <span className="space-y-0.5" aria-label={`${PLAIN_FEATURES[f].name} (${PLAIN_FEATURES[f].stat}): ${fmtZ(a[f])} vs ${fmtZ(b[f])}`}>
              <Bar v={a[f]} className="bg-court-orange-bright" />
              <Bar v={b[f]} className="compare-bar-b" />
            </span>
          </li>
        ))}
      </ul>
      <Explain label="What these stats mean" className="mt-2">
        <dl className="space-y-1.5">
          {SIMILARITY_FEATURES.map((f) => (
            <div key={f}><dt className="inline font-medium text-ink-light">{PLAIN_FEATURES[f].name}</dt> <dd className="inline">{PLAIN_FEATURES[f].plain} <span className="text-stone-light">({PLAIN_FEATURES[f].stat}: {PLAIN_FEATURES[f].precise})</span></dd></div>
          ))}
        </dl>
      </Explain>
    </figure>
  );
}

function fmtZ(v: number | null | undefined) {
  return v == null ? "unavailable" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`;
}

function Bar({ v, className }: { v: number | null | undefined; className: string }) {
  const c = Math.max(-SCALE, Math.min(SCALE, v ?? 0));
  const w = (Math.abs(c) / SCALE) * 50;
  return (
    <span className="relative block h-2 rounded-full bg-arena-panel-strong" aria-hidden="true">
      <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
      <motion.span
        className={`absolute inset-y-0 rounded-full ${className}`}
        initial={false}
        animate={{ left: c >= 0 ? "50%" : `${50 - w}%`, width: `${w}%` }}
        transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }}
      />
    </span>
  );
}

function Evolution({ name, first, snap, firstTop, top, matches }: { name: string; first: PlayerStyleSnapshot; snap: PlayerStyleSnapshot; firstTop: ReturnType<typeof currentMatches>[number]; top: ReturnType<typeof currentMatches>[number]; matches: ReturnType<typeof currentMatches> }) {
  const shifts = profileShifts(first.vector, snap.vector);
  const riser = closerNow(first.vector, snap.vector, matches.slice(0, 5));
  const same = firstTop.player_id === top.player_id && firstTop.season === top.season;
  const d0 = formatLeagueDate(first.through, { weekday: false });
  return (
    <div className="mt-8 rounded-lg border border-line p-4" data-testid="style-evolution">
      <h3 className="text-sm font-semibold text-ink-light">Since {d0}</h3>
      <p className="mt-1 text-sm text-ink-light">
        {same ? (
          <>{firstTop.player} {firstTop.season_label} was also the closest match on {d0} ({Math.round(firstTop.similarity)} then, {Math.round(top.similarity)} now).</>
        ) : (
          <>On {d0} the closest match was {firstTop.player} {firstTop.season_label} ({Math.round(firstTop.similarity)}). Now it&rsquo;s {top.player} {top.season_label}.</>
        )}
        {riser && !(riser.match.player_id === firstTop.player_id && riser.match.season === firstTop.season) && (
          <> {riser.match.player} {riser.match.season_label} became closer: {Math.round(riser.before)} → {Math.round(riser.before + riser.delta)}.</>
        )}
      </p>
      {shifts.length > 0 && (
        <p className="mt-2 text-xs text-stone">
          Biggest changes in {name}&rsquo;s profile:{" "}
          {shifts.map((s, i) => (
            <span key={s.feature}>
              {i > 0 && ", "}
              {s.label.toLowerCase()} {s.dz > 0 ? "up" : "down"} {Math.abs(s.dz).toFixed(1)}
            </span>
          ))}{" "}
          (standard deviations within the season).
        </p>
      )}
    </div>
  );
}

/**
 * DNA Timeline for historical matches: one stop per dated snapshot since the qualifying threshold was reached,
 * showing that date's closest historical season. Arrow keys move between stops; the selected stop drives the
 * rest of the section (identity and score switch immediately, bars animate).
 */
function MatchTimeline({ snapshots, idx, onSelect, topAt }: { snapshots: PlayerStyleSnapshot[]; idx: number; onSelect: (i: number) => void; topAt: (v: FeatureVector) => ReturnType<typeof currentMatches>[number] | undefined }) {
  const tops = useMemo(() => snapshots.map((s) => topAt(s.vector)), [snapshots, topAt]);
  const listRef = useRef<HTMLOListElement>(null);
  // Keep the selected stop in view (the latest is selected first and may sit off to the right).
  useEffect(() => {
    const el = listRef.current?.querySelectorAll("button")[idx] as HTMLElement | undefined;
    const list = listRef.current;
    if (!el || !list) return;
    // Position from the rendered boxes (each stop sits in its own positioned item, so offsetLeft is not the row's).
    const center = () => {
      const lr = list.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      list.scrollTo({ left: Math.max(0, list.scrollLeft + (er.left - lr.left) - lr.width / 2 + er.width / 2), behavior: "auto" });
    };
    center();
    // Again after layout settles (fonts and the match chips above can change the row's width on first paint).
    const raf = requestAnimationFrame(center);
    const t = window.setTimeout(center, 300);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [idx, tops]);
  const onKey = (e: React.KeyboardEvent) => {
    const buttons = [...e.currentTarget.querySelectorAll("button")];
    const at = Math.max(0, buttons.indexOf(e.target as HTMLButtonElement));
    const next = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? snapshots.length - 1 : null;
    if (next == null) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(snapshots.length - 1, next));
    onSelect(i);
    buttons[i]?.focus();
  };
  return (
    <div className="mt-5" data-testid="style-timeline">
      <p className="text-xs text-stone">His closest match, week by week since matches opened</p>
      {/* The story in one line: each stretch of weeks with the same closest match. Choosing one jumps to its first week. */}
      {(() => {
        const eras: { start: number; end: number; t: NonNullable<(typeof tops)[number]> }[] = [];
        tops.forEach((t, i) => {
          if (!t) return;
          const last = eras[eras.length - 1];
          if (last && last.end === i - 1 && last.t.player_id === t.player_id && last.t.season === t.season) last.end = i;
          else eras.push({ start: i, end: i, t });
        });
        return (
          <ol className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-2 text-sm" aria-label="Closest match over time">
            {eras.map((e, k) => {
              const on = idx >= e.start && idx <= e.end;
              return (
                <li key={e.start} className="flex items-center gap-1">
                  {k > 0 && <span aria-hidden="true" className="px-0.5 text-stone">→</span>}
                  <button
                    type="button"
                    onClick={() => onSelect(on ? idx : e.end)}
                    className={`min-h-9 rounded-full px-3 transition-colors ${on ? "bg-court-orange/15 text-ink ring-1 ring-court-orange" : "bg-arena-panel text-ink-light hover:text-ink"}`}
                  >
                    {e.t.player} {e.t.season_label}
                    <span className="ml-1.5 text-xs text-stone tabular">{e.start === e.end ? formatLeagueDate(snapshots[e.start].through, { weekday: false }) : `${formatLeagueDate(snapshots[e.start].through, { weekday: false })}–${formatLeagueDate(snapshots[e.end].through, { weekday: false })}`}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        );
      })()}
      <ol ref={listRef} aria-label="Style Match snapshots" onKeyDown={onKey} className="mt-3 flex gap-0 overflow-x-auto pb-1">
        {snapshots.map((s, i) => {
          const t = tops[i];
          const changed = i > 0 && t && tops[i - 1] && (t.player_id !== tops[i - 1]!.player_id || t.season !== tops[i - 1]!.season);
          const dated = i === idx || i === 0 || i === snapshots.length - 1 || changed;
          return (
            <li key={s.id} className="relative">
              <span aria-hidden="true" className={`absolute top-[21px] h-px bg-line-strong ${i === 0 ? "left-1/2 right-0" : i === snapshots.length - 1 ? "left-0 right-1/2" : "left-0 right-0"}`} />
              <button type="button" tabIndex={i === idx ? 0 : -1} onClick={() => onSelect(i)} aria-pressed={i === idx} aria-label={`${formatLeagueDate(s.through, { weekday: false })}: ${t ? `${t.player} ${t.season_label}, ${Math.round(t.similarity)}` : "no match"}`} className="group relative flex min-h-11 min-w-[3rem] flex-col items-center rounded-xl px-1 pb-1 text-center focus-visible:outline-2 focus-visible:outline-court-orange">
                <span aria-hidden="true" className={`relative z-10 my-[15px] rounded-full border-2 transition-transform duration-150 ${i === idx ? "h-3.5 w-3.5 scale-125 border-court-orange-bright bg-court-orange-bright" : changed ? "h-3 w-3 border-court-orange-bright bg-arena-bg" : "h-2.5 w-2.5 border-line-strong bg-arena-bg group-hover:border-stone"}`} />
                <span aria-hidden="true" className={`whitespace-nowrap text-[11px] tabular ${i === idx ? "font-semibold text-ink" : "text-stone"} ${dated ? "" : "invisible"}`}>{formatLeagueDate(s.through, { weekday: false })}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {(() => {
        const t = tops[idx];
        const p = idx > 0 ? tops[idx - 1] : undefined;
        if (!t) return null;
        const moved = p && (p.player_id !== t.player_id || p.season !== t.season);
        return (
          <p className="mt-1 text-sm text-ink-light" aria-live="polite">
            <span className="text-stone">{formatLeagueDate(snapshots[idx].through, { weekday: false })}:</span> {t.player} {t.season_label}, {Math.round(t.similarity)}.{" "}
            {p ? (moved ? <>New closest match (was {p.player} {p.season_label}).</> : <>Same as the week before ({Math.round(p.similarity)} then).</>) : <>The first week matches opened.</>}
          </p>
        );
      })()}
    </div>
  );
}

/** The historical season's team, looked up from its own season file (the match pool doesn't carry teams). */
function useSeasonTeam(playerId: string, season: number): string | null {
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

/** The discovery moment: the current player and his closest historical season, face to face, with the score. */
function Matchup({ name, photoId, team, season, top }: { name: string; photoId: string; team: string | null; season: number; top: ReturnType<typeof currentMatches>[number] }) {
  const histTeam = useSeasonTeam(top.player_id, top.season);
  const side = (tc: string | null, right: boolean) => ({ background: `linear-gradient(${right ? "270deg" : "90deg"}, color-mix(in srgb, ${teamColors(tc)[0]} 46%, transparent) 0%, color-mix(in srgb, ${teamColors(tc)[0]} 26%, transparent) 55%, transparent 100%)` });
  return (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch overflow-hidden rounded-3xl bg-arena-panel/70" data-testid="style-matchup">
      <div className="flex min-w-0 flex-col justify-end" style={side(team, false)}>
        <div className="flex min-w-0 flex-col items-start gap-2 px-3 pt-4 xl:flex-row xl:items-end xl:gap-0 xl:px-0 xl:pt-0">
          <div className="order-2 min-w-0 pb-4 xl:order-none xl:flex-1 xl:self-center xl:pb-6 xl:pl-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">This season</p>
            <p className="masthead font-display mt-1 text-xl leading-[0.92] text-court-orange-bright sm:text-4xl xl:text-ink">{name}</p>
            <p className="mt-1.5 text-xs text-ink-light sm:text-sm">{season - 1}-{String(season).slice(2)}{team ? ` · ${team}` : ""} · Provisional</p>
          </div>
          <div className="stand order-1 xl:order-none"><ResponsivePhoto playerId={photoId} name={name} team={team} mobile={128} desktop={260} shape="wide" bare /></div>
        </div>
      </div>
      <div className="flex items-center px-1 py-4 sm:px-4">
        <div key={`${top.player_id}_${top.season}`} className="score-ring arrive h-[5.25rem] w-[5.25rem] sm:h-36 sm:w-36" role="img" aria-label={`Style Match ${Math.round(top.similarity)} out of 100`}>
          <span className="font-display text-4xl leading-none text-ink tabular sm:text-7xl">{Math.round(top.similarity)}</span>
          <span className="text-[10px] text-stone-light sm:text-xs">Style Match</span>
        </div>
      </div>
      <div key={`p-${top.player_id}_${top.season}`} className="arrive flex min-w-0 flex-col justify-end" style={side(histTeam, true)}>
        <div className="flex min-w-0 flex-col items-end gap-2 px-3 pt-4 text-right xl:flex-row-reverse xl:items-end xl:gap-0 xl:px-0 xl:pt-0">
          <div className="order-2 min-w-0 pb-4 xl:order-none xl:flex-1 xl:self-center xl:pb-6 xl:pr-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Closest in history</p>
            <p className="masthead font-display mt-1 text-xl leading-[0.92] text-[var(--series-b)] sm:text-4xl xl:text-ink">{top.player}</p>
            <p className="mt-1.5 text-xs text-ink-light sm:text-sm"><span className="tabular">{top.season_label}</span>{histTeam ? ` · ${teamLabel(histTeam)}` : ""}</p>
          </div>
          <div className="stand order-1 xl:order-none"><ResponsivePhoto playerId={top.player_id} name={top.player} team={histTeam} mobile={128} desktop={260} shape="wide" bare /></div>
        </div>
      </div>
    </div>
  );
}

/** Qualified pool as a ring that fills toward the threshold; the number beside it is the exact count. */
function PoolRing({ value, max }: { value: number; max: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, value / max);
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-arena-panel-strong, #232833)" strokeWidth="8" />
      <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-court-orange, #f36c21)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />
    </svg>
  );
}
