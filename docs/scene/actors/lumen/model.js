import * as THREE from "../../../vendor/three/three.module.min.js";
import { loft,surface,pigment,sleeve } from "./atelier.js?v=2";
import { cloak,hood,scarf } from "./garments.js?v=3";
import { makeLantern,wire } from "./lantern.js?v=2";

// Legs and arms are independent two-link chains with different bend planes.
function hinge(a,b,pole,upper,lower,out,axis,flex) {
  axis.subVectors(b,a);
  const reach=THREE.MathUtils.clamp(axis.length(),Math.abs(upper-lower)+.001,upper+lower-.001);
  axis.normalize();
  const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
  flex.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize();
  out.copy(a).addScaledVector(axis,along).addScaledVector(flex,Math.sqrt(Math.max(0,upper*upper-along*along)));
}

function ankleBoot(leather,sole) {
  function shape(bottom) {
    const panels=surface(22,22,true);
    panels.paint((u,v)=>{
      const a=u*Math.PI*2;
      const toe=Math.sin(Math.PI*v)**.44;
      const x=Math.cos(a)*(.004+.126*toe)*(1-.10*v);
      const z=-.108+v*.389;
      const loft=.073+.098*Math.exp(-((v-.28)**2)*19);
      const y=(.5+.5*Math.sin(a))**.74*toe;
      return [x,bottom ? .007+.021*y : .022 + loft*y,z];
    });
    return new THREE.Mesh(panels.geo,bottom?sole:leather);
  }
  const group=new THREE.Group();
  group.add(shape(false),shape(true));
  group.add(wire([[-.084,.106,.108],[-.039,.132,.13],[.012,.141,.133],[.076,.106,.106]],.009,sole));
  return group;
}

function glove(leather,cuff) {
  const group=new THREE.Group();
  const palm=new THREE.Mesh(loft([[-.121,.015,.022,0],[-.103,.062,.039,.004],[-.050,.072,.043,0],
    [.010,.056,.038,0],[.042,.047,.036,0],[.052,.005,.007,0]],18),leather);
  const fingers=new THREE.Group();
  const fingerGeo=loft([[-.072,.003,.003,0],[-.061,.017,.015,0],[-.036,.018,.017,.004],[.011,.018,.018,0]],10);
  for(let i=0;i<4;i++){
    const digit=new THREE.Mesh(fingerGeo,leather);
    digit.position.set((i-1.5)*.031,-.094,-.003);
    digit.scale.y=[.85,1,.94,.75][i];
    fingers.add(digit);
  }
  const thumb=new THREE.Mesh(fingerGeo,leather);
  thumb.position.set(.047,-.040,.011);thumb.rotation.z=.58;thumb.scale.set(1.32,.80,1.31);
  const binding=new THREE.Mesh(loft([[-.012,.062,.055,0],[.002,.066,.056,0],[.045,.061,.052,0]],18),cuff);
  group.add(palm,fingers,thumb,binding);
  return {group,fingers,thumb};
}

