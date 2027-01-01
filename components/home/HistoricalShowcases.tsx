import FeaturedMatchup from "@/components/FeaturedMatchup";
import { SEASON_COUNT, SEASON_RANGE } from "@/lib/config";
import MapShowcase from "./MapShowcase";
import CareerShowcase from "./CareerShowcase";
import LineupShowcase from "./LineupShowcase";
import ShotShowcase from "./ShotShowcase";
import WhenNear from "./WhenNear";

/**
 * The homepage's five historical showcases, shared by both homepage modes (DNA Daily first when live data is on, the
 * historical introduction first when it is off). Each uses different players; see lib/showcase.ts.
 */
export default function HistoricalShowcases({ heading = true }: { heading?: boolean }) {
  return (
    <div id="explore" className="mt-12 scroll-mt-20">
      {heading && (
        <div className="mb-5 border-t border-white/5 pt-8">
          <p className="masthead font-display text-3xl leading-none text-ink sm:text-4xl">{SEASON_COUNT} seasons of player DNA<span aria-hidden="true" className="ml-2 text-court-orange">/</span></p>
          <p className="mt-1 text-sm text-stone">Every completed NBA season, {SEASON_RANGE}, five ways in.</p>
        </div>
      )}
      <div className="flex flex-col gap-8">
        {/* Each loads its data only as the reader approaches (WhenNear); reserved heights match the rendered ones. */}
        <WhenNear minHeight="min-h-[1538px] lg:min-h-[764px]"><FeaturedMatchup /></WhenNear>
        <WhenNear minHeight="min-h-[1203px] lg:min-h-[1170px]"><ShotShowcase /></WhenNear>
        <WhenNear minHeight="min-h-[1143px] lg:min-h-[677px]">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <MapShowcase />
            <CareerShowcase />
          </div>
        </WhenNear>
        <WhenNear minHeight="min-h-[754px] lg:min-h-[599px]"><LineupShowcase /></WhenNear>
      </div>
    </div>
  );
}
