import { envelope, ease } from "./feet.js?v=1";

export default {
  id: "shelter-lantern", channel: "gesture", duration: 5.8, loop: false, priority: 4,
  requires: ["lantern", "free-hand"],
  sample({ u }) {
    const lift = envelope(u, .22, .27);
    const shelter = lift * ease((u - .10) / .27) * ease((.88 - u) / .23);
    return {
      lanX: -.19 * lift, lanY: .24 * lift, lanZ: .17 * lift,
      handX: .41 * shelter, handY: .14 * shelter, handZ: .31 * shelter, open: .45 * shelter,
      headY: .18 * lift, headX: .21 * lift, lean: .06 * lift
    };
  }
};
