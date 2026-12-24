// SSE's side of the card game. The game is its own page (cards.html) in its
// own web view, laid over this one while the Cards tab is open. SSE sends it
// prices, trade checks and settings, and never touches the collection while
// the game's page is running. Loaded before app.js, which fills in the rest.
const cardGame = { stage: "off", wanted: false, open: false, front: false, sent: null, timer: undefined };
const cardAsks = new Map();

function sendToCards(msg) {
  window.chrome?.webview?.postMessage({ type: "cards-link", msg });
}
function askCards(op, data, wait = 15000) {
  return new Promise((resolve, reject) => {
    const id = uid(), timer = setTimeout(() => { cardAsks.delete(id); reject(new Error("The card game did not answer")); }, wait);
    cardAsks.set(id, { resolve, reject, timer });
    sendToCards({ ask: { id, op, data } });
  });
}

// --- the collection's move into its own save, once
function withoutCards(saved) {
  const { poe2Cards, ...rest } = saved;
  // A kill keeps its loot. Only its card reward moves.
  if (Array.isArray(rest.logs)) rest.logs = rest.logs.map(row => {
    if (!row?.uniqueBox) return row;
    const { uniqueBox, ...kill } = row;
    return kill;
  });
  return rest;
}
async function moveCardsOut() {
  await cardCopyDone;
  if (localStorage.getItem(CARD_LEDGER_KEY) !== null) return;
  const cards = cardsInSave(state);
  if (!cards) return;
  const ledger = JSON.stringify({ sseCardBackup: 1, poe2Cards: cards });
  // Put a checked copy on disk first. Without one, nothing moves.
  await webviewJson({ type: "cards-backup", json: ledger }, 20000, "The card backup took too long");
  if (localStorage.getItem(CARD_LEDGER_KEY) !== null) return;
  const before = localStorage.getItem(STORAGE_KEY);
  const lean = JSON.stringify(withoutCards(standaloneBeta ? JSON.parse(before || "{}") : state));
  try {
    localStorage.setItem(CARD_LEDGER_KEY, ledger);
    localStorage.setItem(STORAGE_KEY, lean);
  } catch {
    // There was no room for both copies. Make room first, then add the cards.
    localStorage.removeItem(CARD_LEDGER_KEY);
    try {
      localStorage.setItem(STORAGE_KEY, lean);
      localStorage.setItem(CARD_LEDGER_KEY, ledger);
    } catch (error) {
      localStorage.removeItem(CARD_LEDGER_KEY);
      if (before !== null) localStorage.setItem(STORAGE_KEY, before);
      throw error;
    }
  }
  state = withoutCards(state);
}

// --- backups. Ask the game while it runs, and read its save while it doesn't.
async function readCards() {
  if (cardGame.stage === "starting") await cardGame.settled;
  if (cardGame.stage === "ready") return askCards("snapshot");
  const copy = await newerCardCopy();
  const saved = JSON.parse(copy ?? localStorage.getItem(CARD_LEDGER_KEY) ?? "null");
  return cardBackupSnapshot(saved || state);
}
async function replaceCards(cards) {
  if (cardGame.stage === "starting") await cardGame.settled;
  if (cardGame.stage === "ready") return askCards("replace", cards);
  const copy = await newerCardCopy().catch(() => null);
  await moveCardsOut();
  const saved = JSON.parse(copy ?? localStorage.getItem(CARD_LEDGER_KEY) ?? "null");
  const poe2Cards = preservePackClaims(readCardBackup({ sseCardBackup: 1, poe2Cards: cards }), saved?.poe2Cards);
  const json = JSON.stringify({ sseCardBackup: 1, poe2Cards });
  const { number, alone } = storeCardSave(json, () => localStorage.setItem(CARD_LEDGER_KEY, json));
  if (!await keepCardCopy(json, number, alone) && alone) throw new Error("The cards could not be saved");
}
// Save the last seconds of play time before the window closes or restarts.
function settleCards() {
  return cardGame.stage === "ready" ? askCards("flush", undefined, 1000).catch(() => {}) : Promise.resolve();
}

// --- starting and stopping the game's page
function manageCardGame() {
  if (!window.chrome?.webview) return;
  if (!cardsEnabled()) {
    cardTradeQueue.clear();
    if (cardGame.stage === "ready") pushCards(); // It saves, then says it is idle.
    return;
  }
  if (cardGame.stage === "ready") pushCards();
  if (cardGame.stage !== "off") return;
  cardGame.stage = "starting";
  cardGame.settled = new Promise(resolve => { cardGame.settle = resolve; });
  moveCardsOut().then(() => window.chrome.webview.postMessage({ type: "cards-start" })).catch(error => {
    console.warn("The card collection could not move", error);
    cardGame.stage = "failed";
    cardGame.settle();
    paintCardsClosed("Couldn’t back up your cards, so nothing was changed.");
  });
}
async function cardGameReady() {
  // The game's page can also restart by itself. Send everything again.
  await loadPoe2Script("unique-vault-data.js").catch(() => {});
  cardGame.stage = "ready";
  cardGame.sent = { tables: {}, checks: new Map(), quotes: new Map(), icons: new Map(), shell: {} };
  cardGame.open = false;
  pushCards([]);
  if (cardGame.wanted) openCardGame();
  clearInterval(cardGame.timer);
  cardGame.timer = setInterval(pushCards, 1000);
  watchShell();
  cardGame.settle?.();
}
function cardGameIdle() {
  if (cardsEnabled()) return pushCards([]);
  clearInterval(cardGame.timer);
  cardGame.stage = "off";
  cardGame.open = false;
  syncCardView();
  window.chrome.webview.postMessage({ type: "cards-stop" });
}

