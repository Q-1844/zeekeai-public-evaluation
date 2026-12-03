import * as THREE from "../vendor/three/three.module.min.js";
import { ENVIRONMENTS, ENVIRONMENT_KEYS } from "./environment.js?v=1";
import { makeBackdrops } from "./environment-backdrops.js?v=1";

export class EnvironmentWorld {
  constructor() {
    this.group = new THREE.Group();
    this.backdrops = new Map();
    this.portrait = false;
    this.waterTint = new THREE.Color();
    this.rainTint = new THREE.Color();
    this.tones = ENVIRONMENT_KEYS.map(key => {
      const { water, rain, glass, swell } = ENVIRONMENTS[key];
      return { water: new THREE.Color(water), rain: new THREE.Color(rain), glass, swell };
    });
    this.last = new Float32Array(ENVIRONMENT_KEYS.length).fill(-1);
  }

  setPortrait(portrait) {
    if (this.portrait === portrait) return;
    this.portrait = portrait;
    for (const plane of this.group.children) {
      plane.position.x = portrait ? plane.userData.portraitShift : 0;
    }
  }

  mix(weights, sky, water, rain, glass) {
    if (weights.every((weight, i) => weight === this.last[i])) return;
    this.last.set(weights);
    sky.uEnvironment.value.fromArray(weights);
    water.uEnvironment.value.fromArray(weights);
    this.waterTint.setRGB(0, 0, 0);
    this.rainTint.setRGB(0, 0, 0);
    let glassLight = 0, swell = 0;
    for (const [i, key] of ENVIRONMENT_KEYS.entries()) {
      const weight = weights[i];
      const tone = this.tones[i];
      this.waterTint.r += tone.water.r * weight;
      this.waterTint.g += tone.water.g * weight;
      this.waterTint.b += tone.water.b * weight;
      this.rainTint.r += tone.rain.r * weight;
      this.rainTint.g += tone.rain.g * weight;
      this.rainTint.b += tone.rain.b * weight;
      glassLight += tone.glass * weight;
      swell += tone.swell * weight;
      if (i === 0) continue;
      if (weight > 0 && !this.backdrops.has(key)) {
        this.backdrops.set(key, makeBackdrops(key).map(layer => {
          const map = new THREE.CanvasTexture(layer.canvas);
          map.colorSpace = THREE.SRGBColorSpace;
          const material = new THREE.MeshBasicMaterial({
            map, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false
          });
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(layer.width, layer.height), material);
          plane.userData.portraitShift = layer.portraitShift;
          plane.position.set(this.portrait ? layer.portraitShift : 0, layer.height / 2 - .055, layer.z);
          plane.renderOrder = -2;
          this.group.add(plane);
          return plane;
        }));
      }
      for (const plane of this.backdrops.get(key) ?? []) {
        plane.visible = weight > .001;
        plane.material.opacity = weight;
      }
    }
    water.color.value.copy(this.waterTint);
    water.uSwell.value = swell;
    rain.uSilver.value.copy(this.rainTint);
    glass.uLight.value = glassLight;
  }

  dispose() {
    for (const plane of this.group.children) {
      plane.geometry.dispose();
      plane.material.map.dispose();
      plane.material.dispose();
    }
  }
}
