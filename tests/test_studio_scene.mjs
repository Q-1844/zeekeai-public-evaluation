import assert from "node:assert/strict";
import * as THREE from "../docs/vendor/three/three.module.min.js";
import { ObserverCamera } from "../docs/scene/observer-camera.js";
import { createLakesideHouse } from "../docs/scene/home/world.js";
import { house, insideHouse, stairs, stairSurface, upstairs } from "../docs/scene/home/plan.js";
import { buildCabin } from "../docs/scene/journey/forest-cabin.js";
import { cabin, cabinStairs, cabinSurface, forestX, insideCabin, loft } from "../docs/scene/journey/forest-plan.js";
import { createLandscape } from "../docs/scene/journey/landscape.js";
import { JourneyWorld } from "../docs/scene/journey/world.js";
import { expandShoreline, journeyMix, rainAt, stations, stationAt, trailZ } from "../docs/scene/journey/route.js";
import { makeShoreWalk, shoreTrail } from "../docs/scene/actors/lumen/shore-walk.js";
import { makeRainData, rippleData } from "../docs/scene/rain-data.js";
import { makeCurtainData, projectedLight } from "../docs/scene/curtain-data.js";
import { createCurtainHaze, createCurtainSpray } from "../docs/scene/curtain-light.js";
import { createRainVolume, createRipples } from "../docs/scene/rain-volume.js";
import { createWater } from "../docs/scene/water.js";
import { createSky, createMist } from "../docs/scene/sky.js";
import { WetGlass } from "../docs/scene/wet-glass.js";
import { LIGHT_SHAPES, LIGHT_TRANSITION_MS, LightTransition, lightWeights, projectionSettings, textCoverage, viewSetup } from "../docs/scene/projection-mask.js";
import { createCampfire, fireFlicker } from "../docs/scene/campfire.js";
import { ENVIRONMENT_KEYS, EnvironmentBlend, environmentKey } from "../docs/scene/environment.js";
import { makeBackdrops } from "../docs/scene/environment-backdrops.js";
import { DEFAULT_TUNING, RAIN_PRESETS, rainTuning, residentMode } from "../docs/scene/rain-tuning.js";
import { EMBER_SHORE, emberBehavior, turnAngle } from "../docs/scene/actors/ember-behavior.js";
import { createLumenBehavior } from "../docs/scene/actors/lumen/behavior.js";
import { shoreline } from "../docs/scene/actors/lumen/ground.js";
import { actions } from "../docs/scene/actors/lumen/actions/index.js";
import { FallbackWorld } from "../docs/scene/fallback-world.js";

const heartLight = (x, y, z, size = 1, shape = "heart", mask) =>
  projectedLight(x, y, z, size, [[shape, 1]], mask);
const transition = new LightTransition("heart");
transition.select("crescent", 0);
const halfway = LIGHT_TRANSITION_MS / 2;
const snapshot = transition.sample(halfway).slice();
assert.equal(snapshot[LIGHT_SHAPES.indexOf("heart")], .5);
assert.equal(snapshot[LIGHT_SHAPES.indexOf("crescent")], .5);
transition.select("ring", halfway);
assert.deepEqual(transition.sample(halfway), snapshot);
assert.deepEqual(transition.sample(halfway + LIGHT_TRANSITION_MS), lightWeights("ring"));
transition.select("text", halfway + LIGHT_TRANSITION_MS, true);
assert.deepEqual(transition.sample(halfway + LIGHT_TRANSITION_MS), lightWeights("text"));

