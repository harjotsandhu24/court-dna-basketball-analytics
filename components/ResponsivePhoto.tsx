import PlayerPhoto from "./PlayerPhoto";

/** A player photo or fallback tile at one size on phones and another from 1024px, without a second image. */
export default function ResponsivePhoto({ playerId, name, team, mobile, desktop, priority = false, decorative = true, shape = "square", rounded = "lg", bare = false, preferCutout = false, framed = false, onKind, season, teamId, logoSide, fluid = false, fluidMax, className = "" }: { fluid?: boolean; fluidMax?: number; className?: string; logoSide?: "left" | "right"; season?: number | "current" | null; teamId?: string | null; playerId: string; name: string; team?: string | null; mobile: number; desktop: number; priority?: boolean; decorative?: boolean; current?: boolean; shape?: "square" | "wide"; rounded?: "full" | "lg"; bare?: boolean; preferCutout?: boolean; framed?: boolean; onKind?: (k: "cutout" | "portrait" | "tile") => void }) {
  return (
    <div className={`photo-resp${shape === "wide" ? " wide" : ""}${fluid ? " fluid" : ""}${className ? ` ${className}` : ""}`} style={{ "--m": `${mobile}px`, "--d": `${desktop}px`, ...(fluidMax ? { "--mf": `${fluidMax}px` } : {}) } as React.CSSProperties}>
      <PlayerPhoto playerId={playerId} name={name} team={team} size={desktop} rounded={rounded} priority={priority} decorative={decorative} shape={shape} bare={bare} preferCutout={preferCutout} framed={framed} onKind={onKind} season={season} teamId={teamId} logoSide={logoSide} />
    </div>
  );
}
