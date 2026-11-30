// A mouse built from its skeleton: enough vertebrae to turn its head round to its own hips, or curl up asleep. Study page, unlinked.
// Skin and bones come from mouse_study_data.js; the walk's leg movement is the other mouse's (the leg joints are in the same places).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DATA, N, index, HEAD, clamp, ease, time, createBody, solve, croissant, curled, mix, tuck, rearing, eating, leaping, jumping, galloping, geometryOf, loping, LOPE, strutting, flying, FLY, draped, trotting, creeping, CREEP, reach, lean, footPoints, flatten, step_,
  swivel, sway, turnHead, heels, settle, footing, SEED, grip, clearance, turnY, face, SPINE, TAIL, JUMP, GALLOP, TROT, LEAP, HIND, FRONT, WALK, CROUCH, walking } from './mouse_rig.js';

// ---------- the scene ----------
const canvas = document.getElementById('study');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12181a);
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 10);
camera.position.set(0.26, 0.20, 0.22);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.025, -0.01);
controls.enablePan = false;
controls.minDistance = 0.08;
controls.maxDistance = 0.9;
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
scene.add(new THREE.HemisphereLight(0xfff1dc, 0x1c1712, 1.6));
const lamp = new THREE.DirectionalLight(0xffe3b8, 2.2);
lamp.position.set(0.3, 0.8, 0.4);
lamp.castShadow = true;
lamp.shadow.mapSize.set(1024, 1024);
Object.assign(lamp.shadow.camera, { left: -0.25, right: 0.25, top: 0.25, bottom: -0.25, near: 0.2, far: 2 });
lamp.shadow.bias = -0.0006;
lamp.shadow.normalBias = 0.0025;
scene.add(lamp, lamp.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
// marks on the floor, to see it cover ground (they repeat every 5 cm, so coming round again does not show)
{
  const marks = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0022, 5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5c4128 }), 91 * 91);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 91; i++) for (let j = 0; j < 91; j++) marks.setMatrixAt(i * 91 + j, m.makeTranslation((i - 45) * 0.05, 0.0004, (j - 45) * 0.05));
  scene.add(marks);
}

const figure = createBody('brown');
const mouse = figure.group, bones = figure.bones, materials = figure.materials;
scene.add(mouse);
// ---------- shell fur, to compare with the spikes: the furred skin drawn over and over, each copy a little further out, each showing only a sprinkle of dots that stack up into hairs ----------
const SHELLS = 24, FUR_LONG = 0.0085;
const FURRY = ['fur', 'belly', 'muzzle', 'tan', 'guard'];
let fur = null;
// ---------- the mascot: the line drawing that started it, in ink (white with a black outline) on the same skeleton, so it walks and curls as the others do ----------
let ink = null;
async function mascot(on) {
  const mesh = figure.mesh;
  if (!ink) {
    if (!on) return;
    const own = geometryOf((await import('./mouse_mascot.js')).default);
    const steps = new THREE.DataTexture(new Uint8Array([196, 255, 255]), 3, 1, THREE.RedFormat);
    steps.needsUpdate = true;
    const PAINT = { pink: 0xf6d9d6, nose: 0x1b1b1b, eye: 0x050505, claw: 0x1b1b1b, pore: 0x1b1b1b, lid: 0x111111 };
    const fill = DATA.mesh.groups.map(([name]) => name === 'eye' ? new THREE.MeshStandardMaterial({ color: PAINT.eye, roughness: 0.12, side: THREE.DoubleSide })
      : new THREE.MeshToonMaterial({ color: PAINT[name] ?? 0xffffff, emissive: PAINT[name] === undefined ? 0x20252c : 0x000000, gradientMap: steps, side: THREE.DoubleSide }));          // (a cool glow against the warm lamp: paper white)
    // the outline: the same skin a hair bigger, only its far side, in black
    const line = DATA.mesh.groups.map(([name]) => {
      const m = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });
      m.visible = !['eye', 'claw', 'pore', 'lid'].includes(name);
      m.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * 0.00085;'); };
      return m;
    });
    const made = [fill, line].map(materials_ => {
      const part = new THREE.SkinnedMesh(own, materials_);
      part.bind(mesh.skeleton, mesh.bindMatrix);
      part.frustumCulled = false;
      figure.group.add(part);
      return part;
    });
    made[0].castShadow = true;
    // the tuft on its head, its smile and the sparkle in its eyes, drawn on: each laid on the skin found by looking straight at it, and riding its bone
    const still = new THREE.Mesh(own, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), look = new THREE.Raycaster(), head = HEAD[index.head];
    still.updateMatrixWorld();
    const onSkin = (from, way) => { look.set(from, way); const hit = look.intersectObject(still)[0]; return hit ? hit.point.clone().addScaledVector(way, -0.0006) : null; };
    const fromAbove = (x, z) => onSkin(new THREE.Vector3(x, 0.3, z), new THREE.Vector3(0, -1, 0));
    const fromFront = (x, y) => onSkin(new THREE.Vector3(x, y, 0.3), new THREE.Vector3(0, 0, -1));
    const black = new THREE.MeshBasicMaterial({ color: 0x14110f });
    const ride = (thing, bone) => { thing.position.sub(HEAD[index[bone]]); figure.bones[index[bone]].add(thing); return thing; };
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
    ink = { parts: [...made, ...drawn] };
  }
  for (const part of ink.parts) part.visible = on;
  mesh.layers.set(on ? 1 : 0);          // (not drawn, but its bones' passengers still are: hiding it hid the smile)
}

