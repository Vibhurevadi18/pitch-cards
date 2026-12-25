/* Where you play: the rival's own ground or a famous one, by day or by night. */
import { useRef } from "react";
import { darkAt, GROUNDS, LEGENDS, rivalFor, type GroundId } from "../engine/rivals";
import { useGame } from "../store";
import { openModal, sfx } from "./kit";
import "./grounds.css";

/** The ground and the light the next match is played in. */
export function useGround(streak: number) {
  const pick = useGame((g) => g.ground),
    sky = useGame((g) => g.sky),
    ground: GroundId = pick && pick in GROUNDS ? pick : rivalFor(streak).venue;
  return { ground, night: sky ? sky === "night" : darkAt(ground), away: ground !== rivalFor(streak).venue };
}
const shot = (id: GroundId, night: boolean) => `/grounds/${id}-${night ? "night" : "day"}.webp`;

export function Grounds({ streak }: { streak: number }) {
  const { ground, night } = useGround(streak),
    sky = useGame((g) => g.sky),
    set = useGame((g) => g.set),
    own = rivalFor(streak).venue,
    box = useRef<HTMLDialogElement>(null),
    list: GroundId[] = [own, ...(Object.keys(LEGENDS) as GroundId[])];
  return (
    <div className="gr">
      <button
        type="button"
        className="gr-now"
        aria-haspopup="dialog"
        aria-label={`Stadium: ${GROUNDS[ground]}, ${night ? "night" : "day"}. Change`}
        style={{ backgroundImage: `url(${shot(ground, night)})` }}
        onClick={() => {
          sfx("tap");
          openModal(box.current);
        }}
      >
        <b>{GROUNDS[ground]}</b>
        <i>Change</i>
      </button>
      <dialog
        ref={box}
        className="gr-box"
        aria-labelledby="gr-t"
        onClick={(e) => e.target === e.currentTarget && box.current?.close()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="gr-in">
          <header>
            <h2 id="gr-t">Pick your stadium</h2>
            <div role="group" aria-label="Time of day" className="gr-sky">
              {(["day", "night"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={night === (s === "night")}
                  onClick={() => {
                    sfx("tap");
                    set({ sky: s });
                  }}
                >
                  {s === "day" ? "Day" : "Night"}
                </button>
              ))}
            </div>
            <button type="button" className="gr-x" aria-label="Close" onClick={() => box.current?.close()}>
              ✕
            </button>
          </header>
          <div className="gr-all">
            {list.map((id, i) => (
              <button
                key={id}
                type="button"
                className="gr-one"
                aria-pressed={id === ground}
                style={{ "--i": i } as React.CSSProperties}
                onClick={() => {
                  sfx("whistle");
                  set({ ground: id === own ? "" : id });
                  box.current?.close();
                }}
              >
                <img src={shot(id, sky ? night : darkAt(id))} alt="" loading="lazy" width={480} height={270} />
                <b>{GROUNDS[id]}</b>
                {id === own && <i>Rival's home</i>}
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </div>
  );
}
