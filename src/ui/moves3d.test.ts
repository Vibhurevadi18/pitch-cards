import { expect, test } from "vitest";
import { CATALOG } from "../engine/catalog";
import { Kick, type Act, type Man } from "../engine/kick";
import { mulberry32 } from "../engine/rng";
import { soon } from "./moves3d";
import { mix, V } from "./run3d";

test("the wind-up a man starts is nearly always for the hit the rules give him", () => {
  const cards = [...CATALOG.byId.values()].slice(0, 10);
  const air: (Act | undefined)[] = ["volley", "header", "bicycle", "diving", "scorpion"];
  let right = 0,
    all = 0;
  for (let seed = 0; seed < 15; seed++) {
    const k = new Kick([cards.slice(0, 5), cards.slice(5)], mulberry32(seed), [0.6, 0.6]),
      plans = new Map<Man, (Act | undefined)[]>();
    for (let i = 0; i < 5400 && k.phase !== "over"; i++) {
      const mine = k.men[k.owner]?.side === 0,
        waiting = k.owner < 0 && k.to >= 0 && k.to < 5;
      const pad = { x: mine ? 1 : 0, z: 0, sprint: true, pass: false, shoot: waiting && i % 10 < 8 };
      k.step(1 / 60, [{ ...pad, lob: mine && i % 45 === 0 }, null]);
      for (const m of k.men) {
        const plan = plans.get(m) ?? [];
        if (air.includes(m.act) && plan.length > 6) {
          all++;
          if (plan.at(-6) === m.act) right++;
        }
        plans.set(m, m.act ? [] : [...plan.slice(-6), soon(m, k)?.act]);
      }
    }
  }
  expect(all).toBeGreaterThan(20);
  expect(right / all).toBeGreaterThan(0.88);
});

test("a leg swinging from behind him to in front goes round at an even speed", () => {
  const [back, front] = [V(0, -0.2, -1), V(0, -0.2, 1)].map((shinR) => ({ shinR })),
    at = [0, 0.25, 0.5, 0.75, 1].map((k) => mix(back, front, k).shinR!);
  for (let i = 1; i < 5; i++) expect(at[i].angleTo(at[i - 1])).toBeCloseTo(back.shinR.angleTo(front.shinR) / 4, 2);
});
