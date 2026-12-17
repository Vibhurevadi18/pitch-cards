/* The match, twice: a TV-style angle on top and a top-down "Pitch replay" below, both drawn from the same Replay
   on one canvas, so they can never drift apart. */
import { useEffect, useRef } from "react";
import { PITCH, type Replay, type Runner } from "../engine/replay";

const W = 1000,
  TV = 560,
  MAP = 690,
  BAR = 54,
  H = TV + MAP + BAR;
const TEAM = ["#3b9dff", "#ffffff"],
  BALL = "#ffd83d";
type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number; s: number };

const flat = (x: number, y: number): Pt => ({
  x: 36 + (x / PITCH.w) * (W - 72),
  y: TV + 44 + (y / PITCH.h) * (MAP - 88),
  s: 1,
});
/** TV camera above the near touchline, panning with the ball. */
const tv =
  (cam: number) =>
  (x: number, y: number): Pt => {
    const depth = 1 + (PITCH.h - y) / 62,
      s = 1 / depth;
    return { x: W / 2 + (x - cam) * 19 * s, y: 40 + (s - 0.477) * 900, s };
  };

function pitch(c: Ctx, at: (x: number, y: number) => Pt) {
  const poly = (pts: [number, number][], close = false) => {
    c.beginPath();
    pts.forEach(([x, y], i) => {
      const p = at(x, y);
      if (i) c.lineTo(p.x, p.y);
      else c.moveTo(p.x, p.y);
    });
    if (close) c.closePath();
  };
  for (let i = 0; i < 14; i++) {
    const a = (i * PITCH.w) / 14,
      b = a + PITCH.w / 14;
    poly(
      [
        [a, 0],
        [b, 0],
        [b, 68],
        [a, 68],
      ],
      true,
    );
    c.fillStyle = i % 2 ? "#1c6b39" : "#175e31";
    c.fill();
  }
  const arc = (cx: number, cy: number, r: number, f = 0, t = Math.PI * 2) =>
    poly(
      Array.from({ length: 33 }, (_, i) => {
        const a = f + ((t - f) * i) / 32;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      }),
    );
  c.strokeStyle = "rgba(255,255,255,.75)";
  c.lineWidth = 2.5;
  poly(
    [
      [0, 0],
      [105, 0],
      [105, 68],
      [0, 68],
    ],
    true,
  );
  c.stroke();
  poly([
    [52.5, 0],
    [52.5, 68],
  ]);
  c.stroke();
  arc(52.5, 34, 9.15);
  c.stroke();
  for (const g of [0, 1]) {
    const X = (x: number) => (g ? 105 - x : x);
    poly([
      [X(0), 13.84],
      [X(16.5), 13.84],
      [X(16.5), 54.16],
      [X(0), 54.16],
    ]);
    c.stroke();
    poly([
      [X(0), 24.84],
      [X(5.5), 24.84],
      [X(5.5), 43.16],
      [X(0), 43.16],
    ]);
    c.stroke();
    if (g) arc(94, 34, 9.15, Math.PI - 0.92, Math.PI + 0.92);
    else arc(11, 34, 9.15, -0.92, 0.92);
    c.stroke();
    poly([
      [X(0), 30.34],
      [X(-2), 30.34],
      [X(-2), 37.66],
      [X(0), 37.66],
    ]);
    c.stroke();
  }
}

