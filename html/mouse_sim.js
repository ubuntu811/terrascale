// Mice in a terrarium, to leave running on a second screen. Unlinked on purpose.
// The mouse itself (body and every pose) is mouse_rig.js, shared with the study page.
import * as THREE from 'three';
import FULL from './mouse_full.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { index, clamp, ease, time, createBody, solve, croissant, curled, mix, tuck, rearing, eating, drinking, drinkingMouth, DRINK, draped, onRidge, jumping, galloping, trotting, flying, FLY, walking, creeping, CREEP, lean,
  swivel, sway, turnHead, heels, settle, footing, grip, turnY, JUMP, GALLOP, TROT, WALK, CROUCH } from './mouse_rig.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (v, goal, most) => v + clamp(goal - v, -most, most);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ---------- scene ----------
const canvas = document.getElementById('cage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12181a);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.minDistance = 0.18;
controls.maxPolarAngle = 1.45;
controls.minAzimuthAngle = -1.1;
controls.maxAzimuthAngle = 1.1;
const LOOK_AT = V(0, 0.09, 0);
let fitted = false;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const far = Math.max(0.72 / (half * camera.aspect), 0.34 / half) + 0.2;
  controls.maxDistance = far * 1.3;
  if (!fitted) camera.position.set(0, LOOK_AT.y + far * 0.40, far * 0.92);
  fitted = true;
  controls.target.copy(LOOK_AT);
}
window.addEventListener('resize', resize);
resize();

scene.add(new THREE.HemisphereLight(0xfff1dc, 0x1c1712, 1.5));
const lamp = new THREE.DirectionalLight(0xffe3b8, 2.3);
lamp.position.set(0.45, 1.2, 0.7);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
Object.assign(lamp.shadow.camera, { left: -0.8, right: 0.8, top: 0.7, bottom: -0.5, near: 0.3, far: 3 });
lamp.shadow.bias = -0.0005;
lamp.shadow.normalBias = 0.003;
scene.add(lamp);

let seeded = 11;          // (the furniture stands the same every visit)
const dice = (a, b) => a + (b - a) * ((seeded = (seeded * 16807) % 2147483647) / 2147483647);
const matte = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const WOOD = matte(0x5a3b22), PALE = matte(0xc08650), IRON = matte(0x4a4f52);
function add(geometry, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d, x, y, z, material, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);

// ---------- floor: sawdust, loose shavings, pebbles, stones, moss ----------
const WALLS = { x0: -0.63, x1: 0.63, z0: -0.31, z1: 0.33 };
function sawdust() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#86673f'; g.fillRect(0, 0, c.width, c.height);
  const tones = ['#a9855a', '#c29d6e', '#7a5a39', '#b48e60', '#d0b183', '#695033'];
  for (let i = 0; i < 6000; i++) {
    g.save();
    g.translate(dice(0, c.width), dice(0, c.height));
    g.rotate(dice(0, Math.PI));
    g.fillStyle = tones[Math.floor(dice(0, tones.length - 0.01))];
    const a = dice(4, 12), b = dice(2, 5);
    g.beginPath(); g.moveTo(-a, 0); g.lineTo(0, -b); g.lineTo(a, 0); g.lineTo(0, b); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const floor = add(new THREE.PlaneGeometry(1.34, 0.72), new THREE.MeshStandardMaterial({ map: sawdust(), roughness: 1 }), 0, 0, 0.01);
floor.rotation.x = -Math.PI / 2;
floor.castShadow = false;
for (const [w, d, x, z] of [[1.36, 0.02, 0, 0.37], [1.36, 0.02, 0, -0.35], [0.02, 0.74, -0.67, 0.01], [0.02, 0.74, 0.67, 0.01]]) box(w, 0.05, d, x, 0.005, z, WOOD);
box(1.36, 0.55, 0.01, 0, 0.275, -0.365, matte(0x3a2a1c));
{
  const curls = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.28, 3, 7, 3.6), matte(0xffffff), 420);          // wood shavings
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < 420; i++) {
    const r = dice(0.004, 0.009);
    q.setFromEuler(e.set(Math.PI / 2 + dice(-0.35, 0.35), dice(-0.35, 0.35), dice(0, 6.28)));
    m.compose(V(dice(-0.64, 0.64), 0.0014, dice(-0.32, 0.34)), q, V(r, r, r * 0.8));
    curls.setMatrixAt(i, m);
    curls.setColorAt(i, c.set([0xc9a473, 0xb48b5c, 0xdcc094, 0x9a764c][i % 4]));
  }
  curls.receiveShadow = true;
  scene.add(curls);
}

// stones: pebbles in a bed front left, a few big flat ones; the mice walk over them
const PEBBLES = [];                                   // x, z, radius, height
for (let i = 0; i < 150; i++) {
  const r = dice(0.007, 0.018);
  PEBBLES.push([dice(-0.60, -0.28), dice(0.08, 0.31), r, r * dice(0.35, 0.6)]);
}
for (const rock of [[0.22, 0.22, 0.055, 0.020], [0.33, 0.27, 0.032, 0.014], [-0.16, 0.25, 0.026, 0.012], [0.48, 0.05, 0.045, 0.018], [-0.12, -0.06, 0.022, 0.010]]) PEBBLES.push(rock);
{
  const dome = new THREE.LatheGeometry(Array.from({ length: 7 }, (_, i) => new THREE.Vector2(1 - i / 6, 1 - (1 - i / 6) ** 2)), 14);
  const stones = new THREE.InstancedMesh(dome, new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), PEBBLES.length);
  const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion();
  PEBBLES.forEach(([x, z, r, h], i) => {
    m.compose(V(x, 0, z), q.setFromAxisAngle(UP, dice(0, 6.28)), V(r, h, r * dice(0.85, 1.0)));
    stones.setMatrixAt(i, m);
    stones.setColorAt(i, c.set([0x8d8a84, 0x6f6a63, 0xa49e93, 0x7c7168, 0x5d5a57][i % 5]));
  });
  stones.castShadow = stones.receiveShadow = true;
  scene.add(stones);
  const moss = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), matte(0xffffff), 500);
  const patches = [[0.20, 0.16, 0.05], [0.55, -0.05, 0.06], [-0.22, 0.06, 0.035], [0.0, -0.24, 0.05], [0.40, 0.30, 0.04]];
  for (let i = 0; i < 500; i++) {
    const [px, pz, spread] = patches[i % patches.length], a = dice(0, 6.28), d = Math.sqrt(dice(0, 1)) * spread, r = dice(0.0025, 0.006);
    m.compose(V(px + Math.cos(a) * d, r * 0.25, pz + Math.sin(a) * d * 0.7), q.setFromAxisAngle(UP, a), V(r, r * 0.55, r));
    moss.setMatrixAt(i, m);
    moss.setColorAt(i, c.set([0x4e6b2f, 0x62803a, 0x3d5726, 0x728f44][i % 4]));
  }
  moss.receiveShadow = true;
  scene.add(moss);
}

