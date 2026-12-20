// Fast, offline checks with no desktop profile. Run from the SSE project root.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const app = fs.readFileSync("app.js", "utf8");
const vault = fs.readFileSync("unique-vault-logic.js","utf8")+"\n"+fs.readFileSync("unique-vault.js", "utf8");
const data = fs.readFileSync("unique-vault-data.js", "utf8");
const ctx = vm.createContext({ window: {}, state: {logs:[], activeGame:"poe2"}, cardCacheReady:()=>true });
vm.runInContext(data, ctx);
vm.runInContext(app.slice(app.indexOf("const CARD_PACK_ODDS"),app.indexOf("const cardRestoreNotice")),ctx);
vm.runInContext(app.slice(app.indexOf("function recordBossKill("), app.indexOf("async function openUniqueVault")), ctx);
const start = app.indexOf("function activeGame()");
vm.runInContext(app.slice(start,app.indexOf("\n}",start)+2),ctx);
vm.runInContext(app.slice(app.indexOf("function ninjaUniqueType("),app.indexOf("function poe1UniqueTablesFor(")),ctx);
vm.runInContext(vault.replace("window.SSEVault = { open, refresh, updateTime };",
  "loadCatalog(); dialog = {isConnected:true}; "+
  "window.test = { setIndex(data){cardArt=data}, catalogue, instantTurns, inventory, reward, pool, finishes, tradeCopies, vaalCopy, vaalOrbs, finishBonus, priceTable, bestItemTable, mirrorTable, card, bloodmoonInk, faceName, holoPalette, lootColour, artFor, artCentre, packCards, collectPack };"), ctx);
const { inventory, reward, pool, packCards, collectPack, artFor } = ctx.window.test;
// Transparent margins and faint shadows should not pull the print off centre.
{
  const img={naturalWidth:8,naturalHeight:4}, pixels=new Uint8ClampedArray(8*4*4);
  const canvas={drawImage(){},getImageData(){return {data:pixels}}};
  ctx.document={createElement:()=>({getContext:()=>canvas})};
  const shift=src=>Array.from(ctx.window.test.artCentre(src,img));
  assert.deepEqual(shift("transparent"),[0,0]);
  pixels[3]=31;
  for(const [x,y] of [[1,1],[2,3]])pixels[(8*y+x)*4+3]=255;
  assert.deepEqual(shift("offset"),[.25,-.125]);
  pixels.fill(255);
  assert.deepEqual(shift("offset"),[.25,-.125]);
  assert.deepEqual(shift("full"),[0,0]);
  delete ctx.document;
}
const {uniqueArt}=require("./import-poe2-data.cjs");
const boots=pool.get("Briarpatch");
const artRow=(art,alt=false)=>({name:"Briarpatch",is_alternate_art:alt,visual_identity:{dds_file:art}});
const gemLink=new Map([["briarpatch","skill.dds"]]);
assert.equal(uniqueArt([boots],[artRow("boots.dds"),artRow("alt.dds",true)],gemLink).get("@Briarpatch"),"boots.dds");
assert(!uniqueArt([boots],[artRow("a.dds"),artRow("b.dds")],gemLink).has("@Briarpatch"));
const asset=key=>"../poe2-items/"+key.repeat(24)+".webp";
const localArt={"Titan Mitts":asset("1"),"Vow of Naoma":asset("2"),"Irradiated Tablet":asset("3")};
ctx.poe2ItemArt=name=>localArt[name]||"";
ctx.lookupIcon=()=>asset("9");
localArt[boots.base]=asset("6");
assert.equal(artFor(boots).src,asset("6"));
ctx.lookupIcon=()=>"";
assert.equal(artFor(pool.get("Caged_Mammoth")).src,asset("1"));
assert.equal(artFor(pool.get("Vow_of_Noama")).src,asset("2"));
const tablet=artFor(pool.get("Mastered_Domain"));
assert.equal(tablet.src,asset("3"));assert.equal(tablet.base,tablet.src);
localArt["Mastered Domain"]=asset("4");
assert.equal(artFor(pool.get("Mastered_Domain")).src,asset("4"));
localArt["Caged Mammoth"]=asset("5");
assert.equal(artFor(pool.get("Caged_Mammoth")).src,asset("5"));
// Installed art is available before the optional item database, for both
// WebGL texture lookup and the flat card. Invalid keys may never form URLs.
const suite=ctx.window.test;
const lock=suite.catalogue.find(item=>item.id==="currency-hinekoras-lock");
const hero=pool.get("Headhunter");
const bundled="ac".repeat(12);
suite.setIndex({[hero.id]:bundled,[lock.id]:bundled,Caged_Mammoth:"../unexpected"});
assert.equal(artFor(hero).src,"card-art/"+bundled+".webp");
assert.equal(artFor(lock).src,artFor(hero).src);
assert.equal(artFor(pool.get("Caged_Mammoth")).src,asset("5"));
suite.setIndex(null);
const motion={matches:true};
ctx.matchMedia=()=>motion;
assert(suite.instantTurns());
ctx.state.poe2SmoothTurns=true;
assert(!suite.instantTurns());
delete ctx.state.poe2SmoothTurns;
motion.matches=false;
assert(!suite.instantTurns());

// In a staged release verify all mappings against the actual card models.
const dir="desktop/obj/card-media/";
if(fs.existsSync(dir+"resources.props")){
  const bundle=JSON.parse(fs.readFileSync(dir+"index.json","utf8"));
  const promo=suite.catalogue.find(item=>item.id==="The_Double_Resin");
  const imported=suite.catalogue.filter(item=>item!==promo);
  assert.equal(Object.keys(bundle).length,imported.length);
  vm.runInContext(fs.readFileSync("rank-coins/resin.js","utf8"),ctx);
  assert.equal(ctx.window.SSEResin,"data:image/webp;base64,"+fs.readFileSync(dir+bundle.Revered_Resin+".webp","base64"));
  assert.equal(decodeURIComponent(artFor(promo).src).match(/<image /g).length,2);
  vm.runInContext(fs.readFileSync("rank-coins/sixty-seven.js","utf8"),ctx);
  for(const name of ["front","level","left","back"])assert(ctx.window.SSEJesterArt[name].startsWith("data:image/webp;base64,"));
  suite.setIndex(bundle);
  for(const item of imported){
    const file=bundle[item.id]+".webp";
    assert.equal(artFor(item).src,"card-art/"+file,item.id);
    assert.equal(require("node:crypto").createHash("sha256").update(fs.readFileSync(dir+file)).digest("hex").slice(0,24),bundle[item.id]);
  }
  suite.setIndex(null);
  const entries=fs.readFileSync(dir+"resources.props","utf8");
  assert.deepEqual([...entries.matchAll(/LogicalName="cards\.AlertSound(\d+)\.wav"/g)].map(m=>+m[1]),[1,2,3,6]);
  assert(entries.includes('LogicalName="www.rank-coins.currency-pack.js"'));
  assert(fs.existsSync("rank-coins/mirror.js"));
}
assert.equal(ctx.window.SSEUniqueCatalog.length,pool.size);
assert.equal(pool.size,526);
// Match tools/import-poe2-data.cjs, which reads the final assignment as JSON.
const exported = JSON.parse(data.split("window.SSEUniqueCatalog = ")[1].trim().replace(/;$/, ""));
assert.deepEqual(exported.map(x=>x.id),[...pool.keys()]);
const prints = ctx.window.SSECardEdition;
assert.deepEqual(Object.keys(prints).sort(), [...pool.keys()].sort());
assert.equal(new Set(Object.values(prints).map(x=>x.mark)).size,pool.size);
for (const p of Object.values(prints)) {
  assert.match(p.mark,/^\d{3}$/);
  assert.equal(typeof p.lore,"string");
  assert.ok(p.type && p.faction);
}
for (const [id,item] of pool) {
  assert.ok(id && item.base && item.name && item.type && item.mods.length);
  assert.ok(item.mods.every(line=>typeof line === "string" && line.trim()));
}
assert.equal([...pool.values()].filter(x=>x.name==="Voices").length,1);
assert.equal([...pool.values()].filter(x=>x.name==="Grand Spectrum").length,3);
assert.ok(pool.get("Apron_of_Emiran").mods.includes("Bleeding you inflict is Aggravated"));

