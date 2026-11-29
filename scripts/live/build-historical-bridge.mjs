#!/usr/bin/env node
/**
 * Builds lib/live/data/historical-bridge.json: NBA person id -> COURT DNA (Basketball-Reference) player id.
 *
 * Source: llimllib/nba_data pipeline/player_ids.csv, rows with source=bbref (each row records HOW it was
 * matched: name_team, player_page or manual). Only ids that exist in COURT DNA's players_index are kept, and
 * the COURT DNA name is stored next to each one so the app can require a SECOND, independent check at runtime:
 * a link is only shown when the current-season name matches this name (lib/live/identity.ts). Anything that
 * fails either check stays unlinked; names are never used to create a match on their own.
 *
 * Usage: node scripts/live/build-historical-bridge.mjs <player_ids.csv> [source commit sha]
 */
import { readFileSync, writeFileSync } from "node:fs";

const [csvPath, sourceSha = "unknown"] = process.argv.slice(2);
if (!csvPath) {
  console.error("usage: build-historical-bridge.mjs <player_ids.csv> [source commit sha]");
  process.exit(2);
}
const index = JSON.parse(readFileSync("public/data/players_index.json", "utf8"));
const lines = readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
const header = lines.shift().split(",");
const col = (name) => header.indexOf(name);
const [iSource, iSourceId, iPlayer, iMethod] = ["source", "source_id", "player_id", "method"].map(col);
if ([iSource, iSourceId, iPlayer, iMethod].some((i) => i < 0)) throw new Error(`unexpected header: ${header.join(",")}`);

const byNba = {};
const methods = {};
let skippedNotInIndex = 0;
const conflicts = [];
for (const line of lines) {
  const f = line.split(",");
  if (f[iSource] !== "bbref") continue;
  const bbref = f[iSourceId];
  const nba = f[iPlayer];
  if (!/^\d+$/.test(nba) || !/^[a-z]{2,12}\d{2}$/.test(bbref)) continue;
  if (!index[bbref]) {
    skippedNotInIndex++;
    continue;
  }
  if (byNba[nba] && byNba[nba][0] !== bbref) conflicts.push([nba, byNba[nba][0], bbref]);
  byNba[nba] = [bbref, index[bbref].name, f[iMethod]];
  methods[f[iMethod]] = (methods[f[iMethod]] ?? 0) + 1;
}
// one NBA id mapping to two COURT DNA ids is ambiguous: drop both rather than guess
for (const [nba] of conflicts) delete byNba[nba];

const out = {
  source: "https://github.com/llimllib/nba_data/blob/" + sourceSha + "/pipeline/player_ids.csv",
  generated: new Date().toISOString().slice(0, 10),
  note: "NBA person id -> [COURT DNA player id, COURT DNA name, match method]. Shown only when the current-season name also matches.",
  counts: { linked: Object.keys(byNba).length, skippedNotInIndex, ambiguousDropped: conflicts.length, methods },
  map: Object.fromEntries(Object.entries(byNba).sort(([a], [b]) => a.localeCompare(b))),
};
writeFileSync("lib/live/data/historical-bridge.json", JSON.stringify(out) + "\n");
console.log(JSON.stringify(out.counts));
