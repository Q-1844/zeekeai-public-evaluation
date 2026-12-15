import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "slow-breath", channel: "gesture", duration: 5.0, loop: false, priority: 4,
  sample({u}) {
    const inhale = envelope(u, .44, .48);
    const exhale = ease((u - .43) / .23) * ease((1 - u) / .22);
    return {
      breath: 2.3 * inhale - .65 * exhale, eyesRelax: .83 * exhale,
      headX: -.19 * inhale + .13 * exhale, headZ: .055 * inhale,
      lanY: .065 * inhale - .035 * exhale, handY: .072 * inhale
    };
  }
};
