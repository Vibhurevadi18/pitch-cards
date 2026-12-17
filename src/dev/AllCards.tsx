/* Localhost only (#cards): every card, numbered, so the owner can mark which need a new photo or a redesign. */
import { useMemo, useState } from "react";
import { norm } from "../data/careers";
import { DEALT } from "../engine/art";
import { TIER_INFO, type Tier } from "../engine/catalog";
import { CardView } from "../ui/CardView";

const ORDER: Tier[] = [
  "goat",
  "icon",
  "toty",
  "prime",
  "future",
  "totw",
  "evo",
  "flashback",
  "rare_gold",
  "gold",
  "silver",
  "bronze",
];
// numbers are fixed here, so "#12" always means the same card whatever is filtered
const ALL = ORDER.flatMap((t) => DEALT.filter((c) => c.tier === t).sort((a, b) => b.overall - a.overall)).map(
  (card, i) => ({ card, n: i + 1 }),
);
const NEXT: Record<string, string | undefined> = { "": "photo", photo: "redesign", redesign: undefined };
const TINT: Record<string, string> = { photo: "#ffb23e", redesign: "#ff4d6d" };
const btn = {
  font: "600 14px system-ui",
  padding: "8px 14px",
  borderRadius: 8,
  border: "1px solid #444",
  background: "#1b1d24",
  color: "#fff",
  cursor: "pointer",
} as const;

export default function AllCards() {
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    JSON.parse(localStorage.getItem("cardmarks") ?? "{}"),
  );
  const [q, setQ] = useState(""),
    [tier, setTier] = useState(""),
    [copied, setCopied] = useState(false);
  const tap = (id: string) => {
    const m = { ...marks },
      v = NEXT[m[id] ?? ""];
    if (v) m[id] = v;
    else delete m[id];
    setMarks(m);
    setCopied(false);
    localStorage.setItem("cardmarks", JSON.stringify(m));
  };
  const shown = useMemo(
    () =>
      ALL.filter(
        ({ card, n }) =>
          (!tier || (tier === "marked" ? marks[card.id] : card.tier === tier)) &&
          (q.startsWith("#") ? `#${n}` === q.trim() : norm(`${card.name} ${card.club}`).includes(norm(q))),
      ),
    [q, tier, marks],
  );
  const list = (k: string) =>
    ALL.filter(({ card }) => marks[card.id] === k)
      .map(({ card, n }) => `#${n} ${card.name} (${TIER_INFO[card.tier].label} ${card.overall})`)
      .join(", ") || "none";
  const count = (k: string) => Object.values(marks).filter((v) => v === k).length;
  return (
    <main style={{ background: "#0c0d12", color: "#fff", minHeight: "100vh", font: "15px system-ui" }}>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "#0c0d12",
          borderBottom: "1px solid #333",
          padding: 14,
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <b>
          {shown.length} of {ALL.length} cards
        </b>
        <input
          aria-label="Search"
          placeholder="Search player, club or #number"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ ...btn, cursor: "text", width: 250 }}
        />
        <select aria-label="Card type" value={tier} onChange={(e) => setTier(e.target.value)} style={btn}>
          <option value="">All types</option>
          <option value="marked">Only marked</option>
          {ORDER.filter((t) => ALL.some((a) => a.card.tier === t)).map((t) => (
            <option key={t} value={t}>
              {TIER_INFO[t].label}
            </option>
          ))}
        </select>
        <span>
          Tap once: <b style={{ color: TINT.photo }}>new photo ({count("photo")})</b>. Twice:{" "}
          <b style={{ color: TINT.redesign }}>redesign ({count("redesign")})</b>. Three times: clear.
        </span>
        <button
          style={{ ...btn, background: "#fff", color: "#000" }}
          onClick={() =>
            navigator.clipboard
              .writeText(`New photo: ${list("photo")}\nRedesign: ${list("redesign")}`)
              .then(() => setCopied(true))
          }
        >
          {copied ? "Copied, paste it to Claude" : "Copy my list"}
        </button>
      </header>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, 166px)",
          gap: 14,
          padding: 18,
          justifyContent: "center",
        }}
      >
        {shown.map(({ card, n }) => {
          const m = marks[card.id];
          return (
            <div
              key={card.id}
              style={{
                contentVisibility: "auto",
                containIntrinsicSize: "166px 250px",
                padding: 8,
                borderRadius: 12,
                background: m ? TINT[m] : "transparent",
                color: m ? "#000" : "#fff",
              }}
            >
              <CardView card={card} size="sm" className="allc" tilt={false} onClick={() => tap(card.id)} />
              <div style={{ marginTop: 6, fontWeight: 700 }}>
                #{n}
                {m && ` · ${m === "photo" ? "new photo" : "redesign"}`}
              </div>
            </div>
          );
        })}
      </div>
      <style>{".card.allc{--w:150px}"}</style>
    </main>
  );
}
