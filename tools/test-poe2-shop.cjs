// Run from SSE with node tools/test-poe2-shop.cjs. No profile, network or game needed.
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const read=file=>fs.readFileSync(file,"utf8");
const {sse:app,cards,vaultRules,take}=require("./page-source.cjs"),
  // These ledgers count every orb of buying, selling and trading. Raid pay has
  // its own test, so packs pay nothing here.
  vault=(read("unique-vault-logic.js")+"\n"+read("unique-vault.js"));
const league="PoE 2";
let saved,fail=false;
const ctx=vm.createContext({performance,
  cardCacheReady:()=>true,
  window:{},state:{activeGame:"poe2",logs:[]},
  leagueId:()=>league,
  crypto:{getRandomValues(a){a[0]=0xfeeeeeee;return a;},randomUUID:()=>"shop-trade"},
  save(){if(fail)throw Error("full");saved=JSON.stringify(ctx.state);}
});
vm.runInContext(read("unique-vault-data.js"),ctx);
vm.runInContext(vaultRules,ctx);
const escapeStart=app.indexOf("function esc(value)");
vm.runInContext(app.slice(escapeStart,app.indexOf("\n}",escapeStart)+2),ctx);
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
 "loadCatalog();window.shop={rerollCost,rerollBill,rerollBounty,finishBounties,pricePacks,freshDay(){pricedDay=undefined},packWorth,anyOf,roundPrice,learnTime,realNow,cardDay,nextBox,paintsOffline:()=>packUnavailable(booster,inventory([])),mostPacks,payout,collectPacks,autoPicks,haulPrints,wheelTicks,tableSound,chanceText,ratePercent,bestCurrencyOdds,pct,wheelPrizes,wheelSlices,spinIndex,claimSpin,dailyPrize,dailyBounties,bountyDay,quoteBounty,occupiedRanges,packRateRow,rateSummary,itemTableFor,rangeChance,refundOffers,acceptRefund,redeemReward,finishPercent,tablePrint,observeRows,holdPack,serial,jesterPack,doubleResin,dropInfo,canPull,nextPack,highDrop,burstStrength,burstColours,cueTier,pullCue,topAlert,currencyChime,nextMonday,boxSavings,bonusUnits,spareRows,mirrorPack,currencyPack,currencyPackOdds,packUnavailable,faceRank,faceName,specialOnly,packs,offers,booster,inventory,saleLimit,readBinder,quoteSale,sellCards,buyPack,collectPack,packCards,tradeCopies,tradeTable,reward,syncMarket,pool,offerFor,packFor,currencies,currencyCard,currencyRates,currencyOdds,SCALE,units,paymentFor,exchangeQuote,quoteAll,commitExchange,bundleCount,exchangeBundle,maxBundles,numberText,amountText,fundsText,money,exchangeRateText,advanceCarton,foilPlate,packOdds,packCaption,packDescription,cardFoot,cartonArt,displayBox,usesTrade,filteredSlots,orderStacks,cardPriceLine,stashTiles,stashEntries,stashStacks,pileWrappers,grantReward,get market(){return market}};"),ctx);
