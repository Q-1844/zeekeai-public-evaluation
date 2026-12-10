import * as THREE from "../vendor/three/three.module.min.js";
import { ENVIRONMENT_SKY } from "./environment-sky.js?v=1";
import { JOURNEY_SKY } from "./journey/sky.js?v=2";

// Use the same analytic sky for the visible sky and for the far water.
export const SKY_LIGHT = /* glsl */ `
  vec3 skyRadiance(vec3 d, float curtain) {
    float horizon=exp(-abs(d.y+.025)*9.5);
    float front=clamp(-d.z,.05,1.0);
    float broad=exp(-pow((d.x-.20)*3.3,2.0))*horizon*front;
    float axis=exp(-pow((d.x-.28)*9.0,2.0)-pow((d.y-.015)*10.0,2.0))*front;
    float farLamp=exp(-pow((d.x+.54)*8.0,2.0)-pow((d.y-.008)*14.0,2.0))*front;
    vec3 sky=vec3(.0019,.0026,.0033)+horizon*vec3(.0028,.0035,.0045);
    sky+=broad*vec3(.010,.016,.023)+axis*vec3(.008,.013,.017);
    sky+=farLamp*vec3(.008,.007,.005);
    float upperFade=1.0-smoothstep(.15,1.0,abs(d.y));
    vec3 dark = vec3(.0011,.00125,.00155) + vec3(.0015,.0020,.0025) * horizon * front;
    return mix(sky*(.76+.24*upperFade), dark, curtain);
  }
`;

export function createSky(){
  const geometry=new THREE.SphereGeometry(340,36,24);
  const material=new THREE.ShaderMaterial({
    uniforms:{uCurtain:{value:0},uEnvironment:{value:new THREE.Vector4(1,0,0,0)},uTime:{value:0},uJourney:{value:new THREE.Vector4(0,0,0,0)}},
    vertexShader:`varying vec3 vWorld; void main(){vWorld=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
      uniform float uCurtain;
      uniform vec4 uEnvironment;
      uniform float uTime;
      uniform vec4 uJourney;
      varying vec3 vWorld;
      ${SKY_LIGHT}
      ${ENVIRONMENT_SKY}
      ${JOURNEY_SKY}
      void main(){
        gl_FragColor=vec4(shorelineSky(normalize(vWorld-cameraPosition),uEnvironment,uCurtain,uTime,uJourney),1.0);
        #include <colorspace_fragment>
      }`,side:THREE.BackSide,depthWrite:false,depthTest:false
  });
  const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=-10;mesh.frustumCulled=false;
  return {mesh,material,dispose(){geometry.dispose();material.dispose();}};
}

export function createMist(){
  const geometry=new THREE.PlaneGeometry(74,4.6),material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uIntensity:{value:.59},uFog:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform float uTime;uniform float uIntensity;uniform float uFog;varying vec2 vUv;
      void main(){float shape=exp(-pow((vUv.y-.26)*4.2,2.0))*smoothstep(.0,.23,vUv.y)*(1.0-smoothstep(.63,1.0,vUv.y));
        float side=sin(vUv.x*3.14159265);float drift=.72+.16*sin(vUv.x*27.0+uTime*.08)+.10*cos(vUv.x*63.0-uTime*.11);
        float pools=exp(-pow((vUv.x-.59)*6.1,2.0))+.35*exp(-pow((vUv.x-.28)*11.0,2.0));
        gl_FragColor=vec4(.30,.34,.38,shape*side*drift*pools*.062*uIntensity*uFog);
        #include <colorspace_fragment>
      }`,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
  });
  const group=new THREE.Group();
  for(const z of [-22,-13,-5]){const mesh=new THREE.Mesh(geometry,material);mesh.position.set(0,2.3,z);mesh.renderOrder=2;group.add(mesh);}
  return {mesh:group,material,dispose(){geometry.dispose();material.dispose();}};
}
