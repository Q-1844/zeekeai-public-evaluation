import { envelope } from "./feet.js?v=1";

export default {
  id:"rest",channel:"gesture",duration:9.1,loop:false,priority:5,requires:["seat"],
  sample({u}) {
    const w=envelope(u,.28,.26);
    return {sit:w, headX:.22*w, headY:-.19*w, handZ:.15*w, handY:-.13*w, lanY:.14*w, lean:.16*w};
  }
};
