/* Draws a live match (engine/kick.ts): flat, inked footballers in a night stadium (stadium3d.ts). No rules here. */
import * as THREE from "three";
import FACES from "../data/faces.json";
import type { Card } from "../engine/catalog";
import { BALL, BAR, GOAL, LX, type Kick, type Man } from "../engine/kick";
import { loadBodies, ramp, type Footballer, type Pose } from "./body3d";
import { cutUrl } from "./CardView";
import { makeFx } from "./fx3d";
import { makePickups } from "./pickups3d";
import { makeStage, type Keep } from "./scene3d";
import { stadium } from "./stadium3d";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (k: number) => 1 - (1 - k) ** 3;
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
function paint(keep: Keep, w: number, h: number, draw: Draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = keep(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Skin and hair colours read off the player's own card picture; a neutral look when there is none. */
async function looks(card: Card): Promise<{ skin: string; hair: string }> {
  const plain = { skin: "#c68a63", hair: "#2a1c17" },
    url = cutUrl(card),
    f = url && (FACES as unknown as Record<string, number[]>)[url.slice(9, -5)];
  if (!url || !f) return plain;
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement("canvas"),
      g = c.getContext("2d", { willReadFrequently: true })!;
    c.width = c.height = 24;
    const [cx, cy, fh] = f,
      at = (y: number, half: number) => {
        const r = half * fh * im.height;
        g.clearRect(0, 0, 24, 24);
        g.drawImage(im, cx * im.width - r, (cy + y * fh) * im.height - r / 2, r * 2, r, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data,
          px: number[][] = [];
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 220) px.push([d[i], d[i + 1], d[i + 2]]);
        px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
        return px;
      },
      skin = at(0.08, 0.22),
      hair = at(-0.56, 0.18);
    if (skin.length < 50) return plain;
    const s = skin[Math.floor(skin.length * 0.6)],
      h = hair[Math.floor(hair.length * 0.15)] ?? [40, 28, 24];
    if (s[0] - s[2] < 12) return plain; // a black and white photo
    const css = (p: number[], k: number) => `rgb(${p.map((v) => Math.min(255, Math.round(v * k))).join()})`;
    return { skin: css(s, 1.06), hair: css(h, 0.95) };
  } catch {
    return plain;
  }
}

/** A goal at one end, its net a sheet of strings that bulges. */
function goal(scene: THREE.Scene, keep: Keep, s: 1 | -1) {
  const g = new THREE.Group(),
    white = keep(new THREE.MeshToonMaterial({ color: "#fffdf5", gradientMap: ramp(keep) })),
    bar = (len: number, x: number, y: number, flat: boolean) => {
      const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.075, 0.075, len, 10)), white);
      m.position.set(x, y, 0);
      if (flat) m.rotation.z = Math.PI / 2;
      m.castShadow = true;
      g.add(m);
    };
  bar(BAR + 0.1, -GOAL - 0.07, BAR / 2, false);
  bar(BAR + 0.1, GOAL + 0.07, BAR / 2, false);
  bar(GOAL * 2 + 0.3, 0, BAR + 0.07, true);
  const pts: number[] = [],
    gap = 0.2,
    deep = 1.7,
    sheet = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => {
      const na = Math.round(a.length() / gap),
        nb = Math.round(b.length() / gap),
        at = (i: number, j: number) =>
          o
            .clone()
            .addScaledVector(a, i / na)
            .addScaledVector(b, j / nb);
      for (let i = 0; i <= na; i++)
        for (let j = 0; j <= nb; j++) {
          if (i < na) pts.push(...at(i, j), ...at(i + 1, j));
          if (j < nb) pts.push(...at(i, j), ...at(i, j + 1));
        }
    };
  sheet(V(-GOAL, BAR, 0), V(GOAL * 2), V(0, -0.1, -0.8));
  sheet(V(-GOAL, BAR - 0.1, -0.8), V(GOAL * 2), V(0, -BAR + 0.1, 0.8 - deep));
  for (const k of [-1, 1]) sheet(V(k * GOAL, 0, 0), V(0, 0, -deep), V(0, BAR - 0.05, 0));
  for (let i = 0; i < pts.length; i += 3)
    pts[i + 2] = Math.max(pts[i + 2], -0.8 + (0.8 - deep) * (1 - Math.min(1, Math.max(0, pts[i + 1] / (BAR - 0.1)))));
  const geo = keep(new THREE.BufferGeometry()),
    attr = new THREE.Float32BufferAttribute(pts, 3);
  geo.setAttribute("position", attr);
  g.add(
    new THREE.LineSegments(
      geo,
      keep(new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.62 })),
    ),
  );
  g.position.x = s * LX;
  g.rotation.y = (-s * Math.PI) / 2;
  scene.add(g);
  let was = 0;
  return (y: number, z: number, amount: number) => {
    if (!amount && !was) return;
    was = amount;
    const lx = z * s;
    for (let i = 0; i < pts.length; i += 3) {
      const d = (pts[i] - lx) ** 2 + (pts[i + 1] - y) ** 2 + ((pts[i + 2] + 1.2) * 0.5) ** 2;
      attr.setXYZ(i / 3, pts[i], pts[i + 1], pts[i + 2] - amount * Math.exp(-d * 1.3));
    }
    attr.needsUpdate = true;
  };
}

