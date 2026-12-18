import assert from "node:assert/strict";
import * as THREE from "../docs/vendor/three/three.module.min.js";
import { createLumenModel } from "../docs/scene/actors/lumen/model.js";
import { createFireBud } from "../docs/scene/objects/fire-bud.js";
import { seatSwitch, touch } from "../docs/scene/objects/interactions.js";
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
import { DEFAULT_TUNING, RAIN_PRESETS, rainTuning, residentMode } from "../docs/scene/rain-tuning.js";
import { EMBER_SHORE, emberBehavior, poseEmberEncounter, turnAngle } from "../docs/scene/actors/ember-behavior.js";
import { createLumenBehavior } from "../docs/scene/actors/lumen/behavior.js";
import { shoreline } from "../docs/scene/actors/lumen/ground.js";
import { actions } from "../docs/scene/actors/lumen/actions/index.js";
import { ActionDirector } from "../docs/scene/actors/action-director.js";
import { emberActions } from "../docs/scene/actors/ember-actions.js";
import { lumenIntentions } from "../docs/scene/actors/lumen/intentions.js";
import { connectResidentActions, residentActions, residentBehaviors, residentMoods } from "../docs/scene/actors/resident-api.js";
import { ResidentEncounter } from "../docs/scene/actors/resident-encounter.js";
import { bridgeHeight, bridgeJunction, bridgeLanding, emberShoreOffset } from "../docs/scene/actors/encounter-layout.js";
import { poseLumenEncounter } from "../docs/scene/actors/lumen/encounter.js";
import { roamingSchedule } from "../docs/scene/actors/roaming-schedule.js";
import { emberGround, emberSite } from "../docs/scene/actors/ember-trails.js";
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
for(const id of ["survey","turn","walk","rest","idle"])assert(active.has(id));
assert(["rain-touch","shake-rain","quiet-joy"].some(id=>active.has(id)));
const watcher = Array.from({length:12},(_,i)=>createLumenBehavior(shoreline,7269+i*9007))
  .find(behavior=>behavior.route.some(item=>item.id==="watch-water"));
const watch = watcher.route.find(item => item.id === "watch-water");
assert.deepEqual(watch.at, shoreTrail.at(-1));
assert(watcher.sample(watch.start + watch.duration / 2).headX > .23);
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

const routeRegion = {...expandShoreline(shoreline),rainAt,stationAt};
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
const itineraries=Array.from({length:24},(_,i)=>createLumenBehavior({...routeRegion,hasHouse:true},7269+i*9007));
for(const [id,station] of [
  ["shelter-lantern","camp"],["brace-wind","wind"],["listen","forest"],["raise-lantern","forest"],
  ["warm-glove","home"],["slow-breath","cabin"],["study-sky","dusk"],["greet-ember","rain"],["shake-rain","rain"],["quiet-joy","dusk"],["downcast","home"]
]){
  const found=itineraries.flatMap(behavior=>behavior.route.filter(beat=>beat.id===id).map(beat=>({behavior,beat})))
    .find(({behavior,beat})=>behavior.sample(beat.start+.01).site===station);
  assert(found,`${id} occurs in ${station}`);
  const {behavior,beat}=found;
  const inputs={neighbor:[beat.at[0]+1.5,beat.at[1]+2.25]};
  const start=behavior.sample(beat.start+.0001,inputs);
  const middle=behavior.sample(beat.start+beat.duration*.53,inputs);
  const end=behavior.sample(beat.start+beat.duration-.0001,inputs);
  assert.equal(middle.state,id);
  if (station!=="rain") assert.equal(middle.wet,0);
  assert.deepEqual(start.feet,middle.feet);
  assert.deepEqual(end.feet,middle.feet);
  const neutral=behavior.sample(beat.start+beat.duration*.53,{...inputs,director:{select:()=>({id,elapsed:6,duration:5})}});
  const gestureFields=["headX","headY","headZ","handX","handY","lanY","breath"];
  assert(gestureFields.some(key=>Math.abs((middle[key]??0)-(neutral[key]??0))>.06),`${id} changes the pose`);
  for(const key of ["handY","handX","lanY","wristX","wristZ"])
    assert(Math.abs((end[key]??0)-(start[key]??0))<.001);
}