const t=ctx.window.shop;
// Before SSE has been online there is no real time, so nothing daily is given.
assert.equal(t.cardDay(),undefined);
t.learnTime(Date.now());
// Drawing the shelf must work with just Image, without creating a canvas or WebGL context.
{
  ctx.Image=class {};
  const expected=new Set();
  for(const product of t.packs){
    const vars=new Map(),images=[];
    const node={classList:{contains:()=>false},style:{setProperty:(k,v)=>vars.set(k,v)},appendChild:im=>images.push(im),closest:()=>null};
    t.tablePrint(node,product);
    assert.equal(images.length,1);
    const path="rank-coins/shop-"+product.id;
    assert.equal(images[0].src,path+".png");
    assert.equal(images[0].decoding,"async");
    // A live wrapper must start with the exact shelf print, even before
    // WebGL or the dynamic reverse is available.
    t.tablePrint({...node,classList:{contains:c=>c==="uv-foil-front"}},product);
    assert.equal(images[1].src,images[0].src);
    assert.equal(images[1].decoding,"sync");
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
assert.deepEqual(Array.from(t.packs,p=>p.price),[185,2,4,2,100,undefined,185]);
assert.equal(t.packs[0].dailyPrice,100);
assert.deepEqual(Array.from(t.offers,p=>p.unit),["exalted","divine","divine","divine","divine","exalted","divine"]);
// The 67 Pack is a one-time code reward with an exclusive promo and one normal Holofoil.
{
  const prior=ctx.state, priorRate=t.market.exaltedPerDivine;
  const {jesterPack:gift,doubleResin:promo}=t;
  let codes=0;
  const claim=()=>t.grantReward({id:(++codes).toString(16).padStart(64,"0"),code:"",start:0,end:0,items:{jester:1}},1);
  ctx.state={activeGame:"poe2",poe2CardsEnabled:false,logs:[],poe2Cards:{packMisses:5}};
  ctx.state.poe2CardsEnabled=true;
  assert(!t.offers.includes(gift));
  assert(!t.paymentFor(gift,stock()));
  assert(!t.buyPack(gift.id,{id:gift.id,cost:0,needed:0,quantity:1,funds:stock().funds}));
  fail=true;
  assert.throws(()=>claim(),/full/);
  assert.equal(stock().sealed,0);
  fail=false;
  assert(claim());
  assert(!claim());
  reload();
  assert.equal(stock().sealed,1);
  assert(!stock().legacyPromo);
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
  assert(!claim());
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
  assert(!claim());
  assert(t.sellCards(quote(foilKey)));
  reload();
  assert.equal(stock().counts.size,1);
  assert.equal(stock().counts.get(promo.id).copies,1);
  assert.equal(t.readBinder(stock().counts).slots.get(0),key);
  assert(!claim());
  assert.equal(ctx.state.poe2Cards.packMisses,5);
  // One claimed from the shop before the pack was retired stays, opened or
  // sealed, and marks its Double Resin as Legacy.
  delete ctx.state.poe2Cards.packs.find(row=>row.uniqueBox.purchase?.type===gift.id).uniqueBox.purchase.gift;
  assert(stock().legacyPromo);
  assert.equal(stock().counts.get(promo.id).copies,1);
  assert(!claim());
  ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[],poe2Cards:{packs:[{at:1,uniqueBox:{seed:9,purchase:{type:gift.id}}}]}};
  assert(stock().legacyPromo && stock().sealed===1);
  assert(!claim());
  assert.equal(t.collectPack(stock().next)[0].item,promo.id);
  reload();
  assert(stock().legacyPromo && stock().counts.get(promo.id).copies===1);
  ctx.state=prior;
  t.market.exaltedPerDivine=priorRate;
  console.log("PASS 67 Pack code claim, Legacy promo, rollback, protected 1/1, 67 Ex collector value, regular Holofoil, sales and persistence.");
}
// One tile per stack and a separate lock per copy, even at identical times.
{
  const profile=ctx.state;
  const rows=["mirror","currency","currency"].map((type,seed)=>({at:1,uniqueBox:{seed,purchase:{type}}}));
  ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:rows}};
  const shelf=()=>{
    const entries=t.stashEntries(stock());
    return t.stashTiles(entries,entries[0]);
  };
  const choices=shelf();
  const fan=t.pileWrappers({queue:new Map([["standard",{count:40}],["currency",{count:4}]]),held:new Map([["mirror",{count:1}]])});
  assert.equal(fan.length,9);
  assert.equal(fan.at(-1),"mirror");
  assert(fan.includes("standard") && fan.includes("currency"));
  assert.deepEqual([...choices.matchAll(/data-pack="([^"]+)"/g)].map(m=>m[1]),["currency","currency","mirror"]);
  assert(choices.includes("Preview Currency Pack #02"));
  assert.doesNotMatch(choices,/\bBuy\b|data-product|data-cost/);
  const stacks=t.stashStacks(t.stashEntries(stock()));
  const grouped=t.stashTiles([...stacks.values()].map(items=>items[0]),null,stacks);
  assert.equal(stacks.get("currency").length,2);
  assert.equal(grouped.match(/<article /g).length,2);
  assert.equal(grouped.match(/data-hold=/g).length,1);
  assert.match(grouped,/View stack of 2 Currency Packs, 0 locked/);
  assert.equal(grouped.match(/data-inspect-owned/g).length,2);
  assert.equal(grouped.match(/data-view-stack/g).length,1);
  const tileText=html=>html.replace(/<[^>]*>/g,"").trim();
  assert.match(tileText(choices),/Currency Pack #02/);
  assert.match(tileText(grouped),/Currency Pack×2/);
  assert.doesNotMatch(grouped+choices,/uv-product-art|uv-shelf-art/);
  const repeat={product:t.currencyPack,sealed:rows[1].uniqueBox};
  assert.equal(t.nextPack(repeat,stock())?.id,"currency");
  assert.equal(t.nextPack({product:t.packs[0]},stock())?.id,undefined);
  const carton={receipt:{},stage:"open",next:{purchase:{type:"booster",inside:"currency"}}};
  const mixed={queue:new Map([...stock().queue,["booster",{carton,next:carton.next}]]),cartons:[carton]};
  assert.equal(t.nextPack(repeat,mixed)?.id,"currency");
  const inBox={...repeat,receipt:carton.receipt,sealed:carton.next};
  assert.equal(t.nextPack(inBox,mixed).receipt,carton.receipt);
  assert.equal(t.nextPack(inBox,mixed).packet,undefined,"Next pack returns to the box without taking one");
  carton.receipt.locked=true;
  assert.equal(t.nextPack(inBox,mixed),undefined);
  mixed.queue.delete("currency");
  assert.equal(t.nextPack(inBox,mixed),undefined);
  delete carton.receipt.locked;
  assert.equal(t.nextPack(repeat,mixed)?.id,"booster");
  carton.stage="wrapped";
  assert.equal(t.nextPack(repeat,mixed),undefined);
  carton.stage="open";carton.next.purchase.inside="eclipse";
  assert.equal(t.nextPack(repeat,mixed),undefined);
  const other={receipt:{},stage:"open",next:{purchase:{type:"booster",inside:"currency"}}};
  mixed.cartons.push(other);
  assert.equal(t.nextPack(inBox,mixed).receipt,carton.receipt,"Stay with this box even when a different type is exposed");
  assert.equal(t.nextPack(repeat,mixed).receipt,other.receipt);
  other.receipt.locked=true;
  mixed.cartons.shift();
  assert.equal(t.nextPack(inBox,mixed),undefined);
  assert.equal(stock().sealed,3);
  rows.push({at:2,uniqueBox:{seed:112}});
  assert(shelf().includes("Standard Pack"));
  assert.equal(stock().sealed,4);
  const prior=stock(),sealed=prior.queue.get("currency").next;
  const second=prior.loosePacks.find(b=>b!==sealed && t.packFor(b)===t.currencyPack);
  assert(!t.holdPack("mirror",true,second));
  assert(t.holdPack("currency",true,second));
  assert(!sealed.locked && second.locked && stock().queue.get("currency").next===sealed);
  assert(t.holdPack("currency",false,second));
  fail=true;
  assert.throws(()=>t.holdPack("currency",true),/full/);
  fail=false;
  assert(!Object.hasOwn(sealed,"locked"));
  assert(t.holdPack("currency",true));
  assert(!t.collectPack(sealed,prior));
  assert.equal(stock().queue.get("currency").count,1);
  assert.notEqual(stock().queue.get("currency").next,sealed);
  assert(t.holdPack("currency",true));
  assert(t.holdPack("standard",true));
  assert(t.holdPack("mirror",true));
  reload();
  assert.equal(stock().held.get("currency").count,2);
  assert.equal(stock().sealed,4);
  assert.equal(stock().queue.size,0);
  assert.equal(stock().next,undefined);
  assert.equal(t.nextPack(repeat,stock())?.id,undefined);
  assert(shelf().includes("Unlock"));
  assert(!t.holdPack("currency",false,second));
  assert(t.holdPack("currency",false));
  assert.equal(stock().held.get("currency").count,1);
  assert.equal(t.nextPack(repeat,stock())?.id,"currency");
  assert.equal(stock().next.seed,sealed.seed);
  assert.equal(stock().sealed,4);
  ctx.state=profile;
}
const regular=t.packs.slice(0,3);
const currencyRows=()=>Array.from(t.currencies.values(),(item,i)=>({
  name:item.name,divine:item.art==="mirror"?575:item.art==="hinekoras-lock"?179:(i+1)/70
}));
// The front and the printed odds must stay in sync with sealed packs and cards.
assert.deepEqual(Array.from(t.packs,p=>p.orb),[undefined,"exalted","divine","chaos","mirror",undefined,undefined]);
assert.equal(t.chanceText(.0999974),"10%");
assert.equal(t.chanceText(.399948),"39.99%");
assert.equal(t.chanceText(.0000026),"≈1 in 384,615");
assert.equal(t.ratePercent(.00000234),"0.000234%");
assert.equal(t.ratePercent(1/12006),"0.00833%");
assert.equal(t.ratePercent(1/114457),"0.000874%");
assert.equal(t.ratePercent(0),"0%");
assert.equal(t.ratePercent(1),"100%");
assert.equal(t.ratePercent(1e-14),"<0.000001%");
assert.equal(t.ratePercent(.9999999),">99.99%");
assert.equal(t.chanceText(.9999999),">99.99%");
assert.equal(t.chanceText(0),"0%");
assert.equal(t.pct(3,0),"—");
assert.equal(t.pct(14,150000),"≈1 in 10,714");
const wrapperOdds=[["90%","10%","≈1/427,350"],["50%","50%","≈1/23,742"],["0%","100%","≈1/9,497"]];
for(const [i,pack] of regular.entries()){
  const svg=decodeURIComponent(t.foilPlate(pack));
  assert(svg.includes(pack.name.toUpperCase()) && svg.includes("1ST EDITION") && svg.includes("2026"));
  assert(svg.includes(">11</tspan> CARDS"));
  const back=svg.slice(svg.indexOf('id="back-etch"'));
  assert(back.includes(">1 currency card</text>") && back.includes(">10 item cards</text>"));
  assert(back.includes(["Items 1–9 are Standard.","Items 1–7 · Best of 2","All 10 best of 3 · 2 foils"][i]) && !back.includes("<rect"));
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
const buyQuoted=id=>t.buyPack(id,quotePack(id));
// The sale fixtures below use 100 Ex per Divine.
const remainingDiv=1000-4-2-1;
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
assert(odds.divine<=1/200 && odds.mirror===.8/100000);
for(const d of [50,125,242]){
  const rates={divine:d*SCALE,mirror:900*d*SCALE};
  const bonus=currencyOdds(rates);
  const before=1/Math.max(100000,Math.ceil(2*rates.mirror/SCALE),Math.ceil(500/bonus.divine));
  assert(Math.abs(bonus.mirror/before-.8)<1e-12);
  assert(Math.abs(Object.values(bonus).reduce((a,b)=>a+b,0)-1)<1e-12);
}
assert.equal(currencyRates().divine,undefined);
// Formatting never changes the wallet, even when Max spends the final tick.
assert.equal(t.numberText(28.17166528,"balance"),"28.17");
assert.equal(t.numberText(.89999999,"balance"),"0.89");
ctx.loadPoe2Script=()=>new Promise(()=>{});
assert.match(t.payout({exalted:83365900000}),/>833\.65 Ex</);
delete ctx.loadPoe2Script;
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
  // Changing only the bonus pool cannot change an item or its finish.
  const itemChances=[];
  assert.deepEqual(t.packCards(seed,t.packs[0],itemChances,{mirror:1}),revealed);
  assert.deepEqual(itemChances.slice(1),chances.slice(1));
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
  assert.equal(quotePack("standard").cost,100*SCALE);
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
// Fixed prices still work offline. Only the quoted unit can pay for an order.
const beforeCover=JSON.stringify(ctx.state);
delete ctx.prices;
assert.deepEqual(Array.from(t.offers,p=>quotePack(p.id).cost),[100,2,4,2,100,185,13].map(n=>n*SCALE));
assert.equal(quotePack("celestial").needed,SCALE);
assert(!t.buyPack("celestial",quotePack("standard")));
assert(!t.buyPack("celestial",quotePack("celestial")));
assert.equal(quotePack("standard").needed,95*SCALE);
assert(!t.buyPack("standard",quotePack("standard")));
ctx.state.logs.unshift({at:3,uniqueBox:{seed:351,item:"Blackbraid",sale:{exalts:285}}});
const direct=paymentFor(t.packs[0],stock(),2);
assert.equal(direct.unit,"exalted");
assert.equal(direct.cost,285*SCALE);
assert.equal(paymentFor(t.packs[0],stock(),3).cost,470*SCALE);
assert.equal(paymentFor(t.packs[0],stock(),99).cost,(100+98*185)*SCALE);
assert.equal(paymentFor(t.packs[0],stock(),999).cost,(100+998*185)*SCALE);
assert.equal(paymentFor(t.packs[0],stock(),1000),undefined);
assert(!t.buyPack("standard",{...direct,unit:"divine"}));
assert(!t.buyPack("standard",{...direct,cost:SCALE}));
fail=true;assert.throws(()=>t.buyPack("standard",direct),/full/);fail=false;
assert.equal(stock().balance,290);
assert.equal(quotePack("standard").cost,100*SCALE);
assert(t.buyPack("standard",direct));
assert(!t.buyPack("standard",direct));
reload();ctx.prices=market(120.7);
assert.equal(stock().funds.divine,SCALE);
assert.equal(stock().balance,5);
const paidPack=ctx.state.poe2Cards.packs[0].uniqueBox.purchase;
assert.equal(paidPack.unit,"exalted");
assert.equal(paidPack.cost,285*SCALE);
assert.equal(quotePack("standard").cost,185*SCALE);
assert.equal(paymentFor(t.packs[0],stock(),2).cost,370*SCALE);
assert.equal(t.collectPack(stock().next).length,11);
assert.equal(t.collectPack(stock().next).length,11);
assert.equal(stock().funds.divine,SCALE);
assert.equal(stock().balance,5);
assert.equal(quotePack("standard").cost,185*SCALE);
// Paid receipts survive opening. Free packs, spin prizes and boxes do not use the deal.
{
  const day=new Date(2026,2,8),midnight=new Date(2026,2,9);
  ctx.state={activeGame:"poe2",logs:[]};
  const log=(at,purchase)=>({at:+at,uniqueBox:{seed:111,purchase}});
  const receipts=[{uniqueBox:{seed:112,item:"Blackbraid",sale:{exalts:1500,divines:50}}},
    log(day),log(day,{type:"standard"}),log(day,{type:"standard",spinDay:+day}),
    log(day,{type:"booster",inside:"standard",cost:13*SCALE,unit:"divine"})];
  const cost=at=>paymentFor(t.packs[0],t.inventory(receipts,+at)).cost;
  assert.equal(cost(day),100*SCALE);
  receipts.push(log(+midnight-1,{...paidPack,dealDay:undefined}));
  assert.equal(cost(+midnight-1),185*SCALE);
  assert.equal(cost(midnight),100*SCALE);
  assert.equal(t.inventory(receipts,+midnight).funds.exalted,(1500-285)*SCALE);
}
ctx.state=JSON.parse(beforeCover);
const single=(u,n=SCALE)=>({funds:{exalted:0,chaos:0,divine:0,mirror:0,[u]:n}});
// Max is the biggest order the wallet can pay for, and never below one or above 999.
for(const product of t.offers.filter(p=>p.id!=="booster"))
  for(const have of [0,1,99.9,100,184,185,284.9,285,470,1000,18229.9,18230,184729.9,184730,500000]){
    const wallet=single(product.unit,Math.round(have*SCALE));
    let best=1;
    for(let n=1;n<=999;n++)if(paymentFor(product,wallet,n).needed===0)best=n;
    assert.equal(t.mostPacks(product,wallet),best,product.id+" with "+have);
  }
// Without a rate, a different currency cannot pay. Verify every product
// and unit, including the two Mirror-series currencies and the weekly box.
{
  const had=ctx.prices;delete ctx.prices;
  for(const product of t.offers)for(const unit of t.units)if(unit!==product.unit){
    const payment=paymentFor(product,single(unit,500*SCALE));
    assert.equal(payment.needed,payment.cost);
  }
  ctx.prices=had;
}
assert.equal(paymentFor(t.packs[0],single("exalted",100*SCALE-1)).needed,1);
// With a rate, Ex and Div stand in for each other. Nothing else does.
{
  const kept=JSON.stringify(ctx.state),had=ctx.prices;
  ctx.prices=market();const rate=currencyRates().divine,worth=(funds,plus=0)=>(funds.exalted||0)+(funds.divine||0)/SCALE*rate+plus;
  assert(rate>0);
  for(const product of t.offers)for(const unit of t.units)for(const have of [.4,1,37,500]){
    const wallet=single(unit,Math.round(have*SCALE)),bill=paymentFor(product,wallet),{debits,change}=bill;
    if(unit===product.unit)continue;
    if(!["exalted","divine"].includes(unit)){assert.equal(bill.needed,bill.cost,product.id+" "+unit);continue;}
    const enough=worth(wallet.funds)>=worth({[product.unit]:bill.cost});
    assert.equal(!bill.needed,enough,product.id+" with "+have+" "+unit);assert.equal(!!debits,enough);
    if(!debits)continue;
    assert(Object.entries(debits).every(([u,n])=>n>=0 && n<=wallet.funds[u]) && change>=0);
    const paid=worth(debits,-change),cost=worth({[product.unit]:bill.cost});
    assert(paid>=cost-1e-3 && paid-cost<=rate/SCALE+1,product.id+" pays its price, no less and no more");
  }
  // Max counts both, and never offers more than the wallet can pay for.
  for(const product of t.offers.filter(p=>p.id!=="booster"))for(const [exalted,divine] of [[0,3],[90,1],[1500,2],[400,0]]){
    const wallet={funds:{exalted:exalted*SCALE,chaos:0,divine:divine*SCALE,mirror:0}};let best=1;
    for(let n=1;n<=999;n++)if(paymentFor(product,wallet,n).needed===0)best=n;
    assert.equal(t.mostPacks(product,wallet),best,product.id+" with both");
  }
  // Bought, saved, read again: exactly the price is gone, and it can't be bought twice.
  ctx.state={activeGame:"poe2",logs:[{at:1,uniqueBox:{seed:9,item:"Blackbraid",sale:{exalts:40,divines:3}}}]};
  const before={...stock().funds},bill=quotePack("standard");
  assert(bill.needed===0 && bill.debits.divine===SCALE && bill.debits.exalted===40*SCALE);
  assert(!t.buyPack("standard",{...bill,change:bill.change+1}),"Change is checked again");
  assert(!t.buyPack("standard",{...bill,debits:{...bill.debits,divine:1}}));
  assert(t.buyPack("standard",bill));reload();
  assert.equal(stock().funds.divine,before.divine-SCALE);assert.equal(stock().funds.exalted,rate-(bill.cost-before.exalted));
  assert(!t.buyPack("standard",bill));assert.equal(stock().sealed,1);
  // A rate that moved in between means looking again, not another amount.
  const old=quotePack("standard");ctx.state.logs[0].uniqueBox.sale={exalts:0,divines:4};
  assert(!t.buyPack("standard",old));
  ctx.prices=had;ctx.state=JSON.parse(kept);
}
for(const product of t.offers){
  const paid=single(product.unit,500*SCALE);
  paid.funds.vaal=-SCALE;
  assert.equal(paymentFor(product,paid).needed,0);
  paid.funds[product.unit]=-SCALE;
  const bill=paymentFor(product,paid);
  assert.equal(bill.needed,bill.cost+SCALE);
  paid.funds[product.unit]=NaN;
  assert(!paymentFor(product,paid));
}
ctx.prices=market();
assert(!swap("divine","exalted",25000000));
ctx.state.poe2Cards.exchanges.unshift({from:"divine",to:"exalted",debit:SCALE/4,credit:25*SCALE,at:Date.now()});
const beforeSplit=JSON.stringify(ctx.state);
const split=quotePack("standard");
// Less than a whole Divine Orb covers the rest exactly, without change.
assert.deepEqual([split.needed,split.debits.exalted,split.debits.divine,split.change],[0,30*SCALE,.7*SCALE,0]);
{
  const had=ctx.prices;delete ctx.prices;
  const short=quotePack("standard");assert.equal(short.needed,70*SCALE);
  assert(!t.buyPack("standard",short));assert(!t.buyPack("standard",{...short,needed:0}));assert(!t.buyPack("standard",split),"No rate, no conversion");
  ctx.prices=had;
}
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
// Reversed bonus sale leaves a real Mirror deficit. It cannot pay for
// anything, but must not prevent spending independently earned Ex or Div.
{
  const prior=JSON.stringify(ctx.state),previousSave=saved;
  ctx.state.logs.unshift({at:105,uniqueBox:{seed:364,item:"Blackbraid",sale:{divines:6,exaltedTicks:100*SCALE}}});
  const standard=quotePack("standard");
  assert.equal(standard?.needed,0,"unrelated shortfall must not block Standard checkout");
  const oldExalt=quotePack("celestial");
  assert(t.buyPack("standard",standard));
  assert(!t.buyPack("celestial",oldExalt),"all balances still participate in stale quote checks");
  assert(buyQuoted("celestial"));
  assert(buyQuoted("eclipse"));
  reload();
  assert.equal(stock().funds.mirror,-mirrorDebit);
  assert.equal(stock().funds.divine,0);
  assert.equal(stock().funds.exalted,oldChange);
  assert(!buyQuoted("eclipse"));
  ctx.state=JSON.parse(prior);saved=previousSave;
}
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
// Real save path under WebView storage pressure. A single bulk sale can add
// thousands of characters, even when the previous clock save still fit.
{
  const original=ctx.state, mockSave=ctx.save, priorPrices=ctx.prices;
  const keys=take(cards,"STORAGE_KEY","PRICE_CACHE_KEY","BOSS_PRICE_CACHE_KEY","ICON_CACHE_KEY","CARD_LEDGER_KEY");
  const saving=take(cards,"cardAloneAt","save","storeCards")+
    cards.slice(cards.indexOf("const CARD_NUMBER_KEY"),cards.indexOf("const ninjaWait"));
  const [profile,backup,primary,icons]=vm.runInContext(
    "(()=>{"+keys+"return [CARD_LEDGER_KEY,BOSS_PRICE_CACHE_KEY,PRICE_CACHE_KEY,ICON_CACHE_KEY]})()",ctx);
  const feed="sse-poe2-card-feed-v1";
  delete ctx.prices;t.syncMarket();
  const others=[...t.pool.values()].filter(x=>x!==item && t.offerFor(x,0).ticks).slice(0,9);
  const packs=Array.from({length:94},(_,i)=>box("standard",i+1));
  for(let i=0;i<12;i++){
    packs[i].uniqueBox.extraCards=Array.from({length:9},(_,j)=>box("standard",1000+i*10+j).uniqueBox);
    packs[i].uniqueBox.bonus={seed:i+1,item:i<9?"currency-chaos":"currency-divine",finish:"standard",foil:false};
  }
  const cart=new Map([["Temporalis/standard",201],["currency-chaos/standard",8],["currency-divine/standard",2]]);
  for(const other of others){
    for(const finish of ["standard","holo"]){
      const pack=box(finish,packs.length+1);
      pack.uniqueBox.item=other.id;packs.push(pack);
    }
    cart.set(other.id+"/standard",1);
  }
  const initial=JSON.stringify({sseCardBackup:1,poe2Cards:{packs,slots:{0:"Temporalis/standard"}}});
  const files=new Map([[profile,initial],[primary,"prices"],[icons,"icons"],[feed,"feed"],["poe2-exile-ledger-v1","SSE"]]);
  let limit=0,writes=0;
  ctx.localStorage={
    getItem:key=>files.get(key)??null,removeItem:key=>files.delete(key),
    setItem(key,value){
      assert.equal(key,profile);
      if(value.length+(files.get(backup)?.length||0)>limit)throw Object.assign(Error("full"),{name:"QuotaExceededError"});
      writes++;files.set(key,value);
    }
  };
  const useSave=()=>vm.runInContext("(()=>{"+keys+saving+"return save;})()",ctx);
  const readBack=()=>{ctx.state={activeGame:"poe2",logs:[],poe2CardsEnabled:true,poe2Cards:JSON.parse(files.get(profile)).poe2Cards};return stock();};
  ctx.save=useSave();
  readBack();
  const sale=t.quoteSale(cart,stock(),"stash");
  assert.equal(sale.quantity,220);assert.equal(sale.last,9);
  files.set(backup,"x".repeat(30000));limit=initial.length+30000;
  assert(t.sellCards(sale));
  const sold=readBack();
  assert.equal(writes,1);assert(!files.has(backup));assert.equal(files.get("poe2-exile-ledger-v1"),"SSE");
  assert.deepEqual({...sold.funds},{...sale.credits});
  assert.equal(sold.counts.get(item.id).copies,1);
  for(const x of others)assert.equal(sold.counts.get(x.id).byFinish[1].length,1);
  assert(!t.sellCards(sale));
  ctx.prices=market();ctx.save=useSave();
  const sweep=["divine","chaos"].map(u=>t.quoteAll(u,"exalted",sold));
  files.set(backup,"x".repeat(30000));limit=files.get(profile).length+30000;
  assert(commitExchange(sweep));
  const exchanged=readBack();
  assert.equal(exchanged.funds.exalted,sold.funds.exalted+sweep[0].credit+sweep[1].credit);
  assert.equal(exchanged.funds.divine,0);assert.equal(exchanged.funds.chaos,0);
  assert(!commitExchange(sweep));assert.equal(writes,2);
  assert(!files.has(backup));assert.equal(files.get(primary),"prices");assert.equal(files.get(icons),"icons");
  const reverse=t.quoteAll("exalted","divine",exchanged);
  limit=0;
  assert.throws(()=>commitExchange(reverse),{name:"QuotaExceededError"});
  assert.deepEqual({...stock().funds},{...exchanged.funds});
  assert.equal(files.get(feed),"feed");assert.equal(writes,2);
  assert.deepEqual({...readBack().funds},{...exchanged.funds});
  ctx.state=original;ctx.save=mockSave;ctx.prices=priorPrices;delete ctx.localStorage;t.syncMarket();
}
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
  // Two Divine Orbs could be paid in Exalted Orbs now. A quote takes nothing.
  assert.deepEqual({...quotePack("celestial").debits},{divine:0,exalted:200*SCALE});
  assert.equal(stock().balance,215.66);
  assert(commitExchange(swap("exalted","divine",100*SCALE)));
  assert(buyQuoted("standard"));reload();
  assert.equal(stock().funds.divine,SCALE);
  assert.equal(stock().balance,15.66);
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
    assert.equal(rows.reduce((n,b)=>n+b.count*Math.round(b.weight*100),0)/100,total);
    assert.equal(rows.reduce((n,b)=>n+b.count,0),items.size);
    assert(brackets.ranges.every((b,i,a)=>i===0 || ((b.min>a[i-1].min || b.above && b.min===a[i-1].min) && b.weight<a[i-1].weight)));
  };
  for(const [ex,w] of [[.99,480],[1,420],[1.24,420],[1.25,400],[1.5,380],[1.75,360],[1.99,360],
    [2,340],[3,320],[4,300],[5,280],[7.5,255],[10,230],[15,205],[20,180],[25,150],[50,130],[75,115],[100,100],[153.39,100]])
    checkPrice(ex/153.4,153.4,ex<=20?w*101/100:w);
  checkPrice(20.01/153.4,153.4,180);
  for(const [d,w] of [[1,90],[1.49,90],[1.5,80],[2,70],[2.5,62],[3,55],[3.5,49],[4,44],[4.5,39],[4.99,39],[5,34],[7.5,28],[10,23],[15,18],[20,14],[30,10],[50,7],[100,5],[200,3],[500,1]])
    checkPrice(d,153.4,d>=2?w*99/100:w);
  checkPrice(.999,75,130);
  checkPrice(1,75,90);
  checkPrice(.5,0,140);
  checkPrice(.99,1,484.8);
  checkPrice(1,1,90.9);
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
  for(const n of [0,-1,1.5,NaN,Infinity,1000,1e9,"2"])assert.equal(order(t.packs[2],n),undefined);
  const three=order(t.packs[2],3);
  assert.equal(three.cost,12*SCALE);
  assert(!t.buyPack("eclipse",{...three,quantity:4}));
  assert(!t.buyPack("eclipse",order(t.packs[2],17)));
  const stateBefore=JSON.stringify(ctx.state);
  fail=true;assert.throws(()=>t.buyPack("eclipse",three),/full/);fail=false;
  assert.equal(JSON.stringify(ctx.state),stateBefore);
  assert(t.buyPack("eclipse",three));reload();
  assert.equal(stock().queue.get("eclipse").count,3);
  assert.equal(stock().funds.divine,53*SCALE);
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
  const cartons=stock().cartons;
  assert.equal(cartons.length,2);
  const boxes=t.stashStacks(t.stashEntries(stock())).get("booster");
  assert.equal(boxes.length,2);
  assert.notEqual(boxes[0].receipt,boxes[1].receipt);
  assert(t.holdPack("booster",true,cartons[1].receipt));
  assert.equal(stock().queue.get("booster").count,18);
  assert.equal(stock().held.get("booster").count,18);
  assert(!t.advanceCarton(cartons[1].next,"wrapped"));
  assert(!t.collectPack(cartons[1].next));
  reload();
  assert.equal(stock().cartons[1].receipt.locked,true);
  assert(!t.holdPack("booster",false,cartons[1].receipt));
  assert(t.holdPack("booster",false,stock().cartons[1].receipt));
  assert.equal(stock().funds.divine,23*SCALE);
  assert.equal(stock().funds.exalted,7995000000);
  for(let i=0;i<2;i++){
    const next=()=>stock().queue.get("booster");
    assert.equal(next().carton.stage,"wrapped");
    assert(t.advanceCarton(next().next,"wrapped"));
    assert(t.advanceCarton(next().next,"bare"));
    for(let n=18;n>0;n--){
      if(n===15){
        const savedCarton=next().carton;
        assert(t.holdPack("booster",true,savedCarton.receipt));
        assert(!t.collectPack(savedCarton.next));
        assert(t.holdPack("booster",false,savedCarton.receipt));
      }
      assert.equal(next().carton.remaining,n);
      assert.equal(t.packFor(next().next).id,"standard");
      assert.equal(t.collectPack(next().next).length,11);
    }
    reload();
    assert.equal(stock().funds.divine,23*SCALE);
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
assert.equal(buyQuoted("standard"),false);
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
ctx.state.poe2Cards.sleeveFits[gold]="perfect-loader";
ctx.state.poe2Cards.sleeveLoaders={[gold]:"prism"};
const layered=quote(gold);
assert.equal(layered.lines[0].loader,"prism");
delete ctx.state.poe2Cards.sleeveLoaders[gold];
assert.equal(t.sellCards(layered),false);
ctx.state.poe2Cards.sleeveFits[gold]="penny";
assert.equal(t.sellCards(final),false);
ctx.state.poe2Cards.sleeveFits[gold]="loader";
const before=JSON.stringify(ctx.state);
fail=true;
assert.throws(()=>t.sellCards(final),/full/);
assert.throws(()=>buyQuoted("eclipse"),/full/);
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
assert(buyQuoted("celestial"));
assert(quotePack("standard").debits.divine>0,"Divine Orbs would pay for it");
assert(commitExchange(swap("divine","exalted")));
assert(buyQuoted("standard"));
reload();
assert.equal(stock().sealed,3);
assert.equal(stock().funds.divine,remainingDiv*SCALE);
assert.equal(ctx.state.logs.length,0);
assert.equal(stock().queue.size,3);
{
  // Two copies with the same seed are still distinct. Only the picker can
  // request the later receipt, and even that request cannot bypass its lock.
  const original=saved,first=stock().queue.get("standard").next;
  const picked={seed:first.seed,purchase:{type:"standard"}};
  ctx.state.poe2Cards.packs.unshift({at:Date.now()+1,uniqueBox:picked});
  assert(!t.collectPack(picked));
  assert(!t.collectPack(picked,stock(),[],first));
  const before=stock();
  assert(t.holdPack("standard",true,picked));
  assert(!t.collectPack(picked,before,[],picked));
  assert(t.holdPack("standard",false,picked));
  assert.equal(t.collectPack(picked,stock(),[],picked).length,11);
  assert.equal(stock().queue.get("standard").next,first);
  assert(!t.collectPack(picked,before,[],picked));
  saved=original;reload();
}
const sealed=stock().queue.get("eclipse").next;
assert.equal(t.packFor(stock().queue.get("standard").next).name,"Standard Pack");
assert.equal(t.packFor(sealed).name,"Divine Pack");
assert.equal(t.packFor(stock().queue.get("celestial").next).name,"Exalt Pack");
fail=true;assert.throws(()=>t.collectPack(sealed),/full/);fail=false;
assert.equal(stock().queue.get("eclipse").next,sealed);
const result=t.collectPack(sealed);
assert.equal(result.length,11);
assert.equal(result.at(-1).foil,true);
assert.equal(result[9].finish,"holo");
assert.equal(result.filter(c=>c.foil).length,2);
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
assert.equal(crate.cost,13*SCALE);
assert.equal(crate.needed,0);
assert.equal(t.booster.size,18);
assert.equal(t.boxSavings(),21.9);
assert.equal(t.boxSavings({exalted:SCALE,divine:157.2*SCALE}),12.11);
assert.equal(t.boxSavings({exalted:SCALE,divine:157.2*SCALE},{standardBought:true}),12.65);
assert.equal(t.boxSavings({exalted:SCALE,divine:600*SCALE}),0);
assert.equal(t.boxSavings({exalted:SCALE}),undefined);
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
assert.equal(stock().funds.divine,budget-13*SCALE);
assert.equal(quotePack("standard").cost,100*SCALE);
assert(!t.buyPack("booster",quotePack("booster")));
assert.equal(quotePack("booster"),undefined);
const reset=stock().boxReset;
assert.equal(reset,t.nextMonday(ctx.state.poe2Cards.packs[0].at));
const cartonBatch=()=>stock().queue.get("booster");
// A gift is a whole box, even if this week's shop box is already in the stash.
{
  const paid=saved;
  const before=stock().funds.divine;
  assert(t.redeemReward("BOOSTERBOX"));reload();
  assert.equal(stock().cartons.length,2);
  assert.equal(stock().boxReset,reset);
  assert.equal(quotePack("booster"),undefined);
  assert.equal(stock().funds.divine,before);
  assert.deepEqual(stock().cartons[0].contents,stock().cartons[1].contents);
  assert(t.holdPack("booster",true,stock().cartons[0].receipt));
  assert.equal(stock().held.get("booster").count,18);
  assert.equal(cartonBatch().count,18);
  assert.equal(t.refundOffers(stock()).length,0);

  ctx.state={activeGame:"poe1",logs:[]};
  assert(!t.redeemReward("BOOSTERBOX"));
  ctx.state.activeGame="poe2";
  assert(!t.redeemReward("BOOSTERBOX1"));
  fail=true;assert.throws(()=>t.redeemReward("BOOSTERBOX"),/full/);fail=false;
  assert.equal(ctx.state.poe2Cards,undefined);
  ctx.crypto.getRandomValues=a=>{a[0]=++counter;return a;};
  assert(t.redeemReward("  BoosterBox "));reload();
  ctx.crypto.getRandomValues=random;
  assert(!t.redeemReward("boosterbox"));
  assert.equal(stock().sealed,18);
  assert.equal(stock().loosePacks.length,0);
  assert.equal(stock().cartons.length,1);
  assert.equal(cartonBatch().carton.stage,"wrapped");
  assert.equal(new Set(cartonBatch().carton.packets.map(p=>p.seed)).size,18);
  assert.equal(stock().boxReset,0);
  assert.equal(quotePack("booster").cost,13*SCALE);
  assert.equal(t.refundOffers(stock()).length,0);
  assert(t.advanceCarton(cartonBatch().next,"wrapped"));
  assert(t.advanceCarton(cartonBatch().next,"bare"));
  for(let n=18;n>0;n--)assert.equal(t.collectPack(cartonBatch().next).length,11);
  reload();
  assert(!t.redeemReward("BOOSTERBOX"));
  assert.equal(stock().sealed,0);
  assert.equal(stock().boxReset,0);
  assert(Object.values(stock().funds).every(v=>v===0));
  assert(t.redeemReward("TYBT"));
  saved=paid;reload();
  console.log("PASS BOOSTERBOX grants one sealed box, preserves weekly purchases and rejects repeat claims.");
}
assert.equal(cartonBatch().carton.stage,"wrapped");
assert(!t.advanceCarton(cartonBatch().next,"bare"));
fail=true;assert.throws(()=>t.advanceCarton(cartonBatch().next,"wrapped"),/full/);fail=false;
assert.equal(cartonBatch().carton.stage,"wrapped");
assert(t.advanceCarton(cartonBatch().next,"wrapped"));reload();
assert.equal(cartonBatch().carton.stage,"bare");
assert(!t.advanceCarton(cartonBatch().next,"wrapped"));
assert(t.advanceCarton(cartonBatch().next,"bare"));reload();
assert.equal(cartonBatch().carton.stage,"open");
assert.equal(stock().sealed,18);assert.equal(stock().funds.divine,budget-13*SCALE);
// Both front packs may be picked, but a buried pack cannot be taken.
{
  const original=JSON.stringify(ctx.state);
  const packets=cartonBatch().carton.packets;
  assert(!t.collectPack(packets[14],undefined,[],packets[14]));
  assert.equal(t.collectPack(packets[16],undefined,[],packets[16]).length,11);
  reload();
  const current=cartonBatch().carton;
  assert.equal(current.remaining,17);
  assert.equal(current.packets[16],undefined);
  assert.equal(current.packets[17].seed,packets[17].seed);
  assert.equal(t.collectPack(current.packets[14],undefined,[],current.packets[14]).length,11);
  assert.equal(stock().sealed,16);
  ctx.state=JSON.parse(original);ctx.save();
}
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
  if(remaining===17)assert.equal(pulls.filter(c=>c.foil).length,2);
  assert.deepEqual(pulls.slice(1).map(c=>[c.item,c.finish]),t.packCards(packSeed,expected).map(c=>[c.item,c.finish]));
  assert.equal(pulls.filter(c=>t.currencies.has(c.item)).length,remaining===1?11:1);
  assert.equal(t.collectPack(batch.next),undefined);
  // Existing partly opened boxes have no wrapper marker.
  if(remaining===18){delete batch.carton.receipt.carton;ctx.save();}
  reload();
  assert.equal(stock().sealed,remaining-1);
  assert.equal(stock().funds.divine,budget-13*SCALE);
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

// Special tickets in each final roll. All other foils pay out as Holofoils.
const exclusive=t.specialOnly;
delete ctx.prices;
for(const [winner,seed] of [425635000,2077910000,4121025000].entries()){
 for(const [index,product] of regular.entries()){
   const chances=[];
   const last=t.packCards(seed,product,chances).at(-1);
   if(index===winner)assert(Math.abs(chances[10]-[.9/5000000,.81/250000,.81/100000][index])<1e-15);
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
   assert(batch.slice(0,9).every((c,j)=>!exclusive.includes(c.item) &&
     (index===2 && j===8 ? c.foil && c.finish==="holo" : !c.foil && c.finish==="standard")));
   const last=batch.at(-1);
   histogram[index][last.finish==="gold"?2:last.foil?1:0]++;
 }
}
assert.deepEqual(Array.from(histogram,x=>Array.from(x)),[[9000,999,1],[5000,4999,1],[0,9999,1]]);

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

// A current listing must stay visible and price every finish, even
// if there is a cached or in-flight unidentified dashboard quote.
{
  const gem=t.pool.get("Prism_of_Belief");
  ctx.prices={league,fetchedAt:Date.now(),exaltedPerDivine:100,tables:{
    UniqueJewels:[{name:gem.name,baseType:gem.base,listings:40,divine:7}]}};
  t.syncMarket();
  assert.equal(t.offerFor(gem,0).amount,700);
  ctx.cardTradeQuote=x=>x===gem?{unit:"divine",amount:2,at:Date.now()}:undefined;
  ctx.cardPriceRevision=1;
  assert(t.syncMarket());
  assert.deepEqual([0,1,2].map(rank=>t.offerFor(gem,rank).amount),[700,1400,3500]);
  assert.equal(t.usesTrade(gem),false);
  ctx.cardTradePending=()=>true;
  assert.match(t.cardPriceLine(gem,1),/14 Div/);
  delete ctx.cardTradePending;
  ctx.cardTradeQuote=x=>x===gem?{unit:"exalted",amount:900,at:Date.now()}:undefined;
  ctx.cardPriceRevision++;
  assert(t.syncMarket());
  assert.equal(t.offerFor(gem,0).amount,700);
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
assert(commitExchange(swap("divine","exalted")));
assert(buyQuoted("standard"));
ctx.state.logs=[];
assert.equal(stock().balance,0);assert.equal(stock().funds.divine,-SCALE);
assert(!buyQuoted("standard"));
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
for(const filed of [0,1,2]){
  const standard={count:2,filed,rank:0,hasFoil:true};
  assert.equal(t.saleLimit(standard,"spare"),2-filed);
  assert.equal(t.saleLimit({...standard,rank:1},"spare"),2-Math.max(1,filed));
  assert.equal(t.saleLimit({...standard,hasFoil:false},"spare"),2-Math.max(1,filed));
}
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
  const special=t.reward(212820000,.05,t.packs[0],prior);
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
  assert.deepEqual(Array.from(t.offers,p=>p.id),["standard","celestial","eclipse","currency","mirror","cow","booster"]);
  assert.deepEqual(Array.from(t.market.mirror.items.keys()).sort(),["Blackbraid","Briarpatch","Greentusk","Loreweave"]);
  assert.deepEqual(Array.from(t.market.mirror.specials.keys()).sort(),["Headhunter","Temporalis"]);
  // Enumerate both draws independently. Equal prices keep the first card.
  const normal=t.market,better=normal.bestOfTwo,triple=normal.bestOfThree;
  for(const table of [better,triple]){
    assert.equal(normal.total,table.total);
    assert.equal(normal.specials,table.specials);
    assert.equal(normal.items.size,table.items.size);
    assert(Math.abs([...table.items.values()].reduce((s,r)=>s+r.weight,0)-normal.total)<1e-6);
  }
  for(const [id,row] of normal.items){
    const factor=[...normal.items.values()].reduce((sum,r)=>{
      const a=row.divine||0,b=r.divine||0;
      return sum+r.weight*(a>b?2:a===b?1:0);
    },0)/normal.total;
    assert(Math.abs(better.items.get(id).weight-row.weight*factor)<1e-8);
    // The best of three lies at this price if all three rolls are at or
    // below it, minus the cases where all three are strictly cheaper.
    let cheaper=0,tied=0;
    for(const r of normal.items.values()){
      if((r.divine||0)<(row.divine||0))cheaper+=r.weight;
      else if((r.divine||0)===(row.divine||0))tied+=r.weight;
    }
    const group=((cheaper+tied)/normal.total)**3-(cheaper/normal.total)**3;
    assert(Math.abs(triple.items.get(id).weight/normal.total-group*row.weight/tied)<1e-12);
  }
  assert(better.items.get("Loreweave").weight>normal.items.get("Loreweave").weight);
  assert(triple.items.get("Loreweave").weight>better.items.get("Loreweave").weight);
  const bands=[...normal.brackets.ranges,...normal.brackets.offline].filter(r=>r.count);
  for(const table of [normal,better,triple]){
    const sum=bands.reduce((n,row)=>n+t.rangeChance(row,table),0);
    assert(Math.abs(sum-1)<1e-12);
  }
  assert.equal(t.itemTableFor(t.packs[1],7),better);
  assert.equal(t.itemTableFor(t.packs[1],8),normal);
  assert.equal(t.itemTableFor(t.packs[2],0),normal);
  assert.match(t.rateSummary(t.packs[2]).join(" "),/Best of 3 on all 10 items.*9–10 guaranteed foils/);
  assert.match(t.rateSummary(t.packs[0],stock())[0],/100 Ex.*185 Ex/);
  for(const p of t.packs){
    if(p===t.jesterPack)continue;
    const [,rule,rows]=t.rateSummary(p,stock());
    if(p===t.currencyPack){assert.match(rule,/10–11/);continue;}
    if(p.id==="cow"){
      assert.equal(rows[0][1],"8%");
      assert.equal(rows[1][1],"17.2%");
      assert.match(rule,/92%/);
      assert.match(t.packRateRow(p),/Final item · 8% Vampire/);
      assert.equal(t.packOdds(p)[0][1],"8%");
      assert.match(t.packCaption(p),/8% Vampire foil/);
      assert.match(t.packDescription(p),/One 8% roll per pack/);
      const wrapper=decodeURIComponent(t.foilPlate(p));
      assert.match(wrapper,/>8% PER PACK</);
      assert.match(wrapper,/>8% per pack</);
      continue;
    }
    const eligible=(p===t.mirrorPack?t.market.mirror:t.market).specials.size;
    assert.equal(rows[0][1],t.ratePercent((p.holo+p.special)/100));
    assert.equal(rows[1][1],t.ratePercent(t.finishPercent(p,2,eligible)/100));
    assert.match(rows[1][2],p===t.mirrorPack?/Per item slot/:/Item 10 only/);
  }
  const [,rateMix,boxRates]=t.rateSummary(t.booster,stock());
  assert.match(rateMix,/15 Standard/);
  assert.equal(boxRates[0][2],"Per new box");
  assert.equal(boxRates[0][1],t.ratePercent(1-t.packs.slice(0,3).reduce((n,p,i)=>
    n*(1-t.finishPercent(p,2)/100)**(i?1:15),1)));
  for(const product of [t.packs[1],t.packs[2]]){
    const chances=[];
    for(const seed of [1,2345678900,4294967295]){
      const pulls=t.packCards(seed,product,chances);
      for(const [i,card] of pulls.entries()){
        const source=product===t.packs[2]?triple:i<7?better:normal;
        const finish=i===9?t.finishPercent(product,card.foil?1:0)/100:1;
        assert(Math.abs(chances[i+1]-source.items.get(card.item).weight/source.total*finish)<1e-12);
      }
    }
  }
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
  assert(wrapper.includes(">5</tspan> CARDS") && wrapper.includes(">4 item cards</text>") && wrapper.includes("2 Div+ before foil · No repeats"));
  const mirrorFace=decodeURIComponent(t.foilPlate(mirrorPack,"data:image/webp;base64,A"));
  assert(mirrorFace.includes('fill="url(#deep)"') && mirrorFace.includes('href="data:image/webp;base64,A"'));
  assert(!mirrorFace.includes('mask="url(#behind)"'));
  const specialSeed=4121025000+exclusive.indexOf("Headhunter");
  const chances=[];
  const divine=t.packCards(specialSeed,t.packs[2],chances);
  assert.equal(divine[8].finish,"holo");
  assert.equal(divine[9].finish,"gold");
  assert.equal(divine[9].item,"Headhunter");
  assert(Math.abs(chances[10]-.81/100000)<1e-15);
  const top=t.packCards(specialSeed,mirrorPack,chances);
  assert.equal(top.length,4);
  assert.equal(top.at(-1).item,"Headhunter");
  assert.equal(top.at(-1).finish,"gold");
  assert(Math.abs(chances[4]-.81/100000)<1e-15);
  for(let i=0;i<500;i++){
    const items=t.packCards((i*9073341)>>>0,mirrorPack,chances);
    assert.equal(items.length,4);
    for(const [slot,card] of items.entries()){
      const special=card.finish==="gold";
      assert(card.foil && (special || card.finish==="holo"));
      const pool=t.market.mirror,before=items.slice(0,slot).map(c=>c.item);
      const row=(special?pool.specials:pool.items).get(card.item);
      assert(row.divine>=3);
      // Never the same item twice, and the chance says what was still in there.
      assert(!before.includes(card.item));
      const left=[...pool.items].filter(([id])=>!before.includes(id)).reduce((n,[,r])=>n+r.weight,0),specials=[...pool.specials.keys()].filter(id=>!before.includes(id)).length;
      const probability=special ? .81/100000 : (1-specials*.81/100000)*row.weight/left;
      assert(Math.abs(probability-chances[slot+1])<1e-12);
    }
  }
  ctx.state={activeGame:"poe2",logs:[{uniqueBox:{seed:44,item:"Blackbraid",sale:{divines:205}}}]};
  const twice=paymentFor(mirrorPack,stock(),2);
  assert(t.buyPack("mirror",twice));reload();
  assert.equal(stock().funds.divine,5*SCALE);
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
  assert.equal(stock().loosePacks.length,1);
  assert.equal([...stock().acquired.keys()].filter(c=>!c.sale).length,5);

  // Currency cards have their own one-unit receipts, including both Mirror
  // finishes. The last two of 11 slots keep the better of two rolls.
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
  const weight=u=>(1+rates[u]/rates.divine)**-1.3;
  const before=weight("mirror")/t.units.reduce((n,u)=>n+weight(u),0);
  assert(Math.abs(odds.mirror/before-.8)<1e-12);
  const best=t.bestCurrencyOdds(odds,rates);
  assert(Math.abs(best.mirror-(2*odds.mirror-odds.mirror**2))<1e-12);
  assert(Math.abs(Object.values(best).reduce((a,b)=>a+b,0)-1)<1e-12);
  assert(Math.abs(Object.values(odds).reduce((sum,p)=>sum+p,0)-1)<1e-12);
  for(const u of t.units)for(const v of t.units){
    if(rates[u]>rates[v])assert(odds[u]<odds[v]);
  }
  assert(odds.mirror>0 && odds.mirror<odds[lock.art] && odds[lock.art]<.0001);
  assert(!t.currencyPackOdds({...rates,[lock.art]:0}));
  assert(t.buyPack("currency",paymentFor(currencyPack,stock(),2)));
  reload();
  assert.equal(stock().funds.divine,SCALE);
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
    const id=t.currencies.get(c.item).art;
    const factor=i<9?1:t.units.reduce((s,u)=>s+odds[u]*(rates[u]<rates[id]?2:rates[u]===rates[id]?1:0),0);
    assert(Math.abs(chances[i]-odds[id]*factor)<1e-12);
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
  // Limit new receipts to Exalted and Divine, including bulk transactions.
  for(const to of t.units){
    if(to==="exalted" || to==="divine")continue;
    const other=t.quoteAll("divine",to,stock());
    assert(other && !commitExchange(other),to);
  }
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
console.log("PASS currency chimes, quantities, pull receipts, value-weighted trades, Divine pack prices, Exalt and Divine checkout after manual exchange, offline and historical purchases, 34 currency cards, Mirror foil series, weekly box reset, exchange rates, payments, rollback, SSE shop prices, fallbacks, stale quotes, batch and last-copy sales, sleeves, persistence, undo, isolation, purchase rollback and 30,000 packs.");

// A market update can fill a gap. Joining empty intervals must never
// average the odds of two occupied bands, even at the 20 Ex boundary.
{
  price(1,100,{},t.pool.get("Blackbraid"));
  const {low,high}=t.market.brackets;
  const fill=(steps,values)=>steps.map(s=>({...s,count:values.includes(s.amount)?1:0}));
  const labels=(rows,end)=>Array.from(t.occupiedRanges(rows,end),r=>r.label);
  const full=fill(high,[1,2,3,4,5]);
  assert.deepEqual(labels(full),["1 to <2 Div","2 to <3 Div","3 to <4 Div","4 to <5 Div","5+ Div"]);
  full.find(r=>r.amount===2.5).count=1;
  assert.equal(labels(full)[1],"2 to <2.5 Div");
  const amounts=fill(low,[0,1.25,2,5,10,20,25]);
  assert.deepEqual(labels(amounts,high[0]),["< 1.25 Ex","1.25 to <2 Ex","2 to <5 Ex","5 to <10 Ex","10 to <20 Ex","20 Ex",">20 to <25 Ex","25 Ex to <1 Div"]);
  assert.equal(t.occupiedRanges(fill(low,[]),high[0]).length,0);
}

// The spin is one saved, free pack. Its receipt survives turning a
// sealed pack into an opened pack, and a failed save leaves it available.
{
  const day=t.bountyDay();
  ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[]};
  const wins={};
  for(let i=0;i<100;i++){
    const index=t.spinIndex(Math.floor((i+.5)*4294967296/100)),id=t.wheelSlices[index].id;
    wins[id]=(wins[id]||0)+1;
  }
  assert.deepEqual(wins,{standard:60,celestial:20,eclipse:12,currency:7,mirror:1});
  for(const p of t.wheelPrizes)assert.equal(wins[p.id],p.chance);
  ctx.state.activeGame="poe1";assert(!t.claimSpin());ctx.state.activeGame="poe2";
  const random=ctx.crypto.getRandomValues;
  ctx.crypto.getRandomValues=a=>{a[0]=0xffffffff;a[1]=731;return a;};
  fail=true;assert.throws(()=>t.claimSpin(),/full/);fail=false;
  assert(!t.dailyPrize());
  assert.equal(t.claimSpin().type,"mirror");reload();
  assert(!t.claimSpin());assert.equal(stock().sealed,1);
  const pack=stock().queue.get("mirror").next;
  assert.equal(pack.seed,731);assert.equal(stock().funds.divine,0);
  assert(!t.dailyPrize(day-1));
  ctx.crypto.getRandomValues=random;
  price(10,100,{},t.pool.get("Blackbraid"));
  assert.equal(t.collectPack(pack).length,5);
  reload();assert(!t.claimSpin());
  assert.equal(stock().loosePacks.length,0);
  assert.equal(t.dailyPrize().type,"mirror");
}

// Daily and weekly extras follow the real time. Neither the Windows clock nor
// another time zone brings the next one early, and offline they wait.
{
  const HOUR=3600000,zone=process.env.TZ,RealDate=vm.runInContext("Date",ctx),before=ctx.state,random=ctx.crypto.getRandomValues;
  const at=(y,m,d,h=0,min=0)=>+new Date(y,m,d,h,min);
  const fresh=()=>{ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[],poe2Cards:{rewardClaims:[{id:"0".repeat(64),divines:900,exalts:9000}]}};};
  const spin=()=>!!t.claimSpin(),first=()=>paymentFor(t.packs[0],stock()).cost===100*SCALE;
  const buy=product=>{const pay=paymentFor(product,stock());return !!pay && t.buyPack(product.id,pay);};
  const windows=ms=>{ctx.Date=ms?class extends RealDate{constructor(...a){super(...(a.length?a:[ms]));}static now(){return ms;}}:RealDate;};
  process.env.TZ="America/Denver";
  fresh();t.learnTime(at(2026,2,3,20));
  assert(stock().funds.divine>0);
  assert(spin());assert(first() && buy(t.packs[0]));assert(!first());assert(buy(t.booster));
  assert.equal(stock().boxReset,at(2026,2,9));
  // The Windows clock a day, a week and a year ahead, and a week back.
  for(const days of [1,7,365,-7]){
    windows(at(2026,2,3,20)+days*24*HOUR);
    assert(!spin());assert(!first());assert(!buy(t.booster));reload();assert(!spin());
  }
  windows();
  // The next real day brings the spin and the deal, not the weekly box.
  t.learnTime(at(2026,2,4,0,1));assert(first());assert(spin());assert(!spin());assert(!buy(t.booster));
  // Every time zone in turn, all day long: still one spin a day.
  fresh();
  const zones=["Pacific/Kiritimati","Asia/Tokyo","Europe/Berlin","UTC","America/Denver","Pacific/Pago_Pago","Asia/Kolkata"];
  let spins=0,deals=0,boxes=0;const start=Date.UTC(2026,2,2,12);
  for(let h=0;h<24*21;h+=2)for(const name of zones){
    process.env.TZ=name;t.learnTime(start+h*HOUR);
    if(spin())spins++;
    if(first() && buy(t.packs[0]))deals++;
    if(buy(t.booster))boxes++;
  }
  assert(spins<=22 && spins>=20,"spins "+spins);assert(deals<=22,"deals "+deals);assert(boxes<=4,"boxes "+boxes);
  // At home nothing changes: one each day through both changes of the clocks.
  for(const [name,month] of [["America/Denver",2],["Europe/Berlin",2],["Europe/Berlin",9],["America/Denver",10]]){
    process.env.TZ=name;fresh();
    for(let d=1;d<=30;d++){
      t.learnTime(at(2026,month,d,d%2?0:23,d%2?1:59));
      assert(first(),name+" "+d);assert(spin(),name+" "+d);assert(buy(t.packs[0]));assert(!spin() && !first());
      assert.equal(buy(t.booster),d===1 || new Date(2026,month,d).getDay()===1,name+" box "+d);
    }
  }
  // A flight brings one long or short day, never two extras at once.
  fresh();process.env.TZ="America/Denver";t.learnTime(at(2026,4,5,21));assert(spin());
  process.env.TZ="Asia/Tokyo";assert(!spin());t.learnTime(at(2026,4,7,8));assert(spin());
  // A box date from a wrong Windows clock doesn't lock the shelf for years.
  process.env.TZ="America/Denver";fresh();t.learnTime(at(2026,4,5,9));assert(buy(t.booster));
  ctx.state.poe2Cards.packs[0].uniqueBox.purchase.nextBoxAt=at(2031,0,1);assert.equal(stock().boxReset,0);assert(buy(t.booster));
  // Saves from before: today's spin and deal still count as used.
  fresh();const day=at(2026,4,5);
  ctx.state.poe2Cards.packs=[{at:at(2026,4,5,8),uniqueBox:{seed:5,purchase:{type:"standard",cost:100*SCALE,unit:"exalted"}}},{at:at(2026,4,5,7),uniqueBox:{seed:6,purchase:{type:"standard",spinDay:day,slice:0}}}];
  assert(!spin() && !first());t.learnTime(at(2026,4,6,1));assert(first() && spin());
  // The reward feed's time is only used until the raid server has answered.
  const now=t.realNow();t.learnTime(now+99*HOUR,false);assert(t.realNow()-now<HOUR);t.learnTime("soon");t.learnTime(NaN);assert(t.realNow()-now<HOUR);
  if(zone===undefined)delete process.env.TZ;else process.env.TZ=zone;
  ctx.crypto.getRandomValues=random;ctx.state=before;t.learnTime(Date.now());
  console.log("PASS the daily spin, first pack deal and weekly box follow the real time, in every time zone.");
}

// Bounties pay three times the current Standard offer. Only an unfiled copy
// can be handed in. Replaying or retrying a confirmation pays once.
{
  const cards=[...t.pool.values()].filter(i=>t.canPull(i,0) && i.id!=="Thunderstep").slice(0,6);
  const [cheap,rare,filed,foil,missing,outside]=cards.map(c=>c.id);
  const receipt=(id,seed,holo=false)=>({at:seed,uniqueBox:{item:id,seed,finish:holo?"holo":"standard",foil:holo}});
  ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[],poe2Cards:{
    slots:{0:cheap+"/standard",1:filed+"/standard"},
    packs:[receipt(cheap,1),receipt(cheap,2),receipt(cheap,3),receipt(rare,4),receipt(rare,5,true),receipt(filed,6),receipt(foil,7,true)]
  }};
  function update(value){
    const now=Date.now();
    ctx.prices={league,fetchedAt:now,exaltedPerDivine:100,tables:{UniqueArmours:cards.map((c,i)=>({
      name:c.name,baseType:c.base,listings:9,marketAt:now,divine:[value,2.257,.02,.04,.07,.1][i]
    }))}};
    t.syncMarket();
  }
  update(.15);
  const board=()=>t.dailyBounties(stock(),t.readBinder(stock().counts));
  const request=id=>t.quoteBounty(id,stock());
  const today=board();
  assert.equal(new Set(today.ids).size,5);
  assert(today.ids.includes(cheap) && today.ids.includes(rare));
  reload();assert.equal(JSON.stringify(board()),JSON.stringify(today));

  ctx.state.poe2Cards.bounties.ids=[cheap,rare,filed,foil,missing];
  assert(!request(filed) && !request(foil) && !request(missing));
  ctx.state.poe2Cards.packs.push(receipt(outside,8));assert(!request(outside));
  const before=request(cheap);
  assert.equal(before.credits.exalted,45*SCALE);
  update(.20);assert(!t.sellCards(before));
  const offer=request(cheap);
  assert.equal(offer.credits.exalted,60*SCALE);
  fail=true;assert.throws(()=>t.sellCards(offer),/full/);fail=false;
  assert(!stock().claimedBounties.size && !stock().funds.exalted);
  assert(t.sellCards(offer));assert(!t.sellCards(offer));reload();
  assert(!request(cheap));assert.equal(stock().counts.get(cheap).copies,2);
  assert.equal(stock().funds.exalted,60*SCALE);
  assert.equal(ctx.state.poe2Cards.slots[0],cheap+"/standard");
  const second=request(rare);
  assert.equal(second.last,1);assert.equal(second.credits.divine,677100000);
  const savedDay=ctx.state.poe2Cards.bounties.day;
  ctx.state.poe2Cards.bounties.day--;assert(!t.sellCards(second));
  ctx.state.poe2Cards.bounties.day=savedDay;
  ctx.state.poe2Cards.slots[2]=rare+"/standard";assert(!t.sellCards(second));
  delete ctx.state.poe2Cards.slots[2];
  assert(t.sellCards(second));reload();update(.05);
  assert.equal(stock().counts.get(rare).foil,1);assert.equal(stock().counts.get(rare).copies,1);
  assert.equal(stock().funds.divine,677100000);assert.equal(stock().funds.exalted,60*SCALE);
  assert.equal(stock().claimedBounties.size,2);
  for(const pack of t.packs.filter(p=>p!==t.currencyPack && p!==t.jesterPack)){
    const sig=t.packRateRow(pack);
    assert.doesNotMatch(sig,/≈|1 in /);
    assert.doesNotMatch(t.rateSummary(pack,stock()).join(" "),/≈|1 in /);
    if(pack.id==="eclipse")assert(sig.includes("<td>Item 9</td><td>0%</td><td>100%</td><td>0%</td>"));
    assert(sig.includes(pack.name) && !sig.includes("Infinity"));
    if(regular.includes(pack)){
      const [plain,foil]=wrapperOdds[regular.indexOf(pack)];
      assert(sig.includes("<td>"+plain+"</td><td>"+foil+"</td>"),sig);
    }
    const eligible=pack===t.mirrorPack?t.market.mirror.specials.size:t.market.specials.size;
    const ranks=pack.id==="cow"?[0,1,2,4]:[0,1,2];
    assert(Math.abs(ranks.reduce((n,r)=>n+t.finishPercent(pack,r,eligible),0)-100)<1e-10);
  }
}
// The board asks for cards worth having. A reroll costs twice as much each time,
// never brings the same card back and never touches a paid request.
{
  const kept=[ctx.state,ctx.prices],items=[...t.pool.values()].filter(i=>t.canPull(i,0)),now=Date.now();
  const worth=i=>i%2?.004:[.09,.2,.4,.8,1.5,3,9,40][(i>>1)%8];
  ctx.prices={...market(),fetchedAt:now,exaltedPerDivine:300,tables:{UniqueArmours:items.map((c,i)=>({name:c.name,baseType:c.base,listings:9,marketAt:now,divine:worth(i)})),Currency:currencyRows()}};
  const start=(cards,funds)=>{ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[{at:1,uniqueBox:{seed:9,item:"Blackbraid",sale:funds}}],poe2Cards:{packs:cards.map((c,i)=>({at:i+2,uniqueBox:{item:c.id,seed:i+20,finish:"standard",foil:false}}))}};t.syncMarket();};
  const board=()=>t.dailyBounties(stock(),t.readBinder(stock().counts)),value=id=>t.market.items.get(id).divine,claim=id=>t.sellCards(t.quoteBounty(id,stock()));
  const tiers=[[.07,.33],[.07,.33],[.33,1],[.33,1],[1,5]],fits=ids=>ids.every((id,i)=>value(id)>=tiers[i][0] && value(id)<tiers[i][1]);
  start([],{exalts:1000,divines:2});
  const first=board();assert(fits(first.ids),first.ids.map(value).join());assert.deepEqual([first.rule,...first.rerolls],[2,0,0,0,0,0]);
  assert.deepEqual([0,1,2,3,4].map(i=>t.rerollCost(first,i)),[10,10,30,30,100]);
  // Twenty rerolls of all kinds: always a fitting new card, and the price is gone to the tick.
  let spent=0;const was=new Set(first.ids),wealth=()=>stock().funds.exalted+stock().funds.divine*300;
  const full=wealth();
  for(const slot of [0,0,0,0,1,2,2,3,4,4]){
    const at=ctx.state.poe2Cards.bounties,cost=t.rerollCost(at,slot),others=at.ids.filter((_,i)=>i!==slot);
    assert(!t.rerollBounty(slot,cost*SCALE*2),"Only the price that was shown");
    fail=true;assert.throws(()=>t.rerollBounty(slot,cost*SCALE),/full/);fail=false;assert.equal(ctx.state.poe2Cards.bounties,at);
    assert(t.rerollBounty(slot,cost*SCALE));spent+=cost;reload();t.syncMarket();
    const next=ctx.state.poe2Cards.bounties;assert(fits(next.ids));assert(!was.has(next.ids[slot]),"Not seen today");was.add(next.ids[slot]);
    assert.equal(next.ids.filter((_,i)=>i!==slot).join(),others.join());assert.equal(t.rerollCost(next,slot),cost*2);
    assert(Math.abs(full-wealth()-spent*SCALE)<1000,"Paid "+spent);
  }
  assert.equal(spent,10+20+40+80+10+30+60+30+100+200);
  // Too poor: nothing happens. Divine Orbs stand in when Exalted Orbs run out.
  start([],{exalts:9,divines:0});let b=board();assert(!t.rerollBill(b,0,stock().funds).ok && !t.rerollBounty(0,10*SCALE));
  start([],{exalts:0,divines:1});b=board();assert(t.rerollBounty(0,10*SCALE));reload();
  assert.equal(stock().funds.divine,0);assert.equal(Math.floor(stock().funds.exalted/SCALE),290);
  // Three requests are for cards you can turn in. All five done pays a pack, once.
  start(items,{exalts:1000,divines:1});b=board();assert(b.ids.slice(0,3).every(id=>stock().counts.has(id)));
  const sealed=()=>[...stock().queue.keys()].filter(id=>id==="eclipse").length;
  assert(!t.finishBounties(b,stock().claimedBounties));
  for(const id of b.ids)assert(claim(id));
  assert(!t.rerollBounty(0,10*SCALE),"A paid request stays");
  assert(!sealed());assert(t.finishBounties(b,stock().claimedBounties));assert.equal(sealed(),1);reload();t.syncMarket();
  assert(!t.finishBounties(b,stock().claimedBounties));assert.equal(stock().sealed,1);
  // Today's board from an older version is replaced, unless it has already paid.
  start(items.slice(0,40),{exalts:10,divines:0});const day=t.cardDay(),old={day,ids:items.slice(0,5).map(i=>i.id)};
  ctx.state.poe2Cards.bounties={...old};assert.equal(board().rule,2);
  ctx.state.poe2Cards.bounties={...old};assert(claim(old.ids[0]));assert.equal(JSON.stringify(board()),JSON.stringify(old));assert(!t.rerollBounty(1,10*SCALE));
  [ctx.state,ctx.prices]=kept;t.syncMarket();
}
console.log("PASS daily wheel, bounty payouts, saved claims, pack odds and compact drop ranges.");

