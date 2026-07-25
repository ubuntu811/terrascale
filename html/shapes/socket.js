// Floor socket: a plinth/kick-base built from separate flat boards, one per
// footprint edge — same construction as the shape's own walls, not a single
// sheet-good ring (nobody cuts a plinth out of one board with a hole in the
// middle). Follows whatever footprint the active shape reports (a plain
// rectangle for cube, the pentagon for corner) — a socket that ignored the
// corner cut and just used a bounding rectangle would leave a stray
// triangular ledge sticking out past the angled face: a stumble hazard
// nobody asked for.
//
// This is deliberately NOT a shape module itself — every shape reports its
// own footprint via `shape.footprint(params)`, and this just insets that
// polygon by socketInset and stands one board per edge up from it.
// compute() stays pure for the same portability reason as the shape modules.
//
// Each board is the true mitered quad between the outer (inset-by-
// socketInset) edge and the inner (inset further by thickness) edge — see
// geom.js. Two boards built this way always share their end points exactly,
// so they meet with zero gap and zero overlap at any corner angle, with no
// per-corner special-casing. Reported length is the longer (outer) edge,
// starred wherever the corner isn't a plain, always-45°-miter 90° — that's
// the case that actually depends on the shape's own numbers and needs the
// 3D view checked to cut right.

import { ringPanels } from './geom.js';

export function computeSocket(params, footprintMM, ringOptions){
  const { socket, socketHeight, socketInset, socketSkipBack, thickness, rateWood } = params;
  if(!socket) return { parts: [], woodArea: 0, woodCost: 0 };

  const inset = Math.max(socketInset, 0);
  const panels = ringPanels(footprintMM, inset, thickness, ringOptions);

  const parts = [];
  panels.forEach((p, i) => {
    if(p.isBack && socketSkipBack) return;
    const name = (p.isBack ? 'Socket panel (back)' : `Socket panel ${i+1}`) + (p.needsCut ? ' *' : '');
    parts.push({ name, w:Math.max(p.outerLen, p.innerLen), h:socketHeight, qty:1, material:'wood' });
  });

  let woodArea = 0;
  for(const p of parts) woodArea += (p.w * p.h) / 1e6;
  const woodCost = woodArea * rateWood;
  return { parts, woodArea, woodCost };
}

// Renders the socket into its own group (kept separate from the shape's
// group so the socket always sits at floor level regardless of how the
// shape above it gets lifted). Returns the socket height in meters, which
// the caller adds on top of its usual H/2 lift for the shape.
export function renderSocket(params, footprintMM, ringOptions, helpers){
  const { mm, addPolygon, woodMat, flagMat } = helpers;
  if(!params.socket) return 0;

  const inset = Math.max(params.socketInset, 0);
  const panels = ringPanels(footprintMM, inset, params.thickness, ringOptions);
  const sh = mm(params.socketHeight);
  const y = sh/2;

  panels.forEach((p, i) => {
    if(p.isBack && params.socketSkipBack) return;
    const quadM = p.quad.map(([x,z]) => [mm(x), mm(z)]);
    const name = p.isBack ? 'Socket panel (back)' : `Socket panel ${i+1}`;
    addPolygon(quadM, sh, y, p.needsCut ? flagMat : woodMat, undefined, undefined, name);
  });

  return sh;
}
