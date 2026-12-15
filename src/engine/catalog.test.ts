import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";

describe("catalog ratings", () => {
  const lowestIcon = Math.min(...CATALOG.icons.map((c) => c.overall));
  const of = (t: string) => CATALOG.all.filter((c) => c.tier === t);

  it("keeps Bellingham at 97", () => {
    expect(CATALOG.base.find((c) => c.name === "Jude Bellingham")!.overall).toBe(97);
  });
  it("never lets an evo, Future Stars or TOTW card outrate a legend", () => {
    for (const c of [...of("evo"), ...of("future"), ...of("totw")]) expect(c.overall, `${c.id}`).toBeLessThanOrEqual(lowestIcon);
  });
  it("builds evolution and flashback cards within their caps", () => {
    expect(of("evo").length).toBeGreaterThanOrEqual(12);
    for (const c of of("evo")) expect(c.overall).toBeLessThanOrEqual(93);
    expect(of("flashback").length).toBeGreaterThanOrEqual(8);
    for (const c of of("flashback")) { expect(c.overall).toBeLessThanOrEqual(94); expect(c.id.endsWith("-flashback")).toBe(true); }
  });
});
it("every prime or GOAT card beats the same player's current card", () => {
  for (const c of CATALOG.all.filter((c) => c.tier === "prime" || c.tier === "goat")) { const now = CATALOG.base.find((b) => b.baseId === c.baseId); if (now) expect(c.overall, c.name).toBeGreaterThan(now.overall); }
});
it("live form lifts current cards by at most 3 and never past 92", () => {
  for (const c of CATALOG.base) if (c.form) { expect(c.form).toBeLessThanOrEqual(3); expect(c.overall).toBeLessThanOrEqual(92); expect(c.id).not.toContain("form"); }
});
