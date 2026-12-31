import { describe, expect, it } from "vitest";
import { defaultWindow, windowAt } from "../lib/live/derive";
import { ordinal, resemblanceMeaning } from "../components/live/PlayedLike";

const games = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("Player Evolution starting window", () => {
  it("opens on the longest window that can be compared with the games before it", () => {
    expect(defaultWindow(games(20), 19)).toBe("10"); // 10 vs the 10 before
    expect(defaultWindow(games(20), 15)).toBe("5"); // Nov 22 case: 10 before 16 games isn't possible, 5 is
    expect(defaultWindow(games(19), 18)).toBe("5");
    expect(defaultWindow(games(10), 9)).toBe("5");
    expect(defaultWindow(games(9), 8)).toBe("season");
    expect(defaultWindow(games(1), 0)).toBe("season");
  });
  it("whatever it picks, the comparison exists", () => {
    for (let n = 1; n <= 30; n++)
      for (let e = 0; e < n; e++) {
        const k = defaultWindow(games(n), e);
        if (k !== "season") expect(windowAt(games(n), e, Number(k)).previous).not.toBeNull();
      }
  });
});

describe("Style Resemblance labels", () => {
  it("are ordinal percentiles, never a percent", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 77, 97, 98, 99].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "77th", "97th", "98th", "99th"]);
    for (const p of [77, 90, 99]) expect(resemblanceMeaning(p)).not.toMatch(/%|identical|probab/);
  });
});

describe("historical match card sentence", async () => {
  const { resemblanceSentence } = await import("../components/live/PlayedLike");
  const pt = (text: string) => ({ feature: "ast_percent" as const, text, game: "", season: "" });
  it("one short sentence: the two similarities, or the plain overall line", () => {
    expect(resemblanceSentence({ similarities: [pt("Similar playmaking"), pt("Similar share of team plays")] })).toBe("Similar playmaking and share of team plays.");
    expect(resemblanceSentence({ similarities: [pt("Similar rebounding")] })).toBe("Similar rebounding.");
    expect(resemblanceSentence({ similarities: [] })).toBe("Close across the board, with no single stat standing out.");
  });
});

// Owner, Dec 8 2026: insight first, in basketball language, and every number explained in words. The match strength
// (a percentile against real games, each against the player's own season) is never shown as a bare "89th percentile".
describe("played-like copy for everyday fans", async () => {
  const { closenessSentence, STRENGTH_LABEL } = await import("../lib/gameMatch/strength");
  it("explains the number with its real reference (games against their own player's season), never as 'percentile'", () => {
    const s = closenessSentence(89, "DeRozan\u2019s 2021-22");
    expect(s).toBe("Close match: this game looked more like DeRozan\u2019s 2021-22 than 89% of 2025-26 NBA games looked like that player\u2019s own season.");
    for (const p of [50, 77, 85, 95, 99]) {
      const t = closenessSentence(p, "X");
      expect(t).not.toMatch(/percentile|identical|probab|qualified|normali|z-score/i);
      expect(t).toContain(`${p}% of 2025-26 NBA games`);
    }
    expect(closenessSentence(96, "X").startsWith(STRENGTH_LABEL["very-close"])).toBe(true);
    // the featured card shows the percentile itself (owner, Dec 8) and explains it in the same sentence
    expect(closenessSentence(89, "DeRozan\u2019s 2021-22", false)).toBe("89th percentile: this game looked more like DeRozan\u2019s 2021-22 than 89% of 2025-26 NBA games looked like that player\u2019s own season.");
    expect(closenessSentence(83, "X", false).startsWith("83rd percentile: ")).toBe(true);
    expect(closenessSentence(91, "X", false).startsWith("91st percentile: ")).toBe(true);
    expect(closenessSentence(72, "X", false).startsWith("72nd percentile: ")).toBe(true);
    expect(closenessSentence(11, "X", false).startsWith("11th percentile: ")).toBe(true);
    expect(closenessSentence(80, "X").startsWith(STRENGTH_LABEL.fair)).toBe(true);
    expect(closenessSentence(45, "X").startsWith(STRENGTH_LABEL.loose)).toBe(true);
  });
});
