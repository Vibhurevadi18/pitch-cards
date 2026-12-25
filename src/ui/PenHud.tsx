/* What you see and press in a penalty shoot-out. Rules: engine/pens.ts. */
import type { RefObject } from "react";
import { GOLD } from "../engine/kick";

export type PenView = { side: 0 | 1; kicks: [boolean[], boolean[]]; flying: boolean; taker: string; pick: number };
/** five to start with, then one more for each round of sudden death */
const spots = (k: PenView["kicks"]) => Math.max(5, k[0].length, k[1].length);
export function PenHud({
  view,
  names,
  meters,
  touch,
  onHold,
  onPick,
}: {
  view: PenView;
  names: [string, string];
  meters: RefObject<HTMLDivElement | null>;
  touch: boolean;
  onHold: (on: boolean) => void;
  /** -1 left, 0 stay, 1 right, as you look at it */
  onPick: (to: number) => void;
}) {
  const { side, kicks, flying, taker, pick } = view;
  return (
    <div className="pen">
      <ol className="pen-dots">
        {names.map((n, s) => (
          <li key={s} className={s === side ? "now" : ""}>
            <span>{n}</span>
            {Array.from({ length: spots(kicks) }, (_, i) => (
              <i key={i} className={kicks[s][i] === undefined ? "" : kicks[s][i] ? "in" : "out"} />
            )).slice(-6)}
            <b className="pen-sr">{kicks[s].filter(Boolean).length} scored</b>
          </li>
        ))}
      </ol>
      <p className={`pen-who ${flying ? "pen-sr" : ""}`} role="status">
        <b>{taker}</b> {side ? "is up. Watch the run-up and pick a side" : "to take it"}
      </p>
      {!flying && !side && (
        <>
          <div className="pm3-meter" ref={meters} aria-hidden="true">
            <i className="goal" />
            <div>
              <u />
              <em style={{ left: `${GOLD[0] * 100}%`, right: `${100 - GOLD[1] * 100}%` }} />
            </div>
          </div>
          <button
            className="pen-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              onHold(true);
            }}
            onPointerUp={() => onHold(false)}
            onPointerCancel={() => onHold(false)}
          >
            Hold to shoot
            <small>{touch ? "" : "or hold Space. "}Let go in the gold</small>
          </button>
        </>
      )}
      {side === 1 && !flying && (
        <div className="pen-dive" role="group" aria-label="Which way to dive">
          {["Left", "Stay", "Right"].map((t, i) => (
            <button
              key={t}
              aria-pressed={pick === i - 1}
              onPointerDown={() => onPick(i - 1)}
              onClick={() => onPick(i - 1)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
