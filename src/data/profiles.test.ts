import { expect, it } from "vitest";
import { CATALOG } from "../engine/catalog";
import { ARCHETYPES, POS_GROUP } from "../engine/ratings";
import { BIO, ageOn } from "./bio";
import { CAREERS } from "./careers";
import { CLUBS, NATIONS } from "./clubs";
import { MANAGERS } from "./managers";
import { NATION_CODES } from "./nationCodes";

it("every card shows a complete, believable profile", () => {
  const bad: string[] = [];
  const need = (ok: unknown, who: string, what: string) => ok || bad.push(`${who}: ${what}`);
  for (const c of CATALOG.byId.values()) {
    need(c.short.trim(), c.id, "short name");
    need(CLUBS[c.club]?.league === c.league && CLUBS[c.club].colors.length === 2, c.id, `club ${c.club}`);
    need(NATION_CODES[c.nation] && NATIONS[c.nation], c.id, `nation ${c.nation}`);
    need(c.positions.length && c.positions.every((p) => POS_GROUP[p]), c.id, `positions ${c.positions}`);
    need(ARCHETYPES[c.arch], c.id, `archetype ${c.arch}`);
    need(c.foot === "L" || c.foot === "R", c.id, "foot");
    need(BIO.has(c.name), c.id, "birth date and height");
    need(c.height >= 155 && c.height <= 210, c.id, `height ${c.height}`);
    need(c.age >= 15 && c.age <= 45, c.id, `age ${c.age}`);
  }
  for (const p of [...CAREERS, ...MANAGERS]) need(NATION_CODES[p.nation], p.name, `nation ${p.nation}`);
  expect(bad).toEqual([]);
});
it("lists nobody twice", () => {
  for (const list of [CATALOG.base, CATALOG.icons]) expect(new Set(list.map((c) => c.name)).size).toBe(list.length);
  // two names for one man would share a birthday and a height
  const men = CATALOG.base.map((c) => `${BIO.get(c.name)!.born} ${c.height} ${c.nation}`);
  expect(men.filter((m, i) => men.indexOf(m) !== i)).toEqual([]);
});
it("counts a birthday on the day itself", () => {
  expect(ageOn("2000-07-21", "2026-07-20")).toBe(25);
  expect(ageOn("2000-07-21", "2026-07-21")).toBe(26);
});
