import { envelope } from "../lumen/actions/feet.js?v=1";

export default {
  id: "greet-lumen", label: "向旅人抬手示意", duration: 4.0,
  moods: ["friendly"], behaviors: ["greet"], requires: ["lumen-nearby"],
  sample(u,target=0) {
    const greet=envelope(u,.25,.34);
    const wave= Math.sin(Math.PI*4*u)*greet;
    return {wave:greet, headSweep:target*greet, headTilt:.11*greet+.055*wave,
      sparks:.24*greet};
  }
};
