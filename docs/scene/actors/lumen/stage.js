import * as THREE from "../../../vendor/three/three.module.min.js";
import { createContactShadow } from "../resident-stage.js?v=2";
import { createLumenBehavior } from "./behavior.js?v=3";
import { createLumenModel } from "./model.js?v=1";
import { makeLanding,shoreline } from "./ground.js?v=2";

function shorePosition(width,height) {
  const portrait=width<height;
  return [portrait?-4.32:width/height<1.25?-4.65:-4.76,0,portrait?-6.9:-8.35];
}

export class LumenStage {
  constructor({region=shoreline,createGround=makeLanding,locate=shorePosition}={}) {
    this.group=new THREE.Group();
    this.model=createLumenModel();
    this.behavior=createLumenBehavior(region);
    this.ground=createGround(this.model.light);
    this.locate=locate;
    this.clothFloor=region.clothFloor?.bind(region);
    this.shadows=[createContactShadow(.93,.62),createContactShadow(.47,.54),createContactShadow(.47,.54)];
    this.resident=new THREE.Group();
    this.resident.add(this.model.group,...this.shadows.map(shadow=>shadow.mesh));
    this.group.add(this.ground.group,this.resident);
    this.mode="hidden";
    this.clock=0;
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
      this.model.light.set(100,100,100);
      this.positioned=false;
    }
  }

  update(delta,ratio,rain,water,nearby) {
    if(!this.resident.visible)return;
    if(this.mode==="live")this.clock+=delta;
    if(this.positioned&&this.clock===this.posedAt)return;
    this.posedAt=this.clock;
    this.positioned=true;
    const other=nearby.get("ember");
    const neighbor=other&&[other.x-this.group.position.x,other.z-this.group.position.z];
    const state=this.behavior.sample(this.clock,{rain,neighbor});
    this.state=state;
    this.model.pose(state,this.clothFloor);
    const body=this.shadows[0];
    body.mesh.position.set(state.x,state.y+.014,state.z);
    body.mesh.rotation.z=state.yaw;
    body.material.uniforms.uOpacity.value=.83;
    for(const [i,foot] of state.feet.entries()){
      const shadow=this.shadows[i+1];
      shadow.mesh.position.set(foot.x,state.y+.016,foot.z+.063);
      shadow.mesh.rotation.z=foot.yaw;
      shadow.material.uniforms.uOpacity.value=.79-2.5*Math.min(.20,foot.y-state.y);
    }
  }

  observe() {
    if(!this.state)return null;
    const {x,y,z,yaw,state}=this.state;
    return {id:"lumen",x:x+this.group.position.x,y:y+this.group.position.y,z:z+this.group.position.z,yaw,state};
  }

  dispose(){
    this.model.dispose();
    this.ground.dispose();
    for(const shadow of this.shadows)shadow.dispose();
  }
}
