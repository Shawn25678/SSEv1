// The 3D table for packs: the wrappers, the cards and the light around them.
// unique-vault.js owns the rules, the timing, the text and the sound.
window.SSETable=(()=>{
  const T=window.THREE,{PI,sin,cos,exp,min,max,abs,random,hypot,sqrt,sign}=Math,TAU=PI*2;
  const between=(a,b)=>a+(b-a)*random(),clamp=(v,a=0,b=1)=>min(b,max(a,v));
  const smooth=(a,b,v)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k);};
  const PRINT=[192,288],LAYERS=240,CARDS=250,GRAVITY=24;
  const noise=`
    float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float value(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    float cloud(vec2 p){return value(p)*.55+value(p*2.03+7.1)*.29+value(p*4.1+3.7)*.16;}`;
  // The canvas is see-through, so the table shows below. Light adds to it.
  const glowing={transparent:true,depthWrite:false,depthTest:false,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor};
  const layered={transparent:true,depthWrite:false,depthTest:false,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor};
  // Behind something solid. Three.js draws every solid thing first.
  const behind={...glowing,depthTest:true},under={...layered,depthTest:true};
  const flat="varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
  const shader=(uniforms,vertexShader,fragmentShader,extra)=>new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,...extra});
  const picture=async src=>{const img=new Image();img.src=src;await img.decode();return img;};
  const geometry=(parts,index)=>{
    const g=new T.BufferGeometry();
    for(const [name,data,size] of parts)g.setAttribute(name,new T.BufferAttribute(data,size));
    if(index)g.setIndex(new T.BufferAttribute(index,1));
    return g;
  };

  // --- a wrapper: two sheets of film with a strip that peels off the top.
  const wrapVertex=`precision highp float;
    in vec3 position;in vec2 uv;in vec2 surface;in vec3 normal;
    uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
    uniform vec3 tear;uniform float open,loose,toward,size;
    out vec3 vNormal,pos;out vec2 printUV;flat out float face;
    void main(){
      vec3 p=position,n=normal;
      face=surface.x;printUV=vec2(face<0.?1.-uv.x:uv.x,uv.y);
      // How far this column is behind the tip of the tear.
      float s=tear.x*1.04-(.5+tear.y*p.x);
      if(surface.y>.5){
        if(s>0.){
          // The free end rolls back over the pack, the way a real strip does.
          float R=mix(.3,.95,loose),a=min(s/R,2.5),spare=max(0.,s-R*2.5),c=cos(a),d=sin(a),z=p.z;
          p.x+=tear.y*(s-R*d-cos(a)*spare)+tear.y*toward*d*z;
          p.z=toward*(R*(1.-c)+d*spare)+c*z;
          p.y+=.045*smoothstep(0.,.16,s)+.1*s*s;
          n=vec3(c*n.x+tear.y*toward*d*n.z,n.y,-tear.y*toward*d*n.x+c*n.z);
        }
      }else{
        // The two sheets part where the seam has gone.
        float deep=uv.y-.08,mouth=max(open,.45*smoothstep(0.,.3,s))*exp(-deep*deep*34.)*(1.-3.6*p.x*p.x);
        p.z+=sign(face)*.085*mouth;n.y+=.8*mouth;
      }
      mat3 m=mat3(modelMatrix)/size;
      pos=m*p;vNormal=m*n;
      gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.);
    }`;
  // The film's own shader comes from unique-vault.js. Only the inside is new.
  const wrapFragment=film=>film.replace(/^#version 300 es\n/,"").replace("void main(){","void film(){")+`
    uniform float shade,heat;
    void main(){
      bool inside=(face>0.)!=gl_FrontFacing;
      film();
      if(inside){
        vec3 N=normalize(vNormal);float g=.34+.3*N.y+.16*sin(printUV.x*90.);
        colour=vec4(vec3(.62,.6,.58)*g*(1.-.8*smoothstep(.1,.5,printUV.y))+vec3(1.,.62,.25)*heat*exp(-printUV.y*5.),1.);
      }else colour.rgb+=vec3(1.,.55,.18)*heat*.5*exp(-abs(printUV.y-.08)*16.);
      colour=vec4(colour.rgb*shade,1.);
    }`;
  function sleeve({points,faces}){
    const n=points.length/10,parts=[["position",3,0],["uv",2,3],["surface",2,5],["normal",3,7]].map(([name,size,at])=>{
      const data=new Float32Array(n*size);
      for(let i=0;i<n;i++)for(let j=0;j<size;j++)data[i*size+j]=points[i*10+at+j];
      return [name,data,size];
    });
    const strip=[],body=[];
    for(let i=0;i<faces.length;i+=3)(points[faces[i]*10+6]>.5?strip:body).push(faces[i],faces[i+1],faces[i+2]);
    const all=geometry(parts),piece=index=>{
      const g=new T.BufferGeometry();
      for(const [name] of parts)g.setAttribute(name,all.getAttribute(name));
      g.setIndex(new T.BufferAttribute(new Uint16Array(index),1));
      return g;
    };
    return {strip:piece(strip),body:piece(body)};
  }

  // A card with real thickness, one unit wide.
  function stock(thick){
    const p=[],n=[],u=[],index=[],x=.5,y=.75,z=thick/2;
    const side=(corners,normal)=>{
      const at=p.length/3;
      corners.forEach((c,i)=>{p.push(...c);n.push(...normal);u.push(i===1||i===2?1:0,i>1?1:0);});
      index.push(at,at+1,at+2,at,at+2,at+3);
    };
    side([[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]],[0,0,1]);
    side([[x,-y,-z],[-x,-y,-z],[-x,y,-z],[x,y,-z]],[0,0,-1]);
    side([[x,-y,z],[x,-y,-z],[x,y,-z],[x,y,z]],[1,0,0]);
    side([[-x,-y,-z],[-x,-y,z],[-x,y,z],[-x,y,-z]],[-1,0,0]);
    side([[-x,y,z],[x,y,z],[x,y,-z],[-x,y,-z]],[0,1,0]);
    side([[-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,z]],[0,-1,0]);
    return geometry([["position",new Float32Array(p),3],["normal",new Float32Array(n),3],["uv",new Float32Array(u),2]],new Uint16Array(index));
  }

  // --- sparks. The graphics card moves them; only new ones are uploaded.
  function sparks(count,time,pixels){
    const g=new T.BufferGeometry(),from=new Float32Array(count*3),speed=new Float32Array(count*3),info=new Float32Array(count*4).fill(-99),tint=new Float32Array(count*3);
    const streams=[["position",from,3],["speed",speed,3],["info",info,4],["tint",tint,3]].map(([name,data,size])=>{
      const a=new T.BufferAttribute(data,size);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;});
    const mesh=new T.Points(g,shader({time,pixels},`
      attribute vec3 speed;attribute vec4 info;attribute vec3 tint;varying vec3 ink;varying float life;uniform float time,pixels;
      void main(){float age=time-info.x,k=age/info.y;life=1.-k;ink=tint;
        if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
        vec3 p=position+speed*(1.-exp(-age*1.7))/1.7+vec3(0.,info.w*age*age,0.);
        vec4 e=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*e;
        float twinkle=.75+.25*sin(age*23.+info.x*91.);
        gl_PointSize=min(110.,info.z*(.3+.7*life)*twinkle*pixels/-e.z);}`,`
      varying vec3 ink;varying float life;void main(){vec2 q=gl_PointCoord-.5;float r=dot(q,q)*4.;if(r>1.)discard;
        float k=exp(-r*5.)-.0067;gl_FragColor=vec4((ink*k+vec3(1.,.95,.85)*exp(-r*30.)*.9)*min(1.,life*2.2),0.);}`,glowing));
    mesh.frustumCulled=false;
    const colour=new T.Color();
    let next=0,first=0,fresh=0;
    function spark(x,y,z,vx,vy,vz,life,size,fall,hex){
      if(!fresh)first=next;
      if(fresh<count)fresh++;
      const i=next;next=(next+1)%count;
      from[i*3]=x;from[i*3+1]=y;from[i*3+2]=z;speed[i*3]=vx;speed[i*3+1]=vy;speed[i*3+2]=vz;
      info[i*4]=time.value;info[i*4+1]=life;info[i*4+2]=size;info[i*4+3]=fall;
      colour.set(hex);tint[i*3]=colour.r;tint[i*3+1]=colour.g;tint[i*3+2]=colour.b;
    }
    return {mesh,spark,
      burst(p,n,power,hex,size,fall,flatness=1){
        for(let i=0;i<n;i++){
          const a=random()*TAU,s=power*between(.2,1),z=between(-.2,.9)*power*flatness;
          spark(p.x,p.y,p.z,cos(a)*s,sin(a)*s,z,between(.35,1.05),size*between(.5,1.5),fall,i%4?hex:"#fff3da");
        }
      },
      upload(){
        if(!fresh)return;
        for(const a of streams){
          a.clearUpdateRanges();
          const end=first+fresh;
          a.addUpdateRange(first*a.itemSize,(min(end,count)-first)*a.itemSize);
          if(end>count)a.addUpdateRange(0,(end-count)*a.itemSize);
          a.needsUpdate=true;
        }
        fresh=0;
      },
      clear(){info.fill(-99);fresh=0;for(const a of streams){a.clearUpdateRanges();a.needsUpdate=true;}}
    };
  }

  // --- the light of a good pull. Card units: the card is 320 by 480.
  function pullLight(){
    const time={value:9},power={value:0},ink={value:new T.Color()},bright={value:new T.Color()},core={value:new T.Color()},dots={value:1};
    const u={time,power,ink,bright,core,dots},group=new T.Group();
    const curves=`uniform float time,power;uniform vec3 ink,bright,core;
      float pulse(){return power*(.87*smoothstep(0.,.17,time)*(1.-smoothstep(.23,1.68,time))+.52*exp(-pow((time-.21)/.115,2.)));}`;
    const quad=new T.PlaneGeometry(1,1);
    const add=(mesh,order)=>{mesh.frustumCulled=false;mesh.renderOrder=order;group.add(mesh);return mesh;};
    const halo=add(new T.Mesh(quad,shader(u,`varying vec2 at;void main(){at=position.xy*vec2(1400.,1400.);gl_Position=projectionMatrix*modelViewMatrix*vec4(at,0.,1.);}`,`
      varying vec2 at;${curves}
      void main(){
        vec2 q=abs(at)-vec2(158.,238.);float d=length(max(q,0.))+min(max(q.x,q.y),0.),p=pulse();
        d=max(d,0.);
        float wide=exp(-d/70.)*.62+exp(-d*d/60000.)*.34,rim=exp(-d/9.);
        // A band of light runs up both long edges.
        float run=smoothstep(.07,1.11,time),y=222.-444.*run,band=pow(max(0.,sin(3.14159*run)),.7)*power*exp(-abs(q.x)/16.)*exp(-pow((at.y+y)/74.,2.));
        vec3 c=ink*(wide*p*1.05+band*1.1)+bright*(rim*p*.95+band*exp(-abs(q.x)/3.)*1.2);
        gl_FragColor=vec4(c*(1.-smoothstep(480.,690.,length(at))),0.);}`,glowing)),2);
    // Shafts leave the edge of the card. Their spread matches the old burst.
    const N=110,M=300,a1=new Float32Array(N*4),a2=new Float32Array(N*2);
    for(let i=0;i<N;i++){a1.set([random(),random(),random(),random()],i*4);a2.set([random(),random()],i*2);}
    const rayQuad=new T.PlaneGeometry(1,2);
    rayQuad.setAttribute("a",new T.InstancedBufferAttribute(a1,4));rayQuad.setAttribute("b",new T.InstancedBufferAttribute(a2,2));
    const rays=new T.InstancedMesh(rayQuad,shader(u,`attribute vec4 a;attribute vec2 b;varying vec2 st;varying float lit;${curves}
      void main(){
        float g=a.x*6.28318,v=clamp((time-.145*a.w)/(.69+a.z*.61),0.,1.);vec2 d=vec2(cos(g),sin(g));
        float edge=min(157./max(abs(d.x),.001),237./max(abs(d.y),.001));
        lit=smoothstep(0.,.19,v)*(1.-smoothstep(.19,1.,v))*power*(.45+b.x*.75);
        float reach=power*(96.+a.y*a.y*250.)*(.1+.9*(1.-pow(1.-v,4.)));
        float along=position.x+.5;st=vec2(along,position.y);
        vec2 p=d*(edge+along*reach)+vec2(-d.y,d.x)*position.y*(8.+15.*b.y)*(.45+.55*along);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,along*reach*.5,1.);}`,`
      varying vec2 st;varying float lit;uniform vec3 ink,bright;
      void main(){float y=st.y*st.y,w=exp(-y*4.5)*.13+exp(-y*70.)*.34;
        gl_FragColor=vec4(mix(bright,ink,smoothstep(0.,.16,st.x))*w*lit*pow(1.-st.x,1.6)*(1.-y)*1.35,0.);}`,glowing),N);
    add(rays,3);
    const g1=new Float32Array(M*4),g2=new Float32Array(M*2);
    for(let i=0;i<M;i++){g1.set([random(),random(),random(),random()],i*4);g2.set([random(),random()],i*2);}
    const motes=new T.Points(geometry([["position",new Float32Array(M*3),3],["a",g1,4],["b",g2,2]]),shader(u,`
      attribute vec4 a;attribute vec2 b;varying float lit;${curves}uniform float dots;
      void main(){
        float t=(time-.055-.36*b.y*b.y)/(.65+1.33*a.w);
        if(t<=0.||t>=1.||power<=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
        float g=a.x*6.28318;vec2 d=vec2(cos(g),sin(g));
        float edge=min(159./max(abs(d.x),.001),239./max(abs(d.y),.001)),reach=power*(56.+300.*a.z*a.z);
        vec2 p=d*(edge+reach*(1.-pow(1.-t,1.95+2.*b.y)))+vec2(d.y,-d.x)*(b.y-.5)*t*t*60.-vec2(0.,t*t*(30.*a.y-35.));
        lit=smoothstep(0.,.115,t)*(1.-smoothstep(.13,1.,t))*power*(.42+.58*(.56+.44*cos(11.*a.x+t*(13.+11.*b.x))));
        vec4 e=modelViewMatrix*vec4(p,(a.y-.2)*420.*t,1.);gl_Position=projectionMatrix*e;
        gl_PointSize=(7.+17.*b.x*b.x)*dots/-e.z;}`,`
      varying float lit;uniform vec3 ink,bright;void main(){vec2 q=gl_PointCoord-.5;float r=dot(q,q)*4.;if(r>1.)discard;
        gl_FragColor=vec4((ink*(exp(-r*4.)-.018)*.9+bright*exp(-r*34.)*1.3)*lit,0.);}`,glowing));
    add(motes,4);
    // Glints catch the corners and the long edges, one after another.
    const spots=[[-159,237,.16,1],[159,-237,.2,1],[159,237,.48,.68],[-159,-237,.58,.68],[-160,46,.3,.52],[160,-46,.32,.52]];
    const starQuad=new T.PlaneGeometry(1,1);
    starQuad.setAttribute("a",new T.InstancedBufferAttribute(new Float32Array(spots.flat()),4));
    add(new T.InstancedMesh(starQuad,shader(u,`attribute vec4 a;varying vec2 st;varying float lit;${curves}
      void main(){float dt=time-a.z;lit=power*exp(-pow(dt/(dt<0.?.092:.22),2.));st=position.xy*2.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(a.xy+position.xy*340.*a.w*(.74+.26*lit),0.,1.);}`,`
      varying vec2 st;varying float lit;uniform vec3 ink,bright,core;
      float ray(vec2 q){return exp(-abs(q.y)*70.)*exp(-abs(q.x)*4.6);}
      void main(){vec2 q=st,w=mat2(.7071,.7071,-.7071,.7071)*st;float r=length(q),edge=1.-smoothstep(.7,1.,r);
        gl_FragColor=vec4((bright*(ray(q)+ray(q.yx))+bright*.5*(ray(w*1.9)+ray(w.yx*1.9))+ink*exp(-r*7.)*.6+core*exp(-r*30.))*lit*edge,0.);}`,glowing),spots.length),5);
    group.visible=false;
    return {group,u,start([first,second,third="#ffffff"],strength){
      ink.value.set(first);bright.value.set(second);core.value.set(third);power.value=strength;time.value=0;group.visible=true;
    }};
  }

  let shared,built=null,art={};
  async function build(options){
    const canvas=document.createElement("canvas");
    // The caller keeps its flat version for a computer without WebGL2.
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:"high-performance",
      failIfMajorPerformanceCaveat:true});
    if(!gl)throw Error("No graphics card for the pack table");
    const [backImage,jesterImage]=await Promise.all([window.SSETableArt.back,window.SSETableArt.jester].map(picture));
    const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
    // Glow and sparks are light without opacity. Over a game, Windows can drop
    // pixels with none at all, which cut the burst off in a box. The faintest
    // trace everywhere keeps them, and can't be seen itself.
    renderer.setClearColor(0,1/255);
    renderer.debug.checkShaderErrors=!!window.SSETableDebug;
    const time={value:0},pixels={value:1},quad=new T.PlaneGeometry(1,1);
    const texture=(source,repeat)=>{
      const t=new T.Texture(source);
      t.colorSpace=T.NoColorSpace;t.flipY=false;t.anisotropy=4;t.minFilter=T.LinearMipmapLinearFilter;
      if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;
      t.needsUpdate=true;
      return t;
    };
    const backs=[backImage,jesterImage].map(img=>{const t=texture(img);t.flipY=true;return t;});

    // --- wrapper prints. Fronts and backs are shared between pack types.
    const prints=new Map(),skins=new Map(),film=wrapFragment(options.film);
    async function print(image,repeat,raster){
      if(!prints.has(image))prints.set(image,(async()=>{
        let source=image;
        if(raster && typeof createImageBitmap==="function")source=await options.unpack(image).catch(()=>image);
        const t=texture(source,repeat);
        renderer.initTexture(t);
        if(source!==image)source.close();
        return t;
      })());
      return prints.get(image);
    }
    // One entry for each kind of pack: its artwork on the film shader.
    async function skin(id,images,grade){
      const old=skins.get(id);
      if(old && old.images.every((img,i)=>img===images[i]) && old.images.length===images.length)return old;
      const maps=await Promise.all(images.map((img,i)=>print(img,i===3,i<2 && grade!==5)));
      const entry={images,grade,maps};
      skins.set(id,entry);
      return entry;
    }
    const full=sleeve(options.mesh()),small=sleeve(options.mesh(48,54,8));
    function wrapper(shape=full){
      const u={frontPrint:{value:null},backPrint:{value:null},foilPrint:{value:null},orbPrint:{value:null},marked:{value:false},grade:{value:0},
        turn:{value:new T.Vector2()},tear:{value:new T.Vector3(0,1,0)},open:{value:0},toward:{value:1},size:{value:1},shade:{value:1},heat:{value:0}};
      const make=(g,loose)=>{
        const m=new T.Mesh(g,new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:wrapVertex,fragmentShader:film,side:T.DoubleSide,
          uniforms:{...u,loose:{value:loose},turn:{value:new T.Vector2()},size:{value:1}}}));
        m.frustumCulled=false;m.rotation.order="XYZ";m.visible=false;
        return m;
      };
      const body=make(shape.body,0),strip=make(shape.strip,0);
      return {body,strip,u,dress({maps,grade}){
        [u.frontPrint.value,u.backPrint.value,u.foilPrint.value]=maps;
        u.orbPrint.value=maps[3]||maps[2];u.marked.value=maps.length===4;u.grade.value=grade;
      }};
    }
    // Match the film's light to how a piece is turned.
    const aim=(mesh,scale)=>{mesh.material.uniforms.turn.value.set(-mesh.rotation.y,mesh.rotation.x);mesh.material.uniforms.size.value=scale;};

    // ================= one pack =================
    const single=(()=>{
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,10,20000);
      const add=(mesh,order)=>{mesh.renderOrder=order;mesh.frustumCulled=false;scene.add(mesh);return mesh;};
      const shadow={dark:{value:0}},shade=add(new T.Mesh(quad,shader(shadow,flat,`varying vec2 st;uniform float dark;void main(){vec2 q=abs(st-.5)*2.;
        float a=(1.-smoothstep(.45,1.,q.x))*(1.-smoothstep(.55,1.,q.y));gl_FragColor=vec4(0.,0.,0.,a*dark);}`,under)),0);
      const pack=wrapper();add(pack.body,1);add(pack.strip,1);
      const map={value:backs[0]},glare={value:0},cardShader=[`varying vec2 st;varying vec3 n,at;
        void main(){st=uv;mat4 m=modelViewMatrix;
        #ifdef USE_INSTANCING
          m=m*instanceMatrix;
        #endif
        n=normalize(mat3(m)*normal);vec4 p=m*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*p;}`,`
        varying vec2 st;varying vec3 n,at;uniform sampler2D map;uniform float glare;
        void main(){vec3 m=normalize(n);bool side=false;vec3 c=texture2D(map,st).rgb;
          float shine=pow(max(0.,dot(reflect(normalize(at),m),normalize(vec3(-.35,.6,.72)))),14.);
          gl_FragColor=vec4(c*(.84+.2*max(0.,m.z))+shine*.2+glare*c*.6,1.);}`];
      const faces={map,glare};
      // Cut edges are the pale paper between two dark prints.
      const cardMaterial=shader(faces,cardShader[0].replace("varying vec3 n,at;","varying vec3 n,at;varying float cut;").replace("st=uv;","st=uv;cut=1.-step(.5,abs(normal.z));"),
        cardShader[1].replace("varying vec3 n,at;","varying vec3 n,at;varying float cut;").replace("texture2D(map,st).rgb;","cut>.5?mix(vec3(.36,.24,.14),vec3(.86,.72,.5),.5+.5*sin(st.y*3.+st.x*2.)):texture2D(map,st).rgb;"));
      const thin=stock(.0075),deck=add(new T.InstancedMesh(thin,cardMaterial,16),1);
      deck.count=0;
      const light=pullLight();scene.add(light.group);
      const motes=sparks(900,time,pixels);motes.mesh.renderOrder=6;scene.add(motes.mesh);
      return {scene,camera,pack,shade,shadow,deck,map,glare,light,motes};
    })();

    // ================= open all =================
    const pour=(()=>{
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.1,90);
      const add=(mesh,order)=>{mesh.renderOrder=order;mesh.frustumCulled=false;scene.add(mesh);return mesh;};
      const jet={value:0},hot={value:new T.Color("#ff9d35")},base={value:0};
      const floor=add(new T.Mesh(quad,shader({time,jet,hot,base},`varying vec3 at;void main(){vec4 p=modelMatrix*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,`
        varying vec3 at;uniform float time,jet,base;uniform vec3 hot;${noise}
        void main(){float r=length(at.xz*vec2(.8,1.)),n=cloud(at.xz*.9),grain=cloud(at.xz*5.);
          float pool=exp(-r*r*.05)*(.35+.65*n)+exp(-r*.9)*.9;
          vec3 c=hot*pool*(jet*.75+.05)*(.7+.5*grain)+vec3(.05,.035,.026)*base*(.5+n)*exp(-r*.11);
          float dark=.72*exp(-r*r*.006)*base;
          gl_FragColor=vec4(c,dark);}`,under)),0);
      floor.rotation.x=-PI/2;floor.scale.setScalar(70);floor.position.set(0,-.02,-2);
      const wraps=[];
      function wrap(i){
        if(!wraps[i]){wraps[i]=wrapper(small);add(wraps[i].body,2);add(wraps[i].strip,2);}
        return wraps[i];
      }
      // --- the prints. One layer each, with its smaller copies drawn here so
      // the graphics card never has to rebuild the whole set.
      const [pw,ph]=PRINT,levels=4;
      let sheet=null;
      const paper=Array.from({length:levels},(_,i)=>{const c=document.createElement("canvas");c.width=pw>>i;c.height=ph>>i;return c.getContext("2d",{alpha:false,willReadFrequently:true});});
      // Kept in ordinary memory: fetching a print back from the graphics card
      // for every upload made the whole pour stutter.
      for(const p of paper)p.imageSmoothingQuality="high";
      const sheetMap={value:new T.ExternalTexture(null)};
      function sheets(){
        if(sheet)return;
        sheet=gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,sheet);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY,levels,gl.RGBA8,pw,ph,LAYERS);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        const wide=gl.getExtension("EXT_texture_filter_anisotropic");
        if(wide)gl.texParameterf(gl.TEXTURE_2D_ARRAY,wide.TEXTURE_MAX_ANISOTROPY_EXT,4);
        renderer.resetState();
        sheetMap.value.sourceTexture=sheet;
        layer(0,g=>g.drawImage(backImage,0,0,pw,ph));layer(1,g=>g.drawImage(jesterImage,0,0,pw,ph));
      }
      function layer(n,paint){
        const g=paper[0];
        g.save();paint(g,pw,ph);g.restore();
        for(let i=1;i<levels;i++)paper[i].drawImage(paper[i-1].canvas,0,0,pw>>i,ph>>i);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,sheet);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
        for(let i=0;i<levels;i++)gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,i,0,0,n,pw>>i,ph>>i,1,gl.RGBA,gl.UNSIGNED_BYTE,paper[i].canvas);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        renderer.resetState();
      }
      // face: front layer, back layer. look: foil, daylight, heat.
      const box=stock(.016),face=new T.InstancedBufferAttribute(new Float32Array(CARDS*2),2),look=new T.InstancedBufferAttribute(new Float32Array(CARDS*3),3);
      face.setUsage(T.DynamicDrawUsage);look.setUsage(T.DynamicDrawUsage);box.setAttribute("face",face);box.setAttribute("look",look);
      const deck=add(new T.InstancedMesh(box,shader({sheets:sheetMap,time,jet,hot},`
        attribute vec2 face;attribute vec3 look;varying vec2 st;varying vec3 n,at,world;varying vec3 kind;flat varying float page;varying float cut;
        void main(){st=uv;kind=look;cut=1.-step(.5,abs(normal.z));page=normal.z>0.?face.x:face.y;
          vec4 w=modelMatrix*instanceMatrix*vec4(position,1.),e=viewMatrix*w;world=w.xyz;at=e.xyz;
          n=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*e;}`,`
        precision highp sampler2DArray;
        varying vec2 st;varying vec3 n,at,world;varying vec3 kind;flat varying float page;varying float cut;uniform sampler2DArray sheets;uniform float time,jet;uniform vec3 hot;
        void main(){vec3 m=normalize(n),eye=normalize(at),c=cut>.5?vec3(.74,.6,.4):texture(sheets,vec3(clamp(st,.004,.996),page)).rgb;
          vec3 r=reflect(eye,m);float key=max(0.,dot(m,normalize(vec3(.2,.72,.62)))),shine=pow(max(0.,dot(r,normalize(vec3(.15,.7,.68)))),20.);
          // Foil shows its colours as the card tumbles.
          vec3 film=.5+.5*cos(6.283*(vec3(0.,.33,.67)+st.x*.7+st.y*.5+r.x*1.7+r.y*1.3));
          float ink=dot(c,vec3(.3,.6,.1)),front=page>1.5?1.:0.;
          c+=kind.x*front*film*(.1+.5*ink)*(.35+.9*pow(max(0.,dot(r,normalize(vec3(-.3,.5,.8)))),4.));
          float near=exp(-dot(world.xz,world.xz)*.07)*exp(-max(0.,world.y)*.22);
          c=c*(.62+.6*key)*kind.y+shine*.34*kind.y+hot*jet*near*(.1+.5*max(0.,-m.y)+.32*c)+vec3(1.,.8,.5)*kind.z*.5;
          gl_FragColor=vec4(c,1.);}`),CARDS),2);
      deck.instanceMatrix.setUsage(T.DynamicDrawUsage);
      const motes=sparks(3600,time,pixels);motes.mesh.renderOrder=5;scene.add(motes.mesh);
      // --- shafts of light. Upwards from the pile, then all round a big pull.
      const beam=(n,up)=>{
        const u={time,ink:{value:new T.Color("#ffce7a")},power:{value:0},spin:{value:0},flashAt:{value:9}};
        const m=add(new T.Mesh(quad,shader(u,flat,`varying vec2 st;uniform float time,power,spin,flashAt;uniform vec3 ink;${noise}
          float fan(float a,float k,float w){float x=a*k+spin*k/6.28318,i=floor(x),f=fract(x)-.5,h=hash(vec2(mod(i,k),3.7));return exp(-f*f/(w*w*(.4+h)))*(.35+.65*h)*(.8+.2*sin(time*(7.+9.*h)+h*40.));}
          void main(){vec2 q=(st-.5)*2.;float r=length(q),a=atan(q.y,q.x)/6.28318+.5;
            float rays=fan(a,${n}.,.17)+.55*fan(a+.013,${n}.*2.,.2);
            float fall=pow(max(0.,1.-r),1.9)*smoothstep(0.,.05,r);
            ${up?"fall*=smoothstep(-.03,.2,q.y);":""}
            float core=exp(-r*r*${up?"26.":"11."})*${up?".8":".42"};
            float ring=exp(-pow((r-flashAt*1.9)*9.,2.))*exp(-flashAt*5.)*.9;
            vec3 c=ink*(rays*fall*${up?"1.05":".62"}+core)+vec3(1.,.96,.88)*(core*${up?".35":".1"}+ring*.7);
            gl_FragColor=vec4(c*power+(ink*.7+.3)*exp(-r*r*${up?"7.":"16."})*${up?"1.":".7"}*exp(-flashAt*10.)*step(.001,power),0.);}`,up?behind:glowing)),up?3:7);
        m.visible=false;
        return {m,u};
      };
      const blast=beam(13,true),halo=beam(11,false);
      const veil={dark:{value:0}},cover=add(new T.Mesh(quad,shader(veil,`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy*2.,0.,1.);}`,
        `varying vec2 st;uniform float dark;void main(){gl_FragColor=vec4(vec3(.02,.012,.022)*dark,dark);}`,layered)),6);
      const white={dark:{value:0}},flash=add(new T.Mesh(quad,shader(white,`void main(){gl_Position=vec4(position.xy*2.,0.,1.);}`,
        `uniform float dark;void main(){gl_FragColor=vec4(vec3(1.,.96,.87)*dark,dark);}`,layered)),9);
      const rings=Array.from({length:4},()=>{
        const u={age:{value:9},ink:{value:new T.Color()}};
        const m=add(new T.Mesh(quad,shader(u,flat,`varying vec2 st;uniform float age;uniform vec3 ink;void main(){float r=length(st-.5)*2.,e=1.-pow(1.-age,3.);
          gl_FragColor=vec4(ink*exp(-pow((r-e*.92)*(9.+16.*age),2.))*pow(1.-age,1.5)*1.4,0.);}`,glowing)),4);
        m.visible=false;
        return {m,u,life:.6};
      });
      return {scene,camera,floor,jet,base,wraps,wrap,sheets,layer,face,look,deck,motes,blast,halo,veil,cover,white,flash,rings,
        drop(){if(sheet)gl.deleteTexture(sheet);sheet=null;}};
    })();
    return {canvas,gl,renderer,time,pixels,backs,skin,skins,prints,aim,single,pour};
  }
  function prepare(options){
    if(options)art=options;
    if(shared)return shared;
    const self=shared=build(art).then(s=>{if(shared===self)built=s;return s;}).catch(error=>{if(shared===self)shared=null;throw error;});
    return self;
  }
  const lost=s=>s.gl.isContextLost();
  function forget(s){if(built===s){built=null;shared=null;}}
  const density=(w,h,most)=>min(most,sqrt(6e6/max(1,w*h)))*pace.sharp;
  // Draw fewer pixels on a graphics card that can't keep up. If that doesn't
  // help, go back to full sharpness. If it still crawls, the caller uses its
  // flat version from the next pack on.
  // What helped is remembered for two weeks, so the next start is smooth too.
  const pace={sharp:1,mean:16,count:0,before:0,settled:false,crawls:false},PACE="sse-table-pace";
  try{
    const [sharp,day]=JSON.parse(localStorage.getItem(PACE)||"[]");
    if(sharp>=.5 && sharp<1 && Date.now()-day<12096e5)pace.sharp=sharp;
  }catch{}
  function keepPace(gap){
    if(!(gap>0) || gap>400)return false;
    // One long wait is something else's work, not the graphics card's.
    pace.mean+=(min(gap,60)-pace.mean)*.08;
    if(++pace.count<26)return false;
    pace.count=0;
    if(pace.mean>42 && (pace.settled || pace.sharp<=.5))pace.crawls=true;
    if(pace.settled)return false;
    if(pace.before && pace.mean>pace.before*.9){
      pace.settled=true;pace.sharp=1;
      try{localStorage.removeItem(PACE);}catch{}
      return true;
    }
    if(pace.before)try{localStorage.setItem(PACE,JSON.stringify([pace.sharp,Date.now()]));}catch{}
    pace.before=0;
    if(pace.mean<21.5 || pace.sharp<=.5)return false;
    pace.before=pace.mean;pace.sharp=max(.5,pace.sharp*.72);
    return true;
  }

  // One pack on the table. "host" is the scene the canvas fills. The slot is
  // where the pack and its cards sit, measured from the page.
  function single(host){
    const s=built,{renderer,time,pixels}=s,{scene,camera,pack,shade,shadow,deck,map,glare,light,motes}=s.single;
    if(s.busy)s.busy.close();
    let W=0,H=0,unit=1,ox=0,oy=0,frame=0,last=null,closed=false,quiet=0;
    const M=new T.Matrix4(),Q=new T.Quaternion(),E=new T.Euler(),P=new T.Vector3(),S=new T.Vector3();
    // The pack: where it is turned, how far the seam has gone, then its fall.
    let yaw=-.17,pitch=.054,yawTo=yaw,pitchTo=pitch,rip=0,ripTo=0,side=1,gone=null,packOn=false,tension=0;
    const bodyAt={x:0,y:0,z:0,rx:0,ry:0,rz:0,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0},stripAt={...bodyAt};
    let cards=0,rise=0,riseTo=0,shiftX=0,shiftY=0,grow=1,heat=0,entry=null;
    const jitter=Array.from({length:16},()=>[between(-1,1),between(-1,1),between(-1,1)]);
    s.canvas.className="uv-table3d";s.canvas.setAttribute("aria-hidden","true");
    host.prepend(s.canvas);
    pack.body.visible=pack.strip.visible=light.group.visible=false;
    deck.count=0;shadow.dark.value=0;glare.value=0;motes.clear();
    pack.u.open.value=pack.u.heat.value=0;pack.u.shade.value=1;pack.strip.material.uniforms.loose.value=0;
    const onLost=event=>{event.preventDefault();forget(s);self.close();options.lost?.();};
    const options={};
    s.canvas.addEventListener("webglcontextlost",onLost);
    function resize(){
      const w=host.clientWidth,h=host.clientHeight;
      if(!w || !h)return false;
      if(w!==W || h!==H){
        W=w;H=h;
        const d=density(w,h,min(2,(devicePixelRatio||1)*1.45));
        renderer.setPixelRatio(d);renderer.setSize(w,h,false);
      }
      return true;
    }
    // The camera sits straight in front of the slot, as the flat cards do.
    function place(slot){
      if(!resize())return;
      const r=slot.getBoundingClientRect(),h=host.getBoundingClientRect(),k=h.width/host.offsetWidth || 1;
      const width=r.width/k,x=(r.left-h.left)/k+width/2,y=(r.top-h.top)/k+r.height/k/2;
      // Keep what is on show still while the page around it changes size.
      if(unit>1){shiftX+=(ox-x)/width;shiftY-=(oy-y)/width;grow*=unit/width;}
      unit=width;ox=x;oy=y;
      const eye=3.8*unit;
      camera.fov=2*Math.atan(H/2/eye)*180/PI;camera.aspect=W/H;camera.near=unit*.1;camera.far=unit*40;camera.position.set(0,0,eye);
      camera.setViewOffset(W,H,W/2-x,H/2-y,W,H);camera.updateProjectionMatrix();
      const d=renderer.getPixelRatio();
      pixels.value=eye*d;light.u.dots.value=eye*d;
      wake();
    }
    const drop=(o,dt)=>{
      o.vy-=10.5*dt;
      for(const [p,v] of [["x","vx"],["y","vy"],["z","vz"],["rx","wx"],["ry","wy"],["rz","wz"]])o[p]+=o[v]*dt;
    };
    function set(mesh,x,y,z,rx,ry,rz,scale){
      mesh.position.set(x*unit,y*unit,z*unit);mesh.rotation.set(rx,ry,rz);mesh.scale.setScalar(scale*unit);
      s.aim(mesh,scale*unit);
    }
    // Bits of foil come off where the seam gives.
    function flakes(n,power){
      const x=side*(rip-.5)*.94*unit;
      for(let i=0;i<n;i++)motes.spark(x+between(-.02,.02)*unit,.685*unit,.05*unit,-side*between(-.3,1.3)*unit*power,between(.1,1.3)*unit*power,between(.1,1.2)*unit,
        between(.25,.75),between(.012,.034)*unit,-.9*unit,i%3?"#ffcf86":"#fff4dc");
    }
    function tick(now){
      frame=0;
      if(closed)return;
      if(!host.isConnected)return self.close();
      if(options.hidden?.()){last=null;return;}
      const dt=last===null?.016:min(.05,(now-last)/1000);
      if(last!==null && keepPace(now-last)){
        W=0;resize();
        pixels.value=light.u.dots.value=3.8*unit*renderer.getPixelRatio();
      }
      last=now;
      if(!step(dt)){last=null;return;}
      wake();
    }
    function step(dt){
      time.value+=dt;
      const slow=gone===null?1:1,blend=1-exp(-14*dt);
      let moving=false;
      if(packOn){
        const turn=Math.atan2(sin(yawTo-yaw),cos(yawTo-yaw)),was=rip;
        yaw+=turn*blend;pitch+=(pitchTo-pitch)*blend;
        rip+=(ripTo-rip)*(1-exp(-(gone===null?32:26)*dt));
        moving=abs(turn)+abs(pitchTo-pitch)+abs(ripTo-rip)>.0004;
        const back=cos(yaw)<0?-1:1;
        pack.u.tear.value.set(rip,side*back,0);pack.u.toward.value=back;
        if(rip-was>.004)flakes(min(14,Math.ceil((rip-was)*70)),1);
        // The pack leans into the pull and tightens before it gives.
        tension+=((gone===null?rip:0)-tension)*(1-exp(-18*dt));
        const lean=-side*.05*tension;
        if(gone===null){
          let ex=0,ey=0,es=1,er=0;
          if(entry){
            entry.t+=dt;const k=min(1,entry.t/.31),left=(1-k)**3;
            ex=entry.x*left;ey=entry.y*left;es=1-.48*left;er=.09*left;moving=true;
            if(k===1)entry=null;
          }
          set(pack.body,ex,ey-.012*tension,0,pitch+.03*tension,-yaw,lean+er,(1-.012*tension)*es);
          pack.strip.visible=pack.body.visible=true;
          pack.strip.position.copy(pack.body.position);pack.strip.rotation.copy(pack.body.rotation);pack.strip.scale.copy(pack.body.scale);s.aim(pack.strip,pack.body.scale.x);
          shadow.dark.value=.78;
        }else{
          gone+=dt*slow;moving=true;
          const pop=smooth(0,.08,gone),fall=max(0,gone-.07);
          pack.u.open.value=pop;pack.u.heat.value=heat*(1-smooth(.1,.5,gone));
          drop(stripAt,dt);
          if(fall)drop(bodyAt,dt);
          set(pack.body,bodyAt.x+shiftX,bodyAt.y+shiftY,bodyAt.z,pitch+bodyAt.rx,-yaw+bodyAt.ry,bodyAt.rz,(1+.03*sin(PI*pop))*grow);
          set(pack.strip,stripAt.x+shiftX,stripAt.y+shiftY,stripAt.z,pitch+stripAt.rx,-yaw+stripAt.ry,stripAt.rz,grow);
          pack.strip.material.uniforms.loose.value=smooth(0,.35,gone);
          shadow.dark.value=.78*(1-smooth(.05,.4,gone))+.5*smooth(.2,.5,gone)*(cards?1:0);
          if(gone>1.5){packOn=pack.body.visible=pack.strip.visible=false;}
        }
      }else if(shadow.dark.value){
        shadow.dark.value=cards?.62:max(0,shadow.dark.value-dt*3);
      }
      // --- the stack under the current card
      const settle=exp(-11*dt);
      shiftX*=settle;shiftY*=settle;grow=1+(grow-1)*settle;
      if(abs(shiftX)+abs(shiftY)+abs(grow-1)<.0005){shiftX=shiftY=0;grow=1;}else moving=true;
      rise+=(riseTo-rise)*(1-exp(-13*dt));
      if(abs(riseTo-rise)>.001)moving=true;else rise=riseTo;
      if(glare.value){glare.value*=exp(-5*dt);if(glare.value<.01)glare.value=0;moving=true;}
      deck.count=cards;
      if(cards){
        // Stay clear of the film until the wrapper has slid away.
        const inPack=1-rise,clear=gone===null?0:.13*(1-smooth(.2,.42,gone)),tilt=Math.atan2(sin(yaw),cos(yaw)),face=abs(tilt)>PI/2?tilt-sign(tilt)*PI:tilt;
        for(let i=0;i<cards;i++){
          const [a,b,c]=jitter[(cards-i)%16],leaf=i;
          // Fan the stack a little, so each card left shows an edge.
          const x=(leaf*.0036+a*.0012)*rise,y=-(leaf*.0078+abs(b)*.0014)*rise;
          P.set(x+shiftX,.0066*rise+y-.03*inPack+shiftY,-.012-leaf*.0085*(1-.45*rise)-clear);
          E.set(pitch*inPack,-face*inPack,-(leaf*.0013+c*.0016)*rise+lean3(inPack));
          S.setScalar((.86+.06*rise)*grow);
          P.multiplyScalar(unit);S.multiplyScalar(unit);
          deck.setMatrixAt(i,M.compose(P,Q.setFromEuler(E),S));
        }
        deck.instanceMatrix.needsUpdate=true;
      }
      const wide=gone===null?1.36:1.3;
      shade.position.set(shiftX*unit,(shiftY-.06)*unit,-.2*unit);shade.scale.set(wide*unit,wide*1.5*unit,1);
      if(light.group.visible){
        light.u.time.value+=dt;moving=true;
        light.group.scale.setScalar(.92*unit/320);light.group.position.set(0,.0066*unit,0);
        if(light.u.time.value>2.6)light.group.visible=false;
      }
      if(quiet>0){quiet-=dt;moving=true;}
      motes.upload();
      renderer.render(scene,camera);
      return moving;
    }
    const lean3=inPack=>-side*.02*inPack*(gone===null?0:1);
    function wake(){if(!frame && !closed)frame=requestAnimationFrame(tick);}
    const self=s.busy={options,place,wake,canvas:s.canvas,
      get closed(){return closed;},get idle(){return !frame;},
      pack(id,count,jester){
        pack.dress(s.skins.get(id));packOn=true;gone=null;rip=ripTo=0;map.value=s.backs[jester?1:0];
        cards=0;rise=riseTo=0;self.size=count;wake();
      },
      face(angle,tiltBy,instant){yawTo=angle;pitchTo=tiltBy;if(instant){yaw=angle;pitch=tiltBy;}wake();},
      turned(angle){yaw=yawTo=angle;wake();},
      pull(amount,direction){ripTo=amount;if(direction)side=direction;wake();},
      // The seam gives: the strip whips away, then the wrapper slides off.
      release(count){
        self.size=count;
        ripTo=1;gone=0;cards=min(15,self.size);riseTo=1;heat=1;glare.value=.8;
        Object.assign(stripAt,{x:0,y:0,z:0,rx:0,ry:0,rz:0,vx:side*1.9,vy:3.1,vz:1.5,wx:-3.2,wy:side*2.4,wz:-side*4.6});
        Object.assign(bodyAt,{x:0,y:0,z:.02,rx:0,ry:0,rz:0,vx:-side*.1,vy:-1.9,vz:.5,wx:.9,wy:side*.25,wz:side*.38});
        flakes(46,1.7);quiet=1;wake();
      },
      // Slide in from somewhere else on the page.
      enter(x,y){entry={x,y,t:0};wake();},
      // Show this pack now, before the page paints without it.
      draw(){step(.001);},
      stack(left){cards=min(15,left);riseTo=1;wake();},
      // Only the cards, for a pack that was torn without the table.
      join(left,jester){
        packOn=false;gone=2;map.value=s.backs[jester?1:0];
        cards=min(15,left);rise=riseTo=1;shadow.dark.value=.62;wake();
      },
      shine(colours,strength){light.start(colours,strength);if(strength>.6)motes.burst(P.set(0,0,-.05*unit),strength===1?70:34,1.9*unit,colours[0],.03*unit,-.5*unit,.6);quiet=max(quiet,1);wake();},
      dim(){light.group.visible=false;wake();},
      close(){
        if(closed)return;
        closed=true;cancelAnimationFrame(frame);
        s.canvas.removeEventListener("webglcontextlost",onLost);
        s.canvas.remove();
        if(s.busy===self)s.busy=null;
      }
    };
    return self;
  }

  // Every pack at once. The caller runs the clock and calls frame().
  function pour(host){
    const s=built,{renderer,time,pixels}=s,g=s.pour,{camera,deck,face,look,motes,rings}=g;
    if(s.busy)s.busy.close();
    s.canvas.className="uv-table3d";
    host.prepend(s.canvas);
    g.sheets();
    let W=0,H=0,wide=1,reach=8,closed=false,gone=false,trauma=0,push=0,heat=0,struck=false,emberAt=0,starOn=false,used=0,home=0,homeTo=0;
    const M=new T.Matrix4(),E=new T.Euler(),P=new T.Vector3(),S=new T.Vector3(),V=new T.Vector3(),hidden=new T.Matrix4().makeScale(0,0,0);
    const mouth=new T.Vector3(0,.25,1.2),packs=[],cards=[],flying=new Set();
    motes.clear();
    for(let i=0;i<CARDS;i++)deck.setMatrixAt(i,hidden);
    for(const w of g.wraps)w.body.visible=w.strip.visible=false;
    for(const r of rings)r.m.visible=false;
    g.jet.value=0;g.base.value=0;g.veil.dark.value=0;g.white.dark.value=0;g.blast.m.visible=g.halo.m.visible=false;
    deck.count=0;
    const onLost=event=>{event.preventDefault();gone=true;forget(s);};
    s.canvas.addEventListener("webglcontextlost",onLost);
    function resize(){
      const w=host.clientWidth,h=host.clientHeight;
      if(!w || !h || w===W && h===H)return;
      W=w;H=h;wide=w/h;
      const d=density(w,h,min(1.75,(devicePixelRatio||1)*1.2));
      renderer.setPixelRatio(d);renderer.setSize(w,h,false);
      camera.aspect=wide;camera.fov=36;camera.updateProjectionMatrix();
      pixels.value=h*d/2/Math.tan(18*PI/180);
      reach=clamp(5.1*wide,3.4,11);
    }
    resize();
    // --- the heap: how high the loot has piled up on each patch of floor.
    const COLS=56,ROWS=26,DEEP=[-5,4.4],heap=new Float32Array(COLS*ROWS);
    const cellX=x=>clamp((x/reach+1)/2*COLS,0,COLS-1.001),cellZ=z=>clamp((z-DEEP[0])/(DEEP[1]-DEEP[0])*ROWS,0,ROWS-1.001);
    function level(x,z){
      const a=cellX(x),b=cellZ(z),i=a|0,j=b|0,u=a-i,v=b-j,at=(m,n)=>heap[min(ROWS-1,n)*COLS+min(COLS-1,m)];
      return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
    }
    function raise(x,z,amount){
      // Leave a hollow at the mouth so the fountain is never buried.
      const cw=2*reach/COLS,cd=(DEEP[1]-DEEP[0])/ROWS,a=cellX(x)|0,b=cellZ(z)|0;
      for(let j=max(0,b-4);j<=min(ROWS-1,b+4);j++)for(let i=max(0,a-5);i<=min(COLS-1,a+5);i++){
        const dx=(i-a)*cw,dz=(j-b)*cd,px=(i/COLS*2-1)*reach,pz=DEEP[0]+j*cd,hollow=.25+.75*smooth(.6,2.6,hypot(px-mouth.x,pz-mouth.z));
        const n=j*COLS+i;heap[n]=min(2.3,heap[n]+amount*hollow*exp(-(dx*dx+dz*dz)*.75));
      }
    }
    // Lie on the heap, leaning towards the camera so the print can be read.
    const N=new T.Vector3(),A=new T.Vector3(),B=new T.Vector3(),basis=new T.Matrix4();
    function rest(x,z,yaw,lean){
      const e=.5,sx=(level(x+e,z)-level(x-e,z))/(2*e),sz=(level(x,z+e)-level(x,z-e))/(2*e);
      N.set(-sx*.8+between(-.16,.16),1,-sz*.8+lean+between(-.12,.12)).normalize();
      A.set(cos(yaw),0,sin(yaw));B.crossVectors(N,A).normalize();A.crossVectors(B,N).normalize();
      return new T.Quaternion().setFromRotationMatrix(basis.makeBasis(A,B,N));
    }
    function light3(i,dim,glow){look.array[i*3+1]=dim;look.array[i*3+2]=glow;look.needsUpdate=true;}

    // --- wrappers. Tumbling pieces are simple bodies that settle on the heap.
    function piece(mesh,scale,flatten){return {mesh,scale,p:new T.Vector3(),v:new T.Vector3(),q:new T.Quaternion(),w:new T.Vector3(),done:false,flatten};}
    const spin=new T.Quaternion();
    function rotate(q,w,dt){const a=hypot(w.x,w.y,w.z)*dt;if(a>1e-5){V.copy(w).normalize();spin.setFromAxisAngle(V,a);q.premultiply(spin);}}
    function poseMesh(b){
      b.mesh.position.copy(b.p);b.mesh.quaternion.copy(b.q);b.mesh.scale.setScalar(b.scale);
      s.aim(b.mesh,b.scale);
    }
    function build(ids){
      const n=ids.length,size=1.95;
      ids.forEach((id,i)=>{
        const w=g.wrap(i),k=i-(n-1)/2,row=i%2,out=n>1?k/((n-1)/2):0,spread=min(reach*.62,n*.36);
        w.dress(s.skins.get(id));
        w.u.tear.value.set(0,1,0);w.u.open.value=0;w.u.heat.value=0;w.u.shade.value=1;w.u.toward.value=1;w.strip.material.uniforms.loose.value=0;
        const at=new T.Vector3(out*spread,1.22+between(0,.08)+(1-abs(out))*.28,mouth.z-.75-(1-out*out)*.2+abs(out)*.75+row*.18);
        const facing=new T.Quaternion().setFromEuler(E.set(-.34+between(-.05,.05),-out*.42+between(-.06,.06),-out*.2+between(-.07,.07)));
        packs.push({w,size,body:piece(w.body,size),strip:piece(w.strip,size),at,facing,from:new T.Vector3((k<0?-1:1)*reach*between(1.05,1.35),between(3.5,6.5),between(1,4)),
          turn:new T.Vector3(between(-5,5),between(-6,6),between(-5,5)),delay:.04+.62*(abs(k)*2/max(6,n)*.55+i/max(6,n)*.45),landed:false,seed:random()*9});
      });
      return packs;
    }
    let landing=null;
    // Packs land one by one, then strain against the light underneath.
    function windup(clock,length){
      const strain=clamp((clock-.62)/(length-.62)),squeeze=smooth(length-.16,length-.02,clock);
      homeTo=0;g.base.value=smooth(0,.35,clock);
      g.jet.value=.12+1.15*strain**2;heat=strain;
      g.blast.m.visible=strain>0;g.blast.u.power.value=.95*strain**1.7;g.blast.u.spin.value=clock*.13;
      trauma=max(trauma,.34*strain**3);push=.9*smooth(0,1,strain);
      for(const p of packs){
        const k=clamp((clock-p.delay)/.36),b=p.body;
        p.w.body.visible=p.w.strip.visible=k>0;
        if(!k)continue;
        const e=1-(1-k)**2.4,shake=.05*strain**2;
        b.p.lerpVectors(p.from,p.at,e);b.p.y+=sin(PI*k)*.9+.12*exp(-max(0,clock-p.delay-.36)*9)*abs(sin((clock-p.delay)*17))*(k===1?1:0);
        b.p.x+=sin(clock*71+p.seed)*shake;b.p.y+=cos(clock*63+p.seed*2)*shake+.34*strain**3-.2*squeeze;b.p.z+=sin(clock*57+p.seed)*shake;
        E.set(p.turn.x*(1-e),p.turn.y*(1-e),p.turn.z*(1-e)+sin(clock*57+p.seed)*.035*strain);
        b.q.copy(p.facing).multiply(spin.setFromEuler(E));
        p.w.u.heat.value=.95*strain**2;
        // The seams start to go just before the burst.
        p.w.u.tear.value.x=.42*smooth(length-.34,length,clock);
        poseMesh(b);
        p.w.strip.position.copy(b.p);p.w.strip.quaternion.copy(b.q);p.w.strip.scale.setScalar(b.scale);s.aim(p.w.strip,b.scale);
        if(k===1 && !p.landed){
          p.landed=true;landing?.(b.p.x/reach);
          for(let i=0;i<5;i++)motes.spark(b.p.x+between(-.7,.7),.1,b.p.z+.4,between(-1.6,1.6),between(.3,1.6),between(0,1.5),between(.3,.7),between(.05,.12),-1,"#d99a55");
        }
      }
      if(strain>.1 && random()<strain*1.2)motes.spark(between(-2.6,2.6),.3,mouth.z,between(-1,1),between(3,9)*strain,between(-1,1.5),between(.4,1),between(.08,.2),-.6,random()<.5?"#ffb54a":"#ffe2a0");
    }
    function burst(){
      struck=true;trauma=1;push=-1.5;homeTo=1;g.white.dark.value=.86;
      g.blast.u.flashAt.value=0;
      ring(P.set(0,1.4,mouth.z),17,"#ffd287",.62);ring(P.set(0,.8,mouth.z),10,"#fff1d6",.42);
      for(const p of packs){
        const {body,strip,w}=p,a=p.at.x/reach;
        w.u.open.value=1;w.u.heat.value=1;w.u.tear.value.x=1;
        for(const [b,power] of [[body,1],[strip,1.25]]){
          b.p.copy(p.at);b.q.copy(p.facing);
          b.v.set((a*9+between(-3.4,3.4))*power,between(8,15.5)*power,between(-5.5,6.5)*power);
          b.w.set(between(-8,8),between(-8,8),between(-9,9));b.done=false;
        }
      }
      spout(260,1.25);
    }
    function spout(n,power=1){
      for(let i=0;i<n;i++)motes.spark(mouth.x+between(-.3,.3),mouth.y+.2,mouth.z+between(-.3,.3),between(-5,5)*power,between(8,21)*power,between(-4,5)*power,between(.45,1.1),between(.1,.3),-5,["#ffb54a","#ffe2a0","#ff7a2c"][i%3]);
    }
    function ring(at,size,hex,life){
      const r=rings.reduce((a,b)=>a.u.age.value>b.u.age.value?a:b);
      r.m.position.copy(at);r.m.quaternion.copy(camera.quaternion);r.m.scale.setScalar(size);r.u.ink.value.set(hex);r.u.age.value=0;r.life=life;r.m.visible=true;
    }

    // --- cards. Each knows where it will lie before it comes down.
    const free=[];
    function slot(front,back,foil){
      const i=free.pop() ?? (used<CARDS?used++:-1);
      if(i<0)return -1;
      deck.count=used;
      face.array[i*2]=front;face.array[i*2+1]=back;face.needsUpdate=true;
      look.array[i*3]=foil;light3(i,1,0);
      return i;
    }
    function emit(front,back,foil){
      const i=slot(front,back,foil);
      if(i<0)return;
      const apex=between(3.6,8.8),vy=sqrt(2*GRAVITY*apex),flight=vy/GRAVITY*2;
      const tx=(random()+random()-1)*reach*1.02,tz=DEEP[0]+.4+(DEEP[1]-DEEP[0]-.8)*(random()*.55+random()*.45);
      const c={i,p:new T.Vector3(mouth.x+between(-.3,.3),mouth.y,mouth.z+between(-.25,.25)),v:new T.Vector3((tx-mouth.x)/flight,vy,(tz-mouth.z)/flight),
        q:new T.Quaternion().setFromEuler(E.set(between(-3,3),between(-3,3),between(-3,3))),w:new T.Vector3(between(-9,9),between(-10,10),between(-7,7)),
        size:between(1.18,1.38),to:null,sway:random()*TAU,t:0,glow:1};
      flying.add(c);cards.push(c);
      return c;
    }
    function land(c){
      flying.delete(c);
      raise(c.p.x,c.p.z,.085);
      // Everything it covers falls a little further into shadow.
      for(const o of cards){
        if(o===c || flying.has(o))continue;
        const d=hypot(o.p.x-c.p.x,o.p.z-c.p.z);
        if(d<1.3){o.dim=max(.46,(o.dim??1)*(1-.1*(1-d/1.3)));light3(o.i,o.dim,0);}
      }
      c.dim=1;light3(c.i,1,0);
    }
    function moveCards(dt){
      for(const c of flying){
        c.t+=dt;
        c.v.y-=GRAVITY*dt;
        // Cards flutter on the way down instead of dropping like stones.
        if(c.v.y<0){c.v.y-=c.v.y*1.5*dt;c.p.x+=sin(c.t*5+c.sway)*.75*dt;c.p.z+=cos(c.t*4.2+c.sway)*.5*dt;}
        c.p.addScaledVector(c.v,dt);
        if(abs(c.p.x)>reach*.97){c.p.x=clamp(c.p.x,-reach*.97,reach*.97);c.v.x*=-.4;}
        c.p.z=clamp(c.p.z,DEEP[0]-.5,5.2);
        const ground=level(c.p.x,c.p.z)+.05,gap=c.p.y-ground;
        if(c.v.y<0 && gap<2.6){
          c.to??=rest(c.p.x,c.p.z,between(-.95,.95)*between(.3,1),between(.3,.62));
          c.q.slerp(c.to,1-exp(-dt*(3+16*(1-clamp(gap/2.6))**2)));
        }else rotate(c.q,c.w,dt);
        if(c.size>1.42)c.size+=(1.36-c.size)*(1-exp(-6*dt));
        if(c.glow>0){c.glow=max(0,c.glow-dt*3.4);light3(c.i,1,c.glow);}
        const settle=N.set(0,0,1).applyQuaternion(c.q),lift=sqrt(max(0,1-settle.y*settle.y))*.5*c.size;
        if(c.v.y<0 && gap<=lift){
          c.p.y=ground+lift*.82;if(c.to)c.q.slerp(c.to,.75);
          if(!c.bounced && c.v.y<-8 && random()<.5){c.bounced=true;c.v.y*=-.2;c.v.x*=.5;c.v.z*=.5;self.landed?.(c.p.x/reach);}
          else{land(c);self.landed?.(c.p.x/reach);}
        }
        deck.setMatrixAt(c.i,M.compose(c.p,c.q,S.setScalar(c.size)));
      }
      if(flying.size)deck.instanceMatrix.needsUpdate=true;
    }
    function moveWraps(dt){
      for(const p of packs)for(const b of [p.body,p.strip]){
        if(b.done)continue;
        b.v.y-=GRAVITY*.8*dt;
        if(b.v.y<0)b.v.y-=b.v.y*2.1*dt;
        b.v.x*=1-.5*dt;b.v.z*=1-.5*dt;
        b.p.addScaledVector(b.v,dt);rotate(b.q,b.w,dt);
        b.p.x=clamp(b.p.x,-reach*1.05,reach*1.05);b.p.z=clamp(b.p.z,DEEP[0]-1,4.6);
        const ground=level(b.p.x,b.p.z)+.12;
        if(b.v.y<0 && b.p.y<ground+1.4){
          b.to??=rest(b.p.x,b.p.z,between(-1.3,1.3),.12);
          b.q.slerp(b.to,1-exp(-dt*9));
        }
        if(b.v.y<0 && b.p.y<=ground){b.done=true;b.p.y=ground;b.q.copy(b.to);if(b===p.body){raise(b.p.x,b.p.z,.05);p.w.u.shade.value=.5;self.landed?.(b.p.x/reach);}}
        poseMesh(b);
      }
    }

    // --- a big pull: the light is here, the print is the page's own.
    function slotPoint(sx,sy,depth,out=new T.Vector3()){
      out.set(sx/W*2-1,1-sy/H*2,.5).unproject(camera).sub(camera.position).normalize();
      return out.multiplyScalar(depth/V.set(0,0,-1).applyQuaternion(camera.quaternion).dot(out)).add(camera.position);
    }
    const perPixel=depth=>2*depth*Math.tan(camera.fov*PI/360)/H;
    const starAt=new T.Vector3();
    function star(x,y,colour,final){
      starOn=true;slotPoint(x,y,8,starAt);
      const u=g.halo.u;
      u.ink.value.set(colour);u.power.value=final?.82:.62;u.flashAt.value=0;
      g.halo.m.visible=true;g.halo.m.scale.setScalar(H*(final?2.5:2.1)*perPixel(8));
      trauma=min(1,trauma+(final?.75:.42));push=final?2.1:1;
      for(let i=0;i<(final?170:80);i++){
        const a=random()*TAU,v=between(3,13);
        motes.spark(starAt.x,starAt.y,starAt.z,cos(a)*v,sin(a)*v,between(-6,1.5),between(.4,1.1),between(.06,.2),-3,i%3?colour:"#ffffff");
      }
      // Loose cards are blown outwards, and the top of the heap jumps.
      const behind=slotPoint(x,y,camera.position.distanceTo(mouth)*.86,new T.Vector3());
      for(const c of flying){
        V.copy(c.p).sub(behind);const d=max(.8,V.length()),f=(final?15:9)/d;
        c.v.addScaledVector(V.normalize(),f);c.w.multiplyScalar(1.5);
      }
    }
    function toss(front,back,foil,x,y,pixelsHigh,roll){
      const i=slot(front,back,foil);
      if(i<0)return null;
      const depth=9.5,p=slotPoint(x,y,depth),size=pixelsHigh*perPixel(depth)/1.5;
      const c={i,p,v:new T.Vector3(between(-3.4,3.4),between(3.5,5.5),between(-5,-2.5)),q:camera.quaternion.clone().multiply(spin.setFromEuler(E.set(0,0,-roll))),
        w:new T.Vector3(between(-1,1),between(-1,1),between(-2.6,2.6)),size,to:null,sway:random()*TAU,t:0,glow:0,big:true};
      flying.add(c);cards.push(c);
      return c;
    }
    let drawn=0;
    function frame(dt,calm=1){
      const now=performance.now();
      if(drawn && keepPace(now-drawn)){W=0;resize();}
      drawn=now;
      time.value+=dt;
      trauma=max(0,trauma-dt*1.7);push*=exp(-dt*(struck?2.1:0));home+=(homeTo-home)*(1-exp(-dt*1.6));
      g.white.dark.value*=exp(-dt*11);if(g.white.dark.value<.004)g.white.dark.value=0;
      g.flash.visible=g.white.dark.value>0;
      if(struck){
        moveWraps(dt*calm);moveCards(dt*calm);
        const u=g.blast.u;u.flashAt.value+=dt;u.spin.value+=dt*.12;
        g.blast.m.visible=u.power.value>.01;
      }
      g.halo.u.flashAt.value+=dt;g.halo.u.spin.value+=dt*.3;
      const dark=starOn?.62:0;
      g.veil.dark.value+=(dark-g.veil.dark.value)*(1-exp(-dt*14));g.cover.visible=g.veil.dark.value>.01;
      if(!starOn && g.halo.m.visible){g.halo.u.power.value*=exp(-dt*11);if(g.halo.u.power.value<.02)g.halo.m.visible=false;}
      for(const r of rings)if(r.m.visible){r.u.age.value+=dt/r.life;if(r.u.age.value>=1)r.m.visible=false;}
      // --- the camera drifts, kicks and leans in.
      const t=time.value,shake=trauma*trauma*.3,z=15.4-push+home*1.1,y=9.4-push*.45+home*.9;
      camera.position.set(sin(t*.33)*.35+sin(t*71)*shake,y+cos(t*.29)*.12+sin(t*83+1.7)*shake,z);
      camera.lookAt(P.set(sin(t*.21)*.12,2.75+home*.15,0));camera.rotateZ(sin(t*64+.6)*shake*.05);camera.updateMatrixWorld();
      g.blast.m.position.set(0,1,mouth.z-1.6);g.blast.m.quaternion.copy(camera.quaternion);g.blast.m.scale.setScalar(19);
      if(g.halo.m.visible){g.halo.m.position.copy(starAt);g.halo.m.quaternion.copy(camera.quaternion);}
      motes.upload();
      renderer.render(g.scene,camera);
    }
    const self=s.busy={canvas:s.canvas,resize,build,windup,burst,spout,emit,star,toss,frame,flying,
      get lost(){return gone;},get airborne(){return flying.size;},
      onLand(f){landing=f;},landed:null,room:LAYERS-2,
      print:(n,paint)=>g.layer(n+2,paint),
      reface(c,front){face.array[c.i*2]=front;face.needsUpdate=true;},
      starOff(){starOn=false;},
      // How hard the fountain runs, from 0 to 1.
      jet(k){g.jet.value=.1+.95*k;g.blast.u.power.value=.62*k;},
      // Where a card is on screen: x, y, height in pixels, and its roll.
      seen(c){
        P.copy(c.p).project(camera);
        const depth=-V.copy(c.p).applyMatrix4(camera.matrixWorldInverse).z;
        return {x:(P.x+1)/2*W,y:(1-P.y)/2*H,high:c.size*1.5/perPixel(depth)};
      },
      show(c,on){S.setScalar(on?c.size:0);deck.setMatrixAt(c.i,on?M.compose(c.p,c.q,S):hidden);deck.instanceMatrix.needsUpdate=true;},
      mouth(){P.copy(mouth).project(camera);return [(P.x+1)/2*W,(1-P.y)/2*H];},
      close(){
        if(closed)return;
        closed=true;s.canvas.removeEventListener("webglcontextlost",onLost);s.canvas.remove();
        if(s.busy===self)s.busy=null;
      }
    };
    return self;
  }

  // The first drawing is only finished once the driver has built its shaders.
  // Whoever asks the graphics card for something before that waits, frozen.
  async function settled(gl){
    const done=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0),end=performance.now()+4000;
    if(!done)return;
    gl.flush();
    while(!gl.isContextLost() && performance.now()<end && gl.getSyncParameter(done,gl.SYNC_STATUS)!==gl.SIGNALED)
      await new Promise(next=>setTimeout(next,16));
    gl.deleteSync(done);
  }
  // Draw everything once at a tiny size, so no shader is built during play.
  async function warm(options,everything){
    const s=await prepare(options);
    const want=everything?2:1;
    if((s.warm||0)>=want || s.busy)return s;
    const first=s.warm||0;s.warm=want;
    const scenes=[s.single,...(everything?[s.pour]:[])].slice(first);
    for(const part of scenes){
      if(part===s.pour){part.wrap(0);part.sheets();}
      const seen=new Map(),looks=[];
      part.scene.traverse(o=>{seen.set(o,o.visible);o.visible=true;});
      const any=s.skins.values().next().value;
      if(any)for(const w of part.pack?[part.pack]:part.wraps)w.dress(any);
      await s.renderer.compileAsync(part.scene,part.camera);
      if(built===s && !s.busy){s.renderer.setPixelRatio(1);s.renderer.setSize(64,36,false);s.renderer.render(part.scene,part.camera);}
      for(const [o,v] of seen)if(o!==part.scene)o.visible=v;
      await settled(s.gl);
      if(part===s.single)s.warmed=true;
    }
    return s;
  }
  // Free the pictures, which are nearly all of the memory. The shaders and the
  // table stay, so the next pack only has to load its own wrapper.
  function rest(){
    const s=built;
    if(!s || s.busy || lost(s))return false;
    for(const t of s.prints.values())Promise.resolve(t).then(t=>t.dispose()).catch(()=>{});
    s.prints.clear();s.skins.clear();s.pour.drop();
    s.renderer.setPixelRatio(1);s.renderer.setSize(1,1,false);
    return true;
  }
  // Free the graphics memory. The next pack builds the table again.
  function release(){
    if(built?.busy)return false;
    const old=shared;shared=null;built=null;
    old?.then(s=>{s.canvas.remove();s.pour.drop();s.renderer.dispose();s.renderer.forceContextLoss();}).catch(()=>{});
    return true;
  }
  return {prepare,warm,settled,single,pour,rest,release,
    get warmed(){return !!built?.warmed;},
    get ready(){return !!built && !lost(built) && !pace.crawls;},
    has:(id,images)=>{const k=built?.skins.get(id);return !!k && (!images || images.length===k.images.length && images.every((img,i)=>img===k.images[i]));},
    skin:async(id,images,grade)=>(await prepare()).skin(id,images,grade)};
})();
