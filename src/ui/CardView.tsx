import { memo, useRef, useState } from "react";
import { CLUBS, NATIONS } from "../data/clubs";
import { flagUrl } from "../data/nationCodes";
import CRESTS from "../data/crests.json";
import PRIME_PHOTOS from "../data/primePhotos.json";
import { TIER_INFO, type Card } from "../engine/catalog";
import { hash } from "../engine/rng";
import { usePhoto } from "./photos";

/** Real flag image (flagcdn.com); drawn stripes if there's no code or it fails to load. */
export const Flag = memo(function Flag({ nation, className }: { nation: string; className?: string }) {
  const [bad, setBad] = useState(false); const url = flagUrl(nation);
  if (url && !bad) return <img className={className} src={url} alt={nation} loading="lazy" decoding="async" draggable={false} onError={() => setBad(true)} />;
  return <Stripes nation={nation} className={className} />;
});
const Stripes = memo(function Stripes({ nation, className }: { nation: string; className?: string }) {
  const n = NATIONS[nation] ?? { colors: ["#556", "#99a"] };
  const k = n.colors.length;
  return (
    <svg className={className} viewBox="0 0 30 20" aria-label={nation} role="img" preserveAspectRatio="none">
      {n.colors.map((c, i) => n.v ? <rect key={i} x={(i * 30) / k} width={30 / k + 0.2} height="20" fill={c} /> : <rect key={i} y={(i * 20) / k} width="30" height={20 / k + 0.2} fill={c} />)}
    </svg>
  );
});

/** Real club crest (Wikipedia, resolved once by scripts/crests.mjs into src/data/crests.json); drawn badge as fallback. */
export const Crest = memo(function Crest({ club, className }: { club: string; className?: string }) {
  const [bad, setBad] = useState(false); const url = (CRESTS as Record<string, string>)[club];
  if (url && !bad) return <img className={`${className ?? ""} crestimg`} src={url} alt={club} loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false} onError={() => setBad(true)} />;
  return <DrawnCrest club={club} className={className} />;
});
const DrawnCrest = memo(function DrawnCrest({ club, className }: { club: string; className?: string }) {
  const c = CLUBS[club] ?? { colors: ["#334", "#aab"] as [string, string], short: club.slice(0, 3).toUpperCase() };
  const fs = c.short.length > 3 ? 9 : 11;
  return (
    <svg className={className} viewBox="0 0 40 46" aria-label={club} role="img">
      <path d="M20 2 L37 8 V24 C37 34 29 41 20 44 C11 41 3 34 3 24 V8 Z" fill={c.colors[0]} stroke={c.colors[1]} strokeWidth="3" />
      <path d="M20 2 L37 8 V24 C37 34 29 41 20 44 Z" fill="rgba(0,0,0,.14)" />
      <text x="20" y="28" textAnchor="middle" fontSize={fs} fontWeight="800" fontFamily="Barlow Condensed, sans-serif" fill={c.colors[1]} stroke={c.colors[0]} strokeWidth=".6" paintOrder="stroke">{c.short}</text>
    </svg>
  );
});

