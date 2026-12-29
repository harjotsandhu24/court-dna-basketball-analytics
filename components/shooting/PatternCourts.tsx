"use client";

import { useEffect, useMemo, useState } from "react";
import ShotCourtPreview from "@/components/ShotCourtPreview";
import CourtZoom from "@/components/shooting/CourtZoom";
import { BASKET, COURT_H, COURT_W, DEEP_R, RADII, threeLineFor, threePointLinePath } from "@/lib/courtGeometry";
import { COURT_BG, LINE_COLOR } from "@/lib/courtColors";
import { decodeShots, loadPlayerShots, type Shot } from "@/lib/shotLocations";

/** Heat-map cell size (SVG units, 10 per foot) and the fixed colour scale shared by every court. */
const CELL = 25;
const SCALE_MAX = 0.02;

export interface CourtSide {
  id: string;
  season: number;
  name: string;
  label: string;
  sub: string;
}

/**
 * The two seasons side by side on identical courts: every recorded shot (made/missed, the site's shot chart) or, as an
 * optional view, a heat map of where his shots came from on one fixed scale (share of his shots per 2.5 ft square, so a
 * 500-shot and a 1,500-shot season read alike). The interactive court above stays the main chart.
 */
export default function PatternCourts({ a, b }: { a: CourtSide; b: CourtSide }) {
  const [view, setView] = useState<"dots" | "heat">("dots");
  return (
    <div data-pattern-courts={view}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Where they shot</p>
        <div className="flex gap-1" role="group" aria-label="Court view">
          {(["dots", "heat"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`seg min-h-9 text-xs ${view === v ? "seg-on" : ""}`} data-court-view={v}>
              {v === "dots" ? "Every shot" : "Heat map"}
            </button>
          ))}
        </div>
      </div>
      <div className="-mx-2 mt-2 grid grid-cols-2 gap-1.5 sm:mx-0 sm:gap-5">
        <OneCourt side={a} view={view} />
        <OneCourt side={b} view={view} />
      </div>
      <p className="mt-2 text-xs text-stone">
        {view === "dots" ? "Filled circle: made. ×: missed. Same court and scale for both." : (
          // The fill gets brighter, not darker, as the share rises (owner, Dec 29: the legend said "darker"). Same
          // opacity ramp as the cells: 0.08 + 0.87 × √(share ÷ 2%), full colour at 2% of his shots in one square.
          <span data-heat-legend>
            <span className="mr-2 inline-flex items-center gap-1.5 align-middle text-stone-light" aria-hidden="true">
              Fewer
              <span className="inline-block h-2 w-16 rounded-full ring-1 ring-white/10" style={{ background: `linear-gradient(to right, hsl(24 92% 55% / 0.08), hsl(24 92% 55% / 0.5) 50%, hsl(24 92% 55% / 0.95)), ${COURT_BG}` }} />
              More
            </span>
            Brighter orange = more of his shots from that spot (share of his shots in each 2.5-ft square; full colour at 2% or more). Same scale for both players.
          </span>
        )}
        <span className="sm:hidden"> Tap a court to enlarge.</span>
      </p>
    </div>
  );
}

function OneCourt({ side, view }: { side: CourtSide; view: "dots" | "heat" }) {
  const key = `${side.id}_${side.season}`;
  const [st, setSt] = useState<{ key: string; shots: Shot[] | null; error?: boolean } | null>(null);
  useEffect(() => {
    let on = true;
    loadPlayerShots(side.id, side.season)
      .then((f) => on && setSt({ key, shots: decodeShots(f) }))
      .catch(() => on && setSt({ key, shots: null, error: true }));
    return () => { on = false; };
  }, [key, side.id, side.season]);
  const shots = st?.key === key ? st.shots : null;
  return (
    <figure className="min-w-0" data-pattern-court={key}>
      <CourtZoom label={`${side.label} court`} title={side.label} sub={side.sub}>
        {view === "dots" ? (
          <ShotCourtPreview shots={shots} season={side.season} label={`${side.label}: every recorded shot`} />
        ) : (
          <HeatCourt shots={shots} season={side.season} label={`${side.label}: where his shots came from`} />
        )}
      </CourtZoom>
      <figcaption className="mt-1.5 min-w-0">
        {/* Names and seasons wrap at narrow widths instead of being cut off (owner, Dec 29; 320 px). */}
        <span className="block text-[13px] font-semibold leading-snug text-ink [overflow-wrap:break-word] sm:text-sm">{side.label.replace(/ (\d{4}-\d{2})$/, "")}{/ \d{4}-\d{2}$/.test(side.label) && <> <span className="whitespace-nowrap">{side.label.slice(-7)}</span></>}</span>
        <span className="block text-[11px] text-stone tabular sm:text-xs">{st?.error ? "Couldn’t load the shots." : side.sub}</span>
      </figcaption>
    </figure>
  );
}

export function HeatCourt({ shots, season, label }: { shots: Shot[] | null; season: number; label: string }) {
  const cells = useMemo(() => {
    if (!shots?.length) return [];
    const m = new Map<string, number>();
    for (const s of shots) {
      if (!s.drawn) continue;
      const k = `${Math.floor(s.sx / CELL)}_${Math.floor(s.sy / CELL)}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m].map(([k, c]) => {
      const [i, j] = k.split("_").map(Number);
      return { x: i * CELL, y: j * CELL, a: Math.sqrt(Math.min(c / shots.length / SCALE_MAX, 1)) };
    });
  }, [shots]);
  return (
    <svg viewBox={`0 0 ${COURT_W} ${COURT_H}`} className="block h-auto w-full rounded-2xl" style={{ background: COURT_BG }} role="img" aria-label={label} data-heat-court>
      {cells.map((c) => <rect key={`${c.x}_${c.y}`} x={c.x} y={c.y} width={CELL} height={CELL} fill="hsl(24 92% 55%)" opacity={0.08 + 0.87 * c.a} />)}
      <g fill="none" stroke={LINE_COLOR} strokeWidth="1.25" strokeDasharray="3 5" opacity="0.45">
        {[RADII.rim, RADII.close, RADII.mid, DEEP_R].map((r) => <circle key={r} cx={BASKET.x} cy={BASKET.y} r={r} />)}
      </g>
      <g fill="none" stroke={LINE_COLOR} strokeWidth="1.75">
        <path d={threePointLinePath(threeLineFor(season))} />
        <rect x="170" y="0" width="160" height="190" />
        <circle cx={BASKET.x} cy={BASKET.y} r="7.5" />
      </g>
    </svg>
  );
}
