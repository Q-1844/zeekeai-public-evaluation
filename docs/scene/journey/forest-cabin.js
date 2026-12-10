import * as THREE from "../../vendor/three/three.module.min.js";
import { carpentry } from "../home/kit.js?v=2";
import { cabin, cabinStairs, loft, readingSeat, stairEnd } from "./forest-plan.js?v=1";
import { fitSurface, forestWindow, stoneSurface, timberSurface } from "./forest-materials.js?v=1";

export const chimney = {x:cabin.x+8.63,y:cabin.ridge-.23,z:cabin.front-3.94};

export function buildCabin() {
  const kit=carpentry();
  const {box,bar,mesh,instance,finish,group,front:facade,door}=kit;
  const {x,width,front,depth,floor,eaves,ridge,doorX,doorWidth,doorHeight}=cabin;
  const right=x+width,back=front-depth,mid=x+width*.5;
  const wood=timberSurface(), mineral=stoneSurface();
  const timber=(color,base,amount)=>fitSurface(finish(color,base,amount,wood),3.1,.43);
  const heartwood=timber(0xa88058,0x543e2d,.32);
  const grain=timber(0x856548,0x3a2e28,.34);
  const pitch=timber(0x4a3b32,0x262027,.34);
  const red=timber(0x75503a,0x3f2c27,.36);
  const cedar=[grain,red,timber(0x947154,0x3f342c,.33)];
  const lining=fitSurface(finish(0xb89870,0x5c4532,.39,wood),.73,1.36);
  const charcoal=finish(0x383c3b,0x202826,.49);
  const slate=fitSurface(finish(0x3b4645,0x253333,.32,mineral),1.19,.81);
  const edge=finish(0x5b594a,0x313a30,.34);
  const stone=[0x71766b,0x555d53,0x85816e].map(c=>fitSurface(finish(c,0x303731,.36,mineral),1.06,1.06));
  const copper=finish(0xbe8753,0x58301c,.46);
  const flame=finish(0xffb369,0xff9952,1.02);
  const cloth=finish(0x5a7666,0x2a4b38,.33);
  const blanket=finish(0xad6450,0x632d25,.53);
  const flax=finish(0xdec396,0x754e2d,.42);
  const pane=forestWindow(finish(0xb8cbd0,0x596767,.10,null,{transparent:true,opacity:.23,depthWrite:false}));
  const zero=[0,0,0];

  function boards(mat,left,right,bottom,top,z,parent=group,thickness=.16){
    if(right-left>.018 && top-bottom>.018)
      box(mat,[(left+right)*.5,(bottom+top)*.5,z],[right-left,top-bottom,thickness],zero,parent);
  }
  function framing(rect,z,parent) {
    const [left,right,bottom,top]=rect;
    for(const line of [left,right]) boards(pitch,line-.057,line+.057,bottom-.087,top+.085,z,parent,.23);
    for(const line of [bottom,top])boards(heartwood,left-.09,right+.09,line-.055,line+.055,z,parent,.21);
    for(const px of [left+(right-left)/3,right-(right-left)/3])
      boards(pitch,px-.023,px+.023,bottom,top,z-.02,parent,.15);
    boards(pitch,left,right,bottom+(top-bottom)*.54,bottom+(top-bottom)*.54+.043,z-.01,parent,.16);
    boards(pane,left,right,bottom,top,z-.056,parent,.012);
    box(heartwood,[(left+right)/2,bottom-.046,z+.045],[right-left+.21,.071,.31],zero,parent);
  }

  const bins=[
    [x+.50,x+1.63,floor+.86,floor+2.27],
    [doorX-doorWidth*.5,doorX+doorWidth*.5,floor,floor+doorHeight],
    [x+6.53,x+10.87,floor+.89,floor+2.38],
    [x+2.91,x+5.08,loft+.60,loft+2.04],
    [x+7.14,x+9.66,loft+.62,loft+2.03]
  ];
  // Each horizontal course is split where a window or the door passes through.
  const heights=[floor,eaves,...bins.flatMap(r=>r.slice(2))];
  for(let y=floor+.212;y<eaves;y+=.212)heights.push(y);
  heights.sort((a,b)=>a-b);
  for(let row=1;row<heights.length;row++){
    const low=heights[row-1],high=heights[row];
    if(high-low<.009)continue;
    const y=(low+high)*.5,course=Math.floor((y-floor)/.212);
    const ink=cedar[(course*11)%3];
    const gaps=bins.filter(rect=>rect[2]<y && rect[3]>y).sort((a,b)=>a[0]-b[0]);
    let last=x;
    for(const [left,right] of gaps){
      boards(ink,last,left,low+.006,high-.005,front,facade);
      last=right;
    }
    boards(ink,last,right,low+.006,high-.005,front,facade);
  }
  for(const [i,rect] of bins.entries()){
    if(i!==1)framing(rect,front+.10,facade);
  }
  for(let y=floor;y<eaves-.02;y+=.215){
    const tp=Math.min(eaves-y,.206);
    const ink=cedar[Math.round(y*29)%3];
    for(const end of [x,right])box(ink,[end,y+tp/2,(front+back)*.5],[.22,tp,depth+.12]);
    box(ink,[mid,y+tp/2,back],[width+.10,tp,.21]);
  }
  box(lining,[mid,(eaves+floor)/2,back+.126],[width-.34,eaves-floor,.056]);
  for(const end of [x,right])box(lining,[end+(end===x?.125:-.125),(eaves+floor)/2,(back+front)*.5],[.07,eaves-floor,depth-.16]);
  for(const corner of [x+.085,right-.085])for(const zz of [front+.068,back-.068])
    box(pitch,[corner,(eaves+floor)*.5,zz],[.22,eaves-floor,.14]);
  for(const h of [floor,loft]){
    box(grain,[mid,h+.14,back+.166],[width-.36,.235,.081]);
    box(heartwood,[mid,h+.271,back+.188],[width-.36,.038,.079]);
  }
  for(const px of [x+3.16,x+7.67])
    box(pitch,[px,(eaves+floor)*.5,back+.177],[.17,eaves-floor,.15]);
  box(pitch,[mid,loft-.16,back+.215],[width-.33,.19,.26]);

  const frameLeft=doorX-doorWidth*.5, frameRight=doorX+doorWidth*.5;
  for(const px of [frameLeft,frameRight])boards(pitch,px-.064,px+.064,floor,floor+doorHeight,front+.132,facade,.23);
  boards(heartwood,frameLeft-.09,frameRight+.09,floor+doorHeight-.052,floor+doorHeight+.058,front+.14,facade,.25);
  door.position.set(frameLeft+.054,floor,front-.011);
  box(pitch,[doorWidth*.469,doorHeight*.493,0],[doorWidth-.102,doorHeight-.043,.09],zero,door);
  for(const py of [.34,1.73])box(heartwood,[doorWidth*.467,py,.051],[doorWidth-.20,.115,.04],zero,door);
  box(copper,[doorWidth*.784,1.10,.081],[.094,.102,.073],zero,door);

  function floorBoards(ax,bx,az,bz,h,parent=group){
    box(pitch,[(ax+bx)*.5,h-.13,(az+bz)*.5],[bx-ax,.18,bz-az],zero,parent);
    box(heartwood,[(ax+bx)*.5,h-.026,(az+bz)*.5],[bx-ax,.052,bz-az],zero,parent);
  }
  floorBoards(x-.10,right+.10,back-.09,front+.06,floor);
  for(const px of [x+.32,x+3.75,x+7.12,right-.31])
    for(const z of [front-.21,back+.36])box(stone[1],[px,floor-.164,z],[.54,.185,.54]);
  floorBoards(x+.13,x+5.09,front+.013,front+1.55,floor+.007);
  for(let i=0;i<7;i++){
    const zz=front+.185+i*.196;
    box(pitch,[x+2.59,floor+.009,zz],[4.86,.008,.011]);
  }

  const wellLeft=cabinStairs.x-.21,wellRight=stairEnd-.016;
  const far=cabinStairs.z-cabinStairs.width*.57,near=cabinStairs.z+cabinStairs.width*.57;
  floorBoards(x,wellLeft,back,front,loft);
  floorBoards(wellRight,right,back,front,loft);
  floorBoards(wellLeft,wellRight,back,far,loft);
  floorBoards(wellLeft,wellRight,near,front,loft,facade);
  for(let i=0;i<cabinStairs.count;i++){
    const tx=cabinStairs.x+(i+.5)*cabinStairs.tread,ty=floor+(i+1)*cabinStairs.riser;
    box(grain,[tx,ty-.046,cabinStairs.z],[cabinStairs.tread+.008,.092,cabinStairs.width]);
    box(pitch,[tx-.278,ty-.145,cabinStairs.z],[.07,.195,cabinStairs.width-.038]);
  }
  const rail=cabinStairs.z+cabinStairs.width*.52;
  for(const z of [rail,far])bar(pitch,[cabinStairs.x,floor-.064,z],[stairEnd,loft-.172,z],.111,.144);
  for(let i=0;i<=cabinStairs.count;i+=2){
    const px=cabinStairs.x+i*cabinStairs.tread;
    const py=floor+Math.min(cabinStairs.count,i+1)*cabinStairs.riser;
    box(heartwood,[px,py+.437,rail],[.064,.88,.072]);
    box(pitch,[Math.min(px+.07,wellRight),loft+.41,far-.027],[.065,.82,.072]);
  }
  bar(heartwood,[cabinStairs.x,floor+1.127,rail],[stairEnd,loft+.889,rail],.092);
  bar(heartwood,[wellLeft,loft+.826,far-.025],[wellRight,loft+.826,far-.025],.083);

  // Steep board roof: the ridge runs into the grove, facing the shore on end.
  const half=width/2+.44, roofBase=eaves-.13;
  const slope=Math.atan2(ridge-roofBase,half), len=Math.hypot(half,ridge-roofBase);
  const roofZ=(front+back)*.5;
  for(const dir of [-1,1]){
    const angle=-dir*slope;
    box(slate,[mid+dir*half*.5,(roofBase+ridge)*.5,roofZ],[len,.157,depth+.93],[0,0,angle]);
    for(let i=0;i<=19;i++){
      const t=i/19;
      box(edge,[mid+dir*half*t,ridge-(ridge-roofBase)*t+.098,roofZ],[.022,.033,depth+.91],[0,0,angle]);
    }
    for(const nz of [front+.47,back-.47]){
      box(pitch,[mid+dir*half*.5,(roofBase+ridge)*.5,nz],[len+.09,.193,.127],[0,0,angle]);
    }
  }
  box(edge,[mid,ridge+.045,roofZ],[.167,.106,depth+.97]);
  for(let y=eaves;y<ridge-.055;y+=.166){
    const dx=(1-(y+.080-eaves)/(ridge-eaves))*width*.50;
    if(dx<.02)continue;
    for(const z of [front,back])boards(cedar[Math.round(y*27)%3],mid-dx,mid+dx,y,y+.155,z,group,.181);
  }
  const ventY=eaves+1.05;
  const disc=mesh(new THREE.CylinderGeometry(.35,.35,.042,18),pitch,[mid,ventY,front+.128],[Math.PI/2,0,0]);
  disc.renderOrder=1;
  for(let i=-2;i<=2;i++)
    box(heartwood,[mid,ventY+i*.096,front+.153],[.59-.083*Math.abs(i),.031,.019]);
  for(const f of [-1,1])
    bar(pitch,[mid+f*width*.499,eaves-.045,front+.115],[mid,ridge-.062,front+.115],.117,.119);
  box(stone[0],[chimney.x,chimney.y-.91,chimney.z],[.63,1.82,.67]);
  for(let i=0;i<9;i++){
    const py=chimney.y-1.72+i*.193;
    const joint=i%2===0?.085:-.083;
    for(const side of [-1,1]){
      const length=.322-side*joint;
      box(stone[(i+side+3)%3],[chimney.x+joint+side*(length+.010)*.5,py,chimney.z+.343],
        [length,.176,.054]);
    }
  }
  box(charcoal,[chimney.x,chimney.y+.04,chimney.z],[.78,.14,.79]);

  // Porch lantern, an open shed for firewood and a bench upstairs.
  const canopyX=x+2.64;
  box(slate,[canopyX,floor+2.79,front+.76],[5.13,.13,1.75],[.12,0,0]);
  for(const px of [x+.26,x+4.95]){
    box(pitch,[px,floor+1.32,front+1.43],[.127,2.66,.131]);
    bar(grain,[px,floor+2.03,front+1.43],[px,floor+2.64,front+.87],.088);
  }
  function pendant(px,py,pz) {
    mesh(new THREE.CylinderGeometry(.115,.245,.16,12,1,true),copper,[px,py,pz]);
    mesh(new THREE.CylinderGeometry(.117,.125,.07,12),flame,[px,py-.099,pz]);
    box(charcoal,[px,py+.18,pz],[.024,.24,.026]);
  }
  function lamp(color,power,x,y,z,range) {
    const light=new THREE.PointLight(color,power,range,2);
    light.position.set(x,y,z);group.add(light);
    return light;
  }
  pendant(doorX+.91,floor+2.28,front+.79);
  const lantern=lamp(0xffb176,8.7,doorX+.91,floor+2.10,front+.91,5.0);
  const logShape=new THREE.CylinderGeometry(.87,1,1,7);
  const logEnd=new THREE.CylinderGeometry(1,1,1,8);
  for(let i=0;i<10;i++){
    const px=x+.50+(i%4)*.203+Math.floor(i/4)*.074;
    const py=floor+.095+Math.floor(i/4)*.157;
    const end=front+.633+.052*Math.sin(i*2.1);
    const radius=.102+.015*Math.sin(i*3.6);
    instance(logShape,pitch,[px,py,end-.208],[radius,.435,radius],[Math.PI/2,0,0]);
    instance(logEnd,heartwood,[px,py,end+.012],[radius*.85,.018,radius*.85],[Math.PI/2,0,0]);
  }

  const fx=x+1.34,fz=back+1.38;
  box(stone[0],[fx,floor+.11,fz],[1.78,.21,1.27]);
  box(charcoal,[fx,floor+.68,fz],[1.04,.96,.72]);
  box(stone[1],[fx,floor+1.18,fz],[1.26,.11,.87]);
  box(flame,[fx,floor+.67,fz+.37],[.66,.43,.035]);
  for(const xx of [-.245,0,.245])box(charcoal,[fx+xx,floor+.67,fz+.392],[.029,.443,.052]);
  mesh(new THREE.CylinderGeometry(.102,.108,1.68,10),charcoal,[fx,floor+2.00,fz-.02]);
  // The hearth lights the nearby wood and stove, with the table lamp providing
  // the wider fill downstairs rather than a light for every glowing fixture.
  lamp(0xffa160,5.25,fx+.22,floor+.87,fz+.81,3.15);

  const tx=x+7.52,tz=back+1.25;
  box(cloth,[tx,floor+.015,tz],[3.32,.019,1.84]);
  box(heartwood,[tx,floor+.91,tz],[2.21,.108,.86]);
  for (const a of [-.89,.89])for(const b of [-.30,.30])
    box(pitch,[tx+a,floor+.436,tz+b],[.107,.872,.08]);
  mesh(new THREE.LatheGeometry([new THREE.Vector2(0,0),new THREE.Vector2(.143,.035),
    new THREE.Vector2(.167,.116),new THREE.Vector2(.095,.182),new THREE.Vector2(.086,.22)],15),
    charcoal,[tx-.47,floor+.969,tz+.15]);
  for(const off of [.25,.59])mesh(new THREE.CylinderGeometry(.079,.067,.12,12),flax,[tx+off,floor+1.026,tz+.112]);
  pendant(tx,floor+2.38,tz);
  lamp(0xffc594,9.6,tx-.27,floor+2.18,tz+.34,6.15);
  box(heartwood,[x+4.92,floor+1.49,back+.33],[2.06,.084,.49]);
  for(let i=0;i<8;i++)box([flax,blanket,cloth,pitch][i%4],[x+4.06+i*.172,floor+1.683,back+.32],[.124,.226+.067*Math.sin(i),.23]);

  const bx=x+2.06,bz=back+1.52;
  box(pitch,[bx,loft+.241,bz],[2.54,.31,1.31]);
  box(flax,[bx,loft+.484,bz],[2.46,.23,1.29]);
  box(cloth,[bx+.42,loft+.621,bz],[1.52,.091,1.355]);
  box(blanket,[bx+.84,loft+.666,bz],[.51,.035,1.33]);
  const pillow=mesh(new THREE.IcosahedronGeometry(1,2),flax,[bx-.80,loft+.681,bz]);
  pillow.scale.set(.34,.117,.47);
  box(pitch,[bx-1.28,loft+.571,bz],[.138,.92,1.40]);
  box(heartwood,[x+6.08,loft+1.19,back+.325],[2.67,.073,.51]);
  for(let i=0;i<12;i++){
    box([blanket,flax,cloth,red][i%4],[x+4.98+i*.185,loft+1.385,back+.305],
      [.13,.265+.085*Math.sin(i*1.75),.27],[0,0,(i%3-1)*.043]);
  }
  pendant(x+5.11,loft+2.30,back+1.4);
  lamp(0xffb978,10.8,x+6.75,loft+1.91,back+1.92,7.25);
  const [seatX,seatZ]=readingSeat;
  box(heartwood,[seatX+.34,loft+.35,seatZ],[.61,.135,1.42]);
  box(blanket,[seatX+.35,loft+.427,seatZ],[.58,.075,1.37]);
  box(pitch,[seatX+.64,loft+.71,seatZ],[.09,.589,1.43]);
  for(const dz of [-.51,.51])box(pitch,[seatX+.377,loft+.178,seatZ+dz],[.12,.35,.123]);
  pendant(seatX-.19,loft+2.24,front-2.07);
  kit.assemble();

  let closed=1;
  function update(time, visit) {
    const goal=visit?.cutCabin ? 0 : 1;
    const visitor=visit?.visitor;
    const dt=visit?.delta??.033;
    closed=visit?.instant ? goal : THREE.MathUtils.damp(closed,goal,5.2,dt);
    kit.setFacade(closed);
    let swing=0;
    if(visitor && visitor.y<.97 && Math.abs(visitor.x-doorX)<1.08)
      swing=(1-THREE.MathUtils.smoothstep(Math.abs(visitor.z-front),.98,1.93))*1.36;
    door.rotation.y=visit?.instant ? swing : THREE.MathUtils.damp(door.rotation.y,swing,6.7,dt);
    door.visible=closed>.038 || door.rotation.y>.12;
    lantern.intensity=8.66+.16*Math.sin(3.26*time);
  }
  return {group,update,dispose:kit.dispose};
}
