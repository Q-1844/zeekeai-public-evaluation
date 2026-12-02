import * as THREE from "../vendor/three/three.module.min.js";

const vertex = /* glsl */ `
  attribute vec4 aTop;
  attribute vec4 aBottom;
  attribute vec4 aPerspective;
  attribute vec3 aSize;
  varying vec2 vUv;
  varying vec3 vSize;
  void main() {
    vec2 corner = mix(mix(aBottom.xy, aBottom.zw, uv.x),
      mix(aTop.xy, aTop.zw, uv.x), uv.y);
    float w = mix(mix(aPerspective.z, aPerspective.w, uv.x),
      mix(aPerspective.x, aPerspective.y, uv.x), uv.y);
    vUv = uv;
    vSize = aSize;
    gl_Position = vec4(corner * w, 0.0, w);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uBuffer;
  varying vec2 vUv;
  varying vec3 vSize;

  void main() {
    vec2 corner = abs((vUv - .5) * vSize.xy) - .5 * vSize.xy + vSize.z;
    float edge = vSize.z - length(max(corner, 0.0)) - min(max(corner.x, corner.y), 0.0);
    vec2 gradient = vec2(dFdx(edge), dFdy(edge));
    if (edge < 0.0 || edge >= 5.5) discard;
    vec2 inward = gradient / max(length(gradient), .0001);
    vec2 at = gl_FragCoord.xy / uBuffer;
    // A polished edge has a steep normal at the cut and flattens into the pane.
    float bevel = pow(1.0 - edge / 5.5, 1.55);
    vec2 displaced = clamp(at + inward * (3.5 + bevel * 13.5) / uBuffer, vec2(.001), vec2(.999));
    vec3 rain = texture2D(uScene, displaced).rgb;
    float catchLight = .19 + pow(max(0.0, dot(inward, vec2(.46, -.89))), 3.0) * .81;
    float reflection = exp(-pow((edge - 1.35) * 1.19, 2.0)) * catchLight;
    vec3 silver = vec3(.22, .260, .29) * reflection;
    float coverage = smoothstep(0.0, .74, edge) * (1.0 - smoothstep(2.6, 5.5, edge));
    gl_FragColor = vec4(rain * (1.0 + bevel * .48) + silver, coverage * .72);
    #include <colorspace_fragment>
  }
`;

// Map each transformed DOM face back onto the very same render texture used
// by the wet window. Only the bevel samples displaced rain; the face stays clear.
export class PanelOptics {
  constructor(sceneTexture) {
    this.panels = [...document.querySelectorAll(".float-card, .weather-controls, .task-dialog")];
    const plane = new THREE.PlaneGeometry(2, 2);
    const geometry = new THREE.InstancedBufferGeometry().copy(plane);
    plane.dispose();
    this.geometry = geometry;
    this.attributes = Object.fromEntries(Object.entries({ aTop: 4, aBottom: 4, aPerspective: 4, aSize: 3 })
      .map(([name, size]) => {
        const attribute = new THREE.InstancedBufferAttribute(new Float32Array(this.panels.length * size), size);
        geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
        return [name, attribute];
      }));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScene: { value: sceneTexture }, uBuffer: { value: new THREE.Vector2() } },
      vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthTest: false, depthWrite: false
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  update({ width, height }, buffer) {
    let index = 0;
    this.material.uniforms.uBuffer.value.set(buffer.width, buffer.height);
    const { aTop, aBottom, aPerspective, aSize } = this.attributes;
    const dialogs = document.querySelectorAll(".task-dialog[open]");
    const modal = dialogs[dialogs.length - 1];
    for (const panel of modal ? [modal] : this.panels) {
      const rect = panel.getBoundingClientRect();
      if (!rect.width || rect.right <= 0 || rect.left >= width || rect.bottom <= 0 || rect.top >= height) continue;
      const style = getComputedStyle(panel);
      if (style.visibility !== "visible") continue;
      const w = panel.offsetWidth, h = panel.offsetHeight;
      const points = [[0, 0], [w, 0], [0, h], [w, h]];
      let projected = points.map(([x, y]) => [rect.left + x, rect.top + y, 1]);
      if (style.transform !== "none") {
        const [ox, oy] = style.transformOrigin.split(" ").map(parseFloat);
        const matrix = new DOMMatrixReadOnly(style.transform);
        const corners = points.map(([x, y]) => {
          const point = matrix.transformPoint(new DOMPoint(x - ox, y - oy));
          return [point.x / point.w, point.y / point.w, point.w];
        });
        const left = Math.min(...corners.map(point => point[0]));
        const top = Math.min(...corners.map(point => point[1]));
        projected = corners.map(([x, y, depth]) => [x - left + rect.left, y - top + rect.top, depth]);
      }
      const [tl, tr, bl, br] = projected.map(([x, y, depth]) => [x / width * 2 - 1, 1 - y / height * 2, depth]);
      aTop.setXYZW(index, tl[0], tl[1], tr[0], tr[1]);
      aBottom.setXYZW(index, bl[0], bl[1], br[0], br[1]);
      aPerspective.setXYZW(index, tl[2], tr[2], bl[2], br[2]);
      aSize.setXYZ(index++, w, h, parseFloat(style.borderTopLeftRadius) || 0);
    }
    this.geometry.instanceCount = index;
    for (const attribute of Object.values(this.attributes)) attribute.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
