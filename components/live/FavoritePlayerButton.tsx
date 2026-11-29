"use client";

import { toggleFavorite, useFavorites } from "@/lib/favorites";
import { StarIcon } from "./Icons";

/** Saves a current player on this device only (see lib/favorites.ts). */
export default function FavoritePlayerButton({ playerId, name }: { playerId: string; name: string }) {
  const favs = useFavorites();
  const on = favs.players.includes(playerId);
  return (
    <button type="button" aria-pressed={on} onClick={() => toggleFavorite("players", playerId)} className="seg gap-1.5" aria-label={on ? `Unfollow ${name}` : `Follow ${name} on this device`}>
      <StarIcon filled={on} className={on ? "text-court-orange-bright" : ""} />
      {on ? "Following" : "Follow"}
    </button>
  );
}
