// Exercise the signed feed's data contract with a temporary collection.
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {webcrypto,createHash}=require("node:crypto");
const app=fs.readFileSync("app.js","utf8"),vault=fs.readFileSync("unique-vault-logic.js","utf8")+"\n"+fs.readFileSync("unique-vault.js","utf8");
let saved,full=false,offline=false,rev=0,calls=0;
const id=token=>createHash("sha256").update(token).digest("hex");
const offer={id:id("TEST"),code:"TEST",start:100,end:500,items:{standard:2,exalt:1,divine:1,currency:1,mirror:1,booster:2,divines:2,exalts:125}};
const reply=(offers,revision=1)=>({data:JSON.stringify({version:1,revision,offers}),now:100});
const ctx=vm.createContext({
  window:{},state:{logs:[],activeGame:"poe2"},crypto:webcrypto,performance,TextEncoder,
  localStorage:{getItem:()=>String(rev),setItem:(_,n)=>rev=Number(n)},
  webviewJson:async payload=>{
    calls++;
    assert.deepEqual({...payload},{type:"poe2-card-rewards"});
    if(offline)throw Error("offline");
    return reply([offer]);
  },
  save(){if(full)throw Error("full");saved=JSON.stringify(ctx.state);}
});
vm.runInContext(app.slice(app.indexOf("const CARD_PACK_ODDS"),app.indexOf("const cardRestoreNotice")),ctx);
vm.runInContext(app.slice(app.indexOf("function recordBossKill("),app.indexOf("async function openUniqueVault")),ctx);
const a=app.indexOf("function activeGame()");
vm.runInContext(app.slice(a,app.indexOf("\n}",a)+2),ctx);
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
  "window.t={parseRewards,matchingReward,grantReward,giftDescription,inventory,checkRewards,SCALE,refundOffers};"),ctx);
