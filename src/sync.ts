/* Which save wins when a logged-in player's local and cloud saves meet. Pure, so it is easy to test. */
export interface SaveMeta {
  at: number; // ms timestamp of the last change; 0 = never changed
  hasProgress: boolean;
}
export type Pick = "upload" | "download" | "none";

/** local: this device's save. cloud: the cloud row, or null if the user has none yet.
 *  foreign: the local save last belonged to a different account (or nobody who ever synced). */
export function pickSave(local: SaveMeta, cloud: SaveMeta | null, foreign = false): Pick {
  if (!cloud) return local.hasProgress ? "upload" : "none"; // first login: migrate the existing local save once
  if (!cloud.hasProgress) return local.hasProgress ? "upload" : "none"; // never replace real progress with an empty row
  if (!local.hasProgress || local.at === 0) return "download";
  if (foreign) return "download";
  return cloud.at > local.at ? "download" : "upload";
}
