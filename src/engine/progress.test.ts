import { describe, expect, it } from "vitest";
import { SBCS, autofill, levelOf } from "./progress";
import { CATALOG } from "./catalog";

describe("progression", () => {
  it("levels up at the right XP", () => {
    expect(levelOf(0).level).toBe(1); expect(levelOf(299).level).toBe(1); expect(levelOf(300).level).toBe(2); expect(levelOf(300 + 400).level).toBe(3);
  });
  it("SBC autofill meets requirements and picks cheap cards", () => {
    const pool = CATALOG.base.map((c, i) => ({ uid: String(i), card: c }));
    for (const d of SBCS) {
      const pick = autofill(d, pool); expect(pick, d.id).not.toBeNull();
      expect(pick!).toHaveLength(d.need); expect(pick!.every((p) => d.ok(p.card))).toBe(true);
      if (d.group) expect(new Set(pick!.map((p) => p.card[d.group!])).size).toBe(1);
      if (d.avg) expect(pick!.reduce((s, p) => s + p.card.overall, 0) / d.need).toBeGreaterThanOrEqual(d.avg);
    }
    expect(autofill(SBCS[1], [])).toBeNull();
  });
});
