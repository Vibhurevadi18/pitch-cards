import { expect, it } from "vitest";
import { POWERS, rival } from "./kick";
import { RIVALS, rivalFor } from "./rivals";

it("ten different bosses, one per win, then the same ten again but harder", () => {
  const lap = Array.from({ length: 10 }, (_, i) => rivalFor(i));
  expect(new Set(lap.map((r) => r.name)).size).toBe(10);
  expect(RIVALS).toHaveLength(10);
  lap.forEach((r, i) => {
    const again = rivalFor(i + 10);
    expect(again.name).toBe(r.name);
    expect(again.skill).toBeGreaterThan(r.skill);
  });
  // every power-up is somebody's favourite
  expect(new Set(lap.map((r) => r.power)).size).toBe(POWERS.length);
});
it("a boss is never better than the streak allows", () => {
  for (let s = 0; s < 40; s++) expect(rivalFor(s).skill).toBe(rival(s));
});
