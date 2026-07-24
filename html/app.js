import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CubeShape } from './shapes/cube.js';

// ---------- shape registry ----------
// Each shape module exports { id, label, compute(params), render(group, params, result, helpers) }.
// compute() is pure (no DOM/THREE) so it stays portable — see memory on why that matters.
const SHAPES = { cube: CubeShape };
const activeShape = SHAPES.cube; // only cube has UI wiring so far; picker still shows others as "soon"

// ---------- DOM ----------
const $ = id => document.getElementById(id);
const inputs = {
  width: $('width'), height: $('height'), depth: $('depth'),
  thickness: $('thickness'), frontGlass: $('frontGlass'), vent: $('vent'),
  kick: $('kick'), kickHeight: $('kickHeight'), kickGlass: $('kickGlass'),
  channelGlass: $('channelGlass'), channelDepth: $('channelDepth'),
  glassOverlap: $('glassOverlap'),
  rateWood: $('rateWood'), rateGlass: $('rateGlass')
};

// ---------- state from URL ----------
function loadFromURL(){
  const p = new URLSearchParams(location.search);
  if(p.has('width')) inputs.width.value = p.get('width');
  if(p.has('height')) inputs.height.value = p.get('height');
  if(p.has('depth')) inputs.depth.value = p.get('depth');
  if(p.has('thickness')) inputs.thickness.value = p.get('thickness');
  if(p.has('glass')) inputs.frontGlass.checked = p.get('glass') === '1';
  if(p.has('vent')) inputs.vent.checked = p.get('vent') === '1';
  if(p.has('kick')) inputs.kick.checked = p.get('kick') === '1';
  if(p.has('kickh')) inputs.kickHeight.value = p.get('kickh');
  if(p.has('kickg')) inputs.kickGlass.checked = p.get('kickg') === '1';
  if(p.has('chan')) inputs.channelGlass.checked = p.get('chan') === '1';
  if(p.has('chand')) inputs.channelDepth.value = p.get('chand');
  if(p.has('overlap')) inputs.glassOverlap.value = p.get('overlap');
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
  p.set('shape','cube');
  p.set('width', inputs.width.value);
  p.set('height', inputs.height.value);
  p.set('depth', inputs.depth.value);
  p.set('thickness', inputs.thickness.value);
  p.set('glass', inputs.frontGlass.checked ? '1':'0');
  p.set('vent', inputs.vent.checked ? '1':'0');
  p.set('kick', inputs.kick.checked ? '1':'0');
  p.set('kickh', inputs.kickHeight.value);
  p.set('kickg', inputs.kickGlass.checked ? '1':'0');
  p.set('chan', inputs.channelGlass.checked ? '1':'0');
  p.set('chand', inputs.channelDepth.value);
  p.set('overlap', inputs.glassOverlap.value);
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

let group = new THREE.Group();
scene.add(group);

function mm(v){ return v/1000; } // mm -> meters

function rebuildScene(params, result){
  scene.remove(group);
  group = new THREE.Group();

  function addBox(w,h,d,x,y,z,mat,edgeColor,rotY){
    const geo = new THREE.BoxGeometry(Math.max(w,0.001), Math.max(h,0.001), Math.max(d,0.001));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x,y,z);
    if(rotY) mesh.rotation.y = rotY;
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: edgeColor ?? 0x0D1214, linewidth:1 }));
    line.position.set(x,y,z);
    if(rotY) line.rotation.y = rotY;
    group.add(mesh);
    group.add(line);
  }

  // Flat panel from an arbitrary polygon footprint (XZ, meters), extruded by
  // thicknessM and centered on centerY — used for non-rectangular top/bottom
  // panels (e.g. the corner shape's pentagon) that addBox can't express.
  function addPolygon(points, thicknessM, centerY, mat, edgeColor){
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for(let i=1;i<points.length;i++) shape.lineTo(points[i][0], points[i][1]);
    shape.lineTo(points[0][0], points[0][1]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thicknessM,0.001), bevelEnabled:false });
    geo.translate(0,0,-thicknessM/2);
    geo.rotateX(-Math.PI/2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = centerY;
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: edgeColor ?? 0x0D1214, linewidth:1 }));
    line.position.y = centerY;
    group.add(mesh);
    group.add(line);
  }

  activeShape.render(group, params, result, { mm, addBox, addPolygon, woodMat, glassMat, trackMat });

  // box is built centered on y=0; lift it so its bottom rests on the grid (floor) instead of piercing through it
  const W = mm(params.width), H = mm(params.height), D = mm(params.depth);
  group.position.y = H/2;
  scene.add(group);

  // frame camera roughly to size
  const maxDim = Math.max(W,H,D);
  controls.target.set(0, H/2, 0);
  camera.position.set(maxDim*1.1, maxDim*0.85, maxDim*1.35);
  camera.near = maxDim/100; camera.far = maxDim*50;
  camera.updateProjectionMatrix();
}

