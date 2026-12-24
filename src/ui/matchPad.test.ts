import { expect, it } from "vitest";
import type { Kick } from "../engine/kick";
import { modeOf, Pad } from "./matchPad";

const DT = 1 / 60,
  turn = (x: number, y: number) => ({ x, z: y });
/** you are man 4; the ball is at your feet unless told otherwise */
const at = (o: object = {}) =>
  ({
    phase: "play",
    active: [4, 9],
    owner: 4,
    to: -1,
    ball: { x: 0, y: 0.1, z: 0, vy: 0 },
    men: Array.from({ length: 10 }, (_, i) => ({ side: i < 5 ? 0 : 1, x: i === 4 ? 9 : 0, z: 0 })),
    ...o,
  }) as unknown as Kick;
const mine = at(),
  theirs = at({ owner: 9 }),
  low = at({ owner: -1, to: 4 }),
  high = at({ owner: -1, to: 4, ball: { x: 0, y: 3, z: 0, vy: 0 } });
const read = (p: Pad, k: Kick, n = 1) => {
  let s = p.read(k, DT, turn);
  while (--n > 0) s = p.read(k, DT, turn);
  return s;
};

it("knows what the buttons mean", () => {
  expect([mine, theirs, low, high, at({ owner: 0 })].map(modeOf)).toEqual(["ball", "off", "coming", "volley", "hands"]);
});
it("Pass: a tap goes to feet, a hold sends runners and plays them in", () => {
  const p = new Pad();
  p.press("pass");
  expect(read(p, mine)).toMatchObject({ pass: false, press: false });
  p.release("pass");
  expect(read(p, mine).pass).toBe(true);
  expect(read(p, mine).pass).toBe(false);
  p.press("pass");
  expect(read(p, mine, 14).press).toBe(true);
  p.release("pass");
  expect(read(p, mine)).toMatchObject({ through: true, pass: false, press: false });
});
it("Pass without the ball switches at once, then calls for help, and never lunges when let go", () => {
  const p = new Pad();
  p.press("pass");
  expect(read(p, theirs).pass).toBe(true);
  expect(read(p, theirs, 14)).toMatchObject({ press: true, pass: false });
  p.release("pass");
  const s = read(p, mine);
  expect([s.pass, s.through]).toEqual([false, undefined]);
  // robbed while holding
  p.press("pass");
  read(p, mine, 14);
  p.release("pass");
  expect(read(p, theirs).through).toBeUndefined();
});
it("waits for a pass that is on its way instead of sliding or poking", () => {
  const p = new Pad();
  p.press("shoot");
  p.press("lob");
  expect(read(p, low, 5)).toMatchObject({ shoot: false });
  expect(read(p, mine)).toMatchObject({ shoot: true, lob: true });
  p.release("shoot");
  expect(read(p, mine).shoot).toBe(false);
  p.press("shoot");
  expect(read(p, high).shoot).toBe(true);
});
it("a tap shorter than a frame still counts, and full stick sprints", () => {
  const p = new Pad();
  p.press("shoot");
  p.release("shoot");
  p.x = 1;
  expect(read(p, theirs)).toMatchObject({ shoot: true, sprint: true, x: 1 });
  expect(read(p, theirs).shoot).toBe(false);
});
it("jumps once a press, with or without the ball", () => {
  const p = new Pad();
  for (const k of [mine, theirs, high]) {
    p.press("jump");
    expect(read(p, k).jump).toBe(true);
    expect(read(p, k).jump).toBeUndefined();
    p.release("jump");
  }
});
