import { describe, expect, it } from "vitest";
import { CAREERS, isRight } from "./careers";

describe("careers", () => {
  it("every line parses into clubs with years", () => {
    expect(CAREERS.length).toBeGreaterThan(50);
    for (const c of CAREERS) { expect(c.spells.length).toBeGreaterThan(0); for (const s of c.spells) expect(s.club).not.toMatch(/\d{4}/); }
    expect(new Set(CAREERS.map((c) => c.name)).size).toBe(CAREERS.length);
  });
  it("accepts full names and surnames, ignoring accents and case", () => {
    const mbappe = CAREERS.find((c) => c.name === "Kylian Mbappé")!, vvd = CAREERS.find((c) => c.name === "Virgil van Dijk")!;
    expect(isRight("kylian mbappe", mbappe)).toBe(true);
    expect(isRight("Mbappe", mbappe)).toBe(true);
    expect(isRight("van dijk", vvd)).toBe(true);
    expect(isRight("Kylian", mbappe)).toBe(false);
    expect(isRight("", mbappe)).toBe(false);
  });
});

import { hiddenLetters, maskName, suggest } from "./careers";
describe("quiz helpers", () => {
  it("suggests by any word, start-of-name first, capped", () => {
    const names = ["Alexander Isak", "Isaac Hayden", "Kylian Mbappé", "Isco"];
    expect(suggest("is", names)).toEqual(["Isaac Hayden", "Isco", "Alexander Isak"]);
    expect(suggest("mbap", names)).toEqual(["Kylian Mbappé"]);
    expect(suggest("i", names)).toEqual([]);
    expect(suggest("is", names, 1)).toHaveLength(1);
  });
  it("masks letters and can reveal initials", () => {
    expect(maskName("N'Golo Kanté", false)).toBe("■'■■■■ ■■■■■");
    expect(maskName("N'Golo Kanté", true)).toBe("N'G■■■ K■■■■");
    expect(maskName("Rodri", false, [2])).toBe("■■D■■");
    expect(hiddenLetters("Rodri", true, [2])).toEqual([1, 3, 4]);
  });
});
