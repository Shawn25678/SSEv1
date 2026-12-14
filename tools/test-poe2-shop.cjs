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
vm.runInContext(app.slice(app.indexOf("function recordBossKill("),app.indexOf("async function openUniqueVault")),ctx);
const escapeStart=app.indexOf("function esc(value)");
vm.runInContext(app.slice(escapeStart,app.indexOf("\n}",escapeStart)+2),ctx);
const start=app.indexOf("function activeGame()");
vm.runInContext(app.slice(start,app.indexOf("\n}",start)+2),ctx);
vm.runInContext(app.slice(app.indexOf("function ninjaUniqueType("),app.indexOf("function poe1UniqueTablesFor(")),ctx);
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
 "loadCatalog();window.shop={packs,offers,booster,inventory,saleLimit,readBinder,quoteSale,sellCards,buyPack,collectPack,packCards,tradeCopies,syncMarket,pool,offerFor,packFor,currencies,currencyCard,currencyRates,currencyOdds,SCALE,units,paymentFor,exchangeQuote,quoteAll,commitExchange,bundleCount,exchangeBundle,maxBundles,numberText,amountText,fundsText,money,exchangeRateText,advanceCarton,foilPlate,packOdds,cardFoot,cartonArt,displayBox,usesTrade,filteredSlots,cardPriceLine,get market(){return market}};"),ctx);
