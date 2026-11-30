// The mascot's drawn-on features, and its paints: shared by the study page and the figurine export.
import * as THREE from 'three';
import { index, HEAD } from './mouse_rig.js';

// (no black outline round it: tried, and her verdict was "more disturbing than helping". Claws and whiskers soft grey: black made spiky paws)
export const PAINT = { pink: 0xf6d9d6, nose: 0x2a2323, eye: 0x050505, claw: 0xa99d95, pore: 0x8f837c, lid: 0x2a2323 };          // (everything else is paper white)

// the tuft, the smile and the sparkle for the skin `own` at rest. Each mesh: userData.bone, positions in the mouse's rest frame
export function features(own) {
  // the tuft on its head, its smile and the sparkle in its eyes, drawn on: each laid on the skin found by looking straight at it, and riding its bone
  const still = new THREE.Mesh(own, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), look = new THREE.Raycaster(), head = HEAD[index.head];
  still.updateMatrixWorld();
  const onSkin = (from, way) => { look.set(from, way); const hit = look.intersectObject(still)[0]; return hit ? hit.point.clone().addScaledVector(way, -0.0006) : null; };
  const fromAbove = (x, z) => onSkin(new THREE.Vector3(x, 0.3, z), new THREE.Vector3(0, -1, 0));
  const fromFront = (x, y) => onSkin(new THREE.Vector3(x, y, 0.3), new THREE.Vector3(0, 0, -1));
  const black = new THREE.MeshBasicMaterial({ color: 0x14110f });
  const ride = (thing, bone) => { thing.userData.bone = bone; return thing; };          // (placed as at rest; whoever uses it hangs it on that bone)
  const stroke = (points, thick) => ride(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, thick, 6), black), 'head');
  const drawn = [];
  const crown = fromAbove(0, head.z + 0.004);
  if (crown) for (const k of [-1, 0, 1]) drawn.push(stroke([crown.clone().add(new THREE.Vector3(0, -0.001, -0.001)), crown.clone().add(new THREE.Vector3(k * 0.0028, 0.0055, 0.0015)), crown.clone().add(new THREE.Vector3(k * 0.0062, 0.0078 - Math.abs(k) * 0.0012, 0.0068))], 0.00055));
  // the smile: a little way under the nose
  let tip = 0, height = 0;
  for (let y = 0.030; y < 0.062; y += 0.001) { const p = fromFront(0.0004, y); if (p && p.z > tip) { tip = p.z; height = y; } }
  const smile = [-0.0058, -0.0036, -0.0014, 0, 0.0014, 0.0036, 0.0058].map(x => fromFront(x, height - 0.0092 + 62 * x * x)).filter(Boolean);
  if (smile.length > 3) drawn.push(stroke(smile, 0.00050));
  for (const side of ['L', 'R']) {          // a white dot high on each eye
    const eye = HEAD[index['eye.' + side]], sx = Math.sign(eye.x);
    const way = new THREE.Vector3(-sx * 0.75, -0.28, -0.60).normalize(), spot = onSkin(eye.clone().addScaledVector(way, -0.05), way);
    if (!spot) continue;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.00105, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    dot.position.copy(spot);
    drawn.push(ride(dot, 'eye.' + side));
  }
  return drawn;
}