async function shellFur(on) {
  const mesh = figure.mesh, original = mesh.geometry;
  if (!fur) {
    if (!on) return;
    // the other body: less flesh on the same bones, smaller ears, no spikes
    const slim = geometryOf((await import('./mouse_study_slim.js')).default);
    const body = new THREE.SkinnedMesh(slim, materials);
    body.bind(mesh.skeleton, mesh.bindMatrix);
    body.frustumCulled = false;
    body.castShadow = body.receiveShadow = true;
    figure.group.add(body);
    // ... and the furred part of its skin, for the layers
    const corners = slim.index.array, list = [], skin = new THREE.BufferGeometry();
    for (const name of Object.keys(slim.attributes)) skin.setAttribute(name, slim.attributes[name]);
    for (const g of slim.groups) {
      if (!FURRY.includes(DATA.mesh.groups[g.materialIndex]?.[0])) continue;
      skin.addGroup(list.length, g.count, g.materialIndex);
      for (let k = g.start; k < g.start + g.count; k++) list.push(corners[k]);
    }
    skin.setIndex(list);
    const layers = [];
  // how long the fur is, by the part of the body a point belongs to: short on ears and face, shorter and shorter down the legs
    const LONG = { ear: 0.18, paw: 0.10, fingers: 0.08, tips: 0.08, forearm: 0.32, shin: 0.34, hindfoot: 0.15, forefoot: 0.08, toes: 0.08, upperarm: 0.62, thigh: 0.75, head: 0.17, nose: 0.03, jaw: 0.07, whisk: 0.05, neck2: 0.45, neck1: 0.7 };
    const bone = slim.attributes.skinIndex, share = slim.attributes.skinWeight, long = new Float32Array(bone.count);
    for (let i = 0; i < bone.count; i++) {
      let sum = 0, total = 0;
      for (let k = 0; k < 4; k++) {
        const w = share.getComponent(i, k), name = DATA.bones[bone.getComponent(i, k)].split('.')[0];
        sum += w * (LONG[name] ?? 1);
        total += w;
      }
      long[i] = total ? sum / total : 1;
    }
    skin.setAttribute('furLong', new THREE.BufferAttribute(long, 1));
    const eyes = ['eye.L', 'eye.R'].map(n => HEAD[index[n]].clone());
    for (let n = 1; n <= SHELLS; n++) {
      const high = n / SHELLS;
      const mats = DATA.mesh.groups.map(([name], i) => {
        const m = new THREE.MeshStandardMaterial({ color: materials[i].color, roughness: 0.95, side: THREE.DoubleSide });
        m.visible = FURRY.includes(name);
        m.onBeforeCompile = shader => {
          Object.assign(shader.uniforms, { uHigh: { value: high }, uLong: { value: FUR_LONG }, uEyeL: { value: eyes[0] }, uEyeR: { value: eyes[1] } });
          shader.vertexShader = 'uniform float uHigh, uLong; attribute float furLong; varying vec3 vRest;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            vRest = position;
            float short_ = furLong * mix(1.0, 0.18, smoothstep(0.016, 0.046, position.z));          // (nearly bare towards the nose: the muzzle has to stay pointed)
            transformed += (normalize(normal) * uHigh + vec3(0.0, -0.45, -1.0) * uHigh * uHigh * 0.85) * uLong * short_;          // out, and combed back and down`);
          shader.fragmentShader = `uniform float uHigh; uniform vec3 uEyeL, uEyeR; varying vec3 vRest;
            float furHash(ivec3 c, uint salt) { uint h = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u ^ uint(c.z) * 83492791u ^ salt; h ^= h >> 13; h *= 1274126177u; return float((h >> 8) & 65535u) / 65535.0; }
            ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec3 grid = vRest / 0.00072;
            ivec3 cell = ivec3(floor(grid));
            float tall = 0.25 + 0.75 * furHash(cell, 7u);
            if (uHigh > tall || length(fract(grid) - 0.5) > 0.78 * (1.0 - 0.55 * uHigh / tall)) discard;
            if (uHigh > 0.08 && min(distance(vRest, uEyeL), distance(vRest, uEyeR)) < 0.0048) discard;
            diffuseColor.rgb *= (0.62 + 0.75 * uHigh) * (0.78 + 0.44 * furHash(cell, 31u));          // dark at the root, each hair its own shade`);
        };
        return m;
      });
      const shell = new THREE.SkinnedMesh(skin, mats);
      shell.bind(mesh.skeleton, mesh.bindMatrix);
      shell.frustumCulled = false;
      shell.receiveShadow = true;
      figure.group.add(shell);
      layers.push(shell);
    }
    fur = { body, layers };
  }
  mesh.visible = !on;
  fur.body.visible = on;
  for (const shell of fur.layers) shell.visible = on;
}

const seedFood = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: 0x2b2722, roughness: 0.6 }));
seedFood.scale.set(...SEED.half);
seedFood.castShadow = true;
seedFood.visible = false;
mouse.add(seedFood);
const under = footing();

// the skeleton, drawn over the skin on request
const boneLines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * N), 3)),
  new THREE.LineBasicMaterial({ color: 0x66ff99, depthTest: false }));
const joints = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * N), 3)),
  new THREE.PointsMaterial({ color: 0xffffff, size: 0.0035, depthTest: false }));
boneLines.renderOrder = joints.renderOrder = 10;
boneLines.visible = joints.visible = false;
boneLines.frustumCulled = joints.frustumCulled = false;
mouse.add(boneLines, joints);

// ---------- the keys: W faster (stand, creep, walk, walk 3, trot, fast trot, slow gallop, gallop), S slower and on into backwards, A D steer (standing: curls to that side), space jumps ----------
const GEARS = ['stand', 'creep', 'walk', 'strut', 'trot', 'fly', 'lope', 'gallop'];
const keysDown = new Set();
let gear = 0, steer = 0, heading = 0, posed = null;
window.addEventListener('keydown', e => {
  const key = e.code;
  if (key === 'KeyB') { setBranch(!onBranch); return; }
  if (key === 'KeyF') { clearFloor(!cleared); return; }
  if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyE', 'Space'].includes(key)) return;
  if (onBranch && !['KeyW', 'KeyS'].includes(key)) return;
  e.preventDefault();
  if (chosen !== 'keys') { gear = act === 'back' ? -1 : Math.max(0, GEARS.indexOf(act)); chosen = 'keys'; for (const other of bar.children) if (other.dataset.key && !['bones', 'look', 'fuzzy', 'mascot'].includes(other.dataset.key)) other.setAttribute('aria-pressed', 'false'); }
  keysDown.add(key);
  if (e.repeat) return;
  if (['KeyW', 'KeyS', 'Space'].includes(key)) posed = null;
  if (key === 'KeyR' || key === 'KeyE') { const want = key === 'KeyR' ? 'up' : 'eat'; posed = posed === want ? null : want; gear = 0; }
  if (key === 'KeyW') gear = Math.min(onBranch ? 2 : GEARS.length - 1, gear + 1);
  if (key === 'KeyS') gear = Math.max(onBranch ? 0 : -1, gear - 1);          // (past standing still: backwards)
  if (key === 'Space') {
    if (gear > 0 && !onBranch) { if (at.leap < 0) at.leap = 0; }          // on the move: leap and run on
    else { gear = 0; keysDown.add('jump'); }
  }
});
window.addEventListener('keyup', e => keysDown.delete(e.code));
window.addEventListener('blur', () => keysDown.clear());

