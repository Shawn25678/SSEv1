// Run from SSE with node tools/test-poe2-shop.cjs. No profile, network or game needed.
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const read=file=>fs.readFileSync(file,"utf8");
const app=read("app.js"),vault=read("unique-vault.js");
const league="PoE 2";
let saved,fail=false;
const ctx=vm.createContext({
  window:{},state:{activeGame:"poe2",logs:[]},
  leagueId:()=>league,
  crypto:{getRandomValues(a){a[0]=0xfeeeeeee;return a;},randomUUID:()=>"shop-trade"},
  save(){if(fail)throw Error("full");saved=JSON.stringify(ctx.state);}
});
vm.runInContext(read("unique-vault-data.js"),ctx);
vm.runInContext(app.slice(app.indexOf("const UNIQUE_BOX_CHANCE ="),app.indexOf("async function openUniqueVault")),ctx);
const start=app.indexOf("function activeGame()");
vm.runInContext(app.slice(start,app.indexOf("\n}",start)+2),ctx);
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
 "loadCatalog();window.shop={packs,inventory,readBinder,quoteSale,sellCards,buyPack,collectPack,packCards,tradeCopies,syncMarket,pool,offerFor,packFor,currencies,currencyCard,currencyRates,currencyOdds,SCALE,units,paymentFor,exchangeQuote,commitExchange,parseAmount,convert};"),ctx);
const t=ctx.window.shop;
const stock=()=>t.inventory(ctx.collectionReceipts());
const reload=()=>{ctx.state=JSON.parse(saved);};
const box=(finish,seed=32)=>({at:seed,uniqueBox:{item:"Temporalis",seed,finish,foil:finish!=="standard"}});
const gold="Temporalis/gold",holo="Temporalis/holo";
const quote=(key,n=1)=>t.quoteSale(new Map([[key,n]]),stock());
const item=t.pool.get("Temporalis");
assert.deepEqual(Array.from(t.packs,p=>p.divines),[.90,1.85,3.70]);
const quotePack=id=>t.paymentFor(t.packs.find(p=>p.id===id),stock());
const buyWithEx=id=>t.buyPack(id,quotePack(id));
// The sale fixtures below use 100 Ex per Divine.
const [standard,celestial,eclipse]=[90,185,370];
const remaining=5000-eclipse-celestial-standard;
// The balance uses historical receipts, even after a pack price changes.
ctx.state.poe2Cards={packs:[{uniqueBox:{seed:91,purchase:{type:"standard",exalts:125}}}]};
assert.equal(stock().balance,-125);
assert.equal(t.collectPack(stock().next).length,11);
reload();
assert.equal(stock().balance,-125);
// A bonus is a real receipt, separate from the ten items and their foil roll.
const currency=ctx.state.poe2Cards.packs[0].uniqueBox.bonus;
assert.equal(currency.item,t.currencyCard(91).item);
// Currency receipts always pay exactly one matching unit. A stale market
// cannot relabel an opened card, reprice a completed payment or fund a trade.
const {SCALE,units,currencyOdds,currencyRates,paymentFor,exchangeQuote,commitExchange}=t;
const actual=currency.item.slice("currency-".length);
assert.equal(t.currencies.size,4);
assert.equal(t.pool.has(currency.item),false);
const currencyOffer=quote(currency.item+"/standard");
assert.equal(currencyOffer.credits[actual],SCALE);
assert.equal(currencyOffer.last,1);
fail=true;assert.throws(()=>t.sellCards(currencyOffer),/full/);fail=false;
assert(!currency.sale);
assert.equal(stock().balance,-125);
assert(t.sellCards(currencyOffer));
assert(!t.sellCards(currencyOffer));
reload();
assert.equal(stock().funds[actual],SCALE-(actual==="exalted"?125*SCALE:0));
assert(!stock().counts.has(currency.item));
assert.equal([...stock().counts.values()].reduce((sum,c)=>sum+c.copies,0),10);
ctx.state.poe2Cards={};
assert.equal(stock().balance,0);
const odds=currencyOdds();
assert(Math.abs(Object.values(odds).reduce((a,b)=>a+b,0)-1)<1e-12);
assert(odds.divine<=1/200 && odds.mirror<=1/100000);
assert.equal(currencyRates().divine,undefined);
assert.equal(t.parseAmount("0.00000001"),1);
for(const bad of ["1e3","1.000000001","NaN","-1","",".","0","1,000"])assert.equal(t.parseAmount(bad),0);
// Find actual bonus tickets without injecting or granting test cards.
const found=new Map();
for(let i=0;i<1000000 && found.size<4;i++){
  const {item}=t.currencyCard(i);
  if(!found.has(item))found.set(item,i);
}
assert.equal(found.size,4);
const cart=new Map();
for(const c of t.currencies.values()){
  assert.equal(t.offerFor(c,0).unit,c.art);
  assert.equal(t.offerFor(c,0).amount,1);
  assert(!t.pool.has(c.id));
  const seed=found.get(c.id);
  ctx.state.logs.push({at:seed,uniqueBox:{seed}});
  const run=t.collectPack(stock().next);
  assert.equal(run[0].item,c.id);
  assert.deepEqual(run.slice(1),t.packCards(seed));
  cart.set(c.id+"/standard",1);
}
const market=(divine=100)=>({league,fetchedAt:Date.now(),exaltedPerDivine:divine,chaosPerDivine:25,
  tables:{Currency:[{name:"Mirror of Kalandra",divine:1000,marketAt:Date.now()}]}});
