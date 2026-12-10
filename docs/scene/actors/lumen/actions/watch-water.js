import { envelope } from "./feet.js?v=1";

export default {
  id: "watch-water", channel: "gaze", duration: 7.4, loop: false, priority: 3,
  sample({ u }) {
    const hold = envelope(u, .29, .34);
    return {
      headX: (.23 + .052 * Math.sin(u * 5.4)) * hold,
      headY: (-.16 - .09 * Math.sin(u * 5)) * hold,
      headZ: -.064 * hold,
      lean: .068 * hold,
      lanY: -.036 * hold,
      lanZ: .073 * hold
    };
  }
};
