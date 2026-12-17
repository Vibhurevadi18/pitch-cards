/* The 3D part of a pack opening, in one shot: the foil pack hangs in the stadium tunnel, the top rips off, the printed
   film peels away, the camera dives into the clear wrapper, flashes white and races down the tunnel to the walkout. */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { PackDef } from "../engine/packs";
import { corridor, halo, makeStage, neon } from "./scene3d";

export type Phase = "pack" | "rip" | "tunnel" | "walk" | "hold";
const PW = 2.35,
  PH = 3.5,
  TEAR = PH * 0.39,
  END = -190,
  START = -12,
  RUN = 112;
const clamp = (x: number) => Math.min(1, Math.max(0, x)),
  ease = (x: number) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
const crumple = (x: number, y: number) =>
  Math.sin(x * 7.1 + y * 3.3) * Math.sin(y * 5.7 - x * 2.1) * 0.6 +
  Math.sin(x * 17 - y * 11) * 0.25 +
  Math.sin(y * 23 + x * 9) * 0.15;
const zig = (x: number) => Math.abs(((x * 3.2 + 50) % 1) - 0.5) * 0.16 + Math.sin(x * 9) * 0.03;

/** One skin of the pack between two heights. `z` shapes it; uv follows the printed artwork. */
function sheet(
  lo: (x: number) => number,
  hi: (x: number) => number,
  rows: number,
  z: (u: number, v: number, x: number, y: number) => number,
  flip = false,
) {
  const cols = 56,
    pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1,
        x0 = (u * PW) / 2,
        y = lo(x0) + (hi(x0) - lo(x0)) * (r / rows),
        v = y / (PH / 2),
        x = x0 * (1 - 0.05 * (1 - v * v)) + crumple(1, y) * 0.02 * u;
      pos.push(x, y, z(u, v, x0, y));
      uv.push(flip ? 1 - (u + 1) / 2 : (u + 1) / 2, (v + 1) / 2);
      if (r < rows && c < cols) {
        const a = r * (cols + 1) + c,
          b = a + cols + 1;
        flip ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Puffed in the middle, flat and crimped at the top and bottom seams. */
const puff = (s: 1 | -1) => (u: number, v: number, x: number, y: number) => {
  const seam = Math.abs(v) > 0.9,
    body = Math.max(0, (1 - u * u) * (1 - (v / 0.9) ** 2)) ** 0.42 * 0.36;
  return s * (seam ? 0.012 + Math.sin(y * 190) * 0.008 : body + 0.014 + crumple(x, y) * 0.035 * (1.15 - body * 2));
};

function print(pack: PackDef, star: string, back: boolean, done: () => void) {
  const c = document.createElement("canvas"),
    w = (c.width = 768),
    h = (c.height = 1144),
    g = c.getContext("2d")!,
    hue = pack.hue;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const face = getComputedStyle(document.documentElement).getPropertyValue("--fd").trim() || "sans-serif";
  const draw = (img?: HTMLImageElement) => {
    const bg = g.createLinearGradient(0, 0, w * 0.4, h);
    bg.addColorStop(0, hue);
    bg.addColorStop(0.55, `color-mix(in oklab, ${hue} 55%, #05070c)`);
    bg.addColorStop(1, "#07090f");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h * 0.56);
    for (let i = 0; i < 26; i++) {
      g.rotate(Math.PI / 13);
      g.fillStyle = `rgba(255,255,255,${i % 2 ? 0.1 : 0.035})`;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-70, -1100);
      g.lineTo(60, -1100);
      g.fill();
    }
    g.restore();
    g.textAlign = "center";
    g.fillStyle = "#fff";
    const name = pack.name.replace(/ (Players )?Pack$/, "");
    if (back) {
      g.font = `800 64px ${face}`;
      g.fillText("TRANSFER", w / 2, h / 2 - 10);
      g.fillText("WINDOW", w / 2, h / 2 + 56);
    } else {
      let px = 300;
      do {
        px -= 6;
        g.font = `900 ${px}px ${face}`;
      } while (g.measureText(name).width > w * 0.84);
      g.fillStyle = pack.id === "promo" ? "#fff" : "#07090f";
      g.fillText(name, w / 2, 190 + px * 0.6);
      if (img) {
        const ih = Math.min(h * 0.64, (w * 0.98 * img.height) / img.width),
          iw = (ih * img.width) / img.height;
        g.drawImage(img, (w - iw) / 2, h * 0.9 - ih, iw, ih);
      }
      const f = g.createLinearGradient(0, h * 0.66, 0, h * 0.86);
      f.addColorStop(0, "rgba(7,9,15,0)");
      f.addColorStop(1, "#07090f");
      g.fillStyle = f;
      g.fillRect(0, h * 0.66, w, h * 0.34);
      g.fillStyle = "#fff";
      g.font = `800 52px ${face}`;
      g.fillText(`${pack.count} players`, w / 2, h * 0.865);
    }
    g.fillStyle = "rgba(255,255,255,.22)";
    g.fillRect(0, 0, w, h * 0.05);
    g.fillRect(0, h * 0.95, w, h * 0.05);
    tex.needsUpdate = true;
  };
  draw();
  const img = new Image();
  img.onload = () => {
    draw(img);
    done();
  };
  img.onerror = done;
  img.src = `/stars/${star}.webp`;
  return tex;
}