const shoulderReach=(pose,right)=>{
  const swing=Math.sin(pose.time*5.65)*pose.velocity*.056;
  return right
    ? Math.hypot(.479+(pose.lanX??0)-.287,.994+(pose.lanY??0)-1.563,.303+(pose.lanZ??0)-.081)
    : Math.hypot(-.487+(pose.handX??0)+.287,.972+(pose.handY??0)-1.563,.248+(pose.handZ??0)-swing-.081);
};
for(const id of ["raise-lantern","shake-rain","warm-glove","greet-ember","slow-breath","study-sky","quiet-joy","downcast"]){
  for(let quarter=0;quarter<=40;quarter++){
    const t=quarter/40*4, time=.5+quarter/40*2;
    const pose=traveler.sample(time,{director:{select:()=>({id,elapsed:t,duration:4})}});
    for(const right of [true,false])assert(shoulderReach(pose,right)<.673,`${id} exceeds arm reach`);
  }
}

const director=new ActionDirector(lumenIntentions,()=>0);
assert.equal(director.request({action:"walk"},0).reason,"unknown-action");
assert.equal(director.request({mood:"unlisted"},0).reason,"unknown-mood");
assert.equal(director.request({mood:"curious",action:"listen"},0).reason,"invalid-intent");
const queued=director.request({action:"raise-lantern"},1);
assert.equal(queued.status,"queued");
assert.equal(director.request({mood:"curious"},1).reason,"busy");
const forestContext={site:"forest",capabilities:new Set(["lantern"]),standing:true};
const pause={elapsed:0,duration:5.9};
assert.equal(director.select(2,pause,{...forestContext,standing:false}),null);
assert.equal(director.select(2,pause,{...forestContext,site:"rain"}),null);
assert.equal(director.select(2,pause,{...forestContext,capabilities:new Set()}),null);
assert.deepEqual(director.select(3,{...pause,elapsed:.1},forestContext),{id:"raise-lantern",elapsed:0,duration:5.4});
assert(!director.cancel(queued.requestId),"playing actions finish rather than cutting the pose");
assert.equal(director.select(4,pause,{...forestContext,capabilities:new Set()}).id,"raise-lantern");
director.select(8.43,pause,forestContext);
assert.equal(director.status().status,"completed");
assert.equal(director.select(9,pause,forestContext),null);
const cancelled=director.request({action:"listen"},9);
assert(director.cancel(cancelled.requestId));
assert.equal(director.status().status,"cancelled");
director.request({action:"greet-ember"},10);
assert.equal(director.select(55,pause,forestContext),null);
assert.equal(director.status().status,"expired");
director.request({mood:"wary"},56);
assert.equal(director.select(57,pause,forestContext).id,"listen");
director.hide();
assert.equal(director.status().status,"cancelled");
assert.equal(director.select(57,pause,forestContext),null);

const selecting=new ActionDirector(lumenIntentions,()=>0);
selecting.request({mood:"curious"},0);
const firstGesture=selecting.select(1,pause,forestContext).id;
selecting.select(7,pause,forestContext);
selecting.request({mood:"curious"},7);
assert.notEqual(selecting.select(8,pause,forestContext).id,firstGesture);

let playing=true;
const actorStub={mode:"live",director,clock:60};
const observations=new Map([["lumen",{x:1,y:2,z:3,state:"idle",site:"forest",wet:0,capabilities:["lantern","free-hand"]}]]);
const disconnect=connectResidentActions({actors:new Map([["lumen",actorStub]]),observations},()=>playing);
assert(residentActions.listActions("lumen").some(action=>action.id==="warm-glove"));
assert.deepEqual(residentActions.listResidents(),["lumen"]);
assert.equal(residentActions.listBehaviors().length,residentBehaviors.length);
assert.equal(residentActions.listBehaviors("lumen").length,residentBehaviors.length);
assert.deepEqual(residentActions.getState("lumen").position,{x:1,y:2,z:3});
assert.deepEqual(residentActions.getState("lumen").capabilities,["lantern","free-hand"]);
assert.deepEqual(residentActions.listBehaviors("lumen").find(b=>b.id==="greet").eligibleHere,[]);
playing=false;
assert.equal(residentActions.request("lumen",{mood:"calm"}).reason,"paused");
playing=true;
const request=residentActions.request("lumen",{mood:"calm"});
assert(residentActions.cancel("lumen",request.requestId));
actorStub.mode="hidden";
assert.equal(residentActions.request("lumen",{mood:"calm"}).reason,"hidden");
disconnect();
assert.equal(residentActions.getState("lumen"),null);
assert.equal(residentActions.request("lumen",{action:"listen"}).reason,"unavailable");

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
const firstWalk=residentRoute.route.find(phase=>phase.id==="walk");
const submittedAt=firstWalk.start+firstWalk.duration*.5;
const onTheWay=new ActionDirector(lumenIntentions,()=>0);
assert(onTheWay.request({mood:"curious"},submittedAt).ok);
let playedAtHome=false;
for(let t=submittedAt+.09;t<submittedAt+45;t+=.09){
  const pose=residentRoute.sample(t,{director:onTheWay});
  if(onTheWay.status().status==="playing"){
    assert.equal(pose.room,"home");
    assert.equal(pose.velocity,0);
    playedAtHome=true;
  }
  if(onTheWay.status().status==="completed")break;
}
assert(playedAtHome && onTheWay.status().status==="completed",
  "a request made on the boardwalk can complete at the doorway pause");
