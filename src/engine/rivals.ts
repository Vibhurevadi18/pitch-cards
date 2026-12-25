/* The faces on the win streak: ten made-up bosses, one per win in a row, then round again. */
import { rival, type Power } from "./kick";

/** The grounds and what the intro calls them. The arena comes first too: a lost streak starts there again. Drawn in ui/venues3d.ts. */
export const PLACES = {
  park: "Muddy Lane",
  beach: "Flipflop Bay",
  roof: "The Rooftop Cage",
  snow: "Snowball Peak",
  arena: "Deadline Arena",
} as const;
export type VenueId = keyof typeof PLACES;
/** The famous ones: anybody can pick them for a match. */
export const LEGENDS = {
  bernabeu: "Santiago Bernabéu",
  campnou: "Camp Nou",
  oldtrafford: "Old Trafford",
  anfield: "Anfield",
  sansiro: "San Siro",
  maracana: "Maracanã",
  wembley: "Wembley",
  dortmund: "Westfalenstadion",
  bombonera: "La Bombonera",
};
export type LegendId = keyof typeof LEGENDS;
export type GroundId = VenueId | LegendId;
export const GROUNDS: Record<GroundId, string> = { ...PLACES, ...LEGENDS };
/** Grounds that come with the lights on unless you ask for daylight. */
export const darkAt = (g: GroundId) => g in LEGENDS || g === "arena" || g === "roof";

export interface Rival {
  name: string;
  taunt: string;
  /** shirt, shorts. No teal or green: that is the player's side and the grass */
  kit: [string, string];
  style: string;
  /** the power-up they go for */
  power: Power;
  /** his home ground */
  venue: VenueId;
  /** 0 easy … 1 hard, straight from the streak */
  skill: number;
}
export const RIVALS: Omit<Rival, "skill">[] = [
  {
    name: "Barry Bibs",
    taunt: "Only five of us turned up.",
    kit: ["#f28c28", "#23263f"],
    style: "Sunday league",
    power: "wide",
    venue: "arena",
  },
  {
    name: "Granny Nutmeg",
    taunt: "Mind your legs, dear.",
    kit: ["#b58ad6", "#fff8e6"],
    style: "Nutmegs",
    power: "magnet",
    venue: "beach",
  },
  {
    name: "Zip Zuri",
    taunt: "Blink and we've scored.",
    kit: ["#ffd23f", "#23263f"],
    style: "All sprint",
    power: "turbo",
    venue: "roof",
  },
  {
    name: "Baron Brick",
    taunt: "Nothing gets past my wall.",
    kit: ["#b5432e", "#5a2a22"],
    style: "The wall",
    power: "giant",
    venue: "park",
  },
  {
    name: "Captain Longshot",
    taunt: "I can score from here.",
    kit: ["#2f4b8f", "#fff8e6"],
    style: "Long shots",
    power: "rocket",
    venue: "beach",
  },
  {
    name: "Madame Frost",
    taunt: "You'll freeze in front of goal.",
    kit: ["#bfe6f5", "#4a7fb5"],
    style: "Ice cold",
    power: "freeze",
    venue: "snow",
  },
  {
    name: "Professor Pass",
    taunt: "You won't touch the ball.",
    kit: ["#fff8e6", "#8a5a3b"],
    style: "Pass, pass, pass",
    power: "magnet",
    venue: "snow",
  },
  {
    name: "Iron Olga",
    taunt: "Bring shin pads. Two pairs.",
    kit: ["#7b8494", "#d7263d"],
    style: "Hard tackles",
    power: "giant",
    venue: "arena",
  },
  {
    name: "Count Counter",
    taunt: "Attack me. I dare you.",
    kit: ["#3b2a57", "#c21f3a"],
    style: "Counter attack",
    power: "turbo",
    venue: "arena",
  },
  {
    name: "The Chairman",
    taunt: "Nobody wins in my stadium.",
    kit: ["#d9a521", "#1b1b1f"],
    style: "Does it all",
    power: "rocket",
    venue: "arena",
  },
];
/** Who is next after `streak` wins in a row. From the second round on, everybody plays at the top skill. */
export const rivalFor = (streak: number): Rival => ({ ...RIVALS[streak % RIVALS.length], skill: rival(streak) });
/** Whose ground a match is on, by the rival's name. Anybody else plays in the big one. */
export const venueOf = (name: string): VenueId => RIVALS.find((r) => r.name === name)?.venue ?? "arena";
