// A boss as the game's own 3D model. It has the same controls as the picture
// figure in arbiter.js. `model` is the packed model, `plan` what is special
// about this boss: his parts, moves, size, light and the colour of his fire.
window.SSEBossModel=async(kit,model,plan)=>{
  const {T,time,texture,picture,plane,spark,burst,VIEW,EYE,HITS,renderer}=kit,art=window.SSERaidArbiter,{meta,sheets,data}=model;
  const {PI,sin,cos,exp,min,max,random,hypot,abs,sqrt,floor}=Math,clamp=(v,a=0,b=1)=>min(b,max(a,v)),between=(a,b)=>a+(b-a)*random();
  const step=(a,b,v)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k);};
  // A covered window draws no pictures, so there a timer goes on.
  const breath=()=>new Promise(ok=>{requestAnimationFrame(ok);setTimeout(ok,120);}),HOT=plan.spark,FPS=30,UV=meta.uv||1;

  // --- the packed model
  const bytes=(()=>{
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data);
    const s=atob(data),b=new Uint8Array(s.length);for(let i=0;i<b.length;i++)b[i]=s.charCodeAt(i);return b;})().buffer;
  const BONES=meta.names.length,POINTS=meta.count,SCALE=meta.scale,view_=(Kind,at,n)=>new Kind(bytes,at,n);
  const parents=view_(Int16Array,meta.parents,BONES),binds=view_(Float32Array,meta.binds,BONES*12);
  const pos=view_(Int16Array,meta.at.pos,POINTS*4),nor=view_(Int8Array,meta.at.normal,POINTS*4),uvs=view_(Int16Array,meta.at.uv,POINTS*2);
  const boneOf=view_(Uint16Array,meta.at.bones,POINTS*4),weightOf=view_(Uint8Array,meta.at.weights,POINTS*4);
  const bone=name=>meta.names.indexOf(name),CHEST=bone("body:chest_jntBnd"),HAND=bone(plan.hand),BLADE=plan.weapon?bone(plan.weapon+":root_jntBnd"):-1;
  // The weapon is the last piece. Without one, the hand leaves the trail.
  const [bladeFrom,bladeTo]=meta.pieces.find(p=>p.name===plan.weapon)?.vertex ?? [POINTS,POINTS];
  const clips=Object.fromEntries(Object.entries(meta.clips).map(([name,c])=>[name,{frames:c.frames,length:(c.frames-1)/FPS,
    rest:Float32Array.from(view_(Int16Array,c.rest,BONES*4),v=>v/32767),low:view_(Float32Array,c.low,BONES*3),span:view_(Float32Array,c.span,BONES*3),
    turn:view_(Uint16Array,...c.turn),turns:view_(Int16Array,c.turns,c.frames*c.turn[1]*4),slide:view_(Uint16Array,...c.slide),slides:view_(Uint16Array,c.slides,c.frames*c.slide[1]*3)}]));

  // --- pictures. One a frame, so the page keeps moving while they load.
  const [room,noise]=(await Promise.all([plan.room??art.room,art.noise].map(picture))).map(i=>texture(i));
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  // These are large. Unpacked off the page's own thread, they no longer freeze it.
  const unpacked=async src=>{
    try{
      const at=src.indexOf(","),kind=src.slice(5,src.indexOf(";")),s=src.slice(at+1);
      const raw=Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
      return await createImageBitmap(new Blob([raw],{type:kind}),{premultiplyAlpha:"none",colorSpaceConversion:"none"});
    }catch{return picture(src);}
  };
  const skins=await Promise.all(sheets.map(async s=>({name:s.name,holes:s.holes,maps:await Promise.all([s.colour,s.surface,s.extra].map(unpacked))})));
  for(const s of skins)for(const [i,image] of s.maps.entries()){
    const t=s.maps[i]=texture(image);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=i<2?4:1;
    renderer.initTexture(t);
    // The graphics card has its own copy now.
    image.close?.();
    await breath();
  }

  // --- the skeleton: one row per joint
  const rows=new Float32Array(BONES*12),world=new Float32Array(BONES*12),skin=new Float32Array(BONES*12);
  const rig=new T.DataTexture(rows,3,BONES,T.RGBAFormat,T.FloatType);rig.needsUpdate=true;
  const Q=new Float32Array(BONES*4),P=new Float32Array(BONES*3),fromQ=new Float32Array(BONES*4),fromP=new Float32Array(BONES*3);
  function sample(clip,seconds){
    const f=clamp(seconds*FPS,0,clip.frames-1),a=min(clip.frames-2,floor(f)),k=f-a,{turn,turns,slide,slides,low,span}=clip;
    Q.set(clip.rest);P.set(low);
    let i=a*turn.length*4,j=i+turn.length*4;
    for(let n=0;n<turn.length;n++,i+=4,j+=4){
      const x=turns[i]+(turns[j]-turns[i])*k,y=turns[i+1]+(turns[j+1]-turns[i+1])*k,z=turns[i+2]+(turns[j+2]-turns[i+2])*k,w=turns[i+3]+(turns[j+3]-turns[i+3])*k,l=1/(sqrt(x*x+y*y+z*z+w*w)||1),b=turn[n]*4;
      Q[b]=x*l;Q[b+1]=y*l;Q[b+2]=z*l;Q[b+3]=w*l;
    }
    i=a*slide.length*3;j=i+slide.length*3;
    for(let n=0;n<slide.length;n++,i+=3,j+=3){const b=slide[n]*3;for(let c=0;c<3;c++)P[b+c]=low[b+c]+span[b+c]*(slides[i+c]+(slides[j+c]-slides[i+c])*k)/65535;}
  }
  // Mix with the pose the last move ended in.
  function mixFrom(k){
    for(let b=0;b<BONES*4;b+=4){
      const s=Q[b]*fromQ[b]+Q[b+1]*fromQ[b+1]+Q[b+2]*fromQ[b+2]+Q[b+3]*fromQ[b+3]<0?-1:1,m=(1-k)*s;
      const x=fromQ[b]*m+Q[b]*k,y=fromQ[b+1]*m+Q[b+1]*k,z=fromQ[b+2]*m+Q[b+2]*k,w=fromQ[b+3]*m+Q[b+3]*k,l=1/(sqrt(x*x+y*y+z*z+w*w)||1);
      Q[b]=x*l;Q[b+1]=y*l;Q[b+2]=z*l;Q[b+3]=w*l;
    }
    for(let b=0;b<BONES*3;b++)P[b]=fromP[b]+(P[b]-fromP[b])*k;
  }
  // Lay a flinch over whatever the body is doing: only its change from its
  // own first frame is added.
  function lay(clip,seconds,power){
    const f=clamp(seconds*FPS,0,clip.frames-1),a=min(clip.frames-2,floor(f)),k=f-a,{turn,turns,rest}=clip;
    let i=a*turn.length*4,j=i+turn.length*4;
    for(let n=0;n<turn.length;n++,i+=4,j+=4){
      const b=turn[n]*4,x=(turns[i]+(turns[j]-turns[i])*k)/32767,y=(turns[i+1]+(turns[j+1]-turns[i+1])*k)/32767,z=(turns[i+2]+(turns[j+2]-turns[i+2])*k)/32767,w=(turns[i+3]+(turns[j+3]-turns[i+3])*k)/32767;
      const X=-rest[b],Y=-rest[b+1],Z=-rest[b+2],W=rest[b+3];
      let dx=W*x+X*w+Y*z-Z*y,dy=W*y-X*z+Y*w+Z*x,dz=W*z+X*y-Y*x+Z*w,dw=W*w-X*x-Y*y-Z*z;
      const s=dw<0?-power:power;dx*=s;dy*=s;dz*=s;dw=max(.05,1-power+dw*s);
      const p=Q[b],q=Q[b+1],r=Q[b+2],o=Q[b+3],nx=o*dx+p*dw+q*dz-r*dy,ny=o*dy-p*dz+q*dw+r*dx,nz=o*dz+p*dy-q*dx+r*dw,nw=o*dw-p*dx-q*dy-r*dz,l=1/(sqrt(nx*nx+ny*ny+nz*nz+nw*nw)||1);
      Q[b]=nx*l;Q[b+1]=ny*l;Q[b+2]=nz*l;Q[b+3]=nw*l;
    }
  }
  // Joint 0..2 turn, 3 place. A point is a row, so it goes on the left.
  function solve(){
    const L=new Float32Array(12);
    for(let b=0;b<BONES;b++){
      const q=b*4,x=Q[q],y=Q[q+1],z=Q[q+2],w=Q[q+3],s=b===BLADE?plan.weaponSize:1,o=b*12,p=parents[b]*12;
      L[0]=(1-2*(y*y+z*z))*s;L[1]=2*(x*y+w*z)*s;L[2]=2*(x*z-w*y)*s;
      L[3]=2*(x*y-w*z)*s;L[4]=(1-2*(x*x+z*z))*s;L[5]=2*(y*z+w*x)*s;
      L[6]=2*(x*z+w*y)*s;L[7]=2*(y*z-w*x)*s;L[8]=(1-2*(x*x+y*y))*s;
      L[9]=P[b*3];L[10]=P[b*3+1];L[11]=P[b*3+2];
      if(p<0)for(let i=0;i<12;i++)world[o+i]=L[i];
      else for(let r=0;r<12;r+=3)for(let c=0;c<3;c++)world[o+r+c]=L[r]*world[p+c]+L[r+1]*world[p+3+c]+L[r+2]*world[p+6+c]+(r===9?world[p+9+c]:0);
      for(let r=0;r<12;r+=3)for(let c=0;c<3;c++)skin[o+r+c]=binds[o+r]*world[o+c]+binds[o+r+1]*world[o+3+c]+binds[o+r+2]*world[o+6+c]+(r===9?world[o+9+c]:0);
      for(let c=0;c<3;c++){rows[o+c*4]=skin[o+c];rows[o+c*4+1]=skin[o+3+c];rows[o+c*4+2]=skin[o+6+c];rows[o+c*4+3]=skin[o+9+c];}
    }
    rig.needsUpdate=true;
  }
  // Where one point of the model is now. The game's up is -z and its front -y.
  function point(v,out){
    const x=pos[v*4]/32767*SCALE,y=pos[v*4+1]/32767*SCALE,z=pos[v*4+2]/32767*SCALE;let a=0,b=0,c=0,sum=0;
    for(let i=v*4;i<v*4+4;i++){
      const w=weightOf[i];if(!w)continue;
      const o=boneOf[i]*12;sum+=w;
      a+=w*(x*skin[o]+y*skin[o+3]+z*skin[o+6]+skin[o+9]);b+=w*(x*skin[o+1]+y*skin[o+4]+z*skin[o+7]+skin[o+10]);c+=w*(x*skin[o+2]+y*skin[o+5]+z*skin[o+8]+skin[o+11]);
    }
    return out.set(a/sum,-c/sum,-b/sum).applyMatrix4(figure.matrixWorld);
  }
  const jointAt=(b,out)=>out.set(world[b*12+9],-world[b*12+11],-world[b*12+10]).applyMatrix4(figure.matrixWorld);

  // --- shared numbers
  const show=plan.show??{value:0},rage={value:0},wound={value:0},flash=plan.flash??{value:0},over={value:0},burn={value:0},fire={value:1},beat={value:0},origin={value:new T.Vector3()},view={value:new T.Vector3(0,0,EYE)};
  const spots={value:Array.from({length:HITS},()=>new T.Vector4(0,0,0,0))},heat={value:new T.Vector3()},common={time,noise:{value:noise},rig:{value:rig},show,rage,wound,flash,over,burn,fire,beat,origin,view,spots,heat,status:kit.status};
  const material=(uniforms,vertexShader,fragmentShader,extra)=>new T.ShaderMaterial({uniforms:{...common,...uniforms},vertexShader,fragmentShader,transparent:true,depthTest:false,depthWrite:false,...extra});
  const pose=`
    uniform highp sampler2D rig;attribute vec4 bones,weights;
    vec3 stand(vec3 p,inout vec3 n){
      vec4 a=vec4(0.),b=vec4(0.),c=vec4(0.);
      for(int i=0;i<4;i++){float w=weights[i];if(w<=0.)continue;int j=int(bones[i]+.5);a+=w*texelFetch(rig,ivec2(0,j),0);b+=w*texelFetch(rig,ivec2(1,j),0);c+=w*texelFetch(rig,ivec2(2,j),0);}
      float s=dot(weights,vec4(1.));vec4 q=vec4(p,1.);
      vec3 v=vec3(dot(a,q),dot(b,q),dot(c,q))/s;n=vec3(dot(a.xyz,n),-dot(c.xyz,n),-dot(b.xyz,n));
      return vec3(v.x,-v.z,-v.y);
    }`;
  // --- a real shadow from the main lamp, for a boss whose plan has `sun`. The
  // body is drawn once more from the lamp, only as depth. On a slow computer
  // the shadow fades out and that work stops.
  const SUN=plan.sun,sunCamera=SUN && new T.OrthographicCamera(-7.6,7.6,7.6,-7.6,1,34),shade=SUN && new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024)}),sunAt={value:new T.Matrix4()},sunOn={value:1};
  if(SUN){
    shade.texture.generateMipmaps=false;Object.assign(shade.depthTexture,{compareFunction:515,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    sunCamera.position.set(...SUN).normalize().multiplyScalar(17).add(new T.Vector3(0,-1.2,-1.4));sunCamera.lookAt(0,-1.2,-1.4);sunCamera.updateMatrixWorld(true);
    sunAt.value.makeTranslation(.5,.5,.5).multiply(new T.Matrix4().makeScale(.5,.5,.5)).multiply(sunCamera.projectionMatrix).multiply(sunCamera.matrixWorldInverse);
    Object.assign(common,{shade:{value:shade.depthTexture},sunAt,sunOn});
  }
  const sunLight=SUN?`uniform highp sampler2DShadow shade;uniform mat4 sunAt;uniform float sunOn;
    float sunny(vec3 p,vec3 n){
      vec3 q=(sunAt*vec4(p+n*.045,1.)).xyz;q.z-=.0012;float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.2832;vec2 u=vec2(cos(a),sin(a))*.0017,v=vec2(-u.y,u.x)*1.5;
      return mix(1.,(texture(shade,vec3(q.xy+u,q.z))+texture(shade,vec3(q.xy-u,q.z))+texture(shade,vec3(q.xy+v,q.z))+texture(shade,vec3(q.xy-v,q.z)))*.25,sunOn);
    }`:"";
  // His robe burns first, or it would stand like a sail over the fallen body.
  const robe=meta.pieces.find(p=>p.name===plan.cloth).vertex;
  const ashShape=`float ashAt(vec3 r,vec3 origin,sampler2D noise,float cloth){return (1.-.72*cloth)*(1.-exp(-1.9${plan.reach || ""}*max(0.,length((r-origin)*vec3(.0042,.0022,.0042))*.8+(texture2D(noise,(r.xz+r.y*vec2(.37,.61))*.006).r-.5)*.55+.1)));}`;

  const shape=new T.BufferGeometry(),hurt=new Uint8Array(POINTS),hurts=new T.BufferAttribute(hurt,1,true);hurts.setUsage(T.DynamicDrawUsage);
  shape.setAttribute("position",new T.BufferAttribute(pos,4,true));shape.setAttribute("normal",new T.BufferAttribute(nor,4,true));shape.setAttribute("uv",new T.BufferAttribute(uvs,2,true));
  shape.setAttribute("bones",new T.BufferAttribute(boneOf,4));shape.setAttribute("weights",new T.BufferAttribute(weightOf,4,true));shape.setAttribute("hurt",hurts);
  shape.setIndex(new T.BufferAttribute(view_(Uint32Array,meta.index,meta.indices),1));
  meta.shapes.forEach(([from,n],i)=>shape.addGroup(from,n,i));

  const vertex=`
    attribute float hurt;varying vec2 st;varying vec3 spot,nor,rest,way;varying float torn_,cloth;${pose}
    void main(){st=uv${UV===1?"":"*"+UV.toFixed(1)};rest=position*${SCALE.toFixed(1)};torn_=hurt;cloth=float(gl_VertexID>=${robe[0]}&&gl_VertexID<${robe[1]});way=normal;vec3 n=normal,p=stand(rest,n);vec4 w=modelMatrix*vec4(p,1.);spot=w.xyz;nor=mat3(modelMatrix)*n;gl_Position=projectionMatrix*viewMatrix*w;}`;
  // Without a colour of its own the fire stays as it is written here.
  const I=plan.ink?"blood":"",BLOOD=plan.ink?"vec3 blood(vec3 c){return "+plan.ink+";}":"";
  const surface=`
    varying vec2 st;varying vec3 spot,nor,rest,way;varying float torn_,cloth;
    uniform sampler2D colour,relief,extra,noise;uniform vec3 origin,view,heat;uniform vec4 spots[${HITS}];
    uniform float time,show,rage,wound,flash,over,burn,fire,beat,wing,flesh,holes;uniform vec4 status;${ashShape}${BLOOD}${sunLight}${SUN?"float sun_=1.;":""}
    // What a shiny surface would mirror: fire below and behind, cold air above.
    vec3 around(vec3 d,float rough){
      ${plan.around ?? ""}
      float y=d.y,soft=mix(5.,1.3,rough);
      vec3 c=${plan.mirror[0]}*pow(clamp(.3-.75*y,0.,1.),1.6)+vec3(.13,.15,.2)*smoothstep(-.3,1.,y);
      return c+${plan.mirror[1]}*pow(clamp(-d.z*.75+abs(d.x)*.35,0.,1.),soft)*.4;
    }
    float glint(vec3 n,vec3 v,vec3 l,float r){vec3 h=normalize(v+l);float a=r*r,a2=a*a,nh=max(0.,dot(n,h)),nv=max(.08,dot(n,v)),nl=max(0.,dot(n,l)),d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)/8.;
      return min(6.,a2/(3.14159*d*d)/(4.*(nv*(1.-k)+k)*(nl*(1.-k)+k)))*nl;}
    void main(){
      vec4 c=texture2D(colour,st,-.5);if(holes>.5&&c.a<.42)discard;
      float ash=1.;if(burn>0.){ash=ashAt(rest,origin,noise,cloth)-burn;if(ash<0.)discard;}
      vec3 look=normalize(view-spot),n=normalize(nor);if(dot(n,look)<0.)n=-n;
      vec3 s=texture2D(relief,st,-.4).rgb;vec4 e=texture2D(extra,st);
      // The picture's bumps, turned to follow the surface.
      vec2 b=s.xy*2.-1.;b.y=-b.y*-1.;
      vec3 q0=dFdx(spot),q1=dFdy(spot),p1=cross(q1,n),p0=cross(n,q0);vec2 s0=dFdx(st),s1=dFdy(st);
      vec3 t=p1*s0.x+p0*s1.x,u=p1*s0.y+p0*s1.y;float len=max(dot(t,t),dot(u,u));
      if(len>0.)n=normalize(n*sqrt(max(.05,1.-dot(b,b)))+(t*b.x+u*b.y)*inversesqrt(len)*1.15);
      vec3 base=pow(c.rgb,vec3(2.2));float rough=clamp(1.-s.z*.85,.16,1.),metal=e.g,ao=e.r;
      ${SUN?"{vec3 vx=dFdx(n),vy=dFdy(n);rough=sqrt(min(1.,rough*rough+min(.3,.9*(dot(vx,vx)+dot(vy,vy)))));}":""}
      // Wounds: glowing cracks where cards landed, and all over near the end.
      vec3 side=abs(way);vec2 g=(side.y>max(side.x,side.z)?rest.xz:side.x>side.z?rest.yz+40.:rest.xy+90.)*.0105;float grain=texture2D(noise,g*1.3).b,torn=clamp(torn_*1.1+smoothstep(.2+.75*texture2D(noise,g*.3).r,1.45,wound*1.2)*.5+over*.6,0.,1.),vein=0.,burnt=0.;
      if(torn>.02){float web=min(texture2D(noise,g+.37).g,texture2D(noise,g*2.1+.11).g*1.7),thick=.03+.12*torn;vein=(1.-smoothstep(thick*.15,thick,web))*smoothstep(.04,.4,torn);burnt=smoothstep(.1,.8,torn)*(1.-vein)*(.4+.4*grain);}
      base*=1.-.8*burnt;rough=mix(rough,.8,burnt);
      vec3 f0=mix(vec3(.045),${plan.metal},metal),body=base*(1.-metal);
      float nv=max(0.,dot(n,look)),edge=pow(1.-nv,4.),flick=fire*(.88+.12*sin(time*7.3)*sin(time*4.1+1.));
      // Fire below and in front, two hot lights behind, cold light from above.
      // It gets darker towards the floor, so the chest and face lead.
      float high=smoothstep(-6.5,1.5,spot.y);
      vec3 light=(vec3(.03,.034,.05)*(1.+n.y*.8)+vec3(.02,.006,.003))*(.4+.6*high),shine=vec3(0.);
      #define LAMP(at,ink,reach,wrap) {vec3 l=at-spot;float d2=dot(l,l);l*=inversesqrt(d2);vec3 i=ink/(1.+d2/reach);light+=i*max(0.,dot(n,l)*(1.-wrap)+wrap);shine+=i*glint(n,look,l,rough);}
      ${SUN?"float sun=sunny(spot,normalize(nor)*sign(dot(normalize(nor),look)));sun_=sun;":""}
      ${plan.lamps}
      LAMP(heat,${I}(vec3(3.,.75,.12))*${plan.heat}*(.4+.9*rage+2.*over)*flick*(1.-.6*metal),1.8,0.)
      for(int i=0;i<${HITS};i++){float w=spots[i].w;if(w>.01)LAMP(spots[i].xyz+vec3(0.,0.,.7),${I}(vec3(9.,4.1,1.3))*w,1.1,0.)}
      // Fire behind the thin wings shows through them.
      light+=wing*vec3(.62,.06,.02)*(.45+.6*rage+1.8*flash)*flick*(.4+.6*(1.-nv));
      light+=flesh*vec3(.1,.014,.005)*(1.-nv)*flick;
      vec3 k=body*light*ao+f0*shine*mix(ao,1.,.4)+around(reflect(-look,n),rough)*(f0+(max(vec3(1.-rough),f0)-f0)*edge)*ao*ao*(.75+.6*rage);
      ${plan.skin ?? ""}
      k+=${I}(vec3(1.5,.32,.05))*edge*(.04+.2*rage+flash*.5)*ao;
      // What burns inside: veins of the skin, the eyes, and the wounds.
      float pulse=.7+.3*sin(beat+rest.z*.02);
      k+=${I}(mix(vec3(1.5,.2,.015),vec3(2.6,1.05,.26),e.b))*e.b*(.55+1.7*rage+1.5*flash)*pulse*(1.-.5*metal)*(flesh>.5?1.6:wing>.5?.35:.7);
      ${plan.eyes}
      float hot=vein*(.8+.45*sin(beat+grain*9.)+.3*over+.5*rage);
      k+=${I}(mix(vec3(1.7,.2,.012),vec3(3.6,1.5,.34),clamp(vein*vein*torn*.85+over*.2,0.,1.)))*hot*(.4+.8*torn)+${I}(vec3(.55,.07,.006))*torn*torn*(.1+.5*over);
      // Far parts sink into the smoke.
      k=mix(k,${I}(vec3(.05,.012,.007))*(1.+rage+flash),smoothstep(-1.5,-9.,spot.z)*.55);
      k*=smoothstep(0.,.6,show);
      if(burn>0.)k=k*(1.-.9*smoothstep(.16,.02,ash))+${I}(vec3(4.5,1.35,.18))*exp(-ash*30.)+${I}(vec3(3.,2.,1.))*exp(-ash*110.);
      k=mix(k,status.rgb*(dot(k,vec3(.35,.45,.2))*2.+.02),status.a);
      k*=1.25;k=k*(2.51*k+.03)/(k*(2.43*k+.59)+.14);
      gl_FragColor=vec4(pow(clamp(k,0.,1.),vec3(1./2.2)),1.);
    }`;
  const figure=new T.Group(),hide=skins.map(s=>material({colour:{value:s.maps[0]},relief:{value:s.maps[1]},extra:{value:s.maps[2]},wing:{value:+(s.name===plan.wing)},flesh:{value:+plan.flesh.includes(s.name)},holes:{value:+s.holes}},vertex,surface,{side:T.DoubleSide,depthTest:true,depthWrite:true}));
  const mesh=new T.Mesh(shape,hide);mesh.frustumCulled=false;mesh.renderOrder=2;figure.add(mesh);

  let slow=0;
  const shadows=SUN && (()=>{
    const scene=new T.Scene(),hidden=skins.map(s=>new T.ShaderMaterial({uniforms:{rig:common.rig,colour:{value:s.maps[0]}},side:T.DoubleSide,
      vertexShader:`varying vec2 st;${pose}void main(){st=uv${UV===1?"":"*"+UV.toFixed(1)};vec3 n=normal;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(stand(position*${SCALE.toFixed(1)},n),1.);}`,
      fragmentShader:`varying vec2 st;uniform sampler2D colour;void main(){${s.holes?"if(texture2D(colour,st).a<.42)discard;":""}gl_FragColor=vec4(1.);}`}));
    const cast=new T.Mesh(shape,hidden);cast.frustumCulled=false;cast.matrixAutoUpdate=cast.matrixWorldAutoUpdate=false;scene.add(cast);
    return ()=>{const was=renderer.getRenderTarget();cast.matrixWorld.copy(mesh.matrixWorld);renderer.setRenderTarget(shade);renderer.clear();renderer.render(scene,sunCamera);renderer.setRenderTarget(was);};
  })();
  function castShadow(dt){
    if(!SUN)return;
    // More than a second of slow pictures turns it off for this fight.
    slow=clamp(slow+(dt>.027?dt:-dt*.5),0,1.3);
    const want=slow>1.2 || shadowOff || burn.value>0?0:1;if(slow>1.2)shadowOff=true;
    sunOn.value+=(want-sunOn.value)*(want?1:min(1,dt*5));
    if(sunOn.value>.02)shadows();else sunOn.value=0;
  }
  let shadowOff=false;

  // --- ash: points of the skin, set free when the burning edge reaches them
  const GRAINS=meta.grains.count,grainAt=view_(Uint32Array,meta.grains.vertex,GRAINS),BURN=1.15,pixels=kit.pixels,grains=new T.BufferGeometry();
  const pick=(list,n)=>{const out=new list.constructor(GRAINS*n);for(let i=0;i<GRAINS;i++)for(let c=0;c<n;c++)out[i*n+c]=list[grainAt[i]*n+c];return out;};
  grains.setAttribute("position",new T.BufferAttribute(pick(pos,4),4,true));grains.setAttribute("bones",new T.BufferAttribute(pick(boneOf,4),4));grains.setAttribute("weights",new T.BufferAttribute(pick(weightOf,4),4,true));
  const ink=view_(Uint8Array,meta.grains.colour,GRAINS*4).slice();
  for(let i=0;i<GRAINS;i++)ink[i*4+3]=grainAt[i]>=robe[0] && grainAt[i]<robe[1]?255:0;
  grains.setAttribute("ink",new T.BufferAttribute(ink,4,true));grains.setAttribute("luck",new T.BufferAttribute(Float32Array.from({length:GRAINS*3},random),3));
  const dust=new T.Points(grains,material({pixels},`
    attribute vec4 ink;attribute vec3 luck;varying vec4 tint;varying float hot;uniform float time,burn,pixels;uniform vec3 origin;uniform sampler2D noise;${pose}${ashShape}
    void main(){vec3 r=position*${SCALE.toFixed(1)};float age=(burn-ashAt(r,origin,noise,ink.w))*${BURN.toFixed(2)},life=.8+1.5*luck.x;
      if(age<=0.||age>life){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
      vec3 n=vec3(0.,0.,1.);vec4 w=modelMatrix*vec4(stand(r,n),1.);float k=age/life,e=age*age;vec2 wind=texture2D(noise,w.xy*.045+vec2(time*.05,-time*.08)).rb-.5;
      w.xyz+=vec3(wind.x*7.*e+(luck.y-.5)*1.4*age+1.3*e,(.6+2.6*luck.z)*e+wind.y*4.5*e,(luck.x-.35)*2.6*age);
      tint=vec4(ink.rgb,1.-smoothstep(.55,1.,k));hot=exp(-age*(2.2+3.*luck.y))+.55*step(.84,luck.z)*(1.-k);
      vec4 v=viewMatrix*w;gl_Position=projectionMatrix*v;gl_PointSize=min(20.,(.024+.06*luck.y*luck.y)*(1.-.45*k)*pixels/-v.z);}`,`
    varying vec4 tint;varying float hot;${BLOOD}void main(){vec2 q=gl_PointCoord-.5;float r=(abs(q.x)+abs(q.y))*(1.7+.5*sin(q.x*9.));if(r>1.)discard;
      gl_FragColor=vec4(mix(tint.rgb*.8+.05,${I}(vec3(1.,.42,.1)),min(1.,hot))+${I}(vec3(1.,.8,.45))*hot*hot*.8*exp(-r*3.),tint.a*(1.-r*r));}`));
  dust.frustumCulled=false;dust.renderOrder=2.4;dust.visible=false;figure.add(dust);

  // --- a trail of fire behind the blade
  const TRAIL=26,ribbon=new T.BufferGeometry(),ribbonAt=new Float32Array(TRAIL*6),ribbonUv=new Float32Array(TRAIL*4),ribbonIndex=[];
  for(let i=0;i<TRAIL;i++){ribbonUv.set([i/(TRAIL-1),0,i/(TRAIL-1),1],i*4);if(i)ribbonIndex.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1);}
  const ribbonSpots=new T.BufferAttribute(ribbonAt,3);ribbonSpots.setUsage(T.DynamicDrawUsage);
  ribbon.setAttribute("position",ribbonSpots);ribbon.setAttribute("uv",new T.BufferAttribute(ribbonUv,2));ribbon.setIndex(new T.BufferAttribute(new Uint16Array(ribbonIndex),1));
  const swing={value:0},trail=new T.Mesh(ribbon,material({swing},"varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",`varying vec2 st;uniform sampler2D noise;uniform float swing,time;${BLOOD}
    void main(){float a=texture2D(noise,vec2(st.x*.55-time*.7,st.y*.9+time*.2)).r,b=texture2D(noise,vec2(st.x*1.3-time*1.2,st.y*2.2)).b,age=st.x;
      float k=smoothstep(.34+.5*age,.8+.35*age,a*.62+b*.5+.22*st.y)*pow(1.-age,1.3)*smoothstep(0.,.55,st.y)*(1.-smoothstep(.97,1.,st.y));
      k+=pow(1.-age,2.2)*exp(-pow((st.y-.93)*16.,2.))*(.35+.6*b);
      gl_FragColor=vec4((1.-exp(-(vec3(1.9,.4,.035)*k+vec3(1.3,.62,.18)*k*k*k)*1.15))*swing,1.);${plan.ink?"gl_FragColor.rgb=blood(gl_FragColor.rgb);":""}}`,{blending:T.AdditiveBlending,side:T.DoubleSide}));
  trail.frustumCulled=false;trail.renderOrder=2.6;

  // --- the fire around him is the same as the picture figure's
  const {behind,front,haze,beams,waves,wave,lamp}=window.SSEArbiterFire(kit,material,plan.ink);
  const heart=lamp(plan.heart,5),group=new T.Group();heart.m.renderOrder=2.45;haze.renderOrder=1.8;
  group.add(behind,haze,figure,trail,beams,heart.m,front,...waves.map(w=>w.m));group.visible=false;

  // --- the moves
  const {attacks,speed,facing,steady}=plan;
  let move="idle",at=0,fade=1,fadeFor=.3,nextAttack=0,lastAttack="",lastKnock=-9,clock=0,roarAt=9,deadAt=-1,stage=0,goalRage=0,burst2=false,landed=true,beatAt=0,wide_=1.78,tip=0,mid=0,hurtNew=false,hurtAt=0,pull=0,tipSpeed=0,ribbonTime=0,calm=false;
  const flinches=[],aims=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),lastTip=new T.Vector3();let yaw=0;
  const S={};for(const n of ["back","lean","twist","roll"])S[n]={at:0,v:0};
  // An attack that hits the player: the moment in its move at which it does. In
  // a fight with such attacks he makes no others, so every swing counts.
  let blow=0,duel=false,held=false;
  function start(name,blend=.22){blow=0;fromQ.set(Q);fromP.set(P);move=name;at=0;fade=blend>0?0:1;fadeFor=blend;}
  // Calm, he only stands and breathes. Otherwise he lands and keeps attacking.
  function reset(rest=false){
    calm=rest;
    for(const s of Object.values(S))s.at=s.v=0;
    roarAt=9;deadAt=-1;burst2=false;stage=0;goalRage=0;flinches.length=aims.length=0;clock=0;lastKnock=-9;nextAttack=plan.waits;landed=calm;pull=1;
    rage.value=wound.value=flash.value=over.value=burn.value=swing.value=0;fire.value=1;show.value=0;
    for(const s of spots.value)s.set(0,0,0,0);for(const w of waves)w.m.visible=false;
    hurt.fill(0);hurts.clearUpdateRanges();hurts.needsUpdate=true;dust.visible=false;mesh.visible=haze.visible=true;
    if(calm)start("idle",0);else{start("land",0);at=plan.landFrom;}
    settle(0,time.value);lastTip.copy(point(tip,a));for(let i=0;i<TRAIL;i++)ribbonAt.set([a.x,a.y,a.z,a.x,a.y,a.z],i*6);
  }
  // Pull back a little when he is low or flies, so that he stays in sight.
  function settle(dt,t){
    const far=plan.far(move,at,step);
    pull+=(far-pull)*(dt?1-exp(-dt*(move==="death"?6:4.5)):1);
    const to=facing[move] ?? 0;yaw+=(to-yaw)*(dt?1-exp(-dt*(to?11:4)):1);
    figure.scale.setScalar(size);
    figure.position.set(.1*sin(t*.43),floorAt+(rise_+=((plan.lift?.(move,at) || pull*1.9)-rise_)*(dt && plan.lift?1-exp(-dt*5):1))+(deadAt>0?1.5*step(0,.7,deadAt):0),-1.2-pull*4.2+clamp(S.back.at*1.6,-2.4,.8));
    figure.rotation.set(clamp(S.lean.at,-.2,.2)-.02,yaw+clamp(S.twist.at,-.35,.35),clamp(S.roll.at,-.12,.12));
    group.updateMatrixWorld(true);
  }
  const SIZE=plan.size,FLOOR=plan.floor;
  let size=SIZE,floorAt=FLOOR,rise_=0;

  // Where cards land: a point of the skin that can be seen now, mostly the chest.
  function target(spread=1){
    jointAt(CHEST,c);let best=-1,score=-1;
    for(let n=0;n<46;n++){
      const v=grainAt[floor(random()*GRAINS)];if(v>=bladeFrom)continue;
      point(v,a);if(abs(a.x)>VIEW*.42*wide_ || a.y<-3.9 || a.y>4.2)continue;
      const x=(a.x-c.x)/(1.9*spread+.3),y=(a.y-c.y+.4)/(1.7*spread+.3),s=exp(-(x*x+y*y)*.5)+random()*.55;
      if(s>score){score=s;best=v;b.copy(a);}
    }
    if(best<0){best=grainAt[0];point(best,b);}
    // Take whatever is in front at that place.
    for(let n=0,i=floor(random()*GRAINS);n<900;n++){
      i=(i+13)%GRAINS;const v=grainAt[i];point(v,a);
      if(v<bladeFrom && a.z>b.z+.15 && abs(a.x-b.x)<.28 && abs(a.y-b.y)<.28){best=v;b.copy(a);}
    }
    const aim={vertex:best,part:"body",at:b.clone(),until:clock+1.4};aims.push(aim);return aim;
  }
  // A fresh wound glows, then cools to an ember that stays. Without that, a
  // long fight would cover all of him.
  const EMBER=88;let coolAt=0;
  function cool(dt){
    if((coolAt+=dt)<.1)return;
    const k=1-exp(-coolAt*.75);coolAt=0;
    for(let i=0;i<bladeFrom;i++)if(hurt[i]>EMBER)hurt[i]-=Math.ceil((hurt[i]-EMBER)*k);
    hurtNew=true;
  }
  function scar(v,reach,power){
    const x=pos[v*4],y=pos[v*4+1],z=pos[v*4+2],r=reach/SCALE*32767,r2=r*r;
    for(let i=0,j=0;i<bladeFrom;i++,j+=4){
      const dx=pos[j]-x,dy=pos[j+1]-y,dz=pos[j+2]-z,d=dx*dx+dy*dy+dz*dz;
      if(d<r2){const k=1-d/r2;hurt[i]=min(255,hurt[i]+(255-hurt[i])*power*k*k);}
    }
    hurtNew=true;
  }
  function strike(aim,power,slot){
    const v=aim.vertex ?? grainAt[0],heavy=power>1.6;let floored=false;point(v,a);aim.at.copy(a);
    spots.value[slot].set(a.x,a.y,a.z,min(1.7,.42*power));
    const side=clamp((a.x-c.x)*.35,-1,1),p=power*(heavy?1.5:.5);
    S.back.v-=1.5*p;S.twist.v+=side*-.9*p;S.lean.v-=.35*p*(a.y>c.y-.5?1:-.6);S.roll.v+=between(-.16,.16)*p;
    if(deadAt<0 && !steady.includes(move)){
      if(!flinches.length || flinches.at(-1).at>.16 || heavy)flinches.push({clip:clips[side>.35?"flinchR":side<-.35?"flinchL":"flinchB"],at:0,power:heavy?1.6:between(.45,.8)*min(1.3,power+.3)});
      if(flinches.length>3)flinches.shift();
    }
    if(heavy){
      wave(a,VIEW*1.5,.55,1.1,-.35,side*.12,4.3);wave(ground,VIEW*3.2,.95,.9,-1.32,0,1.8);
      if(deadAt<0 && power>2.2 && !blow && !steady.includes(move) && clock-lastKnock>3){lastKnock=clock;start("knock",.07);at=.1;floored=true;}
    }
    scar(v,17+8*power,min(.85,.3+.2*power));
    return floored;
  }
  const ground=new T.Vector3(.3,-3.4,.2);
  function roar(){
    roarAt=0;wave(ground,VIEW*3.8,1.1,1.2,-1.32,0,1.8);wave(ground,VIEW*2.6,.9,.8,-1.32,0,4.3);
    if(!steady.includes(move) && deadAt<0 && !blow){start("spread",.16);at=.18;nextAttack=2.2;}
    for(let i=0;i<90;i++)spark(between(-.62,.62)*VIEW*1.6,-VIEW*.52,between(-2,4),between(-1,1),between(3,9),0,between(.8,2),between(.1,.3),.3,HOT);
  }
  // Quiet: only take over how hurt the boss is, without a roar.
  function health(k,quiet=false){
    wound.value=1-k;goalRage=clamp(1.12-k*1.25);
    const now=k<.34?2:k<.67?1:0;
    if(!quiet && !calm && now>stage && deadAt<0 && show.value>.9){stage=now;roar();flash.value=max(flash.value,.45);return true;}
    stage=max(stage,now);return false;
  }
  function die(aim){
    deadAt=0;wound.value=1;roarAt=9;flinches.length=0;
    const v=aim.vertex ?? grainAt[0];origin.value.set(pos[v*4],pos[v*4+1],pos[v*4+2]).multiplyScalar(SCALE/32767);
    for(let i=0;i<7;i++)scar(target(1.6).vertex,between(30,55),.6);
    S.back.v-=4;S.lean.v-=1;
  }

  function frame(dt,t){
    clock+=dt;roarAt+=dt;hurtAt+=dt;if(deadAt<0)cool(dt);
    for(const s of Object.values(S)){s.v+=(-s.at*95-s.v*12)*dt;s.at+=s.v*dt;}
    for(const s of spots.value)s.w*=exp(-dt*7);
    for(const w of waves)if(w.m.visible){w.age.value+=dt/w.life;if(w.age.value>=1)w.m.visible=false;}
    rage.value+=(goalRage-rage.value)*min(1,dt*3);const r=rage.value;
    beatAt+=dt*(3.2+5*r);beat.value=beatAt;
    // Choose the next move.
    const clip=clips[move];at+=dt*(speed[move] ?? 1)*(move==="idle"?1:1+.12*r);
    // Held back: he slows down right before the hit, until a stun takes him out.
    if(blow && held && at>blow-.3)at=min(blow-.05,at-dt*(speed[move] ?? 1)*.85);
    if(blow && at>=blow)blow=0;
    if(move==="idle"){
      if(at>=clip.length)at%=clip.length;
      nextAttack-=dt;
      if(!calm && nextAttack<=0 && deadAt<0 && show.value>.9){if(duel){start("spread",.25);nextAttack=between(4,7);}
        else{const list=attacks.filter(n=>n!==lastAttack);lastAttack=list[floor(random()*list.length)];start(lastAttack,.12);nextAttack=between(.7,1.8)-.5*r;}
      }
    }else if(at>=clip.length-(move==="death"?0:.12)){
      if(move==="death")at=clip.length;else start("idle",move==="knock"?.45:move==="land"?.4:.25);
    }
    if(!landed && move==="land" && at>plan.lands){
      landed=true;S.lean.v+=1.2;wave(ground,VIEW*4,1.1,1.2,-1.32,0,1.8);wave(ground,VIEW*2.4,.8,.9,-1.32,0,4.3);flash.value=max(flash.value,.55);
      for(let i=0;i<110;i++){const q=random()*PI*2,s=between(3,11);spark(cos(q)*between(.2,1.6),-3.6,1+sin(q),cos(q)*s,between(1.5,8),sin(q)*s*.5,between(.6,1.6),between(.1,.32),-2.4,HOT);}
    }
    if(deadAt>=0){
      deadAt+=dt;if(move!=="death" && deadAt>.16)start("death",.1);
      over.value=deadAt<.42?step(0,.42,deadAt):max(0,1-(deadAt-.42)*1.1);
      if(deadAt>.42){
        if(!burst2){
          burst2=true;flash.value=.9;dust.visible=true;jointAt(CHEST,a);wave(a,VIEW*3.2,.8,.55,-.25,0,1.8);wave(ground,VIEW*4.4,1.25,1.1,-1.32,0,1.8);
          for(let n=0;n<7;n++)burst(target(1.4).at,70,12,HOT,.34);
        }
        burn.value=min(3.4,max(0,deadAt-.5)/BURN);fire.value=max(.35,1-(deadAt-.42)*.5);
        if(burn.value>1.02){mesh.visible=false;haze.visible=false;}
      }
    }
    // The pose: this move, what is left of the last one, and the flinches.
    sample(clips[move],at);
    if(fade<1){fade=min(1,fade+dt/fadeFor);mixFrom(fade*fade*(3-2*fade));}
    for(let i=flinches.length-1;i>=0;i--){const f=flinches[i];f.at+=dt*1.15;if(f.at>=f.clip.length)flinches.splice(i,1);else lay(f.clip,f.at,f.power);}
    solve();settle(dt,t);
    for(let i=aims.length-1;i>=0;i--)if(aims[i].until<clock)aims.splice(i,1);else point(aims[i].vertex,aims[i].at);
    if(hurtNew && hurtAt>.04){hurts.clearUpdateRanges();hurts.addUpdateRange(0,bladeFrom);hurts.needsUpdate=true;hurtNew=false;hurtAt=0;}
    // The blade: older places move down the ribbon.
    point(tip,a);point(mid,b);
    if(dt){
      const far=a.distanceTo(lastTip);if(far>4){for(let i=0;i<TRAIL;i++)ribbonAt.set([b.x,b.y,b.z,a.x,a.y,a.z],i*6);swing.value=tipSpeed=0;}
      else tipSpeed+=(far/dt-tipSpeed)*min(1,dt*18);
      lastTip.copy(a);ribbonTime+=dt;
      if(ribbonTime>1/75){ribbonTime=0;ribbonAt.copyWithin(6,0,(TRAIL-1)*6);}
      // The bright side is the tip.
      ribbonAt.set([b.x,b.y,b.z,a.x,a.y,a.z],0);ribbonSpots.needsUpdate=true;
      swing.value+=(clamp((tipSpeed-7.4)/21)*(move==="idle"||deadAt>=0?0:1)-swing.value)*min(1,dt*14);
      if(swing.value>.3 && random()<dt*70)spark(a.x,a.y,a.z,between(-1.5,1.5),between(-1,2),between(-1,1),between(.4,1),between(.08,.2),-1,HOT);
    }
    trail.visible=swing.value>.02;
    jointAt(CHEST,c);heat.value.copy(c).add(b.set(0,-.2,.9));heart.m.position.copy(c).add(b.set(0,-.35,.8));
    const in_=step(.1,1,show.value);heart.power.value=heart.strength*in_*(.3+.9*r+1.6*over.value)*(.8+.2*sin(beatAt))*(deadAt<.42?1:max(0,1-(deadAt-.42)*2.4));
    beams.visible=over.value>.01;if(beams.visible)beams.position.copy(c);
    view.value.copy(kit.camera.position);
    if(mesh.visible)castShadow(dt);
  }
  function fit(wide){
    wide_=wide;const k=clamp(wide/1.78,.72,1.1);size=SIZE*k;floorAt=FLOOR*k+.4*(1-k);
    for(const m of [behind,front])m.scale.set((VIEW*(EYE-m.position.z)/EYE)*max(1.6,wide)*1.12,m.userData.high,1);
    haze.scale.set(VIEW*max(1.8,wide)*1.3,VIEW*1.35,1);haze.position.z=-5;settle(0,time.value);
  }
  // Find the blade's tip and middle once, in the resting pose.
  sample(clips.idle,0);solve();figure.updateMatrixWorld(true);jointAt(HAND,b);
  if(BLADE<0){
    // The fingertip that reaches furthest, and the hand itself.
    const inHand=new Set([HAND]);for(let i=0;i<BONES;i++)if(inHand.has(parents[i]))inHand.add(i);
    let far=-1,near=1e9;for(let v=0;v<POINTS;v++)if(inHand.has(boneOf[v*4])){const d=point(v,a).distanceTo(b);if(d>far){far=d;tip=v;}if(d<near){near=d;mid=v;}}
  }else{let far=-1;for(let v=bladeFrom;v<bladeTo;v++){const d=point(v,a).distanceTo(b);if(d>far){far=d;tip=v;}}
    point(tip,c);c.lerp(b,.62);let near=1e9;for(let v=bladeFrom;v<bladeTo;v++){const d=point(v,a).distanceTo(c);if(d<near){near=d;mid=v;}}}
  return {group,room,shape:plan.shape??1280/660,real:true,show,flash,rage,reset,target,strike,roar,health,die,frame,fit,
    clips,facing,get move(){return move;},
    over,chest(out){return jointAt(CHEST,out);},
    ripple(){wave(ground,VIEW*4.2,1.2,1.2,-1.32,0,1.8);wave(ground,VIEW*2.6,.9,.9,-1.32,0,4.3);},
    // Begin a move at once, such as a change of shape.
    act(name,blend){landed=true;start(name,blend);nextAttack=plan.waits*.4;},
    // Attack number `n`, now. Tells how many seconds later it hits, and is
    // `swinging` until it does. A long move starts partway in. Or he is thrown
    // back by a blow.
    swing(n=0,hold=false){
      if(deadAt>=0 || steady.includes(move))return 0;
      const names=Object.keys(plan.hits),name=names[n%names.length],pace=(speed[name] ?? 1)*(1+.12*rage.value),lead=min(1.5,plan.hits[name]/pace);
      lastAttack=name;start(name,.16);at=plan.hits[name]-lead*pace;blow=plan.hits[name];held=hold;nextAttack=between(3,5);
      return lead;
    },
    // Seconds from the start of attack number `n` to its hit.
    lead(n=0){const names=Object.keys(plan.hits),name=names[n%names.length];return min(1.5,plan.hits[name]/((speed[name] ?? 1)*(1+.12*rage.value)));},
    // Let a held swing hit, or make it a swing that hits nobody.
    release(){held=false;},drop(){blow=0;held=false;},
    get swinging(){return blow>0;},duel(on){duel=on;},
    stagger(){if(deadAt<0){lastKnock=clock;start("knock",.07);at=.1;}},
    // For tests: hold one move at one moment.
    hold(name,seconds){start(name,0);at=seconds;nextAttack=99;},
    wake(on){if(on && SUN)shadows();dust.visible=beams.visible=trail.visible=on;for(const w of waves){w.m.visible=on;w.age.value=.5;}burn.value=on?.4:0;},
    get dying(){return deadAt>=0;}};
};
