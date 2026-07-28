import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { CubeShape } from './shapes/cube.js';
import { CornerShape } from './shapes/corner.js';
import { SlopedShape } from './shapes/sloped.js';
import { computeSocket, renderSocket } from './shapes/socket.js';

// ---------- shape registry ----------
// Each shape module exports { id, label, compute(params), render(group, params, result, helpers) }.
// compute() is pure (no DOM/THREE) so it stays portable — see memory on why that matters.
const SHAPES = { cube: CubeShape, corner: CornerShape, sloped: SlopedShape };
let activeShape = SHAPES.cube;

// ---------- DOM ----------
const $ = id => document.getElementById(id);
const inputs = {
  width: $('width'), height: $('height'), depth: $('depth'),
  thickness: $('thickness'), sideX: $('sideX'), sideZ: $('sideZ'), kneeHeight: $('kneeHeight'), flatDepth: $('flatDepth'),
  frontGlass: $('frontGlass'), vent: $('vent'), ventHeight: $('ventHeight'),
  kick: $('kick'), kickHeight: $('kickHeight'), kickGlass: $('kickGlass'),
  channelGlass: $('channelGlass'), channelDepth: $('channelDepth'),
  glassOverlap: $('glassOverlap'),
  socket: $('socket'), socketHeight: $('socketHeight'), socketInset: $('socketInset'),
  socketSkipBack: $('socketSkipBack'), square90: $('square90'), insertFromTop: $('insertFromTop'),
  rateWood: $('rateWood'), rateGlass: $('rateGlass')
};

// ---------- shape switching ----------
// Fields tagged data-shape="x" (chips included) only make sense for that one
// shape; everything untagged is shared across all shapes (dimensions, glass
// overlap, rates). currentParams() still reads every input regardless of
// which shape is active — harmless, since each shape's compute() only
// destructures the fields it actually uses.
function updateShapeVisibility(shapeId){
  document.querySelectorAll('[data-shape]').forEach(el => {
    if(el.classList.contains('shape-chip')){
      el.classList.toggle('active', el.dataset.shape === shapeId);
    } else {
      el.style.display = (el.dataset.shape === shapeId) ? '' : 'none';
    }
  });
}
function setShape(shapeId){
  if(!SHAPES[shapeId]) return;
  activeShape = SHAPES[shapeId];
  updateShapeVisibility(shapeId);
}
// Sensible starting dimensions per shape — cube's proportions (wide, shallow)
// don't fit a corner unit (roughly equal legs), so switching shapes resets
// width/height/depth rather than inheriting whatever the previous shape had.
const SHAPE_DEFAULTS = {
  cube:   { width:800, height:500, depth:400 },
  corner: { width:600, height:400, depth:600 },
  sloped: { width:800, height:600, depth:400 }
};
document.querySelectorAll('.shape-chip[data-shape]').forEach(chip => {
  chip.addEventListener('click', () => {
    const shapeId = chip.dataset.shape;
    if(shapeId === activeShape.id) return; // already selected, don't stomp on edits
    setShape(shapeId);
    // A ghosted/isolated part's identity is only meaningful within the shape
    // that produced it. Isolating on a stale identity finds no matching mesh
    // and renders an empty viewport instead of falling back to the normal
    // view (fixed earlier); ghosting is more subtly confusing — a leftover
    // identity that happens to also exist in the new shape (e.g. "Side
    // panel") would silently carry the translucent toggle over onto an
    // unrelated part the user never touched.
    isolatedPart = null;
    ghostedParts.clear();
    const d = SHAPE_DEFAULTS[shapeId];
    if(d){
      inputs.width.value = d.width;
      inputs.height.value = d.height;
      inputs.depth.value = d.depth;
    }
    refresh();
  });
});

// ---------- state from URL ----------
function loadFromURL(){
  const p = new URLSearchParams(location.search);
  setShape(p.get('shape') || 'cube'); // also establishes initial field visibility
  if(p.has('width')) inputs.width.value = p.get('width');
  if(p.has('height')) inputs.height.value = p.get('height');
  if(p.has('depth')) inputs.depth.value = p.get('depth');
  if(p.has('thickness')) inputs.thickness.value = p.get('thickness');
  if(p.has('sidex')) inputs.sideX.value = p.get('sidex');
  if(p.has('sidez')) inputs.sideZ.value = p.get('sidez');
  if(p.has('kneeh')) inputs.kneeHeight.value = p.get('kneeh');
  if(p.has('flatd')) inputs.flatDepth.value = p.get('flatd');
  if(p.has('glass')) inputs.frontGlass.checked = p.get('glass') === '1';
  if(p.has('vent')) inputs.vent.checked = p.get('vent') === '1';
  if(p.has('venth')) inputs.ventHeight.value = p.get('venth');
  if(p.has('kick')) inputs.kick.checked = p.get('kick') === '1';
  if(p.has('kickh')) inputs.kickHeight.value = p.get('kickh');
  if(p.has('kickg')) inputs.kickGlass.checked = p.get('kickg') === '1';
  if(p.has('chan')) inputs.channelGlass.checked = p.get('chan') === '1';
  if(p.has('chand')) inputs.channelDepth.value = p.get('chand');
  if(p.has('overlap')) inputs.glassOverlap.value = p.get('overlap');
  if(p.has('sock')) inputs.socket.checked = p.get('sock') === '1';
  if(p.has('sockh')) inputs.socketHeight.value = p.get('sockh');
  if(p.has('socki')) inputs.socketInset.value = p.get('socki');
  if(p.has('sockb')) inputs.socketSkipBack.checked = p.get('sockb') === '1';
  if(p.has('sq90')) inputs.square90.checked = p.get('sq90') === '1';
  if(p.has('ift')) inputs.insertFromTop.checked = p.get('ift') === '1';
  if(p.has('rw')) inputs.rateWood.value = p.get('rw');
  if(p.has('rg')) inputs.rateGlass.value = p.get('rg');
}
const canSyncURL = (() => {
  // Fails in sandboxed contexts (e.g. srcdoc iframes used by artifact previews)
  // where the document has no real, same-origin URL to rewrite.
  try {
    return location.protocol !== 'about:' && window.self === window.top;
  } catch(e) {
    return false; // cross-origin frame access itself throws -> definitely sandboxed
  }
})();

function syncURL(){
  if(!canSyncURL) return;
  const p = new URLSearchParams();
  p.set('shape', activeShape.id);
  p.set('width', inputs.width.value);
  p.set('height', inputs.height.value);
  p.set('depth', inputs.depth.value);
  p.set('thickness', inputs.thickness.value);
  p.set('sidex', inputs.sideX.value);
  p.set('sidez', inputs.sideZ.value);
  p.set('kneeh', inputs.kneeHeight.value);
  p.set('flatd', inputs.flatDepth.value);
  p.set('glass', inputs.frontGlass.checked ? '1':'0');
  p.set('vent', inputs.vent.checked ? '1':'0');
  p.set('venth', inputs.ventHeight.value);
  p.set('kick', inputs.kick.checked ? '1':'0');
  p.set('kickh', inputs.kickHeight.value);
  p.set('kickg', inputs.kickGlass.checked ? '1':'0');
  p.set('chan', inputs.channelGlass.checked ? '1':'0');
  p.set('chand', inputs.channelDepth.value);
  p.set('overlap', inputs.glassOverlap.value);
  p.set('sock', inputs.socket.checked ? '1':'0');
  p.set('sockh', inputs.socketHeight.value);
  p.set('socki', inputs.socketInset.value);
  p.set('sockb', inputs.socketSkipBack.checked ? '1':'0');
  p.set('sq90', inputs.square90.checked ? '1':'0');
  p.set('ift', inputs.insertFromTop.checked ? '1':'0');
  p.set('rw', inputs.rateWood.value);
  p.set('rg', inputs.rateGlass.value);
  try {
    history.replaceState(null,'', '?' + p.toString());
  } catch(e) {
    // silently ignore — bookmarking just won't reflect live state in this context
  }
}
loadFromURL();

// ---------- three.js scene ----------
const wrap = $('canvas-wrap');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12181A);

const camera = new THREE.PerspectiveCamera(42, wrap.clientWidth/wrap.clientHeight, 0.01, 100);
camera.position.set(1.1, 0.9, 1.4);

const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(wrap.clientWidth, wrap.clientHeight);
wrap.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0,0,0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

// Once the user manually orbits/pans/zooms, stop re-framing the camera on
// every recompute (rebuildScene runs on every input change) — otherwise any
// view you set up gets silently reset the instant you tweak a dimension.
let viewLocked = false;
controls.addEventListener('start', () => { viewLocked = true; });