const ascent=residentRoute.route.find(phase=>phase.id==="stairs" && phase.points[0][2]===house.floor);
const descent=residentRoute.route.find(phase=>phase.id==="stairs" && phase.points[0][2]===upstairs);
assert(ascent && descent && descent.start>ascent.start);
const indoorsRest=residentRoute.route.find(phase=>phase.id==="rest" && phase.level===upstairs);
assert(insideHouse(...indoorsRest.at));
assert.equal(residentRoute.sample(indoorsRest.start+3).y,upstairs);
assert(residentRoute.sample(indoorsRest.start+3).sit>.84);
// A sampled use owns the hands and the object on the same clock. Probe
// discontinuous times too, as the observer can arrive in the middle of a shot.
const screen=cottage.group.getObjectByName("Loft screen");
const visitorModel=createLumenModel();
const useAt=(beat,seconds)=>residentRoute.sample(beat.start+seconds);
assert.equal(indoorsRest.item,"cinema");
const film=useAt(indoorsRest,10);
assert.equal(film.interaction.phase,"watching");
assert.equal(film.interaction.power,1);
assert.equal(film.sit,1);
assert.notEqual(film.interaction.program,useAt(indoorsRest,10+residentRoute.duration).interaction.program);
assert.equal(useAt(indoorsRest,1.75).interaction.power,0);
for(const time of [3.19,indoorsRest.duration-3.04]){
  const atKey=useAt(indoorsRest,time);
  const wristX=atKey.x+.076-(.248+atKey.handZ);
  const wristZ=atKey.z-.487+atKey.handX;
  assert.equal(atKey.interaction.press,1);
  assert(Math.abs(wristX-atKey.x-seatSwitch.x)<.001);
  assert(Math.abs(wristZ-atKey.z-seatSwitch.z)<.001);
  assert(Math.abs(.972+atKey.handY-.41-.16-seatSwitch.top+.024)<.001);
}
cottage.update(10,0,true,film,true,true);
assert(screen.visible);
assert.equal(screen.material.map,null,"no bitmap until a visible draw");
cottage.update(10,0,true,null,true,true);
assert(!screen.visible,"hidden viewer leaves no running screen");
const testActor={mode:"live",clock:film.time,director:new ActionDirector(lumenIntentions)};
const releaseApi=connectResidentActions({
  actors:new Map([["lumen",testActor]]), observations:new Map([["lumen",film]])
},()=>true);
const useSnapshot=residentActions.getState("lumen").interaction;
assert.deepEqual(useSnapshot,film.interaction);
useSnapshot.phase="changed";
assert.equal(residentActions.getState("lumen").interaction.phase,"watching");
assert.equal(residentActions.request("lumen",{action:"listen"}).reason,"busy");
releaseApi();
for(const id of ["cinema","pier-lamp","chimes"]){
  const beat=residentRoute.route.find(b=>b.item===id);
  assert(beat);
  const first=useAt(beat,0.001), last=useAt(beat,beat.duration-.001);
  assert.deepEqual(first.feet,last.feet);
  for(let i=0;i<100;i++){
    const t=beat.duration*(i+.5)/100;
    const pose=useAt(beat,t);
    assert.equal(pose.interaction.id,id);
    assert.deepEqual(pose.feet,first.feet);
    assert(pose.interaction.power>=0 && pose.interaction.power<=1);
    const reach=Math.hypot(-.20+pose.handX,-.591+pose.handY,.167+pose.handZ);
    assert(reach<.673,"glove stays within the two-bone reach");
    if(i%10===0)visitorModel.pose(pose,()=>pose.y);
  }
  assert(Math.abs(last.handX)<.0001 && Math.abs(last.handY)<.0001);
  assert.equal(last.interaction.power,0);
  if(id==="cinema")continue;
  const contact=useAt(beat,1.64);
  assert(Math.abs(contact.handX-.487-touch.x)<.001);
  assert(Math.abs(contact.handY+.972-touch.y)<.001);
  assert(Math.abs(contact.handZ+.248+.16-touch.z)<.001);
  assert.equal(contact.interaction.press,1);
  assert.equal(useAt(beat,1.3).interaction.power,0);
  assert.equal(useAt(beat,2.8).interaction.power,1);
}
visitorModel.dispose();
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
const bud=createFireBud(EMBER_SHORE.height);
const corolla=bud.group.children[1];
const folded=corolla.instanceMatrix.array.slice();
let bloomed=false;
for(let t=0;t<actor.duration;t+=.1){
  const visit=actor.sample(t);
  if(visit.interaction?.id!=="fire-bud")continue;
  assert(!visit.meetingReady);
  if(visit.interaction.phase==="blooming"){
    bud.update(visit.interaction);
    assert.notDeepEqual(corolla.instanceMatrix.array,folded);
    bud.update(null);
    assert.deepEqual(corolla.instanceMatrix.array,folded);
    bloomed=true;
    break;
  }
}
assert(bloomed);
bud.dispose();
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
for(const id of ["listen","turn","walk","rest","watch","stretch","peer-water","huddle","shake-sparks","brighten"])
  assert(states.has(id),`Ember acts out ${id}`);
