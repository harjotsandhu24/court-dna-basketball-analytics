import PlayerPhoto from "./PlayerPhoto";

/** A player photo or fallback tile at one size on phones and another from 1024px, without a second image. */
export default function ResponsivePhoto({ playerId, name, team, mobile, desktop, priority = false, decorative = true, current = false }: { playerId: string; name: string; team?: string | null; mobile: number; desktop: number; priority?: boolean; decorative?: boolean; current?: boolean }) {
  return (
    <div className="photo-resp" style={{ "--m": `${mobile}px`, "--d": `${desktop}px` } as React.CSSProperties}>
      <PlayerPhoto playerId={playerId} name={name} team={team} size={desktop} rounded="lg" priority={priority} decorative={decorative} current={current} />
    </div>
  );
}