for (const [shape, lit, dark] of [
  ["crescent", [-4.6, 7.65], [0, 7.65]],
  ["ring", [5.1, 7.65], [0, 7.65]],
  ["spark", [0, 7.65], [3.5, 9.9]],
  ["ridge", [-2, 9.4], [0, 11]]
]) {
  assert(heartLight(...lit, 0, 1, shape) > .70, shape);
  assert(heartLight(...dark, 0, 1, shape) < .15, shape);
}
const textMask = {width: 1, height: 1, data: new Uint8ClampedArray([255,255,255,255])};
assert(heartLight(0,7.65,0,1,"text",textMask) > heartLight(0,7.65,0,1,"heart"));
assert.deepEqual(rainTuning(null), DEFAULT_TUNING);
assert.deepEqual(rainTuning({contrast: 4, density: .2, length: "100", mist: Infinity}),
  {...DEFAULT_TUNING, contrast: 1.85, density: .52});
for (const preset of Object.values(RAIN_PRESETS)) assert.deepEqual(rainTuning(preset), preset);
assert.equal(residentMode("hidden"), "hidden");
assert.equal(residentMode("still"), "still");
assert.equal(residentMode("unknown"), "live");

const traveler = createLumenBehavior(shoreline);
for (const [id, action] of actions) {
  assert.equal(id,action.id);
  assert(action.duration > 0 && Number.isFinite(action.priority));
}
const active = new Set();
const trail = makeShoreWalk(new THREE.Vector3(100,100,100));
const groundMesh = trail.group.children[0];
const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
const groundUnder = (x,z) => {
  ray.ray.origin.set(x,3,z);
  return ray.intersectObject(groundMesh)[0]?.point.y;
};
let lastPose = traveler.sample(0);
for (let frame=1; frame<=Math.ceil(traveler.duration*120); frame++) {
  const pose=traveler.sample(frame/60,{rain:.8,neighbor:[6,0]});
  active.add(pose.state);
  assert(Math.hypot(pose.x-lastPose.x,pose.z-lastPose.z)<.025);
  assert(Math.abs(turnAngle(lastPose.yaw,pose.yaw))<.05);
  assert(pose.feet.some(foot=>Math.abs(foot.y-pose.y)<.0001));
  for (const [i,foot] of pose.feet.entries()) {
    assert(Math.hypot(foot.x-pose.x,foot.z-pose.z)<.36);
    if (pose.x < -2.6 && foot.y-pose.y < 1e-8) {
      for (const offset of [-.08,.23]) {
        const support = groundUnder(foot.x + Math.sin(foot.yaw)*offset,foot.z + Math.cos(foot.yaw)*offset);
        assert(Math.abs(support - foot.y) < .035, `Planted boot over shoreline: ${foot.x}, ${foot.z}, ${support}`);
      }
    }
    const before=lastPose.feet[i];
    if (foot.y-pose.y<.000001 && before.y-lastPose.y<.000001)
      assert(Math.hypot(foot.x-before.x,foot.z-before.z)<.0001);
  }
  lastPose=pose;
}
assert.deepEqual(active,new Set(["survey","turn","walk","check-lantern","rain-touch","watch-water","rest","idle","listen"]));
const watch = traveler.route.find(item => item.id === "watch-water");
assert.deepEqual(watch.at, shoreTrail.at(-1));
assert(traveler.sample(watch.start + watch.duration / 2).headX > .23);
trail.dispose();

