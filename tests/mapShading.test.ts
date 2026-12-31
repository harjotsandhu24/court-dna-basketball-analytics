/** Player Map similarity shading (owner, Dec 30, 2026, option C). */
import { describe, expect, it } from "vitest";
import { similarityShade } from "../lib/mapShading";
describe("Player Map similarity shading", () => {
  it("brighter for higher Style Match, never invisible", () => {
    const xs = [99, 90, 80, 75, 60, 50, 30, 0].map(similarityShade);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeLessThanOrEqual(xs[i - 1]);
    expect(similarityShade(95)).toBe(1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0.38); // the faintest tier stays easy to see and select
  });
});
