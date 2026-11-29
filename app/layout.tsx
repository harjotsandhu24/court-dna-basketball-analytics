import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import MotionProvider from "@/components/MotionProvider";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";

export const metadata: Metadata = {
  title: "COURT DNA — Basketball Player Style Explorer",
  description:
    `Explore how basketball players score, create, defend, and evolve. An interactive analytics experience covering NBA player style, similarity, shot profiles, career evolution, and lineup identity from ${seasonLabel(SEASON_MIN)} through ${seasonLabel(SEASON_MAX)}.`,
  openGraph: {
    title: "COURT DNA — Basketball Player Style Explorer",
    description: "Explore how basketball players score, create, defend, and evolve.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <MotionProvider>
          <a href="#main" className="skip-link">Skip to content</a>
          <Nav />
          {/* min-height keeps the footer below the first screen while client pages load, so it never jumps (CLS) */}
          <main id="main" tabIndex={-1} className="min-h-[calc(100dvh-4rem)] flex-1 outline-none">{children}</main>
          <Footer />
        </MotionProvider>
      </body>
    </html>
  );
}
