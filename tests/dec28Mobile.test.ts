import { describe, expect, it } from "vitest";
import fs from "node:fs";

// Issue 145: Shooting DNA deep links raised a hydration mismatch because the Shot Chart | Shooting DNA view was read
// from the URL hash during render. The first render must match the server (chart); the hash is read after hydration.
describe("Shot Chart | Shooting DNA view (issue 145)", () => {
  const src = fs.readFileSync("app/shots/page.tsx", "utf8");
  it("starts on the chart and reads the hash in an effect", () => {
    expect(src).toMatch(/useState<"chart" \| "dna">\("chart"\)/);
    expect(src).not.toMatch(/useState<"chart" \| "dna">\(\(\) =>/);
    expect(src).toMatch(/const sync = \(\) => setView\(isDna\(window\.location\.hash\)[^\n]*\n\s*sync\(\);/);
  });
});
