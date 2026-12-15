/* Which cards have real player art. Cards without it stay in the catalog (owned ones still work) but are never dealt:
   no packs, auctions, AI teams or quiz picks. They come back by themselves once their photo lands in the data files. */
import { CATALOG, type Card } from "./catalog";
import CUTS from "../data/cutouts.json";
import NO_PHOTO from "../data/noPhoto.json";
import PHOTOS from "../data/photos.json";
import PRIME_PHOTOS from "../data/primePhotos.json";

/** Same slug as scripts/cutouts (python): accents stripped, other non-ASCII dropped, dashes. */
export const slug = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const PEAK_TIERS = new Set(["goat", "prime", "icon"]);
export const CUT = new Set(CUTS as string[]);
export const NO_PHOTO_SET = new Set(NO_PHOTO as string[]);
export function hasArt(c: Card): boolean {
  const s = slug(c.name), peak = PEAK_TIERS.has(c.tier);
  if (CUT.has(s) || s === "neymar" || (peak && (CUT.has(`p-${s}`) || CUT.has(`c-${s}`)))) return true;
  return !NO_PHOTO_SET.has(s) && !!((PHOTOS as Record<string, unknown>)[c.name] || (peak && (PRIME_PHOTOS as Record<string, unknown>)[c.name]));
}
/** Every card the game may deal. */
export const DEALT = CATALOG.all.filter(hasArt);
