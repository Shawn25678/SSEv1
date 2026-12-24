// The Arbiter of Ash for the raid stage: the official picture as a jointed
// 3D figure with relief, real lights, wounds that stay, fire and an ash death.
// The fire around him, also used by arbiter-model.js. `material` adds the
// shared numbers to a shader.
// `ink` is a GLSL colour made from c, for a boss whose fire is not orange.
window.SSEArbiterFire=({T,plane,VIEW},plainMaterial,ink)=>{
  const material=ink?(uniforms,vertex,fragment,extra)=>plainMaterial(uniforms,vertex,fragment.replace(/void main\(\)\{/,"vec3 ink(vec3 c){return "+ink+";}\nvoid main(){").replace(/\}\s*$/,"gl_FragColor.rgb=ink(gl_FragColor.rgb);}"),extra):plainMaterial;
  // --- fire and light around the figure
  const flat="varying vec2 st;varying vec3 spot;void main(){st=uv;vec4 w=modelMatrix*vec4(position,1.);spot=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}";
  const flames=(order,z,seed,strength,high)=>{
    const m=new T.Mesh(plane,material({seed:{value:seed},strength:{value:strength}},flat,`varying vec2 st;varying vec3 spot;uniform sampler2D noise;uniform float time,show,rage,fire,flash,seed,strength,over;
      void main(){vec2 p=vec2(spot.x*.085+seed,spot.y*.075);
        vec2 bend=texture2D(noise,p*1.3-vec2(0.,time*.16)).rb-.5;
        float a=texture2D(noise,p*vec2(2.2,.8)+bend*.12-vec2(0.,time*.3),1.).r,b=texture2D(noise,p*vec2(4.6,1.5)+bend*.2-vec2(.1,time*.55),1.6).b;
        float d=texture2D(noise,p*vec2(7.5,2.6)+bend*.3-vec2(.2,time*.8),1.).b;
        float body=a*.62+b*.36+d*.12,high=st.y*(1.35-.5*rage*fire-.3*over),top=high+.12*abs(st.x-.5)+.1;
        float k=smoothstep(top,top+.62,body)*smoothstep(0.,.05,st.y)*smoothstep(0.,.12,st.x)*smoothstep(0.,.12,1.-st.x);
        float core=k*(.35+1.1*b)*(.55+.9*d);
        vec3 c=vec3(2.7,.44,.04)*core*core+vec3(1.6,.62,.12)*pow(core,4.)*1.2;c*=1.15-.6*st.y;
        c+=vec3(.5,.11,.03)*exp(-st.y*3.6)*(.5+.6*a);
        c=1.-exp(-c*(1.+.6*rage+.8*flash));gl_FragColor=vec4(c*strength*show*fire,1.);}`,{blending:T.AdditiveBlending}));
    m.frustumCulled=false;m.renderOrder=order;m.position.set(0,-VIEW*.5+high*.5-1.4,z);m.userData.high=high;return m;
  };
  const behind=flames(1.5,-2.4,.13,.85,8.4),front=flames(4.2,2.4,.61,.8,3.9);
  // Haze between the wings and the body keeps them apart.
  const haze=new T.Mesh(plane,material({},flat,`varying vec2 st;uniform sampler2D noise;uniform float time,show,rage,flash,over;
    void main(){float a=texture2D(noise,st*vec2(.9,.55)+vec2(time*.012,-time*.03)).r,b=texture2D(noise,st*vec2(1.7,1.)-vec2(time*.02,time*.045)+.4).r,k=a*b*2.2;
      vec2 q=(st-vec2(.52,.42))*vec2(1.6,1.);float near=exp(-dot(q,q)*5.);
      vec3 c=mix(vec3(.05,.036,.045),vec3(.46,.13,.045),near*(.5+.5*rage))*(1.+2.2*flash+1.5*over);
      gl_FragColor=vec4(c,clamp(k*(.2+.62*near),0.,.8)*show);}`));
  haze.frustumCulled=false;haze.renderOrder=2.05;haze.position.set(0,0,-.9);
  // Light that streams out of the wounds, for the end.
  const beams=new T.Mesh(plane,material({},flat,`varying vec2 st;uniform sampler2D noise;uniform float time,over;
    void main(){vec2 q=(st-.5)*2.;float r=length(q),a=atan(q.y,q.x)/6.2831853;
      float rays=texture2D(noise,vec2(a*3.,time*.05)).b*texture2D(noise,vec2(a*2.+.3,.3-time*.08)).r;
      float k=smoothstep(.2,.62,rays)*exp(-r*2.6)*(1.-smoothstep(.7,1.,r))+exp(-r*r*70.)*.5;
      gl_FragColor=vec4(vec3(1.7,.7,.2)*k*over*over*1.25,1.);}`,{blending:T.AdditiveBlending}));
  beams.frustumCulled=false;beams.renderOrder=2.5;beams.scale.setScalar(VIEW*2.3);
  // Rings of fire that run out from a heavy blow, lying in the scene.
  const waves=Array.from({length:4},()=>{
    const age={value:9},power={value:1},m=new T.Mesh(plane,material({age,power},flat,`varying vec2 st;uniform sampler2D noise;uniform float age,power;
      void main(){vec2 q=(st-.5)*2.;float r=length(q),a=atan(q.y,q.x)/6.2831853,e=1.-pow(1.-age,2.6);
        float n=texture2D(noise,vec2(a*3.,age*.35)).r,m=texture2D(noise,vec2(a*7.,r*1.2-age)).b,d=r-e*(.8+.16*n);
        float k=exp(-d*d*(d>0.?1156.:169.))*smoothstep(.12,.75,m+.25*(1.-age))*pow(1.-age,1.2)*(1.-smoothstep(.93,1.,r));
        gl_FragColor=vec4((1.-exp(-(vec3(2.4,.5,.05)*k+vec3(1.2,.6,.16)*k*k*k)*power))*min(1.,power*1.4),1.);}`,{blending:T.AdditiveBlending,side:T.DoubleSide}));
    m.frustumCulled=false;m.visible=false;return {m,age,power,life:1};});
  let waveAt=0;
  function wave(at,size,life,power,tilt,turn,order){
    const w=waves[waveAt++%waves.length];
    w.m.position.copy(at);w.m.scale.setScalar(size);w.m.rotation.set(tilt,turn,0);w.m.renderOrder=order;w.age.value=0;w.power.value=power;w.life=life;w.m.visible=true;
  }
  // Soft light around the eyes and in the chest.
  const lamp=(strength,size)=>{const power={value:0},m=new T.Mesh(plane,material({power},flat,`varying vec2 st;uniform float power;void main(){vec2 q=(st-.5)*2.;float r=dot(q,q);
    gl_FragColor=vec4(vec3(1.5,.62,.18)*(exp(-r*5.)*.55+exp(-r*42.))*power*(1.-smoothstep(.75,1.,r)),1.);}`,{blending:T.AdditiveBlending}));
    m.frustumCulled=false;m.renderOrder=2.45;m.scale.setScalar(size);return {m,power,strength};};
  return {behind,front,haze,beams,waves,wave,lamp};
};
window.SSEArbiter=async kit=>{
  const {T,time,texture,picture,plane,spark,burst,VIEW,EYE,HITS}=kit,art=window.SSERaidArbiter;
  const {PI,sin,cos,exp,min,max,random,hypot,abs}=Math,clamp=(v,a=0,b=1)=>min(b,max(a,v)),between=(a,b)=>a+(b-a)*random();
  const step=(a,b,v)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k);};
  // The figure is 10 units high. 66 picture pixels are one unit.
  const PX=66,WIDE=1280/PX,HIGH=10,FAR=12.6,ASH=22000,HOT="#ff8038";
  const X=px=>(px-640)/PX,Y=py=>(330-py)/PX;
  const [colourImage,mapImage,roomImage,noiseImage]=await Promise.all([art.colour,art.maps,art.room,art.noise].map(picture));
  const map=texture(colourImage),maps=texture(mapImage),room=texture(roomImage),noise=texture(noiseImage);
  map.anisotropy=4;noise.wrapS=noise.wrapT=T.RepeatWrapping;

  // --- small copies of the pictures, to shape the mesh
  const read=(img,w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(img,0,0,w,h);return g.getImageData(0,0,w,h).data;};
  const AW=257,AH=228,solid=read(colourImage,AW,AH),form=read(mapImage,AW*2,AH);
  const alphaAt=(u,v)=>solid[(clamp(Math.floor(v*AH),0,AH-1)*AW+clamp(Math.floor(u*AW),0,AW-1))*4+3];
  function formAt(u,v,lo,hi){
    // Smooth height, kept inside the part's own place on the sheet.
    let sum=0;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      const x=clamp(Math.round(u*AW+i),Math.ceil(lo[0]*AW),Math.floor(hi[0]*AW)-1),y=clamp(Math.round(v*AH+j),Math.ceil(lo[1]*AH),Math.floor(hi[1]*AH)-1);
      sum+=form[(y*AW*2+x)*4];
    }
    return sum/25/255;
  }
  // kind, joint in picture pixels, resting depth, roundness, how much fire
  // shines through and how much the distance dims it
  const plan={
    wingL:{kind:0,at:[596,236],z:()=>-1.15,round:.55,thin:1,far:.34},
    wingR:{kind:0,at:[778,222],z:()=>-1.15,round:.55,thin:1,far:.34},
    armL:{kind:1,at:[578,318],z:py=>.1+clamp((py-318)/330)*1.5,round:.7,thin:0,far:.04},
    armR:{kind:1,at:[818,316],z:py=>.1+clamp((py-318)/200)*.45,round:.6,thin:0,far:.1},
    body:{kind:2,at:[700,520],z:()=>-.35,round:1.65,thin:0,far:0},
    head:{kind:3,at:[708,238],z:()=>.5,round:.95,thin:0,far:0}
  };
  const names=art.order,parts={};
  const depthOf=(p,px,py,h)=>p.z(py)+p.round*h;
  // Every point sits on its own line of sight, so from the front the figure
  // matches the picture. Any other view shows its depth.
  const place=(px,py,z)=>[X(px)*(1-z/FAR),Y(py)*(1-z/FAR),z];

  const vertexPose=`
    vec3 pose(vec3 p,float kind,vec4 j,float time){
      if(kind<.5){
        float r=abs(p.x),k=r/9.5,a=j.x*(.35+.65*k)+j.y*sin(j.w-k*2.1)*k*1.25,s=sign(p.x);
        vec3 q=vec3(s*r*cos(a),p.y,p.z+r*sin(a));
        q.y+=(j.z+j.y*.55*sin(j.w-k*1.6))*r*k;
        q.z+=.1*k*sin(p.x*1.9+p.y*1.3+time*2.6);
        return q;
      }
      if(kind<1.5){
        float d=max(0.,-p.y),a=j.x*smoothstep(.6,3.4,d),f=j.y*smoothstep(0.,4.5,d);
        vec3 q=vec3(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a),p.z);
        return q+vec3(0.,0.,f*d);
      }
      if(kind<2.5){
        float chest=exp(-dot(p.xy-vec2(0.,3.3),p.xy-vec2(0.,3.3))*.3),low=smoothstep(.6,-2.6,p.y);
        p.z+=j.x*chest*.34;p.xy+=(p.xy-vec2(0.,3.3))*j.x*chest*.022;
        p.x+=low*(j.y+.07*sin(time*1.1+p.y));p.z+=low*.1*sin(time*1.4+p.x*2.);
        return p;
      }
      float k=smoothstep(.95,3.2,length(p.xy-vec2(0.,.75)));
      p.x+=k*(.09*sin(time*1.25+p.y*1.7+p.x*1.1)+j.x);p.y+=k*.06*sin(time*1.6+p.x*2.);p.z-=k*k*(1.1+j.y);
      return p;
    }`;
  const burnShape=`float ashAt(vec2 st,vec2 origin,sampler2D noise){vec2 q=(st-origin)*vec2(1.94,1.);return clamp(length(q)*.62+(texture2D(noise,st*vec2(2.7,1.4)).r-.5)*.62+.12,0.,1.);}`;

  // --- shared numbers
  const show={value:0},rage={value:0},wound={value:0},flash={value:0},over={value:0},burn={value:0},fire={value:1},eye=new T.Vector3(0,0,EYE);
  const origin={value:new T.Vector2(.55,.55)},view={value:eye},beat={value:0};
  const hits={value:Array.from({length:HITS},()=>new T.Vector4(0,0,9,0))};
  // Wounds stay where cards landed. Red is damage.
  const scarSheet=document.createElement("canvas");scarSheet.width=320;scarSheet.height=165;
  const scarPaint=scarSheet.getContext("2d",{willReadFrequently:true}),scars=new T.CanvasTexture(scarSheet);scars.colorSpace=T.NoColorSpace;scars.generateMipmaps=false;scars.minFilter=T.LinearFilter;
  let scarred=false,scarAt=0;
  function heal(){scarPaint.globalCompositeOperation="source-over";scarPaint.fillStyle="#000";scarPaint.fillRect(0,0,320,165);scars.needsUpdate=true;scarred=false;}
  function scar(u,v,size,power){
    const x=u*320,y=(1-v)*165,g=scarPaint.createRadialGradient(x,y,0,x,y,size),c=Math.round(255*min(1,power));
    g.addColorStop(0,"rgb("+c+",0,0)");g.addColorStop(.45,"rgb("+Math.round(c*.55)+",0,0)");g.addColorStop(1,"#000");
    scarPaint.globalCompositeOperation="lighter";scarPaint.fillStyle=g;scarPaint.fillRect(x-size,y-size,size*2,size*2);scarred=true;
  }
  const common={time,map:{value:map},maps:{value:maps},noise:{value:noise},scars:{value:scars},show,rage,wound,flash,over,burn,origin,hits,fire,view,beat,status:kit.status};
  const material=(uniforms,vertexShader,fragmentShader,extra)=>new T.ShaderMaterial({uniforms:{...common,...uniforms},vertexShader,fragmentShader,transparent:true,depthTest:false,depthWrite:false,...extra});

  const skin=`
    varying vec2 st;varying vec2 at;varying vec3 spot;varying mat3 turn;
    uniform sampler2D map,maps,noise,scars;uniform vec2 origin;uniform vec3 view;uniform vec4 hits[${HITS}];
    uniform float time,show,rage,wound,flash,over,burn,fire,thin,far,beat,kind;uniform vec4 status;
    const vec2 texel=vec2(${(.5/1028).toFixed(7)},${(1/914).toFixed(7)});
    float height(vec2 o,float lod){return textureLod(maps,vec2(at.x*.5,at.y)+o*texel,lod).r;}
    ${burnShape}
    void main(){
      vec4 c=texture2D(map,at,-.45);
      // The picture ends at its sides and top. Smoke eats those edges.
      float side_=min(st.x,1.-st.x)-.05*texture2D(noise,st*vec2(1.,2.6)+vec2(0.,time*.03)).r;
      float a=smoothstep(.12,.82,c.a)*smoothstep(0.,.03,side_)*smoothstep(0.,.035,1.-st.y);
      if(a<.01)discard;
      float ash=1.;
      if(burn>0.){ash=ashAt(st,origin,noise)-burn;if(ash<0.)discard;}
      // Relief of the picture: fine detail and round form.
      vec2 fine=vec2(height(vec2(1.2,0.),0.)-height(vec2(-1.2,0.),0.),height(vec2(0.,1.2),0.)-height(vec2(0.,-1.2),0.));
      vec2 wide=vec2(height(vec2(6.,0.),2.)-height(vec2(-6.,0.),2.),height(vec2(0.,6.),2.)-height(vec2(0.,-6.),2.));
      vec3 n=normalize(turn*vec3(-fine*3.4-wide*2.6,1.)),eye=normalize(view-spot);
      float grey=dot(c.rgb,vec3(.3,.55,.15)),most=max(c.r,max(c.g,c.b)),dull=1.-smoothstep(.12,.55,(most-min(c.r,min(c.g,c.b)))/(most+.03));
      vec3 skin=pow(c.rgb,vec3(.96))*1.3;
      float deepness=height(vec2(0.),0.);
      // Wounds: where cards landed, and everywhere as the health runs out.
      float mark=min(1.,texture2D(scars,st).r*1.25),grain=texture2D(noise,st*vec2(5.2,2.7)).b;
      float torn=clamp(mark*1.05+smoothstep(.25+.75*texture2D(noise,st*vec2(1.3,.7)).r,1.35,wound*1.25)*.85+over*.9,0.,1.);
      float vein=0.,char_=0.;
      if(torn>.02){
        float web=texture2D(noise,st*vec2(4.3,2.2)+.37).g,thick=.035+.11*torn;
        vein=(1.-smoothstep(thick*.2,thick,web))*smoothstep(.05,.4,torn);
        char_=smoothstep(.1,.75,torn)*(1.-vein)*(.45+.4*grain);
      }
      skin*=1.-.72*char_;
      // Light: cold air from above, fire from below and behind.
      float up=n.y*.5+.5,flick=fire*(.86+.14*sin(time*7.3)*sin(time*4.1+1.));
      vec3 light=vec3(.42,.44,.56)*(.1+.9*up*up)*1.05+vec3(.33,.27,.26);
      vec3 low=normalize(vec3(-2.6,-5.6,4.2)-spot),back=normalize(vec3(3.5,1.8,-2.6)-spot);
      float under=max(0.,dot(n,low)),drop=smoothstep(3.6,-4.8,spot.y);
      light+=vec3(1.35,.5,.16)*under*(.35+1.5*drop)*flick*(1.+.55*rage);
      float side=pow(1.-max(0.,dot(n,eye)),2.4);
      vec3 shine=vec3(0.);
      vec3 half_=normalize(low+eye);
      float gloss=mix(.16,1.15,dull)*smoothstep(.05,.5,grey);
      shine+=vec3(1.5,.75,.35)*pow(max(0.,dot(n,half_)),26.)*gloss*(.4+drop)*flick;
      shine+=vec3(.6,.68,.85)*pow(max(0.,dot(n,normalize(vec3(.35,.8,.55)+eye))),34.)*gloss*.9;
      shine+=vec3(1.4,.42,.1)*side*(.22+.5*max(0.,dot(n,back)))*(.65+.7*rage)*flick;
      // The thin skin of the wings lets the fire behind it through.
      light+=thin*vec3(1.1,.24,.08)*(.22+.55*rage+1.6*flash)*flick*(1.-deepness*.55)*1.3;
      // Every hit is a real light for a moment.
      for(int i=0;i<${HITS};i++){
        float w=hits[i].w,t=hits[i].z;if(t>1.2)continue;
        vec2 q=(st-hits[i].xy)*vec2(${WIDE.toFixed(3)},${HIGH.toFixed(1)});float r2=dot(q,q);
        vec3 l=normalize(vec3(-q,.75));float k=w*exp(-t*6.5)/(1.+r2*.55);
        light+=vec3(2.6,1.35,.55)*max(0.,dot(n,l))*k*2.6;
        shine+=vec3(2.,1.2,.6)*pow(max(0.,dot(n,normalize(l+eye))),20.)*k*(.5+gloss)*1.6;
        shine+=vec3(1.5,.95,.5)*w*exp(-t*13.)*exp(-r2*2.2)*1.4;
      }
      light+=vec3(1.5,.85,.45)*flash*(.5+.8*max(0.,n.z));
      light*=.5+.62*deepness;
      vec3 k=skin*light+shine*(.35+.9*grey+.25*dull);
      k=mix(k,vec3(.085,.04,.036)*(1.+flick*.6+rage),far*(1.-.4*flash));
      k*=smoothstep(0.,1.,show*1.55-.55*(1.-up)-.15*thin);
      k+=vec3(1.3,.36,.08)*side*(1.-show)*smoothstep(0.,.35,show)*.9;
      // What burns inside shows through eyes, veins and wounds.
      float glow=texture2D(maps,vec2(at.x*.5+.5,at.y)).r,pulse=.72+.28*sin(beat);
      vec3 hot=mix(vec3(1.5,.36,.05),vec3(1.9,1.2,.5),clamp(glow*.8+over+flash*.5,0.,1.));
      k+=hot*glow*(kind>2.5?2.6*smoothstep(.12,.4,show)*(.8+.6*rage):(1.05+1.5*rage)*pulse*show);
      float heat=vein*(.75+.5*sin(beat+grain*9.)+.7*over+.55*rage);
      k+=mix(vec3(1.2,.2,.02),vec3(1.7,.72,.16),clamp(vein*vein*torn*.8+over*.5,0.,1.))*heat*(.45+.7*torn);
      k+=vec3(1.1,.2,.02)*torn*torn*(.12+.3*over);
      if(burn>0.){float e=exp(-ash*26.);k=mix(k*(1.-.85*smoothstep(.22,.02,ash)),vec3(0.),0.)+vec3(2.6,1.05,.25)*e+vec3(1.,.8,.5)*exp(-ash*90.);}
      k=mix(k,vec3(1.7,.72,.2),over*over*.12);
      k=mix(k,status.rgb*(dot(k,vec3(.35,.45,.2))*2.+.02),status.a);
      k=1.-exp(-k*1.45);
      gl_FragColor=vec4(k,a);
    }`;
  const body=`
    attribute vec2 sheet;varying vec2 st;varying vec2 at;varying vec3 spot;varying mat3 turn;
    uniform vec4 joint,hits[${HITS}];uniform float kind,time;${vertexPose}
    void main(){
      st=uv;at=sheet;vec3 p=pose(position,kind,joint,time);
      for(int i=0;i<${HITS};i++){vec2 q=(st-hits[i].xy)*vec2(${WIDE.toFixed(3)},${HIGH.toFixed(1)});p.z-=hits[i].w*.8*exp(-dot(q,q)*.8)*exp(-hits[i].z*7.)*cos(hits[i].z*24.);}
      vec4 w=modelMatrix*vec4(p,1.);spot=w.xyz;turn=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz));
      gl_Position=projectionMatrix*viewMatrix*w;
    }`;

  const figure=new T.Group(),torso=new T.Group();figure.add(torso);
  const joints=[],aims=[];
  for(const [index,name] of names.entries()){
    const p=plan[name],info=art.parts[name],[x0,y0,x1,y1]=[info.box[0]*1280,info.box[1]*660,info.box[2]*1280,info.box[3]*660],[u0,v0,u1,v1]=info.at;
    const cell=name==="head"?6:name==="body"?9:11,nx=Math.ceil((x1-x0)/cell),ny=Math.ceil((y1-y0)/cell);
    const pivot=place(...p.at,depthOf(p,...p.at,.3)),spots=[],uvs=[],sheets=[],corners=[],faces=[];
    const vertex=(i,j)=>{
      const key=j*(nx+1)+i;
      if(corners[key]!==undefined)return corners[key];
      const fx=i/nx,fy=j/ny,px=x0+(x1-x0)*fx,py=y0+(y1-y0)*fy,u=u0+(u1-u0)*fx,v=v0+(v1-v0)*fy,at=place(px,py,depthOf(p,px,py,formAt(u,v,[u0,v0],[u1,v1])));
      spots.push(at[0]-pivot[0],at[1]-pivot[1],at[2]-pivot[2]);uvs.push(px/1280,1-py/660);sheets.push(u,1-v);
      return corners[key]=spots.length/3-1;
    };
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      // Leave out the empty squares: they would cost time and show nothing.
      let any=0;
      for(let b=0;b<=3;b++)for(let a=0;a<=3;a++)any=max(any,alphaAt(u0+(u1-u0)*(i+a/3)/nx,v0+(v1-v0)*(j+b/3)/ny));
      if(any<6)continue;
      const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1);faces.push(a,c,b,b,c,d);
    }
    const shape=new T.BufferGeometry();
    shape.setAttribute("position",new T.BufferAttribute(new Float32Array(spots),3));
    shape.setAttribute("uv",new T.BufferAttribute(new Float32Array(uvs),2));
    shape.setAttribute("sheet",new T.BufferAttribute(new Float32Array(sheets),2));
    shape.setIndex(new T.BufferAttribute(new Uint16Array(faces),1));
    const joint={value:new T.Vector4()},mesh=new T.Mesh(shape,material({joint,kind:{value:p.kind},thin:{value:p.thin},far:{value:p.far}},body,skin,{side:T.DoubleSide}));
    mesh.position.set(...pivot);mesh.frustumCulled=false;mesh.renderOrder=p.kind===0?2:2.1+index*.02;
    torso.add(mesh);joints[index]=joint.value;
    parts[name]={mesh,joint:joint.value,rest:pivot,index,plan:p,box:[x0,y0,x1,y1],sheet:[u0,v0,u1,v1]};
  }

  // --- the ash. Each grain is one point of the picture, set free when the
  // burning edge reaches it.
  const grains=new T.BufferGeometry(),gp=new Float32Array(ASH*3),gu=new Float32Array(ASH*2),gs=new Float32Array(ASH*2),gl=new Float32Array(ASH*4);
  {
    const list=names.map(n=>parts[n]),share=list.map(({box:[a,b,c,d],plan})=>(c-a)*(d-b)*(plan.kind===0?.5:1)),all=share.reduce((a,b)=>a+b,0);
    for(let i=0,tries=0;i<ASH && tries<ASH*12;tries++){
      let k=random()*all,n=0;while(n<5 && (k-=share[n])>0)n++;
      const q=list[n],fx=random(),fy=random(),[u0,v0,u1,v1]=q.sheet,u=u0+(u1-u0)*fx,v=v0+(v1-v0)*fy;
      if(alphaAt(u,v)<120)continue;
      const px=q.box[0]+(q.box[2]-q.box[0])*fx,py=q.box[1]+(q.box[3]-q.box[1])*fy,at=place(px,py,depthOf(q.plan,px,py,formAt(u,v,[u0,v0],[u1,v1])));
      gp.set([at[0]-q.rest[0],at[1]-q.rest[1],at[2]-q.rest[2]],i*3);gu.set([px/1280,1-py/660],i*2);gs.set([u,1-v],i*2);gl.set([n,random(),random(),random()],i*4);i++;
    }
  }
  grains.setAttribute("position",new T.BufferAttribute(gp,3));grains.setAttribute("uv",new T.BufferAttribute(gu,2));
  grains.setAttribute("sheet",new T.BufferAttribute(gs,2));grains.setAttribute("luck",new T.BufferAttribute(gl,4));
  const frames={value:names.map(()=>new T.Matrix4())},kinds={value:names.map(n=>plan[n].kind)},bends={value:joints},pixels=kit.pixels,BURN=1.2;
  const dust=new T.Points(grains,material({frames,kinds,bends,pixels},`
    attribute vec2 sheet;attribute vec4 luck;varying vec4 ink;varying float hot;
    uniform mat4 frames[6];uniform float kinds[6],time,burn,pixels;uniform vec4 bends[6];uniform vec2 origin;uniform sampler2D map,noise;${vertexPose}${burnShape}
    void main(){
      float age=(burn-ashAt(uv,origin,noise))*${BURN.toFixed(2)},life=.9+1.5*luck.y;
      if(age<=0.||age>life){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
      int n=int(luck.x+.5);vec4 w=frames[n]*vec4(pose(position,kinds[n],bends[n],time),1.);
      float k=age/life,e=age*age;vec2 wind=texture2D(noise,w.xy*.045+vec2(time*.05,-time*.08)).rb-.5;
      w.xyz+=vec3(wind.x*7.*e+(luck.z-.5)*1.4*age+1.5*e,(.35+2.1*luck.w)*e+wind.y*4.5*e-.5*age*(1.-k),(luck.y-.35)*2.6*age);
      ink=vec4(texture2D(map,sheet).rgb,1.-smoothstep(.55,1.,k));hot=exp(-age*(2.2+3.*luck.z))+.55*step(.86,luck.w)*(1.-k);
      vec4 v=viewMatrix*w;gl_Position=projectionMatrix*v;gl_PointSize=min(22.,(.022+.06*luck.z*luck.z)*(1.-.45*k)*pixels/-v.z);
    }`,`
    varying vec4 ink;varying float hot;void main(){vec2 q=gl_PointCoord-.5;float r=(abs(q.x)+abs(q.y))*(1.7+.5*sin(q.x*9.));if(r>1.)discard;
      vec3 k=mix(ink.rgb*.9+vec3(.07,.06,.06),vec3(1.,.42,.1),min(1.,hot))+vec3(1.,.8,.45)*hot*hot*.8*exp(-r*3.);
      gl_FragColor=vec4(k,ink.a*(1.-r*r));}`));
  dust.frustumCulled=false;dust.renderOrder=2.4;dust.visible=false;

  const {behind,front,haze,beams,waves,wave,lamp}=window.SSEArbiterFire(kit,material);
  const floor=new T.Vector3(.3,-3.4,.2);
  const eyes=[[697,195],[727,192]].map(([px,py])=>{const l=lamp(.5,1.15),z=depthOf(plan.head,px,py,.8),at=place(px,py,z);l.m.position.set(at[0]-parts.head.rest[0],at[1]-parts.head.rest[1],at[2]-parts.head.rest[2]+.05);parts.head.mesh.add(l.m);return l;});
  const heart=lamp(.4,5.4);{const at=place(702,300,1.35);heart.m.position.set(at[0]-parts.body.rest[0],at[1]-parts.body.rest[1],at[2]-parts.body.rest[2]);parts.body.mesh.add(heart.m);}

  const group=new T.Group();group.add(behind,figure,haze,dust,beams,front,...waves.map(w=>w.m));group.visible=false;

  // --- where cards land: part, picture point, spread, and how often
  const marks=[["body",702,300,52,60,34],["body",640,262,30,24,9],["body",765,262,30,24,9],["body",698,432,34,34,13],["body",700,505,60,26,9],["body",582,270,16,20,5],["body",826,268,16,20,5],
    ["armL",540,392,12,30,5],["armR",834,386,9,30,4],["wingL",440,150,44,26,5],["wingR",880,110,34,20,4],["head",708,205,14,20,3]];
  const markSum=marks.reduce((n,m)=>n+m[5],0);

  // --- joints move like springs: a hit is a push, and they settle again
  const names2=["lean","twist","rollz","back","nod","look","tilt","wingL","wingR","liftL","liftR","armL","armR","reachL","reachR","crown"];
  const S={};// `most` is how far a joint can go, however many hits land.
  const reach={lean:.24,twist:.3,rollz:.14,back:1.2,nod:.5,look:.5,wingL:.3,wingR:.3,liftL:.05,liftR:.05,armL:.42,armR:.42,reachL:.3,reachR:.3,crown:.5};
  for(const n of names2)S[n]={at:0,v:0,k:90,d:11,most:reach[n] ?? .3,get x(){return this.most*Math.tanh(this.at/this.most);}};
  Object.assign(S.wingL,{k:46,d:6.5});Object.assign(S.wingR,{k:46,d:6.5});Object.assign(S.liftL,{k:46,d:7});Object.assign(S.liftR,{k:46,d:7});
  Object.assign(S.crown,{k:70,d:4.2});Object.assign(S.nod,{k:120,d:10});Object.assign(S.look,{k:120,d:10});Object.assign(S.back,{k:120,d:12});
  const kick=(n,v)=>{S[n].v+=v;};
  let roarAt=9,deadAt=-1,burst2=false,stage=0,beatAt=0,phase=0,lastDepth=0;
  const goal=new T.Vector3(),tmp=new T.Vector3();

  // Calm, he waits and never roars by himself.
  function reset(rest=false){
    calm=rest;
    for(const n of names2)S[n].at=S[n].v=0;
    roarAt=9;deadAt=-1;burst2=false;stage=0;
    rage.value=wound.value=flash.value=over.value=burn.value=0;fire.value=1;show.value=0;
    for(const h of hits.value)h.set(0,0,9,0);
    for(const w of waves)w.m.visible=false;
    heal();dust.visible=false;figure.visible=true;haze.visible=true;
    origin.value.set(.55,.55);
  }
  // A point of the picture as it stands in the scene now, without the bends.
  function locate(name,px,py){
    const q=parts[name],at=place(px,py,depthOf(q.plan,px,py,.8));
    return q.mesh.localToWorld(new T.Vector3(at[0]-q.rest[0],at[1]-q.rest[1],at[2]-q.rest[2]));
  }
  function target(spread=1){
    let k=random()*markSum,m=marks[0];
    if(spread<.6)m=marks[0];else for(m of marks)if((k-=m[5])<=0)break;
    const px=m[1]+between(-1,1)*m[3]*min(1.4,spread),py=m[2]+between(-1,1)*m[4]*min(1.4,spread);
    return {u:px/1280,v:1-py/660,part:m[0],at:locate(m[0],px,py)};
  }
  function strike(aim,power,slot){
    hits.value[slot].set(aim.u,aim.v,0,.62*power);
    const side=(aim.u-.55)*9,high=(aim.v-.45)*3,heavy=power>1.6,p=power*(heavy?2.3:1.15);
    kick("twist",clamp(side,-1,1)*-.95*p);kick("back",-1.5*p);kick("lean",(high>.1?-.62:.42)*p);kick("rollz",between(-.22,.22)*p);
    kick("nod",between(-.9,.25)*p);kick("look",clamp(-side,-1,1)*.8*p+between(-.5,.5)*p);kick("crown",between(-1.1,1.1)*p);
    kick("wingL",(aim.part==="wingL"?-2.4:-.42)*p);kick("wingR",(aim.part==="wingR"?-2.4:-.42)*p);
    kick("armL",(aim.part==="armL"?-2.1:-.45)*p);kick("armR",(aim.part==="armR"?2.1:.45)*p);
    if(heavy){
      kick("liftL",-.5);kick("liftR",-.5);kick("nod",3.2);kick("armL",-2.4);kick("armR",2.4);kick("reachL",2.6);kick("reachR",2.6);
      wave(aim.at,VIEW*1.5,.55,1.1,-.35,side*.12,4.3);wave(floor,VIEW*3.2,.95,.9,-1.32,0,1.8);
    }
    scar(aim.u,aim.v,8+4.5*power,.1+.11*power);
  }
  function roar(){
    roarAt=0;kick("back",3.2);kick("nod",3.4);
    wave(floor,VIEW*3.8,1.1,1.2,-1.32,0,1.8);wave(floor,VIEW*2.6,.9,.8,-1.32,0,4.3);
    for(let i=0;i<90;i++)spark(between(-.62,.62)*VIEW*1.6,-VIEW*.52,between(-2,4),between(-1,1),between(3,9),0,between(.8,2),between(.1,.3),.3,HOT);
  }
  // Losing a third of its health makes it roar and burn hotter.
  function health(k){
    wound.value=1-k;goalRage=clamp(1.12-k*1.25);
    const now=k<.34?2:k<.67?1:0;
    if(!calm && now>stage && deadAt<0 && show.value>.9){stage=now;roar();flash.value=max(flash.value,.45);return true;}
    stage=max(stage,now);return false;
  }
  let goalRage=0,calm=false;
  function die(aim){
    deadAt=0;origin.value.set(aim.u,aim.v);wound.value=1;roarAt=9;
    kick("lean",-2.6);kick("nod",5);kick("back",-2);kick("wingL",3.6);kick("wingR",3.6);kick("armL",-3);kick("armR",3);
    for(let i=0;i<14;i++){const t=target(1.4);scar(t.u,t.v,between(12,26),.5);}
  }

  function frame(dt,t,kick2){
    for(const n of names2){const s=S[n];s.v+=(-s.at*s.k-s.v*s.d)*dt;s.at+=s.v*dt;}
    for(const h of hits.value)h.z+=dt;
    for(const w of waves)if(w.m.visible){w.age.value+=dt/w.life;if(w.age.value>=1)w.m.visible=false;}
    roarAt+=dt;scarAt+=dt;
    if(scarred && scarAt>.04){scars.needsUpdate=true;scarred=false;scarAt=0;}
    rage.value+=(goalRage-rage.value)*min(1,dt*3);
    const in_=step(.1,1,show.value),r=rage.value,open=roarAt<1.5?step(0,.16,roarAt)*(1-step(.75,1.5,roarAt)):0;
    beatAt+=dt*(3.2+5*r);beat.value=beatAt;
    phase+=dt*(1.7+1.3*r+3*open);
    let sag=0,arch=0;
    if(deadAt>=0){
      deadAt+=dt;
      over.value=deadAt<.42?step(0,.42,deadAt):max(0,1-(deadAt-.42)*1.5);
      arch=step(0,.35,deadAt)*(1-step(.45,1.2,deadAt));sag=step(.5,1.5,deadAt);
      if(deadAt>.42){
        if(!burst2){
          burst2=true;flash.value=.9;dust.visible=true;const at=locate("body",702,300);
          wave(at,VIEW*3.2,.8,.55,-.25,0,1.8);wave(floor,VIEW*4.4,1.25,1.1,-1.32,0,1.8);
          for(let n=0;n<7;n++)burst(target(1.4).at,70,12,HOT,.34);
        }
        burn.value=min(3.2,(deadAt-.42)/BURN);
        fire.value=max(.35,1-(deadAt-.42)*.5);
        if(burn.value>1.02){figure.visible=false;haze.visible=false;}
      }
    }
    const breathe=sin(t*(1.25+1.1*r)),slow=sin(t*.43),hunch=step(.55,1,wound.value)*(deadAt<0?1:0);
    // Wings start folded, open as it steps out, and beat slowly.
    const fold=(1-in_)*-1.05,wingBeat=.1+.05*r;
    for(const [name,spring,lift,m] of [["wingL","wingL","liftL",1],["wingR","wingR","liftR",.92]])
      parts[name].joint.set(fold+S[spring].x+.13*open+.05*sin(t*.7*m)-.12*hunch-.75*sag+.22*arch,wingBeat*(1+.8*open)*(1-.7*sag),S[lift].x-.05*hunch+.06*open-.16*sag+.06*arch-(1-in_)*.12,phase*m);
    parts.body.joint.set(breathe*(1+.7*r)+open*1.8+arch*2.2,.1*slow+S.twist.x*.5,0,0);
    parts.armL.joint.set(-.045-.05*breathe*(.5+r)+S.armL.x-.2*open+.07*hunch-.24*arch,.04+.02*slow+.1*open+S.reachL.x,0,0);
    parts.armR.joint.set(.03+.04*breathe*(.5+r)+S.armR.x+.17*open-.06*hunch+.2*arch,.03+.08*open+S.reachR.x,0,0);
    parts.head.joint.set(S.crown.x*.4-S.look.x*.2,S.nod.x*.6,0,0);
    parts.head.mesh.rotation.set(-.03*breathe-S.nod.x-.2*open+.16*hunch-.34*arch+.3*sag,.13*sin(t*.37)+.06*sin(t*.91+1)+S.look.x,.035*slow+S.tilt.x);
    parts.wingL.mesh.rotation.z=.012*breathe;parts.wingR.mesh.rotation.z=-.012*breathe;
    torso.rotation.set(S.lean.x+.012*breathe-.05*open+.075*hunch-.12*arch+.1*sag,.06*sin(t*.31)+S.twist.x,S.rollz.x+.012*slow);
    torso.position.set(.05*slow,.035*breathe-.1*hunch-.5*sag,clamp(S.back.x*1.7,-2.2,.9)+.35*open);
    figure.updateMatrixWorld(true);
    names.forEach((n,i)=>frames.value[i].copy(parts[n].mesh.matrixWorld));
    const alive=deadAt<0?1:max(0,1-deadAt*1.3),flick=.85+.15*sin(t*9)*sin(t*5.3);
    for(const e of eyes)e.power.value=e.strength*step(.05,.3,show.value)*(1+r+1.4*open+1.2*over.value)*alive*flick;
    heart.power.value=heart.strength*in_*(.45+.9*r+1.2*open+1.6*over.value)*(.8+.2*sin(beatAt))*(deadAt<.42?1:max(0,1-(deadAt-.42)*2.4));
    beams.visible=over.value>.01;if(beams.visible)beams.position.copy(tmp.copy(locate("body",702,300)).applyMatrix4(group.matrixWorld.clone().invert()));
    eye.copy(kit.camera.position);
  }
  function fit(wide){
    // Large enough that no edge of the picture comes into view.
    const size=max(1.12,wide*VIEW*1.03/WIDE);
    figure.scale.setScalar(size*VIEW/HIGH);figure.position.y=-.3*size;
    for(const m of [behind,front])m.scale.set((VIEW*(EYE-m.position.z)/EYE)*max(1.6,wide)*1.12,m.userData.high,1);
    haze.scale.set(VIEW*max(1.8,wide)*1.3,VIEW*1.35,1);
    figure.updateMatrixWorld(true);
  }
  return {group,room,shape:1280/660,show,flash,rage,hits,reset,target,strike,roar,health,die,frame,fit,
    // Draw every part once, so nothing is prepared in the fight.
    wake(on){dust.visible=beams.visible=on;for(const w of waves){w.m.visible=on;w.age.value=.5;}if(on)burn.value=.4;else burn.value=0;},
    get dying(){return deadAt>=0;}};
};
