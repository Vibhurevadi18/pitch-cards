/* Home: a console-style main menu. Big tiles with player art lead to each part of the game,
   each showing something live (free packs, level, best card). */
import { useMemo } from "react";
import { useGame, cardOf } from "../store";
import { levelOf, OBJECTIVES } from "../engine/progress";
import { CAREERS } from "../data/careers";
import { CATALOG } from "../engine/catalog";
import { MANAGERS } from "../data/managers";
import { hasArt } from "../engine/art";
import { CardView, Flag } from "../ui/CardView";
import { Coin, sfx } from "../ui/kit";
import type { TabId } from "../App";
import { PRIZE } from "../engine/xi";

const MBAPPE = CATALOG.all.filter((c) => c.name === "Kylian Mbappé" && hasArt(c)).sort((a, b) => b.overall - a.overall)[0];

export default function Home({ go }: { go: (t: TabId) => void }) {
  const free = useGame((s) => s.freePacks.length), xp = useGame((s) => s.xp), club = useGame((s) => s.club), solved = useGame((s) => s.quizDone.length);
  const claimable = useGame((s) => s.objectives.filter((o) => { const d = OBJECTIVES[o.t % OBJECTIVES.length]; return s.counts[d.key] - o.base >= d.n; }).length);
  const lv = levelOf(xp);
  const streak = useGame((s) => s.xiStreak);
  // Tile shows Pelé or Neymar first when owned (user's pick), never Messi; then the best card.
  const FEATURE = ["Pelé", "Neymar"];
  const best = useMemo(() => club.map((o) => cardOf(o.cardId)).filter((c) => c.name !== "Lionel Messi" && hasArt(c))
    .sort((a, b) => (+FEATURE.includes(b.name) - +FEATURE.includes(a.name)) || FEATURE.indexOf(a.name) - FEATURE.indexOf(b.name) || b.overall - a.overall)[0], [club]);
  const open = (t: TabId) => { sfx("tap"); go(t); };
  const hover = () => sfx("beat");

  return (
    <div className="menu">
      <button className="tile t-auction" onClick={() => open("auction")} onMouseEnter={hover} style={{ "--i": 0 } as React.CSSProperties}>
        <img className="hero" src="/art/cr7-messi.webp" alt="" /><i className="shade" />
        <span className="tcopy"><small>Main event</small><b>Auction</b><em>Outbid a rival for prime Messi and CR7, then play the match</em></span>
        <span className="tcta">Play now</span>
      </button>

      <button className="tile t-quiz" onClick={() => open("quiz")} onMouseEnter={hover} style={{ "--i": 1 } as React.CSSProperties}>
        <span className="tedcard" aria-hidden="true"><img src="/art/ted-lasso.webp" alt="" /><small>Manager</small><b>Ted Lasso</b><em><Flag nation="USA" className="mgr-flag" /> Believe</em></span>
        <span className="tcopy"><small>Quiz</small><b>Who's this?</b><em>New: Six-a-side Showdown · <Coin /> up to 4,000 · {solved}/{CAREERS.length} solved</em></span>
      </button>

      <button className="tile t-packs" onClick={() => open("packs")} onMouseEnter={hover} style={{ "--i": 2 } as React.CSSProperties}>
        <span className="pk" aria-hidden="true"><span>Icon</span></span>
        <img className="art a3" src="/cutouts/c-jude-bellingham.webp" alt="" />
        <span className="tcopy"><small>Store</small><b>Packs</b><em>{free ? `${free} free pack${free > 1 ? "s" : ""} waiting` : "Walkouts, Icons and GOATs"}</em></span>
        {free > 0 && <span className="tbadge">{free}</span>}
      </button>

      <button className="tile t-goals" onClick={() => open("goals")} onMouseEnter={hover} style={{ "--i": 3 } as React.CSSProperties}>
        <span className="ring" style={{ "--p": lv.into / lv.need } as React.CSSProperties}><b>{lv.level}</b></span>
        <span className="tcopy"><small>Season</small><b>Objectives</b><em>{claimable ? `${claimable} reward${claimable > 1 ? "s" : ""} to claim` : `${lv.need - lv.into} XP to level ${lv.level + 1}`}</em></span>
        {claimable > 0 && <span className="tbadge">{claimable}</span>}
      </button>

      <button className="tile t-club" onClick={() => open("club")} onMouseEnter={hover} style={{ "--i": 4 } as React.CSSProperties}>
        <span className="bestcard"><CardView card={MBAPPE} size="sm" tilt={false} /></span>
        <span className="tcopy"><small>Your club</small><b>Collection</b><em>{club.length ? `${club.length} cards · ${MANAGERS.length} managers` : "Open packs to start your club"}</em></span>
      </button>

      <button className="tile xi-tile" onClick={() => open("xi")} onMouseEnter={hover} style={{ "--i": 5 } as React.CSSProperties}>
        <span className="xi-tvs" aria-hidden="true">{best ? <CardView card={best} size="sm" tilt={false} /> : <span className="xi-back">TW</span>}<i>VS</i><span className="xi-back">?</span></span>
        <span className="tcopy"><small>Play your cards</small><b>My XI vs Your XI</b><em>{club.length >= 11 ? <>Your pack cards take on a friend · <Coin /> win {PRIZE.online.toLocaleString()}</> : "Open packs to build your XI"}{streak > 0 && ` · 🔥 ${streak} in a row`}</em></span>
      </button>
    </div>
  );
}
