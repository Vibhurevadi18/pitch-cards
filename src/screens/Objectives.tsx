/* Objectives (claim rewards) and Squad Building Challenges (trade cards for packs). */
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { useGame, cardOf } from "../store";
import { OBJECTIVES, SBCS, autofill, levelOf, levelReward } from "../engine/progress";
import { PACKS } from "../engine/packs";
import { CardView } from "../ui/CardView";
import { Coin, sfx, toast } from "../ui/kit";

const rewardText = (r: { kind: "pack"; pack: string } | { kind: "coins"; n: number }) =>
  r.kind === "coins" ? `${r.n.toLocaleString()} coins` : (PACKS.find((p) => p.id === r.pack)?.name ?? r.pack);

export default function Objectives({ goPacks }: { goPacks: () => void }) {
  const xp = useGame((s) => s.xp),
    counts = useGame((s) => s.counts),
    objectives = useGame((s) => s.objectives),
    claim = useGame((s) => s.claim);
  const club = useGame((s) => s.club),
    submit = useGame((s) => s.submitSbc),
    free = useGame((s) => s.freePacks.length);
  const lv = levelOf(xp);
  const pool = useMemo(() => club.map((o) => ({ uid: o.uid, card: cardOf(o.cardId) })), [club]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="panel levelpanel">
        <div>
          <span className="eyebrow">Season progress</span>
          <h2>Level {lv.level}</h2>
        </div>
        <div className="lvbar">
          <i style={{ width: `${(lv.into / lv.need) * 100}%` }} />
          <span className="num">
            {lv.into} / {lv.need} XP
          </span>
        </div>
        <span className="pill">
          Next reward <b>{rewardText(levelReward(lv.level + 1))}</b>
        </span>
        {free > 0 && (
          <button className="btn go" onClick={goPacks}>
            Open {free} free pack{free > 1 ? "s" : ""}
          </button>
        )}
        <p className="muted small" style={{ gridColumn: "1 / -1", margin: 0 }}>
          XP: pack +20 · walkout +50 · auction match +60 · auction win +150 · SBC +120
        </p>
      </section>

      <section className="panel">
        <h3>Objectives</h3>
        <div className="objs">
          {objectives.map((o, i) => {
            const def = OBJECTIVES[o.t % OBJECTIVES.length];
            const have = Math.min(def.n, counts[def.key] - o.base);
            const done = have >= def.n;
            return (
              <motion.div
                key={o.t}
                className={`obj ${done ? "done" : ""}`}
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
              >
                <b>{def.label}</b>
                <div className="bar">
                  <i style={{ width: `${(have / def.n) * 100}%` }} />
                </div>
                <span className="muted small">
                  {have}/{def.n} · Reward: <b style={{ color: "var(--gold)" }}>{rewardText(def.reward)}</b>
                </span>
                <button
                  className="btn go"
                  disabled={!done}
                  onClick={() => {
                    toast(claim(i));
                    sfx("coin");
                  }}
                >
                  {done ? "Claim" : "In progress"}
                </button>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <div className="sidehead">
          <h3>Squad Building Challenges</h3>
          <span className="muted small">
            Trade cards from your collection for packs. Auto-fill picks your cheapest cards that qualify.
          </span>
        </div>
        <div className="sbcs">
          {SBCS.map((d) => {
            const pick = autofill(d, pool);
            const pack = PACKS.find((p) => p.id === d.reward)!;
            return (
              <article key={d.id} className="sbc" style={{ "--h": pack.hue } as React.CSSProperties}>
                <div>
                  <h2>{d.name}</h2>
                  <p className="muted small">{d.text}</p>
                </div>
                <span className="pill">
                  Reward <b>{pack.name}</b>
                </span>
                {open === d.id && pick && (
                  <div className="sbcpick">
                    {pick.map((p) => (
                      <CardView key={p.uid} card={p.card} size="sm" tilt={false} />
                    ))}
                  </div>
                )}
                {!pick ? (
                  <span className="muted small">You don't have the cards yet. Open packs!</span>
                ) : open === d.id ? (
                  <div className="row">
                    <button
                      className="btn go"
                      onClick={() => {
                        const msgs = submit(
                          d.id,
                          pick.map((p) => p.uid),
                        );
                        msgs.forEach((m, j) => setTimeout(() => toast(m), j * 500));
                        sfx("walkout");
                        setOpen(null);
                      }}
                    >
                      Submit {pick.length} cards
                    </button>
                    <button className="btn" onClick={() => setOpen(null)}>
                      Cancel
                    </button>
                    <span className="muted small">
                      <Coin /> value {pick.reduce((s, p) => s + p.card.price, 0).toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <button className="btn" onClick={() => setOpen(d.id)}>
                    Auto-fill
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
