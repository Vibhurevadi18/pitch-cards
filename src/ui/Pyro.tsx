/* Smoke, flame jets and fireworks for big moments, on one canvas (sprites drawn once, capped resolution) so phones stay smooth. */
import { useEffect, useRef } from "react";
import { sfx } from "./kit";

export type PyroMode = "smoke" | "jets" | "show" | "entrance";
interface P {
  k: "smoke" | "spark" | "rocket" | "flame";
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  t: number;
  life: number;
  c: number;
  rot: number;
  tail?: boolean;
}
const MAX = 900;

function blob(color: string, soft: boolean) {
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const c = s.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, soft ? color : "#fff");
  g.addColorStop(soft ? 0.4 : 0.25, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.globalAlpha = soft ? 0.5 : 1;
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return s;
}

export function Pyro({ color, mode, big = false }: { color: string; mode: PyroMode; big?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null),
    live = useRef(mode);
  live.current = mode;
  useEffect(() => {
    const cv = ref.current,
      c = cv?.getContext("2d");
    if (!cv || !c) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const phone = matchMedia("(pointer: coarse)").matches,
      rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const k = Math.min(phone ? 1 : 1.5, devicePixelRatio || 1),
      amount = phone ? 0.6 : 1;
    let W = 0,
      H = 0;
    const size = () => {
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = W * k;
      cv.height = H * k;
    };
    size();
    addEventListener("resize", size);
    const glow = [color, "#ffffff", "#ffc23d", "#ff7a1a", "#ff3d6e", "#4fa8ff", "#5ef2a0"].map((x) => blob(x, false)),
      smoke = [blob("#aab4c8", true), blob(color, true)];
    const ps: P[] = [],
      add = (p: Partial<P> & Pick<P, "k" | "x" | "y">) => {
        if (ps.length < MAX * amount) ps.push({ vx: 0, vy: 0, r: 4, t: 0, life: 1, c: 0, rot: rnd(0, 6), ...p });
      };
    const puff = (x: number, y: number, vx: number, vy: number, c = 0) =>
      add({ k: "smoke", x, y, vx, vy, r: rnd(70, 130) * (W < 600 ? 0.7 : 1), life: rnd(2.2, 4), c });
    const burst = (x: number, y: number, c: number) => {
      const n = Math.round((big ? 80 : 60) * amount),
        v = rnd(420, 640) * (W < 600 ? 0.55 : 1),
        ring = Math.random() < 0.35,
        gold = Math.random() < 0.35;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2,
          s = ring ? v : v * Math.sqrt(Math.random());
        add({
          k: "spark",
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          r: rnd(9, 15),
          life: gold ? rnd(1.6, 2.6) : rnd(0.9, 1.6),
          c: gold ? 2 : i % 5 ? c : 1,
          tail: true,
        });
      }
      add({ k: "spark", x, y, r: 220, life: 0.25, c: 1 });
      for (let i = 0; i < 3; i++) puff(x, y, rnd(-30, 30), rnd(-20, 10), 1);
      if (performance.now() - lastBoom > 450) {
        lastBoom = performance.now();
        sfx("boom");
      }
    };
    let raf = 0,
      last = performance.now(),
      lastBoom = 0,
      at = 0,
      was: PyroMode | "" = "",
      next = 0,
      fog = 0,
      jet = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000),
        m = live.current;
      last = now;
      at += dt;
      if (m !== was) {
        was = m;
        at = 0;
        next = m === "show" ? 0.25 : 0.1;
        // smoke cannons from both sides as the star arrives
        if (m !== "smoke")
          for (let i = 0; i < 26 * amount; i++) {
            const s = i % 2 ? 1 : -1;
            puff(s > 0 ? -20 : W + 20, H * rnd(0.72, 1), s * rnd(120, 520), rnd(-140, -10), i % 3 ? 0 : 1);
          }
      }
      const on = m !== "entrance" || at < 2.2;
      fog -= dt;
      if (on && fog <= 0) {
        fog = 0.09 / amount;
        const s = Math.random() < 0.5 ? 1 : -1;
        puff(
          s > 0 ? rnd(-40, W * 0.3) : rnd(W * 0.7, W + 40),
          H * rnd(0.88, 1.04),
          s * rnd(10, 70),
          rnd(-30, -6),
          Math.random() < 0.3 ? 1 : 0,
        );
      }
      jet -= dt;
      if ((m === "jets" || (m !== "smoke" && at < 1.3)) && jet <= 0) {
        jet = 0.016;
        for (const x of W < 600 ? [0.06, 0.94] : [0.05, 0.17, 0.83, 0.95])
          for (let i = 0; i < 2; i++)
            add({
              k: "flame",
              x: W * x + rnd(-6, 6),
              y: H,
              vx: rnd(-40, 40),
              vy: -H * rnd(0.75, 1.25),
              r: rnd(16, 34),
              life: rnd(0.3, 0.6),
              c: i ? 3 : 2,
            });
      }
      if ((m === "show" || (m === "entrance" && at < 1.6)) && at > next) {
        next = at + (at < 5 ? rnd(0.16, 0.42) : rnd(0.9, 1.7)) / (big ? 1.3 : 1);
        add({
          k: "rocket",
          x: W * (Math.random() < 0.5 ? rnd(0.06, 0.36) : rnd(0.64, 0.94)),
          y: H,
          vx: rnd(-40, 40),
          vy: -H * rnd(1.05, 1.5),
          r: 7,
          life: rnd(0.5, 0.7),
          c: Math.random() < 0.45 ? 0 : 2 + Math.floor(Math.random() * 5),
        });
      }
      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, W, H);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.t += dt;
        if (p.t >= p.life) {
          ps[i] = ps[ps.length - 1];
          ps.pop();
          if (p.k === "rocket") burst(p.x, p.y, p.c);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.k === "smoke") {
          p.vx *= 1 - 1.1 * dt;
          p.vy *= 1 - 0.5 * dt;
        }
        if (p.k === "spark") {
          p.vx *= 1 - 1.7 * dt;
          p.vy = p.vy * (1 - 1.7 * dt) + 150 * dt;
        }
        if (p.k === "flame") p.vy *= 1 - 1.6 * dt;
        if (p.k === "rocket") {
          p.vy *= 1 - 0.9 * dt;
          add({ k: "spark", x: p.x, y: p.y, vx: rnd(-20, 20), vy: rnd(20, 80), r: 4, life: 0.35, c: 2 });
        }
      }
      for (const p of ps)
        if (p.k === "smoke") {
          const f = p.t / p.life,
            r = p.r * (1 + f * 1.4);
          c.globalAlpha = Math.min(1, f * 5) * (1 - f) * 0.5;
          c.drawImage(smoke[p.c], p.x - r, p.y - r * 0.7, r * 2, r * 1.4);
        }
      c.globalCompositeOperation = "lighter";
      for (const p of ps)
        if (p.k !== "smoke") {
          const f = p.t / p.life,
            r = p.k === "flame" ? p.r * (0.6 + f) : p.r * (1 - f * 0.5);
          c.globalAlpha = p.k === "flame" ? (1 - f) * 0.75 : 1 - f * f;
          c.drawImage(glow[p.c], p.x - r, p.y - r, r * 2, r * 2);
          if (p.tail) {
            c.globalAlpha *= 0.4;
            c.drawImage(glow[p.c], p.x - p.vx * 0.035 - r * 0.7, p.y - p.vy * 0.035 - r * 0.7, r * 1.4, r * 1.4);
          }
        }
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      if (m === "entrance" && at > 2.2 && !ps.length) return; // done: stop using the battery
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", size);
    };
  }, [color, big]);
  return <canvas ref={ref} className="pyro" aria-hidden="true" />;
}
