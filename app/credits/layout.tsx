import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Credits — COURT DNA",
  description: "Data sources and attribution for COURT DNA.",
  openGraph: { title: "Credits — COURT DNA", description: "Data sources and attribution for COURT DNA." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
