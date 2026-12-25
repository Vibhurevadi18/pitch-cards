/* The match after an auction vs the AI: live 4-a-side with your best signings. Rules: engine/kick.ts. Picture: kick3d.ts.
   Thumbs, keys and gamepad: matchPad.ts. */
import { useEffect, useRef, useState } from "react";
import { squadOf, type Bidder, type MatchResult } from "../engine/auction";
import type { Card } from "../engine/catalog";
import { GROUNDS, rivalFor } from "../engine/rivals";
import { Shootout } from "../engine/pens";
import { FIRE, five, FULL, GOLD, Kick, POWERS, rival, SIZE, type Beat, type Power, type Trick } from "../engine/kick";
import { CardView } from "./CardView";
import { makeCommentary } from "./commentary";
import { duck, makeMatchSound } from "./matchSound";
import { Grounds, useGround } from "./Grounds";
import { PenHud, type PenView } from "./PenHud";
import { RivalIntro } from "./Rivals";
import type { Kick3D } from "./kick3d";
import { modeOf, Pad, type Btn, type Mode } from "./matchPad";
import "./match.css";

const STEP = 1 / 60;
const GOALS: Record<NonNullable<Kick["how"]>, string> = {
  bicycle: "BICYCLE KICK!",
  volley: "VOLLEY!",
  header: "HEADER!",
  diving: "DIVING HEADER!",
  scorpion: "SCORPION KICK!",
  trivela: "TRIVELA!",
  curler: "TOP BINS CURLER!",
  knuckle: "KNUCKLEBALL!",
  panenka: "PANENKA!",
  rabona: "RABONA!",
  backheel: "BACKHEEL!",
  gold: "GOLDEN STRIKE!",
  star: "UNSTOPPABLE!",
};
const POWER: Record<Power, { name: string; icon: string }> = {
  rocket: {
    name: "ROCKET BOOTS",
    icon: "M12 2c4 3 5 8 3 13H9C7 10 8 5 12 2ZM8 11l-4 5 4-1zM16 11l4 5-4-1zM10 17h4l-2 5z",
  },
  turbo: { name: "TURBO", icon: "M14 2 4 14h6l-2 8L19 9h-7z" },
  freeze: { name: "DEEP FREEZE", icon: "M11 2h2v20h-2zM2.8 7.9l1-1.8 17.4 10-1 1.8zM20.2 6.1l1 1.8-17.4 10-1-1.8z" },
  giant: { name: "GIANTS", icon: "M12 2l7 8h-4v5H9v-5H5zM5 18h14v3H5z" },
  magnet: { name: "MAGNET", icon: "M4 3h5v9a3 3 0 0 0 6 0V3h5v9a8 8 0 0 1-16 0zM4 6v2h5V6zM15 6v2h5V6z" },
  wide: { name: "WIDE GOAL", icon: "M3 6h18v13h-2V8H5v11H3zM7 13l3-3v2h4v-2l3 3-3 3v-2h-4v2z" },
};
const TRICK: Record<Trick, string> = {
  stepover: "STEPOVER!",
  roulette: "ROULETTE!",
  elastico: "ELASTICO!",
  rainbow: "RAINBOW FLICK!",
  nutmeg: "NUTMEG!",
};
type By = "touch" | "keys" | "pad";
const KEYS: Record<string, Btn> = {
  KeyJ: "pass",
  KeyK: "shoot",
  Space: "jump",
  KeyL: "lob",
  ShiftLeft: "burst",
  ShiftRight: "burst",
  KeyE: "star",
};
/** standard gamepad mapping: A, B, X, Y, left shoulder, both right shoulders */
const PAD: [number, Btn][] = [
  [0, "pass"],
  [1, "shoot"],
  [2, "lob"],
  [3, "star"],
  [4, "jump"],
  [5, "burst"],
  [7, "burst"],
];
const HINT: Record<Btn, Record<Exclude<By, "touch">, string>> = {
  shoot: { keys: "K", pad: "B" },
  pass: { keys: "J", pad: "A" },
  lob: { keys: "L", pad: "X" },
  burst: { keys: "Shift", pad: "RB" },
  jump: { keys: "Space", pad: "LB" },
  star: { keys: "E", pad: "Y" },
};
const label = (b: Btn, m: Mode, press: boolean) => {
  const off = m === "off" || m === "volley";
  if (b === "shoot") return m === "volley" ? "Volley" : off ? "Slide" : "Shoot";
  if (b === "pass")
    return press ? (off ? "Press!" : "Through") : m === "off" ? "Switch" : m === "hands" ? "Throw" : "Pass";
  if (b === "lob") return m === "off" ? "Poke" : "Lob";
  return { burst: "Burst", jump: "Jump", star: "Star power" }[b];
};
/** the first match only: said once each, when they are useful */
const TIPS: { ball: boolean; say: (b: By) => string }[] = [
  { ball: true, say: (b) => `Hold ${b === "touch" ? "Shoot" : HINT.shoot[b]}, aim, let go in the gold` },
  { ball: false, say: () => "Slide or poke to win it back" },
  { ball: true, say: (b) => `Hold ${b === "touch" ? "Pass" : HINT.pass[b]} and he runs. Let go to play him in` },
  { ball: true, say: () => "Burst at a man does a trick. Push forward, sideways or back" },
  { ball: true, say: () => "Jump over slides, and up for headers" },
];
const SEEN = "tw-match-tips-2";
const firstMatch = () => {
  try {
    if (localStorage.getItem(SEEN)) return false;
    localStorage.setItem(SEEN, "1");
    return true;
  } catch {
    return false; // no storage: better no tips than tips every time
  }
};
type Call = { text: string; sub?: string; big?: boolean; tip?: boolean; them?: boolean; hero?: Card };
type Hud = {
  score: [number, number];
  time: number;
  who: Card;
  mode: Mode;
  press: boolean;
  /** Burst is not back yet; the star is full; a lit star is burning; a shot is charging; it is in the gold */
  cool: boolean;
  full: boolean;
  fire: boolean;
  charging: boolean;
  gold: boolean;
  powers: { kind: Power; left: number }[][];
  call?: Call;
};

