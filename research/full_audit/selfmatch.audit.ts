import { test } from "vitest";
import fs from "node:fs";
import { candidatesFrom, gameProfile, matchGame } from "@/lib/gameMatch/model";
import poolJson from "@/lib/gameMatch/pool.json";
const pool = poolJson as any;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
test("self-match", () => {
  const C = candidatesFrom(pool); const out: any = {};
  for (const season of [1997, 2000, 2003, 2006, 2009, 2012, 2018, 2026]) {
    const games = JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${season}.json`, "utf8")).filter((g: any) => g.tags.sample);
    let n = 0, unbridged = 0, selfTop = 0; const ex: string[] = [];
    for (const g of games) {
      const p = gameProfile(g.input, pool); if (!p.eligible) continue; n++;
      if (g.brId) continue; unbridged++;
      const m = matchGame(p, C, { excludePlayerId: null, alternatives: "discovery" }); // production passes null when the bridge has no id
      const top = m.matches[0] ?? m.nearest; if (!top) continue;
      if (norm(top.candidate.name) === norm(g.name ?? "")) { selfTop++; if (ex.length < 3) ex.push(`${g.name} ${g.date} -> ${top.candidate.name} ${top.candidate.season}`); }
    }
    out[season] = { eligibleSampleGames: n, unbridged, unbridgedShare: +(unbridged / n).toFixed(3), topMatchIsHimself: selfTop, shareOfAllGames: +(selfTop / n).toFixed(3), examples: ex };
  }
  fs.writeFileSync("research/full_audit/results/selfmatch.json", JSON.stringify(out, null, 1));
});
