import { ProfileButton } from "./ui/Profile";
import { AccountChip, GuestPrompt, SyncChoice } from "./ui/Account";
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { useGame } from "./store";
import { ask, AskModal, closeDetail, Coin, DetailModal, Toasts, sfx } from "./ui/kit";
import { Radio } from "./ui/Radio";
import "./screens/home.css"; // the site theme: needed by every screen, also when an invite link skips Home
import { OBJECTIVES, levelOf } from "./engine/progress";

const Auction = lazy(() => import("./screens/Auction"));
const Club = lazy(() => import("./screens/Club"));
const Packs = lazy(() => import("./screens/Packs"));
const Objectives = lazy(() => import("./screens/Objectives"));
const Quiz = lazy(() => import("./screens/Quiz"));
const Home = lazy(() => import("./screens/Home"));
const Combined = lazy(() => import("./screens/Combined"));
const XI = lazy(() => import("./screens/XI"));
const Battle = lazy(() => import("./screens/Battle"));

/** 42,000 stays as is; 7,733,286 becomes 7.73M so the header never overflows. */
const compact = (n: number) => (n < 1e6 ? n.toLocaleString() : `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)}M`);

export type TabId = "home" | "auction" | "xi" | "combined" | "battle" | "quiz" | "packs" | "goals" | "club";
const TABS: { id: TabId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "auction", label: "Auction" },
  { id: "xi", label: "My XI" },
  { id: "battle", label: "Pack Battle" },
  { id: "quiz", label: "Quiz" },
  { id: "packs", label: "Packs" },
  { id: "goals", label: "Objectives" },
  { id: "club", label: "Collection" },
];

/** An auction or match under way: leaving it any way at all throws it away, so ask first. */
const playing = () => !!document.querySelector(".auc, .pm3");
const covered = () => !!document.querySelector(".opening, .lk, .modal, .overlay, dialog[open]");

/** A screen that crashes, or whose file is gone after a new release, must not take the whole game with it. */
class Screen extends Component<{ children: ReactNode }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <section className="stagebox panel waitroom" role="alert">
        <h2>That didn't load</h2>
        <p className="muted">The game may have been updated. Your club is safe.</p>
        <button className="btn go" onClick={() => location.reload()}>
          Reload
        </button>
      </section>
    );
  }
}

