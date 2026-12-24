// Run with node from SSE's source directory. No network, game or personal settings access.
// Sample of unprefixed PoE2DB 1.0 bases retrieved 2026-12-12 from
// https://poe2db.tw/us/Two_Hand_Swords , /One_Hand_Swords and /Daggers
const fs=require('node:fs'), vm=require('node:vm');
const groups={
  "Two Hand Swords": [
    "Corroded Longsword",
    "Bastard Sword",
    "Vampiric Longsword",
    "Rippled Longsword",
    "Ritual Sword",
    "Arced Blade",
    "Flourished Longsword",
    "Saw Blade",
    "Arming Longsword",
    "Chieftain Sword",
    "Claymore",
    "Twilight Longsword",
    "Montante",
    "Regalia Longsword",
    "Dread Longsword",
    "Greatsword",
    "Khanda",
    "Flamberge",
    "Hungering Longsword",
    "Lithe Blade",
    "Balanced Longsword",
    "Ancestral Sword",
    "Ornate Longsword",
    "Holy Longsword",
    "Tyrant Blade",
    "Covetous Blade",
    "Cursed Blade",
    "Primordial Blade"
  ],
  "One Hand Swords": [
    "Shortsword",
    "Broadsword",
    "Sanctuary Sword",
    "Scimitar",
    "Charred Shortsword",
    "Sickle Sword",
    "Slaughter Blade",
    "Treasured Blade",
    "Cutlass",
    "Runic Shortsword",
    "Kopis",
    "Commander Sword",
    "Falchion",
    "Gothic Sword",
    "Dark Blade",
    "Mortuary Sword",
    "Sabre",
    "Molten Shortsword",
    "Messer",
    "Machete",
    "Kalguuran Shortsword",
    "Imperial Sword",
    "Vampiric Sword",
    "Temporal Blade"
  ],
  "Daggers": [
    "Glass Shank",
    "Crone Knife",
    "Simple Dagger",
    "Skinning Knife",
    "Moon Dagger",
    "Engraved Knife",
    "Obsidian Dagger",
    "Bloodletting Dagger",
    "Mail Breaker",
    "Phantom Kris",
    "Parrying Dagger",
    "Charged Dirk",
    "Cinquedea",
    "Hexed Blade",
    "Honed Dagger",
    "Crescent Dagger",
    "Ornate Knife",
    "Midnight Dirk",
    "Ritual Dagger",
    "Plate Piercer",
    "Spectral Kris",
    "Storm Dagger",
    "Winged Dagger"
  ]
};
const files=new Map();
const ctx=vm.createContext({console,URL,URLSearchParams,Map,Set,Date,performance,
 window:{addEventListener(){}},localStorage:{getItem:k=>files.get(k)??null,setItem:(k,v)=>files.set(k,v)},
 document:{addEventListener(){},getElementById(){return null}},
 setTimeout(){},clearTimeout(){},setInterval(){}});
const run=text=>vm.runInContext(text,ctx);
const code=require("./page-source.cjs").sse;
run(fs.readFileSync('bosses.js','utf8'));
run(fs.readFileSync('affix-ladders.js','utf8'));
run((code.slice(0,code.indexOf('document.addEventListener("click", onClick)'))+code.slice(code.indexOf('function ninjaCurrencyPrice'),code.indexOf('window.chrome?.webview?.addEventListener("message", event =>'))).replace(/^applyTheme\(.*?\);$/m,''));
run('state.activeGame="poe2";state.league=""');

