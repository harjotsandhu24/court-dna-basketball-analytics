"use client";

import { useEffect, useMemo, useState } from "react";
import { getAllPhotoEntries, getEraPhotos, type PhotoEntry } from "@/lib/photoManifest";
import { SEASON_MIN, SEASON_RANGE, seasonLabel } from "@/lib/config";

export default function CreditsPage() {
  // "changes": how the photo is shown. Most Commons photos are cut out through a reviewed outline; an era photo with its
  // own face box (era_photos.json) keeps its background and is only cropped.
  const [entries, setEntries] = useState<(PhotoEntry & { changes: string })[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    Promise.all([getAllPhotoEntries(), getEraPhotos()]).then(([m, era]) => {
      const eraEntries = Object.entries(era).flatMap(([id, list]) =>
        list.map((e) => ({ player_id: `${id}:${e.commons_filename}`, player_name: `${e.player_name} (${e.description})`, wikidata_id: null, commons_filename: e.commons_filename, thumbnail_url: e.thumbnail_url, source_page: e.source_page, creator: e.creator, license_name: e.license_name, license_url: e.license_url, attribution_text: e.attribution_text, verification_status: "usable" as const, changes: e.face ? "Shown cropped, with its own background." : "Shown cropped, background removed." })),
      );
      setEntries([...Object.values(m).filter((e) => e.verification_status === "usable").map((e) => ({ ...e, changes: "Shown cropped, background removed." })), ...eraEntries]);
    });
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return entries;
    return entries.filter((e) => e.player_name.toLowerCase().includes(q));
  }, [entries, query]);

  return (
    <div className="mx-auto max-w-3xl px-5 py-14 md:px-8">
      <p className="text-eyebrow mb-2">Credits</p>
      <h1 className="font-display text-5xl text-ink mb-4">Sources &amp; attribution</h1>
      <div className="mb-8 max-w-xl space-y-5 text-sm text-stone-light">
        <section aria-labelledby="cr-data">
          <h2 id="cr-data" className="mb-1 text-base font-semibold text-ink">Statistics</h2>
          <p>
            Historical player-season statistics ({SEASON_RANGE}) come from Basketball-Reference.com, via a published Kaggle export of its season tables. Historical shot
            locations are NBA.com shot-chart records, collected by the open shufinskiy/nba_data project. Current-season games, box scores and shots (where
            this deployment turns them on) come from the llimllib/nba_data files, whose numbers originate at NBA.com. NBA.com&rsquo;s terms apply to that data;
            see <a href="/methodology#data-source" className="text-court-orange-bright hover:underline">How it works</a>.
          </p>
        </section>
        <section aria-labelledby="cr-logos">
          <h2 id="cr-logos" className="mb-1 text-base font-semibold text-ink">Team logos</h2>
          <p>
            Team names and logos are trademarks of the NBA and its teams, shown only to identify the team of a season. Current franchises&rsquo; logos load from
            NBA.com&rsquo;s logo CDN. Historical seasons show the logo the team used that season: former team identities (New Jersey Nets, Seattle
            SuperSonics, Vancouver Grizzlies, the 1988-2002 Charlotte Hornets, New Orleans and New Orleans/Oklahoma City Hornets, Charlotte Bobcats,
            Washington Bullets) and every current franchise&rsquo;s earlier primary logos since {seasonLabel(SEASON_MIN)} are copies of each team&rsquo;s primary logo for
            those seasons as catalogued by <a href="https://www.sportslogos.net/" target="_blank" rel="noreferrer noopener" className="text-court-orange-bright hover:underline">SportsLogos.net</a> (Chris
            Creamer&rsquo;s Sports Logos Page), resized and shown as team badges and faded behind player photos. For four eras whose primary logo can&rsquo;t be read
            on the site&rsquo;s dark backgrounds, badges or photo backgrounds use the same era&rsquo;s alternate or &ldquo;on dark&rdquo; version
            instead; two all-black marks are drawn white. No license to these marks has been granted to COURT DNA.
          </p>
        </section>
        <section aria-labelledby="cr-photos">
          <h2 id="cr-photos" className="mb-1 text-base font-semibold text-ink">Player photos</h2>
          <p>
            Player headshots are loaded from the image hosts below and linked to players only by id, never by name:
            NBA.com&rsquo;s headshot CDN (by NBA player id), ESPN (where a community id map and ESPN&rsquo;s own athlete
            record agree on the player), Basketball-Reference (by the player&rsquo;s own Basketball-Reference id) and
            Wikimedia Commons (credited individually below). Images belong to their owners; COURT DNA is an independent,
            noncommercial project. Photos always come from a player&rsquo;s playing career: every retired player&rsquo;s image
            was reviewed, and coach or staff portraits are never used. So that portraits shown together look like one set, a clean
            studio headshot is preferred over a game photo, even when it comes from another season; among photos of the same style,
            one from the season&rsquo;s own team (or the same franchise) comes first. The team and season on screen always come from the data.
          </p>
          <p className="mt-2">
            <strong className="text-ink-light">Changes to photos.</strong> Photos that aren&rsquo;t already cut-outs (Basketball-Reference and Commons photos) are
            shown cropped, with the background removed through an outline generated automatically (MediaPipe) and reviewed by hand, on a team-color field.
            Where a cut-out would look wrong (Jason Kidd&rsquo;s Nets photo, taken at the free-throw line with his arms raised), the photo keeps
            its own background and is only cropped around the face. Only the outlines are stored by COURT DNA; the photos still load from their source. The Commons photos below are therefore shown as adaptations
            under their own licenses, and the outlines made from CC BY-SA photos are shared under that same license.
          </p>
          <p className="mt-2">Players without a verified image get a team-color tile with their initials instead of a guessed photo.</p>
        </section>
        <h2 className="pt-2 text-base font-semibold text-ink">Wikimedia Commons photos</h2>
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
            <p className="mt-0.5 text-sm text-stone">{e.attribution_text}. {e.changes}</p>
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
