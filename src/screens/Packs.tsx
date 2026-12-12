import { useState } from "react";
import { AnimatePresence } from "motion/react";
import { PackOpening, type Opened } from "../ui/PackOpening";
import { useGame } from "../store";
import { PACKS, PITY_AFTER } from "../engine/packs";
import { getCard, TIER_INFO, type Card, type Tier } from "../engine/catalog";
import { Coin, sfx, toast } from "../ui/kit";


export default function Packs() {
  const coins = useGame((s) => s.coins), buy = useGame((s) => s.buyPack), freePacks = useGame((s) => s.freePacks), since = useGame((s) => s.sincePull), best = useGame((s) => s.stats.best);
  // Preview only: localhost/#walkout=<card id>[,<card id>] replays a walkout without buying a pack.
  const [open, setOpen] = useState<Opened | null>(() => {
    const m = location.hash.match(/^#walkout=(.+)$/);
    if (!m || !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return null;
    const cards = m[1].split(",").map(getCard).filter(Boolean) as Card[];
    return cards.length ? { cards, dupes: new Set(), pity: false, pack: PACKS[PACKS.length - 1], msgs: [] } : null;
  });
  const go = (id: string, free = false) => {
    const r = buy(id, free);
    if (typeof r === "string") { toast(r); return; }
    sfx("flip"); setOpen({ ...r, pack: PACKS.find((p) => p.id === id)! });
  };
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {freePacks.length > 0 && <div className="panel freebar"><b>🎁 You have {freePacks.length} free pack{freePacks.length > 1 ? "s" : ""}</b>
        {[...new Set(freePacks)].map((id) => { const p = PACKS.find((x) => x.id === id)!; return <button key={id} className="btn go" onClick={() => go(id, true)}>Open {p.name} free{freePacks.filter((x) => x === id).length > 1 ? ` (×${freePacks.filter((x) => x === id).length})` : ""}</button>; })}</div>}
      <p className="muted" style={{ margin: 0 }}>Cards you pull go into your Collection. Trade spares in Squad Building Challenges for better packs.</p>
      <div className="packs">
        {PACKS.map((p) => (
          <article key={p.id} className="pack" style={{ "--h": p.hue } as React.CSSProperties}>
            <i className="foil" aria-hidden="true" />
            <div><h2>{p.name}</h2><p>{p.blurb}</p></div>
            <div className="odds" aria-label="Odds per card">
              <span><b>{p.count} cards</b></span>
              {Object.entries(p.odds).map(([t, n]) => <span key={t}>{TIER_INFO[t as Tier].label}<b>{n}%</b></span>)}
            </div>
            <button className="btn gold" disabled={coins < p.cost} onClick={() => go(p.id)}><Coin />{p.cost.toLocaleString()}</button>
          </article>
        ))}
      </div>
      <div className="panel pity">
        <span><b>Pity timer</b> <span className="muted">· a guaranteed 86+ if you go {PITY_AFTER} packs without one</span></span>
        <div className="bar"><i style={{ width: `${(since / PITY_AFTER) * 100}%` }} /></div>
        <span className="num">{since}/{PITY_AFTER}</span>
        <span className="pill">Best pull <b>{best || "–"}</b></span>
      </div>
      <AnimatePresence>{open && <PackOpening data={open} onDone={() => { open.msgs.forEach((m, i) => setTimeout(() => toast(m), i * 500)); setOpen(null); }} />}</AnimatePresence>
    </div>
  );
}
