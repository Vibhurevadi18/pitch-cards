import { expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { GOLD, LX } from "./kick";
import { decided, Shootout } from "./pens";
import { mulberry32 } from "./rng";

const y = true,
  n = false,
  team = ["GK", "CB", "CM", "CAM", "ST"].map((p) => CATALOG.base.find((c) => c.positions[0] === p && c.overall < 87)!);
it("stops as soon as one side cannot be caught, and goes on to sudden death", () => {
  expect(decided([], [])).toBeUndefined();
  expect(decided([y, y, y], [n, n, n])).toBe(0);
  expect(decided([y, y, y], [n, n])).toBeUndefined();
  expect(decided([n, n, n], [y, y, y])).toBe(1);
  expect(decided([y, y, y, y, y], [y, y, y, y])).toBeUndefined();
  expect(decided([y, y, y, y, y], [y, y, y, y, n])).toBe(0);
  expect(decided([y, y, y, y, y], [y, y, y, y, y])).toBeUndefined();
  expect(decided([y, y, y, y, y, n], [y, y, y, y, y])).toBeUndefined();
  expect(decided([y, y, y, y, y, n], [y, y, y, y, y, y])).toBe(1);
});
it("a clean kick beats a wild one, and picking the right side saves", () => {
  const rate = { clean: [0, 0], wild: [0, 0], right: [0, 0], wrong: [0, 0], read: [0, 0] };
  for (let seed = 0; seed < 160; seed++) {
    const rand = mulberry32(seed),
      p = new Shootout([team, team], 0.4, rand);
    for (let more = true, i = 0; more; i++) {
      expect(i).toBeLessThan(60);
      const clean = seed % 2 === 0,
        drop = 0.3 + rand() * 1.4,
        side = Math.sign((p as unknown as { plan: { aim: number } }).plan.aim),
        run = -Math.sign(p.shot.k.men[9].z),
        how = (["right", "wrong", "read"] as const)[Math.floor(rand() * 3)],
        pick = how === "right" ? side : how === "read" ? run : side ? -side : 1;
      let held = 0;
      for (let f = 0; f < 1500 && !p.shot.done; f++) {
        const s = p.shot,
          go = clean ? s.charge > GOLD[0] + 0.05 && s.charge < GOLD[1] - 0.05 && Math.abs(s.aim) > 0.75 : held > drop,
          hold = f > 30 && !go && !s.flying;
        if (hold) held += 1 / 60;
        p.step(1 / 60, hold, pick);
      }
      expect(p.shot.done).toBe(true);
      expect(Math.sign(p.shot.k.ball.x)).toBe(p.side ? -1 : 1);
      expect(Math.abs(p.shot.k.men[p.side ? 0 : 5].x)).toBeGreaterThan(LX - 2);
      const key = p.side ? how : clean ? "clean" : "wild";
      rate[key][0] += +p.shot.goal;
      rate[key][1]++;
      more = p.settle();
    }
    expect(p.score[0]).not.toBe(p.score[1]);
  }
  const x = Object.fromEntries(Object.entries(rate).map(([k, [a, b]]) => [k, a / b])) as Record<
    keyof typeof rate,
    number
  >;
  console.log(JSON.stringify(x), rate.clean[1], rate.right[1]);
  expect(x.clean).toBeGreaterThan(x.wild + 0.1);
  expect(x.clean).toBeLessThan(0.97);
  expect(x.right).toBeLessThan(0.4);
  expect(x.wrong).toBeGreaterThan(0.75);
  expect(x.read).toBeLessThan(x.wrong - 0.15);
});
