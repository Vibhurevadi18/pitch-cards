# Transfer Window

A browser football card game: bid for players in a live auction against an AI manager or a friend, then play the match.

**Play it: [transferwindowfc.vercel.app](https://transferwindowfc.vercel.app)**

Built with React 19, TypeScript, Vite and Zustand. It runs entirely in the browser: there is no backend, and progress is saved to `localStorage`.

## Game modes

| Mode | What you do |
| --- | --- |
| **Auction** | You and a rival share one budget size and one formation. Players come up one at a time and go to the higher bidder (live bidding or sealed bids). Then the two XIs play a live match where you make the key calls. Play against an AI manager, a friend on the same screen, or a friend online. Every match pays coins. |
| **Packs** | Spend coins on packs. Rarer tiers are weighted down, and a pity timer guarantees a big pull after a dry streak. |
| **Objectives** | Rotating goals, XP levels, and squad-building challenges that trade cards for packs. |
| **Collection** | Browse, sell and manage your cards. |

### Radio

The 📻 Radio button plays a Spotify playlist through Spotify's official embed player, with previous, play/pause and next controls. Listeners logged in to Spotify hear full songs; everyone else gets 30-second previews.

Spotify's embed has no "next track" command, so the radio plays the playlist's tracks one at a time from `src/data/radio.json`. After changing the playlist (`PLAYLIST_ID` in `src/ui/Radio.tsx`), refresh that list with `npm run radio:update`.

### Online play

The auction can be played online, peer to peer over WebRTC ([PeerJS](https://peerjs.com/)). The host creates a four-letter room code and the friend joins with it. PeerJS's public server only introduces the two browsers. The host runs the game and the guest sends its actions.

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

## Credits

Player photos are looked up from Wikipedia at runtime. Background removal on photos uses MediaPipe's image segmenter, loaded from a CDN.

This is a non-commercial fan project. Player names and likenesses belong to their respective owners.
