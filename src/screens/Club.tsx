import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useGame, cardOf } from "../store";
import { TIER_INFO, type Tier } from "../engine/catalog";
import { POS_GROUP } from "../engine/ratings";
import { CardView } from "../ui/CardView";
import { openDetail, sfx, toast } from "../ui/kit";

/* The club list is virtualised: only the visible rows of cards are ever in the DOM,
   so it stays fast with thousands of cards. */
export default function Club() {
  const club = useGame((s) => s.club), sell = useGame((s) => s.sell), set = useGame((s) => s.set);
  const [q, setQ] = useState(""), [group, setGroup] = useState(""), [tier, setTier] = useState(""), [sort, setSort] = useState("ovr");
  useEffect(() => () => { set({ club: useGame.getState().club.map((o) => (o.isNew ? { ...o, isNew: false } : o)) }); }, [set]);
  const items = useMemo(() => {
    const term = q.trim().toLowerCase();
    return club.map((o) => ({ o, c: cardOf(o.cardId) })).filter(({ c }) =>
      (!term || c.name.toLowerCase().includes(term) || c.club.toLowerCase().includes(term) || c.nation.toLowerCase().includes(term)) &&
      (!group || POS_GROUP[c.positions[0]] === group) && (!tier || c.tier === tier))
      .sort((a, b) => sort === "ovr" ? b.c.overall - a.c.overall : sort === "new" ? Number(!!b.o.isNew) - Number(!!a.o.isNew) : sort === "price" ? b.c.price - a.c.price : a.c.short.localeCompare(b.c.short));
  }, [club, q, group, tier, sort]);
  const parent = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1000);
  useEffect(() => { const ro = new ResizeObserver((e) => setW(e[0].contentRect.width)); if (parent.current) ro.observe(parent.current); return () => ro.disconnect(); }, []);
  const perRow = Math.max(2, Math.floor((w + 14) / (150 + 14)));
  const rows = Math.ceil(items.length / perRow);
  const v = useVirtualizer({ count: rows, getScrollElement: () => parent.current, estimateSize: () => 252, overscan: 3 });
  const spares = items.filter(({ c }) => (c.tier === "bronze" || c.tier === "silver" || c.tier === "gold") && c.overall < 78);
  const value = items.reduce((s, x) => s + x.c.price, 0);
  return (
    <section className="panel">
      <div className="sidehead"><h2>Collection <span className="muted">· {items.length} cards · value {value.toLocaleString()}</span></h2>
        <button className="btn danger" disabled={!spares.length} onClick={() => { if (confirm(`Quick sell ${spares.length} spare cards under 78 ?`)) { const c = sell(spares.map((x) => x.o.uid)); toast(`+${c.toLocaleString()} coins`); sfx("coin"); } }}>Quick sell {spares.length} spares</button></div>
      <div className="filters">
        <input type="search" placeholder="Search name, club, nation" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {["", "GK", "DEF", "MID", "ATT"].map((g) => <button key={g} className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>{g || "All"}</button>)}
        <select value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Tier"><option value="">All tiers</option>{(Object.keys(TIER_INFO) as Tier[]).map((t) => <option key={t} value={t}>{TIER_INFO[t].label}</option>)}</select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="ovr">Rating</option><option value="new">New first</option><option value="price">Value</option><option value="name">Name</option></select>
      </div>
      <div className="vlist" ref={parent}>
        {!items.length && <div className="empty">{club.length ? "No cards match." : "No cards yet. Open packs, and the cards you pull can show up in your drafts."}</div>}
        <div style={{ height: v.getTotalSize(), position: "relative" }}>
          {v.getVirtualItems().map((r) => (
            <div key={r.key} className="vrow" style={{ position: "absolute", top: 0, left: 0, right: 0, transform: `translateY(${r.start}px)` }}>
              {items.slice(r.index * perRow, r.index * perRow + perRow).map(({ o, c }) => (
                <CardView key={o.uid} card={c} onClick={() => openDetail(c, o.uid)} badge={o.isNew ? "NEW" : undefined} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
