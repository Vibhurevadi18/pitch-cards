import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { moveOf } from "./moves";

const as = (pos: string, over: Record<string, number>) => {
  const c = CATALOG.all[0];
  const flat = Object.fromEntries(Object.keys(c.attrs).map((k) => [k, 50])) as typeof c.attrs;
  return moveOf({ positions: [pos], attrs: { ...flat, ...over } });
};

describe("signature move", () => {
  it("comes from the best attribute", () => {
    expect(as("ST", { shotPower: 95, finishing: 90 })).toBe("ROCKET");
    expect(as("CB", { defensiveAwareness: 91 })).toBe("WALL");
  });
  it("ignores keeper skills for outfielders, and the other way round", () => {
    expect(as("ST", { gkReflexes: 99, dribbling: 80 })).toBe("SILK");
    expect(as("GK", { shotPower: 99, gkReflexes: 80 })).toBe("REFLEX");
  });
  it("gives every card one short word, and no word takes over", () => {
    const n: Record<string, number> = {};
    for (const c of CATALOG.all) {
      const m = moveOf(c);
      expect(m.length).toBeLessThanOrEqual(8);
      n[m] = (n[m] ?? 0) + 1;
    }
    expect(Math.max(...Object.values(n)) / CATALOG.all.length).toBeLessThan(0.25);
  });
});
