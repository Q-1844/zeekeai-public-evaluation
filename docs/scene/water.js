import * as THREE from "../vendor/three/three.module.min.js";
import { Reflector } from "../vendor/three/Reflector.js";
import { SKY_LIGHT } from "./sky.js?v=8";
import { CURTAIN_CONTACT } from "./curtain-data.js?v=8";

/* The licensed upstream planar Reflector renders the actual scene from a
   mirrored camera. This material adds original, low-amplitude water motion
   instead of stretching an image or faking a reflection with a CSS gradient. */
const WATER_SHADER={
  name:"ZeekeRainWater",
  uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},uTime:{value:0},uIntensity:{value:.85},uHeart:{value:0}},
  vertexShader:/* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vReflection;
    varying vec3 vWorld;
    void main(){
      vWorld=(modelMatrix*vec4(position,1.0)).xyz;
      vReflection=textureMatrix*vec4(position,1.0);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
    }
  `,
  fragmentShader:/* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec3 color;
    uniform float uTime;
    uniform float uIntensity;
    uniform float uHeart;
    varying vec4 vReflection;
    varying vec3 vWorld;
    ${SKY_LIGHT}
    ${CURTAIN_CONTACT}
    float hash(vec2 n){return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 p=vWorld.xz;
      float a=sin(p.x*.64+p.y*1.13+uTime*1.45);
      float b=cos(p.x*1.62-p.y*.76-uTime*1.83);
      float c=sin(p.x*3.15+p.y*4.04+uTime*2.51);
      vec2 d=vec2(a*.65+b*.28,b*.63+c*.16);
      float nearFade=clamp(1.0/(.2+length(cameraPosition-vWorld)*.08),0.0,1.0);
      vec2 proj=vReflection.xy/max(.001,vReflection.w)+d*(.0012+.0026*uIntensity+.001*uHeart)*nearFade;
      vec2 spread=vec2(.0021,.0030)*(.4+nearFade);
      vec3 mirror=texture2D(tDiffuse,clamp(proj,vec2(.002),vec2(.998))).rgb*.58;
      mirror+=texture2D(tDiffuse,clamp(proj+spread,vec2(.002),vec2(.998))).rgb*.21;
      mirror+=texture2D(tDiffuse,clamp(proj-spread,vec2(.002),vec2(.998))).rgb*.21;
      vec3 view=normalize(cameraPosition-vWorld);
      float fresnel=.28+.63*pow(1.0-max(view.y,0.0),2.5);
      vec3 deep=color*(.75+.25*nearFade);
      vec3 base=mix(deep,mirror,fresnel);
      // Fleeting micro-facets on wet ground: a cell-based specular field,
      // subdued enough that the explicit impact rings remain readable.
      vec2 cell=floor(p*vec2(9.0,4.0));
      float seed=hash(cell);
      float glint=pow(max(0.0,sin(seed*6.283+uTime*(.48+seed*.35))),28.0);
      glint*=pow(max(0.0,a*.42+b*.42+c*.16),2.0)*nearFade;
      float moonPath=exp(-pow((p.x-5.0-p.y*.15)*.14,2.0));
      base+=vec3(.19,.30,.37)*glint*moonPath*.11*uIntensity;
      // Blend the grazing angles into the same sky used above the water.
      // The planar camera clips at the interface, so its edge can be empty.
      float pools=curtainContact(vec2(p.x+.13*nearFade*d.x,p.y-.07));
      float moving=pow(max(0.0,.55+.25*a+.14*b+.10*c),2.0);
      vec3 wet=vec3(.034,.039,.046)*pools*(.30+moving*.70)*uHeart;
      vec3 spark=vec3(.15,.18,.22)*glint*pools*.14*uHeart;
      // The surface catches the entire spill of the beam, with its footprint
      // strongest where the continuous rain hits the water.
      float nearFootprint=exp(-max(0.0,p.y+14.6)*.18);
      base=mix(deep*.46,base*.47,nearFootprint)+wet+spark+mirror*.17*pools;
      vec3 incidentSky=skyRadiance(vec3(-view.x,view.y,-view.z),.80);
      base=mix(incidentSky,base,smoothstep(.034,.155,view.y));
      gl_FragColor=vec4(base,1.0);
      #include <colorspace_fragment>
    }
  `
};

export function createWater(compact, halfFloat=false){
  const geometry=new THREE.PlaneGeometry(1120,1120);
  const mesh=new Reflector(geometry,{textureWidth:compact?384:640,textureHeight:compact?256:360,color:0x131c23,clipBias:.001,multisample:0,shader:WATER_SHADER});
  if(halfFloat)mesh.getRenderTarget().texture.type=THREE.HalfFloatType;
  mesh.rotation.x=-Math.PI/2;
  mesh.position.z=-16;mesh.renderOrder=0;
  return {mesh,material:mesh.material,
    resize(width,height){const max=compact?480:1000,scale=compact ? .42 : .53;const w=Math.max(128,Math.round(Math.min(max,width*scale)));const h=Math.max(96,Math.round(w*height/Math.max(1,width)));mesh.getRenderTarget().setSize(w,h);},
    dispose(){geometry.dispose();mesh.dispose();}};
}
