"use client";

import { toggleFavorite, useFavorites } from "@/lib/favorites";

/** Saves a current player on this device only (see lib/favorites.ts). */
export default function FavoritePlayerButton({ playerId, name }: { playerId: string; name: string }) {
  const favs = useFavorites();
  const on = favs.players.includes(playerId);
  return (
    <button type="button" aria-pressed={on} onClick={() => toggleFavorite("players", playerId)} className="seg gap-1.5" aria-label={on ? `Unfollow ${name}` : `Follow ${name} on this device`}>
      <span aria-hidden="true" className={on ? "text-court-orange-bright" : ""}>{on ? "★" : "☆"}</span>
      {on ? "Following" : "Follow"}
    </button>
  );
}
