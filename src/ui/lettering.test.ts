import { expect, test } from "vitest";
import { CATALOG } from "../engine/catalog";
import { nameEm } from "./lettering";

test("card names are measured letter by letter, accents included", () => {
  expect(nameEm("Šeško", false)).toBeCloseTo(nameEm("SESKO", false));
  expect(nameEm("Son", false)).toBeCloseTo(1.75);
  expect(nameEm("Son", true)).toBeGreaterThan(nameEm("Son", false));
  // the subset fonts hold these letters only: a new name with another one needs a new subset
  for (const c of CATALOG.all) expect(c.short.toUpperCase()).toMatch(/^[A-ZÀ-ÞĀ-ſȘ-ț0-9 .'-]+$/);
});
