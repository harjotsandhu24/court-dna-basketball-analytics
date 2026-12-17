"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import TeamLogo from "@/components/TeamLogo";
import PlayerPhoto from "@/components/PlayerPhoto";
import { findPlayerSeason } from "@/lib/dataLoader";
import { POSITIONS } from "@/lib/lineupBoard";
import { hasAnySaved, parseSavedLineup, readSavedRaw, serializeLineup, writeSaved } from "@/lib/lineupStorage";
import { LINEUP_FEATURE } from "@/lib/showcase";
import type { PlayerSeasonRecord } from "@/lib/types";
import { useNearView } from "./useNearView";
import { surname } from "@/lib/names";

/**
 * Five real player-seasons on the hardwood court. "Open this five" loads them into Build a Five through its own saved
 * lineup (the page validates and restores it as usual); a different saved lineup is never replaced without asking.
 */
export default function LineupShowcase() {
  const router = useRouter();
  const [ref, near] = useNearView<HTMLElement>();
  const [recs, setRecs] = useState<(PlayerSeasonRecord | null)[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) confirmRef.current?.focus();
  }, [confirm]);
  useEffect(() => {
    if (!near || recs) return;
    Promise.all(LINEUP_FEATURE.map((p) => findPlayerSeason(p.id, p.season).catch(() => null))).then(setRecs);
  }, [near, recs]);

  const featured = LINEUP_FEATURE.map((p) => ({ id: p.id, season: p.season }));
  function open(force = false) {
    const saved = parseSavedLineup(readSavedRaw()).slots;
    const same = serializeLineup(saved) === serializeLineup(featured);
    if (!force && hasAnySaved(saved) && !same) {
      setConfirm(true);
      return;
    }
    writeSaved(featured);
    router.push("/build-a-five");
  }

  return (
    <section ref={ref} aria-labelledby="five-show-h" className={`ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/60 p-4 sm:p-6 ${confirm ? "ix-flat" : ""}`} data-showcase="lineup">
      {/* The whole showcase opens this exact five (an action, so a button). Hidden while the replace question is open. */}
      {!confirm && <button type="button" className="ix-hit rounded-3xl" aria-hidden="true" onClick={() => open()} tabIndex={-1} />}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-center">
        {/* The court: same hardwood treatment as Build a Five */}
        <div className="relative w-full overflow-hidden rounded-2xl" style={{ aspectRatio: "500 / 400" }}>
          <svg viewBox="0 0 500 400" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="show-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7a5232" /><stop offset="0.55" stopColor="#6a4529" /><stop offset="1" stopColor="#583820" /></linearGradient>
              <pattern id="show-planks" width="25" height="400" patternUnits="userSpaceOnUse"><path d="M25 0V400" stroke="rgba(0,0,0,0.22)" /></pattern>
            </defs>
            <rect width="500" height="400" fill="url(#show-wood)" />
            <rect width="500" height="400" fill="url(#show-planks)" />
            <rect width="500" height="400" fill="rgba(10,12,18,0.35)" />
            <g fill="none" stroke="rgba(255,248,238,0.78)" strokeWidth="2.5">
              <rect x="170" y="0" width="160" height="170" fill="rgba(120,36,12,0.38)" />
              <path d="M190 170 a60 60 0 0 0 120 0" />
              <path d="M30 0 V125 A230 230 0 0 0 470 125 V0" />
              <path d="M220 36 H280" strokeWidth="4" />
              <circle cx="250" cy="48" r="7.5" stroke="#ff8a3d" />
              <path d="M190 400 a60 60 0 0 1 120 0" />
            </g>
          </svg>
          {POSITIONS.map((pos, i) => {
            const f = LINEUP_FEATURE[i];
            const r = recs?.[i] ?? null;
            return (
              <div key={pos.code} className="absolute flex w-[22%] max-w-[7.5rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl bg-arena-panel-strong/95 px-1 pb-1.5 pt-2.5 text-center shadow-lg ring-1 ring-white/10" style={{ left: `${pos.x}%`, top: `${pos.y}%` }}>
                <span className="absolute -top-2 rounded-full bg-arena-bg px-1.5 text-[10px] font-semibold leading-4 text-stone ring-1 ring-white/10">{pos.code}</span>
                <div className="relative w-[70%]" data-court-logo={f.team}>
                  <PlayerPhoto playerId={f.id} name={r?.player ?? f.id} team={f.team} season={f.season} size={96} rounded="lg" decorative fluid preferCutout />
                </div>
                {/* Last name on phones, so five names never truncate or overlap; full name from 640 px. */}
                <span className="mt-1 w-full truncate text-[10px] font-semibold leading-tight text-ink sm:hidden">{r ? lastName(r.player) : "\u00a0"}</span>
                <span className="mt-1 hidden w-full truncate text-xs font-semibold leading-tight text-ink sm:block">{r ? r.player : "\u00a0"}</span>
                <span className="text-[10px] text-stone-light tabular">{r?.season_label ?? ""}</span>
              </div>
            );
          })}
        </div>

        {/* Below 1024px the column dissolves so the title and introduction come before the court, like the other
            previews (owner, Dec 16 audit, finding 3); the desktop two-column layout is unchanged. */}
        <div className="min-w-0 max-lg:contents">
          <div className="min-w-0 max-lg:order-first" data-five-intro>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Build a Five</p>
          <h2 id="five-show-h" className="ix-title section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Assemble an all-time five</h2>
          <p className="mt-2 text-sm text-stone">Five seasons from five eras. Open them in Build a Five to see the lineup&rsquo;s combined style and simulate its games.</p>
          </div>
          <div className="min-w-0">
          <ol className="divide-y divide-white/5 lg:mt-4">
            {LINEUP_FEATURE.map((f, i) => (
              <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-7 text-xs font-semibold text-stone">{f.pos}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{recs?.[i]?.player ?? " "}</span>
                <span className="inline-flex items-center gap-1.5 text-xs text-stone tabular"><TeamLogo abbrev={f.team} season={f.season} size={18} />{recs?.[i]?.season_label ?? ""} · {f.team}</span>
              </li>
            ))}
          </ol>
          {confirm ? (
            <div ref={confirmRef} tabIndex={-1} role="group" aria-label="Replace your saved lineup?" className="ix-above mt-4 rounded-2xl border border-court-orange/60 bg-court-orange/10 p-3 text-sm text-ink-light">
              <p>You have a different lineup saved in Build a Five. Replace it with this five?</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary min-h-11 px-4" onClick={() => open(true)}>Replace and open</button>
                <button type="button" className="btn btn-secondary min-h-11 px-4" onClick={() => router.push("/build-a-five")}>Keep mine and open</button>
                <button type="button" className="btn btn-secondary min-h-11 px-4" onClick={() => setConfirm(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" className="ix-above btn btn-primary mt-4 inline-flex min-h-12 items-center px-5" onClick={() => open()}>Open this five in Build a Five <span aria-hidden="true" className="ix-arrow ml-1.5">→</span></button>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}

const lastName = surname;
