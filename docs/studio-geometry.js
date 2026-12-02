/* The field is an abstract five-channel instrument, not a chart of model
   performance. Each channel has the same seeded geometry and a stable ID. */
export const CHANNELS = [
  { id: "gemini-4-argon", name: "Gemini", x: -5.6, tint: [201, 222, 240] },
  { id: "glm-5.3", name: "GLM", x: -2.8, tint: [202, 230, 224] },
  { id: "kimi-k3.1-pro", name: "Kimi", x: 0, tint: [195, 229, 235] },
  { id: "qwen3.8-max", name: "Qwen", x: 2.8, tint: [213, 205, 236] },
  { id: "deepseek-v4.1-flash", name: "DeepSeek", x: 5.6, tint: [182, 211, 242] }
];

export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function makeProjection(width, height, yaw = -.15, tilt = 0) {
  const small = width < 520;
  const focal = Math.min(width * (small ? .91 : 1.03), height * 1.58);
  const distance = 14.6;
  const originX = width * .52;
  const originY = height * (small ? .47 : .39);
  const cameraHeight = small ? 2.9 : 3.14;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (x, y, z) => {
    const rx = x * c + z * s;
    const rz = z * c - x * s;
    const depth = Math.max(5, distance + rz);
    const scale = focal / depth;
    return { x: originX + rx * scale,
      y: originY + (cameraHeight - y + (tilt + .09) * rz) * scale,
      scale, depth };
  };
}

export function makeParticles(compact) {
  const random = seeded(83772);
  const rain = [], stars = [], air = [];
  const count = compact ? 95 : 205;
  for (let lane = 0; lane < CHANNELS.length; lane++) {
    const center = CHANNELS[lane].x;
    for (let i = 0; i < count; i++) {
      // A narrow organic sheet, denser in the middle. The envelope is aesthetic,
      // identical for every model, and never encodes a fake metric.
      const u = random() * 2 - 1;
      const z = (random() * 2 - 1) * .94;
      const x = center + u * (.83 + .13 * Math.cos(z * 2));
      const roof = 3.25 + 1.9 * Math.cos(u * Math.PI / 2.08) + .23 * Math.sin(z * 2.2);
      rain.push({ lane, x, z, roof, phase: random(), speed: .17 + random() * .38,
        length: .42 + Math.pow(random(), 1.9) * 2.12, tier: i % 4, slant: .025 + random() * .07 });
      const arm = i % 3;
      const r = .16 + Math.pow(random(), .66) * 1.43;
      stars.push({ lane, arm, r, angle: arm * TAU / 3 + r * 4.7 + (random() - .5) * .85,
        phase: random(), height: 3.15 + (random() - .5) * .42,
        z: (random() - .5) * .47, tier: i % 4 });
    }
  }
  for (let i = 0; i < (compact ? 28 : 65); i++) air.push({
    x: (random() * 2 - 1) * 8.9, y: .25 + random() * 5.8, z: (random() * 2 - 1) * 3.6,
    phase: random(), size: .36 + random() * .7 });
  return { rain, stars, air };
}

export function closestChannel(project, screenX, screenY, width, height) {
  if (screenY < height * .2 || screenY > height * .88) return -1;
  const centers = CHANNELS.map(channel => project(channel.x, 1.75, 0));
  let nearest = -1, distance = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(screenX - centers[i].x);
    if (d < distance) { nearest = i; distance = d; }
  }
  return distance < Math.max(25, width * .095) ? nearest : -1;
}
