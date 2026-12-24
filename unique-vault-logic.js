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

  // The day for the daily extras, from the real time. It starts at the player's
  // own midnight. Another time zone never brings the next day early: at least 23
  // hours, the shortest day of the year, pass after the last day that was used.
  const HOUR=3600000;
  function playDay(at,last){
    if(!Number.isSafeInteger(at))return;
    const day=bountyDay(at);
    return Number.isSafeInteger(last) && last<=at+HOUR/4 && day-last<23*HOUR ? last : day;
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

  // One paid Booster Box a week, also after a change of time zone.
  function nextBox(at,last){
    const next=nextMonday(at);
    return last>0 && next-last<156*HOUR ? nextMonday(next) : next;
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
  // server keeps his health; these are the rules both sides use, and he
  // says who it is. Olroth and the Trialmaster keep their art in
  // rank-coins/raid-art.js until their turn comes.
  const RAID_BOSSES=Object.freeze([
    {id:"arbiter",name:"The Arbiter of Ash",short:"the Arbiter",health:15000,loot:{divine:2}},
    {id:"atziri",name:"Atziri, Queen of the Vaal",short:"Atziri",health:15000,loot:{divine:2},turns:.5}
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
  // where the sides meet. Neighbouring branches are joined too. Past the last one lies the pack's element. A passive works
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
  // each other player. jackpot:
  // chance of ten times the Ex. dice: up to this much Ex. critEx: Ex for each
  // critical hit. gift: for each pack.
  // Elements, from the passive past the end of each branch. Every pack you bring
  // has them, and they work inside one pack: poison adds up card by card, a
  // chilled boss takes more damage from the next cards, and a bleeding one takes
  // more from them.
  const POISON=2,FROZEN=3,LIGHTNING=10,BLEED=10,WOUNDS=4,CHILL=1.5,MELT=1.5,CHARGE=3;
  const SWARM=10,TREE_RING=[[1,2],[2,3],[3,6],[1,4],[4,5],[5,6],[6,7]];
  const RAID_TREES=Object.freeze({
    standard:{nodes:[
      {name:"Quick Hands",text:"Standard Pack cards have 10% chance to Hit twice",twice:10},
      {name:"Momentum",text:"Standard Pack cards gain 1 added Damage for every 3 cards before them in the pack",ramp:3},
      {name:"Swarm",text:"Adds 2 Damage to Standard Pack cards if you bring at least 10 Standard Packs",swarm:2},
      {name:"Jackpot",text:"Standard Packs have 5% chance to drop 10 times the Exalted Orbs",jackpot:5},
      {name:"Bulk Order",text:"Standard Packs have 4% chance to drop an additional sealed pack",luck:4},
      {name:"Encore",text:"Standard Packs have 5% chance for all their cards to Hit twice\nStandard Packs have 2% chance to drop an additional sealed pack",echo:5,luck:2},
      {name:"Venom",element:"poison",text:"Half of your cards deal Poison Damage\nPoison cards have 50% chance to Poison on Hit\nEach Poison adds 2 Damage to later cards in the same pack",poison:50}]},
    celestial:{nodes:[
      {name:"Keen Edge",text:"+10% to Critical Hit Chance with Exalt Packs",crit:10},
      {name:"Shared Glory",text:"25% increased Exalted Orbs from Exalt Packs per Ally in your Party",each:{pay:25}},
      {name:"Good Company",text:"+1% chance for Exalt Packs to drop an additional sealed pack, per Ally in your Party",each:{luck:1}},
      {name:"Combined Arms",text:"+10% to Critical Hit Chance with all packs if you bring at least 3 kinds of packs",mixed:10},
      {name:"Blood Money",text:"Gain 5 Exalted Orbs per Critical Hit with Exalt Packs",critEx:5},
      {name:"Second Helping",text:"Exalt Packs have 5% chance to drop an additional sealed pack",luck:5},
      {name:"Deep Freeze",element:"cold",bar:"Freeze",text:"Half of your cards deal Cold Damage and fill the Freeze bar\nCold cards have 30% chance to Chill on Hit\nChilled Bosses take 50% more Damage from the next 3 cards in the same pack",full:"Full Freeze bar: the Boss cannot Attack for 1.5 seconds, and other bars fill twice as fast",cold:30}]},
    eclipse:{nodes:[
      {name:"Deadly Aim",text:"+15% to Critical Hit Chance with Divine Packs",crit:15},
      {name:"Cruelty",text:"+100% to Critical Damage Bonus with Divine Packs\n(Critical Hits deal 3 times Damage instead of 2)",multi:1},
      {name:"Executioner",text:"Divine Pack cards always Critically Hit if they are special foils or worth at least a Divine Orb",sure:1},
      {name:"Tithe",text:"75% increased Exalted Orbs from Divine Packs",pay:75},
      {name:"Long Service",text:"Divine Packs have 3% chance to drop an additional sealed pack",luck:3},
      {name:"Divine Fortune",text:"Critical Hit Chance with Divine Packs is Lucky\n(Rolled twice, best result counts)\nDivine Packs have 4% chance to drop an additional sealed pack",lucky:1,luck:4},
      {name:"Ignite",element:"fire",bar:"Melt",text:"Half of your cards deal Fire Damage and fill the Melt bar\nCritical Hits with Fire cards Ignite, dealing 40% more Damage",full:"Full Melt bar: everyone in your Party deals 50% more Damage for 3 seconds",fire:40}]},
    currency:{nodes:[
      {name:"Coin Toss",text:"Currency Pack cards have 15% chance to Hit twice",twice:15},
      {name:"Plunder",text:"50% increased Exalted Orbs from Currency Packs",pay:50},
      {name:"High Stakes",text:"Currency Packs have 5% chance to drop 10 times the Exalted Orbs",jackpot:5},
      {name:"Static Charge",text:"Cards worth at least a Divine Orb add 3 Damage to the other cards in their Currency Pack",shock:3},
      {name:"Fair Share",text:"25% increased Exalted Orbs from Currency Packs per Ally in your Party",each:{pay:25}},
      {name:"Loaded Dice",text:"Currency Packs drop 0 to 30 additional Exalted Orbs",dice:30},
      {name:"Thunderstrike",element:"lightning",bar:"Overcharge",text:"Half of your cards deal Lightning Damage and fill the Overcharge bar\nLightning cards have 20% chance to Shock, adding 10 Damage to the Hit",full:"Full Overcharge bar: the next 3 cards of everyone in your Party always Critically Hit",lightning:20}]},
    mirror:{nodes:[
      {name:"Reflection",text:"Mirror Pack cards have 10% chance to Hit twice",twice:10},
      {name:"Sharp Edges",text:"+15% to Critical Hit Chance with Mirror Packs",crit:15},
      {name:"Glass Cannon",text:"+200% to Critical Damage Bonus with Mirror Packs\n(Critical Hits deal 4 times Damage instead of 2)\n−5% to Critical Hit Chance with Mirror Packs",multi:2,crit:-5},
      {name:"Silver Lining",text:"30% increased Exalted Orbs from Mirror Packs",pay:30},
      {name:"Hall of Mirrors",text:"20% increased Exalted Orbs from Mirror Packs per Ally in your Party",each:{pay:20}},
      {name:"Kalandra’s Due",text:"Mirror Packs drop an additional Divine Orb",gift:{divines:1}},
      {name:"Wither",element:"chaos",text:"Half of your cards deal Chaos Damage\nChaos cards inflict Wither\nLater cards in the same pack deal 20% increased Damage per Wither",chaos:20}]},
    cow:{nodes:[
      {name:"Bloodlust",text:"+10% to Critical Hit Chance with CoW packs",crit:10},
      {name:"Blood Moon",text:"CoW packs with a Vampire Foil deal 50% more Damage",moon:50},
      {name:"Feeding Frenzy",text:"Adds 2 Damage to CoW pack cards if you bring at least 10 CoW packs",swarm:2},
      {name:"Blood Pact",text:"25% increased Exalted Orbs from CoW packs per Ally in your Party",each:{pay:25}},
      {name:"Fresh Blood",text:"CoW packs have 4% chance to drop an additional sealed pack",luck:4},
      {name:"Exsanguinate",text:"+100% to Critical Damage Bonus with CoW packs\n(Critical Hits deal 3 times Damage instead of 2)\nCoW packs have 2% chance to drop an additional sealed pack",multi:1,luck:2},
      {name:"Open Wounds",element:"bleed",text:"Half of your cards become Bleed cards\nCritical Hits with Bleed cards inflict Bleeding\nBleeding adds 10 Damage to the next 4 cards in the same pack",bleed:1}]}
  });
  // Synergies: two passives of different packs that do something more together.
  // Each border between two branches has one, between two passives that face each
  // other without a path. It works for both of those packs. The others join two
  // elements, and work for every pack.
  // blight: chaos cards poison too. bitter: more cards chilled. storm: lightning
  // hits a chilled boss twice as hard. spark: the card after lightning crits.
  // burning: fire makes it bleed. fester: more for each poison while it bleeds.
  const SYNERGIES=[
    {packs:["standard","celestial"],needs:["standard4","celestial2"],name:"Shared Jackpot",text:"+3% chance for Standard and Exalt Packs to drop 10 times the Exalted Orbs",jackpot:3},
    {packs:["celestial","eclipse"],needs:["celestial4","eclipse2"],name:"Cruel Allies",text:"+100% to Critical Damage Bonus with Exalt and Divine Packs",multi:1},
    {packs:["eclipse","currency"],needs:["eclipse4","currency2"],name:"Royal Treasury",text:"40% increased Exalted Orbs from Divine and Currency Packs",pay:40},
    {packs:["currency","mirror"],needs:["currency4","mirror2"],name:"Charged Edges",text:"+10% to Critical Hit Chance with Currency and Mirror Packs",crit:10},
    {packs:["mirror","cow"],needs:["mirror4","cow2"],name:"Silver Moon",text:"15% increased Damage with Mirror and CoW packs",power:15},
    {packs:["cow","standard"],needs:["cow4","standard2"],name:"Night Hunt",text:"CoW and Standard Pack cards have +10% chance to Hit twice",twice:10},
    {needs:["standard7","mirror7"],name:"Blight",text:"Chaos cards have 50% chance to Poison on Hit",blight:50},
    {needs:["mirror7","celestial7"],name:"Bitter Cold",text:"Chill affects the next 5 cards instead of 3",bitter:2},
    {needs:["celestial7","currency7"],name:"Ice Storm",text:"Shock adds 20 Damage instead of 10 against Chilled Bosses",storm:1},
    {needs:["currency7","eclipse7"],name:"Flashpoint",text:"The next card in the pack always Critically Hits after a Shock",spark:1},
    {needs:["eclipse7","cow7"],name:"Burning Blood",text:"Ignite also inflicts Bleeding\n(Adds 10 Damage to the next 4 cards in the same pack)",burning:1},
    {needs:["cow7","standard7"],name:"Festering Wounds",text:"Each Poison adds 3 Damage instead of 2 against Bleeding Bosses",fester:1}
  ].map((row,i)=>Object.freeze({...row,id:"pair"+(i+1),...(row.packs?{}:{general:1})}));
  // The passives with the synergies they make. Only what goes through here has
  // any, so a server or a player without them gets the same numbers as before.
  // With NEWER in it, no part of a damage point is lost to rounding, and the
  // damage of jewels counts double. Both came with the synergies.
  const NEWER="rules2";
  const withPairs=tree=>[...tree,...(tree.length && !tree.includes(NEWER)?[NEWER]:[]),...SYNERGIES.filter(({id,needs})=>!tree.includes(id) && needs.every(n=>tree.includes(n))).map(pair=>pair.id)];
  const hasPairs=tree=>Array.isArray(tree) && tree.some(id=>id===NEWER || SYNERGIES.some(pair=>pair.id===id));
  const TREE_PACKS=Object.keys(RAID_TREES),ELEMENT_KEYS=["poison","cold","fire","lightning","chaos","bleed"];
  // The small passives around the tree. They work for every pack: five around
  // the start, then two in each gap between branches. Those of the fight itself:
  // stun: per cent more stun. life: per cent more health. armour: per cent less
  // from her attacks. wind: back up twice as fast. prime: a big pull stuns from
  // this much of the bar on. focus: per cent more for the element bars.
  const GENERAL=[
    {name:"Sharp Eye",text:"+5% to Critical Hit Chance",crit:5},
    {name:"Heavy Blows",text:"25% increased Stun Buildup",stun:25},
    {name:"Tough Hide",text:"25% increased maximum Life",life:25},
    {name:"Full Purse",text:"25% increased Exalted Orbs from all packs",pay:25},
    {name:"Nimble Fingers",text:"+5% chance to Hit twice",twice:5},
    {name:"Brute Force",text:"8% increased Damage",power:8},
    {name:"Shining Edge",text:"Adds 2 Damage to Holofoil cards",holo:2},
    {name:"Giant Slayer",text:"Adds 5 Damage to special foils and cards worth at least a Divine Orb",big:5},
    {name:"Elemental Focus",text:"Your cards fill the Freeze, Melt and Overcharge bars 50% faster",focus:50},
    {name:"Savage Crits",text:"15% more Damage with Critical Hits",savage:15},
    {name:"Skull Crusher",text:"Crushing Blows Stun at 55% Stun Buildup instead of 70%\n(The big cards that fill the screen are Crushing Blows)",prime:55},
    {name:"Good Friends",text:"15% increased Exalted Orbs from all packs per Ally in your Party",each:{pay:15}},
    {name:"Opening Strike",text:"The first card of each pack always Critically Hits",opener:1},
    {name:"Lucky Find",text:"All packs have 2% chance to drop an additional sealed pack",luck:2},
    {name:"Thick Armour",text:"20% less Damage taken from Boss Attacks",armour:20},
    {name:"Second Wind",text:"Get up 100% faster when Down and no Ally revives you\n(1.25 seconds instead of 2.5)",wind:1},
    {name:"Long Road",text:"20% increased Exalted Orbs from all packs",pay:20}].map((node,i)=>Object.freeze({...node,id:"any"+(i+1),general:1}));
  for(const id of TREE_PACKS)RAID_TREES[id].nodes.forEach((node,i)=>{node.id=id+(i+1);Object.freeze(node);});
  // Classes. You choose one. They have nothing to do with packs or cards: each has
  // its own way to fight, and the raid server works out when it does what. Its
  // answer names the passive, so the game only shows it. `kind` is the colour.
  const CLASSES={
    duelist:{name:"Duelist",tag:"Dodge and strike back",style:"Makes the boss miss, and makes every miss hurt.",nodes:[
      {name:"Riposte",kind:"damage",text:"40% increased Damage for 2 seconds when a Boss Attack fails to Hit you\n(Dodged, missed and interrupted Attacks count)"},
      {name:"Sidestep",kind:"defence",text:"35% chance to Dodge Boss Attacks"},
      {name:"Flurry",kind:"damage",text:"Riposte lasts 3 seconds instead of 2"},
      {name:"First Blood",kind:"damage",party:1,text:"25% increased Damage until the Boss’s first Attack\nAllies in your Party deal 15% increased Damage until the Boss’s first Attack\n(The first 5 seconds with 10 packs or more)"},
      {name:"Composure",kind:"defence",text:"Recover 30% of maximum Life when a Boss Attack fails to Hit you"},
      {name:"Flawless",kind:"reward",text:"25% increased Exalted Orbs if no Boss Attack Hits you during the fight"},
      {name:"Death Blow",kind:"damage",text:"50% increased Damage per Attack that failed to Hit you, for the last 3 seconds of the fight\n(Up to 150%)"}]},
    warlord:{name:"Warlord",tag:"Shouts for the whole party",style:"Shouts, and the whole party fights harder.",nodes:[
      {name:"War Cry",kind:"party",text:"You and Allies in your Party deal 20% increased Damage for the first 4 seconds of the fight"},
      {name:"Second Cry",kind:"party",text:"Shout again halfway through the fight\nYou and Allies in your Party deal 20% increased Damage for 4 seconds"},
      {name:"Thunderous Voice",kind:"party",text:"Your Shouts last 6 seconds instead of 4"},
      {name:"Shield Wall",kind:"party",text:"You and Allies in your Party take 20% less Damage from Boss Attacks"},
      {name:"No One Falls",kind:"party",text:"You and Allies in your Party get up 100% faster when Down\n(1.25 seconds instead of 2.5)"},
      {name:"Spoils of War",kind:"reward",text:"6% increased Exalted Orbs per Stun on the Boss during the fight\n(Up to 18%)"},
      {name:"Conquest",kind:"party",text:"You and Allies in your Party always Critically Hit Stunned Bosses"}]},
    diviner:{name:"Diviner",tag:"Foresees the best moments",style:"Knows what comes next, and waits for it.",nodes:[
      {name:"Prophecy",kind:"damage",text:"100% increased Damage for 1.5 seconds, once per fight\n(Starts at random in the first 6 seconds)"},
      {name:"Later Vision",kind:"damage",text:"Prophecy triggers a second time per fight\n(Starts at random, soon after the middle of the fight)"},
      {name:"Clear Vision",kind:"damage",text:"Prophecy lasts 2.5 seconds instead of 1.5"},
      {name:"Foresight",kind:"damage",text:"40% increased Damage while the Boss winds up an Attack\n(Each wind-up lasts 2 seconds)"},
      {name:"Brace",kind:"defence",party:1,text:"40% less Damage taken from Boss Attacks\nAllies in your Party take 15% less Damage from Boss Attacks"},
      {name:"Good Omens",kind:"reward",text:"5% increased Exalted Orbs per Attack the Boss makes, even if it fails to Hit\n(Up to 15%)"},
      {name:"Destiny",kind:"damage",text:"100% increased Damage for the last 2 seconds of the fight"}]},
    gambler:{name:"Gambler",tag:"Dice, coins and bets",style:"Rolls the dice before every fight, and bets on the end.",nodes:[
      {name:"Roll the Dice",kind:"damage",text:"Roll a die at the start of each fight\n5% increased Damage per point rolled\n(5% to 30%)"},
      {name:"Best of Two",kind:"damage",text:"Roll two dice at the start of each fight and keep the highest"},
      {name:"Hot Streak",kind:"damage",text:"After rolling a 5 or 6, roll another die halfway through the fight\n5% increased Damage per point rolled for the rest of the fight"},
      {name:"Coin Flip",kind:"reward",party:1,text:"Flip a coin each fight, 50% chance for Heads\n20% increased Exalted Orbs on Heads\nAllies in your Party find 5% increased Exalted Orbs on Heads"},
      {name:"Lucky Coin",kind:"reward",text:"+4% chance to find a Jewel per 50,000 Damage dealt, for each Heads during the fight"},
      {name:"Second Coin",kind:"reward",text:"Flip an additional coin each fight\n(Each Heads counts)"},
      {name:"All In",kind:"damage",text:"50% chance each fight to deal 100% increased Damage for the last 5 seconds of the fight"}]},
    illusionist:{name:"Illusionist",tag:"Images and decoys",style:"Fights next to images of themself, until the boss breaks them.",nodes:[
      {name:"Mirror Image",kind:"damage",text:"Start each fight with 1 Image\n12% increased Damage per Image\nLose 1 Image when a Boss Attack Hits you"},
      {name:"Twin",kind:"damage",text:"Start each fight with an additional Image"},
      {name:"Reform",kind:"damage",text:"Regain 1 Image when a Stun or Freeze interrupts a Boss Attack"},
      {name:"Decoy",kind:"defence",text:"A Decoy takes the first Boss Attack that would Hit you each fight"},
      {name:"Smoke",kind:"defence",party:1,text:"You and Allies in your Party take 50% less Damage from the next Boss Attack after your Decoy is Hit"},
      {name:"Sleight of Hand",kind:"reward",text:"15% increased Exalted Orbs per Image or Decoy destroyed during the fight"},
      {name:"Grand Illusion",kind:"damage",text:"Start each fight with an additional Image\n80% increased Damage for 2.5 seconds when an Image is destroyed"}]},
    bloodlord:{name:"Bloodlord",tag:"Stronger near death",style:"The closer to death, the harder they hit.",nodes:[
      {name:"Blood Rage",kind:"damage",text:"Up to 60% increased Damage based on missing Life\n(30% at half Life)"},
      {name:"Blood Price",kind:"damage",text:"Start each fight at 60% of maximum Life\n(24% increased Damage from Blood Rage)"},
      {name:"Frenzy",kind:"damage",text:"Blood Rage grants up to 90% increased Damage instead of 60%\n(45% at half Life)"},
      {name:"Drain",kind:"defence",party:1,text:"Recover 20% of maximum Life before each Boss Attack\nAllies in your Party Recover 10% of maximum Life before each Boss Attack"},
      {name:"Sated",kind:"damage",text:"25% increased Damage while on Full Life"},
      {name:"Blood Toll",kind:"reward",text:"15% increased Exalted Orbs per Attack that Hits you\n(Up to 45%)"},
      {name:"Undying",kind:"damage",text:"Once per fight, survive a killing Boss Attack with 30% of maximum Life\n80% increased Damage for 5 seconds when this happens"}]}
  };
  const CLASS_LINKS=[["start",1],[1,2],[2,3],[3,7],["start",4],[4,5],[5,6],[6,7]];
  for(const [id,own] of Object.entries(CLASSES))own.nodes.forEach((node,i)=>{
    node.id=id+(i+1);node.general=1;node.role=id;
    // What helps the party says whether it stacks.
    if(node.kind==="party")node.party=1;
    if(node.party)node.stacks="(Party Buff: stacks with other Classes, but not with a second "+own.name+")";
    Object.freeze(node);
  });
  const CLASS_NODES=Object.values(CLASSES).flatMap(({nodes})=>nodes);
  // Each class has a level of its own, from the damage done with it. Every level
  // is one point, so the highest one pays for all seven. The server has the same.
  const CLASS_XP=Object.freeze([0,1500,7500,20000,45000,80000,130000]);
  const classLevel=xp=>CLASS_XP.filter(n=>xp>=n).length;
  // The passives of one class that the points pay for and its start reaches. Of
  // a list with several classes only the first counts.
  function readClass(taken,points=7){
    const list=Array.isArray(taken)?taken:[],found=list.map(id=>CLASS_NODES.find(node=>node.id===id)).find(Boolean),own=[];
    if(!found)return own;
    for(let more=true;more && own.length<points;){
      const next=CLASS_LINKS.flatMap(([a,b])=>[[a,b],[b,a]]).find(([a,b])=>(a==="start" || own.includes(found.role+a)) && b!=="start" && list.includes(found.role+b) && !own.includes(found.role+b));
      if(next)own.push(found.role+next[1]);
      more=!!next;
    }
    return own;
  }
  const classOf=tree=>Array.isArray(tree)?CLASS_NODES.find(node=>tree.includes(node.id))?.role || "":"";
  // Which passives touch. The start touches the first one of each branch.
  const TREE_LINKS=[...TREE_PACKS.flatMap((id,i)=>[["start",id+1],...TREE_RING.map(([a,b])=>[id+a,id+b]),[id+5,TREE_PACKS[(i+1)%TREE_PACKS.length]+3]]),["start","hunter"],
    ...[1,2,3,4,5].map(n=>["start","any"+n]),...TREE_PACKS.flatMap((id,i)=>{const next=TREE_PACKS[(i+1)%TREE_PACKS.length],a="any"+(6+2*i),b="any"+(7+2*i);return [[id+5,a],[a,id+6],[next+3,b],[b,next+6]];})];
  // The one passive that belongs to no pack. The server does the finding. This
  // is what servers from before the drops do; newer ones send their own numbers.
  const JEWEL_CHANCE=7,JEWEL_PACKS=30;
  const HUNTER=Object.freeze({id:"hunter",name:"Jewel Hunter",hunter:1,text:JEWEL_CHANCE+"% chance to find a Jewel in each of your first "+JEWEL_PACKS+" packs against each Boss"});
  // Jewels go into the six sockets around the tree. Each opens with a passive
  // beside it. The numbers of a stat add up, but a special one works once.
  const JEWELS=Object.freeze({
    ruby:{power:[3,8],big:[2,5],holo:[1,2],heavy:[15,30],stun:[6,12]},
    emerald:{crit:[1,4],twice:[1,4],echo:[1,3],savage:[5,10],swift:[15,30]},
    sapphire:{pay:[4,6],friend:[2,3],find:[1,2],life:[5,10],armour:[2,5]}
  });
  const JEWEL_SPECIALS=Object.freeze({opener:1,finisher:1,chain:1,pure:25,rainbow:40,small:50,triple:1,golden:1,lucky:1,fury:5,bounty:3,stand:1,prospect:1,prism:10});
  // Some jewels help the first or the last cards of a pack.
  const JEWEL_CARDS=3;
  const TREE_SOCKETS=TREE_PACKS.map((id,i)=>[id+5,TREE_PACKS[(i+1)%TREE_PACKS.length]+3]);
  const socketOpen=(i,tree)=>TREE_SOCKETS[i].some(id=>tree.includes(id));
  const jewelSum=(key,jewels)=>jewels.reduce((n,{stats})=>Object.hasOwn(JEWEL_SPECIALS,key)?Math.max(n,stats[key] || 0):n+(stats[key] || 0),0);
  // What a jewel's number counts for. The server and the market keep the number
  // it was found with, so older jewels got better too.
  const JEWEL_TIMES=Object.freeze({power:2,big:2,holo:2,crit:2,twice:2,echo:2,find:2}),JEWEL_PAY=Object.freeze({pay:4,friend:4,golden:5});
  const jewelWorth=(key,n,newer=true)=>n*(JEWEL_PAY[key] || newer && JEWEL_TIMES[key] || 1);
  const JEWEL_WORDS=Object.freeze({power:n=>n+"% increased Damage",big:n=>"Adds "+n+" Damage to special foils and cards worth at least a Divine Orb",holo:n=>"Adds "+n+" Damage to Holofoil cards",
    crit:n=>"+"+n+"% to Critical Hit Chance",twice:n=>"+"+n+"% chance to Hit twice",echo:n=>"Packs have "+n+"% chance for all their cards to Hit twice",
    heavy:n=>n+"% increased Damage with the last 3 cards of each pack",stun:n=>n+"% increased Stun Buildup",savage:n=>n+"% more Damage with Critical Hits",swift:n=>n+"% increased Damage with the first 3 cards of each pack",
    life:n=>n+"% increased maximum Life",armour:n=>n+"% less Damage taken from Boss Attacks",
    pay:n=>n+"% increased Exalted Orbs from all packs",friend:n=>n+"% increased Exalted Orbs per Ally in your Party",find:n=>"+"+n+"% chance to find a Jewel per 50,000 Damage dealt"});
  // A rare jewel is named after its special stat.
  const JEWEL_POWERS=Object.freeze({
    opener:["Ambush","The first card of each pack always Critically Hits"],
    finisher:["Finisher","The last card of each pack deals Triple Damage"],
    chain:["Chain Reaction","The next card in the pack Hits twice after a Critical Hit"],
    pure:["Purist","25% increased Damage if you bring only one kind of pack"],
    rainbow:["Collector","40% increased Damage if you bring at least 4 kinds of packs"],
    small:["Lone Wolf","50% increased Damage if you bring at most 5 packs"],
    triple:["Triple Tap","Cards that would Hit twice Hit 3 times instead"],
    golden:["Gold Vein","Gain 5 Exalted Orbs per Critical Hit"],
    lucky:["Second Sight","Critical Hit Chance is Lucky (rolled twice, best result counts)"],
    fury:["Rising Fury","Each card deals 5% increased Damage per card before it in the pack"],
    bounty:["Overflow","All packs have 3% chance to drop an additional sealed pack"],
    stand:["Last Stand","The first Boss Attack that would put you Down leaves you at 30% of maximum Life"],
    prospect:["Prospector","Jewels you find are Rare twice as often"],
    prism:["Prismatic","10% increased Damage per different type of Jewel in your sockets"]});
  // What each kind is about, and what a jewel without a special stat is called:
  // after the first of its stats.
  const JEWEL_THEMES=Object.freeze({ruby:"Raw Damage and Stun",emerald:"Critical and repeated Hits",sapphire:"Rewards and defence",diamond:"Mixes all three types"});
  const JEWEL_NAMES=Object.freeze({power:"Brutal",big:"Crushing",holo:"Gleaming",heavy:"Heavy",stun:"Stunning",crit:"Keen",twice:"Quick",echo:"Echoing",savage:"Vicious",swift:"Swift",pay:"Wealthy",friend:"Generous",find:"Seeking",life:"Sturdy",armour:"Armoured"});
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
  function readTree(taken,points=TREE_PACKS.length*7+1+GENERAL.length){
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
  const takenIn=(id,tree)=>Object.hasOwn(RAID_TREES,id)?[...RAID_TREES[id].nodes,...SYNERGIES.filter(pair=>pair.packs?.includes(id))].filter(node=>tree.includes(node.id)):[];
  // What works for one kind of pack: its own branch and the general passives.
  const generalIn=tree=>[...GENERAL,...SYNERGIES.filter(pair=>!pair.packs)].filter(node=>tree.includes(node.id));
  const worksFor=(id,tree)=>[...takenIn(id,tree),...generalIn(tree)];
  // How much of something the whole tree has, whatever the pack.
  const anywhere=tree=>key=>TREE_PACKS.flatMap(id=>takenIn(id,tree)).concat(generalIn(tree)).reduce((n,node)=>n+(node[key] || 0),0);
  const VAMPIRE_FOIL=finishes.findIndex(f=>f.id==="vampire");
  // How the damage passives of one kind of pack add up. Without any, null.
  function raidRule(id,tree,counts,jewels=[]){
    const newer=tree.includes(NEWER),own=key=>jewelWorth(key,jewelSum(key,jewels),newer),sum=key=>worksFor(id,tree).reduce((n,node)=>n+(node[key] || 0),0)+own(key),any=anywhere(tree);
    const kinds=Object.values(counts).filter(n=>n>0),packs=kinds.reduce((a,b)=>a+b,0);
    // Combined Arms helps every pack in a raid with three kinds or more.
    const mixed=kinds.length>=3?any("mixed"):0;
    const rule={crit:sum("crit")+mixed,times:2+sum("multi"),lucky:sum("lucky"),sure:sum("sure"),twice:sum("twice"),ramp:sum("ramp"),
      swarm:(counts[id] || 0)>=SWARM?sum("swarm"):0,shock:sum("shock"),moon:sum("moon"),echo:sum("echo"),poison:any("poison"),cold:any("cold"),fire:any("fire"),lightning:any("lightning"),chaos:any("chaos"),bleed:any("bleed"),savage:sum("savage"),
      blight:any("blight"),bitter:any("bitter"),storm:any("storm"),spark:any("spark"),burning:any("burning"),fester:any("fester"),
      big:sum("big"),holo:sum("holo"),opener:sum("opener"),finisher:own("finisher"),chain:own("chain"),triple:own("triple"),heavy:own("heavy"),swift:own("swift"),fury:own("fury"),
      power:sum("power")+(kinds.length===1?own("pure"):0)+(kinds.length>=4?own("rainbow"):0)+(packs<=5?own("small"):0)+own("prism")*new Set(jewels.map(j=>j.kind)).size};
    return Object.entries(rule).some(([key,n])=>n && key!=="times")?{...rule,...(newer?{exact:true}:{})}:null;
  }
  // The character sheet: what a player has for one kind of pack, from the same
  // rules as the fight. What only some fights have, like a jewel that wants a
  // single kind of pack, is left out. `from` is where a number comes from: passives and jewels.
  function raidSheet(id,tree,jewels=[],drops=null,base=200){
    const other=TREE_PACKS.find(p=>p!==id),rule=raidRule(id,tree,{[id]:6,[other]:6},jewels) || {crit:0,times:2,twice:0,echo:0,power:0,savage:0,holo:0,big:0},alone=raidBonus(0,id,tree,jewels),friend=raidBonus(1,id,tree,jewels),any=anywhere(tree),newer=tree.includes(NEWER);
    const works=worksFor(id,tree),whole=[...new Set([...TREE_PACKS.flatMap(p=>takenIn(p,tree)),...generalIn(tree)])],own=CLASS_NODES.filter(node=>tree.includes(node.id)),has=n=>own.some(node=>node.id===n),chance=n=>Math.max(0,Math.min(100,n));
    const from=(keys,list=works,...more)=>[...list.filter(node=>keys.some(key=>node[key] || node.each?.[key])),...own.filter(node=>more.includes(node.id)),...jewels.filter(({stats})=>keys.some(key=>stats[key]))];
    const luck=chance(rule.crit)/100,find=drops?drops.chance+(tree.includes("hunter")?drops.hunter:0)+jewelWorth("find",jewelSum("find",jewels),newer):0;
    return {power:{n:rule.power,from:from(["power","prism"])},crit:{n:100*(rule.lucky?1-(1-luck)**2:luck),from:from(["crit","lucky"])},critDamage:{n:rule.times*(1+rule.savage/100),from:from(["multi","savage"])},
      twice:{n:chance(rule.twice),triple:!!rule.triple,from:from(["twice","triple"])},echo:{n:chance(rule.echo),from:from(["echo"])},holo:{n:rule.holo,from:from(["holo"])},big:{n:rule.big,from:from(["big"])},
      stun:{n:any("stun")+jewelSum("stun",jewels),from:from(["stun"],whole)},focus:{n:any("focus"),from:from(["focus"],whole)},elements:whole.filter(node=>node.element),
      health:{n:playerHealth(10,tree,base,jewels),from:from(["life"],whole)},guard:{n:100*(1-(1-Math.min(75,any("armour")+jewelSum("armour",jewels))/100)*(has("warlord4")?.8:1)*(has("diviner5")?.6:1)),from:from(["armour"],whole,"warlord4","diviner5")},
      dodge:{n:has("duelist2")?35:0,from:from([],[],"duelist2")},up:{n:any("wind") || has("warlord5")?50:0,from:from(["wind"],whole,"warlord5")},
      pay:{n:alone.pay,from:from(["pay"],works.filter(node=>node.pay))},friend:{n:friend.pay-alone.pay,from:[...from(["friend"]),...works.filter(node=>node.each?.pay)]},luck:{n:alone.luck,from:from(["luck","bounty"],works.filter(node=>node.luck))},jackpot:{n:alone.jackpot,from:from(["jackpot"])},critEx:{n:alone.critEx,from:from(["critEx","golden"])},
      dice:{n:alone.dice,from:from(["dice"])},divines:{n:alone.divines,from:from(["gift"])},find:{n:find,from:[...(tree.includes("hunter")?[HUNTER]:[]),...from(["find"],[])]},role:classOf(tree),taken:own};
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
    // Some jewels help the first or the last cards of a pack.
    const place=i=>1+((i<JEWEL_CARDS?rule.swift:0)+(i>=cards.length-JEWEL_CARDS?rule.heavy:0))/100;
    let last=false,venom=0,ice=0,wounds=0,withered=0,sparked=false,rest=0;
    return cards.map(({level},i)=>{
      const base=HITS[level-1]+rule.swarm+(rule.ramp?Math.floor(i/rule.ramp):0)+(big>(level===3?1:0)?rule.shock:0)+(level===3?rule.big:level===2?rule.holo:0);
      const luck=rule.lucky?Math.min(roll(i,0),roll(i,1)):roll(i,0),crit=luck<rule.crit || !!rule.sure && level===3 || !!rule.opener && !i || sparked,twice=roll(i,2)<rule.twice || !!rule.chain && last;
      last=crit;
      // A card is physical or one of your elements, each as likely, and only the
      // cards of an element do what it does.
      const kinds=["",...ELEMENT_KEYS.filter(key=>rule[key])],element=kinds[Math.floor(roll(i,4)/100*kinds.length)],did=element && roll(i,3)<rule[element];
      // Synergies: what two elements do together, by the name of their rule.
      const also=[];
      if(rule.fester && venom && wounds)also.push("fester");
      if(rule.storm && ice && element==="lightning" && did)also.push("storm");
      if(sparked)also.push("spark");
      const extra=venom*(POISON+(wounds?rule.fester:0))+(wounds?BLEED:0)+(element==="lightning" && did?LIGHTNING*(ice && rule.storm?2:1):0),status=(ice?CHILL:1)*(crit?(1+rule.savage/100)*(element==="fire"?1+rule.fire/100:1):1)*(1+rule.chaos*withered/100);
      const cast=element==="chaos" || (element==="fire" || element==="bleed"?crit:did);
      // What it leaves for the next ones.
      if(ice)ice--;
      if(wounds)wounds--;
      if(element==="chaos")withered++;
      if(element==="chaos" && roll(i,3)<rule.blight){venom++;also.push("blight");}
      if(cast && element==="poison")venom++;
      if(cast && element==="cold"){ice=FROZEN+rule.bitter;if(rule.bitter)also.push("bitter");}
      if(cast && element==="bleed")wounds=WOUNDS;
      if(cast && element==="fire" && rule.burning){wounds=WOUNDS;also.push("burning");}
      sparked=!!rule.spark && element==="lightning" && did;
      // What rounding leaves of one card counts for the next one.
      const exact=power*(base+extra)*(crit?rule.times:1)*(twice?rule.triple?3:2:1)*(rule.finisher && i===cards.length-1?3:1)*all*status*place(i)*(1+rule.fury*i/100)+rest,damage=Math.floor(exact+1e-6);
      if(rule.exact)rest=Math.max(0,exact-damage);
      return {damage,...(crit?{crit}:{}),...(twice?{twice}:{}),...(element?{element}:{}),...(cast?{cast}:{}),...(also.length?{also}:{})};
    });
  }
  // The order the cards of a raid hit in, as [pack, card, star]. Every pack runs
  // through the whole fight. The one to four big pulls are spread between them.
  function fightOrder(sizes,stars){
    const key=(p,i)=>p*64+i,big=new Set(stars.map(([p,i])=>key(p,i))),rest=[],order=[];
    sizes.forEach((n,p)=>{const shift=p*.618034%1;for(let i=0;i<n;i++)if(!big.has(key(p,i)))rest.push([p,i,false,(i+shift)/n]);});
    rest.sort((a,b)=>a[3]-b[3] || a[0]-b[0] || a[1]-b[1]);
    let used=0;
    stars.forEach(([p,i],n)=>{
      const stop=Math.round(rest.length*(n+1)/stars.length);
      while(used<stop)order.push(rest[used++].slice(0,3));
      order.push([p,i,true]);
    });
    return order;
  }
  // What full bars do to the hits of one raid, in fight order. `hits` are
  // {damage,bare,crit,times}; `effects` are [kind,from,to] in parts of the fight,
  // and `waits` the parts [from,to] in which the player was down.
  function barHits(hits,effects,waits=[]){
    const n=hits.length,at=k=>(k+.5)/n,charged=new Set();
    for(const [kind,from] of effects)if(kind==="lightning"){
      // Three cards on screen. In a huge raid each of those stands for several.
      let left=CHARGE*Math.ceil(n/124);
      for(let k=0;k<n && left;k++)if(at(k)>from && !hits[k].crit && !charged.has(k)){charged.add(k);left--;}
    }
    // While a Warlord's party has the boss stunned, everything crits.
    const rally=k=>!hits[k].crit && effects.some(([kind,from,to])=>kind==="rally" && at(k)>from && at(k)<=to);
    let rest=0;
    return hits.map(({damage,bare,times},k)=>{
      // Cards that had to wait while their player was down do their plain damage.
      if(waits.some(([from,to])=>at(k)>from && at(k)<=to))return {damage:bare,charge:false,melt:false,wait:true};
      const charge=charged.has(k) || rally(k),melt=effects.some(([kind,from,to])=>kind==="fire" && at(k)>from && at(k)<=to);
      // The moments of a class. What rounding leaves of one hit counts for the next.
      const more=effects.reduce((n,[kind,from,to,power])=>kind==="power" && at(k)>from && at(k)<=to?n+power:n,0),made=Math.floor(damage*(charge?times:1)*(melt?MELT:1)+1e-6);
      if(!more)return {damage:made,charge,melt};
      const exact=made*(1+more/100)+rest,full=Math.floor(exact+1e-6);
      rest=Math.max(0,exact-full);
      return {damage:full,charge,melt,power:true};
    });
  }
  // Your health in a raid, from the packs you bring. The server counts the same.
  const playerHealth=(packs,tree=[],base=200,jewels=[])=>Math.round((base+20*Math.sqrt(packs))*(1+(anywhere(tree)("life")+jewelSum("life",jewels))/100));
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
  // A pack's own raid tree adds to both, and what passives and jewels add to its
  // damage pays too. All of it counts for a limited number of packs on each boss,
  // and the extra Ex never passes a part of what those packs cost, so opening
  // packs never becomes a way to earn endlessly.
  const PARTY_PAY=20,PARTY_LUCK=2,PARTY_FRIENDS=5,BONUS_PACKS=50;
  // The 67 Pack has no price, and there is only one per collection.
  const payLimit=(id,price)=>price>0?Math.floor(price*(id==="mirror"?.1:.25)):Infinity;
  const raidBonus=(others,id,tree=[],jewels=[])=>{
    const n=Math.max(0,Math.min(PARTY_FRIENDS,Math.floor(others) || 0)),sum=read=>worksFor(id,tree).reduce((all,node)=>all+(read(node) || 0),0);
    return {pay:PARTY_PAY*n+jewelWorth("pay",jewelSum("pay",jewels))+n*jewelWorth("friend",jewelSum("friend",jewels))+sum(node=>(node.pay || 0)+n*(node.each?.pay || 0)),luck:PARTY_LUCK*n+jewelSum("bounty",jewels)+sum(node=>(node.luck || 0)+n*(node.each?.luck || 0)),
      divines:sum(node=>node.gift?.divines),jackpot:sum(node=>node.jackpot),dice:sum(node=>node.dice),critEx:sum(node=>node.critEx)+jewelWorth("golden",jewelSum("golden",jewels))};
  };
  // Raid bonuses last the whole fight. The first packs on a boss get all of it,
  // the ones after that a little less each: the 100th gets half. So they never
  // run out, and still can't make money without end.
  const bonusShare=n=>n<=BONUS_PACKS?1:BONUS_PACKS/n;
  // `counting` is the packs it counts for, as {id,pay,full,crits,most}: the pay
  // of the cards alone, the pay of all their damage, and the most Ex on top. A
  // jackpot, a gift and a free pack come on top of that.
  function partyBonus(others,counting,random=Math.random,tree=[],jewels=[],earn=0){
    const packs={},by={},did=(id,key,n=1)=>{for(const node of new Set(worksFor(id,tree)))if(node[key] || node.each?.[key] && others>0)by[node.id]=(by[node.id] || 0)+n;};
    let extra=0,most=0,won10=0,divines=0,jackpots=0;
    for(const {id,pay,full=pay,crits=0,most:limit=Infinity,share=1} of counting){
      const bonus=raidBonus(others,id,tree,jewels),won=random()*100<bonus.jackpot*share;
      const dice=Math.floor(random()*(bonus.dice+1));
      extra+=share*(100*(full-pay)+full*(bonus.pay+earn)+100*(crits*bonus.critEx+dice));most+=share*limit;if(won)won10+=9*full;
      const gift=bonus.divines && (share===1 || random()<share)?bonus.divines:0;
      divines+=gift;if(won){jackpots++;did(id,"jackpot");}
      if(dice)did(id,"dice");
      if(pay)did(id,"pay");
      if(crits)did(id,"critEx",crits);
      if(gift)did(id,"gift");
      // The party's own luck comes first, the rest is thanks to the passives.
      const luck=random()*100;
      if(luck<bonus.luck*share){packs[id]=(packs[id] || 0)+1;if(luck>=share*PARTY_LUCK*Math.max(0,Math.min(PARTY_FRIENDS,others)))did(id,"luck");}
    }
    return {exalts:Math.floor(Math.min(most,extra/100)+1e-6)+won10,divines,packs,jackpots,by};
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
    bountyDay,playDay,mixSeed,nextMonday,nextBox,collectionSets,summarizePulls,VAAL_ODDS,vaalOutcome,
    RAID_BOSSES,RAID_PAY,raidPay,raidPayOf,raidHit,raidLevel,raidRule,raidSheet,packHits,packEffects,fightOrder,barHits,playerHealth,takenIn,SYNERGIES,withPairs,hasPairs,CLASSES,CLASS_NODES,CLASS_LINKS,CLASS_XP,classLevel,readClass,classOf,GENERAL,generalIn,ELEMENT_KEYS,PARTY_PAY,PARTY_LUCK,BONUS_PACKS,payLimit,partyBonus,raidBonus,bonusShare,RAID_TREES,TREE_LINKS,HUNTER,TREE_SOCKETS,socketOpen,JEWELS,JEWEL_SPECIALS,JEWEL_WORDS,JEWEL_POWERS,JEWEL_THEMES,JEWEL_NAMES,jewelWorth,readJewel,MAX_LEVEL,levelXp,levelOf,levelPoints,readTree});
})();
