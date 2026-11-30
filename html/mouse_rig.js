// The mouse built from its skeleton, as a module: its body, and every way it can be posed. Used by the study page and the terrarium.
// A pose is { p: [position per bone], q: [rotation per bone] } in the mouse's own frame (y up, z forward).
import * as THREE from 'three';
import DATA from './mouse_study_data.js';

export const N = DATA.bones.length;
export const index = Object.fromEntries(DATA.bones.map((name, i) => [name, i]));
export const HEAD = DATA.heads.map(h => new THREE.Vector3(...h));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
export { DATA };

// the clock the poses breathe, sniff and sway by, and the walk's phase: set them before asking for a mouse's pose
let clock = 0, phase = 0;
export function time(c, p) { clock = c; phase = p; }

// ---------- the body ----------
const unpack = (Type, text) => new Type(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer);
// a packed skin (the data files) as a geometry; its groups go by DATA.groups' order of paints when named so
export function geometryOf(skin) {
  const own = new THREE.BufferGeometry();
  own.setAttribute('position', new THREE.BufferAttribute(unpack(Float32Array, skin.position), 3));
  own.setAttribute('normal', new THREE.BufferAttribute(unpack(Int8Array, skin.normal), 3, true));
  own.setAttribute('skinIndex', new THREE.BufferAttribute(unpack(Uint8Array, skin.skinIndex), 4));
  own.setAttribute('skinWeight', new THREE.BufferAttribute(unpack(Float32Array, skin.skinWeight), 4));
  own.setIndex(new THREE.BufferAttribute(unpack(Uint16Array, skin.index), 1));
  skin.groups.forEach(([name, first, count], i) => { const at = DATA.groups.indexOf(name); own.addGroup(first, count, at < 0 ? i : at); });
  return own;
}

// each skin is unpacked once; some coats are painted by body region: the same vertices, the triangles grouped differently
const unpacked = new Map();
function shapeOf(skin, coat) {
  if (!unpacked.has(skin)) unpacked.set(skin, { plain: geometryOf(skin) });
  const made = unpacked.get(skin), paint = skin.repaint && skin.repaint[coat];
  if (!paint) return { shape: made.plain, names: DATA.groups };
  if (!made[coat]) {
    const own = new THREE.BufferGeometry();
    for (const name of Object.keys(made.plain.attributes)) own.setAttribute(name, made.plain.attributes[name]);
    own.setIndex(new THREE.BufferAttribute(unpack(Uint16Array, paint.index), 1));
    paint.groups.forEach(([, first, count], i) => own.addGroup(first, count, i));
    made[coat] = own;
  }
  return { shape: made[coat], names: paint.groups.map(g => g[0]) };
}

// ---------- ears collide with the body (her), they do not pass into it ----------
// from a skin at rest: the outer part of each ear as points about its joint, and the body as balls about the spine and haunches
export function colliderOf(geometry) {
  const at = geometry.attributes.position, bone = geometry.attributes.skinIndex, weight = geometry.attributes.skinWeight, p = new THREE.Vector3();
  const ears = { L: [], R: [] }, around = {};
  for (let i = 0; i < at.count; i++) {
    let main = 0, most = 0;
    for (let k = 0; k < 4; k++) if (weight.getComponent(i, k) > most) { most = weight.getComponent(i, k); main = bone.getComponent(i, k); }
    const name = DATA.bones[main];
    p.fromBufferAttribute(at, i).sub(HEAD[main]);
    if (name.startsWith('ear.') && most > 0.9) ears[name.slice(4)].push(p.clone());
    else if (/^(hips|lumbar|thorax|thigh)/.test(name) && most > 0.4) (around[main] ||= []).push(p.length());
  }
  for (const side of ['L', 'R']) {          // the rim (the root belongs to the head), thinned out
    const far = Math.max(...ears[side].map(v => v.length()));
    const rim = ears[side].filter(v => v.length() > 0.55 * far);
    ears[side] = rim.filter((_, i) => i % Math.max(1, Math.floor(rim.length / 60)) === 0);
  }
  const balls = Object.entries(around).map(([i, d]) => [+i, d.sort((a, b) => a - b)[Math.floor(0.45 * d.length)]]);
  return { ears, balls };
}

// turns each ear about its joint until its rim is out of the balls
export function earsOut(pose, collider) {
  for (const side of ['L', 'R']) {
    const ear = index['ear.' + side], joint = pose.p[ear];
    for (let round = 0; round < 8; round++) {
      const turn = new THREE.Vector3();
      let count = 0;
      for (const offset of collider.ears[side]) {
        const point = offset.clone().applyQuaternion(pose.q[ear]).add(joint);
        for (const [b, radius] of collider.balls) {
          const away = point.clone().sub(pose.p[b]), deep = radius - away.length();
          if (deep <= 0.0004) continue;
          const arm = point.clone().sub(joint), axis = arm.clone().cross(away.normalize());
          if (axis.lengthSq() < 1e-10) continue;
          turn.addScaledVector(axis.normalize(), deep * deep / Math.max(0.006, arm.length()));
          count += deep;
        }
      }
      if (!count) break;
      const angle = turn.length() / count;
      if (angle < 1e-3) break;
      pose.q[ear] = new THREE.Quaternion().setFromAxisAngle(turn.normalize(), Math.min(0.3, 1.2 * angle)).multiply(pose.q[ear]);
    }
  }
}

export function createBody(skin, coat = 'brown') {
  const { shape, names } = shapeOf(skin, coat);
  const materials = names.map(name => new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...DATA.coats[coat][name]), roughness: name === 'eye' ? 0.15 : 0.85, side: THREE.DoubleSide }));
  const mesh = new THREE.SkinnedMesh(shape, materials);
  const bones = HEAD.map(head => { const b = new THREE.Bone(); b.position.copy(head); mesh.add(b); return b; });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group, mesh, bones, materials,
    collider: colliderOf(shape),          // (a page that dresses it in another skin gives it that one's)
    show(pose) { fists(pose); earsOut(pose, this.collider); for (let i = 0; i < N; i++) { bones[i].position.copy(pose.p[i]); bones[i].quaternion.copy(pose.q[i]); } },
    eyes(open) { materials.forEach((m, i) => { if (names[i] === 'eye') m.visible = open; }); },
  };
}

// ---------- poses: a turn per joint (pitch, yaw, roll; radians), carried down the chain ----------
const ORDER = DATA.bones.map((_, i) => i).sort((a, b) => depth(a) - depth(b));
function depth(i) { let d = 0; for (let j = DATA.parents[i]; j >= 0; j = DATA.parents[j]) d++; return d; }

export function solve(turns, root) {
  const out = { p: [], q: [] };
  const local = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const i of ORDER) {
    const t = turns[DATA.bones[i]], parent = DATA.parents[i];
    local.setFromEuler(euler.set(t ? t[0] : 0, t ? t[1] : 0, t ? t[2] : 0, 'YXZ'));
    if (parent < 0) {
      out.p[i] = HEAD[i].clone().add(root);
      out.q[i] = local.clone();
    } else {
      out.p[i] = HEAD[i].clone().sub(HEAD[parent]).applyQuaternion(out.q[parent]).add(out.p[parent]);
      out.q[i] = out.q[parent].clone().multiply(local);
    }
  }
  return out;
}

export const SPINE = ['lumbar1', 'lumbar2', 'thorax1', 'thorax2', 'thorax3', 'neck1', 'neck2', 'head'];
export const TAIL = DATA.bones.filter(name => /^tail\d+$/.test(name)).sort((a, b) => a.slice(4) - b.slice(4));
const PER = 6 / TAIL.length;          // (the tail's turns below were worked out for six joints: shared over however many there are)
const both = (name, turn) => ({ [name + '.L']: turn, [name + '.R']: [turn[0], -turn[1], -turn[2]] });

// sniffing: little bouts, the nose alone (not the whole head)
function sniff(t) {
  const bout = ease((Math.sin(t * 1.7) + 0.35) * 2);
  return [0.11 * Math.sin(t * 13) * bout, 0.07 * Math.sin(t * 8.5 + 1) * bout, 0];
}

// the whole face when it sniffs: nose, whiskers whisking fore and aft, the jaw working a little
export function face(t) {
  const bout = ease((Math.sin(t * 1.7) + 0.35) * 2), whisk = 0.20 * Math.sin(t * 11) * bout + 0.04 * Math.sin(t * 3);
  return { nose: sniff(t), 'whisk.L': [0, whisk, 0], 'whisk.R': [0, -whisk, 0], jaw: [0.05 * Math.max(0, Math.sin(t * 8)) * (1 - bout), 0, 0] };
}

// the head goes where it wants to, the hind feet stay: the turn shared out along the spine, the front paws stepping round
export function croissant(t, side, amount) {
  const turns = {};
  const share = [0.11, 0.12, 0.13, 0.13, 0.13, 0.13, 0.13, 0.12];
  SPINE.forEach((name, i) => { turns[name] = [0, side * 3.5 * share[i] * amount, 0]; });
  turns.head[0] = 0.12 * amount;
  Object.assign(turns, face(t));
  turns.head[1] += 0.07 * Math.sin(t * 0.9) * (1 - amount);
  turns['ear.L'] = [0, 0, 0.06 * Math.max(0, Math.sin(t * 3.7)) * (1 - amount)];
  TAIL.forEach((name, i) => { turns[name] = [0, -side * 0.12 * PER * amount * (i > 0 ? 1 : 0.3), 0]; });
  const step = Math.sin(Math.PI * amount) * 0.5;
  turns['upperarm.L'] = [-step * Math.max(0, Math.sin(amount * 14)), 0, 0];
  turns['upperarm.R'] = [-step * Math.max(0, -Math.sin(amount * 14)), 0, 0];
  // the hind feet hold, until the outer one gives up and steps forward round the curl (the .L bones are on the -x side: outer when turning towards +x)
  const outer = side > 0 ? '.L' : '.R', go = ease((amount - 0.6) / 0.4), lift = Math.sin(Math.PI * go);
  turns['thigh' + outer] = [-0.55 * go, side * 0.30 * go, 0];
  turns['shin' + outer] = [0.50 * lift, 0, 0];
  turns['hindfoot' + outer] = [0.55 * go - 0.35 * lift, 0, 0];
  return { turns, root: new THREE.Vector3(0, 0.0008 * Math.sin(t * 5) * (1 - amount), 0) };
}