const emberDirector=new ActionDirector(emberActions,()=>0);
assert.equal(emberDirector.request({behavior:"greet",mood:"sad"},0).reason,"unsupported-behavior");
assert(emberDirector.request({mood:"playful"},0).ok);
assert.equal(actor.sample(0,emberDirector).state,"stretch");
assert(actor.sample(1.2,emberDirector).stretch>.4);
assert.deepEqual(actor.sample(19.2),emberBehavior().sample(19.2));
assert.notEqual(actor.duration,emberBehavior(473078).duration);

// A shared world-facing vocabulary, distinct motion adapters and local
// capability checks. Both requests may run at the same time independently.
assert(residentMoods.includes("happy") && residentMoods.includes("sad"));
const sharedLumen=new ActionDirector(lumenIntentions,()=>0);
const sharedEmber=new ActionDirector(emberActions,()=>0);
const rainContext={site:"rain",capabilities:new Set(["lantern","free-hand","ember-nearby","lumen-nearby"]),standing:true,target:.41};
const longPause={elapsed:0,duration:6};
for(const catalog of [sharedLumen,sharedEmber]){
  assert.deepEqual(catalog.listBehaviors().map(b=>b.id),residentBehaviors.map(b=>b.id));
  assert.equal(catalog.request({behavior:"missing"},0).reason,"unknown-behavior");
  assert.equal(catalog.request({behavior:"greet",mood:"sad"},0).reason,"unsupported-behavior");
  assert.equal(catalog.request({action:"listen",behavior:"listen"},0).reason,"invalid-intent");
  assert(catalog.request({behavior:"express-joy",mood:"happy"},0).ok);
}
assert.equal(sharedLumen.select(1,longPause,rainContext).id,"quiet-joy");
assert.equal(sharedEmber.select(1,longPause,rainContext).id,"brighten");
for(const catalog of [sharedLumen,sharedEmber]){
  assert.equal(catalog.status().behavior,"express-joy");
  assert.equal(catalog.status().mood,"happy");
  catalog.select(7,longPause,rainContext);
  assert.equal(catalog.status().status,"completed");
  assert(catalog.request({behavior:"greet"},7).ok);
  const noNeighbor={...rainContext,capabilities:new Set(["lantern","free-hand"])};
  assert.equal(catalog.select(8,longPause,noNeighbor),null);
  const shot=catalog.select(9,longPause,rainContext);
  assert.equal(shot.target,.41);
  assert.equal(catalog.select(10,longPause,{...noNeighbor,target:-.5}).target,.41);
  catalog.select(15,longPause,noNeighbor);
  assert.equal(catalog.status().status,"completed");
  assert(catalog.request({behavior:"express-sadness"},16).ok);
  assert(["downcast","dim-sorrow"].includes(catalog.select(17,longPause,rainContext).id));
}
for(const id of ["brighten","dim-sorrow","greet-lumen"]){
  const clip=emberActions.get(id);
  for(const q of [0,1]){
    assert(Object.values(clip.sample(q,.4)).every(v=>Math.abs(v)<1e-6),id+" returns to neutral");
  }
  for(let i=0;i<=60;i++)assert(Object.values(clip.sample(i/60,.4)).every(Number.isFinite));
}
assert(emberActions.get("dim-sorrow").sample(.5).sorrow>.9);
assert(emberActions.get("brighten").sample(.5).sparks>.5);
const hello=new ActionDirector(emberActions,()=>0);
hello.request({behavior:"greet"},0);
assert.notEqual(actor.sample(0,hello).state,"greet-lumen");
const nearHello=new ActionDirector(emberActions,()=>0);
nearHello.request({behavior:"greet"},0);
assert.equal(actor.sample(0,nearHello,[1,1]).state,"greet-lumen");
assert(actor.sample(1.3,nearHello,null).wave>.8);
assert.equal(actor.sample(1.3,nearHello,null).feet.every(foot=>foot.y===0),true);
const emberVariants=new Set();
for(let i=0;i<12;i++){
  const sequence=emberBehavior(15531+i*827);
  for(let t=0;t<sequence.duration;t+=.2)emberVariants.add(sequence.sample(t).state);
}
for(const id of ["brighten","dim-sorrow","shake-sparks"])assert(emberVariants.has(id),id);
assert(!emberVariants.has("greet-lumen"),"Ember does not autonomously wave to an absent traveler");
const companion=emberBehavior();
let greeted=false;
for(let t=0;t<companion.duration;t+=.1){
  if(companion.sample(t,null,[1,1]).state==="greet-lumen"){
    assert.equal(companion.sample(t+.2,null,null).state,"greet-lumen","a started autonomous greeting finishes");
    greeted=true;break;
  }
}
assert(greeted,"Ember occasionally acknowledges a nearby traveler");

