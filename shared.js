// Rules and helpers that SSE and the card game both use. Each page loads this
// first and keeps its own state, prices and view.
const STORAGE_KEY = "poe2-exile-ledger-v1";
const PRICE_CACHE_KEY = "poe2-exile-ledger-prices-v1";
const BOSS_PRICE_CACHE_KEY = "poe2-exile-ledger-boss-prices-v1";
const ICON_CACHE_KEY = "poe2-exile-ledger-icons-v1";
// The card game's own save, in the same format as a card backup. Only the
// game's page writes it. SSE writes it only while that page is not running.
const CARD_LEDGER_KEY = "sse-cards-v1";

const ninjaWait = new Map();

function uid() {
  if (window.crypto?.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Optional offline index created by tools/import-poe2-data.cjs. Only visible
// item icons are decoded. The desktop app never scans the game or export.
let poe2Items = null, poe2ItemsWait = null;

function ensurePoe2Items() {
  if (activeGame() !== "poe2" || !window.sseStartup?.hasPoe2Items || !window.chrome?.webview) return;
  if (!poe2ItemsWait) {
    poe2ItemsWait = webviewJson({ type: "poe2-items" }, 5000, "Local item index unavailable").then(data => {
      if (data?.version !== 1 || !data.icons || !Array.isArray(data.fixed) || !Array.isArray(data.aliases)) return;
      poe2Items = { icons: data.icons, fixed: new Set(data.fixed), aliases: data.aliases, classes: data.classes, lore: data.lore || {} };
    }).catch(() => { /* The bundled catalogue still works without the optional index. */ });
  }
  return poe2ItemsWait;
}

function poe2ItemArt(name, variant = "") {
  if (!poe2Items || activeGame() !== "poe2") return "";
  // Older indexes only know the skill gem under the shared name.
  const key = (variant && poe2Items.icons["@" + variant]) || (variant !== "Briarpatch" && poe2Items.icons[priceKey(name)]);
  return typeof key === "string" && /^[a-f0-9]{24}$/.test(key) ? "../poe2-items/" + key + ".webp" : "";
}

// Share in-flight loads of local PoE 2 scripts, including on file://.
const poe2Scripts = new Map();

function loadPoe2Script(src) {
  if (!poe2Scripts.has(src)) {
    const ready = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error(src)); };
      script.src = src;
      document.head.appendChild(script);
    });
    poe2Scripts.set(src, ready);
    ready.catch(() => poe2Scripts.delete(src));
  }
  return poe2Scripts.get(src);
}

function hourStamp(ts = Date.now()) {
  const d = new Date(ts);
  d.setMinutes(0, 0, 0);
  d.setMilliseconds(0);
  return d.getTime();
}

function ninjaNextAt(fetchedAt = prices.fetchedAt) {
  if (!fetchedAt) return Date.now();
  if (hourStamp(fetchedAt) < hourStamp()) return Date.now();
  return hourStamp(fetchedAt) + 60 * 60 * 1000;
}

function activeGame() {
  return state.activeGame === "poe1" ? "poe1" : "poe2";
}

function cardsEnabled() {
  return state.poe2CardsEnabled === true && activeGame() === "poe2";
}

function webviewJson(payload, timeoutMs, timeoutText, onStashWait, onStage) {
  return new Promise((resolve, reject) => {
    const id = uid();
    const timer = setTimeout(() => {
      ninjaWait.delete(id);
      reject(new Error(timeoutText || "timed out"));
    }, timeoutMs);
    ninjaWait.set(id, { resolve, reject, timer, onStashWait, onStage });
    chrome.webview.postMessage({ ...payload, id });
  });
}

// A reply from the desktop app to webviewJson.
function settleReply(msg) {
  if (!msg?.id || !ninjaWait.has(msg.id)) return;
  const wait = ninjaWait.get(msg.id);
  if (msg.type === "poe2-trade-stage") {
    wait.onStage?.(msg.stage);
    return;
  }
  if (msg.type === "poe1-stash-wait") {
    wait.onStashWait?.(msg);
    return;
  }
  ninjaWait.delete(msg.id);
  clearTimeout(wait.timer);
  if (!msg.ok) {
    let errText = typeof msg.body === "string" ? msg.body : "poe.ninja failed";
    try {
      const parsed = typeof msg.body === "string" ? JSON.parse(msg.body) : msg.body;
      if (parsed?.error) errText = parsed.error;
      if (parsed?.verificationFailed === true) {
        wait.reject(Object.assign(new Error(errText), { verificationFailed: true }));
        return;
      }
    } catch {
      /* keep raw body */
    }
    wait.reject(new Error(errText));
    return;
  }
  try {
    wait.resolve(typeof msg.body === "string" ? JSON.parse(msg.body) : msg.body);
  } catch (err) {
    wait.reject(err);
  }
}

