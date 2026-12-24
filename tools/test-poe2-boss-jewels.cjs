// Offline unit checks. No trade service, window, profile, or game required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {sse:app,shared,take} = require("./page-source.cjs");
const start=app.indexOf("const BOSS_UNID_CACHE =");
const code=take(shared,"cardsEnabled","uniqueTradeKey","CARD_TRADE_INTERVAL","CARD_GAP_INTERVAL","CARD_TRADE_STEP","knownJewel",
  "bossJewelBases","cardCacheReady","cardQuoteUsable","cardCheckPriced","cardTradeDueAt","cardTradeDue","cardUnlisted","cardTradeQuote","packTradeState")+
  app.slice(start,app.indexOf("function ninjaTypes(",start))+`
// A jewel check and its saved price, as a page would use them.
function checkBossJewel(name){const base=bossJewelBases.get(name);if(base)return checkUniqueTrade({name,base,type:"Jewels"},false,false);}
function jewelPriceRow(name){
  loadUniqueQuotes();const q=uniqueQuotes.get(uniqueTradeKey(leagueId(),name)),price=q?.amount?formatAmount(q.amount,q.unit):"";
  return [price||q?.status||"Check",price&&q.status,q?.at?"Checked "+q.at:"",price&&q.url?"data-open-trade":"",
    price&&(q.retryAt||Date.now()-q.at>=BOSS_UNID_TTL)?"Cached":""].join(" ");
}
`;
const calls=[];
// Only automatic Cards lookups may enter the background queue.
{
  const start=app.indexOf("function tradeFetch(");
  const bridge=vm.createContext({window:{chrome:{webview:{}}},webviewJson:msg=>msg});
  vm.runInContext(app.slice(start,app.indexOf("\n}",start)+2),bridge);
  const send=extra=>bridge.tradeFetch("test","test",false,false,extra);
  assert.equal(send({game:"poe2",cardBackground:true}).cardBackground,true);
  assert(!("cardBackground" in send({game:"poe2"})));
  assert.equal(send({game:"poe2",cardPrice:true}).cardPrice,true);
  assert.equal(send({game:"poe2",overlayListings:true}).overlayListings,true);
  assert(!("overlayListings" in send({game:"poe1",overlayListings:true})));
  assert(!("overlayListings" in send({game:"poe2",cardPrice:true})));
  assert(!("cardPrice" in send({game:"poe1",cardPrice:true})));
  assert(!("cardBackground" in send({game:"poe1",cardBackground:true})));
  const rate=vm.createContext({tradeRate:{},paintRateBar(){}});
  vm.runInContext(app.slice(app.indexOf("function applyTradeRate("),app.indexOf("function paintRateBar(")),rate);
  rate.applyTradeRate({route:"search",max:0,waitMs:0});
  assert.equal(rate.rateStatus().chip,"Ready");
  rate.applyTradeRate({route:"fetch",hits:3,max:3,window:10,waitMs:8000,limited:false});
  assert.match(rate.rateStatus().title,/listing fetches/);
  assert.match(rate.rateStatus().chip,/^Fetch /);
  assert.match(rate.rateStatus().title,/Local wait/);
  assert.equal(rate.rateStatus().limited,false);
  rate.applyTradeRate({route:"exchange",waitMs:90000,limited:true});
  assert.equal(rate.rateStatus().limited,true);
  assert.match(rate.rateStatus().title,/Server cooldown/);
  assert.match(rate.rateStatus().chip,/^Server Exchange /);
  rate.applyTradeRate({hits:2,max:15,window:62,readyAt:Date.now()-1,waitMs:0});
  assert.equal(rate.rateStatus().chip,"2/15 · 62s","Legacy rate payload remains unchanged");
}
let game="poe2", league="Conquerors of Wraeclast", paused=false;
let reply, release;
const ctx=vm.createContext({
  state:{poe2CardsEnabled:true},companionVisible:false, clearTimeout:()=>{},
  itemHoverAttr:()=>"",itemIconHtml:()=>"",tradeCurrency:()=>({name:"Exalted Orb"}),
  ui:{view:"econ"}, activeGame:()=>game, leagueId:()=>league, cardLeague:()=>league, farmBossId:()=>"arbiter-of-ash",
  document:{querySelectorAll:()=>[]}, esc:s=>s, tradeUnit:u=>u,
  formatAmount:(v,u)=>v+" "+u, tradeWaiting:()=>paused, tradeRate:{readyAt:0}, showToast:()=>{},
  tradeRateError:()=>false, tradeBlockedError:()=>false,
  tradeFetch:async(name,which,bust,thorough,extra)=>{
    calls.push({name,which,...extra});
    return typeof reply==="function" ? reply() : reply;
  }
});
vm.runInContext(fs.readFileSync("bosses.js","utf8")+
  "\nfunction getBoss(id){return BOSSES.find(b=>b.id===id)}\n"+code+
  "\nthis.items=BOSSES.flatMap(b=>b.uniques);",ctx);