ctx.prices=market(500);t.syncMarket();
assert(currencyOdds().divine<odds.divine && currencyOdds().mirror<odds.mirror);
assert(t.sellCards(t.quoteSale(cart,stock())));
reload();
for(const u of units)assert.equal(stock().funds[u],SCALE);
assert.equal(stock().foils,[...stock().counts.values()].filter(c=>c.foil).length);
const swap=(from,to,amt=SCALE)=>exchangeQuote(from,to,amt,stock());
assert(!swap("chaos","chaos"));
assert(!swap("chaos","divine",2*SCALE));
const stale=swap("chaos","exalted");
ctx.prices=market();
assert(!commitExchange(stale));
for(const [field,value] of [["league","other"],["fetchedAt",Date.now()-7200001],["fetchedAt",Date.now()+9999]]){
  ctx.prices=market();ctx.prices[field]=value;
  assert(!swap("divine","chaos"));
  assert(quotePack("celestial").needed>0);
  assert.equal(quotePack("standard").cost,90000000);
}
ctx.prices=market();ctx.prices.tables.Currency[0].marketAt=Date.now()-7200001;
assert(!swap("mirror","divine"));
ctx.prices=market();
for(const from of units)for(const to of units)if(from!==to){
  const q=swap(from,to);
  assert(q && q.credit>0);
  assert(t.convert(q.credit,q.get,q.give)<=q.debit);
}
const exchange=swap("chaos","exalted");
assert.equal(exchange.credit,4*SCALE);
fail=true;assert.throws(()=>commitExchange(exchange),/full/);fail=false;
assert.equal(stock().funds.chaos,SCALE);
assert(commitExchange(exchange));assert(!commitExchange(exchange));
reload();
assert.equal(stock().balance,5);
assert.equal(stock().funds.chaos,0);
// Fixed Divine prices work without prices and cannot reprice old receipts.
const beforeCover=JSON.stringify(ctx.state);
delete ctx.prices;
assert.deepEqual(Array.from(t.packs,p=>quotePack(p.id).cost),[90000000,185000000,370000000]);
assert(quotePack("celestial").unpriced);
assert(!t.buyPack("celestial",quotePack("standard")));
assert(!t.buyPack("celestial",quotePack("celestial")));
const direct=quotePack("standard");
assert(t.buyPack("standard",direct));
assert(!t.buyPack("standard",direct));
reload();ctx.prices=market(120.7);
assert.equal(stock().funds.divine,10000000);
assert.equal(stock().balance,5);
assert.equal(stock().next.purchase.unit,"divine");
assert.equal(stock().next.purchase.cost,90000000);
assert.equal(t.collectPack(stock().next).length,11);
assert.equal(stock().funds.divine,10000000);
ctx.state=JSON.parse(beforeCover);
const single=(u,n=SCALE)=>({funds:{exalted:0,chaos:0,divine:0,mirror:0,[u]:n}});
assert.deepEqual(Array.from(t.packs,p=>paymentFor(p,single("exalted",500*SCALE)).debits.exalted),[10863000000,22329500000,44659000000]);
assert.equal(paymentFor(t.packs[0],single("chaos",30*SCALE)).debits.chaos,2250000000);
assert.equal(paymentFor(t.packs[0],single("mirror")).debits.mirror,90000);
assert.equal(paymentFor(t.packs[0],single("exalted",10863000000-1)).needed,1);

// Partial Divine + Exalts. The two debits and pack share one atomic receipt.
ctx.prices=market();
assert(commitExchange(swap("divine","exalted",25000000)));
const beforeSplit=JSON.stringify(ctx.state);
const split=quotePack("standard");
assert.equal(split.debits.divine,75000000);
assert.equal(split.debits.exalted,15*SCALE);
assert.equal(split.debits.mirror,0);
fail=true;assert.throws(()=>t.buyPack("standard",split),/full/);fail=false;
assert.equal(JSON.stringify(ctx.state),beforeSplit);
ctx.prices=market(101);
assert(!t.buyPack("standard",split));
ctx.prices=market();
assert(t.buyPack("standard",split));
reload();
assert.equal(stock().funds.divine,0);
assert.equal(stock().balance,15);
assert.equal(stock().sealed,1);
assert(!t.buyPack("standard",split));
assert.equal(ctx.state.poe2Cards.exchanges.length,2);

