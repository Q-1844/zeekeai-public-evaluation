import { actions, poseLayers } from "./actions/index.js?v=8";
import { angle, repose } from "./actions/feet.js?v=1";
import { programs, shoreStops, useObject } from "../../objects/interactions.js?v=1";
import { seeded } from "../../math.js?v=4";
import { bridgeJunction, bridgeLanding, headingTo } from "../encounter-layout.js?v=1";

import { shoreRoute } from "./shore-route.js?v=1";
import { foyer, house, insideHouse, porch, stairBottom, stairTop,
  treads, upstairs, upstairsAisle, upstairsSeat } from "../../home/plan.js?v=2";

import { bottom, cabin, cabinTreads, forestPorch, insideCabin, loft,
  loftTurn, readingSeat, threshold, top } from "../../journey/forest-plan.js?v=1";

const arrival = (a,b) => Math.atan2(b[0]-a[0],b[1]-a[1]);
const props = ["free-hand","lantern"];
const coastalGestures = {
  camp: ["shelter-lantern", "warm-glove", "raise-lantern"],
  dusk: ["listen", "study-sky", "slow-breath", "quiet-joy"],
  wind: ["brace-wind", "study-sky"],
  forest: ["listen", "raise-lantern"]
};


// Destinations and footing are owned by the scene. The same actor can be
// placed anywhere that supplies these anchors and a height query.
export function createLumenBehavior(region, seed=7269) {
  const {home,lookout,rain,seat}=region.anchors;
  const startYaw=.18;
  const route=[];
  const random=seeded(seed);
  const lastAt=new Map();
  let at=home,yaw=startYaw,elapsed=0,level=null;
  const walkingBeat=region.hasHouse ? .63 : .55;
  const coastBeat=region.hasHouse ? .55 : .44;
  const pace=()=>.96+random()*.12;
  const pick=options=>options[Math.floor(random()*options.length)];
  function add(id,duration=actions.get(id).duration,more={}) {
    route.push({id,duration,start:elapsed,at,yaw,level,...more});
    elapsed+=duration;
  }
  function pause(place,options,site) {
    const fresh=options.filter(id=>id!==lastAt.get(place));
    const id=pick(fresh.length?fresh:options);
    lastAt.set(place,id);
    add(id,actions.get(id).duration*(.91+random()*.25),{site});
  }
  function turn(toYaw) {
    if(Math.abs(angle(yaw,toYaw))>.01)add("turn",1.15+Math.abs(angle(yaw,toYaw))*.30,{toYaw});
    yaw=toYaw;
  }
  function arrive(to) {
    const length=Math.hypot(to[0]-at[0],to[1]-at[1]);
    turn(arrival(at,to));
    const steps= Math.max(3,Math.ceil(length/.43)+1);
    add("walk",steps*walkingBeat*pace(),{to,steps});
    at=to;
  }
  function traverse(points,stepSeconds=walkingBeat) {
    const track = shoreRoute(points);
    turn(track.frame(0).yaw);
    const steps = Math.max(3, Math.ceil(track.length / .39) + 1);
    const to = points.at(-1);
    add("walk",steps*stepSeconds*pace(),{to,steps,track});
    at = to;
    yaw = track.frame(1).yaw;
  }
  function climb(points,heading,to,newLevel) {
    turn(heading);
    add("stairs",points.length*.63,{points});
    at=to;
    level=newLevel;
  }
  function visitCabin() {
    const trailStop=at;
    const path=[trailStop, [cabin.doorX+1.3,cabin.front+1.71], forestPorch];
    traverse(path);
    level=cabin.floor;
    arrive(threshold);
    pause("cabin-entry",["check-lantern","listen","slow-breath"]);
    arrive(bottom);
    climb(cabinTreads,Math.PI/2,top,loft);
    arrive(loftTurn);
    arrive(readingSeat);
    turn(-Math.PI/2);
    add("rest",8.8+random()*2.9,{seatHeight:.42});
    pause("cabin-loft",["warm-glove","slow-breath","downcast"]);
    arrive(loftTurn);
    arrive(top);
    climb([...cabinTreads].reverse(),-Math.PI/2,bottom,cabin.floor);
    arrive(threshold);
    arrive(forestPorch);
    level=null;
    traverse(path.reverse());
  }
  function pauseAtBridge() {
    turn(headingTo(bridgeJunction, bridgeLanding));
    add("idle", 10.4, { meetingStop: true });
  }
  let visits=0, reel=region.hasHouse ? Math.floor(random()*programs.length) : 0;
  function visitHome() {
    if (region.encounters) {
      traverse([at, ...porch.slice(0, 3), bridgeJunction]);
      pauseAtBridge();
      traverse([bridgeJunction, ...porch.slice(3)]);
    } else traverse([at,...porch]);
    level=house.floor;
    arrive(foyer);
    pause("home-entry",["check-lantern","listen","slow-breath"]);
    arrive(stairBottom);
    climb(treads,Math.PI/2,stairTop,upstairs);
    arrive(upstairsAisle);
    arrive(upstairsSeat);
    turn(-Math.PI/2);
    // Use the first quiet evening, sometimes just rest on the return trip.
    if(visits++===0 || random()<.58) {
      add("rest",23+random()*4,{seatHeight:.42,item:"cinema",reel:reel++});
    } else add("rest",8.4+random()*3.3,{seatHeight:.42});
    pause("home-window",["slow-breath","warm-glove","downcast"]);
    arrive(upstairsAisle);
    arrive(stairTop);
    climb([...treads].reverse(),-Math.PI/2,stairBottom,house.floor);
    arrive(foyer);
    arrive(porch.at(-1));
    level=null;
    if (region.encounters) {
      traverse([...porch.slice(3).reverse(), bridgeJunction]);
      pauseAtBridge();
      traverse([bridgeJunction, ...porch.slice(0, 3).reverse()]);
    } else traverse([...porch].reverse());
  }
  function pauseAtChapter(chapter,outbound=false) {
    const stop=shoreStops[chapter.id];
    if(stop && outbound && (!lastAt.has(chapter.id) || random()<.54)){
      turn(stop.yaw);
      add("idle",stop.duration,{item:stop.id,site:chapter.id});
    }
    turn(chapter.turn);
    pause(chapter.id,[chapter.action,...(coastalGestures[chapter.id]??[])],chapter.id);
  }
  function explore() {
    const path = [at, ...region.trail];
    traverse(path);
    turn(.92);
    pause("rain-gauge",["watch-water","listen"]);
    const chapters=region.chapters??[];
    const count=region.varyDestinations && chapters.length
      ? 1+Math.floor(random()*chapters.length) : chapters.length;
    const chosen=chapters.slice(0,count);
    for (const chapter of chosen) {
      traverse(chapter.points,coastBeat*(chapter.id==="wind"?1.07:1));
      pauseAtChapter(chapter,true);
      if(chapter.id==="forest")visitCabin();
    }
    const returnStop=pick([null,"dusk","wind"]);
    for (const chapter of chosen.slice().reverse()) {
      if(chapter.id===returnStop)pauseAtChapter(chapter);
      traverse(chapter.points.slice().reverse(),coastBeat);
    }
    traverse(path.reverse());
  }
  function visit(goal) {
    if(goal==="lookout"){
      arrive(lookout);turn(.49);pause("lookout",["check-lantern","survey","listen","greet-ember"]);
    }else if(goal==="rain"){
      arrive(rain);turn(-.20);pause("rain",["rain-touch","shake-rain","quiet-joy"]);
    }else{
      arrive(seat);turn(.18);add("rest",8.6+random()*3.6);
    }
  }
  const startWith=pick(["lookout","seat"]);
  const endWith=startWith==="seat"?"lookout":"seat";
  for(const [i,journey] of [["rain",startWith,endWith],[endWith,"rain",startWith]].entries()){
    if(i===0)add("survey",3.2+random()*1.4);
    else pause("home",["survey","listen","slow-breath","quiet-joy","downcast"]);
    const homeFirst=!region.varyDestinations || i===0 && random()<.54;
    if(region.hasHouse && homeFirst)visitHome();
    for (const goal of journey) {
      visit(goal);
      if (goal === "rain" && region.trail?.length) explore();
    }
    arrive(home);
    if(region.hasHouse && !homeFirst && (i===1 || random()<.65)){visitHome();arrive(home);}
    turn(startYaw);add("idle",3.7+random()*3.8);
  }

  let greetingKey, greetingTarget, greetingTime;
  return {
    duration:elapsed,route,
    sample(time,{rain:rainStrength=1,neighbor=null,director=null}={},origin=0,cycle=Math.floor(time/elapsed)) {
      const remainder=(time-origin)%elapsed;
      const now=remainder<0?remainder+elapsed:remainder;
      const motion=route.find(item=>now<item.start+item.duration)??route[0];
      const t=now-motion.start;
      const clip=actions.get(motion.id);
      const walking=clip.channel==="locomotion";
      const local=walking ? clip.sample({motion,u:t/motion.duration}) : repose(motion.at,motion.yaw);
      const room=region.hasHouse && insideHouse(local.x,local.z) ? "home"
        : region.chapters && insideCabin(local.x,local.z) ? "cabin" : null;
      const site=room??motion.site??region.stationAt?.(local.x).id??"rain";
      const wet=room?0:rainStrength*(region.rainAt?.(local.x)??1);
      const capabilities=new Set([...props,"footing"]);
      if(wet>.08)capabilities.add("rain");
      if(motion.at===seat || motion.seatHeight!==undefined)capabilities.add("seat");
      if(motion.id==="rest")local.seatHeight=motion.seatHeight??region.seatHeight;
      const closeNeighbor=!room && neighbor && Math.hypot(neighbor[0]-local.x,neighbor[1]-local.z)<3.4;
      if(closeNeighbor)capabilities.add("ember-nearby");
      const gaze=closeNeighbor ? Math.max(-.55,Math.min(.55,angle(local.yaw,arrival([local.x,local.z],neighbor)))):.39;
      const progress={elapsed:t,duration:motion.duration};
      const sensed=[...capabilities];
      const override=director?.select(time,progress,{site,capabilities,target:gaze,standing:!walking&&!motion.item&&motion.id!=="rest"});
      let action=motion.id;
      const layers=[{id:"idle",t:time},{id:"carry",t:time}];
      if(override) {
        action=override.elapsed<override.duration ? override.id : "idle";
        // A started gesture returns to neutral even when rain or visibility
        // changes during playback. Context is checked at the pause boundary.
        for(const key of actions.get(override.id).requires??[])capabilities.add(key);
        if(action!=="idle")layers.push({id:action,t:override.elapsed,duration:override.duration,target:override.target??gaze});
      }else if(!motion.item){
        let target=gaze;
        if(motion.id==="greet-ember"){
          const key=time-t;
          if(greetingKey===undefined || Math.abs(key-greetingKey)>.001 || time<greetingTime){
            greetingKey=key;
            greetingTarget=closeNeighbor?gaze:null;
          }
          greetingTime=time;
          if(greetingTarget!==null){
            capabilities.add("ember-nearby");
            target=greetingTarget;
          }else action="survey";
        }
        if(clip.requires?.some(key=>!capabilities.has(key)))action="survey";
        if(action!=="idle")layers.push({id:action,t,duration:motion.duration,target});
      }
      if(motion.id==="walk")layers.push({id:"survey",t,duration:motion.duration,target:gaze*.66});
      const onStairs=motion.id==="stairs";
      const level=motion.level;
      const pose=poseLayers(layers,{time,move:local.velocity,turn:local.turn},capabilities);
      const interaction=motion.item ? useObject(motion,t,cycle,pose) : null;
      return {
        ...local,...pose,interaction,
        y:local.y??level??region.ground(local.x,local.z),
        time,state:action,progress,meetingStop:motion.meetingStop===true,capabilities:sensed,wet,level,inside:room!==null,room,site,
        feet:onStairs ? local.feet
          : local.feet.map(foot=>({...foot,y:foot.y+(level??region.ground(foot.x,foot.z))}))
      };
    }
  };
}
