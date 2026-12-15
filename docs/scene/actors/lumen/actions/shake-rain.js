import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "shake-rain", channel: "gesture", duration: 4.1, loop: false, priority: 4,
  requires: ["rain", "free-hand"],
  sample({u}) {
    const out = envelope(u, .24, .37);
    const flick = Math.sin((u - .27) * 42) * ease((u - .26) / .11) * ease((.62 - u) / .12);
    return {
      handX: -.14 * out, handY: .22 * out, handZ: .25 * out,
      open: .57 * out, wristX: .52 * flick, wristZ: .34 * flick,
      headX: .15 * out, headY: -.31 * out, headZ: .07 * out
    };
  }
};
