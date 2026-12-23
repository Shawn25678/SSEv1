// The game's second copy of the collection, and which one wins after a crash.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { shared, cards, take } = require("./page-source.cjs");
const CARDS = "sse-cards-v1", NUMBER = "sse-cards-number";
const pack = seed => ({ at: seed, uniqueBox: { seed } });
const file = (...seeds) => JSON.stringify({ sseCardBackup: 1, poe2Cards: { elapsed: 5, packs: seeds.map(pack) } });

// One PC. `web` is what the browser holds, `late` is what it has written so
// far, and `copy` is the game's own copy.
function computer() {
  const pc = { web: new Map(), late: new Map(), copy: new Map(), writes: 0, full: () => false, copyFails: false, opens: 0, slow: false, kept: null, toasts: [] };
  pc.settle = () => { pc.late = new Map(pc.web); };
  pc.crash = () => { pc.web = new Map(pc.late); return pc.start(); };
  pc.start = () => {
    const later = f => setImmediate(f);
    const indexedDB = { open() {
      pc.opens++;
      const request = {};
      if (pc.slow) return request;
      later(() => {
        if (pc.copyFails) { request.error = Error("no copy"); return request.onerror(); }
        request.result = { createObjectStore() {}, transaction(_, mode, options) {
          assert.equal(options.durability, "strict");
          const step = {}, next = new Map(pc.copy);
          later(() => {
            if (pc.copyFails) { step.error = Error("disk"); return step.onabort(); }
            if (mode === "readwrite") { pc.copy = next; pc.writes++; }
            step.oncomplete();
          });
          step.objectStore = () => ({ get: key => ({ result: next.get(key) }), put(value, key) { next.set(key, value); return {}; } });
          return step;
        } };
        request.onupgradeneeded();
        request.onsuccess();
      });
      return request;
    } };
    const localStorage = {
      getItem: key => pc.web.get(key) ?? null, removeItem: key => pc.web.delete(key),
      setItem(key, value) { if (pc.full(key, value)) throw Object.assign(Error("full"), { name: "QuotaExceededError" }); pc.web.set(key, String(value)); pc.steps?.push(new Map(pc.web)); }
    };
    const ctx = vm.createContext({ localStorage, indexedDB, state: {}, showToast: text => pc.toasts.push(text),
      // Waiting for a slow drive is real. The next try after a failure is not.
      setTimeout: (f, ms) => { const t = setTimeout(f, ms >= 10000 && pc.slow ? 5 : ms === 5000 ? 5 : ms); t.unref(); return t; },
      webviewJson: async ({ type }) => { assert.equal(type, "cards-kept"); if (!pc.kept) throw Error("No card file"); return JSON.parse(pc.kept); },
      chrome: { webview: { postMessage({ type, json }) { assert.equal(type, "cards-keep"); pc.kept = json; pc.files = (pc.files || 0) + 1; } } },
      timedCardPacks: () => ctx.state.poe2Cards?.packs || [] });
    ctx.window = ctx;
    vm.runInContext(take(shared, "STORAGE_KEY", "PRICE_CACHE_KEY", "BOSS_PRICE_CACHE_KEY", "ICON_CACHE_KEY", "CARD_LEDGER_KEY", "CARD_PACK_ODDS", "validRewardClaim",
      "preservePackClaims", "validateCardProgress", "readCardBackup") + shared.slice(shared.indexOf("const CARD_NUMBER_KEY"), shared.indexOf("const ninjaWait")) +
      take(cards, "cardsBack", "loadCards", "cardAloneAt", "save", "storeCards") +
      "\nthis.begin = async () => { cardsBack = await newerCardCopy(); state.poe2Cards = loadCards(); return (state.poe2Cards?.packs || []).map(p => p.uniqueBox.seed).join(); };", ctx);
    return ctx;
  };
  return pc;
}
const rest = async () => { for (let i = 0; i < 30; i++) await new Promise(setImmediate); };

