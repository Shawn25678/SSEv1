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
vm.runInContext(source.slice(source.indexOf('const CARD_PACK_ODDS'),source.indexOf('const cardRestoreNotice')),context);
vm.runInContext(source.slice(source.indexOf('function validRewardClaim('),source.indexOf('const CARD_SLEEVES')),context);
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
assert.throws(() => context.applyImportedState({logs:[],poe2Cards:{tybtClaimed:1}}));
assert.throws(() => context.applyImportedState({logs:[],poe2Cards:{boosterBoxClaimed:"yes"}}));
context.applyImportedState({logs:[],poe2Cards:{welcomeClaimed:true,tybtClaimed:true,boosterBoxClaimed:true}});
assert.equal(context.state.poe2Cards.welcomeClaimed,true);
for (const older of [{logs:[]},{logs:[],poe2Cards:{elapsed:42,welcomeClaimed:false,tybtClaimed:false,boosterBoxClaimed:false}}]) {
  context.applyImportedState(older);
  assert.equal(context.state.poe2Cards.welcomeClaimed,true);
  assert.equal(JSON.parse(stored).poe2Cards.welcomeClaimed,true);
  assert.equal(context.state.poe2Cards.tybtClaimed,true);
  assert.equal(context.state.poe2Cards.boosterBoxClaimed,true);
  assert.equal(JSON.parse(stored).poe2Cards.boosterBoxClaimed,true);
  assert.equal(JSON.parse(stored).poe2Cards.tybtClaimed,true);
  assert.equal(context.state.poe2Cards.elapsed,older.poe2Cards?.elapsed);
}
console.log('Backup import: invalid inputs preserve data; storage failure preserves session; valid import succeeds.');

const gift={id:'a'.repeat(64),divines:3,exalts:5};
for(const rewardClaims of [{},[null],[gift,gift],[{...gift,id:'bad'}],[{...gift,divines:1.2}],[{...gift,exalts:-1}]]){
  assert.throws(()=>context.applyImportedState({logs:[],poe2Cards:{rewardClaims}}),/Invalid card progress/);
}
context.state.poe2Cards.rewardClaims=[gift];
context.applyImportedState({logs:[]});
assert.deepEqual(JSON.parse(stored).poe2Cards.rewardClaims,[{id:gift.id,divines:0,exalts:0}]);
const progress={
  rewardClaims:[gift],
  elapsed:3150000, packMisses:5, welcomeClaimed:true, tybtClaimed:true, boosterBoxClaimed:true, claimedSleeves:['clear','cinder'],
  sleeves:{'Voices/gold':'clear'}, sleeveFits:{'Voices/gold':'perfect-loader'}, sleeveLoaders:{'Voices/gold':'cinder'}, slots:{4:'Voices/gold'},
  exchanges:[{from:'chaos',to:'divine',debit:300,credit:10}],
  packs:[{at:100,uniqueBox:{seed:4,locked:true,purchase:{type:'eclipse'}}},
    {at:120,uniqueBox:{seed:9,item:'Voices',finish:'gold',extraCards:[{seed:8,item:'Bramblejack'}]}}]
};
const legacy={at:14,uniqueBox:{seed:9,item:'currency-divine',sale:{divines:1}}};
const before={poe2Cards:progress,logs:[{...legacy,id:'loot',drops:[{name:'unrelated'}]},{id:'untouched'}],activeGame:'poe1',hotkeyLog:'F12'};
const snapshot=context.cardBackupSnapshot(before);
const queued={...progress,packs:[legacy,...progress.packs]};
assert.deepEqual(JSON.parse(JSON.stringify(snapshot)),{sseCardBackup:1,poe2Cards:queued});
assert.equal(context.cardBackupSnapshot({logs:[]}),null);
assert.throws(()=>context.cardBackupSnapshot({poe2Cards:{packs:[{uniqueBox:{seed:-1}}]}}));
for (const packMisses of [-1, 6, 1.5, "4"]) {
  assert.throws(()=>context.readCardBackup({sseCardBackup:1,poe2Cards:{packs:[],packMisses}}), /Invalid card progress/);
}
const file={json:JSON.stringify(snapshot),path:'cards.json'};
// Run startup in script order. A test that calls restoreResetCards only after
// all declarations are initialized cannot catch an early read of the odds.
const boot=source.slice(0,source.indexOf('\napplyTheme();'))+
  source.slice(source.indexOf('function restorePoe1WealthState('),source.indexOf('function uid('))+
  source.slice(source.indexOf('function recordBossKill('),source.indexOf('const CARD_SLEEVES'))+fn+
  '\n;({notice:cardRestoreNotice,loaded:state.poe2Cards})';
for(const standalone of [true,false])for(const packMisses of [0,5]){
  const cards={...queued,packMisses};
  const window={sseStartup:{standalone},sseCardRestore:{path:file.path,json:JSON.stringify({sseCardBackup:1,poe2Cards:cards})}};
  let saved=null;
  const localStorage={getItem:()=>saved,setItem:(key,value)=>{saved=value;}};
  const result=vm.runInNewContext(boot,{window,localStorage});
  assert.match(result.notice,/^Cards restored/);
  assert.deepEqual(JSON.parse(saved),{poe2Cards:cards});
  assert.deepEqual(JSON.parse(JSON.stringify(result.loaded)),cards);
  assert(!('sseCardRestore' in window));
}
context.localStorage.getItem=()=>stored;
stored=null;
assert.match(context.restoreResetCards(file),/restored/);
assert.deepEqual(JSON.parse(stored),{poe2Cards:queued});
stored='surviving save';
context.restoreResetCards(file);
assert.equal(stored,'surviving save');
for(const standalone of [true,false]) {
  context.standaloneBeta=standalone;
  context.state=structuredClone(before);
  stored=JSON.stringify(before);
  context.confirm=()=>false;
  assert.equal(context.applyImportedState(snapshot),false);
  assert.deepEqual(JSON.parse(stored),before);
  context.confirm=()=>true;
  assert.throws(()=>context.applyImportedState({sseCardBackup:1,poe2Cards:{packs:[{}]}}));
  failSave=true;
  assert.throws(()=>context.applyImportedState(snapshot));
  assert.deepEqual(JSON.parse(stored),before);
  assert.deepEqual(context.state,before);
  failSave=false;
  context.applyImportedState(snapshot);
  const restored=JSON.parse(stored);
  assert.equal(restored.hotkeyLog,'F12');
  assert.equal(restored.activeGame,'poe1');
  assert.deepEqual(restored.logs,[{id:'loot',at:14,drops:[{name:'unrelated'}]},{id:'untouched'}]);
  assert.deepEqual(restored.poe2Cards,queued);
  assert.deepEqual(JSON.parse(JSON.stringify(context.cardBackupSnapshot(restored))),JSON.parse(file.json));
  const older = structuredClone(snapshot);
  delete older.poe2Cards.tybtClaimed;
  delete older.poe2Cards.boosterBoxClaimed;
  delete older.poe2Cards.rewardClaims;
  context.applyImportedState(older);
  assert.deepEqual(JSON.parse(stored).poe2Cards.rewardClaims,[{id:gift.id,divines:0,exalts:0}]);
  assert.equal(JSON.parse(stored).poe2Cards.tybtClaimed,true);
  assert.equal(JSON.parse(stored).poe2Cards.boosterBoxClaimed,true);
}
console.log('Cards backup, automatic recovery, legacy receipts, replacement and isolation passed.');
