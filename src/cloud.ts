/* Optional Supabase login + cloud save. Without VITE_SUPABASE_* the game is local-only exactly as before,
   and supabase-js is never even downloaded. */
import { OWNER_KEY, ownerEmail } from "./owner";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { create } from "zustand";
import { initial, migrateSave, persistedOf, STORE_VERSION, useGame } from "./store";
import { pickSave, type Pick } from "./sync";

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
// Google must be switched on in Supabase first, or the button lands players on a raw JSON error.
export const cloudEnabled = !!(url && key) && import.meta.env.VITE_AUTH_GOOGLE === "1";

export type Provider = "google"; // add "apple" | "facebook" here and a button in ui/Account.tsx
type Conflict = { save: Record<string, unknown> | null; rev: number };
export const useAuth = create<{ user: User | null; ready: boolean; error: boolean; conflict: Conflict | null }>(() => ({
  user: null,
  ready: false,
  error: false,
  conflict: null,
}));

let sb: SupabaseClient | null = null;
export const logIn = (provider: Provider) =>
  sb?.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
/** Uploads the last changes, then logs out. Returns false (still logged in) if they could not be saved, unless forced. */
export async function logOut(force = false): Promise<boolean> {
  if (unsaved()) {
    for (let i = 0; i < 20 && unsaved(); i++) {
      if (inflight) await new Promise((r) => setTimeout(r, 250));
      else {
        await flush();
        if (useAuth.getState().error) break;
      }
    }
    if (unsaved() && !force) return false;
    if (unsaved()) backup();
  }
  await sb?.auth.signOut({ scope: "local" }); // the default needs the server, and would log out every other device too
  useGame.setState(initial());
  for (const k of [REV, DIRTY, OWNER, OWNER_KEY]) localStorage.removeItem(k);
  synced = false;
  return true;
}

const REV = "tw-rev", // cloud revision this device's save is based on
  DIRTY = "tw-dirty", // local save changed since it matched the cloud
  OWNER = "tw-synced-uid"; // whose cloud save this device's local save last synced with
const num = (k: string) => Number(localStorage.getItem(k)) || 0;
const dirty = () => localStorage.getItem(DIRTY) === "1";
type Saved = Record<string, unknown> | null;
const some = (x: unknown) => Array.isArray(x) && x.length > 0;
const played = (s: Saved) =>
  !!s && (some(s.club) || some(s.managers) || some(s.quizDone) || (typeof s.xp === "number" && s.xp > 0));
/** A name and team alone are worth saving too. */
const progress = (s: Saved) => played(s) || !!(s?.profile as { name?: string } | undefined)?.name;
const local = () => persistedOf(useGame.getState()) as Record<string, unknown>;
const hasProgress = () => progress(local());
/** The account does not hold this club yet. A club from before the first sync is not marked dirty. */
const unsaved = () => (dirty() || localStorage.getItem(OWNER) !== useAuth.getState().user?.id) && hasProgress();
const json = () => JSON.stringify(persistedOf(useGame.getState()));
const backup = () => localStorage.setItem(`tw-backup-${Date.now()}`, json());

/** Logged out or switched account while a request was on its way: its answer must not touch this device. */
const gone = (user: User) => useAuth.getState().user?.id !== user.id;

let applying = false,
  synced = false, // this session has pulled the cloud save, so pushes are safe
  lastJson = "",
  sent = "",
  first = 0, // when the oldest unsaved change happened (max-wait for the debounce)
  inflight = false,
  again = false,
  timer: ReturnType<typeof setTimeout> | undefined;

function apply(save: Record<string, unknown> | null, rev: number, uid: string) {
  // whatever we replace stays recoverable; a save the account already had needs no copy (they would fill the storage)
  if (unsaved()) backup();
  const { v, ...fields } = (save ?? {}) as Record<string, unknown> & { v?: number };
  applying = true;
  useGame.setState(save ? migrateSave(fields, typeof v === "number" ? v : 1) : initial());
  applying = false;
  lastJson = json();
  localStorage.setItem(REV, String(rev));
  localStorage.setItem(OWNER, uid);
  localStorage.setItem(DIRTY, "0");
  synced = true;
  useAuth.setState({ conflict: null });
}

