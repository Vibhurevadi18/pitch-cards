/* The owner's browser always has every dealt player, every manager and a full wallet, including ones added in later updates.
   Opened once through a private link (#owner=<key>); only the key's SHA-256 is in the code, so the link can't be read from it. */
import { useGame } from "./store";
import { DEALT } from "./engine/art";
import { MANAGERS } from "./data/managers";

const COINS = 999_000_000;
const KEY = "tw-owner", GIVEN = "tw-given", HASH = "2ffbf5f6e1486c4cfbe381cdf63d8c47a3370767c6bebea43570873c4792cb89";
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Adds what is missing; never touches what is already there. Cards given before and then sold stay sold,
    unless `all` (opening the private link again) asks for the full set. */
export function grantAll(all = true) {
  let given = new Set<string>(); try { if (!all) given = new Set(JSON.parse(localStorage.getItem(GIVEN) ?? "[]")); } catch { /* unreadable: give everything */ }
  const s = useGame.getState(), have = new Set(s.club.map((o) => o.cardId)), cards = DEALT.filter((c) => !have.has(c.id) && !given.has(c.id)), mgrs = MANAGERS.map((m) => m.id).filter((id) => !s.managers.includes(id));
  if (s.coins < COINS) useGame.setState({ coins: COINS });   // topped up on every load
  if (cards.length || mgrs.length) useGame.setState({ club: [...s.club, ...cards.map((c) => ({ uid: `own-${c.id}`, cardId: c.id }))], managers: [...s.managers, ...mgrs] });
  if (typeof localStorage !== "undefined") localStorage.setItem(GIVEN, JSON.stringify(DEALT.map((c) => c.id)));
}
export async function owner() {
  const local = location.hash === "#giveall" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // local preview
  const link = location.hash.startsWith("#owner=") ? location.hash.slice(7) : "";
  if (local || link) history.replaceState(null, "", location.pathname);
  if (local) { grantAll(); return; }
  const key = link || localStorage.getItem(KEY); if (!key) return;
  if (await sha(key) !== HASH) return;
  localStorage.setItem(KEY, key); grantAll(!!link);
}
