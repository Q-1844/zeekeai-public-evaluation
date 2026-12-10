export const house = Object.freeze({
  x: 10.6,
  front: -.46,
  width: 13.9,
  depth: 6.6,
  floor: .189,
  rise: 3.60,
  eaves: 6.89,
  ridge: 8.42,
  doorWidth: 1.62,
  doorHeight: 2.79
});

const { x, front, width, depth, floor, rise } = house;
export const porch = [
  [1.49,.10], [3.18,.09], [5.05,-.08], [7.28,-.67],
  [9.14,-1.70], [x-.72,front-1.88]
];
export const doorwayZ=front-1.88;
export const stairs = Object.freeze({
  x: x+2.32,
  z: doorwayZ,
  width: 1.72,
  tread: .58,
  count: 15,
  riser: rise/15
});
export const upstairs=floor+rise;
export const stairEnd=stairs.x+stairs.tread*stairs.count;
export const stairBottom=[stairs.x-.31,stairs.z];
export const stairTop=[stairEnd+.31,stairs.z];
export const foyer=[x+.78,doorwayZ];
export const upstairsSeat=[x+11.66,front-1.03];
export const upstairsAisle=[stairEnd+.42,front-.93];

export const treads = [
  [...stairBottom,floor],
  ...Array.from({length:stairs.count},(_,i)=>[
    stairs.x+(i+.5)*stairs.tread, stairs.z, floor+(i+1)*stairs.riser
  ]),
  [...stairTop,upstairs]
];

export function insideHouse(px,pz) {
  return px>=x-.015 && px<=x+width && pz<=front && pz>=front-depth;
}

export function stairSurface(px,pz) {
  if(Math.abs(pz-stairs.z)>stairs.width*.5 || px<stairs.x) return floor;
  const step=Math.floor((px-stairs.x)/stairs.tread)+1;
  return floor+Math.min(stairs.count,step)*stairs.riser;
}

export function houseSurface(state,px,pz) {
  if (state.state==="stairs") return stairSurface(px,pz);
  if (state.level!==null && insideHouse(px,pz)) return state.level;
  return floor;
}
