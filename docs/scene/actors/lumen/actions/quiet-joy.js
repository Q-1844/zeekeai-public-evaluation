import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "quiet-joy", channel: "gesture", duration: 4.5, loop: false, priority: 4,
  requires: ["lantern", "free-hand"],
  sample({u}) {
    // A little lift of the lantern, a relaxed open palm, then an exhale.
    const glow = envelope(u, .28, .43);
    const palm = ease((u-.13)/.23)*ease((.88-u)/.30);
    return {
      headX: -.22*glow, headZ: -.10*glow, eyesRelax: .26*glow,
      lanX: -.07*glow, lanY: .26*glow, lanZ: .10*glow, swing: -.11*glow,
      handX: -.035*palm, handY: .21*palm, handZ: .14*palm,
      open: .65*palm, wristZ: -.24*palm, breath: .72*glow, lean: -.045*glow
    };
  }
};