for (const [width,height] of [[1200,760],[390,844]]) {
  const camera = new THREE.PerspectiveCamera();
  const observer = new ObserverCamera(camera);
  observer.resize(viewSetup(width,height), width/height);
  const vista = camera.position.clone();
  const lumen = { x:-4.7, y:.189, z:-8.35 };
  const ember = { x:4.8, y:.16, z:-6.55 };
  const residents = new Map(Object.entries({ lumen, ember }));
  observer.select("lumen");
  observer.update(0,residents);
  assert(vista.equals(camera.position));
  const settle = seconds => {
    for(let i=0;i<seconds*60;i++)observer.update(1/60,residents);
  };
  settle(1);
  assert(camera.position.distanceTo(vista) > .5);
  const halfway = camera.position.clone();
  observer.select("ember");
  observer.update(0,residents);
  assert(halfway.equals(camera.position), "retarget without a cut");
  settle(3);
  assert(camera.position.x > 2);
  residents.delete("ember");
  settle(3);
  assert(vista.equals(camera.position), "removed resident returns to the vista");
  observer.select("lumen",true);
  observer.update(0,residents);
  assert(camera.position.distanceTo(vista) > 10, "paused scene can reframe immediately");
  const closeup = camera.position.x;
  lumen.x -= 4;
  settle(3);
  assert(camera.position.x < closeup - 3.9, "camera actually follows world motion");
  const subject = new THREE.Vector3(lumen.x,lumen.y+1.13,lumen.z);
  camera.updateMatrixWorld();
  subject.project(camera);
  assert(Math.abs(subject.x) < .4 && Math.abs(subject.y) < .4, "subject is framed across aspect ratios");
}
const raintouch=traveler.route.find(item=>item.id==="rain-touch");
assert.equal(traveler.sample(raintouch.start+1,{rain:0}).state,"survey");
assert.equal(traveler.sample(raintouch.start+raintouch.duration/2).open,1);
const motion=traveler.route.find(item=>item.id==="walk");
const walking=traveler.sample(motion.start+motion.duration*.52);
assert(walking.velocity>.8 && Math.abs(walking.headY)>.02 && Number.isFinite(walking.swing));

const routeRegion = {...expandShoreline(shoreline),rainAt};
const expanded = createLumenBehavior(routeRegion);
const landscape = createLandscape(new THREE.Vector3(100,100,100));
const shoreRay=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
const visited=new Set();
let previousOnShore=expanded.sample(0);
let previousRain=1;
for(let frame=1;frame<Math.ceil(expanded.duration*32);frame++){
  const current=expanded.sample(frame/32);
  const place=stationAt(current.x);
  visited.add(place.id);
  assert(Math.hypot(current.x-previousOnShore.x,current.z-previousOnShore.z)<.041);
  const wet=rainAt(current.x);
  assert(Math.abs(wet-previousRain)<.011);
  for(const [i,foot] of current.feet.entries()){
    const before=previousOnShore.feet[i];
    if(current.state!=="stairs" && previousOnShore.state!=="stairs"
      && Math.abs(foot.y-current.y)<1e-8 && Math.abs(before.y-previousOnShore.y)<1e-8){
      assert(Math.hypot(foot.x-before.x,foot.z-before.z)<.0001, "no foot sliding between stations");
    }
    if(frame%5 || foot.x> -12.3 || Math.abs(foot.y-current.y)>1e-8 || current.inside
      || (place.id==="forest" && Math.abs(foot.z-trailZ(foot.x))>.65)) continue;
    for(const tip of [-.10,.22]){
      shoreRay.ray.origin.set(foot.x+tip*Math.sin(foot.yaw),4,foot.z+tip*Math.cos(foot.yaw));
      const hit=shoreRay.intersectObject(landscape.land)[0];
      assert(hit && Math.abs(hit.point.y-current.y)<.022,
        `shore heel and toe at ${shoreRay.ray.origin.toArray()} in ${current.state} (ground ${hit?.point.y}, sole ${foot.y})`);
    }
  }
  previousOnShore=current;
  previousRain=wet;
}
assert.deepEqual([...visited],["rain","camp","dusk","wind","forest"]);
landscape.dispose();

const itinerary=behavior=>behavior.route.map(({id,at,duration})=>[id,at,duration]);
assert.deepEqual(itinerary(expanded),itinerary(createLumenBehavior(routeRegion)));
assert.notDeepEqual(itinerary(expanded),itinerary(createLumenBehavior(routeRegion,723478)));
for(const [id,station] of [["shelter-lantern","camp"],["brace-wind","wind"],["listen","forest"]]){
  const beat=expanded.route.find(phase=>phase.id===id && stationAt(phase.at[0]).id===station);
  assert(beat,`${id} occurs in ${station}`);
  const start=expanded.sample(beat.start),middle=expanded.sample(beat.start+beat.duration*.57);
  const end=expanded.sample(beat.start+beat.duration-.0001);
  assert.equal(middle.wet,0);
  assert.deepEqual(start.feet,middle.feet);
  assert.deepEqual(end.feet,middle.feet);
  assert(Math.abs(middle.headX-start.headX)>.11);
  assert(Math.abs((end.handY??0)-(start.handY??0))<.001);
}

