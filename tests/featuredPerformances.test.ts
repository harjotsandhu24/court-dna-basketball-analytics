import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { FEATURED_RULE, featuredIntro, featuredPerformances, featuredTakeaway, featuredWhy, gameScore, standoutPerformancesOn } from "@/lib/live/derive";
import { buildSeason, series, T, type FixtureGame, type FixtureLine } from "./helpers/liveFixture";

/**
 * Featured performances (owner-approved Dec 14, 2026: rules A and B, up to 3 cards, single fallback). Synthetic
 * seasons only; no real player is named. With the fixture's defaults (8-16 FG, 4-5 FT, 1+4 rebounds, 1 steal,
 * 2 turnovers, 2 fouls) a line's Game Score is pts + 0.7 ast - 8.3.
 */
const history = series(101, "2026-10-21");
const historyLines: FixtureLine[] = history.flatMap((g, i) =>
  Array.from({ length: 10 }, (_, k) => {
    const tail = i * 10 + k; // a known upper tail: 8 games of 40 points (GS 33.1), 40 games of 33 points (GS 26.1)
    const pts = tail % 125 === 7 ? 40 : tail % 25 === 3 ? 33 : 10 + ((i * 7 + k * 5) % 15);
    return { game: g.id, player: `H${k}`, team: k < 5 ? g.home : g.away, pts, ast: pts >= 33 ? 2 : 1 + ((i * 3 + k) % 8) };
  }),
);
const pool = historyLines.length; // 1,010
const night = "2027-02-05";
const nightGames: FixtureGame[] = [
  { id: "0022609001", date: night, home: T.LAL, away: T.GSW, score: [119, 120] },
  { id: "0022609002", date: night, home: T.BOS, away: T.NYK, score: [113, 127] },
];
const L = (game: string, player: string, team: string, pts: number, ast: number, more: Partial<FixtureLine> = {}): FixtureLine => ({ game, player, team, pts, ast, ...more });
const nightLines: FixtureLine[] = [
  L("0022609001", "MONSTER", T.LAL, 50, 8), // GS 47.3: rule A
  L("0022609002", "H1", T.NYK, 28, 13), // a regular (has earlier games); GS 28.8, top 2.5% but not 0.5%; 28 pts + 13 ast never reached before: rule B
  L("0022609002", "COMMON", T.BOS, 34, 2), // GS 27.1: strong, but 34-point games aren't rare here: not featured
  L("0022609001", "H2", T.GSW, 31, 1), // far above his own average, GS 23.4: not featured
  L("0022609002", "QUIET", T.BOS, 12, 3),
];
const ids = (xs: { performance: { line: { playerId: string } } }[]) => xs.map((x) => x.performance.line.playerId);
const season = buildSeason([...history, ...nightGames], [...historyLines, ...nightLines]);

