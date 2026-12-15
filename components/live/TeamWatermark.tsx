"use client";

import { useState } from "react";
import { teamLogo } from "@/lib/teamLogos";

/** The featured story's large, faint team logo behind the portrait. Renders nothing without an era-correct logo, or if it fails to load. */
export default function TeamWatermark({ teamId, abbrev, className = "" }: { teamId: string | null; abbrev: string; className?: string }) {
  const src = teamLogo({ teamId, abbrev });
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <span className={`story-watermark ${className}`} aria-hidden="true" data-watermark={abbrev}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" decoding="async" onError={() => setFailed(true)} ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setFailed(true); }} />
    </span>
  );
}
