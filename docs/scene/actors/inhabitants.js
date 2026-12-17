import * as THREE from "../../vendor/three/three.module.min.js";
import { ResidentStage } from "./resident-stage.js?v=5";
import { LumenStage } from "./lumen/stage.js?v=9";
import { shoreline } from "./lumen/ground.js?v=2";
import { expandShoreline, rainAt, stationAt } from "../journey/route.js?v=2";

const shorelineResidents = [
  {id:"ember", create:compact=>new ResidentStage(compact)},
  {id:"lumen", create:()=>new LumenStage({region:{...expandShoreline(shoreline),hasHouse:true,rainAt,stationAt}})}
];

export class Inhabitants {
  constructor(compact, roster=shorelineResidents) {
    this.group=new THREE.Group();
    this.actors=new Map();
    this.observations=new Map();
    for(const {id,create} of roster){
      const actor=create(compact);
      this.actors.set(id,actor);
      this.group.add(actor.group);
    }
  }

  resize(width,height) {
    for(const actor of this.actors.values())actor.resize(width,height);
  }

  setMode(id,mode) {
    this.actors.get(id)?.setMode(mode);
    if(mode==="hidden")this.observations.delete(id);
  }

  update(delta,ratio,rain,water) {
    for(const [id,actor] of this.actors){
      actor.update(delta,ratio,rain,water,this.observations);
      if(actor.mode==="hidden")continue;
      const observation=actor.observe?.();
      if(observation)this.observations.set(id,observation);
    }
  }

  dispose() {
    for(const actor of this.actors.values())actor.dispose();
    this.actors.clear();
    this.observations.clear();
    this.group.clear();
  }
}
