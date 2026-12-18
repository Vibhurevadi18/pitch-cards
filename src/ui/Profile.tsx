/* Manager profile: a FUT-style manager ID. Your best card is the hero; name, club and crest sit beside it.
   Shown in the header, used as your name in every auction (online too). Opens by itself on a first visit. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGame } from "../store";
import { getCard } from "../engine/catalog";
import { levelOf } from "../engine/progress";
import { CardView } from "./CardView";
import { sfx } from "./kit";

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
const SUGGEST = ["FC Deadline", "Real Mayhem", "Inter Panic", "Athletico Chaos", "Borussia Bank"];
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
  const [open, setOpen] = useState(!p?.name);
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
    [badge, setBadge] = useState(BADGES.includes(cur?.badge ?? "") ? cur!.badge : BADGES[0]);
  const dlg = useRef<HTMLDivElement>(null),
    opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    dlg.current?.querySelector<HTMLElement>(editing ? "input" : "button")?.focus();
    return () => (opener.current as HTMLElement | null)?.focus?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const trap = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return onClose();
    if (e.key !== "Tab" || !dlg.current) return;
    const f = [...dlg.current.querySelectorAll<HTMLElement>("button,input")].filter((x) => !x.hasAttribute("disabled"));
    if (!f.length) return;
    const first = f[0],
      last = f[f.length - 1];
    const end = e.shiftKey ? document.activeElement === first : document.activeElement === last;
    if (!end) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  };
  const save = () => {
    set({ profile: { name: name.trim().slice(0, 14), club: cname.trim().slice(0, 22), badge } });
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
      <form
        className="profmodal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <span className="eyebrow">Manager ID</span>
        <div className="pm-body">
          <div className="pm-stage">
            {top ? (
              <CardView card={top} size="lg" tilt />
            ) : (
              <div className="pm-empty">
                <b>No cards yet</b>
                <small>Open a pack. Your best card lands here.</small>
              </div>
            )}
            <span className="pm-tag">{top ? "Best card" : ""}</span>
          </div>
          <div className="pm-id">
            <div className="pm-head">
              <ManagerCrest badge={badge} text={cname || name} className="pm-crest" />
              <div>
                <h2 id="profname">{shownName}</h2>
                <p>{shownClub}</p>
              </div>
            </div>
            <div className="pm-lv">
              <div className="pm-lvrow">
                <b>LVL {lv.level}</b>
                <small>
                  {lv.into} / {lv.need} XP
                </small>
              </div>
              <div
                className="pm-bar"
                role="progressbar"
                aria-label="Level progress"
                aria-valuemin={0}
                aria-valuemax={lv.need}
                aria-valuenow={lv.into}
              >
                <i style={{ width: `${Math.min(100, (lv.into / lv.need) * 100)}%` }} />
              </div>
            </div>
            <dl className="pm-stats">
              <div>
                <dd>
                  {counts.auctionWins}-{losses}
                </dd>
                <dt>Auctions</dt>
              </div>
              <div>
                <dd>{club.length}</dd>
                <dt>Cards</dt>
              </div>
              <div>
                <dd>{top ? top.overall : "-"}</dd>
                <dt>Top rated</dt>
              </div>
            </dl>
            {editing ? (
              <div className="pm-edit">
                <label>
                  Manager name
                  <input
                    value={name}
                    maxLength={14}
                    placeholder="e.g. Vibhu"
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  Club name
                  <input
                    value={cname}
                    maxLength={22}
                    list="pm-clubs"
                    placeholder={SUGGEST[0]}
                    onChange={(e) => setCname(e.target.value)}
                  />
                  <datalist id="pm-clubs">
                    {SUGGEST.map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                </label>
                <div role="group" aria-label="Crest" className="pm-crests">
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
              </div>
            ) : null}
            <div className="pm-actions">
              {editing ? (
                <button className="btn go big" type="submit">
                  Save
                </button>
              ) : (
                <>
                  <button className="btn go big" type="button" onClick={() => setEditing(true)} aria-expanded={false}>
                    Edit ID
                  </button>
                  <button className="btn big" type="button" onClick={onClose}>
                    Close
                  </button>
                </>
              )}
              {editing && (
                <button className="btn big" type="button" onClick={onClose}>
                  Later
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
