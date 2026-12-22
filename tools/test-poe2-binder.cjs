// Offline PoE 2 binder and timed-pack checks. No desktop profile or trade requests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {vaultRules} = require("./page-source.cjs");
const vault = fs.readFileSync("unique-vault-logic.js","utf8")+"\n"+fs.readFileSync("unique-vault.js","utf8");
const data = fs.readFileSync("unique-vault-data.js","utf8");
let now = 0, storage, failed=false, draws=[], randomCalls=0;
const clockMath=Object.create(Math);
clockMath.random=()=>{ randomCalls++; return draws.shift() ?? .8; };
const ctx = vm.createContext({
  cardCacheReady:()=>true,
  Math:clockMath, performance:{now:()=>now},
  crypto:{ getRandomValues(array){ array[0]=0xcabb0000+randomCalls;return array; },randomUUID:()=>"test-trade" },
  window:{}, document:{hidden:true,querySelector:()=>null}, ui:{view:"dash"},
  state:{logs:[],activeGame:"poe2"}, showToast(){},
  save(){if(failed)throw Error("full"); storage=JSON.stringify(ctx.state);}
});
vm.runInContext(data,ctx);
vm.runInContext(vaultRules,ctx);
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
  "loadCatalog(); window.test={lockCard, quoteSale, specialOnly, inventory, recentStash, readBinder, binderSpreads, stashBinder, binderCollection, stashRows, filteredSlots, matchesLabel, fileStash, changeBinder, collectPack, tradeCopies, sleeveFor, sleeveFitFor, setSleeve, loaderFor, planSleeve, claimSleeve, CARD_SLEEVES, redeemReward, collectionSets, vampireIds, hasUpgrade, saleLimit, journalFoils};"),ctx);
const test=ctx.window.test;
const inventory=()=>test.inventory(ctx.collectionReceipts());
const book=()=>test.readBinder(inventory().counts);
const tick=(ms,flush=false)=>{now+=ms;ctx.syncCardClock(flush);};
const reload=()=>{ctx.state=JSON.parse(storage);now=0;tick(0);};
tick(0);
tick(2*3600000,true);
assert.equal(ctx.cardRuntime(),0);
assert.equal(randomCalls,0);
assert.equal(storage,undefined,"No card saves or rolls before opt-in");
ctx.state.poe2CardsEnabled=true;
tick(0);
// Partial session carries, time outside the app does not. Include tray/hidden time.
tick(350000,true);
assert.equal(randomCalls,0);
reload();
draws=[1/6-Number.EPSILON,1/6,1/5,.0];
tick(249999);
assert.equal(randomCalls,0);
tick(1);
assert.equal(randomCalls,1);
assert.equal(inventory().sealed,1);
const won=JSON.parse(storage).poe2Cards.packs[0].uniqueBox.seed;
reload();
assert.equal(inventory().next.seed,won);
tick(600000);
assert.equal(inventory().sealed,1);
tick(1200000);
assert.equal(randomCalls,4);
assert.equal(inventory().sealed,2);
assert.equal(inventory().next.seed,won);
assert.equal(ctx.state.logs.length,0);
assert.equal(ctx.cardRuntime(),2400000);
ctx.state.activeGame="poe1";tick(0);
tick(20*600000);
assert.equal(randomCalls,4);
assert.equal(ctx.cardRuntime(),2400000);
assert.equal(test.collectPack(inventory().next),undefined);
ctx.state.activeGame="poe2";tick(0);
tick(1000,true);
assert.equal(ctx.cardRuntime(),2401000);
// Failed persistence retries the same outcome, including the seed.
failed=true;draws=[0];tick(599000);
assert.equal(inventory().sealed,3);
const pending=ctx.state.poe2Cards.packs[0].uniqueBox.seed;
failed=false;tick(30000);reload();
assert.equal(randomCalls,5);
assert.equal(ctx.state.poe2Cards.packs[0].uniqueBox.seed,pending);
const sealed=inventory().next;
failed=true;
assert.throws(()=>test.collectPack(sealed),/full/);
assert.equal(inventory().next,sealed);
failed=false;
assert.equal(test.collectPack(sealed).length,11);
assert.equal(test.collectPack(sealed),undefined);
assert.equal(ctx.state.logs.length,0);
reload();
assert.equal(inventory().sealed,2);
assert.equal([...inventory().counts.values()].reduce((n,x)=>n+x.copies,0),11);
// Legacy boss pack and timed pack use a single oldest-first queue.
ctx.state.logs=[{at:1,drops:[],uniqueBox:{seed:71}}];
assert.equal(inventory().next.seed,71);
assert.equal(test.collectPack(inventory().next).length,11);
assert.equal(ctx.state.logs[0].drops.length,0);
assert.equal(ctx.state.logs[0].uniqueBox.extraCards.length,9);

