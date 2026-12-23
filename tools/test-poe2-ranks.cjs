const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

// The Cards wallet, packs and raid use these coins. Their 3D dashboard models are gone.
const ctx = vm.createContext({ window: {} });
const units = ["transmutation", "augmentation", "alchemy", "regal", "exalted", "vaal", "chaos", "chance", "annulment", "divine", "mirror"];
const data = /^data:image\/webp;base64,UklGR/;
for (const id of units) {
  vm.runInContext(fs.readFileSync(`rank-coins/${id}.js`, "utf8"), ctx);
  const art = ctx.window.SSERankArt[id];
  assert.match(art.detail, data);
  assert.match(art.still, data);
  assert.match(art.reverse, data);
  assert.notEqual(art.still, art.reverse);
  assert.ok(art.cx > 0 && art.cx < art.w && art.cy > 0 && art.cy < art.h);
  for (const color of [art.ink, art.gleam]) assert.match(color, /^[0-9a-f]{6}$/i);
}
assert.deepEqual(fs.readdirSync("rank-coins").filter(name => /-relief\.js$|^renderer\.js$/.test(name)), []);
const pages = require("./page-source.cjs").sse + fs.readFileSync("unique-vault.js", "utf8");
assert.doesNotMatch(pages, /SSERankCoins|rank-coins\/renderer|-relief\.js|rank-elemental/);
for (const name of ["styles.css", "unique-vault.css", "overlay.css"]) {
  for (const [, file] of fs.readFileSync(name, "utf8").matchAll(/url\("?(art\/[^")]+)"?\)/g)) assert.ok(fs.existsSync(file), name + ": " + file);
}
for (const [, file] of fs.readFileSync("icons.js", "utf8").matchAll(/"(art\/[^"]+)"/g)) assert.ok(fs.existsSync(file), "icons.js: " + file);
// The desktop project file is local-only. The source checks also run in a clean checkout.
if (fs.existsSync("desktop/ExileLedger.csproj")) {
  assert.ok(fs.readFileSync("desktop/ExileLedger.csproj", "utf8").includes('..\\rank-coins\\*.js'));
}
console.log("Coin art, and every picture the styles and item icons point to, passed.");
