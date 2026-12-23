// BotArena duel engine — the sealed-bid delivery-order rules, exactly as briefed.
// 30 orders per sequence · size 1–5 · ceiling 8–28 · cost 3 per capacity unit ·
// each bot starts each playing with 24 capacity · lowest valid bid wins ·
// equal bids go to the fixed Seat A priority · no valid bid = order to nobody ·
// the sequence is played twice with seats swapped · higher total wins, equal = draw.
export const ORDERS_PER_SEQUENCE = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = "A"; // fixed, shown in the UI on every screen
export const RULES_SUMMARY = "30 orders · 24 capacity · cost 3/unit · lowest valid bid wins · Seat A tie priority · played twice, seats swapped";

// Deterministic PRNG (mulberry32) seeded from any string/number seed.
export function seedToInt(seed) {
  const s = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function makeRng(seed) {
  let a = seedToInt(seed);
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30-order sequence for a seed. Same seed -> same orders, always.
export function generateOrderSequence(seed) {
  const rng = makeRng("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_SEQUENCE; i++) {
    const size = 1 + Math.floor(rng() * 5);            // 1..5 capacity units
    const ceiling = 8 + Math.floor(rng() * 21);        // 8..28 points
    orders.push({ index: i + 1, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

// A bid is valid only if: integer, above cost, not above ceiling, capacity covers size.
export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: "pass" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
  if (capacityLeft < order.size) return { valid: false, reason: "not enough capacity" };
  if (bid <= order.cost) return { valid: false, reason: "bid not above cost " + order.cost };
  if (bid > order.ceiling) return { valid: false, reason: "bid above ceiling " + order.ceiling };
  return { valid: true, reason: "valid" };
}

// Resolve one sealed-bid order. Both bids arrive hidden, then reveal together.
export function resolveSealedBidOrder(order, seatABid, seatBBid, capA, capB) {
  const a = validateBid(seatABid, order, capA);
  const b = validateBid(seatBBid, order, capB);
  let winnerSeat = null, why = "";
  if (a.valid && b.valid) {
    if (seatABid < seatBBid) { winnerSeat = "A"; why = "lower valid bid wins (" + seatABid + " < " + seatBBid + ")"; }
    else if (seatBBid < seatABid) { winnerSeat = "B"; why = "lower valid bid wins (" + seatBBid + " < " + seatABid + ")"; }
    else { winnerSeat = TIE_PRIORITY_SEAT; why = "equal bids " + seatABid + " = " + seatBBid + " → fixed Seat A priority"; }
  } else if (a.valid) { winnerSeat = "A"; why = "only Seat A bid valid (Seat B: " + b.reason + ")"; }
  else if (b.valid) { winnerSeat = "B"; why = "only Seat B bid valid (Seat A: " + a.reason + ")"; }
  else { why = "no valid bid (" + a.reason + " / " + b.reason + ") → order to nobody"; }
  const winBid = winnerSeat === "A" ? seatABid : winnerSeat === "B" ? seatBBid : null;
  return {
    winnerSeat, why,
    profit: winBid === null ? 0 : winBid - order.cost,
    validA: a.valid, validB: b.valid, reasonA: a.reason, reasonB: b.reason,
  };
}

// One playing of the sequence: botSeatA vs botSeatB, both start at 24 capacity.
export function playSequence(orders, botSeatA, botSeatB, seed, playing) {
  let capA = START_CAPACITY, capB = START_CAPACITY, scoreA = 0, scoreB = 0;
  const rows = [];
  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const ordersLeft = orders.length - i; // including this order
    // Each bot sees: the order, the ceiling, its OWN remaining capacity (brief).
    const viewA = { order, ordersLeft, capacityLeft: capA, score: scoreA, seat: "A", seed, playing, history: rows };
    const viewB = { order, ordersLeft, capacityLeft: capB, score: scoreB, seat: "B", seed, playing, history: rows };
    const bidA = botSeatA.bid(viewA);
    const bidB = botSeatB.bid(viewB);
    const r = resolveSealedBidOrder(order, bidA, bidB, capA, capB);
    if (r.winnerSeat === "A") { capA -= order.size; scoreA += r.profit; }
    if (r.winnerSeat === "B") { capB -= order.size; scoreB += r.profit; }
    rows.push({
      playing, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatA: botSeatA.id, seatB: botSeatB.id,
      bidA: bidA ?? null, bidB: bidB ?? null,
      validA: r.validA, validB: r.validB, reasonA: r.reasonA, reasonB: r.reasonB,
      winnerSeat: r.winnerSeat,
      winner: r.winnerSeat === "A" ? botSeatA.id : r.winnerSeat === "B" ? botSeatB.id : null,
      profit: r.profit, why: r.why,
      capA, capB, scoreA, scoreB,
    });
  }
  return { rows, scoreA, scoreB, capA, capB };
}

// A full duel: same sequence twice, seats swapped, capacity reset to 24 each playing.
export function runDuel(botX, botY, seed) {
  const orders = generateOrderSequence(seed);
  const p1 = playSequence(orders, botX, botY, seed, 1); // X in Seat A
  const p2 = playSequence(orders, botY, botX, seed, 2); // seats swapped: Y in Seat A
  const totalX = p1.scoreA + p2.scoreB;
  const totalY = p1.scoreB + p2.scoreA;
  return {
    seed: String(seed), botX: botX.id, botY: botY.id,
    orders, playing1: p1, playing2: p2,
    totalX, totalY,
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : null, // null = draw
    rows: [...p1.rows, ...p2.rows],
  };
}
