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

import { extraCopies } from "../store";
describe("sell duplicates", () => {
  it("keeps the best version of each player and sells the rest", () => {
    const name = CATALOG.all.find((c) => CATALOG.all.filter((x) => x.name === c.name).length >= 2)!.name;
    const versions = CATALOG.all.filter((c) => c.name === name).sort((a, b) => b.overall - a.overall);
    const club = [...versions.map((c, i) => ({ uid: `v${i}`, cardId: c.id })), { uid: "same", cardId: versions[1].id }, { uid: "other", cardId: CATALOG.all.find((c) => c.name !== name)!.id }];
    const sold = extraCopies(club);
    expect(sold).not.toContain("v0"); expect(sold).not.toContain("other");
    expect(sold).toHaveLength(club.length - 2);
  });
});
