import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "warm-glove", channel: "gesture", duration: 5.6, loop: false, priority: 4,
  requires: ["lantern", "free-hand"],
  sample({u}) {
    const lift = envelope(u, .24, .22);
    const palm = ease((u - .12) / .20) * ease((.85 - u) / .23);
    return {
      lanX: -.175 * lift, lanY: .23 * lift, lanZ: .20 * lift,
      handX: .355 * palm, handY: .20 * palm, handZ: .29 * palm,
      open: .61 * palm, wristZ: -.60 * palm, wristX: .23 * palm,
      headX: .25 * lift, headY: .10 * lift, lean: .08 * lift
    };
  }
};
