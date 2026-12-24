// Version comparison: bot version X vs version Y against the same three opponents
// on the same seeds — total difference, flip summary (gained/lost orders),
// per-opponent bars, plus every order where the result changed.
import { runDuel } from "./duel-engine.js";

// Run X and Y through identical fixtures; align rows order-by-order to find flips.
export const COMPARE_SEEDS = ["cmp-1", "cmp-2", "cmp-3", "cmp-4", "cmp-5"];
export function compareBotVersions(botX, botY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0;
  for (const opp of opponents) {
    let ox = 0, oy = 0;
    for (const seed of seeds) {
      const duelX = runDuel(botX, opp, seed); // X faces opp on this seed
      const duelY = runDuel(botY, opp, seed); // Y faces opp on the SAME seed
      ox += duelX.totalX; oy += duelY.totalX;
      totalX += duelX.totalX; totalY += duelY.totalX;
      if (duelX.winner === botX.id) winsX++; else if (!duelX.winner) drawsX++;
      if (duelY.winner === botY.id) winsY++; else if (!duelY.winner) drawsY++;
      // Align the 60 rows: a change = different winner or different profit for our bot.
      for (let k = 0; k < 60; k++) {
        const rx = duelX.rows[k], ry = duelY.rows[k];
        const px = rx.winner === botX.id ? rx.profit : 0;
        const py = ry.winner === botY.id ? ry.profit : 0;
        const wx = rx.winner === botX.id ? "won" : rx.winner === null ? "nobody" : "lost";
        const wy = ry.winner === botY.id ? "won" : ry.winner === null ? "nobody" : "lost";
        if (wx !== wy || px !== py) {
          changedOrders.push({
            opponent: opp.id, seed, playing: rx.playing, index: rx.index,
            size: rx.size, ceiling: rx.ceiling, cost: rx.cost,
            xBid: rx.seatA === botX.id ? rx.bidA : rx.bidB, xResult: wx, xProfit: px,
            yBid: ry.seatA === botY.id ? ry.bidA : ry.bidB, yResult: wy, yProfit: py,
            delta: py - px,
          });
        }
      }
    }
    perOpponent.push({ opponent: opp, scoreX: ox, scoreY: oy, diff: oy - ox });
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const gained = changedOrders.filter((c) => c.delta > 0);
  const lost = changedOrders.filter((c) => c.delta < 0);
  return {
    botX, botY, opponents, seeds, perOpponent, changedOrders,
    totalX, totalY, diff: totalY - totalX, winsX, winsY, drawsX, drawsY,
    fixtures: opponents.length * seeds.length,
    gainedCount: gained.length, lostCount: lost.length,
    gainedPts: gained.reduce((s, c) => s + c.delta, 0),
    lostPts: lost.reduce((s, c) => s + c.delta, 0),
    verdict: totalY > totalX ? "Y is stronger on identical tasks"
      : totalY < totalX ? "Y is weaker — keep X" : "Dead even on identical tasks",
  };
}
