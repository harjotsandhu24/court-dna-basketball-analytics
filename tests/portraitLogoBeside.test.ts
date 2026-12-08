import { describe, expect, it } from "vitest";
import { logoBehindSide, logoVisibleShare, NBA_FACE } from "@/lib/portraitLogo";

// Owner's decision (Dec 8 2026): on wider screens a larger, recognizable logo sits behind the portrait on the side away
// from the text, visible around the head and shoulders.
describe("team logo behind the portrait, to one side", () => {
  const frames: Array<[string, number, number, number]> = [
    ["wide headshot 1040x760", 1040 / 760, NBA_FACE.height, NBA_FACE.top],
    ["square", 1, NBA_FACE.height, NBA_FACE.top],
    ["framed 2:3 portrait card", 2 / 3, 0.26, 0.2],
  ];
  for (const [name, a, fh, ft] of frames) {
    for (const side of ["left", "right"] as const) {
      it(`${name}, ${side}: large, anchored to that side, mostly visible beside the head, above the waist`, () => {
        const b = logoBehindSide(a, fh, ft, side);
        expect(b[side]).toBe(2);
        expect(b.width).toBeGreaterThanOrEqual(30);                 // recognizable: at least 30% of the frame's width
        expect(logoVisibleShare(a, fh, b)).toBeGreaterThanOrEqual(0.5);
        expect(b.top + b.height).toBeLessThanOrEqual(72);
      });
    }
  }
});

// DNA Daily's story photo draws its logo separately (TeamWatermark); it must sit where PlayerPhoto would put it, and
// the frame must keep the headshot's own 1040x760 shape so the shoulders are not trimmed (Scottie Barnes, Dec 2026).
import { readFileSync } from "node:fs";
describe("DNA Daily story portrait", () => {
  const src = readFileSync("components/live/DailyEdition.tsx", "utf8");
  it("uses the headshot's own proportions", () => expect(src).toContain("aspect-[1040/760] max-h-full"));
  it("places the logo like logoBehindSide does for that frame", () => {
    const b = logoBehindSide(1040 / 760, NBA_FACE.height, NBA_FACE.top, "left");
    expect(src).toContain(`left-[${b.left}%] top-[${b.top}%] aspect-square w-[${b.width}%]`);
  });
});
