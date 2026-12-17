import { useEffect, useRef, useState } from "react";
import { TIER_INFO, type Card } from "../engine/catalog";
import { Crest, Flag } from "./CardView";
import "./siu.css";

/** Cristiano Ronaldo, GOAT. Resting: tunnel door frames, a huge 7, the big hero cutout.
    SIUUU: lights cut, he leaps out of frame, then the roar slams in and settles back. CSS only (see siu.css). */
interface Props {
  card: Card;
  size: "xs" | "sm" | "md" | "lg" | "xl";
  onClick?: () => void;
  className: string;
  badge?: string;
  label?: string;
  move: (e: React.PointerEvent) => void;
  leave: () => void;
  cfRef: React.RefObject<HTMLDivElement | null>;
}

export function SiuCard({ card, size, onClick, className, badge, label, move, leave, cfRef }: Props) {
  const [run, setRun] = useState(0);
  const busy = useRef(false);
  const live = size === "md" || size === "lg" || size === "xl";
  const go = () => {
    if (live && !busy.current) {
      busy.current = true;
      setRun((r) => r + 1);
    }
  };
  // lg/xl (detail view, pack reveal): plays once by itself when the card appears
  useEffect(() => {
    if (size === "lg" || size === "xl") go();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const Tag = onClick ? "button" : "div";
  const [first, ...rest] = card.name.split(" ");
  return (
    <Tag
      className={`card ${size} t-goat full ep siu ${className}`}
      onClick={onClick}
      onPointerMove={move}
      onPointerLeave={leave}
      onPointerEnter={go}
      aria-label={label ?? `${card.name}, ${card.overall} ${card.positions[0]}, ${TIER_INFO[card.tier].label}`}
      type={onClick ? "button" : undefined}
    >
      {badge && <span className="badge">{badge}</span>}
      <div className="cf" ref={cfRef}>
        {/* key: a replay remounts only this layer, never the button, so a click in flight is never lost */}
        <div
          className={`siu-world${run ? " siu-go" : ""}`}
          key={Math.max(run, 1)}
          aria-hidden="true"
          onAnimationEnd={(e) => {
            if (e.animationName === "siu-clock") busy.current = false;
          }}
        >
          <div className="siu-bg">
            <i className="siu-glow" />
            <i className="siu-streaks" />
            <i className="siu-door d1" />
            <i className="siu-door d2" />
            <i className="siu-door d3" />
            <b className="siu-seven">7</b>
          </div>
          <img className="siu-hero" src="/stars/cristiano-ronaldo.webp" alt="" decoding="sync" draggable={false} />
          <i className="siu-floor" />
          {live && (
            <div className="siu-stage">
              <i className="siu-dark" />
              <i className="siu-burst" />
              <img className="siu-roar" src="/stars/cr7-roar.webp" alt="" decoding="async" draggable={false} />
              <i className="siu-ring" />
              <i className="siu-ring r2" />
              <i className="siu-flash" />
            </div>
          )}
          <div className="siu-side">
            <b className="siu-ovr">{card.overall}</b>
            <small>{card.positions[0]}</small>
            <Flag nation={card.nation} className="siu-flag" />
            {card.club !== "Icons" && <Crest club={card.club} className="siu-crest" />}
          </div>
          <span className="siu-tag">{TIER_INFO[card.tier].label}</span>
          <div className="siu-name">
            <small>{first}</small>
            <b>{rest.join(" ")}</b>
          </div>
          {live && (
            <div className="siu-word">
              SI<em>UUU</em>
            </div>
          )}
          <i className="siu-clock" />
        </div>
        <i className="siu-edge" />
      </div>
    </Tag>
  );
}