// WASD panning, muscle-memory-compatible with any game/CAD viewport.
// Scroll wheel stays zoom (OrbitControls' default, untouched) — this is
// purely additive. Canvas needs tabindex to receive key events at all;
// focus on hover so it activates without an explicit click first.
renderer.domElement.tabIndex = 0;
renderer.domElement.style.outline = 'none';
wrap.addEventListener('mouseenter', () => renderer.domElement.focus());
controls.keys = { LEFT: 'KeyA', UP: 'KeyW', RIGHT: 'KeyD', BOTTOM: 'KeyS' };
controls.listenToKeyEvents(renderer.domElement);

// Q/E for vertical pan — OrbitControls' own key panning only covers the
// four WASD directions, nothing moves purely along world Y.
renderer.domElement.addEventListener('keydown', (e) => {
  if(e.code !== 'KeyQ' && e.code !== 'KeyE') return;
  const step = mm(20) * (e.code === 'KeyQ' ? -1 : 1);
  camera.position.y += step;
  controls.target.y += step;
  viewLocked = true;
});

scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const dir = new THREE.DirectionalLight(0xffffff, 0.9);
dir.position.set(2,3,2);
scene.add(dir);
const dir2 = new THREE.DirectionalLight(0x6FA8A0, 0.25);
dir2.position.set(-2,-1,-2);
scene.add(dir2);

const grid = new THREE.GridHelper(3, 30, 0x2A3336, 0x1A2225);
scene.add(grid);

const woodMat = new THREE.MeshStandardMaterial({ color:0xC08650, roughness:0.75, metalness:0.05 });
// Note: MeshPhysicalMaterial's `transmission` needs a scene environment map to look
// like glass — without one it just renders near-black/invisible. This scene has no
// env map, so we use plain alpha transparency instead, which reads correctly under
// any lighting and doesn't silently disappear.
const glassMat = new THREE.MeshPhysicalMaterial({
  color:0x8FC4BC, transparent:true, opacity:0.35, roughness:0.08,
  metalness:0, side: THREE.DoubleSide
});
const trackMat = new THREE.MeshStandardMaterial({ color:0xB9C0BC, roughness:0.4, metalness:0.6 });
// Same wood tone as woodMat, but see-through — flags a panel whose cut
// isn't fully solved here (e.g. corner's non-mitered diagonal-facing end),
// so it reads as "needs confirming with whoever's cutting it" rather than
// looking like an ordinary, fully-specified square-cut piece.
// Solid, not transparent — transparency-as-signal barely reads regardless of
// opacity % when the flagged piece is the same wood color as everything
// around/behind it (confirmed by testing: even at 100% opacity + a glaring
// diagnostic color, the sloped roof's flagged slant piece is still mostly
// occluded by neighboring panels and the glass pane from most angles — that
// piece's real problem is occlusion, not contrast, and no amount of opacity
// tuning fixes occlusion). A distinct tint reads as "different piece" even
// through a small visible sliver, which pure transparency never did. Reuses
// the same amber accent as the isolate view's rulers/angle arcs, so amber
// consistently means "this needs a closer look" everywhere in the app.
const flagMat = new THREE.MeshStandardMaterial({
  color:0xE8C468, roughness:0.75, metalness:0.05
});
// Names below are purely for the .obj/.mtl export (OBJExporter writes
// `usemtl <material.name>`) — unused by the live WebGL render.
woodMat.name = 'Wood';
glassMat.name = 'Glass';
trackMat.name = 'Hardware';
flagMat.name = 'NeedsAngleCut';

let group = new THREE.Group();
let socketGroup = new THREE.Group();
let isolateOverlay = new THREE.Group(); // the flattened "cut sheet" clone + its dimension lines, isolate mode only
scene.add(group);
scene.add(socketGroup);
scene.add(isolateOverlay);

function mm(v){ return v/1000; } // mm -> meters

// ---------- per-part visibility ("ghost") toggle ----------
// Cut-list rows and rendered meshes don't always share one exact name — a
// row like "Side panel (sloped)" (qty 2) covers two meshes named "Side
// panel (left)" and "Side panel (right)", sharing nothing but the "Side
// panel" prefix, so matching them needs the qualifier stripped off both
// sides. But NOT every qualifier is a redundant qty-grouping label: corner's
// "Side panel (left)" and "Side panel (right, cut)" are two independent
// qty:1 rows that only happen to share a "Side panel" prefix too — their
// qualifier IS the distinguishing identity, and stripping it collapsed both
// into the same ghost/isolate target (a real bug, not just an edge case).
// starStripped() only removes the trailing " *" flag; baseName() also
// removes a trailing "(...)" qualifier. Row identity uses baseName() only
// when qty>1 (where the mesh names genuinely don't match the row name
// without stripping); qty:1 rows use starStripped(), keeping their
// qualifier intact. The mesh-side check doesn't know which rule produced
// the stored key, so it tries both forms.
function starStripped(name){
  return name.replace(/\s*\*\s*$/, '').trim();
}
function baseName(name){
  return starStripped(name).replace(/\s*\([^)]*\)\s*$/, '').trim();
}
function partIdentity(part){
  return part.qty > 1 ? baseName(part.name) : starStripped(part.name);
}
const ghostedParts = new Set(); // part identities currently toggled translucent
function isGhosted(name){
  return ghostedParts.has(starStripped(name)) || ghostedParts.has(baseName(name));
}
// Set by the cut-list's "i" (isolate) button — at most one part identity at
// a time. Isolating hides the ENTIRE normal assembly (every mesh, matching
// or not) rather than fading everyone else like ghosting does: what's shown
// instead is a single flattened "cut sheet" clone of just that one part —
// see flattenMesh() and rebuildScene() — not the part in its installed
// position/rotation, so there's nothing left of the normal render worth
// keeping visible underneath it.
let isolatedPart = null;
function isolating(){
  return isolatedPart !== null;
}
// Fades the mesh's own material — the caller is still responsible for
// hiding that same panel's edge-line overlay (see makeAddBox etc.): the
// wireframe is a separate LineBasicMaterial object, opaque by default, so
// leaving it alone would draw a fully-solid outline over an otherwise
// see-through panel — exactly the "duplicate lines" clutter ghosting is
// meant to get rid of, not add to.
function applyGhost(mesh){
  if(!isGhosted(mesh.name)) return;
  const mat = mesh.material.clone();
  mat.transparent = true;
  mat.opacity = 0.2;
  mesh.material = mat;
}

// Bound to a specific THREE.Group so the same box-drawing logic can target
// either the shape's own group (which gets lifted to sit on the socket) or
// the socket's group (which always stays at floor level).
function makeAddBox(targetGroup){
  return function addBox(w,h,d,x,y,z,mat,edgeColor,rotY,rotX,name){
    const geo = new THREE.BoxGeometry(Math.max(w,0.001), Math.max(h,0.001), Math.max(d,0.001));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name || 'Panel';
    applyGhost(mesh);
    mesh.visible = !isolating();
    mesh.position.set(x,y,z);
    if(rotY) mesh.rotation.y = rotY;
    if(rotX) mesh.rotation.x = rotX;
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: edgeColor ?? 0x0D1214, linewidth:1 }));
    line.name = (name || 'Panel') + ' (edges)';
    line.visible = !isGhosted(mesh.name) && !isolating();
    line.position.set(x,y,z);
    if(rotY) line.rotation.y = rotY;
    if(rotX) line.rotation.x = rotX;
    targetGroup.add(mesh);
    targetGroup.add(line);
  };
}

// Flat panel from an arbitrary polygon footprint (XZ, meters), extruded by
// thicknessM and centered on centerY — used for non-rectangular top/bottom
// panels (e.g. the corner shape's pentagon) that addBox can't express.
function makeAddPolygon(targetGroup){
  return function addPolygon(points, thicknessM, centerY, mat, edgeColor, holePoints, name){
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for(let i=1;i<points.length;i++) shape.lineTo(points[i][0], points[i][1]);
    shape.lineTo(points[0][0], points[0][1]);
    if(holePoints){
      const hole = new THREE.Path();
      hole.moveTo(holePoints[0][0], holePoints[0][1]);
      for(let i=1;i<holePoints.length;i++) hole.lineTo(holePoints[i][0], holePoints[i][1]);
      hole.lineTo(holePoints[0][0], holePoints[0][1]);
      shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thicknessM,0.001), bevelEnabled:false });
    geo.translate(0,0,-thicknessM/2);
    // rotateX(+PI/2), not -PI/2: a true rotation swapping Y<->Z must flip one
    // sign to stay a rotation (not a mirror) — this choice keeps local Y
    // (our Z-coordinate) unflipped in world space, which is what every caller's
    // point arrays assume. Getting this backwards silently mirrors any
    // asymmetric footprint (invisible on cube's symmetric rectangle, very
    // visible on corner's pentagon) — see memory on this exact bug.
    geo.rotateX(Math.PI/2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name || 'Panel';
    applyGhost(mesh);
    mesh.visible = !isolating();
    mesh.position.y = centerY;
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: edgeColor ?? 0x0D1214, linewidth:1 }));
    line.name = (name || 'Panel') + ' (edges)';
    line.visible = !isGhosted(mesh.name) && !isolating();
    line.position.y = centerY;
    targetGroup.add(mesh);
    targetGroup.add(line);
  };
}

