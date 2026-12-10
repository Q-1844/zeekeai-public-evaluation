import { ease, mix, plant } from "./feet.js?v=1";

function planted(points,index,yaw,side) {
  const point=points[Math.max(0,Math.min(points.length-1,index))];
  return {...plant(point,yaw,side),y:point[2]};
}

function step(from,to,t) {
  const horizontal=ease((t-.16)/.72);
  const up=to.y>=from.y;
  const rise=ease(t/(up ? .23 : .21));
  const lower=ease((t-(up ? .69 : .78))/(up ? .31 : .22));
  const hover=Math.max(from.y,to.y)+.115;
  return {
    x:mix(from.x,to.x,horizontal),z:mix(from.z,to.z,horizontal),
    y:mix(mix(from.y,hover,rise),to.y,lower),
    yaw:to.yaw,roll:0
  };
}

export default {
  id:"stairs",channel:"locomotion",duration:10,loop:false,priority:5,requires:["footing"],
  sample({motion:{points,yaw},u}) {
    const phase=u*points.length;
    const index=Math.min(points.length-1,Math.floor(phase));
    const t=phase-index;
    const n=points.length-1;
    const feet=[-1,1].map((side,i)=>i===index%2
      ? step(planted(points,index-1,yaw,side),planted(points,index+1,yaw,side),t)
      : planted(points,index,yaw,side));
    const a=points[Math.max(0,index-1)],b=points[index],c=points[Math.min(index+1,n)];
    const horizontal=index===0 ? t*t : index===n ? 1-(1-t)**2 : t;
    const height=mix((a[2]+b[2])*.5,(b[2]+c[2])*.5,ease(t));
    return {
      x:mix((a[0]+b[0])*.5,(b[0]+c[0])*.5,horizontal),
      y:height,z:b[1],yaw,feet,velocity:.71,turn:0,
      sway:Math.cos(phase*Math.PI)*.021,
      bob:-.024*Math.sin(Math.PI*t)**2,
      lean:(c[2]>=a[2] ? .047 : -.024)*Math.sin(Math.PI*u)
    };
  }
};
