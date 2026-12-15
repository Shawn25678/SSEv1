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
 "loadCatalog();window.shop={tablePrint,observeRows,serial,jesterPack,claimJesterPack,shopProducts,doubleResin,dropInfo,canPull,nextPackId,highDrop,burstStrength,burstColours,cueTier,pullCue,topAlert,currencyChime,nextMonday,boxSavings,bonusUnits,spareRows,mirrorPack,currencyPack,currencyPackOdds,packUnavailable,faceRank,faceName,specialOnly,packs,offers,booster,inventory,saleLimit,readBinder,quoteSale,sellCards,buyPack,collectPack,packCards,tradeCopies,tradeTable,reward,syncMarket,pool,offerFor,packFor,currencies,currencyCard,currencyRates,currencyOdds,SCALE,units,paymentFor,exchangeQuote,quoteAll,commitExchange,bundleCount,exchangeBundle,maxBundles,numberText,amountText,fundsText,money,exchangeRateText,advanceCarton,foilPlate,packOdds,cardFoot,cartonArt,displayBox,usesTrade,filteredSlots,orderStacks,cardPriceLine,openOwned(d){dialog=d;try{unseal();}finally{dialog=null;}},get market(){return market}};"),ctx);
const t=ctx.window.shop;
// Drawing the shelf must work with just Image, without creating a canvas or WebGL context.
{
  ctx.Image=class {};
  const expected=new Set();
  for(const product of t.packs){
    const vars=new Map(),images=[];
    t.tablePrint({style:{setProperty:(k,v)=>vars.set(k,v)},appendChild:im=>images.push(im),closest:()=>null},product);
    assert.equal(images.length,1);
    const path="rank-coins/shop-"+product.id;
    assert.equal(images[0].src,path+".png");
    assert.equal(images[0].decoding,"async");
    expected.add(product.id);
    if(product.orb){
      assert.equal(vars.get("--marks"),'url("'+path+'-marks.png")');
      expected.add(product.id+"-marks");
    }
  }
  delete ctx.Image;
  const included=read("desktop/Directory.Build.targets").match(/<ShopPrintName Include="([^"]+)"/);
  assert.deepEqual(new Set(included[1].split(";")),expected,"All shelf images must ship in the desktop build");
}
// Sales and duplicate trades can be searched or closed before the next frame.
// A queued observer must never fill a detached row using the new list's data.
{
  const observed=new Set(),filled=[];
  ctx.IntersectionObserver=class {
    constructor(callback,{root}){this.callback=callback;this.root=root;}
    observe(node){observed.add(node);}
    unobserve(node){observed.delete(node);}
  };
  const list={querySelectorAll:()=>rows};
  const rows=Array.from({length:3},()=>({parentElement:list,removeAttribute(){this.loaded=true;}}));
  const observer=t.observeRows(list,row=>filled.push(row));
  assert.equal(observer.root,list);
  assert.equal(observed.size,3);
  rows[2].parentElement=null;
  observer.callback(rows.map((target,i)=>({target,isIntersecting:i!==1})));
  assert.deepEqual(filled,[rows[0]]);
  assert(rows[0].loaded && !observed.has(rows[0]));
  assert(observed.has(rows[1]) && !rows[1].loaded);
  delete ctx.IntersectionObserver;
}
const stock=()=>t.inventory(ctx.collectionReceipts());
const reload=()=>{ctx.state=JSON.parse(saved);};
const box=(finish,seed=32)=>({at:seed,uniqueBox:{item:"Temporalis",seed,finish,foil:finish!=="standard"}});
const gold="Temporalis/gold",holo="Temporalis/holo";
const quote=(key,n=1)=>t.quoteSale(new Map([[key,n]]),stock());
const item=t.pool.get("Temporalis");
assert.deepEqual(Array.from(t.packs,p=>p.divines),[1,2,3,5,67,undefined]);
// The 67 Pack has one durable free receipt, an exclusive promo and one normal Holofoil.
{
  const prior=ctx.state, priorRate=t.market.exaltedPerDivine;
  const {jesterPack:gift,doubleResin:promo}=t;
  ctx.state={activeGame:"poe2",poe2CardsEnabled:false,logs:[],poe2Cards:{packMisses:5}};
  assert(!t.claimJesterPack());
  ctx.state.poe2CardsEnabled=true;
  assert(t.shopProducts(stock()).includes(gift));
  assert(!t.paymentFor(gift,stock()));
  assert(!t.buyPack(gift.id,{id:gift.id,cost:0,needed:0,quantity:1,funds:stock().funds}));
  fail=true;
  assert.throws(()=>t.claimJesterPack(),/full/);
  assert.equal(stock().sealed,0);
  fail=false;
  assert(t.claimJesterPack());
  assert(!t.claimJesterPack());
  reload();
  assert.equal(stock().sealed,1);
  assert(!t.shopProducts(stock()).includes(gift));
  assert.equal(t.packFor(stock().next),gift);
  assert.equal(ctx.cardPackMisses(),5);
  assert(Object.values(stock().funds).every(v=>v===0));
  const receipt=stock().next;
  fail=true;
  assert.throws(()=>t.collectPack(receipt),/full/);
  assert.equal(stock().next,receipt);
  fail=false;
  const chances=[],cards=t.collectPack(receipt,stock(),chances);
  assert.equal(cards.length,2);
  assert.equal(cards[0].item,promo.id);
  assert.equal(cards[1].finish,"holo");
  assert.equal(cards[1].purchase.type,gift.id);
  assert.equal(chances[0],1);
  assert(chances[1]>0 && chances[1]<1);
  assert(!t.collectPack(receipt));
  assert(!t.pool.has(promo.id));
  assert(t.canPull(promo,0) && !t.canPull(promo,1) && !t.canPull(promo,2));
  assert(!t.market.items.has(promo.id) && !t.market.gaps.has(promo) && !t.market.specials.has(promo.id));
  for(const seed of [0,1,4999,5000,0xFFFFFFFE,0xFFFFFFFF]){
    const [roll]=t.packCards(seed,gift);
    assert.equal(roll.finish,"holo");
    assert(!t.specialOnly.includes(roll.item));
    assert.notEqual(roll.item,promo.id);
  }
  reload();
  assert.equal(stock().counts.size,2);
  assert.equal(stock().sealed,0);
  assert(!t.claimJesterPack());
  assert.equal(stock().counts.get(promo.id).copies,1);
  assert.deepEqual({...t.serial(promo,0)},{mark:"1",total:"1"});
  assert.notEqual(t.serial(t.pool.get(cards[1].item),1).total,"1");
  assert.equal(stock().counts.get(cards[1].item).byFinish[1].length,1);
  ctx.loadPoe2Script=()=>new Promise(()=>{});
  for(const rate of [0,50,67,152,1700]){
    t.market.exaltedPerDivine=rate;
    assert.equal(t.offerFor(promo,0).amount,67);
    assert.match(t.cardPriceLine(promo,0),/67 Ex/);
    assert.equal(t.offerFor(promo,1).credit.exalted,0);
    assert.equal(t.offerFor(promo,0).ticks,0);
    assert.match(t.cardPriceLine(promo,0),/Collector value/);
  }
  delete ctx.loadPoe2Script;
  const key=promo.id+"/standard",foilKey=cards[1].item+"/holo";
  assert(!quote(key));
  assert(!t.quoteSale(new Map([[key,1]]),stock(),"stash",cards[0]));
  assert(!t.quoteSale(new Map([[foilKey,1],[key,1]]),stock()));
  const stale=quote(foilKey);
  stale.lines[0].key=key;
  assert(!t.sellCards(stale));
  ctx.state.poe2Cards.slots={0:key};
  assert(!t.quoteSale(new Map([[key,1]]),stock(),"binder"));
  assert(!t.quoteSale(new Map([[key,1]]),stock(),0));
  assert.equal(stock().funds.exalted,0);
  assert.equal(stock().counts.size,2);
  assert(!t.claimJesterPack());
  assert(t.sellCards(quote(foilKey)));
  reload();
  assert.equal(stock().counts.size,1);
  assert.equal(stock().counts.get(promo.id).copies,1);
  assert.equal(t.readBinder(stock().counts).slots.get(0),key);
  assert(!t.claimJesterPack());
  assert.equal(ctx.state.poe2Cards.packMisses,5);
  ctx.state=prior;
  t.market.exaltedPerDivine=priorRate;
  console.log("PASS 67 Pack free claim, rollback, protected 1/1, 67 Ex collector value, regular Holofoil, sales and persistence.");
}
// The mixed inventory button opens a dedicated chooser without spending a
// pack. Adding a new timed pack updates the same dialog.
{
  const profile=ctx.state;
  const rows=["mirror","currency","currency"].map((type,seed)=>({at:1,uniqueBox:{seed,purchase:{type}}}));
  ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:rows}};
  ctx.document={};ctx.clearTimeout=clearTimeout;
  const picker={showModal(){assert(!this.open);this.open=true;}};
  const choices={dataset:{},querySelectorAll:()=>[],firstElementChild:{focus(){}}};
  const nodes={"[data-v-packpicker]":picker,"[data-v-packchoices]":choices,"[data-v-tip]":{}};
  const mock={isConnected:true,querySelector:name=>{assert(name in nodes,name);return nodes[name];}};
  t.openOwned(mock);
  assert(picker.open);
  assert.deepEqual([...choices.innerHTML.matchAll(/data-choose-owned="([^"]+)"/g)].map(m=>m[1]),["currency","mirror"]);
  assert(choices.innerHTML.includes("2 sealed"));
  assert.doesNotMatch(choices.innerHTML,/\bBuy\b|data-product|data-cost/);
  const repeat={product:t.currencyPack,sealed:rows[1].uniqueBox};
  assert.equal(t.nextPackId(repeat,stock()),"currency");
  assert.equal(t.nextPackId({product:t.packs[0]},stock()),undefined);
  const carton={carton:{stage:"open"},next:{purchase:{type:"booster",inside:"currency"}}};
  const mixed={queue:new Map([...stock().queue,["booster",carton]])};
  assert.equal(t.nextPackId(repeat,mixed),"currency");
  assert.equal(t.nextPackId({...repeat,sealed:carton.next},mixed),"booster");
  mixed.queue.delete("currency");
  assert.equal(t.nextPackId(repeat,mixed),"booster");
  carton.carton.stage="wrapped";
  assert.equal(t.nextPackId(repeat,mixed),undefined);
  carton.carton.stage="open";carton.next.purchase.inside="eclipse";
  assert.equal(t.nextPackId(repeat,mixed),undefined);
  assert.equal(stock().sealed,3);
  rows.push({at:2,uniqueBox:{seed:112}});
  t.openOwned(mock);
  assert(choices.innerHTML.includes("Standard Pack"));
  assert.equal(stock().sealed,4);
  ctx.state=profile;delete ctx.document;delete ctx.clearTimeout;
}
const regular=t.packs.slice(0,3);
const currencyRows=()=>Array.from(t.currencies.values(),(item,i)=>({
  name:item.name,divine:item.art==="mirror"?575:item.art==="hinekoras-lock"?179:(i+1)/70
}));
// The front and the printed odds must stay in sync with sealed packs and cards.
assert.deepEqual(Array.from(t.packs,p=>p.orb),[undefined,"exalted","divine","chaos","mirror",undefined]);
const wrapperOdds=[["90%","≈10%","≈1/416,667"],["60%","≈40%","≈1/20,833"],["0%","≈99.99%","≈1/8,333"]];
for(const [i,pack] of regular.entries()){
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
assert(t.cardFoot(t.currencies.get("currency-mirror"),0).includes("<b>M01</b><i>/</i>02</span>"));
const quotePack=id=>t.paymentFor(t.offers.find(p=>p.id===id),stock());
const buyWithDiv=id=>t.buyPack(id,quotePack(id));
// The sale fixtures below use 100 Ex per Divine.
const remainingDiv=1000-3-2-1;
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
const {SCALE,bonusUnits:units,currencyOdds,currencyRates,paymentFor,exchangeQuote,commitExchange}=t;
const actual=currency.item.slice("currency-".length);
assert.equal(t.currencies.size,34);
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
  if(!units.includes(c.art))continue;
  const seed=found.get(c.id);
  ctx.state.logs.push({at:seed,uniqueBox:{seed}});
  const chances=[];
  const run=t.collectPack(stock().next,undefined,chances);
  assert.equal(run[0].item,c.id);
  assert.equal(chances[0],currencyOdds()[c.art]);
  assert.equal(chances.length,11);
  for(const [i,card] of run.slice(1,10).entries()){
    assert.equal(chances[i+1],t.market.items.get(card.item).weight/t.market.total);
    assert(!("draw" in card));
  }
  const revealed=t.packCards(seed);
  assert.equal(run.at(-1),ctx.state.logs.at(-1).uniqueBox);
  assert.deepEqual(run.slice(1,-1),revealed.slice(0,-1));
  assert.deepEqual({...run.at(-1)},{...revealed.at(-1),openedAt:run.at(-1).openedAt,extraCards:revealed.slice(0,-1),bonus:run[0]});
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
// Batch exchange checks every rate and balance before adding any receipts.
{
  const original=saved;
  const sweep=["exalted","chaos"].map(id=>t.quoteAll(id,"divine",stock()));
  const [ex,chaos]=sweep;
  assert(!commitExchange([]));
  assert(!commitExchange([ex,ex]));
  assert(!commitExchange([ex,t.quoteAll("chaos","exalted",stock())]));
  assert(!commitExchange([ex,{...chaos,credit:chaos.credit+1}]));
  ctx.prices.chaosPerDivine++;
  assert(!commitExchange(sweep));
  ctx.prices.chaosPerDivine--;
  fail=true;assert.throws(()=>commitExchange(sweep),/full/);fail=false;
  assert.equal(saved,original);
  assert.equal(stock().funds.exalted,SCALE);
  assert.equal(stock().funds.chaos,SCALE);
  assert(commitExchange(sweep));
  reload();
  assert(!commitExchange(sweep));
  assert.equal(stock().funds.divine,SCALE+ex.credit+chaos.credit);
  assert.equal(stock().funds.mirror,SCALE);
  assert.equal(stock().funds.chaos,0);
  assert.equal(stock().funds.exalted,0);
  saved=original;reload();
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
assert.deepEqual(Array.from(t.offers,p=>quotePack(p.id).cost),[1,2,3,5,67,15].map(n=>n*SCALE));
assert.equal(quotePack("celestial").needed,SCALE);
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
// Even a full non-Divine wallet cannot pay directly. Verify every product
// and unit, including the two Mirror-series currencies and the weekly box.
for(const product of t.offers){
  for(const unit of t.units)if(unit!=="divine"){
    const payment=paymentFor(product,single(unit,500*SCALE));
    assert.equal(payment.needed,payment.cost);
  }
}
assert.equal(paymentFor(t.packs[0],single("divine",SCALE-1)).needed,1);
ctx.prices=market();
assert(!swap("divine","exalted",25000000));
ctx.state.poe2Cards.exchanges.unshift({from:"divine",to:"exalted",debit:SCALE/4,credit:25*SCALE,at:Date.now()});
const beforeSplit=JSON.stringify(ctx.state);
const split=quotePack("standard");
assert.equal(split.needed,SCALE/4);
assert(!t.buyPack("standard",split));
assert(!t.buyPack("standard",{...split,needed:0}));
assert.equal(JSON.stringify(ctx.state),beforeSplit);

// Existing mixed receipts keep their exact historical debits and change.
ctx.state=JSON.parse(beforeCover);
ctx.state.poe2Cards.exchanges=[];
assert.equal(quotePack("celestial").needed,SCALE);
assert(!t.buyPack("celestial",quotePack("celestial")));
const mirrorDebit=Math.ceil(.95*SCALE/999);
const oldChange=mirrorDebit*99900-95*SCALE;
ctx.state.poe2Cards.packs=[{at:100,uniqueBox:{seed:4454,purchase:{
  type:"celestial",unit:"divine",cost:2*SCALE,
  debits:{divine:SCALE,exalted:SCALE,chaos:SCALE,mirror:mirrorDebit},change:oldChange
}}}];
saved=JSON.stringify(ctx.state);
reload();ctx.prices=market(900);
assert.equal(stock().funds.mirror,SCALE-mirrorDebit);
assert.equal(stock().funds.exalted,oldChange);
assert.equal(stock().funds.divine,0);
assert.equal(stock().funds.chaos,0);
assert.equal(t.collectPack(stock().next).length,11);
assert.equal(stock().funds.mirror,SCALE-mirrorDebit);
ctx.state.logs=ctx.state.logs.filter(row=>row.uniqueBox.bonus.item!=="currency-mirror");
assert.equal(stock().funds.mirror,-mirrorDebit);
assert(!t.buyPack("standard",quotePack("standard")));
ctx.state.activeGame="poe1";
assert(!commitExchange(exchange));
assert(!currencyRates().divine);

// A historical fractional receipt retains its original paid unit and amount.
ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[{uniqueBox:{seed:99,purchase:{type:"standard",unit:"mirror",cost:12345}}}]}};
assert.equal(stock().funds.mirror,-12345);
ctx.state={activeGame:"poe2",logs:[]};