/** Write the local save. base = cloud revision we are overwriting (0 = no row yet). Returns false if the row moved. */
async function push(user: User, base: number): Promise<boolean> {
  sent = json();
  const save = { v: STORE_VERSION, ...JSON.parse(sent) };
  const q = sb!.from("profiles");
  const r = base
    ? await q.update({ save }).eq("id", user.id).eq("rev", base).select("rev")
    : await q.insert({ id: user.id, save }).select("rev");
  if (r.error) {
    if (r.error.code === "23505") return false; // row appeared meanwhile
    throw r.error;
  }
  if (gone(user)) return true;
  if (!r.data?.length) return false;
  localStorage.setItem(REV, String(r.data[0].rev));
  localStorage.setItem(OWNER, user.id);
  if (json() === sent) localStorage.setItem(DIRTY, "0");
  return true;
}

async function pull(user: User) {
  const { data, error } = await sb!.from("profiles").select("save, rev").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (gone(user)) return;
  const save = (data?.save ?? null) as Record<string, unknown> | null;
  const rev = Number(data?.rev) || 0;
  const owner = localStorage.getItem(OWNER);
  const pick: Pick = pickSave(
    {
      // a name typed on a new device must not compete with the club already in the account
      hasProgress: played(local()) || (hasProgress() && (owner === user.id || !progress(save))),
      dirty: dirty(),
      baseRev: num(REV),
      owner: owner === user.id ? "same" : owner ? "other" : "guest",
    },
    data ? { rev, hasProgress: progress(save) } : null,
  );
  if (pick === "download") apply(save, rev, user.id);
  else if (pick === "ask") useAuth.setState({ conflict: { save, rev } });
  else if (pick === "upload") {
    if (!(await push(user, rev))) return pull(user); // lost a race: look again
    synced = true;
  } else {
    localStorage.setItem(OWNER, user.id);
    localStorage.setItem(REV, String(rev));
    synced = true;
  }
}

/** The player's answer to a conflict: this device's club or the account's club (the other is backed up). */
export async function resolve(keep: "device" | "account") {
  const { user, conflict } = useAuth.getState();
  if (!user || !conflict) return;
  try {
    if (keep === "account") apply(conflict.save, conflict.rev, user.id);
    else {
      if (conflict.save) localStorage.setItem(`tw-backup-${Date.now()}`, JSON.stringify(conflict.save));
      if (!(await push(user, conflict.rev))) return void (await pull(user));
      synced = true;
      useAuth.setState({ conflict: null, error: false });
    }
  } catch {
    useAuth.setState({ error: true });
  }
}

async function flush() {
  const user = useAuth.getState().user;
  if (!user || useAuth.getState().conflict) return;
  if (inflight) return void (again = true);
  inflight = true;
  try {
    if (!synced) await pull(user);
    else if (dirty() && !(await push(user, num(REV)))) {
      synced = false; // someone else saved first: re-read and let pickSave decide
      await pull(user);
    }
    useAuth.setState({ error: false });
  } catch {
    useAuth.setState({ error: true }); // offline or Supabase down: local save untouched, retried on the next change
  } finally {
    inflight = false;
    if (again) {
      again = false;
      schedule();
    }
  }
}

function schedule() {
  clearTimeout(timer);
  first ||= Date.now();
  timer = setTimeout(
    () => {
      first = 0;
      void flush();
    },
    Math.max(0, Math.min(3000, first + 15000 - Date.now())),
  );
}

/** Call once at startup. */
export async function initCloud() {
  if (!cloudEnabled) return;
  const { createClient } = await import("@supabase/supabase-js");
  // keepalive lets the last save leave while the tab closes; browsers reject keepalive bodies over 64 KiB
  sb = createClient(url!, key!, {
    global: { fetch: (i, o) => fetch(i, { ...o, keepalive: typeof o?.body === "string" && o.body.length < 60_000 }) },
  });
  lastJson = json();
  useGame.subscribe(() => {
    if (applying) return;
    const now = json();
    if (now === lastJson) return; // toasts, tabs etc. are not progress
    lastJson = now;
    localStorage.setItem(DIRTY, "1");
    if (useAuth.getState().user) schedule();
  });
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") synced = false; // back again: another device may have saved meanwhile
    void flush();
  });
  addEventListener("pagehide", () => void flush());
  sb.auth.onAuthStateChange((_e, session) => {
    const user = session?.user ?? null;
    if (user?.id !== useAuth.getState().user?.id) {
      synced = false;
      useAuth.setState({ conflict: null });
    }
    useAuth.setState({ user, ready: true });
    // not awaited inside the callback: supabase-js can deadlock on awaited calls there
    // grant after the sync so a cloud download can't undo it
    if (user) setTimeout(() => void flush().then(() => ownerEmail(user.email)), 0);
  });
}
