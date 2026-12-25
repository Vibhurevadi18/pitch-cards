/* Manager profile: a TV broadcast name plate with the season's numbers; editing uses the manager ID form.
   Shown in the header, used as your name in every auction (online too). Opens by itself on a first visit. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGame } from "../store";
import { getCard } from "../engine/catalog";
import { levelOf } from "../engine/progress";
import { MANAGERS, getManager } from "../data/managers";
import { sfx } from "./kit";
import { SaveLine } from "./Account";

const INK: Record<string, string> = {
  lime: "#b6f24a",
  sky: "#4cc9ff",
  gold: "#ffcf4a",
  coral: "#ff5f6d",
  violet: "#8b6bff",
  white: "#eef3ff",
};
const SHAPES: Record<string, string> = {
  shield: "M12 10 H88 V62 C88 88 68 106 50 112 C32 106 12 88 12 62 Z",
  round: "M50 12 A46 46 0 1 1 49.9 12 Z",
  hex: "M50 6 L92 30 V84 L50 110 L8 84 V30 Z",
  diamond: "M50 4 L94 58 L50 112 L6 58 Z",
};
/** Stored in the profile as "shape-colour". Old emoji badges fall back to the first crest. */
export const BADGES = [
  "shield-lime",
  "shield-gold",
  "shield-sky",
  "round-coral",
  "round-lime",
  "round-violet",
  "hex-sky",
  "hex-gold",
  "hex-coral",
  "diamond-violet",
  "diamond-white",
  "diamond-lime",
];
/* Real managers only. The My XI list also holds two fictional ones, which stay out of the favourite picker. */
const FAVS = MANAGERS.filter((m) => m.id !== "ted-lasso" && m.id !== "coach-beard");

const monogram = (t: string) => {
  const w = t.trim().split(/\s+/).filter(Boolean);
  return ((w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0]?.slice(0, 2)) || "FC").toUpperCase();
};

/** Designed club crest in the game palette: outer shape, inner ring, monogram. */
export function ManagerCrest({ badge, text, className = "" }: { badge?: string; text: string; className?: string }) {
  const [shape, col] = (BADGES.includes(badge ?? "") ? badge! : BADGES[0]).split("-");
  const ink = INK[col];
  const d = SHAPES[shape];
  return (
    <svg className={`mcrest ${className}`} viewBox="0 0 100 120" aria-hidden="true">
      <path d={d} fill="#0a1120" stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      <path
        d={d}
        transform="translate(50 59) scale(.8) translate(-50 -59)"
        fill={ink}
        fillOpacity=".14"
        stroke={ink}
        strokeOpacity=".7"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <text x="50" y="71" textAnchor="middle" fill={ink} fontFamily="var(--fd)" fontWeight="800" fontSize="40">
        {monogram(text)}
      </text>
    </svg>
  );
}