// asleep: rolled up, nose to the hips, tail round the front, legs folded under (her drawing)
export function curled(t, amount) {
  const a = amount, breath = 0.012 * Math.sin(t * 2.2) * a;
  const turns = { hips: [-0.10 * a, -0.30 * a, 0.18 * a] };
  const bend = [0.47, 0.50, 0.52, 0.52, 0.46, 0.36, 0.26, 0.12];
  SPINE.forEach((name, i) => { turns[name] = [(i < 4 ? 0.035 + breath : 0.10) * a, bend[i] * a, 0]; });
  turns.head = [0.24 * a, 0.08 * a, -0.35 * a];
  Object.assign(turns, both('thigh', [-0.75 * a, 0, 0]), both('shin', [1.25 * a, 0, 0]), both('hindfoot', [-0.55 * a, 0.2 * a, 0]));
  Object.assign(turns, both('upperarm', [-0.55 * a, 0, 0]), both('forearm', [-0.65 * a, 0, 0]), both('paw', [0.7 * a, 0, 0]));
  Object.assign(turns, both('ear', [-0.6 * a, -0.2 * a, 0.2 * a]));
  turns['ear.R'] = [-0.6 * a, -0.3 * a, 0.2 * a];          // (the inner ear, turned the same way as the outer, cut into the flank: her picture)
  turns.nose = [0.07 * Math.sin(t * 11) * Math.max(0, Math.sin(t * 0.8) - 0.6) * a, 0, 0];
  turns['whisk.L'] = [0, -0.35 * a, 0];
  turns['whisk.R'] = [0, 0.35 * a, 0];
  turns.jaw = [0, 0, 0];          // (a twitch now and then, asleep)
  return { turns, root: new THREE.Vector3(0, -0.0205 * a, 0) };          // (settled right down: the fur lies over the paws)
}

// ---------- walking and creeping, one family: low, knees along the flanks, one paw set down after another (her: the old walk "still a bit like pigs"; the creep: "belly basically on
// the floor, feet more sideways, sneaks forward one foot at a time") ----------
export const WALK = { travel: DATA.walk.travel };
export const CREEP = { stride: 0.026, time: 1.5 };
const SNEAK = { stride: CREEP.stride, duty: 0.82, drop: 0.0172, lift: 0.0040, ears: 0.38, neck: 0.10, head: -0.17, aside: 0.0085, toe: 0.60, elbow: 1.2, nod: 0.03 };
const SCURRY = { stride: WALK.travel, duty: 0.66, drop: 0.0095, lift: 0.0050, ears: 0.18, neck: 0.06, head: -0.09, aside: 0.0045, toe: 0.32, elbow: 0.45, nod: 0.025 };
function prowl(u, g) {
  const S = g.stride, DUTY = g.duty, tau = Math.PI * 2;
  const sway = Math.sin(tau * u);          // the weight shifts gently off the side that is about to lift
  const turns = { hips: [0.01, 0.030 * sway, 0], ...face(clock) };
  SPINE.forEach(name => { turns[name] = [0, -0.012 * sway, 0]; });
  turns.neck1 = [g.neck, -0.012 * sway, 0];
  turns.neck2 = [g.neck * 0.8, 0, 0];
  turns.head = [g.head + g.nod * Math.sin(tau * 2 * u), -0.02 * sway, 0];          // (low, nose forward)
  Object.assign(turns, both('ear', [-g.ears, 0, 0]));
  const pose = solve(turns, new THREE.Vector3(0.0010 * sway, -g.drop + 0.0005 * Math.cos(tau * 4 * u), 0));
  for (const side of ['L', 'R']) {
    // a hind foot, then the front one of the same side, then the other side
    for (const [names, offset, hind] of [[HIND, side === 'L' ? 0 : 0.5, true], [FRONT, side === 'L' ? 0.75 : 0.25, false]]) {
      const v = (u + offset) % 1, w = (v - DUTY) / (1 - DUTY), end = index[names[2] + '.' + side], sx = Math.sign(HEAD[end].x);
      const slope = -S * (1 - DUTY);          // (it leaves and lands at the ground's own speed)
      const z = v < DUTY ? S * DUTY / 2 - S * v : keys(w, [[0, -S * DUTY / 2], [1, S * DUTY / 2]], false, slope, slope);
      const up = v < DUTY ? 0 : 0.5 - 0.5 * Math.cos(tau * w);
      const target = HEAD[end].clone().add(new THREE.Vector3(sx * ((hind ? 0.6 : 1) * g.aside + 0.002 * up), g.lift * up, (hind ? 0.008 : 0.003) * (g.drop / SNEAK.drop) + z));
      reach(pose, side, names, target, turnY(sx * g.toe * (hind ? 1.15 : 1)), hind ? 0.25 : g.elbow);
    }
  }
  // the tail behind, low, a slow wave running down it
  const root = pose.p[index[TAIL[0]]];
  let far = 0, back = root.z;
  layTail(pose, TAIL.map((name, n) => {
    const piece = n ? HEAD[index[name]].distanceTo(HEAD[index[TAIL[n - 1]]]) : 0;
    far += piece;
    back -= piece * 0.97;
    return new THREE.Vector3(root.x + 0.006 * Math.sin(tau * u - far * 55) * ease(far / 0.05), root.y + (0.0030 - root.y) * ease(far / (g === SNEAK ? 0.035 : 0.065)), back);
  }), 1);
  return pose;
}
export const walking = u => prowl(((u % 1) + 1) % 1, SCURRY);
export const creeping = u => prowl(((u % 1) + 1) % 1, SNEAK);

// walk 3: the first walk, higher on its legs (her: wanted it back as its own). The leg movement is the old game mouse's, the vertebrae carried between its rear and front parts
const oldHead = name => new THREE.Vector3(...DATA.walk.heads[name]);
export function strutting(phase) {
  const frames = DATA.walk.frames.hips.length;
  const f = (((phase % 1) + 1) % 1) * frames, a = Math.floor(f) % frames, b = (a + 1) % frames, k = f - Math.floor(f);
  const read = name => {
    const A = DATA.walk.frames[name][a], B = DATA.walk.frames[name][b];
    return { p: new THREE.Vector3(A[0], A[1], A[2]).lerp(new THREE.Vector3(B[0], B[1], B[2]), k),
             q: new THREE.Quaternion(A[3], A[4], A[5], A[6]).slerp(new THREE.Quaternion(B[3], B[4], B[5], B[6]), k) };
  };
  const rear = read('hips'), front = read('spine');
  const carried = (m, name, i) => HEAD[i].clone().sub(oldHead(name)).applyQuaternion(m.q).add(m.p);
  const out = { p: [], q: [] };
  DATA.bones.forEach((name, i) => {
    if (TAIL.includes(name)) return;
    if (name in DATA.walk.frames && !SPINE.includes(name) && name !== 'hips') {
      const m = read(name);
      out.p[i] = m.p; out.q[i] = m.q;
      return;
    }
    const along = clamp((HEAD[i].z - HEAD[index.hips].z) / (HEAD[index.thorax3].z - HEAD[index.hips].z), 0, 1);
    if (name === 'head') { const m = read('head'); out.p[i] = carried(m, 'head', i); out.q[i] = m.q; return; }
    out.p[i] = carried(rear, 'hips', i).lerp(carried(front, 'spine', i), along);
    out.q[i] = rear.q.clone().slerp(front.q, along);
  });
  const sway_ = new THREE.Euler(), turns = face(clock);
  const hang = (name, turn) => {          // rides on its parent
    const i = index[name], parent = DATA.parents[i];
    out.p[i] = HEAD[i].clone().sub(HEAD[parent]).applyQuaternion(out.q[parent]).add(out.p[parent]);
    out.q[i] = out.q[parent].clone().multiply(new THREE.Quaternion().setFromEuler(sway_.set(...turn, 'YXZ')));
  };
  TAIL.forEach((name, n) => hang(name, [0, 0.04 * PER * Math.sin(2 * Math.PI * (phase - 0.06 * PER * n)), 0]));
  for (const name of ['nose', 'jaw', 'whisk.L', 'whisk.R', 'eye.L', 'eye.R']) hang(name, turns[name] || [0, 0, 0]);
  return out;
}

export function mix(A, B, t) {
  if (t <= 0) return A;
  if (t >= 1) return B;
  const closed = (pose, side) => (pose.fist ? pose.fist[side] : 0);
  return { p: A.p.map((p, i) => p.clone().lerp(B.p[i], t)), q: A.q.map((q, i) => q.clone().slerp(B.q[i], t)), fist: { L: closed(A, 'L') * (1 - t) + closed(B, 'L') * t, R: closed(A, 'R') * (1 - t) + closed(B, 'R') * t } };
}

// the outer half of the front digits follows the inner half, bent further by how much the hand is closed (pose.fist, radians). Last thing before a pose is shown
export function fists(pose) {
  for (const side of ['L', 'R']) {
    const f = index['fingers.' + side], t = index['tips.' + side];
    pose.p[t] = HEAD[t].clone().sub(HEAD[f]).applyQuaternion(pose.q[f]).add(pose.p[f]);
    const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.q[f]).normalize();
    pose.q[t] = new THREE.Quaternion().setFromAxisAngle(axis, pose.fist ? pose.fist[side] : 0).multiply(pose.q[f]);
  }
  return pose;
}

// asleep: the paws go under where the body's weight is, so the fur drapes over them; the tail wraps round the ball along the floor
export function tuck(pose, a) {
  for (const side of ['L', 'R']) {
    for (const [names, over] of [[['upperarm', 'forearm', 'paw', 'fingers'], 'thorax2'], [['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'], 'lumbar1']]) {
      const end = index[names[2] + '.' + side], goal = pose.p[index[names[0] + '.' + side]].clone().lerp(pose.p[index[over]], 1.0);
      goal.y = 0.0012;          // (as deep under as the floor allows)
      // (turned from its shoulder or hip towards the body's middle: from the goal itself, which IS the middle, the direction flipped with every breath: jittering feet)
      const from_ = pose.p[index[names[0] + '.' + side]];
      const yaw = Math.atan2(pose.p[index[over]].x - from_.x, pose.p[index[over]].z - from_.z);
      const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      reach(pose, side, names, pose.p[end].clone().lerp(goal, a), pose.q[end].clone().slerp(flat, a));
    }
  }
  const middle = new THREE.Vector3(), along = ['hips', ...SPINE];
  for (const name of along) middle.add(pose.p[index[name]]);
  middle.divideScalar(along.length);
  const angle = p => Math.atan2(p.x - middle.x, p.z - middle.z), wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
  const root = pose.p[index[TAIL[0]]], first = angle(root), way = Math.sign(wrap(first - angle(pose.p[index.lumbar2]))) || 1;
  const from = Math.hypot(root.x - middle.x, root.z - middle.z);
  let far = 0;
  const path = TAIL.map((name, n) => {
    if (n) far += HEAD[index[name]].distanceTo(HEAD[index[TAIL[n - 1]]]);
    const r = from + (0.039 - from) * ease(far / 0.05), turn = first + way * far / 0.037;
    return new THREE.Vector3(middle.x + r * Math.sin(turn), root.y + (0.0032 - root.y) * ease(far / 0.045), middle.z + r * Math.cos(turn));
  });
  layTail(pose, path, a);
  for (const side of ['L', 'R']) {          // eyes shut: sunk into the fur
    const i = index['eye.' + side], inward = new THREE.Vector3(-Math.sign(HEAD[i].x) * 0.0028 * ease(a * 2 - 1), 0, 0).applyQuaternion(pose.q[index.head]);
    pose.p[i] = pose.p[i].clone().add(inward);
  }
}

