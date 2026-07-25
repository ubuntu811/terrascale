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
// At a genuinely non-90° corner, that connecting line is a true bisector
// miter — there's no square alternative, the angle depends on the shape's
// own numbers. At a plain 90° corner, `opts.squareCorners` picks which
// construction to use: a mitered (45°-cut) join either way, or — matching
// how a box is actually usually built — one edge (in `opts.referenceEdges`)
// runs full length through the corner while the other is simply crosscut
// short by `thickness` to butt against it, no angle cut needed at all.
export function ringPanels(footprint, insetOuter, thickness, opts = {}){
  const { squareCorners = false, referenceEdges = new Set() } = opts;
  const n = footprint.length;
  const outerMiter = insetOuter > 0 ? offsetPolygonInward(footprint, insetOuter) : footprint;
  const innerMiter = offsetPolygonInward(footprint, insetOuter + thickness);

  // The point where edge `edgeIdx` reaches vertex `vertexIdx`, offset inward
  // by `dist` from the true footprint — mitered, unless this corner is a
  // plain 90° one AND squareCorners asked for a square join there.
  function offsetPoint(edgeIdx, vertexIdx, dist, miterSet){
    if(!squareCorners || !isRightAngle(interiorAngleDeg(footprint, vertexIdx))){
      return miterSet[vertexIdx];
    }
    const [nx, ny] = edgeInwardNormal(footprint, edgeIdx);
    let [x, y] = footprint[vertexIdx];
    x += nx*dist; y += ny*dist;
    if(!referenceEdges.has(edgeIdx)){
      // the non-reference edge butts against the reference one — crosscut
      // short by exactly `thickness` at this end, same amount whether this
      // is the outer or inner face (a board's width doesn't taper along its
      // own thickness), so it meets the reference edge's un-cut corner.
      const a = footprint[edgeIdx], b = footprint[(edgeIdx+1)%n];
      let [tx, ty] = norm([b[0]-a[0], b[1]-a[1]]);
      const sign = vertexIdx === edgeIdx ? 1 : -1; // start vertex: forward; end vertex: back
      x += tx*sign*thickness; y += ty*sign*thickness;
    }
    return [x, y];
  }

  return footprint.map((_, i) => {
    const j = (i+1)%n;
    const oa = offsetPoint(i, i, insetOuter, outerMiter);
    const ob = offsetPoint(i, j, insetOuter, outerMiter);
    const ia = offsetPoint(i, i, insetOuter + thickness, innerMiter);
    const ib = offsetPoint(i, j, insetOuter + thickness, innerMiter);
    const outerLen = Math.hypot(ob[0]-oa[0], ob[1]-oa[1]);
    const innerLen = Math.hypot(ib[0]-ia[0], ib[1]-ia[1]);
    // a plain 90° corner at both ends is always a trivial 45° miter either
    // way — only star a panel whose cut angle actually depends on the
    // shape's own numbers and needs the 3D view checked to get right.
    const needsCut = !isRightAngle(interiorAngleDeg(footprint, i)) || !isRightAngle(interiorAngleDeg(footprint, j));
    return { quad: [oa, ob, ib, ia], outerLen, innerLen, needsCut, isBack: i === n-1 };
  });
}
