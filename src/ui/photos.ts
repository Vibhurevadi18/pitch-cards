/* Player photos: looked up on Wikipedia the first time a card is shown, then cached in
   localStorage (misses too, so we never ask twice). At most 4 lookups run at once.
   A Wikipedia page is only accepted when its short description says it is about an
   (association) footballer, so namesakes never supply the photo. Lookup order:
   PHOTO_TITLES override -> exact page title -> search "<name>" footballer <club>. */
import STATIC from "../data/photos.json";
import { useEffect, useState } from "react";

/** Exact Wikipedia titles for names that are ambiguous or don't resolve on their own. */
export const PHOTO_TITLES: Record<string, string> = {
  "Rodri": "Rodri (footballer, born 1996)",
  "Raphinha": "Raphinha",
  "Neymar": "Neymar",
  "Marcelo": "Marcelo (footballer, born 1988)",
  "Thiago Silva": "Thiago Silva",
  "Raúl": "Raúl (footballer)",
  "Romário": "Romário",
  "Rivaldo": "Rivaldo",
  "Pedri": "Pedri",
  "Gavi": "Gavi (footballer)",
  "Ronaldo Nazário": "Ronaldo (Brazilian footballer)",
  "Gabriel Magalhães": "Gabriel Magalhães",
  "Alisson": "Alisson Becker",
  "Ederson": "Ederson (footballer, born 1993)",
  "Éderson": "Éderson (footballer, born 1999)",
  "Savinho": "Savinho (footballer, born 2004)",
  "Rodrygo": "Rodrygo",
  "Casemiro": "Casemiro",
  "Marquinhos": "Marquinhos",
  "Vitinha": "Vitinha (footballer, born 2000)",
  "João Neves": "João Neves (footballer, born 2004)",
  "Koke": "Koke",
  "Isco": "Isco",
  "Antony": "Antony (footballer)",
  "Joelinton": "Joelinton",
  "Murillo": "Murillo (footballer, born 2002)",
  "Malcom": "Malcom (footballer)",
  "Estêvão": "Estêvão (footballer, born 2007)",
  "Richarlison": "Richarlison",
  "Fabinho": "Fabinho (footballer, born 1993)",
  "Galeno": "Galeno (footballer)",
  "Talisca": "Anderson Talisca",
  "Evanilson": "Evanilson",
  "Beto": "Beto (footballer, born 1998)",
  "Endrick": "Endrick (footballer)",
  "Pepelu": "Pepelu",
  "Pelé": "Pelé",
  "Kaká": "Kaká",
  "Xavi": "Xavi",
  "Cafu": "Cafu",
  "Ronaldinho": "Ronaldinho",
  "Eusébio": "Eusébio",
  "Nico González": "Nico González (footballer, born 2002)",
  "Nico Williams": "Nico Williams",
  "Luis Suárez": "Luis Suárez",
  "Luis Suárez Charris": "Luis Suárez (footballer, born 1997)",
  "Luis Díaz": "Luis Díaz (footballer, born 1997)",
  "Danny Welbeck": "Danny Welbeck",
  "Jordan Henderson": "Jordan Henderson",
  "Dean Henderson": "Dean Henderson",
  "Lucas Hernández": "Lucas Hernandez",
  "Theo Hernández": "Theo Hernandez",
  "Nicolas Jackson": "Nicolas Jackson",
  "Jonathan David": "Jonathan David",
  "Callum Wilson": "Callum Wilson",
  "Ben White": "Ben White (footballer)",
  "Eric García": "Eric García (footballer, born 2001)",
  "Chris Wood": "Chris Wood (footballer)",
  "Daniel Muñoz": "Daniel Muñoz (footballer, born 1996)",
  "Matheus Nunes": "Matheus Nunes",
  "Matheus Cunha": "Matheus Cunha",
  "João Pedro": "João Pedro (footballer, born 2001)",
  "Pedro Neto": "Pedro Neto",
  "Fermín López": "Fermín López",
  "Joan García": "Joan García",
  "Álex Baena": "Álex Baena",
  "Mikel Merino": "Mikel Merino",
  "Ferran Torres": "Ferran Torres",
  "Pau Torres": "Pau Torres",
  "Dani Olmo": "Dani Olmo",
  "Gerard Moreno": "Gerard Moreno",
  "Ayoze Pérez": "Ayoze Pérez",
  "Brais Méndez": "Brais Méndez",
  "Marco Asensio": "Marco Asensio",
  "Jordi Alba": "Jordi Alba",
  "Dani Carvajal": "Dani Carvajal",
  "Dani Parejo": "Dani Parejo",
  "Dani Vivian": "Daniel Vivian",
  "Riqui Puig": "Riqui Puig",
  "Isaac Romero": "Isaac Romero",
  "Samu Aghehowa": "Samu Aghehowa",
  "Kevin Danso": "Kevin Danso",
  "Paul Pogba": "Paul Pogba",
  "Wilson Isidor": "Wilson Isidor",
  "Lee Kang-in": "Lee Kang-in",
  "Kim Min-jae": "Kim Min-jae",
  "Son Heung-min": "Son Heung-min",
  "Ritsu Dōan": "Ritsu Dōan",
  "Wataru Endō": "Wataru Endō",
  "Senny Mayulu": "Senny Mayulu",
};

