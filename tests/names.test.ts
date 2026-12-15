import { describe, expect, it } from "vitest";
import { initials, surname } from "@/lib/names";
import { surname as modelSurname } from "@/lib/gameMatch/model";
import { shortNames } from "@/lib/explain";

/** Owner's iPhone review (Dec 11): Game DNA's player selector showed Kelly Oubre Jr. as "Jr.". */
describe("player name display", () => {
  it("drops generational suffixes", () => {
    for (const [full, last] of [["Kelly Oubre Jr.", "Oubre"], ["Jaren Jackson Jr.", "Jackson"], ["Gary Trent Jr", "Trent"], ["Tim Hardaway Jr.", "Hardaway"], ["Marvin Bagley III", "Bagley"], ["Robert Williams III", "Williams"], ["Glen Rice Sr.", "Rice"], ["Otto Porter Jr.", "Porter"], ["Wendell Carter Jr.", "Carter"], ["Larry Nance Jr.", "Nance"]]) expect(surname(full), full).toBe(last);
  });
  it("keeps compound and particle surnames whole", () => {
    for (const [full, last] of [["Shai Gilgeous-Alexander", "Gilgeous-Alexander"], ["Nickeil Alexander-Walker", "Alexander-Walker"], ["Karl-Anthony Towns", "Towns"], ["Nick Van Exel", "Van Exel"], ["Keith Van Horn", "Van Horn"], ["Luc Mbah a Moute", "Mbah a Moute"], ["Alperen Şengün", "Şengün"], ["De'Aaron Fox", "Fox"], ["T.J. McConnell", "McConnell"]]) expect(surname(full), full).toBe(last);
  });
  it("handles single names and stray spaces", () => {
    expect(surname("Nenê")).toBe("Nenê");
    expect(surname("  Kelly   Oubre  Jr.  ")).toBe("Oubre");
  });
  it("never returns the suffix alone, for every Dec 10 Game DNA name", () => {
    for (const n of ["Aaron Nesmith", "Kelly Oubre Jr.", "Ivica Zubac", "Andrew Nembhard", "Pascal Siakam", "Tyrese Haliburton", "Obi Toppin", "Jay Huff", "T.J. McConnell", "Jalen Slawson", "Kyshawn George", "AJ Dybantsa", "Trae Young", "Anthony Davis", "Alex Sarr", "Bilal Coulibaly", "Tre Johnson", "Khris Middleton", "Will Riley"]) expect(surname(n)).not.toMatch(/^(jr|sr|ii|iii|iv|v)\.?$/i);
  });
  it("the match explanations use the same helper", () => {
    expect(modelSurname("Derrick Jones Jr.")).toBe("Jones");
    expect(modelSurname("Nick Van Exel")).toBe("Van Exel");
  });
  it("initials use the surname, not the suffix", () => {
    expect(initials("Kelly Oubre Jr.")).toBe("KO");
    expect(initials("Shai Gilgeous-Alexander")).toBe("SG");
    expect(initials("Nenê")).toBe("NE");
  });
  it("comparison short names fall back to the real surname when first names match", () => {
    expect(shortNames("Gary Trent Jr.", "Gary Payton")).toEqual(["Trent", "Payton"]);
  });
});
