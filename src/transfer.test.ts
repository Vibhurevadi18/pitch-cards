// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { fromOldSite, mergeSave } from "./transfer";

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

it("old save comes back with new cards kept and higher coins", () => {
  const s = mem({
    "pitch-cards-v2": JSON.stringify({ state: { club: [{ uid: "n1" }], coins: 20000, xp: 5 }, version: 5 }),
  });
  mergeSave(JSON.stringify({ state: { club: [{ uid: "o1" }, { uid: "o2" }], coins: 9000, xp: 900 }, version: 4 }), s);
  const out = JSON.parse(s.m.get("pitch-cards-v2")!);
  expect(out.state.club.map((c: { uid: string }) => c.uid)).toEqual(["o1", "o2", "n1"]);
  expect(out.state.coins).toBe(20000);
  expect(out.state.xp).toBe(900);
  expect(out.version).toBe(4);
});
it("ignores junk", () => {
  const s = mem();
  mergeSave(JSON.stringify({ nope: 1 }), s);
  expect(s.m.size).toBe(0);
});
it("takes a save only from the game's old addresses", () => {
  expect(fromOldSite("https://pitch-cards.vercel.app/")).toBe(true);
  expect(fromOldSite("https://deadlineday.vercel.app/")).toBe(true);
  for (const r of [
    "",
    "https://evil.example/",
    "https://deadlineday.vercel.app.evil.example/",
    "http://deadlineday.vercel.app/",
  ])
    expect(fromOldSite(r)).toBe(false);
});