const SKIN = ["#f1c9a5", "#e0ac7e", "#c68a5c", "#a06a43", "#7a4e2d", "#5a3820"];
const HAIR = ["#1b1410", "#2d1d12", "#4a2f1a", "#7b5130", "#c8a05a", "#e3c27a", "#0f0f0f"];
/** A stylised player bust in club colours. Deterministic per player; no real likenesses. */
export const Face = memo(function Face({ card, className }: { card: Card; className?: string }) {
  const h = hash(card.name);
  const skin = SKIN[h % SKIN.length], hair = HAIR[(h >> 3) % HAIR.length];
  const club = CLUBS[card.club]?.colors ?? ["#334", "#aab"];
  const style = (h >> 7) % 4;
  const num = card.positions[0] === "GK" ? 1 : 2 + ((h >> 11) % 22);
  return (
    <svg className={className} viewBox="0 0 100 80" aria-hidden="true">
      <path d="M14 80 C16 58 30 52 50 52 C70 52 84 58 86 80 Z" fill={club[0]} stroke="rgba(0,0,0,.25)" strokeWidth="1" />
      <path d="M40 53 L50 64 L60 53" fill="none" stroke={club[1]} strokeWidth="3" />
      <text x="50" y="77" textAnchor="middle" fontSize="11" fontWeight="800" fontFamily="Barlow Condensed" fill={club[1]}>{num}</text>
      <rect x="43" y="40" width="14" height="14" rx="5" fill={skin} />
      <ellipse cx="50" cy="30" rx="15" ry="18" fill={skin} />
      {style === 0 && <path d="M35 27 C35 10 65 10 65 27 C61 18 39 18 35 27 Z" fill={hair} />}
      {style === 1 && <path d="M34 30 C32 8 68 8 66 30 C64 20 60 16 50 16 C40 16 36 20 34 30 Z" fill={hair} />}
      {style === 2 && <path d="M36 22 C40 12 60 12 64 22 C58 19 42 19 36 22 Z" fill={hair} />}
      {style === 3 && <><path d="M33 30 C30 6 70 6 67 30 C66 18 34 18 33 30 Z" fill={hair} /><path d="M38 40 C42 49 58 49 62 40 C58 44 42 44 38 40Z" fill={hair} opacity=".9" /></>}
    </svg>
  );
});

const PEAK_TIERS = new Set(["goat", "prime", "icon"]);
/** Real photo when we have one, drawn bust otherwise. Prime, GOAT and Icon cards use a peak-era photo
    (src/data/primePhotos.json, picked by scripts/prime-photos.mjs) instead of today's. */
const Portrait = memo(function Portrait({ card }: { card: Card }) {
  const peak = PEAK_TIERS.has(card.tier) ? (PRIME_PHOTOS as Record<string, string>)[card.name] : undefined;
  const live = usePhoto(card.name), url = peak ?? live;
  const [bad, setBad] = useState(false);
  if (!url || bad) return <Face card={card} className="face" />;
  return <img className="face photo" src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false} onError={() => setBad(true)} />;
});

interface Props { card: Card; size?: "xs" | "sm" | "md" | "lg" | "xl"; onClick?: () => void; tilt?: boolean; className?: string; badge?: string; label?: string }
export const CardView = memo(function CardView({ card, size = "md", onClick, tilt = true, className = "", badge, label }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    if (!tilt || e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    ref.current.style.transform = `rotateY(${(x - 0.5) * 16}deg) rotateX(${(0.5 - y) * 14}deg)`;
    ref.current.style.setProperty("--mx", x * 100 + "%"); ref.current.style.setProperty("--my", y * 100 + "%");
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ""; };
  const labels = Object.keys(card.face);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`card ${size} t-${card.tier} ${className}`} onClick={onClick} onPointerMove={move} onPointerLeave={leave}
      aria-label={label ?? `${card.name}, ${card.overall} ${card.positions[0]}, ${TIER_INFO[card.tier].label}`} type={onClick ? "button" : undefined}>
      {badge && <span className="badge">{badge}</span>}
      <div className="cf" ref={ref}>
        <div className="art"><Portrait card={card} /></div>
        <div className="hud">
          <span className="ovr">{card.overall}</span>
          <span className="pos">{card.positions[0]}</span>
          <Flag nation={card.nation} className="flag" />
          <Crest club={card.club} className="crest" />
        </div>
        <div className="cinfo">
          <span className="nm">{card.short}</span>
          <div className="stats">{labels.map((l) => <span key={l}><em>{l}</em><b>{card.face[l]}</b><i style={{ width: `${card.face[l]}%` }} /></span>)}</div>
          <span className="tierlbl">{TIER_INFO[card.tier].label}</span>
        </div>
        <i className="foil" />
        <i className="shine" />
      </div>
    </Tag>
  );
});
