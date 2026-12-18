const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const c = vm.createContext({ console, URL, URLSearchParams, Map, Set, Date, performance,
  window: { addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} },
  document: { addEventListener() {}, getElementById() { return { dataset: {}, addEventListener() {} }; } },
  setTimeout() {}, clearTimeout() {}, setInterval() {} });
const appSource = fs.readFileSync('app.js', 'utf8');
let source = appSource;
source = source.slice(0, source.indexOf('document.addEventListener("click", onClick)')) +
  source.slice(source.indexOf('function ninjaCurrencyPrice'), source.indexOf('window.chrome?.webview?.addEventListener("message", event =>'));
vm.runInContext(fs.readFileSync('bosses.js', 'utf8'), c);
vm.runInContext(source.replace(/^applyTheme\(.*?\);$/m, ''), c);
const run = text => vm.runInContext(text, c);
run('state.activeGame="poe1"; state.poe1League="Covens"; poe1Prices.league="Covens"; poe1Prices.chaosPerDivine=200;');
const poe2DivineIcon = 'https://web.poecdn.com/image/poe2-divine.png';
c.poe2DivineIcon = poe2DivineIcon;
run('iconCache.set("divine orb", poe2DivineIcon);');
assert.match(c.wealthTotalHtml(2), /ec48896769\/CurrencyModValues\.png/, 'PoE 1 Wealth uses its Divine Orb before prices load');
run('state.activeGame="poe2";');
assert.equal(c.lookupIcon('Divine Orb'), poe2DivineIcon, 'PoE 2 keeps its ordinary icon lookup');
assert.match(c.wealthChart([{at:1,total:2},{at:2,total:3}]), /wealth-replay-clip/);
run('state.activeGame="poe1"; iconCache.delete("divine orb");');
const compact = { items: [
  { id:1, name:'Fireball', category:'gem', mean:40, gemLevel:20, gemQuality:20, gemIsCorrupted:false },
  { id:2, name:'Fireball', category:'gem', mean:80, gemLevel:21, gemQuality:20, gemIsCorrupted:true },
  { id:3, name:'The Test', category:'card', mean:20 },
  { id:4, name:'Bad Price', category:'currency', mean:500, lowConfidence:true },
  { id:5, name:'Missing Price', category:'currency', mean:null },
] };
const exchange = { items: [
  { id:3, name:'The Test', category:'card', price:{chaos:30,lowConfidence:false}, chaos:{volume24H:3}, divine:{volume24H:9} },
] };
const watchRows = c.watchPriceRows(compact, exchange, [], 200);
assert.equal(watchRows.length, 3);
assert.equal(watchRows.find(r=>r.name==='The Test').divine, .15);
c.fixture = [compact, exchange, []];
c.ninjaCards = {
  core: { primary:'chaos' },
  items: [
    {id:'the-test',name:'The Test'},
    {id:'no-sales',name:'No Sales'},
    {id:'the-unexpected-prize',name:'The Unexpected Prize'},
  ],
  lines: [
    {id:'the-test',primaryValue:50,volumePrimaryValue:2.5},
    {id:'no-sales',primaryValue:1,volumePrimaryValue:0},
    {id:'the-unexpected-prize',primaryValue:12.53,volumePrimaryValue:181.7},
  ],
};
run('takePoe1Lines(ninjaCards,"DivinationCard",false); mergePoe1Watch(fixture);');
assert.equal(c.wealthUnit('The Test', {name:'The Test',frameType:6}), .25, 'ninja wins over fallback');
{
  const card = {name:'The Test',frameType:6,count:24};
  const timestamp = Math.floor(Date.now() / 1000);
  const chaos = {value:1,volume:19,timestamp,lowConfidence:false};
  const divine = {value:26,volume:1,timestamp,lowConfidence:true};
  const rates = (chaos, divine) => c.mergePoe1Watch([null, {items:[{name:card.name,category:'card',chaos,divine}]}, []]);
  run('poe1Prices.tables.DivinationCard[0].amount=5200;');
  rates(chaos, divine);
  assert.equal(c.wealthUnit(card.name, card), 1/200, 'uses the direct Chaos quote below one Divine');
  assert.equal(c.wealthValue([card]).total, 24/200);
  assert.equal(c.poe1WealthCardValues([card])[0][2], 24/200, 'saved chart contributions use the same price');
  run('state.activeGame="poe2";');
  assert.equal(c.wealthUnit(card.name, card), null, 'the PoE 2 path does not use PoE 1 exchange pairs');
  run('state.activeGame="poe1";');
  rates({...chaos,value:220}, {...divine,value:1.15,lowConfidence:false});
  assert.equal(c.wealthUnit(card.name, card), 1.15, 'uses the direct Divine quote for a higher-value card');
  rates({...chaos,value:220}, divine);
  assert.equal(c.wealthUnit(card.name, card), 220/200, 'converts Chaos when the Divine pair is low confidence');
  rates({...chaos,timestamp:timestamp-25*3600}, divine);
  assert.equal(c.wealthUnit(card.name, card), 26, 'falls back to the existing quote if both pairs are unusable');
  run('poe1Prices.tables.DivinationCard[0].amount=50;');
  c.mergePoe1Watch([null, {items:[]}, []]);
}
assert.equal(c.wealthUnit('Fireball', {name:'Fireball',frameType:4,gemLevel:20,gemQuality:20,corrupted:false}), .2);
assert.equal(c.wealthUnit('Fireball', {name:'Fireball',frameType:4,gemLevel:21,gemQuality:20,corrupted:true}), .4);
assert.equal(c.wealthUnit('Fireball', {name:'Fireball',frameType:4,gemLevel:1,gemQuality:0}), null);
assert.equal(c.wealthUnit('Fireball'), null, 'unknown variants must not get arbitrary gem prices');
run('state.poe1WealthMinChaos=20;');
assert.equal(c.wealthValue([{name:'Chaos Orb',count:20}]).total,.1,'a stack at the minimum is included');
run('state.poe1WealthMinChaos=21;');
assert.deepEqual({...c.wealthValue([{name:'Chaos Orb',count:20},{name:'Chaos Orb',count:2000},{name:'Divine Orb',count:1}])},{total:11,unpriced:0});
assert.equal(c.wealthHistoryMatches({league:'Covens',poe1Scope:'[21,[],[]]'},'Covens',c.poe1WealthScope()),false,'old per-unit totals do not distort the stack-value chart');
run('state.poe1WealthMinChaos=2;');
run('ui.wealth={league:"Covens", slots:[{name:"The Test",count:1,stash:"1",stashName:"Cards"},{name:"Divine Orb",count:1,stash:"2",stashName:"Currency"}],poe1Tabs:[{index:1,name:"Cards"},{index:2,name:"Currency"}]};state.poe1StashOn={Covens:{1:false}};');
assert.deepEqual(Array.from(run('trackedWealthSlots(wealthDraft())'),slot=>slot.name),['Divine Orb']);
assert.equal(c.wealthHistoryMatches({league:'Covens'},'Covens',c.poe1WealthScope()),false,'old minimum does not distort the new chart');
const trackedStashSidebar = run('poe1WealthSidebar(wealthDraft(), [], new Map())');
assert.match(trackedStashSidebar, /1\/15 tracked/);
assert.doesNotMatch(trackedStashSidebar, /data-wealth-select-tab="1"|data-poe1-stash=/);
run('ui.wealth.stashFilter="2"; applyPoe1StashTabs(wealthDraft(), [{index:1,name:"Old Cards",type:"DivinationCardStash"},{index:2,name:"Crafting supplies",type:"CurrencyStash",colour:"386545"},{index:4,name:"Empty tab",type:"FragmentStash"}]);');
assert.equal(run('wealthDraft().slots[1].stashName'),'Crafting supplies');
assert.equal(run('savedPoe1Tabs("Covens")[1].name'),'Crafting supplies');
assert.equal(run('wealthDraft().stashFilter'),'2','renaming keeps the selected tab');
assert.equal(run('poe1StashOn(1)'),false,'renaming preserves tracked-tab choices');
const refreshedStashSidebar = run('poe1WealthSidebar(wealthDraft(), [], new Map())');
assert.match(refreshedStashSidebar, /Crafting supplies/);
assert.match(refreshedStashSidebar, /2\/15 tracked/);
run('askPoe1Session=()=>{}; queuePoe1Tabs=()=>{}; itemIconHtml=()=>"";');
run('poe1LeagueList=[{id:"Standard",name:"Standard"},{id:"Covens",name:"Covens"}];');
const wealthLayout = c.renderWealth();
assert.match(wealthLayout, /<button[^>]*data-poe1-login[^>]*>Sign in<\/button>/);
run('poe1SignedIn=true;');
const signedInWealth = c.renderWealth();
assert.match(signedInWealth, /<span class="muted">Signed in<\/span>/);
assert.doesNotMatch(signedInWealth, /data-poe1-login/);
run('poe1SignedIn=false;');
assert.match(wealthLayout, /data-poe1-sync-settings="open">Sync settings/);
assert.doesNotMatch(wealthLayout, /id="wealth-poe1-league"|id="wealth-min-chaos"|data-poe1-stash="/);
const savedWealthPaint = c.repaintWealth;
const savedWealthQuery = c.document.querySelector;
c.repaintWealth = () => {};
c.document.querySelector = () => null;
const clickSyncSettings = action => c.onClick({target:{closest: selector =>
  selector === '[data-poe1-sync-settings]' ? {dataset:{poe1SyncSettings:action}} : null}});
clickSyncSettings('open');
const syncLayout = c.renderWealth();
assert.match(syncLayout, /data-wealth-export-cards[\s\S]*?<\/section>\s*<button[^>]*data-poe1-sync-settings="close">Back to Wealth/);
assert.match(syncLayout, /<select id="wealth-poe1-league"[^>]*><option value="Standard">Standard<\/option><option value="Covens" selected>Covens<\/option><\/select>/);
assert.match(syncLayout, /id="wealth-min-chaos"/);
assert.match(syncLayout, /id="wealth-poe1-hourly-sync"\s*>/);
assert.match(syncLayout, /data-poe1-stash-clear[^>]*>Deselect all/);
assert.doesNotMatch(syncLayout, /Fill to 15|>Select all</);
for (const [type, file] of [
  ['NormalStash','BlankTabIcon.webp'],
  ['PremiumStash','PremiumTabIcon.webp'],
  ['QuadStash','QuadTabIcon.webp'],
  ['DivinationCardStash','DivinationTabIcon.webp'],
]) {
  assert.ok(c.poe1StashTabIcon({type}).includes(`${file}"`), `${type} uses its stash tab icon independently of prices`);
}
assert.doesNotMatch(wealthLayout, /id="wealth-poe1-hourly-sync"/);
assert.match(syncLayout, /2\/15 tracked · 3 total/);
assert.match(syncLayout, /data-poe1-stash="1"\s+>[\s\S]*?Old Cards/);
assert.match(syncLayout, /style="--stash-accent:#386545"[^>]*>\s*<input[^>]*data-poe1-stash="2" checked/);
assert.doesNotMatch(syncLayout, /class="wealth-sheet"|data-wealth-read-tab|id="wealth-status"/);
assert.match(syncLayout, /data-wealth-browse-cards/);
assert.match(syncLayout, /data-wealth-import-cards/);
assert.match(syncLayout, /data-wealth-export-cards[^>]* disabled/);
{
  const draft = run('wealthDraft()');
  const stashChoices = run('state.poe1StashOn');
  const tabs = draft.poe1Tabs;
  draft.poe1Tabs = [...tabs, {index:5,name:'Atlas',type:'MapStash'}, {index:6,name:'Collection',type:'UniqueStash'}];
  run('state.poe1StashOn={Covens:{1:false,5:true,6:true}};');
  const restricted = c.renderWealth();
  assert.match(restricted, /2\/15 tracked · 5 total/);
  for (const index of [5, 6]) {
    const input = restricted.match(new RegExp(`<input[^>]*data-poe1-stash="${index}"[^>]*>`))?.[0];
    assert.match(input, /disabled/);
    assert.doesNotMatch(input, /\bchecked\b/);
  }
  assert.deepEqual(Array.from(c.poe1WealthTabs(), tab => tab.index), [2, 4]);
  c.onClick({target:{closest: selector =>
    selector === '[data-poe1-stash-clear]' ? {} : null}});
  assert.equal(c.poe1WealthTabs().length, 0);
  assert.equal(run('state.poe1StashOn.Covens[5] && state.poe1StashOn.Covens[6]'), true);
  draft.poe1Tabs = tabs;
  draft.stashFilter = '2';
  run('state').poe1StashOn = stashChoices;
}
{
  const draft = run('wealthDraft()');
  const state = run('state');
  const previous = {...draft};
  const previousChoices = state.poe1StashOn;
  const previousMetadata = state.poe1StashTabs;
  const previousCss = c.CSS;
  const previousToast = c.showToast;
  const notices = [];
  c.showToast = message => notices.push(message);
  c.CSS = {escape: index => index};
  const tabs = Array.from({length:18}, (_, i) => ({index:i + 1, name:`Stash ${i + 1}`}));
  draft.poe1Tabs = [];
  draft.slots = [];
  state.poe1StashOn = {};
  c.applyPoe1StashTabs(draft, tabs);
  assert.deepEqual(Array.from(c.poe1WealthTabs(), tab => tab.index), tabs.slice(0, 15).map(tab => tab.index));
  assert.match(c.renderPoe1SyncSettings(draft), /data-poe1-stash="16"\s+aria-disabled="true"/);
  assert.doesNotMatch(c.renderPoe1SyncSettings(draft), /Untrack a tab to select another/);
  assert.doesNotMatch(c.renderPoe1SyncSettings(draft), /data-poe1-stash="1" checked\s+disabled/);
  const toggle = (index, checked) => {
    const target = {dataset:{poe1Stash:String(index)},checked,matches:selector => selector === '[data-poe1-stash]'};
    c.onChange({target});
    return target.checked;
  };
  assert.equal(toggle(16,true), false, 'an extra checkbox event cannot exceed the cap');
  assert.deepEqual(notices,['15-tab limit reached. Deselect a tab to make room.']);
  toggle(1,false);
  assert.doesNotMatch(c.renderPoe1SyncSettings(draft), /data-poe1-stash="16"\s+aria-disabled=/);
  assert.equal(toggle(18,true), true);
  assert.equal(c.poe1WealthTabs().length,15);
  assert.equal(c.poe1StashOn(18),true);
  assert.equal(c.poe1StashOn(16),false);
  assert.doesNotMatch(c.renderPoe1SyncSettings(draft), /Fill to 15|>Select all</);
  Object.assign(draft,previous);
  state.poe1StashOn = previousChoices;
  state.poe1StashTabs = previousMetadata;
  c.CSS = previousCss;
  c.showToast = previousToast;
}
clickSyncSettings('close');
assert.equal(c.renderWealth(),wealthLayout,'leaving Sync settings returns to the same stash filter and dashboard');
c.repaintWealth = savedWealthPaint;
c.document.querySelector = savedWealthQuery;
assert.match(wealthLayout, /class="wealth-overview"[\s\S]*?data-wealth-read-tab[\s\S]*?Value over time[\s\S]*?Value breakdown/);
assert.match(wealthLayout, /wealth-items-layout[\s\S]*wealth-stash-sidebar[\s\S]*data-wealth-select-tab="2" aria-pressed="true"[\s\S]*Crafting supplies[\s\S]*wealth-sheet/);
assert.match(wealthLayout, /data-wealth-select-tab="4"[\s\S]*Empty tab/);
assert.match(wealthLayout, /data-wealth-select-tab="2"[^>]*>[\s\S]*?aria-label="Currency tab"[\s\S]*?Crafting supplies/);
assert.match(wealthLayout, /wealth-stash-row" style="--stash-accent:#386545"[^>]*>\s*<button[^>]*data-wealth-select-tab="2"/);
assert.doesNotMatch(wealthLayout, /id="wealth-stash-filter"/);
assert.doesNotMatch(wealthLayout, /id="wealth-min-card-volume"/);
assert.doesNotMatch(wealthLayout, />Unpriced<|>Included<|>Excluded<|>Filtered cards</);
assert.match(wealthLayout, />Filtered items</);
assert.match(wealthLayout, /value="unit-value"[^>]*>Highest unit value/);
assert.match(c.poe1StashTabIcon({type:'FragmentStash'}), /FragmentTabIcon\.webp/);
assert.match(c.poe1StashTabIcon({type:'DeliriumStash'}), /DeliriumTabIcon\.webp/);
run('poe1Prices.tables.Fragment=[{name:"Simulacrum",type:"Fragment",divine:1,amount:200},{name:"The Test",type:"Fragment",divine:9,amount:1800},{name:"Untracked fragment",type:"Fragment",divine:2,amount:400}]; poe1Prices.wealthIndex=null;');
assert.equal(c.wealthUnit('The Test',{name:'The Test',frameType:6}),.25,'cards cannot use same-name fragment quotes');
assert.equal(c.wealthUnit('Simulacrum',{name:'Simulacrum',frameType:6}),null);
run('ui.wealth.stashFilter=""; ui.wealth.slots.push({name:"Simulacrum",count:1,stash:"2",stashName:"Crafting supplies",frameType:5},{name:"Untracked fragment",count:1,stash:"1",stashName:"Old Cards",frameType:5});');
assert.match(c.renderWealth(), /data-wealth-category="Fragment"[\s\S]*?<b>Fragments<\/b>/);
c.document.querySelector = selector => selector === '.wealth-sheet' ? {
  scrollIntoView() { assert.fail('selecting a breakdown category must not scroll to the item table'); },
} : null;
c.onClick({target:{closest: selector => selector === '[data-wealth-category]' ? {dataset:{wealthCategory:'Fragment'}} : null}});
assert.equal(run('ui.wealth.categoryFilter'), 'Fragment');
const fragmentsTable = c.renderWealth().split('<tbody>')[1].split('</tbody>')[0];
assert.match(fragmentsTable, /Simulacrum[\s\S]*Crafting supplies/);
assert.doesNotMatch(fragmentsTable, /Divine Orb|Untracked fragment/);
const card = {name:'The Test',frameType:6,count:2,stash:'1',stashName:'Old Cards'};
const noVolume = {name:'No Volume',frameType:6,count:1,stash:'1',stashName:'Old Cards'};
const orb = {name:'Divine Orb',frameType:5,count:1,stash:'2',stashName:'Crafting supplies'};
assert.equal(c.poe1WealthCardVolume(card), 2.5, 'use the exchange value per hour directly');
assert.equal(c.poe1WealthCardVolume({name:'The Unexpected Prize',frameType:6}), 181.7);
assert.equal(c.poe1WealthCardVolume({name:'No Sales',frameType:6}), 0);
assert.equal(c.poe1WealthCardVolume(noVolume), null);
assert.equal(c.poe1WealthCardVolume(orb), undefined);
c.volumeSlots = [card, noVolume, orb];
run('state.poe1StashOn={}; ui.wealth.slots=volumeSlots; ui.wealth.categoryFilter="";');
const oldWealthScope = c.poe1WealthScope();
run('state.poe1WealthMinCardVolume=100; state.poe1WealthMinCardChaosPerHour=150;');
assert.equal(c.poe1WealthScope(), oldWealthScope, 'saved thresholds no longer change Wealth history scope');
assert.equal(c.wealthValue(c.volumeSlots).total, 1.5, 'saved thresholds do not exclude low-volume cards');
assert.equal(c.wealthStashTotals(c.volumeSlots)[0].total, .5);
const volumeTable = () => c.renderWealth().split('<tbody>')[1].split('</tbody>')[0];
assert.match(volumeTable(), /The Test[\s\S]*?2[.,]5c\/h/);
assert.match(volumeTable(), /No Volume[\s\S]*?Unpriced/);
assert.doesNotMatch(c.renderWealth(), />Filtered cards</);
const selectWealthStash = value => c.onClick({target:{closest: selector =>
  selector === '[data-wealth-select-tab]' ? {dataset:{wealthSelectTab:value}} : null}});
const selectFilteredCards = value => c.onClick({target:{closest: selector =>
  selector === '[data-wealth-card-select]' ? {dataset:{wealthCardSelect:value}} : null}});
selectWealthStash('1');
assert.match(c.renderWealth(), />Filtered cards</);
assert.doesNotMatch(c.renderWealth(), />Filtered items<|wealth-min-card-volume|data-wealth-(?:export|import)-cards/);
assert.match(c.renderWealth(), /data-wealth-card-select="none"[^>]*>Deselect all/);
assert.match(volumeTable(), /class="wealth-card-preview" data-tip="The Test" tabindex="0"/);
assert.match(c.wealthCardTipHtml({...card,cardSetSize:8,cardRewards:['<uniqueitem>{Hunter’s Bow}\nCorrupted']}),
  /8 in a set[\s\S]*Hunter’s Bow[\s\S]*Corrupted/);
assert.deepEqual(Array.from(c.filteredWealthCardNames([...c.volumeSlots, card])), []);
selectFilteredCards('none');
assert.deepEqual(Array.from(run('state.poe1IgnoredWealth')), ['The Test','No Volume']);
assert.equal(c.wealthValue(c.volumeSlots).total, 1);
run('ui.wealth.categoryFilter="Fragment";');
c.onChange({target:{dataset:{wealthOption:'itemFilter'},value:'filtered-items',matches:()=>false}});
assert.equal(run('ui.wealth.categoryFilter'), '');
assert.doesNotMatch(c.renderWealth(), /data-wealth-(?:export|import|browse)-cards/);
run('ui.poe1SyncSettingsOpen=true;');
assert.match(c.renderWealth(), /2 filtered/);
assert.match(c.renderWealth(), /data-wealth-export-cards (?![^>]*disabled)[^>]*>/);
assert.match(c.renderWealth(), /data-wealth-import-cards/);
assert.match(c.renderWealth(), /data-wealth-browse-cards/);
run('ui.poe1SyncSettingsOpen=false;');
assert.doesNotMatch(c.renderWealth(), /wealth-min-card-volume/);
assert.match(volumeTable(), /aria-label="Include The Test" aria-pressed="false"[\s\S]*?2[.,]5c\/h/);
assert.match(volumeTable(), /Include No Volume/);
assert.doesNotMatch(volumeTable(), /Divine Orb/);
assert.deepEqual(Array.from(c.filteredWealthCardNames([...c.volumeSlots, card])), ['No Volume','The Test']);
run('ui.wealth.limit=1;');
assert.doesNotMatch(volumeTable(), /No Volume/, 'the next matching card is beyond the displayed page');
selectFilteredCards('all');
assert.equal(c.wealthValue(c.volumeSlots).total, 1.5);
assert.deepEqual(Array.from(run('state.poe1IgnoredWealth')), []);
assert.doesNotMatch(volumeTable(), /The Test|No Volume/);
selectWealthStash('2');
assert.equal(run('ui.wealth.itemFilter'), 'all');
assert.doesNotMatch(c.renderWealth(), />Filtered cards<|data-wealth-card-select/);
assert.doesNotMatch(volumeTable(), /The Test|No Volume/, 'the selected stash still applies');
selectWealthStash('');
run('ui.wealth.limit=100; ui.wealth.categoryFilter="DivinationCard"; state.poe1IgnoredWealth=["The Test","Divine Orb"];');
c.onChange({target:{dataset:{wealthOption:'itemFilter'},value:'filtered-items',matches:()=>false}});
assert.equal(run('ui.wealth.categoryFilter'), 'DivinationCard');
assert.match(volumeTable(), /Include The Test/);
assert.doesNotMatch(volumeTable(), /Divine Orb/);
run('state.poe1IgnoredWealth=[]; ui.wealth.itemFilter="all"; ui.wealth.categoryFilter="Fragment";');
assert.doesNotMatch(c.renderWealth(), /data-wealth-card-select/);
delete (run('state')).poe1WealthMinCardVolume;
delete (run('state')).poe1WealthMinCardChaosPerHour;
c.sortSlots = [{...card,count:10}, noVolume, orb];
run('ui.wealth.categoryFilter=""; ui.wealth.slots=sortSlots;');
assert.match(volumeTable(), /The Test[\s\S]*?Divine Orb/);
assert.match(volumeTable(), /No Volume[\s\S]*?Unpriced/);
c.onChange({target:{dataset:{wealthOption:'sort'},value:'unit-value',matches:()=>false}});
assert.match(volumeTable(), /Divine Orb[\s\S]*?The Test/);
assert.match(c.renderWealth(), /value="unit-value" selected>Highest unit value/);
run(`poe1Prices.tables.Essence=[
  {name:"Shrieking Essence of Dread",type:"Essence",divine:.01,amount:2},
  {name:"Shrieking Essence of Greed",type:"Essence",divine:.01,amount:2}
]; poe1Prices.wealthIndex=null;
state.poe1WealthMinChaos=5;
ui.wealth.slots=[
  {name:"Shrieking Essence of Dread",frameType:5,count:3,stash:"Ess"},
  {name:"Shrieking Essence of Greed",frameType:5,count:2,stash:"Ess"}
]; ui.wealth.stashFilter="Ess";`);
assert.match(volumeTable(), /Shrieking Essence of Dread/);
assert.doesNotMatch(volumeTable(), /Shrieking Essence of Greed/);
assert.match(c.renderWealth(), /1 below minimum/);
assert.match(c.renderWealth(), /data-wealth-category="Essence"/);
assert.equal(run('wealthValue(ui.wealth.slots).total'), .03);
assert.equal(run('wealthStashTotals(ui.wealth.slots)[0].total'), .03);
assert.doesNotMatch(c.renderWealth(), />Filtered cards</);
const essence = 'Shrieking Essence of Dread';
c.setWealthSelection([essence], false);
assert.doesNotMatch(volumeTable(), /Shrieking Essence of Dread/);
assert.equal(run('wealthValue(ui.wealth.slots).total'), 0);
run('state.poe1WealthMinChaos=10; ui.wealth.itemFilter="filtered-items";');
assert.match(volumeTable(), /aria-label="Include Shrieking Essence of Dread" aria-pressed="false"/);
assert.doesNotMatch(volumeTable(), /Shrieking Essence of Greed/);
c.setWealthSelection([essence], true);
assert.doesNotMatch(volumeTable(), /Shrieking Essence of Dread/);
run('state.poe1WealthMinChaos=5; ui.wealth.itemFilter="all";');
assert.match(volumeTable(), /Shrieking Essence of Dread/);
c.cardTab = {index:7,type:'PremiumStash'};
c.mixedTab = {index:8,type:'PremiumStash'};
assert.equal(c.poe1WealthCardStash({stashFilter:'7',poe1Tabs:[c.cardTab],slots:[{...card,stash:'7'}]}),true);
assert.equal(c.poe1WealthCardStash({stashFilter:'8',poe1Tabs:[c.mixedTab],slots:[{...card,stash:'8'},{...orb,stash:'8'}]}),false);
run('state.poe1StashOn={}; state.poe1WealthMinChaos=0; ui.wealth=null; poe1Prices.attemptLeague="Covens"; poe1Prices.attemptedAt=1000;');
assert.equal(c.poe1PricesDue('Covens',900999),false);
assert.equal(c.poe1PricesDue('Covens',901000),true);
assert.equal(c.poe1PricesDue('Standard',1001),true);
run('state.poe1IgnoredWealth=["The Test"];');
assert.equal(c.wealthValue([{name:'The Test',count:10}]).total, 0);
run('state.poe1League="Standard";');
assert.equal(c.wealthUnit('The Test'), null, 'league isolation');
run('state.activeGame="poe2"; lookupPrice=()=>({divine:7}); hitDivine=()=>7;');
assert.equal(c.wealthUnit('Fireball', {frameType:4}),7, 'PoE2 retains original lookup');
assert.equal(c.poe1GeneralPriceItem({name:'Chaos Orb',rarity:'Currency',className:'Stackable Currency'}),false);
run('state.activeGame="poe1";');
for (const [base, cls] of [['Fright Claw','Claws'],['Crude Bow','Bows'],['Timeworn Claw','Claws'],['Grinning Fetish','Sceptres'],['Throat Stabber','Claws'],['Sage Wand','Wands']]) {
  const item = c.parsePoeItem(`Item Class: ${cls}\nRarity: Unique\n${base}\n--------\nItem Level: 40\n--------\nUnidentified`);
  assert.ok(item.unidentified,base);
  assert.ok(c.uniqueVariantsForBase(item.baseType,cls).length,base+' choices');
  assert.ok(c.overlayUnidHtml({id:'test'},item).includes('data-pick-unid'),base+' toggle');
  assert.equal(c.resistanceControlsHtml({id:'test'},item),'');
}
for (const base of ['Ruby Ring','Coral Ring','Two-Stone Ring']) {
  const item = c.parsePoeItem(`Item Class: Rings\nRarity: Rare\nFated ${base}\n--------\nItem Level: 40\n--------\nUnidentified`);
  assert.equal(item.baseType,base);
}
const cluster = c.parsePoeItem('Item Class: Jewels\nRarity: Magic\nAzure Large Cluster Jewel\n--------\n{ Prefix Modifier "Test" (Tier: 1) }\nAdded Small Passive Skills also grant: +8 to Maximum Mana');
assert.ok(cluster.mods.some(r=>r.text.includes('Maximum Mana')));
const clusterAlso = c.parsePoeItem('Item Class: Jewels\nRarity: Rare\nPhoenix Essence\nMedium Cluster Jewel\n--------\nAdds 4 Passive Skills (enchant)\nAdded Small Passive Skills grant: 12% increased Chaos Damage over Time (enchant)\n--------\nAdded Small Passive Skills also grant: +6 to Dexterity\nAdded Small Passive Skills also grant: +4% to all Elemental Resistances');
assert.ok(clusterAlso.mods.filter(r=>/also grant/i.test(r.text)).every(r=>r.kind==='explicit'));
const alsoIndex = c.buildTradeStatIndex({result:[{id:'explicit',entries:[
  {id:'explicit.stat_2090413987',text:'Added Small Passive Skills also grant: +# to Dexterity'},
  {id:'explicit.stat_2669029667',text:'Added Small Passive Skills also grant: +#% to all Elemental Resistances'},
]}]});
const alsoFilters = c.mapRollsToTradeFilters(clusterAlso.mods.filter(r=>/also grant/i.test(r.text)).map(r=>({...r,pick:true})), alsoIndex, true, clusterAlso);
assert.deepEqual(Array.from(alsoFilters,r=>r.id).sort(), ['explicit.stat_2090413987','explicit.stat_2669029667']);
assert.deepEqual(Array.from(alsoFilters,r=>r.min).sort(), [4,6]);
const clusterAttack = c.parsePoeItem('Item Class: Jewels\nRarity: Magic\nGlimmering Large Cluster Jewel of the Lynx\n--------\nAdds 12 Passive Skills (enchant)\n2 Added Passive Skills are Jewel Sockets (enchant)\nAdded Small Passive Skills grant: 10% increased Attack Damage (enchant)\n--------\nAdded Small Passive Skills also grant: +5 to Dexterity');
const attackGrant = clusterAttack.mods.find(mod=>/^Added Small Passive Skills grant:/i.test(mod.text));
assert.ok(attackGrant);
const clusterAttackId = 'enchant.stat_3948993189|9';
const clusterStats = c.buildTradeStatIndex({result:[{id:'enchant',entries:[{id:clusterAttackId,text:'Added Small Passive Skills grant: 10% increased Attack Damage'}]}]});
const attackFilters = c.mapRollsToTradeFilters([{...attackGrant,wantMin:99}], clusterStats, true);
assert.deepEqual(Array.from(attackFilters,row=>({...row})), [{id:clusterAttackId}], 'cluster enchant sends its exact stat without a numeric roll');
const combinedEnchants = [
  {id:'enchant.stat_3948993189|4',text:'Added Small Passive Skills grant: 12% increased Damage with Bows\nAdded Small Passive Skills grant: 12% increased Damage Over Time with Bow Skills'},
  {id:'enchant.stat_3948993189|2',text:'Added Small Passive Skills grant: Staff Attacks deal 12% increased Damage with Hits and Ailments\nAdded Small Passive Skills grant: Mace or Sceptre Attacks deal 12% increased Damage with Hits and Ailments'},
];
const combinedIndex = c.buildTradeStatIndex({result:[{id:'enchant',entries:combinedEnchants}]});
const paintCluster = c.paintPriceOverlay;
const clusterBar = c.overlayBarHtml;
c.paintPriceOverlay = () => {};
c.overlayBarHtml = () => '';
for (const enchant of combinedEnchants) {
  const copiedLines = enchant.text.split('\n').map(line=>line+' (enchant)').join('\n');
  const item = c.parsePoeItem('Item Class: Jewels\nRarity: Normal\nLarge Cluster Jewel\n--------\nAdds 8 Passive Skills (enchant)\n2 Added Passive Skills are Jewel Sockets (enchant)\n'+copiedLines);
  const drop = {...item,id:'cluster-combined',rolls:item.mods};
  const html = c.priceOverlayHtml({id:''},drop);
  assert.equal((html.match(/price-overlay-q-toggle" data-pick-text="Added Small Passive Skills Grant:/gi)||[]).length,1);
  assert.doesNotMatch(html,/Added Passive Skills are Jewel Sockets/i);
  const visible = c.inspectRolls(drop);
  const grants = visible.filter(c.isClusterGrantEnchant);
  assert.equal(grants.length,2);
  assert.ok(grants[0].affix > 0 && grants[0].affix === grants[1].affix);
  const selected = grants[1];
  const picked = c.pickedRolls(drop).filter(c.isClusterGrantEnchant);
  assert.equal(picked.length,2,'both lines in the enchant are selected by default');
  assert.deepEqual(Array.from(c.mapRollsToTradeFilters([...picked].reverse(),combinedIndex,true),r=>({...r})),[{id:enchant.id}]);
  assert.equal(c.mapRollsToTradeFilters([picked[0]],combinedIndex,true).length,0,'a partial pair cannot match a different enchant');
  c.toggleInspectRoll(null,drop,selected.text,selected.kind,selected.rid,'true');
  assert.equal(c.pickedRolls(drop).filter(c.isClusterGrantEnchant).length,0);
  const countIndex = c.buildTradeStatIndex({result:[{id:'enchant',entries:[{id:'enchant.passive_count',text:'Adds # Passive Skills'}]}]});
  const count = c.pickedRolls(drop).find(r=>/^Adds 8 Passive Skills/i.test(r.text));
  assert.ok(count,'the passive count is selected by default');
  assert.deepEqual(Array.from(c.mapRollsToTradeFilters([{...count,wantMin:12}],countIndex,true),r=>({...r})),
    [{id:'enchant.passive_count',min:8,max:8}]);
}
c.paintPriceOverlay = paintCluster;
c.overlayBarHtml = clusterBar;
const socketRoll = (text) => ({text,kind:'enchant',pick:true});
for (const [baseType,text,expected] of [
  ['Large Cluster Jewel','2 Added Passive Skills are Jewel Sockets',0],
  ['Medium Cluster Jewel','1 Added Passive Skill is a Jewel Socket',0],
  ['Small Cluster Jewel','0 Added Passive Skills are Jewel Sockets',0],
  ['Large Cluster Jewel','3 Added Passive Skills are Jewel Sockets',1],
  ['Large Cluster Jewel','1 Added Passive Skill is a Jewel Socket',1],
]) {
  const drop = {name:expected===1 ? 'Voices' : baseType,baseType,rolls:[socketRoll(text)]};
  assert.equal(c.inspectRolls(drop).length,expected);
  assert.equal(c.pickedRolls(drop).length,expected);
}
run('state.activeGame="poe2";');
assert.equal(c.inspectRolls({baseType:'Large Cluster Jewel',rolls:[socketRoll('2 Added Passive Skills are Jewel Sockets')]}).length,1);
run('state.activeGame="poe1";');
const jewel = c.parsePoeItem('Item Class: Jewels\nRarity: Rare\nTest Eye\nCobalt Jewel\n--------\n{ Implicit Modifier — Corrupted }\n5% increased Damage\n--------\nCorrupted');
assert.ok(jewel.mods.some(r=>r.kind==='corrupt'));
const cobaltCopy = 'Item Class: Jewels\nRarity: Magic\nIncinerating Cobalt Jewel\n--------\nItem Level: 84\n--------\nCorrupted Blood cannot be inflicted on you\n--------\n14% increased Critical Strike Chance with Fire Skills\n--------\nPlace into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.\n--------\nCorrupted';
for (const copy of [cobaltCopy, cobaltCopy.replace('inflicted on you', 'inflicted on you (implicit)')]) {
  const cobalt = c.parsePoeItem(copy);
  const rolls = c.normalizeRolls(cobalt.mods, cobalt);
  assert.deepEqual(Array.from(rolls,r=>[r.text,r.kind]), [
    ['Corrupted Blood cannot be inflicted on you','corrupt'],
    ['14% increased Critical Strike Chance with Fire Skills','explicit'],
  ]);
  const stat = {id:'implicit.stat_1658498488',text:rolls[0].text};
  const index = c.buildTradeStatIndex({result:[{id:'implicit',entries:[stat]}]});
  assert.deepEqual(Array.from(c.mapRollsToTradeFilters([rolls[0]],index,true,{className:cobalt.className}),r=>({...r})), [{id:stat.id}]);
  const explicitOnly = c.buildTradeStatIndex({result:[{id:'explicit',entries:[{...stat,id:'explicit.stat_123'}]}]});
  assert.equal(c.mapRollsToTradeFilters([rolls[0]],explicitOnly,true,{className:cobalt.className}).length,0);
}
const cobaltWithoutImplicit = c.parsePoeItem(cobaltCopy.replace('Corrupted Blood cannot be inflicted on you\n--------\n',''));
assert.deepEqual(Array.from(cobaltWithoutImplicit.mods,r=>r.kind), ['explicit']);
const normalWithImplicit = c.parsePoeItem('Item Class: Jewels\nRarity: Normal\nCobalt Jewel\n--------\nCorrupted Blood cannot be inflicted on you\n--------\nCorrupted');
assert.deepEqual(Array.from(normalWithImplicit.mods,r=>r.kind), ['corrupt']);
const doubleCorrupted = c.parsePoeItem(cobaltCopy.replace('inflicted on you\n--------\n','inflicted on you\n5% increased Damage\n--------\n'));
assert.deepEqual(Array.from(doubleCorrupted.mods,r=>r.kind), ['corrupt','corrupt','explicit']);
run('ui.econMode="trending"; ui.econTypes=["Currency","Fragment"]; pickEconCat("SkillGem");');
assert.equal(run('ui.econTypes.join(",")'),'SkillGem');
{
  const previousPlace = run('state.econPlace');
  run('state.activeGame="poe2"; prices.tables.UncutGems=[{name:"Uncut Spirit Gem (Level 14)",divine:1},{name:"Uncut Spirit Gem (Level 15)",divine:2}]; ui.econMode="trend"; ui.econTypes=["Currency","UncutGems"]; pickEconCat("UncutGems");');
  assert.equal(run('ui.econTypes.join(",")'), 'UncutGems');
  assert.equal(c.econRows('UncutGems'), c.econRows('UncutGems'));
  run('ui.uncutGemLevel="14";');
  assert.deepEqual(Array.from(c.econRows('UncutGems'), row => row.name), ['Uncut Spirit Gem (Level 14)']);
  assert.match(c.renderEcon(), /data-gem-filter="uncutGemLevel"/);
  assert.doesNotMatch(c.renderEcon(), /class="econ-list"/, 'gems without price history stay out of Trending');
  c.pickEconAll();
  assert.equal(c.econRows('UncutGems').length, 2, 'All items ignores the hidden level filter');
  run('ui.uncutGemLevel=""; prices.tables.UncutGems=Array.from({length:101}, (_, i) => ({name:"Test listing "+i,divine:i})); syncEconMode("browse"); pickEconCat("UncutGems");');
  assert.match(c.renderEcon(), /data-econ-more/, 'PoE 2 Browse renders the first page');
  run('ui.econLimit=200;');
  assert.doesNotMatch(c.renderEcon(), /data-econ-more/, 'the last page hides Show more');
  run('ui.uncutGemLevel=""; delete prices.tables.UncutGems; state.activeGame="poe1"; pickEconCat("SkillGem");');
  run('state').econPlace = previousPlace;
}
for (const className of ['Stackable Currency','Divination Cards','Map Fragments','Wombgifts','Corpses','Tattoos','Incubators']) {
  assert.equal(c.poe1GeneralPriceItem({className}),true,className);
}
assert.equal(c.poe1GeneralPriceItem({name:'Test Thread'}),true);
assert.equal(c.poe1GeneralPriceItem({className:'Viscera',rarity:'Currency'}),false);
assert.equal(c.poe1GeneralPriceItem({name:'Inscribed Ultimatum',className:'Inscribed Ultimatums',rarity:'Currency'}),false);
const ultimatum = c.parsePoeItem('Item Class: Misc Map Items\nRarity: Currency\nInscribed Ultimatum\n--------\nChallenge: Survive\nArea Level: 83\nRequires Sacrifice: Fracturing Orb x1\nReward: Doubles sacrificed Currency');
assert.equal(c.isClipboardCurrency(ultimatum), false);
run('state.poe1League="Covens";');
const ultimatumSlot = {name:'Inscribed Ultimatum', frameType:5, ultimatum:ultimatum.props.ultimatum};
c.ultimatumFeed = [{challenge:'Survive', sacrifice:'Fracturing Orb', sacrifice_amount:'x1', reward:'Doubles sacrificed Currency', reward_amount:'x2', mean:844, active_listing_count:46},
  {challenge:'Survive', sacrifice:'Fracturing Orb', sacrifice_amount:'x4', reward:'Doubles sacrificed Currency', reward_amount:'x2', mean:2500, active_listing_count:2}];
run('mergePoe1Watch([null,null,ultimatumFeed]);');
assert.equal(c.wealthUnit(ultimatumSlot.name, ultimatumSlot), 4.22);
assert.equal(c.wealthUnit(ultimatumSlot.name), null, 'there is no generic Ultimatum price');
assert.equal(c.wealthUnit(ultimatumSlot.name, {...ultimatumSlot, ultimatum:{...ultimatumSlot.ultimatum,sacrificeAmount:'4'}}), null, 'low confidence variant stays unpriced');
assert.equal(c.wealthUnit(ultimatumSlot.name, {...ultimatumSlot, ultimatum:{...ultimatumSlot.ultimatum,challenge:'Protect the Altar'}}), null, 'challenge must match');
assert.equal(c.econRows('InscribedUltimatum'), c.econRows('InscribedUltimatum'), 'PoE 1 reuses prepared category rows');
assert.equal(c.econRows('InscribedUltimatum').length, 1);
run('ui.econShowLowConfidence=true;');
assert.equal(c.econRows('InscribedUltimatum').length, 2);
run('ui.econShowLowConfidence=false;');
c.ultimatumFeed.push({...c.ultimatumFeed[0], challenge:'Defeat waves of enemies'});
run('mergePoe1Watch([null,null,ultimatumFeed]);');
assert.equal(c.econRows('InscribedUltimatum').length, 2, 'market refresh invalidates prepared rows');
run('delete poe1Prices.tables.InscribedUltimatum;');
{
  c.gemFeed = {lines:[
    {id:111947,name:'Scorching Ray of Immolation',gemLevel:21,gemQuality:23,corrupted:true,listingCount:7,chaosValue:3164,divineValue:14},
    {id:110174,name:'Scorching Ray of Immolation',gemLevel:20,gemQuality:20,listingCount:47,chaosValue:205,divineValue:0.91},
    {id:109971,name:'Scorching Ray of Immolation',gemLevel:1,listingCount:98,chaosValue:100,divineValue:0.44},
    {id:99,name:'Sunder',gemLevel:21,gemQuality:23,corrupted:true,listingCount:1,chaosValue:300000},
  ]};
  c.tattooFeed = {core:{primary:'chaos'},items:[{id:'journey-tattoo',name:'Journey Tattoo of the Mind'}],
    lines:[{id:'journey-tattoo',primaryValue:1304,sparkline:{totalChange:0,data:[null,null,null,null,null,null,0]}}]};
  c.marketFallback = [
    {items:[{id:1,category:'gem',name:'Scorching Ray of Immolation',mean:99,gemLevel:1,gemQuality:0,gemIsCorrupted:false}]},
    {items:[{id:2,category:'currency',name:'Journey Tattoo of the Mind',price:{chaos:1453,source:'divine'},
      divine:{history7D:[{date:'2026-11-16',meanPrice:3.6},{date:'2026-11-18',meanPrice:6.7}]}}]},
    [{challenge:'Survive',sacrifice:'Damnation',sacrifice_amount:'x8',reward:'Doubles sacrificed Divination Cards',reward_amount:'x2',
      mean:222417,low_confidence:false,active_listing_count:1}],
  ];
  run('takePoe1Lines(gemFeed,"SkillGem",true); takePoe1Lines(tattooFeed,"Tattoo",false); mergePoe1Watch(marketFallback);');
  assert.deepEqual(Array.from(c.econRows('SkillGem'),row=>row.amount),[3164,205,100]);
  assert.equal(c.econRows('InscribedUltimatum').length,0);
  const tattoo = c.econRows('Tattoo')[0];
  assert.equal(tattoo.amount,1304,'fallback history cannot replace the primary price');
  assert.match(c.sparkSvg(tattoo.spark.data,tattoo.spark.change), /<path d="M[^"]+L/);
  assert.equal(c.econRows('Currency').length,0,'fallback cannot add a second copy under Currency');
  run('ui.econShowLowConfidence=true;');
  assert.equal(c.econRows('SkillGem').find(row=>row.name==='Sunder').lowConfidence,true);
  assert.equal(c.econRows('InscribedUltimatum')[0].lowConfidence,true);
  run('ui.econShowLowConfidence=false;');
}
// A caller without an explicit click cannot send a trade request.
run('window.chrome={webview:{postMessage(){throw Error("Unexpected trade request")}}};');
const day = 86400000;
const now = Date.now();
const saved = {
  poe1IgnoredWealth: ['Divine Orb', 'Divine Orb', null],
  poe1IncludedLowVolumeCards: ['The Test'],
  poe1StashOn: {Covens:{1:'false',2:'true'}},
  wealthSeries: [
    {league:'Covens',at:now-day,total:5,poe1Scope:'[0,[],[]]'},
    {league:'Covens',at:now-26*day,total:2,poe1Scope:'[10,[],["Divine Orb"]]'},
    {league:'Standard',at:now-day,total:200,poe1Scope:'[0,[],[]]'},
    {league:'Standard',at:now-day,total:12},
  ],
};
c.localStorage.getItem = () => JSON.stringify(saved);
c.upgraded = c.loadState();
c.localStorage.getItem = () => null;
assert.deepEqual(Array.from(c.upgraded.poe1IgnoredWealth), ['Divine Orb']);
assert.deepEqual(Array.from(c.upgraded.poe1IncludedLowVolumeCards), ['The Test']);
assert.equal(c.upgraded.wealthSeries.length,1,'PoE 2 keeps its own history');
assert.equal(c.upgraded.poe1WealthSeries.length,3);
assert.ok(c.upgraded.poe1WealthSeries.every(row=>row.poe1Scope.startsWith('scope:')));
const priorState = run('state');
const priorWealth = run('ui.wealth');
c.priorState = priorState;
c.priorWealth = priorWealth;
run('state=upgraded; state.activeGame="poe1"; state.poe1League="Covens"; ui.wealth=null;');
assert.deepEqual(Array.from(c.wealthSamples(c.wealthDraft()),row=>row.total),[2,5]);
assert.equal(c.poe1StashOn(1),false);
assert.equal(c.poe1StashOn(2),true);
assert.match(c.renderWealth(),/Value over time/,'history is available before reading the stash');
assert.equal(c.poe1WealthPerHour(c.wealthSamples(c.wealthDraft())),null,'different filters do not produce an hourly rate');
run('state.poe1WealthMinChaos=100;');
assert.deepEqual(Array.from(c.wealthSamples(c.wealthDraft()),row=>row.total),[2,5]);
const paintBeforeFailure = c.repaintWealth;
const toastBeforeFailure = c.showToast;
const publishBeforeFailure = c.publishWealthLive;
let painted = false;
let warned = false;
c.repaintWealth = () => { painted = true; };
c.showToast = () => { warned = true; };
c.publishWealthLive = () => {};
const writeBeforeFailure = c.localStorage.setItem;
c.localStorage.setItem = () => { throw Error('quota'); };
c.setWealthSelection(['The Test'],false);
assert.ok(c.ignoredWealth('The Test') && painted && warned,'storage errors do not leave a stale tick box');
c.localStorage.setItem = writeBeforeFailure;
c.repaintWealth = paintBeforeFailure;
c.showToast = toastBeforeFailure;
c.publishWealthLive = publishBeforeFailure;
run('state.activeGame="poe2";');
assert.deepEqual(Array.from(c.wealthSamples({league:"Standard",slots:[]}),row=>row.total),[12]);
run('state=priorState; ui.wealth=priorWealth;');

const magicClaw = c.parsePoeItem('Item Class: Claws\nRarity: Magic\nUnleashed Imperial Claw\n--------\nPhysical Damage: 25-65\nElemental Damage: 10-20 (fire)\nAttacks per Second: 1.60\n--------\nItem Level: 85\n--------\nAdds 10 to 20 Fire Damage (fractured)\n--------\nFractured Item');
const magicDrop = {...magicClaw,id:'magic-claw',rolls:magicClaw.mods};
const fractured = magicClaw.mods.find(roll=>roll.fractured);
assert.ok(fractured,'clipboard recognizes the fracture on a magic claw');
assert.match(c.priceOverlayHtml({id:''},magicDrop), /data-pick-text="Adds 10 to 20 Fire Damage"/i);
magicDrop.pickFractured = false;
assert.match(c.priceOverlayHtml({id:''},magicDrop), /data-pick-text="Adds 10 to 20 Fire Damage"/i);
magicDrop.pickFractured = true;
fractured.pick = true;
const fracturedStats = c.buildTradeStatIndex({result:[{id:'fractured',entries:[{id:'fractured.fire',text:'Adds # to # Fire Damage'}]}]});
assert.equal(c.mapRollsToTradeFilters(c.pickedRolls(magicDrop),fracturedStats,true)[0].id,'fractured.fire');
run('state.activeGame="poe2";');
assert.doesNotMatch(c.priceOverlayHtml({id:''},magicDrop), /data-pick-text="Adds 10 to 20 Fire Damage"/i);
run('state.activeGame="poe1";');

const readHotkeys = run('hotkeys');
run('state.hotkeyLog="F10"; state.hotkeyOpen="Shift+Space"; state.poe1HotkeyPrice="Ctrl+Bogus";');
assert.equal(readHotkeys().price,'Ctrl+D');
const renderBeforeHotkey = c.render;
const pauseBeforeHotkey = c.pauseHotkeys;
c.render = () => {};
c.pauseHotkeys = () => {};
c.onClick({target:{closest: selector=>selector === '[data-hotkey-bind]' ? {dataset:{hotkeyBind:'open'}} : null}});
assert.equal(run('ui.hotkeyCapture'),'open');
run('ui.hotkeyCapture="";');
c.render = renderBeforeHotkey;
c.pauseHotkeys = pauseBeforeHotkey;
assert.ok(c.assignHotkey('open','F10'),'a hidden PoE 2 hotkey should not reserve a PoE 1 key');
assert.equal(readHotkeys().open,'F10');
assert.equal(c.assignHotkey('price','Ctrl+,'),true);
assert.equal(readHotkeys().price,'Ctrl+,');
run('state.activeGame="poe2";');
assert.equal(readHotkeys().open,'Shift+Space');
assert.equal(readHotkeys().log,'F10');
c.render = () => {};
c.pauseHotkeys = () => {};
c.onClick({target:{closest: selector=>selector === '[data-hotkey-bind]' ? {dataset:{hotkeyBind:'open'}} : null}});
assert.equal(run('ui.hotkeyCapture'),'open');
assert.equal(c.assignHotkey('open','F10'),false);
assert.equal(c.assignHotkey('open','Ctrl+;'),true);
assert.equal(readHotkeys().open,'Ctrl+;');
run('ui.hotkeyCapture=""; state.hotkeyOpen="Shift+Space";');
c.render = renderBeforeHotkey;
c.pauseHotkeys = pauseBeforeHotkey;
run('state.activeGame="poe1"; state.hotkeyLog="F8"; delete state.poe1HotkeyOpen; delete state.poe1HotkeyPrice;');

(async () => {
  {
    const beforeImport = run('state');
    const beforeDraft = run('ui.wealth');
    const beforeWrite = c.localStorage.setItem;
    const beforeRead = c.localStorage.getItem;
    const beforePublish = c.publishWealthLive;
    let savedImport = null;
    c.localStorage.setItem = (_, value) => { savedImport = value; };
    c.publishWealthLive = () => {};
    run('state=defaultState(); state.activeGame="poe1"; state.poe1League="Covens"; state.poe1IgnoredWealth=["Existing filter"]; ui.wealth=null;');
    assert.doesNotMatch(c.renderWealth(), /data-wealth-import-cards/);
    run('ui.wealth.poe1Tabs=[{index:1,type:"DivinationCardStash"}]; ui.wealth.stashFilter="1"; ui.wealth.itemFilter="filtered-items";');
    assert.doesNotMatch(c.renderWealth(), /data-wealth-(?:import|browse)-cards/);
    run('ui.poe1SyncSettingsOpen=true;');
    assert.match(c.renderWealth(), /data-wealth-import-cards/);
    assert.match(c.renderWealth(), /data-wealth-browse-cards/);
    assert.equal(c.wealthDraft().slots.length, 0);
    const tradeCards = new Map([['card:a dab of ink',{type:'A Dab of Ink'}]]);
    const rewards = new Map([
      ['a dab of ink',{name:'A Dab of Ink',cardSetSize:9,cardRewards:["The Poet's Pen"]}],
      ['the test',{name:'The Test',cardSetSize:4,cardRewards:['Catalog reward']}],
    ]);
    const ownedCard = {...card,cardRewards:['Stash reward']};
    const catalog = c.wealthCardCatalogEntries(tradeCards, {...c.wealthDraft(),slots:[ownedCard,ownedCard,orb]}, rewards);
    assert.equal(catalog.find(row=>row.name==='The Test').count,4);
    assert.equal(catalog.find(row=>row.name==='A Dab of Ink').count,0);
    assert.match(c.wealthCardCatalogTile(catalog.find(row=>row.name==='A Dab of Ink')), /0\/9 owned[\s\S]*?The Poet's Pen/);
    const ownedCardTile = c.wealthCardCatalogTile(catalog.find(row=>row.name==='The Test'));
    assert.match(ownedCardTile, /50c[\s\S]*?each/);
    assert.match(ownedCardTile, /Stash reward/);
    assert.ok(!catalog.some(row=>row.name==='Divine Orb'));
    assert.equal(c.wealthCardCatalogArt({name:"Hunter’s Resolve"}),'https://web.poecdn.com/image/divination-card/HuntersResolve.png');
    c.setWealthCatalogCard('A Dab of Ink', true);
    assert.ok(c.ignoredWealth('A Dab of Ink',{name:'A Dab of Ink',frameType:6}));
    assert.deepEqual(Array.from(c.filteredWealthCardNames([])), ['A Dab of Ink']);
    assert.match(c.wealthCardCatalogTile(catalog.find(row=>row.name==='A Dab of Ink')), /aria-pressed="true"/);
    c.setWealthCatalogCard('A Dab of Ink', false);
    assert.ok(!c.importedWealthCard('A Dab of Ink'));
    await c.importFilteredWealthCards({size:95,text:async()=> "\ufeff The Test\r\nthe test\r\nFuture Card\nDivine Orb\n"});
    c.localStorage.getItem = () => savedImport;
    c.reloadedCardFilters = c.loadState();
    run('state=reloadedCardFilters;');
    assert.deepEqual(Array.from(c.filteredWealthCardNames([])), ['Divine Orb','Future Card','The Test']);
    const savedWebviewHost = c.window.chrome;
    const savedExportRequest = c.webviewJson;
    const savedExportToast = c.showToast;
    const exportCalls = [];
    const exportNotices = [];
    c.window.chrome = {webview:{}};
    c.webviewJson = async message => {
      exportCalls.push({...message});
      return {path:'C:/Exports/sse-filtered-divination-cards.txt'};
    };
    c.showToast = notice => exportNotices.push(notice);
    await c.exportFilteredWealthCards();
    assert.deepEqual(exportCalls,[{type:'wealth-export-cards',text:'Divine Orb\r\nFuture Card\r\nThe Test\r\n'}]);
    assert.match(exportNotices[0],/Card filters saved to C:\/Exports/);
    c.window.chrome = savedWebviewHost;
    c.webviewJson = savedExportRequest;
    c.showToast = savedExportToast;
    assert.deepEqual(Array.from(run('state.poe1IgnoredWealth')), ['Existing filter']);
    assert.ok(c.ignoredWealth('Future Card',{name:'Future Card',frameType:6}), 'an imported name needs no existing market entry');
    assert.equal(c.wealthValue([card,orb]).total, 1, 'cards acquired after reloading are excluded without excluding currency');
    const cardPoint = {at:Date.now(),league:'Covens',total:1.5,cardValues:[['The Test','1',.5]]};
    run('state').poe1WealthSeries = [cardPoint];
    assert.equal(c.wealthSamples(c.wealthDraft())[0].total,1);
    c.onClick({target:{closest: selector => selector === '[data-wealth-ignore]' ? {
      dataset:{wealthIgnore:'The Test'},getAttribute:()=> 'false',hasAttribute:name=> name === 'data-wealth-card',
    } : null}});
    assert.equal(c.wealthValue([card,orb]).total, 1.5, 'a saved card filter can be removed from the item row');
    const savedBeforeInvalid = savedImport;
    await c.importFilteredWealthCards({size:20,text:async()=> '{"logs":[]}'});
    assert.equal(savedImport,savedBeforeInvalid, 'a backup file cannot be imported as a card list');
    run('state.activeGame="poe2";');
    assert.doesNotMatch(c.renderWealth(), /data-wealth-(?:browse|import)-cards/);
    run('ui.poe1SyncSettingsOpen=false;');
    assert.ok(!c.ignoredWealth(card.name,card), 'card lists apply only to PoE 1');
    c.localStorage.getItem = beforeRead;
    c.localStorage.setItem = beforeWrite;
    c.publishWealthLive = beforePublish;
    c.stateBeforeCardImport = beforeImport;
    c.draftBeforeCardImport = beforeDraft;
    run('state=stateBeforeCardImport; ui.wealth=draftBeforeCardImport;');
  }
  c.ensureTradeStats = async () => new Map();
  const queryFor = async (item) => JSON.parse(new URL(await c.tradeSiteUrl(item)).searchParams.get('q')).query;
  const rarityStat = {id:'explicit.stat_3917489142',text:'+#% to Item Rarity'};
  const slainRarityStat = {id:'fractured.stat_2161689853',text:'+#% to Item Rarity from Slain Rare or Unique Enemies'};
  const rarityStats = c.buildTradeStatIndex({result:[
    {id:'explicit',entries:[rarityStat]},
    {id:'fractured',entries:[slainRarityStat]},
    {id:'pseudo',entries:[{id:'pseudo.pseudo_increased_rarity',text:'#% increased Rarity of Items found'}]},
  ]});
  c.ensureTradeStats = async () => rarityStats;
  const rarityItem = c.parsePoeItem([
    'Item Class: Boots', 'Rarity: Rare', 'Test Boots', 'Eelskin Boots', '--------',
    '{ Prefix Modifier "Lucky" (Tier: 1) }', '+24(20-24)% to Item Rarity',
    '{ Fractured Suffix Modifier "of the Hunt" }', '+60% to Item Rarity from Slain Rare or Unique Enemies',
    '{ Suffix Modifier "of Wealth" (Tier: 1) }', '+26(25-30)% to Item Rarity',
  ].join('\n'));
  const rarityRolls = Array.from(rarityItem.mods, roll => ({...roll,pick:true}));
  const rarityQuery = async rolls => (await queryFor({...rarityItem,rolls})).stats[0].filters;
  assert.deepEqual(await rarityQuery(rarityRolls),[
    {id:slainRarityStat.id,disabled:false,value:{min:60}},
    {id:'pseudo.pseudo_increased_rarity',disabled:false,value:{min:50}},
  ]);
  assert.deepEqual(await rarityQuery(rarityRolls.map(roll => ({...roll,pick:!roll.text.startsWith('+26')}))),[
    {id:rarityStat.id,disabled:false,value:{min:24}},
    {id:slainRarityStat.id,disabled:false,value:{min:60}},
  ]);
  const editedRarityRolls = rarityRolls.map(roll => roll.text.startsWith('+24') ? {...roll,wantMin:21} : roll);
  assert.equal((await rarityQuery(editedRarityRolls)).find(row=>row.id==='pseudo.pseudo_increased_rarity').value.min,47);
  run('state.activeGame="poe2";');
  assert.deepEqual(Array.from(c.mapRollsToTradeFilters(rarityRolls.filter(roll=>!roll.fractured),rarityStats,true), row=>({...row})),[
    {id:rarityStat.id,min:24},
  ]);
  run('state.activeGame="poe1";');
  c.ensureTradeStats = async () => new Map();
  const flask = c.parsePoeItem('Item Class: Utility Flasks\nRarity: Magic\nGranite Flask\n--------\nItem Level: 84');
  assert.match(c.overlayPropsHtml({id:''},flask), /Item level[\s\S]*?value="84"/);
  assert.equal((await queryFor(flask)).filters.misc_filters?.filters.ilvl,undefined);
  flask.pickIlvl = true;
  assert.equal((await queryFor(flask)).filters.misc_filters.filters.ilvl.min,84);
  c.setDropIlvlMin(null,flask,'85',true);
  assert.equal((await queryFor(flask)).filters.misc_filters.filters.ilvl.min,85);
  const eclipseStaff = c.parsePoeItem('Item Class: Staves\nRarity: Magic\nEclipse Staff\n--------\nItem Level: 85');
  const paganWand = c.parsePoeItem('Item Class: Wands\nRarity: Normal\nPagan Wand\n--------\nItem Level: 86');
  const cabalistRegalia = c.parsePoeItem('Item Class: Body Armours\nRarity: Rare\nTest Armour\nCabalist Regalia\n--------\nItem Level: 100');
  for (const [item,level] of [[eclipseStaff,85],[paganWand,86],[cabalistRegalia,100]]) {
    assert.match(c.overlayPropsHtml({id:''},item),new RegExp(`Item level[\\s\\S]*?value="${level}"`));
    assert.equal((await queryFor(item)).filters.misc_filters?.filters.ilvl,undefined);
    assert.equal((await queryFor({...item,pickIlvl:true})).filters.misc_filters.filters.ilvl.min,level);
  }
  c.setDropIlvlMin(null,eclipseStaff,'84',true);
  assert.equal((await queryFor(eclipseStaff)).filters.misc_filters.filters.ilvl.min,84);
  assert.equal(c.ilvlFilterState({rarity:'Rare',className:'Jewels',baseType:'Crimson Jewel',props:{ilvl:85}}),null);
  run('state.activeGame="poe2";');
  assert.equal(c.ilvlFilterState(flask).min,82);
  assert.equal(c.ilvlFilterState(eclipseStaff).min,81);
  assert.equal(c.ilvlFilterState(paganWand).value,81);
  assert.equal(c.ilvlFilterState(cabalistRegalia).value,82);
  run('state.activeGame="poe1";');
  const hubris = c.parsePoeItem([
    'Item Class: Jewels', 'Rarity: Unique', 'Elegant Hubris', 'Timeless Jewel', '--------',
    '{ Unique Modifier }', 'Commissioned 123080(2000-160000) coins to commemorate Victario',
    'Passives in radius are Conquered by the Eternal Empire', 'Historic',
  ].join('\n'));
  const hubrisDrop = {...hubris,id:'elegant-hubris',rolls:hubris.mods};
  const hubrisSeed = hubrisDrop.rolls.find(row=>row.text.includes('Victario'));
  const hubrisId = 'explicit.pseudo_timeless_jewel_victario';
  const hubrisFilter = {id:hubrisId,min:123080,max:123080};
  const hubrisCatalog = c.buildTradeStatIndex({result:[{id:'explicit',entries:[
    {id:hubrisId,text:'Commissioned # coins to commemorate Victario'},
  ]}]});
  const previousHubris = {inspect:run('ui.inspect'),webview:c.window.chrome,paint:c.paintPriceOverlay,
    live:c.paintLivePrices,trade:c.tradeFetch,stats:c.ensureTradeStats};
  c.paintPriceOverlay = () => {};
  c.paintLivePrices = () => {};
  c.ensureTradeStats = async () => hubrisCatalog;
  run('ui').inspect = {dropId:hubrisDrop.id,drop:hubrisDrop};
  c.handleOverlayClick({pickDrop:hubrisDrop.id,pickText:hubrisSeed.text,pickKind:hubrisSeed.kind,pickRid:hubrisSeed.rid,current:'false'});
  assert.equal(hubrisDrop.rolls.filter(row=>row.pick).length,3,'the overlay selects the whole displayed group');
  assert.match(c.priceOverlayHtml({id:''},hubrisDrop), /Passives in radius are Conquered by the Eternal Empire/);
  assert.deepEqual((await queryFor(hubrisDrop)).stats[0].filters,[{id:hubrisId,disabled:false,value:{min:123080,max:123080}}]);
  let hubrisRequest;
  c.window.chrome = {webview:{}};
  c.tradeFetch = async (...args) => { hubrisRequest = args[4]; return {amount:1,currency:'chaos',listings:2}; };
  await c.quoteRolledDrop(null,{...hubrisDrop,manualQuoteRequested:true});
  assert.deepEqual(Array.from(hubrisRequest?.filters || [],row=>({...row})),[hubrisFilter,{id:'misc.mutated:false'}]);
  const vanity = c.parsePoeItem([
    'Item Class: Jewels', 'Rarity: Unique', 'Glorious Vanity', 'Timeless Jewel', '--------',
    '{ Unique Modifier }', 'Bathed in the blood of 1483(100-8000) sacrificed in the name of Mazcotl(...)',
    'Passives in radius are Conquered by the Vaal', 'Historic',
  ].join('\n'));
  const ahuana = {id:'explicit.pseudo_timeless_jewel_ahuana',text:'Bathed in the blood of # sacrificed in the name of Ahuana'};
  const xibaqua = {id:'explicit.pseudo_timeless_jewel_xibaqua',text:ahuana.text.replace('Ahuana','Xibaqua')};
  const vanityCatalog = c.buildTradeStatIndex({result:[{id:'explicit',entries:[xibaqua,ahuana]}]});
  c.ensureTradeStats = async () => vanityCatalog;
  const vanityDrop = {...vanity,id:'glorious-vanity',rolls:vanity.mods.map(row=>({...row,pick:true}))};
  const vanityFilter = {id:ahuana.id,min:1483,max:1483};
  assert.deepEqual((await queryFor(vanityDrop)).stats[0].filters,[{id:ahuana.id,disabled:false,value:{min:1483,max:1483}}]);
  await c.quoteRolledDrop(null,{...vanityDrop,manualQuoteRequested:true});
  assert.ok(hubrisRequest.filters.some(row=>row.id===vanityFilter.id && row.min===1483 && row.max===1483));
  const mazcotl = {id:'explicit.pseudo_timeless_jewel_mazcotl',text:ahuana.text.replace('Ahuana','Mazcotl')};
  const updatedCatalog = c.buildTradeStatIndex({result:[{id:'explicit',entries:[ahuana,mazcotl]}]});
  assert.equal(c.findTradeStat(updatedCatalog,vanity.mods[0].text,'explicit').id,mazcotl.id);
  run('state.activeGame="poe2";');
  assert.equal(c.pickedRolls(hubrisDrop).length,3);
  assert.equal(c.findTradeStat(vanityCatalog,vanity.mods[0].text,'explicit'),null);
  run('state.activeGame="poe1";');
  run('ui').inspect = previousHubris.inspect;
  c.window.chrome = previousHubris.webview;
  c.paintPriceOverlay = previousHubris.paint;
  c.paintLivePrices = previousHubris.live;
  c.tradeFetch = previousHubris.trade;
  c.ensureTradeStats = previousHubris.stats;
  const glovesBase = {id:'shagreen-base',name:'Test Gloves',baseType:'Shagreen Gloves',className:'Gloves',rarity:'Rare'};
  const previousBaseInspect = run('ui.inspect');
  const previousBasePaint = c.paintPriceOverlay;
  run('ui').inspect = {dropId:glovesBase.id,drop:glovesBase};
  c.paintPriceOverlay = () => {};
  const baseBanner = () => c.overlayBaseHtml({id:''},glovesBase,false,true);
  assert.match(c.priceOverlayHtml({id:''},glovesBase), /data-pick-base="any"[^>]*><span[^>]*>Shagreen Gloves<\/span><span class="price-overlay-swap-icon"/);
  assert.equal((await queryFor(glovesBase)).type,'Shagreen Gloves');
  c.handleOverlayClick({pickBase:'any',pickDrop:glovesBase.id});
  assert.match(baseBanner(), /data-pick-base="exact"[^>]*><span[^>]*>Any Gloves<\/span><span class="price-overlay-swap-icon"/);
  const anyGloves = await queryFor(glovesBase);
  assert.equal(anyGloves.type,undefined);
  assert.equal(anyGloves.filters.type_filters.filters.category.option,'armour.gloves');
  c.handleOverlayClick({pickBase:'exact',pickDrop:glovesBase.id});
  assert.equal((await queryFor(glovesBase)).type,'Shagreen Gloves');
  run('state.activeGame="poe2";');
  assert.match(baseBanner(), /data-pick-base="any"/);
  assert.doesNotMatch(baseBanner(), /price-overlay-swap/);
  run('state.activeGame="poe1";');
  run('ui').inspect = previousBaseInspect;
  c.paintPriceOverlay = previousBasePaint;
  const auditIndex = c.buildTradeStatIndex({result:[
    {id:'explicit',entries:[
      {id:'explicit.stat_3023957681',text:'#% chance to gain Onslaught for 4 seconds on Kill'},
      {id:'explicit.stat_2453026567',text:'#% chance to gain Onslaught for 10 seconds on Kill'},
      {id:'explicit.stat_3948776386',text:'#% increased Damage per 15 Strength'},
      {id:'explicit.audit_aggressive',text:'Minions are Aggressive'},
      {id:'explicit.audit_mana_reservation',text:'#% increased Mana Reservation Efficiency of Skills'},
      {id:'explicit.audit_lifetap',text:'Supported by Level 1 Lifetap'},
    ]},
    {id:'implicit',entries:[
      {id:'implicit.audit_mana_cost',text:'#% increased Mana Cost Efficiency'},
      {id:'implicit.audit_mana_reservation',text:'#% increased Mana Reservation Efficiency of Skills'},
    ]},
    {id:'imbued',entries:[
      {id:'imbued.pseudo_built_in_support|3918067187',text:'Supported by Level 1 Lifetap'},
      {id:'imbued.pseudo_built_in_support|48249346',text:'Supported by Level 1 More Duration'},
      {id:'imbued.pseudo_built_in_support|4224789409',text:'Supported by Level 1 Less Duration'},
    ]},
  ]});
  c.ensureTradeStats = async () => auditIndex;
  const onslaught = '10% chance to gain Onslaught for 10 seconds on Kill';
  assert.equal(c.findTradeStat(auditIndex,onslaught,'explicit').id,'explicit.stat_2453026567');
  assert.equal(c.findTradeStat(auditIndex,onslaught.replace('10 seconds','6 seconds'),'explicit'),null);
  const numeric = (await queryFor({name:'Test Ring',baseType:'Coral Ring',className:'Rings',rarity:'Rare',
    rolls:[{text:onslaught,pick:true},{text:'15% increased Damage per 15 Strength',pick:true}]})).stats[0].filters;
  assert.deepEqual(numeric.map(row=>[row.id,row.value.min]),[['explicit.stat_2453026567',10],['explicit.stat_3948776386',15]]);
  const aggressive = c.parsePoeItem('Item Class: Wands\nRarity: Rare\nTest Wand\nConvoking Wand\n--------\n{ Prefix Modifier "Aggressive" }\nMinions are Aggressive');
  assert.deepEqual(Array.from(aggressive.mods,roll=>roll.text),['Minions are Aggressive']);
  const explicit = await queryFor({...aggressive,rolls:aggressive.mods.map(row=>({...row,pick:true}))});
  assert.deepEqual(explicit.stats[0].filters,[{id:'explicit.audit_aggressive',disabled:false}]);
  const imbued = c.parsePoeItem('Item Class: Skill Gems\nRarity: Gem\nFireball\n--------\nLevel: 20\nQuality: +20%\n--------\nSupported by Level 1 Lifetap\n--------\nCorrupted');
  const gemQuery = await queryFor({...imbued,rolls:imbued.mods});
  assert.deepEqual(gemQuery.stats[0].filters,[{id:'imbued.pseudo_built_in_support|3918067187',disabled:false}]);
  const lessDuration = await queryFor({...imbued,rolls:[{text:'Supported by Level 1 Less Duration',pick:true}]});
  assert.deepEqual(lessDuration.stats[0].filters,[{id:'imbued.pseudo_built_in_support|4224789409',disabled:false}]);
  assert.equal(gemQuery.filters.misc_filters.filters.gem_level.min,20);
  assert.equal(gemQuery.filters.misc_filters.filters.corrupted.option,'true');
  const kineticClipboard = `Item Class: Skill Gems
Rarity: Gem
Kinetic Blast
--------
Attack, Projectile, AoE
Level: 20 (Max)
Cost: 9 Mana
Attack Speed: 115% of base
Attack Damage: 155% of base
Effectiveness of Added Damage: 155%
Quality: +20% (augmented)
--------
Requirements:
Level: 70
Int: 155
--------
Fires a projectile from a Wand that causes a series of area explosions in a secondary radius around its point of impact, each damaging enemies.
--------
Kinetic Blast creates 4 additional explosions
150% Arcane Might
(Arcane Might causes Increases and Reductions to Spell Damage to also apply to Attack Damage at that percentage of their value)
40% less Area Damage
Base explosion radius is 1.4 metres
Base secondary radius is 2 metres

Additional Effects From Quality:
Kinetic Blast creates 1(0-1) additional explosion
--------
Supported by Level 1 \u200BItem Rarity
--------
Place into an item socket to gain this skill. Right click to remove from a socket.
--------
Corrupted
--------
Imbued`;
  const kineticBlast = c.parsePoeItem(kineticClipboard);
  assert.deepEqual(Array.from(kineticBlast.mods,row=>row.text),['Supported by Level 1 Item Rarity']);
  const kineticDrop = {...kineticBlast,id:'kinetic-blast',rolls:kineticBlast.mods};
  assert.equal(c.overlayBaseHtml({id:''},kineticDrop,false),'');
  assert.doesNotMatch(c.priceOverlayHtml({id:''},kineticDrop), /data-pick-base|price-overlay-swap-icon/);
  const itemRarityId = 'imbued.pseudo_built_in_support|1787283513';
  const previousGem = {inspect:run('ui.inspect'),webview:c.window.chrome,paint:c.paintPriceOverlay,
    live:c.paintLivePrices,trade:c.tradeFetch,stats:c.ensureTradeStats};
  c.ensureTradeStats = async () => { throw new Error('Trade catalog unavailable'); };
  const kineticQuery = await queryFor(kineticDrop);
  assert.equal(kineticQuery.type,'Kinetic Blast');
  assert.equal((await queryFor({...kineticDrop,pickExactBase:false})).type,'Kinetic Blast');
  assert.deepEqual(kineticQuery.stats[0].filters,[{id:itemRarityId,disabled:false}]);
  assert.deepEqual(kineticQuery.filters.misc_filters.filters,
    {gem_level:{min:20},quality:{min:20},corrupted:{option:'true'}});
  assert.deepEqual((await queryFor({...kineticDrop,rolls:kineticDrop.rolls.map(roll=>({...roll,pick:false}))})).stats[0].filters,[]);
  let gemRequest;
  c.window.chrome = {webview:{}};
  c.paintPriceOverlay = () => {};
  c.paintLivePrices = () => {};
  c.tradeFetch = async (...args) => { gemRequest = args[4]; return {amount:1,currency:'chaos',listings:2}; };
  c.hideItemTip = () => {};
  c.ingestClipboardItem(kineticClipboard,'price');
  delete c.hideItemTip;
  const {drop:openedGem} = c.inspectTarget();
  c.handleOverlayClick({quoteDrop:openedGem.id,quoteLog:''});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(Array.from(gemRequest?.filters || [],row=>({...row})),[{id:itemRarityId}]);
  assert.equal(gemRequest.ilvlMin,20);
  assert.equal(gemRequest.qualityMin,20);
  assert.equal(gemRequest.corrupted,true);
  assert.equal(gemRequest.exactBase,true);
  run('ui').inspect = previousGem.inspect;
  c.window.chrome = previousGem.webview;
  c.paintPriceOverlay = previousGem.paint;
  c.paintLivePrices = previousGem.live;
  c.tradeFetch = previousGem.trade;
  c.ensureTradeStats = previousGem.stats;
  const hiddenSpaceLifetap = await queryFor({...imbued,rolls:[{text:'Supported by Level 1 \u200BLifetap',pick:true}]});
  assert.deepEqual(hiddenSpaceLifetap.stats[0].filters,gemQuery.stats[0].filters);
  run('state.activeGame="poe2";');
  assert.equal(c.parsePoeItem(kineticClipboard).mods.length,0);
  assert.match(c.overlayBaseHtml({id:''},kineticDrop,false), /data-pick-base="any"/);
  run('state.activeGame="poe1";');
  const helmet = c.parsePoeItem(`Item Class: Helmets
Rarity: Rare
Test Helm
Haunted Bascinet
--------
{ Greater Searing Exarch Implicit Modifier }
30% increased Mana Cost Efficiency
{ Eater of Worlds Implicit Modifier (Grand) }
9% increased Mana Reservation Efficiency of Skills
--------
{ Prefix Modifier "of Vitality" }
+141 to maximum Life
Searing Exarch Item
Eater of Worlds Item`);
  assert.deepEqual(Array.from(helmet.props.eldritchSources),['exarch','eater']);
  assert.deepEqual(Array.from(helmet.mods,roll=>[roll.kind,roll.eldritch,roll.eldritchRank]),[
    ['implicit','exarch','greater'],['implicit','eater','grand'],['explicit',undefined,undefined],
  ]);
  const helmetDrop = {...helmet,rolls:helmet.mods,id:'eldritch-helmet'};
  const helmetFlags = c.overlayFlagsHtml({id:''},helmetDrop);
  assert.doesNotMatch(helmetFlags, /Searing Exarch|Eater of Worlds/);
  const helmetHtml = c.priceOverlayHtml({id:''},helmetDrop);
  assert.match(helmetHtml, /data-pick-text="30% increased Mana Cost Efficiency"[^]*?<span class="price-overlay-pill is-implicit is-exarch">Greater Searing</i);
  assert.match(helmetHtml, /data-pick-text="9% increased Mana Reservation Efficiency of Skills"[^]*?<span class="price-overlay-pill is-implicit is-eater">Grand Eater</i);
  const helmetTradeQuery = await queryFor(helmetDrop);
  assert.equal(helmetTradeQuery.stats[0].filters.length,0);
  assert.doesNotMatch(JSON.stringify(helmetTradeQuery.filters), /searing_item|tangled_item/);
  const selectedHelmet = {...helmetDrop,rolls:helmet.mods.map(roll=>({...roll,pick:roll.eldritch === 'eater'}))};
  const selectedHelmetQuery = await queryFor(selectedHelmet);
  assert.deepEqual(selectedHelmetQuery.stats[0].filters,
    [{id:'implicit.audit_mana_reservation',disabled:false,value:{min:9}}]);
  assert.doesNotMatch(JSON.stringify(selectedHelmetQuery.filters), /searing_item|tangled_item/);
  const previousHelmet = {inspect:run('ui.inspect'),webview:c.window.chrome,paint:c.paintPriceOverlay,
    live:c.paintLivePrices,trade:c.tradeFetch};
  let helmetRequest;
  c.window.chrome = {webview:{}};
  c.paintPriceOverlay = () => {};
  c.paintLivePrices = () => {};
  c.tradeFetch = async (...args) => { helmetRequest = args[4]; return {amount:1,currency:'chaos',listings:2}; };
  run('ui').inspect = {dropId:selectedHelmet.id,drop:selectedHelmet};
  await c.quoteRolledDrop(null,{...selectedHelmet,manualQuoteRequested:true});
  assert.deepEqual(Array.from(helmetRequest?.filters || [],row=>[row.id,row.min]),[['implicit.audit_mana_reservation',9]]);
  run('ui').inspect = previousHelmet.inspect;
  c.window.chrome = previousHelmet.webview;
  c.paintPriceOverlay = previousHelmet.paint;
  c.paintLivePrices = previousHelmet.live;
  c.tradeFetch = previousHelmet.trade;
  const gloves = c.parsePoeItem(`Item Class: Gloves
Rarity: Rare
Test Gloves
Slink Gloves
--------
Item Level: 85
--------
25% of Physical Damage Converted to Cold Damage (implicit)
Gain 1 Rage on Attack Hit (implicit)
--------
+40 to maximum Life
--------
Searing Exarch Item
Eater of Worlds Item`);
  assert.deepEqual(Array.from(gloves.mods,roll=>[roll.eldritch,roll.eldritchRank]),[
    ['eater',undefined],['exarch',undefined],[undefined,undefined],
  ]);
  const gloveDrop = {...gloves,rolls:gloves.mods,id:'eldritch-gloves'};
  const gloveHtml = c.priceOverlayHtml({id:''},gloveDrop);
  assert.match(gloveHtml, /data-pick-text="25% of Physical Damage Converted to Cold Damage"[^]*?<span class="price-overlay-pill is-implicit is-eater">Eater</i);
  assert.match(gloveHtml, /data-pick-text="Gain 1 Rage on Attack Hit"[^]*?<span class="price-overlay-pill is-implicit is-exarch">Searing</i);
  assert.doesNotMatch(JSON.stringify(await queryFor(gloveDrop)), /pseudo_(tangled|searing)_implicit_tier/);
  run('state.activeGame="poe2";');
  assert.doesNotMatch(c.priceOverlayHtml({id:''},gloveDrop), /price-overlay-pill is-implicit is-(exarch|eater)/);
  run('state.activeGame="poe1";');
  const tradeChart = c.parsePoeItem('Item Class: Charts\nRarity: Rare\nDread Chart\nChart (Abyssal Plain)\n--------\nItem Level: 83');
  run('poe1TradeCatalogTask=Promise.resolve(new Map([["chart:chart (abyssal plain)",{type:"AbyssalPlain",disc:"chart"}]]));');
  assert.deepEqual((await queryFor(tradeChart)).type,{option:'AbyssalPlain',discriminator:'chart'});
  run('poe1TradeCatalogTask=null;');
  await assert.rejects(() => queryFor({...aggressive,rolls:[{text:'40% increased Jellyfish Count',pick:true}]}),
    /Trade filter unavailable for 40% increased Jellyfish Count/);
  c.ensureTradeStats = async () => new Map();
  await assert.rejects(() => queryFor({...imbued,rolls:imbued.mods}),/Trade filters could not load/);
  for (const [name, expected] of [["Kaom's Heart", "false"], ["Foulborn Kaom's Heart", "true"]]) {
    const query = await queryFor({name, rarity:'Unique', baseType:'Glorious Plate', className:'Body Armours'});
    assert.equal(query.filters.misc_filters.filters.mutated.option,expected);
    assert.equal(query.name,"Kaom's Heart");
  }
  const ring = c.parsePoeItem(`Item Class: Rings
Rarity: Unique
Circle of Guilt
Synthesised Iron Ring
--------
Item Level: 83
--------
9% increased Evasion Rating (implicit)
--------
4% additional Physical Damage Reduction while affected by Herald of Purity
Sentinels of Purity deal 83% increased Damage
--------
Synthesised Item`);
  assert.equal(ring.baseType,'Synthesised Iron Ring');
  const ringStats = [
    {id:'explicit.stat_3163114700',text:'#% additional Physical Damage Reduction while affected by Herald of Purity'},
    {id:'explicit.stat_650630047',text:'Sentinels of Purity deal #% increased Damage'},
  ];
  c.ensureTradeStats = async () => c.buildTradeStatIndex({result:[{id:'explicit',entries:ringStats}]});
  const ringQuery = await queryFor({...ring,rolls:ring.mods.map(roll=>({...roll,pick:roll.kind==='explicit'}))});
  assert.equal(ringQuery.name,'Circle of Guilt');
  assert.equal(ringQuery.type,'Iron Ring');
  assert.deepEqual(ringQuery.stats[0].filters.map(row=>[row.id,row.value.min]),[[ringStats[0].id,4],[ringStats[1].id,83]]);
  assert.equal((await queryFor({...ring,name:'Circle of Fear',baseType:'Synthesised Sapphire Ring'})).type,'Sapphire Ring');
  const splitClipboard = `Item Class: Jewels
Rarity: Unique
Split Personality
Crimson Jewel
--------
Limited to: 2
--------
This Jewel's Socket has 25% increased effect per Allocated Passive Skill between
it and your Class' starting location
+40 to Accuracy Rating
+40 to Armour
--------
Twice Corrupted`;
  const split = c.parsePoeItem(splitClipboard);
  assert.deepEqual(Array.from(split.mods.filter(row=>row.pick),row=>row.text),['+40 to Accuracy Rating','+40 to Armour']);
  const splitIndex = c.buildTradeStatIndex({result:[{id:'explicit',entries:[
    {id:'explicit.stat_691932474',text:'+# to Accuracy Rating (Local)'},
    {id:'explicit.stat_3484657501',text:'+# to Armour (Local)'},
    {id:'explicit.stat_803737631',text:'+# to Accuracy Rating'},
    {id:'explicit.stat_809229260',text:'+# to Armour'},
  ]}]});
  c.ensureTradeStats = async () => splitIndex;
  const splitQuery = await queryFor({...split,rolls:split.mods});
  assert.equal(splitQuery.name,'Split Personality');
  assert.equal(splitQuery.filters.misc_filters.filters.corrupted.option,'true');
  const splitFilters = [['explicit.stat_803737631',40],['explicit.stat_809229260',40]];
  assert.deepEqual(splitQuery.stats[0].filters.map(row=>[row.id,row.value.min]),splitFilters);
  const priorSplitChrome = c.window.chrome;
  c.window.chrome = {webview:{postMessage(){}}};
  const priorSplitInspect = c.inspectTarget;
  const priorSplitPaint = c.paintPriceOverlay;
  const priorSplitLivePrices = c.paintLivePrices;
  const priorSplitRequest = c.tradeFetch;
  const splitDrop = {...split,rolls:split.mods,id:'split-personality-test'};
  c.inspectTarget = () => ({drop:splitDrop});
  c.paintPriceOverlay = () => {};
  c.paintLivePrices = () => {};
  let splitAutoFilters;
  c.tradeFetch = async (_name, _league, _force, _rawPrice, extra) => {
    splitAutoFilters = Array.from(extra.filters.filter(row=>row.id.startsWith('explicit.')),row=>[row.id,row.min]);
    return {listings:0};
  };
  await c.quoteRolledDrop({id:''},splitDrop,false,true);
  c.inspectTarget = priorSplitInspect;
  c.paintPriceOverlay = priorSplitPaint;
  c.paintLivePrices = priorSplitLivePrices;
  c.tradeFetch = priorSplitRequest;
  c.window.chrome = priorSplitChrome;
  assert.deepEqual(splitAutoFilters,splitFilters);
  const withoutArmour = await queryFor({...split,rolls:split.mods.map(row=>
    row.text === '+40 to Armour' ? {...row,pick:false,pickedOff:true} : row)});
  assert.deepEqual(withoutArmour.stats[0].filters.map(row=>[row.id,row.value.min]),[splitFilters[0]]);
  run('state.activeGame="poe2";');
  assert.ok(c.parsePoeItem(splitClipboard).mods.every(row=>!row.pick));
  run('state.activeGame="poe1";');
  const unidJewel = c.parsePoeItem(`Item Class: Jewels
Rarity: Unique
Crimson Jewel
--------
Unidentified
--------
Corrupted`);
  const oldJewelTables = run('poe1Prices.tables');
  c.unidJewelTables = {
    UniqueJewel: [
      {name:'Split Personality',baseType:'Crimson Jewel'},
      {name:'Split Personality',baseType:'Crimson Jewel',variant:'Armour / Accuracy'},
      {name:'Forbidden Flame',baseType:'Crimson Jewel'},
      {name:'Forbidden Flesh',baseType:'Cobalt Jewel'},
    ],
    ForbiddenJewel: Array.from({length:165},(_,i)=>({name:'Ascendancy Passive '+i,baseType:'Crimson Jewel'})),
  };
  run('poe1Prices.tables=unidJewelTables;');
  assert.equal(unidJewel.unidentified,true);
  assert.deepEqual(Array.from(c.uniqueVariantsForBase(unidJewel.baseType,unidJewel.className),row=>row.name),
    ['Forbidden Flame','Split Personality']);
  assert.match(c.overlayUniquePickHtml({id:''},unidJewel),/is-poe1-jewel-picker/);
  assert.doesNotMatch(c.overlayUniquePickHtml({id:''},unidJewel),/Ascendancy Passive|Forbidden Flesh/);
  const selectedUnid = await queryFor({...unidJewel,name:'Split Personality',uniquePicked:true});
  assert.equal(selectedUnid.name,'Split Personality');
  assert.equal(selectedUnid.type,'Crimson Jewel');
  assert.equal(selectedUnid.filters.misc_filters.filters.identified.option,'false');
  assert.deepEqual(selectedUnid.stats[0].filters,[]);
  c.oldJewelTables = oldJewelTables;
  run('poe1Prices.tables=oldJewelTables;');
  c.ensureTradeStats = async () => new Map();

  const originalCardMarket = run('poe1Prices.tables.DivinationCard');
  const originalCardVolumes = run('poe1Prices.cardChaosPerHour');
  c.cardMarket = [
    {name:'Unsupported Card',amount:2000000,divine:10000,unit:'chaos',listings:0,type:'DivinationCard',kind:'exchange'},
    {name:'Unknown Volume Card',amount:2000000,divine:10000,unit:'chaos',listings:0,type:'DivinationCard',kind:'exchange'},
    {name:'Supported Card',amount:50,divine:.25,unit:'chaos',listings:0,type:'DivinationCard',kind:'exchange'},
    {name:'Expensive Traded Card',amount:400000,divine:2000,unit:'chaos',listings:0,type:'DivinationCard',kind:'exchange'},
  ];
  run('poe1Prices.league=econLeagueName(); poe1Prices.tables.DivinationCard=cardMarket; poe1Prices.wealthIndex=null; poe1Prices.cardChaosPerHour=new Map([["unsupported card",0],["supported card",25],["expensive traded card",20000]]);');
  const cardOverlay = name => c.currencyOverlayHtml({name,rarity:'Divination Card',className:'Divination Cards',qty:1});
  for (const name of ['Unsupported Card','Unknown Volume Card']) {
    assert.match(cardOverlay(name),/No reliable market price/);
    assert.doesNotMatch(cardOverlay(name),/currency-rate-worth/);
  }
  assert.match(cardOverlay('Supported Card'),/50 chaos/);
  assert.doesNotMatch(c.currencyOverlayHtml({id:'unknown-card',name:'Unsupported Card',rarity:'Divination Card'}),/data-currency-unit/);
  const previousBeastMarket = run('poe1Prices.tables.Beast');
  const previousBeastNames = run('poe1Prices.beastNames');
  const previousInspect = run('ui.inspect');
  const previousCurrencyPaint = c.paintPriceOverlay;
  const beast = {id:'craicic-croaker',name:'Craicic Croaker',beast:true,qty:1,stackMax:2};
  run('poe1Prices.tables.Beast=[{name:"Craicic Croaker",amount:1.2,unit:"divine"}]; poe1Prices.beastNames=null;');
  run('ui').inspect = {dropId:beast.id,drop:beast};
  let beastOverlay = c.priceOverlayHtml({id:''},beast);
  assert.match(beastOverlay,/You have.*currency-rate-arrow.*1\.2 divine.*Stack.*2\.4 divine/s);
  assert.match(beastOverlay,/currency-rate-arrow[^<]*<\/span><button[^>]*data-currency-unit="chaos"[^>]*>(?:<img[^>]*>)?1\.2 divine<span class="price-overlay-swap-icon" aria-hidden="true">⇄<\/span><\/button>/);
  assert.doesNotMatch(beastOverlay,/currency-summary-footer/);
  assert.doesNotMatch(beastOverlay,/240 chaos/);
  c.paintPriceOverlay = () => { beastOverlay = c.priceOverlayHtml({id:''},beast); };
  c.handleOverlayClick({currencyUnit:'chaos',pickDrop:beast.id});
  assert.match(beastOverlay,/You have.*240 chaos.*Stack.*480 chaos/s);
  assert.match(beastOverlay,/data-currency-unit="divine"[^>]*>(?:<img[^>]*>)?240 chaos<span class="price-overlay-swap-icon"/);
  assert.match(beastOverlay,/data-currency-unit="divine"[^>]*>(?:<img[^>]*>)?480 chaos<span class="price-overlay-swap-icon"/);
  assert.doesNotMatch(beastOverlay,/1\.2 divine/);
  c.handleOverlayClick({currencyUnit:'divine',pickDrop:beast.id});
  assert.match(beastOverlay,/You have.*1\.2 divine.*Stack.*2\.4 divine/s);
  assert.equal(c.currencyLotWorth(1,{amount:1,unit:'chaos'},null,'divine').text,'0.005 divine');
  run('poe1Prices.chaosPerDivine=0;');
  assert.match(c.currencyOverlayHtml(beast),/1\.2 divine/);
  assert.doesNotMatch(c.currencyOverlayHtml(beast),/data-currency-unit/);
  run('poe1Prices.chaosPerDivine=200; state.activeGame="poe2";');
  const poe2Currency = c.currencyRateCell('You have',1,c.currencyLotWorth(1,null,2),'Exalted Orb');
  assert.match(poe2Currency,/currency-rate-arrow.*2 divine/s);
  assert.doesNotMatch(c.currencyOverlayHtml(beast),/data-currency-unit/);
  c.handleOverlayClick({currencyUnit:'chaos',pickDrop:beast.id});
  assert.equal(run('ui.inspect.currencyUnit'),'divine');
  const previousPoe2Rate = run('prices.exaltedPerDivine');
  const previousPoe2PriceTime = run('prices.fetchedAt');
  const previousPoe2Currency = run('prices.tables.Currency');
  const poe2Orb = {id:'poe2-orb',name:'Test Exchange Orb',rarity:'Currency',qty:20,stackMax:40};
  run('prices.exaltedPerDivine=500; prices.fetchedAt=Date.now(); prices.tables.Currency=[{name:"Test Exchange Orb",divine:0.002}];');
  run('ui').inspect = {dropId:poe2Orb.id,drop:poe2Orb};
  let poe2Overlay = c.priceOverlayHtml({id:''},poe2Orb);
  assert.match(poe2Overlay,/You have.*data-currency-unit="divine".*20 exalted.*Stack.*40 exalted/s);
  c.paintPriceOverlay = () => { poe2Overlay = c.priceOverlayHtml({id:''},poe2Orb); };
  c.handleOverlayClick({currencyUnit:'divine',pickDrop:poe2Orb.id});
  assert.match(poe2Overlay,/You have.*data-currency-unit="exalted".*0\.04 divine.*Stack.*0\.08 divine/s);
  c.handleOverlayClick({currencyUnit:'exalted',pickDrop:poe2Orb.id});
  assert.match(poe2Overlay,/You have.*20 exalted.*Stack.*40 exalted/s);
  Object.assign(run('prices'),{exaltedPerDivine:previousPoe2Rate,fetchedAt:previousPoe2PriceTime});
  if (previousPoe2Currency) run('prices.tables').Currency = previousPoe2Currency;
  else delete run('prices.tables').Currency;
  run('state.activeGame="poe1";');
  run('ui').inspect = previousInspect;
  c.paintPriceOverlay = previousCurrencyPaint;
  run('poe1Prices').beastNames = previousBeastNames;
  if (previousBeastMarket) run('poe1Prices.tables').Beast = previousBeastMarket;
  else delete run('poe1Prices.tables').Beast;
  c.cardMarket.push({name:'Rounded Price Card',amount:1.25,divine:.01,unit:'chaos',listings:0,type:'DivinationCard',kind:'exchange'});
  run('poe1Prices.cardChaosPerHour.set("rounded price card",10);');
  const exactPrice = c.wealthUnit('Rounded Price Card',{name:'Rounded Price Card',frameType:6});
  assert.equal(exactPrice,1.25 / 200,'stash value uses the full quoted amount instead of rounded divines');
  c.cardMarket.pop();
  run('poe1Prices.wealthIndex=null;');
  const cardStacks = c.cardMarket.map(row=>({name:row.name,frameType:6,stash:'1',count:2}));
  assert.deepEqual({...c.wealthValue(cardStacks)},{total:4000.5,unpriced:2});
  assert.equal(c.wealthStashTotals(cardStacks)[0].total,4000.5,'tab totals also omit unsupported card prices');
  c.cardStacksForTable = cardStacks.map(slot=>({...slot,stash:'20'}));
  c.beforeCardTableDraft = run('ui.wealth');
  c.priorCardExclusions = run('state.poe1IgnoredWealth');
  run('ui.wealth={league:econLeagueName(),slots:cardStacksForTable,poe1Tabs:[]}; state.poe1IgnoredWealth=[];');
  const cardTable = c.renderWealth().split('<tbody>')[1].split('</tbody>')[0];
  assert.match(cardTable,/Unsupported Card[\s\S]*?Unpriced/);
  assert.match(cardTable,/Expensive Traded Card[\s\S]*?2000d/);
  run('state.poe1IgnoredWealth=["Unsupported Card"];');
  assert.doesNotMatch(c.renderWealth().split('<tbody>')[1].split('</tbody>')[0],/Unsupported Card/);
  run('ui.wealth=beforeCardTableDraft; state.poe1IgnoredWealth=priorCardExclusions;');
  c.oldCardMarket = originalCardMarket;
  c.oldCardVolumes = originalCardVolumes;
  run('poe1Prices.tables.DivinationCard=oldCardMarket; poe1Prices.cardChaosPerHour=oldCardVolumes; poe1Prices.wealthIndex=null;');

  const hour = 3600000;
  const beforeHistoryReview = run('state.poe1WealthSeries');
  const beforeReviewDraft = run('ui.wealth');
  const beforeReviewView = run('ui.view');
  const beforeReviewPaint = c.repaintWealth;
  const beforeReviewPublish = c.publishWealthLive;
  const beforeReviewStorage = c.localStorage.setItem;
  const beforeCardSelection = run('state.poe1IgnoredWealth');
  const beforeCardUnit = c.wealthUnit;
  let savedReview;
  c.localStorage.setItem = (_, value) => { savedReview = JSON.parse(value); };
  c.repaintWealth = () => {};
  c.publishWealthLive = () => {};
  const hunter = "Hunter's Resolve";
  const league = 'Covens';
  const at = now-hour;
  const newer = {league,at,total:645,stashes:[{id:'cd',name:'Cards',total:630},{id:'mats',name:'Currency',total:15}],
    cardValues:[[hunter,'cd',624],['The Watcher','cd',6]]};
  const history = [{league,at:now-4*hour,total:70},{league,at:now-3*hour,total:41},
    {league,at:now-2*hour,total:647,itemChanges:[{name:hunter,unit:26,count:24}]},newer];
  c.cardHistoryUpgrade = {poe1WealthSeries:history,
    poe1WealthItemReadings:[{league,at:now-3*hour,scope:c.poe1WealthScopeId(),items:[{name:hunter,total:17}]}],
    poe1WealthSpikeDecisions:{Covens:{}}};
  assert.equal(c.restorePoe1WealthState(c.cardHistoryUpgrade),undefined);
  assert.equal(c.cardHistoryUpgrade.poe1WealthSpikeDecisions,undefined);
  assert.equal(c.cardHistoryUpgrade.poe1WealthItemReadings,undefined);
  const oldErrorAt = now-19*hour;
  const oldPoints = [{league,at:now-20*hour,total:80},{league,at:oldErrorAt,total:7000},
    {league,at:now-18*hour,total:82},{league,at:now-17*hour,total:4000,cardValues:[[hunter,'cd',3900]]},
    {league,at:now-16*hour,total:84}];
  c.archivedUpgrade = {poe1WealthSeries:oldPoints};
  c.restorePoe1WealthState(c.archivedUpgrade);
  assert.equal(c.archivedUpgrade.poe1WealthSeries.find(row=>row.at===oldErrorAt).priceArchived,true);
  assert.equal(c.archivedUpgrade.poe1WealthSeries.find(row=>row.total===4000).priceArchived,undefined);
  assert.equal(c.archivedUpgrade.poe1WealthSeries.length,5,'archiving preserves the original history');
  run('state.poe1WealthSeries=archivedUpgrade.poe1WealthSeries; ui.wealth=null;');
  assert.deepEqual(Array.from(c.wealthSamples(c.wealthDraft()),point=>point.total),[80,82,4000,84]);
  run('state.poe1WealthSeries=cardHistoryUpgrade.poe1WealthSeries; state.poe1IgnoredWealth=[]; ui.wealth=null; ui.view="wealth";');
  const readTotals = () => Array.from(c.wealthSamples(c.wealthDraft()),point=>point.total);
  assert.deepEqual(readTotals(),[70,41,647,645]);
  const checkbox = name => c.onClick({target:{closest:selector=>selector==='[data-wealth-ignore]' ? {
    dataset:{wealthIgnore:name},getAttribute:()=>String(!c.ignoredWealth(name)),hasAttribute:()=>false,
  } : null}});
  checkbox(hunter);
  assert.deepEqual(readTotals(),[70,24,23,21]);
  assert.deepEqual(Array.from(c.wealthSamples(c.wealthDraft()).at(-1).stashes,row=>row.total),[6,15]);
  assert.ok(savedReview.poe1IgnoredWealth.includes(hunter));
  assert.equal(savedReview.poe1WealthSeries[0].total,645);
  const filteredChart = c.renderWealth();
  assert.doesNotMatch(filteredChart,/Review spikes|False price|>600d<\/text>/);
  assert.doesNotMatch(filteredChart,/Older readings without saved card values/);
  const visibleTotals = JSON.parse(decodeURIComponent(filteredChart.match(/data-wealth-pts="([^"]+)"/)[1]));
  assert.deepEqual(visibleTotals.map(point=>point.total),[70,24,23,21]);
  checkbox(hunter);
  assert.deepEqual(readTotals(),[70,41,647,645]);
  c.wealthUnit = (_, slot) => slot.unit;
  const cards = [{name:hunter,frameType:6,stash:'cd',count:24,unit:26},
    {name:hunter,frameType:6,stash:'other',count:1,unit:26},
    {name:'Divine Orb',frameType:5,stash:'mats',count:3,unit:1}];
  assert.deepEqual(Array.from(c.poe1WealthCardValues(cards),row=>Array.from(row)),[[hunter,'cd',624],[hunter,'other',26]]);
  checkbox(hunter);
  const excludedValues = c.poe1WealthCardValues(cards);
  assert.deepEqual(Array.from(excludedValues,row=>Array.from(row)),[[hunter,'cd',-624],[hunter,'other',-26]]);
  c.excludedCardPoint = {league,at:now,total:3,cardValues:excludedValues};
  run('state.poe1WealthSeries=[excludedCardPoint];');
  assert.deepEqual(readTotals(),[3]);
  checkbox(hunter);
  assert.deepEqual(readTotals(),[653]);
  c.wealthUnit = beforeCardUnit;
  c.beforeCardSelection = beforeCardSelection;
  run('state.poe1IgnoredWealth=beforeCardSelection;');
  c.axisFixture = [4.4,5,6,580,8,20,44,280,70,81,82.2].map((total,index)=>({
    at:now-(10-index)*6*hour,total,league:'Covens',
  }));
  run('state.poe1WealthSeries=axisFixture;');
  const fullChart = c.renderWealth();
  assert.equal(c.poe1WealthAxis(580,'divine').max,605);
  assert.equal(c.poe1WealthAxis(.5,'chaos').max,.75*c.poe1WealthChaosRate());
  assert.match(fullChart,/>600d<\/text>/);
  assert.doesNotMatch(fullChart,/>1000d<\/text>|Fit typical values|Show full scale/);
  const fullHover = JSON.parse(decodeURIComponent(fullChart.match(/data-wealth-pts="([^"]+)"/)[1]));
  assert.equal(fullHover.find(point=>point.total===580).y,23.6,'the peak has 25 divines of chart space above it');
  const dates = [...fullChart.matchAll(/y="224" text-anchor="middle">([^<]+)<\/text>/g)].map(match=>match[1]);
  assert.ok(dates.length >= 2);
  assert.equal(new Set(dates).size,dates.length,'daily labels are unique');
  c.periodFixture = [{at:now-60*day,total:4},{at:now-6*day,total:7},{at:now-2*day,total:17},{at:now-6*hour,total:27}]
    .map(point=>({...point,league:'Covens'}));
  const older = { ...c.periodFixture[0], at: Math.floor((now - 60 * day) / day) * day };
  assert.deepEqual(Array.from(c.compactPoe1WealthSeries([
    older, {...older,at:older.at+hour,total:5}, {...older,at:now-181*day,total:1},
  ],now),point=>point.total), [5], 'compact older league history to the latest daily point');
  run('state.poe1WealthSeries=periodFixture;');
  const periodChart = () => c.renderWealth();
  assert.match(periodChart(),/<option value="1" >1 day<\/option><option value="3" >3 days<\/option><option value="7" selected>7 days<\/option>/);
  assert.doesNotMatch(periodChart(),/30 days/);
  for (const [period, expected] of [['1',[27]],['3',[17,27]],['7',[7,17,27]],['league',[4,7,17,27]]]) {
    c.onChange({target:{dataset:{wealthOption:'days'},value:period,matches:()=>false}});
    const samples = JSON.parse(decodeURIComponent(periodChart().match(/data-wealth-pts="([^"]+)"/)[1]));
    assert.deepEqual(samples.map(sample=>sample.total),expected);
    assert.equal(/data-wealth-replay disabled/.test(periodChart()),expected.length < 2);
  }
  const poe2SavedSeries = run('state.wealthSeries');
  c.poe2SavedSeries = poe2SavedSeries;
  run(`state.activeGame="poe2"; ui.wealth=null;
    state.wealthSeries=[
      ...periodFixture.map(point=>({...point,league:wealthLeague()})),
      {...periodFixture[0],league:"other league",total:400},
      {...periodFixture[1],league:wealthLeague(),poe1Scope:"poe1-history",total:700}
    ];`);
  assert.match(periodChart(),/<option value="league" selected>League<\/option>/);
  for (const [period, expected] of [['1',[27]],['3',[17,27]],['7',[7,17,27]],['league',[4,7,17,27]]]) {
    c.onChange({target:{dataset:{wealthOption:'days'},value:period,matches:()=>false}});
    const chart = periodChart();
    const samples = JSON.parse(decodeURIComponent(chart.match(/data-wealth-pts="([^"]+)"/)[1]));
    assert.deepEqual(samples.map(sample=>sample.total),expected,'PoE 2 uses only the current PoE 2 league');
    assert.equal(/data-wealth-replay disabled/.test(chart),expected.length < 2);
    assert.match(chart,/>Read tabs<\/button>/,'PoE 2 keeps its stash workflow');
    assert.doesNotMatch(chart,/data-poe1-login|data-wealth-spike-toggle/);
  }
  run('state.activeGame="poe1"; state.wealthSeries=poe2SavedSeries;');
  c.beforeHistoryReview = beforeHistoryReview;
  c.beforeReviewDraft = beforeReviewDraft;
  c.beforeReviewView = beforeReviewView;
  run('state.poe1WealthSeries=beforeHistoryReview; ui.wealth=beforeReviewDraft; ui.view=beforeReviewView;');
  c.repaintWealth = beforeReviewPaint;
  c.publishWealthLive = beforeReviewPublish;
  c.localStorage.setItem = beforeReviewStorage;

  const hoverStart = appSource.indexOf('const poe1WealthHoverPoints');
  vm.runInContext(appSource.slice(hoverStart, appSource.indexOf('document.addEventListener("pointermove"',hoverStart)),c);
  const frames = [];
  c.requestAnimationFrame = callback => frames.push(callback);
  const hover = {style:{},querySelector:()=>({})};
  const cursor = {querySelector:()=>({style:{}})};
  const wrap = {getBoundingClientRect:()=>({left:0,top:0,width:205,height:150}),
    querySelector:selector=>selector === '.wealth-hover' ? hover : cursor};
  Object.assign(hover,{offsetWidth:140,offsetHeight:44});
  let reads = 0;
  const encoded = encodeURIComponent(JSON.stringify([{x:8,y:112,at:Date.now()-1000,total:2},{x:202,y:112,at:Date.now(),total:3}]));
  const plot = {isConnected:true, closest:selector=>selector === '.wealth-plot' ? plot : wrap,
    dataset:{get wealthPts(){reads++;return encoded;},wealthUnit:'divine'},
    ownerSVGElement:{createSVGPoint:()=>({}),getScreenCTM:()=>null}};
  for (let x=100;x<=200;x++) c.queuePoe1WealthHover(plot,{target:plot,clientX:x,clientY:112});
  assert.equal(frames.length,1);
  frames.shift()();
  assert.equal(hover.style.left,'57px');
  assert.equal(hover.style.top,'56px');
  c.queuePoe1WealthHover(plot,{target:plot,clientX:8,clientY:112});
  frames.shift()();
  assert.equal(hover.style.left,'8px');
  assert.equal(reads,1);
  c.queuePoe1WealthHover(plot,{target:plot,clientX:200,clientY:112});
  c.hideWealthPlotHover(plot);
  frames.shift()();
  assert.equal(hover.hidden,true,'a queued hover cannot reopen after pointer-out');
  const clip = {setAttribute(_, value) { this.width = Number(value); }};
  const lines = {setAttribute(_, value) { this.clip = value; },removeAttribute() { this.clip = ''; }};
  const replayTime = {};
  const replayAmount = {};
  const label = {hidden:true,querySelector:selector=>selector === '[data-wealth-replay-value]' ? replayAmount : replayTime};
  const panel = {classList:new Set(),querySelector:selector=>({
    '.wealth-plot':plot,'#wealth-replay-clip rect':clip,'.wealth-history-lines':lines,'.wealth-replay-label':label,
  })[selector]};
  panel.classList.remove = panel.classList.delete;
  const replayButton = {textContent:'Replay',isConnected:true,closest:()=>panel};
  c.cancelAnimationFrame = () => { frames.length = 0; };
  const clickReplay = () => c.onClick({target:{closest:selector=>selector === '[data-wealth-replay]' ? replayButton : null}});
  clickReplay();
  const replayStart = performance.now();
  assert.equal(label.hidden,false);
  assert.equal(replayButton.textContent,'Stop replay');
  assert.match(replayAmount.innerHTML, />2(?:\.0)?d<\/span>/);
  assert.equal(clip.width,4);
  frames.shift()(replayStart+7000);
  assert.ok(clip.width > 95 && clip.width < 110,'reveal about half the plot halfway through');
  frames.shift()(replayStart+14000);
  assert.match(replayAmount.innerHTML, />3(?:\.0)?d<\/span>/);
  assert.equal(lines.clip,'');
  assert.equal(label.hidden,true);
  run('state.activeGame="poe2";');
  clickReplay();
  assert.equal(replayButton.textContent,'Stop replay','PoE 2 can start the same replay');
  clickReplay();
  assert.equal(replayButton.textContent,'Replay');
  assert.equal(frames.length,0,'stopping cancels the scheduled frame');
  clickReplay();
  run('state.activeGame="poe1";');
  frames.shift()(performance.now()+1000);
  assert.equal(label.hidden,true,'changing games stops old playback');
  const passiveId = 'enchant.passive_count';
  const passiveIndex = c.buildTradeStatIndex({result:[{id:'enchant',entries:[{id:passiveId,text:'Adds # Passive Skills'}]}]});
  const savedTradeStats = c.ensureTradeStats;
  const savedOverlayPaint = c.paintPriceOverlay;
  c.ensureTradeStats = async () => passiveIndex;
  c.paintPriceOverlay = () => {};
  for (const [size, min, max, count, target] of [
    ['Large',8,12,10,8], ['Medium',4,6,5,6], ['Small',2,3,2,3],
  ]) {
    const jewel = c.parsePoeItem(`Item Class: Jewels\nRarity: Normal\n${size} Cluster Jewel\n--------\nAdds ${count} Passive Skills (enchant)`);
    const drop = {...jewel,id:'passives',rolls:jewel.mods};
    const slider = new RegExp(`<input type="range" min="${min}" max="${max}" step="1" value="${count}"[^>]*aria-label="Exact added passive count"`);
    assert.match(c.priceOverlayHtml({id:''},drop),slider);
    const valueFor = async () => (await queryFor(drop)).stats[0].filters.find(row=>row.id===passiveId)?.value;
    assert.deepEqual(await valueFor(),{min:count,max:count});
    c.setRollWantMin(null,drop,drop.rolls[0].rid,String(target));
    assert.deepEqual(await valueFor(),{min:target,max:target});
    assert.match(c.priceOverlayHtml({id:''},drop),new RegExp(`Adds <b[^>]*>${target}</b> Passive Skills`));
    assert.doesNotMatch(c.priceOverlayHtml({id:''},{...drop,rarity:'Unique'}),/aria-label="Exact added passive count"/);
    if (size === 'Medium') {
      const savedTradeFetch = c.tradeFetch;
      const savedLivePaint = c.paintLivePrices;
      let sent;
      c.tradeFetch = async (...args) => { sent = args[4].filters.find(row=>row.id===passiveId); return {listings:0}; };
      c.paintLivePrices = () => {};
      c.clusterSliderDrop = drop;
      run('ui.inspect={dropId:clusterSliderDrop.id,drop:clusterSliderDrop};');
      c.handleOverlayClick({spanRid:drop.rolls[0].rid,spanMin:'4',pickDrop:drop.id});
      assert.equal(sent,undefined,'moving the slider makes no trade request');
      c.handleOverlayClick({quoteDrop:drop.id});
      await new Promise(resolve=>setImmediate(resolve));
      assert.deepEqual({...sent},{id:passiveId,min:4,max:4});
      run('ui.inspect=null;');
      c.tradeFetch = savedTradeFetch;
      c.paintLivePrices = savedLivePaint;
    }
  }
  c.ensureTradeStats = savedTradeStats;
  c.paintPriceOverlay = savedOverlayPaint;
  const beforeRead = run('({state,wealth:ui.wealth,view:ui.view,prices:{...poe1Prices},signedIn:poe1SignedIn})');
  c.beforeRead = beforeRead;
  const beforeStashRequest = c.webviewJson;
  const beforeStashPaint = c.repaintWealth;
  const beforeStashPublish = c.publishWealthLive;
  const beforePriceFetch = c.ninjaFetch;
  const beforeWatchFetch = c.loadPoe1Watch;
  const beforeClockPaint = c.paintPriceClock;
  const beforeMarketRender = c.render;
  const beforeStashStorage = {...c.localStorage};
  const stashStorage = new Map();
  c.localStorage.getItem = key => stashStorage.get(key) ?? null;
  c.localStorage.setItem = (key,value) => stashStorage.set(key,value);
  let stashResult;
  c.webviewJson = async message => {
    assert.equal(message.type,'wealth-stash');
    assert.deepEqual(Array.from(message.tabs),[1,2]);
    return stashResult;
  };
  c.repaintWealth = () => {};
  c.publishWealthLive = () => {};
  c.readTabs = [{index:1,name:'Currency'},{index:2,name:'Cards'}];
  run(`state={...defaultState(),activeGame:"poe1",poe1League:"Covens",
      poe1WealthSeries:[{at:Date.now()-3600000,league:"Covens",total:12}]};
    ui.wealth=null; ui.view="wealth"; wealthDraft().poe1Tabs=readTabs;
    wealthDraft().slots=[{name:"Divine Orb",count:12,stash:"1",stashName:"Currency"}];
    wealthDraft().completeRead=true; poe1SignedIn=true;
    poe1Prices.league="Covens"; poe1Prices.status="ready"; poe1Prices.fetchedAt=Date.now();
    poe1Prices.attemptLeague="Covens"; poe1Prices.attemptedAt=Date.now();`);
  const testCard = {name:'Stable Card',frameType:6};
  run(`poe1Prices.chaosPerDivine=200;
    poe1Prices.tables={DivinationCard:[{name:"Stable Card",unit:"chaos",amount:50,divine:.25,type:"DivinationCard",kind:"exchange"}]};
    poe1Prices.cardChaosPerHour=new Map([["stable card",30]]);
    poe1Prices.exchangeValues=new Map(); poe1Prices.wealthIndex=null;`);
  c.paintPriceClock = () => {};
  c.render = () => {};
  c.loadPoe1Watch = async () => ({data:[null,null,[]],partial:true});
  c.ninjaFetch = async route => {
    assert.equal(c.wealthUnit(testCard.name,testCard),.25,'the last full pricing set stays available during refresh');
    const type = new URLSearchParams(route.split('?')[1]).get('type');
    if (type === 'DivinationCard') throw Error('price provider timeout');
    return type === 'Currency'
      ? {core:{primary:'chaos',rates:{divine:.01}},lines:[{name:'Divine Orb',primaryValue:100}]}
      : {lines:[]};
  };
  await c.refreshPoe1PricesNow(true);
  assert.equal(c.wealthUnit(testCard.name,testCard),.5,'the retained card quote uses the current exchange rate');
  assert.match(run('poe1Prices.error'),/price categories/);
  let finishWatch;
  c.loadPoe1Watch = () => new Promise(resolve => { finishWatch=resolve; });
  const loadedCardIcon = 'https://web.poecdn.com/image/Art/2DItems/Divination/StableCard.png';
  c.ninjaFetch = async route => {
    const type = new URLSearchParams(route.split('?')[1]).get('type');
    if (type === 'DivinationCard') return {core:{primary:'chaos'},
      items:[{id:'stable-card',name:'Stable Card',image:loadedCardIcon}],
      lines:[{id:'stable-card',primaryValue:50,volumePrimaryValue:30}]};
    return type === 'Currency'
      ? {core:{primary:'chaos',rates:{divine:.01}},lines:[{name:'Divine Orb',primaryValue:100}]}
      : {lines:[]};
  };
  const refresh = c.refreshPoe1PricesNow(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(run('poe1Prices.status'),'ready','the main price feed publishes while the fallback is still pending');
  assert.equal(c.wealthUnit(testCard.name,testCard),.5);
  assert.equal(c.lookupIcon(testCard.name),loadedCardIcon,'the item image is available with the main price feed');
  finishWatch({data:[null,null,[]],partial:true});
  await refresh;
  const savedPoints = () => Array.from(run('state.poe1WealthSeries'), row=>row.total);
  assert.equal(c.wealthSamples(c.wealthDraft()).length,1,'viewing a stash makes no new sample');
  const beforeIdleTimer = c.setTimeout;
  let idleTimers = 0;
  c.setTimeout = () => { idleTimers++; };
  c.schedulePoe1StashRetry();
  c.setTimeout = beforeIdleTimer;
  assert.equal(idleTimers,0,'loading saved history before launch is ready queues no stash scan');
  run('wealthDraft().stashReadAt=Date.now()-3600000;');
  assert.equal(c.savePoe1StashSnapshot(c.wealthDraft()),true);
  for (const response of [
    {limited:true,stashes:[{id:1,name:'Currency',stacks:[{name:'Divine Orb',count:2}]}]},
    {stashes:[{id:1,name:'Currency',stacks:[]}]},
  ]) {
    stashResult = response;
    await c.readWealthTab();
    assert.deepEqual(savedPoints(),[12]);
    assert.equal(c.wealthValue(c.wealthDraft().slots).total,12,'a partial read cannot replace the full balance');
    assert.equal(c.loadPoe1StashSnapshot('Covens').slots[0].count,12,'a partial read cannot replace the saved stash');
    assert.match(c.wealthDraft().message,/last complete read/);
  }
  assert.equal(c.wealthDraft().stashRead,null,'a failed read without a quota wait does not schedule a retry');
  stashResult = {limited:true,retryAfterMs:180000,rateScope:'ip',tabs:c.readTabs,
    stashes:[{id:1,name:'Currency',stacks:[{name:'Divine Orb',count:2}]}]};
  await c.readWealthTab();
  assert.match(c.wealthDraft().message,/1\/2 tabs read\. SSE will resume automatically/);
  assert.match(c.wealthDraft().message,/shared network limit/);
  assert.ok(c.wealthDraft().retryAt - Date.now() >= 179000,'a stash scan honors the server cooldown');
  assert.deepEqual(savedPoints(),[12],'a rate-limited read preserves the last balance');
  run('wealthDraft().retryAt=Date.now()-1;');
  const fullStashRequest = c.webviewJson;
  c.webviewJson = async message => {
    assert.equal(message.resume,true);
    assert.deepEqual(Array.from(message.tabs),[2],'resume requests only the unread tab');
    assert.equal(message.fullReadRequests,3,'the next full sync needs both tabs and the tab-list request');
    return {stashes:[{id:2,stacks:[]}]};
  };
  await c.readWealthTab({auto:true});
  assert.equal(c.wealthDraft().slots[0].count,'2');
  assert.equal(c.wealthDraft().slots[0].stashName,'Currency');
  assert.equal(c.wealthDraft().stashRead,null);
  assert.equal(run('poe1ManualStashPacing.step'),1,'a paused manual read advances only when its automatic resume completes');
  const stashSnapshot = c.loadPoe1StashSnapshot('Covens');
  assert.equal(stashSnapshot.slots[0].count,'2');
  assert.equal(stashSnapshot.valued,true);
  assert.equal(c.loadPoe1StashSnapshot('Standard'),null,'the saved read is scoped to its league');
  run('state=loadState(); ui.wealth=null;');
  assert.equal(c.wealthDraft().completeRead,true);
  assert.equal(c.wealthDraft().slots[0].count,'2');
  assert.equal(c.wealthDraft().stashReadAt,stashSnapshot.at);
  assert.match(c.wealthDraft().message,/Last read/);
  const marketAtBeforeRelaunch = run('poe1Prices.fetchedAt');
  run('poe1Prices.fetchedAt=0;');
  assert.match(c.wealthLiveLabel(),/Total wealth\s+2\.0d/,'the saved balance displays while market prices load');
  run(`poe1Prices.fetchedAt=${marketAtBeforeRelaunch};`);
  run('state.activeGame="poe2"; ui.wealth=null;');
  assert.equal(c.wealthDraft().slots.length,0);
  run('state.activeGame="poe1"; ui.wealth=null;');
  c.webviewJson = fullStashRequest;
  run('wealthDraft().retryAt=Date.now()-1;');
  stashResult = {tabs:c.readTabs,stashes:[{id:1,name:'Currency',stacks:[]},{id:2,name:'Cards',stacks:[]}]};
  let hourlyRequests = 0;
  c.webviewJson = async message => { hourlyRequests++; return fullStashRequest(message); };
  run('poe1StashScheduleFrom.set("Covens",Date.now()-7200000); wealthDraft().stashReadAt=Date.now()-7200000; poe1ManualStashPacing.until=0;');
  await c.readWealthTab({auto:true});
  assert.equal(hourlyRequests,0,'elapsed time and existing history never start a read with hourly sync off');
  c.onChange({target:{id:'wealth-poe1-hourly-sync',checked:true}});
  assert.equal(c.poe1HourlyStashEnabled('Covens'),true);
  assert.equal(c.poe1HourlyStashEnabled('Standard'),false,'the opt-in is saved per league');
  assert.match(c.renderPoe1SyncSettings(c.wealthDraft()), /id="wealth-poe1-hourly-sync" checked/);
  assert.match(c.renderPoe1SyncSettings(c.wealthDraft()), /Next hourly sync/);
  const hourlyScheduleBeforeSwitch = c.poe1NextHourlyStashAt(c.wealthDraft());
  run('state.poe1League="Standard"; wealthDraft(); state.poe1League="Covens";');
  assert.equal(c.poe1NextHourlyStashAt(c.wealthDraft()),hourlyScheduleBeforeSwitch,'switching leagues cannot reset the hourly schedule');
  run('poe1StashScheduleFrom.set("Covens",Date.now()-960000); wealthDraft().stashReadAt=Date.now()-7200000;');
  await c.readWealthTab({auto:true});
  assert.equal(hourlyRequests,0,'the former 15-minute interval does not start a read');
  run('poe1StashScheduleFrom.set("Covens",Date.now()-3600001);');
  await c.readWealthTab({auto:true});
  assert.equal(hourlyRequests,1);
  await c.readWealthTab({auto:true});
  assert.equal(hourlyRequests,1,'another background tick cannot start a second read');
  assert.ok(c.poe1NextHourlyStashAt(c.wealthDraft()) >= c.wealthDraft().stashReadAt + 3600000,'the interval is measured from the completed read');
  c.onChange({target:{id:'wealth-poe1-hourly-sync',checked:false}});
  assert.equal(c.poe1HourlyStashEnabled('Covens'),false);
  c.webviewJson = fullStashRequest;
  assert.equal(c.wealthDraft().slots.length,0);
  assert.deepEqual(savedPoints(),[0,12],'a complete empty stash records a zero balance');
  assert.equal(run('poe1ManualStashPacing.step'),1,'background reads do not advance the manual cycle');
  assert.equal(c.wealthSamples(c.wealthDraft()).length,2);
  assert.match(c.wealthLiveLabel(),/Total wealth\s+0d/);
  const normalStashRequest = c.webviewJson;
  const firstReadRequests = [];
  c.webviewJson = async message => {
    firstReadRequests.push(message.list ? "list" : "read");
    if (firstReadRequests.length === 1) return {limited:true,retryAfterMs:75000};
    return message.list ? {tabs:c.readTabs} : normalStashRequest(message);
  };
  run('delete state.poe1StashTabs; ui.wealth=null; poe1ManualStashPacing.until=0;');
  await c.readWealthTab();
  assert.deepEqual(firstReadRequests,['list'],'first read starts by loading the tab list');
  assert.ok(c.wealthDraft().tabsRetryAt - Date.now() >= 74000,'tab discovery honors the server cooldown');
  await c.readWealthTab();
  assert.deepEqual(firstReadRequests,['list'],'a second click during cooldown sends no extra request');
  run('wealthDraft().tabsRetryAt=Date.now()-1;');
  await c.listPoe1Stashes();
  assert.deepEqual(firstReadRequests,['list','list','read'],'after the cooldown, discovery resumes the original read');
  assert.equal(c.wealthDraft().completeRead,true);
  c.webviewJson = normalStashRequest;
  run('wealthDraft().lastStashRead.until=0; poe1ManualStashPacing.until=0;');
  run('poe1Prices.status="error"; poe1Prices.fetchedAt=0; poe1Prices.attemptedAt=0;');
  const normalPriceRefresh = c.refreshPoe1Prices;
  let startedPriceRefresh = false;
  c.refreshPoe1Prices = () => { startedPriceRefresh = true; return new Promise(() => {}); };
  stashResult = {tabs:c.readTabs,stashes:[{id:1,name:'Currency',stacks:[{name:'Divine Orb',count:2}]},{id:2,name:'Cards',stacks:[]}]};
  await c.readWealthTab();
  assert.deepEqual(savedPoints(),[0,12],'missing market prices cannot record a partly valued read');
  assert.equal(startedPriceRefresh,true);
  assert.match(c.wealthDraft().message,/Waiting for market prices/);
  assert.equal(c.wealthDraft().retryAt,0,'missing prices do not schedule another stash read');
  run('wealthDraft().slots.push({name:"Stable Card",frameType:6,count:5,stash:"2",stashName:"Cards"});');
  assert.match(c.wealthLiveLabel(),/Total wealth\s+0d/,'the live label retains the latest valued total');
  const pendingWealth = c.renderWealth();
  assert.match(pendingWealth,/Showing the last valued stash read/);
  assert.match(pendingWealth,/<tbody>[\s\S]*?Stable Card/,'cards stay visible while the market data loads');
  assert.doesNotMatch(pendingWealth,/filtered by card volume/);
  const pointsBeforePricing = savedPoints();
  run('poe1Prices.fetchedAt=Date.now(); poe1Prices.status="ready";');
  c.recordPoe1WealthWhenPriced();
  assert.equal(c.wealthDraft().awaitingValuation,false);
  assert.doesNotMatch(c.wealthDraft().message,/Waiting for market prices/);
  assert.notDeepEqual(savedPoints(),pointsBeforePricing,'price arrival records the existing stash scan');
  const pricedPoints = savedPoints();
  c.recordPoe1WealthWhenPriced();
  assert.deepEqual(savedPoints(),pricedPoints,'price arrival cannot record the same scan twice');
  const previousWealthUnit = c.wealthUnit;
  const pricedSlots = new Set();
  c.wealthUnit = (name, slot) => {
    assert.equal(pricedSlots.has(slot),false,'a Wealth render prices each stack at most once');
    pricedSlots.add(slot);
    return previousWealthUnit(name, slot);
  };
  c.renderWealth();
  assert.ok(pricedSlots.size > 0);
  c.wealthUnit = previousWealthUnit;
  c.refreshPoe1Prices = normalPriceRefresh;
  const anHour = 3600000;
  const balance = (minutes, total, scope = 'same') => ({at:now+minutes*60000,total,scope});
  assert.equal(c.poe1WealthPerHour([balance(-15,0),balance(0,80)]),null);
  assert.equal(c.poe1WealthPerHour([balance(-90,10),balance(-15,20),balance(0,40)]),20);
  assert.equal(c.poe1WealthPerHour([balance(-59,10),balance(0,69)]),60,'a read a minute early still gives the rate using actual elapsed time');
  assert.equal(c.poe1WealthPerHour([balance(-65,5),balance(-59,10),balance(0,69)]),60,'the closest read to an hour is used');
  assert.equal(c.poe1WealthPerHour([balance(-60,40),balance(0,28)]),-12,'spending lowers the net rate');
  assert.equal(c.poe1WealthPerHour([balance(-60,10,'old'),balance(0,40)]),null);
  assert.equal(c.poe1WealthPerHour([{at:now-4*anHour,total:10,scope:'same'},balance(0,40)]),null);
  const stashReadRequests = [];
  const beforeGetElement = c.document.getElementById;
  const readButton = {};
  const readStatus = {};
  c.document.getElementById = id => id === 'wealth-poe1-read' ? readButton :
    id === 'wealth-status' ? readStatus : beforeGetElement(id);
  const fullScan = {tabs:c.readTabs, stashes:[{id:1,stacks:[]},{id:2,stacks:[]}]};
  let finishScan;
  let showStashWait;
  c.webviewJson = (message, timeout, error, onWait) => {
    stashReadRequests.push(Array.from(message.tabs));
    if (stashReadRequests.length === 1) {
      showStashWait = onWait;
      return new Promise(resolve => { finishScan = resolve; });
    }
    if (stashReadRequests.length === 2) return Promise.resolve({tabs:c.readTabs, limited:true, retryAfterMs:1800000, rateScope:'account', serverLimited:false, stashes:[{id:1,stacks:[]}]});
    assert.equal(message.resume,true);
    return Promise.resolve({stashes:[{id:2,stacks:[]}]});
  };
  run('wealthDraft().lastStashRead.until=0; Object.assign(poe1ManualStashPacing,{step:0,until:0});');
  const clicks = Array.from({length:30}, () => c.readWealthTab());
  assert.equal(stashReadRequests.length,1,'clicks during a scan start one scan');
  showStashWait({until:Date.now()+263000,rateScope:'ip'});
  assert.equal(readButton.textContent,'Retry in 4:23');
  assert.equal(readButton.disabled,true);
  assert.match(readStatus.textContent,/shared network limit/);
  showStashWait({until:Date.now()+263000,rateScope:'account',serverLimited:false});
  assert.match(readStatus.textContent,/account limit\. Retry time is estimated/);
  assert.equal(c.poe1StashRetryLabel(c.wealthDraft(),c.wealthDraft().stashWaitUntil-59000),'Retry in 0:59');
  showStashWait({until:Date.now()+1792000,rateScope:'account',serverLimited:false});
  assert.equal(readButton.textContent,'Waiting for stash quota','long estimated waits do not show a countdown');
  assert.equal(readButton.disabled,true);
  run('wealthDraft().stashWaitUntil=Date.now()-1;');
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Reading…');
  assert.equal(readButton.disabled,true);
  finishScan({...fullScan,nextReadAt:Date.now()+45000,nextAutoReadAt:Date.now()+1800000});
  await Promise.all(clicks);
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Retry in 0:45','a completed read shows a longer account cooldown');
  assert.equal(readButton.disabled,true);
  await c.readWealthTab();
  assert.equal(stashReadRequests.length,1,'the read button does not send a request during the account cooldown');
  run('wealthDraft().nextStashReadAt=0;');
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Retry in 0:10','a completed read shows the short repeat pause');
  run('state.poe1StashOn={Covens:{1:false}};');
  for (let click = 0; click < 30; click++) await c.readWealthTab();
  assert.equal(stashReadRequests.length,1,'changing the tab selection cannot skip the manual cooldown');
  run('state.poe1StashOn={}; state.poe1HourlyStashSync={Covens:true}; poe1ManualStashPacing.until=0; wealthDraft().lastStashRead.until=0; poe1StashScheduleFrom.set("Covens",Date.now()-3600001); wealthDraft().stashReadAt=Date.now()-3600001; state.poe1WealthSeries=[];');
  await c.readWealthTab({auto:true});
  assert.equal(stashReadRequests.length,1,'hourly reads wait for room when the server window is full');
  run('state.poe1HourlyStashSync={};');
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Read stash','the background schedule does not block a manual read');
  await c.readWealthTab();
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Waiting for stash quota','long waits keep the paused read blocked');
  assert.match(readStatus.textContent,/1\/2 tabs read\. SSE will resume automatically/);
  assert.equal(c.poe1StashRetryLabel(c.wealthDraft(),c.wealthDraft().retryAt-30000),'Retry in 0:30');
  assert.equal(readButton.disabled,true);
  for (let click = 0; click < 30; click++) await c.readWealthTab();
  run('state.poe1StashOn={Covens:{1:false}};');
  await c.readWealthTab();
  assert.equal(stashReadRequests.length,2,'changing the tab selection cannot skip the server cooldown');
  run('state.poe1StashOn={}; wealthDraft().retryAt=Date.now()-1;');
  await c.readWealthTab({auto:true});
  assert.deepEqual(stashReadRequests,[[1,2],[1,2],[2]],'after cooldown, automatic retry reads the unfinished tab only');
  assert.equal(c.wealthDraft().completeRead,true);
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Retry in 0:10','the second completed manual read has a short cooldown');
  run('wealthDraft().lastStashRead.until=Date.now()-1; poe1ManualStashPacing.until=Date.now()-1;');
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Read stash');
  assert.equal(readButton.disabled,false);
  const capTabs = Array.from({length:16}, (_, i) => ({index:i + 1,name:`Tab ${i + 1}`}));
  c.wealthDraft().poe1Tabs = capTabs;
  const capReads = [];
  c.webviewJson = async message => {
    capReads.push(message.tabs.length);
    return {tabs:capTabs,stashes:Array.from(message.tabs, id => ({id,stacks:[]}))};
  };
  await c.readWealthTab();
  assert.deepEqual(capReads,[],'16 tracked tabs must not start a stash read');
  assert.match(c.wealthDraft().message,/Choose up to 15 stash tabs/);
  assert.equal(c.wealthDraft().poe1Tabs.length,16,'the read cap preserves the available tabs and selections');
  run('state.poe1StashOn={Covens:{16:false}};');
  await c.readWealthTab();
  assert.deepEqual(capReads,[15],'15 tracked tabs can be read');
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Retry in 5:00','the third completed manual read has a long cooldown');
  assert.equal(readButton.disabled,true);
  await c.readWealthTab();
  assert.deepEqual(capReads,[15],'manual reads are blocked during the long cooldown');
  run('wealthDraft().lastStashRead.until=0; poe1ManualStashPacing.until=0;');
  await c.readWealthTab();
  assert.deepEqual(capReads,[15,15]);
  c.paintPoe1StashWait();
  assert.equal(readButton.textContent,'Retry in 0:10','the cycle restarts after the long cooldown');
  const pacing = {step:0,until:0,lastAt:0};
  for (const [now,wait] of [[600000,10000],[610000,10000],[620000,300000],[920000,10000],[930000,10000],[1230000,10000],[1240000,10000],[1250000,300000]]) {
    c.advancePoe1ManualStashPacing(pacing,now);
    assert.equal(pacing.until-now,wait,'the cycle restarts after the long cooldown or after five idle minutes');
  }
  {
    const draft = c.wealthDraft();
    draft.poe1Tabs = [
      {index:0,name:'Currency',type:'CurrencyStash'},
      {index:1,id:'cards-id',name:'Cards',type:'DivinationCardStash'},
      {index:2,name:'Sell',type:'PremiumStash'},
      {index:7,name:'Maps',type:'MapStash'},
      {index:8,name:'Gems',type:'GemStash'},
      {index:19,name:'Unique collection',type:'UniqueStash'},
    ];
    draft.stashFilter = '1';
    draft.slots = [{name:'Divine Orb',count:'9',stash:'0',stashName:'Currency'}];
    run('state.poe1StashOn={Covens:{0:true,1:true,2:false,7:true,8:true,19:true}}; poe1ManualStashPacing.until=0;');
    const freshTabs = [
      {index:0,name:'Sell',type:'PremiumStash'},
      {index:2,id:'cards-id',name:'New card name',type:'DivinationCardStash'},
      {index:3,name:'Maps',type:'MapStash'},
      {index:10,name:'Gems',type:'GemStash'},
      {index:13,name:'Currency',type:'CurrencyStash'},
      {index:19,name:'Unique collection',type:'UniqueStash'},
    ];
    const requests = [];
    c.webviewJson = async message => {
      requests.push(Array.from(message.tabs));
      if (requests.length === 1) {
        assert.equal(message.knownTabs[1].id,'cards-id');
        return {tabs:freshTabs,tabsChanged:true};
      }
      assert.equal(draft.slots[0].count,'9','the last complete read stays visible while the new positions are checked');
      assert.equal(draft.slots[0].stash,'13');
      return {tabs:freshTabs,stashes:[
        {id:2,stacks:[]},{id:10,stacks:[]},{id:13,stacks:[{name:'Divine Orb',count:12}]},
      ]};
    };
    await c.readWealthTab();
    assert.deepEqual(requests,[[0,1,8],[2,10,13]],'a stale read retries once with the current positions of the selected tabs');
    assert.equal(draft.stashFilter,'2','the selected view follows a moved, renamed tab');
    assert.equal(draft.slots[0].count,'12');
    assert.equal(c.poe1StashOn(0),false,'an untracked tab stays untracked at its new position');
    assert.equal(c.poe1StashOn(3),false,'the Map tab stays disabled at its new position');
    assert.equal(c.poe1StashOn(19),false,'the Unique Collection tab stays disabled');
    assert.match(draft.message,/Read 1 stacks/);
  }
  {
    const realDate = c.Date;
    const realTimeout = c.setTimeout;
    let at = Date.now();
    c.Date = class extends Date { static now() { return at; } };
    const launchReads = [];
    let delay;
    c.setTimeout = (callback, ms) => { delay = ms; };
    c.webviewJson = async message => {
      launchReads.push(Array.from(message.tabs));
      assert.equal(stashStorage.get(run('POE1_STASH_ATTEMPT_KEY')),String(at),'the attempt is saved before the request completes');
      return {tabs:c.readTabs,stashes:[{id:1,stacks:[]},{id:2,stacks:[]}]};
    };
    run('state.poe1StashTabs={Covens:readTabs}; state.poe1StashOn={}; state.poe1HourlyStashSync={};');
    stashStorage.delete(run('POE1_STASH_PACING_KEY'));
    stashStorage.delete(run('POE1_STASH_ATTEMPT_KEY'));
    stashStorage.delete(c.poe1StashSnapshotKey('Covens'));
    const restart = () => run('ui.wealth=null; poe1LaunchReadReady=true; poe1LaunchReadPending=true; Object.assign(poe1ManualStashPacing,loadPoe1StashPacing());');
    const launch = () => c.readWealthTab({auto:true,launch:true});
    try {
      restart();
      run('poe1SignedIn=false; poe1SessionAsked=true;');
      c.schedulePoe1StashRetry();
      assert.equal(delay,undefined,'launch waits for a signed-in account');
      run('poe1SignedIn=true;');
      c.schedulePoe1StashRetry();
      assert.equal(delay,0,'launch queues the tracked stash even with hourly sync disabled');
      await launch();
      await launch();
      assert.deepEqual(launchReads,[[1,2]],'startup reads once per launch');
      assert.equal(c.poe1StashRetryLabel(c.wealthDraft()),'Retry in 0:10');
      restart();
      delay = undefined;
      c.schedulePoe1StashRetry();
      assert.equal(delay,undefined,'a quick reopen skips the launch read instead of queuing it');
      assert.equal(c.wealthDraft().completeRead,true,'the saved view remains available during a quick reopen');
      assert.equal(c.poe1StashRetryLabel(c.wealthDraft()),'Retry in 0:10','the manual cooldown survives a quick reopen');
      await c.readWealthTab();
      assert.equal(launchReads.length,1);
      at += 10000;
      await c.readWealthTab();
      assert.equal(c.poe1StashRetryLabel(c.wealthDraft()),'Retry in 0:10');
      at += 10000;
      restart();
      await c.readWealthTab();
      assert.equal(c.poe1StashRetryLabel(c.wealthDraft()),'Retry in 5:00');
      restart();
      delay = undefined;
      c.schedulePoe1StashRetry();
      assert.equal(delay,undefined,'reopening during the long cooldown also skips the launch read');
      assert.equal(c.poe1StashRetryLabel(c.wealthDraft()),'Retry in 5:00');
      await c.readWealthTab();
      assert.equal(launchReads.length,3);
      at += 300000;
      restart();
      await launch();
      assert.equal(c.poe1StashRetryLabel(c.wealthDraft()),'Retry in 0:10');
      at += 300000;
      restart();
      assert.equal(run('poe1ManualStashPacing.step'),0,'a long idle period clears a partially completed cycle');
      run('state.poe1StashOn={Covens:{1:false,2:false}};');
      delay = undefined;
      c.schedulePoe1StashRetry();
      assert.equal(delay,undefined,'launch skips a league with no tracked tabs');
      assert.equal(launchReads.length,4);
      run('state.poe1StashOn={};');
      restart();
      let finish;
      const savedRead = c.loadPoe1StashSnapshot('Covens');
      c.webviewJson = () => new Promise(resolve => { finish = resolve; });
      const interrupted = launch();
      assert.equal(typeof finish,'function');
      assert.ok(savedRead.at < at);
      restart();
      delay = undefined;
      c.schedulePoe1StashRetry();
      assert.equal(delay,undefined,'closing mid-read also suppresses a second launch read');
      finish({stashes:[]});
      await interrupted;
    } finally {
      c.Date = realDate;
      c.setTimeout = realTimeout;
      run('poe1LaunchReadReady=false; poe1SessionAsked=false;');
    }
  }
  c.document.getElementById = beforeGetElement;
  run('state=beforeRead.state; ui.wealth=beforeRead.wealth; ui.view=beforeRead.view; Object.assign(poe1Prices,beforeRead.prices); poe1SignedIn=beforeRead.signedIn; Object.assign(poe1ManualStashPacing,{step:0,until:0});');
  c.webviewJson = beforeStashRequest;
  c.repaintWealth = beforeStashPaint;
  c.publishWealthLive = beforeStashPublish;
  c.ninjaFetch = beforePriceFetch;
  c.loadPoe1Watch = beforeWatchFetch;
  c.paintPriceClock = beforeClockPaint;
  c.render = beforeMarketRender;
  Object.assign(c.localStorage,beforeStashStorage);
  const hasteClipboard = 'Item Class: Skill Gems\nRarity: Gem\nHaste\n--------\nAura, Spell, AoE\nLevel: 20 (Max)\n--------\nCorrupted';
  const vaalHaste = c.parsePoeItem(hasteClipboard + '\n--------\nVaal Haste');
  assert.equal(vaalHaste.name,'Vaal Haste');
  assert.equal(c.tradeBaseType(vaalHaste),'Vaal Haste');
  assert.match(c.priceOverlayHtml({id:''},{...vaalHaste,uiPreview:true}), /class="item-tip-name" title="Vaal Haste">Vaal Haste</);
  const vaalHasteQuery = await queryFor(vaalHaste);
  assert.equal(vaalHasteQuery.type,'Vaal Haste');
  assert.equal(vaalHasteQuery.filters.misc_filters.filters.gem_level.min,20);
  assert.equal(vaalHasteQuery.filters.misc_filters.filters.corrupted.option,'true');
  assert.equal((await queryFor(c.parsePoeItem(hasteClipboard))).type,'Haste','ordinary corrupted Haste stays Haste');
  const heading = hasteClipboard.replace('Aura, Spell, AoE','Vaal Haste\nAura, Vaal, Spell, AoE');
  assert.equal(c.parsePoeItem(heading).name,'Vaal Haste','recognizes the Vaal skill header with following gem details');
  run('state.activeGame="poe2";');
  assert.equal(c.parsePoeItem(heading).name,'Haste','PoE 2 parsing stays unchanged');
  run('state.activeGame="poe1";');
  if (process.argv.includes('--poe1-fixes')) {
    console.log('PoE 1 Wealth, chart hover, hotkeys, fractured claws, Cluster Jewels, Foulborn filters, Synthesised rings and card price confidence passed.');
    return;
  }
  const ultimatumQuery = await queryFor(ultimatum);
  assert.equal(ultimatumQuery.type,'Inscribed Ultimatum');
  assert.deepEqual(ultimatumQuery.filters.ultimatum_filters,{
    disabled:false,
    filters:{ultimatum_reward:{option:'DoubleCurrency'},ultimatum_input:{option:'Fracturing Orb'}},
  });
  assert.equal(ultimatumQuery.filters.type_filters?.filters.category,undefined);
  const cardUltimatum = c.parsePoeItem('Item Class: Misc Map Items\nRarity: Currency\nInscribed Ultimatum\n--------\nRequires Sacrifice: The Rite of Elements x3\nReward: Doubles sacrificed Divination Cards');
  assert.deepEqual((await queryFor(cardUltimatum)).filters.ultimatum_filters.filters,{
    ultimatum_reward:{option:'DoubleDivCards'},ultimatum_input:{option:'The Rite of Elements'},
  });
  const uniqueUltimatum = c.parsePoeItem("Item Class: Misc Map Items\nRarity: Currency\nInscribed Ultimatum\n--------\nChallenge: Survive\nRequires Sacrifice: The Aylardex\nReward: Voll's Vision");
  assert.deepEqual((await queryFor(uniqueUltimatum)).filters.ultimatum_filters.filters,{
    ultimatum_reward:{option:'ExchangeUnique'},ultimatum_input:{option:'The Aylardex'},ultimatum_output:{option:"Voll's Vision"},
  });
  const mirrorUltimatum = c.parsePoeItem('Item Class: Misc Map Items\nRarity: Currency\nInscribed Ultimatum\n--------\nRequires Sacrifice: Mirrorable, Rare Item\nReward: Item and Mirrored Copy');
  assert.deepEqual((await queryFor(mirrorUltimatum)).filters.ultimatum_filters.filters,{ultimatum_reward:{option:'MirrorRare'}});
  let catalogCalls = 0;
  const originalWebviewJson = c.webviewJson;
  c.webviewJson = async message => {
    assert.equal(message.type,'poe1-trade-items');
    catalogCalls++;
    return {result:[
      {id:'gem',entries:[
        {type:'Viper Strike',text:'Viper Strike of the Mamba',disc:'alt_x'},
        {type:'Fireball',text:'Fireball of Radiation',disc:'alt_x'},
        {type:'Vaal Fireball',text:'Vaal Fireball (Fireball of Radiation)',disc:'alt_x'},
      ]},
      {id:'map',entries:[{name:'Twisted Distant Memory',type:'Map',disc:'map'}]},
    ]};
  };
  const unidentifiedMap = c.parsePoeItem('Item Class: Maps\nRarity: Unique\nMap (Tier 16)\n--------\nItem Level: 83\n--------\nMonster Level: 83\n--------\nUnidentified');
  assert.equal(c.unidentifiedUniqueNeedsPick(unidentifiedMap), true);
  const legacyMaps = ['Infused Beachhead', 'The Beachhead', 'The Perandus Manor', 'The Tower of Ordeals', 'Untainted Paradise'];
  const mapChoices = () => Array.from(c.uniqueVariantsForBase(unidentifiedMap.baseType, unidentifiedMap.className), row => row.name);
  const fallbackChoices = mapChoices();
  assert.ok(fallbackChoices.includes('Mao Kun'));
  for (const name of legacyMaps) assert.ok(!fallbackChoices.includes(name), name + ' stays out of the offline picker');
  c.covensMapRows = [{name:'Mao Kun',baseType:'Map (Tier 16)'}, {name:'The Perandus Manor',baseType:'Valdo Map'}];
  c.standardMapRows = [...c.covensMapRows, ...legacyMaps.slice(0, 3).map(name => ({name,baseType:'Map (Tier 16)'}))];
  run('poe1Prices.tables.UniqueMap=covensMapRows;');
  assert.deepEqual(mapChoices(), ['Mao Kun'], 'the picker follows the league market list rather than the global catalog');
  run('state.poe1League="Standard"; poe1Prices.league="Standard"; poe1Prices.tables.UniqueMap=standardMapRows;');
  assert.deepEqual(mapChoices(), ['Infused Beachhead','Mao Kun','The Beachhead','The Perandus Manor']);
  run('state.poe1League="Covens";');
  assert.deepEqual(mapChoices(), fallbackChoices, 'switching leagues does not reuse the previous league’s map choices');
  run('poe1Prices.league="Covens"; delete poe1Prices.tables.UniqueMap;');
  const oldPaint = c.paintPriceOverlay;
  c.paintPriceOverlay = () => {};
  for (const name of ['Mao Kun', 'Twisted Distant Memory', ...legacyMaps]) {
    const selected = {...unidentifiedMap};
    c.applyUniquePick(null, selected, name);
    assert.equal(c.unidentifiedUniqueNeedsPick(selected), false);
    const mapQuery = await queryFor(selected);
    assert.deepEqual(mapQuery.type, {option:'Map',discriminator:'map'});
    assert.deepEqual(mapQuery.name, {option:name,discriminator:'map'});
    assert.equal(mapQuery.filters.misc_filters.filters.identified.option, 'false');
    selected.pickUnid = false;
    assert.equal((await queryFor(selected)).filters.misc_filters.filters.identified.option, 'true');
  }
  assert.equal(catalogCalls, 0, 'known PoE 1 maps need no catalog request');
  c.paintPriceOverlay = oldPaint;
  const viper = c.parsePoeItem('Item Class: Skill Gems\nRarity: Gem\nViper Strike of the Mamba\n--------\nLevel: 21 (Max)\nQuality: +20%\n--------\nCorrupted');
  const viperQuery = await queryFor(viper);
  assert.deepEqual(viperQuery.type,{option:'Viper Strike',discriminator:'alt_x'});
  assert.equal(viperQuery.filters.misc_filters.filters.gem_level.min,21);
  assert.equal(viperQuery.filters.misc_filters.filters.corrupted.option,'true');
  const vaal = c.parsePoeItem('Item Class: Skill Gems\nRarity: Gem\nFireball of Radiation\n--------\nVaal Fireball\n--------\nLevel: 20 (Max)');
  assert.deepEqual((await queryFor(vaal)).type,{option:'Vaal Fireball',discriminator:'alt_x'});
  const twisted = c.parsePoeItem('Item Class: Maps\nRarity: Unique\nTwisted Distant Memory\nMap\n--------\nMap Tier: 16');
  const mapQuery = await queryFor(twisted);
  assert.deepEqual(mapQuery.type,{option:'Map',discriminator:'map'});
  assert.deepEqual(mapQuery.name,{option:'Twisted Distant Memory',discriminator:'map'});
  assert.equal(catalogCalls,1,'PoE 1 catalog is shared across searches');
  const blueprint = c.parsePoeItem('Item Class: Blueprints\nRarity: Normal\nBlueprint: Bunker\n--------\nWings Revealed: 1/4');
  const blueprintQuery = await queryFor(blueprint);
  assert.equal(blueprintQuery.type,'Blueprint: Bunker');
  assert.deepEqual(blueprintQuery.filters.heist_filters.filters,{heist_wings:{min:1},heist_max_wings:{min:4}});
  const magicBlueprint = c.parsePoeItem('Item Class: Blueprints\nRarity: Magic\nFecund Blueprint: Bunker of Giants\n--------\nArea Level: 83\nWings Revealed: 1/4\nEscape Routes Revealed: 1/8\nReward Rooms Revealed: 3/28\nRequires Perception (Level 4)\nItem Rarity: +32% (augmented)');
  assert.equal(magicBlueprint.name,'Fecund Blueprint: Bunker of Giants');
  assert.equal(magicBlueprint.baseType,'Blueprint: Bunker');
  const magicBlueprintQuery = await queryFor(magicBlueprint);
  assert.equal(magicBlueprintQuery.type,'Blueprint: Bunker');
  assert.deepEqual(magicBlueprintQuery.filters.heist_filters.filters,blueprintQuery.filters.heist_filters.filters);
  const namedBlueprint = c.parsePoeItem("Item Class: Blueprints\nRarity: Magic\nFecund Blueprint: Smuggler's Den of Giants\n--------\nWings Revealed: 2/3");
  assert.equal((await queryFor(namedBlueprint)).type,"Blueprint: Smuggler's Den");
  const levelCluster = c.parsePoeItem('Item Class: Jewels\nRarity: Normal\nLarge Cluster Jewel\n--------\nItem Level: 84\n--------\nAdds 8 Passive Skills (enchant)');
  assert.match(c.overlayPropsHtml({id:''}, levelCluster), /Item level[\s\S]*?value="84"/);
  assert.equal((await queryFor(levelCluster)).filters.misc_filters?.filters.ilvl, undefined);
  levelCluster.pickIlvl = true;
  levelCluster.wantIlvl = 86;
  assert.equal((await queryFor(levelCluster)).filters.misc_filters.filters.ilvl.min, 86);
  assert.equal(c.ilvlFilterState({...levelCluster,rarity:'Unique',name:'Voices'}), null);
  run('state.activeGame="poe2";');
  assert.equal(c.ilvlFilterState(levelCluster), null);
  assert.equal(c.socketSearchCount({className:'Expedition Logbooks',pickRunes:3}), 3);
  run('state.activeGame="poe1";');
  const logbook = c.parsePoeItem('Item Class: Expedition Logbooks\nRarity: Normal\nExpedition Logbook\n--------\nItem Level: 69\n--------\nBlack Scythe Mercenaries\nDruids of the Broken Circle\nKnights of the Sun\nOrder of the Chalice');
  assert.equal(logbook.props.factions.length,4);
  logbook.pickFaction = 'Order of the Chalice';
  assert.ok((await queryFor(logbook)).stats[0].filters.some(row => row.id === 'pseudo.pseudo_logbook_faction_order'));
  c.logbook = {...logbook,id:'test-logbook',pickRunes:6,pickLinks:6};
  run('ui.inspect={dropId:logbook.id,drop:logbook};');
  c.paintPriceOverlay = () => {};
  c.handleOverlayClick({pickDrop:c.logbook.id,pickFaction:'Druids of the Broken Circle'});
  let bookQuery = await queryFor(c.logbook);
  assert.equal(bookQuery.stats[0].type,'and');
  assert.deepEqual(bookQuery.stats[0].filters.map(row=>row.id),['pseudo.pseudo_logbook_faction_druids','pseudo.pseudo_logbook_faction_order']);
  assert.equal(bookQuery.filters.socket_filters,undefined);
  assert.doesNotMatch(c.overlayPropsHtml({id:''}, c.logbook), /data-pick-(runes|links)-toggle/);
  assert.equal((c.overlayLogbookFactionsHtml({id:''}, c.logbook).match(/aria-pressed="true"/g) || []).length,2);
  c.handleOverlayClick({pickDrop:c.logbook.id,pickFaction:'Order of the Chalice'});
  bookQuery = await queryFor(c.logbook);
  assert.deepEqual(bookQuery.stats[0].filters.map(row=>row.id),['pseudo.pseudo_logbook_faction_druids']);
  c.handleOverlayClick({pickDrop:c.logbook.id,pickFaction:'Order of the Chalice'});
  run('ui.inspect=null;');
  c.paintPriceOverlay = oldPaint;
  const influenced = {name:'Test Plate',baseType:'Glorious Plate',rarity:'Rare',className:'Body Armours',influences:['shaper','elder'],ignoredInfluences:['elder']};
  assert.deepEqual((await queryFor(influenced)).stats[0].filters.map(row=>row.id),['pseudo.pseudo_has_shaper_influence']);
  const timeless = c.parsePoeItem('Item Class: Jewels\nRarity: Unique\nLethal Pride\nTimeless Jewel\n--------\n{ Unique Modifier }\nCommanded leadership over 14671(10000-18000) warriors under Akoya\nPassives in radius are Conquered by the Karui\nHistoric\n--------\nCorrupted');
  const seedId = 'explicit.pseudo_timeless_jewel_akoya';
  const seedStats = c.buildTradeStatIndex({result:[{id:'explicit',entries:[{
    id:seedId,text:'Commanded leadership over # warriors under Akoya',type:'explicit',
  }]}]});
  const seedRoll = timeless.mods.find(roll => roll.text.includes('Akoya'));
  assert.ok(seedRoll, 'the advanced clipboard retains the seed');
  assert.equal(c.mapRollsToTradeFilters([seedRoll],seedStats,true)[0].max,14671);
  run('state.activeGame="poe2";');
  assert.equal(c.mapRollsToTradeFilters([seedRoll],seedStats,true)[0].max,undefined);
  run('state.activeGame="poe1";');
  c.ensureTradeStats = async () => seedStats;
  assert.ok(!(await queryFor(timeless)).stats[0].filters.some(row=>row.id===seedId));
  const pickedTimeless = {...timeless,rolls:[{...seedRoll,pick:true}]};
  assert.deepEqual((await queryFor(pickedTimeless)).stats[0].filters.find(row=>row.id===seedId)?.value,{min:14671,max:14671});
  const mapHeader = 'Item Class: Maps\nRarity: Rare\nMind Nexus\nMap (Tier 16)\n--------\nMonster Level: 83\n--------\nItem Level: 83\n--------\n';
  const mirageMap = c.parsePoeItem(mapHeader + [
    'Area contains a Breach (implicit)',
    '{ Prefix Modifier "Inhabited" (Tier: 1) }\nArea has increased monster variety',
    '{ Suffix Modifier "of the Mirage" (Tier: 1) }\nArea contains a Mirage',
    '{ Suffix Modifier "of Frogs" (Tier: 1) }\nArea contains 3 additional packs of Frog',
  ].join('\n--------\n'));
  const mapStats = c.buildTradeStatIndex({result:[
    {id:'explicit',entries:[
      {id:'explicit.stat_2436559047',text:'Area contains a Mirage'},
      {id:'explicit.stat_3561450806',text:'Area has increased monster variety'},
      {id:'explicit.stat_2752993899',text:'Area contains # additional packs of Frog'},
    ]},
    {id:'implicit',entries:[{id:'implicit.stat_392469782',text:'Area contains a Breach'}]},
    {id:'enchant',entries:[{id:'enchant.stat_2436559047',text:'Area contains a Mirage'}]},
  ]});
  c.ensureTradeStats = async () => mapStats;
  assert.deepEqual((await queryFor({...mirageMap,rolls:mirageMap.mods})).stats[0].filters,[]);
  const pickedMap = {...mirageMap,rolls:mirageMap.mods.map(roll=>({...roll,pick:true}))};
  const mapFilters = [
    {id:'implicit.stat_392469782',disabled:false},
    {id:'explicit.stat_3561450806',disabled:false},
    {id:'explicit.stat_2436559047',disabled:false},
    {id:'explicit.stat_2752993899',disabled:false,value:{min:3}},
  ];
  assert.deepEqual((await queryFor(pickedMap)).stats[0].filters,mapFilters);
  for (const [text,id] of [['Area contains a Mirage','explicit.stat_2436559047'],
    ['Area contains a Mirage (enchant)','enchant.stat_2436559047']]) {
    const map = c.parsePoeItem(mapHeader + text);
    const rolls = map.mods.map(roll=>({...roll,pick:true}));
    assert.deepEqual((await queryFor({...map,rolls})).stats[0].filters,[{id,disabled:false}]);
  }
  run('state.activeGame="poe2";');
  assert.equal(c.parsePoeItem(mapHeader + 'Area contains a Mirage').mods[0]?.kind,'implicit');
  run('state.activeGame="poe1";');
  c.ensureTradeStats = async () => new Map();
  c.webviewJson = originalWebviewJson;
  console.log('Passed: Ultimatum variants and market confidence, Economy cache, transfigured gems, and unique map filters.');
  await c.quoteRolledDrop(null, {name:'Chaos Orb',rarity:'Currency'});
  run('paintPriceOverlay=()=>{}; paintLivePrices=()=>{}; save=()=>{}; state.poe1League="Covens";');
  const requests = [];
  c.tradeFetch = async (...args) => { requests.push(args); return {amount:1,currency:'chaos',listings:2}; };
  run('ui.inspect={dropId:"currency-test",drop:{id:"currency-test",name:"Chaos Orb",rarity:"Currency",className:"Stackable Currency"}};');
  c.handleOverlayClick({quoteDrop:'currency-test',quoteLog:''});
  run('overlayBarHtml=()=>""; dropIconHtml=()=>""; itemIconHtml=()=>"";');
  const resultHtml = c.priceOverlayHtml(null,run('inspectTarget().drop'));
  assert.doesNotMatch(resultHtml,/data-quote-drop|poe\.watch|poe\.ninja/);
  assert.equal(requests.length,0,'general items do not have a trade request path');
  run('ensureTradeStats=async()=>({}); ui.inspect={dropId:"viscera-test",drop:{id:"viscera-test",name:"Skeletal Warrior\'s Leg",rarity:"Rare",className:"Viscera",visceraSlot:"Lower Limb"}};');
  c.handleOverlayClick({quoteDrop:'viscera-test',quoteLog:''});
  c.handleOverlayClick({quoteDrop:'viscera-test',quoteLog:''});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length,1,'Viscera still sends one manual trade request');
  assert.equal(requests[0][4].category,'viscera.leg');
  assert.equal(requests[0][4].exchange,undefined);
  assert.equal(run('inspectTarget().drop.quoting'),undefined);
  await c.quoteRolledDrop(null, {...viper, id:'viper-test', manualQuoteRequested:true});
  assert.equal(requests.length,2);
  assert.equal(requests[1][4].typeLine,'Viper Strike');
  assert.ok(requests[1][4].filters.some(row=>row.id==='trade.discriminator' && row.option==='alt_x'));
  await c.quoteRolledDrop(null, {...ultimatum, id:'ultimatum-test', manualQuoteRequested:true});
  assert.equal(requests.length,3);
  assert.ok(requests[2][4].filters.some(row=>row.id==='ultimatum.sacrifice_quantity' && row.min===1));
  assert.ok(requests[2][4].filters.some(row=>row.id==='ultimatum.ultimatum_input' && row.option==='Fracturing Orb'));
  assert.ok(requests[2][4].filters.some(row=>row.id==='ultimatum.ultimatum_reward' && row.option==='DoubleCurrency'));
  assert.ok(!requests[2][4].filters.some(row=>row.id==='ultimatum.ultimatum_challenge'));
  await c.quoteRolledDrop(null, {...magicBlueprint, id:'magic-blueprint-test', manualQuoteRequested:true});
  assert.equal(requests.length,4);
  assert.equal(requests[3][4].typeLine,'Blueprint: Bunker');
  assert.equal(requests[3][4].category,'heistmission.blueprint');
  assert.ok(requests[3][4].filters.some(row=>row.id==='heist.heist_wings' && row.min===1));
  assert.ok(requests[3][4].filters.some(row=>row.id==='heist.heist_max_wings' && row.min===4));
  await c.quoteRolledDrop(null, {...levelCluster,id:'cluster-level-test',manualQuoteRequested:true});
  assert.equal(requests.at(-1)[4].ilvlMin, 86);
  await c.quoteRolledDrop(null, {...c.logbook,manualQuoteRequested:true});
  const logbookRequest = requests.at(-1)[4];
  assert.deepEqual(Array.from(logbookRequest.filters, row=>row.id),['pseudo.pseudo_logbook_faction_druids','pseudo.pseudo_logbook_faction_order']);
  assert.equal(logbookRequest.runeSockets,undefined);
  assert.equal(logbookRequest.links,undefined);
  c.ensureTradeStats = async () => seedStats;
  await c.quoteRolledDrop(null, {...pickedTimeless,id:'timeless-seed-test',manualQuoteRequested:true});
  const seedRequest = requests.at(-1)[4].filters.find(row=>row.id===seedId);
  assert.deepEqual({...seedRequest},{id:seedId,min:14671,max:14671});
  c.ensureTradeStats = async () => mapStats;
  await c.quoteRolledDrop(null, {...pickedMap,id:'mirage-map-test',manualQuoteRequested:true});
  const mapRequest = requests.at(-1)[4];
  assert.equal(mapRequest.game,'poe1');
  assert.deepEqual(Array.from(mapRequest.filters.filter(row=>/^(explicit|implicit)\./.test(row.id)),row=>({...row})),[
    {id:'implicit.stat_392469782'},
    {id:'explicit.stat_3561450806'},
    {id:'explicit.stat_2436559047'},
    {id:'explicit.stat_2752993899',min:3},
  ]);
  c.ensureTradeStats = async () => rarityStats;
  await c.quoteRolledDrop(null, {...rarityItem,rolls:rarityRolls,id:'double-rarity-test',manualQuoteRequested:true});
  assert.deepEqual(Array.from(requests.at(-1)[4].filters,row=>({...row})),[
    {id:slainRarityStat.id,min:60},
    {id:'pseudo.pseudo_increased_rarity',min:50},
    {id:'misc.fractured_item:true'},
  ]);
  c.exaltedFeed = {
    core: {primary:'chaos',rates:{divine:0.004408}},
    items: [{id:'exalted',name:'Exalted Orb',detailsId:'exalted-orb'}],
    lines: [{id:'exalted',primaryValue:0.9024}],
  };
  run('takePoe1Lines(exaltedFeed, "Currency", false);');
  const exalted = {id:'exalted-test',name:'Exalted Orb',rarity:'Currency',qty:10,stackMax:20};
  const rateHtml = c.currencyOverlayHtml(exalted);
  assert.match(rateHtml, /You have, 9\.02 chaos\. Show in Divines/);
  assert.match(rateHtml, /Stack, 18 chaos\. Show in Divines/);
  const largeStack = c.currencyOverlayHtml({...exalted,qty:300});
  assert.match(largeStack, /You have, 1\.19 divine\. Show in Chaos/);
  assert.match(largeStack, /Stack, 18 chaos\. Show in Divines/);
  run('poe1Prices.tables.DivinationCard.push({name:"The Apothecary",amount:10025,unit:"chaos",listings:10});');
  const apothecary = c.currencyOverlayHtml({id:'apothecary-test',name:'The Apothecary',rarity:'Divination Card'});
  assert.match(apothecary, /You have, 44\.2 divine\. Show in Chaos/);
  assert.match(c.poe1ExchangeValueHtml(0.5,'divine'), /113c/);
  assert.match(c.poe1ExchangeValueHtml(run('poe1Prices.chaosPerDivine'),'chaos'), /1\.0d/);
  run('state.poe1League="Standard";');
  assert.doesNotMatch(c.currencyOverlayHtml(exalted), /You have, 9\.02 chaos/);
  run('state.poe1League="Covens"; ui.econChart=poe1Prices.tables.Currency[0];');
  const chart = { innerHTML: '' };
  c.document.getElementById = id => id === 'econ-chart-body' ? chart : null;
  const historyRequests = [];
  c.ninjaFetch = async path => {
    historyRequests.push(path);
    return {pairs:[{id:'chaos',history:[]},{id:'divine',history:[
      {timestamp:'2026-11-18T00:00:00Z',rate:0.004275},
      {timestamp:'2026-11-17T00:00:00Z',rate:null},
      {timestamp:'2026-11-16T00:00:00Z',rate:0.004408},
    ]}]};
  };
  assert.match(c.econTrendHtml({data:[null,0],change:0}), />—</);
  assert.match(c.econTrendHtml({data:[0,0],change:0}), />0%</);
  await Promise.all([c.fillEconChart(),c.fillEconChart()]);
  assert.deepEqual(historyRequests,['/poe1/api/economy/exchange/current/details?league=Covens&type=Currency&id=exalted-orb']);
  assert.match(chart.innerHTML,/Divine Orb exchange history[\s\S]*<path d="M[^"]+L/);
  assert.doesNotMatch(chart.innerHTML,/Chaos Orb exchange history/);
  run('state.activeGame="poe2";');
  await c.fillEconChart();
  assert.equal(historyRequests.length,1,'PoE 2 exchange history keeps its existing behavior');
  run('state.activeGame="poe1"; ui.econChart=null;');
  run('window.chrome=undefined; state.poe1League="Covens"; state.poe1IgnoredWealth=[];');
  let calls = 0;
  c.fetch = async () => { calls++; return {ok:true,json:async()=>({items:[]})}; };
  await Promise.all([c.loadPoe1Watch('Covens'),c.loadPoe1Watch('Covens')]);
  await c.loadPoe1Watch('Covens');
  assert.equal(calls,3,'only one request per feed within cache period');
  c.fetch = async () => { throw Error('offline'); };
  const failed = await c.loadPoe1Watch('Offline');
  assert.equal(failed.partial,true);
  assert.equal(failed.data.filter(Boolean).length,0);
  console.log('Passed: provider precedence, exchange priority, confidence, gem variants, exclusions, league/game isolation, manual-only trade, batch cache and offline handling.');
  console.log('Passed: six unidentified unique bases, Fated rings, magic clusters, corrupted jewel implicit and single-category trending.');
  if (process.argv.includes('--preview')) {
    run('window.chrome=undefined; itemIconHtml=()=>""; publishWealthLive=()=>{}; queuePoe1Tabs=()=>{}; askPoe1Session=()=>{}; poe1Prices.fetchedAt=Date.now(); poe1Prices.status="ready";');
    run('ui.wealth={league:"Covens",slots:[{name:"The Test",count:12,stash:"1",stashName:"Cards",frameType:6},{name:"Fireball",count:2,stash:"2",stashName:"Gems",frameType:4,gemLevel:20,gemQuality:20},{name:"Unknown item",count:1,stash:"3",stashName:"Other"}],poe1Tabs:[],find:"",stashFilter:"",message:"Synthetic layout preview"};');
    const html = c.renderWealth();
    fs.writeFileSync('dist/wealth-layout-preview.html', '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="../styles.css"><body style="padding:24px;background:#101214"><main>'+html+'</main></body>');
  }
  c.requestAnimationFrame = callback => callback();
  c.render = () => c.rememberCompanionView();
  run('state.activeGame="poe1"; ui.view="wealth"; rememberCompanionView(); state.activeGame="poe2"; ui.view="econ"; rememberCompanionView();');
  run('state.activeGame="poe1"; ui.view="econ";');
  c.handleAppHotkey({action:'open-last-view'});
  assert.equal(run('ui.view'),'wealth');
  c.handleAppHotkey({action:'open-settings'});
  assert.equal(run('ui.view'),'settings');
  run('state.activeGame="poe2"; ui.view="dash";');
  c.handleAppHotkey({action:'open-last-view'});
  assert.equal(run('ui.view'),'econ');
  c.publishWealthLive = () => {};
  c.schedulePoe1StashRetry = () => {};
  run('state.activeGame="poe1"; ui.view="wealth"; poe1Prices.attemptLeague="Standard";');
  c.onChange({target:{id:'wealth-poe1-league',value:'Standard'}});
  assert.equal(c.wealthDraft().league,'Standard');
  assert.equal(c.poe1PricesDue('Standard'),true);
  c.onChange({target:{id:'league-input',value:'Covens'}});
  assert.equal(c.wealthDraft().league,'Covens');
})().catch(e=>{console.error(e);process.exitCode=1});
