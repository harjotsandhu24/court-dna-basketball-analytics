import { describe, expect, it } from "vitest";
import { displayName, nameSize, spotLeft, spotTop } from "../components/LineupCourt";

describe("Build a Five court: full names, no overlaps (Dec 2026)", () => {
  it("keeps short hyphenated surnames together and lets long ones break at the hyphen", () => {
    expect(displayName("Shareef Abdur-Rahim")).toBe("Shareef Abdur‑Rahim");
    expect(displayName("Timothé Luwawu-Cabarrot")).toBe("Timothé Luwawu‑Cabarrot");
    expect(displayName("Shai Gilgeous-Alexander")).toBe("Shai Gilgeous-Alexander"); // 18 chars: may break after the hyphen
    expect(displayName("Jason Kidd")).toBe("Jason Kidd");
  });
  it("steps the phone font down only for long unbreakable words", () => {
    expect(nameSize("Jason Kidd")).toBe("text-[10px]");
    expect(nameSize("Shareef Abdur-Rahim")).toMatch(/^text-\[9px\]/);
    expect(nameSize("Giannis Antetokounmpo")).toMatch(/^text-\[8.5px\]/);
    expect(nameSize("Timothé Luwawu-Cabarrot")).toMatch(/^text-\[8px\]/);
  });
  it("keeps the bigs a card apart and the wings inside and below them on narrow courts", () => {
    expect(spotLeft("C", 38)).toBe("min(38%, calc(50% - 42px))");
    expect(spotLeft("PF", 62)).toBe("max(62%, calc(50% + 42px))");
    expect(spotLeft("PG", 50)).toBe("50%");
    expect(spotTop("SF", 50)).toBe("max(50%, calc(22% + 94px))");
    expect(spotTop("C", 22)).toBe("22%");
  });
});
