import type { MetadataRoute } from "next";
import { AI_AND_SCRAPER_BOTS, currentSeasonAllows } from "@/lib/robotsRules";

/**
 * Crawling rules (Jan 2027, Vercel Hobby budget; the account was paused after a two-day traffic spike). COURT DNA has
 * tens of thousands of addresses (every game and date since 1996-97, every player season, query-string variants), and
 * each uncached one costs a server render. Search engines may index the pages people land on; AI training and SEO
 * scrapers are asked to stay out, APIs and QA pages are off limits, query-string variants are not crawled, and archive
 * game and date pages are left to people (the current season's stay crawlable). Well-behaved crawlers follow this;
 * others are a matter for the Vercel firewall.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_AND_SCRAPER_BOTS, disallow: "/" },
      { userAgent: "*", allow: ["/", ...currentSeasonAllows()], disallow: ["/api/", "/qa/", "/*?*", "/game/", "/daily/"], crawlDelay: 10 },
    ],
  };
}
