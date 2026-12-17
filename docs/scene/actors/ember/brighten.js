import { ease, envelope } from "../lumen/actions/feet.js?v=1";

export default {
  id: "brighten", label: "欣喜地舒展火苗", duration: 4.2,
  moods: ["happy"], behaviors: ["express-joy"],
  sample(u) {
    const glow = envelope(u,.22,.43);
    const gather = ease(u/.12)*ease((.28-u)/.16);
    return {bob: -.05*gather, stretch:.60*glow, headTilt:.11*glow,
      sparks:.64*glow, headDip:-.072*glow};
  }
};
