import { memo, useRef, useState } from "react";
import { CLUBS, NATIONS } from "../data/clubs";
import { flagUrl } from "../data/nationCodes";
import CRESTS from "../data/crests.json";
import PRIME_PHOTOS from "../data/primePhotos.json";
import { CATALOG, TIER_INFO, type Card } from "../engine/catalog";
import FACES from "../data/faces.json";
import { CUT, NO_PHOTO_SET, PEAK_TIERS, slug } from "../engine/art";
import { hash } from "../engine/rng";
import { usePhoto } from "./photos";
import { SiuCard } from "./SiuCard";

/** Real flag image (flagcdn.com); drawn stripes if there's no code or it fails to load. */
export const Flag = memo(function Flag({ nation, className }: { nation: string; className?: string }) {
  const [bad, setBad] = useState(false);
  const url = flagUrl(nation);
  if (url && !bad)
    return (
      <img
        className={className}
        src={url}
        alt={nation}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setBad(true)}
      />
    );
  return <Stripes nation={nation} className={className} />;
});
const Stripes = memo(function Stripes({ nation, className }: { nation: string; className?: string }) {
  const n = NATIONS[nation] ?? { colors: ["#556", "#99a"] };
  const k = n.colors.length;
  return (
    <svg className={className} viewBox="0 0 30 20" aria-label={nation} role="img" preserveAspectRatio="none">
      {n.colors.map((c, i) =>
        n.v ? (
          <rect key={i} x={(i * 30) / k} width={30 / k + 0.2} height="20" fill={c} />
        ) : (
          <rect key={i} y={(i * 20) / k} width="30" height={20 / k + 0.2} fill={c} />
        ),
      )}
    </svg>
  );
});

/** Real club crest (Wikipedia, resolved once by scripts/crests.mjs into src/data/crests.json); drawn badge as fallback. */
export const Crest = memo(function Crest({ club, className }: { club: string; className?: string }) {
  const [bad, setBad] = useState(false);
  const url = (CRESTS as Record<string, string>)[club];
  if (url && !bad)
    return (
      <img
        className={`${className ?? ""} crestimg`}
        src={url}
        alt={club}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setBad(true)}
      />
    );
  return <DrawnCrest club={club} className={className} />;
});
const DrawnCrest = memo(function DrawnCrest({ club, className }: { club: string; className?: string }) {
  const c = CLUBS[club] ?? { colors: ["#334", "#aab"] as [string, string], short: club.slice(0, 3).toUpperCase() };
  const fs = c.short.length > 3 ? 9 : 11;
  return (
    <svg className={className} viewBox="0 0 40 46" aria-label={club} role="img">
      <path
        d="M20 2 L37 8 V24 C37 34 29 41 20 44 C11 41 3 34 3 24 V8 Z"
        fill={c.colors[0]}
        stroke={c.colors[1]}
        strokeWidth="3"
      />
      <path d="M20 2 L37 8 V24 C37 34 29 41 20 44 Z" fill="rgba(0,0,0,.14)" />
      <text
        x="20"
        y="28"
        textAnchor="middle"
        fontSize={fs}
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
        fill={c.colors[1]}
        stroke={c.colors[0]}
        strokeWidth=".6"
        paintOrder="stroke"
      >
        {c.short}
      </text>
    </svg>
  );
});

