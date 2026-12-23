// BotArena UI — Arena (live duel) · Replay · Leaderboard · Versions · Developer.
// Every screen is driven by the real duel engine; nothing here is hard-coded results.
import { runDuel, START_CAPACITY } from "./duel-engine.js";
import { BUILTIN_BOTS, VERSIONED_BOTS, botById, BOT_INTERFACE_DOC } from "./bots.js";
import { hashDuelLog, exportDuelLogJson, importDuelLogJson, explainRowForBot } from "./replay-log.js";
import { runRoundRobinLeague } from "./leaderboard.js";
import { compareBotVersions } from "./version-compare.js";

const params = new URLSearchParams(location.search);
const shot = params.get("shot") || "";
const state = {
  screen: shot === "replay" ? "replay" : shot === "leaderboard" ? "leaderboard"
    : shot === "versions" ? "versions" : "arena",
  botX: params.get("a") || "sprint",
  botY: params.get("b") || "taktik-v2",
  seed: params.get("seed") || "arena-42",
  step: Number(params.get("step") || (shot === "replay" ? 41 : 17)), // rows revealed 0..60
  playing: false, timer: null,
  verX: "taktik", verY: "taktik-v2",
  importNote: "",
};
let duel = runDuel(botById(state.botX), botById(state.botY), state.seed);
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botName = (id) => { const b = botById(id); return b.name + " " + b.version; };

