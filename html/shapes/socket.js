// Floor socket: a plinth/kick-base ring that lifts the enclosure off the
// ground so the wood isn't sitting directly on tile/concrete. Follows
// whatever footprint the active shape reports (a plain rectangle for cube,
// the pentagon for corner) — a socket that ignored the corner cut and just
// used a bounding rectangle would leave a stray triangular ledge sticking
// out past the angled face: a stumble hazard nobody asked for.
//
// This is deliberately NOT a shape module itself — every shape reports its
// own footprint via `shape.footprint(params)`, and this just insets that
// polygon by socketInset and stands a ring up from it. compute() stays pure
// for the same portability reason as the shape modules.

function polyCentroid(pts){
  let x=0, y=0;
  for(const p of pts){ x+=p[0]; y+=p[1]; }
  return [x/pts.length, y/pts.length];
}
function norm(v){ const l=Math.hypot(v[0],v[1]) || 1; return [v[0]/l, v[1]/l]; }

// Inward miter-offset of a convex polygon by `dist`. Self-corrects for
// winding direction by checking each offset point actually moved toward the
// centroid — works for either winding order without needing to know which
// one a given shape module used.
function offsetPolygonInward(points, dist){
  const n = points.length;
  const c = polyCentroid(points);
  return points.map((p, i) => {
    const prev = points[(i-1+n)%n];
    const next = points[(i+1)%n];
    const e1 = norm([p[0]-prev[0], p[1]-prev[1]]);
    const e2 = norm([next[0]-p[0], next[1]-p[1]]);
    const n1 = [-e1[1], e1[0]];
    const n2 = [-e2[1], e2[0]];
    const bis = norm([n1[0]+n2[0], n1[1]+n2[1]]);
    const cosHalf = Math.max(bis[0]*n1[0] + bis[1]*n1[1], 0.2); // clamp against near-degenerate corners
    const miter = dist / cosHalf;
    let cand = [p[0]-bis[0]*miter, p[1]-bis[1]*miter];
    if(Math.hypot(cand[0]-c[0], cand[1]-c[1]) > Math.hypot(p[0]-c[0], p[1]-c[1])){
      cand = [p[0]+bis[0]*miter, p[1]+bis[1]*miter]; // that direction was outward — flip
    }
    return cand;
  });
}

function polyPerimeter(pts){
  let p = 0;
  for(let i=0;i<pts.length;i++){
    const [x1,y1] = pts[i], [x2,y2] = pts[(i+1)%pts.length];
    p += Math.hypot(x2-x1, y2-y1);
  }
  return p;
}

export function computeSocket(params, footprintMM){
  const { socket, socketHeight, socketInset, rateWood } = params;
  if(!socket) return { parts: [], woodArea: 0, woodCost: 0 };

  const inset = Math.max(socketInset, 0);
  const outer = offsetPolygonInward(footprintMM, inset);
  const perimeter = polyPerimeter(outer); // mm
  const area = (perimeter * socketHeight) / 1e6; // ring's material, perimeter × height, mm² -> m²

  const parts = [{ name:'Socket ring', area, qty:1, material:'wood', kind:'area' }];
  const woodCost = area * rateWood;
  return { parts, woodArea: area, woodCost };
}

// Renders the socket into its own group (kept separate from the shape's
// group so the socket always sits at floor level regardless of how the
// shape above it gets lifted). Returns the socket height in meters, which
// the caller adds on top of its usual H/2 lift for the shape.
export function renderSocket(params, footprintMM, helpers){
  const { mm, addPolygon, woodMat } = helpers;
  if(!params.socket) return 0;

  const inset = Math.max(params.socketInset, 0);
  const outerMM = offsetPolygonInward(footprintMM, inset);
  const innerMM = offsetPolygonInward(outerMM, params.thickness);
  const outer = outerMM.map(([x,z]) => [mm(x), mm(z)]);
  const inner = innerMM.map(([x,z]) => [mm(x), mm(z)]);
  const sh = mm(params.socketHeight);

  addPolygon(outer, sh, sh/2, woodMat, undefined, inner);
  return sh;
}
