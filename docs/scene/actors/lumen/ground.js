import * as THREE from "../../../vendor/three/three.module.min.js";
import { seeded } from "../../math.js?v=4";

import { makeShoreWalk, shoreLevel as level, shoreTrail } from "./shore-walk.js?v=1";
export const shoreline={
  anchors:{home:[-.29,.39],lookout:[1.49,.10],rain:[-1.69,.37],seat:[-.88,-.33]},
  trail:shoreTrail,
  seatHeight:.407,
  ground:()=>level,
  clothFloor(x,z) {
    const d=Math.hypot((x+.88)/.48,(z+.70)/.34);
    const t=Math.max(0,Math.min(1,(1.10-d)/.28));
    return level+this.seatHeight*t*t*(3-2*t);
  }
};

export function makeLanding(light) {
  const rock=new THREE.ShaderMaterial({
    uniforms:{uLamp:{value:light}},
    vertexShader:/* glsl */ `
      varying vec3 p,n;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;n=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */ `
      varying vec3 p,n;
      uniform vec3 uLamp;
      float hash(vec3 v){return fract(sin(dot(v,vec3(12.98,37.53,49.31)))*43758.55);}
      void main(){
        vec3 v=normalize(n);vec3 d=uLamp-p;
        float range=length(d);
        float lamp=exp(-1.8*range*range)*max(.12,dot(v,d/max(range,.04)));
        float gray=.55+.38*hash(floor(p*vec3(39.,65.,44.)));
        float veins=.64+.36*smoothstep(-.80,.47,sin(p.x*13.2+p.z*16.3+sin(p.x*7.9)*.37+p.y*22.));
        float sheen=pow(max(0.,dot(v,normalize(vec3(-.47,.84,.22)))),3.5);
        vec3 base=mix(vec3(.016,.025,.033),vec3(.055,.075,.080),sheen*.67)*gray*veins;
        gl_FragColor=vec4(base+vec3(.115,.054,.019)*lamp*gray,1.);
        #include <colorspace_fragment>
      }`
  });
  const chunks=new THREE.Group();
  function slab(x,z,radiusX,radiusZ,top,bottom,seed,tilt=0){
    const rng=seeded(seed),n=17;
    const vertices=[0,top,0],index=[],edge=[];
    for(let i=0;i<n;i++)edge.push(.88+rng()*.21);
    for(let ring=0;ring<3;ring++)for(let i=0;i<n;i++){
      const a=(i+.28)*Math.PI*2/n,s=edge[i];
      const width=[.90,1,.84][ring];
      vertices.push(
        Math.cos(a)*radiusX*s*width+(ring===2?.10:0),
        [top+Math.sin(a)*tilt,top-.081-rng()*.12,bottom-rng()*.13][ring],
        Math.sin(a)*radiusZ*s*width
      );
      const k=1+i+ring*n,m=1+(i+1)%n+ring*n;
      if(ring===0)index.push(0,m,k);
      if(ring<2)index.push(k,m,k+n,m,m+n,k+n);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));g.setIndex(index);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,rock);
    mesh.position.set(x,0,z);chunks.add(mesh);
  }
  slab(-.06,.07,2.63,1.09,level,-.35,848231);
  slab(-.88,-.70,.51,.351,level+shoreline.seatHeight,-.02,4731,.008);
  slab(1.80,-.67,.69,.46,.126,-.19,1187,.033);
  slab(-1.84,-.66,.63,.49,.145,-.16,7321,.050);
  slab(1.65,.68,.56,.39,.131,-.19,4117,.037);
  slab(-2.50,.10,.38,.29,.095,-.20,5104,.020);
  slab(2.44,-.22,.31,.25,.104,-.17,5841,.018);
  const trail = makeShoreWalk(light);
  chunks.add(trail.group);
  return {group:chunks,dispose(){
    chunks.remove(trail.group);
    trail.dispose();
    for(const chunk of chunks.children)chunk.geometry.dispose();
    rock.dispose();
  }};
}
