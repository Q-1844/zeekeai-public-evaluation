import { clamp, seeded } from "./math.js?v=4";
import { LIGHT_SHAPES, halfOffset, lightCenter, lightHeight, lightWidth, textCoverage } from "./projection-mask.js?v=10";

export const heartPosition = [1.05, -15.8];
const width = lightWidth;
const height = lightHeight;
const center = lightCenter;

export function makeCurtainData(compact = false) {
  const random = seeded(811038);
  const count = compact ? 8600 : 19200;
  const locations = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const appearance = new Float32Array(count * 2);

  for (let index = 0; index < count; index++) {
    const spread = random() < .60 ? 8.65 : 14.55;
    const x = (random() * 2 - 1) * spread;
    const z = (random() + random() - 1) * 3.25;
    const roof = 17 + random() * 4.6;
    const speed = 5.9 + random() * 5.3;
    const trail = .37 + random() ** 1.3 * 1.26;
    locations.set([x, z, random()], index * 3);
    fall.set([roof, speed / roof, trail, .017 + random() * .017], index * 4);
    appearance.set([.41 + random() ** 1.4 * .96, random()], index * 2);
  }
  return { count, locations, fall, appearance };
}

// Each projected outline exposes a signed edge field. The blend keeps common
// areas lit and preserves fading details when two silhouettes barely overlap.
function heartDistance(u, v) {
  const notch = smooth(.42, .99, v);
  v += .43 * Math.exp(-((u / .27) ** 2)) * notch;
  const a = u * u + v * v - 1;
  const v3 = v ** 3;
  const gradient = Math.hypot(6 * u * a * a - 2 * u * v3, 6 * v * a * a - 3 * u * u * v * v);
  return (a ** 3 - u * u * v3) / Math.max(.12, gradient);
}

function smooth(low, high, value) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

function shapeDistance(shape, u, v, localX) {
  switch (shape) {
    case "heart": return heartDistance(u, v);
    case "half": return Math.max(heartDistance(u, v), localX / 6.15);
    case "crescent":
      return Math.max(Math.hypot(u + .10, v) - .94, .76 - Math.hypot(u - .34, v - .20));
    case "ring":
      return Math.abs(Math.hypot(u * .94, v * 1.05) - .79) - .125;
    case "spark":
      return (Math.abs(u * .99) ** .58 + Math.abs(v * .92) ** .58 - 1) * .70;
    case "ridge": {
      const crest = Math.max(.83 - Math.abs(u + .35) * 2.00, .48 - Math.abs(u - .52) * 1.83);
      return Math.max((v - crest) * .57, -.64 - v, Math.abs(u) - 1.12);
    }
  }
}

export function projectedLight(x, y, z, size, shapes, textPixels) {
  const depth = (1 - z * .017) * size;
  const vertical = (y - center + z * .045) / (height * depth);
  let edge = 0;
  let coverage = 0;
  let gain = .93;
  for (const [shape, weight] of shapes) {
    let distance;
    if (shape === "text") {
      const inkDepth = (1 - z * .026) * size;
      const ink = textCoverage(textPixels, .5 + x / (19.4 * inkDepth), .5 + (y - center + z * .055) / (5.8 * inkDepth));
      distance = .21 * (1 - 2 * ink);
      gain += .49 * weight;
    } else {
      const localX = x - (shape === "half" ? halfOffset : 0);
      distance = shapeDistance(shape, localX / (width * depth), vertical, localX);
    }
    edge += clamp(distance, -.21, .21) * weight;
    coverage += (1 - smooth(-.058, .052, distance)) * weight;
  }
  const shaped = 1 - smooth(-.095, .080, edge);
  const spill = Math.exp(-((x / (6.6 + Math.max(0, 5.3 - y) * .22)) ** 4) - (z / 2.65) ** 2)
    * (1 - clamp((y - 4.2) / 3.4, 0, 1));
  return .026 + (.64 * coverage + .36 * shaped) * gain + spill * .15;
}

