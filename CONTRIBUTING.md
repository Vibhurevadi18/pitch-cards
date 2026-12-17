# Contributing

1. Branch from `main`.
2. Run `npm run lint`, `npm test` and `npm run build`. CI runs the same checks.
3. Open a pull request. Vercel adds a preview link; merging to `main` deploys.

## Good to know

- Game rules live in `src/engine` with no React, and changes there need a test.
- Anything received from another player must pass a `valid…` check before it is used.
- Every photo needs a free licence and a line in `public/credits.txt`.
- `src/data/form.json` is updated every morning by a workflow. Don't edit it by hand.
