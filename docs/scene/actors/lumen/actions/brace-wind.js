import { envelope } from "./feet.js?v=1";

export default {
  id: "brace-wind", channel: "gesture", duration: 4.9, loop: false, priority: 4,
  requires: ["free-hand"],
  sample({ u }) {
    const brace = envelope(u, .21, .34);
    const gust = Math.sin(u * 15) * brace;
    return {
      handX: .19 * brace, handY: .39 * brace, handZ: .21 * brace, open: .13 * brace,
      lean: .13 * brace + .024 * gust, headX: .20 * brace, headY: -.21 * brace,
      headZ: -.13 * brace, lanY: -.025 * brace, swing: .08 * gust
    };
  }
};
