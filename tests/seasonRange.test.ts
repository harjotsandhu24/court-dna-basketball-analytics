import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SEASON_COUNT, SEASON_MAX, SEASON_MIN, SEASON_RANGE, seasonLabel } from "@/lib/config";

// Final consistency pass (owner, Dec 14): the archive's range comes from the shipped data, not a hand-typed constant,
// and user-facing copy reads it from lib/config instead of repeating "1996-97 to 2025-26".
describe("archive season range follows the exported data", () => {
  const meta = JSON.parse(fs.readFileSync("public/data/meta.json", "utf8"));
  const seasonFiles = fs.readdirSync("public/data/seasons").map((f) => Number(f.replace(".json", ""))).sort((a, b) => a - b);

  it("SEASON_MIN / SEASON_MAX equal meta.json and the season files actually shipped", () => {
    expect([SEASON_MIN, SEASON_MAX]).toEqual(meta.season_range);
    expect([seasonLabel(SEASON_MIN), seasonLabel(SEASON_MAX)]).toEqual(meta.season_range_label);
    expect(seasonFiles[0]).toBe(SEASON_MIN);
    expect(seasonFiles[seasonFiles.length - 1]).toBe(SEASON_MAX);
    expect(seasonFiles.length).toBe(SEASON_COUNT);
    expect(SEASON_RANGE).toBe(`${seasonLabel(SEASON_MIN)} to ${seasonLabel(SEASON_MAX)}`);
  });

  it("no page or component hard-codes the archive's full range", () => {
    const walk = (d: string): string[] =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    const files = [...walk("app"), ...walk("components")].filter((f) => /\.tsx?$/.test(f) && !f.includes(`${path.sep}qa${path.sep}`) && !f.includes(`${path.sep}api${path.sep}`));
    const first = seasonLabel(SEASON_MIN).replace("-", "(?:-|&ndash;|–)");
    const last = seasonLabel(SEASON_MAX).replace("-", "(?:-|&ndash;|–)");
    // A range written out literally, e.g. "1996-97 to 2025-26" or "(1996&ndash;97\n to 2025&ndash;26)".
    const literal = new RegExp(`${first}\\s+(?:to|through)\\s+${last}`);
    // Lines that state a calculated historical figure keep its literal years on purpose (e.g. the PPG benchmark range).
    const allowed = /PPG across|21% in 1996-97/;
    const offenders = files.flatMap((f) => {
      const src = fs.readFileSync(f, "utf8").split("\n");
      return src.flatMap((line, i) => {
        const pair = `${line}\n${src[i + 1] ?? ""}`;
        return literal.test(pair) && !allowed.test(pair) && literal.test(line + " " + (src[i + 1] ?? "").trim()) ? [`${f}:${i + 1}`] : [];
      });
    });
    expect([...new Set(offenders)]).toEqual([]);
  });
});
