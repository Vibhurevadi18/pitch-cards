/* Optional Supabase login + cloud save. Without VITE_SUPABASE_* the game is local-only, exactly as before. */
import { createClient, type User } from "@supabase/supabase-js";
import { create } from "zustand";
import { useGame } from "./store";
import { pickSave } from "./sync";

const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;

export type Provider = "google"; // add "apple" | "facebook" here and a button in ui/Account.tsx
export const useAuth = create<{ user: User | null; ready: boolean; error: boolean }>(() => ({
  user: null,
  ready: false,
  error: false,
}));
export const logIn = (provider: Provider) =>
  supabase?.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
export const logOut = () => supabase?.auth.signOut();

const AT = "tw-local-at", // when the local save last changed
  OWNER = "tw-synced-uid"; // whose cloud save this device's local save last synced with
const num = (k: string) => Number(localStorage.getItem(k)) || 0;
const progress = () => {
  const s = useGame.getState();
  return s.club.length > 0 || s.xp > 0;
};
// The same fields the store persists; JSON round-trip drops functions.
const snapshot = () => JSON.parse(JSON.stringify(useGame.getState())) as Record<string, unknown>;

let applying = false,
  synced = false, // this session has pulled the cloud save, so pushes are safe
  timer: ReturnType<typeof setTimeout> | undefined;

async function push(user: User) {
  const at = num(AT) || Date.now();
  const { error } = await supabase!
    .from("profiles")
    .upsert({ id: user.id, save: snapshot(), updated_at: new Date(at).toISOString() });
  if (error) throw error;
  localStorage.setItem(OWNER, user.id);
}

async function pull(user: User) {
  const { data, error } = await supabase!.from("profiles").select("save, updated_at").eq("id", user.id).maybeSingle();
  if (error) throw error;
  const save = data?.save as Record<string, unknown> | null | undefined;
  const cloudAt = data ? Date.parse(data.updated_at) : 0;
  const pick = pickSave(
    { at: num(AT), hasProgress: progress() },
    data
      ? { at: cloudAt, hasProgress: !!save && ((save.club as unknown[])?.length > 0 || (save.xp as number) > 0) }
      : null,
    localStorage.getItem(OWNER) !== user.id && !!data,
  );
  if (pick === "download" && save) {
    applying = true;
    useGame.setState(save);
    applying = false;
    localStorage.setItem(AT, String(cloudAt));
    localStorage.setItem(OWNER, user.id);
  } else if (pick === "upload") await push(user);
  else localStorage.setItem(OWNER, user.id);
  synced = true;
}

async function flush() {
  const user = useAuth.getState().user;
  if (!user) return;
  try {
    if (synced) await push(user);
    else await pull(user);
    useAuth.setState({ error: false });
  } catch {
    useAuth.setState({ error: true }); // offline or Supabase down: local save is untouched, retried on the next change
  }
}

/** Call once at startup. */
export function initCloud() {
  if (!supabase) return;
  useGame.subscribe(() => {
    if (applying) return;
    localStorage.setItem(AT, String(Date.now()));
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), 3000);
  });
  supabase.auth.onAuthStateChange((_e, session) => {
    const user = session?.user ?? null;
    if (user?.id !== useAuth.getState().user?.id) synced = false;
    useAuth.setState({ user, ready: true });
    // not awaited inside the callback: supabase-js can deadlock on awaited calls there
    if (user) setTimeout(() => void flush(), 0);
  });
}