const price=(divine,rate=100,extra={},card=item)=>{
 const now=Date.now();
 ctx.prices={league,fetchedAt:now,exaltedPerDivine:rate,
  tables:{UniqueArmour:[{name:card.name,baseType:card.base,variant:"",listings:9,marketAt:now,divine,...extra}]}};
 t.syncMarket();
};
// Blackbraid in the league snapshot is 0.1492 Div at 152.4 Ex per Div.
// Pay the same 22.74 Ex per copy in inspect, bulk sales and saved receipts.
{
  const black=t.pool.get("Blackbraid");
  const row={name:black.name,baseType:black.base,divine:.1492,listings:50};
  ctx.prices={...market(152.4),tables:{UniqueArmours:[row]}};
  t.syncMarket();
  assert.deepEqual([0,1,2].map(rank=>t.offerFor(black,rank).amount),[22.74,45.48,113.7]);
  ctx.loadPoe2Script=()=>new Promise(()=>{});
  for(const [rank,value] of ["22.74 Ex","45.48 Ex","113.7 Ex"].entries()){
    for(const mode of ["cards","inspect","summary"]){
      const text=t.cardPriceLine(black,rank,mode).replace(/<[^>]*>/g,"");
      assert.equal(text,(mode==="summary"?"":"Sell value")+value);
    }
  }
  const old=box("standard");
  old.uniqueBox.sale={exalts:11,at:20};
  const copies=["standard","standard","holo","gold"].map((finish,i)=>({
    at:i+12,uniqueBox:{item:black.id,finish,seed:100+i,foil:finish!=="standard"}
  }));
  ctx.state={activeGame:"poe2",logs:[old],poe2Cards:{packs:copies}};
  assert.equal(stock().balance,11);
  const single=quote("Blackbraid/standard");
  assert.equal(single.credits.exalted,2274000000);
  assert(t.sellCards(single));reload();
  assert.equal(stock().balance,33.74);
  assert.equal(stock().counts.get(black.id).copies,3);
  const batch=t.quoteSale(new Map(["standard","holo","gold"].map(f=>["Blackbraid/"+f,1])),stock());
  assert.equal(batch.credits.exalted,18192000000);
  assert(t.sellCards(batch));reload();
  price(9);
  assert.equal(stock().balance,215.66);
  assert.equal(stock().counts.size,0);
  assert.equal(ctx.state.logs[0].uniqueBox.sale.exalts,11);
  assert(!t.sellCards(batch));
  assert(!buyWithDiv("standard"));
  assert.equal(stock().balance,215.66);
  assert(commitExchange(swap("exalted","divine",100*SCALE)));
  assert(buyWithDiv("standard"));reload();
  assert.equal(stock().funds.divine,0);
  assert.equal(stock().balance,115.66);
  delete ctx.loadPoe2Script;
  ctx.state={activeGame:"poe2",logs:[]};
}

