import * as THREE from "../../../vendor/three/three.module.min.js";
import { loft } from "./atelier.js?v=1";

export function wire(points,radius,material) {
  const line=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)));
  return new THREE.Mesh(new THREE.TubeGeometry(line,Math.max(8,points.length*3),radius,6,false),material);
}

export function makeLantern(brass,soot) {
  const fixture=new THREE.Group();
  const glass=new THREE.Mesh(
    loft([[-.380,.028,.030,0],[-.360,.103,.103,0],[-.317,.124,.124,0],
      [-.175,.126,.126,0],[-.142,.088,.088,0],[-.137,.014,.014,0]],12),
    new THREE.ShaderMaterial({
      uniforms:{uGlow:{value:.75}},
      vertexShader:`varying vec3 n,p;varying vec2 v;void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        n=normalize(normalMatrix*normal);p=eye.xyz;v=uv;gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`uniform float uGlow;varying vec3 n,p;varying vec2 v;
        void main(){
          float facing=clamp(dot(normalize(n),normalize(-p)),0.,1.);
          float streak=abs(sin(v.x*31.416+.03));
          float flame=exp(-pow((v.y-.49)*4.45,2.))*pow(facing,.8);
          vec3 tint=vec3(.44,.163,.035)+vec3(.70,.45,.14)*flame*uGlow
            +vec3(.25,.13,.046)*pow(streak,10.)*.32;
          gl_FragColor=vec4(tint,1.);
          #include <colorspace_fragment>
        }`
    })
  );
  const caps = [
    [[-.388,.025,.025,0],[-.380,.097,.097,0],[-.367,.124,.124,0],[-.347,.125,.125,0],[-.334,.109,.109,0]],
    [[-.160,.111,.111,0],[-.140,.118,.118,0],[-.129,.092,.092,0],[-.104,.066,.066,0],[-.092,.026,.026,0]]
  ];
  for(const cap of caps)fixture.add(new THREE.Mesh(loft(cap,12),brass));
  for(let edge=0;edge<5;edge++){
    const a=edge*Math.PI*2/5;
    fixture.add(wire([[-.359,.117],[-.302,.128],[-.239,.132],[-.165,.108]].map(([y,r])=>[r*Math.sin(a),y,r*Math.cos(a)]),.010,soot));
  }
  fixture.add(glass,wire([[0,-.108,-.078],[0,-.037,-.091],[0,.014,-.036],[0,.017,.029],[0,-.032,.089],[0,-.108,.077]],.013,brass));
  return {fixture,glow:glass.material.uniforms.uGlow};
}
