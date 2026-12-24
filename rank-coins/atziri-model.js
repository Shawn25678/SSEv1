// Atziri as the game's own 3D model, in both of her phases. At half health she
// screams, folds in on herself and rises again as the blood serpent. The two
// bodies share the stage in boss-model.js and stand in the same place. The
// model itself is never part of the source.
window.SSEAtziriReal=async kit=>{
  const {T,burst}=kit,show={value:0},flash={value:0},M=window.SSEAtziriModel,HOT="#ff3b2e",HALF=.5,FOLD=2.24;
  const both={
    show,flash,room:window.SSERaidArt.bosses.trialmaster.back,shape:1.6,cloth:"skirt",wing:"",spark:HOT,hand:"body:R_wrist_01_jntBnd",
    lift:(move,at)=>move==="rise"?at<1.6?-.6:1:0,landFrom:0,heat:".35",heart:.1,steady:["land","turn","rise"],facing:{},eyes:"",
    // Her fire is blood: the orange of the shared effects turned to deep red.
    ink:"vec3(c.r,c.g*.24+c.b*.1,c.b*.55+c.g*.09)",
    // Warm temple light from high in front casts her shadows. Blood lights one
    // side from behind, a cool light the other, so she stands off the red room.
    sun:[-4.4,6.4,7.6],
    lamps:`LAMP(vec3(-4.4,6.4,7.6),vec3(10.5,9.1,7.4)*sun,24.,0.)
      LAMP(vec3(5.6,-2.4,5.4),vec3(1.7,.62,.4)*flick*(1.+.8*rage),12.,0.)
      LAMP(vec3(-7.5,3.5,-4.6),vec3(12.,2.2,1.3)*(1.+.6*rage+flash),22.,0.)
      LAMP(vec3(7.,5.5,-4.4),vec3(6.4,7.4,9.)*(1.+.3*flash),22.,0.)`,
    // Her gold mirrors a dark hall with a few bright torches in it. Skin and
    // the serpent's coils mirror blood.
    around:`if(flesh<.5){float s=mix(26.,2.6,rough),q=mix(1.,.3,rough);vec3 h=vec3(.05,.035,.026)+vec3(.34,.1,.045)*smoothstep(.1,-.9,d.y)+vec3(.2,.17,.14)*smoothstep(.2,.95,d.y);
      h+=vec3(4.8,3.7,2.3)*pow(max(0.,dot(d,normalize(vec3(-.62,.42,.66)))),s)*q*(.35+.65*sun_)+vec3(1.9,1.2,.62)*pow(max(0.,dot(d,normalize(vec3(.8,.12,.5)))),s*1.3)*q+vec3(.85,1.,1.25)*pow(max(0.,dot(d,normalize(vec3(.62,.5,-.6)))),s)*q+vec3(1.7,.3,.18)*pow(max(0.,dot(d,normalize(vec3(-.8,.1,-.55)))),s)*q;return h;}`,
    // The game's own skin settings: light goes through where her map says so, a
    // soft sheen lies on the edges, and a thin oily layer shines on top.
    skin:`if(flesh>.5){vec3 sl=normalize(vec3(-4.4,6.4,7.6)-spot),bl=normalize(vec3(-7.5,3.5,-4.6)-spot),deep_=normalize(base+.02)*vec3(1.,.4,.27);float d0=dot(n,sl),thin=e.a;
      k+=deep_*thin*ao*(vec3(1.5,1.2,.95)*(smoothstep(-.5,.45,d0)-max(0.,d0))*.17*(.5+.5*sun)+vec3(1.3,.3,.2)*pow(max(0.,dot(look,-bl)*.6+.4),2.)*.05);
      k+=mix(base,vec3(.4,.36,.36),.2)*pow(1.-nv,2.6)*.4*ao*(.35+.65*sun);
      vec3 oh=normalize(look+sl);k+=vec3(1.,.9,.8)*pow(max(0.,dot(n,oh)),60.)*.13*sun*ao;}`,
    mirror:["vec3(.32,.05,.03)","vec3(.8,.12,.07)"],
    metal:"base*vec3(2.2,1.72,1.04)+vec3(.035,.024,.01)"
  };
  const one=await window.SSEBossModel(kit,M.one,{...both,weapon:"staff",weaponSize:1,flesh:["skin"],size:.0288,floor:-7.4,waits:2.4,lands:.42,
    attacks:["slash","cleave","spear","blood"],
    // Seconds into each move at which it reaches the player: check/contact.mjs.
    hits:{slash:1.85,cleave:1.1,blood:2.55},speed:{land:.62,slash:1.05,spear:1.1,blood:1.15,spread:1.05,knock:1.35,death:1},
    far:(move,at)=>({spear:.55,blood:.35,turn:.2,death:.6})[move] ?? 0});
  const two=await window.SSEBossModel(kit,M.two,{...both,reach:"*.42",flesh:["skin","tail"],size:.0256,floor:-7.2,waits:1.8,lands:.3,
    attacks:["slash","cleave","dash","storm"],hits:{dash:1.1,cleave:.92,storm:2.3},speed:{land:.8,rise:1.05,storm:1.1,spread:1,knock:1.35,death:1.05},
    far:(move,at)=>({slash:.45,cleave:.25,storm:.4,spread:.5,rise:at<1.7?2.:1.3,knock:.2,death:.9})[move] ?? 0});
  const group=new T.Group();group.add(one.group,two.group);group.visible=false;
  let now=one,turning=-1,left=1,calm=false,drip=0;
  function body(next){now=next;one.group.visible=next===one;two.group.visible=next===two;}

  // While she folds in on herself, blood is drawn to her from all around and
  // light breaks out of her.
  const heart=new T.Vector3(),aim=new T.Vector3();
  function gather(dt,k){
    one.over.value=Math.max(0,(k-.35)/.65)**2;flash.value=Math.max(flash.value,.55*k*k);
    one.chest(heart);
    for(drip+=dt*(40+170*k);drip>1;drip--){
      const q=Math.random()*Math.PI*2,r=5+4*Math.random(),life=.5+.35*Math.random();
      aim.set(heart.x+Math.cos(q)*r*1.3,heart.y-1+Math.sin(q)*r*.75,heart.z+3*(Math.random()-.3));
      // Sparks slow down on their way, so they start faster than the distance asks.
      const s=1.9/(1-Math.exp(-life*1.9));
      kit.spark(aim.x,aim.y,aim.z,(heart.x-aim.x)*s,(heart.y-aim.y)*s,(heart.z+.6-aim.z)*s,life,.12+.2*Math.random(),0,Math.random()<.2?"#ffd9a0":HOT);
    }
  }
  // The first body bursts, and the serpent rises out of it.
  function change(){
    const lit=show.value;
    turning=-1;body(two);two.reset(false);show.value=lit;two.health(left,true);two.act("rise",0);two.frame(0,kit.time.value);
    flash.value=1.25;one.over.value=0;two.over.value=1;
    for(let n=0;n<9;n++)burst(two.target(1.6).at,70,12,HOT,.34);
    // A fountain of blood goes up with her.
    for(let n=0;n<260;n++){const x=2.6*(Math.random()-.5);kit.spark(x*1.4,-4.2,1.6*(Math.random()-.3),x*1.6,5+11*Math.random(),2*(Math.random()-.4),.7+1.1*Math.random(),.12+.3*Math.random(),-4.6,n%7?HOT:"#ffcf9a");}
    two.ripple();
  }
  return {group,room:one.room,shape:one.shape,real:true,show,flash,get rage(){return now.rage;},one,two,
    // Which body she has now, and whether she is on her way to the next one.
    get form(){return now===one?1:2;},get changing(){return turning>=0 || now===two && two.move==="rise";},
    reset(rest=false){turning=-1;one.over.value=two.over.value=0;left=1;calm=rest;two.reset(true);body(one);one.reset(rest);},
    // Cards still in the air when she changes aim at the new body.
    target(spread){const aim=now.target(spread);aim.owner=now;return aim;},
    chest(out){now.chest(out);},
    strike(aim,power,slot){
      if(aim.owner!==now){const fresh=now.target();aim.vertex=fresh.vertex;aim.owner=now;aim.at.copy(fresh.at);}
      return now.strike(aim,power,slot);
    },
    roar(){if(turning<0)now.roar();},
    swing(n,hold){return turning<0 && now.move!=="rise"?now.swing(n,hold):0;},get swinging(){return now.swinging;},lead(n){return now.lead(n);},release(){now.release();},drop(){now.drop();},
    duel(on){one.duel(on);two.duel(on);},
    stagger(){if(turning<0 && now.move!=="rise")now.stagger();},
    health(k){
      left=k;
      if(turning>=0)return false;
      if(now===one && k<HALF && k>0){
        // Already hurt when the fight begins: she enters as the serpent.
        if(calm || show.value<.9){body(two);two.reset(calm);two.health(k,true);return false;}
        turning=0;one.health(k,true);one.act("turn",.25);return true;
      }
      return now.health(k);
    },
    die(aim){
      if(turning>=0)change();
      if(aim.owner!==now){const fresh=now.target();aim.vertex=fresh.vertex;aim.owner=now;}
      now.die(aim);
    },
    frame(dt,t){
      if(turning>=0){turning+=dt;gather(dt,Math.min(1,turning/FOLD));if(turning>=FOLD)change();}
      else if(now===two && !two.dying && two.over.value>0)two.over.value=Math.max(0,two.over.value-dt*.75);
      now.frame(dt,t);
    },
    fit(wide){one.fit(wide);two.fit(wide);},
    hold(name,seconds,phase){if(phase)body(phase===2?two:one);now.hold(name,seconds);},
    wake(on){one.group.visible=two.group.visible=on;one.wake(on);two.wake(on);if(!on)body(now);},
    get dying(){return now.dying;}};
};