export function ProfileButton() {
  const p = useGame((s) => s.profile);
  // someone opening a friend's invite goes straight into the game
  const [open, setOpen] = useState(!p?.name && !location.hash);
  return (
    <>
      <button
        className="profchip"
        onClick={() => {
          setOpen(true);
          sfx("tap");
        }}
        aria-label="Edit your manager profile"
      >
        <i>
          <ManagerCrest badge={p?.badge} text={p?.club || p?.name || ""} />
        </i>
        <span>
          <b>{p?.name || "Set your name"}</b>
          {p?.club && <small>{p.club}</small>}
        </span>
      </button>
      {open && createPortal(<ProfileModal onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function ProfileModal({ onClose }: { onClose: () => void }) {
  const cur = useGame((s) => s.profile),
    set = useGame((s) => s.set);
  const counts = useGame((s) => s.counts),
    club = useGame((s) => s.club),
    xp = useGame((s) => s.xp);
  const [editing, setEditing] = useState(!cur?.name);
  const [name, setName] = useState(cur?.name ?? ""),
    [cname, setCname] = useState(cur?.club ?? ""),
    [fav, setFav] = useState(cur?.fav),
    [badge, setBadge] = useState(BADGES.includes(cur?.badge ?? "") ? cur!.badge : BADGES[0]);
  const dlg = useRef<HTMLDivElement>(null),
    opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    return () => (opener.current as HTMLElement | null)?.focus?.();
  }, []);
  // switching to the form removes the button that had focus: move it, or Escape and Tab stop working
  useEffect(() => dlg.current?.querySelector<HTMLElement>(editing ? "input" : "button")?.focus(), [editing]);
  const trap = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return onClose();
    if (e.key !== "Tab" || !dlg.current) return;
    const f = [...dlg.current.querySelectorAll<HTMLElement>("button,input,select")].filter(
      (x) => !x.hasAttribute("disabled"),
    );
    if (!f.length) return;
    const first = f[0],
      last = f[f.length - 1];
    const end = e.shiftKey ? document.activeElement === first : document.activeElement === last;
    if (!end) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  };
  const save = () => {
    set({ profile: { name: name.trim().slice(0, 14), club: cname.trim().slice(0, 22), badge, fav } });
    sfx("coin");
    onClose();
  };
  const top = club
    .map((o) => getCard(o.cardId))
    .filter(Boolean)
    .sort((a, b) => b!.overall - a!.overall)[0];
  const losses = Math.max(0, counts.auctions - counts.auctionWins);
  const lv = levelOf(xp);
  const shownName = name.trim() || "Your name",
    shownClub = cname.trim() || "Your club";
  const mgr = getManager(cur?.fav);
  return (
    <div
      className="modal"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profname"
      ref={dlg}
      onKeyDown={trap}
    >
      {editing ? (
        <form
          className="bc bc-edit"
          onClick={(e) => e.stopPropagation()}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="bc-top">
            <span className="bc-air">
              <b>{cur?.name ? "Edit profile" : "Create your manager"}</b>
            </span>
            <button type="button" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
          <div className="bc-id">
            <div className="bc-plate">
              <i>
                <ManagerCrest badge={badge} text={cname || name} />
              </i>
              <h2 id="profname">{shownName}</h2>
            </div>
            <p className="bc-sub">
              <b>Manager</b>
              <span>{shownClub}</span>
            </p>
          </div>
          <label>
            Manager name
            <input value={name} maxLength={14} placeholder="e.g. Vibhu" onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Club name
            <input value={cname} maxLength={22} placeholder="FC Deadline" onChange={(e) => setCname(e.target.value)} />
          </label>
          <label>
            Favourite manager
            <select value={fav ?? ""} onChange={(e) => setFav(e.target.value || undefined)}>
              <option value="">None</option>
              {FAVS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <div role="group" aria-label="Crest" className="bc-crests">
            {BADGES.map((b) => (
              <button
                type="button"
                key={b}
                aria-pressed={badge === b}
                aria-label={`${b.split("-")[0]} crest, ${b.split("-")[1]}`}
                onClick={() => setBadge(b)}
              >
                <ManagerCrest badge={b} text={cname || name} />
              </button>
            ))}
          </div>
          <button className="btn go" type="submit">
            Save
          </button>
          <SaveLine />
        </form>
      ) : (
        <div className="bc" onClick={(e) => e.stopPropagation()}>
          <div className="bc-top">
            <span className="bc-air">
              Baller Street FC · <b>Manager profile</b>
            </span>
            <button type="button" onClick={() => setEditing(true)}>
              Edit profile
            </button>
            <button type="button" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
          <div className="bc-id">
            <span className="bc-num" aria-hidden="true">
              {lv.level}
            </span>
            <div className="bc-plate">
              <i>
                <ManagerCrest badge={badge} text={cname || name} />
              </i>
              <h2 id="profname">{shownName}</h2>
            </div>
            <p className="bc-sub">
              <b>Manager</b>
              <span>{shownClub}</span>
            </p>
            <div className="bc-xp">
              <span>Level {lv.level}</span>
              <span>
                {lv.into.toLocaleString()} / {lv.need.toLocaleString()} XP
              </span>
            </div>
            <div
              className="bc-bar"
              role="progressbar"
              aria-label="Level progress"
              aria-valuemin={0}
              aria-valuemax={lv.need}
              aria-valuenow={lv.into}
            >
              <i style={{ width: `${Math.min(100, (lv.into / lv.need) * 100)}%` }} />
            </div>
            <SaveLine />
          </div>
          <div className="bc-table">
            <div className="bc-row bc-hd">
              <span>Season so far</span>
              <em>LVL {lv.level}</em>
            </div>
            <div className="bc-row">
              <span>Auction record</span>
              <strong>
                {counts.auctionWins}-{losses} <small>W-L</small>
              </strong>
              {counts.auctions > 0 && (
                <div className="bc-wl" aria-hidden="true">
                  <i style={{ flexGrow: counts.auctionWins }} />
                  <i style={{ flexGrow: losses }} />
                </div>
              )}
            </div>
            <div className="bc-row">
              <span>Cards in club</span>
              <strong>{club.length.toLocaleString()}</strong>
            </div>
            <div className="bc-row bc-who">
              <i className="bc-ovr">{top ? top.overall : "-"}</i>
              <div>
                <b>{top ? top.name : "No cards yet"}</b>
                <small>{top ? `Top card · ${top.positions[0]}` : "Open a pack to sign your first star"}</small>
              </div>
            </div>
            <div className="bc-row bc-who">
              <i className="bc-mono">
                <span>{mgr ? monogram(mgr.name) : "?"}</span>
              </i>
              <div>
                <b>{mgr ? mgr.name : "No favourite yet"}</b>
                <small>{mgr ? `Favourite manager · ${mgr.style}` : "Pick a favourite manager in Edit profile"}</small>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