// Restore the four sales. Mirrors come last and any excess from their
// minimum tick is credited in Exalts, even after a rate change or a reload.
ctx.state=JSON.parse(beforeCover);
ctx.state.poe2Cards.exchanges=[];
ctx.prices=market();
ctx.prices.tables.Currency[0].divine=999;
const mixed=quotePack("celestial");
assert.equal(mixed.needed,0);
assert.equal(mixed.debits.divine,SCALE);
assert.equal(mixed.debits.exalted,SCALE);
assert.equal(mixed.debits.chaos,SCALE);
assert.equal(mixed.debits.mirror,Math.ceil(.8*SCALE/999));
assert.equal(mixed.change,mixed.debits.mirror*99900-80*SCALE);
assert(mixed.change>0);
ctx.prices=market();
assert(!t.buyPack("celestial",mixed));
ctx.prices.tables.Currency[0].divine=999;
assert(t.buyPack("celestial",mixed));
assert(!t.buyPack("celestial",mixed));
reload();ctx.prices=market(900);
assert.equal(stock().funds.mirror,SCALE-mixed.debits.mirror);
assert.equal(stock().funds.exalted,mixed.change);
assert.equal(stock().funds.divine,0);
assert.equal(stock().funds.chaos,0);
assert.equal(t.collectPack(stock().next).length,11);
assert.equal(stock().funds.mirror,SCALE-mixed.debits.mirror);
ctx.state.logs=ctx.state.logs.filter(row=>row.uniqueBox.bonus.item!=="currency-mirror");
assert.equal(stock().funds.mirror,-mixed.debits.mirror);
assert(!t.buyPack("standard",quotePack("standard")));
ctx.state.activeGame="poe1";
assert(!commitExchange(exchange));
assert(!currencyRates().divine);

// A historical fractional receipt retains its original paid unit and amount.
ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[{uniqueBox:{seed:99,purchase:{type:"standard",unit:"mirror",cost:12345}}}]}};
assert.equal(stock().funds.mirror,-12345);
ctx.state={activeGame:"poe2",logs:[]};

const price=(divine,rate=100,extra={})=>{
 const now=Date.now();
 ctx.prices={league,fetchedAt:now,exaltedPerDivine:rate,
  tables:{UniqueArmour:[{name:item.name,baseType:item.base,variant:"",listings:9,marketAt:now,divine,...extra}]}};
 t.syncMarket();
};
price(.071);
assert.equal(t.offerFor(item,0).amount,7);
assert.equal(t.offerFor(item,1).amount,14);
assert.equal(t.offerFor(item,2).amount,35);
price(2);
assert.equal(t.offerFor(item,0).source,"2 div market");
assert.equal(t.offerFor(item,0).amount,29);
price(1);
assert.equal(t.offerFor(item,0).amount,19);
ctx.prices.exaltedPerDivine=200;t.syncMarket();
assert.equal(t.offerFor(item,0).amount,29);
for(const opts of [{listings:4},{lowConfidence:true},{baseType:"Other"},{marketAt:Date.now()-7200001}]) {
 price(1,100,opts);assert.equal(t.offerFor(item,0).priced,false);
}
price(2,0);assert.equal(t.offerFor(item,1).priced,false);
price(1);ctx.prices.league="Wrong league";t.syncMarket();assert.equal(t.offerFor(item,0).priced,false);
price(2);ctx.prices.fetchedAt=Date.now()-7200001;t.syncMarket();assert.equal(t.offerFor(item,0).priced,false);