describe("featured performances: selection", () => {
  const f = featuredPerformances(season, night);
  it("features rule A and rule B lines, highest Game Score first", () => {
    expect(ids(f)).toEqual(["MONSTER", "H1"]);
    expect(f.map((x) => x.kind)).toEqual(["exceptional", "rare"]);
    expect(f[0].gameScore).toBeCloseTo(47.3, 6);
    expect(f[1].percentile).toBeGreaterThanOrEqual(FEATURED_RULE.strongPercentile);
    expect(f[1].percentile).toBeLessThan(FEATURED_RULE.exceptionalPercentile);
    expect(f[1].standout!.matching).toBe(1);
  });
  it("doesn't feature a strong but common line, or a breakout that is only far above his own average", () => {
    expect(ids(f)).not.toContain("COMMON");
    expect(ids(f)).not.toContain("H2");
    expect(featuredPerformances(season, night).length).toBe(2);
  });
  it("uses a chronological pool: games after the date don't change the result", () => {
    expect(f[0].pool).toBe(pool + nightLines.length);
    const later: FixtureGame = { id: "0022609100", date: "2027-02-06", home: T.BOS, away: T.NYK, score: [100, 99] };
    const withLater = buildSeason([...history, ...nightGames, later], [...historyLines, ...nightLines, ...Array.from({ length: 6 }, (_, k) => L(later.id, `F${k}`, T.BOS, 60, 15))]);
    const g = featuredPerformances(withLater, night);
    expect(ids(g)).toEqual(ids(f));
    expect(g.map((x) => x.percentile)).toEqual(f.map((x) => x.percentile));
  });
  it("leaves featured performances out of Standouts and fills the places from the same ranking (owner, Dec 15)", () => {
    const key = (p: { line: { gameId: string; playerId: string } }) => `${p.line.gameId}|${p.line.playerId}`;
    const all = standoutPerformancesOn(season, night, Infinity);
    expect(all.map((p) => p.line.playerId)).toContain("MONSTER"); // the ranking itself still sees every line
    const featured = f.map((x) => ({ gameId: x.performance.line.gameId, playerId: x.performance.line.playerId }));
    const shown = standoutPerformancesOn(season, night, 5, featured);
    const fk = new Set(featured.map((x) => `${x.gameId}|${x.playerId}`));
    expect(shown.some((p) => fk.has(key(p)))).toBe(false);
    // Same order and counts as the full ranking with the featured lines removed: nothing re-ranked, no threshold moved.
    const expected = all.filter((p) => !fk.has(key(p))).slice(0, 5);
    expect(shown.map(key)).toEqual(expected.map(key));
    expect(shown.map((p) => p.matching)).toEqual(expected.map((p) => p.matching));
  });
  it("explains each card from its own numbers", () => {
    expect(featuredWhy(f[0])).toMatch(/^Game Score 47\.3, higher than 99\.\d% of this season's 1,015 player games\.$/);
    expect(featuredWhy(f[1])).toMatch(/It was the only player game this season to reach 28 points and 13 assists\.$/);
  });
  it("keeps points above average as context only", () => {
    expect(f[0].delta).toBeNull(); // no earlier games: no average to compare with
    expect(f[1].delta).toBeGreaterThan(0); // a regular: shown as context, ranked by Game Score, not by this
  });
});

describe("featured performances: count, fallback and edge cases", () => {
  it("caps at 3 cards, highest Game Score first, ties to the rarer line", () => {
    const four = [L("0022609001", "Q1", T.LAL, 52, 4), L("0022609001", "Q2", T.GSW, 48, 4), L("0022609002", "Q3", T.NYK, 46, 4), L("0022609002", "Q4", T.BOS, 45, 4)];
    const s = buildSeason([...history, ...nightGames], [...historyLines, ...four]);
    const f = featuredPerformances(s, night);
    expect(ids(f)).toEqual(["Q1", "Q2", "Q3"]);
    const tie = buildSeason([...history, ...nightGames], [...historyLines, L("0022609001", "TA", T.LAL, 45, 4), L("0022609002", "TB", T.NYK, 42.2 as number, 8)]);
    // equal Game Score (45 + 2.8 = 42.2 + 5.6): the 8-assist line is rarer (no earlier game reached 42 and 8)
    expect(ids(featuredPerformances(tie, night))).toEqual(["TB", "TA"]);
  });
  it("shows one fallback card, the highest Game Score, on a night with no qualifier", () => {
    // (OK2's assists stay within what the season has seen: 9 assists would be a never-reached line, the rare-skill route)
    const s = buildSeason([...history, ...nightGames], [...historyLines, L("0022609001", "OK1", T.LAL, 24, 5), L("0022609002", "OK2", T.NYK, 20, 7)]);
    const f = featuredPerformances(s, night);
    expect(ids(f)).toEqual(["OK1"]);
    expect(f[0].kind).toBe("fallback");
    expect(featuredWhy(f[0])).toMatch(/the night's highest\. Nobody met the usual featuring requirements tonight\.$/);
  });
  it("shows one fallback card early in the season, before the pool is large enough", () => {
    const short = history.slice(0, 20);
    const s = buildSeason([...short, ...nightGames], [...historyLines.filter((l) => short.some((g) => g.id === l.game)), ...nightLines]);
    const f = featuredPerformances(s, night);
    expect(f[0].pool).toBeLessThan(FEATURED_RULE.minPool);
    expect(ids(f)).toEqual(["MONSTER"]);
    expect(f[0].kind).toBe("fallback");
    expect(featuredWhy(f[0])).toMatch(/Early in the season/);
  });
  it("counts only final games with box scores; an unfinished game's lines wait", () => {
    const live: FixtureGame = { id: "0022609003", date: night, home: T.BOS, away: T.LAL, status: "in_progress", statusText: "Q3 5:00" };
    const s = buildSeason([...history, ...nightGames, live], [...historyLines, ...nightLines, L(live.id, "LIVE", T.BOS, 60, 12)]);
    expect(ids(featuredPerformances(s, night))).not.toContain("LIVE");
  });
  it("includes Cup games", () => {
    const cup: FixtureGame[] = [{ id: "0062609001", date: night, home: T.LAL, away: T.GSW, score: [110, 105], type: "cup_final" }];
    const s = buildSeason([...history, ...cup], [...historyLines, L(cup[0].id, "CUP", T.LAL, 50, 8)]);
    expect(ids(featuredPerformances(s, night))).toEqual(["CUP"]);
  });
  it("gives no Game Score when a box-score number is missing (the line is left out, never guessed)", () => {
    const full = { pts: 10, fgm: 4, fga: 9, fta: 2, ftm: 2, oreb: 1, dreb: 3, stl: 1, ast: 2, blk: 0, pf: 2, tov: 1 };
    expect(gameScore(full as never)).toBeCloseTo(10 + 1.6 - 6.3 + 0.7 + 0.9 + 1 + 1.4 - 0.8 - 1, 10);
    expect(gameScore({ ...full, fga: null } as never)).toBeNull();
    expect(gameScore({ ...full, pf: null } as never)).toBeNull();
  });
  it("returns nothing when the date has no final games", () => {
    expect(featuredPerformances(season, "2027-03-01")).toEqual([]);
  });
});

describe("featured cards: honest status in the page source", () => {
  // DailyEdition is an async server component (not rendered in unit tests); these pin the Dec 14 consistency rules.
  const src = fs.readFileSync("components/live/DailyEdition.tsx", "utf8");
  it("shows the closest historical season, marked not a close match, like Game DNA and Standouts", () => {
    // Lead story: the full comparison with allowNearest; supporting stories: the strip, which keeps the weak heading.
    expect(src).toMatch(/<PlayedLike allowNearest view=\{match\}/);
    expect(src).toMatch(/<PlayedLikeStrip view=\{match\}/);
    const pl = fs.readFileSync("components/live/PlayedLike.tsx", "utf8");
    expect(pl.slice(pl.indexOf("function MatchReveal"))).toContain('{weak ? NOT_CLOSE_HEADING : "Played most like"}');
  });
  it("marks featured performances provisional while games are unfinished, with the Standouts wording", () => {
    expect(src).toContain("data-featured-incomplete");
    expect(src).toContain("data-featured-provisional");
    expect(src).toContain("{featuredIntro(stories, incomplete)}");
  });
});

describe("DNA Daily refinement (owner, Dec 14): source checks", () => {
  const src = fs.readFileSync("components/live/DailyEdition.tsx", "utf8");
  it("Game DNA is the featured card's primary action; season, career and the reason are secondary", () => {
    expect(src).toMatch(/btn btn-primary[^"]*" data-featured-primary>Game DNA/);
    expect(src).toContain("data-featured-secondary");
  });
  it("every story names the player in full in one byline (name and result), without repeating the stat line", () => {
    expect(src.match(/<Byline sp=\{sp\} name=\{spName\} \/>/g)?.length).toBe(2);
    expect(src).not.toMatch(/\{spName\} had \{plural/);
  });
  it("one action group: Game DNA primary, This season and Career quiet buttons, What made this special? a disclosure", () => {
    expect(src.match(/<StoryActions story=\{story\}/g)?.length).toBe(2);
    expect(src).toMatch(/className=\{`btn-quiet [^`]*`\} data-featured-season>This season/);
    expect(src).toMatch(/className="btn-quiet" data-featured-career>Career/);
    expect(src).toContain('<span className="flex-1">What made this special?</span>');
    expect(src).toContain("data-featured-method"); // the exact Game Score, rules and sample, one level down
    expect(src).toContain("{featuredWhy(story)}");
    expect(src).toContain("featuredInsights(story).map(");
  });
  it("the historical match is a reveal: full-width band, broadcast percentile, next closest as cards (owner, Dec 15)", () => {
    const pl = fs.readFileSync("components/live/PlayedLike.tsx", "utf8");
    expect(pl.match(/<MatchReveal pool=\{view\.pool\}/g)?.length).toBe(2); // lead story and supporting stories
    expect(pl).toContain('scale="lead"');
    expect(pl).toContain('scale="story"');
    expect(pl.match(/<AltMatches matches=\{view\.matches\.slice\(1\)\}/g)?.length).toBe(2);
    expect(pl).not.toContain("xl:grid-cols-[minmax(0,1fr)_17rem]"); // the old sidebar is gone
    // Strong and weak matches never look alike: orange graphic and pill vs grey with "Not a close match".
    expect(pl).toMatch(/weak \? "text-ink-light" : "text-court-orange-bright"/);
    expect(pl).toMatch(/weak \? "border-line-strong text-stone-light" : "border-court-orange bg-court-orange\/10 text-court-orange-bright"/);
    expect(pl).toContain("const word = weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[s];");
  });
  it("portraits blend instead of sitting in boxes; rarity figures stand out; trending changes carry PPG (owner, Dec 15)", () => {
    const pl = fs.readFileSync("components/live/PlayedLike.tsx", "utf8");
    // Medium historical portrait (owner, Dec 15): the 1040x760 head-and-shoulders shape, no zoom, last strip faded.
    expect(pl).toContain('<span className="photo-fade-edge relative block"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} season={x.season} size={MEDIUM_SOURCE} shape="wide" rounded="lg" decorative fluid bare preferCutout /></span>');
    expect(pl).not.toContain("scale-[1.18]");
    expect(pl).toContain("const MEDIUM_SOURCE = 160;"); // above the 130 px cut-off: the 1040x760 file
    // Small portraits in Standouts: square head-and-shoulders crop from the small file, no zoom (like Trending).
    expect(src).toContain('<span className="photo-fade-edge self-center" data-portrait="small"><PlayerPhoto playerId={photoIdFor(p.line.playerId, pn)} name={pn} team={abbrev(p.line.teamId)} size={64} rounded="lg" decorative fluid bare /></span>');
    expect(src).not.toContain("scale-[1.18]");
    expect(src).toContain('"Not enough data for a historical match."');
    expect(src).toContain("Historical matches need at least 20 minutes and 8 shots.");    // Next closest: fixed portrait, row height and percentile column, whatever the name or the strength word.
    expect(pl).toContain("min-[360px]:grid-cols-[5rem_minmax(0,1fr)_6.25rem]");
    expect(pl).toContain("sm:grid-cols-[5.5rem_minmax(0,1fr)_7rem]");
    expect(pl).not.toMatch(/truncate font-display text-base italic/); // full names, no truncation
    expect(fs.readFileSync("components/FeaturedMatchup.tsx", "utf8")).toContain("photo-resp wide fluid photo-blend-sides");
    // Dec 28: what the count means, in words; "Only" only under the existing 0.1% rare-line rule
    expect(src).toContain("this season recorded at least {what}.");
    expect(src).toContain("p.matching / p.pool <= FEATURED_RULE.rareShare");
    expect(src).not.toContain("like this all season");
    expect(src).not.toContain("matching player-games");
    expect(src.match(/<RarityText text=\{featuredTakeaway\(story\)\} \/>/g)?.length).toBe(2);
    expect(src).toMatch(/>PPG<\/span>/);
  });
  it("Shooting DNA is findable: homepage Shot Profiles preview (Dec 16: four switchable star comparisons) and a jump link on Shot Profiles", () => {
    const show = fs.readFileSync("components/home/ShotShowcase.tsx", "utf8");
    expect(show).toContain("loadPatternFile(p.a.id, p.a.season)");
    expect(show).toContain("SHOT_MATCH_PRESETS.map(");
    expect(show).toContain("#shooting-dna`");
    expect(fs.readFileSync("components/shooting/SeasonShootingDna.tsx", "utf8")).toContain('<section id="shooting-dna"');
    expect(fs.readFileSync("components/ShootingDna.tsx", "utf8")).toContain('id={embedded ? undefined : "shooting-dna"}');
    // Dec 28: Shot Chart | Shooting DNA switch on Shot Profiles; any Shooting DNA address opens that view
    expect(fs.readFileSync("app/shots/page.tsx", "utf8")).toContain("data-shot-views");
    expect(fs.readFileSync("app/shots/page.tsx", "utf8")).toContain("DNA_HASHES.includes(h)");
  });
  it("Shooting DNA visual: the summary's own figures, attempts bar from the same counts, field-goal points labelled", () => {
    const v = fs.readFileSync("components/ShootingDnaVisual.tsx", "utf8");
    expect(v).toContain("profile.groups[b.key].attempts / profile.n");
    expect(v).toContain("free throws aren&rsquo;t counted"); // field-goal points labelled (Dec 28: under the row)
    expect(v).toContain("share of shot attempts");
    expect(v).toContain('const NUM = "font-sans font-bold tabular-nums tracking-tight";'); // upright statistical figures
    expect(v).toContain('lead?.type === "accuracy"');
    expect(v).toContain("Each share is rounded on its own, so they add up to {mixTotal}%.");
    // Phones (owner, Dec 15, Phase C): player card, the concise match reveal, the court, then the full Shooting DNA.
    const page = fs.readFileSync("app/shots/page.tsx", "utf8");
    expect(page.indexOf('aria-label="Player-season"')).toBeLessThan(page.indexOf("<ShotPatternsReveal key"));
    expect(page.indexOf("<ShotPatternsReveal key")).toBeLessThan(page.indexOf("data-shots-court"));
    // Dec 28: the full Shooting DNA is its own view, opened by the switch above the court (not under it)
    expect(page.indexOf("data-shot-views")).toBeLessThan(page.indexOf("<SeasonShootingDnaPanel key"));
    expect(page.indexOf('view === "dna"')).toBeLessThan(page.indexOf('view === "chart"'));
    expect(fs.readFileSync("components/ShootingDna.tsx", "utf8")).toContain("<ShootingDnaVisual summary={s}");
    expect(fs.readFileSync("components/home/ShotShowcase.tsx", "utf8")).toContain(">See why they match <"); // Dec 28: two distinct actions
    expect(fs.readFileSync("components/home/ShotShowcase.tsx", "utf8")).toContain(">Compare any two players <");
  });
  it("supporting stories line up across the three-story spread (subgrid rows)", () => {
    expect(src).toContain("lg:grid-rows-[auto_1fr]");
    expect(src).toContain("lg:row-span-2 lg:grid lg:grid-rows-subgrid");
  });
  it("ranks ten Standouts, shows five, and reveals the rest on request", () => {
    expect(src).toContain("standoutPerformancesOn(s, storyDate, 10, featuredLines)");
    expect(src).toContain('id="standouts-detail" type="checkbox"'); // the full reason per line, one tap away
    expect(src).toMatch(/hidden text-xs leading-snug text-ink-light group-has-\[#standouts-detail:checked\]\/so:block[^"]*" data-standout-reason/);
    expect(src).toContain("const STANDOUTS_SHOWN = 5;");
    expect(src).toContain('id="standouts-more" type="checkbox"');
  });
  it("restored section order (owner, Dec 15): featured, Trending, Standouts, matchups, then the full previews", () => {
    const at = (x: string) => src.indexOf(x);
    expect(at('aria-labelledby="featured-h"')).toBeLessThan(at('aria-labelledby="trends-h"'));
    expect(at('aria-labelledby="trends-h"')).toBeLessThan(at('aria-labelledby="standouts-h"'));
    expect(at('aria-labelledby="standouts-h"')).toBeLessThan(at('aria-labelledby="matchups-h"'));
    expect(at('aria-labelledby="matchups-h"')).toBeLessThan(at("<HistoricalShowcases />"));
    expect(src).not.toContain("ExploreBand");
    expect(src).not.toContain("data-daily-columns");
  });
  it("featured performances are one spread: the lead story, then smaller supporting stories, no rank badges", () => {
    expect(src).toContain("<LeadStory s={s} story={stories[0]}");
    expect(src).toContain("stories.slice(1).map(");
    expect(src).toMatch(/stories\.length === 3 \? "lg:grid-cols-2 lg:grid-rows-\[auto_1fr\] lg:divide-x-\[6px\] lg:divide-y-0" : ""/); // Dec 28: a 6px band of page background separates stories
    expect(src).toContain("data-featured-supporting={stories.length - 1}");
    expect(src).toContain("data-story-chart-toggle");
  });
});

describe("featured cards: one-line takeaway", () => {
  it("counts the better performances, and says it in plain words", () => {
    const four = [L("0022609001", "Q1", T.LAL, 52, 4), L("0022609001", "Q2", T.GSW, 48, 4), L("0022609002", "Q3", T.NYK, 46, 4)];
    const x = featuredPerformances(buildSeason([...history, ...nightGames], [...historyLines, ...four]), night);
    expect(x.map((y) => y.higher)).toEqual([0, 1, 2]);
    expect(featuredTakeaway(x[1])).toBe("Only one of the season's 1,013 performances earned a higher overall rating.");
    expect(featuredTakeaway(x[2])).toBe("Only 2 of the season's 1,013 performances earned a higher overall rating.");
    for (const y of x) expect(featuredTakeaway(y)).not.toMatch(/Game Score|rated higher|all-around\.$/);
  });
  const f = featuredPerformances(season, night);
  it("states the rule's own number in one sentence", () => {
    // MONSTER's 47.3 is the highest Game Score in the pool: no technical term on the card, the count instead
    expect(f[0].higher).toBe(0);
    expect(featuredTakeaway(f[0])).toBe("The best performance of the season so far, out of 1,015.");
    // Rule B is a rare line AND a top-2.5% Game Score: the takeaway states both parts.
    expect(f[1].kind).toBe("rare");
    expect(featuredTakeaway(f[1])).toMatch(/^The season's only performance with 28 points and 13 assists\. Overall, better than (9[7-9](\.\d)?)% of the season's performances\.$/);
    expect(Number(featuredTakeaway(f[1]).match(/better than ([\d.]+)%/)![1])).toBeGreaterThanOrEqual(97);
  });
});

describe("featured intro matches the rules that chose the cards", () => {
  const f = featuredPerformances(season, night);
  it("names rare stat lines only when a card qualified by rule B", () => {
    const a = f.filter((x) => x.kind !== "rare");
    // Owner, Dec 30: Game Score picks are "top box-score performances", never "best all-around games".
    expect(featuredIntro(f, false)).toBe(`The night\u2019s ${f.length} most impressive games, top box-score performances or a rare stat line, strongest first.`);
    expect(featuredIntro(a.slice(0, 1), false)).toBe("The night\u2019s top box-score performance.");
    expect(featuredIntro([...a, ...a].slice(0, 2), true)).toBe("The night\u2019s 2 top box-score performances so far, strongest first.");
    expect(featuredIntro(f.filter((x) => x.kind === "rare").slice(0, 1), true)).toBe("The night\u2019s most impressive game so far: a top box-score performance with a rare stat line.");
    for (const x of [f, a]) expect(featuredIntro(x, false)).not.toMatch(/all-around/);
  });
});

describe("featuredTopShare (What made this special?)", () => {
  // Owner, Dec 28: one rank-based rounding, so "Top X%" agrees with "Only N earned a higher rating" (Maxey: 31 of
  // 10,526 higher -> rank 32 -> 0.30% -> "Top 0.3%"; the old complement of a floored percentile gave 0.4%).
  it("is his rank's share of the season, (higher + 1) / pool", async () => {
    const { featuredTopShare } = await import("@/lib/live/derive");
    expect(featuredTopShare({ higher: 31, pool: 10526 })).toBe("0.3%");
    expect(featuredTopShare({ higher: 11, pool: 5000 })).toBe("0.2%");
    expect(featuredTopShare({ higher: 24, pool: 5000 })).toBe("0.5%");
    expect(featuredTopShare({ higher: 0, pool: 5000 })).toBe("0.1%");
    expect(featuredTopShare({ higher: 119, pool: 5000 })).toBe("2.4%");
    expect(featuredTopShare({ higher: 700, pool: 5000 })).toBe("14%");
  });
});

describe("What made this special? follows the selection rule (owner, Dec 16)", () => {
  const base = { gameScore: 29.4, pool: 5000, baseline: { games: 24, values: { pts: 32.2 } }, delta: 6.8, standout: null, higher: 120, percentile: 97.6 };
  it("best of the night: the night's highest rating leads, never a season-wide share", async () => {
    const { featuredInsights, featuredReasonLine } = await import("@/lib/live/derive");
    const f = { ...base, kind: "fallback" } as unknown as import("@/lib/live/derive").FeaturedStory;
    const x = featuredInsights(f);
    expect(x[0]).toEqual({ figure: "Best of the night", label: "Highest overall game rating tonight.", kind: "pick" });
    expect(x.map((i) => i.figure).join(" ")).not.toMatch(/Top/);
    expect(x[1]).toEqual({ figure: "+6.8 PTS", label: "Above his scoring average entering the game.", kind: "context" });
    expect(featuredReasonLine(f)).toBe("Nobody met the usual featuring requirements tonight, so the night's best game is featured.");
  });
  it("exceptional: Top X% of the season", async () => {
    const { featuredInsights, featuredReasonLine } = await import("@/lib/live/derive");
    const f = { ...base, kind: "exceptional", percentile: 99.77, higher: 11 } as unknown as import("@/lib/live/derive").FeaturedStory;
    expect(featuredInsights(f)[0]).toEqual({ figure: "Top 0.2%", label: "One of the season's highest-rated performances.", kind: "rating" });
    expect(featuredReasonLine(f)).toBeNull();
  });
  it("rare line: Only N plus Top X%, and says both requirements were met", async () => {
    const { featuredInsights, featuredReasonLine } = await import("@/lib/live/derive");
    const f = { ...base, kind: "rare", standout: { matching: 6, pool: 5000, reached: [{ key: "pts", value: 23 }, { key: "ast", value: 14 }] } } as unknown as import("@/lib/live/derive").FeaturedStory;
    const x = featuredInsights(f);
    expect(x[0].figure).toBe("Only 6");
    expect(x[0].label).toBe("performances this season recorded at least 23 points and 14 assists.");
    expect(x[1]).toEqual({ figure: "Top 2.4%", label: "Overall game rating this season.", kind: "rating" });
    expect(featuredReasonLine(f)).toBe("Featured for both: a rare stat line and one of the season's top-rated games.");
  });
});

// Owner-approved Dec 30, 2026: rules A and B keep their slots; open slots go to rare rebounding, playmaking, defensive
// or efficient-scoring lines reached by at most 0.1% of the season's games so far.
describe("featured performances: rare-skill route", () => {
  it("fills an open slot with a never-reached assist line, after the rule A and B cards", () => {
    const s = buildSeason([...history, ...nightGames], [...historyLines, ...nightLines, L("0022609001", "DIMES", T.GSW, 14, 16)]);
    const g = featuredPerformances(s, night);
    expect(ids(g)).toEqual(["MONSTER", "H1", "DIMES"]);
    expect(g.map((x) => x.kind)).toEqual(["exceptional", "rare", "skill"]);
    expect(g[2].skill).toMatchObject({ key: "ast", value: 16, matching: 1 });
    expect(featuredTakeaway(g[2])).toBe("The season's only performance with at least 16 assists.");
    expect(featuredWhy(g[2])).toMatch(/^The season's only performance with at least 16 assists\. Lines reached by at most 0\.1%/);
    expect(featuredIntro(g, false)).toBe("The night\u2019s 3 standout games: top box-score performances and rare playmaking lines.");
  });
  it("never displaces a rule A or B card, and features nobody twice", () => {
    const three = [L("0022609001", "A1", T.LAL, 52, 8), L("0022609002", "A2", T.NYK, 51, 8)];
    const s = buildSeason([...history, ...nightGames], [...historyLines, ...nightLines, ...three, L("0022609001", "DIMES", T.GSW, 14, 16)]);
    const g = featuredPerformances(s, night);
    expect(g.map((x) => x.kind).every((k) => k !== "skill")).toBe(true);
    expect(new Set(ids(g)).size).toBe(g.length);
  });
  it("replaces the fallback when a rare skill line is the only qualifier", () => {
    const s = buildSeason([...history, ...nightGames], [...historyLines, L("0022609001", "OK1", T.LAL, 24, 5), L("0022609002", "OK2", T.NYK, 20, 9)]);
    const g = featuredPerformances(s, night);
    expect(ids(g)).toEqual(["OK2"]);
    expect(g[0].kind).toBe("skill");
    expect(featuredIntro(g, false)).toBe("The night\u2019s standout game: a rare playmaking line.");
  });
  it("is left out of Standouts like every featured line", () => {
    const s = buildSeason([...history, ...nightGames], [...historyLines, ...nightLines, L("0022609001", "DIMES", T.GSW, 14, 16)]);
    const g = featuredPerformances(s, night);
    const st = standoutPerformancesOn(s, night, 10, g.map((x) => ({ gameId: x.performance.line.gameId, playerId: x.performance.line.playerId })));
    expect(st.map((x) => x.line.playerId)).not.toContain("DIMES");
  });
});
