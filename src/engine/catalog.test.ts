import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";

describe("catalog ratings", () => {
  const of = (t: string) => CATALOG.all.filter((c) => c.tier === t);

  it("keeps Bellingham at 97", () => {
    expect(CATALOG.base.find((c) => c.name === "Jude Bellingham")!.overall).toBe(97);
  });
  it("keeps the ratings the owner set", () => {
    const now = (n: string) => CATALOG.base.find((c) => c.name === n)!.overall;
    expect(now("Kylian Mbappé")).toBe(96);
    expect(now("Lamine Yamal")).toBe(95);
    expect(CATALOG.byId.get("mesut-ozil-prime")!.overall).toBe(95);
  });
  it("builds evolution and flashback cards within their caps", () => {
    expect(of("evo").length).toBeGreaterThanOrEqual(12);
    for (const c of of("evo")) expect(c.overall).toBeLessThanOrEqual(93);
    expect(of("flashback").length).toBeGreaterThanOrEqual(8);
    for (const c of of("flashback")) {
      expect(c.overall).toBeLessThanOrEqual(94);
      expect(c.id.endsWith("-flashback")).toBe(true);
    }
  });
});
it("keeps owned promo cards alive after the line-up changes", () => {
  for (const c of CATALOG.base)
    for (const k of ["totw", "fs", "toty"]) expect(CATALOG.byId.has(`${c.baseId}-${k}`), `${c.baseId}-${k}`).toBe(true);
  for (const c of CATALOG.all) expect(CATALOG.byId.get(c.id)).toBe(c);
});
it("every prime or GOAT card beats the same player's current card", () => {
  for (const c of CATALOG.all.filter((c) => c.tier === "prime" || c.tier === "goat")) {
    const now = CATALOG.base.find((b) => b.baseId === c.baseId);
    if (now) expect(c.overall, c.name).toBeGreaterThan(now.overall);
  }
});
it("live form lifts current cards by at most 3 and never past 92", () => {
  for (const c of CATALOG.base)
    if (c.form) {
      expect(c.form).toBeLessThanOrEqual(3);
      expect(c.overall).toBeLessThanOrEqual(92);
      expect(c.id).not.toContain("form");
    }
});