const t=ctx.window.shop;
const stock=()=>t.inventory(ctx.collectionReceipts());
const reload=()=>{ctx.state=JSON.parse(saved);};
const box=(finish,seed=32)=>({at:seed,uniqueBox:{item:"Temporalis",seed,finish,foil:finish!=="standard"}});
const gold="Temporalis/gold",holo="Temporalis/holo";
const quote=(key,n=1)=>t.quoteSale(new Map([[key,n]]),stock());
const item=t.pool.get("Temporalis");
assert.deepEqual(Array.from(t.packs,p=>p.divines),[1,2,3]);
// The front and the printed odds must stay in sync with sealed packs and cards.
assert.deepEqual(Array.from(t.packs,p=>p.orb),[undefined,"exalted","divine"]);
const wrapperOdds=[["90%","9.9%","0.1%"],["60%","38%","2%"],["0%","95%","5%"]];
for(const [i,pack] of t.packs.entries()){
  const svg=decodeURIComponent(t.foilPlate(pack));
  assert(svg.includes(pack.name.toUpperCase()) && svg.includes("1ST EDITION") && svg.includes("2026"));
  assert(svg.includes(">11</tspan> CARDS"));
  const back=svg.slice(svg.indexOf('id="back-etch"'));
  assert(back.includes(">1 currency card</text>") && back.includes(">10 item cards</text>"));
  assert(back.includes("Items 1–9 are Standard.") && !back.includes("<rect"));
  assert.deepEqual(Array.from(t.packOdds(pack),([,rate])=>rate),wrapperOdds[i]);
  for(const rate of wrapperOdds[i])assert(back.includes(">"+rate+"</text>"));
}
ctx.poe2ItemArt=ctx.lookupIcon=()=>"";
for(const box of [t.cartonArt(18),t.displayBox(18),t.displayBox(18,"open")]){
  assert(box.includes("<b>18 packs</b>") && box.includes("1st Edition · 2026"));
}
assert(t.displayBox(1,"open").includes("<b>1 pack</b>"));
for(const card of [item,...t.currencies.values()]){
  const foot=t.cardFoot(card,0);
  assert(foot.includes("uv-number") && foot.includes("1st Edition · 2026"));
}
const quotePack=id=>t.paymentFor(t.offers.find(p=>p.id===id),stock());
const buyWithEx=id=>t.buyPack(id,quotePack(id));
// The sale fixtures below use 100 Ex per Divine.
const [standard,celestial,eclipse]=[100,200,300];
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
// Formatting never changes the wallet, even when Max spends the final tick.
assert.equal(t.numberText(28.17166528,"balance"),"28.17");
assert.equal(t.numberText(.89999999,"balance"),"0.89");
assert.equal(t.amountText("exalted",5.71496212),"5.71 Ex");
assert.equal(t.amountText("exalted",51550.97),"51,550.97 Ex");
assert.equal(t.amountText("divine",.51611434,"needed"),"0.52 Div");
assert.equal(t.amountText("divine",2.36611434,"needed"),"2.37 Div");
assert.equal(t.amountText("divine",.011,"needed"),"0.02 Div");
assert.equal(t.amountText("divine",.9,"price"),"0.90 Div");
assert.equal(t.amountText("divine",.00000001,"needed"),"<0.01 Div");
assert.equal(t.amountText("mirror",.00002374,"balance"),"<0.01 Mirror");
assert.equal(t.numberText(0,"balance"),"0");
const exampleRates={exalted:SCALE,chaos:576601671,divine:12420000000,mirror:5008986000000};
assert.deepEqual(Array.from(units,u=>t.exchangeRateText(u,exampleRates)),["1 Ex each","5.77 Ex each","124.2 Ex each","403.3 Div each"]);
assert.equal(t.exchangeRateText("mirror",{divine:SCALE,mirror:123456789123}),"1,234.57 Div each");
assert.equal(t.exchangeRateText("mirror",{exalted:SCALE,mirror:SCALE}),"No recent rate");
assert.equal(t.exchangeRateText("mirror",{divine:SCALE}),"No recent rate");
assert.equal(t.bundleCount("10"),10);
for(const bad of ["1.5","1e3","1.0","0.00000001","NaN","-1","",".","0","1,000"])assert.equal(t.bundleCount(bad),0);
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
  assert.equal(quotePack("standard").cost,SCALE);
}
ctx.prices=market();ctx.prices.tables.Currency[0].marketAt=Date.now()-7200001;
assert(!swap("mirror","divine"));
ctx.prices=market();
for(const from of units)for(const to of units)if(from!==to){
  const pair=t.exchangeBundle(from,to);
  const full={funds:{[from]:pair.spend*SCALE,[to]:0}};
  const q=exchangeQuote(from,to,pair.spend*SCALE,full);
  assert(q && q.credit===pair.receive*SCALE);
  assert.equal(BigInt(q.credit)*BigInt(q.get),BigInt(q.debit)*BigInt(q.give));
  assert(!exchangeQuote(from,to,pair.spend*SCALE-1,full));
}
ctx.prices=market(122.9);
const lot=t.exchangeBundle("divine","exalted");
assert.equal(lot.spend,10);assert.equal(lot.receive,1229);
const loose={funds:{divine:29*SCALE+12345,exalted:7}};
assert.equal(t.maxBundles(lot,"divine","exalted",loose),2);
assert(!exchangeQuote("divine","exalted",SCALE,loose));
assert(!exchangeQuote("divine","exalted",11*SCALE,loose));
assert.equal(exchangeQuote("divine","exalted",20*SCALE,loose).credit,2458*SCALE);
assert(!exchangeQuote("divine","exalted",30*SCALE,loose));
assert.equal(exchangeQuote("exalted","divine",1229*SCALE,{funds:{divine:0,exalted:1229*SCALE}}).credit,10*SCALE);
// A decimal rate can require 100 million whole orbs. Converting the
// entire balance has an independent quote and never loosens bundle checks.
ctx.prices=market(124.2);
ctx.prices.chaosPerDivine=124.2/5.76601671;
assert.equal(t.exchangeBundle("chaos","exalted").spend,100000000);
const small={funds:{chaos:916000000,exalted:7}};
assert(!exchangeQuote("chaos","exalted",9*SCALE,small));
const smallQuote=t.quoteAll("chaos","exalted",small);
assert.equal(smallQuote.debit,916000000);
assert.equal(smallQuote.credit,Number(916000000n*576601671n/100000000n));
assert.equal(t.fundsText({chaos:smallQuote.debit,exalted:smallQuote.credit}),"52.81 Ex + 9.16 Chaos");
assert.equal(t.money("exalted",smallQuote.credit/SCALE,"balance",false),"<span>52.81 Ex</span>");
assert.equal(t.money("divine",1.45123456,"normal",false),"<span>1.45 Div</span>");
assert(!t.quoteAll("chaos","chaos",small));
assert(!t.quoteAll("chaos","exalted",{funds:{chaos:0,exalted:0}}));
assert(!t.quoteAll("exalted","mirror",{funds:{exalted:1,mirror:0}}));
assert(!t.quoteAll("chaos","exalted",{funds:{chaos:SCALE,exalted:Number.MAX_SAFE_INTEGER}}));
const currentSweep=t.quoteAll("chaos","exalted",stock());
assert(!commitExchange({...currentSweep,debit:currentSweep.debit-1}));
assert(!commitExchange({...currentSweep,credit:currentSweep.credit+1}));
ctx.prices=market();
assert(!commitExchange(currentSweep));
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
assert.deepEqual(Array.from(t.offers,p=>quotePack(p.id).cost),[1,2,3,15].map(n=>n*SCALE));
assert(quotePack("celestial").unpriced);
assert(!t.buyPack("celestial",quotePack("standard")));
assert(!t.buyPack("celestial",quotePack("celestial")));
const direct=quotePack("standard");
assert(t.buyPack("standard",direct));
assert(!t.buyPack("standard",direct));
reload();ctx.prices=market(120.7);
assert.equal(stock().funds.divine,0);
assert.equal(stock().balance,5);
assert.equal(stock().next.purchase.unit,"divine");
assert.equal(stock().next.purchase.cost,SCALE);
assert.equal(t.collectPack(stock().next).length,11);
assert.equal(stock().funds.divine,0);
ctx.state=JSON.parse(beforeCover);
const single=(u,n=SCALE)=>({funds:{exalted:0,chaos:0,divine:0,mirror:0,[u]:n}});
assert.deepEqual(Array.from(t.packs,p=>paymentFor(p,single("exalted",500*SCALE)).debits.exalted),[12070000000,24140000000,36210000000]);
assert.equal(paymentFor(t.packs[0],single("chaos",30*SCALE)).debits.chaos,2500000000);
assert.equal(paymentFor(t.packs[0],single("mirror")).debits.mirror,100000);
assert.equal(paymentFor(t.packs[0],single("exalted",12070000000-1)).needed,1);

