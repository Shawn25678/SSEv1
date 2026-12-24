// The card game's page. It owns the collection and everything on the table.
// SSE owns prices, trade checks, settings and the window. The two only talk
// through sendToApp() here and card-link.js in SSE.
let state = { activeGame: "poe2", poe2CardsEnabled: false, logs: [] };
let companionVisible = false, windowMinimized = false;
const ui = { view: "" };
const prices = { league: "", fetchedAt: 0, tables: {}, status: "idle" };

function sendToApp(msg) {
  window.chrome?.webview?.postMessage({ type: "cards-link", msg });
}
function showToast(text) {
  sendToApp({ toast: String(text) });
}
let league = "";
const leagueId = () => league, cardLeague = leagueId;

// --- the save
let cardsBack = null;
function loadCards() {
  const saved = JSON.parse(cardsBack ?? localStorage.getItem(CARD_LEDGER_KEY) ?? "null");
  cardsBack = null;
  return saved?.poe2Cards && typeof saved.poe2Cards === "object" ? saved.poe2Cards : undefined;
}
let cardAloneAt = 0, cardFileAt = 0;
function save(clockOnly = false, leaving = false) {
  const json = JSON.stringify({ sseCardBackup: 1, poe2Cards: { ...state.poe2Cards, packs: timedCardPacks() } });
  const { number, alone } = storeCardSave(json, storeCards), now = Date.now();
  // Play time alone is saved all the time and isn't worth the extra writing.
  if (clockOnly === true && !(alone && (leaving || Math.abs(now - cardAloneAt) >= 120000))) return;
  void keepCardCopy(json, number, alone);
  if (!alone) return;
  cardAloneAt = now;
  if (Math.abs(now - cardFileAt) < 600000) return;
  cardFileAt = now;
  window.chrome?.webview?.postMessage({ type: "cards-keep", json });
}
function storeCards(json) {
  try {
    localStorage.setItem(CARD_LEDGER_KEY, json);
  } catch (error) {
    if (error?.name !== "QuotaExceededError") throw error;
    // SSE's price copies share this space. Reclaim the redundant ones first.
    // Retry the same snapshot, never the transaction, and let the caller roll
    // back if it still won't fit.
    for (const key of [BOSS_PRICE_CACHE_KEY, PRICE_CACHE_KEY, ICON_CACHE_KEY]) {
      if (localStorage.getItem(key) === null) continue;
      localStorage.removeItem(key);
      try {
        localStorage.setItem(CARD_LEDGER_KEY, json);
        return;
      } catch (retry) {
        if (retry?.name !== "QuotaExceededError") throw retry;
      }
    }
    throw error;
  }
}
// Replace the collection with a backup. Either all of it changes or none does.
function replaceCards(cards) {
  const before = state;
  state = { ...state, poe2Cards: preservePackClaims(readCardBackup({ sseCardBackup: 1, poe2Cards: cards }), state.poe2Cards) };
  try { save(); }
  catch (error) { state = before; throw error; }
  syncCardClock();
  paintPackCount();
  window.SSEVault?.refresh(true);
}

