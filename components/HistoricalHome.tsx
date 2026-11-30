import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import PlayerPhoto from "@/components/PlayerPhoto";
import { HistoricalDiscovery } from "@/components/live/parts";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";

/**
 * The homepage when current-season data is turned off (the production default until its usage rights are
 * settled). Historical tools only: search, a real example comparison and the four destinations. No live
 * data, no decorative visualization.
 */
export default function HistoricalHome() {
  const examples = [
    { href: "/compare?a=jamesle01_2009&b=wadedw01_2009", a: { id: "jamesle01", name: "LeBron James", season: "2008-09", team: "CLE" }, b: { id: "wadedw01", name: "Dwyane Wade", season: "2008-09", team: "MIA" } },
    { href: "/compare?a=curryst01_2016&b=duranke01_2014", a: { id: "curryst01", name: "Stephen Curry", season: "2015-16", team: "GSW" }, b: { id: "duranke01", name: "Kevin Durant", season: "2013-14", team: "OKC" } },
    { href: "/compare?a=duncati01_2003&b=garneke01_2004", a: { id: "duncati01", name: "Tim Duncan", season: "2002-03", team: "SAS" }, b: { id: "garneke01", name: "Kevin Garnett", season: "2003-04", team: "MIN" } },
  ];
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-10 sm:px-6 md:px-8 md:pt-14">
      <div className="grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-12">
      <div className="min-w-0 lg:col-span-7">
      <p className="text-sm font-medium text-court-orange-bright">
        {seasonLabel(SEASON_MIN)} to {seasonLabel(SEASON_MAX)} · one 12-feature model
      </p>
      <h1 className="masthead font-display mt-2 max-w-3xl text-[2.75rem] leading-[0.92] text-ink sm:text-7xl">Compare NBA players by how they play<span aria-hidden="true" className="ml-3 text-court-orange">/</span></h1>
      <p className="mt-4 max-w-prose text-stone">
        Search any player-season to see their strengths, the players whose style is closest, and how their game changed over a career.
      </p>
      <div className="mt-6 max-w-xl">
        <SearchBar size="lg" />
      </div>
      </div>
      <section aria-labelledby="examples-h" className="min-w-0 lg:col-span-5">
        <h2 id="examples-h" className="section-label"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Start with a matchup</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {examples.map((e) => (
            <li key={e.href}>
              <Link href={e.href} className="group grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-arena-panel/70 p-2.5 transition-colors hover:bg-arena-panel">
                <PlayerPhoto playerId={e.a.id} name={e.a.name} team={e.a.team} size={56} rounded="lg" decorative />
                <span className="min-w-0"><span className="block truncate font-semibold text-ink">{e.a.name}</span><span className="text-xs text-stone tabular">{e.a.season} · {e.a.team}</span></span>
                <span aria-hidden="true" className="font-display text-sm text-stone">VS</span>
                <span className="min-w-0 text-right"><span className="block truncate font-semibold text-ink">{e.b.name}</span><span className="text-xs text-stone tabular">{e.b.season} · {e.b.team}</span></span>
                <PlayerPhoto playerId={e.b.id} name={e.b.name} team={e.b.team} size={56} rounded="lg" decorative />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      </div>
      <HistoricalDiscovery />
    </div>
  );
}