/** Shirts for cards that belong to a country, not a club: [shirt, lettering]. */
const NATION_KIT: Record<string, [string, string]> = {
  Argentina: ["#75b2dd", "#111"],
  Brazil: ["#ffdc02", "#0a7a3c"],
  England: ["#f4f5f7", "#14213d"],
  France: ["#1d2f6f", "#fff"],
  Germany: ["#f4f5f7", "#111"],
  Italy: ["#1657b0", "#fff"],
  Netherlands: ["#f36c21", "#111"],
  Portugal: ["#b3121d", "#f3cf57"],
  Spain: ["#c4161c", "#f8d247"],
  Sweden: ["#ffd100", "#10529f"],
  Croatia: ["#d8202b", "#fff"],
  Romania: ["#f9d71c", "#12337a"],
};
/** Famous shirt numbers only; nobody gets an invented one. */
const NUMBER: Record<string, number> = {
  "Zlatan Ibrahimović": 10,
  "Luís Figo": 7,
  "Romário": 11,
  "Eric Cantona": 7,
  "Alan Shearer": 9,
  "Ruud van Nistelrooy": 10,
  "Gabriel Batistuta": 9,
  "Roberto Carlos": 3,
  "Peter Schmeichel": 1,
  "Roy Keane": 16,
  "Michael Owen": 10,
  "Clarence Seedorf": 10,
  "Gheorghe Hagi": 10,
  "Juninho Pernambucano": 8,
  "Juan Román Riquelme": 10,
  "Rivaldo": 10,
  "Roberto Baggio": 10,
  "Franco Baresi": 6,
  "Alessandro Nesta": 13,
  "Cafu": 2,
  "George Weah": 9,
  "Raúl": 7,
  "Francesco Totti": 10,
  "Alessandro Del Piero": 10,
  "Fabio Cannavaro": 5,
  "Javier Zanetti": 4,
  "Pavel Nedvěd": 11,
  "Dennis Bergkamp": 10,
  "Diego Maradona": 10,
  "Pelé": 10,
  "Carlos Valderrama": 10,
  "Jay-Jay Okocha": 10,
  "Kevin Keegan": 7,
  "Kenny Dalglish": 7,
  "George Best": 7,
  "Bobby Moore": 6,
  "Bobby Charlton": 9,
  "Gary Lineker": 10,
  "Ian Rush": 9,
  "Jürgen Klinsmann": 18,
  "Lothar Matthäus": 10,
  "Gerd Müller": 13,
  "Franz Beckenbauer": 5,
  "Garrincha": 7,
  "Nemanja Vidić": 15,
  "John Terry": 26,
  "Ashley Cole": 3,
};
/** No good photo yet: the back of the player's shirt, never a made-up face. */
export const Face = memo(function Face({ card, className }: { card: Card; className?: string }) {
  const own =
    CLUBS[card.club] && card.club !== "Icons"
      ? CLUBS[card.club].colors
      : (NATION_KIT[card.nation] ?? NATIONS[card.nation]?.colors ?? ["#1c2c5b", "#fff"]);
  const shirt = own[0],
    ink = own.find((c) => Math.abs(lum(c) - lum(shirt)) > 70) ?? (lum(shirt) > 140 ? "#111" : "#fff");
  const name = card.name === "Roberto Carlos" ? "R. CARLOS" : card.short.replace(/^\S\.\s*/, "").toUpperCase(),
    num = NUMBER[card.name];
  return (
    <svg className={`shirt ${className ?? ""}`} viewBox="0 0 100 112" aria-hidden="true">
      <path
        d="M36 8 C42 13 58 13 64 8 L80 14 C88 18 93 30 97 46 L81 52 L78 42 L80 112 L20 112 L22 42 L19 52 L3 46 C7 30 12 18 20 14 Z"
        fill={shirt}
        stroke="rgba(255,255,255,.75)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d="M22 42 C24 70 23 92 20 112 L32 112 C30 84 30 60 22 42 Z M78 42 C76 70 77 92 80 112 L68 112 C70 84 70 60 78 42 Z"
        fill="rgba(0,0,0,.16)"
      />
      <path d="M36 8 C42 13 58 13 64 8 C60 18 40 18 36 8 Z" fill={ink} />
      <path d="M3 46 L19 52 L20 48 L4.300 42 Z M97 46 L81 52 L80 48 L95.700 42 Z" fill={ink} />
      <text
        x="50"
        y="35"
        textAnchor="middle"
        fontSize="10"
        fontWeight="800"
        fontFamily="Saira Condensed, Barlow Condensed, sans-serif"
        fill={ink}
        textLength={name.length > 8 ? 52 : undefined}
        lengthAdjust="spacingAndGlyphs"
      >
        {name}
      </text>
      {num && (
        <text
          x="50"
          y="78"
          textAnchor="middle"
          fontSize="46"
          fontWeight="800"
          fontFamily="Saira Condensed, Barlow Condensed, sans-serif"
          fill={ink}
        >
          {num}
        </text>
      )}
    </svg>
  );
});

