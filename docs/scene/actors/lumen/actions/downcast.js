import { envelope } from "./feet.js?v=1";

export default {
  id: "downcast", channel: "gesture", duration: 5.3, loop: false, priority: 4,
  requires: ["lantern"],
  sample({u}) {
    // Remain on both feet. Draw the lamp in close and bow the hood,
    // with a longer recovery than preparation.
    const sorrow = envelope(u,.31,.40);
    return {
      headX: .34*sorrow, headY: -.16*sorrow, headZ: .08*sorrow,
      eyesRelax: .73*sorrow, lean: .080*sorrow, breath: -.76*sorrow,
      lanX: -.09*sorrow, lanY: -.014*sorrow, lanZ: -.065*sorrow,
      handX: .045*sorrow, handY: .018*sorrow, handZ: -.045*sorrow
    };
  }
};
