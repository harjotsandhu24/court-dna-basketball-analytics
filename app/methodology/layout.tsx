import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How COURT DNA works",
  description: "How Style Match, playing-style ranks and shot profiles are calculated, in plain English first and full detail after.",
  openGraph: { title: "How COURT DNA works", description: "How Style Match, playing-style ranks and shot profiles are calculated, in plain English first and full detail after." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
