"use client";

import { teamColors } from "@/lib/teamColors";
import { useEffect, useRef, useState } from "react";
import { hueForPosGroup } from "@/lib/courtPrint";
import { getPhotoEntry, type PhotoEntry } from "@/lib/photoManifest";

interface PlayerPhotoProps {
  playerId: string;
  name: string;
  posGroup?: string;
  size?: number;
  rounded?: "full" | "lg";
  showAttribution?: boolean;
  priority?: boolean;
  /** The name is already written next to the photo, so assistive technology can skip the picture and its initials. */
  decorative?: boolean;
  /** Team abbreviation for the fallback tile's color field (season-specific; neutral when unknown). */
  team?: string | null;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Renders a real, licensed player photo when the photo manifest has a
 * verified, usable entry -- otherwise (and always, if the image URL ever
 * fails to load, e.g. Wikimedia being offline) falls back to a polished
 * COURT DNA silhouette/initials graphic. The layout never breaks either
 * way: both states render at the same fixed size.
 *
 * Every piece of state here is tied to the player it belongs to (the entry to a player id, a failure to the exact
 * image address that failed, the credit popup to a player id). When the player changes, nothing from the previous
 * player applies: a failed photo for one player can never leave the next player showing initials, and a late
 * response for an old player is ignored.
 */
export default function PlayerPhoto({
  playerId,
  name,
  posGroup = "Wing",
  size = 96,
  rounded = "full",
  showAttribution = false,
  priority = false,
  decorative = false,
  team = null,
}: PlayerPhotoProps) {
  const [loaded, setLoaded] = useState<{ id: string; entry: PhotoEntry | null } | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [creditFor, setCreditFor] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const entry = loaded && loaded.id === playerId ? loaded.entry : undefined; // undefined while this player's entry loads
  const showCredit = creditFor === playerId;

  useEffect(() => {
    if (!showCredit) return;
    function handlePointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setCreditFor(null);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setCreditFor(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCredit]);

  useEffect(() => {
    let cancelled = false;
    getPhotoEntry(playerId).then((e) => {
      if (!cancelled) setLoaded({ id: playerId, entry: e });
    });
    return () => {
      cancelled = true;
    };
  }, [playerId]);

  const radiusClass = rounded === "full" ? "rounded-full" : size >= 96 ? "rounded-2xl" : "rounded-xl";
  void hueForPosGroup;
  void posGroup;
  const [tc1, tc2] = teamColors(team);
  // Wikimedia now serves only its standard thumbnail widths (250, 330, 500, 960…); the manifest's 400px URLs fail.
  // Pick the smallest standard width that covers the box at 2x, so small headshots never download a big file.
  const want = size * 2 <= 250 ? 250 : size * 2 <= 330 ? 330 : 500;
  const src = entry && entry.verification_status === "usable" && entry.thumbnail_url ? entry.thumbnail_url.replace(/\/\d+px-/, `/${want}px-`) : null;
  const hasUsablePhoto = !!src && failedSrc !== src;

  return (
    <div ref={rootRef} className="relative inline-block" style={{ width: size, height: size }} data-photo-player={playerId}>
      {hasUsablePhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt={decorative ? "" : `Photo of ${name}`}
          aria-hidden={decorative || undefined}
          width={size}
          height={size}
          loading={priority ? "eager" : "lazy"}
          onError={() => setFailedSrc(src)}
          className={`${radiusClass} object-cover border border-line-strong bg-arena-panel`}
          // Photos are shown in black and white: most come from other seasons or teams than the one on screen, and a
          // neutral treatment keeps an old jersey from reading as that season's team.
          style={{ width: size, height: size, objectPosition: "50% 20%", filter: "grayscale(1) contrast(1.06)" }}
        />
      ) : (
        // Fallback "player tile": the team's color field, a half-court arc and a jersey-style monogram. Same size as
        // the photo, so nothing moves when a photo fails or is missing.
        <div
          className={`${radiusClass} relative flex items-center justify-center overflow-hidden border border-line-strong font-display select-none`}
          style={{ width: size, height: size, background: `color-mix(in srgb, ${tc1} 55%, #0d0f13)` }}
          {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `No photo available for ${name}` })}
        >
          <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
            <circle cx="50" cy="104" r="44" fill="none" stroke={tc2} strokeOpacity="0.45" strokeWidth="1.5" />
            <rect x="34" y="70" width="32" height="34" fill="none" stroke={tc2} strokeOpacity="0.3" strokeWidth="1.2" />
            <rect x="0" y="0" width="100" height="5" fill={tc2} fillOpacity="0.8" />
          </svg>
          <span className="relative leading-none text-white" style={{ fontSize: size * 0.36, textShadow: "0 1px 0 rgba(0,0,0,.35)" }}>{initials(name)}</span>
        </div>
      )}

      {showAttribution && hasUsablePhoto && entry && (
        <>
          <button
            type="button"
            onClick={() => setCreditFor((c) => (c === playerId ? null : playerId))}
            aria-label={`Photo credit for ${name}`}
            aria-expanded={showCredit}
            className="tap-target-44 absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border border-line-strong bg-arena-panel-strong text-[10px] text-stone-light hover:text-ink-light"
          >
            <span aria-hidden="true">i</span>
          </button>
          {showCredit && (
            <div
              className="absolute right-0 top-full z-20 mt-2 w-56 max-w-[calc(100vw-2.5rem)] rounded-md border border-line bg-arena-panel-strong p-3 text-[11px] leading-relaxed text-stone-light shadow-xl"
            >
              <p className="text-ink-light font-medium mb-1">{entry.attribution_text}</p>
              <p>License: {entry.license_name}</p>
              <a href={entry.source_page ?? undefined} target="_blank" rel="noreferrer noopener" className="text-court-orange-bright hover:underline">
                View source →
              </a>
            </div>
          )}
        </>
      )}
    </div>
  );
}
