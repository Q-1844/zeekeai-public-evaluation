import { actions, poseLayers } from "./actions/index.js?v=5";
import { angle, repose } from "./actions/feet.js?v=1";
import { seeded } from "../../math.js?v=4";

import { shoreRoute } from "./shore-route.js?v=1";
import { foyer, house, insideHouse, porch, stairBottom, stairTop,
  treads, upstairs, upstairsAisle, upstairsSeat } from "../../home/plan.js?v=1";

import { bottom, cabin, cabinTreads, forestPorch, insideCabin, loft,
  loftTurn, readingSeat, threshold, top } from "../../journey/forest-plan.js?v=1";

const arrival = (a,b) => Math.atan2(b[0]-a[0],b[1]-a[1]);
const props = ["free-hand","lantern"];
const coastalGestures = {camp:"shelter-lantern",dusk:"listen",wind:"brace-wind",forest:"listen"};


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
  function pause(place,options) {
    const fresh=options.filter(id=>id!==lastAt.get(place));
    const id=pick(fresh.length?fresh:options);
    lastAt.set(place,id);
    add(id,actions.get(id).duration*(.91+random()*.25));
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
    arrive(bottom);
    climb(cabinTreads,Math.PI/2,top,loft);
    arrive(loftTurn);
    arrive(readingSeat);
    turn(-Math.PI/2);
    add("rest",8.8+random()*2.9,{seatHeight:.42});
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
    add("rest",8.4+random()*3.3,{seatHeight:.42});
    arrive(upstairsAisle);
    arrive(stairTop);
    climb([...treads].reverse(),-Math.PI/2,stairBottom,house.floor);
    arrive(foyer);
    arrive(porch.at(-1));
    level=null;
    traverse([...porch].reverse());
  }
  function pauseAtChapter(chapter) {
    turn(chapter.turn);
    const variation=coastalGestures[chapter.id];
    pause(chapter.id,variation?[chapter.action,variation]:[chapter.action]);
  }
  function explore() {
    const path = [at, ...region.trail];
    traverse(path);
    turn(.92);
    pause("rain-gauge",["watch-water","listen"]);
    for (const chapter of region.chapters ?? []) {
      traverse(chapter.points,coastBeat*(chapter.id==="wind"?1.07:1));
      pauseAtChapter(chapter);
      if(chapter.id==="forest")visitCabin();
    }
    const returnStop=pick([null,"dusk","wind"]);
    for (const chapter of [...(region.chapters ?? [])].reverse()) {
      if(chapter.id===returnStop)pauseAtChapter(chapter);
      traverse(chapter.points.slice().reverse(),coastBeat);
    }
    traverse(path.reverse());
  }
  function visit(goal) {
    if(goal==="lookout"){
      arrive(lookout);turn(.49);pause("lookout",["check-lantern","survey","listen"]);
    }else if(goal==="rain"){
      arrive(rain);turn(-.20);add("rain-touch",5.4+random()*1.2);
    }else{
      arrive(seat);turn(.18);add("rest",8.6+random()*3.6);
    }
  }
  const startWith=pick(["lookout","seat"]);
  const endWith=startWith==="seat"?"lookout":"seat";
  for(const [i,journey] of [["rain",startWith,endWith],[endWith,"rain",startWith]].entries()){
    if(i===0)add("survey",3.2+random()*1.4);
    else pause("home",["survey","listen"]);
    if(region.hasHouse)visitHome();
    for (const goal of journey) {
      visit(goal);
      if (goal === "rain" && region.trail?.length) explore();
    }
    arrive(home);turn(startYaw);add("idle",3.7+random()*3.8);
  }

  return {
    duration:elapsed,route,
    sample(time,{rain:rainStrength=1,neighbor=null}={}) {
      const remainder=time%elapsed;
      const now=remainder<0?remainder+elapsed:remainder;
      const motion=route.find(item=>now<item.start+item.duration)??route[0];
      const t=now-motion.start;
      const u=t/motion.duration;
      const local=actions.get(motion.id).channel==="locomotion"
        ? actions.get(motion.id).sample({motion,u})
        : repose(motion.at,motion.yaw);
      const room=region.hasHouse && insideHouse(local.x,local.z) ? "home"
        : region.chapters && insideCabin(local.x,local.z) ? "cabin" : null;
      const wet=room?0:rainStrength*(region.rainAt?.(local.x)??1);
      const action=motion.id==="rain-touch"&&wet<=.08?"survey":motion.id;
      const capabilities=new Set([...props,"footing"]);
      if(wet>.08)capabilities.add("rain");
      if(motion.at===seat || motion.seatHeight!==undefined)capabilities.add("seat");
      if(motion.id==="rest")local.seatHeight=motion.seatHeight??region.seatHeight;
      const closeNeighbor=neighbor && Math.hypot(neighbor[0]-local.x,neighbor[1]-local.z)<14;
      const gaze=closeNeighbor ? Math.max(-.47,Math.min(.47,angle(local.yaw,arrival([local.x,local.z],neighbor)))):.39;
      const layers=[{id:"idle",t:time},{id:"carry",t:time},
        {id:action,t,duration:motion.duration,target:gaze}];
      if(motion.id==="walk")layers.push({id:"survey",t,duration:motion.duration,target:gaze*.66});
      const onStairs=motion.id==="stairs";
      const level=motion.level;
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
