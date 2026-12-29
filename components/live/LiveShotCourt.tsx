"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { BASKET, COURT_H, COURT_W, DEEP_R, RADII, ZONE_ORDER, boundaryPathsFor, threeLineFor, threePointLinePath, zonePathsFor } from "@/lib/courtGeometry";
import { decodeShots, markerPath, type ShotFilter } from "@/lib/shotLocations";
import { BANDS, DEEP_BAND, type ShotZoneKey } from "@/lib/shotZones";
import { ZONE_SHORT, zoneHighlights } from "@/lib/live/zoneSummary";

const COURT_BG = "#111820";
const LINE_COLOR = "#64748B";
const HOVER_COLOR = "#93C5FD";
const SELECT_COLOR = "#60A5FA";
const MADE_COLOR = "#5eead4";
const MISSED_COLOR = "#fb923c";

export interface LiveShotPayload {
  packed: string;
  attempts: number;
  makes: number;
  boxAttempts: number;
  boxMakes: number;
  unlocated: number;
  games: number;
  zones: Record<ShotZoneKey, [number, number]>;
}

const ZONE_NAME: Record<ShotZoneKey, string> = {
  ...(Object.fromEntries(BANDS.map((b) => [b.key, b.simple])) as Record<ShotZoneKey, string>),
  x3p: "Three-pointers · under 30 ft",
  x3d: DEEP_BAND.simple,
};

/**
 * Current-season shots on the existing court: same cool slate court, same markings, same zone rule, no zone
 * fills, only the active zone's outer boundary is outlined. The zone list is the keyboard and touch path
 * (every zone is a 44px row); hovering a zone on the court previews it, clicking pins it, Escape clears.
 */
/** The reader's choices on the chart. Kept by the parent so they carry over while another game's or window's shots load. */
export type LiveShotUi = { filter: ShotFilter; pinned: ShotZoneKey | null; open: boolean };
export const LIVE_SHOT_UI: LiveShotUi = { filter: "all", pinned: null, open: false };

