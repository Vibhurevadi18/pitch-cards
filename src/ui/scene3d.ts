/* The 3D stadium tunnel shared by the Home menu and the pack opening. Loaded only when one of them is on screen. */
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export const W = 9,
  H = 5.4;
type Bin = { dispose(): void };
export type Keep = <T extends Bin>(x: T) => T;

/** A colour bright enough to glow. Hues are evened out so red and blue glow as much as gold. */
export const neon = (c: THREE.Color, power = 1.5) =>
  c.clone().multiplyScalar(power / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b));

/** Dark concrete panels, drawn once; seams and stains catch the moving light. */
function concrete() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#8b909a";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = `rgba(${i % 2 ? "255,255,255" : "0,0,0"},${Math.random() * 0.07})`;
    const s = Math.random() * 5;
    g.fillRect(Math.random() * 512, Math.random() * 512, s, s);
  }
  g.fillStyle = "rgba(0,0,0,.6)";
  g.fillRect(0, 0, 512, 4);
  g.fillRect(0, 0, 4, 512);
  g.fillRect(0, 340, 512, 3);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** A soft round glow, so whatever stands in front of it lifts off the dark. */
export function halo() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!,
    a = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  a.addColorStop(0, "rgba(255,255,255,1)");
  a.addColorStop(0.4, "rgba(255,255,255,.42)");
  a.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = a;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** Renderer, camera, glow and clean-up. `frame` runs before every picture; return false from it to hold the last one. */
export function makeStage(
  el: HTMLElement,
  onSize: (tall: boolean) => void,
  frame: (dt: number) => boolean | undefined,
  glow = true,
) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia("(pointer: fine)").matches ? 2 : 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  el.append(renderer.domElement);
  const bin: Bin[] = [renderer],
    keep: Keep = (x) => {
      bin.push(x);
      return x;
    };
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(45, 1, 0.1, 220),
    dark = new THREE.Color("#05070c");
  scene.background = dark;
  scene.fog = new THREE.FogExp2(dark, 0.028);
  const target = keep(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })),
    comp = keep(new EffectComposer(renderer, target));
  comp.addPass(new RenderPass(scene, cam));
  if (glow) comp.addPass(keep(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.7, 1)));
  comp.addPass(keep(new OutputPass()));
  let dirty = true;
  const size = () => {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    renderer.setSize(w, h);
    comp.setPixelRatio(renderer.getPixelRatio());
    comp.setSize(w, h);
    onSize(w / h < 0.8);
    dirty = true;
  };
  const ro = new ResizeObserver(size),
    timer = new THREE.Timer();
  timer.connect(document);
  return {
    renderer,
    scene,
    cam,
    keep,
    start() {
      size();
      ro.observe(el);
      renderer.setAnimationLoop(() => {
        timer.update();
        const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05);
        if (frame(dt) === false && !dirty) return;
        dirty = false;
        comp.render(dt);
      });
    },
    stop() {
      renderer.setAnimationLoop(null);
      timer.dispose();
      ro.disconnect();
      bin.reverse().forEach((x) => x.dispose());
      renderer.forceContextLoss(); // Safari keeps the GPU memory of every opened pack otherwise
      renderer.domElement.remove();
    },
  };
}

/** Walls, wet reflective floor, ceiling strips, dust and the bright way out, from z = 10 down to `end`. */
export function corridor(scene: THREE.Scene, keep: Keep, end: number) {
  const len = 20 - end,
    mid = end / 2 + 10;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const base = keep(concrete());
  const surf = (u: number, v: number) => {
    const t = keep(base.clone());
    t.repeat.set(u, v);
    return keep(
      new THREE.MeshStandardMaterial({
        map: t,
        bumpMap: t,
        bumpScale: 2,
        color: "#59606d",
        roughness: 0.55,
        metalness: 0.25,
      }),
    );
  };
  const side = surf(len / 4, 1.3);
  add(new THREE.PlaneGeometry(len, H), side, -W / 2, H / 2, mid).rotation.y = Math.PI / 2;
  add(new THREE.PlaneGeometry(len, H), side, W / 2, H / 2, mid).rotation.y = -Math.PI / 2;
  add(new THREE.PlaneGeometry(W, len), surf(2, len / 4), 0, H, mid).rotation.x = Math.PI / 2;
  // wet floor: a true reflection with a dark, slightly see-through layer on top
  const mirror = keep(
    new Reflector(keep(new THREE.PlaneGeometry(W, len)), {
      textureWidth: 768,
      textureHeight: 768,
      color: 0x8a8f98,
      clipBias: 0.003,
    }),
  );
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, 0, mid);
  scene.add(mirror);
  const wet = surf(2, len / 4);
  wet.transparent = true;
  wet.opacity = 0.5;
  wet.color.set("#2a2f3a");
  add(new THREE.PlaneGeometry(W, len), wet, 0, 0.01, mid).rotation.x = -Math.PI / 2;
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 308;
  const g = c.getContext("2d")!,
    sky = g.createLinearGradient(0, 0, 0, 308);
  sky.addColorStop(0, "#9db4d6");
  sky.addColorStop(0.55, "#ffffff");
  sky.addColorStop(0.8, "#d9ffd0");
  sky.addColorStop(1, "#58b85a");
  g.fillStyle = sky;
  g.fillRect(0, 0, 8, 308);
  const out = keep(new THREE.CanvasTexture(c));
  out.colorSpace = THREE.SRGBColorSpace;
  add(
    new THREE.PlaneGeometry(W, H),
    keep(new THREE.MeshBasicMaterial({ map: out, fog: false, color: new THREE.Color(1.15, 1.15, 1.15) })),
    0,
    H / 2,
    end,
  );
  const white = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.85, 2.1) })),
    strip = keep(new THREE.BoxGeometry(0.09, 0.05, 5));
  for (const x of [-2.6, 2.6])
    for (let z = 3; z > end; z -= 8) {
      const m = new THREE.Mesh(strip, white);
      m.position.set(x, H - 0.04, z);
      scene.add(m);
    }
  const N = 260,
    pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * W;
    pos[i * 3 + 1] = Math.random() * H;
    pos[i * 3 + 2] = 6 + Math.random() * end;
  }
  const dust = new THREE.Points(
    keep(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3))),
    keep(new THREE.PointsMaterial({ size: 0.022, color: "#fff", transparent: true, opacity: 0.45, depthWrite: false })),
  );
  scene.add(dust);
  const key = new THREE.PointLight("#fff", 60, 22, 1.6),
    fill = new THREE.PointLight("#9fb6ff", 22, 18, 1.8);
  scene.add(key, fill, new THREE.AmbientLight("#8ea2c8", 0.25));
  /** A glowing door frame across the tunnel. */
  const post = keep(new THREE.BoxGeometry(0.1, H, 0.1)),
    beam = keep(new THREE.BoxGeometry(W - 0.5, 0.1, 0.1));
  const frame = (z: number, mat: THREE.Material) => {
    for (const x of [-1, 1]) {
      const m = new THREE.Mesh(post, mat);
      m.position.set(x * (W / 2 - 0.25), H / 2, z);
      scene.add(m);
    }
    const m = new THREE.Mesh(beam, mat);
    m.position.set(0, H - 0.2, z);
    scene.add(m);
  };
  return { dust, key, fill, frame };
}
