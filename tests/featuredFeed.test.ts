import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { featuredPerformances } from "@/lib/live/derive";
import { buildFeaturedFeed, latestCompletedNight, FEATURED_FEED_VERSION } from "@/lib/live/featuredFeed";
import type { MatchView } from "@/lib/gameMatch/live";
import { NO_CONVINCING_MATCH } from "@/lib/gameMatch/strength";
import { pickPortrait } from "@/lib/live/featuredFeed";
import { buildSeason, series, T, type FixtureGame, type FixtureLine } from "./helpers/liveFixture";

/**
 * DNA Daily featured feed for the portfolio thumbnail (owner, Dec 29, 2026). Synthetic seasons only; no real player.
 * The feed must reuse DNA Daily's own lead pick and only ever describe a COMPLETED night.
 */
const history = series(101, "2026-10-21");
const historyLines: FixtureLine[] = history.flatMap((g, i) =>
  Array.from({ length: 10 }, (_, k) => ({ game: g.id, player: `H${k}`, team: k < 5 ? g.home : g.away, pts: 10 + ((i * 7 + k * 5) % 15), ast: 1 + ((i * 3 + k) % 8) })),
);
const done = "2027-02-05";
const partial = "2027-02-06";
const games: FixtureGame[] = [
  { id: "0022609001", date: done, home: T.LAL, away: T.GSW, score: [119, 120] },
  { id: "0022609002", date: done, home: T.BOS, away: T.NYK, score: [113, 127] },
  // the next night: one game final, one still to finish -> provisional, never used by the feed
  { id: "0022609003", date: partial, home: T.LAL, away: T.BOS, score: [100, 90] },
  { id: "0022609004", date: partial, home: T.NYK, away: T.GSW, status: "in_progress" },
];
const lines: FixtureLine[] = [
  { game: "0022609001", player: "MONSTER", team: T.LAL, pts: 50, ast: 8 },
  { game: "0022609002", player: "H1", team: T.NYK, pts: 28, ast: 13 },
  { game: "0022609002", player: "QUIET", team: T.BOS, pts: 12, ast: 3 },
  { game: "0022609003", player: "LATER", team: T.LAL, pts: 60, ast: 10 },
];
const season = buildSeason([...history, ...games], [...historyLines, ...lines], { players: { MONSTER: "Testy McTestface" } });

describe("featured feed: which night", () => {
  it("skips a night that still has games to finish", () => {
    expect(featuredPerformances(season, partial).length).toBeGreaterThan(0); // DNA Daily shows it, marked provisional
    expect(latestCompletedNight(season, partial)).toBe(done);
  });
  it("never looks past today", () => {
    expect(latestCompletedNight(season, "2027-02-04")).not.toBe(done);
  });
  it("returns null before any completed night", () => {
    expect(latestCompletedNight(buildSeason(games.slice(2), lines.slice(3)), partial)).toBeNull();
  });
});

