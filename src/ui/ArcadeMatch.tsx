/* The playable match: canvas pitch, keyboard + touch controls, broadcast-style HUD, and an
   interactive penalty shootout for knockout draws. */
import { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MATCH_SECONDS, W, H, minuteOf, newArcade, step, type ArcadeState, type ArcadeTeam, type Input } from "../engine/arcade";
import { aiDive, aiPenDir, penGoalP, type Dir } from "../engine/clash";
import type { Card } from "../engine/catalog";
import { CardView } from "./CardView";
import { usePhoto } from "./photos";
import { sfx } from "./kit";

export interface ArcadeResult { gf: number; ga: number; pens?: [number, number]; won: boolean; scorers: string[] }
const COL = ["#3ad1ff", "#ff4d6d"];
const M = 4;                                      // margin around the pitch, metres

/** Loads each player's photo (via the photo lookup hook) into an Image for the canvas. */
const PhotoLoader = memo(function PhotoLoader({ card, sink }: { card: Card; sink: Map<string, HTMLImageElement> }) {
  const url = usePhoto(card.name, card.club);
  useEffect(() => { if (!url || sink.has(card.id)) return; const img = new Image(); img.referrerPolicy = "no-referrer"; img.src = url; img.onload = () => sink.set(card.id, img); }, [url, card.id, sink]);
  return null;
});

function useKeys() {
  const keys = useRef(new Set<string>()); const edges = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!keys.current.has(k)) edges.current.add(k);
      keys.current.add(k);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    addEventListener("keydown", down); addEventListener("keyup", up);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);
  return { keys, edges };
}