function drive(dt) {
  const side = (keysDown.has('KeyA') ? 1 : 0) - (keysDown.has('KeyD') ? 1 : 0);          // (+: to its left)
  if (chosen === 'keys') {
    if (at.jump >= 0) keysDown.delete('jump');
    const next = keysDown.has('jump') ? 'jump' : posed ? posed : gear < 0 ? 'back' : gear ? GEARS[gear] : side > 0 ? 'left' : side < 0 ? 'right' : 'stand';
    if (next !== act) begin(next);
  }
  const moving = Math.max(at.creep, at.walk, at.run);
  steer += ((!onBranch && chosen === 'keys' && moving > 0.05 ? side : 0) - steer) * Math.min(1, 3 * dt);
  heading += steer * (1.5 + 0.8 * at.run) * moving * dt;
}

const things = new THREE.Group();
scene.add(things);

// ---------- things to walk over: pebbles, twigs, a log, a flat rock. One half metre tile, repeated like the marks on the floor ----------
const TILE = 1.5;
let seeded = 7;
const dice = (a, b) => a + (b - a) * ((seeded = (seeded * 16807) % 2147483647) / 2147483647);
const STONES = [];                                   // x, z, radius, height
while (STONES.length < 190) {
  const x = dice(-0.73, 0.73), z = dice(-0.73, 0.73), r = dice(0.006, 0.017);
  if (Math.abs(x) > 0.095 || z < -0.08) STONES.push([x, z, r, r * dice(0.4, 0.65)]);          // (the lane ahead is for the logs)
}
// x0, z0, x1, z1, radius. Long logs to walk along (the first straight ahead of the start), short ones across to climb over, sticks lying about
const TWIGS = [[0.0, 0.13, 0.005, 0.72, 0.016], [-0.19, -0.05, -0.17, 0.68, 0.011], [0.21, -0.62, 0.20, 0.12, 0.024], [-0.70, -0.31, 0.03, -0.29, 0.019], [0.46, -0.02, 0.50, 0.70, 0.030], [-0.48, -0.68, -0.40, 0.02, 0.014],
  [-0.075, 0.085, 0.075, 0.093, 0.0055], [0.30, 0.36, 0.44, 0.34, 0.011], [-0.40, 0.30, -0.25, 0.33, 0.019], [0.32, -0.20, 0.46, -0.16, 0.0055],
  [-0.33, 0.09, -0.23, 0.125, 0.0042], [0.10, -0.13, 0.125, -0.25, 0.0048], [-0.31, -0.13, -0.22, -0.19, 0.003], [0.58, -0.45, 0.70, -0.52, 0.0042], [-0.66, 0.46, -0.55, 0.60, 0.004], [0.30, 0.62, 0.40, 0.55, 0.0035]];
const ROCK = { x: -0.14, z: -0.015, r: 0.055, h: 0.014, ramp: 0.022 };

let cleared = false;          // an empty floor, to watch the gaits without things in the way
function clearFloor(on) {
  cleared = on;
  things.visible = !on && !onBranch;
}
function heightAt(x, z) {
  if (cleared) return 0;
  x -= TILE * Math.round(x / TILE);
  z -= TILE * Math.round(z / TILE);
  let h = 0;
  for (const [sx, sz, r, top] of STONES) {
    const d = ((x - sx) ** 2 + (z - sz) ** 2) / (r * r);
    if (d < 1) h = Math.max(h, top * (1 - d));
  }
  for (const [x0, z0, x1, z1, r] of TWIGS) {
    const dx = x1 - x0, dz = z1 - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = ((x - x0 - dx * t) ** 2 + (z - z0 - dz * t) ** 2) / (r * r);
    if (d < 1) h = Math.max(h, 1.8 * r * Math.sqrt(1 - d * d));
  }
  const out = Math.hypot(x - ROCK.x, z - ROCK.z);
  return Math.max(h, ROCK.h * clamp((ROCK.r - out) / ROCK.ramp, 0, 1));
}
{
  const matte = color => new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
  const bark = matte(0x5c4630), pale = matte(0xa98b62), slate = matte(0x77736c);          // (a log's cut ends are pale)
  const dome = new THREE.LatheGeometry(Array.from({ length: 5 }, (_, i) => new THREE.Vector2(1 - i / 4, 1 - (1 - i / 4) ** 2)), 10);          // (few corners: there are 1700 of them)
  const tile = new THREE.Group();
  const add = (geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    tile.add(m);
    return m;
  };
  const stones = new THREE.InstancedMesh(dome, matte(0xffffff), STONES.length * 9);
  const place = new THREE.Matrix4(), tint = new THREE.Color();
  let n = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) STONES.forEach(([x, z, r, top], k) => {
    stones.setMatrixAt(n, place.makeScale(r, top, r).setPosition(x + i * TILE, 0, z + j * TILE));
    stones.setColorAt(n++, tint.set([0x8d8a84, 0x6f6a63, 0xa49e93, 0x7c7168][k % 4]));
  });
  stones.receiveShadow = true;          // (their own small shadows are not worth drawing twice)
  things.add(stones);
  for (const [x0, z0, x1, z1, r] of TWIGS) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const stick = add(new THREE.CylinderGeometry(r, r, length, 20), [bark, pale, pale], (x0 + x1) / 2, r * 0.8, (z0 + z1) / 2);
    stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x1 - x0, 0, z1 - z0).normalize());
  }
  add(new THREE.CylinderGeometry(ROCK.r - ROCK.ramp, ROCK.r, ROCK.h, 9), slate, ROCK.x, ROCK.h / 2, ROCK.z);
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const copy = tile.clone();
      copy.position.set(i * TILE, 0, j * TILE);
      things.add(copy);
    }
  }
}