// ---------- the twig in the middle: a trunk off the floor with two branches ----------
const curve = points => new THREE.CatmullRomCurve3(points.map(p => V(...p)));
const TRUNK = curve([[-0.20, 0.010, 0.15], [-0.10, 0.028, 0.10], [-0.01, 0.075, 0.03], [0.05, 0.135, -0.05], [0.07, 0.19, -0.16], [0.05, 0.215, -0.24]]);
const trunkR = u => 0.019 - 0.009 * u;
const LIMBS_ = [
  { from: 0.46, points: [[0.09, 0.115, 0.0], [0.18, 0.145, 0.03], [0.28, 0.155, 0.03], [0.37, 0.175, 0.08]], r: u => 0.013 - 0.005 * u },
  { from: 0.66, points: [[-0.01, 0.185, -0.08], [-0.10, 0.20, -0.06], [-0.17, 0.215, -0.02], [-0.24, 0.215, 0.03]], r: u => 0.012 - 0.005 * u },
];
const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
// a rough tube: ridges along it, knots, bark in a few browns
function wood(path, radius, rings, sides = 18) {
  const pos = [], col = [], idx = [], tones = [new THREE.Color(0x5c4630), new THREE.Color(0x46331f), new THREE.Color(0x75593a), new THREE.Color(0x8b7552)];
  const knots = Array.from({ length: 5 }, () => [dice(0.08, 0.92), dice(0, 6.28)]);
  for (let r = 0; r <= rings; r++) {
    const u = r / rings, c = path.getPointAt(u), t = path.getTangentAt(u);
    const side = V(0, 0, 0).crossVectors(UP, t).normalize(), top = V(0, 0, 0).crossVectors(t, side).normalize();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * 2 * Math.PI;
      let swell = 1 + 0.07 * Math.sin(a * 7 + Math.sin(u * 23) * 1.8) + 0.05 * Math.sin(a * 3 - u * 41) + 0.04 * Math.sin(u * 90 + a * 2);
      let knot = 0;
      for (const [ku, ka] of knots) knot = Math.max(knot, Math.exp(-(((u - ku) / 0.025) ** 2) - (wrap(a - ka) / 0.5) ** 2));
      swell += 0.35 * knot;
      const p = c.clone().addScaledVector(side, Math.cos(a) * radius(u) * swell).addScaledVector(top, Math.sin(a) * radius(u) * swell);
      pos.push(p.x, p.y, p.z);
      const shade = knot > 0.4 ? tones[1] : swell > 1.06 ? tones[2] : swell < 0.94 ? tones[1] : Math.sin(a * 11 + u * 130) > 0.8 ? tones[3] : tones[0];
      col.push(shade.r, shade.g, shade.b);
    }
    if (r) for (let k = 0; k < sides; k++) {
      const a = (r - 1) * sides + k, b = (r - 1) * sides + (k + 1) % sides;
      idx.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  for (const [ring, flip] of [[0, true], [rings, false]]) {          // the broken ends, pale
    const c = path.getPointAt(ring / rings), centre = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    col.push(0.45, 0.30, 0.16);
    for (let k = 0; k < sides; k++) {
      const a = ring * sides + k, b = ring * sides + (k + 1) % sides;
      idx.push(centre, flip ? b : a, flip ? a : b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return add(g, bark, 0, 0, 0);
}
const leafShape = new THREE.Shape();
leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.011, 0.010, 0, 0.032); leafShape.quadraticCurveTo(-0.011, 0.010, 0, 0);
const leafGeometry = new THREE.ShapeGeometry(leafShape, 6);
const leaves = [0x5f7d33, 0x73933f, 0x4b672a, 0x93893a].map(c => matte(c, { side: THREE.DoubleSide }));
function sprig(at, out, thick) {
  const end = at.clone().add(out);
  wood(new THREE.CatmullRomCurve3([at, at.clone().addScaledVector(out, 0.55).add(V(0, 0.008, 0)), end]), u => thick * (1 - 0.7 * u), 14, 7);
  for (let i = 0; i < 4; i++) {
    const leaf = add(leafGeometry, pick(leaves), end.x, end.y, end.z);
    leaf.rotation.set(dice(-1.3, -0.2), dice(0, 6.28), dice(-0.5, 0.5), 'YXZ');
    leaf.position.addScaledVector(out, -0.12 * i);
  }
}
wood(TRUNK, trunkR, 110);
const ROUTES = [{ points: TRUNK.getSpacedPoints(60), radius: trunkR }];          // the ways up: along the trunk, or off it onto a branch
for (const limb of LIMBS_) {
  const root = TRUNK.getPointAt(limb.from), path = new THREE.CatmullRomCurve3([root, ...limb.points.map(p => V(...p))]);
  wood(path, limb.r, 70);
  const lower = TRUNK.getSpacedPoints(60).slice(0, Math.floor(limb.from * 60) - 1);
  ROUTES.push({ points: [...lower, ...path.getSpacedPoints(40).slice(2)], radius: null, limb });
  sprig(path.getPointAt(0.55), V(dice(-0.02, 0.02), dice(0.03, 0.05), dice(-0.05, -0.02)), 0.0035);
  sprig(path.getPointAt(1), V((path.getPointAt(1).x - root.x) * 0.15, 0.035, 0.012), 0.004);
}
sprig(TRUNK.getPointAt(1), V(0.02, 0.05, -0.03), 0.005);
sprig(TRUNK.getPointAt(0.33), V(-0.05, 0.035, -0.04), 0.0045);
sprig(TRUNK.getPointAt(0.78), V(0.07, 0.03, -0.03), 0.004);
for (const route of ROUTES) {
  const path = new THREE.CatmullRomCurve3(route.points);
  route.path = path;
  route.length = path.getLength();
  if (route.limb) {          // as thick as the trunk up to the fork, then as thick as the branch
    const { limb } = route, fork = (TRUNK.getLength() * limb.from) / route.length;
    route.radius = u => u < fork ? trunkR((u / fork) * limb.from) : limb.r((u - fork) / (1 - fork));
  }
}

// ---------- house, dish, nest, wheel ----------
const HOUSE = { x0: 0.37, x1: 0.62, z0: -0.35, z1: -0.20 };
box(0.24, 0.11, 0.12, 0.50, 0.055, -0.285, PALE);
for (const side of [-1, 1]) box(0.14, 0.012, 0.145, 0.50 + side * 0.063, 0.131, -0.285, matte(0x8f3a30)).rotation.z = -side * 0.42;
box(0.07, 0.07, 0.004, 0.46, 0.036, -0.224, matte(0x1a120c));
const DISH = V(0.47, 0, 0.20);
add(new THREE.CylinderGeometry(0.045, 0.036, 0.015, 24), matte(0x9aa6a8), DISH.x, 0.0075, DISH.z);
for (let i = 0; i < 16; i++) add(new THREE.SphereGeometry(0.005, 6, 5), matte(0xc7a04a), DISH.x + dice(-0.028, 0.028), 0.017, DISH.z + dice(-0.028, 0.028));
const NEST = V(0.46, 0, -0.07);
{
  const straw = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.034, 4), matte(0xd8c48a), 320);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 320; i++) {
    const a = dice(0, 6.28), d = dice(0.045, 0.085);
    m.compose(V(NEST.x + Math.cos(a) * d, dice(0.001, 0.012), NEST.z + Math.sin(a) * d * 0.85), q.setFromEuler(e.set(Math.PI / 2 + dice(-0.25, 0.25), 0, -a + dice(-0.5, 0.5), 'YXZ')), V(1, 1, 1));
    straw.setMatrixAt(i, m);
  }
  straw.castShadow = straw.receiveShadow = true;
  scene.add(straw);
}

const R = 0.20, HUB = V(-0.45, R + 0.022, -0.2);
const drum = new THREE.Group();
drum.position.copy(HUB);
scene.add(drum);
for (const z of [-0.055, 0.055]) {
  add(new THREE.TorusGeometry(R + 0.004, 0.006, 8, 72), IRON, 0, 0, z, drum);
  for (let i = 0; i < 4; i++) box(2 * R, 0.009, 0.006, 0, 0, Math.sign(z) * 0.058, WOOD, drum).rotation.z = (i * Math.PI) / 4;
}
for (let i = 0; i < 56; i++) {
  const a = (i / 56) * 2 * Math.PI;
  box(0.012, 0.004, 0.11, Math.cos(a) * (R + 0.003), Math.sin(a) * (R + 0.003), 0, WOOD, drum).rotation.z = a + Math.PI / 2;
}
box(0.03, 0.03, 0.15, HUB.x, HUB.y, HUB.z, IRON);
for (const side of [-1, 1]) box(0.022, HUB.y, 0.012, HUB.x + side * 0.07, HUB.y / 2, HUB.z - 0.078, WOOD).rotation.z = side * 0.30;

