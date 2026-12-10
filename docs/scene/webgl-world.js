import * as THREE from "../vendor/three/three.module.min.js";
import { createRainVolume, createRipples } from "./rain-volume.js?v=11";
import { createWater } from "./water.js?v=12";
import { createSky, createMist } from "./sky.js?v=10";
import { createCurtainHaze, createCurtainSpray } from "./curtain-light.js?v=11";
import { heartPosition } from "./curtain-data.js?v=11";
import { WetGlass } from "./wet-glass.js?v=10";
import { PanelOptics } from "./panel-optics.js?v=8";
import { clamp } from "./math.js?v=5";
import { Inhabitants } from "./actors/inhabitants.js?v=2";
import { ObserverCamera } from "./observer-camera.js?v=1";
import { DEFAULT_TUNING } from "./rain-tuning.js?v=1";
import { EnvironmentWorld } from "./environment-world.js?v=1";
import { createCampfire, fireFlicker } from "./campfire.js?v=10";
import { DEFAULT_PROJECTION, lightWeights, paintTextMask, viewSetup } from "./projection-mask.js?v=11";

export class WebGLWorld {
  constructor(root, compact, onLost) {
    this.compact = compact;
    this.intensity = { heart: 1.08, wide: .59 };
    this.renderScale = 1;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, alpha: false,
      powerPreference: compact ? "low-power" : "high-performance"
    });
    this.renderer.debug.checkShaderErrors = true;
    this.renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      const report = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)];
      throw new Error(report.filter(Boolean).join(" ") || "Atmosphere shader could not compile");
    };
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x080e16);
    this.renderer.domElement.className = "webgl-rain";
    this.renderer.domElement.setAttribute("aria-hidden", "true");

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080e16);
    this.camera = new THREE.PerspectiveCamera(42, 1, .08, 640);
    this.observer = new ObserverCamera(this.camera);

    const halfFloat = this.renderer.extensions.has("EXT_color_buffer_float");
    this.water = createWater(compact, halfFloat);
    this.glass = new WetGlass(compact, halfFloat);
    this.sky = createSky();
    this.environment = new EnvironmentWorld();
    this.optics = new PanelOptics(this.glass.target.texture);
    this.glass.scene.add(this.optics.mesh);
    this.wide = this.makeWide();
    this.heart = this.makeHeart();
    this.fire = createCampfire(compact);
    this.inhabitants = new Inhabitants(compact);
    this.maskCanvas = document.createElement("canvas");
    this.maskCanvas.width = 768;
    this.maskCanvas.height = 192;
    this.mask = new THREE.CanvasTexture(this.maskCanvas);
    this.mask.generateMipmaps = false;
    this.mask.minFilter = THREE.LinearFilter;
    this.heart.rain.material.uniforms.uLightMask.value = this.mask;
    this.scene.add(this.sky.mesh, this.water.mesh, this.wide.group, this.heart.group, this.fire.group, this.environment.group, this.inhabitants.group);
    this.setProjection(DEFAULT_PROJECTION);
    this.setTuning(DEFAULT_TUNING);
    this.sky.material.uniforms.uCurtain.value = .80;
    this.glass.material.uniforms.uLight.value = .72;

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
    return { group, rain, mist: air, parts: [rain, ripples, air] };
  }

  makeHeart() {
    const rain = createRainVolume(this.compact, true);
    const ripples = createRipples(rain.data, this.compact, true);
    const spray = createCurtainSpray(ripples.data);
    const haze = createCurtainHaze();
    const volume = new THREE.Group();
    volume.position.set(heartPosition[0], 0, heartPosition[1]);
    volume.add(rain.mesh, ripples.mesh, spray.mesh);
    const group = new THREE.Group();
    group.add(volume, haze.mesh);
    return { group, rain, mist: haze, parts: [rain, ripples, spray, haze] };
  }

  resize(width, height) {
    this.viewport = { width, height };
    this.environment.setPortrait(width < height);
    this.inhabitants.resize(width,height);
    const view = viewSetup(width, height);
    this.heart.rain.material.uniforms.uMaskDistance.value = view.distance - heartPosition[1];
    this.observer.resize(view, width / Math.max(1, height));
    this.fire.group.position.set(view.fire[0], 0, view.fire[1]);
    this.water.material.uniforms.uFirePosition.value.set(...view.fire);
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

  setIntensity(layer, value) {
    const strength = clamp(value, 0, 1.2);
    this.intensity[layer] = strength;
    this[layer].group.visible = strength > 0;
  }

  setCamera(mode, snap) {
    this.observer.select(mode, snap);
  }

  setResident(id,mode) {
    this.inhabitants.setMode(id,mode);
  }

  setTuning(tuning) {
    this.tuning = tuning;
    const rain = this.heart.rain;
    rain.material.uniforms.uStreakLength.value = tuning.length;
    rain.material.uniforms.uMaskContrast.value = tuning.contrast;
    rain.mesh.geometry.instanceCount = Math.round(rain.data.count * tuning.density);
    for (const layer of [this.heart, this.wide]) layer.mist.material.uniforms.uFog.value = tuning.mist;
  }

  setProjection(settings) {
    const light = this.heart.rain.material.uniforms;
    light.uLightSize.value = settings.size;
    this.projectionWeights = lightWeights(settings.shape);
    this.water.material.uniforms.uLightSize.value = settings.size;
    this.fire.group.visible = settings.fire;
    if (settings.shape === "text" && this.maskText !== settings.text) {
      this.maskText = settings.text;
      paintTextMask(this.maskCanvas, settings.text);
      this.mask.needsUpdate = true;
    }
  }

  render(time, delta = .033, instant = false, weights = this.projectionWeights, environment = [1, 0, 0, 0]) {
    const sky = this.sky.material.uniforms;
    sky.uTime.value = time;
    this.environment.mix(environment, sky, this.water.material.uniforms,
      this.wide.rain.material.uniforms, this.glass.material.uniforms);
    this.heart.rain.material.uniforms.uLightWeights.value = weights;
    this.wide.rain.material.uniforms.uQuietWindow.value =
      Math.min(.74,.41 + (this.tuning.contrast - 1) * .38) * Math.min(1,this.intensity.heart);
    const water = this.water.material.uniforms;
    this.inhabitants.update(instant ? 0 : delta,this.renderer.getPixelRatio(),this.intensity.wide,water);
    this.observer.update(instant ? 0 : delta, this.inhabitants.observations);
    water.uTime.value = time;
    water.uIntensity.value = this.intensity.wide;
    water.uHeart.value = this.intensity.heart;
    water.uFire.value = this.fire.group.visible ? fireFlicker(time) : 0;
    if (this.fire.group.visible) this.fire.update(time, this.renderer.getPixelRatio());
    for (const layer of ["wide", "heart"]) {
      const { group, parts } = this[layer];
      if (!group.visible) continue;
      for (const part of parts) {
        const { uTime, uIntensity } = part.material.uniforms;
        uTime.value = time;
        if (uIntensity) uIntensity.value = this.intensity[layer];
      }
    }
    this.optics.update(this.viewport, this.glass.target);
    this.glass.render(this.renderer, this.scene, this.camera, instant ? 0 : delta, 1.04);
  }

  renderOptics(delta = 0) {
    this.optics.update(this.viewport, this.glass.target);
    this.glass.compose(this.renderer, delta, 1.04);
  }

  dispose() {
    for (const weather of [this.wide, this.heart]) {
      if (!weather) continue;
      for (const part of weather.parts) part.dispose();
    }
    this.fire.dispose();
    this.inhabitants.dispose();
    this.mask.dispose();
    this.water.dispose();
    this.sky.dispose();
    this.environment.dispose();
    this.optics.dispose();
    this.glass.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
