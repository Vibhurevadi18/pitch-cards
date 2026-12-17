/* Managers: the list to hire from, shown in My XI and in the Collection. */
import { getCard } from "../engine/catalog";
import { MANAGERS } from "../data/managers";
import { useGame } from "../store";
import { Flag } from "./CardView";
import { Coin, sfx } from "./kit";
import { usePhoto } from "./photos";

const pct = (n: number) => `${Math.round(n * 100)}%`;
export function MgrFace({ name }: { name: string }) {
  const url = usePhoto(name);
  return url ? (
    <img className="mgr-face" src={url} alt="" loading="lazy" referrerPolicy="no-referrer" />
  ) : (
    <span className="mgr-face" aria-hidden="true">
      {name
        .split(" ")
        .map((w) => w[0])
        .join("")}
    </span>
  );
}
export function ManagerList({ onPick }: { onPick?: () => void }) {
  const coins = useGame((s) => s.coins),
    hired = useGame((s) => s.managers),
    xi = useGame((s) => s.xi);
  const nations = Object.entries(xi)
    .filter(([k]) => k !== "mgr")
    .map(([, id]) => getCard(id)?.nation);
  return (
    <div className="mgr-list">
      {MANAGERS.map((x) => {
        const own = hired.includes(x.id),
          on = xi.mgr === x.id,
          links = nations.filter((n) => n === x.nation).length;
        return (
          <button
            key={x.id}
            className={`mgr-card ${on ? "on" : ""}`}
            disabled={!own && coins < x.price}
            onClick={() => {
              if (useGame.getState().hire(x.id)) {
                sfx(own ? "flip" : "coin");
                onPick?.();
              }
            }}
          >
            <MgrFace name={x.name} />
            <b>{x.name}</b>
            <small>
              <Flag nation={x.nation} className="mgr-flag" /> {x.style}
            </small>
            <span>
              Attack <b>+{pct(x.atk)}</b> · Defence <b>+{pct(x.def)}</b>
            </span>
            <small>
              {links} {x.nation} player{links === 1 ? "" : "s"} in your XI
            </small>
            <em>
              {on ? (
                "In charge"
              ) : own ? (
                "Put in charge"
              ) : (
                <>
                  <Coin /> {x.price.toLocaleString()}
                </>
              )}
            </em>
          </button>
        );
      })}
    </div>
  );
}
