import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { liveConfig } from "@/lib/live/snapshot";

/** Methodology with current-season data off hides only the current-season method (Dec 14); on, it's unchanged. */
const ORIGINAL = process.env.NEXT_PUBLIC_LIVE_ENABLED;
afterEach(() => { process.env.NEXT_PUBLIC_LIVE_ENABLED = ORIGINAL; vi.resetModules(); });

async function render(flag: "0" | "1"): Promise<string> {
  process.env.NEXT_PUBLIC_LIVE_ENABLED = flag;
  vi.resetModules();
  const { default: Page } = await import("@/app/methodology/page");
  return renderToStaticMarkup(createElement(Page));
}
const ids = (h: string) => new Set([...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const anchors = (h: string) => [...h.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
const HISTORICAL = ["data-source", "canonical", "thresholds", "features", "similarity", "explain", "traits", "career-baseline",
  "playing-style", "shooting-profile", "player-map", "lineup-scores", "simulate", "limitations"];

describe("Methodology and current-season data", () => {
  it("off: no current-season section, contents entry, Daily DNA Match or Pregame section, or DNA Daily reference", async () => {
    const h = await render("0");
    expect(ids(h).has("current-season")).toBe(false);
    expect(ids(h).has("daily-dna-match")).toBe(false);
    expect(ids(h).has("pregame-trends")).toBe(false);
    expect(h).not.toMatch(/DNA Daily|Daily DNA Match|Game DNA|Player Evolution|Pregame/);
    expect(h).toContain("The score itself is unchanged.</p>");
  });

  it("off: every historical section stays and every contents link has a target", async () => {
    const h = await render("0");
    for (const id of HISTORICAL) expect(ids(h).has(id), id).toBe(true);
    for (const a of anchors(h)) expect(ids(h).has(a), a).toBe(true);
  });

  it("on: the current-season method, Daily DNA Match, Pregame and the Compare reference are all present", async () => {
    const h = await render("1");
    for (const id of ["current-season", "daily-dna-match", "pregame-trends", ...HISTORICAL]) expect(ids(h).has(id), id).toBe(true);
    for (const a of anchors(h)) expect(ids(h).has(a), a).toBe(true);
    expect(h).toContain("The score itself is unchanged. It is a different measure from DNA Daily’s game match (below), which ranks a single game against past seasons.");
  });
});

describe("LIVE_DATA_PROVIDER=off safeguard", () => {
  it("turns current-season data off whatever VERCEL_ENV says, including missing or unexpected values", () => {
    for (const VERCEL_ENV of [undefined, "", "production", "preview", "development", "staging", "Production"]) {
      for (const LIVE_DATA_PROVIDER of ["off", "OFF", " off "]) {
        expect(liveConfig({ VERCEL_ENV, LIVE_DATA_PROVIDER }).provider, `${VERCEL_ENV}/${LIVE_DATA_PROVIDER}`).toBe("off");
      }
    }
  });
});