// Prices are matched against the lower bound, in the quoted currency.
// Only Ex ranges below one Divine are active at the current exchange rate.
{
  const checkPrice=(div,rate,expected)=>{
    const item=t.pool.get("Blackbraid");
    price(div,rate,{},item);
    const {items,total,brackets}=t.market;
    const rows=[...brackets.ranges,...brackets.offline];
    assert.equal(items.get(item.id).weight,expected);
    assert.equal(rows.reduce((n,b)=>n+b.count*b.weight,0),total);
    assert.equal(rows.reduce((n,b)=>n+b.count,0),items.size);
    assert(brackets.ranges.every((b,i,a)=>i===0 || (b.min>a[i-1].min && b.weight<a[i-1].weight)));
  };
  for(const [ex,w] of [[.99,480],[1,420],[1.99,420],[2,340],[5,280],[10,230],[20,180],[25,150],[50,130],[75,115],[100,100],[153.39,100]])
    checkPrice(ex/153.4,153.4,w);
  for(const [d,w] of [[1,90],[1.49,90],[1.5,80],[2,70],[2.5,62],[3,55],[3.5,49],[4,44],[4.5,39],[4.99,39],[5,34],[7.5,28],[10,23],[15,18],[20,14],[30,10],[50,7],[100,5],[200,3],[500,1]])
    checkPrice(d,153.4,w);
  checkPrice(.999,75,130);
  checkPrice(1,75,90);
  checkPrice(.5,0,140);
  checkPrice(.99,1,480);
  checkPrice(1,1,90);
}

// Snapshots keep the exact currencies paid for each copy. Mixed sales
// never convert currency bonus cards or previously sold receipts.
{
  const key="Temporalis/standard";
  const legacy=box("standard",5);
  legacy.uniqueBox.sale={exaltedTicks:325000000,at:1};
  ctx.state={activeGame:"poe2",logs:[legacy,box("standard",6),box("holo",7),box("gold",8)]};
  price(48,153.4);
  const first=quote(key);
  assert.deepEqual(Object.entries(first.credits).filter(([,amount])=>amount),[["divine",48*SCALE]]);
  assert(t.sellCards(first));reload();
  assert.equal(stock().funds.divine,48*SCALE);
  assert.equal(stock().funds.exalted,325000000);
  price(2.5,153.4);
  const extra=t.quoteSale(new Map([[gold,1],[holo,1]]),stock());
  assert.equal(extra.credits.divine,17*SCALE);
  assert.equal(extra.credits.exalted,7670000000);
  assert.equal(extra.lines[0].credit.divine,12*SCALE);
  assert.equal(t.fundsText(extra.lines[0].credit),"12 Div + 76.7 Ex");
  assert.equal(extra.lines[1].credit.divine,5*SCALE);
  price(2.5,153.5);
  assert(!t.sellCards(extra));
  price(2.5,153.4);
  assert(t.sellCards(extra));reload();
  price(1,133.33456789);
  assert.equal(t.offerFor(item,0).credit.divine,SCALE);
  assert.equal(t.offerFor(item,0).credit.exalted,0);
  assert.equal(stock().funds.exalted,7995000000);
  assert.equal(stock().funds.divine,65*SCALE);
  assert.equal(stock().counts.size,0);
  const order=(product,n)=>paymentFor(product,stock(),n);
  for(const n of [0,-1,1.5,NaN,Infinity,100,1e9,"2"])assert.equal(order(t.packs[2],n),undefined);
  const three=order(t.packs[2],3);
  assert.equal(three.cost,9*SCALE);
  assert(!t.buyPack("eclipse",{...three,quantity:4}));
  assert(!t.buyPack("eclipse",order(t.packs[2],23)));
  const stateBefore=JSON.stringify(ctx.state);
  fail=true;assert.throws(()=>t.buyPack("eclipse",three),/full/);fail=false;
  assert.equal(JSON.stringify(ctx.state),stateBefore);
  assert(t.buyPack("eclipse",three));reload();
  assert.equal(stock().queue.get("eclipse").count,3);
  assert.equal(stock().funds.divine,56*SCALE);
  assert(!t.buyPack("eclipse",three));
  assert.equal(order(t.booster,2),undefined);
  assert(!t.buyPack("booster",{...order(t.booster,1),quantity:2}));
  // Two pre-weekly cartons on one receipt remain 36 Standard Packs.
  const old=Array.from({length:36},(_,i)=>({at:42,uniqueBox:{seed:i,purchase:
    i?{type:"booster"}:{type:"booster",cost:30*SCALE,unit:"divine"}}}));
  ctx.state.poe2Cards.packs.unshift(...old);
  ctx.save();reload();
  assert.equal(stock().boxReset,0);
  assert.equal(stock().queue.get("booster").count,36);
  assert.equal(stock().funds.divine,26*SCALE);
  assert.equal(stock().funds.exalted,7995000000);
  for(let i=0;i<2;i++){
    const next=()=>stock().queue.get("booster");
    assert.equal(next().carton.stage,"wrapped");
    assert(t.advanceCarton(next().next,"wrapped"));
    assert(t.advanceCarton(next().next,"bare"));
    for(let n=18;n>0;n--){
      assert.equal(next().carton.remaining,n);
      assert.equal(t.packFor(next().next).id,"standard");
      assert.equal(t.collectPack(next().next).length,11);
    }
    reload();
    assert.equal(stock().funds.divine,26*SCALE);
  }
  assert(!stock().queue.has("booster"));
  ctx.state={activeGame:"poe2",logs:[]};
}

