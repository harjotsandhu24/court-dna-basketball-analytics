"use client";

import TeamLogo from "@/components/TeamLogo";
import SeasonTeamBadge from "@/components/SeasonTeamBadge";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, usePathname } from "next/navigation";
import * as d3 from "d3";
import { findPlayerSeason, loadGalaxy, loadPlayersIndex, loadSimilarityPool } from "@/lib/dataLoader";
import { fmt1, teamLabel } from "@/lib/format";
import {
  COMPARE_WINDOWS,
  findClosestMatches,
  inSeasonWindow,
  parseCompareWindow,
  playerSeasonKey,
  windowBounds,
  windowToFilters,
  similarityIndex,
  type CompareWindow,
  type SimilarityPoolEntry,
} from "@/lib/similarity";
import { computeSharedEmbedding } from "@/lib/embedding";
import { hueForPosGroup } from "@/lib/courtPrint";
import type { GalaxySeasonData, PlayerSeasonRecord, PlayersIndex } from "@/lib/types";
import { GALAXY_MIN_GAMES, GALAXY_MIN_MINUTES, SEASON_MIN, SEASON_MAX, seasonLabel } from "@/lib/config";
import { playerSeasonOptions, resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { styleMatchContext, styleMatchPercentile } from "@/lib/styleMatchScale";
import SeasonPlayerPhoto from "@/components/SeasonPlayerPhoto";
import PlayerPhoto from "@/components/PlayerPhoto";
import PageHeader from "@/components/PageHeader";
import PlayerAutocomplete, { type PlayerAutocompleteSelection } from "@/components/PlayerAutocomplete";
import FitName from "@/components/FitName";
import { surname } from "@/lib/names";

const ASPECT = 700 / 1000;
const MAX_HEIGHT = 720;
const PAD = 36;
const MATCH_COUNT = 6;
const LABELLED_MATCHES = 5;
// Background dot opacity: the reference season stays strongest; other seasons
// are quieter, and quietest in the All seasons cloud so thousands of
// points read as a distribution rather than competing objects.
const ALPHA_REFERENCE_SEASON = 0.88;
const ALPHA_OTHER_SEASON = 0.45;
const ALPHA_OTHER_SEASON_FULL_HISTORY = 0.28;
const HIT_RADIUS_MOUSE = 12;
const HIT_RADIUS_TOUCH = 24;
// Faint background dots get half the hit radius, so a quiet point is never a
// large invisible target and empty-looking map space stays clearable.
const BACKGROUND_HIT_FACTOR = 0.5;
const CLICK_SLOP = 6; // px of pointer travel beyond which a press is a pan, not a click
const EMPTY_CLICK_DELAY = 220; // ms; lets a double-click zoom cancel the clear

const WINDOW_SHORT: Record<CompareWindow, string> = { season: "Season", "5": "±5 yrs", "10": "±10 yrs", all: "All" };
const WINDOW_LABELS: Record<CompareWindow, string> = {
  season: "Season",
  "5": "±5 years",
  "10": "±10 years",
  all: "All seasons",
};

interface MapView {
  season: number;
  window: CompareWindow;
  player: string | null;
  archetype: string | null;
  pos: string | null;
}

interface MapPoint {
  key: string;
  entry: SimilarityPoolEntry;
  x: number;
  y: number;
}

function clampSeason(n: number): number {
  return Math.max(SEASON_MIN, Math.min(SEASON_MAX, n));
}

/** The URL is the single source of truth for the map's shareable state, so
 * Back/Forward and old links (?season=&player=&archetype=&pos=) restore it.
 * `window` is new and optional; its absence means "Season". */
function parseView(params: URLSearchParams): MapView {
  const n = parseInt(params.get("season") ?? "", 10);
  return {
    season: Number.isFinite(n) ? clampSeason(n) : SEASON_MAX,
    window: parseCompareWindow(params.get("window")),
    player: params.get("player") || null,
    archetype: params.get("archetype") || null,
    pos: params.get("pos") || null,
  };
}

function serializeView(v: MapView): string {
  const p = new URLSearchParams();
  p.set("season", String(v.season));
  if (v.window !== "season") p.set("window", v.window);
  if (v.player) p.set("player", v.player);
  if (v.archetype) p.set("archetype", v.archetype);
  if (v.pos) p.set("pos", v.pos);
  return p.toString();
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bounds of the selected-player name card for a dot at (sx, sy): above the
 * dot (below near the top edge), clamped inside the map. The rendered card and
 * the canvas label placement both use this, so they cannot disagree. */
// The zoom buttons' corner (bottom-right): labels are kept out of it so a name never hides under a control.
const ZOOM_ZONE = { w: 64, h: 152 };

function selectedCardRect(sx: number, sy: number, mapW: number, mapH: number): Rect {
  const w = Math.min(190, Math.round(mapW * 0.5));
  const h = 56;
  const above = sy - h - 20 >= 4;
  const y = above ? sy - h - 20 : Math.min(mapH - h - 4, sy + 20);
  const inZoomRows = y + h > mapH - ZOOM_ZONE.h;
  const maxX = mapW - w - 4 - (inZoomRows ? ZOOM_ZONE.w : 0);
  return { x: Math.max(4, Math.min(maxX, sx - w / 2)), y, w, h };
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function GalaxyPageInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // One state object is the single source of truth for the map's shareable
  // settings. It is mirrored into the URL with the History API (instant, no
  // route fetch) so links, reloads and Back from a profile restore it. A URL
  // that changes from outside (a nav link, Back/Forward) is parsed back in.
  const search = searchParams.toString();
  const [seenSearch, setSeenSearch] = useState(search);
  const [view, setView] = useState<MapView>(() => parseView(new URLSearchParams(search)));
  if (search !== seenSearch) {
    setSeenSearch(search);
    const fromUrl = parseView(new URLSearchParams(search));
    if (serializeView(fromUrl) !== serializeView(view)) setView(fromUrl);
  }

  const latestRef = useRef(view);
  useEffect(() => {
    latestRef.current = view;
  }, [view]);
  const update = useCallback(
    (patch: Partial<MapView> | ((cur: MapView) => Partial<MapView>), opts?: { url?: boolean }) => {
      const cur = latestRef.current;
      const next = { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) };
      latestRef.current = next;
      setView(next);
      if (opts?.url !== false) window.history.replaceState(window.history.state, "", `${pathname}?${serializeView(next)}`);
    },
    [pathname],
  );

  useEffect(() => {
    const onPop = () => setView(parseView(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // ---- data -------------------------------------------------------------
  const [pool, setPool] = useState<SimilarityPoolEntry[]>([]);
  const [poolError, setPoolError] = useState(false);
  const [poolAttempt, setPoolAttempt] = useState(0);
  const [galaxy, setGalaxy] = useState<GalaxySeasonData | null>(null);
  const [galaxyError, setGalaxyError] = useState(false);
  const [galaxyAttempt, setGalaxyAttempt] = useState(0);
  const [index, setIndex] = useState<PlayersIndex | null>(null);

  useEffect(() => {
    let live = true;
    loadSimilarityPool()
      .then((p) => {
        if (!live) return;
        setPool(p);
        setPoolError(false);
      })
      .catch(() => {
        if (live) setPoolError(true);
      });
    return () => {
      live = false;
    };
  }, [poolAttempt]);

  const needsGalaxy = view.window === "season";
  useEffect(() => {
    if (!needsGalaxy) return;
    let live = true; // a newer season request makes this one's result irrelevant
    loadGalaxy(view.season)
      .then((d) => {
        if (!live) return;
        setGalaxy(d);
        setGalaxyError(false);
      })
      .catch(() => {
        if (live) setGalaxyError(true);
      });
    return () => {
      live = false;
    };
  }, [needsGalaxy, view.season, galaxyAttempt]);

  useEffect(() => {
    if (!view.player || index) return;
    let live = true;
    loadPlayersIndex()
      .then((i) => {
        if (live) setIndex(i);
      })
      .catch(() => {
        /* the season picker simply stays hidden; the map is unaffected */
      });
    return () => {
      live = false;
    };
  }, [view.player, index]);

  // Never show a previous season's points under the new season's label.
  const galaxyForSeason = galaxy && galaxy.season === view.season ? galaxy : null;
  const galaxyFailed = needsGalaxy && galaxyError && !galaxyForSeason;

  const poolByKey = useMemo(() => {
    const m = new Map<string, SimilarityPoolEntry>();
    for (const e of pool) m.set(playerSeasonKey(e.player_id, e.season), e);
    return m;
  }, [pool]);

  // ---- candidate pool for the map --------------------------------------
  // One pool of qualified player-seasons (analysis/config: >=500 MP, >=20 G),
  // narrowed by the same season-window predicate the similarity search uses.
  // "Season" keeps the existing per-season PCA layout; wider windows share a
  // single layout (lib/embedding) so points stay put as the window changes.
  const windowFilters = useMemo(() => windowToFilters(view.window), [view.window]);
  const embedding = useMemo(() => (needsGalaxy ? null : computeSharedEmbedding(pool)), [needsGalaxy, pool]);

  const basePoints = useMemo<MapPoint[]>(() => {
    const out: MapPoint[] = [];
    if (pool.length === 0) return out;
    let seasonCoords: Map<string, { x: number; y: number }> | null = null;
    if (needsGalaxy) {
      if (!galaxyForSeason) return out;
      seasonCoords = new Map(galaxyForSeason.points.map((p) => [p.player_id, { x: p.x, y: p.y }]));
    }
    for (const entry of pool) {
      if (!inSeasonWindow(entry.season, view.season, windowFilters)) continue;
      const key = playerSeasonKey(entry.player_id, entry.season);
      const c = seasonCoords ? seasonCoords.get(entry.player_id) : embedding?.get(key);
      if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue; // skip malformed observations
      out.push({ key, entry, x: c.x, y: c.y });
    }
    return out;
  }, [pool, needsGalaxy, galaxyForSeason, embedding, view.season, windowFilters]);

  // First load with no player in the link: select a real example from the season on screen (its highest scorer per
  // 100 possessions among qualified seasons), so the panel opens full. Only once per visit, never over a linked or
  // chosen player; clearing it (Escape or the clear button) leaves the map empty.
  const exampleDone = useRef(!!view.player);
  const [exampleId, setExampleId] = useState<string | null>(null);
  useEffect(() => {
    if (exampleDone.current || pool.length === 0) return;
    exampleDone.current = true;
    const cur = latestRef.current;
    if (cur.player) return;
    let best: SimilarityPoolEntry | null = null;
    for (const e of pool) {
      if (e.season !== cur.season) continue;
      const v = e.vector.pts_per_100_poss;
      if (typeof v === "number" && (!best || v > (best.vector.pts_per_100_poss as number))) best = e;
    }
    if (best) {
      setExampleId(best.player_id);
      // Shown, not written into the link: the address stays the visitor's own until they pick something.
      update({ player: best.player_id }, { url: false });
    }
  }, [pool, update]);
  const selectedEntry = view.player ? poolByKey.get(playerSeasonKey(view.player, view.season)) ?? null : null;
  // The selected season's verified team and box-score line, for the side panel. Tied to its player-season key.
  const [selRec, setSelRec] = useState<{ key: string; rec: PlayerSeasonRecord | null } | null>(null);
  const selKey = selectedEntry ? playerSeasonKey(selectedEntry.player_id, selectedEntry.season) : null;
  useEffect(() => {
    if (!selKey || !selectedEntry) return;
    let off = false;
    findPlayerSeason(selectedEntry.player_id, selectedEntry.season)
      .then((rec) => !off && setSelRec({ key: selKey, rec }))
      .catch(() => !off && setSelRec({ key: selKey, rec: null }));
    return () => {
      off = true;
    };
  }, [selKey, selectedEntry]);
  const selRecord = selRec && selRec.key === selKey ? selRec.rec : null;
  const selectedKey = selectedEntry ? playerSeasonKey(selectedEntry.player_id, selectedEntry.season) : null;

  const archetypes = useMemo(() => {
    const set = new Set(basePoints.map((p) => p.entry.archetype));
    if (view.archetype) set.add(view.archetype);
    return Array.from(set).sort();
  }, [basePoints, view.archetype]);

  // Filters thin the background; the selected reference is pinned and can
  // never be filtered away.
  const visiblePoints = useMemo(
    () =>
      basePoints.filter(
        (p) =>
          p.key === selectedKey ||
          ((!view.archetype || p.entry.archetype === view.archetype) && (!view.pos || p.entry.pos_group === view.pos)),
      ),
    [basePoints, view.archetype, view.pos, selectedKey],
  );

  const neighbors = useMemo(() => {
    if (!selectedEntry || pool.length === 0) return [];
    return findClosestMatches(selectedEntry, pool, { ...windowFilters, onePerPlayer: true }, MATCH_COUNT);
  }, [selectedEntry, pool, windowFilters]);

  /** Narrow maps (phones) label players by surname so names don't truncate or crowd each other; a surname shared by
   * two players on show keeps the full name, and the side card always has it (owner, Dec 16 audit, finding 13). */
  const mapName = useMemo(() => {
    const shown = [selectedEntry?.player, ...neighbors.map((n) => n.player)].filter((x): x is string => !!x);
    const count = new Map<string, number>();
    for (const n of new Set(shown)) count.set(surname(n), (count.get(surname(n)) ?? 0) + 1);
    return (full: string, narrow: boolean) => (narrow && (count.get(surname(full)) ?? 0) < 2 ? surname(full) : full);
  }, [selectedEntry, neighbors]);

  // ---- canvas map -------------------------------------------------------
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<d3.ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const labelRectsRef = useRef<Map<string, Rect>>(new Map());
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const pendingClearRef = useRef(0);
  const [size, setSize] = useState({ w: 1000, h: MAX_HEIGHT });
  const [transform, setTransform] = useState<d3.ZoomTransform>(d3.zoomIdentity);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = (w: number) => {
      if (w > 0) setSize({ w, h: Math.round(w < 640 ? Math.min(460, w * 1.05) : Math.min(MAX_HEIGHT, w * ASPECT)) }); // phones get a taller map so dots stay tappable
    };
    const ro = new ResizeObserver((entries) => measure(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const zoom = d3
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.5, 12])
      .on("zoom", (event: d3.D3ZoomEvent<HTMLCanvasElement, unknown>) => setTransform(event.transform));
    zoomRef.current = zoom;
    d3.select(canvas).call(zoom);
    return () => {
      d3.select(canvas).on(".zoom", null);
    };
  }, []);

  useEffect(() => () => window.clearTimeout(pendingClearRef.current), []);

  const scales = useMemo(() => {
    const xe = d3.extent(basePoints, (p) => p.x) as [number | undefined, number | undefined];
    const ye = d3.extent(basePoints, (p) => p.y) as [number | undefined, number | undefined];
    return {
      x: d3.scaleLinear().domain([xe[0] ?? -1, xe[1] ?? 1]).range([PAD, size.w - PAD]),
      y: d3.scaleLinear().domain([ye[0] ?? -1, ye[1] ?? 1]).range([size.h - PAD, PAD]),
    };
  }, [basePoints, size]);

  const screenOf = useCallback(
    (p: MapPoint): [number, number] => [transform.applyX(scales.x(p.x)), transform.applyY(scales.y(p.y))],
    [transform, scales],
  );

  const pointByKey = useMemo(() => new Map(visiblePoints.map((p) => [p.key, p])), [visiblePoints]);
  const matchRank = useMemo(() => new Map(neighbors.map((n, i) => [playerSeasonKey(n.player_id, n.season), i])), [neighbors]);
  const selectedPoint = selectedKey ? pointByKey.get(selectedKey) ?? null : null;
  const hoveredPoint = hoveredKey ? pointByKey.get(hoveredKey) ?? null : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    labelRectsRef.current = new Map();

    // Dots: a touch larger and brighter than before, so they read in dense areas. Positions are untouched.
    const dotR = visiblePoints.length > 2500 ? 2.25 : 3.5;
    // With a player selected, the background steps back so he and his matches stand out.
    const dim = selectedPoint ? 0.72 : 1;
    const refSeason = view.season;
    // PROTOTYPE (owner review, Dec 30; not for release): ?mapview=shade fades every background dot by its Style Match
    // with the selected player, so true similarity shows wherever it sits on the map. Positions are untouched.
    const mapview = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("mapview") : null;
    const shade = !!selectedEntry && mapview === "shade";
    // ?mapview=ring: dots keep their look; every season in the top quarter of Style Match pairs with him gets a ring.
    const ringPts: [number, number][] = [];
    // Batch the background dots by (hue, same-season) -> a handful of paths.
    const batches = new Map<string, { hue: number; alpha: number; pts: [number, number][] }>();
    for (const p of visiblePoints) {
      if (p.key === selectedKey || matchRank.has(p.key)) continue;
      const [sx, sy] = screenOf(p);
      if (sx < -4 || sy < -4 || sx > size.w + 4 || sy > size.h + 4) continue;
      const hue = hueForPosGroup(p.entry.pos_group);
      const alpha =
        p.entry.season === refSeason
          ? ALPHA_REFERENCE_SEASON
          : view.window === "all"
            ? ALPHA_OTHER_SEASON_FULL_HISTORY
            : ALPHA_OTHER_SEASON;
      let a = +(alpha * dim).toFixed(3);
      if (mapview === "ring" && selectedEntry && styleMatchPercentile(similarityIndex(selectedEntry.vector, p.entry.vector)) >= 75) ringPts.push([sx, sy]);
      if (shade && selectedEntry) {
        // Top 10% of pairs (Similar or better) at full strength, a typical pair faint, the rest nearly gone.
        const pct = styleMatchPercentile(similarityIndex(selectedEntry.vector, p.entry.vector));
        a = pct >= 90 ? 0.95 : pct >= 75 ? 0.55 : pct >= 50 ? 0.28 : 0.1;
      }
      const bk = `${hue}-${a}`;
      let b = batches.get(bk);
      if (!b) batches.set(bk, (b = { hue, alpha: a, pts: [] }));
      b.pts.push([sx, sy]);
    }
    for (const b of batches.values()) {
      ctx.fillStyle = `hsl(${b.hue} 92% 62% / ${b.alpha})`;
      ctx.beginPath();
      for (const [sx, sy] of b.pts) {
        ctx.moveTo(sx + dotR, sy);
        ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    if (ringPts.length) {
      ctx.strokeStyle = "rgba(244,241,234,0.9)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const [sx, sy] of ringPts) { ctx.moveTo(sx + dotR + 2.5, sy); ctx.arc(sx, sy, dotR + 2.5, 0, Math.PI * 2); }
      ctx.stroke();
    }

    if (selectedPoint) {
      const [rx, ry] = screenOf(selectedPoint);
      ctx.strokeStyle = "rgba(255,138,61,0.7)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const n of neighbors) {
        const np = pointByKey.get(playerSeasonKey(n.player_id, n.season));
        if (!np) continue;
        const [nx, ny] = screenOf(np);
        ctx.moveTo(rx, ry);
        ctx.lineTo(nx, ny);
      }
      ctx.stroke();

      // Top matches: larger dots plus a name label for the first few,
      // skipping any label that would collide with one already placed.
      ctx.font = "600 12px Inter Variable, ui-sans-serif, system-ui, sans-serif";
      ctx.textBaseline = "middle";
      // The selected-player card is reserved space, like an already-placed label.
      // The selected-player card and his ring are reserved space, like already-placed labels.
      const placed: Rect[] = [selectedCardRect(rx, ry, size.w, size.h), { x: rx - 19, y: ry - 19, w: 38, h: 38 }];
      neighbors.forEach((n, i) => {
        const np = pointByKey.get(playerSeasonKey(n.player_id, n.season));
        if (!np) return;
        const [nx, ny] = screenOf(np);
        ctx.fillStyle = `hsl(${hueForPosGroup(n.pos_group)} 90% 58%)`;
        ctx.beginPath();
        ctx.arc(nx, ny, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f4f1ea";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (i >= (size.w < 560 ? 2 : LABELLED_MATCHES)) return; // fewer labels on a narrow map
        const label = mapName(n.player, size.w < 560);
        const tw = ctx.measureText(label).width;
        // Right of the dot first, then the opposite side; otherwise no label.
        const candidates: Rect[] = [
          { x: nx + 9, y: ny - 8, w: tw + 6, h: 16 },
          { x: nx - 9 - (tw + 6), y: ny - 8, w: tw + 6, h: 16 },
        ];
        const box = candidates.find(
          (c) =>
            c.x >= 2 && c.x + c.w <= size.w - 2 && c.y >= 2 && c.y + c.h <= size.h - 2 &&
            !placed.some((o) => rectsOverlap(c, o)),
        );
        if (!box) return;
        placed.push(box);
        labelRectsRef.current.set(playerSeasonKey(n.player_id, n.season), box);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(11,13,18,0.9)";
        ctx.strokeText(label, box.x + 3, ny);
        ctx.fillStyle = "#e7e4da";
        ctx.fillText(label, box.x + 3, ny);
      });

      // Reference player-season: an orange ring, a soft disc and a white dot.
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.arc(rx, ry, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ff8a3d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = `hsl(${hueForPosGroup(selectedPoint.entry.pos_group)} 90% 60%)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (hoveredPoint && hoveredPoint.key !== selectedKey) {
      const [hx, hy] = screenOf(hoveredPoint);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [visiblePoints, size, screenOf, selectedKey, selectedPoint, selectedEntry, hoveredPoint, matchRank, neighbors, mapName, pointByKey, view.season, view.window]);

  /** The one hit test: top-match labels first (they are drawn on the canvas),
   * then the nearest visible dot in rendered pixels, so a tap is forgiving
   * without enlarging any dot and zoom level never changes the target size.
   * Emphasised dots get the full radius, faint background dots half. */
  const nearestPoint = useCallback(
    (clientX: number, clientY: number, radius: number): MapPoint | null => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      for (const [key, r] of labelRectsRef.current) {
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
          const p = pointByKey.get(key);
          if (p) return p;
        }
      }
      let best: MapPoint | null = null;
      let bestD = Infinity;
      for (const p of visiblePoints) {
        const emphasised = p.key === selectedKey || matchRank.has(p.key) || p.entry.season === view.season;
        const limit = emphasised ? radius : radius * BACKGROUND_HIT_FACTOR;
        const [sx, sy] = screenOf(p);
        const d = (sx - px) ** 2 + (sy - py) ** 2;
        if (d <= limit * limit && (d < bestD || (d === bestD && best && p.key < best.key))) {
          best = p;
          bestD = d;
        }
      }
      return best;
    },
    [visiblePoints, screenOf, pointByKey, matchRank, selectedKey, view.season],
  );

  const hoverFrameRef = useRef(0);
  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType !== "mouse") return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(hoverFrameRef.current);
    hoverFrameRef.current = requestAnimationFrame(() => {
      setHoveredKey(nearestPoint(clientX, clientY, HIT_RADIUS_MOUSE)?.key ?? null);
    });
  }

  // Click priority: a hit on a point or label decides first (selected -> toggle
  // off, another -> switch); only a true click on empty map clears. A press that
  // travelled past CLICK_SLOP was a pan and changes nothing.
  function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_SLOP) return;
    window.clearTimeout(pendingClearRef.current);
    if (e.detail > 1) return; // second click of a double-click: that is a zoom
    const native = e.nativeEvent as PointerEvent;
    const radius = native.pointerType && native.pointerType !== "mouse" ? HIT_RADIUS_TOUCH : HIT_RADIUS_MOUSE;
    const hit = nearestPoint(e.clientX, e.clientY, radius);
    if (hit) {
      if (hit.key === selectedKey) update({ player: null });
      else update({ season: hit.entry.season, player: hit.entry.player_id });
      return;
    }
    if (!selectedPoint) return;
    // The name card sits over the map but is not "empty space".
    const rect = e.currentTarget.getBoundingClientRect();
    const [sx, sy] = screenOf(selectedPoint);
    const card = selectedCardRect(sx, sy, size.w, size.h);
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px >= card.x && px <= card.x + card.w && py >= card.y && py <= card.y + card.h) return;
    pendingClearRef.current = window.setTimeout(() => update({ player: null }), EMPTY_CLICK_DELAY);
  }

  function resetMapPosition() {
    const canvas = canvasRef.current;
    const zoom = zoomRef.current;
    if (!canvas || !zoom) return;
    const sel = d3.select(canvas);
    if (prefersReducedMotion()) sel.call(zoom.transform, d3.zoomIdentity);
    else sel.transition().duration(260).ease(d3.easeCubicInOut).call(zoom.transform, d3.zoomIdentity);
  }

  /** Zoom buttons: the same zoom behaviour as wheel/pinch, about the map's centre (instant with reduced motion). */
  function zoomBy(k: number) {
    const canvas = canvasRef.current;
    const zoom = zoomRef.current;
    if (!canvas || !zoom) return;
    const sel = d3.select(canvas);
    if (prefersReducedMotion()) sel.call(zoom.scaleBy, k);
    else sel.transition().duration(240).ease(d3.easeCubicInOut).call(zoom.scaleBy, k);
  }

  // ---- controls ---------------------------------------------------------
  function handleSeasonChange(season: number) {
    // The reference stays selected when that player also qualified in the new season.
    update((cur) => ({
      season,
      player: cur.player && poolByKey.has(playerSeasonKey(cur.player, season)) ? cur.player : null,
    }));
  }

  // One search pick does the whole flow: switch to the player's real season,
  // select the real point, and drop only the filters that would hide them.
  // The "moved to their nearest season" notice belongs to the exact player and season it describes: it shows only while
  // the map still shows that pair, so changing the season, the player or the window (All seasons), or going Back, can't
  // leave it naming a season that is no longer on screen (ChatGPT Work, Dec 2026: O'Neal, changed to 1999-00 by hand,
  // still read "moved to 2010-11").
  const [searchNoteFor, setSearchNote] = useState<{ text: string; player: string; season: number } | null>(null);
  const [moreFilters, setMoreFilters] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const handleAutocompleteSelect = useCallback(
    (picked: PlayerAutocompleteSelection) => {
      setSearchNote(
        picked.season !== view.season
          ? { text: `${picked.name} isn't on the map for ${seasonLabel(view.season)}, so it moved to ${seasonLabel(picked.season)}, their nearest qualified season.`, player: picked.id, season: picked.season }
          : null,
      );
      const entry = poolByKey.get(playerSeasonKey(picked.id, picked.season));
      update((cur) => ({
        season: picked.season,
        player: picked.id,
        archetype: entry && cur.archetype && cur.archetype !== entry.archetype ? null : cur.archetype,
        pos: entry && cur.pos && cur.pos !== entry.pos_group ? null : cur.pos,
      }));
      setTransform(d3.zoomIdentity);
      const canvas = canvasRef.current;
      if (canvas && zoomRef.current) d3.select(canvas).call(zoomRef.current.transform, d3.zoomIdentity);
    },
    [poolByKey, update, view.season],
  );

  // A followed player with a season he has no map record for (a hand-edited or old link, ?player= with no season, or a
  // season like "abc"): open his latest season on the map instead, and say so when a real season was asked for. An
  // unknown player id, or one never on the map, is dropped rather than leaving an empty panel.
  useEffect(() => {
    if (!index || !view.player || view.player === exampleId) return;
    const entry = index[view.player];
    const options = playerSeasonOptions(entry, "map");
    if (options.includes(view.season)) return;
    if (!options.length) {
      update({ player: null });
      return;
    }
    const asked = seasonParam(new URLSearchParams(window.location.search).get("season"));
    const { season } = resolvePlayerSeason(options, asked);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the note describes the correction made just here
    setSearchNote(asked != null ? { text: `${entry.name} has no Player Map season in ${seasonLabel(asked)}, so the map shows ${seasonLabel(season!)}, his latest.`, player: view.player, season: season! } : null);
    update({ season: season! });
  }, [index, view.player, view.season, exampleId, update]);

  // The Season control lists every season while the map shows everyone (or the opening example); once a player is
  // followed (searched, clicked or linked) it lists only his seasons on the map, so it never offers a year he didn't play
  // (owner, Phase 2: O'Neal's list ran to 2025-26). Clearing the player brings back every season.
  const followedEntry = view.player && view.player !== exampleId ? index?.[view.player] ?? null : null;
  const followedSeasons = followedEntry ? playerSeasonOptions(followedEntry, "map") : null;
  const seasons = followedSeasons && followedSeasons.length ? [...followedSeasons].reverse() : Array.from({ length: SEASON_MAX - SEASON_MIN + 1 }, (_, i) => SEASON_MIN + i).reverse();
  const filtersActive = view.archetype != null || view.pos != null;
  const [lo, hi] = windowBounds(view.window, view.season, SEASON_MIN, SEASON_MAX);
  const noteMatches = !!searchNoteFor && view.player === searchNoteFor.player && view.season === searchNoteFor.season && view.window === "season";
  const searchNote = noteMatches ? searchNoteFor!.text : "";
  // One-shot: once the map leaves that player/season, the notice is discarded, so coming back to the same season by hand
  // doesn't bring back an explanation of a move the user didn't just make.
  // (React's "adjust state while rendering" pattern: guarded, so it settles in one extra render.)
  if (searchNoteFor && !noteMatches) setSearchNote(null);
  const rangeLabel =
    view.window === "season"
      ? `${seasonLabel(view.season)} only`
      : `${seasonLabel(lo)} to ${seasonLabel(hi)}`;

  const loadFailed = poolError || galaxyFailed;
  const loading = !loadFailed && (pool.length === 0 || (needsGalaxy && !galaxyForSeason));
  const playerSeasons = view.player ? playerSeasonOptions(index?.[view.player], "map") : null;

  const selectClass =
    "min-h-11 rounded-md border border-line-strong bg-arena-panel px-3 py-2 text-base text-ink-light outline-none focus:border-court-orange sm:text-sm";

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
      <PageHeader
        title="Player Map"
        sub={<>Each dot is one player&rsquo;s season{view.window === "season" ? ` in ${seasonLabel(view.season)}` : `, ${rangeLabel}`}. The closer two dots, the more alike those players played. <Link href="/methodology#player-map" className="text-court-orange-bright hover:underline">How it works</Link></>}
      />

      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:flex-wrap xl:items-center">
        <PlayerAutocomplete
          placeholder="Search any player, any season…"
          label="Search the Player Map"
          seasonPool="qualified"
          preferredSeason={view.season}
          onSelect={handleAutocompleteSelect}
          className="w-full sm:max-w-sm xl:w-72"
        />

        <div className="grid grid-cols-2 gap-2 [@media(max-width:17.5em)]:grid-cols-1 sm:flex sm:flex-wrap sm:items-center">
          <select
            aria-label="Season"
            title={followedEntry ? `${followedEntry.name}\u2019s seasons on the map` : undefined}
            data-map-season
            value={view.season}
            onChange={(e) => handleSeasonChange(clampSeason(parseInt(e.target.value, 10)))}
            className={selectClass}
          >
            {followedEntry && followedSeasons?.length ? (
              <optgroup label={`${followedEntry.name}\u2019s seasons`}>{seasons.map((s) => <option key={s} value={s}>{seasonLabel(s)}</option>)}</optgroup>
            ) : seasons.map((s) => <option key={s} value={s}>{seasonLabel(s)}</option>)}
          </select>

          <button
            type="button"
            className="btn btn-secondary min-h-11 px-3 py-2 text-sm sm:hidden!"
            aria-expanded={moreFilters}
            aria-controls="map-more-filters"
            onClick={() => setMoreFilters((o) => !o)}
          >
            Filters{filtersActive ? ` (${(view.archetype ? 1 : 0) + (view.pos ? 1 : 0)})` : ""}
          </button>

          <div id="map-more-filters" className={`${moreFilters ? "col-span-2 grid grid-cols-2 gap-2" : "hidden"} sm:contents`}>
          <select
            aria-label="Playing style"
            value={view.archetype ?? "any"}
            onChange={(e) => update({ archetype: e.target.value === "any" ? null : e.target.value })}
            className={selectClass}
          >
            <option value="any">All playing styles</option>
            {archetypes.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>

          <select
            aria-label="Position"
            value={view.pos ?? "any"}
            onChange={(e) => update({ pos: e.target.value === "any" ? null : e.target.value })}
            className={selectClass}
          >
            <option value="any">All positions</option>
            <option value="Guard">Guards</option>
            <option value="Wing">Wings</option>
            <option value="Big">Bigs</option>
          </select>
          </div>

          {filtersActive && (
            <button onClick={() => update({ archetype: null, pos: null })} className="btn btn-secondary min-h-11 px-3 py-2 text-sm text-court-orange-bright">
              Clear filters
            </button>
          )}
        </div>

        <div role="group" aria-label="Compare across" className="flex flex-wrap items-center gap-1.5 xl:ml-auto">
          <span className="mr-1 text-sm text-stone-light">Across</span>
          {COMPARE_WINDOWS.map((w) => {
            const active = view.window === w;
            return (
              <button
                key={w}
                type="button"
                aria-pressed={active}
                onClick={() => update({ window: w })}
                className={`min-h-11 rounded-md border px-2.5 py-2 text-sm transition-colors sm:px-3 ${
                  active
                    ? "border-court-orange bg-court-orange/15 font-medium text-ink"
                    : "border-line-strong text-ink-light hover:border-court-orange"
                }`}
              >
                <span className="sm:hidden">{WINDOW_SHORT[w]}</span><span className="hidden sm:inline">{WINDOW_LABELS[w]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {searchNote && <p role="status" data-testid="map-search-note" className="mb-3 text-sm text-court-orange-bright">{searchNote}</p>}

      {loadFailed && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-line-strong bg-arena-panel px-4 py-3 text-sm text-stone-light">
          <span>{poolError ? "Couldn't load the player data." : "Couldn't load this season's data."}</span>
          <button
            onClick={() => {
              if (poolError) setPoolAttempt((n) => n + 1);
              if (galaxyFailed) setGalaxyAttempt((n) => n + 1);
              setPoolError(false);
              setGalaxyError(false);
            }}
            className="shrink-0 rounded-md border border-line-strong px-3 py-2 text-sm font-medium text-ink-light hover:border-court-orange"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
      <div ref={containerRef} className="relative min-w-0 overflow-hidden rounded-2xl border border-line bg-arena-bg-raised" style={{ height: size.h }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`Player Map showing ${visiblePoints.length.toLocaleString()} qualified player-seasons (${rangeLabel}) positioned by playing-style similarity. Closest matches for the selected player are listed below the map.`}
          style={{ width: size.w, height: size.h }}
          className="block touch-pan-y cursor-pointer"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            cancelAnimationFrame(hoverFrameRef.current);
            setHoveredKey(null);
          }}
          onPointerDown={(e) => {
            pointerDownRef.current = { x: e.clientX, y: e.clientY };
          }}
          onClick={handleCanvasClick}
          onDoubleClick={() => window.clearTimeout(pendingClearRef.current)}
        />

        {selectedPoint && (() => {
          // Positioned from the dot's rendered pixel position (not inside the
          // zoomed layer), so it stays one readable size and inside the map.
          const [sx, sy] = screenOf(selectedPoint);
          const card = selectedCardRect(sx, sy, size.w, size.h);
          return (
            <div
              className="pointer-events-none absolute rounded-lg border border-line-strong bg-arena-panel-strong px-3 py-2 text-sm leading-tight shadow-xl"
              style={{ left: card.x, top: card.y, width: card.w }}
            >
              <p className="truncate font-semibold text-ink-light" title={selectedPoint.entry.player}>{mapName(selectedPoint.entry.player, size.w < 560)}</p>
              <p className="tabular text-stone-light">{seasonLabel(selectedPoint.entry.season)}</p>
            </div>
          );
        })()}

        {hoveredPoint && hoveredPoint.key !== selectedKey && (() => {
          const [hx, hy] = screenOf(hoveredPoint);
          const tipW = 190;
          const tipH = 56;
          const above = hy - tipH - 12 >= 4;
          const top = above ? hy - tipH - 12 : Math.min(size.h - tipH - 4, hy + 14);
          const left = Math.max(4, Math.min(size.w - tipW - 4 - (top + tipH > size.h - ZOOM_ZONE.h ? ZOOM_ZONE.w : 0), hx - tipW / 2));
          return (
            <div
              className="pointer-events-none absolute rounded-lg border border-line-strong bg-arena-panel-strong px-3 py-2 text-sm leading-tight shadow-xl"
              style={{ left, top, width: tipW }}
            >
              <p className="truncate font-semibold text-ink-light">{hoveredPoint.entry.player}</p>
              <p className="tabular truncate text-stone-light">
                {seasonLabel(hoveredPoint.entry.season)} · {hoveredPoint.entry.archetype}
              </p>
            </div>
          );
        })()}

        <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-lg border border-line-strong bg-arena-bg/90" role="group" aria-label="Map zoom">
          <button type="button" onClick={() => zoomBy(1.6)} className="flex h-11 w-11 items-center justify-center text-lg text-ink-light hover:bg-arena-panel hover:text-ink" aria-label="Zoom in">+</button>
          <button type="button" onClick={() => zoomBy(1 / 1.6)} className="flex h-11 w-11 items-center justify-center border-t border-line text-lg text-ink-light hover:bg-arena-panel hover:text-ink" aria-label="Zoom out">−</button>
          <button type="button" onClick={resetMapPosition} className="flex h-11 w-11 items-center justify-center border-t border-line text-xs text-ink-light hover:bg-arena-panel hover:text-ink" aria-label="Reset map position">⟲</button>
        </div>

        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-stone-light">Loading…</div>
        )}
        {!loading && !loadFailed && visiblePoints.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-stone-light">
            No players match these filters.
          </div>
        )}
      </div>

      <aside aria-label="Selected player" className="min-w-0 lg:sticky lg:top-20">
      {view.player && pool.length > 0 && !selectedEntry && (
        <p className="rounded-2xl border border-line bg-arena-panel p-5 text-sm text-stone-light">
          That player isn&rsquo;t on the map for {seasonLabel(view.season)}. Pick a season or search for another player.
        </p>
      )}

      {!view.player && (
        <div className="rounded-3xl bg-arena-panel/60 p-5 text-sm text-stone-light" data-testid="map-empty">
          <p className="masthead font-display text-2xl leading-none text-ink">Pick a player</p>
          <p className="mt-2">Click any dot, or search above. You&rsquo;ll see his team, his playing style and the players who played most like him.</p>
          <ul className="mt-3 space-y-1 text-xs">
            <li>Drag to move, scroll or pinch to zoom.</li>
            <li>Change the season or widen the window to compare across eras.</li>
          </ul>
        </div>
      )}

      {selectedEntry && (
        <div key={playerSeasonKey(selectedEntry.player_id, selectedEntry.season)} className="arrive rounded-3xl bg-arena-panel/80 p-5" data-testid="map-selected">
          {exampleId === selectedEntry.player_id && <p className="mb-3 inline-flex rounded-full bg-court-orange/15 px-3 py-1 text-xs font-semibold text-court-orange-bright" data-testid="map-example">Example · click any dot to change</p>}
          <div className="flex items-center gap-4 [@media(max-width:17.5em)]:flex-wrap">
            <PlayerPhoto playerId={selectedEntry.player_id} name={selectedEntry.player} posGroup={selectedEntry.pos_group} team={selRecord?.team ?? null} season={selRecord?.season ?? null} size={112} shape="wide" rounded="lg" decorative />
            <div className="min-w-0">
              <p className="name-fit-box masthead font-display text-2xl leading-[0.95] text-ink"><FitName name={selectedEntry.player} /></p>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-light">{selRecord ? <><TeamLogo abbrev={selRecord.team} season={selRecord.season} size={16} />{teamLabel(selRecord.team)} ·</> : null} {selectedEntry.pos_group}</p>
              <p className="text-xs text-stone">Playing style: <span className="text-ink-light">{selectedEntry.archetype}</span></p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              {playerSeasons && playerSeasons.length > 1 ? (
                <select
                  aria-label={`Season for ${selectedEntry.player}`}
                  value={view.season}
                  onChange={(e) => update({ season: clampSeason(parseInt(e.target.value, 10)) })}
                  className={selectClass}
                >
                  {[...playerSeasons].reverse().map((s) => <option key={s} value={s}>{seasonLabel(s)}</option>)}
                </select>
              ) : (
                <p className="tabular text-sm text-stone">{seasonLabel(selectedEntry.season)}</p>
              )}
              {/* Clearing the player gives the Season control every season again. */}
              <button type="button" onClick={() => update({ player: null })} className="tap-target-44 text-xs font-semibold text-stone-light hover:text-white" aria-label={`Clear ${selectedEntry.player} and show every season`} data-map-clear-player>Clear player</button>
              </div>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2 [@media(max-width:17.5em)]:grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] border-y border-white/5 py-3 text-center" aria-label={`${selectedEntry.player}, ${seasonLabel(selectedEntry.season)} per game`}>
            {([["PTS", selRecord?.basic.pts, fmt1], ["AST", selRecord?.basic.ast, fmt1], ["3P%", selRecord?.basic.x3p_percent, (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`)]] as const).map(([k, v, f]) => (
              <div key={k}>
                <dt className="text-[11px] font-semibold tracking-[0.08em] text-stone">{k}</dt>
                <dd className="font-display text-2xl leading-tight text-ink tabular">{selRecord ? f(v ?? null) : "…"}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-2 [@media(max-width:17.5em)]:grid-cols-1">
            <Link href={`/player/${selectedEntry.player_id}/${selectedEntry.season}`} className="btn btn-primary min-h-11 px-3 py-2 text-center text-sm">
              Profile →
            </Link>
            {neighbors[0] ? (
              <Link href={`/compare?a=${playerSeasonKey(selectedEntry.player_id, selectedEntry.season)}&b=${playerSeasonKey(neighbors[0].player_id, neighbors[0].season)}`} className="btn btn-secondary min-h-11 px-3 py-2 text-center text-sm" aria-label={`Compare with ${neighbors[0].player}, his closest match`}>
                Compare
              </Link>
            ) : (
              <Link href={`/career/${selectedEntry.player_id}?season=${selectedEntry.season}`} className="btn btn-secondary min-h-11 px-3 py-2 text-center text-sm">Career</Link>
            )}
          </div>
          <Link href={`/career/${selectedEntry.player_id}?season=${selectedEntry.season}`} className="mt-2 inline-flex min-h-9 items-center text-sm text-stone hover:text-court-orange-bright">Career explorer →</Link>

          <h2 className="mt-5 text-xs font-semibold uppercase tracking-[0.08em] text-ink-light">Closest playing styles</h2>
          <p className="text-xs text-stone-light">Across {rangeLabel} · Style Match out of 100 (similarity, not a %) · select one to compare</p>
          {neighbors.length === 0 ? (
            <p className="mt-2 text-sm text-stone-light">No other players to compare in this range.</p>
          ) : (
            <ol className="mt-2 divide-y divide-line">
              {neighbors.map((n) => (
                <li key={playerSeasonKey(n.player_id, n.season)}>
                  <Link
                    href={`/compare?a=${playerSeasonKey(selectedEntry.player_id, selectedEntry.season)}&b=${playerSeasonKey(n.player_id, n.season)}`}
                    aria-label={`Compare ${selectedEntry.player} with ${n.player}, ${seasonLabel(n.season)}: Style Match ${Math.round(n.similarity)} out of 100, ${styleMatchContext(n.similarity).toLowerCase()}`}
                    className="ix-row group -mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-ink-light"
                  >
                    <SeasonPlayerPhoto playerId={n.player_id} name={n.player} posGroup={n.pos_group} season={n.season} size={36} rounded="lg" decorative />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{n.player}</span>
                      <span className="flex items-center gap-1 text-xs text-stone tabular"><SeasonTeamBadge playerId={n.player_id} season={n.season} size={13} />{seasonLabel(n.season)}</span>
                    </span>
                    <span className="font-display text-xl tabular text-court-orange-bright">{Math.round(n.similarity)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      </aside>
      </div>

      <p className="mt-6 text-sm text-stone-light" aria-live="polite">
        {loading ? "Loading players…" : `${visiblePoints.length.toLocaleString()} player seasons shown`} (each {GALAXY_MIN_GAMES}+ games and {GALAXY_MIN_MINUTES}+ minutes) · drag to move, scroll or pinch to zoom.
        {" "}Distances on the map are approximate; for an exact score between two players, use Compare.
      </p>

      {!loading && visiblePoints.length > 0 && (
        <details className="mt-4" onToggle={(e) => setListOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-ink-light hover:text-ink">Players on this map, as a list</summary>
          {listOpen && (
            <ul className="mt-2 grid max-h-96 gap-x-6 overflow-y-auto border-y border-line py-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {[...visiblePoints].sort((x, y) => x.entry.player.localeCompare(y.entry.player) || x.entry.season - y.entry.season).map((p) => (
                <li key={playerSeasonKey(p.entry.player_id, p.entry.season)}>
                  <button type="button" onClick={() => update({ player: p.entry.player_id, season: p.entry.season })} className="flex min-h-9 w-full items-baseline justify-between gap-2 text-left text-ink-light hover:text-ink">
                    <span className="truncate">{p.entry.player}</span>
                    <span className="shrink-0 text-xs text-stone tabular">{seasonLabel(p.entry.season)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </div>
  );
}

export default function GalaxyPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8 text-sm text-stone-light">Loading…</div>}>
      <GalaxyPageInner />
    </Suspense>
  );
}