export default function LiveShotCourt({ data, label, updating = false, ui: uiProp, onUi }: { data: LiveShotPayload; label: string; updating?: boolean; ui?: LiveShotUi; onUi?: (next: LiveShotUi) => void }) {
  const [own, setOwn] = useState<LiveShotUi>(LIVE_SHOT_UI);
  const ui = uiProp ?? own;
  // Always merge into the latest choices (the Escape listener below outlives a render).
  const uiRef = useRef(ui);
  useEffect(() => { uiRef.current = ui; });
  const patch = (p: Partial<LiveShotUi>) => { const next = { ...uiRef.current, ...p }; uiRef.current = next; if (onUi) onUi(next); else setOwn(next); };
  const { filter, pinned } = ui;
  const setFilter = (f: ShotFilter) => patch({ filter: f });
  const setPinned = (f: ShotZoneKey | null | ((p: ShotZoneKey | null) => ShotZoneKey | null)) => patch({ pinned: typeof f === "function" ? f(pinned) : f });
  const [hover, setHover] = useState<ShotZoneKey | null>(null);
  const shots = useMemo(
    () => decodeShots({ v: 2, player_id: "", season: 0, season_type: "regular", attempts: data.packed.length / 5, makes: data.makes, s: data.packed }),
    [data.packed, data.makes],
  );
  const active = hover ?? pinned;
  // Phones: a short summary under the court and a "View all shot zones" disclosure; from 1024px the full list shows.
  const open = ui.open;
  const setOpen = (f: boolean | ((o: boolean) => boolean)) => patch({ open: typeof f === "function" ? f(open) : f });
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const listId = useId();
  const highlights = useMemo(() => {
    const h = zoneHighlights(data.zones);
    if (pinned && !h.some((z) => z.zone === pinned)) {
      const [att, made] = data.zones[pinned];
      h.push({ zone: pinned, made, att, pct: att >= 5 ? made / att : null });
    }
    return h;
  }, [data.zones, pinned]);
  const showList = wide || open;
  const paths = zonePathsFor(null, true);
  const bounds = boundaryPathsFor(null);

  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") patch({ pinned: null });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- patch reads the latest choices through uiRef
  }, [pinned]);

  const drawn = shots.filter((s) => s.drawn && (filter === "all" || (filter === "made" ? s.made : !s.made)));
  const madeD = markerPath(drawn.filter((s) => s.made), "made", 3.2);
  const missD = markerPath(drawn.filter((s) => !s.made), "missed", 3.2);
  const coverage = data.boxAttempts ? data.attempts / data.boxAttempts : null;
  const exact = data.attempts === data.boxAttempts && data.makes === data.boxMakes;

  return (
    <div className="@container" data-box-attempts={data.boxAttempts} data-games={data.games}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1" role="group" aria-label="Show shots">
          {(["all", "made", "missed"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="seg">
              {f === "all" ? "All" : f === "made" ? "Made" : "Missed"}
            </button>
          ))}
        </div>
        <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone" data-shot-legend>
          <span className="inline-flex items-center gap-1"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4" fill={MADE_COLOR} /></svg>Made</span>
          <span className="inline-flex items-center gap-1"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke={MISSED_COLOR} strokeWidth="2" strokeLinecap="round" /></svg>Missed</span>
          <span className="inline-flex items-center gap-1"><svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"><path d="M1 6h14" stroke={LINE_COLOR} strokeWidth="1.5" strokeDasharray="3 3" /></svg>Zone edges; outer ring 30 ft (deep threes)</span>
        </span>
      </div>

      <div className="mt-3 grid gap-4 @3xl:grid-cols-[minmax(0,520px)_1fr] @3xl:gap-6">
        <svg viewBox={`0 0 ${COURT_W} ${COURT_H}`} className="block w-full rounded-md border border-line" style={{ background: COURT_BG, touchAction: "manipulation" }} role="img" aria-label={`${label}: ${data.attempts} plotted shots. The zone list next to the court has the same numbers.`} onPointerLeave={() => setHover(null)}>
          <defs><clipPath id="live-court-clip"><rect x="0" y="0" width={COURT_W} height={COURT_H} /></clipPath></defs>
          <g clipPath="url(#live-court-clip)">
            {ZONE_ORDER.map((k) => (
              <path key={k} d={paths[k]} fillRule="evenodd" fill="transparent" onPointerEnter={(e) => e.pointerType === "mouse" && setHover(k)} onClick={() => setPinned((p) => (p === k ? null : k))} />
            ))}
          </g>
          <g fill="none" pointerEvents="none" clipPath="url(#live-court-clip)">
            <g stroke={LINE_COLOR} strokeWidth="1.25" strokeDasharray="3 5" opacity="0.55">
              {[RADII.rim, RADII.close, RADII.mid, DEEP_R].map((r) => <circle key={r} cx={BASKET.x} cy={BASKET.y} r={r} vectorEffect="non-scaling-stroke" />)}
            </g>
            <g stroke={LINE_COLOR} strokeWidth="1.75">
              <path d={threePointLinePath(threeLineFor(null))} vectorEffect="non-scaling-stroke" />
              <rect x="170" y="0" width="160" height="190" vectorEffect="non-scaling-stroke" />
              <path d="M190 190 A60 60 0 0 0 310 190" vectorEffect="non-scaling-stroke" />
              <line x1="220" y1="40" x2="280" y2="40" vectorEffect="non-scaling-stroke" />
              <circle cx={BASKET.x} cy={BASKET.y} r="7.5" vectorEffect="non-scaling-stroke" />
            </g>
            {active && <path d={bounds[active]} stroke={hover && hover !== pinned ? HOVER_COLOR : SELECT_COLOR} strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          </g>
          <g pointerEvents="none" clipPath="url(#live-court-clip)">
            <path d={madeD} fill={MADE_COLOR} stroke={COURT_BG} strokeWidth={0.6} opacity={0.85} />
            <path d={missD} fill="none" stroke={MISSED_COLOR} strokeWidth={1.4} strokeLinecap="round" opacity={0.8} />
          </g>
        </svg>

        <div aria-busy={updating}>
          {/* Phone summary: the zones he shot from most (FG% only with enough attempts) */}
          <div className="lg:hidden" data-zone-summary>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light">Shooting by area</p>
            <ul className="mt-2 grid grid-cols-3 gap-2 [@media(max-width:17.5em)]:grid-cols-1">
              {highlights.map((z) => (
                <li key={z.zone} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={pinned === z.zone}
                    onClick={() => setPinned((p) => (p === z.zone ? null : z.zone))}
                    className={`flex min-h-11 w-full flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-colors ${pinned === z.zone ? "border-[#60A5FA] bg-arena-panel" : "border-line bg-arena-bg/40"}`}
                    data-zone-chip={z.zone}
                  >
                    <span className="max-w-full text-xs leading-tight text-stone-light">{ZONE_SHORT[z.zone]}</span>
                    <span className="font-display text-2xl leading-none text-ink tabular" data-zone-pct>{updating ? "…" : z.pct != null ? `${Math.round(z.pct * 100)}%` : `${z.made}/${z.att}`}</span>
                    <span className="text-[11px] text-stone tabular">{updating ? "updating" : z.pct != null ? `${z.made} of ${z.att}` : "too few for a %"}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((o) => !o)}
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line-strong px-4 text-sm font-semibold text-ink-light hover:text-ink"
              data-zone-toggle
            >
              {open ? "Hide shot zones" : "View all shot zones"}
              <span aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}>⌄</span>
            </button>
          </div>
          <div
            id={listId}
            className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${showList ? "grid-rows-[1fr]" : "grid-rows-[0fr]"} lg:grid-rows-[1fr]`}
            inert={!showList}
            data-zone-list={showList ? "open" : "closed"}
          >
            <div className="min-h-0 overflow-hidden">
              <ul className="grid border-t border-line @md:grid-cols-2 @md:gap-x-4 @3xl:grid-cols-1 @3xl:gap-x-0" aria-label="Shots by zone">
                {ZONE_ORDER.map((k) => {
                  const [att, made] = data.zones[k];
                  const on = active === k;
                  return (
                    <li key={k} className="border-b border-line">
                      <button
                        type="button"
                        aria-pressed={pinned === k}
                        onClick={() => setPinned((p) => (p === k ? null : k))}
                        onFocus={() => setHover(k)}
                        onBlur={() => setHover(null)}
                        onMouseEnter={() => setHover(k)}
                        onMouseLeave={() => setHover(null)}
                        className={`grid min-h-11 w-full grid-cols-[1fr_auto_auto] items-center gap-3 px-2 py-2 text-left text-sm transition-colors ${on ? "bg-arena-panel" : "hover:bg-arena-panel"}`}
                      >
                        <span className={on ? "text-ink" : "text-ink-light"}>{ZONE_NAME[k]}</span>
                        <span className="tabular text-stone">{updating ? "…" : `${made}/${att}`}</span>
                        <span className="w-14 text-right tabular text-ink">{updating ? "…" : att ? `${((made / att) * 100).toFixed(0)}%` : "—"}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-stone">Makes / attempts and FG% for every attempt in these games (the Made/Missed buttons only change the dots). Tap a zone to outline it; Escape clears.</p>
              <p className="mt-3 text-xs leading-relaxed text-stone-light">
                {exact ? (
                  <>All {data.attempts} field-goal attempts from these {data.games} games are plotted, matching the box scores.</>
                ) : (
                  <>
                    Plotted {data.attempts} of {data.boxAttempts} box-score attempts{coverage != null ? ` (${(coverage * 100).toFixed(1)}%)` : ""} from these {data.games} games
                    {data.unlocated ? `; ${data.unlocated} had no recorded location` : ""}. Zone numbers count plotted shots only.
                  </>
                )}{" "}
                Locations come from the play-by-play, in the same coordinates as the historical shot charts.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
