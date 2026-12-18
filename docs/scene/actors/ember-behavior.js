import { clamp, seeded, TAU } from "../math.js?v=4";

import { shoreRoute } from "./lumen/shore-route.js?v=1";
import { emberExcursion, emberSite, shelfHome } from "./ember-trails.js?v=1";
import { warmBud } from "../objects/interactions.js?v=1";
import { emberActions } from "./ember-actions.js?v=2";
import { shelfHeight } from "./encounter-layout.js?v=1";
import { encounterPulse as pulse } from "./resident-encounter.js?v=1";

export const EMBER_SHORE = { height: shelfHeight, width: 2.58, depth: 1.27 };
const FOOT_SPACING = .20;
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a,b,t) => a + (b-a) * t;
const heading = (a,b) => Math.atan2(b[0] - a[0],b[1] - a[1]);

export function turnAngle(from,to) {
  return Math.atan2(Math.sin(to - from),Math.cos(to - from));
}

function stance(x,z,yaw,side,forward=0) {
  return {
    yaw, x: x + side * FOOT_SPACING * Math.cos(yaw) + forward * Math.sin(yaw),
    y: 0,
    z: z - side * FOOT_SPACING * Math.sin(yaw) + forward * Math.cos(yaw)
  };
}

function stepBetween(a,b,t,lift) {
  const glide = smooth(t);
  return { yaw:a.yaw+turnAngle(a.yaw,b.yaw)*glide, x: lerp(a.x,b.x,glide), z: lerp(a.z,b.z,glide), y: Math.sin(Math.PI*t) ** 2 * lift };
}

function idle(position,yaw,type,time,u,target) {
  const [x,z] = position;
  const rest = type === "rest" ? smooth(clamp(Math.min(u * 4,(1-u)*5),0,1)) : 0;
  const gesture = emberActions.get(type)?.sample(u,target);
  return {
    x,z,yaw,rest,gesture:0,move:0,bob:0,arms:0,...gesture,
    state:type,time,
    feet:[stance(x,z,yaw,-1),stance(x,z,yaw,1)]
  };
}

function walk(segment,time,u) {
  const { position, target, yaw, steps, track } = segment;
  const travel = u * steps;
  const index = Math.min(steps-1,Math.floor(travel));
  const t = travel - index;
  const stride = n => clamp((n+1)/(steps-1),0,1);
  const anchor = (n,side) => {
    const progress = stride(n);
    if(track){
      const {point, yaw:heading}=track.frame(progress);
      return stance(...point,heading,side);
    }
    return stance(lerp(position[0],target[0],progress),lerp(position[1],target[1],progress),yaw,side);
  };
  const feet = [-1,1].map((side,i) => i === index % 2
    ? stepBetween(anchor(index-2,side),anchor(index,side),t,.155)
    : anchor(index-1,side));
  const from = (stride(index-2) + stride(index-1)) * .5;
  const to = (stride(index) + stride(index-1)) * .5;
  const pace = index === 0 ? t*t : index === steps-1 ? 1-(1-t)**2 : t;
  const advance = lerp(from,to,pace);
  const frame=track?.frame(advance);
  const [x,z]=frame?.point ?? [lerp(position[0],target[0],advance),lerp(position[1],target[1],advance)];
  const move = smooth(clamp(Math.min(u * 7,(1-u)*8),0,1));
  return {
    x,z,yaw:frame?.yaw??yaw,feet,move,state:"walk",time,rest:0,gesture:0,
    bob: -(Math.sin(Math.PI*t)**2) * .044 * move,
    arms: Math.cos(travel * Math.PI) * .49 * move
  };
}

function pivot(segment,time,u) {
  const { position, yaw, next } = segment;
  const [x,z] = position;
  const rotation = turnAngle(yaw,next);
  const feet = [-1,1].map((side,index) => {
    const first = clamp(u*4-index,0,1);
    if (first < 1) return stepBetween(stance(x,z,yaw,side),stance(x,z,yaw+rotation*.5,side),first,.092);
    return stepBetween(stance(x,z,yaw+rotation*.5,side),stance(x,z,yaw+rotation,side),
      clamp(u*4-2-index,0,1),.087);
  });
  return {
    x,z,feet,state:"turn",time,rest:0,gesture:0,move:.21 * Math.sin(Math.PI*u),
    yaw:yaw+rotation*smooth(u),bob:-.027 * Math.sin(Math.PI*u),arms:0
  };
}