// ---------- a branch hung above the ground, ten mice long, thick here and thin there ----------
const BRANCH = new THREE.CatmullRomCurve3([[0, 0.10, -0.75], [0.015, 0.125, -0.52], [-0.02, 0.115, -0.28], [0.0, 0.15, -0.04], [0.025, 0.165, 0.20], [0.0, 0.13, 0.44], [-0.015, 0.12, 0.75]].map(p => new THREE.Vector3(...p)));
const LENGTH = BRANCH.getLength();
const thickness = u => 0.0112 + 0.0045 * Math.sin(u * 19) + 0.002 * Math.sin(u * 47 + 1);          // (about 5 to 18 mm)
const hung = new THREE.Group();
hung.visible = false;
scene.add(hung);
{
  const bark = new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.95 });
  const tube = (curve, radius, rings, sides) => {
    const pos = [], index_ = [], up = new THREE.Vector3(0, 1, 0);
    for (let r = 0; r <= rings; r++) {
      const u = r / rings, c = curve.getPointAt(u), t = curve.getTangentAt(u);
      const side = new THREE.Vector3().crossVectors(up, t).normalize(), top = new THREE.Vector3().crossVectors(t, side).normalize();
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * 2 * Math.PI;
        const p = c.clone().addScaledVector(side, Math.cos(a) * radius(u)).addScaledVector(top, Math.sin(a) * radius(u));
        pos.push(p.x, p.y, p.z);
      }
      if (r) for (let k = 0; k < sides; k++) {
        const a = (r - 1) * sides + k, b = (r - 1) * sides + (k + 1) % sides;
        index_.push(a, b, b + sides, a, b + sides, a + sides);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index_);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, bark);
    m.castShadow = m.receiveShadow = true;
    hung.add(m);
  };
  tube(BRANCH, thickness, 260, 14);
  for (const [u, dx, dy, dz] of [[0.18, -0.09, 0.05, 0.05], [0.41, 0.08, -0.04, 0.07], [0.63, -0.07, 0.07, -0.04], [0.84, 0.09, 0.04, 0.06]]) {
    const from = BRANCH.getPointAt(u);
    tube(new THREE.CatmullRomCurve3([from, from.clone().add(new THREE.Vector3(dx * 0.5, dy * 0.3, dz * 0.6)), from.clone().add(new THREE.Vector3(dx, dy, dz))]), v => 0.004 * (1 - v) + 0.001, 24, 8);
  }
  for (const u of [0, 1]) {
    const top = BRANCH.getPointAt(u);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, top.y + 0.02, 10), bark);
    post.position.set(top.x, (top.y + 0.02) / 2, top.z + (u ? 0.012 : -0.012));
    post.castShadow = true;
    hung.add(post);
  }
}

let onBranch = false, along = 0.06, going = 1, around = 0;
function setBranch(on) {
  onBranch = on;
  hung.visible = on;
  things.visible = !on && !cleared;
  along = 0.06;
  going = 1;
  around = 0;
  gear = on ? 2 : 0;
  posed = null;
  heading = 0;
  chosen = 'keys';
  mouse.position.set(0, 0, 0);
  mouse.rotation.set(0, 0, 0);
  if (on) mouse.position.copy(BRANCH.getPointAt(along));
  controls.target.copy(mouse.position);
  camera.position.copy(mouse.position).add(new THREE.Vector3(0.34, 0.1, 0.03));
}

// walks along it; at an end it turns round
function travel(speed, dt) {
  if (around > 0) {
    around += dt / 1.6;
    if (around >= 1) { around = 0; going = -going; }
  } else {
    along += (going * speed * dt) / LENGTH;
    if ((going > 0 && along > 0.965) || (going < 0 && along < 0.035)) around = 0.001;
  }
  along = clamp(along, 0.035, 0.965);
  const t = BRANCH.getTangentAt(along).multiplyScalar(going), up = new THREE.Vector3(0, 1, 0);
  const x = new THREE.Vector3().crossVectors(up, t).normalize(), y = new THREE.Vector3().crossVectors(t, x);
  mouse.position.copy(BRANCH.getPointAt(along)).addScaledVector(y, thickness(along) - CROUCH);
  mouse.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, t)).multiply(turnY(Math.PI * ease(around)));
  heading = Math.atan2(t.x, t.z) + Math.PI * ease(around);
}

// ---------- a log underfoot and lying the mouse's way: it lines itself up on the middle and takes hold on both sides ----------
let gripping = 0, log_ = null;
function findLog() {
  if (at.drape > 0.01) return log_;
  if (cleared || at.curl > 0.01 || at.up > 0.01 || at.eat > 0.01 || at.jump >= 0 || at.leap >= 0 || keysDown.has('KeyA') || keysDown.has('KeyD')) return null;
  const fx = Math.sin(heading), fz = Math.cos(heading);
  for (const [x0, z0, x1, z1, r] of TWIGS) {
    if (r < 0.009) continue;          // (thin sticks are just stepped over)
    const cx = mouse.position.x - (x0 + x1) / 2, cz = mouse.position.z - (z0 + z1) / 2;
    const wx = cx - TILE * Math.round(cx / TILE), wz = cz - TILE * Math.round(cz / TILE);
    const length = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / length, uz = (z1 - z0) / length;
    const on = wx * ux + wz * uz, side = wx * uz - wz * ux, with_ = fx * ux + fz * uz;
    if (Math.abs(on) > length / 2 - 0.005 || Math.abs(side) > r + 0.016 || Math.abs(with_) < 0.78) continue;
    return { r, side, nx: uz, nz: -ux, way: Math.atan2(ux * Math.sign(with_), uz * Math.sign(with_)) };
  }
  return null;
}

