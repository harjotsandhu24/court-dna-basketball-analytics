import { afterEach, describe, expect, it, vi } from "vitest";
import { careerFallback, careerFallbackText } from "@/lib/careerFallback";
import { SEASON_MAX } from "@/lib/config";

// Owner, Dec 29: three distinct cases for a current-season Career link that shows a completed season. Retirement is
// never inferred from a disabled provider or from his last season alone, and the wording never says "retired".
const recent = SEASON_MAX; // played last season
const old = SEASON_MAX - 7; // e.g. Dirk's 2018-19

describe("career current-season fallback", () => {
  it("1. data unavailable (provider off, disabled or failed): no claim about the player, even an old one", () => {
    for (const lastSeason of [recent, old]) {
      expect(careerFallback({ asked: true, liveOn: false, reason: undefined, lastSeason })).toBe("unavailable");
      expect(careerFallback({ asked: true, liveOn: true, reason: "disabled", lastSeason })).toBe("unavailable");
      expect(careerFallback({ asked: true, liveOn: true, reason: "error", lastSeason })).toBe("unavailable");
    }
    const t = careerFallbackText("unavailable", "Jayson Tatum", "2025-26");
    expect(t).toBe("2026-27 so far isn’t available here, so this shows 2025-26, his most recent season in COURT DNA.");
    expect(t).not.toMatch(/Tatum|no recorded|games/);
  });
  it("2. no recorded games: confirmed by the season API for a recent player", () => {
    expect(careerFallback({ asked: true, liveOn: true, reason: "no_games", lastSeason: recent })).toBe("no_games");
    expect(careerFallback({ asked: true, liveOn: true, reason: "not_linked", lastSeason: SEASON_MAX - 1 })).toBe("no_games");
    expect(careerFallbackText("no_games", "Jayson Tatum", "2025-26")).toBe("Jayson Tatum has no recorded 2026-27 games yet, so this shows 2025-26, his latest completed season.");
  });
  it("3. former player: confirmed no games AND an old last season; facts only, never 'retired'", () => {
    expect(careerFallback({ asked: true, liveOn: true, reason: "no_games", lastSeason: old })).toBe("former");
    expect(careerFallback({ asked: true, liveOn: true, reason: "not_linked", lastSeason: SEASON_MAX - 2 })).toBe("former");
    const t = careerFallbackText("former", "Dirk Nowitzki", "2018-19");
    expect(t).toBe("Dirk Nowitzki has no recorded 2026-27 games. His most recent NBA season in COURT DNA is 2018-19.");
    expect(t).not.toMatch(/retir|yet|final/i);
  });
  it("no notice when not asked, while loading, or when the season loaded", () => {
    expect(careerFallback({ asked: false, liveOn: false, reason: undefined, lastSeason: old })).toBeNull();
    expect(careerFallback({ asked: true, liveOn: true, reason: undefined, lastSeason: recent })).toBeNull();
  });
});

describe("season API reasons reach the page", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });
  for (const [status, body, expected] of [[404, { reason: "no_games" }, "no_games"], [404, { reason: "not_linked" }, "not_linked"], [404, { reason: "disabled" }, "disabled"], [503, { reason: "source_unreachable" }, "error"]] as const) {
    it(`${status} ${body.reason} → ${expected}`, async () => {
      vi.stubEnv("NEXT_PUBLIC_LIVE_ENABLED", "1");
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
      const m = await import("@/lib/liveSeason");
      await m.loadLiveSeason(`x${status}${body.reason}01`.slice(0, 9).replace(/[^a-z]/g, "a") + "01").catch(() => null);
      const id = `x${status}${body.reason}01`.slice(0, 9).replace(/[^a-z]/g, "a") + "01";
      expect(m.liveSeasonMissReason(id)).toBe(expected);
    });
  }
  it("data off on this deployment → disabled without a request", async () => {
    vi.stubEnv("NEXT_PUBLIC_LIVE_ENABLED", "0");
    const m = await import("@/lib/liveSeason");
    expect(m.liveSeasonMissReason("tatumja01")).toBe("disabled");
  });
});