// A sale is bound to the chosen objects, amount and last-copy status.
ctx.state.poe2Cards={elapsed:60*3600000,slots:{0:gold,8:holo},sleeves:{[gold]:"prism",[holo]:"clear"},packs:[box("gold",2),box("gold",3),box("holo",1)]};
price(1);
assert.equal(stock().balance,0);
assert.equal(buyWithEx("standard"),false);
assert.equal(quote(gold,3),undefined);
assert.equal(quote(gold,-1),undefined);
const expired=quote(gold);price(100);
assert.equal(t.sellCards(expired),false);
const spare=quote(gold);assert.equal(spare.total,2500);assert.equal(spare.last,0);
assert.equal(t.sellCards(spare),true);
assert.equal(t.sellCards(spare),false);
reload();
assert.equal(stock().balance,2500);
assert.equal(stock().spares,0);
assert.equal(ctx.state.poe2Cards.slots[0],gold);
assert.equal(ctx.state.poe2Cards.sleeves[gold],"prism");
const final=quote(gold);
assert.equal(final.last,1);
assert.equal(final.lines[0].slot,0);
assert.equal(final.lines[0].sleeve,"prism");
const before=JSON.stringify(ctx.state);
fail=true;
assert.throws(()=>t.sellCards(final),/full/);
assert.throws(()=>buyWithEx("eclipse"),/full/);
assert.equal(JSON.stringify(ctx.state),before);
fail=false;
assert.equal(t.sellCards(final),true);
reload();
assert.equal(stock().balance,5000);
assert.equal(ctx.state.poe2Cards.slots[0],undefined);
assert.equal(ctx.state.poe2Cards.sleeves[gold],undefined);
assert.equal(ctx.state.poe2Cards.sleeves[holo],"clear");
assert.equal(ctx.state.poe2Cards.slots[8],holo);
assert.equal(stock().counts.get("Temporalis").copies,1);
const eclipseQuote=quotePack("eclipse");
assert(!t.buyPack("invalid",eclipseQuote));
assert(t.buyPack("eclipse",eclipseQuote));
assert(!t.buyPack("eclipse",eclipseQuote));
assert(buyWithEx("celestial"));
assert(buyWithEx("standard"));
reload();
assert.equal(stock().sealed,3);
assert.equal(stock().balance,remaining);
assert.equal(ctx.state.logs.length,0);
assert.equal(stock().queue.size,3);
const sealed=stock().queue.get("eclipse").next;
fail=true;assert.throws(()=>t.collectPack(sealed),/full/);fail=false;
assert.equal(stock().queue.get("eclipse").next,sealed);
const result=t.collectPack(sealed);
assert.equal(result.length,11);
assert.equal(result.at(-1).foil,true);
assert.equal(t.collectPack(sealed),undefined);
reload();
assert.equal(stock().balance,remaining);
assert.equal(stock().sealed,2);
assert.equal(stock().queue.has("eclipse"),false);
assert.equal(t.collectPack(stock().queue.get("celestial").next).length,11);
assert.equal(stock().balance,remaining);
const all=new Map();
for(const [key,row] of t.readBinder(stock().counts).prints)all.set(key,stock().counts.get(row.item.id).byFinish[row.rank].length);
const batch=t.quoteSale(all,stock());
assert.equal(batch.quantity,23);assert.equal(t.sellCards(batch),true);
reload();assert.equal(stock().counts.size,0);assert.equal(stock().balance,remaining+batch.total);
assert.equal(stock().sealed,1);assert.equal(t.sellCards(batch),false);

// The same 10,000 seeds have the same items and different finish bands.
delete ctx.prices;
const histogram=t.packs.map(()=>[0,0,0]);
for(let i=0;i<10000;i++){
 const seed=Math.floor((i+.5)*2**32/10000);
 let ids;
 for(const [index,p] of t.packs.entries()) {
   const batch=t.packCards(seed,p);
   const next=batch.map(c=>c.item).join("/");
   assert.equal(next,ids??next);ids=next;
   assert(batch.slice(0,9).every(c=>!c.foil && c.finish==="standard"));
   const last=batch.at(-1);
   histogram[index][last.finish==="gold"?2:last.foil?1:0]++;
 }
}
assert.deepEqual(Array.from(histogram,x=>Array.from(x)),[[9000,990,10],[6000,3800,200],[0,9500,500]]);

// Removing a kill unwinds linked trades and related credits without
// rolling back independent purchases or letting the same copy be resold.
ctx.state={activeGame:"poe2",logs:Array.from({length:7},(_,i)=>box("standard",i))};
const copies=stock().counts.get(item.id).byFinish[0];
const trade=t.tradeCopies(copies.slice(0,5));
const offer=quote(trade.item+"/"+trade.finish);
assert(t.sellCards(offer));
assert.equal(stock().balance,offer.total);
ctx.state.logs.shift();
assert.equal(stock().balance,0);
assert.equal(stock().counts.get(item.id).copies,6);
ctx.state={activeGame:"poe2",logs:[box("gold")]};
price(80);assert(t.sellCards(quote(gold)));
assert(buyWithEx("standard"));
ctx.state.logs=[];
assert.equal(stock().balance,-standard);
assert(!buyWithEx("standard"));
assert.equal(stock().sealed,1);
ctx.state.logs=[box("gold"),box("holo")];
const pending=quote(holo);
ctx.state.activeGame="poe1";
assert(!t.sellCards(pending));assert(!t.buyPack("standard",quotePack("standard")));
assert(!t.collectPack(stock().next));
console.log("PASS Divine pack prices, automatic mixed payments and change, offline and historical purchases, four currency cards, exchange rates, payments, rollback, SSE shop prices, fallbacks, stale quotes, batch and last-copy sales, sleeves, persistence, undo, isolation, purchase rollback and 30,000 packs.");
