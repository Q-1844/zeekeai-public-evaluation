import * as THREE from "../../../vendor/three/three.module.min.js";
import { roamingSchedule } from "../roaming-schedule.js?v=1";
import { createContactShadow } from "../resident-stage.js?v=8";
import { ActionDirector } from "../action-director.js?v=2";
import { lumenIntentions } from "./intentions.js?v=2";
import { createLumenBehavior } from "./behavior.js?v=12";
import { createLumenModel } from "./model.js?v=4";
import { houseSurface } from "../../home/plan.js?v=2";
import { cabinSurface } from "../../journey/forest-plan.js?v=1";
import { poseLumenEncounter } from "./encounter.js?v=1";
import { bridgeHeight } from "../encounter-layout.js?v=1";
import { makeLanding,shoreline } from "./ground.js?v=2";

function shorePosition(width,height) {
  const portrait=width<height;
  return [portrait?-4.32:width/height<1.25?-4.65:-4.76,0,portrait?-6.9:-8.35];
}

export class LumenStage {
  constructor({region=shoreline,createGround=makeLanding,locate=shorePosition}={}) {
    this.group=new THREE.Group();
    this.model=createLumenModel();
    this.behavior=roamingSchedule(seed=>createLumenBehavior(region,seed),Math.random()*2**32);
    this.ground=createGround(this.model.light);
    this.locate=locate;
    this.clothFloor=region.clothFloor?.bind(region);
    this.shadows=[createContactShadow(.93,.62),createContactShadow(.47,.54),createContactShadow(.47,.54)];
    this.resident=new THREE.Group();
    this.resident.add(this.model.group,...this.shadows.map(shadow=>shadow.mesh));
    this.group.add(this.ground.group,this.resident);
    this.mode="hidden";
    this.clock=0;
    this.director=new ActionDirector(lumenIntentions);
    this.resident.visible=false;
  }

  resize(width,height) {
    this.group.position.set(...this.locate(width,height));
    this.positioned=false;
  }

  setMode(mode) {
    this.mode=mode;
    this.resident.visible=mode!=="hidden";
    if(mode==="hidden"){
      this.director.hide();
      this.model.light.set(100,100,100);
      this.positioned=false;
    }
  }

  update(delta,ratio,rain,water,nearby,encounter) {
    if(!this.resident.visible)return;
    if(this.mode==="live" && !encounter)this.clock+=delta;
    const posedAt=encounter?.time??this.clock;
    const sameMode=Boolean(encounter)===Boolean(this.encounter);
    this.encounter=encounter ? {id:encounter.id,kind:encounter.kind,phase:encounter.phase} : null;
    if(this.positioned&&posedAt===this.posedAt&&sameMode)return;
    this.posedAt=posedAt;
    this.positioned=true;
    const other=nearby.get("ember");
    const neighbor=other&&[other.x-this.group.position.x,other.z-this.group.position.z];
    const state=encounter ? poseLumenEncounter(encounter,rain)
      : this.behavior.sample(this.clock,{rain,neighbor,director:this.director});
    this.state=state;
    const surface=state.room==="cabin" ? cabinSurface : houseSurface;
    const support = encounter ? bridgeHeight : state.inside ? (x,z)=>surface(state,x,z) : this.clothFloor;
    this.model.pose(state,support);
    const body=this.shadows[0];
    const elevation = state.state==="stairs" ? surface(state,state.x,state.z) : state.y;
    body.mesh.position.set(state.x,elevation+.014,state.z);
    body.mesh.rotation.z=state.yaw;
    body.material.uniforms.uOpacity.value=.83;
    for(const [i,foot] of state.feet.entries()){
      const shadow=this.shadows[i+1];
      const ground = encounter ? bridgeHeight(foot.x,foot.z) : state.state==="stairs" ? surface(state,foot.x,foot.z) : state.y;
      shadow.mesh.position.set(foot.x,ground+.016,foot.z+.063);
      shadow.mesh.rotation.z=foot.yaw;
      shadow.material.uniforms.uOpacity.value=.79-2.5*Math.min(.20,Math.max(0,foot.y-ground));
    }
  }

  observe() {
    if(!this.state)return null;
    const {x,y,z,yaw,state,inside,room,site,wet,capabilities}=this.state;
    return {id:"lumen",x:x+this.group.position.x,y:y+this.group.position.y,z:z+this.group.position.z,yaw,state,inside,room,site,wet,capabilities,encounter:this.encounter,interaction:this.state.interaction??null};
  }

  dispose(){
    this.model.dispose();
    this.ground.dispose();
    for(const shadow of this.shadows)shadow.dispose();
  }
}
