import * as THREE from "../vendor/three/three.module.min.js";
import { curtainBanks } from "./curtain-data.js?v=6";
import { seeded, TAU } from "./math.js?v=4";

export function createCurtainHaze() {
  const mesh = new THREE.Group();
  const materials = [];
  const geometry = new THREE.PlaneGeometry(1, 1);
  for (const bank of curtainBanks) {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: {value: 0}, uStrength: {value: bank.share / .60} },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          float horizontal = exp(-pow((vUv.x - .5) * 5.4, 2.0));
          float height = vUv.y * 2.5;
          float movingEdge = .16 + .14 * sin(vUv.x * 39.0 - uTime * .39)
            + .08 * cos(vUv.x * 71.0 + uTime * .31);
          float veil = exp(-height * (4.2 - movingEdge * 2.8));
          float alpha = horizontal * veil * smoothstep(0.0, .06, height)
            * (1.0 - smoothstep(.66, 1.0, vUv.y)) * (.18 + .1 * movingEdge) * uStrength;
          gl_FragColor = vec4(.39, .47, .55, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const plane = new THREE.Mesh(geometry, material);
    plane.position.set(bank.center[0], 1.25, bank.center[1]);
    plane.scale.set(bank.spread[0] * 4.7, 2.5, 1);
    plane.renderOrder = 2;
    mesh.add(plane);
    materials.push(material);
  }
  return {
    mesh,
    setTime(time) { for (const material of materials) material.uniforms.uTime.value = time; },
    dispose() {
      geometry.dispose();
      for (const material of materials) material.dispose();
    }
  };
}

export function createCurtainSpray({ count, locations, speeds, seeds }) {
  const random = seeded(118620);
  const elements = count * 3;
  const falls = new Float32Array(elements * 4);
  const arcs = new Float32Array(elements * 4);

  for (let drop = 0; drop < count; drop++) {
    for (let point = 0; point < 3; point++) {
      const index = (drop * 3 + point) * 4;
      const angle = random() * TAU;
      const speed = .24 + random() * .68;
      falls.set([locations[drop * 3], locations[drop * 3 + 1], locations[drop * 3 + 2], speeds[drop * 2]], index);
      arcs.set([Math.cos(angle) * speed, Math.sin(angle) * speed, .8 + random() * 1.12, seeds[drop]], index);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(elements * 3), 3));
  geometry.setAttribute("aFall", new THREE.BufferAttribute(falls, 4));
  geometry.setAttribute("aArc", new THREE.BufferAttribute(arcs, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: {value: 0}, uIntensity: {value: .85} },
    vertexShader: /* glsl */ `
      attribute vec4 aFall;
      attribute vec4 aArc;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        float age = fract(aFall.z + uTime * aFall.w) / aFall.w;
        float height = aArc.z * age - 5.9 * age * age;
        float impactX = aFall.x + .075 * sin(aArc.w * 18.0 + (uTime - age) * .8);
        vAlpha = 0.0;
        if (height <= .0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 1.0;
          return;
        }
        vec3 point = vec3(impactX + aArc.x * age, height + .012, aFall.y + aArc.y * age);
        vec4 projected = modelViewMatrix * vec4(point, 1.0);
        vAlpha = (1.0 - clamp(age * 2.8, 0.0, 1.0)) * exp(projected.z * .014);
        gl_Position = projectionMatrix * projected;
        gl_PointSize = clamp(57.0 / max(1.0, -projected.z), 1.0, 2.4);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      varying float vAlpha;
      void main() {
        float shape = 1.0 - smoothstep(.12, .51, length(gl_PointCoord - .5));
        gl_FragColor = vec4(.70, .75, .80, shape * vAlpha * uIntensity * .77);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, material, dispose() { geometry.dispose(); material.dispose(); } };
}
