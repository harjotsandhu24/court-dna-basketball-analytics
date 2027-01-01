"use client";

import TeamLogo from "@/components/TeamLogo";
import Link from "@/components/AppLink";
import { useEffect, useMemo, useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import { findPlayerSeason, loadGalaxy, loadSimilarityPool } from "@/lib/dataLoader";
import { findClosestMatches, windowToFilters, type SimilarityPoolEntry } from "@/lib/similarity";
import { hueForPosGroup } from "@/lib/courtPrint";
import { seasonLabel } from "@/lib/config";
import { fmt1, teamLabel } from "@/lib/format";
import { MAP_FEATURE } from "@/lib/showcase";
import type { GalaxySeasonData, PlayerSeasonRecord } from "@/lib/types";
import { useNearView } from "./useNearView";
import { placeLabels } from "@/lib/mapLabels";

const W = 640;
const H = 400;
const PAD = 26;

/**
 * A still preview of the real Player Map for one season: the same per-season coordinates, the same axis orientation
 * and the same closest-match search as /galaxy, with the featured player selected. It links to that exact view.
 */
export default function MapShowcase() {
  const [ref, near] = useNearView<HTMLElement>();
  const [data, setData] = useState<{ g: GalaxySeasonData; pool: SimilarityPoolEntry[]; rec: PlayerSeasonRecord | null } | "error" | null>(null);
  useEffect(() => {
    if (!near || data) return;
    Promise.all([loadGalaxy(MAP_FEATURE.season), loadSimilarityPool(), findPlayerSeason(MAP_FEATURE.id, MAP_FEATURE.season)])
      .then(([g, pool, rec]) => setData({ g, pool, rec }))
      .catch(() => setData("error"));
  }, [near, data]);

  const view = useMemo(() => {
    if (!data || data === "error") return null;
    const coords = new Map(data.g.points.map((p) => [p.player_id, p]));
    const pts = data.pool.filter((e) => e.season === MAP_FEATURE.season && coords.has(e.player_id)).map((e) => ({ e, x: coords.get(e.player_id)!.x, y: coords.get(e.player_id)!.y }));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const sx = (x: number) => PAD + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * PAD);
    const sy = (y: number) => H - PAD - ((y - y0) / (y1 - y0 || 1)) * (H - 2 * PAD); // same flip as the map
    const sel = pts.find((p) => p.e.player_id === MAP_FEATURE.id);
    if (!sel) return null;
    const near5 = findClosestMatches(sel.e, data.pool, { ...windowToFilters("season"), onePerPlayer: true }, 6);
    const nb = near5.map((m) => ({ m, p: pts.find((q) => q.e.player_id === m.player_id) })).filter((x) => x.p);
    // Labels for the three closest, placed around their dots without covering the ring, a dot or each other.
    const labels = placeLabels(
      nb.slice(0, 3).map(({ m, p }) => ({ id: m.player_id, text: m.player, x: sx(p!.x), y: sy(p!.y) })),
      { width: W, height: H, fontSize: 13, charWidth: 7.6, ring: { x: sx(sel.x), y: sy(sel.y), r: 16 }, dots: nb.map(({ p }) => ({ x: sx(p!.x), y: sy(p!.y), r: 5.5 })) },
    );
    return { pts, sx, sy, sel, nb, labels };
  }, [data]);

  const rec = data && data !== "error" ? data.rec : null;
  const href = `/galaxy?season=${MAP_FEATURE.season}&player=${MAP_FEATURE.id}`;

  return (
    <section ref={ref} aria-labelledby="map-show-h" className="ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/60 p-4 sm:p-6" data-showcase="map">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Player Map</p>
      <h2 id="map-show-h" className="ix-title section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Who played like whom</h2>
      <p className="mt-1 text-sm text-stone">Every {seasonLabel(MAP_FEATURE.season)} player as a dot, placed by playing style. Closer dots usually played more alike; distances are approximate.</p>

      <div className="relative mt-4 block overflow-hidden rounded-2xl bg-arena-bg-raised">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden="true">
          {view && (
            <>
              {view.pts.map((p) => p.e.player_id === MAP_FEATURE.id ? null : (
                <circle key={p.e.player_id} cx={view.sx(p.x)} cy={view.sy(p.y)} r={3.2} fill={`hsl(${hueForPosGroup(p.e.pos_group)} 92% 62% / 0.6)`} />
              ))}
              {view.nb.map(({ p }) => <line key={p!.e.player_id} x1={view.sx(view.sel.x)} y1={view.sy(view.sel.y)} x2={view.sx(p!.x)} y2={view.sy(p!.y)} stroke="rgba(255,138,61,0.7)" strokeWidth={1.4} />)}
              {view.labels.map((l) => l.leader && <line className="max-sm:hidden" key={`l-${l.id}`} x1={l.leader.x1} y1={l.leader.y1} x2={l.leader.x2} y2={l.leader.y2} stroke="rgba(231,228,218,0.55)" strokeWidth={1} />)}
              {view.nb.map(({ p, m }) => <circle key={`n-${m.player_id}`} cx={view.sx(p!.x)} cy={view.sy(p!.y)} r={5.5} fill={`hsl(${hueForPosGroup(m.pos_group)} 92% 62%)`} stroke="#f4f1ea" strokeWidth={1.4} />)}
              <circle cx={view.sx(view.sel.x)} cy={view.sy(view.sel.y)} r={16} fill="rgba(255,255,255,0.12)" stroke="#ff8a3d" strokeWidth={2} />
              <circle cx={view.sx(view.sel.x)} cy={view.sy(view.sel.y)} r={7} fill="#fff" />
              {view.labels.map((l) => <text className="max-sm:hidden" key={`t-${l.id}`} data-map-label={l.id} x={l.tx} y={l.ty} textAnchor={l.anchor} fontSize={13} fontWeight={600} fill="#e7e4da" stroke="rgba(11,13,18,0.92)" strokeWidth={3.5} paintOrder="stroke">{l.text}</text>)}
            </>
          )}
        </svg>
        {!view && <div className={`ix-above absolute inset-0 flex items-center justify-center text-sm text-stone-light ${data === "error" ? "" : "animate-pulse"}`}>{data === "error" ? <>Couldn&rsquo;t load the map preview. <button type="button" className="ix-above btn btn-secondary ml-3 min-h-11 px-4" onClick={() => setData(null)}>Retry</button></> : ""}</div>}

        {/* Featured player strip under the map: part of the same panel, never covering a dot */}
        <div className="flex items-center gap-3 border-t border-white/5 bg-arena-bg/90 p-2.5 pr-4">
          <PlayerPhoto playerId={MAP_FEATURE.id} name={rec?.player ?? "Stephen Curry"} team={MAP_FEATURE.team} season={MAP_FEATURE.season} size={64} rounded="lg" decorative />
          <div className="min-w-0">
            <p className="masthead truncate font-display text-xl leading-none text-ink">{rec?.player ?? " "}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-stone"><TeamLogo abbrev={MAP_FEATURE.team} season={MAP_FEATURE.season} size={14} />{seasonLabel(MAP_FEATURE.season)} · {teamLabel(MAP_FEATURE.team)}</p>
            {rec && (
              <p className="mt-1 text-xs text-ink-light tabular">
                <strong className="font-semibold text-ink">{fmt1(rec.basic.pts)}</strong> PTS · <strong className="font-semibold text-ink">{fmt1(rec.basic.ast)}</strong> AST · <strong className="font-semibold text-ink">{rec.basic.x3p_percent == null ? "—" : `${(rec.basic.x3p_percent * 100).toFixed(1)}%`}</strong> 3P
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {view && <p className="text-xs text-stone">Closest styles: {view.nb.slice(0, 3).map((x) => x.m.player).join(", ")}</p>}
        <span className="ix-cta inline-flex min-h-11 items-center text-sm font-medium text-court-orange-bright" aria-hidden="true">Explore the Player Map <span className="ix-arrow ml-1">→</span></span>
      </div>
      {/* One link covers the whole showcase: the map, the player card and the call to action. */}
      <Link href={href} className="ix-hit rounded-3xl" aria-label={`Explore the Player Map: ${seasonLabel(MAP_FEATURE.season)} with ${rec?.player ?? "Stephen Curry"} selected`} />
    </section>
  );
}