// Partial Divine + Exalts. The two debits and pack share one atomic receipt.
ctx.prices=market();
assert(!swap("divine","exalted",25000000));
// Previously saved partial exchanges must still replay without changing value.
ctx.state.poe2Cards.exchanges.unshift({from:"divine",to:"exalted",debit:SCALE/4,credit:25*SCALE,at:Date.now()});
const beforeSplit=JSON.stringify(ctx.state);
const split=quotePack("standard");
assert.equal(split.debits.divine,75000000);
assert.equal(split.debits.exalted,25*SCALE);
assert.equal(split.debits.mirror,0);
fail=true;assert.throws(()=>t.buyPack("standard",split),/full/);fail=false;
assert.equal(JSON.stringify(ctx.state),beforeSplit);
ctx.prices=market(101);
assert(!t.buyPack("standard",split));
ctx.prices=market();
assert(t.buyPack("standard",split));
reload();
assert.equal(stock().funds.divine,0);
assert.equal(stock().balance,5);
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
assert.equal(mixed.debits.mirror,Math.ceil(.95*SCALE/999));
assert.equal(mixed.change,mixed.debits.mirror*99900-95*SCALE);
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
assert.equal(t.offerFor(item,0).source,"2 Div market");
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
ctx.state.poe2Cards={elapsed:60*3600000,slots:{0:gold,8:holo},sleeves:{[gold]:"prism",[holo]:"clear"},
  sleeveFits:{[gold]:"loader",[holo]:"perfect"},packs:[box("gold",2),box("gold",3),box("holo",1)]};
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
assert.equal(final.lines[0].fit,"loader");
ctx.state.poe2Cards.sleeveFits[gold]="penny";
assert.equal(t.sellCards(final),false);
ctx.state.poe2Cards.sleeveFits[gold]="loader";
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
assert.equal(ctx.state.poe2Cards.sleeveFits[gold],undefined);
assert.equal(ctx.state.poe2Cards.sleeveFits[holo],"perfect");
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
assert.equal(t.packFor(stock().queue.get("standard").next).name,"Standard Pack");
assert.equal(t.packFor(sealed).name,"Divine Pack");
assert.equal(t.packFor(stock().queue.get("celestial").next).name,"Exalt Pack");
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

