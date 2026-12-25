/* Draws a live match (engine/kick.ts): flat, inked footballers in a night stadium (stadium3d.ts). No rules here. */
import * as THREE from "three";
import type { Card } from "../engine/catalog";
import { BALL, BAR, GOAL, LX, LZ, SIZE, type Kick, type Man } from "../engine/kick";
import { darkAt, venueOf, type GroundId } from "../engine/rivals";
import { hash } from "../engine/rng";
import { CUTS, loadBodies, ramp, type Footballer } from "./body3d";
import { makeFx } from "./fx3d";
import { move } from "./moves3d";
import { looks } from "./people3d";
import { makePickups } from "./pickups3d";
import { makeStage, type Keep } from "./scene3d";
import { at } from "./run3d";
import { stadium } from "./stadium3d";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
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
  venue: GroundId = venueOf(names[1]),
  night = darkAt(venue),
) {
  const phone = !matchMedia("(pointer: fine)").matches;
  let tall = false,
    onFrame: (dt: number) => Kick | undefined = () => undefined,
    time = 0,
    bank = 0,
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
  const ground = stadium(scene, keep, phone, { home: "#1f9e8c", away: kit[0], names, calm, venue, night }),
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
      flat = (r0: number, r1: number, color: string, y: number) => {
        const m = new THREE.Mesh(
          keep(new THREE.RingGeometry(r0, r1, 40)),
          keep(new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false })),
        );
        m.rotation.x = -Math.PI / 2;
        m.position.y = y;
        return m;
      },
      tip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.24, 0.34, 4)), keep(new THREE.MeshBasicMaterial({ color }))),
      line = new THREE.Mesh(
        tip.geometry,
        keep(new THREE.MeshBasicMaterial({ color: "#17131c", side: THREE.BackSide })),
      );
    line.scale.setScalar(1.35);
    tip.add(line);
    tip.rotation.x = Math.PI;
    g.add(flat(0.55, 0.82, "#17131c", 0.028), flat(0.6, 0.77, color, 0.032), tip);
    scene.add(g);
    return { g, tip };
  };
  const you = mark("#ffd23f");
  // a soft dark patch under every boot: he stands on the grass, whichever way the lamps throw his shadow
  const under = new THREE.InstancedMesh(
      keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
      keep(
        new THREE.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          map: paint(keep, 64, 64, (g) => {
            const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
            r.addColorStop(0, "rgba(12,10,30,.6)");
            r.addColorStop(1, "rgba(12,10,30,0)");
            g.fillStyle = r;
            g.fillRect(0, 0, 64, 64);
          }),
        }),
      ),
      SIZE * 4,
    ),
    patch = new THREE.Matrix4();
  under.frustumCulled = false;
  scene.add(under);

  let men: Footballer[];
  /** Models the man in place `i`; `shirt` is for a guest in colours of his own. */
  let dress: (i: number, card: Card, shirt?: string) => Promise<Footballer>;
  try {
    const make = await loadBodies(keep),
      faces = await Promise.all(teams.flat().map(looks)),
      best = teams.map((t) => t.reduce((a, b) => (b.overall > a.overall ? b : a)));
    dress = async (i, card, shirt) => {
      const side = i < SIZE ? 0 : 1,
        role = i % SIZE,
        gk = !role,
        f = make({
          shirt: shirt ?? (gk ? (side ? "#8a4fc0" : "#f0a92b") : side ? kit[0] : "#1f9e8c"),
          shorts: gk ? "#2b3047" : side ? kit[1] : "#fff3dc",
          socks: side ? "#fff3dc" : (shirt ?? "#1f9e8c"),
          boots: "#fffdf6",
          gloves: gk ? "#fff6df" : undefined,
          // you play in the yoke; each rival kit keeps a print of its own
          cut: gk ? CUTS.keeper : side ? 1 + (hash(kit[0]) % 4) : CUTS.yoke,
          captain: card === best[side],
          ...(teams.flat()[i] === card ? faces[i] : await looks(card)),
        });
      f.name(card.short, String([1, 4, 8, 10, 9][role]), "#fff8e6");
      return f;
    };
    men = [];
    for (const [i, card] of teams.flat().entries()) {
      // a breath between men, so a slow phone never freezes while they are modelled
      await new Promise((r) => setTimeout(r));
      const f = await dress(i, card);
      scene.add(f.root);
      men.push(f);
    }
    // the inks are mixed off to the side, so the first picture does not wait for them
    await renderer.compileAsync(scene, cam);
  } catch (e) {
    st.stop();
    throw e;
  }

  const eye = V(),
    look = V(),
    lookNow = V();
  let hit = 9,
    hitAt = [0, 0, 1];
  // Snow Goals is filmed: behind him, after the ball, the keeper close up in slow motion, then the scorer
  let shot: "aim" | "chase" | "close" | "star" = "aim",
    crawl = 1,
    closeZ = 0,
    closeFor = 0;
  const FOV = { aim: [62, 40], chase: [70, 50], close: [74, 50], star: [58, 36] };
  function film(k: Kick, dt: number) {
    const b = k.ball,
      left = LX - b.x,
      was = shot,
      star = k.men[k.scorer];
    closeFor = shot === "close" ? closeFor + dt : 0;
    if (k.owner === 4 || k.phase === "ready") shot = "aim";
    else if (k.phase === "goal" && k.t > 0.75 && (was === "star" || closeFor > 0.9)) shot = "star";
    else if (was === "aim") shot = "chase";
    else if (was === "chase" && !calm && (left < 4.6 || k.phase === "goal" || b.vx < 1)) {
      shot = "close";
      closeZ = Math.max(-GOAL, Math.min(GOAL, b.z + (b.vz * left) / Math.max(6, b.vx)));
    } else if (was === "chase" && calm && k.phase === "goal") shot = "close";
    if (shot !== was && shot !== "chase") cut = true;
    // the better the goal, the longer the wait
    const fancy = !!k.how && k.how !== "gold";
    crawl =
      calm || k.phase !== "play" || b.vx < 1
        ? 1
        : shot === "chase"
          ? 0.6
          : shot === "close"
            ? fancy
              ? 0.13
              : 0.22
            : 1;
    if (shot === "aim") {
      const m = k.men[4];
      eye.set(m.x - (tall ? 5.6 : 4.8), tall ? 3.1 : 2.5, m.z * 1.25 + (tall ? 0.5 : 1.3));
      look.set(LX, tall ? 0.5 : 0.9, m.z * 0.25);
    } else if (shot === "chase") {
      eye.set(Math.min(LX - 6, b.x - 3.4), 0.9 + b.y * 0.5, b.z * 0.9);
      look.set(LX, 1.2, b.z * 0.5);
    } else if (shot === "close") {
      // low, on the far side of the corner it is going to, and creeping in
      eye.set(LX - (tall ? 5.4 : 4.7) + Math.min(1, closeFor) * 0.7, 0.75, closeZ * 0.3);
      look.set(LX, 1.3, closeZ * 0.45);
    } else {
      // round the side he turns to when he dances (moves3d); he stands above the result on a tall screen
      const a = Math.PI * 0.62 + Math.sin(time * 0.6) * 0.35;
      eye.set(star.x + Math.cos(a) * 5, 1.3, Math.min(LZ - 0.6, star.z + Math.sin(a) * 5));
      look.set(star.x, tall ? 0.45 : 1.95, star.z);
    }
  }
  /** Close up he always flies for it. Only the picture: the rules decide whether he gets there. */
  const flies = (m: Man, k: Kick): Man => {
    if (shot !== "close" || k.owner >= 0) return m;
    const u = Math.min(1, closeFor / 0.9),
      far = u * u * (3 - 2 * u),
      gap = closeZ - m.z,
      // fingertips short of it, so the ball stays in the picture; all the way if he is really there
      there = m.dive && Math.abs(m.hz - closeZ) < 0.6 ? 0 : 0.95,
      reach = Math.sign(gap) * Math.max(0.5, Math.min(1.9, Math.abs(gap) - there));
    return {
      ...m,
      vx: 0,
      vz: 0,
      stun: 0,
      dive: { z: closeZ, y: 1.6 },
      hz: m.z + reach * far,
      hy: 1 + 0.5 * far,
      y: Math.max(m.y, 0.35 * far),
    };
  };
  function draw(dt: number) {
    time += dt;
    const k = onFrame(dt * Math.min(juice.slow, crawl));
    if (!k) {
      ground.tick(dt, { happy: null, hype: 0, fx: 0, fz: 0, score: [0, 0], clock: "0'", tall });
      return;
    }
    const b = k.ball,
      party = k.phase === "goal" || k.phase === "over";
    k.men.forEach((m, i) => {
      const { root } = men[i],
        size = root.scale.y + ((k.powers[m.side].giant ? 1.35 : 1) - root.scale.y) * (1 - Math.exp(-dt * 9)); // as in pickups3d
      root.scale.setScalar(size);
      move(men[i], k.drill && !k.spot && i === SIZE ? flies(m, k) : m, k, time);
      const won = k.phase === "goal" && k.men[k.scorer]?.side === m.side;
      men[i].mood(won ? "shout" : k.phase === "play" && Math.hypot(m.vx, m.vz) > 6.5 ? "effort" : "calm");
    });
    men.forEach((f, i) => {
      for (const [n, foot] of (["footL", "footR"] as const).entries()) {
        const p = at(f, foot),
          s = f.root.scale.y,
          w = Math.max(0, 1 - Math.max(0, p.y - 0.12 * s) / 0.9) * 0.62 * s;
        under.setMatrixAt(i * 2 + n, patch.makeScale(w, 1, w).setPosition(p.x, 0.022, p.z));
      }
    });
    under.instanceMatrix.needsUpdate = true;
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
    you.g.visible = !k.drill && (k.phase === "play" || k.phase === "ready");
    you.g.position.set(a.x, 0, a.z);
    you.tip.position.y = 2.85 * men[k.active[0]].root.scale.y + Math.sin(time * 6) * 0.08;
    // the camera: from the touchline on a wide screen, from behind your goal on a tall one
    const star = party && (k.phase === "over" || k.t > 0.6) && k.men[k.scorer],
      fx = star ? star.x : b.x,
      fz = star ? star.z : b.z;
    if (k.drill && !k.spot) film(k, dt);
    else if (k.spot) {
      // penalties: over the taker's shoulder, whoever he is
      const s = k.spot;
      eye.set(s * (LX - (tall ? 15 : 12.2)), tall ? 4.6 : 3.3, 0);
      look.set(s * LX, tall ? 0.7 : -0.1, 0);
    } else if (tall && star) {
      eye.set(Math.max(-LX - 3, Math.min(LX - 14, fx - 8)), 6, fz * 0.82);
      look.set(fx + 1, 0.6, fz * 0.9);
    } else if (tall) {
      // over your team's shoulder: lower and closer the nearer you get to their goal, higher over your own box,
      // where the keeper has to stay above the thumbs
      const home = Math.max(0, Math.min(1, (-fx - 7) / 8)),
        near = Math.max(0, Math.min(1, (fx + 2) / 16)),
        high = 13 - near * 3 + home * 3,
        x = Math.max(-LX - 3, fx - 13 + near * 2),
        ball = Math.atan2(high, fx - x) - 0.17,
        down = ball + (Math.max(ball, 1.1) - ball) * home,
        // across with him, never more than a step or two behind: he stays in the picture on the wing,
        // and the view turns a little towards the goal as it gets close
        side = fz - Math.max(-2.6, Math.min(2.6, fz * 0.35)),
        turn = Math.max(-1.5, Math.min(1.5, fz * 0.3)) * near;
      eye.set(x, high, side);
      look.set(x + high / Math.tan(down), 0, side - turn);
      bank += (Math.max(-1, Math.min(1, b.vz / 9)) * 0.035 - bank) * (1 - Math.exp(-dt * 3));
    } else {
      // a held shot or a goal: lean towards the goal so the aim star stays in the picture
      const // on a phone the buttons lie over that corner: go further along, or they hide the goal
        near = phone ? 2 : k.phase === "goal" || k.charge[0] ? 7 : 9,
        // from far out the lean is longer, but he stays in the picture too
        cx = Math.max(
          -LX + 9,
          Math.min(
            LX - near,
            k.charge[0]
              ? Math.max(fx * 0.95 + 4, Math.min(10, fx + 9))
              : fx * 0.95 + (phone ? Math.max(0, fx - 4) * 0.4 : 0),
          ),
        );
      eye.set(cx, star ? 4.2 : 6.6, star ? fz + 9.5 : 17.5 + fz * 0.25 + Math.max(0, fz - 8) * 0.8); // back a step from the near boards
      look.set(cx + (star ? 0 : (fx - cx) * 0.3), star ? 2.1 : 2, star ? fz : -2.5 + fz * 0.45);
    }
    if (cut) {
      cam.position.copy(eye);
      lookNow.copy(look);
      cut = false;
    }
    const filmed = k.drill && !k.spot,
      f = 1 - Math.exp(-dt * (filmed && shot === "chase" ? 9 : 4.2));
    cam.position.lerp(eye, f);
    lookNow.lerp(look, f);
    cam.fov = (filmed ? FOV[shot][tall ? 0 : 1] : tall ? 66 : phone ? 46 : 43) * (1 - juice.punch * 0.08);
    cam.updateProjectionMatrix();
    cam.lookAt(lookNow);
    if (tall && !calm && !star && !k.drill) cam.rotateZ(bank);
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
      clock: k.spot ? "PENS" : `${Math.min(90, Math.floor(k.time))}'`,
      // behind the taker the near stand is in the picture
      tall: tall || k.drill,
    });
  }
  st.start();
  return {
    stop: st.stop,
    /** Called before every picture with the seconds since the last; returns the match to draw. */
    run(f: (dt: number) => Kick | undefined) {
      onFrame = f;
    },
    /** Puts another man in place `i`. */
    async swap(i: number, card: Card, shirt?: string) {
      const f = await dress(i, card, shirt);
      scene.remove(men[i].root);
      scene.add(f.root);
      men[i] = f;
      cut = true;
    },
    /** A stick pushed on the screen, as a direction on the pitch. */
    turn: (x: number, y: number) => (tall ? { x: -y, z: x } : { x, z: y }),
  };
}
export type Kick3D = Awaited<ReturnType<typeof makeKick>>;
