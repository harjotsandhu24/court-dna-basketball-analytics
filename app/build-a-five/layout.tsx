import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Build a Five — COURT DNA",
  description: "Pick five NBA players from any season and see how they'd fit together.",
  openGraph: { title: "Build a Five — COURT DNA", description: "Pick five NBA players from any season and see how they'd fit together." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