const bonus=ctx.state.logs[0].uniqueBox.bonus;
const key=bonus.item+"/standard";
assert(test.setSleeve(key,"clear"));
assert(test.changeBinder(3,key));
reload();
assert.equal(book().positions.get(key),3);
assert.equal(test.binderCollection(book()).counts.size,1);
assert.equal(test.binderCollection(book()).currency,1);
const stacks=(scope="loose",group="",type="",query="")=>test.stashRows(book(),inventory().counts,scope,group,type,query);
assert(stacks("owned").some(row=>row.key===key && row.slot===3));
assert.equal(stacks().reduce((n,row)=>n+row.qty,0),21);
assert.equal(stacks("owned").reduce((n,row)=>n+row.qty,0),22);
assert.equal(stacks("owned","","Currency").reduce((n,row)=>n+row.qty,0),2);
assert(stacks("missing").every(row=>!row.qty && !row.key));
// The filter cannot invent a print on a missing card, even in an empty book.
{
  const missing=group=>test.stashRows(book(),new Map(),"missing",group,"","");
  const ids=group=>Array.from(missing(group),r=>r.item.id);
  for(const query of ["makoto","cursed blade"]){
    const matches=test.stashRows(book(),new Map(),"missing","","Two Hand Swords",query);
    assert.deepEqual(Array.from(matches,r=>r.item.id),["Makoto"]);
  }
  for(const [id,alias] of [["Windripper","greatbow"],["Killjoy","buckled wraps"],["Irongrasp","knight armour"],
    ["Midnight_Braid","linen belt"],["Pragmatism","maji platemail"],["Umbilicus_Immortalis","rawhide belt"],["Makoto","cursed blade"]]){
    const item=ctx.window.SSEUniqueCatalog.find(row=>row.id===id);
    const filed={slots:new Map([[4,id]]),prints:new Map([[id,{item,rank:0}]])};
    for(const query of [alias,item.base.toLowerCase(),item.name.toLowerCase()]){
      assert(test.stashRows(book(),new Map(),"missing","","",query).some(row=>row.item.id===id),query);
      assert.deepEqual(Array.from(test.filteredSlots(filed,"","",query),row=>row.slot),[4],query);
      assert(test.matchesLabel(item,query),query);
    }
  }
  assert.deepEqual(ids("gold"),Array.from(test.specialOnly));
  assert(missing("gold").every(r=>r.rank===2));
  assert.deepEqual(ids("mirror"),["currency-mirror","currency-hinekoras-lock"]);
  assert(missing("standard").every(r=>r.rank===0 && !test.specialOnly.includes(r.item.id) && !ids("mirror").includes(r.item.id)));
  assert(missing("holo").every(r=>r.rank===1 && !test.specialOnly.includes(r.item.id) && !r.item.bonus));
  assert.equal(missing("foil").length,missing("holo").length+test.specialOnly.length+ids("mirror").length);
  assert.equal(missing("").length,missing("standard").length+test.specialOnly.length+ids("mirror").length);
  const filed=new Map([["Blackbraid",{byFinish:[["Blackbraid/standard"],,["Blackbraid/gold"]]}]]);
  const rows=(scope,group)=>test.stashRows(book(),filed,scope,group,"","blackbraid");
  assert.equal(rows("missing","holo")[0].rank,1);
  assert.equal(rows("missing","standard").length,0);
  assert.equal(rows("all","gold").length,0);
  assert.equal(rows("owned","").length,2);
}
assert.equal(test.sleeveFor(key).id,"clear");
// Fill holes across pages, including currency cards, with no repeat IDs.
const placed=test.fileStash("place");
assert.equal(placed.size,inventory().counts.size-1);
assert(placed.size>9);
assert.deepEqual([...placed.keys()].slice(0,4),[0,1,2,4]);
reload();
assert.equal(book().slots.get(3),key);
assert.equal(test.binderCollection(book()).counts.size,book().slots.size);
assert.equal(test.fileStash("place").size,0);
assert.equal(stacks().reduce((n,row)=>n+row.qty,0),21-placed.size);
const receipt=(finish,seed)=>({uniqueBox:{seed,item:"Temporalis",finish,foil:finish!=="standard"}});
ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[receipt("standard",10)],poe2Cards:{elapsed:0,packs:[receipt("holo",11)]}};
const std="Temporalis/standard",holo="Temporalis/holo";
const place=test.changeBinder, sleeveCard=test.setSleeve;
const receipts=JSON.stringify(ctx.state.poe2Cards.packs);
assert.equal(sleeveCard(null,"clear"),false);
assert.equal(sleeveCard("Temporalis/gold","clear"),false);
assert.equal(sleeveCard(std,"fake"),false);
assert.equal(sleeveCard(std,"prism"),false);
assert.equal(test.sleeveFor(std).id,"bare");
assert.equal(sleeveCard(std,"clear"),true);
reload();
assert.equal(test.sleeveFor(std).id,"clear");
assert.equal(book().slots.size,0);
assert.equal(test.sleeveFor(holo).id,"bare");
assert.equal(JSON.stringify(ctx.state.poe2Cards.packs),receipts);
assert.equal(place(0,"Temporalis/gold"),false);
assert.equal(place(-1,std),false);
assert.equal(place(0,std),true);
assert.equal(place(1,holo),true);
const index=test.binderCollection(book());
assert.equal(index.unique,1);
assert.equal(index.foils,1);
// Same catalogue as the cover. Multiple foil finishes and duplicate slots
// contribute once, and Mirror currency is a foil even at saved rank zero.
{
  const eligible=test.stashRows(book(),new Map(),"all","foil","","");
  assert.equal(eligible.length,528);
  const unique={id:"Facebreaker"},mirror={id:"currency-mirror",art:"mirror",bonus:true};
  const prints=new Map([["a",{item:unique,rank:1}],["b",{item:unique,rank:3}],
    ["m",{item:mirror,rank:0}],["c",{item:{id:"currency-chaos",art:"chaos",bonus:true},rank:0}]]);
  const grouped=test.binderCollection({slots:new Map(["a","b","a","m","m","c"].map((key,i)=>[i,key])),prints});
  assert.equal(grouped.counts.size,3);
  assert.equal(grouped.foilCards,2);
}
assert.equal(index.counts.get("Temporalis").best,1);
assert.equal(test.binderCollection({slots:new Map()}).unique,0);
assert.equal(place(0,holo),true);
assert.equal(book().slots.get(1),std);
assert.equal(place(17,holo),true);
assert.equal(book().slots.has(0),false);
assert.equal(book().slots.size,2);
assert.equal(sleeveCard(holo,"fake"),false);
assert.equal(test.claimSleeve("clear"),false);
assert.equal(test.claimSleeve("fake"),false);
for (const sleeve of test.CARD_SLEEVES.filter(s=>s.minutes)) {
  // Each sleeve fixture starts just before its unlock with a fresh pack clock.
  ctx.state.poe2Cards.elapsed=sleeve.minutes*60000-1;
  ctx.state.poe2Cards.packMisses=0;
  assert.equal(sleeveCard(holo,sleeve.id),false);
  assert.equal(test.claimSleeve(sleeve.id),false);
  const r=ctx.advanceCardTime(1);
  assert.equal(r.unlocks[0].id,sleeve.id);
  assert.equal(sleeveCard(holo,sleeve.id),false);
  failed=true;
  assert.throws(()=>test.claimSleeve(sleeve.id),/full/);
  failed=false;
  assert.equal(test.claimSleeve(sleeve.id),true);
  reload();
  assert.equal(test.claimSleeve(sleeve.id),false);
  assert.equal(sleeveCard(holo,sleeve.id),true);
  assert.equal(test.sleeveFor(holo).id,sleeve.id);
  assert.equal(test.sleeveFor(std).id,"clear");
}
reload();
assert.equal(book().slots.get(17),holo);
// A gap in the two-page view must not change physical pockets used by trades and sales.
const pages=(slots,matches=null)=>Array.from(test.binderSpreads(slots,matches));
assert.deepEqual(pages(book().slots),[0,16]);
assert.deepEqual(pages(new Map()),[0]);
assert.deepEqual(pages(new Map([[7,std],[14,holo],[19,std],[31,holo]])),[0,8,16,24]);
assert.deepEqual(pages(book().slots,[]),[0]);
assert.deepEqual(pages(book().slots,Array(9)),[0,8]);
{
  const original=storage;
  const filed=book().slots;
  const oldPlacement=new Map([[1,holo],[17,std]]);
  assert(!test.stashBinder(oldPlacement));
  assert(!test.stashBinder(new Map([[1,std]])));
  assert(!test.stashBinder(new Map()));
  assert.equal(storage,original);
  failed=true;
  assert.throws(()=>test.stashBinder(filed),/full/);
  failed=false;
  assert.deepEqual([...book().slots],[...filed]);
  assert(test.stashBinder(filed));
  reload();
  assert.equal(book().slots.size,0);
  const emptied=JSON.parse(original);
  emptied.poe2Cards.slots={};
  assert.deepEqual(JSON.parse(storage),emptied);
  storage=original;
  reload();
}
{
  // A locked card stays in its pocket through the stash button, dragging,
  // sorting and selling, and the lock survives a restart.
  const original=storage,filed=book().slots;
  assert.equal(filed.get(17),holo);assert.equal(filed.get(1),std);
  assert.equal(test.lockCard("Nothing/standard",true),false);
  failed=true;assert.throws(()=>test.lockCard(holo,true),/full/);failed=false;
  assert.equal(book().locked.size,0);
  assert(test.lockCard(holo,true));reload();
  assert.deepEqual([...book().locked],[holo]);
  assert(!test.stashBinder(filed),"The old plan may not take a locked card");
  assert(!test.changeBinder(17,null));
  assert(!test.quoteSale(new Map([[holo,1]]),inventory(),17));
  assert(test.changeBinder(20,holo,17),"It may still move inside the binder");
  assert(test.changeBinder(17,holo,20));
  assert(test.stashBinder(new Map([...filed].filter(([,k])=>k!==holo))));reload();
  assert.deepEqual([...book().slots.values()],[holo]);
  assert.equal(test.saleLimit({count:3,filed:1,rank:1,locked:true},"all"),2);
  assert.equal(test.saleLimit({count:3,filed:1,rank:1,locked:true},"binder"),0);
  assert(test.lockCard(holo,false));
  assert(test.changeBinder(17,null));
  // Upgrade Standard leaves a locked Standard alone.
  storage=original;reload();
  assert(test.changeBinder(17,null));
  assert(test.lockCard(std,true));
  assert.equal(test.fileStash("upgrade").size,0);
  assert(test.lockCard(std,false));
  assert(test.fileStash("upgrade").size>0);
  // Damaged or older saves simply have no locks.
  storage=original;reload();ctx.state.poe2Cards.lockedCards="x";
  assert.equal(book().locked.size,0);
  storage=original;reload();
  console.log("PASS locked cards stay in the binder.");
}
console.log("PASS hidden empty spreads, filtered counts, stash all, stale layouts, rollback and sleeves.");
assert.equal(test.sleeveFor(holo).id,"prism");
// A legacy colour-only save has the same unlocks and can change fit independently.
delete ctx.state.poe2Cards.sleeveFits;
assert.equal(test.sleeveFitFor(holo),"penny");
for(const fit of ["perfect-loader","penny-loader"]){
  assert(sleeveCard(holo,"prism",fit));
  reload();
  assert.equal(test.sleeveFitFor(holo),fit);
  assert.equal(test.sleeveFor(holo).id,"prism");
  assert.equal(test.loaderFor(holo),"clear");
  assert.equal(book().slots.get(17),holo);
}
// The three rack tabs operate one layer at a time. A loader can change
// colour or come off without rewriting the underlying sleeve.
for(const inner of ["penny","perfect"]){
  const apply=(design,shape)=>{
    const next=test.planSleeve(holo,design,shape);
    return sleeveCard(holo,next.id,next.fit,next.loader);
  };
  assert(sleeveCard(holo,"prism",inner));
  assert(!apply("resin","loader"));
  assert.equal(test.sleeveFitFor(holo),inner);
  assert(apply("glacier","loader"));
  reload();
  assert.equal(test.loaderFor(holo),"glacier");
  assert.equal(test.sleeveFitFor(holo),inner+"-loader");
  assert.equal(test.sleeveFor(holo).id,"prism");
  failed=true;
  assert.throws(()=>apply("clear","loader"),/full/);
  failed=false;
  assert.equal(test.loaderFor(holo),"glacier");
  assert(apply("cinder","loader"));
  assert.equal(test.loaderFor(holo),"cinder");
  assert(apply("bare"));
  reload();
  assert.equal(test.sleeveFitFor(holo),inner);
  assert.equal(test.sleeveFor(holo).id,"prism");
  assert.equal(ctx.state.poe2Cards.sleeveLoaders[holo],undefined);
  assert(apply("bare"));
  assert.equal(test.sleeveFor(holo).id,"bare");
}
assert.equal(sleeveCard(holo,"prism","__proto__"),false);
assert.equal(sleeveCard(holo,"prism","loader"),true);
assert.equal(sleeveCard(std,"clear","perfect"),true);
reload();
assert.equal(test.sleeveFitFor(holo),"loader");
assert.equal(test.sleeveFitFor(std),"perfect");
assert.equal(test.sleeveFor(holo).id,"prism");
failed=true;
assert.throws(()=>place(17,null),/full/);
assert.throws(()=>sleeveCard(holo,"clear","perfect"),/full/);
assert.equal(test.sleeveFitFor(holo),"loader");
assert.equal(book().slots.get(17),holo);
assert.equal(test.sleeveFor(holo).id,"prism");
failed=false;
assert.equal(sleeveCard(holo,"clear"),true);
assert.equal(place(17,null),true);
reload();
assert.equal(test.sleeveFor(holo).id,"clear");
assert.equal(test.sleeveFitFor(holo),"loader");
assert.equal(sleeveCard(holo,"bare"),true);
reload();
assert.equal(test.sleeveFor(holo).id,"bare");
assert.equal(ctx.state.poe2Cards.sleeveFits[holo],undefined);
assert.equal(test.sleeveFitFor(std),"perfect");
assert.equal(test.sleeveFor(std).id,"clear");
assert.equal(book().slots.get(1),std);
assert.equal(JSON.stringify(ctx.state.poe2Cards.packs),receipts);
assert.equal(inventory().counts.get("Temporalis").copies,2);
ctx.state.logs=[];
assert.equal(book().slots.size,0);
assert.equal(place(1,std),false);
assert.equal(sleeveCard(std,"clear"),false);
// Five spares from both sources can be traded. One copy per finish remains.
const spares=Array.from({length:6},(_,i)=>receipt("holo",50+i));
ctx.state.logs=spares.slice(0,3);
ctx.state.poe2Cards.packs.push(...spares.slice(3));
assert.equal(place(0,holo),true);
const beforeStash=JSON.stringify(ctx.state);
assert.equal(stacks("loose","holo","","temporalis")[0].qty,6);
assert.equal(stacks("owned","spares")[0].qty,7);
assert.equal(stacks("owned","placed")[0].slot,0);
assert(!stacks("missing","","","temporalis").some(row=>row.item.id==="Temporalis"));
assert.equal(stacks("loose","gold").length,0);
assert.equal(JSON.stringify(ctx.state),beforeStash);
// Stash origins pull another copy, while a drag from a numbered pocket
// moves that particular one. Trading must not consume the filed copies.
assert(place(4,holo,null));
assert(place(17,holo,null));
reload();
assert.deepEqual([...book().locations.get(holo)],[0,4,17]);
assert.equal(book().spares,4);
assert.equal(stacks("loose","foil")[0].qty,4);
const multi=test.binderCollection(book());
assert.equal(multi.counts.size,1);
assert.equal(multi.counts.get("Temporalis").byFinish[1].length,3);
assert.equal(multi.foils,3);
assert.equal(multi.foilCards,1);
const spend=[...ctx.state.logs.slice(1),...ctx.state.poe2Cards.packs.slice(-3)].map(row=>row.uniqueBox);
assert(!test.tradeCopies(spend));
assert(place(8,holo,4));
assert(!book().slots.has(4));
assert(!place(5,holo,4));
assert.deepEqual([...book().locations.get(holo)],[0,8,17]);
assert(place(8,null));
assert(place(17,null));
assert.ok(test.tradeCopies(spend));
reload();
assert.equal(book().slots.get(0),holo);
assert.equal(inventory().spares,1);
assert.equal(stacks("loose","foil","","temporalis")[0].qty,1);
assert(place(5,holo,null));
assert(!place(6,holo,null));
assert.equal(stacks("loose","foil","","temporalis").length,0);
assert.equal(book().spares,0);
assert(place(5,null));
// A pack earned earlier may be opened more recently. Repeats stay in
// the preview in receipt order without hiding older cards in the stash.
const history=Array.from({length:25},(_,i)=>({at:i,...receipt("standard",i+1)}));
history[0].uniqueBox.openedAt=100;
history[2].uniqueBox.sale={exalts:1};
const oldStock=test.inventory(history);
const recent=test.recentStash(test.readBinder(oldStock.counts),oldStock);
assert.equal(recent.length,20);
assert.equal(recent[0][3].seed,1);
assert.equal(recent[1][3].seed,25);
assert.equal(recent.at(-1)[3].seed,7);
assert.equal(oldStock.counts.get("Temporalis").copies,24);
ctx.state.activeGame="poe1";
assert.equal(place(0,null),false);
assert.equal(sleeveCard(holo,"clear"),false);
assert.equal(book().slots.get(0),holo);
// Bulk actions use the highest loose finish and leave manual duplicates alone.
const gold="Temporalis/gold";
const foils=[receipt("holo",91),receipt("gold",92),receipt("gold",93)];
ctx.state={activeGame:"poe1",logs:[receipt("standard",88),receipt("standard",89)],
  poe2Cards:{packs:foils,slots:{},sleeves:{[std]:"clear"},sleeveFits:{[std]:"loader"}}};