// Shelf activities and longer shore excursions use the same planted-foot
// gait. Turns take two short steps; pauses let the flame settle.
export function emberBehavior(seed=15531,{roam=false}={}) {
  const random=seeded(seed);
  const home=shelfHome,far=[1.44,-.35],edge=[-1.49,-.51],front=-.33;
  let position=home,yaw=front;
  const segments=[];
  const add=(state,duration,values={})=>segments.push({state,duration,position,yaw,...values});
  function face(next) {
    const angle=Math.abs(turnAngle(yaw,next));
    if(angle>.01)add("turn",1.18+angle*.19,{next});
    yaw=next;
  }
  function go(target) {
    face(heading(position,target));
    const steps=Math.ceil(Math.hypot(target[0]-position[0],target[1]-position[1])/.43)+1;
    add("walk",steps*(.49+random()*.12),{target,steps});
    position=target;
  }
  function follow(points,surface){
    // Avoid rounding the bridge and dock corners into the water.
    if(surface==="bridge"){
      for(const to of points.slice(1))go(to);
      return;
    }
    const track=shoreRoute(points);
    face(track.frame(0).yaw);
    const steps=Math.max(3,Math.ceil(track.length/.37)+1);
    const target=points.at(-1);
    add("walk",steps*(.49+random()*.08),{target,steps,track});
    position=target;yaw=track.frame(1).yaw;
  }
  function excursion(){
    const end=[1,2,3,4,4][Math.floor(random()*5)];
    const route=emberExcursion(end);
    for(const leg of route){
      follow(leg.points,leg.surface);
      if(!leg.stop)continue;
      face(leg.stop==="camp"?2.65:.24);
      const choices=leg.stop==="rain"?["listen","watch","shake-sparks"]
        :leg.stop==="camp"?["brighten","huddle","rest"]
        :leg.stop==="wind"?["stretch","huddle","listen"]
        :["peer-water","watch","rest"];
      const gesture=choices[Math.floor(random()*choices.length)];
      add(gesture,(emberActions.get(gesture)?.duration??7.3)+random()*2.8);
    }
    for(const leg of route.slice().reverse())follow(leg.points.slice().reverse(),leg.surface);
    face(front);
  }
  if(roam){
    add("listen",1.7+random()*1.8);
    excursion();
    go(far);face(.34);
    add("rest",6.8+random()*4,{bud:true});
    go(home);face(front);add("stretch",3.9);
    add("listen",5+random()*6);
  }else{
    const first=random()<.5?[far,edge]:[edge,far];
    const homeGestures = random()<.5 ? ["shake-sparks","stretch","listen"] : ["listen","shake-sparks","stretch"];
    const edgeGestures = random()<.5 ? ["peer-water","watch"] : ["watch","peer-water"];
    let edgeVisits=0;
    for(const [index,tour] of [first,[...first].reverse(),[random()<.5?edge:far]].entries()){
      const gesture=homeGestures[index];
      add(gesture,emberActions.get(gesture).duration*(.92+random()*.23));
      if(index===1)add("brighten",emberActions.get("brighten").duration*(1+random()*.13));
      if(index===2)add("greet-lumen",4.1+random()*.5);
      for(const target of tour){
        go(target);
        face(target===far?.34:-.48);
        if(target===far) {
          add("rest",6.1+random()*4.9,{bud:index!==1});
          if(index===0 || random()<.35)add("huddle",4.3+random()*.8);
          if(index===1 && random()<.6)add("dim-sorrow",5.1+random()*.7);
        }else add(edgeGestures[edgeVisits++%edgeGestures.length],4.4+random()*1.8);
      }
      go(home);
      face(front);
    }
  }
  const duration = segments.reduce((sum,item)=>sum+item.duration,0);
  // A greeting needs a visible neighbor in world space. Pose targets are
  // local to this shelf; no scene or renderer objects enter the behavior.
  const capabilities=new Set();
  let greetingKey, greetingTarget, greetingTime;
  return {
    duration, route:segments,
    sample(time,director,neighbor=null,origin=0) {
      const remainder = (time-origin) % duration;
      let cursor = remainder<0 ? remainder+duration : remainder;
      for (const segment of segments) {
        if (cursor < segment.duration) {
          const u = cursor / segment.duration;
          const standing = segment.state !== "walk" && segment.state !== "turn" && segment.state !== "rest";
          capabilities.clear();
          const close = neighbor && Math.hypot(neighbor[0]-segment.position[0],neighbor[1]-segment.position[1])<3.4;
          if(close)capabilities.add("lumen-nearby");
          const target=close ? clamp(turnAngle(segment.yaw,heading(segment.position,neighbor)),-.55,.55) : 0;
          const site=roam?emberSite(segment.position[0]):"rain";
          const override = director?.select(time,{elapsed:cursor,duration:segment.duration},{site,capabilities,standing,target});
          if (segment.state === "walk") return walk(segment,time,u);
          if (segment.state === "turn") return pivot(segment,time,u);
          if (override) {
            const state = override.elapsed < override.duration ? override.id : "idle";
            return idle(segment.position,segment.yaw,state,time,override.elapsed / override.duration,override.target??target);
          }
          if(segment.state==="greet-lumen"){
            const key=time-cursor;
            if(greetingKey===undefined || Math.abs(key-greetingKey)>.001 || time<greetingTime){
              greetingKey=key;
              greetingTarget=close ? target : null;
            }
            greetingTime=time;
            return idle(segment.position,segment.yaw,greetingTarget===null?"listen":segment.state,time,u,greetingTarget??0);
          }
          const pose=idle(segment.position,segment.yaw,segment.state,time,u);
          if(segment.bud)pose.interaction=warmBud(u,pose);
          pose.meetingReady=!segment.bud && (!roam || Math.abs(pose.x)<1.65 && Math.abs(pose.z)<.7);
          return pose;
        }
        cursor -= segment.duration;
      }
      return idle(home,front,"listen",time,0);
    }
  };
}

