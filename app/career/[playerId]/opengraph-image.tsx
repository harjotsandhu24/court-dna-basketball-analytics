import index from "@/public/data/players_index.json";
import { seasonLabel } from "@/lib/config";
import { ogCard, OG_SIZE } from "@/lib/ogCard";

// Cached once per address (Jan 2027, Vercel Hobby budget): the card only depends on the static player index.
export const dynamic = "force-static";
export const revalidate = false;
export function generateStaticParams() {
  return [];
}
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A player's career on COURT DNA";
const IDX = index as unknown as Record<string, { name: string; seasons: number[] }>;

export default async function Image({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId } = await params;
  const e = IDX[playerId];
  return e ? ogCard(e.name, `How his game changed, ${seasonLabel(Math.min(...e.seasons))} to ${seasonLabel(Math.max(...e.seasons))}`) : ogCard("COURT DNA", "Compare NBA players by how they play");
}
