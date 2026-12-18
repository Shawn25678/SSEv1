// Build the Cards-only resource set from an existing SSE art import and
// explicitly supplied alert files. Never package the source folders or profile.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createHash } = require("node:crypto");
const normalize = name => String(name || "").toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const root = path.resolve(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const hash = bytes => createHash("sha256").update(bytes).digest("hex").slice(0, 24);

function build(iconsDir, soundsDir, emblemFile) {
  if (!iconsDir || !soundsDir || !emblemFile) throw Error("Supply the imported art folder, approved WAV folder and Currency Pack WebP data URL file.");
  const icons = JSON.parse(fs.readFileSync(path.join(iconsDir, "index.json"), "utf8")).icons;
  const ctx = {window:{}};
  vm.runInNewContext(read("unique-vault-data.js"), ctx);
  const catalog = ctx.window.SSEUniqueCatalog;
  const units = JSON.parse(read("unique-vault.js").match(/const currencies=new Map\((\[[\s\S]+?\])\.map\(\(\[art,name,short\]/)[1]);
  if (catalog.length!==526 || units.length!==34) throw Error("Review the release art list after changing the catalog.");
  const map = Object.create(null), files = new Map();
  const aliases = new Map([["Caged_Mammoth","Titan Mitts"],["Vow_of_Noama","Vow of Naoma"]]);
  function add(id, key) {
    if(!/^[0-9a-f]{24}$/.test(key) || map[id]) throw Error("Missing or duplicate card art for "+id);
    const data = fs.readFileSync(path.join(iconsDir, key+".webp"));
    if(data.length<20 || data.length>4194304 || data.toString("ascii",0,4)!=="RIFF" ||
       data.readUInt32LE(4)+8!==data.length || data.toString("ascii",8,12)!=="WEBP")
      throw Error("Invalid WebP for "+id);
    for(let i=12;i<data.length;) {
      const type=data.toString("ascii",i,i+4), size=data.readUInt32LE(i+4);
      if(!["VP8 ","VP8L","VP8X","ALPH"].includes(type) || i+8+size>data.length)
        throw Error("Unexpected WebP chunk for "+id);
      i+=8+size+(size&1);
    }
    map[id]=hash(data);
    files.set(map[id]+".webp",data);
  }
  for(const {id,name,base} of catalog) {
    const named = id!=="Briarpatch" && icons[normalize(name)];
    const alias = aliases.has(id) && icons[normalize(aliases.get(id))];
    const fallback = (id==="Mastered_Domain" || id==="Briarpatch") && icons[normalize(base)];
    add(id, icons["@"+id] || named || alias || fallback);
  }
  for(const [unit,name] of units) add("currency-"+unit,icons[normalize(name)]);
  const images=files.size;
  for(const n of [1,2,3,6]) {
    const file="AlertSound"+n+".wav", data=fs.readFileSync(path.join(soundsDir,file));
    if(data.length<44 || data.length>2097152 || data.toString("ascii",0,4)!=="RIFF" ||
       data.toString("ascii",8,16)!=="WAVEfmt " || data.readUInt16LE(20)!==1 ||
       data.toString("ascii",36,40)!=="data" || data.readUInt32LE(40)+44!==data.length)
      throw Error("Expected a PCM WAV without metadata for "+file);
    files.set(file,data);
  }
  // Only the explicitly listed, validated files are passed to MSBuild.
  files.set("index.json",Buffer.from(JSON.stringify(map)));
  const out=path.join(root,"desktop","obj","card-media");
  fs.mkdirSync(out,{recursive:true});
  for(const [file,data] of files) fs.writeFileSync(path.join(out,file),data);
  const entries=Array.from(files.keys(),name=>'    <EmbeddedResource Include="$(MSBuildThisFileDirectory)'+name+'" LogicalName="cards.'+name+'" />');
  const detail=fs.readFileSync(emblemFile,"utf8").trim();
  if (!/^data:image\/webp;base64,UklGR[a-zA-Z0-9+/]+=*$/.test(detail) || detail.length>2097152)
    throw Error("Expected a preprinted Currency Pack WebP.");
  const stamp=Buffer.from(detail.split(",")[1],"base64");
  if(stamp.toString("ascii",8,16)!=="WEBPVP8X" || stamp.readUInt32LE(4)+8!==stamp.length ||
     stamp.readUIntLE(24,3)!==1199 || stamp.readUIntLE(27,3)!==1199) throw Error("Invalid Currency Pack dimensions.");
  const sheet='(window.SSERankArt ??= {})["currency-pack"] = '+JSON.stringify({w:1200,h:1200,detail})+';\n';
  fs.writeFileSync(path.join(out,"currency-pack.js"),sheet);
  entries.push('    <EmbeddedResource Include="$(MSBuildThisFileDirectory)currency-pack.js" LogicalName="www.rank-coins.currency-pack.js" />');
  fs.writeFileSync(path.join(out,"resources.props"),["<Project>","  <ItemGroup>",...entries,"  </ItemGroup>","</Project>",""].join("\n"));
  console.log(catalog.length+" uniques, "+units.length+" currencies, "+images+" distinct images, 4 alerts");
}
if(require.main===module)build(...process.argv.slice(2));
module.exports={build};
