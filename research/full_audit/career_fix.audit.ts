/**
 * Career Explorer fix (Dec 30): the production "What changed" rule before (first vs last season with the trait, all
 * seasons) and after (traitShifts: qualified seasons, averaged windows, sustained) on every career in the data.
 */
import { test } from "vitest";
import fs from "node:fs";
import { traitShifts, careerDiscovery, startedBeforeData, possiblyActive } from "@/lib/careerCallouts";
import { TRAIT_DIMENSIONS } from "@/lib/config";
import type { PlayerSeasonRecord } from "@/lib/types";
const has = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
test("career callouts before/after", () => {
  const files = fs.readdirSync("public/data/career").filter((f) => f.endsWith(".json"));
  const out = { careers: files.length, before: { callouts: 0, smallEndpoint: 0, laterReversal: 0, careersWithAny: 0 }, after: { callouts: 0, smallEndpoint: 0, laterReversal: 0, peakNamed: 0, careersWithAny: 0 }, leads: { pre1997Relabelled: 0, activeRelabelled: 0, rankLeadsAfter: 0 }, examples: [] as string[] };
  for (const f of files) {
    const s = JSON.parse(fs.readFileSync(`public/data/career/${f}`, "utf8")) as PlayerSeasonRecord[];
    let b = 0, a = 0;
    for (const dim of TRAIT_DIMENSIONS) {
      const w = s.filter((x) => has(x.traits[dim]));
      if (w.length < 2) continue;
      const vals = w.map((x) => x.traits[dim] as number), d = vals[vals.length - 1] - vals[0];
      if (Math.abs(d) < 15) continue;
      b++; out.before.callouts++;
      if (w[0].qualified === false || w[w.length - 1].qualified === false) out.before.smallEndpoint++;
      if ((d > 0 && Math.max(...vals) - vals[vals.length - 1] >= 15) || (d < 0 && vals[vals.length - 1] - Math.min(...vals) >= 15)) out.before.laterReversal++;
    }
    for (const t of traitShifts(s)) {
      a++; out.after.callouts++;
      if ([...t.early, ...t.late].some((x) => x.qualified === false)) out.after.smallEndpoint++;
      // a reversal = a season BETWEEN the two groups 15+ points past the later average in the direction of the change
      const q = s.filter((x) => x.qualified !== false && has(x.traits[t.dim])).map((x) => x.traits[t.dim] as number);
      const mid = q.slice(t.early.length, q.length - t.late.length);
      if (mid.length && ((t.delta > 0 && Math.max(...mid) - t.b >= 15) || (t.delta < 0 && t.b - Math.min(...mid) >= 15))) { out.after.laterReversal++; if (t.peak) out.after.peakNamed++; }
      if (out.examples.length < 6 && f.startsWith("j")) out.examples.push(`${s[0].player}: ${t.dim} ${Math.round(t.a)} -> ${Math.round(t.b)} (${t.early[0].season_label}.. vs ..${t.late[t.late.length - 1].season_label})`);
    }
    if (b) out.before.careersWithAny++;
    if (a) out.after.careersWithAny++;
    const d = careerDiscovery(s);
    if (d?.before?.label.includes("since 1996-97")) out.leads.pre1997Relabelled++;
    if (d && possiblyActive(s) && /recent/.test(d.headline + (d.after?.label ?? ""))) out.leads.activeRelabelled++;
    if (d?.kind === "rank") out.leads.rankLeadsAfter++;
    void startedBeforeData;
  }
  fs.writeFileSync("research/full_audit/results/career_fix.json", JSON.stringify(out, null, 1));
});
