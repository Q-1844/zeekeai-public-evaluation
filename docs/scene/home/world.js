import * as THREE from "../../vendor/three/three.module.min.js";
import { carpentry, woodGrain } from "./kit.js?v=2";
import { furnish } from "./furnishings.js?v=2";
import { house, porch, stairs, stairEnd, upstairs, doorwayZ } from "./plan.js?v=2";
import { bridgeHeight, bridgeJunction, bridgeLanding, bridgeLength, bridgePoint, headingTo }
  from "../actors/encounter-layout.js?v=1";

function walkDeck(kit, wood, dark) {
  const { floor, x }=house;
  const centers=[...porch,[x+.011,doorwayZ]];
  const edge=centers.map(([px,pz],i)=>{
    const a=centers[Math.max(0,i-1)],b=centers[Math.min(i+1,centers.length-1)];
    const dx=b[0]-a[0],dz=b[1]-a[1], length=Math.hypot(dx,dz);
    return [[px-dz*1.145/length,pz+dx*1.145/length],[px+dz*1.145/length,pz-dx*1.145/length]];
  });
  const vertices=[],uv=[],faces=[];
  for(const [i,[a,b]] of edge.entries()){
    const y=i===0?floor-.012:floor;
    for(const [j,[px,pz]] of [a,b].entries()){
      vertices.push(px,y,pz);
      uv.push(j,px*.20);
    }
    if(i){
      const k=i*2;
      faces.push(k-2,k,k-1,k-1,k,k+1);
      for(const side of [0,1]){
        const p=edge[i-1][side],q=edge[i][side];
        kit.bar(dark,[p[0],floor-.105,p[1]],[q[0],floor-.105,q[1]],.123,.227);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  kit.mesh(geometry,wood,[0,0,0]);
  for(const [i,[a,b]] of edge.entries()){
    if(i<1 || i===edge.length-1)continue;
    for(const [px,pz] of [a,b]){
      kit.box(dark,[px,-.09,pz],[.167,.61,.153],[.02,0,-.015]);
      kit.box(wood,[px,floor+.306,pz],[.102,.70,.097]);
    }
    if(i>1 && i!==3) {
      const p=edge[i-1][0];
      kit.bar(wood,[p[0],floor+.69,p[1]],[a[0],floor+.69,a[1]],.081,.062);
    }
  }
}

function shoreSpur(kit, wood, dark, iron) {
  const angle=headingTo(bridgeJunction,bridgeLanding);
  const from=.80, end=bridgeLength+.10, count=18;
  const step=(end-from)/count;
  const point=(distance,side,height)=>{
    const [x,z]=bridgePoint(distance,side);
    return [x,bridgeHeight(x,z)+height,z];
  };
  for(let i=0;i<count;i++) {
    const across=i%3===0 ? 1.70 : 1.66;
    kit.box(wood,point(from+(i+.5)*step,0,-.042),[across,.106,step-.008],[0,angle,0]);
  }
  for(const side of [-.67,.67]){
    kit.bar(dark,point(from,side,-.116),point(end,side,-.116),.106,.16);
    for(const distance of [1.62,3.05,bridgeLength-.32]) {
      kit.box(dark,point(distance,side,-.242),[.145,.56,.142],[0,angle,0]);
      kit.box(iron,point(distance,side,.015),[.043,.016,.043],[0,angle,0]);
    }
  }
  // A low rail on the far side leaves the silhouettes visible from the lake.
  for(const distance of [1.92,3.25]){
    kit.box(dark,point(distance,-.77,.224),[.089,.46,.091],[0,angle,0]);
  }
  kit.bar(wood,point(1.83,-.77,.45),point(3.36,-.77,.45),.062,.055);
}

function buildHouse(kit) {
  const { box,bar,mesh,group,front:facade,door,finish }=kit;
  const cedar=woodGrain(823,true), grain=woodGrain(872,false);
  const cladding=finish(0x27434e,0x0e2734,.71,cedar);
  const wood=finish(0x9d7959,0x53402f,.36,grain);
  const darkerWood=finish(0x4c4340,0x281e1e,.51,grain);
  const plaster=finish(0xab9c83,0x5e492e,.32);
  const trim=finish(0x6f6254,0x372c25,.45,cedar);
  const iron=finish(0x333d44,0x19212c,.50);
  const brass=finish(0xb7905c,0x6c4a2a,.38);
  const stone=finish(0x495459,0x1c2e3d,.43);
  const roof=finish(0x22323f,0x152333,.71);
  const seam=finish(0x3c4d5d,0x222c3a,.57);
  const glass=finish(0xacc3c7,0x593e22,.14,null,{transparent:true,opacity:.17,depthWrite:false});
  const wick=finish(0xffcc84,0xffad4b,1.22);
  const { x,front,width,depth,floor,rise,eaves,ridge,doorWidth,doorHeight }=house;
  const right=x+width,back=front-depth;
  const middle=front-depth/2;
  const wallHeight=eaves-floor;
  const onFront=(material,ax,bx,ay,by,z=front,thickness=.18)=>{
    if(bx>ax && by>ay)box(material,[(ax+bx)/2,(ay+by)/2,z],[bx-ax,by-ay,thickness],[0,0,0],facade);
  };

  walkDeck(kit,wood,darkerWood);
  shoreSpur(kit,wood,darkerWood,iron);
  for (const cx of [x+.55,x+4.6,x+8.9,right-.49]){
    for(const z of [front-.38,middle,back+.41])
      box(stone,[cx,-.133,z],[.63,.52,.64],[0,.023,0]);
  }
  box(darkerWood,[x+width/2,floor-.155,middle],[width+.18,.265,depth+.20]);
  box(wood,[x+width/2,floor-.022,middle],[width,.044,depth]);
  box(cladding,[x+width/2,floor+wallHeight/2,back],[width,.275+wallHeight,.21]);
  box(plaster,[x+width/2,floor+wallHeight/2,back+.132],[width-.31,wallHeight,.084]);
  box(cladding,[right,floor+wallHeight/2,middle],[.22,wallHeight,depth]);
  box(plaster,[right-.129,floor+wallHeight/2,middle],[.076,wallHeight,depth-.36]);
  const from=doorwayZ-doorWidth/2,to=doorwayZ+doorWidth/2;
  for(const [a,b] of [[back,from],[to,front]]){
    box(cladding,[x,floor+wallHeight/2,(a+b)/2],[.23,wallHeight,b-a]);
    box(plaster,[x+.132,floor+wallHeight/2,(a+b)/2],[.074,wallHeight,b-a-.074]);
  }
  box(cladding,[x,(eaves+floor+doorHeight)/2,doorwayZ],[.21,eaves-floor-doorHeight,doorWidth]);
  for(const z of [from-.044,to+.044])
    box(trim,[x-.035,floor+doorHeight/2,z],[.22,doorHeight+.095,.127]);
  box(trim,[x-.033,floor+doorHeight+.058,doorwayZ],[.28,.14,doorWidth+.27]);
  door.position.set(x-.011,floor,from+.052);
  box(darkerWood,[0,doorHeight*.481,doorWidth*.465],[.092,doorHeight*.951,doorWidth-.102],[0,0,0],door);
  for(const b of [.30,.82]){
    box(trim,[.052,doorHeight*b,doorWidth*.467],[.045,.14,doorWidth-.19],[0,0,0],door);
  }
  box(brass,[.069,1.18,doorWidth*.821],[.104,.084,.067],[0,0,0],door);

  function facadeFloor(bottom,top,l,r,sill,lintel,verticals) {
    onFront(cladding,x,l,bottom,top);
    onFront(cladding,r,right,bottom,top);
    onFront(cladding,l,r,bottom,sill);
    onFront(cladding,l,r,lintel,top);
    for(const edge of [l,r])
      onFront(trim,edge-.072,edge+.072,sill-.10,lintel+.106,front+.111,.16);
    for(const y of [sill,lintel])
      onFront(trim,l-.13,r+.13,y-.065,y+.065,front+.124,.204);
    for(let i=1;i<verticals;i++){
      const xx=l+(r-l)*i/verticals;
      onFront(darkerWood,xx-.026,xx+.026,sill,lintel,front+.023,.093);
    }
    const transom=lintel-(lintel-sill)*.27;
    onFront(darkerWood,l,r,transom-.031,transom+.031,front+.019,.093);
    onFront(glass,l,r,sill,lintel,front+.013,.009);
    box(trim,[(l+r)/2,sill-.055,front+.145],[r-l+.29,.088,.37],[0,0,0],facade);
  }
  facadeFloor(floor,upstairs,x+1.38,right-2.22,floor+.69,floor+2.68,5);
  facadeFloor(upstairs,eaves,x+2.10,right-1.77,upstairs+.53,upstairs+2.50,5);
  for(const cx of [x+.086,right-.084])
    box(trim,[cx,floor+wallHeight/2,front+.103],[.169,wallHeight,.179]);
  const beam=(left,right,parent=group)=> {
    box(darkerWood,[(left+right)/2,upstairs-.097,front+.075],
      [right-left,.28,.18],[0,0,0],parent);
  };
  box(trim,[x+width/2,eaves-.025,front+.11],[width+.24,.15,.23]);

  // The opening is present in the floor geometry, across the entire stair run.
  const wellLeft=stairs.x-.19,wellRight=stairEnd-.012;
  const near=stairs.z+stairs.width*.59,far=stairs.z-stairs.width*.59;
  beam(x,wellLeft);
  beam(wellLeft,wellRight,facade);
  beam(wellRight,right);
  function upperFloor(ax,bx,az,bz,parent=group) {
    box(darkerWood,[(ax+bx)/2,upstairs-.135,(az+bz)/2],[bx-ax,.196,bz-az],[0,0,0],parent);
    box(wood,[(ax+bx)/2,upstairs-.019,(az+bz)/2],[bx-ax,.039,bz-az],[0,0,0],parent);
  }
  upperFloor(x,wellLeft,back,front);
  upperFloor(wellRight,right,back,front);
  upperFloor(wellLeft,wellRight,back,far);
  upperFloor(wellLeft,wellRight,near,front,facade);
  for(const base of [floor,upstairs]){
    box(darkerWood,[x+width/2,base+.334,back+.203],[width-.29,.661,.028]);
    box(trim,[x+width/2,base+.679,back+.223],[width-.27,.060,.075]);
    for(const cx of [x+.57,x+4.51,x+8.91,right-.54]){
      box(wood,[cx,base+1.50,back+.235],[.077,2.99,.068]);
    }
  }
  const span=stairs.count*stairs.tread;
  for(let i=0;i<stairs.count;i++){
    const py=floor+(i+1)*stairs.riser,px=stairs.x+(i+.5)*stairs.tread;
    box(darkerWood,[px-.257,py-stairs.riser*.548,stairs.z],[.085,stairs.riser+.004,stairs.width]);
    box(wood,[px,py-.045,stairs.z],[stairs.tread+.012,.09,stairs.width+.052]);
    box(trim,[px-stairs.tread*.49,py-.045,stairs.z],[.026,.057,stairs.width+.091]);
  }
  const hand=stairs.z+stairs.width*.53;
  for(const [i,edge] of [hand,stairs.z-stairs.width*.53].entries()){
    bar(darkerWood,[stairs.x,floor-.09,edge],[stairEnd,upstairs-.21,edge],.131,.214);
    if(i===0){
      for(let tread=0;tread<=stairs.count;tread+=3){
        const sx=stairs.x+tread*stairs.tread;
        const sy=floor+Math.min(stairs.count,tread+1)*stairs.riser;
        box(wood,[sx,sy+.49,edge],[.073,.99,.074]);
      }
      bar(trim,[stairs.x,floor+1.23,edge],[stairs.x+span,upstairs+.99,edge],.082,.088);
    }
  }
  // A thin guard stays behind the walker in the observation view.
  const loftRail=far-.02;
  for(let i=0;i<8;i++){
    const px=wellLeft+i*(wellRight-wellLeft)/7;
    box(darkerWood,[px,upstairs+.482,loftRail],[.064,.962,.066]);
  }
  bar(wood,[wellLeft,upstairs+.968,loftRail],[wellRight,upstairs+.968,loftRail],.083,.10);

  // Standing-seam roof and timber-lined gables.
  const half=depth/2+.49, height=ridge-eaves+.15, tilt=Math.atan2(height,half);
  const diagonal=Math.hypot(half,height);
  for(const positive of [-1,1]){
    const y=(ridge+eaves-.15)*.5,z=middle+positive*half*.5;
    box(roof,[x+width/2,y,z],[width+.91,.142,diagonal],[tilt*positive,0,0]);
    for(let i=0;i<24;i++){
      const px=x-.34+i*(width+.68)/23;
      box(seam,[px,y+.082,z],[.024,.037,diagonal-.09],[tilt*positive,0,0]);
    }
    for(const cx of [x-.455,right+.455])
      box(darkerWood,[cx,y-.013,z],[.092,.206,diagonal+.061],[tilt*positive,0,0]);
    box(iron,[x+width/2,eaves-.15,middle+positive*half],[width+.93,.12,.13]);
  }
  box(seam,[x+width/2,ridge+.021,middle],[width+.92,.129,.188]);
  for(const [side,cx] of [[-1,x],[1,right]]){
    const gable=new THREE.BufferGeometry();
    gable.setAttribute("position",new THREE.Float32BufferAttribute([cx,eaves,front,cx,ridge-.07,middle,cx,eaves,back],3));
    gable.setIndex(side===-1?[0,1,2]:[2,1,0]);
    gable.computeVertexNormals();
    kit.mesh(gable,cladding,[0,0,0]);
  }
  const chimney=x+2.13;
  box(stone,[chimney,ridge-.225,back+1.08],[.63,1.63,.60]);
  box(iron,[chimney,ridge+.635,back+1.08],[.74,.132,.72]);
  box(iron,[right+.18,eaves*.48,front-.038],[.071,eaves-.23,.074]);
  bar(iron,[right+.183,eaves-.14,front-.038],[right+.141,eaves-.14,front+.35],.072);

  // Porch light and weathered canopy over the real doorway.
  box(roof,[x-.77,floor+3.01,doorwayZ],[1.70,.101,2.18],[0,0,.16]);
  for(const z of [doorwayZ-.964,doorwayZ+.968]){
    bar(darkerWood,[x-1.38,floor,z],[x-1.38,floor+2.88,z],.106);
    bar(trim,[x-1.38,floor+2.15,z],[x-.79,floor+2.89,z],.077);
  }
  box(iron,[x-.29,floor+2.48,to+.14],[.24,.062,.28]);
  box(wick,[x-.294,floor+2.342,to+.14],[.127,.233,.14]);
  box(iron,[x-.29,floor+2.205,to+.14],[.219,.05,.207]);
  const porchLight=new THREE.PointLight(0xffb475,6.8,5.8,2);
  porchLight.position.set(x-.56,floor+2.25,to+.055);
  group.add(porchLight);

  return furnish(kit,{wood,dark:darkerWood,iron,brass,plaster});
}

export function createLakesideHouse() {
  const kit=carpentry();
  const lighting=buildHouse(kit);
  kit.assemble();
  let facade=1;
  return {
    group:kit.group,
    update(time,delta,cutaway,visitor,visible,instant=false){
      kit.group.visible=visible;
      if(!visible)return;
      const goal=cutaway?0:1;
      facade=instant ? goal : THREE.MathUtils.damp(facade,goal,5.2,delta);
      kit.setFacade(facade);
      let swing=0;
      if(visitor && Math.abs(visitor.z-doorwayZ)<1.24 && visitor.y<1.12){
        const near=Math.abs(visitor.x-house.x);
        swing=(1-THREE.MathUtils.smoothstep(near,1.18,2.27))*1.39;
      }
      kit.door.rotation.y=instant ? swing : THREE.MathUtils.damp(kit.door.rotation.y,swing,6.4,delta);
      lighting.update(time,visitor);
    },
    dispose(){lighting.dispose();kit.dispose();}
  };
}
