"use client";

import { teamColors } from "@/lib/teamColors";
import { useEffect, useRef, useState } from "react";
import { hueForPosGroup } from "@/lib/courtPrint";
import { portraitClass, resolvePhoto, type PhotoCandidate, type PhotoEntry } from "@/lib/photoManifest";
import { ESPN_SHIFT, espnLogoBox, espnLogoOpacity, espnTransform, NBA_FACE, portraitLogo, portraitPlacement } from "@/lib/portraitLogo";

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
  /** Which side of the head the faint logo sits on (wider screens): the side away from the card's text. Default left. */
  logoSide?: "left" | "right";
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
  logoSide = "left",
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
    resolvePhoto(playerId, size, { team: ctxTeam.split("|")[0] || null, shape, prefer: ctxTeam.endsWith("|cut") ? "cutout" : null }).then((r) => {
      if (!cancelled) setResolved({ id: playerId, size, team: ctxTeam, ...r });
    });
    return () => {
      cancelled = true;
    };
  }, [playerId, size, ctxTeam, shape]);

  // A masked full-bleed photo is drawn like a cut-out (see PortraitMask); only an unmasked one keeps the portrait card.
  const masked = !!candidate && !candidate.cutout && !!candidate.mask && !!candidate.face && !!candidate.aspect;
  // A photo kept with its own background (no mask) but with a reviewed face box: cropped around the face inside the
  // portrait card, so a game photo shows head, shoulders and jersey rather than a centre crop of the whole frame.
  const positioned = !!candidate && !candidate.cutout && !candidate.mask && !!candidate.face && !!candidate.aspect;
  const asCutout = !!candidate && (candidate.cutout || masked);
  // Portrait sources keep their own proportions inside wide frames and large square frames (see the image below).
  const portrait = !!candidate && (framed || (!asCutout && (shape === "wide" || fill || size > 180)));
  // Pairs (Compare hero, homepage matchups) frame both sides alike when either photo isn't a studio-style portrait, so a
  // game photo never stands next to a studio cut-out in the same style (owner's consistency rule, Dec 3 2026).
  const kind: "cutout" | "portrait" | "tile" = !shown ? "tile" : asCutout && portraitClass(candidate!) !== "fallback" ? "cutout" : "portrait";
  useEffect(() => {
    onKind?.(kind);
  }, [kind, onKind]);
  const radiusClass = rounded === "full" ? "rounded-full" : size >= 96 ? "rounded-2xl" : "rounded-xl";
  void hueForPosGroup;
  void posGroup;
  const [tc1, tc2] = teamColors(team);
  // The team logo (lib/portraitLogo.ts), era-correct only. Wider screens, frames 200px+: the approved ESPN-style
  // composition (owner, Dec 8 2026) -- a large, clear logo in the upper corner away from the text, the player shifted
  // toward the text, a team-colour wash and stripe behind (espnLogoBox; CSS .portrait-logo/.portrait-stage/.portrait-shift).
  // Phones and smaller cards: none here -- the team badge sits beside the team/season line (owner's decision, Dec 7 2026).
  // The featured story column has its own watermark (TeamWatermark).
  const logoRaw = bare && fill ? null : portraitLogo({ team, teamId, season, size: fill ? 400 : size });
  const logo = logoRaw && logoRaw.tier !== "compact" ? logoRaw : null;
  const [logoFailed, setLogoFailed] = useState<string | null>(null);
  const logoSrc = logo && logoFailed !== logo.src ? logo.src : null;
  // A masked photo is placed like an NBA headshot: face centred, chest to the bottom edge, same face size everywhere.
  const frameAspect = framed ? 2 / 3 : fill ? (shape === "wide" ? 1040 / 760 : 0.9) : shape === "wide" ? 1040 / 760 : 1;
  // Same face size and height as the NBA cut-outs (NBA_FACE); a game-action photo a touch tighter to trim arms and ball.
  const place = masked
    ? portraitPlacement(candidate!.face!, candidate!.aspect!, frameAspect, framed ? 0.26 : NBA_FACE.height * (candidate!.action ? 1.08 : 1), framed ? 0.2 : NBA_FACE.top)
    : positioned
      ? portrait
        ? portraitPlacement(candidate!.face!, candidate!.aspect!, 2 / 3, 0.26, 0.2)
        : portraitPlacement(candidate!.face!, candidate!.aspect!, frameAspect, NBA_FACE.height, NBA_FACE.top)
      : null;
  const logoBox = logo ? espnLogoBox(frameAspect, logoSide) : null;
  // The player moves toward the text (away from the logo) on wider screens, only when the composition is drawn.
  // The shoulder that passes the frame's edge fades out there instead of ending on a hard line.
  const edge = ESPN_SHIFT * 100;
  const shiftVar = logo && logoSrc
    ? {
        ["--portrait-shift" as string]: `${(logoSide === "left" ? 1 : -1) * edge}cqi`,
        ["--portrait-fade" as string]: logoSide === "left" ? `linear-gradient(to right, #000 ${100 - edge - 8}%, transparent ${100 - edge}%)` : `linear-gradient(to right, transparent ${edge}%, #000 ${edge + 8}%)`,
      }
    : undefined;
  // Photos are shown in their own color. The season and team on screen come from the data, never from the photo.
  return (
    <div ref={rootRef} className={fluid || fill ? "relative block" : "relative inline-block align-top"} style={fill ? { width: "100%", height: "100%" } : fluid ? { width: "100%", aspectRatio: shape === "wide" ? "1040 / 760" : "1 / 1" } : { width: size, height }} data-photo-player={playerId} data-photo-source={shown ? candidate!.source : "tile"} data-photo-team={season != null && team ? team.toUpperCase() : undefined}>
      <div
        className={`${radiusClass} relative flex items-center justify-center overflow-hidden font-display select-none`}
        style={{
          width: fluid || fill ? "100%" : size,
          height: fluid || fill ? "100%" : height,
          // The team's color field: a quiet two-tone wash, so a cut-out headshot sits on the team, not on a box. A bare frame
          // (Compare) drops it for a portrait card too, which carries its own field, so both sides match.
          background: bare && ((shown && (asCutout || portrait)) || fill) ? "transparent" : `linear-gradient(165deg, color-mix(in srgb, ${tc1} 62%, #0d0f13) 0%, color-mix(in srgb, ${tc1} 26%, #0d0f13) 100%)`,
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
        {logo && logoSrc && (
          // Team-colour wash from the logo's side and one diagonal stripe (the mockups' geometric layer), behind everything.
          <span
            aria-hidden="true"
            className="portrait-stage pointer-events-none absolute inset-0"
            style={{ background: `linear-gradient(${logoSide === "left" ? 115 : 245}deg, transparent 54%, color-mix(in srgb, ${tc2} 22%, transparent) 54%, color-mix(in srgb, ${tc2} 22%, transparent) 61%, transparent 61%), linear-gradient(${logoSide === "left" ? 90 : 270}deg, color-mix(in srgb, ${tc1} 55%, transparent) 0%, transparent 70%)` }}
            data-portrait-stage=""
          />
        )}
        {logo && logoSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoSrc}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setLogoFailed(logoSrc)}
            ref={(el) => {
              if (el && el.complete && el.naturalWidth === 0) setLogoFailed(logoSrc);
            }}
            className="portrait-logo pointer-events-none absolute select-none"
            style={{ width: `${logoBox!.width}%`, height: `${logoBox!.height}%`, ...(logoSide === "left" ? { left: `${logoBox!.left}%` } : { right: `${logoBox!.right}%` }), top: `${logoBox!.top}%`, objectFit: "contain", objectPosition: logoSide === "left" ? "0% 0%" : "100% 0%", opacity: espnLogoOpacity(logo.opacity) }}
            data-portrait-logo={logo.tier}
            data-portrait-logo-side={logoSide}
            data-portrait-logo-team={logo.team}
            data-portrait-logo-src={logo.src}
          />
        )}
        {!shown && (
          <span className="relative leading-none text-white" style={{ fontSize: fill ? "min(22cqw, 5rem)" : shape === "wide" ? "26cqw" : "36cqw", textShadow: "0 1px 0 rgba(0,0,0,.35)" }}>{initials(name)}</span>
        )}
        {candidate && (
          // A full-bleed portrait (Basketball-Reference / Wikimedia, often only 120x180) is never stretched to cover a
          // wide or large frame: it stands as a portrait card at the bottom of the frame, at most ~1.7x its own size, so
          // faces keep their head-and-shoulders framing instead of becoming an oversized, blurry crop.
          <span
            className={`portrait-shift ${portrait ? "absolute bottom-0 left-1/2 block -translate-x-1/2 overflow-hidden" : "absolute inset-0 block"}`}
            style={{ ...(portrait ? { height: "100%", maxHeight: 300, aspectRatio: "2 / 3", borderRadius: shape === "wide" ? "10px 10px 0 0" : undefined, boxShadow: "0 0 0 1px rgb(255 255 255 / 0.08)", background: framed ? `linear-gradient(170deg, color-mix(in srgb, ${tc1} 70%, #0d0f13), color-mix(in srgb, ${tc1} 30%, #0d0f13))` : undefined } : {}), ...shiftVar }}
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
              fetchPriority={priority ? "high" : undefined}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedSrc(candidate.src)}
              onError={() => setFailed((f) => ({ id: playerId, srcs: [...(f.id === playerId ? f.srcs : []), candidate.src] }))}
              className={place ? "photo-fade absolute max-w-none" : "photo-fade absolute inset-0 h-full w-full"}
              style={
                place
                  ? {
                      left: `${place.left}%`,
                      top: `${place.top}%`,
                      width: `${place.width}%`,
                      height: `${place.height}%`,
                      opacity: shown ? 1 : 0,
                      // The reviewed silhouette, intersected with a soft fade at the photo's own side and bottom edges.
                      ...(masked
                        ? {
                            maskImage: `url(${candidate.mask}), linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)`,
                            WebkitMaskImage: `url(${candidate.mask}), linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)`,
                            maskSize: "100% 100%",
                            WebkitMaskSize: "100% 100%",
                            maskRepeat: "no-repeat",
                            WebkitMaskRepeat: "no-repeat",
                            maskComposite: "intersect",
                            WebkitMaskComposite: "source-in",
                          }
                        : {}),
                    }
                  : {
                      objectFit: "cover",
                      objectPosition: candidate.cutout ? (portrait ? "50% 0%" : shape === "wide" ? "50% 100%" : "50% 0%") : "50% 18%",
                      // ESPN cut-outs frame the head a little lower and smaller than NBA ones; nudge them to match.
                      transform: candidate.source === "espn" && !portrait ? espnTransform(candidate.headTop) : undefined,
                      transformOrigin: "50% 0%",
                      opacity: shown ? 1 : 0,
                    }
              }
              data-photo-masked={masked ? "" : undefined}
              data-photo-positioned={positioned ? "" : undefined}
            />
            {/* A photo that keeps its own background (a busy arena) fades into the team colour at its edges, so it sits
                on the same field as the cut-outs beside it; the face and jersey in the middle stay untouched. */}
            {positioned && shown && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: `radial-gradient(ellipse 78% 70% at 50% 42%, transparent 52%, color-mix(in srgb, ${tc1} 45%, #0d0f13) 100%)`, opacity: 0.85 }}
                data-photo-vignette=""
              />
            )}
          </span>
        )}
      </div>

      {showAttribution && shown && candidate?.source === "wikimedia" && credit && (
        <>
          <button
            type="button"
            onClick={() => setCreditFor((c) => (c === playerId ? null : playerId))}
            aria-label={`Photo credit for ${name}`}
            aria-expanded={showCredit}
            className={`tap-target-44 absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border border-line-strong bg-arena-panel-strong text-[10px] text-stone-light hover:text-ink-light`}
          >
            <span aria-hidden="true">i</span>
          </button>
          {showCredit && (
            <div
              className={`absolute right-0 top-full z-20 mt-2 w-56 max-w-[calc(100vw-2.5rem)] rounded-md border border-line bg-arena-panel-strong p-3 text-[11px] leading-relaxed text-stone-light shadow-xl`}
            >
              <p className="text-ink-light font-medium mb-1">{credit.attribution_text}</p>
              <p>License: {credit.license_name}</p>
              {masked && <p>Changes: cropped, background removed.</p>}
              {positioned && <p>Changes: cropped.</p>}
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
