import { it } from "vitest";
import { writeFileSync } from "node:fs";
import { ROSTER, ICONS } from "./roster";
import { findPhotoPage } from "../ui/photos";
const realFetch = globalThis.fetch;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
globalThis.fetch = (async (u: string) => {
  for (let k = 0; ; k++) {
    await sleep(250);
    const r = await realFetch(u, { headers: { "User-Agent": "pitch-cards-photo-check/1.0 (generic research script)" } });
    if (r.status !== 429 || k > 6) return r;
    await sleep(2000 * (k + 1));
  }
}) as typeof fetch;
it.skipIf(!process.env.OUT)("live photo lookup (dev script: OUT=file npx vitest run photo-live)", async () => {
  const lines = `${ROSTER}\n${ICONS}`.trim().split("\n").filter((l) => l.includes("|")).map((l) => l.split("|").map((s) => s.trim()));
  const out: string[] = [];
  let i = 0;
  async function worker() {
    while (i < lines.length) {
      const [name, club, nation, pos] = lines[i++];
      let r: string;
      try { const p = await findPhotoPage(name, club); r = p ? `${p.thumbnail ? "IMG" : "NOIMG"}\t${p.title}\t${p.description}` : "MISS"; } catch (e) { r = `ERR ${e}`; }
      out.push(`${name}\t${club}\t${nation}\t${pos}\t${r}`);
    }
  }
  await Promise.all([1].map(worker));
  writeFileSync(process.env.OUT!, out.sort().join("\n"));
}, 3600000);