export function createLumenModel() {
  const group=new THREE.Group(), chest=new THREE.Group(), head=new THREE.Group();
  const light=new THREE.Vector3(100,100,100);
  const oil=pigment(0x376071,{cloth:1,trim:1,shine:.42},light);
  const hoodCloth=pigment(0x426875,{cloth:.87,shine:.34},light);
  const binding=pigment(0x274552,{cloth:.45,shine:.27},light);
  const mantle=pigment(0x2d515d,{cloth:.96,trim:1,shine:.46},light);
  const vest=pigment(0x253b48,{cloth:.81,shine:.17},light);
  const leather=pigment(0x303848,{cloth:.28,shine:.41},light);
  const lining=pigment(0x101b27,{edge:.51,shine:.05},light);
  const brass=pigment(0x8a6945,{shine:.51},light);
  const scarfCloth=pigment(0x73573c,{cloth:1,trim:.68,shine:.11},light);
  const eyeMaterial=new THREE.MeshBasicMaterial({color:0xb2c9bf});
  const materials=[oil,hoodCloth,binding,mantle,vest,leather,lining,brass,scarfCloth,eyeMaterial];
  const objectLight=new THREE.Vector3();
  for(const paint of materials)if(paint.uniforms?.uBounce)paint.uniforms.uBounce.value=objectLight;
  function mesh(parent,geo,material,x=0,y=0,z=0) {
    const m=new THREE.Mesh(geo,material);
    m.position.set(x,y,z);parent.add(m);return m;
  }
  group.add(chest);
  chest.add(head);
  head.position.set(.004,1.954,.027);
  head.add(hood(hoodCloth,lining,binding));
  mesh(head,loft([[-.363,.022,.030,.045],[-.278,.177,.137,.047],[-.141,.249,.164,.042],
    [.057,.268,.157,.041],[.204,.234,.122,.047],[.313,.095,.077,.050],[.334,.006,.008,.050]]),lining);
  const eyes=[-1,1].map(side=>{
    const eye=mesh(head,new THREE.SphereGeometry(1,14,8),eyeMaterial,side*.091,.053,.196);
    eye.scale.set(.041,.015,.015);eye.rotation.z=side*.16;
    return eye;
  });
  mesh(chest,loft([[.742,.08,.09,0],[.816,.282,.180,-.009],[1.015,.323,.229,-.017],
    [1.285,.294,.237,0],[1.506,.325,.251,.009],[1.673,.29,.204,-.004],[1.754,.165,.162,-.012]]),vest);
  mesh(chest,loft([[1.61,.211,.182,.011],[1.642,.260,.217,.019],[1.696,.245,.228,.028],
    [1.743,.245,.218,.025],[1.779,.229,.190,.024],[1.794,.143,.153,.015]],28),scarfCloth);
  mesh(chest,loft([[1.036,.304,.211,0],[1.065,.324,.232,.010],[1.128,.314,.236,.020],
    [1.154,.306,.216,.015]],28),binding);
  chest.add(
    wire([[-.282,1.573,.163],[-.166,1.497,.244],[-.013,1.371,.255],[.128,1.259,.240],[.236,1.113,.192]],.022,leather),
    wire([[-.142,1.218,.220],[-.126,1.213,.255],[.048,1.184,.268],[.089,1.159,.244]],.012,brass),
    wire([[-.115,1.652,.225],[-.048,1.625,.247],[.064,1.644,.243],[.117,1.678,.219]],.014,binding)
  );
  const purse=mesh(chest,loft([[-.128,.008,.019,0],[-.100,.139,.091,-.012],
    [-.026,.161,.095,0],[.087,.143,.096,.013],[.131,.081,.062,.006],[.138,.008,.010,0]]),
    leather,.256,1.075,.153);
  purse.rotation.z=-.23;
  purse.add(wire([[-.115,.027,.066],[0,.038,.105],[.108,.06,.058]],.015,brass));
  const wrap=cloak(oil,binding,mantle),silk=scarf(scarfCloth);
  chest.add(wrap.group,silk.mesh);
  const legs=[-1,1].map(side=>{
    const foot=ankleBoot(leather,lining);
    const skin=sleeve(vest,[.109,.125,.105,.081,.063]);
    group.add(foot,skin.mesh);
    return {side,foot,skin};
  });
  const arms=[-1,1].map(side=>{
    const hand=glove(leather,binding);
    const skin=sleeve(hoodCloth,[.100,.133,.101,.087,.054]);
    chest.add(hand.group,skin.mesh);
    return {side,hand,skin};
  });
  const lamp=makeLantern(brass,lining);
  arms[1].hand.group.add(lamp.fixture);
  lamp.fixture.position.set(.002,-.124,.015);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),joint=new THREE.Vector3(),axis=new THREE.Vector3(),
    flex=new THREE.Vector3(),pole=new THREE.Vector3(),fore=new THREE.Vector3(0,0,1);
  let lag=0,lastTime=NaN;

  function pose(s,clothFloor) {
    const {x,z,y,yaw,feet,velocity,turn,time}=s;
    const calm=s.breath??0,sit=s.sit??0;
    const use=s.interaction;
    if(use?.id==="cinema"){
      if(use.program==="ascent")objectLight.set(.32,.14,.064);
      else objectLight.set(.078,.19,.26);
      objectLight.multiplyScalar(use.power*(.86+.095*Math.sin(use.progress*12)));
    } else if(use?.id==="pier-lamp")objectLight.set(.39,.16,.044).multiplyScalar(use.power);
    else objectLight.setScalar(0);
    const drop=sit*(.83-(s.seatHeight??.42));
    const bounce=(s.bob??0)+calm*.012;
    const sy=Math.sin(yaw),cy=Math.cos(yaw);
    const sway=s.sway??0;
    chest.position.set(x+sway*cy+sy*(-.076*sit),y-drop+bounce,z-sway*sy+cy*(-.076*sit));
    chest.rotation.set(.046+velocity*.10+(s.lean??0),yaw,sway*.54,"YXZ");
    head.rotation.set((s.headX??0)-velocity*.05,s.headY??0,s.headZ??0);
    for(const eye of eyes)eye.scale.y=.015*(s.blink??1)*(1-.41*sit)*(1-(s.eyesRelax??0));
    const dt= Number.isFinite(lastTime) ? Math.abs(time-lastTime) : 0;
    lag=dt<.23 ? THREE.MathUtils.lerp(lag,-turn,1-Math.exp(-dt*5.7)) : -turn;
    lastTime=time;
    chest.updateMatrix();
    const m=chest.matrix.elements;
    const overGround=clothFloor && ((x,y,z)=>{
      const px=m[0]*x+m[4]*y+m[8]*z+m[12];
      const py=m[1]*x+m[5]*y+m[9]*z+m[13];
      const pz=m[2]*x+m[6]*y+m[10]*z+m[14];
      return y+Math.max(0,(clothFloor(px,pz)+.035-py)/m[5]);
    });
    wrap.pose(time,velocity,lag,sit,-drop+bounce,overGround);
    silk.pose(time,velocity,lag,sit,wrap.drape);
    for(const [i,leg] of legs.entries()){
      const f=feet[i],side=leg.side;
      a.set(chest.position.x+side*.174*cy,chest.position.y+.906,chest.position.z-side*.174*sy);
      b.set(f.x,f.y+.142,f.z);
      pole.set(sy,0,cy);
      hinge(a,b,pole,.436,.444,joint,axis,flex);
      leg.skin.pose(a,joint,b,pole);
      leg.foot.position.set(f.x,f.y+.018*Math.abs(f.roll),f.z);
      leg.foot.rotation.set(f.roll,f.yaw,0,"YXZ");
    }
    for(const {side,skin,hand} of arms){
      const open=side<0?(s.open??0):0;
      a.set(side*.287,1.563,.081);
      if(side<0)b.set(-.487+(s.handX??0),.972+(s.handY??0),.248+(s.handZ??0)-swingStep(time)*velocity*.056);
      else b.set(.479+(s.lanX??0),.994+(s.lanY??0),.303+(s.lanZ??0));
      pole.set(side*.38,-.62,-.33);
      hinge(a,b,pole,.335,.338,joint,axis,flex);
      skin.pose(a,joint,b,fore);
      hand.group.position.copy(b);
      const wristX=side<0?(s.wristX??0):0;
      const wristZ=side<0?(s.wristZ??0):0;
      hand.group.rotation.set(-open*1.53+wristX,-side*.09,side*(.12+open*.32)+wristZ);
      hand.fingers.rotation.x=(side>0?1.53:.46*(1-open));
      hand.thumb.rotation.x=side>0 ? .62 : open*.25;
    }
    lamp.fixture.rotation.set(-(s.swing??0)-chest.rotation.x,-.14,.15+lag*.12);
    lamp.glow.value=.76+Math.sin(time*4.7)*.065+Math.sin(time*7.7)*.04;
    light.set(0,-.24,0);
    lamp.fixture.localToWorld(light);
  }
  return {group,pose,light,dispose(){
    const geo=new Set(),ink=new Set(materials);
    group.traverse(obj=>{if(obj.isMesh){geo.add(obj.geometry);ink.add(obj.material);}});
    for(const item of [...geo,...ink])item.dispose();
  }};
}

function swingStep(t) { return Math.sin(t*5.65); }
