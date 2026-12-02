import { seeded, TAU } from "./math.js?v=4";

// A high, close bank and two uneven pockets farther back. Their positions
// are shared by the falling water, the contact haze and the wet floor.
export const curtainBanks = [
  { center: [-11.6, -23.4], spread: [3.8, 2.1], height: 7.7, share: .23 },
  { center: [.8, -16.1], spread: [4.35, 2.0], height: 12.6, share: .60 },
  { center: [10.5, -19.9], spread: [2.3, 2.3], height: 9.6, share: .17 }
];

export function makeCurtainData(compact = false) {
  const random = seeded(811038);
  const count = compact ? 6250 : 16400;
  const locations = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const appearance = new Float32Array(count * 2);

  for (let index = 0; index < count; index++) {
    const pick = random();
    const bank = pick < curtainBanks[0].share ? curtainBanks[0]
      : pick < 1 - curtainBanks[2].share ? curtainBanks[1] : curtainBanks[2];
    // Columns contain multiple independently timed drops. Narrow gaps
    // between columns stay coherent while every filament descends.
    const radius = Math.sqrt(-2 * Math.log(1 - random())) * .66;
    const angle = random() * TAU;
    const dx = Math.cos(angle) * radius;
    const dz = Math.sin(angle) * radius;
    const rawX = bank.center[0] + dx * bank.spread[0];
    const column = Math.round(rawX * 12) / 12;
    const x = column + (random() - .5) * .042;
    const z = bank.center[1] + dz * bank.spread[1] + (x - bank.center[0]) * .13;
    const fold = .86 + .10 * Math.sin(x * 1.36 + Math.sin(x * .71)) + .04 * Math.cos(x * 2.15);
    const roof = 1.6 + bank.height * Math.exp(-.43 * dx * dx) * fold * (.49 + random() * .57);
    const rate = (3.1 + random() * 4.6) / roof;
    const trail = .23 + Math.pow(random(), .85) * 2.9;
    const width = .014 + random() * .017;
    const weight = (.35 + Math.pow(random(), 2) * .95) * (bank === curtainBanks[1] ? 1 : .74);

    locations.set([x, z, random()], index * 3);
    fall.set([roof, rate, trail, width], index * 4);
    appearance.set([weight, random()], index * 2);
  }
  return { count, locations, fall, appearance };
}

const vec2 = ([x, y]) => `vec2(${x.toFixed(3)},${y.toFixed(3)})`;

export const CURTAIN_CONTACT = /* glsl */ `
  float rainBank(vec2 point, vec2 center, vec2 width) {
    vec2 distanceToCenter = (point - center) / width;
    return exp(-dot(distanceToCenter, distanceToCenter));
  }
  float curtainContact(vec2 point) {
    float light = ${curtainBanks.map(({center, spread, share}) =>
      `rainBank(point, ${vec2(center)}, ${vec2(spread)}) * ${(share / .60).toFixed(4)}`).join(" +\n      ")};
    return clamp(light, 0.0, 1.0);
  }
`;
