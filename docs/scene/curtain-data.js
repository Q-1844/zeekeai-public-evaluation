import { seeded, TAU } from "./math.js?v=4";

export const heartPosition = [1.05, -15.8];
export const heartTurn = TAU / 38;

// Cross sections of the heart curve define where rain can enter and leave
// each column. Shrinking the cross sections toward either face gives depth.
const outline = Array.from({ length: 512 }, (_, index) => {
  const angle = index / 512 * TAU;
  const x = Math.sin(angle) ** 3;
  const y = 13 * Math.cos(angle) - 5 * Math.cos(2 * angle)
    - 2 * Math.cos(3 * angle) - Math.cos(4 * angle);
  return [x, y];
});

function verticalSpan(x) {
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < outline.length; index++) {
    const [x0, y0] = outline[index];
    const [x1, y1] = outline[(index + 1) % outline.length];
    if ((x0 > x) === (x1 > x)) continue;
    const y = y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return [low, high];
}

const spans = Array.from({ length: 257 }, (_, index) => verticalSpan((index - 128) / 128 * .996));

export function makeCurtainData(compact = false) {
  const random = seeded(811038);
  const count = compact ? 6600 : 14800;
  const locations = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const appearance = new Float32Array(count * 2);
  const floor = new Float32Array(count);

  for (let index = 0; index < count; index++) {
    const across = Math.round(random() * 256);
    const x = (across - 128) / 128;
    const [lo, hi] = spans[across];
    const z = (random() - .5) * 2;
    const profile = Math.sqrt(1 - z * z * .9);
    const leafLight = .73 + .27 * Math.sin(x * 29 + z * 6) ** 2;
    const bottom = 7.5 + lo * .355 * profile;
    const top = 7.5 + hi * .355 * profile;
    const height = top - bottom;
    const cycle = (3.6 + random() * 3.7) / height;
    const trail = Math.min(height * .64, .20 + Math.pow(random(), .9) * 1.83);

    locations.set([x * profile * 7.15 + (random() - .5) * .045, z * 4.0, random()], index * 3);
    fall.set([top, cycle, trail, .018 + random() * .015], index * 4);
    appearance.set([(.32 + Math.pow(random(), 1.9) * .90) * leafLight, random()], index * 2);
    floor[index] = bottom;
  }
  return { count, locations, fall, appearance, floor };
}

export function heartRunoff(heart, compact) {
  const random = seeded(781561);
  const count = compact ? 240 : 560;
  const locations = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const appearance = new Float32Array(count * 2);
  const window = new Float32Array(count);
  const impactLocations = new Float32Array(count * 3);
  const candidates = Array.from(heart.floor.keys()).filter(index => heart.floor[index] < 4.35
    && heart.floor[index] * heart.fall[index * 4 + 1] < 5.35);

  for (let index = 0; index < count; index++) {
    const source = candidates[Math.floor(random() * candidates.length)];
    const from = source * 3;
    const target = index * 3;
    const bottom = heart.floor[source];
    const rate = heart.fall[source * 4 + 1];
    const phase = heart.locations[from + 2];
    const duration = bottom / (5.8 + random() * 3.5);
    const share = duration * rate;
    locations.set(heart.locations.subarray(from, from + 3), target);
    impactLocations.set([locations[target], locations[target + 1], phase - share], target);
    fall.set([bottom, rate, .27 + random() * .50, .012 + random() * .012], index * 4);
    appearance.set([.24 + random() * .29, heart.appearance[source * 2 + 1]], index * 2);
    window[index] = share;
  }

  const rain = { count, locations, fall, appearance, window };
  return { rain, impacts: { ...rain, locations: impactLocations } };
}

export const CURTAIN_CONTACT = /* glsl */ `
  float curtainContact(vec2 point) {
    vec2 fromHeart = (point - vec2(${heartPosition[0]}, ${heartPosition[1]})) / vec2(4.0, 2.35);
    return exp(-dot(fromHeart, fromHeart));
  }
`;
