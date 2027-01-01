"use client";

import Link from "@/components/AppLink";
import { SEASON_MAX } from "@/lib/config";
import { useRouter } from "next/navigation";
import { useCallback, useId, useState } from "react";
import { usePairSelection, type Pair } from "@/lib/usePairSelection";
import { METRIC_BY_KEY, formatMetric, metricOver, type MetricKey } from "@/lib/live/metrics";
import { WINDOWS, type WindowKey } from "@/lib/live/derive";
import { formatLeagueDate } from "@/lib/live/dates";
import type { PlayerGameLine } from "@/lib/live/types";

export interface ComparePlayer {
  id: string;
  name: string;
  team: string;
  lines: PlayerGameLine[];
  historicalId: string | null;
}

interface Option {
  id: string;
  name: string;
  team: string;
  games: number;
}

const ROWS: MetricKey[] = ["pts", "reb", "ast", "tov", "min", "ts_pct", "efg_pct", "fg_pct", "fg3a", "fg3a_rate", "fta_rate", "stl", "blk"];

/**
 * Side-by-side current-season comparison. Both names stay pinned above the rows; each metric row draws both
 * players on ONE shared scale (orange solid = A, blue striped = B, with names in the row), and bars move
 * between positions in 220 ms when players or windows change (instant with reduced motion).
 */
