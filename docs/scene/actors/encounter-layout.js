import { house, porch } from "../home/plan.js?v=2";
import { ease } from "./lumen/actions/feet.js?v=1";

const [from, to] = porch.slice(2, 4);
export const bridgeJunction = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];

// Both shores use the same coordinates across aspect ratios. The bridge,
// the planted feet and the east shelf can then never drift apart on resize.
export const emberShoreOffset = [10.10, 3.42];
export const bridgeLanding = [8.85, 3.04];
export const emberMeetingSpot = [.45, .15];
export const shelfHeight = .24;
export const headingTo = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);
const dx = bridgeLanding[0] - bridgeJunction[0];
const dz = bridgeLanding[1] - bridgeJunction[1];
export const bridgeLength = Math.hypot(dx, dz);

export function bridgePoint(distance, side = 0) {
  return [
    bridgeJunction[0] + (dx * distance + dz * side) / bridgeLength,
    bridgeJunction[1] + (dz * distance - dx * side) / bridgeLength
  ];
}

export function bridgeHeight(x, z) {
  const along = ((x - bridgeJunction[0]) * dx + (z - bridgeJunction[1]) * dz) / bridgeLength;
  return house.floor + (shelfHeight - house.floor) * ease((along - 1.25) / (bridgeLength - 1.50));
}
