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
c.document.body = { classList: { toggle(key, value) { c[key] = value; } }, style: {} };
c.document.querySelectorAll = () => [];
c.window.chrome = c.chrome = { webview: { postMessage(m) { c.message = m; } } };
run('save=()=>{};state.activeGame="poe2";state.appScale=.85;setPoe2UiScale("1.15")');
assert.equal(c.message.poe2Zoom,1.15);
assert.equal(c.message.scale,1.1);
assert.equal(c['poe2-companion'],true);
assert.equal(run('poe2UiScale(2)'),1.25);
assert.equal(run('poe2UiScale(0)'),.9);
assert.match(run('renderSettings()'),/Text and interface/);
assert.match(run('renderSettings()'),/data-cards-only[^>]*>Switch to Cards only/);
assert.match(run('renderWealth()'),/Account lookup is a work in progress/);
run('wealthDraft().setupAt=2');
assert.match(run('renderWealthSetup()'),/public[\s\S]*~price 99 waystone-3[\s\S]*Read tabs/);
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
run('state.activeGame="poe1"; state.poe1League="Covens"; poe1Prices.league="Covens"; poe1Prices.history={"UniqueWeapons:7":sample}; syncAppScale()');
const before=run('JSON.stringify(state)');
run('setPoe2UiScale(.95)');
assert.equal(run('JSON.stringify(state)'),before);
assert.equal(c['poe2-companion'],false);
assert.equal(JSON.stringify(c.message),'{"type":"app-scale","scale":0.85}');
assert.equal(run('sparkFromLine({}).change'),0);
const legacy=run('econRowHtml(fixture)');
assert.match(legacy,/7-day trend/);
assert.match(legacy,/League history in exalted/);
assert.doesNotMatch(legacy,/poe2-|chart compares|3 samples|7-day overview/);
assert.doesNotMatch(run('renderWealth()+renderWealthSetup()'),/work in progress|Read tabs<\/b>|wealth-lookup-note/);
assert.match(run('renderSettings()'),/Main window/);
assert.doesNotMatch(run('renderSettings()'),/Text and interface/);
assert.doesNotMatch(run('renderSettings()'),/data-cards-only/);
console.log('PASS PoE 2 trend windows, evidence, Wealth and scale, plus PoE 1 isolation');
