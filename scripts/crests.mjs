/* Resolves every club's crest on Wikipedia once and writes src/data/crests.json (npm run crests:update).
   Runs slowly on purpose: Wikipedia rate-limits fast clients. TITLES pins clubs whose search finds a namesake. */
import { readFileSync, writeFileSync } from "fs";
const TITLES = { Inter: "Inter Milan", "Al Ahli": "Al-Ahli Saudi FC" };
const clubs = [...readFileSync(new URL("../src/data/clubs.ts", import.meta.url), "utf8").matchAll(/^  "([^"]+)": c\(/gm)].map((m) => m[1]).filter((c) => c !== "Icons");
const API = "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=120&pilicense=any";
const isClub = (d) => !!d && /football club|association football|soccer club|football team|sports club|multi-sport/i.test(d) && !/footballer|player|stadium|season/i.test(d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function q(p) {
  for (let t = 0; t < 6; t++) {
    await sleep(1200);
    const r = await fetch(`${API}&${p}`, { headers: { "User-Agent": "deadline-day-game-check" } }); const txt = await r.text();
    if (txt.startsWith("{")) return ((JSON.parse(txt)?.query?.pages ?? [])).filter((x) => !x.missing).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    await sleep(8000 * (t + 1));
  }
  throw new Error("rate limited");
}
async function find(club) {
  const [p] = await q(`titles=${encodeURIComponent(TITLES[club] ?? club)}`);
  if (p && isClub(p.description) && p.thumbnail) return ["title", p.title, p.thumbnail.source.split("?")[0]];
  const hits = await q(`generator=search&gsrlimit=4&gsrsearch=${encodeURIComponent(`${club} football club`)}`);
  const h = hits.find((h) => isClub(h.description) && h.thumbnail);
  return h ? ["search", h.title, h.thumbnail.source.split("?")[0]] : ["MISS", p?.title, p?.description];
}
const out = {};
for (const c of clubs) { const r = await find(c); console.log(c.padEnd(26), r[0], "|", r[1], "|", String(r[2]).split("/").pop()); if (r[0] !== "MISS") out[c] = r[2]; }
writeFileSync(new URL("../src/data/crests.json", import.meta.url), JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1));
