<div align="center">

# Baller Street FC

**Sign the greats. Win the auction. Then play the match yourself.**

A football card game that runs in the browser: 800+ player cards, live auctions,<br>
3D pack openings and five-a-side matches in famous stadiums.

[![CI](https://github.com/Vibhurevadi18/pitch-cards/actions/workflows/ci.yml/badge.svg)](https://github.com/Vibhurevadi18/pitch-cards/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Vibhurevadi18/pitch-cards/actions/workflows/codeql.yml/badge.svg)](https://github.com/Vibhurevadi18/pitch-cards/actions/workflows/codeql.yml)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-3D-black?logo=threedotjs)

### [▶ Play it now](https://transferwindowfc.vercel.app)

Free, on phone or laptop. No sign-up needed.

<img src="docs/match-night.webp" alt="A night match at the Santiago Bernabéu: violet neon pitch lines, a ring of screens under the roof and a crown over the Hala Madrid sign" width="100%">

</div>

## The cards

<img src="docs/cards.webp" alt="Ten comic-style cards: Messi, Ronaldo, Bellingham, Zidane, Mbappé, Yamal, Özil, Chhetri, Huijsen and Maradona" width="100%">

Inked like a comic, with a cut-out photo, six stats and a signature move such as Trivela, Ghost or Roulette. Each kind of card has its own finish, from Gold and Team of the Year to Future Stars, Icons and GOATs.

## A look inside

| | |
| :---: | :---: |
| <img src="docs/home.webp" alt="The home screen: a player stepping out of a 3D stadium tunnel"><br>**The tunnel.** Every mode is one step away. | <img src="docs/pack.webp" alt="A foil Icon pack waiting to be opened"><br>**Packs.** Foil, fireworks and walkouts. |
| <img src="docs/lucky-draw.webp" alt="Lucky draw: five comic-style player cards against a rival's five"><br>**Lucky draw.** Five random cards, one re-spin, kick off. | <img src="docs/stadiums.webp" alt="The stadium picker, with ten grounds shown at night"><br>**Stadiums.** Nine famous grounds, by day or neon night. |
| <img src="docs/match-day.webp" alt="A day match at the Santiago Bernabéu"><br>**Live 5v5.** Pass, lob, slide and shoot. | <img src="docs/penalties.webp" alt="A penalty at Anfield, with the aim star in the top corner"><br>**Penalties.** Level at 90? Take them, then save them. |

<img src="docs/snow-goals.webp" alt="Snow Goals: the player you named lines up a shot on a snowy pitch" width="100%">

**Snow Goals.** Name a player who fits the question and watch them take the shot. The rarer the name, the better the goal.

## Game modes

| Mode | What you do |
| --- | --- |
| **Auction** | One budget, one rival. Bid live or sealed for each player, then play the match with the team you bought. |
| **Live 5v5** | Play against the AI in one of nine famous stadiums or the rival's own ground. Level at the end means penalties. |
| **My XI** | Build a team from your own cards and take on a friend's. |
| **Combined XI** | Pick two clubs and vote, position by position, for who starts. |
| **Pack Battle** | Open packs head to head. |
| **Quiz** | Name the player from their career path, alone or against a friend, or play the daily Snow Goals. |
| **Packs** | Spend coins on foil packs. A pity timer guarantees a big pull after a dry streak. |
| **Objectives** | Goals, XP levels and squad-building challenges. |
| **Collection** | Browse, sort and sell your cards. |

## Controls

| | With the ball | Without it |
| --- | --- | --- |
| <kbd>WASD</kbd> or arrows | Move | Move |
| <kbd>K</kbd> | Hold to shoot, let go in the gold | Slide |
| <kbd>J</kbd> | Pass | Switch player |
| <kbd>L</kbd> | Lob | Poke |
| <kbd>Shift</kbd> | Burst | Burst |
| <kbd>Space</kbd> | Jump | Jump |

Phones get a thumb stick and buttons, and gamepads work too.

## How it works

```mermaid
flowchart LR
  UI["Screens and UI<br/>React"] --> Store["Store<br/>Zustand"]
  UI --> Engine["Game rules<br/>plain TypeScript"]
  Engine --> Scene["3D match, packs, tunnel<br/>three.js"]
  Store --> Local["Saved in the browser"]
  Store -. "optional login" .-> Cloud["Cloud save<br/>Supabase"]
  UI <-. "online games" .-> Friend["Friend's browser<br/>WebRTC"]
```

- **Rules and pictures are separate.** Everything in `src/engine` is plain TypeScript with no React or three.js, so matches, auctions and packs are tested without a browser.
- **The match is a simulation in fixed steps.** `src/ui/kick3d.ts` only draws what `src/engine/kick.ts` decides.
- **Stadiums are descriptions, not models.** Colours, chants, boards and landmarks are listed in `src/ui/legends3d.ts`; the stands, crowd and lights are generated from them, and day and night share one description.
- **Online play has no game server.** The host makes a four-letter room code and the two browsers connect directly over WebRTC ([PeerJS](https://peerjs.com/)). If the network blocks that, messages go through a public MQTT relay. The host runs the game and the guest sends its actions.
- **Login is optional.** Guests are saved in the browser. Google login adds a cloud save on Supabase, where row-level security limits each player to their own save.

## Run it yourself

Requires Node.js 22.12 or newer (see `.nvmrc`).

```bash
git clone https://github.com/Vibhurevadi18/pitch-cards.git
cd pitch-cards
npm install
npm run dev
```

Login and cloud save stay off unless you fill in `.env.example` as `.env.local`. Everything else works without it.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the test suite (Vitest) |
| `npm run typecheck` | Type-check only |
| `npm run lint` | Check style and common mistakes (Biome) |
| `npm run format` | Fix what Biome can fix |

Two data scripts live alongside the tests and are skipped unless `OUT` is set:

```bash
OUT=photos.tsv npx vitest run photo-live      # check player photo lookups (slow, uses the network)
OUT=catalog.txt npx vitest run print-overalls # dump the card catalog
```

## Project structure

```
src/
  engine/    Game rules: matches, penalties, auctions, packs, ratings. No React, unit-tested directly.
  screens/   One component per tab.
  ui/        Cards, pack opening, and the 3D match and stadiums.
  net/       Peer-to-peer rooms.
  data/      Players, clubs, careers, nations.
  store.ts   The Zustand store, saved to localStorage.
  cloud.ts   Optional login and cloud save.
supabase/    Database tables and access rules.
scripts/     Tools that refresh player photos, crests, form and radio tracks.
```

### Radio

The 📻 Radio button plays a Spotify playlist through Spotify's official embed player, with previous, play/pause and next controls. Listeners logged in to Spotify hear full songs; everyone else gets 30-second previews.

Spotify's embed has no "next track" command, so the radio plays the playlist's tracks one at a time from `src/data/radio.json`. After changing the playlist (`PLAYLIST_ID` in `src/ui/Radio.tsx`), refresh that list with `npm run radio:update`.

## Security

Guest progress lives in the player's own browser and can be edited there. Messages from another player are checked before use, and `vercel.json` limits which sites the page may load from. To report a problem, see [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Player photos are freely licensed images, mostly from Wikimedia Commons, credited in [`public/credits.txt`](public/credits.txt) and [`public/stars/CREDITS.txt`](public/stars/CREDITS.txt). Where no prepared photo exists, the game looks one up on Wikipedia and removes its background with MediaPipe.

This is a non-commercial fan project. Player names and likenesses belong to their respective owners.

© 2026 Vibhu V Revadi. All rights reserved: the code is public to read, not licensed for reuse.
