export const forestX = -96.4;

export const cabin = Object.freeze({
  x: -102.1, width: 11.8, front: -10.46, depth: 6.35,
  floor: .189, rise: 2.96, eaves: 5.90, ridge: 8.98,
  doorX: -99.30, doorWidth: 1.42, doorHeight: 2.56
});

const { x, width, front, depth, floor, rise, doorX } = cabin;
export const cabinStairs = Object.freeze({
  x: x + 3.03, z: front - 2.28, width: 1.67,
  tread: .58, count: 12, riser: rise / 12
});
export const loft = floor + rise;
export const stairEnd = cabinStairs.x + cabinStairs.tread * cabinStairs.count;
export const bottom = [cabinStairs.x - .32, cabinStairs.z];
export const top = [stairEnd + .31, cabinStairs.z];
export const forestPorch = [doorX, front + .82];
export const threshold = [doorX, front - .82];
export const loftTurn = [stairEnd + .47, front - 1.01];
export const readingSeat = [x + 10.77, front - 1.14];
export const cabinTreads = [
  [...bottom, floor],
  ...Array.from({ length: cabinStairs.count }, (_, i) => [
    cabinStairs.x + (i + .5) * cabinStairs.tread,
    cabinStairs.z,
    floor + (i + 1) * cabinStairs.riser
  ]),
  [...top, loft]
];

export function insideCabin(px, pz) {
  return px >= x && px <= x + width && pz <= front + .025 && pz >= front - depth;
}

export function cabinSurface(state, px, pz) {
  if (state.state !== "stairs") return insideCabin(px, pz) ? state.level ?? floor : floor;
  if (Math.abs(pz - cabinStairs.z) > cabinStairs.width * .5 || px < cabinStairs.x) return floor;
  const tread = Math.floor((px - cabinStairs.x) / cabinStairs.tread) + 1;
  return floor + Math.min(cabinStairs.count, tread) * cabinStairs.riser;
}
