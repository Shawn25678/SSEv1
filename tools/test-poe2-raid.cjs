// Run from SSE with node tools/test-poe2-raid.cjs. No profile, network or game needed.
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),{randomInt}=require("node:crypto");
const read=file=>fs.readFileSync(file,"utf8");
const {sse:app,vaultRules}=require("./page-source.cjs"),vault=read("unique-vault-logic.js")+"\n"+read("unique-vault.js");
let saved,fail=false,saves=0,ask=async()=>{throw Error("offline");};
const plain=value=>JSON.parse(JSON.stringify(value));
const ctx=vm.createContext({
  cardCacheReady:()=>true,
  TextEncoder,Uint8Array,Uint32Array,performance,setTimeout,console:{...console,warn(){}},paintPackCount(){},
  webviewJson:message=>ask(plain(message)),
  window:{sseStartup:{raidServer:true}},state:{activeGame:"poe2",logs:[]},
  leagueId:()=>"PoE 2",
  crypto:{getRandomValues(a){for(let i=0;i<a.length;i++)a[i]=randomInt(4294967296);return a;},subtle:require("node:crypto").webcrypto.subtle,randomUUID:()=>require("node:crypto").randomUUID()},
  save(){if(fail)throw Error("full");saves++;saved=JSON.stringify(ctx.state);}
});
vm.runInContext(read("unique-vault-data.js"),ctx);
vm.runInContext(vaultRules,ctx);
for(const name of ["function esc(value)","function activeGame()"]){
  const at=app.indexOf(name);
  vm.runInContext(app.slice(at,app.indexOf("\n}",at)+2),ctx);
}
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
  "loadCatalog();syncMarket();window.t={goingIn,bringPacks,setLobby(v){lobby=v},dayLimit(n){const had=dailyBoss.you.packsLeft;dailyBoss.you.packsLeft=n;return had},payParty,readAllies,keepName,nameless,packs,packFor,packUnavailable,inventory,collectionReceipts,collectPack,collectPacks,openedCards,bossAway,readBoss,sendRaid,joinBoss,claimBosses,visitBoss,raidParty,raidPlan,cardHit,raidOutcome,lobbyBoss,cleanRaidName,refundOffers,currencyPack,savedFinish};"),ctx);
const t=ctx.window.t,L=ctx.window.SSECardLogic;

assert.deepEqual(plain(L.RAID_BOSSES.map(b=>[b.id,b.loot])),[["arbiter",{divine:2}]]);

// --- hits: foils count more, dearer packs hit harder
assert.deepEqual([0,1,2,3,4].map(rank=>L.raidHit(rank,"standard")),[5,15,50,50,50]);
assert.equal(L.raidHit(0,"mirror"),375);assert.equal(L.raidHit(1,"currency"),15);
assert.equal(L.raidHit(1,"standard",{bonus:true}),5);
assert.equal(L.raidHit(0,"standard",{prized:true}),50);assert.equal(L.raidHit(2,"cow",{prized:true}),50);
assert.equal(L.raidHit(0,"mirror",{prized:true}),375);
assert.equal(L.raidHit(0,"constructor"),5);

// --- pay: 1 Exalted Orb for every 10 damage, never more than the damage earned
const box=(raid,raidPay)=>({seed:1,item:"Voices",raid,raidPay});
assert.deepEqual([box(95,9),box(95,10),box(0,1),box("90",9),box(-90,9),box(1e6,9),{raid:95,raidPay:9},null].map(L.raidPayOf),[9,0,0,0,0,0,0,0]);

// --- opening real packs
const pack=(type,i,extra={})=>({at:1,uniqueBox:{seed:i*7919+3,purchase:{type,...extra}}});
const fill=rows=>{ctx.state=plain({activeGame:"poe2",logs:[],poe2Cards:{elapsed:0,packs:rows}});};
const sealed=()=>t.inventory(t.collectionReceipts()).loosePacks.filter(b=>!t.packUnavailable(t.packFor(b)));
const rows=()=>ctx.state.poe2Cards.packs;
const funds=()=>t.inventory(t.collectionReceipts()).funds.exalted/1e8;

