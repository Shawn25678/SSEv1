const fs = require('fs'), vm=require('vm'), assert=require('node:assert/strict');
const source=require("./page-source.cjs").sse;
(async()=>{
function fn(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return source.slice(source.slice(start - 6, start) === 'async ' ? start - 6 : start, source.indexOf('\n}', start) + 2);
}
const priceContext=vm.createContext({activeGame:()=>'poe2',prices:{league:'Test',tables:{Currency:[{name:'Exalted Orb',divine:.01}]},fetchedAt:1},NINJA_EXCHANGE:['Currency'],leagueId:()=> 'Test', namesMatch:(a,b)=>a.toLowerCase()===b.toLowerCase(), esc:String,formatWhen:()=> 'now',overlayBarHtml:()=>'<header></header>',dropIconHtml:()=>'',valueHtml:x=>String(x)});
Object.assign(priceContext, {ui:{}, lookupPrice:()=>null, poe1BeastPriceName:()=>'', itemIconHtml:()=>'', currencyNameForUnit:String});
for (const name of ['ninjaCurrencyPrice','currencyLotWorth','currencyLotText','currencyRateCell','currencyOverlayCanConvert']) {
  vm.runInContext(fn(name),priceContext);
}
vm.runInContext(fn('currencyOverlayHtml'),priceContext);
assert.equal(priceContext.ninjaCurrencyPrice('Exalted Orb'),.01);
assert.equal(priceContext.ninjaCurrencyPrice('Missing'),null);
const html=priceContext.currencyOverlayHtml({name:'Exalted Orb',qty:20});
assert.match(html,/0.2/); assert.doesNotMatch(html,/data-quote-drop|data-price-lookup|data-open-trade/);
priceContext.prices.league='Other'; assert.equal(priceContext.ninjaCurrencyPrice('Exalted Orb'),null);
assert.equal(priceContext.currencyLotWorth(1,null,0.0008).text,'0.0008 divine');
const economy=vm.createContext({});
vm.runInContext(fn('dedupeEconItems'),economy);
const normal={name:'Test unique',baseType:'Plate',divine:1,ninjaId:1,listings:20};
const upgraded={...normal,baseType:'Runemastered Plate',divine:10,ninjaId:2};
const deduped=economy.dedupeEconItems([normal,upgraded,{...upgraded,baseType:' Runemastered  Plate ',ninjaId:3,listings:30},{...upgraded,baseType:'Runeforged Plate',ninjaId:4},{...normal,corrupted:true,ninjaId:5}]);
assert.equal(deduped.length,4);
assert.equal(deduped[1].ninjaId,3);
assert.equal(deduped[1].divine,10);
assert.equal(economy.dedupeEconItems([upgraded,{...upgraded,divine:null,listings:100}])[0].divine,10);
vm.runInContext(fn('isBasicCurrency'),economy);
for(const name of ['Divine Orb','Chaos Orb','Exalted Orb']) assert.equal(economy.isBasicCurrency(name),true);
assert.equal(economy.isBasicCurrency('Greater Exalted Orb'),false);
const art={left:400,right:448,top:400,bottom:448,width:48};
const tooltip={style:{},getBoundingClientRect:()=>({width:300,height:200})};
const hover=vm.createContext({window:{innerWidth:1000,innerHeight:800}});
vm.runInContext(fn('placeItemTip'),hover);
const anchor={matches:()=>false,querySelector:()=>({getBoundingClientRect:()=>art}),getBoundingClientRect:()=>({left:0,right:1000,top:300})};
hover.placeItemTip(anchor,tooltip);
assert.equal(tooltip.style.left,'274px');assert.equal(tooltip.style.top,'192px');
art.top=20;art.bottom=68;art.left=0;
hover.placeItemTip(anchor,tooltip);
assert.equal(tooltip.style.left,'8px');assert.equal(tooltip.style.top,'76px');
console.log('Economy duplicates/variant separation and currency/artwork hover checks passed.');

const hotkeyContext=vm.createContext({activeGame:()=>'poe2',state:{hotkeyPrice:'Ctrl+F7',hotkeyHideout:'F6'}});
const notices=[];
hotkeyContext.showToast=message=>notices.push(message);
vm.runInContext(source.slice(source.indexOf('const GAME_HOTKEY_FIELDS'),source.indexOf('function hotkeys(')), hotkeyContext);
for (const name of ['hotkeys','hotkeyMainKey','lockedPriceHotkey','priceHotkeyModifier','normalizeHotkey','validGameHotkey','assignHotkey']) vm.runInContext(fn(name),hotkeyContext);
assert.equal(hotkeyContext.assignHotkey('hideout','Ctrl+F7'),false);
assert.match(notices.at(-1),/already assigned/);
assert.equal(hotkeyContext.state.hotkeyHideout,'F6');
assert.equal(hotkeyContext.assignHotkey('hideout','F8'),true,'The removed drop log frees its key');
assert.equal(hotkeyContext.assignHotkey('hideout','F10'),true);
assert.equal(hotkeyContext.state.hotkeyHideout,'F10');
assert.equal(hotkeyContext.state.hotkeyPrice,'Ctrl+F7');
assert.equal(hotkeyContext.assignHotkey('hideout','Ctrl+C'),false);
console.log('Hideout hotkey rebinding and conflict rejection passed.');

// PoE 2 takes Ctrl, Alt or both for the price overlay. PoE 1 still takes one.
for (const spec of ['Ctrl+Alt+D','Alt+D','Ctrl+D','Ctrl+Alt+F9']) {
  assert.equal(hotkeyContext.assignHotkey('price',spec),true,spec);
  assert.equal(hotkeyContext.hotkeys().price,spec);
}
assert.equal(hotkeyContext.priceHotkeyModifier('Ctrl+Alt+D'),'Ctrl+Alt');
assert.equal(hotkeyContext.assignHotkey('price','Ctrl+Alt+C'),false);
assert.equal(hotkeyContext.validGameHotkey('price','Ctrl+Alt+Shift+D'),false);
assert.equal(hotkeyContext.assignHotkey('hideout','Ctrl+Alt+F9'),false,'taken by the price overlay');
hotkeyContext.activeGame=()=>'poe1';
assert.equal(hotkeyContext.validGameHotkey('price','Ctrl+Alt+D'),false);
assert.equal(hotkeyContext.hotkeys().price,'Ctrl+F9','PoE 1 keeps its own one-key choice');
assert.equal(hotkeyContext.assignHotkey('price','Alt+D'),true);
assert.equal(hotkeyContext.state.poe1HotkeyPrice,'Alt+D');
assert.equal(hotkeyContext.state.hotkeyPrice,'Ctrl+Alt+F9');
console.log('Ctrl+Alt price shortcut for PoE 2 only passed.');

// Standalone mode shares its preferences with the usual installation. Cards
// that have not moved to the game's own save yet must stay as they are.
// A save must never replace the user's other preferences or kill history.
const original = {
  activeGame:'poe1', league:'Test', hotkeyPrice:'Alt+F9', poe2CardsEnabled:false,
  lastCompanionViews:{poe1:'wealth',poe2:'dash'}, poe2Cards:{elapsed:500},
  logs:[{id:'a',at:8,drops:[{qty:2}],uniqueBox:{seed:11}}, {id:'b',notes:'keep'}]
};
let saved = JSON.stringify(original);
const beta = vm.createContext({
  standaloneBeta:true, STORAGE_KEY:'app',
  defaultState:()=>({activeGame:'poe2',logs:[]}),
  localStorage:{getItem:()=>saved,setItem:(key,value)=>{assert.equal(key,'app');saved=value;}}
});
for (const name of ['loadState','save','activeGame']) vm.runInContext(fn(name),beta);
beta.state=beta.loadState();
assert.equal(beta.activeGame(),'poe2');
assert.equal(beta.state.hotkeyPrice,undefined);
beta.state.poe2CardsEnabled=true;
assert.equal(beta.state.poe2Cards.elapsed,500);
assert.equal(beta.state.logs[0].uniqueBox.seed,11);
beta.state.league='Another league';
beta.save();
const expected=structuredClone(original);
expected.poe2CardsBetaEnabled=true;
assert.deepEqual(JSON.parse(saved),expected);
assert.equal(beta.loadState().poe2CardsBetaEnabled,true);
console.log('Cards-only save, legacy pack ownership and normal profile isolation passed.');

// App maintenance is shared with Cards-only. A reset must be confirmed
// by the desktop host. A manual download never accepts a URL from the page.
const sent=[];
const elements={
  'settings-reset-data-btn':{},'settings-check-btn':{},'settings-update-btn':{},
  'update-status':{},toast:{},returnButton:{}
};
Object.assign(beta, {
  window:{chrome:{webview:{postMessage:message=>sent.push({...message})}}},
  document:{getElementById:id=>elements[id],querySelectorAll:()=>[elements['settings-reset-data-btn'],elements.returnButton]},
  APP_VERSION:'1.0.0', updateCache:{at:1,newer:false}, updateCheckPending:null, updateInstalling:false,
  cardsEnabled:()=>false, readCards:async()=>beta.cardBackupSnapshot(beta.state), showToast:text=>sent.push({text}),
  checkAppUpdate:force=>sent.push({check:force}), startAppUpdate:()=>sent.push({install:true})
});
for (const name of ['validateCardProgress','readCardBackup','cardBackupSnapshot','requestLocalReset','handleAppAction','paintUpdatePanel','updateVersionLabel']) vm.runInContext(fn(name),beta);
const click=id=>beta.handleAppAction({id,dataset:{}});
beta.paintUpdatePanel();
assert.equal(elements['settings-update-btn'].hidden,true);
assert.match(elements['update-status'].textContent,/Up to date/);
assert.equal(click('settings-import-btn'),false);
click('settings-update-btn');
click('settings-check-btn');
beta.updateCache={at:2,newer:true,latest:'1.0.1'};
beta.updateCheckPending={};
beta.paintUpdatePanel();
assert.equal(elements['settings-check-btn'].disabled,true);
click('settings-update-btn');
beta.updateCheckPending=null;
beta.paintUpdatePanel();
assert.equal(elements['settings-update-btn'].hidden,false);
assert.match(elements['update-status'].textContent,/1\.0\.1/);
click('settings-update-btn');
beta.updateInstalling=true;
beta.paintUpdatePanel();
assert.equal(elements.returnButton.disabled,true);
assert.equal(elements['settings-reset-data-btn'].disabled,true);
click('settings-reset-data-btn');
beta.updateInstalling=false;
beta.paintUpdatePanel();
assert.equal(elements['settings-reset-data-btn'].disabled,false);
beta.handleAppAction({dataset:{toast:'update-download',url:'ignored'}});
click('settings-reset-data-btn');
await new Promise(setImmediate);
const reset=sent.pop();
assert.equal(reset.type,'reset-local-data');
assert.deepEqual(JSON.parse(reset.cardBackup),{sseCardBackup:1,poe2Cards:{elapsed:500,packs:[{at:8,uniqueBox:{seed:11}}]}});
assert.deepEqual(sent,[{check:true},{install:true},{type:'update-download'}]);
// If the collection can't be read, nothing is cleared.
beta.readCards=async()=>{throw Error('unreadable');};
click('settings-reset-data-btn');
await new Promise(setImmediate);
assert.match(sent.pop().text,/Nothing was cleared/);
assert.equal(sent.length,3);
assert.deepEqual(JSON.parse(saved),expected);
console.log('Cards-only update, retry and desktop reset controls passed.');

// The desktop sends physical pixels. Auto/fitted notifications never replace
// a saved preset. A finished drag persists once without a resize feedback loop.
for (const name of ['cardsWindowRequest','applyCardsWindowSize','receiveCardsWindowSize']) {
  vm.runInContext(fn(name),beta);
}
vm.runInContext("let cardsWindowActual;",beta);
sent.length=0;
beta.applyCardsWindowSize();
assert.deepEqual(sent.pop(),{type:'cards-window-size',width:0,height:0});
for (const [mode,width,height] of [['720',1280,720],['1080',1920,1080],['1440',2560,1440]]) {
  beta.applyCardsWindowSize({mode});
  assert.deepEqual(sent.pop(),{type:'cards-window-size',width,height});
  beta.receiveCardsWindowSize({width:1280,height:680});
  assert.deepEqual(JSON.parse(saved).poe2CardsWindow,{mode,width,height});
}
for (const [width,height] of [[1279,801],[1300,719],[1280.5,720],[Infinity,720],[1280,NaN]]) {
  assert.equal(beta.cardsWindowRequest({mode:'custom',width,height}).mode,'auto');
}
beta.receiveCardsWindowSize({width:1537,height:884,custom:true});
assert.deepEqual(sent,[]);
assert.deepEqual(JSON.parse(saved),{...expected,poe2CardsWindow:{mode:'custom',width:1537,height:884}});
beta.state=beta.loadState();
beta.applyCardsWindowSize();
assert.deepEqual(sent.pop(),{type:'cards-window-size',width:1537,height:884});
beta.standaloneBeta=false;
beta.applyCardsWindowSize({mode:'720'});
beta.receiveCardsWindowSize({width:1300,height:740,custom:true});
assert.equal(beta.state.poe2CardsWindow.width,1537);
assert.deepEqual(sent,[]);
console.log('Standalone window presets, custom dimensions, desktop fit and mode isolation passed.');

})();