// ---------- the water bottle: hung on the right-hand end, its metal spout slanting down to where a sat-up mouse's mouth is ----------
const BOTTLE = { z: 0.065, tip: V(0.598, drinkingMouth()[1], 0.065) };
const bubble = (() => {
  const along = new THREE.Vector3(DRINK.along[2], DRINK.along[1], 0).normalize();          // (the mouse faces +x: its forward is x)
  const tube = add(new THREE.CylinderGeometry(DRINK.tube, DRINK.tube, 0.066, 14), new THREE.MeshStandardMaterial({ color: 0xd7dde0, metalness: 0.7, roughness: 0.28 }), 0, 0, 0);
  tube.quaternion.setFromUnitVectors(UP, along);
  tube.position.copy(BOTTLE.tip).addScaledVector(along, 0.033);
  add(new THREE.SphereGeometry(DRINK.tube * 1.05, 10, 8), matte(0x8f999e), BOTTLE.tip.x, BOTTLE.tip.y, BOTTLE.z);
  const neck = BOTTLE.tip.clone().addScaledVector(along, 0.066);
  add(new THREE.CylinderGeometry(0.014, 0.010, 0.018, 20), matte(0xb0392c), neck.x, neck.y + 0.006, BOTTLE.z);          // the cap
  const x = neck.x, foot = neck.y + 0.015, tall = 0.12;
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8f2, roughness: 0.12, transparent: true, opacity: 0.28, depthWrite: false });
  add(new THREE.CylinderGeometry(0.027, 0.027, tall, 28), glass, x, foot + tall / 2, BOTTLE.z).castShadow = false;
  add(new THREE.CylinderGeometry(0.0245, 0.0245, tall * 0.68, 24), new THREE.MeshStandardMaterial({ color: 0x6fb6d9, roughness: 0.2, transparent: true, opacity: 0.45, depthWrite: false }), x, foot + tall * 0.35, BOTTLE.z).castShadow = false;
  for (const y of [foot + 0.025, foot + 0.09]) add(new THREE.TorusGeometry(0.029, 0.0022, 8, 36), IRON, x, y, BOTTLE.z).rotation.x = Math.PI / 2;
  box(0.012, foot + 0.11, 0.012, 0.668, (foot + 0.11) / 2, BOTTLE.z, WOOD);          // the post it hangs on
  const bubble = add(new THREE.SphereGeometry(0.0032, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.8 }), x, foot, BOTTLE.z);
  bubble.visible = false;
  bubble.userData = { foot: foot + 0.006, top: foot + tall * 0.66 };
  return bubble;
})();

// ---------- what is in the way ----------
const SOLID = [HOUSE, { x0: HUB.x - 0.19, x1: HUB.x + 0.19, z0: -0.36, z1: HUB.z + 0.068 },
  { x0: -0.035, x1: 0.075, z0: -0.075, z1: 0.055 }, { x0: -0.095, x1: -0.025, z0: 0.045, z1: 0.115 }];          // (the trunk at a height one can neither step over nor pass under)
const BODY = [[0.055, 0.018], [0.0, 0.032], [-0.065, 0.030]];          // nose, middle, rump: how far ahead, how wide

function keepIn(pos, heading) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  for (let pass = 0; pass < 2; pass++) {
    for (const [ahead, r] of BODY) {
      const x = pos.x + fx * ahead, z = pos.z + fz * ahead;
      pos.x += Math.max(0, WALLS.x0 + r - x) - Math.max(0, x - (WALLS.x1 - r));
      pos.z += Math.max(0, WALLS.z0 + r - z) - Math.max(0, z - (WALLS.z1 - r));
      for (const b of SOLID) {
        const px = pos.x + fx * ahead, pz = pos.z + fz * ahead;
        const out = [px - (b.x0 - r), b.x1 + r - px, pz - (b.z0 - r), b.z1 + r - pz];
        if (Math.min(...out) <= 0) continue;
        const side = out.indexOf(Math.min(...out));
        if (side === 0) pos.x -= out[0]; else if (side === 1) pos.x += out[1]; else if (side === 2) pos.z -= out[2]; else pos.z += out[3];
      }
    }
  }
}
const free = (x, z) => x > WALLS.x0 + 0.05 && x < WALLS.x1 - 0.05 && z > WALLS.z0 + 0.05 && z < WALLS.z1 - 0.05 && !SOLID.some(b => x > b.x0 - 0.05 && x < b.x1 + 0.05 && z > b.z0 - 0.05 && z < b.z1 + 0.05);

// ---------- finding the way: straight if nothing is in it, else by the corners of what is (they walked into things until they gave up and arrived by magic: her) ----------
const ROOM = 0.042;          // how far round a thing a mouse goes
const corners = SOLID.flatMap(b => [[b.x0 - ROOM, b.z0 - ROOM], [b.x1 + ROOM, b.z0 - ROOM], [b.x0 - ROOM, b.z1 + ROOM], [b.x1 + ROOM, b.z1 + ROOM]])
  .filter(([x, z]) => x > WALLS.x0 + 0.03 && x < WALLS.x1 - 0.03 && z > WALLS.z0 + 0.03 && z < WALLS.z1 - 0.03 && !SOLID.some(b => x > b.x0 - ROOM * 0.9 && x < b.x1 + ROOM * 0.9 && z > b.z0 - ROOM * 0.9 && z < b.z1 + ROOM * 0.9));
function clear(ax, az, bx, bz) {          // nothing between a and b (by a little less room than the corners keep)
  const r = ROOM * 0.7;
  return !SOLID.some(b => {
    let lo = 0, hi = 1;
    for (const [from, d, min, max] of [[ax, bx - ax, b.x0 - r, b.x1 + r], [az, bz - az, b.z0 - r, b.z1 + r]]) {
      if (Math.abs(d) < 1e-9) { if (from < min || from > max) return false; continue; }
      const t0 = (min - from) / d, t1 = (max - from) / d;
      lo = Math.max(lo, Math.min(t0, t1));
      hi = Math.min(hi, Math.max(t0, t1));
    }
    return lo < hi;
  });
}
// the first point to head for on the shortest way from a to b
function wayTo(ax, az, bx, bz) {
  if (clear(ax, az, bx, bz)) return [bx, bz];
  const nodes = [[bx, bz], ...corners], far = nodes.map(() => Infinity), done = nodes.map(() => false);
  far[0] = 0;          // (worked out backwards from the goal)
  const next = nodes.map(() => 0);
  for (;;) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++) if (!done[k] && far[k] < Infinity && (i < 0 || far[k] < far[i])) i = k;
    if (i < 0) break;
    done[i] = true;
    for (let k = 1; k < nodes.length; k++) {
      const d = far[i] + Math.hypot(nodes[k][0] - nodes[i][0], nodes[k][1] - nodes[i][1]);
      if (!done[k] && d < far[k] && clear(nodes[i][0], nodes[i][1], nodes[k][0], nodes[k][1])) { far[k] = d; next[k] = i; }
    }
  }
  let best = -1, cost = Infinity;
  for (let k = 1; k < nodes.length; k++) {
    const [x, z] = nodes[k], here = Math.hypot(x - ax, z - az);
    if (here > 0.03 && far[k] + here < cost && clear(ax, az, x, z)) { cost = far[k] + here; best = k; }
  }
  return best < 0 ? [bx, bz] : nodes[best];
}

// the ground's height: the stones, and the low end of the trunk
const lowTrunk = TRUNK.getSpacedPoints(80).map((p, i) => [p, trunkR(i / 80)]).filter(([p]) => p.y < 0.05);
function ground(x, z) {
  let h = 0;
  for (const [sx, sz, r, top] of PEBBLES) {
    const d = ((x - sx) ** 2 + (z - sz) ** 2) / (r * r);
    if (d < 1) h = Math.max(h, top * (1 - d));
  }
  for (const [p, r] of lowTrunk) {
    const d = ((x - p.x) ** 2 + (z - p.z) ** 2) / (r * r);
    if (d < 1) h = Math.max(h, p.y + r * Math.sqrt(1 - d));
  }
  return h;
}

// ---------- seeds ----------
function seedShape() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), matte(0x2b2722));
  m.scale.set(0.0042, 0.0034, 0.0075);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), matte(0xd8cfc0));
  stripe.scale.set(0.28, 1.04, 0.96);
  m.add(stripe);
  m.castShadow = true;
  return m;
}
for (const route of ROUTES) {          // one at the top of every way up: the reason to climb
  const tip = route.path.getPointAt(0.97);
  route.prize = seedShape();
  route.prize.position.copy(tip).y += route.radius(0.97) + 0.003;
  scene.add(route.prize);
}

