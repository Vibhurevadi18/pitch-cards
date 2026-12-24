/* Home as a real 3D stadium tunnel. Each mode is a stop; the camera walks between them. */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { corridor, halo, makeStage, neon } from "../ui/scene3d";
import { useGame } from "../store";
import { sfx } from "../ui/kit";
import type { TabId } from "../App";

type Stop = {
  tab: TabId;
  name: string;
  line: string;
  cta: string;
  light: string;
  art: string[];
  from?: "legend" | "now";
  dark?: boolean;
};
const MODES: Stop[] = [
  {
    tab: "auction",
    name: "Auction",
    line: "One budget. One rival. Outbid them for the greats, then play the match.",
    cta: "Start bidding",
    light: "#ffb163",
    art: [],
    from: "legend",
  },
  {
    tab: "xi",
    name: "My XI",
    line: "Take the cards you own into a match against a friend.",
    cta: "Pick your team",
    light: "#4f86ff",
    art: [],
    from: "now",
  },
  {
    tab: "combined",
    name: "Combined XI",
    line: "Two clubs, eleven positions. Settle it with a friend.",
    cta: "Settle it",
    light: "#ff4458",
    art: [],
  },
  {
    tab: "battle",
    name: "Pack Battle",
    line: "Open packs head to head. Best pulled XI wins. Unlimited coins, nothing kept.",
    cta: "Open packs",
    light: "#b06bff",
    art: [],
    from: "now",
  },
  {
    tab: "quiz",
    name: "Who's this?",
    line: "Name the player from the clubs he played for.",
    cta: "Take a guess",
    light: "#35d6ff",
    art: ["c-jude-bellingham"],
    dark: true,
  },
  {
    tab: "packs",
    name: "Packs",
    line: "Walkouts, Icons and GOATs.",
    cta: "Open a pack",
    light: "#b9ff4a",
    art: [],
    from: "now",
  },
  {
    tab: "goals",
    name: "Objectives",
    line: "Finish challenges, level up, collect rewards.",
    cta: "See objectives",
    light: "#ff8a3c",
    art: [],
    from: "now",
  },
  {
    tab: "club",
    name: "Collection",
    line: "Every card and manager you own.",
    cta: "View your club",
    light: "#ffd36b",
    art: [],
    from: "legend",
  },
];
/** Hand-picked large cutouts in public/stars (the card cutouts are too small for a full screen): sharp, clean edges, in kit; legends in their prime. Checked by eye, so add to these lists the same way. */
const PHOTOS = {
  legend: [
    "cristiano-ronaldo",
    "johan-cruyff",
    "karim-benzema",
    "samuel-eto-o",
    "frank-lampard",
    "steven-gerrard",
    "dani-alves",
  ],
  now: [
    "vinicius-junior",
    "lamine-yamal",
    "erling-haaland",
    "kylian-mbappe",
    "raphinha",
    "jamal-musiala",
    "florian-wirtz",
    "rodri",
    "bukayo-saka",
    "mohamed-salah",
    "neymar",
    "pedri",
    "jude-bellingham",
    "declan-rice",
  ],
};
const PAIRS = [
  ["declan-rice", "jude-bellingham"],
  ["florian-wirtz", "jamal-musiala"],
  ["bukayo-saka", "lamine-yamal"],
  ["erling-haaland", "kylian-mbappe"],
];
const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
/** New faces for every visit; nobody appears at two stops. */
function deal(): Stop[] {
  const pair = shuffle(shuffle(PAIRS)[0]),
    pool = { legend: shuffle(PHOTOS.legend), now: shuffle(PHOTOS.now.filter((n) => !pair.includes(n))) };
  return MODES.map((s) => ({ ...s, art: s.from ? [pool[s.from].pop()!] : s.art.length ? s.art : pair }));
}
const GAP = 16,
  END = -(MODES.length * GAP + 44);

