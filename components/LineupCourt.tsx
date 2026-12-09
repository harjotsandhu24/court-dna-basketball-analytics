"use client";

import TeamLogo from "@/components/TeamLogo";
import type { MutableRefObject } from "react";
import ResponsivePhoto from "@/components/ResponsivePhoto";

/** "2004-05" -> 2005 (the season's end year, as the data keys it). */
const seasonEnd = (label: string) => (/^\d{4}/.test(label) ? Number(label.slice(0, 4)) + 1 : null);
import { POSITIONS } from "@/lib/lineupBoard";
import { SMALL_SAMPLE_LABEL } from "@/lib/lineup";

export interface CourtSpot {
  playerId: string;
  name: string;
  seasonLabel: string;
  posGroup: string;
  team?: string | null;
  smallSample: boolean;
  /** A new season for this player is still loading; the season shown is the previous one. */
  updating?: boolean;
}

interface LineupCourtProps {
  spots: (CourtSpot | null)[];
  /** Spot whose controls are open. */
  activeSlot: number | null;
  /** Spot whose player is being moved. */
  movingSlot: number | null;
  /** Spot waiting on an add/replace to load. */
  loadingSlot: number | null;
  /** While true, spots other than the loading one ignore clicks. */
  locked: boolean;
  controlsId: string;
  onSpotClick: (slot: number) => void;
  spotRefs: MutableRefObject<(HTMLButtonElement | null)[]>;
  /** "wood": a restrained, darkened hardwood floor; "dark": the original COURT DNA floor. */
  surface?: "wood" | "dark";
}

/** Simple half court with five clickable positions. Spots are real buttons, so
 * Enter/Space, Tab focus and touch all work without hovering or dragging. */
