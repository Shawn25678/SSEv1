const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('app.js', 'utf8');
const fn = source.slice(source.indexOf('function applyImportedState(next) {'), source.indexOf('function samePath(a, b) {'));
const original = { logs: [{ id: 'keep-me' }] };
let stored = 'original';
let failSave = false, sizeSyncs = 0;
const context = vm.createContext({
  state: original, STORAGE_KEY: 'test', defaultState: () => ({ logs: [], hunted: [], customBosses: [] }),
  migrateTheme: t => t || {}, applyTheme() {}, render() {}, syncAppScale() { sizeSyncs++; },
  localStorage: { setItem(key, value) { if (failSave) throw Error('quota'); stored = value; } }
});
vm.runInContext(fn, context);
vm.runInContext(source.slice(source.indexOf('function restorePoe1WealthState('), source.indexOf('function uid(')), context);
for (const invalid of [null, [], {}, { logs: {} }, { logs: [null] }, { logs: [{ drops: {} }] }, { logs: [{ drops: [null] }] }, { logs: [], hunted: {} }, { logs: [], customBosses: [null] }, { logs: [], theme: [] }]) {
  assert.throws(() => context.applyImportedState(invalid));
  assert.equal(context.state, original);
  assert.equal(stored, 'original');
}
failSave = true;
assert.throws(() => context.applyImportedState({ logs: [] }));
assert.equal(context.state, original);
failSave = false;
context.applyImportedState({ logs: [{ id: 'imported', drops: [{ name: 'Divine Orb', qty: 1 }] }], customBosses: null });
assert.equal(sizeSyncs, 1, "Apply window size only after a successful restore");
assert.equal(context.state.logs[0].id, 'imported');
assert.equal(context.state.customBosses.length, 0);
assert.equal(JSON.parse(stored).logs[0].id, 'imported');
context.applyImportedState({logs:[],poe2CardsEnabled:true});
assert.equal(context.state.poe2CardsEnabled,false,"Backups cannot opt into Cards");
context.state.poe2CardsEnabled=true;
context.applyImportedState({logs:[],poe2CardsEnabled:false});
assert.equal(context.state.poe2CardsEnabled,true,"Keep local opt-in across restores");
assert.throws(() => context.applyImportedState({logs:[],poe2Cards:{welcomeClaimed:"no"}}));
context.applyImportedState({logs:[],poe2Cards:{welcomeClaimed:true}});
assert.equal(context.state.poe2Cards.welcomeClaimed,true);
for (const older of [{logs:[]},{logs:[],poe2Cards:{elapsed:42,welcomeClaimed:false}}]) {
  context.applyImportedState(older);
  assert.equal(context.state.poe2Cards.welcomeClaimed,true);
  assert.equal(JSON.parse(stored).poe2Cards.welcomeClaimed,true);
  assert.equal(context.state.poe2Cards.elapsed,older.poe2Cards?.elapsed);
}
console.log('Backup import: invalid inputs preserve data; storage failure preserves session; valid import succeeds.');