// Old packs retain their charges. The box must save or roll back all 18
// independent Standard packs together and debit the wallet just once.
ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[90,185,370].map((n,i)=>({
  at:i,uniqueBox:{seed:80+i,purchase:{type:t.packs[i].id,unit:"divine",cost:n*SCALE/100}}
}))}};
assert.equal(stock().funds.divine,-645000000);
ctx.state={activeGame:"poe2",logs:[box("gold")]};
price(80);
assert(t.sellCards(quote(gold)));
const budget=stock().balance;
const crate=quotePack("booster");
assert.equal(crate.cost,15*SCALE);
assert.equal(crate.debits.exalted,1500*SCALE);
assert.equal(t.booster.size,18);
fail=true;assert.throws(()=>t.buyPack("booster",crate),/full/);fail=false;
assert.equal(stock().sealed,0);assert.equal(stock().balance,budget);
const random=ctx.crypto.getRandomValues;
let counter=100;
ctx.crypto.getRandomValues=a=>{a[0]=++counter;return a;};
assert(t.buyPack("booster",crate));
ctx.crypto.getRandomValues=random;
assert(!t.buyPack("booster",crate));
reload();
assert.equal(stock().sealed,18);
assert.equal(new Set(ctx.state.poe2Cards.packs.map(b=>b.uniqueBox.seed)).size,18);
assert.equal(stock().balance,budget-1500);
assert(!t.buyPack("booster",quotePack("booster")));
const cartonBatch=()=>stock().queue.get("booster");
assert.equal(cartonBatch().carton.stage,"wrapped");
assert(!t.advanceCarton(cartonBatch().next,"bare"));
fail=true;assert.throws(()=>t.advanceCarton(cartonBatch().next,"wrapped"),/full/);fail=false;
assert.equal(cartonBatch().carton.stage,"wrapped");
assert(t.advanceCarton(cartonBatch().next,"wrapped"));reload();
assert.equal(cartonBatch().carton.stage,"bare");
assert(!t.advanceCarton(cartonBatch().next,"wrapped"));
assert(t.advanceCarton(cartonBatch().next,"bare"));reload();
assert.equal(cartonBatch().carton.stage,"open");
assert.equal(stock().sealed,18);assert.equal(stock().balance,budget-1500);
for(let remaining=18;remaining>0;remaining--){
  const batch=stock().queue.get("booster");
  assert.equal(batch.carton.remaining,remaining);
  assert.equal(batch.carton.stage,"open");
  assert.equal(batch.count,remaining);
  assert.equal(t.packFor(batch.next),t.packs[0]);
  const packSeed=batch.next.seed;
  const pulls=t.collectPack(batch.next);
  assert.equal(pulls.length,11);
  assert.deepEqual(pulls.slice(1).map(c=>c.finish),t.packCards(packSeed,t.packs[0]).map(c=>c.finish));
  assert.equal(t.collectPack(batch.next),undefined);
  // Existing partly opened boxes have no wrapper marker.
  if(remaining===18){delete batch.carton.receipt.carton;ctx.save();}
  reload();
  assert.equal(stock().sealed,remaining-1);
  assert.equal(stock().balance,budget-1500);
}
assert.equal(stock().queue.has("booster"),false);

// One Special-only print for all pack types, without changing the foil rates.
delete ctx.prices;
for(const [winner,seed] of [425205000,1632090000,4080220000].entries()){
 for(const [index,product] of t.packs.entries()){
   const last=t.packCards(seed,product).at(-1);
   assert.equal(last.item==="Voices",index===winner);
   assert.equal(last.finish==="gold",index===winner);
   const first=t.packCards((seed-0x9e3779b9)>>>0,product)[0];
   assert.notEqual(first.item,"Voices");
   assert.equal(first.finish,"standard");
 }
}
const histogram=t.packs.map(()=>[0,0,0]);
for(let i=0;i<10000;i++){
 const seed=Math.floor((i+.5)*2**32/10000);
 let ids;
 for(const [index,p] of t.packs.entries()) {
   const batch=t.packCards(seed,p);
   const next=batch.map(c=>c.item).join("/");
   if(batch.at(-1).item==="Voices")assert.equal(batch.at(-1).finish,"gold");
   else {assert.equal(next,ids??next);ids=next;}
   assert(batch.slice(0,9).every(c=>!c.foil && c.finish==="standard"));
   const last=batch.at(-1);
   histogram[index][last.finish==="gold"?2:last.foil?1:0]++;
 }
}
assert.deepEqual(Array.from(histogram,x=>Array.from(x)),[[9000,990,10],[6000,3800,200],[0,9500,500]]);

