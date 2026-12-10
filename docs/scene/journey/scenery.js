import * as THREE from "../../vendor/three/three.module.min.js";
import { seeded } from "../math.js?v=4";
import { terrainHeight } from "./landscape.js?v=1";

export function scenery() {
  const group=new THREE.Group();
  const geometry = {
    box:new THREE.BoxGeometry(1,1,1),
    stone:new THREE.IcosahedronGeometry(1,1),
    pole:new THREE.CylinderGeometry(.73,1,1,7),
    pine:new THREE.ConeGeometry(1,1,10)
  };
  const materials=new Map();
  const v=new THREE.Vector3();
  function ink(color) {
    if (!materials.has(color)) materials.set(color,new THREE.MeshLambertMaterial({color}));
    return materials.get(color);
  }
  function mesh(type,color,point,size) {
    const item=new THREE.Mesh(geometry[type],ink(color));
    item.position.set(...point);item.scale.set(...size);group.add(item);
    return item;
  }
  function beam(a,b,r,color){
    const item=mesh("pole",color,a,[r,1,r]);
    v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    item.position.addScaledVector(v,.5);
    item.scale.y=v.length();
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
    return item;
  }
  function dispose() {
    const geometries=new Set(Object.values(geometry));
    const paints=new Set(materials.values());
    group.traverse(node=>{
      if (!node.isMesh) return;
      if(node.isInstancedMesh)node.dispose();
      geometries.add(node.geometry);
      paints.add(node.material);
    });
    for(const asset of [...geometries,...paints])asset.dispose();
  }
  return {group,ink,mesh,beam,dispose};
}

export function grass(patches,colors,seed,strength) {
  const random=seeded(seed), palette=colors.map(c=>new THREE.Color(c));
  const positions=[], colorsOut=[], tips=[], phase=[];
  for(const [x,z,width,depth,n] of patches){
    for(let i=0;i<n;i++){
      const a=random()*Math.PI*2, spread=Math.sqrt(random());
      const bx=x+Math.cos(a)*width*spread,bz=z+Math.sin(a)*depth*spread;
      const by=terrainHeight(bx,bz)-.015;
      const h=.18+random()*.65, w=.026+random()*.045;
      const leanX=(random()-.27)*h*.83,leanZ=(random()-.5)*h*.51;
      const tilt=random()*Math.PI;
      const dx=Math.cos(tilt)*w,dz=Math.sin(tilt)*w;
      const m=[bx+leanX*.35,by+h*.62,bz+leanZ*.35];
      const t=[bx+leanX,by+h,bz+leanZ];
      positions.push(bx-dx,by,bz-dz,bx+dx,by,bz+dz,
        m[0]-dx*.57,m[1],m[2]-dz*.57,
        bx+dx,by,bz+dz,m[0]+dx*.57,m[1],m[2]+dz*.57,
        m[0]-dx*.57,m[1],m[2]-dz*.57,
        m[0]-dx*.57,m[1],m[2]-dz*.57,m[0]+dx*.57,m[1],m[2]+dz*.57,...t);
      const ink=palette[i%palette.length], wave=random()*6.28;
      for(const tip of [0,0,.62,0,.62,.62,.62,.62,1]){
        tips.push(tip*h);phase.push(wave);
        const lit=(.52+.48*tip)*(.82+random()*.27);
        colorsOut.push(ink.r*lit,ink.g*lit,ink.b*lit);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,list,size] of [["position",positions,3],["color",colorsOut,3],["aTip",tips,1],["aPhase",phase,1]]){
    geometry.setAttribute(name,new THREE.Float32BufferAttribute(list,size));
  }
  const material=new THREE.ShaderMaterial({
    vertexColors:true,side:THREE.DoubleSide,
    uniforms:{uTime:{value:0},uWind:{value:strength}},
    vertexShader: /* glsl */ `
      attribute float aTip,aPhase;
      uniform float uTime,uWind;
      varying vec3 hue;
      void main(){
        vec3 p=position;
        float gust=.59+.32*sin(uTime*1.77+p.x*.21)+.16*sin(uTime*5.1+aPhase);
        p.x+=aTip*aTip*uWind*gust;
        p.z+=aTip*aTip*uWind*.18*sin(uTime*2.5+aPhase);
        p.y-=aTip*aTip*uWind*.27*gust;
        hue=color*(.91+.09*gust);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 hue;
      void main(){
        gl_FragColor=vec4(hue,1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  return {mesh,update(time){material.uniforms.uTime.value=time;}};
}