assert.equal(test.fileStash("place").size,0);
ctx.state.activeGame="poe2";
assert.equal(test.fileStash("place","not a matching item").size,0);
assert.deepEqual(Object.fromEntries(test.fileStash("place","temporalis")),{0:gold});
assert.equal(test.fileStash("place").size,0);
assert.equal(test.fileStash("upgrade").size,0);
assert(place(0,std,null));
assert(place(14,std,null));
assert.equal(test.fileStash("place").size,0);
assert.equal(test.fileStash("upgrade","not a matching item").size,0);
const beforeUpgrade=JSON.stringify(ctx.state);
failed=true;
assert.throws(()=>test.fileStash("upgrade"),/full/);
failed=false;
assert.equal(JSON.stringify(ctx.state),beforeUpgrade);
assert.deepEqual(Object.fromEntries(test.fileStash("upgrade")),{0:gold});
reload();
assert.equal(book().slots.get(0),gold);
assert.equal(book().slots.get(14),std);
assert.equal(test.sleeveFitFor(std),"loader");
assert.equal(stacks("loose","standard")[0].qty,1);
assert.equal(stacks("loose","gold")[0].qty,1);
assert.equal(test.fileStash("upgrade").size,0);
assert.equal(test.fileStash("place").size,0);
assert.equal(JSON.stringify(ctx.state.poe2Cards.packs),JSON.stringify(foils));
assert(place(0,null));
ctx.state.poe2Cards.packs=[receipt("holo",94)];
assert.deepEqual(Object.fromEntries(test.fileStash("upgrade")),{14:holo});
assert.equal(stacks("loose","standard")[0].qty,2);
console.log("PASS stash auto-placement, best finish, filtering, manual duplicates and in-place upgrades.");