// something lying flat, laid over a roof's ridge instead: moved so its middle is on the ridge, and each side let down along its slope
export function onRidge(pose, slope, a) {
  const middle = new THREE.Vector3();
  for (const name of ['hips', ...SPINE]) middle.add(pose.p[index[name]]);
  middle.divideScalar(SPINE.length + 1);
  const soft = 0.006, fall = Math.tan(slope), axis = new THREE.Vector3(0, 0, 1), turn = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const x = pose.p[i].x - middle.x * a, far = Math.hypot(x, soft);
    pose.p[i] = new THREE.Vector3(x, pose.p[i].y - fall * (far - soft) * a, pose.p[i].z);
    pose.q[i] = turn.setFromAxisAngle(axis, -Math.atan(fall * (x / far)) * a).clone().multiply(pose.q[i]);
  }
  return pose;
}

export function layTail(pose, path, a) {
  const rest = new THREE.Vector3(), to = new THREE.Vector3(), q = new THREE.Quaternion();
  TAIL.forEach((name, n) => {
    const i = index[name], j = Math.min(n, TAIL.length - 2);
    rest.copy(HEAD[index[TAIL[j + 1]]]).sub(HEAD[index[TAIL[j]]]).normalize();
    to.copy(path[j + 1]).sub(path[j]).normalize();
    q.setFromUnitVectors(rest, to);
    pose.p[i].lerp(path[n], a);
    pose.q[i].slerp(q, a);
  });
}

// ---------- up on its hind legs, and sitting to eat ----------
export const HIND = ['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'], FRONT = ['upperarm', 'forearm', 'paw', 'fingers'];
export const turnY = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
const turnX = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);

// hind feet stay where they stand, turned out; the tail lies back on the floor as the third leg
function sitOn(pose, a, out) {
  for (const side of ['L', 'R']) {
    const ankle = HEAD[index['hindfoot.' + side]];
    reach(pose, side, HIND, ankle.clone(), turnY(Math.sign(ankle.x) * out * a));
  }
  const root = pose.p[index[TAIL[0]]];
  let far = 0, z = root.z;
  const path = TAIL.map((name, n) => {
    const piece = n ? HEAD[index[name]].distanceTo(HEAD[index[TAIL[n - 1]]]) : 0;
    far += piece;
    const y = root.y + (0.0032 - root.y) * ease(far / 0.045);
    z -= piece * 0.85;
    return new THREE.Vector3(root.x + 0.00004 * n * n, y, z);
  });
  layTail(pose, path, a);
}

// the front paws brought to a spot each (x as on the mouse's own side), curled. roll: palms turned in to face each other
function hold(pose, a, goal, pitch, curl, roll = 0, inward = 0.35) {
  for (const side of ['L', 'R']) {
    const paw = index['paw.' + side], sx = Math.sign(HEAD[paw].x);
    const flat = turnY(-sx * inward).multiply(turnX(pitch)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -sx * roll));
    reach(pose, side, FRONT, pose.p[paw].clone().lerp(goal(sx, side), a), pose.q[paw].clone().slerp(flat, a));
    curlToes(pose, side, FRONT, a * curl);
  }
}

// sitting up, the weight has to be over the hind feet or it tips over (her): it goes back first, then the front lifts
const back = a => ease(a * 1.7);

export const REST = { x: 0.005, y: -0.004, z: 0.0151, pitch: -0.539, curl: 0.1, roll: 1.549, inward: -0.16, zip: 0.0009, fist: 0.3 };          // (hands pressed together, fingers up: her favourite of the two)
export function rearing(t, a) {
  const turns = { hips: [-1.42 * a, 0, 0], ...face(t) };
  SPINE.forEach((name, i) => { turns[name] = [(i < 5 ? 0.030 : 0.07) * a, 0, 0]; });          // (the back arches a little)
  turns.head = [(1.02 + 0.06 * Math.sin(t * 1.9)) * a, 0.16 * Math.sin(t * 0.8) * a, 0];
  const pose = solve(turns, new THREE.Vector3(0, -0.012 * a, 0.000 * back(a)));
  sitOn(pose, a, 0.7);
  // its hands folded at its chest, palms in, fingers interlaced (they ran through each other: her)
  const chest = pose.p[index['upperarm.L']].clone().add(pose.p[index['upperarm.R']]).multiplyScalar(0.5);
  hold(pose, a, sx => chest.clone().add(new THREE.Vector3(sx * REST.x, REST.y + sx * REST.zip, REST.z)), REST.pitch, REST.curl, REST.roll, REST.inward);
  pose.fist = { L: REST.fist * a, R: REST.fist * a };
  return pose;
}

// how the paws hold the seed (x aside, y, z from it; fitted so the paw skin lies on it without going in)
export const SEED = { x: 0.005, y: -0.0045, z: -0.0076, pitch: 0.18, curl: 0.516, roll: 1.843, inward: -0.403, zip: 0.0007, half: [0.0033, 0.0029, 0.0068], tilt: 1.45, fist: 0.84 };
export const BITE = 3.2;          // seconds a mouthful: down to the seed and gnawing, then up and chewing
export function eating(t, a) {
  const u = ((t / BITE) % 1 + 1) % 1, tau = 2 * Math.PI;
  const bite = ease((u - 0.04) / 0.16) - ease((u - 0.50) / 0.18);          // 1: its mouth at the seed
  const chew = Math.max(0, Math.sin(tau * 6 * u)) * (1 - bite), gnaw = Math.max(0, Math.sin(tau * 16 * u)) * bite;
  const turns = { hips: [-1.24 * a, 0, 0], ...face(t) };
  SPINE.forEach(name => { turns[name] = [(name.startsWith('neck') || name === 'head' ? 0.10 : 0.085) * a, 0, 0]; });          // (hunched into a potato)
  Object.assign(turns, both('ear', [-0.2 * a, 0, 0]));
  const root = new THREE.Vector3(0, -0.013 * a, -0.005 * back(a)), head = index.head;
  // the seed stays where its hands have it: placed from where the head is when it bites. The head goes to the seed, not the seed to the head (her)
  turns.head = [0.74 * a, 0, 0];
  const biting = solve(turns, root);
  const food = new THREE.Vector3(0, -0.0105, 0.0285).applyQuaternion(biting.q[head]).add(biting.p[head]), held = biting.q[head].clone();
  turns.head = [(0.74 - 0.30 * (1 - bite) + 0.016 * gnaw) * a, 0.05 * Math.sin(tau * u) * (1 - bite) * a, 0];
  turns.jaw = [(0.11 * chew + 0.09 * gnaw) * a, 0, 0];
  const pose = solve(turns, root);
  sitOn(pose, a, 0.45);
  // wrapped round the seed from both sides, palms in, digits curled over its front (her)
  hold(pose, a, sx => food.clone().add(new THREE.Vector3(sx * SEED.x, SEED.y + sx * SEED.zip, SEED.z).applyQuaternion(held)), SEED.pitch, SEED.curl, SEED.roll, SEED.inward);
  const work = 0.10 * Math.max(0, Math.sin(tau * 3 * u)) * a;          // (the fingers knead it)
  pose.fist = { L: SEED.fist * a - work, R: SEED.fist * a - 0.10 * a + work };
  pose.food = { p: food.clone(), q: held.multiply(turnX(-SEED.tilt)) };          // (upright, its top to the teeth)
  return pose;
}

// ---------- drinking: sat up, its mouth on the end of the bottle's spout, both fists round the metal tube (her). The scene puts the spout where the mouth is ----------
// the tube runs from its end up and away from the mouse along DRINK.along
export const DRINK = { along: [0, 0.64, 0.77], tube: 0.0022, x: 0.0049, y: -0.0007, z: 0.0002, up: 0.0076, pitch: -0.618, curl: 0.651, roll: 1.568, inward: -0.6, zip: 0.0006, fist: 0.62 };
export const SIP = 3;          // seconds, the drinking's loop
export function drinking(t, a) {
  const turns = { hips: [-1.22 * a, 0, 0], ...face(t) };
  SPINE.forEach(name => { turns[name] = [(name.startsWith('neck') || name === 'head' ? 0.02 : 0.055) * a, 0, 0]; });
  Object.assign(turns, both('ear', [-0.12 * a, 0, 0]));
  const root = new THREE.Vector3(0, -0.012 * a, -0.004 * back(a)), head = index.head;
  turns.head = [0.30 * a, 0, 0];
  const still = solve(turns, root);          // the spout does not move: its place is from the head held still
  const tip = new THREE.Vector3(0, -0.0075, 0.0300).applyQuaternion(still.q[head]).add(still.p[head]);
  const along = new THREE.Vector3(...DRINK.along).normalize();
  // licking: small quick bobs onto the tip, now and then a pause
  const lick = Math.max(0, Math.sin(t * 8 * Math.PI)) * ease((Math.sin((t * 2 * Math.PI) / SIP) + 0.7) * 2);          // (four a second, a pause now and then)
  turns.head = [(0.30 + 0.014 * lick) * a, 0, 0];
  turns.jaw = [0.09 * lick * a, 0, 0];
  const pose = solve(turns, root);
  sitOn(pose, a, 0.55);
  const grabbed = tip.clone().addScaledVector(along, DRINK.up);
  hold(pose, a, sx => grabbed.clone().add(new THREE.Vector3(sx * DRINK.x, DRINK.y + sx * DRINK.zip, DRINK.z)), DRINK.pitch, DRINK.curl, DRINK.roll, DRINK.inward);
  pose.fist = { L: DRINK.fist * a, R: DRINK.fist * a };
  pose.spout = { tip, along };
  return pose;
}
// where the spout's end has to be for a mouse standing at the origin
export const drinkingMouth = () => drinking(0, 1).spout.tip.toArray();

