import { expect, test } from "vitest";
import { CATALOG } from "../engine/catalog";
import { artOf } from "./CardArt";

const look = (i: number) => {
  const { set, scene, v, alt, gutter, pop } = artOf(CATALOG.all[i]);
  return [set, scene, v, alt, gutter, pop].join();
};
test("a card keeps its drawing, and neighbours rarely share one", () => {
  const all = CATALOG.all.map((_, i) => look(i));
  expect(CATALOG.all.map((_, i) => look(i))).toEqual(all);
  expect(all.filter((a, i) => a === all[i + 1]).length / all.length).toBeLessThan(0.05);
});
