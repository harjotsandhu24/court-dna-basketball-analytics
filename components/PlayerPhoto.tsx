"use client";

import { teamColors } from "@/lib/teamColors";
import { useEffect, useRef, useState } from "react";
import { hueForPosGroup } from "@/lib/courtPrint";
import { resolvePhoto, type PhotoCandidate, type PhotoEntry } from "@/lib/photoManifest";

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
  /** Current-season view: show the photo in color. Historical views use a neutral black-and-white treatment. */
  current?: boolean;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * The one player-image component used across the site. It asks the shared resolver (lib/photoManifest.ts) for an
 * ordered list of verified images -- NBA headshot CDN first, then the verified Wikimedia photo -- and always draws the
 * team-color fallback tile underneath. An image fades in over the tile only once it has loaded; if it fails, the next
 * candidate is tried exactly once, and when the list runs out the tile simply stays. So a slow, missing or broken
 * image never moves the layout, never shows a broken-image icon and can never loop.
 *
 * Every piece of state is tied to the player it belongs to, so nothing from a previous player (a failure, a loaded
 * flag, an open credit) can leak onto the next one, and a late response for an old player is ignored.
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
  current = false,
}: PlayerPhotoProps) {
  const [resolved, setResolved] = useState<{ id: string; size: number; candidates: PhotoCandidate[]; entry: PhotoEntry | null } | null>(null);
  const [failed, setFailed] = useState<{ id: string; srcs: string[] }>({ id: playerId, srcs: [] });
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [creditFor, setCreditFor] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const mine = resolved && resolved.id === playerId && resolved.size === size ? resolved : null;
  const failedSrcs = failed.id === playerId ? failed.srcs : [];
  const candidate = mine ? mine.candidates.find((c) => !failedSrcs.includes(c.src)) ?? null : null;
  const entry = mine ? mine.entry : null;
  const shown = !!candidate && loadedSrc === candidate.src;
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
    resolvePhoto(playerId, size).then((r) => {
      if (!cancelled) setResolved({ id: playerId, size, ...r });
    });
    return () => {
      cancelled = true;
    };
  }, [playerId, size]);

  const radiusClass = rounded === "full" ? "rounded-full" : size >= 96 ? "rounded-2xl" : "rounded-xl";
  void hueForPosGroup;
  void posGroup;
  const [tc1, tc2] = teamColors(team);
  // Historical seasons get a neutral black-and-white treatment: the NBA image shows today's jersey, which would
  // misread as the team of an old season. Current-season views keep color.
  const filter = current ? undefined : "grayscale(1) contrast(1.06)";

  return (
    <div ref={rootRef} className="relative inline-block" style={{ width: size, height: size }} data-photo-player={playerId} data-photo-source={shown ? candidate!.source : "tile"}>
      <div
        className={`${radiusClass} relative flex items-center justify-center overflow-hidden border border-line-strong font-display select-none`}
        style={{ width: size, height: size, background: `color-mix(in srgb, ${tc1} 55%, #0d0f13)`, containerType: "inline-size" }}
        {...(decorative || shown ? { "aria-hidden": true } : { role: "img", "aria-label": `No photo available for ${name}` })}
      >
        <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
          <circle cx="50" cy="104" r="44" fill="none" stroke={tc2} strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="34" y="70" width="32" height="34" fill="none" stroke={tc2} strokeOpacity="0.3" strokeWidth="1.2" />
          <rect x="0" y="0" width="100" height="5" fill={tc2} fillOpacity="0.8" />
        </svg>
        {!shown && (
          <span className="relative leading-none text-white" style={{ fontSize: "36cqw", textShadow: "0 1px 0 rgba(0,0,0,.35)" }}>{initials(name)}</span>
        )}
        {candidate && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={candidate.src}
            src={candidate.src}
            alt={decorative ? "" : `Photo of ${name}`}
            aria-hidden={decorative || undefined}
            width={size}
            height={size}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoadedSrc(candidate.src)}
            onError={() => setFailed((f) => ({ id: playerId, srcs: [...(f.id === playerId ? f.srcs : []), candidate.src] }))}
            className="photo-fade absolute inset-0 h-full w-full"
            style={{
              objectFit: "cover",
              objectPosition: candidate.cutout ? "50% 0%" : "50% 20%",
              filter,
              opacity: shown ? 1 : 0,
            }}
          />
        )}
      </div>

      {showAttribution && shown && candidate?.source === "wikimedia" && entry && (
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