// A Vampire is collected alongside the normal finish ladder, in either order.
{
  const vf="Adonias_Ego/vampire",plain="Adonias_Ego/standard",shine="Adonias_Ego/holo";
  const setup=(finishes,slots={})=>{
    const packs=finishes.map((finish,i)=>{
      const row=receipt(finish,120+i);
      row.uniqueBox.item="Adonias_Ego";
      return row;
    });
    ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[],poe2Cards:{packs,slots}};
  };
  const progress=()=>test.binderCollection(book());
  const wands=()=>test.collectionSets(inventory().counts).find(s=>s.type==="Wands").owned;
  assert.equal(test.vampireIds.size,502);
  assert(test.vampireIds.has("Thunderstep"));
  for(const finish of ["standard","holo","gold","corrupted","vampire"]){
    setup([finish,finish]);
    assert.equal(wands(),1);
    assert.equal(test.fileStash("place").size,1);
    assert.equal(progress().foilCards,Number(finish!=="standard"));
    assert.equal(progress().foilTotal,1030);
  }
  setup(["standard","vampire","vampire"],{6:plain});
  assert.equal(test.fileStash("upgrade").size,0);
  assert.equal(test.fileStash("place","not a match").size,0);
  const stock=inventory().counts.get("Adonias_Ego");
  assert.equal(test.saleLimit({count:1,filed:0,rank:0,hasFoil:test.hasUpgrade(stock)},"spare"),0);
  assert.deepEqual(Object.fromEntries(test.fileStash("place","adonia")),{0:vf});
  reload();
  assert.equal(book().slots.get(6),plain);
  assert.equal(test.fileStash("place").size,0);
  assert(place(7,vf));
  assert.equal(progress().foilCards,1);
  assert.equal(wands(),1);
  setup(["vampire","standard","holo"],{5:vf});
  assert.deepEqual(Object.fromEntries(test.fileStash("place")),{0:shine});
  assert.equal(book().slots.get(5),vf);
  setup(["vampire","standard"],{5:vf});
  assert.deepEqual(Object.fromEntries(test.fileStash("place")),{0:plain});
  setup(["vampire","standard","holo"],{4:plain,5:vf});
  assert.deepEqual(Object.fromEntries(test.fileStash("upgrade")),{4:shine});
  assert.equal(book().slots.get(5),vf);
  setup(["standard","holo","vampire","vampire"]);
  ctx.state.activeGame="poe1";
  const before=JSON.stringify(ctx.state);
  assert.equal(test.fileStash("place").size,0);
  assert.equal(test.fileStash("upgrade").size,0);
  assert.equal(JSON.stringify(ctx.state),before);
  ctx.state.activeGame="poe2";
  const original=JSON.stringify(ctx.state.poe2Cards.packs);
  assert.deepEqual(new Set(test.fileStash("place").values()),new Set([shine,vf]));
  reload();
  assert.equal(test.fileStash("place").size,0);
  assert.equal(progress().counts.size,1);
  assert.equal(progress().foilCards,2);
  assert.equal(JSON.stringify(ctx.state.poe2Cards.packs),original);
  assert.equal(wands(),1);
}
console.log("PASS independent Vampire filing, duplicate protection, upgrades, cover, Journal and PoE 1 isolation.");

