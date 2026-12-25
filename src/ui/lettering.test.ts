import { expect, test } from "vitest";
import { CATALOG } from "../engine/catalog";
import { nameEm } from "./lettering";

test("shirt names are measured letter by letter, accents included", () => {
  expect(nameEm("Šeško")).toBeCloseTo(nameEm("SESKO"));
  expect(nameEm("Son")).toBeCloseTo(1.75);
  // the subset fonts hold these letters only: a new name with another one needs a new subset
  for (const c of CATALOG.all) expect(c.short.toUpperCase()).toMatch(/^[A-ZÀ-ÞĀ-ſȘ-ț0-9 .'-]+$/);
});
