"use client";

import PlayerPhoto from "@/components/PlayerPhoto";
import { useSeasonTeam } from "@/lib/useSeasonTeam";

type Props = Omit<React.ComponentProps<typeof PlayerPhoto>, "team" | "season"> & { season: number };

/** PlayerPhoto for a match-pool entry (no team on the entry): looks up that season's team for the logo and jersey ranking. */
export default function SeasonPlayerPhoto(props: Props) {
  const team = useSeasonTeam(props.playerId, props.season);
  return <PlayerPhoto {...props} team={team} season={props.season} />;
}
