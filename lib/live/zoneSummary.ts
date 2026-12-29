import { ZONE_ORDER } from "@/lib/courtGeometry";
import type { ShotZoneKey } from "@/lib/shotZones";

/**
 * The phone summary under the shot court: the two or three zones he shot from most, each with FG% only when there
 * are enough attempts for it to mean something. Same zone counts as the full six-zone list (the shots payload), so
 * the two can never disagree.
 */
export const ZONE_PCT_MIN_ATTEMPTS = 5;
export const ZONE_SHORT: Record<ShotZoneKey, string> = {
  x0_3: "At the rim",
  x3_10: "Close range",
  x10_16: "Mid-range",
  x16_3p: "Long twos",
  x3p: "Threes under 30 ft",
  x3d: "Deep threes",
};

export interface ZoneLine {
  zone: ShotZoneKey;
  made: number;
  att: number;
  /** FG% (0–1), or null when the sample is too small to show one. */
  pct: number | null;
}

export function zoneHighlights(zones: Record<ShotZoneKey, [number, number]>, max = 3): ZoneLine[] {
  const all = ZONE_ORDER.map((zone) => {
    const [att, made] = zones[zone] ?? [0, 0];
    return { zone, made, att, pct: att >= ZONE_PCT_MIN_ATTEMPTS ? made / att : null };
  }).filter((z) => z.att > 0);
  const enough = all.filter((z) => z.pct != null);
  const pick = (enough.length ? enough : all).sort((a, b) => b.att - a.att).slice(0, enough.length ? max : 2);
  return pick.sort((a, b) => ZONE_ORDER.indexOf(a.zone) - ZONE_ORDER.indexOf(b.zone));
}
