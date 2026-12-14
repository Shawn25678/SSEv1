// Offline unit checks. No trade service, window, profile, or game required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const app = fs.readFileSync("app.js","utf8");
const start=app.indexOf("const bossJewelBases =");
const code=app.slice(start,app.indexOf("function renderDash()",start));
const calls=[];
let game="poe2", league="Conquerors of Wraeclast", paused=false;
let reply, release;
const ctx=vm.createContext({
  companionVisible:false, clearTimeout:()=>{},
  itemHoverAttr:()=>"",itemIconHtml:()=>"",tradeCurrency:()=>({name:"Exalted Orb"}),
  ui:{view:"dash"}, activeGame:()=>game, leagueId:()=>league, farmBossId:()=>"arbiter-of-ash",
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
  const rows=ctx.items.filter(item=>ctx.bossJewelTile(item,"tile"));
  assert.equal(new Set(rows.map(x=>x.name)).size,11);
  for(const row of rows){
    const html=ctx.bossJewelTile(row,"tile");
    assert.match(html,/class="drop-meta">tile [\s\S]*data-jewel-side="Unid"/);
    assert.doesNotMatch(html,/data-jewel-side="ID"|data-jewel-check="id"|jewel-prices|Check trade/);
    assert.equal((html.match(/data-jewel-side=/g)||[]).length,1);
  }
  assert.equal(calls.length,0);
  assert.equal(ctx.bossJewelTile({name:"Morior Invictus"}, "tile"),"");
  await ctx.checkBossJewel("Morior Invictus");
  await ctx.checkBossJewel("Against the Darkness");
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
  assert.equal(ctx.bossJewelTile({name:prism}, "tile"),"");
  assert.equal(calls.length,3);
  const desktop=fs.readFileSync("desktop/Program.cs","utf8");
  assert.ok(desktop.includes('unidFlag ? "false" : "true"'));
  console.log("11 boss jewel tiles passed. Unid-only prices, request guards, league and game isolation.");
}
// Deterministic clock and a new page per launch. No network or user profile.
async function autoChecks() {
  const prism="Prism of Belief", league="Conquerors of Wraeclast";
  const cacheKey="poe2-exile-ledger-boss-unid-v1";
  const store=new Map(), calls=[];
  let now=1800000000000, reply;
  const good=(amount,which=league)=>({league:which, currency:"divine", amount, listings:8,
    url:"https://www.pathofexile.com/trade2/search/poe2/"+encodeURIComponent(which)+"/abc1234"});
  function launch(){
    let timer=null;
    const view=vm.createContext({
      game:"poe2", selectedBoss:"arbiter-of-ash", league, companionVisible:true, ui:{view:"dash"},
      window:{chrome:{webview:{}},navigator:{onLine:true}},
      document:{hidden:false,querySelectorAll:()=>[],getElementById:()=>null},
      localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>{assert.equal(k,cacheKey);store.set(k,v)}},
      Date:class extends Date {static now(){return now}},
      setTimeout:(fn,ms)=>{assert.ok(!timer);timer={fn,at:now+ms};return timer},
      clearTimeout:id=>{if(timer===id)timer=null},
      tradeRate:{readyAt:0}, esc:String, itemIconHtml:()=>'',tradeCurrency:()=>({name:'Divine Orb'}), formatAmount:(v,u)=>v+" "+u, tradeUnit:u=>u,
      tradeRateError:e=>e.message.includes("429"),tradeBlockedError:e=>e.message.includes("403"),
      tradeFetch:async(name,which,bust,thorough,extra)=>{
        calls.push({name,which,bust,...extra});
        if (reply instanceof Error) throw reply;
        return typeof reply==="function" ? reply() : reply;
      }
    });
    vm.runInContext(fs.readFileSync("bosses.js","utf8")+
      "\nfunction getBoss(id){return BOSSES.find(b=>b.id===id)}\n"+
      "function activeGame(){return game} function leagueId(){return league} function farmBossId(){return selectedBoss}\n"+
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
    v.companionVisible=stop!=="companion";v.ui.view=stop==="tab"?"econ":"dash";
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
  await v.tick(100);assert.equal(calls.length,1);
  assert.equal(calls[0].name,prism);assert.equal(calls[0].unidentified,true);
  assert.equal(calls[0].typeLine,"Diamond");assert.equal(calls[0].bust,false);
  assert.match(v.row(),/12 divine/);assert.match(v.row(),/Checked /);assert.match(v.row(),/data-open-trade/);
  assert.doesNotMatch(v.row(),/Check trade|data-jewel-side="ID"/);
  await v.checkBossJewel(prism);
  assert.equal(calls.at(-1).bust,true);
  assert.equal(JSON.parse(store.get(cacheKey)).length,1,"Manual refresh must replace the same Unid quote");
  v=launch();assert.match(v.row(),/12 divine/);assert.doesNotMatch(v.row(),/Check trade|data-jewel-side="ID"/);
  v.scheduleBossUnids();await v.tick(599999);assert.equal(calls.length,2);
  reply=new Error("429");await v.tick(1);assert.equal(calls.length,3);
  assert.match(v.row(),/12 divine/);assert.match(v.row(),/Cached/);assert.match(v.row(),/Rate limited/);
  v.league="Standard";assert.match(v.row(),/Check/);
  v.scheduleBossUnids();await v.tick(59000);assert.equal(calls.length,3);
  let release;
  reply=()=>new Promise(resolve=>{release=resolve});await v.tick(1000);
  assert.equal(calls.length,4);assert.equal(calls[3].which,"Standard");
  v.scheduleBossUnids();await v.tick(15000);assert.equal(calls.length,4);
  v.league=league;v.selectedBoss="simulacrum";v.scheduleBossUnids();
  release(good(31,"Standard"));await v.tick(0);await new Promise(resolve=>setImmediate(resolve));
  assert.match(v.row(),/12 divine/);assert.doesNotMatch(v.row(),/31 divine/);
  reply=good(27);await v.tick(1000);assert.equal(calls.at(-1).name,"Megalomaniac");
  await v.tick(4500);assert.equal(calls.length,5);
  await v.tick(1500);assert.equal(calls.at(-1).name,"Voices");assert.equal(calls.length,6);
  v.companionVisible=false;v.scheduleBossUnids();await v.tick(610000);assert.equal(calls.length,6);
  v.companionVisible=true;v.selectedBoss="arbiter-of-ash";v.scheduleBossUnids();
  reply=new Error("403");await v.tick(1000);assert.equal(calls.length,7);
  await v.tick(610000);assert.equal(calls.length,7,"No automatic retries when blocked");
  reply=good(53);await v.checkBossJewel(prism);
  assert.equal(calls.at(-1).bust,true);assert.match(v.row(),/53 divine/);
  reply={league,listings:0,url:""};await v.checkBossJewel(prism);
  assert.match(v.row(),/53 divine/);assert.match(v.row(),/Cached/);
  reply={league,listings:0,url:good(1).url};await v.tick(600000);
  assert.match(v.row(),/No listing/);assert.doesNotMatch(v.row(),/53 divine/);
  v.scheduleBossUnids();await v.tick(30000);assert.equal(calls.length,10);
  store.set(cacheKey,"bad JSON");v=launch();assert.match(v.row(),/Check/);
  store.set(cacheKey,JSON.stringify([{league,name:prism,unit:"divine",amount:20,at:now,url:"https://example.com/"}]));
  v=launch();assert.doesNotMatch(v.row(),/data-open-trade/);
  v.localStorage.setItem=()=>{throw Error("Storage full")};
  reply=good(2);await v.checkBossJewel(prism);assert.match(v.row(),/2 divine/);
  console.log("Unid scheduling, restart cache, expiry, rate limits, hidden views, two-jewel pacing and manual refresh passed.");
}

verify().then(autoChecks).catch(error=>{console.error(error);process.exitCode=1;});
