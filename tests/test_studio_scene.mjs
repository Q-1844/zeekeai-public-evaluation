import assert from "node:assert/strict";
import { makeRainData, rippleData } from "../docs/scene/rain-data.js";
import { makeCurtainData, heartRunoff, heartTurn } from "../docs/scene/curtain-data.js";
import { createCurtainHaze, createCurtainSpray } from "../docs/scene/curtain-light.js";
import { createRainVolume, createRipples } from "../docs/scene/rain-volume.js";
import { createWater } from "../docs/scene/water.js";
import { createSky, createMist } from "../docs/scene/sky.js";
import { WetGlass } from "../docs/scene/wet-glass.js";
import { FallbackWorld } from "../docs/scene/fallback-world.js";

for (const compact of [false,true]) {
  const rain=makeRainData(compact), ripples=rippleData(rain,compact);
  assert.equal(rain.count,compact?2350:6500);
  assert.equal(rain.locations.length,rain.count*3);
  assert.equal(rain.fall.length,rain.count*4);
  assert.equal(rain.appearance.length,rain.count*2);
  assert.deepEqual(rain,makeRainData(compact));
  for (const array of [rain.locations,rain.fall,rain.appearance,ripples.locations,ripples.speeds,ripples.seeds])
    assert(array.every(Number.isFinite));
  const xs=rain.locations.filter((_,i)=>i%3===0), zs=rain.locations.filter((_,i)=>i%3===1);
  assert(xs.some(x=>x<-20)&&xs.some(x=>x>20));
  assert(zs.some(z=>z<-30)&&zs.some(z=>z>12));
  const volume=createRainVolume(compact), impact=createRipples(volume.data,compact);
  assert.equal(volume.mesh.geometry.instanceCount,rain.count);
  assert.equal(impact.mesh.geometry.instanceCount,compact?165:420);
  assert(volume.material.isShaderMaterial);
  assert(volume.material.vertexShader.includes("modelViewMatrix"));
  const curtain=createRainVolume(compact,true);
  assert.deepEqual(curtain.data,makeCurtainData(compact));
  assert(curtain.data.count>rain.count);
  const runoff=heartRunoff(curtain.data,compact);
  const curtainImpact=createRipples(runoff.impacts,compact,true);
  const haze=createCurtainHaze(), spray=createCurtainSpray(curtainImpact.data);
  assert.equal(curtainImpact.material.uniforms.uCurtain.value,1);
  assert(spray.mesh.geometry.getAttribute("aFall").count > curtainImpact.mesh.geometry.instanceCount);
  assert(curtain.data.locations.filter((_,i)=>i%3===1).every(z=>Math.abs(z)<=4));
  assert(curtain.data.floor.every((low,index)=>low>0&&low<curtain.data.fall[index*4]));
  assert(runoff.rain.window.every(share=>share>0&&share<1));
  for(let index=0;index<runoff.rain.count;index++){
    const expected=runoff.rain.locations[index*3+2]-runoff.rain.window[index];
    assert(Math.abs(expected-runoff.impacts.locations[index*3+2])<1e-6);
  }
  assert(Math.abs(heartTurn*38-2*Math.PI)<1e-8);
  for(const part of [curtain,curtainImpact,haze,spray])part.dispose();

  const water=createWater(compact);
  assert.equal(water.mesh.rotation.x,-Math.PI/2);
  assert(water.material.uniforms.tDiffuse);
  water.resize(compact?390:1440,850);
  assert(water.mesh.getRenderTarget().width<=1000);
  const glass=new WetGlass(compact, true);
  glass.resize(800, 600, .75);
  const runners=glass.beads.filter(drop=>drop.runner);
  const initial=runners.map(drop=>drop.y);
  for(let n=0;n<40;n++)glass.step(.02, .85);
  assert(runners.some((drop,index)=>drop.y<initial[index]));
  assert(glass.trails.length>0);
  assert.equal(glass.target.width,600);
  assert.equal(glass.beads.length,compact?205:460);
  assert(glass.geometry.getAttribute("aDrop").count>=glass.beads.length);
  glass.dispose();
  const sky=createSky(), mist=createMist();
  for(const part of [volume,impact,water,sky,mist])part.dispose();
}

let draws=0,lines=0;
const grad={addColorStop(){}};
const context=new Proxy({createRadialGradient:()=>grad,createLinearGradient:()=>grad,
  stroke(){draws++;},fillRect(){draws++;},lineTo(x,y){assert(Number.isFinite(x)&&Number.isFinite(y));lines++;},
  ellipse(x,y,r,ry){assert([x,y,r,ry].every(Number.isFinite));}},
  {get(target,key){return key in target?target[key]:()=>{};}});
globalThis.devicePixelRatio=3;
for(const [w,h,compact] of [[1440,850,false],[390,844,true]]){
  const canvas={getContext:()=>context},renderer=new FallbackWorld(canvas,compact);
  renderer.resize(w,h);
  assert.equal(canvas.width,Math.round(w*(compact?1:1.25)));
  for(const t of [0,1.25,2.5,3.75,5])renderer.render(t,.3,-.2);
  renderer.setMode("wide");renderer.render(1.25);
  renderer.setMode("mixed");renderer.render(1.25);
  renderer.setMode("curtain");renderer.render(1.25);
  renderer.setIntensity(4);assert.equal(renderer.intensity,1.2);
  renderer.setIntensity(0);assert.equal(renderer.intensity,.22);
}
assert(draws>100&&lines>100);
console.log("Continuous world geometry, GPU instances, planar reflector, mobile limits and compatibility renderer passed.");
