// A signal lamp above the mooring, and three suspended brass tubes on the
// headland. Each plunger sits at the gloved fingertip in the stop's frame.
import * as THREE from "../../vendor/three/three.module.min.js";
import { stations, trailPoint } from "../journey/route.js?v=2";
import { terrainHeight } from "../journey/landscape.js?v=2";
import { shoreStops, touch } from "./interactions.js?v=1";

function mount(set,site) {
  const root=new THREE.Group();
  const [x,z]=trailPoint(stations.find(s=>s.id===site).x);
  root.position.set(x,terrainHeight(x,z),z);
  root.rotation.y=shoreStops[site].yaw;
  set.group.add(root);
  const parts=[];
  function plank(color,x,y,z,w,h,d,angle=0){
    const piece=new THREE.Object3D();
    piece.position.set(x,y,z);piece.scale.set(w,h,d);piece.rotation.z=angle;
    piece.updateMatrix();
    parts.push([color,piece.matrix]);
  }
  function assemble(){
    const batch=new THREE.InstancedMesh(new THREE.BoxGeometry(),set.ink(0xffffff),parts.length);
    parts.forEach(([color,matrix],i)=>{
      batch.setMatrixAt(i,matrix);
      batch.setColorAt(i,new THREE.Color(color));
    });
    root.add(batch);
  }
  function cylinder(parent,paint,x,y,z,top,base,height){
    const obj=new THREE.Mesh(new THREE.CylinderGeometry(top,base,height,12),paint);
    obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  return {root,plank,assemble,cylinder};
}

const wood=0x805441, bronze=0xd59b57, iron=0x38424a;
export function pierLamp(set) {
  const {root,plank,assemble,cylinder}=mount(set,"dusk");
  const x=-.88,z=touch.z+.12;
  plank(wood,x,.72,z,.18,1.56,.17);
  plank(iron,x,.17,z,.25,.36,.25);
  plank(bronze,x,.35,z,.26,.043,.26);
  plank(iron,x,1.46,z,.48,.081,.50);
  plank(bronze,x,1.54,z,.38,.096,.38);
  plank(wood,x+.19,touch.y,z,.53,.13,.09);
  for(const dx of [-.171,.171])for(const dz of [-.171,.171])
    plank(iron,x+dx,1.79,z+dz,.033,.49,.033);
  assemble();
  const key=cylinder(root,set.ink(0xdd8957),touch.x,touch.y,touch.z+.04,.069,.069,.10);
  key.rotation.x=Math.PI/2;
  cylinder(root,set.ink(iron),x,2.106,z,.053,.363,.216);
  cylinder(root,set.ink(bronze),x,2.25,z,.044,.071,.1);
  const lens=set.ink(0x935333);
  lens.emissive.setHex(0xffaf58);
  cylinder(root,lens,x,1.79,z,.152,.165,.43);
  const halo=new THREE.Mesh(new THREE.PlaneGeometry(1.92,1.92),new THREE.ShaderMaterial({
    uniforms:{strength:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);eye.xy+=position.xy;gl_Position=projectionMatrix*eye;}',
    fragmentShader:`uniform float strength; varying vec2 vUv;
      void main(){
        float r=length(vUv-.5);
        gl_FragColor=vec4(1.,.46,.13,strength*exp(-9.*r)*(1.-smoothstep(.3,.5,r)));
      }`
  }));
  halo.position.set(x,1.78,z+.23);root.add(halo);
  return use=>{
    const active=use?.id==="pier-lamp";
    const power=active?use.power*(1+.04*Math.sin(use.age*9)):0;
    key.position.z=touch.z+.04+.018*(active?use.press:0);
    lens.emissiveIntensity=.018+power*2.2;
    halo.visible=power>0;
    halo.material.uniforms.strength.value=power;
  };
}

export function chimes(set) {
  const {root,plank,assemble,cylinder}=mount(set,"wind");
  const z=touch.z+.02;
  plank(wood,-1.42,1.39,z,.112,2.91,.112);
  plank(iron,-1.42,.13,z,.174,.29,.174);
  plank(wood,-.88,2.71,z,1.46,.093,.124);
  plank(wood,-1.19,2.49,z,.071,.65,.084,-.785);
  for(const x of [-1.42,-.25])plank(bronze,x,2.71,z,.07,.125,.15);
  assemble();
  const brass=set.ink(bronze), string=set.ink(0xa78b6c);
  brass.emissive.setHex(0x5f361d);
  const keys=[.69,.58,.49].map((length,i)=>{
    const pivot=new THREE.Group();
    pivot.position.set(touch.x-i*.206,2.67,z);
    root.add(pivot);
    const line=2.67-touch.y-length;
    cylinder(pivot,string,0,-line/2,0,.009,.009,line);
    cylinder(pivot,brass,0,-line-length*.5,0,.046,.046,length);
    cylinder(pivot,set.ink(iron),0,-line-length+.057,0,.05,.05,.036);
    return pivot;
  });
  const sail=new THREE.Mesh(new THREE.BoxGeometry(.103,.39,.016),set.ink(0xc85936));
  sail.position.set(0,-1.50,0);keys[0].add(sail);
  return (time,use)=>{
    const active=use?.id==="chimes";
    const impulse=active?use.age:0;
    const free=active?Math.max(0,1-10*Math.min(use.progress,1-use.progress)):1;
    const wind=free*.026*Math.sin(time*3);
    for(const [i,key] of keys.entries()){
      const age=Math.max(0,impulse-i*.15);
      // The first key swings away from the fingertip, then rings down.
      const ring=active?Math.sin((6.9+.53*i)*age)*Math.exp(-age*.85)*use.power:0;
      key.rotation.x=-.31*ring-(i===0&&active ? .009*use.press : 0);
      key.rotation.z=wind-.069*ring+.01*Math.sin(i*1.5);
    }
  };
}
