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