price(.01005);
assert.equal(t.offerFor(item,0).amount,1.01);
price(.071);
assert.equal(t.offerFor(item,0).amount,7.1);
assert.equal(t.offerFor(item,1).amount,14.2);
assert.equal(t.offerFor(item,2).amount,35.5);
price(.000025);
assert.equal(t.offerFor(item,0).ticks,250000);
price(200000);
assert(t.offerFor(item,2).unavailable);
price(2);
assert.equal(t.offerFor(item,0).source,"2 Div market");
assert.equal(t.offerFor(item,0).amount,200);
price(1);
assert.equal(t.offerFor(item,0).amount,100);
ctx.prices.exaltedPerDivine=200;t.syncMarket();
assert.equal(t.offerFor(item,0).amount,200);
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
assert.equal(buyWithDiv("standard"),false);
assert.equal(quote(gold,3),undefined);
assert.equal(quote(gold,-1),undefined);
const expired=quote(gold);price(100);
assert.equal(t.sellCards(expired),false);
const spare=quote(gold);assert.equal(spare.credits.divine,500*SCALE);assert.equal(spare.last,0);
assert.equal(t.sellCards(spare),true);
assert.equal(t.sellCards(spare),false);
reload();
assert.equal(stock().balance,0);assert.equal(stock().funds.divine,500*SCALE);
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
assert.throws(()=>buyWithDiv("eclipse"),/full/);
assert.equal(JSON.stringify(ctx.state),before);
fail=false;
assert.equal(t.sellCards(final),true);
reload();
assert.equal(stock().balance,0);assert.equal(stock().funds.divine,1000*SCALE);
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
assert(buyWithDiv("celestial"));
assert(buyWithDiv("standard"));
reload();
assert.equal(stock().sealed,3);
assert.equal(stock().funds.divine,remainingDiv*SCALE);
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
assert.equal(stock().funds.divine,remainingDiv*SCALE);
assert.equal(stock().sealed,2);
assert.equal(stock().queue.has("eclipse"),false);
assert.equal(t.collectPack(stock().queue.get("celestial").next).length,11);
assert.equal(stock().funds.divine,remainingDiv*SCALE);
const all=new Map();
for(const [key,row] of t.readBinder(stock().counts).prints)all.set(key,stock().counts.get(row.item.id).byFinish[row.rank].length);
const batch=t.quoteSale(all,stock());
assert.equal(batch.quantity,23);assert.equal(t.sellCards(batch),true);
reload();assert.equal(stock().counts.size,0);assert.equal(stock().funds.divine,remainingDiv*SCALE+batch.credits.divine);
assert.equal(stock().funds.exalted,batch.credits.exalted);
assert.equal(stock().sealed,1);assert.equal(t.sellCards(batch),false);

// Old packs retain their charges. The box must save or roll back all 18
// weekly packs together and debit the wallet just once.
ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[90,185,370].map((n,i)=>({
  at:i,uniqueBox:{seed:80+i,purchase:{type:t.packs[i].id,unit:"divine",cost:n*SCALE/100}}
}))}};
assert.equal(stock().funds.divine,-645000000);
ctx.state={activeGame:"poe2",logs:[box("gold")]};
price(5);
assert(t.sellCards(quote(gold)));
const budget=stock().funds.divine;
assert.equal(budget,25*SCALE);
ctx.prices.tables.Currency=currencyRows();
const crate=quotePack("booster");
assert.equal(crate.cost,15*SCALE);
assert.equal(crate.cost,15*SCALE);
assert.equal(crate.needed,0);
assert.equal(t.booster.size,18);
assert.equal(t.boxSavings,10);
// Wall-clock dates work across Sunday night, DST and a year boundary.
for(const [a,b] of [
  [new Date(2026,11,13,23,59,59),new Date(2026,11,14)],
  [new Date(2026,11,14),new Date(2026,11,21)],
  [new Date(2026,11,31),new Date(2027,0,4)],
  [new Date(2026,2,2,12),new Date(2026,2,9)]
])assert.equal(t.nextMonday(+a),+b);
fail=true;assert.throws(()=>t.buyPack("booster",crate),/full/);fail=false;
assert.equal(stock().sealed,0);assert.equal(stock().funds.divine,budget);
const random=ctx.crypto.getRandomValues;
let counter=100;
ctx.crypto.getRandomValues=a=>{a[0]=++counter;return a;};
assert(t.buyPack("booster",crate));
ctx.crypto.getRandomValues=random;
assert(!t.buyPack("booster",crate));
reload();
assert.equal(stock().sealed,18);
assert.equal(new Set(ctx.state.poe2Cards.packs.map(b=>b.uniqueBox.seed)).size,18);
assert.equal(stock().funds.divine,budget-15*SCALE);
assert(!t.buyPack("booster",quotePack("booster")));
assert.equal(quotePack("booster"),undefined);
const reset=stock().boxReset;
assert.equal(reset,t.nextMonday(ctx.state.poe2Cards.packs[0].at));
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
assert.equal(stock().sealed,18);assert.equal(stock().funds.divine,budget-15*SCALE);
for(let remaining=18;remaining>0;remaining--){
  const batch=stock().queue.get("booster");
  assert.equal(batch.carton.remaining,remaining);
  assert.equal(batch.carton.stage,"open");
  assert.equal(batch.count,remaining);
  const expected=remaining===18?t.packs[1]:remaining===17?t.packs[2]:remaining===1?t.currencyPack:t.packs[0];
  assert.equal(t.packFor(batch.next),expected);
  const packSeed=batch.next.seed;
  const pulls=t.collectPack(batch.next);
  assert.equal(pulls.length,11);
  assert.deepEqual(pulls.slice(1).map(c=>[c.item,c.finish]),t.packCards(packSeed,expected).map(c=>[c.item,c.finish]));
  assert.equal(pulls.filter(c=>t.currencies.has(c.item)).length,remaining===1?11:1);
  assert.equal(t.collectPack(batch.next),undefined);
  // Existing partly opened boxes have no wrapper marker.
  if(remaining===18){delete batch.carton.receipt.carton;ctx.save();}
  reload();
  assert.equal(stock().sealed,remaining-1);
  assert.equal(stock().funds.divine,budget-15*SCALE);
}
assert.equal(stock().queue.has("booster"),false);
assert.equal(stock().boxReset,reset);
assert.equal(stock().counts.size>0,true);
ctx.state.logs.push({uniqueBox:{seed:4,item:"Temporalis",sale:{divines:100}}});
assert.equal(quotePack("booster"),undefined);
assert(!t.buyPack("booster",paymentFor(t.booster,{funds:stock().funds})));
ctx.state.poe2Cards.packs[0].uniqueBox.purchase.nextBoxAt=Date.now()-1000;
assert(t.buyPack("booster",quotePack("booster")));reload();
assert.equal(stock().sealed,18);
assert.equal(quotePack("booster"),undefined);

