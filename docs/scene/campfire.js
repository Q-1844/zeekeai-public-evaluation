import * as THREE from "../vendor/three/three.module.min.js";
import { seeded, TAU } from "./math.js?v=4";

const flameVertex = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const flameFragment = /* glsl */ `
  uniform float uTime;
  uniform mat4 uWorldToVolume;
  uniform float uFlameHeat;
  varying vec3 vLocal;

  float hash(vec3 p) {
    p = fract(p * vec3(.1031, .11369, .13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 lower = vec4(hash(i), hash(i + vec3(1,0,0)), hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)));
    vec4 upper = vec4(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)));
    vec4 layer = mix(lower, upper, f.z);
    return mix(mix(layer.x, layer.y, f.x), mix(layer.z, layer.w, f.x), f.y);
  }
  float turbulence(vec3 p) {
    return .59 * noise(p) + .27 * noise(p * 2.07 + .8) + .14 * noise(p * 4.19 - 3.2);
  }

  void main() {
    vec3 ro = (uWorldToVolume * vec4(cameraPosition,1.0)).xyz;
    vec3 ray = normalize(vLocal - ro);
    vec3 inv = 1.0 / (sign(ray + 1e-8) * max(abs(ray), vec3(1e-6)));
    vec3 a = (vec3(-1.24, .13, -1.24) - ro) * inv;
    vec3 b = (vec3(1.24, 2.81, 1.24) - ro) * inv;
    vec3 lo = min(a, b), hi = max(a, b);
    float start = max(0.0, max(lo.x, max(lo.y, lo.z)));
    float end = min(hi.x, min(hi.y, hi.z));
    if (end <= start) discard;
    float stepLength = (end - start) / 27.0;
    vec3 em = vec3(0);
    float remaining = 1.0;
    for (int i = 0; i < 27; i++) {
      vec3 p = ro + ray * (start + stepLength * (float(i) + .5));
      float y = clamp((p.y - .14) / 2.67, 0.0, 1.0);
      vec3 field = p * vec3(2.0, 1.9, 2.0) - vec3(.13, 2.55, -.20) * uTime;
      vec2 curl = vec2(noise(field * .73 + 1.7), noise(field * .67 - 4.5)) - .5;
      vec2 radial = p.xz - curl * (.5 + y * 1.10) - vec2(.32, .12) * y * y;
      float noiseFold = turbulence(field + vec3(radial.x, 0, radial.y));
      float radius = mix(.75, .05, pow(y, .70));
      float body = radius - length(radial * vec2(.93, 1.16)) + (noiseFold - .53) * (.62 + y * 1.12);
      float root = smoothstep(.0, .065, y);
      float tip = 1.0 - smoothstep(.53, 1.0, y);
      float density = smoothstep(-.085, .22, body) * root * tip;
      float heat = clamp(.36 + .62 * density - y * .50 + (noiseFold - .5) * .34, .0, 1.0);
      vec3 warm = mix(vec3(.79, .078, .012), vec3(1.0, .49, .095), smoothstep(.22, .66, heat));
      warm = mix(warm, vec3(1.0, .86, .56), smoothstep(.70, .96, heat));
      float opacity = 1.0 - exp(-density * stepLength * 2.15);
      em += warm * opacity * remaining;
      remaining *= 1.0 - opacity * .83;
    }
    if (max(em.r, max(em.g, em.b)) < .008) discard;
    gl_FragColor = vec4(em * uFlameHeat, 1.0);
    #include <colorspace_fragment>
  }
`;

const emberVertex = /* glsl */ `
  attribute vec4 aFlight;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vHeat;
  void main() {
    float age = fract(aFlight.x + uTime * aFlight.y);
    vec3 p = position;
    p.xz += vec2(sin(aFlight.z + age * 5.0) * .25 + age * age * .88, cos(aFlight.z * .6 + age * 3.0) * .34) * age;
    p.y += age * aFlight.w;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = max(1.0, 72.0 / max(1.0, -view.z) * uPixelRatio * (1.0 - age * .56));
    vHeat = smoothstep(.02, .14, age) * (1.0 - smoothstep(.49, .96, age));
  }
`;

