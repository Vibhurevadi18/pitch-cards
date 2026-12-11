/* In-game radio: one Spotify playlist through Spotify's official embed (iFrame API), so it starts
   playing as soon as you open it. The player stays mounted once opened (only hidden), so music
   keeps going while you switch tabs. */
import { useEffect, useRef, useState } from "react";

export const PLAYLIST_ID = "6Q9GR3X8sX0m2TE46SJLga";   // open.spotify.com/playlist/<id>

interface Controller { play: () => void; togglePlay: () => void; addListener: (e: string, f: (ev: { data: { isPaused?: boolean } }) => void) => void }
interface SpotifyApi { createController: (el: HTMLElement, o: { uri: string; width: string; height: number }, cb: (c: Controller) => void) => void }
declare global { interface Window { onSpotifyIframeApiReady?: (api: SpotifyApi) => void } }

let api: Promise<SpotifyApi> | null = null;
const loadApi = () => (api ??= new Promise<SpotifyApi>((resolve) => {
  window.onSpotifyIframeApiReady = resolve;
  const s = document.createElement("script"); s.src = "https://open.spotify.com/embed/iframe-api/v1"; s.async = true; document.body.append(s);
}));

export function Radio() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  const ctrl = useRef<Controller | null>(null);

  useEffect(() => {
    if (!loaded || !mount.current) return;
    let dead = false;
    loadApi().then((a) => {
      if (dead || !mount.current) return;
      a.createController(mount.current, { uri: `spotify:playlist:${PLAYLIST_ID}`, width: "100%", height: 352 }, (c) => {
        ctrl.current = c;
        c.addListener("ready", () => c.play());
        c.addListener("playback_update", (e) => setPlaying(!e.data.isPaused));
      });
    });
    return () => { dead = true; };
  }, [loaded]);

  if (!PLAYLIST_ID) return null;
  return (
    <>
      <button className={`btn radiobtn ${open ? "on" : ""} ${playing ? "playing" : ""}`} onClick={() => { setOpen(!open); setLoaded(true); }} aria-expanded={open}>
        <span aria-hidden>📻</span> Radio{playing && <i className="eq" aria-label="playing"><b /><b /><b /></i>}
      </button>
      {loaded && (
        <aside className="radio" hidden={!open} aria-label="Radio">
          <div className="radiohead"><span className="eyebrow">📻 Deadline Day Radio</span><button className="radioclose" onClick={() => setOpen(false)} aria-label="Hide radio">✕</button></div>
          <div className="radioplayer"><div ref={mount} /></div>
          <p className="muted small">Full songs need you logged in to Spotify in this browser. Otherwise Spotify plays 30-second previews.</p>
        </aside>
      )}
    </>
  );
}