/** Signature celebrations: special cards use this cutout (public/cutouts/c-<slug>.webp) and the walkout shouts it. */
export const CELEBRATIONS: Record<string, string> = {
  "Cristiano Ronaldo": "SIUUU!",
  "Lionel Messi": "LEO!",
  "Jude Bellingham": "HEY JUDE",
  "Kylian Mbappé": "KYLIAN!",
  "Erling Haaland": "ZEN",
  "Neymar": "NEY!",
};
/** Best background-free art for a card, or undefined: celebration (specials) → peak photo (specials) → current photo. */
export function cutUrl(card: Card): string | undefined {
  const s = slug(card.name),
    peak = PEAK_TIERS.has(card.tier);
  if (peak && s === "neymar") return "/cutouts/p-neymar.webp"; // his celebration shot is Al-Hilal, the card is Barcelona
  if (s === "neymar") return "/cutouts/c-neymar.webp";
  for (const k of peak ? [`c-${s}`, `p-${s}`, s] : [s]) if (CUT.has(k)) return `/cutouts/${k}.webp`;
}
/** The celebration cutout, any tier (used by the walkout). */
export const celebUrl = (card: Card) =>
  CUT.has(`c-${slug(card.name)}`) ? `/cutouts/c-${slug(card.name)}.webp` : undefined;
/** Player art: a background-free cutout when we made one (public/cutouts), else the photo, else a drawn bust.
    Prime, GOAT and Icon cards use the peak-era photo (src/data/primePhotos.json). */
/** Lines every head up: face centre, then size, at the same spot on each card, whatever the photo's crop.
    Data: scripts/faces.py. */
function faceFit(url: string, ep: boolean): React.CSSProperties | undefined {
  const f = (FACES as unknown as Record<string, number[]>)[url.slice(9, -5)];
  if (!f) return;
  const [cx, cy, fh, ar, ih = 0] = f,
    [x, y, size0, box] = ep ? [0.6, 0.31, 0.27, 1.4] : [0.5, 0.36, 0.4, 0.75]; // target centre, face height, box height / width
  // few face pixels: draw the face smaller (never beyond 1.5x its pixels on a 2x screen) instead of a soft, blown-up one; the floor keeps cards from looking empty
  const size = ih ? Math.max(size0 * 0.45, Math.min(size0, (fh * ih * 1.5) / 428)) : size0;
  const full = (1.01 - y) / (1 - cy),
    h = Math.max(size / fh, Math.min(full, (size * 1.4) / fh)),
    w = h * ar * box;
  // a tight head shot stays head-sized and fades out instead of being blown up to reach the foot of the card
  const fade = h < full ? "linear-gradient(180deg, #000 72%, transparent)" : undefined;
  // a photo cut off on its right side must bleed over the card's edge
  const at = ep ? Math.min(0.68, Math.max(x, 1.01 - (1 - cx) * w)) : x;
  return {
    height: `${h * 100}%`,
    width: "auto",
    maxWidth: "none",
    left: `${at * 100}%`,
    top: `${y * 100}%`,
    right: "auto",
    bottom: "auto",
    translate: `${-cx * 100}% ${-cy * 100}%`,
    maskImage: fade,
    WebkitMaskImage: fade,
  };
}
const Portrait = memo(function Portrait({ card, ep = false }: { card: Card; ep?: boolean }) {
  const peakUrl = PEAK_TIERS.has(card.tier) ? (PRIME_PHOTOS as Record<string, string>)[card.name] : undefined;
  const cut = cutUrl(card);
  // off-pitch photos only (press, suits, close-ups): drawn art until we get a real match photo
  const live = usePhoto(card.name),
    url = NO_PHOTO_SET.has(slug(card.name)) ? undefined : (peakUrl ?? live);
  const [bad, setBad] = useState(0);
  // decoding="sync": with async decoding Chromium sometimes never paints the finished image (blank card)
  if (cut && bad < 1)
    return (
      <img
        className="face cut"
        style={faceFit(cut, ep)}
        src={cut}
        alt=""
        loading="lazy"
        decoding="sync"
        draggable={false}
        onError={() => setBad(1)}
      />
    );
  if (!url || bad > 1) return <Face card={card} className="face" />;
  return (
    <img
      className="face photo"
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setBad(2)}
    />
  );
});

