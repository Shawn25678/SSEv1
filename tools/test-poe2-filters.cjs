// Run with node from SSE's source directory. No network, game or personal settings access.
// PoE 2 price check: every mod on these items must keep its line and find its trade filter.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const ctx=vm.createContext({console,URL,URLSearchParams,Map,Set,Date,performance,
  window:{addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}},
  document:{addEventListener(){},getElementById(){return null}},setTimeout(){},clearTimeout(){},setInterval(){}});
const run=text=>vm.runInContext(text,ctx);
const code=require("./page-source.cjs").sse;
run(fs.readFileSync('bosses.js','utf8'));
run((code.slice(0,code.indexOf('document.addEventListener("click", onClick)'))+code.slice(code.indexOf('function ninjaCurrencyPrice'),code.indexOf('window.chrome?.webview?.addEventListener("message", event =>'))).replace(/^applyTheme\(.*?\);$/m,''));
const e=(id,text)=>({id,text,type:id.split('.')[0]});
const seeds='Passives in radius are Conquered by the ';
const entries=[
  e('explicit.stat_2901986750','#% to all Elemental Resistances'), e('implicit.stat_2901986750','#% to all Elemental Resistances'),
  e('explicit.stat_3388405805','#% increased Damage for each type of Elemental Ailment on Enemy'),
  e('explicit.stat_1555892157','Wind Skills which can be boosted by Elemental Ground Surfaces have #% chance\nto count as being boosted by Ignited Ground'),
  e('explicit.stat_3418580811|22','Remembrancing # songworthy deeds by the line of Medved\n'+seeds+'Kalguur'),
  e('explicit.stat_3418580811|24','Glorifying the defilement of # souls in tribute to Amanamu\n'+seeds+'Abyssals\nDesecration makes this item unstable'),
  e('explicit.stat_3787436548','Historic'),
  e('explicit.stat_1867001943|9','Grants Lesser Resilience Affinity'), e('explicit.stat_3850797892|48','Grants Moderate Slinger Affinity'),
  e('explicit.stat_1','Armour is increased by Uncapped Fire Resistance'), e('explicit.stat_2','Right ring slot: #% increased Mana Regeneration Rate'),
  e('explicit.stat_587431675','#% increased Critical Hit Chance'), e('explicit.stat_2375316951','#% increased Critical Hit Chance'),
  e('explicit.stat_1379411836','# to all Attributes'), e('explicit.stat_2897413282','# to all Attributes'),
  e('explicit.forgemarked|2','Greater Forgemark (Weapons)'), e('explicit.forgemarked|5','Greater Forgemark (Armour)'),
  e('explicit.stat_3','Recover #% of maximum Life on Kill'), e('explicit.stat_4','Minions Revive #% faster'),
  e('explicit.stat_5','You can apply # additional Curses'), e('explicit.stat_6','#% chance to Avoid Fire Damage from Hits'),
  e('explicit.stat_7','#% increased Attack Speed'), e('explicit.stat_8','Skills reserve 50% less Spirit'),
];
run('state.activeGame="poe2";');
const index=ctx.buildTradeStatIndex({result:[{id:'explicit',entries}]},'poe2');
run('tradeStatIndexes').poe2=index;
const item=(cls,name,base,body)=>['Item Class: '+cls,'Rarity: '+(name?'Unique':'Rare'),name||'Sol Blood',base,'--------','Item Level: 82','--------',...body].join('\n');
const check=(cls,name,base,body)=>{
  const parsed=ctx.parsePoeItem(item(cls,name,base,body)), matched=new Set();
  const rolls=parsed.mods.map(r=>({...r,pick:true}));
  const filters=ctx.mapRollsToTradeFilters(rolls,index,true,{className:parsed.className,props:parsed.props,matched});
  assert.equal(matched.size,rolls.length,name+': no line without a filter');
  return JSON.parse(JSON.stringify(filters));
};
const U='{ Unique Modifier }';

