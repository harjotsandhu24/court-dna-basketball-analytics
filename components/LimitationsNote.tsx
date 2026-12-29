import { SEASON_MIN, SEASON_RANGE, seasonLabel } from "@/lib/config";

export const LIMITATIONS_TEXT =
  "Built from box-score stats, so it misses screens, off-ball movement and most defense. A high Style Match means two players’ numbers look alike, not that they are equally good.";

/** Visible one-paragraph limitation + expandable detail on sources and coverage. */
export default function LimitationsNote({ className = "" }: { className?: string }) {
  return (
    <div className={`text-xs text-stone-light ${className}`}>
      <p>{LIMITATIONS_TEXT}</p>
      <details className="mt-2 rounded-md border border-line bg-arena-panel/40 p-3">
        <summary className="py-3.5 cursor-pointer text-ink-light focus-visible:outline-2 focus-visible:outline-court-orange-bright">
          What data is used, and what is missing?
        </summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed">
          <li>
            <strong className="text-ink-light">Source and coverage:</strong> Basketball-Reference season statistics
            (via a public Kaggle dataset), regular season only, completed seasons {SEASON_RANGE}. The same 12 stats are used
            for every season in that range.
          </li>
          <li>
            <strong className="text-ink-light">Shooting Profile:</strong> shows distance zones (0&ndash;3, 3&ndash;10, 10&ndash;16, 16 ft&ndash;3PT,
            3PT, and deep threes of 30+ ft where locations exist). Real shot locations (regular season) exist for every season from {seasonLabel(SEASON_MIN)} on; any season without them shows distance zones with estimated makes and attempts.
          </li>
          <li>
            <strong className="text-ink-light">Not measured:</strong> screening, spacing gravity, communication, off-ball movement, and most
            defense. Steals, blocks and rebounds capture only part of defensive activity.
          </li>
          <li>
            <strong className="text-ink-light">Not included:</strong> playoff shot locations, hustle statistics, play types and
            defensive tracking. These were not integrated in this version, so they do not affect any score and there is no
            &ldquo;detailed comparison&rdquo; mode.
          </li>
          <li>Statistical closeness is not causation and does not show that two players have equal ability or play alike.</li>
        </ul>
      </details>
    </div>
  );
}
