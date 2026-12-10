import { actions, poseLayers } from "./actions/index.js?v=4";
import { angle, repose } from "./actions/feet.js?v=1";

import { shoreRoute } from "./shore-route.js?v=1";
import { foyer, house, insideHouse, porch, stairBottom, stairTop,
  treads, upstairs, upstairsAisle, upstairsSeat } from "../../home/plan.js?v=1";

import { bottom, cabin, cabinTreads, forestPorch, insideCabin, loft,
  loftTurn, readingSeat, threshold, top } from "../../journey/forest-plan.js?v=1";

const arrival = (a,b) => Math.atan2(b[0]-a[0],b[1]-a[1]);
const props = ["free-hand","lantern"];


// Destinations and footing are owned by the scene. The same actor can be
// placed anywhere that supplies these anchors and a height query.
export function createLumenBehavior(region) {
  const {home,lookout,rain,seat}=region.anchors;
  const startYaw=.18;
  const route=[];
  let at=home,yaw=startYaw,elapsed=0,level=null;
  const walkingBeat=region.hasHouse ? .63 : .55;
  const coastBeat=region.hasHouse ? .55 : .44;
  function add(id,duration=actions.get(id).duration,more={}) {
    route.push({id,duration,start:elapsed,at,yaw,level,...more});
    elapsed+=duration;
  }
  function turn(toYaw) {
    if(Math.abs(angle(yaw,toYaw))>.01)add("turn",1.15+Math.abs(angle(yaw,toYaw))*.30,{toYaw});
    yaw=toYaw;
  }
  function arrive(to) {
    const length=Math.hypot(to[0]-at[0],to[1]-at[1]);
    turn(arrival(at,to));
    const steps= Math.max(3,Math.ceil(length/.43)+1);
    add("walk",steps*walkingBeat,{to,steps});
    at=to;
  }
  function traverse(points,stepSeconds=walkingBeat) {
    const track = shoreRoute(points);
    turn(track.frame(0).yaw);
    const steps = Math.max(3, Math.ceil(track.length / .39) + 1);
    const to = points.at(-1);
    add("walk", steps * stepSeconds, {to, steps, track});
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
    arrive(bottom);
    climb(cabinTreads,Math.PI/2,top,loft);
    arrive(loftTurn);
    arrive(readingSeat);
    turn(-Math.PI/2);
    add("rest",9.7,{seatHeight:.42});
    arrive(loftTurn);
    arrive(top);
    climb([...cabinTreads].reverse(),-Math.PI/2,bottom,cabin.floor);
    arrive(threshold);
    arrive(forestPorch);
    level=null;
    traverse(path.reverse());
  }
  function visitHome() {
    traverse([at,...porch]);
    level=house.floor;
    arrive(foyer);
    arrive(stairBottom);
    climb(treads,Math.PI/2,stairTop,upstairs);
    arrive(upstairsAisle);
    arrive(upstairsSeat);
    turn(-Math.PI/2);
    add("rest",9.3,{seatHeight:.42});
    arrive(upstairsAisle);
    arrive(stairTop);
    climb([...treads].reverse(),-Math.PI/2,stairBottom,house.floor);
    arrive(foyer);
    arrive(porch.at(-1));
    level=null;
    traverse([...porch].reverse());
  }
  function explore(index) {
    const path = [at, ...region.trail];
    traverse(path);
    turn(.92);
    add("watch-water", region.chapters ? 3.2 : index === 0 ? 8.1 : 10.7);
    for (const chapter of region.chapters ?? []) {
      traverse(chapter.points,coastBeat);
      turn(chapter.turn);
      add(chapter.action);
      if(chapter.id==="forest")visitCabin();
    }
    for (const chapter of [...(region.chapters ?? [])].reverse()) {
      traverse(chapter.points.slice().reverse(),coastBeat);
    }
    traverse(path.reverse());
  }
  function visit(goal,index) {
    if(goal==="lookout"){
      arrive(lookout);turn(.49);add(index===0?"check-lantern":"survey",index===0?4.7:7.4);
    }else if(goal==="rain"){
      arrive(rain);turn(-.20);add("rain-touch");
    }else{
      arrive(seat);turn(.18);add("rest",index===0?9.1:10.4);
    }
  }
  for(const [i,journey] of [["rain","lookout","seat"],["seat","rain","lookout"]].entries()){
    add("survey",i===0?(region.chapters?3.2:4.8):6.5);
    if(region.hasHouse)visitHome();
    for (const goal of journey) {
      visit(goal, i);
      if (goal === "rain" && region.trail?.length) explore(i);
    }
    arrive(home);turn(startYaw);add("idle",i===0?4.1:6.2);
  }

  return {
    duration:elapsed,route,
    sample(time,{rain:wet=1,neighbor=null}={}) {
      const now=((time%elapsed)+elapsed)%elapsed;
      const motion=route.find(item=>now<item.start+item.duration)??route[0];
      const t=now-motion.start;
      const u=t/motion.duration;
      const local=actions.get(motion.id).channel==="locomotion"
        ? actions.get(motion.id).sample({motion,u})
        : repose(motion.at,motion.yaw);
      const action=motion.id==="rain-touch"&&wet<=.08?"survey":motion.id;
      const capabilities=new Set([...props,"footing"]);
      if(wet>.08)capabilities.add("rain");
      if(motion.at===seat || motion.seatHeight!==undefined)capabilities.add("seat");
      if(motion.id==="rest")local.seatHeight=motion.seatHeight??region.seatHeight;
      const gaze=neighbor ? Math.max(-.47,Math.min(.47,angle(local.yaw,arrival([local.x,local.z],neighbor)))):.39;
      const layers=[{id:"idle",t:time},{id:"carry",t:time},
        {id:action,t,duration:motion.duration,target:gaze}];
      if(motion.id==="walk")layers.push({id:"survey",t,duration:motion.duration,target:gaze*.66});
      const onStairs=motion.id==="stairs";
      const level=motion.level;
      const room=region.hasHouse && insideHouse(local.x,local.z) ? "home"
        : region.chapters && insideCabin(local.x,local.z) ? "cabin" : null;
      return {
        ...local,...poseLayers(layers,{time,move:local.velocity,turn:local.turn},capabilities),
        y:local.y??level??region.ground(local.x,local.z),
        time,state:action,progress:{elapsed:t,duration:motion.duration},wet,level,inside:room!==null,room,
        feet:onStairs ? local.feet
          : local.feet.map(foot=>({...foot,y:foot.y+(level??region.ground(foot.x,foot.z))}))
      };
    }
  };
}
