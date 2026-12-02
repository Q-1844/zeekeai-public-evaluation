import * as THREE from "../vendor/three/three.module.min.js";
import { createRainVolume, createRipples } from "./rain-volume.js?v=5";
import { createWater } from "./water.js?v=5";
import { createSky, createMist } from "./sky.js?v=5";
import { WetGlass } from "./wet-glass.js?v=5";
import { clamp } from "./math.js?v=5";

export class WebGLWorld {
  constructor(root,compact,onLost){
    this.root=root;this.compact=compact;this.intensity=.85;this.glassEnabled=true;this.renderScale=1;
    this.renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:compact?"low-power":"high-performance"});
    this.renderer.debug.checkShaderErrors=true;
    this.renderer.debug.onShaderError=()=>{throw new Error("Atmosphere shader could not compile");};
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x080e16);
    this.renderer.domElement.className="webgl-rain";
    this.renderer.domElement.setAttribute("aria-hidden","true");
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x080e16);
    this.camera=new THREE.PerspectiveCamera(42,1,.08,640);
    this.camera.position.set(0,5.8,18.6);this.look=new THREE.Vector3(0,4.0,-12);
    this.desired=new THREE.Vector3();this.camera.lookAt(this.look);
    this.rain=createRainVolume(compact);this.ripples=createRipples(this.rain.data,compact);
    const halfFloat=this.renderer.extensions.has("EXT_color_buffer_float");
    this.water=createWater(compact,halfFloat);this.glass=new WetGlass(compact,halfFloat);this.sky=createSky();this.mist=createMist();
    for(const part of [this.sky,this.water,this.mist,this.ripples,this.rain])this.scene.add(part.mesh);
    this.renderer.domElement.addEventListener("webglcontextlost",event=>{event.preventDefault();onLost();},{once:true});
    root.append(this.renderer.domElement);
  }
  resize(width,height){
    this.camera.aspect=width/Math.max(1,height);
    this.camera.fov=width<620?49:42;this.camera.updateProjectionMatrix();
    const ratio=Math.min(devicePixelRatio||1,this.compact?1:1.3,Math.sqrt(1530000/(width*height)))*this.renderScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width,height,false);this.water.resize(width*this.renderScale,height*this.renderScale);this.glass.resize(width,height,ratio*(this.compact ? .9 : 1));
  }
  reduceResolution(width,height){
    if(this.renderScale<=.60)return false;
    this.renderScale=this.renderScale===1?.78:.60;
    this.resize(width,height);
    return true;
  }
  setIntensity(value){this.intensity=clamp(value,.22,1.2);}
  render(t,x=0,y=0,delta=.033,instant=false){
    this.desired.set(x*1.25,5.8+y*.42,18.6);
    if(instant)this.camera.position.copy(this.desired);else this.camera.position.lerp(this.desired,1-Math.exp(-delta*2.2));
    this.look.set(x*.30,4.0+y*.24,-12);this.camera.lookAt(this.look);
    for(const part of [this.rain,this.ripples,this.water]){part.material.uniforms.uTime.value=t;part.material.uniforms.uIntensity.value=this.intensity;}
    this.mist.material.uniforms.uTime.value=t;
    if(this.glassEnabled)this.glass.render(this.renderer,this.scene,this.camera,instant?0:delta,this.intensity,x,y);
    else this.renderer.render(this.scene,this.camera);
  }
  dispose(){
    for(const part of [this.rain,this.ripples,this.water,this.sky,this.mist])part.dispose();
    this.glass.dispose();this.renderer.dispose();this.renderer.domElement.remove();
  }
}
