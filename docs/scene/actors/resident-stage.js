import { roamingSchedule } from "./roaming-schedule.js?v=1";
import { emberGround, emberSite, emberWet } from "./ember-trails.js?v=1";
import { createFireBud } from "../objects/fire-bud.js?v=1";
import * as THREE from "../../vendor/three/three.module.min.js";
import { seeded, TAU } from "../math.js?v=4";
import { EMBER_SHORE, emberBehavior, poseEmberEncounter } from "./ember-behavior.js?v=7";
import { createEmberModel } from "./ember-model.js?v=7";

import { ActionDirector } from "./action-director.js?v=2";
import { emberActions } from "./ember-actions.js?v=2";

function shoreGeometry() {
  const random=seeded(8033);
  const points=[], faces=[], colors=[];
  const {height,width,depth}=EMBER_SHORE;
  const n=18;
  const color=new THREE.Color();
  function push(x,y,z,shade){
    points.push(x,y,z);
    color.setRGB(shade*.82,shade*.94,shade);
    colors.push(color.r,color.g,color.b);
  }
  push(0,height,0,.042);
  const radius=Array.from({length:n},()=>.88+.19*random());
  for(let i=0;i<n;i++){
    const a=i*TAU/n;
    push(Math.cos(a)*width*radius[i],height,Math.sin(a)*depth*radius[i],.019+random()*.021);
  }
  for(let i=0;i<n;i++){
    const a=i*TAU/n;
    push(Math.cos(a)*width*radius[i]*1.16,-.18-random()*.09,Math.sin(a)*depth*radius[i]*1.21,.015+random()*.012);
    const current=1+i,next=1+(i+1)%n;
    faces.push(0,next,current,current,next,current+n,next,next+n,current+n);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function makeShelf() {
  const geometry=shoreGeometry();
  const litAt=new THREE.Vector3();
  const material=new THREE.ShaderMaterial({
    uniforms:{uEmber:{value:litAt},uHeat:{value:0}},
    vertexShader:/* glsl */ `
      attribute vec3 color;
      varying vec3 stone;
      varying vec3 at;
      varying vec3 face;
      void main(){
        at=position; stone=color;
        face=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:/* glsl */ `
      uniform vec3 uEmber;
      uniform float uHeat;
      varying vec3 stone;
      varying vec3 at;
      varying vec3 face;
      void main(){
        vec3 delta=at-uEmber;
        float heat=exp(-dot(delta.xz,delta.xz)*1.02) * uHeat;
        vec3 tile=floor(at*vec3(20.,46.,29.));
        float grain=fract(sin(dot(tile,vec3(11.23,49.14,34.53)))*41987.2);
        float strata=.84+.16*sin(at.x*7.1+at.z*9.4+grain*.6);
        vec3 wet=stone*(.62+.38*max(0.0,face.y))*strata*(.81+grain*.36)+vec3(.105,.045,.017)*heat*(.65+grain*.35);
        gl_FragColor=vec4(wet,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new THREE.Mesh(geometry,material);
  return {mesh,litAt,material,dispose(){geometry.dispose();material.dispose();}};
}

export function createContactShadow(width=1.31,depth=1.00) {
  const geometry=new THREE.PlaneGeometry(width,depth);
  const material=new THREE.ShaderMaterial({
    uniforms:{uOpacity:{value:1}},
    vertexShader:"varying vec2 coord;void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
    fragmentShader:/* glsl */ `
      uniform float uOpacity; varying vec2 coord;
      void main(){
        vec2 p=coord*2.0-1.0;
        float a=exp(-dot(p,p)*3.6)*(1.0-smoothstep(.73,1.0,length(p)));
        gl_FragColor=vec4(.019,.017,.022,a*.80*uOpacity);
      }
    `,
    transparent:true,depthWrite:false
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.rotation.x=-Math.PI/2;mesh.renderOrder=2;
  return {mesh,material,dispose(){geometry.dispose();material.dispose();}};
}

function makeAir(compact) {
  const random=seeded(220391), count=compact?23:37;
  const data=new Float32Array(count*4);
  for(let i=0;i<count;i++)data.set([random(),random(),random(),i < count*.39 ? 1:0],i*4);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(new Float32Array(count*3),3));
  geometry.setAttribute("aDrift",new THREE.BufferAttribute(data,4));
  const values={
    uTime:{value:0},uCrown:{value:new THREE.Vector3()},
    uSteam:{value:new THREE.Vector3()},uRatio:{value:1},uWet:{value:1},uPulse:{value:0}
  };
  const material=new THREE.ShaderMaterial({
    uniforms:values,
    vertexShader:/* glsl */ `
      attribute vec4 aDrift;
      uniform float uTime,uRatio,uWet,uPulse;
      uniform vec3 uCrown,uSteam;
      varying vec2 vEmission;
      void main(){
        float phase=fract(aDrift.x+uTime*(.30+aDrift.y*.46));
        float m=aDrift.w, drift=phase*(.26+aDrift.z*.70);
        vec3 at=mix(uCrown,uSteam,m);
        at.x += cos(aDrift.y*29.0+phase*4.0)*drift*.55 + phase*phase*.42;
        at.y += phase * mix(.62+aDrift.y*.75,.32+aDrift.y*.56,m);
        at.z += sin(aDrift.z*26.0+phase*2.0)*drift*.45;
        vec4 camera=viewMatrix*vec4(at,1.);
        gl_Position=projectionMatrix*camera;
        gl_PointSize=clamp(uRatio*mix(104.,270.,m)/max(7.,-camera.z)*mix(1.04-phase*.53,.63+phase*1.65,m),1.,17.);
        float age=smoothstep(.03,.17,phase)*(1.-smoothstep(.49,.98,phase));
        float chance=smoothstep(aDrift.y-.24,aDrift.y+.12,.49+uPulse*.37);
        vEmission=vec2(age*mix(.78*chance,.115*uWet,m),m);
      }
    `,
    fragmentShader:/* glsl */ `
      varying vec2 vEmission;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float disk=exp(-dot(p,p)*16.0)*(1.-smoothstep(.32,.50,length(p)));
        vec3 tint=mix(vec3(1.,.41,.104),vec3(.41,.37,.34),vEmission.y);
        gl_FragColor=vec4(tint,disk*vEmission.x);
        #include <colorspace_fragment>
      }
    `,
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false
  });
  const mesh=new THREE.Points(geometry,material);
  mesh.frustumCulled=false;mesh.renderOrder=5;
  return {mesh,values,dispose(){geometry.dispose();material.dispose();}};
}

// A resident provides behavior.sample(seconds) and an appearance adapter
// exposing group, pose(state) and dispose(), with optional heat emission. Placement,
// water light and atmospheric particles stay with the scene.
export class ResidentStage {
  constructor(compact,{behavior=roamingSchedule(seed=>emberBehavior(seed,{roam:true}),Math.random()*2**32,2),model=createEmberModel()}={}) {
    this.group=new THREE.Group();
    this.behavior=behavior;
    this.model=model;
    this.shelf=makeShelf();
    this.bud=createFireBud(EMBER_SHORE.height);
    this.group.add(this.bud.group);
    this.shadow=createContactShadow();
    this.air=model.heatAnchor && model.heat ? makeAir(compact) : null;
    model.group.position.y=EMBER_SHORE.height+.006;
    this.group.add(this.shelf.mesh,model.group,this.shadow.mesh);
    if(this.air)this.group.add(this.air.mesh);
    this.clock=0;
    this.director=new ActionDirector(emberActions);
    this.mode="hidden";
    this.setMode("hidden");
  }

  resize(width,height){
    const portrait=width<height;
    const narrow=width/height<1.24;
    this.group.position.set(portrait?4.7:narrow?5.02:6.25,0,portrait?-6.55:-4.45);
  }

  setMode(value){
    this.mode=value;
    const visible=value!=="hidden";
    this.model.group.visible=visible;
    this.shadow.mesh.visible=visible;
    if(this.air)this.air.mesh.visible=visible;
    if(!visible){
      this.director.hide();
      this.bud.update(null);
      this.shelf.material.uniforms.uHeat.value=0;
    }
  }

  update(delta,ratio,rain,water,nearby,encounter){
    water.uEmberHeat.value=0;
    if(this.mode==="hidden")return;
    if(this.mode==="live" && !encounter)this.clock+=delta;
    const other=nearby?.get("lumen");
    const neighbor=other && !other.inside && Math.abs(other.y-EMBER_SHORE.height)<.65
      ? [other.x-this.group.position.x,other.z-this.group.position.z] : null;
    const state=encounter ? poseEmberEncounter(encounter) : this.behavior.sample(this.clock,this.director,neighbor);
    this.encounter=encounter ? {id:encounter.id,kind:encounter.kind,phase:encounter.phase} : null;
    this.capabilities=neighbor && Math.hypot(neighbor[0]-state.x,neighbor[1]-state.z)<3.4 ? ["lumen-nearby"] : [];
    this.wet=rain*emberWet(state.x);
    const height=emberGround(state.x,state.z);
    this.model.group.position.y=height+.006;
    this.model.pose({...state,feet:state.feet.map(foot=>({...foot,y:foot.y+emberGround(foot.x,foot.z)-height}))});
    this.state={...state,y:height};
    this.bud.update(state.interaction);
    const {x,z}=state;
    this.shadow.mesh.position.set(x,height+.010,z);
    this.shadow.mesh.rotation.z=state.yaw;
    this.shadow.material.uniforms.uOpacity.value=.82+state.rest*.11;
    if(!this.air)return;
    const pulse=this.model.heat(state);
    this.shelf.litAt.set(x,height,z);
    this.shelf.material.uniforms.uHeat.value=pulse;
    const {values}=this.air;
    values.uTime.value=state.time;
    values.uRatio.value=ratio;
    values.uCrown.value.copy(this.model.heatAnchor);
    values.uSteam.value.set(x+this.group.position.x+.18,height+.02,z+this.group.position.z-.24);
    values.uWet.value=this.wet;
    values.uPulse.value=Math.max(state.gesture,state.sparks??0);
    water.uEmberPoint.value.set(x+this.group.position.x,z+this.group.position.z);
    water.uEmberHeat.value=pulse;
  }

  observe(){
    if(!this.state)return null;
    const {x,z,yaw,state}=this.state;
    return {id:"ember",x:x+this.group.position.x,y:this.state.y,z:z+this.group.position.z,yaw,state,site:emberSite(x),wet:this.wet,capabilities:this.capabilities,encounter:this.encounter,interaction:this.state.interaction??null};
  }

  dispose(){
    this.model.dispose();
    this.shelf.dispose();
    this.bud.dispose();
    this.shadow.dispose();
    this.air?.dispose();
  }
}