function drawTv(c: Ctx, r: Replay, cam: number) {
  const at = tv(cam);
  c.save();
  c.beginPath();
  c.rect(0, 0, W, TV);
  c.clip();
  c.fillStyle = "#0f3f22";
  c.fillRect(0, 0, W, TV);
  pitch(c, at);
  const sky = c.createLinearGradient(0, 0, 0, 44);
  sky.addColorStop(0, "#05080f");
  sky.addColorStop(1, "#14203a");
  c.fillStyle = sky;
  c.fillRect(0, 0, W, 34);
  for (const x of [0, 105]) {
    // the goals
    const a = at(x, 30.34),
      b = at(x, 37.66),
      h = 46;
    c.strokeStyle = "#fff";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(a.x, a.y - h * a.s);
    c.lineTo(b.x, b.y - h * b.s);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  const man = (m: Runner) => {
    const p = at(m.x, m.y),
      k = p.s * 1.5;
    if (p.x < -40 || p.x > W + 40) return;
    const run = Math.min(1, m.kmh / 22),
      swing = Math.sin(r.time * 13 + m.home.y) * 9 * run * k,
      lean = (m.vx / 9) * 5 * k;
    c.lineCap = "round";
    c.strokeStyle = m.gk ? "#ffb02e" : TEAM[m.side];
    c.lineWidth = 3.5 * k;
    c.beginPath();
    c.ellipse(p.x, p.y, 19 * k, 8 * k, 0, 0, 7);
    c.stroke();
    c.strokeStyle = "#e2b48f";
    c.lineWidth = 5 * k;
    c.beginPath();
    c.moveTo(p.x, p.y - 20 * k);
    c.lineTo(p.x + swing, p.y - 2 * k);
    c.moveTo(p.x, p.y - 20 * k);
    c.lineTo(p.x - swing, p.y - 2 * k);
    c.stroke();
    c.strokeStyle = m.gk ? "#ffb02e" : m.side ? "#f4f6fb" : "#1f6fe0";
    c.lineWidth = 14 * k;
    c.beginPath();
    c.moveTo(p.x, p.y - 23 * k);
    c.lineTo(p.x + lean, p.y - 37 * k);
    c.stroke();
    c.fillStyle = "#e2b48f";
    c.beginPath();
    c.arc(p.x + lean * 1.3, p.y - 52 * k, 6.5 * k, 0, 7);
    c.fill();
    const on = m === r.owner,
      txt = on ? `${m.short}  ${Math.round(m.kmh)} km/h` : `${Math.round(m.kmh)} km/h`;
    c.font = `700 ${on ? 21 : 15}px "Saira Condensed", sans-serif`;
    c.textAlign = "center";
    const w = c.measureText(txt).width + 12,
      y = p.y - 64 * k - (on ? 22 : 6);
    c.fillStyle = on ? BALL : "rgba(5,8,18,.72)";
    c.fillRect(p.x - w / 2, y - (on ? 19 : 14), w, on ? 25 : 19);
    c.fillStyle = on ? "#05080f" : "#fff";
    c.fillText(txt, p.x, y);
  };
  const ball = () => {
    const p = at(r.ball.x, r.ball.y);
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(p.x, p.y - 5 * p.s, 6 * p.s, 0, 7);
    c.fill();
    c.strokeStyle = BALL;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(p.x, p.y - 5 * p.s, 13 * p.s, 0, 7);
    c.stroke();
    if (!r.owner) {
      c.fillStyle = BALL;
      c.beginPath();
      c.moveTo(p.x, p.y - 22);
      c.lineTo(p.x - 9, p.y - 37);
      c.lineTo(p.x + 9, p.y - 37);
      c.fill();
    }
  };
  let drawn = false;
  for (const m of [...r.men].sort((a, b) => (a === r.owner ? 1 : b === r.owner ? -1 : a.y - b.y))) {
    if (!drawn && (m === r.owner || m.y > r.ball.y)) {
      ball();
      drawn = true;
    }
    man(m);
  }
  if (!drawn) ball();
  c.restore();
}

function drawMap(c: Ctx, r: Replay, done: number, clock: string) {
  c.fillStyle = "#0c2f1a";
  c.fillRect(0, TV, W, MAP);
  pitch(c, flat);
  const trail = (t: [number, number][], color: string, w: number) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineCap = "round";
    for (let i = 1; i < t.length; i++) {
      const a = flat(...t[i - 1]),
        b = flat(...t[i]);
      c.globalAlpha = (i / t.length) * 0.6;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  for (const m of r.men) trail(m.trail, TEAM[m.side], 5);
  trail(r.ball.trail, BALL, 4);
  for (const m of r.men) {
    const p = flat(m.x, m.y);
    c.fillStyle = m.gk ? "#ffb02e" : TEAM[m.side];
    c.beginPath();
    c.arc(p.x, p.y, 11, 0, 7);
    c.fill();
    c.strokeStyle = m.gk ? TEAM[m.side] : "#05080f";
    c.lineWidth = 3;
    c.stroke();
  }
  const b = flat(r.ball.x, r.ball.y);
  c.fillStyle = BALL;
  c.beginPath();
  c.arc(b.x, b.y, 7, 0, 7);
  c.fill();
  c.strokeStyle = BALL;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(b.x, b.y, 15, 0, 7);
  c.stroke();
  const y = TV + MAP;
  c.fillStyle = "#070b16";
  c.fillRect(0, y, W, BAR);
  c.fillStyle = "#fff";
  c.font = '800 24px "Saira Condensed", sans-serif';
  c.textAlign = "left";
  c.fillText("PITCH REPLAY", 24, y + 35);
  c.textAlign = "right";
  c.fillText(clock, W - 24, y + 35);
  c.fillStyle = "#27304a";
  c.fillRect(190, y + 24, 680, 7);
  c.fillStyle = BALL;
  c.fillRect(190, y + 24, 680 * done, 7);
}

export function MatchView({
  replay,
  minute,
  clock,
  slow,
}: {
  replay: Replay;
  minute: number;
  clock: string;
  slow: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    live = useRef({ minute, clock, slow });
  live.current = { minute, clock, slow };
  useEffect(() => {
    const cv = ref.current!,
      c = cv.getContext("2d")!,
      k =
        Math.min(matchMedia("(pointer: coarse)").matches ? 1.5 : 2, devicePixelRatio || 1) *
        Math.min(1, cv.clientWidth / W || 1);
    cv.width = W * k;
    cv.height = H * k;
    let raf = 0,
      last = performance.now(),
      cam = replay.ball.x;
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000) / live.current.slow;
      last = now;
      for (let t = dt; t > 0; t -= 0.034) replay.step(Math.min(t, 0.034));
      cam += (Math.max(22, Math.min(83, replay.ball.x)) - cam) * Math.min(1, dt * 3.2);
      c.setTransform(k, 0, 0, k, 0, 0);
      drawTv(c, replay, cam);
      drawMap(c, replay, Math.min(1, live.current.minute / 90), live.current.clock);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [replay]);
  return (
    <canvas
      ref={ref}
      className="mv"
      role="img"
      aria-label="Match replay: broadcast view above, top-down pitch below. The commentary lists every key moment."
    />
  );
}
