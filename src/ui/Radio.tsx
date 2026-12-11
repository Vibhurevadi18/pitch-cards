/* In-game radio: plays the playlist's tracks one by one through Spotify's official embed
   (iFrame API), with our own previous / play-pause / next buttons, since the embed itself has
   no "next track" command. The track list comes from src/data/radio.json (npm run radio:update).
   The player stays mounted once started, so music keeps going while you switch tabs. */
import { useEffect, useRef, useState } from "react";
import TRACKS from "../data/radio.json";

export const PLAYLIST_ID = "6Q9GR3X8sX0m2TE46SJLga";   // open.spotify.com/playlist/<id>

interface Update { isPaused: boolean; position: number; duration: number }
interface Controller { play: () => void; togglePlay: () => void; loadUri: (uri: string) => void; addListener: (e: string, f: (ev: { data: Update }) => void) => void }
interface SpotifyApi { createController: (el: HTMLElement, o: { uri: string; width: string; height: number }, cb: (c: Controller) => void) => void }
declare global { interface Window { onSpotifyIframeApiReady?: (api: SpotifyApi) => void } }

let api: Promise<SpotifyApi> | null = null;
const loadApi = () => (api ??= new Promise<SpotifyApi>((resolve) => {
  window.onSpotifyIframeApiReady = resolve;
  const s = document.createElement("script"); s.src = "https://open.spotify.com/embed/iframe-api/v1"; s.async = true; document.body.append(s);
}));

/** Index of the track after `i` (or before, with step -1), wrapping around. */
export const stepTrack = (i: number, step: 1 | -1, n = TRACKS.length) => (i + step + n) % n;

export function Radio() {
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * TRACKS.length));
  const mount = useRef<HTMLDivElement>(null);
  const ctrl = useRef<Controller | null>(null);
  const ended = useRef(-1);   // track index we already auto-advanced from

  const go = (i: number) => { setIdx(i); const c = ctrl.current; if (c) { c.loadUri(TRACKS[i].uri); c.play(); } };
  const next = () => go(stepTrack(idx, 1));
  const nextRef = useRef(next); nextRef.current = next;
  const idxRef = useRef(idx); idxRef.current = idx;

  useEffect(() => {
    if (!started || !mount.current) return;
    let dead = false;
    loadApi().then((a) => {
      if (dead || !mount.current) return;
      a.createController(mount.current, { uri: TRACKS[idxRef.current].uri, width: "100%", height: 152 }, (c) => {
        ctrl.current = c;
        c.addListener("ready", () => c.play());
        c.addListener("playback_update", ({ data }) => {
          setPlaying(!data.isPaused);
          // song finished (full track, or the 30s preview): move on to the next one
          if (data.duration > 0 && data.position >= data.duration - 800 && ended.current !== idxRef.current) { ended.current = idxRef.current; nextRef.current(); }
        });
      });
    });
    return () => { dead = true; };
  }, [started]);

  if (!TRACKS.length) return null;
  const t = TRACKS[idx];
  const toggle = () => (ctrl.current ? ctrl.current.togglePlay() : setStarted(true));
  return (
    <>
      <div className="radiobar">
        <button className={`btn radiobtn ${open ? "on" : ""} ${playing ? "playing" : ""}`} onClick={() => { setOpen(!open); setStarted(true); }} aria-expanded={open}>
          <span aria-hidden>📻</span> Radio{playing && <i className="eq" aria-label="playing"><b /><b /><b /></i>}
        </button>
        {started && <>
          <button className="iconbtn" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? "⏸" : "▶"}</button>
          <button className="iconbtn" onClick={next} aria-label="Next song">⏭</button>
        </>}
      </div>
      {started && (
        <aside className="radio" hidden={!open} aria-label="Radio">
          <div className="radiohead"><span className="eyebrow">📻 Deadline Day Radio</span><button className="radioclose" onClick={() => setOpen(false)} aria-label="Hide radio">✕</button></div>
          <div className="nowplaying"><b>{t.title}</b><span className="muted">{t.artist}</span></div>
          <div className="radioctl">
            <button className="btn" onClick={() => go(stepTrack(idx, -1))} aria-label="Previous song">⏮</button>
            <button className="btn go" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? "⏸ Pause" : "▶ Play"}</button>
            <button className="btn" onClick={next} aria-label="Next song">⏭</button>
          </div>
          <div className="radioplayer"><div ref={mount} /></div>
          <p className="muted small">Song {idx + 1} of {TRACKS.length}. Full songs need you logged in to Spotify in this browser; otherwise Spotify plays 30-second previews.</p>
        </aside>
      )}
    </>
  );
}
