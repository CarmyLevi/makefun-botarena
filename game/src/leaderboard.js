// Leaderboard: round-robin of all 12 built-in bots — each pair, both seat orders.
// League points 3 per win, 1 per draw; average score, Elo rating and recent
// form shown beside W/D/L. Top 4 advance to the season playoff bracket.
import { runDuel } from "./duel-engine.js";
import { computeRatings, recentForm } from "./analytics.js";

// Deterministic league: fixed seed set, every pair plays a full duel (2 playings,
// seats swapped) in both seat orders. Same inputs -> same table, every load.
export const LEAGUE_SEEDS = ["league-1", "league-2", "league-3"];
export function runRoundRobinLeague(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        // Both seat orders: X-vs-Y and Y-vs-X on the same seed.
        for (const [x, y] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const duel = runDuel(x, y, seed);
          fixtures.push({ seed, botX: x.id, botY: y.id, totalX: duel.totalX, totalY: duel.totalY, winner: duel.winner });
          const tx = table.get(x.id), ty = table.get(y.id);
          tx.played++; ty.played++;
          tx.scoreFor += duel.totalX; tx.scoreAgainst += duel.totalY;
          ty.scoreFor += duel.totalY; ty.scoreAgainst += duel.totalX;
          if (duel.winner === x.id) { tx.wins++; ty.losses++; tx.points += 3; }
          else if (duel.winner === y.id) { ty.wins++; tx.losses++; ty.points += 3; }
          else { tx.draws++; ty.draws++; tx.points += 1; ty.points += 1; }
        }
      }
    }
  }
  const ratings = computeRatings(bots, fixtures);
  const form = recentForm(bots, fixtures);
  const rows = [...table.values()].map((r) => ({
    ...r,
    avgScore: r.played ? r.scoreFor / r.played : 0,
    diff: r.scoreFor - r.scoreAgainst,
    rating: ratings.get(r.bot.id),
    form: form.get(r.bot.id),
    winPct: r.played ? Math.round((r.wins / r.played) * 100) : 0,
  })).sort((a, b) => b.points - a.points || b.diff - a.diff || b.avgScore - a.avgScore || a.bot.id.localeCompare(b.bot.id));
  rows.forEach((r, i) => { r.rank = i + 1; r.playoff = i < 4; });
  return { rows, fixtures, seeds, champion: rows[0].bot };
}
