import type { Metadata } from "next";
import index from "@/public/data/players_index.json";

type Entry = { name: string; seasons: number[] };
const IDX = index as unknown as Record<string, Entry>;
type Params = Promise<{ playerId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { playerId } = await params;
  const e = IDX[playerId];
  if (!e) return { title: "Career — COURT DNA" };
  const title = `${e.name}'s career — COURT DNA`;
  const description = `How ${e.name}'s game changed season by season: scoring, shot locations, passing and defense compared with each season's players.`;
  return { title, description, openGraph: { title, description } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
