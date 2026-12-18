import * as THREE from "../../vendor/three/three.module.min.js";
import { ResidentStage } from "./resident-stage.js?v=8";
import { LumenStage } from "./lumen/stage.js?v=12";
import { shoreline } from "./lumen/ground.js?v=2";
import { ResidentEncounter } from "./resident-encounter.js?v=1";
import { emberShoreOffset } from "./encounter-layout.js?v=1";
import { expandShoreline, rainAt, stationAt } from "../journey/route.js?v=2";

const shorelineResidents = [
  {id:"ember", create:compact=>new ResidentStage(compact)},
  {id:"lumen", create:()=>new LumenStage({region:{...expandShoreline(shoreline),hasHouse:true,encounters:true,varyDestinations:true,rainAt,stationAt}})}
];

export class Inhabitants {
  constructor(compact, roster=shorelineResidents) {
    this.group=new THREE.Group();
    this.actors=new Map();
    this.observations=new Map();
    this.encounters=new ResidentEncounter();
    for(const {id,create} of roster){
      const actor=create(compact);
      this.actors.set(id,actor);
      this.group.add(actor.group);
    }
  }

  resize(width,height) {
    for(const actor of this.actors.values())actor.resize(width,height);
    const ember=this.actors.get("ember"), lumen=this.actors.get("lumen");
    if (ember && lumen) {
      const [x,z]=emberShoreOffset;
      ember.group.position.set(lumen.group.position.x+x,0,lumen.group.position.z+z);
    }
  }

  setMode(id,mode) {
    this.actors.get(id)?.setMode(mode);
    if(mode==="hidden")this.observations.delete(id);
  }

  update(delta,ratio,rain,water) {
    this.encounters.update(delta,this.actors);
    for(const [id,actor] of this.actors){
      actor.update(delta,ratio,rain,water,this.observations,this.encounters.frame(id));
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