/** Arms, legs and lean for whatever a man is doing. */
function gait(m: Man, time: number): Pose {
  const v = Math.hypot(m.vx, m.vz),
    a = Math.min(1, v / 5.5),
    p = m.run * 2.35,
    leg = (q: number) => {
      const swing = Math.sin(q) * (0.25 + a * 0.85) * Math.min(1, a * 3),
        bend = Math.max(0, Math.cos(q)) * a * 1.5 + 0.12;
      return [swing, bend];
    },
    [r, rb] = leg(p),
    [l, lb] = leg(p + Math.PI),
    idle = Math.sin(time * 2.4 + m.role) * 0.04 * (1 - a);
  return {
    spine: V(0, 1, 0.1 + a * 0.26 + idle),
    thighR: V(-0.1, -1, r + 0.08),
    shinR: V(-0.02, -1, r - rb),
    thighL: V(0.1, -1, l + 0.08),
    shinL: V(0.02, -1, l - lb),
    armR: V(-0.42, -0.9, l * 0.85),
    foreR: V(0.05, -0.75 + a * 0.75, 0.35 + a * 0.6 + l * 0.3),
    armL: V(0.42, -0.9, r * 0.85),
    foreL: V(-0.05, -0.75 + a * 0.75, 0.35 + a * 0.6 + r * 0.3),
  };
}

/** How loud the ground is: the ball near a goal, a lit star, the last seconds of a close one. */
export const hypeOf = (k: Kick) =>
  Math.min(
    1,
    Math.max(0, (Math.abs(k.ball.x) - 8) / 10) +
      (k.fire[0] || k.fire[1] ? 0.3 : 0) +
      (k.time > 70 && Math.abs(k.score[0] - k.score[1]) < 2 ? 0.25 : 0),
  );

