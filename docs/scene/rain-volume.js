import * as THREE from "../vendor/three/three.module.min.js";
import { makeRainData, rippleData } from "./rain-data.js?v=7";
import { makeCurtainData } from "./curtain-data.js?v=7";

// A camera-facing ribbon uses a real three-dimensional position, not a
// screen-space line. The fixed instanced buffer is evaluated entirely on GPU.
const RAIN_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uCurtain;
uniform float uRunoff;
attribute float aFloor;
attribute float aWindow;
attribute vec3 aLocation;
attribute vec4 aFall;
attribute vec2 aAppearance;
varying vec2 vUv;
varying float vDensity;
varying float vDepth;
varying float vSeed;
varying float vGround;
varying float vLight;
varying float vHeight;
varying float vBead;
void main(){
  float phase=fract(aLocation.z+uTime*aFall.y);
  if(uRunoff>.5)phase/=max(aWindow,.01);
  if(phase>=1.0){
    gl_Position=vec4(2.0,2.0,2.0,1.0);
    return;
  }
  float head=mix(aFall.x,aFloor,phase);
  float tail=min(aFall.x+(1.0-uCurtain)*.45,head+aFall.z);
  float slope=mix(.039,.003,uCurtain);
  float bend=slope*head+mix(.075,.023,uCurtain)*sin(aAppearance.y*18.0+uTime*.8);
  vec3 p0=vec3(aLocation.x+bend,head,aLocation.y);
  vec3 p1=vec3(aLocation.x+bend+slope*(tail-head),tail,aLocation.y+mix(.018,.002,uCurtain)*(tail-head));
  vec4 a=modelViewMatrix*vec4(p0,1.0);
  vec4 b=modelViewMatrix*vec4(p1,1.0);
  vec2 diff=b.xy-a.xy;
  vec2 axis=diff/max(length(diff),.0001);
  vec2 right=vec2(axis.y,-axis.x);
  vec4 mv=mix(a,b,uv.y);
  float depth=max(1.0,-mv.z);
  float close=(1.0-smoothstep(5.1,13.5,depth))*(1.0-uCurtain);
  float width=max(aFall.w,depth*mix(.00105,.00084,uCurtain));
  float headLength=clamp(width*1.16/max(tail-head,.04),.017,.13);
  vBead=headLength;
  // A tiny extension below the head gives the near drop a rounded end.
  mv.xy-=axis*width*close*.39;
  width*=mix(1.0,1.55,close)*(1.0-.45*uv.y);
  mv.xy+=right*position.x*width;
  vUv=uv;vDensity=aAppearance.x;vSeed=aAppearance.y;vDepth=depth;
  vGround=1.0-smoothstep(0.0,1.5,head);
  vec3 world=mix(p0,p1,uv.y);
  vHeight=(world.y-aFloor)/max(aFall.x-aFloor,.1);
  float key=exp(-pow((world.x-4.7-world.z*.14)/8.7,2.0));
  float side=exp(-pow((world.x+15.0+world.z*.12)/6.2,2.0));
  vLight=(.41+.87*key+.20*side)*(.61+.39*exp(-world.y*.22));
  gl_Position=projectionMatrix*mv;
}
`;
const RAIN_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uCurtain;
uniform float uIntensityScale;
uniform vec3 uSilver;
uniform vec3 uHighlight;
varying vec2 vUv;
varying float vDensity;
varying float vDepth;
varying float vSeed;
varying float vGround;
varying float vLight;
varying float vHeight;
varying float vBead;
void main(){
  float lateral=abs(vUv.x*2.0-1.0);
  float core=pow(max(0.0,1.0-lateral),2.4);
  float sheath=pow(max(0.0,1.0-lateral),.7)*.19;
  float head=exp(-vUv.y*12.0);
  float tail=pow(max(0.0,1.0-vUv.y),1.25);
  float scintillation=.76+.24*sin(vSeed*62.0+uTime*3.0+vUv.y*10.0);
  float fade=exp(-vDepth*.018)*smoothstep(1.0,3.6,vDepth);
  float alpha=(core+sheath)*tail*vDensity*fade*uIntensity;
  alpha*=(.92+head*.72+vGround*.61)*vLight;
  vec3 pigment=mix(uSilver,uHighlight,clamp(head*.50+core*.26+vGround*.2,0.0,1.0));
  float close=(1.0-smoothstep(5.1,13.5,vDepth))*(1.0-uCurtain);
  if(close>.01){
    float side=vUv.x*2.0-1.0;
    float dropY=(vUv.y-vBead*.72)/vBead;
    float beadMap=length(vec2(side*1.15,dropY));
    float dome=1.0-smoothstep(.55,1.0,beadMap);
    float hot=exp(-pow((side+.27)*4.1,2.0)-pow((dropY-.15)*2.6,2.0));
    float dimEdge=smoothstep(-.25,.85,side);
    float after=exp(-vUv.y*(4.2+vSeed*5.8))*(.58+.31*sin(vUv.y*27.0+vSeed*24.0));
    float blurred=(core+sheath*.56)*after*.60*smoothstep(.01,.11,vUv.y);
    float headAlpha=(dome*(.60-dimEdge*.25)+hot*.54)*vDensity*fade*uIntensity*vLight;
    alpha=mix(alpha,headAlpha+blurred*vDensity*fade*uIntensity*vLight,close*.91);
    pigment=mix(pigment,vec3(.60,.74,.77),dome*.35+hot*.55);
  }
  if(uCurtain>.5){
    float filament=pow(max(0.0,1.0-lateral),1.35);
    float taper=smoothstep(0.0,.055,vUv.y)*(1.0-smoothstep(.38,1.0,vUv.y));
    float roofFade=1.0-smoothstep(.78,1.0,vHeight)*.63;
    float breaks=.29+.71*pow(.5+.5*sin(vUv.y*23.0+vSeed*51.0),1.7);
    float softHead=exp(-pow((vUv.y-.085)*9.5,2.0));
    float brightness=(taper*breaks*.53+softHead*.63)*filament*vDensity;
    alpha=brightness*roofFade*fade*uIntensity*(.77+vGround*.58);
    pigment=mix(vec3(.43,.47,.52),vec3(.79,.82,.86),softHead*.59+vGround*.20);
  }
  gl_FragColor=vec4(pigment*scintillation,clamp(alpha*uIntensityScale,0.0,.82));
  #include <colorspace_fragment>
}
`;

