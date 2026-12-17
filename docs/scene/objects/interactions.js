// Interaction times belong to the resident. A scene streamed in halfway
// through a visit can draw its exact current state without replaying events.
import { ease, mix, unit } from "../actors/lumen/actions/feet.js?v=1";

export const shoreStops = {
  dusk: { id:"pier-lamp", yaw:-.16, duration:7.6 },
  wind: { id:"chimes", yaw:-.12, duration:6.8 }
};
export const programs = ["beacon","ascent"];
export const seatSwitch = { x:-.302, z:-.58, top:.79 };
export const touch = { x:-.515, y:1.36, z:.72 };
const windowAt=(t,a,b,c,d)=>ease((t-a)/(b-a))*ease((d-t)/(d-c));

function cinema(t,duration,program,pose) {
  const on=3.18, off=duration-3.05;
  const sit=windowAt(t,0,1.65,duration-1.6,duration);
  const look=windowAt(t,1.46,2.16,duration-2.1,duration-1.5);
  // Lift above the armrest, press the key, then clear the rail on return.
  const dt=t-(t<duration/2?on:off);
  const reach=windowAt(dt,-1.05,-.31,.28,1.1);
  const tap=windowAt(dt,-.32,0,.13,.39);
  const press=windowAt(dt,-.075,0,.13,.21);
  const power=windowAt(t,on,on+.62,off,off+.44);
  pose.sit=sit;
  pose.lanY=.18*sit;
  pose.lean=mix(.097*sit,-.046,reach);
  pose.breath*=1-reach;
  pose.handX=mix(.122*sit,seatSwitch.z+.487,reach);
  pose.handY=mix(.13*sit,seatSwitch.top+.41+.16-.972+.115*(1-tap)-.024*press,reach);
  pose.handZ=mix(.16*sit,.076-seatSwitch.x-.248,reach);
  pose.open=.78*reach;
  pose.wristX=1.53*pose.open;
  pose.wristZ=.37*reach;
  pose.headY=mix(pose.headY,-.70+.082*Math.sin(t*.33),look)+.24*reach;
  pose.headX+=.17*sit-.32*look+.47*reach+.037*Math.cos(t*1.2)*power;
  pose.headZ=-.064*power;
  return {id:"cinema",program,phase:t<on?"settling":t<off?"watching":"leaving",
    progress:unit((t-on)/(off-on)),power,press};
}

function coast(id,t,duration,pose) {
  const chime=id==="chimes";
  const dt=t-1.62;
  const reach=windowAt(dt,-1.21,-.31,.26,1.19);
  const press=windowAt(dt,-.34,0,.11,.35);
  const look=windowAt(t,0,.83,duration-1.3,duration);
  const after=windowAt(dt,.18,1.12,duration-3,duration-1.62);
  pose.lean=-.046*reach+.047*look*(1-reach);
  pose.breath*=1-reach;
  pose.handX=(touch.x+.487)*reach;
  pose.handY=(touch.y-.972)*reach;
  pose.handZ=(touch.z-.16-.248-.096*(1-press))*reach;
  pose.wristZ=.44*reach;
  pose.open=reach;
  pose.headY=mix(pose.headY,-.54,look)-.19*after;
  pose.headX+=.21*look-(chime ? .27 : .22)*after;
  pose.headZ=(chime ? .155 : -.08)*after;
  pose.lanY=.055*look;
  const power=windowAt(t,1.62,chime?1.78:2.08,duration-1.45,duration-.14);
  return {id,phase:dt<0?"reaching":t>duration-1.45?"leaving":chime?"listening":"looking",
    progress:unit(t/duration),power,press,age:Math.max(0,dt)};
}

export function useObject(motion,t,cycle,pose) {
  if(motion.item==="cinema"){
    const index=(motion.reel+cycle)%programs.length;
    const program=programs.at(index);
    return cinema(t,motion.duration,program,pose);
  }
  return coast(motion.item,t,motion.duration,pose);
}

export function warmBud(u,pose) {
  const power=windowAt(u,.17,.52,.67,.97);
  const warm=windowAt(u,.05,.34,.61,.88);
  pose.headDip=.23*warm;
  pose.headTilt=-.12*power;
  pose.huddle=.61*warm;
  pose.sparks=.84*warm;
  return {id:"fire-bud",phase:u<.52?"warming":u<.67?"blooming":"folding",progress:u,power};
}
