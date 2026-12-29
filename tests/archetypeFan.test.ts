import { displayArchetype } from "@/lib/archetypeRules";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ARCHETYPE_LEAD, EVIDENCE_MAX, EVIDENCE_MAX_RANK, INTERIOR_SECOND_RULE, NOT_PRIMARY, PER_GAME_FOR, RATING_VERB, STANDOUT_VERB, BALANCED_TAIL, NEAR_AVG, NEAR_VERB, THAN_AVG, TENDENCY_MAX_SHARE, TENDENCY_MIN_GAP, TENDENCY_VERB, archetypeLead, balancedLead, evenLead, isNearAverage, isTendency, fanArchetype, fanContext } from "@/lib/archetypeFan";
import { explainArchetype, ARCHETYPE_RULES } from "@/lib/archetypeRules";
import { DIMENSION_DISPLAY_LABEL } from "@/lib/courtPrint";
import { SEASON_MAX, SEASON_MIN, type TraitDimension } from "@/lib/config";
import { MEASURE, RATING_INPUTS, STANDOUT_SHARE, compare } from "@/lib/statCompare";
import type { CareerExplain, ExplainStatKey, PlayerSeasonRecord, SeasonAverages } from "@/lib/types";

/**
 * Site-wide audit of the archetype explanations (owner, Phase 2 final review, Dec 10), over all 11,635 stored
 * player-seasons. Value, eligible-player average and rank are three different things and each is recomputed here:
 *  - value: must be the stored measurement (which must reproduce the pipeline's feature vector, below);
 *  - average: recomputed as the arithmetic mean over that season's eligible players (500+ min, 20+ games);
 *  - rank: recounted among them (turnover rate fewest-first), ties shared as "T-".
 * The lead may call an input a strength only if it ranks in the top quarter; "without being a primary scoring option"
 * only if usage isn't top-quarter. Every role-change sentence must be a real rule-line crossing, with the inputs shown
 * exactly as measured. No vague praise anywhere. docs/qa/verify_stats.py repeats the averages and ranks from raw CSVs.
 */
const read = <T,>(p: string) => JSON.parse(readFileSync(p, "utf8")) as T;
const SEASONS: Record<number, PlayerSeasonRecord[]> = {};
for (let y = SEASON_MIN; y <= SEASON_MAX; y++) SEASONS[y] = read(`public/data/seasons/${y}.json`);
const AVG = read<SeasonAverages>("public/data/season_averages.json");
const EXPLAIN = new Map<string, CareerExplain>();
const explainFor = (pid: string) => {
  if (!EXPLAIN.has(pid)) EXPLAIN.set(pid, read(`public/data/career_explain/${pid}.json`));
  return EXPLAIN.get(pid)!;
};
const eligible = (r: PlayerSeasonRecord) => (r.mp ?? 0) >= 500 && (r.g ?? 0) >= 20;
const find = (y: number, name: string) => SEASONS[y].find((r) => r.player.includes(name))!;
const fan = (r: PlayerSeasonRecord) => fanArchetype(r, explainFor(r.player_id), AVG);
const val = (pid: string, y: number, k: ExplainStatKey) => explainFor(pid)[String(y)]?.[k]?.[0];
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
const VECTOR: Record<string, string> = {
  pts100: "pts_per_100_poss", usg: "usg_percent", ts: "ts_percent", ast_pct: "ast_percent", tov_pct: "tov_percent", trb_pct: "trb_percent",
  stl_pct: "stl_percent", blk_pct: "blk_percent", ftr: "f_tr", rim: "percent_fga_from_x0_3_range", three: "percent_fga_from_x3p_range", dist: "avg_dist_fga",
};

const POOLS = new Map<string, number[]>();
function pool(y: number, k: ExplainStatKey) {
  const key = `${y}:${k}`;
  if (!POOLS.has(key)) POOLS.set(key, SEASONS[y].filter(eligible).map((o) => val(o.player_id, y, k)).filter((x): x is number => x != null));
  return POOLS.get(key)!;
}
function expectedRank(y: number, k: ExplainStatKey, v: number) {
  const p = pool(y, k), lower = !!MEASURE[k]!.lowerBetter;
  const rank = 1 + p.filter((x) => (lower ? x < v - 1e-9 : x > v + 1e-9)).length;
  const tied = p.filter((x) => Math.abs(x - v) <= 1e-9).length > 1;
  return { text: `${tied ? "T-" : ""}${ord(rank)}`, standout: rank / p.length <= STANDOUT_SHARE };
}
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Tier 2, recomputed independently: better than the recomputed eligible-player average by TENDENCY_MIN_GAP of it and
 *  ranked in the top TENDENCY_MAX_SHARE (recounted). Best share first, one per idea (usage/pts100, three/distance). */