function quad() {
  const g=new THREE.InstancedBufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute([-0.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));
  g.setIndex([0,1,2,2,1,3]);
  return g;
}

export function createRainVolume(compact, curtain = false, data = curtain ? makeCurtainData(compact) : makeRainData(compact)) {
  const g=quad();
  g.setAttribute("aFloor",new THREE.InstancedBufferAttribute(data.floor??new Float32Array(data.count),1));
  g.setAttribute("aWindow",new THREE.InstancedBufferAttribute(data.window??new Float32Array(data.count),1));
  g.setAttribute("aLocation",new THREE.InstancedBufferAttribute(data.locations,3));
  g.setAttribute("aFall",new THREE.InstancedBufferAttribute(data.fall,4));
  g.setAttribute("aAppearance",new THREE.InstancedBufferAttribute(data.appearance,2));
  g.instanceCount=data.count;
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uIntensity:{value:.85},uCurtain:{value:Number(curtain)},uRunoff:{value:Number(Boolean(data.window))},uIntensityScale:{value:1},uSilver:{value:new THREE.Color(0x9bb8ca)},uHighlight:{value:new THREE.Color(0xe8f5ff)}},
    vertexShader:RAIN_VERTEX,fragmentShader:RAIN_FRAGMENT,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
  });
  const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=4;
  return {mesh,material,data,dispose(){g.dispose();material.dispose();}};
}

const RIPPLE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uCurtain;
uniform float uSpin;
attribute vec3 aLocation;
attribute vec2 aSpeed;
attribute float aImpactSeed;
varying vec2 vUv;
varying float vAge;
varying float vDepth;
varying float vScale;
void main(){
  float phase=fract(aLocation.z+uTime*aSpeed.x);
  float since=phase/aSpeed.x;
  vAge=since/mix(1.28,.76,uCurtain);
  float radius=(.10+mix(.87,.47,uCurtain)*min(vAge,1.0))*aSpeed.y;
  float impactTime=uTime-since;
  float impactX=aLocation.x+mix(.075,.023,uCurtain)*sin(aImpactSeed*18.0+impactTime*.8);
  float turn=-since*uSpin;
  vec2 impact=vec2(impactX*cos(turn)+aLocation.y*sin(turn),-impactX*sin(turn)+aLocation.y*cos(turn));
  vec3 point=vec3(impact.x+(uv.x-.5)*radius*2.0,.019,impact.y+(uv.y-.5)*radius*2.0);
  vec4 mv=modelViewMatrix*vec4(point,1.0);
  vUv=uv;vDepth=max(0.0,-mv.z);vScale=aSpeed.y;
  gl_Position=projectionMatrix*mv;
}`;
const RIPPLE_FRAGMENT = /* glsl */ `
uniform float uIntensity;
uniform float uCurtain;
varying vec2 vUv;
varying float vAge;
varying float vDepth;
varying float vScale;
void main(){
  float d=length((vUv-.5)*2.0);
  float age=clamp(vAge,0.0,1.0);
  float ring=exp(-pow((d-.78)*28.0,2.0));
  float angleLight=.29+.71*smoothstep(-.8,.67,(vUv.y-.5)*1.8+(vUv.x-.5)*.4);
  float inner=exp(-pow((d-.48)*30.0,2.0))*smoothstep(.05,.3,age)*.32;
  float pin=exp(-d*d*120.0)*max(0.0,1.0-age*5.0);
  float fade=pow(1.0-age,1.55)*exp(-vDepth*.020)*uIntensity;
  vec3 tint=mix(vec3(.48,.67,.80),vec3(.66,.70,.75),uCurtain);
  gl_FragColor=vec4(tint,(ring+inner+pin)*angleLight*fade*mix(.33,.72,uCurtain));
  if(vAge>=1.0)discard;
  #include <colorspace_fragment>
}`;
export function createRipples(rain,compact,curtain=false){
  const data=rippleData(rain,compact),g=quad();
  g.setAttribute("aLocation",new THREE.InstancedBufferAttribute(data.locations,3));
  g.setAttribute("aSpeed",new THREE.InstancedBufferAttribute(data.speeds,2));
  g.setAttribute("aImpactSeed",new THREE.InstancedBufferAttribute(data.seeds,1));g.instanceCount=data.count;
  const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uIntensity:{value:.85},uCurtain:{value:Number(curtain)},uSpin:{value:0}},vertexShader:RIPPLE_VERTEX,fragmentShader:RIPPLE_FRAGMENT,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=3;
  return {mesh,material,data,dispose(){g.dispose();material.dispose();}};
}
