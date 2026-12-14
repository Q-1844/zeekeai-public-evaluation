import * as THREE from "../../../vendor/three/three.module.min.js";
import { surface,profile } from "./atelier.js?v=1";

export function hood(material,lining,binding) {
  const shape=[
    [.345,.415,.311,.036],[.377,.459,.312,.053],[.406,.484,.245,.086],
    [.425,.493,.149,.102],[.407,.468,.012,.107],[.352,.411,-.142,.108],
    [.244,.323,-.281,.087],[.092,.180,-.370,.058],[.003,.004,-.405,.035]
  ];
  function point(u,v,skin){
    const [rx,ry,z,y]=profile(shape,v),a=u*Math.PI*2;
    const upper=Math.max(0,Math.cos(a));
    const fold=Math.sin(a*5+v*7)*.009+Math.sin(a*9-v*4)*.007;
    const top=upper**5;
    return [
      Math.sin(a)*(rx+skin+fold)*(1-.15*upper)+.095*top*Math.sin(v*2.3)+.012,
      y+Math.cos(a)*(ry+skin)+.096*top*Math.sin(v*Math.PI),
      z-.103*top + .038*Math.sin(a)*Math.cos(a)*(1-v)
    ];
  }
  const body=surface(44,32,true);
  body.paint((u,v)=>point(u,v,0));
  const inset=surface(40,6);
  inset.paint((u,v)=>{
    const [x,y,z]=point(u,.035+v*.09,-.016);
    return [x*(1-v*.20),y*.96,z-v*.10];
  });
  const seam=surface(44,8,true);
  seam.paint((u,v)=>{
    const [x,y,z]=point(u,v*.052,.013+Math.sin(v*Math.PI)*.014);
    return [x,y,z+.004];
  });
  const group=new THREE.Group();
  group.add(new THREE.Mesh(body.geo,material),new THREE.Mesh(inset.geo,lining),new THREE.Mesh(seam.geo,binding));
  return group;
}

export function cloak(fabric,binding,mantleCloth) {
  const shell=surface(44,18,true), inner=surface(28,12);
  const outerMesh=new THREE.Mesh(shell.geo,fabric);
  const innerMesh=new THREE.Mesh(inner.geo,binding);
  // Its bound edge is a separate ribbon. The smaller inside shell gives the
  // parted front and the bottom a dark backing at grazing angles.
  const edge=surface(44,3,true);
  const hem=new THREE.Mesh(edge.geo,binding);
  const mantle=surface(32,8,true);
  const shoulder=new THREE.Mesh(mantle.geo,mantleCloth);
  const group=new THREE.Group();
  group.add(innerMesh,outerMesh,hem,shoulder);
  for(const mesh of group.children)mesh.frustumCulled=false;
  let time=0,move=0,draft=0,seat=0,restingY=0,contact;
  function cloth(u,v,inset){
    const q=v**1.28;
    const cut=.86+.16*Math.sin(v*Math.PI*.9)-v*.080;
    const a=cut+u*(Math.PI*2-2*cut);
    const back=(1-Math.cos(a))*.5;
    const fold = (.018+.058*q)*Math.sin(a*7.5+v*5.1)
      + .024*q*Math.sin(a*13.2-v*3.1) + .017*Math.sin(a*3.2+v*1.9);
    const wind=(Math.sin(time*2.2-a*1.62-v*4.1+draft*.55)*.035+
      Math.sin(time*.83+v*4-a*2.3)*.029)*q*(.51+.47*move);
    const shoulder=Math.sin(Math.min(1,v*4.6)*Math.PI*.5);
    const bulk=.287+.222*shoulder+.142*q+fold;
    const x=(bulk+inset)*Math.sin(a)+wind*(.82+back*.41)+draft*q*.069;
    const z=(.238+.109*shoulder+.095*q+fold+inset)*Math.cos(a)
      -back*(wind+move*.196*q+seat*.205*q);
    const y=1.70 - v*(1.26 + back*.26) + .065*Math.sin(a*4.7+v*3.0)*q
      + q*(move*.135*back+seat*.27*back) - .031*Math.cos(a)*shoulder;
    const floor=Math.max(.047-restingY,y);
    return [x, contact?contact(x,floor,z):floor,z];
  }
  return {
    group, drape: cloth,
    pose(t,speed,lag,sit,vertical,clearance) {
      time=t;move=speed;draft=lag;seat=sit;restingY=vertical;contact=clearance;
      shell.paint((u,v)=>cloth(u,v,.010));
      inner.paint((u,v)=>cloth(u,v,-.008));
      edge.paint((u,v)=>cloth(u,.963+v*.037,.020));
      mantle.paint((u,v)=>{
        const edge=.332+.078*Math.sin(u*Math.PI)-.036*Math.sin(u*Math.PI*4);
        const p=cloth(u,v*edge,.036+.021*Math.sin(v*Math.PI));
        return [p[0],p[1]+.030*(1-v),p[2]];
      });
    }
  };
}

export function scarf(material) {
  const ribbon=surface(6,26,true);
  const mesh=new THREE.Mesh(ribbon.geo,material);
  mesh.frustumCulled=false;
  return { mesh, pose(time,move,lag,sit,drape) {
    ribbon.paint((u,v)=>{
      const w=(u-.5)*(.174-.064*v);
      const loose=v*v;
      const gust=Math.sin(time*2.6-v*6.3)*.032+Math.sin(time*1.3-v*4)*.020;
      const arc=.795-.088*v+loose*(gust+lag*.083)+w*.32;
      const height=.023+v*(.418-.125*move-.047*sit);
      // Reuse the moving cape surface so the loose end stays outside the mantle.
      const [x,y,z]=drape(arc,height,.084+loose*(.023+.039*move));
      const offCollar=THREE.MathUtils.smoothstep(v,0,.28);
      const twist=w*Math.sin(time*2.5-v*5.9+lag)*loose*.53;
      return [
        THREE.MathUtils.lerp(-.246,x,offCollar),
        THREE.MathUtils.lerp(1.751,y+.020+loose*(gust+move*.096)+twist,offCollar),
        THREE.MathUtils.lerp(-.075+w*.56,z-loose*(.055+move*.24),offCollar)
      ];
    });
  }};
}