// Flat panel from an arbitrary polygon cross-section in the Y-Z plane
// (points are [depth, height] pairs), extruded by thicknessM along X and
// centered on centerX — used for the sloped-roof shape's trapezoidal side
// walls, which stand facing sideways rather than lying flat, so addPolygon's
// horizontal (XZ) construction can't express them.
function makeAddPolygonSide(targetGroup){
  return function addPolygonSide(points, thicknessM, centerX, mat, edgeColor, name){
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for(let i=1;i<points.length;i++) shape.lineTo(points[i][0], points[i][1]);
    shape.lineTo(points[0][0], points[0][1]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thicknessM,0.001), bevelEnabled:false });
    geo.translate(0,0,-thicknessM/2);
    // rotateY(-PI/2) maps local (X,Y) = (depth,height) faithfully onto world
    // (Z,Y), with the extrusion (panel thickness) coming out along world X.
    // Unlike addPolygon's Y<->Z swap, a rotation about Y is always a proper
    // rotation (det +1) here, not a mirror, so no sign-flip correction is
    // needed on the input points.
    geo.rotateY(-Math.PI/2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name || 'Panel';
    applyGhost(mesh);
    mesh.visible = !isolating();
    mesh.position.x = centerX;
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: edgeColor ?? 0x0D1214, linewidth:1 }));
    line.name = (name || 'Panel') + ' (edges)';
    line.visible = !isGhosted(mesh.name) && !isolating();
    line.position.x = centerX;
    targetGroup.add(mesh);
    targetGroup.add(line);
  };
}

// Reorients a clone of the given mesh so its own true thickness direction
// points straight up, then rests it on the grid with one corner at the
// world origin — deliberately independent of the mesh's own installed
// position/rotation: a "this is the board you're cutting" view, not "this
// is where it lives". A panel's thickness axis is NOT always one of its
// three local X/Y/Z axes: addBox's plain BoxGeometry has it aligned with
// one axis, but a tilted panel like the sloped roof's slant piece has its
// true ~18mm thickness running diagonally across two local axes at once —
// its smallest RAW bounding-box extent (still ~250mm, the profile's own
// in-plane span) has nothing to do with the material thickness. Finding
// the dominant FACE NORMAL by total triangle area instead (see
// dominantNormal()) works for both cases without per-geometry-type
// special-casing: a board's two big flat faces always dominate its total
// surface area, whatever direction they happen to point.
function dominantNormal(geo){
  const pos = geo.attributes.position, idx = geo.index;
  const triCount = idx ? idx.count/3 : pos.count/3;
  const scores = new Map(); // key: rounded sign-folded normal -> accumulated area
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  for(let t=0;t<triCount;t++){
    const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    e1.subVectors(b,a); e2.subVectors(c,a);
    n.crossVectors(e1,e2);
    const area = n.length()/2;
    if(area < 1e-12) continue;
    n.normalize();
    // Fold sign so a board's two OPPOSITE-facing flat faces (front/back)
    // accumulate into the same bucket instead of splitting their area
    // across two different keys that would each individually lose to the
    // side walls.
    if(n.x<0 || (n.x===0 && n.y<0) || (n.x===0 && n.y===0 && n.z<0)) n.negate();
    const key = Math.round(n.x*100)+','+Math.round(n.y*100)+','+Math.round(n.z*100);
    const entry = scores.get(key);
    if(entry) entry.area += area;
    else scores.set(key, { area, normal: n.clone() });
  }
  let best = null;
  for(const entry of scores.values()) if(!best || entry.area > best.area) best = entry;
  return best ? best.normal : new THREE.Vector3(0,1,0);
}

// Gift-wrapping (Jarvis march) convex hull of a small 2D point set — plenty
// fast for the handful of distinct corners a panel's own footprint has.
function convexHull(pts){
  const n = pts.length;
  if(n < 3) return pts.slice();
  let startIdx = 0;
  for(let i=1;i<n;i++){
    if(pts[i].x < pts[startIdx].x || (pts[i].x === pts[startIdx].x && pts[i].y < pts[startIdx].y)) startIdx = i;
  }
  const hull = [];
  let currentIdx = startIdx;
  do {
    hull.push(pts[currentIdx]);
    let nextIdx = (currentIdx+1) % n;
    for(let i=0;i<n;i++){
      if(i === currentIdx) continue;
      const cross = (pts[nextIdx].x-pts[currentIdx].x)*(pts[i].y-pts[currentIdx].y) - (pts[nextIdx].y-pts[currentIdx].y)*(pts[i].x-pts[currentIdx].x);
      if(cross < 0) nextIdx = i;
    }
    currentIdx = nextIdx;
  } while(currentIdx !== startIdx && hull.length <= n);
  return hull;
}

// Drops hull points that don't represent a real corner at all — just a
// point sitting on what's actually one straight edge. These turn up because
// the footprint dedup in flattenMesh merges top/bottom-face vertices only by
// (x,z), so a beveled edge's top-face and bottom-face corners (offset from
// each other in x/z by the bevel) both survive as separate, nearly-collinear
// hull points instead of one. Left in, they'd fragment that one straight
// edge into several tiny fake ones — both a spurious near-180° "corner" and,
// worse, a handful of spurious short "cut edges" once edge lengths get
// called out too.
function simplifyHull(hull){
  const n = hull.length;
  const out = [];
  for(let i=0;i<n;i++){
    const prev = hull[(i-1+n)%n], p = hull[i], next = hull[(i+1)%n];
    const v1x = prev.x-p.x, v1y = prev.y-p.y, v2x = next.x-p.x, v2y = next.y-p.y;
    const len1 = Math.hypot(v1x,v1y) || 1, len2 = Math.hypot(v2x,v2y) || 1;
    const cosA = Math.max(-1, Math.min(1, (v1x*v2x+v1y*v2y)/(len1*len2)));
    const deg = Math.acos(cosA) * 180/Math.PI;
    if(deg > 179) continue;
    out.push(p);
  }
  return out.length >= 3 ? out : hull;
}

// Actual transformed-vertex bounding box, NOT THREE's Box3.setFromObject —
// that method transforms the geometry's own LOCAL (axis-aligned) bounding
// box's 8 corners by the object's world matrix, which only stays tight if
// the geometry is already axis-aligned in its own local frame. For a panel
// whose true shape is diagonal within that local frame (which is exactly
// the case flattenMesh exists to correct), that loose local box gets
// rotated and re-enclosed into something considerably BIGGER than the
// actual rotated shape — the piece ends up "floating" above the grid with
// an inflated size, since the position/size math below trusted a box that
// was never tight to begin with. Iterating real vertices avoids that.
function transformedBounds(geo, q){
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const min = new THREE.Vector3(Infinity,Infinity,Infinity);
  const max = new THREE.Vector3(-Infinity,-Infinity,-Infinity);
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos, i).applyQuaternion(q);
    min.min(v); max.max(v);
  }
  return { min, max };
}

