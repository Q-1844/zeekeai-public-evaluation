import { ease, envelope } from "./feet.js?v=1";

export default {
  id: "study-sky", channel: "gaze", duration: 5.6, loop: false, priority: 3,
  sample({u}) {
    const look = envelope(u, .28, .34);
    const drift = ease((u - .26) / .48) - .44;
    return {headX: -.39 * look, headY: .66 * drift * look, headZ: -.12 * look, lean: -.052 * look};
  }
};
