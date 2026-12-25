/* Pack opening, modelled on EA FC's walkout:
   1. the pack sits in front of the tunnel → tap it
   2. TUNNEL: gold lights race along the floor to the far end. The tell: if light bars pop
      up at the end of the tunnel, it's a walkout (their colour hints at the card type)
   3. a dark silhouette walks out of the tunnel, lit from behind
   4. info plates one by one: position → nation (waving flag) → league → club
   5. the rating counts up like a slot machine
   6. flash: the card bursts in with fireworks. Two walkouts in one pack = double walkout
   7. the rest of the pack is dealt face-down and flips one by one */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { isWalkout, type PackDef } from "../engine/packs";
import type { Card } from "../engine/catalog";
import { resale } from "../engine/ratings";
import { artUrl, CardBack, CardView, celebUrl, Crest, cutUrl, Face, Flag } from "./CardView";
import { usePhoto } from "./photos";
import { NO_PHOTO_SET, slug } from "../engine/art";
import { cutout, useCutout } from "./cutout";
import { Pyro } from "./Pyro";
import { openDetail, sfx, toast } from "./kit";

/** The player on each pack's front (public/stars). */
export const STAR: Record<string, string> = {
  silver: "florian-wirtz",
  gold: "bukayo-saka",
  rare: "vinicius-junior",
  promo: "kylian-mbappe",
  icon: "cristiano-ronaldo",
};
/** The 3D scene, fetched only when packs are near. Tests, reduced motion and browsers without WebGL 2 keep the simple pack. */
export const loadFoil = () => import("./FoilPack");
const can3d = () =>
  import.meta.env.MODE !== "test" &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !!window.WebGL2RenderingContext;

export interface Opened {
  cards: Card[];
  dupes: Set<string>;
  pity: boolean;
  pack: PackDef;
  msgs: string[];
}
type Step = "pack" | "rip" | "tunnel" | "walk" | "pos" | "nation" | "league" | "club" | "rating" | "reveal" | "spread";

export function glowOf(c: Card) {
  if (c.tier === "goat") return "#ffc83d";
  if (c.tier === "prime") return "#6fd0ff";
  if (c.tier === "icon") return "#ffdf7a";
  if (c.tier === "toty") return "#4f7bff";
  if (c.tier === "future") return "#ff5fd2";
  if (c.tier === "totw") return "#f3d27a";
  if (c.overall >= 86) return "#ffcf4a";
  if (c.tier === "rare_gold") return "#ffd76a";
  if (c.tier === "gold") return "#e9d38a";
  return "#b9c6d6";
}

export function Confetti({ color, n = 60 }: { color: string; n?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: (Math.random() - 0.5) * 1100,
        y: -200 - Math.random() * 500,
        r: Math.random() * 720 - 360,
        d: 1.4 + Math.random() * 1.2,
        c: i % 3 === 0 ? "#fff" : i % 3 === 1 ? color : "#b6f24a",
        w: 6 + Math.random() * 8,
      })),
    [color, n],
  );
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.i
          key={i}
          style={{ background: b.c, width: b.w, height: b.w * 0.45 }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: b.x, y: [0, b.y, b.y + 900], rotate: b.r, opacity: [1, 1, 0] }}
          transition={{ duration: b.d * 1.6, ease: "easeOut", times: [0, 0.35, 1] }}
        />
      ))}
    </div>
  );
}

/** The walkout figure: the player's real photo, first a black backlit silhouette, then lit up
   step by step (FC keeps you guessing until the club/rating), with 3D sway, rim light and fog. */