const KEY = "pitch-cards-photos-v3"; // v3: sharper 640px images (re-fetched once)
const API =
  "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=640";
const store = typeof localStorage === "undefined" ? undefined : localStorage;
// Checked photos shipped with the game (scripts/photos.mjs) win; live lookups only fill gaps.
const cache: Record<string, string | null> = (() => {
  try {
    store?.removeItem("pitch-cards-photos-v1");
    store?.removeItem("pitch-cards-photos-v2");
    return { ...JSON.parse(store?.getItem(KEY) ?? "{}"), ...STATIC };
  } catch {
    return { ...STATIC };
  }
})();
const waiting = new Map<string, Set<(u: string | null) => void>>();
const queue: { name: string; club?: string }[] = [];
let active = 0,
  saveT: ReturnType<typeof setTimeout> | undefined;
const OFF = import.meta.env.MODE === "test" || typeof fetch === "undefined";

function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      store?.setItem(KEY, JSON.stringify(cache));
    } catch {
      /* full */
    }
  }, 600);
}

interface WikiPage {
  title: string;
  index?: number;
  missing?: boolean;
  description?: string;
  thumbnail?: { source: string };
}

/** True when a Wikipedia short description is about an association footballer. */
export function isFootballer(desc: string | undefined): boolean {
  if (!desc) return false;
  const d = desc.toLowerCase();
  if (/american football|gridiron|australian rules|gaelic|canadian football|rugby/.test(d)) return false;
  return /football|soccer/.test(d);
}

async function query(params: string): Promise<WikiPage[]> {
  const r = await fetch(`${API}&${params}`);
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  const pages = (j?.query?.pages ?? []) as WikiPage[];
  return pages.filter((p) => !p.missing).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

/** The Wikipedia page used for a player's photo, or null if none is found. Exported for tests/scripts. */
export async function findPhotoPage(name: string, club?: string): Promise<WikiPage | null> {
  const titles = [PHOTO_TITLES[name], name].filter((t, i, a): t is string => !!t && a.indexOf(t) === i);
  for (const t of titles) {
    const [p] = await query(`titles=${encodeURIComponent(t)}`);
    if (p && isFootballer(p.description)) return p;
  }
  const club_ = club && club !== "Icons" ? ` ${club}` : "";
  const hits = await query(
    `generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(`"${name}" footballer${club_}`)}`,
  );
  const hit = hits.find((p) => isFootballer(p.description));
  if (hit || !club_) return hit ?? null;
  const loose = await query(`generator=search&gsrlimit=5&gsrsearch=${encodeURIComponent(`${name} footballer`)}`);
  return loose.find((p) => isFootballer(p.description)) ?? null;
}

async function lookup(name: string, club?: string): Promise<string | null> {
  return (await findPhotoPage(name, club))?.thumbnail?.source ?? null;
}

function pump() {
  while (active < 4 && queue.length) {
    const { name, club } = queue.shift()!;
    active++;
    lookup(name, club)
      .then(
        (u) => {
          cache[name] = u;
          save();
          return u;
        },
        () => null,
      )
      .then((u) => {
        waiting.get(name)?.forEach((f) => f(u));
        waiting.delete(name);
        active--;
        pump();
      });
  }
}

/** Photo URL for a player; pass the club when known so ambiguous names search better. */
export function usePhoto(name: string, club?: string): string | null {
  const [url, setUrl] = useState<string | null>(() => cache[name] ?? null);
  useEffect(() => {
    if (OFF) return;
    if (name in cache) {
      setUrl(cache[name]);
      return;
    }
    let live = true;
    const cb = (u: string | null) => live && setUrl(u);
    if (!waiting.has(name)) {
      waiting.set(name, new Set());
      queue.push({ name, club });
      pump();
    }
    waiting.get(name)!.add(cb);
    return () => {
      live = false;
      waiting.get(name)?.delete(cb);
    };
  }, [name, club]);
  return url;
}