// Standard and trade keep the first cut. Paid upgrades get a second 10% cut.
for(const [pack,oldChance,oldSeed] of [[t.packs[0],.1,425205000],[t.packs[1],2,2061585000],
    [t.packs[2],5,4080220000],[t.mirrorPack,5,4080220000]]){
  const factor=pack===t.packs[0] ? .9 : .81;
  assert(Math.abs(pack.special-oldChance*factor)<1e-14);
  // Use the same eligible pool for the boundary check on each product.
  assert.equal(t.reward(oldSeed,.1,pack,t.market).finish,"holo");
  const ticket=Math.ceil(pack.holo/100*2**32/5000)*5000;
  assert.equal(t.reward(ticket,.1,pack,t.market).finish,"gold");
  assert(Math.abs(t.finishPercent(pack,2,13)-oldChance*13/5000*factor)<1e-14);
}

// Returns spend the actual pre-update stash receipts. Legacy debits, locks,
// spin dates and the paid order at the head of a bulk purchase must survive.
{
  const at=Date.now(),week=t.nextMonday(at),day=t.bountyDay(at);
  const make=(seed,type,props={})=>({at,uniqueBox:{seed,purchase:{type,...props}}});
  const sale={uniqueBox:{seed:100,item:"Blackbraid",sale:{divines:100}}};
  const paid=make(1,"eclipse",{unit:"divine",cost:6*SCALE});
  const locked=make(2,"eclipse");locked.uniqueBox.locked=true;
  const gift=make(3,"celestial",{spinDay:day,slice:1});
  const packs=[paid,locked,gift,make(4,"currency"),make(5,"standard"),make(6,"mirror")];
  ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[sale],poe2Cards:{packs}};
  const offered=()=>t.refundOffers(stock());
  assert.equal(offered().length,3);
  const [prize,held,first]=offered();
  assert.equal(prize.credit,2*SCALE);
  assert.equal(first.credit,4*SCALE);
  assert(!t.acceptRefund([held]));
  assert(!t.acceptRefund([prize,prize]));
  assert(!t.acceptRefund([{...prize,credit:100*SCALE}]));
  assert(!t.acceptRefund([]));
  ctx.state.activeGame="poe1";assert(!t.acceptRefund([prize]));ctx.state.activeGame="poe2";
  const before=JSON.stringify(ctx.state);
  fail=true;assert.throws(()=>t.acceptRefund([first,prize]),/full/);fail=false;
  assert.equal(JSON.stringify(ctx.state),before);
  assert.equal(stock().funds.divine,94*SCALE);
  assert(t.acceptRefund([first,prize]));
  assert(!t.acceptRefund([first]));
  assert(!t.collectPack(first.receipt,undefined,[],first.receipt));
  reload();
  assert.equal(stock().funds.divine,100*SCALE);
  assert.equal(stock().sealed,4);
  assert.equal(offered().length,1);
  assert(!t.claimSpin());
  assert(t.holdPack("eclipse",false,offered()[0].receipt));
  assert(t.acceptRefund(offered()));
  reload();assert.equal(stock().funds.divine,104*SCALE);
  assert(t.redeemReward("WELCOME"));
  for(const p of [t.packs[1],t.packs[2],t.booster]){
    assert(t.buyPack(p.id,t.paymentFor(p,stock(),p===t.booster?1:3)));
    reload();assert.equal(offered().length,0);
  }
  const random=ctx.crypto.getRandomValues;
  ctx.crypto.getRandomValues=a=>{a[0]=Math.floor(.2*2**32);return a;};
  for(let left=1;left<=18;left++){
    const box=Array.from({length:18},(_,i)=>make(i,"booster",i?{}:{unit:"divine",cost:15*SCALE,nextBoxAt:week}));
    // Open from alternating sides, including the paid slot first.
    for(let i=0;i<18-left;i++)box[(i%9)*2+Math.floor(i/9)].uniqueBox.item="Blackbraid";
    ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[sale],poe2Cards:{packs:box}};
    const slots=offered(),stale=stock();
    assert.equal(slots.length,1);
    const credit=Math.round(left*13*SCALE/18);
    assert.equal(slots[0].credit,credit);
    const receipt=slots[0].receipt;
    assert(t.holdPack("booster",true,receipt));assert(!t.acceptRefund(slots));
    assert(t.holdPack("booster",false,receipt));
    assert(t.acceptRefund(slots));
    assert(!t.collectPack(stale.next,stale));
    reload();
    assert.equal(stock().funds.divine,85*SCALE+credit);
    assert.equal(stock().sealed,0);assert.equal(stock().cartons.length,0);
    assert.equal(stock().counts.get("Blackbraid")?.copies??0,18-left);
    assert.equal(stock().boxReset,week);assert.equal(offered().length,0);
  }
  assert.equal(t.claimSpin().type,"celestial");reload();assert.equal(offered().length,0);
  ctx.crypto.getRandomValues=random;
}
console.log("PASS SP reduction and pack refunds, including all 18 box balances, locks, replay, rollback and new purchase exclusions.");

