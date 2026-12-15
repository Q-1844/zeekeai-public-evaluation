import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "raise-lantern", channel: "gesture", duration: 5.4, loop: false, priority: 4,
  requires: ["lantern"],
  sample({u}) {
    const lift = envelope(u, .27, .32);
    const search = (ease((u - .24) / .34) - .42) * lift;
    return {
      lanX: .028 * lift + .15 * search, lanY: .49 * lift, lanZ: .30 * lift,
      swing: -.18 * search, headY: (.30 * lift + .36 * search),
      headX: -.075 * lift, headZ: -.11 * lift, lean: .091 * lift
    };
  }
};
