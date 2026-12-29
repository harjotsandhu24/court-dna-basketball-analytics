import type { NextConfig } from "next";

// Same rule as lib/live/snapshot.ts liveConfig(): production is off unless LIVE_DATA_PROVIDER is set explicitly.
const explicit = process.env.LIVE_DATA_PROVIDER?.trim().toLowerCase();
const liveEnabled = (explicit || (process.env.VERCEL_ENV === "production" ? "off" : "llimllib")) === "llimllib";
// Historical team logos (SportsLogos.net copies, no licence granted; owner, Dec 29): on unless HISTORICAL_LOGOS=off.
// Off, older eras show the team-colour field and team code; current-franchise logos from the NBA's CDN are unaffected.
const historicalLogos = process.env.HISTORICAL_LOGOS?.trim().toLowerCase() !== "off";

const nextConfig: NextConfig = {
  // Lets client-rendered historical pages hide links to current-season pages when those are turned off.
  env: { NEXT_PUBLIC_LIVE_ENABLED: liveEnabled ? "1" : "0", NEXT_PUBLIC_HISTORICAL_LOGOS: historicalLogos ? "1" : "0" },
};

export default nextConfig;
