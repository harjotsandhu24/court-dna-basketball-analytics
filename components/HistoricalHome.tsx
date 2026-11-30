import SearchBar from "@/components/SearchBar";
import HistoricalShowcases from "@/components/home/HistoricalShowcases";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";

/**
 * The homepage when current-season data is turned off (the production default until its usage rights are settled).
 * Historical tools only: search first, then the same four showcases the live homepage shows under DNA Daily.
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
            {/* Two fixed lines from 640 px, so the swap from the fallback font to Anton never changes the line count (CLS). */}
            <span className="sm:block sm:whitespace-nowrap">Compare NBA players</span>{" "}
            <span className="sm:block sm:whitespace-nowrap">by how they play<span aria-hidden="true" className="ml-3 text-court-orange">/</span></span>
          </h1>
        </div>
        <div className="min-w-0 max-w-xl">
          <p className="mb-2 text-sm text-stone-light">Search any player-season to see his style, his closest matches and how his game changed.</p>
          <SearchBar size="lg" />
        </div>
      </header>

      <HistoricalShowcases heading={false} />
    </div>
  );
}
