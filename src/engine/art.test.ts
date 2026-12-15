import { expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { DEALT, hasArt } from "./art";
import { PACKS, openPack } from "./packs";

it("only players with a real photo are dealt, and every pack tier still has cards", () => {
  for (const p of PACKS) for (let i = 0; i < 60; i++) expect(openPack(p, 8).cards.every(hasArt)).toBe(true);
  for (const t of new Set(CATALOG.all.map((c) => c.tier))) expect(DEALT.some((c) => c.tier === t), t).toBe(true);
});
