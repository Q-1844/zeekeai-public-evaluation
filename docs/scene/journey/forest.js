import * as THREE from "../../vendor/three/three.module.min.js";
import { seeded } from "../math.js?v=4";
import { buildCabin, chimney } from "./forest-cabin.js?v=2";
import { terrainHeight } from "./landscape.js?v=2";
import { grass, scenery } from "./scenery.js?v=2";

function crown(seed, count) {
  const random=seeded(seed);
  const profile=[
    [.18,.16],[.23,.80],[.28,.96],[.34,.60],[.40,.73],[.44,.76],
    [.51,.46],[.57,.65],[.63,.55],[.69,.33],[.75,.42],
    [.82,.28],[.89,.23],[.95,.136],[1,.014]
  ];
  const p=[],color=[],indices=[];
  for(const [i,[y,radius]] of profile.entries()){
    for(let j=0;j<count;j++){
      const angle=j/count*Math.PI*2 + .12*i;
      const branch=Math.cos(angle*5-y*9.4);
      const width=radius*(.78+random()*.26+.22*branch);
      const dip=((random()-.5)*.075-.048*branch)*(1-y);
      p.push(Math.cos(angle)*width+.11*y,y+dip,Math.sin(angle)*width*.91);
      const upper=i%3===0?.12:0;
      const lit=.56+.30*Math.max(0,Math.cos(angle+1.99))+.11*branch+upper+random()*.14;
      color.push(lit*(1+upper*.41),lit,lit*(1-upper*.53));
      if(i){
        const n=i*count+j,next=i*count+(j+1)%count;
        indices.push(n-count,next-count,n,next-count,next,n);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(color,3));
  geometry.setIndex(indices);
  return geometry;
}

function trees(set,compact) {
  const random=seeded(319830);
  const front=[[-105.6,-11.4,8.65],[-103.95,-14.39,7.1],[-88.4,-10.8,8.35],[-87.06,-14.36,6.45]];
  const rows=compact?2:3, each=compact?15:16;
  for(let row=0;row<rows;row++)
    for(let i=0;i<each;i++){
      const x=-108+i*1.56+(random()-.5)*1.49,z=-18.5-row*4.40-random()*3.6;
      front.push([x,z,4.76+random()**.86*7.89]);
    }
  const needles=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,vertexColors:true});
  const bark=new THREE.MeshBasicMaterial({color:0xffffff});
  const nearCount=4+each;
  const groups=[
    new THREE.InstancedMesh(crown(2803,17),needles,Math.ceil(nearCount/2)),
    new THREE.InstancedMesh(crown(1501,17),needles,Math.floor(nearCount/2)),
    new THREE.InstancedMesh(crown(6012,9),needles,front.length-nearCount)
  ];
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.50,1,1,7),bark,front.length);
  const pose=new THREE.Object3D(), base=new THREE.Color();
  for (const [i,[x,z,h]] of front.entries()) {
    const y=terrainHeight(x,z);
    const depth=THREE.MathUtils.smoothstep(-z,12,31);
    const radius=h*(.152+random()*.080);
    const lean=(random()-.5)*.115;
    const yaw=random()*Math.PI*2;
    pose.position.set(x,y+h*.335-.09,z);
    pose.rotation.set(lean*.51,yaw,lean);
    pose.scale.set(h*.025,h*.74,h*.021);
    pose.updateMatrix();
    trunks.setMatrixAt(i,pose.matrix);
    trunks.setColorAt(i,base.set(0x3d3934).lerp(new THREE.Color(0x7d8e80),depth*.72));
    pose.position.set(x,y+h*.053,z);
    pose.scale.set(radius,h*.93,radius);
    pose.updateMatrix();
    const branch=i<nearCount ? groups[i%2] : groups[2];
    const index=i<nearCount ? Math.floor(i/2) : i-nearCount;
    branch.setMatrixAt(index,pose.matrix);
    branch.setColorAt(index,base.set(0x2a4c40).lerp(new THREE.Color(0x9cac94),depth*.73).multiplyScalar(.78+random()*.32));
  }
  set.group.add(trunks,...groups);
}

function fogLayers(set) {
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{uTime:{value:0}},
    vertexShader: /* glsl */ `
      varying vec2 paper;
      void main(){paper=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 paper;
      void main(){
        float h=paper.y;
        float wind=uTime*.12;
        float ripple=.68+.19*sin(paper.x*17.-wind)+.12*cos(paper.x*39.+wind*.74);
        float slope=h+.075*sin(paper.x*14.1+wind);
        float ridge=(slope-.34)*3.2;
        float body=exp(-ridge*ridge);
        float feather=smoothstep(.0,.24,h)*(1.-smoothstep(.56,1.,h));
        float edges=smoothstep(.0,.19,paper.x)*(1.-smoothstep(.84,1.,paper.x));
        vec3 hue=mix(vec3(.27,.37,.34),vec3(.48,.51,.42),ripple);
        gl_FragColor=vec4(hue,body*feather*edges*ripple*.26);
        #include <colorspace_fragment>
      }`
  });
  for(const [i,[z,y,w,h]] of [[-27.3,2.13,40,5.8],[-20.0,1.68,35,4.15],[-7.1,.21,29,1.26]].entries()){
    const veil=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
    veil.position.set(-96.4,y,z);
    veil.renderOrder=7+i;
    set.group.add(veil);
  }
  return material.uniforms.uTime;
}

