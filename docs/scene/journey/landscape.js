import * as THREE from "../../vendor/three/three.module.min.js";
import { seeded } from "../math.js?v=4";
import { ZONE_BLEND, shoreEnd, smoothBetween, trailZ } from "./route.js?v=2";
import { cabin } from "./forest-plan.js?v=1";

const offsets = [-29, -23, -17, -12, -8, -5.5, -3.3, -2.1, -1.04, -.62, 0, .62, 1.0, 1.46, 2.0, 3.65];

export function terrainHeight(x, z) {
  const s = z - trailZ(x);
  const blend = smoothBetween(-10.53,-18.3,x);
  const berm = blend * smoothBetween(-1.15, -9, s)
    * (.53 + .26 * Math.sin(x * .31) + .21 * Math.sin(x * .83 + .8));
  const distant = blend * smoothBetween(-4.6, -27, s) * (1.5 + .51*Math.sin(x*.24) + .58*Math.sin(x*.097));
  const shore = smoothBetween(.82, 3.57, s);
  const edge = shore * (.71 + .17 * Math.sin(x * .86) + .14 * Math.cos(x * 2.3 + .84));
  const feather = .024 * smoothBetween(-12.20, -10.53, x);
  const end = .58 * smoothBetween(-104.4, shoreEnd, x);
  const clearing=smoothBetween(-87.5,-90,x)*smoothBetween(-104.5,-102.8,x)
    *smoothBetween(-19.3,-17.4,z)*smoothBetween(-7.1,-8.7,z);
  const underCabin=.075*smoothBetween(-88.6,-90.2,x)*smoothBetween(-103.5,-102.2,x)
    *smoothBetween(-18.0,-16.8,z)*smoothBetween(cabin.front+.12,cabin.front-.33,z);
  return .189+(berm+distant-edge-feather-end)*(1-clearing)-underCabin;
}