// ---------- the jump: crouch, push off, stretched flight, front paws first, hind paws follow ----------
// a leg bent so its end is at `target` (two bones; the knee stays on the side it has at rest); what is below hangs level, pitched `tip`
export function reach(pose, side, names, target, tip, out = 0) {
  const [upper, lower, end, ...rest] = names.map(n => index[n + '.' + side]);
  const hip = HEAD[upper].clone().sub(HEAD[DATA.parents[upper]]).applyQuaternion(pose.q[DATA.parents[upper]]).add(pose.p[DATA.parents[upper]]);
  const l1 = HEAD[lower].distanceTo(HEAD[upper]), l2 = HEAD[end].distanceTo(HEAD[lower]);
  const line = target.clone().sub(hip), d = clamp(line.length(), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4), u = line.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const frame = pose.q[DATA.parents[upper]];          // (the body they hang from: its turn stays in the leg)
  const was = HEAD[lower].clone().sub(HEAD[upper]).applyQuaternion(frame), pole = was.addScaledVector(u, -was.dot(u)).normalize();
  if (out) { const aside = new THREE.Vector3(Math.sign(HEAD[upper].x), 0, 0); pole.addScaledVector(aside.addScaledVector(u, -aside.dot(u)), out).normalize(); }          // (out > 0: knee or elbow to the side)
  const knee = hip.clone().addScaledVector(u, along).addScaledVector(pole, high), foot = hip.clone().addScaledVector(u, d);
  pose.p[upper] = hip;
  const swung = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.applyQuaternion(frame).normalize(), to.normalize()).multiply(frame);
  pose.q[upper] = swung(HEAD[lower].clone().sub(HEAD[upper]), knee.clone().sub(hip));
  pose.p[lower] = knee;
  pose.q[lower] = swung(HEAD[end].clone().sub(HEAD[lower]), foot.clone().sub(knee));
  const level = typeof tip === 'number' ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tip) : tip;
  for (const i of [end, ...rest]) {
    pose.p[i] = HEAD[i].clone().sub(HEAD[end]).applyQuaternion(level).add(foot);
    pose.q[i] = level;
  }
}

export const JUMP = { far: 0.10, high: 0.040, time: 1.5 };
export function keys(t, list, loop, m0 = 0, m1 = 0) {
  const pts = loop ? list.filter(p => p[0] < 1) : list, n = pts.length;
  const at_ = i => loop ? [pts[((i % n) + n) % n][0] + Math.floor(i / n), pts[((i % n) + n) % n][1]] : pts[clamp(i, 0, n - 1)];
  const slope = i => {
    if (!loop && i <= 0) return m0;
    if (!loop && i >= n - 1) return m1;
    return (at_(i + 1)[1] - at_(i - 1)[1]) / (at_(i + 1)[0] - at_(i - 1)[0]);
  };
  if (!loop && t <= pts[0][0]) return pts[0][1];
  if (!loop && t >= pts[n - 1][0]) return pts[n - 1][1];
  if (loop) t = ((t - pts[0][0]) % 1 + 1) % 1 + pts[0][0];
  let i = 0;
  while (at_(i + 1)[0] < t) i++;
  const [t0, v0] = at_(i), [t1, v1] = at_(i + 1), h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * slope(i) + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * slope(i + 1);
}
// a foot's way through the air: [time, y, z] points, leaving and arriving at the speed it has on the ground
function swingPath(t, points, ground) {
  return new THREE.Vector3(0, keys(t, points.map(p => [p[0], p[1]])), keys(t, points.map(p => [p[0], p[2]]), false, ground, ground));
}

const jumpForward = t => keys(t, [[0, 0], [0.38, -0.004], [0.52, 0.018], [0.88, JUMP.far - 0.012], [1.05, JUMP.far - 0.004], [1.4, JUMP.far]]);
// the same leap taken on the run: from push to landing, with the way forward left to the running itself
export const LEAP = 0.7;          // seconds
export function leaping(pose, u) {
  const t = 0.40 + 0.75 * u, air = jumping(t), forward = jumpForward(t);
  air.p = air.p.map(p => p.clone().setZ(p.z - forward));
  return mix(pose, air, ease(Math.min(u / 0.2, 1)) * ease(Math.min((1 - u) / 0.2, 1)));
}
export function jumping(t) {
  const D = JUMP.far, air = clamp((t - 0.52) / 0.36, 0, 1);
  const forward = jumpForward(t);
  const up = keys(t, [[0, 0], [0.38, -0.012], [0.52, 0.010], [0.88, 0.006], [1.0, -0.008], [1.4, 0]]) + JUMP.high * 4 * air * (1 - air);
  const pitch = keys(t, [[0, 0], [0.38, -0.08], [0.52, -0.45], [0.70, -0.12], [0.86, 0.35], [1.05, 0.12], [1.4, 0]]);          // (negative: nose up)
  const arch = keys(t, [[0, 0], [0.38, 0.07], [0.55, -0.05], [0.75, -0.03], [1.0, 0.05], [1.4, 0]]);          // (positive: back humped)
  const turns = { hips: [pitch - arch * 3, 0, 0], ...face(0) };
  SPINE.forEach(name => { turns[name] = [arch * 0.75, 0, 0]; });
  turns.head = [-pitch * 0.6, 0, 0];
  TAIL.forEach((name, i) => { turns[name] = [keys(t, [[0, 0], [0.52, -0.07], [0.75, 0.09], [1.0, 0.03], [1.4, 0]]) * PER * (i ? 1 : 2), 0, 0]; });
  Object.assign(turns, both('ear', [keys(t, [[0, 0], [0.55, -0.35], [1.0, -0.1], [1.4, 0]]), 0, 0]));
  const root = new THREE.Vector3(0, up, forward);
  const pose = solve(turns, root);
  const body = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch);
  for (const side of ['L', 'R']) {
    // hind paws: planted until the push is done, trail through the air, swing under and land
    const ankle = HEAD[index['hindfoot.' + side]], hip = pose.p[index['thigh.' + side]];
    const trail = hip.clone().add(new THREE.Vector3(ankle.x - hip.x, -0.020, -0.034).applyQuaternion(body));
    const landed = ankle.clone().add(new THREE.Vector3(0, 0, D));
    const hind = t < 0.52 ? ankle.clone() : t < 0.75 ? ankle.clone().lerp(trail, ease((t - 0.52) / 0.14)) : trail.lerp(landed, ease((t - 0.75) / 0.30));
    reach(pose, side, ['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'], hind, keys(t, [[0, 0], [0.42, 0], [0.52, 0.2], [0.70, 0.38], [0.9, -0.14], [1.05, 0]]));
    // front paws: lift at the push, reach forward, land first
    const wrist = HEAD[index['paw.' + side]], shoulder = pose.p[index['upperarm.' + side]];
    const out = shoulder.clone().add(new THREE.Vector3(wrist.x - shoulder.x, -0.014, 0.024).applyQuaternion(body));
    const down = wrist.clone().add(new THREE.Vector3(0, 0, D));
    const front = t < 0.40 ? wrist.clone() : t < 0.66 ? wrist.clone().lerp(out, ease((t - 0.40) / 0.16)) : out.lerp(down, ease((t - 0.66) / 0.22));
    reach(pose, side, ['upperarm', 'forearm', 'paw', 'fingers'], front, keys(t, [[0, 0], [0.45, 0], [0.6, 0.25], [0.75, -0.22], [0.88, 0]]));
  }
  return pose;
}

// ---------- the gallop: a spring (her: "all 4 feet push off at the same time -> flying phase -> front feet land first -> whole body contracts (back feet land basically
// behind front feet), then the whole spring uncoils again", and "the whole landing phase is way shorter... one powerful thrust from the back feet and the whole thing is flying again").
// u 0..1: the thrust ends and it flies from .06; front paws down at .70 and off at .90; hind paws in behind them at .82, and their thrust carries over into the next cycle ----------
export const GALLOP = { stride: 0.17, time: 0.46 };
// how far the body is ahead of (+) or behind its average place: held back as it lands and gathers, flung forward by the hind feet
export const surge = u => keys(u, [[0.06, 0.013], [0.38, 0.019], [0.70, 0.007], [0.82, -0.005], [0.92, -0.012]], true);
const FRONT_DOWN = 0.70, FRONT_OFF = 0.90, HIND_DOWN = 0.82, HIND_OFF = 1.06;
// the slower gallop is the first one that was made: longer on the ground, front and hind legs leaving together (her: preferred that one for slow)
export const LOPE = { stride: 0.17, time: 0.48 };
const FAST = {
  surge,
  down: [FRONT_DOWN, HIND_DOWN], off: [FRONT_OFF, HIND_OFF],
  up: [[0, -0.006], [0.07, 0.001], [0.37, 0.031], [FRONT_DOWN, 0.003], [0.80, -0.004], [0.92, -0.009]],
  pitch: [[0, -0.09], [0.12, -0.17], [0.32, -0.08], [0.52, 0.08], [FRONT_DOWN, 0.21], [0.82, 0.12], [0.93, 0.01]],
  arch: [[0, 0.045], [0.07, -0.008], [0.20, -0.046], [0.34, -0.046], [0.55, -0.012], [0.70, 0.022], [0.83, 0.105], [0.91, 0.125], [0.97, 0.095]],
  swing: [[0.24, 0.64], [0.22, 0.48, 0.76]], tips: [[0.25, 0.64], [0.22, 0.66]],
};
const SLOW = {
  surge: u => keys(u, [[0, 0], [0.16, -0.0072], [0.39, 0.0157], [0.62, 0.0346], [0.80, 0.0190]], true),
  down: [0.62, 0.80], off: [1.16, 1.16],
  up: [[0, -0.008], [0.10, -0.007], [0.16, -0.001], [0.38, 0.027], [0.62, 0.003], [0.74, -0.003], [0.90, -0.009]],
  pitch: [[0, 0.03], [0.13, -0.10], [0.30, -0.16], [0.48, 0.05], [0.62, 0.21], [0.78, 0.12], [0.90, 0.04]],
  arch: [[0, 0.080], [0.16, -0.005], [0.26, -0.038], [0.34, -0.046], [0.52, -0.012], [0.66, 0.030], [0.83, 0.125], [0.93, 0.115]],
  // (swing points were given as time after leaving the ground; here as shares of the time in the air: front .46 of a cycle, hind .64)
  swing: [[0.10 / 0.46, 0.28 / 0.46], [0.14 / 0.64, 0.32 / 0.64, 0.50 / 0.64]], tips: [[0.12 / 0.46, 0.30 / 0.46], [0.16 / 0.64, 0.46 / 0.64]],
};
export const galloping = u => bound(u, FAST);
export const loping = u => bound(u, SLOW);
function bound(u, G) {
  const S = GALLOP.stride, tau = 2 * Math.PI;
  const up = keys(u, G.up, true);
  const pitch = keys(u, G.pitch, true);          // (negative: nose up)
  const arch = keys(u, G.arch, true);          // (positive: humped, coiled)
  const turns = { hips: [pitch - arch * 3, 0, 0], ...face(clock) };
  SPINE.forEach(name => { turns[name] = [arch * 0.75, 0, 0]; });
  turns.head = [-pitch * 0.7 - arch * 0.5, 0, 0];
  TAIL.forEach((name, i) => { turns[name] = [(i ? 0.035 : 0.07) * PER * Math.sin(tau * (u - 0.10 - 0.05 * PER * i)), 0, 0]; });
  Object.assign(turns, both('ear', [-0.32, 0, 0]));
  const pose = solve(turns, new THREE.Vector3(0, up, G.surge(u)));
  const body = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch);
  for (const side of ['L', 'R']) {
    const lead = side === 'L' ? 0 : 0.015;          // (a pair, hardly apart)
    for (const front of [false, true]) {
      const names = front ? ['upperarm', 'forearm', 'paw', 'fingers'] : ['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'];
      const rest = HEAD[index[names[2] + '.' + side]], joint = pose.p[index[names[0] + '.' + side]];
      const end_ = front ? 0 : 1, down = G.down[end_], planted = G.off[end_] - down;          // a short touch: the hind pair is on the ground longest, for the thrust
      const land = (front ? 0.026 : 0.040) + G.surge(down);          // where it comes down (ahead of its standing place on the body at that moment; hind: in behind the front paws)
      const w = (u - lead - down + 2) % 1;          // time since this paw came down
      let goal;
      if (w < planted) goal = rest.clone().add(new THREE.Vector3(0, 0, land - S * w));          // it stays put on the ground (this frame travels at the average speed)
      else {
        const near = (x, y, z) => new THREE.Vector3(rest.x - joint.x, y, z).applyQuaternion(body).add(joint).sub(rest);          // a place by its shoulder / hip, from its standing place
        const off = land - S * planted;
        const when = f => planted + f * (1 - planted);          // (that far through its time in the air)
        const points = front
          ? [[planted, 0, off], [when(G.swing[0][0]), ...(p => [p.y, p.z])(near(0, -0.018, -0.002))], [when(G.swing[0][1]), ...(p => [p.y, p.z])(near(0, -0.014, 0.027))], [1, 0, land]]
          : [[planted, 0, off], [when(G.swing[1][0]), ...(p => [p.y, p.z])(near(0, -0.016, -0.040))], [when(G.swing[1][1]), ...(p => [p.y, p.z])(near(0, -0.020, -0.026))], [when(G.swing[1][2]), ...(p => [p.y, p.z])(near(0, -0.024, 0.016))], [1, 0, land]];
        goal = swingPath(w, points, -S).add(rest);
      }
      const tips = [[planted, 0], [planted + G.tips[end_][0] * (1 - planted), front ? 0.30 : 0.36], [planted + G.tips[end_][1] * (1 - planted), front ? -0.16 : -0.05], [1, 0]];
      reach(pose, side, names, goal, w < planted ? 0 : keys(w, tips));
    }
  }
  return pose;
}

