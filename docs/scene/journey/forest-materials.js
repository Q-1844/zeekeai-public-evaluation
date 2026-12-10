import * as THREE from "../../vendor/three/three.module.min.js";
import { seeded } from "../math.js?v=4";

const size = 128;
const cycle = Math.PI * 2;
const wave = x => Math.sin(cycle * x);

function surfaceTexture(sample) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = sample((x + .5) / size, (y + .5) / size, x, y);
      const i = (y * size + x) * 4;
      data[i] = Math.min(255, value);
      data[i + 1] = Math.min(255, value + 1);
      data[i + 2] = Math.min(255, value);
      data[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function timberSurface() {
  const rng = seeded(4168);
  const knots = [[.17,.28,.047], [.68,.77,.038], [.39,.60,.024]];
  return surfaceTexture((u,v) => {
    let grain = v + .014 * wave(u + v * 3) + .005 * wave(u * 4 - v * 7);
    let stain = 0;
    for (const [cx,cy,r] of knots) {
      let dx = Math.abs(u - cx), dy = Math.abs(v - cy);
      dx = Math.min(dx,1-dx) * .48;
      dy = Math.min(dy,1-dy);
      const range = (dx * dx + dy * dy) / (r * r);
      grain += .034 * Math.sign(v - cy) * Math.exp(-range * .80);
      stain += 43 * Math.exp(-range * 2.8);
    }
    return 223 + 13 * wave(grain * 9) + 8 * wave(grain * 31 + .15 * wave(u * 2))
      - 16 * (.5 + .5 * wave(grain * 17 - .19 * wave(u))) ** 7
      + 5 * wave(u * 2 + v * 5) - stain + (rng() - .5) * 14;
  });
}

export function stoneSurface() {
  const rng = seeded(7603);
  return surfaceTexture((u,v) => {
    const beds = wave(u * 3 + .21 * wave(v * 5) + .11 * wave(u * 6 + v * 7));
    const mineral = wave(v * 4 + u * 2 + .19 * wave(u * 10 - v * 5));
    const chips = wave(v * 21 + .26 * wave(u * 12)) * wave(u * 16 - v * 8);
    return 216 + 14 * beds + 12 * mineral + 8 * chips + (rng() - .5) * 26;
  });
}

// Scale sampling before projection, including each box's individual dimensions.
// Instance position offsets the grain so neighboring boards do not share a knot.
export function fitSurface(material, across, along) {
  material.customProgramCacheKey = () => `rainlab-surface:${across}:${along}`;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", `
      #include <uv_vertex>
      #ifdef USE_MAP
        vec3 surface = position;
        vec2 offset = vec2(0.);
        #ifdef USE_INSTANCING
          surface *= vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vec3 anchor = instanceMatrix[3].xyz;
          offset = vec2(dot(anchor,vec3(.317,.413,.253)),dot(anchor,vec3(.157,.798,.237)));
        #endif
        vec2 face = abs(normal.z) > .5 ? surface.xy
          : abs(normal.x) > .5 ? surface.zy : surface.xz;
        vMapUv = face * vec2(${along.toFixed(3)},${across.toFixed(3)}) + offset;
      #endif
    `);
  };
  return material;
}

export function forestWindow(material) {
  material.customProgramCacheKey = () => "rainlab-forest-window";
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec2 windowUV;\n" + shader.vertexShader.replace(
      "#include <uv_vertex>", "#include <uv_vertex>\nwindowUV = uv;");
    shader.fragmentShader = "varying vec2 windowUV;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>", `#include <color_fragment>
        float skyGlint = smoothstep(.30,.98,windowUV.y) * (.53 + .47 * windowUV.x);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.35,.46,.49),skyGlint * .43);
        diffuseColor.a *= .67 + .65 * skyGlint;
      `);
  };
  return material;
}
