"use client";

import { teamColors } from "@/lib/teamColors";
import { useEffect, useRef, useState } from "react";
import { hueForPosGroup } from "@/lib/courtPrint";
import { resolvePhoto, type PhotoCandidate, type PhotoEntry } from "@/lib/photoManifest";
import { portraitLogo } from "@/lib/portraitLogo";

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
  /** @deprecated Photos are always shown in color now; kept so older call sites still compile. */
  current?: boolean;
  /** "square" (default) or "wide": the 1040x760 headshot frame, used for large matchup and feature portraits. */
  shape?: "square" | "wide";
  /** Fill the parent's width (keeping the shape's aspect ratio) instead of a fixed size; `size` then only picks the image resolution. */
  fluid?: boolean;
  /** Fill the parent's box (width and height) instead of keeping an aspect ratio: the featured story's portrait column. */
  fill?: boolean;
  /** Lineup and matchup groups: rank a playing-career cut-out ahead of a white-background portrait (see PhotoContext). */
  preferCutout?: boolean;
  /** Draw every source as the same 2:3 portrait card (cut-outs included), so two photos side by side share one frame. */
  framed?: boolean;
  /** Reports what is on screen: a cut-out, a full-bleed portrait, or the fallback tile. */
  onKind?: (kind: "cutout" | "portrait" | "tile") => void;
  /** No frame of its own once the photo loads: the cut-out stands directly on its container (matchup bands). */
  bare?: boolean;
  /**
   * Which season the team identity belongs to, for the faint logo behind the portrait: a season's end year for a
   * historical player-season, "current" for this season's views. Omitted: no logo (only the team-color field).
   */
  season?: number | "current" | null;
  /** The NBA team id, when a current-season view has it (the logo then never depends on an abbreviation). */
  teamId?: string | null;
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
  shape = "square",
  fluid = false,
  fill = false,
  bare = false,
  preferCutout = false,
  framed = false,
  onKind,
  season,
  teamId = null,
}: PlayerPhotoProps) {
  const height = shape === "wide" ? Math.round(size * 0.73) : size;
  const ctxTeam = (team ? team.toUpperCase() : "") + (preferCutout ? "|cut" : "");
  const [resolved, setResolved] = useState<{ id: string; size: number; team: string; candidates: PhotoCandidate[]; entry: PhotoEntry | null } | null>(null);
  const [failed, setFailed] = useState<{ id: string; srcs: string[] }>({ id: playerId, srcs: [] });
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [creditFor, setCreditFor] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const mine = resolved && resolved.id === playerId && resolved.size === size && resolved.team === ctxTeam ? resolved : null;
  const failedSrcs = failed.id === playerId ? failed.srcs : [];
  const candidate = mine ? mine.candidates.find((c) => !failedSrcs.includes(c.src)) ?? null : null;
  const entry = mine ? mine.entry : null;
  const shown = !!candidate && loadedSrc === candidate.src;
  // An era photo carries its own credit; the manifest photo uses the manifest entry.
  const credit = candidate?.credit ?? (entry ? { attribution_text: entry.attribution_text ?? "", license_name: entry.license_name ?? "", license_url: entry.license_url ?? "", source_page: entry.source_page ?? "" } : null);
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
    resolvePhoto(playerId, size, { team: ctxTeam.split("|")[0] || null, prefer: ctxTeam.endsWith("|cut") ? "cutout" : null }).then((r) => {
      if (!cancelled) setResolved({ id: playerId, size, team: ctxTeam, ...r });
    });
    return () => {
      cancelled = true;
    };
  }, [playerId, size, ctxTeam]);

  // Portrait sources keep their own proportions inside wide frames and large square frames (see the image below).
  const portrait = !!candidate && (framed || (!candidate.cutout && (shape === "wide" || fill || size > 180)));
  const kind: "cutout" | "portrait" | "tile" = !shown ? "tile" : candidate!.cutout ? "cutout" : "portrait";
  useEffect(() => {
    onKind?.(kind);
  }, [kind, onKind]);
  const radiusClass = rounded === "full" ? "rounded-full" : size >= 96 ? "rounded-2xl" : "rounded-xl";
  void hueForPosGroup;
  void posGroup;
  const [tc1, tc2] = teamColors(team);
  // The team mark: one treatment on every headshot (lib/portraitLogo.ts) -- a crisp chip on the portrait's bottom-right
  // corner, on top of the photo so it is never hidden, sized to the portrait. Era-correct only; a season without an
  // official mark for its identity gets the team-color monogram. The featured story column has its own watermark.
  const logo = bare && fill ? null : portraitLogo({ team, teamId, season, size: fill ? 400 : size });
  const [logoFailed, setLogoFailed] = useState<string | null>(null);
  const logoSrc = logo && logo.src && logoFailed !== logo.src ? logo.src : null;
  // A bare portrait card (matchup bands) has no visible frame, so its chip rides on the card's own corner.
  const chipOnCard = !!logo && bare && portrait && shown;
  const chip = (onCard: boolean) => {
    const lg = logo!;
    return (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-[1] flex items-center justify-center rounded-md bg-arena-bg ring-1 ring-line"
          style={{ width: lg.chip, height: lg.chip, right: onCard ? 4 : bare ? "3%" : -4, bottom: onCard ? 4 : bare ? "3%" : -4, padding: lg.tier === "hero" ? 4 : 2, containerType: "inline-size" }}
          data-portrait-logo={lg.tier}
          data-portrait-logo-kind={logoSrc ? "logo" : "monogram"}
          data-portrait-logo-team={lg.team}
          data-portrait-logo-src={lg.src ?? ""}
        >
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setLogoFailed(logoSrc)} ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setLogoFailed(logoSrc); }} className="h-full w-full select-none object-contain" />
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-[3px] font-display leading-none text-white" style={{ fontSize: "34cqw", background: `linear-gradient(160deg, ${tc1 === "#000000" ? "#1b1f27" : tc1}, color-mix(in srgb, ${tc1 === "#000000" ? "#1b1f27" : tc1} 70%, #000))` }}>{lg.team}</span>
          )}
        </span>
    );
  };
  // Photos are shown in their own color. The season and team on screen come from the data, never from the photo.
  return (
    <div ref={rootRef} className={fluid || fill ? "relative block" : "relative inline-block align-top"} style={fill ? { width: "100%", height: "100%" } : fluid ? { width: "100%", aspectRatio: shape === "wide" ? "1040 / 760" : "1 / 1" } : { width: size, height }} data-photo-player={playerId} data-photo-source={shown ? candidate!.source : "tile"}>
      <div
        className={`${radiusClass} relative flex items-center justify-center overflow-hidden font-display select-none`}
        style={{
          width: fluid || fill ? "100%" : size,
          height: fluid || fill ? "100%" : height,
          // The team's color field: a quiet two-tone wash, so a cut-out headshot sits on the team, not on a box.
          background: bare && ((shown && candidate?.cutout) || fill) ? "transparent" : `linear-gradient(165deg, color-mix(in srgb, ${tc1} 62%, #0d0f13) 0%, color-mix(in srgb, ${tc1} 26%, #0d0f13) 100%)`,
          boxShadow: bare ? "none" : "inset 0 0 0 1px rgb(255 255 255 / 0.07)",
          transition: "background 200ms ease-out",
          containerType: "inline-size",
        }}
        {...(decorative || shown ? { "aria-hidden": true } : { role: "img", "aria-label": `No photo available for ${name}` })}
      >
        {!(fill && bare) && <svg aria-hidden="true" viewBox="0 0 100 100" className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${shown ? "opacity-0" : ""}`} preserveAspectRatio="none">
          <circle cx="50" cy="104" r="44" fill="none" stroke={tc2} strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="34" y="70" width="32" height="34" fill="none" stroke={tc2} strokeOpacity="0.3" strokeWidth="1.2" />
          <rect x="0" y="0" width="100" height="5" fill={tc2} fillOpacity="0.8" />
        </svg>}
        {!shown && (
          <span className="relative leading-none text-white" style={{ fontSize: fill ? "min(22cqw, 5rem)" : shape === "wide" ? "26cqw" : "36cqw", textShadow: "0 1px 0 rgba(0,0,0,.35)" }}>{initials(name)}</span>
        )}
        {candidate && (
          // A full-bleed portrait (Basketball-Reference / Wikimedia, often only 120x180) is never stretched to cover a
          // wide or large frame: it stands as a portrait card at the bottom of the frame, at most ~1.7x its own size, so
          // faces keep their head-and-shoulders framing instead of becoming an oversized, blurry crop.
          <span
            className={portrait ? "absolute bottom-0 left-1/2 block -translate-x-1/2 overflow-hidden" : "absolute inset-0 block"}
            style={portrait ? { height: "100%", maxHeight: 300, aspectRatio: "2 / 3", borderRadius: shape === "wide" ? "10px 10px 0 0" : undefined, boxShadow: "0 0 0 1px rgb(255 255 255 / 0.08)", background: framed ? `linear-gradient(170deg, color-mix(in srgb, ${tc1} 70%, #0d0f13), color-mix(in srgb, ${tc1} 30%, #0d0f13))` : undefined } : undefined}
            data-photo-fit={portrait ? "portrait" : "fill"}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={candidate.src}
              src={candidate.src}
              alt={decorative ? "" : `Photo of ${name}`}
              aria-hidden={decorative || undefined}
              width={size}
              height={height}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedSrc(candidate.src)}
              onError={() => setFailed((f) => ({ id: playerId, srcs: [...(f.id === playerId ? f.srcs : []), candidate.src] }))}
              className="photo-fade absolute inset-0 h-full w-full"
              style={{
                objectFit: "cover",
                objectPosition: candidate.cutout ? (portrait ? "50% 0%" : shape === "wide" ? "50% 100%" : "50% 0%") : "50% 18%",
                opacity: shown ? 1 : 0,
              }}
            />
            {chipOnCard && chip(true)}
          </span>
        )}
      </div>
      {logo && !chipOnCard && chip(false)}

      {showAttribution && shown && candidate?.source === "wikimedia" && credit && (
        <>
          <button
            type="button"
            onClick={() => setCreditFor((c) => (c === playerId ? null : playerId))}
            aria-label={`Photo credit for ${name}`}
            aria-expanded={showCredit}
            className={`tap-target-44 absolute bottom-0 ${logo ? "left-0" : "right-0"} flex h-5 w-5 items-center justify-center rounded-full border border-line-strong bg-arena-panel-strong text-[10px] text-stone-light hover:text-ink-light`}
          >
            <span aria-hidden="true">i</span>
          </button>
          {showCredit && (
            <div
              className={`absolute ${logo ? "left-0" : "right-0"} top-full z-20 mt-2 w-56 max-w-[calc(100vw-2.5rem)] rounded-md border border-line bg-arena-panel-strong p-3 text-[11px] leading-relaxed text-stone-light shadow-xl`}
            >
              <p className="text-ink-light font-medium mb-1">{credit.attribution_text}</p>
              <p>License: {credit.license_name}</p>
              <a href={credit.source_page || undefined} target="_blank" rel="noreferrer noopener" className="text-court-orange-bright hover:underline">
                View source →
              </a>
            </div>
          )}
        </>
      )}
    </div>
  );
}
