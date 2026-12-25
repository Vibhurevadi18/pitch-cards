/* Game state: one Zustand store, persisted to localStorage. */
import { resale } from "./engine/ratings";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CATALOG, getCard, type Card } from "./engine/catalog";
import { PACKS, openPack, isWalkout } from "./engine/packs";
import { uid } from "./engine/rng";
import { OBJECTIVES, SBCS, XP_FOR, levelOf, levelReward, type Counter } from "./engine/progress";
import type { GroundId } from "./engine/rivals";
import { prizeFor, type Team } from "./engine/xi";
import { getManager } from "./data/managers";

export interface Owned {
  uid: string;
  cardId: string;
  isNew?: boolean;
}
type Reward = { kind: "pack"; pack: string } | { kind: "coins"; n: number };
export interface ActiveObj {
  t: number;
  base: number;
}
export interface Profile {
  name: string;
  club: string;
  badge: string;
  /** Favourite manager (id in data/managers.ts). Cosmetic only. */
  fav?: string;
}

interface State {
  coins: number;
  club: Owned[];
  sincePull: number;
  freePacks: string[];
  sound: boolean;
  commentary: boolean; // the match commentator; `sound` off mutes him too
  stats: {
    runs: number;
    cups: number;
    bestRound: number;
    matches: number;
    wins: number;
    goals: number;
    packs: number;
    best: number;
  };
  xp: number;
  counts: Record<Counter, number>;
  objectives: ActiveObj[];
  objCursor: number;
  profile: Profile;
  quizDone: string[]; // players already solved in the Crest Quiz: each pays coins once
  managers: string[]; // hired managers (ids)
  xi: Team;
  xiStreak: number;
  xiBest: number; // My XI: the remembered line-up and the win streak
  // a match whose result is known but not yet shown: paid when its result screen shows (or you leave), once per id
  xiPending: { id: string; won: boolean; online: boolean } | null;
  xiLast: string;
  aucStreak: number; // auctions won in a row, and the best run
  aucBest: number;
  luckyStreak: number; // lucky draw matches won in a row: its own run, so quick games never feed the auction's bonus
  luckyBest: number;
  ground: GroundId | ""; // where you play your matches; "" is the rival's own ground
  sky: "day" | "night" | ""; // "" is whatever that ground comes with
  snowDay: string; // the last day (UTC) whose Snow Goals paid out
}
interface Actions {
  buyPack: (
    id: string,
    free?: boolean,
  ) => { cards: Card[]; pity: boolean; dupes: Set<string>; msgs: string[] } | string;
  grant: (r: Reward) => string;
  sell: (uids: string[]) => number;
  /** Hire a manager and put them in charge of your XI. False if you can't afford it. */
  hire: (id: string) => boolean;
  set: (p: Partial<State>) => void;
  /** Add to counters, award XP (and level-up packs). Returns messages to toast. */
  progress: (d: Partial<Record<Counter, number>>) => string[];
  claim: (i: number) => string;
  submitSbc: (id: string, uids: string[]) => string[];
  /** A My XI match kicked off: remember its outcome (settling any earlier one first). Same id twice is ignored. */
  xiStart: (id: string, won: boolean, online: boolean) => void;
  /** Pay out the pending My XI match. Returns the coins paid (0 if nothing was pending). */
  xiSettle: () => number;
}

export const initial = (): State => ({
  coins: 15000,
  club: [],
  sincePull: 0,
  freePacks: ["gold"],
  sound: true,
  commentary: true,
  stats: { runs: 0, cups: 0, bestRound: -1, matches: 0, wins: 0, goals: 0, packs: 0, best: 0 },
  xp: 0,
  counts: { packs: 0, walkouts: 0, auctions: 0, auctionWins: 0, sbcs: 0 },
  objectives: [0, 1, 2, 3].map((t) => ({ t, base: 0 })),
  objCursor: 4,
  profile: { name: "", club: "", badge: "⚽" },
  quizDone: [],
  managers: [],
  xi: {},
  xiStreak: 0,
  xiBest: 0,
  xiPending: null,
  xiLast: "",
  aucStreak: 0,
  aucBest: 0,
  luckyStreak: 0,
  luckyBest: 0,
  ground: "",
  sky: "",
  snowDay: "",
});

