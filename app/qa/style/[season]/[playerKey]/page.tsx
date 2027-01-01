import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import StyleMatches from "@/components/live/StyleMatches";
import { historicalLink } from "@/lib/live/identity";
import { parsePlayerKey } from "@/lib/live/ids";
import { loadLive } from "@/lib/live/page";
import { currentSeason, liveEnabled } from "@/lib/live/snapshot";
import { loadStyle, styleReplayEnabled } from "@/lib/live/style";
import { playerStyleState } from "@/lib/style/season";
import { seasonText } from "@/lib/live/view";
import { SEASON_MIN } from "@/lib/config";

/**
 * QA replay (preview and development only; 404 in production): the current-season Style Match pipeline run on a
 * completed season, as if it were in progress, so the feature can be checked end to end against real data
 * while this season's cohort is still too small. Matches use only seasons before the replayed one.
 */
export const revalidate = 21600;
export async function generateStaticParams() {
  return [];
}
export const metadata: Metadata = { title: "Style Match replay (QA) — COURT DNA", robots: { index: false, follow: false } };

type Params = Promise<{ season: string; playerKey: string }>;

export default async function StyleReplayPage({ params }: { params: Params }) {
  if (!liveEnabled() || !styleReplayEnabled()) notFound();
  const { season: raw, playerKey } = await params;
  const season = Number(raw);
  const id = parsePlayerKey(playerKey);
  if (!id || !Number.isInteger(season) || season < SEASON_MIN || season >= currentSeason()) notFound();
  const [live, style] = await Promise.all([loadLive(season), loadStyle(season)]);
  const name = (live.ok ? live.season.players.get(id)?.name : null) ?? `Player ${id}`;
  const link = historicalLink(id, live.ok ? live.season.players.get(id)?.name ?? null : null);
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-8 sm:px-6 md:px-8">
      <p role="note" className="rounded-md border border-line-strong bg-arena-panel px-4 py-3 text-sm text-ink-light">
        QA replay of {seasonText(season)}: the current-season Style Match pipeline run on a finished season, snapshot by snapshot. Not shown in production.
      </p>
      <h1 className="font-display mt-6 text-4xl text-ink sm:text-5xl">{name}</h1>
      <p className="mt-1 text-sm text-stone">
        <Link href={`/players/${id}/current`} className="underline underline-offset-2">This season&rsquo;s Player Evolution</Link>
      </p>
      <div className="mt-8">
        <StyleMatches season={season} seasonText={seasonText(season)} nbaId={id} name={name} historicalId={link.status === "linked" ? link.courtDnaId : null} state={playerStyleState(style.ok ? style.style : null, id)} linkSuffix={`&season=${season}`} />
      </div>
    </div>
  );
}