export async function makeKick(
  el: HTMLElement,
  teams: [Card[], Card[]],
  names: [string, string],
  kit: [string, string],
  calm: boolean,
) {
  const phone = !matchMedia("(pointer: fine)").matches;
  let tall = false,
    onFrame: (dt: number) => Kick | undefined = () => undefined,
    time = 0,
    cut = true;
  const st = makeStage(
      el,
      (x) => {
        tall = x;
        cut = true;
      },
      (dt) => {
        draw(dt);
        return true;
      },
      false,
    ),
    { scene, cam, keep, renderer } = st;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const ground = stadium(scene, keep, phone, { home: "#1f9e8c", away: kit[0], names, calm }),
    nets = [goal(scene, keep, 1), goal(scene, keep, -1)],
    pickups = makePickups(scene, keep, calm),
    effects = makeFx(scene, keep, calm);
  let juice = { shake: 0, slow: 1, punch: 0 };

  // the ball: big enough to follow
  const ball = new THREE.Mesh(
    keep(new THREE.IcosahedronGeometry(BALL * 1.35, 3)),
    keep(
      new THREE.MeshToonMaterial({
        gradientMap: ramp(keep),
        map: paint(keep, 256, 128, (g) => {
          g.fillStyle = "#fffdf6";
          g.fillRect(0, 0, 256, 128);
          g.fillStyle = "#1c1a2b";
          for (let i = 0; i < 10; i++) {
            g.beginPath();
            g.arc((i % 5) * 51 + (i > 4 ? 38 : 12), i > 4 ? 86 : 42, 12, 0, 7);
            g.fill();
          }
          g.fillRect(0, 0, 256, 10);
          g.fillRect(0, 118, 256, 10);
        }),
      }),
    ),
  );
  ball.castShadow = true;
  scene.add(ball);
  const mark = (color: string) => {
    const g = new THREE.Group(),
      ringM = new THREE.Mesh(
        keep(new THREE.RingGeometry(0.52, 0.66, 36)),
        keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false })),
      ),
      tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.2, 0.32, 4)), keep(new THREE.MeshBasicMaterial({ color })));
    ringM.rotation.x = -Math.PI / 2;
    ringM.position.y = 0.03;
    tip.rotation.x = Math.PI;
    tip.position.y = 2.62;
    g.add(ringM, tip);
    scene.add(g);
    return { g, tip };
  };
  const you = mark("#ffd23f");

  let men: Footballer[];
  try {
    const [make, faces] = await Promise.all([loadBodies(keep), Promise.all(teams.flat().map(looks))]);
    men = teams.flatMap((t, side) =>
      t.map((card, role) => {
        const gk = !role,
          f = make({
            shirt: gk ? (side ? "#8a4fc0" : "#f0a92b") : side ? kit[0] : "#1f9e8c",
            shorts: gk ? "#2b3047" : side ? kit[1] : "#fff3dc",
            socks: side ? "#fff3dc" : "#1f9e8c",
            boots: "#fffdf6",
            gloves: gk ? "#fff6df" : undefined,
            ...faces[side * 4 + role],
          });
        f.name(card.short, String([1, 4, 8, 9][role]), side || gk ? "#fff8e6" : "#fff8e6");
        scene.add(f.root);
        return f;
      }),
    );
  } catch (e) {
    st.stop();
    throw e;
  }

  const UP = V();
  function body(f: Footballer, m: Man, k: Kick) {
    const dir = m.dir,
      yaw = Math.atan2(Math.cos(dir), Math.sin(dir)),
      s = m.side ? -1 : 1;
    f.root.rotation.set(0, yaw, 0);
    f.root.position.set(m.x, 1, m.z);
    let p = gait(m, time);
    const dz = m.hz - m.z,
      far = m.dive ? Math.min(1, Math.max(0, (Math.hypot(dz, Math.max(0, m.hy - 1.3)) - 0.3) / 0.8)) : 0;
    if (!m.role && m.dive) {
      // a keeper at full stretch: the hands are where the rules put them, the body follows
      const lean = Math.atan2(dz, Math.max(0.15, m.hy + 0.2)) * far;
      f.root.rotation.set(0, (s * Math.PI) / 2, lean * s);
      UP.set(0, Math.cos(lean), Math.sin(lean));
      const hand = V(m.x + s * 0.12, m.hy, m.hz),
        pelvis = V(m.x, 0.9, m.z).lerp(hand.clone().addScaledVector(UP, -1.24), far);
      pelvis.y = Math.max(0.26, pelvis.y);
      f.root.position.copy(pelvis);
      p = {
        ...p,
        thighL: V(0.2, -1, dz * s < 0 ? 0.5 : -0.1),
        shinL: V(0.05, -0.8, -0.5),
        thighR: V(-0.2, -1, dz * s > 0 ? 0.5 : -0.1),
        shinR: V(-0.05, -0.8, -0.5),
      };
      f.pose(p, hand);
      return;
    }
    if (m.slide > 0) {
      f.root.rotation.x = -1.05;
      f.root.position.y = 0.36;
      f.pose({
        spine: V(0, 1, 0.35),
        thighR: V(-0.08, -1, 0.25),
        shinR: V(0, -1, 0.1),
        thighL: V(0.25, -0.7, 0.75),
        shinL: V(0, -0.9, -0.6),
        armL: V(0.9, -0.3, -0.5),
        foreL: V(0.6, -0.5, -0.4),
        armR: V(-0.9, 0.2, 0.1),
        foreR: V(-0.6, 0.4, 0.2),
      });
      return;
    }
    if (m.kick > 0) {
      const a = -0.75 + ease(1 - m.kick / 0.3) * 2;
      p = {
        ...p,
        spine: V(0, 1, 0.05),
        thighR: V(-0.08, -1, a * 0.95),
        shinR: V(0, -1, a * 0.75),
        thighL: V(0.1, -1, 0.05),
        shinL: V(0.02, -1, -0.2),
        armL: V(0.8, -0.4, 0.5),
        armR: V(-0.8, -0.4, -0.5),
      };
    } else if (m.stun > 0.05) {
      const w = Math.min(1, m.stun * 2);
      p = {
        ...p,
        spine: V(Math.sin(time * 14) * 0.2 * w, 1, 0.75 * w),
        armL: V(1, 0.1, 0.4),
        foreL: V(0.8, 0.3, 0.4),
        armR: V(-1, -0.1, 0.4),
        foreR: V(-0.8, 0.2, 0.4),
      };
    } else if (!m.role && k.owner !== k.men.indexOf(m)) {
      p = {
        ...p,
        spine: V(0, 1, 0.34),
        armL: V(0.65, -0.6, 0.35),
        foreL: V(0.3, 0.2, 0.9),
        armR: V(-0.65, -0.6, 0.35),
        foreR: V(-0.3, 0.2, 0.9),
      };
      p.thighL!.x += 0.22;
      p.thighR!.x -= 0.22;
    }
    const won = k.phase === "goal" && k.men[k.scorer]?.side === m.side,
      over = k.phase === "over" && k.score[m.side] > k.score[m.side ? 0 : 1];
    if (won || over) {
      const w = Math.sin(time * 9 + m.role) * 0.25;
      p = {
        ...p,
        spine: V(0, 1, -0.08),
        armL: V(0.55, 0.9 + w, 0.1),
        foreL: V(0.2, 1, 0.1),
        armR: V(-0.55, 0.9 - w, 0.1),
        foreR: V(-0.2, 1, 0.1),
      };
    }
    // the keeper hugs a ball he has caught
    f.pose(
      p,
      !m.role && k.owner === k.men.indexOf(m)
        ? V(m.x + Math.cos(dir) * 0.32, 1.05, m.z + Math.sin(dir) * 0.32)
        : undefined,
    );
    f.root.position.y -= f.feet();
    if (won || over) f.root.position.y += Math.abs(Math.sin(time * 7 + m.role * 1.7)) * 0.32;
  }

  const eye = V(),
    look = V(),
    lookNow = V();
  let hit = 9,
    hitAt = [0, 0, 1];
  function draw(dt: number) {
    time += dt;
    const k = onFrame(dt * juice.slow);
    if (!k) {
      ground.tick(dt, { happy: null, hype: 0, fx: 0, fz: 0, score: [0, 0], clock: "0'", tall });
      return;
    }
    const b = k.ball,
      party = k.phase === "goal" || k.phase === "over";
    k.men.forEach((m, i) => body(men[i], m, k));
    pickups.tick(dt, k, k.active[0]);
    juice = effects.tick(dt, k);
    if (k.beats.includes("goal")) {
      hit = 0;
      hitAt = [b.y, b.z, b.x > 0 ? 0 : 1];
    }
    hit += dt;
    nets[hitAt[2]](hitAt[0], hitAt[1], hit < 1.4 ? 0.6 * Math.exp(-hit * 3) * Math.cos(hit * 9) : 0);
    ball.position.set(b.x, b.y * 1.0 + BALL * 0.35, b.z);
    ball.rotation.z -= b.vx * dt * 5;
    ball.rotation.x += b.vz * dt * 5;
    const a = k.men[k.active[0]];
    you.g.visible = k.phase === "play" || k.phase === "ready";
    you.g.position.set(a.x, 0, a.z);
    you.tip.position.y = 2.62 + Math.sin(time * 6) * 0.08;
    // the camera: from the touchline on a wide screen, from behind your goal on a tall one
    const star = party && (k.phase === "over" || k.t > 0.6) && k.men[k.scorer],
      fx = star ? star.x : b.x,
      fz = star ? star.z : b.z;
    if (tall) {
      // deep in your own half, drop and look up the pitch: otherwise it is all grass
      const deep = star ? 0 : Math.max(0, Math.min(1, (-fx - 7) / 10));
      eye.set(Math.max(-LX - 3, Math.min(LX - 14, fx - (star ? 8 : 12.5))), (star ? 6 : 10.5) - deep * 2.5, fz * 0.82);
      look.set(star ? fx + 1 : fx + 3 + deep * 6, 0.6, fz * 0.9);
    } else {
      // a held shot or a goal: lean towards the goal so the aim star stays in the picture
      const near = k.phase === "goal" || k.charge[0] ? 7 : 9,
        cx = Math.max(-LX + 9, Math.min(LX - near, fx * 0.95 + (k.charge[0] ? 4 : 0)));
      eye.set(cx, star ? 4.2 : 6.6, star ? fz + 9.5 : 17.5 + fz * 0.25);
      look.set(cx + (star ? 0 : (fx - cx) * 0.3), star ? 2.1 : 2, star ? fz : -2.5 + fz * 0.45);
    }
    if (cut) {
      cam.position.copy(eye);
      lookNow.copy(look);
      cut = false;
    }
    const f = 1 - Math.exp(-dt * 4.2);
    cam.position.lerp(eye, f);
    lookNow.lerp(look, f);
    cam.fov = (tall ? 58 : 43) * (1 - juice.punch * 0.08);
    cam.updateProjectionMatrix();
    cam.lookAt(lookNow);
    const { shake } = juice;
    if (shake && !calm) {
      cam.rotation.x += Math.sin(time * 71) * shake * shake * 0.02;
      cam.rotation.y += Math.sin(time * 83) * shake * shake * 0.02;
    }
    ground.tick(dt, {
      happy:
        k.phase === "goal"
          ? k.men[k.scorer].side
          : k.phase === "over" && k.score[0] !== k.score[1]
            ? k.score[0] > k.score[1]
              ? 0
              : 1
            : null,
      hype: hypeOf(k),
      fx,
      fz,
      score: k.score,
      clock: `${Math.min(90, Math.floor(k.time))}'`,
      tall,
    });
  }
  st.start();
  return {
    stop: st.stop,
    /** Called before every picture with the seconds since the last; returns the match to draw. */
    run(f: (dt: number) => Kick | undefined) {
      onFrame = f;
    },
    /** A stick pushed on the screen, as a direction on the pitch. */
    turn: (x: number, y: number) => (tall ? { x: -y, z: x } : { x, z: y }),
  };
}
export type Kick3D = Awaited<ReturnType<typeof makeKick>>;
