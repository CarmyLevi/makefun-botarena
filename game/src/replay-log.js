// Duel log: canonical export, import with validation, short log hash, and
// replay scrubber helpers (row lookup, momentum, turning point).
// Same seed + same two bots -> byte-identical log -> identical hash. Always.
import { runDuel } from "./duel-engine.js";
import { botById } from "./bots.js";

// Canonical log object (fixed key order, no timestamps — determinism first).
export function duelToLog(duel) {
  return {
    app: "BotArena", logVersion: 1,
    seed: duel.seed, botX: duel.botX, botY: duel.botY,
    rules: { orders: 30, startCapacity: 24, costPerUnit: 3, tiePriority: "Seat A", playings: 2, seatsSwapped: true },
    totalX: duel.totalX, totalY: duel.totalY, winner: duel.winner,
    rows: duel.rows.map((r) => ({
      playing: r.playing, index: r.index, size: r.size, ceiling: r.ceiling, cost: r.cost,
      seatA: r.seatA, seatB: r.seatB, bidA: r.bidA, bidB: r.bidB,
      winnerSeat: r.winnerSeat, winner: r.winner, profit: r.profit, why: r.why,
      capA: r.capA, capB: r.capB, scoreA: r.scoreA, scoreB: r.scoreB,
    })),
  };
}
export function exportDuelLogJson(duel) {
  return JSON.stringify(duelToLog(duel), null, 2);
}

// Short hash of the canonical log (FNV-1a 32-bit + cyrb53, hex). Shown big on replay.
export function hashDuelLog(duelOrLog) {
  const log = duelOrLog && duelOrLog.rows && duelOrLog.app ? duelOrLog : duelToLog(duelOrLog);
  const text = JSON.stringify(log);
  let h1 = 2166136261 >>> 0, h2 = 0xdeadbeef ^ 0, h3 = 0x41c6ce57 ^ 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c; h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2 ^ c, 2654435761);
    h3 = Math.imul(h3 ^ c, 1597334677);
  }
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h3 ^ (h3 >>> 13), 3266489909);
  h3 = Math.imul(h3 ^ (h3 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
  return hex(h1) + "-" + hex(h3) + hex(h2);
}

export function shortDuelLogHash(duelOrLog) { return hashDuelLog(duelOrLog).slice(0, 13); }

// Import a duel log JSON: validate shape, then re-run the duel from its seed and
// verify the imported rows match the deterministic re-run byte for byte.
export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch (e) { return { ok: false, error: "Not valid JSON: " + e.message }; }
  if (!log || log.app !== "BotArena" || !Array.isArray(log.rows) || log.rows.length !== 60) {
    return { ok: false, error: "Not a BotArena duel log (need app, seed, botX, botY, 60 rows)." };
  }
  const rerun = runDuel(botById(log.botX), botById(log.botY), log.seed);
  const rerunLog = duelToLog(rerun);
  const identical = JSON.stringify(rerunLog) === JSON.stringify(log);
  return {
    ok: true, log, duel: rerun, identical,
    hash: hashDuelLog(log), rerunHash: hashDuelLog(rerunLog),
    note: identical
      ? "Verified: re-running seed " + log.seed + " reproduces this log byte for byte."
      : "Warning: log differs from a fresh re-run of its seed (edited or other bot versions). Showing the re-run.",
  };
}

// Why an order was won or lost, from one bot's point of view (replay screen).
export function explainRowForBot(row, botId) {
  const mine = row.seatA === botId ? row.bidA : row.bidB;
  const theirs = row.seatA === botId ? row.bidB : row.bidA;
  if (row.winner === botId) return "WON +" + row.profit + " — " + row.why + ". Your bid " + mine + ", rival " + (theirs ?? "pass") + ".";
  if (row.winner === null) return "NOBODY — " + row.why + ".";
  return "LOST — " + row.why + ". Your bid " + (mine ?? "pass") + ", rival " + theirs + " took +" + row.profit + ".";
}

// Scrubber: the row revealed at `step` (1..60), clamped; null before order 1.
export function rowAtStep(duel, step) {
  if (step <= 0) return null;
  return duel.rows[Math.min(step, 60) - 1];
}
// Orders won by each bot within the first `step` revealed rows.
export function ordersWonByStep(duel, step) {
  let x = 0, y = 0, nobody = 0;
  for (const r of duel.rows.slice(0, Math.max(0, Math.min(step, 60)))) {
    if (r.winner === duel.botX) x++; else if (r.winner === duel.botY) y++; else nobody++;
  }
  return { x, y, nobody };
}
// Turning point: the single order with the biggest profit swing in the duel.
export function turningPoint(duel) {
  let best = duel.rows[0];
  for (const r of duel.rows) if (r.profit > best.profit) best = r;
  return best;
}