const pointer = { ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), moved: -1e9, trail: [], scurry: -1e9, prey: V(0, 0, 0), down: false };
const flat = new THREE.Plane(UP, 0), hit = V(0, 0, 0);
const seed = { out: false, at: V(0, 0, 0.15), held: V(0, 0.15, 0.18) };
const offered = seedShape();
offered.scale.multiplyScalar(1.8);
offered.visible = false;
scene.add(offered);
function placeSeed(p) {
  seed.at.set(clamp(p.x, -0.2, 0.35), 0, clamp(p.z, 0.04, 0.24));
  seed.held.set(seed.at.x, 0.14, seed.at.z + 0.03);
  offered.position.copy(seed.held);
}
function aimPointer(e) {
  pointer.ndc.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
  pointer.ray.setFromCamera(pointer.ndc, camera);
}
window.addEventListener('pointerdown', () => { pointer.down = true; });
window.addEventListener('pointerup', () => { pointer.down = false; });
window.addEventListener('pointermove', e => {
  const now = performance.now();
  aimPointer(e);
  pointer.moved = now;
  if (seed.out && pointer.ray.ray.intersectPlane(flat, hit)) placeSeed(hit);
  // something scurrying in the sawdust (not while you are turning the view): much movement on the floor in little time
  if (!pointer.down && pointer.ray.ray.intersectPlane(flat, hit) && hit.x > WALLS.x0 && hit.x < WALLS.x1 && hit.z > -0.15 && hit.z < WALLS.z1) {
    pointer.trail.push({ t: now, p: hit.clone() });
    while (pointer.trail.length && now - pointer.trail[0].t > 450) pointer.trail.shift();
    let path = 0;
    for (let i = 1; i < pointer.trail.length; i++) path += pointer.trail[i].p.distanceTo(pointer.trail[i - 1].p);
    if (path > 0.18) { pointer.scurry = now; pointer.prey.copy(hit); }
  } else pointer.trail.length = 0;
});

const NS = 'http://www.w3.org/2000/svg';
const button = document.createElement('button');
{
  button.id = 'sunflower';
  button.type = 'button';
  button.title = 'sunflower seed';
  button.setAttribute('aria-pressed', 'false');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-50 -50 100 100');
  const shape = (name, attributes) => {
    const el = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    svg.appendChild(el);
  };
  for (let i = 0; i < 14; i++) shape('ellipse', { cx: 0, cy: -29, rx: 9, ry: 19, fill: i % 2 ? '#e8a91d' : '#f6c333', transform: `rotate(${(i * 360) / 14})` });
  shape('circle', { r: 22, fill: '#4a2f17' });
  for (let i = 0; i < 24; i++) shape('circle', { cx: Math.cos(i * 2.4) * 3.6 * Math.sqrt(i), cy: Math.sin(i * 2.4) * 3.6 * Math.sqrt(i), r: 2.1, fill: '#7c5226' });
  button.appendChild(svg);
  document.body.appendChild(button);
}
function holdOut(out) {
  seed.out = out;
  offered.visible = out;
  controls.enabled = !out;
  button.setAttribute('aria-pressed', String(out));
  document.body.classList.toggle('feeding', out);
}
button.addEventListener('click', () => { placeSeed(seed.at); holdOut(!seed.out); });
window.addEventListener('keydown', e => { if (e.key === 'Escape') holdOut(false); });
canvas.addEventListener('pointerdown', e => {          // a click gives it away: the nearest one that is begging takes it
  if (!seed.out) return;
  aimPointer(e);
  if (pointer.ray.ray.intersectPlane(flat, hit)) placeSeed(hit);
  const begging = mice.filter(m => m.state === 'beg').sort((a, b) => a.pos.distanceTo(seed.at) - b.pos.distanceTo(seed.at));
  if (begging.length) begging[0].take();
});

// ---------- a mouse ----------
let wheelUser = null, climbUser = null, drinkUser = null, roofUser = null;
const ONTO = ['hopUp', 'roof', 'hopDown'];          // the states of being up on the house
const RIDGE = V(0.50, 0.163, -0.285), FRONT_DOOR = V(0.50, 0, -0.125);
const cheeseShape = new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 3);

// where on a way up it can lie flat: the straightest stretch of wood a mouse long, not at a fork
function lyingSpot(route) {
  const forks = route.limb ? [(TRUNK.getLength() * route.limb.from) / route.length] : LIMBS_.map(l => l.from);
  let best = null, bend = Infinity;
  for (let u = 0.30; u <= 0.76; u += 0.02) {
    if (forks.some(f => Math.abs(u - f) < 0.075 / route.length)) continue;
    const at = route.path.getPointAt(u), along = route.path.getTangentAt(u);
    let off = 0;
    for (let d = -0.06; d <= 0.061; d += 0.015) {
      const p = route.path.getPointAt(clamp(u + d / route.length, 0, 1)).sub(at);
      off = Math.max(off, p.addScaledVector(along, -p.dot(along)).length());
    }
    off += 0.004 * Math.max(0, along.y > 0 ? along.y : -along.y);          // (and rather level than steep)
    if (off + rand(0, 0.002) < bend) { bend = off; best = u; }
  }
  return best;
}

class Mouse {
  constructor(coat, x, z, side) {
    this.body = createBody(FULL, coat);
    scene.add(this.body.group);
    this.cheese = new THREE.Mesh(cheeseShape, matte(0xf0c23c));
    this.seed = seedShape();
    this.body.group.add(this.cheese, this.seed);
    this.treat = this.cheese;
    this.pos = V(x, 0, z);
    this.heading = rand(-Math.PI, Math.PI);
    this.side = side;
    this.clock = rand(0, 20);
    this.phase = this.stride = this.trotPhase = this.creepPhase = 0;
    this.social = 0;          // when it next feels like company (ms)
    this.at = { soar: 0, creep: 0, walk: 0, trot: 0, run: 0, up: 0, eat: 0, sip: 0, curl: 0, jump: -1 };
    this.act = 'stand';
    this.gaze = { yaw: 0, pitch: 0 };
    this.under = footing();
    this.steer = 0;
    this.speed = 0;
    this.set('look', rand(1, 3));
  }

  set(state, time_ = 0) { this.state = state; this.t = 0; this.time = time_; }

  // where to, how (walk | trot | gallop), what then
  go(x, z, pace, then) {
    this.target = V(clamp(x, WALLS.x0 + 0.04, WALLS.x1 - 0.04), 0, clamp(z, WALLS.z0 + 0.04, WALLS.z1 - 0.04));
    this.pace = pace;
    this.then = then;
    this.begging = false;
    this.nearest = Infinity;
    this.gained = 0;
    this.round_ = 0;
    this.flipped = false;
    this.set('go');
  }

  spot() {
    for (;;) {
      const stones = Math.random() < 0.25;
      const x = stones ? rand(-0.55, -0.3) : rand(WALLS.x0, WALLS.x1), z = stones ? rand(0.1, 0.28) : rand(WALLS.z0, WALLS.z1);
      if (free(x, z)) return [x, z];
    }
  }

  choose() {
    this.treat = this.cheese;
    this.begging = false;
    this.chasing = null;
    this.fleeing = 0;
    if (drinkUser === this) drinkUser = null;
    if (roofUser === this) roofUser = null;
    if (!roofUser && Math.random() < 0.09) {          // up on the house (her)
      roofUser = this;
      this.go(FRONT_DOOR.x, FRONT_DOOR.z, 'walk', () => { this.set('hopUp'); this.hop = -1; });
      return;
    }
    const r = Math.random(), [x, z] = this.spot(), far = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (!drinkUser && Math.random() < 0.10) {          // thirsty
      drinkUser = this;
      this.go(BOTTLE.tip.x - 0.075, BOTTLE.z, 'walk', () => { this.face = Math.PI / 2; this.set('sip', rand(6, 10)); });
      return;
    }
    if (r < 0.26) this.go(x, z, far < 0.35 && Math.random() < 0.6 ? 'creep' : 'walk', () => this.set('look', rand(1.5, 4)));          // (belly low, often: her)
    else if (r < 0.38) this.go(x, z, far > 0.5 ? 'gallop' : Math.random() < 0.6 ? 'fly' : 'trot', () => this.choose());
    else if (r < 0.48) this.set('up', rand(2.5, 5.5));
    else if (r < 0.58) this.go(DISH.x - 0.095, DISH.z - 0.01, 'walk', () => { this.face = Math.PI / 2; this.set('eat', rand(6, 11)); });
    else if (r < 0.66) this.go(NEST.x - 0.01, NEST.z, 'walk', () => { this.face = rand(-2.2, -0.9); this.set('sleep', rand(18, 40)); });
    else if (r < 0.86 && !climbUser) this.toTwig();
    else if (r < 0.95 && !wheelUser) {
      wheelUser = this;
      this.go(HUB.x + 0.02, HUB.z + 0.13, 'trot', () => { this.set('wheel', rand(10, 24)); this.spin = this.rim = 0; this.next = 0; });          // (rim set, or the first frame is NaN)
    } else this.set('look', rand(2, 5));
  }

