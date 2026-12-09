import { describe, expect, it } from "vitest";
import { charEm, longestPieceEm, nameFitVars } from "@/lib/nameFit";

describe("display-name fitting", () => {
  it("accented capitals measure like their base letter (Anton's own widths)", () => {
    expect(charEm("Č")).toBe(charEm("C"));
    expect(charEm("ņ")).toBe(charEm("N"));
    expect(charEm("ş")).toBe(charEm("S"));
  });
  it("finds the widest unbreakable piece: words, and pieces after a hyphen", () => {
    expect(longestPieceEm("Nickeil Alexander-Walker")).toBeCloseTo([..."ALEXANDER-"].reduce((s, c) => s + charEm(c), 0), 5);
    expect(longestPieceEm("Kristaps Porziņģis")).toBeCloseTo([..."PORZIŅĢIS"].reduce((s, c) => s + charEm(c), 0), 5);
    expect(longestPieceEm("Giannis Antetokounmpo")).toBeGreaterThan(longestPieceEm("Luka Dončić"));
    expect(longestPieceEm("D'Angelo Russell")).toBeGreaterThan(0);
  });
  it("adds slack for the italic lean", () => {
    expect(+nameFitVars("Jokić")["--name-em"]).toBeCloseTo(longestPieceEm("Jokić") + 0.2, 3);
  });
});
