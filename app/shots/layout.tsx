import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shot Profiles — COURT DNA",
  description: "See where NBA players shoot, make and miss: every recorded shot of a player-season on one half court, 1996-97 to 2025-26.",
  openGraph: { title: "Shot Profiles — COURT DNA", description: "See where NBA players shoot, make and miss." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
