import * as THREE from "../vendor/three/three.module.min.js";
import { seeded } from "./math.js?v=5";

const vertex = /* glsl */ `
  attribute vec4 aDrop;
  attribute vec4 aShape;
  uniform vec2 uViewport;
  varying vec2 vLocal;
  varying vec2 vCenter;
  varying vec2 vRadii;
  varying vec4 vShape;
  void main() {
    vLocal = position.xy;
    vCenter = aDrop.xy;
    vRadii = aDrop.zw / uViewport;
    vShape = aShape;
    vec2 warped = vec2(position.x + position.y * aShape.x, position.y);
    vec2 at = vCenter + warped * vRadii;
    gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uViewport;
  uniform float uLight,uWetness;
  varying vec2 vLocal;
  varying vec2 vCenter;
  varying vec2 vRadii;
  varying vec4 vShape;
  void main() {
    vec2 p = vLocal;
    p.x /= 1.0 + p.y * vShape.y;
    float d = length(p);
    float damp = mix(.09*smoothstep(.74,.96,vShape.w),1.0,uWetness);
    if (d > 1.14 || damp < .004) discard;
    float blur = clamp(0.7 / max(vRadii.x * uViewport.x, 1.0), .045, .29);
    float mask = 1.0 - smoothstep(1.0 - blur, 1.0 + blur, d);
    vec2 at = vCenter + vec2(vLocal.x + vLocal.y * vShape.x, vLocal.y) * vRadii;
    vec3 outside = texture2D(uScene, at).rgb;
    // Curved drop acts as a convex lens. Its off-axis view is inverted and
    // changes continuously with whatever the mirrored rain scene renders.
    float elevation = sqrt(max(.0, 1.0 - min(d*d, 1.0)));
    vec2 bent = vCenter - p * (.021 + vRadii * 1.15) * (.52 + elevation * .48);
    vec3 through = texture2D(uScene, clamp(bent, .002, .998)).rgb;
    vec2 n = normalize(p + vec2(.0001, .0001));
    float rim = smoothstep(.48, .94, d);
    float darkArc = rim * smoothstep(-.35, .74, dot(n, vec2(.70, .71)));
    float specular = pow(max(0.0, dot(n, vec2(-.59, .81))), 8.0)
      * exp(-pow((d - .70) * 8.0, 2.0));
    float secondary = pow(max(0.0, dot(n, vec2(.55, -.835))), 5.0)
      * exp(-pow((d - .87) * 12.0, 2.0));
    vec3 light = vec3(.57, .67, .74) * uLight * (.52 + vShape.w * .48);
    vec3 bead = mix(outside, through, .83) * (.93 - darkArc * .75)
      + light * (specular * .36 + secondary * .115);
    float halo = (1.0 - smoothstep(.97, 1.13, d)) * (1.0 - mask) * .34;
    gl_FragColor = vec4(mix(outside * .46, bead, mask), (mask + halo) * vShape.z * damp);
    #include <colorspace_fragment>
  }
`;