function tendencyShare(y: number, pid: string, k: ExplainStatKey): number | null {
  const v = val(pid, y, k); if (v == null) return null;
  const p = pool(y, k), avg = mean(p), lower = !!MEASURE[k]!.lowerBetter;
  const rank = 1 + p.filter((x) => (lower ? x < v - 1e-9 : x > v + 1e-9)).length;
  const gap = (lower ? avg - v : v - avg) / Math.abs(avg);
  return gap >= TENDENCY_MIN_GAP - 1e-9 && rank / p.length <= TENDENCY_MAX_SHARE ? rank / p.length : null;
}
/** Near average, recomputed: ranked and within TENDENCY_MIN_GAP of the recomputed eligible-player average. */
function isNear(r: PlayerSeasonRecord, k: ExplainStatKey): boolean {
  const v = val(r.player_id, r.season, k); if (v == null || !eligible(r)) return false;
  const avg = mean(pool(r.season, k));
  return Math.abs((MEASURE[k]!.lowerBetter ? avg - v : v - avg) / avg) < TENDENCY_MIN_GAP - 1e-9;
}
/** Balanced tier 1, recomputed: inputs recounted 15th or better, best first, one per idea, at most two. */
function top15For(r: PlayerSeasonRecord): ExplainStatKey[] {
  if (!eligible(r)) return [];
  const ks = (Object.keys(TENDENCY_VERB) as ExplainStatKey[]).map((k) => { const v = val(r.player_id, r.season, k); if (v == null) return null; const p = pool(r.season, k), lower = !!MEASURE[k]!.lowerBetter; return [k, 1 + p.filter((x) => (lower ? x < v - 1e-9 : x > v + 1e-9)).length, p.length] as const; })
    .filter((x): x is readonly [ExplainStatKey, number, number] => x != null && x[1] <= EVIDENCE_MAX_RANK).sort((a, b) => a[1] / a[2] - b[1] / b[2]).map(([k]) => k);
  const out: ExplainStatKey[] = [];
  for (const k of ks) if (!out.some((o) => (IDEA[o] ?? o) === (IDEA[k] ?? k))) out.push(k);
  return out.slice(0, EVIDENCE_MAX);
}
const IDEA: Partial<Record<ExplainStatKey, ExplainStatKey>> = { pts100: "usg", dist: "three" };
function tendenciesFor(r: PlayerSeasonRecord): ExplainStatKey[] {
  const ks = (Object.keys(TENDENCY_VERB) as ExplainStatKey[]).map((k) => [k, tendencyShare(r.season, r.player_id, k)] as const).filter(([, s]) => s != null).sort((a, b) => a[1]! - b[1]!).map(([k]) => k);
  const out: ExplainStatKey[] = [];
  for (const k of ks) if (!out.some((o) => (IDEA[o] ?? o) === (IDEA[k] ?? k))) out.push(k);
  return out;
}
const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The claims in a lead's "who …" clause: every piece must be a known phrase (no free-form praise). */
const PHRASES = [...Object.values(STANDOUT_VERB), ...Object.values(RATING_VERB), ...Object.values(TENDENCY_VERB), ...Object.values(NEAR_VERB)].sort((a, b) => b!.length - a!.length) as string[];
function leadClaims(lead: string): { phrases: string[]; notPrimary: boolean; leftover: string } | null {
  const m = lead.match(/^A (?:guard|wing|big man|player) who (.+?)(, without being a primary scoring option)?\.$/);
  if (!m) return null;
  let rest = m[1].replaceAll(` ${THAN_AVG}`, "").replaceAll(` ${NEAR_AVG}`, "");
  const phrases: string[] = [];
  for (const p of PHRASES) while (rest.includes(p)) { phrases.push(p); rest = rest.replace(p, "|"); }
  return { phrases, notPrimary: !!m[2], leftover: rest.replace(/\|/g, "").replace(/,|\band\b|\s/g, "") };
}

const BANNED = /\ba lot\b|almost anyone|one of the|\belite\b|\bdominant\b|\bbest\b|\bbiggest\b|among the|constantly|top \d+%|far more|percentile|threshold/i;