// something too tall to step over, and room to land beyond it: it just jumps over (her: "rl mouse would just jump over it")
let over = null;
function lookForHop(speed) {
  if (over || onBranch || cleared || speed < 0.03 || dir < 0 || gripping > 0.1 || log_ && gripping > 0 || at.jump >= 0 || at.leap >= 0 || at.curl > 0.01 || at.up > 0.01 || at.eat > 0.01) return;
  const fx = Math.sin(heading), fz = Math.cos(heading), h = d => heightAt(mouse.position.x + fx * d, mouse.position.z + fz * d), here = h(0);
  let near = null, top = 0;
  for (let d = 0.045; d <= 0.075 && near === null; d += 0.005) if (h(d) - here > 0.022) near = d;
  if (near === null) return;
  let flat = 0, end = null;
  for (let d = near; d <= near + 0.17 && end === null; d += 0.005) {
    top = Math.max(top, h(d) - here);
    flat = h(d) - here < 0.010 ? flat + 0.005 : 0;
    if (flat >= 0.02) end = d - 0.02;
  }
  if (end === null || top > 0.075) return;          // (too wide or too high: climbs it)
  const far = end + 0.085;          // (its hind feet past it too)
  over = { u: 0, far, dur: 0.26 + 0.7 * far, high: top + 0.022, from: mouse.position.y, to: h(far) };
}
function hopping(pose, dt) {
  over.u = Math.min(1, over.u + dt / over.dur);
  const u = over.u;
  mouse.position.y = over.from + (over.to - over.from) * u + over.high * Math.sin(Math.PI * u);
  mouse.rotation.x *= 1 - Math.min(1, 10 * dt);
  mouse.rotation.z *= 1 - Math.min(1, 10 * dt);
  const shown = mix(pose, galloping(0.06 + 0.64 * u), ease(Math.min(u, 1 - u) * 4));          // (the flying part of the bound: nose up, then down)
  if (u >= 1) {
    Object.assign(under, footing(), { y: over.to });
    over = null;
  }
  return shown;
}

const who = () => ({ group: mouse, heading, under, ground: heightAt, free: at.curl < 0.01 && at.up < 0.01 && at.eat < 0.01 && at.jump < 0 && at.leap < 0 });

function floorOrLog(pose, dt) {
  const found = findLog();
  if (found) log_ = found;
  gripping = toward(gripping, found ? 1 : 0, (found ? 1.4 : 2.0) * dt);
  if (found) {          // ease onto the middle and line up
    const k = Math.min(1, 2.5 * dt) * gripping;
    mouse.position.x -= found.nx * found.side * k;
    mouse.position.z -= found.nz * found.side * k;
    heading += Math.atan2(Math.sin(found.way - heading), Math.cos(found.way - heading)) * k;
  }
  const held = gripping > 0 && log_ ? { p: pose.p.map(v => v.clone()), q: pose.q.map(v => v.clone()) } : null;
  settle(pose, dt, who());
  if (!held) return pose;
  const e = ease(gripping);
  grip(held, log_.r, at.walk, true);
  mouse.position.y += (1.8 * log_.r - CROUCH - mouse.position.y) * e;          // (the log's top is 1.8 radii up)
  mouse.rotation.x *= 1 - e;
  return mix(pose, held, e);
}

// ---------- its eyes go where it is going: the head turns to the nearest thing ahead ----------
const gaze = { yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, at: null, since: 0, seen: [] };

// the pointer: while it has moved lately the mouse watches it (to try the head out by hand)
const stepping = { planted: {} };
const pointer = { at: new THREE.Vector2(), moved: -Infinity, on: true };
canvas.addEventListener('pointermove', e => { pointer.at.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2); pointer.moved = performance.now(); });
canvas.addEventListener('pointerleave', () => { pointer.moved = -Infinity; });
const ray = new THREE.Raycaster();
function towardsPointer(pose) {
  mouse.updateMatrixWorld();
  const head = pose.p[index.head].clone().applyMatrix4(mouse.matrixWorld);
  // a point "on the glass": on the pointer's ray, a little nearer to you than the head
  ray.setFromCamera(pointer.at, camera);
  const facing = camera.getWorldDirection(new THREE.Vector3());
  const glass = new THREE.Plane().setFromNormalAndCoplanarPoint(facing, head.clone().addScaledVector(facing, -0.07));
  const spot = ray.ray.intersectPlane(glass, new THREE.Vector3());
  if (!spot) return null;
  const d = mouse.worldToLocal(spot).sub(pose.p[index.head]);
  const yaw = Math.atan2(d.x, d.z), behind = clamp((2.7 - Math.abs(yaw)) / 0.6, 0, 1);          // (right behind it: it gives up rather than flicking from side to side)
  return { yaw: clamp(yaw, -1.65, 1.65) * behind, pitch: clamp(Math.atan2(-d.y, Math.hypot(d.x, d.z)), -1.0, 0.8) * behind };
}
function interesting() {
  const out = [];
  if (cleared) return out;
  const near = (name, x, z, h) => {          // the nearest copy of it in the repeating world, as seen from the mouse (its own frame)
    const dx = x - mouse.position.x - TILE * Math.round((x - mouse.position.x) / TILE), dz = z - mouse.position.z - TILE * Math.round((z - mouse.position.z) / TILE);
    const s = Math.sin(heading), c = Math.cos(heading);
    const side = c * dx - s * dz, ahead = s * dx + c * dz;
    if (ahead > 0.06 && ahead < 0.42 && Math.abs(side) < 0.75 * ahead + 0.04) out.push({ side, ahead, h, key: name });          // (it keeps its name while it comes closer)
  };
  STONES.forEach(([x, z, , top], i) => near('stone' + i, x, z, top));
  for (const [n, [x0, z0, x1, z1, r]] of TWIGS.entries()) {
    // the point of it straight ahead
    const fx = Math.sin(heading), fz = Math.cos(heading), px = mouse.position.x + fx * 0.16, pz = mouse.position.z + fz * 0.16;
    const wx = px - TILE * Math.round((px - (x0 + x1) / 2) / TILE), wz = pz - TILE * Math.round((pz - (z0 + z1) / 2) / TILE);
    const dx = x1 - x0, dz = z1 - z0, t = clamp(((wx - x0) * dx + (wz - z0) * dz) / (dx * dx + dz * dz), 0, 1);
    near('wood' + n, x0 + dx * t, z0 + dz * t, 1.8 * r);
  }
  near('rock', ROCK.x, ROCK.z, ROCK.h);
  return out.sort((a, b) => a.ahead + 0.7 * Math.abs(a.side) - b.ahead - 0.7 * Math.abs(b.side));
}