// The Taming prints three ground chances. Trade filters their average.
const taming=[
  '{ Implicit Modifier }','+9(7-10)% to all Elemental Resistances (implicit)','--------',U,'+14(10-20)% to all Elemental Resistances',U,
  '17(10-20)% increased Damage for each type of Elemental Ailment on Enemy',U,'Wind Skills which can be boosted by Elemental Ground Surfaces have:',
  '36(25-50)% chance to count as being boosted by Ignited Ground,','49(25-50)% chance to count as being boosted by Shocked Ground,',
  '50(25-50)% chance to count as being boosted by Chilled Ground'];
const wanted=[{id:'implicit.stat_2901986750',min:9},{id:'explicit.stat_2901986750',min:14},{id:'explicit.stat_3388405805',min:17},{id:'explicit.stat_1555892157',min:45}];
assert.deepEqual(check('Rings','The Taming','Prismatic Ring',taming),wanted);
assert.deepEqual(check('Rings','The Taming','Prismatic Ring',taming.filter(l=>l[0]!=='{').map(l=>l.replace(/\(\d+-\d+\)/g,''))),wanted,'plain copy matches advanced copy');

// Timeless jewels are one filter with the exact seed.
assert.deepEqual(check('Jewels','Undying Hate','Timeless Jewel',[U,'Glorifying the defilement of 29830(79-30977) souls in tribute to Amanamu(Amanamu-Ulaman)',seeds+'Abyssals','Desecration makes this item unstable',U,'Historic']),
  [{id:'explicit.stat_3418580811|24',min:29830,max:29830},{id:'explicit.stat_3787436548'}]);
assert.deepEqual(check('Jewels','Heroic Tragedy','Timeless Jewel',['Remembrancing 4046 songworthy deeds by the line of Medved',seeds+'Kalguur','Historic']),
  [{id:'explicit.stat_3418580811|22',min:4046,max:4046},{id:'explicit.stat_3787436548'}]);
assert.deepEqual(check('Jewels',"Pale Sovereign's Demand",'Diamond',[U,'Grants Lesser Resilience Affinity',U,'Grants Moderate Slinger Affinity']),
  [{id:'explicit.stat_1867001943|9'},{id:'explicit.stat_3850797892|48'}]);

const one=(cls,line)=>{ const got=check(cls,'Test Thing','Test Base',[U,line]); assert.equal(got.length,1,line); return got[0]; };
assert.equal(one('Body Armours','Armour is increased by Uncapped Fire Resistance').id,'explicit.stat_1','a mod may start with Armour');
assert.deepEqual(one('Rings','Right ring slot: 40% increased Mana Regeneration Rate'),{id:'explicit.stat_2',min:40});
// The same wording, different IDs: the item type decides, otherwise accept either.
assert.deepEqual(one('Spears','15% increased Critical Hit Chance'),{id:'explicit.stat_2375316951',min:15});
assert.deepEqual(one('Jewels','15% increased Critical Hit Chance'),{id:'explicit.stat_587431675',min:15});
assert.deepEqual(one('Rings','+12 to all Attributes'),{id:'explicit.stat_1379411836',also:['explicit.stat_2897413282'],min:12});
assert.equal(one('Body Armours','Greater Forgemark').id,'explicit.forgemarked|5');
assert.equal(one('Bows','Greater Forgemark').id,'explicit.forgemarked|2');
// Wordings that change with the roll.
assert.deepEqual(one('Gloves','Lose 2% of maximum Life on Kill'),{id:'explicit.stat_3',max:-2});
assert.deepEqual(one('Amulets','Minions Revive 30% slower'),{id:'explicit.stat_4',max:-30});
assert.deepEqual(one('Rings','You can apply an additional Curse'),{id:'explicit.stat_5',min:1});
assert.deepEqual(one('Boots','Avoid Fire Damage from Hits'),{id:'explicit.stat_6',min:100});
assert.deepEqual(one('Jewels','Skills reserve 50% less Spirit'),{id:'explicit.stat_8'},'a fixed number is not a limit');
assert.equal(ctx.findTradeStat(index,'20% increased Attack Speed while Shocked','explicit',{className:'Rings'}),null,'never drop the condition');