  toTwig() {
    climbUser = this;
    this.route = pick(ROUTES);
    const foot = this.route.path.getPointAt(0.04), along = this.route.path.getTangentAt(0.04).setY(0).normalize();
    this.go(foot.x - along.x * 0.09, foot.z - along.z * 0.09, 'walk', () => {
      this.set('line', 0);
      this.face = Math.atan2(along.x, along.z);
    });
  }

  take() {
    this.treat = this.seed;
    this.face = this.side * -0.7;
    this.set('eat', rand(4, 6));
  }

  beg() {
    if (ONTO.includes(this.state)) return;          // (down first)
    if (roofUser === this) roofUser = null;
    if (this.state === 'wheel') this.leaveWheel();
    if (this.state === 'climb' || (this.state === 'eat' && this.treat === this.seed)) return;
    if (climbUser === this) climbUser = null;
    if (wheelUser === this) wheelUser = null;
    if (drinkUser === this) drinkUser = null;
    const x = seed.at.x + this.side * 0.08, z = seed.at.z - 0.03, far = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (this.state === 'go' && this.begging) { this.target.set(x, 0, z); return; }
    if (this.state === 'beg' && far < 0.12) return;
    if (far < 0.03) { this.set('beg'); return; }
    this.go(x, z, far > 0.35 ? 'gallop' : far > 0.15 ? 'trot' : 'walk', () => this.set('beg'));
    this.begging = true;
  }

  leaveWheel() {
    wheelUser = null;
    this.pos.set(HUB.x + 0.02, 0, HUB.z + 0.13);
    this.heading = 0;
    this.set('look', 0.2);
  }

  // company: it goes to have a sniff, nose to nose; and sometimes that ends in a chase (her)
  visit(other, now) {
    this.social = now + rand(25, 60) * 1000;
    const x = other.pos.x + Math.sin(other.heading) * 0.14, z = other.pos.z + Math.cos(other.heading) * 0.14;
    const there = free(x, z) ? [x, z] : [other.pos.x + (this.pos.x < other.pos.x ? -0.14 : 0.14), other.pos.z];
    this.go(...there, Math.hypot(there[0] - this.pos.x, there[1] - this.pos.z) > 0.25 ? 'walk' : 'creep', () => this.set('greet', rand(2.5, 4.5)));
    this.greeting = true;
  }

  flee(until) {
    this.chasing = null;
    this.fleeing = until;
    if (this.clock > until) return this.choose();
    let x = this.pos.x, z = this.pos.z;
    for (let i = 0; i < 8; i++) {          // somewhere well away
      const [a, b] = this.spot();
      if (Math.hypot(a - this.pos.x, b - this.pos.z) > Math.hypot(x - this.pos.x, z - this.pos.z)) { x = a; z = b; }
    }
    this.go(x, z, 'gallop', () => this.flee(until));
  }

  chase(other, until) {
    this.go(other.pos.x, other.pos.z, 'gallop', () => this.choose());
    this.chasing = other;
    this.until = until;
  }