function watch(pose, dt) {
  const moving = Math.max(at.creep, at.walk, at.trot, at.run);
  gaze.since += dt;
  let want = null;
  const mine = pointer.on && performance.now() - pointer.moved < 6000 ? towardsPointer(pose) : null;
  if (!mine && moving > 0.2 && at.jump < 0 && !onBranch) {
    const things_ = interesting();
    // looks at one thing for a moment, then at something it has not just looked at
    want = things_.find(o => o.key === gaze.at);
    if (!want || gaze.since > 1.5) {
      want = things_.find(o => !gaze.seen.includes(o.key)) || things_[0] || null;
      if (want) {
        gaze.at = want.key;
        gaze.since = 0;
        gaze.seen = [want.key, ...gaze.seen].slice(0, 4);
      }
    }
  }
  let yaw = 0, pitch = 0;
  if (mine) ({ yaw, pitch } = mine);
  else if (onBranch && moving > 0.2) { yaw = 0.12 * Math.sin(clock * 0.9); pitch = 0.18; }          // on the branch: down at its footing
  else if (want) {
    const head = pose.p[index.head];
    yaw = clamp(Math.atan2(want.side - head.x, want.ahead - head.z), -0.75, 0.75);
    pitch = clamp(Math.atan2(head.y + mouse.position.y - want.h, Math.max(0.03, want.ahead - head.z)), -0.3, 0.5);          // (positive: down)
  }
  // asleep or with its mouth full it does not look round
  const awake = (1 - ease(at.curl * 3)) * (1 - ease(at.eat * 2));
  // a soft spring: it gets going and comes to rest gently
  const stiff = 7;
  for (const [axis, v, goal] of [['yaw', 'vyaw', yaw * awake], ['pitch', 'vpitch', pitch * awake]]) {
    for (let step_ = 0; step_ < 4; step_++) {
      gaze[v] += (stiff * stiff * (goal - gaze[axis]) - 2 * stiff * gaze[v]) * (dt / 4);
      gaze[axis] += gaze[v] * (dt / 4);
    }
  }
  // standing, the front paws stay put and step round after the chest, one at a time
  const standing = moving < 0.001 && at.up < 0.01 && at.eat < 0.01 && at.curl < 0.01 && at.jump < 0 && !onBranch;
  const were = standing ? ['L', 'R'].map(side => pose.p[index['paw.' + side]].clone()) : null;
  turnHead(pose, gaze.yaw, gaze.pitch);
  if (!standing) { stepping.planted = {}; return; }
  ['L', 'R'].forEach((side, n) => {
    const i = index['paw.' + side], want = { p: pose.p[i].clone(), q: pose.q[i].clone() };
    const foot = stepping.planted[side] || (stepping.planted[side] = { p: were[n], t: -1 });
    const other = stepping.planted[side === 'L' ? 'R' : 'L'];
    if (foot.t < 0 && Math.hypot(foot.p.x - want.p.x, foot.p.z - want.p.z) > 0.006 && !(other && other.t >= 0)) { foot.t = 0; foot.from = foot.p.clone(); }
    let hop = 0;
    if (foot.t >= 0) {
      foot.t = Math.min(1, foot.t + dt / 0.22);
      foot.p.copy(foot.from).lerp(want.p, ease(foot.t));
      hop = 0.004 * Math.sin(Math.PI * foot.t);
      if (foot.t >= 1) foot.t = -1;
    }
    // only its PLACE is held: its height and lie stay what the ground under it says now (pinned as it was that instant, a paw still coming down hung in the air: her)
    reach(pose, side, FRONT, new THREE.Vector3(foot.p.x, want.p.y + hop, foot.p.z), want.q);
  });
}

function show(pose) {
  figure.show(pose);
  const lines = boneLines.geometry.attributes.position.array, dots = joints.geometry.attributes.position.array;
  for (let i = 0; i < N; i++) {
    const parent = DATA.parents[i] < 0 ? i : DATA.parents[i];
    pose.p[parent].toArray(lines, 6 * i);
    pose.p[i].toArray(lines, 6 * i + 3);
    pose.p[i].toArray(dots, 3 * i);
  }
  boneLines.geometry.attributes.position.needsUpdate = joints.geometry.attributes.position.needsUpdate = true;
  seedFood.visible = at.eat > 0.75 && !!pose.food;
  if (seedFood.visible) { seedFood.position.copy(pose.food.p); seedFood.quaternion.copy(pose.food.q); }
}

// ---------- what it does ----------
const SHOW = [['stand', 3], ['creep', 7], ['left', 5], ['right', 7], ['stand', 2], ['walk', 4], ['strut', 4], ['trot', 5], ['fly', 5], ['lope', 5], ['gallop', 6], ['stand', 3], ['jump', 2.5], ['up', 5], ['eat', 7], ['sleep', 11], ['stand', 3]];
let chosen = 'auto', step = 0, since = 0, act = 'stand', clock = 0, phase = 0, stride = 0, trotPhase = 0, creepPhase = 0;
// where the body is: how far curled to a side (-1 right .. 1 left), asleep (0..1), walking (0..1). Each moves at its own pace, and only from straight into another
let dir = 1;          // which way the legs are going: 1 forwards, -1 backing
const at = { drape: 0, high: 0, soar: 0, fast: 0, bend: 0, curl: 0, creep: 0, walk: 0, trot: 0, run: 0, up: 0, eat: 0, jump: -1, leap: -1 };          // (leap: 0..1 through a running jump)          // (jump: seconds into it, -1 when not)
const toward = (v, goal, most) => v + clamp(goal - v, -most, most);

