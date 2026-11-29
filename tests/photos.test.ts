import { describe, expect, it } from "vitest";
import ids from "../public/photos/nba_ids.json";
import shots from "../public/photos/nba_headshots.json";
import { nbaHeadshotUrl, nbaIdFromKey, wikimediaUrl, type PhotoEntry } from "../lib/photoManifest";
import { last10Record, type TeamForm } from "../lib/live/derive";

const map = (ids as { map: Record<string, string> }).map;

describe("headshot resolver", () => {
  it("maps keys exactly, never by name", () => {
    expect(nbaIdFromKey("nba-1629029", map)).toBe(1629029);
    expect(nbaIdFromKey("bryanko01", map)).toBe(977);
    expect(nbaIdFromKey("Kobe Bryant", map)).toBeNull();
    expect(nbaIdFromKey("nba-12a", map)).toBeNull();
    expect(nbaIdFromKey("nosuchid99", map)).toBeNull();
  });
  it("the id map is one-to-one", () => {
    const vals = Object.values(map);
    expect(new Set(vals).size).toBe(vals.length);
  });
  it("verified list excludes the CDN silhouette and has known players", () => {
    const s = shots as { placeholder_sha1_prefix: string; ids: number[] };
    expect(s.placeholder_sha1_prefix).toBe("cc415afba014");
    expect(s.ids).toContain(977);
    expect(s.ids).toContain(1629029);
  });
  it("builds CDN urls by size", () => {
    expect(nbaHeadshotUrl(977, false)).toBe("https://cdn.nba.com/headshots/nba/latest/260x190/977.png");
    expect(nbaHeadshotUrl(977, true)).toBe("https://cdn.nba.com/headshots/nba/latest/1040x760/977.png");
  });
  it("Wikimedia uses standard widths only", () => {
    const e = { verification_status: "usable", thumbnail_url: "https://upload.wikimedia.org/a/400px-X.jpg" } as PhotoEntry;
    expect(wikimediaUrl(e, 56)).toContain("/250px-");
    expect(wikimediaUrl(e, 160)).toContain("/330px-");
    expect(wikimediaUrl(e, 176)).toContain("/500px-");
    expect(wikimediaUrl({ ...e, verification_status: "ambiguous" }, 56)).toBeNull();
  });
});

describe("last-10 record", () => {
  const f = (wins: boolean[]) => ({ last10: wins.map((win) => ({ win })) }) as unknown as TeamForm;
  it("counts wins and losses", () => {
    expect(last10Record(f([true, false, true, true, false, true, true, false, true, true]))).toBe("7–3");
    expect(last10Record(f([]))).toBe("—");
    expect(last10Record(f([false, false]))).toBe("0–2");
  });
});