function landGeometry() {
  const vertices = [], uv = [], index = [];
  const length = Math.ceil((-10.53 - shoreEnd) * 2.8);
  for (let row = 0; row <= length; row++) {
    const x = -10.53 + (shoreEnd + 10.53) * row / length;
    const taper = smoothBetween(-10.53, -16.7, x);
    for (let col = 0; col < offsets.length; col++) {
      const offset = offsets[col];
      const width = col < 9 ? .055 + .945*taper : .82+.18*taper;
      const edge = Math.max(0, Math.abs(offset)-1) * .098 * taper;
      const z = trailZ(x) + offset*width + edge*Math.sin(x * .66 + offset*.17);
      vertices.push(x, terrainHeight(x,z), z);
      uv.push(offset, taper);
      if (col && row) {
        const a = row*offsets.length+col;
        const b = a-offsets.length;
        index.push(b-1,a-1,b,b,a-1,a);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function makeLand(lamp) {
  const geometry=landGeometry();
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uLantern:{value:lamp}},
    vertexShader: /* glsl */ `
      varying vec3 p, w, n;
      varying vec2 band;
      void main() {
        p=position; band=uv;
        w=(modelMatrix*vec4(position,1.)).xyz;
        n=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uLantern;
      varying vec3 p,w,n;
      varying vec2 band;
      ${ZONE_BLEND}
      float hash(vec2 a) {return fract(sin(dot(a,vec2(128.1,313.7)))*43758.541);}
      float grain(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main() {
        vec4 k=journeyWeights(p.x);
        float wet=1.-dot(k,vec4(1.));
        vec3 stone=vec3(.029,.038,.049)*wet+vec3(.025,.033,.046)*k.x
          +vec3(.139,.079,.055)*k.y+vec3(.091,.133,.144)*k.z+vec3(.127,.092,.056)*k.w;
        vec3 scrub=vec3(.020,.036,.035)*wet+vec3(.018,.034,.040)*k.x
          +vec3(.11,.085,.055)*k.y+vec3(.065,.125,.122)*k.z+vec3(.059,.119,.090)*k.w;
        float wear=1.-smoothstep(.29,.88,abs(band.x + .45*(grain(p.xz*2.)-.5)));
        float low=grain(p.xz*1.65), high=grain(p.xz*10.4);
        float pebbles=grain(p.xz*26.3+low*1.3);
        float film=.65+.21*low+.21*high+.15*pebbles;
        float side=smoothstep(.0,.33,p.y);
        float brush=max(0.,dot(normalize(n),normalize(vec3(-.32,.84,.44))));
        float face=.61+.39*brush;
        vec3 base=mix(scrub,stone,wear)*film*face*(.82+.18*side);
        vec3 d=uLantern-w;
        base+=vec3(.094,.044,.014)*exp(-.92*dot(d,d))*(.55+.45*high);
        vec2 fire=(p.xz-vec2(-32.5,-9.02))/vec2(3.0,2.65);
        float glow=exp(-dot(fire,fire))*(.89+.11*sin(uTime*5.6));
        base+=vec3(.18,.078,.022)*glow*film*k.x;
        float porch=exp(-dot((p.xz-vec2(-98.6,-10.06))/vec2(2.85,2.28),
          (p.xz-vec2(-98.6,-10.06))/vec2(2.85,2.28)));
        base+=vec3(.08,.041,.013)*porch*k.w;
        gl_FragColor=vec4(base,1.);
        #include <colorspace_fragment>
      }`
  });
  return new THREE.Mesh(geometry,material);
}

function makeRidge(layer, viewWeather) {
  const random=seeded(5531 + layer*1221);
  const count=185;
  const positions=[], index=[];
  for (let i=0; i<=count; i++) {
    const u=i/count, x=5-u*152;
    const scale=[1.05,.78,1.26][layer];
    const cover=smoothBetween(-12,-42,x);
    const hill=Math.sin(x*.12+layer*2.03)*.7 + Math.sin(x*.226+layer*1.2)*.44;
    const ridge=(Math.pow(Math.abs(Math.sin(x*.096+layer*2.82)),1.22)*4.1+hill)*scale
      + [2.0,3.55,5.3][layer] + (random()-.2)*[.42,.68,.91][layer];
    const z=[-29,-46,-72][layer]+Math.cos(x*.083+layer)*1.7;
    positions.push(x,-.68,z,x,Math.max(.08,ridge*cover),z);
    if (i) {const n=i*2;index.push(n-2,n,n-1,n-1,n,n+1);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(index);
  const material=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    uniforms:{uLayer:{value:layer},uViewWeather:{value:viewWeather}},
    vertexShader: /* glsl */ `
      varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: /* glsl */ `
      uniform float uLayer;
      uniform vec4 uViewWeather;
      varying vec3 p;
      ${ZONE_BLEND}
      void main(){
        vec4 k=mix(journeyWeights(p.x),uViewWeather,.84);
        float far=uLayer*.5;
        float haze=exp(-max(p.y,0.)*.59);
        vec3 camp=mix(vec3(.008,.019,.029),vec3(.025,.045,.066),far);
        vec3 dusk=mix(vec3(.071,.039,.050),vec3(.186,.087,.082),far);
        vec3 wind=mix(vec3(.065,.105,.117),vec3(.166,.223,.252),far);
        float place=dot(k,vec4(1.));
        vec3 woods=mix(vec3(.046,.089,.069),vec3(.181,.226,.166),far);
        vec3 base=vec3(.003,.008,.014);
        vec3 rgb=base*(1.-place)+camp*k.x+dusk*k.y+wind*k.z+woods*k.w;
        rgb+=mix(vec3(.006,.011,.015),vec3(.016,.021,.023),far)*haze*place;
        float visible = min(1.,dot(uViewWeather,vec4(1.))*1.12);
        float fade=(1.-smoothstep(-30.,-15.,p.x))*smoothstep(-.65,.61,p.y);
        gl_FragColor=vec4(rgb,fade*visible*.97);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.renderOrder=-6+2-layer;
  return mesh;
}

export function createLandscape(lamp, viewWeather=new THREE.Vector4(0,0,0,0)) {
  const group=new THREE.Group();
  const land=makeLand(lamp);
  group.add(land,...[2,1,0].map(layer=>makeRidge(layer,viewWeather)));
  return {
    group,
    land,
    update(time) { land.material.uniforms.uTime.value=time; },
    dispose() {
      for (const child of group.children) {
        child.geometry.dispose();
        child.material.dispose();
      }
    }
  };
}
