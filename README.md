# Baller Street FC

[![CI](https://github.com/Vibhurevadi18/pitch-cards/actions/workflows/ci.yml/badge.svg)](https://github.com/Vibhurevadi18/pitch-cards/actions/workflows/ci.yml)

A football card game in the browser. Outbid a friend or the AI for 800+ player cards, build an XI and play the match.

**[Play it now](https://transferwindowfc.vercel.app)**: free, no sign-up.

![The Home screen: a 3D stadium tunnel with Johan Cruyff and a Start bidding button](docs/home.webp)

| Open packs | Collect 800+ cards | Settle the debate |
| --- | --- | --- |
| ![A foil Icon pack in the tunnel](docs/pack.webp) | ![The collection, sorted by rating](docs/collection.webp) | ![The Combined XI mode](docs/combined-xi.webp) |

Built with React 19, TypeScript, Vite, Zustand and three.js. The game runs in the browser, online matches are peer to peer, and progress is saved to `localStorage`. Optional Google login and cloud save use Supabase (PostgreSQL with row-level security). There is no game server.

## Game modes

| Mode | What you do |
| --- | --- |
| **Auction** | Same budget, same formation, one rival. Bid live or sealed for each player, then make the key calls as the two XIs play. |
| **My XI** | Build a team from your own cards and take on a friend's. |
| **Combined XI** | Pick two clubs and vote position by position for who starts. |
| **Quiz** | Name the player from their career path, alone or in a duel. Snow Goals: seven questions a day, and whoever you name takes the shot. |
| **Live 5v5** | Play the match yourself against the AI, in nine famous stadiums or the rival's own ground, by day or night. Level at the end means penalties. |
| **Packs** | Spend coins on foil packs. A pity timer guarantees a big pull after a dry streak. |
| **Objectives** | Goals, XP levels and squad-building challenges that trade cards for packs. |
| **Collection** | Browse, sort and sell your cards. |

### Radio

The 📻 Radio button plays a Spotify playlist through Spotify's official embed player, with previous, play/pause and next controls. Listeners logged in to Spotify hear full songs; everyone else gets 30-second previews.

Spotify's embed has no "next track" command, so the radio plays the playlist's tracks one at a time from `src/data/radio.json`. After changing the playlist (`PLAYLIST_ID` in `src/ui/Radio.tsx`), refresh that list with `npm run radio:update`.

### Online play

The host creates a four-letter room code and the friend joins with it. The two browsers connect directly over WebRTC ([PeerJS](https://peerjs.com/)); if the network blocks that, messages go through a public MQTT relay instead. The host runs the game and the guest sends its actions.

## Development

Requires Node.js 22.12 or newer (see `.nvmrc`).

```bash
npm install
npm run dev
```

## Scripts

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
  engine/    Pure game logic: reducers, ratings, packs, matches. No React here, so it is unit-tested directly.
  screens/   One component per tab.
  ui/        Shared components: cards, match views, pack opening, photo lookup.
  net/       Peer-to-peer room hook.
  data/      Player roster, clubs, nation codes.
  store.ts   The single Zustand store, persisted to localStorage.
```

Match and auction logic are pure reducers driven by timestamped `tick` actions. That lets the same code run a local game, a game against the AI, and an online game where only the host reduces state.

## Security

There are no accounts, no server and no personal data: progress stays in the player's own browser, so it can be edited there. Messages from the other player are checked before use, and `vercel.json` limits which sites the page may load from. To report a problem, see [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Player photos are freely licensed images, mostly from Wikimedia Commons, credited in [`public/credits.txt`](public/credits.txt) and [`public/stars/CREDITS.txt`](public/stars/CREDITS.txt). Where no prepared photo exists, the game looks one up on Wikipedia and removes its background with MediaPipe.

This is a non-commercial fan project. Player names and likenesses belong to their respective owners.

© 2026 Vibhu V Revadi. All rights reserved: the code is public to read, not licensed for reuse.