const mode = shape => LIGHT_SHAPES.indexOf(shape);

export const PROJECTION_LIGHT = /* glsl */ `
  uniform float uLightSize;
  uniform float uLightWeights[${LIGHT_SHAPES.length}];
  uniform sampler2D uLightMask;

  float heartDistance(vec2 p) {
    float notch = exp(-p.x * p.x / (.27 * .27)) * smoothstep(.42, .99, p.y);
    p.y += .43 * notch;
    float a = dot(p, p) - 1.0;
    float v3 = p.y * p.y * p.y;
    vec2 gradient = 6.0 * p * a * a - vec2(2.0 * p.x * v3, 3.0 * p.x * p.x * p.y * p.y);
    return (a * a * a - p.x * p.x * v3) / max(.12, length(gradient));
  }

  float shapeDistance(int shape, vec2 p, float localX) {
    if (shape == ${mode("heart")}) return heartDistance(p);
    if (shape == ${mode("half")}) return max(heartDistance(p), localX / 6.15);
    if (shape == ${mode("crescent")}) {
      return max(length(p + vec2(.10, 0)) - .94, .76 - length(p - vec2(.34, .20)));
    }
    if (shape == ${mode("ring")}) return abs(length(p * vec2(.94, 1.05)) - .79) - .125;
    if (shape == ${mode("spark")}) {
      vec2 flare = pow(abs(p * vec2(.99, .92)), vec2(.58));
      return (flare.x + flare.y - 1.0) * .70;
    }
    float crest = max(.83 - abs(p.x + .35) * 2.00, .48 - abs(p.x - .52) * 1.83);
    return max(max((p.y - crest) * .57, -.64 - p.y), abs(p.x) - 1.12);
  }

  float projectedLight(vec3 point) {
    float depth = (1.0 - point.z * .017) * uLightSize;
    float vertical = (point.y - ${center} + point.z * .045) / (${height} * depth);
    float edge = 0.0, coverage = 0.0, gain = .93;
    for (int shape = 0; shape < ${LIGHT_SHAPES.length}; shape++) {
      float weight = uLightWeights[shape];
      if (weight <= .0001) continue;
      float distance;
      if (shape == ${mode("text")}) {
        float inkDepth = (1.0 - point.z * .026) * uLightSize;
        vec2 ink = .5 + vec2(point.x / 19.4, (point.y - ${center} + point.z * .055) / 5.8) / inkDepth;
        float mask = 0.0;
        if (all(greaterThan(ink, vec2(0))) && all(lessThan(ink, vec2(1)))) mask = texture2D(uLightMask, ink).a;
        distance = .21 * (1.0 - 2.0 * mask);
        gain += .49 * weight;
      } else {
        float localX = point.x - (shape == ${mode("half")} ? ${halfOffset} : 0.0);
        distance = shapeDistance(shape, vec2(localX / (${width} * depth), vertical), localX);
      }
      edge += clamp(distance, -.21, .21) * weight;
      coverage += (1.0 - smoothstep(-.058, .052, distance)) * weight;
    }
    float shaped = 1.0 - smoothstep(-.095, .080, edge);
    float pool = exp(-pow(abs(point.x) / (6.6 + max(0.0, 5.3 - point.y) * .22), 4.0));
    float spill = pool * exp(-point.z * point.z / (2.65 * 2.65))
      * (1.0 - clamp((point.y - 4.2) / 3.4, 0.0, 1.0));
    return .026 + mix(coverage, shaped, .36) * gain + spill * .15;
  }
`;

export const CURTAIN_CONTACT = /* glsl */ `
  float curtainContact(vec2 point, float scale) {
    vec2 p = (point - vec2(${heartPosition[0]}, ${heartPosition[1]})) / vec2(6.7 * scale, 2.5);
    return exp(-pow(abs(p.x), 4.0) - p.y * p.y);
  }
`;
