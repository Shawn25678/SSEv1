const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const source = fs.readFileSync("app.js", "utf8");
const ctx = vm.createContext({ state: { activeGame: "poe2", logs: [] }, esc: String, window: {} });
for (const name of ["BOSS_RANKS", "POE2_BOSS_RANKS", "RANK_ELEMENTAL"]) {
  const start = source.indexOf(`const ${name} =`);
  assert.ok(start >= 0, name);
  vm.runInContext(source.slice(start, source.indexOf(";", start) + 1), ctx);
}
for (const name of ["activeGame", "totalBossKills", "bossRankProgress", "rankIconHtml", "rankBadgeHtml"]) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  vm.runInContext(source.slice(start, source.indexOf("\n}", start) + 2), ctx);
}

const currency = [
  [0, "transmutation", "Orb of Transmutation"],
  [5, "augmentation", "Orb of Augmentation"],
  [10, "alchemy", "Orb of Alchemy"],
  [20, "regal", "Regal Orb"],
  [35, "exalted", "Exalted Orb"],
  [50, "vaal", "Vaal Orb"],
  [75, "chaos", "Chaos Orb"],
  [100, "chance", "Orb of Chance"],
  [130, "annulment", "Orb of Annulment"],
  [165, "divine", "Divine Orb"],
  [200, "mirror", "Mirror of Kalandra"],
];
const ice = [
  [0, "crystalline", "Dormant"], [20, "prismatic", "Awakened"],
  [50, "refracted", "Ascendant"], [100, "lucent", "Exalted"], [200, "spirecrystal", "Sovereign"],
];

for (const [game, ranks] of [["poe2", currency], ["poe1", ice], ["poe2", currency]]) {
  ctx.state.activeGame = game;
  for (let kills = 0; kills <= 225; kills++) {
    ctx.state.logs.length = kills;
    const idx = ranks.findLastIndex(([threshold]) => kills >= threshold);
    const [start, id, name] = ranks[idx];
    const next = ranks[idx + 1];
    const p = ctx.bossRankProgress();
    assert.equal(p.idx, idx);
    assert.equal(p.current.id, id);
    assert.equal(p.current.name, name);
    assert.equal(p.next?.id, next?.[1]);
    assert.equal(p.pct, next ? Math.round((kills - start) * 100 / (next[0] - start)) : 100);
    const html = ctx.rankBadgeHtml();
    assert.ok(html.includes(`data-rank="${id}" data-tier="${idx}"`));
    assert.ok(html.includes(next ? `${kills} / ${next[0]} kills → ${next[2]}` : `${kills} kills`));
    assert.equal(html.includes('data-element="coin"'), game === "poe2");
    assert.equal(html.includes("rank-elemental/"), game === "poe1");
    assert.equal(html.includes("rank-coin"), game === "poe2");
    assert.equal(ctx.state.logs.length, kills);
  }
}

const data = /^data:image\/webp;base64,UklGR/;
for (const [, id] of currency) {
  vm.runInContext(fs.readFileSync(`rank-coins/${id}.js`, "utf8"), ctx);
  const art = ctx.window.SSERankArt[id];
  assert.match(art.detail, data);
  assert.match(art.still, data);
  assert.match(art.reverse, data);
  assert.notEqual(art.still, art.reverse);
  assert.ok(art.cx > 0 && art.cx < art.w && art.cy > 0 && art.cy < art.h);
  for (const color of [art.ink, art.gleam]) assert.match(color, /^[0-9a-f]{6}$/i);
  assert.equal(art.maps, undefined);
  vm.runInContext(fs.readFileSync(`rank-coins/${id}-relief.js`, "utf8"), ctx);
  assert.equal(art.maps.length, 2);
  for (const map of art.maps) assert.match(map, /^data:image\/png;base64,iVBOR/);
}
const renderer = fs.readFileSync("rank-coins/renderer.js", "utf8");
vm.runInContext(renderer, ctx);
assert.equal(typeof ctx.window.SSERankCoins.mount, "function");
assert.ok(!source.includes("rank-coins/die.js"));
// The desktop project file is local-only. The source checks also run in a clean checkout.
if (fs.existsSync("desktop/ExileLedger.csproj")) {
  assert.ok(fs.readFileSync("desktop/ExileLedger.csproj", "utf8").includes('..\\rank-coins\\*.js'));
}
async function pendingShader() {
  let resume, current = true;
  const checks = [];
  const sandbox = vm.createContext({window:{}, performance, requestAnimationFrame: cb => { resume = cb; }});
  vm.runInContext(renderer.replace("window.SSERankCoins = { mount };", "window.build = buildEngine;"), sandbox);
  const gl = {
    getExtension: () => ({COMPLETION_STATUS_KHR: "ready"}),
    createProgram(){}, createShader(){}, shaderSource(){}, compileShader(){},
    attachShader(){}, deleteShader(){}, linkProgram(){}, isContextLost: () => false,
    getProgramParameter(program, key) { checks.push(key); return false; }
  };
  const pending = sandbox.window.build({}, gl, [], [], () => current);
  assert.deepEqual(checks, ["ready"]);
  current = false; // Dashboard closed while the shaders were compiling.
  resume();
  assert.equal(await pending, null);
  assert.deepEqual(checks, ["ready"]);
  gl.getExtension = () => null;
  assert.equal(await sandbox.window.build({}, gl, [], [], () => true), null);
}
async function reopenDuringCompile() {
  let contexts = 0, resume, expire, reused;
  const node = {addEventListener(){}};
  const gl = {
    isContextLost: () => false,
    getExtension(name) {
      assert.equal(name, "KHR_parallel_shader_compile", "Hiding must not force synchronous context loss");
      return {COMPLETION_STATUS_KHR: "ready"};
    },
    createProgram(){}, createShader(){}, shaderSource(){}, compileShader(){},
    attachShader(){}, deleteShader(){}, linkProgram(){}, getProgramParameter: () => false
  };
  const sandbox = vm.createContext({
    window: node, document: {...node, getElementById: () => null}, performance, AbortController,
    matchMedia: () => node, Image: class { async decode(){} },
    IntersectionObserver: class {
      constructor(cb){this.observe = () => cb([{isIntersecting:true}]);}
      disconnect(){}
    },
    setTimeout(cb, ms){ if(ms === 250) cb(); else expire = cb; return cb; },
    clearTimeout(cb){ if(expire === cb) expire = null; },
    requestAnimationFrame(cb){ resume = cb; }, cancelAnimationFrame(){}
  });
  vm.runInContext(renderer, sandbox);
  const canvas = {...node, getContext(){ contexts++; return gl; }};
  const mount = target => node.SSERankCoins.mount({
    ...node, dataset:{tier:"0"}, isConnected:true, matches:()=>false,
    querySelector:()=>({getAttribute(){}}), setAttribute(){}, toggleAttribute(){}
  }, target, {}, "high", async()=>["die","paint"]);
  const close = mount(canvas);
  await new Promise(setImmediate);
  assert.equal(typeof resume, "function");
  close();
  const closeAgain = mount({replaceWith(other){reused = other;}});
  assert.equal(reused, canvas);
  assert.equal(expire, null);
  assert.equal(contexts, 1);
  closeAgain();
  expire();
  resume();
  await new Promise(setImmediate);
}
pendingShader().then(reopenDuringCompile).then(() => console.log("PoE 2 rank art, shader cancellation, dashboard reuse, fallback and PoE 1 isolation passed."))
  .catch(error => { console.error(error); process.exitCode = 1; });
