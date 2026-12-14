import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SEASON_MAX } from "@/lib/config";
import { VIEW_ORDER, viewForPath, viewTarget, type ViewContext } from "@/lib/playerViews";
import type { PlayersIndex } from "@/lib/types";

/** Unified player navigation (owner, Phase 2, Dec 10): searching keeps the section you're in, and every view link keeps
 *  the player and season, using existing routes only. */
const idx = JSON.parse(readFileSync("public/data/players_index.json", "utf8")) as PlayersIndex;
const live: ViewContext = { live: true };
const t = (v: Parameters<typeof viewTarget>[0], id: string, season: number | null, ctx: ViewContext = live) => viewTarget(v, id, idx[id].name, idx[id], season, ctx);

describe("the section you're in is the default", () => {
  it.each([
    ["/career/antetgi01", "career"], ["/career", "career"], ["/player/curryst01/2016", "dna"], ["/shots", "shots"],
    ["/compare", "compare"], ["/compare/history", "compare"], ["/compare/current", "compare"],
    ["/players/203507/current", "games"], ["/game/0022600123", "games"], ["/", null], ["/galaxy", null], ["/methodology", null],
  ])("%s → %s", (p, v) => expect(viewForPath(p)).toBe(v));
});

describe("links keep the player and season, on existing routes", () => {
  it("Career Explorer → Gobert's Career Explorer at the picked season", () => {
    expect(t("career", "goberru01", 2026)).toEqual({ ok: true, href: "/career/goberru01?season=2026" });
  });
  it("Player DNA, Shot Chart", () => {
    expect(t("dna", "curryst01", 2016)).toEqual({ ok: true, href: "/player/curryst01/2016" });
    expect(t("shots", "jamesle01", 2013)).toEqual({ ok: true, href: "/shots?player=jamesle01&season=2013" });
  });
  it("a season he didn't play becomes his latest, never a dead link", () => {
    const latest = Math.max(...idx.jordami01.seasons);
    expect(t("dna", "jordami01", 2020)).toEqual({ ok: true, href: `/player/jordami01/${latest}` });
  });
  it("every player in the index has a working DNA, Career, Shot Chart and Compare link", () => {
    for (const id of Object.keys(idx)) for (const v of ["dna", "career", "shots", "compare"] as const) expect(t(v, id, null).ok).toBe(true);
  });
});

describe("Compare keeps the other selection", () => {
  it("both sides filled: the second side is replaced, the first kept", () => {
    expect(t("compare", "goberru01", 2026, { live: true, pathname: "/compare", search: "?a=curryst01_2016&b=jamesle01_2013" })).toEqual({ ok: true, href: "/compare?a=curryst01_2016&b=goberru01_2026" });
  });
  it("only one side: the empty side is filled", () => {
    expect(t("compare", "goberru01", 2026, { live: true, pathname: "/compare", search: "?a=curryst01_2016" })).toEqual({ ok: true, href: "/compare?a=curryst01_2016&b=goberru01_2026" });
    expect(t("compare", "goberru01", 2026, { live: true, pathname: "/compare", search: "?b=jamesle01_2013" })).toEqual({ ok: true, href: "/compare?a=goberru01_2026&b=jamesle01_2013" });
  });
  it("this season vs history keeps the current player", () => {
    expect(t("compare", "goberru01", 2026, { live: true, pathname: "/compare/history", search: "?a=203507&b=curryst01_2016" })).toEqual({ ok: true, href: "/compare/history?a=203507&b=goberru01_2026" });
  });
  it("from a player page, compares that player with the one searched", () => {
    expect(t("compare", "goberru01", 2026, { live: true, pathname: "/career/antetgi01", current: { id: "antetgi01", season: 2026 } })).toEqual({ ok: true, href: "/compare?a=antetgi01_2026&b=goberru01_2026" });
  });
});