function header() {
  const tabs = [["arena", "⚔ Arena"], ["replay", "↺ Replay"], ["leaderboard", "🏆 Leaderboard"],
    ["versions", "⇄ Versions"], ["developer", "</> Developer"]];
  return `<header><div><div class="logo"><b>BOT</b><span>ARENA</span></div>
    <div class="tag">sealed-bid duels for autonomous bots · deterministic replays</div></div>
    <nav>${tabs.map(([id, label]) => `<button data-screen="${id}" class="${state.screen === id ? "on" : ""}">${label}</button>`).join("")}</nav></header>
  <div class="rules">30 orders · size 1–5 · ceiling 8–28 · <b>cost 3 / unit</b> · each bot <b>24 capacity</b> ·
    <i>lowest valid bid wins</i> · equal bids → <b>Seat A priority</b> · no valid bid → nobody ·
    sequence played <b>twice, seats swapped</b></div>`;
}
function seedBar() {
  const opts = (sel) => BUILTIN_BOTS.map((b) =>
    `<option value="${b.id}" ${b.id === sel ? "selected" : ""}>${b.name} ${b.version}</option>`).join("");
  return `<div class="seedbar"><label>Bot X <select id="botX">${opts(state.botX)}</select></label>
    <label>Bot Y <select id="botY">${opts(state.botY)}</select></label>
    <label>Seed <input type="text" id="seed" value="${esc(state.seed)}" size="12"></label>
    <button class="btn primary" id="newDuel">▶ New duel</button>
    <div class="hashbox"><div class="lab">SEED · DUEL-LOG HASH</div>
    <div><span class="seedbig">${esc(state.seed)}</span> <span class="val">#${hashDuelLog(duel).slice(0, 13)}</span></div></div></div>`;
}
// State after `step` revealed rows (step 0 = before order 1).
function snapshot(step) {
  const rows = duel.rows;
  if (step <= 0) return { row: null, playing: 1, capX: 24, capY: 24, scoreX: 0, scoreY: 0 };
  const row = rows[Math.min(step, 60) - 1];
  const xIsA = row.seatA === duel.botX;
  return {
    row, playing: row.playing,
    capX: xIsA ? row.capA : row.capB, capY: xIsA ? row.capB : row.capA,
    scoreX: (row.playing === 2 ? duel.playing1.scoreA : 0) + (xIsA ? row.scoreA : row.scoreB),
    scoreY: (row.playing === 2 ? duel.playing1.scoreB : 0) + (xIsA ? row.scoreB : row.scoreA),
  };
}
function botPanel(botId, seatLabel, score, cap, bidHtml, isWinner) {
  const b = botById(botId);
  return `<div class="bot ${isWinner ? "win" : ""}">
    <div class="seat">${seatLabel}</div>
    <div class="botname" style="color:${b.color}">${b.name} <span class="botver">${b.version}</span></div>
    <div class="score">${score}<small> pts total</small></div>
    <div class="caplab">CAPACITY ${cap} / ${START_CAPACITY} units</div>
    <div class="capbar"><div class="capfill" style="width:${(cap / START_CAPACITY) * 100}%"></div></div>
    <div class="bid">${bidHtml}</div>
    <div class="caplab">${esc(b.blurb)}</div></div>`;
}
function bidHtml(row, side) {
  if (!row) return `<span class="sealed">🔒 sealed bid…</span>`;
  const bid = side === "A" ? row.bidA : row.bidB;
  const valid = side === "A" ? row.validA : row.validB;
  const reason = side === "A" ? row.reasonA : row.reasonB;
  if (bid === null) return `PASS <span class="invalid">(${esc(reason)})</span>`;
  return `BID <b>${bid}</b> ${valid ? "✓ valid" : `<span class="invalid">✗ ${esc(reason)}</span>`}`;
}
function orderStrip(step) {
  const playing = step > 30 ? 2 : 1;
  let cells = "";
  for (let i = 1; i <= 30; i++) {
    const row = duel.rows[(playing - 1) * 30 + i - 1];
    const revealed = (playing - 1) * 30 + i <= step;
    const cls = !revealed ? "" : row.winner === duel.botX ? "wx" : row.winner === duel.botY ? "wy" : "wn";
    const cur = (playing - 1) * 30 + i === step ? " cur" : "";
    cells += `<div class="${cls}${cur}">${i}</div>`;
  }
  return `<div class="strip">${cells}</div>
    <div class="caplab">Playing ${playing} of 2 — gold = ${esc(botName(duel.botX))} won · teal = ${esc(botName(duel.botY))} won · grey = nobody / not yet revealed</div>`;
}
function duelView(step, controlsHtml) {
  const s = snapshot(step);
  const row = s.row;
  const seatAId = row ? row.seatA : duel.botX;
  const seatBId = row ? row.seatB : duel.botY;
  const scoreOf = (id) => id === duel.botX ? s.scoreX : s.scoreY;
  const capOf = (id) => id === duel.botX ? s.capX : s.capY;
  const order = row || duel.orders[0];
  const verdict = !row ? "Bids are sealed. Reveal order 1 →"
    : row.winner ? `🏆 ${esc(botName(row.winner))} wins order ${row.index} <span class="plus">+${row.profit} pts</span><br><small>${esc(row.why)}</small>`
    : `∅ Nobody takes order ${row.index}<br><small>${esc(row.why)}</small>`;
  const finalLine = step >= 60
    ? `<div class="why">DUEL RESULT — ${esc(botName(duel.botX))} ${duel.totalX} : ${duel.totalY} ${esc(botName(duel.botY))} · ${duel.winner ? "🏆 " + esc(botName(duel.winner)) + " wins the duel" : "🤝 draw"}</div>` : "";
  return `<div class="duel">
    ${botPanel(seatAId, "SEAT A · tie priority", scoreOf(seatAId), capOf(seatAId), bidHtml(row, "A"), row && row.winner === seatAId)}
    <div class="order"><div class="ono">PLAYING ${s.playing}/2 · ORDER ${order.index} / 30</div>
      <div class="big">📦 × ${order.size}</div>
      <div class="nums"><div>SIZE<b>${order.size}</b></div><div>CEILING<b>${order.ceiling}</b></div><div>COST 3×${order.size}<b>${order.cost}</b></div></div>
      <div class="verdict">${verdict}</div></div>
    ${botPanel(seatBId, "SEAT B", scoreOf(seatBId), capOf(seatBId), bidHtml(row, "B"), row && row.winner === seatBId)}
  </div>${orderStrip(step)}${controlsHtml}${finalLine}`;
}
function controls() {
  return `<div class="controls">
    <button class="btn" id="back">⏮ Back</button>
    <button class="btn primary" id="playPause">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="btn" id="stepFwd">Step ⏭</button>
    <button class="btn" id="restart">↺ Restart</button>
    <span class="playing">Revealed <b>${state.step} / 60</b> orders (30 × 2 playings)</span>
    <span class="sp"></span>
    <button class="btn" id="toReplay">Open in Replay ↺</button></div>`;
}
function arenaScreen() {
  return `<section class="screen on">${seedBar()}${duelView(state.step, controls())}</section>`;
}
function replayScreen() {
  const row = duel.rows[Math.max(0, Math.min(state.step, 60) - 1)];
  return `<section class="screen on compact">
    <div class="replayhead"><div class="replayrow">
      <div><div class="lab">REPLAY · SEED</div><div class="seed52">${esc(state.seed)}</div></div>
      <div><div class="lab">DUEL-LOG HASH · same seed + same bots = same log, byte for byte</div>
      <div class="hash52">#${hashDuelLog(duel)}</div></div></div>
      <div class="sub">${esc(botName(duel.botX))} vs ${esc(botName(duel.botY))} · final ${duel.totalX} : ${duel.totalY} · ${duel.winner ? esc(botName(duel.winner)) + " won" : "draw"} · step ${state.step}/60</div></div>
    ${duelView(state.step, controls())}
    <div class="why">Why: ${esc(explainRowForBot(row, duel.botX))}</div></section>`;
}
function leaderboardScreen() {
  const league = runRoundRobinLeague(BUILTIN_BOTS);
  const rows = league.rows.map((r, i) => `<tr class="${i === 0 ? "champ" : ""}">
    <td>${i + 1}. <span class="dot" style="background:${r.bot.color}"></span><b>${r.bot.name} ${r.bot.version}</b></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td><td>${r.diff >= 0 ? "+" : ""}${r.diff}</td></tr>`).join("");
  return `<section class="screen on"><h2>🏆 Leaderboard — round-robin league</h2>
    <p class="sub">All ${BUILTIN_BOTS.length} built-in bots · each pair, both seat orders · seeds ${league.seeds.join(", ")} ·
    every duel = 30 orders × 2 playings, seats swapped · league points 3 / win, 1 / draw · deterministic table</p>
    <table><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Diff</th></tr>${rows}</table>
    <p class="sub" style="margin-top:12px">${league.fixtures.length} duels played by the real engine on load — change a bot, reload, the table moves.</p></section>`;
}
function versionsScreen() {
  const opps = [botById("sprint"), botById("marge"), botById("zufall-fix")];
  const cmp = compareBotVersions(botById(state.verX), botById(state.verY), opps);
  const opts = (sel) => VERSIONED_BOTS.map((b) =>
    `<option value="${b.id}" ${b.id === sel ? "selected" : ""}>${b.name} ${b.version}</option>`).join("");
  const per = cmp.perOpponent.map((p) => `<tr><td><span class="dot" style="background:${p.opponent.color}"></span><b>${p.opponent.name} ${p.opponent.version}</b></td>
    <td>${p.scoreX}</td><td>${p.scoreY}</td><td class="${p.diff >= 0 ? "pos" : "neg"}"><b>${p.diff >= 0 ? "+" : ""}${p.diff}</b></td></tr>`).join("");
  const changed = cmp.changedOrders.slice(0, 9).map((c) => `<tr>
    <td>${esc(botName(c.opponent))} · ${c.seed} · P${c.playing} #${c.index}</td>
    <td>📦${c.size} ceil ${c.ceiling} cost ${c.cost}</td>
    <td>${c.xBid ?? "pass"} → ${c.xResult} ${c.xProfit ? "+" + c.xProfit : ""}</td>
    <td>${c.yBid ?? "pass"} → ${c.yResult} ${c.yProfit ? "+" + c.yProfit : ""}</td>
    <td class="${c.delta >= 0 ? "pos" : "neg"}"><b>${c.delta >= 0 ? "+" : ""}${c.delta}</b></td></tr>`).join("");
  return `<section class="screen on"><h2>⇄ Version comparison — identical tasks</h2>
    <p class="sub">Version X and Y face the <b>same 3 opponents</b> on the <b>same 5 seeds</b> (${cmp.fixtures} duels each) — only the bot version changes.</p>
    <div class="seedbar"><label>Version X <select id="verX">${opts(state.verX)}</select></label>
      <label>Version Y <select id="verY">${opts(state.verY)}</select></label>
      <div class="hashbox"><div class="lab">TOTAL X → Y · DIFFERENCE</div>
      <div class="diffbig">${cmp.totalX} → ${cmp.totalY} <span class="${cmp.diff >= 0 ? "pos" : "neg"}">${cmp.diff >= 0 ? "+" : ""}${cmp.diff}</span></div></div></div>
    <div class="grid2"><div><table><tr><th>Opponent</th><th>X score</th><th>Y score</th><th>Diff</th></tr>${per}
      <tr><td><b>Duels won</b></td><td>${cmp.winsX}W ${cmp.drawsX}D</td><td>${cmp.winsY}W ${cmp.drawsY}D</td><td></td></tr></table>
      <pre>Developer: bid(view) -> integer | null (pass)
view.order {index,size,ceiling,cost} · ordersLeft
capacityLeft (24 start) · score · seat · history
Valid: cost &lt; bid ≤ ceiling, capacity ≥ size.
Log export/import + hash: Developer tab.</pre></div>
    <div><div class="caplab" style="margin-bottom:6px">ORDERS WHERE THE RESULT CHANGED (${cmp.changedOrders.length} total, biggest first)</div>
      <div class="scrollbox"><table><tr><th>Fixture · order</th><th>Order</th><th>X</th><th>Y</th><th>Δ</th></tr>${changed}</table></div></div></div></section>`;
}
function developerScreen() {
  return `<section class="screen on"><h2>&lt;/&gt; Developer page</h2>
    <p class="sub">A bot is a JavaScript function that receives the visible state and returns a bid or pass. No network, no build step — add a bot in <b>game/src/bots.js</b> and it joins every screen.</p>
    <div class="grid2"><div><pre>${esc(BOT_INTERFACE_DOC)}

export const myBot = {
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "Bids cost + half the headroom.",
  bid(view) {
    const { order, capacityLeft } = view;
    if (capacityLeft &lt; order.size) return null;
    const headroom = order.ceiling - order.cost;
    if (headroom &lt; 2) return null;
    return order.cost + Math.round(headroom / 2);
  },
};</pre></div>
    <div><div class="caplab">DUEL LOG — JSON EXPORT (seed ${esc(state.seed)}, hash #${hashDuelLog(duel)})</div>
      <textarea id="logBox" readonly>${esc(exportDuelLogJson(duel))}</textarea>
      <div class="controls"><button class="btn primary" id="downloadLog">⬇ Download log JSON</button>
      <button class="btn" id="copyLog">Copy</button></div>
      <div class="caplab" style="margin-top:14px">IMPORT A DUEL LOG — re-runs its seed and verifies byte-for-byte</div>
      <textarea id="importBox" placeholder="Paste a BotArena duel log JSON here…"></textarea>
      <div class="controls"><button class="btn primary" id="importLog">Import + verify</button>
      <span class="playing">${esc(state.importNote)}</span></div></div></div></section>`;
}
function render() {
  const screens = { arena: arenaScreen, replay: replayScreen, leaderboard: leaderboardScreen,
    versions: versionsScreen, developer: developerScreen };
  app.innerHTML = header() + screens[state.screen]() +
    `<footer>BotArena · offline static app · same seed + same bots = same duel log (#${hashDuelLog(duel)}) · Seat A tie priority, fixed</footer>`;
  wire();
}
function stopTimer() { if (state.timer) clearInterval(state.timer); state.timer = null; state.playing = false; }
function wire() {
  app.querySelectorAll("[data-screen]").forEach((b) => b.onclick = () => { stopTimer(); state.screen = b.dataset.screen; render(); });
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on("newDuel", () => {
    state.botX = document.getElementById("botX").value;
    state.botY = document.getElementById("botY").value;
    state.seed = document.getElementById("seed").value.trim() || "arena-42";
    duel = runDuel(botById(state.botX), botById(state.botY), state.seed);
    state.step = 0; stopTimer(); render();
  });
  on("stepFwd", () => { state.step = Math.min(60, state.step + 1); render(); });
  on("back", () => { stopTimer(); state.step = Math.max(0, state.step - 1); render(); });
  on("restart", () => { stopTimer(); state.step = 0; render(); });
  on("toReplay", () => { stopTimer(); state.screen = "replay"; render(); });
  on("playPause", () => {
    if (state.playing) { stopTimer(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true; render();
    state.timer = setInterval(() => {
      state.step = Math.min(60, state.step + 1);
      if (state.step >= 60) stopTimer();
      render();
    }, 650);
  });
  const vx = document.getElementById("verX"), vy = document.getElementById("verY");
  if (vx) vx.onchange = () => { state.verX = vx.value; render(); };
  if (vy) vy.onchange = () => { state.verY = vy.value; render(); };
  on("copyLog", () => { const t = document.getElementById("logBox"); t.select(); document.execCommand("copy"); });
  on("downloadLog", () => {
    const blob = new Blob([exportDuelLogJson(duel)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "botarena-duel-" + state.seed + ".json";
    a.click(); URL.revokeObjectURL(a.href);
  });
  on("importLog", () => {
    const res = importDuelLogJson(document.getElementById("importBox").value);
    if (res.ok) {
      duel = res.duel; state.seed = res.log.seed; state.botX = res.log.botX; state.botY = res.log.botY;
      state.step = 60; state.importNote = res.note + " Hash #" + res.hash;
    } else state.importNote = res.error;
    render();
  });
}
render();