// Check the actual item variant, the market/offer split, and recovery
// from a missing item without allowing the fallback to override a feed.
{
  const tusk=t.pool.get("Greentusk"),palm=t.pool.get("Palm_of_the_Dreamer");
  const row=(card,divine)=>({name:card.name,baseType:card.base,divine,listings:20});
  const pricesFor=rows=>{
    ctx.prices={...market(152.4),tables:{UniqueWeapons:rows}};
    t.syncMarket();
  };
  const base=row(tusk,.8165);
  ctx.loadPoe2Script=()=>new Promise(()=>{});
  ctx.cardTradePending=()=>false;
  pricesFor([base,{...base,variant:"Other",divine:25,listings:500}]);
  assert.equal(t.usesTrade(tusk),false);
  assert.equal(t.usesTrade(palm),true);
  assert.equal(t.offerFor(tusk,0).amount,21);
  assert.match(t.cardPriceLine(tusk,0),/poe\.ninja.*124\.43 Ex.*0\.82 Div.*SSE offer.*21 Ex/);
  assert.equal(t.market.items.get(tusk.id).tier,3);
  ctx.cardTradeQuote=x=>x===palm?{unit:"divine",amount:7,at:Date.now()}:undefined;
  ctx.cardPriceRevision=3;
  assert(t.syncMarket());
  assert.equal(t.market.items.get(palm.id).tier,1);
  assert.equal(t.offerFor(palm,0).amount,116);

  const book={slots:new Map([[20,"a"],[12,"b"],[4,"c"],[9,"d"],[36,"a"]]),
    prints:new Map([["a",{item:tusk,rank:0}],["b",{item:palm,rank:2}],
      ["c",{item:t.pool.get("Voices"),rank:2}],["d",{item:t.currencies.get("currency-divine"),rank:0}]])};
  const before=[...book.slots];
  const show=(price,finish="")=>Array.from(t.filteredSlots(book,price,finish),r=>r.slot);
  assert.equal(t.filteredSlots(book,"",""),null);
  assert.deepEqual(show("low"),[20,36,9,12,4]);
  assert.deepEqual(show("high","foil"),[12,4]);
  assert.deepEqual(show("under","standard"),[20,36]);
  assert.deepEqual(show("1"),[9,12]);
  assert.deepEqual(show("5","gold"),[12]);
  assert.deepEqual(show("20"),[]);
  assert.deepEqual(show("unknown"),[4]);
  assert.deepEqual(show("","holo"),[]);
  assert.deepEqual([...book.slots],before);
  pricesFor([row(palm,25)]);
  assert.equal(t.usesTrade(tusk),true);
  assert.equal(t.usesTrade(palm),false);
  assert.equal(t.market.items.get(palm.id).tier,0);
  assert.equal(t.offerFor(palm,0).amount,390);
  delete ctx.loadPoe2Script;delete ctx.cardTradePending;delete ctx.cardTradeQuote;delete ctx.cardPriceRevision;
}

// For other jewels prefer the cached trade quote, retaining all finishes.
{
  const gem=t.pool.get("Prism_of_Belief");
  ctx.prices={league,fetchedAt:Date.now(),exaltedPerDivine:100,tables:{
    UniqueJewels:[{name:gem.name,baseType:gem.base,listings:40,divine:7}]}};
  t.syncMarket();
  assert.equal(t.offerFor(gem,0).amount,79);
  ctx.cardTradeQuote=x=>x===gem?{unit:"divine",amount:2,at:Date.now()}:undefined;
  ctx.cardPriceRevision=1;
  assert(t.syncMarket());
  assert.deepEqual([0,1,2].map(rank=>t.offerFor(gem,rank).amount),[29,58,145]);
  assert.equal(t.offerFor(gem,1).source,"2 Div · Cached");
  ctx.cardTradeQuote=x=>x===gem?{unit:"exalted",amount:900,at:Date.now()}:undefined;
  ctx.cardPriceRevision++;
  assert(t.syncMarket());
  assert.equal(t.offerFor(gem,0).amount,99);
  delete ctx.cardTradeQuote;delete ctx.cardPriceRevision;
  t.syncMarket();
  assert.equal(t.offerFor(gem,0).amount,79);
}

