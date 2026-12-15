import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "greet-ember", channel: "gesture", duration: 4.2, loop: false, priority: 4,
  requires: ["ember-nearby", "free-hand"],
  sample({u,target = .32}) {
    const acknowledge = envelope(u, .26, .37);
    const nod = ease((u - .24) / .17) * ease((.69 - u) / .24);
    return {
      headY: target * acknowledge, headX: .24 * nod - .07 * acknowledge,
      handY: .28 * acknowledge, handX: -.07 * acknowledge, handZ: .17 * acknowledge,
      open: .62 * acknowledge, wristZ: -.24 * acknowledge
    };
  }
};
