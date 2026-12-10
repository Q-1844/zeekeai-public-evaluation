import { ease, mix, plant, stride, unit } from "./feet.js?v=1";

export default {
  id:"walk",channel:"locomotion",duration:4,loop:false,priority:4,requires:["footing"],
  sample({motion:{at,to,yaw,steps,track},u}) {
    const phase=u*steps,index=Math.min(steps-1,Math.floor(phase)),t=phase-index;
    const progress=n=>unit((n+1)/(steps-1));
    const frame = k => track?.frame(k) ?? {
      point: [mix(at[0],to[0],k),mix(at[1],to[1],k)], yaw
    };
    const by = (n,side) => {
      const {point,yaw: heading} = frame(progress(n));
      return plant(point,heading,side);
    };
    const feet=[-1,1].map((side,i)=>i===index%2
      ? stride(by(index-2,side),by(index,side),t,.123,side*.024,yaw)
      : by(index-1,side));
    const from=(progress(index-2)+progress(index-1))*.5,toStep=(progress(index)+progress(index-1))*.5;
    const a=mix(from,toStep,index===0?t*t:index===steps-1?1-(1-t)**2:t);
    const velocity=ease(Math.min(u*8,(1-u)*8));
    const {point:[x,z],yaw:heading} = frame(a);
    return {
      x,z,yaw:heading,feet,velocity,
      sway:Math.cos(phase*Math.PI)*.036*velocity,
      bob:-(Math.sin(Math.PI*t)**2)*.043*velocity,turn:0
    };
  }
};
