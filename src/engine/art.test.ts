import { expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { DEALT } from "./art";

it("nobody is hidden: every card can be dealt, photo or not", () => {
  expect(DEALT).toHaveLength(CATALOG.all.length);
});
