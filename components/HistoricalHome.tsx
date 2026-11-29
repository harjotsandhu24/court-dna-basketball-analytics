import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import { HistoricalDiscovery } from "@/components/live/parts";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";

/**
 * The homepage when current-season data is turned off (the production default until its usage rights are
 * settled). Historical tools only: search, a real example comparison and the four destinations. No live
 * data, no decorative visualization.
 */
export default function HistoricalHome() {
  const examples = [
    { href: "/compare?a=jamesle01_2009&b=wadedw01_2009", label: "LeBron James vs Dwyane Wade, 2008-09" },
    { href: "/compare?a=curryst01_2016&b=duranke01_2014", label: "Stephen Curry 2015-16 vs Kevin Durant 2013-14" },
    { href: "/career/jamesle01", label: "How LeBron James's game changed, 2003-04 to 2025-26" },
  ];
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-10 sm:px-6 md:px-8 md:pt-14">
      <div className="grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-12">
      <div className="min-w-0 lg:col-span-7">
      <p className="text-sm font-medium text-court-orange-bright">
        {seasonLabel(SEASON_MIN)} to {seasonLabel(SEASON_MAX)} · one 12-feature model
      </p>
      <h1 className="font-display mt-2 max-w-3xl text-4xl leading-[1.02] text-ink sm:text-6xl">Compare NBA players by how they play</h1>
      <p className="mt-4 max-w-prose text-stone">
        Search any player-season to see their strengths, the players whose style is closest, and how their game changed over a career.
      </p>
      <div className="mt-6 max-w-xl">
        <SearchBar size="lg" />
      </div>
      </div>
      <section aria-labelledby="examples-h" className="min-w-0 lg:col-span-5">
        <h2 id="examples-h" className="text-lg font-semibold text-ink">Start with a comparison</h2>
        <ul className="mt-3 max-w-2xl divide-y divide-line border-y border-line">
          {examples.map((e) => (
            <li key={e.href}>
              <Link href={e.href} className="group flex min-h-12 items-center justify-between gap-3 py-3 text-ink-light hover:text-ink">
                {e.label}
                <span aria-hidden="true" className="text-stone transition-transform duration-150 group-hover:translate-x-0.5">→</span>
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
