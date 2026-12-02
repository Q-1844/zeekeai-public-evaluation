import * as THREE from "../vendor/three/three.module.min.js";
import { createRainVolume, createRipples } from "./rain-volume.js?v=6";
import { createWater } from "./water.js?v=6";
import { createSky, createMist } from "./sky.js?v=6";
import { createCurtainHaze, createCurtainSpray } from "./curtain-light.js?v=6";
import { WetGlass } from "./wet-glass.js?v=5";
import { clamp } from "./math.js?v=5";

export class WebGLWorld {
  constructor(root, compact, onLost) {
    this.compact = compact;
    this.intensity = .85;
    this.glassEnabled = true;
    this.renderScale = 1;
    this.modes = new Map();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, alpha: false,
      powerPreference: compact ? "low-power" : "high-performance"
    });
    this.renderer.debug.checkShaderErrors = true;
    this.renderer.debug.onShaderError = () => { throw new Error("Atmosphere shader could not compile"); };
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x080e16);
    this.renderer.domElement.className = "webgl-rain";
    this.renderer.domElement.setAttribute("aria-hidden", "true");

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080e16);
    this.camera = new THREE.PerspectiveCamera(42, 1, .08, 640);
    this.camera.position.set(0, 5.8, 18.6);
    this.look = new THREE.Vector3(0, 4, -12);
    this.desired = new THREE.Vector3();
    this.camera.lookAt(this.look);
    const halfFloat = this.renderer.extensions.has("EXT_color_buffer_float");
    this.water = createWater(compact, halfFloat);
    this.glass = new WetGlass(compact, halfFloat);
    this.sky = createSky();
    this.scene.add(this.sky.mesh, this.water.mesh);

    this.renderer.domElement.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      onLost();
    }, {once: true});
    root.append(this.renderer.domElement);
  }

  setMode(mode) {
    if (mode === this.mode) return;
    const curtain = mode === "curtain";
    if (!this.modes.has(mode)) {
      const rain = createRainVolume(this.compact, curtain);
      const ripples = createRipples(rain.data, this.compact, curtain);
      const parts = [rain, ripples];
      const air = curtain ? createCurtainHaze() : createMist();
      if (curtain) parts.push(createCurtainSpray(ripples.data));
      const group = new THREE.Group();
      for (const part of [...parts, air]) group.add(part.mesh);
      this.modes.set(mode, { group, parts, air });
    }
    if (this.active) this.scene.remove(this.active.group);
    this.active = this.modes.get(mode);
    this.mode = mode;
    this.scene.add(this.active.group);
    this.water.material.uniforms.uCurtain.value = Number(curtain);
    this.sky.material.uniforms.uCurtain.value = Number(curtain);
    this.glass.material.uniforms.uLight.value = curtain ? .58 : 1;
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.fov = width < 620 ? 49 : 42;
    this.camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio || 1, this.compact ? 1 : 1.3, Math.sqrt(1530000 / (width * height))) * this.renderScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.water.resize(width * this.renderScale, height * this.renderScale);
    this.glass.resize(width, height, ratio * (this.compact ? .9 : 1));
  }

  reduceResolution(width, height) {
    if (this.renderScale <= .60) return false;
    this.renderScale = this.renderScale === 1 ? .78 : .60;
    this.resize(width, height);
    return true;
  }

  setIntensity(value) {
    this.intensity = clamp(value, .22, 1.2);
  }

  render(time, x = 0, y = 0, delta = .033, instant = false) {
    const curtain = this.mode === "curtain";
    // The wet glass stays on the same screen plane. Only the view through it
    // changes, framing the lower edge of the curtain and the water together.
    this.desired.set(x * 1.25 + (curtain ? -1.7 : 0), 5.8 + y * .42, 18.6);
    if (instant) this.camera.position.copy(this.desired);
    else this.camera.position.lerp(this.desired, 1 - Math.exp(-delta * 2.2));
    this.look.set(x * .30 + (curtain ? .1 : 0), 4 + y * .24 - (curtain ? .22 : 0), -12);
    this.camera.lookAt(this.look);

    this.water.material.uniforms.uTime.value = time;
    this.water.material.uniforms.uIntensity.value = this.intensity;
    for (const part of this.active.parts) {
      part.material.uniforms.uTime.value = time;
      part.material.uniforms.uIntensity.value = this.intensity;
    }
    if (curtain) this.active.air.setTime(time);
    else this.active.air.material.uniforms.uTime.value = time;

    if (this.glassEnabled) {
      this.glass.render(this.renderer, this.scene, this.camera, instant ? 0 : delta, this.intensity, x, y);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    for (const { parts, air } of this.modes.values()) {
      for (const part of parts) part.dispose();
      air.dispose();
    }
    this.water.dispose();
    this.sky.dispose();
    this.glass.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
