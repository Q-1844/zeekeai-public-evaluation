import { forestX } from "./forest-plan.js?v=1";
import { shoreTrail } from "../actors/lumen/shore-walk.js?v=1";

export const stations = [
  { id: "rain", name: "雨幕湖岸", x: -10.48 },
  { id: "camp", name: "星夜营地", x: -30, turn: -1.23, action: "check-lantern" },
  { id: "dusk", name: "黄昏船湾", x: -51, turn: 2.14, action: "watch-water" },
  { id: "wind", name: "风过灰岬", x: -73, turn: 2.32, action: "survey" },
  { id: "forest", name: "雾杉谷", x: forestX, turn: -2.61, action: "survey" }
];

export const shoreEnd = -108;
export const rainEdge = [-25.3, -15.4];

export function trailZ(x) {
  const d = Math.max(0, stations[0].x - x);
  return -6.27 - 1.74 * (1 - Math.exp(-d * .28)) + .54 * Math.sin(d * .20) * (1 - Math.exp(-d * .20));
}

export function trailPoint(x) {
  return [x, trailZ(x)];
}

export function trailLeg(from, to) {
  const intervals = Math.max(2, Math.ceil(Math.abs(to - from) / 2.3));
  return Array.from({ length: intervals + 1 }, (_, i) => trailPoint(from + (to - from) * i / intervals));
}

export function smoothBetween(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function rainAt(x) {
  return smoothBetween(...rainEdge, x);
}

export function journeyMix(x, weights) {
  const camp = 1 - rainAt(x);
  const dusk = 1 - smoothBetween(-45.8, -37.4, x);
  const wind = 1 - smoothBetween(-68.0, -59.0, x);
  const forest = 1 - smoothBetween(-92.8, -81.1, x);
  return weights.set(camp - dusk, dusk - wind, wind - forest, forest);
}

export function stationAt(x) {
  if (x > -20.35) return stations[0];
  if (x > -41.6) return stations[1];
  if (x > -63.5) return stations[2];
  return x > -87 ? stations[3] : stations[4];
}

export function expandShoreline(shoreline) {
  const chapters = stations.slice(1).map((station, i) => ({
    ...station,
    points: trailLeg(stations[i].x, station.x)
  }));
  // Share the exact rain-landing endpoint so the last planted step carries
  // straight into the new route.
  chapters[0].points[0] = shoreTrail.at(-1);
  return { ...shoreline, chapters };
}

export const ZONE_BLEND = /* glsl */ `
  vec4 journeyWeights(float x) {
    float camp = 1.0 - smoothstep(${rainEdge[0]}, ${rainEdge[1]}, x);
    float dusk = 1.0 - smoothstep(-45.8, -37.4, x);
    float wind = 1.0 - smoothstep(-68.0, -59.0, x);
    float forest = 1.0 - smoothstep(-92.8, -81.1, x);
    return vec4(camp-dusk,dusk-wind,wind-forest,forest);
  }
`;