let finished = false;
const awake = setInterval(() => {}, 1000);
process.on("exit", code => { if (!finished && !code) { console.error("Stopped before the end"); process.exitCode = 1; } });
(async () => {
  // A first start has nothing to bring back.
  let pc = computer(), game = pc.start();
  assert.equal(await game.begin(), "");
  // The browser wrote pack 1. Pack 2 was only saved by the game before the crash.
  game.state.poe2Cards = { elapsed: 5, packs: [pack(1)] };
  game.save(); await rest(); pc.settle();
  game.state.poe2Cards.packs.push(pack(2));
  game.save(); await rest();
  assert.equal(pc.web.get(CARDS), file(1, 2), "The save format is unchanged");
  game = pc.crash();
  assert.equal(await game.begin(), "1,2", "The newest pack is back");
  assert.equal(pc.web.get(CARDS), file(1, 2), "And it is the usual save again");
  // A crash before the browser wrote anything at all.
  pc.late = new Map(); game = pc.crash();
  assert.equal(await game.begin(), "1,2");
  // Two crashes in a row, with a save in between.
  game.state.poe2Cards.packs.push(pack(3)); game.save(); await rest();
  game = pc.crash();
  assert.equal(await game.begin(), "1,2,3");
  pc.settle();

  // Play time alone isn't written twice, and a newer usual save wins.
  const before = pc.writes;
  game.state.poe2Cards.elapsed = 9; game.save(true); await rest();
  assert.equal(pc.writes, before);
  pc.settle(); game = pc.crash(); await game.begin();
  assert.equal(game.state.poe2Cards.elapsed, 9);

  // An older version knows nothing about numbers. What it saved always stays.
  pc.web.set(CARDS, file(7)); pc.settle();
  game = pc.crash();
  assert.equal(await game.begin(), "7", "Cards from an older version are never undone");
  game.state.poe2Cards.packs.push(pack(8)); game.save(); await rest();
  game = pc.crash();
  assert.equal(await game.begin(), "7", "Not even then");
  // Once the browser wrote its number, the copy protects it as well.
  pc.settle();
  game.state.poe2Cards.packs.push(pack(8)); game.save(); await rest();
  game = pc.crash();
  assert.equal(await game.begin(), "7,8"); pc.settle();
  game.state.poe2Cards.packs.push(pack(9)); game.save(); await rest();
  game = pc.crash();
  assert.equal(await game.begin(), "7,8,9");
  pc.settle();

  // The clock of the PC going backwards doesn't make a newer save look older.
  const [far, ...marks] = pc.web.get(NUMBER).split(" ");
  pc.web.set(NUMBER, [Number(far) + 1e10, ...marks].join(" ")); pc.settle();
  game = pc.crash(); await game.begin();
  game.state.poe2Cards.packs.push(pack(10)); game.save(); await rest();
  game = pc.crash();
  assert.equal(await game.begin(), "7,8,9,10");
  pc.settle();

  // A damaged copy is ignored.
  for (const bad of ["{", "null", '{"sseCardBackup":1}', '{"sseCardBackup":1,"poe2Cards":{"packs":[{}]}}', undefined]) {
    pc.copy = new Map([["cards", bad], ["number", 9e15]]);
    game = pc.crash();
    assert.equal(await game.begin(), "7,8,9,10", "Damaged copy: " + bad);
  }
  // No copy possible: everything works as before, and it recovers by itself.
  pc.copyFails = true; game = pc.crash();
  assert.equal(await game.begin(), "7,8,9,10");
  game.state.poe2Cards.packs.push(pack(11)); game.save(); await rest();
  assert.equal(pc.web.get(CARDS), file(7, 8, 9, 10, 11));
  pc.copyFails = false; game.save(); await rest();
  assert.equal(pc.copy.get("cards"), file(7, 8, 9, 10, 11));
  pc.settle();

  // With no room anywhere the save is taken back by the game, so it isn't copied either.
  pc.copyFails = true; game = pc.start(); assert.equal(await game.begin(), "7,8,9,10,11"); pc.full = key => key === CARDS;
  game.state.poe2Cards.packs.push(pack(12));
  assert.throws(() => game.save(), { name: "QuotaExceededError" }); await rest(); pc.copyFails = false;
  assert.equal(pc.copy.get("cards"), file(7, 8, 9, 10, 11));
  // No room for the number: the save counts, and nothing older replaces it.
  pc.full = key => key === NUMBER;
  game.save(); await rest(); pc.settle(); pc.full = () => false;
  game = pc.crash();
  assert.equal(await game.begin(), "7,8,9,10,11,12");
  // No room to put the copy back: the game still plays on with it.
  game.save(); await rest(); pc.settle();
  game.state.poe2Cards.packs.push(pack(13)); game.save(); await rest();
  pc.full = key => key === CARDS; game = pc.crash();
  assert.equal(await game.begin(), "7,8,9,10,11,12,13");
  pc.full = () => false;

  // The browser may stop writing between any two steps. Whatever it had by
  // then, the newest cards come back. Failed saves and restores included.
  for (const start of ["numbered", "older", "restored"]) for (const outgrows of [false, true]) {
    pc = computer(); game = pc.start(); await game.begin();
    game.state.poe2Cards = { elapsed: 5, packs: [pack(1)] }; game.save(); await rest(); pc.settle();
    if (start === "older") pc.web.set(CARDS, file(1, 2));
    if (start === "restored") { game.state.poe2Cards.packs.push(pack(2)); game.save(); await rest(); }
    game = start === "restored" ? pc.crash() : pc.start();
    pc.steps = [];
    if (start === "numbered") pc.steps.push(new Map(pc.web));
    await game.begin();
    for (let i = 3; i < 9; i++) {
      game.state.poe2Cards.packs.push(pack(i));
      if (i === 5 && outgrows) { pc.full = key => key === CARDS; game.save(); await rest(); pc.full = () => false; }
      game.save(i === 7); await rest();
    }
    const { steps } = pc, copy = pc.copy, newest = game.state.poe2Cards.packs.map(p => p.uniqueBox.seed).join();
    pc.steps = null;
    assert(steps.length > (outgrows ? 5 : 10));
    for (const [i, late] of steps.entries()) {
      pc.late = late; pc.copy = new Map(copy); game = pc.crash();
      assert.equal(await game.begin(), newest, start + (outgrows ? ", outgrown" : "") + ", stopped after step " + i);
      // And once more, right after bringing it back.
      game = pc.crash(); assert.equal(await game.begin(), newest);
    }
  }
  pc.settle();

  // --- a collection that outgrows the browser's storage
  const OUT = "sse-cards-outgrown", seeds = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const grown = async (extra = {}) => {
    const big = Object.assign(computer(), extra), page = big.start();
    big.limit = file(...seeds(1, 50)).length;
    big.full = (key, value) => key === CARDS && value.length > big.limit;
    await page.begin();
    page.state.poe2Cards = { elapsed: 5, packs: seeds(1, 50).map(pack) }; page.save(); await rest(); big.settle();
    for (let i = 51; i <= 60; i++) { page.state.poe2Cards.packs.push(pack(i)); page.save(); await rest(); }
    return [big, page];
  };
  const all = seeds(1, 60).join(), old = seeds(1, 50).join();
  [pc, game] = await grown();
  assert.equal(pc.web.get(CARDS), file(...seeds(1, 50)), "The usual save stays whole");
  assert.equal(pc.copy.get("cards"), file(...seeds(1, 60)), "In the same format");
  // A crash before and after the browser wrote its side, and several starts.
  game = pc.crash(); assert.equal(await game.begin(), all, "Before");
  game.state.poe2Cards.packs.push(pack(61)); game.save(); await rest(); pc.settle();
  for (let i = 0; i < 3; i++) { game = pc.crash(); assert.equal(await game.begin(), all + ",61", "After"); }
  // Selling and opening go on: every save counts, in order.
  game.state.poe2Cards.packs[3].uniqueBox.sale = { divines: 1, at: 5 }; game.save(); await rest();
  game = pc.crash(); await game.begin();
  assert.deepEqual({ ...game.state.poe2Cards.packs[3].uniqueBox.sale }, { divines: 1, at: 5 });
  // It doesn't try the full storage, or clear prices, every single time.
  let tries = 0; const full = pc.full; pc.full = (key, value) => { if (key === CARDS) tries++; return full(key, value); };
  pc.web.set("poe2-exile-ledger-prices-v1", "prices");
  for (let i = 0; i < 5; i++) { game.state.poe2Cards.packs.push(pack(70 + i)); game.save(); }
  await rest(); assert.equal(tries, 0); assert.equal(pc.web.get("poe2-exile-ledger-prices-v1"), "prices");
  // Play time alone is written now and then, and always on leaving.
  let wrote2 = pc.writes; game.state.poe2Cards.elapsed = 50; game.save(true); await rest(); assert.equal(pc.writes, wrote2);
  game.save(true, true); await rest(); assert.equal(pc.writes, wrote2 + 1);
  game = pc.crash(); await game.begin(); assert.equal(game.state.poe2Cards.elapsed, 50);
  // The plain file is written once, not with every save.
  assert(pc.files <= 4, "Card file written " + pc.files + " times");

  // The copy can't be read right now: never start with the older cards.
  for (const trouble of ["copyFails", "slow"]) {
    [pc, game] = await grown(); pc.settle(); pc[trouble] = true;
    game = pc.crash(); await assert.rejects(game.begin(), undefined, trouble);
    pc[trouble] = false; game = pc.crash(); assert.equal(await game.begin(), all, "And it is back after " + trouble);
  }
  // Windows cleared the copy: the plain file, and without one the usual save.
  for (const [kept, back] of [[file(...seeds(1, 58)), seeds(1, 58).join()], [null, old], ['{"sseCardBackup":1}', old]]) {
    [pc, game] = await grown(); pc.settle(); pc.copy = new Map(); pc.kept = kept;
    game = pc.crash(); assert.equal(await game.begin(), back);
  }
  // Stopped before the browser noted that the copy is the save: the next start notes it.
  [pc, game] = await grown(); game = pc.crash(); assert(!pc.web.has(OUT)); assert.equal(await game.begin(), all); assert(pc.web.has(OUT));
  pc.settle(); pc.copy = new Map(); pc.kept = file(...seeds(1, 60)); game = pc.crash(); assert.equal(await game.begin(), all);
  // A failed write says so, accepts nothing more, and recovers by itself.
  [pc, game] = await grown(); pc.copyFails = true;
  game.state.poe2Cards.packs.push(pack(61)); game.save(); await rest();
  assert.equal(pc.toasts.length, 1);
  assert.throws(() => game.save(), { name: "QuotaExceededError" });
  pc.copyFails = false; await new Promise(r => setTimeout(r, 60)); await rest();
  assert.equal(pc.copy.get("cards"), file(...seeds(1, 61))); game.save(); await rest();
  // A number that couldn't be written for lack of room doesn't bring old cards back.
  pc = computer(); game = pc.start(); await game.begin(); pc.full = key => key === NUMBER;
  game.state.poe2Cards = { elapsed: 5, packs: [pack(1)] }; game.save(); await rest();
  pc.full = key => key === CARDS; game.state.poe2Cards.packs.push(pack(2)); game.save(); await rest(); pc.settle();
  game = pc.crash(); assert.equal(await game.begin(), "1,2");
  // Neither the name nor the number fits: refuse, as before.
  pc = computer(); game = pc.start(); await game.begin(); pc.full = key => key === NUMBER;
  game.state.poe2Cards = { elapsed: 5, packs: [pack(1)] }; game.save(); await rest();
  pc.full = () => true; game.state.poe2Cards.packs.push(pack(2)); assert.throws(() => game.save(), { name: "QuotaExceededError" });
  // It fits again, such as after restoring a small backup: the usual save is back.
  [pc, game] = await grown(); assert(pc.web.has(OUT));
  game.state.poe2Cards = { elapsed: 5, packs: [pack(1)] }; game.save(); await rest(); pc.settle();
  assert.equal(pc.web.get(CARDS), file(1)); assert(!pc.web.has(OUT));
  game = pc.crash(); assert.equal(await game.begin(), "1");
  // Cards an older version saved meanwhile always stay.
  [pc, game] = await grown(); pc.web.set(CARDS, file(7)); pc.settle(); game = pc.crash(); assert.equal(await game.begin(), "7");
  pc = computer(); game = pc.start(); await game.begin(); game.state.poe2Cards = { elapsed: 5, packs: [] };

  // Many saves at once: the last one is on disk, without writing each of them.
  const wrote = pc.writes;
  for (let i = 20; i < 40; i++) { game.state.poe2Cards.packs.push(pack(i)); game.save(); }
  await rest();
  assert.equal(pc.copy.get("cards"), pc.web.get(CARDS));
  assert(pc.writes - wrote <= 2);
  console.log("Card saves passed. Crashes, older versions, damaged copies, full storage, outgrown storage and quick saves.");
  finished = true;
  clearInterval(awake);
})().catch(error => { console.error(error); process.exit(1); });
