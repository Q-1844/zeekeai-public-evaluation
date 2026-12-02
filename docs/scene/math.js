export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const TAU = Math.PI * 2;
export function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
