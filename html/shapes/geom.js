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

// Inward unit normal of edge `edgeIdx` (points toward the polygon's own
// centroid) — used for the square-corner construction below, where each
// edge is offset along its OWN normal rather than a shared vertex bisector.
function edgeInwardNormal(footprint, edgeIdx){
  const n = footprint.length;
  const a = footprint[edgeIdx], b = footprint[(edgeIdx+1)%n];
  const [ux, uy] = norm([b[0]-a[0], b[1]-a[1]]);
  let nx = uy, ny = -ux;
  const c = polyCentroid(footprint);
  const midx = (a[0]+b[0])/2, midy = (a[1]+b[1])/2;
  if(Math.hypot(midx+nx-c[0], midy+ny-c[1]) > Math.hypot(midx-c[0], midy-c[1])){ nx=-nx; ny=-ny; }
  return [nx, ny];
}

// One panel per outer-polygon edge: the quad bounded by the outer edge, the
// inner edge (same polygon offset inward by `thickness`, from `insetOuter`),
// and the two lines connecting them at each end. Two panels built this way
// from the same base polygon always share their inner/outer vertex points,
// so they meet exactly regardless of the corner's angle.
//
// `insetOuter` (e.g. socketInset) is a uniform ring pullback, not a joinery
// choice — its own boundary is always the plain miter offset of the true
// footprint, regardless of squareCorners. squareCorners only decides how
// each panel's OWN thickness is cut relative to that already-correct outer
// boundary: at a genuinely non-90° corner, always a true bisector miter —
// there's no square alternative, the angle depends on the shape's own
// numbers. At a plain 90° corner, it picks a mitered (45°-cut) join either
// way, or — matching how a box is actually usually built — one of the two
// edges meeting there runs full length through the corner while the other
// is simply crosscut short by `thickness` to butt against it, no angle cut
// needed at all. `opts.referenceAt` says which: a {vertexIndex: edgeIndex}
// map naming, per 90° vertex, which of its two edges is the reference one
// there — per-vertex rather than per-edge, since the same edge can be the
// full-length reference at one of its own ends and the crosscut-short one
// at the other (e.g. a panel that's the clean reference where it meets a
// visible face, but tucks in behind a hidden one at its far end). Exactly
// one edge must be named per 90° vertex, or that corner is left uncovered.
export function ringPanels(footprint, insetOuter, thickness, opts = {}){
  const { squareCorners = false, referenceAt = {} } = opts;
  const n = footprint.length;
  // the true, correctly-shrunk-by-insetOuter boundary this panel ring
  // actually stands on — every edge's outer face sits here, always mitered
  const outer = insetOuter > 0 ? offsetPolygonInward(footprint, insetOuter) : footprint;
  const innerMiter = offsetPolygonInward(outer, thickness);

  // The point where edge `edgeIdx` reaches vertex `vertexIdx`, `normalDist`
  // inward from the outer boundary along that edge's own normal (0 for the
  // outer face itself, `thickness` for the inner face) — mitered, unless
  // this corner is a plain 90° one AND squareCorners asked for a square
  // join there. At a square join, the non-reference edge is crosscut short
  // by exactly `thickness` at this end — on BOTH its outer and inner face,
  // the same amount, since crosscutting a board doesn't taper its
  // thickness — so its outer face butts the reference edge's un-cut corner
  // exactly as its inner face does, instead of leaving the panel a tapered
  // trapezoid.
  function point(edgeIdx, vertexIdx, normalDist, miterSet){
    if(!squareCorners || !isRightAngle(interiorAngleDeg(outer, vertexIdx))){
      return miterSet[vertexIdx];
    }
    const [nx, ny] = edgeInwardNormal(outer, edgeIdx);
    let [x, y] = outer[vertexIdx];
    x += nx*normalDist; y += ny*normalDist;
    if(referenceAt[vertexIdx] !== edgeIdx){
      const a = outer[edgeIdx], b = outer[(edgeIdx+1)%n];
      let [tx, ty] = norm([b[0]-a[0], b[1]-a[1]]);
      const sign = vertexIdx === edgeIdx ? 1 : -1; // start vertex: forward; end vertex: back
      x += tx*sign*thickness; y += ty*sign*thickness;
    }
    return [x, y];
  }

  return footprint.map((_, i) => {
    const j = (i+1)%n;
    const oa = point(i, i, 0, outer);
    const ob = point(i, j, 0, outer);
    const ia = point(i, i, thickness, innerMiter);
    const ib = point(i, j, thickness, innerMiter);
    const outerLen = Math.hypot(ob[0]-oa[0], ob[1]-oa[1]);
    const innerLen = Math.hypot(ib[0]-ia[0], ib[1]-ia[1]);
    // a plain 90° corner at both ends is always a trivial 45° miter either
    // way — only star a panel whose cut angle actually depends on the
    // shape's own numbers and needs the 3D view checked to get right.
    const needsCut = !isRightAngle(interiorAngleDeg(outer, i)) || !isRightAngle(interiorAngleDeg(outer, j));
    return { quad: [oa, ob, ib, ia], outerLen, innerLen, needsCut, isBack: i === n-1 };
  });
}