// Counts and missing rows must agree for each finish, even with only loose
// copies. Special-only items, the promo and currency cannot be Vaaled.
{
  const totals={holo:513,vampire:502,corrupted:513,gold:13,mirror:2};
  const counts=new Map();
  const checklist=id=>test.stashRows(book(),counts,"missing",id,"","");
  assert.deepEqual(Object.fromEntries(test.journalFoils(counts).map(s=>[s.id,s.total])),totals);
  for(const [id,n] of Object.entries(totals)){
    const rows=checklist(id);
    assert.equal(rows.length,n);
    assert.equal(new Set(rows.map(r=>r.item.id)).size,n);
    if(id==="corrupted")assert(rows.every(r=>!r.item.bonus && !test.specialOnly.includes(r.item.id) && r.rank===3));
    for(const {item,rank} of rows){
      if(!counts.has(item.id))counts.set(item.id,{byFinish:[]});
      counts.get(item.id).byFinish[rank]=[{},{}];
    }
    assert.equal(checklist(id).length,0);
    assert.equal(test.journalFoils(counts).find(s=>s.id===id).owned,n);
  }
  counts.clear();
  counts.set("Adonias_Ego",{byFinish:[[],[{}]]});
  assert.equal(test.stashRows(book(),counts,"missing","vampire","","vf003")[0].item.id,"Adonias_Ego");
  assert(!checklist("holo").some(r=>r.item.id==="Adonias_Ego"));
  counts.get("Adonias_Ego").byFinish[4]=[{},{}];
  assert.equal(test.stashRows(book(),counts,"missing","vampire","","vf003").length,0);
}
console.log("PASS Journal totals and missing lists for all five foil finishes, duplicates and VF serial search.");

