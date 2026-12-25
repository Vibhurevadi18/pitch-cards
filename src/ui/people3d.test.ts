import * as THREE from "three";
import { expect, test } from "vitest";
import LOOKS from "../data/looks.json";
import { CATALOG } from "../engine/catalog";
import { slug } from "../engine/rng";
import { buildOf, Clay, sculpt, type Look } from "./people3d";

test("every look belongs to a card and makes a whole, light head", () => {
  const men = new Set([...CATALOG.byId.values()].map((c) => slug(c.name)));
  for (const [name, look] of Object.entries(LOOKS as Record<string, Partial<Look>>)) {
    expect(men, name).toContain(name);
    const clay = new Clay(0.7);
    sculpt(clay, { hair: "#1a1412", skin: "#c68a63", ...look }, 0, new THREE.Vector3(), 1, name);
    const g = clay.done();
    expect((g.getAttribute("position").array as Float32Array).every(Number.isFinite), name).toBe(true);
    expect(g.index!.count / 3, name).toBeLessThan(9000);
  }
});

test("the strong are broad and the slight are narrow, within reason", () => {
  const men = [...CATALOG.byId.values()],
    by = (n: number) => men.filter((c) => (n > 0 ? c.attrs.strength > 88 : c.attrs.strength < 50)).map(buildOf),
    mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  expect(mean(by(1))).toBeGreaterThan(mean(by(-1)) + 0.08);
  for (const c of men) expect(buildOf(c)).toBeGreaterThanOrEqual(0.9);
  for (const c of men) expect(buildOf(c)).toBeLessThanOrEqual(1.18);
});
