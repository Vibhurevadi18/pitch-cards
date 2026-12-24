// Two devices, one account, against an in-memory stand-in for the profiles table.
import { beforeEach, expect, it, vi } from "vitest";

let row: { save: Record<string, unknown>; rev: number } | null = null,
  offline = false,
  lag: Promise<void> | undefined; // reads wait for this
const reply = (data: unknown) =>
  offline ? { data: null, error: { code: "offline" } } : { data: structuredClone(data), error: null };
const from = () => ({
  select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(lag).then(() => reply(row)) }) }),
  insert: (r: { save: Record<string, unknown> }) => ({
    select: async () => {
      if (offline) return reply(null);
      if (row) return { data: null, error: { code: "23505" } };
      row = { save: r.save, rev: 1 };
      return reply([{ rev: 1 }]);
    },
  }),
  update: (r: { save: Record<string, unknown> }) => ({
    eq: () => ({
      eq: (_: string, rev: number) => ({
        select: async () => {
          if (offline || row?.rev !== rev) return reply([]);
          row = { save: r.save, rev: rev + 1 };
          return reply([{ rev: rev + 1 }]);
        },
      }),
    }),
  }),
});
let login: (user: { id: string } | null) => void;
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from,
    auth: {
      onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
        login = (user) => cb("SIGNED_IN", user && { user });
      },
      // like supabase-js: only a local sign-out works without the server
      signOut: async (o?: { scope: string }) => {
        if (offline && o?.scope !== "local") return { error: { code: "offline" } };
        login(null);
        return { error: null };
      },
    },
  }),
}));

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
/** A fresh browser: its own copy of the game, and its own storage unless it is a second tab. */
async function device(m = new Map<string, string>()) {
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  });
  vi.stubGlobal("window", globalThis); // the store saves to window.localStorage
  vi.resetModules();
  const events = new Map<string, (e?: unknown) => void>();
  vi.stubGlobal("addEventListener", (e: string, f: (e?: unknown) => void) => events.set(e, f));
  vi.stubGlobal("document", { visibilityState: "visible" });
  const { useGame } = await import("./store");
  const cloud = await import("./cloud");
  await cloud.initCloud();
  const signIn = login;
  return {
    game: useGame,
    cloud,
    store: m,
    events,
    async logIn() {
      signIn({ id: "u1" });
      await wait();
    },
    async refocus() {
      events.get("visibilitychange")!();
      await wait();
    },
  };
}
const me = { name: "Vibhu", club: "Richmond FC", badge: "shield-lime" };

beforeEach(() => {
  row = null;
  lag = undefined;
  offline = false;
  vi.stubEnv("VITE_SUPABASE_URL", "http://x");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "k");
  vi.stubEnv("VITE_AUTH_GOOGLE", "1");
});

it("a name and team alone reach the account and a second device", async () => {
  const a = await device();
  a.game.setState({ profile: me });
  await a.logIn();
  const b = await device();
  await b.logIn();
  expect(b.game.getState().profile).toEqual(me);
});

it("a name typed on a new device never replaces or competes with the saved club", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 500, coins: 77 });
  await a.logIn();
  const b = await device();
  b.game.setState({ profile: { ...me, name: "Someone" } });
  await b.logIn();
  expect(b.cloud.useAuth.getState().conflict).toBeNull();
  expect(b.game.getState()).toMatchObject({ profile: me, xp: 500, coins: 77 });
});

it("coming back to a tab picks up what the other device saved", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  row = { save: { ...row!.save, xp: 900 }, rev: 2 }; // the other device played on
  await a.refocus();
  expect(a.game.getState().xp).toBe(900);
});

it("logging out uploads the last changes first, and refuses to wipe them while offline", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  a.game.setState({ xp: 20 });
  offline = true;
  // an update that matches no row also counts as not saved
  expect(await a.cloud.logOut()).toBe(false);
  expect(a.game.getState().xp).toBe(20);
  offline = false;
  expect(await a.cloud.logOut()).toBe(true);
  expect(row!.save.xp).toBe(20);
  expect(a.game.getState().xp).toBe(0);
});

/** A guest club from before cloud saves: nothing ever marked it as unsaved. */
const oldGuest = () =>
  new Map([["pitch-cards-v2", JSON.stringify({ state: { profile: me, xp: 40, coins: 9000 }, version: 5 })]]);
const backups = (m: Map<string, string>) => [...m.keys()].filter((k) => k.startsWith("tw-backup-"));

it("logging out before the first sync never wipes an untouched guest club", async () => {
  const a = await device(oldGuest());
  offline = true;
  await a.logIn();
  expect(await a.cloud.logOut()).toBe(false);
  expect(a.game.getState().xp).toBe(40);
  expect(await a.cloud.logOut(true)).toBe(true);
  expect(backups(a.store)).toHaveLength(1);
});

it("logging out works offline", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  offline = true;
  expect(await a.cloud.logOut()).toBe(true);
  expect(a.cloud.useAuth.getState().user).toBeNull();
});

it("logging out drops an open choice between two clubs", async () => {
  row = { save: { profile: me, xp: 900 }, rev: 3 };
  const a = await device(oldGuest());
  await a.logIn();
  expect(a.cloud.useAuth.getState().conflict).not.toBeNull();
  await a.cloud.logOut(true);
  expect(a.cloud.useAuth.getState().conflict).toBeNull();
});

it("a slow download that lands after log out is ignored", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  let land = () => {};
  lag = new Promise((r) => {
    land = r;
  });
  await a.refocus();
  await a.cloud.logOut();
  land();
  await wait();
  expect(a.game.getState().xp).toBe(0);
  expect(a.store.has("tw-synced-uid")).toBe(false);
});

it("switching devices does not pile up backups of saves the account already has", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  row = { save: { ...row!.save, xp: 900 }, rev: 2 };
  await a.refocus();
  expect(backups(a.store)).toHaveLength(0);
});

it("a second tab takes over what the first one played instead of overwriting it", async () => {
  const a = await device();
  a.game.setState({ profile: me, xp: 10 });
  await a.logIn();
  const b = await device(a.store);
  await b.logIn();
  b.game.setState({ xp: 900 });
  await b.refocus();
  expect(row!.save.xp).toBe(900);
  a.events.get("storage")!({ key: "pitch-cards-v2" });
  a.game.setState({ coins: 5 });
  await a.refocus();
  expect(row!.save).toMatchObject({ xp: 900, coins: 5 });
});
