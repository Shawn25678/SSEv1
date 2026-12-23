// Prints a card, a pocket or a cover from the page onto a canvas, with the
// page's own rules. The 3D binder and inspect view use these as textures, so
// what turns in 3D is the same print that lies still.
window.SSEPrint=(()=>{
  const cache=new Map(),NS="http://www.w3.org/1999/xhtml",ROOM=26e6;
  let ids=0,held=0;
  const plain="margin:0;padding:0;border:0;background:none;box-shadow:none;filter:none;transform:none;translate:none;scale:none;rotate:none;opacity:1;clip-path:none;mask:none;outline:0;overflow:visible;visibility:visible;display:block;box-sizing:content-box;inset:auto;left:0;top:0;position:absolute;";
  const used=new Map(),written=[];
  const markup=text=>encodeURIComponent(text.replaceAll("&","&amp;").replaceAll("<","&lt;"));
  // A rule as it goes into a print. They carry over a megabyte of pictures, so
  // each is prepared once.
  function ruleText(i){
    if(!written[i]){
      const {rules,pictures}=window.SSEPrintCss;
      const css=rules[i][1].replace(/url\(@(\d+)@\)/g,(_,n)=>'url("'+pictures[n]+'")');
      written[i]={text:markup(css+"\n"),filters:[...css.matchAll(/url\(\\?["']?#([\w-]+)/g)].map(m=>m[1])};
    }
    return written[i];
  }
  // Everything a rule can look at. Names, texts and pictures differ from card
  // to card, but no rule depends on them.
  function shapeOf(tree){
    let out="";
    (function walk(node){
      out+="<"+node.localName;
      for(const {name,value} of node.attributes){
        if(name==="src" || name==="alt" || name==="title" || name==="aria-label")continue;
        out+=" "+name+"="+(name==="style"?value.includes("--rx:"):value);
      }
      for(const child of node.children)walk(child);
      out+=">";
    })(tree);
    return out;
  }
  // Only the rules and pictures this element needs. Finding them is slower
  // than reusing them, so elements with the same shape share the answer.
  async function rulesFor(tree,shape,pause){
    const media=[...new Set(window.SSEPrintCss.rules.map(r=>r[0]))].filter(m=>m && matchMedia(m).matches);
    const key=shape+"|"+media.join();
    let css=used.get(key);
    if(css!==undefined)return css;
    const {rules}=window.SSEPrintCss,parts=[];
    const needed=([when,rule])=>{
      if(when && !media.includes(when))return false;
      if(rule.startsWith("@property"))return true;
      const at=rule.startsWith("@")?rule.indexOf("{")+1:0;
      const selector=rule.slice(at,rule.indexOf("{",at)).replace(/::?(before|after)/g,"");
      try{return tree.matches(selector) || !!tree.querySelector(selector);}catch{return true;}
    };
    let from=performance.now();
    for(let i=0;i<rules.length;i++){
      if(needed(rules[i]))parts.push(ruleText(i));
      if(pause && performance.now()-from>3){await pause();from=performance.now();}
    }
    css={filters:[...new Set(parts.flatMap(p=>p.filters))],text:parts.map(p=>p.text).join("")+
      markup("[data-shell]::before,[data-shell]::after{display:none!important}\n*,*::before,*::after{animation:none!important;transition:none!important}")};
    if(used.size>60)used.clear();
    used.set(key,css);
    return css;
  }
  // The element inside plain copies of its parents, so inherited values and
  // container sizes stay the same.
  function stage(el,root,copy,box){
    let inner=copy;
    for(let node=el.parentElement;node;node=node.parentElement){
      const shell=node.cloneNode(false),style=getComputedStyle(node);
      let w=parseFloat(style.width),h=parseFloat(style.height);
      if(style.boxSizing==="border-box"){
        w-=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+parseFloat(style.borderLeftWidth)+parseFloat(style.borderRightWidth);
        h-=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth);
      }
      shell.setAttribute("style",(shell.getAttribute("style")||"")+";"+plain+"width:"+w+"px;height:"+h+"px;container-type:"+style.containerType+";"+
        (node===root?"color:"+style.color+";font:"+style.font.replaceAll('"',"'")+";":""));
      shell.toggleAttribute("data-shell",true);
      for(const name of ["hidden","data-turning","data-tilting","data-back","data-solid","data-forging","data-sleeving"])shell.removeAttribute(name);
      // A card is printed lying still, whatever the pointer is doing to it.
      for(const name of ["--px","--py","--rx","--ry","--hand-turn","--film-strength","--film-x","--film-y","--film-angle"])shell.style.removeProperty(name);
      shell.append(inner);
      inner=shell;
      if(node===root)break;
    }
    const pad=document.createElement("div");
    pad.setAttribute("style","position:absolute;left:"+box.pad+"px;top:"+box.pad+"px");
    pad.append(inner);
    return pad;
  }
  // Several versions of a card load as one picture, side by side. Loading is the
  // slow part, and each one stays inside its own box.
  async function draw(nodes,css,box,w,h,pause){
    // Colour filters live in the page. A print needs its own copy.
    const filters=css.filters.map(id=>document.getElementById(id)).filter(Boolean).map(f=>new XMLSerializer().serializeToString(f)).join("");
    const many=nodes.length,open=i=>'<svg x="'+i*w+'" y="0" width="'+w+'" height="'+h+'" viewBox="0 0 '+box.w+" "+box.h+'"><foreignObject width="100%" height="100%"><div xmlns="'+NS+'">',close="</div></foreignObject></svg>";
    const head='<svg xmlns="http://www.w3.org/2000/svg" width="'+w*many+'" height="'+h+'"><defs>'+filters+'</defs>'+open(0)+'<style>',
      tail="</style>"+nodes.map(node=>new XMLSerializer().serializeToString(node)).reduce((all,node,i)=>all+close+open(i)+node)+close+"</svg>";
    const img=new Image();
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(head)+css.text+encodeURIComponent(tail);
    await img.decode();
    const out=[];
    for(let i=0;i<many;i++){
      if(pause)await pause();
      const canvas=document.createElement("canvas");
      canvas.width=w;canvas.height=h;
      canvas.getContext("2d").drawImage(img,-i*w,0,w*many,h);
      out.push(canvas);
    }
    return out;
  }
  // Where a part sits on its card, before any tilt or turn.
  function place(node,el){
    let x=0,y=0,{w,h}=size(node);
    for(let n=node;n && n!==el;n=n.offsetParent){
      const s=getComputedStyle(n),up=n.offsetParent;
      // Cards in pockets are laid out larger and scaled down to stay sharp.
      const [a,b=a]=s.scale==="none"?[1]:s.scale.split(" ").map(Number);
      if(a!==1 || b!==1){
        const [ox,oy]=s.transformOrigin.split(" ").map(parseFloat);
        x=ox+(x-ox)*a;y=oy+(y-oy)*b;w*=Math.abs(a);h*=Math.abs(b);
      }
      if(s.position==="absolute"){x+=parseFloat(s.left)+parseFloat(s.marginLeft);y+=parseFloat(s.top)+parseFloat(s.marginTop);}
      else{x+=n.offsetLeft;y+=n.offsetTop;}
      if(up){x+=up.clientLeft;y+=up.clientTop;}
    }
    return {x,y,w,h};
  }
  function size(el){
    const s=getComputedStyle(el),whole=s.boxSizing==="border-box" || !(el.offsetWidth-el.clientWidth || parseFloat(s.paddingLeft) || parseFloat(s.paddingTop));
    const w=parseFloat(s.width),h=parseFloat(s.height);
    return whole && w>0 && h>0?{w,h}:{w:el.offsetWidth,h:el.offsetHeight};
  }
  // While something is moving, one heavy step per picture on screen is enough.
  let steps=Promise.resolve();
  const step=()=>steps=steps.then(()=>new Promise(ok=>{
    const go=()=>{cancelAnimationFrame(frame);clearTimeout(late);setTimeout(ok);},frame=requestAnimationFrame(go),late=setTimeout(go,40);
  }));
  // Returns the print and, for a foil, what its moving layer adds:
  // colour = base + foil * gain. Sizes are in the element's own pixels.
  function print(el,{root,art,density=devicePixelRatio||1,pad=0,without="",hide="",style="",still=false,calm=false,gone=null}={}){
    const {w,h}=size(el);
    if(!(w>1 && h>1))return Promise.resolve(null);
    const copy=el.cloneNode(true);
    for(const node of without?copy.querySelectorAll(without):[])node.remove();
    for(const node of copy.querySelectorAll(".uv-model canvas"))node.remove();
    for(const node of [copy,...copy.querySelectorAll(".lit")])node.classList.remove("lit");
    const own=copy.getAttribute("style")||"";
    copy.setAttribute("style",own+";position:absolute;inset:auto;left:0;top:0;margin:0;transform:none;translate:none;scale:none;rotate:none;visibility:visible;opacity:1;width:"+w+"px;height:"+h+"px;box-sizing:border-box;"+style);
    for(const node of hide?copy.querySelectorAll(hide):[])node.style.setProperty("visibility","hidden","important");
    const key=[copy.outerHTML,hide,style,el.parentElement?.className,w,h,density,pad,without,innerWidth,innerHeight].join("|");
    const known=cache.get(key);
    if(known){known.wanted?.push(gone);cache.delete(key);cache.set(key,known);return known;}
    const box={pad,w:w+2*pad,h:h+2*pad},pw=Math.round(box.w*density),ph=Math.round(box.h*density);
    const foils=[...copy.querySelectorAll(still?".none":".uv-printed>.uv-engrave canvas,.uv-struck .uv-seal")];
    const live=[...el.querySelectorAll(still?".none":".uv-printed>.uv-engrave canvas,.uv-struck .uv-seal")];
    const places=live.map(layer=>{
      const r=place(layer,el);
      return {x:(r.x+pad)*density,y:(r.y+pad)*density,w:r.w*density,h:r.h*density};
    });
    // Read the page around it now. The caller may take it away while it prints.
    const tree=stage(el,root,copy,box);
    // One heavy step per frame, and none for a card that has already left.
    const wanted=[gone],pause=calm?async()=>{await step();if(wanted.every(g=>g?.()))throw Error("The card has left");}:null;
    const job=(async()=>{
      for(const img of copy.querySelectorAll("img")){
        const src=img.getAttribute("src");
        img.removeAttribute("srcset");
        if(src && !src.startsWith("data:"))img.setAttribute("src",(await art?.(src).catch(()=>null))?.src||"");
      }
      if(pause)await pause();
      const css=await rulesFor(tree,shapeOf(tree),pause);
      const tint=c=>{for(const f of foils)f.setAttribute("style","background:"+c);};
      if(pause)await pause();
      tint("#000");
      const nodes=[tree];
      if(foils.length){nodes.push(tree.cloneNode(true));tint("#fff");nodes.reverse();}
      const [under,over]=await draw(nodes,css,box,pw,ph,pause);
      if(!over)return {id:++ids,base:under,gain:null,foils:[],pad,density,w,h};
      const ctx=over.getContext("2d");
      ctx.globalCompositeOperation="difference";
      ctx.drawImage(under,0,0);
      return {id:++ids,base:under,gain:over,foils:places,pad,density,w,h};
    })();
    job.wanted=wanted;
    cache.set(key,job);
    // Keep the latest prints, up to about 100 MB of them.
    job.then(sheet=>{
      job.wanted=null;
      job.pixels=pw*ph*(sheet.gain?2:1);held+=job.pixels;
      for(const [old,other] of cache){
        if(held<=ROOM || other===job)break;
        if(!other.pixels)continue;
        cache.delete(old);held-=other.pixels;
      }
    },()=>cache.delete(key));
    return job;
  }
  // The print as it looks now, with the foil's current picture.
  let scratch;
  function compose(sheet,layers,ctx,x,y,w,h){
    ctx.drawImage(sheet.base,x,y,w,h);
    if(!sheet.gain || !layers.length)return;
    scratch??=document.createElement("canvas");
    sheet.foils.forEach((place,i)=>{
      const layer=layers[i];
      if(!layer?.width || !place.w || !layer.closest(".uv-printed,.uv-struck"))return;
      const pw=Math.ceil(place.w),ph=Math.ceil(place.h);
      scratch.width=pw;scratch.height=ph;
      const g=scratch.getContext("2d");
      g.drawImage(sheet.gain,-place.x,-place.y);
      g.globalCompositeOperation="multiply";
      g.drawImage(layer,0,0,place.w,place.h);
      ctx.save();
      ctx.globalCompositeOperation="lighter";
      const k=w/sheet.base.width,j=h/sheet.base.height;
      ctx.drawImage(scratch,x+place.x*k,y+place.y*j,pw*k,ph*j);
      ctx.restore();
    });
  }
  const layersOf=el=>[...el.querySelectorAll(".uv-printed>.uv-engrave canvas,.uv-struck .uv-seal")];
  return {print,compose,layersOf,place,size,step,clear(){cache.clear();used.clear();held=0;}};
})();
