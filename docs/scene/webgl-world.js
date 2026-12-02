import * as THREE from "../vendor/three/three.module.min.js";
import { createRainVolume, createRipples } from "./rain-volume.js?v=3";
import { createWater } from "./water.js?v=3";
import { createSky, createMist } from "./sky.js?v=3";
import { clamp } from "./math.js?v=3";

export class WebGLWorld {
  constructor(root,compact,onLost){
    this.root=root;this.compact=compact;this.intensity=.85;
    this.renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:compact?"low-power":"high-performance"});
    this.renderer.debug.checkShaderErrors=true;
    this.renderer.debug.onShaderError=()=>{throw new Error("Atmosphere shader could not compile");};
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x080e16);
    this.renderer.domElement.className="webgl-rain";
    this.renderer.domElement.setAttribute("aria-hidden","true");
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x080e16);
    this.camera=new THREE.PerspectiveCamera(42,1,.08,190);
    this.camera.position.set(0,5.15,18.6);this.look=new THREE.Vector3(0,3.1,-12);
    this.desired=new THREE.Vector3();this.camera.lookAt(this.look);
    this.rain=createRainVolume(compact);this.ripples=createRipples(this.rain.data,compact);
    this.water=createWater(compact);this.sky=createSky();this.mist=createMist();
    for(const part of [this.sky,this.water,this.mist,this.ripples,this.rain])this.scene.add(part.mesh);
    this.renderer.domElement.addEventListener("webglcontextlost",event=>{event.preventDefault();onLost();},{once:true});
    root.append(this.renderer.domElement);
  }
  resize(width,height){
    this.camera.aspect=width/Math.max(1,height);
    this.camera.fov=width<620?49:42;this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,this.compact?1.15:1.45));
    this.renderer.setSize(width,height,false);this.water.resize(width,height);
  }
  setIntensity(value){this.intensity=clamp(value,.22,1.2);}
  render(t,x=0,y=0,delta=.033,instant=false){
    this.desired.set(x*.88,5.15+y*.27,18.6);
    if(instant)this.camera.position.copy(this.desired);else this.camera.position.lerp(this.desired,1-Math.exp(-delta*2.2));
    this.look.set(x*.30,3.1+y*.18,-12);this.camera.lookAt(this.look);
    for(const part of [this.rain,this.ripples,this.water]){part.material.uniforms.uTime.value=t;part.material.uniforms.uIntensity.value=this.intensity;}
    this.mist.material.uniforms.uTime.value=t;
    this.renderer.render(this.scene,this.camera);
  }
  dispose(){
    for(const part of [this.rain,this.ripples,this.water,this.sky,this.mist])part.dispose();
    this.renderer.dispose();this.renderer.domElement.remove();
  }
}
