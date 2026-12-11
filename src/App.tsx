import { lazy, Suspense, useState } from "react";
import { useGame } from "./store";
import { Coin, DetailModal, Toasts, sfx } from "./ui/kit";
import { Radio } from "./ui/Radio";
import { OBJECTIVES, levelOf } from "./engine/progress";
import Play from "./screens/Play";

const Club = lazy(() => import("./screens/Club"));
const Packs = lazy(() => import("./screens/Packs"));
const Auction = lazy(() => import("./screens/Auction"));
const Objectives = lazy(() => import("./screens/Objectives"));

export type TabId = "play" | "auction" | "packs" | "goals" | "club";
const TABS: { id: TabId; label: string }[] = [{ id: "play", label: "Draft Cup" }, { id: "auction", label: "Auction 2P" }, { id: "packs", label: "Packs" }, { id: "goals", label: "Objectives" }, { id: "club", label: "Collection" }];

export function App() {
  const [tab, setTab] = useState<TabId>("play");
  const coins = useGame((s) => s.coins), sound = useGame((s) => s.sound), set = useGame((s) => s.set);
  const newCount = useGame((s) => s.club.filter((o) => o.isNew).length), free = useGame((s) => s.freePacks.length);
  const xp = useGame((s) => s.xp); const lv = levelOf(xp);
  const claimable = useGame((s) => s.objectives.filter((o) => { const d = OBJECTIVES[o.t % OBJECTIVES.length]; return s.counts[d.key] - o.base >= d.n; }).length);
  const go = (t: TabId) => { setTab(t); sfx("tap"); window.scrollTo({ top: 0 }); };
  return (
    <div className="shell">
      <header className="top">
        <div className="brand"><i>P</i>PITCH CARDS</div>
        <nav className="tabs" role="tablist" aria-label="Sections">
          {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className="tab" onClick={() => go(t.id)}>{t.label}
            {t.id === "club" && newCount > 0 && <span className="dot" aria-label={`${newCount} new`} />}
            {t.id === "packs" && free > 0 && <span className="dot" aria-label={`${free} free packs`} />}
            {t.id === "goals" && claimable > 0 && <span className="dot" aria-label={`${claimable} rewards to claim`} />}</button>)}
        </nav>
        <div className="wallet">
          <button className="lvl" onClick={() => go("goals")} aria-label={`Level ${lv.level}`}><span>Level <b>{lv.level}</b></span><div className="bar"><i style={{ width: `${(lv.into / lv.need) * 100}%` }} /></div></button>
          <Radio />
          <span className="coins" aria-label={`${coins} coins`}><Coin />{coins.toLocaleString()}</span>
          <button className="iconbtn" onClick={() => set({ sound: !sound })} aria-label={sound ? "Mute sound" : "Unmute sound"} aria-pressed={sound}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 9h4l5-4v14l-5-4H4z" />{sound ? <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" /> : <path d="M17 9l5 6M22 9l-5 6" />}</svg>
          </button>
        </div>
      </header>
      <main>
        <Suspense fallback={<div className="empty">Loading…</div>}>
          {tab === "play" && <Play goPacks={() => go("packs")} />}
          {tab === "club" && <Club />}
          {tab === "auction" && <Auction />}
          {tab === "goals" && <Objectives goPacks={() => go("packs")} />}
          {tab === "packs" && <Packs />}
        </Suspense>
      </main>
      <DetailModal />
      <Toasts />
    </div>
  );
}
