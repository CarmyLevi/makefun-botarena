# BotArena — replayable sealed-bid duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/CarmyLevi/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/CarmyLevi/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

An original browser app built for the [make.fun](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) bounty **u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b**. Twelve deterministic bot archetypes bid on delivery orders in sealed-bid duels; developers watch a duel live, scrub a replay order by order, run a 12-bot season league with Elo ratings and a top-4 playoff bracket, inspect matchup heatmaps and bidding fingerprints, compare two versions of their own bot on identical tasks, and tune a custom bot in the builder (parameters → JSON export/import, live-tested against the whole roster).

## The discipline: sealed-bid delivery orders (exact)

- A duel has exactly **30 delivery orders**. Each order needs **1–5 capacity units** and pays at most **8–28 points** (the price ceiling).
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per capacity unit)**, **not above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**. On equal bids the **fixed Seat A priority** decides (shown on every screen). An order with no valid bid goes to **nobody**.
- The winner spends the capacity and earns **its own bid minus its cost**.
- Every order sequence is played **twice with the seats swapped** (capacity reset to 24). Higher total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot X, bot Y and a seed; play order by order with both bids, the winner, capacity bars, orders-won badges, running score and a season-league top-5 strip visible; play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and scrub through all 60 orders (30 × 2 playings) with a timeline slider, score/capacity curves and a turning-point callout; every order says why it was won or lost. Seed and duel-log hash are shown large (≥48px).
3. **Roster** — codex of all 12 archetypes grouped by family, each with Elo rating, W/D/L record, average score and recent form, all computed from the league.
4. **Leaderboard / season league** — round-robin of all 12 bots (each pair, both seat orders, 396 duels), wins/draws/losses, league points (3 per win, 1 per draw), Elo rating, average score, form — plus a top-4 playoff bracket (semifinals 1v4/2v3, final, champion).
5. **Analytics** — head-to-head win-% heatmap for every pairing and a per-bot bidding fingerprint (margin distribution, bids/passes/orders won vs the roster).
6. **Version comparison** — run bot version X and Y against the same three opponents on the same seeds; total difference, gained/lost order summary, per-opponent bars, plus the orders where the result changed.
7. **Custom bot builder** — tune margin %, min headroom, max size, snipe density and endgame dump; the bot is live-tested against all 12 roster bots, can duel the league champion, and exports/imports as JSON.
8. **Developer page** — the bot interface, plus JSON export and import of a full duel log (import re-runs the seed and verifies byte-for-byte).

## Built-in bots (12 deterministic archetypes)

- **Sprint v1/v2** (VOLUME) — bids low to win volume (v2 filters fat thin-ceiling orders).
- **Marge** (MARGIN) — bids for margin (~70% of headroom, passes thin orders).
- **Taktik v1/v2** (ADAPTIVE) — adapts to remaining capacity and orders left (v2 adds endgame dump + rival-pattern undercut).
- **Zufall-fix** (SEEDED RANDOM) — seeded pseudo-random, deterministic per seed.
- **Geiz** (MISER) — only fat orders, bids just under the ceiling.
- **Falke** (SNIPER) — only profit-dense orders (≥3.2/unit), bids cost+2.
- **Schild** (DEFENDER) — defends size ≤2 orders near the ceiling.
- **Waage** (PER-UNIT) — bids cost + 2 per unit, passes if the ceiling cannot pay.
- **Blitz** (FRONT-LOAD) — cost+1 for the first 12 orders, then selective.
- **Sparfuchs** (ENDGAME) — hoards capacity until order 16, then spends it all.
- **Anker** (FIXED MARGIN) — cost+4 on every order, never adjusts.

## Determinism

The same seed and the same two bots always produce exactly the same duel log. The seed and a short hash of the log are shown on the Arena and Replay screens; exporting and re-importing a log verifies it byte for byte.

## How to open the app

No build step, no network requests, no external fonts or scripts.

```sh
node serve.ts            # then open http://localhost:8080
# or serve game/ with any static HTTP server:
npx serve game           # (any static server works)
```

`game/index.html` is the app root. (Chrome does not load ES modules from a `file://` double-click, so use a static server.)

## Bot interface — how to add a bot

A bot is a JavaScript object with a `bid(view)` function that receives the visible state and returns an integer bid, or `null` to pass:

```js
export const myBot = {
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "Bids cost + half the headroom.",
  bid(view) {
    const { order, capacityLeft } = view;
    if (capacityLeft < order.size) return null;
    const headroom = order.ceiling - order.cost;
    if (headroom < 2) return null;
    return order.cost + Math.round(headroom / 2);
  },
};
```

`view` = `{ order: {index, size, ceiling, cost}, ordersLeft, capacityLeft, score, seat, seed, playing, history }`. Add the bot to `BUILTIN_BOTS` in `game/src/bots.js` and it appears in the Arena, Leaderboard, Versions and Replay screens automatically.

## Layout

- `game/index.html` — app shell + styles
- `game/src/duel-engine.js` — sealed-bid rules, order generation, duel runner
- `game/src/bots.js` — built-in bots + the bot interface
- `game/src/replay-log.js` — log export/import, hash, win/loss explanations
- `game/src/leaderboard.js` — 12-bot round-robin league, ratings, form
- `game/src/analytics.js` — Elo, win-% matrix, bid fingerprints, playoff, custom-bot builder
- `game/src/version-compare.js` — X-vs-Y on identical fixtures, flip summary
- `game/src/main.js` — the eight screens
- `main.ts` — make.fun hand-in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — local static server · `shots.json` — screenshot states

## Screenshots

`screenshots/1-arena.jpg` live duel (cover) · `2-replay.jpg` replay with seed + log hash · `3-leaderboard.jpg` round-robin league · `4-versions.jpg` version comparison. All are real captures of the running app at 1280×800 (`shots.json`).

## License

MIT — see `LICENSE`. No third-party libraries are used.
