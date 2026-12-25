/* Where you play: the rival's own ground or a famous one, by day or by night. */
import { darkAt, GROUNDS, LEGENDS, rivalFor, type GroundId } from "../engine/rivals";
import { useGame } from "../store";
import "./grounds.css";

/** The ground and the light the next match is played in. */
export function useGround(streak: number) {
  const pick = useGame((g) => g.ground),
    sky = useGame((g) => g.sky),
    ground: GroundId = pick && pick in GROUNDS ? pick : rivalFor(streak).venue;
  return { ground, night: sky ? sky === "night" : darkAt(ground), away: ground !== rivalFor(streak).venue };
}
export function Grounds({ streak }: { streak: number }) {
  const { ground, night, away } = useGround(streak),
    set = useGame((g) => g.set),
    own = rivalFor(streak).venue;
  return (
    <div className="gr">
      <label>
        <span>Stadium</span>
        <select value={away ? ground : ""} onChange={(e) => set({ ground: e.target.value as GroundId | "" })}>
          <option value="">{GROUNDS[own]} (rival's home)</option>
          <optgroup label="Legendary">
            {Object.entries(LEGENDS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      <div role="group" aria-label="Time of day">
        {(["day", "night"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={night === (s === "night")} onClick={() => set({ sky: s })}>
            {s === "day" ? "Day" : "Night"}
          </button>
        ))}
      </div>
    </div>
  );
}
