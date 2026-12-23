// The 3D stage for boss raids. It draws the boss, the thrown cards and the
// sparks. unique-vault.js owns the rules, the timing, the text and the sound.
window.SSERaid=(()=>{
  const T=window.THREE,art=window.SSERaidArt,{PI,sin,cos,exp,min,max,random,hypot}=Math;
  const between=(a,b)=>a+(b-a)*random(),clamp=(v,a=0,b=1)=>min(b,max(a,v));
  const VIEW=10,EYE=14,CARDS=96,SPARKS=3600,HITS=6;
  const looks={
    olroth:{accent:"#7ccbff",deep:"#12324f",aim:[.45,.5],wing:0,relief:.9,drop:.95,gain:1.25},
    trialmaster:{accent:"#ff5a2e",deep:"#4a0c06",aim:[.55,.42],wing:.04,relief:1.25,drop:.5,gain:.62},
    arbiter:{accent:"#ff8038",deep:"#3a120a",aim:[.55,.56],wing:.62,relief:1.1,drop:.45,gain:1.5}
  };
  const noise=`
    float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float value(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    float cloud(vec2 p){return value(p)*.55+value(p*2.03+7.1)*.29+value(p*4.1+3.7)*.16;}`;

  const picture=async src=>{const img=new Image();img.src=src;await img.decode();return img;};
  function texture(source,mips=true){
    const t=new T.Texture(source);
    t.colorSpace=T.NoColorSpace;t.generateMipmaps=mips;
    t.minFilter=mips?T.LinearMipmapLinearFilter:T.LinearFilter;t.magFilter=T.LinearFilter;
    t.needsUpdate=true;
    return t;
  }

  let shared;
  async function build(){
    const canvas=document.createElement("canvas");
    // The caller falls back to the loot fountain when there is no WebGL2.
    const context=canvas.getContext("webgl2",{alpha:false,antialias:true,powerPreference:"high-performance"});
    if(!context)throw Error("No WebGL2 for the raid");
    const renderer=new T.WebGLRenderer({canvas,context,antialias:true});
    renderer.setClearColor(0x050406,1);
    // Asking for shader errors makes the page wait for the graphics driver.
    renderer.debug.checkShaderErrors=false;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(2*Math.atan(VIEW/2/EYE)*180/PI,1,.1,80);
    const plane=new T.PlaneGeometry(1,1);
    const time={value:0},accent={value:new T.Color()},deep={value:new T.Color()};
    const add=(mesh,order)=>{mesh.renderOrder=order;mesh.frustumCulled=false;scene.add(mesh);return mesh;};
    const shader=(uniforms,vertexShader,fragmentShader,extra)=>new T.ShaderMaterial({uniforms:{time,accent,deep,...uniforms},vertexShader,fragmentShader,
      transparent:true,depthTest:false,depthWrite:false,...extra});
    const flat="varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";

    // --- bosses. Three pictures each: the figure, the room and its relief.
    const bosses={};
    await Promise.all(Object.entries(art.bosses).map(async([id,p])=>{
      const [figure,back,depth]=await Promise.all([p.figure,p.back,p.depth].map(picture));
      bosses[id]={figure:texture(figure),back:texture(back),depth:texture(depth,false),shape:figure.naturalWidth/figure.naturalHeight,...looks[id]};
    }));

    // --- the room
    const show={value:0},flash={value:0},room={value:null},gain={value:1},glow={value:1};
    const back=add(new T.Mesh(plane,shader({map:room,show,flash,gain},flat,`varying vec2 st;uniform sampler2D map;uniform float show,flash,time,gain;uniform vec3 accent,deep;${noise}
      void main(){vec3 c=texture2D(map,st).rgb;vec2 q=st-.5;
        float haze=cloud(st*vec2(3.2,2.)+vec2(time*.035,-time*.02));
        c=c*gain+deep*(.18+.5*haze*haze)+accent*.22*haze*exp(-dot(q,q)*9.);
        c*=(1.-dot(q,q)*1.7)*(.12+.88*show);
        gl_FragColor=vec4(c+accent*flash*.18,1.);}`,{transparent:false})),0);

    // --- light behind the boss, and the smoke in front
    const aura=add(new T.Mesh(plane,shader({show,flash,glow},flat,`varying vec2 st;uniform float time,show,flash,glow;uniform vec3 accent;${noise}
      void main(){vec2 q=(st-.5)*2.;float r=length(q),a=atan(q.y,q.x);
        float rays=.5+.5*value(vec2(a*3.5+time*.12,time*.2)),ring=exp(-r*r*4.2);
        float k=ring*(.5+.7*rays)*(1.-smoothstep(.72,1.,r));
        gl_FragColor=vec4(accent*k*(.55*show*glow+1.3*flash),1.);}`,{blending:T.AdditiveBlending})),1);
    const smoke=add(new T.Mesh(plane,shader({show},flat,`varying vec2 st;uniform float time,show;uniform vec3 deep,accent;${noise}
      void main(){float n=cloud(vec2(st.x*4.5-time*.09,st.y*3.+time*.05)),m=cloud(vec2(st.x*3.+time*.06,st.y*4.-time*.03)+9.);
        float low=1.-smoothstep(.0,.42,st.y-n*.17),k=low*(.45+.65*m);
        gl_FragColor=vec4(deep*.32+accent*.07*n,k*.93*show);}`)),4);

    // --- the figure, cut into loose triangles so it can break apart
    const grid=new T.PlaneGeometry(1,1,104,58).toNonIndexed(),spots=grid.getAttribute("uv"),count=spots.count;
    const middle=new Float32Array(count*2),chance=new Float32Array(count*4);
    for(let i=0;i<count;i+=3){
      const x=(spots.getX(i)+spots.getX(i+1)+spots.getX(i+2))/3,y=(spots.getY(i)+spots.getY(i+1)+spots.getY(i+2))/3;
      const luck=[random(),random(),random(),random()];
      for(let j=i;j<i+3;j++){middle.set([x,y],j*2);chance.set(luck,j*4);}
    }
    grid.setAttribute("middle",new T.BufferAttribute(middle,2));
    grid.setAttribute("chance",new T.BufferAttribute(chance,4));
    const hits={value:Array.from({length:HITS},()=>new T.Vector4(0,0,9,0))};
    const figure={map:{value:null},relief:{value:null},size:{value:new T.Vector2(1,1)},depthScale:{value:1},wing:{value:0},wound:{value:0},
      rage:{value:0},broken:{value:0},origin:{value:new T.Vector2(.5,.5)},hits,show,flash};
    const boss=add(new T.Mesh(grid,shader(figure,`
      attribute vec2 middle;attribute vec4 chance;varying vec2 st;varying float torn;varying float lit;
      uniform sampler2D relief;uniform vec2 size,origin;uniform float time,depthScale,wing,broken,rage;uniform vec4 hits[${HITS}];
      vec3 shape(vec2 s){
        float d=texture2D(relief,s).r,far=abs(s.x-origin.x)*2.,breath=sin(time*1.35);
        vec3 p=vec3((s-.5)*size,d*depthScale);
        p.y+=breath*.045*smoothstep(.1,.9,s.y);p.z+=breath*.07*d;
        float beat=sin(time*(1.6+rage)-far*1.5);
        p.z+=wing*beat*far*far*1.5;p.y+=wing*beat*far*far*.42;
        for(int i=0;i<${HITS};i++){vec2 q=(s-hits[i].xy)*size;p.z-=hits[i].w*exp(-dot(q,q)*.85)*exp(-hits[i].z*7.)*cos(hits[i].z*26.);}
        return p;
      }
      mat3 turn(vec3 a,float r){float c=cos(r),s=sin(r),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
      void main(){
        st=uv;vec3 p=shape(uv);torn=0.;lit=chance.x;
        if(broken>0.){
          vec3 c=shape(middle);vec2 away=(middle-origin)*size;
          float wait=length(away)*.028+chance.y*.06,k=clamp((broken-wait)/(1.-wait),0.,1.);
          vec3 axis=normalize(chance.xyz-.5+.001),aim=normalize(vec3(away,0.)+vec3(chance.x-.5,chance.y-.32,chance.z*1.1)*3.4);
          float reach=(3.+8.5*chance.w)*(1.-pow(1.-k,2.4));
          p=c+aim*reach*vec3(1.,1.,.7)+vec3(0.,-7.*k*k,0.)+turn(axis,k*(4.+9.*chance.z))*(p-c)*(1.-smoothstep(.62,1.,k))*(1.+.5*k);
          torn=k;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,`
      varying vec2 st;varying float torn;varying float lit;
      uniform sampler2D map;uniform vec2 size;uniform vec3 accent;uniform float time,show,flash,wound,rage;uniform vec4 hits[${HITS}];${noise}
      vec2 cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(hash(i+g),hash(i+g+31.7));float d=length(g+o-f);
          if(d<a){b=a;a=d;id=hash(i+g+5.3);}else if(d<b)b=d;}
        return vec2(b-a,id);}
      void main(){
        vec4 c=texture2D(map,st);
        vec2 edge=smoothstep(vec2(0.),vec2(.035,.02),st)*smoothstep(vec2(0.),vec2(.035,.02),1.-st);
        float a=c.a*edge.x*edge.y;
        if(a<.02)discard;
        float inside=texture2D(map,st,4.5).a,rim=1.-smoothstep(.25,.95,inside);
        vec3 k=c.rgb*(1.12+.12*sin(time*1.35));
        k+=accent*rim*(.28+.55*rage)*(.75+.25*sin(time*3.+st.y*9.));
        // Cracks open where cards land and spread as health falls.
        vec2 q=cell(st*size*1.15+cloud(st*9.)*.55);
        float open=smoothstep(q.y*.92,q.y*.92+.1,wound),line=1.-smoothstep(.0,.055+.06*wound,q.x);
        k+=accent*open*(line*(1.25+.5*sin(time*5.+q.y*20.))+.16*exp(-q.x*7.));
        for(int i=0;i<${HITS};i++){vec2 d=(st-hits[i].xy)*size;float r=length(d),t=hits[i].z,w=hits[i].w;
          k+=(accent+.35)*w*exp(-t*8.)*(exp(-r*r*1.4)*1.5+exp(-pow((r-t*13.)*2.4,2.))*.9);}
        float dawn=smoothstep(0.,1.,show*1.7-cloud(st*7.)*.7);
        k=mix(accent*rim*1.5,k,dawn);
        k=mix(k,vec3(1.,.96,.88),clamp(flash,0.,1.)*.6);
        // Pieces keep their picture. A few burn as they fly.
        k=mix(k*(1.+.5*smoothstep(0.,.1,torn)),accent*(.9+1.3*lit),smoothstep(.0,.6,torn)*(.12+.75*step(.8,lit)));
        gl_FragColor=vec4(k,a*min(1.,show*3.)*(1.-smoothstep(.72,1.,torn)));
      }`,{side:T.DoubleSide})),2);

    // --- the cards. One sheet holds every print, so all of them are one draw.
    const {width:cw,height:ch,columns,names}=art.blanks,cells=[10,7];
    const sheet=document.createElement("canvas");
    sheet.width=cw*cells[0];sheet.height=ch*cells[1];
    const paper=sheet.getContext("2d",{alpha:false}),blanks=await picture(art.blanks.image);
    const print=new T.CanvasTexture(sheet);
    print.colorSpace=T.NoColorSpace;print.anisotropy=4;
    const blank=(name,x,y)=>{const n=max(0,names.indexOf(name));
      paper.drawImage(blanks,n%columns*cw,Math.floor(n/columns)*ch,cw,ch,x,y,cw,ch);};
    const cell=n=>[n%cells[0]*cw,Math.floor(n/cells[0])*ch];
    blank("back",...cell(0));blank("jester",...cell(1));
    const quad=new T.PlaneGeometry(1,1.5),faces=new Float32Array(CARDS*2);
    const face=new T.InstancedBufferAttribute(faces,2);
    face.setUsage(T.DynamicDrawUsage);quad.setAttribute("face",face);
    const deck=add(new T.InstancedMesh(quad,shader({map:{value:print}},`
      attribute vec2 face;varying vec2 st;varying vec2 pick;varying vec3 n;varying vec3 at;
      void main(){st=uv;pick=face;mat4 m=modelViewMatrix*instanceMatrix;n=normalize(mat3(m)*vec3(0.,0.,1.));vec4 p=m*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*p;}`,`
      varying vec2 st;varying vec2 pick;varying vec3 n;varying vec3 at;uniform sampler2D map;uniform vec3 accent;
      void main(){bool front=gl_FrontFacing;float id=front?pick.x:pick.y;vec2 s=front?st:vec2(1.-st.x,st.y);
        vec2 grid=vec2(${cells[0]}.,${cells[1]}.),spot=vec2(mod(id,grid.x),grid.y-1.-floor(id/grid.x+.001));
        vec3 c=texture2D(map,(spot+clamp(s,.012,.988))/grid).rgb,m=normalize(front?n:-n),l=normalize(vec3(.25,.75,.85));
        float shine=pow(max(0.,dot(reflect(normalize(at),m),l)),18.);
        gl_FragColor=vec4(c*(.62+.62*max(0.,dot(m,l)))+shine*.5+accent*.07,1.);}`,{side:T.DoubleSide,transparent:true})
      ,CARDS),3);
    deck.instanceMatrix.setUsage(T.DynamicDrawUsage);

    // --- sparks. The graphics card moves them; only new ones are uploaded.
    const cloudOf=new T.BufferGeometry(),from=new Float32Array(SPARKS*3),speed=new Float32Array(SPARKS*3),info=new Float32Array(SPARKS*4).fill(-99),tint=new Float32Array(SPARKS*3);
    const streams=[["position",from,3],["speed",speed,3],["info",info,4],["tint",tint,3]].map(([name,data,size])=>{
      const a=new T.BufferAttribute(data,size);a.setUsage(T.DynamicDrawUsage);cloudOf.setAttribute(name,a);return a;});
    const pixels={value:1};
    add(new T.Points(cloudOf,shader({pixels},`
      attribute vec3 speed;attribute vec4 info;attribute vec3 tint;varying vec3 ink;varying float life;uniform float time,pixels;
      void main(){float age=time-info.x,k=age/info.y;life=1.-k;ink=tint;
        if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
        vec3 p=position+speed*(1.-exp(-age*1.9))/1.9+vec3(sin(age*3.+info.x*40.)*.12*age,info.w*age*age,0.);
        vec4 e=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*e;gl_PointSize=min(90.,info.z*(.35+.65*life)*pixels/-e.z);}`,`
      varying vec3 ink;varying float life;void main(){vec2 q=gl_PointCoord-.5;float r=dot(q,q)*4.;if(r>1.)discard;
        float k=exp(-r*5.);gl_FragColor=vec4((ink*k+vec3(1.,.95,.85)*exp(-r*26.)*.9)*min(1.,life*2.2),1.);}`,{blending:T.AdditiveBlending})),5);
    const colour=new T.Color();
    let next=0,first=0,fresh=0;
    function spark(x,y,z,vx,vy,vz,life,size,fall,hex){
      if(!fresh)first=next;
      if(fresh<SPARKS)fresh++;
      const i=next;next=(next+1)%SPARKS;
      from.set([x,y,z],i*3);speed.set([vx,vy,vz],i*3);info.set([time.value,life,size,fall],i*4);
      colour.set(hex);tint.set([colour.r,colour.g,colour.b],i*3);
    }
    function upload(){
      if(!fresh)return;
      for(const a of streams){
        a.clearUpdateRanges();
        const end=first+fresh;
        a.addUpdateRange(first*a.itemSize,(min(end,SPARKS)-first)*a.itemSize);
        if(end>SPARKS)a.addUpdateRange(0,(end-SPARKS)*a.itemSize);
        a.needsUpdate=true;
      }
      fresh=0;
    }
    function burst(p,n,power,hex,size=.22){
      for(let i=0;i<n;i++){
        const a=random()*PI*2,s=power*between(.25,1);
        spark(p.x,p.y,p.z,cos(a)*s,sin(a)*s+power*.12,between(0,power*.8),between(.35,1),size*between(.5,1.5),-3.2,i%4?hex:"#fff3da");
      }
    }

    // --- shock rings
    const rings=Array.from({length:5},()=>{
      const u={age:{value:9},ink:{value:new T.Color()}};
      const m=add(new T.Mesh(plane,shader(u,flat,`varying vec2 st;uniform float age;uniform vec3 ink;void main(){float r=length(st-.5)*2.,k=age,e=1.-pow(1.-k,3.);
        float w=exp(-pow((r-e*.92)*(9.+16.*k),2.));gl_FragColor=vec4(ink*w*pow(1.-k,1.5)*1.5,1.);}`,{blending:T.AdditiveBlending})),6);
      m.visible=false;
      return {m,u,life:.6};
    });
    let ringAt=0;
    function ring(p,size,hex,life=.6){
      const r=rings[ringAt++%rings.length];
      r.m.position.copy(p);r.m.scale.setScalar(size);r.u.ink.value.set(hex);r.u.age.value=0;r.life=life;r.m.visible=true;
    }
    // --- the Arbiter is a jointed 3D figure with a stage of its own
    // A private test build can bring the game's own model. Without it, or if it
    // does not load, the picture figure takes the stage.
    const tools={T,time,texture,picture,plane,spark,burst,camera,pixels,renderer,VIEW,EYE,HITS};
    // Without a graphics card the model is too slow, so the picture stays.
    const card=context.getExtension("WEBGL_debug_renderer_info"),slow=/swiftshader|basic render|llvmpipe|software/i.test(card?context.getParameter(card.UNMASKED_RENDERER_WEBGL):"");
    const actor=await (window.SSEArbiterModel && !slow?window.SSEArbiterReal(tools).catch(error=>{console.warn("The model did not load",error);return window.SSEArbiter(tools);}):window.SSEArbiter(tools));
    scene.add(actor.group);
    bosses.arbiter={actor,back:actor.room,shape:actor.shape,...looks.arbiter};
    return {slow,canvas,renderer,scene,camera,time,accent,deep,bosses,show,gain,glow,flash,room,back,aura,smoke,figure,boss,hits,deck,faces,face,
      paper,print,blank,cell,cw,ch,capacity:cells[0]*cells[1]-2,spark,upload,burst,rings,ring,pixels,info,streams};
  }
  const prepare=()=>shared??=(()=>{
    const self=build().then(s=>{s.self=self;return s;}).catch(error=>{shared=null;throw error;});
    return self;
  })();

  // One raid on the shared stage.
  async function open(host){
    const s=await prepare(),{renderer,camera,time,figure}=s;
    // Getting ready draws and then hides every boss, so let it finish first.
    await warm();
    if(renderer.getContext().isContextLost()){shared=null;throw Error("The raid graphics were reset");}
    let W=0,H=0,wide=1,look,hex="#ffffff",size=new T.Vector2(1,1),dead=false,lost=false;
    let inked=false,inkAt=0,printed=0,trauma=0,recoil=0,recoilSpeed=0,sway=0,push=0,ember=0,hitAt=0;
    const flying=[],free=Array.from({length:CARDS},(_,i)=>i);
    const M=new T.Matrix4(),Q=new T.Quaternion(),E=new T.Euler(),P=new T.Vector3(),S=new T.Vector3(),hidden=new T.Matrix4().makeScale(0,0,0);
    s.info.fill(-99);for(const a of s.streams){a.clearUpdateRanges();a.needsUpdate=true;}
    for(let i=0;i<CARDS;i++)s.deck.setMatrixAt(i,hidden);
    for(const r of s.rings)r.m.visible=false;
    s.show.value=s.flash.value=0;
    const onLost=event=>{event.preventDefault();lost=true;shared=null;};
    s.canvas.addEventListener("webglcontextlost",onLost);
    host.prepend(s.canvas);
    function resize(){
      const w=host.clientWidth,h=host.clientHeight;
      if(!w || !h || w===W && h===H)return;
      W=w;H=h;wide=w/h;
      const density=min(1.5,devicePixelRatio||1);
      renderer.setPixelRatio(density);renderer.setSize(w,h,false);
      camera.aspect=wide;camera.updateProjectionMatrix();
      s.pixels.value=h*density*EYE/VIEW;
      if(look)fit();
    }
    // Cover the stage at each layer's own distance, with room to move.
    function cover(mesh,shape,z,spare){
      const h=VIEW*(EYE-z)/EYE*spare,k=max(1,h*wide/(h*shape));
      mesh.position.z=z;
      return [h*k*shape,h*k];
    }
    function fit(){
      const [bw,bh]=cover(s.back,look.shape,-5,look.actor?1.42:1.16);s.back.scale.set(bw,bh,1);
      s.smoke.position.set(0,-.6,2.6);s.smoke.scale.set(VIEW*wide*1.15,VIEW*.98,1);
      if(look.actor){look.actor.fit(wide);s.aura.position.set(.4,.4,-3);s.aura.scale.setScalar(VIEW*1.9);return;}
      const [fw,fh]=cover(s.boss,look.shape,0,1.1);
      size.set(fw,fh);figure.size.value.copy(size);
      s.boss.position.y=-look.drop;
      s.aura.position.set((look.aim[0]-.5)*fw,(look.aim[1]-.5)*fh+.6-look.drop,-2.2);s.aura.scale.setScalar(VIEW*1.75);
    }
    function face(id,calm=false){
      look=s.bosses[id];dead=false;hex=look.accent;
      s.accent.value.set(hex);s.deep.value.set(look.deep);
      s.gain.value=look.gain;s.glow.value=1;
      s.room.value=look.back;
      for(const b of Object.values(s.bosses))if(b.actor)b.actor.group.visible=b===look;
      s.boss.visible=!look.actor;
      if(look.actor){look.actor.reset(calm);recoil=recoilSpeed=0;fit();return;}
      figure.map.value=look.figure;figure.relief.value=look.depth;
      figure.depthScale.value=look.relief;figure.wing.value=look.wing;figure.origin.value.set(...look.aim);
      figure.broken.value=0;figure.wound.value=0;figure.rage.value=0;
      for(const h of s.hits.value)h.set(0,0,9,0);
      recoil=recoilSpeed=0;
      fit();
    }
    // A point on the boss. Most cards aim for the chest.
    function target(spread=1){
      if(look.actor)return look.actor.target(spread);
      const u=clamp(look.aim[0]+between(-.085,.085)*spread,.05,.95),v=clamp(look.aim[1]+between(-.17,.15)*spread,.05,.95);
      return {u,v,at:new T.Vector3((u-.5)*size.x,(v-.5)*size.y+s.boss.position.y,look.relief*.8)};
    }
    function strike(aim,power){
      let floored=false;
      if(look.actor)floored=look.actor.strike(aim,power,hitAt++%HITS)===true;
      else{s.hits.value[hitAt++%HITS].set(aim.u,aim.v,0,.55*power);recoilSpeed-=1.1*power;}
      trauma=min(1,trauma+.075*power);sway+=between(-.05,.05)*power;
      s.burst(aim.at,Math.round(12+13*power),4.2+2.2*power,hex);
      return floored;
    }
    // Your cards come up from below. Each party member has a side of their own.
    const seats=[null,[-1,.02],[1,.02],[-1,.34],[1,.34]];
    function throwCard(cells,seconds,landed,seat=0){
      const slot=free.pop(),aim=target();
      if(slot===undefined){landed(aim);return;}
      const place=seats[seat],side=place?place[0]:random()<.5?-1:1;
      s.faces.set(cells,slot*2);s.face.needsUpdate=true;
      flying.push({slot,aim,landed,t:0,seconds,from:place?new T.Vector3(side*VIEW*wide*.56,VIEW*(place[1]+between(-.07,.07)),between(2.5,4.5)):
          new T.Vector3(side*between(.12,.5)*VIEW*wide*.62,-VIEW*.42,between(6.4,8.4)),
        lift:between(1.2,2.8),roll:between(-.5,.5),spin:between(5,9)*side,tip:between(3,8)*(random()<.5?-1:1),size:between(1.05,1.3),bounced:false,trail:0});
    }
    function moveCards(dt){
      for(let i=flying.length-1;i>=0;i--){
        const c=flying[i];
        c.t+=dt;
        if(!c.bounced){
          const k=min(1,c.t/c.seconds),e=k*k*.35+k*.65;
          P.lerpVectors(c.from,c.aim.at,e);P.y+=sin(k*PI)*c.lift;
          E.set(c.tip*(1-e)*.55,c.spin*(1-e),c.roll+c.spin*(1-e)*.4);
          c.trail+=dt;
          if(c.trail>.024){c.trail=0;s.spark(P.x,P.y,P.z,between(-.4,.4),between(-.4,.4),0,between(.2,.45),.2,0,hex);}
          if(k===1){
            c.bounced=true;c.t=0;c.p=c.aim.at.clone();
            c.v=new T.Vector3(between(-5.5,5.5),between(2.5,7),between(3,7));
            c.r=E.clone();c.w=[between(-9,9),between(-9,9),between(-7,7)];
            c.landed(c.aim);
          }
        }else{
          c.v.y-=17*dt;c.p.addScaledVector(c.v,dt);P.copy(c.p);
          c.r.x+=c.w[0]*dt;c.r.y+=c.w[1]*dt;c.r.z+=c.w[2]*dt;E.copy(c.r);
          if(c.p.y<-VIEW*.75 || c.p.z>EYE-1.5){
            s.deck.setMatrixAt(c.slot,hidden);free.push(c.slot);
            flying[i]=flying.at(-1);flying.pop();
            continue;
          }
        }
        S.setScalar(c.size);
        s.deck.setMatrixAt(c.slot,M.compose(P,Q.setFromEuler(E),S));
      }
      s.deck.instanceMatrix.needsUpdate=true;
    }
    const lift=new T.Vector3();
    return {
      canvas:s.canvas,resize,face,target,strike,throwCard,
      get lost(){return lost;},slow:s.slow,get flying(){return flying.length;},
      // 0 to 1: how far the boss has stepped out of the dark.
      appear(k){s.show.value=k;},
      roar(){
        if(look.actor){look.actor.roar();trauma=min(1,trauma+.5);push=1;return;}
        lift.set((look.aim[0]-.5)*size.x,(look.aim[1]-.5)*size.y-look.drop,1.2);
        s.ring(lift,VIEW*2.5,hex,.85);trauma=min(1,trauma+.42);push=1;
        for(let i=0;i<70;i++)s.spark(between(-.55,.55)*VIEW*wide,-VIEW*.52,between(-1,4),between(-1,1),between(2.5,7),0,between(.8,1.9),between(.1,.28),.3,hex);
      },
      // The boss glows and cracks open as its health runs out.
      health(k){
        if(look.actor){if(look.actor.health(k)){trauma=min(1,trauma+.45);push=1;}return;}
        figure.wound.value=1-k;figure.rage.value=clamp(1.15-k*1.5);
      },
      // True when the blow knocks the boss down.
      critical(aim){
        const floored=strike(aim,2.6);s.flash.value=max(s.flash.value,.62);trauma=min(1,trauma+.4);push=1.2;
        if(look.actor)return floored;
        s.ring(aim.at,VIEW*1.7,hex,.55);s.ring(aim.at,VIEW*.9,"#fff1d6",.4);
        return false;
      },
      shatter(aim){
        if(look.actor){dead=true;look.actor.die(aim);trauma=1;push=1;s.flash.value=.5;return;}
        dead=true;figure.origin.value.set(aim.u,aim.v);figure.wound.value=1;s.flash.value=1.15;trauma=1;
        s.ring(aim.at,VIEW*3.1,hex,1);s.ring(aim.at,VIEW*1.9,"#fff1d6",.7);
        for(let n=0;n<6;n++)s.burst(target(2.2).at,70,11,hex,.32);
      },
      room:s.capacity,
      // Give a print a place on the sheet. A full sheet starts again from the
      // oldest one, which has already been thrown.
      print(paint){
        const n=2+printed++%s.capacity,[x,y]=s.cell(n);
        s.paper.save();s.paper.beginPath();s.paper.rect(x,y,s.cw,s.ch);s.paper.clip();s.paper.translate(x,y);
        paint(s.paper,s.cw,s.ch,name=>s.blank(name,0,0));
        s.paper.restore();inked=true;
        return n;
      },
      project(at){
        lift.copy(at).project(camera);
        return [(lift.x+1)/2*W,(1-lift.y)/2*H];
      },
      frame(dt){
        time.value+=dt;
        for(const h of s.hits.value)h.z+=dt;
        s.flash.value*=exp(-dt*9);trauma=max(0,trauma-dt*1.5);push*=exp(-dt*4.5);sway*=exp(-dt*5);
        recoilSpeed+=(-recoil*150-recoilSpeed*13)*dt;recoil+=recoilSpeed*dt;
        if(dead){figure.broken.value=min(1,figure.broken.value+dt/1.35);s.glow.value=max(.12,s.glow.value-dt*1.6);}
        const t=time.value,shake=trauma*trauma*.42;
        const actor=look?.actor;
        s.boss.position.x=sin(t*.6)*.07;s.boss.position.z=clamp(recoil*2.2,-1.6,.8);
        s.boss.rotation.set(recoil*-.12+sin(t*.8)*.012,sin(t*.47)*.055+sway,sway*.35);
        camera.position.set(sin(t*.31)*.42+sin(t*71)*shake,cos(t*.27)*.16+sin(t*83+1.7)*shake,EYE-push*.85-sin(t*.2)*.15);
        camera.rotation.z=sin(t*64+.6)*shake*.05;
        if(actor){
          // A slow walk around the figure shows that it has depth.
          camera.position.x+=sin(t*.23)*1.15;camera.position.y+=cos(t*.19)*.3;camera.rotation.y=sin(t*.23)*.075;
          actor.show.value=s.show.value;actor.flash.value=max(s.flash.value,actor.flash.value*exp(-dt*7));
          actor.frame(dt,t);s.flash.value=max(s.flash.value,actor.flash.value*.8);
        }else camera.rotation.y=0;
        ember+=dt*26;
        while(ember>1){ember--;s.spark(between(-.62,.62)*VIEW*wide,-VIEW*.55,between(-3,5),between(-.6,.6),between(.8,2.6),0,between(1.6,3.6),between(.05,.15),.12,hex);}
        moveCards(dt);
        for(const r of s.rings)if(r.m.visible){r.u.age.value+=dt/r.life;if(r.u.age.value>=1)r.m.visible=false;}
        s.upload();
        // Send new prints to the graphics card in groups. The sheet is large.
        inkAt+=dt;
        if(inked && inkAt>.16){inked=false;inkAt=0;s.print.needsUpdate=true;}
        renderer.render(s.scene,camera);
      },
      close(){
        s.canvas.removeEventListener("webglcontextlost",onLost);
        // The next stage may already have taken the canvas.
        if(s.canvas.parentNode===host)s.canvas.remove();
        flying.length=0;
      }
    };
  }
  // The next picture. A covered window draws none, so there a timer goes on.
  const breath=()=>new Promise(ok=>{requestAnimationFrame(ok);setTimeout(ok,120);});
  // Draw every boss once at a tiny size, so nothing has to be prepared
  // during the fight.
  async function warm(){
    const s=await prepare();
    if(s.warm)return s.warming;
    s.warm=true;
    // A failure here only means the fight prepares things itself.
    s.warming=ready(s).catch(error=>console.warn("The raid was not made ready",error));
    return s.warming;
  }
  async function ready(s){
    s.renderer.setPixelRatio(1);s.renderer.setSize(64,36,false);
    for(const r of s.rings)r.m.visible=true;
    // The driver builds the shaders in the background.
    await s.renderer.compileAsync(s.scene,s.camera);
    if(shared!==s.self)return;
    s.renderer.initTexture(s.print);
    await breath();
    for(const b of Object.values(s.bosses)){
      s.room.value=b.back;s.boss.visible=!b.actor;
      if(b.actor){b.actor.group.visible=true;b.actor.wake(true);s.renderer.render(s.scene,s.camera);b.actor.wake(false);b.actor.group.visible=false;await breath();continue;}
      s.figure.map.value=b.figure;s.figure.relief.value=b.depth;
      s.renderer.render(s.scene,s.camera);
      await breath();
    }
  }
  // Free the graphics memory. The next raid builds the stage again.
  function release(){
    const old=shared;shared=null;
    old?.then(s=>{s.canvas.remove();s.renderer.dispose();s.renderer.forceContextLoss();}).catch(()=>{});
  }
  return {warm,open,release,looks};
})();