const emberFragment = /* glsl */ `
  varying float vHeat;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.0;
    float glow = exp(-d * d * 5.3) * (1.0 - smoothstep(.57, 1.0, d));
    gl_FragColor = vec4(1.0, .43, .11, glow * vHeat * .83);
    #include <colorspace_fragment>
  }
`;

export function createFireVolume() {
  const geometry = new THREE.BoxGeometry(2.48, 2.68, 2.48);
  geometry.translate(0, 1.47, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: {uTime:{value:0},uWorldToVolume:{value:new THREE.Matrix4()},uFlameHeat:{value:1}},
    vertexShader: flameVertex, fragmentShader: flameFragment,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Mesh(geometry,material);
  mesh.renderOrder=3;
  return {
    mesh,
    update(time,heat=1) {
      mesh.updateWorldMatrix(true,false);
      material.uniforms.uWorldToVolume.value.copy(mesh.matrixWorld).invert();
      material.uniforms.uTime.value=time;
      material.uniforms.uFlameHeat.value=heat;
    },
    dispose(){ geometry.dispose(); material.dispose(); }
  };
}

export function fireFlicker(time) {
  return .82 + Math.sin(time * 5.7) * .105 + Math.sin(time * 11.6 + .8) * .068;
}

export function createCampfire(compact) {
  const group = new THREE.Group();
  group.visible = false;
  const random = seeded(18373);
  const stone = new THREE.IcosahedronGeometry(1, 1);
  const wood = new THREE.CylinderGeometry(.11, .14, 1.36, 7);
  const basalt = new THREE.MeshLambertMaterial({ color: 0x252829 });
  const charcoal = new THREE.MeshLambertMaterial({ color: 0x30221b });
  for (let index = 0; index < 13; index++) {
    const angle = index / 13 * TAU + random() * .23;
    const radius = .77 + random() * .46;
    const rock = new THREE.Mesh(stone, basalt);
    rock.position.set(Math.cos(angle) * radius, .05 + random() * .075, Math.sin(angle) * radius);
    rock.scale.set(.30 + random() * .30, .09 + random() * .17, .28 + random() * .24);
    rock.rotation.y = angle;
    group.add(rock);
  }
  for (const angle of [.36, 1.8, 2.92]) {
    const log = new THREE.Mesh(wood, charcoal);
    log.position.y = .24;
    log.rotation.set(0, angle, 1.34, "YXZ");
    group.add(log);
  }
  const lamp = new THREE.PointLight(0xff9e56, 9, 5.5, 2);
  lamp.position.set(.04, .55, -.04);
  group.add(lamp, new THREE.AmbientLight(0x7a8085, .42));

  const flame = createFireVolume();
  group.add(flame.mesh);

  const count = compact ? 46 : 76;
  const particles = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const flight = new Float32Array(count * 4);
  for (let index = 0; index < count; index++) {
    const x = (random() - .5) * .94, z = (random() - .5) * .70;
    positions.set([x, .40 + random() * .6, z], index * 3);
    flight.set([random(), .33 + random() * .41, random() * TAU, 1.4 + random() * 2.9], index * 4);
  }
  particles.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particles.setAttribute("aFlight", new THREE.BufferAttribute(flight, 4));
  const ember = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    vertexShader: emberVertex, fragmentShader: emberFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const sparks = new THREE.Points(particles, ember);
  sparks.frustumCulled = false;
  sparks.renderOrder = 4;
  group.add(sparks);
  return {
    group,
    update(time, ratio) {
      flame.update(time);
      ember.uniforms.uTime.value = time;
      ember.uniforms.uPixelRatio.value = ratio;
      lamp.intensity = 10 * fireFlicker(time);
    },
    dispose() {
      flame.dispose();
      for (const resource of [stone, wood, basalt, charcoal, particles, ember]) resource.dispose();
    }
  };
}
