// The mouse as it stands on screen, written as a binary STL for printing: millimetres, z up, lowest point on z = 0.
// What is below the floor (y = 0) is flattened onto it, as the floor hides it on screen: a flat base to stand on.
import * as THREE from 'three';

// skinned: [{ mesh, leaveOut(triangle corners, material index, on a piece of that material alone) }], solid: plain meshes; scale: 1 is life size
export function stlOf(skinned, solid, scale = 1) {
  const corners = [], v = new THREE.Vector3();
  const take = (mesh, place, leaveOut) => {
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry, position = geometry.attributes.position, list = geometry.index ? geometry.index.array : null;
    const done = [], at = i => done[i] || (done[i] = place(v.fromBufferAttribute(position, i), i).applyMatrix4(mesh.matrixWorld).clone());
    const count = list ? list.length : position.count, groups = geometry.groups.length ? geometry.groups : [{ start: 0, count, materialIndex: 0 }];
    // loose flaps (the fur spikes: a handful of triangles joined to nothing) are left off
    const root = Array.from({ length: position.count }, (_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, size = {};
    for (let k = 0; k < count; k += 3) for (const n of [1, 2]) root[find(list ? list[k + n] : k + n)] = find(list ? list[k] : k);
    const same = new Map();          // (the data keeps a vertex per colour: points in the same place are the same point)
    for (let i = 0; i < position.count; i++) {
      const place_ = `${position.getX(i).toFixed(6)} ${position.getY(i).toFixed(6)} ${position.getZ(i).toFixed(6)}`;
      if (same.has(place_)) root[find(i)] = find(same.get(place_)); else same.set(place_, i);
    }
    for (let k = 0; k < count; k += 3) { const r = find(list ? list[k] : k); size[r] = (size[r] || 0) + 1; }
    const kinds = {};
    for (const g of groups) for (let k = g.start; k < Math.min(g.start + g.count, count); k += 3) (kinds[find(list ? list[k] : k)] ||= new Set()).add(g.materialIndex);
    for (const g of groups) {
      for (let k = g.start; k < Math.min(g.start + g.count, count); k += 3) {
        const three = [0, 1, 2].map(n => list ? list[k + n] : k + n);
        if (size[find(three[0])] >= 8 && (!leaveOut || !leaveOut(three, g.materialIndex, kinds[find(three[0])].size === 1))) corners.push(...three.map(at));
      }
    }
  };
  for (const { mesh, leaveOut } of skinned) {
    mesh.skeleton.update();
    take(mesh, (p, i) => mesh.applyBoneTransform(i, p), leaveOut);
  }
  for (const mesh of solid) take(mesh, p => p);
  for (let k = 0; k < corners.length; k++) if (corners[k].y < 0) corners[k] = corners[k].clone().setY(0);
  const low = corners.reduce((least, p) => Math.min(least, p.y), Infinity), mm = 1000 * scale;
  const out = new DataView(new ArrayBuffer(84 + corners.length / 3 * 50));
  out.setUint32(80, corners.length / 3, true);
  const printed = p => new THREE.Vector3(p.x * mm, -p.z * mm, (p.y - low) * mm);
  for (let k = 0, at = 84; k < corners.length; k += 3, at += 50) {
    const [a, b, c] = [0, 1, 2].map(n => printed(corners[k + n]));
    const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    [normal, a, b, c].forEach((p, n) => { out.setFloat32(at + 12 * n, p.x, true); out.setFloat32(at + 12 * n + 4, p.y, true); out.setFloat32(at + 12 * n + 8, p.z, true); });
  }
  return out.buffer;
}
