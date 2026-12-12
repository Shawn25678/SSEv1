// PoE 2 living rank renderer. Coordinates use a 300-unit portrait.
(() => {
"use strict";
const {sin,cos,PI,abs,pow,floor,sqrt,exp,min,max}=Math, TAU=PI*2;
const sat=x=>min(1,max(0,x)),smooth=(a,b,x)=>{let u=sat((x-a)/(b-a));return u*u*(3-2*u)},fract=x=>x-floor(x),hash=i=>fract(sin(i*14.237+2.63)*19221.781);
const ink='#ff4337',heat='#ea0209',bright='#ff8a4a';
const focal=[[155,131],[155,143],[113,103],[178,71],[154,108]];
const eyes=[[155,134,11,42],[155,144,49,40],[113,103,21,16],[178,71,11,8],[154,108,19,15]];
function dotColor(hex,a){return hex+Math.round(sat(a)*255).toString(16).padStart(2,'0')}
function segment(c,P,color,w,a=1){
 if(a<.004||P.length<2)return;
 const old=c.globalAlpha;c.globalAlpha*=sat(a);c.beginPath();c.moveTo(...P[0]);
 for(let j=1;j<P.length;j++)c.lineTo(...P[j]);
 c.strokeStyle=color;c.lineWidth=w;c.stroke();c.globalAlpha=old;
}
function halo(tex,shade){
 const s=tex(128,128),c=s.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
 for(const [p,a] of [[0,1],[.08,.76],[.21,.34],[.41,.11],[.72,.022],[1,0]])g.addColorStop(p,dotColor(shade,a));
 c.fillStyle=g;c.fillRect(0,0,128,128);return s;
}
function makeFX(tex,art){
 const lights=new Map(),map=new Map();
 const noise=Float32Array.from({length:65536},(_,i)=>hash(i+57));
 function n(x,y){let X=floor(x),Y=floor(y);let a=x-X,b=y-Y;a=a*a*(3-2*a);b=b*b*(3-2*b);
 const idx=(X+Y*256)&65535;
 return (noise[idx]*(1-a)+noise[(idx+1)&65535]*a)*(1-b)+(noise[(idx+256)&65535]*(1-a)+noise[(idx+257)&65535]*a)*b}
 const cloud=tex(320,320),cloudC=cloud.getContext('2d'),p=cloudC.createImageData(320,320);
 for(let y=0;y<320;y++)for(let x=0;x<320;x++){
   let u=x/57,v=y/57,f=n(u,v)*1.7+n(u*2,v*2)*.45;
   let z=n(u+f,v-f)+n(2*u,2*v+f)*.53+n(u*6,v*6)*.19+n(u*15,v*15)*.095;
   const k=4*(y*320+x),d=sat(1-((x-160)**2+(y-160)**2)/24500);
   p.data[k]=p.data[k+1]=p.data[k+2]=255;p.data[k+3]=sat((z-.53)*1.03)**2*d*255;
 }
 cloudC.putImageData(p,0,0);
 function colorFog(){const s=tex(320,320),g=s.getContext('2d');g.drawImage(cloud,0,0);g.globalCompositeOperation='source-in';g.fillStyle=heat;g.fillRect(0,0,320,320);return s}
 const fog=colorFog();
 function light(c,x,y,sz,color,a=1,ratio=1) {
   if(a<.003||sz<=0)return;
   if(!lights.has(color))lights.set(color,halo(tex,color));
   let b=c.globalAlpha;c.globalAlpha*=sat(a);c.drawImage(lights.get(color),x-sz,y-sz*ratio,2*sz,2*sz*ratio);c.globalAlpha=b;
 }
 function star(c,x,y,r,t,color,a=1){
   if(a<.01)return;
   light(c,x,y,3.1*r,color,.7*a);light(c,x,y,r*3.4,color,a*.64,.041);
   c.save();c.globalAlpha*=sat(a);c.translate(x,y);c.rotate(t);
   for(let k=0;k<2;k++){
     c.beginPath();
     for(let j=0;j<8;j++){const d=(j%2?.068:j%4?.83:1.08)*r;c.lineTo(d*cos(j*PI/4),d*sin(j*PI/4))}
     c.closePath();c.fillStyle=k?color:'#fff9ea';c.fill();c.rotate(PI/4);c.scale(.47,.47);
   } c.restore();
 }
 function prepare(j){
   const id=j;if(map.has(id))return map.get(id);
   const s=tex(360,360),g=s.getContext("2d");
   g.drawImage(art[j],0,0,360,360);
   const pixels=g.getImageData(0,0,360,360),d=pixels.data;
   const glowMap=tex(360,360),mc=glowMap.getContext('2d'),md=mc.createImageData(360,360);
   const flecks=[];
   const air=new Uint8Array(360*360),q=new Int32Array(360*360);
   let first=0,last=0;
   function fill(p){
     if(air[p]||p<0||p>=air.length)return;
     const m=4*p;
     if(d[m+3]&&max(d[m],d[m+1],d[m+2])>12)return;
     air[p]=1;q[last++]=p
   }
   for(let k=0;k<360;k++){fill(k);fill(359*360+k);fill(k*360);fill(k*360+359)}
   while(first<last){let p=q[first++];fill(p-360);fill(p+360);if(p%360)fill(p-1);if(p%360<359)fill(p+1)}

   for(let k=0;k<d.length;k+=4){
     const R=d[k],G=d[k+1],B=d[k+2],v=max(R,G,B);
     const power=sat((R-G-28)/131);
     const edge=min(180-abs(k/4%360-180),180-abs(floor(k/1440)-180));
     const alpha=(air[k/4]?smooth(5,16,v):.97)*smooth(0,2,edge)*max(smooth(0,43,edge),smooth(21,80,v));d[k+3]*=alpha;
     md.data[k]=255;md.data[k+1]=47;md.data[k+2]=34;
     md.data[k+3]=255*power*alpha;
     if(v>128&&hash(k)>.9955)flecks.push([(k/4%360)/1.2,floor(k/1440)/1.2]);
   }
   g.putImageData(pixels,0,0);mc.putImageData(md,0,0);
   const a={s,glowMap,flecks,lit:relief(s),layer:tex(400,400)};map.set(id,a);
   if(map.size>3)map.delete(map.keys().next().value);return a;
 }
 function arc(c,x,y,x2,y2,time,seed,power,col){
   let pts=[];const dx=x2-x,dy=y2-y,dist=sqrt(dx*dx+dy*dy)||1;
   for(let k=0;k<=23;k++){
     let u=k/23,dev=(n(u*9+seed*36,time*8)-.5)*13+(n(u*23+seed,time*4)-.5)*5;
     dev*=sin(u*PI);
     pts.push([x+dx*u+dev*dy/dist,y+dy*u-dev*dx/dist]);
   }
   segment(c,pts,col,2.8,power*.32);segment(c,pts,'#fff7ee',.56,power);
 }
// Rotation of a sphere under a fixed aperture. The polar fibre map stays attached to the iris.
const orbs=new Map();
function eyeSurface(res){
 if(orbs.has(res))return orbs.get(res);
 let canvas=tex(res,res),ctx=canvas.getContext('2d'),pix=ctx.createImageData(res,res);
 let samples=[];
 for(let y=0;y<res;y++)for(let x=0;x<res;x++){
   const u=(2*x+1)/res-1,v=(2*y+1)/res-1,r2=u*u+v*v;
   if(r2>=1)continue;
   samples.push((y*res+x)*4,u,v,sqrt(1-r2),hash(y*res+x));
 }
 const data={canvas,ctx,pix,samples:new Float32Array(samples)};orbs.set(res,data);return data;
}
const fibers=new Float32Array(2048*128);
for(let l=0;l<128;l++)for(let k=0;k<2048;k++){
 const phi=k*TAU/2048,rad=l/128,s=sin(phi),q=cos(phi);
 let h=sin(phi*23+rad*3)*.6+sin(13*phi+rad*8)*.6;
 let A=k*.12+h;
 fibers[k+l*2048]=.25*n(A*.24,rad*4)+.36*n(A,rad*9)+.25*n(A*2.7,rad*14)+.14*n(A*6,rad*7)+.082*sin(119*phi+rad*11);
}
// Cache corneal light falloff instead of computing six exponentials per pixel.
const falloff = Float32Array.from({length: 4097}, (_, k) => exp(-k / 256));
function fadeLight(x) { return falloff[min(4096, (x * 256 + .5) | 0)]; }
function iris(c,j,t,power,gaze){
 let [x,y,w,h]=eyes[j];
 const gx=gaze[0],gy=gaze[1],beat=pow(max(0,cos(4.75*t)),14);
 const near=gaze[2]||0,lean=[0,-.025,.16,.62,0][j];
 const start=(t+.2*sin(t*.94))%7.8;
 function shut(q){return smooth(-.095,.008,q)*(1-smooth(.021,.214,q))}
 const blink=max(shut(start-2.62),shut(start-6.82),.54*shut(start-7.19));
 const open=(1-.997*blink)*(j===0?.58+.4*power:.89+.1*power+.04*sin(t*1.4)-near*.13);
 const ax=.445*(gx*cos(lean)+gy*sin(lean)),ay=.365*(gy*cos(lean)-gx*sin(lean)),cx=cos(ax),sx=sin(ax),cy=cos(ay),sy=sin(ay);
 const {canvas,ctx,pix,samples}=eyeSurface(j===1?96:j===0?72:48),dst=pix.data;
 const pupil=.195+.045*sin(1.7*t)+.026*beat+.092*near-.102*power;
 const lx=-.23+gx*.31,ly=-.34+gy*.24;
 for(let k=0;k<samples.length;k+=5){
   const id=samples[k],u=samples[k+1],v=samples[k+2],z=samples[k+3],noise=samples[k+4];
   const X=cx*u-sx*z,Z=sx*u+cx*z,Y=cy*v-sy*Z;
   const d=sqrt(X*X+Y*Y),r=sat(d*1.05);
   const f=fibers[(floor(Math.atan2(Y,X)*325.949+2048)&2047)+2048*floor(r*127)];
   const ridge=max(0,1-Y*Y/.465),rim=abs(X)-pupil*ridge*sqrt(ridge);
   const black=smooth(-.016,.012,rim+max(0,abs(Y)-.68));
   const fire=(.27+f*f*2.4)*(1-smooth(.36,.96,r))*black;
   const edge=fadeLight(abs(rim)*40)*ridge,lv=.92+.13*beat+power*.18;
   const spec=(u-lx)**2+(v-ly)**2;
   const shine=fadeLight(spec*23)*.19+fadeLight(spec*490)*1.4+fadeLight(((u-lx-.105)**2+(v-ly+.051)**2)*1400)*.78+
      .21*fadeLight((v+.56-.22*u*u-gy*.12)**2*180+(u+.23)**2*4);
   const lid=smooth(-.015,.25,v+open*(1-u*u)*.98),wet=shine*lid;
   const illum=z*(.45+.55*lid)*lv,film=1+noise*5;
   dst[id]=film+illum*(fire*252+edge*175+black*46)+wet*255;
   dst[id+1]=film*.35+illum*(fire*fire*55+edge*88+black*2)+wet*235;
   dst[id+2]=film*.66+illum*(fire*fire*10+edge*24+black*4)+wet*214;
   dst[id+3]=255;
 }
 ctx.putImageData(pix,0,0);
 c.save();c.globalCompositeOperation='source-over';c.translate(x,y);c.rotate(lean);
 if(!j)c.rotate(PI/2);
 c.scale(j?w:h,j?h:w);
 function edgePoints(side,o){
   const points=[];
   for(let a=0;a<=40;a++){
    let u=a/20-1,curve=1-u*u;
    points.push([u,curve*(.17-.16*o+side*o*(side===-1?.91:.83))+.04*sin(u*PI)]);
   }
   return points;
 }
 let top=edgePoints(-1,open),base=edgePoints(1,open);
 function opening(upper,lower){
   c.beginPath();for(const [a,b] of upper)c.lineTo(a,b);
   for(let k=lower.length-1;k>=0;k--)c.lineTo(...lower[k]);
   c.closePath();
 }
 opening(edgePoints(-1,1.05),edgePoints(1,1.06));
 let skin=c.createLinearGradient(0,-1,0,1);
 ['#150307','#560907','#3c0305','#130306','#6a100d','#180003'].forEach((v,k)=>skin.addColorStop(k/5,v));
 c.fillStyle=skin;c.fill();
 for(let side of [-1,1])for(let h=0;h<5;h++)segment(c,edgePoints(side,open+(1-open)*(h+.2)/5),h%2?'#2a0404':'#b53c21',.023,.53);
 c.save();opening(top,base);c.clip();c.drawImage(canvas,-1,-1,2,2);c.restore();
 segment(c,top,'#150205',.053,.86);segment(c,base,'#f54813',.027,.79);
 segment(c,base.slice(12,20),'#ffd29f',.018,.82);segment(c,base.slice(22,27),'#ffab86',.011,.7);
 c.restore();light(c,x,y,max(w,h)*1.76,'#ff2108',(.065+power*.15)*open);
}

// Light from the pointer travels across a field of surface normals.
function relief(s){
 const m=144,quad=tex(m,m),g=quad.getContext('2d');g.drawImage(s,0,0,m,m);
 const pic=g.getImageData(0,0,m,m),px=pic.data,height=new Float32Array(m*m),norm=[];
 for(let k=0;k<m*m;k++)height[k]=(px[4*k]*.41+px[4*k+1]*.37+px[4*k+2]*.22)/255;
 for(let k=2*m+2;k<m*m-2*m-2;k++){
   if(height[k]<.055||px[4*k+3]<130)continue;
   let x=k%m/m-.5,y=floor(k/m)/m-.5;
   let a=(height[k-1]-height[k+1])*1.5+(height[k-2]-height[k+2])*.7+x*.76;
   let b=(height[k-m]-height[k+m])*1.5+(height[k-2*m]-height[k+2*m])*.7+y*.76;
   const z=1/sqrt(1+a*a+b*b);
   norm.push(k*4,x,y,a*z,b*z,z,20+height[k]*160);
 }
 px.fill(0);
 const data=new Float32Array(norm);
 let lastX=Infinity,lastY=Infinity;
 return function(c,X,Y){
   if(abs(lastX-X)+abs(lastY-Y)<.003){c.drawImage(quad,0,0,300,300);return}
   lastX=X;lastY=Y;
   for(let l=0;l<data.length;l+=7){
     let k=data[l],a=X*.44-data[l+1],b=Y*.44-data[l+2],D=a*a+b*b;
     let r=max(0,(a*data[l+3]+b*data[l+4]+.89*data[l+5])/sqrt(.7921+D));
     r*=r;r*=r;r*=r;r*=r;r*=r;
     const v=data[l+6]*(r+.11)/(1+5*D);
     px[k]=v;px[k+1]=v*.52;px[k+2]=v*.34;px[k+3]=255;
   }
   g.putImageData(pic,0,0);c.drawImage(quad,0,0,300,300);
 }
}
// Tapered appendages with constrained segment lengths and a delayed travelling wave.
const cordPoints = Array.from({length:39}, () => new Float32Array(5));
function cords(c,j,t,power,gx,gy,front){
 const [x,y,span,len]=[[152,192,60,93],[153,189,69,95],[141,181,20,101],[172,182,27,99],[155,173,34,112]][j];
 c.save();c.globalCompositeOperation='source-over';
 for(let side of [-1,1])for(let f=0;f<(front?1:3);f++){
   const seed=12*f+side*5+23,phase=hash(seed)*TAU,root=x+side*(span+f*4),points=cordPoints;
   let X=root,Y=y+f*4,Z=0;
   let L=len*(.76+.52*hash(seed+1))*(front?.83:1.03);
   for(let k=0;k<=38;k++){
     const u=k/38,theta=phase+t*1.47-u*7.2,depth=.54*sin(theta*.78)+.19*gx;
     const a=side*((front?.33:.72)+.3*sin(phase)+(.49+u*.8)*sin(theta)+power*.38+u*u*1.41*cos(t+phase))+(gx*.74-gy*side*.21)*u;
     if(k){X+=sin(a)*cos(depth)*L/38;Y+=cos(a)*cos(depth)*L/38;Z+=sin(depth)*L/38}
     const z=420/(420-Z),r=(front?3.25:4.4)*z*pow(1-u,1.07)*(1+.16*cos(k*1.52+phase)+.24*power);
     const p=points[k];
     p[0]=root+(X-root)*z; p[1]=y+(Y-y)*z; p[2]=r;
     p[3]=cos(a); p[4]=-sin(a);
   }
   function ribbon(m,d,color){
     c.beginPath();
     for(let k=0;k<=38;k++){
       const p=points[k],offset=p[2]*m;
       c.lineTo(p[0]+p[3]*offset,p[1]+p[4]*offset);
     }
     for(let k=38;k>=0;k--){
       const p=points[k],offset=p[2]*d;
       c.lineTo(p[0]+p[3]*offset,p[1]+p[4]*offset);
     }
     c.closePath();c.fillStyle=color;c.fill();
   }
   ribbon(-1,1,'#170107');ribbon(-.96,.68,'#4d050d');ribbon(-.9,-.73,'#ea3230');
   ribbon(-.52,.38,'#870713');ribbon(-.31,-.22,'#ff725b');ribbon(.02,.53,'#380209');
   for(let k=1;k<36;k++){
     let [x,y,r,a,b]=points[k],q=points[k+1],h=pow(max(0,sin(t*3-k*.39+phase)),11);
     if(h<.005)continue;
     segment(c,[[x-r*a*.3,y-r*b*.3],[q[0]-r*a*.34,q[1]-r*b*.34]],'#ffd2a3',.52,h);
   }
   const p=along(points,t*.69+phase);
   c.globalCompositeOperation='lighter';light(c,p[0],p[1],4+p[2]*2,'#ff1807',.51);c.globalCompositeOperation='source-over';
 }
 c.restore()
}
// Continuous position between the samples of a tendril or a light filament.
function along(points,phase){
 const u=fract(phase)*(points.length-1),k=floor(u),f=u-k;
 const p=points[k],q=points[k+1];
 return [p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]||0];
}
 function draw(c,j,t,age,gaze=null){
   const {s,glowMap,flecks,lit,layer}=prepare(j);
   let [x,y]=focal[j],gold=ink,hot=heat,white=bright;
   const pulse=pow(max(0,cos(t*4.75)),14)+.5*pow(max(0,cos(t*4.75-1.13)),20);
   const a=age%7.1,hit=exp(-age*6),power=smooth(.14,.61,a)*(1-smooth(.97,1.68,a)),b=.2+.14*cos(t*4)+power*.55;
   const flash=hit*.84+power*.39+pulse*.45;
   c.save();c.globalCompositeOperation='lighter';
   for(let k=0;k<3;k++){
     c.save();c.translate(150+sin(t*.31+k*4)*64,157+cos(t*.66+k*3)*51);
     c.rotate(t*(k===1?-.18:.14)+k*3.6);
     c.globalAlpha=.28+flash*.25;c.drawImage(fog,-239,-202,478,404);c.restore();
   }
   light(c,150,147,258,hot,.46+flash*.6);
   for(let k=0;k<19;k++){
     const an=k*2.4+(.2+sin(k)*.16)*t,r=120+81*hash(k+1)+hit*65;
     c.save();c.translate(150,143);c.rotate(an);
     light(c,r*.62,0,r,gold,(.03+flash*.115)*(.6+.4*sin(t+k*6.8)),.024+hash(k)*.14);
     c.restore();
   }
   const idle=t*.73+.29*sin(t*.41);
   const look=gaze||[.72*Math.tanh(4*sin(idle*2))+.13*sin(t*2.3),.51*Math.tanh(3*cos(idle*1.3))];
   let gx=look[0],gy=look[1],bx=look[3]??gx,by=look[4]??gy;
   const lift=sin(1.97*t+.34*sin(t*1.2)),rush=smooth(.15,.43,a)*(1-smooth(.44,1.34,a));
   cords(c,j,t,power,bx,by,false);
   c.save();
   c.translate(150+bx*8,150+by*6+lift*3-rush*4);
   c.rotate((bx*.036)+.019*sin(t*1.4));
   let dolly=1+.014*lift+.065*rush+.018*(look[2]||0);
   c.scale(dolly,dolly);c.translate(-150,-150);
   c.save();c.globalCompositeOperation='source-over';c.drawImage(s,0,0,300,300);c.restore();
   c.save();c.globalAlpha=min(.94,.06+flash*.66+b*.24);c.drawImage(glowMap,0,0,300,300);c.restore();
   const g=layer.getContext('2d');
   g.globalCompositeOperation='source-over';g.clearRect(0,0,400,400);g.drawImage(s,0,0,400,400);
   g.globalCompositeOperation='source-in';
   let cut=-90+fract(.015+age/5.7)*645;
   let grad=g.createLinearGradient(cut-85,100,cut+85,192);
   for(let [q,l] of [[0,0],[.35,.3],[.48,.88],[.58,.63],[1,0]])grad.addColorStop(q,dotColor(white,l));
   g.fillStyle=grad;g.fillRect(0,0,400,400);
   c.save();c.globalAlpha=.12;c.drawImage(layer,0,0,300,300);c.restore();
   lit(c,gx,gy);
   {
     for(let k=0;k<7;k++){
       const seed=k+floor(t*2.4)*11,an=hash(seed)*TAU;
       let start=j===4&&k%2?[156,184]:[x,y],len=45+hash(seed+51)*55;
       let end=[start[0]+cos(an)*len,start[1]+sin(an)*len];
       let v=sin(PI*fract(t*2.4))**2*(.09+flash*.48);
       arc(c,...start,...end,t,seed,v,hot);light(c,...end,15,hot,v);
     }
     iris(c,j,t,power,look);
     if(j>=2)cords(c,j,t,power,bx,by,true);
     if(j===4){
       light(c,155,185,63,hot,.54+pulse*.45);
       light(c,155,185,11,white,flash+.32,3.4);
       for(let k=0;k<9;k++){
         let u=fract(t*.83+hash(k));
         let X=155+(hash(k+37)-.5)*u*185,Y=186+u*101;
         arc(c,155,185,X,Y,t*.43,k,.45*sin(PI*u),hot);light(c,X,Y,6,gold,.93*(1-u));
       }
     }
     if(j===2||j===3)light(c,87,156,54,hot,flash+.1,.5);
   }
   c.restore();for(let k=0;k<9&&flecks.length;k++){
     let q=fract(t*.76+hash(k)),id=floor(hash(k+floor(t*.76+hash(k))*55)*flecks.length);
     star(c,...flecks[id],1.4+hash(k+10)*5,t*.63+k,gold,pow(sin(PI*q),15)*.86);
   }
   // Light debris in perspective. Bloom increases as the fragments approach the lens.
   for(let k=0;k<95;k++){
     let burst=k<36,u=burst?age/(.45+hash(k*3)*1.28):fract(t*(.19+hash(k)*.32)+hash(k+11));
     if(u>=1)continue;
     const an=k*2.4+hash(k)*.33,depth=hash(k*3+11)*.84-.35+u*.3;
     const z=1/(1-depth),r=(burst?15+185*(1-exp(-u*3)):65+hash(k+13)*138)*z,
     X=150+r*cos(an)+sin(u*5+k)*u*18,Y=150+r*sin(an)+(burst?u*u*55:(.6-u)*223);
     let alpha=(burst?(1-u)**1.6:sin(PI*u)**1.2)*(.42+hash(k*3)*.54);
     let s=(.3+.48*hash(k))*z;
     const speed=burst?(1-u)*8*z:1.7*z;
     light(c,X,Y,s*(5+flash*3),k%4?hot:gold,alpha);
     if(z<2.45)segment(c,[[X,Y],[X-(burst?cos(an)*speed:.46*sin(t+k)),Y-(burst?sin(an)*speed:-speed)]],k%3?gold:white,s,alpha);
   }
   light(c,150,150,208,white,hit*.63,.11);light(c,150,150,209,hot,hit*.72);
   c.restore();
 }
 return draw;
}

const tex = (w,h) => Object.assign(document.createElement("canvas"), {width:w,height:h});
const art = [];
let engine;
function mount(stage, canvas, quality) {
 const tier = Number(stage.dataset.tier);
 const reduced = matchMedia("(prefers-reduced-motion: reduce)");
 const ctx = canvas.getContext("2d");
 const controller = new AbortController();
 const {signal} = controller;
 const size = quality === "low" ? 208 : 336;
 canvas.height = canvas.width = size;
 let showing = true, loaded = false, raf = 0, last = 0, clock = 0, elapsed = 0, aim, gaze;
 function frame(time) {
   raf = 0;
   if (signal.aborted || !stage.isConnected || document.hidden || !showing || !loaded) return;
   // Stick to whole refresh intervals. On 360 Hz this gives 120 Hz in motion
   // and 72 Hz at rest. On 144 Hz it gives 144 and 72, respectively.
   const active = aim || elapsed < 1.6 || (gaze?.[5] ?? 0) > .01;
   const hz = quality === "low" ? 60 : !active ? 72 : quality === "high" ? 144 : 96;
   if (!reduced.matches) raf = requestAnimationFrame(frame);
   if (last && time - last < 1000/hz - .25 && !reduced.matches) return;
   const dt = last ? Math.min(.05,(time-last)/1000) : 0;
   last = time;
   clock += dt; elapsed += dt;
   const idle = clock*.73+.29*sin(clock*.41);
   const u=.72*Math.tanh(4*sin(idle*2))+.13*sin(clock*2.3),v=.51*Math.tanh(3*cos(idle*1.3));
   // The eye leads the body. Keep following the last point as the trail fades.
   gaze ||= [u,v,0,u,v,0];
   const target = aim || [u,v,0,u,v,0];
   for(let h=0;h<gaze.length;h++){
     const rate = h<2 ? 22 : h<5 ? 5.5 : 14;
     gaze[h] += (target[h]-gaze[h])*(1-exp(-rate*dt));
   }
   ctx.setTransform(1,0,0,1,0,0);
   ctx.clearRect(0,0,size,size);
   ctx.translate(size/2,size/2);ctx.scale(size/384,size/384);ctx.translate(-150,-150);
   engine(ctx,tier,reduced.matches?1.1:clock,reduced.matches?1.65:elapsed,reduced.matches?[0,0,0,0,0]:gaze);
   if (!stage.dataset.ready) stage.dataset.ready = "true";
 }
 function wake(){
   cancelAnimationFrame(raf);last=0;
   if (!signal.aborted && showing && !document.hidden && loaded) raf=requestAnimationFrame(frame);
 }
 const observer = new IntersectionObserver(([entry])=>{showing=entry.isIntersecting;wake()});
 observer.observe(stage);
 function replay(){if (!reduced.matches) elapsed=0}
 async function loadPortrait(){
   const img=art[tier] || new Image();
   try {
     if(!img.src) img.src=window.SSERankPortraits.flesh[tier];
     await img.decode();
     if(signal.aborted || !stage.isConnected)return;
     art[tier]=img;
     engine ||= makeFX(tex,art);
     loaded=true;
     wake();
   }catch(e){
     if(!signal.aborted)console.warn("Rank image could not be decoded",e);
   }
 }
 stage.addEventListener("pointermove",event=>{
   if(!loaded||reduced.matches)return;
   const r=stage.getBoundingClientRect(),u=(event.clientX-r.left-r.width/2)*384/r.width+150,
     v=(event.clientY-r.top-r.height/2)*384/r.height+150;
   const [x,y]=eyes[tier];
   const gx=Math.tanh((u-x)/60),gy=Math.tanh((v-y)/60);
   aim=[gx,gy,exp(-((u-x)**2+(v-y)**2)/2475),gx,gy,1];
 },{signal});
 stage.addEventListener("pointerleave",()=>{aim=null},{signal});
 stage.addEventListener("click",replay,{signal});
 stage.addEventListener("keydown",event=>{
   if(event.key==="Enter"||event.key===" "){event.preventDefault();replay()}
 },{signal});
 document.addEventListener("visibilitychange",wake,{signal});
 reduced.addEventListener("change",wake,{signal});
 loadPortrait();
 return ()=>{controller.abort();observer.disconnect();cancelAnimationFrame(raf)};
}
window.SSERankAwaken = {mount};
})();
