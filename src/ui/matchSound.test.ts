// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { LX, type Kick } from "../engine/kick";
import { justWide } from "./matchSound";

it("a shot just past the post is a near miss; a save, a clearance or a ball far from goal is not", () => {
  const k = (over: object = {}, x = LX - 0.2, z = 3.5) =>
    ({ phase: "play", owner: -1, beats: [], ball: { x, y: 1, z, vx: -12, vy: 0, vz: 0 }, ...over }) as unknown as Kick;
  expect(justWide(k(), 20, 0.5)).toBe(true);
  expect(justWide(k({ beats: ["save"] }), 20, 0.5)).toBe(false);
  expect(justWide(k(), 20, 3)).toBe(false);
  expect(justWide(k({}, 5), 20, 0.5)).toBe(false);
  expect(justWide(k({}, LX - 0.2, 9), 20, 0.5)).toBe(false);
});