// The hull-corner angles above only capture the in-plane (top-down) shape —
// a through-thickness bevel (the sloped roof's edge, say, cut at an angle so
// it meets the ridge/knee-wall correctly) looks like a perfectly straight
// line from directly above and never shows up there; it only reads as an
// angle when you look at the panel edge-on, from the side. Finding it means
// looking at the actual side-wall FACE normals, not the flattened footprint.
// A plain vertical side wall has a horizontal normal (n.y === 0); tilt that
// wall (bevel it) and the normal picks up a y-component whose magnitude IS
// the bevel angle (asin(n.y)) — top/bottom faces are excluded by the
// opposite extreme (|n.y| ~ 1), and near-zero is a plain square cut, not
// worth calling out.
function computeBevels(geo, q){
  const pos = geo.attributes.position, idx = geo.index;
  const triCount = idx ? idx.count/3 : pos.count/3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  const clusters = new Map(); // key: rounded normal -> accumulated area + area-weighted centroid
  for(let t=0;t<triCount;t++){
    const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
    a.fromBufferAttribute(pos, i0).applyQuaternion(q);
    b.fromBufferAttribute(pos, i1).applyQuaternion(q);
    c.fromBufferAttribute(pos, i2).applyQuaternion(q);
    e1.subVectors(b,a); e2.subVectors(c,a);
    n.crossVectors(e1,e2);
    const area = n.length()/2;
    if(area < 1e-9) continue;
    n.normalize();
    if(Math.abs(n.y) > 0.999 || Math.abs(n.y) < 0.01) continue;
    const key = Math.round(n.x*50) + ',' + Math.round(n.y*50) + ',' + Math.round(n.z*50);
    let entry = clusters.get(key);
    if(!entry){ entry = { area:0, normal:n.clone(), sx:0, sy:0, sz:0 }; clusters.set(key, entry); }
    const cx=(a.x+b.x+c.x)/3, cy=(a.y+b.y+c.y)/3, cz=(a.z+b.z+c.z)/3;
    entry.area += area;
    entry.sx += cx*area; entry.sy += cy*area; entry.sz += cz*area;
  }
  const bevels = [];
  for(const entry of clusters.values()){
    if(entry.area < 1e-6) continue; // ignore sliver/noise faces
    const nrm = entry.normal;
    const h = Math.hypot(nrm.x, nrm.z) || 1e-9;
    const deg = Math.asin(Math.max(-1,Math.min(1,nrm.y))) * 180/Math.PI;
    bevels.push({
      deg,
      horizN: new THREE.Vector3(nrm.x/h, 0, nrm.z/h),
      pos: new THREE.Vector3(entry.sx/entry.area, entry.sy/entry.area, entry.sz/entry.area)
    });
  }
  return bevels;
}

function flattenMesh(mesh){
  const geo = mesh.geometry;
  const q1 = new THREE.Quaternion().setFromUnitVectors(dominantNormal(geo), new THREE.Vector3(0,1,0));

  // q1 only pins the thickness axis upright; rotation ABOUT that axis is
  // still whatever the geometry's own local frame happened to be — fine for
  // a plain box (already axis-aligned either way), wrong for a genuinely
  // angled panel like the sloped roof's slant piece, whose longest actual
  // edge runs diagonally across two local axes, not along either one on its
  // own. Find that real cut direction from the flattened footprint's own
  // convex hull and add a second rotation, purely about the vertical axis,
  // aligning the hull's longest edge with world X — so the ruler reads the
  // number that's actually getting cut, not an artifact of whatever
  // rotation the mesh happened to already be sitting at.
  const posAttr = geo.attributes.position;
  const seen = new Set();
  const footprint = [];
  const v = new THREE.Vector3();
  for(let i=0;i<posAttr.count;i++){
    v.fromBufferAttribute(posAttr, i).applyQuaternion(q1);
    const key = Math.round(v.x*1000) + ',' + Math.round(v.z*1000); // dedup to ~1mm
    if(!seen.has(key)){ seen.add(key); footprint.push({x:v.x, y:v.z}); }
  }
  const hull = simplifyHull(convexHull(footprint));
  let longest = { d2: -1, a: hull[0], b: hull[0] };
  for(let i=0;i<hull.length;i++){
    const a = hull[i], b = hull[(i+1)%hull.length];
    const d2 = (b.x-a.x)*(b.x-a.x) + (b.y-a.y)*(b.y-a.y);
    if(d2 > longest.d2) longest = { d2, a, b };
  }
  const angle = Math.atan2(longest.b.y-longest.a.y, longest.b.x-longest.a.x);
  const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), -angle);
  const q = q2.multiply(q1);

  // Any hull corner that isn't a plain 90° turn is exactly the kind of cut
  // that needs the actual angle called out, not just a length — corner
  // angles are invariant under rotation, so these are computed straight
  // from the hull before q2's alignment; only their positions (the corner
  // itself, and the small arc marking it) need that same alignment (and
  // the later corner-at-origin shift) applied.
  const cos2 = Math.cos(-angle), sin2 = Math.sin(-angle);
  const rotate2 = (x,y) => ({ x: x*cos2 - y*sin2, y: x*sin2 + y*cos2 });
  const angles = [];
  const arcSegments2D = []; // raw q1-space points per corner, rotated+collected below
  for(let i=0;i<hull.length;i++){
    const prev = hull[(i-1+hull.length)%hull.length], p = hull[i], next = hull[(i+1)%hull.length];
    const v1x = prev.x-p.x, v1y = prev.y-p.y, v2x = next.x-p.x, v2y = next.y-p.y;
    const len1 = Math.hypot(v1x,v1y) || 1, len2 = Math.hypot(v2x,v2y) || 1;
    const cosA = Math.max(-1, Math.min(1, (v1x*v2x+v1y*v2y)/(len1*len2)));
    const deg = Math.acos(cosA) * 180/Math.PI;
    // A plain square corner needs no callout, and near-180° isn't a real
    // corner at all — just a collinear hull point sitting along what's
    // actually one straight edge (rounding noise in the hull, or a
    // triangulation vertex that happened to survive footprint dedup).
    if(Math.abs(deg-90) < 0.5 || deg > 179) continue;

    // Small arc from one edge direction to the other, radius scaled to the
    // shorter adjacent edge so it never overruns a small panel.
    const radius = Math.min(len1, len2) * 0.25;
    const a1 = Math.atan2(v1y, v1x), a2raw = Math.atan2(v2y, v2x);
    let delta = a2raw - a1;
    while(delta > Math.PI) delta -= 2*Math.PI;
    while(delta < -Math.PI) delta += 2*Math.PI;
    const segs = 10, arcPts = [];
    for(let s=0;s<segs;s++){
      const t0 = a1 + delta*(s/segs), t1 = a1 + delta*((s+1)/segs);
      arcPts.push(
        rotate2(p.x + Math.cos(t0)*radius, p.y + Math.sin(t0)*radius),
        rotate2(p.x + Math.cos(t1)*radius, p.y + Math.sin(t1)*radius),
      );
    }
    arcSegments2D.push(...arcPts);

    // Label anchor a little further out than the arc itself, along its
    // own bisector, so the degree text doesn't overlap the corner.
    const midAngle = a1 + delta/2;
    const labelR = radius * 1.8;
    const lp = rotate2(p.x + Math.cos(midAngle)*labelR, p.y + Math.sin(midAngle)*labelR);
    angles.push({ x: lp.x, z: lp.y, text: `${deg.toFixed(1)}°`, cls: 'angle-label' });
  }

  // The width/depth rulers only cover the bounding box — real for a plain
  // rectangle, but on a shape like this one (a trapezoid, a mitered corner)
  // the actual cut edges running diagonally through that box have their own
  // length, not derivable from width/depth without doing the trig yourself.
  // An axis-aligned edge is only redundant with those rulers if it ALSO
  // spans the piece's full extent on that axis — a stepped/notched profile
  // can have a short axis-aligned edge (a partial run, not the full width or
  // depth) whose own length isn't readable off either ruler at all, so
  // alignment alone isn't enough to skip it; it has to actually match the
  // corresponding ruler's length too. That comparison has to run in the SAME
  // (post-q2) frame the width/depth rulers themselves use, not the raw
  // q1-space hull — a panel that's already installed at a diagonal in the
  // room (e.g. a mitered corner socket run) can have edges that are
  // perfectly axis-aligned in the final, longest-edge-aligned frame while
  // looking diagonal in q1-space alone, which would otherwise flag its own
  // long edges as spurious "diagonal" duplicates of the width/depth numbers.
  const hullQ = hull.map(p => rotate2(p.x, p.y));
  const hullXs = hullQ.map(p => p.x), hullYs = hullQ.map(p => p.y);
  const totalW = Math.max(...hullXs) - Math.min(...hullXs);
  const totalD = Math.max(...hullYs) - Math.min(...hullYs);
  const edgeLengths = [];
  const edgeRulerPts2D = [];
  const hullCx = hullQ.reduce((s,p) => s+p.x, 0) / hullQ.length;
  const hullCy = hullQ.reduce((s,p) => s+p.y, 0) / hullQ.length;
  for(let i=0;i<hullQ.length;i++){
    const a = hullQ[i], b = hullQ[(i+1)%hullQ.length];
    const dx = b.x-a.x, dy = b.y-a.y;
    const len = Math.hypot(dx,dy);
    if(len < 1e-6) continue;
    const isHorizontal = Math.abs(dy) < 1e-4, isVertical = Math.abs(dx) < 1e-4;
    if(isHorizontal && Math.abs(len-totalW) < 1e-4) continue;
    if(isVertical && Math.abs(len-totalD) < 1e-4) continue;
    const ux = dx/len, uy = dy/len;
    let nx = -uy, ny = ux; // perpendicular candidate — flipped below to point outward
    const mx = (a.x+b.x)/2, my = (a.y+b.y)/2;
    if((mx-hullCx)*nx + (my-hullCy)*ny < 0){ nx = -nx; ny = -ny; }
    const off = Math.max(len*0.12, 0.01);
    const tick = off*0.4;
    const p0 = { x: a.x + nx*off, y: a.y + ny*off };
    const p1 = { x: b.x + nx*off, y: b.y + ny*off };
    const segPts2D = [
      { x: p0.x - nx*tick, y: p0.y - ny*tick }, { x: p0.x + nx*tick, y: p0.y + ny*tick },
      p0, p1,
      { x: p1.x - nx*tick, y: p1.y - ny*tick }, { x: p1.x + nx*tick, y: p1.y + ny*tick }
    ];
    for(const pt of segPts2D) edgeRulerPts2D.push(pt);
    const lm = { x: (p0.x+p1.x)/2 + nx*off*0.8, y: (p0.y+p1.y)/2 + ny*off*0.8 };
    edgeLengths.push({ x: lm.x, z: lm.y, text: `${Math.round(len*1000)} mm`, cls: 'angle-label' });
  }

  const mat = mesh.material.clone();
  mat.transparent = false;
  mat.opacity = 1;
  const clone = new THREE.Mesh(geo, mat);
  clone.quaternion.copy(q);

  const edges = new THREE.EdgesGeometry(geo);
  const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color:0x0D1214, linewidth:1 }));
  line.quaternion.copy(q);

  const holder = new THREE.Group();
  holder.add(clone, line);

  const bounds = transformedBounds(geo, q);

  // Side-view bevel arcs: swept in the vertical plane spanned by (horizN, up)
  // rather than the flat XZ plane the corner arcs above use — that plane is
  // exactly what a builder sees looking at the panel's edge from the side.
  const thicknessSize = bounds.max.y - bounds.min.y;
  const bevelRadius = Math.max(thicknessSize * 0.9, 0.006);
  const bevels = computeBevels(geo, q);
  const bevelArcPts = [];
  const bevelLabels = [];
  for(const bv of bevels){
    const sign = bv.deg >= 0 ? 1 : -1;
    const theta = Math.abs(bv.deg) * Math.PI/180;
    const u = bv.horizN.clone().multiplyScalar(-sign);
    const dirAt = t => new THREE.Vector3(0,1,0).multiplyScalar(Math.cos(t*theta)).addScaledVector(u, Math.sin(t*theta));
    const segs = 10;
    for(let s=0;s<segs;s++){
      const p0 = bv.pos.clone().addScaledVector(dirAt(s/segs), bevelRadius);
      const p1 = bv.pos.clone().addScaledVector(dirAt((s+1)/segs), bevelRadius);
      bevelArcPts.push(p0.x,p0.y,p0.z, p1.x,p1.y,p1.z);
    }
    const labelPos = bv.pos.clone().addScaledVector(dirAt(0.5), bevelRadius*1.9);
    bevelLabels.push({ pos: labelPos, text: `${Math.abs(bv.deg).toFixed(1)}°`, cls: 'bevel-label' });
  }

  // The arcs are CHILDREN of holder, which itself gets shifted by
  // -bounds.min below — so they need RAW (pre-shift) coordinates, same
  // frame as clone/line, or they'd be shifted twice.
  if(arcSegments2D.length){
    const arcPts = [];
    for(const p of arcSegments2D) arcPts.push(p.x, bounds.max.y, p.y);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(arcPts, 3));
    holder.add(new THREE.LineSegments(arcGeo, new THREE.LineBasicMaterial({ color: 0xE8C468 })));
  }
  if(edgeRulerPts2D.length){
    const rulerPts = [];
    for(const p of edgeRulerPts2D) rulerPts.push(p.x, bounds.max.y, p.y);
    const rulerGeo = new THREE.BufferGeometry();
    rulerGeo.setAttribute('position', new THREE.Float32BufferAttribute(rulerPts, 3));
    holder.add(new THREE.LineSegments(rulerGeo, new THREE.LineBasicMaterial({ color: 0xE8C468 })));
  }
  if(bevelArcPts.length){
    const bevelGeo = new THREE.BufferGeometry();
    bevelGeo.setAttribute('position', new THREE.Float32BufferAttribute(bevelArcPts, 3));
    // Distinct color from the top-view miter arcs (amber) — these answer a
    // different question (saw bevel setting, not in-plane cut angle) and
    // can, in principle, both appear on the same panel.
    holder.add(new THREE.LineSegments(bevelGeo, new THREE.LineBasicMaterial({ color: 0x7EC8E3 })));
  }

  holder.position.sub(bounds.min); // corner at the origin, resting on the grid
  holder.updateMatrixWorld(true);

  // callouts are NOT holder children (they're plain world-space anchors for
  // the HTML overlay, projected fresh each frame) — these DO need the shift
  // applied explicitly, unlike the arcs/rulers above.
  const size = new THREE.Vector3().subVectors(bounds.max, bounds.min);
  const callouts = angles.map(a => ({
    pos: new THREE.Vector3(a.x - bounds.min.x, size.y, a.z - bounds.min.z),
    text: a.text, cls: a.cls
  }));
  for(const bl of bevelLabels){
    callouts.push({ pos: bl.pos.clone().sub(bounds.min), text: bl.text, cls: bl.cls });
  }
  for(const el of edgeLengths){
    callouts.push({ pos: new THREE.Vector3(el.x - bounds.min.x, size.y, el.z - bounds.min.z), text: el.text, cls: el.cls });
  }
  return { group: holder, width: size.x, depth: size.z, thickness: size.y, callouts };
}