export class WetGlass {
  constructor(compact, halfFloat) {
    this.compact = compact;
    this.random = seeded(65708);
    this.beads = [];
    this.trails = [];
    this.capacity = compact ? 350 : 680;
    this.target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, type: halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.camera.position.z = 1;
    this.scene = new THREE.Scene();

    const backdropGeometry = new THREE.PlaneGeometry(2, 2);
    const backdropMaterial = new THREE.MeshBasicMaterial({ map: this.target.texture, toneMapped: false, depthTest: false });
    this.backdrop = new THREE.Mesh(backdropGeometry, backdropMaterial);
    this.scene.add(this.backdrop);

    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute("position", new THREE.Float32BufferAttribute([
      -1.15, -1.15, 0, 1.15, -1.15, 0, -1.15, 1.15, 0, 1.15, 1.15, 0
    ], 3));
    this.geometry.setIndex([0, 1, 2, 1, 3, 2]);
    this.positions = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shapes = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("aDrop", this.positions);
    this.geometry.setAttribute("aShape", this.shapes);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: this.target.texture },
        uViewport: { value: new THREE.Vector2(1, 1) },
        uLight: { value: 1 },
        uWetness: { value: 1 }
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      depthTest: false
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.scene.add(this.mesh);
  }

  resize(width, height, ratio) {
    this.width = width;
    this.height = height;
    this.material.uniforms.uViewport.value.set(width, height);
    this.target.setSize(Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio)));
    if (!this.beads.length) {
      const count = this.compact ? 205 : 460;
      this.beads = Array.from({ length: count }, (_, i) => this.bead(i < (this.compact ? 8 : 19), true));
    }
  }

  bead(runner = false, initial = false) {
    const random = this.random;
    const side = random() < .53 ? -1 : 1;
    const x = .5 + side * (.49 * Math.pow(random(), .83));
    const y = initial ? random() : runner ? 1.04 : random();
    const radius = runner ? 4.4 + random() * 6.1 : .85 + Math.pow(random(), 2.15) * 5.6;
    return {
      x, y, radius, runner, speed: runner ? 17 + 47 * random() : 0,
      shape: random() * 2 - 1, polish: random(), trailAt: y,
      age: initial ? 1 : 0
    };
  }

  step(dt, intensity) {
    const width = this.width;
    const height = this.height;
    const strength = .54 + intensity * .72;
    for (const trail of this.trails) trail.life -= dt;
    this.trails = this.trails.filter(trail => trail.life > 0);
    for (let i = 0; i < this.beads.length; i++) {
      const drop = this.beads[i];
      drop.age += dt;
      if (!drop.runner) continue;
      const previousY = drop.y;
      drop.speed = Math.min(116, drop.speed + dt * (22 + drop.radius * 2));
      drop.y -= drop.speed * dt * strength / height;
      drop.x += Math.sin(drop.y * 13 + drop.shape * 6) * dt * 2.4 / width;
      if ((drop.trailAt - drop.y) * height > 9 && drop.age > .3) {
        this.trails.push({
          x: drop.x, y: (drop.trailAt + drop.y) * .5,
          radius: drop.radius * .19, length: Math.min(18, (drop.trailAt - drop.y) * height * .63),
          life: 1.75 + drop.polish * 2
        });
        drop.trailAt = drop.y;
        drop.radius *= .996;
      }
      for (let j = 0; j < this.beads.length; j++) {
        const wet = this.beads[j];
        if (wet.runner || wet.age < .45) continue;
        const dx = (wet.x - drop.x) * width;
        const dy = (wet.y - THREE.MathUtils.clamp(wet.y, drop.y, previousY)) * height;
        const reach = (drop.radius + wet.radius) * .62;
        if (dx * dx + dy * dy > reach * reach) continue;
        drop.radius = Math.min(13, Math.sqrt(drop.radius ** 2 + wet.radius ** 2 * .72));
        drop.x += dx * .12 / width;
        drop.speed = Math.min(116, drop.speed + 9);
        this.beads[j] = this.bead();
      }
      if (drop.y < -.05) this.beads[i] = this.bead(true);
    }
  }

  render(renderer, scene, camera, dt, intensity) {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.compose(renderer, dt, intensity);
  }

  compose(renderer, dt, intensity) {
    if (dt > 0 && this.material.uniforms.uWetness.value > .04) this.step(dt, intensity);
    let index = 0;
    const place = (x, y, radius, height, tilt, taper, opacity, polish) => {
      if (index === this.capacity) return;
      this.positions.setXYZW(index, x, y, radius, height);
      this.shapes.setXYZW(index, tilt, taper, opacity, polish);
      index += 1;
    };
    for (const drop of this.beads) {
      place(drop.x, drop.y, drop.radius, drop.radius * (drop.runner ? 1.25 + drop.speed * .006 : 1 + drop.shape * .17),
        drop.shape * .19, drop.runner ? -.29 : drop.shape * .13,
        Math.min(1, drop.age * 1.25) * (drop.runner ? .96 : .77 + drop.polish * .20), drop.polish);
    }
    for (const trail of this.trails.slice(-145)) {
      place(trail.x, trail.y, trail.radius, trail.length, .06, -.23, Math.min(.36, trail.life * .155), .25);
    }
    this.geometry.instanceCount = index;
    this.positions.needsUpdate = true;
    this.shapes.needsUpdate = true;
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.target.dispose();
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
