import { describe, expect, it } from "vitest";
import { CALLOUT_NOTE, CALLOUT_THRESHOLD, careerCallouts } from "@/lib/careerCallouts";
import type { PlayerSeasonRecord } from "@/lib/types";

type S = Pick<PlayerSeasonRecord, "season_label" | "traits"> & Partial<Pick<PlayerSeasonRecord, "qualified">>;
const mk = (label: string, traits: Record<string, number | null>) => ({ season_label: label, traits } as unknown as S);

describe("career callouts", () => {
  it("writes a line for a real, sustained change, as plain shares of the league averaged at both ends", () => {
    const out = careerCallouts([mk("2003-04", { Scoring: 40 }), mk("2004-05", { Scoring: 44 }), mk("2008-09", { Scoring: 78 }), mk("2009-10", { Scoring: 82 })]);
    expect(out).toHaveLength(1);
    expect(out[0]).toBe("Scoring rose: ahead of 42% of eligible players on average in 2003-04 to 2004-05, 80% in 2008-09 to 2009-10");
  });
  it("never reads a missing value as 0: no false rise, no false fall", () => {
    // Without the fix, null -> 0 would read "Rebounding fell 70 percentile points".
    expect(careerCallouts([mk("2003-04", { Rebounding: 70 }), mk("2004-05", { Rebounding: null }), mk("2005-06", { Rebounding: 68 })])).toEqual([]);
    expect(careerCallouts([mk("2003-04", { Rebounding: null }), mk("2004-05", { Rebounding: 70 })])).toEqual([]);
  });
  it("uses only the seasons that actually have the value", () => {
    const out = careerCallouts([mk("2001-02", { Scoring: null }), mk("2002-03", { Scoring: 30 }), mk("2003-04", { Scoring: 32 }), mk("2004-05", { Scoring: null }), mk("2005-06", { Scoring: 60 }), mk("2006-07", { Scoring: 62 })]);
    expect(out[0]).toMatch(/Scoring rose: ahead of 31% of eligible players on average in 2002-03 to 2003-04, 61% in 2005-06 to 2006-07/);
  });
  it("preserves a real zero", () => {
    const out = careerCallouts([mk("2001-02", { Rebounding: 50 }), mk("2002-03", { Rebounding: 48 }), mk("2003-04", { Rebounding: 0 }), mk("2004-05", { Rebounding: 2 })]);
    expect(out[0]).toMatch(/Rebounding fell: ahead of 49% of eligible players on average in 2001-02 to 2002-03, 1% in 2003-04 to 2004-05/);
  });
  // Owner, Dec 30 audit: 43% of callouts rested on a small-sample season and 13% hid a reversal.
  it("never compares against a small-sample season", () => {
    const q = (label: string, v: number, qualified = true) => ({ ...mk(label, { Scoring: v }), qualified }) as unknown as S;
    // the 90th-percentile 12-game season is a reference placement: no "Scoring fell"
    expect(careerCallouts([q("2001-02", 90, false), q("2002-03", 50), q("2003-04", 52), q("2004-05", 49), q("2005-06", 51)])).toEqual([]);
  });
  it("a one-season spike or a change that didn't hold is not a career change", () => {
    expect(careerCallouts([mk("2001-02", { Scoring: 40 }), mk("2002-03", { Scoring: 42 }), mk("2003-04", { Scoring: 41 }), mk("2004-05", { Scoring: 95 }), mk("2005-06", { Scoring: 38 }), mk("2006-07", { Scoring: 90 })])).toEqual([]);
    // two or three seasons can't separate a change from a fluctuation
    expect(careerCallouts([mk("2001-02", { Scoring: 20 }), mk("2002-03", { Scoring: 80 }), mk("2003-04", { Scoring: 85 })])).toEqual([]);
  });
  it("names a peak he came back from instead of hiding it", () => {
    const out = careerCallouts([mk("2001-02", { Scoring: 30 }), mk("2002-03", { Scoring: 32 }), mk("2003-04", { Scoring: 95 }), mk("2004-05", { Scoring: 60 }), mk("2005-06", { Scoring: 62 })]);
    expect(out[0]).toBe("Scoring rose: ahead of 31% of eligible players on average in 2001-02 to 2002-03, 61% in 2004-05 to 2005-06 (peaking at 95% in 2003-04)");
  });
  it("needs a real change and two seasons", () => {
    expect(careerCallouts([mk("2001-02", { Scoring: 50 })])).toEqual([]);
    expect(careerCallouts([mk("2001-02", { Scoring: 50 }), mk("2002-03", { Scoring: 50 + CALLOUT_THRESHOLD - 1 })])).toEqual([]);
  });
  it("explains that percentile movement is not raw improvement", () => {
    expect(CALLOUT_NOTE).toMatch(/compares him with the league that season/i);
    expect(CALLOUT_NOTE).toMatch(/isn't the same as improving a raw stat/);
    expect(CALLOUT_NOTE).not.toMatch(/percentile/i);
  });
});
