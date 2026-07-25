// Shared polygon-offset math. Used to build wall/board panels as true
// mitered quads (outer footprint edge <-> inner thickness-offset edge)
// instead of rectangles trimmed by a guessed pullback amount. Two panels
// built this way from the SAME base polygon always share their inner/outer
// vertex points exactly, so they meet with zero gap and zero overlap at any
// corner angle — 90° or not — with no per-corner special-casing needed.

export function polyCentroid(pts){
  let x=0, y=0;
  for(const p of pts){ x+=p[0]; y+=p[1]; }
  return [x/pts.length, y/pts.length];
}

function norm(v){ const l=Math.hypot(v[0],v[1]) || 1; return [v[0]/l, v[1]/l]; }

// Inward miter-offset of a convex polygon by `dist`. Self-corrects for
// winding direction by checking each offset point actually moved toward the
// centroid — works for either winding order without needing to know which
// one a given shape module used.
export function offsetPolygonInward(points, dist){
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

// Interior angle at vertex i, in degrees — used to tell a plain 90° corner
// (always a known, trivial 45° miter on each side — no need to flag it)
// apart from a genuinely arbitrary cut angle that depends on the user's own
// numbers and actually needs the 3D view checked.
function interiorAngleDeg(pts, i){
  const n = pts.length;
  const prev = pts[(i-1+n)%n], p = pts[i], next = pts[(i+1)%n];
  const v1 = norm([prev[0]-p[0], prev[1]-p[1]]);
  const v2 = norm([next[0]-p[0], next[1]-p[1]]);
  const dot = Math.max(-1, Math.min(1, v1[0]*v2[0] + v1[1]*v2[1]));
  return Math.acos(dot) * 180/Math.PI;
}
function isRightAngle(deg){ return Math.abs(deg - 90) < 0.5; }

// One mitered panel per outer-polygon edge: the quad bounded by the outer
// edge, the inner edge (same polygon offset inward by `thickness`, from
// `insetOuter`), and the two miter lines connecting them. Two panels built
// this way from the same base polygon always share their inner/outer
// vertex points, so they meet exactly regardless of the corner's angle.
export function ringPanels(footprint, insetOuter, thickness){
  const outer = insetOuter > 0 ? offsetPolygonInward(footprint, insetOuter) : footprint;
  const inner = offsetPolygonInward(footprint, insetOuter + thickness);
  const n = outer.length;
  return outer.map((oa, i) => {
    const j = (i+1)%n;
    const ob = outer[j];
    const ia = inner[i], ib = inner[j];
    const outerLen = Math.hypot(ob[0]-oa[0], ob[1]-oa[1]);
    const innerLen = Math.hypot(ib[0]-ia[0], ib[1]-ia[1]);
    // a plain 90° corner at both ends is always a trivial 45° miter either
    // way — only star a panel whose cut angle actually depends on the
    // shape's own numbers and needs the 3D view checked to get right.
    const needsCut = !isRightAngle(interiorAngleDeg(footprint, i)) || !isRightAngle(interiorAngleDeg(footprint, j));
    return { quad: [oa, ob, ib, ia], outerLen, innerLen, needsCut, isBack: i === n-1 };
  });
}