// ---------- draped over a branch, resting (her): belly on the wood, legs hanging down both sides, chin down, tail over the edge. R: how thick the wood is.
// In the same frame as grip(): the top of the wood is CROUCH above the mouse's origin. doze 0..1: eyes closing
// slope: on a roof's ridge instead (the two sides falling away at that angle): the paws and tail lie on the slates
export function draped(t, R, doze = 1, slope = null) {
  const breath = Math.sin(t * 2.0);
  const turns = { hips: [0.02, 0, 0.03], ...face(t * 0.35) };
  SPINE.forEach((name, i) => { turns[name] = [i < 5 ? 0.012 * breath * (i > 1 ? -1 : 1) : 0, 0, 0]; });
  turns.neck1 = [0.20, 0, 0];
  turns.neck2 = [0.16, 0.05, 0];
  turns.head = [-0.20, 0.10, 0.14];          // (a cheek on the bark)
  Object.assign(turns, both('ear', [-0.28, 0, 0]));
  const top = CROUCH, middle = top - R;
  const pose = solve(turns, new THREE.Vector3(0, top - 0.0185 + 0.0004 * breath, 0));
  for (const side of ['L', 'R']) {
    for (const [names, hind] of [[HIND, true], [FRONT, false]]) {
      const end = index[names[2] + '.' + side], sx = Math.sign(HEAD[end].x), out = R + 0.0045;
      // down round the side of the wood, but no further than a leg reaches
      const joint = pose.p[index[names[0] + '.' + side]];
      const down = Math.min(top - joint.y + (hind ? 0.030 : 0.024), 0.030), round = Math.acos(clamp(1 - down / out, -0.5, 1));
      const swing = 0.0012 * Math.sin(t * 2.0 + (hind ? 0 : 1.7) + sx);          // (a dangling paw is never quite still)
      const target = new THREE.Vector3(sx * Math.max(out * Math.sin(round), 0.012), middle + out * Math.cos(round) + swing, HEAD[end].z + (hind ? -0.002 : 0.008));
      const hang = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -sx * Math.min(round, 1.3)).multiply(turnY(sx * 0.25)).multiply(turnX(hind ? 0.55 : 0.75));
      if (slope !== null) {          // sprawled: each paw out on its own side of the ridge, flat on the slope
        const x = 0.0175 + (hind ? 0.001 : 0);
        target.set(sx * x, top - x * Math.tan(slope) + 0.0034 + 0.35 * swing, HEAD[end].z + (hind ? -0.004 : 0.014));
        hang.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -sx * slope).multiply(turnY(sx * 0.35)).multiply(turnX(0.12));
      }
      reach(pose, side, names, target, hang, hind ? 0.5 : 0.9);
    }
  }
  pose.fist = { L: 0.35, R: 0.35 };
  // the tail slides off one side and hangs
  const root = pose.p[index[TAIL[0]]];
  let far = 0, z = root.z, round = 0;
  layTail(pose, TAIL.map((name, n) => {
    const piece = n ? HEAD[index[name]].distanceTo(HEAD[index[TAIL[n - 1]]]) : 0;
    far += piece;
    const k = ease(far / 0.04);
    z -= piece * (0.80 - 0.45 * k);
    round = Math.min(1.75, round + (piece * 0.9 / (R + 0.003)) * k);
    const drop = Math.max(0, far - 0.045);          // past the widest point it hangs straight
    const x = (R + 0.003) * Math.sin(round) + 0.003 * Math.sin(t * 2.0 - far * 40) * ease(drop / 0.03);
    if (slope !== null) {          // back along the ridge and curling off down one side
      const aside = 0.045 * ease((far - 0.025) / 0.09) + 0.002 * Math.sin(t * 2.0 - far * 40) * ease(far / 0.06);
      return new THREE.Vector3(root.x * (1 - k) + aside, root.y + (top + 0.0032 - aside * Math.tan(slope) - root.y) * k, root.z - far * (0.92 - 0.35 * ease(far / 0.1)));
    }
    return new THREE.Vector3(root.x * (1 - k) + x, root.y + (middle + (R + 0.003) * Math.cos(round) - root.y) * k - drop * 0.75, z);
  }), 1);
  for (const side of ['L', 'R']) {          // eyes shut: sunk into the fur
    const i = index['eye.' + side], inward = new THREE.Vector3(-Math.sign(HEAD[i].x) * 0.0028 * ease(doze * 2 - 1), 0, 0).applyQuaternion(pose.q[index.head]);
    pose.p[i] = pose.p[i].clone().add(inward);
  }
  return pose;
}

// ---------- sat, hunched into a ball (her photo), front paws together between the hind feet, the tail laid round beside it ----------
// how it sits: the hips tipped up, the back rounded over, the front paws drawn back between the hind feet (her photo)
export const SIT = { tip: 1.12, round: 0.355, drop: 0.0205, back: 0.002, hindOn: 0.025, hindOut: 0.0105, frontOn: -0.011, frontOut: 0.0068, lift: 0.22, nose: 0.55 };
export function sitting(t, a) {
  const breath = Math.sin(t * 2.4);
  const turns = { hips: [-SIT.tip * a, 0, 0], ...face(t) };
  SPINE.slice(0, 5).forEach((name, i) => { turns[name] = [(SIT.round + (0.012 + 0.006 * breath) * (i < 2 ? 1 : -0.4)) * a, 0, 0]; });
  // neck and head undo what the back did, so it looks ahead
  const level = (SIT.tip - 5 * SIT.round) / 3 - SIT.lift;
  turns.neck1 = [(level + 0.00) * a, 0.05 * a, 0];
  turns.neck2 = [(level + 0.00) * a, 0.08 * a, 0];
  turns.head = [(level + SIT.nose + 0.01 + 0.03 * Math.sin(t * 0.9)) * a, (0.14 + 0.10 * Math.sin(t * 0.5)) * a, 0.05 * a];          // (a little to one side)
  const pose = solve(turns, new THREE.Vector3(0, -SIT.drop * a, -SIT.back * a));
  for (const side of ['L', 'R']) {
    const ankle = HEAD[index['hindfoot.' + side]], sx = Math.sign(ankle.x);
    reach(pose, side, HIND, ankle.clone().add(new THREE.Vector3(sx * SIT.hindOut * a, 0, SIT.hindOn * a)), turnY(sx * 0.38 * a), 0.9 * a);          // folded under, feet forward, knees out
    const shoulder = pose.p[index['upperarm.' + side]], paw = index['paw.' + side];
    const down = new THREE.Vector3(Math.sign(HEAD[paw].x) * SIT.frontOut, HEAD[paw].y, shoulder.z + SIT.frontOn);
    reach(pose, side, FRONT, pose.p[paw].clone().lerp(down, a), turnY(Math.sign(HEAD[paw].x) * 0.12 * a), 0.25 * a);
  }
  // the tail back, round, and forward again on one side
  const root = pose.p[index[TAIL[0]]];
  let far = 0, x = root.x, z = root.z;
  layTail(pose, TAIL.map((name, n) => {
    const piece = n ? HEAD[index[name]].distanceTo(HEAD[index[TAIL[n - 1]]]) : 0;
    far += piece;
    const heading = Math.PI - Math.PI * 0.98 * ease(far / 0.125);          // (from +z: straight back first)
    x += Math.sin(heading) * piece;
    z += Math.cos(heading) * piece;
    return new THREE.Vector3(x, root.y + (0.0032 - root.y) * ease(far / 0.035) + 0.0015 * Math.max(0, Math.sin(t * 0.7 - far * 30)) * ease((far - 0.09) / 0.04), z);
  }), a);
  return pose;
}

