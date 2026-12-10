import * as THREE from "../../../vendor/three/three.module.min.js";
import { seeded } from "../../math.js?v=4";

export const shoreLevel = .189;
const approach = [-1.68, .36];
export const shoreTrail = [
  [-3.38, .12], [-5.18, -1.00], [-6.67, -3.24], [-8.38, -5.05], [-10.48, -6.27]
];
const stones = [approach, ...shoreTrail, [-11.30, -6.72], [-11.72, -6.92]];
const halfWidth = [1.00, 1.00, 1.09, .99, 1.01, 1.16, .73, .41];

function ribbon() {
  const path = stones.map(([x, z]) => new THREE.Vector2(x, z));
  const side = path.map((point, i) => {
    const a = point.clone().sub(path[Math.max(i - 1, 0)]);
    const b = path[Math.min(i + 1, path.length - 1)].clone().sub(point);
    const direction = a.normalize().add(b.normalize()).normalize();
    return new THREE.Vector2(-direction.y, direction.x);
  });
  const vertices = [], triangles = [];
  const strip = [-1.47, -1.12, -.77, -.59, 0, .59, .77, 1.12, 1.47];
  const levels = [-.22, .018, .158, shoreLevel, shoreLevel, shoreLevel, .158, .018, -.22];
  const random = seeded(19526);
  let row = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const steps = Math.ceil(path[i].distanceTo(path[i + 1]) * 4);
    for (let step = i ? 1 : 0; step <= steps; step++) {
      const t = step / steps;
      const center = path[i].clone().lerp(path[i + 1], t);
      const normal = side[i].clone().lerp(side[i + 1], t).normalize();
      const width = THREE.MathUtils.lerp(halfWidth[i], halfWidth[i + 1], t);
      const end = i === path.length - 2 ? t * .32 : 0;
      const join = i === 0 ? Math.max(0, .61 - t) * .045 : 0;
      for (let column = 0; column < strip.length; column++) {
        const n = strip[column];
        const edge = Math.max(0, Math.abs(n) - .5);
        const offset = n * width * (1 + (random() - .5) * .24 * edge);
        vertices.push(center.x + normal.x * offset,
          levels[column] + (random() - .5) * .13 * edge - end - join,
          center.y + normal.y * offset);
        if (row && column) {
          const current = row * strip.length + column;
          const above = current - strip.length;
          triangles.push(above - 1, above, current - 1, above, current, current - 1);
        }
      }
      row++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
}

function shoreMaterial(light, tint, texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLamp: { value: light },
      uTint: { value: new THREE.Color(tint) },
      uGrain: { value: new THREE.Vector3(...texture) }
    },
    vertexShader: /* glsl */ `
      varying vec3 p, n;
      void main() {
        vec4 node = vec4(position, 1.);
        vec3 norm = normal;
        #ifdef USE_INSTANCING
          node = instanceMatrix * node;
          norm = mat3(instanceMatrix) * norm;
        #endif
        vec4 world = modelMatrix * node;
        p = world.xyz;
        n = normalize(mat3(modelMatrix) * norm);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 p, n;
      uniform vec3 uLamp, uTint, uGrain;
      float hash(vec3 cell) {
        return fract(sin(dot(cell, vec3(12.99,78.23,31.41))) * 43758.55);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3. - 2.*f);
        return mix(mix(hash(vec3(i,7.)), hash(vec3(i+vec2(1.,0.),7.)), f.x),
          mix(hash(vec3(i+vec2(0.,1.),7.)), hash(vec3(i+1.,7.)), f.x), f.y);
      }
      void main() {
        vec3 normal = normalize(n);
        vec3 eye = normalize(cameraPosition - p);
        vec3 direction = normalize(vec3(.29,.79,.47));
        float warp = noise(p.xz * 1.9);
        vec2 grain = vec2(p.x*.71 + p.z*.46 + p.y*.27, p.z*.84 - p.x*.38 + p.y*.79);
        float seams = sin(dot(p,uGrain) * .63 + warp * 11.);
        float flecks = noise(grain * vec2(uGrain.x * .44,uGrain.z * .30));
        float mineral = .75 + .26 * flecks + .13 * hash(floor(p * vec3(65.,71.,63.)));
        float wet = .62 + .34 * noise(grain * 4.8 + warp * 1.5);
        wet *= .96 + .04 * seams;
        float key = .39 + .55 * max(0.,dot(normal,direction));
        float edge = pow(1. - max(0.,dot(eye,normal)), 3.);
        float shine = pow(max(0.,dot(reflect(-direction,normal),eye)), 19.);
        vec3 reach = uLamp - p;
        float lamp = exp(-.76 * dot(reach,reach)) * (.21 + .79 * max(0.,dot(normal,normalize(reach))));
        vec3 base = uTint * wet * mineral * key;
        base += vec3(.034,.053,.060) * (edge*.27 + shine*.30) * wet;
        base += vec3(.17,.077,.028) * lamp * mineral;
        gl_FragColor = vec4(base, 1.);
        #include <colorspace_fragment>
      }`
  });
}

