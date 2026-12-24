// Analytics + custom-bot builder — everything here is computed from real
// engine runs (league fixtures / fresh duels), never hard-coded results.
import { runDuel } from "./duel-engine.js";

// Elo-style ratings from league fixtures, replayed in fixture order (K=24).
export function computeRatings(bots, fixtures) {
  const rating = new Map(bots.map((b) => [b.id, 1500]));
  for (const f of fixtures) {
    const ra = rating.get(f.botX), rb = rating.get(f.botY);
    const ea = 1 / (1 + 10 ** ((rb - ra) / 400));
    const sa = f.winner === f.botX ? 1 : f.winner === null ? 0.5 : 0;
    rating.set(f.botX, ra + 24 * (sa - ea));
    rating.set(f.botY, rb + 24 * ((1 - sa) - (1 - ea)));
  }
  return new Map([...rating].map(([id, r]) => [id, Math.round(r)]));
}

// Head-to-head win-rate matrix (%) from league fixtures: cell[x][y] = x's win rate vs y.
export function winRateMatrix(bots, fixtures) {
  const cell = {};
  for (const a of bots) { cell[a.id] = {}; for (const b of bots) cell[a.id][b.id] = { w: 0, n: 0 }; }
  for (const f of fixtures) {
    cell[f.botX][f.botY].n++; cell[f.botY][f.botX].n++;
    if (f.winner === f.botX) cell[f.botX][f.botY].w++;
    if (f.winner === f.botY) cell[f.botY][f.botX].w++;
  }
  for (const a of bots) for (const b of bots) {
    const c = cell[a.id][b.id];
    c.pct = a.id === b.id ? null : c.n ? Math.round((c.w / c.n) * 100) : 0;
  }
  return cell;
}

// Bid-margin distribution for one bot across a seed set vs the whole roster:
// how much profit it asks for (bid - cost) when it bids, and how often it passes.
export function bidDistribution(bot, opponents, seeds = ["dist-1", "dist-2", "dist-3"]) {
  const buckets = [0, 0, 0, 0, 0]; // margin 1, 2-3, 4-6, 7-10, 11+
  let bids = 0, passes = 0, wins = 0, orders = 0;
  for (const opp of opponents) {
    if (opp.id === bot.id) continue;
    for (const seed of seeds) {
      const duel = runDuel(bot, opp, seed);
      for (const r of duel.rows) {
        orders++;
        const mine = r.seatA === bot.id ? r.bidA : r.bidB;
        if (mine === null) { passes++; continue; }
        bids++;
        const m = mine - r.cost;
        buckets[m <= 1 ? 0 : m <= 3 ? 1 : m <= 6 ? 2 : m <= 10 ? 3 : 4]++;
        if (r.winner === bot.id) wins++;
      }
    }
  }
  return { buckets, bids, passes, wins, orders,
    labels: ["+1", "+2–3", "+4–6", "+7–10", "+11+"] };
}

// Capacity + score curves for a duel, per revealed row (for replay sparkline).
export function duelCurves(duel) {
  const capX = [24], capY = [24], scoreX = [0], scoreY = [0];
  let baseX = 0, baseY = 0;
  duel.rows.forEach((r, i) => {
    if (i === 30) { baseX = duel.playing1.scoreA; baseY = duel.playing1.scoreB; capX.push(24); capY.push(24); }
    const xIsA = r.seatA === duel.botX;
    capX.push(xIsA ? r.capA : r.capB); capY.push(xIsA ? r.capB : r.capA);
    scoreX.push(baseX + (xIsA ? r.scoreA : r.scoreB));
    scoreY.push(baseY + (xIsA ? r.scoreB : r.scoreA));
  });
  return { capX, capY, scoreX, scoreY };
}

// Season playoff: league top 4, semifinals 1v4 / 2v3, final — fresh seeds.
export function runPlayoff(rankedBots, seeds = ["playoff-semi", "playoff-final"]) {
  const [s1, s2, s3, s4] = rankedBots;
  const semi1 = runDuel(s1, s4, seeds[0]);
  const semi2 = runDuel(s2, s3, seeds[0]);
  const finA = semi1.winner === s4.id ? s4 : s1;
  const finB = semi2.winner === s3.id ? s3 : s2;
  const final = runDuel(finA, finB, seeds[1]);
  return { semi1, semi2, final, seeds,
    champion: final.winner === finB.id ? finB : finA };
}

