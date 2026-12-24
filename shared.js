// Rules and helpers that SSE and the card game both use. Each page loads this
// first and keeps its own state, prices and view.
const STORAGE_KEY = "poe2-exile-ledger-v1";
const PRICE_CACHE_KEY = "poe2-exile-ledger-prices-v1";
const BOSS_PRICE_CACHE_KEY = "poe2-exile-ledger-boss-prices-v1";
const ICON_CACHE_KEY = "poe2-exile-ledger-icons-v1";
// The card game's own save, in the same format as a card backup. Only the
// game's page writes it. SSE writes it only while that page is not running.
const CARD_LEDGER_KEY = "sse-cards-v1";

// The browser writes localStorage to disk minutes late, so a crash or a power
// cut could undo the newest cards. The game keeps a second copy that is on disk
// at once. Saves are numbered and the higher number is newer. The numbers live
// beside the save, each with a mark of the save it belongs to. They are written
// first and name the save before too, because the browser may stop in between.
// A save that matches neither came from an older version, and always stays.
const CARD_NUMBER_KEY = "sse-cards-number";
function cardSaveMark(json) {
  let mark = 0;
  for (let i = 0; i < json.length; i++) mark = Math.imul(mark, 31) + json.charCodeAt(i) | 0;
  return json.length + ":" + mark;
}
function cardNumbers() {
  const [number, mark, before, beforeMark] = (localStorage.getItem(CARD_NUMBER_KEY) || "").split(" ");
  return [{ number: Number(number) || 0, mark }, { number: Number(before) || 0, mark: beforeMark }];
}
// Store a save with its number. If it doesn't fit, nothing has changed.
function storeNumbered(json, store, held = cardNumbers()[0], number = Math.max(held.number + 1, cardNumberLast + 1, Date.now())) {
  const before = localStorage.getItem(CARD_NUMBER_KEY);
  try { localStorage.setItem(CARD_NUMBER_KEY, [number, cardSaveMark(json), held.number, held.mark].join(" ")); }
  catch { /* No room. The save itself still counts and stays the one in use. */ }
  try { store(json); }
  catch (error) {
    if (before === null) localStorage.removeItem(CARD_NUMBER_KEY);
    else try { localStorage.setItem(CARD_NUMBER_KEY, before); } catch { /* As above. */ }
    throw error;
  }
  cardNumberLast = number;
  return number;
}
// The browser's storage has a fixed size, and a very large collection outgrows
// it. From then on the copy alone is the save. The usual save stays as it was,
// and this names it, so it is never mistaken for the newest cards.
const CARD_OUTGROWN_KEY = "sse-cards-outgrown";
let cardNumberLast = 0, cardCopyWorks = false, cardsTooLong = Infinity;
function usualSaveMark() {
  const text = localStorage.getItem(CARD_LEDGER_KEY);
  return text === null ? "none" : cardSaveMark(text);
}
function nameOutgrownSave() {
  const mark = usualSaveMark();
  try { localStorage.setItem(CARD_OUTGROWN_KEY, mark); }
  catch { return cardNumbers().some(save => save.mark === mark); } // Its number does the same.
  return true;
}
// Store the collection. `alone` means only the copy can hold it, so the caller
// must write the copy. Throws when neither has room, and nothing has changed.
function storeCardSave(json, store) {
  if (json.length < cardsTooLong || !cardCopyWorks) {
    try {
      const number = storeNumbered(json, store);
      localStorage.removeItem(CARD_OUTGROWN_KEY);
      cardsTooLong = Infinity;
      return { number, alone: false };
    } catch (error) {
      if (error?.name !== "QuotaExceededError" || !cardCopyWorks || !nameOutgrownSave()) throw error;
      cardsTooLong = json.length;
    }
  }
  return { number: Math.max(cardNumbers()[0].number + 1, cardNumberLast + 1, Date.now()), alone: true };
}
let cardCopies;
function openCardCopies() {
  return cardCopies ||= new Promise((resolve, reject) => {
    const request = indexedDB.open("sse-card-save", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("save");
    request.onsuccess = () => {
      request.result.onclose = () => { cardCopies = undefined; };
      resolve(request.result);
    };
    request.onerror = () => { cardCopies = undefined; reject(request.error); };
  });
}
async function cardCopy(mode, work) {
  const db = await openCardCopies();
  return new Promise((resolve, reject) => {
    const step = db.transaction("save", mode, { durability: "strict" }), out = work(step.objectStore("save"));
    step.oncomplete = () => resolve(out.result);
    step.onerror = step.onabort = () => reject(step.error || new Error("Card copy failed"));
  });
}
// Only the newest save waits while one is being written.
let cardCopyNext = null, cardCopyBusy = false, cardCopyDone = Promise.resolve();
// Resolves once everything is written, with whether that worked.
function keepCardCopy(json, number, alone = false) {
  if (!globalThis.indexedDB) return Promise.resolve(false);
  cardNumberLast = Math.max(cardNumberLast, number);
  cardCopyNext = { json, number, alone };
  return cardCopyBusy ? cardCopyDone : (cardCopyDone = writeCardCopies());
}
async function writeCardCopies() {
  cardCopyBusy = true;
  while (cardCopyNext !== null) {
    const next = cardCopyNext;
    cardCopyNext = null;
    try {
      await cardCopy("readwrite", store => {
        store.put(next.json, "cards");
        return store.put(next.number, "number");
      });
      cardCopyWorks = true;
    } catch {
      // The usual save is still there. The next one tries again. Without a
      // usual save, say so and keep trying. Nothing new is accepted meanwhile.
      if (next.alone) {
        if (cardCopyWorks) globalThis.showToast?.("Couldn’t save your cards. SSE is trying again.");
        setTimeout(() => { if (!cardCopyWorks && !cardCopyBusy) void keepCardCopy(next.json, next.number, true); }, 5000);
      }
      cardCopyWorks = false;
    }
  }
  cardCopyBusy = false;
  return cardCopyWorks;
}
// Windows may clear the copy when the drive is almost full. A collection that
// has only the copy is also kept as a plain file, a few minutes behind.
async function keptCardFile() {
  if (!window.chrome?.webview) return null;
  try {
    const saved = await webviewJson({ type: "cards-kept" }, 15000, "The card file took too long");
    readCardBackup(saved);
    return JSON.stringify(saved);
  } catch { return null; }
}
// Before the collection is read: bring back the copy if it is the newer one.
// Returns it, in case there is no room to store it as the usual save. Throws
// if the collection is only in the copy and that can't be read right now.
async function newerCardCopy() {
  if (!globalThis.indexedDB) return null;
  let late = false;
  const outgrown = localStorage.getItem(CARD_OUTGROWN_KEY) !== null && localStorage.getItem(CARD_OUTGROWN_KEY) === usualSaveMark();
  const read = async () => {
    const text = localStorage.getItem(CARD_LEDGER_KEY), known = cardNumbers();
    const held = text === null ? { number: 0 } : known.find(save => save.mark === cardSaveMark(text));
    const number = await cardCopy("readonly", store => store.get("number")).then(value => {
      cardCopyWorks = true;
      return value;
    }).catch(error => { if (outgrown) throw error; }) || 0;
    if (late || localStorage.getItem(CARD_LEDGER_KEY) !== text) return null;
    cardNumberLast = Math.max(cardNumberLast, number);
    if (outgrown && !(number && held && number <= held.number)) {
      const copy = number ? await cardCopy("readonly", store => store.get("cards")) : null;
      let json = null;
      try { readCardBackup(JSON.parse(copy)); json = copy; }
      catch { json = await keptCardFile(); }
      if (late) return null;
      if (json !== null) cardsTooLong = json.length;
      return json;
    }
    if (!held) {
      // From an older version. Give it the highest number.
      storeNumbered(text, () => {}, {}, Math.max(known[0].number + 1, number + 1, Date.now()));
      return null;
    }
    if (!(number > held.number)) return null;
    const json = await cardCopy("readonly", store => store.get("cards"));
    readCardBackup(JSON.parse(json));
    if (late || localStorage.getItem(CARD_LEDGER_KEY) !== text) return null;
    try { storeNumbered(json, () => localStorage.setItem(CARD_LEDGER_KEY, json), held, number); }
    catch (error) {
      // No room. The game still plays on with it. SSE may have stopped before
      // the browser wrote down that the copy is the save, so say it again.
      if (error?.name === "QuotaExceededError" && nameOutgrownSave()) cardsTooLong = json.length;
    }
    return json;
  };
  const slow = new Promise((resolve, reject) => setTimeout(() => {
    late = true;
    if (outgrown) reject(new Error("The card copy took too long")); else resolve(null);
  }, outgrown ? 60000 : 10000));
  try { return await Promise.race([read(), slow]); }
  catch (error) {
    if (outgrown) throw error;
    return null;
  }
}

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
  // Jewels stay with the boss server, so what was paid for them stays too.
  if (Array.isArray(held?.jewelTrades) && held.jewelTrades.length) {
    const trades = Array.isArray(cards?.jewelTrades) ? cards.jewelTrades : [];
    cards = { ...cards, jewelTrades: [...trades, ...held.jewelTrades.filter(row => !trades.some(t => t?.id === row?.id))] };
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
  const entry = cardTradeChecks.get(uniqueTradeKey(cardLeague(),name,base));
  return Date.now() >= cardTradeDueAt(entry,gap);
}

function cardUnlisted(item) {
  loadUniqueQuotes();
  return cardTradeChecks.get(uniqueTradeKey(cardLeague(),item.name,item.base))?.unlisted === true;
}

function cardTradeQuote(item) {
  if (activeGame() !== "poe2" || item.bonus) return;
  loadUniqueQuotes();
  const quote = cardTradeChecks.get(uniqueTradeKey(cardLeague(),item.name,item.base));
  if (cardQuoteUsable(quote)) return quote;
}

function packTradeState(item) {
  loadUniqueQuotes();
  const key = uniqueTradeKey(cardLeague(),item.name,item.base);
  const entry = cardTradeChecks.get(key), request = uniqueQuotes.get(key);
  const due = cardTradeDueAt(entry,true);
  if (entry?.unlisted && due > Date.now()) return {unlisted:true,retryAt:due};
  if (due > Date.now() && cardCheckPriced(entry)) return {priced:true,retryAt:due};
  const status = request?.status || (entry ? (cardCheckPriced(entry) ? "Refresh due" : "No listing") : "Queued");
  return {pending:!!request?.pending, queued:cardTradeQueue.has(key), status, looked:entry?.confirmDue===true,
    retryAt:Math.max(due,request?.retryAt || 0), blocked:bossUnidBlocked};
}
