import * as THREE from "../vendor/three/three.module.min.js";
import { makeRainData, rippleData } from "./rain-data.js?v=8";
import { LIGHT_SHAPES, lightWeights } from "./projection-mask.js?v=11";
import { PROJECTION_LIGHT, makeCurtainData } from "./curtain-data.js?v=11";

const HOUSE_WETNESS = /* glsl */ `
  uniform vec4 uHouseBounds;
  float houseShelter(vec3 p) {
    vec2 lo=uHouseBounds.xy, hi=uHouseBounds.zw;
    vec2 inside=step(lo,p.xz)*step(p.xz,hi);
    float yard=smoothstep(lo.x-4.6,lo.x+1.4,p.x)
      *(1.-smoothstep(hi.x-1.3,hi.x+4.4,p.x));
    float dryRoof=inside.x*inside.y*(1.-smoothstep(7.65,8.85,p.y));
    return (1.-yard*.61)*(1.-dryRoof);
  }`;

// A camera-facing ribbon uses a real three-dimensional position, not a
// screen-space line. The fixed instanced buffer is evaluated entirely on GPU.
const RAIN_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uCurtain;
uniform float uStreakLength;
uniform float uLightWeights[${LIGHT_SHAPES.length}];
attribute vec3 aLocation;
attribute vec4 aFall;
attribute vec2 aAppearance;
varying vec2 vUv;
varying float vDensity;
varying float vDepth;
varying float vSeed;
varying float vGround;
varying float vLight;
varying vec3 vWorld;
varying float vBead;
void main(){
  float phase=fract(aLocation.z+uTime*aFall.y);
  float head=aFall.x*(1.0-phase);
  float textWeight = uLightWeights[${LIGHT_SHAPES.indexOf("text")}] * uCurtain;
  float tail=min(aFall.x+(1.0-uCurtain)*.45,head+aFall.z*uStreakLength*(1.0-.33*textWeight));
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
  width*=mix(1.0,1.55,close)*(1.0-.45*uv.y)*(1.0+.30*textWeight);
  mv.xy+=right*position.x*width;
  vUv=uv;vDensity=aAppearance.x;vSeed=aAppearance.y;vDepth=depth;
  vGround=1.0-smoothstep(0.0,1.5,head);
  vec3 world=mix(p0,p1,uv.y);
  vWorld=world;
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
uniform float uQuietWindow;
uniform vec2 uDryEdge;
uniform vec3 uSilver;
uniform vec3 uHighlight;
varying vec2 vUv;
varying float vDensity;
varying float vDepth;
varying float vSeed;
varying float vGround;
varying float vLight;
varying vec3 vWorld;
varying float vBead;
${PROJECTION_LIGHT}
${HOUSE_WETNESS}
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
    alpha=mix(alpha,(headAlpha+blurred*vDensity*fade*uIntensity*vLight)*.76,close*.91);
    pigment=mix(pigment,vec3(.60,.74,.77),dome*.35+hot*.55);
  }
  if(uCurtain>.5){
    float filament=pow(max(0.0,1.0-lateral),1.35);
    float taper=smoothstep(0.0,.055,vUv.y)*(1.0-smoothstep(.38,1.0,vUv.y));
    float breaks=.45+.55*pow(.5+.5*sin(vUv.y*23.0+vSeed*51.0),1.7);
    float softHead=exp(-pow((vUv.y-.085)*9.5,2.0));
    float brightness=(taper*breaks*.58+softHead*.70)*filament*vDensity;
    scintillation = mix(scintillation,1.0,.31);
    alpha=brightness*projectedLight(vWorld)*fade*uIntensity*(.85+vGround*.35);
    pigment=mix(vec3(.43,.47,.52),vec3(.82,.85,.88),softHead*.64+vGround*.20);
  } else if (uQuietWindow > 0.0) {
    // A clear pocket around the projector's image. Near glass beads, the
    // edges of the view and the water still carry their original rain.
    vec2 q = (vWorld.xy - vec2(1.05,7.65)) / vec2(11.4,5.7);
    float basin = exp(-dot(q,q)*1.25) * smoothstep(1.0,3.8,vWorld.y);
    alpha *= 1.0 - uQuietWindow * basin;
  }
  float density=smoothstep(vSeed*.77-.09,vSeed*.77+.13,uIntensity);
  float rain=uCurtain>.5 ? 1.0 : smoothstep(uDryEdge.x,uDryEdge.y,vWorld.x)*houseShelter(vWorld);
  gl_FragColor=vec4(pigment*scintillation,clamp(alpha*density*rain,0.0,.82));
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
  g.setAttribute("aLocation",new THREE.InstancedBufferAttribute(data.locations,3));
  g.setAttribute("aFall",new THREE.InstancedBufferAttribute(data.fall,4));
  g.setAttribute("aAppearance",new THREE.InstancedBufferAttribute(data.appearance,2));
  g.instanceCount=data.count;
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uIntensity:{value:.85},uCurtain:{value:Number(curtain)},uStreakLength:{value:1},uQuietWindow:{value:0},uDryEdge:{value:new THREE.Vector2(-104,-100)},uHouseBounds:{value:new THREE.Vector4(10000,10000,10001,10001)},uMaskContrast:{value:1},uMaskDistance:{value:38.6},uLightSize:{value:1},uLightWeights:{value:lightWeights("heart")},uLightMask:{value:null},uSilver:{value:new THREE.Color(0x9bb8ca)},uHighlight:{value:new THREE.Color(0xe8f5ff)}},
    vertexShader:RAIN_VERTEX,fragmentShader:RAIN_FRAGMENT,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
  });
  const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=4;
  return {mesh,material,data,dispose(){g.dispose();material.dispose();}};
}

