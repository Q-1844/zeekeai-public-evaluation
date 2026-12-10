import * as THREE from "../../vendor/three/three.module.min.js";
import { seeded } from "../math.js?v=4";

export function woodGrain(seed, vertical) {
  const size=128, data=new Uint8Array(size*size*4), random=seeded(seed);
  const knots=Array.from({length:5},()=>[random(),random(),.024+random()*.074]);
  for(let yy=0;yy<size;yy++){
    for(let xx=0;xx<size;xx++){
      const u=(vertical?xx:yy)/size,v=(vertical?yy:xx)/size;
      const seam=(u*7.0)%1;
      let crease=Math.sin(v*4.7+u*12.4)*.013;
      for(const [kx,ky,r] of knots){
        const dx=u-kx,dy=v-ky;
        crease+=Math.sign(dx)*r*.45*Math.exp(-(dx*dx+dy*dy*.25)/(r*r));
      }
      const grain=Math.sin((u+crease)*395+Math.sin(v*23+u*6)*1.6);
      const striation=Math.sin((u+crease*.8)*1020+Math.sin(v*51));
      const rim=seam<.046 ? -.24 : seam>.922 ? .033 : 0;
      const variation=.90+.041*grain+.017*striation+(random()-.5)*.051+rim;
      const i=(yy*size+xx)*4;
      data.set([Math.round(241*variation),Math.round(235*variation),Math.round(225*variation),255],i);
    }
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function carpentry() {
  const group=new THREE.Group(), front=new THREE.Group(), door=new THREE.Group();
  const paints=new Set(), geometries=new Set(), textures=new Set(), facade=new Map();
  const batches=new Map();
  const boxGeometry=new THREE.BoxGeometry(1,1,1);
  geometries.add(boxGeometry);
  group.add(front,door);
  function finish(color,emissive=0x000000,intensity=0,texture=null,extra={}) {
    const paint=new THREE.MeshLambertMaterial({color,emissive,emissiveIntensity:intensity,map:texture,...extra});
    if(texture) textures.add(texture);
    paints.add(paint);
    return paint;
  }
  function paintFor(mat,parent) {
    if(parent!==front) return mat;
    if(!facade.has(mat)){
      const copy=mat.clone();
      copy.onBeforeCompile=mat.onBeforeCompile;
      copy.customProgramCacheKey=mat.customProgramCacheKey;
      facade.set(mat,copy);
      paints.add(copy);
    }
    return facade.get(mat);
  }
  function instance(geometry,mat,position,size,angles=[0,0,0],parent=group) {
    if(!batches.has(parent)) batches.set(parent,new Map());
    const shapes=batches.get(parent);
    if(!shapes.has(geometry))shapes.set(geometry,new Map());
    const lists=shapes.get(geometry);
    geometries.add(geometry);
    const paint=paintFor(mat,parent);
    if(!lists.has(paint)) lists.set(paint,[]);
    lists.get(paint).push({position,size,angles});
  }
  function box(mat,position,size,angles,parent) {
    instance(boxGeometry,mat,position,size,angles,parent);
  }
  function mesh(geometry,mat,position,angles=[0,0,0],parent=group) {
    const shape=new THREE.Mesh(geometry,paintFor(mat,parent));
    shape.position.set(...position);
    shape.rotation.set(...angles);
    parent.add(shape);
    geometries.add(geometry);
    return shape;
  }
  function bar(mat,a,b,width,thickness=width,parent=group) {
    const first=new THREE.Vector3(...a), last=new THREE.Vector3(...b), delta=last.clone().sub(first);
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),delta.clone().normalize());
    const angle=new THREE.Euler().setFromQuaternion(q);
    box(mat,first.lerp(last,.5).toArray(),[delta.length()+.014,thickness,width],[angle.x,angle.y,angle.z],parent);
  }
  const instances=[];
  function assemble() {
    const element=new THREE.Object3D();
    for(const [parent,shapes] of batches)for(const [geometry,lists] of shapes){
      for(const [paint,records] of lists){
        const run=new THREE.InstancedMesh(geometry,paint,records.length);
        for(const [i,record] of records.entries()){
          element.position.set(...record.position);
          element.scale.set(...record.size);
          element.rotation.set(...record.angles);
          element.updateMatrix();
          run.setMatrixAt(i,element.matrix);
        }
        run.computeBoundingSphere();
        parent.add(run);
        instances.push(run);
      }
    }
    batches.clear();
  }
  function setFacade(fraction) {
    front.visible=fraction>.008;
    for(const [original,copy] of facade) {
      copy.transparent=original.transparent || fraction<.995;
      copy.depthWrite=original.depthWrite && fraction>=.995;
      copy.opacity=original.opacity*fraction;
    }
  }
  function dispose(){
    for(const run of instances) run.dispose();
    for(const resource of [...geometries,...paints,...textures])resource.dispose();
    group.clear();
  }
  return {group,front,door,finish,box,bar,mesh,instance,assemble,setFacade,dispose};
}