// --- what the game needs to know. Only changes are sent.
function changed(name, value) {
  const text = JSON.stringify(value);
  if (cardGame.sent[name] === text) return false;
  cardGame.sent[name] = text;
  return true;
}
function changedEntries(name, map) {
  const sent = cardGame.sent[name], out = [];
  for (const [key, entry] of map) if (sent.get(key) !== entry) { sent.set(key, entry); out.push([key, entry]); }
  return out;
}
function cardIconFor(name) {
  const src = lookupIcon(name) || "";
  cardGame.sent.icons.set(name, src);
  return src;
}
function pushCards(refresh) {
  if (cardGame.stage !== "ready") return;
  const { sent } = cardGame, msg = {};
  const settings = { enabled: state.poe2CardsEnabled === true, game: activeGame(), league: activeGame() === "poe2" ? cardLeague() : "",
    smooth: state.poe2SmoothTurns === true, reduced: state.poe2ReducedEffects === true };
  if (changed("settings", settings)) msg.settings = settings;
  if (changed("visible", companionVisible)) msg.visible = companionVisible;
  if (changed("minimized", windowMinimized)) msg.minimized = windowMinimized;
  if (cardsEnabled()) {
    const { league, fetchedAt, exaltedPerDivine, chaosPerDivine, status, filling = false, error = "", retryAt = 0 } = cardPrices();
    const about = { league, fetchedAt, exaltedPerDivine, chaosPerDivine, status, filling, error, retryAt };
    const kinds = ["Currency", ...cardFeedTypes], tables = cardPrices().tables || {};
    if (kinds.some(kind => sent.tables[kind] !== tables[kind])) {
      sent.tables = Object.fromEntries(kinds.map(kind => [kind, tables[kind]]));
      msg.prices = { ...about, tables: compactPriceTables(sent.tables, "bare") };
      changed("about", about);
      // New prices can also bring new pictures.
      const icons = {}, names = new Set([...(window.SSEUniqueCatalog || []).map(item => item.name), ...sent.icons.keys()]);
      for (const name of names) {
        const last = sent.icons.get(name), src = cardIconFor(name);
        if (src !== (last ?? "")) icons[name] = src;
      }
      if (Object.keys(icons).length) msg.icons = icons;
    } else if (changed("about", about)) msg.prices = about;
    loadUniqueQuotes();
    const trade = {}, checks = changedEntries("checks", cardTradeChecks), quotes = changedEntries("quotes", uniqueQuotes);
    if (checks.length) trade.checks = checks;
    if (quotes.length) trade.quotes = quotes;
    const pace = { start: cardPriceStart(), automatic: cardTradeStart(true), manual: cardTradeStart(false),
      revision: cardPriceRevision, blocked: bossUnidBlocked };
    if (changed("pace", pace)) Object.assign(trade, pace);
    const queued = [...cardTradeQueue.keys()];
    if (changed("queued", queued)) trade.queued = queued;
    if (Object.keys(trade).length) msg.trade = trade;
  }
  if (Array.isArray(refresh)) msg.refresh = refresh;
  if (Object.keys(msg).length) sendToCards(msg);
}

// --- the title bar, menu and messages, which the game shows as its own
const shellParts = [".win-chrome", "#app-menu", "#toast"];
let shellWatch;
function sendShell() {
  if (cardGame.stage !== "ready") return;
  const parts = {}, { sent } = cardGame, root = document.documentElement;
  for (const part of shellParts) {
    const html = document.querySelector(part).outerHTML;
    if (sent.shell[part] !== html) parts[part] = sent.shell[part] = html;
  }
  const shell = {};
  if (Object.keys(parts).length) shell.parts = parts;
  const look = Object.fromEntries([...root.attributes].filter(a => a.name !== "lang").map(a => [a.name, a.value]));
  if (changed("root", look)) shell.root = look;
  const body = [...document.body.classList].filter(name => name !== "cards-over" && !name.startsWith("view-")).join(" ");
  if (changed("body", body)) shell.body = body;
  if (Object.keys(shell).length) sendToCards({ shell });
}
function watchShell() {
  sendShell();
  if (shellWatch) return;
  shellWatch = new MutationObserver(sendShell);
  for (const part of shellParts) shellWatch.observe(document.querySelector(part), { subtree: true, childList: true, attributes: true, characterData: true });
  shellWatch.observe(document.documentElement, { attributes: true });
  shellWatch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  // A question from SSE itself must not open behind the game.
  new MutationObserver(syncCardView).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "hidden"] });
}