// The website link accepts either ID too.
const query=ctx.tradeSiteQuery({name:'Sol Blood',baseType:'Gold Ring',className:'Rings',rarity:'Rare',rolls:[]},
  [{id:'explicit.stat_3',min:1},{id:'explicit.stat_1379411836',also:['explicit.stat_2897413282'],min:12}]);
const stats=JSON.parse(JSON.stringify((query.query||query).stats));
assert.deepEqual(stats[0].filters.map(f=>f.id),['explicit.stat_3']);
assert.deepEqual(stats[1],{type:'count',value:{min:1},filters:['1379411836','2897413282'].map(id=>({id:'explicit.stat_'+id,disabled:false,value:{min:12}}))});

// Corruption can push a roll past its printed range. The slider must reach the real number.
run(fs.readFileSync('affix-ladders.js','utf8'));
const roll=(rarity,body)=>{
  const r=ctx.parsePoeItem(item('Rings',rarity==='Rare'?'':'Test Thing','Gold Ring',body)).mods[0], d=ctx.sliderDriver(r);
  return [d.lo,d.hi,ctx.overlayLiveValue(r),r.wantMin];
};
const outside=()=>[roll('Unique',[U,'+17(10-15)% to Fire Resistance']),roll('Unique',[U,'+8(10-15)% to Fire Resistance']),
  roll('Unique',[U,'-24(-20--10)% to Fire Resistance']),roll('Rare',['{ Prefix Modifier "x" (Tier: 1) }','+140(100-119) to maximum Life'])];
assert.deepEqual(outside(),[[10,17,17,17],[8,15,8,8],[-24,-10,-24,-24],[10,140,140,140]]);
assert.deepEqual(roll('Unique',[U,'+12(10-15)% to Fire Resistance']),[10,15,12,12],'a normal roll keeps its range');
assert.equal(roll('Rare',['{ Prefix Modifier "x" (Tier: 1) }','+23(20-28) to maximum Mana'])[2],23,'a wide tier shows the exact roll');

// A lowered unique roll stops short of the normal range. A raised one only needs its minimum.
const corrupt=(line,min)=>{
  const p=ctx.parsePoeItem(item('Rings','Test Thing','Gold Ring',[U,line,'--------','Corrupted'])), rolls=ctx.normalizeRolls(p.mods,p);
  if(min!=null)rolls[0].wantMin=min;
  const [f]=ctx.mapRollsToTradeFilters(rolls,index,true,{className:p.className,props:p.props}); return JSON.parse(JSON.stringify([f.min??null,f.max??null]));
};
assert.deepEqual(corrupt('+50(60) to all Attributes'),[50,59],'a changed fixed number');
assert.deepEqual(corrupt('+50(60) to all Attributes',55),[55,59],'the slider moves the minimum');
assert.deepEqual(corrupt('+50(60) to all Attributes',60),[60,null],'back in the normal range');
assert.deepEqual(corrupt('+8(10-15)% to all Elemental Resistances'),[8,9]);
assert.deepEqual(corrupt('+17(10-15)% to all Elemental Resistances'),[17,null]);
assert.deepEqual(corrupt('+70(60) to all Attributes'),[70,null]);
assert.deepEqual(corrupt('Minions Revive 15(20-30)% slower'),[-19,-15],'the other way round for a negative stat');
assert.deepEqual(corrupt('Recover 9.8(8-12)% of maximum Life on Kill'),[9.8,null],'never rounded past the item');
assert.deepEqual(corrupt('Recover 0.25(0.2-0.3)% of maximum Life on Kill'),[0.25,null]);
assert.deepEqual(corrupt('Recover 1.4(1.5-2.2)% of maximum Life on Kill'),[1.4,1.4]);

// None of this may touch PoE 1.
run('state.activeGame="poe1";');
assert.equal(ctx.poe2KnownMod('Historic'),false);
assert.equal(ctx.joinPoe2ModLines('one\ntwo'),'one\ntwo');
assert.equal(ctx.poe2StatsReady(),null);
assert.deepEqual(outside().slice(0,3).map(r=>r.slice(0,2)),[[10,15],[10,15],[-20,-10]],'PoE 1 ranges stay as printed');
console.log('PoE 2 trade filters passed');
