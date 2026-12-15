import { BASKET, COURT_H, COURT_W, DEEP_R, RADII, threeLineFor, threePointLinePath } from "@/lib/courtGeometry";
import { markerPath, type Shot } from "@/lib/shotLocations";
import { COURT_BG, LINE_COLOR, MADE_COLOR, MISSED_COLOR } from "@/lib/courtColors";

/**
 * A still half court with every recorded shot of one player-season: the same geometry, season-correct three-point
 * line, colors and markers as the interactive Shooting Profile (filled circle = made, x = missed). Two SVG paths
 * draw all the markers, so a 1,500-shot season stays light. Shots beyond the drawn half court are counted elsewhere,
 * never drawn here.
 */
export default function ShotCourtPreview({ shots, season, label }: { shots: Shot[] | null; season: number; label: string }) {
  const drawn = shots ? shots.filter((s) => s.drawn) : [];
  const made = drawn.filter((s) => s.made);
  const missed = drawn.filter((s) => !s.made);
  return (
    <svg viewBox={`0 0 ${COURT_W} ${COURT_H}`} className="block h-auto w-full rounded-2xl" style={{ background: COURT_BG }} role="img" aria-label={label} data-shot-preview>
      <g fill="none" stroke={LINE_COLOR} strokeWidth="1.25" strokeDasharray="3 5" opacity="0.5">
        {[RADII.rim, RADII.close, RADII.mid, DEEP_R].map((r) => <circle key={r} cx={BASKET.x} cy={BASKET.y} r={r} />)}
      </g>
      <g fill="none" stroke={LINE_COLOR} strokeWidth="1.75">
        <path d={threePointLinePath(threeLineFor(season))} />
        <rect x="170" y="0" width="160" height="190" />
        <path d="M190 190 A60 60 0 0 0 310 190" />
        <line x1="220" y1="40" x2="280" y2="40" />
        <circle cx={BASKET.x} cy={BASKET.y} r="7.5" />
      </g>
      {shots && (
        <g>
          <path d={markerPath(missed, "missed", 3)} fill="none" stroke={MISSED_COLOR} strokeWidth={1.3} strokeLinecap="round" opacity={0.7} data-kind="missed" />
          <path d={markerPath(made, "made", 3)} fill={MADE_COLOR} stroke={COURT_BG} strokeWidth={0.6} opacity={0.88} data-kind="made" />
        </g>
      )}
    </svg>
  );
}
