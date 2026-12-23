const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const c = vm.createContext({ console, URL, URLSearchParams, Map, Set, Date, performance,
  window: { addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} },
  document: { addEventListener() {}, getElementById() { return { dataset: {}, addEventListener() {} }; } },
  setTimeout() {}, clearTimeout() {}, setInterval() {} });
const appSource = require("./page-source.cjs").sse;
let source = appSource;
source = source.slice(0, source.indexOf('document.addEventListener("click", onClick)')) +
  source.slice(source.indexOf('function ninjaCurrencyPrice'), source.indexOf('window.chrome?.webview?.addEventListener("message", event =>'));
vm.runInContext(fs.readFileSync('bosses.js', 'utf8'), c);
vm.runInContext(source.replace(/^applyTheme\(.*?\);$/m, ''), c);
const run = text => vm.runInContext(text, c);
c.document.body = { classList: { toggle(key, value) { c[key] = value; } }, style: {} };
c.document.querySelectorAll = () => [];
c.window.chrome = c.chrome = { webview: { postMessage(m) { c.message = m; } } };
run('save=()=>{};state.activeGame="poe2";state.appScale=.85;setPoe2UiScale("1.15")');
assert.equal(c.message.poe2Zoom,1.15);
assert.equal(c.message.scale,1.265);
run('state.overlayScale=.8;state.poe2CardsWindow={width:1600,height:900}');
for (const [percent,frame] of [[90,.99],[95,1.045],[100,1.1],[105,1.155],[110,1.21],[115,1.265],[120,1.32],[125,1.375],[100,1.1]]) {
  run('setPoe2UiScale('+percent/100+')');
  assert.equal(c.message.scale,frame,'native window at '+percent+'%');
  assert.equal(c.message.poe2Zoom,percent/100,'content at '+percent+'%');
}
assert.equal(run('state.overlayScale'),.8);
assert.equal(run('state.appScale'),.85);
assert.equal(run('JSON.stringify(state.poe2CardsWindow)'),'{"width":1600,"height":900}');
run('state.poe2UiScale=1.2;syncAppScale()');
assert.equal(c.message.scale,1.32,'restore on opening the app');
const cardsOnly=vm.createContext({standaloneBeta:true});
for (const name of ['syncAppScale','setPoe2UiScale']) {
  const start=source.indexOf('function '+name+'(');
  vm.runInContext(source.slice(start,source.indexOf('\n}',start)+2),cardsOnly);
}
cardsOnly.syncAppScale();
cardsOnly.setPoe2UiScale(1.1);
assert.equal(c['poe2-companion'],true);
assert.equal(run('poe2UiScale(2)'),1.25);
assert.equal(run('poe2UiScale(0)'),.9);
assert.match(run('renderSettings()'),/Window and text/);
assert.match(run('renderSettings()'),/data-cards-only[^>]*>Switch to Cards only/);
// PoE 2 has no Dashboard or Wealth page. A saved one opens Economy, and PoE 1 keeps its own.
for (const view of ['dash','wealth']) {
  run('state.lastCompanionViews={poe1:"wealth",poe2:"'+view+'"}');
  assert.equal(run('lastCompanionView()'),'econ');
  run('state.activeGame="poe1"');
  assert.equal(run('lastCompanionView()'),'wealth');
  run('state.activeGame="poe2"');
}
run('delete state.lastCompanionViews');
const page=fs.readFileSync('index.html','utf8');
assert.doesNotMatch(page,/data-view="dash"|wealth-setup|boss-dialog|log-dialog/);
assert.match(page,/data-view="wealth" type="button" hidden/);
assert.doesNotMatch(appSource,/wealth-ocr|wealth-snapshot|wealth-auto-config|recordBossKill|rankBadgeHtml/);
c.message=null;
run('handleAppHotkey({action:"refresh-wealth"});readWealthTab({auto:true})');
assert.equal(c.message,null,'PoE 2 never asks for a stash');
run(`
  const fixture={kind:'item',type:'UniqueWeapons',name:'Test',ninjaId:7,
    amount:15,unit:'exalted',marketAt:1720000000000,
    ...poe2QuoteInfo({sampleCount:3,listingCount:8,sparkline:{data:[0,-93],totalChange:-93}},true)};
  const sample=[{daysAgo:7,value:100},{daysAgo:0,value:15}];
  prices.history={'UniqueWeapons:7':sample};
  ui.econChart=fixture;
`);
const row=run('econRowHtml(fixture)');
assert.match(row,/7d[\s\S]*-93%/);
assert.match(row,/poe\.ninja · recorded .*3 samples · 8 listings · Low confidence/);
assert.match(row,/first and last available prices[\s\S]*2 points[\s\S]*-85%/);
assert.equal(run('poe2QuoteLabel({kind:"item",...poe2QuoteInfo({},true)})'),'poe.ninja');
assert.equal(run('poe2QuoteLabel({sampleCount:null,kind:"item",listings:0})'),'poe.ninja');
assert.match(run('poe2QuoteLabel(poe2QuoteInfo({sampleCount:0}))'),/0 samples/);
assert.match(run('econTrendHtml(poe2QuoteInfo({sparkline:{data:[1,2]}}).spark)'),/No reported/);
assert.equal(run('historySvg([{daysAgo:1,value:null},sample[1]],"exalted")'),'');
assert.equal(run('compactPriceTables({a:[fixture]}).a[0].sampleCount'),3);
const listingRows = 'overlayOffersHtml({quote:{offers:[{amount:1,currency:"regal"},{amount:1,currency:"alchemy"},{amount:1.25,currency:"exalted"}]}})';
const offers = run(listingRows);
const pendingListing = '({quoting:true,quote:{unit:"regal",amount:1,listings:200,offers:Array(10).fill({amount:1,currency:"regal"})}})';
assert.equal(run('overlayOffersHtml('+pendingListing+')'),'','No partial listing panel');
assert.match(run('overlayQuoteHtml('+pendingListing+')'),/Checking trade/);
assert.match(run('overlayQuoteHtml({...'+pendingListing+',quoting:false})'),/10 of 200 listings/);
const cachedListing = 'overlayQuoteHtml({quote:{...'+pendingListing+'.quote,cachedAt:Date.now()-35000}})';
assert.match(run(cachedListing),/Cached price · 35s old when displayed[\s\S]*10 of 200 listings · Cached/);
assert.match(offers,/poe2-listings/);
assert.match(offers,/title="1 Regal Orb".*<span>1 Reg<\/span>/);
assert.match(offers,/title="1 Orb of Alchemy".*<span>1 Alch<\/span>/);
assert.match(offers,/title="1.25 Exalted Orb".*<span>1.25 Ex<\/span>/);
run('state.activeGame="poe1"; state.poe1League="Covens"; poe1Prices.league="Covens"; poe1Prices.history={"UniqueWeapons:7":sample}; syncAppScale()');
const before=run('JSON.stringify(state)');
run('setPoe2UiScale(.95)');
assert.equal(run('JSON.stringify(state)'),before);
assert.equal(c['poe2-companion'],false);
assert.doesNotMatch(run(cachedListing),/Cached/);
assert.match(run('overlayOffersHtml('+pendingListing+')'),/price-overlay-offer-table/);
assert.match(run('overlayQuoteHtml('+pendingListing+')'),/Checking trade/);
assert.doesNotMatch(run(listingRows),/poe2-listings/);
assert.match(run(listingRows),/title="1.0 regal".*<span>1.0 regal<\/span>/);
assert.equal(JSON.stringify(c.message),'{"type":"app-scale","scale":0.85}');
assert.equal(run('sparkFromLine({}).change'),0);
const legacy=run('econRowHtml(fixture)');
assert.match(legacy,/7-day trend/);
assert.match(legacy,/League history in exalted/);
assert.doesNotMatch(legacy,/poe2-|chart compares|3 samples|7-day overview/);
assert.doesNotMatch(run('renderWealth()'),/work in progress|Read tabs<\/b>|wealth-lookup-note/);
assert.match(run('renderSettings()'),/Main window/);
assert.doesNotMatch(run('renderSettings()'),/Window and text/);
assert.doesNotMatch(run('renderSettings()'),/data-cards-only/);
console.log('PASS PoE 2 trend windows, evidence, pages and scale, plus PoE 1 isolation');
