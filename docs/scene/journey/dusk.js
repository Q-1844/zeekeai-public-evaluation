import { pierLamp } from "../objects/shore-props.js?v=1";
import * as THREE from "../../vendor/three/three.module.min.js";
import { grass, scenery } from "./scenery.js?v=2";
import { terrainHeight } from "./landscape.js?v=2";

function boat(set) {
  const shape=[[-1.82,.026,.39],[-1.46,.36,.29],[-.77,.61,.20],[-.15,.69,.17],
    [.51,.64,.20],[1.10,.49,.26],[1.66,.20,.34],[1.78,.04,.37]];
  const geo=new THREE.BufferGeometry(), vertices=[], indices=[];
  for (const [x,w,lip] of shape) {
    vertices.push(x,lip,-w,x,lip*.45,-w*.72,x,.027,0,x,lip*.45,w*.72,x,lip,w);
  }
  for(let i=1;i<shape.length;i++){
    for(let j=1;j<5;j++){
      const a=i*5+j,b=a-5;
      indices.push(b-1,b,a-1,b,a,a-1);
    }
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const hullInk=set.ink(0x885648).clone();
  hullInk.side=THREE.DoubleSide;
  const group=new THREE.Group();
  group.add(new THREE.Mesh(geo,hullInk));
  for(const side of [-1,1]){
    const points=shape.map(([x,w,y])=>new THREE.Vector3(x,y,side*w));
    const rail=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),32,.037,6,false);
    group.add(new THREE.Mesh(rail,set.ink(0xcba278)));
  }
  for(const x of [-.84,.06,.91]){
    const plank=new THREE.Mesh(new THREE.BoxGeometry(.23,.051,x>.8?.73:.98),set.ink(0xa77d5e));
    plank.position.set(x,.22,0);
    group.add(plank);
  }
  group.position.set(-51.3,.022,-4.09);
  group.rotation.y=-.23;
  set.group.add(group);
  return group;
}

export function buildRegion() {
  const set=scenery();
  const interact=pierLamp(set);
  const skiff=boat(set);
  const x=-48.9,z=-5.84,y=terrainHeight(x,z);
  set.beam([x,y-.16,z],[x+.03,y+.91,z+.046],.086,0x615040);
  for (const shift of [0,.031,.063]){
    const band=set.mesh("pole",0x9b8260,[x+.029,y+.71+shift,z+.035],[.093,.018,.094]);
    band.rotation.y=.15;
  }
  const cord=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(x,y+.75,z),
    new THREE.Vector3(-49.23,.20,-4.93),
    new THREE.Vector3(-49.50,.39,-4.49)
  ]),14,.015,5,false);
  set.group.add(new THREE.Mesh(cord,set.ink(0x947452)));

  for (const [px,pz,scale] of [[-44.1,-12.3,.85],[-52.85,-11.2,.71],[-55.6,-12.8,.83]]){
    const h=terrainHeight(px,pz);
    set.mesh("stone",0x554946,[px,h+.10,pz],[scale,.38,scale*.68]).rotation.y=px;
  }
  const plants=grass([[-45.2,-11,2.0,1.2,72],[-49.4,-10.5,1.45,.83,53],
    [-52,-11.8,1.8,1.1,70],[-55.85,-9.4,1.45,.72,56],[-53.7,-5.8,.86,.28,36]],
    [0x8d754b,0x9c8658,0xa18559,0x66593d],36113,.58);
  set.group.add(plants.mesh);
  return {
    group:set.group,
    update(time,ratio,visit) {
      interact(visit?.visitor?.interaction);
      skiff.position.y=.027+.014*Math.sin(time*1.46);
      skiff.rotation.x=.023*Math.sin(time*1.12);
      plants.update(time);
    },
    dispose: set.dispose
  };
}
