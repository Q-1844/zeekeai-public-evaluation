import { actions, poseLayers } from "./actions/index.js?v=3";
import { angle, repose } from "./actions/feet.js?v=1";

import { shoreRoute } from "./shore-route.js?v=1";

const arrival = (a,b) => Math.atan2(b[0]-a[0],b[1]-a[1]);
const props = ["free-hand","lantern"];


// Destinations and footing are owned by the scene. The same actor can be
// placed anywhere that supplies these anchors and a height query.
export function createLumenBehavior(region) {
  const {home,lookout,rain,seat}=region.anchors;
  const startYaw=.18;
  const route=[];
  let at=home,yaw=startYaw,elapsed=0;
  function add(id,duration=actions.get(id).duration,more={}) {
    route.push({id,duration,start:elapsed,at,yaw,...more});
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
    add("walk",steps*.55,{to,steps});
    at=to;
  }
  function explore(index) {
    function traverse(points, stepSeconds=.55) {
      const track = shoreRoute(points);
      const to = points.at(-1);
      turn(track.frame(0).yaw);
      const steps = Math.max(3, Math.ceil(track.length / .39) + 1);
      add("walk", steps * stepSeconds, {to, steps, track});
      at = to;
      yaw = track.frame(1).yaw;
    }
    const path = [at, ...region.trail];
    traverse(path);
    turn(.92);
    add("watch-water", region.chapters ? 3.2 : index === 0 ? 8.1 : 10.7);
    for (const chapter of region.chapters ?? []) {
      traverse(chapter.points,.44);
      turn(chapter.turn);
      add(chapter.action);
    }
    for (const chapter of [...(region.chapters ?? [])].reverse()) {
      traverse(chapter.points.slice().reverse(),.44);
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
      const local=motion.id==="walk"||motion.id==="turn"
        ? actions.get(motion.id).sample({motion,u})
        : repose(motion.at,motion.yaw);
      const action=motion.id==="rain-touch"&&wet<=.08?"survey":motion.id;
      const capabilities=new Set([...props,"footing"]);
      if(wet>.08)capabilities.add("rain");
      if(motion.at===seat)capabilities.add("seat");
      if(motion.id==="rest")local.seatHeight=region.seatHeight;
      const gaze=neighbor ? Math.max(-.47,Math.min(.47,angle(local.yaw,arrival([local.x,local.z],neighbor)))):.39;
      const layers=[{id:"idle",t:time},{id:"carry",t:time},
        {id:action,t,duration:motion.duration,target:gaze}];
      if(motion.id==="walk")layers.push({id:"survey",t,duration:motion.duration,target:gaze*.66});
      return {
        ...local,...poseLayers(layers,{time,move:local.velocity,turn:local.turn},capabilities),
        y:region.ground(local.x,local.z),time,state:action,progress:{elapsed:t,duration:motion.duration},wet,
        feet:local.feet.map(foot=>({...foot,y:foot.y+region.ground(foot.x,foot.z)}))
      };
    }
  };
}
