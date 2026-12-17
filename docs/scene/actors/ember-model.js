import * as THREE from "../../vendor/three/three.module.min.js";
import { createFireVolume } from "../campfire.js?v=10";
import { blink, breath } from "./ember-behavior.js?v=6";

// Night on a drowned basalt shelf. Ember's charcoal shell catches light
// from its own amber crown. Ankles end in flat soles above the shelf; hips
// and shoulders stay embedded in the body. Fire and embers trail the face.
const UP = new THREE.Vector3(0,1,0);
const makeGroup = (parent, x=0, y=0, z=0) => {
  const group = new THREE.Group();
  group.position.set(x,y,z);
  parent.add(group);
  return group;
};

function charcoal() {
  return new THREE.ShaderMaterial({
    uniforms: {color:{value:new THREE.Color(0x4d3538)}},
    vertexShader: /* glsl */ `
      varying vec3 nView;
      varying vec3 pLocal;
      varying vec3 toEye;
      void main(){
        pLocal = position;
        nView = normalize(normalMatrix * normal);
        vec4 p = modelViewMatrix * vec4(position,1.0);
        toEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying vec3 nView;
      varying vec3 pLocal;
      varying vec3 toEye;
      void main(){
        vec3 n = normalize(nView);
        float top = max(0.0,dot(n,normalize(vec3(-.36,.83,.42))));
        float side = 1.0 - max(0.0,dot(n,normalize(toEye)));
        vec3 cell = floor(pLocal * 41.0);
        float grain = fract(sin(dot(cell,vec3(18.43,71.32,34.5))) * 36541.4);
        vec3 rim = vec3(.45,.117,.046) * pow(side,2.4) * (.28 + top*.72);
        vec3 shade = color * (.47 + .99*top + .13*grain) + vec3(.014,.010,.012);
        gl_FragColor = vec4(shade + rim,1.0);
        #include <colorspace_fragment>
      }
    `
  });
}

