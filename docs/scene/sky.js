import * as THREE from "../vendor/three/three.module.min.js";

/* One continuous, dark blue-silver environment, with a soft distant light
   rather than five artificial data columns. */
export function createSky(){
  const geometry=new THREE.SphereGeometry(98,36,24);
  const material=new THREE.ShaderMaterial({
    vertexShader:`varying vec3 vDirection; void main(){vDirection=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
      varying vec3 vDirection;
      void main(){
        vec3 d=normalize(vDirection);
        float horizon=exp(-abs(d.y+.035)*8.5);
        float broad=exp(-pow((d.x+.11)*2.8,2.0))*horizon*clamp(.7-d.z*.3,0.0,1.0);
        vec3 sky=vec3(.004,.009,.018)+horizon*vec3(.012,.024,.041);
        sky+=broad*vec3(.024,.044,.063);
        float dim=1.0-smoothstep(.15,1.0,abs(d.y));
        sky*=.76+.24*dim;
        gl_FragColor=vec4(sky,1.0);
        #include <colorspace_fragment>
      }`,side:THREE.BackSide,depthWrite:false,depthTest:false
  });
  const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=-10;mesh.frustumCulled=false;
  return {mesh,dispose(){geometry.dispose();material.dispose();}};
}

export function createMist(){
  const geometry=new THREE.PlaneGeometry(74,4.6),material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform float uTime;varying vec2 vUv;
      void main(){float shape=exp(-pow((vUv.y-.12)*4.2,2.0));
        float side=sin(vUv.x*3.14159265);float drift=.72+.16*sin(vUv.x*27.0+uTime*.08)+.10*cos(vUv.x*63.0-uTime*.11);
        gl_FragColor=vec4(.20,.31,.39,shape*side*drift*.085);
        #include <colorspace_fragment>
      }`,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
  });
  const group=new THREE.Group();
  for(const z of [-22,-13,-5]){const mesh=new THREE.Mesh(geometry,material);mesh.position.set(0,1.9,z);mesh.renderOrder=2;group.add(mesh);}
  return {mesh:group,material,dispose(){geometry.dispose();material.dispose();}};
}
