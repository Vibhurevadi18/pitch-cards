import { describe, expect, it } from "vitest";
import { ROSTER, ICONS } from "./roster";
import { NATIONS } from "./clubs";
import { NATION_CODES, flagUrl } from "./nationCodes";

const nations = new Set(
  `${ROSTER}\n${ICONS}`.trim().split("\n").filter((l) => l.includes("|")).map((l) => l.split("|")[2].trim()),
);

describe("nation flags", () => {
  it("has a flagcdn code for every nation in the roster", () => {
    const missing = [...nations].filter((n) => !NATION_CODES[n]);
    expect(missing).toEqual([]);
  });
  it("has a stripe fallback for every nation in the roster", () => {
    expect([...nations].filter((n) => !NATIONS[n])).toEqual([]);
  });
  it("uses valid-looking codes and builds urls", () => {
    for (const c of Object.values(NATION_CODES)) expect(c).toMatch(/^([a-z]{2}|gb-(eng|sct|wls|nir))$/);
    expect(flagUrl("England")).toBe("https://flagcdn.com/w160/gb-eng.png");
    expect(flagUrl("Atlantis")).toBeNull();
  });
});
