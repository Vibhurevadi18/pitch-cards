/* Resolves every base player's photo once (Wikipedia lead image, 640px) and writes src/data/photos.json
   (npm run photos:update). Same rules as src/ui/photos.ts: PHOTO_TITLES override -> exact title ->
   search "<name>" footballer <club>, accepting only pages whose description is about a footballer.
   Exact titles go 50 per request; slow on purpose for Wikipedia's rate limit. */
import { readFileSync, writeFileSync } from "node:fs";
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const TITLES = Object.fromEntries(
  [
    ...src("ui/photos.ts")
      .split("const PHOTO_TITLES")[1]
      .split("};")[0]
      .matchAll(/"([^"]+)": "([^"]+)"/g),
  ].map((m) => [m[1], m[2]]),
);
const players = new Map(
  src("data/roster.ts")
    .split("export const ROSTER = `")[1]
    .split("`")[0]
    .trim()
    .split("\n")
    .filter((l) => l.includes("|"))
    .map((l) => l.split("|"))
    .map(([n, c]) => [n, c]),
);
const API =
  "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=640";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isFootballer = (d) =>
  !!d &&
  !/american football|gridiron|australian rules|gaelic|canadian football|rugby/i.test(d) &&
  /football|soccer/i.test(d);
async function q(params) {
  for (let t = 0; t < 6; t++) {
    await sleep(1300);
    const txt = await (
      await fetch(`${API}&${params}`, { headers: { "User-Agent": "deadline-day-game (photo resolver)" } })
    ).text();
    if (txt.startsWith("{")) {
      const j = JSON.parse(txt);
      return {
        pages: (j?.query?.pages ?? []).filter((p) => !p.missing),
        redirects: j?.query?.redirects ?? [],
        normalized: j?.query?.normalized ?? [],
      };
    }
    await sleep(8000 * (t + 1));
  }
  return { pages: [], redirects: [], normalized: [] };
}
const out = {},
  miss = [];
const names = [...players.keys()],
  want = names.map((n) => TITLES[n] ?? n);
for (let i = 0; i < want.length; i += 50) {
  const batch = want.slice(i, i + 50),
    { pages, redirects, normalized } = await q(`titles=${encodeURIComponent(batch.join("|"))}`);
  const follow = (t) => {
    let x = normalized.find((n) => n.from === t)?.to ?? t;
    x = redirects.find((r) => r.from === x)?.to ?? x;
    return x;
  };
  batch.forEach((t, k) => {
    const p = pages.find((pg) => pg.title === follow(t));
    const n = names[i + k];
    if (p && isFootballer(p.description) && p.thumbnail) out[n] = p.thumbnail.source.split("?")[0];
    else miss.push(n);
  });
}
for (const n of miss) {
  const club = players.get(n);
  for (const s of [`"${n}" footballer ${club}`, `${n} footballer`]) {
    const { pages } = await q(`generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(s)}`);
    const hit = pages
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .find((p) => isFootballer(p.description) && p.thumbnail);
    if (hit) {
      out[n] = hit.thumbnail.source.split("?")[0];
      break;
    }
  }
  console.log(n, out[n] ? "found by search" : "NO PHOTO");
}
writeFileSync(
  new URL("../src/data/photos.json", import.meta.url),
  JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1),
);
console.log(`done: ${Object.keys(out).length}/${names.length} with photos`);