const assert = require('node:assert/strict');
const current = 'Conquerors of Wraeclast', prior = 'Forbidden Rites';
assert.equal(ctx.leagueId(), current);
groups['Two Hand Swords'].push('Runeforged Bastard Sword','Runeforged Arced Blade','Runemastered Vampiric Longsword');
groups['Targes']=['Hardwood Targe','Runeforged Feathered Targe','Venerable Defender'];
groups['Crest Shields']=['Blacksteel Crest Shield'];
groups['Tower Shields']=['Splintered Tower Shield'];
groups['Bucklers']=['Leather Buckler'];
let total=0;
for (const [cls,bases] of Object.entries(groups)) {
  for (const base of bases) {
    const item=ctx.parsePoeItem(['Item Class: '+cls, 'Rarity: Magic','Fine '+base+' of Renown',
      '--------','Item Level: 80','--------','15% increased Attack Speed'].join('\n'));
    assert.equal(ctx.tradeBaseType(item),base);
    assert.equal(ctx.tradeSiteQuery(item,[]).query.type,base);
    const tags = ctx.itemPoolTags(item);
    const pool = cls.includes('Swords') ? 'sword' : cls==='Daggers' ? 'dagger' : 'shield';
    assert.ok(tags.includes(pool),base+' missing '+pool);
    if (cls==='Targes') assert.ok(tags.includes('str_dex_shield'));
    total++;
  }
}
// Magic names hide the base between two affixes. An unidentified item has only its base.
{
  const copy = (cls, rarity, title, ...rest) => ctx.parsePoeItem(['Item Class: '+cls,'Rarity: '+rarity,title,'--------','Item Level: 80',...rest].join('\n'));
  const shows = (item, base, any) => {
    assert.equal(ctx.tradeBaseType(item), base);
    assert.equal(ctx.tradeSiteQuery(item, []).query.type, base);
    assert.equal(ctx.dropIconNames(item)[0], base, 'Its own picture');
    const log = {id:'l'}, drop = Object.assign(item, {id:'d'}), html = () => ctx.overlayBaseHtml(log, drop, false, true);
    assert.match(html(), /data-pick-base="any"/); assert(html().includes('>'+base+'<'));
    drop.pickExactBase = false;
    assert.match(html(), /data-pick-base="exact"/); assert(html().includes('>Any '+any+'<'), html());
    const query = ctx.tradeSiteQuery(drop, []).query;
    assert.equal(query.type, undefined); assert(query.filters.type_filters.filters.category);
    delete drop.pickExactBase;
  };
  const ruby = copy('Jewels','Magic','Shielding Ruby of Ancestry','--------','21% increased Armour, Evasion and Energy Shield from Equipped Shield','12% increased Totem Placement speed');
  shows(ruby,'Ruby','Jewel');
  assert.equal(ruby.name,'Shielding Ruby of Ancestry'); assert(ctx.itemPoolTags(ruby).includes('strjewel'));
  shows(copy('Jewels','Magic','Shielding Time-Lost Ruby of Ancestry'),'Time-Lost Ruby','Jewel');
  shows(copy('Jewels','Magic','Emerald of Ancestry'),'Emerald','Jewel');
  shows(copy('Life Flasks','Magic','Ample Ultimate Life Flask of the Ample'),'Ultimate Life Flask','Life Flask');
  shows(copy('Charms','Magic','Ample Ruby Charm of the Ample'),'Ruby Charm','Charm');
  shows(copy('Relics','Magic','Ample Urn Relic of the Ample'),'Urn Relic','Relic');
  shows(copy('Tablet','Magic','Ample Breach Tablet of the Ample'),'Breach Tablet','Tablet');
  shows(copy('Waystones','Magic','Ample Waystone (Tier 15) of the Ample'),'Waystone (Tier 15)','Waystone');
  const mantle = copy('Body Armours','Rare','Death Mantle','--------','+1% to all Maximum Elemental Resistances (implicit)','--------','Unidentified');
  assert.equal(mantle.unidentified, true);
  shows(mantle,'Death Mantle','Body Armour');
  shows(copy('Body Armours','Rare','Superior Death Mantle','--------','Unidentified'),'Death Mantle','Body Armour');
  shows(copy('Jewels','Rare','Ruby','--------','Unidentified'),'Ruby','Jewel');
  shows(copy('Boots','Magic','Some New Boots','--------','Unidentified'),'Some New Boots','Boots');
  // An identified rare still searches its base, never its own name.
  shows(copy('Body Armours','Rare','Doom Shell\nDeath Mantle'),'Death Mantle','Body Armour');
  // PoE 1 keeps its own lists.
  run('state.activeGame="poe1"');
  assert.equal(ctx.magicItemBase('Shielding Ruby of Ancestry','Jewels'),'');
  run('state.activeGame="poe2"');
}
assert.equal(ctx.ninjaUniqueType('Targes'),'UniqueArmours');
assert.equal(ctx.tradeCategory('Targes'),'armour.shield');
assert.deepEqual(Array.from(ctx.uniqueVariantsForBase('Arced Blade','Two Hand Swords'),x=>x.name),['Edge of Confluence','Hiltless']);
assert.equal(ctx.uniqueVariantsForBase('Hardwood Targe','Targes')[0].name,"Arvil's Wheel");
console.log(total+' PoE 2 exact-base queries and modifier pools passed with offline unique checks.');

