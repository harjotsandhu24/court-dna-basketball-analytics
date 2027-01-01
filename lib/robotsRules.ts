/** Helpers for app/robots.ts (kept here: metadata route files may only export the route). */
export const AI_AND_SCRAPER_BOTS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot", "Bytespider", "Amazonbot",
  "Applebot-Extended", "PerplexityBot", "meta-externalagent", "FacebookBot", "Google-Extended", "cohere-ai", "Diffbot",
  "ImagesiftBot", "Omgilibot", "YouBot", "Timpibot", "PetalBot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot",
  "DataForSeoBot", "BLEXBot", "barkrowler", "SeekportBot",
];

/** Current-season prefixes that stay crawlable: game ids (002 regular, 004 playoffs, 005 play-in + two-digit start year) and dates. */
export function currentSeasonAllows(now: Date = new Date()): string[] {
  const start = now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1; // the season that began in October
  const yy = String(start % 100).padStart(2, "0");
  return [`/game/002${yy}`, `/game/004${yy}`, `/game/005${yy}`, `/daily/${start}-1`, `/daily/${start + 1}-`];
}

