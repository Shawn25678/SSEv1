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
  const raidHit=(rank,productId,{bonus=false,prized=false}={})=>{
    const power=Object.hasOwn(RAID_POWER,productId)?RAID_POWER[productId]:1;
    // Nearly every card in a Mirror Pack is worth a Divine.
    return 5*power*(prized && power===1?10:bonus || !rank?1:rank===1?3:10);
  };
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
  const PARTY_PAY=20,PARTY_LUCK=2;
  function partyBonus(others,pay,opened,random=Math.random){
    const n=Math.max(0,Math.min(3,Math.floor(others) || 0)),packs={};
    for(const [id,count] of Object.entries(opened))for(let i=0;i<count;i++)
      if(random()*100<PARTY_LUCK*n)packs[id]=(packs[id] || 0)+1;
    return {exalts:Math.floor(pay*PARTY_PAY*n/100),packs};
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
    RAID_BOSSES,RAID_PAY,raidPay,raidPayOf,raidHit,PARTY_PAY,PARTY_LUCK,partyBonus});
})();