function shellGeometry() {
  const geometry = new THREE.SphereGeometry(1,22,16);
  const positions = geometry.getAttribute("position");
  for (let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const flake=Math.sin(x*12+z*8)*Math.cos(y*10-z*3)*.024;
    positions.setXYZ(i,x*(.97 + .07*y+flake),y+flake*.42,z*(1+flake));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function piece(parent,geometry,material,scale,position) {
  const mesh = new THREE.Mesh(geometry,material);
  mesh.scale.set(...scale);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function connect(mesh,from,to,axis) {
  axis.subVectors(to,from);
  mesh.position.copy(from).addScaledVector(axis,.5);
  mesh.scale.y = axis.length();
  mesh.quaternion.setFromUnitVectors(UP,axis.normalize());
}

export function createEmberModel() {
  const group = new THREE.Group();
  const body = makeGroup(group);
  const head = makeGroup(body,0,1.42,.015);
  const shell=shellGeometry();
  const rock=charcoal();
  const deep=new THREE.MeshBasicMaterial({color:0x160f15});
  const bronze=new THREE.MeshBasicMaterial({color:0xa9502a});
  const molten=new THREE.MeshBasicMaterial({color:0xf68b48});
  const highlight=new THREE.MeshBasicMaterial({color:0xffcf84});
  const armTube=new THREE.CylinderGeometry(.083,.113,1,8);
  const shinTube=new THREE.CylinderGeometry(.095,.119,1,8);
  const soleShape=new THREE.BoxGeometry(1,1,1,1,1,1);
  const collar=new THREE.TorusGeometry(1,.20,7,24);
  const details=[];
  const add=(parent,material,s,p)=>piece(parent,shell,material,s,p);

  const chest=add(body,rock,[.35,.44,.251],[0,.89,0]);
  add(body,rock,[.282,.244,.226],[0,.63,-.01]);
  add(body,bronze,[.207,.079,.205],[0,1.164,0]);
  add(body,deep,[.192,.057,.193],[0,1.181,.009]);
  // Glazed cheeks and the chimney sit on separate volumes so the profile
  // holds up when the character pauses sideways or turns away.
  add(head,rock,[.428,.357,.34],[0,.004,0]);
  add(head,rock,[.321,.206,.289],[0,-.187,.021]);
  add(head,bronze,[.227,.070,.198],[0,.284,-.035]);
  add(head,deep,[.192,.044,.170],[0,.311,-.033]);
  const crown=piece(head,collar,bronze,[.225,.186,.082],[0,.307,-.034]);
  crown.rotation.x=-Math.PI/2;

  const eyes=[];
  for (const sign of [-1,1]){
    const socket=makeGroup(head,sign*.147,.030,.311);
    socket.rotation.y=sign*.26;
    add(socket,bronze,[.105,.123,.036],[0,0,0]);
    add(socket,deep,[.092,.110,.052],[0,.003,.018]);
    const lid=makeGroup(socket,0,-.004,.065);
    add(lid,molten,[.043,.074,.020],[0,0,0]);
    add(lid,highlight,[.024,.052,.014],[sign*-.011,.012,.015]);
    eyes.push(lid);
    const brow=add(socket,rock,[.121,.046,.041],[0,.116,-.006]);
    brow.rotation.z=-sign*.16;
  }

  function seam(parent,coords,width,material) {
    const curve=new THREE.CatmullRomCurve3(coords.map(v=>new THREE.Vector3(...v)));
    const geometry=new THREE.TubeGeometry(curve,8,width,4,false);
    details.push(geometry);
    parent.add(new THREE.Mesh(geometry,material));
  }
  seam(body,[[.118,1.19,.155],[.095,1.127,.199],[.148,1.046,.214],[.098,.989,.241],[.118,.914,.247]],.014,molten);
  seam(body,[[.148,1.046,.214],[.207,1.011,.198],[.227,.965,.185]],.009,bronze);
  seam(body,[[-.286,.93,.124],[-.245,.881,.168],[-.267,.827,.146]],.012,bronze);
  seam(head,[[-.276,.252,.142],[-.239,.203,.226],[-.280,.163,.227],[-.304,.106,.195]],.010,bronze);
  seam(head,[[.28,-.10,.198],[.251,-.14,.233],[.281,-.173,.186]],.009,bronze);

  const arms=[-1,1].map(sign=>{
    const shoulder=makeGroup(body,sign*.299,.99,.004);
    piece(shoulder,armTube,rock,[1,.276,1],[0,-.121,0]);
    const elbow=makeGroup(shoulder,0,-.243,.012);
    piece(elbow,armTube,rock,[.75,.226,.78],[0,-.101,0]);
    add(elbow,rock,[.096,.101,.106],[0,-.208,.012]);
    add(elbow,bronze,[.051,.053,.028],[sign*-.033,-.238,.095]);
    return {shoulder,elbow,sign};
  });

  const legs=[-1,1].map(sign=>{
    const upper=piece(group,shinTube,rock,[1,1,1],[0,0,0]);
    const lower=piece(group,shinTube,rock,[.80,1,.86],[0,0,0]);
    const knee=add(group,rock,[.109,.106,.114],[0,0,0]);
    const foot=makeGroup(group);
    add(foot,rock,[.133,.086,.206],[0,.083,.047]);
    piece(foot,soleShape,deep,[.203,.022,.251],[0,.013,.03]);
    add(foot,bronze,[.079,.034,.046],[0,.063,.202]);
    return {upper,lower,knee,foot,sign};
  });

  const fire=createFireVolume();
  fire.mesh.position.set(.005,.269,-.032);
  fire.mesh.scale.set(.344,.475,.366);
  head.add(fire.mesh);
  const heatAnchor=new THREE.Vector3();
  const hip=new THREE.Vector3(), ankle=new THREE.Vector3(), joint=new THREE.Vector3();
  const axis=new THREE.Vector3(), flex=new THREE.Vector3(), along=new THREE.Vector3();
  function pose(state) {
    const {x,z,yaw,feet,move,bob,rest,gesture,stretch=0,headDip=0,headTilt=0,headSweep=0,huddle=0,inquisitive=0,sparks=0,sorrow=0,wave=0,arms:armSwing,time}=state;
    const breathing=breath(time);
    const sink=-rest*.245 + bob + breathing*.018 + stretch*.045;
    const sy=Math.sin(yaw), cy=Math.cos(yaw);
    body.position.set(x,sink,z);
    body.rotation.y=yaw;
    chest.scale.y=.44*(1 + breathing*.018);
    head.rotation.set(.05 + rest*.21 + move*.115 - gesture*.20 - stretch*.23 + headDip,
      Math.sin(time*.87)*.06*(1-move) - gesture*.22 + headSweep,
      .028*breathing + gesture*.10 + headTilt);
    for (const lid of eyes) lid.scale.y = blink(time) * (1-rest*.64) * (1-sorrow*.48);
    for (const {shoulder,elbow,sign} of arms){
      shoulder.rotation.set(armSwing*sign - rest*.58 - (sign === -1 ? gesture*1.14 : 0) - stretch*.46 - huddle*.39 + inquisitive*.17 - (sign===-1 ? wave*.74 : 0),
        sign*.18*huddle,sign*(.18 + move*.11 + rest*.15 + stretch*.96 - huddle*.13 + (sign===-1 ? wave*.43 : 0)));
      elbow.rotation.x = -.24 - rest*.45 - (sign === -1 ? gesture*.67 : 0) + stretch*.15 - huddle*.39 - (sign===-1 ? wave*.69 : 0);
    }
    for (const [i,leg] of legs.entries()) {
      const f=feet[i];
      const offset=leg.sign*.161;
      hip.set(x+offset*cy,.652+sink,z-offset*sy);
      ankle.set(f.x,.104+f.y,f.z);
      along.subVectors(ankle,hip);
      const reach=Math.min(.687,along.length());
      along.normalize();
      // Fixed upper length; bend toward the toes rather than sideways.
      const upper=.333,lower=.356;
      const solve=(upper*upper - lower*lower + reach*reach)/(2*reach);
      flex.set(sy,0,cy).addScaledVector(along,-(sy*along.x+cy*along.z)).normalize();
      joint.copy(hip).addScaledVector(along,solve).addScaledVector(flex,Math.sqrt(Math.max(0,upper*upper-solve*solve)));
      connect(leg.upper,hip,joint,axis);
      connect(leg.lower,joint,ankle,axis);
      leg.knee.position.copy(joint);
      leg.foot.position.set(f.x,f.y,f.z);
      leg.foot.rotation.y=f.yaw;
    }
    fire.mesh.scale.y = .434 + .041*breathing + .052*move - .074*rest + .037*stretch - .053*huddle + .042*sparks - .105*sorrow;
    fire.mesh.position.x = .011*Math.sin(time*4.4) - armSwing*.063;
    fire.update(time,.89+gesture*.17+move*.09-.08*huddle+.14*sparks-.18*sorrow);
    heatAnchor.set(0,.46,-.025);
    head.localToWorld(heatAnchor);
  }

  return {
    group,pose,heatAnchor,
    heat: state => .92 + state.gesture * .11 + Math.sin(state.time * 5.4) * .075 - state.rest * .23 - (state.huddle??0)*.09 + (state.sparks??0)*.09 - (state.sorrow??0)*.18,
    dispose(){
      fire.dispose();
      for(const resource of [shell,rock,deep,bronze,molten,highlight,armTube,shinTube,soleShape,collar,...details])resource.dispose();
    }
  };
}
