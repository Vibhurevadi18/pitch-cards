/* One word for what a player does best, printed on the card. */
import type { Card } from "./catalog";
import type { AttrKey } from "./ratings";

const MOVE: Partial<Record<AttrKey, string>> = {
  acceleration: "BURST",
  sprintSpeed: "JET",
  finishing: "SNIPER",
  shotPower: "ROCKET",
  longShots: "THUNDER",
  volleys: "VOLLEY",
  attackingPositioning: "GHOST",
  shortPassing: "TEMPO",
  longPassing: "PINPOINT",
  vision: "RADAR",
  crossing: "WHIP",
  curve: "CURL",
  fkAccuracy: "TOP BIN",
  dribbling: "SILK",
  ballControl: "GLUE",
  agility: "TWIST",
  balance: "SWERVE",
  composure: "ICE",
  interceptions: "THIEF",
  defensiveAwareness: "WALL",
  standingTackle: "CRUNCH",
  slidingTackle: "SCYTHE",
  heading: "HAMMER",
  strength: "TANK",
  stamina: "ENGINE",
  aggression: "BEAST",
  jumping: "SPRING",
  gkDiving: "CAT",
  gkHandling: "GLOVES",
  gkReflexes: "REFLEX",
  gkPositioning: "SHUTTER",
  gkKicking: "CANNON",
};

/** Best attribute that has a word; keepers only count keeper skills. Ties go to the first one listed. */
export function moveOf(card: Pick<Card, "attrs" | "positions">): string {
  const gk = card.positions[0] === "GK";
  let best = gk ? "SHUTTER" : "TEMPO",
    top = -1;
  for (const k of Object.keys(MOVE) as AttrKey[])
    if (k.startsWith("gk") === gk && card.attrs[k] > top) {
      top = card.attrs[k];
      best = MOVE[k]!;
    }
  return best;
}
