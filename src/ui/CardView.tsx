import { memo, useRef, useState } from "react";
import { CLUBS, NATIONS } from "../data/clubs";
import { flagUrl } from "../data/nationCodes";
import CRESTS from "../data/crests.json";
import PRIME_PHOTOS from "../data/primePhotos.json";
import { CATALOG, TIER_INFO, type Card, type Tier } from "../engine/catalog";
import FACES from "../data/faces.json";
import { CUT, NO_PHOTO_SET, PEAK_TIERS, slug } from "../engine/art";
import HEAD_CROPPED from "../data/headCropped.json";
import { moveOf } from "../engine/moves";
import { usePhoto } from "./photos";
import { placeStyle } from "./place";
import { SiuCard } from "./SiuCard";
import "./cards.css";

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
/** Shirt and lettering in the card's own colours: its club's, or for Icons the country's. */
export function shirtOf(card: Card): [string, string] {
  const own =
      CLUBS[card.club] && card.club !== "Icons"
        ? CLUBS[card.club].colors
        : (NATION_KIT[card.nation] ?? NATIONS[card.nation]?.colors ?? ["#1c2c5b", "#fff"]),
    shirt = own[0];
  return [shirt, own.find((c) => Math.abs(lum(c) - lum(shirt)) > 70) ?? (lum(shirt) > 140 ? "#111" : "#fff")];
}
/** The last resort, when even his drawing does not load: the back of the player's shirt. */
export const Shirt = memo(function Shirt({ card, className }: { card: Card; className?: string }) {
  const [shirt, ink] = shirtOf(card);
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

/** No good photo yet: him as a comic drawing in his club's or country's colours, prerendered by scripts/drawn.mjs. */
const drawnUrl = (card: Card) => `/drawn/${slug(card.name)}.webp`;
/** Every drawing is framed alike: face centre, face height, width / height, height in px, as in faces.json. */
const DRAWN_FIT = [0.5, 0.36, 0.354, 1.1, 480];
export const Face = memo(function Face({ card, className }: { card: Card; className?: string }) {
  const [bad, setBad] = useState(false);
  if (bad) return <Shirt card={card} className={className} />;
  return <img className={className} src={drawnUrl(card)} alt="" draggable={false} onError={() => setBad(true)} />;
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
const ART_H = 0.84; // .ih-art is this much of the card's height
/** Photos that end in the player's hair: they hang from the top edge of the card, so the cut never shows. */
const TOP_CUT = new Set(HEAD_CROPPED as string[]);
/** Where a cutout sits on the card (rules: place.ts, data: scripts/faces.py). */
function faceFit(url: string): React.CSSProperties | undefined {
  const key = url.slice(9, -5),
    f = url.startsWith("/drawn/") ? DRAWN_FIT : (FACES as unknown as Record<string, number[]>)[key];
  return f && placeStyle(f, TOP_CUT.has(key), ART_H);
}

const INK = "#15131f";
/** Ink line round a cutout, drawn once into a canvas when the photo lands. A CSS drop-shadow outline looks the same
    but makes Chromium skip photos and stutter in long lists. `line` and `rim` are shares of the photo's height. */
function inkOutline(img: HTMLImageElement, cv: HTMLCanvasElement | null, line: number, rim: number, rimColor: string) {
  const k = Math.min(1, 520 / img.naturalHeight),
    w = Math.round(img.naturalWidth * k),
    h = Math.round(img.naturalHeight * k),
    r1 = line * h,
    r2 = r1 + rim * h,
    pad = Math.ceil(r2) + 1;
  const flat = document.createElement("canvas"),
    f = flat.getContext("2d"),
    g = cv?.getContext("2d");
  if (!cv || !f || !g || !w) return;
  flat.width = w;
  flat.height = h;
  cv.width = w + pad * 2;
  cv.height = h + pad * 2;
  cv.style.cssText = `left:${(-pad / w) * 100}%;top:${(-pad / h) * 100}%;width:${(cv.width / w) * 100}%;height:${(cv.height / h) * 100}%`;
  f.drawImage(img, 0, 0, w, h);
  f.globalCompositeOperation = "source-in";
  const ring = (r: number, color: string) => {
    f.fillStyle = color;
    f.fillRect(0, 0, w, h);
    for (let a = 0; a < 24; a++)
      g.drawImage(flat, pad + r * Math.cos((a * Math.PI) / 12), pad + r * Math.sin((a * Math.PI) / 12));
  };
  if (rim) ring(r2, rimColor);
  ring(r1, INK);
}

/** Player art: an inked cutout when we made one (public/cutouts), else the photo, else a drawing of him, else his shirt.
    Prime, GOAT and Icon cards use the peak-era photo (src/data/primePhotos.json). */
const Portrait = memo(function Portrait({ card, small }: { card: Card; small: boolean }) {
  const peakUrl = PEAK_TIERS.has(card.tier) ? (PRIME_PHOTOS as Record<string, string>)[card.name] : undefined;
  const cut = cutUrl(card);
  // off-pitch photos only (press, suits, close-ups): drawn art until we get a real match photo
  const live = usePhoto(card.name),
    url = NO_PHOTO_SET.has(slug(card.name)) ? undefined : (peakUrl ?? live);
  const ink = useRef<HTMLCanvasElement>(null);
  const [bad, setBad] = useState<string[]>([]);
  const src = [cut, url, drawnUrl(card)].find((u) => u && !bad.includes(u)),
    failed = () => src && setBad((b) => [...b, src]);
  if (!src) return <Shirt card={card} className="face" />;
  if (src !== url) {
    const fit = faceFit(src),
      // line width in card units, whatever the photo's scale on the card; thicker on small cards so it still reads
      u = 1 / (1.4 * ART_H * (parseFloat(String(fit?.height ?? 90)) / 100)),
      rim = RIM[card.tier];
    return (
      <span className="ih-fit" style={fit}>
        <canvas ref={ink} aria-hidden="true" />
        {/* decoding="sync": with async decoding Chromium sometimes never paints the finished image (blank card) */}
        <img
          className="face cut"
          src={src}
          alt=""
          loading="lazy"
          decoding="sync"
          draggable={false}
          onLoad={(e) =>
            inkOutline(
              e.currentTarget,
              ink.current,
              u * (small ? 0.021 : 0.014),
              rim ? u * (small ? 0.02 : 0.014) : 0,
              rim ?? INK,
            )
          }
          onError={failed}
        />
      </span>
    );
  }
  return (
    <img
      className="face photo"
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={failed}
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
/** A second, different cutout of the player (prime + current, or celebration + prime), shown large and faded behind him. */
function altCut(card: Card, main?: string) {
  const s = slug(card.name),
    face = (k?: string) => String((FACES as unknown as Record<string, number[]>)[k ?? ""]);
  // same face numbers = the same photo saved under both names
  const k = [`c-${s}`, `p-${s}`, s].find((k) => CUT.has(k) && face(k) !== face(main?.slice(9, -5)));
  return k && `/cutouts/${k}.webp`;
}
/** His second face, in the gap between the badges and the first. */
function ghostFit(url: string): React.CSSProperties | undefined {
  const f = (FACES as unknown as Record<string, number[]>)[url.slice(9, -5)];
  return f && { height: `${31 / f[2]}%`, aspectRatio: f[3], translate: `${-f[0] * 100}% ${-f[1] * 100}%` };
}

/* Every rarity is a different print job of the same comic cover (src/ui/cards.css):
   newsprint, two-colour, full colour, foil cover, and the GOAT midnight edition. */
const PRINT: Partial<Record<Tier, string>> = { bronze: "news", silver: "duo", gold: "full", goat: "night" };
/** Second line outside the ink: white on foil covers, gold on the midnight edition. */
const RIM: Partial<Record<Tier, string>> = {
  rare_gold: "#fff",
  totw: "#ffd45c",
  toty: "#fff",
  future: "#fff",
  flashback: "#fff",
  evo: "#fff",
  prime: "#fff",
  icon: "#fff",
  goat: "#ffd45c",
};
const ISSUE = new Map(CATALOG.all.map((c, i) => [c.id, i + 1]));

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
  const hot = !!card.form && ["gold", "rare_gold", "silver", "bronze"].includes(card.tier);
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
  const alt = PRINT[card.tier] && card.tier !== "goat" ? undefined : altCut(card, cutUrl(card));
  return (
    <Tag
      className={`card ih ${size} t-${card.tier} p-${PRINT[card.tier] ?? "foil"} ${className}`}
      onClick={onClick}
      onPointerMove={move}
      onPointerLeave={leave}
      style={themeVars(card)}
      aria-label={label ?? `${card.name}, ${card.overall} ${card.positions[0]}, ${TIER_INFO[card.tier].label}`}
      type={onClick ? "button" : undefined}
    >
      {badge && <span className="badge">{badge}</span>}
      <div className="cf" ref={ref}>
        <div className="ih-panel">
          <div className="ih-scene">
            {alt && (
              <img
                className="ih-ghost"
                style={ghostFit(alt)}
                src={alt}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
              />
            )}
            <i className="ih-glint" />
          </div>
        </div>
        <div className={alt ? "ih-art duo" : "ih-art"}>
          <Portrait card={card} small={size === "xs" || size === "sm"} />
          <i className="ih-tone" />
        </div>
        <div className="ih-side">
          <b className="ih-ovr">{card.overall}</b>
          <small>{card.positions[0]}</small>
          <Flag nation={card.nation} className="ih-flag" />
          {card.club !== "Icons" && <Crest club={card.club} className="ih-crest" />}
        </div>
        <div className="ih-slab">
          <span className="ih-move">
            <em>{moveOf(card)}</em>
          </span>
          <div className="ih-name" style={{ "--n": Math.max(card.short.length, 6) } as React.CSSProperties}>
            {card.short}
          </div>
          <div className="ih-stats">
            {Object.entries(card.face).map(([k, v]) => (
              <span key={k}>
                <em>{k}</em>
                <b>{v}</b>
              </span>
            ))}
          </div>
          <div className="ih-foot">
            <span className={hot ? "hot" : ""}>{hot ? `In form +${card.form}` : TIER_INFO[card.tier].label}</span>
            <span>No. {ISSUE.get(card.id)}</span>
          </div>
        </div>
      </div>
    </Tag>
  );
});

/** The other side of every card. The parent places it and sets --w; --glow tints it. */
export const CardBack = ({ className = "", glow }: { className?: string; glow?: string }) => (
  <div className={`ih-back ${className}`} style={{ "--glow": glow } as React.CSSProperties} aria-hidden="true">
    <b data-t="TW">TW</b>
    <span>Transfer Window</span>
  </div>
);