export function ArcadeMatch({ home, away, skill, knockout, title, onDone }: { home: ArcadeTeam; away: ArcadeTeam; skill: number; knockout: boolean; title: string; onDone: (r: ArcadeResult) => void }) {
  const st = useRef<ArcadeState>(newArcade(home, away, skill));
  const canvas = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null);
  const photos = useRef(new Map<string, HTMLImageElement>()).current;
  const { keys, edges } = useKeys();
  const touch = useRef({ mx: 0, my: 0, sprint: false, pass: false, shoot: false, through: false });
  const [hud, setHud] = useState({ min: 0, score: [0, 0] as [number, number], banner: null as ArcadeState["banner"], over: false, half: 1 });
  const [started, setStarted] = useState(false);
  const [pens, setPens] = useState(false);
  const [paused, setPaused] = useState(false);
  const prevGoals = useRef(0);

  // game loop
  useEffect(() => {
    if (!started) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (paused) { last = now; draw(); return; }
      acc += Math.min(0.1, (now - last) / 1000); last = now;
      const k = keys.current, e = edges.current, t = touch.current;
      let mx = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0) + t.mx;
      let my = (k.has("s") || k.has("arrowdown") ? 1 : 0) - (k.has("w") || k.has("arrowup") ? 1 : 0) + t.my;
      const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
      const inp: Input = { mx, my, sprint: k.has("shift") || t.sprint, pass: e.has("j") || e.has(" ") || t.pass, shoot: e.has("k") || t.shoot, through: e.has("l") || t.through, switch: e.has("q") };
      e.clear(); t.pass = t.shoot = t.through = false;
      let first = true;
      while (acc >= 1 / 60) { st.current = step(st.current, first ? inp : { ...inp, pass: false, shoot: false, through: false, switch: false }, 1 / 60); first = false; acc -= 1 / 60; }
      const s = st.current;
      if (s.goals.length > prevGoals.current) { prevGoals.current = s.goals.length; sfx(s.goals[s.goals.length - 1].t === 0 ? "goal" : "lose"); }
      setHud((h) => (h.min !== minuteOf(s) || h.banner !== s.banner || h.score[0] !== s.score[0] || h.score[1] !== s.score[1] || h.over !== s.over ? { min: minuteOf(s), score: [...s.score] as [number, number], banner: s.banner, over: s.over, half: s.half } : h));
      draw();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [started, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key.toLowerCase() === "p") setPaused((p) => !p); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  useEffect(() => { if (!started) { const t = setTimeout(draw, 50); return () => clearTimeout(t); } }); // eslint-disable-line react-hooks/exhaustive-deps

  function draw() {
    const c = canvas.current, w = wrap.current; if (!c || !w) return;
    const cw = w.clientWidth, sc = cw / (W + M * 2), ch = (H + M * 2) * sc, dpr = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(cw * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); c.style.height = ch + "px"; }
    const g = c.getContext("2d"); if (!g) return; g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * sc * M, dpr * sc * M);
    const s = st.current;
    // grass
    g.fillStyle = "#0e3b22"; g.fillRect(-M, -M, W + M * 2, H + M * 2);
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? "#14532f" : "#176136"; g.fillRect((i * W) / 14, 0, W / 14 + 0.05, H); }
    const grad = g.createRadialGradient(W / 2, H / 2, 5, W / 2, H / 2, 70); grad.addColorStop(0, "rgba(255,255,255,.07)"); grad.addColorStop(1, "rgba(0,0,0,.25)"); g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // lines
    g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 0.25;
    g.strokeRect(0, 0, W, H); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, 9.15, 0, Math.PI * 2); g.stroke();
    for (const side of [0, 1]) {
      const x0 = side ? W - 16.5 : 0; g.strokeRect(x0, H / 2 - 20.16, 16.5, 40.32);
      const x1 = side ? W - 5.5 : 0; g.strokeRect(x1, H / 2 - 9.16, 5.5, 18.32);
      g.beginPath(); g.arc(side ? W - 11 : 11, H / 2, 0.3, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
      g.beginPath(); g.arc(side ? W - 11 : 11, H / 2, 9.15, side ? Math.PI * 0.7 : -Math.PI * 0.3, side ? Math.PI * 1.3 : Math.PI * 0.3); g.stroke();
      // goal + net
      const gx = side ? W : -2.2; g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(gx, H / 2 - 3.66, 2.2, 7.32);
      g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 0.08;
      for (let y = H / 2 - 3.66; y <= H / 2 + 3.66; y += 0.8) { g.beginPath(); g.moveTo(gx, y); g.lineTo(gx + 2.2, y); g.stroke(); }
      g.strokeStyle = "#fff"; g.lineWidth = 0.35; g.strokeRect(gx, H / 2 - 3.66, 2.2, 7.32); g.lineWidth = 0.25; g.strokeStyle = "rgba(255,255,255,.75)";
    }
    // players
    const b = s.ball;
    const order = s.ps.map((_, i) => i).sort((a, z) => s.ps[a].y - s.ps[z].y);
    for (const i of order) {
      const p = s.ps[i]; const ctrl = i === s.controlled && p.t === 0; const r = 1.65;
      g.beginPath(); g.ellipse(p.x + 0.25, p.y + 0.45, r, r * 0.55, 0, 0, Math.PI * 2); g.fillStyle = "rgba(0,0,0,.35)"; g.fill();
      if (ctrl) { g.beginPath(); g.arc(p.x, p.y, r + 0.9, 0, Math.PI * 2); g.strokeStyle = "#fff"; g.lineWidth = 0.28; g.stroke(); }
      g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fillStyle = p.gk ? (p.t === 0 ? "#ffd23f" : "#9b5de5") : COL[p.t]; g.fill();
      const img = photos.get(p.card.id);
      if (img) { g.save(); g.beginPath(); g.arc(p.x, p.y, r - 0.28, 0, Math.PI * 2); g.clip(); const ar = img.width / img.height; const hh = (r - 0.28) * 2.4, ww = hh * ar; g.drawImage(img, p.x - ww / 2, p.y - (r - 0.28) * 1.05, ww, hh); g.restore(); }
      else { g.fillStyle = "#06101f"; g.font = "bold 1.3px Barlow Condensed, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(p.num), p.x, p.y + 0.05); }
      // facing tick
      g.beginPath(); g.moveTo(p.x + p.fx * (r + 0.1), p.y + p.fy * (r + 0.1)); g.lineTo(p.x + p.fx * (r + 0.6), p.y + p.fy * (r + 0.6)); g.strokeStyle = COL[p.t]; g.lineWidth = 0.3; g.stroke();
      if (p.stun > 0) { g.fillStyle = "rgba(255,255,255,.8)"; g.font = "bold 1.2px Inter, sans-serif"; g.textAlign = "center"; g.fillText("✶", p.x, p.y - r - 0.6); }
      if (ctrl) {
        g.beginPath(); g.moveTo(p.x, p.y - r - 1.1); g.lineTo(p.x - 0.8, p.y - r - 2.3); g.lineTo(p.x + 0.8, p.y - r - 2.3); g.closePath(); g.fillStyle = "#b6f24a"; g.fill();
        g.font = "bold 1.4px Barlow Condensed, sans-serif"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff"; g.fillText(p.card.short.toUpperCase(), p.x, p.y - r - 2.7);
      }
    }
    // ball
    g.beginPath(); g.ellipse(b.x + 0.2, b.y + 0.3, 0.5, 0.3, 0, 0, Math.PI * 2); g.fillStyle = "rgba(0,0,0,.4)"; g.fill();
    const sp = Math.hypot(b.vx, b.vy);
    if (b.owner === null && sp > 12) { g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.06, b.y - b.vy * 0.06); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 0.45; g.stroke(); }
    g.beginPath(); g.arc(b.x, b.y, 0.5, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "#111"; g.lineWidth = 0.08; g.stroke();
  }

  const s = st.current;
  const done = () => { const sc = st.current.score; onDone({ gf: sc[0], ga: sc[1], won: sc[0] > sc[1], scorers: st.current.goals.filter((g) => g.t === 0).map((g) => g.scorer.short) }); };
  const after = () => { if (knockout && s.score[0] === s.score[1]) setPens(true); else done(); };

  if (pens) return <Shootout home={home} away={away} score={s.score} onDone={(p) => onDone({ gf: s.score[0], ga: s.score[1], pens: p, won: p[0] > p[1], scorers: s.goals.filter((g) => g.t === 0).map((g) => g.scorer.short) })} />;

  return (
    <div className="arcade">
      {s.ps.map((p) => <PhotoLoader key={p.card.id} card={p.card} sink={photos} />)}
      <div className="scorebug">
        <span className="sb-title">{title}</span>
        <div className="sb-main">
          <b className="sb-team p0">{home.name.slice(0, 3).toUpperCase()}</b>
          <span className="sb-score num">{hud.score[0]}<i>-</i>{hud.score[1]}</span>
          <b className="sb-team p1">{away.name.slice(0, 3).toUpperCase()}</b>
          <span className="sb-clock num">{hud.min}'</span>
        </div>
        <div className="sb-bar"><i style={{ width: `${(s.time / MATCH_SECONDS) * 100}%` }} /></div>
      </div>
      <div className="pitchwrap" ref={wrap}>
        <canvas ref={canvas} className="pitchcv" />
        <AnimatePresence>
          {hud.banner && (
            <motion.div key={hud.banner.text + hud.banner.until} className={`pbanner ${hud.banner.t === null ? "" : `p${hud.banner.t}`} ${hud.banner.text === "GOAL!" ? "goal" : ""}`} initial={{ scale: 1.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
              <b>{hud.banner.text}</b>{hud.banner.sub && <span>{hud.banner.sub}</span>}
            </motion.div>)}
        </AnimatePresence>
        {!started && (
          <div className="pstart">
            <h2>{home.name} <span>vs</span> {away.name}</h2>
            <div className="controls">
              <div><kbd>W A S D</kbd> / <kbd>←↑↓→</kbd> move</div><div><kbd>Shift</kbd> sprint</div>
              <div><kbd>J</kbd> / <kbd>Space</kbd> pass</div><div><kbd>L</kbd> through ball</div>
              <div><kbd>K</kbd> shoot · tackle</div><div><kbd>Q</kbd> switch player</div>
            </div>
            <button className="btn go big" autoFocus onClick={() => { setStarted(true); sfx("flip"); }}>Kick off</button>
          </div>)}
        {paused && <div className="pstart"><h2>Paused</h2><button className="btn go big" onClick={() => setPaused(false)} autoFocus>Resume</button></div>}
        {hud.over && (
          <div className="pstart">
            <h2>Full time · {hud.score[0]}–{hud.score[1]}</h2>
            <p className="muted">Shots {s.stats.shots[0]}–{s.stats.shots[1]} · Possession {Math.round((s.stats.poss[0] / Math.max(1, s.stats.poss[0] + s.stats.poss[1])) * 100)}%</p>
            <p className="muted">{s.goals.map((g) => `${g.scorer.short} ${g.min}'`).join(" · ") || "No goals"}</p>
            <button className="btn go big" onClick={after} autoFocus>{knockout && hud.score[0] === hud.score[1] ? "Penalties →" : "Continue"}</button>
          </div>)}
      </div>
      <TouchPad touch={touch} />
      <div className="arcfoot muted small"><span><kbd>P</kbd> pause</span><span>Your players: <b style={{ color: COL[0] }}>blue</b> · controlled one has the green arrow</span></div>
    </div>
  );
}

/** On-screen joystick and buttons for phones and tablets. */
function TouchPad({ touch }: { touch: React.MutableRefObject<{ mx: number; my: number; sprint: boolean; pass: boolean; shoot: boolean; through: boolean }> }) {
  const base = useRef<HTMLDivElement>(null); const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect(); let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(x, y), max = r.width / 2; if (d > max) { x = (x / d) * max; y = (y / d) * max; }
    setKnob({ x, y }); touch.current.mx = x / max; touch.current.my = y / max; touch.current.sprint = d > max * 0.85;
  };
  const end = () => { setKnob({ x: 0, y: 0 }); touch.current.mx = touch.current.my = 0; touch.current.sprint = false; };
  const tap = (k: "pass" | "shoot" | "through") => (e: React.PointerEvent) => { e.preventDefault(); touch.current[k] = true; };
  return (
    <div className="touchpad">
      <div className="joy" ref={base} onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => e.buttons && move(e)} onPointerUp={end} onPointerCancel={end}>
        <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="tbtns">
        <button onPointerDown={tap("through")}>Through</button>
        <button onPointerDown={tap("pass")}>Pass</button>
        <button className="shoot" onPointerDown={tap("shoot")}>Shoot<small>tackle</small></button>
      </div>
    </div>
  );
}

