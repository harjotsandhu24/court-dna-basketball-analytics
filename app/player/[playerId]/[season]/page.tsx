"use client";

import { displayArchetype } from "@/lib/archetypeRules";
import TeamLogo from "@/components/TeamLogo";
import { use } from "react";
import Link from "@/components/AppLink";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import PlayerPhoto from "@/components/PlayerPhoto";
import ShotDna from "@/components/ShotDna";
import LimitationsNote from "@/components/LimitationsNote";
import PlayingStyleBars from "@/components/PlayingStyleBars";
import { archetypeLead, eligibleSeason } from "@/lib/archetypeFan";
import ClosestMatches from "@/components/ClosestMatches";
import SeasonHonors from "@/components/SeasonHonors";
import StatusPanel from "@/components/StatusPanel";
import { loadCareer, loadCareerExplain, loadSeasonAverages, findPlayerSeason, loadPlayersIndex } from "@/lib/dataLoader";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";
import { traitTagLabel } from "@/lib/courtPrint";
import { parsePlayerRoute } from "@/lib/routes";
import { useLoad } from "@/lib/useLoad";
import type { CareerExplain, PlayerSeasonRecord, PlayersIndex, SeasonAverages } from "@/lib/types";
import { fmt1, fmtInt, heightLabel } from "@/lib/format";
import FitName from "@/components/FitName";
import PlayerViews from "@/components/nav/PlayerViews";
import SearchContext from "@/components/nav/SearchContext";

const DISCOVER = <Link href="/" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Back to DNA Daily</Link>;