function advance(dt) {
  if (at.leap >= 0 && (at.leap += dt / LEAP) >= 1) at.leap = -1;
  const side = act === 'left' ? 1 : act === 'right' ? -1 : 0;
  const still = at.creep < 0.001 && at.walk < 0.001 && at.trot < 0.001 && at.run < 0.001 && at.jump < 0;
  const upright = at.curl < 0.001 && at.up < 0.001 && at.eat < 0.001 && still, straight = Math.abs(at.bend) < 0.001;
  if (at.jump >= 0) {
    at.jump += dt;
    if (at.jump >= JUMP.time) {          // landed: the mouse is that much further on
      at.jump = -1;
      mouse.position.x += Math.sin(heading) * JUMP.far;
      mouse.position.z += Math.cos(heading) * JUMP.far;
      if (act === 'jump') act = 'stand';
    }
  } else if (act === 'jump' && straight && upright) at.jump = 0;
  at.bend = toward(at.bend, upright ? side : 0, 0.75 * dt);
  at.curl = toward(at.curl, act === 'sleep' && !onBranch && !(log_ && gripping > 0.5) && straight && still && at.up < 0.001 && at.eat < 0.001 ? 1 : 0, 0.4 * dt);
  const settled = straight && still && at.curl < 0.001;
  at.up = toward(at.up, act === 'up' && settled && at.eat < 0.001 ? 1 : 0, 1.1 * dt);
  at.eat = toward(at.eat, act === 'eat' && settled && at.up < 0.001 ? 1 : 0, 1.1 * dt);
  const free = straight && at.curl < 0.001 && at.up < 0.001 && at.eat < 0.001 && at.jump < 0;
  // backwards is the walk played the other way round: it comes to a stop before changing direction
  const way = act === 'back' ? -1 : 1;
  if (at.walk < 0.02 && at.creep < 0.02) dir = way;
  const pace = free && way === dir ? (act === 'back' ? 2 : GEARS.indexOf(act)) : 0;
  at.creep = toward(at.creep, pace === 1 ? 1 : 0, 0.9 * dt);
  at.walk = toward(at.walk, pace >= 2 ? 1 : 0, (pace >= 2 || at.trot < 0.001 ? 0.9 : 0) * dt);
  at.high = toward(at.high, pace >= 3 ? 1 : 0, 1.1 * dt);
  at.trot = toward(at.trot, pace >= 4 ? 1 : 0, 0.8 * dt);
  at.soar = toward(at.soar, pace >= 5 ? 1 : 0, 1.1 * dt);
  at.run = toward(at.run, pace >= 6 ? 1 : 0, 0.7 * dt);
  at.fast = toward(at.fast, pace >= 7 ? 1 : 0, 1.2 * dt);
}

function body_() {
  let pose;
  if (at.up > 0) return rearing(clock, ease(at.up));
  if (at.eat > 0) return eating(clock, ease(at.eat));
  if (at.curl > 0) pose = curled(clock, ease(at.curl));
  else pose = croissant(clock, at.bend >= 0 ? 1 : -1, Math.abs(at.bend));
  const solved = solve(pose.turns, pose.root);
  if (at.curl > 0) tuck(solved, ease(at.curl));
  if (at.jump >= 0) return jumping(at.jump);
  let moving = at.creep > 0 ? mix(solved, creeping(creepPhase % 1), ease(at.creep)) : solved;
  if (at.walk > 0) moving = mix(moving, mix(walking(phase), strutting(phase), ease(at.high)), ease(at.walk));
  if (at.trot > 0) moving = mix(moving, mix(trotting(at.heldTrot ?? trotPhase % 1), flying(at.heldTrot ?? trotPhase % 1), ease(at.soar)), ease(at.trot));
  if (at.run > 0) moving = mix(moving, mix(loping(at.held ?? stride % 1), galloping(at.held ?? stride % 1), ease(at.fast)), ease(at.run));
  if (at.leap >= 0) moving = leaping(moving, at.leap);
  heels(moving, (at.curl > 0 ? 1 - ease(at.curl * 2) : 1) * (1 - 0.6 * ease(at.creep)));
  return lean(moving, 6.5 * steer);
}

function begin(name) { act = name; since = 0; }

const bar = document.createElement('div');
bar.id = 'bar';
for (const [key, label] of [['auto', 'auto'], ['stand', 'stand'], ['left', 'turn left'], ['right', 'turn right'], ['back', 'back'], ['creep', 'creep'], ['walk', 'walk'], ['strut', 'walk 3'], ['trot', 'trot'], ['fly', 'fast trot'], ['lope', 'slow gallop'], ['gallop', 'gallop'], ['jump', 'jump'], ['up', 'stand up'], ['eat', 'eat'], ['sleep', 'sleep'], ['branch', 'branch'], ['floor', 'clear floor'], ['look', 'watch pointer'], ['fuzzy', 'fuzzy fur'], ['mascot', 'mascot'], ['bones', 'bones']]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.dataset.key = key;
  button.setAttribute('aria-pressed', String(key === 'auto' || key === 'look'));
  button.addEventListener('click', () => {
    if (key === 'floor') {
      clearFloor(!cleared);
      button.setAttribute('aria-pressed', String(cleared));
      return;
    }
    if (key === 'fuzzy' || key === 'mascot') {
      const on = button.getAttribute('aria-pressed') !== 'true';
      const other = bar.querySelector(`[data-key="${key === 'fuzzy' ? 'mascot' : 'fuzzy'}"]`);
      if (on && other.getAttribute('aria-pressed') === 'true') other.click();          // (one costume at a time)
      (key === 'fuzzy' ? shellFur : mascot)(on);
      button.setAttribute('aria-pressed', String(on));
      return;
    }
    if (key === 'look') {
      pointer.on = !pointer.on;
      button.setAttribute('aria-pressed', String(pointer.on));
      return;
    }
    if (key === 'branch') {
      setBranch(!onBranch);
      button.setAttribute('aria-pressed', String(onBranch));
      return;
    }
    if (onBranch && key !== 'sleep') setBranch(false);
    if (key === 'bones') {
      boneLines.visible = joints.visible = !joints.visible;
      button.setAttribute('aria-pressed', String(joints.visible));
      return;
    }
    chosen = key;
    for (const other of bar.children) if (!['bones', 'look', 'fuzzy', 'mascot'].includes(other.dataset.key)) other.setAttribute('aria-pressed', String(other === button));
    if (key !== 'auto') begin(key);
  });
  bar.appendChild(button);
}
const hint = document.createElement('span');
hint.textContent = 'W faster · S slower, backwards · A D steer · space jump · R stand up · E eat · B branch · F clear floor';
bar.appendChild(hint);
document.body.appendChild(bar);

