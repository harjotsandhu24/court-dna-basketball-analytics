#!/usr/bin/env node
/**
 * Adds verified identities from analysis/crosswalk/nba_to_bbr.csv to lib/live/data/historical-bridge.json (Dec 30 audit:
 * before 2003 most players had no bridge entry, so a game could be matched to the same player's own seasons).
 *
 * The crosswalk was built by the shot import (analysis/shot_import.py): each NBA person id was matched to a
 * Basketball-Reference id per season by name AND that season's box-score counts (field-goal attempts and makes, games,
 * teams), or by the counts alone where the name is spelled differently. Only rows with status "verified" or
 * "verified_stats_only_name_differs" are used, only ids in COURT DNA's players_index, and only NBA ids that map to one
 * Basketball-Reference id in every season. Existing bridge entries are never changed; a disagreement stops the build.
 * The runtime name check in lib/live/identity.ts still applies before a link is shown.
 *
 * Usage: node scripts/live/add-crosswalk-to-bridge.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const index = JSON.parse(readFileSync("public/data/players_index.json", "utf8"));
const bridgePath = "lib/live/data/historical-bridge.json";
const bridge = JSON.parse(readFileSync(bridgePath, "utf8"));
const lines = readFileSync("analysis/crosswalk/nba_to_bbr.csv", "utf8").trim().split(/\r?\n/);
const header = lines.shift().split(",");
const c = (n) => header.indexOf(n);
const [iB, iN, iS, iM] = ["bbr_id", "nba_id", "status", "method"].map(c);
const OK = new Set(["verified", "verified_stats_only_name_differs"]);
const byNba = new Map();
for (const line of lines) {
  const f = line.split(",");
  if (!OK.has(f[iS])) continue;
  const nba = f[iN], bbr = f[iB];
  if (!/^\d+$/.test(nba) || !/^[a-z.'-]{2,12}\d{2}$/.test(bbr)) continue;
  const e = byNba.get(nba) ?? { ids: new Set(), methods: new Set(), status: new Set() };
  e.ids.add(bbr); e.methods.add(f[iM]); e.status.add(f[iS]);
  byNba.set(nba, e);
}
const reverse = new Map();
for (const [nba, e] of byNba) for (const b of e.ids) reverse.set(b, [...(reverse.get(b) ?? []), nba]);
let added = 0, agreed = 0, notInIndex = 0, ambiguous = 0;
const disagreements = [];
for (const [nba, e] of byNba) {
  if (e.ids.size !== 1) { ambiguous++; continue; }
  const bbr = [...e.ids][0];
  if (reverse.get(bbr).length !== 1) { ambiguous++; continue; }
  if (!index[bbr]) { notInIndex++; continue; }
  const cur = bridge.map[nba];
  if (cur) { if (cur[0] === bbr) agreed++; else disagreements.push([nba, cur[0], bbr]); continue; }
  bridge.map[nba] = [bbr, index[bbr].name, e.status.has("verified") ? "crosswalk_name_stats" : "crosswalk_stats"];
  added++;
}
if (disagreements.length) { console.error("disagreements with existing bridge entries:", disagreements); process.exit(1); }
bridge.map = Object.fromEntries(Object.entries(bridge.map).sort(([a], [b]) => a.localeCompare(b)));
bridge.crosswalk = { source: "analysis/crosswalk/nba_to_bbr.csv (name and box-score counts per season)", added, agreedWithExisting: agreed, notInIndex, ambiguousSkipped: ambiguous, generated: new Date().toISOString().slice(0, 10) };
bridge.counts.linked = Object.keys(bridge.map).length;
for (const v of Object.values(bridge.map)) void v;
bridge.counts.methods = Object.values(bridge.map).reduce((m, v) => ((m[v[2]] = (m[v[2]] ?? 0) + 1), m), {});
writeFileSync(bridgePath, JSON.stringify(bridge) + "\n");
console.log(JSON.stringify({ linked: bridge.counts.linked, ...bridge.crosswalk }));