export function PlayMatch({
  bs,
  formation,
  streak,
  quick,
  onDone,
  onSkip,
}: {
  bs: [Bidder, Bidder];
  formation: string;
  streak: number;
  /** he has pressed Kick off already: straight in after the rival's face */
  quick?: boolean;
  onDone: (r: MatchResult) => void;
  /** `started`: he walked off a live match */
  onSkip: (started: boolean) => void;
}) {
  const [teams] = useState(() => bs.map((b) => five(b, formation)) as [Card[], Card[]]);
  const view = useRef<HTMLDivElement>(null),
    knob = useRef<HTMLElement>(null),
    base = useRef<HTMLElement>(null),
    meters = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false),
    [on, setOn] = useState(false),
    [hud, setHud] = useState<Hud>(),
    [by, setBy] = useState<By>(() => (matchMedia("(pointer: coarse)").matches ? "touch" : "keys")),
    [brief, setBrief] = useState(true),
    [pen, setPen] = useState<PenView>();
  // fixed at kick-off: a save synced from another tab or device must not restart the match
  const picked = useGround(streak),
    kept = useRef(picked),
    focused = useRef(false),
    [over, setOver] = useState(false);
  if (!on) kept.current = picked;
  const { ground, night, away } = kept.current,
    // penalties: the button on the screen, and the side picked in goal as you look at it
    holding = useRef(false),
    pick = useRef(0);
  const cb = useRef({ onDone, onSkip });
  cb.current = { onDone, onSkip };
  const live = useRef(false);
  live.current = on;
  const device = useRef(by);
  device.current = by;
  const pad = useRef<Pad>(null!);
  pad.current ??= new Pad();
  const tips = useRef<typeof TIPS>([]);
  const start = () => {
    if (!ready || on) return;
    if (firstMatch()) tips.current = [...TIPS];
    setOn(true);
  };
  const go = useRef(start);
  go.current = start;
  const [met, setMet] = useState(false);
  useEffect(() => {
    if (quick && ready && met) go.current();
  }, [quick, ready, met]);
  // the full set of keys shows for a moment, again after a change of device
  useEffect(() => {
    if (!on) return;
    setBrief(true);
    const t = setTimeout(() => setBrief(false), 9000);
    return () => clearTimeout(t);
  }, [on, by]);

  useEffect(() => {
    let world: Kick3D | undefined,
      dead = false;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches,
      match = new Kick(teams, Math.random, [0.55, rival(streak)]);
    const strength = bs.map((b) => squadOf(b, formation).strength) as [number, number];
    let left = 0,
      call: Call | undefined,
      until = 0,
      clock = 0,
      shown = "",
      ended = 0,
      press = false,
      how: Kick["how"],
      tipAt = 1.5,
      moved = false,
      pens: Shootout | undefined,
      swapping = false,
      penShown = "",
      won = 0;
    setReady(false);
    const was = new Set<number>(),
      sound = makeMatchSound(),
      voice = makeCommentary(rivalFor(streak).name, duck, away);
    let hype: ((k: Kick) => number) | undefined,
      lost = 0; // the phone took the 3D away: wait a moment for it, with the match held
    const box = view.current!,
      loss = () => {
        lost ||= window.setTimeout(() => dead || cb.current.onSkip(false), 3000);
      },
      back = () => {
        clearTimeout(lost);
        lost = 0;
      };
    // these do not bubble
    box.addEventListener("webglcontextlost", loss, true);
    box.addEventListener("webglcontextrestored", back, true);
    const say = (c: Call, secs: number) => {
      call = c;
      until = clock + secs;
    };
    const gamepad = () => {
      const g = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.mapping === "standard"),
        p = pad.current;
      if (!g) return;
      const b = (i: number) => (g.buttons[i]?.pressed ? 1 : 0);
      let x = g.axes[0] + b(15) - b(14),
        y = g.axes[1] + b(13) - b(12);
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      if (l > 0.2 || moved) {
        moved = l > 0.2;
        p.x = moved ? x : 0;
        p.y = moved ? y : 0;
        if (moved) setBy("pad");
      }
      for (const [i, name] of PAD) {
        if (!!b(i) === was.has(i)) continue;
        if (b(i)) {
          was.add(i);
          setBy("pad");
          if (live.current) p.press(name);
          else if (!i) go.current();
        } else {
          was.delete(i);
          p.release(name);
        }
      }
    };
    /** The next taker walks up; the picture changes once he is dressed. */
    const walkUp = async () => {
      const p = pens!;
      swapping = true;
      pick.current = 0;
      holding.current = false;
      await world!.swap(p.side ? SIZE + 4 : 4, p.man).catch(() => {});
      swapping = false;
      if (dead) return;
      match.beats = [];
      left = 0;
    };
    const penalties = (dt: number) => {
      const p = pens!,
        { k } = p.shot,
        beats: Beat[] = [];
      k.beats = [];
      const x = pad.current.x;
      if (Math.abs(x) > 0.4) pick.current = Math.sign(x);
      else if (pad.current.y > 0.4) pick.current = 0;
      left += dt;
      while (left >= STEP) {
        left -= STEP;
        if (p.shot.done) continue;
        // looking at your own goal from in front of it, right is towards -z
        p.step(STEP, holding.current || ["shoot", "jump"].some((b) => pad.current.holds(b as Btn)), -pick.current);
        beats.push(...k.beats);
      }
      k.beats = beats;
      if (beats.includes("goal"))
        say(p.side ? { text: "THEY SCORE", big: true, them: true } : { text: "GOAL!", big: true, hero: p.man }, 1.8);
      else if (beats.includes("save"))
        say({ text: p.side ? "YOU SAVED IT!" : "SAVED!", big: true, them: !p.side }, 1.6);
      else if (beats.includes("post")) say({ text: "OFF THE POST!", big: true, them: !p.side }, 1.4);
      if (p.shot.done && !won) {
        if (p.settle()) void walkUp();
        else {
          won = clock;
          setOver(true);
          const [a, b] = p.score;
          say(
            a > b
              ? { text: "YOU WIN IT!", sub: `${a}-${b} on penalties`, big: true }
              : { text: "THEY WIN IT", sub: `${b}-${a} on penalties`, big: true, them: true },
            9,
          );
        }
      }
      if (won && clock - won > 2.6 && !dead) {
        dead = true;
        queueMicrotask(() => cb.current.onDone(match.result(strength, p.score)));
      }
      if (clock > until) call = undefined;
      const m = meters.current?.style,
        v: PenView = {
          side: p.side,
          kicks: [[...p.kicks[0]], [...p.kicks[1]]],
          flying: p.shot.flying || !!won || swapping,
          taker: p.man.short,
          pick: pick.current,
        },
        key = JSON.stringify([v, call && [call.text, until]]);
      m?.setProperty("--charge", p.shot.charge.toFixed(3));
      m?.setProperty("--aim", p.shot.aim.toFixed(3));
      if (key !== penShown) {
        penShown = key;
        setPen(v);
        setHud((h) => h && { ...h, call });
      }
      return k;
    };
    let still: Kick = match;
    const frame = (dt: number) => {
      match.beats = [];
      still.beats = [];
      if (lost) return still;
      clock += dt;
      gamepad();
      if (pens) {
        // hold the last picture while the next man is dressed
        if (!swapping) still = penalties(dt);
        sound.tick(dt, still, { hype: 0.8 });
        voice.tick(dt, still);
        return still;
      }
      const beats: Beat[] = [];
      if (live.current) {
        // a breath of slow motion as the ball hits the net
        left += dt * (match.phase === "goal" && match.t < 0.35 && !calm ? 0.35 : 1);
        while (left >= STEP) {
          left -= STEP;
          const s = pad.current.read(match, STEP, world!.turn);
          press = !!s.press;
          match.step(STEP, [s, null]);
          beats.push(...match.beats);
        }
      }
      match.beats = beats;
      sound.tick(dt, match, { hype: hype?.(match) ?? 0 });
      voice.tick(dt, match);
      for (const b of new Set(beats)) {
        if (b === "kick") how = match.how;
        // played on since: a goal now is not that shot
        else if (b === "touch" || b === "pass" || b === "tackle") how = undefined;
        else if (b === "goal") {
          const m = match.men[match.scorer];
          if (m.side) say({ text: "THEY SCORE", big: true, them: true }, 1.8);
          else {
            say({ text: how ? GOALS[how] : "GOAL!", sub: how && "GOAL!", big: true, hero: m.card }, 2.3);
            navigator.vibrate?.([30, 40, 80]);
          }
        } else if (b === "save") say({ text: "SAVED!" }, 0.9);
        else if (b in TRICK) {
          if (match.men[match.active[0]].trick === b) say({ text: TRICK[b as Trick] }, 0.8);
        } else if (b === "post") say({ text: "OFF THE POST!" }, 0.9);
        else if (b === "power" && match.got) {
          const { side, kind } = match.got;
          say({ text: side ? `THEY GOT ${POWER[kind].name}` : `${POWER[kind].name}!`, them: !!side }, 1.4);
        } else if (b === "star" && match.fire[0] > FIRE - 0.2) say({ text: "STAR LIT! SHOOT!" }, 1.6);
        else if (b === "star") say({ text: "THEIR STAR IS LIT", them: true }, 1.4);
      }
      if (clock > until) call = undefined;
      const mode = modeOf(match);
      if (live.current && !call && match.phase === "play" && clock > tipAt) {
        const i = tips.current.findIndex((x) => (x.ball ? mode === "ball" : mode === "off"));
        if (i >= 0) {
          say({ text: tips.current.splice(i, 1)[0].say(device.current), tip: true }, 3.4);
          tipAt = clock + 8;
        } else if (!tips.current.length) tipAt = Infinity;
      } else if (!live.current) tipAt = clock + 1.5;
      if (match.phase === "over") {
        const level = match.score[0] === match.score[1];
        if (!ended) {
          setOver(!level);
          say({ text: level ? "PENALTIES!" : "FULL TIME", sub: level ? "All square" : undefined, big: true }, 2.6);
        }
        ended += dt;
        if (ended > 2.4 && !dead && level) {
          pens = new Shootout(teams, rival(streak));
          pad.current.clear();
          call = undefined;
          void walkUp();
        } else if (ended > 2.4 && !dead) {
          dead = true;
          queueMicrotask(() => cb.current.onDone(match.result(strength)));
        }
      }
      const a = match.men[match.active[0]],
        c = match.charge[0],
        // what moves every frame goes straight to the page, past React
        m = meters.current?.style;
      m?.setProperty("--charge", c.toFixed(3));
      m?.setProperty("--aim", match.aim[0].toFixed(3));
      m?.setProperty("--cool", Math.min(1, a.cool / 2.2).toFixed(2));
      m?.setProperty("--star", (match.fire[0] > 0 ? match.fire[0] / FIRE : match.star[0]).toFixed(2));
      const h: Hud = {
          score: [...match.score],
          time: Math.floor(match.time),
          who: a.card,
          mode,
          press,
          cool: a.cool > 0,
          full: match.star[0] >= 1,
          fire: match.fire[0] > 0,
          charging: c > 0,
          gold: c >= GOLD[0] && c <= GOLD[1],
          powers: match.powers.map((p) =>
            POWERS.flatMap((kind) => ((p[kind] ?? 0) > 0 ? [{ kind, left: Math.ceil(p[kind]!) }] : [])),
          ),
          call,
        },
        key = JSON.stringify({ ...h, who: a.card.id, call: call && [call.text, until] });
      if (key !== shown) {
        shown = key;
        setHud(h);
      }
      return match;
    };
    // a short wait: flicking through the grounds must not build every one of them
    const wait = setTimeout(async () => {
      const x = await import("./kick3d").catch(() => undefined);
      if (dead) return;
      if (!x) return cb.current.onSkip(false);
      hype = x.hypeOf;
      x.makeKick(view.current!, teams, [bs[0].name, bs[1].name], rivalFor(streak).kit, calm, ground, night)
        .then((w) => {
          if (dead) return w.stop();
          world = w;
          w.run(frame);
          setReady(true);
        })
        // no 3D on this device: the simulated result stands
        .catch(() => dead || cb.current.onSkip(false));
    }, 150);
    return () => {
      clearTimeout(wait);
      dead = true;
      back();
      box.removeEventListener("webglcontextlost", loss, true);
      box.removeEventListener("webglcontextrestored", back, true);
      world?.stop();
      sound.stop();
      voice.stop();
    };
    // one match per mount; another ground can only be picked before kick-off, so nothing is lost by starting again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ground, night]);

  // keyboard
  useEffect(() => {
    const keys = new Set<string>(),
      p = pad.current,
      sync = () => {
        const d = (...k: string[]) => (k.some((x) => keys.has(x)) ? 1 : 0),
          x = d("ArrowRight", "KeyD") - d("ArrowLeft", "KeyA"),
          y = d("ArrowDown", "KeyS") - d("ArrowUp", "KeyW"),
          l = Math.hypot(x, y) || 1;
        p.x = x / l;
        p.y = y / l;
      },
      // Space on Left / Stay / Right presses that button
      onDive = (e: KeyboardEvent) => e.code === "Space" && !!(e.target as Element).closest?.(".pen-dive"),
      down = (e: KeyboardEvent) => {
        if (!live.current || e.metaKey || e.ctrlKey || e.altKey || onDive(e)) return;
        if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
        const move = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(e.code);
        if (KEYS[e.code]) p.press(KEYS[e.code]);
        else if (!move) return;
        setBy("keys");
        keys.add(e.code);
        if (move) sync();
      },
      up = (e: KeyboardEvent) => {
        // Firefox clicks a focused button when Space comes up
        if (live.current && e.code === "Space" && !onDive(e)) e.preventDefault();
        if (!keys.delete(e.code)) return;
        const b = KEYS[e.code];
        // two keys can hold the same button
        if (!b) sync();
        else if (![...keys].some((k) => KEYS[k] === b)) p.release(b);
      },
      off = () => {
        keys.clear();
        p.clear();
      };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", off);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", off);
    };
  }, []);

  // iOS: no loupe, no double-tap zoom, no long-press menu while playing
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current!,
      stop = (e: TouchEvent) => {
        if (live.current && !(e.target as Element).closest("header")) e.preventDefault();
      };
    el.addEventListener("touchstart", stop, { passive: false });
    return () => el.removeEventListener("touchstart", stop);
  }, []);

  // thumb stick: wherever the left thumb lands; pushed to the edge it sprints
  const thumb = useRef({ id: -1, x: 0, y: 0 });
  const stick = (e: React.PointerEvent, kind: "down" | "move" | "up") => {
    const t = thumb.current,
      p = pad.current;
    if (kind === "down") {
      if (t.id >= 0 || !on) return;
      Object.assign(t, { id: e.pointerId, x: e.clientX, y: e.clientY });
      e.currentTarget.setPointerCapture(e.pointerId);
      base.current!.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`;
    }
    if (e.pointerId !== t.id) return;
    let x = (e.clientX - t.x) / 56,
      y = (e.clientY - t.y) / 56;
    const l = Math.hypot(x, y);
    if (kind === "up") {
      t.id = -1;
      x = y = 0;
      base.current!.style.cssText = "";
    } else if (l > 1) {
      x /= l;
      y /= l;
    }
    p.x = l < 0.15 ? 0 : x;
    p.y = l < 0.15 ? 0 : y;
    knob.current!.style.translate = `${x * 38}px ${y * 38}px`;
  };
  const thumbs = (b: Btn, v: boolean) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.classList.toggle("down", v);
    if (!v) return pad.current.release(b);
    e.currentTarget.setPointerCapture(e.pointerId);
    pad.current.press(b);
  };
  const button = (b: Btn, keep: boolean, more = "") => (
    <button
      key={b}
      className={`${b} ${keep ? "keep" : ""} ${more}`}
      tabIndex={-1} // the keys do this
      onPointerDown={thumbs(b, true)}
      onPointerUp={thumbs(b, false)}
      onPointerCancel={thumbs(b, false)}
    >
      {by !== "touch" && <kbd>{HINT[b][by]}</kbd>}
      {b === "star" && <Star />}
      <span>{label(b, hud!.mode, hud!.press)}</span>
    </button>
  );
  const s = hud?.score ?? [0, 0],
    t = hud?.time ?? 0,
    call = hud?.call;

  return (
    <section
      className={`pm3 by-${by}`}
      ref={root}
      aria-label="Your match"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDownCapture={(e) => e.pointerType === "touch" && setBy("touch")}
    >
      <div className="pm3-view" ref={view} role="img" aria-label="Live match" />
      <div
        className="pm3-pad"
        onPointerDown={(e) => stick(e, "down")}
        onPointerMove={(e) => stick(e, "move")}
        onPointerUp={(e) => stick(e, "up")}
        onPointerCancel={(e) => stick(e, "up")}
      />
      {on && (
        <i className="pm3-stick" ref={base} aria-hidden="true">
          <b ref={knob} />
        </i>
      )}
      <header>
        <div className="pm3-led">
          <div className="pm3-score" role="status" aria-label={`${bs[0].name} ${s[0]}, ${bs[1].name} ${s[1]}`}>
            <span>{bs[0].name}</span>
            <b className="us">{s[0]}</b>
          </div>
          <b className={`pm3-clock ${t >= FULL - 10 ? "late" : ""}`}>
            {pen ? "PENS" : t > FULL ? `${FULL}+${t - FULL}'` : `${t}'`}
          </b>
          <div className="pm3-score them" aria-hidden="true">
            <b className="them">{s[1]}</b>
            <span>{bs[1].name}</span>
          </div>
        </div>
        <button className="pm3-skip" disabled={over} onClick={() => onSkip(on)}>
          {on ? "Give up" : "Skip"}
        </button>
      </header>
      {pen && hud && (
        <>
          <PenHud
            view={pen}
            names={[bs[0].name, bs[1].name]}
            meters={meters}
            touch={by === "touch"}
            onHold={(v) => (holding.current = v)}
            onPick={(v) => (pick.current = v)}
          />
          <div className="pm3-hud">
            <div className="pm3-say" role="status">
              {call && (
                <p key={call.text} className={`${call.big ? "big" : ""} ${call.them ? "them" : ""}`}>
                  {call.sub && <small>{call.sub}</small>}
                  {call.text}
                </p>
              )}
            </div>
          </div>
        </>
      )}
      {on && hud && !pen && (
        <div className="pm3-hud" ref={meters}>
          {hud.powers.map((xs, side) => (
            <ul
              key={side}
              className={`pm3-powers ${side ? "them" : "us"}`}
              aria-label={side ? "Their power-ups" : "Your power-ups"}
            >
              {xs.map(({ kind, left }) => (
                <li key={kind} aria-label={POWER[kind].name}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={POWER[kind].icon} />
                  </svg>
                  {left < 60 && <b>{left}</b>}
                </li>
              ))}
            </ul>
          ))}
          <div className={`pm3-who ${hud.fire ? "fire" : hud.full ? "full" : ""}`} hidden={!!call?.hero}>
            <i>
              <CardView card={hud.who} size="xs" tilt={false} />
            </i>
            <b>{hud.who.short}</b>
          </div>
          {hud.charging && (
            <div className={`pm3-meter ${hud.gold ? "gold" : ""}`} aria-hidden="true">
              <i className="goal" />
              <div>
                <u />
                <em style={{ left: `${GOLD[0] * 100}%`, right: `${100 - GOLD[1] * 100}%` }} />
              </div>
            </div>
          )}
          <div className={`pm3-btns ${hud.mode} ${brief ? "" : "quiet"}`}>
            {button("shoot", hud.mode === "volley")}
            {button("pass", hud.press, hud.press ? "lit" : "")}
            {button("lob", false)}
            {button("burst", hud.cool, hud.cool ? "cool" : "")}
            {button("jump", false)}
            {hud.full && !hud.fire && button("star", true)}
          </div>
          {/* one live region that stays put, so each new line is read out */}
          <div className="pm3-say" role="status">
            {call && (
              <p
                key={call.text}
                className={`${call.big ? "big" : ""} ${call.tip ? "tip" : ""} ${call.them ? "them" : ""}`}
              >
                {call.sub && <small>{call.sub}</small>}
                {call.text}
              </p>
            )}
          </div>
          {call?.hero && (
            <div className="pm3-hero">
              <CardView card={call.hero} size="md" tilt={false} />
            </div>
          )}
        </div>
      )}
      {!on && (!quick || (met && !ready)) && (
        <div className="pm3-how">
          <h2>5 v 5</h2>
          <div className="pm3-team">
            {teams[0].map((c) => (
              <CardView key={c.id} card={c} size="xs" tilt={false} />
            ))}
          </div>
          <p>Your best signings. 90 seconds. Level at the end? Penalties.</p>
          <Grounds streak={streak} />
          {/* a new button once ready: autofocus skips a disabled one */}
          <button
            key={String(ready)}
            className="pm3-go"
            autoFocus={!focused.current}
            onFocus={() => (focused.current = true)}
            disabled={!ready}
            onClick={start}
          >
            {ready ? "Kick off" : "Lacing boots…"}
          </button>
        </div>
      )}
      {!on && <RivalIntro streak={streak} ground={GROUNDS[ground]} onGone={() => setMet(true)} />}
    </section>
  );
}
const Star = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m12 1.5 3.2 6.9 7.5.9-5.6 5.1 1.5 7.4L12 18.1l-6.6 3.7 1.5-7.4L1.3 9.3l7.5-.9z" />
  </svg>
);