// An ambient meeting reserves both residents at a genuine standing pause.
// The production route must supply that pause, with both soles still on deck.
const bridgeRoute=createLumenBehavior({...routeRegion,hasHouse:true,encounters:true});
const bridgePause=bridgeRoute.route.find(beat=>beat.meetingStop);
const lumenAtBridge=bridgeRoute.sample(bridgePause.start+.42);
assert.deepEqual([lumenAtBridge.x,lumenAtBridge.z],bridgeJunction);
assert(lumenAtBridge.meetingStop);
const restingEmber=emberBehavior().sample(.8);
assert(restingEmber.meetingReady);
const pair=new Map([
  ["lumen",{mode:"live",state:lumenAtBridge}],
  ["ember",{mode:"live",state:restingEmber,director:new ActionDirector(emberActions)}]
]);
const meetings=new ResidentEncounter();
const emberAtBridge=pair.get("ember");
emberAtBridge.mode="hidden";
meetings.update(.04,pair);
assert.equal(meetings.active,null);
emberAtBridge.mode="live";
const hold=emberAtBridge.director.request({action:"stretch"},0);
meetings.update(.04,pair);
assert.equal(meetings.active,null);
emberAtBridge.director.cancel(hold.requestId);
meetings.update(.04,pair);
assert(meetings.active);
const first=meetings.active.id;
const poses=new Set();
const boardwalk=createLakesideHouse();
boardwalk.group.updateMatrixWorld(true);
const bridgeRay=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
let previousBridgePose, checkedFeet=0, supportedFeet=0;
for(let i=0;i<3000 && meetings.frame("lumen");i++){
  const frame=meetings.frame("lumen");
  const l=poseLumenEncounter(frame,.85);
  const eFrame=meetings.frame("ember");
  const e=eFrame && poseEmberEncounter(eFrame);
  assert(shoulderReach(l,true)<.673 && shoulderReach(l,false)<.673);
  for(const [index,foot] of l.feet.entries()){
    bridgeRay.ray.origin.set(foot.x,3,foot.z);
    // Short gaps between the planks are narrower than the boot sole.
    const surface=bridgeRay.intersectObject(boardwalk.group,true)
      .find(hit=>Math.abs(hit.point.y-bridgeHeight(foot.x,foot.z))<.04);
    checkedFeet++;
    if(surface){
      supportedFeet++;
      assert(foot.y>=surface.point.y-.026);
    }
    const last=previousBridgePose?.feet[index];
    if(last && Math.abs(last.y-bridgeHeight(last.x,last.z))<.0001
      && Math.abs(foot.y-bridgeHeight(foot.x,foot.z))<.0001) {
      assert(Math.hypot(last.x-foot.x,last.z-foot.z)<.003,"planted boot does not skate on the bridge");
    }
  }
  previousBridgePose=l;
  if(frame.phase==="meeting"){
    assert(eFrame?.phase==="meeting");
    const gap=Math.hypot(l.x-e.x-emberShoreOffset[0],l.z-e.z-emberShoreOffset[1]);
    assert(gap>1.35 && gap<2.4,"both actors share the shoreline without overlapping");
    assert.deepEqual([l.x,l.z],bridgeLanding);
    if(frame.beat>.83 && frame.beat<1.25)assert.equal(e.wave,0,"Ember waits for the lantern cue");
    poses.add(l.state);
    poses.add(e.state);
  }
  meetings.update(1/60,pair);
}
boardwalk.dispose();
assert.equal(meetings.frame("lumen"),null);
assert(supportedFeet / checkedFeet > .93,"the bridge supports the footprint apart from narrow plank seams");
for(const pose of ["lantern-salute","greet-lumen","share-rain"])assert(poses.has(pose),pose);
for(let i=0;i<500 && meetings.active;i++)meetings.update(.02,pair);
meetings.update(.04,pair);
assert.equal(meetings.active,null,"the same pause cannot repeatedly trigger a meeting");
meetings.update(75,pair);
assert.equal(meetings.active.id,first+1);
assert.equal(meetings.active.kind,"rain");
for(let i=0;i<600 && meetings.frame("lumen")?.phase!=="meeting";i++)meetings.update(.03,pair);
assert.equal(meetings.frame("lumen")?.phase,"meeting");
meetings.update(.70,pair);
assert.equal(poseEmberEncounter(meetings.frame("ember")).state,"greet-lumen");
emberAtBridge.mode="still";
const pausedAt=meetings.frame("ember").time;
for(let i=0;i<1000 && meetings.frame("lumen");i++)meetings.update(.03,pair);
assert.equal(meetings.frame("lumen"),null);
assert.equal(meetings.frame("ember").time,pausedAt,"a paused resident never advances");
emberAtBridge.mode="live";
for(let i=0;i<1000 && meetings.active;i++)meetings.update(.03,pair);
assert.equal(meetings.frame("ember"),null,"after resuming, Ember finishes leaving the encounter");

