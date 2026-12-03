import { clamp, TAU } from "../math.js?v=4";

export const EMBER_SHORE = { height: .24, width: 2.58, depth: 1.27 };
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

function idle(position,yaw,type,time,u) {
  const [x,z] = position;
  const rest = type === "rest" ? smooth(clamp(Math.min(u * 4,(1-u)*5),0,1)) : 0;
  const gesture = type === "listen" ? Math.sin(Math.PI * u) ** 4 : 0;
  return {
    x,z,yaw,rest,gesture,move:0,bob:0,arms:0,
    state:type,time,
    feet:[stance(x,z,yaw,-1),stance(x,z,yaw,1)]
  };
}

function walk(segment,time,u) {
  const { position, target, yaw, steps } = segment;
  const travel = u * steps;
  const index = Math.min(steps-1,Math.floor(travel));
  const t = travel - index;
  const stride = n => clamp((n+1)/(steps-1),0,1);
  const anchor = (n,side) => {
    const progress = stride(n);
    return stance(lerp(position[0],target[0],progress),lerp(position[1],target[1],progress),yaw,side);
  };
  const feet = [-1,1].map((side,i) => i === index % 2
    ? stepBetween(anchor(index-2,side),anchor(index,side),t,.155)
    : anchor(index-1,side));
  const from = (stride(index-2) + stride(index-1)) * .5;
  const to = (stride(index) + stride(index-1)) * .5;
  const pace = index === 0 ? t*t : index === steps-1 ? 1-(1-t)**2 : t;
  const advance = lerp(from,to,pace);
  const x = lerp(position[0],target[0],advance), z = lerp(position[1],target[1],advance);
  const move = smooth(clamp(Math.min(u * 7,(1-u)*8),0,1));
  return {
    x,z,yaw,feet,move,state:"walk",time,rest:0,gesture:0,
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

// Waypoints all fit inside the exposed rock. Turns happen in place with two
// short steps; longer pauses give the flame time to settle before moving on.
export function emberBehavior() {
  const home = [-.52,.30], far = [1.44,-.35], edge = [-1.49,-.51];
  const front = -.33, towardFar = heading(home,far), across = heading(far,edge), returnHome = heading(edge,home);
  const segments = [
    {state:"listen", duration:2.4, position:home, yaw:front},
    {state:"turn", duration:1.38, position:home, yaw:front, next:towardFar},
    {state:"walk", duration:3.15, position:home, target:far, yaw:towardFar, steps:6},
    {state:"turn", duration:1.55, position:far, yaw:towardFar, next:.34},
    {state:"rest", duration:7.4, position:far, yaw:.34},
    {state:"turn", duration:1.43, position:far, yaw:.34, next:across},
    {state:"walk", duration:4.26, position:far, target:edge, yaw:across, steps:8},
    {state:"turn", duration:1.42, position:edge, yaw:across, next:returnHome},
    {state:"watch", duration:3.3, position:edge, yaw:returnHome},
    {state:"walk", duration:2.44, position:edge, target:home, yaw:returnHome, steps:5},
    {state:"turn", duration:1.24, position:home, yaw:returnHome, next:front}
  ];
  const duration = segments.reduce((sum,item)=>sum+item.duration,0);
  return {
    duration,
    sample(time) {
      let cursor = ((time % duration) + duration) % duration;
      for (const segment of segments) {
        if (cursor < segment.duration) {
          const u = cursor / segment.duration;
          if (segment.state === "walk") return walk(segment,time,u);
          if (segment.state === "turn") return pivot(segment,time,u);
          return idle(segment.position,segment.yaw,segment.state,time,u);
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