// Two simple architectural-style dimension lines (a run with a small
// perpendicular tick at each end) just outside the flattened piece's own
// footprint — width along Z=-off, depth along X=-off. Returns their
// midpoints too, so the caller can project them to screen space each frame
// for the mm labels (see updateDimLabels()).
function buildDimensionLines(width, depth, thickness){
  const off = Math.max(width, depth) * 0.06 + 0.006;
  const tick = off * 0.5;
  const mat = new THREE.LineBasicMaterial({ color: 0xE8C468 });
  const g = new THREE.Group();

  const wPts = [ 0,0.001,-off-tick, 0,0.001,-off+tick,  0,0.001,-off, width,0.001,-off,  width,0.001,-off-tick, width,0.001,-off+tick ];
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPts, 3));
  g.add(new THREE.LineSegments(wGeo, mat));

  const dPts = [ -off-tick,0.001,0, -off+tick,0.001,0,  -off,0.001,0, -off,0.001,depth,  -off-tick,0.001,depth, -off+tick,0.001,depth ];
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPts, 3));
  g.add(new THREE.LineSegments(dGeo, mat));

  // Thickness run — vertical, in the same offset corner both horizontal runs
  // approach (-off,-off) rather than right on the panel's own edge, so it
  // reads as its own ruler instead of overlapping the panel outline. Ticks
  // run along X (not Y, which would be parallel to the line itself).
  const tPts = [ -off-tick,0,-off, -off+tick,0,-off,  -off,0,-off, -off,thickness,-off,  -off-tick,thickness,-off, -off+tick,thickness,-off ];
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPts, 3));
  g.add(new THREE.LineSegments(tGeo, mat));

  return {
    group: g,
    wMid: new THREE.Vector3(width/2, 0, -off),
    dMid: new THREE.Vector3(-off, 0, depth/2),
    tMid: new THREE.Vector3(-off, thickness/2, -off)
  };
}

// Set whenever isolating with a found match, cleared otherwise — animate()
// reads this each frame to keep the mm labels pinned to the dimension
// lines' own screen position as the user orbits.
let activeDims = null; // { width, depth, wMid, dMid } — world-space, meters

