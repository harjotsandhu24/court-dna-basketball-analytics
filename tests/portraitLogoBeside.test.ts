import { describe, expect, it } from "vitest";
import { logoBesideHead, NBA_FACE } from "@/lib/portraitLogo";

// The head (face box widened for hair) must never overlap the logo box, for every frame the site draws.
function clear(aspect: number, fh: number, ft: number, side: "left" | "right") {
  const b = logoBesideHead(aspect, fh, ft, side);
  const head = (fh * 0.78 * 1.2) / aspect;           // a slightly tighter head than the placement assumes
  const headL = 50 - (head * 100) / 2, headR = 50 + (head * 100) / 2;
  const l = side === "left" ? b.left! : 100 - b.right! - b.width;
  return { b, gap: side === "left" ? headL - (l + b.width) : l - headR };
}

describe("team logo beside the head", () => {
  const frames: Array<[string, number, number, number]> = [
    ["wide headshot 1040x760", 1040 / 760, NBA_FACE.height, NBA_FACE.top],
    ["square", 1, NBA_FACE.height, NBA_FACE.top],
    ["framed 2:3 portrait card", 2 / 3, 0.26, 0.2],
    ["story column", 0.9, NBA_FACE.height, NBA_FACE.top],
  ];
  for (const [name, a, fh, ft] of frames) {
    for (const side of ["left", "right"] as const) {
      it(`${name}, ${side}: clear of the head, inside the frame, visible size`, () => {
        const { b, gap } = clear(a, fh, ft, side);
        expect(gap).toBeGreaterThan(0);
        expect(b.width).toBeGreaterThan(10);
        expect(b.top + b.height).toBeLessThan(70);
        expect((b.left ?? b.right)!).toBeGreaterThanOrEqual(2);
      });
    }
  }
});