function chimneySmoke() {
  const random=seeded(3507);
  const geometry=new THREE.BufferGeometry();
  const slots=[],points=[];
  for(let i=0;i<29;i++){
    points.push(chimney.x,chimney.y+.08,chimney.z);
    slots.push(i/29,random(),random(),random());
  }
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute("aPuff",new THREE.Float32BufferAttribute(slots,4));
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uRatio:{value:1}},
    transparent:true,depthWrite:false,
    vertexShader: /* glsl */ `
      attribute vec4 aPuff;
      uniform float uTime,uRatio;
      varying float alpha,noise;
      void main(){
        float life=fract(aPuff.x+uTime*(.173+aPuff.y*.037));
        vec3 a=position;
        a.y+=life*(1.61+aPuff.z*.49);
        a.x+=life*life*1.52+life*(aPuff.w-.5)*.49;
        a.z+=life*(sin(life*4.11+aPuff.z*9.)*.32-.19);
        vec4 eye=modelViewMatrix*vec4(a,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(uRatio*(59.+280.*life*life)/max(1.,-eye.z),1.,44.);
        alpha=smoothstep(.0,.075,life)*(1.-smoothstep(.43,1.,life))*.23;
        noise=aPuff.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float alpha,noise;
      void main(){
        vec2 p=(gl_PointCoord-.5)*vec2(2.04,2.13);
        float d=dot(p,p);
        float halo=exp(-d*4.5)*(1.-smoothstep(.61,1.,d));
        gl_FragColor=vec4(mix(vec3(.49,.48,.38),vec3(.68,.68,.53),noise),halo*alpha);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Points(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=6;
  return {mesh,update(time,ratio){
    material.uniforms.uTime.value=time;
    material.uniforms.uRatio.value=ratio;
  },dispose(){geometry.dispose();material.dispose();}};
}

export function buildRegion(compact) {
  const set=scenery();
  trees(set,compact);
  const fog=fogLayers(set);
  const cabin=buildCabin();
  const smoke=chimneySmoke();
  const greens=grass([
    [-104.0,-10.47,1.69,.68,70],[-101.6,-9.33,1.45,.41,58],
    [-94.5,-9.91,1.32,.49,54],[-90.78,-8.88,1.28,.52,50],[-88.3,-10.2,1.56,.73,72],
    [-105.5,-13.34,1.78,1.1,79],[-91.07,-17.0,1.54,.72,46]
  ],[0x688d62,0x6c7953,0x567c58,0x8b9270],95234,.51);
  const random=seeded(298145);
  const clusters=[[-104.36,-8.76,1.06],[-91.7,-6.46,.59],[-87.1,-8.0,.81],[-102.95,-13.87,.79]];
  const rockShape=new THREE.IcosahedronGeometry(1,1);
  const position=rockShape.getAttribute("position"), streaks=[];
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),x=position.getX(i),z=position.getZ(i);
    const weathered=.91+.09*Math.cos(x*9+z*7)*Math.sin(y*8-z*9);
    const top=THREE.MathUtils.smoothstep(y,-.75,.65);
    streaks.push(weathered*(.62+.38*top),weathered*(.66+.34*top),weathered*(.64+.36*top));
  }
  rockShape.setAttribute("color",new THREE.Float32BufferAttribute(streaks,3));
  const rocks=new THREE.InstancedMesh(rockShape,new THREE.MeshLambertMaterial({vertexColors:true}),clusters.length*6);
  const rock=new THREE.Object3D(), color=new THREE.Color();
  let index=0;
  for(const [x0,z0,radius] of clusters){
    for(let i=0;i<6;i++){
      const x=x0+(random()-.5)*1.16,z=z0+(random()-.5)*1.28,y=terrainHeight(x,z);
      rock.position.set(x,y+.12,z);
      rock.scale.set(radius*(.34+random()*.44),radius*(.22+random()*.38),radius*(.31+random()*.40));
      rock.rotation.set(random()*.29,random()*Math.PI,random()*.43);
      rock.updateMatrix();
      rocks.setMatrixAt(index,rock.matrix);
      rocks.setColorAt(index++,color.set(i%2?0x5f6d60:0x767365));
    }
  }
  const signX=-91.59,signZ=-9.76,ground=terrainHeight(signX,signZ);
  set.beam([signX,ground,signZ],[signX+.06,ground+1.49,signZ],.067,0x604d37);
  set.mesh("box",0x97704c,[signX+.18,ground+1.264,signZ+.022],[.75,.24,.09]).rotation.z=.075;
  set.mesh("box",0x523d32,[signX+.27,ground+1.257,signZ+.071],[.41,.031,.015]).rotation.z=.075;

  set.group.add(rocks,greens.mesh,cabin.group,smoke.mesh);
  return {
    group:set.group,
    update(time,ratio,visit){
      fog.value=time;
      greens.update(time);
      cabin.update(time,visit);
      smoke.update(time,ratio);
    },
    dispose(){
      set.group.remove(cabin.group,smoke.mesh);
      cabin.dispose();
      smoke.dispose();
      set.dispose();
    }
  };
}
