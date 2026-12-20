// Run after pack-card-media.cjs when the wrapper art or shader changes.
// Only the pack fronts and transparent foil marks are baked. The back of
// each interactive wrapper still uses current prices and live odds.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const bundle = path.join(root, "desktop", "obj", "card-media");
const load = name => fs.readFileSync(path.join(root, name));
const packs = ["standard", "celestial", "eclipse", "currency", "mirror", "jester", "cow"];

async function build() {
  const browser = await chromium.launch({channel:process.env.SSE_PRINT_BROWSER || "msedge",headless:true,
    args:["--enable-unsafe-swiftshader"]});
  try {
    const page = await browser.newPage();
    await page.route("**/*",route=>route.abort());
    for (const name of ["resin","sixty-seven","exalted","divine","chaos","mirror"]) {
      await page.addScriptTag({path:path.join(root,"rank-coins",name+".js")});
    }
    await page.addScriptTag({path:path.join(bundle,"currency-pack.js")});
    const art = (file,mime) => "data:image/"+mime+";base64,"+load("art/unique-pack-"+file).toString("base64");
    const cow=name=>"data:image/webp;base64,"+load("art/unique-vault-cow-"+name+".webp").toString("base64");
    await page.evaluate(images=>{
      window.loadPoe2Script=()=>Promise.resolve();
      window.chrome.webview={};
      window.webviewJson=({type,preview})=>{
        if(type!=="poe2-pack-art")throw Error("Unexpected artwork request");
        return preview==="cow"?images.cow:images;
      };
    },{front:art("front.webp","webp"),back:art("back.jpg","jpeg"),cow:{panel:cow("panel"),frame:cow("frame"),crest:cow("crest")}});

    // Use the exact wrapper renderer in an isolated document. No test API is
    // exported by the application and no user data is read by this process.
    const source=load("unique-vault-logic.js").toString()+"\n"+load("unique-vault.js").toString();
    const end=source.lastIndexOf("window.SSEVault =");
    if(end<0)throw Error("Wrapper entry point changed");
    await page.addScriptTag({content:source.slice(0,end)+
      "dialog=document.body; window.printPack={packs,preparePlate,wrapperPrints,foilSleeve};})();"});
    const images = new Map();
    for(const id of packs){
      const data=await page.evaluate(async id=>{
        const {packs,preparePlate,wrapperPrints,foilSleeve}=window.printPack;
        const product=packs.find(p=>p.id===id);
        const plate=preparePlate(product);
        const faces=await wrapperPrints(document.body,plate);
        if(product.orb && !faces[3])throw Error("Missing film for "+id);
        if((id==="currency"||id==="mirror") && (await plate.src)===plate.plain)throw Error("Missing emblem for "+id);
        const work=document.createElement("canvas");
        const renderer=await foilSleeve(work);
        if(!renderer)throw Error("The pack renderer needs WebGL 2");
        const {draw}=renderer;
        renderer.print(faces,product);
        const poses=id==="jester"?[-.17,-.035,.12]:[-.07];
        const sheet=document.createElement("canvas");
        const ctx=sheet.getContext("2d",{willReadFrequently:true});
        const prints=new Set();
        for(const [i,angle] of poses.entries()){
          draw(angle,.018,0,1,0,544);
          if(!i){sheet.width=work.width*poses.length;sheet.height=work.height;}
          ctx.drawImage(work,i*work.width,0);
          const pixels=ctx.getImageData(i*work.width,0,work.width,work.height).data;
          let lit=0,hash=0;
          for(let j=0;j<pixels.length;j+=4){
            if(pixels[j]+pixels[j+1]+pixels[j+2]>80)lit++;
            hash=(Math.imul(hash,31)+pixels[j])|0;
          }
          if(lit<50000||prints.has(hash))throw Error("Empty or repeated print for "+id);
          prints.add(hash);
        }
        work.getContext("webgl2").getExtension("WEBGL_lose_context")?.loseContext();
        return {face:sheet.toDataURL(),marks:faces[3]?.toDataURL()};
      },id);
      const record=(name,src,w,h)=>{
        const png=Buffer.from(src.split(",")[1],"base64");
        if(!src.startsWith("data:image/png;")||png.readUInt32BE(16)!==w||png.readUInt32BE(20)!==h)
          throw Error("Unexpected dimensions for "+name);
        images.set("shop-"+name+".png",png);
      };
      record(id,data.face,id==="jester"?1632:544,832);
      if(data.marks)record(id+"-marks",data.marks,200,324);
    }
    if(images.size!==11)throw Error("Incomplete wrapper set");
    for(const [name,bytes] of images)fs.writeFileSync(path.join(bundle,name),bytes);
    console.log("Prepared 7 pack fronts, including 3 poses for the 67 Pack, and 4 foil patterns.");
  } finally {await browser.close();}
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1;});

