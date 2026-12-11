/* Game state: one Zustand store, persisted to localStorage. */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CATALOG, getCard, type Card } from "./engine/catalog";
import { PACKS, openPack, isWalkout } from "./engine/packs";
import { uid } from "./engine/rng";
import { OBJECTIVES, SBCS, XP_FOR, levelOf, levelReward, type Counter } from "./engine/progress";

export interface Owned { uid: string; cardId: string; isNew?: boolean }
export interface MatchResult { rival: string; gf: number; ga: number; pens?: [number, number]; won: boolean }
export interface Run {
  stage: "formation" | "captain" | "draft" | "cup" | "sign" | "over";
  formations: string[]; formation?: string;
  captainOpts?: { cardId: string; slot: string }[];
  captainSlot?: string;
  team: Record<string, string>;                   // slot → card id
  draftOpts: Record<string, string[]>;            // slot → 5 card ids (locked once rolled)
  round: number; results: MatchResult[];
  rival?: { name: string; formation: string; team: Record<string, string> };
  signOpts?: { slot: string; cardId: string }[];
  coinsWon: number; champion?: boolean;
  rerolls?: number;                               // draft rerolls left
  mystery?: Record<string, string>;               // slot → face-down mystery card id
  revealed?: string[];                            // mystery slots already flipped
  ticket?: "coins" | "token";
}
type Reward = { kind: "pack"; pack: string } | { kind: "coins"; n: number };
export interface ActiveObj { t: number; base: number }

interface State {
  coins: number; tokens: number; club: Owned[]; sincePull: number; freePacks: string[]; sound: boolean; run: Run | null;
  stats: { runs: number; cups: number; bestRound: number; matches: number; wins: number; goals: number; packs: number; best: number };
  xp: number; counts: Record<Counter, number>; objectives: ActiveObj[]; objCursor: number;
}
interface Actions {
  buyPack: (id: string, free?: boolean) => { cards: Card[]; pity: boolean; dupes: Set<string>; msgs: string[] } | string;
  grant: (r: Reward) => string;
  sell: (uids: string[]) => number;
  setRun: (r: Run | null) => void;
  patchRun: (p: Partial<Run>) => void;
  recordMatch: (m: MatchResult, coins: number) => void;
  set: (p: Partial<State>) => void;
  /** Add to counters, award XP (and level-up packs). Returns messages to toast. */
  progress: (d: Partial<Record<Counter, number>>) => string[];
  claim: (i: number) => string;
  submitSbc: (id: string, uids: string[]) => string[];
}

const initial = (): State => ({
  coins: 15000, tokens: 1, club: [], sincePull: 0, freePacks: ["gold"], sound: true, run: null,
  stats: { runs: 0, cups: 0, bestRound: -1, matches: 0, wins: 0, goals: 0, packs: 0, best: 0 },
  xp: 0, counts: { packs: 0, walkouts: 0, cupWins: 0, cups: 0, goals: 0, auctionWins: 0, sbcs: 0 },
  objectives: [0, 1, 2, 3].map((t) => ({ t, base: 0 })), objCursor: 4,
});

