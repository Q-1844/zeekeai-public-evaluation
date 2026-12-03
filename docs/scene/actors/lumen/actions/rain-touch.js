import { envelope } from "./feet.js?v=1";

export default {
  id:"rain-touch",channel:"gesture",duration:5.8,loop:false,priority:4,requires:["rain","free-hand"],
  sample({u}) {
    const w=envelope(u,.29,.30);
    return {handY:.40*w,handX:-.15*w,handZ:.32*w,open:w,headY:-.28*w,headX:.18*w,lean:.064*w};
  }
};
