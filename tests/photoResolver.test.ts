import { afterEach, describe, expect, it, vi } from "vitest";

const files: Record<string, unknown> = {
  "/photos/nba_ids.json": { map: { bryanko01: "977", oldguy01: "123" } },
  "/photos/nba_headshots.json": { ids: [977, 1629029] },
  "/photos/historical_headshots.json": { espn: { espnguy01: 2755 }, bbref: ["oldguy01", "espnguy01"] },
  "/data/photo_manifest.json": {},
};

async function load(fail = false) {
  vi.resetModules();
  vi.stubGlobal("fetch", vi.fn(async (u: string) => (fail ? Promise.reject(new Error("offline")) : { ok: u in files, json: async () => files[u] })));
  return import("../lib/photoManifest");
}

afterEach(() => vi.unstubAllGlobals());

describe("resolvePhoto", () => {
  it("prefers the verified NBA headshot, sized by the box", async () => {
    const m = await load();
    expect((await m.resolvePhoto("bryanko01", 64)).candidates.map((c) => c.src)).toEqual(["https://cdn.nba.com/headshots/nba/latest/260x190/977.png"]);
    expect((await m.resolvePhoto("nba-1629029", 176)).candidates[0].src).toContain("/1040x760/1629029.png");
  });
  it("skips an unverified NBA id (the CDN would return its silhouette) and falls to Basketball-Reference", async () => {
    const m = await load();
    const c = (await m.resolvePhoto("oldguy01", 64)).candidates;
    expect(c.map((x) => x.source)).toEqual(["bbref"]);
    expect(c[0].src).toBe("https://www.basketball-reference.com/req/202106291/images/headshots/oldguy01.jpg");
  });
  it("orders ESPN before Basketball-Reference", async () => {
    const m = await load();
    expect((await m.resolvePhoto("espnguy01", 64)).candidates.map((x) => x.source)).toEqual(["espn", "bbref"]);
  });
  it("unknown players and an offline index give no candidates (fallback tile)", async () => {
    expect((await (await load()).resolvePhoto("nobody99", 64)).candidates).toEqual([]);
    expect((await (await load()).resolvePhoto("nba-99999999", 64)).candidates).toEqual([]);
    expect((await (await load(true)).resolvePhoto("bryanko01", 64)).candidates).toEqual([]);
  });
});