// Socket-specific receipts stay in their pockets. No identified listing
// or generic estimate can price them, even in a mixed batch.
{
const voices=t.pool.get("Voices");
ctx.state={activeGame:"poe2",logs:[box("standard"),...[2,3,4].map(n=>({uniqueBox:{
  item:"Voices_"+n+"_sockets",seed:n,finish:"gold",foil:true
}}))],poe2Cards:{slots:{0:"Voices_2_sockets/gold",1:"Voices_3_sockets/gold"},
  sleeves:{"Voices_2_sockets/gold":"clear"},sleeveFits:{"Voices_2_sockets/gold":"loader"}}};
const voiceStock=stock();
assert.equal(voiceStock.counts.get("Voices").copies,3);
assert.equal(t.readBinder(voiceStock.counts).locations.get("Voices/gold").length,2);
ctx.prices={league,fetchedAt:Date.now(),exaltedPerDivine:100,chaosPerDivine:20,tables:{
  UniqueJewels:[{name:"Voices",baseType:"Sapphire",listings:40,divine:700}]}};
t.syncMarket();
assert.equal(t.offerFor(voices,2).unavailable,"No price yet");
assert(!t.quoteSale(new Map([["Voices/gold",1],["Temporalis/standard",1]]),voiceStock));
ctx.cardTradeQuote=x=>x===voices&&({unit:"divine",amount:3,at:Date.now()});
const stale=quote("Voices/gold",3);
assert.equal(stale.total,3*(9+30)*5);
assert.equal(stale.lines[0].sleeve,"clear");
assert.equal(stale.lines[0].fit,"loader");
assert.equal(stale.lines[0].source,"3 Div · Cached");
ctx.cardTradeQuote=x=>x===voices&&({unit:"chaos",amount:40,at:Date.now()});
assert.equal(t.offerFor(voices,2).amount,(9+20)*5);
assert(!t.sellCards(stale));
delete ctx.prices;
assert.equal(t.offerFor(voices,2).unavailable,"Refresh Economy");
ctx.cardTradeQuote=x=>x===voices&&({unit:"exalted",amount:400,at:Date.now()});
assert(t.sellCards(quote("Voices/gold",3)));
reload();
assert.equal(stock().balance,3*(9+40)*5);
assert(!stock().counts.has("Voices"));
assert.deepEqual(ctx.state.poe2Cards.slots,{});
assert.deepEqual(ctx.state.poe2Cards.sleeves,{});
delete ctx.cardTradeQuote;
}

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
// Stash and spare sales reserve every displayed copy. The review names
// specific slots when a binder card is intentionally included.
ctx.state={activeGame:"poe2",logs:[],poe2Cards:{
  slots:{1:gold,3:gold,9:holo},sleeves:{[gold]:"clear"},
  packs:[box("gold",60),box("gold",61),box("gold",62),box("holo",63)]
}};
const line={count:3,filed:2};
assert.equal(t.saleLimit(line,"stash"),1);
assert.equal(t.saleLimit(line,"spare"),1);
assert.equal(t.saleLimit(line,"binder"),2);
assert.equal(t.saleLimit(line,"all"),3);
const pick=(n,scope)=>t.quoteSale(new Map([[gold,n]]),stock(),scope);
assert(!pick(2,"stash"));
assert(!pick(3,"binder"));
assert.deepEqual([...pick(2,"all").lines[0].unfile],[1]);
assert.deepEqual([...pick(2,"binder").lines[0].unfile],[1,3]);
const looseOffer=pick(1,"stash");
assert.equal(looseOffer.lines[0].unfile.length,0);
ctx.state.poe2Cards.slots[6]=gold;
assert(!t.sellCards(looseOffer));
delete ctx.state.poe2Cards.slots[6];
assert(t.sellCards(pick(1,"stash")));
reload();
assert.equal(stock().counts.get("Temporalis").copies,3);
assert.deepEqual({...ctx.state.poe2Cards.slots},{1:gold,3:gold,9:holo});
assert(t.sellCards(pick(1,3)));
reload();
assert.deepEqual({...ctx.state.poe2Cards.slots},{1:gold,9:holo});
assert.equal(ctx.state.poe2Cards.sleeves[gold],"clear");
assert.equal(pick(1,"binder").last,1);
console.log("PASS Divine pack prices, automatic mixed payments and change, offline and historical purchases, four currency cards, exchange rates, payments, rollback, SSE shop prices, fallbacks, stale quotes, batch and last-copy sales, sleeves, persistence, undo, isolation, purchase rollback and 30,000 packs.");
