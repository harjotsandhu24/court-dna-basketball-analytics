/** Before/after "What changed" lines for a few real careers (old rule inline, new rule from lib/careerCallouts). */
import { test } from "vitest";
import fs from "node:fs";
import { careerCallouts } from "@/lib/careerCallouts";
import { TRAIT_DIMENSIONS } from "@/lib/config";
import { DIMENSION_DISPLAY_LABEL } from "@/lib/courtPrint";
const has = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
test("career examples", () => {
  const out: any[] = [];
  for (const id of ["jamesle01", "duncati01", "jackja01", "bryanko01", "garneke01", "curryst01", "westbru01", "howardw01"]) {
    const f = `public/data/career/${id}.json`; if (!fs.existsSync(f)) continue;
    const s = JSON.parse(fs.readFileSync(f, "utf8"));
    const old = TRAIT_DIMENSIONS.flatMap((dim) => { const w = s.filter((x: any) => has(x.traits[dim])); if (w.length < 2) return []; const d = w[w.length - 1].traits[dim] - w[0].traits[dim]; return Math.abs(d) >= 15 ? [{ dim, d, a: w[0], b: w[w.length - 1] }] : []; })
      .sort((x: any, y: any) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 4)
      .map((x: any) => `${DIMENSION_DISPLAY_LABEL[x.dim]} ${x.d > 0 ? "rose" : "fell"}: ahead of ${Math.round(x.a.traits[x.dim])}% ... in ${x.a.season_label}${x.a.qualified === false ? " (short season)" : ""}, ${Math.round(x.b.traits[x.dim])}% in ${x.b.season_label}${x.b.qualified === false ? " (short season)" : ""}`);
    out.push({ player: s[0].player, before: old, after: careerCallouts(s) });
  }
  fs.writeFileSync("research/full_audit/results/career_examples.json", JSON.stringify(out, null, 1));
});
