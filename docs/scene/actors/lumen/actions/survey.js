import { envelope } from "./feet.js?v=1";

export default {
  id:"survey",channel:"gaze",duration:5.2,loop:false,priority:2,
  sample({u,target}) {
    const w=envelope(u,.28,.31);
    return {headY:((target ?? .34)+.13*Math.sin(u*5))*w,headX:w*(-.115+.035*Math.sin(u*5.8)),headZ:w*.072};
  }
};
