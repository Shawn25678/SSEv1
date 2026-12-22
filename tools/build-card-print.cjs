// Run from SSE with node tools/build-card-print.cjs. Collects the card, book
// and card back rules from unique-vault.css, with their pictures, so the 3D
// binder can print the same elements the page shows. Add --check to compare.
const fs=require("fs"),path=require("path"),root=path.join(__dirname,"..");
const css=fs.readFileSync(path.join(root,"unique-vault.css"),"utf8").replace(/\r\n/g,"\n").replace(/\/\*[\s\S]*?\*\//g,"");
const kept=new Set(`is-foil is-owned uv-affiliation uv-bookface uv-byline uv-caps uv-card uv-collected-type uv-corruption uv-cover uv-credit uv-crown
 uv-dial uv-emboss uv-engrave uv-ensign uv-film uv-flavour uv-ground uv-heel uv-holder uv-imprint uv-jacket uv-jewels uv-leaf uv-lip
 uv-logo-ink uv-model uv-number uv-ok-hand uv-paper uv-plus uv-pocket uv-printcode uv-printed uv-prism uv-ridge uv-right uv-rim uv-rule uv-seal
 uv-series-67 uv-setline uv-sewn uv-slot uv-spine uv-spread uv-stage uv-pull uv-struck uv-subject uv-turn uv-type-line uv-unavailable uv-vaal-seal
 uv-verse uv-verso uv-book uv-binder uv-list uv-resin-film uv-resin-pair uv-resin-left uv-resin-right uv-resin-lower uv-foil uv-inspect uv-pocket-price uv-wanted-star uv-stackspace`.trim().split(/\s+/));
// Split on a character outside quotes and brackets.
function split(text,mark){
  const parts=[];let depth=0,quote="",from=0;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quote){if(c==="\\")i++;else if(c===quote)quote="";continue;}
    if(c==='"' || c==="'")quote=c;
    else if("([".includes(c))depth++;
    else if(")]".includes(c))depth--;
    else if(c===mark && !depth){parts.push(text.slice(from,i));from=i+1;}
  }
  parts.push(text.slice(from));
  return parts.map(p=>p.trim()).filter(Boolean);
}
function blocks(text){
  const out=[];let depth=0,quote="",from=0,open=0;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quote){if(c==="\\")i++;else if(c===quote)quote="";continue;}
    if(c==='"' || c==="'")quote=c;
    else if(c==="{"){if(!depth++)open=i;}
    else if(c==="}" && !--depth){out.push([text.slice(from,open).trim(),text.slice(open+1,i)]);from=i+1;}
    else if(c===";" && !depth)from=i+1;
  }
  return out;
}
const classes=s=>[...s.matchAll(/\.((?:uv|is)-[\w-]+)/g)].map(m=>m[1]);
// Choices inside :is() count one by one. What :not() names may be missing.
function wanted(selector){
  // A choice that needs the pointer goes; the other choices stay.
  selector=selector.replace(/:is\(((?:[^()]|\([^()]*\))*)\)/g,(all,inner)=>{
    const calm=split(inner,",").filter(s=>!/:(hover|focus|active)/.test(s));
    return calm.length?":is("+calm.join(",")+")":all;
  });
  if(/:(hover|focus|active|disabled|enabled|popover-open)|::(-webkit|backdrop|selection)|data-(turning|holding|valuable|jackpot|forging|sleeving)/.test(selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g,"")))return "";
  if(/:is\([^()]*:(hover|focus)/.test(selector))return "";
  let ok=true;
  const text=selector.replace(/:is\(((?:[^()]|\([^()]*\))*)\)/g,(all,inner)=>{
    const some=split(inner,",").filter(s=>classes(s.replace(/:not\([^)]*\)/g,"")).every(c=>kept.has(c)));
    if(!some.length)ok=false;
    return ":is("+some.join(",")+")";
  });
  const plain=text.replace(/:not\((?:[^()]|\([^()]*\))*\)/g,"");
  return ok && classes(plain).every(c=>kept.has(c)) && (classes(plain).length || /\[data-(print|faction|v-unfold)|^#unique-vault$/.test(plain))?text:"";
}
// Rules the whole page shares.
const rules=[["","*{box-sizing:border-box}"],["","[hidden]{display:none!important}"],
  ["","button{appearance:none;font:inherit;color:inherit;margin:0;padding:0;border:1px solid transparent;border-radius:2px;background:none;text-align:center}"]];
(function walk(text,media,box){
  for(const [head,body] of blocks(text)){
    if(head.startsWith("@media")){walk(body,[...media,head.slice(6).trim()],box);continue;}
    if(head.startsWith("@container")){walk(body,media,[...box,head]);continue;}
    if(head.startsWith("@property")){rules.push([media.join(" and "),head+"{"+body.trim()+"}"]);continue;}
    if(head.startsWith("@"))continue;
    const list=split(head,",").map(wanted).filter(Boolean);
    if(!list.length)continue;
    let use=body;
    // The dialog itself only lends its variables.
    if(list.every(s=>s==="#unique-vault"))use=split(body,";").filter(d=>d.startsWith("--")).join(";");
    use=split(use,";").filter(d=>!/^(animation|transition|will-change|cursor|touch-action|pointer-events|user-select)\b/.test(d)).join(";").replace(/\s+/g," ");
    if(use)rules.push([media.join(" and "),box.map(b=>b+"{").join("")+list.join(",")+"{"+use+"}"+"}".repeat(box.length)]);
  }
})(css,[],[]);
// The frame metal and the brass are far larger than any card shows them.
// Decoding them took most of the time of a print, so prints use small copies.
const small={"art/unique-vault-standard.webp":"unique-vault-standard.webp","art/unique-vault-holo.webp":"unique-vault-holo.webp",
  "art/unique-vault-gold.webp":"unique-vault-gold.webp","art/unique-reveal.png":"unique-reveal.webp"};
const files=new Map(),types={png:"png",jpg:"jpeg",webp:"webp"};
let text=rules.map(([media,rule])=>JSON.stringify([media,rule.replace(/url\("?((?:art|rank-coins)\/[^")]+)"?\)/g,(all,src)=>{
  if(!files.has(src))files.set(src,files.size);
  return "url(@"+files.get(src)+"@)";
})])).join(",\n");
const pictures=[...files.keys()].map(name=>{
  const src=small[name]?path.join(__dirname,"print-art",small[name]):path.join(root,name);
  return JSON.stringify("data:image/"+types[path.extname(src).slice(1)]+";base64,"+fs.readFileSync(src).toString("base64"));
}).join(",\n");
const out="// Made by tools/build-card-print.cjs from unique-vault.css. Don't edit.\nwindow.SSEPrintCss={rules:[\n"+text+"\n],pictures:[\n"+pictures+"\n]};\n";
const file=path.join(root,"rank-coins/print-css.js");
if(process.argv.includes("--check")){
  if(!fs.existsSync(file) || fs.readFileSync(file,"utf8").replace(/\r\n/g,"\n")!==out){console.error("rank-coins/print-css.js is out of date. Run node tools/build-card-print.cjs");process.exit(1);}
  console.log("Card print rules match unique-vault.css.");
}else{
  fs.writeFileSync(file,out);
  console.log(rules.length+" rules, "+Math.round(text.length/1024)+" KB of CSS, "+Math.round(out.length/1024)+" KB with "+files.size+" pictures: "+[...files.keys()].join(", "));
}
