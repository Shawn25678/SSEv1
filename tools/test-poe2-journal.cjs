// Offline checks for the shared card rules, sets and pull history. Run from the SSE project root.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const ctx = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync("unique-vault-logic.js", "utf8"), ctx);
const L = ctx.window.SSECardLogic;
assert.ok(Object.isFrozen(L));

// Finish rolls keep their fixed weights.
assert.equal(L.finishes.map(f => f.weight).join(), "9000,991,9,0,0");
assert.equal(L.FOIL_CHANCE, 0.1);
assert.equal(L.rollFinish(0).id, "holo");
assert.equal(L.rollFinish(4294967295).id, "standard");
assert.equal(L.savedFinish({ foil: false }), 0);
assert.equal(L.savedFinish({ foil: true, finish: "gold" }), 2);
assert.equal(L.savedFinish({ foil: true, finish: "shiny" }), 1);
assert.equal(L.mixSeed(1), L.mixSeed(1));

// Sets: grouped by item type, paused cards only count once owned.
const items = [
  { id: "a", type: "Rings" }, { id: "b", type: "Rings" },
  { id: "c", type: "Amulets" }, { id: "p", type: "Amulets" }
];
const paused = new Set(["p"]);
let owned = new Set(["a", "c"]);
let sets = L.collectionSets(items, id => owned.has(id), paused);
assert.deepEqual(JSON.parse(JSON.stringify(sets)), [
  { type: "Amulets", total: 1, owned: 1 },
  { type: "Rings", total: 2, owned: 1 }
]);
owned = new Set(["a", "b", "c", "p"]);
sets = L.collectionSets(items, id => owned.has(id), paused);
assert.ok(sets.every(s => s.owned === s.total));
assert.equal(sets.find(s => s.type === "Amulets").total, 2);

// Pull history totals ignore currency foils and unpriced values.
const unique = { bonus: false }, orb = { bonus: true };
const stats = L.summarizePulls([
  { product: { id: "standard" }, cards: [
    { item: orb, rank: 1, value: 1 },
    { item: unique, rank: 0, value: 0.5 },
    { item: unique, rank: 1, value: null },
    { item: unique, rank: 2, value: 4 }
  ] },
  { product: null, cards: [{ item: unique, rank: 0, value: 2 }] }
]);
assert.equal(stats.packsOpened, 1);
assert.equal(stats.cards, 5);
assert.equal(stats.holo, 1);
assert.equal(stats.special, 1);
assert.equal(stats.total, 7.5);
assert.equal(stats.best.value, 4);
assert.equal(L.summarizePulls([]).best, null);
assert.equal(stats.estimated, 0);
assert.equal(L.summarizePulls([{ product: {}, cards: [{ item: unique, rank: 0, value: 1, estimated: true }] }]).estimated, 1);

// The view reads the rules from the shared file instead of redefining them.
const vault = fs.readFileSync("unique-vault.js", "utf8");
assert.match(vault, /=window\.SSECardLogic;/);
assert.doesNotMatch(vault, /function (?:rollFinish|priceRanges|mixSeed|summarizePulls)\(/);
const app = require("./page-source.cjs").cards;
assert.match(app, /loadPoe2Script\("unique-vault-logic\.js"\)\.then\(\(\) => loadPoe2Script\("unique-vault\.js"\)\)/);

// Wishlist and journal are wired into the view.
assert.match(vault, /data-uv-filter="wanted"/);
assert.match(vault, /data-v-want /);
assert.match(vault, /data-v-journalpanel/);
// Binder pockets carry the wishlist star, and reduced effects keep the foil renderer.
assert.match(vault, /\$\{card\(item,rank\)\}\$\{tag\}\$\{wantedBadge\(item\)\}\$\{lockedBadge\(key\)\}<\/button>/);
assert.match(vault, /renderer=await foilPress\(\);/);
// Opened cards keep their value at opening; the Journal reads it before today's price.
assert.match(vault, /if\(value!=null\)c\.worth=Math\.round\(value\*1e6\)\/1e6;/);
assert.match(vault, /Number\.isFinite\(c\.worth\) && c\.worth>=0 \? c\.worth :/);
// Binder worth is a live tab; the Journal shows orb art instead of "Div" text.
assert.match(vault, /data-v-bookworth/);
assert.match(vault, /if\(changed\)paintBinderWorth\(\);/);
assert.doesNotMatch(vault, /Pulls worth when opened|Collection worth now|\+" Div";/);
assert.match(require("./page-source.cjs").sse, /data-card-backup-export/);
assert.match(require("./page-source.cjs").sse, /data-card-effects/);

console.log("PoE 2 card logic passed. Finish rolls, sets, pull history, wishlist and journal wiring.");
