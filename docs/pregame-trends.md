# Pregame player trends

Code: `lib/live/pregameTrends.ts`; UI: `components/live/PregameTrends.tsx` on scheduled games (`/game/[gameId]`).
Tests: `tests/pregameTrends.test.ts`.

## Data used
Only the player's **regular-season** games dated **before** the game date (no future data, nothing from the game itself).

## Windows and eligibility
* Recent: last 5 games. Earlier: all games before those, at least 10.
* Played within 7 days of the game date (so injured or inactive players are not listed).
* At least 15 minutes per game in **both** windows (so garbage-time swings don't qualify).

## Percentages
`pct = (recent - earlier) / earlier` for PTS, REB and AST per game. Shown only when the earlier average is at least
3 pts / 1 reb / 1 ast; below that the card shows both averages and "% n/a". Missing values stay missing (never 0).

## Ranking
`score = sum over stats of (recent - earlier) / sqrt(k * earlier + 1)`, k = 2.2 (pts), 1 (reb), 1 (ast): a
Poisson-like scale, so a jump from a small base doesn't outrank a large scoring change. Listed only when |score| >= 0.75;
top 2 positive ("Producing more lately"), top 2 negative ("Producing less lately"). A player is in at most one list.
Fewer are shown when fewer qualify.

## Card wording and emphasis
Headings: "Recently trending up" / "Recently trending down". Each card says which stats moved
(`trendSummary` in `lib/live/pregameTrends.ts`): a stat counts as up or down when its scaled change
(same formula as the score) is at least 0.3 in size; smaller moves are "steady" (→, neutral colour) and not mentioned.
Mixed cards name both directions ("Rebounding and assists are up, but scoring is down."). The biggest move in the listed
direction is in bold. Teal = up, muted red = down, grey = steady.

## Status handling
Scheduled and postponed games show the section; cancelled games don't. Live and final games show the box score instead.

## Limitations
Five games is a small sample; changes can come from minutes, opponents or role changes, not form. Injuries aren't in the
feed. This describes recent box scores; it is not a forecast.
