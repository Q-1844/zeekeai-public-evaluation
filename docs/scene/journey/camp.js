import * as THREE from "../../vendor/three/three.module.min.js";
import { createCampfire } from "../campfire.js?v=10";
import { seeded } from "../math.js?v=4";
import { terrainHeight } from "./landscape.js?v=2";
import { grass, scenery } from "./scenery.js?v=2";

function pineCrown(seed) {
  const random=seeded(seed);
  const rings=[
    [.11,.20],[.17,.84],[.225,1.0],[.29,.69],[.34,.55],[.40,.73],[.46,.79],
    [.51,.52],[.57,.43],[.62,.59],[.68,.54],[.73,.37],[.80,.35],[.86,.24],
    [.92,.18],[.97,.09],[1.0,.009]
  ];
  const radial=15;
  const vertices=[], tint=[], faces=[];
  for(const [i,[y,width]] of rings.entries()){
    for(let j=0;j<radial;j++){
      const a=j/radial*2*Math.PI+i*.071;
      const spread=width*(.82+.21*Math.sin(a*4+i*.53)+random()*.29);
      const dip=(random()-.52)*.064*(1-y);
      vertices.push(Math.cos(a)*spread+.23*y*y,y+dip,Math.sin(a)*spread*.89);
      const shade=.69+.23*Math.max(0.,Math.cos(a+.78))+random()*.08;
      tint.push(shade,shade,shade);
      if(i){
        const s=i*radial+j,next=i*radial+(j+1)%radial;
        faces.push(s-radial,next-radial,s,next-radial,next,s);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(tint,3));
  geometry.setIndex(faces);
  return geometry;
}

function trees(set) {
  const random=seeded(395862);
  const trunks=new THREE.CylinderGeometry(.61,1,1,7);
  const count=33;
  const needle=new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide});
  const bark=new THREE.MeshLambertMaterial({color:0x314044});
  const foliage=[396,177,815].map(seed=>new THREE.InstancedMesh(pineCrown(seed),needle,count/3));
  const stems=new THREE.InstancedMesh(trunks,bark,count);
  const form=new THREE.Object3D(), color=new THREE.Color();
  for(let i=0;i<count;i++){
    const x=-20.3-i*.60+random()*1.24;
    const z=-13.5-random()*8.0-Math.sin(i*.59)*1.35;
    const ground=terrainHeight(x,z),h=2.3+random()**1.5*5.0;
    const lean=(random()-.48)*.095;
    const yaw=random()*6.26;
    form.position.set(x,ground+h*.34,z);
    form.rotation.set(.02,yaw,lean);form.scale.set(.076,h*.71,.075);form.updateMatrix();
    stems.setMatrixAt(i,form.matrix);
    const radius=h*(.17+random()*.082);
    form.position.set(x,ground+h*.09,z);
    form.scale.set(radius,h*.91,radius*.89);
    form.updateMatrix();
    const tree=foliage[i%3], index=Math.floor(i/3);
    tree.setMatrixAt(index,form.matrix);
    color.set(z < -18.5 ? 0x1b3548 : 0x102832).multiplyScalar(.75+random()*.46);
    tree.setColorAt(index,color);
  }
  set.group.add(stems,...foliage);
}

export function buildRegion(compact) {
  const set=scenery();
  trees(set);
  const fire=createCampfire(compact);
  const x=-32.5,z=-9.02;
  const y=terrainHeight(x,z);
  fire.group.position.set(x,y,z);fire.group.scale.setScalar(.77);fire.group.visible=true;
  set.group.add(fire.group);

  // The kettle hangs below the joined tripod rather than above the coals.
  for(const a of [.37,2.46,4.56]){
    const bx=x+Math.cos(a)*.69,bz=z+Math.sin(a)*.69;
    set.beam([bx,terrainHeight(bx,bz),bz],[x+.03,y+1.57,z],.033,0x53413a);
  }
  set.beam([x+.03,y+1.56,z],[x+.03,y+.91,z],.009,0x423937);
  const pot=set.mesh("stone",0x3d3c42,[x+.03,y+.82,z],[.22,.135,.212]);
  pot.rotation.y=.49;
  set.mesh("pole",0x62514a,[x+.03,y+.93,z],[.17,.04,.17]);
  set.mesh("stone",0x75615a,[x+.03,y+.972,z],[.036,.026,.036]);

  const logX=-34.26,logZ=-8.99,logY=terrainHeight(logX,logZ);
  set.beam([logX-.68,logY+.18,logZ],[logX+.72,logY+.18,logZ-.15],.25,0x53453a);
  set.mesh("box",0x8e6350,[logX,logY+.35,logZ],[.57,.045,.43]).rotation.y=-.09;
  set.mesh("box",0x544843,[-30.5,terrainHeight(-30.5,-10.0)+.22,-10.0],[.55,.41,.62]).rotation.y=.23;

  const reeds=grass([[-23.4,-10.8,1.4,.65,48],[-29.6,-12.2,1.3,.98,53],
    [-35.4,-11.7,1.9,.98,55],[-36.7,-6.77,.83,.36,22]], [0x31474a,0x455353,0x515f56],591,.37);
  set.group.add(reeds.mesh);
  return {
    group:set.group,
    update(time, ratio) { fire.update(time,ratio); reeds.update(time); },
    dispose() {
      set.group.remove(fire.group);
      fire.dispose();
      set.dispose();
    }
  };
}
