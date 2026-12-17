import { chimes } from "../objects/shore-props.js?v=1";
import * as THREE from "../../vendor/three/three.module.min.js";
import { grass, scenery } from "./scenery.js?v=2";
import { terrainHeight } from "./landscape.js?v=2";

function banner(set, x, y, z) {
  const geometry=new THREE.PlaneGeometry(1.82,.56,20,8);
  geometry.translate(.91,0,0);
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,uniforms:{uTime:{value:0}},
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 cloth;
      varying float fold;
      void main(){
        cloth=uv;
        vec3 p=position;
        float gate=smoothstep(.0,.48,uv.x);
        float curl=sin(uv.x*12.5-uTime*8.2)+.34*sin(uv.x*21.6+uTime*11.3);
        p.y=p.y*(1.-.55*uv.x)-.20*uv.x*uv.x+gate*.102*curl;
        p.x-=gate*.15*(.9+curl*.37);
        p.z+=gate*.22*cos(uv.x*9.2-uTime*8.2);
        fold=curl;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 cloth;
      varying float fold;
      void main(){
        float hem=smoothstep(.45,.50,abs(cloth.y-.5));
        float seam=smoothstep(.13,.16,cloth.x)*(1.-smoothstep(.265,.29,cloth.x));
        vec3 fabric=mix(vec3(.26,.091,.066),vec3(.49,.34,.234),seam);
        gl_FragColor=vec4(fabric*(.8+.12*fold-hem*.22),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);set.group.add(mesh);
  return material.uniforms.uTime;
}

export function buildRegion() {
  const set=scenery();
  const interact=chimes(set);
  const x=-72.20,z=-9.37,y=terrainHeight(x,z);
  set.beam([x,y,z],[x+.05,y+3.10,z-.042],.056,0x59656a);
  set.mesh("stone",0x819094,[x+.05,y+3.10,z-.042],[.092,.078,.092]);
  set.beam([x-.04,y+2.57,z],[x+.075,y+2.57,z+.025],.031,0x819094);
  const pennant=banner(set,x+.052,y+2.70,z-.027);

  const start=-74.16,stoneZ=-10.16;
  let top=terrainHeight(start,stoneZ)-.045;
  const sizes=[.48,.39,.32,.23,.16];
  for(const [i,size] of sizes.entries()){
    const h=.142-i*.014;
    const plate=set.mesh("stone",i%2 ? 0x617074 : 0x53646d,
      [start+.042*i,top+h*.73,stoneZ-.042*i],[size,h,size*.72]);
    plate.rotation.set(.055*i,.48*i,.047-i*.013);
    top+=h*1.34;
  }

  for(let i=0;i<5;i++){
    const x=-64.4-i*.67,z=-11.76-.12*i,y=terrainHeight(x,z);
    set.beam([x,y-.08,z],[x+.04*Math.sin(i),y+.74-i*.033,z],.064,0x5c615f);
    if(i) set.beam([x+.05,y+.45,z],[x+.70,y+.46,z+.1],.042,0x72736a);
  }
  const blades=grass([[-64.2,-10,1.9,.62,85],[-68.35,-11.83,2.2,.95,99],
    [-71.4,-10.9,1.55,1.13,83],[-75.23,-11.8,2.03,1.31,110],[-73,-6.8,1.12,.29,43]],
    [0x58716d,0x697e72,0x778578,0x415d5e],474850,1.30);
  set.group.add(blades.mesh);
  return {
    group:set.group,
    update(time,ratio,visit) {
      interact(time,visit?.visitor?.interaction);
      pennant.value=time;
      blades.update(time);
    },
    dispose: set.dispose
  };
}
