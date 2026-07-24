import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------- DOM ----------
const $ = id => document.getElementById(id);
const inputs = {
  width: $('width'), height: $('height'), depth: $('depth'),
  thickness: $('thickness'), frontGlass: $('frontGlass'), vent: $('vent'),
  kick: $('kick'), kickHeight: $('kickHeight'), kickGlass: $('kickGlass'),
  channelGlass: $('channelGlass'), channelDepth: $('channelDepth'),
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
  p.set('rw', inputs.rateWood.value);
  p.set('rg', inputs.rateGlass.value);
  try {
    history.replaceState(null,'', '?' + p.toString());
  } catch(e) {
    // silently ignore — bookmarking just won't reflect live state in this context
  }
}
loadFromURL();

// ---------- shared front-face layout (mm) ----------
// Front face stacks, top to bottom: [vent strip] [openable glass, in channel] [kick panel].
// The kick panel is a fixed, non-opening panel so substrate/soil doesn't spill out
// every time the glass is opened. Both the BOM calc and the 3D render read this
// same function so the numbers can never drift apart.
function frontLayout(innerW, innerH, p){
  const ventH = p.vent ? 30 : 0;
  const kickH = p.kick ? Math.min(Math.max(p.kickHeight, 0), innerH) : 0;
  const midH  = Math.max(innerH - ventH - kickH, 1);
  const midY  = (kickH - ventH) / 2;      // center of the openable zone, relative to front center
  const ventY = innerH/2 - ventH/2;
  const kickY = -innerH/2 + kickH/2;
  const cd    = p.channelGlass ? Math.max(p.channelDepth, 0) : 0;
  const glassW = Math.max(innerW - 2*cd, 1);
  const glassH = Math.max(midH - 2*cd, 1);
  return { ventH, kickH, midH, midY, ventY, kickY, glassW, glassH, cd };
}