// Real roaming plans use all connected areas and never reset the actor clock.
const explored=new Set(),outings=new Set();
for(const seed of [1,15531,45261,9876543,47589]){
  const schedule=roamingSchedule(s=>emberBehavior(s,{roam:true}),seed,2);
  const duration=schedule.duration;outings.add(duration);
  let last=schedule.sample(0);
  for(let t=1/32;t<duration;t+=1/32){
    const state=schedule.sample(t);explored.add(emberSite(state.x));
    assert(Math.hypot(last.x-state.x,last.z-state.z)<.1,"continuous roaming");
    assert(Number.isFinite(emberGround(state.x,state.z)));
    for(let i=0;i<2;i++){
      const a=last.feet[i],b=state.feet[i];
      if(a.y===0&&b.y===0)assert(Math.hypot(a.x-b.x,a.z-b.z)<.002,"planted foot");
      assert(Number.isFinite(emberGround(b.x,b.z)));
    }
    last=state;
  }
  assert(schedule.sample(duration).time===duration);
  assert(schedule.origin===duration);
  assert.notEqual(schedule.duration,duration,"next outing is freshly planned");
  assert(Math.hypot(schedule.sample(duration).x-last.x,schedule.sample(duration).z-last.z)<.05);
}
assert(explored.size===stations.length && outings.size>1);
const variedRegion={...routeRegion,hasHouse:true,encounters:true,varyDestinations:true};
const tour=roamingSchedule(seed=>createLumenBehavior(variedRegion,seed),7269);
const boundary=tour.duration,oldRoute=tour.route;
const oldPose=tour.sample(boundary-.001);
const newPose=tour.sample(boundary);
assert.notEqual(oldRoute,tour.route);
assert.equal(tour.origin,boundary);
assert(Math.hypot(oldPose.x-newPose.x,oldPose.z-newPose.z)<.06);
liveSubjects.set("ember",resident);
sideObserver.select("ember-side",true);
sideObserver.update(0,liveSubjects);
assert.equal(sideCamera.position.x,resident.x);
assert(Math.abs(sideCamera.getWorldDirection(new THREE.Vector3()).x)<1e-9);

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
console.log("Rain geometry, projection masks, tuning, resident stance, object interactions and action layers, campfire, planar reflector and compatibility renderer passed.");
