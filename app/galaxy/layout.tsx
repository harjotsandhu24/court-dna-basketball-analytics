import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Player Map — COURT DNA",
  description: "Every NBA player-season as a dot: the closer two dots are, the more alike they played.",
  openGraph: { title: "Player Map — COURT DNA", description: "Every NBA player-season as a dot: the closer two dots are, the more alike they played." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
