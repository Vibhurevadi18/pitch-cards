import { expect, it } from "vitest";
import { POWERS, rival } from "./kick";
import { PLACES, RIVALS, rivalFor, venueOf } from "./rivals";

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
it("the run visits every ground and ends in the biggest", () => {
  expect(new Set(RIVALS.map((r) => r.venue))).toEqual(new Set(Object.keys(PLACES)));
  expect(RIVALS.slice(-3).map((r) => r.venue)).toEqual(["arena", "arena", "arena"]);
  // the first two wins each open a new place
  expect(new Set(RIVALS.slice(0, 3).map((r) => r.venue)).size).toBe(3);
  for (const r of RIVALS) expect(venueOf(r.name)).toBe(r.venue);
  expect(venueOf("Player 2")).toBe("arena");
});
