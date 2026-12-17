import { norm } from "../data/careers";
import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useGame, cardOf, extraCopies, sellValue } from "../store";
import { ManagerList } from "../ui/Managers";
import { MANAGERS } from "../data/managers";
import { TIER_INFO, type Tier } from "../engine/catalog";
import { POS_GROUP } from "../engine/ratings";
import { CardView } from "../ui/CardView";
import { ask, openDetail, sfx, toast } from "../ui/kit";

/* The club list is virtualised: only the visible rows of cards are ever in the DOM,
   so it stays fast with thousands of cards. */
export default function Club() {
  const [view, setView] = useState<"players" | "managers">("players"),
    hired = useGame((s) => s.managers.length);
  const tabs = (
    <div className="row wrap quizswitch">
      <button
        className={`btn ${view === "players" ? "go" : ""}`}
        aria-pressed={view === "players"}
        onClick={() => setView("players")}
      >
        Players
      </button>
      <button
        className={`btn ${view === "managers" ? "go" : ""}`}
        aria-pressed={view === "managers"}
        onClick={() => setView("managers")}
      >
        Managers {hired}/{MANAGERS.length}
      </button>
    </div>
  );
  if (view === "managers")
    return (
      <section className="panel">
        {tabs}
        <h2>Managers</h2>
        <p className="muted small">Hire once, keep forever. The one in charge leads your XI.</p>
        <ManagerList />
      </section>
    );
  return <Players tabs={tabs} />; // its own component: it measures its width when it mounts
}
function Players({ tabs }: { tabs: React.ReactNode }) {
  const club = useGame((s) => s.club);
  const sell = useGame((s) => s.sell),
    set = useGame((s) => s.set);
  const [q, setQ] = useState(""),
    [group, setGroup] = useState(""),
    [tier, setTier] = useState(""),
    [sort, setSort] = useState("ovr");
  useEffect(
    () => () => {
      set({ club: useGame.getState().club.map((o) => (o.isNew ? { ...o, isNew: false } : o)) });
    },
    [set],
  );
  const items = useMemo(() => {
    const term = norm(q); // accent-blind: "ozil" finds Özil, "modric" finds Modrić
    return club
      .map((o) => ({ o, c: cardOf(o.cardId) }))
      .filter(
        ({ c }) =>
          (!term || norm(`${c.name} ${c.short} ${c.club} ${c.nation}`).includes(term)) &&
          (!group || POS_GROUP[c.positions[0]] === group) &&
          (!tier || c.tier === tier),
      )
      .sort((a, b) =>
        sort === "ovr"
          ? b.c.overall - a.c.overall
          : sort === "new"
            ? Number(!!b.o.isNew) - Number(!!a.o.isNew)
            : sort === "price"
              ? b.c.price - a.c.price
              : a.c.short.localeCompare(b.c.short),
      );
  }, [club, q, group, tier, sort]);
  const parent = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1000);
  useEffect(() => {
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    if (parent.current) ro.observe(parent.current);
    return () => ro.disconnect();
  }, []);
  const perRow = Math.max(2, Math.floor((w + 14) / (150 + 14)));
  const rows = Math.ceil(items.length / perRow);
  const v = useVirtualizer({
    count: rows,
    getScrollElement: () => parent.current,
    estimateSize: () => 252,
    overscan: 3,
  });
  const spares = items.filter(
    ({ c }) => (c.tier === "bronze" || c.tier === "silver" || c.tier === "gold") && c.overall < 78,
  );
  const value = items.reduce((s, x) => s + x.c.price, 0);
  // duplicates: lower versions of a player you own a better one of
  const dupes = useMemo(() => extraCopies(club), [club]);
  const [picking, setPicking] = useState(false),
    [picked, setPicked] = useState<Set<string>>(new Set());
  const toggle = (uid: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(uid)) n.delete(uid);
      else n.add(uid);
      return n;
    });
  const sellNow = (uids: string[], title: string, text: string) => {
    if (!uids.length) return;
    const ids = new Set(uids),
      cards = club
        .filter((o) => ids.has(o.uid))
        .map((o) => cardOf(o.cardId))
        .sort((a, b) => b.overall - a.overall);
    ask({ title, text, yes: "Sell", no: "Keep them", cards, coins: sellValue(cards), onYes: () => sold(uids) });
  };
  const sold = (uids: string[]) => {
    const c = sell(uids);
    toast(`Sold ${uids.length} card${uids.length > 1 ? "s" : ""} · +${c.toLocaleString()} coins`);
    sfx("coin");
    setPicked(new Set());
  };
  const exitPick = () => {
    setPicking(false);
    setPicked(new Set());
  };
  return (
    <section className="panel">
      {tabs}
      <div className="sidehead">
        <h2>
          Collection{" "}
          <span className="muted">
            · {items.length === club.length ? club.length : `${items.length} of ${club.length}`} cards · value{" "}
            {value.toLocaleString()}
          </span>
        </h2>
        <div className="row wrap">
          <button className="btn" aria-pressed={picking} onClick={() => (picking ? exitPick() : setPicking(true))}>
            {picking ? "Done" : "Select"}
          </button>
          <button
            className="btn danger"
            disabled={!dupes.length}
            onClick={() =>
              sellNow(
                dupes,
                `Sell ${dupes.length} duplicate${dupes.length > 1 ? "s" : ""}?`,
                "The best prime and best current card of each player stay.",
              )
            }
          >
            Sell {dupes.length} duplicates
          </button>
          <button
            className="btn danger"
            disabled={!spares.length}
            onClick={() =>
              sellNow(
                spares.map((x) => x.o.uid),
                `Sell ${spares.length} spare${spares.length > 1 ? "s" : ""}?`,
                "Every bronze, silver and gold card rated under 78 in this list.",
              )
            }
          >
            Sell {spares.length} spares
          </button>
        </div>
      </div>
      {picking && (
        <div className="pickbar">
          <b>{picked.size} selected</b>
          <button className="btn" onClick={() => setPicked(new Set(items.map((x) => x.o.uid)))}>
            Select all shown ({items.length})
          </button>
          <button className="btn" disabled={!picked.size} onClick={() => setPicked(new Set())}>
            Clear
          </button>
          <button
            className="btn go"
            disabled={!picked.size}
            onClick={() =>
              sellNow([...picked], `Sell ${picked.size} card${picked.size > 1 ? "s" : ""}?`, "The cards you selected.")
            }
          >
            Sell selected
          </button>
        </div>
      )}
      <div className="filters">
        <input
          type="search"
          placeholder="Search name, club, nation"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search"
        />
        {["", "GK", "DEF", "MID", "ATT"].map((g) => (
          <button key={g} className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>
            {g || "All"}
          </button>
        ))}
        <select value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Tier">
          <option value="">All tiers</option>
          {(Object.keys(TIER_INFO) as Tier[]).map((t) => (
            <option key={t} value={t}>
              {TIER_INFO[t].label}
            </option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="ovr">Rating</option>
          <option value="new">New first</option>
          <option value="price">Value</option>
          <option value="name">Name</option>
        </select>
      </div>
      <div className="vlist" ref={parent}>
        {!items.length && (
          <div className="empty">
            {club.length
              ? "No cards match."
              : "No cards yet. Open packs, and the cards you pull can show up in your drafts."}
          </div>
        )}
        <div style={{ height: v.getTotalSize(), position: "relative" }}>
          {v.getVirtualItems().map((r) => (
            <div
              key={r.key}
              className="vrow"
              style={{ position: "absolute", top: 0, left: 0, right: 0, transform: `translateY(${r.start}px)` }}
            >
              {items.slice(r.index * perRow, r.index * perRow + perRow).map(({ o, c }) => (
                <CardView
                  key={o.uid}
                  card={c}
                  className={picking && picked.has(o.uid) ? "picked" : ""}
                  onClick={() => (picking ? toggle(o.uid) : openDetail(c, o.uid))}
                  badge={picking ? (picked.has(o.uid) ? "✓" : undefined) : o.isNew ? "NEW" : undefined}
                  label={picking ? `${picked.has(o.uid) ? "Deselect" : "Select"} ${c.name}` : undefined}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