// Code-only designs cannot be earned by time or a normal claim. They
// preserve old fits, allow multiple cards, and redeem once per collection.
{
  ctx.state={activeGame:"poe1",logs:[],poe2CardsEnabled:true,poe2Cards:{elapsed:4000*60000,packMisses:4,
    packs:[receipt("standard",77),receipt("holo",78)],sleeves:{[std]:"prism"}}};
  assert(!test.redeemReward("RESIN"));
  ctx.state.activeGame="poe2";
  assert(!test.claimSleeve("resin"));
  assert(!sleeveCard(std,"resin"));
  assert(!test.redeemReward("resins"));
  failed=true;
  assert.throws(()=>test.redeemReward("Resin"),/full/);
  assert.equal(ctx.state.poe2Cards.claimedSleeves,undefined);
  failed=false;
  assert(test.redeemReward("  ReSiN "));
  assert.equal(ctx.cardPackMisses(),4);
  assert.equal(test.sleeveFor(std).id,"prism");
  assert.equal(inventory().sealed,0);
  assert.equal(ctx.state.poe2Cards.welcomeClaimed,undefined);
  assert(sleeveCard(std,"resin","perfect"));
  assert(sleeveCard(holo,"resin","loader"));
  reload();
  assert.equal(test.sleeveFor(std).name,"Double Resin");
  assert.equal(test.sleeveFitFor(holo),"loader");
  assert(sleeveCard(std,"bare"));
  assert.equal(test.sleeveFor(holo).id,"resin");
  assert(!test.redeemReward("resin"));
  assert(test.redeemReward("WELCOME"));
  assert(sleeveCard(std,"resin","penny"));
  assert.equal(inventory().sealed,12);
  console.log("PASS Double Resin code restriction, legacy claims, rollback, reuse, persistence and independent Welcome packs.");
}
// Welcome receipts are free and have the same pack types as their shop equivalents.
ctx.state={logs:[],activeGame:"poe1"};
assert.equal(test.redeemReward("WELCOME"),false);
ctx.state.activeGame="poe2";
for(const code of ["",null,"welcome1","xyz"])assert.equal(test.redeemReward(code),false);
assert.equal(ctx.state.poe2Cards,undefined);
ctx.crypto.getRandomValues=a=>{for(let i=0;i<a.length;i++)a[i]=54321+i;return a;};
failed=true;
assert.throws(()=>test.redeemReward("WELCOME"),/full/);
assert.equal(ctx.state.poe2Cards,undefined);
failed=false;
assert(test.redeemReward("  wELcome  "));
assert.equal(inventory().sealed,12);
assert.deepEqual(Object.fromEntries([...inventory().queue].map(([id,q])=>[id,q.count])),{standard:10,celestial:1,eclipse:1});
assert(Object.values(inventory().funds).every(v=>v===0));
assert.equal(new Set(ctx.state.poe2Cards.packs.map(p=>p.uniqueBox.seed)).size,12);
assert.equal(test.redeemReward("WELCOME"),false);
reload();
assert.equal(test.redeemReward("WELCOME"),false);
const divineGift=test.collectPack(inventory().queue.get("eclipse").next);
assert.equal(divineGift.length,11);
assert(divineGift.at(-1).foil);
for(let i=0;i<11;i++)assert.equal(test.collectPack(inventory().next).length,11);
reload();
assert.equal(test.redeemReward("WELCOME"),false);
assert.equal(inventory().sealed,0);
const prior={elapsed:1843123,packMisses:3,packs:[{at:5,uniqueBox:{seed:9876}}],claimedSleeves:["clear"]};
ctx.state.poe2Cards=prior;
assert(test.redeemReward("WELCOME"));
assert.equal(ctx.state.poe2Cards.elapsed,prior.elapsed);
assert.equal(ctx.cardPackMisses(),3,"Welcome packs don't reset timed odds");
assert.equal(ctx.state.poe2Cards.claimedSleeves,prior.claimedSleeves);
assert.equal(inventory().sealed,13);
assert.equal(inventory().next.seed,9876);
console.log("PASS welcome code, free pack types, save rollback, existing progress, reloading and repeat claims.");
console.log("PASS PoE 2 runtime, partial intervals, missed ticks, pack queue, trades, loose and bound sleeves, removal, unlocks, slots, persistence, rollback and isolation.");

