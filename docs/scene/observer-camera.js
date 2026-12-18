import * as THREE from "../vendor/three/three.module.min.js";

const follow = {
  lumen: { sideways: 2.15, height: 2.85, distance: 6.9, aim: 1.13, fov: 39, resident: "lumen" },
  ember: { sideways: -1.72, height: 2.49, distance: 6.4, aim: 1.24, fov: 38, resident: "ember" },
  "ember-side": { sideways: 0, height: 3.18, distance: 11.6, aim: 1.28, fov: 38, resident: "ember", sideView: true },
  "lumen-side": { sideways: 0, height: 3.61, distance: 12.95, aim: 1.50, fov: 38, resident: "lumen", sideView: true }
};

function shot() {
  return { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 42 };
}

function copy(out, source) {
  out.position.copy(source.position);
  out.target.copy(source.target);
  out.fov = source.fov;
}

function blend(out, from, to, t) {
  out.position.lerpVectors(from.position, to.position, t);
  out.target.lerpVectors(from.target, to.target, t);
  out.fov = THREE.MathUtils.lerp(from.fov, to.fov, t);
}

// Anchor on the resident's ground position so footfalls, turns and breathing
// never jerk the frame. Position and aim settle at different rates.
export class ObserverCamera {
  constructor(camera) {
    this.camera = camera;
    this.vista = shot();
    this.current = shot();
    this.from = shot();
    this.desired = shot();
    this.tracking = shot();
    this.elapsed = 0;
    this.selection = "vista";
    this.active = null;
    this.snap = false;
    this.home = null;
    this.cabin = null;
  }

  resize(view, aspect) {
    this.aspect = aspect;
    this.vista.position.set(0, view.height, view.distance);
    this.vista.target.set(.45, view.aim, -12);
    this.vista.fov = view.fov;
    if (this.active === null || (this.active === "vista" && this.elapsed >= 2.6)) {
      copy(this.current, this.vista);
      this.active = "vista";
      this.elapsed = 3;
    }
    this.apply();
  }

  setHome(x,z) {
    this.home = { x,z };
  }

  setCabin(x,z) {
    this.cabin = { x,z };
  }

  select(mode, snap = false) {
    this.selection = mode;
    this.snap = snap;
  }

  observation(observations) {
    return Object.hasOwn(follow,this.selection) ? observations.get(follow[this.selection].resident) : null;
  }

  update(delta, observations) {
    const observation = this.observation(observations);
    const inForest=this.selection==="forest-shell" || this.selection==="forest-section";
    const fixed=inForest ? this.cabin
      : this.selection==="home-shell" || this.selection==="home-section" ? this.home : null;
    const mode = fixed || observation ? this.selection : "vista";
    const desired = this.desired;
    if(fixed) {
      const exterior=mode.endsWith("-shell");
      const portrait=this.aspect<1;
      const {x,z}=fixed;
      const fov=portrait ? (inForest?50:49) : (inForest?40:38);
      const baseDistance=inForest ? (exterior?20.8:19.9) : (exterior?21.9:20.5);
      const halfWidth=inForest ? 7.85 : 8.7;
      const distance=Math.max(baseDistance,halfWidth/(this.aspect*Math.tan(THREE.MathUtils.degToRad(fov*.5))));
      const offset=exterior ? (inForest ? (portrait?1.78:7.60) : (portrait?-3.48:-8.1)) : 0;
      desired.position.set(x+offset,exterior?6.03:4.90,z+distance);
      desired.target.set(x,portrait?2.34:3.67,z-.74);
      desired.fov=fov;
    } else if (observation) {
      const { sideways, height, distance, aim, fov, sideView } = follow[mode];
      const { x, y, z } = observation;
      const portrait = this.aspect < 1;
      desired.position.set(x + sideways, y + height, z + distance + (portrait ? .85 : 0));
      desired.target.set(x + (portrait ? .04 : sideways * .20), y + aim - (portrait ? .21 : 0), z);
      desired.fov = fov + (portrait ? 5 : 0);
      if (sideView) {
        // Translate laterally with a small composition dead zone. Camera
        // position and aim share the same X, keeping the glass view square
        // to the shore even while the resident turns around.
        const tracked = this.active === mode && !this.snap ? this.tracking.position.x : x;
        const gap = x - tracked;
        const rail = x - Math.sign(gap) * Math.min(Math.abs(gap), portrait ? .21 : .42);
        desired.position.x = rail;
        desired.target.x = rail;
        if (portrait) {
          desired.position.z += 1.55;
          desired.target.y -= .24;
        }
      }
      const item=observation.interaction?.id;
      if(mode==="lumen" && (item==="pier-lamp" || item==="chimes")){
        desired.target.x=x-(portrait ? .61 : .36);
        desired.target.y=y+1.21;
        desired.position.x=x+(portrait?1.05:1.43);
        if(portrait)desired.position.z=z+Math.max(8.46,3.87/this.aspect);
      }
      const partner = observation.id === "lumen" || mode==="lumen" ? observations.get("ember") : observations.get("lumen");
      if (!sideView && observation.encounter?.phase === "meeting"
          && partner?.encounter?.id === observation.encounter.id
          && partner.encounter.phase === "meeting") {
        const midX=(x+partner.x)*.5, midY=(y+partner.y)*.5, midZ=(z+partner.z)*.5;
        desired.position.set(midX + (portrait ? .43 : .88), midY + 2.46, midZ + (portrait ? 8.12 : 6.45));
        desired.target.set(midX, midY + 1.04, midZ);
      }
      if(observation.inside && mode==="lumen"){
        // Keep the close observer outside the section face as the traveler
        // moves from the lower room to the loft.
        desired.position.x=x+.99;
        const building=observation.room==="cabin" ? this.cabin : this.home;
        desired.position.z=Math.max(desired.position.z,(building?.z??z)+5.8);
        if(observation.interaction?.id==="cinema"){
          // Frame the seat and its screen together, including on narrow glass.
          const distance=Math.max(6.85,3.33/(this.aspect*Math.tan(THREE.MathUtils.degToRad(desired.fov*.5))));
          desired.position.set(x-1.21,y+1.92,z+distance);
          desired.target.set(x-2.10,y+1.36,z-1.02);
        }
      }
    } else {
      copy(desired, this.vista);
    }

    if (mode !== this.active || this.snap) {
      this.active = mode;
      this.elapsed = this.snap ? 3 : 0;
      copy(this.from, this.current);
      copy(this.tracking, desired);
      this.snap = false;
    }
    // Smooth lateral motion independently of how quickly the camera aims.
    const pose = this.tracking;
    pose.position.lerp(desired.position, 1 - Math.exp(-delta * 2.0));
    pose.target.lerp(desired.target, 1 - Math.exp(-delta * 3.1));
    if (follow[mode]?.sideView) pose.target.x=pose.position.x;
    pose.fov = desired.fov;
    const duration = mode === "vista" ? 2.6 : 2.8;
    this.elapsed = Math.min(duration, this.elapsed + delta);
    const progress = THREE.MathUtils.smootherstep(this.elapsed, 0, duration);
    blend(this.current, this.from, mode === "vista" ? this.vista : pose, progress);
    this.apply();
  }

  apply() {
    const camera = this.camera;
    camera.position.copy(this.current.position);
    camera.lookAt(this.current.target);
    if (camera.fov !== this.current.fov || camera.aspect !== this.aspect) {
      camera.fov = this.current.fov;
      camera.aspect = this.aspect;
      camera.updateProjectionMatrix();
    }
  }
}
