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
  let cards = true;
  let dialog, pool, filter = "loose", page = 0, snapshot;
  const find = name => dialog.querySelector("[data-v-" + name + "]");
  const insignia = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="50" cy="50" r="35"/><circle cx="50" cy="50" r="31" stroke-dasharray="1 3"/>
    <path d="M50 3l10 36 36 11-36 11-10 36-10-36L4 50l36-11zm0 12v70M15 50h70M24 24l52 52M24 76l52-52"/>
    <path d="M50 26l17 24-17 24-17-24z" fill="#1a100d" stroke-width="2"/>
    <path d="M50 36l9 14-9 14-9-14z" fill="#cc8247"/>
  </svg>`;

  // These are SSE collection rules. One weight per unique, independent of
  // finish. Price thresholds are in Divine Orbs, from T0 to T5.
  const bands = [20,5,1,.1,.03,0];
  const tierWeights = [1,3,7,14,24,40];
  const UNKNOWN_WEIGHT = 12, PRICE_LIFETIME = 2*60*60*1000;
  const TRADE_SIZE = 5, TRADE_FOIL_CHANCE = .05;
  const marketKey = value => String(value||"").trim().toLowerCase().replaceAll("’","'");
  const tierLabel = tier => Number.isInteger(tier) ? "T"+tier : "T?";
  const pct = (w,total) => (100*w/total).toFixed(3)+"%";
  const divLabel = value => Number(value.toPrecision(4))+" div";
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
  const numberText=n=>n.toLocaleString("en-US",{maximumFractionDigits:8});
  const amountText=(unit,value)=>numberText(value)+" "+currency(unit).short;
  const fundsText=(funds,separator=" + ")=>units.filter(u=>funds[u]).map(u=>amountText(u,funds[u]/SCALE)).join(separator) || "0 Ex";
  function parseAmount(input){
    const match=/^(\d+)(?:\.(\d{1,8}))?$/.exec(String(input).trim());
    if(!match)return 0;
    const amount=Number(match[1]+(match[2]||"").padEnd(8,"0"));
    return safeAmount(amount)?amount:0;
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

  // Always round credits down and costs up. BigInt is temporary and never
  // enters app state. Confirmations bind both rates and the original wallet.
  function convert(amount,from,to,up=false){
    if(![amount,from,to].every(safeAmount))return 0;
    const result=Number((BigInt(amount)*BigInt(from)+(up?BigInt(to)-1n:0n))/BigInt(to));
    return safeAmount(result)?result:0;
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
    if(!units.includes(from)||!units.includes(to)||from===to||debit>stock.funds[from])return;
    const rates=currencyRates();
    const credit=convert(debit,rates[from],rates[to]);
    if(!credit || !Number.isSafeInteger(stock.funds[to]+credit))return;
    return {from,to,debit,credit,give:rates[from],get:rates[to],funds:stock.funds};
  }
  function commitExchange(quote){
    if(!quote || activeGame()!=="poe2")return false;
    const {from,to,debit,credit}=quote;
    const live=exchangeQuote(from,to,debit,inventory(collectionReceipts()));
    if(!live || !sameFunds(quote.funds,live.funds) || quote.give!==live.give ||
       quote.get!==live.get || credit!==live.credit)return false;
    const history=state.poe2Cards?.exchanges;
    const receipt={from,to,debit,credit,at:Date.now()};
    return saveBinder({exchanges:[receipt,...(Array.isArray(history)?history:[])]});
  }

  const collectible=id=>pool.get(id) || currencies.get(id);
  const seriesSize=item=>item.bonus ? currencies.size : issueSize;
  let edition,issueSize,catalogue;
  function loadCatalog() {
    edition={...window.SSECardEdition};
    issueSize=Object.keys(edition).length;
    for(const item of currencies.values()){
      edition[item.id]={mark:item.mark,type:"Currency bonus",lore:"1 "+item.name,faction:"neutral"};
    }
    pool = new Map(window.SSEUniqueCatalog.map(item=>[item.id,item]));
    catalogue=[...pool.values(),...currencies.values()];
    syncMarket();
  }

  // Use the same PoE 2 unique tables SSE already downloads. Do not query trade
  // on a draw. Require the exact base and a supported variant, never a blend
  // of unrelated rolls or a lonely listing on another league.
  function priceTable(feed) {
    const offers = new Map();
    const tables=Object.entries(feed?.tables || {}).filter(([type,rows])=>type.startsWith("Unique") && Array.isArray(rows));
    // Old SSE caches only date the full table. Once dated rows arrive,
    // never renew a missing item's old price with the latest refresh time.
    const dated=tables.some(([,rows])=>rows.some(row=>row?.marketAt>0));
    const now=Date.now();
    let expires=Infinity;
    for(const [,rows] of tables){
      for(const row of rows){
        const observed=dated ? row?.marketAt : feed.fetchedAt;
        if(!(observed>0) || observed>now || now-observed>=PRICE_LIFETIME)continue;
        if(!row?.name || !row.baseType || row.lowConfidence || !(row.listings>=5) ||
           !Number.isFinite(row.divine) || row.divine<=0)continue;
        expires=Math.min(expires,observed+PRICE_LIFETIME);
        const key=[row.name,row.baseType,row.variant].map(marketKey).join("|");
        const prev=offers.get(key);
        if(!prev || row.listings>prev.listings)offers.set(key,row);
      }
    }
    const items=new Map();
    let total=0, priced=0, fallback=0;
    for(const item of pool.values()){
      const variant=item.name==="Voices" ? item.variant : "";
      const offer=offers.get([item.name,item.base,variant].map(marketKey).join("|"));
      const tier=offer ? bands.findIndex(min=>offer.divine>=min) : item.tier ?? null;
      if(offer)priced++;
      else if(tier!==null)fallback++;
      const weight=tierWeights[tier] ?? UNKNOWN_WEIGHT;
      total+=weight;
      items.set(item.id,{tier,weight,divine:offer?.divine});
    }
    return {items,total,priced,fallback,expires,exaltedPerDivine:feed?.exaltedPerDivine,league:feed?.league,at:feed?.fetchedAt,tables:feed?.tables};
  }
  function syncMarket() {
    // SSE refreshes hourly. Allow one missed refresh, then use the offline tiers.
    const feed=typeof prices!=="undefined" && activeGame()==="poe2" &&
      prices.league===leagueId() && prices.fetchedAt>0 && prices.fetchedAt<=Date.now() &&
      Date.now()-prices.fetchedAt<PRICE_LIFETIME ? prices : null;
    if(market && Date.now()<market.expires && market.tables===feed?.tables && market.at===feed?.fetchedAt && market.league===feed?.league &&
       market.exaltedPerDivine===feed?.exaltedPerDivine)return false;
    market=priceTable(feed);
    return true;
  }
  function marketLabel(divine,rate){
    return divine>=1 || !(rate>0) ? divLabel(divine) : ex(Number((divine*rate).toPrecision(4)));
  }
  function dropInfo(item) {
    if(item.bonus)return chanceText(currencyOdds()[item.art])+" per pack";
    const now=market.items.get(item.id);
    return (now.divine ? marketLabel(now.divine,market.exaltedPerDivine)+" market · " : "")+pct(now.weight,market.total)+" per SSE draw";
  }
  function tierOdds() {
    const counts=Array(bands.length+1).fill(0);
    for(const item of market.items.values())counts[item.tier??bands.length]++;
    find("basis").textContent=market.priced ?
      market.league+" · "+market.priced+" market prices · Updated "+new Date(market.at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) :
      "Offline tiers · No recent league prices available";
    const odds=currencyOdds();
    find("currencyodds").innerHTML=units.map(u=>`<tr><td>${currency(u).name}</td><td>${money(u,1)}</td><td>${chanceText(odds[u])}</td></tr>`).join("");
    find("bands").innerHTML=counts.map((count,i)=>{
      const unknown=i===bands.length,weight=tierWeights[i]??UNKNOWN_WEIGHT;
      const range=unknown?"No tier":i===0?"≥ "+bands[i]:i===bands.length-1?"< "+bands[i-1]:bands[i]+" to < "+bands[i-1];
      return `<tr><th scope="row">${tierLabel(unknown?null:i)}</th><td>${range}</td><td>${count}</td>
        <td>${count?pct(weight,market.total):"—"}</td><td>${pct(weight*count,market.total)}</td></tr>`;
    }).join("");
    find("fallback").textContent=market.fallback+" cards use their PoE Ladder tier. "+counts[bands.length]+" have no reliable price or published tier and use a fixed weight.";
  }
  function showRates(show) {
    if(show)tierOdds();
    hideHint();
    find("main").hidden=show;
    find("rates").hidden=!show;
    if(dialog.isConnected)find(show?"return":"odds").focus({preventScroll:true});
  }

  // SSE-only cards and currencies. The first nine items are always Standard.
  // Percentages below are mutually exclusive rolls for the final card.
  const packs=[
    {id:"standard",name:"Standard",divines:0.90,holo:9.9,special:.1},
    {id:"celestial",name:"Celestial",divines:1.85,holo:38,special:2},
    {id:"eclipse",name:"Eclipse",divines:3.70,holo:95,special:5}
  ];
  const packPrice=p=>money("divine",p.divines,2);
  const packFor=box=>packs.find(p=>p.id===box?.purchase?.type) || packs[0];
  const chances=p=>[100-(p.holo+p.special),p.holo,p.special];
  const oddsLabel=p=>p.holo+p.special===100?"Guaranteed foil":(p.holo+p.special)+"% foil";
  const ex=n=>amountText("exalted",n);
  const finishBonus=[1,2,5];
  const fallbackOffers=[110,55,18,5,3,1];
  function offerFor(item,rank) {
    if(item.bonus)return {amount:1,unit:item.art,source:"Currency card",priced:false};
    const data=market.items.get(item.id);
    const rate=market.exaltedPerDivine;
    const value=data.divine*rate;
    const priced=Number.isFinite(value) && value>0;
    // Full credit through 10 ex. The reduced share above that and a cap
    // keep one exceptional listing from funding unlimited packs.
    const base=priced ? Math.min(500,Math.max(1,Math.round(Math.min(value,9+value*.1)))) :
      fallbackOffers[data.tier] ?? 2;
    const source=data.divine ? marketLabel(data.divine,rate)+" market"+(priced?"":" · estimated offer") :
      data.tier==null ? "Unpriced estimate" : "Tier estimate";
    return {amount:base*finishBonus[rank],unit:"exalted",source,priced};
  }

  // Quotes bind to individual receipts, prices, and the last-copy warning.
  // No mutation until the confirmation has been checked against current data.
  function quoteSale(cart,stock) {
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
      const final=n===copies.length;
      if (final) last++;
      const slot=book.positions.get(key);
      const sleeve=final ? sleeveFor(key).id : null;
      quantity+=n;
      credits[unit]+=amount*n*SCALE;
      lines.push({key,item,rank,n,amount,unit,source,priced,slot,sleeve,final,copies:copies.slice(-n)});
    }
    if (lines.length && units.every(u=>Number.isSafeInteger(stock.funds[u]+credits[u])))
      return {lines,quantity,last,credits,funds:stock.funds,total:credits.exalted/SCALE};
  }
  function sellCards(quote) {
    if (activeGame()!=="poe2" || !quote?.lines?.length) return false;
    syncMarket();
    const stock=inventory(collectionReceipts());
    const cart=new Map(quote.lines.map(line=>[line.key,line.n]));
    const live=quoteSale(cart,stock);
    if (!live || live.lines.length!==quote.lines.length || !sameFunds(live.funds,quote.funds) ||
        !sameFunds(live.credits,quote.credits) || live.last!==quote.last) return false;
    for (const [i,line] of live.lines.entries()) {
      const before=quote.lines[i];
      if (line.amount!==before.amount || line.final!==before.final || line.slot!==before.slot ||
          line.sleeve!==before.sleeve || line.source!==before.source ||
          line.copies.some((card,j)=>card!==before.copies[j] || card.sale)) return false;
    }
    const slots={...state.poe2Cards?.slots}, sleeves={...state.poe2Cards?.sleeves};
    const at=Date.now();
    for (const line of live.lines) {
      if (line.final) {
        for(const [slot,key] of Object.entries(slots))if(key===line.key)delete slots[slot];
        delete sleeves[line.key];
      }
      for(const card of line.copies)card.sale=line.item.bonus ? {unit:line.unit,amount:1,at} : {exalts:line.amount,at};
    }
    try { saveBinder({slots,sleeves}); }
    catch (e) {
      for(const line of live.lines)for(const card of line.copies)delete card.sale;
      throw e;
    }
    return true;
  }
  function buyPack(id,payment) {
    if(activeGame()!=="poe2" || payment?.id!==id || payment.needed!==0)return false;
    const product=packs.find(p=>p.id===id);
    const stock=inventory(collectionReceipts());
    const live=paymentFor(product,stock);
    if(!live || live.needed || live.cost!==payment.cost || live.change!==payment.change ||
       !sameFunds(live.funds,payment.funds) || !sameFunds(live.debits,payment.debits) ||
       !sameFunds(live.usedRates,payment.usedRates))return false;
    const seed=crypto.getRandomValues(new Uint32Array(1))[0];
    // One receipt and one save for the pack, payment and change. Never
    // reprice old packs if a rate changes or a purchase is opened later.
    const purchase={type:id,unit:"divine",cost:live.cost};
    if(live.debits.divine!==live.cost){
      purchase.debits=live.debits;
      purchase.change=live.change;
    }
    const row={at:Date.now(),uniqueBox:{seed,purchase}};
    return saveBinder({packs:[row,...timedCardPacks()]});
  }

  const validBox = box => box && Number.isInteger(box.seed) && box.seed>=0 && box.seed<4294967296;
  function inventory(logs) {
    const counts = new Map(), available = new Set(), trades = new Map();
    const queue=new Map();
    const funds=wallet();
    const exchanges=state.poe2Cards?.exchanges;
    if(Array.isArray(exchanges))for(const swap of exchanges){
      if(!swap || !units.includes(swap.from) || !units.includes(swap.to) || swap.from===swap.to ||
         !safeAmount(swap.debit) || !safeAmount(swap.credit))continue;
      funds[swap.from]-=swap.debit;
      funds[swap.to]+=swap.credit;
    }
    let sealed = 0, next, nextAt = Infinity, foils = 0, spares = 0;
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
      if (!box.item) {
        sealed++;
        // Boss receipts and timed receipts are separate newest-first queues.
        const at = Number.isFinite(row.at) ? row.at : 0;
        if (at <= nextAt) { next = box; nextAt = at; }
        const id=packFor(box).id;
        const entry=queue.get(id) || {count:0,at:Infinity};
        entry.count++;
        if(at<=entry.at){entry.next=box;entry.at=at;}
        queue.set(id,entry);
      } else {
        if (!pool.has(box.item))continue;
        available.add(box);
        if (Array.isArray(box.extraCards) && box.extraCards.length===PACK_SIZE-1){
          // A previously opened pack has no bonus. Never mint one on reload.
          const bonus=box.bonus;
          if(bonus && bonus.seed===box.seed && !bonus.foil && currencies.has(bonus.item))available.add(bonus);
          for(const card of box.extraCards)if(validBox(card) && pool.has(card.item))available.add(card);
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
      if (outputs.length!==1 || !validBox(result) || !pool.has(result.item) || available.has(result)) continue;
      for (const input of group) available.delete(input);
      available.add(result);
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
      const count = counts.get(box.item) || {copies:0, foil:0, best:0, versions:0, byFinish:[]};
      const rank = savedFinish(box);
      const copies = count.byFinish[rank] ??= [];
      if (copies.length && pool.has(box.item)) spares++;
      copies.push(box);
      count.best = Math.max(count.best,rank);
      count.versions |= 1 << rank;
      count.copies++;
      if (box.foil === true) {
        if (count.foil === 0) foils++;
        count.foil++;
      }
      counts.set(box.item, count);
    }
    return { counts, sealed, next, foils, spares, queue, funds, balance:funds.exalted/SCALE };
  }

  function mixSeed(seed) {
    let index = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    index = Math.imul(index ^ (index >>> 15), 0x846ca68b);
    return (index ^ (index >>> 16)) >>> 0;
  }
  function reward(seed, foilChance=FOIL_CHANCE) {
    const index=mixSeed(seed);
    syncMarket();
    let ticket = index / 4294967296 * market.total;
    const finish = foilChance ? rollFinish(seed * (FOIL_CHANCE/foilChance)).id : "standard";
    for (const item of pool.values()) {
      const drop=market.items.get(item.id);
      ticket -= drop.weight;
      if (ticket<0) return {item:item.id, foil:finish!=="standard", finish,
        draw:{...drop, total:market.total, league:market.league, at:market.at}};
    }
    throw new Error("Empty unique catalogue");
  }

  // No card moves until confirmation. Re-read the logs in case a kill was
  // removed or the collection changed while the selection was on screen.
  function tradeCopies(inputs) {
    if (activeGame()!=="poe2" || inputs.length!==TRADE_SIZE || new Set(inputs).size!==TRADE_SIZE) return;
    const {counts} = inventory(collectionReceipts());
    const spending=new Set(inputs);
    for(const box of inputs){
      if (!pool.has(box.item))return;
      const copies=counts.get(box.item)?.byFinish[savedFinish(box)];
      if(!copies?.includes(box) || !copies.some(copy=>!spending.has(copy)))return;
    }
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const result = {seed,...reward(seed,TRADE_FOIL_CHANCE)};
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
  function packCards(seed,product=packs[0]) {
    const cards=[];
    for(let i=1;i<PACK_SIZE;i++){
      const cardSeed=(seed+Math.imul(i,0x9e3779b9))>>>0;
      const {item}=reward(cardSeed,0);
      cards.push({seed:cardSeed,item,foil:false,finish:"standard"});
    }
    const last={seed,...reward(seed)};
    if (product!==packs[0]) {
      const ticket=seed/4294967296*100;
      last.finish=ticket<product.holo ? "holo" : ticket<product.holo+product.special ? "gold" : "standard";
      last.foil=last.finish!=="standard";
    }
    cards.push(last);
    return cards;
  }
  // Only a completed tear spends a pack. The last card keeps the original
  // receipt shape, so old single-card rewards and trades need no migration.
  function collectPack(sealed) {
    if(activeGame()!=="poe2" || !sealed || sealed.item)return;
    const product=packFor(sealed);
    if(inventory(collectionReceipts()).queue.get(product.id)?.next!==sealed)return;
    const log=collectionReceipts().find(row=>row?.uniqueBox===sealed);
    const cards=packCards(sealed.seed,product);
    const bonus=currencyCard(sealed.seed);
    log.uniqueBox={...sealed,...cards.at(-1),extraCards:cards.slice(0,-1),bonus};
    try { save(); }
    catch(error) { log.uniqueBox=sealed;throw error; }
    return [bonus,...cards];
  }
  let view = null, focusReturn, tooltipTarget, surface, hoverTimer;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let packRun=null;
  // Separate printed faces keep the logo readable when the wrapper turns.
  const wrapArt=back=>`<span class="uv-wrapper-art ${back?"uv-foil-back":"uv-foil-front"}" aria-hidden="true">
    <span class="uv-wrap-image"></span>
    <span class="uv-creases"></span>
    <span class="uv-crimp"></span>
  </span>`;
  const packFace=back=>`<span class="uv-wrap-side${back?" uv-wrap-reverse":""}" aria-hidden="true">
    ${wrapArt(back)}
    <span class="uv-rip-cap"><span class="uv-crimp"></span></span>
    <span class="uv-rip-glint"></span>
  </span>`;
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

  function unseal(id) {
    if(packRun || opening || exchange || view || !dialog?.isConnected || activeGame()!=="poe2")return;
    const stock=inventory(collectionReceipts());
    if (!id && stock.queue.size>1) return openShop();
    const sealed=id ? stock.queue.get(id)?.next : stock.next;
    const product=packFor(sealed);
    if(!sealed)return refresh();
    hideHint();surface?.clear();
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
        <span class="uv-label">${product.name} · ${oddsLabel(product)} · ${product.special}% Special</span>
        <button type="button" class="uv-back" data-v-flippack aria-pressed="false">Flip pack</button>
        <button type="button" class="uv-back" data-v-skipcards hidden>Reveal all ›</button>
      </div>
      <div class="uv-pack-body" data-v-packbody>
        <div class="uv-pack-follow" data-v-packfollow aria-live="polite"></div>
        <div class="uv-stackspace" data-v-stackspace>
          <div class="uv-ripper" data-v-ripper>
            <span class="uv-packet-stack" aria-hidden="true"></span>
            <span class="uv-wrap-turn">${packFace(false)}${packFace(true)}</span>
          </div>
        </div>
        <div class="uv-pack-instructions" data-v-instructions>
          <p role="status" data-v-ripnote>Drag across the top seam to open your pack.</p>
          <div class="uv-open-actions">
            <button type="button" class="uv-button uv-open" data-v-tear>Tear open</button>
          </div>
        </div>
      </div>`;
    find("packexit").onclick=endPack;
    find("skipcards").onclick=()=>packSummary(run);
    find("tear").onclick=()=>tearPack(run);
    find("tear").focus({preventScroll:true});
    const wrap=find("ripper");
    run.sleeve=fitWrapper(wrap,run);
    find("flippack").onclick=()=>{
      if(run.phase!=="sealed" || drag)return;
      const back=wrap.classList.toggle("show-back");
      run.sleeve.wake();
      find("flippack").setAttribute("aria-pressed",String(back));
      find("flippack").textContent=back?"Show front":"Flip pack";
    };
    let drag;
    wrap.onpointerdown=e=>{
      if(e.button!==0 || drag || run.phase!=="sealed")return;
      const rect=wrap.getBoundingClientRect();
      if(e.clientY>rect.top+rect.height*.33)return;
      wrap.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,w:rect.width,sign:e.clientX<rect.left+rect.width/2?1:-1};
      wrap.classList.toggle("from-right",drag.sign<0);
      wrap.classList.add("tearing");
    };
    wrap.onpointerleave=()=>{wrap.style.removeProperty("--reflection");run.sleeve.aim(0,0);};
    wrap.onpointermove=e=>{
      const rect=wrap.getBoundingClientRect();
      if(!reduced())wrap.style.setProperty("--reflection",(100*clamp01(1-(e.clientX-rect.left)/rect.width)).toFixed(1)+"%");
      if(drag?.id!==e.pointerId){
        if(!reduced() && e.pointerType!=="touch")run.sleeve.aim(2*(e.clientX-rect.left)/rect.width-1,2*(e.clientY-rect.top)/rect.height-1);
        return;
      }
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
    try { run.cards=collectPack(run.sealed); }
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
    find("flippack").hidden=true;
    find("skipcards").hidden=false;
    if(reduced())showPackCard(run,0);
    else {
      wrap.querySelector(".uv-packet-stack").innerHTML=cardBack();
      applyPrints(find("pack"));
      run.timer=setTimeout(()=>showPackCard(run,0),430);
    }
  }

  function showPackCard(run,index) {
    if(packRun!==run || run.phase==="summary")return;
    if(index>=run.cards.length)return packSummary(run);
    const scene=find("pack"),slot=find("stackspace"),c=run.cards[index];
    const last=index===run.cards.length-1,rank=savedFinish(c),item=collectible(c.item);
    run.index=index;run.phase="cards";
    scene.dataset.step="cards";
    find("packfollow").innerHTML=`<strong>${item.bonus?"Currency bonus":"Item "+index+" / "+PACK_SIZE}</strong>
      <span class="uv-pack-pips" aria-hidden="true">${run.cards.map((_,i)=>`<i class="${i<index?"past":i===index?"current":""}"></i>`).join("")}</span>`;
    const earlier=slot.querySelector(".uv-pull");
    if(earlier){
      earlier.disabled=true;
      earlier.setAttribute("aria-hidden","true");
      earlier.classList.add("departing");
      if(reduced())earlier.remove();
      else earlier.addEventListener("animationend",()=>earlier.remove(),{once:true});
    }else {run.sleeve.dispose();slot.replaceChildren();}
    const button=document.createElement("button");
    button.type="button";button.className="uv-pull";
    button.setAttribute("aria-label",item.name+" · "+finishes[rank].name+" · "+(last?"See all 11":"Next card"));
    button.dataset.print=finishes[rank].id;
    button.innerHTML=twoSides(item,rank);
    slot.classList.toggle("last-pull",last);
    slot.appendChild(button);
    applyPrints(scene);
    const info=find("instructions");
    info.hidden=false;
    info.innerHTML=`<p class="uv-pull-name" aria-live="polite">${esc(item.name)} <span>${item.bonus?"Sell for "+amountText(item.art,1):finishes[rank].name}</span></p>
      <button type="button" class="uv-button uv-open" data-v-nextcard>${last?"See all 11":"Next card  ›"}</button>`;
    const advance=()=>{
      if(run!==packRun || run.phase!=="cards" || run.index!==index)return;
      if(run.ready && performance.now()<run.ready)return;
      showPackCard(run,index+1);
    };
    run.ready=performance.now()+(reduced()?0:last?600:245);
    find("nextcard").onclick=button.onclick=advance;
    button.focus({preventScroll:true});
    let start;
    button.onpointerdown=e=>{start=e.clientX;button.setPointerCapture(e.pointerId);};
    button.onpointerup=e=>{if(Math.abs(e.clientX-start)>36)advance();};
    button.onpointermove=e=>{
      if(reduced() || e.pointerType==="touch")return;
      tilt(button,e);
      if(rank){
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
    const canvas=document.createElement("canvas");
    canvas.className="uv-pack-magic";
    slot.prepend(canvas);
    const paint=rank?drawMagic(canvas,rank,item):null,start=performance.now();
    const flipAt=run.index===run.cards.length-1 ? .34 : .18;
    function light(now){
      if(run!==packRun || run.phase!=="cards" || !canvas.isConnected)return;
      const t=(now-start)*.001;
      if(t>2.55 || (!rank && t>=flipAt)){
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
      if(t>=flipAt)paint?.(t+1.43,w,h,h/1000,0,0);
      if(t<1.5)press?.draw(find("pack"),Math.sin(t*4)*.65,-.31*Math.cos(t*4),t<flipAt);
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
    const pulls=run.cards.map((c,i)=>{
      const item=collectible(c.item),rank=savedFinish(c);
      return `<button type="button" class="uv-pack-pick" data-pick="${i}" data-print="${finishes[rank].id}"
        aria-label="${esc(item.name)} · ${finishes[rank].name} · Inspect">
        <span class="uv-pack-thumb">${card(item,rank)}</span>
        <span class="uv-pack-stamp">${item.bonus?"Bonus · "+amountText(item.art,1):rank?finishes[rank].name:run.fresh[i]?"New":"Duplicate"}</span>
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
    applyPrints(scene);
    find("done").onclick=endPack;
    if(find("more"))find("more").onclick=()=>{endPack();unseal();};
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
    for(const side of [1,-1])for(const cap of [1,0]){
      const n=cap?strip:rows,first=vertices.length/10;
      for(let j=0;j<=n;j++)for(let i=0;i<=cols;i++){
        const u=i/cols,t=j/n,x=u-.5;
        const tear=.078+.0023*Math.sin(137*u)+.0016*Math.sin(271*u+.7);
        const v=cap ? t*tear : tear+t*(1-tear);
        const end=Math.min(v,1-v),edge=.5-Math.abs(x);
        const crimp=smooth(.048,.155,end);
        const rim=smooth(0,.052,edge);
        const curve=Math.sqrt(Math.max(0,1-Math.pow(1-Math.min(1,edge/.048),2)));
        const puff=crimp*curve;
        // The card faces hold the film taut. Keep a shallow gather at each corner.
        const corner=(1-smooth(.08,.185,end))*(1-smooth(.025,.19,edge));
        const wrinkle=.00165*Math.sin(68*edge-56*end+side*.4)*corner;
        const film=.035+.003*(1-4*x*x)+.0008*Math.sin(x*7+v*3);
        const z=side*(puff*(film+wrinkle)+.0014*rim*(1-crimp));
        const width=1-.043*crimp;
        const serration=.0035*((i%2)-.5)*(1-smooth(0,.007,end));
        vertices.push(x*width,(.5-v)*1.62+serration,z,u,v,side,cap,0,0,0);
        if(i&&j){
          const a=first+(j-1)*(cols+1)+i-1,b=a+cols+1;
          triangles.push(a,b,a+1,a+1,b,b+1);
        }
      }
      // Average the neighbour tangents once, rather than per animation frame.
      for(let j=0;j<=n;j++)for(let i=0;i<=cols;i++){
        const k=10*(first+j*(cols+1)+i),line=10*(cols+1);
        const l=i===0?k:k-10,r=i===cols?k:k+10,top=j===0?k:k-line,bot=j===n?k:k+line;
        const dx=(vertices[r+2]-vertices[l+2])/(vertices[r]-vertices[l]);
        const dy=(vertices[top+2]-vertices[bot+2])/(vertices[top+1]-vertices[bot+1]);
        vertices[k+7]=-dx*side;vertices[k+8]=-dy*side;vertices[k+9]=side;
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

  // One transparent foil plate for each premium wrapper. The table and
  // software fallback share the same artwork as the deforming WebGL mesh.
  const wrapperPlates=new Map();
  function foilPlate(product) {
    const sun=product.id==="eclipse";
    const [shade,mid,glint,flame]=sun?["#571604","#ff9a2c","#fff2b0","#f22404"]:
      ["#291668","#6bc9ff","#fafaff","#9848ff"];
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
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1462" viewBox="0 0 600 975">
      <defs>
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
      <rect width="600" height="975" fill="url(#ink)"/>
      <g mask="url(#behind)"><g transform="translate(274 242)">
        <circle r="171" fill="url(#fire)"/>${rays}${motif}
      </g></g>
      ${sparks}${corners}
      <path d="M28 248V726M572 248V726M34 301V675M566 301V675" fill="none" stroke="url(#alloy)" stroke-width="2"/>
      <path d="M26 433L42 487L26 541L18 487ZM574 433L558 487L574 541L582 487Z" fill="url(#alloy)"/>
      <path d="M72 869L137 842H463L528 869L463 896H137Z" fill="#080510" fill-opacity=".88" stroke="url(#alloy)" stroke-width="3"/>
      <path d="M98 869H159M441 869H502" stroke="${mid}" stroke-width="2"/>
      <text x="304" y="879" text-anchor="middle" letter-spacing="6" font-family="Georgia,serif" font-weight="bold" font-size="30" fill="${glint}">${product.name.toUpperCase()}</text>
    </svg>`;
    return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  }
  function preparePlates() {
    for (const product of packs.slice(1)) {
      const src=foilPlate(product);
      wrapperPlates.set(product.id,src);
      dialog.style.setProperty("--plate-"+product.id,'url("'+src+'")');
    }
  }
  async function wrapperPrints(wrap,product) {
    const prints=await loadWrapperImages(wrap);
    if (product===packs[0])return prints;
    const extra=new Image();
    extra.src=wrapperPlates.get(product.id);
    await extra.decode();
    return [...prints,extra];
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
uniform sampler2D frontPrint,backPrint,foilPrint;
uniform int grade;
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
  float fold=corner*sin(68.*edge-56.*end+.4*face);
  float bevel=gleam(edge-.018,.008);
  N.x+=face*(.008*sin(9.*x+3.*y)+.022*seal*sin(41.*x+3.*y)+.014*ridge*sin(28.*y)+
       .068*fold+band*(.43*wave+.11*sin(angle*2.))+.043*frame);
  N.y+=.008*cos(x*6.+y*8.)-.047*fold+.009*seal*cos(82.*y);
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
  vec2 u2=vec2(.5+(x-.5)/1.49,.5+(y-.5)*1.94);
  vec3 ink=face>0.?texture(frontPrint,u1).rgb:texture(backPrint,u2).rgb;
  if(face<0.)ink+=vec3(.036,.028,.028)+.033*vec3(.5,.23,.13)*gleam(y-.5,.28);
  vec3 tint=grade==1?vec3(.42,.76,1.):vec3(1.,.49,.095);
  float prism=sin(15.*(y+.59*x)+5.*key+R.y);
  vec3 spectrum=.58+.42*cos(vec3(.2,2.4,4.6)+7.*key+5.*y+prism);
  if(grade>0 && face>0.){
    vec4 plate=texture(foilPrint,st);
    float grey=dot(ink,vec3(.27,.61,.12));
    vec3 dyed=grade==1?vec3(.48,.32,.94):vec3(1.04,.306,.116);
    ink=mix(ink,grey*dyed,.57);
    ink=mix(ink,plate.rgb,plate.a);
    vec3 film=grade==1?spectrum:mix(tint,vec3(1.,.91,.44),.5+.5*prism);
    ink+=film*(.08+.31*plate.a)*gleam(key-.47*y+.19,.165);
    flash+=film*(.075+.045*prism)*(.36+.64*plate.a);
  }
  ink*=1.-.38*seal-.23*ridge;
  vec3 plastic=ink*(.73+.34*lambert)+flash*(.69+.22*seal+.44*ridge)+.013*grain;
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
    gold=mix(.105*tint,grade==1?vec3(.87,.86,1.):vec3(1.,.79,.29),clamp(pressed,0.,1.))+
      flash+.105*grain+.14*(grade==1?spectrum:tint);
    plastic+=tint*(.15*ridge+.66*gleam(end-.066,.0017)+.13*frame);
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
    images.forEach((img,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(loc(["frontPrint","backPrint","foilPrint"][i]),i);
    });
    const turn=loc("turn"),tear=loc("tear");
    return (a,b,lift,side,release)=>{
      const d=Math.min(2,(devicePixelRatio||1)*1.45);
      const w=Math.max(1,Math.round(canvas.clientWidth*d)),h=Math.max(1,Math.round(canvas.clientHeight*d));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(turn,a,b);gl.uniform3f(tear,lift,side,release);
      gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
    };
  }


  function fitWrapper(wrap,run) {
    let frame=0,previous=0,draw=null,observer=null,exited=false;
    let x=0,y=0,a=-.17,b=.054,progress=0,amount=0,side=1,exitAt=null;
    const canvas=document.createElement("canvas");
    canvas.className="uv-sleeve";canvas.setAttribute("aria-hidden","true");
    const wake=()=>{if(draw && !frame && !exited)frame=requestAnimationFrame(move);};
    function move(now){
      frame=0;
      if(exited || !wrap.isConnected)return;
      const instant=reduced(),dt=Math.min(.075,(now-previous)/1000);
      const mix=instant ? 1 : 1-Math.exp(-14*dt);
      previous=now;
      const rear=wrap.classList.contains("show-back");
      const target=(rear?Math.PI:0)+(instant?0:-.17+.48*x),pitch=instant?0:.054-.226*y;
      a+=(target-a)*mix;b+=(pitch-b)*mix;
      progress+=(amount-progress)*(instant?1:1-Math.exp(-32*dt));
      const exit=exitAt===null?0:clamp01((now-exitAt)/420);
      draw(a,b,progress,side,exit);
      wrap.classList.add("has-sleeve");
      if(Math.abs(a-target)+Math.abs(b-pitch)+Math.abs(progress-amount)>.0004 || (exitAt!==null && exit<1))wake();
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
    wrapperPrints(wrap,run.product).then(images=>{
      if(exited || !wrap.isConnected || run.phase!=="sealed")return;
      wrap.appendChild(canvas);
      draw=foilSleeve(canvas,images,run.product);
      if(!draw)return dispose();
      observer=new ResizeObserver(wake);observer.observe(wrap);wake();
    }).catch(dispose);
    return {wake,dispose,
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
    const src=valid(poe2ItemArt(item.name,item.id)) || (alias && valid(poe2ItemArt(alias))) || valid(lookupIcon(item.name));
    const base=item.id==="Mastered_Domain" ? valid(poe2ItemArt(item.base)) : "";
    return {src:src||base,base};
  }
  // Keep item pixels at or below source size in both the image and lit canvas.
  // The frame and foil scale independently of the inventory sprite.
  function nativeSize(model,img) {
    const density = Math.max(1,window.devicePixelRatio || 1);
    model.style.setProperty("--native-w",img.naturalWidth/density+"px");
    model.style.setProperty("--native-h",img.naturalHeight/density+"px");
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
    return [d.type,standards[d.faction],d.lore,"SSE "+d.mark+" of "+seriesSize(item)].filter(Boolean).join(" · ");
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
    const base=d.lore ? d.type : d.category || item.type;
    const faction=title?'<span class="uv-ensign"></span><span>'+esc(title)+'</span>':'<span>'+esc(item.bonus?'Currency':finishes[index].name)+'</span>';
    const model=artFor(item),alt=model.base && model.src===model.base;
    return '<span class="uv-imprint" data-collector="'+d.mark+'" style="--script-size:'+fs+'cqw">' +
      '<span class="uv-type-line">'+esc(base)+(alt?' · Base art':'')+'</span>'+
      '<span class="uv-flavour">'+area+'</span>'+
      '<span class="uv-credit"><span class="uv-affiliation">'+faction+'</span>'+
      '<span class="uv-number"><span>SSE</span><b>'+d.mark+'</b><i>/</i>'+seriesSize(item)+'</span></span></span>';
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
  function cardBack() {
    return '<span class="uv-verso" data-print="mirror" aria-hidden="true">'+
      '<span class="uv-ground"><canvas class="uv-seal"></canvas><span class="uv-logo-ink"></span></span>'+
      '<span class="uv-cover"></span><span class="uv-crown uv-lip"></span><span class="uv-crown uv-lip uv-heel"></span></span>';
  }
  function twoSides(item,index) {
    return '<span class="uv-holder" data-print="'+finishes[index].id+'" aria-hidden="true">'+
      '<span class="uv-turn">'+card(item,index,true)+cardBack()+'</span></span>';
  }

  function tilt(button,event) {
    const print=button.querySelector(".uv-holder,.uv-card");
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
    orbSheet.insertRule('#unique-vault [data-orb="'+item.art+'"]{--uv-orb:url("'+src+'")}');
    orbIcons.add(item.art);
  }
  function money(unit,value,places){
    if(!orbIcons.has(unit))currencyArt(currency(unit));
    const label=places===undefined?amountText(unit,value):value.toFixed(places)+" "+currency(unit).short;
    return '<span class="uv-money" data-orb="'+unit+'">'+esc(label)+'</span>';
  }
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
          if(src)img.src=src;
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
    return item.name + " · " + item.base + (item.name === "Voices" ? " · " + item.variant : "");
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
        <div class="uv-type">${esc(type)}${item.name==="Voices" ? " · "+esc(item.variant) : ""}</div>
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
    if (!view) surface?.clear();
  }
  function showHint(button) {
    if (!button || tooltipTarget === button) return;
    const item = collectible(button.dataset.uvId);
    if (!item) return;
    hideHint();
    const tip = find("tip");
    tooltipTarget = button;
    button.setAttribute("aria-describedby",tip.id);
    tip.innerHTML = hint(item);
    tip.hidden = false;
    tip.classList.toggle("uv-foil", view ? view.foil : !!snapshot.counts.get(item.id)?.foil);
    const r = button.getBoundingClientRect();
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
    if (!model?.querySelector("img")) { surface?.clear(); return; }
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
  function itemScale(img,w,h){
    return Math.min(w/img.naturalWidth,h/img.naturalHeight,1/Math.max(1,devicePixelRatio||1));
  }
  const itemMesh=`
    const float zoom=${projectionScale};
    vec2 idleAngles(float t){return vec2(.065*sin(t*.84),.038*sin(t*.73));}
    vec4 projectItem(vec3 p){return vec4(p.xy*zoom,-p.z*.55,1.-p.z*.11);}
    vec2 gridPoint(int n){
      const ivec2 corners[6]=ivec2[6](ivec2(0,0),ivec2(1,0),ivec2(1,1),ivec2(1,1),ivec2(0,1),ivec2(0,0));
      int cell=gl_VertexID/6;
      return vec2(ivec2(cell%n,cell/n)+corners[gl_VertexID%6]);
    }
    vec3 turnItem(vec2 st,vec2 xy,vec2 look,vec2 drift,float scale){
      vec4 fine=textureLod(art,st,1.35),wide=textureLod(art,st,3.1);
      float height=.044*wide.a+.036*dot(fine.rgb,vec3(.3,.55,.15))+.035*dot(wide.rgb,vec3(.3,.55,.15));
      float a=look.x*.27+drift.x, b=look.y*.19+drift.y;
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
      uniform float age;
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
        // Project in the same local coordinates as Standard. Only the print
        // uses top-down UVs, so mirror its vertical idle angle.
        vec2 box=artBox.zw*vec2(1.,1.5);
        vec2 drift=idleAngles(age)*vec2(1.,-1.)*gesture.z;
        float depth=(1.-max(outer.x,outer.y))*gesture.z;
        surfacePos=turnItem(st,xy/(box*zoom),gesture.xy,drift,depth);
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
    vec3 light=normalize(vec3(gesture.xy+vec2(-.28,-.54),1.25));
    float diffuse=sat(dot(n,light));
    float gleam3D=pow(sat(dot(n,normalize(light+vec3(0.,0.,1.)))),32.);
    metal*=1.+gesture.z*(.235*diffuse-.194);
    metal+=ivory*(.07*gleam3D*gesture.z);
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
    const un={time:loc("fireTime"),verso:loc("verso"),kind:loc("kind"),lean:loc("lean"),fit:loc("fit"),size:loc("size"),gesture:loc("gesture"),artBox:loc("artBox"),age:loc("age")};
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
        row.x=row.y=row.depth=row.age=0;
        gl.uniform3f(un.gesture,0,0,0);
        return 3;
      }
      const rate=1-Math.exp(-.011*dt);
      row.last=now;
      row.depth+=((on?1:0)-row.depth)*rate;
      row.x+=((on?focus.x:0)-row.x)*rate;
      row.y+=((on?focus.y:0)-row.y)*rate;
      row.age+=dt*.001;
      gl.uniform1f(un.age,row.age);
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
      row.rest=itemScale(row.bitmap,.94*w,.94*h)/cw;
      row.raised=projectionScale*itemScale(row.bitmap,slot.clientWidth,slot.clientHeight)/cw;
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
      gl.uniform4fv(un.artBox,row.box);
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
      if(opening || fitting || shop)return null;
      if(!view){
        if(focus)return focus.host;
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
          if(focus?.row===row || row.depth)impression(row,.25,-.14);
        }
        wake();return;
      }
      const [tx,ty]=aim||[.56*Math.sin(now*.00096),.38*Math.sin(now*.00063+.9)];
      const dt=Math.min(.085,elapsed*.001), rate=aim?21:13, decay=Math.exp(-rate*dt);
      const dx=x-tx,dy=y-ty,cx=vx+rate*dx,cy=vy+rate*dy;
      x=tx+(dx+cx*dt)*decay;y=ty+(dy+cy*dt)*decay;
      vx=(vx-rate*cx*dt)*decay;vy=(vy-rate*cy*dt)*decay;
      const settling=Math.abs(dx)+Math.abs(dy)+(Math.abs(vx)+Math.abs(vy))*.02>.0008;
      draw(target,x,y);
      // The idle light may be off-centre. Always start the card itself flat.
      const tilt=smooth(0,155,now-contact);
      if(aim && (settling||tilt<1))pose(target,x*tilt,y*tilt);
      if(!aim||settling||tilt<1||(!view.back&&(focus||panels.get(target).some(row=>row.depth))))wake();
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
        const host=view?target:button?.closest("[data-v-owned]") || find("list");
        const rows=panels.get(host);
        const row=button && rows?.find(r=>r.verso===!!view?.back&&r.bitmap&&button.contains(r.layer));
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
        rows.push({plate,layer,ctx,index:0,ink:neutralHolo,verso:true,x:0,y:0,depth:0,age:0,src:"logo"});continue;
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
      rows.push({plate,layer,ctx,index,ink,verso,x:0,y:0,depth:0,age:0,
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

  function inspect(item,foil,mode,finish) {
    if(opening)return;
    hideHint();
    if (!view) focusReturn = document.activeElement;
    const original = savedFinish({foil,finish});
    view={item,mode,original,index:original,foil,back:false};
    find("main").hidden=true;
    if (mode==="trade") playOpening();
    else present();
  }
  function present() {
    const {item,mode,index}=view;
    const area=find("inspect");
    view.back=false;
    area.hidden=false;
    find("back").textContent=packRun ? "‹ Pack results" : tray==="cards"?"‹ Card stash":"‹ My binder";
    area.scrollTop=0;
    find("name").textContent=item.name;
    find("base").textContent=item.base + (item.name==="Voices" ? " · "+item.variant : "");
    view.context=mode==="earned" ? "Pack opened  ·  Added to collection" :
      mode==="trade" ? "Trade reward  ·  Added to collection" : "Item details";
    find("chance").textContent=item.bonus ? "First card" : mode==="trade" ? "Chance per trade" : (packRun?.product || packs[0]).name+" · Item 10";
    find("kind").textContent=view.context;
    setFinish(index);
    const edition=find("editions").children[index];
    (edition.disabled?find("flip"):edition).focus({preventScroll:true});
  }
  function showSide() {
    const {back,index,comparing,item}=view;
    const f=finishes[index];
    const panel=find("inspect");
    panel.toggleAttribute("data-back",back);
    panel.toggleAttribute("data-comparing",!!comparing);
    find("finish").hidden=!!comparing;
    find("flipall").hidden=!comparing;
    find("flipall").querySelector("span").textContent=back?"Show fronts":"Flip all";
    find("flip").querySelector("span").textContent=back?"Show front":"Flip card";
    find("note").textContent=back ? f.back : item.bonus ? "Sell for 1 "+item.name+" in your SSE wallet or keep the card. You can spend or exchange the currency in the shop." : f.note;
    const stage=find("stage");
    stage.setAttribute("aria-label",f.name+" · "+label(item)+(back?" · Show front":" · Flip to back"));
    if(back){surface?.clear();press?.wake();}
    else {
      press?.wake();
      if(!comparing)light(stage,false);
    }
  }
  function flipCard(){
    if(!view || opening)return;
    hideHint();
    press?.release();view.back=!view.back;
    showSide();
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
    const place=find("place");
    place.hidden=!owned || !!packRun;
    if (!place.hidden) place.textContent=readBinder(snapshot.counts).positions.has(key)?"View in binder":"Add to binder";
    find("rarity").textContent=dropInfo(view.item);
    const result=original && (view.mode==="earned" || view.mode==="trade");
    const status=owned ? (result?"Collected":"Owned") : (result?"Sold":"Missing");
    find("finish").textContent=finish.name+" · "+status;
    find("all").hidden=!count || count.byFinish.filter(copies=>copies?.length).length<2;
    find("sellprint").hidden=!owned;
    if(owned){const offer=offerFor(view.item,index);find("sellprint").innerHTML="Sell · "+money(offer.unit,offer.amount);}
    find("fitprint").hidden=!owned;
    find("fitprint").textContent=sleeveAction(key);
    for (const choice of find("editions").children) {
      const n=Number(choice.dataset.uvPrint);
      choice.setAttribute("aria-pressed",String(n===index));
      const have=!!(count?.versions & (1<<n));
      choice.disabled=!have;
      choice.classList.toggle("uv-have",have);
      const copies=count?.byFinish[n]?.length || 0;
      choice.hidden=!!view.item.bonus && n!==0;
      const odds=view.item.bonus ? 100 : view.mode!=="trade" ? chances(packRun?.product || packs[0])[n] : n===0 ?
        100*(1-TRADE_FOIL_CHANCE) : +(finishes[n].weight/100*TRADE_FOIL_CHANCE/FOIL_CHANCE).toFixed(3);
      choice.querySelector("span").textContent=finishes[n].name+(copies>1?" ×"+copies:"");
      choice.querySelector("small").textContent=odds+"%";
      choice.setAttribute("aria-label",finishes[n].name+", "+odds+"%"+(have?", "+copies+" owned":""));
    }
    const sleeve=owned?sleeveFor(key).id:"bare";
    if (stage.firstElementChild?.dataset.print!==finish.id || stage.dataset.uvId!==view.item.id || stage.dataset.sleeve!==sleeve) {
      stage.dataset.sleeve=sleeve;
      stage.dataset.uvId=view.item.id;
      stage.innerHTML=twoSides(view.item,index);
      if(owned)wearSleeve(stage,key);
      applyPrints(stage);
    }
    showSide();
  }
  function compare(show) {
    if (!view) return;
    hideHint();
    surface?.clear();
    view.comparing=show;
    const grid=find("compare");
    grid.hidden=!show;
    find("desk").hidden=show;
    find("inspect").scrollTop=0;
    find("kind").textContent = show ? view.item.name : view.context;
    if (!show) {
      press?.clear(grid);
      grid.replaceChildren();
      view.samples=null;
      setFinish(view.index);
      find("editions").children[view.index].focus({preventScroll:true});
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
      const caption=find("editions").children[rank].querySelector("small").textContent;
      return `<div class="uv-sample" data-print="${finish.id}">
        <button type="button" data-uv-compare="${i}" aria-label="${name}, owned" aria-pressed="${rank===selected}">
          ${twoSides(view.item,rank)}
          <span class="uv-print-label">✓ ${name}<small>${caption}</small></span>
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
      const target = focusReturn?.isConnected && !focusReturn.disabled ? focusReturn : find(tray==="cards"?"search":"album");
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
    let image, clock=0, ready=false, failed=false;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const events = new AbortController();
    const signal = events.signal;
    const fit = [1,1];
    function build() {
      const vertex = `#version 300 es
        precision highp float;
        uniform sampler2D art;
        uniform vec2 fit,aim;
        uniform float t;
        out vec2 uv;
        out vec3 position;
        ${itemMesh}
        void main(){
          const int N=${itemCells};
          uv=gridPoint(N)/float(N);
          vec2 drift=idleAngles(t);
          vec3 p=turnItem(uv,(uv*2.-1.)*fit,aim,drift,1.);
          position=p;
          gl_Position=projectItem(p);
        }`;
      const fragment = `#version 300 es
        precision highp float;
        uniform sampler2D art;
        uniform vec2 aim;
        uniform float t,foil;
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
          vec3 L=normalize(vec3(.72*sin(t*.88)+aim.x, .53+.23*cos(t*.72)+aim.y,1.5));
          vec3 halfV=normalize(L+vec3(0.,0.,1.));
          float spec=pow(max(dot(n,halfV),0.),38.);
          float diff=max(dot(n,L),0.);
          float line=p.x-.41*p.y+.15*n.x+.25*aim.x;
          float glint=exp(-pow(abs(line-1.65*sin(.76*t))*8.,2.));
          vec3 base=src.rgb*(.82+.23*diff)+(.046*spec+.115*glint)*vec3(1.,.91,.72);
          if(foil>.5){
            float phase=.37*t+dot(p,vec2(.63,-.42))+dot(n.xy,vec2(.19,.27))+.22*aim.x;
            vec3 irid=spectrum(phase);
            float wave=.5+.5*cos(6.28318*(phase*1.44-.25*t));
            float cut=.5+.5*sin(144.*(p.x-p.y*.56)+18.*n.y);
            vec2 g=p*21.;
            float seed=hash(floor(g));
            vec2 d=abs(fract(g)-.5);
            float star=exp(-length(d)*18.)+exp(-min(d.x,d.y)*60.-max(d.x,d.y)*7.);
            float sparkle=star*step(.72,seed)*pow(max(0.,cos(t*2.5+56.*seed)),10.);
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
      return Object.fromEntries(["fit","aim","t","foil"].map(k=>[k,gl.getUniformLocation(program,k)]));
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
      if (!motion.matches) clock+=dt;
      const rate=1-Math.exp(-11*dt);
      x+=(targetX-x)*rate; y+=(targetY-y)*rate;
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(pipeline.t,motion.matches ? .73 : clock);
      gl.uniform2f(pipeline.aim,motion.matches ? 0 : x,motion.matches ? 0 : y);
      gl.uniform2fv(pipeline.fit,fit);
      gl.uniform1f(pipeline.foil,foil ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,itemCells*itemCells*6);
      if (!host.classList.contains("lit")) host.classList.add("lit");
      if (!motion.matches) wake();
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
      },
      center(){targetX=targetY=0;},
      destroy() {
        clear(); events.abort();
        if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }


  const turnIcon=`<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">
    <path d="M7 8V3l10 2v4m0 6v6L7 19v-4M4 9C-5 17 26 17 21 9.5m-4 .4 4-1.1 1.5 4"/>
  </svg>`;
  let shop=null;
  function openShop(key) {
    if (shop || fitting || exchange || opening || activeGame()!=="poe2")return;
    hideHint();surface?.clear();press?.release();
    refresh();
    shop={swapping:false,selling:!!key,cart:new Map(),rows:[],confirm:null,direct:!!key};
    find("salequery").value="";
    find("salegroup").value="all";
    find("shopnote").textContent="";
    if(key)shop.cart.set(key,1);
    paintShop();
    find("shop").showModal();
    if(key)reviewShop();
  }
  function closeShop() {
    if (!shop) return;
    shop=null;
    find("shop").close();
    for(const name of ["salelist","stock","reviewshop","swap"])find(name).replaceChildren();
    if(view && !view.back)light(find("stage"),false);
    press?.wake();
  }
  function backShop() {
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
      "Reversed sale · Cover "+amountText(debt,-snapshot.funds[debt]/SCALE)+" before buying packs." : text;
  }
  function currencyOptions(selected){
    return units.map(u=>`<option value="${u}" ${selected===u?"selected":""}>${currency(u).name}</option>`).join("");
  }
  function paintExchange(){
    const host=find("swap"),rates=currencyRates();
    const first=units.find(u=>snapshot.funds[u]>0 && rates[u]) || "exalted";
    shop.from??=first;
    shop.to??=first==="exalted"?"chaos":"exalted";
    shop.input??="1";
    host.innerHTML=`<div class="uv-currency-grid">${units.map(u=>`<div>
        ${artwork(currency(u),true)}
        <h4>${currency(u).name}</h4>
        <b>${numberText(snapshot.funds[u]/SCALE)}</b>
        <small>${rates[u]?ex(rates[u]/SCALE)+" each":"No recent rate"}</small>
      </div>`).join("")}</div>
      <form class="uv-convert">
        <label>From<select data-v-from>${currencyOptions(shop.from)}</select></label>
        <label>Amount<span><input data-v-amount type="text" inputmode="decimal" maxlength="19" autocomplete="off"><button class="uv-back" type="button" data-v-max>Max</button></span></label>
        <label>To<select data-v-to>${currencyOptions(shop.to)}</select></label>
        <button class="uv-button uv-open" data-v-reviewswap type="submit">Review exchange</button>
        <output data-v-preview aria-live="polite"></output>
      </form>
      <div class="uv-fx-details" data-v-fxdetails></div>
      <p>${rates.divine?esc(market?.league||leagueId())+" · Cached poe.ninja rates · "+new Date(prices.fetchedAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):"Refresh Economy for current league prices."}
      <br>Conversions round down to eight decimal places. Automatic checkout returns excess value in Exalts. Rates expire after two hours.</p>`;
    const input=find("amount");
    input.value=shop.input;
    const preview=find("preview"),button=find("reviewswap"),details=find("fxdetails");
    let quote;
    function update(){
      details.replaceChildren();
      shop.from=find("from").value;
      shop.to=find("to").value;
      shop.input=input.value;
      const {from,to}=shop,debit=parseAmount(input.value);
      quote=exchangeQuote(from,to,debit,snapshot);
      button.disabled=!quote;
      find("from").dataset.orb=from;
      find("to").dataset.orb=to;
      preview.innerHTML=quote ? money(from,debit/SCALE)+" → "+money(to,quote.credit/SCALE) :
        from===to?"Choose two different currencies.":!rates[from] || !rates[to]?"A current rate is missing for this pair.":
        !debit?"Enter a positive amount with up to eight decimal places.":snapshot.funds[from]<debit?
        "Insufficient "+currency(from).short+" in your wallet.":"Choose another amount.";
    }
    input.oninput=find("from").onchange=find("to").onchange=update;
    find("max").onclick=()=>{
      input.value=numberText(Math.max(0,snapshot.funds[shop.from])/SCALE).replaceAll(",","");
      update();
    };
    host.querySelector("form").onsubmit=event=>{
      event.preventDefault();
      if(!quote || button.disabled)return;
      const pending=quote;
      button.disabled=true;
      details.innerHTML=`<p>Exchange ${money(pending.from,pending.debit/SCALE)} for ${money(pending.to,pending.credit/SCALE)}?</p>
        <button class="uv-button" type="button" data-v-cancelconvert>Cancel</button>
        <button class="uv-button uv-open" type="button" data-v-convert>Confirm exchange</button>`;
      find("cancelconvert").onclick=update;
      find("convert").onclick=()=>{
        let ok;
        try {ok=commitExchange(pending);}
        catch {shopNote("Couldn’t save. Your wallet is unchanged.");return;}
        refresh(true);
        shopNote(ok?"Exchanged "+amountText(pending.from,pending.debit/SCALE)+" for "+amountText(pending.to,pending.credit/SCALE)+".":
          "Balance or rates changed. Please check the new quote.");
      };
      find("cancelconvert").focus();
    };
    shopNote("Choose the amount to convert. Your other balances stay as they are.");
    update();
  }
  function paintShop() {
    const {selling,confirm,swapping}=shop;
    find("bank").innerHTML=units.map(u=>`<span title="${currency(u).name}">${money(u,snapshot.funds[u]/SCALE)}</span>`).join("");
    find("swapmode").setAttribute("aria-pressed",String(swapping));
    find("swap").hidden=!swapping || !!confirm;
    find("buymode").setAttribute("aria-pressed",String(!selling && !swapping));
    find("sellmode").setAttribute("aria-pressed",String(selling));
    find("shopnav").hidden=!!confirm;
    find("sell").hidden=!selling || !!confirm;
    find("stock").hidden=selling || swapping || !!confirm;
    find("reviewshop").hidden=!confirm;
    find("shopinner").scrollTop=0;
    if (confirm) return;
    if (swapping) return paintExchange();
    if (selling) return paintSales();
    const rates=currencyRates();
    find("stock").innerHTML=`<p>1 currency + 10 items <span>·</span> Last item rolls for foil <span>·</span> Automatic payment</p>
      <div class="uv-offers">${packs.map(p=>{
        const n=snapshot.queue.get(p.id)?.count||0;
        const payment=paymentFor(p,snapshot,rates);
        const ready=payment?.needed===0;
        const hint=!payment ? "Balance unavailable" : ready ?
          (payment.debits.mirror ? "Uses Mirror balance" : payment.debits.divine<payment.cost ? "Converts at checkout" : "Pay from Divine balance") :
          payment.unpriced ? "Refresh Economy for rates" : amountText("divine",payment.needed/SCALE)+" more needed";
        return `<article data-pack="${p.id}">
          <div class="uv-product-art" aria-hidden="true">${wrapArt(false)}</div>
          <h4>${p.name}</h4>
          <strong>${oddsLabel(p)}</strong>
          <div class="uv-drop-rates">
            <span>Holofoil <b>${p.holo}%</b></span><span>Special <b>${p.special}%</b></span>
          </div>
          <button type="button" class="uv-button uv-open" data-buy="${p.id}" ${ready?"":"disabled"}>Buy · ${packPrice(p)}</button>
          ${n?`<button type="button" class="uv-unseal" data-ownedpack="${p.id}">Open sealed · ${n} ›</button>`:
            `<small>${hint}</small>`}
        </article>`;
      }).join("")}</div>`;
    shopNote(!rates.divine ?
      "Pay in Divines offline. Refresh Economy to include other currencies." :
      "1 Divine = "+ex(rates.divine/SCALE)+" · Uses Divines, then Exalts, Chaos and Mirrors.");
  }
  function paintSales() {
    const book=readBinder(snapshot.counts);
    shop.rows=Array.from(book.prints,([key,{item,rank}])=>{
      const count=snapshot.counts.get(item.id).byFinish[rank].length;
      return {key,item,rank,count,slot:book.positions.get(key),...offerFor(item,rank)};
    }).sort((a,b)=>b.amount-a.amount || a.item.name.localeCompare(b.item.name));
    for(const [key,n] of shop.cart) {
      const row=book.prints.get(key);
      if(!row || n>snapshot.counts.get(row.item.id).byFinish[row.rank].length)shop.cart.delete(key);
    }
    filterSales();
  }
  function filterSales() {
    const query=find("salequery").value.toLowerCase().trim(), group=find("salegroup").value;
    let spare=0;
    find("salelist").innerHTML=shop.rows.map((row,i)=>{
      const {rank,item,slot,count,source,amount}=row;
      if (!label(item).toLowerCase().includes(query) ||
          !(group==="all" || (group==="currency" && item.bonus) || group===String(rank) || (group==="binder" && slot!==undefined) || (group==="spare" && count>1))) return "";
      spare+=count-1;
      return `<div class="uv-sell-row" data-sale="${i}" data-print="${finishes[rank].id}">
        ${spareEntry(row)}
        <div class="uv-lot">${count} owned<small>${slot===undefined?"Card box":"Slot "+pocketNumber(slot)}</small></div>
        <div class="uv-bid">${money(row.unit,amount)}<small>${source}</small></div>
        <div class="uv-quantity">
          <button type="button" data-adjust="-1" aria-label="Remove one ${esc(item.name)} from sale">−</button>
          <output></output>
          <button type="button" data-adjust="1" aria-label="Add one ${esc(item.name)} to sale">+</button>
        </div>
      </div>`;
    }).join("") || `<div class="uv-nosales">${shop.rows.length?"No cards match that filter.":"Open an earned pack to collect cards you can sell."}</div>`;
    find("spareonly").disabled=!spare;
    find("salelist").scrollTop=0;
    updateSale();
  }
  function updateSale() {
    const credits=wallet();let qty=0,last=0;
    for(const row of shop.rows) {
      const n=shop.cart.get(row.key)||0;
      credits[row.unit]+=row.amount*n*SCALE;qty+=n;
      if(n===row.count)last++;
    }
    for(const node of find("salelist").querySelectorAll("[data-sale]")) {
      const row=shop.rows[node.dataset.sale];
      const n=shop.cart.get(row.key)||0;
      node.classList.toggle("uv-picked",n>0);
      node.classList.toggle("uv-final",n===row.count);
      node.querySelector("output").value=n;
      node.querySelector('[data-adjust="-1"]').disabled=n===0;
      node.querySelector('[data-adjust="1"]').disabled=n===row.count;
      node.querySelector(".uv-lot small").textContent=n===row.count?"Last copy":row.slot===undefined?"Card box":"Slot "+pocketNumber(row.slot);
    }
    find("estimate").innerHTML=qty?qty+(qty===1?" card":" cards")+" · +"+payout(credits):"Choose cards to sell";
    find("checksale").disabled=find("clearsale").disabled=!qty;
    shopNote(last?last+" last "+(last===1?"copy":"copies")+" selected. Review before selling.":"Select spares keeps one of each finish in the current filter.");
  }
  function reviewShop(id) {
    if(!shop || shop.confirm)return;
    const product=packs.find(p=>p.id===id);
    const payment=product && paymentFor(product,snapshot);
    if(id && payment?.needed!==0){refresh(true);return;}
    const quote=product?null:quoteSale(shop.cart,snapshot);
    if (!product && !quote) return;
    shop.confirm={id,quote,payment};
    const receipt=units.map(u=>{
      const delta=product ? -payment.debits[u]+(u==="exalted"?payment.change:0) : quote.credits[u];
      if(!delta)return "";
      return money(u,snapshot.funds[u]/SCALE)+" → "+amountText(u,(snapshot.funds[u]+delta)/SCALE);
    }).filter(Boolean).join("<br>");
    const converts=product && payment.debits.divine<payment.cost;
    const warning=quote?.last;
    const recap=product?
      `<div class="uv-checkpack" data-pack="${id}">
        <div class="uv-product-art">${wrapArt(false)}</div>
        <div><span class="uv-label">Sealed pack · 1 bonus + 10 items</span><h4>${product.name}</h4>
        <strong>${oddsLabel(product)}</strong><p>Item 10 · ${product.holo}% Holofoil · ${product.special}% Special</p>
        <p>Pack price · ${packPrice(product)}</p>
        ${converts?`<p data-v-funding>You pay · ${paymentOrder.filter(u=>payment.debits[u]).map(u=>money(u,payment.debits[u]/SCALE)).join(" + ")}</p>`:""}
        ${payment.change?`<p>Change returned · ${money("exalted",payment.change/SCALE)}</p>`:""}
        ${payment.debits.mirror?'<p class="uv-lastwarn">This purchase uses part of your Mirror balance.</p>':""}</div>
      </div>` :
      `<h4>Sell ${quote.quantity} ${quote.quantity===1?"card":"cards"} for ${payout(quote.credits)}?</h4>
        ${warning?`<p class="uv-lastwarn">Selling the last copy removes that finish from your collection, including any binder placement and sleeve. Unlocked sleeve designs stay yours.</p>`:""}
        <div class="uv-sale-list">${quote.lines.map(line=>`<div class="uv-review-row ${line.final?"uv-final":""}">
          ${spareEntry(line)}
          <div>${line.final?"Last copy"+(line.slot===undefined?"":" · Slot "+pocketNumber(line.slot)):"Spare"}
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
    if(id) return unseal(id);
    const message="Sold "+quote.quantity+(quote.quantity===1?" card":" cards")+" for "+fundsText(quote.credits)+".";
    if(direct)showToast(message);
    else {shopNote(message);find("buymode").focus({preventScroll:true});}
  }
  function wireShop() {
    preparePlates();
    find("shopopen").onclick=()=>openShop();
    find("sellprint").onclick=()=>{if(view)openShop(printKey(view.item.id,view.index));};
    find("shop").oncancel=e=>{e.preventDefault();backShop();};
    find("shopclose").onclick=closeShop;
    find("buymode").onclick=()=>{shop.selling=shop.swapping=false;paintShop();};
    find("sellmode").onclick=()=>{shop.swapping=false;shop.selling=true;paintShop();};
    find("swapmode").onclick=()=>{shop.swapping=true;shop.selling=false;paintShop();};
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
      if(button.dataset.ownedpack){closeShop();unseal(button.dataset.ownedpack);}
      else if(button.dataset.buy)reviewShop(button.dataset.buy);
    };
    find("salequery").oninput=find("salegroup").onchange=filterSales;
    find("salelist").onclick=e=>{
      const adjust=e.target.closest("[data-adjust]");
      if (!adjust || adjust.disabled) return;
      const row=shop.rows[adjust.closest("[data-sale]").dataset.sale];
      const n=(shop.cart.get(row.key)||0)+Number(adjust.dataset.adjust);
      if (n>0 && n<=row.count)shop.cart.set(row.key,n);
      else shop.cart.delete(row.key);
      updateSale();
    };
    find("spareonly").onclick=()=>{
      shop.cart.clear();
      for(const node of find("salelist").querySelectorAll("[data-sale]")) {
        const row=shop.rows[node.dataset.sale];
        if(row.count>1)shop.cart.set(row.key,row.count-1);
      }
      updateSale();
    };
    find("clearsale").onclick=()=>{shop.cart.clear();updateSale();};
    find("checksale").onclick=()=>reviewShop();
  }

  let exchange;
  function spareEntry(row) {
    return `<span class="uv-mini">${artwork(row.item)}</span>
      <span class="uv-ident"><b>${esc(row.item.name)}</b><small>${finishes[row.rank].name}${row.item.name==="Voices" ? " · "+esc(row.item.variant) : ""}</small></span>`;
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
    if(dialog.isConnected)find("exchange").focus({preventScroll:true});
  }
  function listSpares() {
    const rows=[];
    for(const item of pool.values()){
      snapshot.counts.get(item.id)?.byFinish.forEach((copies,rank)=>{
        if(copies.length>1)rows.push({item,rank,copies});
      });
    }
    const prior=exchange?.picks || [];
    const picks=[];
    for(const box of prior){
      const copies=snapshot.counts.get(box.item)?.byFinish[savedFinish(box)];
      if(copies?.includes(box) && copies.some(other=>other!==box && !picks.includes(other)))picks.push(box);
    }
    exchange={rows,picks,review:false};
    find("available").textContent=snapshot.spares+(snapshot.spares===1?" spare":" spares");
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
      // Keep one copy of every item and finish.
      const left=row.copies.length-1-picks.filter(box=>row.copies.includes(box)).length;
      btn.querySelector(".uv-left").textContent=left+" left";
      btn.disabled=full || !left;
    }
    find("empty").hidden=matches>0;
    find("empty").textContent=rows.length ? "No matching spares." : "No spare cards yet. A second copy of the same item and finish will appear here.";
    find("picks").innerHTML=Array.from({length:TRADE_SIZE},(_,i)=>{
      const box=picks[i];
      if(!box)return `<span class="uv-socket" aria-hidden="true">${["I","II","III","IV","V"][i]}</span>`;
      const rank=savedFinish(box),item=pool.get(box.item);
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
  const unlocked = sleeve => sleeve.minutes * 60000 <= cardRuntime();
  const bare={id:"bare",name:"Unsleeved"};
  const sleeveFor = key => CARD_SLEEVES.find(s => s.id === state.poe2Cards?.sleeves?.[key] && unlocked(s)) || bare;
  const sleeveAction=key=>sleeveFor(key)===bare?"Sleeve card":"Change sleeve";
  const sleeveLabel=key=>sleeveFor(key)===bare?"Unsleeved":sleeveFor(key).name+" sleeve";
  const slotLimit = () => Math.ceil((pool.size * finishes.length + currencies.size) / PER_SPREAD) * PER_SPREAD;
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
    const prints = ownedPrints(counts), slots = new Map(), positions = new Map();
    for (const [index,key] of Object.entries(state.poe2Cards?.slots || {})) {
      const slot = Number(index);
      if (!Number.isInteger(slot) || String(slot)!==index || slot<0 || slot>=slotLimit() || !prints.has(key) || positions.has(key)) continue;
      slots.set(slot,key);
      positions.set(key,slot);
    }
    return {prints,slots,positions};
  }
  function saveBinder(update) {
    const previous=state.poe2Cards;
    state.poe2Cards={...previous,...update};
    try { save(); }
    catch (error) {
      state.poe2Cards=previous;
      throw error;
    }
    return true;
  }
  function setSleeve(key,id) {
    if (activeGame()!=="poe2" || !ownedPrints(inventory(collectionReceipts()).counts).has(key)) return false;
    const sleeves={...state.poe2Cards?.sleeves};
    if (id==="bare") delete sleeves[key];
    else {
      if (!CARD_SLEEVES.some(s=>s.id===id && unlocked(s))) return false;
      sleeves[key]=id;
    }
    return saveBinder({sleeves});
  }
  function changeBinder(slot,key) {
    if (activeGame()!=="poe2" || !Number.isInteger(slot) || slot<0 || slot>=slotLimit()) return false;
    const {prints,slots,positions} = readBinder(inventory(collectionReceipts()).counts);
    if (key!==null && !prints.has(key)) return false;
    const from=positions.get(key), displaced=slots.get(slot);
    if (from!==undefined) {
      if (displaced) slots.set(from,displaced);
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
  let binder, pocket=0, tray="box", moving=null, dragging=null;
  function updateTime(result) {
    if (!dialog?.isConnected || !snapshot) return;
    const ms=cardRuntime(), left=CARD_INTERVAL - ms % CARD_INTERVAL;
    find("timer").textContent=clockTime(left);
    find("timerbar").value=ms%CARD_INTERVAL;
    if (result?.rolls) {
      find("notice").textContent=result.won ? "Pack earned · Added to your sealed packs." : "No pack this roll · Next chance in 10 minutes.";
    }
    if (fitting && result?.unlocks?.length) fitChoices();
    const next=CARD_SLEEVES.find(s=>!unlocked(s));
    const label=hoursLabel(Math.floor(ms/60000))+" in SSE";
    const progress=find("runtime");
    progress.textContent=label+" · "+(next?next.name+" in "+hoursLabel(Math.ceil(next.minutes-ms/60000)):"All sleeves unlocked");
    if (result?.unlocks?.length) paintWardrobe();
  }
  const jacket=id=>'<span class="uv-jacket" data-sleeve="'+id+'" aria-hidden="true"><i></i><b></b><em></em></span>';
  function wearSleeve(host,key) {
    const sleeve=sleeveFor(key);
    if (sleeve!==bare) for(const face of host.querySelectorAll(".uv-card,.uv-verso")) face.insertAdjacentHTML("beforeend",jacket(sleeve.id));
  }

  // Sleeves follow an owned print between the box and binder. A partial
  // slide is local to this dialog and never writes to the collection.
  let fitting=null;
  function startFitting(key,choice) {
    if (fitting || turn || dragging || activeGame()!=="poe2") return;
    const row=ownedPrints(inventory(collectionReceipts()).counts).get(key);
    if (!row) return refresh(true);
    hideHint();
    surface?.clear();
    press?.release();
    const current=sleeveFor(key).id;
    fitting={key,current,depth:0,frame:0,grip:null};
    find("fitname").textContent=row.item.name+(row.item.name==="Voices"?" · "+row.item.variant:"");
    find("fitfinish").textContent=finishes[row.rank].name;
    find("feed").innerHTML=card(row.item,row.rank,true);
    chooseSleeve(choice || (current==="bare"?"clear":current));
    find("fitting").showModal();
    applyPrints(find("feed"));
  }
  function stopFitting() {
    if (!fitting) return;
    cancelAnimationFrame(fitting.frame);
    fitting=null;
    const track=find("track");
    track.classList.remove("uv-gripped");
    press?.clear(find("feed"));
    find("feed").replaceChildren();
    find("fitting").close();
    if(view && !view.back) light(find("stage"),false);
    press?.wake();
  }
  function fitChoices() {
    const {id,current}=fitting;
    find("fitchoices").innerHTML=CARD_SLEEVES.map(s=>
      '<button type="button" class="uv-swatch" data-fit="'+s.id+'" aria-pressed="'+(s.id===id)+'" '+(unlocked(s)?"":"disabled")+'>'+
      '<span class="uv-sleeve-sample" aria-hidden="true">'+jacket(s.id)+'</span>'+
      '<span><b>'+s.name+'</b><small>'+(s.id===current?"On card":unlocked(s)?"Ready":hoursLabel(s.minutes)+" in SSE")+'</small></span></button>'
    ).join("");
  }
  function chooseSleeve(id) {
    if (!fitting || fitting.frame || fitting.grip || !CARD_SLEEVES.some(s=>s.id===id && unlocked(s))) return;
    const removing=id===fitting.current;
    fitting.id=id;
    fitting.removing=removing;
    const title=CARD_SLEEVES.find(s=>s.id===id).name;
    find("envelope").innerHTML=jacket(id);
    find("track").setAttribute("aria-label","Card inside "+title+" sleeve");
    find("fitaction").textContent=removing?"Slide out":"Slide in";
    find("fithelp").textContent=removing?"Drag the card up to remove its sleeve.":"Drag the card down into the "+title+" sleeve.";
    find("fitstatus").textContent="";
    fitChoices();
    slideTo(removing?1:0);
  }
  function slideTo(value) {
    const f=fitting, track=find("track");
    const t=f.depth=Math.max(0,Math.min(1,value));
    // Travel 139 units along a 286-unit track. The card is 144 units tall.
    find("feed").style.transform="translateY("+(139/144*t*100)+"%)";
    track.style.setProperty("--py",15+t*74+"%");
    track.style.setProperty("--px",20+t*48+"%");
    track.setAttribute("aria-valuenow",Math.round(100*t));
    track.setAttribute("aria-valuetext",Math.round(100*t)+"% inserted");
    press?.draw(find("feed"),.5-t,t*1.16-.58,false);
  }
  function finishSlide() {
    const f=fitting;
    if (!f || f.frame || f.grip) return;
    const end=f.removing?0:1, start=f.depth, since=performance.now();
    const duration=reduced()?0:Math.abs(end-start)*420+95;
    function step(now) {
      if (f!==fitting) return;
      const t=duration?Math.min(1,Math.max(0,(now-since)/duration)):1;
      slideTo(start+(end-start)*t*t*(3-2*t));
      if (t<1) { f.frame=requestAnimationFrame(step); return; }
      f.frame=0;
      const id=f.removing?"bare":f.id;
      try {
        if (!setSleeve(f.key,id)) {
          find("fitstatus").textContent="This card or sleeve is unavailable. Close to refresh your collection.";
          return;
        }
      } catch {
        slideTo(f.removing?1:0);
        find("fitstatus").textContent="Couldn’t save. Your card is unchanged. Try again.";
        return;
      }
      stopFitting();
      refresh(true);
      binderMessage(f.removing?"Sleeve removed.":sleeveLabel(f.key)+" fitted.");
    }
    step(since);
  }
  function wireFitting() {
    const track=find("track");
    find("fitting").oncancel=e=>{e.preventDefault();stopFitting();};
    find("fitclose").onclick=stopFitting;
    find("fitaction").onclick=finishSlide;
    find("fitchoices").onclick=e=>{
      const option=e.target.closest("[data-fit]");
      if (!option || option.disabled || !fitting) return;
      chooseSleeve(option.dataset.fit);
      track.focus({preventScroll:true});
    };
    track.onpointerdown=e=>{
      const f=fitting;
      if (!f || f.frame || f.grip || !e.isPrimary || e.button!==0 || !e.target.closest("[data-v-feed]")) return;
      e.preventDefault();
      track.setPointerCapture(e.pointerId);
      track.focus({preventScroll:true});
      track.classList.add("uv-gripped");
      f.grip={pointer:e.pointerId,y:e.clientY,at:f.depth,distance:track.getBoundingClientRect().height*139/286};
    };
    track.onpointermove=e=>{
      const grip=fitting?.grip;
      if (grip?.pointer===e.pointerId) slideTo(grip.at+(e.clientY-grip.y)/grip.distance);
    };
    track.onpointerup=track.onpointercancel=track.onlostpointercapture=e=>{
      const f=fitting;
      if (f?.grip?.pointer!==e.pointerId) return;
      const grip=f.grip;
      f.grip=null;
      track.classList.remove("uv-gripped");
      if (e.type!=="pointerup") return slideTo(grip.at);
      slideTo(grip.at+(e.clientY-grip.y)/grip.distance);
      if (f.removing ? f.depth<=.08 : f.depth>=.92) finishSlide();
    };
    track.onkeydown=e=>{
      const f=fitting;
      if(!f || f.grip || f.frame) return;
      const values={ArrowUp:f.depth-.1,ArrowDown:f.depth+.1,ArrowLeft:f.depth-.1,ArrowRight:f.depth+.1,Home:0,End:1};
      if (e.key==="Enter" || e.key===" ") {e.preventDefault();finishSlide();return;}
      if (!Object.hasOwn(values,e.key)) return;
      e.preventDefault();
      slideTo(values[e.key]);
      if (f.removing ? f.depth<.001 : f.depth>.999) finishSlide();
    };
  }

  function binderMessage(text) {
    find("guide").textContent=text;
  }
  function commitPocket(slot,key,pickup) {
    if(turn)return;
    const from=binder.positions.get(key);
    const origin=from!==undefined || key===null ?
      find("list").querySelector('[data-pocket="'+(from??slot)+'"]') :
      tray==="box" ? find("deck").querySelector(".uv-draw") : [...find("owned").children].find(n=>n.dataset.printKey===key);
    const start=pickup || origin?.getBoundingClientRect();
    let ok;
    try { ok=changeBinder(slot,key); }
    catch { binderMessage("Couldn’t save. Your binder is unchanged."); return; }
    moving=null;
    if (!ok) {
      refresh(true);
      binderMessage("Your collection changed. Choose a card you own.");
      return;
    }
    if (key===null && tray==="box") {
      const returning=binder.slots.get(slot);
      boxIndex=[...binder.prints.keys()].filter(k=>!binder.positions.has(k)||k===returning).indexOf(returning);
    }
    pocket=slot;
    drawBinder();
    animateInsert(slot,key,start,from);
    binderMessage(key===null ? "Returned to your stash." : "Saved in slot "+pocketNumber(slot)+".");
  }
  const leaf=start=>'<div class="uv-leaf'+(start%PER_SPREAD?" uv-right":"")+'">'+Array.from({length:4},(_,i)=>{
      const pos=start+i, key=binder.slots.get(pos), row=binder.prints.get(key);
      const n=pocketNumber(pos);
      if (!row) return `<button type="button" class="uv-pocket" data-pocket="${pos}" aria-label="Slot ${n}, empty">
        <small>${n}</small><span class="uv-plus" aria-hidden="true"></span></button>`;
      const {item,rank}=row;
      return `<button type="button" class="uv-pocket uv-slot ${rank?"is-foil":"is-owned"}" data-pocket="${pos}" data-uv-id="${esc(item.id)}"
        draggable="false" aria-label="Slot ${n}, ${esc(label(item))}, ${finishes[rank].name}, ${sleeveLabel(key)}">
        ${card(item,rank)}</button>`;
    }).join("")+'</div>';
  function drawBinder() {
    releaseGrip();
    stopTurn();
    hideHint();
    const list=find("list");
    binder=readBinder(snapshot.counts);
    const pageIndex=Math.floor(pocket/PER_SPREAD);
    const first=pageIndex*PER_SPREAD;
    const spreads=Math.min(slotLimit()/PER_SPREAD,Math.max(3,Math.floor(Math.max(0,...binder.slots.keys())/PER_SPREAD)+2,pageIndex+1));
    find("spread").innerHTML=Array.from({length:spreads},(_,i)=>
      `<option value="${i}" ${i===pageIndex?"selected":""}>Pages ${i*2+1}–${i*2+2}</option>`).join("");
    find("earlier").disabled=pageIndex===0;
    find("later").disabled=pageIndex>=spreads-1;
    find("spread").title=binder.slots.size+" displayed in your binder";
    list.className="uv-list uv-binder uv-book";
    list.setAttribute("aria-label","Binder pages "+(pageIndex*2+1)+" and "+(pageIndex*2+2));
    const corner=(dir,name)=>'<button type="button" class="uv-corner" data-turn="'+dir+'" aria-label="'+name+' page corner" title="Drag or click to turn the page"></button>';
    const ears=(pageIndex?corner(-1,"Previous"):"")+(pageIndex<spreads-1?corner(1,"Next"):"");
    list.innerHTML='<div class="uv-spread">'+leaf(first)+'<div class="uv-spine" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'+leaf(first+4)+ears+'</div>';
    for(const slot of list.querySelectorAll("[data-uv-id]")) wearSleeve(slot,binder.slots.get(Number(slot.dataset.pocket)));
    applyPrints(list);
    paintTray();
    updateTime();
  }
  function paintTray() {
    const key=binder.slots.get(pocket), row=binder.prints.get(key);
    for(const slot of find("list").querySelectorAll("[data-pocket]")) {
      slot.setAttribute("aria-pressed",String(Number(slot.dataset.pocket)===pocket));
      slot.classList.toggle("uv-moving",moving!==null && binder.slots.get(Number(slot.dataset.pocket))===moving);
    }
    find("slotnum").textContent="Slot "+pocketNumber(pocket);
    find("slotname").textContent=row ? row.item.name : "Empty slot";
    find("slotname").title=row ? finishes[row.rank].name+" · "+sleeveLabel(key) : "Drag a card here from the stash";
    find("slotactions").hidden=!row && moving===null;
    find("sleeveslot").textContent=row && sleeveFor(key)!==bare?"Resleeve":"Sleeve";
    find("sleeveslot").disabled=find("inspectslot").disabled=find("unslot").disabled=!row || moving!==null;
    find("move").textContent=moving===null?"Move":"Cancel move";
    showSupplies();
    binderMessage(moving!==null?"Choose a destination to move or swap.":tray==="sleeves"?
      (row?"Choose a sleeve, then slide your card inside.":"Select a filled slot, or sleeve a loose card in the box."):
      tray==="cards"?"Drag a card into a pocket or back into the stash. Click to inspect.":
      "Click the card box to browse your stash, or drag a card into a pocket.");
  }
  // The box and collection are views of the same receipts. One copy of a
  // print can be displayed, any extras remain in the box. Browsing never
  // writes slots, creates copies, or consumes a sleeve.
  function stashRows(book,counts,scope,group,type,query) {
    const rows=[];
    for(const item of catalogue){
      if(type && type!==item.type)continue;
      const count=counts.get(item.id);
      if(scope==="missing" ? count : scope!=="all" && !count)continue;
      if(query && ![item.name,item.base,item.type,item.variant,...item.mods].join(" ").toLowerCase().includes(query))continue;
      if(!count){
        if(!group)rows.push({item,rank:0,qty:0});
        continue;
      }
      for(let rank=finishes.length-1;rank>=0;rank--){
        const total=count.byFinish[rank]?.length;
        if(!total)continue;
        const key=printKey(item.id,rank),slot=book.positions.get(key);
        const qty=total-(scope==="loose" && slot!==undefined?1:0);
        if(!qty)continue;
        if(group==="placed"?slot===undefined:group==="spares"?total<2:
          group==="foil"?!rank:group && finishes[rank].id!==group)continue;
        rows.push({item,rank,qty,key,slot});
      }
    }
    return rows;
  }
  const pageSize=()=>cards?9:20;
  function paintOwned() {
    if(tray!=="cards")return;
    hideHint();
    const group=find("stashgroup"), query=find("search").value.toLowerCase().trim();
    group.disabled=filter==="missing";
    const rows=stashRows(binder,snapshot.counts,filter,group.disabled?"":group.value,find("type").value,query);
    const size=pageSize();
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1));
    const start=page*size,shown=rows.slice(start,start+size);
    for(const tab of find("stash").querySelectorAll("[data-uv-filter]"))tab.setAttribute("aria-pressed",String(tab.dataset.uvFilter===filter));
    find("cards").setAttribute("aria-pressed",String(cards));
    find("items").setAttribute("aria-pressed",String(!cards));
    find("prev").disabled=page===0;
    find("next").disabled=start+size>=rows.length;
    find("range").textContent=shown.length?(start+1)+"–"+(start+shown.length)+" of "+rows.length:"0 matches";
    const grid=find("owned");
    grid.classList.toggle("uv-binder",cards);
    grid.innerHTML=shown.map(({item,rank,qty,key,slot})=>{
      const status=qty?finishes[rank].name+" ×"+qty+(slot!==undefined?", in slot "+pocketNumber(slot):", drag to binder"):"Missing";
      const badge=slot===undefined?"":`<span class="uv-stashed">${bookIcon} ${pocketNumber(slot)}</span>`;
      return `<button type="button" draggable="false" class="uv-slot ${qty?rank?"is-foil":"is-owned":""}" data-uv-id="${esc(item.id)}" data-rank="${rank}"
        ${key!==undefined && slot===undefined?`data-print-key="${esc(key)}"`:""} aria-label="${esc(label(item)+", "+status)}">
        ${cards?card(item,rank):artwork(item)}${badge}${qty>1?`<span class="uv-stack">×${qty}</span>`:""}</button>`;
    }).join("") || `<div class="uv-emptytray">${insignia}<b>${filter==="loose" && !query && !group.value && !find("type").value?"Your box is empty":"No matching cards"}</b>
      <p>${filter==="loose"?"New pulls stay here until you place them.":"Try another name or filter."}</p>
      <button type="button" class="uv-button" data-v-resetstash>View all cards</button></div>`;
    if(cards)shown.forEach(({key},i)=>{if(key)wearSleeve(grid.children[i],key);});
    applyPrints(grid);
    grid.scrollTop=0;
  }
  function resetStash(scope) {
    page=0;filter=scope;
    find("search").value=find("type").value=find("stashgroup").value="";
  }
  function openStash(){
    if(turn || dragging || find("main").hidden)return;
    resetStash("loose");
    changeTray("cards");
    find("search").focus({preventScroll:true});
  }
  function closeStash(){
    if(turn || dragging)return;
    changeTray("box");
    find("deck").focus({preventScroll:true});
  }
  function paintWardrobe() {
    const key=binder.slots.get(pocket);
    const count=CARD_SLEEVES.filter(unlocked).length;
    find("traywear").textContent="Sleeves · "+count+"/"+CARD_SLEEVES.length;
    if(tray!=="sleeves") return;
    find("wardrobe").innerHTML=CARD_SLEEVES.map(s=>{
      const have=unlocked(s), equipped=key && sleeveFor(key).id===s.id;
      return `<button type="button" class="uv-swatch" data-wear="${s.id}" aria-pressed="${!!equipped}" ${have && key?"":"disabled"}>
        <span class="uv-sleeve-sample" aria-hidden="true">${jacket(s.id)}</span>
        <span><b>${s.name}</b><small>${equipped?"Equipped":have?"Unlocked":"Unlock at "+hoursLabel(s.minutes)}</small></span></button>`;
    }).join("");
  }
  function wireBinder() {
    bindTable();
    wireFitting();
    find("sleeveslot").onclick=()=>startFitting(binder.slots.get(pocket));
    find("sleevebox").onclick=()=>startFitting(loose[boxIndex]?.[0]);
    find("fitprint").onclick=()=>{if(view)startFitting(printKey(view.item.id,view.index));};
    find("shelf").onclick=()=>tray==="cards"?closeStash():openStash();
    find("album").onclick=()=>{if(tray!=="box")closeStash();};
    find("stashclose").onclick=closeStash;
    find("stashgroup").onchange=()=>{
      if(find("stashgroup").value==="placed" || find("stashgroup").value==="spares")filter="owned";
      page=0;
      paintOwned();
    };
    find("spread").onchange=e=>goSpread(Number(e.target.value));
    find("earlier").onclick=()=>goSpread(Math.floor(pocket/PER_SPREAD)-1);
    find("later").onclick=()=>goSpread(Math.floor(pocket/PER_SPREAD)+1);
    find("unslot").onclick=()=>commitPocket(pocket,null);
    find("move").onclick=()=>{moving=moving===null?binder.slots.get(pocket):null;paintTray();};
    find("inspectslot").onclick=()=>{
      const row=binder.prints.get(binder.slots.get(pocket));
      if(row)inspect(row.item,row.rank>0,"binder",finishes[row.rank].id);
    };
    find("wardrobe").onclick=e=>{
      const choice=e.target.closest("[data-wear]");
      if(choice && !choice.disabled)startFitting(binder.slots.get(pocket),choice.dataset.wear);
    };
    find("place").onclick=()=>{
      if(!view || packRun) return;
      const key=printKey(view.item.id,view.index);
      const book=readBinder(inventory(collectionReceipts()).counts);
      if(!book.prints.has(key))return;
      const pos=book.positions.get(key);
      leaveItem();
      moving=null;
      if(tray!=="cards")tray="box";
      if(pos!==undefined) pocket=pos;
      else if(book.slots.has(pocket)){
        pocket=0;
        while(book.slots.has(pocket))pocket++;
      }
      if(pos===undefined)commitPocket(pocket,key);
      else drawBinder();
    };
    bindPickup(find("main"));
  }

  let loose=[], boxIndex=0;
  function packPile() {
    const n=snapshot.sealed;
    const pile=find("packpile");
    const types=packs.flatMap(p=>Array(Math.min(4,snapshot.queue.get(p.id)?.count||0)).fill(p.id)).slice(-4);
    const stack=types.join("/");
    if (pile.dataset.amount===String(n) && pile.dataset.stack===stack) return;
    pile.dataset.stack=stack;
    const previous=Number(pile.dataset.amount);
    pile.dataset.amount=String(n);
    pile.innerHTML=n ? '<button type="button" aria-label="Open a sealed pack" data-stack-open>'+
      types.map((id,i)=>'<span class="uv-loose-pack" data-pack="'+id+'" style="--sheet:'+i+'">'+wrapArt(false)+'</span>').join("")+
      '</button>' : '<span class="uv-pack-space">'+insignia+'</span>';
    if (n>previous && !reduced()) pile.lastElementChild?.lastElementChild?.animate([
      {transform:"translate(-28px,-54px) rotate(-20deg)",opacity:0},
      {transform:"translate(0,5px) rotate(3deg)",opacity:1,offset:.76},
      {opacity:1}
    ],{duration:450,easing:"ease-out"});
  }
  function showBox(shift=0) {
    const deck=find("deck");
    boxIndex=loose.length ? (boxIndex+shift+loose.length)%loose.length : 0;
    const [key,row]=loose[boxIndex] || [];
    const heading=row?label(row.item):"No loose cards";
    const stack=Array.from({length:Math.min(5,loose.length-1)},(_,i)=>
      '<span aria-hidden="true" class="uv-box-spare" style="--depth:'+i+'"></span>').join("");
    if(key)deck.dataset.printKey=key;
    else delete deck.dataset.printKey;
    deck.title="Open stash"+(key?" · Drag "+heading+" into a pocket":"");
    deck.innerHTML='<span class="uv-case-lid" aria-hidden="true"></span><span class="uv-case-well"></span>'+stack+
      (row?`<span class="uv-draw" draggable="false" aria-hidden="true">${card(row.item,row.rank)}</span>`:"")+
      '<span class="uv-box-wall" aria-hidden="true"><span>Card box</span></span>';
    if (key) wearSleeve(deck,key);
    find("sleevebox").hidden=!key;
    find("sleevebox").textContent=sleeveAction(key);
    find("boxindex").textContent=row ? (boxIndex+1)+" / "+loose.length : "Empty";
    find("boxname").textContent=row?row.item.name:"";
    find("boxfinish").textContent=row?finishes[row.rank].name:!binder.prints.size?"Open an earned pack to fill your box.":"All your prints are in the binder.";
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
    moving=null;
    tray=to;
    paintTray();
  }
  function showSupplies() {
    const inBox=tray==="box",stash=tray==="cards";
    find("main").classList.toggle("uv-stash-open",stash);
    find("stash").hidden=!stash;
    find("shelf").setAttribute("aria-expanded",String(stash));
    find("shelf").setAttribute("aria-pressed",String(stash));
    find("album").setAttribute("aria-pressed",String(!stash));
    find("tray").classList.toggle("uv-browsing",tray==="sleeves");
    find("caseback").hidden=inBox;
    find("case").hidden=!inBox;
    loose=Array.from(binder.prints).filter(([key])=>!binder.positions.has(key));
    const count=[...snapshot.counts.values()].reduce((n,c)=>n+c.copies,0)-binder.slots.size;
    find("stashcount").textContent=count+(count===1?" card":" cards")+" in box";
    find("traycards").textContent="Open stash · "+count;
    find("traywear").setAttribute("aria-pressed",String(tray==="sleeves"));
    find("wardrobe").hidden=tray!=="sleeves";
    if(inBox)showBox();
    else press?.clear(find("deck"));
    if(stash)paintOwned();
    else if(find("owned").childElementCount){
      press?.clear(find("owned"));
      find("owned").replaceChildren();
    }
    paintWardrobe();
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
    find("packpile").onclick=e=>{if(e.target.closest("[data-stack-open]"))unseal();};
    find("priorcard").onclick=()=>showBox(-1);
    find("boxnext").onclick=()=>showBox(1);
    find("caseback").onclick=()=>changeTray("box");
    find("deck").onclick=openStash;
    find("traycards").onclick=openStash;
    find("traywear").onclick=()=>changeTray(tray==="sleeves"?"box":"sleeves");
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
  let turn=null;
  const spreadIndex=()=>Math.floor(pocket/PER_SPREAD);
  function stopTurn() {
    if (!turn) return;
    cancelAnimationFrame(turn.frame);
    find("main").classList.remove("uv-turning");
    turn=null;
  }
  function beginTurn(n) {
    const current=spreadIndex();
    if (turn || !Number.isInteger(n) || n<0 || n>=find("spread").options.length || n===current) return false;
    if (reduced()) { pocket=n*PER_SPREAD;drawBinder();return false; }
    hideHint();
    const dir=n>current ? 1 : -1;
    const list=find("list"), book=list.querySelector(".uv-spread");
    const [left,right]=book.querySelectorAll(".uv-leaf");
    const front=dir>0?right:left;
    const area=book.getBoundingClientRect(), l=left.getBoundingClientRect(), r=right.getBoundingClientRect();
    const span=r.right-l.left, gap=(r.left-l.right)/2;
    const w=l.width/2;
    const layer=document.createElement("div");
    layer.className="uv-flight";
    layer.inert=true;
    // Use relative positions so the same page geometry works at every UI scale.
    const scale=book.offsetWidth/area.width;
    layer.style.cssText="left:"+left.offsetLeft+"px;top:"+left.offsetTop+"px;width:"+span*scale+"px;height:"+l.height*scale+"px;perspective:"+span*scale*3.7+"px";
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
      strip.style.cssText=(dir>0?"left":"right")+":50%;width:"+w*scale+"px;transform-origin:"+(dir>0?"left":"right")+" center";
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
    const draw=turn={target:n,dir,span,w:w*scale,gap:gap*scale,reveal,old,pieces,t:0,frame:0};
    applyPrints(list);
    poseTurn(draw,0);
    return true;
  }
  function poseTurn(run,t) {
    run.t=t;
    const a=Math.PI*t, lift=Math.sin(a), bend=.225*lift, direction=run.dir;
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
      if(commit) pocket=run.target*PER_SPREAD;
      drawBinder();
    }
    run.frame=requestAnimationFrame(frame);
  }
  function goSpread(n) {
    if (beginTurn(n)) settleTurn(true);
  }
  function bindPageTurns(){
    const list=find("list");
    list.addEventListener("pointerdown",e=>{
      const corner=e.target.closest("[data-turn]");
      if(!corner || !e.isPrimary || e.button!==0 || turn || reduced())return;
      if (!beginTurn(spreadIndex()+Number(corner.dataset.turn)))return;
      e.preventDefault();
      turn.pointer=e.pointerId;
      turn.origin=e.clientX;
      corner.setPointerCapture(e.pointerId);
    });
    list.addEventListener("pointermove",e=>{
      const run=turn;
      if(!run || run.pointer!==e.pointerId)return;
      const distance=(run.origin-e.clientX)*run.dir;
      if(Math.abs(distance)>5)run.moved=true;
      poseTurn(run,clamp01(distance/(run.span*.84)));
    });
    const drop=e=>{
      if(!turn || turn.pointer!==e.pointerId)return;
      turn.pointer=null;
      settleTurn(e.type==="pointerup" && (!turn.moved || turn.t>.29));
    };
    for(const event of ["pointerup","pointercancel","lostpointercapture"])list.addEventListener(event,drop);
    list.addEventListener("click",e=>{
      const corner=e.target.closest("[data-turn]");
      if(corner && !turn)goSpread(spreadIndex()+Number(corner.dataset.turn));
    });
    dialog.addEventListener("keydown",e=>{
      if(find("main").hidden || shop || fitting || e.target.matches("input,select,textarea"))return;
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
      if(turn || dragging || !event.isPrimary || event.button!==0)return;
      const home=event.target.closest("[data-print-key],[data-pocket]");
      if(!home)return;
      const key=home.dataset.printKey || binder.slots.get(Number(home.dataset.pocket));
      if (binder.prints.has(key)) dragging={id:event.pointerId,x:event.clientX,y:event.clientY,key,home};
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
      const under=document.elementFromPoint(event.clientX,event.clientY);
      const dest=under?.closest("[data-pocket]") || (binder.positions.has(g.key) && under?.closest("[data-v-tray],[data-v-stash]")) || null;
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
      if (slot && slot!==g.home) commitPocket(Number(slot.dataset.pocket),g.key,origin);
      else if (binder.positions.has(g.key) && dest.closest("[data-v-tray],[data-v-stash]")) commitPocket(binder.positions.get(g.key),null,origin);
    });
    for (const name of ["pointercancel","lostpointercapture"]) main.addEventListener(name,e=>{
      if(dragging?.id===e.pointerId)releaseGrip();
    });
    window.addEventListener("blur",releaseGrip);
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
          <button type="button" data-v-shelf aria-controls="uv-stash" aria-expanded="false"><svg width="17" height="17" fill="none" stroke="currentColor" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 2h6v7H2zM12 2h6v7h-6zM2 12h6v6H2zM12 12h6v6h-6z"/></svg>Stash</button>
          <button type="button" data-v-shopopen aria-haspopup="dialog"><span>Shop</span> <b data-v-wallet></b></button>
          <button type="button" data-v-album aria-pressed="true">${bookIcon}Binder</button>
        </div>
        <div class="uv-bookbar">
          <div class="uv-turnleaf">
            <button type="button" data-v-earlier aria-label="Previous binder pages">‹</button>
            <select data-v-spread aria-label="Binder pages"></select>
            <button type="button" data-v-later aria-label="Next binder pages">›</button>
          </div>
        </div>
        <div class="uv-total"><b data-v-total></b><span data-v-foils></span><progress aria-label="Items collected" data-v-progress max="${pool.size}"></progress></div>
      </header>
      <div class="uv-main uv-album" data-v-main>
        <div class="uv-banner">
          <div class="uv-pack-icon" data-v-packpile></div>
          <div class="uv-pack-info"><strong data-v-boxes></strong>
            <p>${Math.round(UNIQUE_BOX_CHANCE*100)}% per boss kill · 1 currency + 10 items</p>
            <p class="uv-hint" data-v-notice role="status">Standard packs have a ${Math.round(FOIL_CHANCE*100)}% foil chance.</p>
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
          <div class="uv-tray-top">
            <span class="uv-label" data-v-slotnum></span>
            <h3 data-v-slotname></h3>
            <div data-v-slotactions>
              <button type="button" class="uv-button" data-v-inspectslot>Inspect</button>
              <button type="button" class="uv-button" data-v-sleeveslot>Sleeve</button>
              <button type="button" class="uv-button" data-v-move>Move</button>
              <button type="button" class="uv-button" data-v-unslot title="Return this card to the tray">Remove</button>
            </div>
          </div>
        <aside class="uv-tray" aria-label="Card box and sleeves" data-v-tray>
          <div class="uv-box" data-v-case>
            <button type="button" class="uv-box-art" data-v-deck aria-controls="uv-stash" aria-label="Open card stash"></button>
            <div class="uv-box-nav">
              <button type="button" data-v-priorcard aria-label="Previous loose card">‹</button>
              <span data-v-boxindex></span>
              <button type="button" data-v-boxnext aria-label="Next loose card">›</button>
            </div>
            <strong data-v-boxname></strong><small data-v-boxfinish></small>
            <button type="button" class="uv-button" data-v-sleevebox hidden>Sleeve card</button>
          </div>
          <button type="button" class="uv-back" data-v-caseback hidden>‹ Card box</button>
          <div class="uv-tabs uv-tray-tabs" role="group" aria-label="Binder tools">
            <button type="button" data-v-traycards>Open stash</button>
            <button type="button" data-v-traywear>Sleeves</button>
          </div>
          <div class="uv-wardrobe" data-v-wardrobe hidden></div>
          <div class="uv-runtime" data-v-runtime></div>
        </aside>
        <div class="uv-guide" data-v-guide role="status"></div>
        <div class="uv-list" data-v-list aria-label="Unique items"></div>
        <aside class="uv-stash" id="uv-stash" aria-label="Card stash and collection" data-v-stash hidden>
          <div class="uv-stash-head">
            <h3>Card stash</h3>
            <span data-v-stashcount></span>
            <button type="button" data-v-stashclose aria-label="Close stash">×</button>
          </div>
          <div class="uv-tabs uv-stash-tabs" role="group" aria-label="Collection">
            <button type="button" data-uv-filter="loose">In box</button>
            <button type="button" data-uv-filter="owned">Collected</button>
            <button type="button" data-uv-filter="missing">Missing</button>
            <button type="button" data-uv-filter="all">All</button>
          </div>
          <div class="uv-filter">
            <input type="search" data-v-search placeholder="Find a card, base or modifier…" aria-label="Search collection" autocomplete="off">
            <select data-v-type aria-label="Item type"><option value="">All types</option>${types.map(type=>`<option>${esc(type)}</option>`).join("")}</select>
            <select data-v-stashgroup aria-label="Finish or location">
              <option value="">All finishes</option>
              ${finishes.map(f=>`<option value="${f.id}">${f.name}</option>`).join("")}
              <option value="foil">All foils</option><option value="spares">Duplicates</option><option value="placed">In binder</option>
            </select>
          </div>
          <div class="uv-stash-grid" data-v-owned aria-label="Card stacks"></div>
          <div class="uv-stash-nav">
            <div class="uv-tabs uv-layout" role="group" aria-label="Stash layout"><button type="button" data-v-cards>Cards</button><button type="button" data-v-items>Items</button></div>
            <div class="uv-pages"><button type="button" data-v-prev aria-label="Previous stash page">‹</button><span data-v-range aria-live="polite"></span><button type="button" data-v-next aria-label="Next stash page">›</button></div>
          </div>
          <div class="uv-stash-tools">
            <button type="button" class="uv-button" data-v-exchange>Trade duplicates</button>
            <button type="button" class="uv-button" data-v-odds>Drop rates</button>
          </div>
        </aside>
      </div>
      <section class="uv-rates" data-v-rates hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-return>‹  Collection</button>
          <h3>Drop rates</h3>
        </div>
        <div class="uv-rate-table">
          <p data-v-basis></p>
          <table aria-label="SSE odds per item and per tier">
            <thead><tr><th>Tier</th><th>Price in div</th><th>Cards</th><th>Per item</th><th>Any in tier</th></tr></thead>
            <tbody data-v-bands></tbody>
          </table>
          <p>More expensive items drop less often. These odds apply to new draws in SSE.</p>
          <p>SSE uses matching poe.ninja prices from the last two hours with at least five listings. <span data-v-fallback></span></p>
          <p>Each PoE 2 boss kill has a ${UNIQUE_BOX_CHANCE*100}% chance of a pack. Every 10 minutes SSE runs in PoE 2 mode, including idle time, there’s a separate ${CARD_PACK_CHANCE*100}% chance. Partial intervals carry over between sessions.</p>
          <p>Every pack starts with one currency card. Keep it or sell it for one matching currency. Then draw nine Standard items. Item ten rolls foil at ${packs.map(p=>p.holo+p.special+"% for "+p.name).join(", ")}. Special is included in those odds. Items can repeat. Trade five spare item cards for one item with a ${TRADE_FOIL_CHANCE*100}% foil chance.</p>
          <details><summary>Currency card values and chances</summary>
            <p>Each pays one matching currency. Divine and Mirror chances fall as their cached Exalt value rises. The same bonus odds apply to every SSE pack.</p>
            <table><thead><tr><th>Card</th><th>Orbs</th><th>Per pack</th></tr></thead>
            <tbody data-v-currencyodds></tbody></table>
          </details>
        </div>
      </section>
      <section class="uv-trade" data-v-trade aria-label="Trade duplicates" hidden>
        <div class="uv-result-head">
          <button type="button" class="uv-back" data-v-exit>‹  Collection</button>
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
          <div class="uv-label" data-v-kind></div>
          <span data-v-finish aria-live="polite"></span>
          <button type="button" class="uv-flip" data-v-flipall hidden>${turnIcon}<span>Flip all</span></button>
        </div>
        <div class="uv-compare" data-v-compare role="group" aria-label="Compare card finishes" hidden></div>
        <div class="uv-desk" data-v-desk>
        <div class="uv-presentation">
          <div class="uv-halo" aria-hidden="true"></div>
          <button class="uv-stage" type="button" data-v-stage></button>
          <button type="button" class="uv-flip" data-v-flip>${turnIcon}<span>Flip card</span></button>
        </div>
        <div class="uv-details">
          <div class="uv-result-title" aria-live="polite"><h3 data-v-name></h3><p data-v-base></p><small data-v-rarity></small></div>
          <div class="uv-linehead"><span>Card finishes</span><span data-v-chance>Item 10 chance</span></div>
          <div class="uv-editions" data-v-editions role="group" aria-label="Card finishes">
            ${finishes.map((f,i)=>`<button type="button" data-uv-print="${i}" data-print="${f.id}"><i></i><span>${f.name}</span><small>${f.weight/100}%</small></button>`).join("")}
          </div>
          <div class="uv-note" data-v-note></div>
          <div class="uv-controls">
            <button type="button" class="uv-button uv-open" data-v-place hidden>Add to binder</button>
            <button type="button" class="uv-button" data-v-fitprint hidden>Sleeve card</button>
            <button type="button" class="uv-button" data-v-sellprint hidden>Sell</button>
            <button type="button" class="uv-button" data-v-stats>Show stats</button>
            <button type="button" class="uv-button uv-shimmer" data-v-all>Compare owned</button>
          </div>
        </div>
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
          <div data-v-swap class="uv-currency-desk" hidden></div>
          <div class="uv-sell" data-v-sell hidden>
            <div class="uv-sale-filter">
              <input type="search" data-v-salequery placeholder="Find a card…" aria-label="Find a card to sell" autocomplete="off">
              <select data-v-salegroup aria-label="Cards to show">
                <option value="all">All owned</option><option value="currency">Currency cards</option><option value="spare">Duplicates only</option><option value="binder">In binder</option>
                ${finishes.map((f,i)=>`<option value="${i}">${f.name}</option>`).join("")}
              </select>
              <button type="button" class="uv-button" data-v-spareonly title="Keep one of each finish. Replaces your current selection.">Select spares</button>
            </div>
            <div class="uv-sale-list" data-v-salelist></div>
            <div class="uv-sale-total"><button class="uv-back" type="button" data-v-clearsale>Clear</button>
              <span data-v-estimate aria-live="polite"></span>
              <button type="button" class="uv-button uv-open" data-v-checksale>Review sale</button>
            </div>
            <details class="uv-payout"><summary>How offers work</summary>
              <p>We use recent poe.ninja prices for your league and the Exalt exchange rate. Without a reliable quote, the shop shows a fixed estimate based on the item’s tier.</p>
              <p>Currency cards pay one matching orb. Pack purchases automatically use your available balances. For items, the first 10 market Exalts count in full, then 10% of the rest. We round to 1–500 SSE Exalts per Standard card. Holofoil pays double and Special pays five times as much.</p>
            </details>
          </div>
          <div data-v-reviewshop class="uv-reviewshop" hidden></div>
        </div>
        <footer><div data-v-shopnote role="status"></div><small>Collection only · No in-game currency or trades</small></footer>
      </dialog>
      <dialog class="uv-fitting" data-v-fitting aria-labelledby="uv-fitname" aria-describedby="uv-fithelp">
        <div class="uv-mat">
          <div class="uv-track" data-v-track role="slider" tabindex="0" autofocus aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-describedby="uv-fithelp">
            <div class="uv-underlay" aria-hidden="true"></div>
            <div class="uv-feed" data-v-feed></div>
            <div class="uv-envelope" data-v-envelope></div>
          </div>
        </div>
        <div class="uv-fitting-tools">
          <div class="uv-label">Sleeve card &nbsp; · &nbsp; <span data-v-fitfinish></span></div>
          <h3 id="uv-fitname" data-v-fitname></h3>
          <p id="uv-fithelp" data-v-fithelp></p>
          <div class="uv-fitchoices" data-v-fitchoices role="group" aria-label="Sleeve designs"></div>
          <p data-v-fitstatus role="alert"></p>
          <div class="uv-fitbuttons">
            <button type="button" class="uv-button uv-open" data-v-fitaction>Slide in</button>
            <button type="button" class="uv-button" data-v-fitclose>Cancel</button>
          </div>
        </div>
      </dialog>
      <div class="uv-tip" data-v-tip role="tooltip" id="uv-stats" hidden></div>`;
    wireBinder();
    wireShop();
    find("odds").onclick=()=>showRates(true);
    find("return").onclick=()=>showRates(false);
    find("exchange").onclick=openExchange;
    find("exit").onclick=leaveExchange;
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
    find("flip").onclick=find("flipall").onclick=flipCard;
    find("compare").onclick = event=>{
      if(!view?.comparing || opening)return;
      const choice=event.target.closest("[data-uv-compare]");
      if(!choice)return;
      const sample=view.samples[Number(choice.dataset.uvCompare)];
      view.index=sample.rank;
      compare(false);
    };
    find("editions").onclick = event=>{
      const choice=event.target.closest("[data-uv-print]");
      if (choice && !choice.disabled && view) setFinish(Number(choice.dataset.uvPrint));
    };
    function layout(useCards) {
      if (cards===useCards) return;
      const start=page*pageSize();
      cards=useCards;
      page=Math.floor(start/pageSize());
      paintOwned();
    }
    find("cards").onclick=()=>layout(true);
    find("items").onclick=()=>layout(false);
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
        if(filter==="loose" && find("stashgroup").value==="placed")find("stashgroup").value="";
        paintOwned();
        return;
      }
      const slot=event.target.closest("[data-pocket]");
      if (slot && !view) {
        if (turn) return;
        hideHint();
        const pos=Number(slot.dataset.pocket);
        if (moving!==null) commitPocket(pos,moving);
        else if (pos===pocket && binder.slots.has(pos)) find("inspectslot").click();
        else {
          pocket=pos;
          if(!binder.slots.has(pos) && tray==="sleeves") tray="box";
          paintTray();
        }
        return;
      }
      const row = event.target.closest("[data-uv-id]");
      if (!row) return;
      if (view) { flipCard(); return; }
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
      const sleeved=button || event.target.closest(".uv-draw");
      if(sleeved && !reduced() && sleeved.querySelector(".uv-jacket")) {
        const r=sleeved.getBoundingClientRect();
        sleeved.style.setProperty("--sheet-x",clamp01((event.clientX-r.left)/r.width)*100+"%");
        sleeved.style.setProperty("--sheet-y",clamp01((event.clientY-r.top)/r.height)*100+"%");
      }
      const target=view?.comparing ? find("compare") : button;
      const handled=target?.contains(event.target) && press?.aim(target,event);
      if(button) {
        if(!handled)tilt(button,event);
        surface?.aim(button,event);
      }
    });
    dialog.addEventListener("pointerout",event=>{
      if (view?.comparing) {
        const grid=find("compare");
        if(grid.contains(event.target) && !grid.contains(event.relatedTarget))press?.release(grid);
      }
      const button = event.target.closest("[data-uv-id],[data-uv-compare]");
      const sleeved=button || event.target.closest(".uv-draw");
      if(sleeved && !sleeved.contains(event.relatedTarget)){
        sleeved.style.removeProperty("--sheet-x");
        sleeved.style.removeProperty("--sheet-y");
      }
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
            const owner=model.closest("[data-v-stage],[data-v-list],[data-v-owned],[data-v-compare],[data-v-pack],[data-v-cinema],[data-v-feed]");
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
      else if (fitting) { event.preventDefault(); stopFitting(); }
      else if (opening) { event.preventDefault(); endOpening(); }
      else if (!find("rates").hidden) { event.preventDefault(); showRates(false); }
      else if (exchange) { event.preventDefault(); exchange.review ? reviewTrade(false) : leaveExchange(); }
      else if (view?.comparing) { event.preventDefault(); compare(false); }
      else if (view) { event.preventDefault(); leaveItem(); }
      else if (packRun) {
        event.preventDefault();
        if(packRun.cards && packRun.phase!=="summary")packSummary(packRun);
        else endPack();
      }
      else if (dragging) { event.preventDefault(); releaseGrip(); }
      else if (turn) { event.preventDefault(); drawBinder(); }
      else if (moving!==null) { event.preventDefault(); moving=null; paintTray(); }
      else if (tray==="cards") { event.preventDefault(); closeStash(); }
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
      hideHint();
      for (const img of dialog.querySelectorAll(".uv-model img")) {
        if (img.naturalWidth) nativeSize(img.parentElement,img);
      }
    });
  }

  function leaveCollection() {
    closeShop();
    stopFitting();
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
    snapshot=binder=dragging=moving=null;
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
    if (!force && !changed && snapshot && sameFunds(current.funds,snapshot.funds) && current.sealed===snapshot.sealed && current.next===snapshot.next &&
        current.counts.size===snapshot.counts.size && current.foils===snapshot.foils && current.spares===snapshot.spares &&
        [...current.counts].every(([id,c])=>c.copies===snapshot.counts.get(id)?.copies && c.foil===snapshot.counts.get(id)?.foil && c.versions===snapshot.counts.get(id)?.versions)) return;
    snapshot=current;
    find("boxes").textContent = current.sealed + (current.sealed===1 ? " sealed pack" : " sealed packs");
    find("open").disabled=!current.sealed;
    find("open").textContent=current.queue.size>1?"Choose pack":"Open "+(current.sealed && packFor(current.next)!==packs[0]?packFor(current.next).name:"pack");
    // Show buying power in the same unit as the packs. The wallet still
    // holds the original currencies until the user confirms a purchase.
    const rates=currencyRates(),base=BigInt(rates.divine||SCALE);
    let value=BigInt(current.funds.divine)*base;
    for(const u of units){
      if(u!=="divine" && rates.divine && rates[u])value+=BigInt(current.funds[u])*BigInt(rates[u]);
    }
    const cents=Number(value/(base*BigInt(SCALE/100)));
    find("wallet").innerHTML=shortfall(current.funds)?"":money("divine",cents/100,2);
    find("wallet").title="Spendable in Divines, rounded down · Wallet holds "+fundsText(current.funds);
    if(shop && !shop.confirm) paintShop();
    find("exchange").textContent="Trade duplicates · "+current.spares;
    if(exchange)listSpares();
    const bonusCount=[...currencies.keys()].filter(id=>current.counts.has(id)).length;
    const uniqueCount=current.counts.size-bonusCount;
    find("total").textContent=uniqueCount+" / "+pool.size;
    find("progress").value=uniqueCount;
    find("foils").textContent=current.foils+" foil · "+bonusCount+"/"+currencies.size+" currency";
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
    find(tray==="cards"?"search":"album").focus({preventScroll:true});
  }
  window.SSEVault = { open, refresh, updateTime };
})();
