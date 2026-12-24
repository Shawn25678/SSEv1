// Run from SSE with node tools/test-poe2-raid.cjs. No profile, network or game needed.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),{randomInt}=require("node:crypto");
const read=file=>fs.readFileSync(file,"utf8");
const {sse:app,vaultRules}=require("./page-source.cjs"),vault=read("unique-vault-logic.js")+"\n"+read("unique-vault.js");
let ahead=0,saved,fail=false,saves=0,ask=async()=>{throw Error("offline");};
const plain=value=>JSON.parse(JSON.stringify(value));
const ctx=vm.createContext({
  cardCacheReady:()=>true,
  // Without 3D effects there is no boss to load, except where a test says so.
  calm:true,matchMedia:()=>({matches:ctx.calm}),loadPoe2Script:async()=>{},
  TextEncoder,Uint8Array,Uint32Array,performance:{now:()=>performance.now()+ahead},setTimeout,console:{...console,warn(){}},paintPackCount(){},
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
  "loadCatalog();syncMarket();window.t={takeStrikes,orbKnown:orb=>!!currency(orb),goingIn,bringPacks,setLobby(v){lobby=v},dayLimit(n){const had=dailyBoss.you.packsLeft;dailyBoss.you.packsLeft=n;return had},payBonus,countingPacks,bonusLeft,extraLeft,myTree,mySockets,savedSockets,saveSockets,putJewel,takeBag,gemName,gemStats,raidPassives,effectsOf,freePoints,packCounts,treeMove,readAllies,keepName,nameless,packs,packFor,packUnavailable,inventory,collectionReceipts,collectPack,collectPacks,openedCards,bossAway,readBoss,sendRaid,joinBoss,claimBosses,visitBoss,raidParty,raidPlan,cardHit,raidOutcome,lobbyBoss,cleanRaidName,refundOffers,currencyPack,savedFinish};"),ctx);
const t=ctx.window.t,L=ctx.window.SSECardLogic;

