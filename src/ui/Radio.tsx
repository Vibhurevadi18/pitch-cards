/* In-game radio: Spotify's official embed player for one playlist. The iframe stays mounted
   once opened (only hidden), so music keeps playing while you switch tabs. */
import { useState } from "react";

export const PLAYLIST_ID = "6Q9GR3X8sX0m2TE46SJLga";   // open.spotify.com/playlist/<id>

export function Radio() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  if (!PLAYLIST_ID) return null;
  return (
    <>
      <button className={`iconbtn ${open ? "on" : ""}`} onClick={() => { setOpen(!open); setLoaded(true); }} aria-label={open ? "Hide radio" : "Open radio"} aria-expanded={open} title="Radio">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
      </button>
      {loaded && (
        <aside className="radio" hidden={!open} aria-label="Radio">
          <div className="radiohead"><span className="eyebrow">📻 Pitch Cards Radio</span><button className="radioclose" onClick={() => setOpen(false)} aria-label="Hide radio">✕</button></div>
          <iframe title="Pitch Cards Radio playlist" src={`https://open.spotify.com/embed/playlist/${PLAYLIST_ID}?theme=0`} width="100%" height="352" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" />
          <p className="muted small">Log in to Spotify in this browser for full songs. Otherwise you hear 30-second previews.</p>
        </aside>
      )}
    </>
  );
}
