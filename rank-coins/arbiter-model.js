// The Arbiter of Ash's own settings for the shared model stage in boss-model.js.
window.SSEArbiterReal=kit=>window.SSEBossModel(kit,window.SSEArbiterModel,{
  weapon:"sword",weaponSize:1.5,hand:"sword:wrist_jntBnd",cloth:"robe",wing:"monsterwing",flesh:["monsterbody"],
  spark:"#ff8038",size:.041,floor:-7.2,waits:3.4,landFrom:.12,lands:.5,
  metal:"mix(base,vec3(dot(base,vec3(.3,.6,.1))),.45)*1.5+.05",heat:"1.",heart:.34,steady:["land"],
  attacks:["slash","cleave","dash","triple"],
  // Seconds into each move at which it reaches the player: check/contact.mjs.
  hits:{cleave:1.06,slash:.65,dash:.78},
  speed:{land:1.12,slash:.95,cleave:1,dash:1,triple:1.15,spread:1,beam:1.25,knock:1.1,death:.72},
  facing:{knock:2.6,death:-1.3},
  // How far he steps back in each move, so that he stays in sight.
  far:(move,at,step)=>({land:Math.max(0,1-step(1.1,1.9,at)),knock:.75*(1-step(1.2,1.7,at)),death:1.25,triple:.35,dash:.25,cleave:.2})[move] ?? 0,
  lamps:`LAMP(vec3(-4.2,-4.8,4.6),vec3(2.7,.66,.12)*flick*(1.+.8*rage),12.,0.)
      LAMP(vec3(1.6,1.6,6.),vec3(2.5,1.02,.42)*flick*(1.-.55*metal),9.,0.)
      LAMP(vec3(-7.5,4.5,-4.6),vec3(13.,3.2,.5)*(1.+.6*rage+flash),22.,0.)
      LAMP(vec3(7.5,3.5,-4.6),vec3(11.,2.5,.4)*(1.+.6*rage+flash),22.,0.)
      LAMP(vec3(-1.5,9.5,2.5),vec3(.5,.62,.9)*2.8,60.,0.)`,
  // What a shiny surface mirrors: fire below, and fire behind.
  mirror:["vec3(.62,.14,.024)","vec3(1.7,.42,.08)"],
  eyes:`if(flesh>.5){vec2 a=(fract(st)-vec2(.1455,.3135))*vec2(1.,1.25),z=(fract(st)-vec2(.2114,.314))*vec2(1.,1.25);float m=(1.-smoothstep(.006,.013,min(length(a),length(z))))*smoothstep(.1,.4,base.g);k+=vec3(6.,3.1,.75)*m*(1.+rage)*smoothstep(.05,.4,show)*fire;}`
});
