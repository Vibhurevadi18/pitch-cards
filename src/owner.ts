/* The owner's browser always has every dealt player, every manager and a full wallet, including ones added in later updates.
   Opened once through a private link (#owner=<key>); only the key's SHA-256 is in the code, so the link can't be read from it. */
import { useGame } from "./store";
import { DEALT } from "./engine/art";
import { MANAGERS } from "./data/managers";

const COINS = 999_000_000;
export const OWNER_KEY = "tw-owner"; // forgotten on log out, so a shared device does not stay the owner
const HASH = "2ffbf5f6e1486c4cfbe381cdf63d8c47a3370767c6bebea43570873c4792cb89";
const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Adds what is missing, sold cards included; never touches what is already there. */
export function grantAll() {
  const s = useGame.getState(),
    have = new Set(s.club.map((o) => o.cardId)),
    cards = DEALT.filter((c) => !have.has(c.id)),
    mgrs = MANAGERS.map((m) => m.id).filter((id) => !s.managers.includes(id));
  if (s.coins < COINS) useGame.setState({ coins: COINS }); // topped up on every load
  if (cards.length || mgrs.length)
    useGame.setState({
      club: [...s.club, ...cards.map((c) => ({ uid: `own-${c.id}`, cardId: c.id }))],
      managers: [...s.managers, ...mgrs],
    });
}
// The dev's Google account; only its SHA-256 is here so the address isn't in the bundle.
const EMAIL_HASH = "330efceff05b6808b5b41cca361f5ec77ee266bb8d84c69f87eb381fd6df59be";
/** Called after a login has synced: the dev account gets everything on any device. */
export async function ownerEmail(email: string | undefined) {
  if (email && (await sha(email.trim().toLowerCase())) === EMAIL_HASH) grantAll();
}
export async function owner() {
  const local = location.hash === "#giveall" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // local preview
  const link = location.hash.startsWith("#owner=") ? location.hash.slice(7) : "";
  if (local || link) history.replaceState(null, "", location.pathname);
  if (local) {
    grantAll();
    return;
  }
  const key = link || localStorage.getItem(OWNER_KEY);
  if (!key) return;
  if ((await sha(key)) !== HASH) return;
  localStorage.setItem(OWNER_KEY, key);
  grantAll();
}
