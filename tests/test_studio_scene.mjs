import assert from "node:assert/strict";
import { CHANNELS, makeProjection, makeParticles, closestChannel } from "../docs/studio-geometry.js";
import { StudioRenderer } from "../docs/studio-renderer.js";

const wide=makeParticles(false),small=makeParticles(true);
assert.equal(wide.rain.length,1025);assert.equal(small.rain.length,475);
assert.deepEqual(wide,makeParticles(false));
for(const size of [[940,480],[360,330],[1280,530]]){
  const [w,h]=size;
  for(const yaw of [-.58,-.17,0,.58]){
    const project=makeProjection(w,h,yaw,.12);
    for(const [i,channel] of CHANNELS.entries()){
      const p=project(channel.x,1.75,0);
      assert(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.scale>0);
      assert.equal(closestChannel(project,p.x,p.y,w,h),i);
      const floor=project(channel.x,0,0),top=project(channel.x,5,0);
      assert(floor.y>top.y,"vertical rain path should project upwards");
      assert(floor.x>-15&&floor.x<w+15,"channel centers stay inside stage");
    }
  }
}
let draws=0;
const grad={addColorStop(){}};
const context=new Proxy({createRadialGradient:()=>grad,createLinearGradient:()=>grad,
  stroke(){draws++;},fill(){draws++;},fillRect(){draws++;},resetTransform(){}},
  {get(target,key){return key in target?target[key]:()=>{};}});
const canvas={};const renderer=new StudioRenderer(canvas,context);
assert(renderer.resize(940,480,3));assert.equal(canvas.width,1410);assert.equal(canvas.height,720);
assert.equal(renderer.resize(940,480,3),false);
renderer.setSelected([CHANNELS[0].id,CHANNELS[3].id]);renderer.paint(0,0,true);
assert.equal(renderer.power[0],1);assert.equal(renderer.power[3],1);assert.equal(renderer.power[1],.43);
renderer.setHover(2);renderer.paint(.2,.2,false);assert(renderer.power[2]>.43);
renderer.activeLane=1;renderer.progress=.375;renderer.paint(.2,0,true);assert.equal(renderer.power[1],.91);
renderer.setCamera(9,-9);assert.equal(renderer.targetYaw,.58);assert.equal(renderer.targetTilt,-.22);
for(const mode of ["rain","stars"]){
  renderer.setMode(mode);
  for(const t of [0,1.25,2.5,3.75,5])renderer.paint(t,.12,true);
}
assert(draws>100);
renderer.resetCamera();renderer.paint(5,0,true);assert(Math.abs(renderer.yaw+.17)<1e-9);
assert(renderer.resize(360,330,3));assert.equal(canvas.width,432);assert(renderer.compact);
renderer.paint(5.25,.25,true);
console.log("Scene geometry, bounded rendering, camera transforms, channel hit mapping, selection transitions, mobile DPR and two modes passed.");