// ---------- the trot: a diagonal pair down, a short float, the other pair, a float (her: "2 legs -> short flying phase -> 2 legs") ----------
export const TROT = { stride: 0.062, time: 0.48 };
export const trotting = u => diagonals(u, PLAIN);
// the fast trot, a travelling gait (her: "keep the body more quiet.. like the gait you'd use to get somewhere without spending a lot of energy"): longer smooth strides, the paws barely off
// the ground, the body level and all but still, a short float
export const FLY = { stride: 0.086, time: 0.38 };
export const flying = u => diagonals(u, SOARING);
const PLAIN = { stride: TROT.stride, duty: 0.34, up: [0.0018, 0.0030], nod: 1, ears: 0.15, head: 0.02, tail: 0, lift: [0.011, 0.010], reach: 0, kick: 0, tip: 0.24 };
const SOARING = { stride: FLY.stride, duty: 0.31, up: [0.0006, 0.0011], nod: 0.10, ears: 0.20, head: 0.05, tail: 0.030, lift: [0.0090, 0.0078], reach: 0.0030, kick: 0.0035, tip: 0.24, still: 0.3 };
function diagonals(u, g) {
  const S = g.stride, DUTY = g.duty, tau = 2 * Math.PI;
  // half a stride: one pair on the ground (to .68 of it), then nothing touches
  const h = (2 * u) % 1, GROUND = 2 * DUTY;
  const up = g.up[0] + g.up[1] * Math.cos(tau * (h - (1 + GROUND) / 2));          // (one smooth wave: highest in the middle of the float)
  const nod = g.nod * Math.sin(tau * (2 * u - 0.15));
  const turns = { hips: [-0.04 - 0.045 * nod, 0, 0], ...face(clock) };
  SPINE.forEach(name => { turns[name] = [0.010 * nod, 0.012 * Math.sin(tau * u) * (g.still ?? 1), 0]; });
  turns.head = [g.head - 0.03 * nod, -0.05 * Math.sin(tau * u) * (g.still ?? 1), 0];
  TAIL.forEach((name, i) => { turns[name] = [(i ? 0.012 : 0.03) * PER * Math.sin(tau * (2 * u - 0.1 * PER * i)) + (i < 4 ? g.tail * PER : 0), 0.03 * PER * Math.sin(tau * (u - 0.07 * PER * i)), 0]; });
  Object.assign(turns, both('ear', [-g.ears, 0, 0]));
  const pose = solve(turns, new THREE.Vector3(0, up, 0));
  for (const side of ['L', 'R']) {
    for (const [names, offset, hind] of [[['upperarm', 'forearm', 'paw', 'fingers'], side === 'L' ? 0.5 : 0, false], [['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'], side === 'L' ? 0 : 0.5, true]]) {
      const v = (u + offset) % 1, w = (v - DUTY) / (1 - DUTY), rest = HEAD[index[names[2] + '.' + side]];
      const slope = -S * (1 - DUTY);          // (it leaves and lands at the ground's own speed)
      const through = g.reach ? [[0, -S * DUTY / 2], [0.22, -S * DUTY / 2 - (hind ? g.kick : g.kick * 0.25)], [0.76, S * DUTY / 2 + (hind ? g.reach * 0.3 : g.reach)], [1, S * DUTY / 2]] : [[0, -S * DUTY / 2], [1, S * DUTY / 2]];
      const z = v < DUTY ? S * DUTY / 2 - S * v : keys(w, through, false, slope, slope);
      const y = v < DUTY ? 0 : g.lift[hind ? 1 : 0] * (0.5 - 0.5 * Math.cos(tau * w));
      reach(pose, side, names, rest.clone().add(new THREE.Vector3(0, y, z)), v < DUTY ? 0 : g.tip * (0.5 - 0.5 * Math.cos(tau * w)));
    }
  }
  return pose;
}

// the whole mouse bent along an arc (curvature k, radians per metre), for steering on the move
export function lean(pose, k) {
  if (Math.abs(k) < 0.05) return pose;
  const middle = -0.02, up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
  return {
    p: pose.p.map(p => { const a = k * (p.z - middle); return new THREE.Vector3((1 - Math.cos(a)) / k + p.x * Math.cos(a), p.y, middle + Math.sin(a) / k - p.x * Math.sin(a)); }),
    q: pose.q.map((q, i) => turn.setFromAxisAngle(up, k * (pose.p[i].z - middle)).clone().multiply(q)),
  };
}

// a leg bent so that its foot is moved by `delta`, knee kept on its side; nothing changes when delta is nothing
export function step_(pose, side, names, delta) {
  const [upper, lower, end, ...rest] = names.map(n => index[n + '.' + side]);
  const H = pose.p[upper], K = pose.p[lower], A = pose.p[end];
  const l1 = H.distanceTo(K), l2 = K.distanceTo(A), A2 = A.clone().add(delta), H2 = H.clone().addScaledVector(delta, 0.15);
  const line = A2.clone().sub(H2), d = clamp(line.length(), Math.abs(l1 - l2) + 0.004, l1 + l2 - 1e-4), u = line.normalize();
  A2.copy(H2).addScaledVector(u, d);
  delta = A2.clone().sub(A);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const pole = K.clone().sub(H);
  pole.addScaledVector(u, -pole.dot(u)).normalize();
  const K2 = H2.clone().addScaledVector(u, along).addScaledVector(pole, high);
  const turn = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
  pose.q[upper] = turn(K.clone().sub(H), K2.clone().sub(H2)).multiply(pose.q[upper]);
  pose.q[lower] = turn(A.clone().sub(K), A2.clone().sub(K2)).multiply(pose.q[lower]);
  pose.p[upper] = H2;
  pose.p[lower] = K2;
  for (const i of [end, ...rest]) pose.p[i] = pose.p[i].clone().add(delta);
}

// the points of a foot that must not go into things: its joints and the toe tips
export function footPoints(pose, side, names) {
  const parts = names.slice(2).map(n => index[n + '.' + side]);
  const last = parts[parts.length - 1];
  const tip = new THREE.Vector3(0, -0.0008, 0.0055).applyQuaternion(pose.q[last]).add(pose.p[last]);
  return [...parts.map(i => pose.p[i]), tip];
}

// near the floor the digits lie along it (they were standing on their claws): the more the closer, never pointing down into it
export function flatten(pose, side, names, height) {
  const i = index[names[names.length - 1] + '.' + side], root = pose.p[i];
  const near = 1 - clamp((height(root) - 0.004) / 0.008, 0, 1);
  if (near <= 0) return;
  const dir = new THREE.Vector3(0, -0.0008, 0.0055).applyQuaternion(pose.q[i]);
  const down = Math.atan2(-dir.y, Math.hypot(dir.x, dir.z));
  if (down <= 0) return;
  const axis = dir.cross(new THREE.Vector3(0, 1, 0)).normalize();
  pose.q[i] = new THREE.Quaternion().setFromAxisAngle(axis, down * near).multiply(pose.q[i]);
}

// a foot in the air curls its toes under (all of a foot's toes together: they have one bone between them)
export function curlToes(pose, side, names, w) {
  if (w <= 0.01) return;
  const end = index[names[2] + '.' + side];
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.q[end]).normalize();
  const bend = (from, angle) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(axis, angle * w), root = pose.p[index[names[from] + '.' + side]].clone();
    for (const name of names.slice(from)) {
      const i = index[name + '.' + side];
      pose.p[i] = pose.p[i].clone().sub(root).applyQuaternion(turn).add(root);
      pose.q[i] = turn.clone().multiply(pose.q[i]);
    }
  };
  if (names.length === 5) bend(3, 0.35);
  bend(names.length - 1, 0.9);
}

// lifts the tail over what it crosses: laid joint after joint at its own lengths, no joint turning sharply, so it stays one smooth tail
const BEND = 0.4;          // the most one stretch of it turns from the one before (radians)
export function drape(pose, wanted) {
  const n = TAIL.length, lift = wanted.slice(), need = wanted.slice();
  for (let i = 1; i < n; i++) need.forEach((h, j) => { lift[i] = Math.max(lift[i], h - 0.0005 * (i - j) ** 2); });          // (rounded over a bump, not folded to a point)
  for (let i = 1; i < n; i++) lift[i] = Math.max(lift[i], lift[i - 1] - 0.0035);
  for (let i = n - 2; i >= 0; i--) lift[i] = Math.max(lift[i], lift[i + 1] - 0.0035);
  lift[0] = 0;
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n - 1; i++) lift[i] = Math.max(lift[i], (lift[i - 1] + lift[i + 1]) / 2);
  const old = TAIL.map(name => pose.p[index[name]].clone()), laid = [old[0]];
  // each stretch keeps its own heading; only its slope is chosen, to reach the wanted height
  let before = null;
  for (let i = 0; i < n - 1; i++) {
    const was = old[i + 1].clone().sub(old[i]), length = was.length(), level = Math.hypot(was.x, was.z) || 1e-6;
    const climb = old[i + 1].y + lift[i + 1] - laid[i].y;
    const gently = Math.sqrt(2 * BEND * Math.abs(climb) / length) + 0.05;          // (so it can level off in time, not shoot over)
    let slope = clamp(Math.asin(clamp(climb / length, -0.97, 0.97)), -gently, gently);
    slope = i ? clamp(slope, before - BEND, before + BEND) : clamp(slope, Math.atan2(was.y, level) - 2 * BEND, Math.atan2(was.y, level) + 2 * BEND);          // (leaving the rump it may lift further)
    laid.push(new THREE.Vector3(was.x / level * Math.cos(slope), Math.sin(slope), was.z / level * Math.cos(slope)).multiplyScalar(length).add(laid[i]));
    before = slope;
  }
  TAIL.forEach((name, i) => { pose.p[index[name]] = laid[i].clone(); });
  const turn = new THREE.Quaternion();
  TAIL.forEach((name, i) => {
    const j = Math.min(i, n - 2);
    const was = old[j + 1].clone().sub(old[j]).normalize(), is = pose.p[index[TAIL[j + 1]]].clone().sub(pose.p[index[TAIL[j]]]).normalize();
    pose.q[index[name]] = turn.setFromUnitVectors(was, is).clone().multiply(pose.q[index[name]]);
  });
}

// the mouse rests on what is under its feet: height and tilt gently, each foot up onto its own spot, the tail over what it crosses
export const footing = () => ({ y: 0, sz: 0, sx: 0, lift: {}, tilt: {}, arch: null, deep: 0 });
export const LEGS = [['L', ['upperarm', 'forearm', 'paw', 'fingers'], 'fingers', true], ['R', ['upperarm', 'forearm', 'paw', 'fingers'], 'fingers', true],
  ['L', ['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'], 'forefoot', false], ['R', ['thigh', 'shin', 'hindfoot', 'forefoot', 'toes'], 'forefoot', false]];
