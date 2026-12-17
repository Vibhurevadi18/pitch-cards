/* Manager profile: your name, your club's name and a badge. Shown in the header, used as your name in
   every auction (online too), with your record. Opens by itself on a first visit. */
import { useState } from "react";
import { createPortal } from "react-dom";
import { useGame } from "../store";
import { getCard } from "../engine/catalog";
import { sfx } from "./kit";

export const BADGES = ["⚽", "🦁", "🐐", "👑", "🔥", "⚡", "🦅", "🐺", "🐉", "💎", "🚀", "🎯", "🛡️", "🌪️", "🦈", "🐂"];
const SUGGEST = [
  "FC Deadline",
  "Real Mayhem",
  "Inter Panic",
  "Athletico Chaos",
  "Borussia Bank",
  "Sporting Debt",
  "AC Transfer",
];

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
        <i>{p?.badge || "⚽"}</i>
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
    best = useGame((s) => s.stats.best);
  const [name, setName] = useState(cur?.name ?? ""),
    [cname, setCname] = useState(cur?.club ?? ""),
    [badge, setBadge] = useState(cur?.badge || "⚽");
  const save = () => {
    set({ profile: { name: name.trim().slice(0, 14), club: cname.trim().slice(0, 22), badge } });
    sfx("coin");
    onClose();
  };
  const top = club
    .map((o) => getCard(o.cardId))
    .filter(Boolean)
    .sort((a, b) => b!.overall - a!.overall)[0];
  const losses = counts.auctions - counts.auctionWins;
  return (
    <div
      className="modal"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Manager profile"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <form
        className="panel profmodal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <span className="eyebrow">Manager profile</span>
        <div className="profhero">
          <i>{badge}</i>
          <div>
            <h2>{name.trim() || "Your name"}</h2>
            <p className="muted">{cname.trim() || "Your club"}</p>
          </div>
        </div>
        <label>
          Manager name
          <input
            value={name}
            maxLength={14}
            autoFocus
            placeholder="e.g. Vibhu"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Club name
          <input value={cname} maxLength={22} placeholder={SUGGEST[0]} onChange={(e) => setCname(e.target.value)} />
        </label>
        <div className="row wrap">
          {SUGGEST.map((s) => (
            <button type="button" key={s} className="chip" onClick={() => setCname(s)}>
              {s}
            </button>
          ))}
        </div>
        <b className="small">Badge</b>
        <div className="badges">
          {BADGES.map((b) => (
            <button type="button" key={b} aria-pressed={badge === b} onClick={() => setBadge(b)}>
              {b}
            </button>
          ))}
        </div>
        <div className="profstats">
          <div>
            <b className="num">
              {counts.auctionWins}–{Math.max(0, losses)}
            </b>
            <small>Auction record</small>
          </div>
          <div>
            <b className="num">{club.length}</b>
            <small>Cards</small>
          </div>
          <div>
            <b className="num">{top ? top.overall : best || "–"}</b>
            <small>{top ? top.short : "Best card"}</small>
          </div>
        </div>
        <div className="row">
          <button className="btn go big" type="submit">
            Save
          </button>
          <button className="btn big" type="button" onClick={onClose}>
            Later
          </button>
        </div>
      </form>
    </div>
  );
}
