import { seeded } from "./math.js?v=4";

/* Fixed-capacity, seeded rain volume. X and Z are world-space metres; time
   is seconds, y falls from the particle's cloud ceiling to the water at y=0.
   These are atmospheric parameters, never evaluation data. */
export function makeRainData(compact = false) {
  const layers = [
    { count: compact ? 1350 : 3750, x: 34, z0: -34, z1: -9, speed: .18, length: .54, width: .008, weight: .32 },
    { count: compact ? 850 : 2300, x: 25, z0: -9, z1: 6, speed: .29, length: .85, width: .013, weight: .52 },
    { count: compact ? 150 : 450, x: 17, z0: 6, z1: 15.3, speed: .45, length: .84, width: .021, weight: .67 }
  ];
  const count = layers.reduce((n,l)=>n+l.count,0);
  const locations = new Float32Array(count*3); // x, z, cycle phase
  const fall = new Float32Array(count*4);      // ceiling, cycles/s, trail, width
  const appearance = new Float32Array(count*2); // opacity weight, seed
  const random = seeded(440578);
  let offset = 0;
  for (const layer of layers) for (let i=0;i<layer.count;i++,offset++) {
    let x = (random()*2-1)*layer.x;
    const z = layer.z0 + (layer.z1-layer.z0)*random();
    // A mild, nonperiodic density concentration in the middle distance;
    // no columns, colour-coded models or artificial rainfall chart.
    if (random()<.22) x = (random()+random()-1)*layer.x*.83;
    locations.set([x,z,random()],offset*3);
    const roof = 9.0+random()*7.5;
    const duration = layer.speed*(.65+random()*.85);
    const length = layer.length*(.35+Math.pow(random(),1.45)*2.35);
    const width = layer.width*(.55+random()*1.0);
    fall.set([roof,duration,length,width],offset*4);
    appearance.set([layer.weight*(.45+random()*.85),random()],offset*2);
  }
  return { count, locations, fall, appearance };
}

export function rippleData(rain, compact = false, curtain = false) {
  const count = curtain ? (compact ? 220 : 580) : (compact ? 165 : 420);
  const locations = new Float32Array(count*3);
  const speeds = new Float32Array(count*2);
  const seeds = new Float32Array(count);
  const random = seeded(27613);
  for (let i=0;i<count;i++) {
    const index=Math.floor(rain.count*(curtain ? random() : .43+.57*random()));
    locations.set(rain.locations.subarray(index*3,index*3+3),i*3);
    speeds.set([rain.fall[index*4+1],.5+random()*.6],i*2);
    seeds[i]=rain.appearance[index*2+1];
  }
  return {count,locations,speeds,seeds};
}
