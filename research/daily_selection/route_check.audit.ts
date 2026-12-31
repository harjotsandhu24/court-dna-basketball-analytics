/** Rare-skill route on real data (2025-26): every date's featured kinds, and the dates with a skill card. */
import { test } from "vitest";
import fs from "node:fs";
import { getLiveSeason } from "@/lib/live/snapshot";
import { featuredPerformances, scheduleDates, skillLine } from "@/lib/live/derive";
test("route check", async () => {
  const s = await getLiveSeason(Number(process.env.SEASON ?? 2026));
  const out: any[] = []; const kinds: Record<string, number> = {};
  for (const d of scheduleDates(s)) {
    const f = featuredPerformances(s, d);
    for (const x of f) kinds[x.kind] = (kinds[x.kind] ?? 0) + 1;
    if (f.some((x) => x.kind === "skill")) out.push({ date: d, cards: f.map((x) => `${x.kind}: ${s.players.get(x.performance.line.playerId)?.name}${x.skill ? ` (${skillLine(x.skill)}, ${x.skill.matching}/${x.skill.pool})` : ""}`) });
  }
  fs.writeFileSync("research/daily_selection/results/route_check.json", JSON.stringify({ kinds, skillDates: out }, null, 1));
}, 600000);