export default function LineupCourt({ spots, activeSlot, movingSlot, loadingSlot, locked, controlsId, onSpotClick, spotRefs, surface = "wood" }: LineupCourtProps) {
  const wood = surface === "wood";
  const moving = movingSlot != null ? spots[movingSlot] : null;
  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-line bg-arena-panel" style={{ aspectRatio: "500 / 470" }}>
      <svg viewBox="0 0 500 470" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="lineup-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1c2130" />
            <stop offset="1" stopColor="#12151d" />
          </linearGradient>
          {/* Hardwood: warm maple planks, darkened so white names and the orange accent keep their contrast. */}
          <linearGradient id="lineup-wood" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7a5232" />
            <stop offset="0.55" stopColor="#6a4529" />
            <stop offset="1" stopColor="#583820" />
          </linearGradient>
          <pattern id="lineup-planks" width="25" height="470" patternUnits="userSpaceOnUse">
            <rect width="25" height="470" fill="none" />
            <path d="M25 0V470" stroke="rgba(0,0,0,0.22)" strokeWidth="1" />
            <path d="M0 120H25M0 300H25" stroke="rgba(0,0,0,0.12)" strokeWidth="1" />
          </pattern>
          <linearGradient id="lineup-vignette" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(10,12,18,0.25)" />
            <stop offset="1" stopColor="rgba(10,12,18,0.55)" />
          </linearGradient>
        </defs>
        {wood ? (
          <>
            <rect width="500" height="470" fill="url(#lineup-wood)" />
            <rect width="500" height="470" fill="url(#lineup-planks)" />
            <rect width="500" height="470" fill="url(#lineup-vignette)" />
          </>
        ) : (
          <rect width="500" height="470" fill="url(#lineup-floor)" />
        )}
        <g fill="none" stroke={wood ? "rgba(255,248,238,0.78)" : "#333b4f"} strokeWidth="2.5" strokeLinecap="round">
          {/* paint */}
          <rect x="170" y="0" width="160" height="190" fill={wood ? "rgba(120,36,12,0.38)" : "rgba(255,106,26,0.07)"} />
          {/* free-throw circle */}
          <path d="M190 190 a60 60 0 0 0 120 0" />
          <path d="M190 190 a60 60 0 0 1 120 0" strokeDasharray="7 7" />
          {/* restricted area, backboard, rim */}
          <path d="M210 52.5 a40 40 0 0 0 80 0" />
          <path d="M220 40 H280" strokeWidth="4" />
          <circle cx="250" cy="52.5" r="7.5" stroke="#ff8a3d" />
          {/* three-point line */}
          <path d="M30 0 V142 A237.5 237.5 0 0 0 470 142 V0" />
          {/* half-court line and circle */}
          <path d="M0 468 H500" />
          <path d="M190 468 a60 60 0 0 1 120 0" />
          {/* baseline */}
          <path d="M0 1.5 H500" strokeWidth="4" />
        </g>
      </svg>

      {POSITIONS.map((pos, i) => {
        const spot = spots[i];
        const isActive = activeSlot === i;
        const isMovingSource = movingSlot === i;
        const isTarget = movingSlot != null && !isMovingSource;
        const isLoading = loadingSlot === i;
        const blocked = locked && !isLoading;
        const label = spot
          ? isMovingSource
            ? `${pos.code}, ${pos.name}: ${spot.name}, ${spot.seasonLabel}, moving. Press to cancel the move.`
            : isTarget
              ? `${pos.code}, ${pos.name}: ${spot.name}, ${spot.seasonLabel}. Swap with ${moving?.name ?? "the moving player"}.`
              : `${pos.code}, ${pos.name}: ${spot.name}, ${spot.seasonLabel}${spot.updating ? ", updating" : ""}${isLoading ? ", loading" : ""}${spot.smallSample ? ", small sample" : ""}. Open options.`
          : isTarget
            ? `${pos.code}, ${pos.name}: empty. Move here: ${moving?.name ?? "the player"}.`
            : `${pos.code}, ${pos.name}: ${isLoading ? "loading" : "empty. Add player"}.`;
        const tone = isMovingSource
          ? "border-court-orange bg-court-orange/25 text-ink"
          : isActive
            ? "border-court-orange bg-court-orange/15 text-ink ring-2 ring-court-orange/60"
            : isTarget
              ? "border-dashed border-court-orange/70 bg-arena-panel-strong text-ink-light hover:bg-court-orange/20"
              : spot
                ? "border-line-strong bg-arena-panel-strong text-ink-light hover:border-court-orange hover:bg-court-orange/15"
                : "border-dashed border-line-strong bg-arena-panel/80 text-stone hover:border-court-orange hover:bg-court-orange/15 hover:text-ink";
        return (
          <button
            key={pos.code}
            ref={(el) => {
              spotRefs.current[i] = el;
            }}
            type="button"
            data-slot={pos.code}
            aria-label={label}
            title={spot ? `${spot.name}, ${spot.seasonLabel}` : undefined}
            aria-expanded={isActive}
            aria-controls={isActive ? controlsId : undefined}
            aria-busy={isLoading || undefined}
            aria-disabled={blocked || undefined}
            onClick={() => onSpotClick(i)}
            // Inline radius: the site-wide :focus-visible rule would otherwise square the corners.
            style={{ left: spotLeft(pos.code, pos.x), top: spotTop(pos.code, pos.y), borderRadius: "0.75rem" }}
            className={`absolute flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 pb-1.5 pt-3 text-center transition-[color,background-color,border-color,scale] duration-150 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-court-orange-bright min-[420px]:w-[84px] sm:w-[116px] lg:w-[140px] xl:w-[168px] sm:gap-1 sm:px-1.5 sm:pb-2 ${tone} ${blocked ? "opacity-60" : ""}`}
          >
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border border-line-strong bg-arena-bg px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-stone">
              {pos.code}
            </span>
            {spot ? (
              <span key={`${spot.playerId}-${spot.seasonLabel}`} className="spot-pop flex flex-col items-center gap-0.5 sm:gap-1">
                {/* The season's own team (from the data, never from the photo) rides on the photo's corner (PlayerPhoto). */}
                <span className="relative" data-court-logo={spot.team ?? ""}>
                  <ResponsivePhoto playerId={spot.playerId} name={spot.name} team={spot.team} season={seasonEnd(spot.seasonLabel)} mobile={36} desktop={116} preferCutout />
                </span>
                {/* Full names wrap (two lines; a third only for an exceptional name) instead of being cut off. A long single
                    word (Abdur-Rahim, Antetokounmpo) steps the phone size down slightly so it fits without breaking mid-word. */}
                <span className={`line-clamp-3 max-w-full [overflow-wrap:anywhere] font-semibold leading-[1.15] sm:text-[11px] ${nameSize(spot.name)}`} data-spot-name>{displayName(spot.name)}</span>
                {/* Same line, same height: the season text is swapped for a status while loading. */}
                <span className={`tabular text-[10px] leading-none ${spot.updating || isLoading ? "font-semibold text-court-orange-bright" : "text-stone-light"}`}>
                  {spot.updating ? "Updating\u2026" : isLoading ? "Loading\u2026" : <>{spot.team ? <TeamLogo abbrev={spot.team} season={seasonEnd(spot.seasonLabel)} size={10} phoneGrow={false} className="mr-0.5 align-[-1px]" /> : null}{spot.seasonLabel}</>}
                </span>
                {spot.smallSample && (
                  <span className="whitespace-nowrap rounded-full border border-court-orange/50 bg-court-orange/10 px-1 py-0.5 text-[8px] font-medium leading-none text-court-orange-bright min-[420px]:px-1.5 min-[420px]:text-[9px]">
                    {SMALL_SAMPLE_LABEL}
                  </span>
                )}
                {/* Floating tags (like the position chip) so they never change the card's size. */}
                {(isMovingSource || isTarget) && (
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-court-orange px-1.5 py-0.5 text-[9px] font-semibold leading-none text-[#14100a]">
                    {isMovingSource ? "Moving" : "Swap"}
                  </span>
                )}
              </span>
            ) : (
              <span key="empty" className="spot-pop flex flex-col items-center gap-0.5">
                <span className="font-display text-2xl leading-none" aria-hidden="true">{pos.code}</span>
                <span className="text-[10px] leading-none">{isTarget ? "Move here" : isLoading ? "Loading…" : <><span aria-hidden="true">+ </span>Add player</>}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Length of the longest word in a name (hyphenated parts count as one word: they shouldn't split). */
export function longestWord(name: string): number {
  return Math.max(0, ...name.split(/\s+/).map((w) => w.length));
}

/** Hyphenated surnames that fit on a line are kept together (Abdur-Rahim, Luwawu-Cabarrot); longer ones may break at
 * their hyphen (Gilgeous-/Alexander) rather than mid-word. */
export function displayName(name: string): string {
  return name.split(" ").map((w) => (w.length <= 15 ? w.replace(/-/g, "\u2011") : w)).join(" ");
}

/** Longest piece of the name that can't break across lines. */
function longestChunk(name: string): number {
  return Math.max(0, ...name.split(/\s+/).map((w) => (w.length <= 15 ? w.length : Math.max(...w.split("-").map((p) => p.length + 1)))));
}

/** Phone name size: 10px, stepping down for a long unbreakable word so it fits whole (the card keeps its width). */
export function nameSize(name: string): string {
  const w = longestChunk(name);
  if (w >= 14) return "text-[8px] tracking-tight min-[420px]:text-[9.5px] min-[420px]:tracking-normal";
  if (w >= 13) return "text-[8.5px] tracking-tight min-[420px]:text-[10px] min-[420px]:tracking-normal";
  if (w >= 10) return "text-[9px] min-[420px]:text-[10px]";
  return "text-[10px]";
}

/**
 * Horizontal position of a spot. On the narrowest courts the percentage layout would let the two bigs' cards touch and
 * the wings' cards hang past the sidelines, so those four are kept at least a card-width apart and inside the court.
 */
export function spotLeft(code: string, x: number): string {
  if (code === "C") return `min(${x}%, calc(50% - 42px))`;
  if (code === "PF") return `max(${x}%, calc(50% + 42px))`;
  if (code === "SF") return `max(${x}%, 40px)`;
  if (code === "SG") return `min(${x}%, calc(100% - 40px))`;
  return `${x}%`;
}

/** Vertical position: on short (narrow) courts the wings drop just below the bigs so their cards never overlap. */
export function spotTop(code: string, y: number): string {
  if (code === "SF" || code === "SG") return `max(${y}%, calc(22% + 94px))`;
  return `${y}%`;
}