// --- showing the game over the Cards tab
function openCardGame() {
  window.chrome.webview.postMessage({ type: "cards-view", prepare: true });
  sendToCards({ show: true });
}
function syncCardView() {
  const wanted = cardsEnabled() && ui.view === "cards";
  if (cardGame.wanted !== wanted) {
    cardGame.wanted = wanted;
    cardGame.open = false;
    if (cardGame.stage === "ready") {
      if (wanted) openCardGame();
      else sendToCards({ show: false });
    }
  }
  const covered = !!document.querySelector("dialog[open], #price-overlay:not([hidden])");
  const front = cardGame.open && !covered;
  if (cardGame.front === front) return;
  cardGame.front = front;
  document.body.classList.toggle("cards-over", front);
  if (front) {
    window.chrome.webview.postMessage({ type: "cards-view", visible: true });
    return;
  }
  // Let this page draw the next view before the game steps aside.
  let done = false;
  const aside = () => {
    if (done) return;
    done = true;
    if (!cardGame.front) window.chrome?.webview?.postMessage({ type: "cards-view", visible: false });
  };
  requestAnimationFrame(() => requestAnimationFrame(aside));
  setTimeout(aside, 120);
}
function openUniqueVault(main) {
  if (!cardsEnabled() || ui.view !== "cards" || main.querySelector("[data-cards-loading]")) return;
  if (!window.chrome?.webview) {
    main.innerHTML = '<p data-cards-loading>Cards opens in the SSE desktop app.</p>';
    return;
  }
  if (cardGame.stage === "failed") return paintCardsClosed("Couldn’t back up your cards, so nothing was changed.");
  main.innerHTML = '<p class="muted" role="status" data-cards-loading>Opening collection…</p>';
}
function paintCardsClosed(text) {
  const main = document.getElementById("main");
  if (ui.view !== "cards" || !cardsEnabled()) return;
  main.innerHTML = '<p role="alert" data-cards-loading>' + esc(text) + ' Your cards are safe.</p><button type="button" class="btn">Try again</button>';
  main.querySelector("button").onclick = () => {
    main.replaceChildren();
    openAgain();
    openUniqueVault(main);
  };
}
function openAgain() {
  if (cardGame.stage === "failed") cardGame.stage = "off";
  if (cardGame.stage === "ready") openCardGame();
  else manageCardGame();
}

// --- news from the game
async function answerCards({ id, op, data }) {
  let reply = { id, ok: true };
  try {
    const item = window.SSEUniqueCatalog?.find(row => row.id === data.id);
    if (op !== "check" || !item) throw new Error("Unknown request");
    await checkUniqueTrade(item, data.automatic === true, true, data.gap === true);
    pushCards();
  } catch (error) {
    reply = { id, ok: false, error: String(error?.message || error) };
  }
  sendToCards({ reply });
}
function hearCards(msg) {
  if (msg.ready) void cardGameReady();
  if (msg.failed) {
    cardGame.stage = "failed";
    cardGame.settle?.();
    paintCardsClosed("Couldn’t start the card game.");
  }
  if (cardGame.stage !== "ready") return;
  if (msg.idle) cardGameIdle();
  if (msg.badge !== undefined) {
    const badge = document.querySelector("[data-pack-count]"), n = msg.badge;
    badge.hidden = !n;
    badge.textContent = n;
    badge.setAttribute("aria-label", n + (n === 1 ? " sealed pack" : " sealed packs"));
  }
  if (msg.toast) showToast(msg.toast);
  if (msg.opened === true && cardGame.wanted) {
    cardGame.open = true;
    syncCardView();
  }
  if (msg.opened === false && cardGame.wanted) paintCardsClosed("Couldn’t open the collection.");
  if (msg.icon) sendToCards({ icons: { [msg.icon]: cardIconFor(msg.icon) } });
  if (msg.cacheReady === cardLeague()) {
    cardPriceStart(true);
    pushCards();
  }
  if (msg.queue) {
    const { id, gap } = msg.queue, item = window.SSEUniqueCatalog?.find(row => row.id === id);
    if (item) queueCardTrade(item, () => true, gap === true);
    changed("queued", null); // Answer even when nothing was added.
    pushCards();
  }
  if (msg.unqueue) for (const id of msg.unqueue)
    for (const [key, { item }] of cardTradeQueue) if (item.id === id) cardTradeQueue.delete(key);
  if (msg.click) document.querySelector(msg.click.part)?.querySelectorAll("button")[msg.click.index]?.click();
  if (msg.ask) void answerCards(msg.ask);
  if (msg.reply) {
    const { id, ok, value, error } = msg.reply, wait = cardAsks.get(id);
    if (!wait) return;
    cardAsks.delete(id);
    clearTimeout(wait.timer);
    if (ok) wait.resolve(value);
    else wait.reject(new Error(error));
  }
}
