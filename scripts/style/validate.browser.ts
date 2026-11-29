/**
 * Browser validation harness for current-season Style Match inputs (see docs/qa/court-dna-2/style-match/).
 *
 * Runs in a basketball-reference.com tab, because that page's origin can read Basketball-Reference's season
 * tables directly, while the parquet source (basketball-data.billmill.org) and GitHub raw files allow
 * cross-origin reads. This build environment can't reach either host, so the comparison runs where the data
 * is and only summaries leave the browser.
 *
 * Build: npx esbuild scripts/style/validate.browser.ts --bundle --format=esm --outfile=docs/qa/court-dna-2/style-match/browser/validate.bundle.js
 */
import { buildSeason, boxFeatures, emptyBox, addBox, possessions, publishedMinutes, type Feature, type PlayerSeason, type TeamContext } from "../../lib/style/features";
import { standardize, isQualified } from "../../lib/style/cohort";
import { playerGames, teamGames, shotGames, PLAYER_GAME_COLUMNS, TEAM_GAME_COLUMNS, SHOT_EVENT_COLUMNS } from "../../lib/style/llimllibRows";
import { normalizeName } from "../../lib/live/nameKey";
import { SIMILARITY_FEATURES } from "../../lib/config";
import { similarityIndex, type FeatureVector } from "../../lib/similarity";

const SRC = "https://basketball-data.billmill.org/nba/stats/";
const GH = "https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/";
const LL = "https://raw.githubusercontent.com/llimllib/nba_data/main/pipeline/";
const FEATURES = SIMILARITY_FEATURES as readonly Feature[];

type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let hp: any, hc: any;

async function libs() {
  if (!hp) {
    hp = await import(/* @vite-ignore */ "https://esm.sh/hyparquet@1.33.0" as string);
    hc = await import(/* @vite-ignore */ "https://esm.sh/hyparquet-compressors@1.1.3" as string);
  }
}

async function readTable(table: string, season: number, columns?: string[]): Promise<Row[]> {
  await libs();
  const file = await hp.asyncBufferFromUrl({ url: `${SRC}${table}/season=${season}/data.parquet` });
  return hp.parquetReadObjects({ file, columns, compressors: hc.compressors });
}

export interface SourceSeason {
  season: number;
  build: ReturnType<typeof buildSeason>;
  names: Map<string, string>;
  abbrevs: Map<string, string>;
  incomplete: { player: number; team: number };
  raw: { pg: ReturnType<typeof playerGames>["rows"]; tg: ReturnType<typeof teamGames>["rows"]; sg: ReturnType<typeof shotGames> };
}

export async function loadSource(season: number, through?: string): Promise<SourceSeason> {
  const [pgl, tgl, ev, ps, ts] = await Promise.all([
    readTable("player_game_logs", season, PLAYER_GAME_COLUMNS),
    readTable("team_game_logs", season, TEAM_GAME_COLUMNS),
    readTable("game_events", season, SHOT_EVENT_COLUMNS),
    readTable("player_seasons", season, ["player_id", "name"]),
    readTable("team_seasons", season, ["team_id", "nba_abbrev"]),
  ]);
  const pg = playerGames(pgl);
  const tg = teamGames(tgl);
  const sg = shotGames(ev);
  const build = buildSeason({ playerGames: pg.rows, teamGames: tg.rows, shotGames: sg, through });
  return {
    season,
    build,
    names: new Map(ps.map((r) => [String(r.player_id), String(r.name ?? "")])),
    abbrevs: new Map(ts.map((r) => [String(r.team_id), String(r.nba_abbrev)])),
    incomplete: { player: pg.incomplete, team: tg.incomplete },
    raw: { pg: pg.rows, tg: tg.rows, sg },
  };
}

export interface BbrefRow {
  id: string;
  name: string;
  team: string;
  g: number;
  mp: number;
  v: Partial<Record<Feature | "x3par_adv", number | null>>;
}