assert.deepEqual(plain(L.RAID_BOSSES.map(b=>[b.id,b.loot])),[["arbiter",{divine:2}],["atziri",{divine:2}]]);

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
  const look=()=>({...(server.profile?{profile:server.profile}:{}),...(server.elements?{elements:3}:{}),day,boss:"arbiter",health:server.health,left:server.left,beaten:!server.left,now:1,ends:9e6,players:2,you:{damage:0,packsLeft:400,...("xp" in server?{xp:server.xp}:{})},top:[],party:server.party,rewards:server.rewards,...(server.won?{won:server.won,loot:server.loot}:{})});
  ask=async({type,action,body})=>{
    assert.equal(type,"poe2-raid");
    server.calls.push({action,body});
    if(action==="party")return plain(await server.party_(body));
    if(server.refuse)throw Error(server.refuse);
    if(action==="boss")return plain(look());
    if(!server.seen.has(body.id)){
      const kinds=t.packCounts(body.packs.map(p=>({id:p.product})));
      const total=body.packs.reduce((n,p)=>n+L.packHits(body.id,p.product,p.cards.map(([name,finish,prized])=>({name,finish,level:L.raidLevel(finish,p.product,{prized:prized===1})})),L.raidRule(p.product,body.tree || [],kinds,Object.values(body.jewels || {}).map(id=>server.bag?.find(j=>j.id===id)).filter(Boolean))).reduce((m,h)=>m+h.damage,0),0);
      const before=server.left,counted=Math.min(before,total);
      server.left-=counted;if("xp" in server)server.xp+=counted;
      server.seen.set(body.id,{day,counted,before,after:server.left,health:server.health,killed:!!before && !server.left,...(server.jewels?{jewels:server.jewels}:{}),...("xp" in server?{xp:server.xp}:{})});
    }
    if(server.lose-->0)throw Error("offline");
    return plain(server.seen.get(body.id));
  };
  fill(Array.from({length:90},(_,i)=>pack(["standard","celestial","eclipse"][i%3],i)));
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
  const raidOf=packs=>({damage:packs.reduce((n,p)=>n+p.opened.raid,0),pay:packs.reduce((n,p)=>n+p.opened.raidPay,0),allies:[],day,tree:plain(t.myTree()),counting:t.countingPacks(packs)}),raid=raidOf(opened);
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
  assert.match(t.bossAway(),/still being sent/);
  assert(ctx.state.poe2Cards.dailyRaid);
  assert.equal(server.left,9000-raid.damage,"The server's sum and the game's agree");
  await t.visitBoss();
  assert.equal(server.left,9000-raid.damage);assert.equal(server.seen.size,1);
  assert(!ctx.state.poe2Cards.dailyRaid);
  const sent=server.calls.filter(c=>c.action==="raid").map(c=>c.body);
  assert.deepEqual(sent[0],sent[1]);
  assert.deepEqual(Object.keys(sent[0]).sort(),["best","id","name","packs","seconds","stars","strikes"],"Nothing else leaves the PC");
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
  // Full element bars: the fight shows the cards in the order the server
  // counted, and what the bars made of each one.
  {
    const {boxes,stars}=next.order;
    assert.deepEqual(plain(server.calls.filter(c=>c.action==="raid").at(-1).body.stars),plain(stars));
    const size=boxes.map(box=>t.openedCards(box).length),order=plain(L.fightOrder(size,stars)),effects=[["lightning",.2,.2+1/6],["fire",.5,.5+1/6],["cold",.7,.7+1/6]];
    const hits=order.map(([p,i])=>{const pack=more.find(m=>m.opened===boxes[p]);return {damage:pack.hits[i].damage,crit:!!pack.hits[i].crit,times:pack.rule?.times || 2};});
    const made=plain(L.barHits(hits,effects)),damage=made.reduce((n,h)=>n+h.damage,0);
    const {throws}=t.raidPlan(pulls,{...next,damage,bars:{steps:{},effects}});
    assert(damage>next.damage && throws.length<=124);assert.equal(throws.reduce((n,x)=>n+x.damage,0),damage);
    assert(throws.every((x,k)=>x.moment>(throws[k-1]?.moment ?? 0)),"In order");
    assert.equal(throws.filter(x=>x.star).length,stars.length);assert(throws.at(-1).final && throws.at(-1).star);
    const melted=throws.filter(x=>x.melt);assert(melted.length && melted.every(x=>x.moment>.5 && x.moment<=.5+1/6));
    assert(throws.some(x=>x.charge) && throws.filter(x=>x.charge).every(x=>x.crit && x.moment>.2));
    // Down for a while: those cards do plain damage, unless a friend helped.
    const bare=order.map(([p,i])=>{const pack=more.find(m=>m.opened===boxes[p]);return t.cardHit(pack.cards[i],pack.product);});
    const waits=[[.4,.525]],late=plain(L.barHits(hits.map((h,k)=>({...h,bare:bare[k]})),effects,waits)),total=late.reduce((n,h)=>n+h.damage,0);
    const foe={stun:{steps:[0,50,"x",130,20],on:[[.2,.27,1],[.6,.67],["a"],[.9,.8]]},strikes:[[.3,.4,"hit"],[.6,.7,"hit"],[.8,.9,"knock"]],you:{most:189,left:[0,0,189],downs:[[.4,.525],[.7,.75,"Bex"]]}};
    const again={...next,bars:{steps:{},effects}};
    t.takeStrikes(again,foe,{damage:total,kinds:[["standard",total]]});
    assert.deepEqual(plain(again.foe.you.downs),[{at:.4,until:.525},{at:.7,until:.75,by:"Bex"}]);assert.equal(again.damage,total);
    assert.deepEqual(plain(again.foe.stun),{steps:[0,50,20],on:[{from:.2,to:.27,crush:true},{from:.6,to:.67}]},"Only what makes sense");
    const down=t.raidPlan(pulls,again).throws,held=down.filter(x=>x.wait);
    assert.equal(down.reduce((n,x)=>n+x.damage,0),total,"What the server counted");
    assert(held.length && held.every(x=>x.moment>.4 && x.moment<=.525 && !x.crit && !x.charge && !x.melt));
    // Nothing usable, or nothing at all, leaves the fight as it was.
    for(const bad of [undefined,{},{strikes:foe.strikes},{...foe,strikes:[[.5,.4,"hit"]]},{...foe,you:{most:0,left:[],downs:[]}}]){const old={...next};t.takeStrikes(old,bad,{damage:1,kinds:[]});assert.equal(old.foe,null);assert.equal(old.damage,next.damage);}
  }
  // What each friend in a live party adds. Pack odds have no part in it.
  {
    const never=()=>.999,always=()=>0,bonus=(others,pay,opened,random)=>{const rows=Object.entries(opened).flatMap(([id,n])=>Array.from({length:n},(_,i)=>({id,pay:i?0:pay})));const {exalts,packs}=plain(L.partyBonus(others,rows,random));return {exalts,packs};};
    assert.deepEqual([0,1,2,3,9].map(n=>bonus(n,1000,{a:5},never)),[0,200,400,600,600].map(exalts=>({exalts,packs:{}})));
    assert.deepEqual(bonus(0,1000,{a:5},always),{exalts:0,packs:{}},"Alone there is no luck to have");
    assert.deepEqual(bonus(1,1,{a:2,b:2},always),{exalts:0,packs:{a:2,b:2}});
    for(const bad of [undefined,NaN,-3,"x"])assert.deepEqual(bonus(bad,1000,{a:5},always),{exalts:0,packs:{}});
    let seed=1,n=0;const random=()=>(seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<200;i++)n+=bonus(3,0,{a:300},random).packs.a || 0;
    assert(Math.abs(n/60000-.06)<.004,"6 in 100 with three friends, not "+n/600);
  }
  // A live party: the whole party's fight is shown, not just your own part.
  {
    const live={code:"BCDFG",fight:3},mine=server.mine=raidOf(t.collectPacks(sealed().slice(0,2),true)),was=server.left,base=mine.pay;mine.length=6;server.counts=plain(t.packCounts(mine.counting));
    const id=ctx.state.poe2Cards.dailyRaid.id,top=server.health;
    // Nobody says they are in before their own boss has loaded, or a slow PC
    // would still be loading while the others fight.
    let loaded=false;ctx.calm=false;
    ctx.window.SSERaid={warm:()=>new Promise(ok=>setTimeout(()=>{loaded=true;ok();},60))};
    server.party_=body=>{
      assert(loaded,"In before the boss was loaded");
      assert.deepEqual(body,{do:"fight",code:"BCDFG",fight:3,raid:id,length:6,counts:server.counts});
      return {fight:3,health:top,before:was+400,after:server.left-300,loot:{divine:2},killed:false,blow:"",startsIn:2000,length:11,won:[],allies:server.party};
    };
    await t.joinBoss(mine,live);
    ctx.calm=true;delete ctx.window.SSERaid;
    assert.deepEqual([mine.live,mine.length,mine.allies.length,mine.allies[0].name],[true,11,1,"Bex"]);
    assert.deepEqual([mine.from,mine.to,mine.left],[top-was-400,top-server.left+300,server.left-300]);
    assert(mine.startAt>ctx.performance.now());
    // One friend was there: 20% more Ex, in the wallet, once.
    const claims=ctx.state.poe2Cards.rewardClaims.length,ex=()=>t.inventory(t.collectionReceipts()).funds.exalted;
    assert.equal(mine.pay-base,Math.floor(base/5));assert.match(mine.bonus,/Exalted Orb/);
    const before=ex(),again={...mine,pay:base,bonus:undefined,allies:t.raidParty(t.readAllies(server.party))};
    await t.payBonus(again,id);
    assert.deepEqual([ex(),ctx.state.poe2Cards.rewardClaims.length,again.bonus],[before,claims,undefined],"The same fight never pays twice");
    // Every kind of pack that can be won arrives under its own name.
    const kept=JSON.stringify(ctx.state);
    const maths=vm.runInContext("Math",ctx),luck=maths.random;maths.random=()=>0;
    try{
      const had=sealed().length,kinds=t.packs.filter(p=>p.id!=="jester"),lucky={pay:10,day,tree:[],counting:t.packs.map(p=>({id:p.id,pay:10})),allies:[{pay:10,packs:1,tree:[],kinds:[{product:t.packs[0],packs:1,pay:10}]}]};
      await t.payBonus(lucky,"another fight");
      const now=t.collectionReceipts().map(row=>row?.uniqueBox).filter(b=>b && !b.item).map(b=>t.packFor(b).id);
      for(const p of kinds)assert(now.includes(p.id),p.id+" is missing");
      assert.match(lucky.bonus,/Pack/);assert(sealed().length>had);assert(lucky.prizes.mirror>0 && !("exalts" in lucky.prizes),"The packs are shown on their own");assert.equal(lucky.allies[0].pay,12);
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
  // Levels: all damage is XP, 100 is the highest, and every third gives a point.
  {
    assert.deepEqual([0,49,50,199,200,490049,490050,9e9,-5].map(L.levelOf),[1,1,2,2,3,99,100,100,1]);
    for(let n=2;n<=100;n++)assert.deepEqual([L.levelOf(L.levelXp(n)),L.levelOf(L.levelXp(n)-1)],[n,n-1]);
    assert.deepEqual([1,2,4,5,97,98,100].map(L.levelPoints),[0,1,1,2,32,33,33]);
  }
  // The passive tree: a branch for each pack, points from your level, and
  // bonuses for a limited number of packs on each boss.
  {
    const kinds=Object.keys(L.RAID_TREES),read=(taken,points=33)=>plain(L.readTree(taken,points)),atPoints=n=>L.levelXp(3*n-1);
    const bonus=more=>({pay:0,luck:0,divines:0,jackpot:0,dice:0,critEx:0,...more});
    const every=kinds.flatMap(id=>plain(L.RAID_TREES[id].nodes.map(n=>n.id)));
    assert.deepEqual([...kinds].sort(),plain(t.packs.map(p=>p.id)).filter(id=>id!=="jester").sort(),"Every pack but the 67 Pack has a branch");
    assert.equal(new Set(every).size,42);assert.equal(plain(L.TREE_LINKS).length,84);
    assert.equal(read(every).length,33,"33 points for 42 passives");assert.deepEqual(plain(L.readTree(every)).sort(),[...every].sort());
    // From one branch into the next, without going back to the start.
    const [one,two]=kinds;
    assert.deepEqual(read([one+1,one+4,one+5,two+3,two+6]),[one+1,one+4,one+5,two+3,two+6]);
    assert.deepEqual(read([one+1,one+4,two+3,two+6]),[one+1,one+4],"A gap ends the path");
    assert.deepEqual(read([kinds.at(-1)+1,kinds.at(-1)+4,kinds.at(-1)+5,one+3]).length,4,"The last branch meets the first");
    assert.deepEqual([read(["mirror1","mirror2"],1),read(["mirror1"],0)],[["mirror1"],[]],"No more than the points");
    const damageOf=(id,tree,counts={[id]:1})=>{const rule=L.raidRule(id,tree,counts);return rule && Object.fromEntries(Object.entries(plain(rule)).filter(([k,v])=>v!==(k==="times"?2:0)));};
    // The general passives: for every pack, each with its own icon.
    for(const node of [...kinds.flatMap(id=>plain(L.RAID_TREES[id].nodes)),...plain(L.GENERAL)])if(node.more)assert(node.text.includes("first "+L.BONUS_PACKS+" packs"),node.name);
    assert.deepEqual(plain(L.GENERAL).map(n=>n.id),Array.from({length:17},(_,i)=>"any"+(i+1)));
    for(const node of plain(L.GENERAL)){
      assert(node.text.endsWith(".") && fs.existsSync(path.join(__dirname,"../art/passive-"+node.id+".webp")),node.name);
      for(const key of ["crit","stun","life","pay","twice","power","holo","big","focus","savage","prime","luck","armour","more"])
        if(node[key])assert(new RegExp("\\b"+node[key]+"\\b").test(node.text),node.name+" "+key);
      assert(plain(L.TREE_LINKS).filter(link=>link.includes(node.id)).length>=1,node.name+" can be reached");
    }
    for(const id of [...kinds,"jester"])assert.deepEqual([damageOf(id,["any1","any5","any6"]),damageOf(id,["any3"]),plain(L.raidBonus(2,id,["any4","any12","any14"]))],[{crit:5,twice:5,power:8},null,bonus({pay:70,luck:5})],id);
    assert.deepEqual(read(["any1","any2","any6"]),["any1","any2"]);assert.deepEqual(read([one+1,one+4,one+5,"any6",one+6]).length,5,"The outer ones link two passives");
    for(const id of kinds){
      const {nodes}=L.RAID_TREES[id],ids=plain(nodes.map(n=>n.id));
      assert.equal(nodes.length,7);assert.deepEqual(plain(nodes.map(n=>!!n.element)),[0,0,0,0,0,0,1].map(Boolean),"The element is the last one");
      assert.deepEqual(read([id+7,id+6,id+5,id+4,id+1]).length,5);assert.deepEqual(read([id+7,id+5,id+4,id+1]).length,3,"Only the last one leads to it");
      assert.deepEqual(read([id+6,id+5,id+4,id+1]),[id+1,id+4,id+5,id+6],"Either side leads to the last one");
      assert.deepEqual(read([id+6,id+3,id+1]),[id+1]);
      for(const node of nodes)assert(node.text.endsWith(".") && fs.existsSync(path.join(__dirname,"../art/passive-"+node.id+".webp")),id+" "+node.name);
      // Another pack's passives never touch this one.
      const others=kinds.filter(k=>k!==id).flatMap(k=>plain(L.RAID_TREES[k].nodes.filter(n=>!n.element).map(n=>n.id)));
      // Except an element: that one is for every pack.
      for(const k of kinds)assert.deepEqual(damageOf(id,[k+7]),{[L.RAID_TREES[k].nodes[6].element]:L.RAID_TREES[k].nodes[6][L.RAID_TREES[k].nodes[6].element]});
      assert.equal(L.raidRule(id,others,{[id]:50}),null);assert.deepEqual(plain(L.raidBonus(2,id,others)),bonus({pay:40,luck:4}));
      // The numbers in the texts are the numbers that count.
      for(const node of nodes)for(const key of ["twice","crit","mixed","echo","jackpot","luck","pay","shock","swarm","more","critEx","dice","moon","poison","cold","fire","lightning","chaos"])
        if(node[key])assert(new RegExp("\\b"+Math.abs(node[key])+"\\b").test(node.text),node.name+" "+key);
    }
    for(const bad of ["standard1",undefined,null,["x",null,"jester1","start"]])assert.deepEqual(read(bad),[]);
    // Card by card: 1 is a Standard card, 2 a Holofoil, 3 a biggest hit.
    const cards=(...levels)=>levels.map((level,i)=>({name:"c"+i,finish:0,level})),unused={crit:0,times:2,lucky:0,sure:0,twice:0,ramp:0,swarm:0,shock:0,moon:0,echo:0,big:0,holo:0,opener:0,finisher:0,chain:0,triple:0,power:0,poison:0,cold:0,fire:0,lightning:0,chaos:0,bleed:0,savage:0};
    const hits=(id,list,rule)=>plain(L.packHits("raid",id,list,rule && {...unused,...rule})).map(h=>h.damage);
    assert.deepEqual([hits("standard",cards(1,2,3)),hits("mirror",cards(1,2,3))],[[5,15,50],[375,1125,3750]]);
    assert.deepEqual([hits("standard",cards(1,2,3),{crit:100}),hits("cow",cards(1,2,3),{crit:100,times:3}),hits("eclipse",cards(1,2,3),{sure:1,times:3}),hits("mirror",cards(1),{crit:100,times:4})],[[10,30,100],[15,45,150],[5,15,150],[1500]]);
    assert.deepEqual([hits("currency",cards(3,1,2),{shock:3}),hits("currency",cards(3,3,1),{shock:3}),hits("currency",cards(1,2),{shock:3})],[[50,8,18],[53,53,8],[5,15]]);
    assert.deepEqual([hits("standard",cards(1,1,1,1,1,1,1),{ramp:3}),hits("standard",cards(1,2),{twice:100}),hits("standard",cards(1,2),{echo:100,swarm:2})],[[5,5,5,6,6,6,7],[10,30],[14,34]]);
    // What jewels add: each special stat by itself.
    assert.deepEqual([hits("standard",cards(1,2,3),{power:40}),hits("standard",cards(1,2,3),{big:5,holo:2}),hits("standard",cards(1,1,1),{opener:1}),hits("standard",cards(1,1,1),{finisher:1}),
      hits("standard",cards(1,1,1),{opener:1,chain:1}),hits("standard",cards(1),{twice:100,triple:1})],[[7,21,70],[5,17,55],[10,5,5],[5,5,15],[10,10,5],[15]]);
    // Elements: what each one leaves for the next cards of its pack.
    // Each card is physical or one of your elements, and only does what that one does.
    const ones=n=>cards(...Array(n).fill(1)),does={poison:50,cold:30,fire:40,lightning:20,chaos:20,bleed:1};
    for(const taken of [...Object.keys(does).map(key=>[key]),Object.keys(does)]){
      const rule={...unused,crit:20,...Object.fromEntries(taken.map(key=>[key,does[key]]))},count={},cast={};let all=0;
      for(let i=0;i<500;i++){
        let venom=0,ice=0,wounds=0,withered=0;
        for(const h of plain(L.packHits("raid"+i,kinds[i%4],ones(11),rule))){
          const e=h.element || "",base=5+venom*2+(wounds?10:0)+(e==="lightning" && h.cast?10:0);
          assert.equal(h.damage,Math.floor(base*(h.crit?2:1)*(ice?1.5:1)*(h.crit && e==="fire"?1.4:1)*(1+.2*withered)+1e-6),taken+" "+JSON.stringify(h));
          if(e==="fire" || e==="bleed")assert.equal(!!h.cast,!!h.crit);if(e==="chaos")assert(h.cast);if(!e)assert(!h.cast);
          if(ice)ice--;if(wounds)wounds--;
          if(e==="chaos")withered++;if(h.cast && e==="poison")venom++;if(h.cast && e==="cold")ice=3;if(h.cast && e==="bleed")wounds=4;
          all++;count[e]=(count[e] || 0)+1;if(h.cast)cast[e]=(cast[e] || 0)+1;
        }
      }
      for(const e of ["",...taken]){
        assert(Math.abs(count[e]/all-1/(taken.length+1))<.03,(e || "physical")+" "+count[e]/all);
        if(["poison","cold","lightning"].includes(e))assert(Math.abs(cast[e]/count[e]-does[e]/100)<.08,e+" "+cast[e]/count[e]);
      }
    }
    // Savage Crits.
    assert.deepEqual(hits("standard",cards(1,1),{opener:1,savage:15}),[11,5]);
    const power=(stats,counts)=>L.raidRule("standard",[],counts,[{stats}])?.power || 0;
    assert.deepEqual([power({pure:25},{standard:9}),power({pure:25},{standard:9,cow:1}),power({rainbow:40},{standard:9,cow:1,mirror:1}),power({rainbow:40},{standard:9,cow:1,mirror:1,eclipse:1}),power({small:50},{standard:5}),power({small:50},{standard:5,cow:1})],[25,0,0,40,50,0]);
    const vampire=L.finishes.findIndex(f=>f.id==="vampire");
    assert.deepEqual(hits("cow",[...cards(1,1),{name:"v",finish:vampire,level:3}],{moon:50}),[7,7,75]);assert.deepEqual(hits("cow",cards(1,3),{moon:50}),[5,50]);
    // Which passives count, and when.
    const damage=(id,steps,counts={[id]:1})=>{const rule=L.raidRule(id,steps.map(i=>id+i),counts);return rule && Object.fromEntries(Object.entries(plain(rule)).filter(([k,v])=>v!==unused[k]));};
    assert.deepEqual([damage("standard",[4,5]),damage("standard",[1,2,3],{standard:9}),damage("standard",[1,2,3,6],{standard:10})],[null,{twice:10,ramp:3},{twice:10,ramp:3,swarm:2,echo:5}]);
    assert.deepEqual([damage("mirror",[1,2,3]),damage("eclipse",[1,2,3,6]),damage("cow",[1,2,6])],[{crit:10,times:4,twice:10},{crit:15,times:3,sure:1,lucky:1},{crit:10,times:3,moon:50}]);
    const three={standard:1,mirror:1,jester:1};
    assert.equal(L.raidRule("standard",["celestial4"],{standard:5,mirror:5}),null);assert.equal(L.raidRule("standard",["celestial4"],three).crit,10,"Combined Arms helps every pack");
    // The chances are real, and the same raid always rolls the same.
    {
      const count={crit:0,lucky:0,twice:0,echo:0},n=6000,list=cards(...Array(11).fill(1));
      for(let i=0;i<n;i++){
        const go=rule=>L.packHits("raid"+i,"cow",list,{...unused,...rule});
        count.crit+=go({crit:15}).filter(h=>h.crit).length;count.lucky+=go({crit:15,lucky:1}).filter(h=>h.crit).length;
        count.twice+=go({twice:10}).filter(h=>h.twice).length;count.echo+=go({echo:5})[0].damage===10;
      }
      for(const [key,want,of] of [["crit",.15,n*11],["lucky",1-.85**2,n*11],["twice",.1,n*11],["echo",.05,n]])
        assert(Math.abs(count[key]/of-want)<5*Math.sqrt(want*(1-want)/of),key+" "+count[key]/of);
      assert.deepEqual(hits("cow",list,{crit:50}),hits("cow",list,{crit:50}));
    }
    const rule=(n,id,steps)=>plain(L.raidBonus(n,id,steps.map(i=>id+i))),six=[1,2,3,4,5,6];
    assert.deepEqual([rule(0,"standard",six),rule(3,"celestial",six),rule(0,"celestial",six),rule(0,"mirror",six),rule(2,"currency",six)],
      [bonus({luck:1,jackpot:3}),bonus({pay:105,luck:12,critEx:3}),bonus({luck:3,critEx:3}),bonus({pay:20,divines:1}),bonus({pay:90,luck:4,jackpot:3,dice:10})]);
    const paid=(counting,random,tree)=>{const {by,...all}=plain(L.partyBonus(0,counting,()=>random,tree));fired=by;return all;};let fired;
    assert.deepEqual(paid([{id:"mirror",pay:400},{id:"currency",pay:6},{id:"standard",pay:5}],.999,every),{exalts:91,divines:1,packs:{},jackpots:0});
    assert.deepEqual(paid([{id:"currency",pay:6},{id:"standard",pay:5}],0,every),{exalts:100,divines:0,packs:{standard:1},jackpots:2},"A jackpot pays ten times");
    assert.deepEqual(paid([{id:"celestial",pay:10,crits:4}],.999,["celestial5"]),{exalts:12,divines:0,packs:{},jackpots:0});
    assert.deepEqual(fired,{celestial5:4},"The fight shows which passives paid");
    paid([{id:"standard",pay:5}],0,every);assert.deepEqual(fired,{standard4:1,standard6:1});

    // Without the server's numbers there is no tree, whatever the save says.
    const kept=JSON.stringify(ctx.state),health=server.left;
    ctx.state.poe2Cards.raidTree={nodes:["standard1","standard4","standard5","celestial1"]};
    await t.visitBoss();assert.deepEqual(plain(t.myTree()),[]);assert.equal(t.bonusLeft(),30);
    server.xp=atPoints(3);server.left=server.health=9e6;await t.visitBoss();
    assert.deepEqual(plain(t.myTree()),["standard1","standard4","standard5"],"Three points, three passives");
    assert.deepEqual([t.freePoints(),t.extraLeft("standard")],[0,10]);
    ctx.state.poe2Cards.raidTree.nodes=["standard1","standard4","standard5"];
    assert.deepEqual([plain(t.myTree()),t.extraLeft("standard"),t.extraLeft("celestial")],[["standard1","standard4","standard5"],10,0]);
    assert.match(t.treeMove("standard1").why,/behind it first/);assert.equal(t.treeMove("standard5").label,"Give back");
    assert.match(t.treeMove("standard2").why,/Next point: level 11\./);assert.match(t.treeMove("eclipse6").why,/next to it first/);
    server.xp=atPoints(4);await t.visitBoss();
    assert.equal(t.freePoints(),1);assert.deepEqual(plain(t.treeMove("celestial3")),{label:"Take",nodes:["standard1","standard4","standard5","celestial3"]},"An Exalt passive, reached through Standard");
    server.elements=true;server.xp=1e6;await t.visitBoss();ctx.state.poe2Cards.raidTree.nodes=read(every);
    assert.match(t.treeMove(every.find(id=>!read(every).includes(id))).why,/All your points are used/);
    server.xp=atPoints(3);await t.visitBoss();ctx.state.poe2Cards.raidTree.nodes=["standard1","standard4","standard5"];
    // Until the raid server knows the elements, they can't be taken and don't count.
    {
      const deep=["standard1","standard4","standard5","standard6","standard7"];
      server.xp=atPoints(6);server.elements=false;await t.visitBoss();ctx.state.poe2Cards.raidTree.nodes=deep;
      assert.deepEqual(plain(t.myTree()),deep.slice(0,4));assert.match(t.treeMove("standard7").why,/next raid server update/);
      server.elements=true;await t.visitBoss();assert.deepEqual(plain(t.myTree()),deep);assert.equal(t.treeMove("standard7").label,"Give back");assert.match(t.treeMove("standard6").why,/behind it first/);
      server.xp=atPoints(3);await t.visitBoss();ctx.state.poe2Cards.raidTree.nodes=["standard1","standard4","standard5"];
    }
    // A fight: more damage, no more pay for it, and the bonus on top.
    const some=id=>sealed().filter(b=>t.packFor(b).id===id),sum=list=>list.reduce((n,p)=>n+p.cards.reduce((m,card)=>m+t.cardHit(card,p.product),0),0);
    const mine=t.collectPacks(some("standard").slice(0,3),true),raid=raidOf(mine);
    assert(raid.damage>=sum(mine));
    assert.equal(raid.pay,mine.reduce((n,p)=>n+Math.floor(sum([p])/10),0),"More damage is no more pay");
    const before=raid.pay,luck=vm.runInContext("Math.random",ctx);
    vm.runInContext("Math.random=()=>0",ctx);await t.joinBoss(raid);ctx.luck=luck;vm.runInContext("Math.random=luck",ctx);
    const sent=server.calls.findLast(call=>call.action==="raid").body;
    assert.deepEqual(sent.tree,["standard1","standard4","standard5"]);assert.equal(server.seen.get(sent.id).counted,raid.damage,"The server gets the same hits");
    assert.deepEqual([raid.xp.gained,raid.xp.from,raid.xp.to],[raid.damage,8,L.levelOf(atPoints(3)+raid.damage)]);assert.equal(raid.xp.xp,server.xp);
    assert.equal(raid.sent,true);assert.equal(raid.pay-before,before*9);assert.match(raid.bonus,/3 jackpots!$/);
    // Standard Packs use up their own ten first, then the thirty for all packs.
    assert.deepEqual([t.bonusLeft(),t.extraLeft("standard")],[30,7]);
    ctx.state.poe2Cards.raidTree.used=29;ctx.state.poe2Cards.raidTree.extra={standard:9};
    const over=t.collectPacks([...some("standard").slice(0,3),...some("eclipse").slice(0,2)],true),last=raidOf(over);
    assert.deepEqual(plain(last.counting.map(p=>[p.id,!!p.extra])),[["eclipse",false],["standard",true]],"The dearest pack counts first");
    await t.joinBoss(last);assert.deepEqual([t.bonusLeft(),t.extraLeft("standard")],[0,0]);
    const none=raidOf(t.collectPacks(sealed().slice(0,1),true)),pay=none.pay;await t.joinBoss(none);assert.equal(none.pay,pay);assert.equal(none.bonus,undefined);
    ctx.state.poe2Cards.raidTree.day="2026-12-01";assert.deepEqual([t.bonusLeft(),t.extraLeft("standard")],[30,10],"A new boss, a new start");
    // Jewels: only an open socket counts, the server hears which ones, and what
    // it finds is shown. The save keeps them through every other change.
    {
      const gem=(n,stats,rare=false)=>({id:String(n).repeat(16),kind:"ruby",rare,stats}),one=gem(1,{power:8,finisher:1},true),two=gem(2,{pay:6});
      ctx.state.poe2Cards.raidTree={nodes:["standard1","standard4","standard5"]};
      assert.deepEqual(plain(t.mySockets()),[null,null,null,null,null,null]);
      t.putJewel(0,one);t.putJewel(1,two);
      assert.deepEqual([t.mySockets()[0]?.id,t.mySockets()[1]],[one.id,null],"The second socket is closed");
      t.putJewel(0,two);assert.deepEqual(plain(t.savedSockets().map(j=>j?.id)),[two.id,null,null,null,null,null],"A jewel is only in one socket");
      t.putJewel(0,one);
      const opened=t.collectPacks(some("standard").slice(0,2),true),hunt=raidOf(opened);
      hunt.jewels=t.mySockets().filter(Boolean);assert.deepEqual(plain(hunt.jewels),[one]);
      assert(opened.every(p=>p.rule.power===8 && p.rule.finisher===1));
      assert.deepEqual(plain(ctx.state.poe2Cards.dailyRaid.jewels),{0:one.id});
      assert.deepEqual(plain(t.raidPassives({tree:[],jewels:[one],opened:{standard:2},allies:[]}).map(p=>p.node.name)),["Finisher"]);
      server.bag=[one,two];server.jewels=[gem(3,{crit:4}),{id:"bad",kind:"ruby",stats:{}},gem(4,{power:999})];
      await t.joinBoss(hunt);delete server.jewels;
      assert.deepEqual(plain(server.calls.findLast(call=>call.action==="raid").body.jewels),{0:one.id});
      assert.deepEqual(plain(hunt.found.map(j=>[j.id,j.stats])),[["3".repeat(16),{crit:4}],["4".repeat(16),{}]],"Impossible stats are left out");
      assert.equal(server.seen.get(hunt.id || server.calls.findLast(call=>call.action==="raid").body.id).counted,hunt.damage,"The server gets the same hits with a jewel");
      assert.equal(t.savedSockets()[0].id,one.id,"The bonus keeps the sockets");
      // A jewel the server no longer has leaves its socket.
      t.takeBag({jewels:[two],most:60,trades:[{id:"t",mine:false,done:false,name:"Bex",level:5,give:[two],get:[one]}]});
      assert.deepEqual(plain(t.savedSockets()),[null,null,null,null,null,null]);
      assert.equal(t.gemName(one),"Finisher Ruby");assert.deepEqual(plain(t.gemStats(two)),["+6% Ex"]);
      assert.deepEqual(plain(L.raidBonus(2,"standard",[],[two,gem(5,{friend:3,golden:1})])),{...bonus({pay:40+6+6,luck:4}),critEx:1});
      ctx.state.poe2Cards.raidTree={nodes:["standard1","standard4","standard5"]};
    }
    // A friend's own passives and limit are theirs, not yours.
    const [friend]=t.raidParty(t.readAllies([{name:"Bex",damage:700,tree:["celestial1","celestial2"],counts:{celestial:3},kinds:[["celestial",6,66,700,600]],packs:[]}]));
    assert.deepEqual([friend.pay,friend.counts.celestial,plain(friend.tree)],[60,3,["celestial1","celestial2"]]);
    await t.payBonus({allies:[friend],tree:[],counting:[],day},"x");assert.equal(friend.pay,70,"35% more for half of the packs");
    ctx.state=JSON.parse(kept);server.left=health;server.health=20000;delete server.xp;await t.visitBoss();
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
  assert.match(t.bossAway(),/is beaten/);
  const late=raidOf(t.collectPacks(sealed().slice(0,2),true));await t.joinBoss(late);
  assert(late.to<=late.from);assert.match(t.raidOutcome(late).title,/already beaten/);
  // A refused raid waits, but one the server can never take is let go.
  t.collectPacks(sealed().slice(0,1),true);
  for(const [code,waits] of [["packs_used",true],["offline",true],["bad_card",false]]){
    server.refuse=code;await assert.rejects(t.sendRaid(),new RegExp(code));
    assert.equal(!!ctx.state.poe2Cards.dailyRaid,waits,code);
  }
  assert.deepEqual([null," <b>Al</b>  x ","","a".repeat(30)].map(t.cleanRaidName),["Exile","bAlb x","Exile","a".repeat(20)]);
  server.refuse="offline";await t.visitBoss();assert.doesNotMatch(t.bossAway(),/can’t be reached/,"One missed answer changes nothing");
  ahead=130000;await t.visitBoss();assert.match(t.bossAway(),/can’t be reached/);
  console.log("Boss of the day: damage, pay, saves, party, loot and lost answers passed.");
})().catch(error=>{console.error(error);process.exit(1);});
