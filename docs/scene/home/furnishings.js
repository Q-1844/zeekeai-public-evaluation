import { createCinema } from "../objects/cinema.js?v=1";
import * as THREE from "../../vendor/three/three.module.min.js";
import { upstairsSeat, house, upstairs } from "./plan.js?v=2";

export function furnish(kit, inks) {
  const { box,bar,mesh,group,finish }=kit;
  const { wood,dark,iron,brass,plaster }=inks;
  const { x,front,floor }=house;
  const y2=upstairs;
  const walnut=finish(0x695044,0x663d2b,.26);
  const blanket=finish(0x486870,0x26404b,.30);
  const linen=finish(0xd9bd94,0x876141,.25);
  const clay=finish(0xa45d46,0x743726,.21);
  const wool=finish(0x7c4d43,0x794533,.27);
  const tile=finish(0x55616a,0x32363b,.27);
  const amber=finish(0xffc27c,0xffa649,1.08);
  const ember=finish(0xa64d2a,0xe96922,1.26);

  function lamp(px,py,pz,base=0.12,power=7){
    const shade=new THREE.CylinderGeometry(.132,.23,.225,13,1,true);
    const body=mesh(shade,brass,[px,py,pz]);
    body.rotation.y=.11;
    mesh(new THREE.CylinderGeometry(.108,.183,.08,12),amber,[px,py-.086,pz]);
    const light=new THREE.PointLight(0xffae6f,power,7.2,2);
    light.position.set(px,py-.16,pz);
    if(base)box(iron,[px,py+.18,pz],[.026,.28,.026]);
    group.add(light);
    return light;
  }
  function oval(mat,px,py,pz,scale){
    const item=mesh(new THREE.IcosahedronGeometry(1,2),mat,[px,py,pz]);
    item.scale.set(...scale);
    return item;
  }
  function rug(px,py,pz,w,d,primary){
    box(primary,[px,py+.012,pz],[w,.022,d]);
    for(const side of [-1,1]){
      box(linen,[px,py+.023,pz+side*(d*.5-.083)],[w-.11,.009,.033]);
      box(linen,[px+side*(w*.5-.083),py+.024,pz],[.033,.009,d-.12]);
      box(dark,[px,py+.021,pz+side*(d*.5-.134)],[w-.13,.009,.026]);
      for(let i=0;i<17;i++){
        box(linen,[px-w*.46+i*w*.0575,py+.016,pz+side*(d*.5+.047)],[.022,.009,.112],[0,side*.072,0]);
      }
    }
  }
  function shelf(px,py,pz,w){
    box(walnut,[px,py,pz],[w,.081,.46]);
    box(dark,[px,py-.125,pz-.16],[w*.85,.16,.095]);
  }
  function books(px,py,pz,count){
    const palette=[clay,blanket,linen,wool,wood];
    for(let i=0;i<count;i++){
      const h=.27+.08*Math.sin(i*2.7)+.043*(i%3);
      box(palette[i%palette.length],[px+i*.139,py+h*.5,pz],[.115,h,.246],[0,.025*i, (i===count-1)?.16:0]);
      box(linen,[px+i*.139,py+h*.82,pz+.123],[.084,.018,.012]);
    }
  }

  // Cast-iron stove, hearth tile and a stack of split wood.
  const sx=x+1.88,sz=front-5.76;
  box(tile,[sx,floor+.039,sz],[1.68,.075,1.28]);
  box(iron,[sx,floor+.64,sz],[1.04,1.04,.71]);
  box(iron,[sx,floor+1.18,sz],[1.11,.099,.78]);
  box(brass,[sx,floor+.72,sz+.362],[.71,.63,.025]);
  box(iron,[sx,floor+.72,sz+.384],[.63,.545,.046]);
  box(ember,[sx-.022,floor+.716,sz+.407],[.47,.37,.023]);
  for(let i=0;i<4;i++)box(iron,[sx-.20+i*.132,floor+.714,sz+.425],[.026,.385,.027]);
  box(brass,[sx+.347,floor+.73,sz+.439],[.063,.11,.083]);
  for(const sign of [-1,1])for(const depth of [-.23,.23])
    box(iron,[sx+sign*.375,floor+.125,sz+depth],[.119,.20,.116]);
  mesh(new THREE.CylinderGeometry(.138,.138,2.38,10),iron,[sx,floor+2.29,sz-.14]);
  for(let i=0;i<5;i++){
    const px=sx+.90+(i%3)*.19,py=floor+.102+Math.floor(i/3)*.16;
    mesh(new THREE.CylinderGeometry(.087,.103,.44,7),walnut,[px,py,sz+.19],[Math.PI/2,0,0]);
    mesh(new THREE.CylinderGeometry(.063,.061,.012,9),linen,[px,py,sz+.413],[Math.PI/2,0,0]);
  }
  const hearth=new THREE.PointLight(0xff8d50,8.3,5.2,2);
  hearth.position.set(sx,floor+.76,sz+.73);
  group.add(hearth);

  // Kitchen table with a dish and a small reading lamp.
  const tx=x+5.46,tz=front-4.40;
  rug(tx,floor,tz,3.65,1.85,wool);
  box(walnut,[tx,floor+1.07,tz],[2.36,.16,.94]);
  for(const a of [-.94,.94]) for(const b of [-.34,.34])
    box(dark,[tx+a,floor+.52,tz+b],[.115,1.05,.115]);
  box(dark,[tx,floor+.36,tz],[1.92,.095,.16]);
  mesh(new THREE.CylinderGeometry(.235,.15,.07,20),clay,[tx-.66,floor+1.185,tz+.029]);
  mesh(new THREE.CylinderGeometry(.12,.107,.16,14),linen,[tx+.52,floor+1.23,tz+.10]);
  for(const px of [tx-.62,tx+.71]){
    box(walnut,[px,floor+.57,tz+.84],[.57,.075,.49]);
    for(const side of [-.22,.22])for(const depth of [-.18,.18])
      box(dark,[px+side,floor+.28,tz+.84+depth],[.057,.55,.057]);
    box(wood,[px,floor+.99,tz+1.06],[.50,.34,.055]);
    for(const side of [-.207,.207])box(dark,[px+side,floor+.83,tz+1.06],[.062,.58,.061]);
  }
  bar(iron,[tx,floor+3.56,tz],[tx,floor+2.55,tz],.024);
  lamp(tx,floor+2.49,tz,0,9.4);
  shelf(x+8.26,floor+1.54,front-6.21,2.13);
  books(x+7.43,floor+1.59,front-6.17,9);
  shelf(x+8.26,floor+2.02,front-6.21,2.13);
  oval(clay,x+8.65,floor+2.20,front-6.19,[.18,.17,.18]);
  box(plaster,[x+10.77,floor+.46,front-6.03],[2.12,.89,.84]);
  box(walnut,[x+10.77,floor+.946,front-5.97],[2.23,.096,.91]);
  for(const pos of [-.673,0,.673]){
    box(wood,[x+10.77+pos,floor+.48,front-5.60],[.61,.69,.038]);
    box(brass,[x+10.90+pos,floor+.72,front-5.57],[.093,.026,.028]);
  }

  // Loft bed, woven cover and a bench tucked beside the end window.
  const bx=x+2.39,bz=front-4.77;
  rug(bx+.6,y2,bz,3.88,2.43,blanket);
  box(walnut,[bx,y2+.31,bz],[2.92,.39,1.62]);
  box(dark,[bx-1.42,y2+.61,bz],[.125,1.02,1.68]);
  box(linen,[bx,y2+.53,bz],[2.76,.23,1.53]);
  oval(linen,bx-.93,y2+.705,bz,[.43,.116,.56]);
  box(blanket,[bx+.47,y2+.663,bz],[1.77,.099,1.59]);
  for(const side of [-1,1])box(blanket,[bx+.47,y2+.535,bz+side*.784],[1.76,.259,.105]);
  box(wool,[bx+1.29,y2+.73,bz],[.27,.05,1.43]);
  box(wood,[bx-1.29,y2+.379,bz-1.22],[.62,.73,.61]);
  oval(clay,bx-1.3,y2+.79,bz-1.23,[.155,.175,.159]);
  shelf(x+7.30,y2+1.53,front-6.20,2.68);
  books(x+6.21,y2+1.57,front-6.17,12);
  const prints=[
    {x:x+3.10,y:y2+1.74,w:.78,h:.65,color:0x64808d},
    {x:x+10.68,y:y2+1.78,w:.68,h:.88,color:0x887854}
  ];
  for(const print of prints){
    box(dark,[print.x,print.y,front-6.38],[print.w+.064,print.h+.064,.057]);
    box(linen,[print.x,print.y,front-6.344],[print.w,.028+print.h,.027]);
    const scenery=finish(print.color,0x473222,.23);
    box(scenery,[print.x,print.y,front-6.326],[print.w*.78,print.h*.77,.012]);
    for(let i=0;i<3;i++){
      box(clay,[print.x-.1+i*.095,print.y-.10+i*.043,front-6.315],[.11,.14,.005],[0,0,i*.41-.55]);
    }
  }
  lamp(x+4.95,y2+2.54,front-4.15,0,7.9);
  bar(iron,[x+4.95,y2+2.60,front-4.15],[x+4.95,y2+3.22,front-4.15],.024);

  const [seatX,seatZ]=upstairsSeat;
  box(walnut,[seatX+.38,y2+.35,seatZ],[.55,.122,1.52]);
  box(blanket,[seatX+.37,y2+.412,seatZ],[.55,.089,1.42]);
  for(const z of [-.61,.61])
    box(dark,[seatX+.40,y2+.175,seatZ+z],[.13,.35,.155]);
  box(wood,[seatX+.62,y2+.74,seatZ],[.102,.57,1.50]);
  box(wool,[seatX+.468,y2+.58,seatZ-.49],[.122,.34,.345],[.18,0,.18]);
  const loft=lamp(x+11.20,y2+2.30,front-3.16,0,6.3);
  bar(iron,[x+11.20,y2+2.34,front-3.16],[x+11.20,y2+3.18,front-3.16],.024);
  const cinema=createCinema(kit,inks);
  const houseLight=loft.color.clone();
  const silver=new THREE.Color(0x9dcaff), peach=new THREE.Color(0xffb38b);
  return {
    update(time,visitor){
      const use=visitor?.interaction;
      const power=cinema.update(use);
      hearth.intensity=8.1+.48*Math.sin(time*6.6)+.28*Math.sin(time*11.4);
      loft.intensity=6.4+.16*Math.sin(time*2.1)-2.2*power;
      loft.color.copy(houseLight).lerp(use?.program==="beacon"?silver:peach,power*.88);
    },
    dispose:cinema.dispose
  };
}