function priceKey(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function ninjaUniqueType(className) {
  const t = String(className || "");
  if (/^targes?$/i.test(t) && activeGame() === "poe2") return "UniqueArmours";
  if (/jewels?/i.test(t)) return "UniqueJewels";
  if (/flasks?/i.test(t)) return "UniqueFlasks";
  if (/charms?/i.test(t)) return "UniqueCharms";
  if (/relics?/i.test(t)) return "UniqueSanctumRelics";
  if (/tablets?|precursor/i.test(t)) return "UniqueTablets";
  if (/body|helmet|glove|boot|shield|buckler|foci|focus|quiver/i.test(t)) return "UniqueArmours";
  if (/amulet|belt|ring/i.test(t)) return "UniqueAccessories";
  if (/wand|mace|sword|axe|bow|staff|spear|claw|dagger|crossbow|flail|sceptre|quarter/i.test(t)) return "UniqueWeapons";
  return "";
}

// Backup validation needs the roll count before loadState runs.
// Each of the six ten-minute slots is equally likely to be the first win.
const CARD_PACK_ODDS = [1/6, 1/5, 1/4, 1/3, 1/2, 1];

function validRewardClaim(row) {
  return typeof row?.id === "string" && /^[a-f0-9]{64}$/.test(row.id) &&
    Number.isInteger(row.divines) && row.divines >= 0 && row.divines <= 1000 &&
    Number.isInteger(row.exalts) && row.exalts >= 0 && row.exalts <= 10000;
}

// Restoring an older backup must not make a spent pack code usable again.
function preservePackClaims(cards, held) {
  for (const key of ["welcomeClaimed", "tybtClaimed", "boosterBoxClaimed"]) {
    if (held?.[key]) cards = { ...cards, [key]: true };
  }
  // A restore replaces the wallet and packs. Carry forward only spent
  // code IDs missing from that backup, never a second copy of the payout.
  const current = held?.rewardClaims;
  if (Array.isArray(current) && current.length) {
    const claims = new Map((cards?.rewardClaims || []).map(row => [row.id, row]));
    for (const row of current) {
      if (validRewardClaim(row) && !claims.has(row.id)) claims.set(row.id, { id: row.id, divines: 0, exalts: 0 });
    }
    cards = { ...cards, rewardClaims: [...claims.values()] };
  }
  return cards;
}

function validateCardProgress(collection) {
  if (collection && ((!Number.isSafeInteger(collection.elapsed ?? 0) || collection.elapsed < 0) ||
      (collection.packMisses != null && (!Number.isInteger(collection.packMisses) ||
        collection.packMisses < 0 || collection.packMisses >= CARD_PACK_ODDS.length)) ||
      (collection.welcomeClaimed != null && typeof collection.welcomeClaimed !== "boolean") ||
      (collection.tybtClaimed != null && typeof collection.tybtClaimed !== "boolean") ||
      (collection.boosterBoxClaimed != null && typeof collection.boosterBoxClaimed !== "boolean") ||
      (collection.rewardClaims != null && (!Array.isArray(collection.rewardClaims) ||
        !collection.rewardClaims.every(validRewardClaim) ||
        new Set(collection.rewardClaims.map(row => row.id)).size !== collection.rewardClaims.length)) ||
      (collection.packs != null && (!Array.isArray(collection.packs) || collection.packs.some(row =>
        !Number.isInteger(row?.uniqueBox?.seed) || row.uniqueBox.seed < 0 || row.uniqueBox.seed >= 4294967296))))) {
    throw new Error("Invalid card progress");
  }
}

// The cards held in an older save, without judging them. Kill rewards go to
// the front of the pack queue, in the order the collection always read them.
function cardsInSave(saved) {
  const legacy = (saved?.logs || []).filter(row => row?.uniqueBox);
  if (!saved?.poe2Cards && !legacy.length) return null;
  const held = Array.isArray(saved.poe2Cards?.packs) ? saved.poe2Cards.packs : [];
  return { ...saved.poe2Cards, packs: [...legacy, ...held].map(row => ({ at: row?.at, uniqueBox: row?.uniqueBox })) };
}

// Old kill rewards are real receipts. Move only their card fields to the
// front of the pack queue, in collectionReceipts() order, with no loot logs.
function cardBackupSnapshot(profile) {
  const cards = profile.poe2Cards;
  const legacy = (profile.logs || []).filter(row => row?.uniqueBox);
  if (!cards && !legacy.length) return null;
  validateCardProgress(cards);
  const packs = [...legacy, ...(cards?.packs || [])].map(({ at, uniqueBox }) => ({ at, uniqueBox }));
  const snapshot = { sseCardBackup: 1, poe2Cards: { ...cards, packs } };
  readCardBackup(snapshot);
  return snapshot;
}

function readCardBackup(snapshot) {
  const cards = snapshot?.poe2Cards;
  if (snapshot?.sseCardBackup !== 1 || !Array.isArray(cards?.packs)) throw new Error("Invalid card backup");
  validateCardProgress(cards);
  if ((cards.exchanges != null && !Array.isArray(cards.exchanges)) ||
      (cards.claimedSleeves != null && !Array.isArray(cards.claimedSleeves))) throw new Error("Invalid card history");
  return cards;
}

// Only PoE 2 boss jewels. A shared Diamond base alone cannot identify a jewel.
// Keep Unid trade quotes out of the general market and loot totals.
const bossJewelBases = new Map([
  ["Prism of Belief", "Diamond"], ["From Nothing", "Diamond"],
  ["Controlled Metamorphosis", "Diamond"], ["Megalomaniac", "Diamond"],
  ["Flesh Crucible", "Diamond"], ["The Adorned", "Diamond"],
  ["Heroic Tragedy", "Timeless Jewel"], ["Undying Hate", "Timeless Jewel"],
  ["Against the Darkness", "Time-Lost Diamond"], ["Split Personality", "Ruby"],
  ["Voices", "Sapphire"],
]);

// Name and base distinguish the three Grand Spectrums. Older dashboard
// entries have no stored base, but each of their names has a single base.
const uniqueTradeKey = (league,name,base=bossJewelBases.get(name)) => JSON.stringify([league,name,base]);

const CARD_TRADE_INTERVAL = 60 * 60 * 1000;

const CARD_GAP_INTERVAL = 4 * CARD_TRADE_INTERVAL;

// Count all Cards requests, including retries, across tabs, leagues and restarts.
// Wait ten seconds between starts and five minutes after the third start.
const CARD_TRADE_STEP = 10000, CARD_TRADE_PAUSE = 5 * 60 * 1000;

function knownJewel(name,base) {
  return !!base && (bossJewelBases.get(name) === base ||
    (name === "Grand Spectrum" && ["Ruby","Emerald","Sapphire"].includes(base)) ||
    (base === "Diamond" && (name === "Heart of the Well" || name === "Pale Sovereign's Demand")));
}

function cardCacheReady(complete=false) {
  return cardPriceStart(complete)===0;
}

const cardQuoteUsable = entry => entry?.amount>0 && ["divine","exalted","chaos","mirror"].includes(entry.unit);

const cardCheckPriced = entry => cardQuoteUsable(entry) && entry.at===entry.checkedAt;

function cardTradeDueAt(entry,gap) {
  // An empty search can retain a historical sale price. Only a recent
  // successful price can clear a missing item for the pack draw.
  if (!entry) return 0;
  if (!gap) return entry.checkedAt+CARD_TRADE_INTERVAL;
  if (entry.checkedAt<cardPriceStart()) return 0;
  return entry.checkedAt + (entry.unlisted || cardCheckPriced(entry) ? CARD_GAP_INTERVAL : CARD_TRADE_PAUSE);
}

function cardTradeDue(item,gap=false) {
  if (activeGame() !== "poe2" || !item || item.bonus) return false;
  const {name,base} = item;
  if (item.type === "Jewels" ? !knownJewel(name,base) : !window.SSEUniqueCatalog?.includes(item)) return false;
  loadUniqueQuotes();
  const entry = cardTradeChecks.get(uniqueTradeKey(leagueId(),name,base));
  return Date.now() >= cardTradeDueAt(entry,gap);
}

function cardUnlisted(item) {
  loadUniqueQuotes();
  return cardTradeChecks.get(uniqueTradeKey(leagueId(),item.name,item.base))?.unlisted === true;
}

function cardTradeQuote(item) {
  if (activeGame() !== "poe2" || item.bonus) return;
  loadUniqueQuotes();
  const quote = cardTradeChecks.get(uniqueTradeKey(leagueId(),item.name,item.base));
  if (cardQuoteUsable(quote)) return quote;
}

function packTradeState(item) {
  loadUniqueQuotes();
  const key = uniqueTradeKey(leagueId(),item.name,item.base);
  const entry = cardTradeChecks.get(key), request = uniqueQuotes.get(key);
  const due = cardTradeDueAt(entry,true);
  if (entry?.unlisted && due > Date.now()) return {unlisted:true,retryAt:due};
  if (due > Date.now() && cardCheckPriced(entry)) return {priced:true,retryAt:due};
  const status = request?.status || (entry ? (cardCheckPriced(entry) ? "Refresh due" : "No listing") : "Queued");
  return {pending:!!request?.pending, queued:cardTradeQueue.has(key), status,
    retryAt:Math.max(due,request?.retryAt || 0), blocked:bossUnidBlocked};
}