// The existing rare tickets stay put. All other foils pay out as Holofoils.
const exclusive=t.specialOnly;
delete ctx.prices;
for(const [winner,seed] of [425205000,1632090000,4080220000].entries()){
 for(const [index,product] of regular.entries()){
   const chances=[];
   const last=t.packCards(seed,product,chances).at(-1);
   if(index===winner)assert(Math.abs(chances[10]-1/[5000000,250000,100000][index])<1e-15);
   if(index===winner)for(const [i,id] of exclusive.entries()){
     const pulls=t.packCards(seed+i,product,chances);
     assert.equal(pulls.at(-1).item,id);
     assert.equal(pulls.at(-1).finish,"gold");
     assert(Math.abs(chances[10]-product.special/100/5000)<1e-15);
     assert(pulls.slice(0,9).every(c=>!exclusive.includes(c.item)));
   }
   const other=t.packCards(seed+exclusive.length,product,chances).at(-1);
   assert.notEqual(other.finish,"gold");
   if(index===winner)assert.equal(other.finish,"holo");
   const rate=other.finish==="holo"?product.holo+product.special*(1-exclusive.length/5000):100-product.holo-product.special;
   assert(Math.abs(chances[10]-rate/100*other.draw.weight/other.draw.total)<1e-15);
   assert.equal(last.item==="Voices",index===winner);
   assert.equal(last.finish==="gold",index===winner);
   const first=t.packCards((seed-0x9e3779b9)>>>0,product)[0];
   assert.notEqual(first.item,"Voices");
   assert.equal(first.finish,"standard");
 }
}
const histogram=regular.map(()=>[0,0,0]);
for(let i=0;i<10000;i++){
 const seed=Math.floor((i+.5)*2**32/10000);
 let ids;
 for(const [index,p] of regular.entries()) {
   const batch=t.packCards(seed,p);
   const next=batch.map(c=>c.item).join("/");
   assert.equal(exclusive.includes(batch.at(-1).item),batch.at(-1).finish==="gold");
   if(batch.at(-1).finish!=="gold"){assert.equal(next,ids??next);ids=next;}
   assert(batch.slice(0,9).every(c=>!c.foil && c.finish==="standard" && !exclusive.includes(c.item)));
   const last=batch.at(-1);
   histogram[index][last.finish==="gold"?2:last.foil?1:0]++;
 }
}
assert.deepEqual(Array.from(histogram,x=>Array.from(x)),[[9000,999,1],[6000,4000,0],[0,9999,1]]);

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
  assert.equal(t.offerFor(tusk,0).amount,124.43);
  assert.equal(t.cardPriceLine(tusk,0).replace(/<[^>]*>/g,""),"Sell value124.43 Ex");
  assert.equal(t.cardPriceLine(tusk,1).replace(/<[^>]*>/g,""),"Sell value1.63 Div");
  assert.equal(t.market.items.get(tusk.id).tier,3);
  ctx.cardTradeQuote=x=>x===palm?{unit:"divine",amount:7,at:Date.now()}:undefined;
  ctx.cardPriceRevision=3;
  assert(t.syncMarket());
  assert.equal(t.market.items.get(palm.id).tier,1);
  assert.equal(t.offerFor(palm,0).amount,1066.8);
  assert.equal(t.cardPriceLine(palm,2).replace(/<[^>]*>/g,""),"Sell value35 Div");

  const book={slots:new Map([[20,"a"],[12,"b"],[4,"c"],[9,"d"],[36,"a"]]),
    prints:new Map([["a",{item:tusk,rank:0}],["b",{item:palm,rank:2}],
      ["c",{item:t.pool.get("Voices"),rank:2}],["d",{item:t.currencies.get("currency-divine"),rank:0}]])};
  const before=[...book.slots];
  const show=(price,finish="",query="")=>Array.from(t.filteredSlots(book,price,finish,query),r=>r.slot);
  assert.equal(t.filteredSlots(book,"","","   "),null);
  assert.deepEqual(show("low",""," grEENtUsK "),[20,36]);
  assert.deepEqual(show("high","","sanctuary sword"),[20,36]);
  assert.deepEqual(show("","foil","dreamer"),[12]);
  assert.deepEqual(show("high","standard","dreamer"),[]);
  assert.deepEqual(show("","","orb"),[9]);
  assert.deepEqual(show("","","Blackbraid"),[]);
  assert.equal(t.filteredSlots(book,"",""),null);
  assert.deepEqual(show("high"),[12,9,20,36,4]);
  assert.deepEqual(show("low"),[20,36,9,12,4]);
  assert.deepEqual(show("high","foil"),[12,4]);
  assert.deepEqual(show("low","standard"),[20,36,9]);
  assert.deepEqual(show("","standard"),[9,20,36]);
  assert.deepEqual(show("","holo"),[]);
  assert.deepEqual([...book.slots],before);
  // Two prints of one base must never share a cached price. This includes
  // sub-Div rounding, crossing the 1 Div threshold and cached trade quotes.
  const effigy=t.pool.get("Sylvans_Effigy");
  pricesFor([base,row(effigy,5)]);
  ctx.prices.tables.Currency=market().tables.Currency;
  const mixed={slots:new Map([[0,"regular"],[1,"foil"],[2,"legacy"],[3,"trade"],[4,"copy"]]),
    prints:new Map([["regular",{item:effigy,rank:0}],["foil",{item:effigy,rank:1}],
      ["legacy",{item:effigy,rank:2}],["trade",{item:palm,rank:2}],["copy",{item:tusk,rank:1}]])};
  const ordered=t.filteredSlots(mixed,"high","");
  assert.deepEqual(Array.from(ordered,r=>r.slot),[3,2,1,0,4]);
  assert.deepEqual(Array.from(ordered,r=>r.value.toFixed(2)),["35.00","25.00","10.00","5.00","1.63"]);
  const stacks=[...mixed.prints.values()].map(r=>({...r,qty:r.rank?1:300}));
  stacks.push({item:t.currencies.get("currency-mirror"),rank:0});
  t.orderStacks(stacks,"price","low");
  assert.deepEqual(stacks.map(r=>r.value.toFixed(2)),["1.63","5.00","10.00","25.00","35.00","1000.00"]);
  t.orderStacks(stacks,"foil","high");
  assert.equal(stacks.at(-1).rank,0);
  assert.equal(stacks.at(-1).item,effigy);
  t.orderStacks(stacks,"foil","low");
  assert.equal(stacks[0].item,effigy);
  assert.equal(stacks[0].rank,0);
  assert.equal(stacks.at(-1).item.art,"mirror");
  pricesFor([row(palm,25)]);
  assert.equal(t.usesTrade(tusk),true);
  assert.equal(t.usesTrade(palm),false);
  assert.equal(t.market.items.get(palm.id).tier,0);
  assert.equal(t.offerFor(palm,0).amount,3810);
  delete ctx.loadPoe2Script;delete ctx.cardTradePending;delete ctx.cardTradeQuote;delete ctx.cardPriceRevision;
}

