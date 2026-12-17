/* Player art lookups. Every card is dealt; one without a good photo shows the back of the player's shirt until its photo lands. */
import { CATALOG } from "./catalog";
import CUTS from "../data/cutouts.json";
import NO_PHOTO from "../data/noPhoto.json";

/** Same slug as scripts/cutouts (python): accents stripped, other non-ASCII dropped, dashes. */
export const slug = (n: string) =>
  n
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x00-\x7f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const PEAK_TIERS = new Set(["goat", "prime", "icon"]);
export const CUT = new Set(CUTS as string[]);
export const NO_PHOTO_SET = new Set(NO_PHOTO as string[]);
/** Every card the game may deal. */
export const DEALT = CATALOG.all;