// --- prices and trade checks, as SSE last sent them
const cardTradeChecks = new Map(), uniqueQuotes = new Map(), cardWanted = new Map(), cardIcons = new Map();
let cardTradeQueue = new Set(), cardPriceRevision = 0, bossUnidBlocked = false;
const cardPace = { start: Infinity, automatic: 0, manual: 0 };
function loadUniqueQuotes() { /* SSE keeps the stored quotes and sends them. */ }
function cardPriceStart(complete = false) {
  if (complete && cardPace.start !== 0 && league) {
    cardPace.start = 0;
    sendToApp({ cacheReady: league });
  }
  return cardPace.start;
}
const cardTradeStart = (automatic = true) => automatic ? cardPace.automatic : cardPace.manual;
function lookupIcon(name) {
  if (!name) return "";
  if (!cardIcons.has(name)) {
    cardIcons.set(name, "");
    sendToApp({ icon: name });
  }
  return cardIcons.get(name);
}
// SSE runs the shared queue and keeps to the trade limits. A card leaves the
// queue as soon as the game no longer needs its price.
function queueCardTrade(item, eligible, gap = false) {
  if (!cardsEnabled() || (!gap && ui.view !== "cards") || bossUnidBlocked ||
      window.navigator?.onLine === false || !cardTradeDue(item, gap)) return;
  const key = uniqueTradeKey(leagueId(), item.name, item.base), previous = uniqueQuotes.get(key);
  if (!leagueId() || previous?.pending || previous?.retryAt > Date.now()) return;
  if (cardWanted.has(item.id) && (!gap || cardWanted.get(item.id).gap)) return;
  cardWanted.set(item.id, { item, eligible, gap });
  cardTradeQueue.add(key);
  sendToApp({ queue: { id: item.id, gap } });
}
function dropUnwanted() {
  const dropped = [];
  for (const [id, { item, eligible, gap }] of cardWanted)
    if ((!gap && ui.view !== "cards") || !cardTradeDue(item, gap) || !eligible(item)) {
      cardWanted.delete(id);
      dropped.push(id);
    }
  if (dropped.length) sendToApp({ unqueue: dropped });
}
const checkUniqueTrade = (item, automatic, card, gap = false) => askApp("check", { id: item.id, automatic, gap }, 60000);

// --- questions that need an answer, in both directions
const appAsks = new Map();
function askApp(op, data, wait) {
  return new Promise((resolve, reject) => {
    const id = uid(), timer = setTimeout(() => { appAsks.delete(id); reject(new Error("SSE did not answer")); }, wait);
    appAsks.set(id, { resolve, reject, timer });
    sendToApp({ ask: { id, op, data } });
  });
}
const answers = {
  // Bring the clock up to date first, so nothing earned is left out.
  snapshot() {
    if (cardsEnabled()) syncCardClock(true);
    return cardBackupSnapshot(state);
  },
  async replace(cards) {
    replaceCards(cards);
    await cardCopyDone;
  },
  async flush() {
    if (cardsEnabled()) syncCardClock(true);
    await cardCopyDone;
  }
};
async function answer({ id, op, data }) {
  try { sendToApp({ reply: { id, ok: true, value: await answers[op](data) } }); }
  catch (error) { sendToApp({ reply: { id, ok: false, error: String(error?.message || error) } }); }
}

// --- showing and leaving the table
async function showCards(show) {
  const main = document.getElementById("main");
  if (!show) {
    // Let the vault release its animation loop, graphics and decoded artwork
    // while its host is still connected.
    ui.view = "";
    window.SSEVault?.refresh();
    main.replaceChildren();
    return;
  }
  ui.view = "cards";
  try {
    await Promise.all([ensurePoe2Items(), loadCardSystem()]);
    if (cardsEnabled() && ui.view === "cards") await window.SSEVault.open();
    // Say so once the first picture is drawn, or soon after if none can be.
    await new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
      setTimeout(resolve, 400);
    });
    if (ui.view === "cards") sendToApp({ opened: true });
  } catch (error) {
    console.warn("Unique collection unavailable", error);
    if (ui.view === "cards") sendToApp({ opened: false });
  }
}

// --- SSE's title bar, menu and messages, drawn from what SSE sends
const shellParts = [".win-chrome", "#app-menu", "#toast"];
function paintShell({ parts, root, body }) {
  for (const [part, html] of Object.entries(parts || {})) {
    const old = document.querySelector(part), buttons = [...old.querySelectorAll("button")];
    const focused = buttons.indexOf(document.activeElement);
    old.outerHTML = html;
    if (focused >= 0) document.querySelector(part).querySelectorAll("button")[focused]?.focus({ preventScroll: true });
  }
  if (root) for (const [name, value] of Object.entries(root)) document.documentElement.setAttribute(name, value);
  if (body !== undefined) document.body.className = body + " view-cards";
}
document.addEventListener("click", event => {
  const button = event.target.closest?.("button");
  const part = button && shellParts.find(p => button.closest(p));
  if (!part) return;
  event.preventDefault();
  sendToApp({ click: { part, index: [...button.closest(part).querySelectorAll("button")].indexOf(button) } });
});
document.addEventListener("mousedown", event => {
  if (event.button !== 0 || !event.target.closest("[data-win-drag]")) return;
  event.preventDefault();
  window.chrome?.webview?.postMessage({ type: "window-drag" });
});
document.addEventListener("contextmenu", event => event.preventDefault());