  // decides what it is doing this moment: this.act (how the body should be), this.speed, its heading
  think(dt, now, other) {
    this.t += dt;
    if (other && !seed.out && this.state === 'look' && now > this.social && ['look', 'up', 'eat', 'sleep', 'go'].includes(other.state) && Math.random() < 0.25 * dt) this.visit(other, now);
    if (seed.out) { this.chasing = null; this.beg(); }
    else if (this.state === 'beg' || this.begging) this.choose();
    const busy = ['wheel', 'climb', 'stalk', 'pounce', 'eat', 'sleep', 'sip', ...ONTO].includes(this.state) || climbUser === this || drinkUser === this;
    if (!seed.out && !busy && now - pointer.scurry < 150 && now > (this.rested || 0) && pointer.prey.distanceTo(this.pos) < 0.6) {
      if (wheelUser === this) wheelUser = null;
      this.prey = pointer.prey.clone();
      this.set('stalk', rand(0.7, 1.3));
    }
    this.act = 'stand';
    if (this.state === 'climb' || this.state === 'wheel' || ONTO.includes(this.state)) return;          // (those run their own course)
    let turn = 0;
    const turnTo = (want, rate) => { const off = wrap(want - this.heading); turn = clamp(off * 3, -rate, rate); this.heading += turn * dt; return off; };
    const standing = this.at.creep + this.at.walk + this.at.trot + this.at.run < 0.05 && this.at.up < 0.05 && this.at.eat < 0.05 && this.at.sip < 0.05 && this.at.curl < 0.05;
    if (this.state === 'go') {
      if (this.chasing) {          // after the other one, wherever it goes
        if (this.clock > this.until) { this.chasing = null; return this.set('look', rand(1.5, 3)); }
        this.target.set(clamp(this.chasing.pos.x, WALLS.x0 + 0.04, WALLS.x1 - 0.04), 0, clamp(this.chasing.pos.z, WALLS.z0 + 0.04, WALLS.z1 - 0.04));
        this.gained = this.t = Math.min(this.t, 3);
      }
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, left = Math.hypot(dx, dz);
      const upright = this.at.up < 0.02 && this.at.eat < 0.02 && this.at.sip < 0.02 && this.at.curl < 0.02;
      let [wx, wz] = wayTo(this.pos.x, this.pos.z, this.target.x, this.target.z);
      if (other && !['wheel', 'climb'].includes(other.state) && other.speed < 0.01) {          // the other one is sitting in the way: round it
        const KEEP = 0.145, ux = wx - this.pos.x, uz = wz - this.pos.z, long = Math.hypot(ux, uz) || 1;
        const ox = other.pos.x - this.pos.x, oz = other.pos.z - this.pos.z, gap = Math.hypot(ox, oz);
        const ahead = (ox * ux + oz * uz) / long, beside = (ox * uz - oz * ux) / long;
        if (gap > 1e-3 && ahead > 0 && ahead < Math.min(long, 0.28) && Math.abs(beside) < KEEP) {
          // along the edge of the room it needs, on one side until past (changing its mind it just stood there)
          const to = Math.atan2(ox, oz), swing = Math.asin(Math.min(1, KEEP / gap));
          const room = side => free(other.pos.x + Math.sin(to + side * 1.57) * KEEP, other.pos.z + Math.cos(to + side * 1.57) * KEEP);          // is there room to pass on that side
          if (!this.round_) {
            this.round_ = beside > 0 ? 1 : -1;
            if (!room(this.round_) && room(-this.round_)) this.round_ = -this.round_;
          } else if (this.t - this.gained > 2.5 && !this.flipped) {          // not getting anywhere: the other way round, once
            this.round_ = -this.round_;
            this.flipped = true;
            this.gained = this.t;
          }
          wx = this.pos.x + Math.sin(to + this.round_ * swing) * 0.2;
          wz = this.pos.z + Math.cos(to + this.round_ * swing) * 0.2;
        } else this.round_ = 0;
      } else this.round_ = 0;
      const off = upright ? turnTo(Math.atan2(wx - this.pos.x, wz - this.pos.z), 4) : 0;
      let pace = this.pace;
      if ((left < 0.14 || Math.abs(off) > 0.9) && pace !== 'creep') pace = 'walk';
      else if (left < 0.28 && (pace === 'gallop' || pace === 'fly')) pace = 'trot';
      this.act = pace;
      if (this.chasing) { if (left < 0.13) this.act = 'stand'; return; }          // (caught up: waits for it to bolt again)
      if (left < this.nearest - 0.02) { this.nearest = left; this.gained = this.t; }
      if (left < 0.04 || (this.t > 4 && left < 0.1)) this.then();
      else if (this.t - this.gained > (this.pace === 'creep' ? 9 : 5) || this.t > (this.pace === 'creep' ? 45 : 20)) {          // cannot get there (someone is sitting in the way): something else, then
        if (wheelUser === this) wheelUser = null;
        if (climbUser === this) climbUser = null;
        if (drinkUser === this) drinkUser = null;
        this.begging = false;
        this.set('back', rand(0.7, 1.3));          // (backs out of it)
      }
    } else if (this.state === 'greet') {          // nose to nose
      this.act = 'stand';
      const off = turnTo(Math.atan2(other.pos.x - this.pos.x, other.pos.z - this.pos.z), 2.5);
      if (this.greeting && other.state === 'look' && Math.abs(off) < 0.4) { other.set('greet', this.time - this.t + rand(-0.3, 0.8)); other.greeting = false; other.social = this.social; }
      if (this.t > this.time) {
        if (this.greeting && other.state === 'greet' && Math.random() < 0.5) {          // tag
          const until = rand(6, 11), runner = Math.random() < 0.5 ? this : other, after = runner === this ? other : this;
          runner.flee(runner.clock + until);
          after.chase(runner, after.clock + until);
        } else this.set('back', rand(0.5, 1.0));          // (a polite step or two backwards)
        this.greeting = false;
      }
    } else if (this.state === 'back') {
      this.act = 'back';
      if (this.t > this.time) this.set('look', rand(0.8, 2));
    } else if (this.state === 'line') {          // turning to face up the twig
      const off = turnTo(this.face, 2.5);
      this.act = Math.abs(off) > 0.15 ? 'walk' : 'stand';
      if (Math.abs(off) < 0.15 && standing) { this.set('climb'); this.u = 0.05; this.way = 1; this.grab = 0; this.round = 0; this.rest = 0; this.from = null; this.drape = 0; this.lie = Math.random() < 0.75 ? lyingSpot(this.route) : null; this.napping = 0; }
    } else if (this.state === 'stalk') {          // an insect in the sawdust! stare, wiggle, leap
      if (now - pointer.scurry < 250) this.prey.copy(pointer.prey);
      const off = turnTo(Math.atan2(this.prey.x - this.pos.x, this.prey.z - this.pos.z), 5);
      if (this.t > this.time && Math.abs(off) < 0.3 && standing) this.set('pounce');
    } else if (this.state === 'pounce') {
      this.act = 'jump';
      if (this.t > 0.2 && this.at.jump < 0) { this.rested = now + 4000; this.set('look', rand(1.5, 3)); }
    } else if (this.state === 'sip') {          // line up, shuffle the last bit to the spout, drink, and go
      const off = this.at.sip < 0.05 ? turnTo(this.face, 3) : 0;
      const dx = BOTTLE.tip.x - drinkingMouth()[2] - this.pos.x, dz = BOTTLE.z - this.pos.z;
      if (this.t < this.time) {
        const k = Math.min(1, 2.5 * dt);
        this.pos.x += dx * k;
        this.pos.z += dz * k;
        if (Math.abs(off) < 0.06 && Math.hypot(dx, dz) < 0.004) this.act = 'drink';
      } else if (this.at.sip < 0.02) { this.pos.x = BOTTLE.tip.x - 0.075; this.face = null; this.choose(); }
    } else if (this.state === 'beg') {
      turnTo(Math.atan2(seed.held.x - this.pos.x, seed.held.z - this.pos.z), 2.5);
      this.act = 'up';
    } else {
      if (this.face !== undefined && this.face !== null && this.state !== 'look' && this.at.curl < 0.05 && this.at.eat < 0.05) turnTo(this.face, 3);
      if (this.state === 'up') this.act = 'up';
      if (this.state === 'eat') this.act = 'eat';
      if (this.state === 'sleep') this.act = 'sleep';
      if (this.t > this.time) { this.face = null; this.choose(); }
    }
    this.steer += (turn * 0.25 - this.steer) * Math.min(1, 3 * dt);
    // bumping into each other: the one on the move gives way. A sitting one is not shoved about (they pushed each other along: her)
    if (other && !['wheel', 'climb', ...ONTO].includes(other.state) && !['climb', 'sleep', 'sip', 'wheel', ...ONTO].includes(this.state)) {
      const gap = this.pos.distanceTo(other.pos), moving = this.speed > 0.01, theirs = other.speed > 0.01;
      if (gap < 0.12 && gap > 1e-4 && (moving || !theirs)) {
        const give = (0.12 - gap) * (moving ? (theirs ? 0.3 : 0.6) : 0.04);          // (two sitting on top of each other ease apart, barely)
        this.pos.x += ((this.pos.x - other.pos.x) / gap) * give;
        this.pos.z += ((this.pos.z - other.pos.z) / gap) * give;
      }
    }
  }

  // eases the body's states towards what it wants to do
  advance(dt) {
    const at = this.at, act = this.act;
    const still = at.creep < 0.01 && at.walk < 0.01 && at.trot < 0.01 && at.run < 0.01 && at.jump < 0;
    if (at.jump >= 0) {
      at.jump += dt;
      if (at.jump >= JUMP.time) {
        at.jump = -1;
        this.pos.x += Math.sin(this.heading) * JUMP.far;
        this.pos.z += Math.cos(this.heading) * JUMP.far;
      }
    } else if (act === 'jump' && still && at.up < 0.01) at.jump = 0;
    const upright = at.curl < 0.01 && at.up < 0.01 && at.eat < 0.01 && at.sip < 0.01;
    at.sip = toward(at.sip, act === 'drink' && still ? 1 : 0, 1.1 * dt);
    at.curl = toward(at.curl, act === 'sleep' && still && at.up < 0.01 && at.eat < 0.01 ? 1 : 0, 0.4 * dt);
    at.up = toward(at.up, act === 'up' && still && at.curl < 0.01 && at.eat < 0.01 ? 1 : 0, 1.1 * dt);
    at.eat = toward(at.eat, act === 'eat' && still && at.curl < 0.01 && at.up < 0.01 ? 1 : 0, 1.1 * dt);
    // backwards is the walk played the other way: stopped first, then the other direction
    const way = act === 'back' ? -1 : 1;
    if (at.walk < 0.02 && at.creep < 0.02) this.dir = way;
    const pace = upright && at.jump < 0 && way === (this.dir || 1) ? (act === 'back' ? 2 : ['stand', 'creep', 'walk', 'trot', 'fly', 'gallop'].indexOf(act)) : 0;
    at.soar = toward(at.soar, pace === 4 ? 1 : 0, 1.4 * dt);
    at.creep = toward(at.creep, pace === 1 ? 1 : 0, 1.0 * dt);
    at.walk = toward(at.walk, pace >= 2 ? 1 : 0, (pace >= 2 || at.trot < 0.001 ? 1.2 : 0) * dt);
    at.trot = toward(at.trot, pace >= 3 ? 1 : 0, 1.2 * dt);
    at.run = toward(at.run, pace >= 5 ? 1 : 0, 1.0 * dt);
    if (at.creep > 0) this.creepPhase += dt / CREEP.time;
    if (at.walk > 0) this.phase += (this.dir < 0 ? -0.7 : 1) * (0.07 / WALK.travel) * dt;
    if (at.trot > 0) this.trotPhase += (dt / (TROT.time + (FLY.time - TROT.time) * ease(at.soar))) * (0.65 + 0.35 * ease(at.trot));
    if (at.run > 0) this.stride += (dt / GALLOP.time) * (0.7 + 0.3 * ease(at.run));
    this.speed = (CREEP.stride / CREEP.time) * ease(at.creep);
    this.speed += ((this.dir < 0 ? -0.049 : 0.07) - this.speed) * ease(at.walk);
    this.speed += (TROT.stride / TROT.time + (FLY.stride / FLY.time - TROT.stride / TROT.time) * ease(at.soar) - this.speed) * ease(at.trot);
    this.speed += (GALLOP.stride / GALLOP.time - this.speed) * ease(at.run);
  }

