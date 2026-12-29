import type { Metadata } from "next";
import CareerIndex from "@/components/career/CareerIndex";
import { SEASON_RANGE } from "@/lib/config";

export const metadata: Metadata = {
  title: "Career Explorer — COURT DNA",
  description: `Pick any player from ${SEASON_RANGE} and follow how his game changed, season by season.`,
  openGraph: { title: "Career Explorer — COURT DNA", description: `Pick any player from ${SEASON_RANGE} and follow how his game changed, season by season.` },
};

export default function CareerIndexPage() {
  return <CareerIndex />;
}
