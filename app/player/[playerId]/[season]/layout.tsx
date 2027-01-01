import type { Metadata } from "next";
import index from "@/public/data/players_index.json";
import { seasonLabel } from "@/lib/config";

type Entry = { name: string; seasons: number[] };
const IDX = index as unknown as Record<string, Entry>;
type Params = Promise<{ playerId: string; season: string }>;

/**
 * Rendered once per address and then served from the cache (Jan 2027, Vercel Hobby budget). The page itself is a client
 * component that loads static JSON, so the server-rendered shell never changes between requests; it was rendered on
 * every visit (a function call each time, including every prefetch and crawler hit). Cached until the next deployment.
 */
export const dynamic = "force-static";
export const revalidate = false;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { playerId, season } = await params;
  const e = IDX[playerId];
  const s = Number(season);
  if (!e || !e.seasons.includes(s)) return { title: "Player — COURT DNA" };
  const title = `${e.name}, ${seasonLabel(s)} — COURT DNA`;
  const description = `${e.name}'s ${seasonLabel(s)} playing style: how he scored, where he shot from and who from NBA history played most like him.`;
  return { title, description, openGraph: { title, description } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
