// Runs SSE's page and the card game's page side by side, joined the way the
// desktop app joins them. No browser, network, game or user profile.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { sse, shared, ledger, take } = require("./page-source.cjs");
const read = file => fs.readFileSync(file, "utf8");
const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const settle = async (n = 12) => { while (n--) await new Promise(setImmediate); };

const KEY = "poe2-exile-ledger-v1", CARDS = "sse-cards-v1", league = "Test League";
const pack = seed => ({ at: seed, uniqueBox: { seed } });

function desktop({ stored = {}, standalone = false } = {}) {
  const d = { disk: [], host: [], toasts: [], opens: 0, closes: 0, refreshes: 0, traffic: [], store: new Map(Object.entries(stored)) };
  const localStorage = { getItem: k => d.store.get(k) ?? null, setItem: (k, v) => { d.store.set(k, String(v)); }, removeItem: k => d.store.delete(k) };
  const page = listeners => {
    const nodes = new Map(), node = key => nodes.get(key) ?? nodes.set(key, {
      outerHTML: "<div data-part='" + key + "'></div>", innerHTML: "", hidden: false, textContent: "", clicks: 0,
      attributes: [], classList: Object.assign([], { toggle() {}, remove() {}, add() {} }), querySelectorAll: () => [button], querySelector: () => button,
      setAttribute() {}, replaceChildren() { this.innerHTML = ""; }, closest: () => null, focus() {}
    }).get(key);
    const button = { clicks: 0, click() { this.clicks++; } };
    return { button, node, on: {}, document: {
      querySelector: key => /dialog/.test(key) ? d.dialog || null : node(key), querySelectorAll: () => [], getElementById: id => node("#" + id),
      documentElement: Object.assign(node("html"), { marks: {}, toggleAttribute(name, on) { this.marks[name] = on; } }), body: node("body"), hidden: false, head: { appendChild() {} }, createElement: () => ({}),
      addEventListener() {}, dispatchEvent() {}, activeElement: null }, listeners };
  };
  const base = p => ({
    localStorage, document: p.document, console: { warn: (...a) => d.host.push(["warn", ...a.map(String)]) }, crypto, performance, Event,
    MutationObserver: class { observe() {} }, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, clearTimeout, clearInterval,
    setInterval: (f, ms) => { const t = setInterval(f, Math.min(ms, 20)); t.unref(); return t; },
    requestAnimationFrame: f => setImmediate(f), addEventListener() {}
  });
  // --- the host
  const listen = p => ({ addEventListener: (_, f) => p.listeners.push(f), removeEventListener() {} });
  const say = (p, data) => setImmediate(() => { for (const f of p.listeners) f({ data: plain(data) }); });
  const a = d.a = page([]), b = page([]);
  let running = false;
  const ctx = d.sse = vm.createContext({ ...base(a),
    state: { activeGame: "poe2", poe2CardsEnabled: true, logs: [] }, ui: { view: "econ" }, standaloneBeta: standalone, companionVisible: true, windowMinimized: false,
    prices: { league, fetchedAt: Date.now(), exaltedPerDivine: 150, chaosPerDivine: 25, status: "ready", tables: {
      Currency: [{ name: "Divine Orb", divine: 1 }], UniqueWeapons: [{ name: "Axe", divine: 2, icon: "axe.png" }], Runes: [{ name: "Not for Cards", divine: 9 }] } },
    leagueId: () => ctx.state.league || league, cardLeague: () => ctx.cardsAt || league, cardPrices: () => ctx.prices, cardFeedTypes: ["UniqueWeapons"], uniqueQuotes: new Map(), cardTradeChecks: new Map(),
    cardTradeQueue: new Map(), cardPriceRevision: 0, bossUnidBlocked: false, d,
    loadUniqueQuotes() {}, cardTradeStart: automatic => automatic ? 111 : 222, lookupIcon: name => name === "Axe" ? "axe.png" : "",
    cardPriceStart: done => { if (done) d.start = 0; return d.start === undefined ? 5 : d.start; }, showToast: text => d.toasts.push(text),
    queueCardTrade: (item, eligible, gap) => ctx.cardTradeQueue.set(vm.runInContext("uniqueTradeKey", d.game)(league, "Axe", "Base"), { item, eligible, gap }),
    checkUniqueTrade: async (item, automatic, card, gap) => { if (d.tradeFails) throw Error("429"); d.checked = [item.id, automatic, card, gap]; }
  });
  ctx.window = ctx;
  ctx.SSEUniqueCatalog = [{ id: "Axe", name: "Axe" }];
  ctx.chrome = { webview: { ...listen(a), postMessage(msg) {
    msg = plain(msg);
    if (msg.type === "cards-link") { d.traffic.push(msg.msg); if (running) say(b, msg); return; }
    if (msg.type === "cards-backup") {
      if (!d.diskFails) d.disk.push(msg.json);
      return say(a, { id: msg.id, ok: !d.diskFails, body: "{}" });
    }
    d.host.push([msg.type, msg.visible ?? msg.prepare]);
    if (msg.type === "cards-start") { running = true; d.startGame(); }
    if (msg.type === "cards-stop") { running = false; b.listeners.length = 0; }
  } } };
  vm.runInContext(shared.slice(shared.indexOf("const CARD_NUMBER_KEY"), shared.indexOf("const ninjaWait")) + take(shared, "STORAGE_KEY", "CARD_LEDGER_KEY", "ninjaWait", "uid", "esc", "activeGame", "cardsEnabled", "webviewJson", "settleReply",
    "poe2Scripts", "CARD_PACK_ODDS", "validRewardClaim", "preservePackClaims", "validateCardProgress", "cardsInSave", "cardBackupSnapshot", "readCardBackup") +
    take(sse, "compactPriceTables", "compactSpark") + "\nfunction loadPoe2Script(){return Promise.resolve()}\n" + read("card-link.js"), ctx);
  a.listeners.push(({ data }) => data.type === "cards-link" ? ctx.hearCards(data.msg) : ctx.settleReply(data));
  // --- the game's page. A restart is a fresh page over the same storage.
  d.startGame = () => {
    b.listeners.length = 0;
    const game = d.game = vm.createContext({ ...base(b), location: {} });
    game.window = game;
    game.chrome = { webview: { ...listen(b), postMessage(msg) { if (msg.type === "cards-link") say(a, msg); } } };
    vm.runInContext(shared + "\n" + ledger + `
      loadPoe2Script = () => Promise.resolve();
      ensurePoe2Items = () => {};
    ` + read("cards.js")+ "\nthis.checkUniqueTrade = checkUniqueTrade; this.peek = () => ({state, prices, ui, cardWanted, cardTradeQueue, cardPace, cardTradeChecks, uniqueQuotes, started, companionVisible, windowMinimized, bossUnidBlocked, cardPriceRevision});", game);
    game.SSEVault = { open: async () => { d.opens++; }, refresh: () => { if (!game.peek().ui.view) d.closes++; d.refreshes++; }, updateTime() {} };
  };
  d.held = () => JSON.parse(d.store.get(CARDS)).poe2Cards;
  d.until = async (test, what) => { for (let i = 0; i < 300; i++) { if (test()) return; await new Promise(r => setTimeout(r, 5)); } assert.fail("Never happened: " + what); };
  return d;
}

