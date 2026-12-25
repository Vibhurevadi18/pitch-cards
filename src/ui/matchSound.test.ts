// @vitest-environment happy-dom
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { LX, type Kick } from "../engine/kick";
import { FILES, justWide, offBoards } from "./matchSound";

it("a shot just past the post is a near miss; a save, a clearance or a ball far from goal is not", () => {
  const k = (over: object = {}, x = LX - 0.2, z = 3.5) =>
    ({ phase: "play", owner: -1, beats: [], ball: { x, y: 1, z, vx: -12, vy: 0, vz: 0 }, ...over }) as unknown as Kick;
  expect(justWide(k(), 20, 0.5)).toBe(true);
  expect(justWide(k({ beats: ["save"] }), 20, 0.5)).toBe(false);
  expect(justWide(k(), 20, 3)).toBe(false);
  expect(justWide(k({}, 5), 20, 0.5)).toBe(false);
  expect(justWide(k({}, LX - 0.2, 9), 20, 0.5)).toBe(false);
});

it("the ball off the side boards thuds; a kick that turns it round does not", () => {
  const k = (beats: string[]) =>
    ({ phase: "play", owner: -1, beats, ball: { x: 3, y: 0, z: 13.8, vx: 4, vy: 0, vz: -6 } }) as unknown as Kick;
  expect(offBoards(k([]), 4, 9)).toBe(true);
  expect(offBoards(k(["pass"]), 4, 9)).toBe(false);
  expect(offBoards(k([]), 4, -6)).toBe(false);
});

it("every recording the match asks for is there, and nothing else is", () => {
  const want = Object.entries(FILES).flatMap(([g, n]) => Array.from({ length: n }, (_, i) => `${g}${i + 1}.m4a`));
  expect(readdirSync("public/sound").sort()).toEqual(want.sort());
});
