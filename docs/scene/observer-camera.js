import * as THREE from "../vendor/three/three.module.min.js";

const follow = {
  lumen: { sideways: 2.15, height: 2.85, distance: 6.9, aim: 1.13, fov: 39, resident: "lumen" },
  ember: { sideways: -1.72, height: 2.49, distance: 6.4, aim: 1.24, fov: 38, resident: "ember" },
  "lumen-side": { sideways: 0, height: 3.61, distance: 12.95, aim: 1.78, fov: 38, resident: "lumen", sideView: true }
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

  select(mode, snap = false) {
    this.selection = mode;
    this.snap = snap;
  }

  observation(observations) {
    return Object.hasOwn(follow,this.selection) ? observations.get(follow[this.selection].resident) : null;
  }

  update(delta, observations) {
    const observation = this.observation(observations);
    const atHome = this.home && (this.selection==="home-shell" || this.selection==="home-section");
    const mode = atHome || observation ? this.selection : "vista";
    const desired = this.desired;
    if(atHome) {
      const exterior=mode==="home-shell";
      const portrait=this.aspect<1;
      const {x,z}=this.home;
      const fov=portrait?49:38;
      const distance=Math.max(exterior?21.9:20.5,8.7/(this.aspect*Math.tan(THREE.MathUtils.degToRad(fov*.5))));
      desired.position.set(x+(exterior?(portrait?-3.48:-8.1):0),exterior?6.03:4.90,z+distance);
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
      if(observation.inside && mode==="lumen"){
        // Keep the close observer outside the section face as the traveler
        // moves from the lower room to the loft.
        desired.position.x=x+.99;
        desired.position.z=Math.max(desired.position.z,(this.home?.z??z)+5.8);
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
    if (mode === "lumen-side") pose.target.x=pose.position.x;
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