  pose_() {
    const at = this.at, clock = this.clock;
    if (at.up > 0) return rearing(clock, ease(at.up));
    if (at.eat > 0) return eating(clock, ease(at.eat));
    if (at.sip > 0) return drinking(clock, ease(at.sip));
    const base = at.curl > 0 ? curled(clock, ease(at.curl)) : croissant(clock, 1, 0);
    const solved = solve(base.turns, base.root);
    if (at.curl > 0) tuck(solved, ease(at.curl));
    if (at.jump >= 0) return jumping(at.jump);
    let moving = at.creep > 0 ? mix(solved, creeping(this.creepPhase % 1), ease(at.creep)) : solved;
    if (at.walk > 0) moving = mix(moving, walking(this.phase), ease(at.walk));
    if (at.trot > 0) moving = mix(moving, mix(trotting(this.trotPhase % 1), flying(this.trotPhase % 1), ease(at.soar)), ease(at.trot));
    if (at.run > 0) moving = mix(moving, galloping(this.stride % 1), ease(at.run));
    heels(moving, (at.curl > 0 ? 1 - ease(at.curl * 2) : 1) * (1 - 0.6 * ease(at.creep)));
    return lean(moving, 5 * this.steer);
  }

  // the point the head turns to: your cursor, the seed, the prey, or you
  watched(now) {
    if (this.state === 'stalk' || this.state === 'pounce') return this.prey;
    if (this.state === 'greet' && this.other) return this.other.body.group.position.clone().setY(0.045 + 0.012 * Math.sin(this.clock * 7));          // (sniffing it over)
    if (seed.out) return seed.held;
    if (now - pointer.moved > 8000) return camera.position;
    const plane = new THREE.Plane(V(0, 0, 1), -(this.pos.z + 0.16));
    return pointer.ray.ray.intersectPlane(plane, V(0, 0, 0)) || camera.position;
  }

  look(pose, dt, now) {
    let yaw = 0, pitch = 0;
    const watching = this.at.curl < 0.05 && this.at.eat < 0.05 && this.at.sip < 0.05 && this.at.run < 0.3 && ['look', 'up', 'beg', 'stalk', 'pounce', 'greet', 'roof'].includes(this.state);
    if (watching) {
      this.body.group.updateMatrixWorld();
      const p = this.body.group.worldToLocal(this.watched(now).clone()), head = pose.p[index.head];
      yaw = clamp(Math.atan2(p.x - head.x, p.z - head.z), -1.1, 1.1);
      pitch = clamp(Math.atan2(head.y - p.y, Math.max(0.03, Math.hypot(p.x - head.x, p.z - head.z))), -0.7, 0.45);
      if (this.at.up > 0.5) pitch = clamp(pitch + 0.15, -0.35, 0.45);          // (upright its face already looks up)
    } else if (this.speed > 0.03) yaw = 0.35 * Math.sin(this.clock * 0.8) * Math.max(0, Math.sin(this.clock * 0.31 + this.side));
    const k = Math.min(1, 4 * dt);
    this.gaze.yaw += (yaw - this.gaze.yaw) * k;
    this.gaze.pitch += (pitch - this.gaze.pitch) * k;
    turnHead(pose, this.gaze.yaw, this.gaze.pitch);
  }

  step(dt, now, other) {
    this.clock += dt;
    this.other = other;
    this.think(dt, now, other);
    if (this.state === 'wheel') return this.inWheel(dt);
    if (this.state === 'climb') return this.climbing(dt, now);
    if (ONTO.includes(this.state)) return this.onTheHouse(dt, now);
    this.advance(dt);
    time(this.clock, this.phase);
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    if (this.state !== 'sip') keepIn(this.pos, this.heading);          // (at the bottle its hands are over the edge)
    let pose = this.pose_();
    const group = this.body.group, at = this.at;
    group.position.x = this.pos.x;
    group.position.z = this.pos.z;
    sway(pose, this.clock, (1 - ease(at.curl)) * (1 - 0.7 * ease(at.run)));
    settle(pose, dt, { group, heading: this.heading + (this.state === 'stalk' && this.t > this.time * 0.5 ? 0.08 * Math.sin(this.t * 26) : 0), under: this.under, ground,
      free: at.curl < 0.01 && at.up < 0.01 && at.eat < 0.01 && at.sip < 0.01 && at.jump < 0 });
    if (at.sip > 0.9) {          // a bubble wobbles up the bottle now and then as it drinks
      const u = (this.clock * 0.9) % 1;
      bubble.visible = u < 0.7;
      bubble.position.y = bubble.userData.foot + (bubble.userData.top - bubble.userData.foot) * (u / 0.7);
    } else if (drinkUser === this) bubble.visible = false;
    this.look(pose, dt, now);
    this.finish(pose);
  }

  finish(pose) {
    swivel(pose, this.clock, (1 - 0.9 * ease(this.at.curl)) * (1 - 0.6 * ease(this.at.run)));
    this.body.show(pose);
    this.body.eyes(this.at.curl < 0.7);
    const holding = this.at.eat > 0.75 && !!pose.food;
    this.cheese.visible = holding && this.treat === this.cheese;
    this.seed.visible = holding && this.treat === this.seed;
    if (holding) { this.treat.position.copy(pose.food.p); this.treat.quaternion.copy(pose.food.q); }
  }

  // a spring up onto the ridge of the house, a look round (or a stretch up), and down again
  onTheHouse(dt, now) {
    const group = this.body.group, at = this.at;
    this.t += 0;
    for (const k of ['creep', 'walk', 'trot', 'run', 'up', 'eat', 'sip', 'curl']) at[k] = toward(at[k], 0, 3 * dt);
    const jumping_ = this.state !== 'roof';
    if (jumping_ && this.hop < 0) {          // first line up
      const want = this.state === 'hopUp' ? Math.PI : 0, off = wrap(want - this.heading);
      this.heading += clamp(off * 6, -6, 6) * dt;
      if (Math.abs(off) < 0.08) { this.hop = 0; this.from_ = V(group.position.x, group.position.y, group.position.z); }
    }
    time(this.clock, this.phase);
    const stand = croissant(this.clock, 1, 0);
    let pose = solve(stand.turns, stand.root);
    heels(pose);
    if (jumping_ && this.hop >= 0) {
      this.hop = Math.min(1, this.hop + dt / 0.55);
      const u = this.hop, to = this.state === 'hopUp' ? RIDGE : FRONT_DOOR;
      group.position.lerpVectors(this.from_, to, ease(u));
      group.position.y += 0.07 * Math.sin(Math.PI * u);
      pose = mix(pose, galloping(0.06 + 0.64 * u), ease(Math.min(u, 1 - u) * 5));          // (the flying part of the bound: nose up, then down)
      if (u >= 1) {
        if (this.state === 'hopUp') {          // a look round, or now and then a jaguar's flop on the ridge, or curled up in a ring there (her: a "cringle")
          const r = Math.random();
          this.lounge = r < 0.28 ? 'flop' : r < 0.50 ? 'kringle' : r < 0.72 ? 'both' : null;          // (both: flops first, then curls up)
          this.set('roof', this.lounge === 'both' ? rand(35, 60) : this.lounge ? rand(18, 45) : rand(7, 16));
          this.hop = -1;
        }
        else {
          roofUser = null;
          this.pos.set(FRONT_DOOR.x, 0, FRONT_DOOR.z);
          this.under = footing();
          this.choose();
        }
      }
    } else if (this.state === 'roof') {
      this.t += dt;
      this.heading += clamp(wrap(0 - this.heading) * 2, -2.5, 2.5) * dt;          // (turns round to look out at you)
      group.position.set(RIDGE.x, RIDGE.y - 0.004, RIDGE.z);
      if (seed.out) this.time = Math.min(this.time, this.t + 2.5);          // (something to come down for)
      const lying = clamp(Math.min((this.t - 1.8) / 2.2, (this.time - this.t - 0.4) / 1.8), 0, 1);
      if (this.lounge) {
        const rolled = this.lounge === 'kringle' ? lying : this.lounge === 'both' ? Math.min(lying, clamp((this.t - this.time * 0.45) / 3, 0, 1)) : 0;
        if (this.lounge !== 'kringle' && lying > 0) pose = mix(pose, draped(this.clock, 0.03, ease((this.t - 7) / 3), 0.42), ease(lying));          // (eyes close after a while)
        if (rolled > 0) {
          const c = curled(this.clock, ease(rolled)), ring = solve(c.turns, c.root);
          tuck(ring, ease(rolled));
          onRidge(ring, 0.52, ease(rolled));
          const lift = 0.0025 * ease(rolled);          // (the ball's own floor is the ridge's top)
          ring.p.forEach(p => { p.y += lift; });
          pose = mix(pose, ring, this.lounge === 'both' ? ease(rolled) : ease(lying));
        }
        at.curl = ease(rolled);          // rolled up: eyes shut, not looking about
      } else {
        const tall = ease(Math.min(this.t - 2.5, this.time - this.t - 1.5));          // (half way through it stretches up)
        if (tall > 0) pose = mix(pose, rearing(this.clock, tall), 1);
      }
      if (this.t > this.time) { this.set('hopDown'); this.hop = -1; }
    }
    this.pos.set(group.position.x, 0, group.position.z);
    group.rotation.set(0, this.heading, 0);
    sway(pose, this.clock, jumping_ ? 0 : 0.3);
    this.look(pose, dt, now);
    this.finish(pose);
  }

