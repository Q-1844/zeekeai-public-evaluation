import { envelope } from "./feet.js?v=1";

export default {
  id: "listen", channel: "gaze", duration: 6.2, loop: false, priority: 3,
  sample({ u, target = .34 }) {
    const attention = envelope(u, .32, .38);
    return {
      headY: (target * .66 - .11 * Math.sin(u * 6)) * attention,
      headX: -.14 * attention,
      headZ: .17 * attention
    };
  }
};