export default function CurrentCompare({ options, a, b }: { options: Option[]; a: ComparePlayer | null; b: ComparePlayer | null }) {
  const router = useRouter();
  const [win, setWin] = useState<WindowKey>("season");
  // Each pick builds on the latest requested pair, not the last rendered one (rapid A-then-B picks kept both; Dec 8 2026).
  const navigate = useCallback((p: Pair) => {
    const q = new URLSearchParams();
    if (p.a) q.set("a", p.a);
    if (p.b) q.set("b", p.b);
    router.push(`/compare/current${q.size ? `?${q}` : ""}`, { scroll: false });
  }, [router]);
  const { pair, set } = usePairSelection({ a: a?.id ?? null, b: b?.id ?? null }, navigate);
  // A side picked but not loaded yet shows its name straight away (from the options list).
  const shown = (id: string | null, loaded: ComparePlayer | null) => (id && loaded?.id === id ? loaded : id ? options.find((o) => o.id === id) ?? null : null);
  const n = WINDOWS.find((w) => w.key === win)!.n;
  const slice = (p: ComparePlayer | null) => (p ? (n == null ? p.lines : p.lines.slice(-n)) : []);
  const la = slice(a);
  const lb = slice(b);

  return (
    <div>
      <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <PlayerPicker label="Player A" options={options} value={shown(pair.a, a)} onPick={(id) => set({ a: id })} tone="a" />
        <button type="button" onClick={() => set((p) => ({ a: p.b, b: p.a }))} disabled={!pair.a && !pair.b} className="seg justify-self-center disabled:opacity-40" aria-label="Swap players">
          <span aria-hidden="true">⇄</span><span className="ml-1">Swap</span>
        </button>
        <PlayerPicker label="Player B" options={options} value={shown(pair.b, b)} onPick={(id) => set({ b: id })} tone="b" />
      </div>

      {!a || !b ? (
        <div className="mt-8 border-y border-line py-6 text-sm text-stone">
          <p>Pick two players to compare their season, or their last 5, 10 or 20 games, on the same metrics.</p>
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Window" className="flex flex-wrap gap-1">
              {WINDOWS.map((o) => <button key={o.key} type="button" className="seg" aria-pressed={win === o.key} onClick={() => setWin(o.key)}>{o.label}</button>)}
            </div>
            <p className="text-xs text-stone">
              {sampleText(a, la)} · {sampleText(b, lb)}
            </p>
          </div>

          {/* pinned identities */}
          <div className="sticky top-[4.25rem] z-10 mt-4 grid grid-cols-[1fr_1fr] gap-4 border-b border-line bg-arena-bg/95 py-2 text-sm backdrop-blur sm:grid-cols-[10rem_1fr_1fr]">
            <span className="hidden text-stone sm:block">Metric</span>
            <span className="truncate font-semibold text-court-orange-bright"><span aria-hidden="true">■ </span>{a.name}</span>
            <span className="truncate font-semibold text-[var(--series-b)]"><span aria-hidden="true">▨ </span>{b.name}</span>
          </div>

          <ul className="divide-y divide-line">
            {ROWS.map((k) => (
              <MetricRow key={k} k={k} a={metricOver(k, la)} b={metricOver(k, lb)} nameA={a.name} nameB={b.name} />
            ))}
          </ul>
          <p className="mt-3 text-xs text-stone-light">Rates are computed from each player&rsquo;s summed totals in the window. A dash means the value can&rsquo;t be computed (no attempts). Bars in a row share one scale that starts at zero.</p>

          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {[a, b].map((p) => (
              <span key={p.id} className="flex flex-wrap gap-x-4">
                <Link href={`/players/${p.id}/current`} className="link-accent inline-flex min-h-11 items-center">{p.name}: evolution <span aria-hidden="true" className="ml-1">→</span></Link>
                {p.historicalId && <Link href={`/career/${p.historicalId}?season=${SEASON_MAX + 1}`} className="link-quiet inline-flex min-h-11 items-center">Historical profile <span aria-hidden="true" className="ml-1">→</span></Link>}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function sampleText(p: ComparePlayer, lines: PlayerGameLine[]): string {
  if (!lines.length) return `${p.name}: no games`;
  return `${p.name}: ${lines.length} games, ${formatLeagueDate(lines[0].date, { weekday: false })}–${formatLeagueDate(lines[lines.length - 1].date, { weekday: false })}`;
}

function MetricRow({ k, a, b, nameA, nameB }: { k: MetricKey; a: number | null; b: number | null; nameA: string; nameB: string }) {
  const def = METRIC_BY_KEY[k];
  const max = Math.max(a ?? 0, b ?? 0, def.percent ? 0.0001 : 0.1);
  const pa = a == null ? 0 : a / max;
  const pb = b == null ? 0 : b / max;
  return (
    <li className="grid grid-cols-[1fr_1fr] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[10rem_1fr_1fr]">
      <span className="col-span-2 text-sm text-ink-light sm:col-span-1">
        {def.label} <span className="text-xs text-stone">{def.short}</span>
      </span>
      <Bar value={formatMetric(k, a)} pct={pa} tone="a" label={`${nameA}: ${formatMetric(k, a)}`} />
      <Bar value={formatMetric(k, b)} pct={pb} tone="b" label={`${nameB}: ${formatMetric(k, b)}`} />
    </li>
  );
}

function Bar({ value, pct, tone, label }: { value: string; pct: number; tone: "a" | "b"; label: string }) {
  return (
    <div className="flex items-center gap-2" aria-label={label} role="img">
      <span className="w-14 shrink-0 text-right text-sm tabular text-ink">{value}</span>
      <span className="relative h-2.5 flex-1 overflow-hidden rounded-sm bg-arena-panel">
        <span
          className={`compare-bar absolute inset-y-0 left-0 w-full origin-left ${tone === "a" ? "bg-court-orange-bright" : "compare-bar-b"}`}
          style={{ transform: `scaleX(${pct})` }}
        />
      </span>
    </div>
  );
}

function PlayerPicker({ label, options, value, onPick, tone }: { label: string; options: Option[]; value: { name: string; team: string } | null; onPick: (id: string) => void; tone: "a" | "b" }) {
  const id = useId();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const commit = (v: string) => {
    const q = v.trim().toLowerCase();
    if (!q) return;
    // exact name first, then a unique prefix; never guess between several matches
    const exact = options.filter((o) => o.name.toLowerCase() === q || `${o.name} (${o.team})`.toLowerCase() === q);
    const prefix = options.filter((o) => o.name.toLowerCase().startsWith(q));
    const pick = exact.length === 1 ? exact[0] : prefix.length === 1 ? prefix[0] : null;
    if (pick) {
      setMsg(null);
      setText("");
      onPick(pick.id);
    } else setMsg(prefix.length > 1 ? `${prefix.length} players match. Keep typing or choose from the list.` : "No current player matches that name.");
  };
  return (
    <div>
      <label htmlFor={id} className={`block text-sm font-medium ${tone === "a" ? "text-court-orange-bright" : "text-[var(--series-b)]"}`}>{label}</label>
      <p className="truncate text-lg text-ink" data-picked={tone}>{value ? `${value.name} · ${value.team}` : "Not selected"}</p>
      <div className="mt-1 flex gap-2">
        <input
          id={id}
          list={`${id}-list`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setMsg(null);
            if (options.some((o) => `${o.name} (${o.team})` === e.target.value)) commit(e.target.value);
          }}
          onKeyDown={(e) => e.key === "Enter" && commit(text)}
          placeholder="Type a current player"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-arena-panel px-3 text-ink placeholder:text-stone-light"
          autoComplete="off"
        />
        {text && <button type="button" className="seg" onClick={() => { setText(""); setMsg(null); }} aria-label={`Clear ${label} search`}>Clear</button>}
      </div>
      <datalist id={`${id}-list`}>
        {options.map((o) => <option key={o.id} value={`${o.name} (${o.team})`} />)}
      </datalist>
      {msg && <p className="mt-1 text-xs text-stone" role="status">{msg}</p>}
    </div>
  );
}
