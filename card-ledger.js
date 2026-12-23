// The card collection: receipts, time played, earned packs and sleeves.
// Loaded only by the card game's page, after shared.js.
// Track elapsed runtime, never a wall-clock timestamp from a previous session.
// The desktop WebView starts with SSE and stays loaded when parked in the tray.
const CARD_INTERVAL = 10 * 60 * 1000;

function cardPackMisses() {
  const n = state.poe2Cards?.packMisses;
  return Number.isInteger(n) && n >= 0 && n < CARD_PACK_ODDS.length ? n : 0;
}

const CARD_SLEEVES = [
  { id:"clear", name:"Clear", minutes:0 },
  { id:"verdigris", name:"Verdigris", minutes:30 },
  { id:"amethyst", name:"Amethyst", minutes:120 },
  { id:"cinder", name:"Cinder", minutes:360 },
  { id:"glacier", name:"Glacier", minutes:720 },
  { id:"sun", name:"Sunforged", minutes:1440 },
  { id:"prism", name:"Prismatic", minutes:3000 },
  { id:"resin", name:"Double Resin", code:"RESIN" }
];

function cardRuntime() {
  const ms = state.poe2Cards?.elapsed;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : 0;
}

function timedCardPacks() {
  return Array.isArray(state.poe2Cards?.packs) ? state.poe2Cards.packs : [];
}

function collectionReceipts() {
  // Old kill records can still hold sealed packs, cards and their transactions.
  const packs = timedCardPacks();
  return packs.length ? state.logs.concat(packs) : state.logs;
}

function paintPackCount() {
  if (!cardsEnabled()) return;
  let n = 0;
  for (const row of collectionReceipts()) {
    const b = row?.uniqueBox;
    if (Number.isInteger(b?.seed) && b.seed >= 0 && b.seed < 4294967296 && !b.item && b.returned!==true) n++;
  }
  // The Cards tab shows the count. The tab belongs to SSE.
  sendToApp({ badge: n });
}

function advanceCardTime(delta) {
  if (!cardsEnabled() || !Number.isSafeInteger(delta) || delta <= 0) return;
  const before = cardRuntime(), elapsed = before + delta;
  if (!Number.isSafeInteger(elapsed)) return;
  const first = Math.floor(before / CARD_INTERVAL), last = Math.floor(elapsed / CARD_INTERVAL);
  const packs = timedCardPacks();
  const wins = [];
  let packMisses = cardPackMisses();
  for (let i = first + 1; i <= last; i++) {
    const chance = CARD_PACK_ODDS[packMisses];
    if (chance === 1 || Math.random() < chance) {
      wins.unshift({at:Date.now() - (elapsed - i * CARD_INTERVAL), uniqueBox:{seed:crypto.getRandomValues(new Uint32Array(1))[0]}});
      packMisses = 0;
    } else {
      packMisses++;
    }
  }
  const unlocks = CARD_SLEEVES.filter(s => !s.code && s.minutes * 60000 > before && s.minutes * 60000 <= elapsed);
  // Save the earned packs and time in the same record. A pack is never a kill.
  state.poe2Cards = {...state.poe2Cards, elapsed, packMisses, packs:wins.length ? wins.concat(packs) : packs};
  return {rolls:last-first, won:wins.length, unlocks};
}

let cardOwner, cardMark, cardDirty = 0, cardSaveWarning = false;

function syncCardClock(flush = false) {
  const now = Math.floor(performance.now());
  if (cardOwner !== state || !cardsEnabled()) {
    // Starting up, switching games or restoring a backup resets the timer origin.
    cardOwner = state;
    cardMark = now;
    cardDirty = 0;
    cardSaveWarning = false;
    return;
  }
  const delta = now - cardMark;
  cardMark = now;
  const result = advanceCardTime(delta);
  if (result) cardDirty += delta;
  if (cardDirty && (flush || result?.rolls || cardDirty >= 30000)) {
    // A failed write leaves the original roll in memory for the next save.
    try {
      save(!result?.rolls, flush);
      cardSaveWarning = false;
    } catch {
      if (!cardSaveWarning) showToast("Couldn’t save card progress. SSE will retry.");
      cardSaveWarning = true;
    }
    cardDirty = 0;
  }
  if (result?.won) paintPackCount();
  if (result?.won || result?.unlocks.length) {
    const notices = result.unlocks.map(s => s.name + " sleeve ready in Rewards");
    if (result.won) notices.unshift(result.won === 1 ? "Card pack earned" : result.won + " packs earned");
    if (!cardSaveWarning) showToast(notices.join(" · ") + " · Cards");
  }
  if (ui.view === "cards") {
    if (result?.won) globalThis.SSEVault?.refresh();
    globalThis.SSEVault?.updateTime(result);
  } else if (Date.now() >= cardPriceWake) {
    cardPriceWake = Date.now()+60000;
    globalThis.SSEVault?.refresh();
  }
}

let cardTimer, cardPriceWake = 0;

function loadCardSystem() {
  // The view reads its pure rules at start-up, so they must run first.
  return Promise.all([loadPoe2Script("unique-vault-logic.js").then(() => loadPoe2Script("unique-vault.js")),
    loadPoe2Script("unique-vault-data.js")]);
}

function manageCardClock() {
  if (!cardsEnabled()) {
    if (cardTimer !== undefined) clearInterval(cardTimer);
    cardTimer = cardOwner = undefined;
    cardWanted.clear();
    return;
  }
  if (cardTimer !== undefined) return;
  syncCardClock();
  cardTimer = setInterval(syncCardClock,1000);
  // No artwork, canvases or binder DOM are needed to keep the prices up to date.
  loadCardSystem().then(()=>{
    if (cardsEnabled()) window.SSEVault.refresh();
  }).catch(error=>console.warn("Card price checks unavailable",error));
}