const t=ctx.window.t;
const stock=()=>t.inventory(ctx.collectionReceipts());
(async()=>{
  const feed=t.parseRewards(reply([offer]));
  assert.equal((await t.matchingReward(feed,"TEST")).id,offer.id);
  const hidden=t.parseRewards(reply([{...offer,code:""}]));
  assert.equal((await t.matchingReward(hidden,"TEST")).id,offer.id);
  assert.equal(await t.matchingReward(hidden,"NOPE"),undefined);
  for(const patch of [{code:"WELCOME"},{code:"RESIN"},{code:"<img>"},{id:"oops"},{end:50},
    ...[{},null,{divines:-1},{exalts:0},{mirror:1.5},{random:2},{standard:101},{booster:11}].map(items=>({items}))]){
    assert.throws(()=>t.parseRewards(reply([{...offer,...patch}])),/Invalid/);
  }
  assert.throws(()=>t.parseRewards(reply([offer,offer])));
  assert.throws(()=>t.parseRewards(reply([],0)));
  const [first,second]=await Promise.all([t.checkRewards(),t.checkRewards()]);
  assert(first && first===second && calls===1);
  offline=true;
  assert.equal(await t.checkRewards(),null);
  offline=false;rev=2;
  assert.equal(await t.checkRewards(),null,"reject older revision");
  ctx.state.activeGame="poe1";
  assert(!t.grantReward(offer,100));
  ctx.state.activeGame="poe2";
  assert(!t.grantReward(offer,99));
  assert(!t.grantReward(offer,500));
  full=true;
  assert.throws(()=>t.grantReward(offer,100),/full/);
  assert.equal(ctx.state.poe2Cards,undefined);
  full=false;
  assert(t.grantReward(offer,100));
  ctx.state=JSON.parse(saved);
  assert(!t.grantReward(offer,120));
  assert(!t.grantReward({...offer,code:""},120));
  const inv=stock();
  assert.equal(inv.funds.divine,2*t.SCALE);
  assert.equal(inv.funds.exalted,125*t.SCALE);
  assert.equal(inv.cartons.length,2);
  assert.equal(inv.cartons[0].remaining,18);
  assert.deepEqual(inv.cartons[0].contents,inv.cartons[1].contents);
  assert.equal(inv.loosePacks.length,6);
  assert.equal(inv.queue.get("standard").count,2);
  for(const p of ["currency","mirror","celestial","eclipse"])assert.equal(inv.queue.get(p).count,1);
  assert.equal(t.refundOffers(inv).length,0);
  assert(!inv.standardBought && !inv.boxReset);
  assert(t.grantReward({...offer,id:id("MORE"),code:"MORE",items:{exalts:10}},499));
  assert.equal(stock().funds.exalted,135*t.SCALE);
  assert.equal(stock().sealed,42);
  const cow={...offer,id:id("TRIO"),code:"TRIO",items:{cow:3,standard:3,exalts:100}};
  const mixed=(cowOffers,offers=[offer])=>({data:JSON.stringify({version:1,revision:3,offers,cowOffers}),now:100});
  for(const bad of [null,{},[offer],[cow,cow],[{...cow,items:{cow:101}}],[{...cow,items:{cow:0}}],
    [{...cow,items:{cow:1.5}}],[{...cow,items:{cow:1,unknown:1}}],Array(256).fill(cow)])
    assert.throws(()=>t.parseRewards(mixed(bad)),/Invalid/);
  assert.throws(()=>t.parseRewards(reply([cow])),/Invalid/);
  assert.throws(()=>t.parseRewards(mixed([cow],[{...offer,id:cow.id}])),/Invalid/);
  const gifts=t.parseRewards(mixed([cow]));
  assert.equal(gifts.offers.length,2);
  assert.equal((await t.matchingReward(gifts,"TEST")).id,offer.id);
  assert.equal((await t.matchingReward(t.parseRewards(mixed([{...cow,code:""}],[])),"TRIO")).id,cow.id);
  assert.match(t.giftDescription(cow.items),/3 CoW packs/);
  ctx.state.activeGame="poe1";assert(!t.grantReward(cow,100));
  ctx.state.activeGame="poe2";
  full=true;assert.throws(()=>t.grantReward(cow,100),/full/);full=false;
  assert.equal(stock().sealed,42);assert.equal(stock().funds.exalted,135*t.SCALE);
  assert(t.grantReward(cow,100));
  ctx.state=JSON.parse(saved);
  assert(!t.grantReward(cow,100));
  const after=stock();
  assert.equal(after.queue.get("cow").count,3);
  assert.equal(after.queue.get("standard").count,5);
  assert.equal(after.funds.exalted,235*t.SCALE);
  assert(!after.standardBought && !after.boxReset);
  const rolls=ctx.state.poe2Cards.packs.map(p=>p.uniqueBox.purchase).filter(p=>p.type==="cow");
  assert.equal(rolls.length,3);
  assert(rolls.every(p=>Number.isInteger(p.vampireRoll) && p.vampireRoll>>>0===p.vampireRoll && !p.cost));
  // Clients up to v1.0.123 reject unknown items, so 67 Pack bundles have their own section.
  const promo={...offer,id:id("PROMO"),code:"PROMO",items:{jester:1,cow:1,exalts:5}};
  const promos=(promoOffers,cowOffers=[cow],offers=[offer])=>({data:JSON.stringify({version:1,revision:4,offers,cowOffers,promoOffers}),now:100});
  for(const bad of [null,{},[offer],[cow],[promo,promo],[{...promo,items:{jester:2}}],[{...promo,items:{jester:0}}],Array(256).fill(promo)])
    assert.throws(()=>t.parseRewards(promos(bad)),/Invalid/);
  assert.throws(()=>t.parseRewards(reply([promo])),/Invalid/);
  assert.throws(()=>t.parseRewards(mixed([promo])),/Invalid/);
  assert.equal(t.parseRewards(promos([promo])).offers.length,3);
  assert.match(t.giftDescription(promo.items),/^67 Pack · 1 CoW pack · 5 Ex$/);
  const before=stock().sealed;
  full=true;assert.throws(()=>t.grantReward(promo,100),/full/);full=false;
  assert.equal(stock().sealed,before);
  assert(t.grantReward(promo,100));
  ctx.state=JSON.parse(saved);
  assert.equal(stock().sealed,before+2);
  assert(stock().jesterClaimed && !stock().legacyPromo);
  // A second code pays the rest of its bundle. On its own it stays unclaimed.
  assert(t.grantReward({...promo,id:id("PROMO2"),code:"PROMO2"},100));
  assert.equal(stock().sealed,before+3);
  assert.equal(stock().queue.get("jester").count,1);
  assert.equal(stock().funds.exalted,245*t.SCALE);
  const claims=ctx.state.poe2Cards.rewardClaims.length;
  assert(!t.grantReward({...promo,id:id("PROMO3"),code:"PROMO3",items:{jester:1}},100));
  assert.equal(ctx.state.poe2Cards.rewardClaims.length,claims);
  console.log("PASS signed 67 Pack section, one per collection, mixed bundles and rollback");
  console.log("PASS signed CoW section, atomic mixed rewards, sealed Vampire rolls, rollback and replay");
  console.log("PASS reward schedules, private lookup, bad feeds, rollback, mixed grants, wallet, cooldowns and reload");
})().catch(error=>{console.error(error);process.exitCode=1;});
