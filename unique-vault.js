// SSE-only rewards. Cards use cached valuations and never submit trades or modify loot.
(() => {
  "use strict";

  // Pure rules live in unique-vault-logic.js, which loads first.
  const {finishes,foils,FOIL_CHANCE,rollFinish,savedFinish,bands,tierWeights,UNKNOWN_WEIGHT,PRICE_LIFETIME,
    exaltSteps,divineSteps,priceRanges,occupiedRanges,bestRollWeights,ratePercent,bountyDay,playDay,mixSeed,nextMonday,nextBox,
    collectionSets:setsFor,summarizePulls,VAAL_ODDS,vaalOutcome,
    RAID_BOSSES,RAID_PAY,raidPay,raidPayOf,raidHit,raidLevel,raidRule,raidSheet,packHits,packEffects,fightOrder,barHits,playerHealth,takenIn,BONUS_PACKS,payLimit,partyBonus,raidBonus,bonusShare,RAID_TREES,SYNERGIES,withPairs,hasPairs,CLASSES,CLASS_NODES,CLASS_LINKS,CLASS_XP,classLevel,readClass,GENERAL,generalIn,TREE_LINKS,HUNTER,TREE_SOCKETS,socketOpen,JEWEL_WORDS,JEWEL_POWERS,JEWEL_THEMES,JEWEL_NAMES,jewelWorth,readJewel,MAX_LEVEL,levelXp,levelOf,levelPoints,readTree}=window.SSECardLogic;

  let dialog, pool, filter = "all", page = 0, snapshot;
  const find = name => dialog.querySelector("[data-v-" + name + "]");
  // One frame per surface. Drawers on the playmat share the binder frame.
  const cardFrame='<span class="uv-panel-frame" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b><b></b></span>';
  const insignia = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="50" cy="50" r="35"/><circle cx="50" cy="50" r="31" stroke-dasharray="1 3"/>
    <path d="M50 3l10 36 36 11-36 11-10 36-10-36L4 50l36-11zm0 12v70M15 50h70M24 24l52 52M24 76l52-52"/>
    <path d="M50 26l17 24-17 24-17-24z" fill="#1a100d" stroke-width="2"/>
    <path d="M50 36l9 14-9 14-9-14z" fill="#cc8247"/>
  </svg>`;

  // Stable ticket order. Voices keeps ticket zero on old unopened packs.
  // Each card has one ticket in every 5,000 candidates for a Special.
  const specialOnly=[
    "Voices","Headhunter","Mageblood","Temporalis","The_Last_Flame",
    "Kalandras_Touch","Runeseekers_Call","Rite_of_Passage",
    "Grand_Spectrum_Emerald","Grand_Spectrum_Ruby","Grand_Spectrum_Sapphire","The_Adorned",
    "The_Gnashing_Sash"
  ];
  // Keep historical copies and prices. Paused cards never enter a draw table.
  // The 518–528 additions are collectable and priced but stay out of packs for now.
  const pausedDrops=new Set([
    "Blessed_Bonds","Demigods_Virtue","Forbidden_Gaze","Forgotten_By_Time","Merit_of_Service",
    "The_Dancing_Dervish","The_Deepest_Tower","The_Remembered_Tales","The_Road_Warrior",
    "The_Wailing_Wall","Wylunds_Stake"]);
  const SPECIAL_INTERVAL=5000;
  // Promo cards live in the collection, outside the market, trades and random draw tables.
  const doubleResin={id:"The_Double_Resin",name:"The Double Resin",base:"Twin Amber Amulet",
    type:"Amulets",exalts:67,mods:["67 Series 1/1 · Exclusive to the 67 Pack","Collector value · 67 Exalted Orbs","Cannot be sold or traded"]};
  const VAMPIRE=finishes.findIndex(f=>f.id==="vampire");
  // Vampire is a separate collectible alongside the regular finish ladder.
  const hasUpgrade=count=>count?.byFinish.some((copies,rank)=>rank>0 && rank!==VAMPIRE && copies?.length);
  const canPull=(item,rank)=>item.bonus || item===doubleResin?rank===0:
    specialOnly.includes(item.id)?rank===2:rank===0 || rank===1 || rank===VAMPIRE && !pausedDrops.has(item.id);
  const oldVoices=new Set(["Voices_2_sockets","Voices_3_sockets","Voices_4_sockets"]);
  const cardId=id=>oldVoices.has(id)?"Voices":id;
  // The broad tiers still describe legacy receipts and offline estimates.
  // Priced cards use the smaller steps below. All weights use the same scale.
  const TRADE_SIZE = 5, TRADE_FOIL_CHANCE = .05;
  // Corrupted Foil is never pulled. A Vaal Orb makes it from a Standard or Holofoil copy.
  const CORRUPT = finishes.findIndex(f=>f.id==="corrupted");
  // A Corrupted Foil can be made from a regular item, never from a
  // Special-only item, currency or promo. Keep these out of pack rolls.
  const checklistFinish=(item,rank)=>rank===CORRUPT?canPull(item,1):canPull(item,rank);
  const corrupted=box=>!!(box?.vaal || box?.corrupted);
  // Prints a player can own and file, including Corrupted Foils.
  const listable=(item,rank)=>canPull(item,rank) || rank===CORRUPT && !item.bonus && item!==doubleResin;
  const marketKey = value => String(value||"").trim().toLowerCase().replaceAll("’","'");
  function pct(weight,total){
    return total?chanceText(weight/total):"—";
  }
  let market, displayedMarket;
  // Bonus cards have their own serials, fixed shop values and draw. They
  // never enter the unique market, the ten item draws or the trade-in pool.
  // Credits are local to SSE. Keep saved amounts in 1/100,000,000 of a
  // unit so small Mirror payments survive a save and repeated exchanges.
  const SCALE=100000000;
  // Keep the four original bonus draws in the same order for saved seeds.
  const bonusUnits=["exalted","chaos","divine","mirror"];
  const mirrorSeries=new Map([["mirror","M01"],["hinekoras-lock","M02"]]);
  const mirrorFoil=item=>mirrorSeries.has(item.art);
  const currencies=new Map([
    ["exalted","Exalted Orb","Ex"],
    ["chaos","Chaos Orb","Chaos"],
    ["divine","Divine Orb","Div"],
    ["mirror","Mirror of Kalandra","Mirror"],
    ["transmute","Orb of Transmutation","Transmute"],
    ["aug","Orb of Augmentation","Aug"],
    ["alch","Orb of Alchemy","Alch"],
    ["chance","Orb of Chance","Chance"],
    ["regal","Regal Orb","Regal"],
    ["vaal","Vaal Orb","Vaal"],
    ["annul","Orb of Annulment","Annul"],
    ["artificers","Artificer's Orb","Artificer’s"],
    ["greater-orb-of-transmutation","Greater Orb of Transmutation","Greater Transmute"],
    ["perfect-orb-of-transmutation","Perfect Orb of Transmutation","Perfect Transmute"],
    ["greater-orb-of-augmentation","Greater Orb of Augmentation","Greater Aug"],
    ["perfect-orb-of-augmentation","Perfect Orb of Augmentation","Perfect Aug"],
    ["greater-regal-orb","Greater Regal Orb","Greater Regal"],
    ["perfect-regal-orb","Perfect Regal Orb","Perfect Regal"],
    ["greater-exalted-orb","Greater Exalted Orb","Greater Ex"],
    ["perfect-exalted-orb","Perfect Exalted Orb","Perfect Ex"],
    ["greater-chaos-orb","Greater Chaos Orb","Greater Chaos"],
    ["perfect-chaos-orb","Perfect Chaos Orb","Perfect Chaos"],
    ["lesser-jewellers-orb","Lesser Jeweller's Orb","Lesser Jeweller’s"],
    ["greater-jewellers-orb","Greater Jeweller's Orb","Greater Jeweller’s"],
    ["perfect-jewellers-orb","Perfect Jeweller's Orb","Perfect Jeweller’s"],
    ["scrap","Armourer's Scrap","Scrap"],
    ["whetstone","Blacksmith's Whetstone","Whetstone"],
    ["etcher","Arcanist's Etcher","Etcher"],
    ["bauble","Glassblower's Bauble","Bauble"],
    ["gcp","Gemcutter's Prism","GCP"],
    ["architects-orb","Architect's Orb","Architect’s"],
    ["fracturing-orb","Fracturing Orb","Fracturing"],
    ["orb-of-extraction","Orb of Extraction","Extraction"],
    ["hinekoras-lock","Hinekora's Lock","Lock"]
  ].map(([art,name,short],i)=>{
    const id="currency-"+art;
    return [id,{id,name,art,short,bonus:true,type:"Currency",base:"Currency card",
      mark:mirrorSeries.get(art) || "C"+String(i<3?i+1:i).padStart(2,"0"),mods:["Sell for 1 "+name+" in your SSE wallet."]}];
  }));
  const currency=unit=>currencies.get("currency-"+unit);
  const units=Array.from(currencies.values(),item=>item.art);
  const walletOrder=["divine","exalted","chaos",...units.slice(4),"mirror"];
  const emptyWallet=Object.fromEntries(units.map(u=>[u,0]));
  const wallet=()=>({...emptyWallet});
  const safeAmount=n=>Number.isSafeInteger(n) && n>0;
  // Money and pack counts for the screen. What is bought, sold or opened is
  // always worked out from the receipts again, so changing these does nothing.
  // They are held as scrambled halves, new ones each time, which a memory
  // scanner can't look up.
  function scrambled(values){
    const out={},entries=Object.entries(values),keys=new Int32Array(entries.length*2);
    globalThis.crypto?.getRandomValues(keys);
    for(const [i,[name,value]] of entries.entries()){
      if(!Number.isSafeInteger(value)){out[name]=value;continue;}
      const a=keys[2*i]>>2,b=keys[2*i+1]>>>2,top=Math.floor(value/2**26);
      const high=top^a,low=(value-top*2**26)^b;
      Object.defineProperty(out,name,{enumerable:true,get:()=>(high^a)*2**26+(low^b)});
    }
    return out;
  }
  // The running totals start from a random amount below zero, so adding up the
  // receipts never leaves the real balance lying around in memory either.
  function hiddenWallet(){
    const funds=wallet(),shown={},keys=new Uint32Array(units.length);
    globalThis.crypto?.getRandomValues(keys);
    for(const [i,u] of units.entries()){
      const start=funds[u]-keys[i]*256;
      funds[u]=start;
      Object.defineProperty(shown,u,{enumerable:true,get:()=>funds[u]-start});
    }
    return {funds,shown};
  }
  const sameFunds=(a,b)=>units.every(u=>(a[u]??0)===(b[u]??0));
  const shortfall=balances=>units.find(u=>balances[u]<0);
  // Compact labels never feed back into an exchange. Don't overstate the
  // available balance or understate the amount needed for the next pack.
  const decimals={
    normal:new Intl.NumberFormat("en-US",{maximumFractionDigits:2}),
    exact:new Intl.NumberFormat("en-US",{maximumFractionDigits:8}),
    balance:new Intl.NumberFormat("en-US",{maximumFractionDigits:2,roundingMode:"trunc"}),
    needed:new Intl.NumberFormat("en-US",{maximumFractionDigits:2,roundingMode:"ceil"}),
    price:new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})
  };
  function numberText(n,style="normal"){
    if(style!=="exact" && n!==0 && Math.abs(n)<.01)return n>0?"<0.01":">-0.01";
    return decimals[style].format(n);
  }
  const amountText=(unit,value,style)=>numberText(value,style)+" "+currency(unit).short;
  const fundsText=(funds,separator=" + ")=>walletOrder.filter(u=>funds[u]).map(u=>amountText(u,funds[u]/SCALE,"balance")).join(separator) || "0 Ex";
  function bundleCount(input){
    const text=String(input).trim();
    return /^[0-9]+$/.test(text) && safeAmount(Number(text)) ? Number(text) : 0;
  }

  // Use a single league snapshot. No trade requests and no speculative
  // fallback exchange rates. Old mixed caches can contain stale rows.
  function currencyRates(){
    const rates={exalted:SCALE};
    if(typeof prices==="undefined" || activeGame()!=="poe2" || prices.league!==leagueId())return rates;
    const now=Date.now();
    const fresh=at=>Number.isFinite(at) && at>0 && at<=now && now-at<PRICE_LIFETIME;
    if(!fresh(prices.fetchedAt))return rates;
    const rows=Array.isArray(prices.tables?.Currency)?prices.tables.Currency:[];
    const quotes=new Map(rows.map(r=>[r?.name,r]));
    function listed(unit){
      const row=quotes.get(currency(unit).name);
      return row && !row.lowConfidence && fresh(row.marketAt??prices.fetchedAt) &&
        Number.isFinite(row.divine) && row.divine>0 ? row.divine : 0;
    }
    const exRate=prices.exaltedPerDivine>0?prices.exaltedPerDivine:1/listed("exalted");
    function add(unit,value){
      const ticks=Math.round(value*SCALE);
      if(safeAmount(ticks))rates[unit]=ticks;
    }
    add("divine",exRate);
    add("chaos",exRate*(prices.chaosPerDivine>0?1/prices.chaosPerDivine:listed("chaos")));
    for(const u of units.slice(3))add(u,exRate*listed(u));
    return rates;
  }
  function exchangeRateText(unit,rates){
    const base=mirrorSeries.has(unit)?"divine":"exalted";
    if(!rates[unit] || !rates[base])return "No recent rate";
    return amountText(base,rates[unit]/rates[base])+" each";
  }
  // SSE pack odds, not game drop rates. Expensive jackpots get scarcer,
  // even with the same foil odds. Scale Mirror of Kalandra after pricing
  // both currency pools. The daily wheel awards packs independently.
  const MIRROR_CURRENCY_FACTOR=.8;
  function currencyOdds(rates=currencyRates()){
    const divine=1/Math.max(200,Math.ceil(2*(rates.divine||0)/SCALE));
    const mirror=MIRROR_CURRENCY_FACTOR/Math.max(100000,Math.ceil(2*(rates.mirror||0)/SCALE),Math.ceil(500/divine));
    return {exalted:1-.14-divine-mirror,chaos:.14,divine,mirror};
  }
  // The base draws use the same league snapshot. The offset
  // keeps cheap crafting currencies close together without flattening jackpots.
  function currencyPackOdds(rates=currencyRates()){
    if(!safeAmount(rates.divine) || units.some(u=>!safeAmount(rates[u])))return;
    const weights=units.map(u=>(1+rates[u]/rates.divine)**-1.3);
    const total=weights.reduce((sum,n)=>sum+n,0);
    // Keep the relative weights of the other currencies. Best of 2 is
    // derived from this distribution so it never applies the cut twice.
    const mirror=weights[units.indexOf("mirror")]/total;
    const others=(1-mirror*MIRROR_CURRENCY_FACTOR)/(1-mirror);
    return Object.fromEntries(units.map((u,i)=>[u,weights[i]/total*(u==="mirror"?MIRROR_CURRENCY_FACTOR:others)]));
  }
  // The maximum of n independent rolls lands in a price group with probability
  // hi^n - lo^n. Factor out (hi - lo) to divide ties by their original weights
  // without losing precision. Each slot still consumes just its original seed.
  function bestCurrencyOdds(odds,rates=currencyRates()){
    const keys=Object.keys(odds);
    const weights=bestRollWeights(keys.map(id=>({id,value:rates[id],weight:odds[id]})),1);
    return Object.fromEntries(keys.map(id=>[id,weights.get(id)]));
  }
  // Round only for display. Preserve rare chances that would read as zero.
  const oneInText=p=>p>0?"≈1 in "+Math.round(1/p).toLocaleString("en-US"):"0%";
  // Drop rates always show percentages. Give rare outcomes three significant
  // digits without changing the underlying draw weights or the item ratios.
  function chanceText(p){
    return p>0 && p<.0001?oneInText(p):ratePercent(p);
  }
  function currencyCard(seed,odds=currencyOdds()) {
    let draw=mixSeed(seed ^ 0xc0a17e5d)/4294967296;
    for(const unit of Object.keys(odds)){
      draw-=odds[unit];
      if(draw<0)return {seed,item:currency(unit).id,foil:false,finish:"standard"};
    }
    throw new Error("Incomplete currency draw");
  }

  // Reduce the exact cached price ratio, never the rounded display prices.
  // Both counts are in whole orbs. Only the final receipt uses wallet ticks.
  function exchangeBundle(from,to,rates=currencyRates()){
    const give=rates[from], get=rates[to];
    if(!units.includes(from)||!units.includes(to)||from===to||!safeAmount(give)||!safeAmount(get))return;
    let a=give,b=get;
    while(b) [a,b]=[b,a%b];
    return {spend:get/a,receive:give/a};
  }
  function maxBundles(pair,from,to,stock){
    if(!pair)return 0;
    const room=Number.MAX_SAFE_INTEGER-stock.funds[to];
    return Math.max(0,Math.min(Math.floor(stock.funds[from]/(pair.spend*SCALE)),
      Math.floor(room/(pair.receive*SCALE))));
  }
  // The real time, from the raid server or the reward feed, then carried on by a
  // timer that the Windows clock can't move. Unknown until SSE has been online.
  let realClock=null;
  const realNow=()=>realClock?realClock.at+Math.floor(performance.now()-realClock.mark):undefined;
  function learnTime(at,firm=true){
    if(Number.isSafeInteger(at) && at>0 && (firm || !realClock))realClock={at,mark:performance.now()};
  }
  const cardDay=(at=realNow())=>playDay(at,state.poe2Cards?.playDay);
  // Never exchange balances during checkout. Each product has one payment unit.
  const MAX_ORDER=999;
  // Only one pack in a paid order gets the daily price, even in a bulk order.
  function orderAmount(product,stock,quantity=1){
    const first=product.dailyPrice && !stock?.standardBought ? product.dailyPrice : product.price;
    return first+(quantity-1)*product.price;
  }
  // What the wallet lacks in Ex or Div is paid with the other one, at the rate
  // of the exchange. Whole Divines are taken where possible, with change in Ex.
  function swapFor(unit,needed,funds){
    const from={exalted:"divine",divine:"exalted"}[unit],rate=currencyRates().divine,has=funds[from]??0;
    if(!from || !safeAmount(rate) || (funds[unit]??0)<0 || has<=0)return;
    const up=(a,b)=>Number((a+b-1n)/b),want=BigInt(needed),one=BigInt(SCALE),each=BigInt(rate);
    if(unit==="divine"){const debit=up(want*each,one);return debit<=has?{from,debit,change:0}:undefined;}
    const whole=up(want,each)*SCALE;
    if(whole<=has)return {from,debit:whole,change:whole/SCALE*rate-needed};
    const debit=up(want*one,each);
    return debit<=has?{from,debit,change:0}:undefined;
  }
  // What an order takes from the wallet, by currency.
  const orderCredits=bill=>bill.debits?Object.fromEntries(Object.entries(bill.debits).map(([u,n])=>[u,(u==="exalted"?bill.change:0)-n]).concat(bill.debits.exalted===undefined && bill.change?[["exalted",bill.change]]:[])):{[bill.unit]:-bill.cost};
  function paymentFor(product,stock,quantity=1){
    const funds=stock.funds;
    if(!product || product===jesterPack || !safeAmount(quantity) || quantity>MAX_ORDER ||
       (product===booster && (quantity!==1 || !realNow() || stock.boxReset>realNow())) ||
       !units.every(u=>Number.isSafeInteger(funds[u]??0)))return;
    // A reversal stays on its own ledger. Only the payment currency
    // needs to cover this order, including any shortfall in that unit.
    const {unit}=product,cost=Math.round(orderAmount(product,stock,quantity)*SCALE);
    if(!safeAmount(cost) || !units.includes(unit))return;
    const needed=Math.max(0,cost-(funds[unit]??0));
    if(!Number.isSafeInteger(needed))return;
    const swap=needed && swapFor(unit,needed,funds);
    if(swap)return {id:product.id,quantity,unit,cost,funds,needed:0,debits:{[unit]:cost-needed,[swap.from]:swap.debit},change:swap.change};
    return {id:product.id,quantity,unit,cost,funds,needed};
  }
  function exchangeQuote(from,to,debit,stock){
    const rates=currencyRates(), pair=exchangeBundle(from,to,rates);
    if(!pair || !safeAmount(debit) || debit%SCALE || debit>stock.funds[from])return;
    const count=debit/SCALE/pair.spend;
    if(!safeAmount(count) || count>maxBundles(pair,from,to,stock))return;
    const credit=count*pair.receive*SCALE;
    if(!safeAmount(credit) || !Number.isSafeInteger(stock.funds[to]+credit))return;
    return {from,to,debit,credit,give:rates[from],get:rates[to],funds:stock.funds};
  }
  // The separate sweep spends the entire selected balance, including
  // old fractions. One downward rounding to a wallet tick prevents gains
  // from exchanging the same currency back and forth.
  function quoteAll(from,to,stock,rates=currencyRates()){
    if(!exchangeBundle(from,to,rates))return;
    const debit=stock.funds[from],give=rates[from],get=rates[to];
    if(!safeAmount(debit))return;
    const credit=Number(BigInt(debit)*BigInt(give)/BigInt(get));
    if(!safeAmount(credit) || !Number.isSafeInteger(stock.funds[to]+credit))return;
    return {from,to,debit,credit,give,get,funds:stock.funds,all:true};
  }
  // Limit new exchanges only. Keep all currencies valid in past receipts.
  const receiveUnits=["exalted","divine"];
  // Validate the entire selection against one live wallet before writing any
  // receipts. Single and bulk use the same per-currency rounding and history.
  function commitExchange(quote){
    const lines=Array.isArray(quote)?quote:[quote];
    if(!lines[0] || !receiveUnits.includes(lines[0].to) || activeGame()!=="poe2")return false;
    const stock=inventory(collectionReceipts()),rates=currencyRates(),at=Date.now();
    const to=lines[0].to,seen=new Set(),receipts=[];
    let balance=stock.funds[to];
    for(const pending of lines){
      if(!pending || pending.to!==to || seen.has(pending.from) || (lines.length>1 && !pending.all))return false;
      const {from,debit,credit}=pending;
      const live=pending.all ? quoteAll(from,to,stock,rates) : exchangeQuote(from,to,debit,stock);
      if(!live || live.debit!==debit || live.credit!==credit || pending.give!==live.give ||
        pending.get!==live.get || !sameFunds(pending.funds,stock.funds))return false;
      balance+=credit;
      if(!Number.isSafeInteger(balance))return false;
      seen.add(from);
      receipts.push({from,to,debit,credit,at});
    }
    const history=state.poe2Cards?.exchanges;
    return saveBinder({exchanges:[...receipts,...(Array.isArray(history)?history:[])]});
  }

  const collectible=id=>id===doubleResin.id?doubleResin:pool.get(id) || currencies.get(id);
  // This set's imprint stays the same when a card is opened in a later year.
  const firstSet={edition:"1st Edition",year:2026};
  const setImprint='<span class="uv-setline">'+firstSet.edition+' · '+firstSet.year+'</span>';
  // Collectors' numbers are printed labels, independent of ownership keys.
  // Keep the original numbers on older Standard and Holofoil copies.
  function serial(item,rank){
    if(item===doubleResin)return {mark:"1",total:"1"};
    if(mirrorFoil(item))return {mark:mirrorSeries.get(item.art),total:String(mirrorSeries.size).padStart(2,"0")};
    const slot=rank===2?specialOnly.indexOf(item.id):-1;
    if(slot>=0)return {mark:"S"+String(slot+1).padStart(2,"0"),total:specialOnly.length};
    return {mark:edition[item.id].mark,total:item.bonus?currencies.size-mirrorSeries.size:issueSize};
  }
  let edition,issueSize,catalogue,foilIds,vampireIds,foilSeries;
  function loadCatalog() {
    edition={...window.SSECardEdition};
    // Keep the printed numbers and binder capacity after retiring 467/468.
    issueSize=Math.max(...Object.values(edition).map(entry=>Number(entry.mark)));
    for(const item of currencies.values()){
      edition[item.id]={mark:item.mark,type:"Currency bonus",lore:"1 "+item.name,faction:"neutral"};
    }
    pool = new Map(window.SSEUniqueCatalog.map(item=>[item.id,item]));
    edition[doubleResin.id]={mark:"1",type:doubleResin.base,lore:"Six in one hand, seven in the other.",faction:"neutral"};
    catalogue=[...pool.values(),...currencies.values(),doubleResin];
    // Match the binder's Any foil checklist, including Mirror prints
    // stored as rank zero and catalogued cards whose drops are paused.
    foilIds=new Set(catalogue.filter(item=>finishes.some((_,rank)=>
      canPull(item,rank) && matchesFinish(item,rank,"foil"))).map(item=>item.id));
    vampireIds=new Set(catalogue.filter(item=>canPull(item,VAMPIRE)).map(item=>item.id));
    foilSeries=[
      ["holo","Holofoils","Ezomyte_Peak"],
      ["vampire","Vampire Foils","Atziris_Splendour"],
      ["corrupted","Corrupted Foils","Ervigs_Cane"],
      ["gold","Special Holofoils","Headhunter"],
      ["mirror","Mirror Foils","currency-mirror"]
    ].map(([id,name,example])=>{
      const rank=id==="mirror"?0:finishes.findIndex(f=>f.id===id);
      const items=catalogue.filter(item=>checklistFinish(item,rank) && matchesFinish(item,rank,id));
      return {id,name,example,rank,items};
    });
    syncMarket();
  }

  // Match the current plain listings without merging alternate versions or
  // changing the printed set. The original name/base wins if it reappears.
  const listingAliases=new Map([
    ["Horns_of_Bynden",["Horns of Brynden","Rusted Greathelm"]],
    ["Vow_of_Noama",["Vow of Naoma","Wayfarer Jacket"]],
    ["Irongrasp",["Irongrasp","Knight Armour"]],
    ["Killjoy",["Killjoy","Buckled Wraps"]],
    ["Midnight_Braid",["Midnight Braid","Linen Belt"]],
    ["Pragmatism",["Pragmatism","Maji Platemail"]],
    ["Umbilicus_Immortalis",["Umbilicus Immortalis","Rawhide Belt"]],
    ["Windripper",["Windripper","Greatbow"]]
  ]);
  // Still allow these known gaps during startup. An unavailable feed is
  // not evidence that every card needs an individual trade search.
  const knownGaps=new Set(["Belmunds_Bane","Palm_of_the_Dreamer","The_Gnashing_Sash","Thunderstep"]);
  const listingKey=(name,base,variant="")=>[name,base,variant].map(marketKey).join("|");
  function tradeValue(item){
    const quote=typeof cardTradeQuote==="function" && cardTradeQuote(item);
    if(!quote)return item.id==="Voices"?{source:"No price yet"}:undefined;
    const rates=currencyRates();
    const value=quote.amount*(rates[quote.unit]/SCALE);
    const div=quote.unit==="divine"?quote.amount:value*SCALE/rates.divine;
    const divine=Number.isFinite(div)?div:undefined;
    const price=divine>=1?{unit:"divine",amount:divine}:{unit:quote.unit,amount:quote.amount};
    return {value,divine,price,at:quote.at,source:amountText(price.unit,price.amount)+" · Cached"};
  }
  const usesTrade=item=>market.tradeIds.has(item.id);
  const cachedTrade=item=>usesTrade(item)?tradeValue(item):undefined;
  // Inspect and reveals join the same catalogue pass, never an extra
  // unidentified search for a jewel that already has a market price.
  const needsCardLookup=item=>market.gaps.has(item) && packPricesAvailable();
  function checkCardPrice(item){
    if(needsCardLookup(item))queueCardTrade(item,stillMissing,true);
  }
  function priceTable(feed) {
    const offers = new Map(), available = new Set();
    const tables=Object.entries(feed?.tables || {}).filter(([type,rows])=>type.startsWith("Unique") && Array.isArray(rows));
    // Old SSE caches only date the full table. Once dated rows arrive,
    // never renew a missing item's old price with the latest refresh time.
    const dated=tables.some(([,rows])=>rows.some(row=>row?.marketAt>0));
    const now=Date.now();
    let expires=Infinity;
    for(const [category,rows] of tables){
      // SSE merges earlier results into a refreshed table. Rows in one
      // response share a timestamp. A replacement must win even if it
      // has fewer listings, a changed ID, or is no longer present.
      const latest=dated?rows.reduce((at,row)=>row?.marketAt<=now?Math.max(at,row.marketAt):at,0):feed.fetchedAt;
      for(const row of rows){
        const observed=dated ? row?.marketAt : feed.fetchedAt;
        if(!(observed>0) || observed!==latest || observed>now || now-observed>=PRICE_LIFETIME)continue;
        if(!row?.name || !row.baseType || !Number.isFinite(row.divine) || row.divine<=0)continue;
        available.add(category);
        expires=Math.min(expires,observed+PRICE_LIFETIME);
        if(row.lowConfidence || !(row.listings>=5))continue;
        const key=listingKey(row.name,row.baseType,row.variant);
        const prev=offers.get(key);
        if(!prev || row.listings>prev.listings)offers.set(key,row);
      }
    }
    const items=new Map(), specials=new Map(), tradeIds=new Set(), gaps=new Set(), unlisted=new Map(), paused=new Map();
    let complete=true;
    const brackets=priceRanges(feed?.exaltedPerDivine);
    let hundredths=0, priced=0, fallback=0, traded=0;
    for(const item of pool.values()){
      const alias=listingAliases.get(item.id);
      // Voices alone needs an unidentified quote instead of the price
      // of a specific socket roll. Other cards use the exact plain listing.
      const row=item.id==="Voices"?undefined:
        offers.get(listingKey(item.name,item.base)) || (alias && offers.get(listingKey(...alias)));
      const cached=!row ? tradeValue(item) : undefined;
      if(!row){
        // A paused card can't drop, so nobody has to wait for its trade price.
        if(!available.size || !available.has(ninjaUniqueType(item.type) || "UniqueWeapons"))complete=false;
        else if(!pausedDrops.has(item.id))gaps.add(item);
      }
      if(!row && (gaps.has(item) || knownGaps.has(item.id) || cached))tradeIds.add(item.id);
      // Voices has no comparable identified price. Other exclusive cards
      // still use the normal market for sales, including historical prints.
      const offer=cached || row;
      const tier=offer?.divine>0 ? bands.findIndex(min=>offer.divine>=min) : item.tier ?? null;
      // Keep catalogue entries, serials and historical sale prices. Exclude
      // markets confirmed empty or without a usable price from every draw pool until a price returns.
      if(!row && typeof cardUnlisted==="function" && cardUnlisted(item)){
        unlisted.set(item.id,{tier,divine:offer?.divine,unlisted:true});
        continue;
      }
      if(pausedDrops.has(item.id)){
        paused.set(item.id,{tier,divine:offer?.divine});
        continue;
      }
      if(!canPull(item,0)){
        specials.set(item.id,{tier,divine:offer?.divine});
        continue;
      }
      if(cached?.divine>0)traded++;
      else if(row)priced++;
      else if(tier!==null)fallback++;
      const range=offer?.divine>0 ? brackets.ranges.findLast(row=>row.above?offer.divine>row.min:offer.divine>=row.min) :
        brackets.offline[tier??tierWeights.length];
      // Equal base weights can have different best-of odds within one band.
      (range.ids??=[]).push(item.id);
      range.count++;
      const {weight}=range;
      hundredths+=Math.round(weight*100);
      items.set(item.id,{tier,weight,divine:offer?.divine});
    }
    const total=hundredths/100;
    return {items,specials,total,priced,traded,tradeIds,gaps,unlisted,paused,complete,fallback,expires,brackets,exaltedPerDivine:feed?.exaltedPerDivine,league:feed?.league,at:feed?.fetchedAt,tables:feed?.tables};
  }
  function syncMarket() {
    // SSE refreshes hourly. Allow one missed refresh, then use the offline tiers.
    const league=typeof leagueId==="function" && activeGame()==="poe2" ? leagueId() : undefined;
    const revision=typeof cardPriceRevision==="number"?cardPriceRevision:0;
    const feed=typeof prices!=="undefined" && league &&
      prices.league===league && prices.fetchedAt>0 && prices.fetchedAt<=Date.now() &&
      Date.now()-prices.fetchedAt<PRICE_LIFETIME ? prices : null;
    if(market && Date.now()<market.expires && market.tables===feed?.tables && market.at===feed?.fetchedAt && market.league===league &&
       market.revision===revision && market.exaltedPerDivine===feed?.exaltedPerDivine && market.chaosPerDivine===feed?.chaosPerDivine)return false;
    market=priceTable(feed);
    market.mirror=mirrorTable(market);
    market.bestOfTwo=bestItemTable(market);
    market.bestOfThree=bestItemTable(market,3);
    market.league=league;
    market.revision=revision;
    market.chaosPerDivine=feed?.chaosPerDivine;
    return true;
  }
  function marketLabel(divine,rate){
    return divine>=1 || !(rate>0) ? amountText("divine",divine) : ex(divine*rate);
  }
  const marketRow=id=>market.items.get(id) ?? market.specials.get(id) ?? market.unlisted.get(id) ?? market.paused.get(id);
  function dropInfo(item) {
    if(item===doubleResin)return "67 Ex · Guaranteed in the 67 Pack";
    if(item.bonus){
      const rates=currencyRates(),bonus=currencyOdds(rates)[item.art],odds=currencyPackOdds(rates);
      return [bonus && chanceText(bonus)+" per bonus",odds && chanceText(odds[item.art])+" per Currency Pack draw",
        odds && chanceText(bestCurrencyOdds(odds,rates)[item.art])+" per best of 2"].filter(Boolean).join(" · ") || "Waiting for currency prices";
    }
    const trade=cachedTrade(item);
    const now=marketRow(item.id);
    if(pausedDrops.has(item.id))return "Drops paused";
    if(now.unlisted)return "No trade price · Currently out of packs";
    const price=trade?.source || (now.divine ? marketLabel(now.divine,market.exaltedPerDivine)+" market" : "");
    const chance=specialOnly.includes(item.id)?
      packs.filter(p=>p.special && (p!==mirrorPack || market.mirror.specials.has(item.id))).map(p=>
        p.name.replace(" Pack","")+(p===mirrorPack?" per item ":" ")+oneInText(finishPercent(p,2,1)/100)).join(" · "):
      pct(now.weight,market.total)+" regular · "+pct(market.bestOfTwo.items.get(item.id)?.weight,market.total)+" best of 2 · "+
      pct(market.bestOfThree.items.get(item.id)?.weight,market.total)+" best of 3";
    return (price?price+" · ":"")+chance;
  }
  // Report the actual draw tables, including the separate price pools for
  // best-of and Mirror rolls. Empty bands only change the displayed labels.
  function rangeChance(row,table){
    return row.ids.reduce((sum,id)=>sum+table.items.get(id).weight,0)/table.total;
  }
  function itemRateTable(title,rows,table,boost,rolls){
    const columns=boost?"<th>Regular</th><th>Best of "+rolls+"</th>":"<th>Weight</th><th>Per card</th><th>Any in range</th>";
    const body=rows.map(row=>{
      const regular=ratePercent(row.weight*row.count/table.total);
      const odds=boost?"<td>"+regular+"</td><td>"+ratePercent(rangeChance(row,boost))+"</td>":
        "<td>"+row.weight+"</td><td>"+ratePercent(row.weight/table.total)+"</td><td>"+regular+"</td>";
      return '<tr><th scope="row">'+esc(row.label)+'</th><td>'+row.count+'</td>'+odds+'</tr>';
    }).join("");
    return '<table><thead><tr><th>'+esc(title)+'</th><th>Cards</th>'+columns+'</tr></thead><tbody>'+
      (body || '<tr><td colspan="'+(boost?4:5)+'" class="uv-no-rates">No regular cards at these prices</td></tr>')+'</tbody></table>';
  }
  function currencyRateTable(list,odds,best){
    const headers=best?"<th>Draws 1–9</th><th>Draws 10–11</th>":"<th>Per bonus</th>";
    return "<table><thead><tr><th>Currency</th><th>Sell for</th>"+headers+"</tr></thead><tbody>"+
      list.map(u=>"<tr><td>"+esc(currency(u).name)+"</td><td>"+money(u,1)+"</td><td>"+ratePercent(odds[u])+"</td>"+
        (best?"<td>"+ratePercent(best[u])+"</td>":"")+"</tr>").join("")+"</tbody></table>";
  }
  let rateProduct;
  function rateSummary(p,stock){
    if(p===booster){
      // New boxes contain independent packs. The Currency Pack has no item.
      const noSpecial=boxContents.reduce((prob,id)=>{
        const pack=packs.find(candidate=>candidate.id===id);
        return pack===currencyPack?prob:prob*(1-finishPercent(pack,2)/100);
      },1);
      return [p.size+" packs · One box per week · Resets Monday at midnight",boxMix,[
        ["At least one Special Holofoil",ratePercent(1-noSpecial),"Per new box"],
        ["Guaranteed foils","2","From the Divine Pack"]
      ]];
    }
    if(p===currencyPack)return [(p.items+1)+" currency cards per pack","Draws 10–11 each keep the higher value of two rolls.",[]];
    const mirror=p===mirrorPack;
    const eligible=(mirror?market.mirror:market).specials.size;
    const foil=ratePercent((100-finishPercent(p,0))/100);
    const special=ratePercent(finishPercent(p,2,eligible)/100);
    const contents=p.items+" items + 1 bonus currency per pack";
    if(p===cowPack)return [contents,`Items 1–9 are Standard. On a miss (${100-p.vampire}%), the final item uses Standard Pack rates. Any foil includes Vampire and Special.`,[
      ["Vampire Foil",ratePercent(p.vampire/100),"One roll per pack · final card only"],
      ["Any foil",foil,"Final card · Special "+special]
    ]];
    const rule=mirror?p.minDiv+"+ Div base price":p.bestOf?"Best of "+p.bestOf+" on all "+p.items+" items":
      p.bestSlots?"Best of 2 on items 1–"+p.bestSlots.length+", then single rolls":
      "First today "+amountText(p.unit,p.dailyPrice)+(stock && stock.bountyDay===undefined?" (needs internet)":stock?.standardBought?" (used)":"")+", then "+amountText(p.unit,p.price);
    const scope=mirror?"Per item slot (1–"+p.items+")":"Item "+p.items+" only · Once per pack";
    const ruleText=mirror?"All four items are different foils. The price minimum applies before foil bonuses.":p.foilSlot?
      "Items "+p.foilSlot+"–"+p.items+" guaranteed foils. Only item "+p.items+" can be Special.":
      "Items 1–"+(p.items-1)+" are Standard.";
    return [contents+" · "+rule,ruleText+" Any foil includes Special.",[
      ["Any foil",foil,p.foilSlot?"Each of items "+p.foilSlot+"–"+p.items:scope],
      ["Special Holofoil",special,scope]
    ]];
  }
  function showHighlights(rows){
    find("highlights").innerHTML=rows.map(([label,value,scope])=>
      `<div><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(scope)}</small></div>`).join("");
  }
  function tierOdds() {
    const p=rateProduct || packs[0],mirror=p===mirrorPack;
    for(const button of find("ratepacks").querySelectorAll("button")){
      const product=offers.find(pack=>pack.id===button.dataset.ratePack);
      button.setAttribute("aria-pressed",String(p===product));
      button.querySelector("[data-rate-price]").innerHTML=packPrice(product);
    }
    const [contents,rule,highlights]=rateSummary(p,snapshot);
    find("ratecontents").textContent=contents;
    find("ratefinish").textContent=rule;
    const {low,high,offline}=market.brackets;
    const source=market.priced ?
      market.league+" · "+market.priced+" poe.ninja prices · "+new Date(market.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) :
      market.traded?market.league:"Offline tiers";
    find("basis").textContent=[source,market.traded && market.traded+" cached trade prices",market.fallback && market.fallback+" by PoE Ladder tier",
      offline.at(-1).count && offline.at(-1).count+" unranked",market.unlisted.size && market.unlisted.size+" unlisted"].filter(Boolean).join(" · ");
    const rates=currencyRates(),waiting=packUnavailable(p);
    find("ratecurrency").hidden=!!waiting || p!==currencyPack;
    find("ratedetails").hidden=!!waiting;
    find("detailname").textContent=p===currencyPack?"All currencies per draw":p===booster?"Box contents and bonus currency":
      mirror?"Base prices and eligible Specials":"Item chances by price range";
    find("drawnote").textContent=p===currencyPack?"Each percentage applies to one draw in the indicated group.":
      p===booster?"The box contains independent packs. Each bonus chance is per bonus roll.":
      "Per regular item draw, before foil bonuses. "+(p.bestSlots?"Best of 2 applies to items 1–7. Items 8–10 use Regular.":
      p.bestOf?"All items use Best of 3. Regular is a single roll for comparison.":"")+
      (p.special?" Special Holofoils use a separate pool.":"");
    showHighlights(waiting?[]:highlights);
    find("bonusroll").hidden=p===currencyPack || p===booster;
    const bonusTable=currencyRateTable(bonusUnits,currencyOdds(rates));
    find("currencyodds").innerHTML=bonusTable;
    find("tradesp").textContent=ratePercent(finishPercent(packs[0],2)/100*TRADE_FOIL_CHANCE/FOIL_CHANCE);
    find("packrates").innerHTML=packs.filter(p=>p!==currencyPack && p!==jesterPack).map(packRateRow).join("");
    const left=find("bands"),right=find("divbands");
    left.innerHTML=right.innerHTML="";
    find("rateoverview").hidden=!!waiting || p===currencyPack || p===booster;
    if(waiting){
      find("ratefinish").textContent=waiting;
    }else if(p===currencyPack){
      const odds=currencyPackOdds(rates),best=bestCurrencyOdds(odds,rates);
      const unit=find("rateunit").value;
      showHighlights([["Draws 1–9",ratePercent(odds[unit]),"Per draw · Single roll"],
        ["Draws 10–11",ratePercent(best[unit]),"Per draw · Best of 2"]]);
      const mid=Math.ceil(units.length/2);
      left.innerHTML=currencyRateTable(units.slice(0,mid),odds,best);
      right.innerHTML=currencyRateTable(units.slice(mid),odds,best);
    }else if(p===booster){
      left.innerHTML='<table><thead><tr><th>Box contents</th><th>Packs</th><th>Items</th><th>Currency</th></tr></thead><tbody>'+
        packs.map(pack=>{
          const count=boxContents.filter(id=>id===pack.id).length;
          if(!count)return "";
          return "<tr><th>"+pack.name+"</th><td>"+count+"</td><td>"+(pack===currencyPack?0:pack.items*count)+
            "</td><td>"+(pack===currencyPack?pack.items+1:1)*count+"</td></tr>";
        }).join("")+'</tbody></table><p class="uv-pack-rules">Each pack uses its own drop rates. Select a pack above to see its odds.</p>';
      right.innerHTML=bonusTable+'<p class="uv-pack-rules">Standard, Exalt and Divine each add one separate bonus roll. The Currency Pack has its own draw table.</p>';
    }else{
      const table=mirror?market.mirror:market;
      const rolls=rollsFor(p,1),boost=rolls>1?itemTableFor(p,1):null;
      const highRanges=mirror?high.filter(row=>row.min>=p.minDiv):high;
      const upper=itemRateTable(mirror?"Mirror · Base price":"1 Div and up",occupiedRanges(highRanges),table,boost,rolls);
      if(mirror){
        left.innerHTML=upper;
        const each=ratePercent(p.special/100/SPECIAL_INTERVAL);
        right.innerHTML=table.specials.size?'<table><thead><tr><th>Eligible Special Holofoils</th><th>Per slot</th></tr></thead><tbody>'+
          Array.from(table.specials.keys(),id=>'<tr><th scope="row">'+esc(pool.get(id).name)+'</th><td>'+each+'</td></tr>').join("")+
          '</tbody></table>':'<p class="uv-pack-rules">No eligible Special Holofoils at current prices.</p>';
      }
      else{
        left.innerHTML=itemRateTable("Under 1 Div & estimates",[...occupiedRanges(low,high[0]),...offline.filter(row=>row.count)],table,boost,rolls);
        right.innerHTML=upper;
      }
      const draw=boost || table;
      const valuable=[...draw.items.values()].reduce((sum,row)=>sum+(row.divine>=2?row.weight:0),0);
      find("ratetotal").textContent=table.items.size+" regular cards"+(p.special?" · "+table.specials.size+" Specials":"");
      find("oddsrule").textContent=boost?"Chance per price range before foil bonuses":"Per card = weight ÷ "+table.total.toLocaleString("en-US",{maximumFractionDigits:2});
      find("highrate").textContent="2+ Div per "+(boost?"boosted":"regular")+" draw · "+ratePercent(valuable/draw.total);
    }
  }
  function showRates(show) {
    if(show){
      for(const section of find("rates").querySelectorAll("details"))section.open=false;
      syncMarket();tierOdds();
    }
    hideHint();
    find("main").hidden=show;
    find("rates").hidden=!show;
    if(show){find("rates").scrollTop=0;find("return").focus({preventScroll:true});}
    else if(dialog.isConnected){openShop();find("odds").focus({preventScroll:true});}
  }

  // Only the final item can upgrade to Special in Standard, Exalt and Divine.
  // Divine also turns item 9 into a regular Holofoil without rerolling it.
  // Pack IDs also identify saved purchases and wrapper artwork.
  const mirrorPack={id:"mirror",name:"Mirror Pack",orb:"mirror",unit:"divine",price:100,items:4,minDiv:2,holo:95.95,special:4.05};
  // Mirror Packs keep the rules they were bought with: items of 3 Div or more,
  // and before those 5 Div or more, when the same one could come twice.
  const MIRROR_RULE=3,rareMirrorPack={...mirrorPack,minDiv:3},oldMirrorPack={...mirrorPack,minDiv:5,repeats:true};
  const isMirror=p=>p===mirrorPack || p===rareMirrorPack || p===oldMirrorPack;
  const mirrorOf=rule=>rule===MIRROR_RULE?mirrorPack:rule===2?rareMirrorPack:oldMirrorPack;
  // Currency's first card uses slot 0. Its last two draws are cards 10 and 11.
  const currencyPack={id:"currency",name:"Currency Pack",orb:"chaos",unit:"divine",price:2,items:10,bestSlots:[9,10]};
  const jesterPack={id:"jester",name:"67 Pack",items:1,holo:100,special:0};
  const cowPack={id:"cow",name:"CoW pack",unit:"exalted",price:185,items:10,vampire:8,
    holo:foils[0].weight/100,special:foils[1].weight/100};
  const packs=[
    {id:"standard",name:"Standard Pack",unit:"exalted",price:185,dailyPrice:100,items:10,holo:foils[0].weight/100,special:foils[1].weight/100},
    {id:"celestial",name:"Exalt Pack",orb:"exalted",unit:"divine",price:2,items:10,bestSlots:[1,2,3,4,5,6,7],holo:48.38,special:1.62},
    {id:"eclipse",name:"Divine Pack",orb:"divine",unit:"divine",price:4,items:10,bestOf:3,foilSlot:9,holo:95.95,special:4.05},
    currencyPack,mirrorPack,jesterPack,cowPack
  ];
  // The carton is taken from the front (last receipt) first. Keep the
  // Currency Pack at the back so a price refresh can't block the other 17.
  const boxContents=["currency",...Array(15).fill("standard"),"eclipse","celestial"];
  const boxMix="15 Standard · 1 Exalt · 1 Divine · 1 Currency";
  const booster={id:"booster",name:"Booster Box",unit:"divine",price:13,size:boxContents.length};
  const packRewards=new Map([
    ["WELCOME",{claim:"welcomeClaimed",packs:[...Array(10).fill("standard"),"celestial","eclipse"]}],
    ["TYBT",{claim:"tybtClaimed",packs:Array(3).fill("standard"),message:"3 Standard Packs added."}],
    ["BOOSTERBOX",{claim:"boosterBoxClaimed",box:true,message:"1 sealed Booster Box added to your Pack & Box Stash."}]
  ]);
  // The retired 67 Pack only comes from a reward code. It keeps a normal pack
  // receipt, but is never on sale.
  const offers=[...packs.filter(p=>p!==jesterPack),booster];
  // Pack prices follow the market slowly. Every Monday each one moves towards
  // what its cards are worth on average, divided by the part a pack gives back,
  // by at most 15% for each week since the last time. The first time, in a new
  // league and when these rules change, a price goes there at once. It also goes
  // up as far as needed when opening packs alone would make money.
  // Without prices or a clock the last ones stay.
  // The Special Holofoils, which packWorth leaves out, give an Exalt or Divine
  // Pack a tenth more. SPARE is how much more the cards may give back before the
  // price goes up between two Mondays.
  const PACK_RETURN={standard:.9,cow:.9,celestial:.85,eclipse:.83,mirror:.8,currency:.9,booster:.9},WEEKLY_MOVE=1.15,SPARE=.03,PRICE_RULES=3;
  let pricedDay;
  const roundPrice=(unit,n)=>unit==="exalted"?Math.max(5,Math.round(n/5)*5):n<10?Math.max(.1,Math.round(n*20)/20):n<20?Math.round(n*2)/2:Math.round(n);
  function followPrice(product){
    const {price:first,dailyPrice:deal,unit,id}=product;
    const now=()=>{const n=state.poe2Cards?.packPrices?.at?.[id];return Number.isFinite(n) && n>0 && n<1e8?roundPrice(unit,n):first;};
    Object.defineProperty(product,"price",{enumerable:true,get:now});
    if(deal)Object.defineProperty(product,"dailyPrice",{enumerable:true,get:()=>{const n=now();return n===first?deal:roundPrice(unit,n*deal/first);}});
  }
  for(const p of [...packs,booster])if(p.price)followPrice(p);
  // The chance that each item is in a pack of n different ones.
  function anyOf(rows,n){
    if(rows.length<=n)return rows.map(()=>1);
    const total=rows.reduce((s,r)=>s+r.weight,0),chance=t=>rows.map(r=>1-Math.exp(-r.weight/total*t));
    let low=0,high=1;
    while(chance(high).reduce((a,b)=>a+b,0)<n && high<1e9)high*=2;
    for(let i=0;i<60;i++){const mid=(low+high)/2;if(chance(mid).reduce((a,b)=>a+b,0)<n)low=mid;else high=mid;}
    return chance(high);
  }
  // What the cards of one pack are worth on average, in Exalted Orbs.
  function packWorth(p){
    const rates=currencyRates(),rate=market.exaltedPerDivine;
    const orbs=odds=>Object.entries(odds).reduce((n,[u,chance])=>n+chance*(rates[u] || 0)/SCALE,0);
    if(p===booster)return boxContents.reduce((n,id)=>n+packWorth(packs.find(q=>q.id===id)),0);
    const bonus=orbs(p===currencyPack?currencyPackOdds(rates):currencyOdds(rates));
    if(p===currencyPack){
      const odds=currencyPackOdds(rates);
      return bonus+(p.items-p.bestSlots.length)*orbs(odds)+p.bestSlots.length*orbs(bestCurrencyOdds(odds,rates));
    }
    const mean=({items,total})=>[...items.values()].reduce((n,r)=>n+r.weight*(r.divine || 0),0)*rate/total;
    // A foil pays more than the plain card. The Special Holofoils count as an
    // ordinary one: they come once in thousands of packs, are worth hundreds of
    // Divine Orbs, and would make every other pack dearer.
    const last=(table,item)=>{
      const part=rank=>finishPercent(p,rank,table.specials.size)/100;
      return item*(part(0)*finishBonus[0]+(part(1)+part(2))*finishBonus[1]+(p===cowPack?part(VAMPIRE)*finishBonus[VAMPIRE]:0));
    };
    if(p===mirrorPack){
      const rows=[...market.mirror.items.values()],got=anyOf(rows,p.items),each=rows.reduce((n,r,i)=>n+got[i]*r.divine,0)*rate/p.items;
      return bonus+p.items*last(market.mirror,each);
    }
    let sum=bonus;
    for(let i=1;i<p.items;i++)sum+=mean(itemTableFor(p,i))*(i===p.foilSlot?finishBonus[1]:1);
    return sum+last(market,mean(itemTableFor(p,p.items)));
  }
  // Called whenever the collection refreshes. It looks once a day and moves the prices
  // once a week.
  function pricePacks(){
    const day=cardDay();
    if(day===undefined || activeGame()!=="poe2" || !cardCacheReady())return false;
    const had=state.poe2Cards?.packPrices,known=Number.isSafeInteger(had?.day),fresh=known && had.league!==market.league,weeks=known?Math.round((nextMonday(day)-nextMonday(had.day))/6048e5):1;
    // The rules of December 2026 only changed what a Mirror Pack holds.
    const newer=!fresh && had?.rules!==PRICE_RULES,only=newer && had?.rules===2?mirrorPack:null,early=known && !fresh && weeks<1,wait=early && !newer;
    if(wait && pricedDay===day)return false;
    // Half a price list would make every pack look cheap.
    if(!(market.exaltedPerDivine>0) || !market.items.size || market.priced+market.traded<market.items.size*.9 || !currencyPackOdds())return false;
    const most=WEEKLY_MOVE**Math.min(10,weeks),at={};
    pricedDay=day;
    for(const p of [...packs,booster]){
      if(!PACK_RETURN[p.id])continue;
      const before=had?.at?.[p.id],cards=(p===mirrorPack && packUnavailable(p)?NaN:packWorth(p))/(p.unit==="divine"?market.exaltedPerDivine:1),worth=cards/PACK_RETURN[p.id],from=before>0?before:p.price;
      if(!Number.isFinite(worth) || worth<=0){if(before>0)at[p.id]=before;continue;}
      // Never so cheap that opening packs alone earns money.
      const least=cards/(PACK_RETURN[p.id]+SPARE),next=fresh || newer && (!only || p===only)?worth:early?Math.max(from,least):Math.max(least,Math.min(from*most,Math.max(from/most,worth)));
      at[p.id]=Math.round(next*1000)/1000;
    }
    if(wait && Object.entries(at).every(([id,n])=>n===had.at?.[id]))return false;
    try{saveBinder({packPrices:{day,league:market.league,rules:PRICE_RULES,at}});}
    catch(error){console.warn("Pack prices:",error.message);return false;}
    return true;
  }
  const packPrice=p=>money(p.unit,orderAmount(p,snapshot));
  const orderTotal=bill=>money(bill.unit,bill.cost/SCALE);
  // Legacy boxes do not have an inner pack type. Their 18 Standard
  // receipts and the original timing of their purchases remain unchanged.
  function packFor(box){
    const purchase=box?.purchase;
    const id=purchase?.type===booster.id?purchase.inside:purchase?.type;
    return packs.find(p=>p.id===id) || packs[0];
  }
  const queueFor=box=>box.purchase?.type===booster.id ? booster.id : packFor(box).id;
  // Slot zero is the independent currency bonus, even in a boosted item pack.
  const rollsFor=(product,slot)=>slot===0?1:product.bestOf || (product.bestSlots?.includes(slot)?2:1);
  function itemTableFor(product,slot){
    if(isMirror(product))return product===mirrorPack?market.mirror:mirrorTable(market,product.minDiv);
    const rolls=rollsFor(product,slot);
    return rolls===3?market.bestOfThree:rolls===2?market.bestOfTwo:market;
  }
  function bestItemTable(source,rolls=2){
    if(!source.total || (!source.priced && !source.traded)){
      return {items:source.items,total:source.total,specials:source.specials};
    }
    const weights=bestRollWeights(Array.from(source.items,([id,row])=>({
      id,value:row.divine||0,weight:row.weight
    })),source.total,rolls);
    const items=new Map();
    for(const [id,row] of source.items)items.set(id,{...row,weight:weights.get(id)});
    return {items,total:source.total,specials:source.specials};
  }
  // Use the base market price at opening, before any foil bonus. A missing
  // quote never qualifies, even for a Special ticket or an old offline tier.
  function mirrorTable(source,least=mirrorPack.minDiv) {
    const eligible=([,row])=>Number.isFinite(row.divine) && row.divine>=least;
    const items=new Map([...source.items].filter(eligible));
    const specials=new Map([...source.specials].filter(eligible));
    let total=0;
    for(const row of items.values())total+=row.weight;
    return {items,specials,total};
  }
  // A pack never holds the same item twice, as long as there are others.
  function without(table,taken){
    const items=new Map([...table.items].filter(([id])=>!taken.has(id))),specials=new Map([...table.specials].filter(([id])=>!taken.has(id)));
    let total=0;
    for(const row of items.values())total+=row.weight;
    return total?{items,specials,total}:table;
  }
  function packUnavailable(p,stock) {
    if(p===booster && stock && !realNow())return "Connect to the internet to buy.";
    if(p===booster && stock?.boxReset>realNow())return "Resets "+new Date(stock.boxReset).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"})+".";
    if(p===currencyPack && !currencyPackOdds())return (window.sseStartup?.standalone?"Waiting for all ":"Refresh Economy for all ")+units.length+" currency prices.";
    if(isMirror(p) && (!itemTableFor(p,1).total || !(market.exaltedPerDivine>0)))return "Waiting for prices of "+p.minDiv+" Div or more.";
    return "";
  }
  function finishPercent(p,rank,eligible=market?.specials?.size ?? specialOnly.length){
    if(p===cowPack)return rank===VAMPIRE?p.vampire:(1-p.vampire/100)*finishPercent(packs[0],rank,eligible);
    const special=p.special*eligible/SPECIAL_INTERVAL;
    return rank===2?special:rank===1?p.holo+p.special-special:100-(p.holo+p.special);
  }
  function packRateRow(p){
    const slot=p===cowPack?`Final item · ${p.vampire}% Vampire`:p===mirrorPack?"Each of "+p.items:p===jesterPack?"1 item":"Final item";
    const eligible=(p===mirrorPack?market.mirror:market).specials.size;
    const note=packUnavailable(p);
    const cells=note?'<td colspan="3">'+esc(note)+'</td>':[
      ratePercent(finishPercent(p,0)/100),ratePercent((100-finishPercent(p,0))/100),
      ratePercent(finishPercent(p,2,eligible)/100)
    ].map(label=>'<td>'+label+'</td>').join("");
    const guaranteed=p.foilSlot?'<tr><th scope="row">'+p.name+'</th><td>Item '+p.foilSlot+'</td><td>0%</td><td>100%</td><td>0%</td></tr>':"";
    return guaranteed+'<tr><th scope="row">'+p.name+'</th><td>'+slot+'</td>'+cells+'</tr>';
  }
  function packOdds(p){
    if(p===cowPack)return [["Vampire Foil",p.vampire+"%"],["Otherwise","Standard Pack rates"]];
    if(p===jesterPack)return [["Holofoil","100%"]];
    if(p===currencyPack)return [["Draws 1–9","By price"],["Last two","Best of 2"]];
    if(p===mirrorPack)return [["Base value",p.minDiv+"+ Div"],["Each Special","≈1/"+Math.round(100*SPECIAL_INTERVAL/p.special).toLocaleString("en-US")],["Otherwise","Holofoil"]];
    // A rounded percentage would make the rarest pulls read as zero.
    const chance=finishPercent(p,2);
    const oneIn=chance?"≈1/"+Math.round(100/chance).toLocaleString("en-US"):"—";
    return [["Standard",chanceText(finishPercent(p,0)/100)],
      ["Any foil",chanceText((p.holo+p.special)/100)],["Special Holofoil",oneIn]];
  }
  const packContents=p=>p===jesterPack?["The Double Resin","1 random item"]:p===currencyPack?["11 currency cards",units.length+" currencies"]:["1 currency card",p.items+" item cards"];
  const packOddsTitle=p=>p===jesterPack?"Random item":p===currencyPack?"Draw rules":p===mirrorPack?"Per item slot":"Final item odds";
  const packDetail=p=>p===jesterPack?"One per collection.":p===currencyPack?"High values are rarer.":p===mirrorPack?p.minDiv+" Div+ before foil · No repeats":
    p.foilSlot?"All 10 best of 3 · 2 foils":p.bestSlots?"Items 1–7 · Best of 2":"Items 1–"+(p.items-1)+" are Standard.";
  function describeWrapper(wrap,p){
    wrap.setAttribute("aria-description",packContents(p).join(" + ")+". "+packOddsTitle(p)+". "+
      packOdds(p).map(([label,percent])=>label+" "+percent).join(", ")+". "+packDetail(p));
  }
  const ex=n=>amountText("exalted",n);
  const finishBonus=[1,2,5,3,4.5];
  const fallbackOffers=[110,55,18,5,3,1];
  // Each sold copy keeps its own payout. Replaying a receipt or undoing a
  // linked trade never changes the currencies earned by another card.
  function addCredit(funds,credit,n){
    for(const u of units){
      const ticks=credit[u]*n;
      if(!Number.isSafeInteger(ticks) || !Number.isSafeInteger(funds[u]+ticks))return false;
      funds[u]+=ticks;
    }
    return true;
  }
  function exaltedTicks(base,bonus){
    const cents=Math.round((base+Number.EPSILON*base)*100);
    return Math.round((base<.01 ? Math.round(base*SCALE) : cents*(SCALE/100))*bonus);
  }
  function offerFor(item,rank) {
    const credit=wallet();
    if(item===doubleResin){
      // This figure is for display and binder sorting only. No wallet credit.
      return {amount:item.exalts,ticks:0,unit:"exalted",credit,source:"Collector value",priced:true,unavailable:"Not for sale"};
    }
    if(item.bonus){
      credit[item.art]=SCALE;
      return {amount:1,ticks:SCALE,unit:item.art,credit,source:"Currency card",priced:false};
    }
    // A saved pre-upgrade quote can still be shown while checking it, but
    // don't pay out an old quote or an estimate during the first pass.
    if(!cardCacheReady()){
      const gap=market.gaps.has(item) && packTradeState(item);
      if(!(market.at>=cardPriceStart()) || (gap && !gap.priced && !gap.unlisted))
        return {amount:0,ticks:0,unit:"exalted",credit,priced:false,unavailable:"Awaiting price check",source:"Price check"};
    }
    const trade=cachedTrade(item);
    const data=trade || marketRow(item.id);
    const rate=market.exaltedPerDivine;
    const value=trade?trade.value:data.divine*rate;
    const priced=Number.isFinite(value) && value>0;
    if(trade && !priced)return {amount:0,unit:"exalted",source:trade.source,priced:false,
      unavailable:trade.at?(window.sseStartup?.standalone?"Waiting for rates":"Refresh Economy"):trade.source};
    if(!priced && !data.unlisted && market.gaps.has(item))return {amount:0,ticks:0,unit:"exalted",
      credit,priced:false,unavailable:"Awaiting trade price",source:"Trade"};
    // Sub-Div offers keep the displayed Ex price and foil multiplier.
    // Value large offers in Divines first to avoid rounding a whole Divine
    // down to Exalts when the rate has more than two decimal places.
    const bonus=finishBonus[rank],base=priced ? value : fallbackOffers[data.tier] ?? 2;
    const perDiv=Math.round(rate*SCALE);
    const ticks=priced && safeAmount(perDiv) && data.divine*bonus>=1 ?
      Math.round(data.divine*bonus*perDiv) : exaltedTicks(base,bonus);
    if(!safeAmount(ticks))return {amount:0,unit:"exalted",source:"Price out of range",priced:false,
      unavailable:"Price out of range"};
    const source=trade ? trade.source : data.divine ? marketLabel(data.divine,rate)+" market"+(priced?"":" · estimated offer") :
      data.tier==null ? "Unpriced estimate" : "Tier estimate";
    const whole=safeAmount(perDiv)?Math.floor(ticks/perDiv):0;
    credit.divine=whole*SCALE;
    credit.exalted=whole?ticks-whole*perDiv:ticks;
    return {amount:ticks/SCALE,ticks,unit:"exalted",credit,source,priced};
  }

  function cardAmount(ticks){
    const exalts=ticks/SCALE,rate=market.exaltedPerDivine;
    return rate>0 && exalts>=rate?money("divine",exalts/rate):money("exalted",exalts);
  }
  // Value the currency in the same snapshot as Wallet. Selling still credits
  // one of the pictured currency per card, never an automatic exchange.
  function currencyPriceLine(item,quantity,compact,rates=currencyRates()){
    const unit=item.art,ticks=rates[unit]*quantity;
    const inDiv=unit==="divine" || (rates.divine && ticks>=rates.divine);
    const value=unit==="divine"?quantity:ticks/(inDiv?rates.divine:SCALE);
    const price=Number.isFinite(value) && value>0 ? money(inDiv?"divine":"exalted",value) :
      '<span class="uv-value-empty">No recent rate</span>';
    const payout="Pays "+amountText(unit,quantity);
    const label=compact?"":'<span class="uv-value-label">Market value</span>';
    const note=compact || unit===(inDiv?"divine":"exalted")?"":'<span class="uv-value-payout">'+esc(payout)+'</span>';
    return '<span class="uv-value-quote" title="'+esc(payout)+'">'+label+price+note+'</span>';
  }
  // A pull, the results grid and Inspect share one finish-adjusted price.
  // The sale review shows the actual currencies credited to the wallet.
  function cardPriceLine(item,rank,mode="cards",offer=offerFor(item,rank),quantity=1,rates){
    const compact=mode==="summary";
    if(item===doubleResin)return '<span class="uv-value-quote" title="67 Series · Cannot be sold or traded">'+
      (compact?"":'<span class="uv-value-label">Collector value</span>')+money("exalted",item.exalts)+'</span>';
    if(item.bonus)return currencyPriceLine(item,quantity,compact,rates);
    const trade=cachedTrade(item);
    if(offer.unavailable && !trade?.at && market.gaps.has(item)){
      const status=packTradeState(item);
      const note=status.unlisted?"No trade price":status.pending?"Checking trade…":status.blocked?"Trade blocked":
        window.navigator?.onLine===false?"Offline":status.queued?"Trade queued":
        status.retryAt>Date.now()?status.status+" · Retry scheduled":"Waiting for trade";
      return '<span class="uv-value-empty">'+esc(note)+'</span>';
    }
    if(offer.unavailable && !trade?.price){
      return '<span class="uv-value-empty">'+esc(offer.unavailable)+'</span>';
    }
    const estimated=!offer.priced && !offer.unavailable;
    const price=offer.unavailable ? money(trade.price.unit,trade.price.amount) : cardAmount(offer.ticks);
    const label=estimated?"Estimate":offer.unavailable?"Market value":"Sell value";
    const source=estimated ? offer.source :
      (trade?.at?"Trade":"poe.ninja")+" · "+new Date(trade?.at || market.at).toLocaleString();
    const bonus=rank && !offer.unavailable ? " · "+faceName(item,rank)+" ×"+finishBonus[rank] : "";
    const caption=compact ? (estimated?"≈":"") : '<span class="uv-value-label">'+label+'</span>';
    return '<span class="uv-value-quote" title="'+esc(source+bonus)+'">'+caption+price+'</span>';
  }
  // A tile from a raid can stand for several copies. It sells out with the last.
  const unsoldPull=(run,index)=>run.haul?.copies[index].find(c=>!c.sale) || run.cards[index];
  function paintPullPrices(){
    const run=packRun;
    if(!run?.cards)return;
    const sold=(run.haul?.cards || run.cards).filter(card=>card.sale).length;
    // Pack worth at current prices. While revealing it counts up beside the
    // sell value; on the summary it sits in the top bar.
    {
      const all=currencyRates(),summary=run.phase==="summary";
      // A raid shows its best pulls, but the total covers everything.
      const pulled=run.haul?.cards || run.cards;
      const shown=summary?pulled.length:Math.min(run.cards.length,(run.index??0)+1);
      let total=0,priced=0;
      for(const c of pulled.slice(0,shown)){
        const item=collectible(c.item),value=item && printValue(item,savedFinish(c),all);
        if(value!=null){total+=value;priced++;}
      }
      const scene=find("pack"),bar=scene.querySelector(".uv-pack-bar");
      let top=bar?.querySelector("[data-v-packworth]");
      if(run.haul){
        const each=find("hauleach"),node=find("haulworth");
        if(node){
          const html=priced?worthMoney(total):"Waiting for prices",share=priced?worthMoney(total/run.haul.packs):"—";
          if(node.innerHTML!==html)node.innerHTML=html;
          if(each && each.innerHTML!==share)each.innerHTML=share;
        }
      }else if(summary && bar && !top){
        bar.querySelector(".uv-audio-tools")?.insertAdjacentHTML("afterbegin",'<span class="uv-pack-worth" data-v-packworth></span>');
        top=bar.querySelector("[data-v-packworth]");
      }
      if(top){
        const html=summary && priced?'<small>Pack worth</small>'+worthMoney(total):"";
        top.hidden=!html;
        if(top.innerHTML!==html)top.innerHTML=html;
      }
      const running=scene.querySelector("[data-v-packrunning]");
      if(running){
        const html=!summary && priced?'<small>Pack so far</small>'+worthMoney(total)+'<span>'+shown+' of '+run.cards.length+'</span>':"";
        running.hidden=!html;
        if(running.innerHTML!==html)running.innerHTML=html;
      }
    }
    if(sold)find("pack").querySelector(".uv-pack-bar .uv-label").textContent=(run.haul?.cards || run.cards).length+" cards · "+sold+" sold";
    let rates;
    for(const node of find("pack").querySelectorAll("[data-pull-price]")){
      const c=unsoldPull(run,Number(node.dataset.pullPrice));
      const item=collectible(c.item),rank=savedFinish(c);
      const pick=node.closest("[data-pick]");
      if(item.bonus)rates??=currencyRates();
      if(pick && c.sale){
        if(!pick.disabled){
          pick.disabled=true;
          pick.setAttribute("aria-label",item.name+" · Sold");
          pick.querySelector(".uv-pack-stamp").textContent="Sold";
        }
        const html=item.bonus?currencyPriceLine(item,1,true,rates):payout(soldFunds(c.sale));
        if(node.innerHTML!==html)node.innerHTML=html;
        continue;
      }
      const offer=offerFor(item,rank),html=cardPriceLine(item,rank,run.phase,offer,1,rates);
      if(node.innerHTML!==html)node.innerHTML=html;
      if(!pick){
        const sell=find("sellpull");
        sell.hidden=item===doubleResin;
        sell.disabled=!!c.sale || !offer.ticks;
        run.shownTicks=offer.ticks;
        run.shownCredit=offer.credit;
        sell.title=sell.disabled?"":"Sell for "+fundsText(offer.credit);
        sell.textContent=run.confirmSale?"Confirm sale":"Sell now";
        sell.setAttribute("aria-describedby",run.confirmSale?"uv-pull-value uv-last-pull":"uv-pull-value");
        find("lastpull").hidden=find("keeppull").hidden=!run.confirmSale;
      }
    }
  }
  function sellPull(run){
    if(run!==packRun || run.phase!=="cards" || view || shop || find("sellpull").disabled)return;
    const c=run.cards[run.index],key=printKey(c.item,savedFinish(c));
    const quote=run.confirmSale || quoteSale(new Map([[key,1]]),snapshot,"stash",c);
    const same=quote && quote.lines[0].ticks===run.shownTicks && sameFunds(quote.credits,run.shownCredit);
    if(same && quote.last && !run.confirmSale){
      run.confirmSale=quote;
      paintPullPrices();
      find("keeppull").focus({preventScroll:true});
      return;
    }
    run.confirmSale=null;
    try {
      if(!same || !sellCards(quote)){
        refresh(true);
        showToast("Price or ownership changed. Check the updated offer.");
        return;
      }
    }catch(error){
      paintPullPrices();
      showToast(saveWarning(error)+" Your card and balance are unchanged.");
      return;
    }
    refresh(true);
    paintPackCount();
    showToast("Sold "+collectible(c.item).name+" for "+fundsText(quote.credits)+".");
    showPackCard(run,run.index+1);
  }

  // Keep today's names fixed even when the market, binder or stash changes.
  // Claims live on the original Standard receipts alongside normal sales.
  // Five requests a day: two of everyday cards, two good ones and one to chase.
  // Cards worth next to nothing are never asked for. The limits and what a
  // reroll costs first are in Divine Orbs, so they fit every league.
  const bountyMultiplier=3, bountyTiers=[
    {from:.07,to:.33,cost:.0335},{from:.07,to:.33,cost:.0335},
    {from:.33,to:1,cost:.1},{from:.33,to:1,cost:.1},
    {from:1,to:5,cost:.335}
  ],bountyCount=bountyTiers.length;
  function bountyCopies(stock,book,id){
    const owned=stock.counts.get(id)?.byFinish[0]?.length||0;
    const filed=book.locations.get(printKey(id,0))?.length||0;
    return {owned,loose:owned-filed};
  }
  // A card for one request. `have` prefers one that can be turned in now.
  function wantedCard(slot,seed,rows,used,have){
    const {from,to}=bountyTiers[slot],left=rows.filter(c=>!used.has(c.id));
    let list=left.filter(c=>c.divine>=from && c.divine<to);
    // With hardly any prices, the nearest ones have to do.
    if(!list.length)list=left.sort((a,b)=>Math.abs(Math.log(a.divine/from))-Math.abs(Math.log(b.divine/from))).slice(0,1);
    const ready=have?list.filter(c=>c.loose):[],spare=ready.filter(c=>c.owned>1);
    list=spare.length?spare:ready.length?ready:list;
    return list[mixSeed(seed)%list.length]?.id;
  }
  function bountyRows(stock,book){
    if(activeGame()!=="poe2" || !cardCacheReady() || !(market.exaltedPerDivine>0))return [];
    return [...market.items].filter(([,row])=>row.divine>0).map(([id,row])=>({id,divine:row.divine,...bountyCopies(stock,book,id)}));
  }
  function dailyBounties(stock,book){
    const board=state.poe2Cards?.bounties,day=cardDay();
    if(day===undefined)return;
    // A board from before the better requests stays only once it has paid.
    if(board?.day===day && Array.isArray(board.ids) && board.ids.length===bountyCount && (board.rule===2 || stock.claimedBounties.size) &&
       new Set(board.ids).size===bountyCount && board.ids.every(id=>pool.has(id)))return board;
    const rows=bountyRows(stock,book);
    if(rows.length<bountyCount)return;
    // Three you can turn in now, if you have such cards, and two to hunt for.
    const used=new Set();
    for(let slot=0;slot<bountyCount;slot++)used.add(wantedCard(slot,mixSeed(day/1000)+slot,rows,used,slot<3));
    const bounties={day,rule:2,ids:[...used],rerolls:Array(bountyCount).fill(0),seen:[]};
    saveBinder({bounties,playDay:day});
    return bounties;
  }
  // Another card for one request. The price doubles each time until midnight.
  function rerollCost(board,slot){
    const n=board.rerolls?.[slot],first=Math.max(5,Math.round(bountyTiers[slot].cost*market.exaltedPerDivine/5)*5);
    return first*2**(Number.isSafeInteger(n) && n>0?Math.min(n,40):0);
  }
  // What it takes from the wallet. Divine Orbs stand in, as in the shop.
  function rerollBill(board,slot,funds){
    const cost=rerollCost(board,slot)*SCALE,needed=Math.max(0,cost-(funds.exalted??0));
    if(board.rule!==2 || !cardCacheReady() || !safeAmount(cost))return;
    const swap=needed?swapFor("exalted",needed,funds):undefined;
    return {cost,needed,swap,ok:!needed || !!swap};
  }
  function rerollBounty(slot,cost){
    syncMarket();
    const board=state.poe2Cards?.bounties,day=cardDay(),stock=inventory(collectionReceipts());
    if(activeGame()!=="poe2" || day===undefined || board?.day!==day || !board.ids?.[slot] || stock.claimedBounties.has(board.ids[slot]))return false;
    const bill=rerollBill(board,slot,stock.funds);
    if(!bill?.ok || bill.cost!==cost)return false;
    const times=(board.rerolls?.[slot] || 0)+1,seen=[...(Array.isArray(board.seen)?board.seen:[]),board.ids[slot]],seed=mixSeed(day/1000)+slot+bountyCount*times;
    const rows=bountyRows(stock,readBinder(stock.counts)),pick=used=>wantedCard(slot,seed,rows,used,mixSeed(seed+7919)%2===0);
    // Nothing comes back the same day, unless there is nothing else left.
    const next=pick(new Set([...board.ids,...seen]));
    if(!next || !pool.has(next))return false;
    const at=Date.now(),{swap,needed}=bill,history=state.poe2Cards?.exchanges;
    // The wallet is counted from receipts. These say the same in every version:
    // the orbs changed first, then the price is gone, but for a dust of 1 tick.
    const paid=[...(swap?[{from:swap.from,to:"exalted",debit:swap.debit,credit:needed+swap.change,at}]:[]),
      {from:"exalted",to:"divine",debit:cost,credit:1,at,reroll:day},{from:"divine",to:"exalted",debit:1,credit:1,at,reroll:day}];
    const rerolls=Array.from({length:bountyCount},(_,i)=>i===slot?times:board.rerolls?.[i] || 0);
    return saveBinder({bounties:{...board,ids:board.ids.map((id,i)=>i===slot?next:id),rerolls,seen},exchanges:[...paid,...(Array.isArray(history)?history:[])]});
  }
  // All five done: a Divine Pack, once a day, saved like any other gift.
  const bountyPrize=day=>"b0a4d"+day.toString(16).padStart(59,"0");
  function finishBounties(board,claimed){
    if(board.rule!==2 || !board.ids.every(id=>claimed.has(id)) || rewardClaimed(bountyPrize(board.day)))return false;
    return grantReward({id:bountyPrize(board.day),start:0,end:0,items:{divine:1}},Date.now());
  }
  function bountyReward(id,offer){
    const rate=Math.round(market.exaltedPerDivine*SCALE);
    if(!cardCacheReady() || !safeAmount(rate) || !market.items.has(id) || !offer.priced || !safeAmount(offer.ticks))return;
    const unit=offer.ticks>=rate?"divine":"exalted";
    // Multiply the actual sell quote, then convert just once at wallet precision.
    const more=offer.ticks*bountyMultiplier;
    if(!safeAmount(more))return;
    const ticks=unit==="divine"?Math.round(more/rate*SCALE):more;
    if(safeAmount(ticks))return {unit,ticks};
  }
  function quoteBounty(id,stock){
    const board=state.poe2Cards?.bounties;
    if(!board || board.day!==cardDay() || !Array.isArray(board.ids) || !board.ids.includes(id) || stock.claimedBounties.has(id))return;
    const quote=quoteSale(new Map([[printKey(id,0),1]]),stock,"stash");
    if(!quote)return;
    const line=quote.lines[0],reward=bountyReward(id,line);
    if(!reward || !Number.isSafeInteger(stock.funds[reward.unit]+reward.ticks))return;
    quote.bounty=board.day;
    quote.credits=line.credit={...wallet(),[reward.unit]:reward.ticks};
    line.unit=reward.unit;
    return quote;
  }

  // Quotes bind to individual receipts, prices, and the last-copy warning.
  // No mutation until the confirmation has been checked against current data.
  function quoteSale(cart,stock,scope="all",pull) {
    syncMarket();
    const lines=[],credits=wallet();
    let quantity=0,last=0;
    const book=readBinder(stock.counts);
    for (const [key,n] of cart) {
      const print=book.prints.get(key);
      if (!print || !Number.isSafeInteger(n) || n<1) return;
      const {item,rank}=print;
      if(item===doubleResin)return;
      const copies=stock.counts.get(item.id).byFinish[rank];
      if (n>freeCopies(book,key,copies.length)) return;
      // A result-screen sale always includes this exact pull. Only currency
      // cards can add other loose copies from the same print.
      if(pull && (scope!=="stash" || cart.size!==1 || (n!==1 && !item.bonus) || !copies.includes(pull) || pull.sale))return;
      const {ticks,unit,credit,source,priced}=offerFor(item,rank);
      if(!ticks)return;
      const final=n===copies.length;
      if (final) last++;
      const filed=book.locations.get(key)||[], slot=filed[0];
      const loose=copies.length-filed.length;
      if((scope==="stash" && n>loose) || (scope==="binder" && n>filed.length))return;
      // A normal sale takes loose copies first. A binder sale names every
      // pocket it would empty so a changed placement invalidates the quote.
      let unfile=filed.slice(0,scope==="binder"?n:Math.max(0,n-loose));
      if(book.locked.has(key) && (Number.isInteger(scope) || unfile.length))return;
      if(Number.isInteger(scope)){
        if(!filed.includes(scope) || (n!==1 && !item.bonus))return;
        // Currency is sold loose first, including when opened from a pocket.
        unfile=item.bonus?[scope,...filed.filter(pos=>pos!==scope)].slice(0,unfile.length):[scope];
      }
      const sleeve=final ? sleeveFor(key).id : null;
      const fit=final && sleeve!=="bare" ? sleeveFitFor(key) : null;
      quantity+=n;
      if(!addCredit(credits,credit,n))return;
      const selected=copies.slice(-n);
      if(pull && !selected.includes(pull))selected[0]=pull;
      const loader=fit ? loaderFor(key,fit) : "";
      lines.push({key,item,rank,n,ticks,unit,credit,source,priced,slot,unfile,sleeve,fit,loader,final,copies:selected});
    }
    if (lines.length && units.every(u=>Number.isSafeInteger(stock.funds[u]+credits[u])))
      return {scope,pull,lines,quantity,last,credits,funds:stock.funds};
  }
  function sellCards(quote) {
    if (activeGame()!=="poe2" || !quote?.lines?.length) return false;
    const stock=inventory(collectionReceipts());
    const cart=new Map(quote.lines.map(line=>[line.key,line.n]));
    const live=quote.bounty ? quoteBounty(quote.lines[0].item.id,stock) : quoteSale(cart,stock,quote.scope,quote.pull);
    if (!live || live.bounty!==quote.bounty || live.lines.length!==quote.lines.length || !sameFunds(live.funds,quote.funds) ||
        !sameFunds(live.credits,quote.credits) || live.last!==quote.last) return false;
    for (const [i,line] of live.lines.entries()) {
      const before=quote.lines[i];
      if (line.ticks!==before.ticks || line.unit!==before.unit || !sameFunds(line.credit,before.credit) || line.final!==before.final || line.slot!==before.slot ||
          line.sleeve!==before.sleeve || line.fit!==before.fit || line.loader!==before.loader || line.source!==before.source ||
          line.unfile.length!==before.unfile.length || line.unfile.some((slot,j)=>slot!==before.unfile[j]) ||
          line.copies.some((card,j)=>card!==before.copies[j] || card.sale)) return false;
    }
    const slots={...state.poe2Cards?.slots}, sleeves=printSettings("sleeves");
    const sleeveFits=printSettings("sleeveFits"),sleeveLoaders=printSettings("sleeveLoaders");
    const at=Date.now();
    for (const line of live.lines) {
      for(const slot of line.unfile)delete slots[slot];
      if(line.final){
        for(const [slot,key] of Object.entries(slots))if(currentPrint(key)===line.key)delete slots[slot];
        delete sleeves[line.key];
        delete sleeveFits[line.key];
        delete sleeveLoaders[line.key];
      }
      for(const card of line.copies)card.sale=live.bounty ? {bounty:live.bounty,unit:line.unit,ticks:line.credit[line.unit],at} :
        line.item.bonus ? {unit:line.unit,amount:1,at} :
        {divines:line.credit.divine/SCALE,exaltedTicks:line.credit.exalted,at};
    }
    try { saveBinder({slots,sleeves,sleeveFits,sleeveLoaders}); }
    catch (e) {
      for(const line of live.lines)for(const card of line.copies)delete card.sale;
      throw e;
    }
    return true;
  }
  function soldFunds(sale){
    if(sale.bounty){
      if(!safeAmount(sale.ticks) || !["exalted","divine"].includes(sale.unit))return;
      return {divine:0,exalted:0,[sale.unit]:sale.ticks};
    }
    // Older receipts contain whole Exalts or just exaltedTicks.
    const whole=sale.divines??0;
    if(!Number.isSafeInteger(whole) || whole<0)return;
    const divine=whole*SCALE;
    const exalted=sale.exaltedTicks ?? (safeAmount(sale.exalts)?sale.exalts*SCALE:0);
    if(!Number.isSafeInteger(divine) || !Number.isSafeInteger(exalted) || exalted<0 || !(divine || exalted))return;
    return {divine,exalted};
  }
  // The price-change offer is for inventory from before this edition, even
  // when the receipt came from a gift. Freeze its value across future updates.
  const refundDivines=new Map([["eclipse",4],["celestial",2],["booster",13]]);
  const refundTicks=(id,count)=>Math.round(refundDivines.get(id)*SCALE*count/(id===booster.id?18:1));
  function newPurchase(type,fields){
    return refundDivines.has(type)?{type,edition:2,...fields}:{type,...(type===mirrorPack.id?{rule:MIRROR_RULE}:{}),...fields};
  }
  // Paid and reward boxes share the same sealed contents. Only a paid
  // order supplies a charge and a weekly reset on its first receipt.
  function sealedOrder(product,at,quantity=1,charge){
    return Array.from({length:quantity*(product.size || 1)},(_,i)=>{
      const receipt=newPurchase(product.id,i ? undefined : charge);
      // Seal a separate roll so a retry or reload cannot reroll the finish.
      if(product===cowPack)receipt.vampireRoll=crypto.getRandomValues(new Uint32Array(1))[0];
      if(product===booster)receipt.inside=boxContents[i%booster.size];
      // Tell a 67 Pack from a code apart from the free one the shop gave out.
      if(product===jesterPack)receipt.gift=true;
      return {at,uniqueBox:{seed:crypto.getRandomValues(new Uint32Array(1))[0],purchase:receipt}};
    });
  }
  function buyPack(id,payment) {
    if(activeGame()!=="poe2" || payment?.id!==id || payment.needed!==0)return false;
    const product=offers.find(p=>p.id===id);
    syncMarket();
    if(!product || packUnavailable(product))return false;
    const at=Date.now(),now=realNow(),day=cardDay(now),stock=inventory(collectionReceipts(),now);
    const live=paymentFor(product,stock,payment.quantity);
    if(!live || live.quantity!==payment.quantity || live.needed || live.unit!==payment.unit || live.cost!==payment.cost ||
       live.change!==payment.change || units.some(u=>live.debits?.[u]!==payment.debits?.[u]) ||
       !payment.funds || !sameFunds(live.funds,payment.funds))return false;
    // Only the first pack carries the order charge. With `debits`, inventory()
    // takes those, in every version, and the price is only a note.
    const charge={unit:live.unit,cost:live.cost,...(live.debits?{debits:live.debits,change:live.change}:{})};
    // Store the reset on the paid receipt. Opening, selling or trading
    // the contents cannot reset the limit. A failed save consumes nothing.
    if(product===booster)charge.nextBoxAt=nextBox(now,stock.boxReset);
    if(product.dailyPrice)charge.dealDay=day??0;
    const rows=sealedOrder(product,at,live.quantity,charge);
    return saveBinder({packs:[...rows,...timedCardPacks()],...(day===undefined?{}:{playDay:day})});
  }

  // Sector widths, the payout draw and the odds list all use these same
  // percentage points. Repeat the common packs around the wheel.
  const wheelSlices=[
    ["standard",15],["celestial",10],["standard",15],["eclipse",6],["currency",7],
    ["standard",15],["celestial",10],["standard",15],["eclipse",6],["mirror",1]
  ].map(([id,chance],i,entries)=>{
    const start=entries.slice(0,i).reduce((n,[,weight])=>n+weight,0);
    return {id,chance,start,end:start+chance,angle:(start+chance/2)*3.6};
  });
  const wheelPrizes=packs.map(p=>({...p,chance:wheelSlices.reduce((n,s)=>n+(s.id===p.id?s.chance:0),0)}))
    .filter(p=>p.chance).sort((a,b)=>b.chance-a.chance);
  const spinIndex=roll=>wheelSlices.findIndex(s=>roll/4294967296*100<s.end);
  function dailyPrize(day=cardDay()){
    return day===undefined?undefined:timedCardPacks().find(row=>row?.uniqueBox?.purchase?.spinDay===day)?.uniqueBox.purchase;
  }
  function claimSpin(){
    const at=Date.now(),day=cardDay();
    if(!cardsEnabled() || day===undefined || dailyPrize(day))return;
    // The pack seed is independent of the spin. Save the prize and the
    // daily limit together before any animation, even if the shop closes.
    const [roll,seed]=crypto.getRandomValues(new Uint32Array(2));
    const slice=spinIndex(roll);
    const purchase=newPurchase(wheelSlices[slice].id,{spinDay:day,slice});
    saveBinder({packs:[{at,uniqueBox:{seed,purchase}},...timedCardPacks()],playDay:day});
    return purchase;
  }

  function redeemReward(code) {
    if(activeGame()!=="poe2" || typeof code!=="string")return false;
    const token=code.trim().toUpperCase();
    const sleeve=CARD_SLEEVES.find(s=>s.code===token);
    if(sleeve){
      const claims=sleeveClaims();
      if(claims.includes(sleeve.id))return false;
      return saveBinder({claimedSleeves:[...claims,sleeve.id]});
    }
    const reward=packRewards.get(token);
    if(!reward || state.poe2Cards?.[reward.claim])return false;
    const at=Date.now();
    let rows;
    if(reward.box)rows=sealedOrder(booster,at);
    else {
      const seeds=crypto.getRandomValues(new Uint32Array(reward.packs.length));
      rows=reward.packs.map((type,i)=>({at,uniqueBox:{seed:seeds[i],purchase:newPurchase(type)}}));
    }
    return saveBinder({[reward.claim]:true,packs:[...rows,...timedCardPacks()]});
  }

  // The desktop host verifies the signature before passing the fixed feed to
  // this page. Interpret only known reward types, never remote markup or URLs.
  const giftProducts=new Map([
    ["standard",packs[0]],["exalt",packs[1]],["divine",packs[2]],
    ["currency",currencyPack],["mirror",mirrorPack],["booster",booster],["cow",cowPack],["jester",jesterPack]
  ]);
  // Older clients reject an entire feed on an unknown item. Each later reward
  // keeps its complete mixed bundle in a signed section those clients ignore.
  const giftSection=items=>Object.hasOwn(items,"jester")?"promoOffers":Object.hasOwn(items,"cow")?"cowOffers":"offers";
  const giftLimit=kind=>kind==="divines"?1000:kind==="exalts"?10000:kind==="booster"?10:kind==="jester"?1:giftProducts.has(kind)?100:0;
  // One 67 Pack per collection. A later code still pays everything else.
  function giftFor(items,stock){
    const {jester,...rest}=items;
    return stock.jesterClaimed ? rest : items;
  }
  const rewardToken=/^[A-Z0-9][A-Z0-9_-]{2,31}$/;
  const rewardClaimed=id=>state.poe2Cards?.rewardClaims?.some(row=>row.id===id);
  const rewardActive=(offer,now)=>offer.start<=now && (!offer.end || now<offer.end);
  function parseRewards(reply){
    const feed=JSON.parse(reply.data);
    if(!safeAmount(reply.now) || feed.version!==1 || !safeAmount(feed.revision) ||
        !Array.isArray(feed.offers) || feed.offers.length>256)throw Error("Invalid reward list");
    const rows=[],ids=new Set(),codes=new Set();
    for(const section of ["promoOffers","cowOffers","offers"]){
      const list=feed[section]===undefined?[]:feed[section];
      if(!Array.isArray(list))throw Error("Invalid reward list");
      rows.push(...list.map(offer=>[section,offer]));
    }
    if(rows.length>256)throw Error("Invalid reward list");
    for(const [section,{id,code,start,end,items}] of rows){
      if(typeof id!=="string" || !/^[a-f0-9]{64}$/.test(id) || ids.has(id) ||
          typeof code!=="string" || (code && (!rewardToken.test(code) || codes.has(code) ||
            packRewards.has(code) || CARD_SLEEVES.some(s=>s.code===code))) ||
          !Number.isSafeInteger(start) || start<0 || start>8640000000000000 ||
          !Number.isSafeInteger(end) || (end!==0 && (end<=start || end>8640000000000000)) ||
          !items || typeof items!=="object" || Array.isArray(items) || !Object.keys(items).length ||
          giftSection(items)!==section)
        throw Error("Invalid reward");
      for(const [kind,n] of Object.entries(items)){
        if(!safeAmount(n) || n>giftLimit(kind))throw Error("Invalid reward amount");
      }
      ids.add(id);
      if(code)codes.add(code);
    }
    return {...feed,offers:rows.map(row=>row[1]),now:reply.now,received:performance.now()};
  }
  function giftDescription(items){
    return Object.entries(items).map(([kind,n])=>{
      if(kind==="exalts" || kind==="divines")return n+(kind==="exalts"?" Ex":" Div");
      const p=giftProducts.get(kind);
      if(p===jesterPack)return p.name;
      return n+" "+p.name+(n===1?"":p===booster?"es":"s");
    }).join(" · ");
  }
  async function matchingReward(feed,token){
    const listed=feed.offers.find(r=>r.code===token);
    if(listed || !feed.offers.some(r=>!r.code))return listed;
    // Unlisted giveaways carry a digest only. The typed code stays local.
    const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
    const id=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
    return feed.offers.find(r=>!r.code && r.id===id);
  }
  function grantReward(offer,now,also={}){
    if(activeGame()!=="poe2" || !rewardActive(offer,now) || rewardClaimed(offer.id))return false;
    const stock=inventory(collectionReceipts()),{funds}=stock,items=giftFor(offer.items,stock);
    const {divines=0,exalts=0}=items,claim={id:offer.id,divines,exalts};
    if(!Object.keys(items).length || !validRewardClaim(claim) || !Number.isSafeInteger(funds.divine+divines*SCALE) ||
       !Number.isSafeInteger(funds.exalted+exalts*SCALE))return false;
    const at=Date.now(),rows=[];
    for(const [kind,n] of Object.entries(items)){
      const p=giftProducts.get(kind);
      if(p)rows.push(...sealedOrder(p,at,n));
    }
    // One write for the claim, wallet and every sealed receipt. saveBinder
    // rolls all three back on a failed write.
    return saveBinder({...also,rewardClaims:[...(state.poe2Cards?.rewardClaims || []),claim],
      packs:[...rows,...timedCardPacks()]});
  }

  const validBox = box => box && Number.isInteger(box.seed) && box.seed>=0 && box.seed<4294967296;
  function inventory(logs,now=realNow()) {
    const counts = new Map(), available = new Set(), trades = new Map();
    const claimedBounties=new Map(),day=cardDay(now);
    // Keep the ordering independent of the sale ledger and pack queue.
    const acquired=new Map();
    // Held receipts still count towards the sealed collection. Only the
    // unlocked queue can feed a shop shortcut, a tear or "Open next pack".
    const queue=new Map(),held=new Map(),cartons=[],loosePacks=[];
    const {funds,shown}=hiddenWallet();
    const grants=state.poe2Cards?.rewardClaims;
    if(Array.isArray(grants) && grants.length){
      const seen=new Set();
      for(const row of grants){
        if(!validRewardClaim(row) || seen.has(row.id))continue;
        seen.add(row.id);
        funds.divine+=row.divines*SCALE;
        funds.exalted+=row.exalts*SCALE;
      }
    }
    const exchanges=state.poe2Cards?.exchanges;
    if(Array.isArray(exchanges))for(const swap of exchanges){
      if(!swap || !units.includes(swap.from) || !units.includes(swap.to) || swap.from===swap.to ||
         !safeAmount(swap.debit) || !safeAmount(swap.credit))continue;
      funds[swap.from]-=swap.debit;
      funds[swap.to]+=swap.credit;
    }
    // Jewels bought and sold on the market, one row for each.
    for(const {ex} of gemTrades())funds.exalted+=ex*SCALE;
    let devVaalUsed = 0, sealed = 0, next, nextAt = Infinity, foils = 0, spares = 0, carton, boxReset=0, jesterClaimed=false, legacyPromo=false, standardBought=day===undefined;
    for (const row of logs) {
      const box = row?.uniqueBox;
      if (!validBox(box)) continue;
      // The original receipt survives opening, selling and trading, including in backups.
      if(box.purchase?.type===jesterPack.id){
        jesterClaimed=true;
        if(!box.purchase.gift)legacyPromo=true;
      }
      // Replay the paid receipt, never a free pack, wheel prize or carton slot.
      if(!standardBought && box.purchase?.type===packs[0].id && safeAmount(box.purchase.cost) &&
          (box.purchase.dealDay===undefined ? row.at>=day && bountyDay(row.at)===day : box.purchase.dealDay===day))standardBought=true;
      // Purchases keep their paid price when opened. A sale only pays while
      // its underlying receipt remains valid, including chained trade rewards.
      const {exalts:paid,debits,change}=box.purchase || {};
      if (debits && units.every(u=>Number.isSafeInteger(debits[u]??0) && (debits[u]??0)>=0) &&
          units.some(u=>debits[u]>0) && Number.isSafeInteger(change) && change>=0) {
        for(const unit of units)funds[unit]-=debits[unit]??0;
        funds.exalted+=change;
      } else if (safeAmount(paid) && safeAmount(paid*SCALE)) funds.exalted-=paid*SCALE;
      else if (units.includes(box.purchase?.unit) && safeAmount(box.purchase.cost)) funds[box.purchase.unit]-=box.purchase.cost;
      // A Booster Box is a contiguous batch. Its first receipt carries
      // the price and the physical state of the box, even after reload.
      const boxed=box.purchase?.type===booster.id;
      const returned=box.returned===true && !box.item && box.purchase?.edition==null && refundDivines.has(box.purchase?.type);
      if(boxed){
        // A date more than two weeks ahead came from a wrong Windows clock.
        if(box.purchase.cost && safeAmount(box.purchase.nextBoxAt) && !(box.purchase.nextBoxAt-now>15*86400000))boxReset=Math.max(boxReset,box.purchase.nextBoxAt);
        if(!carton || box.purchase.cost || row.at!==carton.at || carton.size>=booster.size){
          const stage=box.purchase.carton;
          carton={receipt:box.purchase,at:row.at,size:0,remaining:0,contents:[],packets:[],
            stage:stage==="bare" || stage==="open"?stage:"wrapped"};
        }
        carton.size++;
        if(returned){
          // Round once per physical box, including boxes opened from both
          // columns. Its paid receipt and weekly limit stay in the ledger.
          const count=carton.returned || 0;
          funds.divine+=refundTicks(booster.id,count+1)-refundTicks(booster.id,count);
          carton.returned=count+1;
          continue;
        }
        if(box.item)carton.stage="open";
        else {
          if(!carton.remaining)cartons.push(carton);
          carton.next=box;
          // Keep each column in its original order across reloads.
          carton.packets[carton.size-1]=box;
          carton.contents[carton.size-1]=packFor(box).id;
          carton.remaining++;
        }
      }
      if(returned){
        funds.divine+=refundTicks(box.purchase.type,1);
        continue;
      }
      if (!box.item) {
        sealed++;
        if(!boxed)loosePacks.push(box);
        // Boss receipts and timed receipts are separate newest-first queues.
        const at = Number.isFinite(row.at) ? row.at : 0;
        const locked=(boxed?carton.receipt:box).locked===true;
        if (!locked && at <= nextAt) { next = box; nextAt = at; }
        const id=queueFor(box);
        const group=locked?held:queue;
        const entry=group.get(id) || {count:0,at:Infinity};
        entry.count++;
        if(at<=entry.at){
          entry.next=box;entry.at=at;
          if(boxed)entry.carton=carton;
        }
        group.set(id,entry);
      } else {
        // Raid pay belongs to the opened pack, whatever happens to its cards.
        funds.exalted+=raidPayOf(box)*SCALE;
        const product=packFor(box);
        const accepts=product===currencyPack ?
          c=>currencies.has(c.item) && savedFinish(c)===0 :
          c=>pool.has(cardId(c.item));
        if(!accepts(box))continue;
        const at=Number.isSafeInteger(box.openedAt)?box.openedAt:Number.isFinite(row.at)?row.at:0;
        available.add(box);
        acquired.set(box,at+.5);
        if (Array.isArray(box.extraCards) && box.extraCards.length===product.items-1){
          // A previously opened pack has no bonus. Never mint one on reload.
          const bonus=box.bonus;
          if(bonus && bonus.seed===box.seed && !bonus.foil && (product===jesterPack ?
             bonus.item===doubleResin.id && savedFinish(bonus)===0 : currencies.has(bonus.item))){
            available.add(bonus);
            acquired.set(bonus,at);
          }
          for(const [i,card] of box.extraCards.entries())if(validBox(card) && accepts(card)){
            available.add(card);
            acquired.set(card,at+(i+1)/32);
          }
        }
      }
    }
    // The five inputs share a receipt ID. One carries the output. Removing an
    // input kill invalidates that trade and returns the surviving ingredients.
    // Set iteration also visits outputs, which can be traded again later.
    for (const box of available) {
      if (currencies.has(box.item)) continue;
      // Vaal Orb: the seed decides. A destroyed copy leaves the collection.
      // A Corrupted Foil replaces the copy. An orb paid from the wallet is
      // debited here. An orb paid with a Vaal Orb card marks that card spent.
      const vaal=box.vaal;
      if(vaal && pool.has(cardId(box.item)) && savedFinish(box)<2 && validBox(vaal)){
        if(vaal.paid==="wallet")funds.vaal-=SCALE;
        else if(vaal.paid==="dev")devVaalUsed++;
        const outcome=vaalOutcome(vaal.seed);
        if(outcome==="brick"){available.delete(box);continue;}
        const result=vaal.result;
        if(outcome==="foil" && validBox(result) && cardId(result.item)===cardId(box.item) &&
           result.corrupted===true && savedFinish(result)===CORRUPT && !available.has(result)){
          available.delete(box);
          available.add(result);
          acquired.set(result,acquired.get(box)??0);
          continue;
        }
      }
      const id = box.trade?.id;
      if (!id || typeof id!=="string") continue;
      const group = trades.get(id) || [];
      group.push(box);
      trades.set(id,group);
      if (group.length!==TRADE_SIZE) continue;
      const outputs = group.filter(b=>b.trade.result);
      const result = outputs[0]?.trade.result;
      if (outputs.length!==1 || !validBox(result) || !pool.has(cardId(result.item)) || available.has(result)) continue;
      for (const input of group) available.delete(input);
      available.add(result);
      acquired.set(result,Number.isSafeInteger(result.openedAt)?result.openedAt:Math.max(...group.map(b=>acquired.get(b)||0)));
    }
    for (const box of available) {
      const bonus=currencies.get(box.item);
      // A Vaal Orb card used on a card is gone. It never pays out.
      if(bonus?.art==="vaal" && box.spent)continue;
      if(bonus && box.sale?.unit===bonus.art && box.sale.amount===1){
        funds[bonus.art]+=SCALE;
        continue;
      }
      if (!bonus && box.sale) {
        const paid=soldFunds(box.sale);
        if(paid) {
          if(box.sale.bounty===day)claimedBounties.set(cardId(box.item),box.sale);
          funds.divine+=paid.divine;
          funds.exalted+=paid.exalted;
          continue;
        }
      }
      const count = counts.get(cardId(box.item)) || {copies:0, foil:0, best:0, versions:0, byFinish:[]};
      const rank = savedFinish(box);
      const copies = count.byFinish[rank] ??= [];
      if (copies.length && pool.has(cardId(box.item))) spares++;
      copies.push(box);
      count.best = Math.max(count.best,rank);
      count.versions |= 1 << rank;
      count.copies++;
      if (box.foil === true) {
        if (count.foil === 0) foils++;
        count.foil++;
      }
      counts.set(cardId(box.item), count);
    }
    const total=scrambled({sealed});
    for(const stack of [...queue.values(),...held.values()])Object.defineProperties(stack,Object.getOwnPropertyDescriptors(scrambled({count:stack.count})));
    return { acquired, counts, get sealed(){return total.sealed;}, next, foils, spares, queue, held, cartons, loosePacks, boxReset, jesterClaimed, legacyPromo, standardBought,
      bountyDay:day, claimedBounties, funds:shown, get balance(){return shown.exalted/SCALE;}, devVaalUsed };
  }

  function reward(seed, foilChance=FOIL_CHANCE, product=packs[0], table) {
    if(!table){
      syncMarket();
      table=product===mirrorPack?market.mirror:market;
    }
    if(!table.total)return;
    let rank=0;
    if(product!==packs[0]){
      const percent=seed/4294967296*100;
      rank=percent<product.holo?1:percent<product.holo+product.special?2:0;
    }else if(foilChance){
      rank=finishes.indexOf(rollFinish(seed * (FOIL_CHANCE/foilChance)));
    }
    // Reserve these positions only within the Special interval. Regular
    // cards and value-weighted trades cannot bypass the finish restriction.
    const exclusive=rank===2 && specialOnly[seed%SPECIAL_INTERVAL];
    const specials=table.specials || market.specials;
    if(exclusive && specials.has(exclusive)){
      const data=specials.get(exclusive);
      return {item:exclusive,foil:true,finish:"gold",draw:{tier:null,weight:1,total:specials.size,
        divine:data.divine,at:data.at??market.at,league:market.league}};
    }
    if(rank===2)rank=1;
    let ticket=mixSeed(seed)/4294967296*table.total;
    let item;
    for (const [id,drop] of table.items) {
      item=id;
      ticket-=drop.weight;
      if(ticket<0)break;
    }
    const drop=table.items.get(item);
    return {item,foil:rank>0,finish:finishes[rank].id,
      draw:{...drop,total:table.total,league:market.league,at:market.at}};
  }

  // Riskier trade-ins shift the regular item draw toward higher prices.
  // Halve the weight at half the average input value. Above that point
  // weight recovers smoothly, so more value always favours pricier items.
  // The trade's finish and the reserved Special tickets are independent.
  const tradeThresholds=[1,5,20];
  function tradeCredit(item,rank){
    const offer=offerFor(item,rank);
    return offer.priced && market.exaltedPerDivine>0 ? offer.ticks : 0;
  }
  function tradeTable(inputs){
    let ticks=0,unpriced=0;
    for(const box of inputs){
      const credit=tradeCredit(pool.get(cardId(box.item)),savedFinish(box));
      ticks+=credit;
      if(!credit)unpriced++;
    }
    const mean=ticks ? ticks/SCALE/market.exaltedPerDivine/TRADE_SIZE : 0;
    const items=new Map(),chances=tradeThresholds.map(()=>0);
    let total=0;
    for(const [id,drop] of market.items){
      // Never promote an unpriced output based on an offline tier.
      const price=Math.max(.001,drop.divine || 0);
      const weight=drop.weight/(1+(mean/(2*price))**2);
      total+=weight;
      items.set(id,{...drop,weight});
      tradeThresholds.forEach((min,i)=>{if(drop.divine>=min)chances[i]+=weight;});
    }
    return {market,items,ticks,unpriced,total,chances:chances.map(w=>w/total)};
  }

  // No card moves until confirmation. Re-read the logs in case a kill was
  // removed or the collection changed while the selection was on screen.
  function tradeCopies(inputs,review) {
    if (!cardCacheReady() || activeGame()!=="poe2" || inputs.length!==TRADE_SIZE || new Set(inputs).size!==TRADE_SIZE) return;
    const {counts} = inventory(collectionReceipts());
    const book=readBinder(counts),spending=new Set(inputs);
    for(const box of inputs){
      if (!pool.has(cardId(box.item)))return;
      const rank=savedFinish(box),copies=counts.get(cardId(box.item))?.byFinish[rank];
      const keep=book.locations.get(printKey(cardId(box.item),rank))?.length||1;
      if(!copies?.includes(box) || copies.filter(copy=>!spending.has(copy)).length<keep)return;
    }
    syncMarket();
    const table=tradeTable(inputs);
    if(review && (review.market!==table.market || review.ticks!==table.ticks || review.unpriced!==table.unpriced))return;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const result = {seed,openedAt:Date.now(),...reward(seed,TRADE_FOIL_CHANCE,packs[0],table)};
    const id = crypto.randomUUID();
    const previous = inputs.map(box=>box.trade);
    inputs.forEach((box,i)=>{ box.trade = i===0 ? {id,result} : {id}; });
    try { save(); }
    catch (error) {
      inputs.forEach((box,i)=>{
        if (previous[i]===undefined) delete box.trade;
        else box.trade=previous[i];
      });
      throw error;
    }
    return result;
  }

  // Vaal Orbs on hand: unsold Vaal Orb cards first, then whole orbs in the
  // wallet, then a local test pool that only a personal launcher can grant.
  function devVaalGrant(){
    const n=window.sseStartup?.devVaalOrbs;
    return Number.isSafeInteger(n) && n>0 && n<=100000 ? n : 0;
  }
  function vaalOrbs(inv){
    const cards=(inv.counts.get(currency("vaal").id)?.byFinish[0] || []).filter(box=>!box.sale && !box.spent);
    const wallet=Math.max(0,Math.floor(inv.funds.vaal/SCALE));
    const dev=Math.max(0,devVaalGrant()-(inv.devVaalUsed||0));
    return {cards,wallet,dev,total:cards.length+wallet+dev};
  }
  // Any Standard or Holofoil copy that isn't already corrupted, the binder copy included.
  function vaalTargets(id,rank,counts){
    const item=pool.get(id);
    if(!item || item.bonus || item===doubleResin || rank>1 || !canPull(item,rank))return [];
    return (counts.get(id)?.byFinish[rank] || []).filter(box=>!corrupted(box) && !box.trade && !box.sale);
  }
  // An orb can destroy a card, so a locked one needs a copy outside the binder.
  const vaalLocked=(id,rank,inv)=>freeCopies(readBinder(inv.counts),printKey(id,rank),inv.counts.get(id)?.byFinish[rank]?.length||0)<1;
  const vaalReady=(id,rank,inv)=>vaalTargets(id,rank,inv.counts).length>0 && !vaalLocked(id,rank,inv) && vaalOrbs(inv).total>0;
  // Re-read the receipts so a removed kill or sale can never be spent twice.
  function vaalCopy(id,rank){
    if(!cardCacheReady() || activeGame()!=="poe2")return;
    const inv=inventory(collectionReceipts());
    if(!vaalReady(id,rank,inv))return;
    const box=vaalTargets(id,rank,inv.counts).at(-1),orbs=vaalOrbs(inv);
    const seed=crypto.getRandomValues(new Uint32Array(1))[0];
    const outcome=vaalOutcome(seed),at=Date.now();
    const vaal={seed,at};
    const orb=orbs.cards.at(-1);
    if(orb)orb.spent={at};
    else vaal.paid=orbs.wallet>0?"wallet":"dev";
    if(outcome==="foil")vaal.result={item:box.item,foil:true,finish:"corrupted",seed,openedAt:at,corrupted:true};
    box.vaal=vaal;
    try { save(); }
    catch(error){ delete box.vaal; if(orb)delete orb.spent; throw error; }
    return outcome;
  }

  let styleReady;
  function ensureStyles() {
    if (styleReady) return styleReady;
    if (document.getElementById("unique-vault-css")) return Promise.resolve();
    styleReady = new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.id = "unique-vault-css";
      link.href = "unique-vault.css";
      link.onload = resolve;
      link.onerror = () => {
        link.remove();
        styleReady = null;
        reject(new Error("Could not load the unique collection styles"));
      };
      document.head.appendChild(link);
    });
    return styleReady;
  }


  // Preserve existing seeds and the last card's full receipt. All four Mirror
  // slots roll against the same filtered snapshot, including the Special draw.
  function packCards(seed,product=packs[0],chances,odds,vampireRoll) {
    syncMarket();
    if(packUnavailable(product))return;
    if(product===currencyPack){
      odds??=currencyPackOdds();
      if(!odds)return;
      const best=bestCurrencyOdds(odds);
      // The first receipt uses the original seed. Salt every other draw,
      // including the last, while preserving the outer receipt's seed.
      return Array.from({length:product.items},(_,i)=>{
        const slotOdds=product.bestSlots.includes(i+1)?best:odds;
        const roll=currencyCard((seed+Math.imul(i+1,0x9e3779b9))>>>0,slotOdds);
        if(chances)chances[i+1]=slotOdds[collectible(roll.item).art];
        if(i===product.items-1)roll.seed=seed;
        return roll;
      });
    }
    const mirror=isMirror(product),taken=new Set();
    const vampire=product===cowPack && vampireRoll/4294967296<cowPack.vampire/100;
    const cards=[];
    for(let i=1;i<=product.items;i++){
      const last=i===product.items;
      const offset=(seed+Math.imul(i,0x9e3779b9))>>>0;
      const cardSeed=last?seed:mirror?mixSeed(offset):offset;
      const roll=last || mirror;
      // Only upgrade normal item selection. Finish and Special tickets still
      // use the original roll, even for the last guaranteed Divine foil.
      const table=mirror && !product.repeats?without(itemTableFor(product,i),taken):itemTableFor(product,i);
      // A hit draws from the regular pool, never the reserved Special tickets.
      const upgrade=last && vampire;
      const {draw,...card}=reward(cardSeed,roll && !upgrade?FOIL_CHANCE:0,roll && product!==cowPack?product:packs[0],table);
      taken.add(card.item);
      if(upgrade){
        card.finish=finishes[VAMPIRE].id;
        card.foil=true;
      }else if(i===product.foilSlot){
        card.finish=finishes[1].id;
        card.foil=true;
      }
      if(chances){
        const finish=roll?finishPercent(product,savedFinish(card),table.specials.size)/100:1;
        chances[i]=finish*draw.weight/draw.total;
      }
      const entry={seed:cardSeed,...card};
      if(last)entry.draw=draw;
      cards.push(entry);
    }
    return cards;
  }
  // Unwrapping and lifting the lid only advance the presentation. No
  // purchases, draws or new seeds are created by either gesture.
  function advanceCarton(sealed,stage){
    if(activeGame()!=="poe2")return false;
    const carton=inventory(collectionReceipts()).cartons.find(c=>c.next===sealed);
    if(!carton || carton.receipt.locked || carton.stage!==stage || stage==="open")return false;
    const {receipt}=carton,previous=receipt.carton;
    receipt.carton=stage==="wrapped"?"bare":"open";
    try {save();}
    catch(error){
      if(previous===undefined)delete receipt.carton;
      else receipt.carton=previous;
      throw error;
    }
    return true;
  }
  // Draw a sealed receipt without saving it. The last card keeps the original
  // receipt shape, so old single-card rewards and trades need no migration.
  function drawPack(sealed,chances){
    const kind=packFor(sealed),promo=kind===jesterPack,product=kind===mirrorPack?mirrorOf(sealed.purchase?.rule):kind;
    const odds=promo?null:product===currencyPack?currencyPackOdds():currencyOdds();
    if(!promo && !odds)return;
    const cards=packCards(sealed.seed,product,chances,odds,sealed.purchase?.vampireRoll);
    if(!cards)return;
    const bonus=promo?{seed:sealed.seed,item:doubleResin.id,finish:"standard",foil:false}:currencyCard(sealed.seed,odds);
    if(chances)chances[0]=promo?1:odds[collectible(bonus.item).art];
    // Record each card's sell value in Divines at opening, for the Journal.
    // Display only: sales, trades and the wallet never read it.
    const rates=currencyRates();
    for(const c of [bonus,...cards]){
      const item=collectible(cardId(c.item)),value=item && printValue(item,savedFinish(c),rates);
      if(value!=null)c.worth=Math.round(value*1e6)/1e6;
    }
    const opened={...sealed,openedAt:Date.now(),...cards.at(-1),extraCards:cards.slice(0,-1),bonus};
    return opened;
  }
  const cardLevel=c=>({bonus:currencies.has(c.item),prized:prizedCard(c)});
  function cardHit(c,product){
    return raidHit(savedFinish(c),product.id,cardLevel(c));
  }
  // The same with your passives, card by card. The server works it out too.
  const hitCards=(product,cards)=>cards.map(c=>({name:cardId(c.item),finish:savedFinish(c),level:raidLevel(savedFinish(c),product.id,cardLevel(c))}));
  const passiveHits=(raid,product,cards,rule)=>packHits(raid,product.id,hitCards(product,cards),rule);
  function prizedCard(c){
    const item=collectible(cardId(c.item));
    return !!item && highDrop(pullCue(item,savedFinish(c)));
  }
  // Save opened packs, all of them or none. A raid is saved as waiting until
  // the server has counted it.
  function saveOpened(swaps,raid,tree=[],sockets={}){
    const previous=state.poe2Cards;
    for(const {log,opened} of swaps)log.uniqueBox=opened;
    if(raid)state.poe2Cards={...previous,dailyRaid:{id:raid,at:Math.min(...swaps.map(s=>s.opened.openedAt)),...(tree.length?{tree}:{}),...(Object.keys(sockets).length?{jewels:sockets}:{}),...(myClass()?{role:myClass()}:{})}};
    try { save(); }
    catch(error) {
      for(const {log,sealed} of swaps)log.uniqueBox=sealed;
      state.poe2Cards=previous;
      throw error;
    }
  }
  const openedCards=opened=>[opened.bonus,...opened.extraCards,opened];
  // Only a completed tear spends a pack.
  function collectPack(sealed,stock,chances,chosenReceipt) {
    if(!cardCacheReady() || activeGame()!=="poe2" || !sealed || sealed.item || sealed.returned)return;
    const receipts=collectionReceipts();
    const current=stock || inventory(receipts);
    if(queueFor(sealed)===booster.id){
      if(!current.cartons.some(c=>!c.receipt.locked && c.stage==="open" &&
        (chosenReceipt ? sealed===chosenReceipt && exposedPacks(c).includes(sealed) : c.next===sealed)))return;
    }else{
      // Only an explicit pick in the stash can override normal queue order.
      const expected=chosenReceipt??current.queue.get(queueFor(sealed))?.next;
      if(sealed.locked || sealed!==expected || !current.loosePacks.includes(sealed))return;
    }
    const log=receipts.find(row=>row?.uniqueBox===sealed);
    if(!log)return;
    const opened=drawPack(sealed,chances);
    if(!opened)return;
    saveOpened([{log,sealed,opened}]);
    return openedCards(opened);
  }
  // Open every chosen receipt in one save, with the same seeds and odds as
  // tearing them one by one. Either all of them open or none do.
  // Packs thrown at the boss save the damage they did and its pay with them.
  function collectPacks(chosen,fighting=false){
    if(fighting && state.poe2Cards?.dailyRaid)return;
    if(!cardCacheReady() || activeGame()!=="poe2" || !chosen?.length || new Set(chosen).size!==chosen.length)return;
    const receipts=collectionReceipts(),current=inventory(receipts);
    const ready=new Set(current.loosePacks.filter(box=>!box.locked));
    // Opening a whole box skips its wrapper and lid. An opened packet inside
    // already marks the box as open.
    for(const carton of current.cartons)if(!carton.receipt.locked)
      for(const box of carton.packets)if(box)ready.add(box);
    const logs=new Map(receipts.filter(row=>ready.has(row?.uniqueBox)).map(row=>[row.uniqueBox,row]));
    const packs=[];
    for(const sealed of chosen){
      const log=logs.get(sealed),chances=[];
      const opened=log && !sealed.item && !sealed.returned && drawPack(sealed,chances);
      if(!opened)return;
      packs.push({log,sealed,opened,chances,product:packFor(sealed),cards:openedCards(opened)});
    }
    // Passives add damage, but the pay stays that of the cards alone.
    const tree=fighting?fightTree():[],sockets=fighting?mySockets():[],jewels=sockets.filter(Boolean),counts=packCounts(packs),id=fighting?crypto.randomUUID():"";
    if(fighting)for(const pack of packs){
      const {opened,cards,product}=pack;
      pack.rule=tree.length?raidRule(product.id,tree,counts,jewels):null;
      pack.hits=passiveHits(id,product,cards,pack.rule);
      if(pack.rule)pack.effects=packEffects(id,product.id,hitCards(product,cards),pack.rule);
    }
    if(fighting)for(const {opened,cards,product,hits} of packs){
      opened.daily=1;
      // No saved pack may hold more than this.
      opened.raid=Math.min(100000,hits.reduce((n,h)=>n+h.damage,0));
      opened.raidPay=raidPay(cards.reduce((n,c)=>n+cardHit(c,product),0));
    }
    saveOpened(packs,id,tree,Object.fromEntries(sockets.flatMap((jewel,i)=>jewel?[[i,jewel.id]]:[])));
    return packs;
  }
  let view = null, focusReturn, tooltipTarget, surface, hoverTimer, printPreview;
  let motionPreference;
  const reduced = () => (motionPreference??=matchMedia("(prefers-reduced-motion: reduce)")).matches;
  // Only hand-controlled turns and tilt are opt-in. Flashes, particle loops
  // and automatic reveals still respect the system's reduced-motion setting.
  const instantTurns = () => reduced() && state.poe2SmoothTurns!==true;
  // Reduced card effects: the system's reduced-motion paths. Foils keep the
  // normal renderer, so prints look the same; only bursts and loops stop.
  // Hand-controlled turns keep following the system setting only.
  const lowEffects = () => state.poe2ReducedEffects===true;
  const effectsOff = () => reduced() || lowEffects();
  function syncTurns(){dialog?.toggleAttribute("data-smooth-turns",!instantTurns());}
  let packRun=null;
  // The desktop host can park a still-visible WebView off screen. Listen
  // for both signals, independently of the collection clock and price cache.
  // A minimized card window still counts as visible to the browser, so that
  // prices and earned packs go on. Only the drawing stops.
  const cardHidden=()=>document.hidden || (typeof companionVisible!=="undefined" && !companionVisible) ||
    (typeof windowMinimized!=="undefined" && windowMinimized);
  function onCardVisibility(listener,options){
    document.addEventListener("visibilitychange",listener,options);
    document.addEventListener("sse-companion-visibility",listener,options);
  }
  function syncCardVisibility(){
    if(!dialog?.isConnected)return;
    const hidden=cardHidden();
    dialog.toggleAttribute("data-paused",hidden);
    if(hidden)leaveHover();
    if(!hidden)packRun?.table?.wake();
    // Pages are not printed for 3D while nobody can see them.
    if(!hidden)primePages();
    if(!hidden && packRun?.resumeSpark){
      packRun.frame=requestAnimationFrame(packRun.resumeSpark);
      packRun.resumeSpark=null;
    }
  }
  // Separate printed faces keep the logo readable when the wrapper turns.
  const wrapArt=back=>`<span class="uv-wrapper-art ${back?"uv-foil-back":"uv-foil-front"}" aria-hidden="true">
    <span class="uv-wrap-image"></span>
    <span class="uv-creases"></span>${back?'<span class="uv-fin-seal"></span><span class="uv-back-print"></span>':""}
    <span class="uv-crimp"></span>
  </span>`;
  const packFace=back=>`<span class="uv-wrap-side${back?" uv-wrap-reverse":""}" aria-hidden="true">
    ${wrapArt(back)}
    <span class="uv-rip-cap"><span class="uv-crimp"></span></span>
    <span class="uv-rip-glint"></span>
  </span>`;
  // Viewing a shop product uses the same turn and lighting as a sealed
  // pack. Only unseal() attaches the tear gesture and a saved pack.
  function turnWrapper(wrap,film,allow,tap=false) {
    const restPitch=wrap.closest("[data-pack=booster]")?-15:3;
    const toggle=bindTurn(wrap,{
      allow,tap,
      back:()=>wrap.classList.contains("show-back"),
      flip:()=>{
        wrap.setAttribute("aria-pressed",String(wrap.classList.toggle("show-back")));
        film?.wake();
      },
      rotate:angle=>film?.turn(angle)
    });
    wrap.onkeydown=e=>{
      if((e.key==="Enter" || e.key===" ") && !e.repeat){
        e.preventDefault();toggle();
      }
    };
    const aim=(u,v)=>{
      if(film)film.aim(u,v);
      else{
        wrap.style.setProperty("--yaw",(-9+u*24)+"deg");
        wrap.style.setProperty("--pitch",(restPitch-v*12)+"deg");
      }
    };
    if(!film && !instantTurns())aim(0,0);
    wrap.onpointerleave=()=>{wrap.style.removeProperty("--reflection");aim(0,0);};
    wrap.addEventListener("pointermove",e=>{
      if(instantTurns() || e.pointerType==="touch" || wrap.classList.contains("tearing"))return;
      const r=wrap.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      wrap.style.setProperty("--reflection",(100*clamp01(1-x)).toFixed(1)+"%");
      aim(2*x-1,2*y-1);
    });
  }

  // Use the same half-turn for the wrapper mesh, its CSS fallback, and
  // both faces of a print. Pointer capture keeps the grip at the thin edge.
  function tapMirror(panel,host,e){
    const face=host.querySelector('.uv-card[data-faction="mirror"]');
    if(!face || opening || cardHidden())return false;
    if(face.classList.contains("uv-printed"))return press?.ripple(panel,host,e);
    // Without WebGL, clip two expanding highlights to the static glass.
    const img=face.querySelector(".uv-model img");
    if(!img?.naturalWidth)return false;
    const rect=img.getBoundingClientRect(),size=Math.min(rect.width,rect.height);
    const x=(e.clientX-rect.left-rect.width/2)/size;
    const y=(e.clientY-rect.top-rect.height/2)/size+.04;
    if(!(Math.hypot(x,1.15*y)<.3))return false;
    const parent=img.parentElement;
    parent.querySelector(".uv-water")?.remove();
    const lens=document.createElement("span");
    lens.className="uv-water";
    lens.style.width=Math.min(img.offsetWidth,img.offsetHeight)*.6+"px";
    lens.style.top=(parent.offsetHeight/2-.04*Math.min(img.offsetWidth,img.offsetHeight))+"px";
    for(const delay of [0,125]){
      const ring=document.createElement("i");
      ring.style.left=(.5+x/.6)*100+"%";
      ring.style.top=(.5+1.15*y/.6)*100+"%";
      lens.appendChild(ring);
      const wave=ring.animate([{transform:"scale(.04)",opacity:1},{transform:"scale(1.85)",opacity:0}],
        {duration:940,delay,fill:"forwards"});
      if(delay)wave.onfinish=()=>lens.remove();
    }
    parent.appendChild(lens);
    return true;
  }
  function bindTurn(host,{back,flip,allow=()=>true,rotate,tap=false,glassPanel,applyOrb}){
    let grip=null,frame=0,swallow=false;
    const pose=angle=>{
      host.style.setProperty("--hand-turn",angle*180+"deg");
      rotate?.(angle);
    };
    function clear(){
      cancelAnimationFrame(frame);
      if(!host.hasAttribute("data-turning"))return;
      host.style.removeProperty("--hand-turn");
      host.removeAttribute("data-turning");
      rotate?.(null);
    }
    function settle(start,end,change){
      if(change)flip();
      const at=performance.now();
      const step=now=>{
        const t=instantTurns()?1:clamp01((now-at)/210);
        if(t>=1 || !host.isConnected || !host.getClientRects().length)return clear();
        pose(end+(start-end)*(1-t)**3);
        frame=requestAnimationFrame(step);
      };
      step(at);
    }
    function toggle(){
      if(grip)return;
      clear();
      if(applyOrb && view?.holdingOrb)return;
      const at=Number(back());
      host.setAttribute("data-turning","");
      settle(at,1-at,true);
    }
    host.addEventListener("pointerdown",e=>{
      const target=e.target.closest("[data-uv-compare]") || host;
      const r=target.getBoundingClientRect();
      if(grip || e.button!==0 || !e.isPrimary || !r.width || !allow(e,r))return;
      clear();swallow=false;
      target.setPointerCapture(e.pointerId);
      grip={id:e.pointerId,x:e.clientX,width:r.width,start:Number(back()),target};
      window.addEventListener("blur",cancel);
    });
    const travel=e=>Math.max(-1,Math.min(1,(e.clientX-grip.x)/(.56*grip.width)));
    host.addEventListener("pointermove",e=>{
      if(e.pointerId!==grip?.id)return;
      if(!swallow && Math.abs(e.clientX-grip.x)<5)return;
      e.stopImmediatePropagation();
      if(!swallow){
        swallow=true;
        // A card keeps its live relief throughout the grip, including a cancelled turn.
        hideHint();press?.release();
        host.setAttribute("data-turning","");
      }
      grip.delta=travel(e);
      if(!instantTurns())pose(grip.start+grip.delta);
    },true);
    function cancel(){release();}
    function release(e){
      if(!grip || (e && grip.id!==e.pointerId))return;
      const {start,target,id}=grip;
      const delta=e?.type==="pointerup"?travel(e):0;
      const last=start+(grip.delta??delta);
      grip=null;
      window.removeEventListener("blur",cancel);
      if(target.hasPointerCapture(id))target.releasePointerCapture(id);
      if(!swallow && Math.abs(delta)<.05)return;
      host.setAttribute("data-turning","");
      swallow=true;
      const change=Math.abs(delta)>=.42;
      settle(last,start+(change?Math.sign(delta):0),change);
    }
    for(const name of ["pointerup","pointercancel","lostpointercapture"])host.addEventListener(name,release);
    host.addEventListener("dragstart",e=>e.preventDefault());
    host.addEventListener("click",e=>{
      if(applyOrb && view?.holdingOrb){
        e.stopImmediatePropagation();e.preventDefault();clear();applyOrb();return;
      }
      if(swallow && e.detail){
        e.stopImmediatePropagation();e.preventDefault();swallow=false;
      }else if(glassPanel && e.detail && !back() && !reduced() && tapMirror(glassPanel,host,e)){
        // Only the glass intercepts a tap. Dragging, the frame, the back
        // and keyboard activation keep their normal turn/advance behaviour.
        e.stopImmediatePropagation();e.preventDefault();
      }else if(tap){
        e.stopImmediatePropagation();toggle();
      }
    },true);
    host.addEventListener("keydown",e=>{
      if((e.key==="ArrowLeft" || e.key==="ArrowRight") && !e.repeat){
        e.preventDefault();e.stopPropagation();toggle();
      }
    });
    return toggle;
  }

  function endPack(onward=false) {
    const run=packRun;
    if(!run)return;
    if(run.phase==="summary")hideHint();
    run.pour?.stop();
    run.sleeve?.dispose();
    run.alerts?.dispose();
    packRun=null;
    dropPull();
    if(run.missed && dialog.isConnected)updateTime(run.missed);
    cancelAnimationFrame(run.frame);
    clearTimeout(run.timer);
    const scene=find("pack");
    press?.clear(scene);surface?.clear();
    scene.removeAttribute("data-from-box");
    scene.hidden=true;scene.replaceChildren();
    // The next pack covers the binder again at once. Don't draw it for that.
    if(onward===true)return;
    showBinder();
  }
  function showBinder(){
    dialog.classList.remove("uv-showing");
    find("main").hidden=false;
    if(!dialog.isConnected)return;
    if(binderLate)browse();
    printWaiting();
    primePages();
    (find("packpile").querySelector("[data-stack-open]") || find("latch")).focus({preventScroll:true});
  }

  // A raid leads back to the raid area, any other pack to the binder.
  function leavePack(){
    const together=!!packRun?.haul;
    endPack();
    if(together)openLobby();
  }

  function boxAction(carton){
    return carton.stage==="wrapped"?"Unwrap box":carton.stage==="bare"?"Lift lid":"Choose a pack";
  }
  // Peel, lift, fold the side wings in, then slide the tab between the
  // two back walls. Driving every fold from one value also lets it reverse.
  function poseCarton(wrap,position){
    const pull=clamp01(position),lift=clamp01(position-1),s=wrap.style;
    if(lift && !wrap.hasAttribute("data-lifted")){
      for(const face of wrap.querySelectorAll(".uv-box-print:empty")){
        const product=packs.find(p=>p.id===face.closest("[data-wrap]").dataset.wrap);
        if(product)tablePrint(face,product,true);
      }
    }
    s.setProperty("--peel",pull*100+"%");
    s.setProperty("--curl",Math.sin(pull*Math.PI));
    s.setProperty("--lift",lift);
    // Hold the flap out until both wings have cleared the rows and folded flat.
    s.setProperty("--lid-angle",90*smooth(0,.78,lift)+"deg");
    s.setProperty("--flap-angle",71*smooth(0,.39,lift)*(1-smooth(.55,.82,lift))+"deg");
    s.setProperty("--wing-angle",90*smooth(.39,.525,lift)+"deg");
    s.setProperty("--tab-angle",-177*(1-smooth(.08,.49,lift))+"deg");
    s.setProperty("--fold-gap",1.08*smooth(.42,.72,lift)+"cqw");
    s.setProperty("--rise",6.2*smooth(.52,.72,lift)*(1-smooth(.82,1,lift))+"cqw");
    wrap.toggleAttribute("data-lifted",lift>0);
    wrap.dataset.carton=pull<1?"wrapped":lift<1?"bare":"open";
  }
  function moveCarton(wrap,start,end,duration,done,active){
    const at=performance.now();
    function animate(now){
      if(!wrap.isConnected || (active && !active()))return;
      const t=instantTurns() || duration<=0?1:clamp01((now-at)/duration);
      poseCarton(wrap,start+(end-start)*t*t*(3-2*t));
      if(t<1)requestAnimationFrame(animate);
      else done();
    }
    animate(at);
  }
  // Purely visual. Reuse the shop's folding lid without advancing the
  // receipt, and restore the actual carton when leaving Inspect mid-turn.
  function previewLid(wrap,button,start=0){
    let live=true;
    const active=()=>live;
    const ready=()=>{
      button.disabled=false;
      button.textContent=wrap.dataset.carton==="open"?"Show closed box":"Inspect inside";
    };
    ready();
    button.onclick=()=>{
      const from=wrap.dataset.carton==="open"?2:wrap.dataset.carton==="bare"?1:0;
      const to=from===2?0:2;
      button.disabled=true;
      const finish=()=>moveCarton(wrap,1,to,to===2?1150:670,ready,active);
      if(from===1)finish();
      else moveCarton(wrap,from,1,from===2?1150:670,finish,active);
    };
    return ()=>{live=false;button.onclick=null;poseCarton(wrap,start);};
  }
  function tiltCarton(wrap,event,area=wrap){
    if(!event){
      for(const key of ["--reflection","--pitch","--yaw"])wrap.style.removeProperty(key);
      return;
    }
    if(instantTurns() || event.pointerType==="touch")return;
    const r=area.getBoundingClientRect();
    const x=clamp01((event.clientX-r.left)/r.width),y=clamp01((event.clientY-r.top)/r.height);
    wrap.style.setProperty("--reflection",(100*(1-x)).toFixed(1)+"%");
    wrap.style.setProperty("--yaw",(-10+16*(x-.5)).toFixed(1)+"deg");
    wrap.style.setProperty("--pitch",(-17-10*(y-.5)).toFixed(1)+"deg");
  }
  function unpackCarton(sealed,carton){
    const run=packRun={sealed,phase:"carton"},scene=find("pack");
    let stage=carton.stage,position=stage==="bare"?1:0,grip,busy=false;
    find("main").hidden=true;
    dialog.classList.add("uv-showing");
    scene.dataset.pack=booster.id;
    scene.dataset.step="carton";
    scene.hidden=false;
    scene.innerHTML=`
      <div class="uv-pack-bar">
        <button type="button" class="uv-back" data-v-packexit>Collection</button>
        <span class="uv-label">Booster Box · ${carton.remaining} sealed packs</span>
      </div>
      <div class="uv-carton-scene">
        <div class="uv-ripper" data-v-carton aria-hidden="true">
          <span class="uv-wrap-turn">${cartonArt(carton.remaining,false,carton.contents)}</span>
        </div>
        <div class="uv-pack-instructions">
          <p role="status" data-v-boxnote></p>
          <button type="button" class="uv-button uv-open" data-v-boxaction></button>
        </div>
      </div>`;
    const wrap=find("carton"),button=find("boxaction"),note=find("boxnote");
    find("packexit").onclick=endPack;
    function show(){
      note.textContent=stage==="wrapped"?"Pull the gold tab to the left.":"Lift the front flap to open the box.";
      button.textContent=boxAction({stage});
      poseCarton(wrap,position);
      busy=false;
    }
    function settle(progress,commit){
      busy=true;
      moveCarton(wrap,position+progress,position+Number(commit),commit?(1-progress)*(position?1150:670):240,()=>{
        if(packRun!==run)return;
        if(commit){
          try{
            if(!advanceCarton(sealed,stage)){endPack();refresh(true);return;}
          }catch{
            show();note.textContent="Couldn’t save. Your packs are safe. Try again.";return;
          }
          position++;
          stage=position===1?"bare":"open";
          effects.play(stage==="open"?"lid":"tear",{rate:.82+.08*Math.random()});
          refresh(true);
          if(stage==="open"){
            endPack();
            return unseal(booster.id,null,carton.receipt);
          }
        }
        show();
      });
    }
    button.onclick=()=>{
      if(busy || grip)return;
      settle(0,true);
    };
    wrap.onpointerdown=e=>{
      if(!e.isPrimary || e.button || busy || grip)return;
      e.preventDefault();
      wrap.setPointerCapture(e.pointerId);
      grip={id:e.pointerId,x:e.clientX,y:e.clientY,size:wrap.getBoundingClientRect().width,value:0};
    };
    wrap.onpointermove=e=>{
      if(busy)return;
      if(grip && grip.id===e.pointerId){
        const distance=stage==="wrapped"?grip.x-e.clientX:grip.y-e.clientY;
        grip.value=clamp01(distance/(grip.size*(stage==="wrapped"?.73:.52)));
        poseCarton(wrap,position+grip.value);
      }else if(!grip)tiltCarton(wrap,e);
    };
    wrap.onpointerleave=()=>{if(!grip)tiltCarton(wrap);};
    wrap.onpointerup=wrap.onpointercancel=wrap.onlostpointercapture=e=>{
      if(!grip || grip.id!==e.pointerId)return;
      const {value}=grip;
      grip=null;
      const released=e.type==="pointerup";
      settle(value,released && value>=.46);
    };
    show();
    button.focus({preventScroll:true});
  }
  // A missing category means the feed is incomplete. Don't turn an outage
  // into hundreds of trade queries or open a pack at fallback weights.
  function packPricesAvailable(){
    return market.complete && market.at>=cardPriceStart() && currencyRates().divine>0;
  }
  function stillMissing(item){
    if(!cardsEnabled())return false;
    syncMarket();
    return packPricesAvailable() && market.gaps.has(item);
  }
  // Share one view of the league's gaps between the queue, pack gate and checker.
  // With an incomplete feed we cannot tell a missing listing from an outage.
  function tradePass(){
    if(!packPricesAvailable())return null;
    const rows=[],missing=[];
    let conversion=0;
    for(const item of market.gaps){
      const row={item,...packTradeState(item)};
      rows.push(row);
      if(row.unlisted)continue;
      if(!row.priced)missing.push(row);
      else if(!pausedDrops.has(item.id) && !(marketRow(item.id)?.divine>0))conversion++;
    }
    // An item nobody sells needs a second look before it counts as unlisted.
    // The first is half the work, or the bar stands still for many minutes.
    const looked=missing.filter(row=>row.looked).length;
    return {rows,missing,conversion,done:rows.length-missing.length-conversion+looked/2};
  }
  // Schedule every unresolved entry through the same paced queue. The
  // popover observes this pass and never starts a request of its own.
  function packPriceStatus(pass=tradePass()){
    if(!pass)return;
    if(!pass.missing.length && !pass.conversion){
      if(!cardCacheReady())cardCacheReady(true);
      return;
    }
    if(!window.chrome?.webview || window.navigator?.onLine===false)return;
    for(const {item,retryAt,pending,blocked,queued} of pass.missing){
      if(!blocked && !pending && !queued && retryAt<=Date.now())queueCardTrade(item,stillMissing,true);
    }
  }

  const tearHint="Turn the pack over for odds. Drag across the top seam to open it.";
  function paintPriceCheck(pass){
    const loading=prices.status==="loading" || prices.filling;
    const total=pass?.rows.length||0;
    const blocked=pass?.missing.some(row=>row.blocked);
    const offline=window.navigator?.onLine===false;
    const percent=!pass || loading ? 0 : !total ? 100 : Math.floor(100*pass.done/total);
    const badge=find("checkcount");
    const text=offline || blocked || prices.error?"!":percent===100?"✓":percent+"%";
    if(badge.textContent!==text)badge.textContent=text;
    if(!find("pricepanel").matches(":popover-open"))return;

    const set=(key,value)=>{
      const el=find(key);
      if(el.textContent!==value)el.textContent=value;
    };
    const now=Date.now();
    const delay=at=>{
      if(at<=now)return "Due now";
      const seconds=Math.ceil((at-now)/1000);
      return (seconds>=3600?Math.floor(seconds/3600)+":":"")+clockTime(seconds%3600*1000);
    };
    const ninja=Math.max(prices.retryAt || 0,ninjaNextAt());
    const checking=pass?.missing.some(row=>row.pending);
    // Show the first eligible lookup, respecting the shared cooldown and
    // individual four-hour deadlines (including confirmed empty searches).
    const trade=total ? Math.max(cardTradeStart(),Math.min(...pass.rows.map(row=>row.retryAt))) : Infinity;
    const initial=!cardCacheReady();
    const state=offline?"Offline":loading?"Updating prices":blocked?"Trade paused":
      prices.error?"Market retry pending":!pass?"Waiting for prices":pass.conversion?"Waiting for rates":
      initial?"First price check":percent<100?"Checking trade":"Prices cached";
    set("checkstate",state);
    set("tradeprogress",percent+"%");
    const bar=find("tradebar");
    if(bar.value!==percent)bar.value=percent;
    set("nextninja",offline?"Offline":loading?"Checking…":delay(ninja));
    set("nexttrade",offline?"Offline":blocked?"Paused":checking?"Checking…":
      !pass?"After market check":!total?"No missing items":delay(trade));
    set("nextodds",offline?"On reconnect":initial?"After first check":
      loading || checking?"On new prices":delay(blocked?ninja:Math.min(ninja,trade)));
  }

  function positionPriceCheck(){
    const rect=find("pricecheck").parentElement.getBoundingClientRect();
    const panel=find("pricepanel");
    panel.style.setProperty("--price-top",Math.ceil(rect.bottom+9)+"px");
    panel.style.right=Math.max(10,innerWidth-rect.right)+"px";
  }
  function bindPriceCheck(){
    const panel=find("pricepanel");
    panel.onbeforetoggle=event=>{
      if(event.newState==="open"){hideHint();positionPriceCheck();}
    };
    panel.ontoggle=()=>{if(panel.matches(":popover-open"))paintPriceCheck(tradePass());};
  }

  function updatePackLock(){
    if(!cardsEnabled())return false;
    syncMarket();
    const pass=tradePass(),wasReady=cardCacheReady();
    packPriceStatus(pass);
    const locked=!cardCacheReady();
    paintPriceCheck(pass);
    if(!wasReady && !locked && exchange)updateTrade();
    if(find("packpicker")?.open && find("packpicker").stacks)paintRaidButton(find("packpicker"));
    if(lobby && lobby.locked!==locked)fillLobby();
    if(packRun?.phase==="sealed"){
      const tear=find("tear");
      const reason=locked?"The first price check must finish before you can open packs.":packUnavailable(packRun.product);
      const note=find("ripnote");
      if(!!reason!==tear.disabled || (reason && note.textContent!==reason))note.textContent=reason||tearHint;
      if(tear.disabled!==!!reason){
        tear.disabled=!!reason;
        tear.textContent=reason?"Pack sealed":"Tear open";
      }
      return !reason;
    }
    return !locked;
  }

  function uniqueSound(item,rank){
    // Match the sell value of one print, including its finish. Only use
    // observed prices. Checking an alert must never start a trade search.
    const quote=item===doubleResin?{value:item.exalts}:cachedTrade(item) || marketRow(item.id);
    const bonus=finishBonus[rank],rate=market.exaltedPerDivine;
    const divine=quote?.divine*bonus;
    if(Number.isFinite(divine) && divine>=1)return 6;
    const value=quote?.value ?? quote?.divine*rate;
    if(!Number.isFinite(value) || value<=0)return 0;
    const ticks=exaltedTicks(value,bonus),perDiv=Math.round(rate*SCALE);
    if(safeAmount(perDiv) && ticks>=perDiv)return 6;
    return ticks>=15*SCALE?1:3;
  }

  // Single, endgame currency drops. Keep saved clip keys and effects separate
  // from shared filter sound numbers. Later groups win on Reveal all.
  const cueGroups=[
    {key:7,name:"Uniques · Under 15 Ex",alert:3,example:"Bramblejack",fallback:0},
    {key:0,name:"Other tiers B–D",alert:2,visual:0,units:[
      "alch","regal","vaal","artificers","greater-orb-of-transmutation",
      "perfect-orb-of-transmutation","greater-orb-of-augmentation","greater-regal-orb","greater-jewellers-orb",
      "scrap","whetstone","etcher","bauble","gcp"]},
    {key:1,name:"Exalted & Chaos",alert:2,visual:1,units:["exalted","chaos"]},
    {key:8,name:"Uniques · 15 Ex to under 1 Div",alert:1,example:"Blackbraid",fallback:1},
    {key:5,name:"Tier A",alert:1,visual:0,units:[
      "chance","annul","perfect-orb-of-augmentation","perfect-regal-orb",
      "greater-exalted-orb","greater-chaos-orb","architects-orb"]},
    {key:9,name:"Uniques · 1 Div or more",alert:6,example:"Voices",fallback:2},
    {key:6,name:"Other tier S orbs",alert:6,visual:0,units:[
      "perfect-exalted-orb","perfect-chaos-orb","perfect-jewellers-orb",
      "fracturing-orb","orb-of-extraction"]},
    {key:2,name:"Divine Orb",alert:6,visual:2,units:["divine"]},
    {key:3,name:"Hinekora’s Lock",alert:6,visual:3,units:["hinekoras-lock"]},
    {key:4,name:"Mirror of Kalandra",alert:6,visual:4,units:["mirror"]}
  ];
  const cueByKey=new Map(cueGroups.map(c=>[c.key,c]));
  const cueByUnit=new Map(cueGroups.flatMap(c=>(c.units||[]).map(id=>[id,c])));
  const uniqueCues=new Map(cueGroups.filter(c=>c.example).map(c=>[c.alert,c]));
  function pullCue(item,rank=0){
    if(!item)return;
    return item.bonus?cueByUnit.get(item.art):uniqueCues.get(uniqueSound(item,rank)||3);
  }
  // Only a Sound 6 drop flashes white, independently of playback volume.
  const highDrop=cue=>cue?.alert===6;
  function lootColour(item,rank){
    if(mirrorFoil(item))return holoPalette(item).base;
    if(rank===VAMPIRE)return bloodmoonInk.base;
    if(rank===2)return "#ff5428";
    if(rank===1){
      const ink=holoPalette(item);
      return ink===neutralHolo?ink.low:ink.base;
    }
    return item.bonus?"#ffffff":"#ffb75c";
  }
  const cueTier=item=>item?.bonus?(cueByUnit.get(item.art)?.visual??0):-1;

  function topAlert(cards,start){
    let highlight=-1,priority=-1;
    for(let i=start;i<cards.length;i++){
      const group=pullCue(collectible(cards[i].item),savedFinish(cards[i]));
      if(!group)continue;
      const rank=cueGroups.indexOf(group);
      if(rank>priority){priority=rank;highlight=i;}
    }
    return {highlight,group:cueGroups[priority]};
  }

  // Look up shared local WAVs only when needed. No remote audio or filter paths.
  const profileAlerts=new Map();
  function profileAlert(number){
    if(!window.chrome?.webview)return null;
    if(!profileAlerts.has(number)){
      const clip=webviewJson({type:"poe2-card-alert",number},2000,"Local alert unavailable").then(data=>{
        if(!data?.audio)return null;
        const raw=atob(data.audio),bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        return {name:"Sound "+number,bytes:bytes.buffer,local:true};
      }).catch(()=>{
        // A slow reply must not replace this sound for the whole session.
        profileAlerts.delete(number);
        return null;
      });
      profileAlerts.set(number,clip);
    }
    return profileAlerts.get(number);
  }
  // Original chimes remain available when there is no local recording.
  function currencyChime(tier,sampleRate) {
    // [onset, frequency, decay length, intensity]
    const notes=[
      [[0,1174.66,.22,.55],[.026,1760,.23,.28]],
      [[0,783.99,.32,.61],[.055,1174.66,.48,.55]],
      [[0,293.66,.62,.46],[0,880,.52,.54],[.08,1174.66,.89,.74],[.19,1760,1.04,.5]],
      [[0,220,.62,.52],[0,659.26,.43,.64],[.075,987.77,.54,.58],[.17,1318.51,.65,.64],[.28,1975.53,1,.45]],
      [[0,146.83,1.38,.6],[0,587.33,.95,.53],[.078,880,1.27,.58],[.16,1174.66,1.54,.6],[.28,1479.98,1.46,.44],[.42,1760,1.58,.43],[.57,2349.32,1.68,.27]]
    ][tier];
    const samples=new Float32Array(Math.ceil(sampleRate*Math.max(...notes.map(n=>n[0]+n[2]))));
    for(const [at,hz,duration,intensity] of notes){
      const offset=Math.round(at*sampleRate);
      for(let i=0;i<samples.length-offset && i<duration*sampleRate;i++){
        const t=i/sampleRate,phase=2*Math.PI*hz*t;
        const decay=Math.exp(-5.8*t/duration);
        const body=Math.sin(phase)+.29*decay*Math.sin(2.007*phase)+.13*decay*decay*Math.sin(3.19*phase);
        samples[offset+i]+=.42*intensity*decay*body*Math.min(1,t/.003,(duration-t)/.024);
      }
    }
    return samples;
  }

  // Short table sounds, built in code like the chimes above. Each one is
  // rendered once and replayed at slightly different speeds.
  function tableSound(name,sampleRate) {
    const noise=seeded(name.length*7919+name.charCodeAt(0));
    let out;
    const length=seconds=>{out=new Float32Array(Math.ceil(sampleRate*seconds));};
    // A struck tone, optionally falling to a lower pitch.
    function ring(at,hz,decay,level,to=hz){
      let phase=0;
      const first=Math.round(at*sampleRate),count=Math.min(out.length-first,Math.ceil(decay*1.6*sampleRate));
      for(let i=0;i<count;i++){
        const t=i/sampleRate,fall=Math.exp(-4.2*t/decay);
        phase+=2*Math.PI*(to+(hz-to)*Math.exp(-9*t/decay))/sampleRate;
        out[first+i]+=level*fall*Math.sin(phase)*Math.min(1,t/.0016);
      }
    }
    // Filtered noise moving between two pitches. Grain breaks it into the
    // uneven crackle of foil or card.
    function hiss(at,seconds,level,from,to,{q=.8,grain=0,shape=u=>(1-u)**2}={}){
      let low=0,band=0,crack=1;
      const first=Math.round(at*sampleRate),count=Math.min(out.length-first,Math.ceil(seconds*sampleRate));
      const step=Math.max(1,Math.round(grain*sampleRate));
      for(let i=0;i<count;i++){
        const u=i/count,f=2*Math.sin(Math.PI*Math.min(sampleRate/7,from*(to/from)**u)/sampleRate);
        if(grain && i%step===0)crack=noise()**3*1.9+.12;
        low+=f*band;
        band+=f*(noise()*2-1-low-q*band);
        out[first+i]+=level*band*shape(u)*crack*Math.min(1,i/40,(count-i)/40);
      }
    }
    const peak={tick:.42,land:.6,jackpot:.8,tear:.72,crackle:.3,lid:.6,place:.4,gather:.62,fuse:.85,riser:.62,boom:.9,flick:.3}[name];
    if(!peak)return;
    if(name==="tick"){
      length(.06);
      hiss(0,.012,.9,3900,2400);ring(0,1870,.02,.5);ring(0,610,.034,.45);
    }else if(name==="land"){
      length(1.25);
      ring(0,140,.16,.6,85);
      [523.25,659.26,783.99,1046.5].forEach((hz,i)=>{ring(.02+i*.075,hz,.55+i*.12,.42);ring(.02+i*.075,hz*2.006,.3,.12);});
    }else if(name==="jackpot"){
      length(2.3);
      ring(0,120,.6,.8,46);
      [523.25,659.26,783.99,1046.5,1318.5,1568,2093].forEach((hz,i)=>{ring(.03+i*.08,hz,.9+i*.09,.4);ring(.03+i*.08,hz*2.006,.5,.13);});
    }else if(name==="tear"){
      // The seal gives, the foil rips along the seam and snaps free.
      length(.52);
      hiss(0,.05,.8,1500,3400,{grain:.002});
      hiss(.03,.31,1,2100,5400,{grain:.0042,shape:u=>(.35+.65*u)*(1-u**7)});
      hiss(.03,.3,.55,620,1500,{grain:.007,shape:u=>.5+.4*u});
      hiss(.33,.09,1.5,4800,1300);ring(.33,172,.11,.65,92);
    }else if(name==="crackle"){
      length(.09);hiss(0,.085,1,2600,3900,{grain:.005,shape:u=>1-u});
    }else if(name==="lid"){
      length(.4);
      hiss(0,.13,.8,900,320,{grain:.006});ring(.05,128,.16,.9,74);hiss(.05,.08,.7,1200,400);
    }else if(name==="place"){
      length(.12);
      hiss(0,.04,1,3000,900);ring(0,215,.05,.45,130);
    }else if(name==="gather"){
      // Follows the trade spiral: quicker and higher until the cards meet.
      length(1.5);
      hiss(0,1.47,.9,320,4200,{shape:u=>u**2.4*(1-u**24)});
      [.22,.5,.74,.94,1.1,1.23,1.33,1.41].forEach((at,i)=>ring(at,293.66*2**([0,3,5,7,10,12,15,17][i]/12),.26,.13+.035*i));
    }else if(name==="fuse"){
      length(1.5);
      ring(0,170,.62,1,44);hiss(0,.42,.9,2600,240);
      [1174.66,1760,2349.3].forEach((hz,i)=>ring(.03+i*.045,hz,.95,.17));
    }else if(name==="riser"){
      length(1.3);
      hiss(0,1.29,1,260,5200,{shape:u=>u**2.6});
      hiss(0,1.27,.8,1800,3600,{grain:.011,shape:u=>.12+.7*u**2});
    }else if(name==="boom"){
      length(1.4);
      ring(0,150,.85,1.1,38);hiss(0,.6,1,2400,170);hiss(0,.16,.9,5200,2600,{grain:.003});
    }else{
      length(.07);hiss(0,.055,1,4600,1900);ring(0,380,.02,.2);
    }
    // End every sound in silence, so none of them finish with a click.
    const fade=Math.round(sampleRate*.008);
    for(let i=0;i<fade;i++)out[out.length-1-i]*=i/fade;
    const top=out.reduce((n,v)=>Math.max(n,Math.abs(v)),0);
    return out.map(v=>v*peak/top);
  }
  // Uses the pack volume and sleeps when nothing is playing. Quiet sounds
  // give way first when many play at once.
  const effects=(()=>{
    let context,output;
    const buffers=new Map(),clips=new WeakMap(),recorded=new Map(),live=new Set();
    function volume(){
      try{
        const saved=localStorage.getItem("sse-card-volume");
        if(saved!==null && /^\d{1,3}$/.test(saved))return Math.min(100,Number(saved));
      }catch{}
      return 38;
    }
    function wake(){
      const level=volume();
      if(!window.AudioContext || !level)return;
      try{
        if(!context){
          context=new AudioContext({latencyHint:"interactive"});
          output=context.createGain();
          const limit=context.createDynamicsCompressor();
          limit.threshold.value=-8;limit.ratio.value=12;limit.attack.value=.002;limit.release.value=.12;
          output.connect(limit).connect(context.destination);
        }
        output.gain.value=level/100;
        context.resume().catch(()=>{});
        return context;
      }catch{return;}
    }
    function start(buffer,{gain=1,rate=1,pan=0,delay=0,group}={}){
      const node=context.createBufferSource(),level=context.createGain();
      const place=pan && context.createStereoPanner?context.createStereoPanner():null;
      node.buffer=buffer;node.playbackRate.value=rate;level.gain.value=gain;
      if(place){place.pan.value=pan;node.connect(level).connect(place).connect(output);}
      else node.connect(level).connect(output);
      const voice={node,level,group};
      live.add(voice);
      node.onended=()=>{
        node.disconnect();level.disconnect();place?.disconnect();
        live.delete(voice);
        if(!live.size && context.state==="running")context.suspend().catch(()=>{});
      };
      node.start(context.currentTime+delay);
    }
    function prepare(name){
      if(buffers.has(name))return;
      const samples=tableSound(name,44100),buffer=new AudioBuffer({length:samples.length,sampleRate:44100});
      buffer.copyToChannel(samples,0);
      buffers.set(name,buffer);
    }
    function play(name,options){
      if((live.size>=28 && !options?.group && options?.gain<.6) || !wake())return;
      prepare(name);
      start(buffers.get(name),options);
    }
    // Make these sounds ahead of a show, without waking the audio device.
    function ready(names){
      if(window.AudioBuffer && volume())names.forEach(prepare);
    }
    // Starting the audio takes a moment, so do it before the pack tears.
    function open(){
      if(!context && wake() && !live.size)context.suspend().catch(()=>{});
    }
    // The reward uses the same clip as the matching pull from a pack.
    async function alert(key){
      const cue=cueByKey.get(key);
      if(!cue || !wake())return;
      const file=await cueClip(key);
      let buffer;
      if(file){
        if(!clips.has(file))clips.set(file,context.decodeAudioData(file.bytes.slice(0)).catch(()=>null));
        buffer=await clips.get(file);
      }
      if(!wake())return;
      if(!buffer){
        const samples=currencyChime(cue.visual??cue.fallback,context.sampleRate);
        buffer=context.createBuffer(1,samples.length,context.sampleRate);
        buffer.copyToChannel(samples,0);
      }
      start(buffer);
    }
    // Recorded takes, such as a boss's own voice. Decoded without waking the
    // audio device, and never the same take twice in a row.
    async function record(name,takes){
      if(recorded.has(name) || !window.OfflineAudioContext)return;
      recorded.set(name,[]);
      const made=await Promise.all(takes.map(text=>new OfflineAudioContext(1,1,44100)
        .decodeAudioData(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer).catch(()=>null)));
      recorded.set(name,made.filter(Boolean));
    }
    function say(name,options){
      const takes=recorded.get(name);
      if(!takes?.length || !wake())return;
      if(takes.length>1)takes.push(...takes.splice(Math.floor(Math.random()*(takes.length-1)),1));
      start(takes.at(-1),options);
    }
    function hush(group){
      for(const voice of live)if(!group || voice.group===group){
        voice.level.gain.setTargetAtTime(0,context.currentTime,.008);
        // A sound scheduled for later never starts.
        try{voice.node.stop(context.currentTime+.05);}catch{}
      }
    }
    return {play,ready,open,record,say,hush,alert:key=>void alert(key).catch(()=>{}),level:()=>{
      if(output)output.gain.setTargetAtTime(volume()/100,context.currentTime,.014);
    }};
  })();

  // Only user-chosen clips are stored, locally, separate from the save.
  // Never access a file path from an item filter or download audio.
  async function cueFile(tier,write){
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open("sse-card-sounds",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("clips");
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const transaction=db.transaction("clips",write===undefined?"readonly":"readwrite");
        const store=transaction.objectStore("clips");
        const op=write===undefined?store.get(tier):write?store.put(write,tier):store.delete(tier);
        transaction.oncomplete=()=>resolve(op.result);
        transaction.onabort=()=>reject(transaction.error);
      });
    }finally{db.close();}
  }

  const cueClip=tier=>cueFile(tier).catch(()=>null).then(file=>file || profileAlert(cueByKey.get(tier).alert));

  // One player per opened pack. Delay audio initialization until a user
  // gesture, then stop work between pulls and close it on leaving the pack.
  // Pulls can come faster than their sounds finish, so each one rings out
  // under the next. Halving the earlier ones keeps the mix below clipping.
  function packAlerts(run){
    let context,output,waiting=null,volume=38;
    const voices=new Set();
    const key="sse-card-volume",clips=new Map(),buffers=new WeakMap();
    try{
      const saved=localStorage.getItem(key);
      if(saved!==null && /^\d{1,3}$/.test(saved))volume=Math.min(100,Number(saved));
    }catch{}
    const settings=find("soundpanel"),toggle=find("sounds"),slider=find("volume"),status=find("soundnote");
    function updateVolume(){
      slider.value=volume;
      find("loudness").textContent=volume?volume+"%":"Muted";
      toggle.title=volume?"Pack sounds · "+volume+"%":"Pack sounds muted";
      toggle.dataset.muted=String(!volume);
      if(output)output.gain.setTargetAtTime(volume/100,context.currentTime,.014);
    }
    function wake(){
      if(!window.AudioContext || run!==packRun)return;
      try {
        if(!context){
          context=new AudioContext({latencyHint:"interactive"});
          output=context.createGain();
          output.gain.value=volume/100;
          output.connect(context.destination);
        }
        // A suspend may still be in flight while the state reads "running".
        context.resume().catch(()=>{});
        return context;
      }catch{return;}
    }
    function rest(){
      if(!voices.size && !waiting && context?.state==="running")context.suspend().catch(()=>{});
    }
    function stop(){
      waiting=null;
      for(const {node,level} of voices){
        const now=context.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(0,now,.005);
        node.stop(now+.03);
      }
    }
    function load(tier){
      if(!clips.has(tier)){
        clips.set(tier,cueClip(tier));
      }
      return clips.get(tier);
    }
    // Replaced sounds come first, then the filter's own.
    function decode(file,ctx){
      if(!buffers.has(file))buffers.set(file,ctx.decodeAudioData(file.bytes.slice(0)).catch(()=>null));
      return buffers.get(file);
    }
    async function play(tier){
      // A card without a sound only cancels one that hasn't started.
      waiting=null;
      if(!volume || !cueByKey.has(tier) || run!==packRun)return;
      const ctx=wake(),token={};
      if(!ctx){if(settings.open)status.textContent="Audio is unavailable.";return;}
      waiting=token;
      const file=await load(tier);
      if(waiting!==token || run!==packRun || !volume)return;
      let buffer;
      if(file)buffer=await decode(file,ctx);
      if(waiting!==token || run!==packRun || !volume)return;
      if(!buffer){
        const group=cueByKey.get(tier);
        const samples=currencyChime(group.visual??group.fallback,ctx.sampleRate);
        buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate);
        buffer.copyToChannel(samples,0);
      }
      waiting=null;
      const at=ctx.currentTime,until=at+Math.min(3,buffer.duration);
      for(const voice of voices){
        voice.loudness/=2;
        voice.level.gain.setTargetAtTime(voice.loudness,at,.03);
      }
      const voice={node:ctx.createBufferSource(),level:ctx.createGain(),loudness:1},{node,level}=voice;
      node.buffer=buffer;
      node.connect(level).connect(output);
      level.gain.setValueAtTime(0,at);
      level.gain.linearRampToValueAtTime(1,at+.004);
      level.gain.setTargetAtTime(0,until-.018,.004);
      node.onended=()=>{
        node.disconnect();level.disconnect();
        voices.delete(voice);
        rest();
      };
      voices.add(voice);
      node.start(at);node.stop(until);
    }
    function cue(tier){
      play(tier).catch(()=>{waiting=null;if(settings.open)status.textContent="Couldn’t play this sound.";});
    }
    // Compare one clip at a time in the settings.
    const preview=tier=>{stop();cue(tier);};
    slider.oninput=()=>{
      volume=Number(slider.value);
      if(!volume)stop();
      try{localStorage.setItem(key,String(volume));}catch{}
      effects.level();
      updateVolume();
    };
    const buttons=[...settings.querySelectorAll("[data-sound-tier]")];
    async function label(row){
      const file=await load(Number(row.dataset.soundTier));
      row.querySelector("small").textContent=file?.name || "Built-in";
      row.querySelector("[data-sound-reset]").hidden=!file || file.local===true;
    }
    for(const row of buttons){
      const tier=Number(row.dataset.soundTier),input=row.querySelector("input");
      row.querySelector("[data-listen]").onclick=()=>{
        status.textContent=volume?"":"Raise the volume to preview sounds.";
        preview(tier);
      };
      row.querySelector("[data-choose]").onclick=()=>input.click();
      const change=async file=>{
        status.textContent="";
        const message="Use an M4A, MP3, OGG or WAV up to 2 MB.";
        try{
          if(file){
            if(file.size>2*1024*1024 || !/\.(m4a|ogg|wav|mp3)$/i.test(file.name))throw Error();
            const ctx=wake();
            file={name:file.name,bytes:await file.arrayBuffer()};
            const decoded=await ctx.decodeAudioData(file.bytes.slice(0));
            if(decoded.duration<.04)throw Error();
          }
        }catch{status.textContent=message;return;}
        try{
          await cueFile(tier,file);
          if(file)clips.set(tier,Promise.resolve(file));
          else clips.delete(tier);
          await label(row);
          if(settings.open && volume)preview(tier);
        }catch{status.textContent="Couldn’t save the sound on this device.";}
      };
      row.querySelector("[data-sound-reset]").onclick=()=>change(null);
      input.onchange=()=>{
        const file=input.files[0];input.value="";
        if(file)void change(file);
      };
    }
    toggle.onclick=()=>{
      stop();status.textContent="";
      for(const row of buttons)void label(row);
      settings.showModal();
    };
    settings.oncancel=e=>{e.preventDefault();settings.close();};
    settings.onclose=stop;
    find("soundclose").onclick=()=>settings.close();
    updateVolume();
    return {cue,prime:()=>{
      const first=pullCue(currencies.get(run.cards[0]?.item));
      if(volume && first){wake();void load(first.key);}
    },ready(cues){
      // Have every big drop's sound decoded before the fountain starts.
      const ctx=volume && wake();
      if(ctx)for(const tier of new Set(cues.map(c=>c?.key)))if(cueByKey.has(tier))
        void load(tier).then(file=>file && decode(file,ctx)).catch(()=>{});
    },dispose(){
      stop();if(settings.open)settings.close();
      context?.close().catch(()=>{});
    }};
  }

  // Lock the real loose receipt, or the first purchase in a physical box.
  // Its saved stage, order and remaining contents stay intact.
  function holdPack(id,locked,receipt){
    if(activeGame()!=="poe2" || packRun || opening || typeof locked!=="boolean")return false;
    const stock=inventory(collectionReceipts());
    const target=id===booster.id ? stock.cartons.find(c=>c.receipt===receipt)?.receipt :
      receipt ? stock.loosePacks.find(box=>box===receipt && queueFor(box)===id) :
      (locked?stock.queue:stock.held).get(id)?.next;
    if(!target || (target.locked===true)===locked)return false;
    const previous=target.locked;
    if(locked)target.locked=true;
    else delete target.locked;
    try{save();}
    catch(error){
      if(previous===undefined)delete target.locked;
      else target.locked=previous;
      throw error;
    }
    return true;
  }
  // Keep one entry per receipt, even when showing a single stack tile.
  // The ordinal is only a label. Locks always belong to the saved receipt.
  const STASH_PAGE=8;
  function stashEntries(stock){
    const groups=new Map(packs.map(product=>[product,[]]));
    for(const box of stock.loosePacks)groups.get(packFor(box)).push(box);
    const entries=[];
    for(const [product,boxes] of groups){
      for(const receipt of boxes.reverse())entries.push({receipt,product});
    }
    for(const carton of stock.cartons)entries.push({receipt:carton.receipt,product:booster,carton});
    return entries.map((entry,i)=>({...entry,index:i,locked:entry.receipt.locked===true}));
  }
  function winterBough(side){
    const pine=Array.from({length:11},(_,i)=>
      `<g transform="translate(${i*14},${15-i*.8}) rotate(${i%2?14:-12})">
        <path d="M0 0 23 -9 17 -3 34 -6 23 0 42 5 23 5 31 12 13 6 18 14Z" fill="${i%2?"#204337":"#183128"}"/>
        <path d="M2 0 28 3M8 2 20 -5M15 3 27 10" fill="none" stroke="#92ac79" opacity=".65"/>
      </g>`).join("");
    return `<button type="button" class="uv-ornament uv-${side}" aria-label="Swing the ${side} Christmas ornament" title="Swing the ornament"></button>
    <svg class="uv-bough uv-${side}" viewBox="0 0 200 90" aria-hidden="true">
      <defs><radialGradient id="berry-${side}" cx=".36" cy=".24" r=".8">
        <stop stop-color="#ffdbad"/><stop offset=".28" stop-color="#c63831"/><stop offset="1" stop-color="#450b10"/>
      </radialGradient></defs>
      <path d="M5 5Q60 62 148 10M95 16V34" fill="none" stroke="#c19153" stroke-width="1.3"/>
      ${pine}<g transform="translate(22,0) rotate(81) scale(.42)">${pine}</g>
      <g fill="url(#berry-${side})" stroke="#87502d">
        <circle cx="25" cy="17" r="6"/><circle cx="16" cy="22" r="5"/><circle cx="26" cy="27" r="5"/>
        <circle cx="116" cy="14" r="4"/><circle cx="124" cy="11" r="4"/>
        <circle cx="95" cy="40" r="7"/>
      </g>
      <g class="uv-pendant">
        <path d="M37 17V51" stroke="#c19153" stroke-width="1.3"/>
        <circle cx="37" cy="59" r="11" fill="url(#berry-${side})" stroke="#87502d"/>
        <path fill="#f5c679" d="M33 46h8v4h-8zM25 59l12 -3 12 3-12 3zM37 68l3 5-3 6-3-6z"/>
      </g>
      <path class="uv-twinkle" fill="#ffe7ac" d="M18 39l2 6 5 2-5 2-2 6-2-6-5-2 5-2zM62 58l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM70 38l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
      <path fill="#f5c679" d="M93 31h4v3h-4zM67 11l2 7 6 2-6 2-2 8-2-8-6-2 6-2z"/>
    </svg>`;
  }
  function swingOrnament(button){
    const bough=button.nextElementSibling;
    const pendant=bough.querySelector(".uv-pendant");
    const stars=bough.querySelector(".uv-twinkle");
    for(const animation of bough.getAnimations({subtree:true}))animation.cancel();
    if(effectsOff()){
      pendant.animate({filter:["brightness(1)","brightness(1.65)","brightness(1)"]},500);
      return;
    }
    pendant.animate([0,-24,16,-9,4,-1,0].map(angle=>({
      transform:"rotate("+angle+"deg)",easing:"ease-in-out"
    })),1680);
    stars.animate({opacity:[0,1,.35,.85,0]},1050);
  }
  function stashLabel(entry){
    return entry.product.name+" #"+String(entry.index+1).padStart(2,"0");
  }
  function refundOffers(stock){
    const offers=[];
    for(const entry of stashEntries(stock)){
      const {product,receipt,carton}=entry;
      if(!refundDivines.has(product.id) || carton?.receipt.edition!=null)continue;
      // Only unspent slots count. Never also offer an inner pack separately.
      const packets=carton?carton.packets.filter(Boolean):[receipt];
      if(packets.some(box=>box.purchase?.edition!=null || box.returned || box.item))continue;
      offers.push({...entry,packets,credit:refundTicks(product.id,packets.length)});
    }
    return offers;
  }
  function acceptRefund(selection){
    if(!cardsEnabled() || packRun || opening || !selection?.length)return false;
    const stock=inventory(collectionReceipts());
    const live=new Map(refundOffers(stock).map(entry=>[entry.receipt,entry]));
    const returning=[];
    let credit=0;
    for(const quote of selection){
      const entry=live.get(quote.receipt);
      if(!entry || entry.locked || quote.locked || entry.credit!==quote.credit ||
          entry.packets.length!==quote.packets.length || entry.packets.some((box,i)=>box!==quote.packets[i]))return false;
      live.delete(entry.receipt);
      returning.push(...entry.packets);
      credit+=entry.credit;
    }
    if(!safeAmount(credit) || !Number.isSafeInteger(stock.funds.divine+credit))return false;
    // Keep seeds, order charges, prize dates and all opened cards intact.
    // The persisted return flag is the only source of the credit on replay.
    for(const box of returning)box.returned=true;
    try{save();}
    catch(error){
      for(const box of returning)delete box.returned;
      throw error;
    }
    return true;
  }
  const rateArt=p=>`<span class="uv-rate-art" aria-hidden="true">${p===booster?displayBox(p.size):
    '<img alt="" loading="lazy" draggable="false" src="rank-coins/shop-'+p.id+'.png">'}</span>`;
  function showRefundOffer(){
    const panel=find("refund"),list=find("refundlist"),all=find("refundall"),note=find("refundnote");
    if(panel.open || !cardsEnabled() || opening || packRun)return;
    const entries=refundOffers(inventory(collectionReceipts()));
    if(!entries.length){refresh(true);return;}
    const action=find("refundaccept"),cancel=find("refundcancel"),total=find("refundtotal");
    const creditText=ticks=>money("divine",ticks/SCALE,"exact");
    let review=null;
    list.innerHTML=entries.map((entry,i)=>{
      const {product,carton,locked,credit}=entry;
      const detail=carton?carton.remaining+" of "+booster.size+" packs left":"Sealed pack";
      return `<label><input type="checkbox" value="${i}" ${locked?"disabled":""}>
        ${rateArt(product)}<span>${stashLabel(entry)}<small>${detail}${locked?" · Locked":""}</small></span>
        <b>${creditText(credit)}</b></label>`;
    }).join("");
    const inputs=[...list.querySelectorAll("input:not(:disabled)")];
    const selected=()=>inputs.filter(input=>input.checked).map(input=>entries[input.value]);
    function update(){
      const picks=review || selected();
      const locked=inputs.length!==entries.length;
      all.disabled=!!review || !inputs.length;
      all.checked=!!picks.length && picks.length===inputs.length;
      all.indeterminate=!!picks.length && !all.checked;
      for(const input of inputs)input.disabled=!!review;
      for(const input of list.querySelectorAll("input"))input.closest("label").hidden=!!review && !input.checked;
      total.innerHTML=creditText(picks.reduce((n,row)=>n+row.credit,0));
      note.textContent=review?"Returning these items removes them from your stash permanently. Opened cards stay yours.":
        (locked?"Unlock saved items in the stash to include them. ":"")+"Boxes pay 13 Div in proportion to the packs left. The weekly limit stays the same.";
      action.disabled=!picks.length;
      action.textContent=review?"Confirm refund":"Review refund";
      cancel.textContent=review?"Back":"Keep items";
    }
    all.onchange=()=>{for(const input of inputs)input.checked=all.checked;update();};
    list.onchange=update;
    cancel.onclick=()=>{
      if(!review)return panel.close();
      review=null;
      update();
    };
    action.onclick=()=>{
      if(!panel.open || action.disabled)return;
      if(!review){
        review=selected();
        update();
        list.scrollTop=0;
        cancel.focus();
        return;
      }
      action.disabled=true;
      try{
        if(!acceptRefund(review)){
          note.textContent="The offer changed. Close and reopen it to check your stash.";
          return;
        }
      }catch{
        note.textContent="Couldn’t save. No items or currency changed.";
        action.disabled=false;
        return;
      }
      panel.close();
      paintPackCount();
      refresh(true);
      find("packfeedback").textContent="Refunded "+amountText("divine",review.reduce((n,row)=>n+row.credit,0)/SCALE,"exact")+".";
    };
    update();
    panel.showModal();
  }
  function holdIcon(closed){
    return `<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="1"/><path d="M6 9V6a4 4 0 018 0${closed?"v3":""}M10 12v3"/></svg>`;
  }
  function stashStacks(entries){
    const stacks=new Map();
    for(const entry of entries){
      const id=entry.product.id;
      if(!stacks.has(id))stacks.set(id,[]);
      stacks.get(id).push(entry);
    }
    return stacks;
  }
  const viewStackLabel='<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="m10 2 8 4-8 4-8-4zM2 10l8 4 8-4M2 14l8 4 8-4"/></svg>View stack';
  function stashTiles(entries,current,stacks){
    return entries.map(entry=>{
      const {product:p,carton,locked,index}=entry;
      const copies=stacks?.get(p.id),grouped=copies?.length>1;
      const label=grouped?copies.length+" "+p.name+(carton?"es":"s"):stashLabel(entry);
      const status=grouped?copies.filter(e=>e.locked).length+" locked":locked?"locked":"";
      const action=grouped?
        `<button type="button" class="uv-button uv-open uv-view-stack" data-view-stack aria-label="View stack of ${label}, ${status}">${viewStackLabel}</button>`:
        `<button type="button" class="uv-tool uv-pin" data-hold="${!locked}" aria-label="${locked?"Unlock":"Lock"} ${label}" title="${locked?"Unlock":"Lock"} ${p.name}">${holdIcon(locked)}</button>`;
      return `<article data-pack="${p.id}" data-pack-slot="${index}" ${grouped?'data-stack-type="'+p.id+'"':locked?"data-locked":""}>
        <button type="button" class="uv-stash-select" data-inspect-owned aria-label="Preview ${label}${status?", "+status:""}" aria-pressed="${entry===current}">
          <span>${stacks?p.name:label}</span>${grouped?'<b>×'+copies.length+'</b>':""}
        </button>
        ${action}
      </article>`;
    }).join("");
  }
  function inspectSavedPack(picker,entry){
    const {product:p,carton,locked}=entry,detail=find("packdetail");
    const preview=find("packmodel");
    const signature=carton ? carton.stage+":"+carton.contents.join(",") : p.id;
    // Keep the current angle while locking, or when another free pack arrives.
    if(picker.preview!==signature){
      picker.film?.dispose();
      picker.film=null;
      picker.preview=signature;
      detail.dataset.pack=p.id;
      preview.innerHTML=`<div class="uv-ripper" tabindex="0" role="button" aria-pressed="false" aria-label="Turn ${p.name}">
        <span class="uv-wrap-turn">${carton?cartonArt(carton.remaining,false,carton.contents):packFace(false)+packFace(true)}</span>
      </div>`;
      const wrap=preview.firstElementChild;
      if(carton)poseCarton(wrap,["wrapped","bare","open"].indexOf(carton.stage));
      else{
        describeWrapper(wrap,p);
        picker.film=fitWrapper(wrap,{phase:"sealed",product:p});
      }
      turnWrapper(wrap,picker.film,undefined,true);
    }
    const copies=picker.stacks.get(p.id),grouped=!picker.stack && copies.length>1;
    const stack=grouped && !picker.hasAttribute("data-inspecting");
    const held=stack?copies.filter(e=>e.locked).length:0;
    find("packname").textContent=stack?p.name+" ×"+copies.length:p.name;
    const info=find("packcontents");
    info.textContent=held?held+" locked":"";
    info.hidden=!held;
    const open=find("stashtear"),pin=find("stashhold");
    find("viewstack").hidden=!grouped;
    pin.hidden=grouped;
    open.classList.toggle("uv-open",!grouped);
    open.dataset.chooseOwned=p.id;
    open.textContent=carton?boxAction(carton):"Open pack";
    open.disabled=locked;
    pin.dataset.hold=String(!locked);
    pin.innerHTML=holdIcon(locked)+(locked?"Unlock":"Lock");
    pin.title=(locked?"Unlock ":"Lock ")+p.name;
  }
  function zoomStash(picker,zoom){
    const entry=picker.selected;
    if(!entry || zoom===picker.hasAttribute("data-inspecting"))return;
    picker.toggleAttribute("data-inspecting",zoom);
    const close=find("pickerclose"),caption=find("packcaption"),peek=find("stashpeek");
    const wrap=find("packmodel").firstElementChild;
    picker.setAttribute("aria-labelledby",zoom?"uv-collect-title":"uv-picker-title");
    close.setAttribute("aria-label",zoom?"Return to stash":"Close pack stash");
    peek.hidden=!zoom || !entry.carton;
    if(zoom){
      close.before(caption);
      if(entry.carton)picker.restoreLid=previewLid(wrap,peek,["wrapped","bare","open"].indexOf(entry.carton.stage));
    }else{
      picker.restoreLid?.();
      picker.restoreLid=null;
      find("stashactions").before(caption);
    }
    if(!picker.open)return;
    inspectSavedPack(picker,entry);
    if(!zoom)choosePack(snapshot);
    if(picker.open)(zoom?wrap:find("packinspect")).focus({preventScroll:true});
  }
  function viewStack(picker,entry){
    picker.stack=entry?.product.id || null;
    if(entry)picker.selected=entry;
    find("packfeedback").textContent="";
    paintStash(picker);
    find("packchoices").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  function backStash(picker){
    if(picker.hasAttribute("data-inspecting"))zoomStash(picker,false);
    else if(picker.stack)viewStack(picker,null);
    else picker.close();
  }
  function paintStash(picker,requested){
    const entries=picker.entries,choices=find("packchoices");
    const filter={all:()=>true,packs:e=>!e.carton,boxes:e=>!!e.carton,locked:e=>e.locked};
    const groups=Object.fromEntries(Object.entries(filter).map(([key,test])=>[key,entries.filter(test)]));
    if(!groups[picker.filter]?.length)picker.filter="all";
    picker.stacks=stashStacks(groups[picker.filter]);
    if(!picker.stacks.has(picker.stack))picker.stack=null;
    const matching=picker.stacks.get(picker.stack) || Array.from(picker.stacks.values(),
      copies=>copies.find(e=>!e.locked) || copies[0]);
    find("stacknav").hidden=!picker.stack;
    if(picker.stack)find("stacktitle").textContent=matching[0].product.name+" ×"+matching.length;
    for(const tab of picker.querySelectorAll("[data-stash-group]")){
      const key=tab.dataset.stashGroup,n=groups[key].length;
      tab.setAttribute("aria-pressed",String(key===picker.filter));
      tab.disabled=!n;
      tab.querySelector("b").textContent=n;
    }
    const prior=matching.find(e=>e.receipt===picker.selected?.receipt ||
      (!picker.stack && e.product===picker.selected?.product));
    const pages=Math.ceil(matching.length/STASH_PAGE);
    const page=requested??(prior?Math.floor(matching.indexOf(prior)/STASH_PAGE):Math.min(picker.page||0,pages-1));
    const visible=matching.slice(page*STASH_PAGE,(page+1)*STASH_PAGE);
    picker.page=page;
    picker.selected=visible.includes(prior)?prior:visible[0];
    const focused=document.activeElement?.closest?.("[data-pack-slot]");
    const reselect=focused && picker.contains(focused) && entries[Number(focused.dataset.packSlot)];
    const pin=document.activeElement?.hasAttribute("data-hold");
    choices.innerHTML=stashTiles(visible,picker.selected,picker.stack?null:picker.stacks);
    choices.dataset.count=visible.length;
    choices.parentElement.hidden=!picker.stack && matching.length===1;
    find("shelfpage").hidden=pages<=1;
    find("shelflabel").textContent=(page+1)+" / "+pages;
    find("shelfprev").disabled=page===0;
    find("shelfnext").disabled=page===pages-1;
    inspectSavedPack(picker,picker.selected);
    paintRaidButton(picker);
    if(reselect){
      const tile=choices.querySelector('[data-pack-slot="'+reselect.index+'"]') || choices.firstElementChild;
      tile?.querySelector(pin?"[data-hold]":".uv-stash-select")?.focus({preventScroll:true});
    }
  }
  function choosePack(stock) {
    const picker=find("packpicker");
    if(!stock.sealed){if(picker.open)picker.close();return;}
    const entries=stashEntries(stock);
    if(picker.open && picker.entries?.length===entries.length && entries.every((e,i)=>{
      const old=picker.entries[i];
      return e.receipt===old.receipt && e.locked===old.locked && e.carton?.stage===old.carton?.stage &&
        e.carton?.next===old.carton?.next && e.carton?.remaining===old.carton?.remaining;
    }))return;
    picker.entries=entries;
    if(!picker.open){
      hideHint();press?.release();
      warmTable();
      picker.filter="all";
      picker.stack=null;
      picker.page=0;
      picker.selected=null;
      picker.showModal();
    }
    paintStash(picker);
  }
  function clearStashPreview(picker){
    if(picker.hasAttribute("data-inspecting"))zoomStash(picker,false);
    picker.film?.dispose();
    picker.film=picker.selected=picker.entries=picker.preview=picker.stacks=null;
    find("packmodel").replaceChildren();
    find("packchoices").replaceChildren();
    find("packfeedback").textContent="";
  }
  function chooseBoxPack(carton){
    const run=packRun={phase:"choosing",receipt:carton.receipt},scene=find("pack");
    find("main").hidden=true;
    dialog.classList.add("uv-showing");
    scene.dataset.pack=booster.id;
    scene.dataset.step="choosing";
    scene.hidden=false;
    scene.innerHTML=`<div class="uv-pack-bar">
      <button type="button" class="uv-back" data-v-packexit>Collection</button>
      <span class="uv-label">Booster Box</span>
    </div>
    <div class="uv-pack-body" data-v-packbody>
      <div class="uv-box-zone">
        <svg width="54" height="44" viewBox="0 0 54 44" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M3 22h33m-8-8 8 8-8 8M18 16V4h29v36H18V28M19 9h27m-27 26h27"/>
        </svg>
        <strong>Drag a pack here</strong>
        <span>Or click one in the box</span>
      </div>
    </div>`;
    find("packexit").onclick=endPack;
    mountBox(run,carton);
    run.box.querySelector("button")?.focus({preventScroll:true});
  }
  // Keep the physical box outside the replaceable reveal area. Holding
  // a packet changes only the preview. collectPack commits the tear.
  function mountBox(run,carton,held){
    const scene=find("pack"),body=find("packbody"),contents=carton.contents.slice();
    const available=exposedPacks(carton,held);
    if(held)delete contents[carton.packets.indexOf(held)];
    const count=carton.remaining-Number(!!held);
    scene.setAttribute("data-from-box","");
    const side=run.box=document.createElement("aside");
    side.className="uv-box-side";
    side.setAttribute("aria-label","Booster Box");
    side.inert=!!held;
    side.innerHTML=`<div class="uv-box-well">
      <div class="uv-ripper" aria-hidden="true"><span class="uv-wrap-turn">${cartonArt(count,false,contents)}</span></div>
      ${count?"":'<strong class="uv-box-empty">Box empty</strong>'}
    </div>`;
    scene.appendChild(side);
    const well=side.firstElementChild, wrap=well.firstElementChild;
    poseCarton(wrap,2);
    let grip;
    // Tilt only the carton. Keep both pickup regions fixed under the pointer.
    well.onpointermove=e=>{if(!grip)tiltCarton(wrap,e,well);};
    well.onpointerleave=()=>tiltCarton(wrap);
    for(const packet of available){
      const i=carton.packets.indexOf(packet),p=packFor(packet);
      const button=document.createElement("button");
      button.type="button";
      button.dataset.take=i%2;
      button.setAttribute("aria-label","Take "+p.name+" from the "+(i%2?"right":"left"));
      button.title="Click or drag the "+p.name+" to the right";
      button.innerHTML='<span>'+esc(p.name)+'</span>';
      well.appendChild(button);
      const print=well.querySelector('[data-box-slot="'+i+'"]');
      const raise=()=>print.classList.add("raised");
      const lower=()=>print.classList.remove("raised");
      button.onpointerenter=button.onfocus=raise;
      button.onpointerleave=button.onblur=lower;
      function take(origin){
        if(run!==packRun || view || shop || side.inert || run.confirmSale)return;
        endPack();
        unseal(booster.id,null,carton.receipt,packet,origin);
      }
      button.onclick=e=>{if(!e.detail)take();};
      button.onpointerdown=e=>{
        if(grip || !e.isPrimary || e.button || run.confirmSale)return;
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        grip={id:e.pointerId,x:e.clientX,y:e.clientY,scene:scene.getBoundingClientRect()};
      };
      const overBody=e=>{
        const r=body.getBoundingClientRect();
        return e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom;
      };
      button.onpointermove=e=>{
        if(grip?.id!==e.pointerId)return;
        if(!grip.image){
          if(Math.hypot(e.clientX-grip.x,e.clientY-grip.y)<5)return;
          const moving=grip.image=document.createElement("span");
          moving.className="uv-taken-pack";
          moving.dataset.wrap=p.id;
          moving.setAttribute("aria-hidden","true");
          moving.innerHTML=boxPrint;
          tablePrint(moving.firstElementChild,p,true);
          scene.appendChild(moving);
          print.classList.add("lifted");
          tiltCarton(wrap);
        }
        const r=grip.scene;
        grip.image.style.left=(e.clientX-r.left)/r.width*100+"%";
        grip.image.style.top=(e.clientY-r.top)/r.height*100+"%";
        if(!instantTurns()){
          const t=clamp01((e.clientX-grip.x)/(r.width*.52));
          grip.image.style.setProperty("--reflection",100*(1-t)+"%");
          grip.image.style.rotate=(6-10*t)+"deg";
        }
        body.classList.toggle("uv-drop-ready",overBody(e));
      };
      button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
        if(grip?.id!==e.pointerId)return;
        const drag=grip.image;
        grip=null;
        drag?.remove();
        print.classList.remove("lifted");
        body.classList.remove("uv-drop-ready");
        if(e.type==="pointerup" && (!drag || overBody(e)))take({x:e.clientX,y:e.clientY});
      };
    }
  }
  // Only the front packet of each column is reachable. The original
  // opening order breaks ties when both columns show the same type.
  function exposedPacks(carton,held){
    if(!carton.packets)return [carton.next];
    const slots=carton.packets;
    return [0,1].map(side=>slots.findLast((box,i)=>box && i%2===side && box!==held))
      .filter(Boolean).sort((a,b)=>slots.indexOf(b)-slots.indexOf(a));
  }
  function nextPack(run,stock){
    if(run.haul)return;
    // A box stays on the table. Returning to it must not spend a packet,
    // follow a different box or use a loose copy of the same type.
    if(run.receipt){
      const carton=stock.cartons.find(c=>c.receipt===run.receipt);
      if(carton?.stage==="open" && !carton.receipt.locked)return {id:booster.id,receipt:carton.receipt};
      return;
    }
    const id=run.product.id;
    function match(c){
      if(!c || c.stage!=="open" || c.receipt.locked)return;
      const packet=exposedPacks(c).find(box=>packFor(box).id===id);
      if(packet)return {id:booster.id,receipt:c.receipt,packet};
    }
    if(stock.queue.has(id))return {id};
    for(const c of stock.cartons){
      const other=match(c);
      if(other)return other;
    }
  }
  function paintNextPack(){
    const more=find("more");
    if(!more || !packRun)return;
    const rebuy=find("rebuy");
    if(rebuy){
      const product=packRun.receipt?booster:packRun.product;
      rebuy.innerHTML="Buy another "+product.name+" · "+packPrice(product);
    }
    more.hidden=!snapshot.sealed;
    const match=nextPack(packRun,snapshot);
    more.textContent=!match?"Pack stash":packRun.receipt?"Next pack":"Open next pack";
    more.title=!match?"View saved packs and boxes":packRun.receipt?"Clear the table and choose a pack from this box":"Open another sealed "+packRun.product.name;
    more.setAttribute("aria-haspopup",match?"false":"dialog");
    // Print the next wrapper now, so it is on the table without a wait.
    const upcoming=packRun.table && match && packs.find(p=>p.id===match.id);
    if(upcoming)tableSkin(upcoming).catch(()=>{});
    const moreCards=packRun.phase==="cards" && packRun.index<packRun.cards.length-1;
    more.classList.toggle("uv-open",!moreCards);
    (find("nextcard")||find("rebuy"))?.classList.toggle("uv-open",moreCards || more.hidden);
  }
  function bindNextPack(run){
    paintNextPack();
    find("more").onclick=e=>{
      if(run!==packRun || view || shop || e.detail>1 || (run.phase==="cards" && performance.now()<run.ready))return;
      endPack(true);
      try{unseal(undefined,run);}
      finally{if(!packRun){binderLate=true;showBinder();}}
    };
  }
  const packAudio=(skip,waiting)=>`<div class="uv-audio-tools">
          <button type="button" class="uv-tool" data-v-sounds aria-label="Pack sounds" aria-haspopup="dialog">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 9v6h4l5 4V5L7 9Z"/><path class="sound-on" d="M15 8.5a5 5 0 0 1 0 7M18 5a10 10 0 0 1 0 14"/><path class="sound-off" d="m15 9 6 6m0-6-6 6"/>
            </svg>
          </button>
          <button type="button" class="uv-tool" data-v-skipcards ${waiting?"hidden":""}>${skip}</button>
        </div>
        <dialog class="uv-sound-panel" data-v-soundpanel aria-labelledby="uv-sound-title">
          <header><h3 id="uv-sound-title">Pack sounds</h3>
            <button type="button" class="uv-shopclose" data-v-soundclose aria-label="Close pack sounds">×</button>
          </header>
          <label>Volume <input type="range" min="0" max="100" step="1" data-v-volume><output data-v-loudness></output></label>
          <div class="uv-sound-list">
          ${[...cueGroups].sort((a,b)=>a.key-b.key).map(({name,key,units,example})=>`<div class="uv-sound-choice" data-sound-tier="${key}" title="${esc(units?units.map(u=>currency(u).name).join(", "):name)}">
            ${artwork(example?pool.get(example):currency(units[0]),true)}
            <div><strong>${name}</strong><small>Built-in</small></div>
            <button type="button" class="uv-tool" data-listen aria-label="Preview ${name}">Play</button>
            <button type="button" class="uv-tool" data-choose aria-label="Choose a sound for ${name}">Choose…</button>
            <button type="button" class="uv-tool" data-sound-reset aria-label="Reset ${name}" hidden>Reset</button>
            <input type="file" accept=".m4a,.mp3,.ogg,.wav" hidden>
          </div>`).join("")}
          </div>
          <p>M4A, MP3, OGG or WAV up to 2 MB. Plays the first 3 seconds.</p>
          <div class="uv-sound-note" data-v-soundnote role="status"></div>
          ${cardFrame}
        </dialog>`;
  function unseal(id,repeat,receipt,packet,origin) {
    if(packRun || opening || exchange || view || !dialog?.isConnected || activeGame()!=="poe2")return;
    const stock=inventory(collectionReceipts());
    if(repeat){
      const match=nextPack(repeat,stock);
      id=match?.id;
      receipt=match?.receipt;
      packet=match?.packet;
    }
    if(!id)return stock.sealed?choosePack(stock):refresh(true);
    const entry=stock.queue.get(id);
    const carton=id===booster.id && receipt?stock.cartons.find(c=>c.receipt===receipt && !c.receipt.locked):entry?.carton;
    const sealed=!receipt ? entry?.next : id===booster.id ? packet || carton?.next :
      stock.loosePacks.find(box=>box===receipt && !box.locked && queueFor(box)===id);
    if(!sealed || (packet && (!carton || !exposedPacks(carton).includes(packet))))
      return stock.sealed?choosePack(stock):refresh(true);
    const product=packFor(sealed);
    hideHint();surface?.clear();
    if(carton && carton.stage!=="open")return unpackCarton(sealed,carton);
    if(carton && !packet)return chooseBoxPack(carton);
    const run=packRun={sealed,product,receipt:carton?.receipt,chosenReceipt:packet||receipt,index:-1,phase:"sealed"};
    const scene=find("pack");
    find("main").hidden=true;
    dialog.classList.add("uv-showing");
    scene.hidden=false;
    scene.dataset.step="sealed";
    scene.dataset.pack=product.id;
    scene.innerHTML=`
      <div class="uv-pack-bar">
        <button type="button" class="uv-back" data-v-packexit>Collection</button>
        <span class="uv-label">${product.name}</span>
        ${packAudio("Reveal all ›",true)}
      </div>
      <div class="uv-pack-body" data-v-packbody>
        <div class="uv-pack-follow" data-v-packfollow aria-live="polite"></div>
        <div class="uv-stackspace" data-v-stackspace>
          <div class="uv-ripper" data-v-ripper tabindex="0" role="button" aria-pressed="false" aria-label="Turn sealed pack. Drag the body or press Enter.">
            <span class="uv-packet-stack" aria-hidden="true"></span>
            <span class="uv-wrap-turn">${packFace(false)}${packFace(true)}</span>
          </div>
        </div>
        <div class="uv-pack-instructions" data-v-instructions>
          <p role="status" data-v-ripnote>${tearHint}</p>
          <div class="uv-open-actions">
            ${carton?'<button type="button" class="uv-button" data-v-putback>Put back</button>':""}
            <button type="button" class="uv-button uv-open" data-v-tear>Tear open</button>
          </div>
        </div>
      </div>`;
    find("packexit").onclick=endPack;
    if(carton){
      mountBox(run,carton,packet);
      find("putback").onclick=()=>{
        if(run!==packRun || run.phase!=="sealed")return;
        endPack();
        unseal(booster.id,null,carton.receipt);
      };
    }
    run.alerts=packAlerts(run);
    find("skipcards").onclick=()=>packSummary(run);
    find("tear").onclick=()=>tearPack(run);
    updatePackLock();
    const wrap=find("ripper");
    describeWrapper(wrap,product);
    run.sleeve=fitTable(wrap,run);
    warmPulls(find("stackspace"));
    // Prepare the back of the first card before the player tears the seam.
    if(press===undefined)queuePrints();
    setTimeout(()=>{if(run===packRun && run.phase==="sealed"){effects.ready(["tear","crackle"]);effects.open();}},420);
    let drag;
    const onSeam=(e,r)=>e.clientY<=r.top+r.height*.16;
    turnWrapper(wrap,run.sleeve,(e,r)=>run.phase==="sealed" && !drag && !onSeam(e,r));
    wrap.focus({preventScroll:true});
    wrap.onpointerdown=e=>{
      if(e.button!==0 || drag || run.phase!=="sealed")return;
      const rect=wrap.getBoundingClientRect();
      if(!e.isPrimary || !onSeam(e,rect) || !updatePackLock())return;
      wrap.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,w:rect.width,sign:e.clientX<rect.left+rect.width/2?1:-1};
      wrap.classList.toggle("from-right",drag.sign<0);
      wrap.classList.add("tearing");
    };
    wrap.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const amount=clamp01((e.clientX-drag.x)*drag.sign/(drag.w*.60));
      run.sleeve.pull(amount,drag.sign);
      if(Math.abs(amount-(drag.heard||0))>.09){
        drag.heard=amount;
        effects.play("crackle",{gain:.5+.5*amount,rate:.85+.3*Math.random()});
      }
      wrap.style.setProperty("--rip",amount.toFixed(3));
      if(amount>=.95){
        drag=null;
        wrap.releasePointerCapture(e.pointerId);
        tearPack(run);
      }
    };
    wrap.onlostpointercapture=wrap.onpointercancel=wrap.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      drag=null;
      run.sleeve.pull(0);
      wrap.classList.remove("tearing");
      wrap.style.removeProperty("--rip");
    };
    if(origin && !effectsOff()){
      const slot=find("stackspace"),r=slot.getBoundingClientRect();
      if(run.table)run.table.enter((origin.x-r.left)/r.width-.5,(r.top+r.height/2-origin.y)/r.width);
      else slot.animate([{transform:`translate(${origin.x-r.left-r.width/2}px,${origin.y-r.top-r.height/2}px) scale(.52) rotate(-5deg)`},
        {transform:"none"}],{duration:310,easing:"cubic-bezier(.2,.75,.22,1)"});
    }
    // Give the table a moment to print a pack it has not shown yet.
    if(repeat && run.sleeve.starting)Promise.race([run.sleeve.starting,new Promise(ok=>setTimeout(ok,450))]).then(()=>tearPack(run));
    else if(repeat)tearPack(run);
  }

  function tearPack(run) {
    if(run!==packRun || run.phase!=="sealed" || !dialog.isConnected || activeGame()!=="poe2")return;
    // Recheck even after a long drag. No draw or receipt is made while locked.
    if(!updatePackLock()){
      run.sleeve.pull(0);
      find("ripper").classList.remove("tearing");
      find("ripper").style.removeProperty("--rip");
      return;
    }
    run.phase="saving";
    const before=inventory(collectionReceipts());
    run.chances=[];
    try { run.cards=collectPack(run.sealed,before,run.chances,run.chosenReceipt); }
    catch {
      run.phase="sealed";
      run.sleeve.pull(0);
      find("ripper").classList.remove("tearing");
      find("ripper").style.removeProperty("--rip");
      find("ripnote").textContent="Couldn’t save your cards. The pack is still sealed.";
      return;
    }
    if(!run.cards){
      endPack();refresh(true);
      find("notice").textContent="Your collection changed. Please select a pack again.";
      return;
    }
    // A first copy of a different finish is protected in the trade UI.
    const seen=new Map();
    run.fresh=run.cards.map(c=>{
      const prior=seen.get(c.item) ?? before.counts.get(c.item)?.versions ?? 0;
      const bit=1<<savedFinish(c);
      seen.set(c.item,prior|bit);
      return !(prior&bit);
    });
    run.alerts.prime();
    effects.play("tear",{rate:.94+.12*Math.random()});
    run.phase="tearing";
    refresh(true);
    paintPackCount();
    find("pack").querySelector(".uv-label").textContent=run.product===jesterPack?"The Double Resin + 1 Holofoil added":run.product===currencyPack?"11 currency cards added":"1 currency + "+run.product.items+" items added";
    const wrap=find("ripper");
    wrap.style.setProperty("--rip","1");
    wrap.classList.add("torn");
    run.sleeve.release();
    find("instructions").hidden=true;
    wrap.tabIndex=-1;
    find("skipcards").hidden=false;
    if(effectsOff())showPackCard(run,0);
    else if(run.table)run.timer=setTimeout(()=>showPackCard(run,0),430);
    else {
      wrap.querySelector(".uv-packet-stack").innerHTML=cardEdges(run.cards.length-1)+cardBack(false,run.product===jesterPack);
      applyPrints(find("pack"));
      run.timer=setTimeout(()=>showPackCard(run,0),430);
    }
  }

  // Each card under the top print contributes an edge. Only the exposed
  // card needs a live foil surface, and the next pull stays concealed.
  function cardEdges(count){
    return Array.from({length:count},(_,i)=>'<i class="uv-stock-edge" style="--leaf:'+(count-i)+'"></i>').join("");
  }
  function pullChanceLine(run,index){
    const from=run.origins?.[index];
    if(from)return pullChanceLine(from.pack,from.index);
    const p=run.chances[index],final=index===run.cards.length-1;
    const isVampire=run.cards[index].finish==="vampire";
    const scope=run.product===jesterPack?(index?"Per 67 Pack · guaranteed Holofoil":"Guaranteed in the 67 Pack"):run.product===currencyPack?"Per Currency Pack slot":index===0?"Currency bonus · once per pack":run.product===mirrorPack?"Per Mirror Pack item · including finish":
      final?"Final slot · item and finish":index===run.product.foilSlot?"Guaranteed Holofoil slot":"Per Standard item slot";
    const percent=p>0 && p<.0001?"&lt;0.01%":chanceText(p);
    const rolls=run.cards[index].finish==="gold"?1:rollsFor(run.product,index);
    const description=rolls===3?"Highest-value item of three rolls":rolls===2?
      (run.product===currencyPack?"Higher-value currency of two rolls":"Higher-value item of two rolls"):scope;
    const ratio=p>0 && p<=.1?oneInText(p):(index || run.product===currencyPack?"Per slot":"Per pack");
    return `<span class="uv-value-quote" title="${description}">
      <span class="uv-value-label">${isVampire?"This Vampire Foil":rolls>1?"Best of "+rolls:"Pull chance"}</span>${percent}
      <span class="uv-pull-ratio">${ratio}</span>
      ${isVampire?`<span class="uv-pull-ratio">Any Vampire Foil · ${cowPack.vampire}% per pack</span>`:""}</span>`;
  }
  function showPackCard(run,index) {
    if(packRun!==run || run.phase==="summary")return;
    if(index>=run.cards.length)return packSummary(run);
    dropPull();
    const scene=find("pack"),slot=find("stackspace"),c=run.cards[index];
    const last=index===run.cards.length-1,item=collectible(c.item),rank=faceRank(item,savedFinish(c));
    surface?.clear();
    run.index=index;run.phase="cards";run.confirmSale=null;
    if(run.box)run.box.inert=false;
    syncMarket();
    checkCardPrice(item);
    scene.dataset.step="cards";
    find("packfollow").innerHTML=`<strong>${run.product===jesterPack?(index?"Holofoil · 2 / 2":"Promo · 1 / 2"):run.product===currencyPack?"Currency "+(index+1)+" / "+run.cards.length:item.bonus?"Currency bonus":"Item "+index+" / "+run.product.items}</strong>
      <span class="uv-pack-pips" aria-hidden="true">${run.cards.map((_,i)=>`<i class="${i<index?"past":i===index?"current":""}"></i>`).join("")}</span>`;
    slot.querySelector(".uv-pull-warm")?.remove();
    const earlier=slot.querySelector(".uv-pull:not(.departing)");
    if(earlier && !run.table)run.sleeve.join(run.cards.length-index-1);
    if(earlier){
      earlier.disabled=true;
      earlier.setAttribute("aria-hidden","true");
      earlier.classList.add("departing");
      if(effectsOff())earlier.remove();
      else earlier.onanimationend=e=>{if(e.target===earlier)earlier.remove();};
    }else {
      if(!run.table)run.sleeve.dispose();
      slot.replaceChildren();
    }
    const button=document.createElement("button");
    const cue=pullCue(item,rank),valuable=highDrop(cue);
    button.toggleAttribute("data-valuable",valuable);
    button.type="button";button.className="uv-pull";
    button.setAttribute("aria-label",item.name+" · "+faceName(item,rank)+" · "+(last?(run.product===jesterPack?"Pack summary":"See all "+run.cards.length):"Next card"));
    button.dataset.print=finishes[rank].id;
    const impact=effectsOff()?0:pullImpact(item,rank);
    if(impact)button.dataset.impact=impact;
    button.innerHTML=twoSides(item,rank,"")+wantedBadge(item);
    slot.querySelector(".uv-pack-below")?.remove();
    if(!last && !run.table)slot.insertAdjacentHTML("afterbegin",'<span class="uv-pack-below" aria-hidden="true">'+
      cardEdges(run.cards.length-index-2)+cardBack(true)+'</span>');
    slot.appendChild(button);
    let side=slot.querySelector(".uv-card-value");
    if(!side){
      side=document.createElement("div");
      side.className="uv-card-value uv-side-value";
      side.innerHTML=`<div id="uv-pull-value" aria-live="polite"></div>
        <p id="uv-last-pull" data-v-lastpull role="alert" hidden>Last copy of this finish.</p>
        <button type="button" class="uv-button" data-v-sellpull>Sell now</button>
        <button type="button" class="uv-tool" data-v-keeppull hidden>Cancel</button>
        <div class="uv-pack-running" data-v-packrunning aria-live="polite" hidden></div>`;
      slot.appendChild(side);
      slot.insertAdjacentHTML("beforeend",'<div class="uv-side-value uv-pull-odds" id="uv-pull-odds"></div>');
      find("sellpull").onclick=e=>{
        if(e.detail<2 && performance.now()>=run.ready)sellPull(run);
      };
      find("keeppull").onclick=()=>{
        run.confirmSale=null;
        paintPullPrices();
        find("sellpull").focus({preventScroll:true});
      };
    }
    side.querySelector("#uv-pull-value").dataset.pullPrice=index;
    applyPrints(scene);
    const info=find("instructions");
    info.toggleAttribute("data-valuable",valuable);
    side.toggleAttribute("data-valuable",valuable);
    info.hidden=false;
    info.innerHTML=`<div class="uv-pull-caption" aria-live="polite">
        <p class="uv-pull-name">${isWanted(item)?'<b class="uv-wanted-tag" title="On your wishlist">★ Wishlist</b> ':""}${esc(item.name)}${item.bonus?"":" <span>"+faceName(item,rank)+"</span>"}</p>
      </div>
      <div class="uv-open-actions">
        <button type="button" class="uv-button uv-open" data-v-nextcard>${last?(run.product===jesterPack?"Pack summary":"See all "+run.cards.length):"Next card  ›"}</button>
        <button type="button" class="uv-button" data-v-more></button>
      </div>`;
    bindNextPack(run);
    slot.querySelector("#uv-pull-odds").innerHTML=pullChanceLine(run,index);
    button.setAttribute("aria-describedby","uv-pull-odds uv-pull-value");
    paintPullPrices();
    const advance=()=>{
      if(run!==packRun || run.phase!=="cards" || run.index!==index)return;
      if(run.ready && performance.now()<run.ready)return;
      showPackCard(run,index+1);
    };
    run.ready=performance.now()+(effectsOff()?0:last?600:impact===3?520:impact===2?300:245);
    find("nextcard").onclick=button.onclick=advance;
    button.focus({preventScroll:true});
    bindTurn(button,{
      glassPanel:item.art==="mirror"?scene:null,
      allow:()=>run.phase==="cards" && run.index===index,
      back:()=>button.hasAttribute("data-back"),
      flip:()=>{
        const back=button.toggleAttribute("data-back");
        if(pullSolid?.host===button)pullSolid.rest(back);
        return back;
      },
      rotate:angle=>{
        if(run===packRun && run.phase==="cards" && run.index===index)turnCard(button,angle,scene);
      }
    });
    if(!rank){
      button.onpointerenter=()=>light(button,false);
      button.onkeydown=e=>{
        if(e.key==="ArrowLeft" || e.key==="ArrowRight")light(button,false);
      };
    }
    button.onpointermove=e=>{
      if(instantTurns() || e.pointerType==="touch")return;
      tilt(button,e);
      if(pullSolid?.host===button){
        const r=button.getBoundingClientRect();
        pullSolid.tilt((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
      }
      const back=button.hasAttribute("data-back");
      if(!rank && !back)surface?.aim(button,e);
      else {
        const r=button.getBoundingClientRect();
        trackReflection(button,e,r);
        press?.lightPull(scene,2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1,back);
      }
    };
    button.onpointerleave=()=>{
      dimReflection(button);
      if(pullSolid?.host===button)pullSolid.tilt(0,0);
      resetTilt(button.querySelector(".uv-holder"));
      if((rank || button.hasAttribute("data-back")) && run===packRun && run.index===index)press?.release();
      surface?.center();
    };
    const sound=()=>{
      if(run===packRun && run.phase==="cards" && run.index===index && !find("soundpanel").open)run.alerts.cue(cue?.key);
    };
    if(run.table){
      if(effectsOff())run.sleeve.dispose();
      else{
        if(!slot.getAnimations().length)run.table.place(slot);
        run.table.stack(run.cards.length-index-1);
        // The next card is already face up. The one on top slides away.
        if(!earlier){
          const top=document.createElement("span");
          top.className="uv-pull departing";top.setAttribute("aria-hidden","true");
          top.innerHTML='<span class="uv-pack-lead">'+cardBack(true,run.product===jesterPack)+'</span>';
          top.onanimationend=e=>{if(e.target===top)top.remove();};
          slot.appendChild(top);
        }
      }
    }
    if(impact===3){
      const strike=strikes[3];
      setTimeout(sound,strike*1000);
      jolt(slot,strike+strikeHold);
    }else sound();
    // Printing holds up the page for a moment on a slower computer, so it
    // waits until the light has gone. A quick opening then never prints at all.
    const glows=burstStrength(item,rank);
    solidPull(run,index,button,glows?1000*strikes[impact]+1750:rank?1500:340);
    if(!effectsOff())packSpark(run,rank,slot,item,impact);
  }

  function packSpark(run,rank,slot,item,impact=0) {
    cancelAnimationFrame(run.frame);run.resumeSpark=null;
    slot.querySelector(".uv-pack-magic")?.remove();
    const {table}=run;
    table?.dim();
    const strength=burstStrength(item,rank);
    if(!rank && !strength)return;
    const canvas=document.createElement("canvas");
    canvas.className="uv-pack-magic";
    if(strength)canvas.classList.add("uv-starburst");
    slot.prepend(canvas);
    // On the table, the light of a good pull has real depth.
    let lit=false;
    const shine=()=>{if(!lit){lit=true;table.shine(burstColours(item,rank,strength),strength);}};
    const paint=strength?table?shine:starburst(canvas,item,rank,strength):drawMagic(canvas,rank,item);
    const start=performance.now();
    const revealAt=Math.max(strikes[impact],run.index===run.cards.length-1 ? .23 : 0);
    let lastPrint=start;
    function light(now){
      if(run!==packRun || run.phase!=="cards" || !canvas.isConnected)return;
      if(cardHidden()){run.resumeSpark=light;return;}
      const t=(now-start)*.001;
      if(t>2.55){
        canvas.remove();
        if((rank===2 || rank===VAMPIRE) && press && !effectsOff()){
          const step=run.index,host=find("pack");let prior=now;
          function drift(ts){
            if(run!==packRun || run.phase!=="cards" || run.index!==step || !host.isConnected || effectsOff())return;
            if(cardHidden()){run.resumeSpark=drift;return;}
            if(ts-prior>=32){prior=ts;press?.ember(host);}
            run.frame=requestAnimationFrame(drift);
          }
          run.frame=requestAnimationFrame(drift);
        }
        return;
      }
      if((mirrorFoil(item) || rank===VAMPIRE) && now-lastPrint>=32){
        lastPrint=now;press?.ember(find("pack"));
      }
      if(t>=revealAt){
        if(strength)paint?.(t-revealAt);
        else paint?.(t+1.43,canvas.clientWidth,canvas.clientHeight,canvas.clientHeight/1000);
      }
      run.frame=requestAnimationFrame(light);
    }
    run.frame=requestAnimationFrame(light);
  }

  // A long list draws the prints on screen first, then the rest over the next
  // frames, so the results open without a pause.
  function showTiles(body){
    const list=body.querySelector(".uv-haul"),tiles=[...list.querySelectorAll("[data-undrawn]")].filter(tile=>!tile.closest("details:not([open])"));
    const bottom=list.getBoundingClientRect().bottom;
    const first=tiles.filter(tile=>tile.getBoundingClientRect().top<bottom).length; // They are in reading order.
    const show=tile=>tile.removeAttribute("data-undrawn");
    tiles.splice(0,first).forEach(show);
    const more=()=>{
      if(!list.isConnected)return;
      const start=performance.now();
      do{
        const tile=tiles.shift();
        if(!tile)return;
        show(tile);
        void tile.firstElementChild.offsetHeight;
      }while(performance.now()-start<3);
      requestAnimationFrame(more);
    };
    requestAnimationFrame(more);
  }
  // One pack's cards are dealt one after another. Lay each out as it arrives,
  // instead of all of them before the first can move.
  function dealTiles(body){
    const tiles=[...body.querySelectorAll("[data-undrawn]")];
    const next=()=>{
      if(!body.isConnected)return;
      tiles.shift()?.removeAttribute("data-undrawn");
      if(tiles.length)requestAnimationFrame(next);
    };
    next();
  }
  function packSummary(run) {
    if(!run.cards || run.phase==="summary" || run!==packRun)return;
    clearTimeout(run.timer);cancelAnimationFrame(run.frame);run.resumeSpark=null;
    run.pour?.stop();
    dropPull();
    // Take the poured cards away first, or every change below restyles them.
    find("pour")?.remove();
    run.sleeve?.dispose();
    surface?.clear();
    // Reveal all plays only the highest alert among unseen cards.
    syncMarket();
    const {highlight,group}=topAlert(run.cards,run.index+1);
    const jackpot=highDrop(group);
    if(group)run.alerts.cue(group.key);
    run.phase="summary";run.confirmSale=null;
    if(run.raid)keepFight(run.raid,run.haul,run.cards);
    if(run.missed){updateTime(run.missed);run.missed=null;}
    if(run.box)run.box.inert=false;
    const scene=find("pack");
    scene.dataset.step="summary";
    find("skipcards").hidden=true;
    const {haul}=run,pulled=haul?.cards || run.cards;
    const count=haul?.fresh ?? run.fresh.filter(Boolean).length,duplicates=pulled.length-count;
    const finishesWon=foils.map(f=>{
      const n=pulled.filter(c=>c.finish===f.id).length;
      return n && (n>1?n+" × ":"")+f.name;
    }).filter(Boolean).join(" · ");
    const pulls=run.cards.map((c,i)=>{
      const item=collectible(c.item),rank=faceRank(item,savedFinish(c)),copies=haul?.copies[i].length || 1;
      if(!c.sale)checkCardPrice(item);
      return `<button type="button" class="uv-pack-pick" ${effectsOff()?"":`style="--deal:${i}"`} ${i===highlight && jackpot?"data-jackpot":""} data-pick="${i}" data-print="${finishes[rank].id}"
        aria-describedby="uv-pick-value-${i}" aria-label="${esc(item.name)} · ${faceName(item,rank)}${copies>1?" · "+copies+" copies":""} · Inspect">
        <span class="uv-pack-thumb"${!rank && (haul || !effectsOff())?" data-undrawn":""}>${card(item,rank,false,"")}${wantedBadge(item)}${copies>1?'<b class="uv-haul-copies">×'+copies+'</b>':""}</span>
        ${i<(haul?.top || 0)?'<b class="uv-best-name">'+esc(item.name)+'</b>':""}<span class="uv-pack-stamp">${mirrorFoil(item)?"Mirror foil":item.bonus && run.product!==currencyPack?"Currency bonus":rank?faceName(item,rank):run.fresh[i]?"New":"Duplicate"}</span>
        <span class="uv-card-value" id="uv-pick-value-${i}" data-pull-price="${i}"></span>
      </button>`;
    });
    const body=find("packbody"),repeatProduct=run.receipt?booster:run.product;
    body.innerHTML=(haul?haulOverview(haul,pulls,duplicates,finishesWon,run.raid):`<div class="uv-pack-tally"><h3>Pack opened</h3>
      <p>${count} new · ${duplicates} ${duplicates===1?"duplicate":"duplicates"} · ${run.product===currencyPack?"Currency Pack":finishesWon || "No foil"}</p></div>
      <div class="uv-pack-spread">${pulls.join("")}</div>`)+`
      <div class="uv-pack-peek" data-v-packpeek aria-hidden="true" hidden></div>
      <div class="uv-pack-done">
        ${haul || repeatProduct===jesterPack?"":`<button type="button" class="uv-button${snapshot.sealed?"":" uv-open"}" data-v-rebuy></button>`}
        <button type="button" class="uv-button uv-open" data-v-more></button>
      </div>`;
    const done=find("packexit");
    done.classList.add("uv-button");
    done.setAttribute("data-v-done","");
    body.querySelector(".uv-pack-done").prepend(done);
    paintPullPrices();
    applyPrints(scene);
    if(haul)showTiles(body);
    else dealTiles(body);
    // The closed part draws when it is opened.
    if(find("haulmore"))find("haulmore").ontoggle=()=>showTiles(body);
    if(find("rebuy"))find("rebuy").onclick=()=>openShop({repeatPack:repeatProduct});
    bindNextPack(run);
    const peek=find("packpeek"),bursts=new Map();
    for(const button of body.querySelectorAll("[data-pick]")){
      const c=run.cards[Number(button.dataset.pick)];
      const item=collectible(c.item),rank=faceRank(item,savedFinish(c));
      // In a long list, only the loudest drops keep their burst.
      if(!c.sale && !lowEffects() && (!haul || burstStrength(item,rank)===1))summaryBurst(button,item,rank,bursts);
      const preview=()=>{
        hideHint();
        // Share the stash's single large print and foil renderer. Skip cards
        // crossed on the way to a different pick, including after a resize.
        hoverTimer=setTimeout(()=>{
          if(run!==packRun || view || shop || !button.isConnected || scene.hidden ||
             !button.matches(":hover,:focus-visible") || cardHidden())return;
          const box=button.getBoundingClientRect();
          peek.dataset.side=box.left+box.width/2<innerWidth/2?"right":"left";
          showPrintPreview(peek,item,rank);
        },110);
      };
      button.onpointerenter=e=>{if(e.pointerType!=="touch")preview();};
      button.onpointerleave=hideHint;
      button.onfocus=()=>{if(button.matches(":focus-visible"))preview();};
      button.onblur=()=>{if(!button.matches(":hover"))hideHint();};
      button.onclick=()=>{
        hideHint();
        if(unsoldPull(run,Number(button.dataset.pick)).sale)return;
        run.focus=button;
        scene.hidden=true;dialog.classList.remove("uv-showing");
        inspect(collectible(c.item),c.foil,"earned",c.finish);
      };
      button.onpointermove=e=>{
        if(!peek.hidden && button.dataset.print!=="standard")press?.aim(button,e);
      };
    }
    done.focus({preventScroll:true});
  }

  // What a raid won besides its cards and jewels, and what for.
  const raidWinnings=raid=>[...(raid.killed && raid.paid?[[raid.boss.loot,"Boss loot"]]:[]),...(raid.prizes?[[raid.prizes,raid.allies.length?"Party bonus":"Passive bonus"]]:[])];
  function haulOverview(haul,pulls,duplicates,finishesWon,raid){
    const facts=[raid?["You earned",numbers(raid.pay)+" Ex"]:["Cards",numbers(haul.cards.length)],["Big hits",numbers(haul.won)],["New cards",numbers(haul.fresh)]];
    const {top}=haul,hits=pulls.slice(top,top+haul.hits),rest=pulls.slice(top+haul.hits);
    const {title,detail}=raid?raidOutcome(raid):{title:"Packs opened",detail:"The boss wasn’t there, so these did no damage."};
    const few=Math.max(hits.length,rest.length);
    const won=raid?raidWinnings(raid):[];
    const found=raid?.found || [];
    if(won.length)loadOrbs(["divine","exalted"]);
    const group=(title,note,tiles)=>tiles.length?`<section><h4>${title}${note?"<small>"+note+"</small>":""}</h4>
      <div class="uv-haul-grid" style="--few:${few}">${tiles.join("")}</div></section>`:"";
    return `<div class="uv-haul-top">
        <div class="uv-raid-line uv-raid-outcome"${raid?.killed?" data-won":""}><strong>${esc(title)}</strong><span>${esc(detail)}</span></div>
        <div><h3>Total worth</h3>
          <div class="uv-haul-worth" data-v-haulworth></div></div>
        <dl>${facts.map(([name,n])=>"<div><dt>"+name+"</dt><dd>"+n+"</dd></div>").join("")}</dl>
      </div>
      <div class="uv-haul" tabindex="0" role="region" aria-label="What you opened">
        <div class="uv-raid-end">
          ${won.length || found.length?'<section class="uv-won" data-v-wonshelf aria-label="You won"><h4>'+(won.length?"You won":"You found")+'</h4>'+wonList(won,found)+"</section>":""}
          ${raid?.lost?'<p class="uv-raid-bonus uv-gems-full"><b>Jewels full</b> '+lostWords(raid.lost)+"</p>":""}
          ${raid?.xp?'<p class="uv-raid-bonus" data-v-raidxp>'+xpLine(raid.xp)+"</p>":""}
          ${raid?.classXp?'<p class="uv-raid-bonus" data-v-raidclass>'+classLine(raid.classXp)+"</p>":""}
          ${raid?.bonus?'<p class="uv-raid-bonus"><b>'+(raid.allies.length?"Party bonus":"Passive bonus")+'</b> '+esc(raid.bonus)+"</p>":""}
          <section class="uv-raid-best"><h4>Best pulls</h4><div class="uv-best-grid">${pulls.slice(0,top).join("")}</div></section>
          ${raid?raidBoard(raidSides(raid,haul).map((side,i)=>({...side,meter:raid.meter?.party[i]})),duplicates):
            '<section class="uv-raid-who"><h4>What you opened</h4><div class="uv-who-more"><dl>'+[["Packs",numbers(haul.packs)],["Cards",numbers(haul.cards.length)],["Duplicates",numbers(duplicates)],["Worth per pack","<span data-v-hauleach></span>"]]
              .map(([name,value])=>"<div><dt>"+name+"</dt><dd>"+value+"</dd></div>").join("")+"</dl></div></section>"}
        </div>
        ${hits.length?`<details class="uv-raid-more" data-v-haulmore${hits.length>HAUL_FEW?"":" open"}><summary>More big hits <b>${numbers(haul.won-haul.topWon)}</b><small>${[finishesWon,haul.hidden?haul.hidden+" more in your collection":""].filter(Boolean).join(" · ")}</small></summary>
          <div class="uv-haul-grid" style="--few:${few}">${hits.join("")}</div></details>`:""}
        ${group("Best of the rest","",rest)}
      </div>`;
  }

  // Everyone in a raid, you first.
  const raidSides=(raid,haul)=>[{name:"You",level:raid.xp?.to,role:raid.classXp?.role,classLevel:raid.classXp?.to,you:true,damage:raid.damage,pay:raid.pay,packs:haul.packs,cards:haul.cards.length,...haul.score},...raid.allies];
  const percent=(part,whole)=>Math.round(100*part/Math.max(1,whole))+"%";
  // Who did what: one row for each player. Opening a row shows that player's
  // own numbers, so nobody's packs mix with anyone else's.
  function raidBoard(party,duplicates){
    const total=party.reduce((n,p)=>n+p.damage,0),most=Math.max(1,...party.map(p=>p.damage));
    const fact=(name,value)=>"<div><dt>"+name+"</dt><dd>"+value+"</dd></div>";
    return '<section class="uv-raid-who"><h4>Who did what</h4><div class="uv-who-head" aria-hidden="true"><span>Player</span><span>Damage</span><span>DPS</span><span>Share</span></div>'+
      [...party].sort((a,b)=>b.damage-a.damage).map(({name,level,role,classLevel:inClass,damage,pay,packs,cards,meter,kinds,best,crits,you})=>
        '<details'+(party.length===1?" open":"")+' style="--share:'+(100*damage/most).toFixed(1)+'%"><summary><strong>'+levelTag(level)+(raidOnline()?nameLink(name,name,you):esc(name))+classChip(role,inClass)+'</strong><b>'+numbers(damage)+
          '</b><span>'+(meter?numbers(meter.average):"–")+'</span><span>'+percent(damage,total)+'</span></summary><div class="uv-who-more"><dl>'+
          fact("Earned",numbers(pay)+" Ex")+(meter?fact("Peak DPS",numbers(meter.peak)):"")+fact("Packs",numbers(packs))+fact("Cards",numbers(cards))+(crits?fact("Crits",numbers(crits)):"")+
          (you && duplicates!==undefined?fact("Duplicates",numbers(duplicates))+fact("Worth per pack","<span data-v-hauleach></span>"):"")+
          (best && party.length>1?fact("Best pull",esc(best.item.name)+(best.worth>0?" · "+worthMoney(best.worth):"")):"")+'</dl><ul>'+
          kinds.map(k=>'<li style="--share:'+(100*k.damage/Math.max(1,kinds[0].damage)).toFixed(1)+'%"><span>'+esc(k.product.name)+" <small>×"+numbers(k.packs)+"</small></span><b>"+
            numbers(k.damage)+"</b><span>"+percent(k.damage,damage)+"</span></li>").join("")+'</ul></div></details>').join("")+
      (party.some(p=>!p.meter)?'<p>DPS is only measured when you watch the whole fight.</p>':"")+'</section>';
  }

  // The last fights, kept on this PC only and apart from the collection.
  const FIGHTS_KEY="sse-recent-fights",FIGHTS_KEPT=10;
  function recentFights(){
    try{
      const list=JSON.parse(localStorage.getItem(FIGHTS_KEY) || "[]"),counts=(o,...keys)=>keys.every(k=>wholeAmount(o?.[k]));
      return (Array.isArray(list)?list:[]).filter(f=>f && counts(f,"at","jewels") && typeof f.boss==="string" && typeof f.title==="string" && Array.isArray(f.party) && f.party.length &&
        f.party.every(p=>counts(p,"damage","pay","packs","cards") && typeof p.name==="string" && (!p.meter || counts(p.meter,"average","peak")) &&
          (!p.best || typeof p.best.item?.name==="string") && Array.isArray(p.kinds) && p.kinds.every(k=>counts(k,"packs","damage") && typeof k.product?.name==="string"))).slice(0,FIGHTS_KEPT);
    }catch{return [];}
  }
  function keepFight(raid,haul,cards){
    const pulls=cards.slice(0,haul.top).map((c,i)=>({item:cardId(c.item),finish:savedFinish(c),worth:c.worth ?? 0,copies:haul.copies[i].length}));
    const party=raidSides(raid,haul).map(({name,level,role,classLevel:inClass,you,damage,pay,packs:opened,cards,crits,kinds,best},i)=>({name,level,role,classLevel:inClass,you,damage,pay,packs:opened,cards,crits,
      meter:raid.meter?.party[i],kinds:kinds.map(k=>({product:{name:k.product.name},packs:k.packs,damage:k.damage})),best:best && {item:{name:best.item.name},worth:best.worth}}));
    try{localStorage.setItem(FIGHTS_KEY,JSON.stringify([{at:Date.now(),boss:raid.boss.name,title:raidOutcome(raid).title,jewels:raid.found?.length || 0,won:raidWinnings(raid),found:(raid.found || []).slice(0,20),pulls,party},...recentFights()].slice(0,FIGHTS_KEPT)));}
    catch(error){console.warn("Recent fights:",error.message);}
  }
  // What a fight won, as far as it can still be shown. Fights from before
  // v1.0.147 didn't keep it.
  function fightLoot({won,found,pulls}){
    if(![won,found,pulls].every(Array.isArray))return null;
    return {won:won.filter(row=>Array.isArray(row) && row[0] && typeof row[0]==="object").map(([loot,why])=>[Object.fromEntries(Object.entries(loot).filter(([kind,n])=>giftLimit(kind) && wholeAmount(n) && n)),String(why || "")]),
      found:found.map(readJewel).filter(Boolean),
      pulls:pulls.slice(0,5).map(p=>({...p,item:collectible(p?.item)})).filter(p=>p.item).map(p=>({...p,rank:faceRank(p.item,wholeAmount(p.finish) && p.finish<finishes.length?p.finish:0)}))};
  }
  function fightLootBox(fight){
    const loot=fightLoot(fight);
    if(!loot)return '<p class="uv-fight-old">What you won was not kept for this older fight. New fights show it here.</p>';
    const {won,found,pulls}=loot,any=won.some(([row])=>Object.keys(row).length) || found.length;
    return '<section class="uv-won"><h4>You won</h4>'+(any?wonList(won,found,true):"<p>No extra loot this time.</p>")+"</section>"+
      (pulls.length?'<section class="uv-fight-pulls"><h4>Your best pulls</h4><ul>'+pulls.map(({item,rank,worth,copies})=>'<li><span class="uv-pack-thumb" data-print="'+finishes[rank].id+'">'+card(item,rank,false,"")+'</span><b>'+esc(item.name)+(copies>1?" ×"+numbers(copies):"")+"</b><small>"+(rank?esc(faceName(item,rank))+" · ":"")+worthMoney(worth)+"</small></li>").join("")+"</ul></section>":"");
  }
  let fightShown=0;
  function openFights(){
    if(!lobby || find("fights").open)return;
    fightShown=0;paintFights();find("fights").showModal();
  }
  function timeAgo(at){
    const minutes=Math.floor(Math.max(0,Date.now()-at)/60000);
    return minutes<1?"Just now":minutes<60?plural(minutes,"minute")+" ago":minutes<1440?plural(Math.floor(minutes/60),"hour")+" ago":plural(Math.floor(minutes/1440),"day")+" ago";
  }
  function paintFights(){
    const list=recentFights();fightShown=Math.max(0,Math.min(fightShown,list.length-1));
    const fight=list[fightShown];
    find("fightpage").hidden=list.length<2;
    find("fightnewer").disabled=!fightShown;find("fightolder").disabled=fightShown>=list.length-1;
    find("fightplace").textContent=(fightShown+1)+" of "+list.length;
    if(!fight){find("fightbody").innerHTML='<p class="uv-fight-none">No fights yet. Your next one shows up here.</p>';return;}
    const you=fight.party.find(p=>p.you) || fight.party[0],all=fight.party.reduce((n,p)=>n+p.damage,0);
    find("fightbody").innerHTML='<div class="uv-fight-top"><h4>'+esc(fight.title)+'</h4><small>'+esc(fight.boss)+" · "+timeAgo(fight.at)+'</small></div><dl class="uv-fight-facts">'+
      [["Your damage",numbers(you.damage)],...(fight.party.length>1?[["Party damage",numbers(all)]]:[]),["You earned",numbers(you.pay)+" Ex"],["Jewels found",numbers(fight.jewels)]]
        .map(([name,value])=>"<div><dt>"+name+"</dt><dd>"+value+"</dd></div>").join("")+"</dl>"+fightLootBox(fight)+raidBoard(fight.party);
    loadOrbs(["divine","exalted"]);applyPrints(find("fightbody"));
    find("fightbody").scrollTop=0;
  }

  const plural=(n,word)=>n.toLocaleString("en-US")+" "+word+(n===1?"":word==="box"?"es":"s");
  // Raids start in their own area. The stash only shows the way there.
  function paintRaidButton(picker){
    const shown=picker.stack?picker.stacks.get(picker.stack) || []:[...picker.stacks.values()].flat();
    const count=shown.reduce((n,entry)=>n+(entry.locked?0:(entry.carton?entry.carton.packets.filter(Boolean):[entry.receipt]).filter(box=>!packUnavailable(packFor(box))).length),0);
    find("openall").innerHTML="Raid Boss <b>"+numbers(count)+"</b>";
  }

  // --- boss raids: the current boss, its health and its loot
  // Loot is written like a reward code: {divine:2, exalts:500}.
  const numbers=n=>n.toLocaleString("en-US");
  const knownLoot=([kind,n])=>safeAmount(n) && n>0 && n<=giftLimit(kind);
  const readLoot=loot=>Object.fromEntries(Object.entries(loot || RAID_BOSSES[0].loot).filter(knownLoot));
  const lootNames=loot=>Object.entries(loot).map(([kind,n])=>{
    if(kind==="divines" || kind==="exalts")return plural(n,kind==="divines"?"Divine Orb":"Exalted Orb");
    return giftProducts.get(kind).name+(n>1?" ×"+numbers(n):"");
  }).join(", ");
  // Up to three packs are shown one by one, more as one picture and a number.
  function lootPictures(loot){
    const list=Object.entries(loot),few=list.every(([kind])=>giftProducts.has(kind) && kind!=="booster") && list.reduce((n,row)=>n+row[1],0)<4;
    return list.map(([kind,n])=>{
      if(!giftProducts.has(kind))return '<span class="uv-loot-item">'+money(kind==="divines"?"divine":"exalted",n)+'</span>';
      const p=giftProducts.get(kind),picture=kind==="booster"?'<span class="uv-loot-box">'+displayBox(p.size)+'</span>':
        '<img src="rank-coins/shop-'+p.id+'.png" alt="" draggable="false">';
      return few?picture.repeat(n):'<span class="uv-loot-item">'+picture+(n>1?"<b>×"+numbers(n)+"</b>":"")+'</span>';
    }).join("");
  }
  // Everything a raid won you, each with its picture and where it went.
  function wonList(rows,found=[],past=false){
    return '<ul>'+rows.flatMap(([loot,why])=>Object.entries(loot).map(([kind,n])=>'<li>'+(giftProducts.has(kind)?lootPictures({[kind]:1}):'<i class="uv-money" data-orb="'+(kind==="divines"?"divine":"exalted")+'" aria-hidden="true"></i>')+
      '<span><b>'+esc(lootNames({[kind]:n}))+'</b><small>'+(past?why:(why?why+" · ":"")+"in your "+(kind==="booster"?"box stash":giftProducts.has(kind)?"pack stash":"wallet"))+'</small></span></li>')).join("")+
      found.map(jewel=>'<li title="'+esc(gemStats(jewel).join("\n"))+'">'+gemPicture(jewel.kind)+'<span><b>'+esc(gemName(jewel))+'</b><small>'+(past?"Jewel":"In your jewels")+'</small></span></li>').join("")+'</ul>';
  }
  const lostWords=n=>"You missed "+numbers(n)+(n===1?" jewel":" jewels")+" because you have no room. Discard or sell some to find more.";
  function showWon(loot,found=[],lost=0){
    loadOrbs(["divine","exalted"]);
    find("won").querySelector("p").textContent=loot?"The boss fell, and you helped.":found.length?"Your last raid found this."+(lost?" "+lostWords(lost):""):lostWords(lost);
    find("wonlist").innerHTML=wonList(loot?[[loot]]:[],found);
    if(!find("won").open)find("won").showModal();
  }
  // The Arbiter and Atziri have one whole picture. The others are a figure over its room.
  function raidPicture(face,boss){
    face.dataset.boss=boss.id;
    const whole={arbiter:"arbiter-of-ash",atziri:"atziri"}[boss.id];
    if(whole){face.querySelector("b").style.backgroundImage='url("art/'+whole+'.jpg")';return;}
    raidScripts().then(()=>{
      if(face.dataset.boss!==boss.id)return;
      const {back,figure}=window.SSERaidArt.bosses[boss.id];
      face.querySelector("i").style.backgroundImage='url("'+back+'")';
      face.querySelector("b").style.backgroundImage='url("'+figure+'")';
    }).catch(()=>{});
  }
  // How the raid left the boss, for the top of its results.
  function raidOutcome(raid){
    const {title,detail}=raidEnd(raid),{missed}=raid;
    return {title,detail:detail+(missed?.length?" "+missed.join(" and ")+" didn’t make it into this fight.":"")};
  }
  // The boss by name, at the start of a sentence.
  const bossFirst=boss=>boss.short[0].toUpperCase()+boss.short.slice(1);
  function raidEnd({boss,left,sent,killed,paid,live,blow,alone}){
    if(live && killed)return {title:"Your party beat "+boss.short+"!",detail:(blow==="you"?"You landed the killing blow. ":blow?blow+" landed the killing blow. ":"")+
      lootNames(boss.loot)+(paid?" added to your stash.":" are waiting in the raid area.")};
    if(alone && left)return {title:"You fought alone this time",detail:"The rest of your party didn’t make it into this fight. Your damage still counts. "+bossFirst(boss)+" has "+numbers(left)+" of "+numbers(boss.health)+" life left."};
    if(!sent)return {title:"Your raid is saved",detail:"The boss of the day didn’t answer. Your damage will be sent again the next time you open Raid Boss."};
    if(killed)return {title:"You landed the killing blow!",detail:lootNames(boss.loot)+(paid?" added to your stash.":" are waiting in the raid area.")+" A new boss comes in "+bossLeaves()+"."};
    if(!left)return {title:bossFirst(boss)+" was already beaten",detail:"Someone else beat "+boss.short+" before your cards hit. You keep every card and your Ex."};
    return {title:bossFirst(boss)+" is still alive",detail:numbers(left)+" of "+numbers(boss.health)+" life left. When "+boss.short+" is beaten, you get "+lootNames(boss.loot)+"."};
  }
  // three.js first: the stage reads it as it loads.
  // Of the large models only the one of this boss.
  const raidScripts=(id=lobbyBoss().boss.id)=>Promise.all([loadPoe2Script("rank-coins/three.js"),loadPoe2Script("rank-coins/raid-art.js"),loadPoe2Script("rank-coins/raid-arbiter.js"),loadPoe2Script("rank-coins/arbiter.js"),
      loadPoe2Script("rank-coins/boss-model.js"),...(id==="arbiter" || id==="atziri"?[loadPoe2Script("rank-coins/"+id+"-model.js"),loadPoe2Script("rank-coins/raid-"+id+"-model.js").catch(()=>{})]:[])])
    .then(()=>loadPoe2Script("rank-coins/raid.js"));
  // Everything a fight needs. Without 3D effects there is nothing to build.
  const raidStage=()=>effectsOff()?Promise.resolve():raidScripts().then(()=>window.SSERaid.warm(lobbyBoss().boss.id)).catch(()=>{});
  let raidRest;
  // Give the graphics memory back once raids have been idle for a while.
  function restRaid(){
    clearTimeout(raidRest);
    raidRest=setTimeout(()=>{if(packRun?.raiding || lobby)restRaid();else window.SSERaid?.release();},90000);
  }
  // --- the boss of the day: one boss shared by every player, kept by a small
  // server. Nobody needs a group: any damage earns the loot. SSE sends the cards a raid opened and the name chosen in the raid
  // area. The server works out the damage and never sees the collection.
  let dailyBoss=null,dailyDown=false,dailyNews="",dailyWon=null,dailyLook=null,dailySend=null;
  const BOSS_HOLDS=120000,pause=ms=>new Promise(ok=>setTimeout(ok,ms));
  // The server didn't hear it, or was too busy. Asking again may help.
  const passing=error=>error.message==="offline" || error.message==="slow_down";
  const raidOnline=()=>window.sseStartup?.raidServer===true;
  const wholeAmount=n=>Number.isSafeInteger(n) && n>=0;
  const askServer=(action,body)=>webviewJson({type:"poe2-raid",action,body},10000+(body?JSON.stringify(body).length/100:0),"offline");
  const raidName=()=>cleanRaidName(state.poe2Cards?.raidName);
  // The server cleans names the same way.
  function cleanRaidName(name){
    const clean=typeof name==="string"?name.normalize("NFKC").replace(/[^\p{L}\p{N} _.'-]/gu,"").replace(/\s+/g," ").trim():"";
    return [...clean].slice(0,20).join("") || "Exile";
  }
  // The name is chosen once and kept by the server. Only a reset by the owner
  // brings the box back, and then the old name isn't offered again.
  const nameless=()=>raidOnline() && dailyBoss?.profile?.name===null;
  function keepName(profile){
    if(!profile || profile.name===null && !profile.reset)return;
    const name=profile.name===null?undefined:cleanRaidName(profile.name);
    if(state.poe2Cards?.raidName!==name)try{saveBinder({raidName:name});}catch(error){console.warn("Raid name:",error.message);}
  }
  const nameNews={name_taken:"Someone already has that name.",bad_name:"Choose another name, with letters or numbers.",name_set:"You already have a name.",slow_down:"Too many tries. Wait a minute."};
  async function chooseName(){
    const input=find("raidname"),word=find("nameword"),button=find("namesave"),typed=input.value.trim();
    if(!typed || button.disabled)return word.textContent=typed?word.textContent:"Type a name first.";
    button.disabled=true;word.textContent="";
    try{
      const {name}=await askServer("name",{name:cleanRaidName(typed)});
      if(typeof name!=="string")throw Error("offline");
      // An answer to an older question may still say there is no name.
      await dailyLook;
      if(dailyBoss)dailyBoss.profile={name,reset:false};
      keepName({name});
      if(lobby){find("lobbygo").focus({preventScroll:true});paintBoss();paintLobby();void visitBoss();}
    }catch(error){
      word.textContent=nameNews[error.message] || "Your name can’t be saved right now. Try again.";
      if(error.message==="name_set")void visitBoss();
    }
    button.disabled=false;
  }
  // Beaten bosses to be paid for. A server without chosen loot only sends days.
  const wonBosses=(r,days)=>Array.isArray(r.won)?r.won:days.map(({day})=>({day}));
  // The life everyone starts with. Servers from before it was 200 don't say it.
  const baseLife=()=>wholeAmount(dailyBoss?.life) && dailyBoss.life<=10000?dailyBoss.life:100;
  function readBoss(r){
    const boss=RAID_BOSSES.find(b=>b.id===r.boss);
    if(!boss || !/^\d{4}-\d\d-\d\d$/.test(r.day) || ![r.health,r.left,r.now,r.ends,r.players,r.you?.damage,r.you?.packsLeft].every(wholeAmount) ||
       !r.health || r.left>r.health || !Array.isArray(r.rewards))throw Error("offline");
    learnTime(r.now);
    return {...r,boss:{...boss,health:r.health,loot:readLoot(r.loot)},won:wonBosses(r,r.rewards),received:performance.now()};
  }
  // The raid that is saved but not counted yet. The server counts each raid
  // once, so after a lost answer it is simply sent again.
  function sendRaid(){
    return dailySend??=(async()=>{
      const waiting=state.poe2Cards?.dailyRaid;
      if(!waiting)return null;
      const settled=()=>{if(state.poe2Cards?.dailyRaid?.id===waiting.id)saveBinder({dailyRaid:undefined});};
      const opened=collectionReceipts().map(row=>row?.uniqueBox).filter(box=>box?.daily===1 && box.item && box.openedAt>=waiting.at);
      if(!opened.length){settled();return null;}
      const cards=box=>openedCards(box).map(c=>[cardId(c.item),savedFinish(c),prizedCard(c)?1:0]);
      try{
        const feats=raidFeats(opened),reply=await askServer("raid",{id:waiting.id,name:raidName(),packs:opened.map(box=>({product:packFor(box).id,cards:cards(box)})),strikes:1,gems:2,...feats,...(waiting.tree?{tree:waiting.tree}:{}),...(waiting.jewels?{jewels:waiting.jewels}:{}),...(waiting.role?{role:waiting.role}:{})});
        if(![reply.health,reply.before,reply.after,reply.counted].every(wholeAmount) || !reply.health || reply.before>reply.health || reply.after>reply.before)throw Error("offline");
        settled();
        foundJewels(reply);
        // The order the server counted in, for the fight to show.
        return {...reply,sent:{boxes:opened,stars:feats.stars}};
      }catch(error){
        // A raid the server can never accept must not block the next one.
        if(/^(bad_|too_big|too_many)/.test(error.message))settled();
        throw error;
      }
    })().finally(()=>{dailySend=null;});
  }
  // For the leaderboard: how many seconds the raid takes, and its dearest card
  // at the value it had when it was opened.
  function raidFeats(opened){
    const pulls=opened.flatMap((box,p)=>openedCards(box).map((card,i)=>({card,spot:[p,i]}))).map(({card,spot})=>{
      const item=collectible(cardId(card.item)),rank=item?faceRank(item,savedFinish(card)):0;
      return {card,spot,rank,worth:card.worth ?? 0,cue:item && pullCue(item,rank)};
    }).sort((a,b)=>b.worth-a.worth || b.rank-a.rank);
    const [{card,worth}]=pulls,seconds=Math.round(hitLength(pulls)*1000)/1000,stars=pourPlan(pulls,RAID_CARDS,RAID_HITS).hits.map(p=>p.spot);
    return worth>0?{seconds,stars,best:[cardId(card.item),savedFinish(card),worth]}:{seconds,stars};
  }
  // --- the leaderboard: what each player did in every raid so far. It has its
  // own window with one table, ranked by the column you click. The server only
  // lists chosen names.
  const boards=[
    {id:"damage",name:"Damage",note:"All damage dealt to raid bosses since 23 December 2026."},
    {id:"dps",name:"DPS",note:"Best single raid: its damage for each second it took to throw the cards."},
    {id:"packs",name:"Packs",note:"Packs opened in raids. Packs opened anywhere else don’t count."},
    {id:"worth",name:"Best drop",note:"The dearest card pulled in a raid, at its value when it was opened."}
  ];
  const BOARD_ROWS=10;
  let boardData=null,boardRank="damage",boardLook=null,boardDown=false;
  function readBoard({top,you}){
    const good=row=>row && boards.every(({id})=>Number.isFinite(row[id]) && row[id]>=0);
    if(!good(you) || !boards.every(({id})=>Array.isArray(top?.[id]) && top[id].every(good) && wholeAmount(you.place?.[id])))throw Error("offline");
    // Levels come from all damage ever. The leaderboard counts its own.
    for(const row of [you,...boards.flatMap(({id})=>top[id])])if(!wholeAmount(row.xp))delete row.xp;
    return {top,you};
  }
  function openBoard(){
    if(!lobby || find("board").open)return;
    find("board").showModal();
    boardLook??=askServer("board").then(reply=>{boardData=readBoard(reply);boardDown=false;})
      .catch(error=>{boardDown=true;console.warn("Leaderboard:",error.message);})
      .finally(()=>{boardLook=null;if(find("board").open)paintBoard();});
    paintBoard();
  }
  function paintBoard(){
    const {id:rank,name:ranked,note}=boards.find(b=>b.id===boardRank),top=(boardData?.top[rank] || []).slice(0,BOARD_ROWS),you=boardData?.you;
    for(const button of find("boardhead").querySelectorAll("button"))
      button.parentElement.setAttribute("aria-sort",button.dataset.board===rank?"descending":"none");
    const drop=one=>{
      const item=one.item && collectible(one.item),face=item?faceRank(item,wholeAmount(one.finish) && one.finish<finishes.length?one.finish:0):0;
      const name=item?item.name+(face?" · "+faceName(item,face):""):"";
      return "<div>"+(item?'<small title="'+esc(name)+'" style="--loot:'+lootColour(item,face)+'">'+esc(name)+"</small>":"")+"<span>"+(one.worth?worthMoney(one.worth):"–")+"</span></div>";
    };
    const row=(place,name,one,mine)=>"<tr"+(mine?" data-you":"")+"><td>"+place+'</td><th scope="row">'+name+"</th>"+
      boards.map(({id})=>"<td"+(id===rank?" data-ranked":"")+">"+(id==="worth"?drop(one):one[id]?numbers(one[id]):"–")+"</td>").join("")+"</tr>";
    // Empty rows keep your own row in one place.
    find("boardlist").innerHTML=top.map((one,i)=>row(i+1,(treeOffered()?levelTag(levelOf(one.xp ?? one.damage)):"")+nameLink(String(one.name).slice(0,20),String(one.name).slice(0,20)+(one.you?" (you)":""),one.you),one,one.you)).join("")+
      '<tr aria-hidden="true"><td colspan="6"></td></tr>'.repeat(BOARD_ROWS-top.length);
    find("boardyou").innerHTML=you?row(you.place[rank]?numbers(you.place[rank]):"–",(treeOffered()?levelTag(levelOf(you.xp ?? you.damage)):"")+"You",you,true):'<tr aria-hidden="true"><td colspan="6"></td></tr>';
    find("boardword").textContent=boardDown?"The leaderboard can’t be reached right now.":!boardData?"Loading…":top.length?"":"Nobody is listed yet.";
    find("boardnote").textContent=(nameless()?"Choose your name in the Raid Boss screen to be listed. ":"")+"Ranked by "+(rank==="dps"?ranked:ranked.toLowerCase())+". "+note;
  }
  // Every beaten boss you hurt pays once. The saved claim stops a second pay.
  async function claimBosses(won){
    const got={};let paid=0;
    for(const {day,loot} of won.slice(-40)){
      if(!/^\d{4}-\d\d-\d\d$/.test(day))continue;
      // Loot from a newer version waits for the update instead of being cut short.
      const items=readLoot(loot),kinds=Object.keys(items);
      if(!kinds.length || loot && kinds.length!==Object.keys(loot).length)continue;
      const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("sse boss of the day "+day));
      const id=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
      if(!grantReward({id,start:0,end:0,items},Date.now()))continue;
      paid++;
      for(const kind of kinds)got[kind]=(got[kind] || 0)+items[kind];
    }
    if(paid){
      dailyWon=got;
      dailyNews="The boss of the day fell! "+lootNames(got)+" added to your stash.";
      paintPackCount();
    }
    return paid;
  }
  function visitBoss(){
    return dailyLook??=(async()=>{
      try{
        // A raid that has to wait a little longer doesn't hide the boss.
        const late=await sendRaid().catch(error=>{if(error.message==="offline")throw error;});
        dailyBoss=readBoss(await askServer("boss"));
        dailyDown=false;
        keepName(dailyBoss.profile);
        const paid=await claimBosses(dailyBoss.won);
        if(lobby && (paid || late?.found.length || late?.lost)){fillLobby();showWon(paid?dailyWon:null,late?.found,late?.lost);}
        if(lobby && treeOffered() && (!bag || (dailyBoss.you.trades || 0)!==bag.waiting))void loadBag();
      }catch(error){
        // One missed answer changes nothing. What he said a moment ago still holds.
        dailyDown=!dailyBoss || performance.now()-dailyBoss.received>BOSS_HOLDS;
        console.warn("Boss of the day:",error.message);
        const mine=lobby;
        if(mine){clearTimeout(mine.again);mine.again=setTimeout(()=>{if(lobby===mine && !cardHidden())void visitBoss();},5000);}
      }
    })().finally(()=>{
      dailyLook=null;
      if(lobby){paintBoss();paintLobby();}
    });
  }
  // Sends this raid, and works out what the fight has to show: the health lost
  // to you, and in a live party to your friends. Nobody else is shown.
  async function joinBoss(raid,live){
    const seen=dailyBoss,had={xp:seen?.you?.xp,classes:{...seen?.you?.classXp}},id=state.poe2Cards?.dailyRaid?.id;
    // Raids need a few seconds between them. With a party waiting, a bad line
    // is worth more tries. Alone, anything else can wait.
    const until=performance.now()+(live?35000:0);
    // The fight starts for everyone at once, so it is built before you are in.
    const built=live && Promise.race([raidStage(),pause(16000)]);
    let reply=null;
    for(let tries=0;!reply;tries++)try{reply=await sendRaid();}
    catch(error){
      console.warn("Boss of the day:",error.message);
      const slow=error.message==="too_fast";
      if(!(slow && !tries) && !(live && (slow || passing(error)) && performance.now()<until))break;
      await pause(slow?3000:1500);
    }
    const health=reply?reply.health:seen.health,before=reply?reply.before:seen.left;
    // Without an answer, never show a win that may not be one.
    const left=reply?reply.after:Math.max(Math.min(1,before),before-raid.damage),boss={...seen.boss,health,loot:reply?.loot?readLoot(reply.loot):seen.boss.loot};
    Object.assign(raid,{boss,left,sent:!!reply,killed:reply?.killed===true,
      from:Math.max(0,health-before),to:health-left});
    if(raid.killed)raid.paid=await claimBosses(wonBosses(reply,[reply])).catch(()=>0);
    if(reply){gainXp(raid,had,reply);raid.found=reply.found;raid.lost=reply.lost;raid.order=reply.sent;takeBars(raid,reply);}
    if(live && reply){await built;await joinParty(raid,live,id,had);}
    // The others don't have to wait for packs that never arrive.
    else if(live)tellParty({ready:false});
    if(reply)await payBonus(raid,id).catch(error=>console.warn("Raid bonus:",error.message));
    dailyNews="";
  }
  // The element bars as the server worked them out, and what your raid did with
  // them. An older server doesn't send any.
  function takeBars(raid,{bars,mine,foe}){
    takeStrikes(raid,foe,mine);
    const steps=Object.entries(bars?.steps || {}).filter(([kind,list])=>ELEMENTS[kind]?.bar && Array.isArray(list) && list.length>1 && list.every(Number.isFinite));
    if(!steps.length || !Array.isArray(bars.effects) || !wholeAmount(mine?.damage) || !mine.damage || !Array.isArray(mine.kinds))return;
    raid.bars={steps:Object.fromEntries(steps),effects:bars.effects.filter(e=>Array.isArray(e) && ELEMENTS[e[0]]?.bar && e[1]>=0 && e[2]>e[1]).slice(0,9)};
    raid.damage=mine.damage;raid.kindDamage=new Map(mine.kinds);
  }
  // Her attacks on the players, and what they did to your health.
  const readLife=life=>life && wholeAmount(life.most) && life.most && Array.isArray(life.left) && life.left.every(wholeAmount) && Array.isArray(life.downs)?
    {most:life.most,left:life.left.slice(0,3),downs:life.downs.filter(d=>Array.isArray(d) && d[0]>0 && d[1]>d[0]).slice(0,3).map(([at,until,by])=>({at,until,...(by===undefined?{}:{by:String(by).slice(0,20)})})),...readClassLife(life)}:null;
  // What a class did in the fight, as the server worked it out: the moments in
  // which you did more damage, and what else came of it.
  const CLASS_PAY=["duelist6","warlord6","diviner6","gambler4","illusionist6","bloodlord6"];
  function readClassLife({stand,powers,took,saves,start,earn,dice,coins,aid,left}){
    const few=(list,good)=>Array.isArray(list) && list.length && list.length<=3 && list.every(good),hits=few(took,wholeAmount) && took.length===left.length && few(saves,s=>["","dodge","decoy"].includes(s)) && saves.length===left.length;
    return {...(Array.isArray(powers)?{powers:powers.filter(p=>Array.isArray(p) && CLASS_NODES.some(node=>node.id===p[0]) && p[1]>=0 && p[2]>p[1] && p[2]<=1 && p[3]>0 && p[3]<=400).slice(0,40)}:{}),
      ...(hits?{took,saves}:{}),...(wholeAmount(start) && start?{start}:{}),...(wholeAmount(stand) && stand<3?{stand}:{}),...(wholeAmount(earn) && earn<=60 && earn?{earn}:{}),
      ...(few(dice,n=>Number.isInteger(n) && n>0 && n<7)?{dice}:{}),...(few(coins,n=>n===0 || n===1)?{coins}:{}),
      // The party buffs of others that did something, each with the attack it was for.
      ...(Array.isArray(aid)?{aid:aid.filter(a=>Array.isArray(a) && CLASS_NODES.some(node=>node.party && node.id===a[0]) && Number.isInteger(a[1])).slice(0,18)}:{})};
  }
  function takeStrikes(raid,foe,mine){
    const you=readLife(foe?.you),strikes=(Array.isArray(foe?.strikes)?foe.strikes:[]).filter(s=>Array.isArray(s) && s[0]>=0 && s[1]>s[0] && s[1]<1 && ["hit","knock","ice"].includes(s[2])).slice(0,3);
    const stun=foe?.stun,steps=(Array.isArray(stun?.steps)?stun.steps:[]).filter(n=>n>=0 && n<=100).slice(0,60),on=(Array.isArray(stun?.on)?stun.on:[]).filter(s=>Array.isArray(s) && s[0]>0 && s[1]>s[0]).slice(0,12);
    if(!you || !strikes.length || you.left.length!==strikes.length || !wholeAmount(mine?.damage) || !mine.damage || !Array.isArray(mine.kinds)){raid.foe=null;return;}
    raid.foe={you,strikes:strikes.map(([from,at,how])=>({from,at,how})),stun:{steps,rally:stun?.rally===1,on:on.map(([from,to,crush])=>({from,to,...(crush===1?{crush:true}:{})}))}};
    raid.damage=mine.damage;raid.kindDamage=new Map(mine.kinds);
  }
  // Your raid is counted. Now wait for the rest of the party, and show all of
  // it as one fight that starts for everyone at the same moment.
  async function joinParty(raid,{code,fight},id,had){
    let line=null;
    const until=performance.now()+50000;
    while(!line)try{line=await askParty({do:"fight",code,fight,raid:id,length:raid.length,counts:bonusCounts(raid.counting)},32000);}
    catch(error){
      console.warn("Live party:",error.message);
      if(!passing(error) || performance.now()>until)break;
      await pause(1500);
    }
    if(!line || ![line.health,line.before,line.after,line.startsIn].every(wholeAmount) || !line.health || line.before>line.health || line.after>line.before ||
       !Array.isArray(line.allies) || !Array.isArray(line.won)){raid.alone=true;return;}
    const boss={...raid.boss,health:line.health,loot:readLoot(line.loot)};
    Object.assign(raid,{live:true,boss,left:line.after,killed:line.killed===true,blow:typeof line.blow==="string"?line.blow.slice(0,20):"",
      from:line.health-line.before,to:line.health-line.after,allies:raidParty(readAllies(line.allies)).filter(ally=>ally.damage),
      missed:(Array.isArray(line.missed)?line.missed:[]).slice(0,PARTY_SEATS-1).map(name=>String(name).slice(0,20)),
      length:Math.min(60,Math.max(raid.length,Number(line.length) || 0)),startAt:performance.now()+Math.min(5000,line.startsIn)});
    takeBars(raid,line);
    gainXp(raid,had,line);
    // The killing blow may have paid already. Every boss still pays only once.
    if(raid.killed)raid.paid=await claimBosses(line.won).catch(()=>0)+(raid.paid || 0);
  }
  // --- levels, the passive tree and the bonuses it adds to. Older servers don't
  // say how much XP you have. Without that there are no levels and no tree.
  const packCounts=list=>list.reduce((all,p)=>{const id=p.id ?? p.product.id;return {...all,[id]:(all[id] || 0)+1};},{});
  const treeOffered=()=>wholeAmount(dailyBoss?.you?.xp);
  const myXp=()=>treeOffered()?dailyBoss.you.xp:0,myLevel=()=>levelOf(myXp()),myPoints=()=>levelPoints(myLevel());
  // The elements count only once the raid server knows them too.
  const elementsOffered=()=>dailyBoss?.elements===3;
  const myTree=()=>{
    const {nodes}=state.poe2Cards?.raidTree || {};
    return readTree(elementsOffered() || !Array.isArray(nodes)?nodes:nodes.filter(id=>!newer(id)),myPoints());
  };
  // How jewels drop, if this server lets your damage find them.
  const jewelDrops=()=>{const d=dailyBoss?.drops;return d && [d.chance,d.damage,d.hunter].every(n=>wholeAmount(n) && n>0)?d:null;};
  const dropWords=()=>{const d=jewelDrops();return d?"Every "+numbers(d.damage)+" damage you do has a "+d.chance+"% chance to drop one.":"";};
  // Synergies too. Then a fight, and a profile, has your passives and those.
  const pairsOffered=()=>elementsOffered() && dailyBoss.synergies===2;
  const fightTree=()=>pairsOffered()?withPairs([...myTree(),...myClassNodes()]):myTree();
  // Your class, if this server knows them, and the passives you took in it. The
  // save keeps the points of every class you tried.
  const classesOffered=()=>pairsOffered() && dailyBoss.classes===2;
  // Its level comes from the damage you did with it, and each level is one point.
  const classXpOf=role=>{const n=dailyBoss?.you?.classXp?.[role];return wholeAmount(n)?n:0;},classLevelOf=role=>classLevel(classXpOf(role));
  const classTitle=(role,level)=>"Level "+level+" "+CLASSES[role].name;
  // Somebody's class beside their name: its picture and level.
  const classChip=(role,level)=>Object.hasOwn(CLASSES,role || "") && wholeAmount(level) && level>0 && level<=CLASS_XP.length?'<span class="uv-class-chip" title="'+classTitle(role,level)+'" aria-label="'+classTitle(role,level)+'">'+passivePicture(role+"7")+"<em>"+level+"</em></span>":"";
  const myClass=()=>{const {role}=state.poe2Cards?.raidTree || {};return classesOffered() && Object.hasOwn(CLASSES,role || "")?role:"";};
  const classSaved=role=>{const list=state.poe2Cards?.raidTree?.roles?.[role];return readClass(Array.isArray(list)?list.filter(id=>String(id).startsWith(role)):[],classLevelOf(role));};
  const myClassNodes=()=>myClass()?classSaved(myClass()):[];
  const freeClassPoints=()=>classesOffered()?(myClass()?classLevelOf(myClass()):1)-myClassNodes().length:0;
  // All passives of another player, or of a save.
  const wholeTree=list=>[...readTree(list),...readClass(list)];
  // The synergies a passive can be part of, each with the other one it needs.
  const pairsOf=id=>pairsOffered()?SYNERGIES.filter(({needs})=>needs.includes(id)).map(pair=>({pair,other:treeNode(pair.needs.find(n=>n!==id)).node,pack:treeNode(pair.needs.find(n=>n!==id)).pack})):[];
  // Elements and general passives came later than the rest of the tree.
  const newer=id=>{const node=treeNode(id)?.node;return !!(node?.element || node?.general);};
  const freePoints=()=>myPoints()-myTree().length;
  // The level that gives the next point, if there is one.
  const nextPoint=level=>{for(let n=level+1;n<=MAX_LEVEL;n++)if(levelPoints(n)>levelPoints(level))return n;};
  // A player's level, in front of the name so a long name can't hide it.
  const levelBadge=(level,what)=>'<small class="uv-level" title="'+what+" "+level+'" aria-label="'+what+" "+level+'">'+level+"</small>";
  const levelTag=level=>wholeAmount(level) && level>0 && level<=MAX_LEVEL?'<small class="uv-level" title="Level '+level+'" aria-label="Level '+level+'">'+level+'</small> ':"";
  const ownTag=()=>treeOffered()?levelTag(myLevel()):"";
  // A name that opens that player's profile. Someone without a chosen name has none.
  const nameLink=(name,text=name,you=false)=>you || name!=="Exile"?'<button type="button" class="uv-name" data-profile="'+(you?"":esc(name))+'" title="Show profile">'+esc(text)+'</button>':esc(text);
  // Everyone has a portrait: one of the game's own icons, always the same for a name.
  const PORTRAITS=["any5","any6","any8","any12","any14","any15","any16","celestial2","celestial3","celestial4","celestial7","cow1","cow3","cow4","cow6","currency6","eclipse1","eclipse2","eclipse5","eclipse6","eclipse7","mirror1","mirror3","mirror5","mirror7","standard3","standard6","standard7"];
  const portrait=(name,level="")=>'<span class="uv-portrait">'+passivePicture(PORTRAITS[[...name].reduce((h,c)=>(h*31+c.codePointAt(0))>>>0,7)%PORTRAITS.length])+level+'</span>';
  // Rebuilding an unchanged list would lose a click or the focus.
  function fillChanged(name,html){
    const box=find(name);
    if(box.dataset.shown!==html){box.innerHTML=html;box.dataset.shown=html;}
  }
  // What a raid did for your level. A party's last blow is shared out first, so
  // its own answer decides.
  function gainXp(raid,{xp:had,classes},{xp,classXp:own}){
    if(!wholeAmount(had) || !wholeAmount(xp))return;
    raid.xp={gained:Math.max(0,xp-had),from:levelOf(had),to:levelOf(xp),xp};
    if(dailyBoss?.you)dailyBoss.you.xp=xp;
    // The same for the class you fought with.
    if(!classesOffered() || !Object.hasOwn(CLASSES,own?.role || "") || !wholeAmount(own.xp))return;
    const before=wholeAmount(classes[own.role])?classes[own.role]:0;
    raid.classXp={role:own.role,gained:Math.max(0,own.xp-before),from:classLevel(before),to:classLevel(own.xp),xp:own.xp};
    dailyBoss.you.classXp={...dailyBoss.you.classXp,[own.role]:own.xp};
  }
  function xpLine({gained,from,to,xp}){
    const points=levelPoints(to)-levelPoints(from);
    return "<b>"+(to>from?"Level up! You are now level "+to+".":"Level "+to+":")+"</b> +"+numbers(gained)+" XP"+
      (points>0?" and "+plural(points,"new passive point"):"")+(to<MAX_LEVEL?". "+numbers(levelXp(to+1)-xp)+" XP to level "+(to+1)+".":".");
  }
  function classLine({role,gained,from,to,xp}){
    const {name}=CLASSES[role];
    return "<b>"+(to>from?"Class level up! Your "+name+" is now level "+to+".":classTitle(role,to)+":")+"</b> +"+numbers(gained)+" XP"+(to>from?" and "+plural(to-from,"new class point"):"")+
      (to<CLASS_XP.length?". "+numbers(CLASS_XP[to]-xp)+" XP to level "+(to+1)+".":". This is the highest level.");
  }
  // Raid bonuses last the whole fight, at full strength for your first packs on
  // each boss.
  function bonusUsed(day){
    const {day:last,used}=state.poe2Cards?.raidTree || {};
    return last===day && wholeAmount(used)?used:0;
  }
  // How strong they are for the packs going in, from 0 to 1.
  function bonusStrength(going){
    const used=bonusUsed(dailyBoss?.day),packs=[...going].reduce((n,[,count])=>n+count,0);
    let sum=0;for(let i=1;i<=packs;i++)sum+=bonusShare(used+i);
    return packs?sum/packs:bonusShare(used+1);
  }
  // Packs that count for less than one, as whole packs: for what friends see.
  function bonusCounts(counting){
    const sums={};for(const {id,share} of counting)sums[id]=(sums[id] || 0)+share;
    return Object.fromEntries(Object.entries(sums).map(([id,n])=>[id,Math.round(n)]));
  }
  // What each pack of a raid gets of them: the dearest ones first.
  function countingPacks(packs){
    const price=({product:p})=>p.unit==="divine"?p.price*(market.exaltedPerDivine || 300):p.price || 0;
    let n=bonusUsed(dailyBoss?.day);
    return [...packs].sort((a,b)=>price(b)-price(a)).map(p=>{
      const {id}=p.product;
      return {id,pay:p.opened.raidPay,full:Math.max(p.opened.raidPay,raidPay(p.opened.raid)),crits:p.hits?.filter(h=>h.crit).length || 0,most:payLimit(id,price(p)),price:price(p),share:bonusShare(++n)};
    });
  }
  // Saved like a reward, under the raid's own id, so one fight pays it once.
  async function payBonus(raid,id){
    const others=raid.allies.length,{tree,jewels=[],counting,day}=raid;
    // The same for the others, without what only their own luck decides.
    for(const ally of raid.allies)for(const {product,packs:n,pay,damage} of ally.kinds){
      const rule=raidBonus(others,product.id,ally.tree,ally.jewels),count=Math.min(n,ally.counts?.[product.id] ?? n);
      // Only a newer game pays for the damage of its passives.
      const full=hasPairs(ally.tree)?Math.max(pay,raidPay(damage)):pay,most=payLimit(product.id,product.unit==="divine"?product.price*(market.exaltedPerDivine || 300):product.price)*count;
      ally.pay+=Math.floor(Math.min(most,(full-pay+full*(rule.pay+(hasPairs(ally.tree) || !ally.tree.length?ally.foe?.earn || 0:0))/100)*count/Math.max(1,n)));
    }
    if(!id || !counting.length || !others && !tree.length)return;
    const items={},gain=raid.foe?.you.earn || 0,earner=CLASS_PAY.find(id=>tree.includes(id)),coin=raid.foe?.you.aid?.some(([id])=>id==="gambler4") && "gambler4";let {exalts,divines,packs:lucky,jackpots,by}=partyBonus(others,counting,undefined,tree,jewels,earner || coin?gain:0);
    if(gain)for(const id of [earner,coin])if(id)by[id]=1;
    if(divines)items.divines=Math.min(divines,giftLimit("divines"));
    if(exalts)items.exalts=Math.min(exalts,giftLimit("exalts"));
    // One 67 Pack per collection, so it is never a bonus.
    for(const [kind,product] of giftProducts)if(product!==jesterPack && lucky[product.id])items[kind]=Math.min(lucky[product.id],giftLimit(kind));
    const {extra,best,...kept}=state.poe2Cards?.raidTree || {};
    const raidTree={...kept,nodes:kept.nodes || [],day,used:bonusUsed(day)+counting.length};
    if(!Object.keys(items).length)return void saveBinder({raidTree});
    const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("sse party bonus "+id));
    const claim=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
    if(!grantReward({id:claim,start:0,end:0,items},Date.now(),{raidTree}))return;
    raid.rewards=by;raid.pay+=items.exalts || 0;{const {exalts:orbs,...prizes}=items;if(Object.keys(prizes).length)raid.prizes=prizes;}
    raid.bonus=lootNames(items)+(jackpots?". "+plural(jackpots,"jackpot")+"!":"");
    paintPackCount();
  }
  let treePick="standard1",treeTab="packs",classView="",classPick="";
  // Made for a window of 1400 by 820. A smaller one shows all of it smaller,
  // down to three quarters, so the words can still be read.
  const fitTree=()=>{for(const page of ["tree","profile"])find(page).style.setProperty("--zoom",Math.max(.75,Math.min(1,innerWidth/1400,innerHeight/820)).toFixed(3));};
  function openTree(){
    if(!lobby || !treeOffered() || find("tree").open)return;
    if(!find("treemap").childElementCount)find("treemap").innerHTML=treeMap();
    // It opens where the points are left.
    const left=freePoints()>0;if(left!==freeClassPoints()>0)treeTab=left?"packs":"class";
    paintTree();
    fitTree();
    find("tree").showModal();
    find("treemap").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    void loadBag();
  }
  const treeNodes=[...Object.entries(RAID_TREES).flatMap(([id,{nodes}])=>nodes.map(node=>({pack:packs.find(p=>p.id===id),node}))),...[HUNTER,...GENERAL].map(node=>({pack:{name:"Every pack"},node}))];
  const loadOrbs=orbs=>{for(const orb of new Set(orbs))if(!orbIcons.has(orb))currencyArt(currency(orb));};
  // The game's own passive icons, one file for each passive here.
  const passivePicture=id=>'<img class="uv-passive" src="art/passive-'+id+'.webp" alt="" draggable="false">';
  const classRows=CLASS_NODES.map(node=>({pack:{name:CLASSES[node.role].name},node}));
  const treeNode=id=>treeNodes.find(row=>row.node.id===id) || classRows.find(row=>row.node.id===id);
  // Taking or giving back is free, but everything must stay joined to the start.
  function treeMove(id){
    const nodes=myTree();
    if(socketAt(id)>=0)return {};
    if(nodes.includes(id)){
      const rest=nodes.filter(n=>n!==id);
      return readTree(rest).length<rest.length?{why:"Give back the ones behind it first."}:{label:"Give back",nodes:rest};
    }
    if(newer(id) && !elementsOffered())return {why:"Not online yet. It opens with the next raid server update."};
    if(!readTree([...nodes,id]).includes(id))return {why:"Take one next to it first."};
    if(freePoints()<1)return {why:nextPoint(myLevel())?"Next point: level "+nextPoint(myLevel())+".":"All your points are used."};
    return {label:"Take",nodes:[...nodes,id]};
  }
  function saveTree(nodes){
    try{saveBinder({raidTree:{...state.poe2Cards?.raidTree,nodes}});find("treeword").textContent="";}
    catch(error){find("treeword").textContent=saveWarning(error);}
    if(!lobby)return paintTree();
    // The number on the lobby's button changes with it.
    paintBoss();paintLobby();
  }
  function paintMap(map,nodes,picked,state){
    for(const button of map.querySelectorAll("[data-node]")){
      const {node:id}=button.dataset;
      button.dataset.state=nodes.includes(id)?"taken":state(id);
      button.setAttribute("aria-pressed",id===picked);
    }
    const on=id=>id==="start" || id.startsWith("socket") || nodes.includes(id);
    const next=new Set([...map.querySelectorAll('[data-node][data-state="open"]')].map(button=>button.dataset.node));
    for(const line of map.querySelectorAll("line")){
      const {from,to}=line.dataset,both=on(from) && on(to);
      line.toggleAttribute("data-on",both);
      line.toggleAttribute("data-next",!both && (on(from) && next.has(to) || on(to) && next.has(from)));
      // A synergy's band shows once it works, or while you look at one of its two.
      line.toggleAttribute("data-shown",both || from===picked || to===picked);
    }
    for(const area of map.querySelectorAll("polygon"))area.toggleAttribute("data-picked",picked===area.dataset.area+String(picked).at(-1));
    // The elements that go with the one you picked are too far away for a line.
    map.toggleAttribute("data-pairs",pairsOffered());
    const partners=treeNode(picked)?.node.element?pairsOf(picked).map(({other})=>other.id):[];
    for(const button of map.querySelectorAll("[data-element]"))button.toggleAttribute("data-partner",partners.includes(button.dataset.node));
  }
  // The six sockets: closed, open and empty, or with a jewel in them.
  const socketAt=id=>/^socket[0-5]$/.test(id)?Number(id.at(-1)):-1;
  function paintSockets(map,nodes,jewels,picked){
    for(const button of map.querySelectorAll("[data-socket]")){
      const i=Number(button.dataset.socket),open=socketOpen(i,nodes),jewel=open?jewels[i]:null,name=jewel?gemName(jewel):open?"Empty socket":"Locked socket";
      button.dataset.state=jewel?"taken":open?"open":"far";button.setAttribute("aria-label",name);
      button.setAttribute("aria-pressed",picked==="socket"+i);
      const html=jewel?gemPicture(jewel.kind):"";
      if(button.dataset.shown!==html){button.innerHTML=html;button.dataset.shown=html;}
      button.toggleAttribute("data-rare",!!jewel?.rare);
    }
  }
  // How far a level is: its words and how full the bar is.
  function xpFacts(xp){
    const level=levelOf(xp),top=level===MAX_LEVEL,from=levelXp(level),next=levelXp(level+1);
    return {level,top,text:top?numbers(xp)+" XP":numbers(xp)+" / "+numbers(next)+" XP",bar:"scaleX("+(top?1:(xp-from)/(next-from)).toFixed(4)+")"};
  }
  // --- a player's profile: yours, or that of a name you clicked. The server
  // knows the numbers. Your own level and passives are known here.
  let profile=null;
  const thrown=id=>[...giftProducts.values()].find(p=>p.id===id && p!==booster);
  function readProfile(p){
    if(!["damage","packs","dps","raids","bosses","crits","best"].every(key=>wholeAmount(p[key])) || !Number.isFinite(p.worth) || !p.place || typeof p.place!=="object")throw Error("offline");
    // Which packs were thrown. Servers count them by kind since this version.
    const kinds=(Array.isArray(p.kinds)?p.kinds:[]).flatMap(row=>{const product=Array.isArray(row) && thrown(row[0]);return product && wholeAmount(row[1]) && row[1]?[{product,n:row[1]}]:[];}).sort((a,b)=>b.n-a.n);
    return {...p,kinds,name:typeof p.name==="string"?p.name.slice(0,20):null,tree:wholeTree(p.tree),...(Object.hasOwn(CLASSES,p.role || "") && wholeAmount(p.classLevel) && p.classLevel?{role:p.role,classLevel:Math.min(p.classLevel,CLASS_XP.length)}:{role:""}),jewels:Object.fromEntries((Array.isArray(p.jewels)?p.jewels:[]).slice(0,6).flatMap(row=>{const jewel=readJewel(row?.[1]);return jewel?[[row[0],jewel]]:[];}))};
  }
  function openProfile(name){
    const mine=profile={own:!name,name:name || raidName(),data:null,word:"Loading…",pick:""};
    if(!find("profilemap").childElementCount)find("profilemap").innerHTML=treeMap();
    paintProfile();
    fitTree();
    if(!find("profile").open)find("profile").showModal();
    askServer("profile",name?{name}:{}).then(reply=>{mine.data=readProfile(reply);mine.own||=reply.you===true;mine.word="";})
      .catch(error=>{mine.word=error.message==="no_player"?"This player has no profile yet.":error.message==="not_found"?"Profiles aren’t online yet.":"The profile can’t be reached right now.";console.warn("Profile:",error.message);})
      .finally(()=>{if(profile===mine)paintProfile();});
  }
  function paintProfile(){
    const {own,name,data,word}=profile,known=own?treeOffered():!!data,xp=own?myXp():data?.damage || 0,nodes=own?myTree():data?.tree || [];
    const {level,text,bar}=xpFacts(xp),jewels=own?mySockets():data?.jewels || {},title=data?.name || (name==="Exile"?"Your profile":name)+"";
    find("profilename").textContent=title;
    fillChanged("profileface",portrait(own?dailyBoss?.profile?.name?raidName():"You":title));
    const role=known?(own?myClass():data.role):"",inClass=role?(own?classLevelOf(role):data.classLevel):0;
    find("profilelevel").textContent=(known?"Level "+level:"Level –")+(role?" · "+CLASSES[role].name+" level "+inClass:"");
    find("profilelevel").title=role?CLASS_NODES.filter(node=>(own?fightTree():data.tree).includes(node.id)).map(node=>node.name+": "+nodeText(node)).join("\n"):"";
    find("profilexp").textContent=known?text:"";
    find("profilebar").style.transform=known?bar:"scaleX(0)";
    loadOrbs(["divine","exalted"]);
    const place=kind=>data?.place[kind]?'<small class="uv-place" title="Place on the leaderboard">#'+numbers(data.place[kind])+'</small>':"",value=n=>data && n?numbers(n):"–";
    const item=data?.item && collectible(data.item),face=item?faceRank(item,wholeAmount(data.finish) && data.finish<finishes.length?data.finish:0):0;
    find("profilefacts").innerHTML=[["Damage",value(data?.damage),"damage"],["Best DPS",value(data?.dps),"dps"],["Best raid",value(data?.best)],["Crits",value(data?.crits)],
      ["Raids",value(data?.raids)],["Bosses beaten",value(data?.bosses)]].map(([label,text,kind])=>"<div><dt>"+label+(kind?place(kind):"")+"</dt><dd>"+text+"</dd></div>").join("");
    // The best drop is the card itself, with its foil. Point at it for a large one.
    const drop=find("profiledrop"),shown=item?item.id+":"+face:data?"none":"";
    if(drop.dataset.card!==shown){
      drop.dataset.card=shown;
      drop.innerHTML=(item?'<button type="button" class="uv-profile-card uv-pack-thumb" data-print="'+finishes[face].id+'" aria-label="'+esc(item.name)+'">'+card(item,face,false,"")+'</button>':'<span class="uv-profile-card uv-pack-thumb" data-none></span>')+
        '<div><h4>Best drop</h4><b></b><span></span><strong></strong></div>';
      if(item)applyPrints(drop);
    }
    const [,dropName,dropFoil,dropWorth]=drop.lastElementChild.children;
    dropName.textContent=item?item.name:data?"No drop yet":"";dropFoil.textContent=item && face?faceName(item,face):"";
    dropWorth.innerHTML=data?.worth?worthMoney(data.worth)+place("worth"):"";
    // Every kind of pack thrown, with its picture and how many.
    const kinds=data?.kinds || [],early=(data?.packs || 0)-kinds.reduce((n,k)=>n+k.n,0),pack=(id,title,text)=>'<li title="'+esc(title)+'"><img src="rank-coins/shop-'+id+'.png" alt="" draggable="false"><b>'+text+"</b></li>";
    fillChanged("profilepacks",'<h4>Packs thrown <b>'+value(data?.packs)+"</b>"+place("packs")+"</h4>"+(kinds.length?"<ul>"+kinds.map(({product,n})=>pack(product.id,n+" × "+product.name,"×"+numbers(n))).join("")+"</ul>"+
      (early>0?"<small>"+numbers(early)+" older ones were not counted by kind.</small>":""):data?.packs?'<ul data-all>'+pack("standard",plural(data.packs,"pack"),"×"+numbers(data.packs))+"</ul>":data?"<small>None yet.</small>":""));
    find("profileword").textContent=word;
    paintSheet(nodes,jewels);
    paintProfilePick(nodes,jewels);
    find("profiletrade").hidden=own || !data;
    find("profilemap").querySelector(".uv-tree-start").innerHTML="<b>"+nodes.filter(id=>!CLASS_NODES.some(node=>node.id===id)).length+"</b><small>taken</small>";
    find("profilehint").textContent=!nodes.length?word?"":"No passives taken yet.":(profileTab==="sheet"?"Click a stat for its details. ":"")+(own?"Point at a passive to read it.":"The passives are from their last raid.");
  }
  // The character sheet beside the map: everything your passives, jewels and
  // class add up to, for all kinds of packs together. Where they differ it shows
  // the lowest and the highest. A click on a stat opens its details.
  let profileTab="sheet";
  const plainNumber=n=>numbers(Math.round(n*10)/10),plusPercent=n=>"+"+n+"%",asPercent=n=>n+"%",plusNumber=n=>"+"+n;
  // Each stat: its name, how its number is written, whether it shows without
  // anything in it, and what to know about it.
  const SHEET=[["Offence",{power:["Damage",plusPercent,1,()=>"Increased Damage with all your cards. Jewels that need a certain number or mix of packs are not counted."],crit:["Critical Hit Chance",asPercent,1,()=>"The chance of each card to deal a Critical Hit."],
      critDamage:["Critical Damage",n=>"×"+n,1,()=>"What a Critical Hit multiplies the Damage of a card by. Without passives it is 2."],twice:["Chance to Hit twice",asPercent,1,s=>s.triple?"How often a card hits again. Yours hit 3 times instead of twice.":"How often a card hits a second time."],
      echo:["Whole pack Hits twice",asPercent,0,()=>"The chance for all cards of a pack to Hit twice."],holo:["Holofoil Damage",plusNumber,0,()=>"Added Damage of each Holofoil card."],big:["Special foil Damage",plusNumber,0,()=>"Added Damage of special foils and cards worth at least a Divine Orb."],
      stun:["Stun Buildup",plusPercent,0,()=>"How much more your Hits add to the Stun bar."],focus:["Element Buildup",plusPercent,0,()=>"How much faster your cards fill the Freeze, Melt and Overcharge bars."]}],
    ["Defence",{health:["Life",n=>n,1,()=>"With 10 packs. More packs give more Life."],guard:["Damage taken",n=>(n==="0"?"":"−")+n+"%",1,()=>"How much less Damage you take from Boss Attacks."],dodge:["Chance to Dodge",asPercent,0,()=>"The chance to Dodge each Boss Attack."],
      up:["Time Down",n=>"−"+n+"%",0,()=>"How much sooner you get up when Down."]}],
    ["Rewards",{pay:["Exalted Orbs",plusPercent,1,()=>"Increased Exalted Orbs from your packs, up to 10% of what they cost, or 15% for Mirror Packs."],friend:["Orbs per Ally",plusPercent,1,()=>"Increased Exalted Orbs per Ally in your Party. Every Party gets 20%."],luck:["Additional pack",asPercent,0,()=>"The chance for a pack to drop an additional sealed pack."],
      jackpot:["Jackpot",asPercent,0,()=>"The chance for a pack to drop 10 times the Exalted Orbs."],critEx:["Orbs per Critical Hit",plusNumber,0,()=>"Exalted Orbs for each Critical Hit."],dice:["Random Orbs",(n,most)=>most==="0"?"0":"0–"+most,0,()=>"Each pack drops up to this many additional Exalted Orbs."],divines:["Divines per pack",plusNumber,0,()=>"Additional Divine Orbs from each pack."],
      find:["Chance to find Jewels",asPercent,1,()=>"The chance to find a Jewel per "+numbers(jewelDrops().damage)+" Damage dealt."]}]];
  function sheetsOf(nodes,jewels){
    const {own,data}=profile,tree=own?fightTree():pairsOffered()?withPairs(data.tree):data.tree,open=Object.entries(jewels).flatMap(([i,jewel])=>jewel && socketOpen(+i,nodes)?[jewel]:[]);
    return Object.keys(RAID_TREES).map(id=>({id,...raidSheet(id,tree,open,jewelDrops(),baseLife())}));
  }
  // One number for all packs, or the lowest and the highest.
  function statWords(sheets,key,text){
    const all=sheets.map(s=>s[key].n),low=plainNumber(Math.min(...all)),high=plainNumber(Math.max(...all));
    return text(low===high?low:low+"–"+high,high);
  }
  function paintSheet(nodes,jewels){
    const {own,data}=profile,ready=own?treeOffered():!!data,box=find("profilesheet"),note=find("profiledetails");
    for(const b of find("profiletabs").children)b.setAttribute("aria-pressed",b.dataset.tab===profileTab);
    find("profilerecords").hidden=profileTab!=="records";box.hidden=profileTab!=="sheet";
    if(profileTab!=="sheet" || !ready)profile.stat="";
    if(!ready)fillChanged("profilesheet","");
    note.hidden=!profile.stat;
    if(profileTab!=="sheet" || !ready)return;
    const sheets=sheetsOf(nodes,jewels),[{role,taken,elements}]=sheets,button=(id,inside,more="")=>'<button type="button" data-stat="'+id+'" aria-expanded="'+(profile.stat===id)+'"'+more+">"+inside+"</button>";
    fillChanged("profilesheet",(role?button("class","<b>"+CLASSES[role].name+"</b><span>"+taken.map(node=>passivePicture(node.id)).join("")+"</span>",' class="uv-sheet-class"'):"")+
      SHEET.map(([title,stats])=>"<section><h4>"+title+"</h4><div>"+Object.entries(stats).filter(([key,[,,always]])=>(key!=="find" || jewelDrops()) && (always || sheets.some(s=>s[key].n>0))).map(([key,[label,text]])=>
        button(key,"<span>"+label+"</span><b>"+statWords(sheets,key,text)+"</b>",sheets.some(s=>s[key].n>0)?"":" data-none")).join("")+"</div>"+
        (title==="Offence" && elements.length?"<p>"+elements.map(node=>button("element-"+node.element,'<span class="uv-kind" data-element="'+node.element+'">'+ELEMENTS[node.element].name+"</span>")).join("")+"</p>":"")+"</section>").join(""));
    if(profile.stat)paintDetails(sheets);
  }
  // What a stat is made of, beside it: what each kind of pack has, and every
  // passive and jewel in it.
  function paintDetails(sheets){
    const id=profile.stat,note=find("profiledetails"),[{role,taken,elements}]=sheets,source=(picture,name,text)=>"<li>"+picture+"<span><b>"+esc(name)+"</b>"+statLines(text)+"</span></li>",passive=node=>source(node.needs?'<i class="uv-pair-icons">'+node.needs.map(passivePicture).join("")+"</i>":passivePicture(node.id),node.name,nodeText(node));
    let title,value="",about="",table="",list="";
    if(id==="class"){title=CLASSES[role].name;about=CLASSES[role].style;list=taken.map(passive).join("");}
    else if(id.startsWith("element-")){const found=elements.filter(node=>"element-"+node.element===id);if(!found.length)return void(note.hidden=!(profile.stat=""));title=ELEMENTS[found[0].element].name;list=found.map(passive).join("");}
    else{
      const [label,text,,say]=SHEET.map(([,stats])=>stats[id]).find(Boolean),all=sheets.map(s=>plainNumber(s[id].n)),keys={crit:["crit","lucky"],twice:["twice","triple"],friend:["friend"],critEx:["golden"],find:["find"],power:["power","prism"],critDamage:["savage"],health:["life"],guard:["armour"],luck:["bounty"]}[id] || [id];
      title=label;value=statWords(sheets,id,text);about=say(sheets[0][id]);
      table=new Set(all).size===1?"":'<ul class="uv-detail-packs">'+sheets.map(s=>'<li title="'+esc(packs.find(p=>p.id===s.id).name)+'"><img src="rank-coins/shop-'+s.id+'.png" alt="'+esc(packs.find(p=>p.id===s.id).name)+'" draggable="false"><b>'+text(plainNumber(s[id].n),plainNumber(s[id].n))+"</b></li>").join("")+"</ul>";
      list=[...new Set(sheets.flatMap(s=>s[id].from))].map(from=>from.stats?source(gemPicture(from.kind),gemName(from),keys.filter(key=>from.stats[key]).map(key=>JEWEL_POWERS[key]?.[1] || perDrop(JEWEL_WORDS[key](jewelWorth(key,from.stats[key],pairsOffered())))).join(" · ")):passive(from)).join("") || "<li><span>Nothing adds to this yet.</span></li>";
    }
    const html='<header><h4>'+esc(title)+"</h4><b>"+value+'</b><button type="button" class="uv-shopclose" data-close aria-label="Close details">×</button></header>'+(about?"<p>"+esc(about)+"</p>":"")+table+'<ul class="uv-detail-from">'+list+"</ul>";
    if(note.innerHTML!==html)note.innerHTML=html;
    // Level with the stat, inside the map.
    const at=find("profilesheet").querySelector('[data-stat="'+id+'"]'),box=note.offsetParent.getBoundingClientRect(),scale=box.width/note.offsetParent.offsetWidth || 1;
    if(at)note.style.top=Math.max(8,Math.min(box.height/scale-note.offsetHeight-8,(at.getBoundingClientRect().top-box.top)/scale-14))+"px";
  }
  function showStat(id){profile.stat=profile.stat===id?"":id;paintProfile();if(profile.stat)find("profiledetails").scrollTop=0;}
  // The passive you point at, read right beside it.
  // What a passive, a socket or a jewel says when you point at it.
  function treeWords(id,nodes,jewels,own=true){
    const slot=socketAt(id),open=slot>=0 && socketOpen(slot,nodes),gem=id.startsWith("jewel:")?bag?.jewels.find(j=>"jewel:"+j.id===id):open && jewels[slot];
    if(gem)return "<b>"+esc(gemName(gem))+'</b><span class="uv-kind" data-kind="jewel">Jewel</span>'+gemStats(gem).map(esc).join("\n");
    if(slot>=0)return "<b>"+(open?"Empty socket":"Locked socket")+"</b>"+(own?open?"Drag a jewel in here.":"Take a passive next to it to open it.":"");
    const found=treeNode(id);
    return found?"<b>"+esc(found.node.name)+"</b>"+kindTag(found.node)+statLines(nodeText(found.node))+pairWords(id,nodes):"";
  }
  // The synergies of a passive: with which one, and what it does. `brief` is one
  // line without what it does.
  function pairWords(id,nodes,brief){
    return pairsOf(id).map(({pair,other,pack})=>{
      const on=pair.needs.every(n=>nodes.includes(n));
      if(brief)return '<span class="uv-pair" data-brief'+(on?" data-on":"")+"><em>Synergy with "+esc(other.name)+": "+esc(pair.name)+"</em></span>";
      return '<span class="uv-pair"'+(on?" data-on":"")+"><em>Synergy with "+esc(other.name)+" ("+esc(pack.name)+")"+(on?" · active":"")+"</em>"+esc(pair.name)+"\n"+statLines(pair.text)+"</span>";
    }).join("");
  }
  // The words go right beside what you point at, never over it, inside the box.
  function putBeside(note,button,html){
    note.hidden=!html || !button;
    if(note.hidden)return;
    if(note.innerHTML!==html)note.innerHTML=html;
    const box=note.offsetParent.getBoundingClientRect(),at=button.getBoundingClientRect(),scale=box.width/note.offsetParent.offsetWidth || 1,gap=12;
    const width=box.width/scale,height=box.height/scale,left=(at.left-box.left)/scale,right=(at.right-box.left)/scale,middle=((at.top+at.bottom)/2-box.top)/scale;
    note.style.left=((left+right)/2<width/2?right+gap:left-gap-note.offsetWidth)+"px";
    note.style.top=Math.max(8,Math.min(height-note.offsetHeight-8,middle-note.offsetHeight/2))+"px";
  }
  // Your own tree and the sockets in the jewel window. Not while a jewel is dragged.
  function pointToRead(root,note,what){
    const read=e=>{
      const button="dragging" in root.dataset?null:e.target.closest?.(what),{node,socket,jewel}=button?.dataset || {};
      putBeside(note,button,button?treeWords(node || (socket===undefined?"jewel:"+jewel:"socket"+socket),myTree(),mySockets()):"");
    },away=()=>{note.hidden=true;};
    root.addEventListener("pointerover",read);root.addEventListener("click",e=>{if(e.target.isConnected)read(e);else away();});
    root.addEventListener("focusin",e=>{if(e.target.matches(":focus-visible"))read(e);});
    for(const kind of ["pointerleave","pointerdown","focusout","close"])root.addEventListener(kind,away);
    root.addEventListener("pointermove",()=>{if("dragging" in root.dataset)away();});
  }
  function paintProfilePick(nodes=profile.own?myTree():profile.data?.tree || [],jewels=profile.own?mySockets():profile.data?.jewels || {}){
    const {pick}=profile,map=find("profilemap"),note=find("profilenode");
    paintMap(map,nodes,pick,()=>"far");
    paintSockets(map,nodes,jewels,pick);
    putBeside(note,map.querySelector('[aria-pressed="true"]'),pick?treeWords(pick,nodes,jewels,profile.own):"");
  }
  function pickProfile(id){if(profile && profile.pick!==id){profile.pick=id;paintProfilePick();}}
  function paintJewelTray(){
    const inside=savedSockets(),loose=(bag?.jewels || []).filter(j=>!inside.some(s=>s?.id===j.id));
    find("treetray").hidden=!bag;
    const stars=ownStars();
    find("treejewels").innerHTML=[...loose].sort((a,b)=>stars.has(b.id)-stars.has(a.id)).map(j=>'<button type="button" class="uv-tray-gem" data-jewel="'+j.id+'"'+(j.rare?" data-rare":"")+(stars.has(j.id)?" data-star":"")+' aria-label="'+esc(gemName(j)+": "+gemStats(j).join(", "))+'" aria-pressed="'+(treePick==="jewel:"+j.id)+'">'+gemPicture(j.kind)+"</button>").join("") ||
      "<p>"+(bag?.jewels.length?"All your jewels are in sockets.":"No jewels yet. "+(jewelDrops()?"Your damage on a boss can drop them.":"The Jewel Hunter passive finds them."))+"</p>";
  }
  // --- the class page of the same window: the six classes, and the passives of
  // the one you look at. Points only go into the class you chose.
  const classMap=role=>{
    const spots={start:[300,350],1:[150,300],2:[92,195],3:[165,92],4:[450,300],5:[508,195],6:[435,92],7:[300,60]},at=([x,y])=>'style="left:'+x/6+"%;top:"+y/4+'%"',{nodes}=CLASSES[role];
    return '<svg viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden="true">'+CLASS_LINKS.map(([a,b])=>'<line x1="'+spots[a][0]+'" y1="'+spots[a][1]+'" x2="'+spots[b][0]+'" y2="'+spots[b][1]+'" data-from="'+(a==="start"?a:role+a)+'" data-to="'+role+b+'"/>').join("")+'</svg>'+
      '<img class="uv-class-glow" src="art/passive-'+role+'7.webp" alt="" draggable="false"><span class="uv-tree-start" '+at(spots.start)+' aria-hidden="true"></span>'+
      nodes.map((node,i)=>'<button type="button" data-node="'+node.id+'" data-kind="'+nodeKind(node)+'"'+(i===6?" data-last":"")+" "+at(spots[i+1])+' aria-label="'+node.name+", "+CLASSES[role].name+'">'+passivePicture(node.id)+"</button>").join("");
  };
  function classMove(id){
    const {role}=treeNode(id).node,nodes=classSaved(role);
    if(role!==myClass())return {why:"Choose this class first."};
    if(nodes.includes(id)){
      const rest=nodes.filter(n=>n!==id);
      return readClass(rest).length<rest.length?{why:"Give back the ones behind it first."}:{label:"Give back",nodes:rest};
    }
    if(!readClass([...nodes,id]).includes(id))return {why:"Take one next to it first."};
    if(freeClassPoints()<1)return {why:classLevelOf(role)<CLASS_XP.length?"Next class point: "+CLASSES[role].name+" level "+(classLevelOf(role)+1)+".":"All your class points are used."};
    return {label:"Take",nodes:[...nodes,id]};
  }
  // How far a class level is, like xpFacts.
  function classFacts(role){
    const xp=classXpOf(role),level=classLevel(xp),top=level===CLASS_XP.length,from=CLASS_XP[level-1],next=CLASS_XP[level];
    return {level,top,text:top?numbers(xp)+" XP":numbers(xp)+" / "+numbers(next)+" XP",bar:"scaleX("+(top?1:(xp-from)/(next-from)).toFixed(4)+")"};
  }
  function saveClass(role,nodes){
    const kept=state.poe2Cards?.raidTree;
    try{saveBinder({raidTree:{nodes:[],...kept,role,roles:{...kept?.roles,[role]:nodes ?? classSaved(role)}}});find("treeword").textContent="";}
    catch(error){find("treeword").textContent=saveWarning(error);}
    if(!lobby)return paintTree();
    paintBoss();paintLobby();
  }
  function paintClass(){
    const mine=myClass(),role=classView ||= mine || "duelist",own=CLASSES[role],nodes=classSaved(role),chosen=role===mine,map=find("classmap"),free=freeClassPoints(),points=free===1?"class point":"class points";
    if(!classPick.startsWith(role))classPick=role+"7";
    find("treepoints").innerHTML="<b>"+free+"</b> "+points+" to spend";
    fillChanged("classlist",Object.entries(CLASSES).map(([id,{name,tag}])=>'<button type="button" data-class="'+id+'" aria-pressed="'+(id===role)+'"'+(id===mine?" data-mine":"")+">"+passivePicture(id+"7")+"<span><b>"+name+levelBadge(classLevelOf(id),"Class level")+"</b><small>"+(id===mine?"Your class":tag)+"</small></span></button>").join(""));
    find("classname").textContent=own.name;find("classstyle").textContent=own.style;
    find("classpick").textContent=chosen?"Your class":"Choose "+own.name;find("classpick").disabled=chosen;
    if(map.dataset.role!==role){map.dataset.role=map.dataset.class=role;map.innerHTML=classMap(role);}
    const spent=chosen?free:classLevelOf(role)-nodes.length;
    map.querySelector(".uv-tree-start").innerHTML="<b>"+spent+"</b><small>"+(spent===1?"point":"points")+"</small>";
    paintMap(map,nodes,classPick,id=>classMove(id).label?"open":"far");
    const {node}=treeNode(classPick),move=classMove(classPick),act=find("treeact");
    find("treeicon").hidden=false;find("treegem").hidden=find("treeout").hidden=true;
    find("treename").textContent=node.name;find("treepath").innerHTML=kindTag(node)+" "+own.name;find("treetext").innerHTML=statLines(nodeText(node));
    fillChanged("treeicon",passivePicture(node.id));
    act.textContent=move.label || (nodes.includes(classPick)?"Give back":"Take");act.disabled=!move.label;find("treewhy").textContent=move.why || "";
    find("treereset").disabled=!chosen || !nodes.length;
    const facts=classFacts(role);
    find("treelevel").textContent=classTitle(role,facts.level);find("treexp").textContent=facts.text;find("treebar").style.transform=facts.bar;
    find("treenext").textContent=facts.top?own.name+" has its highest level and every point.":chosen?"Your Damage to Bosses levels it up. Each level gives 1 class point.":"Only the class you play levels up. This one keeps its level.";
  }
  function paintTabs(){
    if(!classesOffered())treeTab="packs";
    const classes=treeTab==="class",rows=[["packs","Pack passives",freePoints()],["class","Class",freeClassPoints()]];
    find("treetabs").hidden=!classesOffered();
    fillChanged("treetabs",rows.map(([id,text,free])=>'<button type="button" data-tab="'+id+'" aria-pressed="'+(id===treeTab)+'">'+text+(free>0?" <b>"+free+"</b>":"")+"</button>").join(""));
    find("treemap").hidden=classes;find("classpage").hidden=!classes;
    find("treereset").textContent=classes?"Reset class":"Reset tree";
    return classes;
  }
  function paintTree(){
    if(paintTabs()){find("treetray").hidden=true;return paintClass();}
    paintJewelTray();
    const nodes=myTree(),points=myPoints(),map=find("treemap");
    find("treepoints").innerHTML="<b>"+(points-nodes.length)+"</b> "+(points-nodes.length===1?"point":"points")+" to spend";
    map.querySelector(".uv-tree-start").innerHTML="<b>"+(points-nodes.length)+"</b><small>"+(points-nodes.length===1?"point":"points")+"</small>";
    paintMap(map,nodes,treePick,id=>treeMove(id).label?"open":"far");
    paintSockets(map,nodes,mySockets(),treePick);
    paintLevel();
    find("treereset").disabled=!nodes.length;
    const slot=socketAt(treePick),out=find("treeout");
    const loose=String(treePick).startsWith("jewel:")?bag?.jewels.find(j=>"jewel:"+j.id===treePick):null;
    if(!loose && String(treePick).startsWith("jewel:"))treePick="hunter";
    find("treeicon").hidden=slot>=0 || !!loose;find("treegem").hidden=slot<0 && !loose;out.hidden=slot<0;
    if(loose){
      const act=find("treeact"),free=freeSocket();
      find("treegem").innerHTML=gemPicture(loose.kind);find("treename").textContent=gemName(loose);
      find("treepath").innerHTML='<span class="uv-kind" data-kind="jewel">Jewel</span>';find("treetext").innerHTML=gemStats(loose).map(esc).join("<br>");
      act.textContent="Put in a socket";act.disabled=free<0;find("treewhy").textContent=free<0?"No open socket is empty.":"";
      return;
    }
    if(slot>=0){
      const open=socketOpen(slot,nodes),jewel=mySockets()[slot],act=find("treeact");
      find("treegem").innerHTML=jewel?gemPicture(jewel.kind):"";
      find("treename").textContent=jewel?gemName(jewel):open?"Empty socket":"Locked socket";
      find("treepath").innerHTML='<span class="uv-kind" data-kind="jewel">Jewel socket</span>';
      find("treetext").innerHTML=jewel?gemStats(jewel).map(esc).join("<br>"):open?"Drag a jewel in here. It works for every pack.":"Take a passive next to it to open it.";
      act.textContent=jewel?"Change":"Choose jewel";act.disabled=!open;out.disabled=!jewel;find("treewhy").textContent="";
      return;
    }
    const {node,pack}=treeNode(treePick),move=treeMove(treePick),act=find("treeact");
    find("treename").textContent=node.name;find("treepath").innerHTML=kindTag(node)+" "+(node.mixed || node.element?"Every pack":esc(pack.name));find("treetext").innerHTML=statLines(nodeText(node))+pairWords(node.id,nodes,!!node.element);
    fillChanged("treeicon",passivePicture(node.id));
    act.textContent=move.label || (nodes.includes(treePick)?"Give back":"Take");act.disabled=!move.label;
    find("treewhy").textContent=move.why || "";
  }
  function paintLevel(){
    const {level,top,text,bar}=xpFacts(myXp()),more=nextPoint(level);
    find("treelevel").textContent="Level "+level;
    find("treexp").textContent=text;
    find("treebar").style.transform=bar;
    find("treenext").textContent=top?"You reached the highest level.":more?"Hit bosses to level up. Next point: level "+more+".":"You have every point. The highest level is "+MAX_LEVEL+".";
  }
  // What a passive is good for, in one word.
  const nodeKinds={damage:"Damage",reward:"Rewards",party:"Party",defence:"Defence"};
  // The elements: their name, what the boss is then, how long it shows in the
  // fight, and how strongly the colour covers the boss.
  const ELEMENTS={
    poison:{name:"Poison",word:"Poisoned",stacks:true,hex:"#8ff04c",seconds:.8,power:.24},
    cold:{name:"Cold",word:"Chilled",hex:"#8fdcff",seconds:.6,power:.24,bar:"Freeze",shout:"Frozen!"},
    fire:{name:"Fire",word:"Ignited",hex:"#ff7a1f",seconds:.6,power:.26,bar:"Melt",shout:"Weak spot!"},
    lightning:{name:"Lightning",word:"Shocked",hex:"#b9c8ff",seconds:.18,power:.6,bar:"Overcharge",shout:"Overcharge!"},
    chaos:{name:"Chaos",word:"Withered",hex:"#c06bff",seconds:.45,power:.22},
    bleed:{name:"Bleed",word:"Bleeding",hex:"#ff3030",seconds:.8,power:.26}};
  const nodeKind=node=>node.role?node.kind:node.element?"damage":node.each?"party":["life","armour","wind"].some(key=>node[key])?"defence":["stun","prime","focus","power","holo","big","opener","savage","twice","ramp","swarm","echo","crit","mixed","multi","sure","lucky","shock","moon"].some(key=>node[key])?"damage":"reward";
  // The server says how much damage one try takes.
  const perDrop=text=>{const d=jewelDrops();return d?text.replace(/per [\d,]+ Damage dealt/,"per "+numbers(d.damage)+" Damage dealt"):text;};
  const hunterText=d=>"+"+d.hunter+"% chance to find a Jewel per "+numbers(d.damage)+" Damage dealt\n(Base chance is "+d.chance+"%)";
  // An element with a bar also says what a full one does.
  // Stats, one to a line. What only explains them stands in brackets and is quieter.
  const statLines=text=>text.split("\n").map(line=>line.startsWith("(")?'<i class="uv-remind">'+esc(line)+"</i>":esc(line)).join("\n");
  const nodeText=node=>(node.hunter && jewelDrops()?hunterText(jewelDrops()):perDrop(node.text))+(["holo","big","poison","lightning","bleed","storm","fester","burning"].some(key=>node[key])?"\n(Added Damage counts 75 times in Mirror Packs)":"")+(node.stacks?"\n"+node.stacks:"")+(node.bar?"\n"+node.full:"");
  const kindTag=node=>node.element?'<span class="uv-kind" data-element="'+node.element+'">'+ELEMENTS[node.element].name+'</span>':'<span class="uv-kind" data-kind="'+nodeKind(node)+'">'+nodeKinds[nodeKind(node)]+'</span>'+(node.party && node.kind!=="party"?'<span class="uv-kind" data-kind="party">'+nodeKinds.party+"</span>":"");
  // Six branches around one start, drawn on a 1000 by 600 sheet. Each pack's
  // picture is inside its own ring, and each socket sits beside two branches.
  // `check/tree-lanes.mjs` found these places: nothing touches or crosses, and
  // the passives between two packs' areas stand free of both.
  const TREE_SPOTS={
      standard:[[418,191],[286,152],[211,145],[465,138],[426,78],[302,77],[235,36]],
      celestial:[[582,191],[535,138],[574,78],[714,152],[789,145],[698,77],[765,36]],
      eclipse:[[625,300],[698,262],[773,220],[698,338],[773,380],[847,300],[964,300]],
      currency:[[582,409],[714,448],[789,455],[535,462],[574,522],[698,523],[765,564]],
      mirror:[[418,409],[465,462],[426,522],[286,448],[211,455],[302,523],[235,564]],
      cow:[[375,300],[302,338],[227,380],[302,262],[227,220],[153,300],[36,300]],
      any:[[635,233],[635,367],[500,384],[365,367],[365,233],[363,28],[637,28],[822,83],[904,261],[904,339],[822,517],[637,572],[363,572],[178,517],[96,339],[96,261],[178,83]],
      socket:[[500,41],[854,203],[854,397],[500,559],[146,397],[146,203]],
      picture:[[364,130],[636,130],[768,300],[636,470],[364,470],[232,300]],
      hunter:[[500,216]]
  };
  function treeMap(){
    const spots=new Map([["start",[500,300]]]);
    for(const [id,places] of Object.entries(TREE_SPOTS))places.forEach((spot,i)=>spots.set(id==="hunter"?id:id==="socket"?id+i:id+(i+1),spot));
    const packOf=id=>Object.keys(RAID_TREES).find(pack=>id===pack+id.at(-1));
    const at=([x,y])=>'style="left:'+x/10+"%;top:"+y/6+'%"';
    // Two passives with a synergy across a border sit in one band, under the lines.
    return '<svg viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">'+
      // Each pack's own area, behind its six passives.
      Object.keys(RAID_TREES).map(id=>'<polygon data-area="'+id+'" points="'+[1,2,3,6,5,4].map(n=>spots.get(id+n).join(",")).join(" ")+'"/>').join("")+SYNERGIES.filter(pair=>pair.packs).map(({needs:[a,b]})=>{
      const [x1,y1]=spots.get(a),[x2,y2]=spots.get(b);
      return ["edge","band"].map(part=>'<line class="uv-pair-'+part+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" data-from="'+a+'" data-to="'+b+'"/>').join("");
    }).join("")+[...TREE_LINKS,...TREE_SOCKETS.flatMap((beside,i)=>beside.map(id=>[id,"socket"+i]))].map(([from,to])=>{
      const [x1,y1]=spots.get(from),[x2,y2]=spots.get(to);
      return '<line'+(packOf(from)!==packOf(to)?" data-between":"")+' x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" data-from="'+from+'" data-to="'+to+'"/>';
    }).join("")+'</svg><span class="uv-tree-start" '+at(spots.get("start"))+' aria-hidden="true"></span>'+
    Object.keys(RAID_TREES).map((id,i)=>{const [x,y]=TREE_SPOTS.picture[i];return '<img '+at([x,y-9])+' src="rank-coins/shop-'+id+'.png" alt="" draggable="false"><b class="uv-tree-name" data-area="'+id+'" '+at([x,y+27])+'>'+packs.find(p=>p.id===id).name.replace(/ packs?$/i,"")+"</b>";}).join("")+
    treeNodes.map(({node,node:{id,name},pack})=>'<button type="button" data-node="'+id+'" data-kind="'+nodeKind(node)+'"'+(node.element?' data-element="'+node.element+'"':"")+(node.general?" data-small":"")+' '+at(spots.get(id))+' aria-label="'+name+", "+pack.name+'">'+passivePicture(id)+'</button>').join("")+
    TREE_SOCKETS.map((beside,i)=>'<button type="button" class="uv-socket" data-socket="'+i+'" '+at(spots.get("socket"+i))+'></button>').join("")+
    '<ul class="uv-tree-key">'+Object.entries(nodeKinds).map(([kind,text])=>'<li class="uv-kind" data-kind="'+kind+'">'+text+'</li>').join("")+'<li class="uv-kind" data-kind="jewel">Jewel socket</li><li class="uv-kind" data-kind="pair">Synergy</li></ul>'+
    '<ul class="uv-tree-key" data-states><li data-state="taken">Taken</li><li data-state="open">Can take</li><li data-state="far">Locked</li></ul>';
  }
  // The most a jewel may cost on the market, in Exalted Orbs. The server's too.
  const MOST_PRICE=1000000;
  // --- jewels: the server keeps them and all trades. This save only remembers
  // which ones are in your sockets, with their stats, so a fight never waits.
  let bag=null,bagLook=null,gemTab="mine",gemPick="",gemSlot=-1,gemSure="",gemWord="",gemBusy=false,trade=null;
  // The jewels ticked to discard together, or null when you aren’t doing that.
  let gemMany=null;
  // The market as it was last seen, how it is sorted, and the jewel you look at.
  let stall=null,stallKind="",stallSort="new",stallPick="";
  const gemArt={ruby:"Grand_Spectrum_Ruby",emerald:"Grand_Spectrum_Emerald",sapphire:"Grand_Spectrum_Sapphire",diamond:"Prism_of_Belief"};
  const gemPicture=kind=>'<img class="uv-gem" data-gem="'+kind+'" src="'+esc(artFor(pool.get(gemArt[kind])).src)+'" alt="" draggable="false">';
  const gemPower=jewel=>Object.keys(jewel.stats).find(key=>JEWEL_POWERS[key]);
  const gemName=jewel=>{const power=gemPower(jewel),kind=jewel.kind[0].toUpperCase()+jewel.kind.slice(1);return (power?JEWEL_POWERS[power][0]:JEWEL_NAMES[Object.keys(jewel.stats)[0]] || "")+" "+kind;};
  const gemStats=jewel=>Object.entries(jewel.stats).map(([key,n])=>JEWEL_POWERS[key]?.[1] || perDrop(JEWEL_WORDS[key](jewelWorth(key,n,pairsOffered()))));
  const gemWords=jewel=>"<b>"+esc(gemName(jewel))+"</b> "+gemStats(jewel).map(esc).join(" · ");
  const gemNews={no_player:"No player has that name.",own_name:"That’s you.",no_name:"Choose your name in the raid menu first.",jewel_gone:"One of those jewels has changed hands.",
    trade_gone:"That offer is gone.",bag_full:"You have too many jewels. Discard some first.",their_bag_full:"They have too many jewels.",many_trades:"You have 10 open offers. Take one back first.",
    not_found:"Jewels aren’t online yet.",slow_down:"Too many tries. Wait a minute.",
    sold:"Someone else was faster. You keep your Ex.",new_price:"The price has changed. You keep your Ex.",own_jewel:"That’s your own jewel.",many_listed:"You have 20 jewels for sale. Take one down first.",
    bad_price:"The price is a whole number from 1 to "+numbers(MOST_PRICE)+" Ex.",bad_trade:"The market isn’t online yet."};
  // What is in your sockets now. A jewel in a closed socket waits there.
  const savedSockets=()=>Array.from({length:TREE_SOCKETS.length},(_,i)=>{const jewel=readJewel(state.poe2Cards?.raidTree?.sockets?.[i]);return jewel?.id?jewel:null;});
  function mySockets(){
    const tree=myTree(),seen=new Set();
    return savedSockets().map((jewel,i)=>jewel && socketOpen(i,tree) && !seen.has(jewel.id) && seen.add(jewel.id)?jewel:null);
  }
  function saveSockets(sockets){
    try{saveBinder({raidTree:{nodes:[],...state.poe2Cards?.raidTree,sockets}});gemWord="";}
    catch(error){gemWord=saveWarning(error);}
    if(!lobby)return;
    find("treeword").textContent=gemWord;
    if(find("tree").open)paintTree();
    if(find("gems").open)paintGems();
  }
  // A jewel dragged from one socket to another changes places with it.
  function moveJewel(from,to){
    const now=savedSockets();
    [now[from],now[to]]=[now[to],now[from]];
    saveSockets(now);
  }
  const gemsFull=()=>!!bag && bag.jewels.length>=bag.most;
  // Favorite jewels: ids in this save. They can’t be sold, traded or discarded.
  // The order only changes when the window opens, so nothing jumps under the mouse.
  let gemStars=new Set(),gemTop=new Set();
  const savedStars=()=>{const list=state.poe2Cards?.jewelStars;return new Set(Array.isArray(list)?list.filter(id=>typeof id==="string"):[]);};
  const ownStars=()=>{const saved=savedStars();return new Set((bag?.jewels || []).filter(j=>saved.has(j.id)).map(j=>j.id));};
  const starsFirst=list=>[...list.filter(j=>gemTop.has(j.id)),...list.filter(j=>!gemTop.has(j.id))];
  function starJewel(id){
    if(gemBusy || !bag?.jewels.some(j=>j.id===id))return;
    const stars=ownStars();gemSure="";gemWord="";
    if(stars.has(id))stars.delete(id);
    else if(bag.selling.has(id))gemWord="Take it off the market first.";
    else if(bag.trades.some(t=>t.mine && !t.done && t.give.some(j=>j.id===id)))gemWord="Take back your offer first.";
    else{stars.add(id);if(trade?.give.delete(id))delete trade.id;}
    if(!gemWord)try{saveBinder({jewelStars:[...stars]});}catch(error){gemWord=saveWarning(error);}
    paintGems();
  }
  // What must not be discarded with a pile: a favorite, in a socket, for sale, or offered.
  function gemKept(){
    const kept=new Map([...ownStars()].map(id=>[id,"Favorite"]));
    for(const [id,why] of (bag?.trades || []).filter(t=>t.mine && !t.done).flatMap(t=>t.give.map(j=>[j.id,"In an offer"])))kept.set(id,why);
    for(const id of bag?.selling.keys() || [])kept.set(id,"For sale");
    for(const jewel of savedSockets())if(jewel)kept.set(jewel.id,"In a socket");
    return kept;
  }
  const freeSocket=()=>mySockets().findIndex((j,i)=>!j && socketOpen(i,myTree()));
  function putJewel(slot,jewel){
    if(slot<0)return;
    saveSockets(savedSockets().map((had,i)=>i===slot?jewel:jewel && had?.id===jewel.id?null:had));
  }
  // A raid's answer names the jewels it found.
  function foundJewels(reply){
    reply.found=(Array.isArray(reply.jewels)?reply.jewels:[]).map(readJewel).filter(jewel=>jewel?.id);
    reply.lost=wholeAmount(reply.lost)?reply.lost:0;
    if(reply.found.length)bag=null;
  }
  function takeBag(reply){
    if(!Array.isArray(reply.jewels) || !Array.isArray(reply.trades))throw Error("offline");
    const list=rows=>(Array.isArray(rows)?rows:[]).map(readJewel).filter(jewel=>jewel?.id);
    const trades=reply.trades.filter(t=>typeof t?.id==="string").map(t=>({id:t.id,mine:t.mine===true,done:t.done===true,name:String(t.name).slice(0,20),level:t.level,give:list(t.give),get:list(t.get)}));
    const sales=(Array.isArray(reply.sales)?reply.sales:[]).filter(s=>typeof s?.id==="string" && s.id.length<=36 && wholeAmount(s.price) && s.price>0 && s.price<=MOST_PRICE);
    bag={selling:new Map((Array.isArray(reply.selling)?reply.selling:[]).filter(row=>wholeAmount(row?.[1]))),jewels:list(reply.jewels),most:wholeAmount(reply.most)?reply.most:60,many:reply.many===true,trades,waiting:trades.filter(t=>t.mine===t.done).length};
    if(dailyBoss?.you)dailyBoss.you.trades=bag.waiting;
    // A jewel that was traded away or discarded leaves its socket.
    const saved=savedSockets(),kept=saved.map(jewel=>jewel && bag.jewels.find(j=>j.id===jewel.id) || null);
    if(kept.some((jewel,i)=>!jewel!==!saved[i]))saveSockets(kept);
    if(sales.length)takeSales(sales);
    if(lobby){paintBoss();if(find("tree").open)paintTree();}
  }
  // --- the market. The server moves the jewels. The Ex are in this save: a
  // buyer puts them aside before asking, and a seller gets each sale once.
  function gemTrades(){
    const seen=new Set(),rows=state.poe2Cards?.jewelTrades;
    return Array.isArray(rows)?rows.filter(row=>typeof row?.id==="string" && Number.isSafeInteger(row.ex) && row.ex && Math.abs(row.ex)<=MOST_PRICE && !seen.has(row.id) && seen.add(row.id)):[];
  }
  const myEx=()=>inventory(collectionReceipts()).funds.exalted/SCALE;
  function takeSales(sales){
    const rows=gemTrades(),fresh=sales.filter(s=>!rows.some(row=>row.id===s.id));
    if(fresh.length){
      // Not told to the server unless it is saved, so nothing gets lost.
      try{saveBinder({jewelTrades:[...rows,...fresh.map(({id,price})=>({id,ex:price}))]});}
      catch(error){gemWord=saveWarning(error);return;}
      const [one]=fresh,jewel=readJewel(one.jewel),sum=fresh.reduce((n,s)=>n+s.price,0);
      gemWord=dailyNews=fresh.length===1?String(one.name).slice(0,20)+" bought your "+(jewel?gemName(jewel):"jewel")+" for "+numbers(sum)+" Ex.":"You sold "+fresh.length+" jewels for "+numbers(sum)+" Ex.";
      refresh();
      if(lobby)paintLobby();
    }
    void askServer("jewels",{do:"paid",sales:sales.map(s=>s.id)}).catch(error=>console.warn("Jewel sale:",error.message));
  }
  const refusals=new Set(["sold","new_price","own_jewel","bag_full","bad_trade","bad_price","not_found"]);
  // Finish every purchase whose money is put aside. With no clear answer it
  // stays and is asked again later, under the same id.
  async function settleBuys(){
    let word="";
    for(const {id,ex,wait} of gemTrades()){
      if(!wait)continue;
      let error=null;
      try{takeBag(await askServer("jewels",{do:"buy",id,jewel:wait,price:-ex}));}
      catch(e){error=e;}
      if(error && !refusals.has(error.message)){word="No answer yet. Your Ex are set aside, and SSE will ask again.";console.warn("Jewel market:",error.message);continue;}
      try{saveBinder({jewelTrades:gemTrades().flatMap(row=>row.id!==id?[row]:error?[]:[{id,ex}])});}
      catch(e){word=saveWarning(e);continue;}
      word=error?gemNews[error.message]:"Done. The jewel is yours.";
      refresh();
    }
    return word;
  }
  async function buyJewel(row){
    if(gemBusy || myEx()<row.price)return;
    gemBusy=true;gemWord="Buying…";
    try{saveBinder({jewelTrades:[...gemTrades(),{id:crypto.randomUUID(),ex:-row.price,wait:row.jewel.id}]});}
    catch(error){gemBusy=false;gemWord=saveWarning(error);return paintGems();}
    refresh();paintGems();
    let word="";
    try{word=await settleBuys();}finally{gemBusy=false;}
    gemWord=word;stallPick="";
    await loadStall(true);
  }
  async function loadStall(quiet=false){
    const kind=stallKind,sort=stallSort;
    if(!quiet)gemWord="Loading…";
    if(find("gems").open)paintGems();
    let word=quiet?gemWord:"";
    try{
      const reply=await askServer("jewels",{do:"market",...(kind?{kind}:{}),sort});
      if(!Array.isArray(reply.market))throw Error("offline");
      if(kind!==stallKind || sort!==stallSort)return;
      stall={total:reply.total,rows:reply.market.map(row=>({price:row?.price,name:String(row?.name).slice(0,20),level:row?.level,you:row?.you===true,jewel:readJewel(row?.jewel)})).filter(row=>row.jewel?.id && wholeAmount(row.price) && row.price>0 && row.price<=MOST_PRICE)};
    }catch(error){word=gemNews[error.message] || "The market can’t be reached right now.";console.warn("Jewel market:",error.message);}
    gemWord=word;
    if(find("gems").open)paintGems();
  }
  async function askJewels(body={}){
    if(gemBusy)return false;
    gemBusy=true;gemWord="";
    try{takeBag(await askServer("jewels",body));return true;}
    catch(error){
      gemWord=gemNews[error.message] || "The jewels can’t be reached right now.";
      console.warn("Jewels:",error.message);
      if(/_gone$/.test(error.message))await askServer("jewels",{}).then(takeBag).catch(()=>{});
      return false;
    }finally{gemBusy=false;if(find("gems").open)paintGems();}
  }
  function loadBag(){
    return bagLook??=askJewels().then(async ok=>{
      if(!ok || !gemTrades().some(row=>row.wait))return;
      gemBusy=true;
      try{gemWord=await settleBuys();}finally{gemBusy=false;}
      if(find("gems").open)paintGems();
    }).finally(()=>{bagLook=null;});
  }
  function openGems(tab="mine",name="",slot=-1){
    if(!lobby || !treeOffered())return;
    // Sent offers and the ones for you are under Trades until you pick a player.
    if(tab==="offers"){tab="trade";trade=null;}
    gemTab=tab;gemSlot=slot;gemSure="";gemWord="";gemMany=null;gemTop=savedStars();
    paintGems();
    if(!find("gems").open)find("gems").showModal();
    void loadBag().then(()=>name?tradeWith(name):tab==="market"?loadStall(!!gemWord):null);
  }
  const starTitle=on=>on?"Favorite. Click to remove the star.":"Make this a favorite";
  // In your own list the star can be clicked. Elsewhere it only shows.
  const gemStar=(jewel,act)=>{const on=gemStars.has(jewel.id);return act==="pick"?'<i class="uv-gem-star" data-fav="'+jewel.id+'" title="'+starTitle(on)+'"'+(on?" data-on":"")+">"+(on?"★":"☆")+"</i>":on?'<i class="uv-gem-star" title="Favorite" data-on>★</i>':"";};
  const gemCard=(jewel,{on=false,note="",act="pick",off=false}={})=>'<button type="button" class="uv-gem-card" data-gem="'+jewel.kind+'"'+(jewel.rare?" data-rare":"")+' data-gemact="'+act+'" data-jewel="'+jewel.id+'" aria-pressed="'+on+'"'+(off?" disabled":"")+'>'+
    gemPicture(jewel.kind)+'<span><b>'+esc(gemName(jewel))+'</b>'+gemStats(jewel).map(text=>"<small>"+esc(text)+"</small>").join("")+(note?"<em>"+esc(note)+"</em>":"")+'</span>'+gemStar(jewel,act)+'</button>';
  function paintGems(){
    gemStars=ownStars();
    const page=find("gempage"),jewels=starsFirst(bag?.jewels || []),inside=savedSockets(),socketed=id=>inside.some(j=>j?.id===id);
    for(const tab of find("gemtabs").children){
      tab.setAttribute("aria-pressed",tab.dataset.gemtab===gemTab);
      if(tab.dataset.gemtab==="trade")tab.innerHTML="Trades"+(bag?.waiting?" <b>"+bag.waiting+"</b>":"");
    }
    find("gemword").textContent=gemWord || (!bag?"Loading…":gemSlot>=0?"Pick a jewel for this socket.":"");
    const swapping=gemTab==="trade" && !!trade?.name;
    page.dataset.tab=gemTab==="trade" && !swapping?"offers":gemTab;
    const scrolled=[...page.querySelectorAll(".uv-gem-list")].map(list=>list.scrollTop),typed=page.querySelector("input")?.value || "";
    page.innerHTML=(gemTab==="mine"?gemMany && bag?manyPage:minePage:gemTab==="market"?marketPage:swapping?tradePage:offerPage)(jewels,socketed,typed);
    if(gemTab==="mine")paintSockets(page,myTree(),mySockets(),"");
    page.querySelectorAll(".uv-gem-list").forEach((list,i)=>{list.scrollTop=scrolled[i] || 0;});
  }
  // Only the sockets your passives opened.
  function socketRow(){
    const tree=myTree(),open=TREE_SOCKETS.map((_,i)=>i).filter(i=>socketOpen(i,tree));
    return open.length?'<div class="uv-gem-sockets uv-tree" role="group" aria-label="Your sockets">'+open.map(i=>'<button type="button" class="uv-socket" data-socket="'+i+'" data-gemact="socket"></button>').join("")+"</div>":"";
  }
  const exPrice=n=>money("exalted",n);
  function marketPage(){
    const rows=stall?.rows || [],row=rows.find(r=>r.jewel.id===stallPick),have=myEx(),kinds=[["","All"],...Object.keys(gemArt).map(kind=>[kind,kind[0].toUpperCase()+kind.slice(1)])];
    const short=row?Math.ceil(row.price-have):0;
    return '<nav class="uv-gem-find"><span role="group" aria-label="Kind">'+kinds.map(([kind,text])=>'<button type="button" class="uv-tool" data-gemact="kind" data-kind="'+kind+'" aria-pressed="'+(kind===stallKind)+'"'+(kind?' title="'+esc(JEWEL_THEMES[kind])+'"':"")+'>'+text+"</button>").join("")+
        '</span><span role="group" aria-label="Sort">'+[["new","Newest"],["cheap","Cheapest"]].map(([sort,text])=>'<button type="button" class="uv-tool" data-gemact="sort" data-sort="'+sort+'" aria-pressed="'+(sort===stallSort)+'">'+text+"</button>").join("")+
        "</span><b>You have "+money("exalted",have,"balance")+"</b></nav>"+
      '<div class="uv-gem-list">'+(rows.map(r=>'<div class="uv-gem-sale">'+gemCard(r.jewel,{on:r===row,act:"look"})+"<p><span>"+(r.you?"Yours":levelTag(r.level)+nameLink(r.name))+"</span>"+exPrice(r.price)+"</p></div>").join("") || (stall?"<p>Nothing for sale here yet. Be the first: pick a jewel in <b>My jewels</b> and set a price.</p>":""))+"</div>"+
      "<aside>"+(row?'<div class="uv-gem-pick" data-gem="'+row.jewel.kind+'">'+gemPicture(row.jewel.kind)+"<b>"+esc(gemName(row.jewel))+"</b><small>"+esc(JEWEL_THEMES[row.jewel.kind])+"</small></div><div>"+gemStats(row.jewel).map(esc).join("<br>")+"</div>"+
        (row.you?'<button type="button" class="uv-button" data-gemact="unsell" data-jewel="'+row.jewel.id+'">Take down</button>':
          '<button type="button" class="uv-button" data-gemact="buy"'+(short>0 || gemBusy?" disabled":"")+">Buy for "+exPrice(row.price)+"</button>"+(short>0?"<small>You need "+numbers(short)+" more Ex.</small>":"")+
          (row.name==="Exile"?"":'<button type="button" class="uv-tool" data-gemact="with" data-name="'+esc(row.name)+'">Offer a jewel instead</button>')):
        "<p>Pick a jewel to buy it.</p>")+
      '<p class="uv-gem-tip">You have '+(bag?.selling.size || 0)+' for sale. A jewel stays up for 14 days.</p><button type="button" class="uv-tool" data-gemact="mine">Sell a jewel</button></aside>';
  }
  function minePage(jewels,socketed,typed){
    const jewel=jewels.find(j=>j.id===gemPick),slot=jewel?savedSockets().findIndex(j=>j?.id===jewel.id):-1,free=freeSocket(),price=jewel && bag.selling.get(jewel.id),star=!!jewel && gemStars.has(jewel.id);
    return '<div class="uv-gem-list">'+(jewels.map(j=>gemCard(j,{on:j.id===gemPick,note:[socketed(j.id)?mySockets().some(s=>s?.id===j.id)?"In a socket":"In a locked socket":"",bag.selling.has(j.id)?"For sale: "+numbers(bag.selling.get(j.id))+" Ex":""].filter(Boolean).join(" · ")})).join("") ||
        '<p>'+(bag?"No jewels yet. "+(dropWords() || "Take the <b>Jewel Hunter</b> passive, then fight the boss."):"")+'</p>')+'</div>'+
      '<aside><h4 class="uv-gem-head">'+numbers(jewels.length)+" / "+(bag?.most || 60)+(bag?.many && jewels.length>1?'<button type="button" class="uv-tool" data-gemact="many">Discard several</button>':"")+'</h4>'+
      (gemsFull()?'<p class="uv-gems-full" title="Discard or sell some to make room.">Full. New jewels are lost.</p>':"")+socketRow()+
      (jewel?'<div class="uv-gem-pick" data-gem="'+jewel.kind+'">'+gemPicture(jewel.kind)+"<b>"+esc(gemName(jewel))+"</b><small>"+esc(JEWEL_THEMES[jewel.kind])+"</small>"+
          '<button type="button" class="uv-gem-star" data-fav="'+jewel.id+'" aria-label="Favorite" aria-pressed="'+star+'" title="'+starTitle(star)+'"'+(star?" data-on":"")+">"+(star?"★":"☆")+"</button></div>"+
        (slot>=0?'<button type="button" class="uv-button" data-gemact="out">Take out</button>':
          '<button type="button" class="uv-button" data-gemact="in"'+(free<0?" disabled":"")+'>Put in a socket</button>'+(free<0 && mySockets().some(Boolean)?"<small>No open socket is empty.</small>":""))+
        (star && !price?"<p>Favorites can’t be sold, traded or discarded. Click the star to change that.</p>":(price?'<button type="button" class="uv-tool" data-gemact="unsell" data-jewel="'+jewel.id+'">Take off the market</button>':
          '<form class="uv-gem-price" data-gemform="sell"><input name="price" inputmode="numeric" maxlength="9" autocomplete="off" placeholder="Price in Ex" aria-label="Price in Exalted Orbs" value="'+esc(typed)+'"'+(slot>=0?" disabled":"")+'><button class="uv-tool"'+(slot>=0?" disabled":"")+'>Sell</button></form>')+
        '<button type="button" class="uv-tool" data-gemact="totrade"'+(slot>=0?" disabled":"")+'>Trade with a player</button>'+
        '<button type="button" class="uv-tool" data-gemact="discard"'+(slot>=0?" disabled":"")+'>'+(gemSure===jewel.id?"Really discard?":"Discard")+'</button>'):
        "<p>"+(mySockets().some(Boolean) || free>=0?"Drag a jewel into a socket, or pick one to sell or trade it.":"Pick a jewel to sell or trade it.")+"</p>")+
      '<p class="uv-gem-tip">'+(TREE_SOCKETS.some((_,i)=>socketOpen(i,myTree()))?"":"You have no sockets yet. One opens when you take a passive next to it in the tree.")+"</p></aside>";
  }
  function manyPage(jewels){
    const kept=gemKept();
    gemMany=new Set(jewels.filter(j=>gemMany.has(j.id) && !kept.has(j.id)).map(j=>j.id));
    const n=gemMany.size,rare=jewels.filter(j=>j.rare && gemMany.has(j.id)).length,magic=jewels.some(j=>!j.rare && !kept.has(j.id) && !gemMany.has(j.id));
    return '<div class="uv-gem-list">'+jewels.map(j=>gemCard(j,{act:"mark",on:gemMany.has(j.id),off:kept.has(j.id),note:kept.get(j.id) || ""})).join("")+'</div>'+
      '<aside><h4>'+numbers(jewels.length)+" / "+bag.most+"</h4><p>Click the jewels you want to discard.</p>"+
      '<button type="button" class="uv-tool" data-gemact="markmagic"'+(magic?"":" disabled")+'>Pick all Magic</button>'+
      '<button type="button" class="uv-tool" data-gemact="unmark"'+(n?"":" disabled")+'>Pick none</button>'+
      '<p class="uv-gem-count"><b>'+numbers(n)+"</b> picked"+(rare?", <em>"+numbers(rare)+" Rare</em>":"")+"</p>"+
      '<button type="button" class="uv-button" data-gemact="discardmany"'+(n?"":" disabled")+'>'+(gemSure==="many"?"Really discard "+numbers(n)+"?":"Discard"+(n?" "+numbers(n):""))+"</button>"+
      '<button type="button" class="uv-tool" data-gemact="manyoff">Back</button>'+
      '<p class="uv-gem-tip">You can’t get discarded jewels back.</p></aside>';
  }
  function whoForm(typed){
    const friends=(party?.view.members || []).filter(m=>!m.you && m.name!=="Exile").map(m=>m.name);
    return '<form class="uv-gem-who" data-gemform="who">'+(trade?.name?'<button type="button" class="uv-tool" data-gemact="offers">‹ All offers</button>':"")+"<span>Trade with</span>"+friends.map(f=>'<button type="button" class="uv-tool" data-gemact="with" data-name="'+esc(f)+'">'+esc(f)+"</button>").join("")+
      '<input name="player" maxlength="20" autocomplete="off" spellcheck="false" placeholder="Player name" aria-label="Player name" value="'+esc(typed || trade?.name || "")+'"><button class="uv-tool">Show jewels</button></form>';
  }
  function tradePage(jewels,socketed,typed){
    const {name="",level,theirs=[],give=new Set(),get=new Set(),sent}=trade || {};
    const side=(title,list,chosen,act,empty)=>'<section><h4>'+title+" <small>"+chosen.size+" / 6</small></h4><div class=\"uv-gem-list\">"+(list.map(j=>gemCard(j,{on:chosen.has(j.id),act,off:act==="give" && (socketed(j.id) || gemStars.has(j.id)),note:act!=="give"?"":socketed(j.id)?"In a socket":gemStars.has(j.id)?"Favorite":""})).join("") || "<p>"+empty+"</p>")+"</div></section>";
    return whoForm(typed)+side("You give",jewels,give,"give","You have no jewels yet.")+side(name?levelTag(level)+esc(name)+" gives":"You get",theirs,get,"get",name?"No jewels here. You can still give one as a gift.":"Choose a player to see their jewels.")+
      '<footer><span role="status">'+(sent?"Offer sent. "+esc(name)+" has 3 days to answer.":!name?"":!give.size?"Pick what you give.":!get.size?"This is a gift.":"")+'</span><button type="button" class="uv-button" data-gemact="send"'+(name && give.size && !sent?"":" disabled")+'>'+(give.size && !get.size?"Send gift":"Send offer")+"</button></footer>";
  }
  function offerPage(jewels,socketed,typed){
    const trades=bag?.trades || [],small=list=>list.length?list.map(j=>gemCard(j,{act:"",off:true})).join(""):"<p>Nothing</p>";
    return whoForm(typed)+'<div class="uv-gem-list uv-gem-offers">'+(trades.map(t=>'<article data-trade="'+esc(t.id)+'"><header><b>'+(t.done?esc(t.name)+" took your offer":t.mine?"Your offer to "+esc(t.name):levelTag(t.level)+esc(t.name)+(t.give.length?" wants to trade":" has a gift for you"))+"</b>"+
      (t.done?'<button type="button" class="uv-tool" data-gemact="close">OK</button>':t.mine?'<span>Waiting</span><button type="button" class="uv-tool" data-gemact="close">Take back</button>':
        (t.give.some(j=>gemStars.has(j.id))?"<span>Asks for a favorite</span>":"")+'<button type="button" class="uv-button" data-gemact="accept"'+(t.give.some(j=>gemStars.has(j.id))?' disabled title="Remove the star first"':"")+'>'+(t.give.length?"Accept":"Take gift")+'</button><button type="button" class="uv-tool" data-gemact="close">No thanks</button>')+"</header>"+
      "<div><section><h4>"+(t.done?"You gave":"You give")+"</h4>"+small(t.give)+"</section><section><h4>"+(t.done?"You got":"You get")+"</h4>"+small(t.get)+"</section></div></article>").join("") || (bag?"<p>No offers right now. Type a player’s name, or click a player anywhere and choose <b>Trade jewels</b>.</p>":""))+"</div>";
  }
  // Another player's jewels, to choose from.
  async function tradeWith(name){
    name=String(name).trim();
    if(!name)return;
    const mine=trade={name,level:0,theirs:[],give:trade?.sent?new Set():trade?.give || new Set(),get:new Set()};
    gemTab="trade";gemWord="Loading…";paintGems();
    try{
      const reply=await askServer("jewels",{do:"look",name});
      if(!Array.isArray(reply.jewels))throw Error("offline");
      Object.assign(mine,{name:String(reply.name).slice(0,20),level:reply.level,theirs:reply.jewels.map(readJewel).filter(jewel=>jewel?.id)});
      gemWord="";
    }catch(error){gemWord=gemNews[error.message] || "The jewels can’t be reached right now.";if(trade===mine)trade={...mine,name:""};}
    if(find("gems").open)paintGems();
  }
  function gemClick(button){
    const {gemact:act,jewel:id,name}=button?.dataset || {},chosen=bag?.jewels.find(j=>j.id===gemPick);
    if(!act || gemBusy)return;
    if(act!=="discard" && act!=="discardmany")gemSure="";
    if(gemMany && act==="mark"){if(!gemMany.delete(id))gemMany.add(id);}
    else if(act==="many"){gemMany=new Set();gemPick="";gemSlot=-1;gemWord="";}
    else if(act==="manyoff")gemMany=null;
    else if(act==="unmark")gemMany=new Set();
    else if(act==="markmagic"){const kept=gemKept();for(const j of bag.jewels)if(!j.rare && !kept.has(j.id))gemMany.add(j.id);}
    else if(act==="discardmany"){
      if(gemSure!=="many")gemSure="many";
      else{
        const ids=[...gemMany];gemSure="";
        return void askJewels({do:"discard",jewels:ids}).then(ok=>{
          if(!ok)return;
          gemMany=null;gemWord=numbers(ids.length)+(ids.length===1?" jewel":" jewels")+" discarded.";
          if(find("gems").open)paintGems();
        });
      }
    }
    if(act==="look")stallPick=id;
    else if(act==="mine")gemTab="mine";
    else if(act==="offers")trade=null;
    else if(act==="kind" || act==="sort"){
      if(act==="kind")stallKind=button.dataset.kind;else stallSort=button.dataset.sort;
      stallPick="";return void loadStall();
    }else if(act==="buy"){const row=stall?.rows.find(r=>r.jewel.id===stallPick);return row && void buyJewel(row);}
    else if(act==="unsell")return void askJewels({do:"unsell",jewel:id}).then(ok=>{if(ok && gemTab==="market")return loadStall(true);});
    else if(act==="socket"){
      const slot=Number(button.dataset.socket),inside=mySockets()[slot];
      if(inside)gemPick=inside.id;
      else if(chosen && socketOpen(slot,myTree()))return putJewel(slot,chosen);
      else gemWord=socketOpen(slot,myTree())?"Drag a jewel in here.":"Take a passive next to this socket to open it.";
    }else if(act==="pick"){
      const jewel=bag?.jewels.find(j=>j.id===id);
      if(gemSlot>=0 && jewel){putJewel(gemSlot,jewel);return find("gems").close();}
      gemPick=id;
    }else if(act==="in")return putJewel(freeSocket(),chosen);
    else if(act==="out")return saveSockets(savedSockets().map(j=>j?.id===gemPick?null:j));
    else if(act==="totrade"){trade={...(trade?.sent?{}:trade),name:trade?.name || "",theirs:trade?.theirs || [],give:new Set([gemPick]),get:new Set()};gemTab="trade";if(!trade.name)gemWord="Who do you want to trade with?";}
    else if(act==="discard"){
      if(gemSure!==gemPick)gemSure=gemPick;
      else{gemSure="";return void askJewels({do:"discard",jewel:gemPick});}
    }
    else if(act==="with")return void tradeWith(name);
    else if(act==="give" || act==="get"){
      trade??={name:"",theirs:[],give:new Set(),get:new Set()};
      if(trade.sent){trade.sent=false;delete trade.id;}
      const set=trade[act];
      if(set.has(id))set.delete(id);else if(set.size<6)set.add(id);
      delete trade.id;
    }else if(act==="send"){
      const mine=trade;
      // The same id until it has gone through, so a lost answer sends it once.
      mine.id??=crypto.randomUUID();
      return void askJewels({do:"offer",id:mine.id,name:mine.name,give:[...mine.give],want:[...mine.get]}).then(ok=>{
        if(!ok){for(const id of mine.give)if(!bag?.jewels.some(j=>j.id===id))mine.give.delete(id);return find("gems").open && paintGems();}
        mine.sent=true;mine.give=new Set();mine.get=new Set();delete mine.id;paintGems();
      });
    }else if(act==="accept" || act==="close"){
      return void askJewels({do:act,trade:button.closest("[data-trade]").dataset.trade}).then(ok=>{if(ok && act==="accept"){gemWord="Done. The jewels are yours.";paintGems();}});
    }
    paintGems();
  }
  function sellJewel(typed){
    const price=Number(String(typed).replace(/[\s,]/g,""));
    if(!Number.isInteger(price) || price<1 || price>MOST_PRICE){gemWord=gemNews.bad_price;return paintGems();}
    const jewel=gemPick;
    void askJewels({do:"sell",jewel,price}).then(ok=>{if(ok){stall=null;gemWord="For sale for "+numbers(price)+" Ex.";paintGems();}});
  }
  // Drag a jewel into a socket, from one socket to another, or out of it. It
  // works in the tree and in the jewel window, with a mouse, a pen or a finger.
  function dragJewels(root){
    let held=null,skip=false;
    const over=e=>{const spot=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-socket]");return spot && root.contains(spot)?spot:null;};
    function drop(){
      if(!held)return;
      held.ghost?.remove();delete root.dataset.dragging;
      for(const spot of root.querySelectorAll("[data-over]"))spot.removeAttribute("data-over");
      held=null;
    }
    root.addEventListener("pointerdown",e=>{
      skip=false;
      if(held || e.button || !e.isPrimary)return;
      const from=e.target.closest("[data-socket],[data-jewel]");
      if(!from || from.closest(".uv-gem-sale,.uv-profile"))return;
      const slot=from.dataset.socket===undefined?-1:Number(from.dataset.socket),jewel=slot>=0?mySockets()[slot]:!["pick",undefined].includes(from.dataset.gemact)?null:bag?.jewels.find(j=>j.id===from.dataset.jewel);
      if(jewel)held={jewel,slot,x:e.clientX,y:e.clientY,id:e.pointerId};
    });
    root.addEventListener("pointermove",e=>{
      if(!held || e.pointerId!==held.id)return;
      if(!held.ghost){
        if(Math.hypot(e.clientX-held.x,e.clientY-held.y)<6)return;
        held.ghost=document.createElement("span");held.ghost.className="uv-gem-ghost";held.ghost.innerHTML=gemPicture(held.jewel.kind);
        root.append(held.ghost);root.dataset.dragging="";
        // A dialog may be moved or scaled, so measure where its corner is.
        const at=held.ghost.getBoundingClientRect();held.left=at.left+at.width/2;held.top=at.top+at.height/2;
        try{root.setPointerCapture(e.pointerId);}catch{}
      }
      held.ghost.style.transform="translate("+(e.clientX-held.left)+"px,"+(e.clientY-held.top)+"px)";
      const spot=over(e);
      for(const s of root.querySelectorAll("[data-over]"))if(s!==spot)s.removeAttribute("data-over");
      spot?.setAttribute("data-over",socketOpen(Number(spot.dataset.socket),myTree())?"yes":"no");
    });
    root.addEventListener("pointerup",e=>{
      if(!held || e.pointerId!==held.id)return;
      const {ghost,jewel,slot}=held,spot=ghost && over(e),to=spot?Number(spot.dataset.socket):-1;
      drop();
      if(!ghost)return;
      skip=true;setTimeout(()=>{skip=false;});
      if(to===slot && to>=0)return;
      if(to>=0 && socketOpen(to,myTree())){
        treePick="socket"+to;gemPick=jewel.id;
        if(slot>=0)moveJewel(slot,to);else putJewel(to,jewel);
        effects.play("place",{rate:1.1});
      }else if(to<0 && slot>=0){if(treePick==="socket"+slot)treePick="jewel:"+jewel.id;putJewel(slot,null);}
    });
    root.addEventListener("pointercancel",drop);
    root.addEventListener("close",drop);
    // Letting go is not a click on what is under the pointer.
    root.addEventListener("click",e=>{if(skip){skip=false;e.stopPropagation();e.preventDefault();}},true);
  }
  // --- the live party: up to six players with a room code. The server keeps
  // the room. SSE asks it for news, and the answer waits until something changes.
  let party=null,partyWord="",partyBusy=false,rooms=null,roomsLook=null;
  const PARTY_SEATS=6,OLD_SEATS=4;
  // A server or a friend with an older version only knows parties of four.
  const readSeats=n=>Number.isInteger(n)?Math.max(OLD_SEATS,Math.min(PARTY_SEATS,n)):OLD_SEATS;
  const partyNews={no_party:"That party has just ended.",party_full:"That party is full. Four players is the most.",
    party_busy:"That party is starting a fight. Try again in a few seconds.",parties_full:"There are too many parties right now. Try again later.",
    party_gone:"The party has ended.",not_ready:"Someone isn’t ready yet.",beaten:"This boss is already beaten.",
    not_found:"Live parties aren’t online yet.",slow_down:"Too many tries. Wait a minute."};
  const partyError=error=>partyNews[error.message] || "The party server can’t be reached right now.";
  const askParty=(body,wait=10000)=>webviewJson({type:"poe2-raid",action:"party",body},wait,"offline");
  function readParty(v){
    if(!/^[A-Z0-9]{5}$/.test(v.code) || ![v.rev,v.fight].every(wholeAmount) || !["gather","loading"].includes(v.phase) || !Array.isArray(v.members) ||
       !v.members.length || v.members.length>PARTY_SEATS || !v.members.some(m=>m.you) || !v.members.every(m=>wholeAmount(m.packs)))throw Error("offline");
    return v;
  }
  // What the others see of you: a name, a number of packs and a tick.
  const RECONNECT="Connection lost. Trying to get back to your party…";
  const partyMine=()=>party?.view.members.find(m=>m.you);
  const partyPacks=()=>lobby && !bossAway() && dailyBoss && cardCacheReady()?[...goingIn().values()].reduce((a,b)=>a+b,0):0;
  function takeParty(mine,view){
    if(party!==mine || view.rev<mine.view.rev)return;
    mine.view=view;
    if(partyWord===RECONNECT)partyWord="";
    if(view.phase==="loading" && mine.fought!==view.fight){
      mine.fought=view.fight;
      // A new round wants a new answer from you.
      mine.ready=false;
      if(mine.change)delete mine.change.ready;
      if(view.fighting)void partyFight(mine,view.fight);
      else partyWord="They started without you. Get ready for the next fight.";
    }else if(view.phase==="gather" && view.fight>mine.fought){
      // The whole start went by while nothing from the server got through.
      partyWord=mine.ready || view.host?"The fight started while your connection was gone. Your packs are still sealed.":"They started without you. Get ready for the next fight.";
      mine.fought=view.fight;mine.ready=false;
      if(mine.change)delete mine.change.ready;
    }
    if(lobby)paintLobby();
  }
  function dropParty(word=""){
    if(!party)return;
    clearTimeout(party.later);
    party=null;partyWord=word;
    if(lobby){paintLobby();void findRooms();}
  }
  async function enterParty(body){
    if(party || partyBusy || !raidOnline())return;
    partyBusy=true;partyWord="";
    if(lobby)paintLobby();
    try{
      // Joining twice takes one seat, so a lost answer is simply asked for again.
      for(let tries=1;!party;tries++)try{
        const view=readParty(await askParty({...body,name:raidName(),packs:partyPacks(),role:myClass(),seats:PARTY_SEATS}));
        party={view,fought:view.fight,later:0,told:"",ready:false,change:null,sending:false};
      }catch(error){
        if(!passing(error) || tries===3)throw error;
        partyWord="Still trying…";
        if(lobby)paintLobby();
        await pause(1500*tries);
      }
      partyWord="";
      void followParty(party);
      void watchStart(party);
    }catch(error){
      partyWord=partyError(error);
      // The server may have heard it after all. Don't stay as an empty seat.
      if(passing(error))askParty({do:"leave"}).catch(()=>{});
      void findRooms();
    }
    partyBusy=false;
    if(lobby)paintLobby();
  }
  function leaveParty(){
    const code=party?.view.code;
    dropParty();
    if(code)askParty({do:"leave",code}).catch(()=>{});
  }
  async function followParty(mine){
    let missed=0;
    while(party===mine){
      try{
        const {code,rev}=mine.view,asked=performance.now();
        takeParty(mine,readParty(await askParty({do:"sync",code,rev},32000)));
        missed=0;
        // The server waits until there is news. If it ever doesn't, never ask nonstop.
        if(mine.view.rev===rev && performance.now()-asked<500)await pause(1000);
      }catch(error){
        if(party!==mine)return;
        if(error.message==="party_gone"){
          if(!await rejoin(mine))return;
          missed=0;continue;
        }
        if(error.message!=="slow_down" && ++missed>8)return dropParty("You lost touch with the party.");
        if(missed===2){partyWord=RECONNECT;if(lobby)paintLobby();}
        await pause(error.message==="slow_down"?5000:Math.min(5000,1000*missed));
      }
    }
  }
  // A question that waits for news can hang without an error on a bad line. A
  // start waits only 20 seconds, so whoever is ready also asks every few
  // seconds, with a number that is never right, and is answered at once.
  async function watchStart(mine){
    while(party===mine){
      await pause(4000);
      if(party!==mine || !lobby || mine.view.phase!=="gather" || !mine.ready && !mine.view.host)continue;
      try{
        const view=readParty(await askParty({do:"sync",code:mine.view.code,rev:-1},5000));
        if(view.rev>mine.view.rev)takeParty(mine,view);
      }catch(error){if(error.message==="slow_down")await pause(20000);}
    }
  }
  // The server restarted, or didn't hear from you for too long. The same code
  // brings the party back, with the same leader.
  async function rejoin(mine){
    const {code,open,host}=mine.view,until=performance.now()+60000;
    partyWord=RECONNECT;
    if(lobby)paintLobby();
    while(party===mine)try{
      const view=readParty(await askParty({do:"join",code,back:true,open,lead:host,name:raidName(),packs:partyPacks(),role:myClass(),seats:PARTY_SEATS,...(mine.ready?{ready:true}:{})}));
      if(party!==mine){askParty({do:"leave",code}).catch(()=>{});return false;}
      mine.view=view;mine.fought=view.fight;mine.told="";partyWord="";
      if(lobby)paintLobby();
      return true;
    }catch(error){
      if(party!==mine)return false;
      if(!passing(error) && error.message!=="party_busy" || performance.now()>until){dropParty(partyNews.party_gone);return false;}
      await pause(3000);
    }
    return false;
  }
  // Tells the others about a change, once the slider has stopped moving.
  function tellParty(change={},wait=0){
    const mine=party;
    if(!mine)return;
    if("ready" in change || change.coming)change={...change,fight:mine.view.fight};
    mine.change={...mine.change,...change};
    clearTimeout(mine.later);
    mine.later=setTimeout(()=>void sendNews(mine),wait);
  }
  // One at a time, and again until the server has it.
  async function sendNews(mine){
    if(mine.sending)return;
    mine.sending=true;
    let missed=0;
    while(party===mine && mine.change){
      const change=mine.change;
      mine.change=null;
      try{takeParty(mine,readParty(await askParty({do:"set",code:mine.view.code,...change})));missed=0;}
      catch(error){
        if(party!==mine)break;
        console.warn("Live party:",error.message);
        if(!passing(error) && error.message!=="party_gone")continue;
        // What you did since then counts more.
        mine.change={...change,...mine.change};
        await pause(Math.min(5000,1000*++missed));
      }
    }
    mine.sending=false;
  }
  // Keeps the others' view of your packs right, whatever changed them.
  function syncPartyPacks(){
    if(!party || party.view.phase!=="gather")return;
    const packs=partyPacks(),name=raidName(),role=myClass(),told=packs+"/"+role+"/"+name;
    if(party.told===told)return;
    party.told=told;
    // Without packs nobody is ready. Once they are back, so is your Ready.
    tellParty({packs,name,role,away:false,...(party.ready && packs?{ready:true}:{})},800);
  }
  async function startParty(skip=false){
    const mine=party;
    if(!mine || partyBusy)return;
    partyBusy=true;partyWord="";
    clearTimeout(mine.later);mine.change=null;
    if(lobby)paintLobby();
    const {code}=mine.view;
    for(let tries=1;party===mine;tries++)try{
      takeParty(mine,readParty(await askParty({do:"set",code,packs:partyPacks(),name:raidName(),role:myClass()})));
      takeParty(mine,readParty(await askParty({do:"start",code,...(skip?{skip}:{})})));
      break;
    }catch(error){
      // The news that it has started can be faster than this answer.
      if(party!==mine || mine.view.phase==="loading")break;
      if(!passing(error) || tries===3){if(error.message!=="party_gone")partyWord=partyError(error);break;}
      await pause(1500);
    }
    partyBusy=false;
    if(lobby)paintLobby();
  }
  // The host started: your packs open now. If they can't, the others go on.
  async function partyFight(mine,fight){
    const packs=lobby && partyMine()?.ready?chosenPacks():[],why=lobby?bossAway():"";
    // Says that the packs are on their way, so the others wait a bit longer.
    if(packs.length)tellParty({coming:true,away:true});
    try{if(packs.length && await raidPacks(packs,{code:mine.view.code,fight}))return;}
    catch(error){
      // Opened packs are already saved, so at least show what was in them.
      console.error("The party fight stopped",error);
      if(packRun?.cards){tellParty({ready:false});return packSummary(packRun);}
    }
    tellParty({ready:false,away:!lobby});
    partyWord="The party fights without you this time."+(why?" "+why:"");
    if(lobby)paintLobby();
  }
  // Rooms anyone can join. The list is only read while you look at it.
  const ROOMS_EVERY=15000;
  function findRooms(){
    if(!lobby || party || !raidOnline())return;
    return roomsLook??=askParty({do:"list",seats:PARTY_SEATS}).then(({rooms:list})=>{
      if(!Array.isArray(list))throw Error("offline");
      rooms=list.filter(room=>/^[A-Z0-9]{5}$/.test(room?.code) && wholeAmount(room.players)).slice(0,12)
        .map(room=>({code:room.code,players:room.players,level:room.level,name:String(room.name || "Exile").slice(0,20)}));
    }).catch(error=>{
      // An older server doesn't know the question. A busy one keeps the last list.
      if(!passing(error))rooms=null;
      console.warn("Open rooms:",error.message);
    }).finally(()=>{roomsLook=null;if(lobby)paintRooms();});
  }
  function paintRooms(){
    const box=find("rooms");
    box.hidden=!!party || !raidOnline();
    if(box.hidden)return;
    const html=!rooms?"<li data-none>Looking for parties…</li>":rooms.map(room=>'<li><span'+(room.name==="Exile"?"":' data-profile="'+esc(room.name)+'" title="Show profile"')+'><b>'+levelTag(room.level)+nameLink(room.name)+'</b><small class="uv-pips" title="'+room.players+" of "+readSeats(room.seats)+' players">'+"<i data-on></i>".repeat(room.players)+"<i></i>".repeat(Math.max(0,readSeats(room.seats)-room.players))+room.players+" / "+readSeats(room.seats)+'</small></span><button type="button" class="uv-tool" data-room="'+room.code+'"'+
      (partyBusy?" disabled":"")+' aria-label="Join '+esc(room.name)+'">Join</button></li>').join("") || "<li data-none>No open parties right now. Create one and others can join you.</li>";
    // Rebuilding an unchanged list would take the focus off its button.
    if(box.dataset.shown!==html){find("roomlist").innerHTML=html;box.dataset.shown=html;}
  }
  // The latest raids of players who fought since your last one. The server
  // sends some of their cards and the damage it counted for them.
  const readAllies=list=>list.map(({name,level,role,classLevel:inClass,damage,kinds,packs:theirs,tree,jewels,counts,crits,foe,best})=>({name,level,role,classLevel:inClass,foe:readLife(foe),best,damage,kinds,tree:hasPairs(tree)?withPairs(wholeTree(tree)):readTree(tree),jewels:(Array.isArray(jewels)?jewels:[]).slice(0,TREE_SOCKETS.length).map(readJewel).filter(Boolean),crits:wholeAmount(crits)?crits:0,counts:counts && typeof counts==="object"?counts:undefined,
    packs:(Array.isArray(theirs)?theirs:[]).map(({product,cards})=>({product,cards:(Array.isArray(cards)?cards:[]).map(([item,rank,dealt,crit])=>({item,foil:rank>0,finish:finishes[rank]?.id,...(wholeAmount(dealt)?{dealt,crit:crit===1}:{})}))}))}));

  // --- the raid lobby: the boss himself, the party and the packs to bring
  let lobby=null;
  function openLobby(){
    if(lobby || packRun || opening || exchange || view || shop || sleeveDrag || turn || dragging || activeGame()!=="poe2")return;
    hideHint();surface?.clear();press?.release();
    refresh();
    lobby={bring:new Map(),kinds:new Map(),events:new AbortController()};
    find("lobbynote").textContent="";
    fillLobby();
    find("main").hidden=true;
    dialog.classList.add("uv-showing");
    find("lobby").hidden=false;
    find("lobbyclose").focus({preventScroll:true});
    partyWord="";
    if(party){party.told="";syncPartyPacks();}
    // The boss goes first. Behind the foils, his stage would hold up the page.
    const mine=lobby;
    void lobbyStage(mine).finally(()=>{if(lobby===mine){warmPrints();warmPour();}});
    if(!raidOnline())return;
    lobby.poll=setInterval(()=>{if(!cardHidden())void visitBoss();},30000);
    lobby.look=setInterval(()=>{if(!cardHidden())void findRooms();},ROOMS_EVERY);
    void visitBoss();void findRooms();
  }
  // Going into a fight keeps the binder away. The pack scene takes over.
  function closeLobby(fight=false){
    if(!lobby)return;
    const {scene,frame,poll,look,again,events}=lobby;
    lobby=null;events.abort();dailyNews="";clearInterval(poll);clearInterval(look);clearTimeout(again);
    // Nothing may stay open over a fight that starts.
    for(const name of ["board","fights","tree","profile","won","gems"])if(find(name).open)find(name).close();
    // You stay in the party, but it can't start with you while you're away.
    if(!fight && party){party.told="";party.ready=false;tellParty({ready:false,away:true});}
    cancelAnimationFrame(frame);scene?.close();
    find("lobbyboss").removeAttribute("data-live");
    find("lobby").hidden=true;
    restRaid();
    if(fight)return;
    dialog.classList.remove("uv-showing");
    find("main").hidden=false;
    if(!dialog.isConnected)return;
    printWaiting();
    find("lobbyopen").focus({preventScroll:true});
  }
  // Every unlocked pack that can be opened, loose ones before boxed ones.
  function fillLobby(){
    const stock=inventory(collectionReceipts()),kinds=new Map();
    let locked=0,waiting=0;
    const add=(box,boxed)=>{
      const pack=packFor(box);
      if(packUnavailable(pack)){waiting++;return;}
      if(!kinds.has(pack.id))kinds.set(pack.id,{pack,sealed:[],boxed:0});
      const kind=kinds.get(pack.id);
      kind.sealed.push(box);kind.boxed+=boxed;
    };
    for(const box of stock.loosePacks)if(box.locked)locked++;else add(box,0);
    for(const carton of stock.cartons)if(carton.receipt.locked)locked++;else for(const box of carton.packets)if(box)add(box,1);
    // Bring everything at first. A pack that arrives later joins a full stack.
    for(const [id,{sealed}] of kinds){
      const had=lobby.kinds.get(id)?.sealed.length,brought=lobby.bring.get(id);
      lobby.bring.set(id,brought===undefined || brought===had?sealed.length:Math.min(sealed.length,brought));
    }
    lobby.kinds=kinds;lobby.locked=!cardCacheReady();
    lobby.aside=[locked && plural(locked,"locked item")+" will stay sealed.",waiting && plural(waiting,"pack")+" waiting for prices."].filter(Boolean).join(" ");
    paintBoss();
    find("lobbypacks").innerHTML=[...kinds].map(([id,{pack,sealed,boxed}])=>`<label class="uv-lobby-pack">
        <img src="rank-coins/shop-${id}.png" alt="" draggable="false">
        <span><b>${esc(pack.name)}</b>${boxed?"<small>"+numbers(boxed)+" in boxes</small>":""}</span>
        <output></output>
        <input type="range" min="0" max="${sealed.length}" value="${lobby.bring.get(id)}" data-bring="${id}" aria-label="${esc(pack.name)}s to bring">
      </label>`).join("") || '<p class="uv-lobby-none">No packs to bring. Buy some in the Shop.</p>';
    paintLobby();
  }
  // Until he has answered, show the Arbiter without a number.
  const lobbyBoss=()=>dailyBoss?{boss:dailyBoss.boss,left:dailyBoss.left}:{boss:RAID_BOSSES[0],left:RAID_BOSSES[0].health};
  // Why packs opened now can't hurt him, or nothing when they can.
  function bossAway(){
    if(!raidOnline() || dailyDown)return "The boss of the day can’t be reached right now.";
    if(!dailyBoss)return "";
    return dailyBoss.beaten?bossFirst(dailyBoss.boss)+" is beaten. A new boss comes in "+bossLeaves()+".":
      !dailyBoss.you.packsLeft?"You have thrown every pack you can today.":
      state.poe2Cards?.dailyRaid?"The damage from your last raid is still being sent to "+dailyBoss.boss.short+".":"";
  }
  function bossLeaves(){
    const minutes=Math.max(0,Math.ceil((dailyBoss.ends-dailyBoss.now-(performance.now()-dailyBoss.received))/60000));
    if(minutes>=1440)return Math.floor(minutes/1440)+" d "+Math.floor(minutes%1440/60)+" h";
    return (minutes>=60?Math.floor(minutes/60)+" h ":"")+minutes%60+" min";
  }
  function paintBoss(){
    const {boss,left}=lobbyBoss(),down=!raidOnline() || dailyDown;
    find("lobbyname").textContent=boss.name;
    find("lobbybeat").textContent="Beat "+boss.short+" for the loot";
    {const d=jewelDrops();find("lobbydrops").hidden=!d;if(d){const full=gemsFull();find("lobbydrops").toggleAttribute("data-full",full);find("lobbydroptext").textContent=full?"Jewels full: "+numbers(bag.jewels.length)+" / "+numbers(bag.most):numbers(d.damage)+" damage: "+d.chance+"% for a jewel";find("lobbydrops").title=full?"New jewels are lost until you discard or sell some.":dropWords();fillChanged("lobbydropgem",gemPicture("ruby"));}}
    find("lobbyhealth").style.setProperty("--left",left/boss.health);
    find("lobbyleft").textContent=down?"Can’t be reached right now":!dailyBoss?"Looking for the boss…":numbers(left)+" / "+numbers(boss.health)+" life";
    const loot=find("lobbyloot"),names=lootNames(boss.loot);
    if(loot.title!==names){loot.title="When "+boss.short+" is beaten, everyone who did damage gets: "+names;loot.innerHTML="Loot "+lootPictures(boss.loot);}
    // Another boss has come while the raid area was open.
    if(lobby.shown && lobby.shown!==boss.id){
      cancelAnimationFrame(lobby.frame);lobby.scene?.close();lobby.scene=null;lobby.shown="";
      find("lobbyboss").removeAttribute("data-live");void lobbyStage(lobby);
    }
    lobby.scene?.health(left/boss.health);
    find("lobbytime").textContent=dailyBoss?(dailyBoss.beaten?"New boss in ":"Leaves in ")+bossLeaves():"";
    find("lobbyboss").toggleAttribute("data-beaten",!!dailyBoss?.beaten);
    const box=find("namebox"),ask=nameless();
    // A name from before names were kept is offered, not taken.
    if(ask && box.hidden){find("raidname").value=dailyBoss.profile.reset || raidName()==="Exile"?"":raidName();find("nameword").textContent="";}
    box.hidden=!ask;
    const free=freePoints()+freeClassPoints();
    find("treeopen").hidden=!treeOffered();
    const mine=xpFacts(myXp()),bar=find("lobbyxp");
    bar.style.visibility=treeOffered()?"":"hidden";
    bar.querySelector("i").style.transform=mine.bar;bar.querySelector("b").textContent="Level "+mine.level+(myClass()?" · "+CLASSES[myClass()].name+" level "+classLevelOf(myClass()):"");bar.querySelector("span").textContent=mine.text;
    find("gemsopen").hidden=!treeOffered();
    find("gemsopen").innerHTML="Jewels"+(dailyBoss?.you.trades>0?" <b>"+numbers(dailyBoss.you.trades)+"</b>":"");
    find("treeopen").innerHTML="Passive tree"+(free>0?" <b>"+free+"</b>":"");
    if(find("tree").open)if(treeOffered())paintTree();else find("tree").close();
  }
  // How many of each kind really go in. The server says how many he still takes.
  function goingIn(){
    let room=bossAway() || !dailyBoss?Infinity:dailyBoss.you.packsLeft;
    return new Map([...lobby.kinds.keys()].map(id=>{
      const n=Math.min(lobby.bring.get(id),room);
      room-=n;
      return [id,n];
    }));
  }
  // A slider stops where the server's limit is reached. The others stay put.
  const chosenPacks=()=>{const going=goingIn();return [...lobby.kinds].flatMap(([id,{sealed}])=>sealed.slice(0,going.get(id)));};
  function bringPacks(id,n){
    const going=goingIn(),limit=bossAway() || !dailyBoss?Infinity:dailyBoss.you.packsLeft;
    let others=0;
    for(const [kind,count] of going)if(kind!==id){lobby.bring.set(kind,count);others+=count;}
    lobby.bring.set(id,Math.min(n,limit-others));
  }
  // The bonus as two pictures with numbers: what you have, or what a friend adds.
  function paintBonus(others){
    loadOrbs(["exalted"]);
    const {pay,luck}=raidBonus(others || 1),words=bonusWords(others),strength=Math.round(100*bonusStrength(goingIn()));
    find("lobbyalone").title=words || "Every friend in your party adds this to your raids.";
    fillChanged("lobbyalone",'<span>'+(others?"Party bonus":"Each friend adds")+'</span><small>'+(!words?"":strength>=100?"Lasts the whole fight":strength+"% strength")+
      '</small><span class="uv-chips"><span><i class="uv-money" data-orb="exalted" aria-hidden="true"></i>+'+pay+'% Ex</span><span><img src="rank-coins/shop-standard.png" alt="">+'+luck+'% free packs</span></span>');
  }
  // What raid bonuses do for you now, and for how many more packs.
  function bonusWords(others){
    const {pay,luck}=raidBonus(others),tree=fightTree(),strength=lobby?Math.round(100*bonusStrength(goingIn())):100;
    if(!pay && !tree.length)return "";
    return (pay?"Raid bonus: +"+pay+"% Ex and a "+luck+"% chance of a free pack for each one you open"+(tree.length?", plus your passives":""):"Damage from your passives and jewels pays Ex too")+
      ". It lasts the whole fight. Your first "+BONUS_PACKS+" packs on each boss get all of it, and every pack after that a little less. "+
      (strength<100?"The packs you bring now get about "+strength+"%. ":"")+
      "The extra Ex stops at 10% of what the packs cost, or 15% for Mirror Packs. Jackpots and free packs come on top.";
  }
  function paintLobby(){
    const going=goingIn();
    let count=0,cards=0,owned=0;
    for(const input of find("lobbypacks").querySelectorAll("[data-bring]")){
      const {pack,sealed}=lobby.kinds.get(input.dataset.bring),n=going.get(input.dataset.bring);
      input.value=n;
      input.previousElementSibling.textContent=numbers(n)+" / "+numbers(sealed.length);
      input.style.setProperty("--at",100*n/sealed.length+"%");
      count+=n;cards+=n*(pack.items+1);owned+=sealed.length;
    }
    const ready=cardCacheReady(),go=find("lobbygo"),away=bossAway(),looking=!away && !dailyBoss;
    let aside=lobby.aside;
    const limit=away || looking?Infinity:dailyBoss.you.packsLeft;
    if(owned>limit)aside="Daily limit: you can throw "+plural(limit,"more pack")+" at "+dailyBoss.boss.short+" today. The rest stay sealed.";
    go.disabled=!ready || !count || looking;
    // A plain button, so nobody takes it for a fight.
    go.dataset.away=!!away;
    go.textContent=(away?"Open ":"Fight with ")+plural(count,"pack");
    const partyNote=paintParty(count,away || looking || !ready);
    find("lobbypay").textContent=away?"You can still open packs here. They do no damage and earn no Ex.":"";
    find("lobbyhow").hidden=!!away;
    find("lobbynote").textContent=ready?[dailyNews,looking?"Looking for the boss of the day…":away || partyNote || aside].filter(Boolean).join(" "):"The first price check must finish before you can open packs.";
    find("lobbycount").textContent=plural(count,"pack")+" · "+plural(cards,"card")+(count && !away && dailyBoss?.strikes===1?" · "+numbers(playerHealth(count,elementsOffered()?fightTree():[],baseLife(),mySockets().filter(Boolean)))+" life":"");
    const all=find("lobbyall"),full=count===Math.min(owned,limit);
    all.hidden=!lobby.kinds.size;all.textContent=full?"Clear":"Bring all";all.dataset.full=full;
    syncPartyPacks();
  }
  // The party panel, and the big button while you are in a party. Only real
  // players are shown. Returns what the button is waiting for.
  function paintParty(count,cant){
    const myName=dailyBoss?.profile?.name?raidName():"You",own=ownTag()+nameLink("",dailyBoss?.profile?.name?raidName()+" (you)":"You",true);
    // The whole row opens the profile. Its name is the button for the keyboard.
    const opens=name=>name==="Exile"?"":' data-profile="'+esc(name)+'" title="Show profile"';
    // Six seats, or four while somebody has an older version.
    const seats=readSeats(party?party.view.seats:dailyBoss?.seats),older=party && seats<readSeats(dailyBoss?.seats);
    find("lobbyseats").dataset.seats=seats;
    const seat=(name,level,you,note,mark="",host=false,chip="")=>'<li class="uv-lobby-seat"'+mark+(you?" data-you":"")+'>'+(host?'<i class="uv-seat-crown" title="Party leader"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18l1.500-11-6 4.500L12 4 7.500 11.500 1.500 7z"/></svg></i>':"")+
      chip+portrait(name,you?ownTag():levelTag(level))+'<b>'+nameLink(you?"":name,name,you)+'</b><small>'+note+'</small></li>';
    const emptySeats=n=>'<li class="uv-lobby-seat" data-empty><i aria-hidden="true"></i><b>Open seat</b></li>'.repeat(n);
    const go=find("lobbygo"),view=party?.view,me=partyMine();
    find("partyjoin").hidden=!!party || !raidOnline();
    find("partyroom").hidden=!party;
    find("partytitle").textContent=party?"Your party":"Team up";
    find("partymaybe").hidden=!!party;
    find("partycount").textContent=(view?view.members.length:1)+" / "+seats;find("partycount").title=older?"Somebody here has an older version of the app, which only knows parties of four.":"";
    find("partyopen").disabled=partyBusy;
    paintRooms();
    const skip=find("partyskip");
    skip.hidden=!view?.host;skip.style.visibility="hidden";
    find("partyword").textContent=partyWord;
    // Only your party is listed. The other players stay a number.
    const hurt=(view?.members || []).filter(m=>Number.isSafeInteger(m.damage)).sort((a,b)=>b.damage-a.damage);
    find("partytop").hidden=!hurt.length;
    fillChanged("lobbytop",hurt.map((m,i)=>'<li'+(m.you?" data-you":"")+opens(m.you?"":String(m.name).slice(0,20))+'><span>'+(i+1)+'</span><b>'+(m.you?own:levelTag(m.level)+nameLink(String(m.name).slice(0,20)))+'</b><span>'+numbers(m.damage)+'</span></li>').join(""));
    go.dataset.ready=false;
    if(!party){
      fillChanged("lobbyseats",seat(myName,0,true,count?plural(count,"pack"):"No packs yet",opens(""),false,classChip(myClass(),classLevelOf(myClass())))+emptySeats(seats-1));
      paintBonus(0);
      return "";
    }
    const loading=view.phase==="loading",packsOf=m=>m.you?count:m.packs;
    fillChanged("lobbyseats",view.members.map(m=>seat(m.you?myName:String(m.name).slice(0,20),m.level,m.you,
        m.host?(m.away?"Away":plural(packsOf(m),"pack")):m.away?"Away":m.ready?"✓ "+plural(packsOf(m),"pack"):'<span title="Brings '+plural(packsOf(m),"pack")+'">Not ready</span>',
        opens(m.you?"":String(m.name).slice(0,20))+(m.ready || m.host?" data-ready":"")+(m.away?" data-away":""),m.host,m.you?classChip(myClass(),classLevelOf(myClass())):classChip(m.role,m.classLevel))).join("")+
      emptySeats(seats-view.members.length));
    const others=view.members.length-1;
    paintBonus(others);
    // While he can't be fought, the packs can still be opened alone.
    if(go.dataset.away==="true")return "";
    const friends=view.members.filter(m=>!m.you),slow=friends.filter(m=>!m.ready);
    go.dataset.ready=!view.host && me.ready;
    if(view.host){
      go.textContent=loading?"Starting…":"Start with "+plural(count,"pack");
      go.disabled=cant || !count || loading || partyBusy || !!slow.length;
      // Someone who never gets ready can't hold up the rest.
      if(slow.length && !loading && !cant && count){skip.style.visibility="";skip.disabled=partyBusy;skip.textContent=slow.length>1?"Start without them":"Start without "+String(slow[0].name).slice(0,20);}
      return slow.length?"Waiting for "+slow.map(m=>String(m.name).slice(0,20)).join(", ")+" to be ready.":
        friends.length?"Everyone is ready. All packs open at the same moment.":"Waiting for others to join. You can also start alone.";
    }
    go.textContent=loading?"Starting…":me.ready?"Ready ✓":"Ready with "+plural(count,"pack");
    go.disabled=cant || !count || loading;
    return me.ready?"Your packs open when the leader starts. Click again if you’re not ready.":"The leader starts once everyone is ready.";
  }
  // The boss waits behind the panel on the same 3D stage as the fight.
  async function lobbyStage(mine){
    const host=find("lobbyboss"),shown=dailyBoss;
    raidPicture(host.querySelector(".uv-raid-face"),lobbyBoss().boss);
    // Ask who it is before the large model of the wrong boss is loaded.
    if(!dailyBoss && raidOnline()){await Promise.race([visitBoss(),pause(2500)]);if(lobby!==mine)return;}
    const {boss}=lobbyBoss();
    if(!shown)raidPicture(host.querySelector(".uv-raid-face"),boss);
    mine.shown=boss.id;
    if(effectsOff())return;
    try{
      await raidScripts(boss.id);
      if(lobby!==mine)return;
      const scene=await window.SSERaid.open(host,boss.id);
      if(mine.shown!==boss.id){scene.close();return;}
      // Drawing him without a graphics card is too slow to leave running.
      if(lobby!==mine || scene.slow){scene.close();return;}
      mine.scene=scene;
      const now=lobbyBoss();
      scene.resize();scene.face(boss.id,true);scene.health(now.left/now.boss.health);
      host.setAttribute("data-live","");
      let last=null,quick=false,shown=0;
      const next=()=>{if(lobby===mine)mine.frame=requestAnimationFrame(draw);};
      const draw=at=>{
        if(lobby!==mine)return;
        // He sleeps while nobody can see him.
        if(cardHidden()){last=null;mine.frame=0;return;}
        if(scene.lost){last=null;return next();}
        const dt=last===null?0:(at-last)/1000;
        // 60 pictures a second are plenty while waiting. A fast screen asks far
        // more often, so there the turns in between are skipped.
        if(last!==null && dt<.0145){quick ||= dt<.009;return next();}
        last=at;shown=Math.min(1,shown+Math.min(.04,dt)/.95);
        scene.resize();scene.appear(shown);scene.frame(Math.min(.04,dt));
        if(quick)setTimeout(next,8);else next();
      };
      next();
      onCardVisibility(()=>{if(!cardHidden() && !mine.frame)next();},{signal:mine.events.signal});
    }catch(error){console.warn("The lobby shows a still picture",error);}
  }
  // The graphics driver prepares each kind of print the first time it is drawn,
  // which would stall the fountain. Draw one of each while the question is on
  // screen, too faint to see. Once per session is enough.
  let pourWarm=false;
  function warmPour(){
    if(pourWarm || effectsOff())return;
    pourWarm=true;
    const layer=find("pourwarm"),kinds=[],seen=new Set();
    for(const item of [...[...currencies.values()].slice(0,2),...[...pool.values()].slice(0,2)])
      for(let rank=0;rank<(item.bonus?1:3);rank++){
        const key=item.id+"/"+faceRank(item,rank);
        if(!seen.has(key)){seen.add(key);kinds.push(card(item,rank,false,""));}
      }
    kinds.push(cardBack(true),cardBack());
    layer.innerHTML=[105,300].map(width=>kinds.map((html,i)=>'<span class="uv-pour-star" data-drawn style="--star:'+width+'px;opacity:.004;transform:translate('+
      i*9+'px,0) rotate('+(.2+i*.31).toFixed(2)+'rad)">'+html+'</span>').join("")).join("");
    applyPrints(layer);
    setTimeout(()=>effects.ready(["riser","boom","tear","flick","place"]),60);
    setTimeout(()=>{layer.innerHTML="";},2500);
  }
  // Results of a raid: one tile per print, dearest first. Big hits are the
  // loudest drops and every foil. With only a few, a row of the next best follows.
  const HAUL_TILES=60,HAUL_FEW=8,HAUL_ROW=8;
  function haulPrints(pulls){
    const prints=new Map();
    for(const pull of pulls){
      const key=pull.item.id+"/"+pull.rank,same=prints.get(key);
      if(same)same.push(pull);
      else prints.set(key,[pull]);
    }
    const all=[...prints.values()],big=([p])=>highDrop(p.cue) || p.rank>0;
    const hits=all.filter(big),rest=all.filter(copies=>!big(copies));
    const shown=hits.slice(0,HAUL_TILES);
    const count=list=>list.reduce((n,copies)=>n+copies.length,0),top=all.slice(0,5);
    return {top,hits:shown,hidden:hits.length-shown.length,won:count(hits),topWon:count(top.filter(big)),
      rest:shown.length<HAUL_FEW?rest.slice(0,HAUL_ROW):[]};
  }
  // The other players in a raid. The server says what their whole raid did, because only some of their cards are sent.
  function raidParty(list){
    const rates=currencyRates();
    return list.slice(0,PARTY_SEATS-1).map(({name,level,role,classLevel:inClass,packs:theirs,damage,kinds,tree,counts,crits,foe,best})=>{
      const opened=[],pulls=[];
      for(const {product:id,cards} of theirs || []){
        const product=packs.find(p=>p.id===id);
        if(!product || !Array.isArray(cards))continue;
        const pack={product,cards:[],hits:[],opened:{raid:0}};
        for(const card of cards.slice(0,product.items+1)){
          const item=collectible(card.item);
          if(!item)continue;
          const rank=faceRank(item,savedFinish(card));
          const hit={damage:card.dealt ?? cardHit(card,product),crit:card.crit};
          pack.cards.push(card);pack.hits.push(hit);pack.opened.raid+=hit.damage;
          pulls.push({card,item,rank,worth:printValue(item,savedFinish(card),rates) ?? 0,cue:pullCue(item,rank),origin:{pack,index:pack.cards.length-1}});
        }
        pack.opened.raidPay=raidPay(pack.opened.raid);
        opened.push(pack);
      }
      pulls.sort((a,b)=>b.worth-a.worth || b.rank-a.rank);
      const score=raidScore(opened,pulls),sum=key=>score.kinds.reduce((n,k)=>n+k[key],0);
      // Only some of their cards come along. The dearest one of all, and its
      // value, is what they see themself.
      const [print,rank,worth]=Array.isArray(best)?best:[],dearest=print && collectible(print);
      if(dearest && Number.isFinite(worth) && worth>0)score.best={item:dearest,rank:faceRank(dearest,wholeAmount(rank) && rank<finishes.length?rank:0),worth};
      if(wholeAmount(damage) && Array.isArray(kinds))score.kinds=kinds.flatMap(([id,packCount,cardCount,dealt,bare=dealt])=>{
        const product=packs.find(p=>p.id===id);
        return product && [packCount,cardCount,dealt].every(wholeAmount)?[{product,packs:packCount,cards:cardCount,damage:dealt,pay:raidPay(wholeAmount(bare)?bare:dealt)}]:[];
      }).sort((a,b)=>b.damage-a.damage);
      return {name:String(name || "Exile").slice(0,20),level,role,classLevel:inClass,foe,pulls,tree,counts,cards:sum("cards"),packs:sum("packs"),damage:wholeAmount(damage)?damage:sum("damage"),pay:sum("pay"),...score,crits};
    });
  }
  // One player's part in a raid: what each kind of pack did, and the
  // dearest pull. The pulls come dearest first.
  function raidScore(packs,pulls){
    const kinds=new Map();
    for(const {product,opened,cards} of packs){
      const kind=kinds.get(product.id) || {product,packs:0,cards:0,damage:0,pay:0};
      kinds.set(product.id,kind);
      kind.packs++;kind.cards+=cards.length;kind.damage+=opened.raid;kind.pay+=opened.raidPay;
    }
    return {kinds:[...kinds.values()].sort((a,b)=>b.damage-a.damage),best:pulls[0],crits:packs.reduce((n,p)=>n+(p.hits?.filter(h=>h.crit).length || 0),0)};
  }
  // With `live` the packs go into the party's fight. Says whether they opened.
  async function raidPacks(sealed,live=null){
    const fighting=!!dailyBoss && !bossAway();
    if(!lobby || packRun || opening || exchange || view || shop || activeGame()!=="poe2" || live && !fighting)return false;
    const note=find("lobbynote");
    const before=inventory(collectionReceipts());
    let packs;
    if(fighting)sealed=sealed.slice(0,dailyBoss.you.packsLeft);
    try {packs=collectPacks(sealed,fighting);}
    catch(error){
      note.textContent=saveWarning(error)+" Every pack is still sealed.";
      return false;
    }
    if(!packs){
      refresh(true);
      fillLobby();
      note.textContent="Your stash changed. Try again.";
      return false;
    }
    const seen=new Map(),pulls=[];
    for(const pack of packs)for(const [index,card] of pack.cards.entries()){
      const item=collectible(cardId(card.item)),rank=faceRank(item,savedFinish(card)),bit=1<<savedFinish(card);
      const prior=seen.get(card.item) ?? before.counts.get(card.item)?.versions ?? 0;
      seen.set(card.item,prior|bit);
      pulls.push({card,item,rank,worth:card.worth ?? 0,fresh:!(prior&bit),cue:pullCue(item,rank),origin:{pack,index}});
    }
    const cards=pulls.map(p=>p.card);
    pulls.sort((a,b)=>b.worth-a.worth || b.rank-a.rank || Number(b.fresh)-Number(a.fresh));
    // The five dearest prints lead the results, whatever they are.
    const prints=haulPrints(pulls),{top,hidden,won,topWon}=prints;
    const [hits,rest]=[prints.hits,prints.rest].map(list=>list.filter(copies=>!top.includes(copies)));
    const tiles=[...top,...hits,...rest];
    // A print is new when any of its copies is.
    const best=tiles.map(copies=>copies[0]);
    closeLobby(true);
    hideHint();surface?.clear();
    const run=packRun={phase:"pouring",product:packs[0].product,index:-1,cards:best.map(p=>p.card),fresh:tiles.map(copies=>copies.some(p=>p.fresh)),
      origins:best.map(p=>p.origin),haul:{packs:packs.length,cards,fresh:pulls.filter(p=>p.fresh).length,
        copies:tiles.map(copies=>copies.map(p=>p.card)),top:top.length,hits:hits.length,hidden,won,topWon}};
    if(fighting){
      const sum=key=>packs.reduce((n,p)=>n+p.opened[key],0);
      run.raiding=true;
      run.haul.score=raidScore(packs,pulls);
      run.raid={damage:sum("raid"),pay:sum("raidPay"),opened:packs.reduce((all,p)=>({...all,[p.product.id]:(all[p.product.id] || 0)+1}),{}),allies:[],length:fightLength(pulls),
        tree:fightTree(),jewels:mySockets().filter(Boolean),day:dailyBoss.day,counting:countingPacks(packs)};
    }
    const scene=find("pack");
    find("main").hidden=true;
    dialog.classList.add("uv-showing");
    scene.dataset.step="pouring";
    scene.dataset.pack=packsById(packs);
    scene.hidden=false;
    scene.innerHTML=`<div class="uv-pack-bar">
        <button type="button" class="uv-back" data-v-packexit>Raid Boss</button>
        <span class="uv-label">${plural(packs.length,"pack")} · ${plural(cards.length,"card")}</span>
        ${packAudio("Skip ›")}
      </div>
      <div class="uv-pack-body" data-v-packbody></div>`;
    find("packexit").onclick=leavePack;
    find("skipcards").onclick=()=>packSummary(run);
    run.alerts=packAlerts(run);
    run.alerts.prime();
    refresh(true);
    paintPackCount();
    if(fighting){
      const skip=find("skipcards");
      skip.hidden=true;
      // One loading screen, from here until the boss appears.
      find("packbody").innerHTML='<div class="uv-raid-wait" data-v-raidsoon><strong>'+esc(dailyBoss.boss.name)+'</strong><i></i><p role="status">'+(live?"Waiting for your party…":"Joining the raid…")+'</p></div>';
      await joinBoss(run.raid,live);
      // Full bars add to what your packs did.
      if(run.raid.kindDamage)for(const kind of run.haul.score.kinds)kind.damage=run.raid.kindDamage.get(kind.product.id) ?? kind.damage;
      if(packRun!==run || run.phase==="summary")return true;
      skip.hidden=false;
      // Nothing to fight when somebody else beat him a moment earlier.
      if(run.raid.to<=run.raid.from){packSummary(run);return true;}
    }
    if(effectsOff()){packSummary(run);return true;}
    find("skipcards").focus({preventScroll:true});
    const finish=()=>{
      if(packRun!==run || run.phase==="summary")return;
      // Every alert has already played. The summary stays quiet.
      run.index=run.cards.length-1;
      packSummary(run);
    };
    // The packs are already open and saved, so a failed show skips to the results.
    const flatPour=()=>{
      try{
        find("packbody").innerHTML=`<div class="uv-pour" data-v-pour aria-hidden="true"><canvas></canvas><canvas></canvas>
          <div class="uv-pour-count"><b data-v-pourcount>0</b><span data-v-pourworth></span></div>
          <div class="uv-pour-cards" data-v-pourcards></div><canvas></canvas>
          <div class="uv-pour-cards" data-v-pourstars></div>
        </div>`;
        run.pour=pourLoot(find("pour"),pulls,packs,run.alerts,finish);
      }catch(error){console.error(error);finish();}
    };
    // Without a boss, or when the raid can't be shown: the same cards pour onto the table,
    // or down the flat fountain without 3D graphics.
    const pour=()=>{
      run.raiding=false;
      Promise.race([pourReady(packs.map(p=>p.product)),new Promise(ok=>setTimeout(ok,3000))]).then(blank=>{
        if(packRun!==run || run.phase==="summary")return;
        if(!blank || !window.SSETable.ready)return flatPour();
        try{
          find("packbody").innerHTML=`<div class="uv-pour" data-v-pour aria-hidden="true">
            <div class="uv-pour-count"><b data-v-pourcount>0</b><span data-v-pourworth></span></div>
            <div class="uv-pour-cards" data-v-pourstars></div>
          </div>`;
          run.pour=pourTable(find("pour"),pulls,packs,run.alerts,finish,blank);
        }catch(error){console.error(error);run.pour?.stop();flatPour();}
      });
    };
    if(!fighting){pour();return true;}
    // Without 3D graphics, or if they take too long, the loot fountain plays.
    const late=new Promise((_,fail)=>setTimeout(()=>fail(Error("The raid took too long to load")),15000));
    Promise.race([raidScripts().then(()=>raidFight(run,pulls,packs,finish)),late]).catch(error=>{
      if(packRun!==run || run.phase==="summary")return;
      console.warn(error);
      run.pour?.stop();
      pour();
    });
    return true;
  }
  // Tint the stage with the most common pack being opened.
  function packsById(packs){
    const tally=new Map();
    for(const {product} of packs)tally.set(product.id,(tally.get(product.id)||0)+1);
    return [...tally].sort((a,b)=>b[1]-a[1])[0][0];
  }

  // The loot fountain. Wind up, burst, pour, then hold on each big pull with
  // the best one last. Wrappers, light and sparks are drawn on canvases below
  // and above the cards.
  const POUR_CARDS=220,BACKS=26,POUR_HITS=6;
  function pourPlan(pulls,limit=POUR_CARDS,most=POUR_HITS){
    const hits=pulls.filter(p=>highDrop(p.cue) || p.rank>=2).slice(0,most).reverse();
    if(!hits.length)hits.push(pulls[0]);
    const chosen=new Set(hits),rest=pulls.filter(p=>!chosen.has(p));
    // A huge haul pours an even sample. The counter still covers every card.
    const shown=rest.filter((_,i)=>rest.length<=limit || i*limit%rest.length<limit);
    const rand=seeded(rest.length+7919);
    for(let i=shown.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1));
      [shown[i],shown[j]]=[shown[j],shown[i]];
    }
    const windup=1.3,hold=.62,gap=1.04;
    const flow=Math.max(1.5+shown.length/72,.5+(hits.length-1)*gap);
    // Space the smaller hits through the pour and leave a breath before the last.
    const times=hits.map((_,i)=>i===hits.length-1?windup+flow+.42:windup+.5+(flow-.5)*i/Math.max(1,hits.length-1));
    return {hits,shown,windup,hold,flow,times,end:times.at(-1)+.34+1.5+.75};
  }
  // Everything the 3D pour needs: the stage, each kind of wrapper and the
  // blank prints. Resolves to the blank painter, or nothing without 3D.
  let blankPrints;
  async function pourReady(products){
    if(!await warmTable(true))return;
    try{
      for(const product of new Set(products))await tableSkin(product);
      blankPrints??=loadPoe2Script("rank-coins/raid-art.js").then(async()=>{
        const {image,width,height,columns,names}=window.SSERaidArt.blanks,img=new Image();
        img.src=image;await img.decode();
        return (g,w,h)=>name=>{
          const n=Math.max(0,names.indexOf(name));
          g.drawImage(img,n%columns*width,Math.floor(n/columns)*height,width,height,0,0,w,h);
        };
      }).catch(error=>{blankPrints=null;throw error;});
      return await blankPrints;
    }catch(error){console.warn(error);}
  }
  // The counter over the pour. Only the text changes, never the elements.
  function pourCounter({hits,shown},pulls){
    const total=pulls.length,hitWorth=hits.reduce((n,p)=>n+p.worth,0),worth=pulls.reduce((n,p)=>n+p.worth,0)-hitWorth;
    const parts=node=>{const list=[],walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);while(walk.nextNode())list.push(walk.currentNode);return list;};
    const countText=parts(find("pourcount"))[0],worthNode=find("pourworth"),draft=document.createElement("span");
    let painted=-1,paintedAt=0,worthText=[],unit;
    return (clock,poured,shownHits,wonWorth,force)=>{
      const share=shown.length?poured/shown.length:1;
      const cards=Math.round(share*(total-hits.length))+shownHits;
      if(cards===painted && !force)return;
      if(!force && clock-paintedAt<.07)return;
      painted=cards;paintedAt=clock;
      countText.data=cards.toLocaleString("en-US")+" / "+total.toLocaleString("en-US");
      const sum=worth*share+wonWorth;
      worthNode.style.opacity=sum>0?1:0;
      // Lay out the money line before the burst, while nothing is moving.
      draft.innerHTML=worthMoney(sum || worth*.13 || hitWorth);
      const next=parts(draft),icon=draft.querySelector("img")?.getAttribute("src");
      if(icon!==unit || next.length!==worthText.length){
        // Exalted turning into Divine is the only time the icon changes.
        unit=icon;
        worthNode.replaceChildren(...draft.childNodes);
        worthText=parts(worthNode);
      }else next.forEach((text,i)=>{if(worthText[i].data!==text.data)worthText[i].data=text.data;});
    };
  }
  // The packs tearing and the cards flowing out. "side" runs from -1 to 1.
  function pourChatter(){
    let nextFlick=0,nextThud=0;
    return (kind,side,clock)=>{
      const pan=Math.max(-.7,Math.min(.7,side*.75));
      if(kind==="flick"){
        if(clock<nextFlick)return;
        nextFlick=clock+.042+.03*Math.random();
        effects.play("flick",{gain:.3+.25*Math.random(),rate:.8+.5*Math.random(),pan});
      }else{
        if(clock<nextThud)return;
        nextThud=clock+.05+.04*Math.random();
        effects.play("place",{gain:.25+.2*Math.random(),rate:.75+.4*Math.random(),pan});
      }
    };
  }
  // How large a stage is. Measuring it in the middle of a picture makes the
  // page lay everything out again, so this only looks when it has changed.
  function stageSize(host,signal){
    const size={w:host.clientWidth,h:host.clientHeight,changed:true};
    const watcher=new ResizeObserver(()=>{size.w=host.clientWidth;size.h=host.clientHeight;size.changed=true;});
    watcher.observe(host);
    signal.addEventListener("abort",()=>watcher.disconnect());
    return size;
  }
  // The backup show on the 3D table: a pile of real wrappers strains and bursts, and
  // every card tumbles out into one heap. The big pulls are the app's own
  // prints in front of it, then drop into the heap with the rest.
  function pourTable(host,pulls,packs,alerts,done,blankFor){
    const plan=pourPlan(pulls),{hits,shown,windup,flow,times}=plan,rand=seeded(pulls.length*31+packs.length);
    const events=new AbortController(),scene=window.SSETable.pour(host),stage=find("pourstars");
    let frameId=0,last=null,begun,ready=false,clock=0,freeze=0,stopped=false,struck=false,poured=0,shownHits=0,wonWorth=0,hush=0;
    const tally=pourCounter(plan,pulls),count=force=>tally(clock,poured,shownHits,wonWorth,force);
    const sound=pourChatter(),chatter=(kind,side)=>{if(clock>=hush)sound(kind,side,clock);};
    alerts.ready(hits.map(pull=>pull.cue));

    // --- sealed packs: every type, then the pile fills in proportion
    const ids=[...new Set(packs.map(p=>p.product.id))],wanted=Math.min(18,packs.length);
    while(ids.length<wanted)ids.push(packs[Math.floor(ids.length*packs.length/wanted)].product.id);
    scene.build(ids.slice(0,18).map((id,i)=>[i*.618%1,id]).sort((a,b)=>a[0]-b[0]).map(([,id])=>id));
    scene.onLand(side=>chatter("place",side));
    scene.landed=side=>chatter("place",side);

    // --- the prints. Each different card is drawn once, in pouring order.
    const faceKey=p=>p.item.id+"/"+p.rank,foilOf=p=>p.item.bonus?0:p.rank===1?.75:p.rank?1:0;
    const sheets=new Map([...new Set([...shown,...hits].map(faceKey))].slice(0,scene.room).map((key,i)=>[key,i]));
    const prints=[...new Map([...shown,...hits].map(p=>[faceKey(p),p]))].filter(([key])=>sheets.has(key));
    const inked=new Set(),wet=[],plain=[];
    let nextPrint=0;
    async function ink(){
      while(!stopped && nextPrint<prints.length){
        const [key,{item,rank}]=prints[nextPrint++];
        try{
          const img=await printPicture(item);
          if(img)wet.push(()=>{scene.print(sheets.get(key),(g,w,h)=>drawPrint(g,w,h,blankFor(g,w,h),item,rank,img));img.close?.();inked.add(key);});
        }catch{/* This card shows its back. */}
      }
    }
    for(let i=0;i<6;i++)void ink();
    function dry(budget){
      const start=performance.now();
      while(wet.length && performance.now()-start<budget){
        try{wet.shift()();}catch(error){console.warn(error);}
      }
      for(let i=plain.length-1;i>=0;i--)if(inked.has(plain[i].key)){
        const {card,key}=plain[i];
        scene.reface(card,sheets.get(key)+2);plain.splice(i,1);
      }
    }
    const queue=shown.slice(),opening=Math.ceil(shown.length*.13);
    const backOf=pull=>pull.origin.pack.product===jesterPack?1:0;
    function emit(){
      poured++;
      // Prefer a card whose print is dry. The rest turn up a moment later.
      const near=queue.slice(0,24).findIndex(p=>inked.has(faceKey(p))),[pull]=queue.splice(Math.max(0,near),1);
      if(!pull)return;
      const key=faceKey(pull),back=backOf(pull),card=scene.emit(inked.has(key)?sheets.get(key)+2:back,back,foilOf(pull));
      if(card && !inked.has(key) && sheets.has(key))plain.push({card,key});
      chatter("flick",0);
    }

    // --- the big pulls
    const size=stageSize(host,events.signal),W=()=>size.w,H=()=>size.h,bigH=H()*.5;
    const wrapCard=html=>'<span class="uv-pour-star" data-drawn>'+html+'</span>';
    const stars=hits.map((pull,i)=>({pull,at:times[i],final:i===hits.length-1,
      colour:burstColours(pull.item,pull.rank,burstStrength(pull.item,pull.rank) || .38)[0],struck:false,done:false}));
    stage.style.setProperty("--star",bigH*2/3+"px");
    stage.innerHTML=stars.map(({pull:p})=>wrapCard(card(p.item,p.rank,false,""))).join("")+wrapCard(cardBack())+
      stars.map(({pull:p,colour})=>'<div class="uv-pour-hit" style="--hit:'+colour+'"><strong>'+esc(p.item.name)+'</strong><span>'+
        esc(faceName(p.item,p.rank))+(p.worth>0?" · "+worthMoney(p.worth):"")+'</span></div>').join("");
    stars.forEach((star,i)=>{star.node=stage.children[i];star.caption=stage.children[stars.length+1+i];});
    const bigBack=stage.children[stars.length],posed=[...stage.children].slice(0,stars.length+1);
    function pose(node,x,y,scale,yaw,roll=0,nod=0){
      node.style.opacity=1;
      node.style.transform="translate("+x.toFixed(1)+"px,"+y.toFixed(1)+"px) translate(-50%,-50%) perspective(1500px) rotateX("+nod.toFixed(4)+"rad) rotateY("+
        yaw.toFixed(4)+"rad) rotate("+roll.toFixed(4)+"rad) scale("+scale.toFixed(4)+")";
    }
    // Draw each big print once, too faint to see, before the show needs it.
    for(const node of posed){pose(node,W()/2,H()*.42,1,0);node.style.opacity=.004;}
    applyPrints(host);
    function showStar(star){
      const t=clock-star.at,rise=.34,hold=star.final?1.5:plan.hold;
      if(t<0 || star.done)return;
      const cx=W()/2,slotY=H()*.42;
      if(!star.struck && t<rise){
        // Climb out of the fountain with a fast flip that slows to face the player.
        const [mx,my]=scene.mouth(),ease=1-(1-t/rise)**3,yaw=(1-ease)*tau*1.75,front=Math.cos(yaw)>0;
        star.node.style.opacity=bigBack.style.opacity=0;
        pose(front?star.node:bigBack,mx+(cx-mx)*ease,my+(slotY-my)*ease,.3+.7*ease,front?yaw:yaw+Math.PI,0,(1-ease)*.5);
        return;
      }
      if(!star.struck){
        star.struck=true;freeze=.075;bigBack.style.opacity=0;hush=clock+hold;
        shownHits++;wonWorth+=star.pull.worth;count(true);
        if(star.pull.cue)alerts.cue(star.pull.cue.key);
        jolt(host);
        scene.star(cx,slotY,star.colour,star.final);
        star.caption.animate([{opacity:0,transform:"translate(-50%,14px) scale(.94)"},{opacity:1,transform:"translate(-50%,0)"}],
          {duration:200,easing:"ease-out",fill:"forwards"});
      }
      const held=t-rise,drift=slotY+Math.sin(held*2.6)*H()*.006,roll=Math.sin(held*1.7)*.012;
      if(held>hold){
        star.done=true;star.node.style.opacity=0;scene.starOff();
        star.caption.animate([{opacity:1,transform:"translate(-50%,0)"},{opacity:0,transform:"translate(-50%,-6px)"}],{duration:120,fill:"forwards"});
        const key=faceKey(star.pull),back=backOf(star.pull);
        scene.toss(inked.has(key)?sheets.get(key)+2:back,back,foilOf(star.pull),cx,drift,bigH,roll);
        return;
      }
      // Overshoot, settle, then sway while it is on show.
      pose(star.node,cx,drift,1+Math.exp(-held*9)*Math.cos(held*21)*.13,Math.sin(held*2.1)*.17*Math.min(1,held*3),roll,Math.sin(held*1.6+.8)*.05*Math.min(1,held*3));
    }

    function burst(){
      struck=true;freeze=.08;
      effects.play("boom",{group:"pour"});
      for(let i=0;i<3;i++)effects.play("tear",{group:"pour",delay:i*.035,gain:.75,rate:.8+.17*i+.05*Math.random(),pan:[-.45,.45,0][i]});
      jolt(host);
      scene.burst();
      for(let i=0;i<opening;i++)emit();
    }
    function step(dt){
      if(!struck)return;
      // Feed the jet in uneven gulps, one for each group of packs.
      const u=clamp01((clock-windup)/flow),gulp=u+.018*Math.sin(u*tau*7)*(u<1);
      const due=Math.min(shown.length,Math.ceil(shown.length*Math.min(1,.13+.87*gulp)));
      while(poured<due)emit();
      if(u<1 && rand()<dt*90)scene.spout(3);
      scene.jet((1-smooth(windup+flow-.25,windup+flow+.5,clock))*(.86+.14*Math.sin(clock*31)*Math.sin(clock*19)));
    }
    function frame(now){
      try{advance(now);}
      catch(error){console.error(error);stop();done();}
    }
    function advance(now){
      if(stopped)return;
      if(!host.isConnected)return stop();
      if(scene.lost){stop();return done();}
      if(cardHidden()){last=null;return;}
      if(!ready){
        // Let the first prints and the foil finish before anything moves.
        begun??=now;
        dry(12);
        const waiting=inked.size<Math.min(prints.length,opening) || stage.querySelector('.uv-card:not([data-print="standard"],.uv-printed)');
        scene.resize();scene.frame(0);
        if(now-begun<900 && (now-begun<250 || waiting)){frameId=requestAnimationFrame(frame);return;}
        ready=true;
        for(const node of posed)node.style.opacity=0;
        effects.play("riser",{group:"pour"});
      }
      let dt=last===null?0:Math.min(.04,(now-last)/1000);
      last=now;
      if(freeze>0){
        // Hold the picture for a moment on each hit.
        freeze-=dt;dt=0;
      }
      clock+=dt;
      if(size.changed){size.changed=false;scene.resize();}
      if(!struck){
        if(clock>=windup)burst();
        else scene.windup(clock,windup);
      }
      // The rest of the loot slows down around the best pull.
      const star=stars.at(-1),slow=star.struck && !star.done?.35:1;
      dry(3.5);
      if(dt)step(dt*slow);
      count();
      for(const s of stars)showStar(s);
      scene.frame(dt,slow);
      if(clock>=plan.end && !scene.airborne || clock>=plan.end+.8)return finish();
      frameId=requestAnimationFrame(frame);
    }
    function stop(){
      if(stopped)return;
      stopped=true;
      cancelAnimationFrame(frameId);events.abort();
      scene.close();effects.hush("pour");
      restTable();
    }
    function finish(){count(true);stop();done();}
    onCardVisibility(()=>{
      if(cardHidden() || stopped)return;
      cancelAnimationFrame(frameId);last=null;frameId=requestAnimationFrame(frame);
    },{signal:events.signal});
    count(true);
    frameId=requestAnimationFrame(frame);
    return {stop,get clock(){return clock;},get airborne(){return scene.airborne;},plan};
  }
  // --- the raid. The cards fly at the boss instead of pouring out. The
  // packs, damage and loot are already saved; this only shows them.
  const RAID_CARDS=120,RAID_HITS=4;
  // Seconds the throwing takes, slow enough to read each hit. Cards that set off
  // a passive get a moment more. A party fights as long as its longest player.
  const CARD_GAP=.11,STAR_TIME=1.9,EFFECT_TIME=.14;
  // Her attacks: how long she winds up at least, and how long a down can be seen
  // at least. It never stops your cards: they only hit without passives.
  const WARN_TIME=.5,DOWN_LEAST=1.2;
  const throwLength=(count,stars,effects=0)=>2.6+(count-stars)*CARD_GAP+stars*STAR_TIME+effects*EFFECT_TIME;
  function fightLength(pulls){
    const {hits,shown}=pourPlan(pulls,RAID_CARDS,RAID_HITS);
    return throwLength(hits.length+shown.length,hits.length,shown.filter(pull=>loud(pull)).length);
  }
  // A card whose own roll came in: a critical hit or a double one.
  const ownHit=pull=>pull.origin.pack.hits?.[pull.origin.index];
  const loud=pull=>!!(ownHit(pull)?.crit || ownHit(pull)?.twice);
  // Seconds from the first hit to the last at the speed DPS is counted in. The
  // server keeps the leaderboard to this rule, so it must stay as it is even
  // though the fight is shown slower.
  function hitLength(pulls){
    const {hits,shown}=pourPlan(pulls,RAID_CARDS,RAID_HITS);
    return .95+(hits.length+shown.length)*.021+hits.length*1.15;
  }
  // What one shown card did, whether it was a critical hit, and its element.
  const hitOf=t=>{
    const {pack,index}=t.pull.origin,hit=pack.hits?.[index];
    t.crit=!!hit?.crit;t.element=hit?.element || "";t.cast=hit?.cast?hit.element:"";t.also=hit?.also || [];
    return hit?.damage ?? cardHit(t.pull.card,pack.product);
  };
  // The passives a card sets off when it lands, by the name of their rule.
  function effectsOf(pull){
    const {pack,index}=pull.origin,hit=pack.hits?.[index],{rule,effects}=pack,on=[];
    if(!hit)return on;
    if(!rule)return on;
    const level=raidLevel(savedFinish(pull.card),pack.product.id,cardLevel(pull.card));
    if(hit.crit){on.push("crit","mixed");if(rule.times>2)on.push("multi");if(rule.lucky)on.push("lucky");}
    if(rule.sure && level===3)on.push("sure");
    if(hit.twice){on.push("twice");if(rule.triple)on.push("triple");}
    if(hit.crit)on.push("golden");
    if(hit.element)on.push(hit.element);
    if(hit.also)on.push(...hit.also);
    if(hit.crit && rule.savage)on.push("savage");
    if(level===2 && rule.holo)on.push("holo");
    if(level===3 && rule.big)on.push("big");
    if(rule.opener && !index)on.push("opener");
    if(rule.finisher && index===pack.hits.length-1)on.push("finisher");
    if(rule.chain && index && pack.hits[index-1].crit)on.push("chain");
    on.push("pure","rainbow","small","prism");
    if(rule.fury && index)on.push("fury");
    if(rule.swift && index<3)on.push("swift");
    if(rule.heavy && index>=pack.hits.length-3)on.push("heavy");
    if(rule.ramp && index>=rule.ramp)on.push("ramp");
    if(rule.swarm)on.push("swarm");
    if(effects.moon)on.push("moon");
    if(effects.echo)on.push("echo");
    if(effects.shock && (level!==3 || pack.cards.filter(c=>raidLevel(savedFinish(c),pack.product.id,cardLevel(c))===3).length>1))on.push("shock");
    return on;
  }
  // The passives that can do something in this raid, for the row under the
  // fight. Combined Arms belongs to every pack.
  function raidPassives({tree=[],jewels=[],opened={},allies}){
    const kinds=Object.keys(opened),mixed=kinds.length>=3,packs=Object.values(opened).reduce((a,b)=>a+b,0);
    const works=key=>key==="pure"?kinds.length===1:key==="rainbow"?kinds.length>3:key==="small"?packs<=5:key!=="bounty" && key!=="prospect";
    // The special stats of your jewels come first. The same one works once.
    const special=[...new Set(jewels.flatMap(j=>Object.keys(j.stats)).filter(key=>JEWEL_POWERS[key] && works(key)))]
      .map(key=>({node:{id:"jewel-"+key,name:JEWEL_POWERS[key][0],text:JEWEL_POWERS[key][1],gem:jewels.find(j=>j.stats[key]).kind,[key]:1}}));
    return [...CLASS_NODES.filter(node=>tree.includes(node.id)).map(node=>({node})),...special,...Object.keys(RAID_TREES).flatMap(kind=>takenIn(kind,tree).filter(node=>node.element?true:node.mixed?mixed:opened[kind] && !(node.swarm && opened[kind]<10) && !(node.each && !allies.length)).map(node=>({kind,node}))).filter(({node},i,all)=>all.findIndex(row=>row.node.id===node.id)===i),
      // Of the general ones, those you can see do something.
      ...generalIn(tree).filter(node=>node.needs || ["crit","twice","holo","big","savage","opener","pay","luck","echo","jackpot","critEx","dice"].some(key=>node[key]) || node.each && allies.length).map(node=>({node}))];
  }
  // The throws in the order the server counted, each with its moment in the fight
  // and what full bars made of it. Of a huge raid only an even sample is shown.
  function orderedThrows(pulls,{order:sent,bars,foe}){
    if(!sent?.stars)return null;
    const places=new Map(sent.boxes.map((box,p)=>[box,p])),at=new Map(),packs=[];
    for(const pull of pulls){
      const {pack,index}=pull.origin,p=places.get(pack.opened);
      if(p===undefined)return null;
      packs[p]=pack;at.set(p*64+index,pull);
    }
    if(packs.length!==sent.boxes.length || at.size!==packs.reduce((n,p)=>n+(p?.cards.length || 0),0))return null;
    const order=fightOrder(packs.map(p=>p.cards.length),sent.stars);
    // While you are down your cards do plain damage.
    const waits=(foe?.you.downs || []).filter(d=>d.by===undefined).map(d=>[d.at,d.until]);
    const stirred=[...(bars?.effects || []),...(foe?.stun.rally?foe.stun.on.map(e=>["rally",e.from,e.to]):[]),...(foe?.you.powers || []).map(([,from,to,more])=>["power",from,to,more])];
    const made=stirred.length || waits.length?barHits(order.map(([p,i])=>{const bare=cardHit(packs[p].cards[i],packs[p].product),hit=packs[p].hits?.[i] ?? {damage:bare};return {damage:hit.damage,bare,crit:!!hit.crit,times:packs[p].rule?.times || 2};}),stirred,waits):[];
    const few=order.length-sent.stars.length;let seen=0;
    const throws=order.map(([p,i,star],k)=>({pull:at.get(p*64+i),moment:(k+.5)/order.length,...(star?{star:true}:{}),...(made[k]?{bar:made[k]}:{})}))
      .filter(t=>t.star || few<=RAID_CARDS || seen++*RAID_CARDS%few<RAID_CARDS);
    throws.at(-1).final=true;
    return throws;
  }
  function raidPlan(pulls,raid){
    const {hits,shown}=pourPlan(pulls,RAID_CARDS,RAID_HITS),throws=orderedThrows(pulls,raid) || [];
    // Spread the big pulls through the fight and end on the best.
    let used=0;
    if(!throws.length)hits.forEach((pull,n)=>{
      const stop=Math.round(shown.length*(n+1)/hits.length);
      while(used<stop)throws.push({pull:shown[used++]});
      throws.push({pull,star:true,final:n===hits.length-1});
    });
    if(!throws.some(t=>t.star))while(used<shown.length)throws.push({pull:shown[used++]});
    // Each throw shows its part of what this raid did. When every card is on
    // screen, that is exactly the card's own damage.
    const heavy=throws.map(t=>{const own=hitOf(t);if(!t.bar)return own;if(t.bar.wait){t.wait=true;t.crit=false;t.element=t.cast="";t.also=[];return t.bar.damage;}if(t.bar.charge){t.crit=true;t.charge=true;}t.melt=t.bar.melt;return t.bar.damage;}),mass=heavy.reduce((a,b)=>a+b,0);
    let run=0,given=0;
    throws.forEach((t,n)=>{
      run+=heavy[n];
      const upto=Math.round(raid.damage*run/mass);
      t.damage=upto-given;given=upto;
    });
    return {boss:raid.boss,kill:raid.killed,from:raid.from,to:raid.to,throws};
  }
  // The picture of an item, in a form that 3D graphics are allowed to read.
  // Unpacked ahead of time, away from the page, so painting it is instant.
  async function printPicture(item){
    let img;
    if(item.bonus && bonusUnits.includes(item.art)){
      await loadPoe2Script("rank-coins/"+item.art+".js");
      img=new Image();img.src=window.SSERankArt[item.art].detail;
      await img.decode();
    }else{
      const {src}=artFor(item);
      img=src?await decode(src):null;
    }
    return img && (await createImageBitmap(img).catch(()=>null) || img);
  }
  // A thrown card uses the real blank print, the item's own picture and name.
  function drawPrint(g,w,h,blank,item,rank,img){
    const ink=holoPalette(item);
    blank(item.bonus?"currency":rank===VAMPIRE?"vampire":rank===2?"special":(rank?"holo-":"standard-")+ink.id);
    const iw=img.naturalWidth || img.width,ih=img.naturalHeight || img.height;
    const [x,y,bw,bh]=item.bonus?[.254,.243,.492,.365]:[.12,.2,.76,.425],k=Math.min(bw*w/iw,bh*h/ih);
    g.drawImage(img,(x+bw/2)*w-iw*k/2,(y+bh/2)*h-ih*k/2,iw*k,ih*k);
    g.textAlign="center";g.textBaseline="middle";
    const line=(text,at,size,font,colour,wide)=>{
      g.font=font.replace("$",size);
      const long=g.measureText(text).width;
      if(long>wide*w)g.font=font.replace("$",Math.max(5,size*wide*w/long).toFixed(1));
      g.fillStyle=colour;g.fillText(text,w/2,at*h);
    };
    line(item.name.toUpperCase(),.088,15,"700 $px 'Palatino Linotype',Palatino,Georgia,serif",rank===2?"#ffd777":"#f6ecd9",.6);
    line((item.bonus?"Currency bonus":item.base).toUpperCase(),item.bonus?.715:.695,7.5,"700 $px 'Palatino Linotype',Palatino,Georgia,serif","#d9c7a4",.66);
    const lore=edition[item.id]?.lore.split("\n")[0];
    if(lore)line(lore,.81,9,"italic 400 $px Georgia,serif","#c98238",.84);
  }
  async function raidFight(run,pulls,packs,done){
    const {raid,alerts}=run,plan=raidPlan(pulls,raid),{boss,throws}=plan;
    find("packbody").insertAdjacentHTML("afterbegin",`<div class="uv-pour uv-raid" data-v-pour>
        <div class="uv-raid-shade" data-v-raidshade></div>
        <div class="uv-raid-numbers" data-v-raidnumbers>${"<b></b>".repeat(20)}</div>
        <div class="uv-raid-top" data-v-raidtop><strong data-v-raidtitle></strong>
          <div class="uv-raid-life"><span class="uv-raid-bar"><u data-v-raidghost></u><i data-v-raidfill></i>${boss.turns?`<s data-v-raidmark style="--turns:${boss.turns}"></s>`:""}<b data-v-raidnow></b></span><span class="uv-raid-loot" data-v-raidprize></span></div>
          <div class="uv-raid-status"><span class="uv-gauge uv-raid-stun" data-v-raidstun hidden><i><u></u><s></s></i><img src="art/debuff-stun.webp" alt=""><small>Stun</small><b></b></span>
            <div class="uv-raid-bars" data-v-raidbars></div>
            <ul class="uv-raid-debuffs" data-v-raiddebuffs></ul></div></div>
        <strong class="uv-raid-shout" data-v-raidshout></strong>
        <div class="uv-raid-side"><div class="uv-pour-count"><b data-v-pourcount></b><span data-v-pourworth></span><em data-v-raidpay></em></div>
        <div class="uv-dps">
          <div class="uv-dps-head"><span>${raid.allies.length?"Your DPS":"DPS"}</span></div>
          <b data-v-dpsnow></b><canvas data-v-dpsgraph></canvas>
          <div class="uv-dps-head"><span data-v-dpsmean></span><span data-v-dpspeak></span></div>
          <ol data-v-dpsrows></ol></div></div>
        <div class="uv-raid-wound" data-v-raidwound></div>
        <div class="uv-raid-down" data-v-raiddown role="status"><strong></strong><span></span></div>
        <div class="uv-raid-foot"><div class="uv-raid-lives" data-v-raidlives></div>
          <div class="uv-raid-buffs" data-v-raidbuffs hidden><ul class="uv-raid-passives" data-v-raidpassives></ul><button type="button" data-v-raidbuffall aria-expanded="false" aria-label="All buffs"></button><ul class="uv-raid-bufflist" data-v-raidbufflist hidden></ul></div></div>
        <div class="uv-pour-cards" data-v-pourstars></div>
        <div class="uv-raid-banner" data-v-raidbanner><strong></strong><span></span><div></div></div>
      </div>`);
    const host=find("pour"),stage=find("pourstars"),shade=find("raidshade"),banner=find("raidbanner");
    // A party waits for its shared start. Until then the loading screen stays.
    // Too faint to see, not hidden: a hidden stage is only drawn once it shows.
    host.style.opacity=.004;
    const soon=find("raidsoon");
    if(soon)soon.querySelector("p").textContent=(raid.live?"Everyone is in. ":"")+bossFirst(dailyBoss.boss)+" is coming…";
    const scene=await window.SSERaid.open(host,boss.id);
    if(packRun!==run || run.phase==="summary" || !host.isConnected){scene.close();return;}
    scene.resize();
    const events=new AbortController(),size=stageSize(host,events.signal),H=()=>size.h,W=()=>size.w;
    let frameId=0,last=null,clock=0,began=0,chasing=false,freeze=0,wait=0,idle=0,stopped=false,hush=0,nextFlick=0,nextThud=0;
    const strikes=throws[0]?.moment===undefined?[]:(raid.foe?.strikes || []).map((s,n)=>({...s,n,begun:0,shown:false,over:false}));

    // --- the big pulls are the app's own prints, over the 3D stage
    const stars=throws.filter(t=>t.star);
    // The party throws alongside you, spread over the whole fight. Each card
    // shown carries its share of what that player did.
    const allies=raid.allies.map((ally,n)=>{
      const {hits,shown}=pourPlan(ally.pulls,45,3),cards=[];
      shown.forEach((pull,i)=>{cards.push({pull});if((i+1)%Math.ceil(shown.length/hits.length)===0 && hits.length)cards.push({pull:hits.shift(),big:true});});
      for(const pull of hits)cards.push({pull,big:true});
      const heavy=cards.map(hitOf),mass=heavy.reduce((a,b)=>a+b,0);
      let run=0,given=0;
      cards.forEach((t,i)=>{run+=heavy[i];const upto=Math.round(ally.damage*run/mass);t.damage=upto-given;given=upto;});
      // The elements on this player's tree, by the packs that carry them.
      const elements=["",...(ally.tree || []).map(treeNode).filter(row=>row?.node.element).map(({node})=>node.element)];
      return {name:ally.name,level:ally.level,life:ally.foe,elements,seat:n+1,cards,at:0,moments:cards.map((_,i)=>(i+.5+(Math.random()-.5)*.6)/cards.length),charge:0,landed:0,held:0,shown:0};
    });
    // Everyone shares the health this raid takes, so the bar ends in the right place.
    const partShare=(raid.to-raid.from)/raid.allies.reduce((n,ally)=>n+ally.damage,raid.damage);
    const loudOnes=throws.filter(t=>!t.star && loud(t.pull)).length,own=throwLength(throws.length,stars.length,loudOnes);
    // A party sees one fight: her attacks, stuns and bars follow a clock that is
    // the same for all, and everybody's cards are fitted around it. It begins at
    // `opened` and stands still while she changes shape.
    const shared=!!raid.live,span=Math.max(1,raid.length-1.4);
    let opened=-1;
    const when=at=>opened+idle+at*span;
    // The boss's life stays close to one line for all, and she changes shape at
    // one moment, not when this PC's own hits happen to reach it.
    let turnAt=-1;
    function steer(){
      if(!shared || opened<0)return;
      const most=raid.to-raid.from,line=raid.from+most*moment,low=line-most*.08,high=line+most*.08,past=Math.floor(boss.health*(1-(boss.turns || 0)));
      dealt=Math.min(boss.health-1,Math.max(low,Math.min(high,dealt)));
      if(turnAt>=0)dealt=moment<turnAt?Math.min(dealt,past):Math.max(dealt,Math.min(boss.health-1,past+1));
    }
    const bigH=H()*.5,wrapCard=html=>'<span class="uv-pour-star" data-drawn>'+html+'</span>';
    stage.style.setProperty("--star",bigH*2/3+"px");
    stage.innerHTML=stars.map(({pull:p})=>wrapCard(card(p.item,p.rank,false,""))).join("")+wrapCard(cardBack())+
      stars.map(({pull:p,damage})=>'<div class="uv-pour-hit" style="--hit:'+burstColours(p.item,p.rank,burstStrength(p.item,p.rank) || .38)[0]+'"><strong>'+esc(p.item.name)+'</strong><span>'+
        esc(faceName(p.item,p.rank))+(p.worth>0?" · "+worthMoney(p.worth):"")+'</span></div>').join("");
    stars.forEach((star,i)=>{
      star.node=stage.children[i];star.caption=stage.children[stars.length+1+i];
      star.colour=burstColours(star.pull.item,star.pull.rank,burstStrength(star.pull.item,star.pull.rank) || .38)[0];
    });
    const bigBack=stage.children[stars.length];
    // Draw each big print once, too faint to see, before the show needs it.
    for(const node of [...stage.children].slice(0,stars.length+1)){node.style.opacity=.004;node.style.transform="translate("+W()/2+"px,"+H()*.4+"px)";}
    applyPrints(host);
    alerts.ready(stars.map(s=>s.pull.cue));

    // --- the prints on the thrown cards, in the order they are needed
    const faceKey=p=>p.item.id+"/"+p.rank,cells=new Map(),mine=throws.filter(t=>!t.star),queue=[mine,...allies.map(a=>a.cards)]
      .flatMap(list=>list.map((t,i)=>({t,at:i/list.length}))).sort((a,b)=>a.at-b.at).map(({t})=>t);
    const wanted=[...new Map(queue.map(t=>[faceKey(t.pull),t.pull]))];
    const place=new Map(wanted.map(([key],i)=>[key,i])),cellKeys=[];
    let nextPrint=0,inkedPrints=0,reached=0;
    const passed=()=>Math.max(0,reached-14);
    async function ink(){
      while(!stopped && nextPrint<wanted.length){
        const [key,{item,rank}]=wanted[nextPrint++];
        try{
          const img=await printPicture(item);
          if(stopped || !img)continue;
          // Wait for room: the oldest print must be thrown and gone.
          while(inkedPrints-passed()>scene.room-22){await new Promise(ok=>setTimeout(ok,60));if(stopped)return;}
          const cell=scene.print((g,w,h,blank)=>drawPrint(g,w,h,blank,item,rank,img));img.close?.();
          inkedPrints++;
          if(cellKeys[cell])cells.delete(cellKeys[cell]);
          cellKeys[cell]=key;cells.set(key,cell);
        }catch{/* This card shows its back. */}
      }
    }
    for(let i=0;i<4;i++)void ink();
    // A print that is not ready yet flies with its back on both sides.
    const cellsFor=pull=>{const back=pull.origin.pack.product===jesterPack?1:0;return [cells.get(faceKey(pull)) ?? back,back];};

    // --- sound: tearing, cards in flight and hits. A big pull plays only its
    // filter sound, or the player's replacement, while it is on show.
    effects.ready(["boom","tear","flick","place"]);
    function hear(kind,at){
      if(clock<hush)return;
      const pan=at?Math.max(-.6,Math.min(.6,(scene.project(at.at)[0]/W()-.5)*1.6)):0;
      if(kind==="flick"){
        if(clock<nextFlick)return;
        nextFlick=clock+.05;
        effects.play("flick",{gain:.3+.25*Math.random(),rate:.8+.5*Math.random()});
      }else{
        if(clock<nextThud)return;
        nextThud=clock+.055;
        effects.play("place",{gain:.5+.3*Math.random(),rate:.55+.25*Math.random(),pan});
      }
    }
    const boom=(rate,gain)=>{if(clock>=hush)effects.play("boom",{group:"pour",rate,gain});};
    // The boss's own voice from the game, in a build that has it. It stays quiet
    // while a big pull plays its filter sound.
    const voice={arbiter:window.SSEArbiterVoice,atziri:window.SSEAtziriVoice}[boss.id],recording=name=>boss.id+" "+name;
    if(voice)for(const name in voice)void effects.record(recording(name),voice[name]);
    let nextCry=0,speaks=0;
    function cry(name,aim,options){
      // Atziri sounds different in her second shape.
      if(scene.form===2 && voice?.[name+"2"])name+="2";
      if(!voice?.[name] || clock+(options.delay || 0)<hush || (name!=="death" && clock<speaks) || (name.startsWith("light") && clock<nextCry))return;
      nextCry=clock+(name.startsWith("light")?.4+.35*Math.random():.9);
      const pan=aim?Math.max(-.4,Math.min(.4,(scene.project(aim.at)[0]/W()-.5))):0;
      effects.say(recording(name),{group:"cry",pan,rate:.97+.06*Math.random(),...options});
    }

    // --- your passives: each one lights up when it does something, with how
    // often it did. Of a huge haul only some cards are shown, so the count of
    // those stands for all of them.
    // What the classes of your friends do for you stands there too.
    const mineToo=raid.tree || [],aid=raid.foe?.you.aid || [],helpers=raid.foe?CLASS_NODES.filter(node=>node.party && node.id!=="warlord3" && !mineToo.includes(node.id)).flatMap(node=>{const by=raid.allies.find(a=>a.tree?.includes(node.id));return by?[{node,by:by.name}]:[];}):[];
    const passives=[...raidPassives(raid),...helpers].map(({kind,node,by})=>{
      const sets=pull=>(node.gem || node.mixed || node.element || node.general || pull.origin.pack.product.id===kind) && effectsOf(pull).some(key=>node[key]);
      const all=pulls.filter(sets).length,seen=throws.filter(t=>sets(t.pull)),shown=seen.filter(t=>!t.wait).length;
      return {kind,node,by,sets,all:shown===seen.length?all:Math.round(all*shown/seen.length),shown,done:0,count:0};
    });
    // One line of small icons: what works right now, then the ten that matter
    // most: jewels, elements, and whatever sets off most often. The button has all.
    const kindOf=({node,by})=>by?by:node.gem?"Jewel":node.needs?"Synergy":treeNode(node.id).pack.name,pictureOf=({node})=>node.gem?gemPicture(node.gem):node.needs?'<i class="uv-pair-icons">'+node.needs.map(passivePicture).join("")+"</i>":passivePicture(node.id);
    const timed=p=>p.by || CLASS_NODES.includes(p.node),rank=p=>timed(p) || !p.all?3:p.node.gem?0:p.node.element || p.node.needs?1:2;
    passives.sort((a,b)=>rank(a)-rank(b) || b.all-a.all);
    const passiveRow=find("raidpassives"),buffs=find("raidbuffs"),buffList=find("raidbufflist");
    passiveRow.innerHTML=passives.map((p,i)=>'<li'+(p.by?' data-by':"")+(i<10 && rank(p)<3?" data-slot":"")+' title="'+esc(p.node.name+" · "+kindOf(p)+": "+nodeText(p.node))+'">'+pictureOf(p)+'<b></b></li>').join("");
    passives.forEach((p,i)=>{p.row=passiveRow.children[i];p.badge=p.row.lastElementChild;});
    buffs.hidden=!passives.length;find("raidbuffall").textContent="All "+passives.length;
    let buffsAt=-9;
    function paintBuffs(){
      buffsAt=clock;
      fillChanged("raidbufflist",passives.map(p=>'<li'+(p.row.hasAttribute("data-on")?" data-on":"")+(p.row.hasAttribute("data-now")?" data-now":"")+' title="'+esc(kindOf(p)+": "+nodeText(p.node))+'">'+pictureOf(p)+"<span>"+esc(p.node.name)+"</span><b>"+esc(p.badge.textContent && (/^\d/.test(p.badge.textContent)?"×":"")+p.badge.textContent)+"</b></li>").join(""));
    }
    const openBuffs=open=>{if(open)paintBuffs();buffList.hidden=!open;find("raidbuffall").setAttribute("aria-expanded",open);};
    buffs.addEventListener("pointerenter",()=>openBuffs(true));buffs.addEventListener("pointerleave",()=>openBuffs(false));
    find("raidbuffall").addEventListener("click",e=>{if(!e.detail)openBuffs(buffList.hidden);});
    function light(p,count){
      p.count=count;p.badge.textContent=count?numbers(count):"";p.row.dataset.on="";
      p.glow?.cancel();
      p.glow=p.row.animate([{filter:"brightness(2.1)",transform:"scale(1.14)"},{filter:"brightness(1)",transform:"none"}],{duration:520,easing:"ease-out"});
    }
    function lightFor(pull){
      for(const p of passives)if(p.sets(pull)){p.done++;light(p,p.done===p.shown?p.all:Math.max(1,Math.round(p.all*p.done/p.shown)));}
    }
    // The words on a hit. What a whole pack does is said once for that pack.
    const said=new WeakSet(),struck=new WeakMap();
    function words(pull,t){
      // A card that had to wait does its plain damage.
      if(t.wait)return "";
      const on=effectsOf(pull),pack=pull.origin.pack,times=pack.rule?.times,list=[];
      if(on.includes("crit") || t.charge)list.push(times>2?"Crit ×"+times:"Crit");
      if(t.melt && !list.length && clock-spotAt>.4){spotAt=clock;list.push("Weak spot");}
      if(on.includes("twice"))list.push(on.includes("triple")?"Triple hit":"Double hit");
      const whole=[["echo","Whole pack hits twice"],["moon","Blood Moon"],["shock","Shocked"]].filter(([key])=>on.includes(key)).map(([,text])=>text);
      if(whole.length && !said.has(pack)){said.add(pack);list.push(...whole);}
      // An element says its word once for each pack, lightning every time.
      const {cast,element}=pack.hits[pull.origin.index];
      if(!struck.has(pack))struck.set(pack,new Set());
      const told=struck.get(pack);
      if(cast && (element==="lightning" || !told.has(element))){told.add(element);list.push(ELEMENTS[element].word);}
      return list.join(" · ");
    }

    // --- the health bar, the damage numbers and the counters
    const fill=find("raidfill"),ghost=find("raidghost"),now=find("raidnow"),countText=find("pourcount"),dealtText=find("pourworth"),payText=find("raidpay");
    const pool=[...find("raidnumbers").children];
    let dealt=plan.from,seen=0,sumDealt=0,poolAt=0,numberAt=0,critAt=0,held=0,ghostAt=1,painted=0;
    const cardsTotal=pulls.length,thrown=throws.length;
    function health(force){
      if(!force && clock-painted<.05)return;
      painted=clock;
      const left=Math.max(0,Math.round(boss.health-dealt));
      fill.style.transform="scaleX("+(left/boss.health).toFixed(4)+")";
      now.textContent=numbers(left)+" / "+numbers(boss.health);
      countText.textContent=numbers(Math.round(cardsTotal*seen/thrown))+" / "+numbers(cardsTotal)+" cards";
      dealtText.textContent=numbers(sumDealt)+" damage";
      // Pay is rounded down pack by pack, so count towards the real total.
      payText.textContent="+"+numbers(Math.floor(raid.pay*sumDealt/raid.damage))+" Ex";
      scene.health(left/boss.health);
    }
    function number(aim,amount,star,name="",crit=false,note="",element=""){
      // Critical hits stand on their own, everything else adds up in between.
      if(!name && !((crit || note) && !star && clock-critAt>=.09)){
        held+=amount;
        if(!star && clock-numberAt<.075)return;
        numberAt=clock;amount=held;held=0;crit&&=star;
      }else if(!name)critAt=clock;
      const node=pool[poolAt++%pool.length],[left,y]=scene.project(aim.at),open=bursts.some(e=>e.kind==="fire" && e.begun && !e.over),drift=(Math.random()-.5)*(open?150:90);
      // Every card goes for the weak spot, so their numbers need more room.
      const x=open && !star?left+(Math.random()-.5)*W()*.17:left;
      node.textContent=numbers(amount)+(crit?"!":"");node.dataset.who=name;node.dataset.note=note;node.toggleAttribute("data-crit",crit);
      if(element)node.dataset.element=element;else delete node.dataset.element;
      node.toggleAttribute("data-big",!!star);
      // Asking the page for it would measure the whole page on every hit.
      node.flight?.cancel();
      const at=(dy,scale)=>"translate("+(x+drift*Math.min(1,-dy/80)).toFixed(0)+"px,"+(y+dy).toFixed(0)+"px) translate(-50%,-50%) scale("+scale+")";
      node.flight=node.animate(star?[{opacity:0,transform:at(0,2.4)},{opacity:1,transform:at(-14,1),offset:.14},{opacity:1,transform:at(-30,1),offset:.7},{opacity:0,transform:at(-60,.9)}]:
        [{opacity:1,transform:at(0,1.35)},{opacity:1,transform:at(-46,1),offset:.4},{opacity:0,transform:at(-90,.85)}],{duration:star?1500:note || crit?1300:850,easing:"ease-out",fill:"forwards"});
    }
    function allyHurt(ally,t,aim){
      // The killing blow stays with the fight's own script.
      dealt=Math.max(dealt,Math.min(dealt+t.damage*partShare,boss.health-1));steer();ally.landed++;ally.held+=t.damage;
      meter.hit(meterClock(),t.damage,ally.seat);
      const element=ally.elements[Math.floor(Math.random()*ally.elements.length)];
      if(element)afflict(element);
      health();
      if(ally.charge){ally.charge--;t.crit=true;}
      // A name now and then, or the names would bury the boss.
      if(!t.big && clock-ally.shown<.7)return;
      ally.shown=clock;
      number(aim,ally.held,false,ally.name+(t.big?" · "+t.pull.item.name:""),t.crit);ally.held=0;
    }
    function throwAllies(){
      if(scene.changing || opened<0)return;
      for(const ally of allies){
        while(ally.at<ally.cards.length && clock>=when(ally.moments[ally.at])-.6){
          const t=ally.cards[ally.at++];
          reached=Math.max(reached,place.get(faceKey(t.pull)));
          scene.throwCard(cellsFor(t.pull),.55+.12*Math.random(),aim=>{
            if(stopped)return;
            scene.strike(aim,t.big?1.3:.5);hear("place",aim);allyHurt(ally,t,aim);
          },1+(ally.seat-1)%4);
          hear("flick");
        }
      }
    }
    // --- the element bars under his health, and what they do when full
    // Everyone's health, yours first.
    const lives=strikes.length?[{name:dailyBoss?.profile?.name?raidName():"You",level:ownTag(),life:raid.foe.you},...allies.filter(a=>a.life).map(a=>({name:a.name,level:levelTag(a.level),life:a.life,ally:a}))]:[];
    find("raidlives").innerHTML=lives.map(({name,level,life},i)=>'<div class="uv-hp"'+(i?"":" data-you")+' data-life="'+life.most+'">'+portrait(name,level)+'<small>'+esc(name)+'</small><i><s></s><u></u><b>'+numbers(life.most)+" / "+numbers(life.most)+'</b></i><em aria-hidden="true"></em></div>').join("");
    lives.forEach((l,i)=>{l.node=find("raidlives").children[i];l.fill=l.node.querySelector("u");l.trail=l.node.querySelector("s");l.lost=l.node.querySelector("em");l.text=l.node.querySelector("b");l.up=0;l.until=0;if(l.life.start)l.now=l.life.start;});
    function life(l,left,state=""){
      // What a hit took stays lit for a moment, then drains after it.
      l.fill.style.transform=l.trail.style.transform="scaleX("+(left/l.life.most).toFixed(3)+")";
      l.text.textContent=state || numbers(left)+" / "+numbers(l.life.most);
      l.node.toggleAttribute("data-low",left>0 && left<l.life.most*.45);l.node.toggleAttribute("data-down",!left);
    }
    for(const l of lives)if(l.life.start)life(l,l.life.start);
    const wound=find("raidwound"),downBox=find("raiddown");
    function shout(text,kind){
      const node=find("raidshout");
      node.textContent=text;node.dataset.element=kind;saidAt=clock;
      node.getAnimations().forEach(a=>a.cancel());
      node.animate([{opacity:0,transform:"translate(-50%,-50%) scale(1.9)"},{opacity:1,transform:"translate(-50%,-50%) scale(1)",offset:.14},{opacity:1,transform:"translate(-50%,-50%) scale(1)",offset:.72},{opacity:0,transform:"translate(-50%,-62%) scale(.96)"}],{duration:1500,easing:"ease-out"});
    }
    // --- your class. Each of its moments lights its passive for as long as it
    // lasts, and the ones worth a word say it after whatever was said before.
    const {powers:ownPowers=[],dice=[],took,saves=[]}=raid.foe?.you || {},moments=ownPowers.map(([id,from,to,more])=>({id,from,to,more,begun:false,over:false,row:passives.find(p=>p.node.id===id)})),sayings=[];
    const POWER_WORDS={duelist1:"Riposte!",duelist7:"Death Blow!",warlord1:"War Cry!",warlord2:"War Cry!",diviner1:"Prophecy!",diviner2:"Prophecy!",diviner7:"Destiny!",gambler1:"You rolled a "+dice[0]+"!",gambler3:"Rolled again: "+dice[1]+"!",gambler7:"All In: you won!",illusionist7:"An image bursts!",bloodlord7:"Undying!"};
    const say=text=>{sayings.push(text);};
    let saidAt=-9;
    function classTime(){
      if(!buffList.hidden && clock-buffsAt>.25)paintBuffs();
      for(const e of moments){
        if(!e.begun && moment>=e.from && !strikes.some(s=>!s.over && s.at<=e.from+1e-6)){
          e.begun=true;
          if(POWER_WORDS[e.id] && moment<e.to)say(POWER_WORDS[e.id]);
          else if(e.row?.by && moment<e.to)say(e.row.node.name+"!");
          if(e.row)light(e.row,0);
        }
        if(!e.begun || e.over || !e.row)continue;
        e.over=moment>=e.to;
        const now=moments.filter(o=>o.id===e.id && o.begun && !o.over).reduce((n,o)=>n+o.more,0);
        e.row.badge.textContent=now?"+"+now+"%":"";e.row.row.toggleAttribute("data-now",!!now);
      }
      if(sayings.length && clock-saidAt>.75){shout(sayings.shift(),"power");saidAt=clock;}
    }
    const lightClass=id=>{const p=passives.find(p=>p.node.id===id);if(p)light(p,p.count+1);};
    // The buffs of friends that worked on this attack.
    const AID_WORDS={illusionist5:"Hidden by smoke!",bloodlord4:"Healed by Drain!"};
    const aided=s=>{for(const [id,n] of aid)if(n===s.n){lightClass(id);if(AID_WORDS[id])say(AID_WORDS[id]);}};
    // Each of her attacks: a warning, her own move, and the blow at the moment
    // that move reaches you. A stun or the ice takes the attack away from her.
    function windUp(s){
      if(s.begun)return;
      s.begun=clock;s.shown=true;find("raidlives").dataset.danger="";
      scene.roar();
      shout(bossFirst(boss)+" attacks!","strike");boom(.42,.7);cry("scream",null,{gain:.55});
    }
    // Everyone in a party sees the same move.
    const pickOf=s=>Math.floor(s.at*1e5)+s.n;
    function calledOff(s){
      if(s.over)return;
      s.over=true;delete find("raidlives").dataset.danger;healed(s);
      shout(s.how==="ice"?"Frozen: no attack!":"Too stunned to attack!",s.how==="ice"?"cold":"guard");
    }
    // A bar with its name on it and how full it is. Only what changed is drawn.
    function gaugeOf(node){return {node,fill:node.querySelector("u"),name:node.querySelector("small"),text:node.querySelector("b"),was:""};}
    function gaugeTo(g,share,name,on=false){
      share=Math.max(0,Math.min(1,share));
      g.fill.style.transform="scaleX("+share.toFixed(3)+")";
      const percent=on?"":Math.floor(share*100+1e-6)+"%",now=name+percent;
      if(g.was===now)return;
      g.was=now;g.name.textContent=g.node.title=name;g.text.textContent=percent;
    }
    // --- the stun bar. Full, it throws her back and she can do nothing.
    const stuns=(raid.foe?.stun.on || []).map(e=>({...e,begun:0,over:false})),stunSteps=strikes.length?raid.foe.stun.steps:[],stunBar=find("raidstun"),stunGauge=gaugeOf(stunBar);
    stunBar.hidden=!stunSteps.length;
    // A unique is primed from 70% on, where the bar has its mark.
    function stunTo(share,on=false){
      const primed=!on && share>=.7;
      stunBar.toggleAttribute("data-primed",primed);
      gaugeTo(stunGauge,share,on?"Stunned":primed?"Primed for Stun":"Stun",on);
    }
    function stunned(e){
      const s=strikes.find(s=>s.how!=="hit" && s.shown && !s.over);
      e.begun=clock;stunBar.dataset.on="";stunTo(1,true);
      if(s){s.over=true;delete find("raidlives").dataset.danger;healed(s);}
      scene.stagger();boom(1.3,.75);freeze=Math.max(freeze,.08);cry("hard",null,{gain:.6});
      shout(s?"Attack stopped!":e.crush?"Crushing Blow!":"Stunned!","guard");
      debuff("stun",true);
      if(raid.foe.stun.rally){say("Conquest!");const p=passives.find(p=>p.node.id==="warlord7");if(p)light(p,p.count+1);}
    }
    // --- what is on her now, with the game's own icons. Poison stacks.
    const HOLD=5,debuffs=new Map(),debuffRow=find("raiddebuffs");
    const DEBUFFS={stun:["Stunned","guard"],frozen:["Frozen","cold"],broken:["Weak spot","fire"],fire:["Ignited"],cold:["Chilled"],lightning:["Shocked"],poison:["Poisoned"],bleed:["Bleeding"],chaos:["Withered"]};
    function debuff(kind,on,until=Infinity){
      let d=debuffs.get(kind);
      if(!on){if(d){d.node.remove();debuffs.delete(kind);if(ELEMENTS[kind])scene.afflict(kind,"",false);}return;}
      if(!d){
        const [name,colour=kind]=DEBUFFS[kind],node=document.createElement("li");
        node.dataset.element=colour;node.title=name;
        // These three have a bar that shows them.
        node.hidden=kind==="stun" || kind==="frozen" || kind==="broken";
        node.innerHTML='<span><img src="art/debuff-'+kind+'.webp" alt="" width="36" height="36"><u></u><b></b></span><small>'+name+'</small>';
        node.querySelector("img").onerror=e=>e.target.remove();
        d={node,shade:node.querySelector("u"),badge:node.querySelector("b"),count:0,until:0};debuffs.set(kind,d);
        // Always in the same order, so they don't jump about.
        const order=Object.keys(DEBUFFS),next=[...debuffs.keys()].filter(k=>order.indexOf(k)>order.indexOf(kind)).sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0];
        debuffRow.insertBefore(node,next?debuffs.get(next).node:null);
        node.animate([{opacity:0,transform:"scale(1.5)"},{opacity:1,transform:"none"}],{duration:200,easing:"ease-out"});
        if(ELEMENTS[kind])scene.afflict(kind,ELEMENTS[kind].hex,true);
      }
      d.until=until;d.count++;
      if(ELEMENTS[kind]?.stacks)d.badge.textContent=numbers(d.count);
    }
    const afflict=kind=>debuff(kind,true,clock+HOLD);
    function debuffTime(){
      for(const [kind,d] of debuffs){
        if(d.until===Infinity)continue;
        if(clock>=d.until)debuff(kind,false);
        else d.shade.style.transform="scaleY("+(1-(d.until-clock)/HOLD).toFixed(2)+")";
      }
    }
    // An attack that never came can still have healed you.
    function healed(s){
      aided(s);
      for(const l of lives)if(l.life.took && l.life.left[s.n]!==(l.now ?? l.life.start ?? l.life.most) && !l.until)life(l,l.now=l.life.left[s.n]);}
    // Every blow lands on everyone at once.
    function strikeLands(s){
      s.over=true;delete find("raidlives").dataset.danger;aided(s);
      scene.blow();jolt(host);boom(.55,1);effects.play("tear",{group:"pour",gain:.8,rate:.55});freeze=Math.max(freeze,.1);
      for(const l of lives){
        // In a party every blow misses somebody.
        // A class can heal, so then the server says what the blow took.
        const left=l.life.left[s.n],own=l.life.took,had=own?left+own[s.n]:l.now ?? l.life.most,why=l.life.saves?.[s.n];
        l.now=left || l.life.most;
        if(left===had){
          life(l,left,why==="dodge"?"Dodged":why==="decoy"?"Decoy hit":"Missed");l.up=clock+1.2;
          if(!l.ally){shout(why==="dodge"?"You dodged it!":why==="decoy"?"It hit your decoy!":bossFirst(boss)+" missed you!","guard");if(why)lightClass(why==="dodge"?"duelist2":"illusionist4");}
          continue;
        }
        const down=!left && l.life.downs.find(d=>Math.abs(d.at-s.at)<1e-6);
        if(!l.ally){wound.getAnimations().forEach(a=>a.cancel());wound.animate([{opacity:0},{opacity:1,offset:.1},{opacity:0}],{duration:900,easing:"ease-out"});}
        l.lost.textContent="−"+numbers(had-left);
        l.lost.getAnimations().forEach(a=>a.cancel());
        l.lost.animate([{opacity:0,transform:"translateY(8px) scale(1.5)"},{opacity:1,transform:"none",offset:.12},{opacity:1,transform:"none",offset:.7},{opacity:0,transform:"translateY(-10px)"}],{duration:1600,easing:"ease-out"});
        l.node.animate([{transform:"translateX(-7px)"},{transform:"translateX(6px)"},{transform:"translateX(-3px)"},{transform:"none"}],{duration:340});
        life(l,left,left?"":"Down");
        if(!l.ally && l.life.stand===s.n){say("Last Stand");lightClass("jewel-stand");}
        if(!down)continue;
        l.up=clock+DOWN_LEAST;l.until=down.until;
        if(!l.ally)knockedDown(down);
      }
      // A stun or the ice that came right after this blow has waited for it.
      barsTo(moment);
    }
    // Nobody stops throwing while she attacks, so a stun can still take her out of
    // it. She begins early enough for the blow to land when the server counted it:
    // `planned` is when each card is thrown, in seconds.
    let planned=[],throwing=-1,thrownAt=0;
    const placeOf=new Map(throws.map((t,k)=>[t,k]));
    const FLIGHT=.55;
    function timeTo(at){
      if(shared)return opened<0?Infinity:when(at)-FLIGHT-clock;
      if(throwing<0)return Infinity;
      const k=throws.findIndex(t=>t.moment>at);
      return planned[k<0?throws.length:k]-planned[throwing]-(clock-thrownAt);
    }
    const attacking=()=>strikes.some(s=>s.shown && !s.over);
    // The stun or the ice that will stop this attack, if it is still to come.
    const stopper=s=>(s.how==="ice"?bursts.filter(e=>e.kind==="cold"):stuns).find(e=>!e.begun && e.from>=s.from && e.from<=s.at);
    function attackTime(){
      const s=strikes.find(s=>!s.over);
      if(!s)return;
      // A new shape has to begin her attack again.
      if(scene.changing){s.swung=0;s.free=false;return;}
      const end=s.how==="hit"?null:stopper(s),busy=scene.frozen || stuns.some(e=>e.begun && !e.over);
      if(!s.begun){
        // Already stunned or frozen: this attack never starts.
        if(s.how!=="hit" && !end){if(moment>=s.from)s.begun=clock;return;}
        // A stun or the ice that comes before this blow has its turn first.
        if(!end && [...stuns,...bursts].some(e=>!e.begun && e.from<=s.at && (!e.kind || e.kind==="cold")))return;
        if(busy || stageBusy() || (end?timeTo(end.from)+FLIGHT+.15:timeTo(s.at))>scene.lead(pickOf(s))+WARN_TIME)return;
        windUp(s);
      }
      if(!s.shown || busy)return;
      const rest=end?timeTo(end.from)+FLIGHT+.15:timeTo(s.at);
      if(!s.swung){
        if(clock-s.begun<WARN_TIME || stageBusy() || rest>scene.lead(pickOf(s)))return;
        s.lead=scene.swing(pickOf(s),true);s.swung=clock;
        return;
      }
      if(s.how!=="hit")return;
      // Held back right before the hit until it is time.
      if(!s.free && rest<=.3){s.free=true;scene.release();}
      if(s.free && (s.lead?!scene.swinging:clock-s.swung>WARN_TIME) || clock-s.swung>s.lead+3)strikeLands(s);
    }
    // You are down for the cards the server counted without passives, or until
    // somebody gets you up. Your cards fly on all the while.
    function knockedDown({by}){
      const [title,note]=downBox.children;
      title.textContent="You’re down";cry("laugh",null,{gain:.6,delay:.2});
      note.textContent=by!==undefined?"":"Your cards still hit, but without your passives.";
      downBox.getAnimations().forEach(a=>a.cancel());
      downBox.animate([{opacity:0},{opacity:1}],{duration:160,fill:"forwards"});
      fallenBy=by;
    }
    function backUp(){
      const [title,note]=downBox.children,helped=fallenBy!==undefined;
      title.textContent=helped?(fallenBy?fallenBy+" got you up!":"Overcharge got you up!"):"Back up!";note.textContent=helped?"You lose nothing.":"";
      effects.play("tear",{group:"pour",gain:.6,rate:1.6});
      downBox.animate([{opacity:1},{opacity:1,offset:.5},{opacity:0}],{duration:1000,fill:"forwards"});
    }
    let fallenBy;
    // The last card waits for her last blow, so nobody hits after the end.
    function* inOrder(t){
      if(!t.final)return;
      while(strikes.some(s=>!s.over && s.how==="hit"))yield .02;
    }
    function everyoneUp(){
      classTime();
      for(const l of lives){
        if(!l.up || clock<l.up || moment<l.until && !throws.every(t=>t.landed))continue;
        if(l.until && !l.ally)backUp();
        l.up=l.until=0;life(l,l.now ?? l.life.most);
      }
    }
    const gauges=Object.entries(raid.bars?.steps || {}).map(([kind,steps])=>({kind,steps,node:null,on:null,did:0}));
    const bursts=(raid.bars?.effects || []).map(([kind,from,to])=>({kind,from,to,begun:0,over:false}));
    find("raidbars").innerHTML=gauges.map(({kind})=>'<span class="uv-gauge" data-element="'+kind+'"><i><u></u></i><img src="art/debuff-'+{cold:"frozen",fire:"broken",lightning:"lightning"}[kind]+'.webp" alt=""><small></small><b></b></span>').join("");
    gauges.forEach((g,i)=>{Object.assign(g,gaugeOf(find("raidbars").children[i]));g.node.querySelector("img").onerror=e=>e.target.remove();gaugeTo(g,0,ELEMENTS[g.kind].bar);});
    let moment=0,spotAt=-9,momentAt=0;
    function barsTo(at){
      moment=Math.max(moment,at);
      // A blow that came first has to land before a stun or the ice can show.
      const late=e=>e.kind!=="fire" && e.kind!=="lightning" && strikes.some(s=>s.how==="hit" && !s.over && s.at<e.from);
      for(const e of bursts)if(!e.begun && moment>=e.from && !late(e))begin(e);
      for(const e of stuns){
        if(e.begun || late(e))continue;
        if(moment>=e.from)stunned(e);
      }
      for(const s of strikes)if(s.how!=="hit" && !s.over && moment>=s.at)calledOff(s);
      if(stunSteps.length && !stuns.some(e=>e.begun && !e.over)){
        const k=moment*(stunSteps.length-1),n=Math.min(stunSteps.length-1,Math.floor(k)),next=stunSteps[n+1] ?? stunSteps[n];
        // Between two steps it only ever rises: it empties by a stun.
        stunTo((stunSteps[n]+Math.max(0,next-stunSteps[n])*(k-n))/100);
      }
      for(const g of gauges){
        if(g.on)continue;
        const full=g.steps[Math.min(g.steps.length-1,Math.floor(moment*(g.steps.length-1)))];
        gaugeTo(g,full/100,ELEMENTS[g.kind].bar);
      }
    }
    function begin(e){
      const {shout:text,hex}=ELEMENTS[e.kind],g=gauges.find(g=>g.kind===e.kind);
      e.begun=clock;
      const s=e.kind==="cold" && strikes.find(s=>s.how!=="hit" && s.shown && !s.over);
      if(s){s.over=true;delete find("raidlives").dataset.danger;scene.drop();healed(s);}
      if(g){g.on=e;g.did++;g.node.dataset.on="";gaugeTo(g,1,text.replace("!",""),true);}
      shout(s?"Frozen: attack stopped!":text,e.kind);
      freeze=Math.max(freeze,.07);
      scene.bar(e.kind,hex,true);
      if(e.kind!=="lightning")debuff(e.kind==="cold"?"frozen":"broken",true);
      if(e.kind==="cold")boom(1.5,.55);else if(e.kind==="fire")boom(.7,.7);else{for(const ally of allies)ally.charge=3;effects.play("tear",{group:"pour",gain:.7,rate:1.5});}
    }
    // Shown for as long as the server counted it, but never too short to see.
    function barTime(){
      debuffTime();
      for(const e of stuns){
        if(!e.begun || e.over)continue;
        // Shorter when her next blow is already due.
        const least=strikes.some(s=>s.how==="hit" && !s.over && timeTo(s.at)<2)?1:2,run=clock-e.begun,left=1-Math.min(run/least,moment>=1?1:(moment-e.from)/(e.to-e.from));
        stunTo(left,true);
        if(run<least || moment<e.to && !throws.every(t=>t.landed))continue;
        e.over=true;delete stunBar.dataset.on;debuff("stun",false);barsTo(moment);
      }
      for(const e of bursts){
        if(!e.begun || e.over)continue;
        const least=e.kind==="lightning"?1.1:2.4,run=clock-e.begun,g=gauges.find(g=>g.kind===e.kind);
        const left=1-Math.min(run/least,moment>=1?1:(moment-e.from)/(e.to-e.from));
        if(g?.on===e)gaugeTo(g,left,ELEMENTS[e.kind].shout.replace("!",""),true);
        if(run<least || moment<e.to && !throws.every(t=>t.landed) && e.kind!=="lightning")continue;
        e.over=true;scene.bar(e.kind,ELEMENTS[e.kind].hex,false);
        if(e.kind!=="lightning")debuff(e.kind==="cold"?"frozen":"broken",false);
        if(e.kind==="cold" && !(plan.kill && throws.every(t=>t.landed))){boom(1.9,.5);effects.play("tear",{group:"pour",gain:.6,rate:1.8});}
        if(g?.on===e){g.on=null;delete g.node.dataset.on;g.node.toggleAttribute("data-spent",g.did>2);barsTo(moment);}
      }
    }
    function hurt(t,aim){
      if(t.moment && !shared)barsTo(t.moment);
      dealt=Math.min(dealt+t.damage*partShare,boss.health);steer();sumDealt+=t.damage;seen++;t.landed=true;
      meter.hit(meterClock(),t.damage);
      const spell=ELEMENTS[t.cast];
      if(spell){scene.element(aim,t.cast,spell.hex,spell.seconds,spell.power);afflict(t.cast);}
      // Some synergies leave a second element on the boss.
      for(const key of t.also)if(key==="blight" || key==="burning")afflict(key==="blight"?"poison":"bleed");
      number(aim,t.damage,t.star,"",t.crit,words(t.pull,t),t.charge?"lightning":t.melt?"fire":t.element || t.cast);if(!t.wait)lightFor(t.pull);health(t.star || t===throws.at(-1));
    }

    // --- the damage meter: DPS over the last two seconds of the fight, its
    // average and peak, and a row for each player
    // The fight is shown slower than DPS is counted, so new and old records
    // still compare.
    const meter=damageMeter(raidSides(raid,run.haul),hitLength(pulls)),counted=Math.min(1,hitLength(pulls)/Math.max(1,own-1.4)),meterClock=()=>(clock-idle)*counted;

    // --- short moves, run by the same clock as the 3D stage
    const moves=new Set();
    const move=(seconds,step,end)=>{const m={t:0,seconds,step,end};moves.add(m);step(0);return m;};
    const ease=k=>1-(1-k)**3;
    const posture=(x,y,scale,turn,face)=>"translate("+x.toFixed(1)+"px,"+y.toFixed(1)+"px) translate(-50%,-50%) rotate("+turn.toFixed(4)+"rad) scale("+
      (scale*Math.max(.04,Math.abs(face))).toFixed(4)+","+scale.toFixed(4)+")";
    function show(star,x,y,scale,turn=0,face=1){
      const front=face>0;
      star.node.style.opacity=front?1:0;bigBack.style.opacity=front?0:1;
      (front?star.node:bigBack).style.transform=posture(x,y,scale,turn,face);
    }

    // A boss who changes shape has the stage for it: nobody throws until she is
    // done, and the damage meter stands still meanwhile.
    function* turning(){
      if(!scene.changing)return;
      effects.hush("cry");
      boom(.5,.8);cry("scream",null,{delay:.18,gain:.8});
      cry("bones",null,{delay:1.5,gain:.6});cry("rise",null,{delay:2.05,gain:.75,rate:1});cry("fall",null,{delay:2.3,gain:.45});
      const quiet=speaks;speaks=Infinity;
      let burst=false;
      while(scene.changing){
        if(!burst && scene.form===2){burst=true;boom(.72,1);effects.play("tear",{group:"pour",gain:.7,rate:.62});find("raidmark")?.setAttribute("data-past","");}
        yield .03;
      }
      speaks=quiet;cry("laugh",null,{gain:.6});
    }

    // When each of your cards leaves in a party fight, so that it lands at its
    // moment on the shared clock. A big pull takes much longer than a card: it
    // makes room for her attacks, and the cards around it move closer together.
    function timetable(){
      const list=throws.map((t,k)=>{
        const at=t.final?1:t.moment ?? (k+.5)/throws.length,land=t.star?t.final?2.16:1.56:FLIGHT;
        return {t,lasts:t.star?t.final?2.37:1.64:.045,start:at*span-land+(t.star?0:(Math.random()-.5)*.6*span/throws.length)};
      });
      const taken=strikes.map(s=>{const blow=s.at*span-FLIGHT;return [blow-scene.lead(pickOf(s))-WARN_TIME-.15,blow+.5];});
      const half=boss.health*(1-(boss.turns || 0));
      if(boss.turns && raid.from<=half && raid.to>half){
        let turn=Math.max(.3,(half-raid.from)/(raid.to-raid.from)*span);
        for(const [from,to] of [...taken].sort((a,b)=>a[0]-b[0]))if(turn>from && turn<to)turn=to;
        turnAt=Math.min(.98,turn/span);taken.push([turn-.2,turn+.4]);
      }
      for(let round=0;round<3;round++)for(const [from,to] of taken)for(const row of list){
        if(!row.t.star || row.t.final || row.start>=to || row.start+row.lasts<=from)continue;
        const before=from-row.lasts;
        row.start=before>=0 && row.start-before<to-row.start?before:to;
      }
      list.sort((a,b)=>!!a.t.final-!!b.t.final || a.start-b.start);
      for(let i=list.length-2;i>=0;i--)list[i].start=Math.min(list[i].start,list[i+1].start-list[i].lasts);
      list.forEach((row,i)=>{row.start=Math.max(row.start,i?list[i-1].start+list[i-1].lasts:0);});
      return list;
    }
    // Waits for a time on the shared clock, and for her if she changes shape.
    function* until(start){
      while(true){
        yield* turning();
        const left=opened+idle+start-clock;
        if(left<=0)return;
        yield Math.max(.004,Math.min(left,.1));
      }
    }

    // --- the script. Each yield waits that many seconds.
    function* story(){
      host.style.opacity="";
      // Only the loading screen fades. Fading the stage draws all of it again, and
      // so does taking something off the page.
      soon?.animate([{opacity:0}],{duration:300}).finished.finally(()=>{soon.style.visibility="hidden";}).catch(()=>{});
      scene.face(boss.id);scene.duel(strikes.length>0);
      find("raidtitle").textContent=boss.name;
      find("raidprize").innerHTML="Loot "+lootPictures(boss.loot);
      ghostAt=1-dealt/boss.health;health(true);
      const top=find("raidtop");
      top.animate([{opacity:0,transform:"translate(-50%,-12px)"},{opacity:1,transform:"translate(-50%,0)"}],{duration:380,fill:"forwards",easing:"ease-out"});
      move(.95,k=>scene.appear(k));
      yield .42;
      scene.roar();boom(.62,.75);
      find("raidmark")?.toggleAttribute("data-past",scene.form===2);
      yield .62;
      for(let i=0;i<3;i++)effects.play("tear",{group:"pour",delay:i*.035,gain:.75,rate:.8+.17*i+.05*Math.random(),pan:[-.45,.45,0][i]});
      const few=throws.length-stars.length,gap=(1.2+few*CARD_GAP)/Math.max(1,few);
      planned=[0];for(const t of throws)planned.push(planned.at(-1)+(t.star?STAR_TIME:Math.min(.4,gap)+(loud(t.pull)?EFFECT_TIME:0)));
      const fly=t=>{
        reached=Math.max(reached,place.get(faceKey(t.pull)));t.flying=true;
        scene.throwCard(cellsFor(t.pull),.5+.12*Math.random(),aim=>{
          if(stopped)return;
          scene.strike(aim,(t.crit?.85:.55)+Math.min(1,t.damage/200));hear("place",aim);hurt(t,aim);cry("light",aim,{gain:.42});
        },0,ELEMENTS[t.charge?"lightning":t.melt?"fire":t.cast]?.hex);
        hear("flick");
      };
      if(shared){
        // The same moment for everyone, however long this PC took to get here.
        opened=Math.max(0,((raid.startAt || began)-began)/1000)+1.04;
        for(const {t,start} of timetable()){
          yield* until(start);
          yield* inOrder(t);
          if(!t.star){fly(t);continue;}
          while(attacking())yield .03;
          yield* bigPull(t);
        }
        yield* until(span);
      }else for(const queue=[...throws];queue.length;){
        yield* turning();
        // A big pull would hide her attack, so ordinary cards go first.
        let n=0;
        if(queue[0].star && attacking()){n=queue.findIndex(t=>!t.star);n=Math.max(0,n);}
        const [t]=queue.splice(n,1);
        yield* inOrder(t);
        throwing=Math.max(throwing,placeOf.get(t));thrownAt=clock;
        if(t.star)yield* bigPull(t);
        else{
          fly(t);
          yield Math.min(.4,gap)*(.6+.8*Math.random())+(loud(t.pull)?EFFECT_TIME:0);
        }
      }
      while(throws.some(t=>!t.landed) || allies.some(a=>a.landed<a.cards.length) || strikes.some(s=>s.how==="hit" && !s.over)){yield .02;yield* turning();}
      // What the last cards did shows once he is out of the ice.
      while(scene.frozen)yield .02;
      yield* turning();
      dealt=plan.to;
      health(true);
      // The passives that pay you light up last.
      const paying=passives.filter(p=>raid.rewards?.[p.node.id] && !p.all);
      for(const p of paying){light(p,raid.rewards[p.node.id]);hear("place");yield Math.min(.3,1/paying.length);}
      if(paying.length)yield .5;
      if(!plan.kill){yield .95;return;}
      // The killing blow: hold, break apart, then the loot.
      freeze=.13;scene.shatter(scene.target(.2));boom(.8,1);
      // His last words may run on over the results.
      effects.hush("cry");effects.hush("last words");speaks=0;
      cry("fall",null,{delay:.4,gain:.55});cry("death",null,{group:"last words",gain:.7,rate:1});
      speaks=clock+7.2;
      top.animate([{opacity:1},{opacity:0}],{duration:260,delay:120,fill:"forwards"});
      yield .42;
      const [title,note,row]=banner.children;
      title.textContent=boss.name+" defeated";
      note.textContent=lootNames(boss.loot)+" won";
      row.innerHTML=lootPictures(boss.loot);
      banner.animate([{opacity:0,transform:"translate(-50%,-50%) scale(.86)"},{opacity:1,transform:"translate(-50%,-50%) scale(1)"}],{duration:260,fill:"forwards",easing:"cubic-bezier(.2,1.4,.4,1)"});
      [...row.children].forEach((img,i)=>img.animate([{opacity:0,transform:"translateY(90px) scale(.4) rotate(-14deg)"},{opacity:1,transform:"none"}],
        {duration:420,delay:90+i*80,fill:"both",easing:"cubic-bezier(.2,1.35,.4,1)"}));
      yield 1.9;
      banner.animate([{opacity:1},{opacity:0}],{duration:200,fill:"forwards"});
      move(.2,k=>scene.appear(1-k));
      yield .22;
    }
    // A big pull rises, turns to face the player, then hits the boss.
    function* bigPull(t){
      const cx=W()/2,slot=H()*.45,from=H()*1.2,hold=t.final?1.6:1;
      while(stageBusy())yield .02;
      move(.32,k=>{const e=ease(k);show(t,cx,from+(slot-from)*e,.3+.7*e,0,Math.cos((1-e)*tau*1.75));shade.style.opacity=.9*e;});
      shade.style.setProperty("--hit",t.colour);
      // The card needs the room of what is on her.
      debuffRow.dataset.away="";
      yield .32;
      hush=clock+hold+.25;
      effects.hush("cry");
      if(t.pull.cue)alerts.cue(t.pull.cue.key);
      t.caption.animate([{opacity:0,transform:"translate(-50%,14px) scale(.94)"},{opacity:1,transform:"translate(-50%,0)"}],{duration:200,easing:"ease-out",fill:"forwards"});
      move(hold,(k,s)=>show(t,cx,slot+Math.sin(s*2.6)*H()*.006,1+Math.exp(-s*9)*Math.cos(s*21)*.13,Math.sin(s*1.7)*.012));
      yield hold;
      t.caption.animate([{opacity:1,transform:"translate(-50%,0)"},{opacity:0,transform:"translate(-50%,-6px)"}],{duration:110,fill:"forwards"});
      const aim=scene.target(.45),[x,y]=scene.project(aim.at);
      move(.24,k=>{
        const back=Math.sin(Math.min(1,k*2.2)*Math.PI)*.12,e=k**2.4;
        show(t,cx+(x-cx)*e,slot+(y-slot)*e+back*H()*.12,(1+back)*(1-e)+.16*e,e*2.2*(x<cx?-1:1));
        shade.style.opacity=.9*(1-e);
      },()=>{
        t.node.style.opacity=bigBack.style.opacity=0;delete debuffRow.dataset.away;
        freeze=.09;
        const floored=scene.critical(aim);
        hurt(t,aim);boom(1.1,.8);
        // The last pull lands the killing blow, and that has his death cry.
        if(plan.kill && t===throws.at(-1))return;
        cry("hard",aim,{delay:.12,gain:.62});
        if(floored)cry("fall",aim,{delay:.42,gain:.5});
      });
      yield t.final?.45:.3;
    }
    const stageBusy=()=>moves.size>0;

    const tale=story();
    function frame(at){
      try{advance(at);}
      catch(error){console.error(error);stop();done();}
    }
    function advance(at){
      if(stopped)return;
      if(!host.isConnected)return stop();
      if(scene.lost){stop();return done();}
      if(cardHidden()){last=null;return;}
      // In a party a slow PC draws fewer pictures, but never runs slower.
      let dt=last===null?0:Math.min(shared?.1:.04,(at-last)/1000);
      // Whoever came in late, or looked away, runs faster until they are level
      // with the rest of the party.
      const behind=raid.live?(performance.now()-began)/1000-clock:0;
      chasing=behind>(chasing?.02:.15);
      if(chasing && last!==null)dt=Math.min(.25,(at-last)/1000*3,behind);
      last=at;clock+=dt;
      if(size.changed){size.changed=false;scene.resize();}
      // Hold the picture for a moment on the heaviest hits.
      const slow=freeze>0?0:1;
      freeze-=dt;
      for(const m of moves){
        m.t+=dt*slow;
        const k=Math.min(1,m.t/m.seconds);
        m.step(k,m.t);
        if(k===1){moves.delete(m);m.end?.();}
      }
      wait-=dt*slow;
      while(wait<=0){
        const {value,done:over}=tale.next();
        if(over){raid.meter=meter.result();stop();return done();}
        wait+=value;
      }
      if(scene.changing)idle+=dt;
      if(shared && opened>=0 && !scene.changing && clock-momentAt>=.03){momentAt=clock;barsTo(Math.max(0,Math.min(1,(clock-opened-idle)/span)));const was=dealt;steer();if(dealt!==was)health();}
      attackTime();throwAllies();barTime();everyoneUp();
      meter.tick(meterClock(),sumDealt);
      // The pale bar follows the real one, so each blow leaves a mark.
      const left=1-dealt/boss.health;
      ghostAt+=(left-ghostAt)*Math.min(1,dt*3.2);
      ghost.style.transform="scaleX("+Math.max(left,ghostAt).toFixed(4)+")";
      scene.frame(dt*slow || (freeze>0?.0001:0));
      frameId=requestAnimationFrame(frame);
    }
    function stop(){
      if(stopped)return;
      stopped=true;
      cancelAnimationFrame(frameId);
      events.abort();
      scene.close();effects.hush("pour");
      restRaid();
    }
    onCardVisibility(()=>{
      if(cardHidden() || stopped)return;
      cancelAnimationFrame(frameId);last=null;frameId=requestAnimationFrame(frame);
    },{signal:events.signal});
    run.pour={stop,plan,get clock(){return clock;}};
    // The first full picture takes longest. Draw it behind the loading screen.
    scene.face(boss.id);scene.frame(.0001);
    // A party starts at the moment the server chose.
    wait=Math.max(.12,((raid.startAt || 0)-performance.now())/1000);
    began=Math.min(performance.now(),raid.startAt || Infinity);
    frameId=requestAnimationFrame(frame);
  }
  // The live DPS panel of a raid. Times are seconds on the fight's own clock.
  // Like the meters in online games: one row for each player, most damage on
  // top. Opening a row shows only that player's packs.
  function damageMeter(party,length){
    const SPAN=2,EVERY=.1,line=[],graph=find("dpsgraph"),ink=graph.getContext("2d"),[nowText,meanText,peakText]=["dpsnow","dpsmean","dpspeak"].map(find);
    let w=0,h=0;
    new ResizeObserver(()=>{w=graph.clientWidth;h=graph.clientHeight;}).observe(graph);
    let first=null,latest=0,nextTick=0,nextSort=0;
    const list=find("dpsrows");
    list.innerHTML=party.map(({name,level,kinds})=>'<li><details'+(party.length===1?" open":"")+' name="uv-dps"><summary><i></i><span>'+levelTag(level)+esc(name)+'</span><b></b><em></em></summary><p></p>'+
      kinds.map(k=>'<div><i></i><span>'+esc(k.product.name)+'</span><b></b><em></em></div>').join("")+'</details></li>').join("");
    const cells=node=>["i","b","em"].map(tag=>node.querySelector(tag));
    const sides=party.map(({damage,kinds},i)=>{
      const row=list.children[i];
      return {row,box:row.firstElementChild,cells:cells(row.querySelector("summary")),note:row.querySelector("p"),damage:0,total:0,peak:0,recent:[],
        parts:[...row.querySelectorAll("div")].map((node,n)=>({cells:cells(node),part:kinds[n].damage/Math.max(1,damage),length:kinds[n].damage/Math.max(1,kinds[0].damage)}))};
    });
    const you=sides[0];
    // Too short a time would turn one lucky hit into a record.
    const average=side=>side.total/Math.max(1,latest-first);
    function rate({recent},now){
      while(recent.length && recent[0].at<=now-SPAN)recent.shift();
      return first===null?0:recent.reduce((n,h)=>n+h.damage,0)/Math.min(SPAN,Math.max(1,now-first));
    }
    function draw(){
      const d=Math.min(2,devicePixelRatio||1);
      if(!w || !h || !ink)return;
      if(graph.width!==Math.round(w*d)){graph.width=Math.round(w*d);graph.height=Math.round(h*d);}
      ink.setTransform(d,0,0,d,0,0);ink.clearRect(0,0,w,h);
      if(line.length<2)return;
      const x=i=>w*i/(line.length-1),y=v=>h-2-(h-6)*v/Math.max(1,you.peak);
      ink.beginPath();line.forEach((v,i)=>i?ink.lineTo(x(i),y(v)):ink.moveTo(0,y(v)));
      ink.strokeStyle="#ffb35c";ink.lineWidth=1.5;ink.lineJoin="round";ink.stroke();
      ink.lineTo(w,h);ink.lineTo(0,h);ink.closePath();ink.fillStyle="#e0532a55";ink.fill();
    }
    const fill=([bar,amount,share],length,damage,whole)=>{
      bar.style.transform="scaleX("+length.toFixed(3)+")";
      amount.textContent=numbers(Math.round(damage));share.textContent=percent(damage,whole);
    };
    function paint(at){
      const all=sides.reduce((n,s)=>n+s.damage,0),most=Math.max(1,...sides.map(s=>s.damage));
      nowText.textContent=numbers(Math.round(you.now || 0));
      meanText.textContent="Average "+numbers(first===null?0:Math.round(average(you)));
      peakText.textContent="Peak "+numbers(Math.round(you.peak));
      for(const side of sides){
        fill(side.cells,side.damage/most,side.damage,all);
        if(!side.box.open)continue;
        // Your own average and peak are already in large above.
        side.note.textContent=side===you?"":numbers(Math.round(side.now || 0))+" DPS · peak "+numbers(Math.round(side.peak));
        for(const {cells,part,length} of side.parts)fill(cells,side.damage?length:0,side.damage*part,side.damage);
      }
      // Now and then, so a row doesn't slip away under the mouse.
      if(at>=nextSort){
        nextSort=at+1;
        [...sides].sort((a,b)=>b.damage-a.damage).forEach((side,i)=>{side.row.style.order=i;});
      }
      draw();
    }
    paint(0);
    return {
      hit(at,damage,who=0){
        const side=sides[who];
        first??=at;latest=at;side.total+=damage;side.recent.push({at,damage});
        if(who)side.damage=side.total;
      },
      tick(at,dealt){
        if(at<nextTick)return;
        nextTick=at+EVERY;
        you.damage=Math.min(party[0].damage,dealt);
        for(const side of sides){side.now=rate(side,at);side.peak=Math.max(side.peak,side.now);}
        if(first!==null)line.push(you.now);
        paint(at);
      },
      result(){
        if(first===null)return null;
        // Your own result is counted like the leaderboard's, so both show one number.
        const each=sides.map(side=>{
          const mean=side===you?side.total/length:average(side);
          return {average:Math.round(mean),peak:Math.round(Math.max(side.peak,mean))};
        });
        return {...each[0],party:each};
      }
    };
  }
  function pourLoot(host,pulls,packs,alerts,done){
    const canvases=[...host.querySelectorAll("canvas")],[floor,under,over]=canvases.map(c=>c.getContext("2d"));
    let g=under;
    const plan=pourPlan(pulls),{hits,shown,windup,flow,times}=plan;
    const W=host.clientWidth,H=host.clientHeight,density=Math.min(1.5,devicePixelRatio||1);
    if(!floor || !under || !over || !W || !H){queueMicrotask(done);return {stop(){}};}
    for(const canvas of canvases){canvas.width=Math.round(W*density);canvas.height=Math.round(H*density);}
    const rand=seeded(pulls.length*31+packs.length),between=(a,b)=>a+(b-a)*rand();
    const cx=W/2,ground=H*.965,mouth=H*.83,gravity=H*2.35;
    const cardH=Math.min(150,Math.max(78,H*.175)),cardW=cardH*2/3,bigH=H*.5;
    const events=new AbortController();
    let frameId=0,last=null,begun,ready=false,clock=0,freeze=0,flash=0,stopped=false,struck=false;

    const loadImage=src=>{const img=new Image();img.src=src;return img.decode().then(()=>img);};
    // --- the cards. Every one is the app's own print, front and back. Each
    // sits on its own layer, so moving it never redraws it.
    const deck=find("pourcards"),stage=find("pourstars");
    deck.style.setProperty("--star",cardW+"px");
    const wrapCard=html=>'<span class="uv-pour-star">'+html+'</span>';
    const fromJester=pull=>pull.origin.pack.product===jesterPack;
    const posture=(x,y,scale,turn,face=1)=>"translate("+x.toFixed(1)+"px,"+y.toFixed(1)+"px) translate(-50%,-50%) rotate("+turn.toFixed(4)+"rad) scale("+
      (scale*Math.max(.04,Math.abs(face))).toFixed(4)+","+scale.toFixed(4)+")";
    function pose(node,...place){node.style.opacity=1;node.style.transform=posture(...place);}
    // Work out a card's whole flight when it leaves, then hand it to the
    // compositor. Moving cards by hand would restyle every print each frame.
    const flights=new Set(),landings=[];
    let pace=1;
    function fly(b){
      const back=b.hit?null:b.jester || spareBacks.pop();
      const front=[],reverse=[],limit=[cardW*.4,W-cardW*.4],dt=1/60;
      let t=0,land=0,step=0;
      const frame=(x,y,scale,turn,face)=>{
        const transform=posture(x,y,scale,turn,face);
        front.push({transform,opacity:back && face<0?0:1,at:t});
        if(back)reverse.push({transform,opacity:face<0?1:0,at:t});
      };
      while(t<6){
        if(step++%2===0)frame(b.x,b.y,b.size/b.full,b.turn,b.hit?1:Math.cos(b.flip));
        t+=dt;
        b.vy+=gravity*dt;
        // Cards flutter on the way down instead of dropping like stones.
        if(b.vy>0){b.vy-=b.vy*1.5*dt;b.x+=Math.sin(t*5+b.sway)*W*.035*dt;}
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.turn+=b.roll*dt;b.flip+=b.spin*dt;
        if(b.shrink)b.size+=(b.shrink-b.size)*Math.min(1,dt*7);
        if(b.x<limit[0] || b.x>limit[1]){b.x=Math.min(limit[1],Math.max(limit[0],b.x));b.vx*=-.45;}
        if(b.vy<=0 || b.y<(land=ground-heap[columnAt(b.x)]*.92))continue;
        landings.push({at:clock+t,x:b.x});
        if(b.bounced || b.vy<=H*.85 || rand()>=.6)break;
        b.bounced=true;b.vy*=-.24;b.vx*=.6;b.roll*=.5;
      }
      // Land face up at whatever angle it fell.
      frame(b.x,land || b.y,b.size/b.full,b.turn,1);
      raise(b.x,1);
      const run=(node,frames)=>{
        const move=node.animate(frames.map(({at,...rest})=>({...rest,offset:Math.min(1,at/t)})),{duration:t*1000,fill:"forwards"});
        move.playbackRate=pace;
        flights.add(move);
        return move;
      };
      run(b.node,front).onfinish=event=>{
        flights.delete(event.target);
        if(!back)return;
        flights.delete(turnover);
        turnover.cancel();
        if(!b.jester)spareBacks.push(back);
      };
      const turnover=back && run(back,reverse);
    }
    function setPace(rate){
      if(rate===pace)return;
      pace=rate;
      for(const move of flights)move.playbackRate=rate;
    }
    const glows=new Map();
    function light(colour,x,y,w,h,alpha){
      if(alpha<.01)return;
      let sprite=glows.get(colour);
      if(!sprite){
        sprite=document.createElement("canvas");sprite.width=sprite.height=128;
        const c=sprite.getContext("2d"),fade=c.createRadialGradient(64,64,0,64,64,64);
        fade.addColorStop(0,colour);fade.addColorStop(.22,colour+"9c");fade.addColorStop(.55,colour+"2e");fade.addColorStop(1,colour+"00");
        c.fillStyle=fade;c.fillRect(0,0,128,128);
        glows.set(colour,sprite);
      }
      g.globalAlpha=Math.min(1,alpha);
      g.drawImage(sprite,x-w/2,y-h/2,w,h);
      g.globalAlpha=1;
    }
    const place=(c,x,y,turn,sx,sy)=>{
      const cos=Math.cos(turn)*density,sin=Math.sin(turn)*density;
      c.setTransform(cos*sx,sin*sx,-sin*sy,cos*sy,x*density,y*density);
    };
    const flat=c=>c.setTransform(density,0,0,density,0,0);

    // --- the heap. Columns track how high the loot has piled up.
    const columns=64,heap=new Float32Array(columns);
    const columnAt=x=>Math.min(columns-1,Math.max(0,Math.floor(x/W*columns)));
    function settle(body){
      const {x,size,kind}=body,column=columnAt(x),y=ground-heap[column]*.92;
      const squash=between(.6,.94),turn=between(-1.25,1.25);
      if(kind==="wrap"){
        place(floor,x,y,turn,1,squash);
        floor.drawImage(body.image,...body.crop,-body.w/2,-size/2,body.w,size);
        floor.fillStyle="#08050666";floor.fillRect(-body.w/2,-size/2,body.w,size);
        flat(floor);
      }
      raise(x,.5);
    }
    // Leave a crater around the mouth so the fountain is never buried.
    function raise(x,amount){
      const column=columnAt(x),crater=.28+.72*Math.min(1,Math.abs(x-cx)/(W*.17));
      for(let i=-4;i<=4;i++){
        const n=column+i;
        if(n>=0 && n<columns)heap[n]=Math.min(H*.27,heap[n]+cardH*.062*crater*Math.exp(-i*i/7)*amount);
      }
    }

    // --- what is in the air
    const bodies=[],sparks=[];
    function launch(body,apex,spread){
      const vy=-Math.sqrt(2*gravity*apex),flight=-vy/gravity*2;
      fly({x:cx+between(-W*.025,W*.025),y:mouth,vy,vx:spread/flight,turn:between(-.5,.5),roll:between(-3.2,3.2),
        flip:between(0,tau),spin:between(5,13)*(rand()<.5?-1:1),sway:between(0,tau),...body});
    }
    // Two draws make the middle likelier, so the jet stays dense.
    const spread=(width=.98)=>(rand()+rand()-1)*W*width;
    function spark(colour,x,y,speed,angle,life,size){
      if(sparks.length<420)sparks.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,age:0,life,size,colour});
    }
    const embers=["#ffb54a","#ffe2a0","#ff7a2c"];
    function spout(n,power=1){
      for(let i=0;i<n;i++)spark(embers[i%3],cx+between(-W*.03,W*.03),mouth,between(.6,1.55)*H*power,-Math.PI/2+between(-.42,.42),between(.45,1.05),between(5,15));
    }

    // --- sealed packs in the opening pile
    const pile=[],pileH=H*.27,counts=new Map();
    for(const {product} of packs)counts.set(product.id,(counts.get(product.id)||0)+1);
    {
      // Show every type, then fill the pile in proportion.
      const ids=[...counts.keys()],wanted=Math.min(18,packs.length);
      while(ids.length<wanted)ids.push(packs[Math.floor(ids.length*packs.length/wanted)].product.id);
      ids.slice(0,18).reverse().forEach((id,i,all)=>{
        const n=all.length,side=i%2?1:-1,out=i===n-1?0:side*(.18+.82*(1-i/n))*Math.min(W*.2,n*cardW*.16);
        const entry={image:null,w:pileH/1.62,x:cx+out,y:mouth-pileH*.18+Math.abs(out)*.16-between(0,pileH*.1),
          turn:out/(W*.55)+between(-.13,.13),from:side*W*between(.42,.62),delay:i*.62/Math.max(6,n),landed:false};
        loadImage("rank-coins/shop-"+id+".png").then(img=>{entry.image=img;entry.w=pileH*img.naturalWidth/img.naturalHeight;}).catch(()=>{});
        pile.push(entry);
      });
    }

    let poured=0,shownHits=0,wonWorth=0,hush=0;
    const tally=pourCounter(plan,pulls),count=force=>tally(clock,poured,shownHits,wonWorth,force);

    // --- sound: the packs tearing and the cards flowing out. A big pull plays
    // only its filter sound, or the player's replacement, while it is on show.
    alerts.ready(hits.map(pull=>pull.cue));
    const sound=pourChatter(),chatter=(kind,x)=>{if(clock>=hush)sound(kind,(x-cx)/W*2,clock);};

    function burst(){
      struck=true;freeze=.08;flash=1;
      effects.play("boom",{group:"pour"});
      for(let i=0;i<3;i++)effects.play("tear",{group:"pour",delay:i*.035,gain:.75,rate:.8+.17*i+.05*Math.random(),pan:[-.45,.45,0][i]});
      jolt(host);
      // Each wrapper splits along its seam and tumbles clear.
      for(const pack of pile)if(pack.image){
        const {naturalWidth:iw,naturalHeight:ih}=pack.image,cut=.16;
        for(const top of [true,false]){
          const angle=-Math.PI/2+between(-1.15,1.15),speed=between(.75,1.35)*H*(top?1.15:.85);
          bodies.push({kind:"wrap",image:pack.image,crop:top?[0,0,iw,ih*cut]:[0,ih*cut,iw,ih*(1-cut)],w:pack.w*.8,size:pileH*.8*(top?cut:1-cut),
            x:pack.x,y:pack.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,turn:pack.turn,roll:between(-7,7),flip:0,spin:0,sway:0});
        }
      }
      spout(150,1.15);
      for(let i=0;i<opening;i++)emit();
    }
    function emit(){
      const pull=shown[poured++];
      if(!pull)return;
      prepare(nodes.get(pull));
      launch({node:nodes.get(pull),full:cardH,size:cardH*between(.9,1.1),jester:jesterBacks.get(pull)},H*between(.34,.8),spread());
      chatter("flick",cx);
    }

    // --- the big pulls
    const stars=hits.map((pull,i)=>({pull,at:times[i],final:i===hits.length-1,
      colour:burstColours(pull.item,pull.rank,burstStrength(pull.item,pull.rank) || .38)[0],struck:false,done:false}));
    const slotY=H*.42;
    // Build every print in one go. The card styles look at what surrounds them,
    // so adding, removing or renaming anything later would restyle them all.
    stage.style.setProperty("--star",bigH*2/3+"px");
    stage.innerHTML=stars.map(({pull:p})=>wrapCard(card(p.item,p.rank,false,""))).join("")+wrapCard(cardBack())+
      stars.map(({pull:p,colour})=>'<div class="uv-pour-hit" style="--hit:'+colour+'"><strong>'+esc(p.item.name)+'</strong><span>'+
        esc(faceName(p.item,p.rank))+(p.worth>0?" · "+worthMoney(p.worth):"")+'</span></div>').join("");
    stars.forEach((star,i)=>{
      star.node=stage.children[i];
      star.caption=stage.children[stars.length+1+i];
    });
    const bigBack=stage.children[stars.length],flipped=shown.filter(fromJester);
    deck.innerHTML=shown.map(p=>wrapCard(card(p.item,p.rank,false,""))).join("")+wrapCard(cardBack(true)).repeat(BACKS)+
      wrapCard(cardBack(true,true)).repeat(flipped.length);
    const nodes=new Map(shown.map((pull,i)=>[pull,deck.children[i]]));
    const spareBacks=[...deck.children].slice(shown.length,shown.length+BACKS);
    const jesterBacks=new Map(flipped.map((pull,i)=>[pull,deck.children[shown.length+BACKS+i]]));
    // Laying out and drawing a print for the first time is slow, so every card
    // starts undrawn. Prepare the big pulls and the first wave before the show
    // and the rest a few at a time, always ahead of the pour. Each is drawn
    // once too faint to see, then hidden again.
    const opening=Math.ceil(shown.length*.13);
    const waiting=[...[...stage.children].slice(0,stars.length+1),...spareBacks,...jesterBacks.values(),...[...deck.children].slice(0,shown.length)];
    const firstWave=waiting.length-shown.length+opening,prepared=new Set(),drying=[];
    function prepare(node){
      if(prepared.has(node))return;
      const i=prepared.size;
      prepared.add(node);
      node.dataset.drawn="";
      node.style.transform=posture(W*(.1+.8*(i*.618%1)),H*(.25+.5*(i*.382%1)),1,0);
      node.style.opacity=.004;
      drying.push({node,frames:0});
    }
    let queued=0;
    function rehearse(budget){
      while(drying.length && drying[0].frames>=8)drying.shift().node.style.opacity=0;
      for(const card of drying)card.frames++;
      const start=performance.now();
      while(queued<waiting.length && performance.now()-start<budget){
        const node=waiting[queued++];
        prepare(node);
        // Lay this card out now, so its real cost counts towards the budget.
        void node.firstElementChild.offsetHeight;
      }
    }
    // Foil is printed at the card's real size, so those need their layout now.
    for(const node of waiting)if(node.querySelector(".uv-engrave canvas,.uv-seal"))node.dataset.drawn="";
    applyPrints(host);
    function drawStar(star){
      const t=clock-star.at,rise=.34,hold=star.final?1.5:plan.hold;
      if(t<0 || star.done)return;
      if(!star.struck && t<rise){
        // Climb with a fast flip that slows to face the player.
        const k=t/rise,ease=1-(1-k)**3,turnFace=Math.cos((1-ease)*tau*1.75);
        const y=mouth+(slotY-mouth)*ease;
        star.node.style.opacity=bigBack.style.opacity=0;
        pose(turnFace>0?star.node:bigBack,cx,y,.3+.7*ease,0,turnFace);
        g.globalCompositeOperation="lighter";
        light(star.colour,cx,(y+mouth)/2,W*.13,(mouth-y)*1.5+80,.75);
        g.globalCompositeOperation="source-over";
        return;
      }
      if(!star.struck){
        star.struck=true;freeze=.075;bigBack.style.opacity=0;hush=clock+hold;
        shownHits++;wonWorth+=star.pull.worth;count(true);
        if(star.pull.cue)alerts.cue(star.pull.cue.key);
        jolt(host);
        const n=star.final?90:42;
        for(let i=0;i<n;i++)spark(i%3?star.colour:"#ffffff",cx,slotY,between(.35,1.25)*H,rand()*tau,between(.4,1),between(5,14));
        star.caption.animate([{opacity:0,transform:"translate(-50%,14px) scale(.94)"},{opacity:1,transform:"translate(-50%,0)"}],
          {duration:200,easing:"ease-out",fill:"forwards"});
      }
      const held=t-rise;
      if(held>hold){
        star.done=true;
        star.caption.animate([{opacity:1,transform:"translate(-50%,0)"},{opacity:0,transform:"translate(-50%,-6px)"}],{duration:120,fill:"forwards"});
        fly({hit:true,node:star.node,full:bigH,size:bigH,shrink:cardH*1.15,x:cx,y:slotY,vy:-H*.28,vx:spread(.5)/.9,
          turn:0,roll:between(-2.4,2.4),flip:0,spin:0,sway:0});
        return;
      }
      // Overshoot, settle, then drift while it is on show.
      const punch=Math.exp(-held*9)*Math.cos(held*21)*.13,drift=Math.sin(held*2.6)*H*.006;
      const fade=Math.min(1,held/.08);
      g.fillStyle="rgba(5,3,6,"+(.42*fade).toFixed(3)+")";g.fillRect(0,0,W,H);
      g.globalCompositeOperation="lighter";
      const pulse=.72+.28*Math.exp(-held*5);
      light(star.colour,cx,slotY,H*1.75*pulse,H*1.45*pulse,.95);
      light("#ffffff",cx,slotY,H*1.05,H*1.05,.9*Math.exp(-held*7));
      // Slow rays behind the card.
      g.translate(cx,slotY);
      const rays=star.final?16:10;
      beams(star.colour,rays,H*.72,(star.final?.42:.28)*fade,i=>i*tau/rays+held*.35);
      g.globalCompositeOperation="source-over";
      flat(g);
      ring(cx,slotY,held,star.colour);
      pose(star.node,cx,slotY+drift,1+punch,Math.sin(held*1.7)*.012);
    }
    // Soft wedges of light. The fade is shared, and two widths blur the edges.
    function beams(colour,n,reach,alpha,angle){
      if(alpha<.01)return;
      const fade=g.createRadialGradient(0,0,0,0,0,reach);
      fade.addColorStop(0,colour);fade.addColorStop(.45,colour+"66");fade.addColorStop(1,colour+"00");
      g.fillStyle=fade;g.globalAlpha=Math.min(1,alpha)*.5;
      for(const width of [.085,.05,.022])for(let i=0;i<n;i++){
        const a=angle(i),half=width*(.75+.5*Math.abs(Math.sin(i*2.4)));
        g.beginPath();g.moveTo(0,0);
        g.lineTo(Math.cos(a-half)*reach*1.2,Math.sin(a-half)*reach*1.2);g.lineTo(Math.cos(a+half)*reach*1.2,Math.sin(a+half)*reach*1.2);g.fill();
      }
      g.globalAlpha=1;
    }
    function ring(x,y,t,colour){
      const k=t/.42;
      if(k>=1)return;
      g.globalCompositeOperation="lighter";g.strokeStyle=colour;
      const reach=1-(1-k)**3;
      for(const [width,alpha] of [[70,.1],[38,.14],[16,.22],[4,.6]]){
        g.globalAlpha=alpha*(1-k)**1.6;g.lineWidth=width*(.35+.65*(1-k));
        g.beginPath();g.ellipse(x,y,H*(.15+.85*reach),H*(.1+.56*reach),0,0,tau);g.stroke();
      }
      g.globalAlpha=1;g.globalCompositeOperation="source-over";
    }

    function drawPile(){
      const strain=clamp01((clock-.62)/(windup-.62)),squeeze=smooth(windup-.16,windup-.02,clock);
      g.globalCompositeOperation="lighter";
      light("#ffb14a",cx,mouth,W*(.22+.5*strain),H*(.2+.75*strain),.18+.72*strain**2);
      // Light escapes between the packs before they give way.
      g.translate(cx,mouth-pileH*.15);
      beams("#ffce7a",11,H*(.3+.6*strain),.75*strain**2*(.85+.15*Math.sin(clock*23)),i=>-Math.PI*(i+.5)/11+Math.sin(clock*3+i*2)*.07);
      g.globalCompositeOperation="source-over";flat(g);
      for(const [i,pack] of pile.entries()){
        const k=clamp01((clock-pack.delay)/.34);
        if(!k)continue;
        if(k===1 && !pack.landed){pack.landed=true;chatter("place",pack.x);}
        const ease=1-(1-k)**3,shake=6*strain**2;
        const x=pack.x+pack.from*(1-ease)+Math.sin(clock*71+i*2.1)*shake;
        const y=pack.y-Math.sin(Math.PI*k)*H*.2+(1-ease)*H*.16+Math.cos(clock*63+i*3.3)*shake*.7+pileH*.05*squeeze;
        if(!pack.image)continue;
        place(g,x,y,pack.turn+(1-ease)*Math.sign(pack.from)*1.4+Math.sin(clock*57+i)*.02*strain,1+.05*squeeze,1-.09*squeeze);
        g.drawImage(pack.image,-pack.w/2,-pileH/2,pack.w,pileH);
        flat(g);
      }
    }

    function step(dt){
      // Feed the jet in uneven gulps, one for each group of packs.
      if(struck){
        const u=clamp01((clock-windup)/flow),gulp=u+.018*Math.sin(u*tau*7)*(u<1);
        const due=Math.ceil(shown.length*Math.min(1,.13+.87*gulp));
        while(poured<due && poured<shown.length)emit();
        if(u<1 && rand()<dt*90)spout(3);
      }
      for(let i=bodies.length-1;i>=0;i--){
        const b=bodies[i];
        b.vy+=gravity*dt;
        // Cards flutter on the way down instead of dropping like stones.
        if(b.vy>0){b.vy-=b.vy*1.5*dt;b.x+=Math.sin(clock*5+b.sway)*W*.035*dt;}
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.turn+=b.roll*dt;b.flip+=b.spin*dt;
        if(b.x<cardW*.4 || b.x>W-cardW*.4){b.x=Math.min(W-cardW*.4,Math.max(cardW*.4,b.x));b.vx*=-.45;}
        if(b.vy>0 && b.y>=ground-heap[columnAt(b.x)]*.92){
          if(!b.bounced && b.vy>H*.85 && rand()<.6){
            b.bounced=true;b.vy*=-.24;b.vx*=.6;b.roll*=.5;
          }else{
            settle(b);
            bodies[i]=bodies.at(-1);bodies.pop();
          }
          chatter("place",b.x);
        }
      }
      for(let i=landings.length-1;i>=0;i--)if(landings[i].at<=clock){
        chatter("place",landings[i].x);
        landings[i]=landings.at(-1);landings.pop();
      }
      for(let i=sparks.length-1;i>=0;i--){
        const s=sparks[i];
        s.age+=dt;
        if(s.age>=s.life){sparks[i]=sparks.at(-1);sparks.pop();continue;}
        s.vy+=gravity*.42*dt;s.vx*=1-1.1*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
      }
    }
    function draw(){
      for(const layer of [over,under]){flat(layer);layer.clearRect(0,0,W,H);}
      g=under;
      if(!struck)return drawPile();
      const jet=1-smooth(windup+flow-.25,windup+flow+.5,clock),flicker=.86+.14*Math.sin(clock*31)*Math.sin(clock*19);
      g.globalCompositeOperation="lighter";
      light("#ff9d35",cx,mouth,W*.62,H*.62,.62*jet*flicker+.12);
      light("#ffe0a0",cx,mouth-H*.22,W*.12,H*.95,.62*jet*flicker);
      g.globalCompositeOperation="source-over";
      for(const b of bodies){
        place(g,b.x,b.y,b.turn,1,1);
        g.drawImage(b.image,...b.crop,-b.w/2,-b.size/2,b.w,b.size);
      }
      flat(g);
      g=over;
      g.globalCompositeOperation="lighter";
      for(const s of sparks){
        const k=1-s.age/s.life;
        light(s.colour,s.x,s.y,s.size*(.6+k),s.size*(.6+k),k);
      }
      g.globalCompositeOperation="source-over";
      if(clock-windup<.6)ring(cx,mouth-H*.08,clock-windup,"#ffd287");
      for(const star of stars)drawStar(star);
      if(flash>.01){
        g.fillStyle="rgba(255,246,222,"+(.82*flash).toFixed(3)+")";g.fillRect(0,0,W,H);
      }
    }
    function frame(now){
      try{advance(now);}
      catch(error){console.error(error);stop();done();}
    }
    function advance(now){
      if(stopped)return;
      if(!host.isConnected)return stop();
      if(cardHidden()){last=null;setPace(0);return;}
      if(!ready){
        // Let the prints and their foil finish before anything moves.
        begun??=now;
        light("#ffb14a",cx,mouth,W*.22,H*.2,.1);
        rehearse(9);
        const wet=queued<firstWave || drying.some(card=>card.frames<2) && queued===firstWave ||
          deck.querySelector('.uv-card:not([data-print="standard"],.uv-printed)');
        if(now-begun<900 && (now-begun<250 || wet)){frameId=requestAnimationFrame(frame);return;}
        ready=true;
        effects.play("riser",{group:"pour"});
      }
      let dt=last===null?0:Math.min(.04,(now-last)/1000);
      last=now;
      flash*=Math.exp(-dt*11);
      if(freeze>0){
        // Hold the picture for a moment on each hit.
        freeze-=dt;dt=0;
      }
      clock+=dt;
      if(!struck && clock>=windup)burst();
      // The rest of the loot slows down around the best pull.
      const star=stars.at(-1),slow=star.struck && !star.done?.35:1;
      setPace(freeze>0 && (star.struck || clock<windup+.1)?0:slow);
      rehearse(3);
      if(dt)step(dt*slow);
      count();
      draw();
      if(clock>=plan.end && !flights.size || clock>=plan.end+.8)return finish();
      frameId=requestAnimationFrame(frame);
    }
    function stop(){
      if(stopped)return;
      stopped=true;
      cancelAnimationFrame(frameId);events.abort();
      for(const move of flights)move.cancel();
      flights.clear();
      effects.hush("pour");
      glows.clear();
    }
    function finish(){count(true);stop();done();}
    onCardVisibility(()=>{
      if(cardHidden() || stopped)return;
      cancelAnimationFrame(frameId);last=null;frameId=requestAnimationFrame(frame);
    },{signal:events.signal});
    count(true);
    frameId=requestAnimationFrame(frame);
    return {stop,get clock(){return clock;},get airborne(){return flights.size;},plan};
  }

  // A sealed sleeve is two continuous sheets stretched over a stack. Both
  // taper to the same edge. Duplicated vertices at the notch let the strip
  // lift independently while a tear travels from either end of the seam.
  // All wrappers share the same geometry. Upload it to each context once.
  let packMesh;
  function sleeveMesh(cols=128,rows=144,strip=16) {
    const vertices=[],triangles=[];
    // The folded strip shares the back's UV grid, so both ends are
    // pressed into the crimps and split at the same notch during a tear.
    for(const face of [1,-1,-2])for(const cap of [1,0]){
      const fin=face===-2,side=Math.sign(face),across=fin?cols/4:cols;
      const n=cap?strip:rows,first=vertices.length/10;
      for(let j=0;j<=n;j++)for(let i=0;i<=across;i++){
        const u=(fin?across+i:i)/cols,t=j/n,x=u-.5;
        const tear=.078+.0023*Math.sin(137*u)+.0016*Math.sin(271*u+.7);
        const v=cap ? t*tear : tear+t*(1-tear);
        const end=Math.min(v,1-v),edge=.5-Math.abs(x);
        const crimp=smooth(.048,.155,end);
        const rim=smooth(0,.052,edge);
        const curve=Math.sqrt(Math.max(0,1-Math.pow(1-Math.min(1,edge/.04),2)));
        const puff=crimp*curve;
        // The card faces hold the film taut. Keep a shallow gather at each corner.
        const corner=(1-smooth(.075,.16,end))*(1-smooth(.018,.135,edge));
        const wrinkle=.00044*Math.sin(48*edge-38*end)*corner;
        const film=.0405+.0026*(1-4*x*x)+.0005*Math.sin(x*6+v*3);
        const lip=1-i/across;
        const fold=fin ? .00055+crimp*(.012*lip+.008*Math.sin(Math.PI*lip)+.006*lip**9) : 0;
        const z=side*(puff*(film+wrinkle)+.0014*rim*(1-crimp)+fold);
        const width=1-.033*crimp;
        const serration=.0035*((i%2)-.5)*(1-smooth(0,.007,end));
        vertices.push(x*width,(.5-v)*1.62+serration,z,u,v,face,cap,0,0,0);
        if(i&&j){
          const a=first+(j-1)*(across+1)+i-1,b=a+across+1;
          triangles.push(a,b,a+1,a+1,b,b+1);
        }
      }
      // Both tangents include the wavy tear line. Ignoring its vertical
      // component made the cut appear as long wrinkles across the print.
      for(let j=0;j<=n;j++)for(let i=0;i<=across;i++){
        const k=10*(first+j*(across+1)+i),line=10*(across+1);
        const l=i===0?k:k-10,r=i===across?k:k+10,top=j===0?k:k-line,bot=j===n?k:k+line;
        const ax=vertices[r]-vertices[l],ay=vertices[r+1]-vertices[l+1],az=vertices[r+2]-vertices[l+2];
        const bx=vertices[top]-vertices[bot],by=vertices[top+1]-vertices[bot+1],bz=vertices[top+2]-vertices[bot+2];
        const factor=side/(ax*by-ay*bx);
        vertices[k+7]=(ay*bz-az*by)*factor;
        vertices[k+8]=(az*bx-ax*bz)*factor;
        vertices[k+9]=side;
      }
    }
    return {points:new Float32Array(vertices),faces:new Uint16Array(triangles)};
  }

  // The two supplied prints are read from local resources only. The HTML
  // preview embeds the same images in its stylesheet for offline use.
  let wrapperImages,cowSheet;
  async function loadWrapperImages(wrap) {
    if(wrapperImages)return wrapperImages;
    const load=async()=>{
      let urls;
      if(window.chrome?.webview){
        const data=await webviewJson({type:"poe2-pack-art"},5000,"Wrapper art unavailable");
        urls=[data.front,data.back];
      }else{
        urls=Array.from(wrap.querySelectorAll(".uv-wrap-image"),node=>
          getComputedStyle(node).backgroundImage.match(/url\("(data:image\/(?:webp|jpeg);base64,[^"]+)"\)/)?.[1]);
      }
      return Promise.all(urls.map(async src=>{
        if(!src)throw Error("Missing wrapper print");
        const img=new Image();img.src=src;await img.decode();return img;
      }));
    };
    wrapperImages=load().catch(error=>{wrapperImages=null;throw error;});
    return wrapperImages;
  }

  // One transparent print plate for each wrapper. The table and
  // software fallback share the same artwork as the deforming WebGL mesh.
  const wrapperPlates=new Map();
  // Centre the stamped Mirror and its moving reflection on the same point.
  const mirrorCentre=438;
  function mirrorFace(emblem){
    const dust=Array.from({length:204},(_,i)=>{
      const x=44+(i*197%512),y=87+(i*i*41+i*123)%733;
      return `<circle cx="${x}" cy="${y}" r="${.42+(i%7)*.2}" opacity="${.18+(i%5)*.14}"/>`;
    }).join("");
    const crest=[1,-1].map(s=>`<g transform="scale(1 ${s})" stroke="url(#alloy)" fill="none">
      <path stroke-width="2" d="M-155 -295L-105 -295L0 -190L105 -295H155M-200 -290H-136L0 -154L136 -290H200"/>
      <path d="M-177 -303H-126L0 -177L126 -303H177 M-193 -297H-131L0 -166L131 -297H193"/>
      <path d="M0 -342L26 -295L0 -242L-26 -295Z" fill="#131333" stroke-width="3"/>
      <path d="M0 -327L16 -295L0 -267L-16 -295Z" fill="url(#ice)"/>
      <path d="M0 -325V-268L15 -295Z" fill="#fff" opacity=".47" stroke="none"/>
      <path d="M-63 -295H-43L-34 -303L-26 -295L-34 -287L-43 -295 M63 -295H43L34 -303L26 -295L34 -287L43 -295"/>
    </g>`).join("");
    return `<defs>
      <radialGradient id="deep" cx=".5" cy=".45" r=".58">
        <stop stop-color="#030719"/><stop offset=".39" stop-color="#243460"/>
        <stop offset=".49" stop-color="#1e2860"/><stop offset=".62" stop-color="#080e25"/>
        <stop offset=".84" stop-color="#111134"/><stop offset="1" stop-color="#020516"/>
      </radialGradient>
      <linearGradient id="ice" x1="0" y1=".1" x2=".96" y2=".85">
        <stop stop-color="#153c78"/><stop offset=".18" stop-color="#80bcff"/><stop offset=".31" stop-color="#ecfbff"/>
        <stop offset=".52" stop-color="#6c69d2"/><stop offset=".7" stop-color="#3ddbe5"/><stop offset="1" stop-color="#796da4"/>
      </linearGradient>
    </defs>
    <rect width="600" height="975" fill="url(#deep)"/>
    <g fill="#cdefff">${dust}</g>
    <g transform="translate(300 ${mirrorCentre})">
      ${crest}
      ${emblem?`<image href="${emblem}" x="-300" y="-306" width="600" height="600"/>`:""}
    </g>`;
  }

  // Three printed poses share one texture. The charms sit just below the
  // buckle, which shifts a little with the jester's weight in each pose.
  let jesterImages;
  function loadJesterArt(){
    return jesterImages??=loadPoe2Script("rank-coins/sixty-seven.js").then(async()=>{
      const art=window.SSEJesterArt;
      const poses=[["front",335],["level",306],["left",273]];
      const sheet=`<svg xmlns="http://www.w3.org/2000/svg" width="2448" height="1020" viewBox="0 0 1800 750">
        <defs><radialGradient id="amber"><stop stop-color="#ff9416"/><stop offset="1" stop-color="#ff6200" stop-opacity="0"/></radialGradient></defs>
        ${poses.map(([name,buckle],i)=>`<g transform="translate(${i*600} 0)">
          <image href="${art[name]}" width="600" height="750" preserveAspectRatio="none"/>
          ${[-1,1].map(side=>`<g transform="translate(${buckle} 577) scale(${-side} 1)">
            <ellipse cx="-43" cy="83" rx="70" ry="66" fill="url(#amber)"/>
            <path d="M-12 0L-45 41" stroke="#351502" stroke-width="7"/>
            <path d="M-12 0L-45 41" stroke="#ffd581" stroke-dasharray="4 2" stroke-width="4"/>
            <image href="${window.SSEResin || ""}" x="-102" y="8" width="109" height="109"/>
          </g>`).join("")}
        </g>`).join("")}
      </svg>`;
      const src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(sheet);
      dialog.style.setProperty("--jester-strip",'url("'+src+'")');
      dialog.style.setProperty("--jester-hand",'url("'+art.back+'")');
      // The first 67 card uses a separate paired SVG. Decode it while sealed.
      if(window.SSEResin)decode(resinPrint()).catch(()=>{});
      return Promise.all([src,art.back].map(async url=>{
        const img=new Image();img.src=url;await img.decode();return img;
      }));
    }).catch(error=>{jesterImages=null;throw error;});
  }

  function foilPlate(product,emblem="") {
    const cow=product===cowPack;
    const sun=product.orb==="divine";
    const [shade,mid,glint,flame]=product===jesterPack?["#021919","#f5b544","#fff3b8","#67ffe2"]:
      product===mirrorPack?["#171e47","#a6e1ff","#fafbff","#b994ff"]:
      product===currencyPack?["#123025","#f8c378","#fff8cf","#75edbd"]:sun?["#46242c","#ffdcb6","#fff7f4","#e7a0c3"]:
      product.orb?["#33250e","#e5be63","#fffad8","#ba8527"]:["#2d160c","#c58750","#ffe4b8","#985323"];
    const rays=Array.from({length:sun?72:24},(_,i)=>{
      const r=sun ? (i%6===0?164:i%3===0?148:i%2?124:136) : (i%3===0?156:128);
      return `<path transform="rotate(${i*(sun?5:15)})" d="M-3 -105 L0 -${r} L3 -105 L0 -100Z" fill="${i%2?mid:glint}"/>`;
    }).join("");
    const corners=[0,1,2,3].map(i=>`<g transform="translate(${i%2?600:0} ${i>1?975:0}) scale(${i%2?-1:1} ${i>1?-1:1})">
      <path d="M21 348V88H189L126 108H87L45 149V255Z" fill="${shade}" opacity=".68"/>
      <path d="M28 390V94H196L131 103H80L38 151V277L28 327 M36 229L54 168L105 112H149 M39 141L72 103H37Z" fill="none" stroke="url(#alloy)" stroke-width="3"/>
      <path d="M32 227Q35 168 94 146Q52 178 32 227M40 113L51 98L63 113L51 130Z" fill="url(#alloy)"/>
      <path d="M46 113L51 103L57 113L51 124Z" fill="${flame}"/>
    </g>`).join("");
    const sparks=Array.from({length:106},(_,i)=>{
      const x=37+((i*139)%523),y=99+((i*67+i*i*13)%743);
      if(y>390 && x>76 && x<524 || (y<280 && x>177 && x<414))return "";
      const size=i%8===0?1:.16+(i%5)*.08;
      return `<path transform="translate(${x} ${y}) scale(${size}) rotate(${sun?20:0})" fill="${i%4?glint:mid}" d="${sun?"M0 -15L3 2L0 8L-2 -3Z":"M0 -16L2 -2L13 0L2 2L0 14L-2 2L-12 0L-2 -2Z"}"/>`;
    }).join("");
    const motif=product===currencyPack?`<g fill="none" stroke="url(#alloy)" stroke-width="3">
        <circle r="124"/><circle r="114" stroke-dasharray="7 3"/><circle r="100"/>
        ${[0,60,120,180,240,300].map(a=>`<circle transform="rotate(${a})" cy="-55" r="55"/>`).join("")}</g>`:
      sun ? `<circle r="102" fill="none" stroke="${glint}" stroke-width="4" stroke-dasharray="60 4 2 4"/>
      <circle r="93" fill="none" stroke="${mid}" stroke-width="1.8"/>` :
      `<g stroke="url(#alloy)" fill="none" stroke-width="2">
        <ellipse rx="212" ry="57" transform="rotate(-24)"/><ellipse rx="215" ry="61" transform="rotate(-24)"/>
        <path d="M0 -126L109 63H-109ZM0 126L-109 -63H109Z"/><circle r="118" stroke-dasharray="2 7"/>
      </g>`;
    // Both sides share a sheet. The back starts at 600 and the fin at 900.
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1462" viewBox="0 0 1200 975">
      <defs>
        <linearGradient id="etched" gradientUnits="userSpaceOnUse" x2="226">
          <stop stop-color="${glint}"/><stop offset=".32" stop-color="#ded3c3"/>
          <stop offset=".7" stop-color="#f2e6d5"/><stop offset="1" stop-color="${glint}"/>
        </linearGradient>
        <linearGradient id="alloy" x2=".85" y2=".48">
          <stop stop-color="${mid}"/><stop offset=".15" stop-color="${glint}"/><stop offset=".32" stop-color="${mid}"/>
          <stop offset=".49" stop-color="${shade}"/><stop offset=".66" stop-color="white"/><stop offset=".88" stop-color="${mid}"/><stop offset="1" stop-color="${glint}"/>
        </linearGradient>
        <radialGradient id="fire">
          <stop offset=".32" stop-color="${shade}" stop-opacity="0"/><stop offset=".55" stop-color="${flame}" stop-opacity=".25"/>
          <stop offset=".62" stop-color="${mid}" stop-opacity=".85"/><stop offset=".65" stop-color="${flame}" stop-opacity=".8"/><stop offset="1" stop-color="${shade}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ink">
          <stop stop-color="${shade}" stop-opacity=".95"/><stop offset=".26" stop-color="${flame}" stop-opacity=".16"/>
          <stop offset=".45" stop-color="${mid}" stop-opacity="0"/><stop offset=".67" stop-color="${shade}" stop-opacity=".09"/>
          <stop offset=".88" stop-color="${flame}" stop-opacity=".3"/><stop offset="1" stop-color="${shade}" stop-opacity=".95"/>
        </linearGradient>
        <mask id="behind"><rect width="600" height="975" fill="white"/><path d="M0 390L120 258L148 236L165 259L244 232L250 194L273 166L296 191L308 220L407 251L458 292L550 398L440 410L132 410Z" fill="black"/></mask>
      </defs>
      ${product===jesterPack?`<rect y="815" width="600" height="160" fill="#031616"/>
        <path d="M12 76H588V820H12Z" fill="none" stroke="url(#alloy)" stroke-width="4"/>
        <path d="M12 753H192L210 784L192 819H12ZM588 753H408L390 784L408 819H588Z" fill="#031717" opacity=".9" stroke="url(#alloy)" stroke-width="2"/>
        <path d="M22 78V820M578 78V820" stroke="#6effe5" opacity=".6" stroke-width="2"/>`:""}
      ${product.orb?`<rect width="600" height="975" fill="url(#ink)"/>
      ${product===mirrorPack?mirrorFace(emblem):emblem?`<image href="${emblem}" width="600" height="600"/>`:
        `<g mask="url(#behind)"><g transform="translate(274 242)">
          <circle r="171" fill="url(#fire)"/>${rays}${motif}
        </g></g>`}
      ${sparks}${corners}
      <path d="M28 248V726M572 248V726M34 301V675M566 301V675" fill="none" stroke="url(#alloy)" stroke-width="2"/>
      <path d="M26 433L42 487L26 541L18 487ZM574 433L558 487L574 541L582 487Z" fill="url(#alloy)"/>`:""}
      <g fill="#fff8e7" stroke="#100b09" stroke-width="4" stroke-linejoin="round" paint-order="stroke"
         font-family="Georgia,serif" font-weight="bold" font-size="23">
        <text x="76" y="782" textLength="130" lengthAdjust="spacingAndGlyphs">${cow?"VAMPIRE FOIL":`<tspan font-size="31">${product.items+1}</tspan> CARDS`}</text>
        <text x="76" y="808" textLength="130" lengthAdjust="spacingAndGlyphs">${cow?product.vampire+"% PER PACK":"PER PACK"}</text>
        <text x="524" y="782" text-anchor="end" letter-spacing="1">${firstSet.edition.toUpperCase()}</text>
        <text x="524" y="808" text-anchor="end" letter-spacing="3">${firstSet.year}</text>
      </g>
      <path d="M53 868L114 837H486L547 868L486 899H114Z" fill="#0c0908" fill-opacity=".94" stroke="url(#alloy)" stroke-width="3"/>
      <path d="M75 868H115M485 868H525M126 893H474" stroke="${mid}" stroke-width="1.6"/>
      <text x="302" y="880" text-anchor="middle" letter-spacing="4" font-family="Georgia,serif" font-weight="bold" font-size="${product===currencyPack?28:product.orb?34:30}" fill="${glint}">${cow?"CoW PACK":product.name.toUpperCase()}</text>
      <g id="back-etch" transform="translate(650 0)" font-family="Segoe UI,Arial,sans-serif"
         fill="url(#etched)" stroke="#100c0a" stroke-width="1.8" paint-order="stroke" stroke-linejoin="round">
        <text x="0" y="483" font-family="Georgia,serif" font-weight="bold" font-size="26" letter-spacing="1.4"
              ${product.orb && product!==currencyPack?"":'textLength="226" lengthAdjust="spacingAndGlyphs"'}>${cow?"CoW PACK":product.name.toUpperCase()}</text>
        <path d="M0 503H226M0 795H226" stroke="${mid}" stroke-width="2" opacity=".76"/>
        ${cow?`<text y="554" font-weight="bold" font-size="30" fill="#ffd7a6">Vampire foil</text>
        <text y="604" font-size="27">${product.vampire}% per pack</text>
        <text y="651" font-size="24">One roll. On a hit,</text>
        <text y="687" font-size="24">the last card is</text>
        <text y="723" font-size="24">a Vampire foil.</text>
        <text y="828" font-size="21">Normal rates for</text>
        <text y="857" font-size="21">all other draws.</text>`:`
        ${packContents(product).map((line,i)=>`<text x="0" y="${543+36*i}" font-size="${product===currencyPack?22:27}">${line}</text>`).join("")}
        <text x="0" y="637" fill="${mid}" font-weight="bold" font-size="21" letter-spacing="1.4">${packOddsTitle(product).toUpperCase()}</text>
        ${packOdds(product).map(([label,odds],i)=>`<g transform="translate(0 ${683+43*i})" font-size="${product.minDiv?20:product===currencyPack?22:25}">
          <text x="0">${label==="Special Holofoil"?"Special":label}</text>
          <text x="226" text-anchor="end" font-weight="bold" ${product.minDiv?'font-size="20"':i===2?'font-size="22"':""}>${odds}</text>
        </g>`).join("")}
        <text x="0" y="835" font-size="22" textLength="226" lengthAdjust="spacingAndGlyphs">${packDetail(product)}</text>
        `}
      </g>
    </svg>`;
    return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  }
  // Two staggered impressions per tile, made from the same local artwork
  // as the wallet. The clear film stays separate from the printed artwork.
  async function orbFilm(unit) {
    await loadPoe2Script("rank-coins/"+unit+".js");
    const face=new Image();
    face.src=window.SSERankArt[unit].detail;
    await face.decode();
    const tile=document.createElement("canvas");
    tile.width=200;tile.height=324;
    // Both print canvases immediately export pixels. Avoid a synchronous
    // readback of the GPU's pending work when the shop first opens.
    const ink=tile.getContext("2d",{willReadFrequently:true});
    ink.imageSmoothingQuality="high";
    const h=94,w=h*face.naturalWidth/face.naturalHeight;
    ink.drawImage(face,50-w/2,81-h/2,w,h);
    ink.drawImage(face,150-w/2,243-h/2,w,h);
    return {tile,url:tile.toDataURL()};
  }
  // This is the same 34-icon print in every install. Loading the finished
  // sheet avoids 34 requests and a canvas encode on first opening the shop.
  async function wrapperEmblem(product) {
    if(product===currencyPack){
      await loadPoe2Script("rank-coins/currency-pack.js");
      return window.SSERankArt["currency-pack"].detail;
    }
    await loadPoe2Script("rank-coins/mirror.js");
    const face=await readBitmap(window.SSERankArt.mirror.detail);
    if(!face)return "";
    const stamp=document.createElement("canvas");
    stamp.width=stamp.height=1200;
    const g=stamp.getContext("2d",{willReadFrequently:true});
    g.scale(2,2);g.translate(300,306);
    g.imageSmoothingQuality="high";
    const scale=427/Math.max(face.naturalWidth,face.naturalHeight);
    const w=face.naturalWidth*scale,h=face.naturalHeight*scale;
    // The aura follows the fins. Shadow offsets are in output pixels.
    for(const [colour,blur,x] of [["#824fff",112,15],["#326dff",67,-11],["#62eaff",31,-5],["#dffdff",9,0]]){
      g.save();g.shadowColor=colour;g.shadowBlur=blur;g.shadowOffsetX=1200+x;
      g.drawImage(face,-600-w/2,-h/2,w,h);g.restore();
    }
    g.drawImage(face,-w/2,-h/2,w,h);
    // Encode the full-size emblem asynchronously. The SVG needs a data
    // URL so the artwork stays self-contained in both WebGL and CSS.
    return new Promise((resolve,reject)=>{
      stamp.toBlob(blob=>{
        if(!blob)return reject(new Error("Unable to encode pack artwork"));
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      },"image/webp",.97);
    });
  }
  // Preparing a wrapper is deferred until it appears on the mat or in the shop.
  function preparePlate(product) {
    const host=dialog;
    const eligible=product===mirrorPack || product===currencyPack || product===jesterPack ? null : market?.specials?.size ?? specialOnly.length;
    if(wrapperPlates.get(product.id)?.eligible!==eligible){
      const film=product.orb?orbFilm(product.orb).catch(()=>null):null;
      const plain=foilPlate(product);
      const src=product===mirrorPack || product===currencyPack ?
        wrapperEmblem(product).then(image=>foilPlate(product,image)).catch(()=>plain) : Promise.resolve(plain);
      wrapperPlates.set(product.id,{plain,src,film,eligible,product});
      host.style.removeProperty("--plate-"+product.id);
    }
    const plate=wrapperPlates.get(product.id);
    if(!host.style.getPropertyValue("--plate-"+product.id)){
      const show=url=>host.style.setProperty("--plate-"+product.id,'url("'+url+'")');
      show(plate.plain);
      plate.src.then(url=>{if(wrapperPlates.get(product.id)===plate)show(url);});
      plate.film?.then(print=>{
        if(print)host.style.setProperty("--marks-"+product.id,'url("'+print.url+'")');
      });
    }
    return plate;
  }
  // Use the Standard print UVs so the logo, fold, sealed edges and nameplate
  // align when swapping wrappers. The throne is at x=1382 in the wide panel.
  async function cowFront(standard){
    const urls=window.chrome?.webview
      ? await webviewJson({type:"poe2-pack-art",preview:"cow"},5000,"CoW artwork unavailable")
      : {panel:"art/unique-vault-cow-panel.webp",frame:"art/unique-vault-cow-frame.webp",crest:"art/unique-vault-cow-crest.webp"};
    const [panel,frame,crest]=await Promise.all([urls.panel,urls.frame,urls.crest].map(async url=>{
      const img=new Image();img.src=url;await img.decode();return img;
    }));
    const sheet=document.createElement("canvas");
    sheet.width=1500;sheet.height=1125;
    const ctx=sheet.getContext("2d");
    ctx.scale(.6,.6);
    ctx.fillStyle="#16050c";ctx.fillRect(0,0,2500,1875);
    ctx.filter="brightness(1.34)";
    ctx.drawImage(panel,980,20,804,732,515,0,1445,1316);
    ctx.filter="none";
    const shade=ctx.createLinearGradient(0,840,0,1430);
    shade.addColorStop(0,"#10010700");shade.addColorStop(.8,"#100107");shade.addColorStop(1,"#16050c");
    ctx.fillStyle=shade;ctx.fillRect(0,840,2500,1035);
    // Trace the printed insignia on the original 2500 x 1875 cover.
    ctx.save();
    ctx.clip(new Path2D("M615 1110L783 1180L815 1133L835 1042L868 1001L913 991L940 910L839 837L1208 837L1234 808L1263 837L1629 837L1530 901L1557 986L1614 1007L1654 1138L1684 1170L1858 1110L1812 1203L1747 1272L1685 1320L1649 1405L1555 1460L1500 1466L1464 1599L1428 1574L1377 1628L1313 1621L1243 1750L1160 1632L1082 1638L1006 1584L965 1467L851 1440L785 1355L779 1315L688 1258Z"));
    ctx.drawImage(standard,0,0,2500,1875);
    ctx.restore();
    // Nine-slice the frame so its corner jewels stay round in portrait.
    const xs=[0,150,1770,1920],ys=[0,150,626,776],dx=[561,711,1764,1914],dy=[36,186,1689,1839];
    ctx.filter="brightness(2.1)";
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      if(i===1&&j===1)continue;
      ctx.drawImage(frame,xs[i],ys[j],xs[i+1]-xs[i],ys[j+1]-ys[j],
        dx[i],dy[j],dx[i+1]-dx[i],dy[j+1]-dy[j]);
    }
    ctx.drawImage(crest,904,37,667,120);
    return sheet;
  }
  async function wrapperPrints(wrap,plate) {
    const {src,film,product}=plate;
    // Keep the same texture identities on the trip from stash to opening.
    // The back is specific to the plate (including its current odds).
    plate.label??=src.then(async url=>{
      const image=new Image();
      image.src=url;
      await image.decode();
      return image;
    }).catch(error=>{plate.label=null;throw error;});
    const faces=product===jesterPack?loadJesterArt():loadWrapperImages(wrap);
    const [prints,marks,extra]=await Promise.all([faces,film,plate.label]);
    if(product===cowPack){
      // The shop print covers CSS rendering. Never encode the 1500px
      // canvas to a data URL on the UI thread just to show a sealed pack.
      const pending=cowSheet??=cowFront(prints[0]).catch(error=>{
        if(cowSheet===pending)cowSheet=null;
        throw error;
      });
      return [await pending,prints[1],extra];
    }
    return marks?[...prints,extra,marks.tile]:[...prints,extra];
  }

  // Prefer the performance adapter for real-time effects. The host still
  // selects the device and each effect keeps its non-WebGL fallback.
  function cardGraphics(canvas,options){
    return canvas.getContext("webgl2",{powerPreference:"high-performance",...options});
  }
  // Submit both shaders together. Leave the static artwork interactive while
  // the driver links the program instead of stalling a pack tear on first use.
  async function foilProgram(gl,vertex,fragment){
    const parallel=gl.getExtension("KHR_parallel_shader_compile");
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(parallel){
      while(!gl.isContextLost() && !gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR)){
        await new Promise(resolve=>setTimeout(resolve,16));
      }
    }
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    return program;
  }
  // Shared by the flat view in the shop and the 3D table.
  const foilGrade=product=>product===jesterPack?5:[undefined,"exalted","divine","mirror","chaos"].indexOf(product.orb);
  const foilFilm=()=>`#version 300 es
precision highp float;
in vec3 vNormal,pos;
in vec2 printUV;
flat in float face;
uniform sampler2D frontPrint,backPrint,foilPrint,orbPrint;
uniform bool marked;
uniform int grade;
uniform vec2 turn;
uniform vec3 tear;
out vec4 colour;
float gleam(float x,float w){return exp(-x*x/(w*w));}
float hash(vec2 p){vec3 t=fract(p.xyx*vec3(.1031,.097,.115));t+=dot(t,t.yzx+33.33);return fract((t.x+t.y)*t.z);}
void main(){
  vec2 st=printUV;
  float x=st.x,y=st.y,edge=min(x,1.-x),end=min(y,1.-y);
  float band=1.-smoothstep(.056,.06,end);
  float ridge=1.-smoothstep(.041,.088,edge);
  float seal=1.-smoothstep(.079,.167,end);
  float frame=gleam(edge-.053,.0045)*(1.-seal);
  float corner=(1.-smoothstep(.085,.17,end))*(1.-smoothstep(.018,.19,edge));
  float grain=hash(floor(st*vec2(660.,1050.)))-.5;
  vec3 N=normalize(vNormal);
  float ribs=x*63.+.025*sin(97.*y);
  float angle=ribs*6.28318;
  float wave=sin(angle);
  float fold=corner*sin(48.*edge-38.*end);
  float bevel=gleam(edge-.018,.009);
  N.x+=sign(face)*(.004*sin(9.*x+3.*y)+.006*seal*sin(20.*x+3.*y)+.005*ridge*sin(18.*y)+
       .014*fold+band*(.43*wave+.11*sin(angle*2.))+.021*frame);
  N.y+=.005*cos(x*6.+y*8.)-.012*fold+.003*seal*cos(56.*y);
  // The press leaves a shallow crosshatch in the inner two thirds.
  // Filter the teeth at glancing angles before reflecting any light.
  float ribPhase=(y*139.+.22*sin(y*27.+x*3.))*6.28318;
  float pinPhase=x*83.*6.28318;
  float rib=sin(ribPhase)*(1.-smoothstep(2.,4.8,fwidth(ribPhase)));
  float pin=sin(pinPhase)*(1.-smoothstep(2.,4.8,fwidth(pinPhase)));
  float pressedFin=(1.-smoothstep(.653,.666,x))*smoothstep(.5,.512,x)*(1.-band);
  if(face< -1.5){
    N.y+=pressedFin*(.085*rib+.026*pin);
    N.x+=pressedFin*.043*pin+.03*sin(21.*y+3.*x);
  }
  N.xy+=grain*(.006+band*.022);
  N=normalize(N);
  vec3 eye=normalize(vec3(0.,0.,3.8)-pos);
  vec3 R=reflect(-eye,N);
  vec3 L=normalize(vec3(-.65,.74,1.1));
  float lambert=max(dot(N,L),0.);
  float edgeLight=pow(1.-clamp(dot(N,eye),0.,1.),3.);
  float key=R.x+.18*R.y+.07*pos.x;
  float silk=.11*gleam(key+.38,.24)+.15*gleam(key+.55,.069)+.033*gleam(key+.47,.021);
  float strip=.21*gleam(key-.65,.104)+.11*gleam(key-.71,.027);
  float top=.105*gleam(R.y-.62,.156)+.106*gleam(R.y-.69,.047);
  vec3 flash=vec3(1.,.915,.77)*silk+vec3(.68,.84,1.)*strip+vec3(.91,.95,1.)*top;
  vec2 u1=vec2(.495+(x-.5)*.578,(y-.058)/.882);
  vec2 u2=vec2(.5+(x-.5)/1.09,.5+(y-.258)*2.76);
  vec3 ink=face>0.?texture(frontPrint,u1).rgb:texture(backPrint,u2).rgb;
  if(face<0.)ink+=vec3(.036,.028,.028)+.033*vec3(.5,.23,.13)*gleam(y-.5,.28);
  vec3 tint=grade==5?vec3(.48,1.,.88):grade==3?vec3(.66,.87,1.):grade==4?vec3(.44,.94,.72):grade==1?vec3(.94,.77,.38):vec3(1.,.73,.82);
  float prism=sin(15.*(y+.59*x)+5.*key+R.y);
  vec3 spectrum=.58+.42*cos(vec3(.2,2.4,4.6)+7.*key+5.*y+prism);
  if(grade==5 && face<0.){
    vec2 hand=vec2((x-.5)/.59+.5,(y-.087)/.365);
    float printArea=1.-smoothstep(.43,.51,max(abs(hand.x-.5),abs(hand.y-.5)));
    ink=mix(vec3(.011,.052,.053),texture(backPrint,hand).rgb,printArea);
  }
  if(face>0.){
    vec4 plate=texture(foilPrint,vec2(.5*x,y));
    if(grade==3)ink=vec3(.015,.024,.07);
    else if(grade==4)ink=texture(frontPrint,vec2(u1.x,u1.y-.071*(1.-smoothstep(.64,.94,y)))).rgb;
    if(grade==5){
      // A lenticular print selects a pose from the view angle. Keep the
      // type and crimps fixed, and catch the light at the two changes.
      float angleKey=sin(turn.x+.035)-.58*(turn.y-.054);
      float posX=clamp((x-.5)/.928+.5,.001,.999);
      float pose=step(-.088,angleKey)+step(.088,angleKey);
      vec2 pick=vec2((pose+posX)/3.,(y-.082)/.755);
      ink=texture(frontPrint,pick).rgb;
      ink=mix(vec3(.02,.092,.1),ink,smoothstep(.022,.042,edge));
      float ridgeLight=gleam(abs(angleKey)-.088+.03*(x-.5),.021);
      flash+=spectrum*(.065+.23*ridgeLight)*(.3+ink.r);
    }else if(grade>0){
      // Aged brass on Exalt. The Divine face has warm gold in the centre,
      // with a lighter mother-of-pearl reflection along its contours.
      float grey=dot(ink,vec3(.27,.61,.12));
      vec3 dye=grade==4?mix(vec3(1.23,.98,.51),vec3(.24,1.10,.85),smoothstep(.014,.28,abs(x-.5))):
        grade==1?vec3(1.23,1.02,.57):
        mix(vec3(1.21,.96,.67),vec3(1.28,.84,1.09),smoothstep(.04,.34,abs(x-.5)));
      ink=mix(ink,grey*mix(dye,vec3(1.11,1.06,.95),smoothstep(.46,.9,grey)),.86);
    }
    ink=mix(ink,plate.rgb,plate.a);
    if(grade>0){
      vec3 film=mix(tint,grade==3?vec3(.87,.68,1.):vec3(1.,.94,.73),.5+.5*prism);
      ink+=film*(grade==3 ? .09 : .08+.28*plate.a)*gleam(key-.47*y+.19,.165);
      flash+=film*(.075+.045*prism)*(.36+.64*plate.a);
      // The foil is fixed in print coordinates. Only the reflected band
      // travels as the film bends or turns under the light.
      float axis=key+.2*R.y+.36*(x-.5)+.56*(y-.5);
      float tilt=smoothstep(.06,.31,length(vec2(sin(turn.x+.14),sin(turn.y))));
      float sweep=tilt*(gleam(axis+.23,.17)+.87*gleam(axis-.85,.16));
      if(grade==3){
        vec2 d=(st-vec2(.5,${(mirrorCentre/975).toFixed(5)}))*vec2(1.,1.625);
        float radius=length(d);
        float glass=1.-smoothstep(.156,.211,radius);
        float glint=axis+dot(d,d)*.9+.09*R.x;
        // A narrow specular streak rides over the glass as the pack turns.
        ink+=glass*(.38+.62*tilt)*(.32*spectrum+.53*film)*
             (.65*gleam(glint+.14,.074)+.4*gleam(glint+.18,.011));
      }
      if(grade==5){
        float goldInk=smoothstep(.12,.49,ink.r-ink.b);
        ink+=spectrum*(.1+.19*goldInk)*sweep;
      }
      if(marked){
        vec4 mark=texture(orbPrint,st*5.);
        float footer=(1.-smoothstep(.38,.43,edge))*smoothstep(.74,.77,y);
        float stamp=mark.a*smoothstep(.025,.076,edge)*smoothstep(.10,.14,y)*(1.-smoothstep(.81,.84,y))*(1.-footer);
        if(grade==3)stamp*=smoothstep(.325,.39,length((st-vec2(.5,${(mirrorCentre/975).toFixed(5)}))*vec2(1.,1.625)));
        float relief=dot(mark.rgb,vec3(.28,.59,.13));
        vec3 iridescence=.67+.33*cos(vec3(.2,2.3,4.5)+axis*18.+x*9.+y*13.+relief*1.8);
        // Broaden the reflected light on the small orb faces only.
        float shine=.08*tilt+.92*sqrt(sweep);
        vec3 foil=mark.rgb*.8+iridescence*(.16+.67*relief);
        ink=mix(ink,foil,stamp*(.018+.78*shine));
        ink+=iridescence*stamp*shine*.28*gleam(relief-.6+.36*prism,.15);
      }
      float letters=smoothstep(.85,.866,y)*(1.-smoothstep(.904,.912,y))*plate.a*plate.g;
      ink=mix(ink,.56+.62*spectrum,letters*(.18+.76*sweep));
    }
  }
  ink*=1.-.38*seal-.23*ridge;
  vec3 plastic=ink*(.76+.31*lambert)+flash*(.64+.09*seal+.38*ridge)+.011*grain;
  plastic+=vec3(.66,.75,.86)*(.26*edgeLight+.09*bevel+.059*frame);
  plastic+=vec3(.86,.89,.95)*.052*gleam(end-.085,.004);
  // A crimp is a row of shallow, pressed metallic flutes, with a tension
  // crease and a narrow heat-sealed edge where it joins the printed film.
  float pressed=.46+.13*cos(angle)+.14*cos(angle*2.+.8)+.14*sin(end*107.)+.10*sin(x*28.+.55);
  vec3 gold=mix(vec3(.18,.088,.049),vec3(.94,.686,.393),clamp(pressed,0.,1.));
  gold=gold*(.78+.29*lambert)+flash*.95+.08*grain;
  gold+=vec3(.39,.35,.27)*(gleam(end-.005,.002)+gleam(end-.053,.002));
  gold*=.94+.06*cos(y*427.);
  if(grade>0){
    gold=mix(.13*tint,grade==3?vec3(.95,.99,1.):grade==4?vec3(.99,.78,.42):grade==1?vec3(1.,.87,.46):vec3(1.,.83,.78),clamp(pressed,0.,1.))+
      flash+.105*grain+.13*tint;
    plastic+=tint*(.15*ridge+.66*gleam(end-.066,.0017)+.13*frame);
  }
  // The free lip reflects a run of light, while the film immediately
  // under it stays dark. Let the print continue across the folded band.
  if(face<0.){
    float root=x-.5,lip=.75-x;
    if(face< -1.5){
      float pressMark=pressedFin*(.048*rib+.027*pin+.011*pin*rib);
      float softbox=.22*gleam(key+.37,.17)+.18*gleam(key-.45,.27)+.13*gleam(R.y-.42,.18);
      vec3 foil=vec3(.84,.89,.98)*(.51+.13*lambert+.095*grain+softbox)+flash*.45;
      vec3 accent=grade==2?vec3(1.,.81,.77):vec3(.86,.91,.99);
      // Nickel on Exalt, continuous printed film on the other packs.
      // Carry the logo over the foil so the lettering stays readable.
      float printStrength=smoothstep(.065,.24,max(ink.r,max(ink.b,ink.g)));
      if(grade==1)plastic=mix(foil,plastic,printStrength);
      else plastic=plastic*.94+accent*(.034+softbox*.42);
      plastic+=accent*pressMark*(grade==1?1.4:.82);
      plastic+=accent*(.22*gleam(root-.005,.003)+.055*gleam(root-.018,.011)
        +.058*gleam(lip-.085,.004)+.088*gleam(lip-.019,.012));
      plastic*=1.-.34*gleam(root-.011,.005)-.4*gleam(lip-.011,.004);
      plastic=mix(plastic,foil*accent*1.3,1.-smoothstep(.004,.008,lip));
      gold=mix(gold*.87,foil,grade==1?.76:.14);
    }else{
      plastic*=1.-.63*gleam(lip+.004,.025)-.3*gleam(root,.008);
      // Recessed strokes scatter the moving reflection. The raised fin stays bare.
      vec4 etch=texture(foilPrint,vec2(.5+.5*x,y));
      float bevelLight=clamp(dFdy(etch.a)-.5*dFdx(etch.a),-.7,.7);
      vec3 lettering=etch.rgb*(.79+.16*lambert+.2*bevelLight)+.55*flash+.024*grain;
      plastic=mix(plastic,lettering,etch.a);
    }
  }
  vec3 result=mix(plastic,gold,band);
  result+=vec3(.22,.15,.09)*gleam(end-.062,.0016);
  result*=1.-.27*gleam(end-.066,.0024);
  float tearGlow=gleam(y-.078,.005)*gleam((tear.y>0.?x:1.-x)-tear.x,.085);
  result+=vec3(1.,.68,.31)*tearGlow*step(.01,tear.x);
  float alpha=1.-smoothstep(.5,1.,tear.z);
  colour=vec4(clamp(result,0.,1.)*alpha,alpha);
}`;
  async function foilSleeve(canvas) {
    const gl=cardGraphics(canvas,{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
    if(!gl)return;
    const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 xyz;
layout(location=1) in vec2 uv;
layout(location=2) in vec2 surface;
layout(location=3) in vec3 normal;
uniform vec2 turn;
uniform vec3 tear;
out vec3 vNormal, pos;
out vec2 printUV;
flat out float face;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  vec3 p=xyz,n=normal;
  face=surface.x;
  printUV=vec2(face<0.?1.-uv.x:uv.x,uv.y);
  float side=tear.y*sign(cos(turn.x));
  float part=tear.x-(.5+side*xyz.x);
  float lifted=smoothstep(-.022,.7,part);
  float release=tear.z;
  if(surface.y>.5){
    p.y+=.106*lifted;
    p.z+=.095*lifted*side;
    n.yz=rot(side*lifted*.52)*n.yz;
    p.xy=rot(-side*release*.36)*p.xy;
    p.x+=side*.78*release;
    p.y+=release*.53;
  }else{
    p.xy=rot(.13*release)*p.xy;
    p.y-=1.86*release*release;
  }
  p.xz=rot(turn.x)*p.xz;n.xz=rot(turn.x)*n.xz;
  p.yz=rot(turn.y)*p.yz;n.yz=rot(turn.y)*n.yz;
  pos=p;vNormal=n;
  gl_Position=vec4(p.x/.68,p.y/1.04,-p.z*.6,1.-p.z/3.8);
}`;
    const program=await foilProgram(gl,vertex,foilFilm());
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    const {points,faces}=packMesh??=sleeveMesh();
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
    for(const [attr,size,start] of [[0,3,0],[1,2,3],[2,2,5],[3,3,7]]){
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,size,gl.FLOAT,false,40,start*4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);
    const loc=name=>gl.getUniformLocation(program,name);
    const textures=[],sources=[];
    function print(images,product,originals=images){
      gl.uniform1i(loc("grade"),foilGrade(product));
      gl.uniform1i(loc("marked"),images.length===4?1:0);
      images.forEach((img,i)=>{
        // The front and back are shared across pack types. Only the foil
        // and the label with current odds normally need a new upload.
        if(sources[i]===originals[i])return;
        gl.activeTexture(gl.TEXTURE0+i);
        if(!textures[i]){
          textures[i]=gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D,textures[i]);
          const wrapping=i===3?gl.REPEAT:gl.CLAMP_TO_EDGE;
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrapping);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrapping);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
          gl.uniform1i(loc(["frontPrint","backPrint","foilPrint","orbPrint"][i]),i);
        }
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
        gl.generateMipmap(gl.TEXTURE_2D);
        sources[i]=originals[i];
      });
    }
    const turn=loc("turn"),tear=loc("tear");
    function draw(a,b,lift,side,release,fixedWidth=0){
      const d=Math.min(2,(devicePixelRatio||1)*1.45);
      const w=fixedWidth || Math.max(1,Math.round(canvas.clientWidth*d));
      const h=fixedWidth ? Math.round(w*1.62*1.284/1.36) : Math.max(1,Math.round(canvas.clientHeight*d));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(turn,a,b);gl.uniform3f(tear,lift,side,release);
      gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
    }
    // The driver builds the shaders at the first drawing. Have that over with
    // before anything on the page has to wait for it.
    draw(-.17,.054,0,1,0,64);
    await window.SSETable?.settled?.(gl);
    return {canvas,gl,sources,print,draw};
  }


  // Small pack views and the first frame of a sealed pack use preprinted fronts.
  // Only a pack being turned or opened needs a live mesh and full-size art.
  function tablePrint(node,product,exposed=false){
    const src="rank-coins/shop-"+product.id;
    const face=new Image();
    face.className="uv-table-print";
    face.alt="";
    face.decoding=exposed || node.classList.contains("uv-foil-front")?"sync":"async";
    if(product.orb)node.style.setProperty("--marks",'url("'+src+'-marks.png")');
    face.onerror=()=>{
      // Unpackaged previews can still build the wrapper with CSS.
      face.remove();
      if(!node.isConnected)return;
      node.style.removeProperty("--marks");
      preparePlate(product);
      if(exposed){
        node.dataset.pack=product.id;
        node.innerHTML=wrapArt(false);
      }
      if(product===jesterPack)loadJesterArt().catch(()=>{});
    };
    face.src=src+".png";
    node.appendChild(face);
  }

  // Reuse a single detached renderer for rapid pack browsing. There is no
  // idle animation. Release its GPU memory on timeout or on leaving Cards.
  let spareFilm,filmTimer,loadingFilm;
  function discardFilm(){
    clearTimeout(filmTimer);
    spareFilm?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    spareFilm=loadingFilm=null;
  }
  function prepareFilm(){
    if(loadingFilm)return loadingFilm;
    // Two scenes built at the same time wait for each other, and the page waits
    // with them. Right after the start, the table goes first.
    const first=Promise.race([tableWarming,new Promise(done=>setTimeout(done,2500))]);
    const pending=loadingFilm=first.then(()=>foilSleeve(document.createElement("canvas"))).then(next=>{
      if(loadingFilm!==pending){
        next?.gl.getExtension("WEBGL_lose_context")?.loseContext();
        return;
      }
      spareFilm=next;
      if(next)filmTimer=setTimeout(discardFilm,90000);
    }).finally(()=>{if(loadingFilm===pending)loadingFilm=null;});
    return pending;
  }
  function fitWrapper(wrap,run,taken) {
    // Show the finished shelf print immediately, including on a quick tear
    // or without WebGL. Keep the separate reverse with its live odds.
    tablePrint(wrap.querySelector(".uv-foil-front"),run.product);
    // The preprint already has a slight tilt. CSS uses the opposite sign
    // from the mesh for the remaining perspective rotation.
    function aimPrint(u,v){
      if(instantTurns())return;
      wrap.style.setProperty("--yaw",(6-u*27.5).toFixed(2)+"deg");
      wrap.style.setProperty("--pitch",(-2+v*13).toFixed(2)+"deg");
    }
    aimPrint(0,0);
    let frame=0,previous=0,draw=null,observer=null,exited=false;
    let hand=null,x=0,y=0,a=-.17,b=.054,progress=0,amount=0,side=1,exitAt=null;
    let film;
    const wake=()=>{if(draw && !frame && !exited)frame=requestAnimationFrame(move);};
    function move(now){
      frame=0;
      if(exited || !wrap.isConnected)return;
      const instant=instantTurns(),dt=Math.min(.075,(now-previous)/1000);
      const mix=instant ? 1 : 1-Math.exp(-14*dt);
      previous=now;
      const yaw=hand??Number(wrap.classList.contains("show-back"));
      const target=yaw*Math.PI+(instant?0:-.17+.48*x),pitch=instant?0:.054-.226*y;
      // A left turn ends at -π and a right turn at +π. Both are the back.
      const delta=Math.atan2(Math.sin(target-a),Math.cos(target-a));
      a+=delta*(hand===null?mix:1);b+=(pitch-b)*mix;
      progress+=(amount-progress)*(instant?1:1-Math.exp(-32*dt));
      const exit=exitAt===null?0:clamp01((now-exitAt)/420);
      draw(a,b,progress,side,exit);
      wrap.classList.add("has-sleeve");
      if(Math.abs(delta)+Math.abs(b-pitch)+Math.abs(progress-amount)>.0004 || (exitAt!==null && exit<1))wake();
    }
    function dispose(){
      if(exited)return;
      exited=true;cancelAnimationFrame(frame);observer?.disconnect();
      wrap.classList.remove("has-sleeve");
      if(!film)return;
      const {canvas,gl}=film;
      canvas.removeEventListener("webglcontextlost",dispose);
      canvas.remove();
      if(!gl.isContextLost()){
        discardFilm();
        spareFilm=film;
        filmTimer=setTimeout(discardFilm,90000);
      }
      film=draw=null;
    }
    const plate=preparePlate(run.product);
    const cold=!spareFilm || spareFilm.gl.isContextLost();
    // Let the browser paint the complete flat wrapper before requesting a
    // first GPU context, which can wait on WebView's startup graphics work.
    const painted=cold ? new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))) : null;
    wrapperPrints(wrap,plate).then(async images=>{
      if(taken && await taken)return;
      if(painted)await painted;
      if(exited || !wrap.isConnected || run.phase!=="sealed")return;
      // Fast switches between previews can share one in-flight compilation.
      if(!spareFilm || spareFilm.gl.isContextLost())await prepareFilm();
      if(exited || !wrap.isConnected || run.phase!=="sealed")return;
      clearTimeout(filmTimer);
      film=spareFilm;
      spareFilm=null;
      if(!film)return dispose();
      const {canvas,sources}=film;
      canvas.className="uv-sleeve";canvas.setAttribute("aria-hidden","true");
      canvas.addEventListener("webglcontextlost",dispose,{once:true});
      // Prepare just the two shared raster images asynchronously. The SVG
      // foil and 67 artwork need the original alpha and colour handling.
      const ready=await Promise.all(images.map(async (image,i)=>{
        if(i>=2 || run.product===jesterPack || sources[i]===image || typeof createImageBitmap!=="function")return image;
        try{return await unpackPicture(image);}
        catch{return image;}
      }));
      try{
        if(exited || !wrap.isConnected || run.phase!=="sealed" || wrap.matches(".tearing,[data-turning]"))return dispose();
        // One picture a frame. All of them at once held up the opening stash.
        for(let i=1;i<ready.length;i++){
          if(sources[i-1]===images[i-1])continue;
          film.print(ready.slice(0,i),run.product,images);
          await new Promise(requestAnimationFrame);
          if(exited || !wrap.isConnected || run.phase!=="sealed" || wrap.matches(".tearing,[data-turning]"))return dispose();
        }
        film.print(ready,run.product,images);
        draw=film.draw;
        wrap.appendChild(canvas);
        // A reused canvas may still contain a different pack. Draw before
        // yielding to the browser so that frame can never be presented.
        // Start on the side the user is looking at, even after a quick flip.
        a=(hand??Number(wrap.classList.contains("show-back")))*Math.PI+(instantTurns()?0:-.17+.48*x);
        move(performance.now());
        observer=new ResizeObserver(wake);observer.observe(wrap);
      }finally{ready.forEach((img,i)=>{if(img!==images[i])img.close();});}
    }).catch(dispose);
    return {wake,dispose,
      turn(angle){hand=angle;wake();},
      aim(u,v){
        x=u;y=v;
        if(!draw){
          if(run.product===jesterPack)wrap.style.setProperty("--jester-pose",u<.1?"0%":u<.47?"50%":"100%");
          aimPrint(u,v);
        }
        wake();
      },
      pull(t,direction){amount=t;if(direction)side=direction;wake();},
      release(){amount=1;exitAt=performance.now();wake();}
    };
  }

  // --- the 3D table: wrappers, cards and light for every opening. The flat
  // wrapper and the fountain stay for computers without 3D graphics.
  let tableRest,tableFaults=0,tableWarming=null;
  function warmTable(everything){
    if(effectsOff() || tableFaults>1)return Promise.resolve(false);
    clearTimeout(tableRest);
    return tableWarming=Promise.all([loadPoe2Script("rank-coins/three.js"),loadPoe2Script("rank-coins/table-art.js")])
      .then(()=>loadPoe2Script("rank-coins/table.js"))
      .then(()=>window.SSETable.warm({film:foilFilm(),mesh:(...size)=>size.length?sleeveMesh(...size):packMesh??=sleeveMesh(),unpack:unpackPicture},everything))
      .then(()=>window.SSETable.ready,error=>{tableFaults++;console.warn(error);return false;}).finally(restTable);
  }
  // --- real 3D cards. The flat card stays in the page underneath: it takes the
  // pointer, and it is what shows with reduced effects or no graphics card.
  let solidRest,solidFaults=0,solid=null;
  function warmBook(){
    if(effectsOff() || solidFaults>1)return Promise.resolve(false);
    clearTimeout(solidRest);
    return Promise.all([loadPoe2Script("rank-coins/three.js"),loadPoe2Script("rank-coins/print-css.js")])
      .then(()=>loadPoe2Script("rank-coins/print.js")).then(()=>loadPoe2Script("rank-coins/book.js"))
      .then(()=>window.SSEBook.warm()).then(()=>true,error=>{solidFaults++;console.warn(error);return false;});
  }
  // Pictures inside a print must be part of it, never a link to a file.
  async function printArt(src){
    const known=await decode(src).catch(()=>null);
    if(known)return known;
    if(window.chrome?.webview || !/^card-art\//.test(src))return null;
    const blob=await (await fetch(src)).blob();
    return new Promise((done,fail)=>{const r=new FileReader();r.onload=()=>done({src:r.result});r.onerror=fail;r.readAsDataURL(blob);});
  }
  // A print is made once and kept, so the 67 card waits for the hand on its back.
  const readyBook=host=>Promise.all([warmBook(),host.querySelector(".uv-ok-hand") && loadJesterArt().catch(()=>{})]).then(([ok])=>ok);
  // Show the inspected card in 3D, or bring it up to date after a change.
  function showSolid(){
    const stage=find("stage");
    if(!view || view.comparing || opening || sleeveDrag || effectsOff())return hideSolid();
    if(stage.querySelector(".uv-ok-hand") && !dialog.style.getPropertyValue("--jester-hand"))hideSolid();
    readyBook(stage).then(ok=>{
      if(!ok || !view || view.comparing || opening || sleeveDrag || !stage.isConnected)return;
      solid??=window.SSEBook.card(stage,{art:printArt,relight,still:instantTurns,lost:()=>{solidFaults++;solid=null;press?.wake();}});
      stage.onfocus=stage.onblur=()=>solid?.wake();
      // Have the back ready before the first turn.
      press?.draw(stage,0,0,!view.back);
      solid.rest(view.back);solid.refresh();
    });
  }
  function hideSolid(){solid?.hide();}
  // The card on top of an opened pack. It slides in flat, as always, and
  // becomes solid once it lies still, so a quick opening never waits for it.
  // The lit item belongs to the flat card. Hand its picture to the solid one.
  const relight=()=>surface?.again();
  function litItem(host,canvas){
    if(solid && find("stage")?.contains(host))solid.item(canvas);
    if(pullSolid?.host.contains(host))pullSolid.item(canvas);
  }
  let pullSolid=null,pullTimer=0;
  function dropPull(){clearTimeout(pullTimer);pullSolid?.close();pullSolid=null;}
  function solidPull(run,index,button,delay){
    dropPull();
    if(effectsOff() || solidFaults>1)return;
    const here=()=>run===packRun && run.phase==="cards" && run.index===index && button.isConnected && !effectsOff();
    pullTimer=setTimeout(async()=>{
      if(!here() || !await readyBook(button) || !here())return;
      const print=window.SSEBook.card(button,{art:printArt,relight,still:instantTurns,enter:false,lost:()=>{solidFaults++;if(pullSolid===print)pullSolid=null;}});
      print.host=button;pullSolid=print;
      print.rest(button.hasAttribute("data-back"));
      await print.refresh();
      if(here())pullTimer=setTimeout(()=>{if(here())printNextPull(run,index,button);},750);
    },delay);
  }
  // Print the next card of the pack while this one lies still, behind it and
  // too faint to see. Its own reveal then has nothing left to print.
  function printNextPull(run,index,button){
    const c=run.cards[index+1];
    if(!c || instantTurns())return;
    const item=collectible(c.item),rank=faceRank(item,savedFinish(c)),layer=document.createElement("span");
    layer.className="uv-pull-warm";layer.setAttribute("aria-hidden","true");
    layer.innerHTML='<span class="uv-pull" data-print="'+finishes[rank].id+'"'+(highDrop(pullCue(item,rank))?" data-valuable":"")+'>'+twoSides(item,rank,"")+'</span>';
    button.before(layer);
    applyPrints(layer);
    const gone=()=>!layer.isConnected || run!==packRun || run.index!==index;
    window.SSEBook.ahead(layer.firstElementChild,{art:printArt,gone}).catch(error=>{if(!gone())console.warn(error);})
      .finally(()=>{press?.clear(layer);layer.remove();});
  }
  function dropSolid(){
    solid?.close();solid=null;
    clearTimeout(solidRest);
    solidRest=setTimeout(()=>{if(dialog?.isConnected && !cardHidden())return dropSolid();window.SSEBook?.release();},90000);
    primePages();
  }
  // Print the pages the player can reach next, while nothing moves. A turn
  // uses them if they are ready and folds the flat page if they aren't.
  const leafPrints=new Map();
  let primeTimer=0,priming=false,primeAgain=false,bookShell=null,bookCover=null;
  const PAGE_PAD=8,COVER_PAD=18;
  function leafSign(start,rect){
    const worn=[0,1,2,3].map(i=>{
      const key=binder.slots.get(binder.filtered?.[start+i]?.slot??start+i);
      return key?[sleeveFor(key).id,sleeveFitFor(key),loaderFor(key,sleeveFitFor(key))].join():"";
    });
    return [leaf(start),worn.join(";"),rect,devicePixelRatio,!!press].join("|");
  }
  const bookSize=spread=>{const l=spread.querySelector(".uv-leaf");return l?[l.offsetWidth,l.offsetHeight].join("x"):"";};
  const printDepth=()=>Math.min(2.5,pocketDensity()*Math.max(1,devicePixelRatio||1));
  const calm=()=>!closedBook && !turn && !view && !shop && !dragging && !pageGrip && !opening && !packRun && !find("packpicker")?.open && !cardHidden() &&
    !find("main").hidden && !effectsOff() && !find("list").querySelector(".uv-lid") && !!find("list").querySelector(".uv-spread .uv-leaf");
  let tableFirst=false;
  function primePages(){
    clearTimeout(primeTimer);
    primeTimer=setTimeout(async()=>{
      if(priming){primeAgain=true;return;}
      if(!dialog || !calm())return;
      priming=true;
      try{
        // The table comes before the pages. A pack that finds it missing builds
        // it on the spot, which held up everything for half a second.
        if(!tableFirst){
          tableFirst=true;
          await warmTable();if(!calm())return;
          if(!spareFilm)await prepareFilm();if(!calm())return;
        }
        if(!await warmBook() || !calm())return;
        const at=spreadIndex(),spreads=binder.spreads;
        const want=[[at,4],[at+1,0],[at,0],[at-1,4],[at+1,4],[at+2,0],[at-1,0],[at-2,4]]
          .filter(([i])=>spreads[i]!==undefined).map(([i,side])=>spreads[i]+side);
        for(const start of want){
          if(!calm())return;
          // One picture that never arrives must not hold up the rest.
          await Promise.race([printLeaf(start),new Promise(done=>setTimeout(done,5000))]);
          await new Promise(done=>window.requestIdleCallback?requestIdleCallback(done,{timeout:400}):setTimeout(done,20));
        }
        if(calm())await printCover();
        // The first pack would otherwise wait for these while it moves.
        if(calm() && !pullsWarm){warmPulls(dialog);await new Promise(done=>setTimeout(done,1700));}
      }catch(error){if(calm())console.warn("Binder prints",error);}
      finally{priming=false;if(primeAgain){primeAgain=false;primePages();}}
    },220);
  }
  // The holes and rings belong to the spine. A page that lifts off it takes
  // its own holes along, with the ring ends that pass through them.
  function threadPage(page,spine,{inner,wide,top=0,over=0}){
    const rings=spine.cloneNode(true),edge="calc(100% - "+over+"px)";
    rings.style.cssText="position:absolute;margin:0;"+(inner==="left"?"right":"left")+":calc(100% + 1px)"+";top:"+top+"px;width:"+wide+"px;height:"+spine.offsetHeight+
      "px;background:none;box-shadow:none;clip-path:"+(inner==="left"?"inset(0 -60% 0 "+edge+")":"inset(0 "+edge+" 0 -60%)");
    page.append(rings);
  }
  async function printLeaf(start){
    const spread=find("list").querySelector(".uv-spread"),size=bookSize(spread),sign=leafSign(start,size);
    const known=leafPrints.get(sign);
    if(known){leafPrints.delete(sign);leafPrints.set(sign,known);return;}
    // Lay the page out off the table first, so its pictures can arrive.
    const desk=document.createElement("div");
    desk.hidden=true;desk.innerHTML=leaf(start);dialog.append(desk);
    const node=desk.firstElementChild;
    try{
      const pockets=[...node.querySelectorAll("[data-uv-id]")];
      for(const p of pockets){
        wearSleeve(p,binder.slots.get(Number(p.dataset.pocket)));
        const card=p.querySelector(".uv-card");
        if(press && card.querySelector(".uv-engrave canvas"))card.classList.add("uv-printed");
      }
      // A hidden page never asks for its lazy pictures by itself.
      const images=[...node.querySelectorAll(".uv-model img")];
      for(const img of images)img.loading="eager";
      for(let i=0;i<60 && images.some(img=>!img.getAttribute("src"));i++)await new Promise(done=>setTimeout(done,25));
      if(images.some(img=>!img.getAttribute("src")))return;
      await Promise.all(images.map(img=>img.decode().catch(()=>{})));
      await Promise.all(images.map(img=>{nativeSize(img.parentElement,img);return decode(img.getAttribute("src")).catch(()=>{});}));
      await Promise.resolve();
      if(!calm() || !spread.isConnected || bookSize(spread)!==size)return;
      const model=spread.querySelector(".uv-leaf"),s=getComputedStyle(model);
      node.style.cssText="position:absolute;left:0;top:0;width:"+s.width+";height:"+s.height;
      const spine=spread.querySelector(".uv-spine");
      if(spine)threadPage(node,spine,{inner:node.classList.contains("uv-right")?"left":"right",wide:spine.offsetWidth,top:spine.offsetTop-model.offsetTop-model.clientTop,over:PAGE_PAD});
      spread.append(node);
      const job=window.SSEPrint.print(node,{root:dialog,art:printArt,density:printDepth(),pad:PAGE_PAD,calm:true,gone:()=>!calm()});
      node.remove();
      const sheet=await job;
      if(sheet)leafPrints.set(sign,sheet);
      while(leafPrints.size>12)leafPrints.delete(leafPrints.keys().next().value);
    }finally{desk.remove();node.remove();}
  }
  // The bare binding and the closed cover are the same for every page.
  async function printCover(){
    const spread=find("list").querySelector(".uv-spread"),face=find("bookface"),size=bookSize(spread)+devicePixelRatio;
    if(bookShell?.size===size)return;
    const base={root:dialog,art:printArt,density:Math.max(1.25,Math.min(2,(devicePixelRatio||1)*1.25)),pad:COVER_PAD};
    const inside=window.SSEPrint.print(spread,{...base,hide:".uv-leaf,.uv-page-edge",without:".uv-leaf>*"});
    face.hidden=false;
    const outside=window.SSEPrint.print(face,base);
    face.hidden=true;
    const [a,b]=await Promise.all([inside,outside]);
    if(a && b)bookShell={size,inside:a,outside:b};
  }
  const pageLayers=cards=>cards.flatMap(c=>[...c.querySelectorAll(".uv-engrave canvas")]);
  // Give the pictures' graphics memory back once no pack has been opened for a
  // while. The table itself stays, so the next pack never waits for it.
  function restTable(){
    clearTimeout(tableRest);
    tableRest=setTimeout(()=>{if(packRun || find("packpicker").open)restTable();else window.SSETable?.rest();},90000);
  }
  // Print this kind of pack for the table. True once it can be shown.
  async function tableSkin(product,wrap=dialog){
    const plate=preparePlate(product);
    if(plate.onTable && window.SSETable.has(product.id))return true;
    await window.SSETable.skin(product.id,await wrapperPrints(wrap,plate),foilGrade(product));
    return plate.onTable=true;
  }
  // Unpack a picture in the background. From an image element the browser does
  // it on the page's own time, which held up the wrapper for a moment.
  async function unpackPicture(image){
    const how={premultiplyAlpha:"none"};
    try{
      const raw=await (await fetch(image.src)).blob();
      if(/^image\/(png|webp|jpeg|avif)/.test(raw.type))return await createImageBitmap(raw,how);
    }catch{/* Unpacked here instead. */}
    return createImageBitmap(image,how);
  }
  // The first print of each kind makes the graphics driver stop for a moment.
  // Draw them behind the first sealed pack, too faint to see.
  let pullsWarm=false;
  function warmPulls(slot){
    if(pullsWarm || effectsOff())return;
    pullsWarm=true;
    const layer=document.createElement("span"),unique=[...pool.values()][0],coin=[...currencies.values()][0];
    layer.className="uv-pull-warm";layer.setAttribute("aria-hidden","true");
    layer.innerHTML=[[coin,0],[unique,0],[unique,1],[unique,2]].map(([item,rank])=>
      '<span class="uv-pull" data-valuable data-print="'+finishes[faceRank(item,rank)].id+'">'+twoSides(item,rank,"")+'</span>').join("");
    slot.prepend(layer);
    applyPrints(layer);
    for(const print of layer.children)print.animate([{filter:"brightness(.7)",transform:"perspective(1300px) rotateY(-80deg)"},{filter:"brightness(1.3)",transform:"perspective(1300px) rotateY(0deg)"}],{duration:500,iterations:3});
    setTimeout(()=>layer.remove(),1600);
  }
  function fitTable(wrap,run){
    const scene=find("pack"),slot=find("stackspace"),{product}=run;
    let table=null,hand=null,x=0,y=0,over=false,watcher,ready=false;
    function seat(){
      run.table=table=window.SSETable.single(scene);
      table.options.hidden=cardHidden;
      table.options.lost=()=>{
        watcher?.disconnect();
        run.table=table=null;
        wrap.classList.remove("has-sleeve");
      };
    }
    function watch(){
      watcher=new ResizeObserver(()=>requestAnimationFrame(()=>{if(slot.isConnected)table?.place(slot);}));
      watcher.observe(slot);watcher.observe(scene);
    }
    const follow=()=>table?.face((hand??Number(wrap.classList.contains("show-back")))*Math.PI-.17+.48*x,.054-.226*y,hand!==null);
    function start(){
      ready=true;
      if(over || table || run.phase!=="sealed" || !wrap.isConnected || wrap.matches(".tearing,[data-turning]"))return;
      seat();
      table.pack(product.id,product===jesterPack?2:product.items+1,product===jesterPack);
      table.place(slot);
      table.face((hand??Number(wrap.classList.contains("show-back")))*Math.PI-.17+.48*x,.054-.226*y,true);
      table.draw();
      wrap.classList.add("has-sleeve");
      watch();
    }
    let starting=null;
    if(!effectsOff() && window.SSETable?.ready && preparePlate(product).onTable && window.SSETable.has(product.id))start();
    if(!table)starting=warmTable().then(ok=>ok && tableSkin(product,wrap)).then(async ok=>{
      if(!ok)return false;
      // A pack that is still sliding in lands first.
      await Promise.all(slot.getAnimations().map(move=>move.finished)).catch(()=>{});
      start();
      return true;
    }).catch(error=>{console.warn(error);return false;});
    const flat=fitWrapper(wrap,run,starting || Promise.resolve(true));
    return {starting,
      // This pack was torn before the table was ready. Move its cards there.
      join(left){
        if(table || effectsOff() || !window.SSETable?.ready || !window.SSETable.warmed)return;
        over=false;
        seat();
        table.join(left,product===jesterPack);
        table.place(slot);
        table.draw();
        watch();
      },
      wake(){follow();flat.wake();},
      dispose(){
        if(over)return;
        over=true;watcher?.disconnect();table?.close();
        run.table=table=null;
        flat.dispose();
      },
      turn(angle){
        hand=angle;
        if(!table && ready && angle===null)queueMicrotask(start);
        follow();flat.turn(angle);
      },
      aim(u,v){x=u;y=v;if(table)follow();else flat.aim(u,v);},
      pull(amount,direction){
        if(!table && ready && !amount)setTimeout(start);
        table?.pull(amount,direction);flat.pull(amount,direction);
      },
      release(){
        if(table)table.release(run.cards.length);
        flat.release();
      }
    };
  }
  let cardArt, cardArtRequest;
  function loadCardArt() {
    if (!window.chrome?.webview) return;
    return cardArtRequest ??= webviewJson({type:"poe2-card-index"},20000,"Card art unavailable")
      .then(index=>{cardArt=index;})
      .catch(()=>{cardArtRequest=null;}); // Retry on next visit, keeping the local fallback.
  }
  let pairedResin;
  function resinPrint(){
    if(pairedResin || !window.SSEResin)return pairedResin;
    // Make one transparent print for the same centring and foil pipeline as other cards.
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="448" height="224">
      <image href="${window.SSEResin}" width="224" height="224"/>
      <image href="${window.SSEResin}" width="224" height="224" transform="translate(448) scale(-1 1)"/>
    </svg>`;
    return pairedResin="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  }
  function artFor(item) {
    if(item===doubleResin)return {src:resinPrint() || artFor(pool.get("Revered_Resin")).src,base:""};
    const hash=cardArt?.[item.id];
    if(hash && /^[a-f0-9]{24}$/.test(hash)){
      const src="card-art/"+hash+".webp";
      return {src,base:item.id==="Mastered_Domain" ? src : ""};
    }
    // The PoE 2 market points Caged Mammoth at GlovesStr07 (Titan Mitts).
    // The export retains the older spelling for The Dancing Mirage artwork.
    const alias=item.id==="Caged_Mammoth" ? "Titan Mitts" : item.id==="Vow_of_Noama" ? "Vow of Naoma" : "";
    const valid=src=>src && /^(?:\.\.\/poe2-items\/[a-f0-9]{24}\.webp$|https:\/\/(?:web\.poecdn\.com|cdn\.poe2db\.tw)\/|data:image\/webp;base64,)/i.test(src) ? src : "";
    const src=valid(poe2ItemArt(item.name,item.id)) || (alias && valid(poe2ItemArt(alias))) || (item.id!=="Briarpatch" && valid(lookupIcon(item.name)));
    const base=item.id==="Mastered_Domain" || (item.id==="Briarpatch" && !src) ? valid(poe2ItemArt(item.base)) : "";
    return {src:src||base,base};
  }
  // Inventory sprites have uneven transparent margins. Measure each visible
  // silhouette once, in source pixels, and share its centre across finishes.
  const artCentres=new Map();
  function artCentre(src,img) {
    if(artCentres.has(src))return artCentres.get(src);
    const w=img.naturalWidth,h=img.naturalHeight;
    if(!w||!h||w*h>1024*1024)return [0,0];
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,w,h).data;
    let left=w,right=0,top=h,bottom=0;
    for(let y=0,i=3;y<h;y++)for(let x=0;x<w;x++,i+=4){
      if(pixels[i]<32)continue;
      left=Math.min(left,x);right=Math.max(right,x+1);
      top=Math.min(top,y);bottom=y+1;
    }
    const shift=right>left?[(w-left-right)/(2*w),(h-top-bottom)/(2*h)]:[0,0];
    if(artCentres.size>=600)artCentres.delete(artCentres.keys().next().value);
    artCentres.set(src,shift);
    return shift;
  }
  // Pocket text and borders get a denser print before the book is tilted.
  // Both the still icon and the raised foil use the same final pixel cap.
  const pocketDensity=()=>Math.max(1,2/Math.max(1,window.devicePixelRatio||1));
  const printDensity=node=>node.closest(".uv-pocket")?pocketDensity():node.closest(".uv-draw")?2:1;
  // Keep item pixels at or below source size in both the image and lit canvas.
  // The frame and foil scale independently of the inventory sprite.
  function nativeSize(model,img) {
    const density = Math.max(1,window.devicePixelRatio || 1)/printDensity(model);
    model.style.setProperty("--native-w",img.naturalWidth/density+"px");
    model.style.setProperty("--native-h",img.naturalHeight/density+"px");
    // Small list icons use object-fit alone. Only cards need a second bitmap
    // from the desktop host to measure transparent margins and align the foil.
    if(!model.closest(".uv-card"))return;
    const source=model.querySelector("img"),src=source?.getAttribute("src");
    if(!src||source.hasAttribute("data-currency-art"))return;
    function align(bitmap){
      if(!bitmap||source.getAttribute("src")!==src)return;
      const [x,y]=artCentre(src,bitmap);
      model.style.setProperty("--art-x",x);
      model.style.setProperty("--art-y",y);
      model.style.setProperty("--art-ratio",bitmap.naturalWidth/bitmap.naturalHeight);
    }
    // WebView2 blocks pixel reads from file images. Reuse the decoded
    // texture used for the raised and foil prints in that case.
    if(img===source&&!artCentres.has(src)&&(src.startsWith("../poe2-items/")||src.startsWith("card-art/"))&&window.chrome?.webview){
      decode(src).then(align).catch(()=>{});
    }else if(artCentres.has(src)||img.src.startsWith("data:"))align(img);
  }
  const standards={"vaal":"Vaal","ezomyte":"Ezomyte","karui":"Karui","maraketh":"Maraketh","kalguuran":"Kalguuran"};
  const holoByName=new Map(), holoInks=new Map();
  function holoInk(id,base,low,high,header,names=[]) {
    const rgb=hex=>hex.slice(1).match(/../g).map(part=>parseInt(part,16)/255);
    const ink={id,base,low,high,header,dyes:[base,low,high].map(rgb)};
    holoInks.set(id,ink);
    for(const name of names)holoByName.set(name,ink);
    return ink;
  }
  holoInk("vaal","#ff4108","#ee1246","#ff9131",
    "hue-rotate(-15deg) saturate(1.05) brightness(1.11)",[
    "Ako's Answer","Apep's Supremacy","Arakaali's Gift","Atziri's Acuity","Atziri's Contempt",
    "Atziri's Disdain","Atziri's Rule","Atziri's Splendour","Atziri's Step","Constricting Command",
    "Corona of the Red Sun","Coward's Legacy","Demon Stitcher","Doryani's Prototype","Dream Fragments",
    "Drillneck","Flesh Crucible","Glimpse of Chaos","Greed's Embrace","Hateforge","Idle Hands",
    "Ligurium Talisman","Mahuxotl's Machination","Mask of the Stitched Demon","Powertread","Quatl's Molt",
    "Quecholli","Rathpith Globe","Rearguard","Redflare Conduit","Rise of the Phoenix","Saitha's Spear",
    "Snakebite","Snakepit","Soul Mantle","Soul Tether","Tetzlapokal's Desire","The Adorned",
    "The Covenant","The Vertex","Zalatl's Ire","Zerphi's Genesis","Zerphi's Serape"
  ]);
  holoInk("ezomyte","#7bcaff","#456dff","#75fff3",
    "hue-rotate(174deg) saturate(1.05) brightness(1.27)",[
    "Adonia's Ego","Alkem Eira","Amor Mandragora","Ashrend","Beira's Anguish","Blackbraid","Bluetongue",
    "Brain Rattler","Bramblejack","Briarpatch","Briskwrap","Bristleboar","Brynhand's Mark","Bushwhack",
    "Candlemaker","Chernobog's Pillar","Crown of Thorns","Cursecarver","Deathblow","Deidbell","Dionadair",
    "Dreadroar","Dunkelhalt","Dusk Vigil","Edyrn's Tusks","Elevore","Erian's Cobble","Ervig's Cane",
    "Ezomyte Peak","Facebreaker","Fellflight","Foxshade","Gatecrasher","Goregirdle","Greymake","Hoghunt",
    "Horns of Brynden","Hrimnor's Hymn","Ironbound","Legionstride","Lifesprig","Merit of Service",
    "Midnight Braid","Nighthowl","Northpaw","Oaksworn","Obern's Bastion","Quill Rain","Redbeak",
    "Rondel de Ezo","Rondel of Fragility","Runeseeker's Call","Seske's Spoon","Spiteful Floret",
    "Starkonja's Head","The Blood Thorn","The Fall of the Axe","The Fallen Formation","The Knight-errant",
    "The Sentry","The Smiling Knight","The Vile Knight","Trampletoe","Trenchtimbre","Tyranny's Grip",
    "Wanderlust","Wings of Caelyn","Winter's Bite","Wulfsbane","Wylund's Stake"
  ]);
  holoInk("karui","#94ffb5","#14d8af","#b0ed56",
    "hue-rotate(113deg) saturate(1.05) brightness(1.13)",[
    "Ancestral Arbalest","Blood of the Warrior","Hinekora's Sight","Hinekora's Will","Hyrri's Ire",
    "Kaom's Heart","Kaom's Roots","Lavianga's Spirits","Ngamahu's Chosen","Valako's Roar","Valako's Vice"
  ]);
  holoInk("maraketh","#ffd73a","#fe731c","#fff7a3",
    "hue-rotate(22deg) saturate(1.05) brightness(1.35)",[
    "Crest of Ardura","Eshtera's Path","Safrin's Resolve"
  ]);
  holoInk("kalguuran","#477bf4","#743ffe","#37aeff",
    "hue-rotate(204deg) saturate(1.05) brightness(1.4)",[
    "Aegis Aurora","Duality","Eventide Petals","Eyes of the Runefather","Heroic Tragedy",
    "Keeper of the Arc","Mjölner","Olroth's Resolve","Olrovasara","Serle's Grit","Svalinn",
    "The Unleashed","Twisted Empyrean","Uhtred's Chalice","Waistgate"
  ]);
  const neutralHolo=holoInk("neutral","#ceb681","#adbad4","#ffe2ae",
    "grayscale(.85) brightness(1.26)");
  const mirrorInk=holoInk("mirror","#71c5ff","#8b70ff","#ecf8ff",neutralHolo.header);
  const lockInk=holoInk("lock","#56dcd6","#328ac8","#ecfffc",neutralHolo.header);
  // Corrupted Foil blends the card's own foil with Vaal blood red: the
  // shadows turn crimson, the highlights keep the faction colour. Vaal
  // cards use a darker blood palette so they still differ from Holofoil.
  function mixHex(a,b,t){
    const p=h=>h.slice(1).match(/../g).map(x=>parseInt(x,16));
    return "#"+p(a).map((v,i)=>Math.round(v*(1-t)+p(b)[i]*t).toString(16).padStart(2,"0")).join("");
  }
  function corruptInk(ink){
    const id="corrupt-"+ink.id;
    if(holoInks.has(id))return holoInks.get(id);
    const vaal=holoInks.get("vaal");
    if(ink===vaal)return holoInk(id,"#d8001c","#5c0414","#ffb04a",vaal.header);
    return holoInk(id,mixHex(ink.base,vaal.base,.24),mixHex(ink.low,"#790519",.86),mixHex(ink.high,vaal.high,.12),ink.header);
  }
  function holoPalette(item) {
    if(mirrorFoil(item))return item.art==="hinekoras-lock"?lockInk:mirrorInk;
    return holoInks.get(edition[item.id]?.faction) || holoByName.get(item.name) || neutralHolo;
  }
  function cardDescription(item,rank) {
    const d=edition[item.id],{mark,total}=serial(item,rank);
    return [d.type,standards[d.faction],d.lore,(rank===VAMPIRE?"VF ":item===doubleResin?"67 Series ":"SSE ")+mark+" of "+total,firstSet.edition,firstSet.year].filter(Boolean).join(" · ");
  }
  function cardFoot(item,index,markText) {
    const d=edition[item.id],title=standards[d.faction],{mark,total}=serial(item,index);
    const body=d.lore.split(/\n(?=[-–—]\s)/);
    let text=body.shift(),by=body.join(" ").replace(/^[-–—]\s*/,"");
    // The credit needs a full line even when it only names one speaker.
    const length=d.lore.length+(by?12:0);
    const lines=text.split("\n");
    let fs=length<72?5.55:length<105?5.22:length<135?4.87:length<170?4.58:length<205?4.32:length<220?4:3.78;
    // Preserve verse and short lines where the printed area permits it.
    const widest=Math.max(1,...lines.map(l=>l.length));
    const target=Math.min(fs,178/widest,21/(lines.length+(by?1.15:0)));
    const poetic=/[a-z]\s*\n[A-Z]/.test(text);
    const lineated=lines.length>1 && target>=fs*(poetic ? .89 : .96);
    if(lineated)fs=Math.round(target*100)/100;
    const quote=esc(lineated?text:text.replace(/\s+/g," ")).replaceAll("\n","<br>");
    const area=d.lore?'<span class="uv-verse">'+quote+'</span>'+(by?'<span class="uv-byline">— '+esc(by)+'</span>':''):
      '<span class="uv-collected-type">'+esc(d.type)+'</span>';
    const base=d.lore?d.type:d.category || item.type;
    const series=index===VAMPIRE?"VF":item===doubleResin?"67 Series":mark.startsWith("S")?"Special Series":mirrorFoil(item)?"Mirror Foil":"SSE";
    const faction=index===VAMPIRE?"Vampire foil":item===doubleResin?'<span>'+promoName()+'</span>':title?'<span class="uv-ensign"></span><span>'+esc(finishes[index].id==="holo"?faceName(item,index):title)+'</span>':'<span>'+esc(item.bonus?'Currency':finishes[index].name)+'</span>';
    const model=artFor(item),alt=model.base && model.src===model.base;
    return '<span class="uv-imprint" data-collector="'+(index===VAMPIRE?"VF":"")+mark+'" style="--script-size:'+fs+'cqw">' +
      '<span class="uv-type-line">'+esc(base)+(alt?' · Base art':'')+'</span>'+
      '<span class="uv-flavour">'+area+'</span>'+
      (markText?'<span class="uv-corruption">'+esc(markText)+'</span>':'')+
      '<span class="uv-credit"><span class="uv-affiliation">'+faction+'</span>'+
      '<span class="uv-printcode"><span class="uv-number"><span>'+series+'</span><b>'+mark+'</b><i>/</i>'+total+'</span>'+
      setImprint+'</span></span></span>';
  }
  // Measure just once per distinct title. Keep all letters in the flat of the metal.
  const typeCache=new Map();
  let ruler;
  function titleFor(name){
    if(typeCache.has(name))return typeCache.get(name);
    ruler??=document.createElement("canvas").getContext("2d");
    ruler.font="400 100px 'Palatino Linotype','Book Antiqua',Palatino,Georgia,serif";
    const track=name.length<10?.072:name.length<14?.054:.038;
    const measure=t=>ruler.measureText(t.toUpperCase()).width/100+track*t.length;
    let rows=[name],width=measure(name);
    if(width>10.94 && name.includes(" ")){
      const parts=name.split(" ");
      let best=1e6;
      for(let j=1;j<parts.length;j++){
        const pair=[parts.slice(0,j).join(" "),parts.slice(j).join(" ")];
        const [a,b]=pair.map(measure);
        const penalty=/\b(the|of|a|an|in|and|with|to)$/i.test(pair[0]) ? 1.2 : 0;
        const score=Math.max(a,b)+.14*Math.abs(a-b)+penalty;
        if(score<best){best=score;width=Math.max(a,b);rows=pair;}
      }
    }
    const size=Math.min(rows.length===2?6.98:7.84,59.8/width);
    const html='<span style="--title-size:'+size.toFixed(2)+'cqw;--track:'+track+'em" data-lines="'+rows.length+'">'+rows.map(esc).join('<br>')+'</span>';
    typeCache.set(name,html);
    return html;
  }
  // The Mirror series has an intrinsic foil. Store it as one currency,
  // so an old Mirror still stacks and neither card earns a foil multiplier.
  const faceRank=(item,rank)=>mirrorFoil(item)?2:rank;
  // The Double Resin from the shop's free 67 Pack, before it became a code reward.
  const promoName=()=>snapshot?.legacyPromo?"Legacy promo":"Promo";
  function faceName(item,rank){
    if(item===doubleResin)return promoName();
    if(mirrorFoil(item))return "Mirror foil";
    const finish=finishes[rank];
    const faction=standards[edition[item.id]?.faction];
    return finish.id==="holo" && faction?faction+" foil":finish.name;
  }
  function matchesFinish(item,rank,group){
    if(!group)return true;
    if(group==="foil")return faceRank(item,rank)>0;
    return (mirrorFoil(item)?"mirror":finishes[rank].id)===group;
  }
  // Binder slots identify a finish, not a specific copy in a mixed stack.
  function corruptionMark(item,index){
    if(index===CORRUPT)return "Corrupted Foil";
    const copies=snapshot?.counts.get(item.id)?.byFinish[index];
    return copies?.some(corrupted)?"Corrupted":"";
  }
  function card(item,index,large=false,markText=corruptionMark(item,index),base=holoPalette(item)) {
    index=faceRank(item,index);
    // Corrupted Foils keep their faction (emblem, frame) but draw the foil
    // in a palette blended with Vaal red.
    const vaalFoil=index===CORRUPT;
    if(index===VAMPIRE)base=bloodmoonInk;
    const finish=finishes[index],ink=vaalFoil?corruptInk(base):base;
    const print=(item.bonus?' data-currency="true"':large&&edition[item.id].lore.length>80?" data-long-verse":"")+(index===VAMPIRE?' data-pattern="bloodmoon"':index?' data-pattern="cosmos"':"")+
      (mirrorFoil(item)?' data-look="mirror"':index===2?' data-look="ember"':vaalFoil?' data-look="corrupted"':"");
    return '<span class="uv-card" data-print="'+finish.id+'" data-faction="'+base.id+'"'+(vaalFoil?' data-ink="'+ink.id+'"':"")+(item===doubleResin?' data-series="67"':"")+print+
      ' style="--ink:'+ink.base+';--ink-low:'+ink.low+';--ink-high:'+ink.high+';--ink-header:'+ink.header+'" aria-hidden="true">'+
      '<span class="uv-paper"></span><span class="uv-engrave">'+(index?'<canvas></canvas>':'')+'</span>'+
      '<span class="uv-subject">'+artwork(item,large)+'</span><span class="uv-prism"></span>'+
      (vaalFoil?'<span class="uv-vaal-seal"></span>':'')+
      '<span class="uv-rim">'+(index===2?'<i></i><i></i><i></i><i></i>':'')+'</span><span class="uv-crown"><i class="uv-rule"></i><i class="uv-jewels"><b><i></i></b><b><i></i></b><b><i></i></b></i>'+titleFor(item.name)+'</span>'+
      (item===doubleResin?'<span class="uv-series-67"></span>':'')+cardFoot(item,index,markText)+'</span>';
  }


  // Reuse the sleeve textures, including the WebView bridge for local files.
  function getLogo(layer) {
    if(window.chrome?.webview)return loadWrapperImages(layer).then(images=>images[1]);
    const img=new Image();img.src="art/unique-pack-back.jpg";
    return img.decode().then(()=>img);
  }
  function cardBack(still=false,jester=false) {
    if(jester)void loadJesterArt().catch(()=>{});
    const ink=jester?'<span class="uv-ok-hand"></span>':
      (still?"":'<canvas class="uv-seal"></canvas>')+'<span class="uv-logo-ink"></span>';
    return '<span class="uv-verso" data-print="mirror" aria-hidden="true">'+
      '<span class="uv-ground">'+ink+'</span>'+
      '<span class="uv-cover"></span><span class="uv-crown uv-lip"></span><span class="uv-crown uv-lip uv-heel"></span></span>';
  }
  function twoSides(item,index,markText) {
    return '<span class="uv-holder" data-print="'+finishes[faceRank(item,index)].id+'" aria-hidden="true">'+
      '<span class="uv-turn">'+card(item,index,true,markText)+cardBack(false,item===doubleResin)+'<i class="uv-cut-ends"></i></span></span>';
  }

  // Only the outermost surface catches the moving light. The card keeps
  // its tilt while the pointer is still, independently of the light fading.
  const reflectionIdle=100;
  const reflections=new WeakMap();
  function dimReflection(host){
    if(!host)return;
    const last=reflections.get(host);
    if(!last)return;
    clearTimeout(last.timer);
    reflections.delete(host);
    host.removeAttribute("data-glint");
    for(const key of ["--film-strength","--film-x","--film-y","--film-angle"])
      host.style.removeProperty(key);
  }
  function trackReflection(host,event,rect=host.getBoundingClientRect()){
    if(instantTurns() || !rect.width || !rect.height)return;
    const u=clamp01((event.clientX-rect.left)/rect.width)*2-1;
    const v=clamp01((event.clientY-rect.top)/rect.height)*2-1;
    filmLight(host,u*.227,v*.175);
  }
  // Drive the item, foil and sleeve from the visible face, even while the
  // pointer is captured. The saved side only changes on release.
  function turnCard(host,angle,panel=host){
    const yaw=(angle??0)*Math.PI;
    const rear=Math.cos(yaw)<0;
    const lean=(rear?-1:1)*Math.sin(yaw);
    if(host.querySelector(".uv-series-67")){
      if(angle==null || instantTurns())host.style.removeProperty("--series-x");
      else host.style.setProperty("--series-x",(50+lean*65).toFixed(1)+"%");
    }
    surface?.turn(host,angle==null || rear ? 0 : lean);
    if(solid && host===find("stage"))solid.turn(instantTurns()?null:angle);
    if(pullSolid?.host===host)pullSolid.turn(instantTurns()?null:angle);
    press?.turn(panel,angle==null?null:{host,lean,rear});
    if(angle==null || instantTurns())return dimReflection(host);
    filmLight(host,yaw,0);
  }
  function filmLight(host,yaw,pitch){
    const now=performance.now(),prev=reflections.get(host);
    if(prev && yaw===prev.yaw && pitch===prev.pitch)return;
    const speed=prev?Math.hypot((yaw-prev.yaw)/.227,(pitch-prev.pitch)/.175)*42/Math.max(8,now-prev.at):.18;
    // Match the card's pitch and yaw. A reflected ray sweeps twice the angle.
    const rx=Math.sin(2*yaw),ry=Math.sin(2*pitch);
    const grazing=Math.hypot(rx,ry);
    const falloff=Math.exp(-3.6*(rx+.55*ry+.08)**2);
    const power=(.20+.8*falloff)*(.52+grazing*.86)*Math.min(1,.24+speed);
    host.style.setProperty("--film-x",(50-100*rx+80*ry).toFixed(2)+"%");
    host.style.setProperty("--film-y",(43+80*ry).toFixed(2)+"%");
    host.style.setProperty("--film-angle",(119+9*rx-15*ry).toFixed(1)+"deg");
    host.style.setProperty("--film-strength",power.toFixed(3));
    host.setAttribute("data-glint","");
    clearTimeout(prev?.timer);
    reflections.set(host,{yaw,pitch,at:now,timer:setTimeout(()=>dimReflection(host),reflectionIdle)});
  }

  // CSS tilt also drives the foil trim and the software print. Keep the
  // binder's inline faction colours when returning the print to rest.
  let tiltedPrint=null;
  function resetTilt(print){
    // The live print still owns its position during the return stroke.
    if(!print || print.hasAttribute("data-tilting"))return;
    if(tiltedPrint===print)tiltedPrint=null;
    for(const key of ["--px","--py","--rx","--ry"])print.style.removeProperty(key);
    if(!print.style.length)print.removeAttribute("style");
  }
  function leaveHover(){
    resetTilt(tiltedPrint);
    press?.release();
    surface?.center();
  }
  function tilt(button,event,face=button) {
    const print=face.querySelector(".uv-holder,.uv-card");
    if (!print || instantTurns()) return;
    if(tiltedPrint!==print)resetTilt(tiltedPrint);
    tiltedPrint=print;
    const r=button.getBoundingClientRect();
    const x=Math.max(0,Math.min(1,(event.clientX-r.left)/r.width));
    const y=Math.max(0,Math.min(1,(event.clientY-r.top)/r.height));
    print.style.setProperty("--px",x*100+"%");
    print.style.setProperty("--py",y*100+"%");
    print.style.setProperty("--rx",(0.5-y)*13+"deg");
    print.style.setProperty("--ry",(x-0.5)*16+"deg");
  }
  // Load only the requested local currency artwork, sharing the rank cache.
  // Set the source on the image directly to avoid large data URLs in HTML.
  // Reuse the four bundled rank faces. One background rule per orb keeps
  // large image URLs out of individual prices and long lists of sale offers.
  const pendingArt=new Set(), orbIcons=new Set();
  let orbSheet,vaalDragImage;
  function registerOrb(item,src){
    if(orbIcons.has(item.art) || !src?.startsWith("data:image/webp;base64,") && !/^(?:\.\.\/poe2-items|card-art)\/[a-f0-9]{24}\.webp$/i.test(src))return;
    if(!orbSheet){
      const style=document.createElement("style");
      document.head.appendChild(style);
      orbSheet=style.sheet;
    }
    // Parse each embedded image once. Resolving a large data URL through a
    // custom property on every price makes bulk selection very expensive.
    const orb='[data-orb="'+item.art+'"]';
    orbSheet.insertRule('#unique-vault .uv-money'+orb+'::before,#unique-vault .uv-shop select'+orb+'{background-image:url("'+src+'")}');
    if(item.art==="vaal"){
      // Snapshot only the transparent artwork. Capturing the styled tray
      // element can include the button background in WebView2's drag image.
      const draw=image=>{
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=46;
        canvas.getContext("2d").drawImage(image,0,0,46,46);
        vaalDragImage=canvas;
      };
      // Use the same embedded bitmap as the foil press. A file: URL alone
      // taints a canvas in WebView2, preventing transparent pixel readback.
      const fallback=()=>{
        const image=new Image();
        image.onload=()=>draw(image);
        image.src=src;
      };
      decode(src).then(image=>image?draw(image):fallback(),fallback);
    }
    orbIcons.add(item.art);
  }
  function money(unit,value,style,icon=true){
    if(icon && !orbIcons.has(unit))currencyArt(currency(unit));
    const label=amountText(unit,value,style);
    const art=icon?' class="uv-money" data-orb="'+unit+'"':"";
    return '<span'+art+'>'+esc(label)+'</span>';
  }
  // A Divine value shown like the wallet: orb art plus "Div", or Exalted
  // art plus "Ex" when it is under one Divine and a rate is known.
  function worthMoney(divine){
    if(divine==null || !Number.isFinite(divine))return "—";
    const rate=market?.exaltedPerDivine;
    return divine>=1 || !(rate>0) ? money("divine",divine,"balance") : money("exalted",divine*rate,"balance");
  }
  const payout=(funds,n=1,style="balance")=>walletOrder.filter(u=>funds[u]).map(u=>money(u,funds[u]*n/SCALE,style)).join(" + ");
  function currencyArt(item) {
    if(pendingArt.has(item.id))return;
    pendingArt.add(item.id);
    const sprite=()=>artFor(item).src;
    const source=bonusUnits.includes(item.art)?loadPoe2Script("rank-coins/"+item.art+".js")
      .then(()=>window.SSERankArt[item.art].detail).catch(sprite):Promise.resolve().then(sprite);
    source.then(src=>{
        pendingArt.delete(item.id);
        if(!dialog)return;
        registerOrb(item,src);
        const prints=new Set();
        for(const img of dialog.querySelectorAll('img[data-currency-art="'+item.id+'"]:not([src])')){
          if(src){
            img.src=src;
            // Unlike item art, the Mirror texture arrives after the first
            // print pass. Remount just the hosts waiting on that image.
            if(mirrorFoil(item) && img.closest(".uv-card")){
              const host=img.closest("[data-v-stage],[data-v-list],[data-v-owned],[data-v-peek],[data-v-packpeek],[data-v-deck],[data-v-pack]");
              if(host)prints.add(host);
            }
            if(view && !view.comparing && find("stage").contains(img))light(find("stage"),false);
            const pull=img.closest(".uv-pull:not(.departing):hover");
            if(pull)light(pull,false);
          }
          else img.nextElementSibling.hidden=false;
        }
        for(const host of prints)applyPrints(host);
      });
  }
  function artwork(item,large=false) {
    if(item.bonus){
      currencyArt(item);
      return `<span class="uv-model"><img data-currency-art="${item.id}" alt="" draggable="false" decoding="async"><span class="uv-unavailable" hidden>${insignia}<span>${esc(item.name)}</span></span></span>`;
    }
    const {src,base} = artFor(item);
    return `<span class="uv-model"${base ? ` data-art-id="${esc(item.id)}"` : ""}${base && src===base ? ' data-base-art="true"' : ""}>${src ? `<img src="${esc(src)}" alt="" decoding="async" draggable="false" referrerpolicy="no-referrer" ${large ? "" : 'loading="lazy"'}>` : ""}
      <span class="uv-unavailable" ${src ? "hidden" : ""}>${insignia}<span>${esc(item.name)}</span></span></span>`;
  }
  function label(item) {
    return item.name + " · " + item.base;
  }
  // Keep the original print searchable alongside the current league listing.
  const listingAliasText=item=>listingAliases.get(item.id)?.join(" ") || "";
  const matchesLabel=(item,query)=>label(item).toLowerCase().includes(query) ||
    listingAliasText(item).toLowerCase().includes(query);
  function hint(item) {
    const lore = typeof poe2Items !== "undefined" && poe2Items?.lore?.[item.id];
    const lines = item.mods.map(m=>`<p>${esc(m)}</p>`);
    const count = snapshot.counts.get(item.id);
    const stateText = count ? `${count.copies} collected${count.foil ? "  ·  "+count.foil+" foil" : ""}` : "Missing";
    const observed = item.example?.split(/\s*·\s*/);
    const type = item.type === "Body Armours" ? "Body Armour" : item.type;
    return `<div class="uv-tip-title"><strong>${esc(item.name)}</strong>${esc(item.base)}</div>
      <div class="uv-tip-body">
        <div class="uv-type">${esc(type)}</div>
        ${observed ? `<div class="uv-properties">${observed.slice(1).map(s=>`<p>${esc(s).replace(/ (\d+)$/, ' <b>$1</b>')}</p>`).join("")}</div>
          <hr><div class="uv-level">Requires ${esc(observed[0])}</div>` : ""}
        <hr>${observed ? lines.shift()+"<hr>" : ""}
        <div>${lines.join("")}</div>
        ${typeof lore==="string" ? `<div class="uv-lore">${esc(lore)}</div>` : ""}
        <small>${observed ? "Observed roll" : "Catalogue highlights"}  ·  ${stateText}<br><span data-v-dropinfo>${esc(dropInfo(item))}</span></small>
      </div>`;
  }
  function hideHint() {
    if (tooltipTarget) tooltipTarget.removeAttribute("aria-describedby");
    tooltipTarget = null;
    find("tip").hidden = true;
    clearTimeout(hoverTimer);
    if(printPreview){
      const host=printPreview;
      printPreview=null;
      dimReflection(host);
      press?.clear(host);
      host.hidden=true;
      host.replaceChildren();
    }
    // Price updates can dismiss a hint while a pull is still being turned.
    if (!view && packRun?.phase!=="cards") surface?.clear();
  }
  function showPrintPreview(host,item,rank,sleeved=false){
    printPreview=host;
    host.innerHTML=card(item,rank,true,sleeved?corruptionMark(item,rank):"");
    if(sleeved)wearSleeve(host,printKey(item.id,rank));
    host.hidden=false;
    applyPrints(host);
  }
  function showHint(button) {
    if (!button || tooltipTarget === button) return;
    const item = collectible(button.dataset.uvId);
    if (!item) return;
    hideHint();
    const tip = find("tip");
    tooltipTarget = button;
    if(!view && button.closest("[data-v-owned]")){
      // Don't render an enlarged foil for each card crossed on the way to
      // another stack. Pointer exit and drag both cancel this preview.
      hoverTimer=setTimeout(()=>{
        if(tooltipTarget!==button || !button.isConnected || dragging || view || !inDrawer())return;
        const rank=Number(button.dataset.rank);
        showPrintPreview(find("peek"),item,rank,!!snapshot.counts.get(item.id)?.byFinish[rank]?.length);
      },85);
      return;
    }
    button.setAttribute("aria-describedby",tip.id);
    tip.innerHTML = hint(item);
    tip.hidden = false;
    tip.classList.toggle("uv-foil", view ? view.foil : !!snapshot.counts.get(item.id)?.foil);
    const r = button.getBoundingClientRect();
    const space=Math.max(r.left,innerWidth-r.right)-20;
    tip.style.maxWidth=view && space>=250?Math.floor(space)+"px":"";
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const right = r.left+r.width/2 < innerWidth/2;
    const left = right ? r.right + 12 : r.left - w - 12;
    tip.style.left = Math.max(8,Math.min(innerWidth-w-8,left))+"px";
    tip.style.top = Math.max(8,Math.min(innerHeight-h-8,r.top+(r.height-h)/2))+"px";
    if (!view) hoverTimer = setTimeout(()=>{
      if (tooltipTarget === button && !view && button.isConnected) {
        light(button,!cards && !!snapshot.counts.get(item.id)?.foil);
      }
    },160);
  }
  function light(button,foil) {
    if (press && button.querySelector(".uv-engrave canvas")) { surface?.clear(); return; }
    const model = button.querySelector(".uv-model");
    if (!model?.querySelector("img[src]")) { surface?.clear(); return; }
    surface ||= makeSurface();
    surface.show(model,foil);
  }
  // Printed foil patterns are independent of loot RNG and the inventory sprite.
  // Rasterise each print just once per open vault, then reuse it in the binder.
  const sheets=new Map();
  const tau=Math.PI*2;
  function seeded(seed) {
    let n=seed;
    return ()=>{ n=(Math.imul(n,1664525)+1013904223)>>>0; return n/4294967296; };
  }
  function cosmosPlate(){
    if(sheets.has("cosmos"))return sheets.get("cosmos");
    const tile=document.createElement("canvas");
    tile.width=576;tile.height=864;
    const g=tile.getContext("2d"),rnd=seeded(19823);
    // Use the catalog's original Cosmos positions and spin. Each disc
    // has its own tilt response, a bevel along its edge and a cut plane.
    const disc=(x,y,r,alpha,spoke=false)=>{
      const hue=.66+.63*y/864-.8*x/576+.36*rnd(),phi=tau*hue;
      const normal=Math.round(30+190*(hue-Math.floor(hue)));
      const b=spoke?252:Math.round(30+164*(.5+.5*Math.sin(phi*3.)));
      const colour=(a,value)=>'rgba('+normal+','+value+','+b+','+a+')';
      const fill=g.createLinearGradient(x-r*.78,y-r*.6,x+r*.78,y+r*.6);
      fill.addColorStop(0,colour(.96,240));fill.addColorStop(.09,colour(.93,185));
      fill.addColorStop(.40,colour(.96,133));fill.addColorStop(.84,colour(.87,63));fill.addColorStop(1,colour(.89,190));
      g.fillStyle=fill;g.globalAlpha=alpha;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
    };
    for(let i=0;i<1580;i++){
      const r=.5+Math.pow(rnd(),4.8)*(i<295?12:4.7);
      disc(576*rnd(),864*rnd(),r,.32+.67*rnd());
    }
    for(const [cx,cy,scale] of [[117,249,1.03],[456,486,.82]]){
      for(let i=0;i<43;i++){
        const t=i*.218,r=scale*(6+t*6.75);
        disc(cx+r*Math.cos(t),cy+r*Math.sin(t),scale*(2.1+rnd()*2.4),.94,true);
      }
    }
    g.globalAlpha=1;
    sheets.set("cosmos",tile);return tile;
  }

  // Share a single bitmap request across the side-by-side view.
  function decode(src) {
    if (bitmaps.has(src)) return bitmaps.get(src);
    if (bitmaps.size>=14) bitmaps.delete(bitmaps.keys().next().value);
    const task=readBitmap(src).catch(error=>{
      if(bitmaps.get(src)===task)bitmaps.delete(src);
      throw error;
    });
    bitmaps.set(src,task);
    return task;
  }
  async function readBitmap(src) {
    let url=src;
    const hash=src.match(/\/([a-f0-9]{24})\.webp$/)?.[1];
    if (hash && window.chrome?.webview) {
      url=(await webviewJson({type:"poe2-unique-art",hash},5000,"Item image unavailable")).image;
    }
    if (!url || (url!==pairedResin && !url.startsWith("data:image/webp;base64,"))) return null;
    const bitmap=new Image();
    bitmap.src=url;
    await bitmap.decode();
    return bitmap;
  }

  // Both the inventory view and the foil press turn the same textured relief.
  // The two mip levels keep broad forms smooth without losing the raised detail.
  const projectionScale=.948;
  const itemCells=96;
  function itemScale(img,w,h,inkScale=1){
    return Math.min(w/img.naturalWidth,h/img.naturalHeight,inkScale/Math.max(1,devicePixelRatio||1));
  }
  const itemMesh=`
    const float zoom=${projectionScale};
    vec4 projectItem(vec3 p){return vec4(p.xy*zoom,-p.z*.55,1.-p.z*.11);}
    vec2 gridPoint(int n){
      const ivec2 corners[6]=ivec2[6](ivec2(0,0),ivec2(1,0),ivec2(1,1),ivec2(1,1),ivec2(0,1),ivec2(0,0));
      int cell=gl_VertexID/6;
      return vec2(ivec2(cell%n,cell/n)+corners[gl_VertexID%6]);
    }
    vec3 turnItem(vec2 st,vec2 xy,vec2 look,float scale){
      vec4 fine=textureLod(art,st,1.35),wide=textureLod(art,st,3.1);
      float height=.044*wide.a+.036*dot(fine.rgb,vec3(.3,.55,.15))+.035*dot(wide.rgb,vec3(.3,.55,.15));
      float a=look.x*.27, b=look.y*.19;
      vec3 p=vec3(xy,height*scale);
      p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
      p.yz=mat2(cos(b),-sin(b),sin(b),cos(b))*p.yz;
      return p;
    }`;

  // One offscreen context serves every printed front. Binder thumbnails
  // use one static impression each until the pointer is over a card.
  let press,pendingPrints;
  const bitmaps=new Map();
  // A reusable light map behind the raised currency. Tilt steers existing
  // streaks with inertia. Positions wrap beyond the window, never on the art.
  let starfall;
  function makeStarfall(){
    const {sin,cos,PI,max,min,floor}=Math,tau=2*PI;
    const frac=x=>x-floor(x);
    const white='#fffaff',sun='#ffe5a5',gold='#ffbf59',rose='#ff89cc';
    let seed=35781;
    function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const bank=Array.from({length:394},()=>Array.from({length:10},rand));
    const field=document.createElement('canvas');
    field.width=504;field.height=404;
    const g=field.getContext('2d',{alpha:false});
    const sprites=new Map();
    // Small emissive sprites replace per-particle blur filters and shadow passes.
    function glow(x,y,r,color,power=.5,ry=r){
      if(power<=.004||r<=0||ry<=0)return;
      let s=sprites.get(color);
      if(!s){
        s=document.createElement('canvas');s.width=s.height=128;
        const b=s.getContext('2d'),f=b.createRadialGradient(64,64,0,64,64,64);
        for(const [stop,k] of [[0,'ff'],[.08,'ec'],[.19,'a7'],[.33,'65'],[.55,'28'],[.8,'0b'],[1,'00']])f.addColorStop(stop,color+k);
        b.fillStyle=f;b.fillRect(0,0,128,128);sprites.set(color,s);
      }
      g.globalAlpha=min(1,power);g.drawImage(s,x-r,y-ry,r*2,ry*2);
    }
    function dot(x,y,r,color,alpha=1){
      if(alpha<=.01)return;
      g.globalAlpha=min(1,alpha);g.fillStyle=color;
      g.beginPath();g.arc(x,y,r,0,tau);g.fill();
    }
    function star(x,y,r,col,intensity=1,angle=0){
      if(r<.2||intensity<.02)return;
      glow(x,y,r*1.95,col,intensity*.52);
      glow(x,y,r*.62,col,intensity*.7);
      g.save();g.translate(x,y);g.rotate(angle);
      g.globalAlpha=min(1,intensity);g.fillStyle=white;
      const w=max(.54,r*.095);
      g.beginPath();g.moveTo(0,-r);
      g.quadraticCurveTo(w*.26,-w*.25,r*.76,0);g.quadraticCurveTo(w*.27,w*.24,0,r);
      g.quadraticCurveTo(-w*.29,w*.25,-r*.76,0);g.quadraticCurveTo(-w*.27,-w*.3,0,-r);g.fill();g.restore();
      dot(x,y,max(.61,r*.1),white,intensity);
    }
    // Print the distant stars once in card space. Only the shooting stars
    // and their trails react to time and tilt.
    g.save();g.translate(252,202);g.globalCompositeOperation="lighter";
    for(let i=260;i<bank.length;i++){
      const [u,v,s,h,w]=bank[i];
      const x=490*(u-.5),y=422*(v-.5);
      const k=(.3+.7*w*w)*(.53+.60*s);
      const tint=i%4===0?sun:i%3===0?"#a0d3ff":white;
      if((i-260)%9===0)star(x,y,2.5+8*s,tint,k);
      else {dot(x,y,.6+1.35*h*h,tint,k);if(h>.65)glow(x,y,4+h*6,tint,.46*k)}
    }
    glow(-158,167,300,'#7e55ff',.22,145);
    glow(-140,-94,244,'#3459ff',.14,110);
    glow(213,-195,280,'#fb8743',.19,200);glow(-190,211,170,rose,.1);
    g.restore();
    const backdrop=field.cloneNode();
    backdrop.getContext("2d",{alpha:false}).drawImage(field,0,0);
    function paint(row,dt,px,py){
      const turn=frac(row.elapsed*.1),a=turn*tau;
      g.drawImage(backdrop,0,0);
      g.save();g.translate(252,202);g.globalCompositeOperation="lighter";
      const paths=row.starlight??=[];
      const brightCount=8;
      for(let i=0;i<29;i++){
        const [b,c,d,e,f,h,j,k]=bank[35+i],bright=i<brightCount;
        const speed=bright?3:1+floor(c*3);
        const u=frac((bright?i/brightCount+.032*b:b)+.73*speed);
        const s=paths[i]??={x:604*((bright?frac(i*.618+.12*f):f)-.5)+316-u*644,y:-234+u*502,vx:-.78,vy:.61};
        const follow=1-Math.exp(-dt*(4+6*e));
        s.vx+=(-.78+(1.7+.5*h)*px+.12*(d-.5)-s.vx)*follow;
        s.vy+=(.61+(1.45+.56*j)*py+.14*(e-.5)-s.vy)*follow;
        s.x=frac((s.x+dt*82*speed*s.vx+416)/832)*832-416;
        s.y=frac((s.y+dt*82*speed*s.vy+340)/680)*680-340;
        const {x,y}=s;
        const alpha=clamp01((416-Math.abs(x))/142)*clamp01((340-Math.abs(y))/135)*(bright?.86:.36);
        if(alpha<.015)continue;
        const len=(bright?54+65*h:19+45*d)*Math.min(1.23,.3+.7*Math.hypot(s.vx,s.vy));
        const sz=bright?1.45+1.58*k:.54+.56*k;
        g.save();g.translate(x,y);g.rotate(Math.atan2(-s.vy,-s.vx));
        const col=i%5===0?'#ff9377':i%3===0?'#d6d6ff':gold;
        const fire=g.createLinearGradient(0,0,len,0);
        fire.addColorStop(0,white);fire.addColorStop(.19,sun);fire.addColorStop(.47,col+'b9');fire.addColorStop(1,col+'00');
        g.fillStyle=fire;
        for(const [scale,p] of [[4,.08],[1.65,.21],[.66,.95]]){
          g.beginPath();g.moveTo(-sz,0);g.lineTo(sz*1.5,sz*scale);g.lineTo(len,0);g.lineTo(sz*1.5,-sz*scale);g.closePath();g.globalAlpha=p*alpha;g.fill();
        }
        if(bright){
          glow(11,0,76,col,.6*alpha,sz*3.2);
          for(let j=0;j<16;j++){
            const p=bank[138+j+i*3],s=frac(p[2]+turn*7);
            dot(s*len,(p[3]-.5)*s*24,.5+p[6],col,alpha*(1-s)*.89);
          }
        }
        g.restore();
        star(x,y,sz*(bright?5.65:4.1),col,alpha*(.84+.15*sin(a*6+e*43)));
      }
      g.restore();
      return field;
    }
    return {backdrop,paint};
  }
  async function foilPress() {
    const work=document.createElement("canvas");
    work.width=504;work.height=756;
    const gl=cardGraphics(work,{alpha:false,antialias:false,depth:false,stencil:false});
    if(!gl) return null;
    // One extra ring of vertices covers the rest of the sheet. The foil grain
    // stays in card space while the inventory art turns in its own plane.
    const cells=itemCells;
    const vertex=`#version 300 es
      precision highp float;
      uniform sampler2D art;
      uniform vec2 fit;
      uniform vec4 artBox;
      uniform vec3 gesture;
      out vec2 artUV;
      out vec3 surfacePos;
      ${itemMesh}
      void main(){
        if(gesture.z<=0.){
          vec2 p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
          vec2 xy=(vec2(p.x,1.-p.y)-artBox.xy)*vec2(1.,1.5);
          artUV=xy/fit+.5;
          surfacePos=vec3(xy,0.);
          gl_Position=vec4(2.*p-1.,0.,1.);
          return;
        }
        const int N=${cells};
        vec2 st=(gridPoint(N+2)-1.)/float(N);
        vec2 outer=step(.501,abs(st-.5));
        vec2 xy=mix((st*2.-1.)*fit,sign(st-.5)*vec2(1.6,2.4),outer);
        artUV=.5+.5*xy/fit;
        // Keep the print in the same local coordinates as Standard.
        vec2 box=artBox.zw*vec2(1.,1.5);
        float depth=(1.-max(outer.x,outer.y))*gesture.z;
        surfacePos=turnItem(st,xy/(box*zoom),gesture.xy,depth);
        vec4 projected=projectItem(surfacePos);
        vec2 clip=(2.*artBox.xy-1.)*projected.w+projected.xy*artBox.zw;
        gl_Position=vec4(clip.x,-clip.y,0.,projected.w);
      }`;
    const fragment=`#version 300 es
precision highp float;
in vec2 artUV;
in vec3 surfacePos;
uniform vec3 gesture;
out vec4 pixel;
uniform sampler2D art, die, stars;
uniform vec2 lean, fit, size;
uniform vec3 ripple;
uniform vec4 artBox;
uniform int kind;
uniform bool verso;
uniform bool mirrorGlass;
uniform vec3 sourceTint, lowTint, highTint;
const vec3 ivory=vec3(1.,.958,.817);
float sat(float v){return clamp(v,0.,1.);}
float luma(vec3 v){return dot(v,vec3(.28,.58,.14));}
float sq(float v){return v*v;}
float gleam(float d,float width){return exp(-sq(d/width));}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 rainbow(float x){
  float phase=6.2831853*(x-.53);
  float bend=sin(phase);
  vec3 pair=mix(lowTint,highTint,bend*.5+.5);
  return mix(sourceTint,pair,.86*abs(bend))*(.74+.24*cos(phase+.35));
}
// All prints use the same physical dimensions, so the engraving remains
// on the card as the lighting and the shallow relief of the item move.
float paperNoise(vec2 p){
  vec2 f=fract(p),i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Each cell carries a single coal with a white-hot edge and a cooling tail.
// The columns have independent speeds, with a smooth lateral flow across them.
uniform float fireTime;
vec3 sparks(vec2 q,float time,float cells,float speed,float seed,float gain){
  float sway=sin(9.*q.y-1.3*time+seed);
  q.x+=.020*sway+.010*sin(q.y*20.+q.x*8.+time*.57);
  q.x+=lean.x*(.026+seed*.009)+.046*seed;
  float col=floor(q.x*cells);
  float velocity=speed*(.67+.72*hash(vec2(2.7+seed,col)));
  vec2 flow=vec2(q.x,q.y+time*velocity+seed+.02*lean.y)*cells;
  vec2 id=floor(flow)+seed;
  float s=hash(id);
  float h=hash(id+52.338);
  float phase=6.283185*s+time*(.89+h);
  vec2 drift=vec2(.087*sin(phase),.058*cos(phase*.7));
  vec2 pt=(fract(flow)-.5-.43*(vec2(hash(id+31.),h)-.5)-drift)/cells;
  float heat=smoothstep(-.43,-.30,q.y)*(.39+.61*smoothstep(-.35,.32,q.y));
  float life=(.25+.75*smoothstep(.02,.94,s))*(.81+.19*sin(h*17.+4.77*time+phase));
  float dx=pt.x+pt.y*(.15*cos(phase)-.3*cos(9.*q.y-1.3*time+seed));
  float thick=(.009+.019*h*h)/cells;
  float px=.61/size.x;
  float hot=gleam(dx,thick+px)*gleam(pt.y,(1.+2.35*s*s)*thick+px);
  float trail=gleam(dx,thick*.57+px)*gleam(max(pt.y,0.),(.045+.115*s*s)/cells);
  trail*=smoothstep(-.2,.3,pt.y*cells*8.)*(.13+.57*h);
  float haze=gleam(length(pt),(.075+.051*h)/cells);
  float l=heat*life*gain;
  return l*(vec3(1.91,.86,.31)*hot+vec3(1.31,.25,.023)*trail+
            vec3(.56,.080,.016)*haze);
}
vec3 coals(vec2 q,float t){
  return sparks(q,t,8.3,.108,3.6,1.27)+sparks(q,t,13.7,.058,1.3,.78)
       + sparks(q,t,18.2,.158,2.6,.43);
}

vec4 sampleArt(vec2 p,float mip){
  vec4 ink=textureLod(art,clamp(p,.0,1.),mip);
  if(verso){
    float peak=max(ink.r,max(ink.g,ink.b));
    ink.a=smoothstep(.034,.125,peak);
    ink.a*=1.-smoothstep(.457,.499,abs(p.y-.5));
  }
  ink.a*=1.-step(.4999,max(abs(p.x-.5),abs(p.y-.5)));
  return ink;
}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  uv.y=1.-uv.y;
  vec2 p=(uv-artBox.xy)*vec2(1.,1.5);
  if(!verso&&kind>=2&&(uv.y<.156||uv.y>.695)){pixel=vec4(0.,0.,0.,1.);return;}
  vec2 a=artUV;
  float mip=max(0.,log2(max(length(dFdx(a)*vec2(textureSize(art,0))),.01))-.48);
  vec2 texels=vec2(textureSize(art,0));
  vec2 texel=a*texels-.5, f=fract(texel);
  vec2 centre=(floor(texel)+smoothstep(.0,1.,f)+.5)/texels;
  vec4 ink=sampleArt(mix(centre,a,smoothstep(.0,.5,mip)),mip);
  vec2 stepUV=max(.93/texels,.92/(size.x*fit));
  vec4 left=sampleArt(a-vec2(stepUV.x,0),mip), right=sampleArt(a+vec2(stepUV.x,0),mip);
  vec4 top=sampleArt(a-vec2(0,stepUV.y),mip), bottom=sampleArt(a+vec2(0,stepUV.y),mip);
  vec2 edge=vec2(left.a-right.a,top.a-bottom.a);
  vec2 relief=vec2(luma(left.rgb-right.rgb),luma(top.rgb-bottom.rgb));
  // Recover the highlights lost when sampling small inventory sprites.
  vec3 detail=ink.rgb-(left.rgb+right.rgb+top.rgb+bottom.rgb)*.25;
  float inside=min(min(left.a,right.a),min(top.a,bottom.a));
  ink.rgb=clamp(ink.rgb+.46*detail*inside,0.,1.);
  float contour=sat(length(edge)),tone=luma(ink.rgb);
  // Feather the shadow before the texture edge on small jewellery.
  vec2 dist=abs(a-.5);
  float fade=1.-smoothstep(.365,.498,max(dist.x,dist.y));
  // Anchor the contact and soft shadows at the two Standard offsets.
  float density=texels.x/fit.x;
  float contact=sampleArt(a-vec2(0.,.0048)/fit,max(mip,log2(.009*density))).a*fade;
  float shadow=sampleArt(a-vec2(0.,.022)/fit,max(mip,log2(.034*density))).a*fade;
  vec2 lamp=vec2(.43*lean.x,-.14+.47*lean.y);
  float radius=length(p);
  float grain=hash(floor(uv*vec2(545.,818.)));
  if(verso){
    // Quiet black glass. The moving reflection sits above the finished
    // print so it can fade without changing the card or the raised logo.
    float pane=gleam(length(p*vec2(1.,.78)),.47);
    vec3 silver=vec3(.87,.923,1.),warm=vec3(1.,.866,.707);
    vec3 black=vec3(.006,.007,.011)+silver*.033*pane;
    black+=.004*(grain-.5);
    // Keep the supplied logo's red enamel and chisel marks. Raised edges
    // pick up a sharper reflection than the flat mirror beneath them.
    float facet=dot(normalize(vec3(relief*2.4+edge,.74)),normalize(vec3(lamp.x-.22,lamp.y-.10,.57)));
    float spec=pow(sat(facet),16.);
    float bevel=sat(length(relief)*2.15+.41*contour);
    float red=sat((ink.r-max(ink.g,ink.b))*3.3);
    float raised=smoothstep(.15,.77,tone);
    float grainLight=.15+.58*bevel+.55*raised;
    vec3 metal=ink.rgb*(1.005+.032*pane)+ink.rgb*vec3(.17,.03,.008)*red;
    metal+=warm*(.19*spec+.066*pane)*grainLight;
    metal+=silver*.066*pane*(.23+.85*bevel+.5*raised);
    metal+=vec3(.204,.037,.021)*red*(.22+.26*pane);
    vec3 peaks=max(metal-.82,.0);
    metal=min(metal,vec3(.82))+.18*(1.-exp(-5.55*peaks));
    pixel=vec4(mix(black,metal,ink.a)+warm*contour*.035*pane,1.);
    return;
  }
  vec4 cut=texture(die,uv);
  // Keep the cut marks fixed while the viewing angle changes.
  float angle=dot(lean,vec2(.62,.47));
  float v=p.y-lean.y*.86-.14*lean.x;
  float reliefLight=dot(relief,vec2(.93,.68))+.52*dot(edge,vec2(.76,.48));
  float bevel=sat(length(relief)*2.28+.54*contour);
  float facet=dot(normalize(vec3(relief*2.2+edge,.7)),normalize(vec3(lamp.x-.18,lamp.y-.18,.52)));
  float spec=pow(sat(facet),13.);
  vec2 local=(a-.5)*fit/max(fit.x,fit.y);
  vec3 mineral=mix(vec3(.026,.021,.043),vec3(.044,.053,.085),sat(1.-radius));
  vec3 ground=mineral+sourceTint*(.022+.054*sat(1.-radius));
  // One circular foil sheet, with different silvering for each rarity.
  ground+=sourceTint*(.031+.026*sat(1.-radius));
  float travel=.33*lean.x-.61*lean.y;
  // Keep the brighter foil and its interference colours under diffuse light.
  // Only the raised metal catches fine highlights as it tilts.
  vec3 film=(.162*rainbow(.53+.47*p.x+.33*travel)+.071*ivory)*gleam(radius,.51)+.032*rainbow(v+angle);
  float sweep=.9*local.x-.44*local.y+.85*travel+.063*reliefLight;
  float band=gleam(sweep,.325),line=.47*gleam(sweep+.03,.134);
  float streak=.38*gleam(sweep+.255,.216);
  vec3 glaze=mix(rainbow(.69+sweep*2.),ivory,.18);
  float glint=sat(.13+.61*bevel+.72*tone);
  float polish=.065+.37*band+.395*streak+.25*gleam(sweep-.31,.082);
  vec3 metal=ink.rgb*(.97+.095*band)+glaze*polish*glint;
  metal+=ivory*(.255*line+.315*spec)*glint;
  metal=mix(ink.rgb,metal,.66+.34*gesture.z);
  vec3 over=contour*glaze*(.11+.43*band);
  vec3 face=ground+film*.78+.022*grain;
  float scatter=.89,swirlTone=0.;
  // Vampire Foil only. Print the moving sky beneath the normal item and its shadow.
  if(kind==5){
    vec2 pos=vec2(uv.x,(uv.y-.15)/.517);
    vec3 sky=texture(stars,pos).rgb;
    // The reflection is already masked to the blood ink on the sky layer.
    // Red windows and the moon must not light up with the blood.
    face=mix(ground,sky,.82)+.34*film+.009*grain;
    // Let the same moving light spread across the dark print. Keep the
    // fine highlights on the raised artwork, with a softer pearl tint.
    float softBand=gleam(sweep,.43);
    vec3 pearl=mix(glaze,ivory,.64);
    metal=mix(ink.rgb+pearl*(.055+.25*softBand)*glint,metal,.42);
    over=contour*pearl*(.055+.19*softBand);
    face+=.048*pearl*softBand;
    scatter=0.;
  }
  if(kind==2){
    vec2 q=p;
    float edgeFade=.26+.74*smoothstep(.054,.32,radius);
    float warmth=gleam(length(q+vec2(.4*lean.x,-.33*lean.y)),.5);
    float shine=.28+.71*warmth;
    vec3 gold=vec3(1.,.662,.294),silver=vec3(.767,.873,1.);
    vec3 base=vec3(.038,.032,.043),pigment=gold;
    vec3 field=vec3(0.),etch=vec3(0.);

    base=vec3(.085,.017,.024);
    float t=fireTime;
    float up=sat(.5+q.y),stipple=paperNoise(q*9.+1.6);
    float dust=pow(hash(floor(q*vec2(381.,298.))),17.);
    float cinder=warmth*warmth;
    pigment=mix(vec3(.99,.239,.106),vec3(1.,.736,.398),.28+.51*cinder);
    float offset=.5+.5*sin(17.*q.x+2.3*angle+6.*stipple+4.*q.y);
    field=vec3(.844,.136,.045)*(.036+.19*stipple*up+.084*offset*up+.062*warmth);
    field+=pigment*(.028+.30*dust*shine)*(.23+.79*up)+gold*.057*cinder;
    // Fine curling convection in the last few millimetres above the lower rail.
    vec2 air=vec2(q.x*7.,q.y*4.2+t*.41);
    float curl=paperNoise(air+paperNoise(air*1.53+t*.07)*1.12);
    float draft=paperNoise(air*vec2(1.71,1.1)+vec2(curl*2.7,-t*.08));
    float flick=.52+.20*sin(2.7*t+.7)+.15*sin(t*4.91+2.18)+.13*sin(1.86*t+q.x*12.);
    float hearth=gleam(q.y-.433,.119+draft*.093);
    float plume=smoothstep(.32,.88,draft)*smoothstep(.07,.44,q.y);
    float edgeHeat=gleam(q.y-.407+.018*curl,.027+.014*draft);
    field+=vec3(1.,.194,.029)*(hearth*(.115+.145*curl+.049*flick)+.16*plume);
    field+=vec3(1.,.419,.067)*(.155+.206*plume)*edgeHeat;
    field+=coals(q,t)*(1.+.37*gesture.z);
    scatter=.46*pow(.34+.73*up,1.65);
    swirlTone=1.;
    // Firelight reflected from below keeps the object itself readable.
    float rimLight=glint*bevel*(.27+.6*up)*(.45+.55*flick)+.48*contour*up;
    float glintWarm=gleam(q.y-.27+.065*sin(q.x*13.+t*1.45)+lean.y*.12,.156);
    etch=pigment*(.24*dust+.067*offset)*shine+vec3(1.,.334,.052)*
      (.19*rimLight+.27*glintWarm*rimLight+.116*up*glintWarm*(.25+.75*flick));

    float tintMix=length(sourceTint-vec3(.808,.714,.506))>.12?.245:.055;
    pigment=mix(pigment,sourceTint,tintMix);
    vec3 dyed=mix(field,sourceTint*luma(field)*1.16,tintMix);
    face=base+dyed*(.67+.33*edgeFade)+.015*(grain-.28)+sourceTint*.011;
    float shineItem=.92*gleam(sweep,.23);
    vec3 stamped=mix(ink.rgb,metal,.43+.13*gesture.z);
    metal=stamped+etch*(.085+.82*glint)+pigment*glint*(.079+.23*shineItem+.205*bevel+.206*spec);
    metal+=ivory*glint*(.204*line+.159*streak*bevel);
    over=contour*(pigment*(.138+.29*band)+ivory*.116*shineItem);
  }
  if(kind==3){
    // Mirror series. A soft cast follows the item's silhouette, including
    // the loose hair of the Lock, through the same UVs as the raised art.
    const vec3 silver=vec3(.76,.90,1.),gold=vec3(1.,.78,.44);
    vec2 q=(uv-vec2(.5,.425))*vec2(1.,1.5);
    float aa=max(.0014,.85/size.x);
    // One distant, softly lit horizon reflected in a flat silver sheet.
    // Both the print and the Mirror glass see the same environment.
    vec3 sheetNormal=normalize(vec3(lean*vec2(.19,.155),1.));
    vec3 sight=reflect(normalize(vec3(q*.57,-1.)),sheetNormal);
    float horizon=dot(sight.xy,vec2(-.198,.980))+.076;
    float along=dot(sight.xy,vec2(.980,.198));
    float sky=1.-smoothstep(-.286,.286,horizon);
    float pane=gleam(horizon+.045,.297)*(.50+.50*gleam(along+.13,.43));
    float highlight=gleam(horizon+.029,.145)*gleam(along+.13,.35);
    float light=.019+(.048+.112*sky)*pane;
    vec3 night=mix(vec3(.009,.016,.054),lowTint*.14+.012,smoothstep(-.43,.43,q.x-.45*q.y));
    face=night+sourceTint*(.044+.035*sky)+mix(vec3(.59,.71,.9),silver,sky)*light;
    // Silver the sky under the stars and raised ink. The foil changes
    // colour along the reflected horizon, sharing the glass's light.
    float roll=horizon+.029;
    vec3 pearl=rainbow(.55+2.1*roll+.53*along+.14*lean.x);
    float sheen=gleam(roll,.14)*(.62+.38*gleam(along+.13,.35));
    face+=pearl*(.055*pane+.21*sheen)+highTint*(.05*highlight+.115*highlight*highlight);
    face+=silver*.009*grain;
    float glow=texture(die,(a-.5)*.625+.5).a;
    vec3 aura=mix(lowTint,sourceTint,.5+.5*sin(9.*q.x-5.*q.y+.4+2.*lean.x));
    face+=aura*glow*1.22+silver*.5*glow*glow;
    face+=1.18*texture(stars,vec2(uv.x,(uv.y-.425)*1.87129+.5)).rgb;
    // Anchor the fine silver specks to the same fixed background.
    vec2 cell=q*21.,id=floor(cell);
    vec2 spot=fract(cell)-.17-.66*vec2(hash(id),hash(id+16.));
    float dust=gleam(length(spot),max(.046,aa*19.))*smoothstep(.66,1.,hash(id-9.));
    face+=silver*dust*.85;
    // Preserve the stones, fine metalwork and Lock silhouette. Only the
    // glass inset reflects the sky more strongly than the card stock.
    vec2 lens=(a-vec2(.5,.46))*vec2(1.,1.15);
    float bowl=mirrorGlass?1.-smoothstep(.21,.30,length(lens)):0.;
    metal=ink.rgb*(1.035+.05*pane)+glint*(gold*(.08*highlight+.25*spec)+silver*.14*bevel);
    metal=mix(metal,ink.rgb*.91+silver*(.038+.105*sky+.076*highlight),bowl);
    // Refract the silver inside the glass. The rim and the jewel settings
    // stay rigid, even when the raised print moves under the pointer.
    if(ripple.z>=0. && bowl>0.){
      vec2 delta=a-ripple.xy;
      float r=length(delta),age=ripple.z;
      float d=r-.59*age;
      float envelope=smoothstep(.0,.055,age)*(1.-smoothstep(.40,1.12,age))*
                     gleam(d+.064,.108)*(1.-smoothstep(.018,.072,d))*bowl;
      float phase=68.*d;
      float slope=sin(phase)*envelope;
      vec2 normal=delta/max(.012,r);
      vec3 bent=sampleArt(a+.029*slope*normal,mip).rgb;
      metal=mix(metal,bent*(1.08+.12*pane),.89*envelope);
      metal*=1.+.46*slope;
      metal+=envelope*(silver*.20+vec3(.69,.94,1.)*.78*pow(max(0.,cos(phase)),6.)+
                       vec3(.22,.51,.97)*max(0.,-slope));
    }
    over=contour*mix(gold,silver,.52)*(.14+.24*highlight);
    scatter=0.;
  }
  if(kind==4){
    // Brushed Vaal lacquer under the item. The two tints follow the
    // grain together, with a fine metallic edge at grazing angles.
    float sheet=dot(p,vec2(.88,.48))+.76*travel;
    float satin=gleam(sheet+.16,.19)+.46*gleam(sheet-.28,.081);
    float brush=paperNoise(vec2(dot(p,vec2(31.,17.)),p.y*3.));
    float edge=gleam(sheet+.24,.023)*(.24+.76*brush);
    float faction=smoothstep(-.28,.41,p.x+.32*p.y);
    vec3 crimson=mix(lowTint,vec3(.62,.006,.068),.78);
    vec3 lacquer=mix(crimson,sourceTint,faction);
    vec3 light=mix(vec3(1.,.24,.22),highTint,faction);
    face=mix(vec3(.078,.002,.012),vec3(.018,.011,.025),faction)+lacquer*(.27+.10*brush+.19*satin);
    face+=light*(.125*satin+.13*edge)+vec3(.19,.006,.021)*gleam(sheet-.05,.17)*(1.-faction);
    metal=ink.rgb*(1.+.045*band)+highTint*(.07*band+.05*spec)*glint;
    over=contour*sourceTint*(.06+.12*band);
    scatter=0.;
  }
  if(scatter>0.){
    float spiral=smoothstep(.81,.96,cut.b);
    float orbit=.57*lean.x-.52*lean.y;
    float plane=cut.r+.19*cut.g+.34*p.x-.14*p.y+orbit;
    float flash=gleam(fract(plane+.5)-.5,.115);
    float sheen=gleam(fract(cut.b+.33*cut.g-.82*orbit+.19*p.y)-.5,.155);
    float rim=smoothstep(.64,.90,cut.g);
    vec3 pearl=mix(highTint,vec3(.79,.88,1.),.32);
    vec3 colours=.5+.5*cos(6.283185*(cut.r+.22*cut.g+orbit*.48+vec3(.0,.667,.333)));
    vec3 dye=mix(rainbow(.72+plane),pearl,.25+.50*sheen);
    vec3 glimmer=mix(dye,.13+.92*colours,.19);
    if(kind==2){
      vec3 hue=vec3(1.,.285,.083);
      glimmer=mix(glimmer,mix(hue,ivory,.47*sheen+.21*rim),swirlTone);
    }
    vec3 foil=glimmer*(.46+.76*flash+.23*sheen+.26*rim+.37*spiral)
             +ivory*(.13*sheen+.23*flash+.10*rim+.16*spiral);
    if(kind==1)foil+=pearl*(.13*flash+.05*sheen);
    float amount=cut.a*scatter;
    face=mix(face,face*.14+foil,amount);
    // Brighten the regular holo background before shadows and raised artwork.
    if(kind==1)face*=1.12;
    metal+=foil*amount*(.09+.33*glint)+.038*pearl*glint*band;
  }
  // A short travelling thread of light on the inside edge of the silver.
  // Keep it out of the artwork, with different timing on the two rails.
  if((kind==2 || kind==3) && abs(uv.x-.5)>.384){
    float rail=min(uv.x,1.-uv.x);
    float v=uv.y*1.5,side=step(.5,uv.x);
    float pulse=gleam(fract(fireTime*.27+.48*side+.21*lean.y)-.5,.115);
    float path=.037+.022*paperNoise(vec2(31.*v,2.*fireTime+side))
                  +.012*paperNoise(vec2(118.*v,4.*fireTime));
    float filament=rail-path;
    vec3 edgeLight=kind==3?sourceTint:vec3(1.,.49,.20);
    if(kind==3)pulse*=.58;
    face+=pulse*(edgeLight*.57*gleam(filament,.015)+vec3(.95,.98,1.)*gleam(filament,max(.0014,.72/size.x)));
  }
  vec3 excess=max(face-.80,.0);
  face=min(face,vec3(.80))+.20*(1.-exp(-5.*excess));

  if(gesture.z>0.){
    // Inventory UVs run down the card, so reverse the normal's winding.
    vec3 n=normalize(cross(dFdy(surfacePos),dFdx(surfacePos)));
    vec3 light=normalize(vec3(-.38,-.58,1.32));
    vec3 eye=normalize(vec3(-.38*gesture.xy,1.));
    float diffuse=sat(dot(n,light));
    float gleam3D=pow(sat(dot(n,normalize(light+eye))),36.);
    metal*=1.+gesture.z*(.26*diffuse-.226);
    metal+=ivory*(.085*gleam3D*gesture.z);
  }
  if(kind!=3)face*=1.-.88*contact;
  // Compress specular peaks without flattening the texture beneath them.
  vec3 peaks=max(metal-.80,.0);
  metal=min(metal,vec3(.80))+.196*(1.-exp(-peaks*5.1));
  if(kind!=3)face*=1.-.59*shadow;
  vec3 colour=mix(face,metal,ink.a)+over;
  float shade=kind==4?1.:1.-smoothstep(.45,.85,radius)*.27;
  pixel=vec4(clamp(colour*shade,0.,1.),1.);
}`;
    const program=await foilProgram(gl,vertex,fragment);
    gl.useProgram(program);
    const loc=k=>gl.getUniformLocation(program,k);
    const un={time:loc("fireTime"),verso:loc("verso"),kind:loc("kind"),lean:loc("lean"),fit:loc("fit"),size:loc("size"),gesture:loc("gesture"),artBox:loc("artBox"),ripple:loc("ripple"),glass:loc("mirrorGlass")};
    const tints=["sourceTint","lowTint","highTint"].map(loc);
    gl.uniform1i(loc("art"),0);gl.uniform1i(loc("die"),1);
    const plateTexture=texture(cosmosPlate(),1),artworks=new Map(),panels=new Map();
    let starMap,moonMap;
    gl.uniform1i(loc("stars"),2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,plateTexture);
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    const events=new AbortController(),signal=events.signal;
    let frame=0,previous=0,x=0,y=0,vx=0,vy=0,aim=null,pivot=null,stopped=false;
    let focus=null,turning=null,pull=null,hover=0;
    // One critically damped spring drives the reflection, pitch and cast shadow.
    // Updating from elapsed time keeps the feel consistent across refresh rates.
    function pose(target,ax,ay){
      const grid=target===find("compare");
      pivot=grid ? target : target.querySelector(".uv-holder");
      if(!pivot)return;
      // The shader may finish loading mid-hover, after a software tilt.
      if(tiltedPrint)resetTilt(tiltedPrint);
      const style=pivot.style;
      // Ease the rim light back to its resting position (36%, 40%)
      // during the tilt return so it doesn't move a second time afterward.
      style.setProperty("--px",(36+14*hover+ax*50).toFixed(1)+"%");
      style.setProperty("--py",(40+10*hover+ay*50).toFixed(1)+"%");
      style.setProperty("--rx",(-ay*(grid?4:10)).toFixed(2)+"deg");
      style.setProperty("--ry",(ax*(grid?5:13)).toFixed(2)+"deg");
      style.setProperty("--sx",(-ax*(grid?5:16)).toFixed(1)+"px");
      style.setProperty("--sy",(10-ay*(grid?5:14)).toFixed(1)+"px");
      pivot.toggleAttribute("data-tilting",true);
    }
    function rest(ease=false){
      if(pull && pull.start==null)pull.start=performance.now();
      aim=focus=null;
      if(!pivot)return;
      // Keep the same spring and velocity through a pause or a quick
      // re-entry. Handing the tilt to CSS here would restart it at zero.
      if(ease && view && !turning){
        if(!frame)previous=performance.now();
        return;
      }
      x=y=vx=vy=hover=0;
      pivot.removeAttribute("data-tilting");
      pivot.style.removeProperty("--sx");
      pivot.style.removeProperty("--sy");
      resetTilt(pivot);
      pivot=null;
    }
    function release(){rest(true);wake();}
    function texture(bitmap,unit){
      gl.activeTexture(gl.TEXTURE0+unit);
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }
    function bindArt(img){
      if(artworks.has(img))return artworks.get(img);
      if(artworks.size>=14){
        const key=artworks.keys().next().value;
        gl.deleteTexture(artworks.get(key));artworks.delete(key);
      }
      const tex=texture(img,0);
      artworks.set(img,tex);return tex;
    }
    // Two small, cached masks use the die slot normally occupied by the foil pattern.
    const glows=new Map();
    function mirrorGlow(img){
      if(glows.has(img))return glows.get(img);
      const mask=document.createElement("canvas");
      mask.width=mask.height=256;
      const g=mask.getContext("2d");
      g.shadowColor="#fff";g.shadowOffsetX=256;
      for(const [blur,amount] of [[33,.94],[11,.85],[3,.76]]){
        g.globalAlpha=amount;g.shadowBlur=blur;
        g.drawImage(img,48-256,48,160,160);
      }
      const tex=texture(mask,1);
      glows.set(img,tex);
      return tex;
    }
    // The reflection is shared across comparison cards, but an item's
    // turning range belongs to its own hit area, even in the middle column.
    function relief(row){
      if(row.moon){
        gl.uniform3f(un.gesture,row.moon.x,row.moon.y,1);
        return (cells+2)*(cells+2)*6;
      }
      if(turning?.host.contains(row.layer) && !instantTurns()){
        row.x=turning.lean;row.y=0;row.depth=1;row.last=performance.now();
        gl.uniform3f(un.gesture,row.x,0,1);
        return (cells+2)*(cells+2)*6;
      }
      const on=focus?.row===row && !instantTurns() && !view?.back && !opening;
      const now=performance.now();
      const dt=row.depth ? Math.min(60,now-row.last) : 16;
      if(!on && (row.depth<.005 || instantTurns() || opening || cardHidden())){
        row.x=row.y=row.depth=0;
        gl.uniform3f(un.gesture,0,0,0);
        return 3;
      }
      const rate=1-Math.exp(-(on ? .011 : .021)*dt);
      row.last=now;
      row.depth+=((on?1:0)-row.depth)*rate;
      row.x+=((on?focus.x:0)-row.x)*rate;
      row.y+=((on?focus.y:0)-row.y)*rate;
      gl.uniform3f(un.gesture,row.x,row.y,row.depth);
      return (cells+2)*(cells+2)*6;
    }
    // Use the actual Standard image slot, independent of the foil canvas
    // resolution. Read layout only when the card or display density changes.
    function measureArt(row,cssWidth){
      if(row.verso){
        row.cssWidth=cssWidth;row.box=[.5,.5,1,1];
        row.raised=row.rest=1.45/row.bitmap.naturalWidth;return;
      }
      const slot=row.plate.querySelector(".uv-subject");
      const s=getComputedStyle(slot), w=parseFloat(s.width), h=parseFloat(s.height);
      const l=parseFloat(s.left), t=parseFloat(s.top);
      const cw=l+w+parseFloat(s.right), ch=t+h+parseFloat(s.bottom);
      row.box=[(l+w/2)/cw,(t+h/2)/ch,w/cw,h/ch];
      const density=printDensity(row.plate);
      // The book already supplies most or all of the extra samples.
      row.samples=row.plate.closest(".uv-pocket") ? Math.max(1,1.5/density) :
        row.plate.closest(".uv-stage,.uv-pull") ? 2 : 1.5;
      const width=row.mirror?w*.60:w,height=row.mirror?h*.76:h;
      row.rest=itemScale(row.bitmap,.94*width,.94*height,density)/cw;
      const raised=row.mirror?itemScale(row.bitmap,width,height,density):
        itemScale(row.bitmap,slot.clientWidth,slot.clientHeight,density);
      row.raised=projectionScale*raised/cw;
      row.cssWidth=cssWidth;
    }
    function impression(row,ax,ay){
      const {layer,plate,bitmap,index,ctx,verso}=row;
      const stamp=verso?"uv-struck":"uv-printed";
      if(!bitmap||!layer.isConnected||stopped||gl.isContextLost())return;
      const cssWidth=layer.clientWidth;
      if(cssWidth<2){row.depth=0;return;}
      const physical=cssWidth*Math.max(1,devicePixelRatio||1);
      // Animate only the selected card. Swatches receive a single exposure.
      const fire=!verso && index===2;
      const moving=(fire || index===VAMPIRE && !lowEffects()) && !motion.matches;
      let dt=0;
      if(fire){
        const time=performance.now();
        if(moving && row.firePrev)dt=Math.min(.08,Math.max(0,time-row.firePrev)*.001);
        if(row.elapsed==null||motion.matches)row.elapsed=row.mirror?7.3:2.31;
        row.elapsed+=dt;
        row.firePrev=moving?time:0;
        gl.uniform1f(un.time,row.elapsed);
      }
      if(!row.moon && !moving && !row.depth && focus?.row!==row && physical===row.physical && cssWidth===row.cssWidth &&
        Math.abs(row.ax-ax)+Math.abs(row.ay-ay)<.0001 && plate.classList.contains(stamp))return;
      if(physical!==row.physical || cssWidth!==row.cssWidth)measureArt(row,cssWidth);
      row.ax=ax;row.ay=ay;row.physical=physical;
      // Supersample the print, but never enlarge the inventory icon itself.
      const width=Math.min(work.width,Math.max(144,Math.ceil(physical*(row.samples??1.5)/2)*2));
      const height=width*1.5;
      if(layer.width!==width || layer.height!==height){layer.width=width;layer.height=height;}
      const iw=bitmap.naturalWidth,ih=bitmap.naturalHeight;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,bindArt(bitmap));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,row.mirror?mirrorGlow(bitmap):plateTexture);
      gl.viewport(0,0,width,height);
      for(let i=0;i<tints.length;i++)gl.uniform3fv(tints[i],row.ink.dyes[i]);
      gl.uniform1i(un.verso,verso?1:0);
      if(verso)gl.uniform3f(un.gesture,0,0,0);
      const vertices=verso?3:relief(row);
      // Binder cards ease their reflection in and out with the item.
      if(!view && row.depth){
        ax=ax*(1-row.depth)+row.x;
        ay=ay*(1-row.depth)+row.y;
      }
      if(index===VAMPIRE){
        let sky;
        if(row.moon){
          sky=row.moon.canvas;
          ax=row.moon.x;ay=row.moon.y;
        }else{
          // The regular foil light parks at (.25,-.14) on a static print.
          // The blood is visible only while tilting it.
          const held=focus?.row===row || row.depth || turning?.host.contains(layer) || pull?.panel.contains(layer);
          const rotating=!instantTurns() && (held || view && (find("stage").contains(layer) || find("compare").contains(layer)));
          const x=rotating?ax:0,y=rotating?ay:0;
          if(!sharedBloodmoon.paint(x,y,moving?performance.now()*.001:0))return;
          sky=sharedBloodmoon.canvas;
          ax=x;ay=y;
        }
        gl.activeTexture(gl.TEXTURE2);
        if(!moonMap){
          moonMap=gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D,moonMap);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,900,690);
        }
        gl.bindTexture(gl.TEXTURE_2D,moonMap);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,sky);
      }else if(row.mirror){
        gl.uniform1i(un.glass,row.ink===mirrorInk?1:0);
        const drop=row.drop,age=drop?(performance.now()-drop.start)*.001:-1;
        if(drop && (age>=1.12 || motion.matches))row.drop=null;
        if(row.drop)gl.uniform3f(un.ripple,drop.u,drop.v,age);
        else gl.uniform3f(un.ripple,0,0,-1);
        if(!starMap){
          starMap=gl.createTexture();
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D,starMap);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,504,404);
        }
        const steer=moving && (focus?.row===row || turning || opening || packRun?.phase==="cards");
        const sky=starfall.paint(row,dt,steer?ax:0,steer?ay:0);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D,starMap);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,sky);
      }
      // Shader kinds: 1 Holofoil, 2 gold, 3 Mirror, 4 Corrupted Foil, 5 Vampire Foil.
      gl.uniform1i(un.kind,index===VAMPIRE?5:row.mirror?3:index===CORRUPT?4:index);gl.uniform2f(un.lean,ax,ay);
      const fit=row.rest+(row.raised-row.rest)*row.depth;
      const [cx,cy,bw,bh]=row.box;
      gl.uniform4f(un.artBox,cx+row.shift[0]*fit*iw,cy+row.shift[1]*fit*ih/1.5,bw,bh);
      gl.uniform2f(un.fit,fit*iw,fit*ih);gl.uniform2f(un.size,width,height);
      gl.drawArrays(gl.TRIANGLES,0,vertices);
      ctx.drawImage(work,0,work.height-height,width,height,0,0,width,height);
      const fresh=!plate.classList.contains(stamp);
      if(fresh)plate.classList.add(stamp);
      if(solid && find("stage").contains(plate))solid.touch(fresh);
      if(pullSolid?.host.contains(plate))pullSolid.touch(fresh);
      if(fresh)inkFlight(plate);
    }
    function draw(target,ax,ay,back=!!view?.back && (target===find("stage") || target===find("compare"))){
      const rows=panels.get(target);
      if(!rows || stopped || cardHidden() || !dialog.isConnected)return;
      for(const row of rows)if(row.verso===back)impression(row,ax,ay);
    }
    const animated=row=>row.index===2 || row.index===VAMPIRE && !lowEffects();
    function active(){
      if(turning)return turning.panel;
      if(opening || shop)return null;
      if(!view){
        if(pull?.start!=null)return pull.panel;
        if(focus)return focus.host;
        if(printPreview && panels.get(printPreview)?.some(row=>animated(row) || row.depth))return printPreview;
        return [find("list"),find("owned")].find(host=>panels.get(host)?.some(row=>row.depth));
      }
      return find(view.comparing?"compare":"stage");
    }
    function wake(){
      if(frame||stopped||cardHidden()||!dialog.isConnected||gl.isContextLost())return;
      const rear=turning?.rear??view?.back??pull?.back??false;
      if(panels.get(active())?.some(row=>row.verso===rear&&row.bitmap))frame=requestAnimationFrame(move);
    }
    // A stationary hover holds the last frame. Only unfinished relief,
    // animated finishes and the return to rest need more frames.
    function adjusting(row){
      return focus?.row===row
        ? row.depth<.999 || Math.abs(row.x-focus.x)+Math.abs(row.y-focus.y)>.001
        : row.depth>.001;
    }
    function move(now){
      frame=0;
      const target=active();
      if(!target||!panels.has(target)||stopped||!dialog.isConnected||cardHidden())return;
      const elapsed=now-previous;
      if(elapsed<(turning||aim||pivot||!view?15:view.comparing?47:32)&&!instantTurns())return wake();
      previous=now;
      if(instantTurns()){pull=null;rest();draw(target,.25,-.14);return;}
      if(turning){
        draw(target,turning.lean,0,turning.rear);
        // Keep the foil alive while a card is held mid-turn.
        if(view && !motion.matches && !turning.rear && panels.get(target).some(animated))wake();
        return;
      }
      if(!view){
        // Return the live pack print to the same light as a fresh reveal.
        // SP particles continue on their own clock throughout the fade.
        if(pull && target===pull.panel){
          const t=smooth(0,280,now-pull.start);
          const vf=panels.get(target).some(r=>r.index===VAMPIRE);
          draw(target,pull.x+((vf?0:.25)-pull.x)*t,pull.y+((vf?0:-.14)-pull.y)*t,pull.back);
          if(t<1)wake();else pull=null;
          return;
        }
        for(const row of panels.get(target)){
          if(focus?.row===row || row.depth || target===printPreview)impression(row,.25,-.14);
        }
        if(panels.get(target).some(r=>adjusting(r) ||
          (!motion.matches && animated(r) && (focus?.row===r || target===printPreview))))wake();
        return;
      }
      const [tx,ty]=aim||[0,0];
      const dt=Math.min(.085,elapsed*.001), rate=aim?21:24, decay=Math.exp(-rate*dt);
      const dx=x-tx,dy=y-ty,cx=vx+rate*dx,cy=vy+rate*dy;
      x=tx+(dx+cx*dt)*decay;y=ty+(dy+cy*dt)*decay;
      vx=(vx-rate*cx*dt)*decay;vy=(vy-rate*cy*dt)*decay;
      const lightDelta=(aim?1:0)-hover;
      hover+=lightDelta*(1-decay);
      const settling=Math.abs(lightDelta)+Math.abs(dx)+Math.abs(dy)+(Math.abs(vx)+Math.abs(vy))*.02>.0008;
      if(!aim && !settling)x=y=vx=vy=0;
      draw(target,x,y);
      if(settling || (aim && !pivot))pose(target,x,y);
      else if(!aim && pivot)rest();
      const live=panels.get(target).some(r=>!r.verso && ((animated(r) && !motion.matches) || adjusting(r)));
      if(settling || (!view.back && live))wake();
    }
    function turn(panel,pose){
      if(pose){
        if(!panels.has(panel))return;
        if(pivot)rest();
        if(pull?.panel===panel)pull=null;
        turning={...pose,panel};
      }else{
        if(turning?.panel!==panel)return;
        const {host}=turning;
        turning=null;
        if(host!==panel && host.isConnected && !host.disabled){
          // A pack reveal has no inspection loop to settle the print.
          for(const row of panels.get(panel))row.depth=row.x=row.y=0;
          draw(panel,.25,-.14,host.hasAttribute("data-back"));
        }
      }
      wake();
    }
    function clear(container){
      if(turning?.panel===container)turning=null;
      if(pull?.panel===container)pull=null;
      panels.delete(container);rest();
      if(!panels.get(active())){cancelAnimationFrame(frame);frame=0;}
    }
    // A long list of results prints a few cards in each picture on screen.
    const drying=[];
    function inkLater(ink){
      if(drying.push(ink)>1)return;
      const more=()=>{
        const start=performance.now();
        do{try{drying[0]();}catch(error){console.warn(error);}drying.shift();}while(drying.length && performance.now()-start<4);
        if(drying.length)requestAnimationFrame(more);
      };
      requestAnimationFrame(more);
    }
    function mount(container,rows){
      clear(container);
      if(!rows.length||stopped)return;
      panels.set(container,rows);
      for(const row of rows){
        if(!row.src || row.bitmap){if(!row.src)row.base?.();continue;}
        const image=row.verso?getLogo(row.layer):decode(row.src);
        const ready=row.index===VAMPIRE && !row.moon?Promise.all([image,sharedBloodmoon.ready]).then(([img])=>img):image;
        ready.then(img=>{
          if(!img)row.base?.();
          if(stopped||!img||rows!==panels.get(container))return;
          const ink=()=>{
            if(stopped || rows!==panels.get(container))return;
            row.shift=row.verso?[0,0]:artCentre(row.src,img);
            row.bitmap=img;impression(row,.25,-.14);
            if(!row.plate.classList.contains("uv-printed"))row.base?.();
            wake();
          };
          row.base?inkLater(ink):ink();
        }).catch(()=>row.base?.()); // The static print and original icon stay visible.
      }
      if(rows.some(row=>row.depth))wake();
    }
    function relight(){
      if(stopped)return;
      if(cardHidden()){cancelAnimationFrame(frame);frame=0;rest();return;}
      if(instantTurns())rest();
      draw(find("list"),.25,-.14);draw(find("owned"),.25,-.14);wake();
    }
    const options={signal};
    onCardVisibility(relight,options);
    window.addEventListener("resize",relight,options);
    motion.addEventListener("change",relight,options);
    work.addEventListener("webglcontextlost",e=>{
      e.preventDefault();cancelAnimationFrame(frame);frame=0;rest();
      for(const rows of panels.values())for(const row of rows)row.plate.classList.remove("uv-printed","uv-struck");
    },options);
    work.addEventListener("webglcontextrestored",()=>{
      const current=[...panels.keys()];
      dispose(false);press=undefined;
      for(const container of current)if(container.isConnected)applyPrints(container);
    },options);
    function dispose(lose=true){
      stopped=true;rest();cancelAnimationFrame(frame);events.abort();panels.clear();
      if(lose&&!gl.isContextLost())gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    return {mount,clear,wake,draw,turn,dispose,prints:container=>panels.get(container),ember(host){if(cardHidden()||!dialog.isConnected)return;for(const r of panels.get(host)||[])if(animated(r)&&!r.verso)impression(r,r.ax??.25,r.ay??-.14);},reprint(){for(const [host,rows] of panels){for(const row of rows)impression(row,row.ax??x,row.ay??y);}},
      ripple(panel,host,e){
        if(stopped || opening || motion.matches || gl.isContextLost() || cardHidden())return false;
        const row=panels.get(panel)?.find(r=>r.mirror && r.ink===mirrorInk && host.contains(r.plate));
        if(!row?.box || !row.plate.classList.contains("uv-printed"))return false;
        const rect=row.plate.getBoundingClientRect();
        const fit=row.rest+(row.raised-row.rest)*row.depth;
        const u=.5-row.shift[0]+((e.clientX-rect.left)/rect.width-row.box[0])/(fit*row.bitmap.naturalWidth);
        const v=.5-row.shift[1]+1.5*((e.clientY-rect.top)/rect.height-row.box[1])/(fit*row.bitmap.naturalHeight);
        if(!(Math.hypot(u-.5,(v-.46)*1.15)<.30))return false;
        row.drop={u,v,start:performance.now()};
        wake();
        return true;
      },
      lightPull(panel,ax,ay,back){
        if(turning || !panels.has(panel))return;
        pull={panel,x:ax,y:ay,back};
        draw(panel,ax,ay,back);
      },
      aim(target,event){
        if(instantTurns()||stopped||opening||gl.isContextLost())return false;
        const button=view?.comparing ? event.target.closest("[data-uv-compare]") : target;
        const host=view?target:printPreview || button?.closest("[data-v-owned]") || find("list");
        const rows=panels.get(host);
        const row=button && rows?.find(r=>r.verso===!!view?.back&&r.bitmap&&(printPreview || button).contains(r.layer));
        const r=target.getBoundingClientRect();
        const tx=2*clamp01((event.clientX-r.left)/r.width)-1;
        const ty=2*clamp01((event.clientY-r.top)/r.height)-1;
        focus=null;
        if(row){
          const box=button===target?r:button.getBoundingClientRect();
          focus={host,row,x:2*clamp01((event.clientX-box.left)/box.width)-1,
            y:2*clamp01((event.clientY-box.top)/box.height)-1};
        }
        if(view){
          if(!rows?.some(row=>row.verso===!!view.back&&row.bitmap))return false;
          if(!frame)previous=performance.now()-16;
          aim=[tx,ty];wake();return true;
        }
        if(row)wake();
        return false;
      },
      release
    };
  }

  function queuePrints(container){
    if(!pendingPrints){
      const pending=pendingPrints=new Set();
      const prepare=async()=>{
        if(pending!==pendingPrints)return;
        let renderer;
        try{renderer=await foilPress();}
        catch(e){renderer=null;console.warn("Using static foil prints",e);}
        if(pending!==pendingPrints){renderer?.dispose();return;}
        press=renderer;
        primePages();
        pendingPrints=undefined;
        // Only mount the current cards. The player may have flipped pages
        // or finished the pack while the driver prepared the first print.
        for(const host of pending)if(host.isConnected)applyPrints(host);
      };
      if(window.requestIdleCallback)window.requestIdleCallback(prepare,{timeout:250});
      else setTimeout(prepare,0);
    }
    if(container)pendingPrints.add(container);
  }
  // The first foil print starts the graphics driver, which can hold up the
  // page. Do that while a question is on screen instead of during a show.
  function warmPrints(){
    if(!press && !pendingPrints)queuePrints();
  }
  // A foil can't be printed while the binder is hidden. Print the ones that
  // had to wait when it comes back.
  function printWaiting(){
    for(const part of ["list","owned","deck"])press?.draw(find(part),.25,-.14);
    press?.wake();
  }
  function applyPrints(container,scrolling=false) {
    // Only fresh stacks need new ink. Keep the existing surfaces and decoded
    // images for cards that are still visible after a scroll.
    const prior=scrolling && press?.prints(container);
    const rows=[];
    for(const layer of container.querySelectorAll(".uv-engrave canvas,.uv-seal")){
      if(layer.closest(".departing"))continue;
      const saved=prior && prior.find(row=>row.layer===layer);
      if(saved){rows.push(saved);continue;}
      const verso=layer.classList.contains("uv-seal");
      const plate=layer.closest(verso?".uv-verso":".uv-card"),id=plate.dataset.print;
      plate.classList.remove("uv-printed","uv-struck");
      const ctx=layer.getContext("2d");
      if(!ctx)continue;
      if(verso){
        rows.push({plate,layer,ctx,index:0,ink:neutralHolo,verso:true,x:0,y:0,depth:0,src:"logo"});continue;
      }
      const ink=holoInks.get(plate.dataset.ink || plate.dataset.faction) || neutralHolo;
      const index=finishes.findIndex(f=>f.id===id);
      plate.style.setProperty("--ink",ink.base);
      plate.style.setProperty("--ink-low",ink.low);
      plate.style.setProperty("--ink-high",ink.high);
      plate.style.setProperty("--ink-header",ink.header);
      const mirror=plate.dataset.look==="mirror";
      let base=null;
      if(mirror){
        // Reuse the same sky in software, aligned with the shader's art window.
        const {backdrop}=starfall??=makeStarfall();
        layer.width=backdrop.width;layer.height=layer.width*1.5;
        ctx.drawImage(backdrop,0,Math.round(.425*layer.height-backdrop.height/2));
      }else if(index===VAMPIRE && !container.bloodmoon){
        const moon=sharedBloodmoon??=makeBloodmoon();
        moon.ready.then(()=>{
          if(!layer.isConnected)return;
          if(!press && moon.paint(0,0,0)){
            layer.width=900;layer.height=690;
            ctx.drawImage(moon.canvas,0,0);
          }
        }).catch(()=>{}); // The item remains readable if the sky cannot decode.
      }else if(index!==CORRUPT && !container.bloodmoon){
        base=()=>{
          const tile=cosmosPlate();
          layer.width=tile.width;layer.height=tile.height;
          ctx.drawImage(tile,0,0);
          // Tint only the fallback copy. The shared die retains its RGB normals.
          const dye=ctx.createLinearGradient(0,0,tile.width,tile.height);
          const stripe=index===2 ? ["#963128","#ff9067","#ffe5a7"] : [ink.low,ink.base,ink.high];
          const stops=[...stripe,...stripe,...stripe];
          stops.forEach((c,i)=>dye.addColorStop(i/(stops.length-1),c));
          ctx.save();ctx.globalCompositeOperation="source-in";
          ctx.fillStyle=dye;ctx.fillRect(0,0,tile.width,tile.height);
          ctx.restore();
        };
        // This is the stand-in for a computer without the foil printer. In a
        // long list the real print follows at once, so it isn't painted twice.
        if(!press || !plate.closest(".uv-haul")){base();base=null;}
      }
      rows.push({plate,layer,ctx,index,ink,verso,mirror,base,moon:container.bloodmoon,x:0,y:0,depth:0,
        src:plate.querySelector("img")?.getAttribute("src")});
    }
    if(rows.length && press===undefined)return queuePrints(container);
    if(press)press.mount(container,rows);
    else for(const {src,plate,verso} of rows){
      if(verso||!src)continue;
      decode(src).then(img=>{
        if(!img||!plate.isConnected)return;
        const model=plate.querySelector(".uv-model");
        model.style.setProperty("--foil-mask","url("+JSON.stringify(img.src)+")");
        model.classList.add("uv-film");
      }).catch(()=>{}); // Keep the original item when offline art is missing.
    }
  }


  // The particle field and the card transforms share a 1,000-unit stage.
  const clamp01=n=>Math.min(1,Math.max(0,n));
  function smooth(a,b,t) {
    const k=clamp01((t-a)/(b-a));
    return k*k*(3-2*k);
  }
  // Currency bursts follow the assigned alert, even when audio is muted.
  // Uniques still require a confirmed price, without the default sound fallback.
  function burstStrength(item,rank){
    const alert=item.bonus?pullCue(item)?.alert:uniqueSound(item,rank);
    if(!alert)return 0;
    return alert===6 ? 1 : alert===1 ? .68 : .38;
  }
  // How a reveal moves: 0 is an ordinary deal, 3 is a Sound 6 pull. A foil
  // without a confirmed price still lands with a little weight.
  function pullImpact(item,rank){
    const strength=burstStrength(item,rank);
    return strength===1?3:strength>.5?2:strength || rank?1:0;
  }
  // Seconds until the card strikes, matching the uv-land keyframes. Light,
  // sound and shake all start from here. The hold is the pause at the peak.
  const strikes=[.13,.13,.19,.3],strikeHold=.075;
  // Squared, decaying trauma: a short jolt which always ends at rest.
  function jolt(node,delay=0){
    if(effectsOff())return;
    const steps=12;
    node.animate(Array.from({length:steps+1},(_,i)=>{
      const k=(1-i/steps)**2;
      return {transform:`translate(${(6*k*Math.sin(2.3*i+.7)).toFixed(2)}px,${(5*k*Math.sin(2.9*i+1.9)).toFixed(2)}px) rotate(${(.4*k*Math.sin(1.9*i)).toFixed(3)}deg)`};
    }),{duration:290,delay:delay*1000});
  }
  function burstColours(item,rank,strength){
    if(mirrorFoil(item))return cueTier(item)===4?["#4e98ff","#bdefff"]:["#15dec8","#bcfff3"];
    if(item.bonus)return strength===1 ? ["#ffefd4","#ffffff"] : ["#ff710c","#ffb542","#ffdc80"];
    if(rank===VAMPIRE)return [bloodmoonInk.base,bloodmoonInk.high];
    if(rank===2)return ["#ff4824","#ffbb56"];
    if(rank===1){
      const ink=holoPalette(item);
      return ink===neutralHolo?["#71b6ff","#d8fbff"]:[ink.base,ink.high];
    }
    return strength===1?["#fff6d9","#ffffff"]:strength>.5?["#ffa221","#ffe5a3"]:["#f4a456","#ffce93"];
  }

  // Hold one frame of each reveal colour for this spread only. Matching
  // pulls reuse the first painting without extra particle loops or sounds.
  function summaryBurst(button,item,rank,frames){
    const strength=burstStrength(item,rank);
    if(!strength)return;
    const key=[strength,...burstColours(item,rank,strength)].join("/");
    const canvas=document.createElement("canvas"),first=frames.get(key);
    if(first){
      canvas.width=first.width;canvas.height=first.height;
      canvas.getContext("2d")?.drawImage(first,0,0);
    }else{
      const paint=starburst(canvas,item,rank,strength,.75);
      if(!paint)return;
      paint(.31);
      frames.set(key,canvas);
    }
    canvas.className="uv-summary-burst";
    canvas.setAttribute("aria-hidden","true");
    button.querySelector(".uv-pack-thumb").prepend(canvas);
  }

  // The card occupies the central 320 × 480 units. Precompute the light
  // sprites and the direction of each spark once per pull.
  function starburst(canvas,item,rank,strength,scale){
    const g=canvas.getContext("2d");
    if(!g)return;
    const [ink,bright,core="#fff"]=burstColours(item,rank,strength);
    scale??=Math.min(1.5,Math.max(.5,canvas.clientWidth*(devicePixelRatio||1)/720));
    canvas.width=Math.round(720*scale);canvas.height=Math.round(640*scale);
    g.setTransform(canvas.width/720,0,0,canvas.height/640,canvas.width/2,canvas.height/2);
    g.globalCompositeOperation="lighter";
    const rand=seeded(812505),count=Math.ceil(145*(.45+.55*strength));
    const sparks=Array.from({length:count},()=>{
      const a=rand(),angle=a*tau,dx=Math.cos(angle),dy=Math.sin(angle);
      const edge=Math.min(159/Math.abs(dx),239/Math.abs(dy));
      return {a,dx,dy,angle,edge,b:rand(),z:rand(),h:rand(),j:rand(),k:rand()};
    });
    const sprites=new Map();
    // One soft beam, drawn once and stretched. Making a gradient for each of a
    // hundred beams in every frame was most of the work.
    function ray(stops){
      const sprite=document.createElement("canvas");
      sprite.width=256;sprite.height=64;
      const ctx=sprite.getContext("2d"),f=ctx.createLinearGradient(0,0,256,0);
      for(const [n,col] of stops)f.addColorStop(n,col);
      ctx.fillStyle=f;
      ctx.beginPath();ctx.moveTo(0,32-.45*32);ctx.lineTo(256,0);ctx.lineTo(256,64);ctx.lineTo(0,32+.45*32);ctx.fill();
      return sprite;
    }
    const beam=ray([[0,bright],[.12,ink+"e0"],[.42,ink+"77"],[.86,ink+"14"],[1,ink+"00"]]);
    const kx=canvas.width/720,ky=canvas.height/640,ox=canvas.width/2,oy=canvas.height/2;
    // Lay the drawing along a direction, and back again.
    const along=(dx,dy,x,y)=>g.setTransform(kx*dx,ky*dy,-kx*dy,ky*dx,ox+kx*x,oy+ky*y);
    const level=()=>g.setTransform(kx,0,0,ky,ox,oy);
    function glow(x,y,w,h,col,alpha){
      if(alpha<.004)return;
      let sprite=sprites.get(col);
      if(!sprite){
        sprite=document.createElement("canvas");
        sprite.width=sprite.height=128;
        const ctx=sprite.getContext("2d"),f=ctx.createRadialGradient(64,64,0,64,64,64);
        for(const [n,v] of [[0,"ff"],[.1,"d2"],[.28,"6f"],[.56,"20"],[1,"00"]])f.addColorStop(n,col+v);
        ctx.fillStyle=f;ctx.fillRect(0,0,128,128);sprites.set(col,sprite);
      }
      g.globalAlpha=clamp01(alpha);g.drawImage(sprite,x-w,y-h,2*w,2*h);
    }
    function glint(x,y,r,alpha){
      glow(x,y,r*2.4,r*2.4,bright,.52*alpha);
      g.globalAlpha=clamp01(alpha);g.fillStyle=core;
      g.beginPath();g.moveTo(x,y-r);
      g.quadraticCurveTo(x+.07*r,y-.09*r,x+.79*r,y);
      g.quadraticCurveTo(x+.09*r,y+.05*r,x,y+r);
      g.quadraticCurveTo(x-.07*r,y+.09*r,x-.79*r,y);
      g.quadraticCurveTo(x-.09*r,y-.05*r,x,y-r);g.fill();
    }
    function shaft(s,t){
      const {dx,dy,edge,b,z,h,j,k}=s;
      const v=clamp01((t-.145*h)/(.69+z*.61));
      const power=smooth(0,.19,v)*(1-smooth(.19,1,v))*strength;
      if(power<.006)return;
      const distance=Math.min(300/Math.abs(dy)-edge,336/Math.abs(dx)-edge,
        strength*(78+b*b*195)*(.10+.90*(1-(1-v)**4)));
      if(distance<3)return;
      along(dx,dy,edge*dx,edge*dy);
      for(const [w,opacity] of [[6+19*k,.066],[2+4*k,.105],[.28+.83*j,.28]]){
        g.globalAlpha=power*opacity*(.45+j*.75);
        g.drawImage(beam,-1,-w,distance+1,2*w);
      }
      level();
    }
    function spark(s,i,t){
      const {a,b,z,h,j,k,dx,dy,edge}=s;
      const time=(t-.055-.36*k*k)/(.65+1.33*h);
      if(time<=0 || time>=1)return;
      const reach=Math.min(317/Math.abs(dx)-edge,strength*(46+189*z*z));
      const dist=edge+reach*(1-(1-time)**(1.95+2*k));
      const curve=(k-.5)*time*time*49;
      const x=dist*dx+curve*dy,y=dist*dy-curve*dx+time*time*(30*b-35);
      const envelope=smooth(0,.115,time)*(1-smooth(.13,1,time))*smooth(0,49,304-Math.abs(y))*strength;
      if(envelope<.007)return;
      const twinkle=.56+.44*Math.cos(11*a+time*(13+11*j));
      const intensity=envelope*(.32+twinkle*.64),r=.42+1.23*j*j;
      const length=(2+17*b**3)*(1-time)**3*strength;
      if(length>1.1){
        const trail=g.createLinearGradient(x,y,x-dx*length,y-dy*length);
        trail.addColorStop(0,bright);trail.addColorStop(.44,ink+"a5");trail.addColorStop(1,ink+"00");
        g.globalAlpha=envelope*.92;g.lineWidth=r;g.strokeStyle=trail;
        g.beginPath();g.moveTo(x,y);g.lineTo(x-dx*length,y-dy*length);g.stroke();
      }
      glow(x,y,r*6,r*6,ink,intensity*.78);
      g.fillStyle=bright;g.globalAlpha=intensity;
      g.beginPath();g.arc(x,y,r,0,tau);g.fill();
      if(i%6===0)glint(x,y,(4+6*k)*(.24+.76*twinkle),envelope*.91);
    }
    const rim=[[-159,-237,.16,1],[159,237,.2,1],[159,-237,.48,.68],
      [-159,237,.58,.68],[-160,-46,.3,.52],[160,46,.32,.52]];
    return t=>{
      g.clearRect(-360,-320,720,640);
      const pulse=smooth(0,.17,t)*(1-smooth(.23,1.68,t));
      const power=strength*(.87*pulse+.52*Math.exp(-(((t-.21)/.115)**2)));
      const travel=smooth(.07,1.11,t),sweep=Math.sin(Math.PI*travel)**.7*strength;
      glow(0,0,350,320,ink,power*.85);
      for(const side of [-1,1]){
        glow(side*153,-16,123,414,ink,power);
        glow(side*156,120,158,234,bright,power*.44);
        glow(0,side*234,300,86,ink,.65*power);
        glow(side*157,side*90,175,234,ink,.58*power);
        glow(side*159,0,11,337,bright,power*.85);
        const y=side*(222-444*travel);
        glow(side*160,y,12,102,ink,sweep*.92);
        glow(side*160,y,2,84,bright,sweep*.88);
        glow(side*160,y,46,46,bright,.32*sweep);
      }
      for(let i=0;i<sparks.length;i++){
        if(t<1.5 && i<126)shaft(sparks[i],t);
        spark(sparks[i],i,t);
      }
      for(const [x,y,start,width] of rim){
        const dt=t-start,alpha=strength*Math.exp(-((dt/(dt<0 ? .092 : .22))**2));
        if(alpha<.004)continue;
        const z=(.74+.26*alpha)*width;
        glow(x,y,89*z,83*z,ink,alpha*.65);glow(x,y,135*z,2.6,bright,alpha*.94);
        glow(x,y,3.2,92*z,bright,alpha*.93);
        g.save();g.translate(x,y);g.rotate(.74+.98*dt);
        glow(0,0,1.7,56*z,bright,alpha*.78);glow(0,0,53*z,1.5,bright,alpha*.78);g.restore();
        glint(x,y,18*z,alpha);
      }
    };
  }

  function drawMagic(layer,rank,item) {
    const g=layer.getContext("2d"),rand=seeded(231*rank+127);
    const special=finishes[rank].id==="gold",ink=rank===VAMPIRE?bloodmoonInk:holoPalette(item);
    const palette=rank ? [ink.base,ink.low,ink.high,"#fff2dc"] : ["#e08439","#ffd48b","#f7a248"];
    if(mirrorFoil(item))palette.splice(0,palette.length,"#b7eaff","#a198f4","#f2dbab","#ffffff");
    else if(special)palette.splice(0,palette.length,"#ff9067","#963128","#ff9067","#fff2dc");
    if(highDrop(pullCue(item,rank)))palette.unshift("#ffffff",lootColour(item,rank));
    const colour=palette[0];
    const sparks=Array.from({length:special?34:60+rank*17},(_,i)=>({
      angle:rand()*tau,speed:170+rand()*610,delay:rand()*.25,size:1+rand()*6,
      life:.52+rand()*1.28,spin:(i%3?1:-1)*(rand()*8+2),colour:palette[i%palette.length]
    }));
    const light=(x,y,w,h,col,alpha)=>{
      g.save();g.translate(x,y);g.scale(w,h);g.globalAlpha=clamp01(alpha);
      const grad=g.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,col);grad.addColorStop(.34,col+"64");grad.addColorStop(1,col+"00");
      g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
    };
    function effectRing(r,opacity,time) {
      g.save();g.globalAlpha=opacity;g.rotate(.12*time);
      g.strokeStyle=colour;g.lineWidth=1.35;
      g.beginPath();g.arc(0,0,r,0,tau);g.stroke();
      g.setLineDash([1.5,4]);g.beginPath();g.arc(0,0,r-6,0,tau);g.stroke();g.setLineDash([]);
      g.fillStyle=colour;
      for(let j=0;j<48;j++) {
        g.rotate(tau/48);g.fillRect(-.65,r,1.3,j%6?5:20);
        if(j%6===0){g.beginPath();g.moveTo(0,r-13);g.lineTo(-5,r+5);g.lineTo(0,r+21);g.lineTo(5,r+5);g.fill();}
      }
      g.restore();
    }
    return (t,width,height,scale,cardY=0,orbit)=>{
      if(!g)return;
      const density=Math.min(1.5,devicePixelRatio||1,1500/Math.max(width,height));
      if(layer.width!==Math.round(width*density)||layer.height!==Math.round(height*density)){
        layer.width=Math.round(width*density);layer.height=Math.round(height*density);
      }
      g.resetTransform();g.clearRect(0,0,layer.width,layer.height);
      g.setTransform(scale*density,0,0,scale*density,layer.width/2,layer.height/2);
      const release=smooth(.35,.81,t),age=t-1.86,burst=Math.max(0,age);
      const power=release*(1-smooth(1.05,2.15,t));
      const impact=smooth(-.18,.11,age)*(1-smooth(.09,1.3,age));
      const lit=release*(.55+.45*Math.sin(t*2.7));
      light(0,80,620,560,"#a45521",.32*(1-release));
      g.globalCompositeOperation="lighter";
      light(0,-55,555,345,colour,.76*power);
      if(orbit?.radius>0){
        const {radius,spin,merge}=orbit;
        effectRing(346-215*merge,.55*(1-merge),-t);
        effectRing(155-80*merge,.45*(1-merge),t*3);
        g.save();g.rotate(spin);
        for(let i=0;i<TRADE_SIZE;i++){
          g.rotate(tau/TRADE_SIZE);
          const trail=g.createLinearGradient(0,-radius,0,0);
          trail.addColorStop(0,"#c7791b00");trail.addColorStop(1,"#ffd18e");
          g.strokeStyle=trail;g.lineWidth=2+3*merge;
          g.beginPath();g.arc(0,0,radius,-tau/TRADE_SIZE,0);g.stroke();
          light(radius,0,175,135,"#ef902a",.42);
        }
        g.restore();
      }
      light(0,cardY,395,490,colour,.32*lit+.52*impact);
      g.save();g.translate(0,cardY);
      if(rank>0&&!special)effectRing(268+85*release,.32*power,t);
      if(age>-.16) {
        const spread=smooth(-.16,.88,age);
        if(!special)effectRing(119+385*spread,(1-spread)*.82,t);
        else {
          // Let the two edges of the chosen foil catch the light in sequence.
          for(const side of [-1,1]){
            const u=age-(side>0 ? .12 : 0),f=smooth(-.16,.22,u)*(1-smooth(.27,1.4,u));
            const y=210-485*smooth(-.15,1.33,u);
            light(side*(196+spread*58),0,225,480,palette[1],.38*f);
            light(side*(185+spread*18),y,106,267,colour,.36*f);
            light(side*187,y-28,54,131,"#fff4de",.22*f);
          }
        }
        const beams=special?0:18+rank*4;
        for(let i=0;i<beams;i++){
          const p=sparks[i];g.save();g.rotate(i*tau/beams+t*.045);
          g.globalAlpha=impact*.097*p.size/6;
          const length=350+p.speed*.57;
          const beam=g.createLinearGradient(0,100,0,length);
          beam.addColorStop(0,p.colour);beam.addColorStop(.34,p.colour+"c0");beam.addColorStop(1,p.colour+"00");
          g.fillStyle=beam;g.beginPath();g.moveTo(0,40);
          g.lineTo(-p.size*3,length);g.lineTo(p.size*3,length);
          g.closePath();g.fill();g.restore();
        }
        if(!special)light(0,0,640,78,"#fff2d2",.7*impact);
      }
      // Rising sparks, then a separate burst on the flip.
      for(const p of sparks) {
        const lift=t-.4-p.delay*2.8;
        if(lift>=0 && lift<p.life && t<2.16) {
          const x=Math.sin(p.angle)*(80+p.speed*lift*.58);
          const y=-cardY-p.speed*lift*.85-85+120*lift*lift;
          g.globalAlpha=.84*Math.sin(Math.PI*lift/p.life)*(1-smooth(1.56,2.16,t));
          g.fillStyle=p.colour;g.beginPath();g.arc(x,y,p.size*.42,0,tau);g.fill();
        }
        const dt=burst-p.delay;
        if(dt<=0||dt>p.life)continue;
        const distance=148+p.speed*dt*(1-.22*dt);
        const x=Math.cos(p.angle)*distance,y=Math.sin(p.angle)*distance+dt*dt*104;
        g.save();g.translate(x,y);g.globalAlpha=.98*(1-smooth(.08,p.life,dt));
        const r=p.size*(special ? .49 : 1);
        g.rotate(p.angle+p.spin*dt);
        g.scale(.65+.35*Math.abs(Math.cos(p.spin*dt)),1);
        g.fillStyle=p.colour;g.beginPath();g.arc(0,0,r*.84,0,tau);g.fill();
        g.fillStyle='#fff9';g.beginPath();g.arc(-r*.25,-r*.31,r*.23,0,tau);g.fill();
        g.restore();
      }
      g.restore();g.globalAlpha=1;g.globalCompositeOperation="source-over";
    };
  }

  let opening;
  function endOpening(showResult=true) {
    const run=opening;
    if(!run)return;
    opening=null;
    cancelAnimationFrame(run.frame);
    run.events.abort();
    // Skipping still announces the reward.
    if(run.sound){
      effects.hush("trade");
      if(showResult)run.sound();
    }
    const scene=find("cinema");
    scene.hidden=true;
    press?.clear(scene);
    scene.replaceChildren();
    dialog.classList.remove("uv-showing");
    if(!showResult || !dialog.isConnected || view!==run.view)return;
    present();
  }

  function playOpening(inputs) {
    if(!view || opening || view.mode!=="trade")return;
    const rank=view.index,style=finishes[rank],cue=pullCue(view.item,rank);
    if(effectsOff()){
      effects.alert(cue?.key);
      return present();
    }
    hideHint();surface?.clear();
    effects.play("gather",{group:"trade"});
    const scene=find("cinema");
    const run=opening={frame:0,view,events:new AbortController()};
    dialog.classList.add("uv-showing");
    find("inspect").hidden=true;
    scene.dataset.print=style.id;
    scene.innerHTML=`<div class="uv-show-label">Trade reward</div>
      <div class="uv-theatre" aria-hidden="true">
        <canvas class="uv-magic"></canvas>
        ${inputs.map(box=>`<div class="uv-offering">${card(pool.get(cardId(box.item)),savedFinish(box),true,corrupted(box)?"Corrupted":"")}</div>`).join("")}
        <div class="uv-forward">${twoSides(view.item,rank,"")}</div>
        <div class="uv-pop"></div><div class="uv-award"></div>
      </div>
      <button type="button" data-v-skip class="uv-skip">Skip  ›</button>`;
    scene.hidden=false;
    const el=name=>scene.querySelector(".uv-"+name);
    const cards=[...scene.querySelectorAll(".uv-offering")],prize=el("forward"),turn=el("turn");
    const flash=el("pop"),award=el("award"),skip=find("skip");
    applyPrints(scene);
    const paint=drawMagic(el("magic"),rank,view.item);
    const warmup=rank?drawMagic(el("magic"),0,view.item):paint;
    const duration=rank===VAMPIRE?3.1:[2.85,3.1,3.75][rank];
    const weight=[.038,.038,.05,.066][pullImpact(view.item,rank)];
    const start=performance.now();
    let pause=0,hiddenAt=cardHidden()?start:null;
    run.sound=()=>{run.sound=null;effects.alert(cue?.key);};
    function frame(now){
      if(opening!==run)return;
      if(!dialog.isConnected || !view)return endOpening(false);
      if(cardHidden())return;
      const t=Math.max(0,(now-start-pause)/1000);
      if(effectsOff() || t>=duration)return endOpening();
      const w=scene.clientWidth,h=scene.clientHeight,u=Math.min(h,w/.86)/1000;
      // Accelerate into a tightening spiral. The five fronts meet at the
      // same size and position as the back of the already-saved reward.
      const spread=smooth(0,.36,t),merge=smooth(.82,1.5,t);
      const radius=(128+162*spread)*(1-merge);
      const spin=-tau/4-.36+.53*spread+tau*smooth(.24,1.73,t)**2;
      if(t<1.52){
        cards.forEach((node,i)=>{
          const a=spin+i*tau/cards.length;
          const x=Math.cos(a)*radius,y=Math.sin(a)*radius;
          const lean=9*Math.cos(a)*(1-merge)+42*Math.sin(Math.PI*merge);
          node.style.transform=`translate(-50%,-50%) translate(${x*u}px,${y*u}px) rotateZ(${lean}deg) rotateY(${x*.05}deg) scale(${.74+.26*spread})`;
        });
      }else if(cards.length){
        for(const node of cards)node.remove();
        cards.length=0;
        effects.play("fuse",{group:"trade"});
      }
      const rise=smooth(1.5,2.19,t),flip=smooth(1.6,2.12,t);
      const cardY=-22*rise,scale=(240+460*rise)/700+weight*Math.sin(Math.PI*smooth(2,2.36,t));
      prize.style.visibility=t<1.47?"hidden":"visible";
      prize.style.transform=`translate(-50%,-50%) translateY(${cardY*u}px) scale(${scale}) rotateZ(${-8*Math.sin(Math.PI*rise)}deg)`;
      turn.style.setProperty("--hand-turn",180*(1-flip)+"deg");
      flash.style.opacity=.78*Math.exp(-(((t-1.49)/.102)**2));
      flash.style.transform="translate(-50%,-50%) scale("+(.32+.52*smooth(1.33,1.79,t))+")";
      const title=smooth(1.99,2.28,t);
      award.style.opacity=title;
      award.style.transform="translate(-50%,"+((1-title)*12)+"px)";
      if(flip>=.5 && !award.textContent){
        prize.toggleAttribute("data-valuable",highDrop(pullCue(view.item,rank)));
        if(pullImpact(view.item,rank)===3)jolt(scene.querySelector(".uv-theatre"),.32);
        award.textContent=style.name;
        skip.textContent="Continue  ›";
        run.sound?.();
      }
      if(t>=1.47 && flip<.5)press?.draw(scene,.6-flip*2,.2,true);
      else if(rank && flip>=.5)press?.draw(scene,.63*Math.sin((t-2.08)*3.4),.31*Math.cos((t-2.12)*3),false);
      (flip<.5 ? warmup : paint)(t,w,h,u,cardY,{radius,spin,merge});
      run.frame=requestAnimationFrame(frame);
    }
    const signal=run.events.signal;
    onCardVisibility(()=>{
      if(cardHidden()){
        hiddenAt??=performance.now();cancelAnimationFrame(run.frame);
      } else if(hiddenAt!==null){
        pause+=performance.now()-hiddenAt;hiddenAt=null;
        run.frame=requestAnimationFrame(frame);
      }
    },{signal});
    skip.onclick=()=>endOpening();
    skip.focus({preventScroll:true});
    frame(start);
  }

  function inspect(item,foil,mode,finish,slot,inputs) {
    if(opening)return;
    hideHint();
    if (!view) focusReturn = document.activeElement;
    const original = savedFinish({foil,finish});
    view={item,mode,slot,original,index:original,foil,back:false,sleeves:false};
    find("main").hidden=true;
    if (mode==="trade") playOpening(inputs);
    else present();
  }
  function present() {
    const {item,mode,index}=view;
    const area=find("inspect");
    view.back=false;
    area.hidden=false;
    find("back").textContent=packRun ? "Pack results" : tray==="index"?"Collection":tray==="cards"?"Card stash":"My binder";
    find("tradeagain").hidden=mode!=="trade";
    area.scrollTop=0;
    view.context=mode==="earned" ? "Pack opened  ·  Added to collection" :
      mode==="trade" ? "Trade reward  ·  Added to collection" : "Item details";
    find("kind").textContent=view.context;
    syncMarket();
    checkCardPrice(item);
    setFinish(index);
    find("stage").focus({preventScroll:true});
  }
  function inspectQuantity(key,copies){
    const host=find("sellquantity");
    const filed=binder.locations.get(key)?.length || 0;
    const loose=copies-filed;
    // In the pack results the sale must include the selected pull and
    // leave every binder slot alone. In the collection show all copies.
    const limit=view.mode==="earned"?loose:copies;
    const multiple=view.item.bonus && limit>1;
    host.hidden=!multiple;
    if(!multiple){
      view.sellCount=1;
      host.replaceChildren();
      return;
    }
    if(host.dataset.key===key && host.dataset.limit===String(limit) && host.dataset.loose===String(loose) &&
       view.sellCount!==undefined && host.childElementCount)return;
    host.dataset.key=key;
    host.dataset.limit=String(limit);
    host.dataset.loose=String(loose);
    host.innerHTML=quantityPicker("Cards to sell",1,true)+'<small role="status"></small>';
    const note=host.querySelector("small");
    bindQuantity(host,limit,n=>{
      view.sellCount=n;
      const inBook=n-loose;
      note.textContent=!n?"Enter 1–"+limit+" cards":inBook>0?"Includes "+inBook+" in binder":"";
      note.hidden=!note.textContent;
      paintInspectPrice();
    });
  }
  // The currency tray sits opposite the price. Drag the Vaal Orb onto the
  // card, or click it to pick it up and click the card. Esc, a right click
  // or a click anywhere else puts it back. Works on any Standard or
  // Holofoil copy, the binder copy included.
  function vaalState(){
    const {item,index}=view,waiting=!cardCacheReady(),orbs=vaalOrbs(snapshot).total;
    const targets=index<2?vaalTargets(item.id,index,snapshot.counts).length:0;
    const locked=targets>0 && vaalLocked(item.id,index,snapshot);
    return {orbs,targets,locked,waiting,ready:!waiting && orbs>0 && targets>0 && !locked};
  }
  function paintForge(owned){
    const host=find("forge"),{item,mode}=view;
    const show=owned && view.index!==VAMPIRE && mode!=="earned" && mode!=="trade" && !packRun &&
      !item.bonus && item!==doubleResin && pool.has(item.id) && !specialOnly.includes(item.id);
    host.hidden=!show;
    if(!show){holdOrb(false);return;}
    if(!orbIcons.has("vaal"))currencyArt(currency("vaal"));
    const {orbs,targets,locked,waiting,ready}=vaalState();
    if(!ready)holdOrb(false);
    const orb=find("vaal"),note=find("forgenote"),pct=n=>Math.round(n*100)+"%";
    orb.disabled=!ready;
    orb.setAttribute("aria-pressed",String(!!view.holdingOrb));
    orb.setAttribute("aria-label","Vaal Orb, "+orbs+" owned");
    find("orbcount").textContent=orbs.toLocaleString("en-US");
    note.textContent=waiting?"Wait for the first price check.":
      !orbs?"Vaal Orbs drop in Currency Packs.":
      view.index===CORRUPT?"Corrupted Foils can’t be changed.":
      !targets?"This print is already corrupted.":
      locked?"This card is locked in your binder.":
      view.holdingOrb?"Click the card to corrupt it. Esc to cancel.":
      "Drag onto the card, or click it then the card. "+pct(VAAL_ODDS.foil)+" Corrupted Foil · "+
      pct(VAAL_ODDS.none)+" no change · "+pct(VAAL_ODDS.brick)+" destroyed.";
  }
  let orbCursor;
  function moveOrbCursor(e){
    if(!orbCursor)return;
    orbCursor.style.left=e.clientX+"px";orbCursor.style.top=e.clientY+"px";
  }
  function dropOrbElsewhere(e){
    if(!view?.holdingOrb)return;
    if(e.type==="keydown"){
      if(e.key!=="Escape")return;
      e.preventDefault();e.stopPropagation();
    }else if(e.type==="pointerdown"){
      if(e.button===2 || !(find("stage").contains(e.target) || find("vaal").contains(e.target)))holdOrb(false);
      return;
    }else e.preventDefault();
    holdOrb(false);
  }
  function holdOrb(on){
    on=!!on && !!view;
    if(!!view?.holdingOrb===on && (!on || orbCursor))return;
    if(view)view.holdingOrb=on;
    find("inspect").toggleAttribute("data-holding-orb",on);
    find("stage").classList.toggle("uv-orb-target",on);
    for(const [type,fn] of [["pointermove",moveOrbCursor],["pointerdown",dropOrbElsewhere],["keydown",dropOrbElsewhere],["contextmenu",dropOrbElsewhere]]){
      if(on)document.addEventListener(type,fn,true);
      else document.removeEventListener(type,fn,true);
    }
    if(on){
      orbCursor=document.createElement("span");
      orbCursor.className="uv-money uv-orb-cursor";
      orbCursor.dataset.orb="vaal";
      orbCursor.setAttribute("aria-hidden","true");
      const r=find("vaal").getBoundingClientRect();
      orbCursor.style.left=r.left+r.width/2+"px";orbCursor.style.top=r.top+r.height/2+"px";
      dialog.appendChild(orbCursor);
    }else{orbCursor?.remove();orbCursor=null;}
    if(view && !find("forge").hidden)paintForge(true);
  }
  function bindOrbTray(){
    const orb=find("vaal"),stage=find("stage");
    // Capture a direct drag inside the WebView. Keep click-to-carry, keyboard
    // activation and the native transparent drag image as alternate paths.
    let grip,dragged=false;
    orb.addEventListener("pointerdown",e=>{
      if(!e.isPrimary || e.button!==0 || !view || !vaalState().ready)return;
      dragged=false;
      orb.setPointerCapture(e.pointerId);
      grip={id:e.pointerId,x:e.clientX,y:e.clientY,owner:view};
    });
    orb.addEventListener("pointermove",e=>{
      if(!grip || e.pointerId!==grip.id || grip.owner!==view)return;
      if(!dragged && Math.hypot(e.clientX-grip.x,e.clientY-grip.y)>=4){
        dragged=true;holdOrb(true);moveOrbCursor(e);
      }
    });
    function release(e){
      if(!grip || e.pointerId!==grip.id)return;
      const apply=dragged && grip.owner===view && view?.holdingOrb && e.type==="pointerup" &&
        stage.contains(document.elementFromPoint(e.clientX,e.clientY));
      grip=null;
      if(apply)useVaal();
      else if(dragged)holdOrb(false);
    }
    for(const type of ["pointerup","pointercancel","lostpointercapture"])orb.addEventListener(type,release);
    orb.onclick=e=>{
      if(dragged && e.detail){dragged=false;return;}
      if(view && vaalState().ready)holdOrb(!view.holdingOrb);
    };
    orb.addEventListener("dragstart",e=>{
      if(grip || !view || !vaalState().ready || !vaalDragImage){e.preventDefault();return;}
      holdOrb(false);
      e.dataTransfer.setData("application/x-sse-orb","vaal");
      e.dataTransfer.effectAllowed="move";
      e.dataTransfer.setDragImage(vaalDragImage,vaalDragImage.width/2,vaalDragImage.height/2);
    });
    orb.addEventListener("dragend",()=>stage.classList.remove("uv-orb-target"));
    const carrying=e=>e.dataTransfer?.types?.includes("application/x-sse-orb");
    stage.addEventListener("dragover",e=>{
      if(!carrying(e))return;
      e.preventDefault();e.dataTransfer.dropEffect="move";
      stage.classList.add("uv-orb-target");
    });
    stage.addEventListener("dragleave",()=>{if(!view?.holdingOrb)stage.classList.remove("uv-orb-target");});
    stage.addEventListener("drop",e=>{
      if(!carrying(e))return;
      e.preventDefault();
      stage.classList.remove("uv-orb-target");
      useVaal();
    });
  }
  function forgeResult(text,effect){
    const out=find("forgeresult"),stage=find("stage");
    out.textContent=text;
    out.hidden=false;
    out.dataset.effect=effect;
    clearTimeout(view.forgeTimer);
    view.forgeTimer=setTimeout(()=>{out.hidden=true;},5000);
    clearTimeout(view.forgeEffect);
    stage.removeAttribute("data-forging");
    if(effect==="error")return;
    const gone=effect==="brick" && !snapshot.counts.get(view.item.id)?.byFinish[view.index]?.length;
    const animate=!effectsOff();
    if(animate){
      void stage.offsetWidth;
      stage.dataset.forging=effect;
    }
    const owner=view,rank=view.index;
    view.forgeEffect=setTimeout(()=>{
      stage.removeAttribute("data-forging");
      if(gone && owner===view && view.index===rank){
        leaveItem();showToast(text);
      }
    },animate?950:0);
  }
  function useVaal(){
    holdOrb(false);
    if(!view || opening || find("forge").hidden || ui.view!=="cards" || activeGame()!=="poe2")return;
    const id=view.item.id,rank=view.index;
    if(!vaalState().ready || find("stage").dataset.forging==="brick")return;
    press?.release();
    let outcome;
    try { outcome=vaalCopy(id,rank); }
    catch { paintForge(true); forgeResult("Couldn’t save. Your card and orb are unchanged.","error"); return; }
    if(outcome)view.back=false;
    refresh(true);
    if(!view || view.item.id!==id)return;
    if(!outcome){ setFinish(rank); forgeResult("Your cards or orbs changed. Try again.","error"); return; }
    setFinish(outcome==="foil"?CORRUPT:rank);
    forgeResult(outcome==="foil"?"Corrupted · It became a Corrupted Foil!":
      outcome==="none"?"Corrupted · Nothing happened.":"Corrupted · The card was destroyed.",outcome);
  }
  function paintInspectPrice(){
    const {item,index}=view;
    const sell=find("sellprint"),check=find("checkunid"),price=find("printvalue");
    const offer=offerFor(item,index);
    const gap=needsCardLookup(item) && packTradeState(item);
    check.hidden=!gap?.blocked || gap.pending || Math.max(gap.retryAt,cardTradeStart(false))>Date.now();
    check.title="Check "+label(item)+" price";
    const quantity=view.sellCount??1;
    const key=printKey(item.id,index),held=binder.locked.has(key) && (binder.slots.get(view.slot)===key ||
      quantity>freeCopies(binder,key,snapshot.counts.get(item.id)?.byFinish[index]?.length||0));
    sell.disabled=!quantity || !!offer.unavailable || held;
    sell.textContent=quantity>1?"Sell "+quantity+" cards":"Sell now";
    sell.title=held?"Locked in your binder. Unlock it to sell it.":sell.disabled?"":"Sell for "+(item.bonus?amountText(item.art,quantity):fundsText(offer.credit));
    const html=quantity?cardPriceLine(item,index,"inspect",offer,quantity):'<span class="uv-value-empty">—</span>';
    if(price.innerHTML!==html)price.innerHTML=html;
  }
  async function checkPriceManually(){
    const item=view?.item;
    if(!item || !needsCardLookup(item) || !cardTradeDue(item,true))return;
    const check=checkUniqueTrade(item,false,true,true);
    paintInspectPrice();
    await check;
    if(view?.item===item)paintInspectPrice();
  }
  function showSide() {
    const {back,index,comparing,item}=view;
    const f=finishes[faceRank(item,index)];
    const panel=find("inspect");
    panel.toggleAttribute("data-back",back);
    panel.toggleAttribute("data-comparing",!!comparing);
    find("finish").hidden=!!comparing;
    const stage=find("stage");
    const backNote=back && stage.querySelector(".uv-ok-hand")?"67 Pack · Skeletal OK hand":f.back;
    find("finish").title=back ? backNote : item.art==="mirror" && !reduced()?"Click the glass for ripples. Click the frame to turn the card.":
      mirrorFoil(item)?"Tilt the card to move the light across the cut glass.":f.note;
    stage.setAttribute("aria-label",faceName(item,index)+" · "+label(item)+(index!==CORRUPT && stage.dataset.corruption?" · "+stage.dataset.corruption:"")+(back?" · Show front":" · Show back")+" · Drag or use arrow keys");
    stage.setAttribute("aria-description",back?backNote:cardDescription(item,index));
    stage.setAttribute("aria-pressed",String(back));
    press?.wake();
    // Keep the front ready to come into view on the return stroke.
    if(!comparing && !solid?.on)light(stage,false);
    solid?.rest(back);
  }
  function flipCard(){
    if(!view || opening || sleeveDrag)return;
    hideHint();
    press?.release();view.back=!view.back;
    showSide();
  }
  function selectCardTab(tab) {
    if(!view || view.comparing || shop || opening || find("cardtabs").hidden)return;
    const sleeves=tab===find("sleevetab");
    if(view.sleeves===sleeves)return;
    releaseSleeve();
    surface?.clear();
    view.sleeves=sleeves;
    find("inspect").scrollTop=0;
    // Keep the print, visible face and selected fit. Only the workspace changes.
    setFinish(view.index);
  }
  function paintCardTabs(owned) {
    if(!owned)view.sleeves=false;
    find("cardtabs").hidden=!owned;
    find("kind").hidden=owned && view.mode!=="earned" && view.mode!=="trade";
    const active=find(view.sleeves?"sleevetab":"inspecttab");
    for(const tab of find("cardtabs").children){
      tab.setAttribute("aria-selected",String(tab===active));
      tab.tabIndex=tab===active?0:-1;
    }
    find("desk").setAttribute("aria-labelledby",owned?active.id:"uv-kind");
    find("printactions").hidden=find("printvalue").parentElement.hidden=view.sleeves;
    const odds=find("inspectodds");
    const picked=packRun?.focus?.dataset.pick;
    odds.hidden=view.sleeves || view.mode!=="earned" || view.index!==view.original || picked==null;
    if(!odds.hidden)odds.innerHTML=pullChanceLine(packRun,Number(picked));
    find("rack").hidden=!view.sleeves;
    if(view.sleeves)paintSleeves();
  }
  function setFinish(index) {
    hideHint();
    const finish=finishes[faceRank(view.item,index)];
    const foil=finish!==finishes[0];
    view.foil=foil;
    view.index=index;
    const panel=find("inspect"), stage=find("stage");
    panel.classList.toggle("uv-foil",foil);
    panel.dataset.print=finish.id;
    const count=snapshot.counts.get(view.item.id);
    const owned=!!(count?.versions & (1<<index));
    const original=index===view.original;
    const key=printKey(view.item.id,index);
    if(sleeveDrag && (!owned || sleeveDrag.key!==key || sleeveFor(key).id!==sleeveDrag.current ||
      sleeveFitFor(key)!==sleeveDrag.originalFit || loaderFor(key)!==sleeveDrag.originalLoader))releaseSleeve();
    const result=original && (view.mode==="earned" || view.mode==="trade");
    const status=owned ? (result?"Collected":"Owned") : (result?"Sold":"Missing");
    const copies=count?.byFinish[index]?.length || 0;
    const finishName=faceName(view.item,index);
    const ownership=" · "+status+(copies>1?" ×"+copies:"");
    if(index===CORRUPT){
      const red=document.createElement("span");
      red.className="uv-corrupted-name";
      red.textContent=finishName;
      find("finish").replaceChildren(red,ownership);
    }else find("finish").textContent=finishName+ownership;
    const choices=find("previews");
    const catalogueView=tray==="index" && view.mode==="inspect" && !view.item.bonus;
    let available=0;
    for(const option of choices.children){
      const rank=Number(option.dataset.previewRank);
      // Retired finishes can still be inspected by their owners.
      option.hidden=!catalogueView || (!checklistFinish(view.item,rank) && !count?.byFinish[rank]?.length);
      option.setAttribute("aria-pressed",String(index===rank));
      if(!option.hidden)available++;
    }
    choices.hidden=available<2;
    find("all").hidden=!count || count.byFinish.filter(copies=>copies?.length).length<2;
    find("sellprint").hidden=!owned || view.item===doubleResin;
    const markText=result?"":corruptionMark(view.item,index);
    if(markText && index!==CORRUPT)find("finish").textContent+=" · "+markText;
    inspectQuantity(key,copies);
    paintInspectPrice();
    paintForge(owned);
    paintCardTabs(owned);
    paintWanted();
    paintLock(key);
    const sleeve=owned?sleeveFor(key).id:"bare";
    const fit=sleeveFitFor(key),loader=loaderFor(key,fit);
    const newCard=stage.firstElementChild?.dataset.print!==finish.id || stage.dataset.uvId!==view.item.id ||
      stage.dataset.corruption!==markText;
    if (newCard) {
      stage.dataset.uvId=view.item.id;
      stage.dataset.corruption=markText;
      stage.innerHTML=twoSides(view.item,index,markText);
      applyPrints(stage);
    }
    // Changing plastic leaves the same card, canvas and visible side in place.
    if(newCard || stage.dataset.sleeve!==sleeve || stage.dataset.fit!==fit || stage.dataset.loader!==loader){
      dimReflection(stage);
      stage.dataset.sleeve=sleeve;
      stage.dataset.fit=fit;
      stage.dataset.loader=loader;
      for(const sheet of stage.querySelectorAll(".uv-jacket"))sheet.remove();
      if(owned)wearSleeve(stage,key);
    }
    showSide();
    showSolid();
  }
  function compare(show) {
    if (!view) return;
    releaseSleeve();
    hideHint();
    surface?.clear();
    view.comparing=show;
    if(show)hideSolid();
    const grid=find("compare");
    grid.hidden=!show;
    find("desk").hidden=show;
    find("inspect").scrollTop=0;
    find("cardtabs").hidden=show;
    find("kind").hidden=false;
    find("kind").textContent = show ? view.item.name : view.context;
    if (!show) {
      press?.clear(grid);
      grid.replaceChildren();
      view.samples=null;
      setFinish(view.index);
      find(find("all").hidden?"stage":"all").focus({preventScroll:true});
      return;
    }
    showSide();
    const owned=snapshot.counts.get(view.item.id)?.versions || 0;
    const selected=view.index;
    view.samples=finishes.map(({name},rank)=>({rank,name})).filter(s=>owned & (1<<s.rank));
    if(view.samples.length<2)return compare(false);
    grid.style.setProperty("--editions",view.samples.length);
    grid.setAttribute("aria-label","Compare card finishes");
    grid.innerHTML=view.samples.map(({rank,name},i)=>{
      const finish=finishes[rank];
      const copies=snapshot.counts.get(view.item.id).byFinish[rank].length;
      return `<div class="uv-sample" data-print="${finish.id}">
        <button type="button" data-uv-compare="${i}" aria-label="${name}, ${copies} owned" aria-pressed="${rank===selected}">
          ${twoSides(view.item,rank)}
          <span class="uv-print-label">✓ ${name}<small>${copies} owned</small></span>
        </button>
      </div>`;
    }).join("");
    view.samples.forEach(({rank},i)=>wearSleeve(grid.children[i],printKey(view.item.id,rank)));
    grid.scrollTop=0;
    applyPrints(grid);
    const focus=grid.querySelectorAll("[data-uv-compare]")[view.samples.findIndex(s=>s.rank===selected)];
    focus?.focus({preventScroll:true});
  }
  function leaveItem() {
    if (!view) return;
    holdOrb(false);
    clearTimeout(view.forgeTimer);
    clearTimeout(view.forgeEffect);
    find("stage").removeAttribute("data-forging");
    find("forgeresult").hidden=true;
    releaseSleeve();
    endOpening(false);
    hideHint();
    surface?.clear();
    dropSolid();
    view = null;
    press?.clear(find("stage"));
    press?.clear(find("compare"));
    find("stage").replaceChildren();
    find("compare").replaceChildren();
    find("compare").hidden=true;
    find("desk").hidden=false;
    find("inspect").hidden = true;
    if(packRun && dialog.isConnected){
      dialog.classList.add("uv-showing");
      find("pack").hidden=false;
      packRun.focus?.focus({preventScroll:true});
      return;
    }
    find("main").hidden = false;
    if (dialog.isConnected) {
      printWaiting();
      const target = focusReturn?.isConnected && !focusReturn.disabled ? focusReturn : find(inDrawer()?"search":"latch");
      target.focus({preventScroll:true});
    }
    focusReturn = null;
  }


  // One shared, front-facing relief for the hovered or inspected item. The
  // export supplies a transparent inventory image, not a character mesh.
  function makeSurface() {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden","true");
    const gl = cardGraphics(canvas,{alpha:true,antialias:true,premultipliedAlpha:false});
    let pipeline, host, frame=0, job=0, last=0, targetX=0, targetY=0, x=0, y=0, foil=false;
    let image, ready=false, failed=false;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const events = new AbortController();
    const signal = events.signal;
    const fit = [1,1];
    function build() {
      const vertex = `#version 300 es
        precision highp float;
        uniform sampler2D art;
        uniform vec2 fit,aim;
        out vec2 uv;
        out vec3 position;
        ${itemMesh}
        void main(){
          const int N=${itemCells};
          uv=gridPoint(N)/float(N);
          vec3 p=turnItem(uv,(uv*2.-1.)*fit,aim,1.);
          position=p;
          gl_Position=projectItem(p);
        }`;
      const fragment = `#version 300 es
        precision highp float;
        uniform sampler2D art;
        uniform vec2 aim;
        uniform float foil;
        in vec2 uv;
        in vec3 position;
        out vec4 color;
        float hash(vec2 p){return fract(sin(dot(p,vec2(24.77,95.19)))*5183.29);}
        vec3 spectrum(float p){return .53+.47*cos(6.28318*(p+vec3(.02,.68,.35)));}
        void main(){
          vec4 src=texture(art,uv);
          vec3 n=normalize(cross(dFdx(position),dFdy(position)));
          if(src.a<.045) discard;
          vec2 p=position.xy;
          vec3 L=normalize(vec3(-.38,.58,1.32));
          vec3 halfV=normalize(L+vec3(0.,0.,1.));
          float spec=pow(max(dot(n,halfV),0.),38.);
          float diff=max(dot(n,L),0.);
          float line=p.x-.41*p.y+.15*n.x+.25*aim.x;
          float glint=exp(-pow(abs(line+aim.x*.68-.22*aim.y)*5.,2.))*min(1.,length(aim));
          vec3 base=src.rgb*(.82+.23*diff)+(.046*spec+.115*glint)*vec3(1.,.91,.72);
          if(foil>.5){
            float phase=dot(p,vec2(.63,-.42))+dot(n.xy,vec2(.19,.27))+.22*aim.x;
            vec3 irid=spectrum(phase);
            float wave=.5+.5*cos(6.28318*(phase*1.44-.25*aim.y));
            float cut=.5+.5*sin(144.*(p.x-p.y*.56)+18.*n.y);
            vec2 g=p*21.;
            float seed=hash(floor(g));
            vec2 d=abs(fract(g)-.5);
            float star=exp(-length(d)*18.)+exp(-min(d.x,d.y)*60.-max(d.x,d.y)*7.);
            float sparkle=star*step(.72,seed)*pow(max(0.,cos(aim.y*2.5+56.*seed)),10.);
            float lacquer=.077+.14*spec+.32*pow(wave,3.)+.071*cut*wave;
            base=base*(.96+.10*irid)+irid*lacquer+.26*glint+1.55*sparkle;
          }
          color=vec4(base,src.a);
        }`;
      const program=gl.createProgram();
      for (const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const shader=gl.createShader(kind);
        gl.shaderSource(shader,src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.enable(gl.DEPTH_TEST);
      return Object.fromEntries(["fit","aim","foil"].map(k=>[k,gl.getUniformLocation(program,k)]));
    }
    function resize() {
      if (!host || !image) return;
      const w=Math.max(1,host.clientWidth), h=Math.max(1,host.clientHeight);
      const ratio=Math.min(640/Math.max(w,h),2,Math.max(devicePixelRatio||1,host.closest(".uv-turn")?1.5:1));
      const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      nativeSize(host,image);
      const scale=itemScale(image,w,h,printDensity(host));
      fit[0]=scale*image.naturalWidth/w;
      fit[1]=scale*image.naturalHeight/h;
      gl.viewport(0,0,canvas.width,canvas.height);
    }
    function pause() {
      cancelAnimationFrame(frame);
      frame=last=0;
    }
    function wake() {
      if (ready && !frame && !cardHidden() && host?.isConnected && dialog.isConnected) frame=requestAnimationFrame(draw);
    }
    function draw(now) {
      frame=0;
      if (!ready || !host?.isConnected || cardHidden() || !dialog.isConnected) return;
      const dt=last ? Math.min(.06,(now-last)/1000) : .016;
      if (last && !instantTurns() && dt<.012) return wake();
      last=now;
      const rate=1-Math.exp(-11*dt);
      x+=(targetX-x)*rate; y+=(targetY-y)*rate;
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(pipeline.aim,instantTurns() ? 0 : x,instantTurns() ? 0 : y);
      gl.uniform2fv(pipeline.fit,fit);
      gl.uniform1f(pipeline.foil,foil ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,itemCells*itemCells*6);
      if (!host.classList.contains("lit")) host.classList.add("lit");
      litItem(host,canvas);
      if (!instantTurns() && Math.abs(x-targetX)+Math.abs(y-targetY)>.0005) wake();
    }
    function clear() {
      ++job;
      pause();
      if(host)litItem(host,null);
      host?.classList.remove("lit");
      canvas.remove();
      host=image=null;
      ready=false;
      targetX=targetY=x=y=0;
    }
    async function show(model,finish) {
      foil=finish;
      if (model===host && ready) { last=0; wake(); return; }
      clear();
      host=model;
      if (!gl || failed || gl.isContextLost()) return;
      const ticket=job;
      try {
        const img=await decode(model.querySelector("img").getAttribute("src"));
        if (!img || ticket!==job || !model.isConnected || !dialog.isConnected) return;
        pipeline ||= build();
        image=img;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
        gl.generateMipmap(gl.TEXTURE_2D);
        resize();
        host.appendChild(canvas);
        ready=true;
        wake();
      } catch (error) {
        if (ticket!==job) return;
        if (!pipeline) failed=true;
        console.warn("Using the original inventory icon",error);
      }
    }
    canvas.addEventListener("webglcontextlost",event=>{
      event.preventDefault();
      ++job; pause(); host?.classList.remove("lit"); pipeline=null; ready=false;
    },{signal});
    canvas.addEventListener("webglcontextrestored",()=>{if(host) show(host,foil);},{signal});
    onCardVisibility(()=>cardHidden() ? pause() : wake(),{signal});
    motion.addEventListener("change",wake,{signal});
    window.addEventListener("resize",()=>{if(ready){resize(); wake();}},{signal});
    return {show,clear,again(){last=0;wake();},
      turn(button,lean) {
        if (instantTurns() || !host || !button.contains(host)) return;
        targetX=lean; targetY=0; wake();
      },
      aim(button,e) {
        if (instantTurns() || view?.back || !host || !button.contains(host)) return;
        const r=button.getBoundingClientRect();
        targetX=(e.clientX-r.left)/r.width*2-1;
        targetY=1-(e.clientY-r.top)/r.height*2;
        wake();
      },
      center(){targetX=targetY=0;wake();},
      destroy() {
        clear(); events.abort();
        if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }


  let shop=null;
  function openShop({key,repeatPack,quantity=1,restore}={}) {
    if (shop || sleeveDrag || exchange || opening || activeGame()!=="poe2")return;
    hideHint();surface?.clear();press?.release();
    refresh();
    shop={swapping:false,mode:key?"sellmode":restore?.mode || "buymode",quantities:restore?.quantities || new Map(),cart:new Map(),rows:[],confirm:null,direct:!!key || !!repeatPack || !!restore?.direct};
    find("salequery").value="";
    find("salegroup").value=key?"all":"stash";
    find("shopnote").textContent="";
    if(key)shop.cart.set(key,quantity);
    // A direct sale or repeat order only needs the receipt. Avoid building
    // and focusing a full list of cards that the next step would hide.
    if(key || repeatPack)reviewShop(repeatPack?.id);
    if(!shop.confirm){
      paintShop();
      find("shop").showModal();
    }
  }
  function openWallet(restore){
    if(shop || sleeveDrag || exchange || opening || activeGame()!=="poe2")return;
    hideHint();surface?.clear();press?.release();
    refresh();
    shop={swapping:true,restore};
    find("shopreturn").hidden=!restore;
    paintExchange();
    const panel=find("walletpanel");
    panel.showModal();
    // From the toolbar, drop the Wallet down under its button like Journal.
    // Opened from the Shop it stays centred over the Shop.
    const anchor=find("walletopen");
    if(!restore && wideTable() && anchor?.getBoundingClientRect){
      panel.classList.add("uv-anchored");
      const at=anchor.getBoundingClientRect(),width=panel.getBoundingClientRect().width;
      const top=at.bottom+6;
      panel.style.left=Math.max(8,Math.min(at.left,innerWidth-width-8))+"px";
      panel.style.top=top+"px";
      panel.style.height=Math.max(320,Math.min(758,innerHeight-top-12))+"px";
    }
  }
  function closeShop() {
    if (!shop) return;
    if(find("cow")?.open)find("cow").close();
    clearProduct();
    const panel=find(shop.swapping?"walletpanel":"shop");
    shop.saleObserver?.disconnect();
    shop.spinning?.cancel();
    shop=null;
    panel.close();
    panel.classList.remove("uv-anchored");
    panel.style.removeProperty("left");panel.style.removeProperty("top");panel.style.removeProperty("height");
    for(const name of ["salelist","stock","reviewshop","swap","wanted"])find(name).replaceChildren();
    if(view && !view.back)light(find("stage"),false);
    press?.wake();
  }
  function backShop() {
    if(shop.swapping){
      const {restore}=shop;
      closeShop();
      if(!restore)return;
      openShop({restore});
      if(restore.product)inspectProduct(restore.product);
      if(restore.review)reviewShop(restore.review);
      else if(!restore.product)find("shopwallet").focus();
      return;
    }
    if(shop.product){
      const id=shop.product.id;
      clearProduct();paintShop();
      find("stock").querySelector('[data-inspect-pack="'+id+'"]')?.focus();
      return;
    }
    if(shop.wheel && !shop.confirm)return toggleWheel(false);
    if(!shop.confirm || shop.direct)return closeShop();
    const {id,fromPreview,payment,quote}=shop.confirm;
    shop.confirm=null;
    refresh(true);
    if(fromPreview)return inspectProduct(fromPreview,payment?.quantity);
    const target=quote?.bounty?find("bountymode"):id ? find("stock").querySelector('[data-buy="'+id+'"]') : find("checksale");
    target?.focus({preventScroll:true});
  }
  function saveWarning(error) {
    return error?.name==="QuotaExceededError" ? "SSE’s local storage is full." : "Couldn’t save.";
  }
  function shopNote(text="") {
    const debt=shortfall(snapshot.funds);
    const warning=debt?"Shortfall of "+amountText(debt,-snapshot.funds[debt]/SCALE,"exact")+" · Other balances remain available.":"";
    find(shop?.swapping?"walletnote":"shopnote").textContent=text || warning;
  }
  // One selection feeds the same checked exchange receipts for one or many balances.
  function paintExchange(){
    const host=find("swap"),rates=currencyRates(),stock=snapshot,funds=stock.funds;
    const model=shop.wallet??={to:shop.restore?.receive || "divine",selected:new Set(),search:"",showEmpty:false,count:0};
    const picked=model.selected,rare=u=>mirrorSeries.has(u);
    const coin=u=>artwork(currency(u),true);
    const name=u=>esc(currency(u).name),short=u=>esc(currency(u).short);
    const full=n=>n===0?"0":(n/SCALE).toLocaleString("en-US",{maximumFractionDigits:8});
    const amount=n=>Math.abs(n)<SCALE/100?full(n):numberText(n/SCALE,"balance");
    const options=receiveUnits.map(u=>`<option value="${u}">${name(u)}</option>`).join("");
    const check=on=>`<span class="wx-check${on?" on":""}" aria-hidden="true">${on?"✓":""}</span>`;
    const lock='<svg aria-hidden="true" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="9" width="12" height="9" rx="1"/><path d="M6 9V6a4 4 0 018 0v3m-4 3v3"/></svg>';
    const order=[...units].sort((a,b)=>Number(!!funds[b])-Number(!!funds[a]) || +rare(a)-rare(b) || (a==="divine")-(b==="divine"));
    const $=sel=>host.querySelector(sel);
    const oldScroll=$(".wx-list")?.scrollTop||0;
    find("wallettotal").innerHTML=find("wallet").innerHTML;
    shopNote(rates.divine?(market?.league||leagueId())+" · poe.ninja · "+new Date(prices.fetchedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):
      window.sseStartup?.standalone?"Waiting for current league prices.":"Refresh Economy for current league prices.");
    host.innerHTML=`<section class="wx-left">
      <div class="wx-title"><h4>Balances</h4><label class="wx-find">
        <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
        <input type="search" aria-label="Find a currency" placeholder="Find a currency…" autocomplete="off"></label></div>
      <div class="wx-list-head"><button class="wx-select" type="button"></button><span>Owned</span><span class="wx-in"></span></div>
      <div class="wx-list" aria-label="Currency balances"></div>
      <div class="wx-list-foot"><label><input type="checkbox" class="wx-empty"> Show empty balances</label>
        <button type="button" data-clear>Clear selection</button></div></section>
      <section class="wx-right"><div class="wx-title"><h4>Exchange</h4><span class="wx-count"></span>
        <button class="uv-tool wx-select-all" type="button"></button></div>
        <div class="wx-body"></div></section>`;
    const list=$(".wx-list"),input=$(".wx-find input"),all=$(".wx-select"),empty=$(".wx-empty"),side=$(".wx-body");
    const selectAll=$(".wx-select-all");
    input.value=model.search;
    empty.checked=model.showEmpty;
    let pending;
    // A row keeps its element and picture. Only what a pick changes is written.
    const lines=new Map(),write=(node,name,value)=>{if(node[name]!==value)node[name]=value;};
    function lineFor(u){
      if(lines.has(u))return lines.get(u);
      const row=document.createElement("button");
      row.className="wx-row";row.type="button";row.dataset.unit=u;
      row.innerHTML=`<span class="wx-check" aria-hidden="true"></span>${coin(u)}
          <span class="wx-name">${name(u)}${rare(u)?lock:""}</span><b title="${full(funds[u])}">${amount(funds[u])}</b>
          <span class="wx-value"></span>`;
      const line={row,check:row.querySelector(".wx-check"),value:row.querySelector(".wx-value")};
      lines.set(u,line);
      return line;
    }
    function draw(focus){
      const to=model.to,query=marketKey(model.search);
      const visible=order.filter(u=>(model.showEmpty || funds[u] || query) && marketKey(currency(u).name+" "+currency(u).short).includes(query));
      const quotes=new Map(units.map(u=>[u,quoteAll(u,to,stock,rates)]));
      for(const u of picked)if(!quotes.get(u))picked.delete(u);
      const eligible=visible.filter(u=>u!=="divine" && !rare(u) && quotes.get(u));
      const checked=eligible.length>0 && eligible.every(u=>picked.has(u));
      const rows=Array.from(picked,u=>quotes.get(u));
      const from=rows.length===1?rows[0].from:null;
      const pair=from && exchangeBundle(from,to,rates);
      const max=pair && maxBundles(pair,from,to,stock);
      const canAdjust=max>0 && pair.spend*SCALE<funds[from];
      if(!canAdjust || model.count>max)model.count=0;
      if(model.count)rows[0]=exchangeQuote(from,to,model.count*pair.spend*SCALE,stock);
      if(model.count && !rows[0]){
        model.count=0;refresh(true);shopNote("Rates changed. Review the new total.");return;
      }
      const total=rows.reduce((n,line)=>n+line.credit,0),after=funds[to]+total;
      const review=!!pending,high=rows.filter(line=>rare(line.from));
      const overflow=!Number.isSafeInteger(total) || !Number.isSafeInteger(after);
      const selectLabel=checked?"Deselect all":"Select all";
      all.innerHTML=check(checked)+selectLabel;
      selectAll.textContent=selectLabel;
      selectAll.hidden=review;
      all.disabled=selectAll.disabled=review || !eligible.length;
      all.title=selectAll.title=selectLabel+" visible balances except Divines, Mirrors and Locks";
      all.onclick=selectAll.onclick=()=>{
        for(const u of eligible)checked?picked.delete(u):picked.add(u);
        model.count=0;draw();
      };
      input.disabled=empty.disabled=review;
      $("[data-clear]").disabled=review || !rows.length;
      $(".wx-in").textContent="Value in "+currency(to).short;
      const shown=visible.map(u=>{
        const chosen=picked.has(u),line=u===from?rows[0]:quotes.get(u),receiving=u===to;
        const label=receiving?"Receiving currency":(rare(u)?"Select individually · ":"")+exchangeRateText(u,rates);
        const {row,check:mark,value}=lineFor(u);
        if(row.getAttribute("aria-pressed")!==String(chosen))row.setAttribute("aria-pressed",String(chosen));
        write(row,"disabled",review || !line);
        write(row,"title",label);
        write(mark,"className","wx-check"+(chosen && !receiving?" on":""));
        write(mark,"textContent",receiving?"←":chosen?"✓":"");
        write(value,"textContent",receiving?"Receiving":line?amount(line.credit):funds[u]?"No rate":"—");
        return row;
      });
      if(!shown.length)list.innerHTML=`<p class="wx-none">${query?"No matching currencies.":"Sell cards to add currency to your wallet."}</p>`;
      else if(list.children.length!==shown.length || shown.some((row,i)=>list.children[i]!==row)){
        const scroll=list.scrollTop;
        list.replaceChildren(...shown);
        list.scrollTop=scroll;
      }
      $(".wx-count").textContent=rows.length+" selected";
      $(".wx-right h4").textContent=review?"Review exchange":"Exchange";
      const items=rows.map(line=>`<div class="wx-line">${coin(line.from)}<span>${name(line.from)}</span>
        <b title="${full(line.debit)}">${amount(line.debit)}</b></div>`).join("");
      const adjust=canAdjust && !review?`<div class="wx-adjust">
        <span>${pair.spend} ${short(from)} ×</span>
        <button data-less ${model.count===1?"disabled":""} aria-label="Decrease amount">−</button>
        <input type="text" data-count inputmode="numeric" aria-label="Exact bundles" title="Bundles of ${pair.spend} ${short(from)}" value="${model.count||""}" placeholder="Max" maxlength="8">
        <button data-more ${!model.count?"disabled":""} aria-label="Increase amount">+</button>
        <button data-max ${!model.count?"disabled":""}>Max</button></div>`:"";
      const caution=overflow?"Total exceeds the wallet limit.":high.length?"Includes "+high.map(line=>name(line.from)).join(" and ")+".":"";
      side.innerHTML=`<div class="wx-pay"><h5>You give</h5><div class="wx-items">${items||'<p class="wx-none">Select balances on the left.</p>'}</div>${adjust}</div>
        <div class="wx-arrow" aria-hidden="true"><svg width="25" height="25" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" fill="none"><path d="M12 2v17m-6-6 6 6 6-6"/></svg></div>
        <div class="wx-result"><h5>You receive</h5><label title="${full(total)} ${short(to)}" class="wx-target ${review?"fixed":""}">${coin(to)}
          <span><strong aria-live="polite">${amount(total)} ${short(to)}</strong><span>${name(to)}</span></span>
          ${review?"":'<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 7 6 6 6-6"/></svg><select aria-label="Receive currency">'+options+'</select>'}</label>
          <div class="wx-after"><span>New balance</span><b title="${full(after)}">${amount(after)} ${short(to)}</b></div>
        </div>
        <div class="wx-action"><div class="wx-warning" role="status">${caution}</div>
          <div>${review?'<button class="uv-button" data-edit>Edit</button>':""}
          <button type="button" class="uv-button uv-open wx-submit" ${!rows.length||overflow?"disabled":""}>${review?"Confirm exchange":"Review exchange"}</button></div>
        </div>`;
      if(!review){
        const sel=$("select");
        sel.value=to;
        sel.onchange=()=>{model.to=sel.value;model.count=0;draw("select");};
        if(canAdjust){
          const count=$("[data-count]");
          count.oninput=()=>{
            const n=bundleCount(count.value);
            const bad=count.value!=="" && (!n || n>max);
            if(bad){
              $(".wx-submit").disabled=true;
              $(".wx-warning").textContent="Enter 1 to "+max+" bundles.";
              return;
            }
            const caret=count.selectionStart;
            model.count=n;
            draw("[data-count]");
            $("[data-count]")?.setSelectionRange(caret,caret);
          };
          count.onkeydown=e=>{if(e.key==="Enter")count.blur();};
          $("[data-less]").onclick=()=>{model.count=model.count?model.count-1:max-Number(max*pair.spend*SCALE===funds[from]);draw("[data-less]");};
          $("[data-more]").onclick=()=>{model.count++;if(model.count>max || model.count*pair.spend*SCALE>=funds[from])model.count=0;draw("[data-more]");};
          $("[data-max]").onclick=()=>{model.count=0;draw();};
        }
      }else $("[data-edit]").onclick=()=>{pending=null;draw(".wx-submit");};
      $(".wx-submit").onclick=()=>{
        if(!rows.length || overflow)return;
        if(!pending){pending=rows;draw("[data-edit]");return;}
        let ok;
        try{ok=commitExchange(pending);}
        catch(error){shopNote(saveWarning(error)+" Your wallet is unchanged.");return;}
        pending=null;
        if(ok){picked.clear();model.count=0;}
        refresh(true);
        shopNote(ok?"Received "+full(total)+" "+currency(to).short+".":"Balance or rates changed. Review the new total.");
      };
      const next=focus && $(focus);
      if(next && next!==document.activeElement)next.focus({preventScroll:true});
    }
    input.oninput=()=>{model.search=input.value;list.scrollTop=0;draw();};
    empty.onchange=()=>{model.showEmpty=empty.checked;draw();};
    list.onclick=e=>{
      const row=e.target.closest("[data-unit]");
      if(!row || row.disabled)return;
      const u=row.dataset.unit;
      picked.has(u)?picked.delete(u):picked.add(u);
      model.count=0;draw('[data-unit="'+u+'"]');
    };
    $("[data-clear]").onclick=()=>{picked.clear();model.count=0;draw();};
    draw();
    list.scrollTop=oldScroll;
  }
  const boxLabel=count=>'<b>'+count+(count===1?" pack":" packs")+'</b>'+setImprint;
  function displayBox(remaining,stage="wrapped",contents=boxContents) {
    if(stage!=="open")return `<span aria-hidden="true" class="uv-carton-mini" data-carton="${stage}">
      <span class="uv-wrap-turn">${cartonArt(remaining,true)}</span></span>`;
    const visible=contents===boxContents?remaining:contents.length;
    const stacks=[0,1].map(i=>{
      const count=Math.ceil((visible-i)/2);
      const packets=Array.from({length:count},(_,j)=>contents[i+j*2]?'<i data-wrap="'+contents[i+j*2]+'" style="--row:'+j+'"></i>':"").join("");
      return '<span class="uv-carton-stack">'+packets+'</span>';
    });
    return `<span class="uv-carton" aria-hidden="true">
      <span class="uv-carton-lid"></span><span class="uv-carton-wall"></span>
      ${stacks.join("")}<span class="uv-carton-lip">${boxLabel(remaining)}</span>
    </span>`;
  }
  function productArt(p,inspectable=false){
    const art=p===booster ? displayBox(booster.size) : wrapArt(false);
    return inspectable ?
      `<button type="button" class="uv-preview-pack" data-inspect-pack="${p.id}" aria-label="Inspect ${p.name}" title="Inspect ${p.name}${p===booster?"":" · "+(p.items+1)+" cards per pack"}">
        <span class="uv-product-art">${art}</span>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="m12 12 6 6M5 8h6M8 5v6"/></svg>
      </button>` :
      '<div class="uv-product-art" aria-hidden="true">'+art+'</div>';
  }
  // Compare the contents at the same exchange rate used in the wallet.
  function boxSavings(rates=currencyRates(),stock=snapshot){
    if(!rates.divine)return;
    // Buying the same mix loose would apply today's deal to at most one pack.
    let total=0;
    for(const p of packs){
      const count=boxContents.filter(id=>id===p.id).length;
      if(count)total+=orderAmount(p,stock,count)*rates[p.unit];
    }
    return Math.max(0,Math.floor((total-booster.price*rates.divine)*100/rates.divine)/100);
  }
  function boxOffer(){
    const saving=boxSavings();
    return saving?" · Save ≈"+amountText("divine",saving):"";
  }
  function printProducts(container){
    for(const node of container.querySelectorAll(".uv-product-art")){
      const product=packs.find(p=>p.id===node.closest("[data-pack]")?.dataset.pack);
      if(product)tablePrint(node,product);
    }
  }
  function clearProduct(){
    if(!shop?.product)return;
    shop.product.film?.dispose();
    shop.product=null;
    find("product").hidden=true;
    find("product").replaceChildren();
  }
  // Keep a real shop image over the face of each exposed packet. The
  // wrapper underneath stays visible while the next image is decoded.
  const boxPrint='<span class="uv-box-print"></span><span class="uv-packet-light"></span>';
  // An upright pair of packs per row. Only the inspect and opening views
  // need the individual wrappers inside the carton.
  function cartonArt(size,compact=false,contents=boxContents){
    const limit=contents===boxContents?size:contents.length;
    // Light just the two exposed wrappers, including uneven columns.
    const front=compact?[]:[0,1].map(side=>contents.findLastIndex((id,i)=>id && i<limit && i%2===side));
    const pack=i=>i<limit && contents[i]?`<span class="uv-box-pack" data-box-slot="${i}"${i%2?" data-right":""} data-wrap="${contents[i]}"><i>${front.includes(i)?boxPrint:""}</i><b></b><em></em></span>`:"";
    const rows=compact?"":Array.from({length:Math.ceil(limit/2)},(_,i)=>
      `<span class="uv-box-row" style="--row:${i}">${pack(i*2)}${pack(i*2+1)}</span>`).join("");
    return `<span class="uv-wrap-side uv-wrap-reverse uv-box-back"></span>
      <span class="uv-box-lining"></span><span class="uv-box-slot"></span>
      <span class="uv-box-base"></span>${rows}
      <span class="uv-carton-lip uv-box-front">${boxLabel(size)}</span>
      <span class="uv-carton-hinge">
        <span class="uv-carton-top"></span>
        <span class="uv-carton-face"><span class="uv-carton-tab"></span></span>
      </span>
      <span class="uv-shrink">
        <span class="uv-film-front"></span><span class="uv-film-back"></span>
        <span class="uv-film-left"></span><span class="uv-film-right"></span>
        <span class="uv-film-top"></span><span class="uv-film-bottom"></span>
        <span class="uv-peel-tab"></span>
      </span>`;
  }
  function quantityPicker(label,quantity,withMax=false){
    return `<div class="uv-quantity uv-pack-qty" role="group" aria-label="${esc(label)}">
      <button type="button" data-less aria-label="Decrease quantity">−</button>
      <input data-quantity type="text" inputmode="numeric" autocomplete="off" aria-label="${esc(label)} quantity" value="${quantity}">
      <button type="button" data-add aria-label="Increase quantity">+</button>
      ${withMax?'<button type="button" data-max>Max</button>':""}
    </div>`;
  }
  // Max can be lower than the limit, as for packs the wallet can't pay for.
  function bindQuantity(host,limit,render,most=()=>limit){
    const input=host.querySelector("[data-quantity]");
    if(!input){render(1);return ()=>render(1);}
    const less=host.querySelector("[data-less]"),add=host.querySelector("[data-add]"),max=host.querySelector("[data-max]");
    function update(){
      const n=bundleCount(input.value),valid=n>0 && n<=limit;
      less.disabled=n<=1;
      add.disabled=n>=limit;
      if(max)max.disabled=n===most();
      input.setAttribute("aria-invalid",String(!valid));
      render(valid?n:0);
    }
    const step=offset=>{input.value=String(Math.max(1,Math.min(limit,bundleCount(input.value)+offset)));update();};
    less.onclick=()=>step(-1);
    add.onclick=()=>step(1);
    if(max)max.onclick=()=>{input.value=String(most());update();};
    input.oninput=update;
    input.onkeydown=e=>{
      if(e.key!=="ArrowUp" && e.key!=="ArrowDown")return;
      e.preventDefault();step(e.key==="ArrowUp"?1:-1);
    };
    update();
    return update;
  }
  function mostPacks(product,stock){
    const {exalted=0,divine=0}=stock.funds,rate=currencyRates().divine/SCALE || 0,own=stock.funds[product.unit]??0;
    const has=own+(product.unit==="exalted"?Math.max(0,divine)*rate:product.unit==="divine" && rate?Math.max(0,exalted)/rate:0);
    let n=Math.max(1,Math.min(MAX_ORDER,Math.floor(has/(product.price*SCALE))+1));
    while(n>1 && !(paymentFor(product,stock,n)?.needed===0))n--;
    return n;
  }
  function quantityControl(product,quantity){
    if(product===booster)return '<div class="uv-unit-price"><span>'+packPrice(product)+'</span><b class="uv-weekly" title="Resets Monday at midnight, local time">1 per week</b></div>';
    return `<div class="uv-unit-price">
      <span data-unit-cost>${packPrice(product)} each</span>
      ${quantityPicker(product.name,quantity,true)}
    </div>`;
  }
  function packCaption(p){
    if(p===booster)return p.size+" packs"+boxOffer();
    if(p===cowPack)return `11 cards · ${p.vampire}% Vampire foil`;
    if(p===mirrorPack)return "1 currency + 4 foils";
    if(p===currencyPack)return "11 draws · 2 boosted";
    if(p.foilSlot)return "Best of 3 · 2 foils";
    return (p.bestSlots?p.bestSlots.length+" boosted":(p.items+1)+" cards")+" · "+chanceText((p.holo+p.special)/100)+" foil";
  }
  function packDescription(p){
    if(p===booster)return boxMix+'<span data-box-offer></span>. Resets Monday at midnight.';
    if(p===cowPack)return `1 currency + 10 items. One ${p.vampire}% roll per pack for a Vampire Foil on the final item (4.5× base value). Otherwise, Standard Pack rates.`;
    if(p===mirrorPack)return "1 currency + 4 Holofoil or better. Each item starts at "+p.minDiv+" Div before foil bonuses, and none comes twice.";
    if(p===currencyPack)return "11 currency cards. The last 2 draws each keep the higher-value currency from two rolls.";
    if(p.foilSlot)return "1 currency + 10 items. Each item takes the best of three rolls. The last two are guaranteed foils. Only the last can be Special.";
    if(p.bestSlots)return "1 currency + 10 items. The first 7 items each get the better of two rolls. The last item has a "+chanceText((p.holo+p.special)/100)+" foil chance.";
    return packCaption(p)+". Turn the pack over for odds.";
  }
  function bindOrder(host,product,render){
    const unit=host.querySelector("[data-unit-cost]"),caption=host.querySelector("[data-pack-caption]");
    const savings=host.querySelector("[data-box-offer]");
    return bindQuantity(host,MAX_ORDER,n=>{
      if(n)shop.quantities.set(product.id,n);
      if(product.dailyPrice){
        const first=!snapshot.standardBought,regular=amountText(product.unit,product.price);
        if(caption){
          const deal=n>1?product.dailyPrice+" + "+(n-1)+" × "+regular:"First today · "+amountText(product.unit,product.dailyPrice);
          caption.textContent=first?deal:packCaption(product);
        }
        unit.innerHTML=first?"First today "+packPrice(product)+" · Then "+regular+" each":
          packPrice(product)+" each · "+amountText(product.unit,product.dailyPrice)+" deal "+(snapshot.bountyDay===undefined?"needs internet":"resets at midnight");
      }
      if(savings)savings.textContent=boxOffer();
      const bill=n?paymentFor(product,snapshot,n):null;
      const note=!n?"Enter 1–"+MAX_ORDER+" whole packs.":
        packUnavailable(product,snapshot) || (!bill?"Balance unavailable.":!bill.needed?"":
        amountText(bill.unit,bill.needed/SCALE,"needed")+" more needed.");
      render(bill,note);
    },()=>mostPacks(product,snapshot));
  }
  function shopWallet(receive){
    const restore={mode:shop.mode,quantities:shop.quantities,direct:shop.direct,review:shop.confirm?.id,
      product:shop.confirm?.fromPreview || offers.find(p=>p.id===shop.product?.id)};
    restore.receive=receive || offers.find(p=>p.id===(restore.review || restore.product?.id))?.unit;
    closeShop();
    openWallet(restore);
  }
  // Said before buying, so nobody wonders where the other currency went.
  const swapWords=bill=>bill.debits?"Pays with "+Object.entries(orderCredits(bill)).filter(([,n])=>n<0).map(([u,n])=>amountText(u,-n/SCALE,"needed")).join(" + ")+"."+(orderCredits(bill).exalted>0?" You get "+amountText("exalted",orderCredits(bill).exalted/SCALE,"balance")+" back.":""):"";
  function orderHint(el,bill,note){
    note ||= bill?swapWords(bill):"";
    el.hidden=!note;
    el.textContent=note;
    if(bill?.unit!=="exalted" || !bill.needed)return;
    const link=document.createElement("button");
    link.type="button";
    link.className="uv-get-exalts";
    link.textContent="Need "+amountText(bill.unit,bill.needed/SCALE,"needed")+" · Exchange";
    link.onclick=()=>shopWallet(bill.unit);
    el.replaceChildren(link);
  }
  // The receipt is already in the collection. Only an explicit Open action
  // may leave the shop or the previous pack's results for an opening.
  function finishPackOrder(product,quantity){
    const repeat=shop.direct;
    if(repeat)closeShop();
    else{
      shop.confirm=null;
      shop.quantities.delete(product.id);
    }
    refresh(true);
    paintPackCount();
    const label=quantity===1?product.name:quantity+" "+product.name+"s";
    const message=label+" added to your pack & box stash.";
    if(repeat){
      showToast(message);
      find("more")?.focus({preventScroll:true});
    }else{
      shopNote(message);
      find("stock").querySelector('[data-inspect-pack="'+product.id+'"]')?.focus({preventScroll:true});
    }
  }
  function inspectProduct(p,quantity=shop?.quantities.get(p?.id)||1){
    if(!shop || shop.confirm || shop.mode!=="buymode" || !p)return;
    clearProduct();
    const host=find("product"),box=p===booster;
    const products=offers,index=products.indexOf(p);
    if(index<0)return paintShop();
    shop.product={id:p.id};
    find("stock").hidden=find("shoptools").hidden=find("daily").hidden=true;
    host.dataset.pack=p.id;
    host.hidden=false;
    host.innerHTML=`
      <div class="uv-product-stage">
        <div class="uv-ripper" data-v-productwrap tabindex="0" role="button" aria-pressed="false" aria-label="Turn ${p.name}. Drag or use the arrow keys.">
          <span class="uv-wrap-turn">${box?cartonArt(p.size):packFace(false)+packFace(true)}</span>
        </div>
      </div>
      <div class="uv-product-info">
        <button type="button" class="uv-back" data-v-productback>Back to packs</button>
        <button type="button" class="uv-button" data-v-productrates>Drop rates</button>
        <h4>${p.name}</h4>
        ${quantityControl(p,quantity)}
        <p>${packDescription(p)}</p>
        ${box?'<button type="button" class="uv-button" data-v-lookinside>Inspect inside</button>':""}
        ${p===cowPack?'<button type="button" class="uv-button" data-v-cowopen>Preview Vampire foils</button>':""}
        <button type="button" class="uv-button uv-open" data-v-productbuy></button>
        <small data-v-orderhint role="status"></small>
        <div class="uv-browse-packs">
          <button class="uv-button" type="button" data-v-productprev aria-label="Previous product">‹</button>
          <span>${index+1} / ${products.length}</span>
          <button class="uv-button" type="button" data-v-productnext aria-label="Next product">›</button>
        </div>
      </div>`;
    const wrap=find("productwrap");
    if(!box)describeWrapper(wrap,p);
    const film=box?null:fitWrapper(wrap,{phase:"sealed",product:p});
    shop.product.film=film;
    turnWrapper(wrap,film);
    if(box){
      poseCarton(wrap,0);
      previewLid(wrap,find("lookinside"));
    }
    const buy=find("productbuy");
    shop.product.update=bindOrder(host,p,(bill,note)=>{
      buy.disabled=!!note;
      buy.innerHTML=bill?"Buy · "+orderTotal(bill):p===booster && snapshot.boxReset>realNow()?"Sold out":"Buy";
      orderHint(find("orderhint"),bill,note);
      buy.onclick=()=>reviewShop(p.id,bill?.quantity);
    });
    find("productback").onclick=backShop;
    find("productrates").onclick=openDropRates;
    if(p===cowPack)find("cowopen").onclick=()=>{
      // Release the inspect canvas before the foil preview takes it over.
      backShop();
      previewCow();
    };
    find("productprev").onclick=()=>inspectProduct(products[(index+products.length-1)%products.length]);
    find("productnext").onclick=()=>inspectProduct(products[(index+1)%products.length]);
    find("shopinner").scrollTop=0;
    shopNote("Drag to turn it over. Press Esc to return to packs.");
    wrap.focus({preventScroll:true});
  }
  function paintWheel(prize){
    const disc=find("spindisc"),button=find("spinbutton"),status=find("spinstatus");
    const selected=wheelPrizes.find(p=>p.id===prize?.type);
    const stop=wheelSlices[prize?.slice];
    disc.style.transform="rotate("+(stop?-stop.angle:-27)+"deg)";
    for(const row of find("prizeodds").children)row.classList.toggle("uv-won",row.dataset.prize===selected?.id);
    const offline=cardDay()===undefined;
    status.textContent=selected?selected.name+" won · Sent to your stash":offline?"Connect to the internet for your daily spin.":"One free spin per day. Every spin wins a sealed pack.";
    status.title="Daily spins reset at local midnight.";
    button.disabled=!!prize || offline;
    button.textContent=prize?"Spin used today":offline?"Needs internet":"Spin for free";
    find("wheeltoggle").textContent=prize?"Daily spin ✓":offline?"Daily spin":"Daily spin · Free";
    find("wheeltoggle").classList.toggle("uv-open",!prize && !offline);
  }
  // The disc follows this curve, so the clicks can be placed ahead of time.
  const wheelTime=3400,wheelCurve=[.14,.56,.09,1],wheelPeg=9;
  // When each peg passes the pointer, in seconds, with the speed from 0 to 1.
  // Pegs too close together to hear apart become an even rattle at the start.
  function wheelTicks(from,to){
    const at=(a,b,s)=>3*a*s*(1-s)**2+3*b*s*s*(1-s)+s**3;
    const [x1,y1,x2,y2]=wheelCurve,ticks=[];
    let peg=Math.floor(from/wheelPeg),passed=0,last=-1;
    for(let i=1;i<=3000;i++){
      const s=i/3000,next=Math.floor((from+(to-from)*at(y1,y2,s))/wheelPeg);
      if(next===peg)continue;
      peg=next;
      const time=at(x1,x2,s)*wheelTime/1000,gap=time-passed;
      passed=time;
      if(time-last<.036)continue;
      last=last>=0 && gap<.036?last+.036:time;
      ticks.push({at:last,speed:Math.min(1,.036/Math.max(.036,gap))});
    }
    return ticks;
  }
  function clickWheel(from,to){
    const ticks=wheelTicks(from,to);
    for(const {at,speed} of ticks)effects.play("tick",{delay:at,group:"wheel",
      gain:.55+.45*(1-speed),rate:.9+.16*speed+.08*Math.random()});
    if(effectsOff())return;
    // The pointer is knocked aside by every peg and springs back between them.
    const frames=[{rotate:"0deg",offset:0}];
    for(const [i,{at,speed}] of ticks.entries()){
      const offset=at*1000/wheelTime,next=ticks[i+1]?ticks[i+1].at*1000/wheelTime:1;
      frames.push({rotate:(-9-9*speed).toFixed(1)+"deg",offset},{rotate:"0deg",offset:Math.min(next,offset+.045)*.98+offset*.02});
    }
    frames.push({rotate:"0deg",offset:1});
    for(const pseudoElement of ["::before","::after"])
      find("wheel").animate(frames,{duration:wheelTime,pseudoElement});
  }
  function spinDaily(){
    const button=find("spinbutton");
    if(shop?.mode!=="buymode" || shop.confirm || shop.product || shop.spinning || button.disabled)return;
    let prize;
    try {prize=claimSpin();}
    catch {return shopNote("Couldn’t save the prize. Your free spin is still available.");}
    if(!prize)return paintWheel(dailyPrize());
    button.disabled=true;
    button.textContent="Spinning…";
    find("spinstatus").textContent="Picking your pack…";
    const disc=find("spindisc"),end=360*5-wheelSlices[prize.slice].angle,still=instantTurns();
    const start=parseFloat(disc.style.transform.slice(7)) || 0;
    const animation=disc.animate([{transform:disc.style.transform},{transform:"rotate("+end+"deg)"}],
      {duration:still?0:wheelTime,easing:"cubic-bezier("+wheelCurve+")"});
    shop.spinning=animation;
    if(!still)clickWheel(start,end);
    // The prize is already saved. Count it only once the wheel has stopped,
    // or when the spin is cut short, so the stash doesn't give it away.
    animation.oncancel=()=>{
      effects.hush("wheel");
      refresh(true);paintPackCount();
    };
    animation.onfinish=()=>{
      if(shop?.spinning!==animation)return;
      shop.spinning=null;
      if(shop.mode==="buymode" && !shop.confirm && !shop.product){
        effects.play(prize.type===mirrorPack.id?"jackpot":"land");
        if(!effectsOff())for(const node of [find("wheel"),find("prizeodds").querySelector('[data-prize="'+prize.type+'"]')])
          node.animate([{scale:1,filter:"brightness(1)"},{scale:1.045,filter:"brightness(1.5)",offset:.22},{scale:.995,offset:.6},{scale:1,filter:"brightness(1)"}],
            {duration:520,easing:"ease-out"});
      }
      refresh(true);
      paintPackCount();
    };
  }
  function toggleWheel(show){
    // Only small windows switch between the shelf and the wheel.
    shop.wheel=show;
    find("front").toggleAttribute("data-wheel",show);
    find("shopinner").scrollTop=0;
    find(show?"spinbutton":"wheeltoggle").focus({preventScroll:true});
  }

  function bountyClock(){
    if(snapshot.bountyDay===undefined)return find("bountytime").textContent="";
    const midnight=new Date(snapshot.bountyDay).setHours(24,0,0,0);
    find("bountytime").textContent="Resets in "+hoursLabel(Math.max(1,Math.ceil((midnight-realNow())/60000)));
  }
  function rerollButton(board,slot,item,paid){
    const bill=paid?undefined:rerollBill(board,slot,snapshot.funds);
    if(!bill)return board.rule===2?'<span class="uv-reroll" aria-hidden="true"></span>':"";
    const change=bill.swap?swapWords({unit:"exalted",cost:bill.cost,debits:{exalted:bill.cost-bill.needed,[bill.swap.from]:bill.swap.debit},change:bill.swap.change}):"";
    return '<button type="button" class="uv-tool uv-reroll" data-reroll="'+slot+'" data-cost="'+bill.cost+'"'+(bill.ok?"":" disabled")+
      ' title="'+esc(bill.ok?"Ask for another card. "+(change || "The price doubles each time and resets at midnight."):"You need "+amountText("exalted",bill.needed/SCALE,"needed")+" more.")+
      '" aria-label="Reroll '+esc(item.name)+' for '+amountText("exalted",bill.cost/SCALE)+'">Reroll · '+money("exalted",bill.cost/SCALE)+'</button>';
  }
  let rerolledAt=0;
  function paintBounties(){
    if(snapshot.bountyDay!==cardDay())return refresh(true);
    bountyClock();
    const list=find("wanted"),book=readBinder(snapshot.counts);
    shopNote();
    if(snapshot.bountyDay===undefined){
      find("bountycount").textContent="";
      find("wanted").textContent="Connect to the internet to see today’s bounties.";
      return;
    }
    let board;
    try {board=dailyBounties(snapshot,book);}
    catch {
      find("bountycount").textContent="";
      list.textContent="Couldn’t save today’s requests. Reopen the board to try again.";
      return;
    }
    shop.waitingForPrices=!cardCacheReady();
    if(!board){
      find("bountycount").textContent="";
      list.textContent="Waiting for card prices. Bounties will appear after the price check.";
      return;
    }
    const claimed=snapshot.claimedBounties;
    let won=false;
    try{won=finishBounties(board,claimed);}catch(error){console.warn("Bounty prize:",error.message);}
    if(won){refresh(true);shopNote("All five bounties done! A Divine Pack is in your stash.");return;}
    find("bountyprize").hidden=board.rule!==2;
    find("bountyprize").dataset.won=rewardClaimed(bountyPrize(board.day))===true;
    find("bountyprize").lastElementChild.textContent=rewardClaimed(bountyPrize(board.day))?"Divine Pack won":"Finish all five: free Divine Pack";
    find("bountycount").textContent=board.ids.filter(id=>claimed.has(id)).length+" / "+board.ids.length+" claimed";
    list.innerHTML=board.ids.map((id,i)=>{
      const item=pool.get(id),paid=claimed.get(id);
      const reward=paid||bountyReward(id,offerFor(item,0));
      const {owned,loose}=bountyCopies(snapshot,book,id);
      const ready=!paid && loose>0 && reward;
      const note=paid?"Paid to wallet":!reward?"Awaiting price":loose?loose+" in stash"+(owned===1?" · Last copy":""):
        owned?"In binder":snapshot.counts.has(id)?"Foil only":"Not owned";
      const action=paid?"✓ Claimed":!reward?"Unavailable":loose?"Turn in":owned?"Stash it first":"Need Standard copy";
      return `<article aria-label="${esc(item.name)}" class="${paid?"uv-paid":ready?"uv-ready":""}">
        <div class="uv-wanted-card">${card(item,0,false,"")}${wantedBadge(item)}</div>
        <strong>${reward?money(reward.unit,reward.ticks/SCALE,"exact"):"—"}</strong>
        <span>${note}</span>
        <button type="button" class="uv-button ${ready?"uv-open":""}" data-wanted="${i}"
          aria-label="${action} · ${esc(item.name)}" ${ready?"":"disabled"}>${action}</button>
        ${rerollButton(board,i,item,paid)}
      </article>`;
    }).join("");
    list.querySelectorAll("[data-wanted]:enabled").forEach(button=>{
      button.onclick=()=>reviewShop(undefined,1,board.ids[button.dataset.wanted]);
    });
    list.querySelectorAll("[data-reroll]").forEach(button=>{
      button.onclick=()=>{
        // The next price is twice this one, so a double click must not pay it.
        if(performance.now()-rerolledAt<700)return;
        const {reroll,cost}=button.dataset;let done=false;
        try{done=rerollBounty(Number(reroll),Number(cost));}
        catch(error){return shopNote(saveWarning(error)+" Nothing was paid.");}
        rerolledAt=performance.now();
        refresh(true);
        shopNote(done?"Paid "+amountText("exalted",Number(cost)/SCALE)+". The next reroll of this one costs twice as much today.":"Prices or your balance changed. Nothing was paid.");
        find("wanted").querySelector('[data-reroll="'+reroll+'"]')?.focus({preventScroll:true});
      };
    });
    shopNote("Each request pays once per day. Binder cards and foils stay in your collection.");
  }
  function paintShop() {
    if(shop.swapping)return paintExchange();
    const {mode,confirm}=shop;
    const selling=mode==="sellmode",bounties=mode==="bountymode";
    if(!shop.product && find("shop").open)find("shopinner").scrollTop=0;
    find("bank").innerHTML=money("exalted",snapshot.funds.exalted/SCALE,"balance")+find("wallet").innerHTML;
    find("shopwallet").hidden=selling;
    if(shop.product)return shop.product.update();
    for(const id of shopModes)find(id).setAttribute("aria-pressed",String(mode===id));
    find("bounties").hidden=!bounties || !!confirm;
    find("shopnav").hidden=!!confirm;
    find("sell").hidden=!selling || !!confirm;
    find("shoptools").hidden=find("stock").hidden=find("daily").hidden=selling || bounties || !!confirm;
    find("front").toggleAttribute("data-wheel",!!shop.wheel);
    find("reviewshop").hidden=!confirm;
    if (confirm) return;
    if (bounties) return paintBounties();
    if (selling) return paintSales();
    find("stock").innerHTML=`<div class="uv-offers">${offers.map(p=>{
        const n=snapshot.queue.get(p.id)?.count||0;
        return `<article data-pack="${p.id}">
          ${productArt(p,true)}
          <h4>${p.name}</h4>
          <strong data-pack-caption>${packCaption(p)}</strong>
          ${quantityControl(p,shop.quantities.get(p.id)||1)}
          <button type="button" class="uv-button uv-open" data-buy="${p.id}"></button>
          <div class="uv-pack-options">${n?`<button type="button" class="uv-tool uv-unseal" data-ownedpack="${p.id}">${p===booster?boxAction(snapshot.queue.get(p.id).carton):"Open sealed"} · ${n} ›</button>`:""}
          <small data-cost-note role="status"></small></div>
        </article>`;
      }).join("")}</div>`;
    for(const p of offers){
      const tile=find("stock").querySelector('article[data-pack="'+p.id+'"]');
      const buy=tile.querySelector("[data-buy]"),hint=tile.querySelector("[data-cost-note]");
      bindOrder(tile,p,(bill,note)=>{
        buy.disabled=!!note;
        const total=bill?orderTotal(bill):"",size=bill?amountText(bill.unit,bill.cost/SCALE).length:0;
        buy.innerHTML=bill?(size>9 && p!==cowPack?"Buy ":"Buy · ")+total:p===booster && snapshot.boxReset>realNow()?"Sold out":"Buy";
        // Totals in the thousands need smaller type beside the amount buttons,
        // and orders of hundreds of packs smaller still.
        buy.toggleAttribute("data-long",buy.textContent.trim().length>13 || size>9);
        buy.toggleAttribute("data-huge",size>9);
        orderHint(hint,bill,note);
      });
    }
    printProducts(find("stock"));
    if(!shop.spinning)paintWheel(dailyPrize());
    shopNote();
  }
  function paintSales() {
    const book=readBinder(snapshot.counts);
    shop.rows=Array.from(book.prints).filter(([,row])=>row.item!==doubleResin).map(([key,{item,rank}])=>{
      const owned=snapshot.counts.get(item.id),count=owned.byFinish[rank].length;
      return {key,item,rank,count,hasFoil:hasUpgrade(owned),slot:book.positions.get(key),filed:book.locations.get(key)?.length||0,locked:book.locked.has(key),...offerFor(item,rank)};
    }).sort((a,b)=>b.amount-a.amount || a.item.name.localeCompare(b.item.name));
    const byKey=new Map(shop.rows.map(row=>[row.key,row]));
    for(const [key,n] of shop.cart) {
      const row=byKey.get(key);
      if(!row || row.unavailable || n>saleLimit(row,find("salegroup").value))shop.cart.delete(key);
    }
    renderSales();
  }
  // Leave filed copies alone unless the user includes binder cards.
  function saleLimit({count,filed,rank,hasFoil,locked},group) {
    if(group==="stash")return count-filed;
    if(group==="binder")return locked?0:filed;
    // Only an upgrade covers Standard. Keep every foil finish and all filed copies.
    if(group==="spare")return count-Math.max(rank===0 && hasFoil?0:1,filed);
    return locked?count-filed:count;
  }
  function saleLocation(row) {
    return row.slot===undefined?"Card stash":row.filed>1?row.filed+" in binder":"Slot "+pocketNumber(row.slot);
  }
  function saleBid(row) {
    return (row.unavailable || payout(row.credit))+(row.source===row.unavailable?"":"<small>"+row.source+"</small>");
  }
  // Only create thumbnail images near the viewport. Filtering and keyboard
  // navigation still work on every row, even before its picture is loaded.
  function observeRows(list,fill) {
    const observer=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        if(!isIntersecting || target.parentElement!==list)continue;
        observer.unobserve(target);
        fill(target);
        target.removeAttribute("data-deferred");
      }
    },{root:list,rootMargin:"280px 0px"});
    for(const node of list.querySelectorAll("[data-deferred]"))observer.observe(node);
    return observer;
  }
  function renderSales() {
    const list=find("salelist"),group=find("salegroup").value;
    if(list.childElementCount)list.scrollTop=0;
    // Keep names, checkboxes and quantities available for keyboard navigation
    // and batch operations. Decode art and build prices as rows approach view.
    shop.saleObserver?.disconnect();
    shop.saleObserver=null;
    const lazy=shop.rows.length>40 && typeof IntersectionObserver!=="undefined";
    let shown=0;
    list.innerHTML=shop.rows.map((row,i)=>{
      const {rank,item,slot}=row;
      const limit=saleLimit(row,group);
      if(!limit ||
          !(group==="all" || group==="stash" || group==="spare" || (group==="currency" && item.bonus) ||
            group===(mirrorFoil(item)?"mirror":String(rank)) || (group==="binder" && slot!==undefined)))return "";
      const later=lazy && ++shown>16;
      return `<div class="uv-sell-row" data-quantity="0" ${later?"data-deferred":""} data-sale="${i}" data-print="${finishes[faceRank(item,rank)].id}">
        <label class="uv-batch-pick">
          <input type="checkbox" data-wholerow ${row.unavailable?"disabled":""} aria-label="Select all ${limit} ${esc(item.name)} ${faceName(item,rank)} in this filter">
          ${spareEntry(row,later)}
        </label>
        <div class="uv-lot">${limit} ${group==="stash"?"in stash":group==="spare"?"spare":group==="binder"?"filed":"owned"}<small>${saleLocation(row)}</small></div>
        <div class="uv-bid">${later?"":saleBid(row)}</div>
        <div class="uv-quantity">
          <button type="button" data-adjust="-1" disabled aria-label="Remove one ${esc(item.name)} from sale">−</button>
          <output>0</output>
          <button type="button" data-adjust="1" ${row.unavailable?"disabled":""} aria-label="Add one ${esc(item.name)} to sale">+</button>
        </div>
      </div>`;
    }).join("") + `<div class="uv-nosales" hidden>${shop.rows.length?"No cards match that filter.":"Open an earned pack to collect cards you can sell."}</div>`;
    updateSale();
    filterSales();
    if(lazy && shown>16){
      shop.saleObserver=observeRows(list,target=>{
        const row=shop.rows[target.dataset.sale];
        target.querySelector(".uv-mini").innerHTML=artwork(row.item);
        target.querySelector(".uv-bid").innerHTML=saleBid(row);
      });
    }
  }
  // Preserve the loaded artwork and quantities while typing. Batch selection
  // still acts on the complete result, including rows outside the viewport.
  function filterSales() {
    const query=find("salequery").value.toLowerCase().trim(),group=find("salegroup").value;
    const list=find("salelist");
    let spare=0,available=0,matched=false;
    shop.visible=[];
    for(const node of list.querySelectorAll("[data-sale]")){
      const row=shop.rows[node.dataset.sale];
      const match=!query || matchesLabel(row.item,query);
      if(node.hidden===match)node.hidden=!match;
      if(!match)continue;
      matched=true;
      if(row.unavailable)continue;
      if(group!=="binder")spare+=saleLimit(row,"spare");
      available+=saleLimit(row,group);
      shop.visible.push(row);
    }
    list.querySelector(".uv-nosales").hidden=matched;
    find("spareonly").disabled=!spare;
    const all=find("selectsale");
    all.textContent="Select all"+(available?" · "+available:"");
    all.disabled=!available;
  }
  function updateSale(changed) {
    const group=find("salegroup").value;
    const credits=wallet();let qty=0,last=0,tooLarge=false;
    for(const row of shop.rows) {
      const n=shop.cart.get(row.key)||0;
      if(!n)continue;
      if(!addCredit(credits,row.credit,n))tooLarge=true;
      qty+=n;
      if(n===row.count)last++;
    }
    for(const node of changed?[changed]:find("salelist").querySelectorAll("[data-sale]")) {
      const row=shop.rows[node.dataset.sale];
      const n=shop.cart.get(row.key)||0;
      if(node.dataset.quantity===String(n))continue;
      node.dataset.quantity=n;
      node.classList.toggle("uv-picked",n>0);
      node.classList.toggle("uv-final",n===row.count);
      const check=node.querySelector("[data-wholerow]"),limit=saleLimit(row,group);
      check.checked=n===limit;
      check.indeterminate=n>0 && n<limit;
      node.querySelector("output").value=n;
      node.querySelector('[data-adjust="-1"]').disabled=n===0;
      node.querySelector('[data-adjust="1"]').disabled=!!row.unavailable || n>=limit;
      node.querySelector(".uv-lot small").textContent=n===row.count?"Last "+faceName(row.item,row.rank):saleLocation(row);
    }
    if(units.some(u=>!Number.isSafeInteger(snapshot.funds[u]+credits[u])))tooLarge=true;
    const types=units.filter(u=>credits[u]).length;
    const estimate=types>3?"Payout in "+types+" currencies":"+"+payout(credits);
    find("estimate").innerHTML=tooLarge?"Select fewer cards":qty?qty+(qty===1?" card":" cards")+" · "+estimate:"Choose cards to sell";
    find("clearsale").disabled=!qty;
    find("checksale").disabled=!qty || tooLarge;
    shopNote(last?"Last copy of "+last+(last===1?" finish":" finishes")+" selected. Review before selling.":
      group==="stash"?"Cards in binder pockets stay in your binder.":"Select spares keeps filed cards and one of each foil. Only non-Vampire foils cover Standard.");
  }
  function walletChanges(credits,style="balance"){
    return walletOrder.map(u=>{
      const delta=credits[u];
      if(!delta)return "";
      return "<span>"+money(u,snapshot.funds[u]/SCALE,style)+" → "+money(u,(snapshot.funds[u]+delta)/SCALE,style,false)+"</span>";
    }).join("");
  }
  function reviewShop(id,quantity=shop?.quantities.get(id)||1,wanted) {
    if(!shop || shop.confirm || (shop.mode==="bountymode")!==!!wanted)return;
    const product=offers.find(p=>p.id===id);
    if(id && !product)return;
    const group=find("salegroup").value;
    const pull=shop.direct && view?.mode==="earned" && view.index===view.original ?
      packRun?.focus && unsoldPull(packRun,Number(packRun.focus.dataset.pick)) : undefined;
    const scope=pull ? "stash" : shop.direct && view && binder.slots.get(view?.slot)===shop.cart.keys().next().value ? view.slot :
      group==="binder"?"binder":group==="stash" || group==="spare"?"stash":"all";
    const quote=product?null:wanted?quoteBounty(wanted,snapshot):quoteSale(shop.cart,snapshot,scope,pull);
    if(wanted && !quote){
      refresh(true);
      return shopNote("The request, price or stash changed. Check today’s board again.");
    }
    if (!product && !quote) return;
    const fromPreview=shop.product?product:null;
    if(fromPreview)clearProduct();
    shop.confirm={id,quote,fromPreview};
    const warning=quote?.last,style=wanted?"exact":undefined;
    const mixedSale=quote && units.filter(u=>quote.credits[u]).length>3;
    const recap=product?
      `<div class="uv-checkpack" data-pack="${id}">
        ${productArt(product)}
        <div>${product===booster?`<span class="uv-label">${booster.size} sealed packs</span><h4>Booster Box</h4>
        <strong>${boxMix}<span data-box-offer></span></strong><p>Resets Monday at midnight.</p>`:
        `<span class="uv-label">Sealed pack · ${product.items+1} cards</span><h4>${product.name}</h4>`}
        ${quantityControl(product,quantity)}
        <div data-v-funding role="status"></div></div>
      </div>` :
      `<h4>${wanted?"Turn in "+esc(quote.lines[0].item.name):"Sell "+quote.quantity+(quote.quantity===1?" card":" cards")}${mixedSale?"":" for "+payout(quote.credits,1,style)}</h4>
        ${warning?`<p class="uv-lastwarn">${wanted?"This will remove your last Standard copy and its sleeve.":"Selling the last copy removes that finish from your collection, including any binder placement and sleeve."} Unlocked sleeve designs stay yours.</p>`:""}
        ${quote.lines.some(line=>line.unfile.length)?'<p class="uv-lastwarn">This sale removes '+quote.lines.reduce((n,line)=>n+line.unfile.length,0)+' from the binder. Review the marked slots.</p>':""}
        <div class="uv-sale-list">${quote.lines.map(line=>`<div class="uv-review-row ${line.final?"uv-final":""}">
          ${spareEntry(line)}
          <div>${line.final?"Last "+faceName(line.item,line.rank):line.unfile.length?"Binder":"Spare"}${line.unfile.length?" · "+(line.unfile.length===1?"Slot ":"Slots ")+line.unfile.map(pocketNumber).join(", "):""}
          <small>${esc(line.source)}${line.n>1?" · "+line.n+" copies":""}${line.final && line.sleeve!=="bare"?" · "+sleeveLabel(line.key):""}</small></div>
          <b>+${payout(line.credit,line.n,style)}</b>
        </div>`).join("")}</div>`;
    find("reviewshop").innerHTML=recap+`<div class="uv-receipt">SSE wallet <b data-v-afterorder>${product?"":walletChanges(quote.credits,style)}</b></div>
      <div class="uv-confirm-buttons">
        <button class="uv-button" type="button" data-v-backshop>Cancel</button>
        <button class="uv-button uv-open" type="button" data-v-commitshop>
          ${product?"Buy for "+packPrice(product):wanted?(warning?"Turn in last copy":"Confirm turn-in"):warning?(warning===1?"Sell including last copy":"Sell including "+warning+" last copies"):"Confirm sale"}</button>
      </div>`;
    paintShop();
    if(product){
      const review=find("reviewshop");
      printProducts(review);
      shop.confirm.update=bindOrder(review,product,(bill,note)=>{
        shop.confirm.payment=bill;
        const buy=find("commitshop");
        buy.disabled=!!note;
        buy.innerHTML=bill?"Buy for "+orderTotal(bill):"Buy";
        find("afterorder").innerHTML=note?"Unchanged":walletChanges(orderCredits(bill));
        const count=bill?.quantity*(product.size||1);
        find("funding").innerHTML=note?`<p class="uv-lastwarn">${esc(note)}</p>`:
          `<p>${count} sealed pack${count===1?"":"s"} · ${orderTotal(bill)}</p>${bill.debits?"<p>"+esc(swapWords(bill))+"</p>":""}`;
        shopNote(note?"Check the quantity and your wallet balance.":"Added to your pack & box stash after purchase.");
      });
    }else shopNote(wanted?"Bounties pay "+bountyMultiplier+"× the shop price. Turn-ins are final.":"Sales are final. The shop will recheck the offer before saving.");
    find("backshop").onclick=backShop;
    find("commitshop").onclick=commitShop;
    if(!find("shop").open)find("shop").showModal();
    find("backshop").focus({preventScroll:true});
  }
  function commitShop() {
    if (!shop?.confirm || find("commitshop").disabled)return;
    const {id,quote,payment}=shop.confirm;
    let ok;
    try { ok=id ? buyPack(id,payment) : sellCards(quote); }
    catch (error) {
      find("shopnote").textContent=saveWarning(error)+" Your cards and balance are unchanged.";
      return;
    }
    if(!ok) {
      if(id && shop.direct){
        closeShop();refresh(true);
        showToast("Your balance or rates changed. Review your order again.");
        return;
      }
      shop.confirm=null;shop.direct=false;
      if(view)leaveItem();
      refresh(true);
      shopNote("Prices or ownership changed. Please review the updated offer.");
      return;
    }
    if(id)return finishPackOrder(offers.find(p=>p.id===id),payment.quantity);
    const direct=shop.direct;
    if(!quote.bounty)shop.cart.clear();
    shop.confirm=null;
    if(direct){closeShop();leaveItem();}
    refresh(true);
    paintPackCount();
    if(quote.bounty){
      const {item,unit,credit}=quote.lines[0];
      shopNote("Bounty claimed · "+item.name+" · "+amountText(unit,credit[unit]/SCALE,"exact")+" added to your wallet."+
        (state.poe2Cards.bounties.rule===2 && state.poe2Cards.bounties.ids.every(id=>snapshot.claimedBounties.has(id))?" All five done: a Divine Pack is in your stash!":""));
      find("bountymode").focus({preventScroll:true});
      return;
    }
    const types=units.filter(u=>quote.credits[u]).length;
    const message="Sold "+quote.quantity+(quote.quantity===1?" card":" cards")+(types>3?" · Paid in "+types+" currencies":" for "+fundsText(quote.credits))+".";
    if(direct)showToast(message);
    else {shopNote(message);find("buymode").focus({preventScroll:true});}
  }
  const shopModes=["buymode","bountymode","sellmode"];
  // Use one print palette for the frame, gems, lettering and shader. The
  // catalogue faction on the original item still drives its other finishes.
  const bloodmoonInk=holoInk("bloodmoon","#f43132","#300414","#ffe6ad",holoInks.get("vaal").header);

  function bloodmoonSky(){
    const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
    const fill=(color)=>'<rect width="300" height="230" fill="'+color+'"/>';
    const fog=(id,bright,dark)=>'<radialGradient id="'+id+'"><stop stop-color="'+bright+'"/><stop offset="1" stop-color="'+dark+'" stop-opacity="0"/></radialGradient>';
    const sky=(id,colors)=>'<linearGradient id="'+id+'" x2="0" y2="1">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
    const tr=(x,y,z,s,turn=0)=>'<g transform="translate('+x+' '+y+') rotate('+turn+') scale('+z+')">'+s+'</g>';

    const defs=sky("window",["#fff4ae","#ff9430","#f71c0f"])+sky('twilight',['#170319','#840a2d','#ff4525','#3f0414'])+
      sky('port',['#ff6439','#d01b33','#630820'])+fog('haze','#ffb033','#f02406');
    const tower=(x,y,k,flag=false)=>tr(x,y,k,`
      <path fill="#130917" d="M-14 157V51L-18 46L-13 43L-11 35L-8 39L-2 11L0 -7L2 11L8 39L11 35L13 43L18 46L14 51V157Z"/>
      <path fill="#391022" d="M-13 154V51L0 55V154ZM-11 43L0 2V38Z"/>
      <path stroke="#b34d43" stroke-width=".9" fill="none" d="M-14 154V51L-18 46L0 49L16 46M-10 41L0 0M-12 57L0 60L13 57M-13 85L0 88L13 85"/>
      <path stroke="#110410" stroke-width="1.3" d="M0 -14V15M-4 -7H4"/>
      ${flag?'<path d="M0 -11Q-9 -16 -15 -12T-32 -12L-20 -5L-24 -1Q-12 -9 0 -4" fill="#68071b" stroke="#ec583f" stroke-width=".8"/>':""}
      ${many(3,j=>tr(-8+j*8,63+j%2*3,.94,`
        <path d="M-3 17V4L0 -2L3 4V17Z" fill="#070611"/>
        <path d="M-1.45 16V4L0 1L1.45 4V16Z" fill="url(#window)"/>
        <path stroke="#571327" stroke-width="1" d="M-2 8H2"/>`))}
      <path fill="#08050f" d="M-6 155V102L0 92L6 102V155Z"/>
      <path fill="url(#window)" d="M-3 130V104L0 98L3 104V130Z"/>
      <path stroke="#2d0b1a" d="M0 100V130M-4 109H4"/>
      <path fill="#07050f" d="M-16 152V94L-13 83L-10 94V152ZM10 152V94L13 83L16 94V152Z"/>
      <path fill="none" stroke="#e87656" stroke-width=".85" d="M-16 145V94L-13 83M10 145V94L13 83"/>
    `);
    const viaduct=many(10,i=>tr(10+i*32,145,1,`
      <path d="M-16 65V-9H16V65H12V25Q12 14 0 6Q-12 14 -12 25V65Z" fill="#0b0610"/>
      <path d="M-12 44V25Q-12 14 0 6Q12 14 12 25V44M-16 -7H16" stroke="#903138" stroke-width=".9" fill="none"/>
      <path d="M-16 -9H16" stroke="#100611" stroke-width="6" stroke-dasharray="4 3"/>`));
    const keep=fill('url(#twilight)')+
      '<circle cx="68" cy="72" r="93" fill="url(#haze)"/><circle cx="68" cy="72" r="52" fill="url(#port)" stroke="#ffbf64" stroke-width="1.5"/><circle cx="68" cy="72" r="55" fill="none" stroke="#ff8867" stroke-width=".7"/>'+
      many(8,i=>'<path d="M-15 '+(20+i*13)+'q51 -8 165 -1q-46 0 -110 4Z" fill="#3d03183a"/>')+
      '<path fill="#4b1226" d="M0 116L37 127L61 105L80 123L98 102L147 160L182 114L203 128L242 91L300 65V230H0Z"/>'+
      '<g opacity=".64">'+many(13,i=>tower(i*27,106-Math.sin(i*1.55)*24,.47))+'</g>'+
      tower(7,70,.67)+tower(36,80,.77,true)+tower(55,98,.63)+tower(79,121,.46)+
      tower(223,98,.77)+tower(238,72,.85)+tower(262,27,1.28,true)+tower(283,56,1)+tower(298,82,.64)+
      '<path d="M0 144L28 133L66 150L115 176L184 162L222 136L286 128L300 124V240H0Z" fill="#75122a"/>'+
      viaduct+tower(12,116,.6)+tower(57,121,.46)+tower(237,117,.59)+tower(287,110,.75)+
      '<path d="M0 164Q68 185 116 213Q208 196 300 155V231H0Z" fill="#110815"/><path d="M0 203Q84 159 222 221L300 186V233H0Z" fill="#070714"/>';
    // Keep the reflective ink separate so a level print shows only the sky.
    const ruby=sky("blood",["#24000b","#9d001b","#41000a","#d80525","#53000c"]);
    const drips=[[14,118,4],[24,60,2],[32,76,2.3],[127,56,2],[187,45,3],
      [204,69,1.6],[247,74,2],[272,106,3.3],[280,57,1.8],[288,150,3]];
    const blood=drips.map(([x,y,r])=>`<g transform="translate(${x} 0)">
      <path d="M${-r*2.8} 0 Q${-r*.24} 20 ${-r*.31} ${y-12}
        C${-r*.37} ${y-5} ${-r*2} ${y+2} 0 ${y+3}
        C${r*2} ${y+2} ${r*.4} ${y-4} ${r*.25} ${y-12}
        Q${r*.26} 15 ${r*2.8} 0Z" fill="url(#blood)" stroke="#28000a" stroke-width=".6"/>
      <path d="M0 0L${-r*.45} ${y-6} M${-r*.42} ${y-3}l.25 3" fill="none" stroke="#ff7965" stroke-width=".7"/>
    </g>`).join("");
    const layer=(inks,paths)=>{
      const img=new Image();
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="690" viewBox="0 0 300 230"><defs>'+inks+'</defs>'+paths+'</svg>');
      return img;
    };
    return {background:layer(defs,keep),dripMask:layer(ruby,blood)};
  }

  // The ink stays fixed on the print. Only narrow parts of it reflect at a
  // given angle, with a second, fainter pass moving against the first.
  function bloodmoonReflection(dripMask){
    const layer=document.createElement("canvas");
    layer.width=900;layer.height=690;
    const c=layer.getContext("2d");
    let lastX,lastY;
    return (g,x,y)=>{
      if(!dripMask.complete || !dripMask.naturalWidth)return;
      const tilt=clamp01((Math.hypot(x,y)-.025)/.74);
      if(!tilt)return;
      if(x!==lastX || y!==lastY){
        lastX=x;lastY=y;
        // Same two angular components as the normal Holofoil reflection.
        const orbit=.57*x-.52*y, travel=.33*x-.61*y;
        c.clearRect(0,0,900,690);
        function pass(angle,offset,period,opacity){
          const dx=Math.cos(angle),dy=Math.sin(angle);
          const start=offset-Math.floor(offset)-3;
          const gradient=c.createLinearGradient(dx*start*period,dy*start*period,
            dx*(start+7)*period,dy*(start+7)*period);
          for(let i=0;i<7;i++){
            for(const [stop,color] of [[.15,"#70001b00"],[.29,"#a704273b"],[.41,"#f33249a0"],
              [.5,"#ff6964cd"],[.59,"#f33249a0"],[.71,"#a704273b"],[.85,"#70001b00"]]){
              gradient.addColorStop((i+stop)/7,color);
            }
          }
          c.globalAlpha=opacity;
          c.fillStyle=gradient;c.fillRect(0,0,900,690);
        }
        pass(-.58,-orbit,530,.85);
        pass(.46,.82*orbit+.42*travel,368,.47);
        c.globalAlpha=1;
        c.globalCompositeOperation="destination-in";
        c.drawImage(dripMask,0,0);
        c.globalCompositeOperation="source-over";
      }
      g.save();
      g.globalCompositeOperation="screen";
      g.globalAlpha=tilt*tilt*(3-2*tilt);
      g.drawImage(layer,0,0);
      g.restore();
    };
  }

  // Stagger the wingbeats with glides and bank each silhouette through its own arc.
  function flyBats(ctx,t) {
    const paths=[
      [68,60,44,11,.77,.54,-.56], [72,43,34,7,-.92,.34,.25],
      [60,79,37,9,.89,.27,3.17], [215,42,38,10,.73,.47,-.2],
      [224,58,28,8,-1.03,.26,2.8]
    ];
    paths.forEach(([cx,cy,rx,ry,speed,size,phase],i)=>{
      const a=t*speed+phase, bank=Math.sin(a);
      const flap=Math.sin(t*(15+i*.84)+i*2.7)*Math.min(1,1.1+Math.sin(a*3.1+i));
      const tip=-10-14*flap, wrist=-8-5*flap;
      ctx.save();
      ctx.translate(cx+rx*bank,cy+ry*Math.sin(2*a+.8)+1.2*flap);
      ctx.rotate(.32*bank+.09*Math.sin(a*3));
      ctx.scale(size*(1-.36*bank*bank),size*(1+.15*Math.cos(a)));
      ctx.fillStyle='#090512';ctx.strokeStyle='#ffac94';ctx.lineWidth=.7;
      ctx.beginPath();
      ctx.moveTo(-3,-3);ctx.lineTo(-3,-10);ctx.lineTo(0,-6);ctx.lineTo(3,-10);ctx.lineTo(3,-3);
      ctx.quadraticCurveTo(14,wrist-5,30,tip);
      ctx.quadraticCurveTo(24,tip+6,22,tip*.45+5);
      ctx.quadraticCurveTo(16,wrist+5,11,wrist*.5+9);
      ctx.quadraticCurveTo(4,1,0,13);
      ctx.quadraticCurveTo(-4,1,-11,wrist*.5+9);
      ctx.quadraticCurveTo(-16,wrist+5,-22,tip*.45+5);
      ctx.quadraticCurveTo(-24,tip+6,-30,tip);
      ctx.quadraticCurveTo(-14,wrist-5,-3,-3);
      ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
    });
  }

  // Use one scratch canvas for real prints. Each draw uploads it immediately,
  // so a binder full of foils doesn't need a sky texture per card.
  let sharedBloodmoon;
  function makeBloodmoon(){
    const {background,dripMask}=bloodmoonSky(), canvas=document.createElement("canvas");
    const reflect=bloodmoonReflection(dripMask);
    canvas.width=900;canvas.height=690;
    const g=canvas.getContext("2d");
    function paint(x,y,elapsed){
      if(!background.complete || !background.naturalWidth)return;
      g.drawImage(background,0,0);
      // A ruby glaze under the bats and item, with a softer wet highlight
      // on the lit side. The separate drip mask still only catches at an angle.
      const offset=420*(.33*x-.61*y);
      const gloss=g.createLinearGradient(-170-offset,0,850-offset,580);
      gloss.addColorStop(0,"#8b001500");
      gloss.addColorStop(.20,"#a8001511");
      gloss.addColorStop(.36,"#e6002137");
      gloss.addColorStop(.46,"#ff4a4941");
      gloss.addColorStop(.51,"#ffae9239");
      gloss.addColorStop(.60,"#ed0a253a");
      gloss.addColorStop(.78,"#a0001913");
      gloss.addColorStop(1,"#74000e00");
      g.save();g.globalCompositeOperation="screen";
      g.fillStyle=gloss;g.fillRect(0,0,canvas.width,canvas.height);g.restore();
      g.save();g.scale(3,3);flyBats(g,elapsed);g.restore();
      reflect(g,x,y);
      return true;
    }
    return {canvas,paint,ready:Promise.all([background.decode(),dripMask.decode()])};
  }

  // The sample reuses a catalogue print without issuing a card or a pack.
  function previewCow(){
    if(activeGame()!=="poe2" || !shop || shop.mode!=="buymode" || !find("shop").open)return;
    const panel=find("cow"), host=find("cowsample"), pack=find("cowpack");
    if(panel.open)return;
    const examples=["The_Flesh_Poppet","Atziris_Splendour"].map(collectible).filter(Boolean);
    if(!examples.length)return;
    const {canvas,paint,ready}=makeBloodmoon(),moon={canvas,x:0,y:0};
    const flip=find("cowflip"),motion=find("cowmotion"),next=find("cownext");
    const events=new AbortController(),options={signal:events.signal};
    let animate=!reduced()&&!lowEffects(),elapsed=0,previous=0,frame=0,current=0;
    let aimX=0,aimY=0,lastTilt=0,batTimer=0;
    function draw(){
      if(!panel.open || cardHidden())return;
      if(!press){
        const target=host.querySelector("canvas");
        if(target){
          if(target.width!==900 || target.height!==690){target.width=900;target.height=690;}
          target.getContext("2d").drawImage(canvas,0,0);
        }
      }else press.draw(host,moon.x,moon.y,false);
    }
    function wake(){
      clearTimeout(batTimer);
      if(!frame && panel.open && !host.hidden && !cardHidden())frame=requestAnimationFrame(tick);
    }
    function tick(now){
      frame=0;
      if(!panel.open || host.hidden || cardHidden())return;
      const turning=moon.x!==aimX || moon.y!==aimY;
      if(turning){
        // Ease even the first frame after idle. A pointer can enter at full tilt.
        const dt=lastTilt?Math.min(32,now-lastTilt):12;
        const step=1-Math.exp(-dt/66);
        moon.x+=(aimX-moon.x)*step;moon.y+=(aimY-moon.y)*step;
        if(Math.hypot(aimX-moon.x,aimY-moon.y)<.001){
          moon.x=aimX;moon.y=aimY;lastTilt=0;
        }else lastTilt=now;
      }
      const beat=animate && now-previous>=32;
      if(beat){
        if(previous)elapsed+=Math.min(.08,(now-previous)/1000);
        previous=now;
      }
      if(beat || turning)paintMoon();
      // A stationary sky needs only the next bat frame. Pointer input can
      // wake immediately, even on displays much faster than the animation.
      if(moon.x!==aimX || moon.y!==aimY)wake();
      else if(animate)batTimer=setTimeout(wake,Math.max(0,previous+28-performance.now()));
    }
    function paintMoon(){
      if(paint(moon.x,moon.y,elapsed))draw();
    }
    function run(){
      clearTimeout(batTimer);
      cancelAnimationFrame(frame);frame=previous=lastTilt=0;
      motion.textContent=animate?"Pause bats":"Animate bats";
      if(!panel.open || host.hidden || cardHidden())return;
      paintMoon();
      if(animate || moon.x!==aimX || moon.y!==aimY)wake();
    }
    function sample(){
      aimX=aimY=moon.x=moon.y=lastTilt=0;
      resetTilt(host.querySelector(".uv-card"));
      const item=examples[current],code="VF"+edition[item.id].mark;
      host.innerHTML=card(item,VAMPIRE,true,"");
      find("cowcaption").textContent="Bloodmoon Keep · "+item.name+" · "+code;
      applyPrints(host);run();
    }
    function reset(){
      aimX=aimY=0;resetTilt(host.querySelector(".uv-card"));
      wake();
    }
    function lean(e){
      if(instantTurns()||lowEffects())return;
      const r=e.currentTarget.getBoundingClientRect();
      aimX=2*(e.clientX-r.left)/r.width-1;aimY=2*(e.clientY-r.top)/r.height-1;
      tilt(host,e);
      wake();
    }
    host.bloodmoon=moon;
    const center=find("cowcenter"),caption=find("cowcaption");
    host.hidden=motion.hidden=next.hidden=caption.hidden=false;
    center.textContent="Center pack";flip.textContent="Show back";
    pack.innerHTML=`<div class="uv-ripper" tabindex="0" role="button" aria-pressed="false" aria-label="Turn CoW pack"
      aria-description="One ${cowPack.vampire}% roll per pack. On a hit, the last card is a Vampire foil. Normal rates for all other draws.">
      <span class="uv-wrap-turn">${packFace(false)+packFace(true)}</span></div>`;
    panel.showModal();
    const wrap=pack.firstElementChild;
    const film=fitWrapper(wrap,{phase:"sealed",product:cowPack});
    turnWrapper(wrap,film,undefined,true);
    const side=new MutationObserver(()=>{flip.textContent=wrap.classList.contains("show-back")?"Show front":"Show back";});
    side.observe(wrap,{attributes:true,attributeFilter:["aria-pressed"]});
    panel.addEventListener("close",()=>{
      side.disconnect();film.dispose();pack.replaceChildren();
      clearTimeout(batTimer);
      cancelAnimationFrame(frame);events.abort();press?.clear(host);
      resetTilt(host.querySelector(".uv-card"));
      pendingPrints?.delete(host);delete host.bloodmoon;host.replaceChildren();
    },{once:true});
    find("cowclose").addEventListener("click",()=>panel.close(),options);
    flip.addEventListener("click",()=>wrap.click(),options);
    center.addEventListener("click",()=>{
      host.hidden=motion.hidden=next.hidden=caption.hidden=!host.hidden;
      center.textContent=host.hidden?"Show foil":"Center pack";run();
    },options);
    host.addEventListener("pointermove",lean,options);
    host.addEventListener("pointerleave",reset,options);
    next.addEventListener("click",()=>{current=(current+1)%examples.length;sample();},options);
    motion.addEventListener("click",()=>{animate=!animate;run();},options);
    onCardVisibility(run,options);
    window.addEventListener("resize",draw,options);
    ready.then(()=>{if(!events.signal.aborted)paintMoon();}).catch(()=>{});
    sample();
  }

  function openDropRates(){
    if(shop?.product)rateProduct=offers.find(p=>p.id===shop.product.id);
    closeShop();
    showRates(true);
  }
  function wireShop() {
    find("odds").onclick=openDropRates;
    find("shopopen").onclick=()=>openShop();
    bindOrbTray();
    find("sellprint").onclick=()=>{if(view?.sellCount && view.item!==doubleResin)openShop({key:printKey(view.item.id,view.index),quantity:view.sellCount});};
    find("checkunid").onclick=checkPriceManually;
    find("shop").oncancel=e=>{e.preventDefault();backShop();};
    find("shopclose").onclick=closeShop;
    for(const id of shopModes)find(id).onclick=()=>{
      clearProduct();
      shop.spinning?.cancel();
      shop.spinning=null;
      shop.wheel=false;
      shop.mode=id;
      paintShop();
    };
    find("wheeltoggle").onclick=()=>toggleWheel(true);
    find("wheelback").onclick=()=>toggleWheel(false);
    find("spinbutton").onclick=spinDaily;
    find("walletopen").onclick=()=>openWallet();
    find("shopwallet").onclick=()=>shopWallet();
    find("shopreturn").onclick=backShop;
    find("walletclose").onclick=backShop;
    find("walletpanel").oncancel=e=>{e.preventDefault();backShop();};
    // A click on the backdrop closes the dropped-down Wallet, like the table mat.
    find("walletpanel").addEventListener("click",e=>{
      const panel=find("walletpanel");
      if(e.target!==panel || !panel.classList.contains("uv-anchored") || !shop?.swapping)return;
      const box=panel.getBoundingClientRect();
      if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)closeShop();
    });
    for (const host of [find("stock"),find("reviewshop"),find("packchoices")]) {
      host.onpointermove=e=>{
        const product=e.target.closest("[data-pack]");
        if (!product || instantTurns())return;
        const r=product.getBoundingClientRect();
        const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
        product.style.setProperty("--reflection",x*100+"%");
        product.style.setProperty("--rx",(4-8*y)+"deg");
        product.style.setProperty("--ry",(16*x-8)+"deg");
      };
    }
    find("stock").onclick=e=>{
      const button=e.target.closest("button");
      if(!button || button.disabled)return;
      if(button.dataset.inspectPack)inspectProduct(offers.find(p=>p.id===button.dataset.inspectPack));
      else if(button.dataset.ownedpack){closeShop();unseal(button.dataset.ownedpack);}
      else if(button.dataset.buy)reviewShop(button.dataset.buy);
    };
    find("salequery").oninput=()=>{find("salelist").scrollTop=0;filterSales();};
    find("salegroup").onchange=()=>{shop.cart.clear();renderSales();};
    find("salelist").onclick=e=>{
      const node=e.target.closest("[data-sale]");
      if(!node)return;
      const adjust=e.target.closest("[data-adjust]");
      // The label forwards its click to the checkbox. Handle that click once.
      if(adjust?.disabled || (e.target.closest("label") && !e.target.matches("[data-wholerow]")))return;
      const row=shop.rows[node.dataset.sale],limit=saleLimit(row,find("salegroup").value);
      if(row.unavailable)return;
      const before=shop.cart.get(row.key)||0;
      const n=adjust?before+Number(adjust.dataset.adjust):before===limit?0:limit;
      if(n>0 && n<=limit)shop.cart.set(row.key,n);
      else shop.cart.delete(row.key);
      updateSale(node);
    };
    function selectBatch(spares) {
      shop.cart.clear();
      const group=find("salegroup").value;
      for(const row of shop.visible){
        const n=spares?saleLimit(row,"spare"):saleLimit(row,group);
        if(n>0)shop.cart.set(row.key,n);
      }
      updateSale();
    }
    find("spareonly").onclick=()=>selectBatch(true);
    find("selectsale").onclick=()=>selectBatch(false);
    find("clearsale").onclick=()=>{shop.cart.clear();updateSale();};
    find("checksale").onclick=()=>reviewShop();
  }

  let exchange;
  function spareEntry(row,deferArt=false) {
    return `<span class="uv-mini">${deferArt?"":artwork(row.item)}</span>
      <span class="uv-ident"><b>${esc(row.item.name)}</b><small>${faceName(row.item,row.rank)}</small></span>`;
  }
  function tradeEntry(row,deferArt=false){
    const credit=row.credit ?? tradeCredit(row.item,row.rank);
    return spareEntry(row,deferArt)+'<span class="uv-trade-value">'+(credit?cardAmount(credit):"Unpriced")+'</span>';
  }
  function openExchange({search="",sort="high",scrollTop=0}={}) {
    if (opening || view || exchange || shop || activeGame()!=="poe2") return;
    hideHint();surface?.clear();press?.release();
    find("lookup").value=search;
    find("sort").value=sort;
    listSpares();
    find("trade").showModal();
    find("spares").scrollTop=scrollTop;
    find("lookup").focus({preventScroll:true});
  }
  function leaveExchange() {
    if (!exchange) return;
    exchange.observer?.disconnect();
    exchange=null;
    find("trade").close();
    find("spares").replaceChildren();
    find("picks").replaceChildren();
    if(dialog.isConnected){
      press?.wake();
      find("shopopen").focus({preventScroll:true});
    }
  }
  function spareRows(counts,locations,order) {
    const rows=[];
    for(const item of pool.values()){
      counts.get(item.id)?.byFinish.forEach((copies,rank)=>{
        const keep=locations.get(printKey(item.id,rank))?.length||1;
        if(copies.length>keep)rows.push({item,rank,copies:copies.slice(keep),credit:tradeCredit(item,rank)});
      });
    }
    // Compare a single copy in the same units as the trade, including its finish.
    // Equal values retain catalogue order. Missing quotes always go last.
    return rows.sort((a,b)=>{
      if(!a.credit || !b.credit)return Number(!a.credit)-Number(!b.credit);
      return order==="low"?a.credit-b.credit:b.credit-a.credit;
    });
  }
  function listSpares(resort=false) {
    const rows=spareRows(snapshot.counts,binder.locations,find("sort").value);
    const prior=exchange?.picks || [];
    const picks=[];
    for(const box of prior){
      if(rows.some(row=>row.copies.includes(box)))picks.push(box);
    }
    const review=resort && exchange?.review && picks.length===TRADE_SIZE;
    exchange?.observer?.disconnect();
    exchange={rows,picks,review};
    const available=rows.reduce((n,row)=>n+row.copies.length,0);
    find("available").textContent=available+(available===1?" spare":" spares");
    const list=find("spares"),lazy=rows.length>40 && typeof IntersectionObserver!=="undefined";
    list.innerHTML=rows.map((row,i)=>`
      <button type="button" class="uv-copy" data-print="${finishes[row.rank].id}" data-uv-add="${i}" ${lazy && i>=16?"data-deferred":""}>
        ${tradeEntry(row,lazy && i>=16)}<span class="uv-left"></span><span aria-hidden="true">+</span>
      </button>`).join("");
    if(lazy)exchange.observer=observeRows(list,target=>{
      target.querySelector(".uv-mini").innerHTML=artwork(rows[target.dataset.uvAdd].item);
    });
    filterSpares();
    updateTrade();
    if(prior.length!==exchange.picks.length)find("warning").textContent="Your collection changed. Check the remaining cards.";
  }
  // Searching only changes which stacks are visible. It doesn't change
  // the five inputs, so keep the selected cards and their odds in place.
  function filterSpares(){
    const {rows}=exchange;
    const query=find("lookup").value.trim().toLowerCase();
    let matches=0;
    for(const btn of find("spares").children){
      const row=rows[btn.dataset.uvAdd];
      const visible=!query || matchesLabel(row.item,query);
      if(btn.hidden===visible)btn.hidden=!visible;
      if(visible)matches++;
    }
    find("empty").hidden=matches>0;
    find("empty").textContent=rows.length ? "No matching spares." : "No spare cards yet. A second copy of the same item and finish will appear here.";
  }
  function updateTrade() {
    const {rows,picks,review}=exchange;
    const full=picks.length===TRADE_SIZE;
    const foilCount=picks.filter(box=>box.foil===true).length;
    for(const btn of find("spares").children){
      const row=rows[btn.dataset.uvAdd];
      const left=row.copies.length-picks.filter(box=>row.copies.includes(box)).length;
      if(row.left!==left){
        row.left=left;
        btn.querySelector(".uv-left").textContent=left+" left";
      }
      if(btn.disabled!==(full || !left))btn.disabled=full || !left;
    }
    find("picks").innerHTML=Array.from({length:TRADE_SIZE},(_,i)=>{
      const box=picks[i];
      if(!box)return `<span class="uv-socket" aria-hidden="true">${["I","II","III","IV","V"][i]}</span>`;
      const rank=savedFinish(box),item=pool.get(cardId(box.item));
      return `<button type="button" data-print="${finishes[rank].id}" class="uv-copy" data-uv-remove="${i}" ${review?"disabled":""}
        aria-label="Remove ${esc(label(item))} · ${faceName(item,rank)}">${tradeEntry({item,rank})}<span aria-hidden="true">${review?"✓":"×"}</span></button>`;
    }).join("");
    find("selected").textContent=review ? "Confirm these five" : "Selected · "+picks.length+" / "+TRADE_SIZE;
    find("reset").disabled=review || !picks.length;
    find("autoadd").disabled=review || full || !rows.length;
    const odds=exchange.odds=tradeTable(picks);
    const priced=market.exaltedPerDivine>0 && (market.priced || market.traded);
    find("tradevalue").innerHTML=priced?"Trade value "+cardAmount(odds.ticks):"One random unique";
    const rates=find("tradeodds");
    rates.hidden=!priced;
    rates.innerHTML=priced?tradeThresholds.map((min,i)=>
      `<span>${min}+ Div <b>${esc(chanceText(odds.chances[i]))}</b></span>`).join(""):"";
    const hint=!priced?"No market prices available. Normal item odds apply.":
      odds.unpriced?"Unpriced cards give no boost.":
      "Higher trade value improves the odds of an expensive item.";
    const waiting=!cardCacheReady();
    find("warning").textContent=waiting?"The first price check must finish before you can trade.":review ?
      "Spend all five cards"+(foilCount?", including "+foilCount+(foilCount===1?" foil":" foils"):"")+"? The reward can be a duplicate or worth less." :
      "Trade five spares for one item. "+hint;
    find("review").hidden=review;
    find("review").disabled=waiting || !full;
    find("verify").hidden=!review;
  }
  // Spend the least valuable duplicates first: Standards before foils, and
  // unpriced cards only when nothing else is left. Rows never hold the last
  // copy of a print or a card in the binder.
  function autoPicks(rows,picks){
    const chosen=[...picks];
    const order=[...rows].sort((a,b)=>Number(!a.credit)-Number(!b.credit) ||
      Number(a.rank>0)-Number(b.rank>0) || a.credit-b.credit);
    for(const row of order)for(const box of row.copies){
      if(chosen.length>=TRADE_SIZE)return chosen;
      if(!chosen.includes(box))chosen.push(box);
    }
    return chosen;
  }
  function autoAdd(){
    if(!exchange || exchange.review || exchange.picks.length>=TRADE_SIZE)return;
    const before=exchange.picks.length;
    const visible=[...find("spares").children].filter(node=>!node.hidden).map(node=>exchange.rows[node.dataset.uvAdd]);
    exchange.picks=autoPicks(visible,exchange.picks);
    updateTrade();
    const n=exchange.picks.length;
    for(let i=before;i<n;i++)effects.play("place",{delay:(i-before)*.055,rate:.9+.04*i+.08*Math.random()});
    if(!effectsOff())[...find("picks").children].slice(before,n).forEach((node,i)=>node.animate(
      [{opacity:0,transform:"translateX(-22px) scale(.97)"},{opacity:1,transform:"none"}],
      {duration:190,delay:i*55,easing:"cubic-bezier(.2,.8,.3,1.15)",fill:"backwards"}));
    if(n===TRADE_SIZE)find("review").focus({preventScroll:true});
    else find("warning").textContent=n===before?"No more matching duplicates to add.":
      "Added every matching duplicate. You need "+(TRADE_SIZE-n)+" more.";
  }
  function reviewTrade(review) {
    if (!exchange || exchange.picks.length!==TRADE_SIZE || !cardCacheReady()) return;
    exchange.review=review;
    updateTrade();
    find(review?"edit":"review").focus({preventScroll:true});
  }
  function confirmTrade() {
    if (!exchange?.review || !dialog.isConnected || view || opening || ui.view!=="cards" || activeGame()!=="poe2")return;
    let result;
    const inputs=exchange.picks;
    try { result=tradeCopies(inputs,exchange.odds); }
    catch {
      reviewTrade(false);
      find("warning").textContent="Couldn’t save the trade. Your five cards are still here.";
      return;
    }
    if (!result) {
      refresh(true);
      find("warning").textContent="Prices or cards changed. Review the updated odds.";
      return;
    }
    const tradeList={search:find("lookup").value,sort:find("sort").value,scrollTop:find("spares").scrollTop};
    leaveExchange();
    refresh(true);
    inspect(pool.get(result.item),result.foil,"trade",result.finish,undefined,inputs);
    view.tradeList=tradeList;
  }

  // Only the location and sleeve of a print are saved here. The receipt
  // inventory remains the authority for ownership, trades and kill undo.
  const PER_SPREAD = 8;
  const printKey = (id,rank) => id + "/" + finishes[rank].id;
  // Read old keys without rewriting receipts or promoting old finishes.
  // Sleeves belong to a print. When old colours collide use the first
  // sleeved copy and its matching fit until the player changes it.
  const currentPrint=key=>typeof key==="string"?key.replace(/^Voices_[234]_sockets\//,"Voices/"):key;
  function savedPrint(key){
    if(key?.startsWith("Voices/") && !state.poe2Cards?.sleeves?.[key]){
      for(const id of oldVoices){
        const alias=id+key.slice("Voices".length);
        if(state.poe2Cards?.sleeves?.[alias])return alias;
      }
    }
    return key;
  }
  function printSettings(field){
    const values=state.poe2Cards?.[field] || {}, next={...values};
    for(const key of Object.keys(values)){
      const print=currentPrint(key);
      if(print===key)continue;
      delete next[key];
      if(savedPrint(print)===key)next[print]=values[key];
    }
    return next;
  }
  const earned = sleeve => !sleeve.code && sleeve.minutes * 60000 <= cardRuntime();
  // Old saves predate claims. Keep any worn design available even after
  // its last card is sold or unsleeved. Clear is the free starting sleeve.
  const sleeveClaims = () => Array.isArray(state.poe2Cards?.claimedSleeves) ?
    state.poe2Cards.claimedSleeves : [...new Set(Object.values(state.poe2Cards?.sleeves || {}))];
  const unlocked = sleeve => sleeve.code ? sleeveClaims().includes(sleeve.id) :
    earned(sleeve) && (!sleeve.minutes || sleeveClaims().includes(sleeve.id));
  function claimSleeve(id){
    if(activeGame()!=="poe2")return false;
    const design=CARD_SLEEVES.find(s=>s.id===id);
    if(!design || !earned(design) || unlocked(design))return false;
    return saveBinder({claimedSleeves:[...sleeveClaims(),id]});
  }
  const bare={id:"bare",name:"Unsleeved"};
  // Existing saves store the earned colour by print. Layer the fit over that
  // mapping so an older collection needs no migration or new unlocks.
  const sleeveShapes={perfect:"Perfect Fit",penny:"Penny Sleeve",loader:"Top Loader"};
  const validFit=fit=>typeof fit==="string" && (Object.hasOwn(sleeveShapes,fit) || fit==="perfect-loader" || fit==="penny-loader");
  const innerFit=fit=>fit.split("-")[0];
  function sleeveFitFor(key){
    const fit=state.poe2Cards?.sleeveFits?.[savedPrint(key)];
    return validFit(fit)?fit:"penny";
  }
  // Legacy two-layer fits have a clear outer wall. Only a coloured outer
  // needs an extra entry. Single Top Loaders still use the original fields.
  function loaderFor(key,fit=sleeveFitFor(key)){
    if(!fit.endsWith("-loader"))return "";
    const id=state.poe2Cards?.sleeveLoaders?.[savedPrint(key)];
    return id && CARD_SLEEVES.some(s=>s.id===id && unlocked(s))?id:"clear";
  }
  function sleeveFor(key){
    const id=state.poe2Cards?.sleeves?.[savedPrint(key)];
    return CARD_SLEEVES.find(s=>s.id===id && unlocked(s)) || bare;
  }
  function sleeveLabel(key){
    const sleeve=sleeveFor(key);
    if(sleeve===bare)return bare.name;
    const fit=sleeveFitFor(key),outer=loaderFor(key,fit);
    const label=sleeve.name+" "+sleeveShapes[innerFit(fit)];
    return outer?label+" + "+CARD_SLEEVES.find(s=>s.id===outer).name+" Top Loader":label;
  }
  function planSleeve(key,id,fit){
    const current=sleeveFor(key),worn=sleeveFitFor(key),outer=loaderFor(key,worn);
    if(id==="bare")return outer?{id:current.id,fit:innerFit(worn)}:{id,fit:worn};
    if(current!==bare){
      if(fit==="loader" && worn!=="loader")return {id:current.id,fit:innerFit(worn)+"-loader",loader:id};
      if(fit!=="loader" && (outer || worn==="loader"))return {id,fit:fit+"-loader",loader:outer || current.id};
    }
    return {id,fit};
  }
  const slotLimit = () => Math.ceil((issueSize * finishes.length + currencies.size) / PER_SPREAD) * PER_SPREAD;
  function ownedPrints(counts) {
    const prints = new Map();
    for (const [id,count] of counts) {
      for (let rank=finishes.length-1;rank>=0;rank--) {
        if (count.byFinish[rank]?.length) prints.set(printKey(id,rank), {item:collectible(id),rank});
      }
    }
    return prints;
  }
  function readBinder(counts) {
    const prints=ownedPrints(counts),slots=new Map(),positions=new Map(),locations=new Map();
    let spares=0;
    for(const [index,stored] of Object.entries(state.poe2Cards?.slots || {})){
      const key=currentPrint(stored);
      const slot=Number(index),row=prints.get(key);
      if(!Number.isInteger(slot) || String(slot)!==index || slot<0 || slot>=slotLimit() || !row)continue;
      const filed=locations.get(key)||[];
      if(filed.length>=counts.get(row.item.id).byFinish[row.rank].length)continue;
      slots.set(slot,key);
      if(!filed.length)positions.set(key,slot);
      filed.push(slot);
      locations.set(key,filed);
    }
    for(const [key,{item,rank}] of prints){
      if(!item.bonus)spares+=counts.get(item.id).byFinish[rank].length-(locations.get(key)?.length||1);
    }
    // A lock keeps every filed copy of that print in its pocket. It means
    // nothing for cards that aren't in the binder.
    const list=state.poe2Cards?.lockedCards;
    const locked=new Set((Array.isArray(list)?list:[]).map(currentPrint).filter(key=>locations.has(key)));
    return {prints,slots,positions,locations,spares,locked};
  }
  // How many copies of a print may still be sold, traded in or corrupted.
  const freeCopies=(book,key,count)=>book.locked.has(key)?count-book.locations.get(key).length:count;
  function lockCard(key,on){
    if(activeGame()!=="poe2")return false;
    const {locations,locked}=readBinder(inventory(collectionReceipts()).counts);
    if(!locations.has(key))return false;
    if(on)locked.add(key);else locked.delete(key);
    return saveBinder({lockedCards:[...locked]});
  }
  const lockedBadge=key=>binder.locked.has(key)?'<span class="uv-card-lock" title="Locked in your binder" aria-hidden="true">'+holdIcon(true)+'</span>':"";
  // Locks from a pocket's right click or from the inspected card.
  function toggleLock(key){
    const row=binder.prints.get(key),on=!binder.locked.has(key);
    if(!row)return;
    try { if(!lockCard(key,on))return refresh(true); }
    catch (error) { saveWarning(error);binderMessage("Couldn’t save the lock. Try again.");return; }
    refresh(true);
    binderMessage(on?row.item.name+" is locked. It stays in your binder.":row.item.name+" is unlocked.");
  }
  function paintLock(key){
    const button=find("lockcard"),filed=!packRun && binder.locations.has(key);
    button.hidden=!filed;
    if(!filed)return;
    const on=binder.locked.has(key);
    button.setAttribute("aria-pressed",String(on));
    button.title=on?"Let this card leave the binder again":"Keep this card in the binder, whatever is sorted, sent to the stash or sold";
    button.innerHTML=holdIcon(on)+(on?" Locked in binder":" Lock in binder");
  }
  const spreadStart=slot=>slot-slot%PER_SPREAD;
  function binderSpreads(slots,matches){
    if(matches)return Array.from({length:Math.max(1,Math.ceil(matches.length/PER_SPREAD))},(_,i)=>i*PER_SPREAD);
    const starts=new Set();
    for(const slot of slots.keys())starts.add(spreadStart(slot));
    return starts.size?[...starts].sort((a,b)=>a-b):[0];
  }
  function stashBinder(expected){
    if(activeGame()!=="poe2" || !expected?.size)return false;
    const {slots,locked}=readBinder(inventory(collectionReceipts()).counts);
    if([...slots.values()].filter(key=>!locked.has(key)).length!==expected.size)return false;
    const saved={...state.poe2Cards.slots};
    for(const [pos,key] of expected){
      if(slots.get(pos)!==key || locked.has(key))return false;
      delete saved[pos];
    }
    return saveBinder({slots:saved});
  }
  function saveBinder(update) {
    const previous=state.poe2Cards;
    if(update.sleeves && !Array.isArray(previous?.claimedSleeves))update.claimedSleeves=sleeveClaims();
    state.poe2Cards={...previous,...update};
    try { save(); }
    catch (error) {
      state.poe2Cards=previous;
      throw error;
    }
    return true;
  }
  // Wishlist: catalogue IDs only. Unknown or retired IDs are ignored on read.
  const wishable=item=>!!item && !item.bonus && item!==doubleResin;
  function wantedIds(){
    const list=state.poe2Cards?.wanted;
    return new Set(Array.isArray(list)?list.filter(id=>typeof id==="string" && wishable(pool.get(id))):[]);
  }
  const isWanted=item=>wishable(item) && wantedIds().has(item.id);
  const wantedBadge=item=>isWanted(item)?'<span class="uv-wanted-star" title="On your wishlist" aria-hidden="true">★</span>':"";
  function toggleWanted(item){
    if(!wishable(item))return;
    const ids=wantedIds();
    if(ids.has(item.id))ids.delete(item.id);
    else ids.add(item.id);
    try { saveBinder({wanted:[...ids]}); }
    catch (error) { saveWarning(error); }
  }
  function paintWanted(){
    const button=find("want"),item=view?.item;
    button.hidden=!wishable(item);
    if(button.hidden)return;
    const on=isWanted(item);
    button.setAttribute("aria-pressed",String(on));
    button.textContent=on?"★ On wishlist":"☆ Add to wishlist";
    // The inspected card carries the same star as binder pockets.
    const stage=find("stage");
    stage?.querySelector(":scope > .uv-wanted-star")?.remove();
    if(on)stage?.insertAdjacentHTML("beforeend",wantedBadge(item));
  }
  function setSleeve(key,id,fit=sleeveFitFor(key),loader="clear") {
    if (activeGame()!=="poe2" || !ownedPrints(inventory(collectionReceipts()).counts).has(key)) return false;
    const sleeves=printSettings("sleeves");
    const sleeveFits=printSettings("sleeveFits"),sleeveLoaders=printSettings("sleeveLoaders");
    delete sleeveLoaders[key];
    if (id==="bare") {
      delete sleeves[key];
      delete sleeveFits[key];
    } else {
      if(!validFit(fit))return false;
      if (!CARD_SLEEVES.some(s=>s.id===id && unlocked(s))) return false;
      if(fit.endsWith("-loader") && loader!=="clear"){
        if(!CARD_SLEEVES.some(s=>s.id===loader && unlocked(s)))return false;
        sleeveLoaders[key]=loader;
      }
      sleeves[key]=id;
      sleeveFits[key]=fit;
    }
    return saveBinder({sleeves,sleeveFits,sleeveLoaders});
  }
  // A pocket drag moves that exact copy. An explicit null origin takes
  // another copy from the stash, leaving identical filed cards in place.
  function changeBinder(slot,key,origin) {
    if(activeGame()!=="poe2" || !Number.isInteger(slot) || slot<0 || slot>=slotLimit())return false;
    const {counts}=inventory(collectionReceipts());
    const {prints,slots,positions,locations,locked}=readBinder(counts);
    const from=origin===undefined?positions.get(key):origin;
    const displaced=slots.get(slot);
    // A locked card may trade places in the binder, but never leave it.
    if(locked.has(displaced) && (key===null || from==null))return false;
    if(key!==null){
      const row=prints.get(key);
      if(!row)return false;
      if(from==null){
        if((locations.get(key)?.length||0)>=counts.get(row.item.id).byFinish[row.rank].length)return false;
      }else if(slots.get(from)!==key)return false;
    }
    if(from!=null && key!==null){
      if(displaced)slots.set(from,displaced);
      else slots.delete(from);
    }
    if (key===null) slots.delete(slot);
    else slots.set(slot,key);
    return saveBinder({slots:Object.fromEntries(slots)});
  }

  const bookIcon='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><path d="M12 6Q7 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15M5 8l4 1m6 0 4-1M5 12l4 1m6 0 4-1"/></svg>';
  const clockTime = ms => {
    const n=Math.ceil(ms/1000);
    return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  };
  const hoursLabel = minutes => minutes>=60 ? Math.floor(minutes/60)+"h"+(minutes%60?" "+minutes%60+"m":"") : minutes+"m";
  const pocketNumber = n => String(n+1).padStart(2,"0");
  let binder, pocket=0, tray="box", dragging=null, rewardsMinute=-1;
  const packPercent = chance => Math.round(chance*1000)/10+"%";
  function updateTime(result) {
    if (!dialog?.isConnected || !snapshot) return;
    if(packRun?.phase==="pouring"){
      // The clocks sit behind the fountain, and any change to the page would
      // make it stutter. Keep new rolls and rewards for when it ends.
      if(result?.rolls || result?.unlocks?.length)
        packRun.missed={...packRun.missed,...result,unlocks:[...packRun.missed?.unlocks || [],...result.unlocks || []]};
      return;
    }
    if(!cardHidden()){
      if(performance.now()>=nextRewardCheck)checkRewards();
      if(rewardFeed && rewardNow(rewardFeed)>=rewardBoundary)paintGiveaways();
    }
    if(snapshot.bountyDay!==cardDay())return refresh(true);
    updatePackLock();
    if(displayedMarket!==market)refresh(false,true);
    if(shop?.mode==="bountymode" && !shop.confirm){
      if(shop.waitingForPrices && cardCacheReady())paintBounties();
      else bountyClock();
    }
    if(view && !view.comparing && !opening && market.gaps.has(view.item))paintInspectPrice();
    if(packRun?.cards?.some(c=>market.gaps.has(collectible(c.item))))paintPullPrices();
    if(snapshot.boxReset && snapshot.boxReset<=realNow()){
      snapshot.boxReset=0;
      if(shop?.mode==="buymode" && !shop.confirm)paintShop();
    }
    const ms=cardRuntime(), left=CARD_INTERVAL - ms % CARD_INTERVAL;
    find("timer").textContent=clockTime(left);
    find("timerbar").value=ms%CARD_INTERVAL;
    if (!result || result.rolls) {
      const misses=cardPackMisses(), chance=CARD_PACK_ODDS[misses];
      find("packchance").textContent=packPercent(chance)+" pack chance";
      find("packstep").textContent=chance===1 ? "Guaranteed this roll" : `Roll ${misses+1} of ${CARD_PACK_ODDS.length}`;
    }
    if (result?.rolls) {
      find("notice").textContent=result.won ? "Pack earned · Added to your sealed packs." : "No pack this roll · Next chance in 10 minutes.";
    }
    if(result?.unlocks?.length || (tray==="rewards" && rewardsMinute!==Math.floor(ms/60000)))paintRewards();
    if(result?.unlocks?.length && view && !find("rack").hidden)paintSleeves();
  }
  // One shared tile for every sleeve. Use the same amulet relief as the promo
  // so its chain and facets catch light even on the transparent plastic.
  function prepareResinFoil(){
    if(!window.SSEResin || !dialog?.style || dialog.style.getPropertyValue("--resin-sheet"))return;
    const tile=`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">
      <defs>
        <filter id="relief" color-interpolation-filters="sRGB">
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .81 .52 .12 .29 0"/>
        </filter>
        <image id="gem" href="${window.SSEResin}" width="160" height="160"/>
        <g id="pair" filter="url(#relief)" transform="rotate(-18)">
          <use href="#gem" x="-154" y="-80"/>
          <use href="#gem" x="-154" y="-80" transform="scale(-1 1)"/>
        </g>
      </defs>
      <use href="#pair" x="110" y="120"/><use href="#pair" x="590" y="120"/>
      <use href="#pair" x="350" y="360"/><use href="#pair" x="-130" y="360"/>
    </svg>`;
    dialog.style.setProperty("--resin-sheet",'url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(tile)+'")');
  }
  function jacket(id,fit="penny",loader="clear"){
    let film="",charms="";
    if(id==="resin" || loader==="resin"){
      prepareResinFoil();
      const src=window.SSEResin || artFor(pool.get("Revered_Resin")).src;
      if(src){
        film='<span class="uv-resin-film"></span>';
        const pair=lower=>["left","right"].map(side=>
          `<img class="uv-resin-${side}${lower?" uv-resin-lower":""}" src="${esc(src)}" alt="" draggable="false" referrerpolicy="no-referrer">`).join("");
        charms='<span class="uv-resin-pair">'+pair(false)+pair(true)+'</span>';
      }
    }
    // The film stays on the selected sleeve. The charms sit on the outermost plastic.
    const layer=(design,shape,detail)=>
      `<span class="uv-jacket" data-sleeve="${design}" data-fit="${shape}" aria-hidden="true"><i></i>${detail}<b></b><em></em></span>`;
    if(fit.endsWith("-loader"))return layer(id,innerFit(fit),id==="resin"?film:"")+
      layer(loader,"loader",(id==="resin"?"":film)+charms);
    return layer(id,fit,film+charms);
  }
  function wearSleeve(host,key) {
    const sleeve=sleeveFor(key);
    if(sleeve===bare)return;
    const fit=sleeveFitFor(key),layers=jacket(sleeve.id,fit,loaderFor(key,fit));
    for(const face of host.querySelectorAll(".uv-card,.uv-verso"))face.insertAdjacentHTML("beforeend",layers);
  }

  let sleeveDrag=null;
  function sleeveHint(){
    if(view?.fit==="loader" && sleeveFor(view.fitKey)!==bare && sleeveFitFor(view.fitKey)!=="loader")
      return "Click or drag a Top Loader over your "+sleeveShapes[innerFit(sleeveFitFor(view.fitKey))]+".";
    return "Click a sleeve or drag it onto the card.";
  }
  function paintSleeves() {
    const key=printKey(view.item.id,view.index),current=sleeveFor(key),fit=sleeveFitFor(key);
    const outer=loaderFor(key,fit);
    if(view.fitKey!==key){
      view.fitKey=key;
      view.fit=outer?"loader":fit;
    }
    for(const tab of find("fits").children){
      tab.setAttribute("aria-pressed",String(tab.dataset.fitChoice===view.fit));
    }
    find("bare").hidden=current!==bare;
    const remove=find("takeoff");
    remove.hidden=current===bare;
    if(!remove.hidden){
      remove.textContent=outer || fit==="loader"?"Remove Top Loader":"Remove sleeve";
      remove.title=outer?"Keep "+current.name+" "+sleeveShapes[innerFit(fit)]:"Remove "+sleeveLabel(key);
    }
    if(!sleeveDrag)find("fithelp").textContent=sleeveHint();
    const rack=find("swatches");
    const selected=view.fit==="loader" && outer ? outer : view.fit===innerFit(fit)?current.id:"";
    CARD_SLEEVES.forEach((s,i)=>{
      const button=rack.children[i], worn=selected===s.id;
      const name=s.name+" "+sleeveShapes[view.fit];
      button.hidden=button.disabled=!unlocked(s);
      const sample=button.querySelector(".uv-sleeve-sample");
      if(sample.dataset.fit!==view.fit){
        sample.dataset.fit=view.fit;
        sample.innerHTML=jacket(s.id,view.fit);
      }
      button.setAttribute("aria-pressed",String(worn));
      button.title=worn?"Wearing "+name:"Click or drag to fit "+name;
      button.setAttribute("aria-label",name);
    });
    rack.classList.toggle("uv-two-rows",rack.querySelectorAll("button:enabled").length>4);
  }
  function changeSleeve(key,design,fit=view?.fit){
    if(!view || view.comparing || printKey(view.item.id,view.index)!==key || shop || opening)return;
    const next=planSleeve(key,design,fit);
    if(sleeveFor(key).id===next.id && sleeveFitFor(key)===next.fit && loaderFor(key)===(next.loader || ""))return;
    try{
      if(!setSleeve(key,next.id,next.fit,next.loader)){
        find("fithelp").textContent="This card or sleeve is unavailable.";
        return;
      }
    }catch{
      find("fithelp").textContent="Couldn’t save. Your sleeve is unchanged. Try again.";
      return;
    }
    if(design==="bare" && next.id!=="bare")view.fit=next.fit;
    refresh(true);
  }
  function releaseSleeve(){
    const g=sleeveDrag;
    if(!g)return;
    sleeveDrag=null;
    dimReflection(g.ghost);
    g.layer?.remove();
    g.button.classList.remove("uv-lifted");
    find("inspect").removeAttribute("data-sleeving");
    find("fithelp").textContent=sleeveHint();
    if(g.button.hasPointerCapture(g.id))g.button.releasePointerCapture(g.id);
    showSolid();
  }
  function bindSleeves(){
    const rack=find("swatches"),panel=find("inspect"),stage=find("stage");
    const currentKey=()=>printKey(view.item.id,view.index);
    find("fits").onclick=e=>{
      const tab=e.target.closest("[data-fit-choice]");
      if(!tab || !view || view.comparing || sleeveDrag || !Object.hasOwn(sleeveShapes,tab.dataset.fitChoice))return;
      view.fit=tab.dataset.fitChoice;
      paintSleeves();
    };
    find("takeoff").onclick=()=>{
      if(!view || sleeveDrag)return;
      const key=currentKey(),old=sleeveFor(key).id;
      changeSleeve(key,"bare");
      if(find("takeoff").hidden)rack.querySelector('[data-design="'+old+'"]')?.focus({preventScroll:true});
    };
    rack.addEventListener("pointerdown",e=>{
      const button=e.target.closest("[data-design]:enabled");
      if(!button || !e.isPrimary || e.button!==0 || !view || view.comparing || sleeveDrag)return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      const key=currentKey();
      sleeveDrag={button,id:e.pointerId,key,current:sleeveFor(key).id,originalFit:sleeveFitFor(key),
        originalLoader:loaderFor(key),fit:view.fit,x:e.clientX,y:e.clientY};
      hideSolid();
    });
    // Lift a transparent sleeve at its final size. Only its position changes.
    // Clip the moving sheet to the inspector so it never creates scrollbars.
    function lift(g){
      hideHint();
      press?.release();
      const layer=g.layer=document.createElement("div");
      layer.className="uv-sleeve-layer";
      layer.setAttribute("aria-hidden","true");
      const ghost=g.ghost=document.createElement("div");
      ghost.className="uv-sleeve-ghost";
      const next=planSleeve(g.key,g.button.dataset.design,g.fit);
      g.carried=jacket(g.button.dataset.design,g.fit);
      g.fitted=next.loader?jacket(next.id,next.fit,next.loader):g.carried;
      ghost.innerHTML=g.carried;
      layer.append(ghost);
      panel.append(layer);
      g.button.classList.add("uv-lifted");
      const r=g.card=stage.getBoundingClientRect();
      const area=g.area=layer.getBoundingClientRect();
      g.scale=layer.offsetWidth/area.width;
      ghost.style.width=r.width*g.scale+"px";
      ghost.style.height=r.height*g.scale+"px";
    }
    // The pointer can land anywhere on the print, plus a little slack at the seam.
    const snap=.52;
    const distanceToCard=(r,e)=>Math.max(Math.abs((e.clientX-r.left)/r.width-.5),Math.abs((e.clientY-r.top)/r.height-.5));
    function move(g,e){
      const r=g.card,dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
      const distance=distanceToCard(r,e);
      const follow=smooth(snap,.78,distance);
      const x=(r.left-g.area.left+dx*follow)*g.scale,y=(r.top-g.area.top+dy*follow)*g.scale;
      g.ghost.style.transform="translate3d("+x+"px,"+y+"px,0)";
      trackReflection(g.ghost,e,g.area);
      const ready=distance<=snap;
      if(g.ready!==ready){
        if(g.fitted!==g.carried && (ready || g.ready))g.ghost.innerHTML=ready?g.fitted:g.carried;
        g.ready=ready;
        panel.dataset.sleeving=ready?"ready":"carry";
        find("fithelp").textContent=ready?"Release to fit the sleeve.":"Drop anywhere on the card.";
      }
    }
    rack.addEventListener("pointermove",e=>{
      const g=sleeveDrag;
      if(!g || g.id!==e.pointerId)return;
      if(!g.ghost){
        if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;
        lift(g);
      }
      move(g,e);
    });
    function release(e){
      const g=sleeveDrag;
      if(!g || g.id!==e.pointerId)return;
      const up=e.type==="pointerup" && !g.button.disabled;
      const tap=up && !g.ghost && Math.hypot(e.clientX-g.x,e.clientY-g.y)<5;
      // A fast flick can reach the card before the first pointermove.
      const drop=up && distanceToCard(g.card || stage.getBoundingClientRect(),e)<=snap;
      releaseSleeve();
      if((tap || drop) && sleeveFor(g.key).id===g.current && sleeveFitFor(g.key)===g.originalFit && loaderFor(g.key)===g.originalLoader)
        changeSleeve(g.key,g.button.dataset.design,g.fit);
    }
    for(const type of ["pointerup","pointercancel","lostpointercapture"])rack.addEventListener(type,release);
    rack.addEventListener("click",e=>{
      // Keyboard and assistive activations have no pointer click count.
      const button=e.target.closest("[data-design]:enabled");
      if(e.detail===0 && button && view && !sleeveDrag)changeSleeve(currentKey(),button.dataset.design);
    });
    panel.addEventListener("scroll",releaseSleeve);
    window.addEventListener("blur",releaseSleeve);
  }

  function binderMessage(text="") {
    find("guide").textContent=text;
  }
  function commitPocket(slot,key,origin,from) {
    if(turn)return;
    const held=binder.slots.get(slot);
    if(binder.locked.has(held) && (key===null || (from===undefined?binder.positions.get(key):from)==null)){
      binderMessage(binder.prints.get(held).item.name+" is locked. Right-click it to unlock.");
      return;
    }
    let ok;
    try { ok=changeBinder(slot,key,from); }
    catch { binderMessage("Couldn’t save. Your binder is unchanged."); return; }
    if (!ok) {
      refresh(true);
      binderMessage("Your collection changed. Choose a card you own.");
      return;
    }
    if(key===null && tray==="box")boxIndex=0;
    if(!binder.filtered)pocket=slot;
    drawBinder();
    if(origin)animateInsert(slot,key,origin,from??undefined);
  }
  // This is a view over physical pockets. Never write its display order
  // to the binder, even when inspecting or selling one of several copies.
  const searchKey=value=>marketKey(value).replaceAll("'","");
  // Price one print, not its stack. Inspect rounds the Exalt quote before
  // applying the finish bonus. Currency cards always pay one of their unit.
  function printValue(item,rank,rates){
    let value;
    if(item.bonus)value=item.art==="divine"?1:rates[item.art]/rates.divine;
    else {
      const offer=offerFor(item,rank);
      value=offer.priced && market.exaltedPerDivine>0 ? offer.amount/market.exaltedPerDivine :
        (cachedTrade(item)?.divine ?? marketRow(item.id)?.divine)*finishBonus[rank];
    }
    return Number.isFinite(value) && value>0 ? value : null;
  }
  function priceOrder(a,b,order){
    if(a===null || b===null)return (a===null)-(b===null);
    return order==="high"?b-a:a-b;
  }
  const printBadge=(value,item)=>value===undefined?"":'<span class="uv-pocket-price">'+
    (item===doubleResin?"67 Ex":value===null?"Unpriced":esc(marketLabel(value,market.exaltedPerDivine)))+'</span>';
  function filteredSlots(book,price,finish,query="") {
    const needle=searchKey(query);
    if(!price && !finish && !needle)return null;
    const rates=price?currencyRates():null,values=new Map(),slots=[];
    for(const [slot,key] of book.slots){
      const {item,rank}=book.prints.get(key);
      if(!matchesFinish(item,rank,finish))continue;
      if(needle && !searchKey([item.name,item.base,item.variant,item.type,listingAliasText(item)].join(" ")).includes(needle))continue;
      if(price && !values.has(key))values.set(key,printValue(item,rank,rates));
      slots.push({slot,value:values.get(key)});
    }
    slots.sort((a,b)=>(price && priceOrder(a.value,b.value,price)) || a.slot-b.slot);
    return slots;
  }
  let savedPocket=null;
  function filterBinder(reset=false){
    if(reset)find("bookprice").value=find("bookfinish").value=find("booksearch").value="";
    if(find("bookprice").value || find("bookfinish").value || searchKey(find("booksearch").value)){
      savedPocket??=pocket;
      pocket=0;
    }else{
      pocket=savedPocket??pocket;
      savedPocket=null;
    }
    drawBinder();
  }
  const leaf=start=>'<div class="uv-leaf'+(start%PER_SPREAD?" uv-right":"")+'">'+Array.from({length:4},(_,i)=>{
      const match=binder.filtered?.[start+i];
      if(binder.filtered && !match)return '<div class="uv-pocket" aria-hidden="true"></div>';
      const pos=match?.slot??(start+i), key=binder.slots.get(pos), row=binder.prints.get(key);
      const n=pocketNumber(pos);
      if (!row) return `<button type="button" class="uv-pocket" data-pocket="${pos}" aria-label="Slot ${n}, empty">
        <small>${n}</small><span class="uv-plus" aria-hidden="true"></span></button>`;
      const {item,rank}=row;
      const tag=printBadge(match?.value,item);
      return `<button type="button" class="uv-pocket uv-slot ${faceRank(item,rank)?"is-foil":"is-owned"}" data-pocket="${pos}" data-uv-id="${esc(item.id)}"
        draggable="false" aria-label="Slot ${n}, ${esc(label(item))}, ${faceName(item,rank)}, ${sleeveLabel(key)}${binder.locked.has(key)?", locked":""}">
        ${card(item,rank)}${tag}${wantedBadge(item)}${lockedBadge(key)}</button>`;
    }).join("")+'</div>';
  // Regular foils share a slot in the checklist. The independent Vampire
  // print contributes a second slot, even when both have the same item ID.
  function foilProgress(counts){
    let owned=0;
    for(const [id,count] of counts){
      if(foilIds.has(id) && (hasUpgrade(count) || mirrorFoil(collectible(id))))owned++;
      if(vampireIds.has(id) && count.byFinish[VAMPIRE]?.length)owned++;
    }
    return {owned,total:foilIds.size+vampireIds.size};
  }
  // Count only real, verified placements. Two finishes of the same unique
  // occupy two pockets and contribute one entry to the binder checklist.
  function binderCollection(book) {
    const counts=new Map();
    let currency=0,foils=0;
    for(const key of book.slots.values()){
      const {item,rank}=book.prints.get(key);
      let entry=counts.get(item.id);
      if(!entry){
        entry={byFinish:[],best:rank};
        counts.set(item.id,entry);
        if(item.bonus)currency++;
      }
      (entry.byFinish[rank]??=[]).push(key);
      entry.best=Math.max(entry.best,rank);
      if(faceRank(item,rank))foils++;
    }
    const {owned:foilCards,total:foilTotal}=foilProgress(counts);
    return {counts,unique:counts.size-currency,currency,foils,foilCards,foilTotal};
  }
  let closedBook=false;
  const inDrawer=()=>tray==="cards" || tray==="index";
  function bookFront() {
    const {counts,foilCards:foils,foilTotal}=binder.collection;
    const extra=foils+" / "+foilTotal+" foils";
    find("total").textContent=counts.size+" / "+catalogue.length;
    find("progress").value=counts.size;
    find("foils").textContent=extra;
    return `<div class="uv-bookface" data-v-bookface hidden>
      <span class="uv-sewn" aria-hidden="true"></span>
      <span class="uv-ridge" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="uv-caps" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <button type="button" data-v-unfold aria-label="Open binder" title="Drag the cover left or click to open">
        <span class="uv-emboss" aria-hidden="true"></span>
      </button>
    </div>`;
  }
  function positionBook(animate=false,scrub=false) {
    const list=find("list"),spread=list.querySelector(".uv-spread"),front=find("bookface");
    find("latch").textContent=closedBook?"Open binder":"Close binder";
    find("latch").setAttribute("aria-expanded",String(!closedBook));
    find("booknav").hidden=closedBook || (animate && !instantTurns());
    list.setAttribute("aria-label",closedBook?"Binder cover":"Binder pages "+(spreadIndex()*2+1)+" and "+(spreadIndex()*2+2));
    spread.inert=closedBook;
    front.inert=!closedBook;
    // The moving cover carries the actual left page. Restore the two grid
    // cells first if the latch is used again before a turn has settled.
    const prior=list.querySelector(".uv-lid");
    bookCover?.close();bookCover=null;
    if(prior){
      for(const node of [prior,spread])for(const a of node.getAnimations())a.cancel();
      spread.firstElementChild.replaceWith(prior.querySelector(".uv-leaf"));
      prior.replaceWith(front);
      spread.classList.remove("uv-half-open");
    }
    if(!animate || instantTurns()){
      spread.hidden=closedBook;front.hidden=!closedBook;
      primePages();
      return;
    }
    front.hidden=spread.hidden=false;
    const size=bookSize(spread),shell=!effectsOff() && window.SSEBook?.ready && bookShell?.size===size+devicePixelRatio?bookShell:null;
    const leftPage=shell && leafPrints.get(leafSign(binder.spreads[spreadIndex()],size));
    const leftAt=leftPage && window.SSEPrint.place(spread.firstElementChild,spread);
    // One hinge drives both faces and the exposed fore-edge. At 90 degrees
    // the edge is still in view even though neither face can be seen.
    const lid=document.createElement("div"),leaf=spread.firstElementChild;
    lid.className="uv-lid";
    lid.inert=true;
    lid.innerHTML='<div class="uv-lining"></div><i class="uv-bound-edge"></i><i class="uv-bound-foot"></i>';
    leaf.replaceWith(document.createElement("div"));
    // Carry the left half of the binding with the real page. The lining uses
    // the same two-page grid as the stationary half, including the metalwork.
    lid.firstElementChild.append(leaf,spread.querySelector(".uv-spine").cloneNode(true));
    spread.classList.add("uv-half-open");
    front.replaceWith(lid);lid.append(front);
    const camera="perspective("+Math.max(2400,spread.offsetWidth*5)+"px) translateZ(calc(var(--thickness) / -2)) ";
    const opts={duration:540,fill:"both",easing:scrub?"linear":"cubic-bezier(.42,.02,.25,1)",direction:closedBook!==scrub?"normal":"reverse"};
    const slide=spread.animate([
      {transform:"translateX(0)",clipPath:"inset(-18% -15% -18% 47.9%)"},
      {transform:"translateX(0)",clipPath:"inset(-18% -15% -18% 47.9%)",offset:.5},
      {transform:"translateX(-25%)",clipPath:"inset(-18% -15% -18% 50%)"}],opts);
    const turnCover=lid.animate([
      {transform:camera+"translateX(50%) rotateY(-180deg)"},
      {transform:camera+"translateX(50%) rotateY(-90deg)",offset:.5},
      {transform:camera+"translateX(0) rotateY(0deg)"}],opts);
    if(leftPage){
      // The left page lies in the opened cover. Join the two prints.
      const {inside,outside}=shell,k=inside.density,half=document.createElement("canvas"),full=inside.base;
      half.width=Math.round((lid.offsetWidth+2*COVER_PAD)*k);half.height=full.height;
      const g=half.getContext("2d"),q=leftPage.pad;
      g.drawImage(full,0,0,(lid.offsetWidth+COVER_PAD)*k,full.height,0,0,(lid.offsetWidth+COVER_PAD)*k,full.height);
      g.beginPath();g.rect(0,0,(lid.offsetWidth+COVER_PAD)*k,full.height);g.clip();
      window.SSEPrint.compose(leftPage,pageLayers([leaf]),g,(COVER_PAD+leftAt.x-q)*k,(COVER_PAD+leftAt.y-q)*k,(leftAt.w+2*q)*k,(leftAt.h+2*q)*k);
      bookCover=window.SSEBook.cover(lid.parentElement,{outside,inside:{base:half,gain:null,foils:[],pad:COVER_PAD,density:k},insideLayers:[],
        left:lid.offsetLeft,top:lid.offsetTop,w:lid.offsetWidth,h:lid.offsetHeight,thick:Math.max(13,Math.min(23,list.clientHeight*.0265)),
        progress:()=>turnCover.effect.getComputedTiming().progress??(closedBook?1:0),
        lost:()=>{solidFaults++;lid.classList.remove("uv-solid-lid");}});
      lid.classList.toggle("uv-solid-lid",!!bookCover);
    }
    if(scrub){
      const tracks=[slide,turnCover];
      for(const track of tracks){track.pause();track.currentTime=0;}
      return tracks;
    }
    turnCover.onfinish=()=>{if(lid.isConnected)positionBook();};
  }
  function toggleBook(){
    if(turn || dragging || view || find("main").hidden)return;
    hideHint();
    closedBook=!closedBook;
    changeTray("box");
    positionBook(true);
    find("latch").focus({preventScroll:true});
    if(!closedBook)press?.wake();
  }

  // Live worth of the cards in binder pockets at today's prices. Repainted on
  // every binder draw and whenever the price table changes.
  function paintBinderWorth(){
    const host=find("bookworth");
    if(!host || !binder)return;
    const rates=currencyRates();
    let worth=0,stash=0,priced=0;
    for(const key of binder.slots.values()){
      const row=binder.prints.get(key),value=row && printValue(row.item,row.rank,rates);
      if(value!=null){worth+=value;priced++;}
    }
    for(const [id,count] of snapshot?.counts || []){
      const item=collectible(id);
      if(item)count.byFinish.forEach((copies,rank)=>{
        if(copies?.length)stash+=copies.length*(printValue(item,rank,rates)??0);
      });
    }
    stash=Math.max(0,stash-worth);
    host.hidden=!binder.slots.size;
    host.innerHTML='<small>Binder net worth</small>'+worthMoney(priced?worth:null);
    host.title="Binder net worth · Every card in your binder at today’s prices"+(priced<binder.slots.size?" · "+(binder.slots.size-priced)+" unpriced":"")+
      " · Card stash "+numberText(stash)+" Divine Orbs";
  }
  function drawBinder() {
    releaseGrip();
    stopTurn();
    hideHint();
    const list=find("list");
    binder=readBinder(snapshot.counts);
    binder.collection=binderCollection(binder);
    const matches=binder.filtered=filteredSlots(binder,find("bookprice").value,find("bookfinish").value,find("booksearch").value);
    if(matches)pocket=Math.max(0,Math.min(pocket,matches.length-1));
    find("bookclear").hidden=!matches;
    if(matches){
      find("bookclear").textContent="Clear · "+matches.length;
      find("bookclear").setAttribute("aria-label","Clear filters · "+matches.length+" matches");
    }
    find("main").classList.toggle("uv-filtered",!!matches);
    // Skip empty pairs, including holes in old binders. A partial page keeps every slot.
    const starts=binder.spreads=binderSpreads(binder.slots,matches);
    if(extraSpread!==null){
      if(matches || spreadStart(pocket)!==extraSpread || starts.includes(extraSpread))extraSpread=null;
      else starts.push(extraSpread);
    }
    if(!starts.includes(spreadStart(pocket)))pocket=starts.find(pos=>pos>pocket)??starts.at(-1);
    const pageIndex=spreadIndex(),first=starts[pageIndex],spreads=starts.length;
    find("spread").innerHTML=starts.map((_,i)=>
      `<option value="${i}" ${i===pageIndex?"selected":""}>Pages ${i*2+1}–${i*2+2}</option>`).join("");
    find("earlier").disabled=pageIndex===0;
    const last=pageIndex===spreads-1;
    const add=last && !matches && extraSpread===null && binder.slots.size>0 && spreads<slotLimit()/PER_SPREAD;
    const next=find("later");
    next.disabled=last && !add;
    next.textContent=add?"+":"›";
    next.title=add?"Add a pair of pages":"Next binder pages";
    next.setAttribute("aria-label",next.title);
    find("stashall").disabled=!binder.slots.size;
    find("spread").title=matches ? matches.length+" matches · Clear filters to move cards" : binder.slots.size+" displayed in your binder";
    find("dupecount").textContent=binder.spares;
    list.className="uv-list uv-binder uv-book";
    list.style.setProperty("--pocket-density",pocketDensity());
    const edge=(dir,label)=>'<button type="button" class="uv-page-edge" data-turn="'+dir+'" aria-label="'+label+'" title="'+label+' · Drag or click"><svg viewBox="0 0 14 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="m3 5 7 7-7 7"/></svg></button>';
    const edges=edge(-1,pageIndex?"Previous page":"Close cover")+(pageIndex<spreads-1?edge(1,"Next page"):"");
    find("sheets").innerHTML='<div class="uv-spread">'+leaf(first)+'<div class="uv-spine" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'+leaf(first+4)+edges+'</div>'+bookFront();
    paintBinderWorth();
    positionBook();
    for(const slot of list.querySelectorAll("[data-uv-id]")) wearSleeve(slot,binder.slots.get(Number(slot.dataset.pocket)));
    applyPrints(list);
    paintTray();
    updateTime();
  }
  function paintTray() {
    for(const slot of find("list").querySelectorAll("[data-pocket]")) {
      slot.setAttribute("aria-pressed",String(Number(slot.dataset.pocket)===(binder.filtered?.[pocket]?.slot??pocket)));
    }
    showSupplies();
    binderMessage(!closedBook && binder.filtered?.length===0?"No matching cards in the binder.":"");
  }
  const collectionNumber=(item,rank)=>(rank===VAMPIRE?"VF":"")+serial(item,rank).mark;
  // Use the same catalogue eligibility for the Journal and its missing list.
  function stashRows(book,counts,scope,group,type,query) {
    const rows=[],wanted=scope==="wanted"?wantedIds():null;
    const series=query && scope!=="loose" && foilSeries.find(s=>s.id===group);
    const filtered=scope!=="loose" && !!group && group!=="placed" && group!=="spares";
    for(const item of catalogue){
      if(type && type!==item.type)continue;
      let count=counts.get(item.id);
      // A Standard in the binder doesn't fill its missing Holofoil. Keep
      // retired prints available in All finishes and the physical stash.
      if(filtered && count && !count.byFinish.some((copies,i)=>
          copies?.length && listable(item,i) && matchesFinish(item,i,group)))count=null;
      if(scope==="wanted" ? !wanted.has(item.id) : scope==="missing" ? count : scope!=="all" && !count)continue;
      if(query && ![item.name,item.base,item.type,item.variant,...item.mods,listingAliasText(item)].join(" ").toLowerCase().includes(query) &&
          !(series && collectionNumber(item,series.rank).toLowerCase().includes(query)))continue;
      if(!count){
        // Pick a real finish before adding a missing card to the catalogue.
        const rank=finishes.findIndex((_,i)=>checklistFinish(item,i) && matchesFinish(item,i,group));
        if(rank>=0)rows.push({item,rank,qty:0});
        continue;
      }
      for(let rank=finishes.length-1;rank>=0;rank--){
        const total=count.byFinish[rank]?.length;
        if(!total || (filtered && !listable(item,rank)))continue;
        const key=printKey(item.id,rank),slot=book.positions.get(key);
        const qty=total-(scope==="loose"?(book.locations.get(key)?.length||0):0);
        if(!qty)continue;
        if(group==="placed"?slot===undefined:group==="spares"?total<2:!matchesFinish(item,rank,group))continue;
        rows.push({item,rank,qty,key,slot});
      }
    }
    if(filtered && group==="gold")rows.sort((a,b)=>specialOnly.indexOf(a.item.id)-specialOnly.indexOf(b.item.id));
    return rows;
  }
  // Rows are grouped by print, highest rank first. A Vampire gets its own
  // pocket and never participates in the regular Standard-to-foil upgrade.
  function stashPlan(book,rows){
    const plan={place:new Map(),upgrade:new Map()},seen=new Set();
    const filed=(book.collection??binderCollection(book)).counts,limit=slotLimit();
    let slot=0;
    for(const {item,rank,key} of rows){
      const current=filed.get(item.id);
      if(rank===VAMPIRE){
        if(book.positions.has(key))continue;
      }else{
        if(seen.has(item.id))continue;
        seen.add(item.id);
        if(hasUpgrade(current))continue;
        if(current?.byFinish[0]?.length){
          // Even with several Standards filed by hand, swap only the first.
          if(rank>0 && !book.locked.has(printKey(item.id,0)))plan.upgrade.set(book.positions.get(printKey(item.id,0)),key);
          continue;
        }
      }
      while(slot<limit && book.slots.has(slot))slot++;
      if(slot<limit)plan.place.set(slot++,key);
    }
    return plan;
  }
  function fileStash(action,query=""){
    if(activeGame()!=="poe2" || (action!=="place" && action!=="upgrade"))return new Map();
    // Recheck ownership at click time and save only the new pocket assignments.
    const {counts}=inventory(collectionReceipts()),book=readBinder(counts);
    const changes=stashPlan(book,stashRows(book,counts,"loose","","",query))[action];
    if(changes.size){
      for(const [slot,key] of changes)book.slots.set(slot,key);
      saveBinder({slots:Object.fromEntries(book.slots)});
    }
    return changes;
  }
  const stashQuery=()=>find("search").value.trim().toLowerCase();
  function arrangeStash(action){
    if(tray!=="cards" || closedBook || turn || dragging || view || shop || find("main").hidden)return;
    let changes;
    try { changes=fileStash(action,stashQuery()); }
    catch { binderMessage("Couldn’t save. Your binder is unchanged.");return; }
    const slots=[...changes.keys()];
    if(!slots.length){refresh(true);return;}
    if(binder.filtered)filterBinder(true);
    const current=spreadStart(pocket);
    pocket=slots.find(n=>spreadStart(n)===current)??slots[0];
    refresh(true);
    const count=slots.length===1?"1 card":slots.length+" cards";
    binderMessage(action==="place"?"Placed "+count+" in your binder.":
      "Upgraded "+count+". "+(slots.length===1?"The original is":"The originals are")+" back in your stash.");
    if(reduced())return;
    let delay=0;
    for(const node of find("list").querySelectorAll("[data-pocket]")){
      if(!changes.has(Number(node.dataset.pocket)))continue;
      node.querySelector(".uv-card")?.animate([
        {transform:"translateY(-7%) rotate(2deg)",opacity:.35},
        {transform:"none",opacity:1}
      ],{delay,duration:260,fill:"backwards",easing:"ease-out"});
      delay+=38;
    }
  }
  let stashSort="",stashOrder="";
  function orderStacks(rows,field,order){
    if(field==="price"){
      const rates=currencyRates();
      for(const row of rows)row.value=printValue(row.item,row.rank,rates);
      rows.sort((a,b)=>priceOrder(a.value,b.value,order));
    }else if(field==="foil"){
      rows.sort((a,b)=>priceOrder(faceRank(a.item,a.rank),faceRank(b.item,b.rank),order));
    }
  }
  function toggleStashOrder(field){
    if(tray!=="cards" || dragging)return;
    // Reset before changing the buttons so this doesn't force a second layout.
    find("owned").scrollTop=0;
    const same=field===stashSort;
    stashOrder=!same?"high":stashOrder==="high"?"low":"";
    stashSort=stashOrder?field:"";
    for(const button of find("stashsort").children){
      const active=button.dataset.sort===stashSort,high=stashOrder==="high";
      const price=button.dataset.sort==="price";
      const next=!active?(price?"Highest price first":"Foils first"):
        high?(price?"Lowest price first":"Standard first"):"Restore original order";
      button.setAttribute("aria-pressed",String(active));
      button.title=next;
      button.querySelector("span").textContent=!active?"↕":high?"↓":"↑";
    }
    paintOwned();
  }
  // Keep native scrolling and one keyboard stop per stack. Only paint
  // the near rows, so hundreds of foils don't need hundreds of canvases.
  let stashObserver;
  function clearStacks(){
    stashObserver?.disconnect();
    stashObserver=null;
    press?.clear(find("owned"));
    find("owned").replaceChildren();
  }
  function fillStack(button,row){
    const {item,rank,key,qty}=row;
    button.innerHTML=card(item,rank)+printBadge(row.value,item)+wantedBadge(item)+(qty>1?'<span class="uv-stack">×'+qty+'</span>':"");
    wearSleeve(button,key);
  }
  function scrollStacks(grid,rows,grouped){
    if(!grouped){
      rows.forEach((row,i)=>fillStack(grid.children[i],row));
      applyPrints(grid);
      return;
    }
    let pending=false;
    stashObserver=new IntersectionObserver((entries,observer)=>{
      // Inspect temporarily hides the binder. Retain its visible cards on return.
      if(observer!==stashObserver || find("main").hidden)return;
      let foils=false;
      for(const {target:line,isIntersecting} of entries)for(const target of line.children){
        const row=rows[target.dataset.stackIndex];
        if(isIntersecting===target.hasChildNodes())continue;
        if(isIntersecting)fillStack(target,row);
        else target.replaceChildren();
        if(faceRank(row.item,row.rank))foils=true;
      }
      if(foils && !pending){
        pending=true;
        requestAnimationFrame(()=>{
          pending=false;
          if(observer===stashObserver)applyPrints(grid,true);
        });
      }
    },{root:grid,rootMargin:"165px 0px"});
    for(const line of grid.children)stashObserver.observe(line);
  }
  function paintOwned() {
    if(!inDrawer())return;
    hideHint();
    const index=tray==="index",group=find("stashgroup"),query=stashQuery();
    // Only the In binder tab is limited to filed cards. A loose copy also
    // satisfies the Journal checklist, but only for that exact finish.
    const rows=index?
      stashRows(binder,filter==="owned"?binder.collection.counts:snapshot.counts,filter,group.value,find("type").value,query):
      stashRows(binder,snapshot.counts,"loose","","",query);
    const actions=find("filing");
    actions.hidden=index;
    if(!index){
      const plan=stashPlan(binder,rows);
      // Sorting is visual only. Plan before changing the finish order.
      orderStacks(rows,stashSort,stashOrder);
      for(const button of actions.children){
        const count=plan[button.dataset.file].size;
        button.disabled=!count;
        button.querySelector("b").textContent=count;
      }
    }
    const missingSeries=index && filter==="missing" && foilSeries.find(s=>s.id===group.value);
    let shown=rows;
    if(index){
      find("stashcount").textContent=rows.length+(filter==="missing"?" missing":filter==="owned"?" filed":" matches");
      const size=missingSeries?8:9;
      page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));
      const start=page*size;
      shown=rows.slice(start,start+size);
      for(const tab of find("checktabs").children)tab.setAttribute("aria-pressed",String(tab.dataset.uvFilter===filter));
      const sets=new Map(collectionSets(snapshot.counts).map(s=>[s.type,s]));
      for(const option of find("type").options){
        const set=sets.get(option.value);
        if(set)option.textContent=option.value+" · "+set.owned+"/"+set.total+(set.owned===set.total?" ✦":"");
      }
      find("prev").disabled=page===0;
      find("next").disabled=start+size>=rows.length;
      find("range").textContent=shown.length?(start+1)+"–"+(start+shown.length)+" of "+rows.length:"0 matches";
    }
    const grid=find("owned");
    // Replacing the stacks in one pass preserves the native scroll position.
    // Sort, search and drawer changes reset it before editing the grid.
    clearStacks();
    grid.classList.toggle("uv-missing-list",!!missingSeries && !!rows.length);
    find("search").placeholder=missingSeries?"Find a card or number…":"Find a card…";
    const grouped=!index && shown.length>15 && typeof IntersectionObserver!=="undefined";
    const buttons=shown.map(({item,rank,qty,key,slot},i)=>{
      if(missingSeries){
        const src=artFor(item).src;
        return `<button type="button" class="uv-missing-row" data-uv-id="${esc(item.id)}" data-rank="${rank}"
            aria-label="${esc(label(item))}, missing ${esc(faceName(item,rank))}, ${collectionNumber(item,rank)}">
          <span>${src?`<img src="${esc(src)}" alt="" draggable="false">`:""}</span>
          <span>${esc(item.name)}</span><small>${collectionNumber(item,rank)}</small></button>`;
      }
      const status=index?(slot!==undefined?"Slot "+pocketNumber(slot):qty?"In stash":"Missing"):
        faceName(item,rank)+" ×"+qty+(slot===undefined?", drag to binder":", extra copy");
      const badge=index && qty?`<span class="uv-stashed">${slot!==undefined?bookIcon+" "+pocketNumber(slot):"Stash"}</span>`:"";
      return `<button type="button" draggable="false" class="uv-slot ${qty?faceRank(item,rank)?"is-foil":"is-owned":""}" data-uv-id="${esc(item.id)}" data-rank="${rank}"
        ${!index?`data-stack-index="${i}" data-print-key="${esc(key)}"`:""} aria-label="${esc(label(item)+", "+status+(isWanted(item)?", on wishlist":""))}">${index?
          card(item,rank)+badge+wantedBadge(item)+(qty>1?`<span class="uv-stack">×${qty}</span>`:""):""}</button>`;
    });
    // One observer target per row. Keep every button in tab order and let the
    // browser skip layout on distant rows, including while sorting the stash.
    const lines=[];
    if(grouped)for(let i=0;i<buttons.length;i+=3){
      lines.push('<div class="uv-stack-line">'+buttons.slice(i,i+3).join("")+'</div>');
    }
    const noWishes=index && filter==="wanted" && !query && !wantedIds().size;
    const complete=!query && !find("type").value && missingSeries;
    grid.innerHTML=(grouped?lines:buttons).join("") || (complete?`<div class="uv-emptytray">${insignia}<b>${complete.name} complete</b>
      <p>You own all ${complete.items.length} cards in this finish.</p><button type="button" class="uv-button" data-uv-filter="all">View all</button></div>`:
      noWishes?`<div class="uv-emptytray">${insignia}<b>Your wishlist is empty</b>
      <p>Open any card and choose Add to wishlist.</p></div>`:
      !index && !query ? emptyCardStash() : `<div class="uv-emptytray">${insignia}<b>No matching cards</b>
      <p>Try a different search.</p><button type="button" class="uv-button" data-v-resetstash>Clear filters</button></div>`);
    if(index){
      shown.forEach(({key},i)=>{if(key)wearSleeve(grid.children[i],key);});
      applyPrints(grid);
    }else if(rows.length)scrollStacks(grid,rows,grouped);
  }
  function emptyCardStash(){
    const filed=looseInBinder().size;
    return `<div class="uv-emptytray">${insignia}<b>Your stash is empty</b>
      <p>Open a pack to add cards here. To move one back, Ctrl-click a binder card, or clear binder filters and drag it into this panel.</p>
      ${filed?'<button type="button" class="uv-button" data-v-reviewstash aria-haspopup="dialog">Send all to stash…</button>':""}
      <button type="button" class="uv-button" data-v-findpacks aria-haspopup="dialog">${snapshot.sealed?"View packs and boxes":"Browse packs in shop"}</button></div>`;
  }
  function resetStash(scope){
    page=0;filter=scope;find("owned").scrollTop=0;
    find("search").value=find("type").value=find("stashgroup").value="";
  }
  function openStash(){
    if(turn || dragging || find("main").hidden)return;
    if(closedBook)toggleBook();
    resetStash("all");
    changeTray("cards");
    find("search").focus({preventScroll:true});
  }
  function closeStash(){
    if(turn || dragging)return;
    changeTray("box");
    find(closedBook?"unfold":"deck").focus({preventScroll:true});
  }
  let rewardFeed,rewardRequest,redeeming,nextRewardCheck=0,rewardBoundary=Infinity;
  const rewardNow=feed=>feed.now+(performance.now()-feed.received);
  function checkRewards(){
    if(rewardRequest)return rewardRequest;
    rewardRequest=(async()=>{
      try{
        const reply=await webviewJson({type:"poe2-card-rewards"},8000,"Rewards unavailable");
        if(reply.real)learnTime(reply.now,false);
        const feed=parseRewards(reply);
        const key="sse-card-rewards-revision",prior=Number(localStorage.getItem(key));
        if(feed.revision<prior)throw Error("Outdated rewards");
        if(feed.revision!==prior)localStorage.setItem(key,String(feed.revision));
        rewardFeed=feed;
      }catch{
        // Never redeem a cached offer after a withdrawal or network failure.
        rewardFeed=null;
      }
      nextRewardCheck=performance.now()+(rewardFeed?300000:60000);
      if(dialog?.isConnected)paintGiveaways();
      return rewardFeed;
    })().finally(()=>{rewardRequest=null;});
    return rewardRequest;
  }
  function paintGiveaways(){
    const active=[];
    rewardBoundary=Infinity;
    if(rewardFeed){
      const now=rewardNow(rewardFeed);
      for(const offer of rewardFeed.offers){
        if(!offer.code || rewardClaimed(offer.id) || !Object.keys(giftFor(offer.items,snapshot||{})).length)continue;
        if(offer.start>now)rewardBoundary=Math.min(rewardBoundary,offer.start);
        if(!rewardActive(offer,now))continue;
        if(offer.end)rewardBoundary=Math.min(rewardBoundary,offer.end);
        active.push(offer);
      }
    }
    find("rewardnew").hidden=!active.length;
    const button=find("rewards");
    button.classList.toggle("uv-new-rewards",!!active.length);
    button.title=active.length?"New rewards available":"Rewards";
    const panel=find("giveaways");
    panel.hidden=!active.length;
    if(tray!=="rewards")return;
    const list=find("gifts");
    const key=rewardFeed?.revision+"-"+!!snapshot?.jesterClaimed+"-"+active.map(offer=>offer.id).join("-");
    if(list.dataset.offers===key)return;
    list.dataset.offers=key;
    list.replaceChildren();
    for(const offer of active){
      const line=document.createElement("div");
      line.innerHTML='<div><b></b><span></span><small></small></div><button type="button" class="uv-button uv-open">Claim</button>';
      line.querySelector("b").textContent=offer.code;
      line.querySelector("span").textContent=giftDescription(giftFor(offer.items,snapshot||{}));
      if(offer.end)line.querySelector("small").textContent="Ends "+new Date(offer.end).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
      const claim=line.querySelector("button");
      claim.dataset.gift=offer.code;
      claim.setAttribute("aria-label","Claim "+offer.code);
      list.append(line);
    }
  }
  function paintRewards() {
    paintGiveaways();
    const remaining=CARD_SLEEVES.filter(s=>earned(s)&&!unlocked(s));
    const badge=find("rewardcount");
    badge.hidden=!remaining.length;
    badge.textContent=remaining.length || "";
    if(tray!=="rewards")return;
    const list=find("wardrobe"),elapsed=cardRuntime()/60000;
    rewardsMinute=Math.floor(elapsed);
    find("runtime").textContent=hoursLabel(rewardsMinute)+" in SSE";
    // Code rewards appear at the top only after redemption.
    const designs=CARD_SLEEVES.filter(s=>!s.code || unlocked(s)).sort((a,b)=>Number(!!b.code)-Number(!!a.code));
    find("claimed").textContent=designs.filter(unlocked).length+" / "+designs.length+" sleeves";
    if(list.children.length!==designs.length)list.innerHTML=designs.map(s=>`<button type="button" class="uv-swatch" data-claim="${s.id}">
      <span class="uv-sleeve-sample" aria-hidden="true">${jacket(s.id)}</span>
      <span><b>${s.name}</b><small></small></span><em></em></button>`).join("");
    designs.forEach((s,i)=>{
      const button=list.children[i],have=unlocked(s),ready=earned(s);
      button.disabled=have || !ready;
      button.classList.toggle("collected",have);
      button.querySelector("small").textContent=s.code?"Code reward":s.minutes?hoursLabel(s.minutes)+" in SSE":"Starter sleeve";
      button.querySelector(":scope > em").textContent=have?"Claimed":ready?"Claim":hoursLabel(Math.ceil(s.minutes-elapsed))+" left";
    });
  }
  // Journal totals include filed and loose cards, once per item and finish.
  let journalTab="collection";
  function journalFoils(counts){
    return foilSeries.map(({id,name,example,rank,items})=>({
      id,name,example,total:items.length,
      owned:items.reduce((sum,item)=>sum+Number(!!counts.get(item.id)?.byFinish[rank]?.length),0)
    }));
  }
  function journalCollection(counts){
    const meter=(owned,total)=>`<progress max="${total}" value="${owned}" aria-hidden="true"></progress>`;
    const amount=(owned,total)=>`<span class="uv-j-count"><b>${owned}</b> / ${total}</span>`;
    return `<div class="uv-j-overall">
        <div><strong>All cards</strong>${amount(counts.size,catalogue.length)}</div>
        ${meter(counts.size,catalogue.length)}
        <p>Each card counts once, in any finish.</p>
      </div>
      <div class="uv-j-divider">Foil collection</div>
      ${journalFoils(counts).map(({id,name,example,total,owned})=>{
        const src=artFor(collectible(example)).src;
        const action=owned===total?"View collection":"View "+(total-owned)+" missing";
        return `<button type="button" data-journal-foil="${id}" aria-label="${name}, ${owned} of ${total}. ${action}" title="${action}">
          <span class="uv-j-print">${src?`<img alt="" src="${esc(src)}" draggable="false">`:""}</span>
          <span class="uv-j-details"><span><strong>${name}</strong>${amount(owned,total)}</span>${meter(owned,total)}</span>
          <span class="uv-j-go" aria-hidden="true">${owned===total?"✓":"›"}</span>
        </button>`;
      }).join("")}
      <p>Includes your binder and stash. Each finish counts once per card.</p>
      <button type="button" class="uv-button" data-journal-browse>Browse collection &nbsp;›</button>`;
  }
  function closeJournal(){
    changeTray("box");
    find("journal").focus({preventScroll:true});
  }
  // A set is every collectible card of one item type. A paused card only
  // counts once it is owned, so a set can always be completed.
  const collectionSets=counts=>setsFor(pool.values(),id=>counts.has(id),pausedDrops);
  function openCollection(type="",finish=""){
    if(turn || dragging || find("main").hidden)return;
    if(closedBook)toggleBook();
    const series=foilSeries.find(s=>s.id===finish);
    const missing=series?.items.some(item=>!snapshot.counts.get(item.id)?.byFinish[series.rank]?.length);
    resetStash(missing?"missing":"all");
    find("type").value=type;
    find("stashgroup").value=finish;
    changeTray("index");
    find("search").focus({preventScroll:true});
  }
  // Every opened receipt, newest first. Old single-card rewards count as one card.
  function pullHistory(){
    const rates=currencyRates(),opened=[],spent=wallet();
    for(const row of collectionReceipts()){
      const box=row?.uniqueBox;
      if(!validBox(box))continue;
      const {unit,cost}=box.purchase || {};
      if(units.includes(unit) && safeAmount(cost))spent[unit]+=cost;
      if(!box.item)continue;
      const cards=[box.bonus,...(Array.isArray(box.extraCards)?box.extraCards:[]),box]
        .filter(c=>c?.item).map(c=>{
          const item=collectible(cardId(c.item));
          if(!item)return null;
          const rank=savedFinish(c);
          // Opening value: saved worth, else the draw price kept on older
          // last cards. Anything older falls back to today's price.
          const opened=Number.isFinite(c.worth) && c.worth>=0 ? c.worth :
            c.draw?.divine>0 && !item.bonus ? c.draw.divine*finishBonus[rank] : null;
          return opened!=null ? {item,rank,value:opened} : {item,rank,value:printValue(item,rank,rates),estimated:true};
        }).filter(Boolean);
      if(!cards.length)continue;
      const at=Number.isSafeInteger(box.openedAt)?box.openedAt:Number.isFinite(row.at)?row.at:0;
      opened.push({at,product:Array.isArray(box.extraCards)?packFor(box):null,cards});
    }
    opened.sort((a,b)=>b.at-a.at);
    return {opened,spent};
  }
  function paintJournal(){
    const body=find("journalbody");
    for(const tab of find("journalpanel").querySelectorAll("[data-journal-tab]"))
      tab.setAttribute("aria-pressed",String(tab.dataset.journalTab===journalTab));
    body.classList.toggle("uv-j-collection",journalTab==="collection");
    if(journalTab==="collection"){
      find("journalsummary").textContent="";
      body.innerHTML=journalCollection(snapshot.counts);
      return;
    }
    if(journalTab==="sets"){
      const sets=collectionSets(snapshot.counts),done=sets.filter(s=>s.owned===s.total).length;
      find("journalsummary").textContent=done+" / "+sets.length+" sets complete";
      body.innerHTML='<p class="uv-journal-note">Each item counts once in any finish, in your binder or stash. Choose a set to see its cards.</p>'+
        '<div class="uv-sets">'+sets.map(s=>{
          const complete=s.owned===s.total;
          return `<button type="button" class="uv-set${complete?" is-complete":""}" data-journal-set="${esc(s.type)}"
            aria-label="${esc(s.type)}, ${s.owned} of ${s.total} collected${complete?", complete":""}">
            <span class="uv-set-name">${complete?'<span class="uv-set-badge" aria-hidden="true">✦</span>':""}${esc(s.type)}</span>
            <progress max="${s.total}" value="${s.owned}" aria-hidden="true"></progress>
            <span class="uv-set-count">${s.owned} / ${s.total}</span></button>`;
        }).join("")+'</div>';
      return;
    }
    const {opened,spent}=pullHistory();
    const {packsOpened,cards,holo,special,vampire,best}=summarizePulls(opened);
    const div=worthMoney;
    const usesToday=c=>c.estimated && c.value!=null;
    const older=opened.some(p=>p.cards.some(usesToday));
    // The Packs opened tile already shows this; keep the header clear.
    find("journalsummary").textContent="";
    const spentText=payout(spent);
    const stat=(name,value)=>`<div><dt>${name}</dt><dd>${value}</dd></div>`;
    const recent=opened.slice(0,25).map(pack=>{
      const top=pack.cards.reduce((a,b)=>(b.value??-1)>(a.value??-1)?b:a);
      const value=pack.cards.reduce((n,c)=>n+(c.value??0),0);
      const when=pack.at?new Date(pack.at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"Earlier";
      const guess=pack.cards.some(usesToday);
      return `<li${guess?' class="is-estimated" title="Older pack · some cards use today’s price"':""}>
        <b>${esc(pack.product?.name || "Single card")}</b><time>${esc(when)}</time>
        <em title="Pack total">${div(value||null)}</em>
        <span>Best · ${esc(top.item.name)}${top.rank?" · "+esc(faceName(top.item,top.rank)):""}</span>
        <i title="Best drop">${div(top.value)}</i>
        ${guess?`<small class="uv-price-note">Includes today’s price${usesToday(top)?" · Best drop estimated":""}</small>`:""}</li>`;
    }).join("");
    body.innerHTML=`<dl class="uv-journal-stats">
        ${stat("Packs opened",packsOpened)}${stat("Cards pulled",cards)}
        ${stat("Holofoils",holo)}${stat("Special Holofoils",special)}${vampire?stat("Vampire Foils",vampire):""}
      </dl>
      <dl class="uv-journal-stats uv-journal-wide">
        ${stat("Spent on packs",spentText || "—")}
        ${stat("Best pull",best?'<span class="uv-best-name">'+esc(best.item.name)+(best.rank?" · "+esc(faceName(best.item,best.rank)):"")+'</span>'+div(best.value)+(usesToday(best)?'<small class="uv-price-note">Today’s price</small>':""):"—")}
      </dl>
      <p class="uv-journal-note">Prices from when each pack was opened.${older?" Older packs use today’s price for some cards.":""}</p>
      ${recent?'<h4>Recent packs</h4><ol class="uv-history">'+recent+'</ol>':'<p class="uv-journal-note">Open a pack to start your history.</p>'}`;
  }
  function closeRewards(){
    changeTray("box");
    find("rewards").focus({preventScroll:true});
  }
  // Everything in the binder that isn't locked there.
  const looseInBinder=()=>new Map([...binder.slots].filter(([,key])=>!binder.locked.has(key)));
  function bindStashAll(){
    const prompt=find("stashprompt");
    let expected;
    find("stashall").onclick=()=>{
      if(closedBook || dragging || turn || view || shop || !binder.slots.size)return;
      expected=looseInBinder();
      const count=expected.size,kept=binder.slots.size-count;
      if(!count){expected=null;binderMessage("Every card in your binder is locked.");return;}
      find("stashquestion").textContent="Move "+count+(count===1?" card":" cards")+
        " from all binder pages to your card stash? "+(binder.filtered?"This includes cards hidden by filters. ":"")+
        (kept?kept+(kept===1?" locked card stays":" locked cards stay")+" in place. Your sleeves stay on.":"Your sleeves stay on. Your page layout will be cleared.");
      prompt.showModal();
    };
    prompt.onclose=()=>{expected=null;};
    find("cancelstash").onclick=()=>prompt.close();
    find("confirmstash").onclick=()=>{
      const count=expected?.size;
      let saved;
      try { saved=stashBinder(expected); }
      catch { find("stashquestion").textContent="Couldn’t save. Your binder is unchanged. Try again.";return; }
      prompt.close();
      if(!saved){
        refresh(true);
        binderMessage("Your binder changed. Review it and try again.");
        return;
      }
      pocket=boxIndex=0;
      savedPocket=extraSpread=null;
      filterBinder(true);
      openStash();
      binderMessage("Moved "+count+(count===1?" card":" cards")+" to the card stash.");
    };
  }
  function wireBinder() {
    bindStashAll();
    bindTable();
    bindSleeves();
    find("latch").onclick=toggleBook;
    find("list").addEventListener("click",e=>{
      if(e.target.closest("[data-v-unfold]"))toggleBook();
    });
    find("stashclose").onclick=closeStash;
    for(const button of find("stashsort").children)button.onclick=()=>toggleStashOrder(button.dataset.sort);
    for(const button of find("filing").children)button.onclick=()=>arrangeStash(button.dataset.file);
    find("stashgroup").onchange=()=>{page=0;find("owned").scrollTop=0;paintOwned();};
    find("booksearch").oninput=()=>filterBinder();
    find("bookprice").onchange=find("bookfinish").onchange=()=>filterBinder();
    find("bookclear").onclick=()=>{filterBinder(true);find("bookprice").focus({preventScroll:true});};
    find("spread").onchange=e=>goSpread(Number(e.target.value));
    find("earlier").onclick=()=>goSpread(spreadIndex()-1);
    find("later").onclick=()=>{
      if(turn || dragging || pageGrip)return;
      const n=spreadIndex()+1;
      if(n<binder.spreads.length)return goSpread(n);
      if(find("later").disabled)return;
      let start=binder.spreads.at(-1)+PER_SPREAD;
      if(start>=slotLimit()){
        start=0;
        while(binder.spreads.includes(start))start+=PER_SPREAD;
      }
      extraSpread=pocket=start;
      drawBinder();
    };
    find("rewards").onclick=()=>{
      if(turn || dragging)return;
      if(tray==="rewards")return closeRewards();
      changeTray("rewards");
      checkRewards();
      find("rewardnote").textContent=note.textContent="";
      busy(false);
      code.removeAttribute("aria-invalid");
      code.focus({preventScroll:true});
    };
    find("rewardclose").onclick=closeRewards;
    // Clicking anywhere outside a dropped-down Rewards or Journal closes it.
    // The click still reaches what was clicked.
    dialog.addEventListener("pointerdown",e=>{
      if(tray!=="rewards" && tray!=="journal")return;
      const panel=find(tray==="rewards"?"rewardpanel":"journalpanel");
      if(!panel.classList.contains("uv-floating") || panel.contains(e.target))return;
      if(e.target.closest?.("[data-v-rewards],[data-v-journal],[popover]"))return;
      const box=e.target.closest?.("dialog");
      if(box && box!==dialog)return;
      changeTray("box");
    },true);
    find("journal").onclick=()=>{
      if(turn || dragging)return;
      if(tray==="journal")return closeJournal();
      changeTray("journal");
      find("journalclose").focus({preventScroll:true});
    };
    find("journalclose").onclick=closeJournal;
    find("journalpanel").addEventListener("click",event=>{
      const tab=event.target.closest("[data-journal-tab]");
      if(tab){
        journalTab=tab.dataset.journalTab;
        find("journalbody").scrollTop=0;
        paintJournal();
        return;
      }
      const set=event.target.closest("[data-journal-set]");
      if(set)return openCollection(set.dataset.journalSet);
      const foil=event.target.closest("[data-journal-foil]");
      if(foil)return openCollection("",foil.dataset.journalFoil);
      if(event.target.closest("[data-journal-browse]"))openCollection();
    });
    const code=find("welcomecode"),note=find("welcomenote");
    code.oninput=()=>{note.textContent="";code.removeAttribute("aria-invalid");};
    const busy=checking=>{
      code.readOnly=checking;
      find("welcome").querySelector("button").disabled=checking;
      for(const b of find("gifts").querySelectorAll("button"))b.disabled=checking;
    };
    const invalid=text=>{
      note.textContent=text;
      code.setAttribute("aria-invalid","true");
      code.focus();
      code.select();
    };
    async function redeem(token,listed){
      if(redeeming || tray!=="rewards" || activeGame()!=="poe2")return;
      if(!token)return invalid("Enter a code.");
      if(!rewardToken.test(token))return invalid("Invalid code.");
      const sleeve=CARD_SLEEVES.find(s=>s.code===token);
      let gift;
      if(!sleeve && !packRewards.has(token)){
        // Refresh even if a giveaway is already on screen. A pending reply
        // cannot award anything after closing the tray or changing profiles.
        const request=redeeming={profile:state};
        const current=()=>redeeming===request && request.profile===state && tray==="rewards" &&
          activeGame()==="poe2" && dialog.isConnected && ui.view==="cards" && cardsEnabled();
        busy(true);
        note.textContent="Checking reward…";
        try{
          const feed=await checkRewards();
          const offer=feed && await matchingReward(feed,token);
          if(!current())return;
          if(!feed || feed!==rewardFeed)return invalid("Can’t check new rewards. Try again when online.");
          if(!offer || (listed && !offer.code))return invalid(listed?"This reward is no longer available.":"Invalid code.");
          if(rewardClaimed(offer.id))return invalid("Code already redeemed.");
          const now=rewardNow(feed);
          if(offer.start>now)return invalid("This giveaway hasn’t started yet.");
          if(!rewardActive(offer,now))return invalid("This giveaway has ended.");
          const items=giftFor(offer.items,inventory(collectionReceipts()));
          if(!Object.keys(items).length)return invalid("You already have the 67 Pack. It’s one per collection.");
          gift={...offer,items};
        }catch{
          if(current())invalid("Couldn’t verify this reward. Try again.");
          return;
        }finally{
          if(redeeming===request){redeeming=null;busy(false);}
        }
      }
      try {
        if(gift){
          if(!grantReward(gift,rewardNow(rewardFeed)))return invalid("Can’t claim this reward.");
        }else if(!redeemReward(token))return invalid("Code already redeemed.");
      } catch {
        note.textContent="Couldn’t save your reward. Try again.";
        return;
      }
      code.value="";
      code.removeAttribute("aria-invalid");
      note.textContent="";
      if(sleeve){
        paintRewards();
        find("wardrobe").scrollTop=0;
        find("rewardnote").textContent=sleeve.name+" unlocked. Inspect a card and choose Sleeves to fit it.";
        code.focus({preventScroll:true});
        return;
      }
      paintPackCount();
      refresh(true);
      showToast(gift?"Claimed · "+giftDescription(gift.items):packRewards.get(token).message || "Code redeemed. Your packs are on the table.");
      code.focus({preventScroll:true});
    }
    find("welcome").onsubmit=e=>{
      e.preventDefault();
      redeem(code.value.trim().toUpperCase(),false);
    };
    find("gifts").onclick=e=>{
      const claim=e.target.closest("[data-gift]");
      if(claim && !claim.disabled)redeem(claim.dataset.gift,true);
    };
    find("wardrobe").onclick=e=>{
      const button=e.target.closest("[data-claim]");
      if(!button || button.disabled || tray!=="rewards")return;
      try {
        if(!claimSleeve(button.dataset.claim))return;
      } catch {
        find("rewardnote").textContent="Couldn’t save this sleeve. Try again.";
        return;
      }
      find("rewardnote").textContent=button.querySelector("b").textContent+" claimed. Inspect a card to fit it.";
      paintRewards();
      (find("wardrobe").querySelector("button:enabled") || find("rewardclose")).focus({preventScroll:true});
    };
    bindPickup(find("main"));
  }

  let loose=[], boxIndex=0;
  const RECENT_LIMIT=20;
  function recentStash(book,stock) {
    // The binder reserves one copy per print. Show the most recent loose
    // pulls individually, including repeats, without capping the stash itself.
    const recent=[];
    for(const [key,row] of book.prints){
      const copies=stock.counts.get(row.item.id).byFinish[row.rank];
      const reserved=book.locations.get(key)?.length||0;
      for(let i=reserved;i<copies.length;i++){
        const at=stock.acquired.get(copies[i])||0;
        if(recent.length===RECENT_LIMIT && at<=recent.at(-1)[2])continue;
        const pos=recent.findIndex(entry=>entry[2]<at);
        recent.splice(pos<0?recent.length:pos,0,[key,row,at,copies[i]]);
        if(recent.length>RECENT_LIMIT)recent.pop();
      }
    }
    return recent;
  }
  // Reserve space for each owned wrapper before adding thickness to the fan.
  function pileWrappers(stock){
    const types=[];
    for(let depth=0;depth<9 && types.length<9;depth++){
      const before=types.length;
      for(let i=packs.length-1;i>=0;i--){
        const p=packs[i];
        const count=(stock.queue.get(p.id)?.count||0)+(stock.held.get(p.id)?.count||0);
        if(depth<count)types.push(p.id);
        if(types.length===9)break;
      }
      if(types.length===before)break;
    }
    return types.reverse();
  }
  function packPile() {
    const n=snapshot.sealed;
    const pile=find("packpile");
    const types=pileWrappers(snapshot);
    const front=(snapshot.queue.get(booster.id)||snapshot.held.get(booster.id))?.carton;
    const cartons=front?snapshot.cartons.filter(c=>c!==front).slice(0,2).concat(front):[];
    const boxes=snapshot.cartons.length,loose=snapshot.loosePacks.length;
    const stack=[types.join("/"),boxes,loose,...cartons.map(c=>c.stage+":"+c.contents.join(","))].join("#");
    if (pile.dataset.amount===String(n) && pile.dataset.stack===stack) return;
    pile.dataset.stack=stack;
    const previous=Number(pile.dataset.amount);
    pile.dataset.amount=String(n);
    pile.classList.toggle("uv-has-box",!!boxes);
    pile.classList.toggle("uv-mixed-pile",!!boxes && !!loose);
    const detail=find("pilecount");
    detail.hidden=!boxes;
    detail.textContent=boxes+(boxes===1?" box":" boxes")+(loose?" · "+loose+" loose":"");
    const button='<button type="button" data-stack-open aria-haspopup="dialog" aria-label="View pack and box stash" title="Pack and box stash">';
    const wrappers=types.map((id,i)=>{
        const depth=types.length-i-1,fan=depth/Math.max(4,types.length-1);
        return '<span class="uv-loose-pack" data-pack="'+id+'" style="--fan:'+fan+';--depth:'+depth+'">'+wrapArt(false)+'</span>';
    }).join("");
    const boxesArt=cartons.map((c,i)=>{
      return `<span class="uv-pile-box" style="--depth:${cartons.length-1-i}">${displayBox(c.remaining,c.stage,c.contents)}</span>`;
    }).join("");
    pile.innerHTML=n?button+wrappers+boxesArt+'</button>':'<span class="uv-pack-space">'+insignia+'</span>';
    for(const node of pile.querySelectorAll(".uv-loose-pack")){
      tablePrint(node,packs.find(p=>p.id===node.dataset.pack));
    }
    const stackButton=pile.querySelector("[data-stack-open]");
    if(boxes){
      stackButton.onpointermove=e=>{
        if(instantTurns() || e.pointerType==="touch")return;
        const rect=stackButton.getBoundingClientRect();
        const x=clamp01((e.clientX-rect.left)/rect.width),y=clamp01((e.clientY-rect.top)/rect.height);
        stackButton.style.setProperty("--box-yaw",(-23+30*x).toFixed(1)+"deg");
        stackButton.style.setProperty("--box-pitch",(-12-16*y).toFixed(1)+"deg");
        stackButton.style.setProperty("--reflection",(100*(1-x)).toFixed(1)+"%");
      };
      stackButton.onpointerleave=()=>stackButton.removeAttribute("style");
    }
    if (n>previous && !effectsOff()) stackButton?.animate([
      {translate:"-8% -24%",rotate:"-9deg",opacity:0},
      {translate:"0 2%",rotate:"1deg",opacity:1,offset:.76},
      {translate:"0 0",rotate:"0deg",opacity:1}
    ],{duration:450,easing:"ease-out"});
  }
  function showBox(shift=0) {
    const deck=find("deck");
    boxIndex=loose.length ? (boxIndex+shift+loose.length)%loose.length : 0;
    const [key,row]=loose[boxIndex] || [];
    const heading=row?label(row.item):"No loose cards";
    const stack=Array.from({length:Math.min(5,loose.length-1)},(_,i)=>
      '<span aria-hidden="true" class="uv-box-spare" style="--depth:'+i+'"></span>').join("");
    const qty=row?snapshot.counts.get(row.item.id).byFinish[row.rank].length-(binder.locations.get(key)?.length||0):0;
    if(key)deck.dataset.printKey=key;
    else delete deck.dataset.printKey;
    deck.title="Open stash"+(key && !closedBook && !binder.filtered?" · Drag "+heading+" into a pocket":"");
    deck.innerHTML='<span class="uv-case-lid" aria-hidden="true"></span><span class="uv-case-well"></span>'+stack+
      (row?`<span class="uv-draw" draggable="false" aria-hidden="true">${card(row.item,row.rank)}</span>`:"")+
      '<span class="uv-box-wall" aria-hidden="true"><span>Card stash</span></span>';
    if (key) wearSleeve(deck,key);
    find("boxindex").textContent=row ? "Recent · "+(boxIndex+1)+" / "+loose.length : "Empty";
    find("boxname").textContent=row?row.item.name:"";
    find("boxfinish").textContent=row?faceName(row.item,row.rank)+(qty>1?" ×"+qty:""):!binder.prints.size?"Open a pack to fill your stash.":"All cards are in the binder.";
    find("priorcard").disabled=find("boxnext").disabled=loose.length<2;
    applyPrints(deck);
    if (shift && row && !effectsOff()) deck.querySelector(".uv-draw").animate([
      {transform:"translate("+shift*12+"%,15%) rotate("+shift*6+"deg)",opacity:.5},
      {transform:"translateY(-4%)",opacity:1,offset:.74},{transform:"none"}
    ],{duration:275,easing:"ease-out"});
  }
  function changeTray(to) {
    if (turn || dragging) return;
    if(to!=="rewards")redeeming=null;
    hideHint();
    tray=to;
    paintTray();
  }
  // Place an open Rewards or Journal panel under its toolbar button.
  function anchorPanels(){
    for(const [name,button] of [["rewardpanel","rewards"],["journalpanel","journal"]]){
      const panel=find(name),anchor=find(button);
      const floating=wideTable();
      panel.classList.toggle("uv-floating",floating);
      if(panel.hidden || !floating || !anchor)continue;
      const host=(panel.offsetParent || dialog).getBoundingClientRect(),at=anchor.getBoundingClientRect();
      const width=Math.min(520,Math.max(360,host.width*.32));
      const left=Math.max(8,Math.min(at.left-host.left,host.width-width-8));
      const top=at.bottom-host.top+6;
      panel.style.left=left+"px";
      panel.style.top=top+"px";
      panel.style.width=width+"px";
      panel.style.maxHeight=Math.max(260,host.height-top-(name==="journalpanel"?32:12))+"px";
    }
  }
  const wideTable=()=>typeof matchMedia!=="function" || matchMedia("(min-width:651px)").matches;
  window.addEventListener?.("resize",()=>{if(dialog?.isConnected && (tray==="rewards" || tray==="journal"))showSupplies();});
  function showSupplies() {
    const inBox=tray==="box",stash=inDrawer(),index=tray==="index";
    find("stash").classList.toggle("uv-checklist",index);
    find("drawertitle").textContent=index?"Collection":"Card stash";
    find("stashclose").setAttribute("aria-label",index?"Close collection":"Close card stash");
    find("stashnav").hidden=!index;
    find("checktabs").hidden=find("type").hidden=find("stashgroup").hidden=!index;
    find("stashsort").hidden=index;
    const rewards=tray==="rewards",journal=tray==="journal";
    // On wide windows Rewards and Journal drop down under their buttons over
    // the table, so the binder does not shrink or move.
    const floating=wideTable();
    find("main").classList.toggle("uv-stash-open",stash || (!floating && (rewards || journal)));
    find("stash").hidden=!stash;
    find("deck").setAttribute("aria-expanded",String(tray==="cards"));
    find("stashopen").setAttribute("aria-expanded",String(tray==="cards"));
    find("journal").setAttribute("aria-expanded",String(journal));
    find("journal").setAttribute("aria-pressed",String(journal));
    find("journalpanel").hidden=!journal;
    if(journal)paintJournal();
    find("rewards").setAttribute("aria-expanded",String(rewards));
    find("rewards").setAttribute("aria-pressed",String(rewards));
    find("rewardpanel").hidden=!rewards;
    anchorPanels();
    const previous=loose[0]?.[3];
    loose=recentStash(binder,snapshot);
    if(previous!==loose[0]?.[3] || boxIndex>=loose.length)boxIndex=0;
    const count=[...snapshot.counts.values()].reduce((n,c)=>n+c.copies,0)-binder.slots.size;
    find("stashcount").textContent=index?binder.slots.size+" slotted":count+(count===1?" card":" cards");
    find("stashopen").hidden=!count;
    find("loosecount").textContent=count;
    find("deck").setAttribute("aria-label","Open card stash · "+count+(count===1?" card":" cards"));
    if(inBox)showBox();
    else press?.clear(find("deck"));
    if(stash)paintOwned();
    else if(find("owned").childElementCount)clearStacks();
    paintRewards();
  }
  function slideCard(source,dest,reverse=false) {
    if (effectsOff() || !dest || !source?.width) return;
    const target=dest.getBoundingClientRect();
    const dx=source.left+source.width/2-target.left-target.width/2;
    const dy=source.top+source.height/2-target.top-target.height/2;
    const angle=dx>0?9:-9;
    if (Math.hypot(dx,dy)<target.width*.8) {
      dest.animate([{translate:dx+"px "+(dy-7)+"px",rotate:"-3deg"},{translate:"none",rotate:"none"}],
        {duration:210,easing:"ease-out"});
      return;
    }
    const frames=[
      {translate:dx+"px "+dy+"px",transform:"rotate("+angle+"deg) scale("+Math.min(1.2,source.width/target.width)+")",opacity:.72},
      {translate:dx*.54+"px "+(dy*.5-44)+"px",transform:"rotate("+(-angle*.8)+"deg) scale(1.07)",opacity:1,offset:.44},
      {translate:"0 -6%",transform:"rotate(1deg) scale(1.02)",offset:.81},
      {translate:"none",transform:"none"}
    ];
    dest.animate(frames,{duration:reverse?390:465,easing:"cubic-bezier(.18,.64,.33,1)"});
  }
  function animateInsert(slot,key,origin,from) {
    if(reduced())return;
    const target=find("list").querySelector('[data-pocket="'+slot+'"]');
    if (!target) return;
    if (key) {
      slideCard(origin,target.querySelector(".uv-card"));
      if (from!==undefined && from!==slot) {
        const swap=find("list").querySelector('[data-pocket="'+from+'"] .uv-card');
        slideCard(target.getBoundingClientRect(),swap);
      }
    } else if (tray==="box") {
      // Animate the holder. Its inner print is rendered at twice the display size.
      slideCard(origin,find("deck").querySelector(".uv-draw"),true);
    }
  }
  function bindTable() {
    // The clear margins around the binder are also playmat.
    // A captured card drag can finish with a click targeted at the table.
    const main=find("main");
    const onMat=target=>target.matches("[data-v-main],[data-v-list],.uv-ledger");
    let matPress=null;
    main.addEventListener("pointerdown",e=>{
      matPress=(tray==="cards" || tray==="rewards" || tray==="journal") && e.isPrimary && e.button===0 && onMat(e.target)
        ? {tray,x:e.clientX,y:e.clientY} : null;
    });
    main.addEventListener("pointercancel",()=>{matPress=null;});
    main.addEventListener("click",e=>{
      const start=matPress;
      matPress=null;
      if(!start || tray!==start.tray || !onMat(e.target) || Math.hypot(e.clientX-start.x,e.clientY-start.y)>=6)return;
      if(tray==="rewards")closeRewards();
      else if(tray==="journal")closeJournal();
      else closeStash();
    });
    find("packpile").onclick=e=>{
      const stack=e.target.closest("[data-stack-open]");
      if(stack)unseal();
    };
    find("priorcard").onclick=()=>showBox(-1);
    find("boxnext").onclick=()=>showBox(1);
    find("stashopen").onclick=find("deck").onclick=()=>openStash();
    find("stashopen").onpointerenter=()=>{
      void warmTable();
      if(!effectsOff() && (!spareFilm || spareFilm.gl.isContextLost()))void prepareFilm();
    };
    find("deck").onwheel=e=>{
      if(!e.deltaY || loose.length<2)return;
      e.preventDefault();
      const t=performance.now();
      if(t-(showBox.last||0)<160)return;
      showBox.last=t;
      showBox(Math.sign(e.deltaY));
    };
    bindPageTurns();
  }

  // Each pocket column stays rigid. The transparent seam between them can
  // flex as the sheet travels over the rings. The verso contains real slots.
  let turn=null,pageGrip=null;
  let extraSpread=null;
  const spreadIndex=()=>binder.spreads.indexOf(spreadStart(pocket));
  function stopTurn() {
    const id=pageGrip?.id;
    pageGrip=null;
    if(id!=null && find("list").hasPointerCapture(id))find("list").releasePointerCapture(id);
    if (!turn) return;
    cancelAnimationFrame(turn.frame);
    for(const track of turn.tracks||[])track.cancel();
    turn.solid?.close();
    find("main").classList.remove("uv-turning");
    turn=null;
  }
  function beginTurn(n) {
    const current=spreadIndex();
    if (closedBook || turn || find("list").querySelector(".uv-lid") || !Number.isInteger(n) || n<0 || n>=find("spread").options.length || n===current) return false;
    if (instantTurns()) { pocket=binder.spreads[n];drawBinder();return false; }
    hideHint();
    const dir=n>current ? 1 : -1;
    const list=find("list"), book=list.querySelector(".uv-spread");
    const [left,right]=book.querySelectorAll(".uv-leaf");
    const front=dir>0?right:left;
    // Both sides of the moving page, if they are printed already.
    const size=bookSize(book),far=dir>0?4:0,ready=!effectsOff() && window.SSEBook?.ready;
    const faces=ready?[binder.spreads[current]+far,binder.spreads[n]+4-far].map(start=>leafPrints.get(leafSign(start,size))):[];
    // Use the page plane, before the perspective transform of the table.
    const span=right.offsetLeft+right.offsetWidth-left.offsetLeft;
    const gap=(right.offsetLeft-left.offsetLeft-left.offsetWidth)/2,w=left.offsetWidth/2;
    const layer=document.createElement("div");
    layer.className="uv-flight";
    layer.inert=true;
    layer.style.cssText="left:"+left.offsetLeft+"px;top:"+left.offsetTop+"px;width:"+span+"px;height:"+left.offsetHeight+"px;perspective:"+span*3.7+"px";
    book.appendChild(layer);
    const base=binder.spreads[n];
    const buffer=document.createElement("template");
    buffer.innerHTML=leaf(base)+leaf(base+4);
    const [newLeft,newRight]=buffer.content.children;
    const reverse=dir>0?newLeft:newRight;
    const reveal=dir>0?newRight:newLeft;
    const old=dir>0?left:right,spine=book.querySelector(".uv-spine"),spineTop=spine?spine.offsetTop-left.offsetTop-1:0;
    front.replaceWith(reveal);
    const pieces=[];
    const frontCards=Array.from(front.children), backCards=Array.from(reverse.children);
    for (let i=0;i<2;i++) {
      const strip=document.createElement("div");
      strip.className="uv-panel";
      strip.style.cssText=(dir>0?"left":"right")+":50%;width:"+w+"px;transform-origin:"+(dir>0?"left":"right")+" center";
      for (const back of [false,true]) {
        const col=(dir>0)!==back ? i : 1-i, cards=back?backCards:frontCards;
        const face=document.createElement("div");
        face.className="uv-leaf uv-piece "+(col?"uv-east":"uv-west")+(back?" uv-obverse":"");
        face.append(cards[col],cards[col+2]);
        if(!i && spine)threadPage(face,spine,{inner:(dir>0)!==back?"left":"right",wide:spine.offsetWidth,top:spineTop});
        strip.appendChild(face);
      }
      layer.appendChild(strip);
      pieces.push(strip);
    }
    for(const parent of [reveal,layer])for(const node of parent.querySelectorAll("[data-uv-id]")){
      if(!node.querySelector(".uv-jacket"))wearSleeve(node,binder.slots.get(Number(node.dataset.pocket)));
    }
    find("main").classList.add("uv-turning");
    const draw=turn={target:n,dir,w,gap,reveal,old,pieces,layer,t:0,frame:0};
    applyPrints(list);
    if(faces[0] && faces[1]){
      const box=getComputedStyle(old);
      draw.solid=window.SSEBook.page(layer,{front:faces[0],back:faces[1],frontLayers:pageLayers(frontCards),backLayers:pageLayers(backCards),
        dir,gap,w:parseFloat(box.width),h:parseFloat(box.height),span,lost:()=>{solidFaults++;layer.classList.remove("uv-solid-flight");draw.solid=null;}});
      layer.classList.toggle("uv-solid-flight",!!draw.solid);
    }
    poseTurn(draw,0);
    return true;
  }
  // A foil on the moving page has just been printed.
  function inkFlight(plate){
    const run=turn;
    if(run?.solid && run.layer.contains(plate))run.solid.touch(()=>{if(turn===run)poseTurn(run,run.t);});
  }
  function poseTurn(run,t) {
    run.t=t;
    if(run.cover){
      for(const track of run.tracks)track.currentTime=t*540;
      return;
    }
    run.reveal.style.setProperty("--cast",String(.82*(1-Math.min(t*1.65,1))));
    run.old.style.setProperty("--cast",String(.78*Math.max(0,1-(1-t)*1.65)));
    if(run.solid)return run.solid.pose(t,run.grabY||0);
    const a=Math.PI*t, lift=Math.sin(a), bend=(.22+.09*Math.abs(run.grabY||0))*lift, direction=run.dir;
    // Lift the edge nearest the hand. Keep the two pocket columns joined.
    run.layer.style.transform="rotateX("+((run.grabY||0)*lift*5)+"deg)";
    let x=run.gap*Math.cos(a), z=run.gap*lift;
    for(let i=0;i<2;i++){
      const angle=a+(i?bend:-bend), strip=run.pieces[i];
      strip.style.transform="translate3d("+(direction*x)+"px,0,"+z+"px) rotateY("+(-direction*angle)+"rad)";
      strip.style.setProperty("--flash",(.28*Math.sin(angle)**2).toFixed(3));
      strip.style.setProperty("--shine-x",(t*130-15)+"%");
      x+=run.w*Math.cos(angle);
      z+=run.w*Math.sin(angle);
    }
  }
  function settleTurn(commit) {
    const run=turn;
    if(!run)return;
    cancelAnimationFrame(run.frame);
    const start=performance.now(), from=run.t, to=commit?1:0;
    const duration=180+530*Math.abs(from-to);
    function frame(now){
      if(turn!==run)return;
      const t=clamp01((now-start)/duration);
      const eased=from>0 ? 1-Math.pow(1-t,2.3) : t*t*(3-2*t);
      poseTurn(run,from+(to-from)*eased);
      if(t<1){run.frame=requestAnimationFrame(frame);return;}
      if(commit && run.cover){
        closedBook=!closedBook;
        tray="box";
      }else if(commit)pocket=binder.spreads[run.target];
      drawBinder();
    }
    run.frame=requestAnimationFrame(frame);
  }
  function goSpread(n) {
    if (beginTurn(n)) settleTurn(true);
  }
  function bindPageTurns(){
    const list=find("list");
    list.tabIndex=-1;
    // Ignore touchpad inertia and let text fields, menus and the stash scroll normally.
    let wheelDelta=0,lastWheel=-Infinity,lastFlip=-Infinity;
    list.addEventListener("wheel",e=>{
      if(closedBook || shop || view || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
          !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY) ||
          e.target.closest("input,select,textarea,dialog") || !e.target.closest(".uv-spread,.uv-flight,.uv-index-tab"))return;
      e.preventDefault();
      const now=performance.now();
      if(now-lastWheel>140 || wheelDelta*e.deltaY<0)wheelDelta=0;
      lastWheel=now;
      if(turn || dragging || pageGrip || now-lastFlip<220)return;
      wheelDelta+=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?100:1);
      if(Math.abs(wheelDelta)<32)return;
      const next=spreadIndex()+Math.sign(wheelDelta);
      wheelDelta=0;
      if(next<0 || next>=binder.spreads.length)return;
      lastFlip=now;
      goSpread(next);
    },{passive:false});
    let suppress=false;
    // Only the hardware catches this moving reflection. Leave no idle animation.
    let metalFrame=0, pointer=null, litTab=null;
    function dimTab(){
      if(litTab)litTab.style.removeProperty("--tab-light");
      litTab=null;
    }
    function leaveMetal(){
      cancelAnimationFrame(metalFrame);metalFrame=0;pointer=null;dimTab();
    }
    list.addEventListener("pointerenter",primePages);
    list.addEventListener("pointerleave",leaveMetal);
    list.addEventListener("pointercancel",leaveMetal);
    list.addEventListener("pointermove",event=>{
      if(effectsOff() || event.pointerType==="touch")return leaveMetal();
      pointer=event;
      if(metalFrame)return;
      metalFrame=requestAnimationFrame(()=>{
        metalFrame=0;
        if(!list.isConnected)return;
        const e=pointer;
        const tab=e.target.closest(".uv-index-tab");
        if(tab!==litTab)dimTab();
        const edge=e.target.closest(".uv-page-edge");
        if(edge && !pageGrip){
          const r=edge.getBoundingClientRect();
          edge.style.setProperty("--edge-y",(100*clamp01((e.clientY-r.top)/r.height)).toFixed(1)+"%");
          return;
        }
        if(tab){
          const box=tab.getBoundingClientRect();
          if(!box.width || !box.height)return;
          const x=clamp01((e.clientX-box.left)/box.width),y=clamp01((e.clientY-box.top)/box.height);
          litTab=tab;
          tab.style.setProperty("--tab-x",(x*100).toFixed(1)+"%");
          tab.style.setProperty("--tab-y",(y*100).toFixed(1)+"%");
          tab.style.setProperty("--tab-light",(.76-.35*y).toFixed(2));
          return;
        }
        const r=list.getBoundingClientRect();
        if(!r.width || !r.height)return;
        const u=clamp01((e.clientX-r.left)/r.width),v=clamp01((e.clientY-r.top)/r.height);
        const shine=Math.round(12+65*u+11*v)+"%";
        for(const hardware of list.querySelectorAll(".uv-spine,.uv-ridge,.uv-caps,.uv-bound-edge")){
          if(hardware.style.getPropertyValue("--gleam")!==shine)hardware.style.setProperty("--gleam",shine);
        }
      });
    });
    list.addEventListener("pointerdown",e=>{
      suppress=false;
      if(!e.isPrimary || e.button!==0 || turn || dragging || pageGrip || list.querySelector('.uv-lid') || view || shop)return;
      const cover=e.target.closest("[data-v-unfold]");
      const spread=e.target.closest(".uv-spread");
      if(!cover && (!spread || e.target.closest("[data-uv-id],.uv-spine")))return;
      const area=(cover||spread).getBoundingClientRect();
      const x=(e.clientX-area.left)/area.width;
      const dir=cover || x>.5?1:-1;
      const target=spreadIndex()+dir;
      const folding=!!cover || target<0;
      if(!folding && target>=find("spread").options.length)return;
      // The outer margin handles the page even beside a full pocket.
      // A click still turns the page or selects an empty pocket.
      pageGrip={id:e.pointerId,x:e.clientX,y:e.clientY,dir,target,folding,
        travel:area.width*(cover ? .85 : folding ? .56 : .59),
        edge:!!e.target.closest("[data-turn]"),
        grabY:2*clamp01((e.clientY-area.top)/area.height)-1};
      e.target.setPointerCapture(e.pointerId);
    });
    list.addEventListener("pointermove",e=>{
      const g=pageGrip;
      if(!g || e.pointerId!==g.id)return;
      const dx=(g.x-e.clientX)*g.dir;
      if(!g.moved){
        if(dx<6 || dx<Math.abs(e.clientY-g.y)*.65)return;
        if(!e.buttons){pageGrip=null;return;}
        g.moved=suppress=true;
        list.focus({preventScroll:true});
        list.setPointerCapture(g.id);
        hideHint();
        if(!instantTurns()){
          if(g.folding){
            const tracks=positionBook(true,true);
            turn={cover:true,tracks,t:0,frame:0};
            find("main").classList.add("uv-turning");
          }else if(!beginTurn(g.target)){pageGrip=null;return;}
          turn.grabY=g.grabY;
        }
      }
      g.progress=clamp01(dx/g.travel);
      if(turn)poseTurn(turn,g.progress);
    });
    const drop=e=>{
      const g=pageGrip;
      if(!g || e.pointerId!==g.id || (e.type==="lostpointercapture" && g.moved && e.target!==list))return;
      pageGrip=null;
      if(!g.moved)return;
      const commit=e.type==="pointerup" && (g.folding ? g.progress>=.4 :
        (g.x-e.clientX)*g.dir>=Math.min(g.edge?76:114,g.travel*.32));
      if(turn)settleTurn(commit);
      else if(commit){
        if(g.folding)toggleBook();
        else goSpread(g.target);
      }
    };
    for(const event of ["pointerup","pointercancel","lostpointercapture"])list.addEventListener(event,drop);
    window.addEventListener("blur",()=>{if(pageGrip)drawBinder();});
    list.addEventListener("click",e=>{
      if(suppress && e.detail){suppress=false;e.preventDefault();e.stopImmediatePropagation();return;}
      const edge=e.target.closest("[data-turn]");
      if(edge && !turn){
        const target=spreadIndex()+Number(edge.dataset.turn);
        if(target<0)toggleBook();
        else goSpread(target);
      }
    },true);
    dialog.addEventListener("keydown",e=>{
      if(find("stashprompt").open || find("pricepanel").matches(":popover-open") || closedBook || find("main").hidden || shop || sleeveDrag || e.target.matches("input,select,textarea"))return;
      if(e.key==="ArrowLeft" || e.key==="ArrowRight"){
        e.preventDefault();
        if(!turn)goSpread(spreadIndex()+(e.key==="ArrowRight"?1:-1));
      }
    });
  }

  // Capture the card inside the playmat. Only a pointer release over another
  // pocket or the box commits a move. A short click inspects the card.
  function releaseGrip() {
    const grip=dragging;
    if (!grip) return;
    dragging=null;
    const main=find("main");
    if (main.hasPointerCapture(grip.id)) main.releasePointerCapture(grip.id);
    grip.home.classList.remove("uv-lifted");
    grip.over?.classList.remove("uv-dropzone");
    if (grip.card) {
      press?.clear(grip.card);
      grip.card.remove();
    }
  }
  function bindPickup(main) {
    main.addEventListener("pointerdown",event=>{
      if(event.ctrlKey || closedBook || binder.filtered || turn || pageGrip || dragging || !event.isPrimary || event.button!==0)return;
      const home=event.target.closest("[data-print-key],[data-pocket]");
      if(!home)return;
      const key=home.dataset.printKey || binder.slots.get(Number(home.dataset.pocket));
      const from=home.hasAttribute("data-pocket")?Number(home.dataset.pocket):null;
      if(binder.prints.has(key))dragging={id:event.pointerId,x:event.clientX,y:event.clientY,key,home,from};
    });
    main.addEventListener("pointermove",event=>{
      const g=dragging;
      if(!g || g.id!==event.pointerId)return;
      if(!g.card){
        if (Math.hypot(event.clientX-g.x,event.clientY-g.y)<6)return;
        const row=binder.prints.get(g.key);
        if(!row || !g.home.isConnected || !event.buttons)return releaseGrip();
        main.setPointerCapture(g.id);
        hideHint();
        g.home.classList.add("uv-lifted");
        g.bounds=main.getBoundingClientRect();
        g.scale=main.offsetWidth/g.bounds.width;
        const width=main.querySelector(".uv-pocket").offsetWidth;
        g.card=document.createElement("div");
        g.card.className="uv-pickup";
        g.card.style.width=width+"px";
        g.card.setAttribute("aria-hidden","true");
        g.card.innerHTML=card(row.item,row.rank,true);
        main.appendChild(g.card);
        wearSleeve(g.card,g.key);
        applyPrints(g.card);
      }
      const x=(event.clientX-g.bounds.left)*g.scale, y=(event.clientY-g.bounds.top)*g.scale;
      g.card.style.transform="translate3d("+x+"px,"+y+"px,0) translate(-50%,-53%) rotate("+(reduced()?0:Math.max(-7,Math.min(7,(event.clientX-g.x)/45)))+"deg)";
      if(g.card.querySelector(".uv-jacket"))trackReflection(g.card,event,g.bounds);
      const under=document.elementFromPoint(event.clientX,event.clientY);
      const dest=under?.closest("[data-pocket]") || (g.from!==null && under?.closest("[data-v-tray],[data-v-stash]")) || null;
      if(g.over!==dest) {
        g.over?.classList.remove("uv-dropzone");
        g.over=dest;
        g.over?.classList.add("uv-dropzone");
      }
    });
    main.addEventListener("pointerup",event=>{
      const g=dragging;
      if (!g || g.id!==event.pointerId)return;
      const origin=g.card?.getBoundingClientRect();
      const dest=document.elementFromPoint(event.clientX,event.clientY);
      releaseGrip();
      if (!origin || !dest) return;
      const slot=dest.closest("[data-pocket]");
      if(slot && slot!==g.home)commitPocket(Number(slot.dataset.pocket),g.key,origin,g.from);
      else if(g.from!==null && dest.closest("[data-v-tray],[data-v-stash]"))commitPocket(g.from,null,origin);
    });
    for (const name of ["pointercancel","lostpointercapture"]) main.addEventListener(name,e=>{
      if(dragging?.id===e.pointerId)releaseGrip();
    });
    window.addEventListener("blur",()=>{releaseGrip();leaveHover();if(tooltipTarget)hideHint();});
  }
  function createCollection() {
    if(!pool)loadCatalog();
    const types = [...new Set(catalogue.map(item=>item.type))].sort();
    dialog = document.createElement("section");
    onCardVisibility(syncCardVisibility);
    dialog.id = "unique-vault";
    syncTurns();
    motionPreference.addEventListener("change",syncTurns);
    dialog.setAttribute("aria-labelledby","unique-vault-heading");
    dialog.innerHTML = `
      <svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute;pointer-events:none" xmlns="http://www.w3.org/2000/svg"><defs><filter id="uv-copper-black" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues="0.0196 0.0314 0.0706 0.1373 0.2196 0.3490 0.5059 0.6078 0.7294 0.8471 0.9059 0.9843 1.0000"/><feFuncG type="table" tableValues="0.0235 0.0314 0.0706 0.1098 0.1451 0.2078 0.2824 0.3451 0.4157 0.5098 0.6118 0.7608 0.9412"/><feFuncB type="table" tableValues="0.0275 0.0392 0.0784 0.1059 0.1216 0.1451 0.1882 0.2275 0.2667 0.3412 0.4314 0.5882 0.8196"/></feComponentTransfer></filter></defs></svg>
      <header class="uv-head">
        <div><div class="uv-label">Path of Exile 2</div><h2 id="unique-vault-heading">Card collection</h2></div>
        <div class="uv-tabs uv-modes" role="group" aria-label="Card view">
          <button type="button" data-v-rewards aria-controls="uv-rewards" aria-expanded="false" aria-pressed="false"><svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8h20v4H2zM4 12v9h16v-9M12 8v13M12 8C-1 7 8-4 12 8c4-12 13-1 0 0Z"/></svg>Rewards <b data-v-rewardnew hidden aria-label="New rewards available">New</b><b data-v-rewardcount hidden></b></button>
          <button type="button" data-v-journal aria-controls="uv-journal" aria-expanded="false" aria-pressed="false"><svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM5 19a2 2 0 0 1 2-2h12M9 7h6M9 11h4"/></svg>Journal</button>
          <button type="button" data-v-shopopen aria-haspopup="dialog"><svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v10h16V10M2 9l3-6h14l3 6c0 4-5 4-5 0 0 4-5 4-5 0 0 4-5 4-5 0 0 4-5 4-5 0ZM9 20v-6h6v6"/></svg>Shop</button>
          <button type="button" data-v-lobbyopen><svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l4 1 10 11-2 2L4 7zM21 3l-4 1-5 5.500M9.500 12.500L7 15l2 2 2.500-2.500M4.500 14.500l5 5M19.500 14.500l-5 5M7 17l-4 4M17 17l4 4"/></svg>Raid Boss</button>
          <button type="button" data-v-walletopen aria-haspopup="dialog"><svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7V5l-2-2-13 2c-2 .3-2 3 0 3h16v12H5q-2 0-2-2V7m18 5h-6q-2 2 0 4h6"/><circle cx="16.5" cy="14" r=".5"/></svg>Wallet <b data-v-wallet></b></button>
          <button type="button" class="uv-latch" data-v-latch aria-controls="uv-book" aria-expanded="true">Close binder</button>
        </div>
        <div class="uv-binder-actions">
          <button type="button" class="uv-price-check" data-v-pricecheck popovertarget="uv-price-panel" aria-haspopup="dialog" title="View progress and upcoming price and drop rate updates">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true"><path d="M20 8a9 9 0 0 0-16-1M20 3v5h-5M4 16a9 9 0 0 0 16 1M4 21v-5h5M8 12l3 3 5-6"/></svg>
            Price check <b data-v-checkcount></b>
          </button>
        </div>
        <div class="uv-total"><b data-v-total></b><span data-v-foils></span><progress aria-label="Cards in binder" data-v-progress max="${catalogue.length}"></progress></div>
      </header>
      <div class="uv-main uv-album" data-v-main>
        <span class="uv-index-tab uv-index-worth" data-v-bookworth role="status" hidden></span>
        ${winterBough("left")}${winterBough("right")}
        <div class="uv-banner">
          <div class="uv-pack-icon" data-v-packpile></div>
          <div class="uv-pack-info"><strong data-v-boxes></strong>
            <small data-v-pilecount hidden></small>
            <button type="button" class="uv-button" data-v-refundopen aria-haspopup="dialog" hidden>Refund offer</button>
            <p class="uv-hint" data-v-notice role="status"></p>
          </div>
          <div class="uv-timed" title="One roll every ${CARD_INTERVAL/60000} minutes, including time in the tray. Each miss raises your odds until you earn a pack. Guaranteed within ${CARD_PACK_ODDS.length*CARD_INTERVAL/60000} minutes.">
            <div><span class="uv-label">Next roll</span><b data-v-timer></b></div>
            <progress data-v-timerbar aria-label="Time toward next pack roll" max="${CARD_INTERVAL}"></progress>
            <span data-v-packchance></span><br><span data-v-packstep></span>
          </div>
        </div>
        <div class="uv-ledger">
          <span data-v-guide role="status"></span>
        </div>
        <aside class="uv-tray" aria-label="Card stack" data-v-tray>
          <div class="uv-box" data-v-case>
            <button type="button" class="uv-button uv-count-action" data-v-stashopen aria-controls="uv-stash" hidden>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z"/></svg>
              Card stash <b data-v-loosecount></b>
            </button>
            <button type="button" class="uv-box-art" data-v-deck aria-controls="uv-stash" aria-label="Open card stash"></button>
            <div class="uv-box-nav">
              <button type="button" data-v-priorcard aria-label="Previous loose card">‹</button>
              <span data-v-boxindex></span>
              <button type="button" data-v-boxnext aria-label="Next loose card">›</button>
            </div>
            <strong data-v-boxname></strong><small data-v-boxfinish></small>
          </div>
        </aside>
        <aside class="uv-stash uv-rewards" id="uv-rewards" data-v-rewardpanel aria-labelledby="uv-reward-title" hidden>
          <div class="uv-stash-head"><h3 id="uv-reward-title">Rewards</h3>
            <span data-v-claimed></span><button type="button" data-v-rewardclose aria-label="Close rewards">×</button>
          </div>
          <div class="uv-reward-codes">
            <form class="uv-redeem" data-v-welcome>
              <input data-v-welcomecode aria-label="Reward code" aria-describedby="uv-code-note" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Enter code">
              <button class="uv-button uv-open" type="submit">Redeem</button>
              <span id="uv-code-note" data-v-welcomenote role="status"></span>
            </form>
            <section class="uv-giveaways" data-v-giveaways hidden>
              <h4>New rewards available</h4>
              <div data-v-gifts></div>
            </section>
          </div>
          <div class="uv-runtime" data-v-runtime></div>
          <div class="uv-wardrobe" data-v-wardrobe></div>
          <p data-v-rewardnote role="status"></p>
        </aside>
        <aside class="uv-stash uv-rewards uv-journal" id="uv-journal" data-v-journalpanel aria-labelledby="uv-journal-title" hidden>
          <div class="uv-stash-head"><h3 id="uv-journal-title">Journal</h3>
            <span data-v-journalsummary></span><button type="button" data-v-journalclose aria-label="Close journal">×</button>
          </div>
          <div class="uv-tabs uv-stash-tabs" role="group" aria-label="Journal section">
            <button type="button" data-journal-tab="collection" aria-pressed="true">Collection</button>
            <button type="button" data-journal-tab="sets" aria-pressed="false">Sets</button>
            <button type="button" data-journal-tab="history" aria-pressed="false">Pull history</button>
          </div>
          <div class="uv-journal-body" data-v-journalbody></div>
        </aside>
        <div class="uv-list" id="uv-book" data-v-list aria-label="Unique items">
          <div class="uv-bookbar" data-v-booknav role="group" aria-label="Binder tabs">
            <div class="uv-book-pages" role="group" aria-label="Pages and filters">
              <div class="uv-turnleaf uv-index-tab">
                <button type="button" data-v-earlier aria-label="Previous binder pages">‹</button>
                <select data-v-spread aria-label="Binder pages"></select>
                <button type="button" data-v-later aria-label="Next binder pages">›</button>
              </div>
              <label class="uv-index-tab uv-index-price">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4h7l7 7-6 6-8-7z"/><circle cx="7" cy="8" r="1.3"/></svg>
                <select data-v-bookprice aria-label="Sort by sell value" title="Sell value including foil bonuses">
                  <option value="high">Highest</option><option value="" selected>All</option><option value="low">Lowest</option>
                </select>
              </label>
              <label class="uv-index-tab uv-index-foil">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 2c0 6-1 7-6.5 8C7 11 8 12 8 18c1-6 2-7 7-8-5-1-6-2-7-8Z"/><path d="M15 1v6m-3-3h6m-2 9v5m-2.5-2.5h5"/></svg>
                <select data-v-bookfinish aria-label="Filter by foil finish">
                  <option value="">All finishes</option><option value="foil">Any foil</option>
                  <option value="mirror">Mirror foil</option>
                  ${finishes.map(f=>'<option value="'+f.id+'">'+f.name+'</option>').join("")}
                </select>
              </label>
            </div>
            <div class="uv-book-filters" role="group" aria-label="Search and stash">
              <button class="uv-index-tab uv-index-reset" type="button" data-v-bookclear title="Clear filters and return to your page" hidden></button>
              <label class="uv-index-tab uv-index-search">
                <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><path d="m12.2 12.2 5 5"/></svg>
                <input type="search" data-v-booksearch aria-label="Search binder" placeholder="Search binder" spellcheck="false" autocomplete="off">
              </label>
              <button type="button" class="uv-index-tab uv-index-stash" data-v-stashall aria-label="Send all to card stash" title="Send all binder cards to the card stash" aria-haspopup="dialog">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 9v8h14V9M2 6h16v3H2zM8 12h4"/></svg>
                <span>Send all<span> to stash</span></span>
              </button>
            </div>
          </div>
          <div data-v-sheets></div>
        </div>
        <div class="uv-stash-peek" data-v-peek aria-hidden="true" hidden></div>
        <aside class="uv-stash" id="uv-stash" aria-labelledby="uv-drawer-title" data-v-stash hidden>
          <div class="uv-stash-head">
            <h3 id="uv-drawer-title" data-v-drawertitle>Card stash</h3>
            <span data-v-stashcount></span>
            <button type="button" data-v-stashclose aria-label="Close card stash">×</button>
          </div>
          <div class="uv-tabs uv-stash-tabs" data-v-checktabs role="group" aria-label="Binder collection" hidden>
            <button type="button" data-uv-filter="owned">In binder</button>
            <button type="button" data-uv-filter="missing">Missing</button>
            <button type="button" data-uv-filter="all">All</button>
            <button type="button" data-uv-filter="wanted" title="Cards on your wishlist">★ Wanted</button>
          </div>
          <div class="uv-filter">
            <div class="uv-stash-search">
              <input type="search" data-v-search placeholder="Find a card…" aria-label="Find a card" autocomplete="off">
              <div data-v-stashsort role="group" aria-label="Sort card stash">
                <button type="button" class="uv-button" data-sort="price" aria-pressed="false" title="Highest price first">Price <span>↕</span></button>
                <button type="button" class="uv-button" data-sort="foil" aria-pressed="false" title="Foils first">Foil <span>↕</span></button>
              </div>
            </div>
            <div class="uv-filing" data-v-filing role="group" aria-label="Organise matching cards in the stash">
              <button type="button" class="uv-button uv-count-action" data-file="place"
                title="File the best regular copy and a separate Vampire Foil for each matching card. Only empty pockets are filled.">
                ${bookIcon} Auto-place <b>0</b>
              </button>
              <button type="button" class="uv-button uv-count-action" data-file="upgrade"
                title="Replace matching Standards with your best non-Vampire foils. The Standards go back to the stash.">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 13l8-8 8 8M4 20l8-8 8 8"/></svg>
                Upgrade Standard <b>0</b>
              </button>
            </div>
            <select data-v-type aria-label="Item type" hidden><option value="">All types</option>${types.map(type=>`<option value="${esc(type)}">${esc(type)}</option>`).join("")}</select>
            <select data-v-stashgroup aria-label="Binder finish" hidden>
              <option value="">All finishes</option>
              ${finishes.map(f=>`<option value="${f.id}">${f.name}</option>`).join("")}
              <option value="mirror">Mirror foil</option>
              <option value="foil">All foils</option>
            </select>
          </div>
          <div class="uv-stash-grid uv-binder" data-v-owned aria-label="Card stacks"></div>
          <div class="uv-stash-nav" data-v-stashnav hidden>
            <div class="uv-pages"><button type="button" data-v-prev aria-label="Previous page">‹</button><span data-v-range aria-live="polite"></span><button type="button" data-v-next aria-label="Next page">›</button></div>
          </div>
        </aside>
      </div>
      <section class="uv-rates" data-v-rates hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-return>Back to shop</button>
          <h3>Drop rates</h3>
        </div>
        <div class="uv-rate-table">
          <div class="uv-rate-packs" data-v-ratepacks role="group" aria-label="Choose a pack to see its drop rates">
            ${offers.map(p=>`<button type="button" class="uv-button" data-rate-pack="${p.id}">
              ${rateArt(p)}
              <span>${p.name}<b data-rate-price></b></span></button>`).join("")}
          </div>
          <div class="uv-rate-info">
            <span data-v-ratecontents></span>
            <label data-v-ratecurrency hidden>Currency
              <select data-v-rateunit>${units.map(u=>`<option value="${u}"${u==="divine"?" selected":""}>${esc(currency(u).name)}</option>`).join("")}</select>
            </label>
          </div>
          <div class="uv-highlights" data-v-highlights aria-live="polite"></div>
          <p class="uv-rate-note" data-v-ratefinish role="status"></p>
          <details data-v-ratedetails>
            <summary>Details · <span data-v-detailname></span></summary>
            <p class="uv-pack-rules" data-v-drawnote></p>
            <div class="uv-rate-overview" data-v-rateoverview>
              <strong data-v-ratetotal></strong><span data-v-oddsrule></span><strong data-v-highrate></strong>
            </div>
            <div class="uv-brackets">
              <div data-v-bands></div><div data-v-divbands></div>
            </div>
          </details>
          <details data-v-bonusroll>
            <summary>Bonus currency · One separate roll per pack</summary>
            <p class="uv-pack-rules">Standard, Exalt, Divine and Mirror each include one independent currency card. Item boosts and foil odds do not affect this roll.</p>
            <div data-v-currencyodds></div>
          </details>
          <details>
            <summary>Compare foil rates by pack and slot</summary>
              <table class="uv-pack-rates" aria-label="Item finish odds by pack">
                <thead><tr><th>Item odds</th><th>Slot</th><th>Standard</th><th>Any foil</th><th>Special Holofoil</th></tr></thead>
                <tbody data-v-packrates></tbody>
              </table>
              <p class="uv-pack-rules">Any foil includes Special and Vampire Foils. The first 9 Standard, CoW and Exalt items and the first 8 Divine items are non-foil. Specials have a separate pool and do not use regular item weights.</p>
          </details>
          <details>
            <summary>Timed packs, duplicate trades and daily spin</summary>
              <dl class="uv-rate-summary">
                <dt>Earn a pack</dt><dd>One roll every ${CARD_INTERVAL/60000} min with Cards enabled, including idle time. A pack is guaranteed within ${CARD_PACK_ODDS.length*CARD_INTERVAL/60000} min.</dd>
                <dt>Roll chances</dt><dd>${CARD_PACK_ODDS.map(packPercent).join(" → ")}<br>Each miss raises the odds. A winning roll resets them.</dd>
                <dt>Trade 5 spares</dt><dd>Value-based odds · ${TRADE_FOIL_CHANCE*100}% foil · Special <span data-v-tradesp></span></dd>
                <dt>Daily spin</dt><dd>${wheelPrizes.map(p=>p.chance+"% "+p.name.replace(" Pack","")).join(" · ")}</dd>
              </dl>
          </details>
          <p data-v-basis></p>
        </div>
      </section>
      <dialog class="uv-shop uv-trade" data-v-trade aria-labelledby="uv-trade-heading">
        <header>
          <div><div class="uv-label">SSE · Card collection</div><h3 id="uv-trade-heading">Trade duplicates</h3></div>
          <button type="button" class="uv-back" data-v-exit>Back to shop</button>
          <span data-v-available></span>
          <button type="button" class="uv-shopclose" data-v-tradeclose aria-label="Close trade">×</button>
        </header>
        <div class="uv-counter">
          <div class="uv-stock">
            <div class="uv-pickers">
              <input type="search" placeholder="Search spares" aria-label="Search spare cards" data-v-lookup autocomplete="off">
              <select data-v-sort aria-label="Sort spares by trade value">
                <option value="high">Highest price</option>
                <option value="low">Lowest price</option>
              </select>
            </div>
            <div class="uv-spares" data-v-spares></div>
            <p class="uv-empty" data-v-empty hidden></p>
          </div>
          <div class="uv-order">
            <div class="uv-receipt"><h3 data-v-selected aria-live="polite"></h3><div class="uv-pick-tools">
              <button type="button" class="uv-button uv-open" data-v-autoadd title="Fill the empty slots with your cheapest duplicates. Standards are used before foils. A search limits what it picks.">Auto add</button>
              <button type="button" class="uv-tool" data-v-reset>Clear</button></div></div>
            <div class="uv-picks" data-v-picks></div>
            <div class="uv-payoff" aria-live="polite">
              <div><strong data-v-tradevalue></strong><span>${TRADE_FOIL_CHANCE*100}% foil</span></div>
              <div data-v-tradeodds title="Chance of a regular item at or above each market price, before foil bonuses"></div>
            </div>
            <p class="uv-warning" data-v-warning role="status"></p>
            <button type="button" class="uv-button uv-open" data-v-review>Review trade</button>
            <div class="uv-verify" data-v-verify hidden>
              <button type="button" class="uv-button uv-open" data-v-confirm>Confirm trade</button>
              <button type="button" class="uv-button" data-v-edit>Edit</button>
            </div>
          </div>
        </div>
        ${cardFrame}
      </dialog>
      <div class="uv-price-panel" data-v-pricepanel popover="auto" role="dialog" id="uv-price-panel" aria-labelledby="uv-price-title">
        ${cardFrame}
        <header>
          <h3 id="uv-price-title">Price check</h3>
          <button type="button" class="uv-button" popovertarget="uv-price-panel" popovertargetaction="hide" aria-label="Close price check">×</button>
        </header>
        <div class="uv-price-heading"><span data-v-checkstate></span><b data-v-tradeprogress></b></div>
        <progress data-v-tradebar max="100" value="0" aria-label="Price check progress"></progress>
        <dl>
          <dt>poe.ninja <small>Hourly</small></dt><dd data-v-nextninja></dd>
          <dt>Missing items <small>Trade · 4h</small></dt><dd data-v-nexttrade></dd>
          <dt>Drop rates <small>On new prices</small></dt><dd data-v-nextodds></dd>
        </dl>
      </div>
      <dialog class="uv-sound-panel uv-stash-prompt" data-v-stashprompt aria-labelledby="uv-stash-title" aria-describedby="uv-stash-question">
        ${cardFrame}
        <h3 id="uv-stash-title">Send all to card stash?</h3>
        <p id="uv-stash-question" data-v-stashquestion role="status"></p>
        <div><button type="button" class="uv-button" data-v-cancelstash autofocus>Cancel</button>
          <button type="button" class="uv-button uv-open" data-v-confirmstash>Send all to stash</button></div>
      </dialog>
      <dialog class="uv-sound-panel uv-refund" data-v-refund aria-labelledby="uv-refund-title">
        ${cardFrame}
        <header><h3 id="uv-refund-title">Pack refund offer</h3>
          <button class="uv-shopclose" type="button" data-v-refundclose aria-label="Close refund offer" autofocus>×</button></header>
        <p>Return any of these packs or boxes from before the update for Divines, including free rewards. You can also keep them and open them later.</p>
        <div class="uv-refund-head"><label><input type="checkbox" data-v-refundall>Select all unlocked</label><span>Refund</span></div>
        <div data-v-refundlist></div>
        <div class="uv-refund-sum">You receive <strong data-v-refundtotal aria-live="polite"></strong></div>
        <p data-v-refundnote role="status"></p>
        <div class="uv-refund-actions"><button type="button" class="uv-button" data-v-refundcancel>Keep items</button>
          <button type="button" class="uv-button uv-open" data-v-refundaccept disabled>Review refund</button></div>
      </dialog>
      <dialog class="uv-sound-panel uv-board" data-v-board aria-labelledby="uv-board-title">
        ${cardFrame}
        <header><h3 id="uv-board-title">Leaderboard</h3>
          <button class="uv-shopclose" type="button" data-v-boardclose aria-label="Close leaderboard" autofocus>×</button></header>
        <div class="uv-board-list"><table>
            <thead data-v-boardhead><tr><th scope="col" aria-label="Place"></th><th scope="col">Player</th>${boards.map(b=>'<th scope="col"><button type="button" data-board="'+b.id+'" title="Rank by '+b.name+'">'+b.name+"</button></th>").join("")}</tr></thead>
            <tbody data-v-boardlist></tbody><tfoot data-v-boardyou></tfoot></table>
          <span data-v-boardword role="status"></span></div>
        <p data-v-boardnote></p>
      </dialog>
      <dialog class="uv-sound-panel uv-fights" data-v-fights aria-labelledby="uv-fights-title">
        ${cardFrame}
        <header><h3 id="uv-fights-title">Recent fights</h3>
          <span data-v-fightpage><button type="button" class="uv-tool" data-v-fightnewer>Newer</button><b data-v-fightplace aria-live="polite"></b><button type="button" class="uv-tool" data-v-fightolder>Older</button></span>
          <button class="uv-shopclose" type="button" data-v-fightsclose aria-label="Close recent fights" autofocus>×</button></header>
        <div data-v-fightbody></div>
      </dialog>
      <dialog class="uv-sound-panel uv-raid-tree" data-v-tree aria-labelledby="uv-tree-title">
        ${cardFrame}
        <header><h3 id="uv-tree-title">Passive tree</h3><div class="uv-tabs uv-tree-tabs" data-v-treetabs role="group" aria-label="Pages"></div><span data-v-treepoints aria-live="polite"></span>
          <button class="uv-shopclose" type="button" data-v-treeclose aria-label="Close passive tree">×</button></header>
        <div class="uv-tree-body">
          <div class="uv-tree" data-v-treemap role="group" aria-label="Passives"></div>
          <div class="uv-class" data-v-classpage hidden><div class="uv-class-list" data-v-classlist role="group" aria-label="Classes"></div>
            <section><header><span><h4 data-v-classname></h4><p data-v-classstyle></p></span><button type="button" class="uv-button" data-v-classpick></button></header>
              <div class="uv-tree uv-class-map" data-v-classmap role="group" aria-label="Class passives"></div></section></div>
          <div class="uv-tree-side">
            <div class="uv-tree-node"><div><span class="uv-tree-icon" data-v-treeicon aria-hidden="true"></span><span class="uv-tree-gem" data-v-treegem hidden></span><span><small data-v-treepath></small><h4 data-v-treename></h4></span></div>
              <p data-v-treetext></p>
              <span class="uv-tree-acts"><button type="button" class="uv-button" data-v-treeact></button><button type="button" class="uv-tool" data-v-treeout hidden>Take out</button></span><span data-v-treewhy role="status"></span></div>
            <div class="uv-tree-tray" data-v-treetray hidden><h4>Your jewels</h4><div data-v-treejewels></div></div>
            <div class="uv-tree-earn"><h4 data-v-treelevel></h4>
              <span class="uv-tree-bar" aria-hidden="true"><i data-v-treebar></i></span>
              <span data-v-treexp></span><p data-v-treenext></p></div>
            <button type="button" class="uv-tool" data-v-treereset>Reset tree</button><span data-v-treeword role="alert"></span>
          </div>
        </div>
        <div class="uv-read-note" data-v-treenote hidden></div>
      </dialog>
      <dialog class="uv-sound-panel uv-raid-tree uv-gems" data-v-gems aria-labelledby="uv-gems-title">
        <div class="uv-read-note" data-v-gemsnote hidden></div>
        ${cardFrame}
        <header><h3 id="uv-gems-title">Jewels</h3>
          <div class="uv-tabs" data-v-gemtabs role="group" aria-label="Jewels"><button type="button" data-gemtab="mine">My jewels</button><button type="button" data-gemtab="market">Market</button><button type="button" data-gemtab="trade">Trades</button></div>
          <span data-v-gemword role="status"></span>
          <button class="uv-shopclose" type="button" data-v-gemsclose aria-label="Close jewels" autofocus>×</button></header>
        <div class="uv-gem-page" data-v-gempage></div>
      </dialog>
      <dialog class="uv-sound-panel uv-won-panel" data-v-won aria-labelledby="uv-won-title">
        ${cardFrame}
        <h3 id="uv-won-title">You won!</h3><p>You helped beat the boss. Here is your loot.</p>
        <div class="uv-won" data-v-wonlist></div>
        <button type="button" class="uv-button" data-v-wonclose autofocus>Got it</button>
      </dialog>
      <dialog class="uv-sound-panel uv-raid-tree uv-profile" data-v-profile aria-labelledby="uv-profile-title">
        ${cardFrame}
        <header><span data-v-profileface></span><div class="uv-tree-earn"><h3 id="uv-profile-title" data-v-profilename></h3><h4 data-v-profilelevel></h4>
            <span class="uv-tree-bar" aria-hidden="true"><i data-v-profilebar></i></span><span data-v-profilexp></span></div><span data-v-profileword role="status"></span>
          <button class="uv-shopclose" type="button" data-v-profileclose aria-label="Close profile" autofocus>×</button></header>
        <div class="uv-tree-body">
          <div class="uv-profile-map"><div class="uv-tree" data-v-profilemap role="group" aria-label="Passives"></div>
            <div class="uv-read-note" data-v-profilenode aria-live="polite" hidden></div>
            <div class="uv-stat-details" data-v-profiledetails role="region" aria-label="Details" hidden></div>
            <div class="uv-pack-peek" data-v-profilepeek aria-hidden="true" hidden></div></div>
          <div class="uv-tree-side">
            <div class="uv-tabs uv-profile-tabs" data-v-profiletabs role="group" aria-label="Pages"><button type="button" data-tab="sheet" aria-pressed="true">Character</button><button type="button" data-tab="records" aria-pressed="false">Records</button></div>
            <div class="uv-sheet" data-v-profilesheet></div>
            <div class="uv-profile-records" data-v-profilerecords hidden>
            <section class="uv-profile-drop" data-v-profiledrop></section>
            <section class="uv-profile-packs" data-v-profilepacks></section>
            <dl data-v-profilefacts></dl></div>
            <button type="button" class="uv-button uv-open" data-v-profiletrade hidden>Trade jewels</button>
            <p data-v-profilehint></p>
          </div>
        </div>
      </dialog>
      <dialog class="uv-shop uv-pack-picker" data-v-packpicker aria-labelledby="uv-picker-title">
        <header>
          <button class="uv-back" type="button" data-v-stashback>Back to stash</button>
          <div><div class="uv-label">SSE · Card collection</div><h3 id="uv-picker-title">Pack &amp; box stash</h3></div>
          <div class="uv-tabs" aria-label="Show in stash">
            ${["All","Packs","Boxes","Locked"].map(label=>`<button type="button" data-stash-group="${label.toLowerCase()}">${label} <b></b></button>`).join("")}
          </div>
          <div class="uv-open-all"><button type="button" class="uv-button uv-open" data-v-openall title="Take your packs to the raid boss"></button></div>
          <button type="button" class="uv-shopclose" data-v-pickerclose aria-label="Close pack stash">×</button>
        </header>
        <div class="uv-pack-shelf">
          <div class="uv-shelf-list">
            <div class="uv-stack-nav" data-v-stacknav hidden>
              <button class="uv-back" type="button" data-v-stackback>All stacks</button>
              <strong data-v-stacktitle></strong>
            </div>
            <div class="uv-pack-choices" data-v-packchoices></div>
            <div class="uv-shelf-page" data-v-shelfpage hidden>
              <button class="uv-tool" type="button" data-v-shelfprev aria-label="Previous stash page">‹</button>
              <span data-v-shelflabel aria-live="polite"></span>
              <button class="uv-tool" type="button" data-v-shelfnext aria-label="Next stash page">›</button>
            </div>
          </div>
          <section class="uv-stash-preview" data-v-packdetail aria-labelledby="uv-collect-title">
            <button type="button" class="uv-tool uv-stash-inspect" data-v-packinspect>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="m12 12 6 6M5 8h6M8 5v6"/></svg>Inspect
            </button>
            <div class="uv-product-stage" data-v-packmodel></div>
            <div class="uv-preview-caption" data-v-packcaption aria-live="polite">
              <h4 data-v-packname id="uv-collect-title"></h4><p data-v-packcontents></p>
            </div>
            <div class="uv-stash-actions" data-v-stashactions>
              <button type="button" class="uv-button uv-open uv-view-stack" data-v-viewstack hidden>${viewStackLabel}</button>
              <button type="button" class="uv-button" data-v-stashhold></button>
              <button type="button" class="uv-button uv-open" data-v-stashtear></button>
            </div>
          </section>
        </div>
        <footer><button class="uv-tool" type="button" data-v-stashrefund aria-haspopup="dialog" hidden>Refund offer</button>
          <span data-v-packfeedback role="status"></span>
          <button class="uv-tool" type="button" data-v-stashpeek hidden>Inspect inside</button>
          <small>Click or drag to turn over · Odds on the back</small>
        </footer>
        ${cardFrame}
      </dialog>
      <section class="uv-cinema uv-lobby" data-v-lobby aria-labelledby="uv-lobby-title" hidden>
        <header class="uv-pack-bar">
          <span class="uv-lobby-ways"><button type="button" class="uv-back" data-v-lobbyclose>Collection</button>
            <button type="button" class="uv-tool" data-v-boardopen aria-haspopup="dialog">Leaderboard</button>
            <button type="button" class="uv-tool" data-v-treeopen aria-haspopup="dialog" hidden>Passive tree</button>
            <button type="button" class="uv-tool" data-v-gemsopen aria-haspopup="dialog" hidden>Jewels</button>
            <button type="button" class="uv-tool" data-v-profileopen aria-haspopup="dialog">Profile</button></span>
          <h3 id="uv-lobby-title">Boss of the day</h3>
          <button type="button" class="uv-tool" data-v-fightsopen aria-haspopup="dialog">Recent fights</button>
        </header>
        <div class="uv-lobby-body">
          <div class="uv-lobby-boss" data-v-lobbyboss aria-hidden="true">
            <span class="uv-raid-face"><i></i><b></b></span></div>
          <section class="uv-raid-top uv-lobby-plate" aria-label="Boss"><strong data-v-lobbyname></strong>
            <span class="uv-raid-bar" data-v-lobbyhealth aria-hidden="true"><i></i></span>
            <span class="uv-raid-facts"><span data-v-lobbyleft></span><span class="uv-raid-time" data-v-lobbytime></span><span class="uv-raid-loot" role="img" data-v-lobbyloot></span></span></section>
          <div class="uv-lobby-panels">
            <section class="uv-lobby-party" aria-labelledby="uv-lobby-party"><h4 id="uv-lobby-party"><i class="uv-step" aria-hidden="true">1</i><span data-v-partytitle>Team up</span> <small data-v-partymaybe>optional</small><em data-v-partycount></em></h4>
              <div class="uv-party-room" data-v-partyroom hidden><span>Anyone can join.</span><button type="button" class="uv-tool" data-v-partyleave>Leave</button></div>
              <ul data-v-lobbyseats></ul>
              <button type="button" class="uv-tool uv-party-skip" data-v-partyskip hidden>Start without them</button>
              <div class="uv-bonus" data-v-lobbyalone></div>
              <div class="uv-party-join" data-v-partyjoin><button type="button" class="uv-button uv-open" data-v-partyopen>Create a party</button></div>
              <p class="uv-party-word" data-v-partyword role="status"></p>
              <div class="uv-rooms" data-v-rooms hidden><h4>Open parties</h4><ul data-v-roomlist></ul></div>
              <div class="uv-lobby-day" data-v-lobbyday>
                <form class="uv-raid-name" data-v-namebox hidden><label for="uv-raid-name">Choose your name</label>
                  <span><input id="uv-raid-name" data-v-raidname maxlength="20" autocomplete="off" spellcheck="false" placeholder="Exile" aria-describedby="uv-name-hint">
                  <button type="submit" class="uv-button" data-v-namesave>Save</button></span>
                  <small id="uv-name-hint">Others see it with your level and cards. You can only set it once.</small><p data-v-nameword role="status"></p></form>
                <div data-v-partytop hidden><h4>Most damage</h4><ol data-v-lobbytop></ol></div></div></section>
            <div class="uv-lobby-go"><span class="uv-go-count"><i class="uv-step" aria-hidden="true">3</i><span data-v-lobbycount></span></span>
              <button type="button" class="uv-button uv-raid-go" data-v-lobbygo></button>
              <ul class="uv-how" data-v-lobbyhow aria-label="How it works"><li><i class="uv-money" data-orb="exalted" aria-hidden="true"></i><span>${RAID_PAY} damage pays 1 Ex</span></li>
                <li><img src="rank-coins/shop-eclipse.png" alt=""><span data-v-lobbybeat>Beat the boss for the loot</span></li>
                <li data-v-lobbydrops hidden><span class="uv-how-gem" data-v-lobbydropgem></span><span data-v-lobbydroptext></span></li></ul>
              <small data-v-lobbypay></small>
              <small data-v-lobbynote role="status"></small></div>
            <section class="uv-lobby-bring" aria-labelledby="uv-lobby-bring">
              <div class="uv-lobby-head"><h4 id="uv-lobby-bring"><i class="uv-step" aria-hidden="true">2</i>Choose packs</h4><button type="button" class="uv-tool" data-v-lobbyall></button></div>
              <div class="uv-lobby-packs" data-v-lobbypacks></div></section>
          </div>
        </div>
        <button type="button" class="uv-lobby-xp" data-v-lobbyxp title="Show your profile" style="visibility:hidden"><i></i><b></b><span></span></button>
        <span class="uv-pour-cards" data-v-pourwarm aria-hidden="true"></span>
      </section>
      <section class="uv-cinema uv-packs" data-v-pack aria-label="Card pack" hidden></section>
      <section class="uv-cinema" data-v-cinema aria-label="Card reveal" hidden></section>
      <section class="uv-inspect" data-v-inspect hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-back>Collection</button>
          <div class="uv-card-mode">
            <div class="uv-tabs uv-card-tabs" data-v-cardtabs role="tablist" aria-label="Card tools" hidden>
              <button type="button" role="tab" id="uv-inspect-tab" data-v-inspecttab aria-controls="uv-card-desk">
                <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="2" width="11" height="16" rx="1"/><path d="M5 5h6M5 8h3"/><circle cx="13" cy="12" r="3.5"/><path d="m15.5 14.5 3 3"/></svg>
                Inspect
              </button>
              <button type="button" role="tab" id="uv-sleeves-tab" data-v-sleevetab aria-controls="uv-card-desk">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14v13H3zM5 5V2h10v3M4 6l3 2h6l3-2M6 13l3-3m-2 5 5-5"/></svg>
                Sleeves
              </button>
            </div>
            <div class="uv-label" id="uv-kind" data-v-kind></div>
          </div>
          <div class="uv-finish-info">
            <button type="button" class="uv-tool" data-v-all>Compare owned</button>
            <span data-v-finish aria-live="polite"></span>
          </div>
        </div>
        <div class="uv-compare" data-v-compare role="group" aria-label="Compare card finishes" hidden></div>
        <div class="uv-desk" id="uv-card-desk" data-v-desk role="tabpanel">
          <div class="uv-workpiece">
            <div class="uv-presentation">
              <div class="uv-halo" aria-hidden="true"></div>
              <button class="uv-stage" type="button" id="uv-stage" data-v-stage></button>
              <div class="uv-side-value uv-pull-odds" data-v-inspectodds hidden></div>
              <div class="uv-card-value uv-side-value">
                <div id="uv-inspect-value" data-v-printvalue aria-live="polite"></div>
                <div data-v-sellquantity hidden></div>
                <button type="button" class="uv-button" data-v-sellprint aria-describedby="uv-inspect-value" hidden>Sell now</button>
              </div>
              <div class="uv-side-value uv-orb-tray" data-v-forge role="group" aria-label="Currency" hidden>
                <span class="uv-value-label">Currency</span>
                <button type="button" class="uv-orb" data-v-vaal draggable="true" aria-describedby="uv-orb-note">
                  <span class="uv-money" data-orb="vaal" aria-hidden="true"></span>
                  <span class="uv-orb-name">Vaal Orb</span><b data-v-orbcount>0</b>
                </button>
                <small id="uv-orb-note" data-v-forgenote></small>
                <p class="uv-forge-result" data-v-forgeresult role="status" hidden></p>
              </div>
            </div>
            <div class="uv-controls" data-v-printactions>
              <div class="uv-tabs uv-print-options" data-v-previews role="group" aria-label="Preview card finish" hidden>
                ${finishes.map((f,i)=>`<button type="button" data-preview-rank="${i}">${f.name}</button>`).join("")}
              </div>
              <button type="button" class="uv-button" data-v-stats>Show stats</button>
              <button type="button" class="uv-button" data-v-want aria-pressed="false" hidden>☆ Add to wishlist</button>
              <button type="button" class="uv-button" data-v-lockcard aria-pressed="false" hidden></button>
              <button type="button" class="uv-button uv-open" data-v-tradeagain hidden>Trade again</button>
              <button type="button" class="uv-button" data-v-checkunid hidden>Check trade</button>
            </div>
          </div>
          <section class="uv-rack" data-v-rack aria-label="Card sleeves" hidden>
            <div class="uv-rack-head">
              <h3>Sleeves</h3>
              <small data-v-bare>Unsleeved</small>
              <button type="button" class="uv-tool" data-v-takeoff aria-controls="uv-stage" hidden></button>
            </div>
            <div class="uv-fits" role="group" aria-label="Sleeve fit" data-v-fits>
              ${Object.entries(sleeveShapes).map(([fit,name])=>`<button type="button" data-fit-choice="${fit}" aria-controls="uv-swatches">${name}</button>`).join("")}
            </div>
            <div class="uv-swatches" id="uv-swatches" data-v-swatches>
              ${CARD_SLEEVES.map(s=>`<button type="button" data-design="${s.id}" aria-controls="uv-stage">
                <span class="uv-sleeve-sample" aria-hidden="true">${jacket(s.id)}</span>
                <span>${s.name}</span>
              </button>`).join("")}
            </div>
            <p class="uv-sleeve-tip" id="uv-fithelp" data-v-fithelp role="status"></p>
          </section>
        </div>
      </section>
      <dialog data-v-cow aria-label="CoW pack preview">
        <header><h3>CoW pack <small>Preview</small></h3>
          <button type="button" class="uv-shopclose" data-v-cowclose aria-label="Close preview">×</button>
        </header>
        <div class="cow-display">
          <div class="cow-pack" data-v-cowpack data-pack="cow"></div>
          <div class="cow-sample" data-v-cowsample></div>
        </div>
        <div class="cow-controls">
          <button type="button" class="uv-button" data-v-cowflip>Show back</button>
          <button type="button" class="uv-button" data-v-cowcenter>Center pack</button>
          <button type="button" class="uv-button" data-v-cownext>Change card</button>
          <button type="button" class="uv-button" data-v-cowmotion>Pause bats</button>
        </div>
        <p data-v-cowcaption aria-live="polite"></p>
      </dialog>
      <dialog class="uv-shop" data-v-shop aria-labelledby="uv-shop-heading">
        <header>
          <div><div class="uv-label">SSE · Card collection</div><h3 id="uv-shop-heading">Card shop</h3></div>
          <div class="uv-tabs" data-v-shopnav aria-label="Card shop">
            <button type="button" data-v-buymode>Packs</button>
            <button type="button" data-v-bountymode>Bounty Board</button>
            <button type="button" data-v-sellmode>Sell cards</button>
          </div>
          <button type="button" class="uv-button uv-bank" data-v-shopwallet title="Exchange currencies for Exalts or Divines">Wallet <b data-v-bank></b></button>
          <button type="button" class="uv-shopclose" data-v-shopclose aria-label="Close shop">×</button>
        </header>
        <div class="uv-shop-inner" data-v-shopinner>
          <div class="uv-shop-front" data-v-front>
            <div class="uv-shelf">
              <div data-v-stock class="uv-shop-packs"></div>
              <div class="uv-shop-tools" data-v-shoptools>
                <button type="button" class="uv-button uv-count-action" data-v-odds>Drop rates</button>
                <button type="button" class="uv-button uv-count-action" data-v-exchange>
                  <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="7" y="3" width="10" height="13" rx="1"/><path d="M5 5 1 6l3 12 8-1M9 10h6m-2-2 2 2-2 2"/></svg>
                  Trade duplicates <b data-v-dupecount></b>
                </button>
                <button type="button" class="uv-button uv-count-action uv-wheel-toggle" data-v-wheeltoggle aria-controls="uv-spin">Daily spin</button>
              </div>
            </div>
            <section class="uv-daily" data-v-daily id="uv-spin" aria-labelledby="uv-daily-title">
              <div class="uv-daily-head"><button type="button" class="uv-back" data-v-wheelback>Back to packs</button>
                <h4 id="uv-daily-title">Daily spin</h4></div>
              <div class="uv-spin">
                <div class="uv-wheel" data-v-wheel aria-hidden="true">
                  <div class="uv-wheel-track"><div class="uv-spin-disc" data-v-spindisc style="background:conic-gradient(${wheelSlices.map(s=>
                    'var(--wheel-'+s.id+') '+s.start+'% '+s.end+'%').join(",")})">
                    ${wheelSlices.map(s=>`<i style="transform:rotate(${s.angle}deg)" data-sector="${s.id}">
                      <img alt="" loading="lazy" draggable="false" src="rank-coins/shop-${s.id}.png"></i>`).join("")}
                  </div></div>
                  <span></span>
                </div>
                <div class="uv-prizes">
                  <div class="uv-label">Pack odds</div>
                  <div data-v-prizeodds>${wheelPrizes.map(p=>`<div data-prize="${p.id}" style="--prize-color:var(--wheel-${p.id})">
                    <img alt="" loading="lazy" src="rank-coins/shop-${p.id}.png" draggable="false">${p.name}<b>${p.chance}%</b>
                  </div>`).join("")}</div>
                  <div role="status" data-v-spinstatus></div>
                  <button type="button" class="uv-button uv-open" data-v-spinbutton>Spin for free</button>
                </div>
              </div>
            </section>
          </div>
          <section data-v-bounties class="uv-bounties" aria-labelledby="uv-wanted-title" hidden>
            <div class="uv-bounty-head">
              <div><span data-v-bountycount></span><span data-v-bountytime></span></div>
              <h4 id="uv-wanted-title">Wanted today</h4>
              <div class="uv-bounty-prize" data-v-bountyprize hidden><img src="rank-coins/shop-eclipse.png" alt=""><span></span></div>
            </div>
            <p data-v-bountyrule>Turn in one Standard copy from your card stash for <b>${bountyMultiplier}× the shop price</b>. Don’t want one? Reroll it.</p>
            <div class="uv-wanted" data-v-wanted></div>
          </section>
          <section class="uv-product-view" data-v-product aria-label="Inspect pack" hidden></section>
          <div class="uv-sell" data-v-sell hidden>
            <div class="uv-sale-filter">
              <input type="search" data-v-salequery placeholder="Find a card…" aria-label="Find a card to sell" autocomplete="off">
              <select data-v-salegroup aria-label="Cards to show">
                <option value="stash">Card stash</option><option value="all">All owned</option><option value="currency">Currency cards</option><option value="spare">Duplicates only</option><option value="binder">In binder</option>
                ${finishes.map((f,i)=>`<option value="${i}">${f.name}</option>`).join("")}
                <option value="mirror">Mirror foil</option>
              </select>
              <button type="button" class="uv-button" data-v-spareonly title="Keep filed cards and one of each foil. Keep one Standard if you have no foil. Replaces your selection.">Select spares</button>
              <button type="button" class="uv-button" data-v-selectsale title="Select all copies in these results. Replaces your current selection.">Select all</button>
            </div>
            <div class="uv-sale-list" data-v-salelist></div>
            <div class="uv-sale-total"><button class="uv-tool" type="button" data-v-clearsale>Clear</button>
              <span data-v-estimate aria-live="polite"></span>
              <button type="button" class="uv-button uv-open" data-v-checksale>Review sale</button>
            </div>
            <details class="uv-payout"><summary>How offers work</summary>
              <p>Each item pays whole Divines plus the remainder in Exalts. Holofoil pays 2× and Special pays 5×. Currency cards pay one matching orb.</p>
            </details>
          </div>
          <div data-v-reviewshop class="uv-reviewshop" hidden></div>
        </div>
        <footer><div data-v-shopnote role="status"></div><small>Pack prices follow the market and change on Mondays · Collection only · No in-game currency or trades</small></footer>
        ${cardFrame}
      </dialog>
      <dialog class="uv-shop uv-wallet" data-v-walletpanel aria-labelledby="uv-wallet-heading">
        <header>
          <div><div class="uv-label">SSE · Card collection</div><h3 id="uv-wallet-heading">Wallet</h3></div>
          <button type="button" class="uv-button" data-v-shopreturn hidden>← Back to shop</button>
          <div class="uv-bank">Divine balance <b data-v-wallettotal></b></div>
          <button type="button" class="uv-shopclose" data-v-walletclose aria-label="Close wallet">×</button>
        </header>
        <div class="uv-shop-inner"><div class="uv-currency-desk simple-exchange" data-v-swap></div></div>
        <footer><div data-v-walletnote role="status"></div><small>Collection only · No in-game currency or trades</small></footer>
        ${cardFrame}
      </dialog>
      ${cardFrame}
      <div class="uv-tip" data-v-tip role="tooltip" id="uv-stats" hidden></div>`;
    wireBinder();
    wireShop();
    bindPriceCheck();
    find("rateunit").onchange=tierOdds;
    find("ratepacks").onclick=e=>{
      const button=e.target.closest("button[data-rate-pack]");
      if(!button)return;
      if(button.getAttribute("aria-pressed")==="true")return;
      for(const section of find("rates").querySelectorAll("details"))section.open=false;
      rateProduct=offers.find(p=>p.id===button.dataset.ratePack);
      syncMarket();
      tierOdds();
    };
    find("return").onclick=()=>showRates(false);
    find("exchange").onclick=()=>{closeShop();openExchange();};
    find("tradeclose").onclick=leaveExchange;
    find("trade").oncancel=dismissLayer;
    find("exit").onclick=()=>{leaveExchange();openShop();find("exchange").focus({preventScroll:true});};
    find("lookup").oninput=filterSpares;
    find("sort").onchange=()=>{
      listSpares(true);
      find("spares").scrollTop=0;
    };
    find("spares").onclick=event=>{
      const add=event.target.closest("[data-uv-add]");
      if(!add || add.disabled || exchange.review || exchange.picks.length>=TRADE_SIZE)return;
      const box=exchange.rows[add.dataset.uvAdd].copies.find(b=>!exchange.picks.includes(b));
      if(box){
        exchange.picks.push(box);
        effects.play("place",{rate:.9+.2*Math.random()});
      }
      updateTrade();
      if(exchange.picks.length===TRADE_SIZE)find("review").focus({preventScroll:true});
    };
    find("picks").onclick=event=>{
      const remove=event.target.closest("[data-uv-remove]");
      if(!remove || exchange.review)return;
      exchange.picks.splice(Number(remove.dataset.uvRemove),1);
      updateTrade();
    };
    find("reset").onclick=()=>{exchange.picks=[];updateTrade();};
    find("autoadd").onclick=autoAdd;
    find("review").onclick=()=>reviewTrade(true);
    find("edit").onclick=()=>reviewTrade(false);
    find("confirm").onclick=confirmTrade;
    const picker=find("packpicker");
    find("refundopen").onclick=find("stashrefund").onclick=showRefundOffer;
    find("refundclose").onclick=()=>find("refund").close();
    find("refund").onclose=()=>{
      if(find("refund").open)return;
      find("refundlist").replaceChildren();
      for(const name of ["refundaccept","refundcancel"])find(name).onclick=null;
      for(const name of ["refundall","refundlist"])find(name).onchange=null;
    };
    find("openall").onclick=()=>{picker.close();openLobby();};
    find("lobbyopen").onclick=openLobby;
    find("lobbyclose").onclick=()=>closeLobby();
    find("boardopen").onclick=openBoard;
    find("fightsopen").onclick=openFights;
    find("fightsclose").onclick=()=>find("fights").close();
    find("fightnewer").onclick=()=>{fightShown--;paintFights();};
    find("fightolder").onclick=()=>{fightShown++;paintFights();};
    find("treeopen").onclick=openTree;
    find("profileopen").hidden=!raidOnline();
    find("profileopen").onclick=find("lobbyxp").onclick=()=>openProfile();
    find("profileclose").onclick=()=>find("profile").close();
    find("profiletabs").onclick=e=>{const b=e.target.closest("[data-tab]");if(b){profileTab=b.dataset.tab;paintProfile();}};
    find("profilesheet").onclick=e=>{const id=e.target.closest("[data-stat]")?.dataset.stat;if(id){showStat(id);find("profilesheet").querySelector('[data-stat="'+id+'"]')?.focus();}};
    find("profiledetails").onclick=e=>{if(e.target.closest("[data-close]")){const id=profile.stat;showStat(id);find("profilesheet").querySelector('[data-stat="'+id+'"]')?.focus();}};
    // Escape closes the details first, then the profile.
    find("profile").addEventListener("cancel",e=>{if(profile?.stat){e.preventDefault();showStat(profile.stat);}});
    const profileMap=find("profilemap"),profileDrop=find("profiledrop"),pointed=e=>{const b=e.target.closest?.("[data-node],[data-socket]");return b?b.dataset.node || "socket"+b.dataset.socket:"";};
    for(const kind of ["click","pointerover","focusin"])profileMap.addEventListener(kind,e=>pickProfile(pointed(e)));
    for(const kind of ["pointerleave","focusout"])profileMap.addEventListener(kind,()=>pickProfile(""));
    const largeDrop=e=>{
      const item=e.target.closest?.("button") && profile?.data?.item && collectible(profile.data.item);
      if(item)showPrintPreview(find("profilepeek"),item,Math.max(0,finishes.findIndex(f=>f.id===profileDrop.firstElementChild.dataset.print)));
    };
    profileDrop.onpointerover=e=>{if(find("profilepeek").hidden)largeDrop(e);};profileDrop.onclick=largeDrop;
    profileDrop.onpointerout=e=>{if(!e.relatedTarget?.closest?.(".uv-profile-card"))hideHint();};
    profileDrop.addEventListener("focusin",e=>{if(e.target.matches(":focus-visible"))largeDrop(e);});
    profileDrop.addEventListener("focusout",hideHint);
    find("profile").addEventListener("close",hideHint);
    find("profiletrade").onclick=()=>{const name=profile.data.name;find("profile").close();for(const over of ["board","fights"])if(find(over).open)find(over).close();openGems("trade",name);};
    find("gemsopen").onclick=()=>openGems(dailyBoss?.you.trades>0?"offers":"mine");
    find("gemsclose").onclick=()=>find("gems").close();
    find("gems").onclose=()=>{gemSlot=-1;};
    find("gemtabs").onclick=e=>{const {gemtab}=e.target.dataset;if(gemtab)openGems(gemtab);};
    find("gempage").onclick=e=>{const {fav}=e.target.closest("[data-fav]")?.dataset || {};if(fav)starJewel(fav);else gemClick(e.target.closest("button"));};
    find("gempage").onsubmit=e=>{e.preventDefault();const {price,player}=e.target.elements;if(price)sellJewel(price.value);else void tradeWith(player.value);};
    for(const name of ["tree","gems"])dragJewels(find(name));
    pointToRead(find("tree"),find("treenote"),"[data-node],[data-socket],.uv-tray-gem");
    pointToRead(find("gems"),find("gemsnote"),"[data-socket]");
    find("treejewels").onclick=e=>{const b=e.target.closest("[data-jewel]");if(b){treePick="jewel:"+b.dataset.jewel;paintTree();}};
    find("treeout").onclick=()=>putJewel(socketAt(treePick),null);
    dialog.addEventListener("click",e=>{
      const link=e.target.closest?.("[data-profile]");
      if(link){e.preventDefault();openProfile(link.dataset.profile);}
    });
    find("wonclose").onclick=()=>find("won").close();
    find("treeclose").onclick=()=>find("tree").close();
    find("treemap").onclick=e=>{const b=e.target.closest("[data-node],[data-socket]");if(b){treePick=b.dataset.node || "socket"+b.dataset.socket;paintTree();}};
    find("treetabs").onclick=e=>{const b=e.target.closest("[data-tab]");if(b){treeTab=b.dataset.tab;paintTree();find("treetabs").querySelector('[aria-pressed="true"]')?.focus();}};
    find("classlist").onclick=e=>{const b=e.target.closest("[data-class]");if(b){classView=b.dataset.class;paintTree();find("classlist").querySelector('[aria-pressed="true"]')?.focus();}};
    find("classmap").onclick=e=>{const b=e.target.closest("[data-node]");if(b){classPick=b.dataset.node;paintTree();}};
    find("classpick").onclick=()=>saveClass(classView);
    find("treeact").onclick=()=>{
      if(treeTab==="class"){const {nodes}=classMove(classPick);if(nodes)saveClass(classView,nodes);return;}
      if(socketAt(treePick)>=0)return openGems("mine","",socketAt(treePick));
      const loose=bag?.jewels.find(j=>"jewel:"+j.id===treePick),free=freeSocket();
      if(loose){if(free<0)return;treePick="socket"+free;return putJewel(free,loose);}
      const {nodes}=treeMove(treePick);if(nodes)saveTree(nodes);};
    find("treereset").onclick=()=>treeTab==="class"?saveClass(classView,[]):saveTree([]);
    find("boardopen").hidden=!raidOnline();
    find("boardclose").onclick=()=>find("board").close();
    find("boardhead").onclick=e=>{const {board}=e.target.dataset;if(board){boardRank=board;paintBoard();}};
    find("namebox").onsubmit=e=>{e.preventDefault();void chooseName();};
    find("lobbypacks").oninput=e=>{bringPacks(e.target.dataset.bring,Number(e.target.value));paintLobby();};
    find("lobbyall").onclick=()=>{
      const full=find("lobbyall").dataset.full==="true";
      for(const [id,{sealed}] of lobby.kinds)lobby.bring.set(id,full?0:sealed.length);
      paintLobby();
    };
    find("lobbygo").onclick=()=>{
      if(!party || find("lobbygo").dataset.away==="true")return void raidPacks(chosenPacks());
      if(party.view.host)return void startParty();
      party.ready=!partyMine().ready;
      tellParty({ready:party.ready,packs:partyPacks(),away:false});
    };
    find("partyopen").onclick=()=>enterParty({do:"open",open:true});
    find("partyskip").onclick=()=>startParty(true);
    find("roomlist").onclick=e=>{
      const code=e.target.closest("[data-room]")?.dataset.room;
      if(code)void enterParty({do:"join",code});
    };
    find("partyleave").onclick=leaveParty;
    find("packinspect").onclick=()=>zoomStash(picker,true);
    find("stashback").onclick=()=>zoomStash(picker,false);
    find("stackback").onclick=()=>viewStack(picker,null);
    find("viewstack").onclick=()=>viewStack(picker,picker.selected);
    find("pickerclose").onclick=()=>picker.hasAttribute("data-inspecting")?zoomStash(picker,false):picker.close();
    picker.oncancel=e=>{e.preventDefault();backStash(picker);};
    picker.onclose=()=>{
      if(picker.open)return;
      clearStashPreview(picker);
      if(!packRun && dialog?.isConnected){press?.wake();primePages();}
    };
    find("shelfprev").onclick=()=>paintStash(picker,picker.page-1);
    find("shelfnext").onclick=()=>paintStash(picker,picker.page+1);
    picker.onclick=event=>{
      if(!picker.open)return;
      const tab=event.target.closest("[data-stash-group]");
      const tile=event.target.closest("[data-pack-slot]");
      const entry=tile?picker.entries[tile.dataset.packSlot]:picker.selected;
      const pin=event.target.closest("[data-hold]");
      if(tab){
        picker.filter=tab.dataset.stashGroup;
        picker.stack=null;
        find("packfeedback").textContent="";
        paintStash(picker,0);
      }else if(entry && event.target.closest("[data-view-stack]")){
        viewStack(picker,entry);
      }else if(pin && entry){
        const locked=pin.dataset.hold==="true";
        try{
          const ok=holdPack(entry.product.id,locked,entry.receipt);
          if(ok)picker.selected=entry;
          find("packfeedback").textContent=ok?entry.product.name+(locked?" locked.":" unlocked."):"Your stash changed. Select again.";
        }catch{
          find("packfeedback").textContent="Couldn’t save. Your stash is unchanged.";
          return;
        }
        refresh(true);
      }else if(tile && entry){
        picker.selected=entry;
        for(const button of picker.querySelectorAll(".uv-stash-select")){
          button.setAttribute("aria-pressed",String(tile.contains(button)));
        }
        find("packfeedback").textContent="";
        inspectSavedPack(picker,entry);
      }else if(entry && event.target.closest("[data-choose-owned]") && !entry.locked){
        // Closing lays out everything in view. Take the binder away first.
        const main=find("main");
        main.hidden=true;
        try{
          picker.close();
          clearStashPreview(picker);
          unseal(entry.product.id,null,entry.receipt);
        }finally{if(!packRun && !opening)main.hidden=false;}
      }else if(event.target===picker){
        const r=picker.getBoundingClientRect();
        if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)backStash(picker);
      }
    };
    find("back").onclick = leaveItem;
    find("tradeagain").onclick=()=>{
      if(view?.mode!=="trade" || opening || shop)return;
      const list=view.tradeList;
      leaveItem();
      openExchange(list);
    };
    find("all").onclick = ()=>compare(true);
    find("previews").onclick=event=>{
      const button=event.target.closest("[data-preview-rank]");
      if(!button || button.hidden || find("previews").hidden || !view || view.sleeves || view.comparing)return;
      releaseSleeve();
      surface?.clear();
      setFinish(Number(button.dataset.previewRank));
    };
    const cardTabs=find("cardtabs");
    cardTabs.onclick=event=>{
      const tab=event.target.closest('[role="tab"]');
      if(tab)selectCardTab(tab);
    };
    cardTabs.onkeydown=event=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
      event.preventDefault();
      const tab=find((event.key==="Home" || (event.key!=="End" && view.sleeves))?"inspecttab":"sleevetab");
      selectCardTab(tab);
      tab.focus({preventScroll:true});
    };
    bindTurn(find("stage"),{back:()=>!!view?.back,flip:flipCard,tap:true,applyOrb:useVaal,allow:()=>!view?.holdingOrb,glassPanel:find("stage"),rotate:angle=>turnCard(find("stage"),angle)});
    bindTurn(find("compare"),{
      back:()=>!!view?.back,flip:flipCard,
      rotate:angle=>turnCard(find("compare"),angle),
      allow:e=>!!e.target.closest("[data-uv-compare]")
    });
    find("compare").onclick = event=>{
      if(!view?.comparing || opening)return;
      const choice=event.target.closest("[data-uv-compare]");
      if(!choice)return;
      const sample=view.samples[Number(choice.dataset.uvCompare)];
      view.index=sample.rank;
      compare(false);
    };
    find("lockcard").onclick=()=>{if(view)toggleLock(printKey(view.item.id,view.index));};
    dialog.addEventListener("contextmenu",event=>{
      const key=!view && !shop && !turn && !dragging && binder.slots.get(Number(event.target.closest("[data-pocket]")?.dataset.pocket ?? -1));
      if(!key)return;
      event.preventDefault();
      toggleLock(key);
    });
    find("want").onclick=()=>{
      if(!view)return;
      toggleWanted(view.item);
      paintWanted();
      // Update stars already on the table without redrawing the binder.
      const on=isWanted(view.item);
      for(const host of [find("list"),find("owned"),find("wanted")])
        for(const slot of host?.querySelectorAll(`[data-uv-id="${CSS.escape(view.item.id)}"]`) || []){
          slot.querySelector(":scope > .uv-wanted-star")?.remove();
          if(on)slot.insertAdjacentHTML("beforeend",wantedBadge(view.item));
        }
    };
    find("stats").onclick = () => {
      if (tooltipTarget) hideHint();
      else showHint(find("stage"));
    };
    find("prev").onclick=()=>{page--;find("owned").scrollTop=0;paintOwned();};
    find("next").onclick=()=>{page++;find("owned").scrollTop=0;paintOwned();};
    find("search").oninput=find("type").onchange=()=>{page=0;find("owned").scrollTop=0;paintOwned();};
    dialog.addEventListener("click",event=>{
      if(event.target.matches(".uv-ornament"))return swingOrnament(event.target);
      if(event.target.closest("[data-v-resetstash]")){resetStash("all");paintOwned();return;}
      if(event.target.closest("[data-v-reviewstash]")){find("stashall").click();return;}
      if(event.target.closest("[data-v-findpacks]")){if(snapshot.sealed)unseal();else openShop();return;}
      const tab=event.target.closest("[data-uv-filter]");
      if(tab){
        filter=tab.dataset.uvFilter;
        page=0;
        paintOwned();
        return;
      }
      const slot=event.target.closest("[data-pocket]");
      if (slot && !view) {
        if (turn) return;
        hideHint();
        const pos=Number(slot.dataset.pocket);
        pocket=binder.filtered ? binder.filtered.findIndex(match=>match.slot===pos) : pos;
        const row=binder.prints.get(binder.slots.get(pos));
        if(row && event.ctrlKey && event.button===0){
          commitPocket(pos,null);
          return;
        }
        paintTray();
        if(row)inspect(row.item,row.rank>0,"binder",finishes[row.rank].id,pos);
        return;
      }
      const row = event.target.closest("[data-uv-id]");
      if (!row) return;
      if (view) return;
      const rank=Number(row.dataset.rank ?? snapshot.counts.get(row.dataset.uvId)?.best) || 0;
      inspect(collectible(row.dataset.uvId),rank>0,"inspect",finishes[rank].id);
    });
    dialog.addEventListener("pointerover",event=>{
      if (event.pointerType === "touch") return;
      const button = event.target.closest("[data-uv-id]");
      if (!view && button && !dragging && !button.hasAttribute("data-pocket")) showHint(button);
      const choice=event.target.closest("[data-uv-compare]");
      if (choice && view?.comparing && !choice.contains(event.relatedTarget)) {
        light(choice,false);
      }
    });
    dialog.addEventListener("pointermove",event=>{
      const button = event.target.closest("[data-uv-id],[data-uv-compare]");
      const host=button || event.target.closest(".uv-draw,.uv-sleeve-sample");
      if(host && !sleeveDrag && host.querySelector(".uv-jacket,.uv-engrave canvas,.uv-verso")){
        const rect=host.getBoundingClientRect();
        trackReflection(host,event,rect);
        if(printPreview)trackReflection(printPreview,event,rect);
      }
      const target=view?.comparing ? find("compare") : button;
      const handled=target?.contains(event.target) && press?.aim(target,event);
      if(solid?.on && button===find("stage")){
        const r=button.getBoundingClientRect();
        solid.tilt((event.clientX-r.left)/r.width*2-1,1-(event.clientY-r.top)/r.height*2);
      }
      if(button) {
        if(!handled)tilt(button,event,printPreview || button);
        if(!printPreview)surface?.aim(button,event);
      }
    });
    dialog.addEventListener("pointerout",event=>{
      if (view?.comparing) {
        const grid=find("compare");
        if(grid.contains(event.target) && !grid.contains(event.relatedTarget))press?.release(grid);
      }
      const button = event.target.closest("[data-uv-id],[data-uv-compare]");
      const host=button || event.target.closest(".uv-draw,.uv-sleeve-sample");
      if(host && !host.contains(event.relatedTarget))dimReflection(host);
      if (button && !button.contains(event.relatedTarget)) {
        if(button===find("stage"))solid?.tilt(0,0);
        if(!view?.comparing)press?.release(button);
        surface?.center();
        if (view?.comparing) surface?.clear();
        resetTilt(button.querySelector(".uv-holder,.uv-card"));
        if (!view && tooltipTarget===button) hideHint();
      }
    });
    dialog.addEventListener("pointercancel",leaveHover);
    dialog.addEventListener("focusin",event=>{
      if (event.target.matches("[data-uv-id]:not([data-pocket]):focus-visible")) showHint(event.target);
    });
    dialog.addEventListener("focusout",event=>{
      if (event.target === tooltipTarget && !event.target.matches(":hover")) hideHint();
    });
    dialog.addEventListener("load",event=>{
      const img=event.target;
      if (img.tagName==="IMG" && img.parentElement?.matches(".uv-model")) nativeSize(img.parentElement,img);
    },true);
    dialog.addEventListener("error",async event=>{
      const model = event.target.closest?.(".uv-model");
      if (model && event.target.tagName === "IMG") {
        // A cache file may disappear while SSE is running. Recover the
        // original embedded WebP using the same bridge as the foil texture.
        const img=event.target,src=img.getAttribute("src");
        if(window.chrome?.webview && /^card-art\/[a-f0-9]{24}\.webp$/.test(src)){
          const bitmap=await decode(src).catch(()=>null);
          if(img.parentElement!==model || img.getAttribute("src")!==src)return;
          if(bitmap?.naturalWidth && bitmap.src.startsWith("data:image/webp;base64,")){
            img.src=bitmap.src;
            return;
          }
        }
        const item=pool?.get(model.dataset.artId);
        if(item && !model.dataset.baseArt){
          const {base}=artFor(item);
          if(base && base!==event.target.getAttribute("src")){
            model.dataset.baseArt="true";
            event.target.src=base;
            const owner=model.closest("[data-v-stage],[data-v-list],[data-v-owned],[data-v-peek],[data-v-packpeek],[data-v-compare],[data-v-pack],[data-v-cinema]");
            if(owner && model.closest(".uv-card"))applyPrints(owner);
            return;
          }
        }
        event.target.remove();
        model.querySelector(".uv-unavailable").hidden = false;
      }
    }, true);
    function dismissLayer(event) {
      if(find("cow").open){event.preventDefault();find("cow").close();}
      else if(find("refund").open){event.preventDefault();find("refund").close();}
      else if(["won","gems","profile","tree","fights","board"].some(name=>find(name).open)){event.preventDefault();find(["won","gems","profile","tree","fights","board"].find(name=>find(name).open)).close();}
      else if(find("pricepanel").matches(":popover-open")){event.preventDefault();find("pricepanel").hidePopover();}
      else if(find("stashprompt").open){event.preventDefault();find("stashprompt").close();}
      else if(lobby){event.preventDefault();closeLobby();}
      else if(find("packpicker")?.open){event.preventDefault();backStash(find("packpicker"));}
      else if(find("soundpanel")?.open){event.preventDefault();find("soundpanel").close();}
      else if (shop) { event.preventDefault(); backShop(); }
      else if(sleeveDrag){event.preventDefault();releaseSleeve();}
      else if (opening) { event.preventDefault(); endOpening(); }
      else if (!find("rates").hidden) { event.preventDefault(); showRates(false); }
      else if (exchange) { event.preventDefault(); exchange.review ? reviewTrade(false) : find("exit").click(); }
      else if (view?.comparing) { event.preventDefault(); compare(false); }
      else if (view) { event.preventDefault(); leaveItem(); }
      else if (packRun) {
        event.preventDefault();
        if(printPreview){hideHint();return;}
        if(packRun.cards && packRun.phase!=="summary")packSummary(packRun);
        else leavePack();
      }
      else if (dragging) { event.preventDefault(); releaseGrip(); }
      else if (turn || pageGrip) { event.preventDefault(); drawBinder(); }
      else if (tray==="rewards") { event.preventDefault(); closeRewards(); }
      else if (tray==="journal") { event.preventDefault(); closeJournal(); }
      else if (inDrawer()) { event.preventDefault(); closeStash(); }
      else if (closedBook) { event.preventDefault(); toggleBook(); }
      else if (tooltipTarget) { event.preventDefault(); hideHint(); }
    }
    dialog.addEventListener("keydown",event=>{
      if(event.key!=="Escape" || event.isComposing)return;
      if(event.repeat)event.preventDefault();
      else if(event.target===find("booksearch") && event.target.value){
        event.preventDefault();
        event.target.value="";
        filterBinder();
      }else dismissLayer(event);
    });
    dialog.addEventListener("scroll",hideHint,true);
    let displayDensity=window.devicePixelRatio;
    window.addEventListener("resize",()=>{
      if (!dialog?.isConnected) return;
      if(find("pricepanel").matches(":popover-open"))positionPriceCheck();
      releaseSleeve();
      hideHint();
      if(find("tree").open || find("profile").open)fitTree();
      // Card geometry is responsive CSS. Only a DPI change affects native icon pixels.
      if(displayDensity===window.devicePixelRatio)return;
      displayDensity=window.devicePixelRatio;
      find("list").style.setProperty("--pocket-density",pocketDensity());
      for (const img of dialog.querySelectorAll(".uv-model img")) {
        if (img.naturalWidth) nativeSize(img.parentElement,img);
      }
    });
  }

  function leaveCollection() {
    redeeming=null;
    nextRewardCheck=0;
    if(find("refund")?.open)find("refund").close();
    closeLobby();
    if(find("packpicker")?.open){
      find("packpicker").close();
      clearStashPreview(find("packpicker"));
    }
    closeShop();
    releaseSleeve();
    stopTurn();
    releaseGrip();
    resetTilt(tiltedPrint);
    dialog.remove();
    hideHint();
    leaveExchange();
    if(!find("rates").hidden)showRates(false);
    leaveItem();
    endPack();
    surface?.destroy();
    surface=null;
    press?.dispose();
    press=pendingPrints=undefined;
    discardFilm();
    clearTimeout(tableRest);window.SSETable?.release();tableFirst=false;
    wrapperImages=cowSheet=null;
    for(const plate of wrapperPlates.values())plate.label=null;
    packMesh=null;
    bitmaps.clear();
    sheets.clear();
    find("sheets").replaceChildren();
    clearStacks();
    find("deck").replaceChildren();
    loose=[];
    snapshot=binder=dragging=displayedMarket=null;
    closedBook=false;tray="box";
    document.dispatchEvent(new Event("sse-vault-visibility"));
  }

  // The binder is out of sight while a pack is open. It is drawn once, after
  // the last pack, instead of while each one tears.
  let binderLate=false;
  function browse() {
    binderLate=!!packRun && packRun.phase!=="sealed" && find("main").hidden;
    if(binderLate)return;
    hideHint();
    packPile();
    drawBinder();
  }

  function refresh(force=false,quoteOnly=false) {
    if (!cardsEnabled() || ui.view!=="cards" || !dialog?.isConnected){
      if(dialog?.isConnected)leaveCollection();
      if(cardsEnabled() && window.SSEUniqueCatalog && window.SSECardEdition){
        if(!pool)loadCatalog();
        else syncMarket();
        pricePacks();
        packPriceStatus();
      }
      return;
    }
    find("main").classList.toggle("uv-december",new Date().getMonth()===11);
    syncMarket();
    force=pricePacks() || force;
    // Another consumer (e.g. a pack draw) may have rebuilt the table first.
    const changed=displayedMarket!==market;
    displayedMarket=market;
    if(changed || quoteOnly || packRun?.phase==="sealed")updatePackLock();
    if(changed && !find("rates").hidden && snapshot?.bountyDay===cardDay())tierOdds();
    if(changed && tooltipTarget && !find("tip").hidden){
      const item=collectible(tooltipTarget.dataset.uvId);
      if(item)find("dropinfo").textContent=dropInfo(item);
    }
    paintPullPrices();
    if(changed)paintBinderWorth();
    if(view && !view.comparing && !opening)paintInspectPrice();
    // Keep Inspect, its open stats and the binder intact during both hourly
    // updates and individual trade replies. Only re-sort visible lists.
    const current=quoteOnly && snapshot?.bountyDay===cardDay()?snapshot:inventory(collectionReceipts());
    if(current===snapshot || (!force && snapshot && current.bountyDay===snapshot.bountyDay && current.standardBought===snapshot.standardBought && sameFunds(current.funds,snapshot.funds) && current.sealed===snapshot.sealed && current.next===snapshot.next &&
        current.counts.size===snapshot.counts.size && current.foils===snapshot.foils && current.spares===snapshot.spares &&
        [...current.counts].every(([id,c])=>c.copies===snapshot.counts.get(id)?.copies && c.foil===snapshot.counts.get(id)?.foil && c.versions===snapshot.counts.get(id)?.versions))){
      if(changed && shop && !shop.confirm && (!shop.swapping || !quoteOnly))paintShop();
      if(changed && exchange)listSpares();
      if(changed && !find("main").hidden && !turn && !pageGrip && !dragging){
        if(find("bookprice").value)drawBinder();
        else if(tray==="cards" && stashSort==="price")paintOwned();
      }
      return;
    }
    const newDay=snapshot && snapshot.bountyDay!==current.bountyDay;
    snapshot=current;
    if(newDay && !find("rates").hidden)tierOdds();
    if(newDay)shop?.confirm?.update?.();
    if(packRun)paintNextPack();
    if(lobby)fillLobby();
    const picker=find("packpicker");
    // An award can grow the stack during inspection. Keep the same copy on screen until Back.
    if(picker?.open && !picker.hasAttribute("data-inspecting"))choosePack(current);
    find("boxes").textContent = current.sealed + (current.sealed===1 ? " sealed pack" : " sealed packs");
    const hasOffer=receipt=>receipt?.edition==null && refundDivines.has(receipt?.type);
    find("refundopen").hidden=find("stashrefund").hidden=!(current.loosePacks.some(box=>hasOffer(box.purchase)) ||
      current.cartons.some(carton=>hasOffer(carton.receipt)));
    // The toolbar and shop show only what can be spent without an exchange.
    find("wallet").innerHTML=money("divine",current.funds.divine/SCALE,"balance");
    find("wallet").title="Divine balance · Open Wallet to exchange currencies";
    if(shop && !shop.confirm) paintShop();
    if(exchange)listSpares();
    browse();
    updateTime();
    if(opening)return;
    if (view?.comparing) compare(true);
    else if (view) setFinish(view.index);
  }
  async function open() {
    if (!cardsEnabled() || dialog?.isConnected) return;
    await Promise.all([ensureStyles(),loadCardArt(),loadPoe2Script("rank-coins/resin.js").catch(()=>{})]);
    if (!cardsEnabled() || ui.view!=="cards" || dialog?.isConnected) return;
    if (!dialog) createCollection();
    syncTurns();
    dialog.toggleAttribute("data-low-effects",lowEffects());
    document.getElementById("main").replaceChildren(dialog);
    syncCardVisibility();
    document.dispatchEvent(new Event("sse-vault-visibility"));
    refresh(true);
    find(inDrawer()?"search":"latch").focus({preventScroll:true});
  }
  window.SSEVault = { open, refresh, updateTime };
})();