function WalkoutFigure({ card, light }: { card: Card; light: number }) {
  const found = usePhoto(card.name, card.club),
    photo = NO_PHOTO_SET.has(slug(card.name)) ? null : found;
  const big = photo?.replace(/\/(\d+)px-/, "/960px-");
  const made = celebUrl(card) ?? cutUrl(card);
  const live = useCutout(made ? undefined : big);
  const cut = made ?? live;
  return (
    <div className="wfig" style={{ ["--lit" as string]: light }}>
      <div className="wfig-3d">
        {cut ? (
          <img className="cut" src={cut} alt="" />
        ) : big ? (
          <img
            src={big}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (photo && e.currentTarget.src !== photo) e.currentTarget.src = photo;
            }}
          />
        ) : (
          <Face card={card} className="wfig-face" />
        )}
        <i
          className="rim"
          style={
            cut
              ? {
                  WebkitMaskImage: `url(${cut})`,
                  maskImage: `url(${cut})`,
                  WebkitMaskSize: "contain",
                  maskSize: "contain",
                  WebkitMaskPosition: "50% 100%",
                  maskPosition: "50% 100%",
                  WebkitMaskRepeat: "no-repeat",
                  maskRepeat: "no-repeat",
                }
              : undefined
          }
        />
      </div>
      <i className="wfig-floor" />
      <i className="fog f1" />
      <i className="fog f2" />
    </div>
  );
}

/** Starts the photo lookup + cutout while the tunnel plays, so the walkout is ready on time. */
function Prefetch({ card }: { card: Card }) {
  const found = usePhoto(card.name, card.club),
    photo = NO_PHOTO_SET.has(slug(card.name)) ? null : found;
  const made = celebUrl(card) ?? cutUrl(card);
  useEffect(() => {
    if (made) {
      new Image().src = made;
      return;
    }
    if (photo && import.meta.env.MODE !== "test") cutout(photo.replace(/\/(\d+)px-/, "/960px-"));
  }, [photo, made]);
  return null;
}

/** The night stadium behind the walkout: pitch in perspective, stands with camera flashes, two floodlight
    beams that sweep in white and flare to the card's colour when it's a walkout (the tell), haze and rising sparks. */
