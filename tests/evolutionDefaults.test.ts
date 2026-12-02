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
    expect(resemblanceSentence({ similarities: [] })).toBe("Their overall statistical profiles were relatively close, but no single trait matched especially closely.");
  });
});
