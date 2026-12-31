import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Player Map — COURT DNA",
  description: "Every NBA player-season as a dot, placed by playing style: closer dots usually played more alike.",
  openGraph: { title: "Player Map — COURT DNA", description: "Every NBA player-season as a dot, placed by playing style: closer dots usually played more alike." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
