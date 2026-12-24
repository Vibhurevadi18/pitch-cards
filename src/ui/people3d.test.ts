import * as THREE from "three";
import { expect, test } from "vitest";
import LOOKS from "../data/looks.json";
import { CATALOG } from "../engine/catalog";
import { slug } from "../engine/rng";
import { Clay, sculpt, type Look } from "./people3d";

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