export const STORE_VERSION = 5;
const PERSISTED = [
  "coins",
  "club",
  "sincePull",
  "freePacks",
  "sound",
  "commentary",
  "stats",
  "xp",
  "counts",
  "objectives",
  "objCursor",
  "profile",
  "quizDone",
  "managers",
  "xi",
  "xiStreak",
  "xiBest",
  "xiPending",
  "xiLast",
  "aucStreak",
  "aucBest",
  "luckyStreak",
  "luckyBest",
  "ground",
  "sky",
  "snowDay",
] as const;
/** The fields that are saved (locally and to the cloud). */
export const persistedOf = (s: State & Actions) =>
  Object.fromEntries(PERSISTED.map((k) => [k, s[k]])) as Pick<State, (typeof PERSISTED)[number]>;
/** Bring a save from an older store version up to date (also used for cloud saves). */
export const migrateSave = (old: unknown, v: number): State => {
  const o = old as Partial<State>,
    fresh = initial();
  return {
    ...fresh,
    ...o,
    counts: { ...fresh.counts, ...o.counts },
    ...(v < 5 ? { objectives: fresh.objectives, objCursor: fresh.objCursor } : {}),
  } as State;
};

export const useGame = create<State & Actions>()(
  persist(
    (set, get) => ({
      ...initial(),
      buyPack: (id, free = false) => {
        const def = PACKS.find((p) => p.id === id)!;
        const s = get();
        const fi = s.freePacks.indexOf(id);
        if (free && fi < 0) return "No free pack";
        if (!free && s.coins < def.cost) return "Not enough coins";
        const freePacks = free ? s.freePacks.filter((_, i) => i !== fi) : s.freePacks;
        const cost = free ? 0 : def.cost;
        const { cards, pity } = openPack(def, s.sincePull);
        const owned = new Set(s.club.map((o) => o.cardId));
        const dupes = new Set<string>();
        const add: Owned[] = [];
        let refund = 0;
        for (const c of cards) {
          if (owned.has(c.id)) {
            dupes.add(c.id);
            refund += resale(c.price);
            continue;
          }
          owned.add(c.id);
          add.push({ uid: uid(), cardId: c.id, isNew: true });
        }
        set({
          freePacks,
          coins: s.coins - cost + refund,
          club: [...s.club, ...add],
          sincePull: cards.some(isWalkout) ? 0 : s.sincePull + 1,
          stats: { ...s.stats, packs: s.stats.packs + 1, best: Math.max(s.stats.best, cards[0].overall) },
        });
        const msgs = get().progress({ packs: 1, walkouts: cards.filter(isWalkout).length });
        return { cards, pity, dupes, msgs };
      },
      grant: (r) => {
        const s = get();
        if (r.kind === "coins") {
          set({ coins: s.coins + r.n });
          return `+${r.n.toLocaleString()} coins`;
        }
        const def = PACKS.find((p) => p.id === r.pack)!;
        set({ freePacks: [...s.freePacks, r.pack] });
        return `Free ${def.name}`;
      },
      sell: (uids) => {
        const s = get(),
          kill = new Set(uids),
          coins = sellValue(s.club.filter((o) => kill.has(o.uid)).map((o) => getCard(o.cardId)));
        set({ coins: s.coins + coins, club: s.club.filter((o) => !kill.has(o.uid)) });
        return coins;
      },
      hire: (id) => {
        const s = get(),
          m = getManager(id);
        if (!m) return false;
        const owned = s.managers.includes(id);
        if (!owned && s.coins < m.price) return false;
        set({
          xi: { ...s.xi, mgr: id },
          ...(owned ? {} : { coins: s.coins - m.price, managers: [...s.managers, id] }),
        });
        return true;
      },
      set: (p) => set(p),
      progress: (d) => {
        const s = get();
        const counts = { ...s.counts };
        let xp = s.xp;
        const msgs: string[] = [];
        for (const [k, v] of Object.entries(d) as [Counter, number][]) {
          if (!v) continue;
          counts[k] += v;
          xp += XP_FOR[k] * v;
        }
        const before = levelOf(s.xp).level,
          after = levelOf(xp).level;
        const freePacks = [...s.freePacks];
        for (let L = before + 1; L <= after; L++) {
          const r = levelReward(L);
          if (r.kind === "pack") freePacks.push(r.pack);
          msgs.push(`Level ${L}! Free ${PACKS.find((p) => r.kind === "pack" && p.id === r.pack)?.name ?? "reward"}`);
        }
        for (const o of s.objectives) {
          const def = OBJECTIVES[o.t % OBJECTIVES.length];
          const was = s.counts[def.key] - o.base,
            now = counts[def.key] - o.base;
          if (was < def.n && now >= def.n) msgs.push(`Objective done: ${def.label}`);
        }
        set({ counts, xp, freePacks });
        return msgs;
      },
      claim: (i) => {
        const s = get();
        const o = s.objectives[i];
        if (!o) return "";
        const def = OBJECTIVES[o.t % OBJECTIVES.length];
        if (s.counts[def.key] - o.base < def.n) return "Not done yet";
        const msg = get().grant(def.reward);
        const t = s.objCursor;
        const nd = OBJECTIVES[t % OBJECTIVES.length];
        set({
          objectives: s.objectives.map((x, j) => (j === i ? { t, base: get().counts[nd.key] } : x)),
          objCursor: t + 1,
        });
        return msg;
      },
      submitSbc: (id, uids) => {
        const def = SBCS.find((x) => x.id === id);
        if (!def) return [];
        const s = get();
        const kill = new Set(uids);
        set({ club: s.club.filter((o) => !kill.has(o.uid)) });
        const msg = get().grant({ kind: "pack", pack: def.reward });
        return [`SBC complete! ${msg}`, ...get().progress({ sbcs: 1 })];
      },
      xiStart: (id, won, online) => {
        const s = get();
        if (s.xiLast === id || s.xiPending?.id === id) return;
        get().xiSettle();
        set({ xiPending: { id, won, online } });
      },
      xiSettle: () => {
        const s = get(),
          p = s.xiPending;
        if (!p) return 0;
        const n = prizeFor(p.online, p.won),
          streak = p.won ? s.xiStreak + 1 : 0;
        set({
          coins: s.coins + n,
          xiStreak: streak,
          xiBest: Math.max(s.xiBest, streak),
          xiPending: null,
          xiLast: p.id,
        });
        return n;
      },
    }),
    {
      name: "pitch-cards-v2",
      version: STORE_VERSION,
      partialize: persistedOf,
      // keep coins, cards and XP; v5 dropped the Draft Cup, so its objectives are replaced with fresh ones
      migrate: (o, v) => migrateSave(o, v) as State & Actions,
    },
  ),
);

// two tabs share one save: take over what the other one wrote, or this one's next change would undo it
globalThis.addEventListener?.("storage", (e) => {
  if (e.key === useGame.persist.getOptions().name) void useGame.persist.rehydrate();
});

export const cardOf = (id: string) => getCard(id) ?? CATALOG.base[0];

/** Coins you get for selling these cards. */
export const sellValue = (cards: (Card | undefined)[]) => cards.reduce((n, c) => n + resale(c?.price ?? 0), 0);
const PEAK = new Set<string>(["goat", "prime", "icon", "flashback"]);
/** Spare versions of a player: the best prime-era card and the best current card stay, the rest can be sold. */
export function extraCopies(club: Owned[], card: (id: string) => Card = cardOf) {
  const seen = new Set<string>();
  return club
    .map((o) => ({ o, c: card(o.cardId) }))
    .sort((a, b) => b.c.overall - a.c.overall)
    .filter(({ c }) => {
      const k = `${c.name}|${PEAK.has(c.tier)}`;
      return seen.has(k) || !seen.add(k);
    })
    .map((x) => x.o.uid);
}
