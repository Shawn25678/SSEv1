const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { sse: source, shared, take } = require('./page-source.cjs');
const link = fs.readFileSync('card-link.js', 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const restore = take(source, 'applyImportedState', 'restoreResetCards', 'importCardBackup', 'restorePoe1WealthState', 'poe1LegacyPriceErrors');

// One browser profile: SSE's save, the game's own save and a disk for backups.
function profile({ standalone = false, sse = null, cards = null, state } = {}) {
  const p = { sse, cards, disk: [], failing: () => false, diskFails: false, sizeSyncs: 0, answer: true };
  const files = { test: 'sse', 'sse-cards-v1': 'cards', 'sse-cards-number': 'number' };
  const ctx = p.ctx = vm.createContext({
    state, STORAGE_KEY: 'test', defaultState: () => ({ logs: [], hunted: [], customBosses: [] }),
    migrateTheme: t => t || {}, applyTheme() {}, render() {}, syncAppScale() { p.sizeSyncs++; }, showToast() {},
    ui: {}, cardsEnabled: () => false, activeGame: () => ctx.state.activeGame || 'poe2', leagueId: () => 'Test', prices: { league: 'Test' },
    window: { chrome: { webview: { postMessage() {} } } }, document: {}, console: { warn() {} }, setTimeout, clearTimeout, confirm: () => p.answer,
    webviewJson: async msg => {
      assert.equal(msg.type, 'cards-backup');
      if (p.diskFails) throw Error('disk full');
      p.disk.push(msg.json);
      return { name: 'SSE-Cards.json' };
    },
    localStorage: {
      getItem: key => p[files[key]] ?? null,
      removeItem(key) { p[files[key]] = null; },
      setItem(key, value) {
        if (p.failing(files[key], value)) throw Object.assign(Error('full'), { name: 'QuotaExceededError' });
        p[files[key]] = value;
      }
    }
  });
  vm.runInContext(take(shared, 'uid', 'CARD_LEDGER_KEY', 'CARD_NUMBER_KEY', 'cardSaveMark', 'cardNumbers', 'storeNumbered', 'keepCardCopy', 'newerCardCopy', 'CARD_PACK_ODDS', 'validRewardClaim', 'preservePackClaims', 'validateCardProgress',
    'cardsInSave', 'cardBackupSnapshot', 'readCardBackup') + '\nvar standaloneBeta = ' + standalone + ';\n' + link + restore, ctx);
  p.held = () => JSON.parse(p.cards).poe2Cards;
  return p;
}
const gift = { id: 'a'.repeat(64), divines: 3, exalts: 5 };
const progress = {
  rewardClaims: [gift],
  elapsed: 3150000, packMisses: 5, welcomeClaimed: true, tybtClaimed: true, boosterBoxClaimed: true, claimedSleeves: ['clear', 'cinder'],
  sleeves: { 'Voices/gold': 'clear' }, sleeveFits: { 'Voices/gold': 'perfect-loader' }, sleeveLoaders: { 'Voices/gold': 'cinder' }, slots: { 4: 'Voices/gold' },
  exchanges: [{ from: 'chaos', to: 'divine', debit: 300, credit: 10 }],
  packs: [{ at: 100, uniqueBox: { seed: 4, locked: true, purchase: { type: 'eclipse' } } },
    { at: 120, uniqueBox: { seed: 9, item: 'Voices', finish: 'gold', extraCards: [{ seed: 8, item: 'Bramblejack' }] } }]
};
const legacy = { at: 14, uniqueBox: { seed: 9, item: 'currency-divine', sale: { divines: 1 } } };
const older = { poe2Cards: progress, logs: [{ ...legacy, id: 'loot', drops: [{ name: 'unrelated' }] }, { id: 'untouched' }], activeGame: 'poe1', hotkeyLog: 'F12' };
const queued = { ...progress, packs: [legacy, ...progress.packs] };
const lean = { logs: [{ at: 14, id: 'loot', drops: [{ name: 'unrelated' }] }, { id: 'untouched' }], activeGame: 'poe1', hotkeyLog: 'F12' };

(async () => {
  // --- full SSE backups
  {
    const original = { logs: [{ id: 'keep-me' }] };
    const p = profile({ sse: 'original', state: original }), { ctx } = p;
    for (const invalid of [null, [], {}, { logs: {} }, { logs: [null] }, { logs: [{ drops: {} }] }, { logs: [{ drops: [null] }] }, { logs: [], hunted: {} }, { logs: [], customBosses: [null] }, { logs: [], theme: [] },
      { logs: [], poe2Cards: { welcomeClaimed: 'no' } }, { logs: [], poe2Cards: { tybtClaimed: 1 } }, { logs: [], poe2Cards: { boosterBoxClaimed: 'yes' } }]) {
      await assert.rejects(ctx.applyImportedState(invalid));
      assert.equal(ctx.state, original);
      assert.equal(p.sse, 'original');
      assert.equal(p.cards, null);
    }
    p.failing = () => true;
    await assert.rejects(ctx.applyImportedState({ logs: [] }));
    assert.equal(ctx.state, original);
    p.failing = () => false;
    await ctx.applyImportedState({ logs: [{ id: 'imported', drops: [{ name: 'Divine Orb', qty: 1 }] }], customBosses: null });
    assert.equal(p.sizeSyncs, 1, 'Apply window size only after a successful restore');
    assert.equal(ctx.state.logs[0].id, 'imported');
    assert.equal(ctx.state.customBosses.length, 0);
    assert.equal(JSON.parse(p.sse).logs[0].id, 'imported');
    await ctx.applyImportedState({ logs: [], poe2CardsEnabled: true });
    assert.equal(ctx.state.poe2CardsEnabled, false, 'Backups cannot opt into Cards');
    ctx.state.poe2CardsEnabled = true;
    await ctx.applyImportedState({ logs: [], poe2CardsEnabled: false });
    assert.equal(ctx.state.poe2CardsEnabled, true, 'Keep local opt-in across restores');
    // Cards in a full backup go to the game's save. Spent codes stay spent.
    await ctx.applyImportedState({ logs: [], poe2Cards: { packs: [], welcomeClaimed: true, tybtClaimed: true, boosterBoxClaimed: true, rewardClaims: [gift] } });
    assert.equal(ctx.state.poe2Cards, undefined);
    assert(!('poe2Cards' in JSON.parse(p.sse)));
    await ctx.applyImportedState({ logs: [], poe2Cards: { packs: [], elapsed: 42, welcomeClaimed: false, tybtClaimed: false, boosterBoxClaimed: false } });
    assert.deepEqual(p.held(), { packs: [], elapsed: 42, welcomeClaimed: true, tybtClaimed: true, boosterBoxClaimed: true, rewardClaims: [{ id: gift.id, divines: 0, exalts: 0 }] });
    // A file without cards never empties the binder.
    const before = p.cards;
    await ctx.applyImportedState({ logs: [] });
    assert.equal(p.cards, before);
    // If SSE's half can't be written, the cards go back too.
    p.failing = file => file === 'sse';
    await assert.rejects(ctx.applyImportedState({ logs: [], poe2Cards: { packs: [], elapsed: 99 } }));
    assert.equal(p.held().elapsed, 42);
    p.failing = () => false;
    for (const rewardClaims of [{}, [null], [gift, gift], [{ ...gift, id: 'bad' }], [{ ...gift, divines: 1.2 }], [{ ...gift, exalts: -1 }]])
      await assert.rejects(ctx.applyImportedState({ logs: [], poe2Cards: { rewardClaims } }), /Invalid card progress/);
  }
  console.log('Backup import: invalid inputs preserve data; storage failure preserves both saves; valid import succeeds.');

  // --- card backups
  const { ctx: rules } = profile({ state: older });
  const snapshot = plain(rules.cardBackupSnapshot(older));
  assert.deepEqual(snapshot, { sseCardBackup: 1, poe2Cards: queued });
  assert.deepEqual(plain(rules.cardsInSave(older)), queued, 'The move keeps every card, in the same order as a backup');
  assert.equal(rules.cardBackupSnapshot({ logs: [] }), null);
  assert.throws(() => rules.cardBackupSnapshot({ poe2Cards: { packs: [{ uniqueBox: { seed: -1 } }] } }));
  for (const packMisses of [-1, 6, 1.5, '4'])
    assert.throws(() => rules.readCardBackup({ sseCardBackup: 1, poe2Cards: { packs: [], packMisses } }), /Invalid card progress/);

  // Run startup in script order. A test that calls restoreResetCards only after
  // all declarations are initialized cannot catch an early read of the odds.
  const file = { json: JSON.stringify(snapshot), path: 'cards.json' };
  const boot = source.slice(0, source.indexOf('\napplyTheme();')) + take(source, 'restoreResetCards', 'restorePoe1WealthState', 'poe1LegacyPriceErrors') +
    '\n;({notice:cardRestoreNotice})';
  for (const standalone of [true, false]) for (const packMisses of [0, 5]) {
    const cards = { ...queued, packMisses }, saved = {};
    const window = { sseStartup: { standalone }, sseCardRestore: { path: file.path, json: JSON.stringify({ sseCardBackup: 1, poe2Cards: cards }) } };
    const localStorage = { getItem: key => saved[key] ?? null, setItem: (key, value) => { saved[key] = value; } };
    const result = vm.runInNewContext(boot, { window, localStorage });
    assert.match(result.notice, /^Cards restored/);
    assert.deepEqual(JSON.parse(saved['sse-cards-v1']), { sseCardBackup: 1, poe2Cards: cards });
    assert(!('sseCardRestore' in window));
  }
  for (const [survivor, other] of [['sse', 'cards'], ['cards', 'sse']]) {
    const p = profile({ state: {}, [survivor]: 'surviving save' });
    p.ctx.restoreResetCards(file);
    assert.equal(p[survivor], 'surviving save');
    assert.equal(p[other], null);
  }
  for (const standalone of [true, false]) {
    const p = profile({ standalone, state: structuredClone(lean), sse: JSON.stringify(lean), cards: JSON.stringify({ sseCardBackup: 1, poe2Cards: { packs: [], elapsed: 7 } }) }), { ctx } = p;
    p.answer = false;
    assert.equal(await ctx.applyImportedState(snapshot), false);
    assert.equal(p.held().elapsed, 7);
    p.answer = true;
    await assert.rejects(ctx.applyImportedState({ sseCardBackup: 1, poe2Cards: { packs: [{}] } }));
    p.failing = () => true;
    await assert.rejects(ctx.applyImportedState(snapshot));
    assert.equal(p.held().elapsed, 7);
    p.failing = () => false;
    await ctx.applyImportedState(snapshot);
    assert.deepEqual(p.held(), queued);
    assert.deepEqual(JSON.parse(p.sse), lean, 'A card backup never touches the rest of SSE');
    assert.deepEqual(plain(await ctx.readCards()), snapshot);
    const old = structuredClone(snapshot);
    for (const key of ['tybtClaimed', 'boosterBoxClaimed', 'rewardClaims']) delete old.poe2Cards[key];
    await ctx.applyImportedState(old);
    assert.deepEqual(p.held().rewardClaims, [{ id: gift.id, divines: 0, exalts: 0 }]);
    assert.equal(p.held().tybtClaimed, true);
    assert.equal(p.held().boosterBoxClaimed, true);
  }
  console.log('Cards backup, automatic recovery, legacy receipts, replacement and isolation passed.');

  // --- the one-time move into the game's own save
  for (const standalone of [true, false]) {
    const start = () => profile({ standalone, sse: JSON.stringify(older), state: standalone
      ? { poe2Cards: structuredClone(progress), logs: [{ ...legacy, id: 'loot' }, { id: 'untouched' }] } : structuredClone(older) });
    const untouched = p => {
      assert.deepEqual(JSON.parse(p.sse), older);
      assert.equal(p.cards, null);
      assert.deepEqual(plain(p.ctx.cardsInSave(p.ctx.state)), queued);
    };
    let p = start();
    await p.ctx.moveCardsOut();
    assert.deepEqual(JSON.parse(p.disk[0]), { sseCardBackup: 1, poe2Cards: queued }, 'A full copy is on disk first');
    assert.deepEqual(p.held(), queued);
    assert.deepEqual(JSON.parse(p.sse), lean, 'Loot, settings and history stay with SSE');
    assert.equal(p.ctx.cardsInSave(p.ctx.state), null);
    await p.ctx.moveCardsOut();
    assert.equal(p.disk.length, 1, 'It moves once');
    // No copy on disk, no move.
    p = start(); p.diskFails = true;
    await assert.rejects(p.ctx.moveCardsOut());
    untouched(p);
    // Room for only one of the two: SSE's copy shrinks before the new one is written.
    p = start();
    p.failing = (which, value) => value.length + (which === 'cards' ? p.sse : p.cards || '').length > JSON.stringify(older).length + 200;
    await p.ctx.moveCardsOut();
    assert.deepEqual(p.held(), queued);
    assert.deepEqual(JSON.parse(p.sse), lean);
    // No room at all: everything returns to how it was.
    p = start(); p.failing = which => which === 'cards';
    await assert.rejects(p.ctx.moveCardsOut());
    untouched(p);
    // A collection that already lives in the game's save always wins.
    p = start(); p.cards = 'the real one';
    await p.ctx.moveCardsOut();
    assert.equal(p.cards, 'the real one');
    assert.equal(p.disk.length, 0);
  }
  // Damaged entries are kept as they are, not dropped or refused.
  const odd = profile({ sse: '{}', state: { logs: [], poe2Cards: { packs: [{ uniqueBox: { seed: 'x' } }, null], packMisses: 77 } } });
  await odd.ctx.moveCardsOut();
  assert.equal(odd.held().packs.length, 2);
  assert.equal(odd.held().packMisses, 77);
  console.log('Moving the collection: verified copy first, tight storage, failures, both modes and damaged entries passed.');
})();
