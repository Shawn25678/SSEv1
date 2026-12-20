// Local, offline PoE 2 export import. Run from the SSE source directory with
// node tools/import-poe2-data.cjs "C:\path\to\export" ["C:\path\to\SSE profile"]
// Re-run after a patch. The originals, the trade cache and player data are read-only.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
const read = file => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const normalize = name => String(name || "").toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const inside = (base, file) => {
  const rel = path.relative(base, file);
  return !!rel && !path.isAbsolute(rel) && !rel.split(path.sep).includes("..");
};
function itemLinks() {
  // The bundled icon index already identifies some relics and tablets absent
  // from the unique stash table. Match the internal art path locally, no HTTP.
  const src = fs.readFileSync(path.join(root, "icons.js"), "utf8");
  const names = new Map();
  for (const [,name,token] of src.matchAll(/"([^"]+)":\s*"https:\/\/web\.poecdn\.com\/gen\/image\/([\w-]+)/g)) {
    try {
      const asset = JSON.parse(Buffer.from(token,"base64url").toString("utf8"))[2]?.f;
      if (/^2DItems\//i.test(asset)) names.set(normalize(name), "Art/" + asset + ".dds");
    } catch { /* Unrecognised icon reference. */ }
  }
  return names;
}

function buildStats(source, profile) {
  const rows = read(path.join(profile, "trade-stats.json")).result;
  if (!rows.some(group => group.id === "skill" && group.entries?.length)) throw Error("Expected SSE's PoE 2 trade stat cache.");
  const byId = new Map(rows.flatMap(g => g.entries.map(e => [e.id,e.text])));
  // Identical wording can have different IDs by equipment class. Only
  // disambiguate using exact mod IDs actually listed in the class's pool.
  const hashes = new Map();
  for (const [id,text] of byId) {
    const match = /^explicit\.stat_(\d+)$/.exec(id);
    if (!match || !text) continue;
    if (!hashes.has(text)) hashes.set(text,new Set());
    hashes.get(text).add(match[1]);
  }
  const ambiguous = new Set([...hashes.values()].filter(v=>v.size>1).flatMap(v=>[...v]));
  const classSets = new Map(), mods = source("ModItem.min.json");
  const pools = source("mods_by_base.min.json");
  for (const [name,groups] of Object.entries(pools)) {
    if (name === "Hidden Items") continue;
    for (const entry of Object.values(groups)) {
      for (const side of ["prefix","suffix"]) {
        for (const list of Object.values(entry.mods?.[side] || {})) {
          for (const mod of Object.keys(list)) {
            for (const hash of Object.keys(mods[mod]?.tradeHashes || {})) {
              if (!ambiguous.has(hash)) continue;
              if (!classSets.has(hash)) classSets.set(hash,new Set());
              classSets.get(hash).add(name);
            }
          }
        }
      }
    }
  }
  const classes = Object.fromEntries([...classSets].map(([hash,names])=>[hash,[...names].sort()]));
  const fixed = new Set();
  for (const [id,text] of byId) {
    if (id.startsWith("pseudo.")) continue;
    if (text && !/[#\d\r\n]/.test(text) && text.length <= 160) fixed.add(text.trim().toLowerCase());
  }
  const matched = new Set(), unknown = new Set(), aliases = new Map();
  const add = (text, id, value) => {
    const ref = byId.get(id);
    if (!ref || !text || text === ref || /[\r\n]/.test(text+ref) || text.length > 160) return;
    if (!value && (text.match(/#/g)||[]).length !== (ref.match(/#/g)||[]).length) return;
    if (!/[#\d]/.test(text)) fixed.add(text.toLowerCase());
    const key = id.split(".")[0] + ":" + text.toLowerCase();
    const pair = [text, id, ref, value || null];
    if (!aliases.has(key)) aliases.set(key, pair);
    else if (aliases.get(key)?.[1] !== id) aliases.set(key, null);
  };
  for (const record of source("stat_translations/stat_descriptions.min.json")) {
    for (const row of record.trade_stats || []) {
      if (!byId.has(row.id)) { unknown.add(row.id); continue; }
      matched.add(row.id);
      if (!row.option && row.type !== "pseudo") add(row.text, row.id);
    }
  }
  // Some clipboard lines spell the number one as "an". Only accept an exact
  // hash AND singular/plural wording match, never invent a filter from a hash.
  for (const file of ["ModItem","ModItemExclusive","ModJewel","ModCharm","ModFlask","ModCorrupted"]) {
    for (const mod of Object.values(file === "ModItem" ? mods : source(file+".min.json"))) {
      for (const [hash,lines] of Object.entries(mod.tradeHashes || {})) {
        if (lines.length !== 1 || !/\ban additional\b/i.test(lines[0])) continue;
        for (const type of ["explicit","implicit","fractured","crafted","desecrated"]) {
          const id = type+".stat_"+hash, ref = byId.get(id);
          if (!ref || !ref.includes("# additional") || ref.split("#").length !== 2) continue;
          const folded = lines[0].replace(/\ban additional\b/i, "# additional");
          if (ref === folded || ref === folded+"s") add(lines[0], id, 1);
        }
      }
    }
  }
  return { classes, fixed:[...fixed].sort(), aliases:[...aliases.values()].filter(Boolean),
    matched:matched.size, unknown:[...unknown].sort() };
}

// Currency, skill and base names can collide with a unique. Give the vault
// its own stable key and only resolve ambiguous art within the unique rows.
function uniqueArt(catalog, uniques, links) {
  const byName = new Map(), cards = new Map();
  for (const item of uniques) {
    const key = normalize(item.name), art = item.visual_identity?.dds_file;
    if (!key || !art || item.is_alternate_art) continue;
    if (!byName.has(key)) byName.set(key,new Set());
    byName.get(key).add(art);
  }
  for (const item of catalog) {
    const key = normalize(item.name), arts = byName.get(key);
    if (!arts) continue;
    const linked = links.get(key);
    const art = item.name === "Grand Spectrum" ?
      [...arts].find(a => a.endsWith("/GrandSpectrum_"+item.base+".dds")) :
      arts.size === 1 ? [...arts][0] : arts.has(linked) ? linked : null;
    if (art) cards.set("@"+item.id,art);
  }
  return cards;
}

function run(folder, directory) {
  if (!folder) throw Error("Supply the PoE 2 export folder.");
  const src = fs.realpathSync(folder), profile = fs.realpathSync(directory || path.join(root,"local-data"));
  if (profile === src || inside(src,profile)) throw Error("Choose an SSE profile outside the export.");
  function source(name) {
    const file = fs.realpathSync(path.join(src,name));
    if (!inside(src,file)) throw Error("Export file is outside the requested folder.");
    return read(file);
  }
  const uniques = Object.values(source("uniques.min.json"));
  const bases = Object.values(source("base_items.min.json"));
  if (!uniques.some(item => item.name === "Apron of Emiran" && item.visual_identity?.id === "FourUniqueBodyDexInt1") ||
      !bases.some(item => item.name === "Hermit Garb")) throw Error("Expected a PoE 2 item export.");
  const catalog = JSON.parse(fs.readFileSync(path.join(root,"unique-vault-data.js"),"utf8")
    .split("window.SSEUniqueCatalog = ")[1].trim().replace(/;$/, ""));
  const lore = Object.create(null);
  if (fs.existsSync(path.join(src, "unique_details.min.json"))) {
    const details = Object.values(source("unique_details.min.json"));
    for (const item of catalog) {
      const texts = new Set(details.filter(row => row.name === item.name).map(row=>row.flavour_text).filter(Boolean));
      if (texts.size === 1) lore[item.id] = [...texts][0].slice(0,600);
    }
  }
  const {fixed,aliases,classes,matched,unknown} = buildStats(source,profile);
  const out = path.join(profile,"poe2-items");
  if (fs.existsSync(out) && fs.lstatSync(out).isSymbolicLink()) throw Error("Use a regular profile directory.");
  fs.mkdirSync(out,{recursive:true});
  const links = itemLinks(), known = new Map(), requested = new Map();
  for (const item of [...bases,...uniques]) {
    const key = normalize(item.name), art = item.visual_identity?.dds_file;
    if (!key || !art) continue;
    if (!known.has(key)) known.set(key,new Set());
    known.get(key).add(art);
  }
  for (const [name,arts] of known) {
    const link = links.get(name);
    if (arts.size===1) requested.set(name,[...arts][0]);
    else if (link && arts.has(link)) requested.set(name,link);
  }
  for (const item of catalog) {
    const key = normalize(item.name);
    if (!known.has(key) && links.has(key)) requested.set(key,links.get(key));
  }
  for (const [key,art] of uniqueArt(catalog,uniques,links)) requested.set(key,art);
  const icons = Object.create(null), seen = new Map();
  for (const [name,dds] of requested) {
    if (!/^Art\/2DItems\/[^:\\]*\.dds$/i.test(dds) || dds.split("/").includes("..")) continue;
    const file = path.resolve(src,dds.replace(/\.dds$/i,".webp"));
    if (!fs.existsSync(file) || !inside(src,fs.realpathSync(file))) continue;
    if (!seen.has(file)) {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size < 20 || stat.size > 4194304) continue;
      const bytes = fs.readFileSync(file);
      if (bytes.toString("ascii",0,4)!=="RIFF" || bytes.toString("ascii",8,12)!=="WEBP" ||
          bytes.readUInt32LE(4)+8 !== bytes.length) throw Error("Incomplete WebP in the export: "+dds);
      const key = crypto.createHash("sha256").update(bytes).digest("hex").slice(0,24);
      const dest = path.join(out,key+".webp");
      if (!fs.existsSync(dest)) fs.writeFileSync(dest,bytes,{flag:"wx"});
      else if (fs.lstatSync(dest).isSymbolicLink() || !fs.readFileSync(dest).equals(bytes)) throw Error("Local art verification failed: "+key);
      seen.set(file,key);
    }
    icons[name] = seen.get(file);
  }
  const missing = catalog.filter(c=>!icons["@"+c.id]&&!icons[normalize(c.name)]).map(c=>c.name);
  if (missing.length > catalog.length/4 || !icons["apron of emiran"]) throw Error("Export is incomplete. Previous index preserved.");
  const index = JSON.stringify({version:1,icons,fixed,aliases,classes,lore});
  if (Buffer.byteLength(index)>2_000_000) throw Error("Local index exceeds the desktop reader limit.");
  const temp = path.join(out,crypto.randomUUID()+".tmp");
  fs.writeFileSync(temp,index,{flag:"wx"});
  fs.renameSync(temp,path.join(out,"index.json"));
  console.log(JSON.stringify({artFiles:new Set(Object.values(icons)).size,iconKeys:Object.keys(icons).length,
    loreEntries:Object.keys(lore).length,collection:catalog.length-missing.length,total:catalog.length,missing,fixed:fixed.length,aliases:aliases.length,
    classSpecificHashes:Object.keys(classes).length,confirmedTradeIds:matched,excludedTradeIds:unknown,indexBytes:Buffer.byteLength(index)},null,2));
}
module.exports = {uniqueArt};
if (require.main === module) run(process.argv[2],process.argv[3]);