function Stadium({ run, walk, flare }: { run: boolean; walk: boolean; flare: boolean }) {
  const dots = useMemo(
    () => Array.from({ length: 40 }, () => ({ x: Math.random() * 100, y: Math.random() * 100, d: Math.random() * 3 })),
    [],
  );
  const sparks = useMemo(
    () =>
      Array.from({ length: 22 }, () => ({
        x: 10 + Math.random() * 80,
        d: Math.random() * 4,
        t: 3 + Math.random() * 3,
        s: 2 + Math.random() * 3,
      })),
    [],
  );
  return (
    <div
      className={`stadium ${run ? "run" : "lit"} ${walk ? "haswalk" : ""} ${flare ? "flare" : ""}`}
      aria-hidden="true"
    >
      <div className="st-stands">
        {dots.map((d, i) => (
          <i key={i} style={{ left: `${d.x}%`, top: `${d.y}%`, animationDelay: `${d.d}s` }} />
        ))}
      </div>
      <div className="st-pitch">
        <i />
      </div>
      <div className="st-beam l" />
      <div className="st-beam r" />
      <div className="st-haze" />
      <div className="st-sparks">
        {sparks.map((p, i) => (
          <i
            key={i}
            style={{
              left: `${p.x}%`,
              width: p.s,
              height: p.s,
              animationDelay: `${p.d}s`,
              animationDuration: `${p.t}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** Rating that spins like a slot machine and lands on the real number. */
function RatingRoll({ value }: { value: number }) {
  const [n, setN] = useState(60);
  useEffect(() => {
    let i = 0;
    const steps = 16;
    const t = setInterval(() => {
      i++;
      setN(i >= steps ? value : Math.floor(60 + Math.random() * 39));
      if (i >= steps) clearInterval(t);
    }, 70);
    return () => clearInterval(t);
  }, [value]);
  return <span className={`rating num ${n === value ? "landed" : ""}`}>{n}</span>;
}

/** The six face stats count up from zero, one after another. */
function StatTicker({ card }: { card: Card }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + 1500;
    const run = (now: number) => {
      setT(Math.max(0, Math.min(1, (now - start) / 1100)));
      if (now < start + 1100) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [card.id]);
  return (
    <div className="ticker6">
      {Object.entries(card.face).map(([k, v], i) => {
        const p = Math.max(0, Math.min(1, t * 1.6 - i * 0.12));
        return (
          <span key={k} className={p >= 1 ? "done" : ""}>
            <em>{k}</em>
            <b>{Math.round(v * p)}</b>
          </span>
        );
      })}
    </div>
  );
}

const TIMES: Partial<Record<Step, [Step, number]>> = {
  walk: ["pos", 1100],
  pos: ["nation", 950],
  nation: ["league", 1100],
  league: ["club", 800],
  club: ["rating", 1100],
  rating: ["reveal", 1600],
};

export function PackOpening({ data, onDone }: { data: Opened; onDone: () => void }) {
  const walks = data.cards.filter(isWalkout);
  const rest = data.cards.filter((c) => !isWalkout(c));
  // every picture starts loading with the pack, not when its card turns over
  const pics = useMemo(
    () =>
      data.cards
        .filter((c) => !isWalkout(c))
        .map((c) => {
          const i = new Image();
          i.src = artUrl(c);
          return i;
        }),
    [data],
  );
  const [wi, setWi] = useState(0);
  const top = walks[wi];
  const glow = glowOf(walks[0] ?? data.cards[0]);
  const [step, setStep] = useState<Step>("pack");
  const [flipped, setFlipped] = useState(0);
  const [Foil, setFoil] = useState<typeof import("./FoilPack").default | null>(null),
    [flat, setFlat] = useState(() => !can3d());
  useEffect(() => {
    if (flat) return;
    const slow = setTimeout(() => setFlat(true), 4000); // weak signal: the simple pack instead of a blank screen
    loadFoil().then(
      (m) => {
        clearTimeout(slow);
        setFoil(() => m.default);
      },
      () => setFlat(true),
    );
    return () => clearTimeout(slow);
  }, [flat]);
  const [flare, setFlare] = useState(false); // beams flash to the card colour: a walkout is coming

  // tunnel: lights run, then either the tell (walkout) or a cut to the cards
  useEffect(() => {
    if (step !== "tunnel") return;
    const t1 = walks.length
      ? setTimeout(() => {
          sfx("walkout");
          setFlare(true);
        }, 1300)
      : undefined;
    const t2 = setTimeout(
      () => {
        setStep(walks.length ? "walk" : "spread");
        if (!walks.length) sfx("flip");
      },
      walks.length ? 2700 : 1600,
    );
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [step, walks.length]);

  // walkout timeline
  useEffect(() => {
    const n = TIMES[step];
    if (!n) return;
    const t = setTimeout(() => {
      setStep(n[0]);
      if (n[0] === "reveal") sfx("crowd");
      sfx(n[0] === "reveal" ? "goal" : n[0] === "rating" ? "walkout" : "flip");
    }, n[1]);
    return () => clearTimeout(t);
  }, [step, wi]);

  // deal the rest
  useEffect(() => {
    if (step !== "spread" || flipped >= rest.length) return;
    const flip = () => {
        setFlipped(flipped + 1);
        sfx("flip");
      },
      pic = pics[flipped],
      wait = !pic.complete;
    // still loading: the card stays face down until its picture is here, 6 s at most
    if (wait) pic.onload = pic.onerror = flip;
    const t = setTimeout(flip, wait ? 6000 : flipped === 0 ? 500 : 260);
    return () => {
      clearTimeout(t);
      pic.onload = pic.onerror = null;
    };
  }, [step, flipped, rest.length, pics]);

  useEffect(() => {
    if (data.pity) toast("Pity timer: guaranteed big pull!");
  }, [data.pity]);
  const tap = () => {
    if (step === "pack" && (flat || Foil)) {
      setStep("rip");
      sfx("tap");
    }
  };
  useEffect(() => {
    if (step !== "rip") return;
    const t = setTimeout(
      () => {
        setStep("tunnel");
        sfx("flip");
      },
      flat ? 1100 : 2200,
    );
    return () => clearTimeout(t);
  }, [step, flat]);
  // the rating lands: the whole screen flashes and shakes
  const [boom, setBoom] = useState(false);
  useEffect(() => {
    setBoom(false);
    if (step !== "rating") return;
    const t = setTimeout(() => setBoom(true), 1150);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
      if ((e.key === " " || e.key === "Enter") && step === "pack") {
        e.preventDefault();
        tap();
      }
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  });

  const skip = () => {
    if (walks.length && step !== "reveal") setStep("reveal");
    else {
      setStep("spread");
      setFlipped(rest.length);
    }
  };
  const next = () => {
    if (wi + 1 < walks.length) {
      setWi(wi + 1);
      setStep("walk");
      sfx("walkout");
    } else {
      setStep("spread");
      sfx("tap");
    }
  };
  const inWalk = ["walk", "pos", "nation", "league", "club", "rating"].includes(step);
  const g = top ? glowOf(top) : glow;

  return (
    <motion.div
      className={`opening fc ${inWalk || step === "tunnel" || step === "reveal" ? "dark" : ""} ${boom ? "boom" : ""}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Pack opening"
      style={{ "--glow": g, "--hue": data.pack.hue } as React.CSSProperties}
    >
      {!flat && Foil && (
        <Foil
          pack={data.pack}
          star={STAR[data.pack.id]}
          glow={g}
          flare={flare}
          onFail={() => setFlat(true)}
          phase={step === "pack" || step === "rip" || step === "tunnel" ? step : inWalk ? "walk" : "hold"}
        />
      )}

      {/* the tunnel: stays as the backdrop through the walkout */}
      {walks.map((c, i) => (
        <Prefetch key={i} card={c} />
      ))}
      {(step === "tunnel" || inWalk || step === "reveal") && (
        <>
          {flat && (
            <Stadium run={step === "tunnel"} walk={walks.length > 0} flare={flare || inWalk || step === "reveal"} />
          )}
          {walks.length > 1 && step === "tunnel" && (
            <motion.div
              className="double"
              initial={{ opacity: 0, scale: 2 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 1.6 }}
            >
              Double walkout
            </motion.div>
          )}
        </>
      )}

      {top && ((step === "tunnel" && flare) || inWalk || step === "reveal") && (
        <Pyro
          key={wi}
          color={g}
          big={top.overall >= 92}
          mode={step === "reveal" ? "show" : step === "rating" ? "jets" : "smoke"}
        />
      )}

      <div className="stage">
        <AnimatePresence mode="wait">
          {!flat && Foil && step === "pack" && (
            <motion.button
              key="foil"
              className="foiltap"
              onClick={tap}
              autoFocus
              aria-label={`Open ${data.pack.name}`}
              exit={{ opacity: 0 }}
            >
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}>
                Tap to open
              </motion.span>
            </motion.button>
          )}
          {flat && (step === "pack" || step === "rip") && (
            <motion.button
              key="pack"
              className={`bigpack pack ${step === "rip" ? "ripping" : ""}`}
              onClick={tap}
              aria-label={`Open ${data.pack.name}`}
              initial={{ y: 200, scale: 0.6, opacity: 0, rotate: -8 }}
              animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.15, y: -120, opacity: 0, transition: { duration: 0.5, ease: "easeIn" } }}
              transition={{ type: "spring", stiffness: 140, damping: 15 }}
            >
              <span className="packglow" />
              <span className="packbody">
                <span className="packtop" />
                <b>{data.pack.name.replace(" Pack", "")}</b>
                <small>{data.pack.count} PLAYERS</small>
              </span>
              <span className="seam" aria-hidden="true" />
              <span className="taphint">Tap to open</span>
            </motion.button>
          )}

          {inWalk && top && (
            <motion.div
              key={`walk-${wi}`}
              className="walkscene"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <AnimatePresence>
                {step === "nation" && (
                  <motion.div
                    key="bdf"
                    className="backdrop flagbd"
                    initial={{ opacity: 0, scale: 1.3 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5 }}
                  >
                    <Flag nation={top.nation} className="bdflag" />
                  </motion.div>
                )}
                {(step === "club" || step === "league") && (
                  <motion.div
                    key="bdc"
                    className="backdrop crestbd"
                    initial={{ opacity: 0, rotateY: -90, scale: 0.6 }}
                    animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.4 }}
                    transition={{ type: "spring", stiffness: 120, damping: 16 }}
                  >
                    {step === "club" ? (
                      <Crest club={top.club} className="bdcrest" />
                    ) : (
                      <b className="bdleague">{top.league}</b>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              <motion.div
                className="sil"
                initial={{ scale: 0.25, y: -60, opacity: 0 }}
                animate={{ scale: step === "walk" ? 0.7 : step === "rating" ? 1.08 : 0.95, y: 0, opacity: 1 }}
                transition={{ duration: step === "walk" ? 1.4 : 2.2, ease: "easeOut" }}
              >
                <WalkoutFigure
                  card={top}
                  light={
                    ({ walk: 0, pos: 0, nation: 0, league: 0.06, club: 0.2, rating: 1 } as Record<string, number>)[
                      step
                    ] ?? 0
                  }
                />
              </motion.div>
              <div className="plates">
                <AnimatePresence mode="wait">
                  {step === "pos" && (
                    <motion.div
                      key="pos"
                      className="plate"
                      initial={{ scale: 1.6, opacity: 0, filter: "blur(10px)" }}
                      animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                      exit={{ x: 160, opacity: 0, transition: { duration: 0.18 } }}
                      transition={{ type: "spring", stiffness: 420, damping: 26 }}
                    >
                      <small>Position</small>
                      <b className="huge">{top.positions[0]}</b>
                    </motion.div>
                  )}
                  {step === "nation" && (
                    <motion.div
                      key="nat"
                      className="plate"
                      initial={{ scale: 1.6, opacity: 0, filter: "blur(10px)" }}
                      animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                      exit={{ x: 160, opacity: 0, transition: { duration: 0.18 } }}
                      transition={{ type: "spring", stiffness: 420, damping: 26 }}
                    >
                      <small>Nation</small>
                      <span className="wave">
                        <Flag nation={top.nation} className="bigflag" />
                      </span>
                      <b>{top.nation}</b>
                    </motion.div>
                  )}
                  {step === "league" && (
                    <motion.div
                      key="lg"
                      className="plate"
                      initial={{ scale: 1.6, opacity: 0, filter: "blur(10px)" }}
                      animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                      exit={{ x: 160, opacity: 0, transition: { duration: 0.18 } }}
                      transition={{ type: "spring", stiffness: 420, damping: 26 }}
                    >
                      <small>League</small>
                      <b>{top.league}</b>
                    </motion.div>
                  )}
                  {step === "club" && (
                    <motion.div
                      key="cl"
                      className="plate"
                      initial={{ scale: 1.6, opacity: 0, filter: "blur(10px)" }}
                      animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                      exit={{ x: 160, opacity: 0, transition: { duration: 0.18 } }}
                      transition={{ type: "spring", stiffness: 420, damping: 26 }}
                    >
                      <small>Club</small>
                      <Crest club={top.club} className="bigcrest" />
                      <b>{top.club}</b>
                    </motion.div>
                  )}
                  {step === "rating" && (
                    <motion.div
                      key="rt"
                      className="plate rate"
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 2, opacity: 0 }}
                    >
                      <small>Rating</small>
                      <RatingRoll value={top.overall} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {step === "reveal" && top && (
            <motion.div
              key={`rev-${wi}`}
              className="walkout"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="flash"
                initial={{ opacity: 1, scale: 0.4 }}
                animate={{ opacity: 0, scale: 4 }}
                transition={{ duration: 0.7 }}
              />
              <div className="rays" />
              {(() => {
                const art = celebUrl(top) ?? cutUrl(top);
                return (
                  art && (
                    <motion.img
                      className="revfig"
                      src={art}
                      alt=""
                      aria-hidden="true"
                      initial={{ y: 140, scale: 0.7, opacity: 0 }}
                      animate={{ y: 0, scale: 1, opacity: 0.5 }}
                      transition={{ delay: 0.35, duration: 1.1, ease: [0.2, 0.9, 0.2, 1] }}
                    />
                  )
                );
              })()}
              <Confetti color={g} />
              <motion.div
                initial={{ y: 40, scale: 0.2, rotateY: 900, opacity: 0 }}
                animate={{ y: 0, scale: 1, rotateY: 0, opacity: 1 }}
                transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
                className="walkcard"
              >
                <CardView card={top} size="xl" onClick={() => openDetail(top)} />
                <i className="sweep" aria-hidden="true" />
              </motion.div>
              <motion.h2 initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1.1 }}>
                {top.name}
              </motion.h2>
              <StatTicker card={top} />

              <motion.button
                className="btn go big"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.5 }}
                onClick={next}
                autoFocus
              >
                {wi + 1 < walks.length ? "Next walkout" : rest.length ? `See the other ${rest.length}` : "Continue"}
              </motion.button>
            </motion.div>
          )}

          {step === "spread" && (
            <motion.div
              key="s"
              style={{ display: "grid", gap: 20, justifyItems: "center" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="results">
                {/* the stars you just met lead the line-up, already face up */}
                {walks.map((c, i) => (
                  <motion.div
                    key={`w${i}`}
                    className="wrap"
                    initial={{ y: 60, scale: 0.7, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    transition={{ delay: i * 0.12, type: "spring", stiffness: 160, damping: 16 }}
                  >
                    <CardView
                      card={c}
                      size={rest.length || innerWidth < 760 ? "md" : "lg"}
                      onClick={() => openDetail(c)}
                    />
                    <span className={`tag ${data.dupes.has(c.id) ? "dupe" : "new"}`}>
                      {data.dupes.has(c.id) ? `Dupe · +${resale(c.price).toLocaleString()}` : "New"}
                    </span>
                  </motion.div>
                ))}
                {rest.map((c, i) => {
                  const up = i < flipped;
                  return (
                    <motion.div
                      key={c.id + i}
                      className="wrap"
                      initial={{ y: -300, x: (2 - i) * 40, opacity: 0, rotate: (i - 2) * 6 }}
                      animate={{ y: 0, x: 0, opacity: 1, rotate: 0 }}
                      transition={{ delay: i * 0.08, type: "spring", stiffness: 160, damping: 18 }}
                    >
                      <div
                        className={`flipper ${up ? "up" : ""} ${up && c.overall >= 82 ? "big" : ""}`}
                        style={{ "--g": glowOf(c) } as React.CSSProperties}
                      >
                        <div className="fback">
                          <CardBack glow={data.pack.hue} />
                        </div>
                        <div className="ffront">
                          {up && <CardView card={c} size="md" onClick={() => openDetail(c)} />}
                        </div>
                      </div>
                      <span
                        className={`tag ${!up ? "" : data.dupes.has(c.id) ? "dupe" : "new"}`}
                        style={{ visibility: up ? "visible" : "hidden" }}
                      >
                        {data.dupes.has(c.id) ? `Dupe · +${resale(c.price).toLocaleString()}` : "New"}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
              {flipped >= rest.length ? (
                <button className="btn go big" onClick={onDone} autoFocus>
                  Continue
                </button>
              ) : (
                <button className="btn" onClick={() => setFlipped(rest.length)}>
                  Reveal all
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {boom && <i className="boomflash" aria-hidden="true" />}
      {step !== "spread" && step !== "reveal" && step !== "pack" && (step !== "rip" || !flat) && (
        <button className="btn skip" onClick={skip}>
          Skip
        </button>
      )}
    </motion.div>
  );
}