let before = performance.now();
const view = new THREE.Vector3(0, 0.03, -0.01);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - before) / 1000, 0, 0.1);          // (the first frame can be stamped before we started)
  before = now;
  clock += dt;
  since += dt;
  advance(dt);
  if (chosen === 'auto' && since > SHOW[step][1]) { step = (step + 1) % SHOW.length; begin(SHOW[step][0]); }
  drive(dt);
  if (at.walk > 0) phase += (dir < 0 ? -0.7 : 1) * (0.07 / WALK.travel) * dt;
  if (at.creep > 0) creepPhase += dt / CREEP.time;
  if (at.trot > 0) trotPhase += dt / (TROT.time + (FLY.time - TROT.time) * ease(at.soar)) * (0.65 + 0.35 * ease(at.trot));
  if (at.run > 0) stride += (dt / (at.fast > 0.5 ? GALLOP : LOPE).time) * (0.7 + 0.3 * ease(at.run));
  // it really travels; the floor's marks repeat, so it is brought back to the middle by half a metre without anyone seeing
  let speed = (CREEP.stride / CREEP.time) * ease(at.creep);
  speed += ((dir < 0 ? -0.049 : 0.07) - speed) * ease(at.walk);
  speed += (TROT.stride / TROT.time + (FLY.stride / FLY.time - TROT.stride / TROT.time) * ease(at.soar) - speed) * ease(at.trot);
  speed += ((at.fast > 0.5 ? GALLOP.stride / GALLOP.time : LOPE.stride / LOPE.time) - speed) * ease(at.run);
  if (at.leap >= 0) speed = Math.max(speed, 0.22);
  if (onBranch) travel(Math.min(speed, 0.12), dt);
  else {
    lookForHop(speed);
    const going_ = over ? over.far / over.dur : speed;
    mouse.position.x += Math.sin(heading) * going_ * dt;
    mouse.position.z += Math.cos(heading) * going_ * dt;
  }
  for (const axis of onBranch ? [] : ['x', 'z']) {
    const over = Math.abs(mouse.position[axis]) > TILE / 2 ? Math.sign(mouse.position[axis]) * TILE : 0;
    mouse.position[axis] -= over;
    controls.target[axis] -= over;
    camera.position[axis] -= over;
  }
  time(clock, phase);
  let pose = body_();
  // sleep on a branch or a log: it drapes itself over it
  at.drape = toward(at.drape, act === 'sleep' && (onBranch || (log_ && gripping > 0.9)) && at.walk + at.creep < 0.02 ? 1 : 0, 0.7 * dt);
  const wooden = onBranch ? thickness(along) : log_ ? log_.r : 0;
  if (onBranch) {
    grip(pose, wooden, at.walk);
    if (at.drape > 0) pose = mix(pose, draped(clock, wooden), ease(at.drape));
  } else if (at.drape > 0 && log_) {
    mouse.position.y = 1.8 * log_.r - CROUCH;
    mouse.rotation.x = 0;
    pose = mix(pose, draped(clock, log_.r), ease(at.drape));
  } else {
    sway(pose, clock, (1 - ease(at.curl)) * (1 - gripping) * (1 - 0.7 * ease(at.run)));          // (before it rests on things: swayed after, it went into them)
    pose = over ? hopping(pose, dt) : floorOrLog(pose, dt);
  }
  watch(pose, dt);
  swivel(pose, clock, (1 - 0.9 * ease(at.curl)) * (1 - 0.6 * ease(at.run)));          // (still when asleep, nearly so at a gallop)
  show(pose);
  // the view follows the middle of the mouse (its feet stay where they are on the floor)
  const middle = new THREE.Vector3();
  for (const name of ['hips', 'thorax1', 'head']) middle.add(pose.p[index[name]]);
  view.lerp(middle.divideScalar(3), Math.min(1, 1.5 * dt));
  const goal = view.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), heading).add(mouse.position).setY(0.025 + mouse.position.y).sub(controls.target);
  if (controls.enabled) {
    controls.target.add(goal);
    camera.position.add(goal);
  }
  // eyes shut once it is asleep
  figure.eyes(at.curl < 0.7);
  controls.update();
  lamp.target.position.copy(mouse.position);
  lamp.position.copy(mouse.position).add(new THREE.Vector3(0.3, 0.8, 0.4));
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

window.mouseStudy = { rest: () => at.drape, hop: () => over && { u: over.u, far: over.far, high: over.high }, feet: () => { mouse.updateMatrixWorld(); return ['fingers.L', 'fingers.R', 'toes.L', 'toes.R'].map(n => { const w = bones[index[n]].position.clone().applyMatrix4(mouse.matrixWorld); return +((w.y - heightAt(w.x, w.z)) * 1000).toFixed(1); }); }, clearFloor, gaze: () => ({ ...gaze }), tip: () => bones[index[TAIL[TAIL.length - 1]]].position.toArray().map(v => v * 1000), clearance: () => clearance * 1000, toes: (kind, u) => { const pose = kind === 'walk' ? walking(u) : kind === 'trot' ? trotting(u) : galloping(u); flatten(pose, 'L', FRONT, p => p.y); flatten(pose, 'L', HIND, p => p.y); return ['fingers.L', 'toes.L'].flatMap(n => { const i = index[n], tip = new THREE.Vector3(0, -0.0008, 0.0055).applyQuaternion(pose.q[i]).add(pose.p[i]); return [pose.p[i].y * 1000, tip.y * 1000]; }); }, clock: () => clock, load: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }), gripping: () => gripping, setBranch, branch: () => ({ along, going, around }), goto: u => { along = u; }, heightAt, put: (x, z, h) => { mouse.position.x = x; mouse.position.z = z; heading = h; }, under, sample: (kind, u) => { const pose = kind === 'trot' ? trotting(u) : galloping(u); return ['hips', 'paw.L', 'hindfoot.L'].flatMap(n => [pose.p[index[n]].y, pose.p[index[n]].z]); }, holdTrot: u => { at.heldTrot = u; }, at, state: () => ({ gear, heading, steer, act, x: mouse.position.x, z: mouse.position.z }), hold: u => { at.held = u; }, where: () => mouse.position.z, nose: () => bones[index.head].position.clone().add(new THREE.Vector3(0, 0, 0.035).applyQuaternion(bones[index.head].quaternion)), begin: name => { chosen = name; begin(name); }, camera, controls, bones: () => { boneLines.visible = joints.visible = true; } };