const num = (s: string | undefined): number | null => {
  if (s == null || s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

async function bbrefTable(path: string, tableId: string): Promise<Record<string, string>[]> {
  const html = await (await fetch(path)).text();
  const doc = new DOMParser().parseFromString(html.replace(/<!--|-->/g, ""), "text/html");
  const t = doc.querySelector(`table#${tableId}`) as HTMLTableElement | null;
  if (!t) throw new Error(`No table ${tableId} at ${path}`);
  const out: Record<string, string>[] = [];
  for (const tr of Array.from(t.tBodies[0].rows)) {
    if (tr.classList.contains("thead")) continue;
    const rec: Record<string, string> = {};
    for (const c of Array.from(tr.cells)) {
      const k = (c as HTMLElement).dataset.stat;
      if (!k) continue;
      rec[k] = c.textContent ?? "";
      if (k === "name_display" || k === "player") rec._id = (c as HTMLElement).dataset.appendCsv ?? "";
    }
    if (rec._id) out.push(rec);
  }
  return out;
}

export async function loadBbref(season: number): Promise<{ rows: BbrefRow[]; keys: Record<string, string[]> }> {
  const [adv, per, sh] = await Promise.all([
    bbrefTable(`/leagues/NBA_${season}_advanced.html`, "advanced"),
    bbrefTable(`/leagues/NBA_${season}_per_poss.html`, "per_poss"),
    bbrefTable(`/leagues/NBA_${season}_shooting.html`, "shooting"),
  ]);
  const team = (r: Record<string, string>) => r.team_name_abbr ?? r.team_id ?? "";
  const key = (r: Record<string, string>) => `${r._id}|${team(r)}`;
  const perBy = new Map(per.map((r) => [key(r), r]));
  const shBy = new Map(sh.map((r) => [key(r), r]));
  const rows: BbrefRow[] = adv.map((a) => {
    const p = perBy.get(key(a)) ?? {};
    const s = shBy.get(key(a)) ?? {};
    return {
      id: a._id,
      name: a.name_display ?? a.player ?? "",
      team: team(a),
      g: num(a.games ?? a.g) ?? 0,
      mp: num(a.mp) ?? 0,
      v: {
        pts_per_100_poss: num(p.pts_per_poss),
        usg_percent: num(a.usg_pct),
        ts_percent: num(a.ts_pct),
        f_tr: num(a.fta_per_fga_pct),
        avg_dist_fga: num(s.avg_dist),
        percent_fga_from_x0_3_range: num(s.pct_fga_00_03),
        percent_fga_from_x3p_range: num(s.pct_fga_fg3a),
        x3par_adv: num(a.fg3a_per_fga_pct),
        ast_percent: num(a.ast_pct),
        tov_percent: num(a.tov_pct),
        trb_percent: num(a.trb_pct),
        stl_percent: num(a.stl_pct),
        blk_percent: num(a.blk_pct),
      },
    };
  });
  return { rows, keys: { adv: Object.keys(adv[0] ?? {}), per: Object.keys(per[0] ?? {}), sh: Object.keys(sh[0] ?? {}) } };
}

const isAgg = (team: string) => /^\dTM$/.test(team) || team === "TOT";
const BBREF_TO_NBA_ABBR: Record<string, string> = { BRK: "BKN", CHO: "CHA", PHO: "PHX" };

let idMapCache: Map<string, string> | null = null;
async function bbrefToNba(): Promise<Map<string, string>> {
  if (idMapCache) return idMapCache;
  const csv = await (await fetch(`${LL}player_ids.csv`)).text();
  idMapCache = new Map(
    csv
      .split("\n")
      .slice(1)
      .map((l) => l.split(","))
      .filter((c) => c[0] === "bbref")
      .map((c) => [c[1], c[2]]),
  );
  return idMapCache;
}

/** BBRef id -> NBA id: the source's reviewed map, else a unique normalized-name match within the season. */
async function mapIds(src: SourceSeason, rows: BbrefRow[]): Promise<{ map: Map<string, string>; unmapped: string[]; byName: number }> {
  const idMap = await bbrefToNba();
  const byName = new Map<string, string[]>();
  for (const [id, n] of src.names) {
    if (!src.build.players.has(id)) continue;
    const k = normalizeName(n);
    byName.set(k, [...(byName.get(k) ?? []), id]);
  }
  const map = new Map<string, string>();
  const unmapped: string[] = [];
  let nameMatches = 0;
  for (const r of rows) {
    if (map.has(r.id)) continue;
    const viaMap = idMap.get(r.id);
    if (viaMap && src.build.players.has(viaMap)) {
      map.set(r.id, viaMap);
      continue;
    }
    const cands = byName.get(normalizeName(r.name)) ?? [];
    if (cands.length === 1) {
      map.set(r.id, cands[0]);
      nameMatches++;
    } else unmapped.push(`${r.id}:${r.name}`);
  }
  return { map, unmapped: [...new Set(unmapped)], byName: nameMatches };
}

/** Half of Basketball-Reference's display precision, plus float slack: the tightest honest tolerance. */
const ROUNDING: Record<string, number> = {
  pts_per_100_poss: 0.05,
  usg_percent: 0.05,
  ts_percent: 0.0005,
  f_tr: 0.0005,
  avg_dist_fga: 0.05,
  percent_fga_from_x0_3_range: 0.0005,
  percent_fga_from_x3p_range: 0.0005,
  ast_percent: 0.05,
  tov_percent: 0.05,
  trb_percent: 0.05,
  stl_percent: 0.05,
  blk_percent: 0.05,
};

function stats(diffs: number[], tol: number) {
  const a = diffs.map(Math.abs).sort((x, y) => x - y);
  const q = (p: number) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN);
  const r = (x: number) => +x.toPrecision(3);
  return { n: a.length, within: a.filter((x) => x <= tol + 1e-9).length, p50: r(q(0.5)), p95: r(q(0.95)), max: r(q(1)) };
}

/** Engine value for one stint, against that team's totals. */
function stintValue(p: PlayerSeason, teamId: string, ctx: Map<string, TeamContext>, f: Feature): number | null {
  const s = p.stints.find((x) => x.teamId === teamId);
  if (!s) return null;
  if (f === "percent_fga_from_x3p_range") return s.box.fga > 0 ? s.box.fg3a / s.box.fga : null;
  return (boxFeatures(s.box, ctx.get(teamId)!)[f] as number | null) ?? null;
}

export interface Validation {
  season: number;
  ids: { mapped: number; byName: number; unmapped: string[] };
  single: Record<string, ReturnType<typeof stats>>;
  canonical: Record<string, ReturnType<typeof stats>>;
  traded: Record<string, Record<string, ReturnType<typeof stats>>>;
  eligibility: { bbref: number; engine: number; both: number; onlyBbref: string[]; onlyEngine: string[] };
  coverage: { leagueLocated: number; minQualified: number; belowFull: string[] };
  worst: Record<string, { id: string; team: string; engine: number | null; bbref: number | null }[]>;
}

export async function validate(season: number): Promise<Validation> {
  const [src, bb] = await Promise.all([loadSource(season), loadBbref(season)]);
  const { map, unmapped, byName } = await mapIds(src, bb.rows);
  const teamIdByAbbr = new Map<string, string>();
  for (const [tid, ab] of src.abbrevs) teamIdByAbbr.set(ab, tid);
  const ctx = src.build.teams;

  const single: Record<string, number[]> = {};
  const canon: Record<string, number[]> = {};
  const worst: Validation["worst"] = {};
  const consider = (bucket: Record<string, number[]>, f: string, e: number | null, b: number | null, id: string, team: string) => {
    if (e == null || b == null) return;
    (bucket[f] ??= []).push(e - b);
    if (bucket === canon) {
      const w = (worst[f] ??= []);
      w.push({ id, team, engine: +e.toFixed(4), bbref: b });
      w.sort((x, y) => Math.abs((y.engine ?? 0) - (y.bbref ?? 0)) - Math.abs((x.engine ?? 0) - (x.bbref ?? 0)));
      w.length = Math.min(w.length, 4);
    }
  };

  const bbQualified = new Set<string>();
  const tradedRows: { p: PlayerSeason; b: BbrefRow }[] = [];
  const multiTeamIds = new Set(bb.rows.filter((r) => isAgg(r.team)).map((r) => r.id));
  for (const b of bb.rows) {
    const nba = map.get(b.id);
    const p = nba ? src.build.players.get(nba) : undefined;
    const canonicalRow = isAgg(b.team) || !multiTeamIds.has(b.id);
    if (canonicalRow && isQualified(b.g, b.mp)) bbQualified.add(b.id);
    if (!p) continue;
    if (!isAgg(b.team)) {
      const tid = teamIdByAbbr.get(BBREF_TO_NBA_ABBR[b.team] ?? b.team);
      if (!tid) continue;
      for (const f of FEATURES) {
        if (f === "avg_dist_fga" || f === "percent_fga_from_x0_3_range") continue; // pbp features are compared on canonical rows
        consider(single, f, stintValue(p, tid, ctx, f), b.v[f] ?? null, b.id, b.team);
      }
    }
    if (canonicalRow) {
      for (const f of FEATURES) consider(canon, f, p.exact[f], b.v[f] ?? null, b.id, b.team);
      if (isAgg(b.team)) tradedRows.push({ p, b });
    }
  }

  // Alternatives for combined (traded) rows, to choose the rule empirically.
  const traded: Validation["traded"] = {};
  const variants: Record<string, (p: PlayerSeason, f: Feature) => number | null> = {
    minutesWeighted: (p, f) => p.exact[f],
    pooledTeams: (p, f) => {
      const t = emptyBox();
      const o = emptyBox();
      for (const s of p.stints) {
        addBox(t, ctx.get(s.teamId)!.team);
        addBox(o, ctx.get(s.teamId)!.opp);
      }
      return (boxFeatures(p.box, { team: t, opp: o, games: 0, poss: possessions(t, o) })[f] as number | null) ?? null;
    },
    stintGamesOnly: (p, f) => {
      // team totals restricted to the dates of each stint
      const t = emptyBox();
      const o = emptyBox();
      const lines = src.raw.tg;
      const byGame = new Map(lines.map((l) => [`${l.gameId}|${l.teamId}`, l]));
      for (const s of p.stints) {
        for (const l of lines) {
          if (l.teamId !== s.teamId || l.date < s.first || l.date > s.last) continue;
          const opp = byGame.get(`${l.gameId}|${l.oppTeamId}`);
          if (!opp) continue;
          addBox(t, l);
          addBox(o, opp);
        }
      }
      return (boxFeatures(p.box, { team: t, opp: o, games: 0, poss: possessions(t, o) })[f] as number | null) ?? null;
    },
  };
  for (const [name, fn] of Object.entries(variants)) {
    const d: Record<string, number[]> = {};
    for (const { p, b } of tradedRows) {
      for (const f of ["pts_per_100_poss", "usg_percent", "ast_percent", "trb_percent", "stl_percent", "blk_percent"] as Feature[]) {
        const e = fn(p, f);
        const v = b.v[f];
        if (e != null && v != null) (d[f] ??= []).push(e - v);
      }
    }
    traded[name] = Object.fromEntries(Object.entries(d).map(([f, x]) => [f, stats(x, ROUNDING[f])]));
  }

  const engQualified = new Set<string>();
  const nbaToBb = new Map([...map].map(([b, n]) => [n, b]));
  for (const p of src.build.players.values()) if (isQualified(p.games, publishedMinutes(p.box.min))) engQualified.add(nbaToBb.get(p.playerId) ?? `nba:${p.playerId}`);
  const both = [...bbQualified].filter((x) => engQualified.has(x));

  let located = 0;
  let fga = 0;
  let minQ = 1;
  const belowFull: string[] = [];
  for (const p of src.build.players.values()) {
    located += p.shots.located;
    fga += p.box.fga;
    if (isQualified(p.games, publishedMinutes(p.box.min)) && p.box.fga > 0) {
      const c = p.shots.located / p.box.fga;
      minQ = Math.min(minQ, c);
      if (c < 0.995) belowFull.push(`${nbaToBb.get(p.playerId) ?? p.playerId}:${c.toFixed(3)}`);
    }
  }

  const fin = (o: Record<string, number[]>) => Object.fromEntries(Object.entries(o).map(([f, x]) => [f, stats(x, ROUNDING[f])]));
  const v: Validation = {
    season,
    ids: { mapped: map.size, byName, unmapped: unmapped.slice(0, 20) },
    single: fin(single),
    canonical: fin(canon),
    traded,
    eligibility: {
      bbref: bbQualified.size,
      engine: engQualified.size,
      both: both.length,
      onlyBbref: [...bbQualified].filter((x) => !engQualified.has(x)).slice(0, 20),
      onlyEngine: [...engQualified].filter((x) => !bbQualified.has(x)).slice(0, 20),
    },
    coverage: { leagueLocated: +(located / fga).toFixed(5), minQualified: +minQ.toFixed(4), belowFull: belowFull.slice(0, 20) },
    worst,
  };
  (globalThis as Record<string, unknown>).__style ??= {};
  ((globalThis as Record<string, unknown>).__style as Record<number, unknown>)[season] = { v, src, bb, map };
  return v;
}

/**
 * End-to-end parity against COURT DNA's stored season: recomputes the season's z-scores from the source, then
 * compares them, and the resulting Style Match rankings, with the stored ones.
 */
export async function parity(season: number, ref = "court-dna-2", sample?: string[]) {
  const st = ((globalThis as Record<string, unknown>).__style as Record<number, { src: SourceSeason; map: Map<string, string> }>)?.[season];
  if (!st) throw new Error("Run validate(season) first");
  const stored: { player_id: string; player: string; qualified: boolean; g: number; mp: number; vector: Record<string, number> }[] = await (await fetch(`${GH}${ref}/public/data/seasons/${season}.json`)).json();
  const pool: { player_id: string; season: number; player: string; vector: Record<string, number> }[] = await (await fetch(`${GH}${ref}/public/data/similarity_pool.json`)).json();
  const nbaToBb = new Map([...st.map].map(([b, n]) => [n, b]));
  const members = [...st.src.build.players.values()].map((p) => ({ id: nbaToBb.get(p.playerId) ?? `nba:${p.playerId}`, games: p.games, minutes: publishedMinutes(p.box.min), features: p.features }));
  const cohort = standardize(members);
  if (!cohort.ok) return { ok: false, reason: cohort.reason };

  const dz: Record<string, number[]> = {};
  const storedQ = stored.filter((s) => s.qualified);
  for (const s of storedQ) {
    const z = cohort.z.get(s.player_id);
    if (!z) continue;
    for (const f of FEATURES) (dz[f] ??= []).push(z[f] - s.vector[f]);
  }

  // Rankings: query each stored qualified player with the recomputed vector vs the stored one, against the
  // stored pool (all seasons), excluding the player's own seasons as the app does by default.
  const top = (q: FeatureVector, self: string, n = 10) =>
    pool
      .filter((c) => c.player_id !== self)
      .map((c) => ({ k: `${c.player_id}_${c.season}`, s: similarityIndex(q, c.vector) }))
      .sort((a, b) => b.s - a.s || (a.k < b.k ? -1 : 1))
      .slice(0, n);
  const queries = (sample ?? storedQ.map((s) => s.player_id)).filter((id) => cohort.z.has(id));
  let top1 = 0;
  let overlapSum = 0;
  const scoreDiffs: number[] = [];
  const examples: unknown[] = [];
  for (const id of queries) {
    const s = storedQ.find((x) => x.player_id === id);
    if (!s) continue;
    const a = top(s.vector, id);
    const b = top(cohort.z.get(id)!, id);
    if (a[0].k === b[0].k) top1++;
    const setA = new Set(a.map((x) => x.k));
    overlapSum += b.filter((x) => setA.has(x.k)).length;
    for (const x of b) {
      const y = a.find((t) => t.k === x.k);
      if (y) scoreDiffs.push(x.s - y.s);
    }
    if (examples.length < 3) examples.push({ id, stored: a.slice(0, 3).map((x) => `${x.k}:${x.s.toFixed(1)}`), recomputed: b.slice(0, 3).map((x) => `${x.k}:${x.s.toFixed(1)}`) });
  }
  const zstats = Object.fromEntries(Object.entries(dz).map(([f, x]) => [f, stats(x, 0.05)]));
  return {
    ok: true,
    qualified: { stored: storedQ.length, recomputed: cohort.qualified.length },
    z: zstats,
    rankings: { queries: queries.length, top1Same: top1, meanOverlapAt10: +(overlapSum / Math.max(1, queries.length)).toFixed(2), score: stats(scoreDiffs, 0.5) },
    examples,
  };
}

Object.assign(globalThis, { styleQA: { validate, parity, loadSource, loadBbref, boxFeatures, possessions, buildSeason, standardize } });

/**
 * Early-season normalization backtest on a finished season. For each cutoff, every player qualified by then is
 * standardized twice from the SAME season-to-date statistics: against the cohort qualified by that date (what
 * the app would do) and against the full-season cohort (what the historical model used). The gap is the
 * distortion caused purely by an incomplete cohort. Matches use the historical pool before that season, as the
 * current season's matches do.
 */
export async function backtest(season: number, cutoffs: string[], ref = "court-dna-2") {
  const st = ((globalThis as Record<string, unknown>).__style as Record<number, { src: SourceSeason }>)?.[season];
  if (!st) throw new Error("Run validate(season) first");
  const pool: { player_id: string; season: number; vector: Record<string, number> }[] = (await (await fetch(`${GH}${ref}/public/data/similarity_pool.json`)).json()).filter((c: { season: number }) => c.season < season);
  const members = (b: ReturnType<typeof buildSeason>) => [...b.players.values()].map((p) => ({ id: p.playerId, games: p.games, minutes: publishedMinutes(p.box.min), features: p.features }));
  const full = standardize(members(st.src.build));
  if (!full.ok) throw new Error(full.reason);
  const top = (q: FeatureVector, n = 10) =>
    pool
      .map((c) => ({ k: `${c.player_id}_${c.season}`, s: similarityIndex(q, c.vector) }))
      .sort((a, b) => b.s - a.s || (a.k < b.k ? -1 : 1))
      .slice(0, n);
  const out = [];
  for (const d of cutoffs) {
    const b = buildSeason({ playerGames: st.src.raw.pg, teamGames: st.src.raw.tg, shotGames: st.src.raw.sg, through: d });
    const mem = members(b);
    const early = standardize(mem);
    if (!early.ok) {
      out.push({ d, qualified: early.qualified.length, ok: false, reason: early.reason });
      continue;
    }
    // Same as-of-date statistics, standardized against the full-season reference.
    const ref2 = full.reference;
    const gaps: number[] = [];
    let top1 = 0;
    let overlap = 0;
    let scoreGap = 0;
    let n = 0;
    for (const id of early.qualified) {
      const m = mem.find((x) => x.id === id)!;
      const ze = early.z.get(id)!;
      const zf = {} as Record<string, number>;
      for (const f of FEATURES) {
        const r = ref2[f];
        zf[f] = (Math.min(r.hi, Math.max(r.lo, m.features[f] as number)) - r.mean) / r.std;
      }
      gaps.push(FEATURES.reduce((a, f) => a + Math.abs(ze[f] - zf[f]), 0) / FEATURES.length);
      const a = top(ze);
      const c = top(zf);
      if (a[0].k === c[0].k) top1++;
      const set = new Set(c.map((x) => x.k));
      overlap += a.filter((x) => set.has(x.k)).length;
      scoreGap += Math.abs(a[0].s - c[0].s);
      n++;
    }
    gaps.sort((x, y) => x - y);
    const meanRefShift = Object.fromEntries(FEATURES.map((f) => [f, +((early.reference[f].mean - ref2[f].mean) / ref2[f].std).toFixed(3)]));
    out.push({
      d,
      teamGames: b.games,
      qualified: early.qualified.length,
      medianGap: +gaps[gaps.length >> 1].toFixed(3),
      p90Gap: +gaps[Math.floor(0.9 * (gaps.length - 1))].toFixed(3),
      top1: +(top1 / n).toFixed(3),
      overlapAt10: +(overlap / n).toFixed(2),
      topScoreGap: +(scoreGap / n).toFixed(2),
      meanRefShift,
    });
  }
  return out;
}
Object.assign((globalThis as unknown as Record<string, Record<string, unknown>>).styleQA, { backtest });
