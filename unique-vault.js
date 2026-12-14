// SSE-only rewards. Cards use cached valuations and never submit trades or modify loot.
(() => {
  "use strict";

  // The old Shiny interval is part of Holofoil. Gold keeps its original
  // ten tickets, so pending deterministic draws retain their Special roll.
  const mirrorNote="Black mirror · Tilt to move the reflection across the Path of Exile II logo.";
  const finishes = [
    {id:"standard", weight:9000, name:"Standard", note:"Original colours on matte stock with a copper frame.", back:mirrorNote},
    {id:"holo", weight:990, name:"Holofoil", note:"Cosmos · A field of foil specks and spirals reflects the item’s colours.", back:mirrorNote},
    {id:"gold", weight:10, name:"Special Holofoil", note:"Ember · Sparks rise through red lacquer. Tilt the card to catch the light in the rubies.", back:mirrorNote}
  ];
  const foils=finishes.slice(1);
  const FOIL_CHANCE=foils.reduce((n,f)=>n+f.weight,0)/10000;
  function rollFinish(seed) {
    const ticket = seed / 4294967296 * 10000;
    let boundary = 0;
    for (const finish of foils) {
      boundary += finish.weight;
      if (ticket < boundary) return finish;
    }
    return finishes[0];
  }
  function savedFinish(box) {
    if (box.foil!==true) return 0;
    // Read retired IDs (shiny, reverse, illustration, special and full) and old
    // untyped foils as Holofoil. Leave original records and receipts intact.
    return Math.max(1,finishes.findIndex(f=>f.id===box.finish));
  }
  let dialog, pool, filter = "all", page = 0, snapshot;
  const find = name => dialog.querySelector("[data-v-" + name + "]");
  const insignia = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="50" cy="50" r="35"/><circle cx="50" cy="50" r="31" stroke-dasharray="1 3"/>
    <path d="M50 3l10 36 36 11-36 11-10 36-10-36L4 50l36-11zm0 12v70M15 50h70M24 24l52 52M24 76l52-52"/>
    <path d="M50 26l17 24-17 24-17-24z" fill="#1a100d" stroke-width="2"/>
    <path d="M50 36l9 14-9 14-9-14z" fill="#cc8247"/>
  </svg>`;

  // One unidentified print. Only a Special roll can spend this ticket.
  // The price of a scarce listing must never change its drop chance.
  const VOICES_ONE_IN=5000;
  const oldVoices=new Set(["Voices_2_sockets","Voices_3_sockets","Voices_4_sockets"]);
  const cardId=id=>oldVoices.has(id)?"Voices":id;
  // All other uniques follow price thresholds in Divine Orbs, from T0 to T5.
  const bands = [20,5,1,.1,.03,0];
  const tierWeights = [1,3,7,14,24,40];
  const UNKNOWN_WEIGHT = 12, PRICE_LIFETIME = 2*60*60*1000;
  const TRADE_SIZE = 5, TRADE_FOIL_CHANCE = .05;
  const marketKey = value => String(value||"").trim().toLowerCase().replaceAll("’","'");
  const tierLabel = tier => Number.isInteger(tier) ? "T"+tier : "T?";
  const pct = (w,total) => (100*w/total).toFixed(3)+"%";
  let market;
  // Bonus cards have their own serials, fixed shop values and draw. They
  // never enter the unique market, the ten item draws or the trade-in pool.
  // Credits are local to SSE. Keep saved amounts in 1/100,000,000 of a
  // unit so small Mirror payments survive a save and repeated exchanges.
  const SCALE=100000000;
  const units=["exalted","chaos","divine","mirror"];
  const currencies=new Map([
    ["exalted","Exalted Orb","Ex"],
    ["chaos","Chaos Orb","Chaos"],
    ["divine","Divine Orb","Div"],
    ["mirror","Mirror of Kalandra","Mirror"]
  ].map(([art,name,short],i)=>{
    const id="currency-"+art;
    return [id,{id,name,art,short,bonus:true,type:"Currency",base:"Currency card",
      mark:"C"+String(i+1).padStart(2,"0"),mods:["Sell for 1 "+name+" in your SSE wallet."]}];
  }));
  const currency=unit=>currencies.get("currency-"+unit);
  const wallet=()=>({exalted:0,chaos:0,divine:0,mirror:0});
  const safeAmount=n=>Number.isSafeInteger(n) && n>0;
  const sameFunds=(a,b)=>units.every(u=>a[u]===b[u]);
  const shortfall=balances=>units.find(u=>balances[u]<0);
  // Compact labels never feed back into an exchange. Don't overstate the
  // available balance or understate the amount needed for the next pack.
  const decimals={
    normal:new Intl.NumberFormat("en-US",{maximumFractionDigits:2}),
    balance:new Intl.NumberFormat("en-US",{maximumFractionDigits:2,roundingMode:"trunc"}),
    needed:new Intl.NumberFormat("en-US",{maximumFractionDigits:2,roundingMode:"ceil"}),
    price:new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})
  };
  function numberText(n,style="normal"){
    if(n!==0 && Math.abs(n)<.01)return n>0?"<0.01":">-0.01";
    return decimals[style].format(n);
  }
  const amountText=(unit,value,style)=>numberText(value,style)+" "+currency(unit).short;
  const fundsText=(funds,separator=" + ")=>units.filter(u=>funds[u]).map(u=>amountText(u,funds[u]/SCALE,"balance")).join(separator) || "0 Ex";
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
    function listed(unit){
      const row=rows.find(r=>r?.name===currency(unit).name);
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
    add("mirror",exRate*listed("mirror"));
    return rates;
  }
  function exchangeRateText(unit,rates){
    const base=unit==="mirror"?"divine":"exalted";
    if(!rates[unit] || !rates[base])return "No recent rate";
    return amountText(base,rates[unit]/rates[base])+" each";
  }
  // SSE pack odds, not game drop rates. Expensive jackpots get scarcer,
  // even with the same foil odds. No upper-tier pack boosts this draw.
  function currencyOdds(rates=currencyRates()){
    const divine=1/Math.max(200,Math.ceil(2*(rates.divine||0)/SCALE));
    const mirror=1/Math.max(100000,Math.ceil(2*(rates.mirror||0)/SCALE),Math.ceil(500/divine));
    return {exalted:1-.14-divine-mirror,chaos:.14,divine,mirror};
  }
  const chanceText=p=>Number((p*100).toPrecision(6))+"%"+(p<=.005?" · ~1 in "+Math.round(1/p).toLocaleString("en-US"):"");
  function currencyCard(seed) {
    const odds=currencyOdds();
    let draw=mixSeed(seed ^ 0xc0a17e5d)/4294967296;
    for(const unit of units){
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
  // The price is always Divine. Add the exact values of all balances before
  // rounding the last debit, so two small balances can fund one purchase.
  const paymentOrder=["divine","exalted","chaos","mirror"];
  function paymentFor(product,stock,rates=currencyRates()){
    const funds=stock.funds;
    if(!product || !units.every(u=>Number.isSafeInteger(funds[u]) && funds[u]>=0))return;
    const cost=Math.round(product.divines*SCALE);
    const debits=wallet(), usedRates=wallet();
    debits.divine=Math.min(funds.divine,cost);
    const bill={id:product.id,cost,funds,debits,usedRates,change:0,needed:cost-debits.divine};
    if(!bill.needed)return bill;
    if(!safeAmount(rates.divine)){
      bill.unpriced=units.some(u=>u!=="divine" && funds[u]>0);
      return bill;
    }
    usedRates.divine=rates.divine;
    const base=BigInt(rates.divine);
    let due=BigInt(bill.needed)*base;
    for(const unit of paymentOrder){
      if(unit==="divine" || !funds[unit])continue;
      if(!safeAmount(rates[unit])){bill.unpriced=true;continue;}
      const rate=BigInt(rates[unit]),available=BigInt(funds[unit]);
      const required=(due+rate-1n)/rate;
      const take=required<available?required:available;
      debits[unit]=Number(take);
      usedRates[unit]=rates[unit];
      due-=take*rate;
      if(due<=0n)break;
    }
    bill.needed=due>0n?Number((due+base-1n)/base):0;
    // Keep unspent fractions in the original wallet. If the last tick
    // (especially a Mirror) overshoots, return the excess as Exalt change.
    if(due<0n)bill.change=Number(-due/BigInt(SCALE));
    if(!Number.isSafeInteger(funds.exalted-debits.exalted+bill.change))return;
    return bill;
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
  function quoteAll(from,to,stock){
    const rates=currencyRates();
    if(!exchangeBundle(from,to,rates))return;
    const debit=stock.funds[from],give=rates[from],get=rates[to];
    if(!safeAmount(debit))return;
    const credit=Number(BigInt(debit)*BigInt(give)/BigInt(get));
    if(!safeAmount(credit) || !Number.isSafeInteger(stock.funds[to]+credit))return;
    return {from,to,debit,credit,give,get,funds:stock.funds,all:true};
  }
  function commitExchange(quote){
    if(!quote || activeGame()!=="poe2")return false;
    const {from,to,debit,credit}=quote;
    const stock=inventory(collectionReceipts());
    const live=quote.all ? quoteAll(from,to,stock) : exchangeQuote(from,to,debit,stock);
    if(live?.debit!==debit)return false;
    if(!live || !sameFunds(quote.funds,live.funds) || quote.give!==live.give ||
       quote.get!==live.get || credit!==live.credit)return false;
    const history=state.poe2Cards?.exchanges;
    const receipt={from,to,debit,credit,at:Date.now()};
    return saveBinder({exchanges:[receipt,...(Array.isArray(history)?history:[])]});
  }

  const collectible=id=>pool.get(id) || currencies.get(id);
  // This set's imprint stays the same when a card is opened in a later year.
  const firstSet={edition:"1st Edition",year:2026};
  const setImprint='<span class="uv-setline">'+firstSet.edition+' · '+firstSet.year+'</span>';
  const seriesSize=item=>item.bonus ? currencies.size : issueSize;
  let edition,issueSize,catalogue;
  function loadCatalog() {
    edition={...window.SSECardEdition};
    // Keep the printed numbers and binder capacity after retiring 467/468.
    issueSize=Math.max(...Object.values(edition).map(entry=>Number(entry.mark)));
    for(const item of currencies.values()){
      edition[item.id]={mark:item.mark,type:"Currency bonus",lore:"1 "+item.name,faction:"neutral"};
    }
    pool = new Map(window.SSEUniqueCatalog.map(item=>[item.id,item]));
    catalogue=[...pool.values(),...currencies.values()];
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
  // not evidence that 491 individual trade searches are needed.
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
  function checkCardPrice(item){
    if(usesTrade(item))queueCardTrade(item,usesTrade);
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
      for(const row of rows){
        const observed=dated ? row?.marketAt : feed.fetchedAt;
        if(!(observed>0) || observed>now || now-observed>=PRICE_LIFETIME)continue;
        available.add(category);
        if(!row?.name || !row.baseType || row.lowConfidence || !(row.listings>=5) ||
           !Number.isFinite(row.divine) || row.divine<=0)continue;
        expires=Math.min(expires,observed+PRICE_LIFETIME);
        const key=listingKey(row.name,row.baseType,row.variant);
        const prev=offers.get(key);
        if(!prev || row.listings>prev.listings)offers.set(key,row);
      }
    }
    const items=new Map(), tradeIds=new Set();
    let total=0, priced=0, fallback=0, traded=0;
    for(const item of pool.values()){
      const jewel=item.type==="Jewels";
      const alias=listingAliases.get(item.id);
      const row=offers.get(listingKey(item.name,item.base)) || (alias && offers.get(listingKey(...alias)));
      const cached=(jewel || !row) ? tradeValue(item) : undefined;
      // Track gaps by category on each refresh. A recovered poe.ninja row
      // supersedes a fallback quote, while jewels prefer unidentified trade.
      if(jewel || (!row && (knownGaps.has(item.id) || cached ||
          (available.size && available.has(ninjaUniqueType(item.type) || "UniqueWeapons")))))tradeIds.add(item.id);
      if(item.id==="Voices")continue;
      const offer=cached || row;
      const tier=offer?.divine>0 ? bands.findIndex(min=>offer.divine>=min) : item.tier ?? null;
      if(cached?.divine>0)traded++;
      else if(row)priced++;
      else if(tier!==null)fallback++;
      const weight=tierWeights[tier] ?? UNKNOWN_WEIGHT;
      total+=weight;
      items.set(item.id,{tier,weight,divine:offer?.divine});
    }
    return {items,total,priced,traded,tradeIds,fallback,expires,exaltedPerDivine:feed?.exaltedPerDivine,league:feed?.league,at:feed?.fetchedAt,tables:feed?.tables};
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
    market.league=league;
    market.revision=revision;
    market.chaosPerDivine=feed?.chaosPerDivine;
    return true;
  }
  function marketLabel(divine,rate){
    return divine>=1 || !(rate>0) ? amountText("divine",divine) : ex(divine*rate);
  }
  function dropInfo(item) {
    if(item.bonus)return chanceText(currencyOdds()[item.art])+" per pack";
    const trade=cachedTrade(item);
    if(item.id==="Voices")return trade.source+" · 1 in "+VOICES_ONE_IN.toLocaleString("en-US")+" Special draws";
    const now=market.items.get(item.id);
    const price=trade?.source || (now.divine ? marketLabel(now.divine,market.exaltedPerDivine)+" market" : "");
    return (price?price+" · ":"")+pct(now.weight,market.total)+" per SSE draw";
  }
  function tierOdds() {
    const counts=Array(bands.length+1).fill(0);
    for(const item of market.items.values())counts[item.tier??bands.length]++;
    const source=market.priced ?
      market.league+" · "+market.priced+" poe.ninja prices · "+new Date(market.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) :
      market.traded?market.league:"Offline tiers";
    find("basis").textContent=[source,market.traded && market.traded+" cached trade prices",market.fallback && market.fallback+" by PoE Ladder tier",
      counts[bands.length] && counts[bands.length]+" unranked"].filter(Boolean).join(" · ");
    const odds=currencyOdds();
    find("currencyodds").innerHTML=units.map(u=>`<tr><td>${currency(u).name}</td><td>${money(u,1)}</td><td>${chanceText(odds[u])}</td></tr>`).join("");
    find("voicesodds").innerHTML=packs.map(product=>
      `<tr><th scope="row">${product.name}</th><td>1 in ${Math.round(VOICES_ONE_IN*100/product.special).toLocaleString("en-US")}</td></tr>`
    ).join("");
    find("bands").innerHTML=counts.map((count,i)=>{
      const unknown=i===bands.length,weight=tierWeights[i]??UNKNOWN_WEIGHT;
      const range=unknown?"No tier":i===0?"≥ "+bands[i]:i===bands.length-1?"< "+bands[i-1]:bands[i]+" to < "+bands[i-1];
      return `<tr><th scope="row">${tierLabel(unknown?null:i)}</th><td>${range}</td><td>${count}</td>
        <td>${count?pct(weight,market.total):"—"}</td><td>${pct(weight*count,market.total)}</td></tr>`;
    }).join("");
  }
  function showRates(show) {
    if(show)tierOdds();
    hideHint();
    find("main").hidden=show;
    find("rates").hidden=!show;
    if(show)find("return").focus({preventScroll:true});
    else if(dialog.isConnected){openShop();find("odds").focus({preventScroll:true});}
  }

  // SSE-only cards and currencies. The first nine items are always Standard.
  // Percentages below are mutually exclusive rolls for the final card.
  // Pack IDs also identify saved purchases and wrapper artwork.
  const packs=[
    {id:"standard",name:"Standard Pack",divines:1,holo:9.9,special:.1},
    {id:"celestial",name:"Exalt Pack",orb:"exalted",divines:2,holo:38,special:2},
    {id:"eclipse",name:"Divine Pack",orb:"divine",divines:3,holo:95,special:5}
  ];
  // The display is a single checkout for sealed Standard packs. Keep it
  // out of the finish table and the wrapper shader's grade numbers.
  const booster={id:"booster",name:"Booster Box",divines:15,size:18};
  const welcomePacks=[...Array(10).fill("standard"),"celestial","eclipse"];
  const offers=[...packs,booster];
  const packPrice=p=>money("divine",p.divines);
  const packFor=box=>packs.find(p=>p.id===box?.purchase?.type) || packs[0];
  const queueFor=box=>box.purchase?.type===booster.id ? booster.id : packFor(box).id;
  const packOdds=p=>finishes.map((finish,i)=>[finish.name,numberText([100-p.holo-p.special,p.holo,p.special][i])+"%"]);
  const packContents=()=>["1 currency card",PACK_SIZE+" item cards"];
  function describeWrapper(wrap,p){
    wrap.setAttribute("aria-description",packContents().join(" + ")+". Final item odds. "+
      packOdds(p).map(([label,percent])=>label+" "+percent).join(", ")+".");
  }
  const ex=n=>amountText("exalted",n);
  const finishBonus=[1,2,5];
  const fallbackOffers=[110,55,18,5,3,1];
  function offerFor(item,rank) {
    if(item.bonus)return {amount:1,unit:item.art,source:"Currency card",priced:false};
    const trade=cachedTrade(item);
    const data=trade || market.items.get(item.id);
    const rate=market.exaltedPerDivine;
    const value=trade?trade.value:data.divine*rate;
    const priced=Number.isFinite(value) && value>0;
    if(trade && !priced)return {amount:0,unit:"exalted",source:trade.source,priced:false,
      unavailable:trade.at?"Refresh Economy":trade.source};
    // Full credit through 10 ex. The reduced share above that and a cap
    // keep one exceptional listing from funding unlimited packs.
    const base=priced ? Math.min(500,Math.max(1,Math.round(Math.min(value,9+value*.1)))) :
      fallbackOffers[data.tier] ?? 2;
    const source=trade ? trade.source : data.divine ? marketLabel(data.divine,rate)+" market"+(priced?"":" · estimated offer") :
      data.tier==null ? "Unpriced estimate" : "Tier estimate";
    return {amount:base*finishBonus[rank],unit:"exalted",source,priced};
  }

  // Keep the league quote separate from the reduced, finish-adjusted SSE
  // payout. Refresh these labels without re-dealing the current card.
  function cardPriceLine(item,rank,mode="pull"){
    const compact=mode==="summary", inspect=mode==="inspect";
    const trade=cachedTrade(item);
    const pending=usesTrade(item) && cardTradePending(item);
    const divine=trade?.divine ?? market.items.get(item.id)?.divine;
    const rate=market.exaltedPerDivine;
    let price=trade?.price;
    if(!price && divine>0)price=divine<1 && rate>0 ?
      {unit:"exalted",amount:divine*rate} : {unit:"divine",amount:divine};
    const parts=[];
    if(!item.bonus){
      const source=trade?.at?"Trade":compact?"Market":"poe.ninja";
      const at=trade?.at || market.at;
      const detail=price?(trade?.at?"Trade":"poe.ninja")+" · "+new Date(at).toLocaleString():"";
      const equivalent=!compact && price?.unit==="exalted" && divine>=.01 && divine<1 ?
        ' <small class="uv-div-equivalent">('+esc(amountText("divine",divine))+')</small>':"";
      const quote=price?'<span class="uv-value-label">'+source+'</span>'+money(price.unit,price.amount)+equivalent:
        '<span class="uv-value-empty">No market price</span>';
      parts.push('<span class="uv-market-value" title="'+esc(detail)+'">'+
        (pending && !trade?.at?'<span class="uv-value-empty">Checking trade…</span>':quote)+'</span>');
    }
    if(!inspect){
      const offer=offerFor(item,rank);
      if(!offer.unavailable && (!pending || trade?.at)){
        parts.push('<span class="uv-sell-value"><span class="uv-value-label">'+(compact?"SSE":"SSE offer")+
          '</span>'+money(offer.unit,offer.amount)+'</span>');
      }
    }
    return parts.join("");
  }
  function paintPullPrices(){
    if(!packRun?.cards)return;
    for(const node of find("pack").querySelectorAll("[data-pull-price]")){
      const c=packRun.cards[Number(node.dataset.pullPrice)];
      const html=cardPriceLine(collectible(c.item),savedFinish(c),packRun.phase);
      if(node.innerHTML!==html)node.innerHTML=html;
    }
  }

  // Quotes bind to individual receipts, prices, and the last-copy warning.
  // No mutation until the confirmation has been checked against current data.
  function quoteSale(cart,stock,scope="all") {
    const lines=[],credits=wallet();
    let quantity=0,last=0;
    const book=readBinder(stock.counts);
    for (const [key,n] of cart) {
      const print=book.prints.get(key);
      if (!print || !Number.isSafeInteger(n) || n<1) return;
      const {item,rank}=print;
      const copies=stock.counts.get(item.id).byFinish[rank];
      if (n>copies.length) return;
      const {amount,unit,source,priced}=offerFor(item,rank);
      if(!amount)return;
      const final=n===copies.length;
      if (final) last++;
      const filed=book.locations.get(key)||[], slot=filed[0];
      const loose=copies.length-filed.length;
      if((scope==="stash" && n>loose) || (scope==="binder" && n>filed.length))return;
      // A normal sale takes loose copies first. A binder sale names every
      // pocket it would empty so a changed placement invalidates the quote.
      let unfile=filed.slice(0,scope==="binder"?n:Math.max(0,n-loose));
      if(Number.isInteger(scope)){
        if(!filed.includes(scope) || n!==1)return;
        unfile=[scope];
      }
      const sleeve=final ? sleeveFor(key).id : null;
      const fit=final && sleeve!=="bare" ? sleeveFitFor(key) : null;
      quantity+=n;
      credits[unit]+=amount*n*SCALE;
      lines.push({key,item,rank,n,amount,unit,source,priced,slot,unfile,sleeve,fit,final,copies:copies.slice(-n)});
    }
    if (lines.length && units.every(u=>Number.isSafeInteger(stock.funds[u]+credits[u])))
      return {scope,lines,quantity,last,credits,funds:stock.funds,total:credits.exalted/SCALE};
  }
  function sellCards(quote) {
    if (activeGame()!=="poe2" || !quote?.lines?.length) return false;
    syncMarket();
    const stock=inventory(collectionReceipts());
    const cart=new Map(quote.lines.map(line=>[line.key,line.n]));
    const live=quoteSale(cart,stock,quote.scope);
    if (!live || live.lines.length!==quote.lines.length || !sameFunds(live.funds,quote.funds) ||
        !sameFunds(live.credits,quote.credits) || live.last!==quote.last) return false;
    for (const [i,line] of live.lines.entries()) {
      const before=quote.lines[i];
      if (line.amount!==before.amount || line.final!==before.final || line.slot!==before.slot ||
          line.sleeve!==before.sleeve || line.fit!==before.fit || line.source!==before.source ||
          line.unfile.length!==before.unfile.length || line.unfile.some((slot,j)=>slot!==before.unfile[j]) ||
          line.copies.some((card,j)=>card!==before.copies[j] || card.sale)) return false;
    }
    const slots={...state.poe2Cards?.slots}, sleeves=printSettings("sleeves");
    const sleeveFits=printSettings("sleeveFits");
    const at=Date.now();
    for (const line of live.lines) {
      for(const slot of line.unfile)delete slots[slot];
      if(line.final){
        for(const [slot,key] of Object.entries(slots))if(currentPrint(key)===line.key)delete slots[slot];
        delete sleeves[line.key];
        delete sleeveFits[line.key];
      }
      for(const card of line.copies)card.sale=line.item.bonus ? {unit:line.unit,amount:1,at} : {exalts:line.amount,at};
    }
    try { saveBinder({slots,sleeves,sleeveFits}); }
    catch (e) {
      for(const line of live.lines)for(const card of line.copies)delete card.sale;
      throw e;
    }
    return true;
  }
  function buyPack(id,payment) {
    if(activeGame()!=="poe2" || payment?.id!==id || payment.needed!==0)return false;
    const product=offers.find(p=>p.id===id);
    const stock=inventory(collectionReceipts());
    const live=paymentFor(product,stock);
    if(!live || live.needed || live.cost!==payment.cost || live.change!==payment.change ||
       !sameFunds(live.funds,payment.funds) || !sameFunds(live.debits,payment.debits) ||
       !sameFunds(live.usedRates,payment.usedRates))return false;
    // One atomic save. Only the first pack carries the charge and change.
    // Each sealed pack has its own seed, retained when it is opened.
    const purchase={type:id,unit:"divine",cost:live.cost};
    if(live.debits.divine!==live.cost){
      purchase.debits=live.debits;
      purchase.change=live.change;
    }
    const at=Date.now();
    const rows=Array.from({length:product.size || 1},(_,i)=>({
      at,uniqueBox:{seed:crypto.getRandomValues(new Uint32Array(1))[0],purchase:i?{type:id}:purchase}
    }));
    return saveBinder({packs:[...rows,...timedCardPacks()]});
  }

  function redeemWelcome(code) {
    if(activeGame()!=="poe2" || state.poe2Cards?.welcomeClaimed ||
       typeof code!=="string" || code.trim().toUpperCase()!=="WELCOME")return false;
    // Type-only receipts use the normal pack queue and carry no shop charge.
    const at=Date.now();
    const seeds=crypto.getRandomValues(new Uint32Array(welcomePacks.length));
    const rows=welcomePacks.map((type,i)=>({at,uniqueBox:{seed:seeds[i],purchase:{type}}}));
    return saveBinder({welcomeClaimed:true,packs:[...rows,...timedCardPacks()]});
  }

  const validBox = box => box && Number.isInteger(box.seed) && box.seed>=0 && box.seed<4294967296;
  function inventory(logs) {
    const counts = new Map(), available = new Set(), trades = new Map();
    // Keep the ordering independent of the sale ledger and pack queue.
    const acquired=new Map();
    const queue=new Map();
    const funds=wallet();
    const exchanges=state.poe2Cards?.exchanges;
    if(Array.isArray(exchanges))for(const swap of exchanges){
      if(!swap || !units.includes(swap.from) || !units.includes(swap.to) || swap.from===swap.to ||
         !safeAmount(swap.debit) || !safeAmount(swap.credit))continue;
      funds[swap.from]-=swap.debit;
      funds[swap.to]+=swap.credit;
    }
    let sealed = 0, next, nextAt = Infinity, foils = 0, spares = 0, carton;
    for (const row of logs) {
      const box = row?.uniqueBox;
      if (!validBox(box)) continue;
      // Purchases keep their paid price when opened. A sale only pays while
      // its underlying receipt remains valid, including chained trade rewards.
      const {exalts:paid,debits,change}=box.purchase || {};
      if (debits && units.every(u=>Number.isSafeInteger(debits[u]) && debits[u]>=0) &&
          units.some(u=>debits[u]>0) && Number.isSafeInteger(change) && change>=0) {
        for(const unit of units)funds[unit]-=debits[unit];
        funds.exalted+=change;
      } else if (safeAmount(paid) && safeAmount(paid*SCALE)) funds.exalted-=paid*SCALE;
      else if (units.includes(box.purchase?.unit) && safeAmount(box.purchase.cost)) funds[box.purchase.unit]-=box.purchase.cost;
      // A Booster Box is a contiguous batch. Its first receipt carries
      // the price and the physical state of the box, even after reload.
      const boxed=box.purchase?.type===booster.id;
      if(boxed){
        if(!carton || box.purchase.cost || row.at!==carton.at || carton.size>=booster.size){
          const stage=box.purchase.carton;
          carton={receipt:box.purchase,at:row.at,size:0,remaining:0,
            stage:stage==="bare" || stage==="open"?stage:"wrapped"};
        }
        carton.size++;
        if(box.item)carton.stage="open";
        else carton.remaining++;
      }
      if (!box.item) {
        sealed++;
        // Boss receipts and timed receipts are separate newest-first queues.
        const at = Number.isFinite(row.at) ? row.at : 0;
        if (at <= nextAt) { next = box; nextAt = at; }
        const id=queueFor(box);
        const entry=queue.get(id) || {count:0,at:Infinity};
        entry.count++;
        if(at<=entry.at){
          entry.next=box;entry.at=at;
          if(boxed)entry.carton=carton;
        }
        queue.set(id,entry);
      } else {
        if (!pool.has(cardId(box.item)))continue;
        const at=Number.isSafeInteger(box.openedAt)?box.openedAt:Number.isFinite(row.at)?row.at:0;
        available.add(box);
        acquired.set(box,at+.5);
        if (Array.isArray(box.extraCards) && box.extraCards.length===PACK_SIZE-1){
          // A previously opened pack has no bonus. Never mint one on reload.
          const bonus=box.bonus;
          if(bonus && bonus.seed===box.seed && !bonus.foil && currencies.has(bonus.item)){
            available.add(bonus);
            acquired.set(bonus,at);
          }
          for(const [i,card] of box.extraCards.entries())if(validBox(card) && pool.has(cardId(card.item))){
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
      if(bonus && box.sale?.unit===bonus.art && box.sale.amount===1){
        funds[bonus.art]+=SCALE;
        continue;
      }
      if (!bonus && safeAmount(box.sale?.exalts) && safeAmount(box.sale.exalts*SCALE)) {
        funds.exalted+=box.sale.exalts*SCALE;
        continue;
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
    return { acquired, counts, sealed, next, foils, spares, queue, funds, balance:funds.exalted/SCALE };
  }

  function mixSeed(seed) {
    let index = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    index = Math.imul(index ^ (index >>> 15), 0x846ca68b);
    return (index ^ (index >>> 16)) >>> 0;
  }
  function reward(seed, foilChance=FOIL_CHANCE, product=packs[0]) {
    syncMarket();
    let rank=0;
    if(product!==packs[0]){
      const percent=seed/4294967296*100;
      rank=percent<product.holo?1:percent<product.holo+product.special?2:0;
    }else if(foilChance){
      rank=finishes.indexOf(rollFinish(seed * (FOIL_CHANCE/foilChance)));
    }
    // The first nine items and all other non-Special draws use only the
    // regular table. This never takes a ticket away from a pack's foil odds.
    // Each Special interval is contiguous in the uniform seed space. Pick
    // one ticket in each block rather than rescaling the pool of other IDs.
    if(rank===2 && seed%VOICES_ONE_IN===0){
      const {divine,at}=cachedTrade(pool.get("Voices"));
      return {item:"Voices",foil:true,finish:"gold",draw:{tier:null,weight:1,total:VOICES_ONE_IN,divine,at,league:market.league}};
    }
    let ticket=mixSeed(seed)/4294967296*market.total;
    let item;
    for (const [id,drop] of market.items) {
      item=id;
      ticket-=drop.weight;
      if(ticket<0)break;
    }
    const drop=market.items.get(item);
    return {item,foil:rank>0,finish:finishes[rank].id,
      draw:{...drop,total:market.total,league:market.league,at:market.at}};
  }

  // No card moves until confirmation. Re-read the logs in case a kill was
  // removed or the collection changed while the selection was on screen.
  function tradeCopies(inputs) {
    if (activeGame()!=="poe2" || inputs.length!==TRADE_SIZE || new Set(inputs).size!==TRADE_SIZE) return;
    const {counts} = inventory(collectionReceipts());
    const book=readBinder(counts),spending=new Set(inputs);
    for(const box of inputs){
      if (!pool.has(cardId(box.item)))return;
      const rank=savedFinish(box),copies=counts.get(cardId(box.item))?.byFinish[rank];
      const keep=book.locations.get(printKey(cardId(box.item),rank))?.length||1;
      if(!copies?.includes(box) || copies.filter(copy=>!spending.has(copy)).length<keep)return;
    }
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const result = {seed,openedAt:Date.now(),...reward(seed,TRADE_FOIL_CHANCE)};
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


  // The original seed stays on the last card, keeping its item and finish
  // odds. The other nine draws can repeat and always use Standard stock.
  const PACK_SIZE=10;
  const CARDS_PER_PACK=PACK_SIZE+1; // The currency bonus opens first.
  function packCards(seed,product=packs[0]) {
    const cards=[];
    for(let i=1;i<PACK_SIZE;i++){
      const cardSeed=(seed+Math.imul(i,0x9e3779b9))>>>0;
      const {item}=reward(cardSeed,0);
      cards.push({seed:cardSeed,item,foil:false,finish:"standard"});
    }
    cards.push({seed,...reward(seed,FOIL_CHANCE,product)});
    return cards;
  }
  // Unwrapping and lifting the lid only advance the presentation. No
  // purchases, draws or new seeds are created by either gesture.
  function advanceCarton(sealed,stage){
    if(activeGame()!=="poe2")return false;
    const batch=inventory(collectionReceipts()).queue.get(booster.id);
    if(!batch || batch.next!==sealed || batch.carton.stage!==stage || stage==="open")return false;
    const {receipt}=batch.carton,previous=receipt.carton;
    receipt.carton=stage==="wrapped"?"bare":"open";
    try {save();}
    catch(error){
      if(previous===undefined)delete receipt.carton;
      else receipt.carton=previous;
      throw error;
    }
    return true;
  }
  // Only a completed tear spends a pack. The last card keeps the original
  // receipt shape, so old single-card rewards and trades need no migration.
  function collectPack(sealed,stock) {
    if(activeGame()!=="poe2" || !sealed || sealed.item)return;
    const product=packFor(sealed);
    const receipts=collectionReceipts();
    if((stock || inventory(receipts)).queue.get(queueFor(sealed))?.next!==sealed)return;
    const log=receipts.find(row=>row?.uniqueBox===sealed);
    const cards=packCards(sealed.seed,product);
    const bonus=currencyCard(sealed.seed);
    log.uniqueBox={...sealed,openedAt:Date.now(),...cards.at(-1),extraCards:cards.slice(0,-1),bonus};
    try { save(); }
    catch(error) { log.uniqueBox=sealed;throw error; }
    return [bonus,...cards];
  }
  let view = null, focusReturn, tooltipTarget, surface, hoverTimer, stashPreview;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let packRun=null;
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
  function turnWrapper(wrap,film,allow) {
    const restPitch=wrap.closest("[data-pack=booster]")?-15:3;
    const toggle=bindTurn(wrap,{
      allow,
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
    if(!film && !reduced())aim(0,0);
    wrap.onpointerleave=()=>{wrap.style.removeProperty("--reflection");aim(0,0);};
    wrap.addEventListener("pointermove",e=>{
      if(reduced() || e.pointerType==="touch" || wrap.classList.contains("tearing"))return;
      const r=wrap.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      wrap.style.setProperty("--reflection",(100*clamp01(1-x)).toFixed(1)+"%");
      aim(2*x-1,2*y-1);
    });
  }

  // Use the same half-turn for the wrapper mesh, its CSS fallback, and
  // both faces of a print. Pointer capture keeps the grip at the thin edge.
  function bindTurn(host,{back,flip,allow=()=>true,rotate,tap=false}){
    let grip=null,frame=0,swallow=false;
    const pose=angle=>{
      host.style.setProperty("--hand-turn",angle*180+"deg");
      rotate?.(angle);
    };
    function clear(){
      cancelAnimationFrame(frame);
      host.style.removeProperty("--hand-turn");
      host.removeAttribute("data-turning");
      rotate?.(null);
    }
    function settle(start,end,change){
      if(change)flip();
      const at=performance.now();
      const step=now=>{
        const t=reduced()?1:clamp01((now-at)/210);
        if(t>=1 || !host.isConnected || !host.getClientRects().length)return clear();
        pose(end+(start-end)*(1-t)**3);
        frame=requestAnimationFrame(step);
      };
      step(at);
    }
    function toggle(){
      if(grip)return;
      clear();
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
        hideHint();press?.release();surface?.clear();
        host.setAttribute("data-turning","");
      }
      grip.delta=travel(e);
      if(!reduced())pose(grip.start+grip.delta);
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
      if(swallow && e.detail){
        e.stopImmediatePropagation();e.preventDefault();swallow=false;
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

  function endPack() {
    const run=packRun;
    if(!run)return;
    run.sleeve?.dispose();
    packRun=null;
    cancelAnimationFrame(run.frame);
    clearTimeout(run.timer);
    const scene=find("pack");
    press?.clear(scene);
    scene.hidden=true;scene.replaceChildren();
    dialog.classList.remove("uv-showing");
    find("main").hidden=false;
    if(!dialog.isConnected)return;
    const origin=find("open");
    (origin.disabled ? find("album") : origin).focus({preventScroll:true});
  }

  function boxAction(carton){
    return carton.stage==="wrapped"?"Unwrap box":carton.stage==="bare"?"Lift lid":"Take a pack";
  }
  // Peel, lift, fold the side wings in, then slide the tab between the
  // two back walls. Driving every fold from one value also lets it reverse.
  function poseCarton(wrap,position){
    const pull=clamp01(position),lift=clamp01(position-1),s=wrap.style;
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
  function moveCarton(wrap,start,end,duration,done){
    const at=performance.now();
    function animate(now){
      if(!wrap.isConnected)return;
      const t=reduced() || duration<=0?1:clamp01((now-at)/duration);
      poseCarton(wrap,start+(end-start)*t*t*(3-2*t));
      if(t<1)requestAnimationFrame(animate);
      else done();
    }
    animate(at);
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
        <button type="button" class="uv-back" data-v-packexit>‹ Collection</button>
        <span class="uv-label">Booster Box · ${carton.remaining} sealed packs</span>
      </div>
      <div class="uv-carton-scene">
        <div class="uv-ripper" data-v-carton aria-hidden="true">
          <span class="uv-wrap-turn">${cartonArt(carton.remaining)}</span>
        </div>
        <div class="uv-pack-instructions">
          <p role="status" data-v-boxnote></p>
          <button type="button" class="uv-button uv-open" data-v-boxaction></button>
        </div>
      </div>`;
    const wrap=find("carton"),button=find("boxaction"),note=find("boxnote");
    find("packexit").onclick=endPack;
    function show(){
      note.textContent=stage==="wrapped"?"Pull the gold tab to the left.":stage==="bare"?
        "Lift the front flap to open the box.":"Take a sealed Standard pack.";
      button.textContent=boxAction({stage});
      poseCarton(wrap,position);
      busy=false;
    }
    function take(){
      if(!busy && run===packRun){
        endPack();
        unseal(booster.id);
      }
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
          refresh(true);
        }
        show();
      });
    }
    button.onclick=()=>{
      if(busy || grip)return;
      if(stage==="open")take();
      else settle(0,true);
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
        if(stage==="open")return;
        const distance=stage==="wrapped"?grip.x-e.clientX:grip.y-e.clientY;
        grip.value=clamp01(distance/(grip.size*(stage==="wrapped"?.73:.52)));
        poseCarton(wrap,position+grip.value);
      }else if(!grip && !reduced()){
        const r=wrap.getBoundingClientRect(),x=clamp01((e.clientX-r.left)/r.width),y=clamp01((e.clientY-r.top)/r.height);
        wrap.style.setProperty("--reflection",100*(1-x)+"%");
        wrap.style.setProperty("--yaw",(-10+16*(x-.5))+"deg");
        wrap.style.setProperty("--pitch",(-17-10*(y-.5))+"deg");
      }
    };
    wrap.onpointerleave=()=>{
      if(grip)return;
      for(const k of ["--reflection","--pitch","--yaw"])wrap.style.removeProperty(k);
    };
    wrap.onpointerup=wrap.onpointercancel=wrap.onlostpointercapture=e=>{
      if(!grip || grip.id!==e.pointerId)return;
      const {value}=grip;
      grip=null;
      const released=e.type==="pointerup";
      if(stage==="open"){if(released)take();return;}
      settle(value,released && value>=.46);
    };
    show();
    button.focus({preventScroll:true});
  }
  function unseal(id) {
    if(packRun || opening || exchange || view || !dialog?.isConnected || activeGame()!=="poe2")return;
    const stock=inventory(collectionReceipts());
    if (!id && stock.queue.size>1) return openShop();
    const sealed=id ? stock.queue.get(id)?.next : stock.next;
    const product=packFor(sealed);
    if(!sealed)return refresh();
    hideHint();surface?.clear();
    const carton=stock.queue.get(queueFor(sealed))?.carton;
    if(carton && carton.stage!=="open")return unpackCarton(sealed,carton);
    const run=packRun={sealed,product,index:-1,phase:"sealed"};
    const scene=find("pack");
    find("main").hidden=true;
    dialog.classList.add("uv-showing");
    scene.hidden=false;
    scene.dataset.step="sealed";
    scene.dataset.pack=product.id;
    scene.innerHTML=`
      <div class="uv-pack-bar">
        <button type="button" class="uv-back" data-v-packexit>‹ Collection</button>
        <span class="uv-label">${product.name}</span>
        <button type="button" class="uv-back" data-v-skipcards hidden>Reveal all ›</button>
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
          <p role="status" data-v-ripnote>Turn the pack over for odds. Drag across the top seam to open it.</p>
          <div class="uv-open-actions">
            <button type="button" class="uv-button uv-open" data-v-tear>Tear open</button>
          </div>
        </div>
      </div>`;
    find("packexit").onclick=endPack;
    find("skipcards").onclick=()=>packSummary(run);
    find("tear").onclick=()=>tearPack(run);
    const wrap=find("ripper");
    describeWrapper(wrap,product);
    run.sleeve=fitWrapper(wrap,run);
    let drag;
    const onSeam=(e,r)=>e.clientY<=r.top+r.height*.16;
    turnWrapper(wrap,run.sleeve,(e,r)=>run.phase==="sealed" && !drag && !onSeam(e,r));
    wrap.focus({preventScroll:true});
    wrap.onpointerdown=e=>{
      if(e.button!==0 || drag || run.phase!=="sealed")return;
      const rect=wrap.getBoundingClientRect();
      if(!e.isPrimary || !onSeam(e,rect))return;
      wrap.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,w:rect.width,sign:e.clientX<rect.left+rect.width/2?1:-1};
      wrap.classList.toggle("from-right",drag.sign<0);
      wrap.classList.add("tearing");
    };
    wrap.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const amount=clamp01((e.clientX-drag.x)*drag.sign/(drag.w*.60));
      run.sleeve.pull(amount,drag.sign);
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
  }

  function tearPack(run) {
    if(run!==packRun || run.phase!=="sealed" || !dialog.isConnected || activeGame()!=="poe2")return;
    run.phase="saving";
    const before=inventory(collectionReceipts());
    try { run.cards=collectPack(run.sealed,before); }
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
    run.phase="tearing";
    refresh(true);
    paintPackCount();
    find("pack").querySelector(".uv-label").textContent="1 currency + 10 items added";
    const wrap=find("ripper");
    wrap.style.setProperty("--rip","1");
    wrap.classList.add("torn");
    run.sleeve.release();
    find("instructions").hidden=true;
    wrap.tabIndex=-1;
    find("skipcards").hidden=false;
    if(reduced())showPackCard(run,0);
    else {
      wrap.querySelector(".uv-packet-stack").innerHTML=cardEdges(run.cards.length-1)+cardBack();
      applyPrints(find("pack"));
      run.timer=setTimeout(()=>showPackCard(run,0),430);
    }
  }

  // Each card under the top print contributes an edge. Only the exposed
  // card needs a live foil surface, and the next pull stays concealed.
  function cardEdges(count){
    return Array.from({length:count},(_,i)=>'<i class="uv-stock-edge" style="--leaf:'+(count-i)+'"></i>').join("");
  }
  function showPackCard(run,index) {
    if(packRun!==run || run.phase==="summary")return;
    if(index>=run.cards.length)return packSummary(run);
    const scene=find("pack"),slot=find("stackspace"),c=run.cards[index];
    const last=index===run.cards.length-1,rank=savedFinish(c),item=collectible(c.item);
    run.index=index;run.phase="cards";
    syncMarket();
    checkCardPrice(item);
    scene.dataset.step="cards";
    find("packfollow").innerHTML=`<strong>${item.bonus?"Currency bonus":"Item "+index+" / "+PACK_SIZE}</strong>
      <span class="uv-pack-pips" aria-hidden="true">${run.cards.map((_,i)=>`<i class="${i<index?"past":i===index?"current":""}"></i>`).join("")}</span>`;
    const earlier=slot.querySelector(".uv-pull:not(.departing)");
    if(earlier){
      earlier.disabled=true;
      earlier.setAttribute("aria-hidden","true");
      earlier.classList.add("departing");
      if(reduced())earlier.remove();
      else earlier.onanimationend=e=>{if(e.target===earlier)earlier.remove();};
    }else {run.sleeve.dispose();slot.replaceChildren();}
    const button=document.createElement("button");
    button.type="button";button.className="uv-pull";
    button.setAttribute("aria-label",item.name+" · "+finishes[rank].name+" · "+(last?"See all 11":"Next card"));
    button.dataset.print=finishes[rank].id;
    button.innerHTML=twoSides(item,rank);
    slot.querySelector(".uv-pack-below")?.remove();
    if(!last)slot.insertAdjacentHTML("afterbegin",'<span class="uv-pack-below" aria-hidden="true">'+
      cardEdges(run.cards.length-index-2)+cardBack(true)+'</span>');
    slot.appendChild(button);
    applyPrints(scene);
    const info=find("instructions");
    info.hidden=false;
    info.innerHTML=`<div class="uv-pull-caption" aria-live="polite">
        <p class="uv-pull-name">${esc(item.name)}${item.bonus?"":" <span>"+finishes[rank].name+"</span>"}</p>
        <div class="uv-card-value" id="uv-pull-value" data-pull-price="${index}"></div>
      </div>
      <button type="button" class="uv-button uv-open" data-v-nextcard>${last?"See all 11":"Next card  ›"}</button>`;
    button.setAttribute("aria-describedby","uv-pull-value");
    paintPullPrices();
    const advance=()=>{
      if(run!==packRun || run.phase!=="cards" || run.index!==index)return;
      if(run.ready && performance.now()<run.ready)return;
      showPackCard(run,index+1);
    };
    run.ready=performance.now()+(reduced()?0:last?600:245);
    find("nextcard").onclick=button.onclick=advance;
    button.focus({preventScroll:true});
    bindTurn(button,{
      allow:()=>run.phase==="cards" && run.index===index,
      back:()=>button.hasAttribute("data-back"),
      flip:()=>{
        const rear=button.toggleAttribute("data-back");
        press?.draw(scene,.25,-.14,rear);
      }
    });
    button.onpointermove=e=>{
      if(reduced() || e.pointerType==="touch")return;
      tilt(button,e);
      if(rank && !button.hasAttribute('data-back')){
        const r=button.getBoundingClientRect();
        press?.draw(scene,2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1);
      }
    };
    button.onpointerleave=()=>button.querySelector(".uv-holder")?.removeAttribute("style");
    if(!reduced())packSpark(run,rank,slot,item);
  }

  function packSpark(run,rank,slot,item) {
    cancelAnimationFrame(run.frame);
    slot.querySelector(".uv-pack-magic")?.remove();
    if(!rank)return;
    const canvas=document.createElement("canvas");
    canvas.className="uv-pack-magic";
    slot.prepend(canvas);
    const paint=drawMagic(canvas,rank,item),start=performance.now();
    const revealAt=run.index===run.cards.length-1 ? .23 : .13;
    function light(now){
      if(run!==packRun || run.phase!=="cards" || !canvas.isConnected)return;
      const t=(now-start)*.001;
      if(t>2.55){
        canvas.remove();
        if(rank===2 && press && !reduced()){
          const step=run.index,host=find("pack");let prior=now;
          function drift(ts){
            if(run!==packRun || run.phase!=="cards" || run.index!==step || !host.isConnected || reduced())return;
            if(ts-prior>=32){prior=ts;press?.ember(host);}
            run.frame=requestAnimationFrame(drift);
          }
          run.frame=requestAnimationFrame(drift);
        }
        return;
      }
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(t>=revealAt)paint?.(t+1.43,w,h,h/1000,0,0);
      run.frame=requestAnimationFrame(light);
    }
    run.frame=requestAnimationFrame(light);
  }

  function packSummary(run) {
    if(!run.cards || run.phase==="summary" || run!==packRun)return;
    clearTimeout(run.timer);cancelAnimationFrame(run.frame);
    run.sleeve.dispose();
    run.phase="summary";
    const scene=find("pack");
    scene.dataset.step="summary";
    find("skipcards").hidden=true;
    const last=run.cards.at(-1),count=run.fresh.filter(Boolean).length;
    syncMarket();
    const pulls=run.cards.map((c,i)=>{
      const item=collectible(c.item),rank=savedFinish(c);
      checkCardPrice(item);
      return `<button type="button" class="uv-pack-pick" data-pick="${i}" data-print="${finishes[rank].id}"
        aria-describedby="uv-pick-value-${i}" aria-label="${esc(item.name)} · ${finishes[rank].name} · Inspect">
        <span class="uv-pack-thumb">${card(item,rank)}</span>
        <span class="uv-pack-stamp">${item.bonus?"Currency bonus":rank?finishes[rank].name:run.fresh[i]?"New":"Duplicate"}</span>
        <span class="uv-card-value" id="uv-pick-value-${i}" data-pull-price="${i}"></span>
      </button>`;
    }).join("");
    const body=find("packbody");
    body.innerHTML=`<div class="uv-pack-tally"><h3>Pack opened</h3>
      <p>${count} new · ${run.cards.length-count} duplicates · ${last.foil?finishes[savedFinish(last)].name:"No foil"}</p></div>
      <div class="uv-pack-spread">${pulls}</div>
      <div class="uv-pack-done">
        <button type="button" class="uv-button" data-v-done>Collection</button>
        ${snapshot.sealed?`<button type="button" class="uv-button uv-open" data-v-more>Next pack</button>`:""}
      </div>`;
    paintPullPrices();
    applyPrints(scene);
    find("done").onclick=endPack;
    if(find("more"))find("more").onclick=()=>{
      const next=queueFor(run.sealed)===booster.id && snapshot.queue.has(booster.id);
      endPack();unseal(next?booster.id:undefined);
    };
    for(const button of body.querySelectorAll("[data-pick]")){
      button.onclick=()=>{
        const c=run.cards[Number(button.dataset.pick)];
        run.focus=button;
        scene.hidden=true;dialog.classList.remove("uv-showing");
        inspect(collectible(c.item),c.foil,"earned",c.finish);
      };
      button.onpointermove=e=>{
        if(reduced()||button.dataset.print==="standard")return;
        const r=button.getBoundingClientRect();
        press?.draw(scene,2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1);
      };
    }
    find("done").focus({preventScroll:true});
  }

  // A sealed sleeve is two continuous sheets stretched over a stack. Both
  // taper to the same edge. Duplicated vertices at the notch let the strip
  // lift independently while a tear travels from either end of the seam.
  function sleeveMesh() {
    const cols=128,rows=144,strip=16,vertices=[],triangles=[];
    // The folded strip shares the back's UV grid, so both ends are
    // pressed into the crimps and split at the same notch during a tear.
    for(const face of [1,-1,-2])for(const cap of [1,0]){
      const fin=face===-2,side=Math.sign(face),across=fin?32:cols;
      const n=cap?strip:rows,first=vertices.length/10;
      for(let j=0;j<=n;j++)for(let i=0;i<=across;i++){
        const u=(fin?32+i:i)/cols,t=j/n,x=u-.5;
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
  let wrapperImages;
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
  function foilPlate(product) {
    const sun=product.orb==="divine";
    const [shade,mid,glint,flame]=sun?["#46242c","#ffdcb6","#fff7f4","#e7a0c3"]:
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
    const motif=sun ? `<circle r="102" fill="none" stroke="${glint}" stroke-width="4" stroke-dasharray="60 4 2 4"/>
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
      ${product.orb?`<rect width="600" height="975" fill="url(#ink)"/>
      <g mask="url(#behind)"><g transform="translate(274 242)">
        <circle r="171" fill="url(#fire)"/>${rays}${motif}
      </g></g>
      ${sparks}${corners}
      <path d="M28 248V726M572 248V726M34 301V675M566 301V675" fill="none" stroke="url(#alloy)" stroke-width="2"/>
      <path d="M26 433L42 487L26 541L18 487ZM574 433L558 487L574 541L582 487Z" fill="url(#alloy)"/>`:""}
      <g fill="#fff8e7" stroke="#100b09" stroke-width="4" stroke-linejoin="round" paint-order="stroke"
         font-family="Georgia,serif" font-weight="bold" font-size="23">
        <text x="76" y="782" textLength="130" lengthAdjust="spacingAndGlyphs"><tspan font-size="31">${CARDS_PER_PACK}</tspan> CARDS</text>
        <text x="76" y="808" textLength="130" lengthAdjust="spacingAndGlyphs">PER PACK</text>
        <text x="524" y="782" text-anchor="end" letter-spacing="1">${firstSet.edition.toUpperCase()}</text>
        <text x="524" y="808" text-anchor="end" letter-spacing="3">${firstSet.year}</text>
      </g>
      <path d="M53 868L114 837H486L547 868L486 899H114Z" fill="#0c0908" fill-opacity=".94" stroke="url(#alloy)" stroke-width="3"/>
      <path d="M75 868H115M485 868H525M126 893H474" stroke="${mid}" stroke-width="1.6"/>
      <text x="302" y="880" text-anchor="middle" letter-spacing="4" font-family="Georgia,serif" font-weight="bold" font-size="${product.orb?34:30}" fill="${glint}">${product.name.toUpperCase()}</text>
      <g id="back-etch" transform="translate(650 0)" font-family="Segoe UI,Arial,sans-serif"
         fill="url(#etched)" stroke="#100c0a" stroke-width="1.8" paint-order="stroke" stroke-linejoin="round">
        <text x="0" y="483" font-family="Georgia,serif" font-weight="bold" font-size="26" letter-spacing="1.4"
              ${product.orb?"":'textLength="226" lengthAdjust="spacingAndGlyphs"'}>${product.name.toUpperCase()}</text>
        <path d="M0 503H226M0 795H226" stroke="${mid}" stroke-width="2" opacity=".76"/>
        ${packContents().map((line,i)=>`<text x="0" y="${543+36*i}" font-size="27">${line}</text>`).join("")}
        <text x="0" y="637" fill="${mid}" font-weight="bold" font-size="21" letter-spacing="1.4">FINAL ITEM ODDS</text>
        ${packOdds(product).map(([label,odds],i)=>`<g transform="translate(0 ${683+43*i})" font-size="25">
          <text x="0" ${i===2?'textLength="154" lengthAdjust="spacingAndGlyphs"':""}>${label}</text>
          <text x="226" text-anchor="end" font-weight="bold">${odds}</text>
        </g>`).join("")}
        <text x="0" y="835" font-size="22" textLength="226" lengthAdjust="spacingAndGlyphs">Items 1–${PACK_SIZE-1} are Standard.</text>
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
    const ink=tile.getContext("2d");
    ink.imageSmoothingQuality="high";
    const h=94,w=h*face.naturalWidth/face.naturalHeight;
    ink.drawImage(face,50-w/2,81-h/2,w,h);
    ink.drawImage(face,150-w/2,243-h/2,w,h);
    return {tile,url:tile.toDataURL()};
  }
  // Prepare each design only when its pack first appears. Opening an empty
  // binder doesn't need either premium orb image or any wrapper artwork.
  function preparePlate(product) {
    const host=dialog;
    if(!wrapperPlates.has(product.id)){
      const film=product.orb?orbFilm(product.orb).catch(()=>null):null;
      wrapperPlates.set(product.id,{src:foilPlate(product),film});
    }
    const plate=wrapperPlates.get(product.id);
    if(!host.style.getPropertyValue("--plate-"+product.id)){
      host.style.setProperty("--plate-"+product.id,'url("'+plate.src+'")');
      plate.film?.then(print=>{
        if(print)host.style.setProperty("--marks-"+product.id,'url("'+print.url+'")');
      });
    }
    return plate;
  }
  async function wrapperPrints(wrap,{src,film}) {
    const extra=new Image();
    extra.src=src;
    const [prints,marks]=await Promise.all([loadWrapperImages(wrap),film,extra.decode()]);
    return marks?[...prints,extra,marks.tile]:[...prints,extra];
  }

  function foilSleeve(canvas,images,product) {
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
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
    const fragment=`#version 300 es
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
  vec3 tint=grade==1?vec3(.94,.77,.38):vec3(1.,.73,.82);
  float prism=sin(15.*(y+.59*x)+5.*key+R.y);
  vec3 spectrum=.58+.42*cos(vec3(.2,2.4,4.6)+7.*key+5.*y+prism);
  if(face>0.){
    vec4 plate=texture(foilPrint,vec2(.5*x,y));
    if(grade>0){
      // Aged brass on Exalt. The Divine face has warm gold in the centre,
      // with a lighter mother-of-pearl reflection along its contours.
      float grey=dot(ink,vec3(.27,.61,.12));
      vec3 dye=grade==1?vec3(1.23,1.02,.57):
        mix(vec3(1.21,.96,.67),vec3(1.28,.84,1.09),smoothstep(.04,.34,abs(x-.5)));
      ink=mix(ink,grey*mix(dye,vec3(1.11,1.06,.95),smoothstep(.46,.9,grey)),.86);
    }
    ink=mix(ink,plate.rgb,plate.a);
    if(grade>0){
      vec3 film=mix(tint,vec3(1.,.94,.73),.5+.5*prism);
      ink+=film*(.08+.28*plate.a)*gleam(key-.47*y+.19,.165);
      flash+=film*(.075+.045*prism)*(.36+.64*plate.a);
      // The foil is fixed in print coordinates. Only the reflected band
      // travels as the film bends or turns under the light.
      float axis=key+.2*R.y+.36*(x-.5)+.56*(y-.5);
      float tilt=smoothstep(.06,.31,length(vec2(sin(turn.x+.14),sin(turn.y))));
      float sweep=tilt*(gleam(axis+.23,.17)+.87*gleam(axis-.85,.16));
      if(marked){
        vec4 mark=texture(orbPrint,st*5.);
        float footer=(1.-smoothstep(.38,.43,edge))*smoothstep(.74,.77,y);
        float stamp=mark.a*smoothstep(.025,.076,edge)*smoothstep(.10,.14,y)*(1.-smoothstep(.81,.84,y))*(1.-footer);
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
    gold=mix(.13*tint,grade==1?vec3(1.,.87,.46):vec3(1.,.83,.78),clamp(pressed,0.,1.))+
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
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    const {points,faces}=sleeveMesh();
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
    for(const [attr,size,start] of [[0,3,0],[1,2,3],[2,2,5],[3,3,7]]){
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,size,gl.FLOAT,false,40,start*4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);
    const loc=name=>gl.getUniformLocation(program,name);
    gl.uniform1i(loc("grade"),packs.indexOf(product));
    gl.uniform1i(loc("marked"),images.length===4?1:0);
    images.forEach((img,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      const wrapping=i===3?gl.REPEAT:gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrapping);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrapping);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(loc(["frontPrint","backPrint","foilPrint","orbPrint"][i]),i);
    });
    const turn=loc("turn"),tear=loc("tear");
    return (a,b,lift,side,release,fixedWidth=0)=>{
      const d=Math.min(2,(devicePixelRatio||1)*1.45);
      const w=fixedWidth || Math.max(1,Math.round(canvas.clientWidth*d));
      const h=fixedWidth ? Math.round(w*1.62*1.284/1.36) : Math.max(1,Math.round(canvas.clientHeight*d));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(turn,a,b);gl.uniform3f(tear,lift,side,release);
      gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
    };
  }


  // A single high-resolution exposure per wrapper. The table reuses it
  // without keeping three live WebGL contexts or animating in the background.
  const tabletopPrints=new Map();
  async function tablePrint(node,product){
    const plate=preparePlate(product);
    if(!tabletopPrints.has(product)){
      tabletopPrints.set(product,wrapperPrints(node,plate).then(images=>{
        const work=document.createElement("canvas");
        try {
          const draw=foilSleeve(work,images,product);
          if(!draw)return null;
          draw(-.07,.018,0,1,0,544);
          const copy=document.createElement("canvas");
          copy.width=work.width;copy.height=work.height;
          copy.getContext("2d").drawImage(work,0,0);
          return copy;
        } finally {
          work.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
        }
      }).catch(()=>null));
    }
    const print=await tabletopPrints.get(product);
    if(!print || !node.isConnected)return;
    const face=print.cloneNode();
    face.className="uv-table-print";
    face.setAttribute("aria-hidden","true");
    face.getContext("2d").drawImage(print,0,0);
    node.appendChild(face);
  }

  function fitWrapper(wrap,run) {
    let frame=0,previous=0,draw=null,observer=null,exited=false;
    let hand=null,x=0,y=0,a=-.17,b=.054,progress=0,amount=0,side=1,exitAt=null;
    const canvas=document.createElement("canvas");
    canvas.className="uv-sleeve";canvas.setAttribute("aria-hidden","true");
    const wake=()=>{if(draw && !frame && !exited)frame=requestAnimationFrame(move);};
    function move(now){
      frame=0;
      if(exited || !wrap.isConnected)return;
      const instant=reduced(),dt=Math.min(.075,(now-previous)/1000);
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
      if(canvas.isConnected){
        canvas.remove();
        canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
      }
    }
    canvas.addEventListener("webglcontextlost",dispose,{once:true});
    wrapperPrints(wrap,preparePlate(run.product)).then(images=>{
      if(exited || !wrap.isConnected || run.phase!=="sealed")return;
      wrap.appendChild(canvas);
      draw=foilSleeve(canvas,images,run.product);
      if(!draw)return dispose();
      observer=new ResizeObserver(wake);observer.observe(wrap);wake();
    }).catch(dispose);
    return {wake,dispose,
      turn(angle){hand=angle;wake();},
      aim(u,v){
        x=u;y=v;
        if(!draw){
          wrap.style.setProperty("--yaw",(-9+u*25).toFixed(2)+"deg");
          wrap.style.setProperty("--pitch",(3-v*10).toFixed(2)+"deg");
        }
        wake();
      },
      pull(t,direction){amount=t;if(direction)side=direction;wake();},
      release(){amount=1;exitAt=performance.now();wake();}
    };
  }

  function artFor(item) {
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
  // Keep item pixels at or below source size in both the image and lit canvas.
  // The frame and foil scale independently of the inventory sprite.
  function nativeSize(model,img) {
    const density = Math.max(1,window.devicePixelRatio || 1)/(model.closest(".uv-draw")?2:1);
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
    if(img===source&&!artCentres.has(src)&&src.startsWith("../poe2-items/")&&window.chrome?.webview){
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
  function holoPalette(item) {
    return holoInks.get(edition[item.id]?.faction) || holoByName.get(item.name) || neutralHolo;
  }
  function cardDescription(item) {
    const d=edition[item.id];
    return [d.type,standards[d.faction],d.lore,"SSE "+d.mark+" of "+seriesSize(item),firstSet.edition,firstSet.year].filter(Boolean).join(" · ");
  }
  function cardFoot(item,index) {
    const d=edition[item.id],title=standards[d.faction];
    const body=d.lore.split(/\n(?=[-–—]\s)/);
    let text=body.shift(),by=body.join(" ").replace(/^[-–—]\s*/,"");
    let length=d.lore.length;
    const lines=text.split("\n");
    let fs=length<72?4.78:length<105?4.52:length<135?4.18:length<170?3.96:length<205?3.62:length<238?3.38:3.17;
    // Preserve verse and short lines where the printed area permits it.
    const widest=Math.max(1,...lines.map(l=>l.length));
    const target=Math.min(fs,176/widest,19.8/(lines.length+(by?1.15:0)));
    const poetic=/[a-z]\s*\n[A-Z]/.test(text);
    const lineated=lines.length>1 && target>=3.12 && (poetic||target>=fs*.94);
    if(lineated)fs=Math.round(target*100)/100;
    const quote=esc(lineated?text:text.replace(/\s+/g," ")).replaceAll("\n","<br>");
    const area=d.lore?'<span class="uv-verse">'+quote+'</span>'+(by?'<span class="uv-byline">— '+esc(by)+'</span>':''):
      '<span class="uv-collected-type">'+esc(d.type)+'</span>';
    const base=d.lore?d.type:d.category || item.type;
    const faction=title?'<span class="uv-ensign"></span><span>'+esc(title)+'</span>':'<span>'+esc(item.bonus?'Currency':finishes[index].name)+'</span>';
    const model=artFor(item),alt=model.base && model.src===model.base;
    return '<span class="uv-imprint" data-collector="'+d.mark+'" style="--script-size:'+fs+'cqw">' +
      '<span class="uv-type-line">'+esc(base)+(alt?' · Base art':'')+'</span>'+
      '<span class="uv-flavour">'+area+'</span>'+
      '<span class="uv-credit"><span class="uv-affiliation">'+faction+'</span>'+
      '<span class="uv-printcode"><span class="uv-number"><span>SSE</span><b>'+d.mark+'</b><i>/</i>'+seriesSize(item)+'</span>'+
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
  function card(item,index,large=false) {
    const finish=finishes[index],d=edition[item.id],ink=holoPalette(item);
    const print=item.bonus?' data-currency="true"':(index?' data-pattern="cosmos"':"")+(index===2?' data-look="ember"':"");
    return '<span class="uv-card" data-print="'+finish.id+'" data-faction="'+ink.id+'"'+print+
      ' style="--ink:'+ink.base+';--ink-low:'+ink.low+';--ink-high:'+ink.high+';--ink-header:'+ink.header+'" aria-hidden="true">'+
      '<span class="uv-paper"></span><span class="uv-engrave">'+(index?'<canvas></canvas>':'')+'</span>'+
      '<span class="uv-subject">'+artwork(item,large)+'</span><span class="uv-prism"></span>'+
      '<span class="uv-rim"></span><span class="uv-crown"><i class="uv-rule"></i><i class="uv-jewels"><b><i></i></b><b><i></i></b><b><i></i></b></i>'+titleFor(item.name)+'</span>'+
      cardFoot(item,index)+'</span>';
  }


  // Reuse the sleeve textures, including the WebView bridge for local files.
  function getLogo(layer) {
    if(window.chrome?.webview)return loadWrapperImages(layer).then(images=>images[1]);
    const img=new Image();img.src="art/unique-pack-back.jpg";
    return img.decode().then(()=>img);
  }
  function cardBack(still=false) {
    return '<span class="uv-verso" data-print="mirror" aria-hidden="true">'+
      '<span class="uv-ground">'+(still?"":'<canvas class="uv-seal"></canvas>')+'<span class="uv-logo-ink"></span></span>'+
      '<span class="uv-cover"></span><span class="uv-crown uv-lip"></span><span class="uv-crown uv-lip uv-heel"></span></span>';
  }
  function twoSides(item,index) {
    return '<span class="uv-holder" data-print="'+finishes[index].id+'" aria-hidden="true">'+
      '<span class="uv-turn">'+card(item,index,true)+cardBack()+'<i class="uv-cut-ends"></i></span></span>';
  }

  // Reflect one broad overhead strip in the plastic. The angle determines
  // where the light falls. Motion controls its strength, never a free-running sweep.
  const reflections=new WeakMap();
  function dimSleeve(host){
    if(!host)return;
    const last=reflections.get(host);
    if(!last)return;
    clearTimeout(last.timer);
    reflections.delete(host);
    host.removeAttribute("data-glint");
    host.style.removeProperty("--film-strength");
  }
  function reflectSleeve(host,event,rect=host.getBoundingClientRect()){
    if(reduced() || !rect.width || !rect.height)return;
    const u=clamp01((event.clientX-rect.left)/rect.width)*2-1;
    const v=clamp01((event.clientY-rect.top)/rect.height)*2-1;
    filmLight(host,u*.227,v*.175);
  }
  function turnSleeve(host,angle){
    if(angle==null || reduced() || !host.querySelector(".uv-jacket"))return dimSleeve(host);
    filmLight(host,angle*Math.PI,0);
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
    host.style.setProperty("--film-x",(49-100*rx+34*ry).toFixed(2)+"%");
    host.style.setProperty("--film-y",(44-115*ry).toFixed(2)+"%");
    host.style.setProperty("--film-angle",(119+9*rx-15*ry).toFixed(1)+"deg");
    host.style.setProperty("--film-strength",power.toFixed(3));
    host.setAttribute("data-glint","");
    clearTimeout(prev?.timer);
    reflections.set(host,{yaw,pitch,at:now,timer:setTimeout(()=>dimSleeve(host),85)});
  }

  function tilt(button,event,face=button) {
    const print=face.querySelector(".uv-holder,.uv-card");
    if (!print || reduced()) return;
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
  let orbSheet;
  function registerOrb(item,src){
    if(orbIcons.has(item.art) || !src?.startsWith("data:image/webp;base64,"))return;
    if(!orbSheet){
      const style=document.createElement("style");
      document.head.appendChild(style);
      orbSheet=style.sheet;
    }
    // Parse each embedded image once. Resolving a large data URL through a
    // custom property on every price makes bulk selection very expensive.
    const orb='[data-orb="'+item.art+'"]';
    orbSheet.insertRule('#unique-vault .uv-money'+orb+'::before,#unique-vault .uv-shop select'+orb+'{background-image:url("'+src+'")}');
    orbIcons.add(item.art);
  }
  function money(unit,value,style,icon=true){
    if(icon && !orbIcons.has(unit))currencyArt(currency(unit));
    const label=amountText(unit,value,style);
    const art=icon?' class="uv-money" data-orb="'+unit+'"':"";
    return '<span'+art+'>'+esc(label)+'</span>';
  }
  const walletBalances=funds=>units.map(u=>
    `<span title="${currency(u).name}">${money(u,funds[u]/SCALE,"balance")}</span>`).join("");
  const payout=funds=>units.filter(u=>funds[u]).map(u=>money(u,funds[u]/SCALE)).join(" + ");
  function currencyArt(item) {
    if(pendingArt.has(item.id))return;
    pendingArt.add(item.id);
    loadPoe2Script("rank-coins/"+item.art+".js")
      .then(()=>window.SSERankArt[item.art].detail)
      .catch(()=>artFor(item).src)
      .then(src=>{
        pendingArt.delete(item.id);
        if(!dialog)return;
        registerOrb(item,src);
        for(const img of dialog.querySelectorAll('img[data-currency-art="'+item.id+'"]:not([src])')){
          if(src){
            img.src=src;
            if(view && !view.back && !view.comparing && find("stage").contains(img))light(find("stage"),false);
          }
          else img.nextElementSibling.hidden=false;
        }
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
        <small>${observed ? "Observed roll" : "Catalogue highlights"}  ·  ${stateText}<br>${esc(dropInfo(item))}</small>
      </div>`;
  }
  function hideHint() {
    if (tooltipTarget) tooltipTarget.removeAttribute("aria-describedby");
    tooltipTarget = null;
    find("tip").hidden = true;
    clearTimeout(hoverTimer);
    if(stashPreview){
      const host=stashPreview;
      stashPreview=null;
      press?.clear(host);
      host.hidden=true;
      host.replaceChildren();
    }
    if (!view) surface?.clear();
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
        const host=stashPreview=find("peek");
        host.innerHTML=card(item,rank,true);
        if(snapshot.counts.get(item.id)?.byFinish[rank]?.length)wearSleeve(host,printKey(item.id,rank));
        host.hidden=false;
        applyPrints(host);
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
    if (view?.back || (press && button.querySelector(".uv-engrave canvas"))) { surface?.clear(); return; }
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
    if (!url?.startsWith("data:image/webp;base64,")) return null;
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
  let press;
  const bitmaps=new Map();
  function foilPress() {
    const work=document.createElement("canvas");
    work.width=504;work.height=756;
    const gl=work.getContext("webgl2",{alpha:false,antialias:false,depth:false,stencil:false});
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
uniform sampler2D art, die;
uniform vec2 lean, fit, size;
uniform vec4 artBox;
uniform int kind;
uniform bool verso;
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
vec3 ribbon(float x,float w){
  float d=fract(x+.5)-.5;
  return rainbow(.53+d*.49/w)*gleam(d,w)+ivory*.23*gleam(d,w*.19);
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
  if(!verso&&kind==2&&(uv.y<.156||uv.y>.695)){pixel=vec4(0.,0.,0.,1.);return;}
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
    // A dark, polished surface reflecting two strip lights and a soft window.
    // Neither the finish nor the faction feeds this side of the print.
    vec2 tiltLight=vec2(.53*lean.x-.36*lean.y,.21*lean.x+.45*lean.y);
    vec2 q=p+tiltLight;
    float beam=dot(p,vec2(.888,.462))+.068*p.y*p.y+tiltLight.x-.078;
    float pane=gleam(beam+.328,.151)*(.7+.3*gleam(q.y+.14,.37));
    float silk=gleam(beam-.052,.112)+.37*gleam(beam+.080,.045);
    float strip=gleam(beam+.019,.024);
    float razor=gleam(beam+.025,.005);
    float rim=gleam(beam-.412,.105)*(.61+.39*sin(3.*q.y));
    float soft=smoothstep(-.065,.02,beam)*gleam(beam-.02,.19);
    float dusk=gleam(q.y+.5*q.x+.12,.78);
    vec3 silver=vec3(.87,.923,1.),warm=vec3(1.,.866,.707);
    vec3 black=vec3(.009,.010,.014)+vec3(.010,.011,.017)*dusk;
    float zone=1.-smoothstep(.31,.86,radius)*.29;
    float thin=gleam(length(p*vec2(1.,1.13))-.332,.092);
    black+=silver*(pane*.071+silk*.047+soft*.128+strip*.029+rim*.076);
    black+=warm*(.026*thin+.024*gleam(beam-.402,.026));
    black+=.009*(grain-.5);
    black*=zone;
    // Keep the supplied logo's red enamel and chisel marks. Raised edges
    // pick up a sharper reflection than the flat mirror beneath them.
    float facet=dot(normalize(vec3(relief*2.4+edge,.74)),normalize(vec3(lamp.x-.22,lamp.y-.10,.57)));
    float spec=pow(sat(facet),18.);
    float bevel=sat(length(relief)*2.15+.41*contour);
    float red=sat((ink.r-max(ink.g,ink.b))*3.3);
    float raised=smoothstep(.15,.77,tone);
    float grainLight=.15+.58*bevel+.55*raised;
    vec3 metal=ink.rgb*(1.005+.075*silk)+ink.rgb*vec3(.17,.03,.008)*red;
    metal+=warm*(.127*spec+.216*strip+.19*razor+.094*pane)*grainLight;
    metal+=silver*(.166*soft+.087*rim+.033*silk)*(.23+.85*bevel+.5*raised);
    metal+=vec3(.204,.037,.021)*red*(.22+strip+.41*soft);
    vec3 peaks=max(metal-.82,.0);
    metal=min(metal,vec3(.82))+.18*(1.-exp(-5.55*peaks));
    pixel=vec4(mix(black,metal,ink.a)+warm*contour*.035*silk,1.);
    return;
  }
  vec4 cut=texture(die,uv);
  // Keep the cut marks fixed while the viewing angle changes.
  float angle=dot(lean,vec2(.62,.47));
  float v=p.y-lean.y*.86-.14*lean.x;
  float d=dot(p,vec2(.707,.707))-.88*angle;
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
  float split=dot(p,vec2(.92,-.46))+.78*travel-.04;
  vec3 film=.093*ribbon(split,.19)+.13*ribbon(split+.28,.122)+.034*rainbow(v+angle);
  float sweep=.9*local.x-.44*local.y+.85*travel+.063*reliefLight;
  float band=gleam(sweep,.174),line=gleam(sweep+.03,.026);
  float streak=gleam(sweep+.255,.086);
  vec3 glaze=mix(rainbow(.69+sweep*2.),ivory,.18);
  float glint=sat(.13+.61*bevel+.72*tone);
  float polish=.065+.37*band+.395*streak+.25*gleam(sweep-.31,.082);
  vec3 metal=ink.rgb*(.97+.095*band)+glaze*polish*glint;
  metal+=ivory*(.255*line+.315*spec)*glint;
  metal=mix(ink.rgb,metal,.66+.34*gesture.z);
  vec3 over=contour*glaze*(.11+.43*band);
  vec3 face=ground+film*.78+.022*grain;
  float backing=1.,scatter=.89,swirlTone=0.;
  if(kind==2){
    vec2 q=p;
    float edgeFade=.26+.74*smoothstep(.054,.32,radius);
    float reflection=dot(q,vec2(.885,-.462))+.57*lean.x-.36*lean.y;
    float bandLight=gleam(reflection,.192);
    float flare=gleam(reflection+.265,.079);
    float shine=.28+.66*bandLight+.31*flare;
    vec3 gold=vec3(1.,.662,.294),silver=vec3(.767,.873,1.);
    vec3 base=vec3(.038,.032,.043),pigment=gold;
    vec3 field=vec3(0.),etch=vec3(0.);

    base=vec3(.085,.017,.024);
    float t=fireTime;
    float up=sat(.5+q.y),stipple=paperNoise(q*9.+1.6);
    float dust=pow(hash(floor(q*vec2(381.,298.))),17.);
    float cinder=gleam(reflection+.13,.169);
    pigment=mix(vec3(.99,.239,.106),vec3(1.,.736,.398),.28+.51*cinder);
    float offset=.5+.5*sin(17.*q.x+2.3*angle+6.*stipple+4.*q.y);
    field=vec3(.844,.136,.045)*(.036+.19*stipple*up+.084*offset*up+.062*bandLight);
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
    float shineItem=gleam(sweep+.016,.068)+.54*gleam(sweep-.245,.101);
    vec3 stamped=mix(ink.rgb,metal,.43+.13*gesture.z);
    metal=stamped+etch*(.085+.82*glint)+pigment*glint*(.079+.23*shineItem+.205*bevel+.206*spec);
    metal+=ivory*glint*(.204*line+.159*streak*bevel);
    over=contour*(pigment*(.138+.29*band)+ivory*.116*shineItem);
    backing=.35;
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
    float amount=cut.a*scatter;
    face=mix(face,face*.14+foil,amount)+.068*backing*ribbon(split+.37,.14);
    metal+=foil*amount*(.09+.33*glint)+.038*pearl*glint*band;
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
  face*=1.-.88*contact;
  // Compress specular peaks without flattening the texture beneath them.
  vec3 peaks=max(metal-.80,.0);
  metal=min(metal,vec3(.80))+.196*(1.-exp(-peaks*5.1));
  face*=1.-.59*shadow;
  vec3 colour=mix(face,metal,ink.a)+over;
  float shade=1.-smoothstep(.45,.85,radius)*.27;
  // The art window clips this reflection in both rendering paths.
  float broad=gleam(split,.125);
  float spark=gleam(split+.012,.025);
  float finish=kind==1?.68+.1*gesture.z:.47;
  vec3 lightTint=mix(rainbow(.57+split*2.55+.16*lean.y),ivory,.33);
  vec3 glossBand=finish*(lightTint*(.12*broad+.065*gleam(split-.19,.042))+.15*ivory*spark);
  vec3 printInk=clamp(colour*shade,0.,1.);
  printInk+=(1.-printInk)*glossBand*(.68+.32*ink.a);
  pixel=vec4(printInk,1.);
}`;
    const program=gl.createProgram();
    for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc=k=>gl.getUniformLocation(program,k);
    const un={time:loc("fireTime"),verso:loc("verso"),kind:loc("kind"),lean:loc("lean"),fit:loc("fit"),size:loc("size"),gesture:loc("gesture"),artBox:loc("artBox")};
    const tints=["sourceTint","lowTint","highTint"].map(loc);
    gl.uniform1i(loc("art"),0);gl.uniform1i(loc("die"),1);
    const plateTexture=texture(cosmosPlate(),1),artworks=new Map(),panels=new Map();
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    const events=new AbortController(),signal=events.signal;
    let frame=0,previous=0,x=.27,y=-.08,vx=0,vy=0,aim=null,pivot=null,stopped=false;
    let focus=null,contact=0;
    // One critically damped spring drives the reflection, pitch and cast shadow.
    // Updating from elapsed time keeps the feel consistent across refresh rates.
    function pose(target,ax,ay){
      const grid=target===find("compare");
      pivot=grid ? target : target.querySelector(".uv-holder");
      if(!pivot)return;
      const style=pivot.style;
      style.setProperty("--px",(50+ax*50).toFixed(1)+"%");
      style.setProperty("--py",(50+ay*50).toFixed(1)+"%");
      style.setProperty("--rx",(-ay*(grid?4:10)).toFixed(2)+"deg");
      style.setProperty("--ry",(ax*(grid?5:13)).toFixed(2)+"deg");
      style.setProperty("--sx",(-ax*(grid?5:16)).toFixed(1)+"px");
      style.setProperty("--sy",(10-ay*(grid?5:14)).toFixed(1)+"px");
      pivot.toggleAttribute("data-tilting",true);
    }
    function rest(){
      aim=focus=null;
      if(!pivot)return;
      pivot.removeAttribute("data-tilting");
      for(const k of ["--rx","--ry","--px","--py","--sx","--sy"])pivot.style.removeProperty(k);
      pivot=null;
    }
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
    // The reflection is shared across comparison cards, but an item's
    // turning range belongs to its own hit area, even in the middle column.
    function relief(row){
      const on=focus?.row===row && !motion.matches && !view?.back && !opening;
      const now=performance.now();
      const dt=row.depth ? Math.min(60,now-row.last) : 16;
      if(!on && (row.depth<.005 || motion.matches || opening || document.hidden)){
        row.x=row.y=row.depth=0;
        gl.uniform3f(un.gesture,0,0,0);
        return 3;
      }
      const rate=1-Math.exp(-.011*dt);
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
      // The table stack renders its top card at double size before tilting.
      const density=row.plate.closest(".uv-draw")?2:1;
      row.rest=itemScale(row.bitmap,.94*w,.94*h,density)/cw;
      row.raised=projectionScale*itemScale(row.bitmap,slot.clientWidth,slot.clientHeight,density)/cw;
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
      const moving=fire && !motion.matches;
      if(fire){
        const time=performance.now();
        if(moving && row.firePrev)row.elapsed+=Math.min(.12,Math.max(0,time-row.firePrev)*.001);
        if(row.elapsed==null||motion.matches)row.elapsed=2.31;
        row.firePrev=moving?time:0;
        gl.uniform1f(un.time,row.elapsed);
      }
      if(!moving && !row.depth && focus?.row!==row && physical===row.physical && cssWidth===row.cssWidth &&
        Math.abs(row.ax-ax)+Math.abs(row.ay-ay)<.0001 && plate.classList.contains(stamp))return;
      if(physical!==row.physical || cssWidth!==row.cssWidth)measureArt(row,cssWidth);
      row.ax=ax;row.ay=ay;row.physical=physical;
      // Supersample the print, but never enlarge the inventory icon itself.
      const width=Math.min(work.width,Math.max(144,Math.ceil(physical*.75)*2));
      const height=width*1.5;
      if(layer.width!==width || layer.height!==height){layer.width=width;layer.height=height;}
      const iw=bitmap.naturalWidth,ih=bitmap.naturalHeight;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,bindArt(bitmap));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,plateTexture);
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
      gl.uniform1i(un.kind,index);gl.uniform2f(un.lean,ax,ay);
      const fit=row.rest+(row.raised-row.rest)*row.depth;
      const [cx,cy,bw,bh]=row.box;
      gl.uniform4f(un.artBox,cx+row.shift[0]*fit*iw,cy+row.shift[1]*fit*ih/1.5,bw,bh);
      gl.uniform2f(un.fit,fit*iw,fit*ih);gl.uniform2f(un.size,width,height);
      gl.drawArrays(gl.TRIANGLES,0,vertices);
      ctx.drawImage(work,0,work.height-height,width,height,0,0,width,height);
      if(!plate.classList.contains(stamp))plate.classList.add(stamp);
    }
    function draw(target,ax,ay,back=!!view?.back && (target===find("stage") || target===find("compare"))){
      const rows=panels.get(target);
      if(!rows || stopped || document.hidden || !dialog.isConnected)return;
      for(const row of rows)if(row.verso===back)impression(row,ax,ay);
    }
    function active(){
      if(opening || shop)return null;
      if(!view){
        if(focus)return focus.host;
        if(stashPreview && panels.get(stashPreview)?.some(row=>row.index===2))return stashPreview;
        return [find("list"),find("owned")].find(host=>panels.get(host)?.some(row=>row.depth));
      }
      return find(view.comparing?"compare":"stage");
    }
    function wake(){
      if(frame||stopped||document.hidden||!dialog.isConnected||gl.isContextLost())return;
      if(panels.get(active())?.some(row=>row.verso===!!view?.back&&row.bitmap))frame=requestAnimationFrame(move);
    }
    function move(now){
      frame=0;
      const target=active();
      if(!target||!panels.has(target)||stopped||!dialog.isConnected||document.hidden)return;
      const elapsed=now-previous;
      if(elapsed<(aim||!view?15:view.comparing?47:32)&&!motion.matches)return wake();
      previous=now;
      if(motion.matches){rest();draw(target,.25,-.14);return;}
      if(!view){
        for(const row of panels.get(target)){
          if(focus?.row===row || row.depth || target===stashPreview)impression(row,.25,-.14);
        }
        wake();return;
      }
      const [tx,ty]=aim||[0,0];
      const dt=Math.min(.085,elapsed*.001), rate=aim?21:13, decay=Math.exp(-rate*dt);
      const dx=x-tx,dy=y-ty,cx=vx+rate*dx,cy=vy+rate*dy;
      x=tx+(dx+cx*dt)*decay;y=ty+(dy+cy*dt)*decay;
      vx=(vx-rate*cx*dt)*decay;vy=(vy-rate*cy*dt)*decay;
      const settling=Math.abs(dx)+Math.abs(dy)+(Math.abs(vx)+Math.abs(vy))*.02>.0008;
      draw(target,x,y);
      const tilt=smooth(0,155,now-contact);
      if(aim && (settling||tilt<1))pose(target,x*tilt,y*tilt);
      const live=panels.get(target).some(r=>!r.verso && (r.index===2 || (focus?.row===r ? r.depth<.999 : r.depth>.001)));
      if(settling || (aim && tilt<1) || (!view.back && live))wake();
    }
    function clear(container){
      panels.delete(container);rest();
      if(!panels.get(active())){cancelAnimationFrame(frame);frame=0;}
    }
    function mount(container,rows){
      clear(container);
      if(!rows.length||stopped)return;
      panels.set(container,rows);
      for(const row of rows){
        if(!row.src)continue;
        (row.verso?getLogo(row.layer):decode(row.src)).then(img=>{
          if(stopped||!img||rows!==panels.get(container))return;
          row.shift=row.verso?[0,0]:artCentre(row.src,img);
          row.bitmap=img;impression(row,.25,-.14);wake();
        }).catch(()=>{}); // The static print and original icon stay visible.
      }
    }
    function relight(){
      if(stopped)return;
      if(document.hidden||motion.matches)rest();
      if(document.hidden)return;
      draw(find("list"),.25,-.14);draw(find("owned"),.25,-.14);wake();
    }
    const options={signal};
    document.addEventListener("visibilitychange",relight,options);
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
    return {mount,clear,wake,draw,dispose,ember(host){if(document.hidden||!dialog.isConnected)return;for(const r of panels.get(host)||[])if(r.index===2&&!r.verso)impression(r,r.ax??.25,r.ay??-.14);},reprint(){for(const [host,rows] of panels){for(const row of rows)impression(row,row.ax??x,row.ay??y);}},
      aim(target,event){
        if(motion.matches||stopped||opening||gl.isContextLost())return false;
        const button=view?.comparing ? event.target.closest("[data-uv-compare]") : target;
        const host=view?target:stashPreview || button?.closest("[data-v-owned]") || find("list");
        const rows=panels.get(host);
        const row=button && rows?.find(r=>r.verso===!!view?.back&&r.bitmap&&(stashPreview || button).contains(r.layer));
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
          if(!aim){contact=performance.now();pose(target,0,0);}
          aim=[tx,ty];wake();return true;
        }
        if(row)wake();
        return false;
      },
      release(){rest();wake();}
    };
  }

  function applyPrints(container) {
    const rows=[];
    for(const layer of container.querySelectorAll(".uv-engrave canvas,.uv-seal")){
      if(layer.closest(".departing"))continue;
      const verso=layer.classList.contains("uv-seal");
      const plate=layer.closest(verso?".uv-verso":".uv-card"),id=plate.dataset.print;
      plate.classList.remove("uv-printed","uv-struck");
      const ctx=layer.getContext("2d");
      if(!ctx)continue;
      if(verso){
        rows.push({plate,layer,ctx,index:0,ink:neutralHolo,verso:true,x:0,y:0,depth:0,src:"logo"});continue;
      }
      const ink=holoInks.get(plate.dataset.faction) || neutralHolo;
      const index=finishes.findIndex(f=>f.id===id);
      plate.style.setProperty("--ink",ink.base);
      plate.style.setProperty("--ink-low",ink.low);
      plate.style.setProperty("--ink-high",ink.high);
      plate.style.setProperty("--ink-header",ink.header);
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
      rows.push({plate,layer,ctx,index,ink,verso,x:0,y:0,depth:0,
        src:plate.querySelector("img")?.getAttribute("src")});
    }
    if(rows.length && press===undefined){
      try{press=foilPress();}catch(e){press=null;console.warn("Using static foil prints",e);}
    }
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


  // All trajectories use the same clock. One unit represents a thousandth of
  // the height of the reveal, so the card always clears the lip before it turns.
  const clamp01=n=>Math.min(1,Math.max(0,n));
  function smooth(a,b,t) {
    const k=clamp01((t-a)/(b-a));
    return k*k*(3-2*k);
  }
  function drawMagic(layer,rank,item) {
    const g=layer.getContext("2d"),rand=seeded(231*rank+127);
    const special=finishes[rank].id==="gold",ink=holoPalette(item);
    const palette=rank ? [ink.base,ink.low,ink.high,"#fff2dc"] : ["#e08439","#ffd48b","#f7a248"];
    if(special)palette.splice(0,palette.length,"#ff9067","#963128","#ff9067","#fff2dc");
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
    return (t,width,height,scale,chestY,cardY)=>{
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
      light(0,chestY+208,370,35,"#060401",1-smooth(.62,1.6,t));
      g.globalCompositeOperation="lighter";
      light(0,chestY-55,555,345,colour,.76*power);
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
      // Warm sparks from the latch, then a separate burst on the flip.
      for(const p of sparks) {
        const lift=t-.4-p.delay*2.8;
        if(lift>=0 && lift<p.life && t<2.16) {
          const x=Math.sin(p.angle)*(80+p.speed*lift*.58);
          const y=chestY-cardY-p.speed*lift*.85-85+120*lift*lift;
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
    const scene=find("cinema");
    scene.hidden=true;
    press?.clear(scene);
    scene.replaceChildren();
    dialog.classList.remove("uv-showing");
    if(!showResult || !dialog.isConnected || view!==run.view)return;
    present();
  }

  function playOpening() {
    if(!view || opening || view.mode!=="trade")return;
    if(reduced())return present();
    hideHint();surface?.clear();
    const rank=view.index;
    const style=finishes[rank];
    const scene=find("cinema");
    const run=opening={frame:0,view,events:new AbortController()};
    dialog.classList.add("uv-showing");
    find("inspect").hidden=true;
    scene.dataset.print=style.id;
    scene.innerHTML=`<div class="uv-show-label">Trade reward</div>
      <div class="uv-theatre" aria-hidden="true">
        <canvas class="uv-magic"></canvas>
        <div class="uv-chest-piece uv-hinge"></div><div class="uv-mouth"></div>
        <div class="uv-flight">
          <div class="uv-face uv-reverse">${cardBack()}</div>
          <div class="uv-face uv-forward">${card(view.item,rank,true)}</div>
        </div>
        <div class="uv-chest-piece uv-coffer"></div>
        <div class="uv-latch"></div><div class="uv-pop"></div>
        <div class="uv-award"></div>
      </div>
      <button type="button" data-v-skip class="uv-skip">Skip  ›</button>`;
    scene.hidden=false;
    const el=name=>scene.querySelector(".uv-"+name);
    const lid=el("hinge"),body=el("coffer"),mouth=el("mouth"),cardBox=el("flight");
    const lock=el("latch"),flash=el("pop"),award=el("award"),skip=find("skip");
    applyPrints(scene);
    const paint=drawMagic(el("magic"),rank,view.item);
    const warmup=rank?drawMagic(el("magic"),0,view.item):paint;
    const duration=[2.97,3.24,3.96][rank];
    const start=performance.now();
    let pause=0,hiddenAt=document.hidden?start:null;
    const center=(node,y,s,extra="")=>{
      node.style.transform="translate(-50%,-50%) translateY("+y+"px) scale("+s+") "+extra;
    };
    function frame(now){
      if(opening!==run)return;
      if(!dialog.isConnected || !view)return endOpening(false);
      if(document.hidden)return;
      const t=Math.max(0,(now-start-pause)/1000);
      if(reduced())return endOpening();
      if(t>=duration)return endOpening();
      const w=scene.clientWidth,h=scene.clientHeight,u=Math.min(h,w/.86)/1000;
      const open=smooth(.37,.92,t),sink=smooth(.54,1.66,t);
      const chestY=-15+sink*260+14*(1-smooth(0,.28,t));
      const size=1-.3*sink;
      const fade=1-smooth(1.31,1.79,t);
      const rise=smooth(.54,1.38,t),turn=smooth(1.49,2.23,t);
      const impact=Math.exp(-(((t-1.88)/.118)**2));
      const cardY=chestY*(1-rise)+68-149*rise+58*turn+3*Math.sin(t*6);
      const bounce=1+.049*Math.exp(-(((t-2.19)/.13)**2));
      const cardScale=(.142+.50*rise+.358*turn)*bounce;
      const shake=3.6*Math.sin(t*79)*smooth(.04,.28,t)*(1-smooth(.33,.46,t));
      const tilt=12*(1-rise)-6.5*rise*(1-turn);
      const angle=180*turn+4.7*Math.sin(Math.PI*rise)-4*Math.sin(Math.PI*turn);
      const rotx=10*(1-rise)+4*Math.sin(2.9*t)*(1-turn);
      // A separate foreground half occludes the bottom of the emerging card.
      const shell="translate(-50%,-40%) translate("+shake*u+"px,"+chestY*u+"px) scale("+size+")";
      body.style.transform=shell;
      lid.style.transform=shell+" translateY("+(-open*22)+"%) perspective(680px) rotateX("+(open*59)+"deg)";
      lid.style.opacity=fade;body.style.opacity=fade;
      center(mouth,(chestY-39*size)*u,size,"scaleY("+open+")");
      mouth.style.opacity=fade*open;
      center(lock,(chestY+134*size)*u,size*(.5+open));
      lock.style.opacity=smooth(.05,.37,t)*(1-smooth(.4,.79,t));
      center(cardBox,cardY*u,cardScale,"rotateZ("+tilt+"deg) rotateX("+rotx+"deg) rotateY("+angle+"deg)");
      cardBox.style.visibility=t<.545?"hidden":"visible";
      flash.style.opacity=impact*.84;
      flash.style.transform="translate(-50%,-50%) scale("+(.58+.69*smooth(1.74,2.08,t))+")";
      award.style.opacity=smooth(2.02,2.36,t);
      award.style.transform="translate(-50%,"+((1-smooth(2,2.36,t))*12)+"px)";
      if(t>=1.89 && !award.textContent){
        award.textContent=style.name;
        skip.textContent="Continue  ›";
      }
      if(t>=.52 && angle<90)press?.draw(scene,.61*Math.sin((t-1.3)*3.55),.28*Math.cos(t*4),true);
      else if(rank && angle>=90)press?.draw(scene,.63*Math.sin((t-2.08)*3.4),.31*Math.cos((t-2.12)*3),false);
      (angle<90 ? warmup : paint)(t,w,h,u,chestY,cardY);
      run.frame=requestAnimationFrame(frame);
    }
    const signal=run.events.signal;
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden){
        hiddenAt=performance.now();cancelAnimationFrame(run.frame);
      } else if(hiddenAt!==null){
        pause+=performance.now()-hiddenAt;hiddenAt=null;
        run.frame=requestAnimationFrame(frame);
      }
    },{signal});
    skip.onclick=()=>endOpening();
    skip.focus({preventScroll:true});
    frame(start);
  }

  function inspect(item,foil,mode,finish,slot) {
    if(opening)return;
    hideHint();
    if (!view) focusReturn = document.activeElement;
    const original = savedFinish({foil,finish});
    view={item,mode,slot,original,index:original,foil,back:false,sleeves:false};
    find("main").hidden=true;
    if (mode==="trade") playOpening();
    else present();
  }
  function present() {
    const {item,mode,index}=view;
    const area=find("inspect");
    view.back=false;
    area.hidden=false;
    find("back").textContent=packRun ? "‹ Pack results" : tray==="index"?"‹ Collection":tray==="cards"?"‹ Card stash":"‹ My binder";
    area.scrollTop=0;
    view.context=mode==="earned" ? "Pack opened  ·  Added to collection" :
      mode==="trade" ? "Trade reward  ·  Added to collection" : "Item details";
    find("kind").textContent=view.context;
    syncMarket();
    checkCardPrice(item);
    setFinish(index);
    find("stage").focus({preventScroll:true});
  }
  function paintInspectPrice(){
    const {item,index}=view;
    const sell=find("sellprint"),check=find("checkunid"),price=find("printvalue");
    const pending=usesTrade(item) && cardTradePending(item);
    const offer=offerFor(item,index);
    const quote=cachedTrade(item);
    check.hidden=!usesTrade(item) || pending || !cardTradeDue(item);
    check.title="Check "+label(item)+" price";
    sell.disabled=!!offer.unavailable || (pending && !quote?.at);
    sell.innerHTML=pending && !quote?.at?"Checking…":offer.unavailable || "Sell · "+money(offer.unit,offer.amount);
    sell.title=quote?.at?quote.source+" · "+new Date(quote.at).toLocaleString():"";
    price.hidden=!!item.bonus;
    if(!price.hidden){
      const html=cardPriceLine(item,index,"inspect");
      if(price.innerHTML!==html)price.innerHTML=html;
    }
  }
  async function checkPriceManually(){
    const item=view?.item;
    if(!item || !usesTrade(item) || !cardTradeDue(item))return;
    const check=checkUniqueTrade(item,false,true);
    paintInspectPrice();
    await check;
    if(view?.item===item)paintInspectPrice();
  }
  function showSide() {
    const {back,index,comparing,item}=view;
    const f=finishes[index];
    const panel=find("inspect");
    panel.toggleAttribute("data-back",back);
    panel.toggleAttribute("data-comparing",!!comparing);
    find("finish").hidden=!!comparing;
    find("finish").title=back ? f.back : f.note;
    const stage=find("stage");
    stage.setAttribute("aria-label",f.name+" · "+label(item)+(back?" · Show front":" · Show back")+" · Drag or use arrow keys");
    stage.setAttribute("aria-pressed",String(back));
    if(back){surface?.clear();press?.wake();}
    else {
      press?.wake();
      if(!comparing)light(stage,false);
    }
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
    find("printactions").hidden=view.sleeves;
    find("rack").hidden=!view.sleeves;
    if(view.sleeves)paintSleeves();
  }
  function setFinish(index) {
    hideHint();
    const finish=finishes[index];
    const foil=index>0;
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
      sleeveFitFor(key)!==sleeveDrag.originalFit))releaseSleeve();
    const result=original && (view.mode==="earned" || view.mode==="trade");
    const status=owned ? (result?"Collected":"Owned") : (result?"Sold":"Missing");
    const copies=count?.byFinish[index]?.length || 0;
    find("finish").textContent=finish.name+" · "+status+(copies>1?" ×"+copies:"");
    find("all").hidden=!count || count.byFinish.filter(copies=>copies?.length).length<2;
    find("sellprint").hidden=!owned;
    paintInspectPrice();
    paintCardTabs(owned);
    const sleeve=owned?sleeveFor(key).id:"bare";
    const fit=sleeveFitFor(key);
    const newCard=stage.firstElementChild?.dataset.print!==finish.id || stage.dataset.uvId!==view.item.id;
    if (newCard) {
      stage.dataset.uvId=view.item.id;
      stage.innerHTML=twoSides(view.item,index);
      applyPrints(stage);
    }
    // Changing plastic leaves the same card, canvas and visible side in place.
    if(newCard || stage.dataset.sleeve!==sleeve || stage.dataset.fit!==fit){
      stage.dataset.sleeve=sleeve;
      stage.dataset.fit=fit;
      for(const sheet of stage.querySelectorAll(".uv-jacket"))sheet.remove();
      if(owned)wearSleeve(stage,key);
    }
    showSide();
  }
  function compare(show) {
    if (!view) return;
    releaseSleeve();
    hideHint();
    surface?.clear();
    view.comparing=show;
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
    releaseSleeve();
    endOpening(false);
    hideHint();
    surface?.clear();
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
      press?.draw(find("list"),.25,-.14);
      press?.wake();
      const target = focusReturn?.isConnected && !focusReturn.disabled ? focusReturn : find(inDrawer()?"search":"album");
      target.focus({preventScroll:true});
    }
    focusReturn = null;
  }


  // One shared, front-facing relief for the hovered or inspected item. The
  // export supplies a transparent inventory image, not a character mesh.
  function makeSurface() {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden","true");
    const gl = canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:false});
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
      const ratio=Math.min(640/Math.max(w,h),2,devicePixelRatio||1);
      canvas.width=Math.max(1,Math.round(w*ratio));
      canvas.height=Math.max(1,Math.round(h*ratio));
      nativeSize(host,image);
      const scale=itemScale(image,w,h);
      fit[0]=scale*image.naturalWidth/w;
      fit[1]=scale*image.naturalHeight/h;
      gl.viewport(0,0,canvas.width,canvas.height);
    }
    function pause() {
      cancelAnimationFrame(frame);
      frame=last=0;
    }
    function wake() {
      if (ready && !frame && !document.hidden && host?.isConnected && dialog.isConnected) frame=requestAnimationFrame(draw);
    }
    function draw(now) {
      frame=0;
      if (!ready || !host?.isConnected || document.hidden || !dialog.isConnected) return;
      const dt=last ? Math.min(.06,(now-last)/1000) : .016;
      if (last && !motion.matches && dt<.012) return wake();
      last=now;
      const rate=1-Math.exp(-11*dt);
      x+=(targetX-x)*rate; y+=(targetY-y)*rate;
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(pipeline.aim,motion.matches ? 0 : x,motion.matches ? 0 : y);
      gl.uniform2fv(pipeline.fit,fit);
      gl.uniform1f(pipeline.foil,foil ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,itemCells*itemCells*6);
      if (!host.classList.contains("lit")) host.classList.add("lit");
      if (!motion.matches && Math.abs(x-targetX)+Math.abs(y-targetY)>.0005) wake();
    }
    function clear() {
      ++job;
      pause();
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
    document.addEventListener("visibilitychange",()=>document.hidden ? pause() : wake(),{signal});
    motion.addEventListener("change",wake,{signal});
    window.addEventListener("resize",()=>{if(ready){resize(); wake();}},{signal});
    return {show,clear,
      aim(button,e) {
        if (motion.matches || !host || !button.contains(host)) return;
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
  function openShop(key) {
    if (shop || sleeveDrag || exchange || opening || activeGame()!=="poe2")return;
    hideHint();surface?.clear();press?.release();
    refresh();
    shop={swapping:false,selling:!!key,cart:new Map(),rows:[],confirm:null,direct:!!key};
    find("salequery").value="";
    find("salegroup").value=key?"all":"stash";
    find("shopnote").textContent="";
    if(key)shop.cart.set(key,1);
    paintShop();
    find("shop").showModal();
    if(key)reviewShop();
  }
  function closeShop() {
    if (!shop) return;
    clearProduct();
    shop=null;
    find("shop").close();
    for(const name of ["salelist","stock","reviewshop","swap"])find(name).replaceChildren();
    if(view && !view.back)light(find("stage"),false);
    press?.wake();
  }
  function backShop() {
    if(shop.product){
      const id=shop.product.id;
      clearProduct();paintShop();
      find("stock").querySelector('[data-inspect-pack="'+id+'"]')?.focus();
      return;
    }
    if(!shop.confirm || shop.direct)return closeShop();
    const {id}=shop.confirm;
    shop.confirm=null;
    refresh(true);
    const target=id ? find("stock").querySelector('[data-buy="'+id+'"]') : find("checksale");
    target?.focus({preventScroll:true});
  }
  function shopNote(text="") {
    const debt=shortfall(snapshot.funds);
    find("shopnote").textContent=debt ?
      "Reversed sale · Cover "+amountText(debt,-snapshot.funds[debt]/SCALE,"needed")+" before buying packs." : text;
  }
  function currencyOptions(selected){
    return units.map(u=>`<option value="${u}" ${selected===u?"selected":""}>${currency(u).name}</option>`).join("");
  }
  function paintExchange(){
    const host=find("swap"),rates=currencyRates();
    if(!shop.from){
      // Prefer a usable pair over a leftover fraction from automatic checkout.
      const funded=units.filter(u=>snapshot.funds[u]>=SCALE && rates[u]);
      const pairs=funded.flatMap(a=>units.map(b=>[a,b]));
      const available=pairs.find(([a,b])=>maxBundles(exchangeBundle(a,b,rates),a,b,snapshot)>0);
      shop.from=available?.[0] || funded[0] || units.find(u=>snapshot.funds[u]>0 && rates[u]) || "exalted";
      shop.to=available?.[1] || (shop.from==="exalted"?"chaos":"exalted");
    }
    shop.input??="1";
    host.innerHTML=`<div class="uv-currency-grid">${units.map(u=>`<div>
        ${artwork(currency(u),true)}
        <h4>${currency(u).name}</h4>
        <b>${esc(numberText(snapshot.funds[u]/SCALE,"balance"))}</b>
        <small>${esc(exchangeRateText(u,rates))}</small>
      </div>`).join("")}</div>
      <form class="uv-convert">
        <label>From<select data-v-from>${currencyOptions(shop.from)}</select></label>
        <label>Bundles<span><input data-v-amount type="text" inputmode="numeric" maxlength="8" autocomplete="off"><button class="uv-back" type="button" data-v-max>Max</button></span></label>
        <label>To<select data-v-to>${currencyOptions(shop.to)}</select></label>
        <button class="uv-button uv-open" data-v-reviewswap type="submit">Review exchange</button>
        <output data-v-preview aria-live="polite"></output>
        <small data-v-lotinfo></small>
        <div class="uv-all-funds">
          <span data-v-fullbalance></span>
          <button type="button" class="uv-button" data-v-convertall>Convert all</button>
        </div>
      </form>
      <div class="uv-fx-details" data-v-fxdetails></div>
      <p>${rates.divine?esc(market?.league||leagueId())+" · Cached poe.ninja rates · "+new Date(prices.fetchedAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):"Refresh Economy for current league prices."}
      <br>Rates expire after two hours.</p>`;
    const input=find("amount");
    input.value=shop.input;
    const preview=find("preview"),button=find("reviewswap"),details=find("fxdetails");
    const all=find("convertall");
    let quote,full;
    function update(){
      details.replaceChildren();
      shop.from=find("from").value;
      shop.to=find("to").value;
      shop.input=input.value;
      const {from,to}=shop,count=bundleCount(input.value);
      const pair=exchangeBundle(from,to,rates),limit=maxBundles(pair,from,to,snapshot);
      quote=pair && count<=limit ? exchangeQuote(from,to,count*pair.spend*SCALE,snapshot) : null;
      full=quoteAll(from,to,snapshot);
      all.disabled=!full;
      find("fullbalance").innerHTML=full ? "Full balance &nbsp; "+money(from,full.debit/SCALE,"balance")+" → "+money(to,full.credit/SCALE,"balance") :
        !snapshot.funds[from] ? "No "+currency(from).short+" to convert." : !pair ? "No rate available." : "Balance outside the exchange range.";
      button.disabled=!quote;
      find("max").disabled=!limit;
      find("from").dataset.orb=from;
      find("to").dataset.orb=to;
      const total=count || 1;
      const render=(a,b)=>money(from,a)+" → "+money(to,b);
      preview.innerHTML=!pair ? (from===to?"Choose two different currencies.":"A current rate is missing for this pair.") :
        !count ? "Enter a whole number of bundles." : !limit ? "No exact bundle fits your balance." :
        count>limit ? "Choose up to "+numberText(limit)+(limit===1?" bundle.":" bundles.") :
        render(total*pair.spend,total*pair.receive);
      find("lotinfo").textContent=!pair ? "" : !limit ? (full ? "Use Convert all to include fractional orbs." : "") :
        "Each bundle costs "+amountText(from,pair.spend)+" and gives "+amountText(to,pair.receive)+" · Max "+numberText(limit);
    }
    input.oninput=update;
    find("from").onchange=find("to").onchange=event=>{
      const a=find("from"),b=find("to");
      if(a.value===b.value){
        if(event.target===a)b.value=shop.from;
        else a.value=shop.to;
      }
      input.value="1";
      update();
    };
    find("max").onclick=()=>{
      const {from,to}=shop;
      input.value=String(maxBundles(exchangeBundle(from,to,rates),from,to,snapshot));
      update();
    };
    host.querySelector("form").onsubmit=event=>{
      event.preventDefault();
      if(quote && !button.disabled)review(quote);
    };
    all.onclick=()=>{if(full && !all.disabled)review(full);};
    function review(pending){
      all.disabled=button.disabled=true;
      details.innerHTML=`<p>${pending.all?"Convert all":"Exchange"} ${money(pending.from,pending.debit/SCALE,"balance")} for ${money(pending.to,pending.credit/SCALE,"balance")}?</p>
        <button class="uv-button" type="button" data-v-cancelconvert>Cancel</button>
        <button class="uv-button uv-open" type="button" data-v-convert>Confirm exchange</button>`;
      find("cancelconvert").onclick=update;
      find("convert").onclick=()=>{
        let ok;
        try {ok=commitExchange(pending);}
        catch {shopNote("Couldn’t save. Your wallet is unchanged.");return;}
        refresh(true);
        shopNote(ok?"Exchanged "+amountText(pending.from,pending.debit/SCALE,"balance")+" for "+amountText(pending.to,pending.credit/SCALE,"balance")+".":
          "Balance or rates changed. Please check the new quote.");
      };
      find("cancelconvert").focus();
    }
    shopNote("Bundles exchange whole orbs. Convert all uses your full From balance, including fractions.");
    update();
  }
  const boxLabel=count=>'<b>'+count+(count===1?" pack":" packs")+'</b>'+setImprint;
  function displayBox(remaining,stage="wrapped") {
    if(stage!=="open")return `<span aria-hidden="true" class="uv-carton-mini" data-carton="${stage}">
      <span class="uv-wrap-turn">${cartonArt(remaining,true)}</span></span>`;
    const visible=Math.min(booster.size,remaining);
    const stacks=[0,1].map(i=>{
      const count=Math.ceil((visible-i)/2);
      const packets=Array.from({length:count},(_,j)=>'<i style="--row:'+j+'"></i>').join("");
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
      `<button type="button" class="uv-product-art" data-inspect-pack="${p.id}" aria-label="Inspect ${p.name}" title="Inspect ${p.name}${p===booster?"":" · "+CARDS_PER_PACK+" cards per pack"}">${art}</button>` :
      '<div class="uv-product-art" aria-hidden="true">'+art+'</div>';
  }
  const boxSavings=booster.size*packs[0].divines-booster.divines;
  function printProducts(container){
    for(const node of container.querySelectorAll(".uv-product-art")){
      const product=packs.find(p=>p.id===node.parentElement.dataset.pack);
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
  // An upright pair of packs per row. Only the inspect and opening views
  // need the individual wrappers inside the carton.
  function cartonArt(size,compact=false){
    const pack='<span class="uv-box-pack"><i></i><b></b><em></em></span>';
    const rows=compact?"":Array.from({length:Math.ceil(size/2)},(_,i)=>
      `<span class="uv-box-row" style="--row:${i}">${pack}${i*2+1<size?pack:""}</span>`).join("");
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
  function inspectProduct(p){
    if(!shop || shop.confirm || shop.selling || shop.swapping || !p)return;
    clearProduct();
    const host=find("product"),box=p===booster;
    const index=offers.indexOf(p);
    shop.product={id:p.id};
    find("stock").hidden=find("shoptools").hidden=true;
    host.dataset.pack=p.id;
    host.hidden=false;
    host.innerHTML=`
      <div class="uv-product-stage">
        <div class="uv-ripper" data-v-productwrap tabindex="0" role="button" aria-pressed="false" aria-label="Turn ${p.name}. Drag or use the arrow keys.">
          <span class="uv-wrap-turn">${box?cartonArt(p.size):packFace(false)+packFace(true)}</span>
        </div>
      </div>
      <div class="uv-product-info">
        <button type="button" class="uv-back" data-v-productback>‹ Back to packs</button>
        <h4>${p.name}</h4>
        <strong>${packPrice(p)}</strong>
        <p>${box?p.size+" sealed Standard packs · Save "+boxSavings+" Div":"Turn the pack over for contents and odds."}</p>
        ${box?'<button type="button" class="uv-button" data-v-lookinside>Inspect inside</button>':""}
        <div class="uv-browse-packs">
          <button class="uv-button" type="button" data-v-productprev aria-label="Previous product">‹</button>
          <span>${index+1} / ${offers.length}</span>
          <button class="uv-button" type="button" data-v-productnext aria-label="Next product">›</button>
        </div>
      </div>`;
    const wrap=find("productwrap");
    if(!box)describeWrapper(wrap,p);
    const film=box?null:fitWrapper(wrap,{phase:"sealed",product:p});
    shop.product.film=film;
    turnWrapper(wrap,film);
    if(box){
      const look=find("lookinside");
      poseCarton(wrap,0);
      look.onclick=()=>{
        const open=wrap.dataset.carton==="open";
        look.disabled=true;
        const finish=()=>{
          look.disabled=false;
          look.textContent=open?"Inspect inside":"Show sealed box";
        };
        moveCarton(wrap,open?2:0,1,open?1150:670,()=>
          moveCarton(wrap,1,open?0:2,open?670:1150,finish));
      };
    }
    find("productback").onclick=backShop;
    find("productprev").onclick=()=>inspectProduct(offers[(index+offers.length-1)%offers.length]);
    find("productnext").onclick=()=>inspectProduct(offers[(index+1)%offers.length]);
    find("shopinner").scrollTop=0;
    shopNote("Drag to turn it over. Press Esc to return to packs.");
    wrap.focus({preventScroll:true});
  }
  function paintShop() {
    const {selling,confirm,swapping}=shop;
    find("bank").innerHTML=walletBalances(snapshot.funds);
    if(shop.product)return;
    find("swapmode").setAttribute("aria-pressed",String(swapping));
    find("swap").hidden=!swapping || !!confirm;
    find("buymode").setAttribute("aria-pressed",String(!selling && !swapping));
    find("sellmode").setAttribute("aria-pressed",String(selling));
    find("shopnav").hidden=!!confirm;
    find("sell").hidden=!selling || !!confirm;
    find("shoptools").hidden=find("stock").hidden=selling || swapping || !!confirm;
    find("reviewshop").hidden=!confirm;
    find("shopinner").scrollTop=0;
    if (confirm) return;
    if (swapping) return paintExchange();
    if (selling) return paintSales();
    const rates=currencyRates();
    find("stock").innerHTML=`<div class="uv-offers">${offers.map(p=>{
        const n=snapshot.queue.get(p.id)?.count||0;
        const payment=paymentFor(p,snapshot,rates);
        const ready=payment?.needed===0;
        const hint=!payment ? "Balance unavailable" : ready ?
          (payment.debits.mirror ? "Uses Mirror balance" : payment.debits.divine<payment.cost ? "Converts at checkout" : "Pay from Divine balance") :
          payment.unpriced ? "Refresh Economy for rates" : money("divine",payment.needed/SCALE,"needed",false)+" more needed";
        return `<article data-pack="${p.id}">
          ${productArt(p,true)}
          <h4>${p.name}</h4>
          <strong>${p===booster?p.size+" packs · Save "+boxSavings+" Div":CARDS_PER_PACK+" cards"}</strong>
          <button type="button" class="uv-button uv-open" data-buy="${p.id}" ${ready?"":"disabled"}>Buy · ${packPrice(p)}</button>
          ${n?`<button type="button" class="uv-unseal" data-ownedpack="${p.id}">${p===booster?boxAction(snapshot.queue.get(p.id).carton):"Open sealed"} · ${n} ›</button>`:
            `<small><span>${hint}</span></small>`}
        </article>`;
      }).join("")}</div>`;
    printProducts(find("stock"));
    shopNote(!rates.divine ?
      "Pay in Divines offline. Refresh Economy to include other currencies." :
      "1 Divine = "+ex(rates.divine/SCALE)+" · Uses Divines, then Exalts, Chaos and Mirrors.");
  }
  function paintSales() {
    const book=readBinder(snapshot.counts);
    shop.rows=Array.from(book.prints,([key,{item,rank}])=>{
      const count=snapshot.counts.get(item.id).byFinish[rank].length;
      return {key,item,rank,count,slot:book.positions.get(key),filed:book.locations.get(key)?.length||0,...offerFor(item,rank)};
    }).sort((a,b)=>b.amount-a.amount || a.item.name.localeCompare(b.item.name));
    const byKey=new Map(shop.rows.map(row=>[row.key,row]));
    for(const [key,n] of shop.cart) {
      const row=byKey.get(key);
      if(!row || row.unavailable || n>saleLimit(row,find("salegroup").value))shop.cart.delete(key);
    }
    renderSales();
  }
  // One copy per print can be filed. Its loose duplicates are still for sale.
  function saleLimit({count,filed},group) {
    if(group==="stash")return count-filed;
    if(group==="binder")return filed;
    if(group==="spare")return count-Math.max(1,filed);
    return count;
  }
  function renderSales() {
    const list=find("salelist"),group=find("salegroup").value;
    list.innerHTML=shop.rows.map((row,i)=>{
      const {rank,item,slot,count,source,amount}=row;
      const limit=saleLimit(row,group);
      if(!limit ||
          !(group==="all" || group==="stash" || group==="spare" || (group==="currency" && item.bonus) ||
            group===String(rank) || (group==="binder" && slot!==undefined)))return "";
      return `<div class="uv-sell-row" data-sale="${i}" data-print="${finishes[rank].id}">
        <label class="uv-batch-pick">
          <input type="checkbox" data-wholerow ${row.unavailable?"disabled":""} aria-label="Select all ${limit} ${esc(item.name)} ${finishes[rank].name} in this filter">
          ${spareEntry(row)}
        </label>
        <div class="uv-lot">${limit} ${group==="stash"?"in stash":group==="spare"?"spare":group==="binder"?"filed":"owned"}<small></small></div>
        <div class="uv-bid">${row.unavailable || money(row.unit,amount)}${source===row.unavailable?"":"<small>"+source+"</small>"}</div>
        <div class="uv-quantity">
          <button type="button" data-adjust="-1" aria-label="Remove one ${esc(item.name)} from sale">−</button>
          <output></output>
          <button type="button" data-adjust="1" aria-label="Add one ${esc(item.name)} to sale">+</button>
        </div>
      </div>`;
    }).join("") + `<div class="uv-nosales" hidden>${shop.rows.length?"No cards match that filter.":"Open an earned pack to collect cards you can sell."}</div>`;
    updateSale();
    filterSales();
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
      const match=!query || label(row.item).toLowerCase().includes(query);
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
    list.scrollTop=0;
  }
  function updateSale(changed) {
    const group=find("salegroup").value;
    const credits=wallet();let qty=0,last=0;
    for(const row of shop.rows) {
      const n=shop.cart.get(row.key)||0;
      credits[row.unit]+=row.amount*n*SCALE;qty+=n;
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
      node.querySelector(".uv-lot small").textContent=n===row.count?"Last copy":row.slot===undefined?"Card stash":
        row.filed>1?row.filed+" in binder":"Slot "+pocketNumber(row.slot);
    }
    find("estimate").innerHTML=qty?qty+(qty===1?" card":" cards")+" · +"+payout(credits):"Choose cards to sell";
    find("checksale").disabled=find("clearsale").disabled=!qty;
    shopNote(last?last+" last "+(last===1?"copy":"copies")+" selected. Review before selling.":
      group==="stash"?"Cards in binder pockets stay in your binder.":"Select spares keeps one of each finish.");
  }
  function reviewShop(id) {
    if(!shop || shop.confirm)return;
    const product=offers.find(p=>p.id===id);
    const payment=product && paymentFor(product,snapshot);
    if(id && payment?.needed!==0){refresh(true);return;}
    const group=find("salegroup").value;
    const scope=shop.direct && view && binder.slots.get(view?.slot)===shop.cart.keys().next().value ? view.slot :
      group==="binder"?"binder":group==="stash" || group==="spare"?"stash":"all";
    const quote=product?null:quoteSale(shop.cart,snapshot,scope);
    if (!product && !quote) return;
    shop.confirm={id,quote,payment};
    const receipt=units.map(u=>{
      const delta=product ? -payment.debits[u]+(u==="exalted"?payment.change:0) : quote.credits[u];
      if(!delta)return "";
      return money(u,snapshot.funds[u]/SCALE,"balance")+" → "+money(u,(snapshot.funds[u]+delta)/SCALE,"balance",false);
    }).filter(Boolean).join("<br>");
    const converts=product && payment.debits.divine<payment.cost;
    const warning=quote?.last;
    const recap=product?
      `<div class="uv-checkpack" data-pack="${id}">
        ${productArt(product)}
        <div>${product===booster?`<span class="uv-label">${booster.size} sealed packs</span><h4>Booster Box</h4>
        <strong>${booster.size} Standard packs · Save ${boxSavings} Div</strong>`:
        `<span class="uv-label">Sealed pack · ${CARDS_PER_PACK} cards</span><h4>${product.name}</h4>`}
        <p>${product===booster?"Box":"Pack"} price · ${packPrice(product)}</p>
        ${converts?`<p data-v-funding>You pay · ${paymentOrder.filter(u=>payment.debits[u]).map(u=>money(u,payment.debits[u]/SCALE)).join(" + ")}</p>`:""}
        ${payment.change?`<p>Change returned · ${money("exalted",payment.change/SCALE)}</p>`:""}
        ${payment.debits.mirror?'<p class="uv-lastwarn">This purchase uses part of your Mirror balance.</p>':""}</div>
      </div>` :
      `<h4>Sell ${quote.quantity} ${quote.quantity===1?"card":"cards"} for ${payout(quote.credits)}?</h4>
        ${warning?`<p class="uv-lastwarn">Selling the last copy removes that finish from your collection, including any binder placement and sleeve. Unlocked sleeve designs stay yours.</p>`:""}
        ${quote.lines.some(line=>line.unfile.length)?'<p class="uv-lastwarn">This sale removes '+quote.lines.reduce((n,line)=>n+line.unfile.length,0)+' from the binder. Review the marked slots.</p>':""}
        <div class="uv-sale-list">${quote.lines.map(line=>`<div class="uv-review-row ${line.final?"uv-final":""}">
          ${spareEntry(line)}
          <div>${line.final?"Last copy":line.unfile.length?"Binder":"Spare"}${line.unfile.length?" · "+(line.unfile.length===1?"Slot ":"Slots ")+line.unfile.map(pocketNumber).join(", "):""}
          <small>${line.priced?esc(line.source)+" · ":""}${line.n} × ${amountText(line.unit,line.amount)}${line.final && line.sleeve!=="bare"?" · "+sleeveLabel(line.key):""}</small></div>
          <b>+${money(line.unit,line.amount*line.n)}</b>
        </div>`).join("")}</div>`;
    find("reviewshop").innerHTML=recap+`<div class="uv-receipt">SSE wallet <b>${receipt}</b></div>
      <div class="uv-confirm-buttons">
        <button class="uv-button" type="button" data-v-backshop>Cancel</button>
        <button class="uv-button uv-open" type="button" data-v-commitshop>
          ${product?"Buy for "+packPrice(product):warning?(warning===1?"Sell including last copy":"Sell including "+warning+" last copies"):"Confirm sale"}</button>
      </div>`;
    paintShop();
    if(product)printProducts(find("reviewshop"));
    shopNote(converts?"Automatic conversion · Any change stays in your SSE wallet.":product?"Pay with your SSE Divines.":"Sales are final. The shop will recheck the offer before saving.");
    find("backshop").onclick=backShop;
    find("commitshop").onclick=commitShop;
    find("backshop").focus({preventScroll:true});
  }
  function commitShop() {
    if (!shop?.confirm)return;
    const {id,quote,payment}=shop.confirm;
    let ok;
    try { ok=id ? buyPack(id,payment) : sellCards(quote); }
    catch {
      find("shopnote").textContent="Couldn’t save. Your cards and balance are unchanged.";
      return;
    }
    if(!ok) {
      shop.confirm=null;shop.direct=false;
      if(view)leaveItem();
      refresh(true);
      shopNote("Prices or ownership changed. Please review the updated offer.");
      return;
    }
    const direct=shop.direct;
    shop.cart.clear();
    shop.confirm=null;
    if(id || direct)closeShop();
    if(direct) leaveItem();
    refresh(true);
    paintPackCount();
    if(id===booster.id){
      showToast(booster.size+" sealed Standard packs added to your table.");
      find("open").focus({preventScroll:true});
      return;
    }
    if(id) return unseal(id);
    const message="Sold "+quote.quantity+(quote.quantity===1?" card":" cards")+" for "+fundsText(quote.credits)+".";
    if(direct)showToast(message);
    else {shopNote(message);find("buymode").focus({preventScroll:true});}
  }
  function wireShop() {
    find("shopopen").onclick=()=>openShop();
    find("sellprint").onclick=()=>{if(view)openShop(printKey(view.item.id,view.index));};
    find("checkunid").onclick=checkPriceManually;
    find("shop").oncancel=e=>{e.preventDefault();backShop();};
    find("shopclose").onclick=closeShop;
    find("buymode").onclick=()=>{clearProduct();shop.selling=shop.swapping=false;paintShop();};
    find("sellmode").onclick=()=>{clearProduct();shop.swapping=false;shop.selling=true;paintShop();};
    find("swapmode").onclick=()=>{clearProduct();shop.swapping=true;shop.selling=false;paintShop();};
    for (const host of [find("stock"),find("reviewshop")]) {
      host.onpointermove=e=>{
        const product=e.target.closest("[data-pack]");
        if (!product || reduced())return;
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
    find("salequery").oninput=filterSales;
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
  function spareEntry(row) {
    return `<span class="uv-mini">${artwork(row.item)}</span>
      <span class="uv-ident"><b>${esc(row.item.name)}</b><small>${finishes[row.rank].name}</small></span>`;
  }
  function openExchange() {
    if (opening || view || activeGame()!=="poe2") return;
    hideHint();
    surface?.clear();
    find("main").hidden=true;
    find("trade").hidden=false;
    find("lookup").value=find("sort").value="";
    listSpares();
    find("lookup").focus({preventScroll:true});
  }
  function leaveExchange() {
    if (!exchange) return;
    exchange=null;
    find("trade").hidden=true;
    find("spares").replaceChildren();
    find("picks").replaceChildren();
    find("main").hidden=false;
    if(dialog.isConnected)find("shopopen").focus({preventScroll:true});
  }
  function listSpares() {
    const rows=[];
    for(const item of pool.values()){
      snapshot.counts.get(item.id)?.byFinish.forEach((copies,rank)=>{
        const keep=binder.locations.get(printKey(item.id,rank))?.length||1;
        if(copies.length>keep)rows.push({item,rank,copies:copies.slice(keep)});
      });
    }
    const prior=exchange?.picks || [];
    const picks=[];
    for(const box of prior){
      if(rows.some(row=>row.copies.includes(box)))picks.push(box);
    }
    exchange={rows,picks,review:false};
    const available=rows.reduce((n,row)=>n+row.copies.length,0);
    find("available").textContent=available+(available===1?" spare":" spares");
    find("spares").innerHTML=rows.map((row,i)=>`
      <button type="button" class="uv-copy" data-print="${finishes[row.rank].id}" data-uv-add="${i}">
        ${spareEntry(row)}<span class="uv-left"></span><span aria-hidden="true">+</span>
      </button>`).join("");
    updateTrade();
    if(prior.length!==exchange.picks.length)find("warning").textContent="Your collection changed. Check the remaining cards.";
  }
  function updateTrade() {
    const {rows,picks,review}=exchange;
    const full=picks.length===TRADE_SIZE;
    const foilCount=picks.filter(box=>box.foil===true).length;
    const query=find("lookup").value.trim().toLowerCase(), edition=find("sort").value;
    let matches=0;
    for(const btn of find("spares").children){
      const row=rows[btn.dataset.uvAdd];
      btn.hidden=(edition!=="" && Number(edition)!==row.rank) ||
        !label(row.item).toLowerCase().includes(query);
      if(btn.hidden)continue;
      matches++;
      const left=row.copies.length-picks.filter(box=>row.copies.includes(box)).length;
      btn.querySelector(".uv-left").textContent=left+" left";
      btn.disabled=full || !left;
    }
    find("empty").hidden=matches>0;
    find("empty").textContent=rows.length ? "No matching spares." : "No spare cards yet. A second copy of the same item and finish will appear here.";
    find("picks").innerHTML=Array.from({length:TRADE_SIZE},(_,i)=>{
      const box=picks[i];
      if(!box)return `<span class="uv-socket" aria-hidden="true">${["I","II","III","IV","V"][i]}</span>`;
      const rank=savedFinish(box),item=pool.get(cardId(box.item));
      return `<button type="button" data-print="${finishes[rank].id}" class="uv-copy" data-uv-remove="${i}" ${review?"disabled":""}
        aria-label="Remove ${esc(label(item))} · ${finishes[rank].name}">${spareEntry({item,rank})}<span aria-hidden="true">${review?"✓":"×"}</span></button>`;
    }).join("");
    find("selected").textContent=review ? "Confirm these five" : "Selected · "+picks.length+" / "+TRADE_SIZE;
    find("reset").disabled=review || !picks.length;
    find("warning").textContent=review ?
      "You’ll spend these five cards"+(foilCount?", including "+foilCount+(foilCount===1?" foil":" foils"):"")+". The reward can be a duplicate." :
      foilCount ? "You picked "+foilCount+(foilCount===1?" foil.":" foils.")+" Trading foils keeps the same odds." :
      "Choose five spare items. Sell currency cards in the shop.";
    find("review").hidden=review;
    find("review").disabled=!full;
    find("verify").hidden=!review;
  }
  function reviewTrade(review) {
    if (!exchange || exchange.picks.length!==TRADE_SIZE) return;
    exchange.review=review;
    updateTrade();
    find(review?"edit":"review").focus({preventScroll:true});
  }
  function confirmTrade() {
    if (!exchange?.review || !dialog.isConnected || view || opening || ui.view!=="cards" || activeGame()!=="poe2")return;
    let result;
    try { result=tradeCopies(exchange.picks); }
    catch {
      reviewTrade(false);
      find("warning").textContent="Couldn’t save the trade. Your five cards are still here.";
      return;
    }
    if (!result) {
      refresh(true);
      find("warning").textContent="Your collection changed. Check the selected cards.";
      return;
    }
    leaveExchange();
    refresh(true);
    inspect(pool.get(result.item),result.foil,"trade",result.finish);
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
  const earned = sleeve => sleeve.minutes * 60000 <= cardRuntime();
  // Old saves predate claims. Keep any worn design available even after
  // its last card is sold or unsleeved. Clear is the free starting sleeve.
  const sleeveClaims = () => Array.isArray(state.poe2Cards?.claimedSleeves) ?
    state.poe2Cards.claimedSleeves : [...new Set(Object.values(state.poe2Cards?.sleeves || {}))];
  const unlocked = sleeve => earned(sleeve) && (!sleeve.minutes || sleeveClaims().includes(sleeve.id));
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
  function sleeveFitFor(key){
    const fit=state.poe2Cards?.sleeveFits?.[savedPrint(key)];
    return typeof fit==="string" && Object.hasOwn(sleeveShapes,fit)?fit:"penny";
  }
  function sleeveFor(key){
    const id=state.poe2Cards?.sleeves?.[savedPrint(key)];
    return CARD_SLEEVES.find(s=>s.id===id && unlocked(s)) || bare;
  }
  const sleeveLabel=key=>sleeveFor(key)===bare?"Unsleeved":sleeveFor(key).name+" "+sleeveShapes[sleeveFitFor(key)];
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
    return {prints,slots,positions,locations,spares};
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
  function setSleeve(key,id,fit=sleeveFitFor(key)) {
    if (activeGame()!=="poe2" || !ownedPrints(inventory(collectionReceipts()).counts).has(key)) return false;
    const sleeves=printSettings("sleeves");
    const sleeveFits=printSettings("sleeveFits");
    if (id==="bare") {
      delete sleeves[key];
      delete sleeveFits[key];
    } else {
      if(typeof fit!=="string" || !Object.hasOwn(sleeveShapes,fit))return false;
      if (!CARD_SLEEVES.some(s=>s.id===id && unlocked(s))) return false;
      sleeves[key]=id;
      sleeveFits[key]=fit;
    }
    return saveBinder({sleeves,sleeveFits});
  }
  // A pocket drag moves that exact copy. An explicit null origin takes
  // another copy from the stash, leaving identical filed cards in place.
  function changeBinder(slot,key,origin) {
    if(activeGame()!=="poe2" || !Number.isInteger(slot) || slot<0 || slot>=slotLimit())return false;
    const {counts}=inventory(collectionReceipts());
    const {prints,slots,positions,locations}=readBinder(counts);
    const from=origin===undefined?positions.get(key):origin;
    const displaced=slots.get(slot);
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
  function updateTime(result) {
    if (!dialog?.isConnected || !snapshot) return;
    const ms=cardRuntime(), left=CARD_INTERVAL - ms % CARD_INTERVAL;
    find("timer").textContent=clockTime(left);
    find("timerbar").value=ms%CARD_INTERVAL;
    if (result?.rolls) {
      find("notice").textContent=result.won ? "Pack earned · Added to your sealed packs." : "No pack this roll · Next chance in 10 minutes.";
    }
    if(result?.unlocks?.length || (tray==="rewards" && rewardsMinute!==Math.floor(ms/60000)))paintRewards();
    if(result?.unlocks?.length && view && !find("rack").hidden)paintSleeves();
  }
  const jacket=(id,fit="penny")=>'<span class="uv-jacket" data-sleeve="'+id+'" data-fit="'+fit+'" aria-hidden="true"><i></i><b></b><em></em></span>';
  function wearSleeve(host,key) {
    const sleeve=sleeveFor(key);
    if (sleeve!==bare) for(const face of host.querySelectorAll(".uv-card,.uv-verso")) face.insertAdjacentHTML("beforeend",jacket(sleeve.id,sleeveFitFor(key)));
  }

  let sleeveDrag=null;
  const sleeveHint="Drag a sleeve over the card and release.";
  function paintSleeves() {
    const key=printKey(view.item.id,view.index),current=sleeveFor(key),fit=sleeveFitFor(key);
    if(view.fitKey!==key){
      view.fitKey=key;
      view.fit=fit;
    }
    for(const tab of find("fits").children){
      tab.setAttribute("aria-pressed",String(tab.dataset.fitChoice===view.fit));
    }
    find("bare").hidden=current!==bare;
    const remove=find("takeoff");
    remove.hidden=current===bare;
    if(!remove.hidden)remove.textContent="Remove "+sleeveLabel(key);
    if(!sleeveDrag)find("fithelp").textContent=sleeveHint;
    const rack=find("swatches");
    CARD_SLEEVES.forEach((s,i)=>{
      const button=rack.children[i], worn=current.id===s.id && view.fit===fit;
      const name=s.name+" "+sleeveShapes[view.fit];
      button.hidden=button.disabled=!unlocked(s);
      button.querySelector(".uv-jacket").dataset.fit=view.fit;
      button.setAttribute("aria-pressed",String(worn));
      button.title=worn?"Wearing "+name:"Drag "+name+" onto the card";
      button.setAttribute("aria-label",name);
    });
    rack.classList.toggle("uv-two-rows",rack.querySelectorAll("button:enabled").length>4);
  }
  function changeSleeve(key,design,fit=view?.fit){
    if(!view || view.comparing || printKey(view.item.id,view.index)!==key ||
       shop || opening || (sleeveFor(key).id===design && sleeveFitFor(key)===fit))return;
    try{
      if(!setSleeve(key,design,fit)){
        find("fithelp").textContent="This card or sleeve is unavailable.";
        return;
      }
    }catch{
      find("fithelp").textContent="Couldn’t save. Your sleeve is unchanged. Try again.";
      return;
    }
    refresh(true);
  }
  function releaseSleeve(){
    const g=sleeveDrag;
    if(!g)return;
    sleeveDrag=null;
    dimSleeve(g.ghost);
    g.layer?.remove();
    g.button.classList.remove("uv-lifted");
    find("inspect").removeAttribute("data-sleeving");
    find("fithelp").textContent=sleeveHint;
    if(g.button.hasPointerCapture(g.id))g.button.releasePointerCapture(g.id);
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
        fit:view.fit,x:e.clientX,y:e.clientY};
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
      ghost.innerHTML=jacket(g.button.dataset.design,g.fit);
      layer.append(ghost);
      panel.append(layer);
      g.button.classList.add("uv-lifted");
      const r=g.card=stage.getBoundingClientRect();
      const area=g.area=layer.getBoundingClientRect();
      g.scale=layer.offsetWidth/area.width;
      ghost.style.width=r.width*g.scale+"px";
      ghost.style.height=r.height*g.scale+"px";
    }
    function move(g,e){
      const r=g.card,dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
      const distance=Math.max(Math.abs(dx)/r.width,Math.abs(dy)/r.height);
      // Ease the edges into alignment under the pointer, before release.
      const follow=smooth(.16,.32,distance);
      const x=(r.left-g.area.left+dx*follow)*g.scale,y=(r.top-g.area.top+dy*follow)*g.scale;
      g.ghost.style.transform="translate3d("+x+"px,"+y+"px,0)";
      reflectSleeve(g.ghost,e,g.area);
      const ready=distance<=.16;
      if(g.ready!==ready){
        g.ready=ready;
        panel.dataset.sleeving=ready?"ready":"carry";
        find("fithelp").textContent=ready?"Release to fit the sleeve.":"Line up the sleeve with the card.";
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
      const drop=e.type==="pointerup" && g.ghost && !g.button.disabled;
      if(drop)move(g,e);
      releaseSleeve();
      if(drop && g.ready && sleeveFor(g.key).id===g.current && sleeveFitFor(g.key)===g.originalFit)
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
    let ok;
    try { ok=changeBinder(slot,key,from); }
    catch { binderMessage("Couldn’t save. Your binder is unchanged."); return; }
    if (!ok) {
      refresh(true);
      binderMessage("Your collection changed. Choose a card you own.");
      return;
    }
    if(key===null && tray==="box")boxIndex=0;
    pocket=slot;
    drawBinder();
    animateInsert(slot,key,origin,from??undefined);
  }
  // This is a view over physical pockets. Never write its display order
  // to the binder, even when inspecting or selling one of several copies.
  function filteredSlots(book,price,finish) {
    if(!price && !finish)return null;
    const rates=currencyRates(),values=new Map(),slots=[];
    for(const [slot,key] of book.slots){
      const {item,rank}=book.prints.get(key);
      if(finish && (finish==="foil"?!rank:finishes[rank].id!==finish))continue;
      if(price && !values.has(item.id)){
        const value=item.bonus ? (item.art==="divine"?1:rates[item.art]/rates.divine) :
          market.items.get(item.id)?.divine ?? cachedTrade(item)?.divine;
        values.set(item.id,Number.isFinite(value) && value>0 ? value : null);
      }
      const value=values.get(item.id);
      if(price==="unknown" && value!==null)continue;
      if(price==="under" && !(value && value<1))continue;
      if(Number(price)>0 && !(value>=Number(price)))continue;
      slots.push({slot,value});
    }
    slots.sort((a,b)=>{
      if(price==="high" || price==="low"){
        if(a.value===null || b.value===null)return (a.value===null)-(b.value===null) || a.slot-b.slot;
        if(a.value!==b.value)return price==="high"?b.value-a.value:a.value-b.value;
      }
      return a.slot-b.slot;
    });
    return slots;
  }
  let savedPocket=null;
  function filterBinder(reset=false){
    if(reset)find("bookprice").value=find("bookfinish").value="";
    if(find("bookprice").value || find("bookfinish").value){
      savedPocket??=pocket;
      pocket=0;
      tray="box";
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
      const tag=match?.value===undefined?"":'<span class="uv-pocket-price">'+
        (match.value===null?"Unpriced":esc(marketLabel(match.value,market.exaltedPerDivine)))+'</span>';
      return `<button type="button" class="uv-pocket uv-slot ${rank?"is-foil":"is-owned"}" data-pocket="${pos}" data-uv-id="${esc(item.id)}"
        draggable="false" aria-label="Slot ${n}, ${esc(label(item))}, ${finishes[rank].name}, ${sleeveLabel(key)}">
        ${card(item,rank)}${tag}</button>`;
    }).join("")+'</div>';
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
      if(rank)foils++;
    }
    return {counts,unique:counts.size-currency,currency,foils};
  }
  let closedBook=false;
  const inDrawer=()=>tray==="cards" || tray==="index";
  function bookFront() {
    const {counts,foils}=binder.collection;
    const extra=foils+(foils===1?" foil":" foils");
    find("total").textContent=counts.size+" / "+catalogue.length;
    find("progress").value=counts.size;
    find("foils").textContent=extra;
    return `<div class="uv-bookface" data-v-bookface hidden>
      <span class="uv-leather-back" aria-hidden="true"></span>
      <span class="uv-sewn" aria-hidden="true"></span>
      <span class="uv-ridge" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="uv-caps" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <button type="button" data-v-unfold aria-label="Open binder" title="Drag the cover left or click to open">
        <span class="uv-emboss" aria-hidden="true"></span>
      </button>
      <button type="button" data-v-index aria-expanded="${tray==="index"}" aria-controls="uv-stash" title="Check your binder collection">
        <span class="uv-front-title">Collection <i aria-hidden="true">›</i></span>
        <span class="uv-front-count">${counts.size} <span>/ ${catalogue.length}</span> <small>cards</small></span>
        <progress max="${catalogue.length}" value="${counts.size}" aria-label="Cards in binder"></progress>
        <span class="uv-front-extra">${extra}</span>
      </button>
    </div>`;
  }
  function positionBook(animate=false,scrub=false) {
    const list=find("list"),spread=list.querySelector(".uv-spread"),front=find("bookface");
    find("latch").textContent=closedBook?"Open binder":"Close binder";
    find("latch").setAttribute("aria-expanded",String(!closedBook));
    find("booknav").hidden=closedBook;
    list.setAttribute("aria-label",closedBook?"Binder cover":"Binder pages "+(spreadIndex()*2+1)+" and "+(spreadIndex()*2+2));
    spread.inert=closedBook;
    front.inert=!closedBook;
    // The moving cover carries the actual left page. Restore the two grid
    // cells first if the latch is used again before a turn has settled.
    const prior=list.querySelector(".uv-lid");
    if(prior){
      for(const node of [prior,spread])for(const a of node.getAnimations())a.cancel();
      spread.firstElementChild.replaceWith(prior.querySelector(".uv-leaf"));
      prior.replaceWith(front);
      spread.classList.remove("uv-half-open");
    }
    if(!animate || reduced()){
      spread.hidden=closedBook;front.hidden=!closedBook;
      return;
    }
    front.hidden=spread.hidden=false;
    // One hinge drives both faces and the exposed fore-edge. At 90 degrees
    // the edge is still in view even though neither face can be seen.
    const lid=document.createElement("div"),leaf=spread.firstElementChild;
    lid.className="uv-lid";
    lid.inert=true;
    lid.style.width=front.offsetWidth+"px";
    lid.style.height=front.offsetHeight+"px";
    lid.innerHTML='<div class="uv-lining"></div><i class="uv-bound-edge"></i><i class="uv-bound-foot"></i>';
    leaf.replaceWith(document.createElement("div"));
    lid.firstElementChild.append(leaf);
    spread.classList.add("uv-half-open");
    front.replaceWith(lid);lid.append(front);
    const camera="perspective("+Math.max(2400,spread.offsetWidth*5)+"px) ";
    const opts={duration:540,fill:"both",easing:scrub?"linear":"cubic-bezier(.42,.02,.25,1)",direction:closedBook!==scrub?"normal":"reverse"};
    const slide=spread.animate([{transform:"translateX(0)"},{transform:"translateX(0)",offset:.5},
      {transform:"translateX(-25%)"}],opts);
    const turnCover=lid.animate([
      {transform:camera+"translateX(50%) rotateY(-180deg)"},
      {transform:camera+"translateX(50%) rotateY(-90deg)",offset:.5},
      {transform:camera+"translateX(0) rotateY(0deg)"}],opts);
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

  function drawBinder() {
    releaseGrip();
    stopTurn();
    hideHint();
    const list=find("list");
    binder=readBinder(snapshot.counts);
    binder.collection=binderCollection(binder);
    const matches=binder.filtered=filteredSlots(binder,find("bookprice").value,find("bookfinish").value);
    if(matches)pocket=Math.max(0,Math.min(pocket,matches.length-1));
    find("bookclear").hidden=!matches;
    if(matches)find("bookclear").textContent=matches.length?"Clear · "+matches.length:"No matches · Clear";
    find("main").classList.toggle("uv-filtered",!!matches);
    const pageIndex=Math.floor(pocket/PER_SPREAD);
    const first=pageIndex*PER_SPREAD;
    const spreads=matches ? Math.max(1,Math.ceil(matches.length/PER_SPREAD)) :
      Math.min(slotLimit()/PER_SPREAD,Math.max(3,Math.floor(Math.max(0,...binder.slots.keys())/PER_SPREAD)+2,pageIndex+1));
    find("spread").innerHTML=Array.from({length:spreads},(_,i)=>
      `<option value="${i}" ${i===pageIndex?"selected":""}>Pages ${i*2+1}–${i*2+2}</option>`).join("");
    find("earlier").disabled=pageIndex===0;
    find("later").disabled=pageIndex>=spreads-1;
    find("spread").title=matches ? matches.length+" matches · Clear filters to move cards" : binder.slots.size+" displayed in your binder";
    find("dupecount").textContent=binder.spares;
    list.className="uv-list uv-binder uv-book";
    const edge=(dir,label)=>'<button type="button" class="uv-corner" data-turn="'+dir+'" aria-label="'+label+'" title="'+label+' · Drag or click"></button>';
    const ears=edge(-1,pageIndex?"Previous page":"Close cover")+(pageIndex<spreads-1?edge(1,"Next page"):"");
    list.innerHTML='<div class="uv-spread">'+leaf(first)+'<div class="uv-spine" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'+leaf(first+4)+ears+'</div>'+bookFront();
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
    binderMessage();
  }
  // Collection counts filed copies. The stash contains the remaining copies.
  function stashRows(book,counts,scope,group,type,query) {
    const rows=[];
    for(const item of catalogue){
      if(type && type!==item.type)continue;
      const count=counts.get(item.id);
      if(scope==="missing" ? count : scope!=="all" && !count)continue;
      if(query && ![item.name,item.base,item.type,item.variant,...item.mods].join(" ").toLowerCase().includes(query))continue;
      if(!count){
        if(!group)rows.push({item,rank:item.id==="Voices"?2:0,qty:0});
        continue;
      }
      for(let rank=finishes.length-1;rank>=0;rank--){
        const total=count.byFinish[rank]?.length;
        if(!total)continue;
        const key=printKey(item.id,rank),slot=book.positions.get(key);
        const qty=total-(scope==="loose"?(book.locations.get(key)?.length||0):0);
        if(!qty)continue;
        if(group==="placed"?slot===undefined:group==="spares"?total<2:
          group==="foil"?!rank:group && finishes[rank].id!==group)continue;
        rows.push({item,rank,qty,key,slot});
      }
    }
    return rows;
  }
  // The loose rows include every matching page, in catalogue order with the
  // best finish first. A binder entry is one card ID, independent of finish.
  function stashPlan(book,rows){
    const plan={place:new Map(),upgrade:new Map()},seen=new Set();
    const filed=(book.collection??binderCollection(book)).counts,limit=slotLimit();
    let slot=0;
    for(const {item,rank,key} of rows){
      if(seen.has(item.id))continue;
      seen.add(item.id);
      const current=filed.get(item.id);
      if(!current){
        while(slot<limit && book.slots.has(slot))slot++;
        if(slot<limit)plan.place.set(slot++,key);
      }else if(current.best===0 && rank>0){
        // Even if several Standards were filed by hand, only swap the first.
        plan.upgrade.set(book.positions.get(printKey(item.id,0)),key);
      }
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
    const current=spreadIndex();
    pocket=slots.find(n=>Math.floor(n/PER_SPREAD)===current)??slots[0];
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
  function paintOwned() {
    if(!inDrawer())return;
    hideHint();
    const index=tray==="index",group=find("stashgroup"),query=stashQuery();
    group.disabled=index && filter==="missing";
    const rows=index?
      stashRows(binder,binder.collection.counts,filter,group.disabled?"":group.value,find("type").value,query):
      stashRows(binder,snapshot.counts,"loose","","",query);
    const actions=find("filing");
    actions.hidden=index;
    if(!index){
      const plan=stashPlan(binder,rows);
      for(const button of actions.children){
        const count=plan[button.dataset.file].size;
        button.disabled=!count;
        button.querySelector("b").textContent=count;
      }
    }
    const size=9;
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));
    const start=page*size,shown=rows.slice(start,start+size);
    for(const tab of find("checktabs").children)tab.setAttribute("aria-pressed",String(tab.dataset.uvFilter===filter));
    find("prev").disabled=page===0;
    find("next").disabled=start+size>=rows.length;
    find("range").textContent=shown.length?(start+1)+"–"+(start+shown.length)+" of "+rows.length:"0 matches";
    const grid=find("owned");
    grid.innerHTML=shown.map(({item,rank,qty,key,slot})=>{
      // Missing on the cover means absent from the book. A loose copy
      // can still be inspected and placed without granting a new card.
      const looseCopy=index && !qty && snapshot.counts.get(item.id);
      if(looseCopy)rank=looseCopy.best;
      const status=index?(qty?"Slot "+pocketNumber(slot):looseCopy?"In stash":"Missing"):
        finishes[rank].name+" ×"+qty+(slot===undefined?", drag to binder":", extra copy");
      const badge=index && (qty || looseCopy)?`<span class="uv-stashed">${qty?bookIcon+" "+pocketNumber(slot):"Stash"}</span>`:"";
      return `<button type="button" draggable="false" class="uv-slot ${qty?rank?"is-foil":"is-owned":""}" data-uv-id="${esc(item.id)}" data-rank="${rank}"
        ${!index?`data-print-key="${esc(key)}"`:""} aria-label="${esc(label(item)+", "+status)}">
        ${card(item,rank)}${badge}${qty>1?`<span class="uv-stack">×${qty}</span>`:""}</button>`;
    }).join("") || `<div class="uv-emptytray">${insignia}<b>${!index && !query?"Your stash is empty":"No matching cards"}</b>
      <p>${!index && !query?"New cards go here until you place them.":"Try a different search."}</p>
      ${index || query?'<button type="button" class="uv-button" data-v-resetstash>Clear filters</button>':""}</div>`;
    shown.forEach(({key},i)=>{if(key)wearSleeve(grid.children[i],key);});
    applyPrints(grid);
    grid.scrollTop=0;
  }
  function resetStash(scope){
    page=0;filter=scope;
    find("search").value=find("type").value=find("stashgroup").value="";
  }
  function openStash(index=false){
    if(turn || dragging || find("main").hidden)return;
    if(!index && binder.filtered)filterBinder(true);
    if(!index && closedBook)toggleBook();
    resetStash(index && binder.slots.size?"owned":"all");
    changeTray(index?"index":"cards");
    find("search").focus({preventScroll:true});
  }
  function closeStash(){
    if(turn || dragging)return;
    changeTray("box");
    find(closedBook?"index":"deck").focus({preventScroll:true});
  }
  function paintRewards() {
    const remaining=CARD_SLEEVES.filter(s=>earned(s)&&!unlocked(s));
    const badge=find("rewardcount");
    badge.hidden=!remaining.length;
    badge.textContent=remaining.length || "";
    if(tray!=="rewards")return;
    const list=find("wardrobe"),elapsed=cardRuntime()/60000;
    rewardsMinute=Math.floor(elapsed);
    find("runtime").textContent=hoursLabel(rewardsMinute)+" in SSE";
    find("claimed").textContent=CARD_SLEEVES.filter(unlocked).length+" / "+CARD_SLEEVES.length+" sleeves";
    const claimed=!!state.poe2Cards?.welcomeClaimed;
    find("welcome").hidden=claimed;
    find("welcometitle").textContent=claimed?"Welcome packs claimed":"Welcome code";
    find("welcomeback").hidden=!claimed || !snapshot?.sealed;
    if(!list.children.length)list.innerHTML=CARD_SLEEVES.map(s=>`<button type="button" class="uv-swatch" data-claim="${s.id}">
      <span class="uv-sleeve-sample" aria-hidden="true">${jacket(s.id)}</span>
      <span><b>${s.name}</b><small></small></span><em></em></button>`).join("");
    CARD_SLEEVES.forEach((s,i)=>{
      const button=list.children[i],have=unlocked(s),ready=earned(s);
      button.disabled=have || !ready;
      button.classList.toggle("collected",have);
      button.querySelector("small").textContent=s.minutes?hoursLabel(s.minutes)+" in SSE":"Starter sleeve";
      button.querySelector(":scope > em").textContent=have?"Claimed":ready?"Claim":hoursLabel(Math.ceil(s.minutes-elapsed))+" left";
    });
  }
  function closeRewards(){
    changeTray("box");
    find("rewards").focus({preventScroll:true});
  }
  function wireBinder() {
    bindTable();
    bindSleeves();
    find("latch").onclick=toggleBook;
    find("album").onclick=()=>{if(closedBook)toggleBook();else if(tray!=="box")closeStash();};
    find("list").addEventListener("click",e=>{
      if(e.target.closest("[data-v-index]"))tray==="index"?closeStash():openStash(true);
      else if(e.target.closest("[data-v-unfold]"))toggleBook();
    });
    find("stashclose").onclick=closeStash;
    for(const button of find("filing").children)button.onclick=()=>arrangeStash(button.dataset.file);
    find("stashgroup").onchange=()=>{page=0;paintOwned();};
    find("bookprice").onchange=find("bookfinish").onchange=()=>filterBinder();
    find("bookclear").onclick=()=>{filterBinder(true);find("bookprice").focus({preventScroll:true});};
    find("spread").onchange=e=>goSpread(Number(e.target.value));
    find("earlier").onclick=()=>goSpread(Math.floor(pocket/PER_SPREAD)-1);
    find("later").onclick=()=>goSpread(Math.floor(pocket/PER_SPREAD)+1);
    find("rewards").onclick=()=>{
      if(turn || dragging)return;
      if(tray==="rewards")return closeRewards();
      changeTray("rewards");
      find("rewardnote").textContent="Fit claimed sleeves in card inspection.";
      const focus=state.poe2Cards?.welcomeClaimed?find("wardrobe").querySelector("button:enabled"):find("welcomecode");
      (focus || find("rewardclose")).focus({preventScroll:true});
    };
    find("rewardclose").onclick=closeRewards;
    const code=find("welcomecode"),note=find("welcomenote");
    code.oninput=()=>{note.textContent="";code.removeAttribute("aria-invalid");};
    find("welcome").onsubmit=e=>{
      e.preventDefault();
      if(tray!=="rewards" || state.poe2Cards?.welcomeClaimed || activeGame()!=="poe2")return;
      try {
        if(!redeemWelcome(code.value)){
          note.textContent=code.value.trim()?"That code isn’t valid. Try again.":"Enter your welcome code.";
          code.setAttribute("aria-invalid","true");
          code.focus();
          code.select();
          return;
        }
      } catch {
        note.textContent="Couldn’t save your packs. Try again.";
        return;
      }
      code.value="";
      note.textContent="";
      paintPackCount();
      refresh(true);
      find("welcomeback").focus({preventScroll:true});
    };
    find("welcomeback").onclick=()=>{
      closeRewards();
      find("open").focus({preventScroll:true});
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
  function packPile() {
    const n=snapshot.sealed;
    const pile=find("packpile");
    // Show the top wrappers from each real stack, bounded for large inventories.
    const types=packs.flatMap(p=>Array(Math.min(9,snapshot.queue.get(p.id)?.count||0)).fill(p.id)).slice(-9);
    const carton=snapshot.queue.get(booster.id)?.carton,remaining=carton?.remaining||0;
    const stack=types.join("/")+"#"+remaining+"#"+carton?.stage;
    if (pile.dataset.amount===String(n) && pile.dataset.stack===stack) return;
    pile.dataset.stack=stack;
    const previous=Number(pile.dataset.amount);
    pile.dataset.amount=String(n);
    pile.classList.toggle("uv-has-box",!!remaining);
    pile.innerHTML=remaining?
      '<button type="button" data-stack-open="booster" aria-label="'+boxAction(carton)+', '+remaining+' left" title="'+boxAction(carton)+'">'+displayBox(remaining,carton.stage)+'</button>' : n ? '<button type="button" aria-label="Open a sealed pack" data-stack-open>'+
      types.map((id,i)=>{
        const depth=types.length-i-1,fan=depth/Math.max(4,types.length-1);
        return '<span class="uv-loose-pack" data-pack="'+id+'" style="--fan:'+fan+';--depth:'+depth+'">'+wrapArt(false)+'</span>';
      }).join("")+
      '</button>' : '<span class="uv-pack-space">'+insignia+'</span>';
    for(const node of pile.querySelectorAll(".uv-loose-pack")){
      tablePrint(node,packs.find(p=>p.id===node.dataset.pack));
    }
    // Leave the carton’s centring and perspective intact while it lands.
    if (n>previous && !reduced()) pile.lastElementChild?.lastElementChild?.animate([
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
    find("boxfinish").textContent=row?finishes[row.rank].name+(qty>1?" ×"+qty:""):!binder.prints.size?"Open a pack to fill your stash.":"All cards are in the binder.";
    find("priorcard").disabled=find("boxnext").disabled=loose.length<2;
    applyPrints(deck);
    if (shift && row && !reduced()) deck.querySelector(".uv-draw").animate([
      {transform:"translate("+shift*12+"%,15%) rotate("+shift*6+"deg)",opacity:.5},
      {transform:"translateY(-4%)",opacity:1,offset:.74},{transform:"none"}
    ],{duration:275,easing:"ease-out"});
  }
  function changeTray(to) {
    if (turn || dragging) return;
    hideHint();
    tray=to;
    paintTray();
  }
  function showSupplies() {
    const inBox=tray==="box",stash=inDrawer(),index=tray==="index";
    find("stash").classList.toggle("uv-checklist",index);
    find("drawertitle").textContent=index?"Collection":"Card stash";
    find("stashclose").setAttribute("aria-label",index?"Close collection":"Close stash");
    find("checktabs").hidden=find("type").hidden=find("stashgroup").hidden=!index;
    find("index").setAttribute("aria-expanded",String(index));
    const rewards=tray==="rewards";
    find("main").classList.toggle("uv-stash-open",stash || rewards);
    find("stash").hidden=!stash;
    find("deck").setAttribute("aria-expanded",String(tray==="cards"));
    find("stashopen").setAttribute("aria-expanded",String(tray==="cards"));
    find("album").setAttribute("aria-pressed",String(!rewards));
    find("rewards").setAttribute("aria-expanded",String(rewards));
    find("rewards").setAttribute("aria-pressed",String(rewards));
    find("rewardpanel").hidden=!rewards;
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
    else if(find("owned").childElementCount){
      press?.clear(find("owned"));
      find("owned").replaceChildren();
    }
    paintRewards();
  }
  function slideCard(source,dest,reverse=false) {
    if (reduced() || !dest || !source?.width) return;
    const target=dest.getBoundingClientRect();
    const dx=source.left+source.width/2-target.left-target.width/2;
    const dy=source.top+source.height/2-target.top-target.height/2;
    const angle=dx>0?9:-9;
    if (Math.hypot(dx,dy)<target.width*.8) {
      dest.animate([{transform:"translate("+dx+"px,"+(dy-7)+"px) rotate(-3deg)"},{transform:"none"}],
        {duration:210,easing:"ease-out"});
      return;
    }
    const frames=[
      {transform:"translate("+dx+"px,"+dy+"px) rotate("+angle+"deg) scale("+Math.min(1.2,source.width/target.width)+")",opacity:.72},
      {transform:"translate("+dx*.54+"px,"+(dy*.5-44)+"px) rotate("+(-angle*.8)+"deg) scale(1.07)",opacity:1,offset:.44},
      {transform:"translateY(-12%) rotate(1deg) scale(1.02)",offset:.81},
      {transform:"none"}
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
    } else if (tray==="box") slideCard(origin,find("deck").querySelector(".uv-card"),true);
  }
  function bindTable() {
    // The clear margins around the binder are also playmat.
    // A captured card drag can finish with a click targeted at the table.
    const main=find("main");
    const onMat=target=>target.matches("[data-v-main],[data-v-list],.uv-ledger");
    let matPress=null;
    main.addEventListener("pointerdown",e=>{
      matPress=tray==="cards" && e.isPrimary && e.button===0 && onMat(e.target)
        ? {x:e.clientX,y:e.clientY} : null;
    });
    main.addEventListener("pointercancel",()=>{matPress=null;});
    main.addEventListener("click",e=>{
      const start=matPress;
      matPress=null;
      if(start && tray==="cards" && onMat(e.target) &&
         Math.hypot(e.clientX-start.x,e.clientY-start.y)<6)closeStash();
    });
    find("packpile").onclick=e=>{
      const stack=e.target.closest("[data-stack-open]");
      if(stack)unseal(stack.dataset.stackOpen || undefined);
    };
    find("priorcard").onclick=()=>showBox(-1);
    find("boxnext").onclick=()=>showBox(1);
    find("stashopen").onclick=find("deck").onclick=()=>openStash();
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
  const spreadIndex=()=>Math.floor(pocket/PER_SPREAD);
  function stopTurn() {
    const id=pageGrip?.id;
    pageGrip=null;
    if(id!=null && find("list").hasPointerCapture(id))find("list").releasePointerCapture(id);
    if (!turn) return;
    cancelAnimationFrame(turn.frame);
    for(const track of turn.tracks||[])track.cancel();
    find("main").classList.remove("uv-turning");
    turn=null;
  }
  function beginTurn(n) {
    const current=spreadIndex();
    if (closedBook || turn || find("list").querySelector(".uv-lid") || !Number.isInteger(n) || n<0 || n>=find("spread").options.length || n===current) return false;
    if (reduced()) { pocket=n*PER_SPREAD;drawBinder();return false; }
    hideHint();
    const dir=n>current ? 1 : -1;
    const list=find("list"), book=list.querySelector(".uv-spread");
    const [left,right]=book.querySelectorAll(".uv-leaf");
    const front=dir>0?right:left;
    // Use the page plane, before the perspective transform of the table.
    const span=right.offsetLeft+right.offsetWidth-left.offsetLeft;
    const gap=(right.offsetLeft-left.offsetLeft-left.offsetWidth)/2,w=left.offsetWidth/2;
    const layer=document.createElement("div");
    layer.className="uv-flight";
    layer.inert=true;
    layer.style.cssText="left:"+left.offsetLeft+"px;top:"+left.offsetTop+"px;width:"+span+"px;height:"+left.offsetHeight+"px;perspective:"+span*3.7+"px";
    book.appendChild(layer);
    const base=n*PER_SPREAD;
    const buffer=document.createElement("template");
    buffer.innerHTML=leaf(base)+leaf(base+4);
    const [newLeft,newRight]=buffer.content.children;
    const reverse=dir>0?newLeft:newRight;
    const reveal=dir>0?newRight:newLeft;
    const old=dir>0?left:right;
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
    poseTurn(draw,0);
    return true;
  }
  function poseTurn(run,t) {
    run.t=t;
    if(run.cover){
      for(const track of run.tracks)track.currentTime=t*540;
      return;
    }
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
    run.reveal.style.setProperty("--cast",String(.82*(1-Math.min(t*1.65,1))));
    run.old.style.setProperty("--cast",String(.78*Math.max(0,1-(1-t)*1.65)));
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
      }else if(commit)pocket=run.target*PER_SPREAD;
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
    let suppress=false;
    // Only the hardware catches this moving reflection. Leave no idle animation.
    let metalFrame=0;
    list.addEventListener("pointermove",e=>{
      if(reduced() || metalFrame || e.pointerType==="touch")return;
      metalFrame=requestAnimationFrame(()=>{
        metalFrame=0;
        if(!list.isConnected)return;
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
      const folding=!!cover || (dir<0 && (target<0 || (x<.016 && !e.target.closest("[data-turn]"))));
      if(!folding && target>=find("spread").options.length)return;
      // Until the hand actually moves, keep the native button click (and
      // empty pocket selection) intact. Never commandeer a card drag.
      pageGrip={id:e.pointerId,x:e.clientX,y:e.clientY,dir,target,folding,
        travel:area.width*(cover ? .85 : folding ? .56 : .74),
        grabY:2*clamp01((e.clientY-area.top)/area.height)-1};
      e.target.setPointerCapture(e.pointerId);
    });
    list.addEventListener("pointermove",e=>{
      const g=pageGrip;
      if(!g || e.pointerId!==g.id)return;
      const dx=(g.x-e.clientX)*g.dir;
      if(!g.moved){
        if(Math.abs(dx)<6 || Math.abs(dx)<Math.abs(e.clientY-g.y)*.65)return;
        if(!e.buttons){pageGrip=null;return;}
        g.moved=suppress=true;
        list.focus({preventScroll:true});
        list.setPointerCapture(g.id);
        hideHint();
        if(!reduced()){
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
      const commit=e.type==="pointerup" && g.progress>=.4;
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
      const corner=e.target.closest("[data-turn]");
      if(corner && !turn){
        const target=spreadIndex()+Number(corner.dataset.turn);
        if(target<0)toggleBook();
        else goSpread(target);
      }
    },true);
    dialog.addEventListener("keydown",e=>{
      if(closedBook || find("main").hidden || shop || sleeveDrag || e.target.matches("input,select,textarea"))return;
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
      if(closedBook || binder.filtered || turn || dragging || !event.isPrimary || event.button!==0)return;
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
      if(g.card.querySelector(".uv-jacket"))reflectSleeve(g.card,event,g.bounds);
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
    window.addEventListener("blur",()=>{releaseGrip();if(tooltipTarget)hideHint();});
  }
  function createCollection() {
    loadCatalog();
    const types = [...new Set(catalogue.map(item=>item.type))].sort();
    dialog = document.createElement("section");
    dialog.id = "unique-vault";
    dialog.setAttribute("aria-labelledby","unique-vault-heading");
    dialog.innerHTML = `
      <svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute;pointer-events:none" xmlns="http://www.w3.org/2000/svg"><defs><filter id="uv-copper-black" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues="0.0196 0.0314 0.0706 0.1373 0.2196 0.3490 0.5059 0.6078 0.7294 0.8471 0.9059 0.9843 1.0000"/><feFuncG type="table" tableValues="0.0235 0.0314 0.0706 0.1098 0.1451 0.2078 0.2824 0.3451 0.4157 0.5098 0.6118 0.7608 0.9412"/><feFuncB type="table" tableValues="0.0275 0.0392 0.0784 0.1059 0.1216 0.1451 0.1882 0.2275 0.2667 0.3412 0.4314 0.5882 0.8196"/></feComponentTransfer></filter></defs></svg>
      <header class="uv-head">
        <div><div class="uv-label">Path of Exile 2</div><h2 id="unique-vault-heading">Card collection</h2></div>
        <div class="uv-tabs uv-modes" role="group" aria-label="Card view">
          <button type="button" data-v-rewards aria-controls="uv-rewards" aria-expanded="false" aria-pressed="false"><svg width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8h20v4H2zM4 12v9h16v-9M12 8v13M12 8C-1 7 8-4 12 8c4-12 13-1 0 0Z"/></svg>Rewards <b data-v-rewardcount hidden></b></button>
          <button type="button" data-v-shopopen aria-haspopup="dialog"><span>Shop</span> <b data-v-wallet></b></button>
          <button type="button" data-v-album aria-pressed="true">${bookIcon}Binder</button>
        </div>
        <button type="button" class="uv-latch" data-v-latch aria-controls="uv-book" aria-expanded="true">Close binder</button>
        <div class="uv-bookbar" data-v-booknav>
          <div class="uv-turnleaf">
            <button type="button" data-v-earlier aria-label="Previous binder pages">‹</button>
            <select data-v-spread aria-label="Binder pages"></select>
            <button type="button" data-v-later aria-label="Next binder pages">›</button>
          </div>
          <div class="uv-book-filters" role="group" aria-label="Binder filters">
            <select data-v-bookprice aria-label="Filter by market price" title="Market price in Divines">
              <option value="">All prices</option><option value="high">Highest first</option><option value="low">Lowest first</option>
              <option value="under">Under 1 Div</option><option value="1">1+ Div</option>
              <option value="5">5+ Div</option><option value="20">20+ Div</option><option value="unknown">Unpriced</option>
            </select>
            <select data-v-bookfinish aria-label="Filter by foil finish">
              <option value="">All finishes</option><option value="foil">Any foil</option>
              ${finishes.map(f=>'<option value="'+f.id+'">'+f.name+'</option>').join("")}
            </select>
            <button type="button" data-v-bookclear title="Clear filters and return to your page" hidden></button>
          </div>
        </div>
        <div class="uv-total"><b data-v-total></b><span data-v-foils></span><progress aria-label="Cards in binder" data-v-progress max="${catalogue.length}"></progress></div>
      </header>
      <div class="uv-main uv-album" data-v-main>
        <div class="uv-banner">
          <div class="uv-pack-icon" data-v-packpile></div>
          <div class="uv-pack-info"><strong data-v-boxes></strong>
            <p class="uv-hint" data-v-notice role="status"></p>
          </div>
          <div class="uv-timed" title="All time SSE runs in PoE 2 mode counts, including time in the tray. Each roll is independent.">
            <div><span class="uv-label">Next roll</span><b data-v-timer></b></div>
            <progress data-v-timerbar aria-label="Time toward next pack roll" max="${CARD_INTERVAL}"></progress>
            <span>${CARD_PACK_CHANCE*100}% pack chance every 10 min</span>
          </div>
          <div class="uv-actions">
            <button type="button" class="uv-button uv-open" data-v-open>Open pack</button>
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
          <section class="uv-welcome">
            <div><strong data-v-welcometitle role="status">Welcome code</strong><span>10 Standard · 1 Exalt · 1 Divine</span></div>
            <form data-v-welcome>
              <input data-v-welcomecode aria-label="Welcome code" aria-describedby="uv-welcome-note" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Enter code">
              <button class="uv-button uv-open" type="submit">Redeem</button>
              <span id="uv-welcome-note" data-v-welcomenote role="status"></span>
            </form>
            <button class="uv-button" type="button" data-v-welcomeback hidden>Back to table</button>
          </section>
          <div class="uv-runtime" data-v-runtime></div>
          <div class="uv-wardrobe" data-v-wardrobe></div>
          <p data-v-rewardnote role="status"></p>
        </aside>
        <div class="uv-list" id="uv-book" data-v-list aria-label="Unique items"></div>
        <div class="uv-stash-peek" data-v-peek aria-hidden="true" hidden></div>
        <aside class="uv-stash" id="uv-stash" aria-labelledby="uv-drawer-title" data-v-stash hidden>
          <div class="uv-stash-head">
            <h3 id="uv-drawer-title" data-v-drawertitle>Card stash</h3>
            <span data-v-stashcount></span>
            <button type="button" data-v-stashclose aria-label="Close stash">×</button>
          </div>
          <div class="uv-tabs uv-stash-tabs" data-v-checktabs role="group" aria-label="Binder collection" hidden>
            <button type="button" data-uv-filter="owned">In binder</button>
            <button type="button" data-uv-filter="missing">Missing</button>
            <button type="button" data-uv-filter="all">All</button>
          </div>
          <div class="uv-filter">
            <input type="search" data-v-search placeholder="Find a card…" aria-label="Find a card" autocomplete="off">
            <div class="uv-filing" data-v-filing role="group" aria-label="Organise matching cards across all stash pages">
              <button type="button" class="uv-button uv-count-action" data-file="place"
                title="Fill empty binder pockets with the best copy of each missing card across all matching pages.">
                ${bookIcon} Auto-place <b>0</b>
              </button>
              <button type="button" class="uv-button uv-count-action" data-file="upgrade"
                title="Replace matching Standards in the binder with your best foils. The Standards go back to the stash.">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 13l8-8 8 8M4 20l8-8 8 8"/></svg>
                Upgrade Standard <b>0</b>
              </button>
            </div>
            <select data-v-type aria-label="Item type" hidden><option value="">All types</option>${types.map(type=>`<option>${esc(type)}</option>`).join("")}</select>
            <select data-v-stashgroup aria-label="Binder finish" hidden>
              <option value="">All finishes</option>
              ${finishes.map(f=>`<option value="${f.id}">${f.name}</option>`).join("")}
              <option value="foil">All foils</option>
            </select>
          </div>
          <div class="uv-stash-grid uv-binder" data-v-owned aria-label="Card stacks"></div>
          <div class="uv-stash-nav">
            <div class="uv-pages"><button type="button" data-v-prev aria-label="Previous page">‹</button><span data-v-range aria-live="polite"></span><button type="button" data-v-next aria-label="Next page">›</button></div>
          </div>
        </aside>
      </div>
      <section class="uv-rates" data-v-rates hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-return>‹ Card shop</button>
          <h3>Drop rates</h3>
        </div>
        <div class="uv-rate-table">
          <p data-v-basis></p>
          <table aria-label="SSE odds per item and per tier">
            <thead><tr><th>Tier</th><th>Price in div</th><th>Cards</th><th>Per item</th><th>Any in tier</th></tr></thead>
            <tbody data-v-bands></tbody>
          </table>
          <dl class="uv-rate-summary">
            <dt>Earn a pack</dt><dd>${CARD_PACK_CHANCE*100}% every 10 min in PoE 2 mode, including idle time</dd>
            <dt>Pack contents</dt><dd>Turn a pack over to see its final item odds.</dd>
            <dt>Trade 5 spares</dt><dd>1 item · ${TRADE_FOIL_CHANCE*100}% foil</dd>
          </dl>
          <details><summary>Voices · Special Holofoil only</summary>
            <p>1 in ${VOICES_ONE_IN.toLocaleString("en-US")} Special draws</p>
            <table><thead><tr><th>Pack</th><th>Approx. chance per pack</th></tr></thead>
            <tbody data-v-voicesodds></tbody></table>
          </details>
          <details><summary>Currency cards · 1 per pack</summary>
            <table><thead><tr><th>Card</th><th>Sell for</th><th>Per pack</th></tr></thead>
            <tbody data-v-currencyodds></tbody></table>
          </details>
        </div>
      </section>
      <section class="uv-trade" data-v-trade aria-label="Trade duplicates" hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-exit>‹ Card shop</button>
          <h3>Trade duplicates</h3>
          <span data-v-available></span>
        </div>
        <div class="uv-counter">
          <div class="uv-stock">
            <div class="uv-pickers">
              <input type="search" placeholder="Search spares" aria-label="Search spare cards" data-v-lookup autocomplete="off">
              <select data-v-sort aria-label="Filter spares by finish">
                <option value="">All finishes</option>
                ${finishes.map((f,i)=>`<option value="${i}">${f.name}</option>`).join("")}
              </select>
            </div>
            <div class="uv-spares" data-v-spares></div>
            <p class="uv-empty" data-v-empty hidden></p>
          </div>
          <div class="uv-order">
            <div class="uv-receipt"><h3 data-v-selected aria-live="polite"></h3><button type="button" data-v-reset>Clear</button></div>
            <div class="uv-picks" data-v-picks></div>
            <div class="uv-payoff">
              <strong>One random unique</strong>
              <p>${(1-TRADE_FOIL_CHANCE)*100}% Standard <i>◆</i> ${TRADE_FOIL_CHANCE*100}% foil</p>
            </div>
            <p class="uv-warning" data-v-warning role="status"></p>
            <button type="button" class="uv-button uv-open" data-v-review>Review trade</button>
            <div class="uv-verify" data-v-verify hidden>
              <button type="button" class="uv-button uv-open" data-v-confirm>Confirm trade</button>
              <button type="button" class="uv-button" data-v-edit>Edit</button>
            </div>
          </div>
        </div>
      </section>
      <section class="uv-cinema uv-packs" data-v-pack aria-label="Card pack" hidden></section>
      <section class="uv-cinema" data-v-cinema aria-label="Card reveal" hidden></section>
      <section class="uv-inspect" data-v-inspect hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-back>‹  Collection</button>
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
            <button type="button" class="uv-back" data-v-all>Compare owned</button>
            <span data-v-finish aria-live="polite"></span>
          </div>
        </div>
        <div class="uv-compare" data-v-compare role="group" aria-label="Compare card finishes" hidden></div>
        <div class="uv-desk" id="uv-card-desk" data-v-desk role="tabpanel">
          <div class="uv-workpiece">
            <div class="uv-presentation">
              <div class="uv-halo" aria-hidden="true"></div>
              <button class="uv-stage" type="button" id="uv-stage" data-v-stage></button>
            </div>
            <div class="uv-controls" data-v-printactions>
              <div class="uv-card-value" data-v-printvalue aria-live="polite" hidden></div>
              <button type="button" class="uv-button" data-v-stats>Show stats</button>
              <button type="button" class="uv-button" data-v-sellprint hidden>Sell</button>
              <button type="button" class="uv-button" data-v-checkunid hidden>Check trade</button>
            </div>
          </div>
          <section class="uv-rack" data-v-rack aria-label="Card sleeves" hidden>
            <div class="uv-rack-head">
              <h3>Sleeves</h3>
              <small data-v-bare>Unsleeved</small>
              <button type="button" data-v-takeoff aria-controls="uv-stage" hidden></button>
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
      <dialog class="uv-shop" data-v-shop aria-labelledby="uv-shop-heading">
        <header>
          <div><div class="uv-label">SSE · Card collection</div><h3 id="uv-shop-heading">Card shop</h3></div>
          <div class="uv-tabs" data-v-shopnav aria-label="Card shop">
            <button type="button" data-v-buymode>Packs</button>
            <button type="button" data-v-sellmode>Sell cards</button>
            <button type="button" data-v-swapmode>Exchange</button>
          </div>
          <div class="uv-bank" aria-label="SSE wallet" data-v-bank></div>
          <button type="button" class="uv-shopclose" data-v-shopclose aria-label="Close shop">×</button>
        </header>
        <div class="uv-shop-inner" data-v-shopinner>
          <div data-v-stock class="uv-shop-packs"></div>
          <section class="uv-product-view" data-v-product aria-label="Inspect pack" hidden></section>
          <div class="uv-shop-tools" data-v-shoptools>
            <button type="button" class="uv-button uv-count-action" data-v-exchange>
              <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="7" y="3" width="10" height="13" rx="1"/><path d="M5 5 1 6l3 12 8-1M9 10h6m-2-2 2 2-2 2"/></svg>
              Trade duplicates <b data-v-dupecount></b>
            </button>
            <button type="button" data-v-odds>Drop rates</button>
          </div>
          <div data-v-swap class="uv-currency-desk" hidden></div>
          <div class="uv-sell" data-v-sell hidden>
            <div class="uv-sale-filter">
              <input type="search" data-v-salequery placeholder="Find a card…" aria-label="Find a card to sell" autocomplete="off">
              <select data-v-salegroup aria-label="Cards to show">
                <option value="stash">Card stash</option><option value="all">All owned</option><option value="currency">Currency cards</option><option value="spare">Duplicates only</option><option value="binder">In binder</option>
                ${finishes.map((f,i)=>`<option value="${i}">${f.name}</option>`).join("")}
              </select>
              <button type="button" class="uv-button" data-v-spareonly title="Keep one of each finish. Replaces your current selection.">Select spares</button>
              <button type="button" class="uv-button" data-v-selectsale title="Select all copies in these results. Replaces your current selection.">Select all</button>
            </div>
            <div class="uv-sale-list" data-v-salelist></div>
            <div class="uv-sale-total"><button class="uv-back" type="button" data-v-clearsale>Clear</button>
              <span data-v-estimate aria-live="polite"></span>
              <button type="button" class="uv-button uv-open" data-v-checksale>Review sale</button>
            </div>
            <details class="uv-payout"><summary>How offers work</summary>
              <p>We use recent poe.ninja prices for your league and the Exalt exchange rate. Without a reliable quote, the shop shows a fixed estimate based on the item’s tier.</p>
            </details>
          </div>
          <div data-v-reviewshop class="uv-reviewshop" hidden></div>
        </div>
        <footer><div data-v-shopnote role="status"></div><small>Collection only · No in-game currency or trades</small></footer>
      </dialog>
      <div class="uv-tip" data-v-tip role="tooltip" id="uv-stats" hidden></div>`;
    wireBinder();
    wireShop();
    find("odds").onclick=()=>{closeShop();showRates(true);};
    find("return").onclick=()=>showRates(false);
    find("exchange").onclick=()=>{closeShop();openExchange();};
    find("exit").onclick=()=>{leaveExchange();openShop();find("exchange").focus({preventScroll:true});};
    find("lookup").oninput=find("sort").onchange=updateTrade;
    find("spares").onclick=event=>{
      const add=event.target.closest("[data-uv-add]");
      if(!add || add.disabled || exchange.review || exchange.picks.length>=TRADE_SIZE)return;
      const box=exchange.rows[add.dataset.uvAdd].copies.find(b=>!exchange.picks.includes(b));
      if(box)exchange.picks.push(box);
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
    find("review").onclick=()=>reviewTrade(true);
    find("edit").onclick=()=>reviewTrade(false);
    find("confirm").onclick=confirmTrade;
    find("open").onclick = () => unseal();
    find("back").onclick = leaveItem;
    find("all").onclick = ()=>compare(true);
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
    bindTurn(find("stage"),{back:()=>!!view?.back,flip:flipCard,tap:true,rotate:angle=>turnSleeve(find("stage"),angle)});
    bindTurn(find("compare"),{
      back:()=>!!view?.back,flip:flipCard,
      rotate:angle=>turnSleeve(find("compare"),angle),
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
    find("stats").onclick = () => {
      if (tooltipTarget) hideHint();
      else showHint(find("stage"));
    };
    find("prev").onclick=()=>{page--;paintOwned();};
    find("next").onclick=()=>{page++;paintOwned();};
    find("search").oninput=find("type").onchange=()=>{page=0;paintOwned();};
    dialog.addEventListener("click",event=>{
      if(event.target.closest("[data-v-resetstash]")){resetStash("all");paintOwned();return;}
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
      const sleeved=button || event.target.closest(".uv-draw,.uv-sleeve-sample");
      if(sleeved?.querySelector(".uv-jacket") && !sleeveDrag){
        reflectSleeve(sleeved,event);
        if(stashPreview)reflectSleeve(stashPreview,event,sleeved.getBoundingClientRect());
      }
      const target=view?.comparing ? find("compare") : button;
      const handled=target?.contains(event.target) && press?.aim(target,event);
      if(button) {
        if(!handled)tilt(button,event,stashPreview || button);
        if(!stashPreview)surface?.aim(button,event);
      }
    });
    dialog.addEventListener("pointerout",event=>{
      if (view?.comparing) {
        const grid=find("compare");
        if(grid.contains(event.target) && !grid.contains(event.relatedTarget))press?.release(grid);
      }
      const button = event.target.closest("[data-uv-id],[data-uv-compare]");
      const sleeved=button || event.target.closest(".uv-draw,.uv-sleeve-sample");
      if(sleeved && !sleeved.contains(event.relatedTarget))dimSleeve(sleeved);
      if (button && !button.contains(event.relatedTarget)) {
        if(!view?.comparing)press?.release(button);
        surface?.center();
        if (view?.comparing) surface?.clear();
        const print=button.querySelector(".uv-holder,.uv-card");
        if(print?.dataset.faction){
          // The binder stores its static palette alongside the tilt.
          for(const k of ["--px","--py","--rx","--ry"])print.style.removeProperty(k);
        }else print?.removeAttribute("style");
        if (!view && tooltipTarget===button) hideHint();
      }
    });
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
    dialog.addEventListener("error",event=>{
      const model = event.target.closest?.(".uv-model");
      if (model && event.target.tagName === "IMG") {
        const item=pool?.get(model.dataset.artId);
        if(item && !model.dataset.baseArt){
          const {base}=artFor(item);
          if(base && base!==event.target.getAttribute("src")){
            model.dataset.baseArt="true";
            event.target.src=base;
            const owner=model.closest("[data-v-stage],[data-v-list],[data-v-owned],[data-v-peek],[data-v-compare],[data-v-pack],[data-v-cinema]");
            if(owner && model.closest(".uv-card"))applyPrints(owner);
            return;
          }
        }
        event.target.remove();
        model.querySelector(".uv-unavailable").hidden = false;
      }
    }, true);
    function dismissLayer(event) {
      if (shop) { event.preventDefault(); backShop(); }
      else if(sleeveDrag){event.preventDefault();releaseSleeve();}
      else if (opening) { event.preventDefault(); endOpening(); }
      else if (!find("rates").hidden) { event.preventDefault(); showRates(false); }
      else if (exchange) { event.preventDefault(); exchange.review ? reviewTrade(false) : find("exit").click(); }
      else if (view?.comparing) { event.preventDefault(); compare(false); }
      else if (view) { event.preventDefault(); leaveItem(); }
      else if (packRun) {
        event.preventDefault();
        if(packRun.cards && packRun.phase!=="summary")packSummary(packRun);
        else endPack();
      }
      else if (dragging) { event.preventDefault(); releaseGrip(); }
      else if (turn || pageGrip) { event.preventDefault(); drawBinder(); }
      else if (tray==="rewards") { event.preventDefault(); closeRewards(); }
      else if (inDrawer()) { event.preventDefault(); closeStash(); }
      else if (closedBook) { event.preventDefault(); toggleBook(); }
      else if (tooltipTarget) { event.preventDefault(); hideHint(); }
    }
    dialog.addEventListener("keydown",event=>{
      if(event.key!=="Escape" || event.isComposing)return;
      if(event.repeat)event.preventDefault();
      else dismissLayer(event);
    });
    dialog.addEventListener("scroll",hideHint,true);
    window.addEventListener("resize",()=>{
      if (!dialog?.isConnected) return;
      releaseSleeve();
      hideHint();
      for (const img of dialog.querySelectorAll(".uv-model img")) {
        if (img.naturalWidth) nativeSize(img.parentElement,img);
      }
    });
  }

  function leaveCollection() {
    closeShop();
    releaseSleeve();
    stopTurn();
    releaseGrip();
    dialog.remove();
    hideHint();
    leaveExchange();
    if(!find("rates").hidden)showRates(false);
    leaveItem();
    endPack();
    surface?.destroy();
    surface=null;
    press?.dispose();
    press=undefined;
    wrapperImages=null;
    bitmaps.clear();
    sheets.clear();
    find("list").replaceChildren();
    find("owned").replaceChildren();
    find("deck").replaceChildren();
    loose=[];
    snapshot=binder=dragging=null;
    closedBook=false;tray="box";
    document.dispatchEvent(new Event("sse-vault-visibility"));
  }

  function browse() {
    hideHint();
    packPile();
    drawBinder();
  }

  function refresh(force=false) {
    if (!dialog?.isConnected) return;
    if (activeGame()!=="poe2" || ui.view!=="cards") return leaveCollection();
    const current=inventory(collectionReceipts());
    const changed=syncMarket();
    if(changed && !find("rates").hidden)tierOdds();
    paintPullPrices();
    if(view && !view.comparing && !opening)paintInspectPrice();
    if (!force && !changed && snapshot && sameFunds(current.funds,snapshot.funds) && current.sealed===snapshot.sealed && current.next===snapshot.next &&
        current.counts.size===snapshot.counts.size && current.foils===snapshot.foils && current.spares===snapshot.spares &&
        [...current.counts].every(([id,c])=>c.copies===snapshot.counts.get(id)?.copies && c.foil===snapshot.counts.get(id)?.foil && c.versions===snapshot.counts.get(id)?.versions)) return;
    snapshot=current;
    find("boxes").textContent = current.sealed + (current.sealed===1 ? " sealed pack" : " sealed packs");
    find("open").disabled=!current.sealed;
    find("open").textContent=current.queue.size>1?"Choose pack":current.queue.has(booster.id)?boxAction(current.queue.get(booster.id).carton):
      "Open "+(current.sealed && packFor(current.next)!==packs[0]?packFor(current.next).name:"pack");
    // Show buying power in the same unit as the packs. The wallet still
    // holds the original currencies until the user confirms a purchase.
    const rates=currencyRates(),base=BigInt(rates.divine||SCALE);
    let value=BigInt(current.funds.divine)*base;
    for(const u of units){
      if(u!=="divine" && rates.divine && rates[u])value+=BigInt(current.funds[u])*BigInt(rates[u]);
    }
    const buyingPower=Number(value/base)/SCALE;
    find("wallet").innerHTML=shortfall(current.funds)?"":money("divine",buyingPower,"balance");
    find("wallet").title="Spendable in Divines, rounded down · Wallet holds "+fundsText(current.funds);
    if(shop && !shop.confirm) paintShop();
    if(exchange)listSpares();
    browse();
    updateTime();
    if(opening)return;
    if (view?.comparing) compare(true);
    else if (view) setFinish(view.index);
  }
  async function open() {
    if (activeGame()!=="poe2" || dialog?.isConnected) return;
    await ensureStyles();
    if (activeGame()!=="poe2" || ui.view!=="cards" || dialog?.isConnected) return;
    if (!dialog) createCollection();
    document.getElementById("main").replaceChildren(dialog);
    document.dispatchEvent(new Event("sse-vault-visibility"));
    refresh(true);
    find(inDrawer()?"search":"album").focus({preventScroll:true});
  }
  window.SSEVault = { open, refresh, updateTime };
})();
