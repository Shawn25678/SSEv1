// PoE 2 rank coins. The portrait stays on the flat face, with relief only on the rim.
(() => {
"use strict";
const items=[{"id":"transmutation","name":"Orb of Transmutation","kills":0},{"id":"augmentation","name":"Orb of Augmentation","kills":5},{"id":"alchemy","name":"Orb of Alchemy","kills":10},{"id":"regal","name":"Regal Orb","kills":20},{"id":"exalted","name":"Exalted Orb","kills":35},{"id":"vaal","name":"Vaal Orb","kills":50},{"id":"chaos","name":"Chaos Orb","kills":75},{"id":"chance","name":"Orb of Chance","kills":100},{"id":"annulment","name":"Orb of Annulment","kills":130},{"id":"divine","name":"Divine Orb","kills":165},{"id":"mirror","name":"Mirror of Kalandra","kills":200}];
const vertex = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat3 spin;
uniform sampler2D icon,die,paint,reverseFace;
uniform int part,finish;
uniform float tier,time,focus,flash,enlarge,dial;
uniform vec2 aim,anchor,faceSize;
const float TAU=6.283185307179586;
const float PI=3.141592653589793;
vec2 circle(float a){return vec2(sin(a),-cos(a));}
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float bell(float x){return exp(-x*x);}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.29,.57,.14));}
vec2 iconUV(vec2 q){return anchor+q*.5/faceSize;}
float iconHeight(vec2 uv,float bias){
 vec4 c=textureLod(icon,uv,bias);
 return .62*lum(c.rgb)+.38*c.a;
}
float gearTime(float n){
 float signSpin=mod(n,2.)<.5?1.:-1.;
 return signSpin*(time*.467+dial*.46)+.314159*mod(n,2.);
}
float gearEdge(float a){
 return .856+.143*smoothstep(-.30,.38,cos(a*10.));
}
float gearZ(vec2 o){
 float r=length(o);
 return .034+.013*bell((r-.11)*8.)+.014*smoothstep(.48,.58,r)-.011*smoothstep(.73,.85,r)+.004*bell((r-.696)*36.);
}
// Motion is evaluated in the coin's coordinate system, for the front and back.
float openAmount(){
 return .27+.13*sin(time*1.57)+focus*(.64-.13*sin(time*1.57));
}
float chaosTurn(){return finish==6?sin(time*.46)*.043+focus*aim.x*.196:0.;}
float satelliteAngle(float id){
 float t=time*.094+dial*.208;
 if(finish==8)return id*TAU/16.-t;
 if(finish==9)return id*TAU/48.+t*.39;
 if(finish==10)return id*TAU/24.+(id>23.5?-t*1.17:t*.76);
 return id*TAU/(finish==4?12.:8.);
}
float fit(){
 if(finish==4||finish==5)return .97;
 if(finish==8)return .91;
 if(finish==9)return .825;
 if(finish==10)return .789-.081*openAmount();
 return 1.;
}
float ringDistance(float layer,float a){
 float t=openAmount();
 if(finish==8)return 1.+.05*t+.011*sin(8.*a+time);
 if(finish==9)return 1.045+.068*t+.012*cos(a*12.);
 return (layer<.5?1.047:1.119)+(.103+.056*layer)*t+.021*sin(6.*a+time*(1.-2.*layer));
}
layout(location=0) in vec2 st;
out vec2 uv,local;
out vec3 world;
flat out float instance;
void main(){
 vec2 p=st*2.-1.,q=p;
 uv=st;
 float a=st.x*TAU;
 float z=.07;
 instance=float(gl_InstanceID);
 if(part==0){
  p*=.663;
  q=p;
  // Keep the inlay on the flat face. Only the surrounding die has relief.
 }else if(part==1){
  float r=.609+st.y*.391;
  p=circle(a+chaosTurn())*r;
  q=p;
  z+=.11283*textureLod(die,st,1.35).r;
 }else if(part==2){
  q=p;p.x=-p.x;
  float r=length(q);
  z=-.071-.029*textureLod(reverseFace,st,2.).r-.014*bell((r-.978)*72.);
 }else if(part==3){
  float tooth=.5+.5*cos(160.*a);
  float band=smoothstep(.27,.46,abs(st.y-.5));
  float r=.989+.009*tooth+.007*band*(1.-tooth)+.002*bell((abs(st.y-.5)-.364)*41.);
  p=circle(a)*r;q=p;
  // Extend the rear lip to the outside of the engraved bezel.
  z=.146*(st.y-.5)-.026*(1.-smoothstep(0.,.1,st.y));
 }else if(part==4){
  float axis=instance*TAU/22.;
  float angle=axis+gearTime(instance);
  q=circle(a)*st.y*gearEdge(a);
  p=circle(axis)*.819+.125*turn(angle)*q;
  z+=gearZ(q);
 }else if(part==5){
  float r=mix(.661,.702,st.y);
  p=circle(a)*r;q=p;z+=.042+.008*sin(st.y*PI);
 }
 if(part==6){
  // Closed, extruded forms with a ridged spine. Two layers on the final rank.
  float id=instance;
  float theta=satelliteAngle(id);
  float major=1.-mod(id,2.);
  float t=st.y;
  float open=openAmount();
  float reach=.107+.026*open;
  float w=.088;
  float y0=.903;
  float bias=-.024;
  float cant=0.;
  if(finish==4){reach=.128+.044*open;w=.077;cant=.032;}
  if(finish==5){reach=.13+.052*open;w=.086;cant=.025*sin(PI*t);}
  if(finish==8){
   reach=.131+.073*open+.039*major;
   y0=.947+.024*sin(theta*6.-time*1.79)*open;
   w=.091;cant=.086;bias=.001;
  }
  if(finish==9){
   reach=.132+.048*open+major*.087+(.087+.024*open)*(1.-step(.5,mod(id,4.)));
   w=.053+major*.011;cant=.029*open;bias=-.011;
  }
  if(finish==10){
    float south=step(23.5,id);
    if(south>.5)theta=(id-24.)*TAU/12.-(time*.094+dial*.208)*1.17;
    float royal=1.-step(.5,mod(id,4.));
    reach=mix(.194+.144*open+.067*major+royal*(.099+.094*open),.214+.113*open,south);
    w=mix(.103+.018*major,.07,south);
    y0=.927+south*.076*open;
    cant=mix(.044*sin(time+.2*id),-.119,south);
    bias=mix(.028-.057*major,-.08,south);
  }
  float x=sin(a),b=cos(a);
  float wafer=(t<.318?mix(.28,1.,t/.318):max(.002,(1.-t)/.682));
  if(finish==9)wafer=pow(sat(wafer),.72);
  if(finish==8)wafer=pow(sat(wafer),.56);
  q=vec2(x,t);
  float fin=x*w*wafer+cant*t*t;
  float radius=y0+reach*t;
  p=circle(theta)*radius+vec2(cos(theta),sin(theta))*fin;
  float ridge=(.022+.051*(1.-abs(x)))*wafer;
  z=bias+sign(b)*min(1.,abs(b)*9.)*ridge+.017*t*sin(theta*4.+time);
 }else if(part==7){
  float turnA=a+(time*.192+dial*.271)*(instance<.5?-1.:1.);
  float thick=finish==10?.013:.011;
  float r=ringDistance(instance,turnA);
  float h=st.y*TAU;
  q=vec2(sin(h),cos(h));
  p=circle(turnA)*(r+thick*q.x);
  z=-.059+.012*q.y;
  if(finish==10)z+=.127*sin(turnA*(1.+instance)+time*.93+instance*2.8)*(.7+.3*openAmount());
 }else if(part==8){
  float h=st.y*PI;
  float theta=finish==7?time*.75+1.55*dial:instance*TAU/6.-time*.35-dial*.34;
  float r=finish==7?.955:ringDistance(1.,theta);
  float size=finish==7?.037:.048;
  float base=finish==7?.141:-.059+.127*sin(theta*2.+time*.93+2.8)*(.7+.3*openAmount());
  q=sin(h)*circle(a);
  p=circle(theta)*r+q*size;
  z=base+size*cos(h);
 }
 local=q;
 world=spin*vec3(p,z);
 gl_Position=vec4(world.x*.878*fit()*enlarge,-world.y*.878*fit()*enlarge,-world.z*.49,1.-world.z*.072);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat3 spin;
uniform sampler2D icon,die,paint,reverseFace;
uniform int part,finish;
uniform float tier,time,focus,flash,enlarge,dial;
uniform vec2 aim,anchor,faceSize;
const float TAU=6.283185307179586;
const float PI=3.141592653589793;
vec2 circle(float a){return vec2(sin(a),-cos(a));}
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float bell(float x){return exp(-x*x);}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.29,.57,.14));}
vec2 iconUV(vec2 q){return anchor+q*.5/faceSize;}
float iconHeight(vec2 uv,float bias){
 vec4 c=textureLod(icon,uv,bias);
 return .62*lum(c.rgb)+.38*c.a;
}
float gearTime(float n){
 float signSpin=mod(n,2.)<.5?1.:-1.;
 return signSpin*(time*.467+dial*.46)+.314159*mod(n,2.);
}
float gearEdge(float a){
 return .856+.143*smoothstep(-.30,.38,cos(a*10.));
}
float gearZ(vec2 o){
 float r=length(o);
 return .034+.013*bell((r-.11)*8.)+.014*smoothstep(.48,.58,r)-.011*smoothstep(.73,.85,r)+.004*bell((r-.696)*36.);
}
// Motion is evaluated in the coin's coordinate system, for the front and back.
float openAmount(){
 return .27+.13*sin(time*1.57)+focus*(.64-.13*sin(time*1.57));
}
float chaosTurn(){return finish==6?sin(time*.46)*.043+focus*aim.x*.196:0.;}
float satelliteAngle(float id){
 float t=time*.094+dial*.208;
 if(finish==8)return id*TAU/16.-t;
 if(finish==9)return id*TAU/48.+t*.39;
 if(finish==10)return id*TAU/24.+(id>23.5?-t*1.17:t*.76);
 return id*TAU/(finish==4?12.:8.);
}
float fit(){
 if(finish==4||finish==5)return .97;
 if(finish==8)return .91;
 if(finish==9)return .825;
 if(finish==10)return .789-.081*openAmount();
 return 1.;
}
float ringDistance(float layer,float a){
 float t=openAmount();
 if(finish==8)return 1.+.05*t+.011*sin(8.*a+time);
 if(finish==9)return 1.045+.068*t+.012*cos(a*12.);
 return (layer<.5?1.047:1.119)+(.103+.056*layer)*t+.021*sin(6.*a+time*(1.-2.*layer));
}
in vec2 uv,local;
in vec3 world;
flat in float instance;
out vec4 result;
uniform vec3 primary,secondary;
float hash(vec2 p){
 vec3 k=fract(p.xyx*vec3(.1031,.103,.0973));k+=dot(k,k.zyx+33.33);
 return fract((k.x+k.y)*k.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float field(vec2 p){
 return noise(p)*.56+noise(p*2.24)*.28+noise(p*5.23)*.16;
}
float wear(vec2 q){
 float grain=noise(q*319.)*.58+noise(q*127.)*.42;
 return (grain-.5)*.115+(noise(vec2(294.*q.x-139.*q.y,8.*q.y))-.5)*.067;
}
vec3 bgLight(vec3 n, float blur){
 vec3 ray=reflect(normalize(vec3(world.xy*.094,-1.)),n);
 float k=ray.x+.38*ray.y+.27+.47*sin(time*.61)-.47*aim.x*focus;
 float s=1.-ray.y*.42;
 vec3 c=vec3(.068,.071,.093)*s;
 c+=vec3(1.,.95,.81)*s*(.89*bell(k/(.161+blur))+.86*bell((k+.128)/(.03+blur*.31)));
 c+=vec3(.63,.82,1.)*.96*bell((ray.x-.51-.33*ray.y+.22*sin(time*.83))/(.09+blur*.65));
 c+=vec3(1.,.96,.86)*.79*bell((ray.y+.75+.14*ray.x)/(.097+blur*.57));
 c+=vec3(1.,.68,.39)*.81*bell((ray.y-.76+.3*ray.x)/(.127+blur*.32));
 c+=.13*primary*bell((ray.z+.31)/.47);
 return c;
}
vec3 light(vec3 n,vec3 metal,float rough,float ao,float wearAmt){
 n=normalize(n);
 vec3 N=spin*n;
 float facing=sat(N.z);
 float k1=sat(dot(N,normalize(vec3(-.48,-.73,.52))));
 float k2=sat(dot(N,normalize(vec3(.88,.13,.43))));
 float side=pow(1.-facing,2.7);
 vec3 shine=bgLight(N,rough);
 vec3 value=metal*(.096+.49*k1+.17*k2+.068*facing+wearAmt*1.04);
 value+=mix(metal,vec3(1.),.094)*shine*(.43+.25*side);
 value+=vec3(1.,.96,.83)*side*.063;
 return value*ao;
}

vec3 specMetal(){
 if(finish==0)return vec3(.61,.675,.74);
 if(finish==1||finish==8)return vec3(.76,.867,1.);
 if(finish==2||finish==6)return vec3(.89,.62,.36);
 if(finish==3)return vec3(1.,.782,.421);
 if(finish==5)return vec3(.82,.464,.316);
 if(finish==7)return vec3(1.,.69,.315);
 if(finish==10)return vec3(1.,.807,.49);
 return vec3(1.,.762,.345);
}
// Reflected constellations with differently offset stars on each plane.
float stars(vec2 p,float scale,float phase){
 vec2 u=p*scale;
 vec2 k=floor(u);
 vec2 r=fract(u)-.5;
 float id=hash(k+phase);
 r-=.67*(vec2(id,hash(k.yx+phase+3.24))-.5);
 float heat=pow(id,5.)*(.56+.44*cos(time*2.55+144.*id));
 float fog=bell(length(r)*6.25);
 vec2 s=abs(r);
 float tw=bell(57.*s.x)*bell(6.5*s.y)+bell(57.*s.y)*bell(6.5*s.x);
 return (heat*.85+.019)*(.54*fog+bell(length(r)*27.)*2.53+tw*.41);
}
vec3 cosmos(vec2 p){
 vec2 q=p+vec2(.053*time,-.026*time);
 float d=field(q*2.69+field(1.9*q.yx)+vec2(time*.014,.0));
 float dust=field(p*9.8+3.2*d+vec2(-.05*time,.075*time));
 float a=.49+.44*cos(3.3*p.y-1.9*p.x+time*.65+d*4.1);
 vec3 mist=mix(vec3(.52,.131,1.),vec3(.06,.674,1.),a);
 vec3 c=vec3(.014,.021,.089)+mist*(pow(sat(1.-abs(d-.467)*3.6),3.)*(.16+.91*dust)+dust*.119);
 c+=vec3(.66,.42,.89)*bell((d-.48)*25.)*dust*dust*.52;
 c+=vec3(.71,.93,1.)*(stars(q,7.4,3.9)+stars(1.2*p+q*.093,16.6,6.2)*.75);
 return c;
}
vec3 reflection(vec2 p){
 float r=length(p);
 float a=atan(p.y,p.x);
 vec2 u=(p+.24*aim+.16*vec2(spin[2].x,spin[2].y));
 u=turn(.089*time)*u;
 vec3 sky=cosmos(u);
 // Narrow reflected horizons, repeating behind the silvering.
 vec2 q=p-aim*.27;
 q-=.085*vec2(cos(.82*time),sin(.57*time));
 float tunnel=length(q);
 float ang=atan(q.y,q.x);
 float waves=-log(max(.023,tunnel))*2.03-time*.58;
 float ring=bell((fract(waves)-.5)*23.)*smoothstep(.04,.29,tunnel);
 float glimmer=pow(.5+.5*cos(ang*6.+time+3.*tunnel),4.);
 sky+=(.24+.65*focus)*ring*(.16+.77*glimmer)*mix(vec3(1.,.61,.33),vec3(.42,.88,1.),.5+.5*sin(ang*2.-time));
 sky+=vec3(.82,.89,1.)*bell((r-.888)*20.)*(.27+.44*glimmer);
 sky+=vec3(.73,.82,1.)*bell((p.x+.45*p.y+.75*sin(time*.82)+.7*aim.x)*10.)*.19;
 vec2 v=q*vec2(1.,.73);
 sky+=vec3(.68,.81,1.)*(bell(length(v)*6.)*.43+bell(length(v)*28.)+.9*bell(abs(v.x)*90.)*bell(v.y*5.)+.68*bell(abs(v.y)*96.)*bell(v.x*4.9));
 return sky;
}
vec3 precious(vec3 col,vec3 n,vec2 pos,float rad,float facet){
 vec3 cam=spin*n;
 vec3 r=reflect(vec3(0,0,-1),cam);
 float t=.61*time;
 float sheen=dot(r,normalize(vec3(sin(t),-.4,cos(t))));
 float ray=.5+.5*sin(13.*r.x+6.*r.y+t+facet);
 float caustic=pow(.5+.5*cos(6.7*sheen+.73*facet+2.6*pos.x),5.);
 float flashCut=bell((r.y-r.x*.43+.066+.67*sin(time*.72+facet*.11))*12.);
 float fire=pow(max(.0,sin(rad*23.-facet*5.+sheen*3.)),12.);
 vec3 sky=bgLight(cam,.038);
 vec3 c=col*(.28+.34*ray+.43*caustic+.29*fire);
 c+=vec3(.74,.92,1.)*(.042+.45*caustic+.67*flashCut);
 c+=sky*(.16+.38*fire);
 return c;
}
vec3 iris(vec2 p,float a,float r,float index){
 float s=mod(index,2.)<.5?1.:.70;
 vec2 q=vec2((a-index*TAU/8.)*.83,r-.826)/s;
 float f=time*1.09+index*.137;
 float close=pow(max(0.,cos(f)),118.);
 float slit=smoothstep(.92,.999,close);
 float aperture=.102*(1.-pow(abs(q.x)/.207,1.36))-.001;
 float shut=sat((close-.1)*1.09);
 vec2 v=q;
 v-=vec2(.052*dot(aim,vec2(cos(a),sin(a))),.026*dot(aim,vec2(sin(a),-cos(a))))*focus;
 v-=vec2(.018*sin(time*1.13),.005*sin(time*1.83));
 float d=length(v*vec2(1.,1.07));
 float angle=atan(v.y,v.x);
 float fiber=noise(normalize(v+vec2(.00001))*42.+.6*d);
 float body=sat(1.-.64*length(q*vec2(4.7,10.)));
 vec3 c=vec3(.31,.045,.019)*body;
 c+=vec3(1.,.15,.012)*bell((d-.045)*18.)*(.36+.74*fiber)*body;
 c+=vec3(1.,.54,.16)*bell((d-.068)*129.)*.69;
 c+=vec3(.81,.11,.024)*bell((d-.102)*208.)*.16;
 float pupil=length(vec2(v.x*4.4,v.y*.78));
 c=mix(vec3(.015,.002,.003),c,smoothstep(.048,.058,pupil));
 c+=vec3(1.,.77,.41)*bell((pupil-.056)*141.)*.98*body;
 c+=vec3(1.,.92,.81)*1.47*bell(length((q-vec2(-.042,.026)+aim*.017)*vec2(53.,112.)));
 c+=vec3(.97,.64,.57)*.45*bell(length((q-vec2(-.071,.017)+aim*.017)*vec2(106.,142.)));
 float lid=smoothstep(-.006,.006,abs(q.y+.014*abs(q.x/.203))-(1.-shut)*aperture);
 vec3 flesh=vec3(.73,.51,.36)*(.25+.49*shut)*(.95+.19*sin(244.*q.x));
 return mix(c,flesh,lid);
}
vec3 rim(){
 vec2 q=local;
 float a=TAU*uv.x+chaosTurn();
 float r=.609+.391*uv.y;
 vec2 radial=circle(a),tangent=vec2(cos(a),sin(a));
 vec3 data=texture(die,uv).rgb;
 vec3 alloy=texture(paint,uv).rgb;
 float k=round(data.g*255./48.);
 float ao=data.b;
 vec2 stepUV=max(1./vec2(textureSize(die,0)),.53*fwidth(uv));
 vec2 tx=vec2(stepUV.x,0.),ty=vec2(0.,stepUV.y);
 float dhx=.11283*(texture(die,uv-tx).r-texture(die,uv+tx).r)/(2.*tx.x*TAU*r);
 float dhy=.11283*(texture(die,uv-ty).r-texture(die,uv+ty).r)/(2.*ty.y*.391);
 float grain=wear(q);
 vec3 N=normalize(vec3((tangent*dhx+radial*dhy)*.81+grain*vec2(.92,.74),1.));
 float m=field(q*12.);
 vec3 c=light(N,alloy,(finish==1?.193:.076)+.113*m,ao*.87+.13,grain);
 float angle=atan(aim.y,aim.x+.0001);
 float cursor=dot(radial,vec2(cos(angle),sin(angle)));
 float glint=cos(2.*a+time*1.39+aim.x*2.);
 float pulse=pow(sat(.5+.5*glint),13.);
 float energy=(.13+.76*focus)*pow(sat(cursor),8.);
 float shape=dot(q,vec2(.82,.52))+.15*sin(3.*a)-1.67*sin(time*.94);

 if(finish==3&&sin(a)<0.&&k==0.)c+=vec3(.015,.075,.265)*(.31+pulse)*ao;
 if(k==1.)c=vec3(1.,.092,.014)*(.66+.24*sin(a*3.-time*2.92)+energy);
 if(k==2.||k==3.){
   float id=round(uv.x*16.);
   vec3 jew=precious(alloy,N,q,r,id);
   if(k==3.){
     float shine=dot(spin*N,normalize(vec3(-.9,.4,.61)));
     vec3 ice=.55+.45*cos(vec3(1.1,3.45,5.7)+1.16*a+time+shine*5.6);
     float sparkle=pow(.5+.5*sin(6.5*a+shine*8.+time*1.67),3.);
     if(finish==8){
      c=mix(jew*.85,jew*.24+.61*ice,.22)+.116*energy;
      c=c*(.6+.43*sparkle)+vec3(.74,.91,1.)*.58*sparkle;
     }else{
      float g=.62+.38*sin(8.73*shine+2.*a+time*.76);
      vec3 gl=mix(vec3(.118,.45,.93),vec3(.73,.31,1.),.5+.5*cos(shine*2.+a*4.-time*1.4));
      c=.31*jew+gl*(.163+.63*g*abs(shine))+.12*ice+vec3(.47,.85,1.)*(.83*sparkle+.23*energy);
      c*=.69+.26*pow(sat(1.-abs(sin(12.*a))),2.);
      c+=vec3(.28,.65,.89)*bell((r-.842)*112.)*sparkle;
     }
   }else if(finish==9){
      float heat=.54+.79*pow(.5+.5*sin(4.*a-time*1.88+aim.x*1.93),5.)+.36*flash+.48*energy;
      c=.21*jew+alloy*(.45+.77*heat)*(.66+.45*noise(q*39.)+.38*sat(N.y));
      c+=alloy*.53*bell(shape*6.);
   }else c=.72*jew+.29*alloy;
 }else if(k==4.&&finish==5)c=iris(q,a,r,round(8.*uv.x));
 if(k==5.)c=alloy*(.76+.28*cos(time*2.7+6.*a)+.73*energy+.22*flash)+.141;
 if(finish==0){
   float spark=pow(sat(.5+.5*cos(a-time*1.78)),8.);
   if(abs(r-.818)<.037&&alloy.z>alloy.x*1.44)c+=vec3(.095,.52,1.)*(.16+.66*spark+.75*energy);
 }else if(finish==1){
   float v=r-.815-.084*sin(a*9.);
   c+=vec3(.28,.57,.98)*.67*bell(56.*v)*pow(.5+.5*cos(2.*a-time*2.36),7.);
 }else if(finish==2){
   float wave=cos(2.*a+time*1.41+aim.x);
   float cut=smoothstep(-.4,.56,wave);
   if(k==0.)c=mix(c*vec3(.66,.91,.96),c*vec3(1.36,1.22,.86),cut)+vec3(.71,.41,.12)*bell((wave-.15)*4.1)*.44;
 }else if(finish==4){
   c+=vec3(.98,.74,.31)*(.273+.29*focus)*bell(shape*5.)*ao;
 }else if(finish==5){
   c+=vec3(.55,.024,.008)*bell((r-.818)*10.)*(.26+.18*cos(time*3.13+3.*a));
 }else if(finish==6){
   float emerald=smoothstep(.04,.22,alloy.g-alloy.r);
   float spec=pow(sat(dot(spin*N,normalize(vec3(.26+aim.x*.38,-.36+aim.y*.36,.8)))),18.);
   vec3 scales=alloy*(.98+.19*pulse+.31*energy)+c*.088;
   scales+=vec3(.91,.77,.51)*spec*lum(alloy)*(.16+.33*focus);
   scales+=vec3(.04,.69,.32)*emerald*(.47+.31*focus+.12*cos(3.*time));
   c=mix(c,scales,smoothstep(.636,.647,r)*(1.-smoothstep(.974,.984,r)));
 }else if(finish==7&&r>.931){
   float pointer=time*.75+1.55*dial;
   c+=vec3(1.,.69,.37)*.72*pow(.5+.5*cos(pointer-a),92.);
 }else if(finish==8){
   float moon=smoothstep(.1,.67,cos(2.*a+time*1.73+.62*aim.x));
   c*=vec3(1.)-moon*vec3(.39,.33,.16);
   c+=vec3(.55,.83,1.)*bell((moon-.71)*5.)*.33;
 }else if(finish==9){
   c+=vec3(1.,.55,.15)*.28*pow(.5+.5*cos(2.*a-time*1.81),3.);
 }else if(finish==10){
   c+=.16*vec3(.43,.71,1.)*bell(shape*6.);
 }
 float sector=finish==0?4.:finish==1?6.:finish==2?9.:finish==4?6.:finish==8?16.:finish==10?24.:8.;
 float at=(fract(uv.x*sector+.5)-.5)*TAU/sector;
 vec2 offset=vec2(at*.822,r-.822);
 float twinkle=pow(sat(.5+.5*cos((TAU*floor(uv.x*sector+.5)/sector)*3.+time*1.22+1.54*aim.x)),18.);
 if(finish!=5&&finish!=6&&finish!=7){
   float fire=bell(length(offset)*59.)+.75*bell(offset.x*407.)*bell(offset.y*24.)+.86*bell(offset.y*323.)*bell(offset.x*19.);
   c+=mix(vec3(1.),secondary,.34)*fire*twinkle*(.34+.031*tier+.61*focus);
 }
 c+=mix(specMetal(),vec3(1.),.58)*(energy*.32+.105*pulse+.081*flash)*(.36+.64*ao);
 return c;
}
vec4 filtered(vec2 uvLocal){
 vec2 px=max(fwidth(uvLocal),1./vec2(textureSize(icon,0))*.58);
 float level=max(0.,log2(px.x*float(textureSize(icon,0).x))-.91);
 vec4 center=textureLod(icon,uvLocal,level);
 vec4 outer=vec4(0.);
 for(int i=0;i<4;i++){
  vec2 s=vec2(cos(1.5708*float(i)),sin(1.5708*float(i)));
  outer+=textureLod(icon,uvLocal+px*s*.72,level)*.25;
 }
 vec4 z=center+clamp((center-outer)*.37,vec4(-.05),vec4(.05));
 z.a=center.a;z.rgb=clamp(z.rgb,0.,z.a);return z;
}
vec2 iconSlope(vec2 q,float s,float lod){
 vec2 e=vec2(s,0);
 return vec2(iconHeight(q-e,lod)-iconHeight(q+e,lod),iconHeight(q-e.yx,lod)-iconHeight(q+e.yx,lod));
}
vec3 vault(vec2 q){
 float a=atan(q.y,q.x),r=length(q),gr=wear(q);
 float v=field(q*9.);
 vec3 metal=specMetal();
 vec3 shade=mix(vec3(.047,.04,.038),metal*.22,.13+.57*v)+primary*.028;
 float twist=sin(a*16.+r*62.+time*.135)*cos(12.*a-46.*r);
 float radial=pow(max(0.,cos(170.*a)),16.)*.45;
 float pattern=pow(abs(twist),5.)+.33*radial;
 if(finish==7)pattern=.34*radial+.47*pow(abs(cos(32.*a+r*18.)),18.);
 if(finish==2)pattern=pow(.5+.5*cos(16.*a+.52*cos(31.*r)),9.)*.7;
 if(finish==8)shade+=.12*vec3(.55,.6,.89)*v;
 if(finish==5){
  float f=abs(field(q*7.+.24*noise(q*70.))-.54);
  shade+=vec3(1.,.23,.014)*(.31+.21*sin(time*2.+a*4.))*bell(110.*f)*smoothstep(.33,.64,r);
  pattern*=.23;
 }
 float ambient=.74+.34*abs(cos(2.*a+.91*time));
 vec3 c=shade+metal*(.137*pattern+.52*gr)*ambient;
 c+=metal*(.146*bell((r-.614)*287.)+.2*bell((r-.635)*180.));
 c+=secondary*bell((r-.59)*27.)*(.045+.033*focus+.11*flash);
 if(finish==10)c=.42*c+.81*cosmos(q*1.64+aim*.16);
 if(finish==8)c*=vec3(.4,.57,1.);
 if(finish==6)c+=vec3(.07,.16,.083)*(.62+.48*sin(3.*a+time+r*6.));
 if(finish==3&&q.x<0.)c*=vec3(.74,1.,1.93);
 if(finish==9)c+=vec3(.63,.291,.046)*smoothstep(.16,.66,r)*(.36+.23*cos(36.*a+time));
 return max(vec3(0),c);
}
vec3 center(){
 vec2 q=local;
 vec2 st=iconUV(q);
 float r=length(q);
 // Use hardware anisotropic filtering at grazing angles.
 float facing=abs(spin[2].z);
 vec4 art=mix(texture(icon,st),filtered(st),smoothstep(.21,.63,facing));
 float inside=step(0.,min(st.x,st.y))*step(max(st.x,st.y),1.);
 art*=inside;
 vec3 c=vault(q);
 float lod=max(0.,log2(float(textureSize(icon,0).x)/512.));
 // A narrow, symmetric seam stays in the plane of the metal.
 float seam=textureLod(icon,st,lod+1.45).a;
 c*=1.-.56*seam*inside;
 vec3 base=art.rgb/max(.001,art.a);
 vec2 v=1.28*iconSlope(st,.006,lod+1.43)+.781*iconSlope(st,.02,lod+2.8)+.52*iconSlope(st,.046,lod+4.48);
 vec3 n=normalize(vec3((v+q*.62)*smoothstep(.01,.51,facing),1.));
 vec3 glint=bgLight(spin*n,.133);
 float l=smoothstep(.031,.74,lum(base));
 vec3 obj=base*(.904+.097*l)+.112*base*(glint-.23)+.078*glint*l;
 obj+=secondary*pow(1.-sat((spin*n).z),1.85)*.098;
 float cursor=bell((q.x-aim.x*.61+q.y*.325-aim.y*.29)*6.);
 obj+=mix(vec3(1.),secondary,.43)*(.14*cursor*focus+.059*flash)*(.18+.82*l)*(.48+.47*glint);
 if(finish==10){
  vec2 m=(st-vec2(.508,.398))/vec2(.345,.309);
  float glass=1.-smoothstep(.82,.975,length(m));
  obj=mix(obj,.14*obj+.97*reflection(m),glass);
 }else if(finish==9){
  float warm=.6+.37*sin(2.2*time);
  obj+=vec3(.33,.155,.022)*warm*l*focus;
 }else if(finish==5){
  obj+=vec3(.19,.019,.018)*pow(.5+.5*sin(time*3.),3.)*l;
 }
 return mix(c,obj,art.a);
}
vec3 backSide(){
 vec2 q=local;
 float r=length(q);
 vec2 dd=vec2(max(1./1536.,fwidth(uv.x)*.59),0.);
 vec4 data=texture(reverseFace,uv);
 float dx=texture(reverseFace,uv-dd).r-texture(reverseFace,uv+dd).r;
 float dy=texture(reverseFace,uv-dd.yx).r-texture(reverseFace,uv+dd.yx).r;
 float grain=wear(q);
 vec2 slope=.0044*vec2(dx,-dy)/dd.x;
 vec3 n=normalize(vec3(slope+grain+vec2(-q.x,q.y)*1.94*bell((r-.983)*100.),-1.));
 vec3 alloy=mix(vec3(.17,.139,.126)+primary*.057,specMetal(),smoothstep(.096,.58,data.g));
 if(data.b>.54&&r<.941)alloy=mix(alloy,secondary,.63);
 float ao=.7+.3*data.r;
 vec3 color=light(n,alloy,.146,ao,grain);
 color+=primary*.23*data.b*data.b;
 float axis=atan(q.y,q.x);
 float t=time*.84+.8*aim.x;
 float wave=.5+.5*cos(axis*(tier>7.5?4.:2.)+t);
 if(r>.5&&r<.721){
  color+=secondary*pow(wave,8.)*data.g*(.21+.53*focus+.015*tier);
 }
 vec2 z=q+vec2(0.,.074);
 float lens=length(z);
 if(lens<.122&&finish!=10)color+=secondary*data.b*(.16+.23*wave+.34*focus);
 if(finish==5&&lens<.122)color+=vec3(1.,.13,.017)*bell(length((z+aim*.034)*vec2(54.,11.)))*.82;
 if(finish==9&&lens<.12)color+=vec3(1.,.62,.24)*(.38+.24*sin(3.*time));
 if(finish==10){
   if(lens<.122)color=mix(color,reflection(z/.117),.98);
   if(r<.684)color+=cosmos(q*1.87+aim*.13)*(.43-.39*data.g);
   if(r>.477&&r<.68)color+=mix(primary,secondary,wave)*(data.g*.27+.13)*bell((r-.577-.042*cos(6.*axis+t))*131.);
   if(r>.92)color+=secondary*data.g*wave*.47;
 }
 return color;
}
vec3 edgeColor(){
 float angle=uv.x*TAU;
 float d=abs(uv.y-.5);
 float v=sin(angle*160.)*1.02*(1.-smoothstep(.34,.432,d));
 vec3 n=normalize(vec3(circle(angle)+vec2(cos(angle),sin(angle))*v,(uv.y-.5)*.36));
 vec3 alloy=specMetal()*(.73+.15*cos(angle*160.));
 if(finish==0||finish==5)alloy*=.69;
 float ao=.62+.38*smoothstep(-1.,1.,cos(angle*160.));
 if(d>.36){ao=.73+.21*sin(d*144.);alloy=specMetal();}
 return light(n,alloy,.15,ao,0.);
}
vec3 cog(){
 vec2 q=local;
 float r=length(q),a=atan(q.x,-q.y);
 float teeth=gearEdge(a);
 float spoke=abs(sin(a*3.));
 if(r<.584&&r>.302&&spoke>.43)discard;
 float bevel=bell((r-.689)*52.)+bell((r-.6)*75.)+bell((r-.303)*52.);
 float slot=abs(q.x+.21*q.y);
 float edge=smoothstep(.75,.94,r/teeth);
 float ny=1.13*bevel-.68*bell((r-.534)*55.)+edge*1.14;
 vec2 normal=normalize(q+.0001)*ny;
 if(r<.224){
  normal+=q*3.;
  normal+=vec2(sign(q.x+.21*q.y),.21)*bell((slot-.041)*56.);
 }
 normal+=vec2(q.y,-q.x)*sin(a*10.)*edge*1.4;
 float axis=instance*TAU/22.+gearTime(instance);
 vec3 n=normalize(vec3(turn(axis)*normal,1.));
 vec3 color=mod(instance,2.)<.5?vec3(1.,.686,.264):vec3(.9,.43,.159);
 if(r<.252)color=vec3(.69,.754,.82);
 if(r<.212&&mod(instance,2.)>.5){
   return precious(vec3(.76,.054,.05),normalize(vec3(q*3.8,1.)),q,r,instance)*vec3(1.,.38,.41);
 }
 if(r<.203&&slot<.041)color*=.18;
 if(r>.247&&r<.29)color*=.32;
 return light(n,color,.092,.65+.35*smoothstep(.596,.717,r),wear(q*.13))+vec3(.13,.077,.025)*bevel;
}
vec3 facets(){
 float u=abs(local.x),v=local.y;
 float a=satelliteAngle(instance);
 float side=sign(cos(TAU*uv.x));
 float x=local.x;
 float key=sign(x)*(.53+.21*step(.48,u));
 float k=cos(PI*v);
 vec2 axis=circle(a);
 vec2 crossaxis=vec2(cos(a),sin(a));
 vec3 n=normalize(vec3(axis*(v<.32?-.62:.23)+crossaxis*key,side));
 float core=.71-.24*smoothstep(.43,1.,v);
 float edge=(u-core);
 float h=dot(spin*n,vec3(-.67,-.28,.63));
 float beam=.5+.5*cos(3.*a+1.47*time+.94*aim.x);
 float burst=pow(beam,5.);
 float fillet=bell((u-.717)*46.)+.73*bell(x*23.)+.51*bell((v-.314)*89.);
 vec3 base=specMetal();
 vec3 metal=light(n,base,.074,.94,.013);
 if(finish==5){
  metal*=vec3(.86,.59,.41);
  metal+=vec3(.94,.028,.008)*.69*bell(x*8.)*v;
 }else if(finish==8){
  metal=mix(metal,vec3(.38,.436,1.),.21);
  if(u<.72)metal=precious(vec3(.29,.28,.663),n,local,v,instance)*.77;
  float dissolve=cos(2.*a+time*1.73+v*1.37);
  if(dissolve>.73)discard;
  metal+=vec3(.37,.75,1.)*.65*bell((dissolve-.72)*12.);
 }else if(finish==9){
  if(u<.63)metal=mix(metal,vec3(1.,.694,.216)*(.74+.28*h),.49);
  metal+=vec3(1.,.77,.36)*(.12+.39*burst+.17*focus);
  if(mod(instance,4.)==0.&&u<.37)metal+=vec3(.36,.38,.42);
 }else if(finish==10){
  bool main=instance<23.5;
  vec3 col=mix(vec3(.21,.736,1.),vec3(.891,.37,.98),.5+.5*sin(a*3.+h*4.+time));
  vec3 tint=main?col:vec3(.37,.31,.87);
  if(edge<0.){
    float partIndex=step(.0,k-.33*x);
    float l=pow(.5+.5*sin(x*.41+time*2.1+instance+4.23*h+partIndex*3.),4.);
    vec3 sky=bgLight(spin*n,.079);
    float bend=floor(4.*u-3.*v);
    float split=.63+.37*cos(bend*2.+instance*2.6+time*1.16);
    vec3 facets=mix(tint,vec3(.053,.149,.52),.35*(1.-partIndex));
    metal=.19*sky+facets*(.12+.54*split+.27*max(.0,h)+.27*l)+.056*metal+.45*vec3(.71,.86,1.)*l;
    metal+=vec3(.08,.29,.38)*bell((v+.22*x-.5)*27.);
    metal+=vec3(.48,.87,1.)*bell((u-.39)*46.)*burst;
  }else{metal*=.74+.19*sin(v*81.);metal+=base*.23*bell((v-.37)*34.);}
  metal+=vec3(.37,.79,1.)*burst*bell((v-.86)*8.)*.62;
 }else metal+=.173*burst*base;
 if(finish==9)metal*=.82+.095*cos(63.*x+v*1.1);
 return metal+base*fillet*.23+vec3(.99,.94,.81)*burst*fillet*.31;
}
vec3 orbit(){
 float a=atan(world.x,-world.y);
 vec3 color=specMetal();
 if(finish==8)color=vec3(.38,.466,.95);
 if(finish==10&&instance>.5)color=vec3(.62,.723,1.);
 float z=.55+.44*cos(uv.x*TAU*126.);
 float ray=.5+.5*cos(a*4.+time*2.);
 vec3 c=color*(.32+.34*z+.42*abs(local.y))*(.62+.36*abs(local.y));
 if(finish==8&&cos(4.*TAU*uv.x)>.6)discard;
 return c+vec3(.76,.89,1.)*pow(ray,13.)*(.62+.36*focus);
}
vec3 satellite(){
 vec3 n=vec3(local,cos(uv.y*PI));
 if(finish==7)return light(n,vec3(.86,.92,1.),.046,1.,0.)+.16;
 float mu=length(local);
 vec3 glow=mix(vec3(.16,.86,1.),vec3(.87,.49,1.),.5+.5*sin(instance+time));
 if(mu>.738)return light(n,specMetal(),.054,1.,.0)+.13;
 return glow*(.58+.18*cos(time*3.+instance))+.29*precious(glow,n,local,mu,instance)+vec3(.88,.93,1.)*bell(mu*3.);
}
void main(){
 vec3 color;
 if(part==0){if(length(local)>.662)discard;color=center();}
 else if(part==1)color=rim();
 else if(part==2){if(length(local)>.998)discard;color=backSide();}
 else if(part==3)color=edgeColor();
 else if(part==4)color=cog();
 else if(part==6)color=facets();
 else if(part==7)color=orbit();
 else if(part==8)color=satellite();
 else{
  float m=sin(uv.x*TAU*92.-dial*4.2-time*.9);
  float k=sin(TAU*uv.y);
  vec3 N=normalize(vec3(circle(uv.x*TAU)*(-k)+m*.2,1.));
  color=light(N,vec3(1.,.72,.35),.118,.86+.14*m,0.);
  if(uv.y>.4&&uv.y<.61)color*=.33;
 }
 float f=dot(world.xy,vec2(.88,.419))+.05*world.z;
 float sweep=bell((f-(flash*2.93-1.45))*7.3);
 color+=vec3(1.,.938,.81)*sweep*(.11+.38*lum(color));
 color=max(vec3(0.),color);
 color=min(vec3(.876),color)+.124*(1.-exp(-max(color-.876,vec3(0.))*6.2));
 result=vec4(color,1.);
}`;
const TAU=2*Math.PI,PI=Math.PI;
const numerals='I II III IV V VI VII VIII IX X XI'.split(' ');

const looks=[
 ['First Light','Iron, azurite & copper','558ebf','88d5ff','Light runs through the blue stone in a hammered iron rim.'],
 ['Twin Currents','Woven silver & sapphire','75a9fc','b3e9ff','Two strands of silver weave through six sapphire crosses.'],
 ['The Crucible','Brass, amber & verdigris','e9982f','ffdb7c','A wave of gold travels through the alchemical seals.'],
 ['The Two Courts','Lapis, gold & ruby','5375f9','fec45d','One ruby crown joins the blue and gold halves of the coin.'],
 ['Gilded Flight','Feathered gold & citrine','ffd484','fff3bf','Gold feathers catch the light in pairs as the tips rise.'],
 ['The Watcher','Bloodstone, ivory & obsidian','df2421','ff7832','Eight eyes blink and turn toward the light beneath the bone.'],
 ['Ouroboros','Antique bronze & emerald','b78c4c','68fdbb','A single emerald-eyed viper coils around the three faces of Chaos.'],
 ['Wheel of Fortune','Clockwork brass & enamel','c97c48','ffce89','A silver ball races past red and black pockets on 22 working gears.'],
 ['Vanishing Moon','Platinum, opal & moonstone','8175eb','99eefc','Broken crescents vanish and reform around a ring of moonstones.'],
 ['The Ascendant','Sun gold, ivory & fire opal','ff9832','fff5ba','A crown of 48 rays opens around the stained glass as the sun rises.'],
 ['Infinity','Mirror glass, crystal & gold','75ccff','da9bff','Two rings of crystal unfold around a star field reflected into infinity.']
];
const rgb=hex=>hex.match(/../g).map(x=>parseInt(x,16)/255);
const sat=t=>Math.max(0,Math.min(1,t)),smooth=t=>sat(t)**2*(3-2*sat(t));

async function imageData(src){
 const image=new Image();image.src=src;await image.decode();return image;
}
async function buildEngine(canvas,gl,decoded,plates,current){
 const images=window.SSERankArt;
 // Keep the interactive still available while the GPU builds the relief.
 // Even querying COMPILE_STATUS before linking can stall the price overlay.
 const parallel=gl.getExtension("KHR_parallel_shader_compile");
 if(!parallel)return null;
 const pr=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   gl.attachShader(pr,s);gl.deleteShader(s);
 }
 gl.linkProgram(pr);
 const deadline=performance.now()+15000;
 while(current()&&!gl.isContextLost()){
   if(gl.getProgramParameter(pr,parallel.COMPLETION_STATUS_KHR))break;
   if(performance.now()>deadline){gl.deleteProgram(pr);return null;}
   await new Promise(requestAnimationFrame);
 }
 if(!current()||gl.isContextLost())return null;
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){
   const error=gl.getProgramInfoLog(pr);
   gl.deleteProgram(pr);
   throw Error(error);
 }
 gl.useProgram(pr);gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 const uniforms=new Map(),u=n=>{if(!uniforms.has(n))uniforms.set(n,gl.getUniformLocation(pr,n));return uniforms.get(n)};
 function patch(nx,ny){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const v=new Float32Array(2*(nx+1)*(ny+1)),triangle=new Uint32Array(nx*ny*6);
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    const i=y*(nx+1)+x;v[i*2]=x/nx;v[i*2+1]=y/ny;
    if(x<nx&&y<ny){const j=(y*nx+x)*6;
     triangle[j]=i;triangle[j+1]=i+1;triangle[j+2]=i+nx+1;
     triangle[j+3]=i+1;triangle[j+4]=i+nx+2;triangle[j+5]=i+nx+1;
    }
  }
  const points=gl.createBuffer(),indices=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,points);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangle,gl.STATIC_DRAW);
  return {vao,count:triangle.length};
 }
 const meshes=[patch(1,1),patch(512,42),patch(80,80),patch(640,10),patch(60,8),patch(390,5),patch(32,16),patch(288,8),patch(24,12)];
 const ext=gl.getExtension('EXT_texture_filter_anisotropic');
 function texture(img,wrap=false,premult=false){
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,premult);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.generateMipmap(gl.TEXTURE_2D);return tex;
 }
 const materials=[],portraits=[];
 let rev=null,oldIndex=-1;
 function bind(unit,tex,label){
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(u(label),unit);
 }
 function part(k,n=1){
  const m=meshes[k];gl.bindVertexArray(m.vao);gl.uniform1i(u('part'),k);gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0,n);
 }
 function draw(o){
  const {i,k,yaw,pitch,clock,gaze,point,sweep,scale,dial}=o;
  const icon=images[items[i].id];
  const recipe=looks[k];
  if(!materials[k])materials[k]=[texture(plates[k][0],true),texture(plates[k][1],true)];
  if(!portraits[i])portraits[i]=texture(decoded[i],false,true);
  if(oldIndex!==i){
    if(rev)gl.deleteTexture(rev);
    rev=texture(makeBack(i));oldIndex=i;
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sx=Math.sin(pitch),cx=Math.cos(pitch);
  gl.uniformMatrix3fv(u('spin'),false,[cy,sy*sx,-sy*cx, 0,cx,sx, sy,-cy*sx,cy*cx]);
  gl.uniform1f(u('time'),clock);gl.uniform1i(u('finish'),k);
  gl.uniform1f(u('tier'),i);gl.uniform1f(u('dial'),dial);
  gl.uniform1f(u('enlarge'),scale);gl.uniform1f(u('focus'),gaze);
  gl.uniform1f(u('flash'),sweep);gl.uniform2fv(u('aim'),point);
  gl.uniform3fv(u('primary'),rgb(recipe[2]));gl.uniform3fv(u('secondary'),rgb(recipe[3]));
  gl.uniform2f(u('anchor'),icon.cx/icon.w,icon.cy/icon.h);
  gl.uniform2f(u('faceSize'),icon.scale,icon.scale*icon.h/icon.w);
  bind(0,portraits[i],'icon');bind(1,materials[k][0],'die');bind(2,materials[k][1],'paint');bind(3,rev,'reverseFace');
  part(3);
  if(cy*cx<.29)part(2);
  if(cy*cx>-.29){part(1);part(0);if(k===7){part(4,22);part(5)}}
  if(k===4||k===5||k>=8)part(6,[0,0,0,0,12,8,0,0,16,48,36][k]);
  if(k>=8)part(7,k===10?2:1);
  if(k===7||k===10)part(8,k===10?6:1);
 }
 return {gl,draw};
}

function makeBack(i){
 const work=document.createElement('canvas'),size=768,R=size/2;
 work.height=work.width=size;
 const c=work.getContext('2d');
 c.translate(R,R);c.scale(R,R);
 const gold='#dcff05',deep='#361d00',medium='#998c0a',light='#ffff14',enamel='#a530ff';
 function ring(r,width,col){
  c.beginPath();c.arc(0,0,r,0,TAU);c.lineWidth=width;c.strokeStyle=col;c.stroke();
 }
 function path(nodes,width,col,close=true,fill=false){
  c.beginPath();for(const p of nodes)c.lineTo(...p);if(close)c.closePath();
  if(fill){c.fillStyle=col;c.fill()}else{c.lineWidth=width;c.strokeStyle=col;c.stroke()}
 }
 function point(theta,r){return [r*Math.sin(theta),-r*Math.cos(theta)]}
 function curve(label,radius,bottom=false){
  c.save();
  const step=Math.min(.117,(bottom?2.45:2.86)/label.length);
  c.font='bold '+Math.min(.128,step*1.09)+'px Georgia';c.textAlign='center';c.textBaseline='middle';
  c.fillStyle=light;
  for(let j=0;j<label.length;j++){
   const delta=(j-(label.length-1)/2)*step*(bottom?-1:1);
   c.save();c.rotate(delta);c.fillText(label[j],0,bottom?radius:-radius);c.restore();
  }
  c.restore()
 }
 c.fillStyle='#161100';c.fillRect(-1,-1,2,2);
 for(let j=0;j<5;j++){
  const p=[];
  for(let k=0;k<=900;k++){
   const a=k*TAU/900;
   p.push(point(a,.555+.018*j+.075*Math.sin(a*[12,14,9,16,24,16,9,22,16,32,36][i]+j*.61)));
  }
  path(p,.0038,'#564109')
 }
 for(let i=0;i<144;i++){
  c.rotate(TAU/144);
  path([[-.009,-.942],[.001,-.961],[.009,-.942],[0,-.923]],.001,i%3===0?light:medium,true,true);
  path([[0,-.716],[0,i%4?-.688:-.672]],i%4?.003:.007,medium,false);
 }
 for(const [r,w,col] of [[.994,.064,gold],[.958,.007,deep],[.923,.007,gold],[.908,.012,light],[.892,.004,gold],[.742,.009,gold],[.735,.005,light],[.714,.004,gold],[.671,.007,medium],[.49,.006,medium]]){
  ring(r,w,col);
 }
 curve("STILL SANE, EXILE?",.817);
 curve(items[i].name.toUpperCase(),.827,true);
 for(let j=0;j<2;j++){
  c.save();c.rotate(j*PI);
  path([[.818,-.138],[.847,-.03],[.888,0],[.847,.03],[.818,.138],[.786,.03],[.749,0],[.786,-.03]],.006,light);
  path([[.818,-.068],[.85,0],[.818,.068],[.783,0]],0,enamel,true,true);
  c.restore();
 }
 // Every rank carries its own maker's marks behind the eye.
 const count=[4,6,9,8,12,8,3,22,16,24,12][i];
 for(let j=0;j<count;j++){
  c.save();c.rotate(j*TAU/count);
  const L=.588;
  const u=i>6?.029:.042;
  if(j!=Math.floor(count/2)||count%2){
   if(i===1){
    path([[-.046,-L],[.046,-L]],.019,gold,false);
    path([[0,-L-.046],[0,-L+.046]],.019,light,false);
   }else if(i===2||i===5){
    path([[0,-L-.047],[.043,-L+.031],[-.043,-L+.031]],.011,gold);
    path([[0,-L-.02],[.021,-L+.017],[-.021,-L+.017]],.01,enamel,true,true);
   }else if(i===6){
    for(let j=-2;j<=2;j++){
     c.save();c.rotate(j*.115);path([[0,-L-.062],[.031,-L],[0,-L+.043],[-.031,-L]],.008,j===0?enamel:gold,true,true);c.restore();
    }
   }else{
    path([[0,-L-.065],[u,-L],[0,-L+.052],[-u,-L]],.007,gold);
    path([[0,-L-.044],[u*.63,-L],[0,-L+.031],[-u*.63,-L]],.007,i===9?light:enamel,true,true);
   }
  }
  c.restore();
 }
 c.save();c.translate(0,-.074);
 for(let i=0;i<2;i++){
  c.save();c.rotate(i*PI);
  const crown=[[0,-.497],[.101,-.193],[.354,-.255],[.274,-.045]];
  path(crown,.021,light,false);path(crown.map(pt=>[-pt[0],pt[1]]),.021,light,false);
  path([[0,-.42],[.056,-.198],[0,-.229],[-.056,-.198]],.01,medium,true,true);
  for(let j=0;j<2;j++){
   c.beginPath();c.moveTo(-.438,0);c.quadraticCurveTo(0,-.421+j*.095,.438,0);c.strokeStyle=j?gold:light;c.lineWidth=j?.009:.019;c.stroke();
  }
  c.restore();
 }
 ring(.146,.016,gold);ring(.122,.006,medium);
 c.beginPath();c.moveTo(0,-.108);c.quadraticCurveTo(.099,0,0,.108);c.quadraticCurveTo(-.099,0,0,-.108);c.fillStyle=enamel;c.fill();c.lineWidth=.011;c.strokeStyle=light;c.stroke();
 c.restore();
 // A raised number tablet and the point at which this rank unlocks.
 const border=[[-.187,.312],[-.107,.275],[.107,.275],[.187,.312],[.187,.48],[.115,.507],[-.115,.507],[-.187,.48]];
 path(border,0,'#181600',true,true);path(border,.011,gold);
 c.save();c.textAlign='center';c.textBaseline='middle';
 c.font='bold .148px Georgia';c.fillStyle=light;c.fillText(numerals[i],0,.395,.309);
 c.font='bold .072px Georgia';c.fillStyle='#170d00';c.fillRect(-.244,.533,.488,.103);
 c.fillStyle=light;c.fillText(items[i].kills+' KILLS',0,.588);
 c.restore();
 return work;
}
  // Reuse one coin across short dashboard visits. Forcing context loss on
  // hide can synchronously wait for the GPU compiler on the hotkey path.
  let cachedCoin;
  // Keep the complete effect running while the PoE 2 rank is visible. The
  // still image covers loading, reduced motion and unavailable WebGL.
  function mount(stage, canvas, coin, quality, getMaps) {
    const i = Number(stage.dataset.tier);
    const controller = new AbortController();
    const { signal } = controller;
    const still = stage.querySelector(".rank-still");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const size = quality === "low" ? 288 : quality === "mid" ? 360 : 432;
    if (cachedCoin?.tier === i && cachedCoin.size === size && !cachedCoin.gl.isContextLost()) {
      clearTimeout(cachedCoin.timer);
      if (canvas !== cachedCoin.canvas) canvas.replaceWith(cachedCoin.canvas);
      canvas = cachedCoin.canvas;
    } else {
      cachedCoin = null;
    }
    const { PI } = Math;
    let engine, loading = false, unavailable = false, visible = false, hovering = false;
    let frame = 0, last = 0, lastMove = 0, shineStart = 0, clock = 2.19;
    let goal = 0, yaw = 0, pitch = 0, gaze = 0, x = 0, y = 0, drag = null, moved = false;
    let covered = !!document.getElementById("unique-vault")?.open, generation = 0;
    const awake = () => visible && !covered && stage.isConnected && !document.hidden && !signal.aborted;
    function pause() {
      cancelAnimationFrame(frame);
      frame = last = 0;
    }
    function face() {
      const back = !!(Math.round(goal / PI) % 2);
      const src = back ? coin.reverse : coin.still;
      if (still.getAttribute("src") !== src) still.src = src;
      stage.setAttribute("aria-pressed", String(back));
    }
    function fallback() {
      pause();
      delete stage.dataset.ready;
      stage.dataset.fallback = "";
      face();
    }
    function wake() {
      if (!frame && engine && awake() && !reduced.matches) {
        frame = requestAnimationFrame(paint);
      }
    }
    function paint(now) {
      frame = 0;
      if (!engine || !awake() || reduced.matches) return;
      const dt = Math.min(.055, last ? (now - last) / 1000 : 1/60);
      const active = hovering || !!drag || stage.matches(":focus-visible");
      const turning = active || now-lastMove < 650 || Math.abs(yaw-goal) > .002;
      const interval = turning ? (quality==="low" ? .029 : .012) : (quality==="low" ? .04 : .030);
      if (last && dt < interval) return wake();
      last = now;
      clock += dt;
      const alpha = 1 - Math.exp(-dt * (drag ? 28 : 11));
      const tilt = hovering && !drag ? .33 : 0;
      const dest = goal + tilt*x;
      yaw += (dest-yaw)*alpha;
      pitch += (-y*(drag ? .7 : tilt*.89)-pitch)*alpha;
      // Let go of the cursor tilt without folding the coin's moving parts.
      const focus = active ? 1 : .90+.09*Math.sin(clock*1.57);
      gaze += (focus-gaze)*alpha;
      const phase = Math.max(0, (now-shineStart)/970);
      const sweep = smooth(phase % 3.6);
      engine.draw({i,k:i,yaw,pitch,clock,gaze,point:[x,y],sweep,scale:1,dial:clock*.68});
      if (!stage.hasAttribute("data-ready")) {
        stage.dataset.ready = "";
        delete stage.dataset.fallback;
      }
      wake();
    }
    async function activate() {
      if (!awake() || reduced.matches || unavailable || loading) return;
      if (engine) return wake();
      loading = true;
      const job = ++generation;
      try {
        let entry = cachedCoin;
        if (entry?.canvas !== canvas) {
          // Avoid creating a GPU context for a transient dashboard during hotkeys.
          await new Promise(resolve => setTimeout(resolve, 250));
          if (generation !== job || !awake() || reduced.matches) return;
          // Skip the relief files entirely if the WebView cannot draw 3D.
          const gl = canvas.getContext("webgl2", {alpha:true,antialias:true,premultipliedAlpha:true,depth:true,preserveDrawingBuffer:false});
          if (!gl) {
            unavailable = true;
            return fallback();
          }
          const maps = await getMaps();
          if (generation !== job || !awake() || reduced.matches) return;
          const [icon, die, paint] = await Promise.all([coin.detail, ...maps].map(imageData));
          if (generation !== job || !awake() || reduced.matches || gl.isContextLost()) return;
          canvas.width = canvas.height = size;
          const decoded = [], plates = [];
          decoded[i] = icon;
          plates[i] = [die, paint];
          entry = cachedCoin = {tier:i, size, canvas, gl};
          entry.ready = buildEngine(canvas, gl, decoded, plates, () => cachedCoin === entry);
        }
        const next = await entry.ready;
        if (signal.aborted || job !== generation || entry.gl.isContextLost()) return;
        engine = next;
        if (!engine) { unavailable = true; return fallback(); }
        shineStart = performance.now();
        wake();
      } catch (error) {
        if (signal.aborted || generation !== job) return;
        unavailable = true;
        console.warn("Using static rank artwork", error);
        fallback();
      } finally { if (job === generation) loading = false; }
    }
    function shine() {
      shineStart = lastMove = performance.now();
      if (reduced.matches) return;
      if (!engine) {
        stage.classList.remove("is-shining");
        void stage.offsetWidth;
        stage.classList.add("is-shining");
      }
      activate();
    }
    function track(e) {
      if (reduced.matches) return;
      const rect = stage.getBoundingClientRect();
      x = Math.max(-1, Math.min(1, (e.clientX-rect.left)*2/rect.width-1));
      y = Math.max(-1, Math.min(1, (e.clientY-rect.top)*2/rect.height-1));
      lastMove = performance.now();
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX-drag.x;
        if (Math.abs(dx) > 4) moved = true;
        if (moved) goal = drag.base + dx*PI/(rect.width*.62);
      }
      if (!engine) {
        stage.style.setProperty("--tilt-x", x*14+"deg");
        stage.style.setProperty("--tilt-y", -y*14+"deg");
      }
      if (!hovering) { hovering = true; shine(); } else if (!engine) activate(); else wake();
    }
    function flip() {
      goal = (Math.round(goal/PI)+1)*PI;
      face();
      shine();
    }
    function reset() {
      hovering = false;
      drag = null;
      goal = Math.round(goal/PI)*PI;
      x = y = 0;
      lastMove = performance.now();
      stage.style.removeProperty("--tilt-x");
      stage.style.removeProperty("--tilt-y");
      face();
      wake();
    }
    function visibility() {
      const paused = !awake() || reduced.matches;
      stage.toggleAttribute("data-paused", paused);
      if (paused) { reset(); fallback(); }
      else if (stage.matches(":hover, :focus-visible")) {
        hovering = stage.matches(":hover");
        shine();
      } else activate();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibility();
    });
    observer.observe(stage);
    document.addEventListener("visibilitychange", visibility, {signal});
    reduced.addEventListener("change", visibility, {signal});
    window.addEventListener("blur", reset, {signal});
    window.addEventListener("focus", visibility, {signal});
    document.addEventListener("sse-vault-visibility", () => {
      covered = !!document.getElementById("unique-vault")?.open;
      visibility();
    }, {signal});
    stage.addEventListener("focus", visibility, {signal});
    stage.addEventListener("blur", () => { if (!hovering) reset(); }, {signal});
    stage.addEventListener("pointerenter", track, {signal});
    stage.addEventListener("pointermove", track, {signal});
    stage.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !e.isPrimary) return;
      moved = false;
      if (reduced.matches) return;
      stage.setPointerCapture(e.pointerId);
      drag = {id:e.pointerId, x:e.clientX, base:goal};
      track(e);
    }, {signal});
    stage.addEventListener("pointerup", e => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      goal = Math.round(goal/PI)*PI;
      face();
      if (e.pointerType !== "mouse") reset();
      wake();
    }, {signal});
    stage.addEventListener("pointerleave", () => { if (!drag) reset(); }, {signal});
    stage.addEventListener("pointercancel", reset, {signal});
    stage.addEventListener("click", () => { if (!moved) flip(); moved = false; }, {signal});
    stage.addEventListener("keydown", e => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) flip();
    }, {signal});
    canvas.addEventListener("webglcontextrestored", () => {
      unavailable = false;
      visibility();
    }, {signal});
    canvas.addEventListener("webglcontextlost", e => {
      e.preventDefault();
      if (cachedCoin?.canvas === canvas) cachedCoin = null;
      generation++;
      loading = false;
      unavailable = true;
      engine = null;
      fallback();
    }, {signal});
    fallback();
    return () => {
      controller.abort();
      observer.disconnect();
      pause();
      const entry = cachedCoin;
      if (entry?.canvas === canvas) {
        entry.timer = setTimeout(() => {
          if (cachedCoin === entry) cachedCoin = null;
        }, 30000);
      }
      engine = null;
    };
  }
  window.SSERankCoins = { mount };
})();