function resize(){
  const w = wrap.clientWidth, h = wrap.clientHeight;
  camera.aspect = w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
}
window.addEventListener('resize', resize);

function animate(){
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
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
const currency = n => '€' + n.toLocaleString('de-CH', {maximumFractionDigits:2, minimumFractionDigits:0});

function currentParams(){
  return {
    width: +inputs.width.value,
    height: +inputs.height.value,
    depth: +inputs.depth.value,
    thickness: +inputs.thickness.value,
    frontGlass: inputs.frontGlass.checked,
    vent: inputs.vent.checked,
    kick: inputs.kick.checked,
    kickHeight: +inputs.kickHeight.value,
    kickGlass: inputs.kickGlass.checked,
    channelGlass: inputs.channelGlass.checked,
    channelDepth: +inputs.channelDepth.value,
    glassOverlap: +inputs.glassOverlap.value,
    rateWood: +inputs.rateWood.value,
    rateGlass: +inputs.rateGlass.value
  };
}

let lastParams = null, lastResult = null;

function refresh(){
  const params = currentParams();
  const result = activeShape.compute(params);
  lastParams = params; lastResult = result;

  const channelActive = params.frontGlass && params.channelGlass;
  $('channelDepthField').style.opacity = channelActive ? '1' : '0.4';
  inputs.channelDepth.disabled = !channelActive;
  inputs.channelGlass.disabled = !params.frontGlass;

  $('glassOverlapField').style.opacity = params.frontGlass ? '1' : '0.4';
  inputs.glassOverlap.disabled = !params.frontGlass;

  const kickActive = params.frontGlass && params.kick;
  $('kickHeightField').style.opacity = kickActive ? '1' : '0.4';
  inputs.kickHeight.disabled = !kickActive;
  inputs.kick.disabled = !params.frontGlass;
  inputs.kickGlass.disabled = !kickActive;

  // cut list table
  const body = $('cutlistBody');
  body.innerHTML = '';
  for(const p of result.parts){
    const tr = document.createElement('tr');
    const dims = p.kind === 'length'
      ? `${Math.round(p.w)} mm run`
      : `${Math.round(p.w)} × ${Math.round(p.h)}`;
    tr.innerHTML = `
      <td class="part"><span class="swatch ${p.material}"></span>${p.name}</td>
      <td class="dims">${dims}</td>
      <td class="qty">×${p.qty}</td>`;
    body.appendChild(tr);
  }

  $('priceOut').textContent = currency(result.total);
  $('totalOut').textContent = currency(result.total);

  $('fitWarning').style.display = result.invalid ? 'block' : 'none';

  const ts = new Date().toISOString();
  const dataStr = JSON.stringify(params) + '|' + result.total.toFixed(2);
  const hash = hashStr(dataStr);
  $('hashOut').textContent = '#' + hash;
  $('receiptMeta').innerHTML =
    `<b>wood</b> ${result.woodArea.toFixed(2)} m² · <b>glass</b> ${result.glassArea.toFixed(2)} m²<br>
     <b>calculated</b> ${ts.slice(0,19).replace('T',' ')} UTC<br>
     <b>ref</b> #${hash} — recompute to verify<br>
     no cookies were harmed (we don't have any)`;

  rebuildScene(params, result);
  syncURL();
}

Object.values(inputs).forEach(el => el.addEventListener('input', refresh));

// ---------- export .md ----------
function buildMarkdown(params, result, hash){
  const rows = result.parts.map(p => {
    const dims = p.kind === 'length' ? `${Math.round(p.w)} mm run` : `${Math.round(p.w)} × ${Math.round(p.h)} mm`;
    return `| ${p.name} | ${dims} | ${p.qty} | ${p.material} |`;
  }).join('\n');

  const hardwareNote = params.frontGlass && params.channelGlass
    ? `\n> Glass pane assumes a ${params.channelDepth}mm channel/track insertion depth on every side. Confirm against your actual track hardware before ordering — this figure is a placeholder, not a spec from a specific product.\n`
    : '';
  const overlapNote = params.frontGlass
    ? `\n> Front glass is two sliding panes overlapping by ${params.glassOverlap}mm in the middle, not one fixed pane — that overlap is real material, already counted in both panes' width above.\n`
    : '';

  return `---
shape: cube
width: ${params.width}
height: ${params.height}
depth: ${params.depth}
thickness: ${params.thickness}
front_glass: ${params.frontGlass}
vent: ${params.vent}
kick: ${params.kick}
kick_height: ${params.kickHeight}
kick_glass: ${params.kickGlass}
channel_glass: ${params.channelGlass}
channel_depth: ${params.channelDepth}
glass_overlap: ${params.glassOverlap}
rate_wood: ${params.rateWood}
rate_glass: ${params.rateGlass}
ref: ${hash}
generated: ${new Date().toISOString()}
---

# terra-scale cut sheet

**Shape:** Cube · ${params.width} × ${params.height} × ${params.depth} mm, ${params.thickness} mm panels

## Cut list

| Part | Dimensions | Qty | Material |
|---|---|---|---|
${rows}
${hardwareNote}${overlapNote}
## Cost estimate

- Wood: ${result.woodArea.toFixed(2)} m² × €${params.rateWood}/m² = €${result.woodCost.toFixed(2)}
- Glass: ${result.glassArea.toFixed(2)} m² × €${params.rateGlass}/m² = €${result.glassCost.toFixed(2)}
- Hardware (channel track, screws, etc.): not priced yet — check with your supplier
- **Total (materials only): €${result.total.toFixed(2)}**

## Assembly order

1. Attach both side panels to the bottom panel.
2. Attach the back panel.
3. Attach the top panel.
4. Fit the front (glass or panel) last.

---
Reference ${hash} — this file was generated by terra-scale from the parameters above.
Re-importing this file restores the exact same design. Recompute the reference
from the parameters to confirm this file wasn't edited by hand after export.
Calculated locally in your browser — terra-scale never received or stored this data.
`;
}

$('exportBtn').addEventListener('click', () => {
  const hash = $('hashOut').textContent.replace('#','');
  const md = buildMarkdown(lastParams, lastResult, hash);
  const blob = new Blob([md], { type:'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `terra-scale-cube-${lastParams.width}x${lastParams.height}x${lastParams.depth}.md`;
  a.click();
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
    if(data.width) inputs.width.value = data.width;
    if(data.height) inputs.height.value = data.height;
    if(data.depth) inputs.depth.value = data.depth;
    if(data.thickness) inputs.thickness.value = data.thickness;
    if(data.front_glass) inputs.frontGlass.checked = data.front_glass === 'true';
    if(data.vent) inputs.vent.checked = data.vent === 'true';
    if(data.kick) inputs.kick.checked = data.kick === 'true';
    if(data.kick_height) inputs.kickHeight.value = data.kick_height;
    if(data.kick_glass) inputs.kickGlass.checked = data.kick_glass === 'true';
    if(data.channel_glass) inputs.channelGlass.checked = data.channel_glass === 'true';
    if(data.channel_depth) inputs.channelDepth.value = data.channel_depth;
    if(data.glass_overlap) inputs.glassOverlap.value = data.glass_overlap;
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
