// lib/style/features.ts
var BOX_KEYS = ["min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"];
function emptyBox() {
  return { min: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, reb: 0, ast: 0, tov: 0, stl: 0, blk: 0, pts: 0 };
}
function addBox(into, line) {
  for (const k of BOX_KEYS) into[k] += line[k];
}
function possessions(t, o) {
  const side = (a, b) => {
    const orbShare = a.oreb + b.dreb > 0 ? a.oreb / (a.oreb + b.dreb) : 0;
    return a.fga + 0.4 * a.fta - 1.07 * orbShare * (a.fga - a.fgm) + a.tov;
  };
  return 0.5 * (side(t, o) + side(o, t));
}
function ratio(num2, den) {
  return den > 0 && Number.isFinite(num2) && Number.isFinite(den) ? num2 / den : null;
}
function boxFeatures(p, ctx) {
  const { team: t, opp: o, poss } = ctx;
  const teamMinShare = p.min > 0 && t.min > 0 ? t.min / 5 / p.min : null;
  const onCourtFgm = t.min > 0 ? p.min / (t.min / 5) * t.fgm - p.fgm : 0;
  return {
    pts_per_100_poss: teamMinShare == null ? null : ratio(100 * p.pts * teamMinShare, poss),
    usg_percent: teamMinShare == null ? null : ratio(100 * (p.fga + 0.44 * p.fta + p.tov) * teamMinShare, t.fga + 0.44 * t.fta + t.tov),
    ts_percent: ratio(p.pts, 2 * (p.fga + 0.44 * p.fta)),
    f_tr: ratio(p.fta, p.fga),
    ast_percent: ratio(100 * p.ast, onCourtFgm),
    tov_percent: ratio(100 * p.tov, p.fga + 0.44 * p.fta + p.tov),
    trb_percent: teamMinShare == null ? null : ratio(100 * p.reb * teamMinShare, t.reb + o.reb),
    stl_percent: teamMinShare == null ? null : ratio(100 * p.stl * teamMinShare, poss),
    blk_percent: teamMinShare == null ? null : ratio(100 * p.blk * teamMinShare, o.fga - o.fg3a)
  };
}
function buildSeason(input) {
  const through = input.through ?? null;
  const inRange = (d) => through == null || d <= through;
  let duplicateRows = 0;
  const teamLine = /* @__PURE__ */ new Map();
  for (const r of input.teamGames) {
    if (!inRange(r.date)) continue;
    const k = `${r.gameId}|${r.teamId}`;
    if (teamLine.has(k)) {
      duplicateRows++;
      continue;
    }
    teamLine.set(k, r);
  }
  const complete = /* @__PURE__ */ new Set();
  const dropped = /* @__PURE__ */ new Set();
  for (const r of teamLine.values()) {
    if (teamLine.has(`${r.gameId}|${r.oppTeamId}`)) complete.add(r.gameId);
    else dropped.add(r.gameId);
  }
  const teams = /* @__PURE__ */ new Map();
  for (const r of teamLine.values()) {
    if (!complete.has(r.gameId)) continue;
    const opp = teamLine.get(`${r.gameId}|${r.oppTeamId}`);
    let c = teams.get(r.teamId);
    if (!c) teams.set(r.teamId, c = { team: emptyBox(), opp: emptyBox(), games: 0, poss: 0 });
    addBox(c.team, r);
    addBox(c.opp, opp);
    c.games++;
  }
  for (const c of teams.values()) c.poss = possessions(c.team, c.opp);
  const seen = /* @__PURE__ */ new Set();
  const players = /* @__PURE__ */ new Map();
  let lastDate = null;
  for (const r of input.playerGames) {
    if (!inRange(r.date) || !complete.has(r.gameId)) continue;
    const k = `${r.gameId}|${r.playerId}`;
    if (seen.has(k)) {
      duplicateRows++;
      continue;
    }
    seen.add(k);
    let p = players.get(r.playerId);
    if (!p) {
      p = {
        playerId: r.playerId,
        stints: [],
        box: emptyBox(),
        games: 0,
        shots: { attempts: 0, located: 0, distanceSum: 0, rim: 0, threes: 0 },
        features: {},
        exact: {},
        missing: {},
        lastGame: r.date
      };
      players.set(r.playerId, p);
    }
    let s = p.stints.find((x) => x.teamId === r.teamId);
    if (!s) p.stints.push(s = { teamId: r.teamId, box: emptyBox(), games: 0, first: r.date, last: r.date });
    addBox(s.box, r);
    addBox(p.box, r);
    s.games++;
    p.games++;
    if (r.date < s.first) s.first = r.date;
    if (r.date > s.last) s.last = r.date;
    if (r.date > p.lastGame) p.lastGame = r.date;
    if (lastDate == null || r.date > lastDate) lastDate = r.date;
  }
  for (const p of players.values()) p.stints.sort((a, b) => a.first < b.first ? -1 : a.first > b.first ? 1 : 0);
  for (const r of input.shotGames) {
    if (!seen.has(`${r.gameId}|${r.playerId}`)) continue;
    const p = players.get(r.playerId);
    p.shots.attempts += r.attempts;
    p.shots.located += r.located;
    p.shots.distanceSum += r.distanceSum;
    p.shots.rim += r.rim;
    p.shots.threes += r.threes;
  }
  for (const p of players.values()) computeFeatures(p, teams);
  return { players, teams, droppedGames: [...dropped].sort(), duplicateRows, games: complete.size, through: lastDate };
}
var BOX_FEATURES = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"];
var RATE_ON_TOTALS = /* @__PURE__ */ new Set(["ts_percent", "f_tr", "tov_percent"]);
function computeFeatures(p, teams) {
  const f = {};
  const missing = {};
  const own = boxFeatures(p.box, { team: emptyBox(), opp: emptyBox(), games: 0, poss: 0 });
  const perStint = p.stints.map((s) => ({ min: s.box.min, v: boxFeatures(s.box, teams.get(s.teamId)) }));
  for (const feat of BOX_FEATURES) {
    if (RATE_ON_TOTALS.has(feat)) {
      f[feat] = own[feat] ?? null;
    } else {
      let w = 0;
      let acc = 0;
      let ok = perStint.length > 0;
      for (const s of perStint) {
        const v = s.v[feat];
        if (s.min <= 0) continue;
        if (v == null) {
          ok = false;
          break;
        }
        w += s.min;
        acc += s.min * v;
      }
      f[feat] = ok && w > 0 ? acc / w : null;
    }
    if (f[feat] == null) missing[feat] = "zero denominator";
  }
  f.percent_fga_from_x3p_range = ratio(p.box.fg3a, p.box.fga);
  if (f.percent_fga_from_x3p_range == null) missing.percent_fga_from_x3p_range = "no field-goal attempts";
  f.avg_dist_fga = ratio(p.shots.distanceSum, p.shots.located);
  f.percent_fga_from_x0_3_range = ratio(p.shots.rim, p.shots.located);
  if (p.shots.located === 0) {
    missing.avg_dist_fga = "no located shots";
    missing.percent_fga_from_x0_3_range = "no located shots";
  }
  p.exact = f;
  p.features = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, publish(k, v)]));
  p.missing = missing;
}
var PUBLISHED_DECIMALS = {
  pts_per_100_poss: 1,
  usg_percent: 1,
  ts_percent: 3,
  f_tr: 3,
  avg_dist_fga: 1,
  percent_fga_from_x0_3_range: 3,
  percent_fga_from_x3p_range: 3,
  ast_percent: 1,
  tov_percent: 1,
  trb_percent: 1,
  stl_percent: 1,
  blk_percent: 1
};
function publish(feature, v) {
  if (v == null || !Number.isFinite(v)) return null;
  const d = PUBLISHED_DECIMALS[feature];
  const scaled = Number((v * 10 ** d).toPrecision(12));
  return Math.round(scaled) / 10 ** d;
}
function publishedMinutes(min) {
  return Math.round(Number(min.toPrecision(12)));
}

