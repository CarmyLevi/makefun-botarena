// Built-in deterministic bots — a 12-bot roster of distinct archetypes.
// A bot is { id, name, version, style, blurb, color, bid(view) }.
// bid(view) receives the visible state and returns one integer bid, or null to pass.
// view = { order:{index,size,ceiling,cost}, ordersLeft, capacityLeft, score, seat, seed, playing, history }
import { makeRng, START_CAPACITY } from "./duel-engine.js";

function clampBid(bid, view) {
  const { order, capacityLeft } = view;
  if (capacityLeft < order.size) return null;
  const b = Math.round(bid);
  if (b <= order.cost || b > order.ceiling) return null;
  return b;
}
const headroom = (view) => view.order.ceiling - view.order.cost; // max possible profit
const perUnit = (view) => headroom(view) / view.order.size;      // profit density

// Sprint — bids low to win volume: cost + 1, almost every order it can carry.
export const sprintBot = {
  id: "sprint", name: "Sprint", version: "v1", style: "VOLUME", color: "#ffb020",
  blurb: "Bids low to win volume — cost+1 on everything it can carry.",
  bid(view) { return clampBid(view.order.cost + 1, view); },
};
// Sprint v2 — volume, but skips fat orders with a thin ceiling to save capacity.
export const sprintV2Bot = {
  id: "sprint-v2", name: "Sprint", version: "v2", style: "VOLUME+", color: "#ffcf5c",
  blurb: "Volume with a filter: skips size≥4 when profit headroom is under 4.",
  bid(view) {
    if (view.order.size >= 4 && headroom(view) < 4) return null;
    return clampBid(view.order.cost + 1, view);
  },
};
// Marge — bids for margin: takes ~70% of the headroom, passes thin orders.
export const margeBot = {
  id: "marge", name: "Marge", version: "v1", style: "MARGIN", color: "#38e1c6",
  blurb: "Bids for margin — ~70% of headroom, passes when headroom < 3.",
  bid(view) {
    if (headroom(view) < 3) return null;
    return clampBid(view.order.cost + Math.max(1, Math.round(headroom(view) * 0.7)), view);
  },
};
// Taktik v1 — adapts to remaining capacity and orders left.
export const taktikBot = {
  id: "taktik", name: "Taktik", version: "v1", style: "ADAPTIVE", color: "#7aa2ff",
  blurb: "Adapts to capacity vs orders left: cheap when rich, picky when scarce.",
  bid(view) {
    const { order, ordersLeft, capacityLeft } = view;
    if (headroom(view) < 1) return null;
    const scarcity = capacityLeft / Math.max(1, ordersLeft);
    if (scarcity < 0.45 && headroom(view) < 5) return null;
    const frac = scarcity > 1.1 ? 0.18 : scarcity > 0.7 ? 0.38 : 0.55;
    return clampBid(order.cost + Math.max(1, Math.round(headroom(view) * frac)), view);
  },
};
// Taktik v2 — v1 plus endgame dump + opponent-aware undercut from revealed history.
export const taktikV2Bot = {
  id: "taktik-v2", name: "Taktik", version: "v2", style: "ADAPTIVE+", color: "#b18cff",
  blurb: "v1 + endgame capacity dump + undercuts the rival's revealed bid pattern.",
  bid(view) {
    const { order, ordersLeft, capacityLeft, seat, history } = view;
    if (headroom(view) < 1) return null;
    if (ordersLeft <= 3 && capacityLeft >= order.size) return clampBid(order.cost + 1, view);
    const scarcity = capacityLeft / Math.max(1, ordersLeft);
    if (scarcity < 0.45 && headroom(view) < 5) return null;
    let frac = scarcity > 1.1 ? 0.18 : scarcity > 0.7 ? 0.38 : 0.55;
    const rivalBids = history.filter((r) => r.playing === view.playing)
      .map((r) => (seat === "A" ? r.bidB : r.bidA)).filter((b) => Number.isInteger(b));
    if (rivalBids.length >= 4) {
      const avgMargin = rivalBids.reduce((s, b) => s + b, 0) / rivalBids.length;
      if (avgMargin > order.cost + headroom(view) * 0.6) frac = Math.min(0.8, frac + 0.15);
    }
    return clampBid(order.cost + Math.max(1, Math.round(headroom(view) * frac)), view);
  },
};
// Zufall-fix — seeded pseudo-random: same seed + seat + order = same bid, always.
export const zufallBot = {
  id: "zufall-fix", name: "Zufall-fix", version: "v1", style: "SEEDED RANDOM", color: "#ff6b9d",
  blurb: "Seeded pseudo-random bids — deterministic for a given seed.",
  bid(view) {
    const rng = makeRng("zufall:" + view.seed + ":" + view.playing + ":" + view.seat + ":" + view.order.index);
    if (rng() < 0.18) return null;
    const span = Math.max(1, headroom(view));
    return clampBid(view.order.cost + 1 + Math.floor(rng() * span), view);
  },
};
// Geiz — the miser: only fat orders, bids just under the ceiling.
export const geizBot = {
  id: "geiz", name: "Geiz", version: "v1", style: "MISER", color: "#9be15d",
  blurb: "Only fat orders (headroom ≥ 8), bids ceiling−1 and waits.",
  bid(view) {
    if (headroom(view) < 8) return null;
    return clampBid(view.order.ceiling - 1, view);
  },
};
// Falke — the sniper: ignores everything except high-density orders, then strikes low.
export const falkeBot = {
  id: "falke", name: "Falke", version: "v1", style: "SNIPER", color: "#ff7847",
  blurb: "Snipes only profit-dense orders (≥3.2/unit), bids cost+2 to take them.",
  bid(view) {
    if (perUnit(view) < 3.2) return null;
    return clampBid(view.order.cost + 2, view);
  },
};
// Schild — the shield: defends small orders at a high price, concedes the rest.
export const schildBot = {
  id: "schild", name: "Schild", version: "v1", style: "DEFENDER", color: "#4dd0e1",
  blurb: "Defends size ≤2 orders near the ceiling; lets big orders go.",
  bid(view) {
    if (view.order.size > 2 || headroom(view) < 4) return null;
    return clampBid(view.order.ceiling - 2, view);
  },
};
// Waage — the scale: targets a fixed profit per capacity unit, nothing else.
export const waageBot = {
  id: "waage", name: "Waage", version: "v1", style: "PER-UNIT", color: "#ffd54f",
  blurb: "Bids cost + 2 per unit; passes if the ceiling cannot pay that rate.",
  bid(view) {
    const target = view.order.cost + 2 * view.order.size;
    if (target > view.order.ceiling) return null;
    return clampBid(target, view);
  },
};
// Blitz — front-loads: grabs everything early, then coasts on leftover capacity.
export const blitzBot = {
  id: "blitz", name: "Blitz", version: "v1", style: "FRONT-LOAD", color: "#f06292",
  blurb: "Cost+1 blitz for the first 12 orders, then only headroom ≥ 6.",
  bid(view) {
    if (view.order.index <= 12) return clampBid(view.order.cost + 1, view);
    if (headroom(view) < 6) return null;
    return clampBid(view.order.cost + Math.round(headroom(view) * 0.5), view);
  },
};
// Sparfuchs — the saver: hoards capacity for the endgame, dumps it late.
export const sparfuchsBot = {
  id: "sparfuchs", name: "Sparfuchs", version: "v1", style: "ENDGAME", color: "#aed581",
  blurb: "Passes until order 16 (unless headroom ≥ 11), then spends it all.",
  bid(view) {
    if (view.order.index < 16 && headroom(view) < 11) return null;
    if (view.ordersLeft <= 5) return clampBid(view.order.cost + 1, view);
    return clampBid(view.order.cost + Math.max(1, Math.round(headroom(view) * 0.35)), view);
  },
};
// Anker — the anchor: one fixed margin on every order, win or lose, no adaptation.
export const ankerBot = {
  id: "anker", name: "Anker", version: "v1", style: "FIXED MARGIN", color: "#90a4ae",
  blurb: "Anchors at cost+4 on every order it can carry. Never adjusts.",
  bid(view) { return clampBid(view.order.cost + 4, view); },
};