function build(
  el: HTMLElement,
  veil: HTMLElement,
  pack: PackDef,
  star: string,
  live: { phase: Phase; glow: string; flare: boolean },
) {
  let back = 7,
    t = 0,
    at = 0,
    was: Phase = "pack",
    sway = 0,
    nod = 0,
    stop = START;
  const ptr = { x: 0, y: 0 };
  const move = (e: PointerEvent) => {
    ptr.x = e.clientX / innerWidth - 0.5;
    ptr.y = e.clientY / innerHeight - 0.5;
  };
  const st = makeStage(
    el,
    (tall) => {
      back = tall ? 8.4 : 7;
    },
    (dt) => {
      const { phase } = live;
      if (phase !== was) {
        was = phase;
        at = 0;
      }
      at += dt;
      t += dt;
      const k = 1 - Math.exp(-dt * 4);
      sway += (ptr.x - sway) * k;
      nod += (ptr.y - nod) * k;
      const inPack = phase === "pack" || phase === "rip";
      bag.visible = inPack;
      glow.visible = inPack;
      let white = 0,
        fov = 45;
      if (inPack) {
        const rip = phase === "rip" ? at : 0,
          come = 1 - (1 - clamp(t / 1.5)) ** 4,
          calm = 1 - ease(rip / 0.35);
        bag.position.set(
          0,
          2.5 - (1 - come) * 4 + Math.sin(t * 1.4) * 0.05 * calm + (rip && rip < 0.5 ? Math.sin(rip * 70) * 0.025 : 0),
          0,
        );
        bag.rotation.set(
          (nod * 0.35 + Math.sin(t * 0.9) * 0.04) * calm,
          ((1 - come) * Math.PI * 4 + sway * 0.9 + Math.sin(t * 0.7) * 0.16) * calm,
          Math.sin(t * 0.6) * 0.03 * calm,
        );
        // the top rips from left to right and spins away
        const a = ease((rip - 0.2) / 0.35),
          b = clamp((rip - 0.4) / 0.9);
        cap.rotation.set(b * 2.5, b * 1.5, -a * 0.35 - b * 2.2);
        cap.position.set(a * 0.25 + b * 2.4, a * 0.22 + b * 2.6 - b * b, a * 0.2 + b * 2.4);
        // the printed film rolls up from the bottom and flies off; the clear wrapper stays
        const peel = ease((rip - 0.45) / 0.85);
        if (peel > 0) curl(peel);
        film.position.set(peel * peel * 0.5, peel ** 3 * 3.4, peel * 0.5);
        film.rotation.z = peel * peel * -0.5;
        film.visible = peel < 1;
        rear.visible = rip < 0.6;
        shell.visible = core.visible = rip > 0.3;
        const open = ease((rip - 0.5) / 1.1),
          dive = ease((rip - 1.0) / 1.15);
        core.scale.setScalar(0.35 + open * 0.65 + dive * 1.6);
        coreMat.color.setScalar(0.3 + open * 1.1 + dive * 3);
        backing.opacity = 0.82 * (1 - dive);
        cam.position.set(sway * 0.5 * calm, 2.5, back - dive * (back + 0.35));
        cam.rotation.set(0, 0, dive * 0.12);
        white = ease((rip - 1.8) / 0.35);
        tint.lerp(want.set("#9db4e6"), k);
        hall.key.position.set(0, 4.6, -7);
        hall.key.intensity = 16;
        hall.fill.position.set(-3.4, 4.6, 5);
        hall.fill.intensity = 10;
        ring.copy(neon(hue, 0.95));
      } else {
        const running = phase === "tunnel",
          cz = running ? (stop = START - RUN * ease(at / 2.9)) : stop - 2 * (1 - Math.exp(-at * 1.6));
        hall.key.intensity = 60;
        hall.fill.intensity = 22;
        white = running ? 1 - ease(at / 0.45) : 0;
        fov = 45 + (running ? Math.sin(Math.PI * clamp(at / 2.9)) * 24 : 0);
        cam.position.set(sway * 0.5, 2.5 + (running ? 0 : Math.sin(t * 0.8) * 0.02), cz);
        cam.rotation.set(0, sway * -0.04, running ? Math.sin(at * 2.1) * 0.025 : 0);
        // the tell: the whole tunnel turns the card's colour only when someone is walking out
        const hot = live.flare || phase === "walk";
        want.set(hot ? live.glow : "#c9d6ee");
        tint.lerp(want, k);
        ring.lerp(neon(want, hot ? 1.6 : 0.5), k);
        hall.key.position.set(0, 3.8, cz - 8);
        hall.fill.position.set(-2.5, 3.4, cz - 3);
      }
      hall.key.color.copy(tint);
      if (cam.fov !== fov) {
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
      veil.style.opacity = String(white);
      return !(phase === "hold" && at > 1.2); // cards are on screen: hold the last picture and free the GPU
    },
  );
  const { scene, cam, keep, renderer } = st,
    hall = corridor(scene, keep, END),
    hue = new THREE.Color(pack.hue),
    tint = new THREE.Color("#9db4e6"),
    want = new THREE.Color();
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: neon(hue) })),
    ring = ringMat.color;
  for (let z = -2.5; z > END; z -= 12) hall.frame(z, ringMat);
  const glow = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(8, 8)),
    keep(
      new THREE.MeshBasicMaterial({
        map: keep(halo()),
        color: pack.hue,
        opacity: 0.16,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    ),
  );
  glow.position.set(0, 2.5, -2);
  scene.add(glow);

  const pm = keep(new THREE.PMREMGenerator(renderer)),
    room = keep(new RoomEnvironment()),
    env = keep(pm.fromScene(room, 0.03)).texture;
  const foil = (back: boolean) =>
    keep(
      new THREE.MeshPhysicalMaterial({
        map: keep(print(pack, star, back, () => {})),
        envMap: env,
        envMapIntensity: 0.34,
        envMapRotation: new THREE.Euler(0.5, 1.2, 0),
        metalness: 0.3,
        roughness: 0.38,
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
        iridescence: 0.35,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
  const front = foil(false),
    behind = foil(true),
    bag = new THREE.Group(),
    film = new THREE.Group(),
    cap = new THREE.Group(),
    low = () => -PH / 2,
    tear = (x: number) => TEAR + zig(x),
    top = () => PH / 2;
  scene.add(bag);
  bag.add(film, cap);
  const geo = keep(sheet(low, tear, 80, puff(1))),
    rest = (geo.attributes.position.array as Float32Array).slice();
  film.add(new THREE.Mesh(geo, front));
  const rear = new THREE.Mesh(keep(sheet(low, tear, 60, puff(-1), true)), behind);
  bag.add(rear);
  cap.add(
    new THREE.Mesh(keep(sheet(tear, top, 14, puff(1))), front),
    new THREE.Mesh(keep(sheet(tear, top, 14, puff(-1), true)), behind),
  );
  /** Rolls the film around a moving cylinder, bottom edge first. */
  const curl = (p: number) => {
    const a = geo.attributes.position as THREE.BufferAttribute,
      R = 0.34,
      line = -PH / 2 - 0.5 + p * (PH + 0.9);
    for (let i = 0; i < a.count; i++) {
      const x = rest[i * 3],
        y = rest[i * 3 + 1],
        z = rest[i * 3 + 2],
        d = line - y + x * 0.35;
      if (d <= 0) {
        a.setXYZ(i, x, y, z);
        continue;
      }
      const th = d / R,
        l = y + d;
      if (th < Math.PI) a.setXYZ(i, x, l - R * Math.sin(th), z + R * (1 - Math.cos(th)));
      else a.setXYZ(i, x, l + d - Math.PI * R, z * -0.5 + 2 * R + crumple(x, y) * 0.08);
    }
    a.needsUpdate = true;
    geo.computeVertexNormals();
  };
  // clear wrapper: black plus additive blending leaves only its reflections, which is what clear plastic looks like
  const shell = new THREE.Group(),
    clear = keep(
      new THREE.MeshPhysicalMaterial({
        color: 0,
        envMap: env,
        envMapIntensity: 0.24,
        roughness: 0.16,
        ior: 1.9,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
  const funnel = (u: number, v: number, x: number, y: number) => {
    const m = Math.max(Math.abs(u), Math.abs(v)),
      rim = Math.exp(-(((m - 0.93) / 0.06) ** 2)) * 0.12;
    return 0.2 - 1.5 * (1 - m) ** 1.15 + rim + crumple(x * 1.3, y * 1.3) * 0.07;
  };
  shell.add(
    new THREE.Mesh(keep(sheet(low, tear, 90, funnel)), clear),
    new THREE.Mesh(keep(sheet(low, tear, 60, puff(-1), true)), clear),
  );
  bag.add(shell);
  const coreMat = keep(new THREE.MeshBasicMaterial({ color: "#fff", fog: false })),
    core = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.62, 0.84)), coreMat);
  core.position.set(0, -0.1, -1.25);
  bag.add(core);
  // a dark sheet behind the wrapper, so the tunnel lights do not show through and drown its creases
  const backing = keep(
      new THREE.MeshBasicMaterial({ color: "#05070c", transparent: true, opacity: 0, depthWrite: false, fog: false }),
    ),
    sheetBack = new THREE.Mesh(keep(new THREE.PlaneGeometry(PW * 0.96, PH * 0.88)), backing);
  sheetBack.position.set(0, -0.2, -1.45);
  sheetBack.renderOrder = -1;
  shell.add(sheetBack);
  addEventListener("pointermove", move);
  st.start();
  return () => {
    removeEventListener("pointermove", move);
    st.stop();
  };
}

export default function FoilPack({
  pack,
  star,
  phase,
  glow,
  flare,
  onFail,
}: {
  pack: PackDef;
  star: string;
  phase: Phase;
  glow: string;
  flare: boolean;
  onFail: () => void;
}) {
  const el = useRef<HTMLDivElement>(null),
    veil = useRef<HTMLElement>(null),
    live = useRef({ phase, glow, flare });
  useEffect(() => {
    Object.assign(live.current, { phase, glow, flare });
  }, [phase, glow, flare]);
  useEffect(() => {
    try {
      return build(el.current!, veil.current!, pack, star, live.current);
    } catch {
      onFail();
    }
  }, [pack, star]);
  return (
    <>
      <div className={`foil3d ${phase}`} ref={el} aria-hidden="true" />
      <i className="foilveil" ref={veil} aria-hidden="true" />
    </>
  );
}