async function verify(){
  const prism="Prism of Belief";
  const bases=vm.runInContext("bossJewelBases",ctx);
  assert.equal(new Set(ctx.items.filter(item=>bases.has(item.name)).map(x=>x.name)).size,11);
  await ctx.checkBossJewel("Morior Invictus");
  paused=true;
  await ctx.checkBossJewel(prism);
  paused=false;
  assert.equal(calls.length,0);
  reply={amount:40,currency:"exalted",listings:2,league};
  await ctx.checkBossJewel(prism);
  reply=()=>new Promise(resolve=>{release=resolve});
  const pending=ctx.checkBossJewel(prism);
  await ctx.checkBossJewel(prism);
  assert.deepEqual(calls.map(c=>[c.name,c.which,c.rarity,c.typeLine,c.category,c.unidentified,c.game,c.exactBase]),
    Array(2).fill([prism,league,"Unique","Diamond","jewel",true,"poe2",true]));
  const prev=league;
  league="Standard";
  release({amount:81,currency:"exalted",league:prev});
  await pending;
  assert.match(ctx.jewelPriceRow(prism),/Check/);
  league=prev;
  assert.match(ctx.jewelPriceRow(prism),/81 exalted/);
  reply={amount:null};
  await ctx.checkBossJewel(prism);
  assert.match(ctx.jewelPriceRow(prism),/No listing/);
  game="poe1";
  await ctx.checkBossJewel(prism);
  assert.equal(calls.length,3);
  const desktop=fs.readFileSync("desktop/Program.cs","utf8");
  assert.ok(desktop.includes('unidFlag ? "false" : "true"'));
  console.log("11 boss jewels passed. Unid-only prices, request guards, league and game isolation.");
}
// Deterministic clock and a new page per launch. No network or user profile.
async function autoChecks() {
  const prism="Prism of Belief", league="Conquerors of Wraeclast";
  const cacheKey="poe2-exile-ledger-boss-unid-v1";
  const readyKey="sse-poe2-card-prices-v2:"+league;
  const store=new Map(), calls=[];
  let now=1800000000000, reply;
  const good=(amount,which=league)=>({league:which, currency:"divine", amount, listings:8,
    url:"https://www.pathofexile.com/trade2/search/poe2/"+encodeURIComponent(which)+"/abc1234"});
  function launch(){
    let timer=null;
    const view=vm.createContext({
      // SSE tells the game's page about a finished check.
      pushCards:refresh=>refresh && view.SSEVault?.refresh(...refresh),
      state:{poe2CardsEnabled:true},game:"poe2", selectedBoss:"arbiter-of-ash", league, companionVisible:true, ui:{view:"econ"},
      window:{chrome:{webview:{}},navigator:{onLine:true}},
      document:{hidden:false,querySelectorAll:()=>[],getElementById:()=>null},
      localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>{assert([cacheKey,"sse-poe2-card-trade-pace-v1",readyKey].includes(k));store.set(k,v)}},
      Date:class extends Date {static now(){return now}},
      setTimeout:(fn,ms)=>{assert.ok(!timer);timer={fn,at:now+ms};return timer},
      clearTimeout:id=>{if(timer===id)timer=null},
      tradeRate:{readyAt:0}, esc:String, itemIconHtml:()=>'',tradeCurrency:()=>({name:'Divine Orb'}), formatAmount:(v,u)=>v+" "+u, tradeUnit:u=>u,
      tradeRateError:e=>e.message.includes("429"),tradeBlockedError:e=>e.message.includes("403"),
      tradeFetch:async(name,which,bust,thorough,extra)=>{
        calls.push({name,which,bust,at:now,...extra});
        if (reply instanceof Error) throw reply;
        return typeof reply==="function" ? reply() : reply;
      }
    });
    vm.runInContext(fs.readFileSync("bosses.js","utf8")+
      "\nfunction getBoss(id){return BOSSES.find(b=>b.id===id)}\n"+
      "function activeGame(){return game} function leagueId(){return league} function cardLeague(){return league} function farmBossId(){return selectedBoss}\n"+
      "function tradeWaiting(){return tradeRate.readyAt>Date.now()}\n"+code,view);
    view.tick=async ms=>{
      const end=now+ms;
      for(let i=0;timer&&timer.at<=end;i++){
        assert.ok(i<15,"Unexpected check loop");
        const t=timer;timer=null;now=t.at;t.fn();await new Promise(resolve=>setImmediate(resolve));
      }
      now=end;
    };
    view.row=(n=prism)=>view.jewelPriceRow(n);
    return view;
  }
  let v=launch();
  reply=good(12);
  for (const stop of ["companion","tab","offline","vault","game","hidden","web"]) {
    v.companionVisible=stop!=="companion";v.ui.view=stop==="tab"?"settings":"econ";
    v.window.navigator.onLine=stop!=="offline";v.document.hidden=stop==="hidden";
    v.game=stop==="game"?"poe1":"poe2";v.window.chrome.webview=stop!=="web";
    v.document.getElementById=()=>({open:stop==="vault"});
    v.scheduleBossUnids();await v.tick(2000);
  }
  assert.equal(calls.length,0);
  v=launch();v.scheduleBossUnids();await v.tick(500);
  v.selectedBoss="xesht";v.scheduleBossUnids();await v.tick(300);v.selectedBoss="arbiter-of-ash";
  v.tradeRate.readyAt=now+8000;
  v.scheduleBossUnids();await v.tick(7900);assert.equal(calls.length,0);
  await v.tick(100);assert.equal(calls.length,0, 'No dashboard trade after the limiter clears');
  await v.checkBossJewel(prism);assert.equal(calls.length,1);
  assert.equal(calls[0].name,prism);assert.equal(calls[0].unidentified,true);
  assert.equal(calls[0].cardBackground,false,"Dashboard checks get priority");
  assert.equal(calls[0].typeLine,"Diamond");assert.equal(calls[0].bust,true);
  assert.match(v.row(),/12 divine/);assert.match(v.row(),/Checked /);assert.match(v.row(),/data-open-trade/);
  assert.doesNotMatch(v.row(),/Check trade/);
  await v.checkBossJewel(prism);
  assert.equal(calls.at(-1).bust,true);
  assert.equal(JSON.parse(store.get(cacheKey)).length,1,"Manual refresh must replace the same Unid quote");
  v=launch();assert.match(v.row(),/12 divine/);assert.doesNotMatch(v.row(),/Check trade/);
  v.scheduleBossUnids();await v.tick(599999);assert.equal(calls.length,2);
  reply=new Error("429");await v.tick(1);assert.equal(calls.length,2,"Expiry must not trigger a trade");
  await v.checkBossJewel(prism);assert.equal(calls.length,3);
  assert.match(v.row(),/12 divine/);assert.match(v.row(),/Cached/);assert.match(v.row(),/Rate limited/);
  v.league="Standard";assert.match(v.row(),/Check/);
  v.scheduleBossUnids();await v.tick(59000);assert.equal(calls.length,3);
  let release;
  reply=()=>new Promise(resolve=>{release=resolve});await v.tick(1000);
  assert.equal(calls.length,3);const pending=v.checkBossJewel(prism);
  assert.equal(calls.length,4);assert.equal(calls[3].which,"Standard");
  v.scheduleBossUnids();await v.tick(15000);assert.equal(calls.length,4);
  v.league=league;v.selectedBoss="simulacrum";v.scheduleBossUnids();
  release(good(31,"Standard"));await pending;
  assert.match(v.row(),/12 divine/);assert.doesNotMatch(v.row(),/31 divine/);
  reply=good(27);await v.tick(1000);assert.equal(calls.length,4);await v.checkBossJewel("Megalomaniac");assert.equal(calls.at(-1).name,"Megalomaniac");
  await v.tick(4500);assert.equal(calls.length,5);
  await v.tick(1500);assert.equal(calls.length,5);await v.checkBossJewel("Voices");assert.equal(calls.at(-1).name,"Voices");assert.equal(calls.length,6);
  v.companionVisible=false;v.scheduleBossUnids();await v.tick(610000);assert.equal(calls.length,6);
  v.companionVisible=true;v.selectedBoss="arbiter-of-ash";v.scheduleBossUnids();
  reply=new Error("403");await v.tick(1000);assert.equal(calls.length,6);await v.checkBossJewel(prism);assert.equal(calls.length,7);
  await v.tick(610000);assert.equal(calls.length,7,"No automatic retries when blocked");
  reply=good(53);await v.checkBossJewel(prism);
  assert.equal(calls.at(-1).bust,true);assert.match(v.row(),/53 divine/);
  reply={league,listings:0,url:""};await v.checkBossJewel(prism);
  assert.match(v.row(),/53 divine/);assert.match(v.row(),/Cached/);
  reply={league,listings:0,url:good(1).url};await v.tick(600000);assert.equal(calls.length,9);await v.checkBossJewel(prism);
  assert.match(v.row(),/No listing/);assert.doesNotMatch(v.row(),/53 divine/);
  v.scheduleBossUnids();await v.tick(30000);assert.equal(calls.length,10);
  // Dashboard Voices quotes are reusable in Cards after a restart. Expiry,
  // no listings and a different league must not erase or misapply the price.
  const voice={name:"Voices",type:"Jewels",base:"Sapphire"};
  now+=7200000;
  v=launch();v.ui.view="cards";v.showToast=()=>{};
  assert.doesNotMatch(v.row("Voices"),/27 divine/);
  assert.equal(v.cardTradeQuote(voice).amount,27);
  await v.checkUniqueTrade(voice,false,true);
  assert.equal(calls.at(-1).name,"Voices");
  assert.equal(calls.at(-1).unidentified,true);
  assert.equal(calls.at(-1).typeLine,"Sapphire");
  assert.equal(calls.at(-1).bust,true);
  assert.equal(v.cardTradeQuote(voice).amount,27);
  v=launch();v.ui.view="cards";v.showToast=()=>{};
  assert.equal(v.cardTradeQuote(voice).amount,27);
  v.league="Standard";
  assert.equal(v.cardTradeQuote(voice),undefined);
  reply=good(311,"Standard");await v.checkUniqueTrade(voice,false,true);
  assert.equal(v.cardTradeQuote(voice),undefined,"Switching leagues or restarting must not bypass pacing");
  await v.tick(10000);await v.checkUniqueTrade(voice,false,true);
  assert.equal(v.cardTradeQuote(voice).amount,311);
  v.league=league;
  await v.tick(3600000);reply=good(57);await v.checkUniqueTrade(voice,false,true);
  assert.equal(v.cardTradeQuote(voice).amount,57);
  await v.tick(3600000);reply=new Error("429");await v.checkUniqueTrade(voice,false,true);
  v=launch();
  assert.equal(v.cardTradeQuote(voice).amount,57);
  v.game="poe1";
  assert.equal(v.cardTradeQuote(voice),undefined);
  store.set(cacheKey,"bad JSON");v=launch();assert.match(v.row(),/Check/);
  store.set(cacheKey,JSON.stringify([{league,name:prism,unit:"divine",amount:20,at:now,url:"https://example.com/"}]));
  v=launch();assert.doesNotMatch(v.row(),/data-open-trade/);
  v.localStorage.setItem=()=>{throw Error("Storage full")};
  reply=good(2);await v.checkBossJewel(prism);assert.match(v.row(),/2 divine/);
  console.log("Manual jewel checks, restart cache, expiry, rate limits, hidden views and two-jewel selection passed.");

  // Outside the pack gate, viewed jewels still check on demand only.
  // A valid empty search is cached for the same hour.
  const data={window:{}};
  vm.runInNewContext(fs.readFileSync("unique-vault-data.js","utf8"),data);
  const jewels=Array.from(data.window.SSEUniqueCatalog).filter(item=>item.type==="Jewels");
  const expected=jewels.map(x=>x.name+"/"+x.base).sort();
  const key=c=>c.name+"/"+c.typeLine;
  store.clear();calls.length=0;
  v=launch();v.ui.view="cards";
  const hour=3600000;
  const inspect=item=>v.checkUniqueTrade(item,true,true);
  v.scheduleBossUnids();await v.tick(hour*2);
  assert.equal(calls.length,0);
  v.ui.inspect=true;await inspect(voice);v.ui.inspect=false;
  v.tradeRate.readyAt=now+15000;await inspect(voice);await v.tick(15000);
  await inspect({type:"Jewels",name:"Voices",base:"Diamond"});
  await inspect({type:"Body Armours",name:"Temporalis",base:"Silk Robe"});
  assert.equal(calls.length,0);
  reply=()=>good(calls.length);
  for(const item of jewels){
    await inspect(item);
    assert.equal(v.cardTradeDue(item),false);
    await inspect(item);await v.tick(calls.length%3?10000:300000);
  }
  assert.deepEqual(calls.map(key).sort(),expected);
  assert(calls.every(c=>c.unidentified && c.exactBase && !c.bust && c.category==="jewel"));
  const spectrum=jewels.filter(x=>x.name==="Grand Spectrum");
  assert.equal(new Set(spectrum.map(item=>v.cardTradeQuote(item).amount)).size,3);
  const old=v.cardTradeQuote(voice).amount;
  v=launch();v.ui.view="cards";
  const voiceCheckedAt=calls.find(call=>call.name===voice.name).at;
  await v.tick(hour-(now-voiceCheckedAt)-1);
  await inspect(voice);
  assert.equal(calls.length,jewels.length);
  await v.tick(1);
  assert.equal(v.cardTradeDue(voice),true);
  assert.equal(calls.length,jewels.length,"Expiry alone must never request prices");
  reply={league,url:good(1).url,listings:0};
  await inspect(voice);
  assert.equal(calls.length,jewels.length+1);
  assert.equal(v.cardTradeQuote(voice).amount,old);
  v=launch();v.ui.view="cards";
  await v.tick(hour-1);await inspect(voice);
  assert.equal(calls.length,jewels.length+1);
  await v.tick(hour);assert.equal(calls.length,jewels.length+1);
  reply=good(.5);
  await inspect(voice);
  assert.equal(v.cardTradeQuote(voice).amount,.5);
  assert.equal(calls.length,jewels.length+2);
  v.game="poe1";await v.tick(hour);await inspect(voice);
  v.game="poe2";v.window.navigator.onLine=false;await inspect(voice);
  v.window.navigator.onLine=true;v.document.hidden=true;await inspect(voice);
  assert.equal(calls.length,jewels.length+2);
  console.log("Card price checks passed for "+jewels.length+" jewels, including one-hour expiry and cached empty searches.");

  // Reveal-all must pace different gaps, coalesce repeats and stop when
  // the player leaves Cards. Ordinary gear can be listed identified.
  const catalog=data.window.SSEUniqueCatalog;
  const palm=catalog.find(x=>x.id==="Palm_of_the_Dreamer");
  const sash=catalog.find(x=>x.id==="The_Gnashing_Sash");
  const setupCards=()=>{
    const tab=launch();
    tab.ui.view="cards";
    tab.window.SSEUniqueCatalog=catalog;
    const start=app.indexOf("function tradeCategory(");
    vm.runInContext(app.slice(start,app.indexOf("\n}",start)+2),tab);
    return tab;
  };
  store.clear();calls.length=0;v=setupCards();
  const pull=item=>v.queueCardTrade(item,()=>true);
  // A reserved slot delays the automatic pass, not a manual lookup.
  v.tradeRate.cardReadyAt=now+30000;
  reply=good(7);
  pull(palm);await v.tick(9999);
  assert.equal(calls.length,0);
  await v.checkUniqueTrade(sash,false,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].cardBackground,false);
  await v.tick(20000);assert.equal(calls.length,1);
  await v.tick(1);assert.equal(calls.length,2);
  assert.equal(calls[1].cardBackground,true);
  store.clear();calls.length=0;v=setupCards();
  reply=()=>{v.tradeRate.cardReadyAt=now+20000;throw Error("Trade cooldown");};
  pull(palm);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(v.packTradeState(palm).status,"Waiting for trade");
  assert(!v.cardTradeQuote(palm));
  reply=good(7);pull(sash);await v.tick(19999);
  assert.equal(calls.length,1);
  await v.tick(1);assert.equal(calls.length,2,"Local deferral doesn't impose a 429 penalty");
  store.clear();calls.length=0;v=setupCards();
  pull(palm);pull(palm);pull(sash);
  await new Promise(resolve=>setImmediate(resolve));
  await v.tick(9999);
  assert.equal(calls.length,1);
  assert.equal(calls[0].category,"weapon.sceptre");
  assert.equal(calls[0].unidentified,undefined);
  assert.equal(calls[0].exactBase,true);
  assert.equal(v.cardTradeQuote(palm).amount,7);
  await v.tick(1);
  assert.deepEqual(calls.map(key),["Palm of the Dreamer/Shrine Sceptre","The Gnashing Sash/Wide Belt"]);
  v=setupCards();
  assert.equal(v.cardTradeQuote(palm).amount,7);
  pull(palm);await v.tick(hour);
  assert.equal(calls.length,2);
  reply={league,listings:0,url:good(1).url};
  pull(palm);pull(sash);await new Promise(resolve=>setImmediate(resolve));
  v.ui.view="econ";v.scheduleBossUnids();
  v.ui.view="cards";await v.tick(8000);pull(palm);
  assert.equal(calls.length,3);
  assert.equal(v.cardTradePending(sash),false);
  assert.equal(v.cardTradeQuote(palm).amount,7);
  v=setupCards();
  assert.equal(v.cardTradeDue(palm),false);
  assert.equal(v.cardTradeQuote(palm).amount,7);
  v.league="Standard";
  assert.equal(v.cardTradeQuote(palm),undefined);
  console.log("Revealed card queue, trade categories, throttling, cache isolation and last price passed.");
  // Use the real Cards gate against a synthetic full catalogue, with six
  // omitted prices, one empty response and a later poe.ninja recovery.
  store.clear();calls.length=0;
  const missing=["Belmunds_Bane",palm.id,"Split_Personality",sash.id,"Trampletoe","Voices"];
  const packView=()=>{
    const tab=setupCards();
    tab.window.SSECardEdition=data.window.SSECardEdition;
    vm.runInContext(take(shared,"ninjaUniqueType"),tab);
    const tables={};
    for(const item of catalog){
      // Nobody sells these two either, but their drops are paused.
      if(missing.includes(item.id) || ["Wylunds_Stake","Blessed_Bonds"].includes(item.id))continue;
      const category=tab.ninjaUniqueType(item.type)||"UniqueWeapons";
      (tables[category]??=[]).push({name:item.name,baseType:item.base,divine:1,listings:15});
    }
    tab.prices={tables,league,fetchedAt:now,exaltedPerDivine:150};
    vm.runInContext(take(shared,"hourStamp","ninjaNextAt"),tab);
    vm.runInContext((fs.readFileSync("unique-vault-logic.js","utf8")+"\n"+fs.readFileSync("unique-vault.js","utf8")).replace("window.SSEVault = { open, refresh, updateTime };",
      'const nodes={};dialog={isConnected:true,querySelector:key=>nodes[key]??={matches(){return true}}};snapshot={sealed:2,queue:new Map([["standard",{}]]),next:{seed:1}};'+
      'loadCatalog();packRun={phase:"sealed"};window.gate={ready:updatePackLock,offerFor,find,view:checkCardPrice,background(){dialog=null;refresh()},get market(){return market}};'),tab);
    return tab;
  };
  // A previous installation's ready flag and fresh-looking prices must
  // not bypass the one-time update or skip a missing trade price.
  store.set("sse-poe2-card-prices-ready-v1:"+league,"1");
  store.set(cacheKey,JSON.stringify([{name:palm.name,base:palm.base,league,unique:true,unit:"divine",amount:3,at:now-1000}]));
  v=packView();
  v.prices.fetchedAt=now-1000;
  assert(!v.window.gate.ready());
  assert.equal(v.window.gate.find("tradebar").value,0);
  assert.equal(v.window.gate.offerFor(palm,0).ticks,0,"No stale payout on upgrade");
  assert.equal(calls.length,0,"No gap lookups against the previous snapshot");
  assert.equal(store.get(readyKey),String(now));
  v.prices.fetchedAt=now;
  const complete=v.prices.tables;
  v.prices.tables={UniqueWeapons:complete.UniqueWeapons};
  assert.equal(v.window.gate.ready(),false);
  assert.equal(calls.length,0,"A partial feed must not trigger a catalogue sweep");
  v.prices.tables=complete;
  const begin=now;
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const ready=()=>v.window.gate.ready();
  reply=()=>calls.at(-1).name==="Voices"?{league,listings:0,url:good(1).url}:good(70);
  assert(!ready());assert(!ready());await flush();
  assert.equal(v.window.gate.market.gaps.size,6);
  for(const id of ["Wylunds_Stake","Blessed_Bonds"]){
    const card=catalog.find(item=>item.id===id),{market,offerFor}=v.window.gate;
    assert(market.paused.has(id) && !market.gaps.has(card) && !market.items.has(id),"A paused card needs no trade check");
    assert.equal(offerFor(card,0).amount,2,"An owned copy keeps its standard offer");
  }
  assert.equal(v.window.gate.offerFor(palm,0).ticks,0,"Pending trade still has the old price");
  assert.equal(v.window.gate.find("tear").disabled,true);
  assert.equal(v.window.gate.find("tear").textContent,"Pack sealed");
  assert.equal(calls[0].name,"Belmund's Bane");
  assert.equal(calls[0].cardBackground,true,"Missing pack prices yield to manual checks");
  await v.tick(9999);assert.equal(calls.length,1);
  await v.tick(10001);assert.equal(calls.length,3);
  v=packView();assert(!ready()); // Persist prices AND the pause on restart.
  await v.tick(299999);
  assert.equal(calls.length,3);
  await v.tick(20001);
  assert.deepEqual(calls.map(c=>c.at-begin),[0,10000,20000,320000,330000,340000]);
  assert.equal(new Set(calls.map(key)).size,6);
  assert(!ready());
  assert.equal(v.window.gate.find("nextodds").textContent,"After first check");
  assert.equal(v.window.gate.find("nexttrade").textContent,"05:00");
  const source=fs.readFileSync("unique-vault.js","utf8");
  assert.doesNotMatch(source,/priceMeter|paintPriceMeter|data-v-(?:packprices|wrapprices|checknow)/);
  assert.equal(source.match(/<progress data-v-tradebar/g).length,1);
  // Five of six are priced. Voices had its first of two looks, which counts half.
  assert.equal(v.window.gate.find("tradebar").value,91);
  assert.equal(v.window.gate.find("checkcount").textContent,"91%");
  assert.equal(v.window.gate.market.items.get("Belmunds_Bane").weight,6.93);
  assert(v.window.gate.offerFor(palm,0).ticks>0,"A fresh quote can be sold");
  await v.tick(299999);assert(!ready());assert.equal(calls.length,6);
  reply=good(12);await v.tick(1);assert(!ready());await flush();
  assert(ready());assert(ready());assert.equal(calls.length,7);
  assert.equal(v.window.gate.find("checkcount").textContent,"✓");
  assert.equal(v.window.gate.find("tradebar").value,100);
  assert.equal(v.window.gate.find("nexttrade").textContent,"3:49:20");
  assert.equal(v.window.gate.find("nextodds").textContent,v.window.gate.find("nextninja").textContent);
  assert.equal(store.get(readyKey),"ready");
  assert.equal(v.window.gate.find("tear").disabled,false);
  assert.equal(v.window.gate.find("tear").textContent,"Tear open");
  assert.equal(calls.at(-1).name,"Voices");assert(calls.at(-1).unidentified);
  v=packView();assert(ready());assert.equal(calls.length,7);
  await v.tick(begin+hour-now);
  assert(ready());assert.equal(calls.length,7);
  const dagger=catalog.find(item=>item.id==="Belmunds_Bane");
  v.window.gate.view(dagger);v.window.gate.view(palm);
  assert.equal(calls.length,7,"Pulling a gap never schedules an early refresh");
  await v.tick(3*hour-1);
  v.prices.fetchedAt=now;
  assert(ready());assert.equal(calls.length,7);
  await v.tick(1);v.tradeRate.readyAt=now+85000;
  assert(ready(),"Only initial prices may block packs");
  v.prices.tables={...v.prices.tables,UniqueWeapons:[...v.prices.tables.UniqueWeapons,
    {name:dagger.name,baseType:dagger.base,listings:12,divine:4}]};
  assert(ready());assert.equal(v.window.gate.market.items.get(dagger.id).divine,4);
  await v.tick(85000);
  assert.equal(calls.length,7,"A restored listing cancels the scheduled check");
  v.ui.view="settings";v.companionVisible=false;v.document.hidden=true;
  reply=good(9);v.window.gate.background();await flush();
  assert.equal(calls.length,8);assert.equal(calls.at(-1).name,palm.name);
  assert(calls.at(-1).at-begin>=4*hour);
  assert.equal(v.cardTradeQuote(palm).amount,9);
  v.state.poe2CardsEnabled=false;v.scheduleBossUnids();await v.tick(400000);
  assert.equal(calls.length,8,"Opt-out cancels the remaining automatic prices");
  v=packView();v.prices.tables={};
  assert(ready(),"The completed pass survives a restart with the feed down");
  v.league="Standard";
  assert(!ready(),"A new league needs its own initial pass");
  console.log("First pack pass, complete feed, pacing, empty retry, four-hour refresh, opt-out and tier change passed.");

  // Reproduce the three unresolved rows on the mat. On an exact Unid
  // search the desktop reports a hidden name as the base, e.g. "Ruby".
  store.clear();calls.length=0;
  const gapCard=id=>catalog.find(item=>item.id===id);
  const split=gapCard("Split_Personality"), boots=gapCard("Trampletoe");
  const seedRows=[dagger,palm,sash].map(({name,base})=>({name,base,league,unique:true,unit:"divine",amount:13,at:now}));
  const due=now-4*hour-1000;
  seedRows.push({name:voice.name,base:voice.base,league,unit:"divine",amount:518,at:due});
  store.set(cacheKey,JSON.stringify(seedRows));
  v=packView();
  const retryStart=now;
  reply=()=>{
    const c=calls.at(-1);
    if(c.name===split.name)return {...good(59),name:"Ruby",listings:4};
    if(c.name===boots.name)return {league,name:boots.name,listings:0,url:good(1).url};
    return {...good(521),name:"Sapphire"};
  };
  assert(!ready());assert.equal(v.window.gate.find("tradebar").value,50);
  await flush();await v.tick(20000);
  assert.deepEqual(calls.map(c=>c.name),[split.name,boots.name,voice.name]);
  assert(calls.every(c=>c.bust && c.exactBase));
  assert(calls[0].unidentified && calls[2].unidentified);
  assert.equal(calls[0].corrupted,undefined);
  assert.equal(v.cardTradeQuote(split).amount,59);
  assert.equal(v.cardTradeQuote(voice).amount,521);
  assert(!ready());assert.equal(v.window.gate.find("tradebar").value,91);
  assert.equal(v.window.gate.find("checkstate").textContent,"First price check");
  v=packView();assert(!ready());await v.tick(299999);
  assert.equal(calls.length,3);
  reply={...good(5),name:boots.name,currency:"chance",offers:[{amount:5,currency:"chance"},{amount:3,currency:"divine"}]};
  await v.tick(1);assert(!ready());await flush();assert(ready());
  assert.deepEqual(calls.map(c=>c.at-retryStart),[0,10000,20000,320000]);
  const retry=calls.at(-1);
  assert.equal(retry.name,boots.name);
  assert.equal(retry.category,"armour.boots");
  assert.equal(retry.exactBase,false);
  assert(retry.bust,"A scheduled retry must bypass the longer desktop cache");
  assert.equal(v.cardTradeQuote(boots).amount,3);
  assert.equal(v.window.gate.market.items.get(boots.id).divine,3);
  // Neither the wrong hidden base, a link to another league, nor an
  // unsuccessful search can satisfy the initial check or change its key.
  store.clear();calls.length=0;v=setupCards();
  for(const invalid of [
    {...good(98),name:"Sapphire"},
    {...good(98),name:"Ruby",url:good(98,"Standard").url},
    {...good(98),name:"Grand Spectrum"},
    {league,listings:0,url:""}
  ]){
    reply=invalid;
    await v.checkUniqueTrade(split,true,true,true);
    assert(!v.cardTradeQuote(split));assert(!v.packTradeState(split).priced);
    assert.notEqual(v.packTradeState(split).status,"No listing");
    await v.tick(300000);
  }
  reply={...good(61),name:"Ruby"};
  await v.checkUniqueTrade(split,true,true,true);
  assert.equal(calls.length,5);
  assert(calls.every(c=>c.name===split.name && c.exactBase && c.typeLine==="Ruby" && c.unidentified));
  assert.equal(v.cardTradeQuote(split).amount,61);
  assert(!v.cardTradeQuote(spectrum.find(item=>item.base==="Ruby")));
  console.log("Base-only jewel listings, exact identity, empty gear retry and real cooldowns passed.");

  // Simulate the last stalled price. Empty online results alone are not
  // evidence of an unlisted item, nor is an incomplete all-seller reply.
  store.clear();calls.length=0;
  const quoted=[dagger,palm,sash,voice,split].map(({name,base})=>
    ({name,base,league,unique:true,unit:"divine",amount:12,at:now}));
  store.set(cacheKey,JSON.stringify(quoted));
  const empty={league,name:boots.name,listings:0,url:good(1).url};
  reply=empty;v=packView();
  assert(!ready());await flush();
  assert(!ready());assert(!calls.at(-1).includeOffline);
  await v.tick(300000);assert(!ready());await flush();
  assert(calls.at(-1).includeOffline);assert(!ready());
  reply={...empty,confirmedEmpty:true};
  await v.tick(300000);assert(!ready());await flush();
  assert(ready(),"Confirmed empty across all sellers completes the first pass");
  assert(v.cardUnlisted(boots));
  assert(!v.window.gate.market.items.has(boots.id));
  assert(calls.at(-1).includeOffline && !calls.at(-1).exactBase);
  v=packView();assert(ready());assert(v.cardUnlisted(boots));
  assert(!v.cardTradeDue(boots,true));await v.tick(4*hour-1);
  assert(!v.cardTradeDue(boots,true));await v.tick(1);
  assert(v.cardTradeDue(boots,true));
  v.prices.fetchedAt=now;
  reply=()=>({...good(calls.at(-1).name===boots.name?70:12),name:calls.at(-1).name});
  const lastAttempt=calls.length;
  assert(ready(),"The scheduled check must not relock the pack");
  await flush();await v.tick(340000);
  assert(calls.slice(lastAttempt).some(c=>c.name===boots.name && c.includeOffline),"Retry the expired exclusion automatically");
  assert(ready());assert(!v.cardUnlisted(boots));
  assert.equal(v.window.gate.market.items.get(boots.id).divine,70);
  console.log("Confirmed empty, exclusion, restart, four-hour retry and relisting passed.");

  // An item can be listed without one price a card can use. Two full
  // answers finish the check. A listing that couldn't be read never does.
  for(const old of [undefined,{unit:"divine",amount:9,at:now-1}]){
    store.clear();calls.length=0;
    store.set(cacheKey,JSON.stringify([...quoted.map(row=>({...row,at:now})),
      ...(old?[{name:boots.name,base:boots.base,league,unique:true,...old}]:[])]));
    const listed={league,name:boots.name,listings:4,url:good(1).url};
    reply=listed;v=packView();v.prices.fetchedAt=now;
    for(let i=0;i<3;i++){assert(!ready());await flush();await v.tick(300000);}
    assert.equal(calls.length,3);assert(!v.cardUnlisted(boots));assert(!v.packTradeState(boots).looked,"An unread listing is no answer");
    reply={...listed,unpriced:true};
    assert(!ready());await flush();
    assert(!ready());assert(v.packTradeState(boots).looked);assert(!v.cardUnlisted(boots));
    assert.equal(v.packTradeState(boots).status,"No usable price");
    assert(v.window.gate.market.items.has(boots.id),"One look must not change the draws");
    await v.tick(300000);assert(!ready());await flush();
    assert(calls.at(-1).includeOffline,"The second look asks every seller");
    assert(ready(),"No usable price from any seller completes the first pass");
    assert(v.cardUnlisted(boots) && !v.window.gate.market.items.has(boots.id));
    assert.equal(v.cardTradeQuote(boots)?.amount,old?.amount,"An older price stays for owned copies");
    const looks=calls.length;
    v=packView();assert(ready());await flush();await v.tick(300000);assert(ready());await flush();
    assert.equal(calls.length,looks,"No more five-minute retries");
    await v.tick(4*hour);v.prices.fetchedAt=now;
    reply=()=>({...good(calls.at(-1).name===boots.name?70:12),name:calls.at(-1).name});
    assert(ready());await flush();await v.tick(340000);assert(ready());
    assert(!v.cardUnlisted(boots));assert.equal(v.window.gate.market.items.get(boots.id).divine,70);
  }
  console.log("Listings without a usable price leave the draws, stop retrying and return with a price.");

  // A 429 must pause every card, including manual retries and restarts.
  store.clear();calls.length=0;
  v=packView();
  reply=()=>{v.tradeRate.readyAt=now+420000;throw Error("429");};
  assert(!ready());await flush();assert.equal(calls.length,1);
  v=packView();reply=good(5);assert(!ready());
  await v.tick(419999);assert.equal(calls.length,1);
  await v.tick(1);assert.equal(calls.length,2);
  assert.equal(calls[1].at-calls[0].at,420000);
  console.log("Longer trade cooldown survives restarting Cards.");

  // These four have exact listings. Looking at every item must not add
  // any work ahead of the real gaps, even with an empty collection.
  store.clear();calls.length=0;
  store.set(readyKey,"ready");
  v=packView();
  for(const name of ["Controlled Metamorphosis","Flesh Crucible","Heroic Tragedy","Undying Hate"]){
    const item=catalog.find(c=>c.name===name);
    v.window.gate.view(item);
    assert.equal(v.window.gate.market.items.get(item.id).divine,1);
    assert(!v.cardTradePending(item));
  }
  assert.equal(calls.length,0);
  reply=()=>{if(calls.length===1)throw Error("timed out");return good(8)};
  assert(ready());await flush();
  assert(!v.packTradeState(dagger).priced);
  assert(v.packTradeState(palm).queued && !v.packTradeState(palm).pending);
  await v.tick(300000);assert(ready());
  await v.tick(350000);assert(ready());await flush();
  assert.equal(calls.length,7);
  assert.equal(calls.at(-1).name,dagger.name);
  for(const id of missing)assert(v.packTradeState(gapCard(id)).priced);
  await v.tick(4*hour);v.prices.fetchedAt=now;
  v.window.gate.background();await flush();await v.tick(350000);
  assert.deepEqual(calls.slice(7).map(c=>c.name).sort(),missing.map(id=>gapCard(id).name).sort());
  console.log("All listed jewels stay visible. Every gap rechecks after four hours and a timeout retries sooner.");
}

verify().then(autoChecks).catch(error=>{console.error(error);process.exitCode=1;});