export function App() {
  const [tab, setTab] = useState<TabId>(() =>
    location.hash.startsWith("#join=")
      ? "auction"
      : location.hash.startsWith("#xi=")
        ? "xi"
        : location.hash.startsWith("#cxi=")
          ? "combined"
          : location.hash.startsWith("#pb=")
            ? "battle"
            : /^#(duel|who)=/i.test(location.hash)
              ? "quiz"
              : "home",
  );
  const coins = useGame((s) => s.coins),
    sound = useGame((s) => s.sound),
    commentary = useGame((s) => s.commentary),
    set = useGame((s) => s.set);
  const newCount = useGame((s) => s.club.filter((o) => o.isNew).length),
    free = useGame((s) => s.freePacks.length);
  const xp = useGame((s) => s.xp);
  const lv = levelOf(xp);
  const claimable = useGame(
    (s) =>
      s.objectives.filter((o) => {
        const d = OBJECTIVES[o.t % OBJECTIVES.length];
        return s.counts[d.key] - o.base >= d.n;
      }).length,
  );
  // a My XI match left mid-broadcast (another tab picked) pays out now, not whenever you come back
  useEffect(() => {
    if (tab !== "xi") useGame.getState().xiSettle();
    // phones: the tab row scrolls, so bring the open tab to the middle
    const el = document.querySelector<HTMLElement>('.tab[aria-selected="true"]'),
      row = el?.parentElement;
    if (el && row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
  }, [tab]);
  const show = (t: TabId) => {
    closeDetail();
    setTab(t);
    sfx("tap");
    window.scrollTo({ top: 0 });
  };
  const leaveFirst = (then: () => void) =>
    playing()
      ? ask({
          title: "Leave this game?",
          text: "You lose your squad and this match.",
          yes: "Leave",
          no: "Stay",
          onYes: then,
        })
      : then();
  const go = (t: TabId) => {
    if (t === tab) return;
    leaveFirst(() => {
      history.pushState({ tab: t }, "", location.pathname);
      show(t);
    });
  };
  // the browser's back button walks back through the tabs, and never out of a game without asking
  useEffect(() => history.replaceState({ tab }, ""), []);
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      if (playing()) history.pushState({ tab }, "");
      leaveFirst(() => show(e.state?.tab ?? "home"));
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (playing()) e.preventDefault();
    };
    // an invite link pasted into a tab that is already open only changes the hash: start again from it
    const hash = () => {
      if (/^#(join|xi|cxi|pb|duel|who)=/i.test(location.hash)) location.reload();
    };
    addEventListener("popstate", back);
    addEventListener("beforeunload", unload);
    addEventListener("hashchange", hash);
    return () => {
      removeEventListener("popstate", back);
      removeEventListener("beforeunload", unload);
      removeEventListener("hashchange", hash);
    };
  });
  // Q / E switch tabs like a controller's shoulder buttons (not while typing or playing: E is a match key)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (
        playing() ||
        covered() ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")
      )
        return;
      const d = e.key.toLowerCase() === "e" ? 1 : e.key.toLowerCase() === "q" ? -1 : 0;
      if (!d) return;
      const i = TABS.findIndex((x) => x.id === tab);
      go(TABS[(i + d + TABS.length) % TABS.length].id);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  });
  return (
    <div className="shell">
      <header className="top">
        <button className="brand" onClick={() => go("home")} aria-label="Home">
          <i>B</i>BALLER STREET FC
        </button>
        <nav className="tabs" role="tablist" aria-label="Sections">
          <kbd className="shoulder" aria-hidden="true">
            Q
          </kbd>
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className="tab" onClick={() => go(t.id)}>
              {t.label}
              {t.id === "club" && newCount > 0 && <span className="dot" role="img" aria-label={`${newCount} new`} />}
              {t.id === "packs" && free > 0 && <span className="dot" role="img" aria-label={`${free} free packs`} />}
              {t.id === "goals" && claimable > 0 && (
                <span className="dot" role="img" aria-label={`${claimable} rewards to claim`} />
              )}
            </button>
          ))}
          <kbd className="shoulder" aria-hidden="true">
            E
          </kbd>
        </nav>
        <div className="wallet">
          <button className="lvl" onClick={() => go("goals")} aria-label={`Level ${lv.level}`}>
            <span>
              Level <b>{lv.level}</b>
            </span>
            <div className="bar">
              <i style={{ width: `${(lv.into / lv.need) * 100}%` }} />
            </div>
          </button>
          <ProfileButton />
          <AccountChip />
          <Radio />
          <span
            className="coins"
            role="img"
            aria-label={`${coins.toLocaleString()} coins`}
            title={coins.toLocaleString()}
          >
            <Coin />
            {compact(coins)}
          </span>
          <button
            className="iconbtn"
            onClick={() => set({ sound: !sound })}
            aria-label={sound ? "Mute sound" : "Unmute sound"}
            aria-pressed={sound}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            >
              <path d="M4 9h4l5-4v14l-5-4H4z" />
              {sound ? <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" /> : <path d="M17 9l5 6M22 9l-5 6" />}
            </svg>
          </button>
          {sound && (
            <button
              className="iconbtn"
              onClick={() => set({ commentary: !commentary })}
              aria-label="Match commentary"
              aria-pressed={commentary}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4" />
                {!commentary && <path d="M4 4l16 16" />}
              </svg>
            </button>
          )}
        </div>
      </header>
      <GuestPrompt />
      <main>
        <Screen key={tab}>
          <Suspense fallback={<div className="empty">Loading…</div>}>
            {tab === "club" && <Club />}
            {tab === "home" && <Home go={go} />}
            {tab === "combined" && <Combined />}
            {tab === "battle" && <Battle />}
            {tab === "auction" && <Auction />}
            {tab === "goals" && <Objectives goPacks={() => go("packs")} />}
            {tab === "packs" && <Packs />}
            {tab === "quiz" && <Quiz />}
            {tab === "xi" && <XI goPacks={() => go("packs")} />}
          </Suspense>
        </Screen>
      </main>
      <footer className="foot">
        <p>
          <span>
            Developed by <b>Vibhu</b>
          </span>
          <span>
            Commentary by{" "}
            <a href="https://elevenlabs.io" target="_blank" rel="noreferrer">
              elevenlabs.io
            </a>
          </span>
        </p>
        {/* textLength: the name always fills the margins, whatever the screen or font; x hides the gap beside the B */}
        <svg viewBox="0 0 1000 86" aria-hidden="true">
          <defs>
            <linearGradient id="foot-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".28" />
              <stop offset="1" stopColor="#fff" stopOpacity=".06" />
            </linearGradient>
          </defs>
          <text x="-7" y="82" textLength="1010" lengthAdjust="spacingAndGlyphs" fill="url(#foot-fade)">
            BALLER STREET FC
          </text>
        </svg>
      </footer>
      <DetailModal />
      <AskModal />
      <Toasts />
      <SyncChoice />
    </div>
  );
}
