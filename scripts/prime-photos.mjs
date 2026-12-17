/* Finds a peak-era photo on Wikimedia Commons for every Prime, GOAT and Icon card (player + peak club),
   writes src/data/primePhotos.json (npm run photos:prime). Slow on purpose: Commons rate-limits.
   PICK pins a hand-chosen Commons file when the search picks a poor one. */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const roster = readFileSync(new URL("../src/data/roster.ts", import.meta.url), "utf8");
const block = (name) =>
  (roster.split(`export const ${name} = \``)[1] ?? "")
    .split("`")[0]
    .trim()
    .split("\n")
    .filter((l) => l.includes("|"));
const PEAK = {
  "Pelé": "Santos",
  "Diego Maradona": "Napoli",
  "Johan Cruyff": "Ajax",
  "Zinedine Zidane": "Real Madrid",
  "Ronaldo Nazário": "Inter",
  "Ronaldinho": "Barcelona",
  "Thierry Henry": "Arsenal",
  "Paolo Maldini": "Milan",
  "Franz Beckenbauer": "Bayern",
  "Kaká": "Milan",
  "Andrea Pirlo": "Juventus",
  "Xavi": "Barcelona",
  "Andrés Iniesta": "Barcelona",
  "Lev Yashin": "1966",
  "Gianluigi Buffon": "Juventus",
  "Zlatan Ibrahimović": "Milan",
  "Wayne Rooney": "Manchester United",
  "Steven Gerrard": "Liverpool",
  "Frank Lampard": "Chelsea",
  "Didier Drogba": "Chelsea",
  "Roberto Carlos": "Real Madrid",
  "Cafu": "Milan",
  "Fabio Cannavaro": "Juventus",
  "Marco van Basten": "Milan",
  "Eusébio": "Benfica",
  "Gerd Müller": "Bayern",
  "Patrick Vieira": "Arsenal",
  "Claude Makélélé": "Chelsea",
  "Ruud Gullit": "Milan",
  "Peter Schmeichel": "Manchester United",
  "Ferenc Puskás": "Real Madrid",
  "Alfredo Di Stéfano": "Real Madrid",
  "George Best": "Manchester United",
  "Bobby Charlton": "Manchester United",
  "Roberto Baggio": "Juventus",
  "Francesco Totti": "Roma",
  "Alessandro Del Piero": "Juventus",
  "Raúl": "Real Madrid",
  "Luís Figo": "Real Madrid",
  "Rivaldo": "Barcelona",
  "Romário": "Barcelona",
  "Andriy Shevchenko": "Milan",
  "Carles Puyol": "Barcelona",
  "Iker Casillas": "Real Madrid",
  "Alessandro Nesta": "Milan",
  "Lothar Matthäus": "Inter",
  "Dennis Bergkamp": "Arsenal",
  "Samuel Eto'o": "Barcelona",
  "George Weah": "Milan",
  "Hristo Stoichkov": "Barcelona",
  "Michel Platini": "Juventus",
};
const PICK = {}; // name -> "File:....jpg"
const players = new Map();
for (const l of [...block("ICONS"), ...block("GOATS"), ...block("PRIMES")]) {
  const [name, club] = l.split("|");
  players.set(name, PEAK[name] ?? club);
}
const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const API =
  "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(params) {
  for (let t = 0; t < 6; t++) {
    await sleep(1500);
    const txt = await (
      await fetch(`${API}&${params}`, { headers: { "User-Agent": "deadline-day-game (photo picker)" } })
    ).text();
    if (txt.startsWith("{")) return JSON.parse(txt)?.query?.pages ?? [];
    await sleep(8000 * (t + 1));
  }
  return [];
}
const out = existsSync(new URL("../src/data/primePhotos.json", import.meta.url))
  ? JSON.parse(readFileSync(new URL("../src/data/primePhotos.json", import.meta.url), "utf8"))
  : {};
for (const [name, club] of players) {
  if (PICK[name]) {
    const [p] = await get(`titles=${encodeURIComponent(PICK[name])}`);
    if (p?.imageinfo) out[name] = p.imageinfo[0].thumburl;
    continue;
  }
  const last = fold(name.split(" ").slice(-1)[0]);
  const pages = await get(
    `generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=${encodeURIComponent(`${name} ${club} filetype:bitmap`)}`,
  );
  const ok = pages
    .map((p) => ({ p, i: p.imageinfo?.[0] }))
    .filter(
      ({ p, i }) =>
        i &&
        /jpeg|png/.test(i.mime) &&
        i.width >= 300 &&
        fold(p.title).includes(last) &&
        !/logo|crest|badge|stadium|signature|autograph|statue|mural|sticker|card|stamp|coin|poster|team|squad|banner/i.test(
          p.title,
        ),
    );
  // prefer portrait-ish shots, then bigger files
  ok.sort(
    (a, b) =>
      Math.abs(a.i.height / a.i.width - 1.25) - Math.abs(b.i.height / b.i.width - 1.25) || b.i.width - a.i.width,
  );
  const best = ok[0];
  console.log(name.padEnd(22), club.padEnd(18), best ? best.p.title.slice(5, 90) : "MISS");
  if (best) out[name] = best.i.thumburl;
}
writeFileSync(
  new URL("../src/data/primePhotos.json", import.meta.url),
  JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1),
);
