/* Which save wins when a logged-in player's local and cloud saves meet. Pure, so it is easy to test.
   The cloud row has a server-side revision; the device remembers which revision its save is based on. */
export interface LocalMeta {
  hasProgress: boolean;
  dirty: boolean; // changed since it last matched the cloud
  baseRev: number; // cloud revision this device's save is based on (0 = never synced)
  owner: "same" | "guest" | "other"; // whose cloud save this device last synced with: this account, nobody, another account
}
export interface CloudMeta {
  rev: number;
  hasProgress: boolean;
}
/** ask = both sides have progress that differ: the player chooses (the loser is backed up first). */
export type Pick = "upload" | "download" | "none" | "ask";

export function pickSave(local: LocalMeta, cloud: CloudMeta | null): Pick {
  if (!cloud?.hasProgress) {
    if (!local.hasProgress) return "none";
    // first login with a guest club: migrate it once; a club left by another account is never pushed silently
    return local.owner === "other" ? "ask" : "upload";
  }
  if (!local.hasProgress) return "download";
  if (local.owner !== "same") return "ask";
  if (cloud.rev === local.baseRev) return local.dirty ? "upload" : "none";
  return local.dirty ? "ask" : "download"; // cloud moved on: take it unless we also changed
}