for(let x=5;x> -108;x-=.05){
  const v=journeyMix(x,new THREE.Vector4());
  assert(v.toArray().every(val=>val>=0 && val<=1));
  assert(Math.abs(v.x+v.y+v.z+v.w+rainAt(x)-1)<1e-9);
}
assert.equal(rainAt(-15),1);
assert.equal(rainAt(-26),0);

const cottage=createLakesideHouse();
cottage.update(0,0,true,null,true,true);
cottage.group.updateMatrixWorld(true);
const residentRoute=createLumenBehavior({...expandShoreline(shoreline),hasHouse:true});
const ascent=residentRoute.route.find(phase=>phase.id==="stairs" && phase.points[0][2]===house.floor);
const descent=residentRoute.route.find(phase=>phase.id==="stairs" && phase.points[0][2]===upstairs);
assert(ascent && descent && descent.start>ascent.start);
const indoorsRest=residentRoute.route.find(phase=>phase.id==="rest" && phase.level===upstairs);
assert(insideHouse(...indoorsRest.at));
assert.equal(residentRoute.sample(indoorsRest.start+3).y,upstairs);
assert(residentRoute.sample(indoorsRest.start+3).sit>.84);
const forestBuilding=buildCabin();
forestBuilding.update(0,{cutCabin:true,instant:true});
forestBuilding.group.updateMatrixWorld(true);
const cabinRest=expanded.route.find(phase=>phase.id==="rest" && phase.level===loft);
assert(insideCabin(...cabinRest.at));
assert.equal(expanded.sample(cabinRest.start+3).room,"cabin");
assert.equal(expanded.sample(cabinRest.start+3).y,loft);
assert(expanded.sample(cabinRest.start+3).sit>.84);
const forestStairs=expanded.route.filter(phase=>phase.id==="stairs");
assert.deepEqual(forestStairs.map(phase=>phase.points[0][2]),[cabin.floor,loft,cabin.floor,loft]);
const viewRay=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
function verifyStairs(route,group,steps,surface,phase){
  const landed=new Set();
  let previous=route.sample(phase.start);
  for(let i=1;i<phase.points.length*24;i++){
    const pose=route.sample(phase.start+phase.duration*i/(phase.points.length*24));
    assert(Math.hypot(pose.x-previous.x,pose.y-previous.y)<.076, "stair body advances continuously");
    for(const [side,foot] of pose.feet.entries()){
      const solid=surface(foot.x,foot.z);
      for(const toe of [-.096,.267]){
        const px=foot.x+toe*Math.sin(foot.yaw);
        assert(foot.y+.025>=surface(px,foot.z), "swinging toe and heel clear the riser");
      }
      if (Math.abs(foot.y-solid)>.001 || Math.abs(foot.x-previous.feet[side].x)>.0001) continue;
      const tread=Math.floor((foot.x-steps.x)/steps.tread);
      if(landed.has(tread))continue;
      landed.add(tread);
      viewRay.ray.origin.set(foot.x,foot.y+.045,foot.z);
      const hit=viewRay.intersectObject(group,true)[0];
      assert(hit && Math.abs(hit.point.y-foot.y)<.014, `planted on actual geometry at tread ${tread}`);
    }
    previous=pose;
  }
  assert(landed.size>=steps.count, "both stair directions plant on each tread");
}
for(const phase of [ascent,descent])verifyStairs(residentRoute,cottage.group,stairs,stairSurface,phase);
for(const phase of forestStairs){
  verifyStairs(expanded,forestBuilding.group,cabinStairs,(x,z)=>cabinSurface({state:"stairs"},x,z),phase);
}
forestBuilding.dispose();
const normalCoast=expanded.route.find(phase=>phase.track?.length>15);
const slowCoast=residentRoute.route.find(phase=>phase.track?.length>15);
assert(slowCoast.duration>=normalCoast.duration*1.15,"long walks still use a gentler cadence");
cottage.dispose();

