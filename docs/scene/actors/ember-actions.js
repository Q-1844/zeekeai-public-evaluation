import { envelope, ease } from "./lumen/actions/feet.js?v=1";

import brighten from "./ember/brighten.js?v=1";
import dimSorrow from "./ember/dim-sorrow.js?v=1";
import greetLumen from "./ember/greet-lumen.js?v=1";

export const emberActions = new Map([
  {
    id: "listen", label: "偏头听雨", duration: 3.9, moods: ["calm", "wary"], behaviors: ["listen"],
    sample: u => ({gesture: Math.sin(Math.PI * u) ** 4})
  },
  {
    id: "stretch", label: "伸展手臂", duration: 3.7, moods: ["weary", "playful"], behaviors: ["rest"],
    sample: u => ({stretch: Math.sin(Math.PI * u) ** 2})
  },
  {
    id: "watch", label: "望向水面", duration: 4.2, moods: ["calm", "curious"], behaviors: ["observe"],
    sample: u => ({headDip: .13 * envelope(u), headTilt: -.10 * envelope(u)})
  },
  {
    id: "peer-water", label: "探头看自己的倒影", duration: 4.8, moods: ["curious"], behaviors: ["observe"],
    sample(u) {
      const peer = envelope(u, .30, .34);
      return {headDip: .35 * peer, headTilt: .18 * peer, inquisitive: peer};
    }
  },
  {
    id: "huddle", label: "拢手守住火苗", duration: 4.4, moods: ["weary", "wary", "calm"], behaviors: ["rest", "shelter"],
    sample(u) {
      const curl = envelope(u, .25, .34);
      return {huddle: curl, headDip: .22 * curl, headTilt: .08 * curl};
    }
  },
  {
    id: "shake-sparks", label: "轻轻抖落几颗火星", duration: 3.6, moods: ["playful"], behaviors: ["express-joy"],
    sample(u) {
      const shake = ease((u - .23) / .13) * ease((.76 - u) / .18);
      const wag = Math.sin((u - .24) * 26) * shake;
      return {headTilt: .24 * wag, headSweep: .16 * wag,
        stretch: .36 * envelope(u, .21, .34), sparks: .78 * shake};
    }
  },
  brighten, dimSorrow, greetLumen
].map(action => [action.id, action]));