/* ── penalties: you pick where to shoot, and where to dive ── */
function Shootout({ home, away, score, onDone }: { home: ArcadeTeam; away: ArcadeTeam; score: [number, number]; onDone: (p: [number, number]) => void }) {
  const takers = [home, away].map((t) => Object.values(t.team).filter((c) => c.positions[0] !== "GK").sort((a, b) => b.attrs.penalties - a.attrs.penalties));
  const keepers = [home, away].map((t) => Object.values(t.team).find((c) => c.positions[0] === "GK") ?? Object.values(t.team)[0]);
  const [kicks, setKicks] = useState<{ side: 0 | 1; scored: boolean; shot: Dir; dive: Dir; who: Card }[]>([]);
  const [anim, setAnim] = useState<{ shot: Dir; dive: Dir; scored: boolean } | null>(null);
  const hist = useRef<Record<Dir, number>>({ L: 0, C: 0, R: 0 });
  const side = (kicks.length % 2) as 0 | 1; const round = Math.floor(kicks.length / 2);
  const ps = [0, 1].map((s) => kicks.filter((k) => k.side === s && k.scored).length);
  const taken = [0, 1].map((s) => kicks.filter((k) => k.side === s).length);
  const decided = (() => {
    if (taken[0] === taken[1] && taken[0] >= 5 && ps[0] !== ps[1]) return true;
    if (taken[0] <= 5 && taken[1] <= 5) { const left0 = 5 - taken[0], left1 = 5 - taken[1]; if (ps[0] + left0 < ps[1] || ps[1] + left1 < ps[0]) return true; }
    return false;
  })();
  const shooter = takers[side][round % takers[side].length];
  const choose = (d: Dir) => {
    if (anim || decided) return;
    const shot = side === 0 ? d : aiPenDir(Math.random); const dive = side === 0 ? aiDive(hist.current, Math.random) : d;
    if (side === 0) hist.current[d]++;
    const scored = Math.random() < penGoalP(shooter, keepers[1 - side], shot === dive);
    setAnim({ shot, dive, scored }); sfx("flip");
    setTimeout(() => { sfx(scored === (side === 0) ? "goal" : "lose"); setKicks((k) => [...k, { side, scored, shot, dive, who: shooter }]); setAnim(null); }, 1100);
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { const m: Record<string, Dir> = { arrowleft: "L", a: "L", arrowup: "C", w: "C", arrowright: "R", d: "R" }; const d = m[e.key.toLowerCase()]; if (d) choose(d); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  const pos = (d: Dir) => (d === "L" ? "18%" : d === "C" ? "50%" : "82%");
  return (
    <div className="shootout">
      <div className="headline"><span>{score[0]}–{score[1]} after 90 · Penalties</span><h2>{decided ? (ps[0] > ps[1] ? "You win the shootout!" : "Lost on penalties") : side === 0 ? "Pick your corner" : "Pick your dive"}</h2>
        <p>{decided ? "" : side === 0 ? `${shooter.short} steps up. Keeper: ${keepers[1].short}` : `${shooter.short} steps up. You're ${keepers[0].short}, guess the side`}</p></div>
      <div className="penrows">{[0, 1].map((s) => <div key={s} className={`penrow p${s}`}><b>{s === 0 ? home.name : away.name}</b>{kicks.filter((k) => k.side === s).map((k, i) => <i key={i} className={k.scored ? "in" : "out"}>{k.scored ? "●" : "✕"}</i>)}<span className="num">{ps[s]}</span></div>)}</div>
      <div className="goalframe">
        <div className="net" />
        <motion.i className="keeper" animate={{ left: anim ? pos(anim.dive) : "50%", rotate: anim && anim.dive !== "C" ? (anim.dive === "L" ? -60 : 60) : 0 }} transition={{ duration: 0.4, delay: 0.25 }} />
        <motion.i className="pball" initial={false} animate={anim ? { left: pos(anim.shot), bottom: anim.scored ? "55%" : "35%", scale: 0.6 } : { left: "50%", bottom: "-30%", scale: 1 }} transition={{ duration: 0.45 }} />
        {!decided && !anim && <div className="aims">{(["L", "C", "R"] as Dir[]).map((d) => <button key={d} className="btn" onClick={() => choose(d)}>{d === "L" ? "← Left" : d === "C" ? "↑ Middle" : "Right →"}</button>)}</div>}
      </div>
      <div className="row center"><CardView card={shooter} size="sm" tilt={false} />{decided && <button className="btn go big" onClick={() => onDone([ps[0], ps[1]])} autoFocus>Continue</button>}</div>
    </div>
  );
}