function build(el: HTMLElement, STOPS: Stop[], at: { current: number }, still: boolean) {
  let back = 7,
    side = 2.1,
    eye = 2.5,
    p = still ? at.current : at.current - 0.55,
    t = 0,
    sway = 0,
    nod = 0,
    loading = 0;
  const ptr = { x: 0, y: 0 },
    move = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        ptr.x = e.clientX / innerWidth - 0.5;
        ptr.y = e.clientY / innerHeight - 0.5;
      }
    };
  const st = makeStage(
    el,
    (tall) => {
      back = tall ? 9.6 : 7;
      side = tall ? 0 : 2.1;
      eye = tall ? 1.45 : 2.5;
    },
    (dt) => {
      t += dt;
      const ease = 1 - Math.exp(-dt * 3.4);
      p += still ? at.current - p : (at.current - p) * ease;
      if (!still) {
        sway += (ptr.x - sway) * ease;
        nod += (ptr.y - nod) * ease;
        hall.dust.position.y = Math.sin(t * 0.3) * 0.15;
      }
      cam.position.set(sway * 1.1, eye - nod * 0.35 + (still ? 0 : Math.sin(t * 0.8) * 0.02), back - p * GAP);
      cam.rotation.set(0, sway * -0.05, 0);
      tint.lerp(glows[at.current], still ? 1 : ease);
      hall.key.color.copy(tint);
      hall.key.position.set(side, 3.6, -p * GAP - 1.6);
      hall.fill.position.set(-2.5, 3.4, -p * GAP + 4);
      // the face on screen gets the whole connection; the rest follow one at a time, nearest first
      people[at.current].load();
      for (let d = 1; !loading && d < STOPS.length; d++) {
        people[at.current + d]?.load();
        if (!loading) people[at.current - d]?.load();
      }
      people.forEach(({ g, mats, back: b, lit }, i) => {
        const d = cam.position.z + i * GAP;
        g.position.x = side - sway * 0.5;
        g.visible = d > 1 && d < back + 11;
        const o = Math.min(
          THREE.MathUtils.smoothstep(d, back - 5, back - 2),
          1 - THREE.MathUtils.smoothstep(d, back + 4, back + 11),
        );
        for (const m of mats) m.opacity = o;
        b.opacity = o * lit;
      });
    },
  );
  const { scene, cam, keep } = st,
    hall = corridor(scene, keep, END),
    haloMap = keep(halo()),
    loader = new THREE.TextureLoader(),
    glows = STOPS.map((s) => new THREE.Color(s.light)),
    tint = glows[0].clone();
  const people = STOPS.map((s, i) => {
    const z = -i * GAP;
    hall.frame(z - 2.5, keep(new THREE.MeshBasicMaterial({ color: neon(glows[i]) })));
    const g = new THREE.Group();
    g.position.z = z;
    scene.add(g);
    const back = keep(
        new THREE.MeshBasicMaterial({
          map: haloMap,
          color: s.light,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
      ),
      glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(8, 7)), back);
    glow.position.set(0, 2.4, -0.4);
    glow.renderOrder = 4;
    g.add(glow);
    const todo: (() => void)[] = [];
    const mats = s.art.map((a, k) => {
      const m = keep(
        new THREE.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
          color: s.dark ? "#020305" : "#ffffff",
        }),
      );
      const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), m);
      mesh.visible = false;
      mesh.renderOrder = 5 + k;
      g.add(mesh);
      todo.push(() => {
        loading++;
        keep(
          loader.load(
            `/${s.dark ? "cutouts" : "stars"}/${a}.webp`,
            (tex) => {
              loading--;
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = 8;
              m.map = tex;
              m.needsUpdate = true;
              const r = tex.image.width / tex.image.height,
                two = s.art.length > 1,
                h = two ? 4.2 : s.dark ? 5 : Math.min(5, 4.7 / r);
              mesh.scale.set(h * r, h, 1);
              mesh.position.set(two ? (k ? 1 : -1) : 0, h / 2 - (s.dark ? 0.1 : 0.7), k * 0.2);
              mesh.visible = true;
            },
            undefined,
            () => loading--,
          ),
        );
      });
      return m;
    });
    return { g, mats, back, load: () => todo.splice(0).forEach((f) => f()), lit: s.dark ? 0.85 : 0.18 };
  });
  addEventListener("pointermove", move);
  st.start();
  return () => {
    removeEventListener("pointermove", move);
    st.stop();
  };
}

