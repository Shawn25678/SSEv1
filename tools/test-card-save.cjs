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
  const pc = { web: new Map(), late: new Map(), copy: new Map(), writes: 0, full: () => false, copyFails: false, opens: 0 };
  pc.settle = () => { pc.late = new Map(pc.web); };
  pc.crash = () => { pc.web = new Map(pc.late); return pc.start(); };
  pc.start = () => {
    const later = f => setImmediate(f);
    const indexedDB = { open() {
      pc.opens++;
      const request = {};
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
    const ctx = vm.createContext({ localStorage, indexedDB, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, state: {},
      timedCardPacks: () => ctx.state.poe2Cards?.packs || [] });
    vm.runInContext(take(shared, "STORAGE_KEY", "PRICE_CACHE_KEY", "BOSS_PRICE_CACHE_KEY", "ICON_CACHE_KEY", "CARD_LEDGER_KEY", "CARD_PACK_ODDS", "validRewardClaim",
      "preservePackClaims", "validateCardProgress", "readCardBackup") + shared.slice(shared.indexOf("const CARD_NUMBER_KEY"), shared.indexOf("const ninjaWait")) +
      take(cards, "cardsBack", "loadCards", "save", "storeCards") +
      "\nthis.begin = async () => { cardsBack = await newerCardCopy(); state.poe2Cards = loadCards(); return (state.poe2Cards?.packs || []).map(p => p.uniqueBox.seed).join(); };", ctx);
    return ctx;
  };
  return pc;
}
const rest = async () => { for (let i = 0; i < 30; i++) await new Promise(setImmediate); };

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

  // A save that didn't fit is taken back by the game, so it isn't copied either.
  pc.full = key => key === CARDS;
  game.state.poe2Cards.packs.push(pack(12));
  assert.throws(() => game.save()); await rest();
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
  for (const start of ["numbered", "older", "restored"]) {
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
      if (i === 5) { pc.full = key => key === CARDS; assert.throws(() => game.save()); pc.full = () => false; }
      game.save(i === 7); await rest();
    }
    const { steps } = pc, copy = pc.copy, newest = game.state.poe2Cards.packs.map(p => p.uniqueBox.seed).join();
    pc.steps = null;
    assert(steps.length > 10);
    for (const [i, late] of steps.entries()) {
      pc.late = late; pc.copy = new Map(copy); game = pc.crash();
      assert.equal(await game.begin(), newest, start + ", stopped after step " + i);
      // And once more, right after bringing it back.
      game = pc.crash(); assert.equal(await game.begin(), newest);
    }
  }
  pc.settle();

  // Many saves at once: the last one is on disk, without writing each of them.
  const wrote = pc.writes;
  for (let i = 20; i < 40; i++) { game.state.poe2Cards.packs.push(pack(i)); game.save(); }
  await rest();
  assert.equal(pc.copy.get("cards"), pc.web.get(CARDS));
  assert(pc.writes - wrote <= 2);
  console.log("Card saves passed. Crashes, older versions, damaged copies, full storage and quick saves.");
})().catch(error => { console.error(error); process.exit(1); });
