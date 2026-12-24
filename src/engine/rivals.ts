/* The faces on the win streak: ten made-up bosses, one per win in a row, then round again. */
import { rival, type Power } from "./kick";

export interface Rival {
  name: string;
  taunt: string;
  /** shirt, shorts. No teal or green: that is the player's side and the grass */
  kit: [string, string];
  style: string;
  /** the power-up they go for */
  power: Power;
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
  },
  {
    name: "Granny Nutmeg",
    taunt: "Mind your legs, dear.",
    kit: ["#b58ad6", "#fff8e6"],
    style: "Nutmegs",
    power: "magnet",
  },
  {
    name: "Zip Zuri",
    taunt: "Blink and we've scored.",
    kit: ["#ffd23f", "#23263f"],
    style: "All sprint",
    power: "turbo",
  },
  {
    name: "Baron Brick",
    taunt: "Nothing gets past my wall.",
    kit: ["#b5432e", "#5a2a22"],
    style: "The wall",
    power: "giant",
  },
  {
    name: "Captain Longshot",
    taunt: "I can score from here.",
    kit: ["#2f4b8f", "#fff8e6"],
    style: "Long shots",
    power: "rocket",
  },
  {
    name: "Madame Frost",
    taunt: "You'll freeze in front of goal.",
    kit: ["#bfe6f5", "#4a7fb5"],
    style: "Ice cold",
    power: "freeze",
  },
  {
    name: "Professor Pass",
    taunt: "You won't touch the ball.",
    kit: ["#fff8e6", "#8a5a3b"],
    style: "Pass, pass, pass",
    power: "magnet",
  },
  {
    name: "Iron Olga",
    taunt: "Bring shin pads. Two pairs.",
    kit: ["#7b8494", "#d7263d"],
    style: "Hard tackles",
    power: "giant",
  },
  {
    name: "Count Counter",
    taunt: "Attack me. I dare you.",
    kit: ["#3b2a57", "#c21f3a"],
    style: "Counter attack",
    power: "turbo",
  },
  {
    name: "The Chairman",
    taunt: "Nobody wins in my stadium.",
    kit: ["#d9a521", "#1b1b1f"],
    style: "Does it all",
    power: "rocket",
  },
];
/** Who is next after `streak` wins in a row. From the second round on, everybody plays at the top skill. */
export const rivalFor = (streak: number): Rival => ({ ...RIVALS[streak % RIVALS.length], skill: rival(streak) });