const trailWorld=new JourneyWorld(new THREE.Vector3(100,100,100),true);
const until = async predicate => {
  for(let i=0;i<30 && !predicate();i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert(predicate());
};
const region = id=>trailWorld.areas.find(area=>area.id===id);
trailWorld.update(0,0,0,1);
assert(trailWorld.areas.every(area=>!area.pending && !area.scene));
trailWorld.update(-12,-12,.4,1);
await until(()=>region("camp").scene);
assert.equal(trailWorld.location.id,"rain","camp preloads while the view is still in rain");
trailWorld.update(-38,-38,2,1);
await until(()=>region("dusk").scene);
assert(region("camp").scene);
trailWorld.update(-73,-73,3,1);
await until(()=>region("wind").scene && region("forest").scene);
assert(!region("camp").scene,"old props were released");
assert.equal(trailWorld.location.id,"wind");
trailWorld.update(forestX,forestX,4,1);
assert.equal(trailWorld.location.id,"forest");
assert.equal(trailWorld.weights.w,1);
trailWorld.dispose();

const sideCamera=new THREE.PerspectiveCamera();
const sideObserver=new ObserverCamera(sideCamera);
sideObserver.resize(viewSetup(1200,740),1200/740);
const firstStation=stations[1];
const resident={x:firstStation.x,y:.189,z:trailZ(firstStation.x)};
const liveSubjects=new Map([["lumen",resident]]);
sideObserver.select("lumen-side",true);
sideObserver.update(0,liveSubjects);
assert(sideCamera.position.z-resident.z>12);
assert(sideCamera.getWorldDirection(new THREE.Vector3()).x===0);
const sideX=sideCamera.position.x;
resident.x-=.2;
sideObserver.update(.1,liveSubjects);
assert.equal(sideCamera.position.x,sideX,"small motion stays within the shot");
resident.x-=3;
for(let i=0;i<120;i++)sideObserver.update(1/60,liveSubjects);
assert(sideCamera.position.x<sideX-2);
assert(sideCamera.getWorldDirection(new THREE.Vector3()).x===0);

const actor = emberBehavior();
const states = new Set();
let previous = actor.sample(0);
for (let frame = 1; frame <= 120 * 60; frame++) {
  const pose = actor.sample(frame / 60);
  states.add(pose.state);
  assert(Math.hypot(pose.x - previous.x, pose.z - previous.z) < .04);
  assert(Math.abs(turnAngle(pose.yaw, previous.yaw)) < .09);
  assert(pose.feet.some(foot => foot.y < 1e-9), "one sole is always grounded");
  for (const [index, foot] of pose.feet.entries()) {
    assert((foot.x / EMBER_SHORE.width)**2 + (foot.z / EMBER_SHORE.depth)**2 < .85**2);
    const old = previous.feet[index];
    if (old.y < 1e-9 && foot.y < 1e-9) {
      assert(Math.hypot(foot.x - old.x, foot.z - old.z) < .001, "planted sole does not slide");
    }
  }
  previous = pose;
}
assert.deepEqual(states, new Set(["listen", "turn", "walk", "rest", "watch", "stretch"]));
assert.deepEqual(actor.sample(19.2),emberBehavior().sample(19.2));
assert.notEqual(actor.duration,emberBehavior(473078).duration);

assert.deepEqual(ENVIRONMENT_KEYS, ["rain", "pines", "harbor", "aurora"]);
assert.equal(environmentKey("missing"), "rain");
const environment = new EnvironmentBlend("rain");
environment.select("pines", 0);
const treeMix = environment.sample(485).slice();
assert.deepEqual(Array.from(treeMix), [.5,.5,0,0]);
environment.select("harbor", 485);
assert.deepEqual(environment.sample(485), treeMix);
assert.deepEqual(Array.from(environment.sample(1455)), [0,0,1,0]);
environment.select("aurora", 1455, true);
assert.deepEqual(Array.from(environment.sample(1455)), [0,0,0,1]);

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
  const curtainImpact=createRipples(curtain.data,compact,true);
  const haze=createCurtainHaze(), spray=createCurtainSpray(curtainImpact.data);
  assert.equal(curtainImpact.mesh.geometry.instanceCount,compact?220:580);
  assert(spray.mesh.geometry.getAttribute("aFall").count > curtainImpact.mesh.geometry.instanceCount);
  assert(curtain.data.locations.filter((_,i)=>i%3===1).every(z=>Math.abs(z)<=3.25));
  assert(curtain.data.fall.filter((_,i)=>i%4===0).every(roof=>roof>14));
  const impactX=curtainImpact.data.locations.filter((_,i)=>i%3===0);
  assert(impactX.some(x=>x<-6)&&impactX.some(x=>x>6));
  assert(heartLight(0,7,0)>.80&&heartLight(-4,10,0)>.80&&heartLight(4,10,0)>.80);
  assert(heartLight(0,10.9,0)<.15&&heartLight(7.8,8,0)<.15);
  assert(heartLight(7.8,8,0,1.8)>.80);
  assert(heartLight(-3,8,0,1.35,"half")>.80 && heartLight(3,8,0,1.35,"half")<.15);
  const mask={width:1,height:1,data:new Uint8ClampedArray([255,255,255,255])};
  assert.equal(textCoverage(mask,.5,.5),1);
  assert.equal(textCoverage(mask,1,.5),0);
  assert(heartLight(0,7,0,1,"text",mask)>1);
  assert(heartLight(0,7,0,1,"text",null)<.15);
  assert.deepEqual(projectionSettings({shape:"invalid",size:20,text:"  今夜有雨  ",fire:true}),
    {shape:"heart",size:1.8,text:"今夜有雨",fire:true});
  const fire=createCampfire(compact);
  assert.equal(fire.group.visible,false);
  fire.update(.6,.75);
  assert(fireFlicker(.6) !== fireFlicker(0));
  fire.dispose();
  for(const x of [-6,-4,-2,0,2,4,6]){
    assert(heartLight(x,2,0)>.12&&heartLight(x,2,0)<.25);
  }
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
for (const [key, count] of Object.entries({ rain: 0, pines: 3, harbor: 3, aurora: 2 })) {
  const backdrops = makeBackdrops(key, () => ({getContext: () => context}));
  assert.equal(backdrops.length,count);
  assert(backdrops.every(layer => layer.z < -35 && layer.height > 0 && layer.canvas.width === 1280));
}
globalThis.devicePixelRatio=3;
for(const [w,h,compact] of [[1440,850,false],[390,844,true]]){
  const canvas={getContext:()=>context},renderer=new FallbackWorld(canvas,compact);
  renderer.resize(w,h);
  assert.equal(canvas.width,Math.round(w*(compact?1:1.25)));
  for(const t of [0,1.25,2.5,3.75,5])renderer.render(t,.3,-.2);
  renderer.setIntensity("wide",4);assert.equal(renderer.intensity.wide,1.2);
  renderer.setIntensity("heart",0);assert.equal(renderer.intensity.heart,0);
  renderer.render(1.25);
  renderer.setIntensity("wide",0);
  renderer.setIntensity("heart",.8);
  assert.deepEqual(renderer.intensity,{heart:.8,wide:0});
  renderer.setProjection(projectionSettings({shape:"half",size:1.8,fire:true}));
  renderer.render(1.25);
}
assert(draws>100&&lines>100);
console.log("Rain geometry, projection masks, tuning, resident stance and action layers, campfire, planar reflector and compatibility renderer passed.");
