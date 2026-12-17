import * as THREE from "../../vendor/three/three.module.min.js";

// Five cupped petals with a narrow base fixed to the same calyx. One draw
// for the moving corolla and one for its stem, leaves and luminous heart.
export function createFireBud(height) {
  const group=new THREE.Group();
  group.position.set(1.71,height,.386);
  const matrix=new THREE.Object3D(), color=new THREE.Color();
  const stem=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,7),new THREE.MeshBasicMaterial(),4);
  function plant(i,x,y,z,w,h,d,rotation,ink) {
    matrix.position.set(x,y,z);matrix.scale.set(w,h,d);
    matrix.rotation.set(0,0,rotation);matrix.updateMatrix();
    stem.setMatrixAt(i,matrix.matrix);stem.setColorAt(i,color.setHex(ink));
  }
  plant(0,0,.136,0,.016,.15,.016,0,0x2d4b47);
  plant(1,.072,.104,0,.053,.128,.023,-.93,0x315c56);
  plant(2,-.068,.133,0,.036,.108,.031,.99,0x487262);
  plant(3,0,.31,0,.066,.062,.066,0,0xffe7a8);
  const surface=new THREE.SphereGeometry(1,10,8);
  const p=surface.attributes.position;
  const tint=[];
  const rootTint=new THREE.Color(0xffcb74),tipTint=new THREE.Color(0xe55036);
  for(let i=0;i<p.count;i++){
    const u=(p.getY(i)+1)*.5;
    const vein=.92+.08*Math.sin(p.getX(i)*13);
    p.setXYZ(i,p.getX(i)*(.060+.041*u),u*.251,.19*u*(1-u)+p.getZ(i)*.013);
    color.copy(rootTint).lerp(tipTint,u).multiplyScalar(vein);
    tint.push(color.r,color.g,color.b);
  }
  surface.setAttribute("color",new THREE.Float32BufferAttribute(tint,3));
  surface.computeVertexNormals();
  const paint=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true});
  const petals=new THREE.InstancedMesh(surface,paint,5);
  petals.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.25,0),.31);
  group.add(stem,petals);
  let last=-1;
  function update(use){
    const bloom=use?.id==="fire-bud"?use.power:0;
    if(bloom===last)return;
    last=bloom;
    stem.setColorAt(3,color.setRGB(.21+.79*bloom,.058+.76*bloom,.018+.32*bloom));
    stem.instanceColor.needsUpdate=true;
    paint.color.setScalar(.105+.895*bloom);
    matrix.scale.setScalar(1);matrix.position.set(0,.25,0);
    for(let i=0;i<5;i++){
      matrix.rotation.set(.06+bloom*(1.12+.18*Math.sin(i*7)),i*Math.PI*.4,0,"YXZ");
      matrix.updateMatrix();petals.setMatrixAt(i,matrix.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  }
  update(null);
  return {group,update,dispose(){
    for(const mesh of [petals,stem]){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}
  }};
}
