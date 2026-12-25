// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { drawLucky, LINES } from "../engine/lucky";
import { mulberry32 } from "../engine/rng";
import { script } from "./LuckyDraw";

it("every reel lands before Kick off", () => {
  const beats = script(drawLucky(mulberry32(1), 0, []).sides[0], [...LINES.keys()], true);
  expect(beats.filter((b) => b.do === "land").map((b) => b.i)).toEqual(LINES.map((_, i) => i));
  expect(beats.at(-1)?.do).toBe("go");
});