export default function PlayerDnaPage({
  params,
}: {
  params: Promise<{ playerId: string; season: string }>;
}) {
  const { playerId: rawId, season: rawSeason } = use(params);
  // Both parts of the address are checked completely before anything is requested ("2005abc" is not 2005).
  const route = parsePlayerRoute(rawId, rawSeason);
  const playerId = route.kind === "ok" ? route.playerId : null;
  const season = route.kind === "ok" ? route.season : null;
  const router = useRouter();

  const [recState, retryRecord] = useLoad<PlayerSeasonRecord | null>(
    playerId && season ? `player/${playerId}/${season}` : null,
    () => findPlayerSeason(playerId!, season!),
  );
  const record = recState.status === "ready" ? recState.data : null;
  // The list of seasons is optional: if it fails, only the season menu is affected.
  const [careerState, retryCareer] = useLoad<PlayerSeasonRecord[]>(
    record ? `career/${record.player_id}` : null,
    () => loadCareer(record!.player_id),
  );
  // The measured inputs behind the ratings and the season's eligible-player averages (optional: without them the
  // Playing Style bars show alone and the archetype line restates its rule).
  const [explainState] = useLoad<CareerExplain>(record ? `explain/${record.player_id}` : null, () => loadCareerExplain(record!.player_id));
  const [averagesState] = useLoad<SeasonAverages>(record ? "season-averages" : null, loadSeasonAverages);
  // An unusable season on a real player offers that player's latest season.
  const [indexState] = useLoad<PlayersIndex>(
    route.kind === "invalid-season" || (recState.status === "ready" && recState.data === null) ? "index" : null,
    loadPlayersIndex,
  );

  if (route.kind === "invalid-player") {
    return <StatusPanel tone="invalid" testId="profile-invalid" title="That link isn't valid" message="The player in this address isn't recognised. Search for a player instead." actions={DISCOVER} />;
  }
  if (route.kind === "invalid-season" || (recState.status === "ready" && recState.data === null) || recState.status === "notfound") {
    const entry = indexState.status === "ready" ? indexState.data[route.kind === "ok" ? route.playerId : (route as { playerId: string }).playerId] : undefined;
    const latest = entry ? entry.seasons[entry.seasons.length - 1] : null;
    const pid = (route as { playerId: string }).playerId;
    const invalidSeason = route.kind === "invalid-season";
    return (
      <StatusPanel
        tone={invalidSeason ? "invalid" : "notfound"}
        testId={invalidSeason ? "profile-invalid-season" : "profile-unavailable"}
        title={invalidSeason ? "That season isn't valid" : "Player profile not found"}
        message={
          invalidSeason
            ? `Use a season from ${seasonLabel(SEASON_MIN)} to ${seasonLabel(SEASON_MAX)}.`
            : "This player doesn't have a profile for that season. Players need at least 250 minutes to be shown."
        }
        actions={
          <>
            {latest != null && entry && (
              <Link href={`/player/${pid}/${latest}`} className="btn btn-primary min-h-11 px-4 py-2 text-sm">
                Open {entry.name} · {seasonLabel(latest)}
              </Link>
            )}
            {DISCOVER}
          </>
        }
      />
    );
  }
  if (recState.status === "error") {
    return <StatusPanel tone="error" testId="profile-error" title="Couldn't load this profile" message="Check your connection and try again." onRetry={retryRecord} actions={DISCOVER} />;
  }
  if (!record) {
    return <div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8"><LoadingSkeleton /></div>;
  }
  const stSeason = explainState.status === "ready" ? explainState.data[String(record.season)] ?? null : null;
  const avgSeason = averagesState.status === "ready" ? averagesState.data[String(record.season)] ?? null : null;
  const measuresSettled = ![explainState.status, averagesState.status].some((x) => x === "loading" || x === "idle");

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8">
      {/* HERO */}
      {/* Phase 2: the portrait, name, season and team sit together with the Playing Style bars beside them (desktop) or
          right after them (phones), instead of a radar alone with the portrait far below it. */}
      <div className="grid grid-cols-1 gap-8 border-b border-line pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-y-6 xl:gap-x-12">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1" data-profile-header>
          <div className="flex items-end gap-4">
            <div className="w-24 shrink-0 sm:w-36 lg:w-40" data-profile-photo><PlayerPhoto playerId={record.player_id} name={record.player} posGroup={record.pos_group} team={record.team} season={record.season} rounded="lg" size={160} showAttribution priority fluid /></div>
            <div className="min-w-0 pb-1">
          <p className="mb-1 text-eyebrow text-court-orange-bright">Player DNA</p>
          <div className="flex flex-wrap items-center gap-2">
            {/* Team badge(s) beside the team line: the logo isn't drawn behind the photo on phones. */}
            <p className="text-eyebrow flex flex-wrap items-center gap-x-1.5" data-profile-team>
              {(record.team_stints.length > 1 ? record.team_stints : [record.team]).map((t, i) => (
                <span key={t + i} className="inline-flex items-center gap-1">{i > 0 && <span aria-hidden="true">·</span>}<TeamLogo abbrev={t} season={record.season} size={16} />{t}</span>
              ))}
              <span>· {record.pos}</span>
            </p>
            {record.small_sample && (
              <span className="rounded-full border border-court-orange/50 bg-court-orange/10 px-2 py-0.5 text-[11px] font-medium text-court-orange-bright">
                Small sample ({fmtInt(record.mp)} min)
              </span>
            )}
          </div>
            </div>
          </div>
          <h1 className="name-fit-box mt-3 font-display text-5xl leading-none text-ink sm:text-6xl"><FitName name={record.player} /></h1>
          <p className="mt-2 text-lg text-stone">{record.season_label} season · Age {fmtInt(record.age)}</p>
          {/* The same player's other views, keeping this season (replaces "Compare this season" / "View career over time"). */}
          <div className="mt-3" data-profile-views>
            <PlayerViews
              playerId={record.player_id}
              name={record.player}
              season={record.season}
              latestSeason={careerState.status === "ready" && careerState.data.length ? Math.max(...careerState.data.map((r) => r.season)) : record.season}
              current="dna"
              live={process.env.NEXT_PUBLIC_LIVE_ENABLED === "1"}
            />
          </div>
          <SearchContext current={{ id: record.player_id, season: record.season }} />

          {/* Phase 2 refinement: every number on this page is one season's. The averages say which season, and the link to
              the season in progress sits apart from them (it used to sit right above them, so they read as 2026-27's). */}
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone" data-profile-stats-season>{record.season_label} per game</p>
          {/* Phones: five even columns; under 360px a balanced 3 + 2 (owner, Dec 16 audit, finding 12). */}
          <div className="mt-1.5 grid grid-cols-5 gap-x-2 gap-y-3 max-sm:[&_.font-display]:text-xl [@media(max-width:22.4em)]:grid-cols-6 [@media(max-width:22.4em)]:[&>*:nth-child(-n+3)]:col-span-2 [@media(max-width:22.4em)]:[&>*:nth-child(n+4)]:col-span-3 sm:flex sm:flex-wrap sm:gap-x-8 sm:gap-y-2" data-profile-stats>
            <Stat label="PPG" value={fmt1(record.basic.pts)} />
            <Stat label="RPG" value={fmt1(record.basic.trb)} />
            <Stat label="APG" value={fmt1(record.basic.ast)} />
            <Stat label="FG%" value={record.basic.fg_percent != null ? `${(record.basic.fg_percent * 100).toFixed(1)}%` : "—"} />
            <Stat label="3P%" value={record.basic.x3p_percent != null ? `${(record.basic.x3p_percent * 100).toFixed(1)}%` : "—"} />
          </div>
          {record.season === SEASON_MAX && process.env.NEXT_PUBLIC_LIVE_ENABLED === "1" && (
            <p className="mt-4 rounded-xl border border-white/10 bg-arena-panel/60 px-3 py-2 text-sm text-stone-light" data-profile-current-season>
              {seasonLabel(SEASON_MAX + 1)} is in progress and isn&rsquo;t on this page.{" "}
              <a href={`/players/from/${record.player_id}`} className="link-accent inline-flex min-h-11 items-center whitespace-nowrap sm:min-h-0">His {seasonLabel(SEASON_MAX + 1)} season so far <span aria-hidden="true" className="ml-1">→</span></a>
            </p>
          )}

        </div>

        <motion.section aria-labelledby="style-h" className="min-w-0 rounded-3xl bg-arena-panel/60 px-4 py-5 max-lg:order-2 sm:px-6 lg:col-start-2 lg:row-span-2 lg:row-start-1" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} data-profile-style>
          <h2 id="style-h" className="masthead font-display text-2xl leading-none text-ink">Playing style <span className="text-stone-light">· {record.season_label}</span></h2>
          <div className="mt-2"><PlayingStyleBars traits={record.traits} seasonLabel={record.season_label} smallSample={record.small_sample} inlineMeans={false} testId="profile-style" stats={stSeason} averages={avgSeason} eligible={eligibleSeason(record)} numbers /></div>
        </motion.section>

        {/* Phones: the bars come straight after the compact header; the honors, tags and controls follow them. */}
        {/* Below 1024px honors, archetype and the season picker come before the Playing Style chart, as in the desktop left
            column (owner, Dec 16 audit, finding 7). */}
        <div className="min-w-0 max-lg:order-1 lg:col-start-1 lg:row-start-2" data-profile-more>
          <SeasonHonors key={`${record.player_id}-${record.season}`} playerId={record.player_id} season={record.season} />

          <p className="mt-4 inline-block rounded-full border border-line-strong px-3 py-1 text-sm font-medium text-ink-light">
            {displayArchetype(record)}
          </p>
          <span className="ml-2 text-sm text-stone-light">{record.trait_tags.map(traitTagLabel).join(" · ")}</span>
          {/* Phase 2 review: the archetype says why, from the rule that produced it (lib/archetypeRules.ts). */}
          {/* The sentence waits for the measurements (it names only inputs that stand out), in reserved space. */}
          <p className="mt-2 min-h-10 max-w-xl text-sm text-ink-light" data-profile-archetype-why>
            {measuresSettled ? archetypeLead(record, stSeason, avgSeason) : <span className="sr-only">Loading</span>}{" "}
            <Link href={`/career/${record.player_id}?season=${record.season}`} className="link-accent whitespace-nowrap">Why he fits →</Link>
          </p>

          <div className="mt-5 min-h-11" data-testid="season-picker">
            {careerState.status === "ready" && careerState.data.length > 1 && (
              <label className="flex flex-wrap items-center gap-2 text-sm text-stone-light">
                Season
                <select
                  value={record.season}
                  onChange={(e) => router.push(`/player/${record.player_id}/${e.target.value}`)}
                  className="min-h-11 rounded-md border border-line-strong bg-arena-panel px-3 py-2 text-base text-ink-light outline-none focus:border-court-orange sm:text-sm"
                >
                  {[...careerState.data].reverse().map((r) => (
                    <option key={r.season} value={r.season}>
                      {seasonLabel(r.season)}{r.small_sample ? " · small sample" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(careerState.status === "error" || careerState.status === "notfound") && (
              <StatusPanel inline tone="error" testId="seasons-error" title="Couldn't load the other seasons." onRetry={retryCareer} />
            )}
          </div>
        </div>

      </div>

      {/* SHOT DNA */}
      <div className="grid grid-cols-1 gap-10 border-b border-line py-10 lg:grid-cols-2">
        <div>
          <ShotDna data={record.shot_dna} season={record.season} playerId={record.player_id} />
          <Link href={`/shots?player=${record.player_id}&season=${record.season}`} className="link-accent mt-3 inline-flex min-h-11 items-center text-sm" data-shots-link>Open his full shot profile <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
        </div>
        <div className="lg:pt-2">
          <LimitationsNote />
        </div>
      </div>

      {/* CLOSEST MATCHES */}
      <div className="border-b border-line py-10">
        <h2 className="font-display text-2xl text-ink mb-1">Players with a similar style</h2>
        <p className="mb-5 text-sm text-stone-light">
          The seasons whose numbers look most like his. Each is scored by Style Match: a similarity score out of 100
          (100 = identical numbers), not a percentage, a probability or the percentiles above. See{" "}
          <Link href="/methodology" className="text-court-orange-bright hover:underline">how it works</Link>.
        </p>
        <ClosestMatches
          query={{
            player_id: record.player_id,
            player: record.player,
            season: record.season,
            season_label: record.season_label,
            pos_group: record.pos_group,
            archetype: record.archetype,
            vector: record.vector,
          }}
          queryName={record.player}
        />
      </div>

      {/* CAREER CONTEXT (secondary) */}
      <div className="py-10">
        <h2 className="font-display text-2xl text-ink mb-4">Player Info</h2>
        <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Stat label="Height" value={heightLabel(record.career.ht_in_in)} />
          <Stat label="Weight" value={record.career.wt ? `${fmtInt(record.career.wt)} lb` : "—"} />
          <Stat label="Career span" value={record.career.from_year && record.career.to_year ? `${record.career.from_year}–${record.career.to_year}` : "—"} />
          <Stat label="Hall of Fame" value={record.career.hof ? "Yes" : "—"} />
        </div>
        {record.team_stints.length > 1 && (
          <p className="mt-4 text-sm text-stone">
            Played for multiple teams this season ({record.team_stints.join(", ")}, order not meaningful). The
            numbers above combine all of this player&apos;s teams ({record.team}) for the season, not any single
            team&apos;s stats.
          </p>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-eyebrow">{label}</p>
      <p className="tabular font-display text-2xl text-ink-light">{value}</p>
    </div>
  );
}

/** Same footprint as the loaded profile (hero, traits, similar players), so the page doesn't jump when data arrives. */
function LoadingSkeleton() {
  return (
    <div role="status" aria-label="Loading profile" data-testid="profile-loading">
      <div className="grid grid-cols-1 gap-8 border-b border-line pb-10 lg:grid-cols-[auto_1fr_auto] lg:items-center">
        <div className="h-[140px] w-[140px] animate-pulse rounded-full bg-arena-panel" />
        <div className="space-y-3">
          <div className="h-3 w-24 animate-pulse rounded bg-arena-panel" />
          <div className="h-14 w-full max-w-md animate-pulse rounded bg-arena-panel" />
          <div className="h-5 w-48 animate-pulse rounded bg-arena-panel" />
          <div className="h-12 w-full max-w-sm animate-pulse rounded bg-arena-panel" />
          <div className="h-24 w-full max-w-xl animate-pulse rounded bg-arena-panel" />
        </div>
        <div className="h-[260px] w-[260px] max-w-full animate-pulse rounded-full bg-arena-panel" />
      </div>
      <div className="grid grid-cols-1 gap-10 py-10 lg:grid-cols-2">
        <div className="h-[360px] animate-pulse rounded-xl bg-arena-panel" />
        <div className="h-[360px] animate-pulse rounded-xl bg-arena-panel" />
      </div>
      <span className="sr-only">Loading profile…</span>
    </div>
  );
}