// For other jewels prefer the cached trade quote, retaining all finishes.
{
  const gem=t.pool.get("Prism_of_Belief");
  ctx.prices={league,fetchedAt:Date.now(),exaltedPerDivine:100,tables:{
    UniqueJewels:[{name:gem.name,baseType:gem.base,listings:40,divine:7}]}};
  t.syncMarket();
  assert.equal(t.offerFor(gem,0).amount,700);
  ctx.cardTradeQuote=x=>x===gem?{unit:"divine",amount:2,at:Date.now()}:undefined;
  ctx.cardPriceRevision=1;
  assert(t.syncMarket());
  assert.deepEqual([0,1,2].map(rank=>t.offerFor(gem,rank).amount),[200,400,1000]);
  assert.equal(t.offerFor(gem,1).source,"2 Div · Cached");
  ctx.cardTradeQuote=x=>x===gem?{unit:"exalted",amount:900,at:Date.now()}:undefined;
  ctx.cardPriceRevision++;
  assert(t.syncMarket());
  assert.equal(t.offerFor(gem,0).amount,900);
  delete ctx.cardTradeQuote;delete ctx.cardPriceRevision;
  t.syncMarket();
  assert.equal(t.offerFor(gem,0).amount,700);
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
assert.equal(stale.credits.divine,3*3*5*SCALE);
assert.equal(stale.lines[0].sleeve,"clear");
assert.equal(stale.lines[0].fit,"loader");
assert.equal(stale.lines[0].source,"3 Div · Cached");
ctx.cardTradeQuote=x=>x===voices&&({unit:"chaos",amount:40,at:Date.now()});
assert.equal(t.offerFor(voices,2).amount,200*5);
assert(!t.sellCards(stale));
delete ctx.prices;
assert.equal(t.offerFor(voices,2).unavailable,"Refresh Economy");
ctx.cardTradeQuote=x=>x===voices&&({unit:"exalted",amount:400,at:Date.now()});
assert(t.sellCards(quote("Voices/gold",3)));
reload();
assert.equal(stock().balance,3*400*5);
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
assert.deepEqual({...stock().funds},{...offer.credits});
ctx.state.logs.shift();
assert.equal(stock().balance,0);
assert.equal(stock().counts.get(item.id).copies,6);
ctx.state={activeGame:"poe2",logs:[box("gold")]};
price(80);assert(t.sellCards(quote(gold)));
assert(buyWithDiv("standard"));
ctx.state.logs=[];
assert.equal(stock().balance,0);assert.equal(stock().funds.divine,-SCALE);
assert(!buyWithDiv("standard"));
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
// The visible pull must be the receipt that was credited, even when
// duplicates already occupy other pockets. Reject substitutes and replays.
{
  price(.1492,152.4);
  const savedCopy=box("standard",1),first=box("standard",2),last=box("standard",3);
  const key="Temporalis/standard";
  const sale=new Map([[key,1]]);
  ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[savedCopy,first,last],slots:{7:key}}};
  const direct=card=>t.quoteSale(sale,stock(),"stash",card);
  assert(!direct({...first.uniqueBox}));
  assert(!t.quoteSale(sale,stock(),7,first.uniqueBox));
  assert(!t.quoteSale(new Map([[key,2]]),stock(),"stash",first.uniqueBox));
  const current=direct(first.uniqueBox);
  fail=true;assert.throws(()=>t.sellCards(current),/full/);fail=false;
  assert(!first.uniqueBox.sale);
  assert(t.sellCards(current));
  assert.equal(first.uniqueBox.sale.exaltedTicks,2274000000);
  assert(!savedCopy.uniqueBox.sale && !last.uniqueBox.sale);
  assert(!t.sellCards(current) && !direct(first.uniqueBox));
  assert(t.sellCards(direct(last.uniqueBox)));
  assert(!direct(savedCopy.uniqueBox));
  reload();
  assert.equal(stock().balance,45.48);
  assert.equal(ctx.state.poe2Cards.slots[7],key);
  assert.equal(stock().counts.get(item.id).copies,1);
}
// Increasing the price or finish of inputs raises every eligible tail
// probability. Preserve normal packs, unpriced trades and the Voices draw.
{
  const cards=Array.from({length:6},(_,i)=>box("standard",i));
  ctx.state={activeGame:"poe2",logs:cards};
  const spares=cards.slice(1).map(row=>row.uniqueBox);
  const samples=[["The_Hollow_Mask",.01],["Blackbraid",.15],["Greentusk",.8],["Headhunter",10],["Temporalis",32],["Briarpatch",10],["Loreweave",32]];
  const quoted=samples.map(([id,divine])=>{
    const {name,base}=t.pool.get(id);
    return {name,baseType:base,divine,listings:40};
  });
  ctx.prices={...market(100),tables:{UniqueArmours:quoted}};
  t.syncMarket();
  const batch=(item,finish="standard")=>spares.map(c=>({...c,item,finish,foil:finish!=="standard"}));
  const preview=t.tradeTable([]);
  const sealed=t.packCards(80);
  assert.equal(preview.total,t.market.total);
  for (const id of exclusive)assert(!preview.items.has(id));
  let prior=preview;
  for(const [id,finish] of [["The_Hollow_Mask"],["Blackbraid"],["Greentusk"],["Greentusk","holo"],["Greentusk","gold"],["Headhunter"],["Temporalis"]]){
    const table=t.tradeTable(batch(id,finish));
    assert(table.ticks>prior.ticks);
    for(const [i,p] of table.chances.entries()){
      assert(p>prior.chances[i] && p<1,id+" odds "+i);
      const weight=[...table.items.values()].filter(row=>row.divine>=[1,5,20][i]).reduce((a,b)=>a+b.weight,0);
      assert.equal(p,weight/table.total);
    }
    prior=table;
  }
  assert.equal(t.tradeTable(batch("Greentusk","holo")).ticks,5*2*80*SCALE);
  assert.equal(t.tradeTable(batch("Greentusk","gold")).ticks,5*5*80*SCALE);
  assert.deepEqual(t.packCards(80),sealed);
  const special=t.reward(212605000,.05,t.packs[0],prior);
  assert.equal(special.item,"Voices");
  assert.equal(special.finish,"gold");
  const reviewed=t.tradeTable(spares);
  price(25);
  assert(!t.tradeCopies(spares,reviewed));
  assert(!spares.some(c=>c.trade));
  const updated=t.tradeTable(spares),result=t.tradeCopies(spares,updated);
  assert.equal(result.draw.total,updated.total);
  assert.equal(result.draw.weight,updated.items.get(result.item).weight);
  reload();
  assert.equal([...stock().counts.values()].reduce((n,c)=>n+c.copies,0),2);
  delete ctx.prices;t.syncMarket();
  const offline=t.tradeTable(spares);
  assert.equal(offline.unpriced,5);
  assert.equal(offline.total,t.market.total);
}
// Price order includes foil bonuses, keeps protected copies out, and
// leaves missing quotes at the end of both lists.
{
  const rows=[["Blackbraid",4.99],["Briarpatch",5],["Loreweave",10],["Greentusk",7],
    ["Headhunter",12],["Temporalis",4.99]].map(([id,divine])=>{
      const {name,base}=t.pool.get(id);
      return {name,baseType:base,divine,listings:40};
    });
  ctx.prices={...market(),tables:{UniqueArmours:rows,Currency:currencyRows()}};
  t.syncMarket();
  const spares=new Map([["Greentusk",{byFinish:[[1,2]]}],["Blackbraid",{byFinish:[[1,2,3],[4,5]]}],
    ["Bramblejack",{byFinish:[[1,2]]}],["Loreweave",{byFinish:[[1]]}]]);
  const order=sort=>Array.from(t.spareRows(spares,new Map([["Blackbraid/standard",[1,2]]]),sort),row=>[row.item.id,row.rank,row.copies.length]);
  const first=["Blackbraid",1,1],last=["Blackbraid",0,1],mid=["Greentusk",0,1],missing=["Bramblejack",0,1];
  assert.deepEqual(order("high"),[first,mid,last,missing]);
  assert.deepEqual(order("low"),[last,mid,first,missing]);

  const {mirrorPack,currencyPack}=t;
  assert.deepEqual(Array.from(t.offers,p=>p.id),["standard","celestial","eclipse","currency","mirror","booster"]);
  assert.deepEqual(Array.from(t.market.mirror.items.keys()).sort(),["Briarpatch","Greentusk","Loreweave"]);
  assert.deepEqual(Array.from(t.market.mirror.specials.keys()),["Headhunter"]);
  // Audio follows single drops. Display effects stay independent of the shared alerts.
  assert.equal(t.pullCue(undefined),undefined);
  assert.equal(t.cueTier(item),-1);
  assert.deepEqual(["transmute","chaos","exalted","divine","hinekoras-lock","mirror"].map(
    id=>t.cueTier(t.currencies.get("currency-"+id))),[0,1,1,2,3,4]);
  assert.equal(t.currencies.size,34);
  for(const coin of t.currencies.values())assert(t.cueTier(coin)>=0);
  const burstByAlert={0:0,2:.38,1:.68,6:1};
  const alerts={
    0:["transmute","aug","lesser-jewellers-orb"],
    1:["chance","annul","perfect-orb-of-augmentation","perfect-regal-orb","greater-exalted-orb",
       "greater-chaos-orb","architects-orb"],
    2:["exalted","chaos","alch","regal","vaal","artificers","greater-orb-of-transmutation",
       "perfect-orb-of-transmutation","greater-orb-of-augmentation","greater-regal-orb",
       "greater-jewellers-orb","scrap","whetstone","etcher","bauble","gcp"],
    6:["divine","mirror","perfect-exalted-orb","perfect-chaos-orb","perfect-jewellers-orb",
       "fracturing-orb","orb-of-extraction","hinekoras-lock"]
  };
  for(const [number,ids] of Object.entries(alerts)){
    const matches=Array.from(t.currencies.values()).filter(c=>(t.pullCue(c)?.alert??0)===Number(number));
    assert.deepEqual(matches.map(c=>c.art).sort(),ids.sort());
    for(const coin of matches){
      const strength=t.burstStrength(coin,0);
      assert.equal(strength,burstByAlert[number],coin.name);
      assert.equal(t.highDrop(t.pullCue(coin)),number==="6",coin.name);
      if(number==="1" || number==="2"){
        const colours=t.burstColours(coin,0,strength);
        for(const hex of colours){
          const [r,g,b]=hex.slice(1).match(/../g).map(channel=>parseInt(channel,16));
          assert(r>g && g>b,coin.name+" should have an orange burst");
        }
      }
    }
  }
  const samples=["mirror","divine","hinekoras-lock","orb-of-extraction","annul","vaal","aug"]
    .map(unit=>({item:"currency-"+unit}));
  assert.equal(t.topAlert(samples,0).highlight,0);
  assert.equal(t.topAlert(samples,1).highlight,2);
  assert.equal(t.topAlert(samples,3).group.alert,6);
  assert.equal(t.topAlert(samples,4).group.alert,1);
  assert.equal(t.topAlert(samples,5).group.alert,2);
  assert.equal(t.topAlert(samples,6).group,undefined);
  assert.equal(t.topAlert(samples,7).highlight,-1);
  const sound=(id,rank=0)=>t.pullCue(t.pool.get(id),rank).alert;
  // One alert ladder for every unique, including socketed rings and jewels.
  assert.equal(sound("Blackbraid"),6);
  assert.equal(sound("Headhunter",2),6);
  assert.equal(sound("Bramblejack"),3);
  const beforeAlerts=ctx.prices;
  const pricedCard=t.pool.get("Bramblejack");
  for(const [divine,expected] of [
    [.0299,[3,3,3]],[.03,[3,3,1]],[.075,[3,1,1]],[.1499,[3,1,1]],[.15,[1,1,1]],
    [.2,[1,1,6]],[.5,[1,6,6]],[.9999,[1,6,6]],[1,[6,6,6]],[1.001,[6,6,6]]
  ]){
    const row={name:pricedCard.name,baseType:pricedCard.base,listings:20,divine};
    ctx.prices={...market(),tables:{UniqueArmours:[row]}};
    t.syncMarket();
    assert.deepEqual([0,1,2].map(rank=>sound(pricedCard.id,rank)),expected,String(divine));
    assert.deepEqual([0,1,2].map(rank=>t.burstStrength(pricedCard,rank)),expected.map(n=>n===6?1:n===1 ? .68 : .38),String(divine));
    assert.deepEqual([0,1,2].map(rank=>t.highDrop(t.pullCue(pricedCard,rank))),expected.map(n=>n===6),String(divine));
  }
  // No item-base exceptions or high alerts from unpriced estimates.
  ctx.prices=market();
  t.syncMarket();
  for(const card of t.pool.values())assert.equal(t.pullCue(card).alert,3,card.id);
  for(const card of t.pool.values())assert.equal(t.burstStrength(card,0),0,card.id);
  const mix=[{item:"Eshteras_Path"},{item:"Bramblejack",finish:"holo",foil:true},{item:"currency-aug"}];
  assert.equal(t.topAlert(mix,0).group.alert,3);
  ctx.cardPriceRevision=0;
  for(const [amount,expected] of [[14.99,3],[15,1],[55,1],[99.99,1],[100,6]]){
    ctx.cardTradeQuote=x=>x===pricedCard?{unit:"exalted",amount,at:Date.now()}:undefined;
    ctx.cardPriceRevision++;
    t.syncMarket();
    assert.equal(sound("Bramblejack"),expected,amount+" Ex");
    assert.equal(t.topAlert(mix,0).highlight,1);
    assert.equal(t.topAlert(mix,0).group.alert,amount>=50?6:1);
  }
  ctx.prices=market(152.4);
  t.syncMarket();
  assert.equal(sound("Bramblejack"),1);
  assert.equal(sound("Bramblejack",1),6);
  ctx.cardTradeQuote=x=>x===pricedCard?{unit:"divine",amount:1,at:Date.now()}:undefined;
  assert.equal(sound("Bramblejack"),6);
  delete ctx.cardTradeQuote;
  delete ctx.cardPriceRevision;
  ctx.prices=beforeAlerts;
  t.syncMarket();
  for(let tier=0;tier<5;tier++){
    const cue=t.currencyChime(tier,44100);
    assert(cue.length>8000 && cue.length<132300);
    assert(cue.every(v=>Math.abs(v)<1) && cue.some(v=>Math.abs(v)>.1));
    assert.equal(cue[0],0);
    assert(Math.abs(cue.at(-1))<.001);
  }
  const wrapper=decodeURIComponent(t.foilPlate(mirrorPack));
  assert(wrapper.includes(">5</tspan> CARDS") && wrapper.includes(">4 item cards</text>") && wrapper.includes("5 Div+ before foil"));
  const mirrorFace=decodeURIComponent(t.foilPlate(mirrorPack,"data:image/webp;base64,A"));
  assert(mirrorFace.includes('fill="url(#deep)"') && mirrorFace.includes('href="data:image/webp;base64,A"'));
  assert(!mirrorFace.includes('mask="url(#behind)"'));
  const specialSeed=4080220000+exclusive.indexOf("Headhunter");
  const chances=[];
  const top=t.packCards(specialSeed,mirrorPack,chances);
  assert.equal(top.length,4);
  assert.equal(top.at(-1).item,"Headhunter");
  assert.equal(top.at(-1).finish,"gold");
  assert(Math.abs(chances[4]-1/100000)<1e-15);
  assert.equal(t.packCards(4080220000+exclusive.indexOf("Temporalis"),mirrorPack).at(-1).finish,"holo");
  for(let i=0;i<500;i++){
    const items=t.packCards((i*9073341)>>>0,mirrorPack,chances);
    assert.equal(items.length,4);
    for(const [slot,card] of items.entries()){
      const special=card.finish==="gold";
      assert(card.foil && (special || card.finish==="holo"));
      const pool=t.market.mirror;
      const row=(special?pool.specials:pool.items).get(card.item);
      assert(row.divine>=5);
      const probability=special?1/100000:(1-1/100000)*row.weight/pool.total;
      assert(Math.abs(probability-chances[slot+1])<1e-12);
    }
  }
  ctx.state={activeGame:"poe2",logs:[{uniqueBox:{seed:44,item:"Blackbraid",sale:{divines:205}}}]};
  const twice=paymentFor(mirrorPack,stock(),2);
  assert(t.buyPack("mirror",twice));reload();
  assert.equal(stock().funds.divine,71*SCALE);
  const target=stock().queue.get("mirror").next;
  const feed=ctx.prices;
  ctx.prices=market();
  assert(!t.collectPack(target));
  assert(!t.buyPack("mirror",quotePack("mirror")));
  assert.equal(stock().sealed,2);
  ctx.prices=feed;
  fail=true;assert.throws(()=>t.collectPack(target),/full/);fail=false;
  const opened=t.collectPack(target,undefined,chances);
  assert.equal(opened.length,5);
  assert(units.includes(t.currencies.get(opened[0].item).art));
  assert(opened.slice(1).every(c=>c.foil));
  reload();
  assert.equal(stock().sealed,1);
  assert.equal([...stock().acquired.keys()].filter(c=>!c.sale).length,5);

  // Currency cards have their own one-unit receipts, including both Mirror
  // finishes. All 11 slots use the same normalized table, without a bonus.
  const currencies=Array.from(t.currencies.values());
  assert.equal(new Set(currencies.map(c=>c.mark)).size,34);
  assert.deepEqual(currencies.filter(c=>t.faceRank(c,0)===2).map(c=>c.art),["mirror","hinekoras-lock"]);
  const lock=t.currencies.get("currency-hinekoras-lock");
  assert(t.cardFoot(lock,0).includes("<b>M02</b><i>/</i>02</span>"));
  assert.equal(t.faceName(lock,0),"Mirror foil");
  assert.equal(t.exchangeRateText(lock.art,currencyRates()),"179 Div each");
  assert(!currencies.some(c=>/shard|wisdom|infuser|sacrifice|siphoner|cultivation|cryptic|destabiliser|corruption/i.test(c.name)));
  const currencyText=decodeURIComponent(t.foilPlate(currencyPack));
  assert(currencyText.includes("11 currency cards") && currencyText.includes("34 currencies"));
  assert(!/Sell for|>Draws<|Final item odds/i.test(currencyText));
  const rates=currencyRates(),odds=t.currencyPackOdds();
  // The primary figure on the pull, overview and Inspect is a valuation.
  // The actual one-unit wallet credit remains a separate receipt.
  const coinValue=(coin,mode="summary",quantity=1,quotes=rates)=>
    t.cardPriceLine(coin,0,mode,undefined,quantity,quotes).replace(/<[^>]*>/g,"");
  for(const coin of currencies){
    const inDiv=rates[coin.art]>=rates.divine;
    const value=t.amountText(inDiv?"divine":"exalted",rates[coin.art]/(inDiv?rates.divine:SCALE));
    assert.equal(coinValue(coin),value,coin.name);
    assert(coinValue(coin,"cards").startsWith("Market value"+value),coin.name);
    assert.equal(t.offerFor(coin,0).credit[coin.art],SCALE);
  }
  const perfectChaos=t.currencies.get("currency-perfect-chaos-orb");
  const sampleRates={divine:152*SCALE,[perfectChaos.art]:76*SCALE};
  assert.equal(coinValue(perfectChaos,"summary",1,sampleRates),"76 Ex");
  assert.equal(coinValue(perfectChaos,"inspect",2,sampleRates),"Market value1 DivPays 2 Perfect Chaos");
  assert.equal(coinValue(perfectChaos,"summary",3,sampleRates),"1.5 Div");
  assert.equal(coinValue(lock),"179 Div");
  assert.equal(coinValue(lock,"summary",1,{}),"No recent rate");
  assert.equal(coinValue(t.currencies.get("currency-divine"),"summary",1,{}),"1 Div");
  assert.equal(Object.keys(odds).length,34);
  assert(Math.abs(Object.values(odds).reduce((sum,p)=>sum+p,0)-1)<1e-12);
  for(const u of t.units)for(const v of t.units){
    if(rates[u]>rates[v])assert(odds[u]<odds[v]);
  }
  assert(odds.mirror>0 && odds.mirror<odds[lock.art] && odds[lock.art]<.0001);
  assert(!t.currencyPackOdds({...rates,[lock.art]:0}));
  assert(t.buyPack("currency",paymentFor(currencyPack,stock(),2)));
  reload();
  assert.equal(stock().funds.divine,61*SCALE);
  const coinPack=stock().queue.get("currency").next;
  ctx.prices=market();
  assert(!t.collectPack(coinPack));
  assert(!t.buyPack("currency",quotePack("currency")));
  assert.equal(stock().queue.get("currency").count,2);
  ctx.prices=feed;
  fail=true;assert.throws(()=>t.collectPack(coinPack),/full/);fail=false;
  const slots=t.collectPack(coinPack,undefined,chances);
  assert.equal(slots.length,11);
  assert.equal(chances.length,11);
  assert(new Set(slots.map(c=>c.item)).size>1);
  for(const [i,c] of slots.entries()){
    assert.equal(chances[i],odds[t.currencies.get(c.item).art]);
    assert(!c.foil && c.finish==="standard");
  }
  assert(!t.collectPack(coinPack));
  reload();
  assert.equal([...stock().acquired.keys()].filter(c=>!c.sale).length,16);
  // Exercise all wallet units at once and restore the original four-key
  // mixed payment. The three kinds of slots must all sell and survive reload.
  const packs=Array.from({length:4},(_,i)=>{
    const batch=Array.from({length:11},(_,j)=>({seed:900+i*11+j,item:currencies[(i*11+j)%34].id,foil:false,finish:"standard"}));
    const last=batch.pop(),bonus=batch.shift();
    bonus.seed=last.seed;
    return {at:20+i,uniqueBox:{...last,purchase:{type:"currency"},bonus,extraCards:batch}};
  });
  packs.push({at:2,uniqueBox:{seed:42,purchase:{type:"standard",debits:{exalted:SCALE,divine:0,mirror:0,chaos:0},change:0}}});
  ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs}};
  assert.equal(stock().counts.size,34);
  assert.equal(stock().funds.exalted,-SCALE);
  const cart=new Map(currencies.map(c=>[c.id+"/standard",stock().counts.get(c.id).copies]));
  const sale=t.quoteSale(cart,stock());
  assert.equal(sale.quantity,44);
  assert.equal(sale.credits[lock.art],SCALE);
  assert(t.sellCards(sale));reload();
  assert(!t.sellCards(sale));
  assert.equal(stock().counts.size,0);
  for(const c of currencies)assert.equal(stock().funds[c.art],sale.credits[c.art]-(c.art==="exalted"?SCALE:0));
  const convert=t.quoteAll(lock.art,"divine",stock());
  assert.equal(convert.credit,179*SCALE);
  assert(commitExchange(convert));reload();
  assert.equal(stock().funds[lock.art],0);
  assert.equal(stock().funds.divine,181*SCALE);
}
// A currency amount in Inspect is bound to real copies. Consume loose cards
// first, flag the affected pockets, and revalidate before crediting the wallet.
{
  const key="currency-exalted/standard", orb=t.currencies.get("currency-exalted");
  const packs=Array.from({length:13},(_,i)=>{
    const pack=box("standard",100+i);
    pack.uniqueBox.bonus={item:orb.id,seed:pack.uniqueBox.seed,foil:false,finish:"standard"};
    pack.uniqueBox.extraCards=Array.from({length:9},(_,j)=>box("standard",1000+i*10+j).uniqueBox);
    return pack;
  });
  ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs,slots:{0:key,3:key},sleeves:{[key]:"clear"}}};
  const amount=(n,scope="all",pull)=>t.quoteSale(new Map([[key,n]]),stock(),scope,pull);
  assert.equal(stock().counts.get(orb.id).copies,13);
  for(const n of [0,-1,.25,14,NaN])assert(!amount(n));
  assert(t.cardPriceLine(orb,0,"inspect",undefined,7).includes("7 Ex"));
  assert.deepEqual([...amount(7,3).lines[0].unfile],[]);
  assert.deepEqual([...amount(12,3).lines[0].unfile],[3]);
  assert.equal(amount(13).last,1);
  const first=packs[0].uniqueBox.bonus;
  assert(!amount(12,"stash",first));
  assert(!amount(2,"stash",{...first}));
  const batch=amount(7,"stash",first);
  assert.equal(batch.credits.exalted,7*t.SCALE);
  fail=true;assert.throws(()=>t.sellCards(batch),/full/);fail=false;
  assert.equal(stock().counts.get(orb.id).copies,13);
  assert(t.sellCards(batch));assert(first.sale);assert(!t.sellCards(batch));
  reload();assert.equal(stock().funds.exalted,7*t.SCALE);
  assert.equal(stock().counts.get(orb.id).copies,6);
  assert.equal(ctx.state.poe2Cards.slots[0],key);
  assert.equal(ctx.state.poe2Cards.slots[3],key);
  assert(t.sellCards(amount(5,3)));reload();
  assert.equal(ctx.state.poe2Cards.slots[0],key);
  assert(!ctx.state.poe2Cards.slots[3]);
  assert.equal(ctx.state.poe2Cards.sleeves[key],"clear");
  assert(t.sellCards(amount(1)));reload();
  assert.equal(stock().funds.exalted,13*t.SCALE);
  assert(!stock().counts.has(orb.id) && !ctx.state.poe2Cards.sleeves[key]);
}
console.log("PASS currency chimes, quantities, pull receipts, value-weighted trades, Divine pack prices, Divine-only checkout after manual exchange, offline and historical purchases, 34 currency cards, Mirror foil series, weekly box reset, exchange rates, payments, rollback, SSE shop prices, fallbacks, stale quotes, batch and last-copy sales, sleeves, persistence, undo, isolation, purchase rollback and 30,000 packs.");