// lib/config.ts
var GALAXY_MIN_MINUTES = 500;
var GALAXY_MIN_GAMES = 20;
var FEATURE_GROUPS = [
  { name: "Scoring load", weight: 0.2, features: ["pts_per_100_poss", "usg_percent"] },
  { name: "Efficiency", weight: 0.1, features: ["ts_percent"] },
  {
    name: "Shot profile",
    weight: 0.25,
    features: ["f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range", "percent_fga_from_x3p_range"]
  },
  { name: "Playmaking / turnover style", weight: 0.2, features: ["ast_percent", "tov_percent"] },
  { name: "Rebounding", weight: 0.1, features: ["trb_percent"] },
  { name: "Defensive activity", weight: 0.15, features: ["stl_percent", "blk_percent"] }
];
var SIMILARITY_FEATURES = FEATURE_GROUPS.flatMap((g) => g.features);
var FEATURE_WEIGHTS = Object.fromEntries(
  FEATURE_GROUPS.flatMap((g) => g.features.map((f) => [f, g.weight / g.features.length]))
);
var WINSOR_LOWER_PCTILE = 0.01;
var WINSOR_UPPER_PCTILE = 0.99;
var SIMILARITY_SCALE = 20;

// lib/style/cohort.ts
function isQualified(games, minutes) {
  return minutes >= GALAXY_MIN_MINUTES && games >= GALAXY_MIN_GAMES;
}
function quantileLinear(sorted, q) {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
var clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function standardize(members) {
  const qualified = members.filter((m) => isQualified(m.games, m.minutes));
  const ids = qualified.map((m) => m.id);
  const reference = {};
  for (const f of SIMILARITY_FEATURES) {
    const vals = [];
    for (const m of qualified) {
      const v = m.features[f];
      if (typeof v !== "number" || !Number.isFinite(v)) return { ok: false, qualified: ids, reason: `Qualified player ${m.id} has no value for ${f}.` };
      vals.push(v);
    }
    if (vals.length < 5) return { ok: false, qualified: ids, reason: `Only ${vals.length} qualified players for ${f}.` };
    const sorted = [...vals].sort((a, b) => a - b);
    const lo = quantileLinear(sorted, WINSOR_LOWER_PCTILE);
    const hi = quantileLinear(sorted, WINSOR_UPPER_PCTILE);
    const clipped = vals.map((v) => clip(v, lo, hi));
    const mean = clipped.reduce((a, b) => a + b, 0) / clipped.length;
    const std = Math.sqrt(clipped.reduce((a, b) => a + (b - mean) * (b - mean), 0) / clipped.length);
    if (!(std > 1e-9)) return { ok: false, qualified: ids, reason: `Zero variance for ${f}.` };
    reference[f] = { lo, hi, mean, std, n: vals.length };
  }
  const z = /* @__PURE__ */ new Map();
  for (const m of members) {
    const v = {};
    let complete = true;
    for (const f of SIMILARITY_FEATURES) {
      const x = m.features[f];
      if (typeof x !== "number" || !Number.isFinite(x)) {
        complete = false;
        break;
      }
      const r = reference[f];
      v[f] = (clip(x, r.lo, r.hi) - r.mean) / r.std;
    }
    if (complete) z.set(m.id, v);
  }
  return { ok: true, qualified: ids, reference, z };
}

// lib/style/llimllibRows.ts
var PLAYER_GAME_COLUMNS = ["game_id", "player_id", "team_id", "game_date", "min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"];
var TEAM_GAME_COLUMNS = ["game_id", "team_id", "opp_team_id", "game_date", "min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"];
var SHOT_EVENT_COLUMNS = ["game_id", "person_id", "is_field_goal", "shot_value", "x", "y"];
var isRegularSeasonGame = (gameId) => String(gameId).startsWith("002");
function day(v) {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}
function box(r) {
  const out = {};
  for (const k of ["min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"]) {
    const v = r[k];
    if (v == null) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    out[k] = n;
  }
  return out;
}
function playerGames(rows) {
  const out = [];
  let incomplete = 0;
  for (const r of rows) {
    if (!isRegularSeasonGame(r.game_id) || r.player_id == null || r.team_id == null) continue;
    const b = box(r);
    if (!b) {
      incomplete++;
      continue;
    }
    out.push({ ...b, playerId: String(r.player_id), teamId: String(r.team_id), gameId: String(r.game_id), date: day(r.game_date) });
  }
  return { rows: out, incomplete };
}
function teamGames(rows) {
  const out = [];
  let incomplete = 0;
  for (const r of rows) {
    if (!isRegularSeasonGame(r.game_id) || r.team_id == null || r.opp_team_id == null) continue;
    const b = box(r);
    if (!b) {
      incomplete++;
      continue;
    }
    b.min *= 5;
    out.push({ ...b, teamId: String(r.team_id), oppTeamId: String(r.opp_team_id), gameId: String(r.game_id), date: day(r.game_date) });
  }
  return { rows: out, incomplete };
}
function shotGames(rows) {
  const acc = /* @__PURE__ */ new Map();
  for (const r of rows) {
    if (r.is_field_goal !== true || r.person_id == null || !isRegularSeasonGame(r.game_id)) continue;
    const playerId = String(r.person_id);
    const gameId = String(r.game_id);
    const k = `${gameId}|${playerId}`;
    let a = acc.get(k);
    if (!a) acc.set(k, a = { playerId, gameId, attempts: 0, located: 0, distanceSum: 0, rim: 0, threes: 0 });
    a.attempts++;
    if (Number(r.shot_value) === 3) a.threes++;
    const x = r.x;
    const y = r.y;
    if (x != null && y != null && Number.isFinite(Number(x)) && Number.isFinite(Number(y))) {
      const feet = Math.hypot(Number(x), Number(y)) / 10;
      a.located++;
      a.distanceSum += feet;
      if (feet < 3) a.rim++;
    }
  }
  return [...acc.values()];
}

// lib/live/nameKey.ts
function normalizeName(name) {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.'’`-]/g, " ").replace(/\b(jr|sr|ii|iii|iv|v)\b/g, " ").replace(/\s+/g, " ").trim();
}

// lib/similarity.ts
var TOTAL_WEIGHT = Object.values(FEATURE_WEIGHTS).reduce((a, b) => a + b, 0);
function weightedRmsDistance(a, b) {
  let acc = 0;
  for (const f of SIMILARITY_FEATURES) {
    const av = a[f];
    const bv = b[f];
    if (av == null || bv == null) continue;
    const diff = av - bv;
    acc += FEATURE_WEIGHTS[f] * (diff * diff);
  }
  return Math.sqrt(acc / TOTAL_WEIGHT);
}
function similarityIndex(a, b) {
  const dist = weightedRmsDistance(a, b);
  return Math.max(0, 100 - SIMILARITY_SCALE * dist);
}

// scripts/style/validate.browser.ts
var SRC = "https://basketball-data.billmill.org/nba/stats/";
var GH = "https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/";
var LL = "https://raw.githubusercontent.com/llimllib/nba_data/main/pipeline/";
var FEATURES = SIMILARITY_FEATURES;
var hp;
var hc;
async function libs() {
  if (!hp) {
    hp = await import(
      /* @vite-ignore */
      "https://esm.sh/hyparquet@1.33.0"
    );
    hc = await import(
      /* @vite-ignore */
      "https://esm.sh/hyparquet-compressors@1.1.3"
    );
  }
}
async function readTable(table, season, columns) {
  await libs();
  const file = await hp.asyncBufferFromUrl({ url: `${SRC}${table}/season=${season}/data.parquet` });
  return hp.parquetReadObjects({ file, columns, compressors: hc.compressors });
}
async function loadSource(season, through) {
  const [pgl, tgl, ev, ps, ts] = await Promise.all([
    readTable("player_game_logs", season, PLAYER_GAME_COLUMNS),
    readTable("team_game_logs", season, TEAM_GAME_COLUMNS),
    readTable("game_events", season, SHOT_EVENT_COLUMNS),
    readTable("player_seasons", season, ["player_id", "name"]),
    readTable("team_seasons", season, ["team_id", "nba_abbrev"])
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
    raw: { pg: pg.rows, tg: tg.rows, sg }
  };
}
var num = (s) => {
  if (s == null || s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
async function bbrefTable(path, tableId) {
  const html = await (await fetch(path)).text();
  const doc = new DOMParser().parseFromString(html.replace(/<!--|-->/g, ""), "text/html");
  const t = doc.querySelector(`table#${tableId}`);
  if (!t) throw new Error(`No table ${tableId} at ${path}`);
  const out = [];
  for (const tr of Array.from(t.tBodies[0].rows)) {
    if (tr.classList.contains("thead")) continue;
    const rec = {};
    for (const c of Array.from(tr.cells)) {
      const k = c.dataset.stat;
      if (!k) continue;
      rec[k] = c.textContent ?? "";
      if (k === "name_display" || k === "player") rec._id = c.dataset.appendCsv ?? "";
    }
    if (rec._id) out.push(rec);
  }
  return out;
}
async function loadBbref(season) {
  const [adv, per, sh] = await Promise.all([
    bbrefTable(`/leagues/NBA_${season}_advanced.html`, "advanced"),
    bbrefTable(`/leagues/NBA_${season}_per_poss.html`, "per_poss"),
    bbrefTable(`/leagues/NBA_${season}_shooting.html`, "shooting")
  ]);
  const team = (r) => r.team_name_abbr ?? r.team_id ?? "";
  const key = (r) => `${r._id}|${team(r)}`;
  const perBy = new Map(per.map((r) => [key(r), r]));
  const shBy = new Map(sh.map((r) => [key(r), r]));
  const rows = adv.map((a) => {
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
        blk_percent: num(a.blk_pct)
      }
    };
  });
  return { rows, keys: { adv: Object.keys(adv[0] ?? {}), per: Object.keys(per[0] ?? {}), sh: Object.keys(sh[0] ?? {}) } };
}
var isAgg = (team) => /^\dTM$/.test(team) || team === "TOT";
var BBREF_TO_NBA_ABBR = { BRK: "BKN", CHO: "CHA", PHO: "PHX" };
var idMapCache = null;
async function bbrefToNba() {
  if (idMapCache) return idMapCache;
  const csv = await (await fetch(`${LL}player_ids.csv`)).text();
  idMapCache = new Map(
    csv.split("\n").slice(1).map((l) => l.split(",")).filter((c) => c[0] === "bbref").map((c) => [c[1], c[2]])
  );
  return idMapCache;
}
async function mapIds(src, rows) {
  const idMap = await bbrefToNba();
  const byName = /* @__PURE__ */ new Map();
  for (const [id, n] of src.names) {
    if (!src.build.players.has(id)) continue;
    const k = normalizeName(n);
    byName.set(k, [...byName.get(k) ?? [], id]);
  }
  const map = /* @__PURE__ */ new Map();
  const unmapped = [];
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
var ROUNDING = {
  pts_per_100_poss: 0.05,
  usg_percent: 0.05,
  ts_percent: 5e-4,
  f_tr: 5e-4,
  avg_dist_fga: 0.05,
  percent_fga_from_x0_3_range: 5e-4,
  percent_fga_from_x3p_range: 5e-4,
  ast_percent: 0.05,
  tov_percent: 0.05,
  trb_percent: 0.05,
  stl_percent: 0.05,
  blk_percent: 0.05
};
function stats(diffs, tol) {
  const a = diffs.map(Math.abs).sort((x, y) => x - y);
  const q = (p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN;
  const r = (x) => +x.toPrecision(3);
  return { n: a.length, within: a.filter((x) => x <= tol + 1e-9).length, p50: r(q(0.5)), p95: r(q(0.95)), max: r(q(1)) };
}
function stintValue(p, teamId, ctx, f) {
  const s = p.stints.find((x) => x.teamId === teamId);
  if (!s) return null;
  if (f === "percent_fga_from_x3p_range") return s.box.fga > 0 ? s.box.fg3a / s.box.fga : null;
  return boxFeatures(s.box, ctx.get(teamId))[f] ?? null;
}
async function validate(season) {
  const [src, bb] = await Promise.all([loadSource(season), loadBbref(season)]);
  const { map, unmapped, byName } = await mapIds(src, bb.rows);
  const teamIdByAbbr = /* @__PURE__ */ new Map();
  for (const [tid, ab] of src.abbrevs) teamIdByAbbr.set(ab, tid);
  const ctx = src.build.teams;
  const single = {};
  const canon = {};
  const worst = {};
  const consider = (bucket, f, e, b, id, team) => {
    if (e == null || b == null) return;
    (bucket[f] ??= []).push(e - b);
    if (bucket === canon) {
      const w = worst[f] ??= [];
      w.push({ id, team, engine: +e.toFixed(4), bbref: b });
      w.sort((x, y) => Math.abs((y.engine ?? 0) - (y.bbref ?? 0)) - Math.abs((x.engine ?? 0) - (x.bbref ?? 0)));
      w.length = Math.min(w.length, 4);
    }
  };
  const bbQualified = /* @__PURE__ */ new Set();
  const tradedRows = [];
  const multiTeamIds = new Set(bb.rows.filter((r) => isAgg(r.team)).map((r) => r.id));
  for (const b of bb.rows) {
    const nba = map.get(b.id);
    const p = nba ? src.build.players.get(nba) : void 0;
    const canonicalRow = isAgg(b.team) || !multiTeamIds.has(b.id);
    if (canonicalRow && isQualified(b.g, b.mp)) bbQualified.add(b.id);
    if (!p) continue;
    if (!isAgg(b.team)) {
      const tid = teamIdByAbbr.get(BBREF_TO_NBA_ABBR[b.team] ?? b.team);
      if (!tid) continue;
      for (const f of FEATURES) {
        if (f === "avg_dist_fga" || f === "percent_fga_from_x0_3_range") continue;
        consider(single, f, stintValue(p, tid, ctx, f), b.v[f] ?? null, b.id, b.team);
      }
    }
    if (canonicalRow) {
      for (const f of FEATURES) consider(canon, f, p.exact[f], b.v[f] ?? null, b.id, b.team);
      if (isAgg(b.team)) tradedRows.push({ p, b });
    }
  }
  const traded = {};
  const variants = {
    minutesWeighted: (p, f) => p.exact[f],
    pooledTeams: (p, f) => {
      const t = emptyBox();
      const o = emptyBox();
      for (const s of p.stints) {
        addBox(t, ctx.get(s.teamId).team);
        addBox(o, ctx.get(s.teamId).opp);
      }
      return boxFeatures(p.box, { team: t, opp: o, games: 0, poss: possessions(t, o) })[f] ?? null;
    },
    stintGamesOnly: (p, f) => {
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
      return boxFeatures(p.box, { team: t, opp: o, games: 0, poss: possessions(t, o) })[f] ?? null;
    }
  };
  for (const [name, fn] of Object.entries(variants)) {
    const d = {};
    for (const { p, b } of tradedRows) {
      for (const f of ["pts_per_100_poss", "usg_percent", "ast_percent", "trb_percent", "stl_percent", "blk_percent"]) {
        const e = fn(p, f);
        const v2 = b.v[f];
        if (e != null && v2 != null) (d[f] ??= []).push(e - v2);
      }
    }
    traded[name] = Object.fromEntries(Object.entries(d).map(([f, x]) => [f, stats(x, ROUNDING[f])]));
  }
  const engQualified = /* @__PURE__ */ new Set();
  const nbaToBb = new Map([...map].map(([b, n]) => [n, b]));
  for (const p of src.build.players.values()) if (isQualified(p.games, publishedMinutes(p.box.min))) engQualified.add(nbaToBb.get(p.playerId) ?? `nba:${p.playerId}`);
  const both = [...bbQualified].filter((x) => engQualified.has(x));
  let located = 0;
  let fga = 0;
  let minQ = 1;
  const belowFull = [];
  for (const p of src.build.players.values()) {
    located += p.shots.located;
    fga += p.box.fga;
    if (isQualified(p.games, publishedMinutes(p.box.min)) && p.box.fga > 0) {
      const c = p.shots.located / p.box.fga;
      minQ = Math.min(minQ, c);
      if (c < 0.995) belowFull.push(`${nbaToBb.get(p.playerId) ?? p.playerId}:${c.toFixed(3)}`);
    }
  }
  const fin = (o) => Object.fromEntries(Object.entries(o).map(([f, x]) => [f, stats(x, ROUNDING[f])]));
  const v = {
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
      onlyEngine: [...engQualified].filter((x) => !bbQualified.has(x)).slice(0, 20)
    },
    coverage: { leagueLocated: +(located / fga).toFixed(5), minQualified: +minQ.toFixed(4), belowFull: belowFull.slice(0, 20) },
    worst
  };
  globalThis.__style ??= {};
  globalThis.__style[season] = { v, src, bb, map };
  return v;
}
async function parity(season, ref = "court-dna-2", sample) {
  const st = globalThis.__style?.[season];
  if (!st) throw new Error("Run validate(season) first");
  const stored = await (await fetch(`${GH}${ref}/public/data/seasons/${season}.json`)).json();
  const pool = await (await fetch(`${GH}${ref}/public/data/similarity_pool.json`)).json();
  const nbaToBb = new Map([...st.map].map(([b, n]) => [n, b]));
  const members = [...st.src.build.players.values()].map((p) => ({ id: nbaToBb.get(p.playerId) ?? `nba:${p.playerId}`, games: p.games, minutes: publishedMinutes(p.box.min), features: p.features }));
  const cohort = standardize(members);
  if (!cohort.ok) return { ok: false, reason: cohort.reason };
  const dz = {};
  const storedQ = stored.filter((s) => s.qualified);
  for (const s of storedQ) {
    const z = cohort.z.get(s.player_id);
    if (!z) continue;
    for (const f of FEATURES) (dz[f] ??= []).push(z[f] - s.vector[f]);
  }
  const top = (q, self, n = 10) => pool.filter((c) => c.player_id !== self).map((c) => ({ k: `${c.player_id}_${c.season}`, s: similarityIndex(q, c.vector) })).sort((a, b) => b.s - a.s || (a.k < b.k ? -1 : 1)).slice(0, n);
  const queries = (sample ?? storedQ.map((s) => s.player_id)).filter((id) => cohort.z.has(id));
  let top1 = 0;
  let overlapSum = 0;
  const scoreDiffs = [];
  const examples = [];
  for (const id of queries) {
    const s = storedQ.find((x) => x.player_id === id);
    if (!s) continue;
    const a = top(s.vector, id);
    const b = top(cohort.z.get(id), id);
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
    examples
  };
}
Object.assign(globalThis, { styleQA: { validate, parity, loadSource, loadBbref, boxFeatures, possessions, buildSeason, standardize } });
async function backtest(season, cutoffs, ref = "court-dna-2") {
  const st = globalThis.__style?.[season];
  if (!st) throw new Error("Run validate(season) first");
  const pool = (await (await fetch(`${GH}${ref}/public/data/similarity_pool.json`)).json()).filter((c) => c.season < season);
  const members = (b) => [...b.players.values()].map((p) => ({ id: p.playerId, games: p.games, minutes: publishedMinutes(p.box.min), features: p.features }));
  const full = standardize(members(st.src.build));
  if (!full.ok) throw new Error(full.reason);
  const top = (q, n = 10) => pool.map((c) => ({ k: `${c.player_id}_${c.season}`, s: similarityIndex(q, c.vector) })).sort((a, b) => b.s - a.s || (a.k < b.k ? -1 : 1)).slice(0, n);
  const out = [];
  for (const d of cutoffs) {
    const b = buildSeason({ playerGames: st.src.raw.pg, teamGames: st.src.raw.tg, shotGames: st.src.raw.sg, through: d });
    const mem = members(b);
    const early = standardize(mem);
    if (!early.ok) {
      out.push({ d, qualified: early.qualified.length, ok: false, reason: early.reason });
      continue;
    }
    const ref2 = full.reference;
    const gaps = [];
    let top1 = 0;
    let overlap = 0;
    let scoreGap = 0;
    let n = 0;
    for (const id of early.qualified) {
      const m = mem.find((x) => x.id === id);
      const ze = early.z.get(id);
      const zf = {};
      for (const f of FEATURES) {
        const r = ref2[f];
        zf[f] = (Math.min(r.hi, Math.max(r.lo, m.features[f])) - r.mean) / r.std;
      }
      gaps.push(FEATURES.reduce((a2, f) => a2 + Math.abs(ze[f] - zf[f]), 0) / FEATURES.length);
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
      meanRefShift
    });
  }
  return out;
}
Object.assign(globalThis.styleQA, { backtest });
export {
  backtest,
  loadBbref,
  loadSource,
  parity,
  validate
};
