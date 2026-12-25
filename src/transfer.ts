/* The game moved pitch-cards.vercel.app -> deadlineday.vercel.app -> transferwindowfc.vercel.app, and browsers
   keep saves per site. An old address hands its save over in the URL hash; the new one merges it in.
   Imported first in main.tsx so it runs before the store loads the save. */
const KEY = "pitch-cards-v2",
  NEW = "transferwindowfc.vercel.app",
  OLD = ["pitch-cards.vercel.app", "deadlineday.vercel.app"];

/** Only the old addresses may hand a save over: anyone can write an #import= link that spoils or fakes one. */
export const fromOldSite = (referrer: string) => OLD.some((h) => referrer.startsWith(`https://${h}/`));

if (OLD.includes(location.hostname)) {
  const raw = localStorage.getItem(KEY);
  // keep an invite link's #join=CODE; otherwise carry the save
  const join = location.hash.startsWith("#join=") ? location.hash : "";
  location.replace(`https://${NEW}/${join || (raw ? `#import=${encodeURIComponent(raw)}` : "")}`);
} else if (location.hash.startsWith("#import=")) {
  try {
    if (fromOldSite(document.referrer)) mergeSave(decodeURIComponent(location.hash.slice(8)));
  } catch {
    /* bad link: keep the current save */
  }
  history.replaceState(null, "", location.pathname);
}

type Save = {
  state: { club?: { uid: string }[]; coins?: number; xp?: number; [k: string]: unknown };
  version?: number;
};
/** Old save wins, plus any cards earned here since; coins and XP take the higher value. */
export function mergeSave(raw: string, store: Pick<Storage, "getItem" | "setItem"> = localStorage) {
  const old = JSON.parse(raw) as Save;
  if (!old?.state || !Array.isArray(old.state.club)) return;
  const curRaw = store.getItem(KEY);
  const cur = curRaw ? (JSON.parse(curRaw) as Save) : null;
  if (cur?.state) {
    const have = new Set(old.state.club.map((c) => c.uid));
    old.state.club = [...old.state.club, ...(cur.state.club ?? []).filter((c) => !have.has(c.uid))];
    old.state.coins = Math.max(old.state.coins ?? 0, cur.state.coins ?? 0);
    old.state.xp = Math.max(old.state.xp ?? 0, cur.state.xp ?? 0);
  }
  store.setItem(KEY, JSON.stringify(old));
}
