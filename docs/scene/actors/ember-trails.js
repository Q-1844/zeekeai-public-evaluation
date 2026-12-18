// The bridge, rain ribbon and coastal land form one connected world.
// Waypoints are expressed in the common shore coordinates, then converted
// to Ember's native shelf coordinates. A landward lane leaves the traveler
// and her object stations room; near the campfire it bends around the coals.
import { bridgeHeight, bridgeJunction, bridgeLanding, emberShoreOffset, shelfHeight } from "./encounter-layout.js?v=1";
import { porch } from "../home/plan.js?v=2";
import { shoreTrail, shoreLevel } from "./lumen/shore-walk.js?v=1";
import { terrainHeight } from "../journey/landscape.js?v=2";
import { stations, trailZ, smoothBetween, stationAt, rainAt } from "../journey/route.js?v=2";

export const shelfHome=[-.52,.30];
export const toShelf=([x,z])=>[x-emberShoreOffset[0],z-emberShoreOffset[1]];
export const toShore=([x,z])=>[x+emberShoreOffset[0],z+emberShoreOffset[1]];
export const emberSite=x=>stationAt(x+emberShoreOffset[0]).id;
export const emberWet=x=>rainAt(x+emberShoreOffset[0]);

export const eastLanding=toShelf(bridgeLanding);
export const westLanding=toShelf(bridgeJunction);

export function emberGround(x,z){
  if(x>eastLanding[0]-.045 && z>-.99)return shelfHeight;
  const [px,pz]=toShore([x,z]);
  if(px>bridgeJunction[0]-.08 && pz>-.28 && pz<=bridgeLanding[1]+.18)
    return bridgeHeight(px,pz);
  if(px<-10.53)return terrainHeight(px,pz);
  return shoreLevel;
}

function lane(x){
  const width=(1-smoothBetween(-18,-10.48,x))*.94;
  const fireBend=(1-smoothBetween(-28.6,-24.6,x))*smoothBetween(-39,-35,x)*1.61;
  // The cabin's front deck is separate from the shore path.
  const retreat=(1-smoothBetween(-94,-89,x))*.27;
  return [x,trailZ(x)-width-fireBend+retreat];
}

export function emberExcursion(index){
  const dock=[shelfHome,eastLanding,westLanding];
  const rain=[westLanding,...porch.slice(0,3).reverse().map(toShelf),
    toShelf([-.16,.39]),toShelf([-1.68,.36]),...shoreTrail.map(toShelf)];
  const end=stations[Math.max(0,Math.min(index,stations.length-1))];
  const endX=end.id==="rain"?end.x:end.x+1.9;
  const walks=[{points:dock,surface:"bridge"},{points:rain,surface:"rain",stop:"rain"}];
  let last=shoreTrail.at(-1)[0];
  for(const station of stations.slice(1,index+1)){
    const x=station===end?endX:station.x+1.9;
    const n=Math.ceil(Math.abs(x-last)/1.15);
    const points=Array.from({length:n+1},(_,i)=>toShelf(lane(last+(x-last)*i/n)));
    walks.push({points,surface:"coast",stop:station.id});
    last=x;
  }
  return walks;
}
