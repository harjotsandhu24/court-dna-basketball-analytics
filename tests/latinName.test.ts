import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { latinHomoglyphs } from "@/lib/latinName";
import { searchPlayers } from "@/lib/dataLoader";
import { historicalLink, normalizeName } from "@/lib/live/identity";
import type { PlayersIndex } from "@/lib/types";

// Dec 2026: the historical data spelled Egor Dëmin with a Cyrillic "ё", which broke search for "Demin", the display
// font, and the identity check that links his current season to his history.
describe("mixed-script names", () => {
  it("maps a Cyrillic look-alike inside a Latin name to Latin, keeping the accent", () => {
    expect(latinHomoglyphs("Egor Dёmin")).toBe("Egor Dëmin");
    expect(latinHomoglyphs("Egor Dёmin").codePointAt(6)).toBe(0x00eb);
  });
  it("leaves genuine accents and all-Cyrillic names alone", () => {
    for (const n of ["Luka Dončić", "Nikola Jokić", "Kristaps Porziņģis", "Alperen Şengün", "D'Angelo Russell", "Shai Gilgeous-Alexander"]) expect(latinHomoglyphs(n)).toBe(n);
    expect(latinHomoglyphs("Егор Дёмин")).toBe("Егор Дёмин");
  });
  it("search finds him by 'Demin', 'Dëmin' and even a stray Cyrillic spelling, all as the same player", () => {
    const idx = { demineg01: { name: "Egor Dëmin", seasons: [2026], qualified_seasons: [2026], latest_team: "BRK" }, doncilu01: { name: "Luka Dončić", seasons: [2026], qualified_seasons: [2026], latest_team: "LAL" } } as PlayersIndex;
    for (const q of ["Demin", "Dëmin", "egor demin", "Dёmin"]) expect(searchPlayers(idx, q)[0]?.id).toBe("demineg01");
    const stray = { demineg01: { ...idx.demineg01, name: "Egor Dёmin" } } as PlayersIndex;
    expect(searchPlayers(stray, "Demin")[0]?.id).toBe("demineg01");
    expect(searchPlayers(idx, "Doncic")[0]?.id).toBe("doncilu01");
  });
  it("the identity check treats the Latin and Cyrillic spellings as the same name", () => {
    expect(normalizeName("Egor Dëmin")).toBe(normalizeName("Egor Dёmin"));
    expect(historicalLink("1642856", "Egor Dëmin").status).toBe("linked");
  });
  it("no player name anywhere in the data mixes scripts", () => {
    for (const f of ["public/data/players_index.json", "lib/live/data/historical-bridge.json", "lib/gameMatch/pool.json"]) {
      const s = readFileSync(f, "utf8");
      expect(/\\u04[0-9a-fA-F]{2}|[Ѐ-ӿ]/.test(s), f).toBe(false);
    }
  });
});