const RIPPLE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uCurtain;
attribute vec3 aLocation;
attribute vec2 aSpeed;
attribute float aImpactSeed;
varying vec2 vUv;
varying float vAge;
varying float vDepth;
varying float vScale;
varying vec2 vImpact;
void main(){
  float phase=fract(aLocation.z+uTime*aSpeed.x);
  float since=phase/aSpeed.x;
  vAge=since/mix(1.28,.76,uCurtain);
  float radius=(.10+mix(.87,.47,uCurtain)*min(vAge,1.0))*aSpeed.y;
  float impactTime=uTime-since;
  float impactX=aLocation.x+mix(.075,.023,uCurtain)*sin(aImpactSeed*18.0+impactTime*.8);
  vec2 impact=vec2(impactX,aLocation.y);
  vImpact=impact;
  vec3 point=vec3(impact.x+(uv.x-.5)*radius*2.0,.019,impact.y+(uv.y-.5)*radius*2.0);
  vec4 mv=modelViewMatrix*vec4(point,1.0);
  vUv=uv;vDepth=max(0.0,-mv.z);vScale=aSpeed.y;
  gl_Position=projectionMatrix*mv;
}`;
const RIPPLE_FRAGMENT = /* glsl */ `
uniform float uIntensity;
uniform float uCurtain;
uniform vec2 uDryEdge;
varying vec2 vUv;
varying float vAge;
varying float vDepth;
varying float vScale;
varying vec2 vImpact;
${HOUSE_WETNESS}
void main(){
  float d=length((vUv-.5)*2.0);
  float age=clamp(vAge,0.0,1.0);
  float ring=exp(-pow((d-.78)*28.0,2.0));
  float angleLight=.29+.71*smoothstep(-.8,.67,(vUv.y-.5)*1.8+(vUv.x-.5)*.4);
  float inner=exp(-pow((d-.48)*30.0,2.0))*smoothstep(.05,.3,age)*.32;
  float pin=exp(-d*d*120.0)*max(0.0,1.0-age*5.0);
  float fade=pow(1.0-age,1.55)*exp(-vDepth*.020)*uIntensity;
  vec3 tint=mix(vec3(.48,.67,.80),vec3(.66,.70,.75),uCurtain);
  float rain=uCurtain>.5 ? 1.0 : smoothstep(uDryEdge.x,uDryEdge.y,vImpact.x)*houseShelter(vec3(vImpact.x,.02,vImpact.y));
  gl_FragColor=vec4(tint,(ring+inner+pin)*angleLight*fade*mix(.32,.43,uCurtain)*rain);
  if(vAge>=1.0)discard;
  #include <colorspace_fragment>
}`;
export function createRipples(rain,compact,curtain=false){
  const data=rippleData(rain,compact,curtain),g=quad();
  g.setAttribute("aLocation",new THREE.InstancedBufferAttribute(data.locations,3));
  g.setAttribute("aSpeed",new THREE.InstancedBufferAttribute(data.speeds,2));
  g.setAttribute("aImpactSeed",new THREE.InstancedBufferAttribute(data.seeds,1));g.instanceCount=data.count;
  const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uIntensity:{value:.85},uCurtain:{value:Number(curtain)},uDryEdge:{value:new THREE.Vector2(-104,-100)},uHouseBounds:{value:new THREE.Vector4(10000,10000,10001,10001)}},vertexShader:RIPPLE_VERTEX,fragmentShader:RIPPLE_FRAGMENT,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=3;
  return {mesh,material,data,dispose(){g.dispose();material.dispose();}};
}
