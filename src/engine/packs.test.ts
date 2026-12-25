import { expect, it } from "vitest";
import { PACKS, isWalkout, openPack } from "./packs";
import { mulberry32 } from "./rng";
import { resale } from "./ratings";
it("no pack earns coins by selling what is in it, the pity pull included", () => {
  const rand = mulberry32(5);
  for (const p of PACKS) {
    let back = 0,
      dry = 0;
    for (let i = 0; i < 3000; i++) {
      const { cards } = openPack(p, dry, rand);
      dry = cards.some(isWalkout) ? 0 : dry + 1;
      back += cards.reduce((n, c) => n + resale(c.price), 0);
    }
    expect(back / 3000 / p.cost, p.name).toBeLessThan(0.95);
  }
}, 30000);
