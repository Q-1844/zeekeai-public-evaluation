import * as THREE from "../../../vendor/three/three.module.min.js";

// Arc-length sampling gives foot plants the same spacing on straights and bends.
export function shoreRoute(points) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z))
  );
  const point = new THREE.Vector3(), tangent = new THREE.Vector3();
  function frame(progress) {
    curve.getPointAt(progress, point);
    curve.getTangentAt(progress, tangent);
    return { point: [point.x, point.z], yaw: Math.atan2(tangent.x, tangent.z) };
  }
  return { frame, length: curve.getLength() };
}