// who: { group (placed and tilted here), heading, ground(x, z), under (footing()), free (false while it is not standing on the ground) }
export function settle(pose, dt, who) {
  const { group: mouse, heading, under, free } = who;
  const s = Math.sin(heading), c = Math.cos(heading);
  const ground = p => who.ground(mouse.position.x + c * p.x + s * p.z, mouse.position.z - s * p.x + c * p.z);
  const spots = LEGS.map(([side, , middle]) => ground(pose.p[index[middle + '.' + side]]));
  // (an end rests between its two feet, but never higher than the lower one can reach down)
  const rest_ = (a, b) => Math.min(a, b) + Math.min(Math.abs(a - b) / 2, 0.008);
  const front = rest_(spots[0], spots[1]), hind = rest_(spots[2], spots[3]);
  // the tilt at which both ends rest on what is under them. The belly lifts it only where it would otherwise be in the wood
  // (it was raised bodily by whatever the chest came over, and the hind feet hung in the air: her)
  const zf = (pose.p[index['fingers.L']].z + pose.p[index['fingers.R']].z) / 2, zh = (pose.p[index['forefoot.L']].z + pose.p[index['forefoot.R']].z) / 2;
  const clear = Math.max(0.002, 0.019 + pose.p[index.thorax1].y - HEAD[index.thorax1].y);          // (how far the belly is off the mouse's own floor)
  const belly = [-0.052, -0.036, -0.024, -0.012, 0.0].map(z => [z, ground(new THREE.Vector3(0, 0, z)) - clear]);
  let best = { cost: Infinity };
  for (let n = -19; n <= 19; n++) {
    const sz = free ? n * 0.05 : 0;          // (steep enough for a fat log)
    const rise = sz / Math.hypot(1, sz);          // (it is turned, not sheared: a point z ahead is z * sin higher, not z * tan)
    // the ends rest on what is under them; what comes up between them the back goes over, as far as it can bend (beyond that the whole mouse rises)
    const mean = (hind - zh * rise + front - zf * rise) / 2;
    const into = Math.max(0, ...belly.map(([z, g]) => g - z * rise - mean));
    const at_ = mean + Math.max(0, into - 0.018);
    const cost = (at_ + zh * rise - hind) ** 2 + (at_ + zf * rise - front) ** 2 + 0.2 * into * into + 2e-6 * sz * sz;
    if (cost < best.cost) best = { cost, sz, base: at_ };
  }
  const k = Math.min(1, 9 * dt);
  under.y += (best.base - 0.0135 * best.sz - under.y) * k;
  under.sz += (best.sz - under.sz) * k;
  // sideways the legs take up the difference themselves, as a mouse does (the back stays level); only what is more than that rolls the body
  let across = 0;
  LEGS.forEach(([side, , middle], n) => { across += (Math.sign(pose.p[index[middle + '.' + side]].x) * spots[n]) / 2; });          // (how much higher the ground is on its +x side)
  const excess = Math.sign(across) * Math.max(0, Math.abs(across) - 0.010);
  under.sx += ((free ? clamp(excess / 0.036, -0.8, 0.8) : 0) - under.sx) * k;
  const base = under.y + 0.0135 * under.sz;
  const cos = 1 / Math.hypot(1, under.sz), sin = under.sz * cos;
  const lean_ = under.sx / Math.hypot(1, under.sx);
  const floor_ = p => base + p.z * sin - p.y * (1 - cos) + p.x * lean_;          // the tilted mouse's own floor there: where this point really is, less its height on a level mouse
  // the spine bends over what is in the way (her): lifted where the belly would be in it, tapering off either side; the paws are put back down where they were
  const over = under.arch || (under.arch = belly.map(() => 0));
  belly.forEach(([z, g], n) => {
    const want = free ? clamp(g + clear - floor_(new THREE.Vector3(0, 0, z)) - clear, 0, 0.034) : 0;
    over[n] += (want - over[n]) * Math.min(1, (want > over[n] ? 18 : 8) * dt);
  });
  const between = z => ease((z + 0.062) / 0.022) * ease((0.022 - z) / 0.022);          // (hips and shoulders stay down where their legs can reach)
  const hump = z => between(z) * Math.max(0, ...belly.map(([at_], n) => over[n] * Math.exp(-(((z - at_) / 0.027) ** 2))));
  if (Math.max(...over) > 0.0004) {
    const before = LEGS.map(([side, names]) => pose.p[index[names[2] + '.' + side]].clone());
    const tilt = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < N; i++) {
      if (TAIL.includes(DATA.bones[i])) continue;          // (the tail rests on things by itself, below)
      const z = pose.p[i].z, slope = (hump(z + 0.006) - hump(z - 0.006)) / 0.012;
      pose.p[i] = pose.p[i].clone().setY(pose.p[i].y + hump(z));
      pose.q[i] = tilt.setFromAxisAngle(X, -Math.atan(slope)).clone().multiply(pose.q[i]);
    }
    LEGS.forEach(([side, names], n) => {
      const end = index[names[2] + '.' + side], level = names.slice(2).map(name => pose.q[index[name + '.' + side]]);
      step_(pose, side, names, before[n].clone().sub(pose.p[end]));
      names.slice(2).forEach((name, k) => { pose.q[index[name + '.' + side]] = tilt.setFromAxisAngle(X, Math.atan((hump(before[n].z + 0.006) - hump(before[n].z - 0.006)) / 0.012)).clone().multiply(level[k]); });
    });
  }
  LEGS.forEach(([side, names], n) => {
    const key = names[0] + side, end = index[names[2] + '.' + side];
    const sole = index[names[names.length === 5 ? 3 : 2] + '.' + side];          // (a hind foot by its ball: its heel is up even when it stands)
    const up = free ? clamp((pose.p[sole].y - HEAD[sole].y - 0.0004) / 0.004, 0, 1) : 0;          // (how much it is in the air in this gait)
    // toes curl only to get over something; otherwise they lie flat where they come near the floor
    const clearing = free && [0, 0.012, 0.022].some(ahead => ground(pose.p[end].clone().add(new THREE.Vector3(0, 0, ahead))) > 0.003);
    if (clearing) curlToes(pose, side, names, up * 0.7);
    if (free) flatten(pose, side, names, p => p.y + floor_(p) - ground(p));
    // the foot lies along the shape that is under it, not at the body's own tilt (nose up on a log, its hind toes pointed at the sky)
    {
      const at_ = pose.p[index[names[names.length === 5 ? 3 : 2] + '.' + side]], e = 0.005;
      // (the gentler of the two sides: right at an edge one side drops away as a wall, and a foot laid along that pointed its toes at the sky)
      const here = free ? ground(new THREE.Vector3(at_.x, 0, at_.z)) : 0;
      const slope = (dx, dz) => {
        if (!free) return 0;
        const on = (ground(new THREE.Vector3(at_.x + dx, 0, at_.z + dz)) - here) / e, off = (here - ground(new THREE.Vector3(at_.x - dx, 0, at_.z - dz))) / e;
        return clamp(Math.abs(on) < Math.abs(off) ? on : off, -1.4, 1.4);
      };
      const normal = new THREE.Vector3(-slope(e, 0), 1, -slope(0, e)).normalize();
      const body_ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(under.sz), 0, Math.atan(under.sx), 'YXZ'));
      const want_ = free ? body_.invert().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)) : new THREE.Quaternion();
      want_.slerp(new THREE.Quaternion(), 0.4 * up);          // (less so in the air)
      const turned = under.tilt[key] || (under.tilt[key] = new THREE.Quaternion());
      turned.slerp(want_, Math.min(1, 14 * dt));
      const pivot = pose.p[end].clone();
      for (const name of names.slice(2)) {
        const i = index[name + '.' + side];
        pose.p[i] = pose.p[i].clone().sub(pivot).applyQuaternion(turned).add(pivot);
        pose.q[i] = turned.clone().multiply(pose.q[i]);
      }
    }
    let want = 0, must = -1;
    if (free) {
      want = spots[n] - floor_(pose.p[end]);
      const points = footPoints(pose, side, names);
      for (const p of points) {
        // (toe tips against something higher bend up onto it instead; only what that cannot take lifts the whole foot, which was left hanging by one toe: her)
        const over = ground(p) + 0.0008 - floor_(p) - p.y - (p === points[points.length - 1] ? 0.0045 : 0);
        must = Math.max(must, over);
        // a foot on its way forward sees what is coming and lifts in time
        if (up > 0) for (const ahead of [0.008, 0.016]) want = Math.max(want, (ground(p.clone().add(new THREE.Vector3(0, 0, ahead))) + 0.003 - floor_(p) - p.y) * up);
      }
      want = Math.max(want, must);
    }
    const had = under.lift[key] || 0;
    let lift = had + (want - had) * Math.min(1, (want > had ? 22 : 9) * dt);          // (up briskly, down gently)
    if (free) lift = Math.max(lift, must);          // (never inside it)
    under.lift[key] = clamp(lift, -0.022, 0.056);
    step_(pose, side, names, new THREE.Vector3(0, cos, sin).multiplyScalar(under.lift[key]));          // (straight up in the world)
    if (free) {          // the toes up onto what their tips would be in
      const last = index[names[names.length - 1] + '.' + side], tip = footPoints(pose, side, names).pop();
      const need = ground(tip) + 0.0008 - floor_(tip) - tip.y;
      if (need > 0) {
        const dir = tip.clone().sub(pose.p[last]), axis = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
        pose.q[last] = new THREE.Quaternion().setFromAxisAngle(axis, Math.asin(Math.min(0.9, need / dir.length()))).multiply(pose.q[last]);
      }
    }
  });
  under.deep = Math.max(0, ...LEGS.flatMap(([side, names]) => footPoints(pose, side, names).map(p => ground(p) - floor_(p) - p.y)));
  // the tail over what it crosses: by where each bit of it really is (the tilted mouse's, not the level one's), its own thickness, and between the joints too
  const thick = f => f < 0.12 ? 0.0057 - 0.016 * f : f < 0.5 ? 0.0038 - 0.0034 * (f - 0.12) : Math.max(0.0008, 0.0025 - 0.0036 * (f - 0.5));
  const under_ = p => { const z = p.z * cos - p.y * sin; return who.ground(mouse.position.x + c * p.x + s * z, mouse.position.z - s * p.x + c * z); };
  const need = TAIL.map((name, n) => {
    let most = 0;
    for (const j of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const other = TAIL[clamp(n + Math.sign(j), 0, TAIL.length - 1)], p = pose.p[index[name]].clone().lerp(pose.p[index[other]], Math.abs(j));
      // under where it would lie, and under where it lay last (climbing, it reaches less far)
      const there = under.at && under.at[n], q = there ? new THREE.Vector3(p.x + there.x, p.y, p.z + there.z) : p;
      most = Math.max(most, (Math.max(under_(p), under_(q)) + thick((n + j) / TAIL.length) + 0.0004 - (base + p.y * cos + p.z * sin)) / cos);
    }
    return most;
  });
  // up quickly (not into the wood), down gently
  const held = under.tail || (under.tail = need.slice());
  need.forEach((h, n) => { held[n] += (h - held[n]) * Math.min(1, (h > held[n] ? 40 : 6) * dt); });
  const flat = TAIL.map(name => pose.p[index[name]].clone());
  drape(pose, held.slice());
  under.at = TAIL.map((name, n) => pose.p[index[name]].clone().sub(flat[n]));
  mouse.position.y = base;
  mouse.rotation.set(-Math.atan(under.sz), heading, Math.atan(under.sx), 'YXZ');
}