function addCobbles(group, material) {
  const random = seeded(73877);
  const stone = new THREE.IcosahedronGeometry(1, 1);
  const count = 92;
  const pieces = new THREE.InstancedMesh(stone, material, count);
  const instance = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const section = i % (stones.length - 1);
    const a = stones[section], b = stones[section + 1];
    const t = random(), side = (i % 2 ? -1 : 1) * (.67 + random() * .63);
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const size = .08 + random() ** 2 * .32;
    instance.position.set(
      THREE.MathUtils.lerp(a[0], b[0], t) - Math.sin(angle) * side,
      .144 - .24 * Math.max(0, Math.abs(side) - .68),
      THREE.MathUtils.lerp(a[1], b[1], t) + Math.cos(angle) * side
    );
    instance.rotation.set(random() * .38, random() * Math.PI, random() * .29);
    instance.scale.set(size * 1.27, size * .37, size);
    instance.updateMatrix();
    pieces.setMatrixAt(i, instance.matrix);
  }
  pieces.computeBoundingSphere();
  group.add(pieces);
}

function addReeds(group) {
  const random = seeded(627750);
  const blades = [];
  const colors = [];
  const tint = new THREE.Color();
  for (const [x, z, radius] of [[-2.79,.94,.23],[-3.69,-.92,.39],[-5.42,-2.17,.36],
    [-6.16,-3.23,.35],[-7.46,-2.94,.43],[-9.42,-4.83,.51],[-10.83,-5.49,.33],[-10.94,-7.66,.39]]) {
    for (let i = 0; i < 20; i++) {
      const a = random() * 2 * Math.PI, r = radius * Math.sqrt(random());
      const bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r;
      const h = .19 + random() * .53, lean = .09 + h * .42;
      const dx = Math.cos(a) * lean, dz = Math.sin(a) * lean, width = .032 + random() * .026;
      blades.push(bx - width,.027,bz, bx + width,.027,bz, bx + dx*.29,h*.62,bz + dz*.37,
        bx + width,.027,bz,bx + dx*.29,h*.62,bz + dz*.37,
        bx + dx*.38,h*.69,bz + dz*.46,
        bx + dx*.29,h*.62,bz + dz*.37,bx + dx*.38,h*.69,bz + dz*.46,
        bx + dx,h,bz + dz);
      tint.set(0x3e5143).multiplyScalar(.55 + random() * .54);
      for (const shade of [.41,.45,.83,.45,.83,.87,.83,.87,1.12]) {
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(blades, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(geometry, material));
}

function addRainGauge(group, timber, metal) {
  const station = new THREE.Group();
  station.position.set(-11.83, 0, -6.39);
  station.rotation.y = -.40;
  const pane = new THREE.MeshBasicMaterial({ color: 0xc58b56 });
  function place(geometry, material, x, y, z) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    station.add(part);
    return part;
  }
  const box = (w, h, d, material, x, y, z) =>
    place(new THREE.BoxGeometry(w,h,d), material,x,y,z);
  const profile = (top, bottom, height, material, x, y, z, sides = 12) =>
    place(new THREE.CylinderGeometry(top,bottom,height,sides),material,x,y,z);
  box(.37,.22,.42,timber,0,.19,0);
  box(.16,1.75,.18,timber,0,.98,0).rotation.z = -.027;
  box(.53,.082,.104,timber,.16,1.73,.012);
  box(.074,.44,.071,timber,.18,1.55,.017).rotation.z = -.65;
  profile(.027,.027,.15,metal,.37,1.62,.02,8);
  profile(.058,.215,.085,metal,.37,1.513,.02);
  profile(.11,.105,.225,pane,.37,1.37,.02);
  profile(.123,.144,.059,metal,.37,1.23,.02);
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) * Math.PI / 2;
    profile(.015,.014,.258,metal,.37 + Math.cos(a)*.115,1.37,.02 + Math.sin(a)*.115,6);
  }
  box(.075,.63,.074,metal,-.24,.41,-.24);
  profile(.13,.068,.15,metal,-.24,.804,-.24);
  profile(.123,.123,.014,timber,-.24,.883,-.24);
  group.add(station);
}

export function makeShoreWalk(light) {
  const group = new THREE.Group();
  const stone = shoreMaterial(light, 0x303b3e, [14,53,20]);
  const timber = shoreMaterial(light, 0x594a39, [52,5,36]);
  const metal = shoreMaterial(light, 0x726858, [17,26,19]);
  group.add(new THREE.Mesh(ribbon(), stone));
  addCobbles(group, stone);
  addReeds(group);
  addRainGauge(group, timber, metal);
  return {
    group,
    dispose() {
      const materials = new Set();
      group.traverse(object => {
        if (object.isMesh) {
          object.geometry.dispose();
          materials.add(object.material);
        }
      });
      for (const material of materials) material.dispose();
    }
  };
}
