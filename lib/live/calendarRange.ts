import { unstable_cache } from "next/cache";
import { COMPETITIVE } from "./derive";
import { dateStr, gameType } from "./normalize";
import * as llimllib from "./sources/llimllib";
import { seasonSpan, type CalendarRange } from "./calendar";

/**
 * The calendar's supported range, read from the data source rather than hard-coded: the seasons every DNA Daily table
 * covers (source metadata), then the first and last competitive game dates on those seasons' schedules.
 * Cached until the source next publishes (current-season tag); the range only grows when the source adds a season or
 * extends a schedule.
 */
async function computeRange(): Promise<CalendarRange | null> {
  const meta = await llimllib.readMetadata();
  const span = seasonSpan(meta.datasets);
  if (!span) return null;
  const competitiveDates = async (season: number) =>
    (await llimllib.readTable("schedule", season, ["game_date", "game_type"]))
      .filter((r) => COMPETITIVE.includes(gameType(r.game_type)))
      .map((r) => dateStr(r.game_date))
      .filter((d): d is string => !!d)
      .sort();
  const [first, last] = await Promise.all([competitiveDates(span.firstSeason), competitiveDates(span.lastSeason)]);
  if (!first.length || !last.length) return null;
  return { earliest: first[0], latest: last[last.length - 1], ...span };
}

export const calendarRange = unstable_cache(computeRange, ["daily-calendar-range", "1"], { revalidate: false, tags: [llimllib.CURRENT_TAG] });
