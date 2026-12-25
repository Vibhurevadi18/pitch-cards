import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { FAMOUS, moveOf } from "./moves";

const as = (pos: string, over: Record<string, number>, name?: string) => {
  const c = CATALOG.all[0];
  const flat = Object.fromEntries(Object.keys(c.attrs).map((k) => [k, 40])) as typeof c.attrs;
  return moveOf({ name, positions: [pos], attrs: { ...flat, ...over } });
};

describe("signature move", () => {
  it("comes from what he does better than others in his job", () => {
    expect(as("ST", { shotPower: 99, finishing: 80 })).toBe("ROCKET");
    expect(as("CB", { defensiveAwareness: 95 })).toBe("WALL");
  });
  it("fits the job: a striker is not sold on his tackling or his keeping", () => {
    expect(as("ST", { gkReflexes: 99, standingTackle: 99, slidingTackle: 99, heading: 95 })).toBe("HAMMER");
    expect(as("GK", { shotPower: 99, gkReflexes: 95 })).toBe("REFLEX");
  });
  it("a famous move beats the numbers, and every name in that list is a real card", () => {
    expect(as("CM", { stamina: 99 }, "Luka Modrić")).toBe("TRIVELA");
    const names = new Set(CATALOG.all.map((c) => c.name));
    expect(Object.keys(FAMOUS).filter((n) => !names.has(n))).toEqual([]);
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