function rebuildScene(params, result){
  scene.remove(group);
  group = new THREE.Group();
  scene.remove(socketGroup);
  socketGroup = new THREE.Group();
  scene.remove(isolateOverlay);
  isolateOverlay = new THREE.Group();

  const addBox = makeAddBox(group);
  const addPolygon = makeAddPolygon(group);
  const addPolygonSide = makeAddPolygonSide(group);

  activeShape.render(group, params, result, { mm, addBox, addPolygon, addPolygonSide, woodMat, glassMat, trackMat, flagMat });
  const socketLift = renderSocket(params, activeShape.footprint(params), activeShape.ringOptions?.(params),
    { mm, addPolygon: makeAddPolygon(socketGroup), woodMat, flagMat });

  // box is built centered on y=0; lift it above the socket (if any) so its
  // bottom rests on top of the socket instead of piercing through the grid
  const W = mm(params.width), H = mm(params.height), D = mm(params.depth);
  group.position.y = H/2 + socketLift;
  scene.add(group);
  scene.add(socketGroup); // stays at floor level regardless of the shape's lift

  // frame camera roughly to size — but not if the user has already grabbed
  // the view themselves; clipping planes and zoom limits still need to
  // track scale either way. When a single part is isolated, don't frame on
  // its installed position at all — flatten a clone into isolateOverlay
  // (see flattenMesh()) and frame on THAT instead, same isometric ratios
  // (1.1 / 0.85 / 1.35), padded a bit so the dimension lines fit in shot.
  const totalH = H + socketLift;
  const maxDim = Math.max(W,totalH,D);
  let frameCenter = new THREE.Vector3(0, totalH/2, 0);
  let frameDim = maxDim;
  activeDims = null;
  if(isolatedPart){
    group.updateMatrixWorld(true);
    socketGroup.updateMatrixWorld(true);
    let match = null;
    outer: for(const g of [group, socketGroup]){
      for(const obj of g.children){
        if(obj.isMesh && (starStripped(obj.name) === isolatedPart || baseName(obj.name) === isolatedPart)){
          match = obj; break outer;
        }
      }
    }
    if(match){
      const flat = flattenMesh(match);
      isolateOverlay.add(flat.group);
      const dims = buildDimensionLines(flat.width, flat.depth, flat.thickness);
      isolateOverlay.add(dims.group);
      activeDims = { width: flat.width, depth: flat.depth, thickness: flat.thickness, wMid: dims.wMid, dMid: dims.dMid, tMid: dims.tMid, callouts: flat.callouts };
      // flat.group already sits with its own corner at the origin, so its
      // center is just half its own footprint — cheaper and more accurate
      // than Box3().setFromObject here too (same looseness issue as
      // flattenMesh's own bounds, just less consequential for framing).
      frameCenter = new THREE.Vector3(flat.width/2, 0, flat.depth/2);
      frameDim = Math.max(flat.width, flat.depth, 0.01) * 1.5;
    }
  }
  scene.add(isolateOverlay);
  if(!viewLocked){
    controls.target.copy(frameCenter);
    camera.position.set(frameCenter.x + frameDim*1.1, frameCenter.y + frameDim*0.85, frameCenter.z + frameDim*1.35);
  }
  camera.near = frameDim/100; camera.far = frameDim*50;
  camera.updateProjectionMatrix();
  // Without these, a single large scroll delta (common on trackpads, which
  // report one gesture as a big accumulated deltaY rather than one "notch")
  // can dolly the camera to near-zero distance from the target in one go —
  // effectively inside the geometry, near-clipped to a blank/black view with
  // no gradual way back out. Clamping to a sane range relative to the
  // object's own size keeps zoom recoverable either direction.
  controls.minDistance = frameDim*0.35;
  controls.maxDistance = frameDim*6;
}

// Re-frames the camera to the current shape, as if freshly loaded — the way
// back if orbiting/zooming ever leaves the view somewhere the geometry
// can't be found again.
function resetView(){
  viewLocked = false;
  if(lastParams) rebuildScene(lastParams, lastResult);
  controls.update();
}

function resize(){
  const w = wrap.clientWidth, h = wrap.clientHeight;
  camera.aspect = w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
}
window.addEventListener('resize', resize);

// Callout labels (corner angles, side-view bevel angles, and diagonal-edge
// lengths) are variable in count — zero on a plain rectangle, more on a
// heavily-cut piece — unlike the three fixed w/d/t rulers. A small pool of
// reusable DOM elements, grown on demand and trimmed back (hidden, not
// removed, so re-isolating doesn't keep re-creating them) when a piece needs
// fewer than the previous one.
const calloutLabelPool = [];
function getCalloutLabelEl(i){
  while(calloutLabelPool.length <= i){
    const el = document.createElement('div');
    el.className = 'dim-label';
    wrap.appendChild(el);
    calloutLabelPool.push(el);
  }
  return calloutLabelPool[i];
}

// Keeps the mm/degree labels pinned to their own on-screen position as the
// user orbits/zooms — plain HTML overlay (not a THREE sprite/label),
// positioned each frame by projecting the 3D anchor through the current
// camera. Cheap no-op (a handful of style writes at most) when nothing is
// isolated, which is the common case.
function updateDimLabels(){
  const lx = $('dimLabelX'), lz = $('dimLabelZ'), ly = $('dimLabelY');
  if(!activeDims){
    lx.classList.remove('visible');
    lz.classList.remove('visible');
    ly.classList.remove('visible');
    for(const el of calloutLabelPool) el.classList.remove('visible');
    return;
  }
  const rect = wrap.getBoundingClientRect();
  const toScreen = v => {
    const p = v.clone().project(camera);
    return { x: (p.x*0.5+0.5)*rect.width, y: (-p.y*0.5+0.5)*rect.height };
  };
  const px = toScreen(activeDims.wMid), pz = toScreen(activeDims.dMid), py = toScreen(activeDims.tMid);
  lx.textContent = `${Math.round(activeDims.width*1000)} mm`;
  lx.style.left = px.x+'px'; lx.style.top = px.y+'px'; lx.classList.add('visible');
  lz.textContent = `${Math.round(activeDims.depth*1000)} mm`;
  lz.style.left = pz.x+'px'; lz.style.top = pz.y+'px'; lz.classList.add('visible');
  ly.textContent = `${Math.round(activeDims.thickness*1000)} mm`;
  ly.style.left = py.x+'px'; ly.style.top = py.y+'px'; ly.classList.add('visible');

  const callouts = activeDims.callouts || [];
  for(let i=0;i<callouts.length;i++){
    const el = getCalloutLabelEl(i);
    const p = toScreen(callouts[i].pos);
    el.textContent = callouts[i].text;
    el.className = `dim-label ${callouts[i].cls}`;
    el.style.left = p.x+'px'; el.style.top = p.y+'px'; el.classList.add('visible');
  }
  for(let i=callouts.length;i<calloutLabelPool.length;i++) calloutLabelPool[i].classList.remove('visible');
}

function animate(){
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
  updateDimLabels();
}
animate();