// Only reserved tickets in the original Special interval can award gold.
const bins = [["holo",991],["holo",9],["standard",9000]];
let bucket = 0;
for (const [name,weight] of bins) {
  const firstSeed = Math.ceil(bucket*2**32/10000);
  bucket += weight;
  const lastSeed = Math.ceil(bucket*2**32/10000)-1;
  for (const seed of [firstSeed,lastSeed]) {
    const box = reward(seed);
    assert.equal(box.finish,name);
    assert.equal(box.foil,seed/2**32 < .1);
    assert.equal(box.item,reward(seed).item);
  }
}
assert.equal(bucket,10000);
// An unopened roll in the former Shiny interval becomes an ordinary Holofoil.
for(const ticket of [950,965,989]) {
  const seed=Math.ceil(ticket*2**32/10000);
  assert.equal(packCards(seed).at(-1).finish,"holo");
  assert.equal(reward(Math.ceil(seed/2),.05).finish,"holo");
}
assert.deepEqual(Array.from(ctx.window.test.finishes,({id,weight})=>[id,weight]),
  [["standard",9000],["holo",991],["gold",9],["corrupted",0],["vampire",0]]);
assert.deepEqual(Array.from(ctx.window.test.finishes,f=>f.name),
  ["Standard","Holofoil","Special Holofoil","Corrupted Foil","Vampire Foil"]);
