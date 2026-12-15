"use client";

import { useState } from "react";
import { teamColors } from "@/lib/teamColors";
import { teamLogo } from "@/lib/teamLogos";

/**
 * A team's logo at a fixed size, or its team-color monogram when no era-correct logo exists (see lib/teamLogos.ts) or
 * the image fails. The box is always the same size, so a logo arriving late never moves the layout. Decorative by
 * default: callers write the team abbreviation or name next to it.
 * A server-rendered image can fail before hydration attaches onError, so the ref also checks for an already-failed image.
 */
export default function TeamLogo({ abbrev, teamId, season = null, size = 20, label, className = "", monogram = true, phoneGrow = true }: { abbrev: string | null | undefined; teamId?: string | null; season?: number | null; size?: number; label?: string; className?: string; monogram?: boolean; phoneGrow?: boolean }) {
  const src = teamLogo({ abbrev, teamId, season, use: "badge" });
  const [failed, setFailed] = useState<string | null>(null);
  const ab = (abbrev ?? "").toUpperCase();
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  // Badges beside a team/season line (20px and under) draw at 1.44x on phones (owner, Dec 8 2026; globals.css
  // .team-badge). Opt out where the space is fixed (the lineup court's spots).
  const badge = phoneGrow && size <= 20 ? " team-badge" : "";
  const sizeVar = { ["--logo-size" as string]: `${size}px` };
  if (src && failed !== src) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center${badge} ${className}`} style={{ width: size, height: size, ...sizeVar }} {...a11y} data-team-logo={ab} data-logo-kind="logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setFailed(src)} ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setFailed(src); }} className="h-full w-full object-contain" />
      </span>
    );
  }
  if (!monogram || !ab || /^(\dTM|TOT)$/.test(ab)) return null;
  const [c1, c2] = teamColors(ab);
  const bg = c1 === "#000000" ? "#1b1f27" : c1;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-display leading-none text-white${badge} ${className}`}
      style={{ ...sizeVar, width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.36)), background: `linear-gradient(160deg, ${bg}, color-mix(in srgb, ${bg} 70%, #000))`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c2} 45%, transparent)` }}
      {...a11y}
      data-team-logo={ab}
      data-logo-kind="monogram"
    >
      {size >= 18 ? ab : ""}
    </span>
  );
}
