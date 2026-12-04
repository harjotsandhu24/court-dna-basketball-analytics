import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Compare players — COURT DNA",
  description: "See how two NBA player-seasons are alike or different: Style Match score, playing style and shot profile.",
  openGraph: { title: "Compare players — COURT DNA", description: "See how two NBA player-seasons are alike or different: Style Match score, playing style and shot profile." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