export const BUILTIN_BOTS = [sprintBot, margeBot, taktikBot, zufallBot, geizBot, taktikV2Bot,
  falkeBot, schildBot, waageBot, blitzBot, sparfuchsBot, ankerBot];
export const BUILTIN_BOT_COUNT = BUILTIN_BOTS.length; // twelve reference bots ship with the app
export const VERSIONED_BOTS = [sprintBot, sprintV2Bot, taktikBot, taktikV2Bot, margeBot, zufallBot, falkeBot, geizBot];
// Roster groups for the codex screen: how each archetype family plays.
export const ROSTER_GROUPS = [
  { label: "Volume & tempo", ids: ["sprint", "blitz", "sparfuchs"] },
  { label: "Margin & patience", ids: ["marge", "geiz", "anker", "waage"] },
  { label: "Adaptive & targeted", ids: ["taktik", "taktik-v2", "falke", "schild"] },
  { label: "Chaos baseline", ids: ["zufall-fix"] },
];
export function botById(id) {
  return [...BUILTIN_BOTS, sprintV2Bot].find((b) => b.id === id) || BUILTIN_BOTS[0];
}
export const BOT_INTERFACE_DOC = [
  "function bid(view) -> integer bid | null (pass)",
  "view.order        { index 1..30, size 1..5, ceiling 8..28, cost = 3*size }",
  "view.ordersLeft   orders remaining incl. this one (30..1)",
  "view.capacityLeft your remaining capacity (starts 24 each playing)",
  "view.score        your running score in this playing",
  "view.seat         'A' | 'B'  (Seat A wins equal bids — fixed priority)",
  "view.seed / view.playing / view.history  revealed rows so far",
  "Valid bid: integer, cost < bid <= ceiling, capacityLeft >= size.",
  "Lowest valid bid wins; winner earns bid - cost, spends size capacity.",
].join("\n");
export { START_CAPACITY };