/** Star cards wear their club's kit: the darker kit colour is the base, the lighter one the accent. */
const lum = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};
const KIT_OVERRIDE: Record<string, [string, string]> = { "Real Madrid": ["#2b1d66", "#febe10"] }; // white/gold kits need a dark base
function kitVars(club: string) {
  const info = CLUBS[club];
  if (!info) return undefined;
  const [base, acc] = KIT_OVERRIDE[club] ?? [...info.colors].sort((a, b) => lum(a) - lum(b));
  return {
    "--k1": base,
    "--k2": lum(acc) - lum(base) < 40 ? "#f0c24b" : acc,
    "--code": `"${info.short}"`,
  } as React.CSSProperties;
}

/** Epic theme: the club's kit, or the nation's colours for Icons (club "Icons"). */
const sat = (h: string) => {
  const n = parseInt(h.slice(1), 16),
    r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  return Math.max(r, g, b) - Math.min(r, g, b);
};
function themeVars(card: Card) {
  if (CLUBS[card.club] && card.club !== "Icons") return kitVars(card.club);
  const cols = (NATIONS[card.nation]?.colors ?? ["#1c2c5b", "#f0c24b"]).filter((c) => sat(c) > 40);
  const [k1, k2] = [cols[0] ?? "#1c2c5b", cols.find((c) => c !== cols[0]) ?? "#f0c24b"];
  return { "--k1": k1, "--k2": k2, "--code": `"${card.nation.slice(0, 3).toUpperCase()}"` } as React.CSSProperties;
}
/** A second, different cutout of the player for the small action shot (prime + current, or celebration + prime). */
function altCut(card: Card, main?: string) {
  const s = slug(card.name);
  return [`c-${s}`, `p-${s}`, s].map((k) => `/cutouts/${k}.webp`).find((u) => u !== main && CUT.has(u.slice(9, -5)));
}
const STARS = (o: number) => "★★★★★".slice(0, o >= 91 ? 5 : o >= 88 ? 4 : 3);

/* Collector-card layout: name and rating on top, framed art window, stats below.
   Commons get a plain window, rare golds a holo window, specials are full-art with an aura. */
const FULL_ART = new Set(["goat", "prime", "icon", "toty", "future", "totw", "flashback", "evo"]);
const RARITY: Record<string, string> = {
  bronze: "●",
  silver: "●",
  gold: "◆",
  rare_gold: "★",
  totw: "★",
  future: "★★",
  toty: "★★",
  icon: "★★",
  flashback: "★★",
  evo: "★★",
  prime: "★★★",
  goat: "✦",
};
const SET_NO = new Map(CATALOG.all.map((c, i) => [c.id, i + 1]));
const SET_SIZE = CATALOG.all.length;
// collector's edition: hand-numbered print run, fixed per card so the same card always shows the same serial
const EDITION: Record<string, number> = { goat: 10, prime: 50, icon: 99 };

interface Props {
  card: Card;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  onClick?: () => void;
  tilt?: boolean;
  className?: string;
  badge?: string;
  label?: string;
}