export default function Home({ go }: { go: (t: TabId) => void }) {
  const [STOPS] = useState(deal),
    [i, setI] = useState(0),
    [flat, setFlat] = useState(false),
    stage = useRef<HTMLDivElement>(null),
    at = useRef(0),
    rail = useRef<HTMLElement>(null);
  const free = useGame((s) => s.freePacks.length),
    cards = useGame((s) => s.club.length);
  const s = STOPS[i];
  const step = (n: number) => {
    const k = Math.max(0, Math.min(STOPS.length - 1, n));
    if (k !== at.current) {
      at.current = k;
      setI(k);
      sfx("beat");
    }
  };
  useEffect(() => {
    try {
      return build(stage.current!, STOPS, at, matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      setFlat(true);
    }
  }, []);
  useEffect(() => {
    const el = stage.current!.parentElement!;
    let last = 0,
      x0 = 0;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, select")) return;
      if (e.key === "ArrowRight") step(at.current + 1);
      if (e.key === "ArrowLeft") step(at.current - 1);
    };
    const wheel = (e: WheelEvent) => {
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(d) < 12 || e.timeStamp - last < 650) return;
      last = e.timeStamp;
      step(at.current + Math.sign(d));
    };
    const down = (e: TouchEvent) => {
        x0 = e.touches[0].clientX;
      },
      up = (e: TouchEvent) => {
        const d = e.changedTouches[0].clientX - x0;
        if (Math.abs(d) > 45) step(at.current - Math.sign(d));
      };
    addEventListener("keydown", key);
    el.addEventListener("wheel", wheel, { passive: true });
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchend", up);
    return () => {
      removeEventListener("keydown", key);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchend", up);
    };
  }, []);
  useEffect(() => {
    const b = rail.current!.children[i] as HTMLElement;
    rail.current!.scrollTo?.({ left: b.offsetLeft - 20, behavior: "smooth" });
  }, [i]);
  const live =
    s.tab === "packs" && free
      ? `${free} free pack${free > 1 ? "s" : ""} waiting for you.`
      : s.tab === "club" && cards
        ? `${cards} cards and counting.`
        : s.line;
  return (
    <section className="tn-home" style={{ "--glow": s.light } as React.CSSProperties} aria-label="Choose a mode">
      <div className="tn-stage" ref={stage} aria-hidden="true">
        {flat && (
          <img
            src={`/${s.dark ? "cutouts" : "stars"}/${s.art[0]}.webp`}
            alt=""
            style={s.dark ? { filter: "brightness(0)" } : undefined}
          />
        )}
      </div>
      <div className="tn-copy" key={i} aria-live="polite">
        <h1>{s.name}</h1>
        <p>{live}</p>
        <div className="tn-ctas">
          <button className="tn-go" onClick={() => go(s.tab)}>
            {s.cta}
          </button>
          {s.tab === "auction" && (
            <button
              className="tn-go lk-home"
              onClick={() => {
                go("auction");
                history.replaceState(history.state, "", "#lucky");
              }}
            >
              🎰 Lucky draw
            </button>
          )}
        </div>
      </div>
      <nav className="tn-rail" ref={rail} aria-label="Modes">
        {STOPS.map((x, k) => (
          <button key={x.name} aria-current={k === i} onClick={() => step(k)}>
            {x.name}
          </button>
        ))}
      </nav>
    </section>
  );
}