describe("every stored player-season (11,635)", () => {
  const problems: string[] = [];
  let seasons = 0, rows = 0, measures = 0, ranked = 0, leads = 0, standoutClaims = 0;
  for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
    for (const r of SEASONS[y]) {
      seasons++;
      const f = fan(r);
      const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
      const tag = `${r.player} ${r.season_label} (${r.archetype})`;
      if (!ex.reproduced) problems.push(`${tag}: rule replay`);
      // rows: the rule's conditions (balanced: his two highest ratings at the 55th or higher), with ALL their inputs
      const wantDims = ex.rule ? ex.rule.conds.map((c) => c.dim)
        : (Object.keys(DIMENSION_DISPLAY_LABEL) as TraitDimension[]).filter((d) => (r.traits[d] ?? -1) >= 55).sort((a, b) => (r.traits[b] as number) - (r.traits[a] as number)).slice(0, 2);
      if (JSON.stringify(f.reasons.map((x) => x.dim)) !== JSON.stringify(wantDims)) problems.push(`${tag}: rows`);
      const standoutKeys = new Set<ExplainStatKey>();
      const text: string[] = [f.lead, f.rankNote ?? "", ...f.observations.flatMap((o) => [o.name, o.value, o.avg])];
      for (const row of f.reasons) {
        rows++;
        if (row.measures.map((m) => m.key).join() !== RATING_INPUTS[row.dim].join()) problems.push(`${tag}: ${row.dim} inputs`);
        for (const m of row.measures) {
          measures++;
          const v = val(r.player_id, y, m.key)!, def = MEASURE[m.key]!;
          if (m.value !== def.fmt(v)) problems.push(`${tag}: ${m.key} value`);
          const avg = mean(pool(y, m.key));
          if (m.avg !== def.fmt(avg)) problems.push(`${tag}: ${m.key} average ${m.avg} ≠ ${def.fmt(avg)}`);
          if (m.aboveAvg !== (def.lowerBetter ? v < avg : v > avg)) problems.push(`${tag}: ${m.key} above-average flag`);
          if (eligible(r)) {
            ranked++;
            const e = expectedRank(y, m.key, v);
            if (m.rank !== e.text || m.standout !== e.standout) problems.push(`${tag}: ${m.key} rank ${m.rank} ≠ ${e.text}`);
          } else if (m.rank !== null || m.standout) problems.push(`${tag}: ranked although ineligible`);
          if (m.standout) standoutKeys.add(m.key);
        }
        if (row.context && !/^Per game: /.test(row.context)) problems.push(`${tag}: unlabelled context`);
        text.push(row.label, row.context ?? "", ...row.measures.flatMap((m) => [m.name, m.value, m.avg ?? "", m.rank ?? ""]));
      }
      // the lead: a strength only if that input is top-quarter; "not primary" only if usage isn't
      if (r.archetype.startsWith("Balanced")) {
        // unranked: the plain sentence; ranked: exactly the recomputed tendencies (tier 2) or the even-profile line (tier 3)
        if (!eligible(r)) { if (f.lead !== balancedLead(r.pos_group)) problems.push(`${tag}: unranked balanced lead`); }
        else {
          const noun = ({ Guard: "A guard", Wing: "A wing", Big: "A big man" } as Record<string, string>)[r.pos_group];
          const top = top15For(r), want = tendenciesFor(r).slice(0, 2);
          const expect2 = top.length ? `${noun} who ${joinAnd(top.map((k) => STANDOUT_VERB[k]!))}, ${BALANCED_TAIL}.`
            : want.length ? `${noun} who ${joinAnd(want.map((k) => TENDENCY_VERB[k]!))} ${THAN_AVG}, ${BALANCED_TAIL}.` : evenLead(r.pos_group);
          if (f.lead !== expect2) problems.push(`${tag}: balanced lead "${f.lead}" ≠ "${expect2}"`);
        }
      } else {
        leads++;
        const c = leadClaims(f.lead);
        if (!c || c.leftover) { problems.push(`${tag}: unparsed lead "${f.lead}"`); continue; }
        for (const p of c.phrases) {
          const key = (Object.entries(STANDOUT_VERB) as [ExplainStatKey, string][]).find(([, s]) => s === p)?.[0];
          if (key) { standoutClaims++; if (!standoutKeys.has(key)) problems.push(`${tag}: "${p}" but ${key} isn't top-quarter`); }
          // "more than the average eligible player": a recomputed tendency; "about as … as": recomputed within 10%
          const tk = (Object.entries(TENDENCY_VERB) as [ExplainStatKey, string][]).find(([, s]) => s === p)?.[0];
          if (tk && (tendencyShare(y, r.player_id, tk) == null || !f.lead.includes(THAN_AVG))) problems.push(`${tag}: "${p}" isn't a tendency`);
          const nk = (Object.entries(NEAR_VERB) as [ExplainStatKey, string][]).find(([, s]) => s === p)?.[0];
          if (nk && (!isNear(r, nk) || !f.lead.includes(NEAR_AVG))) problems.push(`${tag}: "${p}" isn't near average`);
          // a rating restatement only when no input of that condition is measurable (standout, tendency or near)
          const rd = (Object.entries(RATING_VERB) as [TraitDimension, string][]).find(([, s]) => s === p)?.[0];
          if (rd && eligible(r) && RATING_INPUTS[rd].some((k) => expectedRank(y, k, val(r.player_id, y, k)!).standout || tendencyShare(y, r.player_id, k) != null || isNear(r, k))) problems.push(`${tag}: "${p}" restated although ${rd} is measurable`);
        }
        const usg = f.reasons.find((x) => x.dim === "Scoring")?.measures.find((m) => m.key === "usg");
        if (c.notPrimary && (!usg || usg.standout)) problems.push(`${tag}: "${NOT_PRIMARY}" with top-quarter usage`);
        if (c.notPrimary && !ex.rule!.conds.some((x) => x.dim === "Scoring" && x.op === "<")) problems.push(`${tag}: "not primary" without a below-line condition`);
      }
      if (BANNED.test(text.join(" | "))) problems.push(`${tag}: wording "${text.join(" | ").match(BANNED)![0]}"`);
    }
  }
  it("rows, values, averages, ranks, strengths and wording all verify", () => {
    expect(seasons).toBe(11635);
    expect(rows).toBeGreaterThan(20000);
    expect(measures).toBeGreaterThan(40000);
    expect(ranked).toBeGreaterThan(35000);
    expect(leads).toBeGreaterThan(5000);
    expect(standoutClaims).toBeGreaterThan(5000);
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

describe("card evidence (owner, Dec 10): at most two, top 15 by absolute rank, never a weak or below-line measure", () => {
  it("all 11,635 seasons follow the shared selection rule", () => {
    const problems: string[] = [];
    let withEvidence = 0, lines = 0, perGame = 0;
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      for (const r of SEASONS[y]) {
        if (r.archetype.startsWith("Balanced")) continue; // balanced tier 1: checked in the evidence-hierarchy suite
        const f = fan(r);
        const tag = `${r.player} ${r.season_label} (${r.archetype})`;
        const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
        const st = explainFor(r.player_id)[String(y)] ?? {};
        if (f.evidence.length > EVIDENCE_MAX) problems.push(`${tag}: ${f.evidence.length} lines`);
        if (f.evidence.length && (!eligible(r) || !ex.rule)) problems.push(`${tag}: evidence without an eligible rule season`);
        if (f.evidence.length) withEvidence++;
        const used = new Set<TraitDimension>();
        let prevRank = 0;
        for (const e of f.evidence) {
          lines++;
          // which met condition does it belong to?
          const conds = (ex.rule?.conds ?? []).filter((c) => c.op === ">=");
          const own = conds.find((c) => RATING_INPUTS[c.dim].includes(e.key));
          const pg = conds.find((c) => (PER_GAME_FOR[c.dim] ?? []).some((p) => p.key === e.key));
          const cond = e.perGame ? pg : own;
          if (!cond) { problems.push(`${tag}: ${e.key} isn't from a met condition`); continue; }
          if (used.has(cond.dim)) problems.push(`${tag}: two lines for ${cond.dim}`);
          used.add(cond.dim);
          // per-game only when none of that rating's own inputs is top 15
          if (e.perGame && RATING_INPUTS[cond.dim].some((k) => st[k]?.[1] != null && st[k]![1]! <= EVIDENCE_MAX_RANK)) problems.push(`${tag}: per-game ${e.key} although an own input qualifies`);
          if (e.perGame) perGame++;
          // the rank: recounted, top 15, ties stated
          const v = st[e.key]![0];
          const p = SEASONS[y].filter(eligible).map((o) => val(o.player_id, y, e.key)).filter((x): x is number => x != null);
          const lower = !!MEASURE[e.key]?.lowerBetter;
          const rank = 1 + p.filter((x) => (lower ? x < v - 1e-9 : x > v + 1e-9)).length;
          const tied = p.filter((x) => Math.abs(x - v) <= 1e-9).length > 1;
          if (rank > EVIDENCE_MAX_RANK || e.rank !== `${tied ? "tied " : ""}${ord(rank)} of ${p.length} eligible players`) problems.push(`${tag}: ${e.key} "${e.rank}" vs ${rank}`);
          if (rank < prevRank) problems.push(`${tag}: not best-first`);
          prevRank = rank;
          // the best qualifying line of that condition was chosen
          const cands = (e.perGame ? (PER_GAME_FOR[cond.dim] ?? []).map((x) => x.key) : RATING_INPUTS[cond.dim]).filter((k) => st[k]?.[1] != null && st[k]![1]! <= EVIDENCE_MAX_RANK);
          if (cands.some((k) => st[k]![1]! < rank)) problems.push(`${tag}: a better-ranked ${cond.dim} measure was skipped`);
        }
        // nothing qualifying is never hidden: if a met condition has a top-15 own input, some line must show it (up to 2)
        const qualifying = (ex.rule?.conds ?? []).filter((c) => c.op === ">=" && eligible(r) && (RATING_INPUTS[c.dim].some((k) => st[k]?.[1] != null && st[k]![1]! <= EVIDENCE_MAX_RANK) || (PER_GAME_FOR[c.dim] ?? []).some((x) => st[x.key]?.[1] != null && st[x.key]![1]! <= EVIDENCE_MAX_RANK)));
        if (f.evidence.length !== Math.min(EVIDENCE_MAX, qualifying.length)) problems.push(`${tag}: ${f.evidence.length} lines for ${qualifying.length} qualifying conditions`);
      }
    }
    expect(withEvidence).toBeGreaterThan(500);
    expect(lines).toBeGreaterThan(500);
    expect(perGame).toBeGreaterThan(0);
    expect(problems.slice(0, 20)).toEqual([]);
  });
  it("Gobert 2025-26: no rate ranks in the top 15 (block rate T-26th, rebound rate 19th), so the per-game numbers carry it; steal rate and scoring never shown", () => {
    const g = find(2026, "Rudy Gobert");
    const f = fan(g);
    expect(f.evidence.map((e) => `${e.name} ${e.value} · ${e.rank}`)).toEqual([
      `Rebounds per game 11.5 · ${explainFor(g.player_id)["2026"]!.trb![3] ? "tied " : ""}4th of 377 eligible players`,
      "Blocks per game 1.6 · tied 8th of 377 eligible players",
    ]);
    expect(f.evidence.every((e) => e.perGame)).toBe(true);
  });
  it("short role line on the card; the full role-change explanation stays in the details", () => {
    const g = find(2026, "Rudy Gobert");
    const c = fanContext(SEASONS[2025].find((r) => r.player_id === g.player_id)!, g, explainFor(g.player_id))!;
    expect(c.short).toBe("New role: he was a Glass-Cleaning Big in 2024-25.");
    expect(c.text).toMatch(/Steals & Blocks rating reached the Defensive Anchor line/);
  });
});

describe("role changes: every sentence is a real rule-line crossing, inputs as measured", () => {
  it("all consecutive seasons", () => {
    const problems: string[] = [];
    let changes = 0, crossings = 0, inputs = 0;
    const byPlayer = new Map<string, PlayerSeasonRecord[]>();
    for (const r of Object.values(SEASONS).flat()) byPlayer.set(r.player_id, [...(byPlayer.get(r.player_id) ?? []), r]);
    const labelToDim = Object.fromEntries(Object.entries(DIMENSION_DISPLAY_LABEL).map(([d, l]) => [l, d as TraitDimension]));
    for (const recs of byPlayer.values()) {
      recs.sort((a, b) => a.season - b.season);
      for (let i = 1; i < recs.length; i++) {
        const [p, c] = [recs[i - 1], recs[i]];
        const t = fanContext(p, c, explainFor(c.player_id))!;
        // Roles compare as shown (Dec 14: Interior Scorer and Scoring Big are different roles).
        if (t.same !== (displayArchetype(p) === displayArchetype(c)) || !t.text.includes(p.season_label)) problems.push(`${c.player} ${c.season_label}: header`);
        if (t.same) continue;
        changes++;
        if (/listed as a/.test(t.text) && p.pos_group === c.pos_group) problems.push(`${c.player} ${c.season_label}: position`);
        for (const m of t.text.matchAll(/\bhis (.+?) rating (reached the (.+?) line|fell under the (.+?) limit|fell below the (.+?) line|rose above the (.+?) limit)(?: \((.+?)\))?(?:;|\.)/g)) {
          crossings++;
          const dim = labelToDim[m[1]];
          const before = p.traits[dim] as number, after = c.traits[dim] as number;
          const arch = m[3] ?? m[4] ?? m[5] ?? m[6];
          const rule = ARCHETYPE_RULES.find((r) => (r.display ?? r.archetype) === arch && (!r.groups || r.groups.includes(c.pos_group as "Guard")));
          const cond = rule?.conds.find((x) => x.dim === dim);
          if (!cond) { problems.push(`${c.player} ${c.season_label}: no such condition "${m[0]}"`); continue; }
          const ok = m[3] ? before < cond.at && after >= cond.at
            : m[4] ? before >= cond.at && after < cond.at
            : m[5] ? after < cond.at
            : after >= cond.at;
          if (!ok) problems.push(`${c.player} ${c.season_label}: "${m[0]}" (${before} → ${after}, line ${cond.at})`);
          for (const part of (m[7] ?? "").split(", ").filter(Boolean)) {
            inputs++;
            const key = RATING_INPUTS[dim].find((k) => part.startsWith(MEASURE[k]!.name.toLowerCase() + " "));
            const want = key && `${MEASURE[key]!.name.toLowerCase()} ${MEASURE[key]!.fmt(val(p.player_id, p.season, key)!)} → ${MEASURE[key]!.fmt(val(c.player_id, c.season, key)!)}`;
            if (part !== want) problems.push(`${c.player} ${c.season_label}: input "${part}" ≠ "${want}"`);
          }
        }
        if (/\b(increased|improved|grew|more often)\b/.test(t.text)) problems.push(`${c.player} ${c.season_label}: claims an increase`);
      }
    }
    expect(changes).toBe(4043); // 3934 + 109 strict Interior Scorer <-> Scoring Big changes, now named (Dec 14)
    expect(crossings).toBeGreaterThan(2000);
    expect(inputs).toBeGreaterThan(2000);
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

describe("the measures are the ratings' own inputs", () => {
  it("each of the 12 inputs reproduces the stored standardized feature for every player-season", () => {
    let n = 0;
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      const q = SEASONS[y].filter((r) => r.qualified);
      for (const [k, vk] of Object.entries(VECTOR) as [ExplainStatKey, string][]) {
        const a = q.map((r) => val(r.player_id, y, k)!).sort((p, s) => p - s);
        const quant = (p: number) => { const i = (a.length - 1) * p, lo = Math.floor(i); return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo); };
        const lo = quant(0.01), hi = quant(0.99), c = a.map((v) => Math.min(Math.max(v, lo), hi));
        const m = mean(c), sd = Math.sqrt(c.reduce((s, v) => s + (v - m) ** 2, 0) / c.length);
        for (const r of SEASONS[y]) {
          const v = val(r.player_id, y, k), z = r.vector[vk];
          if (v == null || z == null) continue;
          expect(Math.abs((Math.min(Math.max(v, lo), hi) - m) / sd - z)).toBeLessThan(0.002);
          n++;
        }
      }
    }
    expect(n).toBe(139620);
  });
  it("season averages are arithmetic means of the eligible players, per season", () => {
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      expect(AVG[String(y)].n).toBe(SEASONS[y].filter(eligible).length);
      for (const k of Object.keys(VECTOR) as ExplainStatKey[]) expect(AVG[String(y)][k]).toBeCloseTo(mean(pool(y, k)), 5);
    }
  });
});

describe("real players: the owner's cases and the requested edge cases", () => {
  const row = (r: PlayerSeasonRecord, d: TraitDimension) => fan(r).reasons.find((x) => x.dim === d)!;
  const m = (r: PlayerSeasonRecord, d: TraitDimension, k: ExplainStatKey) => row(r, d).measures.find((x) => x.key === k)!;
  it("Gobert 2025-26: rim protection and rebounding, not steals", () => {
    const g = find(2026, "Rudy Gobert");
    const f = fan(g);
    expect(f.lead).toBe(`A big man who protects the rim and rebounds at a high rate, ${NOT_PRIMARY}.`);
    expect(m(g, "Defensive Activity", "stl_pct").standout).toBe(false);
    expect(m(g, "Defensive Activity", "stl_pct").aboveAvg).toBe(false);
    expect(m(g, "Defensive Activity", "blk_pct").standout).toBe(true);
    expect(fanContext(SEASONS[2025].find((r) => r.player_id === g.player_id)!, g, explainFor(g.player_id))!.text).toMatch(/^New role: Glass-Cleaning Big in 2024-25\. This season his Steals & Blocks rating reached the Defensive Anchor line \(steal rate \d\.\d% → 1\.2%, block rate \d\.\d% → 4\.5%\)\.$/);
  });
  it("Giannis 2025-26 (extremely high usage): ranks 2nd in usage; free throws and rim share separately", () => {
    const g = find(2026, "Giannis");
    expect(m(g, "Scoring", "usg").rank).toBe("2nd");
    expect(m(g, "Rim Pressure", "ftr").rank).toBe("5th");
    expect(fan(g).lead).toMatch(/^A big man who /);
  });
  it("Jokić 2025-26 (free throws without many rim shots): draws free throws, not 'attacks the rim'", () => {
    const j = find(2026, "Joki");
    const rim = m(j, "Rim Pressure", "rim");
    expect(rim.standout).toBe(false);
    expect(fan(j).lead).not.toMatch(/attacks the rim/);
  });
  it("Duncan 2015-16 (high block rate, modest per-game blocks)", () => {
    const d = find(2016, "Tim Duncan");
    expect(row(d, "Defensive Activity").context).toBe("Per game: 0.8 steals, 1.3 blocks");
    expect(m(d, "Defensive Activity", "blk_pct").standout).toBe(true);
  });
  it("Embiid 2024-25 (limited season: 19 games, 574 minutes): values and averages, no ranks, the reason stated", () => {
    const c = find(2025, "Joel Embiid");
    const f = fan(c);
    expect(f.rankNote).toBe("Not ranked: 19 games and 574 minutes in 2024-25, under the 500 minutes and 20 games needed. Averages are for the 390 eligible players.".replace("390", String(AVG["2025"].n)));
    expect(f.reasons.flatMap((x) => x.measures).every((x) => x.rank === null && x.avg !== null)).toBe(true);
  });
  it.each([
    ["Jonas Valan", "trb_pct", "trb", "high rebound rate, modest rebounds per game"],
    ["Tyler Kolek", "ast_pct", "ast", "high assist rate, modest assists per game"],
    ["Jaxson Hayes", "ts", "pts", "strong efficiency, modest scoring volume"],
  ])("2025-26 %s: the rate is ranked on its own (%s vs per-game %s): %s", (name, rate, perGame) => {
    const r = find(2026, name);
    const st = explainFor(r.player_id)["2026"]!;
    const c = compare(rate as ExplainStatKey, st[rate as ExplainStatKey], AVG["2026"][rate as ExplainStatKey])!;
    expect(c.standout).toBe(true);
    expect(st[perGame as ExplainStatKey]![1]! / st[perGame as ExplainStatKey]![2]!).toBeGreaterThan(STANDOUT_SHARE);
  });
  it("ties are shared (T-)", () => {
    const hit = Object.values(SEASONS).flat().find((r) => eligible(r) && explainFor(r.player_id)[String(r.season)]?.stl_pct?.[3]);
    const st = explainFor(hit!.player_id)[String(hit!.season)]!;
    expect(compare("stl_pct", st.stl_pct, AVG[String(hit!.season)].stl_pct)!.rank).toMatch(/^T-\d+(st|nd|rd|th)$/);
  });
  it("missing data: no numbers, no averages, and the lead restates the rule", () => {
    const g = find(2026, "Giannis");
    const none = fanArchetype(g, null, AVG);
    expect(none.rankNote).toBeNull();
    expect(none.reasons.every((r) => r.measures.length === 0 && r.context === null)).toBe(true);
    expect(archetypeLead(g)).toBe(ARCHETYPE_LEAD["Interior Scorer"]);
  });
  it("Interior Scorer's second rule restates only that rule when there is no data", () => {
    expect(archetypeLead({ archetype: "Interior Scorer", pos_group: "Big", traits: { Scoring: 60, Efficiency: 50, Playmaking: 50, Rebounding: 50, "Defensive Activity": 50, "Rim Pressure": 10, "Perimeter Profile": 10 } })).toBe(INTERIOR_SECOND_RULE);
  });
  it.each([
    [2016, "Stephen Curry", "Primary Creator"], [2026, "Anthony Edwards", "Two-Way Scorer"], [2026, "Mikal Bridges", "Connector"],
    [1998, "Kobe Bryant", "Balanced Wing"], [2026, "Brook Lopez", "Stretch Big"], [2013, "LeBron James", "Interior Scorer"],
  ])("%s %s → %s", (y, name, arch) => {
    const f = fan(find(y, name));
    expect(f.archetype).toBe(arch);
    expect(f.reasons.every((r) => r.measures.length > 0)).toBe(true);
  });
});

describe("evidence hierarchy (CLAUDE.md): tier 2 observations when no top-15 standout, tier 3 without inventing strengths", () => {
  it("all 11,635 seasons: observations only without tier-1 evidence, values and averages recomputed, each a real tendency", () => {
    const problems: string[] = [];
    const tiers = { t1: 0, t2: 0, t3: 0 };
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      for (const r of SEASONS[y]) {
        const f = fan(r);
        const tag = `${r.player} ${r.season_label} (${r.archetype})`;
        if (f.evidence.length && f.observations.length) problems.push(`${tag}: both tiers on one card`);
        if (f.observations.length > EVIDENCE_MAX) problems.push(`${tag}: ${f.observations.length} observations`);
        if (f.observations.length && !eligible(r)) problems.push(`${tag}: observation on an unranked season`);
        if (eligible(r)) tiers[f.evidence.length ? "t1" : f.observations.length ? "t2" : "t3"]++;
        const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
        const met = (ex.rule?.conds ?? []).filter((c) => c.op === ">=");
        const used = new Set<TraitDimension>();
        for (const o of f.observations) {
          const v = val(r.player_id, y, o.key)!, def = MEASURE[o.key]!, avg = mean(pool(y, o.key));
          if (o.value !== def.fmt(v) || o.avg !== `Eligible-player average: ${def.fmt(avg)}`) problems.push(`${tag}: ${o.key} numbers`);
          if (!(def.lowerBetter ? v < avg : v > avg) && !isNear(r, o.key)) problems.push(`${tag}: ${o.key} below average and not near it`);
          if (r.archetype.startsWith("Balanced")) continue; // balanced: must equal the lead's tendencies (checked below)
          const cond = met.find((c) => RATING_INPUTS[c.dim].includes(o.key));
          if (!cond) { problems.push(`${tag}: ${o.key} not from a met condition`); continue; }
          if (used.has(cond.dim)) problems.push(`${tag}: two observations for ${cond.dim}`);
          used.add(cond.dim);
          if (!expectedRank(y, o.key, v).standout && tendencyShare(y, r.player_id, o.key) == null && !isNear(r, o.key)) problems.push(`${tag}: ${o.key} is neither top-quarter, a tendency nor near average`);
        }
        if (r.archetype.startsWith("Balanced") && eligible(r)) {
          const top = top15For(r), want = top.length ? [] : tendenciesFor(r).slice(0, 2);
          if (f.evidence.map((e) => e.key).join() !== top.join()) problems.push(`${tag}: balanced evidence ${f.evidence.map((e) => e.key)} ≠ ${top}`);
          for (const e of f.evidence) if (e.perGame || !/^(tied )?\d+(st|nd|rd|th) of \d+ eligible players$/.test(e.rank) || e.rankNum > EVIDENCE_MAX_RANK) problems.push(`${tag}: balanced evidence ${e.key} "${e.rank}"`);
          if (f.observations.map((o) => o.key).join() !== want.join()) problems.push(`${tag}: balanced observations ${f.observations.map((o) => o.key)} ≠ ${want}`);
        }
        // every eligible specialist season gets at least one supporting line (all of its met conditions are measurable)
        if (eligible(r) && ex.rule && !f.evidence.length && !f.observations.length) problems.push(`${tag}: specialist without a supporting line`);
        if (BANNED.test(`${f.lead} ${f.observations.map((o) => o.avg).join(" ")}`) || /all-around/i.test(f.lead)) problems.push(`${tag}: wording "${f.lead}"`);
      }
    }
    expect(tiers.t2).toBeGreaterThan(5000);
    expect(tiers.t3).toBeGreaterThan(0);
    expect(problems.slice(0, 20)).toEqual([]);
  });
  it("Quentin Grimes 2025-26 (no top-quarter measurement): his two real tendencies, beside the eligible-player average", () => {
    const f = fan(find(2026, "Quentin Grimes"));
    expect(f.archetype).toBe("Balanced Guard");
    expect(f.lead).toBe("A guard who draws more free throws per shot and takes more of his shots from three than the average eligible player, but his overall mix doesn’t match a specialist role.");
    expect(f.evidence).toEqual([]);
    expect(f.observations.map((o) => `${o.name} ${o.value} · ${o.avg}`)).toEqual([
      "Free-throw attempts per 10 shots 3.1 · Eligible-player average: 2.6",
      "Shots from three 50% · Eligible-player average: 42%",
    ]);
  });
  it("tier 3: Cody Williams 2025-26 has nothing clearly above average, so no strength is named", () => {
    const f = fan(find(2026, "Cody Williams"));
    expect(f.lead).toBe(evenLead("Guard"));
    expect(f.evidence.length + f.observations.length).toBe(0);
  });
  it("ordinary specialist: Grayson Allen 2025-26 shows the inputs the lead names (usage, not points per 100)", () => {
    const f = fan(find(2026, "Grayson Allen"));
    // Primary Creator is open to every position: neutral noun (owner, Dec 28), not his listed position
    expect(f.lead).toBe("A player who rarely turns the ball over and is a primary scoring option.");
    expect(f.observations.map((o) => o.key)).toEqual(["usg", "tov_pct"]);
  });
  it("exceptional players keep tier 1 only: Gilgeous-Alexander 2025-26 and Gobert's approved per-game lines", () => {
    const s = fan(find(2026, "Gilgeous-Alexander"));
    expect(s.evidence.map((e) => `${e.name} · ${e.rank}`)).toEqual(["Points per 100 possessions · 3rd of 377 eligible players", "Assist rate · 12th of 377 eligible players"]);
    expect(s.observations).toEqual([]);
    expect(fan(find(2026, "Rudy Gobert")).observations).toEqual([]);
  });
  it("ordinary specialist: Tobias Harris 2025-26 (Scoring Big, Scoring only just over its line) is described as about average, with the number", () => {
    const f = fan(find(2026, "Tobias Harris"));
    expect(f.archetype).toBe("Scoring Big"); // stored "Interior Scorer" via the scoring-based fallback (audit, Dec 14)
    expect(f.details.map((d) => `${d.label} ${d.value} ${d.met}`)).toEqual(["Scoring 55 true", "Attacking the Basket (for Interior Scorer) 38 false"]);
    expect(f.lead).toBe("A big man who scores about as much per possession as the average eligible player.");
    expect(f.observations.map((o) => `${o.name} ${o.value} · ${o.avg}`)).toEqual(["Points per 100 possessions 23.2 · Eligible-player average: 22.5"]);
  });
  it("Balanced with verified standouts: Lonzo Ball 2025-26 shows his ranks, not 'all-around', and the mix (not one stat) decides the role", () => {
    const f = fan(find(2026, "Lonzo Ball"));
    expect(f.archetype).toBe("Balanced Guard");
    expect(f.lead).toBe("A guard who shoots from three and gets steals, but his overall mix doesn’t match a specialist role.");
    expect(f.evidence.map((e) => `${e.name} ${e.value} · ${e.rank}`)).toEqual(["Shots from three 84% · 4th of 377 eligible players", "Steal rate 3.0% · 12th of 377 eligible players"]);
    expect(f.observations).toEqual([]);
    expect(f.balanced?.closest).toBe("Perimeter Shot Creator");
  });
  it("thresholds: near average is within 10% either way; a tendency is 10%+ better and top half; both need a rank", () => {
    expect(isNearAverage("pts100", [24.7, 100, 377, false], 22.5)).toBe(true); //  +9.8%
    expect(isNearAverage("pts100", [20.3, 300, 377, false], 22.5)).toBe(true); //  -9.8%
    expect(isNearAverage("pts100", [24.8, 100, 377, false], 22.5)).toBe(false); // +10.2%
    expect(isNearAverage("pts100", [22.5, null, null, false], 22.5)).toBe(false); // unranked
    expect(isTendency("pts100", [24.8, 188, 377, false], 22.5)).toBe(true);
    expect(isTendency("pts100", [24.8, 189, 377, false], 22.5)).toBe(false); // outside the top half
    expect(isTendency("tov_pct", [11.0, 100, 377, false], 12.3)).toBe(true); // fewer turnovers is better
  });
  it("an unranked balanced season makes no comparison claim", () => {
    const r = Object.values(SEASONS).flat().find((x) => x.archetype.startsWith("Balanced") && !eligible(x))!;
    const f = fan(r);
    expect(f.lead).toBe(balancedLead(r.pos_group));
    expect(f.observations).toEqual([]);
  });
});
