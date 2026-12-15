import type { Metadata } from "next";
import { SEASON_RANGE } from "@/lib/config";

export const metadata: Metadata = {
  title: "Shot Profiles — COURT DNA",
  description: `See where NBA players shoot, make and miss: every recorded shot of a player-season on one half court, ${SEASON_RANGE}.`,
  openGraph: { title: "Shot Profiles — COURT DNA", description: "See where NBA players shoot, make and miss." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