// A sealed CoW order records one independent finish roll per pack.
{
  const cow=t.packs.find(p=>p.id==="cow"),standard=t.packs[0];
  ctx.prices=market();
  ctx.state={activeGame:"poe2",poe2CardsEnabled:true,logs:[{at:1,uniqueBox:{item:"Blackbraid",seed:71,sale:{exalts:370}}}],poe2Cards:{packs:[]}};
  t.syncMarket();
  const boundary=Math.ceil(.08*2**32);
  const sp=Math.ceil(standard.holo/100*2**32/5000)*5000;
  for(const seed of [0,sp,0xffffffff]){
    const chances=[],base=t.packCards(seed,standard,chances);
    const odds=[],hit=t.packCards(seed,cow,odds,null,boundary-1);
    assert.equal(hit.length,10);
    assert.equal(hit.at(-1).finish,"vampire");
    assert(!t.specialOnly.includes(hit.at(-1).item));
    assert.deepEqual(hit.slice(0,9),base.slice(0,9));
    assert.deepEqual(odds.slice(1,10),chances.slice(1,10));
    const d=hit.at(-1).draw;
    assert.equal(odds[10],.08*d.weight/d.total);
    const miss=t.packCards(seed,cow,odds,null,boundary);
    assert.deepEqual(miss,base);
    assert(Math.abs(odds[10]-.92*chances[10])<1e-14);
  }
  const bill=t.paymentFor(cow,stock(),2);
  assert.equal(bill.cost,370*SCALE);
  ctx.state.activeGame="poe1";assert(!t.buyPack("cow",bill));ctx.state.activeGame="poe2";
  const random=ctx.crypto.getRandomValues;
  const rolls=[0,sp,0xffffffff,sp];
  ctx.crypto.getRandomValues=a=>{a[0]=rolls.shift();return a};
  try {assert(t.buyPack("cow",bill));}finally{ctx.crypto.getRandomValues=random;}
  assert.equal(rolls.length,0);
  reload();
  assert.equal(stock().funds.exalted,0);
  assert.equal(quotePack("standard").cost,100*SCALE);
  assert.equal(stock().queue.get("cow").count,2);
  const next=()=>stock().queue.get("cow").next;
  const locked=next();locked.locked=true;assert(!t.collectPack(locked));delete locked.locked;
  fail=true;assert.throws(()=>t.collectPack(next()),/full/);fail=false;
  assert.equal(stock().sealed,2);
  for(let i=0;i<2;i++){
    const row=next(),roll=row.purchase.vampireRoll;
    const pack=t.collectPack(row);
    assert.equal(pack.length,11);assert(t.currencies.has(pack[0].item));
    assert.equal(pack.at(-1).finish,roll===0?"vampire":"gold");
    assert(!t.collectPack(row));
    reload();
  }
  assert(!stock().sealed);
  const vf=ctx.state.poe2Cards.packs.find(r=>r.uniqueBox.finish==="vampire").uniqueBox;
  const item=t.pool.get(vf.item);
  assert.equal(stock().counts.get(vf.item).byFinish[4][0],vf);
  assert.equal(t.offerFor(item,4).ticks,t.offerFor(item,0).ticks*4.5);
  assert(t.readBinder(stock().counts).prints.has(vf.item+"/vampire"));
  assert.equal(t.paymentFor(cow,stock()).needed,185*SCALE);
}
console.log("PASS CoW payment, independent 8% threshold, Standard miss, Special tickets, locked and failed opens, replay, VF value and ownership.");
// Raid opening: one save, the same cards as tearing each pack by hand, and either
// every chosen pack opens or none does.
{
  const before=ctx.state,fresh=()=>{ctx.state=JSON.parse(base);};
  const box=(i,extra)=>({at:i,uniqueBox:{seed:(i*2654435761+5)>>>0,...extra}});
  const base=JSON.stringify({activeGame:"poe2",logs:[],poe2Cards:{elapsed:0,packs:[
    ...Array.from({length:6},(_,i)=>box(i+1)),
    box(20,{purchase:{type:"celestial",edition:2}}),box(21,{purchase:{type:"eclipse",edition:2}}),
    box(22,{purchase:{type:"cow",edition:2,vampireRoll:0}}),box(23,{purchase:{type:"mirror",edition:2}}),
    box(30,{locked:true})
  ]}});
  const strip=packs=>packs.map(r=>({...r.uniqueBox,openedAt:0}));
  fresh();
  let ready=stock().loosePacks.filter(b=>!b.locked && !t.packUnavailable(t.packFor(b)));
  assert(ready.length>=8);
  const seeds=ready.map(b=>b.seed);
  for(const b of ready)assert(t.collectPack(b));
  const single=strip(ctx.state.poe2Cards.packs);
  fresh();
  ready=stock().loosePacks.filter(b=>seeds.includes(b.seed));
  let saves=0;const save=ctx.save;
  ctx.save=()=>{saves++;save();};
  const sealed=JSON.stringify(ctx.state);
  // Any locked, opened, repeated or foreign receipt refuses the whole batch.
  const held=stock().loosePacks.find(b=>b.locked);
  assert(!t.collectPacks([...ready,held]));
  assert(!t.collectPacks([...ready,ready[0]]));
  assert(!t.collectPacks([...ready,{seed:1}]));
  assert(!t.collectPacks([]));
  ctx.state.activeGame="poe1";assert(!t.collectPacks(ready));ctx.state.activeGame="poe2";
  assert.equal(JSON.stringify(ctx.state),sealed);assert.equal(saves,0);
  // A failed save leaves every pack sealed.
  fail=true;assert.throws(()=>t.collectPacks(ready),/full/);fail=false;
  assert.equal(JSON.stringify(ctx.state),sealed);
  saves=0;
  const packs=t.collectPacks(ready);
  assert.equal(saves,1);assert.equal(packs.length,ready.length);
  assert.deepEqual(strip(ctx.state.poe2Cards.packs),single);
  for(const p of packs){
    assert.equal(p.cards.length,p.product.items+1);
    assert.equal(p.chances.length,p.cards.length);
  }
  assert(!t.collectPacks(ready));
  reload();
  // Only the locked pack and the ones that cannot be priced stay sealed.
  const left=stock().loosePacks;
  assert.equal(left.length,JSON.parse(base).poe2Cards.packs.length-ready.length);
  assert(left.every(b=>b.locked || t.packUnavailable(t.packFor(b))));
  // Boxes open straight from the wrapper, but never through their lock.
  const boxed=wrapped=>{ctx.state=JSON.parse(JSON.stringify({activeGame:"poe2",logs:[],poe2Cards:{elapsed:0,packs:wrapped}}));};
  const carton=Array.from({length:18},(_,i)=>({at:42,uniqueBox:{seed:i,purchase:
    i?{type:"booster"}:{type:"booster",cost:30*SCALE,unit:"divine"}}}));
  boxed(carton);
  const kept=stock().cartons[0];
  assert.equal(kept.stage,"wrapped");
  kept.receipt.locked=true;
  assert(!t.collectPacks(kept.packets.filter(Boolean)));
  delete kept.receipt.locked;
  const all=t.collectPacks(stock().cartons[0].packets.filter(Boolean));
  assert.equal(all.length,18);
  reload();
  assert.equal(stock().sealed,0);assert.equal(stock().cartons.length,0);
  ctx.save=save;ctx.state=before;
}
// Auto add spends the cheapest duplicates first and never overfills a trade.
{
  const row=(name,credit,rank,n)=>({credit,rank,copies:Array.from({length:n},(_,i)=>name+i)});
  const rows=[row("foil",5,1,3),row("dear",900,0,2),row("cheap",10,0,2),row("mid",40,0,1),row("unpriced",0,0,4)];
  const picks=t.autoPicks(rows,[]);
  assert.deepEqual([...picks],["cheap0","cheap1","mid0","dear0","dear1"]);
  assert.deepEqual([...t.autoPicks(rows,["dear1","mid0"])],["dear1","mid0","cheap0","cheap1","dear0"]);
  assert.deepEqual([...t.autoPicks(rows.slice(0,1),[])],["foil0","foil1","foil2"]);
  assert.deepEqual([...t.autoPicks(rows,picks)],[...picks]);
}
// The results of a raid count every copy of a big hit once.
{
  const cue=undefined;
  const pull=(id,rank)=>({item:{id},rank,cue});
  const foils=Array.from({length:70},(_,i)=>pull("f"+i,1)),plain=Array.from({length:20},(_,i)=>pull("p"+i,0));
  const all=t.haulPrints([...foils,...foils.slice(0,5),...plain,plain[0]]);
  assert.equal(all.hits.length,60);
  assert.equal(all.hidden,10);
  assert.equal(all.won,75);
  assert.equal(all.rest.length,0);
  assert.deepEqual([...all.hits.slice(0,6)].map(c=>c.length),[2,2,2,2,2,1]);
  const few=t.haulPrints([foils[0],...plain,plain[0]]);
  assert.equal(few.hits.length,1);
  assert.equal(few.rest.length,8);
  assert.equal(few.rest[0].length,2);
  assert.equal(t.haulPrints(plain).hits.length,0);
}
// Wheel clicks follow the disc: quick at first, slowing until it stops.
{
  for(const s of t.wheelSlices){
    const ticks=t.wheelTicks(0,1800-s.angle);
    assert(ticks.length>25 && ticks.length<100);
    assert(ticks.every((k,i)=>k.at>=0 && k.at<=3.4 && (!i || k.at-ticks[i-1].at>.035)));
    assert(ticks.at(-1).at-ticks.at(-2).at>.1);
  }
}
// Every built-in table sound is audible, never clips and ends in silence.
{
  for(const name of ["tick","land","jackpot","tear","crackle","lid","place","gather","fuse","riser","boom","flick"]){
    const wave=t.tableSound(name,44100);
    const top=wave.reduce((n,v)=>Math.max(n,Math.abs(v)),0);
    assert(wave.every(Number.isFinite));
    assert(top>.25 && top<=.91,name+" peak "+top);
    assert(Math.abs(wave.at(-1))<.03 && Math.abs(wave[0])<.05,name+" ends");
  }
  assert.equal(t.tableSound("missing",44100),undefined);
}
// The raid backup show has built-in sounds for the tear and the card flow. A big pull
// plays its cue alone, and a replaced sound comes before the filter's own.
{
  const body=name=>{const from=vault.indexOf("  function "+name+"(");assert(from>0,name);return vault.slice(from,vault.indexOf("\n  }",from));};
  // The 3D table and the flat version make the same sounds.
  for(const name of ["pourTable","pourLoot"]){
    const pour=body(name)+body("pourChatter");
    assert.deepEqual([...new Set([...pour.matchAll(/(?:effects\.play|chatter)\("(\w+)"/g)].map(m=>m[1]))].sort(),["boom","flick","place","riser","tear"],name);
    assert.match(pour,/alerts\.cue\(star\.pull\.cue\.key\)/,name);
    assert.match(pour,/if\(clock>=hush\)sound\(/,name);
  }
  assert.match(vault,/const cueClip=tier=>cueFile\(tier\).*then\(file=>file \|\| profileAlert/);
}
// One slow reply must not replace a filter sound for the rest of the session.
void (async()=>{
  const start=vault.indexOf("  const profileAlerts=new Map();"),code=vault.slice(start,vault.indexOf("  // Original chimes remain",start));
  let asked=0;
  const load=Function("window","webviewJson","atob",code+"return profileAlert;")({chrome:{webview:{}}},
    async()=>{if(!asked++)throw Error("slow");return {audio:"AAEC"};},atob);
  assert.equal(await load(6),null);
  assert.equal((await load(6)).bytes.byteLength,3);
  await load(6);
  assert.equal(asked,2);
  console.log("PASS the raid backup keeps its tear and card flow sounds, plays filter or replaced sounds alone, and retries a slow filter sound.");
})().catch(error=>{console.error(error);process.exitCode=1;});
// Pack prices follow the market once a week, slowly, and never without prices.
{
  const before=[ctx.state,ctx.prices],DAY=864e5,start=t.cardDay(),RETURN=id=>({celestial:.85,eclipse:.83,mirror:.8})[id] || .9;
  const cards=[...t.pool.values()].filter(i=>!i.bonus && i!==t.doubleResin);
  const feed=(times,skip=0)=>{ctx.prices={...market(),fetchedAt:Date.now(),tables:{UniqueArmours:cards.slice(skip).map(({name,base},i)=>({name,baseType:base,divine:times*(i%40===0?6:.02+i%7*.03),listings:40})),Currency:currencyRows()}};t.syncMarket();};
  const price=id=>t.offers.find(p=>p.id===id).price,saved=()=>ctx.state.poe2Cards.packPrices;
  const old=Object.fromEntries(t.offers.map(p=>[p.id,p.price]));
  ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[]}};
  assert.deepEqual([price("standard"),price("mirror"),t.packs[0].dailyPrice],[185,100,100]);
  // Too few prices: nothing is set, and nothing is saved.
  feed(1,cards.length>>1);assert(!t.pricePacks());assert(!saved());
  // A weekly price moves by 15% at most. It only goes further when opening
  // packs alone would make money.
  const near=(id,from,weeks=1)=>{
    const p=t.offers.find(q=>q.id===id),cards=t.packWorth(p)/(p.unit==="divine"?t.market.exaltedPerDivine:1),most=1.15**weeks,want=Math.max(cards/(RETURN(id)+.03),Math.min(from*most,Math.max(from/most,cards/RETURN(id))));
    assert(Math.abs(saved().at[id]/want-1)<.01,id+" "+saved().at[id]+" "+want);return saved().at[id]/from;
  };
  // The first time, and when the rules change, every price goes to its new level.
  const level=()=>{for(const p of t.offers)assert(Math.abs(saved().at[p.id]*(p.unit==="divine"?t.market.exaltedPerDivine:1)*RETURN(p.id)/t.packWorth(p)-1)<.01,p.id);};
  feed(1);assert(t.pricePacks());level();assert.equal(saved().rules,3);
  // Since the wider Mirror Pack only that one gets a new price. The others wait.
  ctx.state.poe2Cards.packPrices={...saved(),rules:2,at:Object.fromEntries(Object.entries(saved().at).map(([id,n])=>[id,n*1.1]))};
  {const was={...saved().at};t.freshDay();assert(t.pricePacks());for(const p of t.offers)if(p.id==="mirror")assert(Math.abs(saved().at.mirror/was.mirror-1/1.1)<.001);else assert.equal(saved().at[p.id],Math.round(was[p.id]*1000)/1000,p.id);assert.equal(saved().rules,3);t.freshDay();}
  ctx.state.poe2Cards.packPrices={day:start,league:saved().league,at:{...old}};assert(t.pricePacks());level();assert(!t.pricePacks());
  // A new league has its own prices from the start.
  ctx.state.poe2Cards.packPrices={...saved(),league:"Old"};assert(t.pricePacks());
  const rate=t.market.exaltedPerDivine,first={...saved().at};
  for(const p of t.offers){
    const each=p.price*(p.unit==="divine"?rate:1),part=t.packWorth(p)/first[p.id]/(p.unit==="divine"?rate:1);
    assert(Math.abs(part-RETURN(p.id))<.002,p.id+" "+part);
    assert(Math.abs(each/(first[p.id]*(p.unit==="divine"?rate:1))-1)<.35,p.id);
    // What the shop asks for is exactly the price that is shown.
    if(p.id!=="booster")assert.equal(paymentFor(p,{...stock(),standardBought:true},1).cost,Math.round(p.price*SCALE));
  }
  assert(t.packs[0].dailyPrice<t.packs[0].price);
  // The same week keeps its price when the market falls or moves a little.
  for(const times of [.5,1.02]){feed(times);t.freshDay();assert(!t.pricePacks());assert.deepEqual({...saved().at},first);}
  // But opening packs alone never makes money: then the price goes up at once.
  feed(2);t.freshDay();assert(t.pricePacks());for(const p of t.offers)assert(t.packWorth(p)<=saved().at[p.id]*(p.unit==="divine"?t.market.exaltedPerDivine:1)*(RETURN(p.id)+.031),p.id);
  assert(saved().at.standard>first.standard*1.5);assert(!t.pricePacks(),"Once a day");
  ctx.state.poe2Cards.packPrices={...saved(),at:{...first}};feed(1.02);
  // The next Monday it moves by 15% at most, three weeks later by three times that.
  const day=n=>{ctx.state.poe2Cards.packPrices={...saved(),day:start-n*DAY,at:{...first}};};
  for(let n=0;n<7;n++){t.freshDay();const before=new Date(start),monday=before.getDay()===0?6:before.getDay()-1;day(n);assert.equal(t.pricePacks(),n>monday,n+" days ago");assert.equal(saved().at.standard===first.standard,n<=monday);}
  feed(1.3);day(7);assert(t.pricePacks());near("standard",first.standard);
  feed(.7);day(7);assert(t.pricePacks());assert(Math.abs(near("standard",first.standard)-1/1.15)<.001);
  // Cards worth more than the pack: it costs what they are worth.
  feed(4);day(7);assert(t.pricePacks());assert(near("standard",first.standard)>1.5);
  feed(1.4);day(21);assert(t.pricePacks());near("standard",first.standard,3);
  feed(.05);day(21);assert(t.pricePacks());assert(Math.abs(saved().at.standard/first.standard-1/1.15**3)<.001);
  day(7);assert(t.pricePacks());assert(Math.abs(saved().at.standard/first.standard-1/1.15)<.001);
  // Another league starts fresh. A failed save changes nothing.
  ctx.state.poe2Cards.packPrices={...saved(),league:"Old",day:start};feed(1);
  fail=true;assert(!t.pricePacks());fail=false;assert.equal(saved().league,"Old");
  assert(t.pricePacks());assert.deepEqual({...saved().at},first);
  // Broken numbers in a save fall back to the first prices.
  for(const bad of [NaN,-1,0,"9",1e9,null]){ctx.state.poe2Cards.packPrices={day:start,at:{standard:bad}};assert.equal(price("standard"),185);}
  // Mirror Packs keep the items they were bought with: 5 Div or more, then 3, now 2.
  assert.deepEqual([4,.02,.1,3].map(n=>t.anyOf([{weight:n}],4)[0]),[1,1,1,1]);
  const got=t.anyOf([1,1,2,3,5,8].map(weight=>({weight})),4);
  assert(Math.abs(got.reduce((a,b)=>a+b,0)-4)<1e-6 && got.every((n,i)=>n<1 && (!i || n>=got[i-1])));
  const open=rule=>{
    const worth=new Set();let twice=0;
    ctx.prices={...market(),fetchedAt:Date.now(),tables:{UniqueArmours:cards.slice(0,9).map(({name,base},i)=>({name,baseType:base,divine:i<2?2.4:i<4?3.5:6+i,listings:40})),Currency:currencyRows()}};t.syncMarket();
    for(let seed=1;seed<60;seed++){
      ctx.state={activeGame:"poe2",logs:[],poe2Cards:{packs:[{at:1,uniqueBox:{seed:seed*7919,purchase:{type:"mirror",...rule}}}]}};
      const ids=t.collectPack(stock().next ?? stock().queue.get("mirror").next).slice(1).map(c=>c.item);
      twice+=new Set(ids).size<4;for(const id of ids)worth.add(t.market.items.get(id)?.divine ?? 99);
    }
    return [Math.min(...worth),twice>0];
  };
  assert.deepEqual(open({}),[10,true]);
  assert.deepEqual(open({rule:2}),[3.5,false]);
  assert.deepEqual(open({rule:3}),[2.4,false]);
  [ctx.state,ctx.prices]=before;t.syncMarket();
  assert.deepEqual(Object.fromEntries(t.offers.map(p=>[p.id,p.price])),old);
  console.log("PASS pack prices follow the market once a week, by 15% at most; new Mirror Packs hold no item twice, old ones keep their rules.");
}
console.log("PASS raid openings match single pulls in one save, refuses locked or stale packs, rolls back, opens boxes; auto add, wheel clicks and table sounds.");
