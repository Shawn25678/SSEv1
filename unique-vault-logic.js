// Pure card rules shared by the Cards view and its tests. No DOM, storage,
// network, prices or saved state. Load before unique-vault.js.
(() => {
  "use strict";

  // Shift 10% of the Special interval to ordinary foils. The total foil
  // chance stays fixed, including on the scaled duplicate trade roll.
  const mirrorNote="Black mirror · Tilt to move the reflection across the Path of Exile II logo.";
  const finishes = [
    {id:"standard", weight:9000, name:"Standard", note:"Original colours on matte stock with a copper frame.", back:mirrorNote},
    {id:"holo", weight:991, name:"Holofoil", note:"Cosmos · A field of foil specks and spirals reflects the item’s colours.", back:mirrorNote},
    {id:"gold", weight:9, name:"Special Holofoil", note:"Ember · Sparks rise through red lacquer. Tilt the card to catch the light in the rubies.", back:mirrorNote},
    // Never pulled from a pack. Only a Vaal Orb can make one.
    {id:"corrupted", weight:0, name:"Corrupted Foil", note:"Vaal · Blood-red foil under the seal of the Vaal. Made only with a Vaal Orb.", back:mirrorNote},
    // No tickets in the standard finish or trade tables.
    {id:"vampire", weight:0, name:"Vampire Foil", note:"Bloodmoon · Exclusive to the final card of the CoW pack.", back:mirrorNote}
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

  const bands = [20,5,1,.1,.03,0];
  const tierWeights = [10,30,70,140,240,400];
  const UNKNOWN_WEIGHT = 120, PRICE_LIFETIME = 2*60*60*1000;
  const exaltSteps = [
    [0,480],[1,420],[1.25,400],[1.5,380],[1.75,360],[2,340],[3,320],[4,300],
    [5,280],[7.5,255],[10,230],[15,205],[20,180],[25,150],[50,130],[75,115],[100,100]
  ];
  const divineSteps = [
    [1,90],[1.5,80],[2,70],[2.5,62],[3,55],[3.5,49],[4,44],[4.5,39],
    [5,34],[7.5,28],[10,23],[15,18],[20,14],[30,10],[50,7],[100,5],[200,3],[500,1]
  ];
  function priceRanges(rate){
    // Never let an Ex threshold cross the 1 Div boundary as the league moves.
    // A Div quote can exist before the exchange rate has arrived.
    const low=Number.isFinite(rate) && rate>0 ?
      exaltSteps.filter(([min])=>min<rate).map(([min,weight])=>({min:min/rate,amount:min,unit:"Ex",weight,count:0})) :
      [[0,400],[.03,240],[.1,140]].map(([min,weight])=>({min,amount:min,unit:"Div",weight,count:0}));
    const high=divineSteps.map(([min,weight])=>({min,amount:min,unit:"Div",weight,count:0}));
    // Split the 20 Ex step at its inclusive boundary. Exactly 20 keeps
    // its own base weight, while prices above it receive no common bonus.
    const cutoff=Number.isFinite(rate) && rate>0?20/rate:-1;
    if(cutoff>0 && cutoff<2){
      const steps=cutoff<1?low:high;
      const i=steps.findLastIndex(row=>row.min<=cutoff);
      steps.splice(i+1,0,{...steps[i],min:cutoff,amount:20,unit:"Ex",above:true});
    }
    for(const step of [...low,...high]){
      if(step.min>=2)step.weight=step.weight*99/100;
      else if(step.min<=cutoff && !step.above)step.weight=step.weight*101/100;
    }
    const offline=[...tierWeights,UNKNOWN_WEIGHT].map((weight,i)=>({
      weight,count:0,label:i===tierWeights.length?"Unranked":"Offline T"+i
    }));
    return {low,high,ranges:[...low,...high],offline};
  }
  // Extend an occupied row up to the next occupied step. Never combine
  // two different live weights, or bridge the Ex / Div table boundary.
  function occupiedRanges(steps,end){
    const filled=steps.filter(row=>row.count);
    return filled.map((row,i)=>{
      const start=i?row:steps[0],next=filled[i+1]||end;
      const upper=next && (next.above?"≤":"<")+next.amount+" "+next.unit;
      const label=!next?start.amount+"+ Div":!start.amount?upper.replace(/^([<≤])/,"$1 "):
        next.above && start.min===next.min?start.amount+" "+start.unit:
        (start.above?">":"")+start.amount+(start.unit===next.unit?"":" "+start.unit)+" to "+upper;
      return {...row,label};
    });
  }

  function bestRollWeights(entries,total,rolls=2){
    const result=new Map();
    entries.sort((a,b)=>a.value-b.value);
    let lower=0;
    for(let i=0;i<entries.length;){
      let end=i+1,equal=entries[i].weight;
      while(end<entries.length && entries[end].value===entries[i].value)equal+=entries[end++].weight;
      const lo=lower/total,hi=(lower+equal)/total;
      const multiplier=rolls===3 ? hi*hi+hi*lo+lo*lo : (2*lower+equal)/total;
      for(;i<end;i++)result.set(entries[i].id,entries[i].weight*multiplier);
      lower+=equal;
    }
    return result;
  }

  function ratePercent(p){
    if(!Number.isFinite(p) || p<0)return "—";
    if(p>=.99995 && p<1)return ">99.99%";
    const n=p*100;
    if(n===0)return "0%";
    if(n<.000001)return "<0.000001%";
    return Number(n.toFixed(n>=.1?2:2-Math.floor(Math.log10(n))))+"%";
  }

  function bountyDay(at=Date.now()){
    return new Date(at).setHours(0,0,0,0);
  }

  function mixSeed(seed) {
    let index = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    index = Math.imul(index ^ (index >>> 15), 0x846ca68b);
    return (index ^ (index >>> 16)) >>> 0;
  }

  function nextMonday(at){
    const date=new Date(at);
    date.setDate(date.getDate()+7-(date.getDay()+6)%7);
    date.setHours(0,0,0,0);
    return date.getTime();
  }

  // A Vaal Orb on a Standard or Holofoil copy: 15% Corrupted Foil,
  // 60% no change, 25% destroyed. The saved seed decides, so a reload can never reroll it.
  const VAAL_ODDS=Object.freeze({foil:.15,none:.60,brick:.25});
  function vaalOutcome(seed){
    if(!Number.isSafeInteger(seed) || seed<0)return null;
    const t=mixSeed(seed>>>0 ^ 0x5a17c0de)/4294967296;
    return t<VAAL_ODDS.foil?"foil":t<VAAL_ODDS.foil+VAAL_ODDS.none?"none":"brick";
  }

  // Boss raids. There is one boss of the day, shared by every player. The
  // server keeps his health; these are the rules both sides use. Only the
  // Arbiter for now. Olroth and the Trialmaster keep their art in
  // rank-coins/raid-art.js until their turn comes.
  const RAID_BOSSES=Object.freeze([
    {id:"arbiter",name:"The Arbiter of Ash",short:"The Arbiter of Ash",health:15000,loot:{divine:2}}
  ].map(Object.freeze));
  // A Mirror Pack hits harder, close to its price. Foils hit three times as
  // hard as a Standard card. Special and Vampire foils, and anything worth a
  // Divine or more, are critical hits for ten times.
  const RAID_POWER={mirror:75};
  const HITS=Object.freeze([5,15,50]);
  // Nearly every card in a Mirror Pack is worth a Divine.
  const raidLevel=(rank,productId,{bonus=false,prized=false}={})=>prized && !Object.hasOwn(RAID_POWER,productId)?3:bonus || !rank?1:rank===1?2:3;
  // What a card does without passives. The boss pays for this much.
  const raidHit=(rank,productId,card)=>(Object.hasOwn(RAID_POWER,productId)?RAID_POWER[productId]:1)*HITS[raidLevel(rank,productId,card)-1];
  // The passive tree is one tree with a branch for each pack. Every branch is a
  // ring of six: a first passive at the start, two on each side, and a last one
  // where the sides meet. Neighbouring branches are joined too. A passive works
  // for its own pack only, except `mixed`. Levels give the points, and they can be
  // spent anywhere the path reaches. Nothing here changes a card's odds.
  //
  // Damage, in per cent where it is a chance: crit, and multi: times a critical
  // hit does more than double. lucky: roll it twice. sure: the biggest hits
  // always crit. mixed: crit for all packs in a raid with three kinds. twice: a
  // card hits twice. echo: the whole pack does. ramp: 1 more after this many
  // cards. swarm: more for each card with ten of these packs in one fight. shock:
  // more for the other cards beside a biggest hit. moon: per cent more with a
  // Vampire Foil.
  // Rewards: pay and luck: per cent more Ex and chance of a free pack. each: for
  // each other player. more: packs that count past the usual limit. jackpot:
  // chance of ten times the Ex. dice: up to this much Ex. critEx: Ex for each
  // critical hit. gift: for each pack.
  const SWARM=10,TREE_RING=[[1,2],[2,3],[3,6],[1,4],[4,5],[5,6]];
  const RAID_TREES=Object.freeze({
    standard:{nodes:[
      {name:"Quick Hands",orb:"whetstone",text:"Cards have a 10% chance to hit twice.",twice:10},
      {name:"Momentum",orb:"aug",text:"After every 3 cards in a pack, your hits do 1 more damage.",ramp:3},
      {name:"Swarm",orb:"transmute",text:"Bring 10 or more of these packs: each card does 2 more damage.",swarm:2},
      {name:"Jackpot",orb:"alch",text:"Each pack has a 3% chance to pay 10 times the Ex.",jackpot:3},
      {name:"Bulk Order",orb:"artificers",text:"Bonuses work for 10 more packs on each boss.",more:10},
      {name:"Encore",orb:"chance",text:"Each pack has a 5% chance to hit twice with every card, and a 1% chance to give a free pack.",echo:5,luck:1}]},
    celestial:{nodes:[
      {name:"Keen Edge",orb:"exalted",text:"Cards have a 10% chance to crit. A crit does double damage.",crit:10},
      {name:"Shared Glory",orb:"greater-exalted-orb",text:"Earn 15% more Ex for each friend in your party.",each:{pay:15}},
      {name:"Good Company",orb:"gcp",text:"Each friend in your party adds a 1% chance of a free pack.",each:{luck:1}},
      {name:"Combined Arms",orb:"regal",text:"Bring 3 or more kinds of packs: all your cards get 10% more crit chance.",mixed:10},
      {name:"Blood Money",orb:"vaal",text:"Each crit earns 3 Ex.",critEx:3},
      {name:"Second Helping",orb:"perfect-exalted-orb",text:"Each pack has a 3% chance to give a free one.",luck:3}]},
    eclipse:{nodes:[
      {name:"Deadly Aim",orb:"divine",text:"Cards have a 15% chance to crit. A crit does double damage.",crit:15},
      {name:"Cruelty",orb:"annul",text:"Crits do triple damage instead of double.",multi:1},
      {name:"Executioner",orb:"fracturing-orb",text:"Your biggest hits always crit.",sure:1},
      {name:"Tithe",orb:"alch",text:"Earn 40% more Ex.",pay:40},
      {name:"Long Service",orb:"artificers",text:"Bonuses work for 10 more packs on each boss.",more:10},
      {name:"Divine Fortune",orb:"chance",text:"Each card gets two tries to crit. Each pack has a 3% chance to give a free one.",lucky:1,luck:3}]},
    currency:{nodes:[
      {name:"Coin Toss",orb:"chaos",text:"Cards have a 15% chance to hit twice.",twice:15},
      {name:"Plunder",orb:"alch",text:"Earn 20% more Ex.",pay:20},
      {name:"High Stakes",orb:"greater-chaos-orb",text:"Each pack has a 3% chance to pay 10 times the Ex.",jackpot:3},
      {name:"Static Charge",orb:"orb-of-extraction",text:"A biggest hit shocks him: the other cards in that pack do 3 more damage.",shock:3},
      {name:"Fair Share",orb:"gcp",text:"Earn 15% more Ex for each friend in your party.",each:{pay:15}},
      {name:"Loaded Dice",orb:"perfect-chaos-orb",text:"Each pack pays 0 to 10 extra Ex.",dice:10}]},
    mirror:{nodes:[
      {name:"Reflection",orb:"mirror",text:"Cards have a 10% chance to hit twice.",twice:10},
      {name:"Sharp Edges",orb:"etcher",text:"Cards have a 15% chance to crit. A crit does double damage.",crit:15},
      {name:"Glass Cannon",orb:"bauble",text:"Crits do 4 times the damage, but you crit 5% less often.",multi:2,crit:-5},
      {name:"Silver Lining",orb:"greater-exalted-orb",text:"Earn 20% more Ex.",pay:20},
      {name:"Hall of Mirrors",orb:"hinekoras-lock",text:"Earn 20% more Ex for each friend in your party.",each:{pay:20}},
      {name:"Kalandra’s Due",orb:"divine",text:"Each pack pays 1 extra Divine Orb.",gift:{divines:1}}]},
    cow:{nodes:[
      {name:"Bloodlust",orb:"scrap",text:"Cards have a 10% chance to crit. A crit does double damage.",crit:10},
      {name:"Blood Moon",orb:"vaal",text:"A Vampire Foil in a pack makes the whole pack do 50% more damage.",moon:50},
      {name:"Stampede",orb:"chaos",text:"Bring 10 or more of these packs: each card does 2 more damage.",swarm:2},
      {name:"Herd Instinct",orb:"gcp",text:"Earn 10% more Ex for each friend in your party.",each:{pay:10}},
      {name:"Greener Pastures",orb:"artificers",text:"Bonuses work for 10 more packs on each boss.",more:10},
      {name:"Stray Cow",orb:"chance",text:"Crits do triple damage. Each pack has a 1% chance to give a free one.",multi:1,luck:1}]}
  });
  const TREE_PACKS=Object.keys(RAID_TREES);
  for(const id of TREE_PACKS)RAID_TREES[id].nodes.forEach((node,i)=>{node.id=id+(i+1);Object.freeze(node);});
  // Which passives touch. The start touches the first one of each branch.
  const TREE_LINKS=[...TREE_PACKS.flatMap((id,i)=>[["start",id+1],...TREE_RING.map(([a,b])=>[id+a,id+b]),[id+5,TREE_PACKS[(i+1)%TREE_PACKS.length]+3]]),["start","hunter"]];
  // The one passive that belongs to no pack. The server does the finding.
  const JEWEL_CHANCE=5,JEWEL_PACKS=30;
  const HUNTER=Object.freeze({id:"hunter",name:"Jewel Hunter",orb:"perfect-jewellers-orb",hunter:1,text:"Your first "+JEWEL_PACKS+" packs on each boss have a "+JEWEL_CHANCE+"% chance to find a jewel."});
  // Jewels go into the six sockets around the tree. Each opens with a passive
  // beside it. The numbers of a stat add up, but a special one works once.
  const JEWELS=Object.freeze({
    ruby:{power:[3,8],big:[2,5],holo:[1,2]},
    emerald:{crit:[1,4],twice:[1,4],echo:[1,3]},
    sapphire:{pay:[3,6],friend:[1,3],find:[1,2]}
  });
  const JEWEL_SPECIALS=Object.freeze({opener:1,finisher:1,chain:1,pure:25,rainbow:40,small:50,triple:1,golden:1,lucky:1});
  const TREE_SOCKETS=TREE_PACKS.map((id,i)=>[id+5,TREE_PACKS[(i+1)%TREE_PACKS.length]+3]);
  const socketOpen=(i,tree)=>TREE_SOCKETS[i].some(id=>tree.includes(id));
  const jewelSum=(key,jewels)=>jewels.reduce((n,{stats})=>Object.hasOwn(JEWEL_SPECIALS,key)?Math.max(n,stats[key] || 0):n+(stats[key] || 0),0);
  const JEWEL_WORDS=Object.freeze({power:n=>"+"+n+"% damage",big:n=>"Biggest hits do "+n+" more damage",holo:n=>"Holofoils do "+n+" more damage",
    crit:n=>"+"+n+"% crit chance",twice:n=>"+"+n+"% chance to hit twice",echo:n=>n+"% chance a whole pack hits twice",
    pay:n=>"+"+n+"% Ex",friend:n=>"+"+n+"% Ex for each friend",find:n=>"+"+n+"% chance to find jewels"});
  // A rare jewel is named after its special stat.
  const JEWEL_POWERS=Object.freeze({
    opener:["Ambush","The first card of every pack always crits."],
    finisher:["Finisher","The last card of every pack does triple damage."],
    chain:["Chain Reaction","The card after a crit hits twice."],
    pure:["Purist","Bring only one kind of pack: 25% more damage."],
    rainbow:["Collector","Bring 4 or more kinds of packs: 40% more damage."],
    small:["Lone Wolf","Bring 5 packs or fewer: 50% more damage."],
    triple:["Triple Tap","Cards that hit twice hit 3 times instead."],
    golden:["Gold Vein","Each crit earns 1 Ex."],
    lucky:["Second Sight","Each card gets two tries to crit."]});
  // A jewel as the server or a save gives it. Anything strange is left out.
  function readJewel(jewel){
    if(!jewel || typeof jewel!=="object" || !(jewel.kind==="diamond" || Object.hasOwn(JEWELS,jewel.kind)) || !jewel.stats || typeof jewel.stats!=="object")return null;
    const stats={};
    for(const [key,n] of Object.entries(jewel.stats)){
      const most=Object.hasOwn(JEWEL_SPECIALS,key)?JEWEL_SPECIALS[key]:Object.values(JEWELS).find(pool=>Object.hasOwn(pool,key))?.[key][1];
      if(most && Number.isInteger(n) && n>0 && n<=most)stats[key]=n;
    }
    return {id:typeof jewel.id==="string" && /^[0-9a-f]{16}$/.test(jewel.id)?jewel.id:"",kind:jewel.kind,rare:jewel.rare===true,stats};
  }
  // Keeps what the points pay for and the start reaches. Without `points`, for
  // passives the server has checked already, only the path counts.
  function readTree(taken,points=TREE_PACKS.length*6+1){
    const want=new Set(Array.isArray(taken)?taken:[]),own=new Set(["start"]);
    for(let found=true;found;){
      found=false;
      for(const [a,b] of TREE_LINKS)for(const [from,to] of [[a,b],[b,a]])
        if(own.size<=points && own.has(from) && want.has(to) && !own.has(to)){own.add(to);found=true;}
    }
    own.delete("start");
    return [...own];
  }
  // All damage a player ever did to raid bosses is their XP. Level 100 takes
  // 490,050. Every third level gives a point for the passive tree: the first at
  // level 2, the last of 33 at level 98.
  const MAX_LEVEL=100;
  const levelXp=level=>50*(level-1)**2;
  const levelOf=xp=>Math.min(MAX_LEVEL,1+Math.floor(Math.sqrt(Math.max(0,xp)/50)));
  const levelPoints=level=>Math.floor((level+1)/3);
  const takenIn=(id,tree)=>Object.hasOwn(RAID_TREES,id)?RAID_TREES[id].nodes.filter(node=>tree.includes(node.id)):[];
  const VAMPIRE_FOIL=finishes.findIndex(f=>f.id==="vampire");
  // How the damage passives of one kind of pack add up. Without any, null.
  function raidRule(id,tree,counts,jewels=[]){
    const own=key=>jewelSum(key,jewels),sum=key=>takenIn(id,tree).reduce((n,node)=>n+(node[key] || 0),0)+own(key);
    const kinds=Object.values(counts).filter(n=>n>0),packs=kinds.reduce((a,b)=>a+b,0);
    // Combined Arms helps every pack in a raid with three kinds or more.
    const mixed=kinds.length>=3?Object.keys(RAID_TREES).flatMap(k=>takenIn(k,tree)).reduce((n,node)=>n+(node.mixed || 0),0):0;
    const rule={crit:sum("crit")+mixed,times:2+sum("multi"),lucky:sum("lucky"),sure:sum("sure"),twice:sum("twice"),ramp:sum("ramp"),
      swarm:(counts[id] || 0)>=SWARM?sum("swarm"):0,shock:sum("shock"),moon:sum("moon"),echo:sum("echo"),
      big:own("big"),holo:own("holo"),opener:own("opener"),finisher:own("finisher"),chain:own("chain"),triple:own("triple"),
      power:own("power")+(kinds.length===1?own("pure"):0)+(kinds.length>=4?own("rainbow"):0)+(packs<=5?own("small"):0)};
    return Object.entries(rule).some(([key,n])=>n && key!=="times")?rule:null;
  }
  // The rolls come from the raid's own id and the cards in the pack, so the
  // server gets the same ones and nobody has to send them.
  function packRolls(raid,id,cards){
    let h=0x811c9dc5;
    for(const ch of raid+id+cards.map(c=>c.name+c.finish).join())h=Math.imul(h^ch.charCodeAt(0),0x01000193);
    return (card,kind)=>mixSeed((h+Math.imul(card*8+kind+1,0x9e3779b1))>>>0)/4294967296*100;
  }
  // The passives that change a whole pack.
  function packEffects(raid,id,cards,rule){
    const big=cards.filter(c=>c.level===3).length;
    return {moon:!!rule.moon && cards.some(c=>c.finish===VAMPIRE_FOIL),echo:packRolls(raid,id,cards)(99,0)<rule.echo,shock:!!rule.shock && big>0 && cards.length>1};
  }
  // What each card of a pack does. `cards` are {name,finish,level}: level 1 is a
  // Standard or currency card, 2 a Holofoil and 3 one of the biggest hits.
  function packHits(raid,id,cards,rule){
    const power=RAID_POWER[id] || 1;
    if(!rule)return cards.map(({level})=>({damage:power*HITS[level-1]}));
    const roll=packRolls(raid,id,cards),big=cards.filter(c=>c.level===3).length;
    const {moon,echo}=packEffects(raid,id,cards,rule),all=(1+(moon?rule.moon/100:0))*(echo?2:1)*(1+rule.power/100);
    let last=false;
    return cards.map(({level},i)=>{
      const base=HITS[level-1]+rule.swarm+(rule.ramp?Math.floor(i/rule.ramp):0)+(big>(level===3?1:0)?rule.shock:0)+(level===3?rule.big:level===2?rule.holo:0);
      const luck=rule.lucky?Math.min(roll(i,0),roll(i,1)):roll(i,0),crit=luck<rule.crit || !!rule.sure && level===3 || !!rule.opener && !i,twice=roll(i,2)<rule.twice || !!rule.chain && last;
      last=crit;
      return {damage:Math.floor(power*base*(crit?rule.times:1)*(twice?rule.triple?3:2:1)*(rule.finisher && i===cards.length-1?3:1)*all+1e-6),...(crit?{crit}:{}),...(twice?{twice}:{})};
    });
  }
  const raidDamageOf=box=>box?.item && Number.isSafeInteger(box.raid) && box.raid>0 && box.raid<=100000?box.raid:0;
  // Hurting a boss pays 1 Exalted Orb for every 10 damage. The pay is saved
  // with the damage, so raids fought before it existed stay as they were.
  const RAID_PAY=10;
  const raidPay=damage=>Math.floor(damage/RAID_PAY);
  const raidPayOf=box=>{
    const damage=raidDamageOf(box);
    return damage && Number.isSafeInteger(box.raidPay) && box.raidPay>0 && box.raidPay<=raidPay(damage)?box.raidPay:0;
  };
  // A live party pays extra for each other player in the fight: a share of your
  // own pay, and a chance of a second sealed pack for each one you opened. The
  // cards inside packs keep their usual odds.
  // A pack's own raid tree adds to both. All of it counts for a limited number
  // of packs on each boss, so opening packs never becomes a way to earn endlessly.
  const PARTY_PAY=20,PARTY_LUCK=2,BONUS_PACKS=30;
  const raidBonus=(others,id,tree=[],jewels=[])=>{
    const n=Math.max(0,Math.min(3,Math.floor(others) || 0)),sum=read=>takenIn(id,tree).reduce((all,node)=>all+(read(node) || 0),0);
    return {pay:PARTY_PAY*n+jewelSum("pay",jewels)+n*jewelSum("friend",jewels)+sum(node=>(node.pay || 0)+n*(node.each?.pay || 0)),luck:PARTY_LUCK*n+sum(node=>(node.luck || 0)+n*(node.each?.luck || 0)),
      divines:sum(node=>node.gift?.divines),jackpot:sum(node=>node.jackpot),dice:sum(node=>node.dice),critEx:sum(node=>node.critEx)+jewelSum("golden",jewels)};
  };
  const morePacks=(id,tree)=>takenIn(id,tree).reduce((n,node)=>n+(node.more || 0),0);
  // `counting` is the packs it counts for, as {id,pay,crits}.
  function partyBonus(others,counting,random=Math.random,tree=[],jewels=[]){
    const packs={},by={},did=(id,key,n=1)=>{for(const node of takenIn(id,tree))if(node[key] || node.each?.[key] && others>0)by[node.id]=(by[node.id] || 0)+n;};
    let exalts=0,divines=0,jackpots=0;
    for(const {id,pay,crits=0} of counting){
      const bonus=raidBonus(others,id,tree,jewels),won=random()*100<bonus.jackpot;
      const dice=Math.floor(random()*(bonus.dice+1));
      exalts+=pay*(bonus.pay+(won?900:0))+100*(crits*bonus.critEx+dice);
      divines+=bonus.divines;if(won){jackpots++;did(id,"jackpot");}
      if(dice)did(id,"dice");
      if(pay)did(id,"pay");
      if(crits)did(id,"critEx",crits);
      if(bonus.divines)did(id,"gift");
      // The party's own luck comes first, the rest is thanks to the passives.
      const luck=random()*100;
      if(luck<bonus.luck){packs[id]=(packs[id] || 0)+1;if(luck>=PARTY_LUCK*Math.max(0,Math.min(3,others)))did(id,"luck");}
    }
    return {exalts:Math.floor(exalts/100),divines,packs,jackpots,by};
  }
  // A set is every card of one item type. A paused card counts only once it
  // is owned, so every set can still be completed.
  function collectionSets(items,owns,paused=new Set()){
    const sets=new Map();
    for(const item of items){
      const owned=owns(item.id);
      if(paused.has(item.id) && !owned)continue;
      const row=sets.get(item.type) || {type:item.type,total:0,owned:0};
      row.total++;
      if(owned)row.owned++;
      sets.set(item.type,row);
    }
    return [...sets.values()].sort((a,b)=>a.type.localeCompare(b.type));
  }
  // Totals for opened receipts. Each card is {item,rank,value}; value may be
  // null when unpriced. Currency bonus cards never count as foils.
  function summarizePulls(opened){
    let cards=0,holo=0,special=0,vampire=0,total=0,best=null,estimated=0;
    for(const pack of opened)for(const c of pack.cards){
      cards++;
      if(!c.item.bonus && c.rank===1)holo++;
      if(!c.item.bonus && c.rank===2)special++;
      if(finishes[c.rank]?.id==="vampire")vampire++;
      if(c.value!=null){
        if(c.estimated)estimated++;
        total+=c.value;
        if(!best || c.value>best.value)best=c;
      }
    }
    return {packsOpened:opened.filter(p=>p.product).length,cards,holo,special,vampire,total,best,estimated};
  }

  window.SSECardLogic=Object.freeze({finishes,foils,FOIL_CHANCE,rollFinish,savedFinish,bands,tierWeights,
    UNKNOWN_WEIGHT,PRICE_LIFETIME,exaltSteps,divineSteps,priceRanges,occupiedRanges,bestRollWeights,ratePercent,
    bountyDay,mixSeed,nextMonday,collectionSets,summarizePulls,VAAL_ODDS,vaalOutcome,
    RAID_BOSSES,RAID_PAY,raidPay,raidPayOf,raidHit,raidLevel,raidRule,packHits,packEffects,takenIn,PARTY_PAY,PARTY_LUCK,BONUS_PACKS,partyBonus,raidBonus,morePacks,RAID_TREES,TREE_LINKS,HUNTER,TREE_SOCKETS,socketOpen,JEWELS,JEWEL_SPECIALS,JEWEL_WORDS,JEWEL_POWERS,readJewel,MAX_LEVEL,levelXp,levelOf,levelPoints,readTree});
})();
