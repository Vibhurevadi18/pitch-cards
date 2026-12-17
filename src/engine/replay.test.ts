import { expect, it } from "vitest";
import { getCard } from "./catalog";
import { mulberry32 } from "./rng";
import { XI_SLOTS, aiXI } from "./xi";
import { Replay } from "./replay";
import type { HEvent } from "./highlights";

const make = (s: number) => {
  const r = mulberry32(s),
    t = [aiXI(84, r), aiXI(84, r)];
  return {
    t,
    rp: new Replay(
      t.map((x) => XI_SLOTS.map((slot) => ({ slot, card: getCard(x[slot.id])! }))),
      r,
    ),
  };
};
const run = (rp: Replay, s: number) => {
  for (let i = 0; i < s * 60; i++) {
    rp.step(1 / 60);
    for (const m of rp.men) {
      if (!(m.x >= 0 && m.x <= 105 && m.y >= 0 && m.y <= 68)) throw new Error("off the pitch");
      if (m.kmh > m.top * 3.6 + 0.5) throw new Error("too fast");
    }
  }
};
it("every moment ends where the timeline says: in the net, with the keeper, wide, or at the defender", () => {
  for (let s = 0; s < 40; s++)
    for (const side of [0, 1] as const)
      for (const kind of ["goal", "save", "miss", "stop"] as const) {
        const { t, rp } = make(s);
        run(rp, 3);
        const opp = t[1 - side],
          e = {
            min: 1,
            side,
            kind,
            who: t[side][s % 2 ? "st" : "lw"],
            by: kind === "stop" ? opp.cb1 : opp.gk,
            text: "",
          } as HEvent;
        let end = false;
        rp.attack(e, 3.2);
        for (let i = 0; i < 3.2 * 60 && !end; i++) {
          run(rp, 1 / 60);
          const b = rp.ball,
            over = side ? b.x < 0 : b.x > 105;
          end =
            kind === "goal"
              ? over && Math.abs(b.y - 34) < 3.66
              : kind === "miss"
                ? over && Math.abs(b.y - 34) > 3.66
                : rp.owner?.id === e.by && rp.owner?.side !== side;
        }
        expect(end, `${kind} seed ${s} side ${side}`).toBe(true);
      }
});
it("a goal restarts from the centre", () => {
  const { rp } = make(1);
  run(rp, 5);
  rp.restart(1, 0.5);
  run(rp, 0.6);
  expect(Math.abs(rp.ball.x - 52.5)).toBeLessThan(6);
});
