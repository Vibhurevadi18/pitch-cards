import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { generateAttrs, faceOf, overallOf } from "./ratings";

describe("rating algorithm", () => {
  it("anchors every player's overall to their level (±1)", () => {
    const a = generateAttrs("Test Player", "STp", 84, 26, "ST");
    expect(Math.abs(overallOf("ST", faceOf(a, false)) - 84)).toBeLessThanOrEqual(1);
    const g = generateAttrs("Test Keeper", "GK", 86, 30, "GK");
    expect(Math.abs(overallOf("GK", faceOf(g, true)) - 86)).toBeLessThanOrEqual(1);
  });
  it("is deterministic", () => {
    expect(generateAttrs("Same", "Wp", 80, 24, "LW")).toEqual(generateAttrs("Same", "Wp", 80, 24, "LW"));
  });
  it("gives archetypes their identity", () => {
    const pace = generateAttrs("Fast", "Wp", 82, 23, "LW"),
      target = generateAttrs("Big", "STt", 82, 27, "ST");
    expect(pace.sprintSpeed).toBeGreaterThan(target.sprintSpeed + 10);
    expect(target.heading).toBeGreaterThan(pace.heading + 20);
    const cb = generateAttrs("Wall", "CBs", 84, 27, "CB");
    expect(cb.standingTackle).toBeGreaterThan(80);
    expect(cb.finishing).toBeLessThan(45);
  });
  it("builds a sane catalogue", () => {
    expect(CATALOG.base.length).toBeGreaterThan(400);
    expect(CATALOG.icons.length).toBeGreaterThanOrEqual(25);
    expect(CATALOG.toty).toHaveLength(11);
    for (const c of CATALOG.all) {
      for (const v of Object.values(c.attrs)) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(99);
      }
    }
    const ids = CATALOG.all.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("matches levels written in the roster", () => {
    const haaland = CATALOG.byId.get("erling-haaland")!;
    expect(Math.abs(haaland.overall - 91)).toBeLessThanOrEqual(1);
    expect(haaland.face.SHO).toBeGreaterThan(haaland.face.PAS);
  });
});