describe("this season's Compare stays this season's", () => {
  const cc = { live: true, pathname: "/compare/current", currentCompare: { a: "203507", b: "1629029", players: { goberru01: "203497", antetgi01: "203507" } } };
  it("a player with games this season replaces the second side, the first kept", () => {
    expect(t("compare", "goberru01", 2026, cc)).toEqual({ ok: true, href: "/compare/current?a=203507&b=203497" });
  });
  it("an empty first side is filled first", () => {
    expect(t("compare", "goberru01", 2026, { ...cc, currentCompare: { ...cc.currentCompare, a: null, b: null } })).toEqual({ ok: true, href: "/compare/current?a=203497" });
  });
  it("a player without games this season: not switched to the historical Compare, the reason given", () => {
    const r = t("compare", "jordami01", null, cc);
    expect(r).toEqual({ ok: false, reason: "Michael Jordan has no 2026-27 games, so he can't be added to this season's comparison." });
  });
});

describe("current-season games", () => {
  it("a player active last season gets his current-season page", () => {
    expect(t("games", "goberru01", null)).toEqual({ ok: true, href: "/players/from/goberru01" });
  });
  it("a retired player: not available, with the reason", () => {
    const r = t("games", "jordami01", null);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toMatch(/^Michael Jordan has no \d{4}-\d{2} games: his last season in COURT DNA is \d{4}-\d{2}\.$/);
  });
  it("not offered when current-season pages are off", () => {
    expect(t("games", "goberru01", null, { live: false }).ok).toBe(false);
  });
  it("on a game page, a player who played in that game opens his line in the same game", () => {
    const ctx = { live: true, game: { id: "0022600123", players: { "203497": "goberru01" } } };
    expect(t("games", "goberru01", null, ctx)).toEqual({ ok: true, href: "/game/0022600123?player=203497" });
    expect(t("games", "antetgi01", null, ctx)).toEqual({ ok: true, href: "/players/from/antetgi01" });
  });
  it("the view order is the one the owner listed", () => {
    expect(VIEW_ORDER).toEqual(["dna", "career", "shots", "compare", "games"]);
    expect(Math.max(...idx.goberru01.seasons)).toBe(SEASON_MAX);
  });
});

describe("a comparison carried into Shot Profiles (Dec 14 navigation audit)", async () => {
  const { parseCompareContext, compareContextParam, compareBackLabel } = await import("@/lib/playerViews");
  it("round-trips the exact pair and seasons", () => {
    const raw = compareContextParam({ player_id: "jamesle01", season: 2009 }, { player_id: "wadedw01", season: 2009 });
    expect(raw).toBe("jamesle01_2009,wadedw01_2009");
    expect(parseCompareContext(raw)).toEqual({ a: { id: "jamesle01", season: 2009 }, b: { id: "wadedw01", season: 2009 }, raw });
  });
  it("ignores anything that isn't two valid player-seasons", () => {
    for (const bad of [null, "", "jamesle01_2009", "jamesle01_2009,", "jamesle01_2009,wadedw01_1900", "a,b", "jamesle01_2009,wadedw01_2009,x"]) expect(parseCompareContext(bad), String(bad)).toBeNull();
  });
  it("names the way back with surnames, the season once when shared, and full names when surnames match", () => {
    const same = parseCompareContext("jamesle01_2009,wadedw01_2009")!;
    expect(compareBackLabel(same, "LeBron James", "Dwyane Wade")).toBe("Back to James vs. Wade, 2008-09");
    const diff = parseCompareContext("jamesle01_2009,wadedw01_2011")!;
    expect(compareBackLabel(diff, "LeBron James", "Dwyane Wade")).toBe("Back to James 2008-09 vs. Wade 2010-11");
    expect(compareBackLabel(parseCompareContext("jamesle01_2009,jamesmi01_2009")!, "LeBron James", "Mike James")).toBe("Back to LeBron James vs. Mike James, 2008-09");
  });
});