export const CardView = memo(function CardView({
  card,
  size = "md",
  onClick,
  tilt = true,
  className = "",
  badge,
  label,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    if (!tilt || e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height;
    ref.current.style.transform = `rotateY(${(x - 0.5) * 18}deg) rotateX(${(0.5 - y) * 16}deg)`;
    ref.current.style.setProperty("--mx", `${x * 100}%`);
    ref.current.style.setProperty("--my", `${y * 100}%`);
  };
  const leave = () => {
    if (ref.current) {
      ref.current.style.transform = "";
      ref.current.style.removeProperty("--mx");
      ref.current.style.removeProperty("--my");
    }
  };
  const full = FULL_ART.has(card.tier),
    hot =
      !!card.form &&
      (card.tier === "gold" || card.tier === "rare_gold" || card.tier === "silver" || card.tier === "bronze");
  const star = !full && card.overall >= 85 && (card.tier === "gold" || card.tier === "rare_gold");
  const epic = full || star;
  const kit = epic ? themeVars(card) : undefined;
  const labels = Object.keys(card.face);
  const Tag = onClick ? "button" : "div";
  if (card.name === "Cristiano Ronaldo" && card.tier === "goat")
    return (
      <SiuCard
        card={card}
        size={size}
        onClick={onClick}
        className={className}
        badge={badge}
        label={label}
        move={move}
        leave={leave}
        cfRef={ref}
      />
    );
  if (epic) {
    // Epic layout: no stats on the face; rating column top-left, big portrait, small action shot, name at the foot
    const main = cutUrl(card),
      alt = altCut(card, main);
    return (
      <Tag
        className={`card ${size} t-${card.tier} full ep ${className}`}
        onClick={onClick}
        onPointerMove={move}
        onPointerLeave={leave}
        style={kit}
        aria-label={label ?? `${card.name}, ${card.overall} ${card.positions[0]}, ${TIER_INFO[card.tier].label}`}
        type={onClick ? "button" : undefined}
      >
        {badge && <span className="badge">{badge}</span>}
        <div className="cf" ref={ref}>
          <div className="bg" />
          <i className="ep-rip" aria-hidden="true" />
          <div className="ep-art">
            <Portrait card={card} ep />
          </div>
          {alt && <img className="ep-act" src={alt} alt="" loading="lazy" decoding="async" draggable={false} />}
          <div className="ep-side">
            <b className="ovr">{card.overall}</b>
            <small>{card.positions[0]}</small>
            <Flag nation={card.nation} className="flag" />
            {card.club !== "Icons" && <Crest club={card.club} className="crest" />}
          </div>
          <span className={`ep-tier ${hot ? "hot" : ""}`}>
            {hot ? `In form +${card.form}` : TIER_INFO[card.tier].label}
          </span>
          <div className="ep-name">{card.name.length > 17 ? card.short : card.name}</div>
          <div className="ep-foot">
            <span className="ep-stars">{STARS(card.overall)}</span>
            <i className="ep-mark">TW</i>
          </div>
          <i className="shine" />
        </div>
      </Tag>
    );
  }
  return (
    <Tag
      className={`card ${size} t-${card.tier} ${full ? "full" : "std"}${star ? " star" : ""} ${EDITION[card.tier] ? "ce" : ""} ${className}`}
      onClick={onClick}
      onPointerMove={move}
      onPointerLeave={leave}
      style={kit}
      aria-label={label ?? `${card.name}, ${card.overall} ${card.positions[0]}, ${TIER_INFO[card.tier].label}`}
      type={onClick ? "button" : undefined}
    >
      {badge && <span className="badge">{badge}</span>}
      <div className="cf" ref={ref}>
        <div className="bg" />
        {(full || star) && <i className="aura" />}
        <div className="ctop">
          <span className="nm">{card.short}</span>
          <span className="hp">
            <b className="ovr">{card.overall}</b>
            <small>{card.positions[0]}</small>
          </span>
        </div>
        <div className="win">
          <div className="art">
            <Portrait card={card} />
          </div>
          <i className="holo" />
        </div>
        {EDITION[card.tier] && (
          <>
            <span className="auto" aria-hidden="true" style={{ "--al": card.name.length } as React.CSSProperties}>
              {card.name}
            </span>
            <span className="serial" title="Numbered edition">
              <b>{String((hash(card.id) % EDITION[card.tier]) + 1).padStart(2, "0")}</b>/{EDITION[card.tier]}
            </span>
          </>
        )}
        <div className="strip">
          <Flag nation={card.nation} className="flag" />
          <Crest club={card.club} className="crest" />
          <em>
            {card.club} · {card.age} yrs
          </em>
        </div>
        <div className="stats">
          {labels.map((l) => (
            <span key={l}>
              <em>{l}</em>
              <b>{card.face[l]}</b>
            </span>
          ))}
        </div>
        <div className="foot">
          <span className="rar">{RARITY[card.tier] ?? "●"}</span>
          <span>
            {String(SET_NO.get(card.id) ?? 0).padStart(3, "0")}/{SET_SIZE}
          </span>
          <span className={`tierlbl ${hot ? "hot" : ""}`}>
            {hot ? `In form +${card.form}` : TIER_INFO[card.tier].label}
          </span>
        </div>
        <i className="shine" />
      </div>
    </Tag>
  );
});