const key = run('PRICE_CACHE_KEY'), boss = run('BOSS_PRICE_CACHE_KEY');
const currency = value => ({name:'Exalted Orb',divine:value,source:'ninja'});
const entry = (league, value) => ({league,primary:'divine',exaltedPerDivine:1/value,
  fetchedAt:Date.now(),items:[],tables:{Currency:[currency(value)]}});
const quote = ()=>ctx.ninjaCurrencyPrice('Exalted Orb');
const change = value=>ctx.onChange({type:'change',target:{id:'league-input',value,dataset:{},
  matches:()=>false,closest:()=>null}});
run('render=syncWealthAuto=publishWealthLive=paintLivePrices=paintPriceClock=kickFirstPriceCheck=save=prefetchMissingIcons=()=>{}');
const other = {version:2,leagues:{[prior]:entry(prior,.01)}};
files.set(key,JSON.stringify(other));
files.set(boss,JSON.stringify(other));
ctx.hydratePriceCache();
assert.equal(quote(),null);
change(prior);
assert.equal(quote(),.01);
assert.ok(ctx.lookupPrice('Exalted Orb'));
change(current);
assert.equal(quote(),null);
assert.equal(ctx.lookupPrice('Exalted Orb'),null);
assert.equal(run('prices.exaltedPerDivine'),0);
assert.equal(ctx.ninjaPricesDue(),true);
change(prior);
assert.equal(quote(),.01);
assert.equal(ctx.hydrateFromDump(entry(current,.02)),false);
assert.equal(ctx.poe2LinePrice({divineValue:2},'exalted').divine,2);
assert.equal(ctx.poe2LinePrice({exaltedValue:50},'divine').divine,.5);
const variant={name:'Test',baseType:'Plate',divine:1};
assert.equal(ctx.mergeTableRows([variant],[{...variant,corrupted:true},{...variant,baseType:'Runeforged Plate'}]).length,3);
const big=entry(prior,.01);
big.tables.Currency[0].icon='x'.repeat(2_000_010);
const compact=ctx.priceDiskJson({version:3,leagues:{[prior]:big}});
assert.ok(compact && compact.length<=2_000_000);
assert.equal(JSON.parse(compact).leagues[prior].tables.Currency[0].divine,.01);
assert.ok(big.tables.Currency[0].icon.length>2_000_000);
console.log('League isolation, conversion units, variant caching and disk limit passed.');

async function checkAsync() {
  let resolve;
  ctx.ninjaFetch = ()=>new Promise(done=>{resolve=done});
  const late=ctx.refreshPrices();
  change(current);
  change(prior);
  resolve({lines:[{name:'Exalted Orb',divineValue:4}]});
  await late;
  assert.equal(quote(),.01,'A → B → A ignored stale network results');
  ctx.window.chrome={webview:{}};
  ctx.webviewJson=()=>new Promise(done=>{resolve=done});
  const disk=ctx.hydratePriceDisk();
  delete ctx.window.chrome;
  change(current);
  resolve({leagues:{[current]:entry(current,10)}});
  await disk;
  assert.equal(quote(),null,'stale disk read ignored');
  ctx.ninjaFetch=async path=>path.endsWith('=Currency') ?
    {core:{rates:{exalted:200}},lines:[{name:'Exalted Orb',divineValue:.005}]} : {lines:[]};
  await ctx.refreshPrices();
  assert.equal(run('prices.error'),'');
  assert.equal(quote(),.005);
  ctx.ninjaFetch=async()=>({core:{rates:{exalted:3}},lines:[null,{name:'bad',primaryValue:'bad'}]});
  await ctx.refreshPrices();
  assert.equal(quote(),.005,'failed refresh preserved quote');
  assert.equal(run('prices.exaltedPerDivine'),200);
  assert.ok(run('prices.retryAt>Date.now()'));
  change(prior);
  assert.equal(run('prices.retryAt'),0);
  ctx.ninjaFetch=async()=>[null,{}, {id:current}];
  await ctx.loadLeagues();
  assert.equal(ctx.leagueId(),current);
  assert.equal(quote(),.005);
  console.log('Late responses, clean refresh, failed refresh, retry reset and automatic league discovery passed.');
}

