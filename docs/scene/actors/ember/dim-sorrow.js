import { envelope } from "../lumen/actions/feet.js?v=1";

export default {
  id: "dim-sorrow", label: "垂首，让火苗静下来", duration: 5.0,
  moods: ["sad"], behaviors: ["express-sadness"],
  sample(u) {
    const sorrow=envelope(u,.27,.39);
    return {sorrow, rest:.24*sorrow, huddle:.52*sorrow, headDip:.24*sorrow, headTilt:-.13*sorrow};
  }
};