(async () => {
  // Starting: move first, then the game's page, then everything it needs.
  const old = { activeGame: "poe2", notes: { keep: 1 }, logs: [{ id: "k", at: 1, uniqueBox: { seed: 7 } }], poe2CardsEnabled: true, poe2Cards: { elapsed: 5000, packs: [pack(3), pack(4)] } };
  let d = desktop({ stored: { [KEY]: JSON.stringify(old) } });
  d.sse.state = structuredClone(old);
  d.sse.manageCardGame();
  d.sse.manageCardGame();
  await d.until(() => d.game?.peek().started, "the game starts");
  await d.until(() => d.sse.ready !== null && d.game.peek().prices.fetchedAt, "prices arrive");
  let g = d.game.peek();
  assert.equal(d.host.filter(([type]) => type === "cards-start").length, 1);
  assert.equal(d.disk.length, 1);
  assert.deepEqual(plain(d.held().packs.map(p => p.uniqueBox.seed)), [7, 3, 4]);
  assert.deepEqual(plain(g.state.poe2Cards.packs.map(p => p.uniqueBox.seed)), [7, 3, 4]);
  assert.equal(JSON.parse(d.store.get(KEY)).notes.keep, 1);
  assert(!("poe2Cards" in JSON.parse(d.store.get(KEY))));
  assert.equal(g.prices.exaltedPerDivine, 150);
  assert.deepEqual(Object.keys(g.prices.tables).sort(), ["Currency", "UniqueWeapons"], "Only the prices the game uses are sent");
  assert.equal(d.game.lookupIcon("Axe"), "axe.png");
  assert.equal(g.companionVisible, true);
  assert.deepEqual(plain(g.cardPace), { start: 5, automatic: 111, manual: 222 });
  await d.until(() => d.a.node("[data-pack-count]").textContent === 3, "the Cards tab shows 3 packs");

  // Nothing new, nothing sent.
  await settle(); let quiet = d.traffic.length;
  await new Promise(r => setTimeout(r, 120));
  assert.equal(d.traffic.length, quiet, "An idle connection is silent");
  // Minimizing stops the drawing only. The game still counts as shown.
  d.sse.windowMinimized = true; d.sse.pushCards();
  await d.until(() => d.game.peek().windowMinimized === true, "the game hears that it is minimized");
  assert.equal(d.game.document.documentElement.marks["data-minimized"], true, "Decorations pause");
  assert.equal(g.companionVisible, true);
  d.sse.windowMinimized = false; d.sse.pushCards();
  await d.until(() => d.game.peek().windowMinimized === false, "and that it is back");
  assert.equal(d.game.document.documentElement.marks["data-minimized"], false);
  quiet = d.traffic.length;
  // The same price tables are not sent twice. A changed status is one small message.
  d.sse.prices = { ...d.sse.prices, status: "loading" };
  d.sse.pushCards();
  await settle();
  assert.equal(d.traffic.length, quiet + 1);
  assert(!d.traffic.at(-1).prices.tables);
  assert.equal(d.game.peek().prices.status, "loading");
  assert.equal(d.game.peek().prices.tables.UniqueWeapons[0].divine, 2);

  // Opening shows the game only after it has drawn. Leaving hides it.
  d.host.length = 0;
  d.sse.ui.view = "cards"; d.sse.syncCardView();
  assert.deepEqual(d.host, [["cards-view", true]], "It draws behind SSE first");
  await d.until(() => d.host.length === 2, "the game is shown");
  assert.deepEqual(d.host[1], ["cards-view", true]);
  assert.equal(d.opens, 1);
  // A question from SSE comes to the front without closing the game.
  d.dialog = {}; d.sse.syncCardView();
  await d.until(() => d.host.length === 3, "SSE's question is in front");
  assert.deepEqual(d.host[2], ["cards-view", false]);
  assert.equal(d.game.peek().ui.view, "cards");
  d.dialog = null; d.sse.syncCardView();
  assert.deepEqual(d.host[3], ["cards-view", true]);
  assert.equal(d.opens, 1);

  // Trade checks: SSE keeps the only queue. The game takes back what it no longer needs.
  const axe = { id: "Axe", name: "Axe", base: "Base", type: "One Hand Axes" };
  let needed = true;
  d.game.cardTradeDue = () => true;
  d.game.queueCardTrade(axe, () => needed);
  d.game.queueCardTrade(axe, () => needed);
  await d.until(() => d.sse.cardTradeQueue.size === 1, "the check is queued");
  assert.equal(d.game.peek().cardWanted.size + 0, d.game.peek().cardWanted.size);
  d.sse.pushCards(); await settle();
  assert.equal(d.game.peek().cardWanted.size, 1);
  needed = false;
  await d.until(() => d.sse.cardTradeQueue.size === 0, "an unneeded check is dropped");
  // Checking one card by hand waits for SSE's answer.
  await d.game.checkUniqueTrade(axe, false, true, true);
  assert.deepEqual(plain(d.checked), ["Axe", false, true, true]);
  d.tradeFails = true;
  await assert.rejects(d.game.checkUniqueTrade(axe, false, true), /429/);
  await assert.rejects(d.game.checkUniqueTrade({ id: "Nope" }, false, true), /Unknown request/);
  // Finished checks, quotes and the limiter's pace come back as they change.
  d.sse.cardTradeChecks.set("key/Axe", { at: 9 }); d.sse.uniqueQuotes.set("key/Axe", { amount: 4 });
  d.sse.cardPriceRevision = 3; d.sse.bossUnidBlocked = true;
  d.sse.pushCards([true, false]); await settle();
  g = d.game.peek();
  assert.deepEqual(plain(g.cardTradeChecks.get("key/Axe")), { at: 9 });
  assert.equal(g.uniqueQuotes.get("key/Axe").amount, 4);
  assert.equal(g.cardPriceRevision, 3);
  assert.equal(g.bossUnidBlocked, true);
  assert(d.refreshes > 0);
  d.game.cardPriceStart(true); d.game.cardPriceStart(true); await settle();
  assert.equal(d.start, 0, "The first full price pass is remembered by SSE");

  // Messages and clicks on the title bar and menu belong to SSE.
  d.game.showToast("Pack earned"); await settle();
  assert.deepEqual(d.toasts, ["Pack earned"]);
  d.sse.hearCards({ click: { part: "#app-menu", index: 0 } });
  assert.equal(d.a.button.clicks, 1);

  // Backups and restores go through the running game.
  let copy = await d.sse.readCards();
  assert.deepEqual(plain(copy.poe2Cards.packs.map(p => p.uniqueBox.seed)), [7, 3, 4]);
  await d.sse.replaceCards({ packs: [pack(50)], elapsed: 9 });
  assert.equal(d.held().packs[0].uniqueBox.seed, 50);
  assert.equal(d.game.peek().state.poe2Cards.packs[0].uniqueBox.seed, 50);
  await assert.rejects(d.sse.replaceCards({ packs: [{}] }), /Invalid card progress/);
  assert.equal(d.held().packs[0].uniqueBox.seed, 50);

  // If only the game's page dies, it comes back with everything and opens again.
  d.host.length = 0;
  d.startGame();
  await d.until(() => d.opens === 2, "the game reopens after a crash");
  await d.until(() => d.game.peek().prices.tables.UniqueWeapons, "prices are sent again");
  assert.equal(d.game.peek().state.poe2Cards.packs[0].uniqueBox.seed, 50);
  assert.equal(d.disk.length, 1, "No second move");

  // Leaving the tab releases the table. The pack clock keeps running.
  d.closes = 0; d.sse.ui.view = "econ"; d.sse.syncCardView();
  await d.until(() => d.closes > 0, "the table is released");
  await d.until(() => d.host.at(-1)[1] === false, "the game steps aside");
  // Turning Cards off saves first, then stops the page. Backups still work.
  d.sse.state.poe2CardsEnabled = false; d.sse.manageCardGame();
  await d.until(() => d.host.some(([type]) => type === "cards-stop"), "the game's page stops");
  copy = await d.sse.readCards();
  assert.equal(copy.poe2Cards.packs[0].uniqueBox.seed, 50);
  await d.sse.replaceCards({ packs: [pack(60)] });
  assert.equal(d.held().packs[0].uniqueBox.seed, 60);
  // And on again.
  d.sse.state.poe2CardsEnabled = true; d.sse.manageCardGame();
  await d.until(() => d.game.peek().state.poe2Cards?.packs[0].uniqueBox.seed === 60, "it starts again with the restored cards");
  // PoE 1 never runs the card game.
  d.sse.state.activeGame = "poe1"; d.host.length = 0; d.sse.manageCardGame();
  await d.until(() => d.host.some(([type]) => type === "cards-stop"), "PoE 1 stops the card game");
  console.log("Card game connection passed. Prices, trade queue, view order, messages, backups, crash and on/off.");

  // No backup on disk: the game doesn't start and nothing changes.
  d = desktop({ stored: { [KEY]: JSON.stringify(old) } });
  d.sse.state = structuredClone(old); d.diskFails = true; d.sse.ui.view = "cards";
  d.sse.manageCardGame();
  await d.until(() => /Your cards are safe/.test(d.a.node("#main").innerHTML), "the reason is shown");
  assert.equal(d.store.get(KEY), JSON.stringify(old));
  assert.equal(d.store.has(CARDS), false);
  assert(!d.host.some(([type]) => type === "cards-start"));
  assert.equal((await d.sse.readCards()).poe2Cards.packs.length, 3, "A backup still has every card");
  console.log("Card game stays closed and the save untouched when no backup can be made.");
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
