import SearchBar from "@/components/SearchBar";
import FeaturedMatchup from "@/components/FeaturedMatchup";
import { HistoricalDiscovery } from "@/components/live/parts";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";

/**
 * The homepage when current-season data is turned off (the production default until its usage rights are settled).
 * Historical tools only: search first, then one featured historical matchup -- two color portraits, the real Style
 * Match score and both players' trait bars, switchable between a few real comparisons -- then the four tools.
 */
export default function HistoricalHome() {
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-7 sm:px-6 md:px-8 md:pt-9">
      <header className="grid gap-5 pb-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] xl:items-end xl:gap-10">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">
            {seasonLabel(SEASON_MIN)} to {seasonLabel(SEASON_MAX)} · every qualified player-season
          </p>
          <h1 className="masthead font-display mt-2 text-[2.75rem] leading-[0.9] text-ink sm:text-7xl">
            Compare NBA players by how they play<span aria-hidden="true" className="ml-3 text-court-orange">/</span>
          </h1>
        </div>
        <div className="min-w-0 max-w-xl">
          <p className="mb-2 text-sm text-stone-light">Search any player-season to see his style, his closest matches and how his game changed.</p>
          <SearchBar size="lg" />
        </div>
      </header>

      <FeaturedMatchup />

      <HistoricalDiscovery />
    </div>
  );
}
