import * as THREE from "../../vendor/three/three.module.min.js";
import { createLandscape } from "./landscape.js?v=2";
import { journeyMix, rainAt, stationAt, stations } from "./route.js?v=2";

const load = {
  camp: () => import("./camp.js?v=2"),
  dusk: () => import("./dusk.js?v=2"),
  wind: () => import("./wind.js?v=2"),
  forest: () => import("./forest.js?v=2")
};

export class JourneyWorld {
  constructor(lamp, compact, onReady) {
    this.group=new THREE.Group();
    this.weights=new THREE.Vector4(0,0,0,0);
    this.landscape=createLandscape(lamp,this.weights);
    this.hemi=new THREE.HemisphereLight(0xc5dfea,0x574341,0);
    this.sun=new THREE.DirectionalLight(0xffd7aa,0);
    this.sun.position.set(-7.0,11,6.8);
    this.group.add(this.landscape.group,this.hemi,this.sun);
    this.areas=stations.slice(1).map(station=>({...station}));
    this.compact=compact;
    this.onReady=onReady;
    this.x=0;
    this.ahead=0;
    this.rain=1;
    this.location=stations[0];
    this.disposed=false;
  }

  distance(area) {
    return Math.min(Math.abs(area.x-this.x), Math.abs(area.x-this.ahead));
  }

  prepare(area) {
    area.pending=true;
    void load[area.id]().then(module=>{
      if(this.disposed || this.distance(area)>38) return;
      area.scene=module.buildRegion(this.compact);
      this.group.add(area.scene.group);
      this.onReady?.();
    }).catch(error=>{
      // The continuous terrain is already in the scene even if a prop module
      // cannot be fetched. Leave time between attempts on a slow connection.
      area.retryAfter=performance.now()+10000;
      console.warn("RainLab scenery could not load:",area.id,error);
    }).finally(()=>{area.pending=false;});
  }

  update(x,ahead,time,ratio,visit) {
    this.x=x;
    this.ahead=ahead;
    this.location=stationAt(x);
    this.rain=rainAt(x);
    const {x:camp,y:dusk,z:wind,w:forest}=journeyMix(x,this.weights);
    const strength=camp+dusk+wind+forest;
    this.hemi.intensity=.46*camp+1.12*dusk+.97*wind+.92*forest;
    this.sun.intensity=.28*camp+1.22*dusk+.65*wind+.85*forest;
    this.sun.color.setRGB(.71*camp+1.0*dusk+.69*wind+.86*forest,
      .81*camp+.60*dusk+.81*wind+.83*forest,.96*camp+.36*dusk+.93*wind+.67*forest);
    if (strength < .001) this.sun.intensity=0;
    this.landscape.update(time);
    for(const area of this.areas) {
      const distance=this.distance(area);
      if(area.scene){
        if(distance>38){
          this.group.remove(area.scene.group);
          area.scene.dispose();
          area.scene=null;
        }else{
          area.scene.group.visible=Math.abs(area.x-x)<32;
          if(area.scene.group.visible)area.scene.update(time,ratio,visit);
        }
      }else if(distance<26 && !area.pending && !(area.retryAfter>performance.now())){
        this.prepare(area);
      }
    }
  }

  dispose() {
    this.disposed=true;
    for(const area of this.areas)area.scene?.dispose();
    this.landscape.dispose();
    this.group.clear();
  }
}