// ---------- formula module: cube ----------
function computeCube(params){
  const {width, height, depth, thickness, frontGlass, vent, kick, kickHeight, kickGlass,
         channelGlass, channelDepth, rateWood, rateGlass} = params;
  const t = thickness;
  const innerW = Math.max(width - 2*t, 1);
  const innerH = Math.max(height - 2*t, 1);

  const parts = [];
  // side panels
  parts.push({ name:'Side panel', w:depth, h:height, qty:2, material:'wood' });
  // top / bottom
  parts.push({ name:'Top panel', w:innerW, h:depth, qty:1, material:'wood' });
  parts.push({ name:'Bottom panel', w:innerW, h:depth, qty:1, material:'wood' });
  // back
  parts.push({ name:'Back panel', w:innerW, h:innerH, qty:1, material:'wood' });

  // front — glass or wood
  if(frontGlass){
    const L = frontLayout(innerW, innerH, {vent, kick, kickHeight, channelGlass, channelDepth});
    if(vent){
      parts.push({ name:'Ventilation strip', w:innerW, h:L.ventH, qty:1, material:'wood' });
    }
    if(kick){
      parts.push({ name:'Kick panel (soil retainer)', w:innerW, h:L.kickH, qty:1, material: kickGlass ? 'glass' : 'wood' });
    }
    // Glass sits inside a channel/track on every side it's captured by — the
    // opening is the visible size, but the pane itself must be smaller by the
    // channel's insertion depth on each edge, or it won't seat in the groove.
    parts.push({ name:'Front glass pane', w:L.glassW, h:L.glassH, qty:1, material:'glass' });
    if(L.cd > 0){
      const runLength = 2*innerW + 2*L.midH; // perimeter of the openable zone the track follows
      parts.push({ name:'Glass channel track', w:runLength, h:null, qty:1, material:'hardware', kind:'length' });
    }
  } else {
    parts.push({ name:'Front panel', w:innerW, h:innerH, qty:1, material:'wood' });
  }

  let woodArea = 0, glassArea = 0;
  for(const p of parts){
    if(p.kind === 'length') continue; // hardware run-length items aren't priced by area
    const areaEach = (p.w * p.h) / 1e6; // mm² -> m²
    const areaTotal = areaEach * p.qty;
    if(p.material === 'wood') woodArea += areaTotal;
    else glassArea += areaTotal;
  }
  const woodCost = woodArea * rateWood;
  const glassCost = glassArea * rateGlass;
  const total = woodCost + glassCost;

  const invalid = innerW <= 0 || innerH <= 0 || (2*t >= width) || (2*t >= height)
    || (frontGlass && kick && kickHeight >= innerH)
    || (frontGlass && vent && kick && (30 + kickHeight) >= innerH)
    || (frontGlass && channelGlass && channelDepth > 0 &&
        (frontLayout(innerW, innerH, {vent, kick, kickHeight, channelGlass, channelDepth}).midH <= 2*channelDepth));

  return { parts, woodArea, glassArea, woodCost, glassCost, total, invalid };
}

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

  const {width, height, depth, thickness, frontGlass, vent, kick, kickHeight, kickGlass,
         channelGlass, channelDepth} = params;
  const t = mm(thickness), W = mm(width), H = mm(height), D = mm(depth);
  const innerW = W - 2*t, innerH = H - 2*t;
  const innerW_mm = width - 2*thickness, innerH_mm = height - 2*thickness;

  function addBox(w,h,d,x,y,z,mat,edgeColor){
    const geo = new THREE.BoxGeometry(Math.max(w,0.001), Math.max(h,0.001), Math.max(d,0.001));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x,y,z);
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: edgeColor ?? 0x0D1214, linewidth:1 }));
    line.position.set(x,y,z);
    group.add(mesh);
    group.add(line);
  }

  // sides
  addBox(t, H, D, -(W/2 - t/2), 0, 0, woodMat);
  addBox(t, H, D,  (W/2 - t/2), 0, 0, woodMat);
  // top / bottom
  addBox(innerW, t, D, 0,  (H/2 - t/2), 0, woodMat);
  addBox(innerW, t, D, 0, -(H/2 - t/2), 0, woodMat);
  // back
  addBox(innerW, innerH, t, 0, 0, -(D/2 - t/2), woodMat);

  // front — vent (top) / kick panel (bottom, retains substrate) / openable glass (middle)
  if(frontGlass){
    const L = frontLayout(innerW_mm, innerH_mm, {vent, kick, kickHeight, channelGlass, channelDepth});
    const frontZ = D/2 - t/2;

    if(vent){
      addBox(innerW, mm(L.ventH), t, 0, mm(L.ventY), frontZ, woodMat);
    }
    if(kick){
      addBox(innerW, mm(L.kickH), t, 0, mm(L.kickY), frontZ,
        kickGlass ? glassMat : woodMat, kickGlass ? 0x6FA8A0 : undefined);
    }

    const midY = mm(L.midY), midH = mm(L.midH), cd = mm(L.cd);
    if(L.cd > 0){
      // channel track frame — thin strips ringing the openable zone the glass seats into
      const trackDepth = t * 0.8;
      const trackZ = D/2 - trackDepth/2;
      addBox(innerW, cd, trackDepth, 0, midY + midH/2 - cd/2, trackZ, trackMat); // top
      addBox(innerW, cd, trackDepth, 0, midY - midH/2 + cd/2, trackZ, trackMat); // bottom
      addBox(cd, midH - 2*cd, trackDepth, -(innerW/2 - cd/2), midY, trackZ, trackMat); // left
      addBox(cd, midH - 2*cd, trackDepth, (innerW/2 - cd/2), midY, trackZ, trackMat); // right
    }
    addBox(mm(L.glassW), mm(L.glassH), mm(4), 0, midY, frontZ, glassMat, 0x6FA8A0);
  } else {
    addBox(innerW, innerH, t, 0, 0, (D/2 - t/2), woodMat);
  }

  // box is built centered on y=0; lift it so its bottom rests on the grid (floor) instead of piercing through it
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
    rateWood: +inputs.rateWood.value,
    rateGlass: +inputs.rateGlass.value
  };
}

let lastParams = null, lastResult = null;

function refresh(){
  const params = currentParams();
  const result = computeCube(params);
  lastParams = params; lastResult = result;

  const channelActive = params.frontGlass && params.channelGlass;
  $('channelDepthField').style.opacity = channelActive ? '1' : '0.4';
  inputs.channelDepth.disabled = !channelActive;
  inputs.channelGlass.disabled = !params.frontGlass;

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
     <b>ref</b> #${hash} — recompute to verify`;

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
${hardwareNote}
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
