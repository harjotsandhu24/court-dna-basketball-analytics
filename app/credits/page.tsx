"use client";

import { useEffect, useMemo, useState } from "react";
import { getAllPhotoEntries, getEraPhotos, type PhotoEntry } from "@/lib/photoManifest";

export default function CreditsPage() {
  const [entries, setEntries] = useState<PhotoEntry[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    Promise.all([getAllPhotoEntries(), getEraPhotos()]).then(([m, era]) => {
      const eraEntries: PhotoEntry[] = Object.entries(era).flatMap(([id, list]) =>
        list.map((e) => ({ player_id: `${id}:${e.commons_filename}`, player_name: `${e.player_name} (${e.description})`, wikidata_id: null, commons_filename: e.commons_filename, thumbnail_url: e.thumbnail_url, source_page: e.source_page, creator: e.creator, license_name: e.license_name, license_url: e.license_url, attribution_text: e.attribution_text, verification_status: "usable" as const })),
      );
      setEntries([...Object.values(m).filter((e) => e.verification_status === "usable"), ...eraEntries]);
    });
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return entries;
    return entries.filter((e) => e.player_name.toLowerCase().includes(q));
  }, [entries, query]);

  return (
    <div className="mx-auto max-w-3xl px-5 py-14 md:px-8">
      <p className="text-eyebrow mb-2">Photo Credits</p>
      <h1 className="font-display text-5xl text-ink mb-4">Attribution</h1>
      <div className="mb-8 max-w-xl space-y-3 text-sm text-stone-light">
        <p>
          Player headshots are loaded from the image hosts below and linked to players only by id, never by name:
          NBA.com&rsquo;s headshot CDN (by NBA player id), ESPN (where a community id map and ESPN&rsquo;s own athlete
          record agree on the player), Basketball-Reference (by the player&rsquo;s own Basketball-Reference id) and
          Wikimedia Commons (credited individually below). Images belong to their owners; COURT DNA is an independent,
          noncommercial project. Photos are shown in their own color and always come from a player&rsquo;s playing career:
          every retired player&rsquo;s image was reviewed, and coach or staff portraits are never used. A photo from the same
          team is preferred where one is available (for featured seasons, a dated Commons photo from that era), so the
          jersey may still differ from the season on screen when none exists; the team and season always come from the data.
        </p>
        <p>Players without a verified image get a team-color tile with their initials instead of a guessed photo.</p>
      </div>

      <input
        type="search"
        placeholder="Search credited players…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-6 w-full max-w-md rounded-lg border border-line-strong bg-arena-panel px-4 py-2.5 text-ink placeholder:text-stone-light outline-none focus:border-court-orange"
      />

      <p className="mb-4 text-xs text-stone-light">{filtered.length} credited photo{filtered.length === 1 ? "" : "s"}</p>

      <ul className="flex flex-col divide-y divide-line">
        {filtered.map((e) => (
          <li key={e.player_id} className="py-4">
            <p className="font-semibold text-ink-light">{e.player_name}</p>
            <p className="mt-0.5 text-sm text-stone">{e.attribution_text}</p>
            <p className="mt-0.5 text-xs text-stone-light">
              License: {e.license_name}
              {e.license_url && (
                <> · <a href={e.license_url} target="_blank" rel="noreferrer noopener" className="text-court-orange-bright hover:underline">view license</a></>
              )}
              {e.source_page && (
                <> · <a href={e.source_page} target="_blank" rel="noreferrer noopener" className="text-court-orange-bright hover:underline">source</a></>
              )}
            </p>
          </li>
        ))}
        {filtered.length === 0 && <li className="py-8 text-center text-sm text-stone-light">No matching credits.</li>}
      </ul>
    </div>
  );
}
