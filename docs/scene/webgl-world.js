import * as THREE from "../vendor/three/three.module.min.js";
import { createRainVolume, createRipples } from "./rain-volume.js?v=7";
import { createWater } from "./water.js?v=7";
import { createSky, createMist } from "./sky.js?v=7";
import { createCurtainHaze, createCurtainSpray } from "./curtain-light.js?v=7";
import { heartPosition, heartRunoff, heartTurn } from "./curtain-data.js?v=7";
import { WetGlass } from "./wet-glass.js?v=7";
import { clamp } from "./math.js?v=5";

export class WebGLWorld {
  constructor(root, compact, onLost) {
    this.compact = compact;
    this.intensity = .85;
    this.renderScale = 1;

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
    this.camera.lookAt(.45, 4.05, -12);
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

  makeWide() {
    const rain = createRainVolume(this.compact);
    const ripples = createRipples(rain.data, this.compact);
    const air = createMist();
    const group = new THREE.Group();
    group.add(rain.mesh, ripples.mesh, air.mesh);
    return { group, rain, ripples, parts: [rain, ripples, air] };
  }

  makeHeart() {
    const rain = createRainVolume(this.compact, true);
    const runoff = heartRunoff(rain.data, this.compact);
    const falling = createRainVolume(this.compact, true, runoff.rain);
    const ripples = createRipples(runoff.impacts, this.compact, true);
    ripples.material.uniforms.uSpin.value = heartTurn;
    const spray = createCurtainSpray(ripples.data);
    const haze = createCurtainHaze();
    const group = new THREE.Group();
    const turning = new THREE.Group();
    turning.position.set(heartPosition[0], 0, heartPosition[1]);
    turning.add(rain.mesh, falling.mesh, ripples.mesh, spray.mesh);
    group.add(turning, haze.mesh);
    return { group, turning, parts: [rain, falling, ripples, spray, haze] };
  }

  setMode(mode) {
    if (mode === this.mode) return;
    const heartVisible = mode !== "wide";
    const wideVisible = mode !== "curtain";
    if (heartVisible && !this.heart) {
      this.heart = this.makeHeart();
      this.scene.add(this.heart.group);
    }
    if (wideVisible && !this.wide) {
      this.wide = this.makeWide();
      this.scene.add(this.wide.group);
    }
    if (this.heart) this.heart.group.visible = heartVisible;
    if (this.wide) {
      this.wide.group.visible = wideVisible;
      this.wide.rain.material.uniforms.uIntensityScale.value = mode === "mixed" ? .45 : 1;
    }
    this.mode = mode;
    const atmosphere = mode === "mixed" ? .64 : Number(heartVisible);
    this.sky.material.uniforms.uCurtain.value = atmosphere;
    this.water.material.uniforms.uCurtain.value = atmosphere;
    this.glass.material.uniforms.uLight.value = mode === "wide" ? .87 : .72;
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    const portrait = width / height < 1;
    this.camera.fov = portrait ? 54 : 42;
    this.camera.position.z = portrait ? 18.6 + Math.min(12, (height / width - 1) * 12) : 18.6;
    this.camera.lookAt(.45, 4.05, -12);
    this.camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio || 1, this.compact ? 1 : 1.3, Math.sqrt(1530000 / (width * height))) * this.renderScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.water.resize(width * this.renderScale, height * this.renderScale);
    this.glass.resize(width, height, ratio);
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

  render(time, delta = .033, instant = false) {
    this.water.material.uniforms.uTime.value = time;
    this.water.material.uniforms.uIntensity.value = this.intensity;
    if (this.heart?.group.visible) this.heart.turning.rotation.y = time * heartTurn + .14;
    for (const weather of [this.wide, this.heart]) {
      if (!weather?.group.visible) continue;
      for (const part of weather.parts) {
        const { uTime, uIntensity } = part.material.uniforms;
        uTime.value = time;
        if (uIntensity) uIntensity.value = this.intensity;
      }
    }
    this.glass.render(this.renderer, this.scene, this.camera, instant ? 0 : delta, this.intensity);
  }

  dispose() {
    for (const weather of [this.wide, this.heart]) {
      if (!weather) continue;
      for (const part of weather.parts) part.dispose();
    }
    this.water.dispose();
    this.sky.dispose();
    this.glass.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