export function blink(time) {
  const phase = (time + .75) % 4.43;
  return .19 + .81 * smooth(clamp(Math.abs(phase - 2.63) / .092,0,1));
}

export function breath(time) {
  return Math.sin(time * TAU / 3.6);
}

export function poseEmberEncounter(frame) {
  const { base, motion, end, facing, time, beat, weight, kind } = frame;
  if (motion) {
    const { step, u } = motion;
    if (step.id === "settle") {
      const next = idle(step.from, step.yaw, "idle", time, 0);
      const fade = step.reverse ? smooth(u) : 1 - smooth(u);
      for (const key of ["rest","gesture","stretch","headDip","headTilt","headSweep","huddle","inquisitive","sparks","sorrow","wave","bob"])
        next[key] = (base[key] ?? 0) * fade;
      return next;
    }
    if (step.id === "turn") return pivot({ position: step.from, yaw: step.yaw, next: step.toYaw }, time, u);
    return walk({ position: step.from, target: step.to, yaw: step.yaw, steps: step.steps }, time, u);
  }
  const lantern = kind === "lantern";
  const start = lantern ? 1.30 : .12;
  const greeting = weight * pulse(beat, start, start + 3.48, .62, .96);
  const nod = weight * pulse(beat, start + .52, start + 1.72, .32, .54);
  const shared = weight * pulse(beat, 4.33, 8.54, .96, 1.12);
  return {
    ...idle(end, facing, greeting > .01 ? "greet-lumen" : shared > .01 ? "share-rain" : "idle", time, 0),
    headSweep: -.24 * greeting + .48 * shared,
    headDip: .19 * nod - .21 * shared,
    headTilt: .12 * greeting + .09 * shared,
    wave: greeting * (lantern ? .75 : .94),
    sparks: .54 * weight * pulse(beat, start + .46, start + 2.5, .44, .86)
  };
}
