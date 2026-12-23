// Real 3D cards for the inspect view and the binder. unique-vault.js keeps the
// rules, the pointer and the sound; the prints come from print.js.
window.SSEBook=(()=>{
  const T=window.THREE,P=window.SSEPrint,{PI,sin,cos,exp,min,max,abs,hypot}=Math;
  const clamp=(v,a=0,b=1)=>min(b,max(a,v)),mix=(a,b,k)=>a+(b-a)*k;
  // The page looks at its cards from this far away, in pixels.
  const EYE=1050;
  const layered={transparent:true,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor};
  const shader=(uniforms,vertexShader,fragmentShader,extra)=>new T.ShaderMaterial({uniforms:Object.fromEntries(Object.entries(uniforms).map(([k,v])=>[k,{value:v}])),vertexShader,fragmentShader,...extra});
  const seen=`varying vec2 st;varying vec3 vn,vp;
    void main(){st=uv;vn=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);vp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
  // Light comes from the upper left. At rest it adds nothing, so a card lying
  // still looks exactly like its print.
  const light=`
    uniform float lit;
    float sweep(vec3 n,vec2 at,float wide){
      float s=at.x-.42*at.y+n.x*2.9-n.y*1.7;
      return exp(-s*s*wide);
    }
    float shade(vec3 n){return 1.+lit*(clamp(dot(n,normalize(vec3(-.42,.5,1.)))-.836,-1.,1.)*.34);}`;
  let shared=null,built=null,faults=0;

  function build(){
    const canvas=document.createElement("canvas");
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:"high-performance",failIfMajorPerformanceCaveat:true});
    if(!gl)throw Error("No graphics card for the 3D cards");
    const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
    renderer.setClearColor(0,0);
    renderer.debug.checkShaderErrors=!!window.SSETableDebug;
    canvas.className="uv-solid";canvas.setAttribute("aria-hidden","true");
    const sharp=min(8,renderer.capabilities.getMaxAnisotropy());
    const dot=document.createElement("canvas");dot.width=dot.height=1;dot.getContext("2d");
    const texture=(source,mips=true)=>{
      const t=new T.Texture(source);
      t.colorSpace=T.NoColorSpace;t.premultiplyAlpha=true;t.anisotropy=mips?sharp:1;
      t.generateMipmaps=mips;t.minFilter=mips?T.LinearMipmapLinearFilter:T.LinearFilter;t.needsUpdate=true;
      return t;
    };
    const self={canvas,gl,renderer,blank:texture(dot,false),texture,quad:new T.PlaneGeometry(1,1),busy:null};
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();if(built===self){built=null;shared=null;}self.busy?.lost();});
    return self;
  }
  function prepare(){
    if(shared)return shared;
    const self=shared=Promise.resolve().then(build).then(s=>{if(shared===self)built=s;return s;})
      .catch(error=>{faults++;if(shared===self)shared=null;throw error;});
    return self;
  }
  const lost=s=>s.gl.isContextLost();
  // Three.js drops a shader with the last thing that used it, and building it
  // again held up every new card. There are only a few, so they stay.
  const keep=()=>{for(const p of built?.renderer.info.programs||[])if(!p.kept){p.kept=true;p.usedTimes++;}};
  const free=node=>{
    keep();
    node.traverse(o=>{
      if(!o.material)return;
      for(const u of Object.values(o.material.uniforms||{}))if(u.value?.isTexture && u.value.owned){u.value.dispose();u.value=null;}
      o.material.dispose();
      if(o.geometry.owned)o.geometry.dispose();
    });
  };
  // A print keeps its texture for as long as the scene that made it.
  const own=t=>{t.owned=true;return t;};

  // One printed side: the still print, plus what its moving foil adds.
  function side(s,print,layers,item){
    const u={base:own(s.texture(print.base)),gain:print.gain?own(s.texture(print.gain)):s.blank,foil:s.blank,place:new T.Vector4(0,0,1,1),
      relief:s.blank,spot:new T.Vector4(0,0,1,1),lit:0,gloss:1,focus:0,ring:new T.Vector3(1,.88,.63),px:new T.Vector2(1/300,1/450)};
    const place=print.foils[0],layer=layers[0];
    let foil=null;
    if(print.gain && place && layer){
      const W=print.base.width,H=print.base.height;
      u.place.set(place.x/W,1-(place.y+place.h)/H,place.w/W,place.h/H);
      foil=own(s.texture(layer,false));u.foil=foil;
    }
    if(item){u.relief=item.map;u.spot.copy(item.spot);}
    const mesh=new T.Mesh(s.quad,shader(u,seen,light+`
      uniform sampler2D base,gain,foil,relief;uniform vec4 place,spot;uniform vec2 px;uniform float gloss,focus;uniform vec3 ring;
      varying vec2 st;varying vec3 vn,vp;
      float under(vec2 at,float blur){
        vec2 q=(at-spot.xy)/spot.zw;
        vec2 in2=step(vec2(0.),q)*step(q,vec2(1.));
        return textureLod(relief,q,blur).a*in2.x*in2.y;
      }
      void main(){
        // Prints are denser than the screen. Without the bias a card lying
        // still would be mixed with its half-size copy and look soft.
        vec4 c=texture(base,st,-.7);
        vec2 f=(st-place.xy)/place.zw;
        if(f.x>=0. && f.y>=0. && f.x<=1. && f.y<=1.)c.rgb+=texture(gain,st,-.7).rgb*texture(foil,f).rgb;
        // The item is a flat picture on the card. The app's own item light
        // draws it, and it keeps its printed shadow.
        float dark=1.-(1.-.55*under(st+vec2(0.,.0035),2.2))*(1.-.4*under(st+vec2(0.,.012),4.));
        c.rgb*=1.-dark;
        vec2 q=(st-spot.xy)/spot.zw;
        if(q.x>0. && q.y>0. && q.x<1. && q.y<1.){vec4 i=texture(relief,q,-.7);c.rgb=c.rgb*(1.-i.a)+i.rgb;}
        vec3 n=normalize(vn);if(!gl_FrontFacing)n=-n;
        vec2 at=st-.5;
        float lum=dot(c.rgb,vec3(.3,.59,.11));
        c.rgb*=shade(n);
        // Metal and varnish catch the light as the card turns.
        vec2 rim=.5-abs(at);
        float metal=max(1.-smoothstep(.028,.034,min(rim.x,rim.y*1.5)),.45*smoothstep(.33,.36,at.y));
        c.rgb+=lit*c.a*(vec3(1.,.9,.74)*sweep(n,at,26.)*metal*(lum*1.1+.05)+vec3(.8,.9,1.)*sweep(n,at,14.)*.034*gloss);
        vec2 line=step(rim,px*2.);
        c=mix(c,vec4(ring,1.),focus*max(line.x,line.y));
        gl_FragColor=c;
      }`,{...layered,depthWrite:true}));
    return {mesh,u:mesh.material.uniforms,foil,layer};
  }

  // A clear sleeve or a rigid loader over one side.
  function film(s,print,rigid){
    return new T.Mesh(s.quad,shader({base:own(s.texture(print.base)),lit:0,rigid:rigid?1:0},seen,light+`
      uniform sampler2D base;uniform float rigid;varying vec2 st;varying vec3 vn,vp;
      void main(){
        vec4 c=texture(base,st,-.7);
        vec3 n=normalize(vn);if(!gl_FrontFacing)n=-n;
        vec2 at=st-.5;
        float a=sweep(n,at,9.),b=sweep(n,at+vec2(.34,0.),90.);
        vec3 shine=vec3(.86,.94,1.)*(a*.04+b*(.06+.07*rigid));
        shine+=.03*lit*vec3(.5,.7,1.)*pow(1.-clamp(n.z,0.,1.),2.);
        gl_FragColor=vec4(c.rgb+lit*shine,c.a);
      }`,{...layered}));
  }

  // The four cut edges, w by h and as thick as the card or its loader.
  function edges(w,h,deep,clear){
    const p=[],u=[],n=[],index=[],x=w/2,y=h/2,z=deep/2;
    const wall=(a,b,normal)=>{
      const at=p.length/3;
      p.push(...a,-z,...a,z,...b,z,...b,-z);u.push(0,0,0,1,1,1,1,0);
      for(let i=0;i<4;i++)n.push(...normal,0);
      index.push(at,at+1,at+2,at,at+2,at+3);
    };
    wall([x,-y],[x,y],[1,0]);wall([-x,y],[-x,-y],[-1,0]);wall([x,y],[-x,y],[0,1]);wall([-x,-y],[x,-y],[0,-1]);
    const g=new T.BufferGeometry();g.owned=true;
    g.setAttribute("position",new T.BufferAttribute(new Float32Array(p),3));g.setAttribute("uv",new T.BufferAttribute(new Float32Array(u),2));
    g.setAttribute("normal",new T.BufferAttribute(new Float32Array(n),3));g.setIndex(new T.BufferAttribute(new Uint16Array(index),1));
    return new T.Mesh(g,shader({clear:clear?1:0,lit:0},seen,light+`
      uniform float clear;varying vec2 st;varying vec3 vn,vp;
      void main(){
        vec3 n=normalize(vn);float k=st.y;
        // Pressed paper with a dark core, or polished acrylic.
        vec3 paper=mix(mix(vec3(.52,.34,.18),vec3(.93,.85,.71),smoothstep(0.,.24,k)),vec3(.36,.22,.14),smoothstep(.1,0.,abs(k-.5)));
        paper=mix(paper,vec3(.55,.36,.2),smoothstep(.8,1.,k));
        float g=.5+.5*n.x*-.6+.3*n.y;
        vec4 card=vec4(paper*(.62+.5*g),1.);
        float rim=smoothstep(.3,.5,abs(k-.5));
        vec3 glass=mix(vec3(.4,.52,.64),vec3(.9,.96,1.),rim)*(.55+.6*g)+vec3(1.)*exp(-pow((st.x-.5)*5.+n.x*2.,2.))*.25;
        gl_FragColor=mix(card,vec4(glass*.62,.62),clear);
      }`,{...layered,side:T.DoubleSide,depthWrite:!clear}));
  }

  // The soft shadow under a card, worked out exactly for a rectangle.
  function shadow(){
    return new T.Mesh(new T.PlaneGeometry(1,1),shader({box:new T.Vector4(),size:new T.Vector2(1,1),soft:17,dark:.72},
      `varying vec2 at;uniform vec2 size;void main(){at=position.xy*size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
      varying vec2 at;uniform vec4 box;uniform float soft,dark;
      vec2 erf2(vec2 x){vec2 s=sign(x),a=abs(x);x=1.+(.278393+(.230389+.078108*(a*a))*a)*a;x*=x;return s-s/(x*x);}
      void main(){
        vec2 lo=(at-box.xy+box.zw)/(soft*1.4142),hi=(at-box.xy-box.zw)/(soft*1.4142);
        vec2 q=.5*(erf2(lo)-erf2(hi));
        gl_FragColor=vec4(0.,0.,0.,dark*q.x*q.y);
      }`,{...layered,depthTest:false}));
  }

  // What a card in the hand is printed from: its two sides, the item by itself
  // and any sleeves.
  function sheetsOf(stage,{art,gone}){
    const front=stage.querySelector(".uv-turn>.uv-card"),back=stage.querySelector(".uv-turn>.uv-verso"),root=stage.closest("#unique-vault");
    const density=max(1.5,min(2.5,(devicePixelRatio||1)*1.5)),opts={root,art,density,calm:true,gone};
    const model=front.dataset.print==="standard" && front.querySelector(".uv-subject .uv-model img[src]")?.closest(".uv-model");
    const films=el=>[...el.querySelectorAll(":scope>.uv-jacket")];
    const jobs=[P.print(front,{...opts,hide:".uv-jacket"+(model?",.uv-model":"")}),P.print(back,{...opts,hide:".uv-jacket"}),
      model?P.print(model,{...opts,style:"filter:none"}):null,
      ...[front,back].flatMap(el=>films(el).map(j=>P.print(j,{...opts,pad:2})))];
    return {jobs,model,films};
  }
  const pictures=stage=>Promise.all([...stage.querySelectorAll(".uv-turn img[src]")].map(img=>img.complete?0:img.decode().catch(()=>0)));
  // Print a card before it is needed. The prints wait in the usual store.
  async function ahead(stage,{art,gone}){
    await pictures(stage);
    // The item is centred, and a foil printed, once its picture has been read.
    const front=stage.querySelector(".uv-turn>.uv-card"),item=front.querySelector(".uv-model img[src]:not([data-currency-art])")?.closest(".uv-model");
    const ready=()=>(!front.querySelector(".uv-engrave canvas") || front.classList.contains("uv-printed")) && (!item || item.style.getPropertyValue("--art-x"));
    for(let i=0;!ready();i++){
      if(i>40 || gone())return;
      await new Promise(done=>setTimeout(done,40));
    }
    if(!gone())await Promise.all(sheetsOf(stage,{art,gone}).jobs);
  }

  // --- one card in the hand. "stage" is the button the flat card lives in.
  function card(stage,{art,relight,still=()=>false,enter=true,lost:onLost}){
    let s=null,scene,camera,body,parts=[],shade,item=null,live=null,closed=false,shown=false,frame=0,last=0,ticket=0,w=0,h=0,mx=0,my=0;
    let angle=0,held=null,tx=0,ty=0,x=0,y=0,entry=1,dirty=true,busy=false,again=false,key="";
    const root=stage.closest("#unique-vault");
    // The flat card shows while the window changes size.
    let wide=stage.clientWidth,resized=0;
    const watch=new ResizeObserver(()=>requestAnimationFrame(()=>{
      if(closed || stage.clientWidth===wide)return;
      wide=stage.clientWidth;
      if(!shown && !resized)return;
      hide();enter=false;clearTimeout(resized);
      resized=setTimeout(()=>{resized=0;if(stage.isConnected)refresh();},160);
    }));
    watch.observe(stage);
    const face=q=>stage.querySelector(".uv-turn>"+q);
    async function make(){
      const front=face(".uv-card"),back=face(".uv-verso");
      if(!front || !back)return null;
      // A foil is worth printing once its first picture is there. The flat
      // card shows until then, and touch() brings this back.
      if(front.querySelector(".uv-engrave canvas") && !front.classList.contains("uv-printed"))return null;
      // Artwork is centred by its own outline, which needs the loaded picture.
      await pictures(stage);
      await new Promise(requestAnimationFrame);
      const {jobs,model,films}=sheetsOf(stage,{art,gone:()=>closed});
      const at=ticket,sheets=[...films(front).map(j=>[j,1,P.place(j,front)]),...films(back).map(j=>[j,-1,P.place(j,back)])];
      const size=P.size(front),spot=model && P.place(model,front);
      const [a,b,c,...plastic]=await Promise.all(jobs);
      if(at!==ticket || !a || !b)return null;
      return {front,back,a,b,c,spot,size,sheets,plastic};
    }
    function assemble(made){
      const next=new T.Group(),list=[],{size,sheets}=made,W=size.w,H=size.h;
      const rigid=sheets.find(([j])=>j.dataset.fit==="loader");
      const thick=3.4,half=thick/2;
      const add=mesh=>{next.add(mesh);list.push(mesh);return mesh;};
      let flat=null;
      if(made.c){
        const {x:px,y:py,w:pw,h:ph}=made.spot;
        flat={still:own(s.texture(made.c.base)),spot:new T.Vector4(px/W,1-(py+ph)/H,pw/W,ph/H)};
      }
      if(flat)flat.map=flat.still;
      const front=side(s,made.a,P.layersOf(made.front),flat),back=side(s,made.b,P.layersOf(made.back));
      front.mesh.scale.set(W,H,1);front.mesh.position.z=half;
      back.mesh.scale.set(W,H,1);back.mesh.position.z=-half;back.mesh.rotation.y=PI;
      back.u.gloss.value=1.8;
      const mirror=made.front.dataset.look==="mirror";
      for(const f of [front,back]){f.u.px.value.set(1/W,1/H);if(mirror)f.u.ring.value.set(.725,.9,1);}
      add(front.mesh);add(back.mesh);
      add(edges(W-.6,H-.6,thick,false));
      const wall=rigid?half+7:0;
      sheets.forEach(([jacket,way,box],i)=>{
        const print=made.plastic[i];
        if(!print)return;
        const loader=jacket.dataset.fit==="loader",m=add(film(s,print,loader));
        m.scale.set(box.w+4,box.h+4,1);
        const cx=box.x+box.w/2-W/2;
        m.position.set(way*cx,H/2-box.y-box.h/2,way*(loader?wall:half+.8));
        if(way<0)m.rotation.y=PI;
        m.renderOrder=loader?4:3;
        if(loader && way>0){
          const e=add(edges(box.w,box.h,wall*2,true));
          e.position.set(cx,m.position.y,0);e.renderOrder=3.5;
        }
      });
      if(body){scene.remove(body);dropItem();free(body);}
      body=next;parts=list;item=flat;
      body.front=front;body.back=back;body.thick=rigid?wall:half;
      scene.add(body);w=W;h=H;
      shade.position.z=-body.thick-26;
    }
    function dropItem(){
      if(live){live.map.dispose();live=null;}
      if(item && body){body.front.u.relief.value=item.still;body.front.u.spot.value.copy(item.spot);}
      if(item)item.still.owned=true;
    }
    function fit(){
      // Room for a turn towards the viewer, and for the shadow.
      mx=Math.round(w*.42);my=Math.round(h*.2);
      const cw=stage.clientWidth+2*mx,ch=stage.clientHeight+2*my,d=devicePixelRatio||1;
      if(s.canvas.dataset.size!==cw+"x"+ch+"x"+d){
        s.canvas.dataset.size=cw+"x"+ch+"x"+d;
        s.renderer.setPixelRatio(d);s.renderer.setSize(cw,ch,false);
        Object.assign(s.canvas.style,{left:-mx+"px",top:-my+"px",width:cw+"px",height:ch+"px"});
      }
      camera.aspect=cw/ch;camera.fov=2*Math.atan(ch/2/EYE)*180/PI;camera.position.z=EYE;camera.updateProjectionMatrix();
      shade.scale.set(cw*1.2,ch*1.2,1);shade.material.uniforms.size.value.set(cw*1.2,ch*1.2);
    }
    // Print the card as it is dressed now. The flat card stays visible until
    // the first print is ready, and the old one until the next is.
    async function refresh(){
      if(closed)return;
      // A new finish redraws the whole stage, which takes this canvas off it.
      if(shown && s.canvas.parentNode!==stage)stage.append(s.canvas);
      if(busy){again=true;ticket++;return;}
      busy=true;
      try{
        s=await prepare();
        if(closed)return;
        if(!scene){
          scene=new T.Scene();camera=new T.PerspectiveCamera(30,1,100,4000);shade=shadow();shade.renderOrder=-1;scene.add(shade);
        }
        const now=stage.innerHTML.replace(/<canvas[^>]*><\/canvas>/g,"").replace(/ style="[^"]*"| class="[^"]*"/g,"")+stage.clientWidth+devicePixelRatio;
        if(now!==key || !body){
          const made=await make();
          if(closed || !made)return;
          const first=!body;
          assemble(made);key=now;
          relight?.();
          // Hand the prints to the graphics card one per frame, and size the
          // picture in a frame of its own. The flat card shows until then.
          if(first && !shown && !still() && (!s.busy || s.busy===self)){
            const sheets=new Set(parts.flatMap(m=>Object.values(m.material.uniforms).map(u=>u.value).filter(v=>v?.isTexture && v.owned)));
            for(const t of sheets){
              await P.step();
              if(closed)return;
              if(!lost(s))s.renderer.initTexture(t);
            }
            await P.step();
            if(closed)return;
            if(!s.busy){fit();await P.step();if(closed)return;}
          }
        }
        if(!shown){
          s.busy?.close?.();s.busy=self;shown=true;
          stage.append(s.canvas);
          entry=still() || !enter?1:0;
        }
        fit();dirty=true;draw(performance.now());
        stage.toggleAttribute("data-solid",true);
        wake();
      }catch(error){if(!closed){console.warn("Using the flat card",error);hide();}}
      finally{busy=false;if(again && !closed){again=false;refresh();}}
    }
    function pose(dt){
      const k=1-exp(-13*dt);
      x+=(tx-x)*k;y+=(ty-y)*k;
      entry=min(1,entry+dt/.5);
      const e=1-(1-entry)**3,turn=held??angle;
      const yaw=turn*PI,open=abs(sin(yaw));
      const wide=body.thick>4;
      body.rotation.set(0,0,0);
      body.rotation.order="YXZ";
      // Tilts belong to the side facing the viewer.
      body.rotation.y=yaw+x*.16+(1-e)*-.3;
      body.rotation.x=-y*.13+(1-e)*.12;
      body.position.z=-body.thick-open*w*(wide?.62:.42)-(1-e)*90;
      const lean=clamp(hypot(x*.9,y*.9)*.9+open*1.6+(1-e)*1.4);
      for(const m of parts)if(m.material.uniforms.lit)m.material.uniforms.lit.value=lean;
      const tilt=sin(body.rotation.y);
      const sh=shade.material.uniforms,half=max(3,abs(cos(body.rotation.y))*w/2);
      sh.box.value.set(-tilt*20,-15-(1-e)*14+body.rotation.x*30,half,h/2);
      sh.soft.value=17+open*10+(1-e)*14;sh.dark.value=(.72-.2*(1-e))*(1-.6*open);
      const focus=stage.matches(":focus-visible")?1:0;
      body.front.u.focus.value=body.back.u.focus.value=focus;
      return abs(tx-x)+abs(ty-y)>.0008 || entry<1 || held!=null;
    }
    function draw(now){
      const dt=last?min(.05,(now-last)/1000):.016;last=now;
      const more=pose(dt);
      if(dirty){
        dirty=false;
        for(const f of [body.front,body.back])if(f.foil && f.layer.width>1)f.foil.needsUpdate=true;
      }
      s.renderer.render(scene,camera);
      return more;
    }
    function tick(now){
      frame=0;
      if(closed || !shown || !body)return;
      if(!stage.isConnected)return close();
      if(lost(s))return hide();
      if(document.hidden || !stage.getClientRects().length){last=0;return;}
      if(draw(now))wake();else last=0;
    }
    function wake(){if(!frame && shown && !closed)frame=requestAnimationFrame(tick);}
    function hide(){
      cancelAnimationFrame(frame);frame=0;last=0;
      clearTimeout(resized);resized=0;
      stage.removeAttribute("data-solid");
      if(shown){s.canvas.remove();if(s.busy===self)s.busy=null;}
      shown=false;ticket++;
    }
    function close(){
      if(closed)return;
      hide();closed=true;
      watch.disconnect();clearTimeout(resized);
      dropItem();
      if(body)free(body);
      shade?.geometry.dispose();shade?.material.dispose();
      body=null;
    }
    const self={refresh,hide,close,wake,
      // The foil has a new picture. "fresh" is its first one.
      touch(fresh){if(fresh && s){key="";refresh();}if(shown){dirty=true;wake();}},
      // The app's lit item has a new picture, or has gone back to its icon.
      item(canvas){
        if(!body || !item || closed)return;
        if(!canvas)dropItem();
        else{
          if(live && (live.copy.width!==canvas.width || live.copy.height!==canvas.height))dropItem();
          if(!live){
            const copy=document.createElement("canvas");copy.width=canvas.width;copy.height=canvas.height;
            live={copy,ctx:copy.getContext("2d")};live.map=s.texture(copy);
            body.front.u.relief.value=live.map;
            // It sits a little apart from the icon it stands in for.
            const [dx=0,dy=0]=getComputedStyle(canvas).translate.split(" ").map(v=>parseFloat(v)||0),at=body.front.u.spot.value;
            at.copy(item.spot);at.x+=dx/w;at.y-=dy/h;
          }
          live.ctx.clearRect(0,0,canvas.width,canvas.height);live.ctx.drawImage(canvas,0,0);
          live.map.needsUpdate=true;
        }
        dirty=true;wake();
      },
      turn(value){held=value;if(value!=null)entry=1;wake();},
      rest(back){angle=back?1:0;wake();},
      tilt(u,v){tx=clamp(u,-1,1);ty=clamp(v,-1,1);if(still())tx=ty=0;wake();},
      lost(){hide();onLost?.();},
      get on(){return shown;}};
    return self;
  }
  // --- the binder. A canvas over the book draws one moving sheet; everything
  // that lies still stays on the page.
  function board(s,host,box,eye,onLost){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,eye*.2,eye*2);
    const {left,top,w,h,mx,my}=box,cw=Math.round(w+2*mx),ch=Math.round(h+2*my),d=min(2,max(1.25,devicePixelRatio||1),Math.sqrt(5e6/(cw*ch)));
    s.busy?.close?.();
    s.canvas.dataset.size=cw+"x"+ch+"x"+d;
    s.renderer.setPixelRatio(d);s.renderer.setSize(cw,ch,false);
    Object.assign(s.canvas.style,{left:left-mx+"px",top:top-my+"px",width:cw+"px",height:ch+"px"});
    host.append(s.canvas);
    camera.aspect=cw/ch;camera.fov=2*Math.atan(ch/2/eye)*180/PI;camera.updateProjectionMatrix();
    // Pixels from the top left of the box, with y down, become scene units.
    const X=x=>x-w/2-(cw-w-2*mx)/2,Y=y=>h/2-y+(ch-h-2*my)/2;
    camera.position.set(0,0,eye);
    let closed=false;
    const self={scene,camera,X,Y,
      draw(){if(!closed && !lost(s))s.renderer.render(scene,camera);},
      close(){
        if(closed)return;
        closed=true;free(scene);s.canvas.remove();
        if(s.busy===self)s.busy=null;
      },
      lost(){self.close();onLost?.();},
      get closed(){return closed;}};
    s.busy=self;
    return self;
  }
  const papery=light+`
    uniform sampler2D base,gain;uniform float foil,skirt,hard;uniform vec4 inner;varying vec2 st;varying vec3 vn,vp;
    void main(){
      vec4 c=texture(base,st,-.7);
      // The print has a margin for its lip and shadow.
      vec2 a=st-inner.xy,b=inner.zw-st;
      if(min(min(a.x,a.y),min(b.x,b.y))<0.)c*=skirt;
      if(c.a<.01)discard;
      vec3 n=normalize(vn);if(n.z<0.)n=-n;
      vec2 at=st-.5;
      float lum=dot(c.rgb,vec3(.3,.59,.11));
      c.rgb*=shade(n);
      float wide=sweep(n,at,3.2),thin=sweep(n,at,42.);
      c.rgb+=lit*c.a*(vec3(.96,.97,1.)*(wide*.06+thin*.10)*(1.-hard)+vec3(1.,.86,.66)*(wide*lum*lum*.9)
        +foil*texture(gain,st).rgb*(thin*.55+wide*.16)*vec3(.9,.95,1.));
      gl_FragColor=c;
    }`;
  // One picture for the whole sheet: the print with the foils as they are now.
  function printed(s,sheet,layers,hard){
    const canvas=document.createElement("canvas"),{width:W,height:H}=sheet.base,p=sheet.pad*sheet.density;
    canvas.width=W;canvas.height=H;
    const paint=()=>{const g=canvas.getContext("2d");g.clearRect(0,0,W,H);P.compose(sheet,layers,g,0,0,W,H);};
    paint();
    const base=own(s.texture(canvas));
    const material=shader({base,gain:sheet.gain?own(s.texture(sheet.gain)):s.blank,foil:sheet.gain?1:0,lit:0,skirt:1,hard:hard?1:0,
      inner:new T.Vector4(p/W,p/H,1-p/W,1-p/H)},seen,papery,{...layered,depthWrite:true,side:T.DoubleSide});
    return {material,u:material.uniforms,again(){paint();base.needsUpdate=true;}};
  }
  // A binder page on its way over the rings: "dir" 1 turns the right page.
  // Its cards are stiff, so it folds at the ring seam and between the pockets.
  const COLS=44,ROWS=8;
  function page(host,{front,back,frontLayers,backLayers,dir,gap,w,h,span,lost:onLost}){
    const s=built;
    if(!s || lost(s))return null;
    const eye=span*3.7,b=board(s,host,{left:0,top:0,w:span,h,mx:44,my:Math.round(h*.13)},eye,onLost);
    const pad=front.pad,half=2.6,count=(COLS+1)*(ROWS+1);
    const index=[];
    for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){const a=j*(COLS+1)+i;index.push(a,a+1,a+COLS+2,a,a+COLS+2,a+COLS+1);}
    const surface=(turned,material)=>{
      const g=new T.BufferGeometry(),at=new Float32Array(count*3),n=new Float32Array(count*3),uv=new Float32Array(count*2);
      for(let j=0;j<=ROWS;j++)for(let i=0;i<=COLS;i++){
        const k=j*(COLS+1)+i,u=i/COLS;
        uv[k*2]=turned?1-u:u;uv[k*2+1]=1-j/ROWS;
      }
      for(const [name,data,size] of [["position",at,3],["normal",n,3],["uv",uv,2]]){const a=new T.BufferAttribute(data,size);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);}
      g.setIndex(new T.BufferAttribute(new Uint16Array(index),1));g.owned=true;
      const m=new T.Mesh(g,material);m.frustumCulled=false;b.scene.add(m);
      return {g,at,n,m};
    };
    const A=printed(s,front,frontLayers),B=printed(s,back,backLayers);
    const top=surface(dir<0,A.material),under=surface(dir>0,B.material);
    // The cut edge of the page: vinyl over two card backs.
    const rim=2*(COLS+ROWS)+1,eg=new T.BufferGeometry(),ep=new Float32Array(rim*6),en=new Float32Array(rim*6),eu=new Float32Array(rim*4),ei=[];
    for(let i=0;i<rim;i++){eu[i*4]=eu[i*4+2]=i/rim;eu[i*4+3]=1;if(i<rim-1)ei.push(i*2,i*2+1,i*2+3,i*2,i*2+3,i*2+2);}
    eg.setAttribute("position",new T.BufferAttribute(ep,3));eg.setAttribute("normal",new T.BufferAttribute(en,3));eg.setAttribute("uv",new T.BufferAttribute(eu,2));
    eg.setIndex(new T.BufferAttribute(new Uint16Array(ei),1));eg.owned=true;
    const edge=new T.Mesh(eg,shader({lit:0},seen,`varying vec2 st;varying vec3 vn,vp;void main(){
      float k=st.y,g=.6+.4*abs(normalize(vn).x);
      vec3 c=mix(vec3(.42,.32,.24),vec3(.95,.86,.72),smoothstep(.34,.0,abs(k-.5)));
      c=mix(c,vec3(.13,.08,.06),smoothstep(.06,.0,abs(k-.5)));
      gl_FragColor=vec4(c*g,1.);}`,{side:T.DoubleSide}));
    edge.frustumCulled=false;b.scene.add(edge);
    const L=w+2*pad,ds=L/COLS,X0=b.X(span/2),Ymid=b.Y(h/2);
    const xs=new Float32Array(count),zs=new Float32Array(count),nx=new Float32Array(count),nz=new Float32Array(count);
    function pose(t,grab=0){
      if(b.closed)return;
      const a=PI*t,lift=sin(a);
      // A page is led by its edge at first and trails it on the way down.
      const lead=lift*(.62-.86*t);
      for(let j=0;j<=ROWS;j++){
        const v=j/ROWS*2-1,twist=lift*(.1*grab*v*(1-t)+.025*sin(v*2.2)*(1-2*t));
        let x=0,z=0,s0=-pad;
        for(let i=0;i<=COLS;i++){
          const k=clamp(i/COLS),seam=.5+.5*Math.tanh((k-.5)*24),ring=1-exp(-k*16);
          const bend=.24*(k-.5)+.62*(seam-.5)+.14*(ring-1);
          const angle=clamp(a+lead*bend+twist*k*2,0,PI);
          const c=cos(angle),d=sin(angle),q=j*(COLS+1)+i;
          if(!i){x=(gap-pad)*cos(a);z=(gap-pad)*lift;}
          xs[q]=x;zs[q]=z;nx[q]=-d;nz[q]=c;
          x+=ds*c;z+=ds*d;s0+=ds;
        }
      }
      const y0=h/2+pad,dy=(h+2*pad)/ROWS,put=(f,off,flip)=>{
        for(let q=0;q<count;q++){
          const j=Math.floor(q/(COLS+1));
          f.at[q*3]=X0+dir*(xs[q]+nx[q]*off);f.at[q*3+1]=Ymid+y0-j*dy;f.at[q*3+2]=zs[q]+nz[q]*off-half;
          f.n[q*3]=dir*nx[q]*flip;f.n[q*3+1]=0;f.n[q*3+2]=nz[q]*flip;
        }
        f.g.getAttribute("position").needsUpdate=f.g.getAttribute("normal").needsUpdate=true;
      };
      put(top,half,1);put(under,-half,-1);
      // Walk the outline, just inside the margin.
      let r=0;
      const inset=Math.max(1,Math.round(pad/ds)),walk=(i,j,ny)=>{
        const q=j*(COLS+1)+i,yy=Ymid+y0-j*dy+(j===0?-pad:j===ROWS?pad:0);
        for(const off of [half,-half]){
          const e=r*3;ep[e]=X0+dir*(xs[q]+nx[q]*off);ep[e+1]=yy;ep[e+2]=zs[q]+nz[q]*off-half;
          en[e]=ny?0:dir*nz[q];en[e+1]=ny;en[e+2]=ny?0:-nx[q];r++;
        }
      };
      const last=COLS-inset;
      for(let i=inset;i<=last;i++)walk(i,0,1);
      for(let j=1;j<=ROWS;j++)walk(last,j,0);
      for(let i=last-1;i>=inset;i--)walk(i,ROWS,-1);
      eg.setDrawRange(0,max(0,(r/2-1)*6));
      eg.getAttribute("position").needsUpdate=eg.getAttribute("normal").needsUpdate=true;
      edge.visible=lift>.02;
      const lean=clamp(lift*1.5);
      A.u.lit.value=B.u.lit.value=lean;
      A.u.skirt.value=clamp(1-t*9);B.u.skirt.value=clamp(1-(1-t)*9);
      b.draw();
    }
    let dirty=false;
    return {pose,close:b.close,get closed(){return b.closed;},
      // A foil finished printing after the page had started to move.
      touch(redraw){
        if(dirty)return;
        dirty=true;
        requestAnimationFrame(()=>{dirty=false;if(!b.closed){A.again();B.again();redraw();}});
      }};
  }
  // The cover, hinged at its spine. "progress" runs from 0, open, to 1, closed.
  function cover(host,{outside,inside,insideLayers,left,top,w,h,thick,progress,lost:onLost}){
    const s=built;
    if(!s || lost(s))return null;
    const eye=max(2400,w*10),b=board(s,host,{left,top,w,h,mx:Math.round(w*1.16),my:Math.round(h*.17)},eye,onLost);
    const hinge=new T.Group(),half=thick/2,A=printed(s,outside,[],true),B=printed(s,inside,insideLayers,true);
    const sheet=(face,z,turned)=>{
      const m=new T.Mesh(s.quad,face.material),p=turned?inside.pad:outside.pad;
      m.scale.set(w+2*p,h+2*p,1);m.position.set(w/2,0,z);
      if(turned)m.rotation.y=PI;
      hinge.add(m);
    };
    sheet(A,half,false);sheet(B,-half,true);
    const block=edges(w-3,h-3,thick-.4,false);
    block.material.dispose();
    block.material=shader({lit:0},seen,`varying vec2 st;varying vec3 vn,vp;void main(){
      vec3 n=normalize(vn);float k=st.y,g=.55+.45*max(0.,n.x*.55+n.y*.5+n.z*.35+.35);
      float leaves=.5+.5*sin(k*92.);
      vec3 c=mix(vec3(.2,.14,.1),vec3(.74,.6,.44),leaves*.75);
      float cloth=step(.84,abs(k-.5)*2.),foil=smoothstep(.05,.0,abs(abs(k-.5)*2.-.83));
      c=mix(c,vec3(.17,.12,.1),cloth);c=mix(c,vec3(.78,.47,.28),foil);
      gl_FragColor=vec4(c*g,1.);}`,{side:T.DoubleSide});
    block.position.x=w/2;hinge.add(block);
    const shade=shadow(),wide=(w+2*b.camera.aspect)*4;
    shade.renderOrder=-1;shade.scale.set(wide,h*2,1);shade.material.uniforms.size.value.set(wide,h*2);
    b.scene.add(shade);b.scene.add(hinge);
    hinge.position.y=b.Y(h/2);
    let frame=0;
    function draw(){
      const p=clamp(progress()),early=p<.5,angle=early?-PI+PI*p:-PI/2+PI*(p-.5);
      const x=w*.5*(early?1:1-(p-.5)*2),open=abs(sin(angle));
      hinge.position.x=b.X(x);hinge.position.z=-half;hinge.rotation.y=angle;
      const lean=clamp(open*1.6);
      A.u.lit.value=B.u.lit.value=lean;
      A.u.skirt.value=clamp((p-.93)*14);B.u.skirt.value=clamp((.07-p)*14);
      block.visible=open>.01;
      const reach=w*cos(angle),v=shade.material.uniforms;
      v.box.value.set(b.X(x)+reach/2,hinge.position.y-10-18*open,max(4,abs(reach)/2),h/2);
      v.soft.value=12+26*open;v.dark.value=.55*open;
      b.draw();
    }
    const tick=()=>{if(b.closed)return;draw();frame=requestAnimationFrame(tick);};
    draw();frame=requestAnimationFrame(tick);
    return {close(){cancelAnimationFrame(frame);b.close();},get closed(){return b.closed;}};
  }
  // Draw one of each part at a tiny size, so no shader is built during play.
  async function warm(){
    const s=await prepare();
    if(s.warm || s.busy)return;
    s.warm=true;
    const dot=document.createElement("canvas");dot.width=dot.height=1;dot.getContext("2d");
    const print={base:dot,gain:dot,foils:[{x:0,y:0,w:1,h:1}]},scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,1,100);
    camera.position.z=9;
    scene.add(shadow(),side(s,print,[dot]).mesh,film(s,print,true),edges(1,1,1,false),edges(1,1,1,true));
    try{
      await s.renderer.compileAsync(scene,camera);
      if(built===s && !s.busy && !lost(s)){s.renderer.setPixelRatio(1);s.renderer.setSize(32,32,false);delete s.canvas.dataset.size;s.renderer.render(scene,camera);}
    }finally{if(built===s)free(scene);}
  }
  function release(){
    if(built?.busy)return false;
    const old=shared;shared=null;built=null;
    old?.then(s=>{s.canvas.remove();s.blank.dispose();s.quad.dispose();s.renderer.dispose();s.renderer.forceContextLoss();}).catch(()=>{});
    return true;
  }
  return {prepare,warm,ahead,card,page,cover,release,get ready(){return !!built && !lost(built);},get faults(){return faults;}};
})();
