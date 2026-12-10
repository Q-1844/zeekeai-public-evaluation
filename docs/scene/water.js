import * as THREE from "../vendor/three/three.module.min.js";
import { Reflector } from "../vendor/three/Reflector.js";
import { ENVIRONMENT_SKY } from "./environment-sky.js?v=1";
import { SKY_LIGHT } from "./sky.js?v=12";
import { JOURNEY_SKY } from "./journey/sky.js?v=2";
import { CURTAIN_CONTACT } from "./curtain-data.js?v=11";

/* The licensed upstream planar Reflector renders the actual scene from a
   mirrored camera. This material adds original, low-amplitude water motion
   instead of stretching an image or faking a reflection with a CSS gradient. */
const WATER_SHADER={
  name:"ZeekeRainWater",
  uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},uTime:{value:0},uIntensity:{value:.85},uHeart:{value:0},uLightSize:{value:1},uFire:{value:0},uFirePosition:{value:new THREE.Vector2()},uEnvironment:{value:new THREE.Vector4(1,0,0,0)},uSwell:{value:1},uEmberHeat:{value:0},uEmberPoint:{value:new THREE.Vector2()},uJourney:{value:new THREE.Vector4(0,0,0,0)}},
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
    uniform float uLightSize;
    uniform float uFire;
    uniform vec2 uFirePosition;
    uniform vec4 uEnvironment;
    uniform float uSwell;
    uniform float uEmberHeat;
    uniform vec2 uEmberPoint;
    uniform vec4 uJourney;
    varying vec4 vReflection;
    varying vec3 vWorld;
    ${SKY_LIGHT}
    ${ENVIRONMENT_SKY}
    ${JOURNEY_SKY}
    ${CURTAIN_CONTACT}
    float hash(vec2 n){return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 p=vWorld.xz;
      float a=sin(p.x*.61+p.y*1.54+uTime*1.46);
      float b=cos(p.x*1.24-p.y*2.76-uTime*1.71);
      float c=sin(p.x*3.15+p.y*4.04+uTime*2.51);
      float nearFade=clamp(1.0/(.2+length(cameraPosition-vWorld)*.08),0.0,1.0);
      // Broken, mostly horizontal refraction bands leave the large-scale mirror image intact.
      float swell=sin(p.y*.84+sin(p.x*.47)*.43+uTime*.87);
      vec2 d=vec2(a*.48+b*.22,swell*.46+c*.12);
      float windScale=mix(1.0,.62,uJourney.x)*mix(1.0,.72,uJourney.y)*mix(1.0,2.5,uJourney.z)*mix(1.0,.57,uJourney.w);
      vec2 proj=vReflection.xy/max(.001,vReflection.w)+d*vec2(.0060,.0033)*uSwell*windScale*(.40+nearFade*.57)*(.65+uIntensity*.54);
      vec2 spread=vec2(.0026,.00055)*(.64+nearFade);
      vec3 mirror=texture2D(tDiffuse,clamp(proj,vec2(.002),vec2(.998))).rgb*.66;
      mirror+=texture2D(tDiffuse,clamp(proj+spread,vec2(.002),vec2(.998))).rgb*.17;
      mirror+=texture2D(tDiffuse,clamp(proj-spread,vec2(.002),vec2(.998))).rgb*.17;
      vec3 view=normalize(cameraPosition-vWorld);
      float fresnel=.27+.62*pow(1.0-max(view.y,0.0),3.0);
      float place=dot(uJourney,vec4(1.));
      vec3 tint=color*(1.0-place)+vec3(.012,.027,.046)*uJourney.x
        +vec3(.151,.067,.053)*uJourney.y+vec3(.074,.12,.132)*uJourney.z+vec3(.082,.135,.094)*uJourney.w;
      vec3 deep=tint*(.46+.16*nearFade);
      vec3 base=mix(deep,mirror,fresnel)*(.91+.062*swell+.039*b);

      vec2 cell=floor(p*vec2(7.0,6.0));
      float seed=hash(cell);
      float glint=pow(max(0.0,sin(seed*6.283+uTime*(.48+seed*.35))),28.0);
      glint*=pow(max(0.0,a*.42+b*.42+c*.16),2.0)*nearFade;
      float key=p.x-5.0-p.y*.15;
      float moonPath=exp(-key*key*.0196);
      base+=vec3(.15,.22,.27)*glint*moonPath*.12*uIntensity;
      float pools=curtainContact(vec2(p.x+.13*nearFade*d.x,p.y-.07),mix(1.0,uLightSize,.7));
      float grain=.52+.22*a+.15*b+.11*c;
      base+=vec3(.022,.026,.031)*pools*grain*uHeart;

      vec2 fromFire=(p-uFirePosition)/vec2(2.0,2.7);
      float ember=exp(-dot(fromFire,fromFire));
      base+=vec3(.125,.044,.012)*ember*uFire*(.45+.55*grain);

      if (uEmberHeat > .001) {
        vec2 fromEmber = (p-uEmberPoint) / vec2(1.95,1.62);
        float r = length(fromEmber);
        float halo = exp(-r*r*1.30);
        float shimmer = .68 + .19*a + .13*b;
        base += vec3(.045,.016,.005) * halo * uEmberHeat * shimmer;
      }
      float grazing = mix(smoothstep(.015,.058,view.y),smoothstep(.022,.074,view.y),uEnvironment.x);
      if (grazing < 1.0) {
        vec3 incidentSky=shorelineSky(vec3(-view.x,view.y,-view.z),uEnvironment,.80,uTime,uJourney);
        base=mix(incidentSky,base,grazing);
      }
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
    resize(width,height){const max=compact?480:1000,scale=compact ? .56 : .65;const w=Math.max(128,Math.round(Math.min(max,width*scale)));const h=Math.max(96,Math.round(w*height/Math.max(1,width)));mesh.getRenderTarget().setSize(w,h);},
    dispose(){geometry.dispose();mesh.dispose();}};
}
