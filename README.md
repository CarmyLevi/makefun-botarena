# BotArena — replayable sealed-bid duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/CarmyLevi/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/CarmyLevi/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

An original browser app built for the [make.fun](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) bounty **u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b**. Two bot strategies bid on delivery orders in sealed-bid duels; developers watch a duel live, replay a loss order by order, run a round-robin league, and compare two versions of their own bot on identical tasks.

## The discipline: sealed-bid delivery orders (exact)

- A duel has exactly **30 delivery orders**. Each order needs **1–5 capacity units** and pays at most **8–28 points** (the price ceiling).
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per capacity unit)**, **not above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**. On equal bids the **fixed Seat A priority** decides (shown on every screen). An order with no valid bid goes to **nobody**.
- The winner spends the capacity and earns **its own bid minus its cost**.
- Every order sequence is played **twice with the seats swapped** (capacity reset to 24). Higher total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by order with both bids, the winner, capacity left and running score visible; play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through all 60 orders (30 × 2 playings); every order says why it was won or lost. Seed and duel-log hash are shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders), wins/draws/losses, league points (3 per win, 1 per draw) and average score.
4. **Version comparison** — run bot version X and Y against the same three opponents on the same seeds; total difference plus the orders where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a full duel log (import re-runs the seed and verifies byte-for-byte).

## Built-in bots (deterministic)

- **Sprint v1/v2** — bids low to win volume (v2 filters fat thin-ceiling orders).
- **Marge** — bids for margin (~70% of headroom, passes thin orders).
- **Taktik v1/v2** — adapts to remaining capacity and orders left (v2 adds endgame dump + rival-pattern undercut).
- **Zufall-fix** — seeded pseudo-random, deterministic per seed.
- **Geiz** — only fat orders, bids just under the ceiling.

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
- `game/src/leaderboard.js` — round-robin league
- `game/src/version-compare.js` — X-vs-Y on identical fixtures
- `game/src/main.js` — the five screens
- `main.ts` — make.fun hand-in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — local static server · `shots.json` — screenshot states

## Screenshots

`screenshots/1-arena.jpg` live duel (cover) · `2-replay.jpg` replay with seed + log hash · `3-leaderboard.jpg` round-robin league · `4-versions.jpg` version comparison. All are real captures of the running app at 1280×800 (`shots.json`).

## License

MIT — see `LICENSE`. No third-party libraries are used.