// TYBT and WELCOME can be redeemed independently, once each.
ctx.state={logs:[],activeGame:"poe1"};
assert(!test.redeemReward("TYBT"));
ctx.state.activeGame="poe2";
assert(!test.redeemReward("TYBT1"));
failed=true;
assert.throws(()=>test.redeemReward("TYBT"),/full/);
assert.equal(ctx.state.poe2Cards,undefined);
failed=false;
assert(test.redeemReward("  tyBt "));
assert.equal(inventory().sealed,3);
assert.equal(inventory().queue.get("standard").count,3);
assert.equal(new Set(ctx.state.poe2Cards.packs.map(p=>p.uniqueBox.seed)).size,3);
assert(Object.values(inventory().funds).every(v=>v===0));
assert(!test.redeemReward("TYBT"));
reload();
assert(!test.redeemReward("tybt"));
for(let i=0;i<3;i++)assert.equal(test.collectPack(inventory().next).length,11);
reload();
assert.equal(inventory().sealed,0);
assert(!test.redeemReward("TYBT"));
assert(test.redeemReward("WELCOME"));
assert.equal(inventory().sealed,12);
ctx.state.poe2Cards=prior;
assert(test.redeemReward("WELCOME"));
assert(test.redeemReward("TYBT"));
assert.equal(inventory().sealed,16);
assert.equal(inventory().queue.get("standard").count,14);
assert.equal(ctx.cardPackMisses(),3);
assert.equal(ctx.state.poe2Cards.elapsed,prior.elapsed);
console.log("PASS TYBT grants three free Standard Packs, survives reload and respects previous rewards.");