  // up the twig to the seed at its end, a nibble of air there, round, and down again
  climbing(dt, now) {
    const route = this.route, group = this.body.group;
    this.grab = Math.min(1, this.grab + dt / 0.9);
    if (!this.from) this.from = { p: group.position.clone(), q: group.quaternion.clone() };
    let moving = this.grab > 0.4 ? 1 : 0;
    // on the way down it may flop over the branch and doze
    if (this.way < 0 && this.lie !== null && this.u <= this.lie && this.round === 0) { this.napping = rand(14, 40); this.lie = null; }
    if (this.napping > 0) this.napping -= dt;
    this.drape = toward(this.drape, this.napping > 0 && this.at.walk < 0.02 ? 1 : 0, 0.7 * dt);
    if (this.napping > 0 || this.drape > 0.02) {
      moving = 0;
    } else if (this.rest > 0) {
      this.rest -= dt;
      moving = 0;
    } else if (this.round > 0) {
      this.round += dt / 1.8;
      moving = 0.7;
      if (this.round >= 1) { this.round = 0; this.way = -1; }
    } else if (moving) {
      this.u += (this.way * 0.05 * dt) / route.length;
      if (this.way > 0 && this.u >= 0.84) { this.u = 0.84; this.rest = rand(3, 6); this.round = 0.001; route.prize.visible = false; }
    }
    this.at.walk = toward(this.at.walk, moving, 1.5 * dt);
    this.phase += (0.05 / WALK.travel) * dt * (this.at.walk > 0 ? 1 : 0);
    time(this.clock, this.phase);
    const base = solve(croissant(this.clock, 1, 0).turns, V(0, 0, 0));
    const pose = this.at.walk > 0 ? mix(base, walking(this.phase), ease(this.at.walk)) : base;
    const u = clamp(this.u, 0, 1), radius = route.radius(u), e = ease(this.grab);
    const t = route.path.getTangentAt(u).multiplyScalar(this.way);
    const x = V(0, 0, 0).crossVectors(UP, t).normalize(), y = V(0, 0, 0).crossVectors(t, x);
    const place = route.path.getPointAt(u).addScaledVector(y, radius - CROUCH);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, t)).multiply(turnY(Math.PI * ease(this.round)));
    group.position.lerpVectors(this.from.p, place, e);
    group.quaternion.slerpQuaternions(this.from.q, q, e);
    const held = { p: pose.p.map(v => v.clone()), q: pose.q.map(v => v.clone()) };
    grip(held, radius, this.at.walk, false);
    let shown = mix(pose, held, e);
    if (this.drape > 0) shown = mix(shown, draped(this.clock, radius), ease(this.drape));
    const sniffing = this.rest > 0 ? 1 : 0;
    let yaw = sniffing * 0.5 * Math.sin(this.clock * 0.9), pitch = sniffing * 0.35;
    if (this.drape > 0.5) {          // lying there it turns its head round to you
      group.updateMatrixWorld();
      const to = group.worldToLocal(camera.position.clone()).sub(shown.p[index.head]);
      yaw = clamp(Math.atan2(to.x, to.z), -1.5, 1.5);
      pitch = clamp(Math.atan2(-to.y, Math.hypot(to.x, to.z)), -0.5, 0.4);
    }
    this.gaze.pitch += (pitch - this.gaze.pitch) * Math.min(1, 2.2 * dt);
    this.gaze.yaw += (yaw - this.gaze.yaw) * Math.min(1, 2.2 * dt);
    turnHead(shown, this.gaze.yaw, this.gaze.pitch);
    this.finish(shown);
    if (this.way < 0 && this.u <= 0.05) {          // down: step off onto the sawdust
      climbUser = null;
      const p = route.path.getPointAt(0.05), along = route.path.getTangentAt(0.05).setY(0).normalize();
      this.pos.set(p.x - along.x * 0.03, 0, p.z - along.z * 0.03);
      this.heading = Math.atan2(-along.x, -along.z);
      this.under = footing();
      setTimeout(() => { route.prize.visible = true; }, 30000);
      this.go(...this.spot(), 'walk', () => this.set('look', rand(1, 3)));
    }
  }

  // in the wheel: runs, trots, stops to think; the mouse follows the drum's curve
  inWheel(dt) {
    if (this.t > this.next) {
      const r = Math.random();
      this.rim = r < 0.6 ? 0.24 : r < 0.85 ? 0.07 : 0;
      this.next = this.t + rand(2.5, 6);
    }
    this.spin += clamp(this.rim - this.spin, -0.25 * dt, 0.25 * dt);
    drum.rotation.z -= (this.spin / R) * dt;
    const run = ease((this.spin - 0.09) / 0.12), walk = ease(this.spin / 0.05);
    this.phase += (Math.max(this.spin, 0.03) / WALK.travel) * dt;
    this.stride += (dt / GALLOP.time) * run;
    time(this.clock, this.phase);
    Object.assign(this.at, { walk, trot: 0, run, up: 0, eat: 0, curl: 0, jump: -1 });
    let pose = solve(croissant(this.clock, 1, 0).turns, V(0, 0, 0));
    if (walk > 0) pose = mix(pose, walking(this.phase), walk);
    if (run > 0) pose = mix(pose, galloping(this.stride % 1), run);
    const turn = new THREE.Quaternion(), X = V(1, 0, 0);
    heels(pose);
    for (let i = 0; i < pose.p.length; i++) {          // lifted to the drum's curve (feet fully, the body less): not wrapped, which squashes
      const d = clamp(pose.p[i].z + 0.015, -0.9 * R, 0.9 * R), k = 0.45 + 0.55 * clamp((0.022 - pose.p[i].y) / 0.012, 0, 1);
      pose.p[i].y += k * (R - Math.sqrt(R * R - d * d));
      pose.q[i] = turn.setFromAxisAngle(X, -k * Math.asin(d / R)).clone().multiply(pose.q[i]);
    }
    const group = this.body.group;
    group.position.set(HUB.x, HUB.y - R + 0.006, HUB.z);
    group.rotation.set(0, Math.PI / 2, 0);
    this.finish(pose);
    if (this.t > this.time) {
      this.leaveWheel();
      Object.assign(this.at, { walk: 0, run: 0 });
      this.under = footing();
      this.go(...this.spot(), 'walk', () => this.set('look', rand(1, 3)));
    }
  }
}

const coats = ['brown', 'black', 'albino', 'siamese'].sort(() => Math.random() - 0.5);
const mice = [new Mouse(coats[0], -0.1, 0.24, -1), new Mouse(coats[1], 0.34, 0.1, 1)];

const FRAME_MS = 1000 / 30;
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < FRAME_MS - 2) return;                      // thirty a second is plenty for a background
  const dt = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  mice[0].step(dt, now, mice[1]);
  mice[1].step(dt, now, mice[0]);
  controls.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

window.mouseSim = { mice, seed, pointer, routes: ROUTES, camera, controls, ground, walls: WALLS };          // for the site test and the curious