// Recent form (W/D/L letters, last 5 fixtures) + best win streak per bot.
export function recentForm(bots, fixtures) {
  const form = new Map(bots.map((b) => [b.id, []]));
  for (const f of fixtures) {
    form.get(f.botX).push(f.winner === f.botX ? "W" : f.winner === null ? "D" : "L");
    form.get(f.botY).push(f.winner === f.botY ? "W" : f.winner === null ? "D" : "L");
  }
  return new Map([...form].map(([id, letters]) => [id, letters.slice(-5).join("")]));
}

// ---- Custom bot builder: parameters -> a real bot + JSON export/import ----
export const CUSTOM_BOT_DEFAULTS = {
  name: "MyBot", marginFrac: 0.35, minHeadroom: 2, maxSize: 5,
  endgameDump: true, snipePerUnit: 0,
};
export function makeCustomBot(params) {
  const p = { ...CUSTOM_BOT_DEFAULTS, ...params };
  return {
    id: "custom", name: String(p.name || "MyBot").slice(0, 18), version: "custom",
    style: "CUSTOM", color: "#00e5ff",
    blurb: "Your parameters: margin " + Math.round(p.marginFrac * 100) + "% of headroom, " +
      "min headroom " + p.minHeadroom + ", max size " + p.maxSize + ".",
    params: p,
    bid(view) {
      const { order, ordersLeft, capacityLeft } = view;
      const headroom = order.ceiling - order.cost;
      if (capacityLeft < order.size || order.size > p.maxSize) return null;
      if (p.snipePerUnit > 0 && headroom / order.size >= p.snipePerUnit) {
        return order.cost + 2 <= order.ceiling ? order.cost + 2 : null;
      }
      if (p.endgameDump && ordersLeft <= 3) return order.cost + 1 <= order.ceiling ? order.cost + 1 : null;
      if (headroom < p.minHeadroom) return null;
      const bid = order.cost + Math.max(1, Math.round(headroom * p.marginFrac));
      return bid > order.cost && bid <= order.ceiling ? bid : null;
    },
  };
}
export function exportCustomBotJson(params) {
  return JSON.stringify({ app: "BotArena", kind: "custom-bot", version: 1,
    params: { ...CUSTOM_BOT_DEFAULTS, ...params } }, null, 2);
}
export function importCustomBotJson(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return { ok: false, error: "Not valid JSON: " + e.message }; }
  if (!obj || obj.app !== "BotArena" || obj.kind !== "custom-bot" || !obj.params) {
    return { ok: false, error: "Not a BotArena custom-bot JSON." };
  }
  const p = { ...CUSTOM_BOT_DEFAULTS, ...obj.params };
  p.marginFrac = Math.min(0.95, Math.max(0.02, Number(p.marginFrac) || 0.35));
  p.minHeadroom = Math.min(15, Math.max(1, Math.round(Number(p.minHeadroom) || 2)));
  p.maxSize = Math.min(5, Math.max(1, Math.round(Number(p.maxSize) || 5)));
  p.snipePerUnit = Math.min(6, Math.max(0, Number(p.snipePerUnit) || 0));
  p.endgameDump = !!p.endgameDump;
  return { ok: true, params: p, bot: makeCustomBot(p) };
}
// Test a custom bot against the whole roster on fixed seeds (builder screen).
export function testCustomBot(bot, opponents, seeds = ["builder-1", "builder-2", "builder-3"]) {
  let wins = 0, draws = 0, losses = 0, score = 0, duels = 0;
  const perOpponent = [];
  for (const opp of opponents) {
    let w = 0, d = 0, l = 0, s = 0;
    for (const seed of seeds) {
      const duel = runDuel(bot, opp, seed);
      duels++; s += duel.totalX; score += duel.totalX;
      if (duel.winner === bot.id) { w++; wins++; }
      else if (!duel.winner) { d++; draws++; } else { l++; losses++; }
    }
    perOpponent.push({ opponent: opp, wins: w, draws: d, losses: l, score: s });
  }
  return { wins, draws, losses, score, duels, perOpponent,
    avgScore: duels ? score / duels : 0 };
}
