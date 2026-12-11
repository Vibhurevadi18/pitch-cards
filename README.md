# Pitch Cards

A browser football card game: draft a squad, play it in a real-time top-down match, and take on a friend in a live two-player auction.

**Play it: [pitch-cards.vercel.app](https://pitch-cards.vercel.app)**

Built with React 19, TypeScript, Vite and Zustand. It runs entirely in the browser: there is no backend, and progress is saved to `localStorage`.

## Game modes

| Mode | What you do |
| --- | --- |
| **Draft Cup** | Pick a formation and a captain, then draft one player per position from five options. Take the XI through a four-round knockout (Round of 16 to Final) played as a real-time arcade match. |
| **Auction 2P** | Two players share one budget size and one formation. Players come up one at a time and go to the higher bidder (live bidding or sealed bids). The two XIs then play a live match. Works on one screen or online. |
| **Packs** | Spend coins on packs. Rarer tiers are weighted down, and a pity timer guarantees a big pull after a dry streak. |
| **Objectives** | Rotating goals, XP levels, and squad-building challenges that trade cards for packs. |
| **Collection** | Browse, sell and manage your cards. |

### Online play

Auction 2P can be played online, peer to peer over WebRTC ([PeerJS](https://peerjs.com/)). The host creates a four-letter room code and the friend joins with it. PeerJS's public server only introduces the two browsers. The host runs the game and the guest sends its actions.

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
