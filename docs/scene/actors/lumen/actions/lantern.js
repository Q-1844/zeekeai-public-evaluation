import { envelope } from "./feet.js?v=1";

export const carry = {
  id:"carry",channel:"prop",duration:4.3,loop:true,priority:0,requires:["lantern"],
  sample({time,move,turn}) {
    return {swing:Math.sin(time*5.1)*.125*move+turn*.10, lanZ: Math.sin(time*2.1)*.018+move*.034};
  }
};

export default {
  id:"check-lantern",channel:"gesture",duration:4.7,loop:false,priority:4,requires:["lantern"],
  sample({u}) {
    const w=envelope(u,.29,.35);
    return {lanY:.37*w,lanZ:.17*w,headX:.12*w,headY:.26*w,headZ:-.045*w};
  }
};