assert.doesNotMatch(vault,/uv-tier|data-print="reverse"|Reverse Holo|Hyper Rare/);
const oldCopies = [
  {uniqueBox:{seed:0,item:"Apron_of_Emiran",foil:true}},
  {uniqueBox:{seed:0,item:"Apron_of_Emiran",foil:false}},
  {uniqueBox:{seed:0,item:"Apron_of_Emiran",foil:true,finish:"unknown"}}
];
const legacyBefore = JSON.stringify(oldCopies);
const apronCount = rows=>inventory(rows).counts.get("Apron_of_Emiran");
assert.equal(apronCount(oldCopies).best,1);
assert.equal(apronCount(oldCopies).versions,3);
assert.equal(JSON.stringify(oldCopies),legacyBefore);
const plusGold = [...oldCopies,{uniqueBox:{seed:1,item:"Apron_of_Emiran",foil:true,finish:"gold"}}];
const copies = apronCount(JSON.parse(JSON.stringify(plusGold)));
assert.equal(copies.best,2);
assert.equal(copies.versions,7);
for (const [finish,best] of [["full",1],["illustration",1],["special",1],["reverse",1],["shiny",1],["gold",2]]) {
  const rows=[{uniqueBox:{seed:0,item:"Apron_of_Emiran",foil:true,finish}}];
  const saved=JSON.stringify(rows);
  assert.equal(apronCount(rows).best,best);
  assert.equal(apronCount(rows).versions,1<<best);
  assert.equal(JSON.stringify(rows),saved);
}
assert.equal(copies.foil,3);
assert.equal(copies.copies,4);
assert.equal(inventory(plusGold).foils,1);
const css = fs.readFileSync("unique-vault.css","utf8");
const desktop = fs.readFileSync("desktop/Program.cs","utf8");
for (const side of ["left","middle","right"]) {
  const header = "item-header-unique-"+side+".png";
  assert.ok(fs.existsSync("art/"+header) && css.includes(header) && desktop.includes(header));
}
// The title art is the top edge, including on the non-WebGL renderer.
assert.doesNotMatch(vault,/setNameplates|--uv-\w+-plate/);
assert.doesNotMatch(css,/--plate:|\.uv-crown span::after/);
const crown=css.match(/\.uv-card \.uv-crown\s*\{([^}]+)\}/)[1];
assert.match(crown,/inset:0 0 auto/);
assert.match(crown,/height:var\(--header-height\)/);
const headerRule=css.match(/\.uv-crown::before\s*\{([^}]+)\}/)[1];
assert.match(headerRule,/inset:0/);
// All three pieces, including the bottom centre, stay visible at every tilt.
assert.doesNotMatch(headerRule,/\bmask(?:-image)?\s*:/);
assert.doesNotMatch(css,/\.uv-crown(?: span)?\s*\{[^}]*var\(--p[xy]\)/);
for(const side of ["left","right","middle"])assert.ok(headerRule.includes("item-header-unique-"+side+".png"));
for(const id of ["standard","holo","gold","ember"]){
  const file="unique-vault-"+id+".webp";
  assert.ok(css.includes(file)&&desktop.includes(file)&&fs.existsSync("art/"+file));
}
assert.match(css,/uv-stone-reflection/);
// The factionless 386 foil also needs the moving metal on all three labels.
assert.match(css,/\[data-print="holo"\]\[data-faction="neutral"\] \.uv-credit\s*\{--metal-ink:#9ec9fa/);
assert.match(css,/\[data-print="corrupted"\]\[data-faction="neutral"\] \.uv-credit\s*\{--metal-ink:#d72421/);
assert.match(css,/\[data-print="standard"\]\[data-faction="neutral"\] \.uv-credit\s*\{--metal-ink:/);
assert.match(css,/--reflection:calc\(var\(--px\)[^;]*var\(--py\)/);
assert.match(css,/\.uv-affiliation>span:last-child,\.uv-number,\.uv-setline\)\s*\{[^}]*var\(--reflection\)[^}]*background-clip:text/);
assert.doesNotMatch(css,/data-print="shiny"/);
// The WebGL layer and the fallback share the same opening. Keep their
// native dimensions so clipping never stretches the inventory sprite.
const stock=css.match(/\.uv-card\s*\{([^}]*--header-height:[^}]+)\}/)[1];
assert.match(stock,/--header-height:\s*16%/);
assert.match(stock,/--art-edge:\s*[1-9][\d.]*cqw/);
const foilSheet=css.match(/\.uv-engrave,#unique-vault \.uv-card \.uv-prism\s*\{([^}]+)\}/)[1];
assert.match(foilSheet,/inset:\s*0;/);
assert.match(foilSheet,/clip-path:inset\(var\(--header-height\) var\(--art-edge\) var\(--art-edge\)\)/);
// The print and the normal item share a relief mesh. The foil grain stays
// on the sheet while the item is projected through its own UV coordinates.
const pressSource=vault.slice(vault.indexOf("function foilPress()"),vault.indexOf("function applyPrints("));
const ordinarySource=vault.slice(vault.indexOf("function makeSurface()"));
for(const renderer of [ordinarySource,pressSource]){
  assert.ok(renderer.includes("${itemMesh}"));
  assert.match(renderer,/\bturnItem\(/);
}
assert.match(pressSource,/vec2 uv=gl_FragCoord\.xy\/size/);
assert.match(pressSource,/vec2 a=artUV/);
for(const renderer of [ordinarySource,pressSource])assert.match(renderer,/\bprojectItem\(/);
assert.match(pressSource,/itemScale\(row\.bitmap,slot\.clientWidth,slot\.clientHeight,density\)/);
assert.match(css,/\.uv-card\.uv-printed \.uv-subject\s*\{[^}]*visibility:hidden/);
assert.doesNotMatch(css,/\.uv-film\s*\{[^}]*transform:/);
// Sound 6 adds a one-shot animation to the drop, never a permanent
// print style on an inspected or tilted card.
assert.match(css,/\[data-valuable\]\s+\.uv-turn\s*>\s*\.uv-card\s*\{[^}]*animation:\s*uv-drop-edge[^}]*ease-out;/);
assert.match(css,/\.uv-holder\[data-tilting\]\s+\.uv-turn\s*>\s*span\s*\{[^}]*box-shadow:[^}]*var\(--sx\)\s+var\(--sy\)/);
assert.doesNotMatch(css,/--uv-loot-rim|uv-drop-(?:edge|ink|art|dial)[^;{}]*(?:forwards|infinite)/);
assert.doesNotMatch(vault.slice(vault.indexOf("function paintInspectPrice("),vault.indexOf("async function checkPriceManually(")),/data-valuable|lightLoot/);
// A stacked Top Loader must fade with the inner sleeve, including when
// motion stops before the pointer leaves the card.
{
  const props=new Map(),attrs=new Set();
  const host={
    style:{get length(){return props.size;},setProperty:(k,v)=>props.set(k,v),removeProperty:k=>props.delete(k)},
    setAttribute:k=>attrs.add(k),hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k)
  };
  let idle;
  const controls={instantTurns:()=>false,performance:{now:()=>1},setTimeout:fn=>idle=fn,clearTimeout:()=>{idle=null;}};
  vm.runInNewContext(vault.slice(vault.indexOf("  const reflectionIdle="),vault.indexOf("  // Load only the requested local currency")),controls);
  for(const leave of [true,false]){
    controls.filmLight(host,leave?-.15:.2,.1);
    assert(attrs.has("data-glint") && Number(props.get("--film-strength"))>0);
    if(leave)controls.dimReflection(host);else idle();
    assert.equal(idle,null);
    assert.equal(attrs.size,0);
    assert.equal(props.size,0,"No position, angle or brightness left behind");
  }
  // Still pointers hold the angle. Only the moving light fades. Leaving
  // the card must restore its original print, including the faction ink.
  const button={querySelector:()=>host,getBoundingClientRect:()=>({left:0,top:0,width:120,height:180})};
  props.set("--ink","#ff4108");
  for(const print of ["holo","gold","standard"]){
    host.dataset={print};
    controls.tilt(button,{clientX:100,clientY:60});
    assert(props.has("--px") && props.has("--ry"));
    assert.equal(idle,null,"Hover has no expiry timer");
    const held=[...props];
    controls.filmLight(host,.14,.07);
    idle();
    assert.deepEqual([...props],held);
    assert(!attrs.has("data-glint"));
    controls.resetTilt(host);
    assert.deepEqual([...props],[["--ink","#ff4108"]]);
  }
  // The pointerout handler runs after the renderer has begun its return.
  // It must not clear the angle for a frame at the edge of the card.
  attrs.add("data-tilting");
  props.set("--ry","11deg");
  controls.resetTilt(host);
  assert.equal(props.get("--ry"),"11deg");
  attrs.delete("data-tilting");
  controls.resetTilt(host);
  assert(!props.has("--ry"));
  assert.match(css,/\.uv-jacket\s*\+\s*\.uv-jacket\[data-fit=loader\] b\s*\{[^}]*opacity:[^;]*var\(--film-strength,0\)/);
}
// A short drag used to tear down the raised art. Exercise the same grip
// across an aborted drag, the back face, and a turn back to the front.
{
  const handlers={},attrs=new Set();
  let nextFrame,back=false,lean,foil;
  const host={
    isConnected:true,style:{setProperty(){},removeProperty(){}},
    setAttribute:k=>attrs.add(k),hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
    addEventListener:(kind,fn)=>handlers[kind]=fn,
    setPointerCapture(){},hasPointerCapture:()=>false,closest:()=>null,querySelector:()=>null,
    getBoundingClientRect:()=>({width:300}),getClientRects:()=>[{}]
  };
  const controls={
    host,back:()=>back,flip:()=>{back=!back;},window:{addEventListener(){},removeEventListener(){}},
    instantTurns:()=>false,reduced:()=>false,clamp01:x=>Math.min(1,Math.max(0,x)),hideHint(){},dimReflection(){},filmLight(){},
    performance:{now:()=>0},requestAnimationFrame:fn=>{nextFrame=fn;},cancelAnimationFrame(){},
    surface:{turn(button,x){assert.equal(button,host);lean=x;},clear(){assert.fail("Lost the live item during a turn");}},
    press:{release(){},turn(panel,pose){assert.equal(panel,host);foil=pose;}}
  };
  vm.runInNewContext(vault.slice(vault.indexOf("  function bindTurn("),vault.indexOf("  function endPack("))+
    vault.slice(vault.indexOf("  function turnCard("),vault.indexOf("  function filmLight("))+
    "bindTurn(host,{back,flip,rotate:angle=>turnCard(host,angle)});",controls);
  const send=(type,x=0)=>handlers[type]({target:host,type,isPrimary:true,pointerId:1,button:0,clientX:x,stopImmediatePropagation(){}});
  send("pointerdown");send("pointermove",42);
  assert(lean>.69 && lean<.72 && !foil.rear);
  send("pointerup",42);nextFrame(250);
  assert(!back && !attrs.has("data-turning") && lean===0 && foil===null);
  send("pointerdown");send("pointermove",126);
  assert(foil.rear && !back);
  send("pointerup",126);nextFrame(250);
  assert(back);
  send("pointerdown");send("pointermove",-126);
  assert(!foil.rear && lean>.69 && back);
  send("pointerup",-126);nextFrame(250);
  assert(!back && foil===null);
}
// Card data retains the item palette, including on older saves.
const {card,holoPalette,lootColour} = ctx.window.test;
assert.equal(lootColour({bonus:true,art:"divine"},0),"#ffffff");
for(const art of ["mirror","hinekoras-lock"]){
  const currency={bonus:true,art};
  // Stored as ordinary currency, rendered using the Mirror finish.
  assert.equal(lootColour(currency,0),lootColour(currency,2));
  assert.notEqual(lootColour(currency,0),"#ffffff");
}
ctx.esc=String;
ctx.document={createElement:()=>({getContext:()=>({measureText:text=>({width:text.length*63})})})};
assert.match(ctx.window.test.finishes[1].note,/Cosmos/);
for(const [name,id,base] of [
  ["Atziri's Splendour","vaal","#ff4108"],["Ezomyte Peak","ezomyte","#7bcaff"],
  ["Kaom's Roots","karui","#94ffb5"],["Crest of Ardura","maraketh","#ffd73a"],
  ["Keeper of the Arc","kalguuran","#477bf4"],["Apron of Emiran","neutral","#ceb681"]
]){
  const item=[...pool.values()].find(entry=>entry.name===name);
  assert.ok(item,name);
  const ink=holoPalette(item);
  assert.equal(ink.id,id);assert.equal(ink.base,base);
  assert.equal(ink.dyes.length,3);
  const vampire=card(item,1,true,"",ctx.window.test.bloodmoonInk);
  assert.ok(vampire.includes('data-faction="bloodmoon"'),name);
  assert.ok(vampire.includes('--ink:#f43132;--ink-low:#300414;--ink-high:#ffe6ad'),name);
  assert.equal(holoPalette(item),ink);
  assert.equal(lootColour(item,1),id==="neutral"?ink.low:ink.base);
  assert.notEqual(lootColour(item,2),lootColour(item,1));
  for(const [rank,finish] of ctx.window.test.finishes.entries()){
    const face=card(item,rank);
    assert.ok(face.includes('data-print="'+finish.id+'"'));
    if(finish.id==="vampire"){
      assert.ok(face.includes('data-faction="bloodmoon"') && face.includes('data-pattern="bloodmoon"'));
      assert.ok(face.includes('<span>VF</span><b>'+prints[item.id].mark+'</b><i>/</i>528'));
      assert.ok(face.includes("Vampire foil") && !face.includes("uv-vaal-seal"));
      continue;
    }
    assert.equal(face.includes('data-pattern="cosmos"'),rank>0);
    const faction=id[0].toUpperCase()+id.slice(1);
    const named=finish.id==="holo" && id!=="neutral";
    assert.equal(ctx.window.test.faceName(item,rank),named?faction+" foil":finish.name);
    if(id!=="neutral")assert.ok(face.includes('class="uv-ensign"></span><span>'+faction+(named?" foil":"")+'</span>'));
    // Corrupted Foils always use the Vaal palette and carry the Vaal seal.
    assert.ok(face.includes('data-faction="'+ink.id+'"'));
    if(finish.id==="corrupted")assert.ok(face.includes('data-ink="corrupt-'+ink.id+'"'));
    assert.equal(face.includes('data-look="ember"'),rank===2);
    assert.equal(face.includes('uv-vaal-seal'),finish.id==="corrupted");
    assert.equal(face.includes('class="uv-corruption">Corrupted Foil'),finish.id==="corrupted");
    assert.ok(face.includes('uv-jewels')&&face.includes('uv-imprint'));
    assert.equal(face.includes("<canvas>"),rank>0);
  }
}
for(const item of pool.values()) {
  const face=card(item,0);
  assert.ok(face.includes('data-collector="'+prints[item.id].mark+'"'),item.id);
  assert.ok(!face.includes("NaNcqw") && !face.includes("undefined"),item.id);
}
assert.equal(holoPalette({name:"Unknown",base:"Ezomyte Peak"}).id,"neutral");
assert.doesNotMatch(vault,/data-v-styles|data-uv-tab|data-uv-set|shineStyles/);
assert.ok(pressSource.includes("if(kind==2)")&&pressSource.includes("fireTime"));
assert.match(ctx.window.test.finishes[2].note,/Ember/);
assert.doesNotMatch(pressSource,/float halo=|float fringe=|face\+=gilt/);
assert.doesNotMatch(vault,/\bstars\s*\(|bright starbursts/);
assert.ok(!css.includes("unique-card-scenes") && !vault.includes("uv-scene-"));
assert.ok(fs.existsSync("art/unique-reveal.png"));
assert.ok(css.includes("art/unique-reveal.png") && desktop.includes('"unique-reveal.png"'));
const reveal = vault.slice(vault.indexOf("  function playOpening("),vault.indexOf("  function inspect("));
assert.ok(reveal.includes("find(\"skip\")") && /\b(?:reduced|effectsOff)\(\)/.test(reveal));
assert.match(vault,/const effectsOff = \(\) => reduced\(\) \|\| lowEffects\(\);/);
assert.doesNotMatch(reveal,/\b(?:save|reward|unseal|testReward)\s*\(|\bstate\.logs\b/);
// Missing collection cards keep their real title before hover or focus.
assert.match(css,/\.uv-checklist \.uv-slot [^{]*\.uv-crown>span[^{]*\{[^}]*-webkit-text-fill-color:currentColor/);
assert.doesNotMatch(css,/content:"\?\?\?"|\.uv-slot:not\([^)]*\) \.uv-crown\s*>?\s*span\s*\{[^}]*(?:display:none|visibility:hidden)/);

const {logs} = ctx.state;
// Recording a kill must never roll for a pack, even on PoE 2.
const random=vm.runInContext("Math.random",ctx);
vm.runInContext("Math.random = () => { throw Error('Unexpected kill roll') }",ctx);
for (const game of ["poe1","poe2"]) {
  ctx.state.activeGame = game;
  const row = {drops:[]};
  ctx.recordBossKill(row);
  assert.equal(logs[0],row);
  assert.equal(row.uniqueBox,undefined);
}
vm.runInContext("Math",ctx).random=random;
assert.equal(inventory(logs).sealed,0);
assert.doesNotMatch(vault,/per boss|per kill/i);
// Old, unopened boss packs still open in order.
const first={drops:[],uniqueBox:{seed:0}},second={drops:[],uniqueBox:{seed:1}};
logs.unshift(second,first);
assert.equal(inventory(logs).sealed,2);
// The shipped collection only accepts earned packs.
assert.doesNotMatch(vault,/testPack|data-v-(?:force|test|replay|sample)|data-uv-watch|run\.test|view\.test/i);
const before=JSON.stringify(logs);
const packRolls={};
for(let n=0;n<10000;n++){
  const seed=Math.floor((n+.5)*2**32/10000), batch=packCards(seed);
  assert.equal(batch.length,10);
  assert.ok(batch.every(c=>pool.has(c.item)));
  assert.ok(batch.slice(0,9).every(c=>!c.foil && c.finish==="standard"));
  const last=batch.at(-1);
  assert.equal(last.item,reward(seed).item);
  assert.equal(last.finish,reward(seed).finish);
  packRolls[last.finish]=(packRolls[last.finish]||0)+1;
}
// The evenly spaced sample hits a single reserved ticket (not a rate estimate).
assert.deepEqual(packRolls,{standard:9000,holo:999,gold:1});
assert.equal(JSON.stringify(logs),before);
assert.equal(inventory(logs).next,first.uniqueBox);
assert.equal(inventory([{uniqueBox:{seed:-1}}, {uniqueBox:{seed:2**32}}, {}, {uniqueBox:{}}]).sealed,0);
const revealed=reward(first.uniqueBox.seed);
assert.equal(revealed.foil,true);
assert.equal(reward(4294967295).foil,false);
assert.equal(collectPack(second.uniqueBox),undefined); // Cannot skip a sealed pack.
const originalPack=first.uniqueBox;
ctx.cardCacheReady=()=>false;
assert.equal(collectPack(originalPack),undefined);
assert.equal(JSON.stringify(logs),before);
ctx.cardCacheReady=()=>true;
ctx.save=()=>{throw Error("Storage full")};
assert.throws(()=>collectPack(originalPack),/Storage full/);
assert.equal(first.uniqueBox,originalPack);
assert.equal(JSON.stringify(logs),before);
let writes=0;
ctx.save=()=>{writes++};
const batch=collectPack(originalPack);
assert.equal(batch.length,11);
assert.equal(batch[0],first.uniqueBox.bonus);
assert.match(batch[0].item,/^currency-/);
assert.equal(batch.at(-1),first.uniqueBox);
{
  const expected=packCards(originalPack.seed);
  assert.deepEqual(batch.slice(1,-1),expected.slice(0,-1));
  const {openedAt,extraCards,bonus,...finalCard}=batch.at(-1);
  assert.equal(openedAt>0,true);
  assert.equal(bonus,batch[0]);
  assert.deepEqual(extraCards,expected.slice(0,-1));
  assert.deepEqual(finalCard,{...expected.at(-1)});
}
assert.equal(first.uniqueBox.extraCards.length,9);
assert.equal(collectPack(originalPack),undefined);
assert.equal(collectPack(first.uniqueBox),undefined);
assert.equal(writes,1);
assert.equal(inventory(logs).next,second.uniqueBox);
assert.equal([...inventory(JSON.parse(JSON.stringify(logs))).counts.values()].reduce((n,c)=>n+c.copies,0),11);
assert.equal(inventory(logs.filter(log=>log!==first)).counts.size,0);
assert.equal(first.drops.length,0);
delete first.uniqueBox.bonus; // Legacy packs stay at ten when reloaded.
assert.equal([...inventory(logs).counts.values()].reduce((n,c)=>n+c.copies,0),10);
first.uniqueBox=originalPack; // Continue with an older single-card receipt.
Object.assign(first.uniqueBox,revealed);
assert.equal(inventory(logs).next,second.uniqueBox);
assert.equal(inventory(logs).foils,1);
assert.equal(inventory(JSON.parse(JSON.stringify(logs))).counts.size,1);
assert.equal(first.drops.length,0);
logs.splice(logs.indexOf(first),1);
assert.equal(inventory(logs).counts.size,0);
assert.equal(inventory(logs).sealed,1);
// Each draw is independent of the collection, including an incomplete binder.
const {tradeCopies}=ctx.window.test;
const id="Apron_of_Emiran";
assert.equal(pool.get(id).tier,3);
assert.equal(pool.get("Headhunter").tier,1);
assert.equal(pool.get("Temporalis").tier,0);
assert.equal(pool.get("Abyssus").tier,null);
assert.ok([...pool.values()].every(x=>x.tier===null || Number.isInteger(x.tier) && x.tier>=0 && x.tier<=5));
const allWeights=[1,3,7,14,24,40];
const mass=[0,0,0,0,0,0,0], draws=mass.slice();
const exclusive=[
    "Voices","Headhunter","Mageblood","Temporalis","The_Last_Flame",
    "Kalandras_Touch","Runeseekers_Call","Rite_of_Passage",
    "Grand_Spectrum_Emerald","Grand_Spectrum_Ruby","Grand_Spectrum_Sapphire","The_Adorned",
    "The_Gnashing_Sash"
  ];
const paused=["Thunderstep","Blessed_Bonds","Demigods_Virtue","Forbidden_Gaze","Forgotten_By_Time","Merit_of_Service",
  "The_Dancing_Dervish","The_Deepest_Tower","The_Remembered_Tales","The_Road_Warrior","The_Wailing_Wall","Wylunds_Stake"];
for(const x of pool.values())if(!exclusive.includes(x.id) && !paused.includes(x.id))mass[x.tier??6]+=allWeights[x.tier]??12;
const total=mass.reduce((a,b)=>a+b);
const seen=new Set();
let exclusiveDraws=0;
let repeated=false;
for(let i=0;i<50000;i++){
  const {item}=reward((i*2654435761)>>>0);
  assert.ok(pool.has(item));
  if(exclusive.includes(item)){assert.equal(reward((i*2654435761)>>>0).finish,"gold");exclusiveDraws++;continue;}
  if(seen.size<pool.size && seen.has(item))repeated=true;
  seen.add(item);
  draws[pool.get(item).tier??6]++;
}
assert.ok(repeated);
for(const id of paused){assert(pool.has(id),id);assert(!seen.has(id),id);}
assert.equal(seen.size,pool.size-exclusive.length-paused.length);
assert(exclusiveDraws<2);
mass.forEach((m,i)=>assert.ok(Math.abs(draws[i]-(50000-exclusiveDraws)*m/total)<6*Math.sqrt(50000*m/total)+1));
// A guaranteed Voices ticket only wins within a Special finish range,
// including a duplicate trade. No socket-specific text or ordinary draws.
for(const [seed,chance] of [[425635000,.1],[212820000,.05]]){
  const pull=reward(seed,chance);
  assert.equal(pull.item,"Voices");
  assert.equal(pull.finish,"gold");
  assert.equal(pull.foil,true);
  assert.equal(pull.draw.weight/pull.draw.total,1/exclusive.length);
  assert.notEqual(reward(seed,0).item,"Voices");
  assert.notEqual(reward(seed+1,chance).item,"Voices");
  assert.notEqual(reward(seed,chance===.1?.05:.1).item,"Voices");
}
const face=card(pool.get("Voices"),2);
assert.match(face,/>Sapphire</);
assert.doesNotMatch(face,/sockets|undefined|unid/i);
assert.doesNotMatch(pool.get("Voices").mods.join(" "),/unid/i);
const oldVoices=[2,3,4].map(n=>({item:"Voices_"+n+"_sockets",seed:n,finish:"standard",foil:false}));
const legacy=inventory(oldVoices.map(uniqueBox=>({uniqueBox})));
assert.equal(legacy.counts.size,1);
assert.equal(legacy.counts.get("Voices").byFinish[0].length,3);
assert.equal(legacy.counts.get("Voices").byFinish[0][2],oldVoices[2]);
assert.equal(reward(Math.ceil(.05*2**32)-1,.05).foil,true);
assert.equal(reward(Math.ceil(.05*2**32),.05).foil,false);
assert.equal(reward(4294967295,.05).finish,"standard");
const tradeRuns={};
for(let i=0;i<20000;i++){
  const f=reward(Math.floor((i+.5)*2**32/20000),.05).finish;
  tradeRuns[f]=(tradeRuns[f]||0)+1;
}
assert.deepEqual(tradeRuns,{standard:19000,holo:1000});
assert.equal(reward(212820012,.05).item,"The_Gnashing_Sash");
assert.equal(reward(212820000+exclusive.length,.05).finish,"holo");

// Exact market thresholds, base/variant mismatches, weak data, expiry and
// league isolation. A seeded draw captures the price at the time of opening.
const {priceTable}=ctx.window.test, league="Conquerors of Wraeclast";
const listed=(item,divine,extra={})=>({name:item.name,baseType:item.base,divine,listings:18,...extra});
const feed=(...rows)=>({league,fetchedAt:Date.now(),tables:{UniqueArmours:rows}});
// The catalogue extension follows the old serials, including the retired Voices numbers.
{
  const additions=exported.filter(item=>Number(prints[item.id].mark)>493 && Number(prints[item.id].mark)<518);
  assert.deepEqual(additions.map(item=>Number(prints[item.id].mark)),Array.from({length:24},(_,i)=>494+i));
  assert.equal(prints.Makoto.mark,"501");
  assert.equal(prints.Makoto.type,"Cursed Blade");
  const tables={};
  for(const item of additions){
    const type=ctx.ninjaUniqueType(item.type);
    assert.ok(type,item.id);
    (tables[type]??=[]).push(listed(item,2));
  }
  const market=priceTable({league,fetchedAt:Date.now(),tables});
  const boosted=[suite.bestItemTable(market,2),suite.bestItemTable(market,3)];
  const mirror=suite.mirrorTable(market);
  const atFloor=suite.mirrorTable(priceTable(feed(...additions.map(item=>listed(item,5)))));
  for(const item of additions){
    assert.equal(market.items.get(item.id)?.divine,2,item.name);
    for(const table of [market,...boosted])assert.ok(table.items.get(item.id)?.weight>0,item.name);
    assert.equal(market.brackets.ranges.filter(row=>row.ids?.includes(item.id)).length,1,item.name);
    assert(!mirror.items.has(item.id));
    assert.ok(atFloor.items.get(item.id)?.weight>0,item.name);
    assert(!market.tradeIds.has(item.id));
    for(const rank of [0,1])assert(card(pool.get(item.id),rank).includes("<b>"+prints[item.id].mark+"</b><i>/</i>528</span>"));
  }
}
// 518–528 are collectable and priced like any card, but their drops stay paused.
{
  const added=exported.filter(item=>Number(prints[item.id].mark)>517);
  assert.deepEqual(added.map(item=>Number(prints[item.id].mark)),Array.from({length:11},(_,i)=>518+i));
  const tables={};
  for(const item of added){
    const type=ctx.ninjaUniqueType(item.type);
    assert.ok(type,item.id);
    (tables[type]??=[]).push(listed(item,2));
  }
  const market=priceTable({league,fetchedAt:Date.now(),tables});
  const boosted=[suite.bestItemTable(market,2),suite.bestItemTable(market,3)];
  for(const item of added){
    assert.equal(market.paused.get(item.id)?.divine,2,item.name);
    for(const table of [market,...boosted])assert(!table.items.has(item.id),item.name);
    assert(!suite.mirrorTable(market).items.has(item.id));
    for(const rank of [0,1])assert(card(pool.get(item.id),rank).includes("<b>"+prints[item.id].mark+"</b><i>/</i>528</span>"));
  }
}
const apron=pool.get(id), row=(...rows)=>priceTable(feed(...rows)).items.get(id);
const voicePrice=pool.get("Voices");
const voiceTable=priceTable(feed(listed(voicePrice,1),listed(voicePrice,200,{variant:"4 sockets"}),listed(apron,500)));
for(const rank of [0,1]){
  assert(card(pool.get("The_Gnashing_Sash"),rank).includes("<b>402</b><i>/</i>528</span>"));
}
for(const id of exclusive){
  const sticker="S"+String(exclusive.indexOf(id)+1).padStart(2,"0");
  assert(card(pool.get(id),2).includes("<b>"+sticker+"</b><i>/</i>"+exclusive.length+"</span>"),id);
  assert(!voiceTable.items.has(id));
  assert(voiceTable.specials.has(id));
  for(const [base,chance] of [[425635000,.1],[212820000,.05]]){
    const ticket=base+exclusive.indexOf(id);
    const rare=reward(ticket,chance);
    assert.equal(rare.item,id);
    assert.equal(rare.finish,"gold");
    assert(!exclusive.includes(reward(ticket,0).item));
    assert(!exclusive.includes(reward(ticket,chance===.1?.05:.1).item));
    assert.equal(rare.draw.weight/rare.draw.total,1/exclusive.length);
  }
}
assert.equal([...voiceTable.items.values()].reduce((a,x)=>a+x.weight,0),voiceTable.total);
for(const [price,tier] of [[40,0],[20,0],[19.99,1],[5,1],[4.99,2],[1,2],[.999,3],[.1,3],[.099,4],[.03,4],[.029,5]]) {
  assert.equal(row(listed(apron,price)).tier,tier);
}
for(const overrides of [{baseType:"Runemastered Hermit Garb"},{lowConfidence:true},{listings:4},
  {divine:Infinity},{divine:0},{variant:"foil"},{name:"Other"}]) {
  assert.equal(row(listed(apron,70,overrides)).tier,apron.tier);
}
const ruby=pool.get("Grand_Spectrum_Ruby"),emerald=pool.get("Grand_Spectrum_Emerald");
const lookup=priceTable(feed(listed(ruby,.01),listed(emerald,30)));
const fresh=listed(emerald,40,{marketAt:Date.now()});
for(const mixed of [listed(ruby,40),listed(ruby,40,{marketAt:Date.now()-7200001})]){
  const merged=priceTable(feed(fresh,mixed));
  assert.equal(merged.specials.get(ruby.id).divine,undefined);
  assert.equal(merged.specials.get(emerald.id).divine,40);
}
assert.equal(lookup.specials.get(ruby.id).tier,5);
assert.equal(lookup.specials.get(emerald.id).tier,0);
// The plain listing wins over an old unidentified quote. A jewel
// without a comparable listing still gets its exact-base trade value.
ctx.cardTradeQuote=item=>item===ruby?{amount:23,unit:"divine",at:Date.now()}:undefined;
const jewelFeed=feed(listed(ruby,.01),listed(emerald,30),listed(apron,70));
const cached=priceTable(jewelFeed);
assert.equal(cached.specials.get(ruby.id).tier,5);
assert.equal(cached.specials.get(ruby.id).divine,.01);
assert.equal(cached.specials.get(emerald.id).divine,30);
assert.equal(cached.items.get(apron.id).divine,70);
// Only regular cards contribute to the market weight and bracket counts.
assert.equal(cached.traded,0);
const regularJewel=[...pool.values()].find(c=>c.type==="Jewels" && !exclusive.includes(c.id));
ctx.cardTradeQuote=item=>item===regularJewel?{amount:27,unit:"divine",at:Date.now()}:undefined;
const corrected=priceTable(jewelFeed);
assert.equal(corrected.traded,1);
assert.equal(corrected.items.get(regularJewel.id).divine,27);
assert.equal(corrected.items.get(regularJewel.id).weight,13.86);
ctx.cardTradeQuote=item=>item===emerald?{amount:.01,unit:"divine",at:Date.now()}:undefined;
assert.equal(priceTable(jewelFeed).specials.get(emerald.id).tier,0);
delete ctx.cardTradeQuote;
const sample=pool.get(reward(0).item);
ctx.leagueId=()=>league;
ctx.prices=feed(listed(sample,50));
const drawn=reward(0);
assert.equal(drawn.draw.tier,0);
ctx.prices=feed(listed(sample,.02));
const repriced=reward(0);
assert.equal(repriced.draw.tier,5);
assert.ok(repriced.draw.weight/repriced.draw.total>drawn.draw.weight/drawn.draw.total);
assert.equal(drawn.draw.tier,0);
assert.equal(drawn.finish,repriced.finish);
ctx.prices.league="Different";
assert.equal(reward(0).draw.divine,undefined);
ctx.prices.league=league;
ctx.prices.fetchedAt-=7200001;
assert.equal(reward(0).draw.divine,undefined);
delete ctx.prices;

// Mixed spare finishes can be traded, including the legacy aliases. Preserve
// one per edition. Trades survive save/load, re-trading, or removing a kill.
const makeCopy=(item,finish)=>({drops:[],uniqueBox:{seed:101,item,foil:finish!=="standard",finish}});
const sealed={uniqueBox:{seed:12},drops:[]};
// Include saved Reverse Holo cards. Both originals and spares must survive.
const keys=["standard","holo","reverse","shiny","gold"];
const originals=keys.map(key=>makeCopy(id,key));
const spareRows=keys.map(key=>makeCopy(id,key));
const selected=spareRows.map(row=>row.uniqueBox);
const repeatSeed=123456;
const repeatItem=reward(repeatSeed,.05);
const baseCopy=makeCopy(repeatItem.item,repeatItem.finish);
const extra=Array.from({length:4},()=>makeCopy(id,"standard"));
ctx.state.logs=[...originals,...spareRows,baseCopy,...extra,sealed];
const untouched=JSON.stringify(ctx.state.logs);
const check=()=>inventory(ctx.state.logs);
assert.equal(check().spares,11);
assert.equal(check().counts.get(id).byFinish[1].length,6);
assert.equal(check().counts.get(id).versions,7);
assert.equal(JSON.stringify(ctx.state.logs),untouched);
let saves=0,serial=0;
ctx.crypto={getRandomValues:a=>{a[0]=repeatSeed;return a;},randomUUID:()=>"receipt-"+(++serial)};
ctx.save=()=>{saves++;};
for(const wrong of [selected.slice(1),[...selected,selected[0]],Array(5).fill(selected[0]),
  [baseCopy.uniqueBox,...selected.slice(1)],[sealed.uniqueBox,...selected.slice(1)],
  [originals[4].uniqueBox,...selected.slice(1)]]){
  assert.equal(tradeCopies(wrong),undefined);
}
ctx.state.activeGame="poe1";
assert.equal(tradeCopies(selected),undefined);
ctx.state.activeGame="poe2";
ctx.cardCacheReady=()=>false;
assert.equal(tradeCopies(selected),undefined);
assert.equal(JSON.stringify(ctx.state.logs),untouched);
ctx.cardCacheReady=()=>true;
assert.equal(saves,0);
ctx.save=()=>{throw Error("quota")};
assert.throws(()=>tradeCopies(selected),/quota/);
assert.equal(JSON.stringify(ctx.state.logs),untouched);
ctx.save=()=>{saves++;};
const output=tradeCopies(selected);
assert.ok(output.foil);
assert.equal(saves,1);
assert.equal(tradeCopies(selected),undefined);
assert.equal(check().spares,7);
assert.equal(check().counts.get(id).versions,7);
assert.equal(check().next,sealed.uniqueBox);
assert.equal(check().sealed,1);
assert.ok(ctx.state.logs.every(row=>!row.drops.length));
ctx.state.logs=JSON.parse(JSON.stringify(ctx.state.logs));
const secondOutput=check().counts.get(output.item).byFinish[1].at(-1);
assert.equal(secondOutput.seed,repeatSeed);
const again=[secondOutput,...check().counts.get(id).byFinish[0].slice(1)];
ctx.crypto.getRandomValues=a=>{a[0]=0xffffffff;return a;};
assert.equal(tradeCopies(again).foil,false);
assert.equal(saves,2);
const size=inv=>[...inv.counts.values()].reduce((sum,c)=>sum+c.copies,0);
assert.equal(size(check()),7);
ctx.state.logs=JSON.parse(JSON.stringify(ctx.state.logs));
assert.equal(size(check()),7);
ctx.state.logs.splice(7,1);
assert.equal(size(check()),14);
assert.equal(check().counts.get(id).versions,7);
assert.equal(saves,2);
assert.equal((app.match(/\brecordBossKill\(log\);/g)||[]).length,2);
assert.equal((app.match(/state\.logs\.unshift\(log\)/g)||[]).length,1);
// Trade across two packs, then undo one kill. Only surviving inputs return.
const packed=seed=>({drops:[],uniqueBox:{seed,item:id,foil:false,finish:"standard",
  extraCards:Array.from({length:9},(_,i)=>({seed:i,item:id,foil:false,finish:"standard"}))}});
ctx.state.logs=[packed(42),packed(43)];
assert.equal(size(check()),20);
const [p1,p2]=ctx.state.logs.map(row=>row.uniqueBox.extraCards);
ctx.save=()=>{writes++};
assert.ok(tradeCopies([p1[1],p1[2],p2[1],p2[2],p2[3]]));
assert.equal(size(check()),16);
ctx.state.logs=JSON.parse(JSON.stringify(ctx.state.logs));
assert.equal(size(check()),16);
ctx.state.logs.pop();
assert.equal(size(check()),10);
assert.equal(check().spares,9);
assert.ok(!fs.readFileSync("index.html","utf8").includes("unique-vault-data.js"));
assert.ok(!app.includes("rank-coins/die.js"));
for (const part of ["unique-vault-data.js","unique-vault-logic.js","unique-vault.js","unique-vault.css"]) {
  const cs = fs.readFileSync("desktop/Program.cs","utf8");
  assert.ok(cs.includes("www."+part));
  if (fs.existsSync("desktop/ExileLedger.csproj")) assert.ok(fs.readFileSync("desktop/ExileLedger.csproj","utf8").includes("www."+part));
}
console.log("PoE 2 collection passed. "+pool.size+" distinct entries, one currency and ten items per pack, last-card odds, pack rollback, cross-pack trades, stable rolls, live market tiers, weighted duplicates, 95/5 trades, edition protection, rollback, 3 finishes, faction Cosmos and Ember, legacy and retired foils, earned openings only, undo, persistence, game isolation and packaging.");

// Vaal Orb. Costs one orb (a held Vaal Orb card first, then the wallet),
// works on any Standard or Holofoil copy, and the saved seed decides:
// Corrupted Foil, no change or destroyed. Packs never pull Corrupted Foil.
{
  const {vaalCopy,vaalOrbs,finishes,finishBonus}=ctx.window.test;
  const {vaalOutcome,VAAL_ODDS,rollFinish}=ctx.window.SSECardLogic;
  const CORRUPT=finishes.findIndex(f=>f.id==="corrupted");
  assert.equal(CORRUPT,3);
  assert.equal(finishBonus[CORRUPT],3);
  for(let s=0;s<20000;s+=7)assert.notEqual(rollFinish(s*214748).id,"corrupted");
  assert.equal(VAAL_ODDS.foil+VAAL_ODDS.none+VAAL_ODDS.brick,1);
  const seedFor=want=>{for(let s=1;;s++)if(vaalOutcome(s)===want)return s;};
  const seen={foil:0,none:0,brick:0};
  for(let s=0;s<20000;s++)seen[vaalOutcome(s)]++;
  for(const k of Object.keys(seen))assert.ok(Math.abs(seen[k]/20000-VAAL_ODDS[k])<.02,k);
  assert.equal(vaalOutcome(-1),null);
  const card="Facebreaker";
  let n=500;
  const copy=(finish="standard")=>({drops:[],uniqueBox:{seed:n++,item:card,foil:finish!=="standard",finish}});
  const orbCard=()=>({drops:[],uniqueBox:{seed:n++,item:"currency-vaal",foil:false,finish:"standard",purchase:{type:"currency"}}});
  const inv=()=>inventory(ctx.state.logs);
  const at=r=>inv().counts.get(card)?.byFinish[r]?.length||0;
  ctx.save=()=>{};
  for(const outcome of ["foil","none","brick"]){
    // Even a single copy can be corrupted.
    ctx.state.logs=[copy(),orbCard()];
    ctx.crypto={getRandomValues:a=>{a[0]=seedFor(outcome);return a;},randomUUID:()=>"r"};
    assert.equal(vaalOrbs(inv()).total,1);
    assert.equal(vaalCopy(card,0),outcome);
    for(const reload of [0,1]){
      if(reload)ctx.state.logs=JSON.parse(JSON.stringify(ctx.state.logs));
      assert.equal(vaalOrbs(inv()).total,0);
      assert.equal(inv().counts.has("currency-vaal"),false);
      if(outcome==="foil"){
        assert.equal(at(0),0);assert.equal(at(CORRUPT),1);
        assert.equal(inv().counts.get(card).byFinish[CORRUPT][0].corrupted,true);
      }else if(outcome==="none"){
        assert.equal(at(0),1);assert.ok(inv().counts.get(card).byFinish[0][0].vaal);
      }else assert.equal(inv().counts.has(card),false);
    }
    // No orb left, and a corrupted copy can't be corrupted again.
    assert.equal(vaalCopy(card,0),undefined);
  }
  // Holofoil copies work too. With no Vaal Orb card the wallet pays.
  ctx.state.logs=[copy("holo"),orbCard()];
  ctx.state.logs[1].uniqueBox.sale={unit:"vaal",amount:1};
  assert.equal(inv().funds.vaal,1e8);
  ctx.crypto.getRandomValues=a=>{a[0]=seedFor("foil");return a;};
  assert.equal(vaalCopy(card,1),"foil");
  assert.equal(inv().funds.vaal,0);
  assert.equal(at(1),0);assert.equal(at(CORRUPT),1);
  // Special Holofoils, Corrupted Foils and currency cards are refused.
  assert.equal(vaalCopy(card,CORRUPT),undefined);
  ctx.state.logs=[copy("gold"),orbCard()];
  assert.equal(vaalCopy(card,2),undefined);
  // A local test pool pays last, never touches the wallet, and survives reloads.
  ctx.state.logs=[copy(),copy()];
  ctx.window.sseStartup={devVaalOrbs:2};
  assert.equal(vaalOrbs(inv()).total,2);
  ctx.crypto.getRandomValues=a=>{a[0]=seedFor("none");return a;};
  assert.equal(vaalCopy(card,0),"none");
  ctx.state.logs=JSON.parse(JSON.stringify(ctx.state.logs));
  assert.equal(vaalOrbs(inv()).dev,1);
  assert.equal(inv().funds.vaal,0);
  for(const bad of [0,-5,1.5,"9",100001])assert.equal(vaalOrbs((ctx.window.sseStartup={devVaalOrbs:bad},inv())).dev,0);
  delete ctx.window.sseStartup;
  // No orbs, the wrong game, or a failed save change nothing.
  ctx.state.logs=[copy()];
  assert.equal(vaalCopy(card,0),undefined);
  ctx.state.logs=[copy(),orbCard()];
  const before=JSON.stringify(ctx.state.logs);
  ctx.state.activeGame="poe1";
  assert.equal(vaalCopy(card,0),undefined);
  ctx.state.activeGame="poe2";
  ctx.save=()=>{throw Error("quota")};
  assert.throws(()=>vaalCopy(card,0),/quota/);
  assert.equal(JSON.stringify(ctx.state.logs),before);
  ctx.save=()=>{};
}
