// The scripts of SSE's two pages, for the offline tests.
const fs = require("node:fs");
const read = file => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const shared = read("shared.js");
// SSE's page: index.html
const sse = [shared, read("card-link.js"), read("app.js")].join("\n");
// The card game's page: cards.html
const ledger = read("card-ledger.js");
const cards = [shared, ledger, read("cards.js")].join("\n");

// One or more whole top-level declarations, by name.
function take(source, ...names) {
  return names.map(name => {
    const at = source.search(new RegExp("^(?:async function|function|const|let) " + name.replace("$", "\\$") + "\\b", "m"));
    if (at < 0) throw new Error("Not in the source: " + name);
    // One line, or everything up to the closing bracket in the first column.
    const line = source.slice(at, source.indexOf("\n", at) + 1);
    if (/[;}]\s*(?:\/\/.*)?\n$/.test(line)) return line;
    const end = /^[}\])].*\n/m, rest = source.slice(at + line.length), close = end.exec(rest);
    return line + rest.slice(0, close.index + close[0].length);
  }).join("\n");
}
// The rules around the vault: receipts, play time, sleeves and claims.
const vaultRules = take(shared, "activeGame", "cardsEnabled", "ninjaUniqueType", "CARD_PACK_ODDS", "validRewardClaim") +
  "\nvar cardWanted = new Map();\nfunction sendToApp() {}\n" + ledger;
module.exports = { shared, sse, ledger, cards, take, vaultRules };
