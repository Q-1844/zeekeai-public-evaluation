import * as THREE from "../../../vendor/three/three.module.min.js";

// Rain at midnight. A slate-blue wayfarer in bound oilcloth, a faded ochre
// scarf and a hand-sized brass lamp. The hood peaks back over a shadowed face.
// The cloak hangs from the clavicles, the wrist closes around the lamp bail,
// and two leather soles take the weight on a wet stone path.
export function surface(columns,rows,reverse=false) {
  const count=(columns+1)*(rows+1);
  const position=new THREE.BufferAttribute(new Float32Array(count*3),3);
  const uv=new Float32Array(count*2), faces=[];
  let i=0;
  for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++){
    uv[i*2]=x/columns;uv[i*2+1]=y/rows;
    if(x<columns&&y<rows){
      const next=i+columns+1;
      if(reverse)faces.push(i,next,i+1,i+1,next,next+1);
      else faces.push(i,i+1,next,i+1,next+1,next);
    }
    i++;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",position);
  geo.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geo.setIndex(faces);
  return {geo,paint(sample) {
    for(let i=0;i<count;i++){
      const point=sample(uv[i*2],uv[i*2+1]);
      position.setXYZ(i,point[0],point[1],point[2]);
    }
    position.needsUpdate=true;
    geo.computeVertexNormals();
  }};
}

export function profile(points,t) {
  const s=t*(points.length-1),i=Math.min(points.length-2,Math.floor(s)),f=s-i;
  const a=points[Math.max(i-1,0)], b=points[i], c=points[i+1], d=points[Math.min(i+2,points.length-1)];
  return b.map((p,j)=>p+.5*f*((c[j]-a[j])+f*((2*a[j]-5*p+4*c[j]-d[j])+f*(3*p-a[j]-3*c[j]+d[j]))));
}

// Continuous tailored cross-sections: [height, width, depth, center Z].
export function loft(points,columns=24) {
  const shell=surface(columns,points.length*3);
  shell.paint((u,v)=>{
    const [y,rx,rz,z]=profile(points,v),a=u*Math.PI*2;
    return [Math.sin(a)*Math.max(.001,rx),y,z+Math.cos(a)*Math.max(.001,rz)];
  });
  return shell.geo;
}

export function pigment(color, options, lamp) {
  const {cloth=0,trim=0,shine=.23,emit=0,edge=.65,eyes=0}=options;
  return new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    uniforms:{
      uBounce:{value:new THREE.Vector3()},uTint:{value:new THREE.Color(color)},uLamp:{value:lamp},uCloth:{value:cloth},
      uShine:{value:shine},uEmit:{value:emit},uTrim:{value:trim},uEdge:{value:edge},uEyes:{value:eyes}
    },
    vertexShader:/* glsl */ `
      varying vec3 p,n,w;
      varying vec2 pattern;
      void main(){
        pattern=uv;
        w=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        p=mv.xyz;n=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:/* glsl */ `
      uniform vec3 uTint,uLamp,uBounce;
      uniform float uCloth,uShine,uEmit,uTrim,uEdge,uEyes;
      varying vec3 p,n,w;
      varying vec2 pattern;
      void main(){
        vec3 normal=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 view=normalize(-p);
        vec3 key=normalize(mat3(viewMatrix)*vec3(-.87,.88,.51));
        vec3 back=normalize(mat3(viewMatrix)*vec3(.49,.40,-.92));
        vec3 toLamp=(viewMatrix*vec4(uLamp-w,0.)).xyz;
        float reach=length(toLamp);
        vec3 light=toLamp/max(.02,reach);
        float bright=max(0.,dot(normal,key)), rim=pow(1.-max(0.,dot(normal,view)),2.5);
        float warm=max(0.,dot(normal,light))*exp(-reach*2.35);
        vec2 dx=fwidth(pattern);
        float fabricGate=1.-smoothstep(.002,.011,max(dx.x,dx.y));
        float weave=sin((pattern.x+pattern.y*.19)*1950.)*sin(pattern.y*1016.);
        float crease=.95+.055*sin(pattern.x*137.1+pattern.y*18.3);
        float minEdge=min(pattern.x,1.-pattern.x);
        float hem=1.-smoothstep(.90,.951,pattern.y);
        float border=1.-smoothstep(.019,.041,minEdge);
        float stitch=(1.-smoothstep(.0017,.005,abs(minEdge-.027)))*smoothstep(.44,.67,sin(pattern.y*209.))
          +(1.-smoothstep(.002,.0055,abs(pattern.y-.948)))*smoothstep(.50,.67,sin(pattern.x*552.));
        vec3 tint=uTint*(1.+uCloth*(weave*.11*fabricGate+crease-.98));
        tint=mix(tint,tint*.46,uTrim*max(border,(1.-hem)*.70));
        tint=mix(tint,vec3(.14,.22,.19),uTrim*stitch*.61);
        float spec=pow(max(0.,dot(normal,normalize(key+view))),22.)*uShine;
        vec3 rgb=tint*(vec3(.35,.43,.49)+bright*vec3(.44,.53,.57))*uEdge
          + vec3(.075,.137,.148)*rim*max(0.,dot(normal,back))*uEdge
          + vec3(.33,.54,.60)*spec*.37 + vec3(.88,.36,.10)*warm*.56 + uTint*uEmit;
        // A local wash from the screen or pier lamp, without another scene light.
        float facing=max(0.,dot(normal,mat3(viewMatrix)*vec3(-.94,.23,-.24)));
        rgb+=uBounce*facing*(.32+rim*.68)*uEdge;
        gl_FragColor=vec4(rgb*(1.-uEyes*.12),1.);
        #include <colorspace_fragment>
      }
    `
  });
}

// A sleeve uses one skin over the joint. The curved centerline softens the
// elbow or knee fold without changing the anchors solved by the rig.
export function sleeve(material,widths) {
  const shell=surface(14,18,true);
  const mesh=new THREE.Mesh(shell.geo,material);
  mesh.frustumCulled=false;
  const path=new THREE.CatmullRomCurve3(Array.from({length:5},()=>new THREE.Vector3()));
  const center=new THREE.Vector3(),dir=new THREE.Vector3(),xAxis=new THREE.Vector3(),zAxis=new THREE.Vector3();
  let previous=NaN;
  return {mesh,pose(a,joint,b,forward){
    path.points[0].lerpVectors(a,joint,-.07);
    path.points[1].lerpVectors(a,joint,.57);
    path.points[2].copy(joint);
    path.points[3].lerpVectors(joint,b,.48);
    path.points[4].lerpVectors(joint,b,1.05);
    previous=NaN;
    shell.paint((u,v)=>{
      if(v!==previous){
        path.getPoint(v,center);
        path.getTangent(v,dir);
        xAxis.crossVectors(dir,forward).normalize();
        zAxis.crossVectors(xAxis,dir).normalize();
        previous=v;
      }
      const interval=v*(widths.length-1),i=Math.min(widths.length-2,Math.floor(interval));
      const r=THREE.MathUtils.lerp(widths[i],widths[i+1],interval-i);
      const a=u*Math.PI*2;
      const bunch=1+.064*Math.sin(v*66+a*3)*Math.exp(-Math.pow((v-.53)*8,2));
      const x=Math.sin(a)*r*bunch,z=Math.cos(a)*r*bunch*.86;
      return [center.x+xAxis.x*x+zAxis.x*z,center.y+xAxis.y*x+zAxis.y*z,center.z+xAxis.z*x+zAxis.z*z];
    });
  }};
}