export const useGame = create<State & Actions>()(persist((set, get) => ({
  ...initial(),
  buyPack: (id, free = false) => {
    const def = PACKS.find((p) => p.id === id)!; const s = get();
    const fi = s.freePacks.indexOf(id);
    if (free && fi < 0) return "No free pack";
    if (!free && s.coins < def.cost) return "Not enough coins";
    const freePacks = free ? s.freePacks.filter((_, i) => i !== fi) : s.freePacks;
    const cost = free ? 0 : def.cost;
    const { cards, pity } = openPack(def, s.sincePull);
    const owned = new Set(s.club.map((o) => o.cardId));
    const dupes = new Set<string>(); const add: Owned[] = []; let refund = 0;
    for (const c of cards) {
      if (owned.has(c.id)) { dupes.add(c.id); refund += Math.round(c.price * 0.4); continue; }
      owned.add(c.id); add.push({ uid: uid(), cardId: c.id, isNew: true });
    }
    set({ freePacks, coins: s.coins - cost + refund, club: [...s.club, ...add], sincePull: cards.some(isWalkout) ? 0 : s.sincePull + 1,
      stats: { ...s.stats, packs: s.stats.packs + 1, best: Math.max(s.stats.best, cards[0].overall) } });
    const msgs = get().progress({ packs: 1, walkouts: cards.filter(isWalkout).length });
    return { cards, pity, dupes, msgs };
  },
  grant: (r) => {
    const s = get();
    if (r.kind === "coins") { set({ coins: s.coins + r.n }); return `+${r.n.toLocaleString()} coins`; }
    const def = PACKS.find((p) => p.id === r.pack)!; set({ freePacks: [...s.freePacks, r.pack] });
    return `Free ${def.name}`;
  },
  sell: (uids) => {
    const s = get(); const kill = new Set(uids); let coins = 0;
    for (const o of s.club) if (kill.has(o.uid)) coins += Math.round((getCard(o.cardId)?.price ?? 0) * 0.35);
    set({ coins: s.coins + coins, club: s.club.filter((o) => !kill.has(o.uid)) });
    return coins;
  },
  setRun: (run) => set((s) => ({ run, stats: run && run.stage === "formation" ? { ...s.stats, runs: s.stats.runs + 1 } : s.stats })),
  patchRun: (p) => set((s) => ({ run: s.run ? { ...s.run, ...p } : s.run })),
  recordMatch: (m, coins) => set((s) => ({
    coins: s.coins + coins,
    stats: { ...s.stats, matches: s.stats.matches + 1, wins: s.stats.wins + (m.won ? 1 : 0), goals: s.stats.goals + m.gf },
    run: s.run ? { ...s.run, results: [...s.run.results, m], coinsWon: s.run.coinsWon + coins } : s.run,
  })),
  set: (p) => set(p),
  progress: (d) => {
    const s = get(); const counts = { ...s.counts }; let xp = s.xp; const msgs: string[] = [];
    for (const [k, v] of Object.entries(d) as [Counter, number][]) { if (!v) continue; counts[k] += v; xp += XP_FOR[k] * v; }
    const before = levelOf(s.xp).level, after = levelOf(xp).level;
    const freePacks = [...s.freePacks];
    for (let L = before + 1; L <= after; L++) {
      const r = levelReward(L); if (r.kind === "pack") freePacks.push(r.pack);
      msgs.push(`⬆ Level ${L}! Free ${PACKS.find((p) => r.kind === "pack" && p.id === r.pack)?.name ?? "reward"}`);
    }
    for (const o of s.objectives) { const def = OBJECTIVES[o.t % OBJECTIVES.length]; const was = s.counts[def.key] - o.base, now = counts[def.key] - o.base; if (was < def.n && now >= def.n) msgs.push(`✅ Objective done: ${def.label}`); }
    set({ counts, xp, freePacks });
    return msgs;
  },
  claim: (i) => {
    const s = get(); const o = s.objectives[i]; if (!o) return "";
    const def = OBJECTIVES[o.t % OBJECTIVES.length];
    if (s.counts[def.key] - o.base < def.n) return "Not done yet";
    const msg = get().grant(def.reward);
    const t = s.objCursor; const nd = OBJECTIVES[t % OBJECTIVES.length];
    set({ objectives: s.objectives.map((x, j) => (j === i ? { t, base: get().counts[nd.key] } : x)), objCursor: t + 1 });
    return msg;
  },
  submitSbc: (id, uids) => {
    const def = SBCS.find((x) => x.id === id); if (!def) return [];
    const s = get(); const kill = new Set(uids);
    set({ club: s.club.filter((o) => !kill.has(o.uid)) });
    const msg = get().grant({ kind: "pack", pack: def.reward });
    return [`SBC complete! ${msg}`, ...get().progress({ sbcs: 1 })];
  },
}), {
  name: "pitch-cards-v2", version: 4,
  partialize: ({ coins, tokens, club, sincePull, freePacks, sound, run, stats, xp, counts, objectives, objCursor }) => ({ coins, tokens, club, sincePull, freePacks, sound, run, stats, xp, counts, objectives, objCursor }),
  // v2 saves: keep everything, add progression
  migrate: (old, v) => { const o = old as Partial<State>; return (v < 4 ? { ...initial(), ...o, run: null } : o) as State; },
}));

export const cardOf = (id: string) => getCard(id) ?? CATALOG.base[0];