// ---------- simple hash for the "proof" footer ----------
function hashStr(str){
  let h = 0;
  for(let i=0;i<str.length;i++){
    h = (Math.imul(31,h) + str.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(16).padStart(8,'0');
}

// ---------- render UI from state ----------
// Currency itself stays fixed (CHF is what the entered rates actually mean —
// showing a different symbol without a real, live exchange rate would just
// be wrong, and fetching one would mean an external API call this project
// deliberately doesn't make). Number formatting (decimal/thousands
// separators) follows the visitor's own browser locale automatically —
// `undefined` here means "whatever this browser's default locale is."
const currency = n => n.toLocaleString(undefined, { style:'currency', currency:'CHF', maximumFractionDigits:2 });

// Bump alongside the matching git tag on each release — shown in the
// receipt footer so a bug report or an old bookmarked link can be tied
// back to the code that produced it.
const APP_VERSION = '1.1.0';

// Shared with buildMarkdown()'s starredNote below — previously this
// explanation only existed in the exported .md, so the "*" sitting on a
// live cut-list row (before anyone's exported anything) had no explanation
// anywhere in the app itself.
const STARRED_EXPLANATION = "this piece's far end isn't square. The length shown is the longer, straight-cut dimension (safe to order — you can always remove material, not add it back); the actual angle at that end needs to be checked against the corner panel and cut or filed to fit.";

// The HTML min/max attributes on these inputs (e.g. width's min="100") are
// only ever a browser display hint — nothing stops a value like "-500" from
// being typed, read via .value, and fed straight into geometry, producing
// nonsense (negative-width panels, near-zero panels, a garbage price) rather
// than an error. Clamping here, at the one place raw input values actually
// become params, enforces what those attributes already claim to promise —
// reusing them instead of duplicating the same numbers as literals.
function numVal(el){
  const v = +el.value;
  const min = el.min !== '' ? +el.min : -Infinity;
  const max = el.max !== '' ? +el.max : Infinity;
  return Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
}

function currentParams(){
  return {
    width: numVal(inputs.width),
    height: numVal(inputs.height),
    depth: numVal(inputs.depth),
    thickness: numVal(inputs.thickness),
    sideX: numVal(inputs.sideX),
    sideZ: numVal(inputs.sideZ),
    kneeHeight: numVal(inputs.kneeHeight),
    flatDepth: numVal(inputs.flatDepth),
    frontGlass: inputs.frontGlass.checked,
    vent: inputs.vent.checked,
    ventHeight: numVal(inputs.ventHeight),
    kick: inputs.kick.checked,
    kickHeight: numVal(inputs.kickHeight),
    kickGlass: inputs.kickGlass.checked,
    channelGlass: inputs.channelGlass.checked,
    channelDepth: numVal(inputs.channelDepth),
    glassOverlap: numVal(inputs.glassOverlap),
    socket: inputs.socket.checked,
    socketHeight: numVal(inputs.socketHeight),
    socketInset: numVal(inputs.socketInset),
    socketSkipBack: inputs.socketSkipBack.checked,
    square90: inputs.square90.checked,
    insertFromTop: inputs.insertFromTop.checked,
    rateWood: numVal(inputs.rateWood),
    rateGlass: numVal(inputs.rateGlass)
  };
}

let lastParams = null, lastResult = null;

function refresh(){
  const params = currentParams();
  const result = activeShape.compute(params);
  const socket = computeSocket(params, activeShape.footprint(params), activeShape.ringOptions?.(params));
  result.parts = [...result.parts, ...socket.parts];
  result.woodArea += socket.woodArea;
  result.woodCost += socket.woodCost;
  result.total += socket.woodCost;
  lastParams = params; lastResult = result;

  const channelActive = params.frontGlass && params.channelGlass;
  $('channelDepthField').style.opacity = channelActive ? '1' : '0.4';
  inputs.channelDepth.disabled = !channelActive;
  inputs.channelGlass.disabled = !params.frontGlass;

  $('glassOverlapField').style.opacity = params.frontGlass ? '1' : '0.4';
  inputs.glassOverlap.disabled = !params.frontGlass;

  $('socketHeightField').style.opacity = params.socket ? '1' : '0.4';
  inputs.socketHeight.disabled = !params.socket;
  $('socketInsetField').style.opacity = params.socket ? '1' : '0.4';
  inputs.socketInset.disabled = !params.socket;
  $('socketSkipBackRow').style.opacity = params.socket ? '1' : '0.4';
  inputs.socketSkipBack.disabled = !params.socket;

  $('insertFromTopRow').style.opacity = params.square90 ? '1' : '0.4';
  inputs.insertFromTop.disabled = !params.square90;

  const kickActive = params.frontGlass && params.kick;
  $('kickHeightField').style.opacity = kickActive ? '1' : '0.4';
  inputs.kickHeight.disabled = !kickActive;
  inputs.kick.disabled = !params.frontGlass;
  inputs.kickGlass.disabled = !kickActive;

  const ventActive = params.frontGlass && params.vent;
  $('ventHeightField').style.opacity = ventActive ? '1' : '0.4';
  inputs.ventHeight.disabled = !ventActive;
  inputs.vent.disabled = !params.frontGlass;

  // cut list table
  const body = $('cutlistBody');
  body.innerHTML = '';
  const isoButtons = []; // {btn, base} — only one can be .active at a time
  for(const p of result.parts){
    const tr = document.createElement('tr');
    const dims = p.kind === 'length' ? `${Math.round(p.w)} mm run`
      : p.kind === 'area' ? `${p.area.toFixed(2)} m²`
      : `${Math.round(p.w)} × ${Math.round(p.h)}`;
    tr.innerHTML = `
      <td class="part"><span class="swatch ${p.material}"></span>${p.name}</td>
      <td class="dims">${dims}</td>
      <td class="qty">×${p.qty}</td>
      <td class="vis"><button class="vis-btn" type="button" title="Toggle translucent">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3">
          <path d="M1 8 Q8 2 15 8 Q8 14 1 8 Z"/>
          <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none"/>
        </svg>
      </button></td>
      <td class="iso"><button class="iso-btn" type="button" title="Lay this piece flat with its own cut dimensions">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3">
          <circle cx="8" cy="8" r="6.3"/>
          <line x1="8" y1="7" x2="8" y2="11.3"/>
          <circle cx="8" cy="4.8" r="0.9" fill="currentColor" stroke="none"/>
        </svg>
      </button></td>`;
    const base = partIdentity(p);
    const visBtn = tr.querySelector('.vis-btn');
    visBtn.classList.toggle('active', ghostedParts.has(base));
    visBtn.addEventListener('click', () => {
      if(ghostedParts.has(base)) ghostedParts.delete(base); else ghostedParts.add(base);
      visBtn.classList.toggle('active', ghostedParts.has(base));
      if(lastParams) rebuildScene(lastParams, lastResult);
    });
    const isoBtn = tr.querySelector('.iso-btn');
    isoBtn.classList.toggle('active', isolatedPart === base);
    isoButtons.push({ btn: isoBtn, base });
    isoBtn.addEventListener('click', () => {
      isolatedPart = (isolatedPart === base) ? null : base;
      for(const entry of isoButtons) entry.btn.classList.toggle('active', entry.base === isolatedPart);
      viewLocked = false; // isolating is a deliberate "look at just this" action, always re-frame
      if(lastParams) rebuildScene(lastParams, lastResult);
    });
    body.appendChild(tr);
  }

  $('priceOut').textContent = currency(result.total);
  $('totalOut').textContent = currency(result.total);

  $('fitWarning').style.display = result.invalid ? 'block' : 'none';

  const hasStarred = result.parts.some(p => p.name.endsWith(' *'));
  $('starredLegend').innerHTML = hasStarred
    ? `<div class="legend-swatches"><span class="swatch wood"></span>normal<span class="swatch flagged"></span>flagged, needs a closer look (*)</div><b>*</b> — ${STARRED_EXPLANATION}`
    : '';
  $('starredLegend').classList.toggle('visible', hasStarred);

  const ts = new Date().toISOString();
  const dataStr = JSON.stringify(params) + '|' + result.total.toFixed(2);
  const hash = hashStr(dataStr);
  $('hashOut').textContent = '#' + hash;
  $('receiptMeta').innerHTML =
    `<b>wood</b> ${result.woodArea.toFixed(2)} m² · <b>glass</b> ${result.glassArea.toFixed(2)} m²<br>
     <b>calculated</b> ${ts.slice(0,19).replace('T',' ')} UTC<br>
     <b>ref</b> #${hash} — recompute to verify<br>
     <b>terra-scale</b> v${APP_VERSION}<br>
     no cookies were harmed (we don't have any)`;

  rebuildScene(params, result);
  syncURL();
}

Object.values(inputs).forEach(el => el.addEventListener('input', refresh));

// ---------- export .md ----------
function buildMarkdown(params, result, hash){
  const rows = result.parts.map(p => {
    const dims = p.kind === 'length' ? `${Math.round(p.w)} mm run`
      : p.kind === 'area' ? `${p.area.toFixed(2)} m²`
      : `${Math.round(p.w)} × ${Math.round(p.h)} mm`;
    return `| ${p.name} | ${dims} | ${p.qty} | ${p.material} |`;
  }).join('\n');

  const hardwareNote = params.frontGlass && params.channelGlass
    ? `\n> Glass pane assumes a ${params.channelDepth}mm channel/track insertion depth on every side. Confirm against your actual track hardware before ordering — this figure is a placeholder, not a spec from a specific product.\n`
    : '';
  const overlapNote = params.frontGlass
    ? `\n> Front glass is two sliding panes overlapping by ${params.glassOverlap}mm in the middle, not one fixed pane — that overlap is real material, already counted in both panes' width above.\n`
    : '';
  const cornerNote = activeShape.id === 'corner'
    ? `\n> Corner cut is ${result.angleFromFront.toFixed(1)}° off the front wall / ${result.angleFromRight.toFixed(1)}° off the side wall. The joint where the corner panel meets the front-infill and side panels isn't mitered here — that angle-cutting is on whoever builds it (see the module notes if you're curious why).\n`
    : '';
  const starredNote = result.parts.some(p => p.name.endsWith(' *'))
    ? `\n> **\\*** — ${STARRED_EXPLANATION} The 3D preview shows the fitted result, not this straight-cut blank.\n`
    : '';

  return `---
shape: ${activeShape.id}
width: ${params.width}
height: ${params.height}
depth: ${params.depth}
thickness: ${params.thickness}
side_x: ${params.sideX}
side_z: ${params.sideZ}
knee_height: ${params.kneeHeight}
flat_depth: ${params.flatDepth}
front_glass: ${params.frontGlass}
vent: ${params.vent}
vent_height: ${params.ventHeight}
kick: ${params.kick}
kick_height: ${params.kickHeight}
kick_glass: ${params.kickGlass}
channel_glass: ${params.channelGlass}
channel_depth: ${params.channelDepth}
glass_overlap: ${params.glassOverlap}
socket: ${params.socket}
socket_height: ${params.socketHeight}
socket_inset: ${params.socketInset}
socket_skip_back: ${params.socketSkipBack}
square_90: ${params.square90}
insert_from_top: ${params.insertFromTop}
rate_wood: ${params.rateWood}
rate_glass: ${params.rateGlass}
ref: ${hash}
generated: ${new Date().toISOString()}
---

# terra-scale cut sheet

**Shape:** ${activeShape.label} · ${params.width} × ${params.height} × ${params.depth} mm, ${params.thickness} mm panels

## Cut list

| Part | Dimensions | Qty | Material |
|---|---|---|---|
${rows}
${hardwareNote}${overlapNote}${cornerNote}${starredNote}
## Cost estimate

- Wood: ${result.woodArea.toFixed(2)} m² × CHF ${params.rateWood}/m² = ${currency(result.woodCost)}
- Glass: ${result.glassArea.toFixed(2)} m² × CHF ${params.rateGlass}/m² = ${currency(result.glassCost)}
- Hardware (channel track, screws, etc.): not priced yet — check with your supplier
- **Total (materials only): ${currency(result.total)}**

## Assembly order

${activeShape.id === 'corner'
  ? '1. Attach both side panels (left, and the shortened right) to the bottom panel.\n2. Attach the back panel and the front infill panel.\n3. Attach the top panel.\n4. Fit the corner panel (glass or wood) last.'
  : '1. Attach both side panels to the bottom panel.\n2. Attach the back panel.\n3. Attach the top panel.\n4. Fit the front (glass or panel) last.'}

---
Reference ${hash} — this file was generated by terra-scale from the parameters above.
Re-importing this file restores the exact same design. Recompute the reference
from the parameters to confirm this file wasn't edited by hand after export.
Calculated locally in your browser — terra-scale never received or stored this data.
`;
}

$('resetViewBtn').addEventListener('click', resetView);

$('exportBtn').addEventListener('click', () => {
  const hash = $('hashOut').textContent.replace('#','');
  const md = buildMarkdown(lastParams, lastResult, hash);
  const blob = new Blob([md], { type:'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `terra-scale-${activeShape.id}-${lastParams.width}x${lastParams.height}x${lastParams.depth}.md`;
  a.click();
});

// ---------- export 3D model (.obj), for CAD tools like FreeCAD ----------
// Each panel is a separately named object in the file (see the `name` args
// threaded through addBox/addPolygon/addPolygonSide) so it imports as
// individually-selectable, individually-labeled objects — not one fused
// blob — which is what actually matters once you're placing screws or
// checking machine clearances against a specific piece.
//
// Exported in millimeters, not the scene's native meters: FreeCAD's default
// document unit is mm, and a 0.1-unit panel importing as 0.1mm instead of
// 100mm would be a very confusing first impression.
//
// The wireframe edge overlays (LineSegments) are kept in the export, not
// just the mesh faces — OBJExporter writes them as real `l` (line) entries
// per panel (named "<panel> (edges)"), which is what actually makes corners
// and seams legible once you're looking at flat-shaded faces in a CAD
// viewport instead of the web app's own lit, angled view.
$('exportObjBtn').addEventListener('click', () => {
  const exportRoot = new THREE.Group();
  for(const src of [group, socketGroup]) exportRoot.add(src.clone(true));
  exportRoot.scale.setScalar(1000); // meters -> millimeters
  exportRoot.updateMatrixWorld(true);

  // The ghost-visibility toggle is a live-inspection aid only, not a real
  // design property — a ghosted mesh's material is a faded clone of the
  // canonical one, and its edge-line overlay is hidden. Reset both back to
  // the real, solid, canonical material/full visibility for the export so
  // toggling something transparent for debugging never leaks into the file.
  const canonicalByName = { Wood: woodMat, Glass: glassMat, Hardware: trackMat, NeedsAngleCut: flagMat };
  exportRoot.traverse(obj => {
    if(obj.isMesh && canonicalByName[obj.material?.name]) obj.material = canonicalByName[obj.material.name];
    obj.visible = true;
  });

  // Collect the distinct materials actually in use (by name) and write a
  // matching .mtl — plain diffuse color plus opacity, nothing fancy, just
  // enough for wood/glass/hardware to read as visually distinct in the CAD
  // tool instead of one flat gray. OBJExporter itself only ever writes the
  // `usemtl <name>` reference lines; it has no notion of a sibling .mtl
  // file, so that file — and the `mtllib` line pointing to it — has to be
  // built here.
  const materials = new Map();
  exportRoot.traverse(obj => { if(obj.isMesh && obj.material?.name) materials.set(obj.material.name, obj.material); });
  const mtl = [...materials.values()].map(mat => {
    const c = mat.color;
    return `newmtl ${mat.name}\nKd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}\nd ${(mat.opacity ?? 1).toFixed(2)}\nillum 1\n`;
  }).join('\n');

  const baseName = `terra-scale-${activeShape.id}-${lastParams.width}x${lastParams.height}x${lastParams.depth}`;
  const text = `mtllib ${baseName}.mtl\n` + new OBJExporter().parse(exportRoot);

  const download = (content, type, filename) => {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };
  download(text, 'text/plain', `${baseName}.obj`);
  download(mtl, 'text/plain', `${baseName}.mtl`);
});

$('copyBtn').addEventListener('click', async () => {
  await navigator.clipboard.writeText(location.href);
  const flag = $('copiedFlag');
  flag.textContent = 'link copied';
  setTimeout(()=> flag.textContent = '', 1600);
});

// ---------- import .md ----------
$('importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const text = reader.result;
    const fm = text.match(/^---\n([\s\S]*?)\n---/);
    if(!fm){ alert('Could not find design data in this file.'); return; }
    const lines = fm[1].split('\n');
    const data = {};
    for(const line of lines){
      const idx = line.indexOf(':');
      if(idx === -1) continue;
      const key = line.slice(0,idx).trim();
      const val = line.slice(idx+1).trim();
      data[key] = val;
    }
    if(data.shape) setShape(data.shape);
    if(data.width) inputs.width.value = data.width;
    if(data.height) inputs.height.value = data.height;
    if(data.depth) inputs.depth.value = data.depth;
    if(data.thickness) inputs.thickness.value = data.thickness;
    if(data.side_x) inputs.sideX.value = data.side_x;
    if(data.side_z) inputs.sideZ.value = data.side_z;
    if(data.knee_height) inputs.kneeHeight.value = data.knee_height;
    if(data.flat_depth) inputs.flatDepth.value = data.flat_depth;
    if(data.front_glass) inputs.frontGlass.checked = data.front_glass === 'true';
    if(data.vent) inputs.vent.checked = data.vent === 'true';
    if(data.vent_height) inputs.ventHeight.value = data.vent_height;
    if(data.kick) inputs.kick.checked = data.kick === 'true';
    if(data.kick_height) inputs.kickHeight.value = data.kick_height;
    if(data.kick_glass) inputs.kickGlass.checked = data.kick_glass === 'true';
    if(data.channel_glass) inputs.channelGlass.checked = data.channel_glass === 'true';
    if(data.channel_depth) inputs.channelDepth.value = data.channel_depth;
    if(data.glass_overlap) inputs.glassOverlap.value = data.glass_overlap;
    if(data.socket) inputs.socket.checked = data.socket === 'true';
    if(data.socket_height) inputs.socketHeight.value = data.socket_height;
    if(data.socket_inset) inputs.socketInset.value = data.socket_inset;
    if(data.socket_skip_back) inputs.socketSkipBack.checked = data.socket_skip_back === 'true';
    if(data.square_90) inputs.square90.checked = data.square_90 === 'true';
    if(data.insert_from_top) inputs.insertFromTop.checked = data.insert_from_top === 'true';
    if(data.rate_wood) inputs.rateWood.value = data.rate_wood;
    if(data.rate_glass) inputs.rateGlass.value = data.rate_glass;
    refresh();
  };
  reader.readAsText(file);
});

if(!canSyncURL){
  $('url-hint').textContent = 'preview mode — open the downloaded file directly for bookmarkable links';
}

// initial paint
setTimeout(()=>{ resize(); refresh(); }, 0);