// A pre-upgrade clock keeps its partial interval and starts at the first odds.
const interval=600000;
ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[],poe2Cards:{elapsed:7*interval+123}};
tick(0);
assert.equal(ctx.cardPackMisses(),0);
const chances=[1/6,1/5,1/4,1/3,1/2];
draws=chances.slice();
const callsBefore=randomCalls;
tick(interval-124);
assert.equal(randomCalls,callsBefore);
for(const [i,chance] of chances.entries()){
  tick(i ? interval : 1);
  reload();
  assert.equal(ctx.cardPackMisses(),i+1,`Roll at the exact ${chance} boundary misses`);
  assert.equal(inventory().sealed,0);
}
ctx.state.poe2CardsEnabled=false;
tick(3*interval);
assert.equal(ctx.cardPackMisses(),5);
ctx.state.poe2CardsEnabled=true;
tick(0);
tick(interval-1);
assert.equal(inventory().sealed,0);
tick(1);
reload();
assert.equal(randomCalls,callsBefore+5,"Sixth roll is guaranteed without another random draw");
assert.equal(inventory().sealed,1);
assert.equal(ctx.cardPackMisses(),0);

// An early win at any step restarts at 1/6, including inside a delayed tick.
for (const [i,chance] of chances.entries()) {
  draws=[...Array(i).fill(.99),chance-Number.EPSILON,1/6];
  const result=ctx.advanceCardTime(interval*(i+2));
  assert.equal(result.won,1);
  assert.equal(ctx.cardPackMisses(),1);
  draws=[0];
  ctx.advanceCardTime(interval);
  assert.equal(ctx.cardPackMisses(),0);
}
draws=Array(10).fill(.99);
const catchUp=ctx.advanceCardTime(12*interval);
assert.equal(catchUp.won,2,"Two hours of misses still award two packs");
assert.equal(ctx.cardPackMisses(),0);
console.log("PASS rising pack odds, sixth-roll guarantee, disabled time, early resets, reload and delayed rolls.");
