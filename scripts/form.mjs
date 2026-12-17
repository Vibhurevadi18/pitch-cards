/* Who is scoring right now: goals per roster player over the last 30 days, from ESPN's public scoreboards.
   Run daily by .github/workflows/form.yml. Writes src/data/form.json {"Player": goals}. Own goals don't count. */
import { readFileSync, writeFileSync } from "node:fs";
const LEAGUES = [
  "eng.1",
  "esp.1",
  "ita.1",
  "ger.1",
  "fra.1",
  "por.1",
  "ned.1",
  "ksa.1",
  "usa.1",
  "uefa.champions",
  "uefa.europa",
];
const DAYS = 30,
  now = new Date(),
  since = now.getTime() - DAYS * 864e5;
const ym = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const months = [...new Set([ym(new Date(since)), ym(now)])];
const key = (n) =>
  n
    .replace(/ø/gi, "o")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .sort()
    .join(" ");

const goals = new Map(),
  seen = new Set();
let ok = 0;
for (const league of LEAGUES)
  for (const m of months) {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/scoreboard?dates=${m}`).catch(
      () => null,
    );
    if (!r?.ok) {
      console.log("skipped", league, m, r?.status);
      continue;
    }
    ok++;
    for (const e of (await r.json()).events ?? []) {
      if (seen.has(e.id) || Date.parse(e.date) < since) continue;
      seen.add(e.id);
      for (const d of e.competitions?.[0]?.details ?? []) {
        const who = d.athletesInvolved?.[0]?.displayName;
        if (d.scoringPlay && !d.ownGoal && !d.shootout && who) goals.set(key(who), (goals.get(key(who)) ?? 0) + 1);
      }
    }
    await new Promise((s) => setTimeout(s, 500));
  }
// a broken source must never wipe everyone's form
if (ok < LEAGUES.length || seen.size < 40) {
  console.error(`Only ${ok} pages and ${seen.size} matches: keeping the old form`);
  process.exit(0);
}
const src = readFileSync("src/data/roster.ts", "utf8"),
  list = src.slice(src.indexOf("ROSTER = `") + 10).split("`")[0];
const names = list
  .split("\n")
  .filter((l) => l.includes("|"))
  .map((l) => l.split("|")[0].trim());
const form = Object.fromEntries(
  names
    .map((n) => [n, goals.get(key(n)) ?? 0])
    .filter(([, g]) => g >= 3)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
);
writeFileSync("src/data/form.json", `${JSON.stringify(form, null, 1)}\n`);
console.log(
  seen.size,
  "matches;",
  Object.entries(form)
    .map(([n, g]) => `${n} ${g}`)
    .join(", "),
);