async function checkTradeMapping() {
  const life = '# to maximum Life';
  const group = (id, rows) => ({id, entries:rows.map(([suffix,text])=>({id:id+'.'+suffix,type:id,text}))});
  const stats={result:[
    group('skill', [['guillotine_drop','Grants Skill: Level # Guillotine'],
      ['blink','Grants Skill: Level # Blink'],['blink_reservation','Grants Skill: Level # Blink']]),
    group('explicit', [['stat_1999113824','#% increased Evasion and Energy Shield'],
      ['stat_3299347043',life],['stat_3261801346','# to Dexterity'],
      ['stat_841429130','Bleeding you inflict is Aggravated'],
      ['stat_2886964002','#% more Spell Damage'],['stat_586295982','#% more Spell Damage'],
      ['stat_3217704906','#% more Spell Damage'],
      ['stat_30642521','You can apply # additional Curses']]),
    group('implicit',[['stat_4220027924','#% to Cold Resistance'],['stat_3299347043',life]]),
    ...['desecrated','crafted','fractured'].map(kind=>group(kind,[['stat_3299347043',life]]))
  ]};
  const raw = [
    'Item Class: Body Armours','Rarity: Unique','Apron of Emiran','Hermit Garb','--------',
    'Evasion Rating: 37','Energy Shield: 37','--------','Requirements:','Level: 15','--------',
    'Item Level: 15','--------','+24% to Cold Resistance (implicit)','--------',
    'Grants Skill: Level 11 Guillotine','131% increased Evasion and Energy Shield',
    '+54 to maximum Life','+12 to Dexterity','Bleeding you inflict is Aggravated','--------',
    '"Prepare the rack, boy. And be careful with those hooks!"',"- the Master Torturer's last words"
  ].join('\n');
  const parsed = ctx.parsePoeItem(raw);
  assert.equal(parsed.mods.length,6,'all six lines kept, no flavour text, without an item index');
  assert.ok(parsed.mods.every(r=>!r.pick),'clipboard import does not select filters');
  const drop={...parsed,id:'apron',rolls:parsed.mods.map(r=>({...r,pick:true}))};
  const expected=[
    {id:'implicit.stat_4220027924',min:24},{id:'skill.guillotine_drop',min:11},
    {id:'explicit.stat_1999113824',min:131},{id:'explicit.stat_3299347043',min:54},
    {id:'explicit.stat_3261801346',min:12},{id:'explicit.stat_841429130'}
  ];
  let loads=0;
  ctx.window.chrome={webview:{}};
  ctx.window.sseStartup={hasPoe2Items:true};
  ctx.webviewJson=async ({type})=>{
    if(type==='poe2-items') return {version:1,icons:{'apron of emiran':'a'.repeat(24),bad:'../bad'},
      fixed:['you can apply an additional curse','dodge roll avoids all hits'],
      classes:{'2886964002':['Staves'],'586295982':['Wands'],'3217704906':['Foci']},
      aliases:[['You can apply an additional Curse','explicit.stat_30642521','You can apply # additional Curses',1],
               ['Invalid alias','explicit.stat_3299347043','Outdated wording',null]]};
    assert.equal(type,'trade-stats');
    if (++loads===1) throw Error('offline');
    if (loads===2) return {result:[]};
    return stats;
  };
  const first=await Promise.all([ctx.ensureTradeStats(),ctx.ensureTradeStats()]);
  assert.ok(first.every(index=>!index.size));
  assert.equal(loads,1,'requests share a pending lookup');
  await assert.rejects(ctx.tradeSiteUrl(drop),/filters could not load/);
  const query=JSON.parse(new URL(await ctx.tradeSiteUrl(drop)).searchParams.get('q')).query;
  assert.equal(loads,3,'an error or empty response is retried on the next request');
  assert.deepEqual(query.stats[0].filters.map(row=>({id:row.id,...row.value})),expected);
  const index=await ctx.ensureTradeStats();
  assert.equal(loads,3);
  assert.equal(ctx.poe2ItemArt('Apron of Emiran'),'../poe2-items/'+'a'.repeat(24)+'.webp');
  assert.equal(ctx.poe2ItemArt('bad'),'');
  assert.equal(ctx.isFlavourLine('Dodge Roll avoids all Hits'),false);
  assert.equal(index.has('invalid alias'),false);
  assert.equal(ctx.findTradeStat(index,'Grants Skill: Level 11 Guillotine Echo','skill'),null);
  assert.equal(ctx.findTradeStat(index,'Grants Skill: Level 11 Blink','skill'),null);
  const picked=r=>ctx.poe2SelectedStatFilters(drop,index,r);
  assert.throws(()=>picked([{text:'Grants Skill: Level 11 Blink',kind:'skill'}]),/unavailable/);
  assert.equal(picked([{text:'You can apply an additional Curse',kind:'explicit'}])[0].min,1);
  for (const [className,hash] of [['Wands','586295982'],['Staves','2886964002'],['Foci','3217704906']]) {
    const [matched] = ctx.mapRollsToTradeFilters([{text:'24% more Spell Damage',kind:'explicit'}],index,true,{className});
    assert.equal(matched.id,'explicit.stat_'+hash);
    assert.equal(matched.min,24);
  }
  const anySpell=ctx.findTradeStat(index,'24% more Spell Damage','explicit');
  assert.equal(new Set([anySpell.id,...anySpell.also]).size,3,'an unknown item type accepts any of the matching IDs');
  const tagged=['desecrated','crafted','fractured'].map(tag=>{
    const item=ctx.parsePoeItem('Item Class: Body Armours\nRarity: Rare\nSol Blood\nHermit Garb\n--------\nItem Level: 64\n--------\n+54 to maximum Life ('+tag+')');
    assert.equal(item.mods[0][tag],true);
    return item.mods[0];
  });
  const plain=drop.rolls.find(x=>x.text==='+54 to maximum Life');
  assert.deepEqual(Array.from(picked([plain,plain,...tagged]),r=>r.id.split('.')[0]),
    ['explicit','desecrated','crafted','fractured'],'deduplication and distinct filter families');
  let sent;
  ctx.inspectTarget=()=>({drop});
  ctx.paintLivePrices=ctx.paintPriceOverlay=ctx.save=()=>{};
  ctx.tradeWaiting=()=>false;
  ctx.tradeFetch=async(name,league,force,thorough,extra)=>{
    assert.equal(extra.overlayListings,true,'manual overlay requests the listing table');
    sent=extra.filters;
    return {listings:0,league};
  };
  drop.manualQuoteRequested=true;
  await ctx.quoteRolledDrop({},drop,true);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)),expected,'desktop and website agree');
  const savedStats=ctx.ensureTradeStats;
  let lookups=0;
  ctx.ensureTradeStats=async()=>{lookups++;return new Map()};
  const basic={id:'basic',name:'Champion Cuirass',className:'Body Armours',rarity:'Rare',
    baseType:'Champion Cuirass',manualQuoteRequested:true,rolls:[{text:'+44 to maximum Life',pick:false}]};
  ctx.inspectTarget=()=>({drop:basic});
  sent=null;
  await ctx.quoteRolledDrop({},basic,true);
  assert.equal(sent?.length,0,'basic desktop check went out without modifiers');
  assert.match(await ctx.tradeSiteUrl(basic),/trade2\/search/);
  assert.equal(lookups,0,'no stat download on basic desktop or website searches');
  await assert.rejects(ctx.tradeSiteUrl({...basic,pickUses:true}),/filters could not load/);
  assert.equal(lookups,1,'tablet uses still require the stat index');
  ctx.ensureTradeStats=savedStats;

  run('prices.tables.UniqueWeapons=Array.from({length:235},(_,i)=>({name:"Page item "+i,divine:i,type:"UniqueWeapons"}));syncEconMode("browse");pickEconCat("UniqueWeapons")');
  const page={};
  const initial=ctx.renderEcon(page);
  assert.match(initial,/data-econ-more/);
  const appended=[];
  const list={childElementCount:100,classList:{contains:name=>name==='econ-list'},
    insertAdjacentHTML(position,html){assert.equal(position,'beforeend');appended.push(html)}};
  let removed=false;
  const more={previousElementSibling:list,econRows:page.rows,remove(){removed=true}};
  const click=()=>ctx.onClick({target:{closest:selector=>selector==='[data-econ-more]'?more:null}});
  click();
  assert.equal(removed,false);
  list.childElementCount=200;
  click();
  assert.equal(removed,true);
  assert.equal(appended.length,2);
  assert.ok(ctx.renderEcon().includes(appended.join('')),'appended rows match full sorted listing');
  run('delete prices.tables.UniqueWeapons;pickEconCat("Currency")');
  run('state.activeGame="poe1"');
  assert.equal(ctx.poe2ItemArt('Apron of Emiran'),'');
  const other=ctx.buildTradeStatIndex(stats,'poe1');
  assert.equal(other.has('grants skill: level # guillotine'),false);
  assert.equal(other.has('you can apply an additional curse'),false);
  console.log('PoE 2 clipboard, trade IDs, local art, aliases, retries and game isolation passed.');
}
async function checkCardSchedule() {
  let now=Date.UTC(2026,11,15,18,23,15), timer, omit="", requests=0;
  ctx.Date=class extends Date {static now(){return now}};
  const start=now;
  const readyKey="sse-poe2-card-prices-v2:"+current;
  files.set("sse-poe2-card-prices-ready-v1:"+current,"1");
  const feedKey=run('CARD_FEED_KEY');
  const types=Array.from(run('cardFeedTypes'));
  run('state.activeGame="poe2";state.poe2CardsEnabled=true;state.league="'+current+'";prices=emptyPoe2Prices(leagueId())');
  const snapshot=files.get(key);
  ctx.setTimeout=(fn,ms)=>timer={fn,at:now+ms};
  ctx.ninjaFetch=async(path,bust)=>{
    if(path.endsWith("/leagues"))return [{id:current}];
    const type=path.split("type=")[1];
    assert(bust);
    requests++;
    if(type===omit)throw Error("Unavailable");
    return type==="Currency" ? {core:{rates:{exalted:160}},lines:[{name:"Exalted Orb",divineValue:1/160}]} :
      {lines:[{name:"Card "+type,baseType:"Test",divineValue:requests,listingCount:12}]};
  };
  const boot=async()=>{
    run('betaPriceTimer=undefined;prices=emptyPoe2Prices(leagueId());cardCacheLeagues.clear()');
    ctx.manageBetaPrices();ctx.manageBetaPrices();
    await new Promise(resolve=>setImmediate(resolve));
  };
  await boot();
  assert.equal(requests,types.length+1);
  assert.equal(files.get(readyKey),String(start));
  assert(ctx.completeCardFeed(run('prices')));
  assert.equal(JSON.parse(files.get(feedKey)).fetchedAt,start);
  assert.equal(files.get(key),snapshot,"Cards must not replace the main economy cache");
  assert.equal(timer.at,Date.UTC(2026,11,15,19),"Hourly boundary matches countdown");
  const previous=files.get(feedKey);
  now+=10000;
  await boot();
  assert(!ctx.ninjaPricesDue());
  assert(!ctx.cardCacheReady(),"A feed alone cannot authorize new draws");
  assert.equal(requests,types.length+1,"Do not refetch during a resumed trade pass");
  ctx.cardCacheReady(true);
  now+=10000;
  await boot();
  assert(ctx.cardCacheReady());
  assert.equal(requests,types.length+1,"No repeated upgrade on restart");
  now=timer.at-1;
  assert(!ctx.ninjaPricesDue());
  now++;
  assert(ctx.ninjaPricesDue());
  omit="UniqueJewels";
  await timer.fn();
  assert.equal(files.get(feedKey),previous,"A partial market must not replace a complete one");
  assert.equal(run("prices.fetchedAt"),start);
  assert.equal(timer.at,now+run("PRICE_RETRY_MS"));
  omit="";
  now=timer.at;
  await timer.fn();
  assert.equal(run("prices.fetchedAt"),now);
  assert.equal(requests,3*(types.length+1));
  assert.equal(timer.at,Date.UTC(2026,11,15,20));
  assert(ctx.cardCacheReady());
  const saved=JSON.parse(files.get(feedKey));
  assert(saved.tables.UniqueJewels.every(row=>row.marketAt===now));
  // An otherwise current complete feed and quotes from v1 still need a new pass.
  files.delete(readyKey);
  now+=15000;
  await boot();
  assert.equal(requests,4*(types.length+1));
  assert.equal(run("prices.fetchedAt"),now);
  assert(!ctx.cardCacheReady());
  run('state.poe2CardsEnabled=false;manageBetaPrices()');
  now=timer.at;await timer.fn();
  assert.equal(requests,4*(types.length+1));
  // Cards stay in the current softcore league, whichever one SSE shows.
  {
    const list=["HC "+current,current,"Standard","Hardcore","Early Access","HC Early Access"].map(id=>({id}));
    const pick=rows=>{run('cardLeagueId=""');ctx.pickCardLeague(rows);return ctx.cardLeague();};
    assert.equal(pick(list),current);
    assert.equal(pick([{id:"HC Next One"},{id:"SSF Next One"},{id:"Next One"},...list]),"Next One");
    assert.equal(pick([{id:"Hardcore"},{id:"Standard"}]),"Standard");
    run('state.league="HC '+current+'"');assert.equal(pick(undefined),current);assert.equal(pick(list),current);
    const asked=[],answer=ctx.ninjaFetch;ctx.ninjaFetch=path=>{asked.push(decodeURIComponent(path.split("league=")[1].split("&")[0]));return answer(path,true);};
    ctx.window.chrome={webview:{postMessage(){}}};let pushed=0;const push=ctx.pushCards;ctx.pushCards=()=>{pushed++;};
    run('state.poe2CardsEnabled=true;maybeRefreshNinja.enabled=true;cardBag=emptyPoe2Prices();prices=Object.assign(emptyPoe2Prices(leagueId()),{exaltedPerDivine:77,fetchedAt:'+now+'});prices.byName.set("kept",1)');
    files.delete(feedKey);const own=run("prices");
    await ctx.refreshCardPrices();
    assert.deepEqual([...new Set(asked)],[current]);assert.equal(asked.length,types.length+1);assert.equal(pushed,1);
    assert(run("prices")===own && own.exaltedPerDivine===77 && own.byName.size===1,"SSE's own prices are untouched");
    const cards=ctx.cardPrices();assert.equal(cards.league,current);assert.equal(cards.exaltedPerDivine,160);assert(ctx.completeCardFeed(cards));
    await ctx.refreshCardPrices();assert.equal(asked.length,types.length+1,"Once an hour");
    assert.equal(JSON.parse(files.get(feedKey)).league,current);
    run('cardBag=emptyPoe2Prices()');assert.equal(ctx.cardPrices().fetchedAt,now,"Kept over a restart");
    // A failed check keeps the old prices and waits before the next one.
    now+=3600000;omit="Currency";await ctx.refreshCardPrices();omit="";
    assert.equal(ctx.cardPrices().exaltedPerDivine,160);const n=asked.length;await ctx.refreshCardPrices();assert.equal(asked.length,n);
    // Back in the same league, SSE's own prices do for both.
    run('state.league="'+current+'";prices=Object.assign(emptyPoe2Prices(leagueId()),{fetchedAt:'+now+'})');
    assert(ctx.cardPrices()===run("prices"));await ctx.refreshCardPrices(true);assert.equal(asked.length,n);
    // Picking another league hands the prices over, so cards never wait.
    run('state.league="Standard";selectPoe2Prices()');assert.equal(ctx.cardPrices().fetchedAt,now);assert.equal(ctx.cardPrices().league,current);
    ctx.ninjaFetch=answer;ctx.pushCards=push;delete ctx.window.chrome;run('state.poe2CardsEnabled=false');
    console.log("Cards keep to the current softcore league in every other league.");
  }
  console.log("One-time upgrade, standalone cache, restarts, hourly boundary, partial feed and retry passed.");
}
checkAsync().then(checkTradeMapping).then(checkCardSchedule).catch(error=>{console.error(error);process.exitCode=1});