// --- news from SSE. Every part is optional and the order matters.
let started = false;
function hearApp(msg) {
  if (msg.shell) paintShell(msg.shell);
  if (msg.settings) {
    const next = msg.settings;
    const enabled = next.enabled === true && next.game === "poe2";
    if (!enabled && cardsEnabled()) syncCardClock(true);
    state.activeGame = next.game;
    state.poe2CardsEnabled = next.enabled === true;
    state.poe2SmoothTurns = next.smooth === true;
    state.poe2ReducedEffects = next.reduced === true;
    if (league !== next.league) {
      league = next.league;
      cardWanted.clear();
    }
    if (started && !enabled) {
      manageCardClock();
      sendToApp({ idle: true });
    }
  }
  if (msg.visible !== undefined && msg.visible !== companionVisible) {
    companionVisible = msg.visible;
    document.dispatchEvent(new Event("sse-companion-visibility"));
  }
  if (msg.minimized !== undefined && msg.minimized !== windowMinimized) {
    windowMinimized = msg.minimized;
    document.documentElement?.toggleAttribute("data-minimized", windowMinimized);
    document.dispatchEvent(new Event("sse-companion-visibility"));
  }
  if (msg.prices) {
    const { tables, ...rest } = msg.prices;
    Object.assign(prices, rest);
    if (tables) prices.tables = tables;
  }
  if (msg.icons) for (const [name, src] of Object.entries(msg.icons)) cardIcons.set(name, src);
  if (msg.trade) {
    const { checks, quotes, queued, start, automatic, manual, revision, blocked, fresh } = msg.trade;
    if (fresh) { cardTradeChecks.clear(); uniqueQuotes.clear(); }
    for (const [key, entry] of checks || []) cardTradeChecks.set(key, entry);
    for (const [key, entry] of quotes || []) uniqueQuotes.set(key, entry);
    if (queued) {
      cardTradeQueue = new Set(queued);
      for (const [id, { item }] of cardWanted)
        if (!cardTradeQueue.has(uniqueTradeKey(leagueId(), item.name, item.base))) cardWanted.delete(id);
    }
    // Infinity has no JSON form. A missing start means no league yet.
    if (start !== undefined) cardPace.start = start ?? Infinity;
    if (automatic !== undefined) cardPace.automatic = automatic;
    if (manual !== undefined) cardPace.manual = manual;
    if (revision !== undefined) cardPriceRevision = revision;
    if (blocked !== undefined) bossUnidBlocked = blocked;
  }
  if (msg.settings && !started) {
    started = true;
    state.poe2Cards = loadCards();
    paintPackCount();
    setInterval(dropUnwanted, 1000);
  }
  if (msg.settings && cardsEnabled()) {
    manageCardClock();
    void ensurePoe2Items();
    paintPackCount();
  }
  if (msg.refresh) window.SSEVault?.refresh(...msg.refresh);
  if (msg.show !== undefined) void showCards(msg.show);
  if (msg.ask) void answer(msg.ask);
  if (msg.reply) {
    const { id, ok, value, error } = msg.reply, wait = appAsks.get(id);
    if (!wait) return;
    appAsks.delete(id);
    clearTimeout(wait.timer);
    if (ok) wait.resolve(value);
    else wait.reject(new Error(error));
  }
}
window.chrome?.webview?.addEventListener("message", event => {
  const msg = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
  // The news waits until the newest save is known.
  if (msg?.type === "cards-link") early ? early.push(msg.msg) : hearApp(msg.msg);
  else settleReply(msg);
});
window.addEventListener("pagehide", () => { if (cardsEnabled()) syncCardClock(true); });
document.addEventListener("visibilitychange", () => { if (cardsEnabled()) syncCardClock(document.hidden); });
let early = [];
sendToApp({ ready: true });
void newerCardCopy().then(json => {
  cardsBack = json;
  const waiting = early;
  early = null;
  for (const msg of waiting) hearApp(msg);
}, error => {
  // Never start with older cards. SSE offers to try again.
  console.warn("The card copy could not be read", error);
  sendToApp({ failed: true });
});
