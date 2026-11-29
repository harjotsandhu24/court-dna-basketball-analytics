import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import MotionProvider from "@/components/MotionProvider";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";
import { liveEnabled } from "@/lib/live/snapshot";

export const metadata: Metadata = {
  // Absolute URLs for share cards. Override with SITE_URL on other deployments.
  metadataBase: new URL(process.env.SITE_URL || "https://courtdna.harjotsandhu.com"),
  title: "COURT DNA — Basketball Player Style Explorer",
  description:
    `Explore how basketball players score, create, defend, and evolve. An interactive analytics experience covering NBA player style, similarity, shot profiles, career evolution, and lineup identity from ${seasonLabel(SEASON_MIN)} through ${seasonLabel(SEASON_MAX)}.`,
  openGraph: {
    title: "COURT DNA — Basketball Player Style Explorer",
    description: "Explore how basketball players score, create, defend, and evolve.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const live = liveEnabled();
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <MotionProvider>
          <a href="#main" className="skip-link">Skip to content</a>
          <Nav live={live} />
          {/* min-height keeps the footer below the first screen while client pages load, so it never jumps (CLS) */}
          <main id="main" tabIndex={-1} className="min-h-[calc(100dvh-4rem)] min-w-0 flex-1 outline-none">{children}</main>
          <Footer live={live} />
        </MotionProvider>
      </body>
    </html>
  );
}
