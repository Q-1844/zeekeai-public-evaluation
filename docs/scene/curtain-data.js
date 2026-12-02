import { seeded } from "./math.js?v=4";

export const heartPosition = [1.05, -15.8];
const width = 6.15;
const height = 3.70;
const center = 7.65;

export function makeCurtainData(compact = false) {
  const random = seeded(811038);
  const count = compact ? 7600 : 16600;
  const locations = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const appearance = new Float32Array(count * 2);

  for (let index = 0; index < count; index++) {
    const x = (random() * 2 - 1) * 8.5;
    const z = (random() + random() - 1) * 3.25;
    const roof = 14.5 + random() * 4.6;
    const speed = 5.9 + random() * 5.3;
    const trail = .37 + random() ** 1.3 * 1.26;
    locations.set([x, z, random()], index * 3);
    fall.set([roof, speed / roof, trail, .017 + random() * .017], index * 4);
    appearance.set([.41 + random() ** 1.4 * .96, random()], index * 2);
  }
  return { count, locations, fall, appearance };
}

// A fixed gobo lights part of a continuous rain volume. Local x/y are
// projected onto the light's aperture. Drops keep falling below the aperture.
export function heartLight(x, y, z) {
  const depth = 1 + z * .025;
  const u = x / (width * depth);
  const vertical = (y - center + z * .045) / (height * depth);
  const notch = Math.min(1, Math.max(0, (vertical - .42) / .57));
  const v = vertical + .43 * Math.exp(-((u / .27) ** 2)) * notch * notch * (3 - 2 * notch);
  const a = u * u + v * v - 1;
  const shape = a ** 3 - u * u * v ** 3;
  const gradient = Math.hypot(6 * u * a * a - 2 * u * v ** 3, 6 * v * a * a - 3 * u * u * v * v);
  const edge = Math.min(1, Math.max(0, (shape / Math.max(.12, gradient) + .062) / .11));
  const pool = Math.exp(-((x / (6.6 + Math.max(0, 5.3 - y) * .22)) ** 4));
  const spill = pool * Math.exp(-((z / 2.65) ** 2)) * (1 - Math.min(1, Math.max(0, (y - 4.2) / 3.4)));
  return .026 + (1 - edge * edge * (3 - 2 * edge)) * .93 + spill * .15;
}

export const HEART_LIGHT = /* glsl */ `
  float heartLight(vec3 point) {
    float depth = 1.0 + point.z * .025;
    vec2 uv = vec2(point.x / ${width}, (point.y - ${center} + point.z * .045) / ${height}) / depth;
    float notch = exp(-uv.x * uv.x / (.27 * .27)) * smoothstep(.42, .99, uv.y);
    uv.y += .43 * notch;
    float a = dot(uv, uv) - 1.0;
    float v3 = uv.y * uv.y * uv.y;
    float shape = a * a * a - uv.x * uv.x * v3;
    vec2 gradient = 6.0 * uv * a * a
      - vec2(2.0 * uv.x * v3, 3.0 * uv.x * uv.x * uv.y * uv.y);
    float aperture = 1.0 - smoothstep(-.062, .048, shape / max(.12, length(gradient)));
    float pool = exp(-pow(abs(point.x) / (6.6 + max(0.0, 5.3 - point.y) * .22), 4.0));
    float spill = pool * exp(-point.z * point.z / (2.65 * 2.65))
      * (1.0 - clamp((point.y - 4.2) / 3.4, 0.0, 1.0));
    return .026 + aperture * .93 + spill * .15;
  }
`;

export const CURTAIN_CONTACT = /* glsl */ `
  float curtainContact(vec2 point) {
    vec2 p = (point - vec2(${heartPosition[0]}, ${heartPosition[1]})) / vec2(6.7, 2.5);
    return exp(-pow(abs(p.x), 4.0) - p.y * p.y);
  }
`;