describe("featured feed: payload", () => {
  const story = featuredPerformances(season, done)[0];
  const okMatch = {
    status: "ok",
    matches: [{ id: "x", season: 2007, seasonLabel: "2006–07", team: "DAL", name: "Historic Player", resemblance: 87 }],
  } as unknown as MatchView;
  const base = { name: "Testy McTestface", portrait: null, site: "https://courtdna.example" };

  it("is DNA Daily's lead pick, with the real box line and result", () => {
    const f = buildFeaturedFeed(season, done, story, { ...base, match: okMatch });
    expect(f.version).toBe(FEATURED_FEED_VERSION);
    expect(f.player).toMatchObject({ name: "Testy McTestface", surname: "McTestface", nbaId: "MONSTER", team: "LAL" });
    expect(f.line.pts).toBe(50);
    expect(f.line.ast).toBe(8);
    expect(f.game).toMatchObject({ id: "0022609001", opponent: "GSW", home: true, teamScore: 119, oppScore: 120, result: "loss" });
    expect(f.reasonTag).toBeTruthy();
    expect(f.links.game).toBe("https://courtdna.example/game/0022609001?player=MONSTER");
    expect(f.links.daily).toBe(`https://courtdna.example/daily/${done}`);
  });

  it("carries the historical match only as DNA Daily shows it", () => {
    expect(buildFeaturedFeed(season, done, story, { ...base, match: okMatch }).playedLike).toEqual({ id: "x", name: "Historic Player", seasonLabel: "2006–07", team: "DAL", colors: ["#00538C", "#B8C4CA"], portrait: null, portraitMask: null, portraitFace: null, portraitAspect: null, percentile: 87, strength: "Close match", close: true, rarity: null });
    const seen: string[] = [];
    const withPhoto = buildFeaturedFeed(season, done, story, { ...base, match: okMatch, matchPortrait: (id, team) => { seen.push(`${id}|${team}`); return { portrait: "https://cdn.nba.com/x.png", portraitMask: null, portraitFace: null, portraitAspect: null }; } });
    expect(seen).toEqual(["x|DAL"]);
    expect(withPhoto.playedLike?.portrait).toBe("https://cdn.nba.com/x.png");
    expect(withPhoto.playedLikeNote).toBeNull();
    const nearest = { ...okMatch, status: "nearest" } as unknown as MatchView;
    expect(buildFeaturedFeed(season, done, story, { ...base, match: nearest }).playedLike).toMatchObject({ close: false, strength: "Not a close match", rarity: expect.stringMatching(/^under1in(20|100)$/) });
    const none = { status: "ineligible", reason: "too few minutes" } as unknown as MatchView;
    expect(buildFeaturedFeed(season, done, story, { ...base, match: none }).playedLike).toBeNull();
    // DNA Daily's own wording for why there is no match
    expect(buildFeaturedFeed(season, done, story, { ...base, match: none }).playedLikeNote).toBe("Too small a sample (needs 20 min, 8 shots)");
    expect(buildFeaturedFeed(season, done, story, { ...base, match: { status: "ineligible", reason: NO_CONVINCING_MATCH } as unknown as MatchView }).playedLikeNote).toBe("No past season close enough");
    expect(buildFeaturedFeed(season, done, story, { ...base, match: null }).playedLike).toBeNull();
    expect(buildFeaturedFeed(season, done, story, { ...base, match: null }).playedLikeNote).toBe("Not available yet");
  });

  it("route: read-only, cached like the other live routes, keeps the last good feed on failure", () => {
    const src = fs.readFileSync("app/api/daily/featured/route.ts", "utf8");
    expect(src).toMatch(/export const revalidate = 3600;/);
    expect(src).not.toMatch(/export async function (POST|PUT|DELETE|PATCH)/);
    expect(src).toMatch(/throw new Error\(`featured feed: \$\{live\.reason\}`\)/); // runtime failure keeps the last good feed
    expect(src).toMatch(/status: live\.reason === "disabled" \? 404 : 503, headers: noStore/);
    expect(src).toMatch(/const ranked = rankCandidates\(/);
    expect(src).toMatch(/pickPortrait\(studioOnly/);
    expect(src).toMatch(/matchPortrait: \(id, t\) => portraitFor\(id, t\)/);
  });
});

describe("featured feed: season-appropriate portraits", () => {
  const site = "https://courtdna.example";
  const cle = (c: { team?: string; teams?: string[] }) => c.team === "CLE" || !!c.teams?.includes("CLE");
  const headshot = { src: "https://cdn.nba.com/latest/2544.png", source: "nba", cutout: true, team: "PHI" };
  const clePhoto = { src: "https://upload.wikimedia.org/LeBron.jpg", source: "wikimedia", cutout: false, team: "CLE", teams: ["CLE"], mask: "/photos/masks/wm/LeBron.png", face: [0.5, 0.2, 0.2, 0.17] as [number, number, number, number], aspect: 0.73 };
  it("prefers the season's team: a masked photo of it beats a current headshot of another team", () => {
    expect(pickPortrait([headshot, clePhoto], cle, site)).toEqual({ portrait: clePhoto.src, portraitMask: "https://courtdna.example/photos/masks/wm/LeBron.png", portraitFace: clePhoto.face, portraitAspect: 0.73 });
  });
  it("a studio cut-out of the season's team beats everything", () => {
    const cleCut = { ...headshot, team: "CLE" };
    expect(pickPortrait([clePhoto, cleCut], cle, site).portrait).toBe(cleCut.src);
  });
  it("no photo of that team: the current studio headshot; nothing usable: no portrait", () => {
    expect(pickPortrait([headshot, { ...clePhoto, team: "MIA", teams: ["MIA"] }], cle, site)).toEqual({ portrait: headshot.src, portraitMask: null, portraitFace: null, portraitAspect: null });
    expect(pickPortrait([{ ...clePhoto, mask: undefined }], cle, site).portrait).toBeNull();
    expect(pickPortrait([{ ...clePhoto, lowRes: true }], cle, site).portrait).toBeNull();
  });
});

// Dec 30: rare-skill cards keep the portfolio feed's contract (kind exceptional | rare | fallback).
describe("featured feed: rare-skill card", () => {
  it("is sent as a rare card with its own reason tag", () => {
    const night = buildSeason([...history, games[0]], [...historyLines, { game: "0022609001", player: "DIMES", team: T.GSW, pts: 12, ast: 18 }], { players: { DIMES: "Pass First" } });
    const story = featuredPerformances(night, done)[0];
    expect(story.kind).toBe("skill");
    const f = buildFeaturedFeed(night, done, story, { name: "Pass First", portrait: null, site: "https://courtdna.example", match: null });
    expect(f.kind).toBe("rare");
    expect(f.reasonTag).toBe("Rare playmaking night");
  });
});
