// Saves the radio playlist's tracks to src/data/radio.json (Spotify's embed has no "next track"
// command, so the radio plays tracks one by one from this list). Run after changing the playlist:
//   npm run radio:update
import { readFileSync, writeFileSync } from "node:fs";

const id = readFileSync(new URL("../src/ui/Radio.tsx", import.meta.url), "utf8").match(/PLAYLIST_ID = "(\w+)"/)[1];
const res = await fetch(`https://open.spotify.com/embed/playlist/${id}`, { headers: { "User-Agent": "Mozilla/5.0" } });
if (!res.ok) throw new Error(`Spotify answered ${res.status}`);
const json = (await res.text()).match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s)?.[1];
if (!json) throw new Error("Track list not found on the embed page (Spotify may have changed it)");
const find = (o) =>
  o && typeof o === "object" ? (o.trackList ?? Object.values(o).map(find).find(Boolean)) : undefined;
const tracks = (find(JSON.parse(json)) ?? [])
  .filter((t) => t.isPlayable !== false)
  .map((t) => ({ uri: t.uri, title: t.title, artist: t.subtitle.replace(/ /g, " ") }));
if (!tracks.length) throw new Error("Playlist has no playable tracks");
writeFileSync(new URL("../src/data/radio.json", import.meta.url), `${JSON.stringify(tracks, null, 1)}\n`);
console.log(`Saved ${tracks.length} tracks`);