// --- opening without a boss: by hand, or when he is away. No damage, no pay.
fill(Array.from({length:40},(_,i)=>pack("standard",i)));
{
  const before=JSON.stringify(ctx.state);
  fail=true;assert.throws(()=>t.collectPacks(sealed()),/full/);fail=false;
  assert.equal(JSON.stringify(ctx.state),before,"A failed save opens nothing");
  assert(t.collectPack(t.inventory(t.collectionReceipts()).queue.get("standard").next));
  saves=0;assert.equal(t.collectPacks(sealed()).length,39);assert.equal(saves,1);
  assert(rows().every(r=>r.uniqueBox.item && !("raid" in r.uniqueBox) && !("raidPay" in r.uniqueBox)));
  assert(!ctx.state.poe2Cards.dailyRaid);assert.equal(rows().length,40);
}

// Any pack can be thrown, and the damage is always a whole number.
for(const p of t.packs){
  fill([pack(p.id,21,p.id==="cow"?{vampireRoll:1}:{})]);
  if(!sealed().length)continue;
  assert(t.collectPacks(sealed(),true));
  const {raid}=rows()[0].uniqueBox;
  assert(Number.isSafeInteger(raid) && raid>0 && raid<=100000,p.id+" "+raid);
}

// --- the boss of the day. This stands in for the server and counts like it.
(async()=>{
  const day="2026-12-22",server={health:20000,left:9000,seen:new Map(),party:[],rewards:[],lose:0,calls:[]};
  const look=()=>({...(server.profile?{profile:server.profile}:{}),day,boss:"arbiter",health:server.health,left:server.left,beaten:!server.left,now:1,ends:9e6,players:2,you:{damage:0,packsLeft:400},top:[],party:server.party,rewards:server.rewards,...(server.won?{won:server.won,loot:server.loot}:{})});
  ask=async({type,action,body})=>{
    assert.equal(type,"poe2-raid");
    server.calls.push({action,body});
    if(action==="party")return plain(await server.party_(body));
    if(server.refuse)throw Error(server.refuse);
    if(action==="boss")return plain(look());
    if(!server.seen.has(body.id)){
      const total=body.packs.reduce((n,p)=>n+p.cards.reduce((m,[,rank,prized])=>m+L.raidHit(rank,p.product,{prized:prized===1}),0),0);
      const before=server.left,counted=Math.min(before,total);
      server.left-=counted;
      server.seen.set(body.id,{day,counted,before,after:server.left,health:server.health,killed:!!before && !server.left});
    }
    if(server.lose-->0)throw Error("offline");
    return plain(server.seen.get(body.id));
  };
  fill(Array.from({length:60},(_,i)=>pack(["standard","celestial","eclipse"][i%3],i)));
  assert.match(t.bossAway(),/^$/,"Still looking for him");
  await t.visitBoss();
  assert.equal(t.lobbyBoss().left,9000);assert.equal(t.bossAway(),"");
  {
    // The day's limit decides how many packs go in, before anything is counted.
    const lobby={kinds:new Map([["a",{sealed:Array(200)}],["b",{sealed:Array(129)}]]),bring:new Map([["a",200],["b",129]])};
    const going=()=>[...t.goingIn().values()],had=t.dayLimit(171);
    t.setLobby(lobby);
    assert.deepEqual(going(),[171,0]);
    t.bringPacks("b",40);assert.deepEqual(going(),[171,0],"The day is full");
    t.bringPacks("a",100);assert.deepEqual(going(),[100,0]);
    t.bringPacks("b",129);assert.deepEqual(going(),[100,71]);
    t.dayLimit(400);assert.deepEqual(going(),[100,71],"Nothing is added behind the player's back");
    t.setLobby(null);t.dayLimit(had);
  }

  // Opening saves the cards and the waiting raid together, or neither.
  const shut=JSON.stringify(ctx.state);
  fail=true;assert.throws(()=>t.collectPacks(sealed().slice(0,20),true),/full/);fail=false;
  assert.equal(JSON.stringify(ctx.state),shut);
  saves=0;
  const opened=t.collectPacks(sealed().slice(0,20),true);
  assert.equal(opened.length,20);assert.equal(saves,1);
  const raidOf=packs=>({damage:packs.reduce((n,p)=>n+p.opened.raid,0),pay:packs.reduce((n,p)=>n+p.opened.raidPay,0),opened:{},allies:[]}),raid=raidOf(opened);
  assert.equal(raid.damage,opened.reduce((n,p)=>n+p.cards.reduce((m,c)=>m+t.cardHit(c,p.product),0),0));
  assert(opened.every(p=>p.opened.raidPay===Math.floor(p.opened.raid/10) && L.raidPayOf(p.opened)===p.opened.raidPay));
  // Without the pay, only the currency bonus cards change the wallet.
  const earned=funds();for(const p of opened)p.opened.raidPay=0;
  assert.equal(earned-funds(),opened.reduce((n,p)=>n+Math.floor(p.opened.raid/10),0));
  for(const p of opened)p.opened.raidPay=Math.floor(p.opened.raid/10);
  assert.equal(t.collectPacks(sealed().slice(0,5),true),undefined,"One raid at a time");
  // A lost answer: nothing is claimed as won, and the next visit settles it once.
  server.lose=1;await t.joinBoss(raid);
  assert.equal(raid.sent,false);assert.equal(raid.killed,false);assert.match(t.raidOutcome(raid).title,/saved/);
  assert.match(t.bossAway(),/on its way/);
  assert(ctx.state.poe2Cards.dailyRaid);
  assert.equal(server.left,9000-raid.damage,"The server's sum and the game's agree");
  await t.visitBoss();
  assert.equal(server.left,9000-raid.damage);assert.equal(server.seen.size,1);
  assert(!ctx.state.poe2Cards.dailyRaid);
  const sent=server.calls.filter(c=>c.action==="raid").map(c=>c.body);
  assert.deepEqual(sent[0],sent[1]);
  assert.deepEqual(Object.keys(sent[0]).sort(),["best","id","name","packs","seconds"],"Nothing else leaves the PC");
  {
    // For the leaderboard: the dearest card as it was opened, and the throw's length.
    const pulled=opened.flatMap(p=>p.cards),[item,finish,worth]=sent[0].best;
    assert.equal(worth,Math.max(...pulled.map(c=>c.worth ?? 0)));
    assert(sent[0].packs.some(p=>p.cards.some(c=>c[0]===item && c[1]===finish)));
    const [least,most]=[1,4].map(stars=>.95+Math.min(pulled.length,120+(stars===4?4:0))*.021+stars*1.15);
    assert(sent[0].seconds>=least && sent[0].seconds<=most,"The server takes exactly this range");
  }
  assert.equal(sent[0].name,"Exile");
  // Alone, only you are shown, even if an older server sends other raiders.
  server.party=[{name:"Bex",damage:700,kinds:[["celestial",6,66,700],["made-up",1,1,5]],packs:[{product:"celestial",cards:[["Voices",1],["No_such_card",0]]}]}];
  await t.visitBoss();
  const [bex]=t.raidParty(t.readAllies(server.party));
  assert.deepEqual([bex.name,bex.damage,bex.pay,bex.packs,bex.cards,bex.pulls.length],["Bex",700,70,6,66,1]);
  assert.equal(bex.pulls[0].rank,1);
  const more=t.collectPacks(sealed().slice(0,20),true),next=raidOf(more),had=server.left;
  await t.joinBoss(next);
  assert.deepEqual([next.allies.length,next.from,next.to],[0,server.health-had,server.health-server.left]);
  assert.equal(next.to-next.from,next.damage);
  const pulls=more.flatMap(p=>p.cards.map((card,index)=>({card,item:ctx.window.SSEUniqueCatalog[0],rank:0,worth:0,origin:{pack:p,index}})));
  const plan=t.raidPlan(pulls,next);
  assert.equal(plan.kill,false);assert(plan.throws.at(-1).final);assert.equal(plan.throws.reduce((n,x)=>n+x.damage,0),next.damage);
  // What each friend in a live party adds. Pack odds have no part in it.
  {
    const never=()=>.999,always=()=>0,bonus=(...a)=>plain(L.partyBonus(...a));
    assert.deepEqual([0,1,2,3,9].map(n=>bonus(n,1000,{a:5},never)),[0,200,400,600,600].map(exalts=>({exalts,packs:{}})));
    assert.deepEqual(bonus(0,1000,{a:5},always),{exalts:0,packs:{}},"Alone there is no luck to have");
    assert.deepEqual(bonus(1,4,{a:2,b:3},always),{exalts:0,packs:{a:2,b:3}});
    for(const bad of [undefined,NaN,-3,"x"])assert.deepEqual(bonus(bad,1000,{a:5},always),{exalts:0,packs:{}});
    let seed=1,n=0;const random=()=>(seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<200;i++)n+=bonus(3,0,{a:300},random).packs.a || 0;
    assert(Math.abs(n/60000-.06)<.004,"6 in 100 with three friends, not "+n/600);
  }
  // A live party: the whole party's fight is shown, not just your own part.
  {
    const live={code:"BCDFG",fight:3},mine=raidOf(t.collectPacks(sealed().slice(0,2),true)),was=server.left,base=mine.pay;mine.length=6;
    const id=ctx.state.poe2Cards.dailyRaid.id,top=server.health;
    server.party_=body=>{
      assert.deepEqual(body,{do:"fight",code:"BCDFG",fight:3,raid:id,length:6});
      return {fight:3,health:top,before:was+400,after:server.left-300,loot:{divine:2},killed:false,blow:"",startsIn:2000,length:11,won:[],allies:server.party};
    };
    await t.joinBoss(mine,live);
    assert.deepEqual([mine.live,mine.length,mine.allies.length,mine.allies[0].name],[true,11,1,"Bex"]);
    assert.deepEqual([mine.from,mine.to,mine.left],[top-was-400,top-server.left+300,server.left-300]);
    assert(mine.startAt>ctx.performance.now());
    // One friend was there: 20% more Ex, in the wallet, once.
    const claims=ctx.state.poe2Cards.rewardClaims.length,ex=()=>t.inventory(t.collectionReceipts()).funds.exalted;
    assert.equal(mine.pay-base,Math.floor(base/5));assert.match(mine.bonus,/Exalted Orb/);
    const before=ex(),again={...mine,pay:base,bonus:undefined,allies:server.party.map(a=>({...a,pay:10}))};
    await t.payParty(again,id);
    assert.deepEqual([ex(),ctx.state.poe2Cards.rewardClaims.length,again.bonus],[before,claims,undefined],"The same fight never pays twice");
    // Every kind of pack that can be won arrives under its own name.
    const kept=JSON.stringify(ctx.state);
    const maths=vm.runInContext("Math",ctx),luck=maths.random;maths.random=()=>0;
    try{
      const had=sealed().length,kinds=t.packs.filter(p=>p.id!=="jester"),lucky={pay:10,opened:Object.fromEntries(t.packs.map(p=>[p.id,1])),allies:[{pay:10}]};
      await t.payParty(lucky,"another fight");
      const now=t.collectionReceipts().map(row=>row?.uniqueBox).filter(b=>b && !b.item).map(b=>t.packFor(b).id);
      for(const p of kinds)assert(now.includes(p.id),p.id+" is missing");
      assert.match(lucky.bonus,/Pack/);assert(sealed().length>had);assert.equal(lucky.allies[0].pay,12);
    }finally{maths.random=luck;ctx.state=JSON.parse(kept);}
    // The party can't be reached, or sends nonsense: your own fight goes on.
    for(const answer of [()=>{throw Error("party_late");},()=>({health:5,before:9}),()=>({})]){
      const own=raidOf(t.collectPacks(sealed().slice(0,1),true)),before=server.left;own.length=4;
      server.party_=answer;await t.joinBoss(own,live);
      assert.equal(own.alone,true);assert.equal(own.sent,true);assert.equal(own.allies.length,0);
      assert.deepEqual([own.from,own.to],[top-before,top-server.left]);
      assert.match(t.raidOutcome(own).title,/alone/);
    }
    const won={live:true,killed:true,paid:1,sent:true,left:0,boss:t.lobbyBoss().boss};
    assert.match(t.raidOutcome({...won,blow:"you"}).detail,/^You landed the killing blow/);
    assert.match(t.raidOutcome({...won,blow:"Bex"}).detail,/^Bex landed .* added to your stash\.$/);
  }
  // The profile name: kept from the server, and gone after the owner's reset.
  {
    const name=()=>ctx.state.poe2Cards.raidName;
    ctx.state.poe2Cards.raidName="Old";
    t.keepName(undefined);t.keepName({name:null,reset:false});assert.equal(name(),"Old","An unset name is only offered");
    server.profile={name:"Shawn",reset:false};await t.visitBoss();assert.equal(name(),"Shawn");assert.equal(t.nameless(),false);
    server.profile={name:null,reset:true};await t.visitBoss();assert.equal(name(),undefined);assert.equal(t.nameless(),true);
    delete server.profile;await t.visitBoss();assert.equal(t.nameless(),false,"A server without names never asks");
  }
  // The killing blow pays two Divine Packs, once, whatever the server repeats.
  server.left=50;
  const paidBefore=ctx.state.poe2Cards.rewardClaims.length;
  const last=raidOf(t.collectPacks(sealed().slice(0,5),true));await t.joinBoss(last);
  assert.equal(last.killed,true);assert.equal(last.left,0);assert.match(t.raidOutcome(last).detail,/Divine Pack ×2 added/);
  const divine=()=>sealed().filter(b=>b.purchase.type==="eclipse").length,held=divine();
  server.rewards=[{day,packs:["eclipse","eclipse"]},{day,packs:[]},{day:"x"}];
  await t.visitBoss();await t.visitBoss();
  assert.equal(divine(),held);assert.equal(ctx.state.poe2Cards.rewardClaims.length,paidBefore+1);
  // One you only helped with pays on the next visit. A failed save pays later.
  server.rewards=[{day:"2026-12-21",packs:["eclipse","eclipse"]}];
  fail=true;await t.visitBoss();fail=false;assert.equal(divine(),held);
  await t.visitBoss();assert.equal(divine(),held+2);
  assert.equal(sealed().filter(b=>b.purchase.type==="eclipse" && b.purchase.edition===2).length,4,"Won packs have no refund");
  // Loot the owner chose: shown by name, paid once for each boss, and never
  // paid in part when a newer version added something this one doesn't know.
  const chosen={mirror:2,booster:1,divines:3,exalts:500};
  {
    server.loot=chosen;server.rewards=[];
    server.won=[{day:"2026-24-22",loot:chosen},{day:"2026-36-22",loot:{divine:2}},{day:"2026-48-22",loot:{divine:1,crown:1}},{day:"2026-60-22",loot:{divine:101}},{day:"bad",loot:chosen}];
    // Mirror Packs need live prices to open, so count them sealed.
    const mirrorsHeld=()=>t.inventory(t.collectionReceipts()).loosePacks.filter(b=>b.purchase.type==="mirror").length;
    const claims=ctx.state.poe2Cards.rewardClaims.length,mirrors=mirrorsHeld(),packsBefore=divine(),ex=funds();
    await t.visitBoss();await t.visitBoss();
    assert.equal(ctx.state.poe2Cards.rewardClaims.length,claims+2);
    assert.equal(mirrorsHeld(),mirrors+2);
    assert(divine()>=packsBefore+2);assert.equal(funds()-ex,500);
    assert.deepEqual(plain(t.lobbyBoss().boss.loot),chosen);
    assert.match(t.raidOutcome({boss:t.lobbyBoss().boss,left:5,sent:true}).detail,/Mirror Pack ×2, Booster Box, 3 Divine Orbs, 500 Exalted Orbs\.$/);
    // The server online before chosen loot existed still pays two Divine Packs.
    server.won=server.loot=undefined;server.rewards=[{day:"2026-12-20",packs:["eclipse","eclipse"]}];
    const had=divine();await t.visitBoss();
    assert.equal(divine(),had+2);assert.deepEqual(plain(t.lobbyBoss().boss.loot),{divine:2});
    server.rewards=[];
  }
  // Beaten by someone else a moment earlier: no fight, and the cards are kept.
  assert.match(t.bossAway(),/has fallen/);
  const late=raidOf(t.collectPacks(sealed().slice(0,2),true));await t.joinBoss(late);
  assert(late.to<=late.from);assert.match(t.raidOutcome(late).title,/already fallen/);
  // A refused raid waits, but one the server can never take is let go.
  t.collectPacks(sealed().slice(0,1),true);
  for(const [code,waits] of [["packs_used",true],["offline",true],["bad_card",false]]){
    server.refuse=code;await assert.rejects(t.sendRaid(),new RegExp(code));
    assert.equal(!!ctx.state.poe2Cards.dailyRaid,waits,code);
  }
  assert.deepEqual([null," <b>Al</b>  x ","","a".repeat(30)].map(t.cleanRaidName),["Exile","bAlb x","Exile","a".repeat(20)]);
  server.refuse="offline";await t.visitBoss();assert.match(t.bossAway(),/can’t be reached/);
  console.log("Boss of the day: damage, pay, saves, party, loot and lost answers passed.");
})().catch(error=>{console.error(error);process.exit(1);});