// the heel tipped up off whatever the foot stands on: about the ball, so ball and toes stay put
function heelUp(pose, side, names, flat, angle) {
  const [ankle, ball] = [names[2], names[3]].map(n => index[n + '.' + side]);
  const level = [ball, index[names[4] + '.' + side]].map(i => pose.p[i].clone());
  const arm = pose.p[ankle].clone().sub(pose.p[ball]), up = new THREE.Vector3(0, 1, 0).applyQuaternion(flat);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(arm, up).normalize(), angle);
  reach(pose, side, names, arm.applyQuaternion(turn).add(pose.p[ball]), flat);
  pose.q[ankle] = turn.clone().multiply(flat);
  pose.p[ball] = level[0];
  pose.p[index[names[4] + '.' + side]] = level[1];
}

// paws out onto the sides of the branch, soles to the bark, toes curled round; the tail lies along the top
export const CROUCH = 0.007;          // how close it presses itself to wood
export let clearance = 0;          // how far the nearest point of a paw is above the bark (negative: inside the wood)
// R: how thick the wood is; walk: how much it is walking (0..1); onFloor: the wood lies on the ground, which the tail may rest on
export function grip(pose, R, walk = 0, onFloor = false) {
  const middle = CROUCH - R, A = 0.95;
  const wrap = clamp(0.0075 / R, 0.2, 0.8);          // (the thinner the wood, the further the finger tips close round it)
  pose.fist = { L: wrap, R: wrap };
  clearance = Infinity;
  for (const side of ['L', 'R']) {
    for (const [names, front] of [[FRONT, true], [HIND, false]]) {
      const end = index[names[2] + '.' + side], sx = Math.sign(HEAD[end].x);
      // how high it is stepping: a hind foot is judged by its ball, not its heel (a standing heel is up, and the whole foot was held that much above the wood: her)
      const sole = index[names[front ? 2 : 3] + '.' + side];
      const rise = Math.max(0, pose.p[sole].y - HEAD[sole].y), out = R + 0.0032 + rise;
      // on the sides of the wood, never further out than it is: the foot points ahead (a long hind foot turned out stuck far past it), sole against the bark
      // as far round the side as a mouse is wide, and at the height the bark has THERE (on a fat log the paws were inside it)
      const x = Math.min(out * Math.sin(A), 0.0155), round = Math.asin(x / out);
      const target = new THREE.Vector3(sx * x, middle + out * Math.cos(round), pose.p[end].z);
      const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -sx * round).multiply(turnY(sx * (front ? 0.2 : 0.08)));
      reach(pose, side, names, target, flat);
      if (!front) heelUp(pose, side, names, flat, 0.30);
      if (rise > 0.001) curlToes(pose, side, names, 0.25);
      // whatever still reaches into the wood is lifted back out
      const out_ = p => Math.hypot(p.x, p.y - middle) - R;
      const low = Math.min(...footPoints(pose, side, names).map(out_));
      if (low < 0.0008) {
        const p = pose.p[end], away = new THREE.Vector3(p.x, p.y - middle, 0).normalize().multiplyScalar(0.0008 - low);
        for (const name of names.slice(2)) pose.p[index[name + '.' + side]] = pose.p[index[name + '.' + side]].clone().add(away);
      }
      clearance = Math.min(clearance, ...footPoints(pose, side, names).map(out_));
    }
  }
  // the tail holds on: down off the rump onto the wood, then round it in a loose spiral
  const root = pose.p[index[TAIL[0]]], thick = f => f < 0.12 ? 0.0057 - 0.016 * f : f < 0.5 ? 0.0038 - 0.0034 * (f - 0.12) : 0.0025 - 0.0036 * (f - 0.5);
  const ON = 0.045;          // eased over this length: down onto the bark and gently off to one side
  let far = 0, z = root.z, round = 0;
  const lengths = TAIL.map((name, n) => n ? HEAD[index[name]].distanceTo(HEAD[index[TAIL[n - 1]]]) : 0);
  const all = lengths.reduce((sum, v) => sum + v, 0);
  const side_ = Math.tanh(1.8 * Math.sin(clock * 0.55));          // never still: it swings over from one side to the other
  layTail(pose, TAIL.map((name, n) => {
    const piece = lengths[n];
    far += piece;
    const f = far / all, k = ease(far / ON);
    z -= piece * (0.85 - 0.25 * k);
    round = Math.min(2.4, round + (piece * 0.8 / (R + thick(f))) * k);
    // waves run down it, more towards the tip; walking it counters the steps; now and then the end comes off the wood
    const wave = f * (0.45 * Math.sin(clock * 2.2 - f * 4.5) + 0.18 * Math.sin(clock * 3.7 - f * 7) + 0.25 * walk * Math.sin(2 * Math.PI * phase - f * 3));
    const angle = round * side_ + wave;
    const radius = R + thick(f) + 0.0004 + 0.008 * f * Math.max(0, Math.sin(clock * 1.4 - f * 3));
    // (a log on the floor: the hanging end rests on the ground, 0.8 radii under the log's middle)
    const y = Math.max(middle + radius * Math.cos(angle), onFloor ? middle - 0.8 * R + 0.0016 : -1);
    return new THREE.Vector3(root.x * (1 - k) + radius * Math.sin(angle), root.y + (y - root.y) * k, z);
  }), 1);
}

// ---------- the ears turn a little from side to side, each in its own time, with a small flick now and then ----------
export function swivel(pose, t, amount) {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose.q[index.head]).normalize();
  for (const [name, speed, offset] of [['ear.L', 0.7, 0], ['ear.R', 0.53, 2.1]]) {
    const i = index[name], flick = Math.max(0, Math.sin(t * speed * 1.3 + offset * 2)) ** 14 * 0.2;
    const angle = (0.17 * Math.sin(t * speed * 2.1 + offset) + flick) * amount;
    pose.q[i] = new THREE.Quaternion().setFromAxisAngle(up, angle).multiply(pose.q[i]);
  }
}

// the tail on the ground is never quite still either
export function sway(pose, t, amount) {
  if (amount <= 0.01) return;
  const n = TAIL.length, old = TAIL.map(name => pose.p[index[name]].clone());
  TAIL.forEach((name, i) => {
    const f = i / (n - 1), p = old[i].clone();
    p.x += (0.009 * Math.sin(t * 1.25 - f * 3.5) + 0.0035 * Math.sin(t * 2.9 - f * 6)) * f ** 1.3 * amount;
    p.y += 0.007 * f * f * Math.max(0, Math.sin(t * 0.8 - f * 2)) * amount;
    pose.p[index[name]] = p;
  });
  TAIL.forEach((name, i) => {
    const j = Math.min(i, n - 2);
    const was = old[j + 1].clone().sub(old[j]).normalize(), is = pose.p[index[TAIL[j + 1]]].clone().sub(pose.p[index[TAIL[j]]]).normalize();
    pose.q[index[name]] = new THREE.Quaternion().setFromUnitVectors(was, is).multiply(pose.q[index[name]]);
  });
}

// on all fours the hind heel is off the ground (her: "even a standing mouse would always have the heel off the ground"): the long foot tips up about its ball,
// the toes stay put, hip and knee make up for it
export function heels(pose, amount = 1) {
  for (const side of ['L', 'R']) {
    const [hip_, shin_, ankle_, ball_] = ['thigh', 'shin', 'hindfoot', 'forefoot'].map(n => index[n + '.' + side]);
    const H = pose.p[hip_], K = pose.p[shin_], A = pose.p[ankle_], B = pose.p[ball_];
    const low = clamp((0.017 - A.y) / 0.008, 0, 1) * amount;          // (a foot in the air is left alone)
    if (low <= 0.01) continue;
    const arm = A.clone().sub(B), axis = new THREE.Vector3().crossVectors(arm, new THREE.Vector3(0, 1, 0)).normalize();
    const turn = new THREE.Quaternion().setFromAxisAngle(axis, 0.46 * low);
    const A2 = arm.clone().applyQuaternion(turn).add(B);
    const l1 = H.distanceTo(K), l2 = K.distanceTo(A);
    const line = A2.clone().sub(H), d = clamp(line.length(), Math.abs(l1 - l2) + 0.003, l1 + l2 - 1e-4), u = line.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), high = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const pole = K.clone().sub(H);
    pole.addScaledVector(u, -pole.dot(u)).normalize();
    const K2 = H.clone().addScaledVector(u, along).addScaledVector(pole, high);
    const swing = (from, to) => new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
    pose.q[hip_] = swing(K.clone().sub(H), K2.clone().sub(H)).multiply(pose.q[hip_]);
    pose.q[shin_] = swing(A.clone().sub(K), A2.clone().sub(K2)).multiply(pose.q[shin_]);
    pose.q[ankle_] = turn.clone().multiply(pose.q[ankle_]);
    pose.p[shin_] = K2;
    pose.p[ankle_] = A2;
  }
  return pose;
}

// looking round (yaw: towards +x, pitch: positive is down). A little is the neck's job; the further, the more the whole body bends after it
// (her: "real mouse would just bend its whole body"), everything in front of a joint going along with it. The hind end stays
const CHEST = ['lumbar1', 'lumbar2', 'thorax1', 'thorax2', 'thorax3'];
const below = name => DATA.bones.map((_, i) => i).filter(i => { for (let j = i; j >= 0; j = DATA.parents[j]) if (j === index[name]) return true; return false; });
const TURNS = [...CHEST, 'neck1', 'neck2', 'head'].map(name => [name, below(name)]);
// as far as it goes without the ears going into its own back (measured): on all fours it is looking UP while turned that does it; sat up, nothing does
export function headLimit(pose, yaw, pitch) {
  const turned = clamp(yaw, -1.65, 1.65), a = Math.abs(turned);
  const up = pose.p[index.head].clone().sub(pose.p[index.thorax3]).normalize().y, upright = clamp((up - 0.2) / 0.6, 0, 1);
  const level = -(0.60 - 0.33 * Math.min(1, a / 0.6) - 0.17 * clamp((a - 1.0) / 0.6, 0, 1));
  return [turned, Math.max(pitch, level + (-1.0 - level) * upright)];
}
export function turnHead(pose, yaw, pitch) {
  if (Math.abs(yaw) + Math.abs(pitch) < 0.002) return;
  [yaw, pitch] = headLimit(pose, yaw, pitch);
  const bodily = yaw * 0.62 * ease((Math.abs(yaw) - 0.15) / 1.1);
  const neck = { neck1: 0.22, neck2: 0.30, head: 0.48 };
  for (const [joint, carried] of TURNS) {
    const turnY_ = joint in neck ? (yaw - bodily) * neck[joint] : bodily / CHEST.length;
    const pivot = pose.p[index[joint]].clone();
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * (neck[joint] || 0), turnY_, 0, 'YXZ'));
    for (const i of carried) {
      pose.p[i] = pose.p[i].clone().sub(pivot).applyQuaternion(turn).add(pivot);
      pose.q[i] = turn.clone().multiply(pose.q[i]);
    }
  }
}
