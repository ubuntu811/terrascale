// Sloped-roof shape ("Dachwohnung" profile): same rectangular footprint as
// Cube, but the back wall is cut down to a shorter knee height and the top
// is built in two pieces — a flat cap right behind the front wall, then a
// tilted panel taking up the rest of the slope back to the knee wall — for
// units meant to sit under a sloping ceiling (a real angled wall behind it,
// straight for a while then sloping back), where a plain flat-topped cube
// would leave a triangular gap under the slope.
//
// The top is deliberately NOT one continuous tilted panel: there's no clean
// way to seat a sliding-glass channel/vent strip against angled wood, so the
// region right behind the front wall — where the glass track lives — stays
// flat, same as Cube's own top. Only the back portion, where there's just
// the plain knee wall and nothing to seal against, actually slopes. That
// makes the back "3 pieces of wood": the knee wall, the slanted panel, and
// the flat panel connecting it to the front.
//
// Front wall stays full height (unchanged from Cube's own front-wall logic).
// Back wall is a plain rectangle at the shorter knee height. Left/right sides
// become a 5-sided profile (full height at the front edge, flat across to
// the slope's start, then down to knee height at the back edge) — the one
// genuinely new piece of geometry this shape needs, rendered via
// addPolygonSide since addBox/addPolygon can't express a non-rectangular
// panel standing in the Y-Z plane.
//
// Width-wise, the slanted piece is like Cube's own front/back: it fits
// INSIDE the two side panels (innerW, a plain straight-cut width, no angle
// needed there) — the side panels are the full-depth reference members here,
// same as Cube's sides. Only its top and bottom edges (where it meets the
// flat top piece and the knee wall) are ever angled.
//
// square90 governs how those top/bottom joints are cut, same choice this
// app already offers for footprint corners: ON (default) keeps the flat top
// and knee wall as plain, simple square-cut boxes — the slanted piece is
// the one piece here with a genuinely non-90° cut, at both ends: plumb
// (vertical) at the front, matching the flat top's own straight back face;
// level (horizontal) at the back, matching the knee wall's own straight top
// face. Both meet their neighbor exactly, zero overlap, zero gap. OFF gives
// all three pieces a true bisector miter instead — a different (also
// zero-overlap) cut, for anyone who'd rather split the angle three ways
// than put it entirely on the slanted piece.

import { frontLayout } from './cube.js';

// Bounding w×h of a non-rectangular profile — what actually gets ordered
// and cut from, not the polygon's own net area. Whoever's cutting a
// non-90° panel starts from a plain rectangular blank same as any other
// board; no vendor charges for the trimmed-away corner as if it were
// free, so the cut list (and the cost it drives) should reflect the
// blank's real size, not the shape's own area.
function bboxDims(pts){
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

function norm(v){ const l = Math.hypot(v[0], v[1]) || 1; return [v[0]/l, v[1]/l]; }

// Where a line through p1,p2 crosses a vertical line Z=zVal / a horizontal
// line Y=yVal — used to find exactly where the slanted piece's own inner
// (underside) edge meets each neighbor's own fixed, unmoving surface.
function crossVertical(p1, p2, zVal){
  const f = (zVal-p1[0]) / (p2[0]-p1[0]);
  return [zVal, p1[1] + f*(p2[1]-p1[1])];
}
function crossHorizontal(p1, p2, yVal){
  const f = (yVal-p1[1]) / (p2[1]-p1[1]);
  return [p1[0] + f*(p2[0]-p1[0]), yVal];
}

// Bisector offset vector for one interior vertex of an open chain, given the
// two adjacent segments' own INWARD normals — same bisector construction as
// geom.js's offsetPolygonInward, just for a single vertex instead of a whole
// closed polygon (this shape's roof profile is an open front-to-back chain,
// not a closed footprint ring).
function miterOffset(inNormal1, inNormal2, dist){
  const bis = norm([inNormal1[0]+inNormal2[0], inNormal1[1]+inNormal2[1]]);
  const cosHalf = Math.max(bis[0]*inNormal1[0] + bis[1]*inNormal1[1], 0.2); // clamp near-degenerate corners
  const scale = dist / cosHalf;
  return [bis[0]*scale, bis[1]*scale];
}

// Roof/knee-wall joinery in the Y-Z plane (any consistent unit — called with
// raw mm from compute(), meters from render()). Of and Ob are the flat top's
// and the knee wall's own TRUE, full-nominal-size corners — where the
// roofline would sit if the slanted piece had zero thickness. squareCorners
// picks how the three pieces actually meet there; when it's on,
// insertFromTop further picks HOW the slanted piece (the one piece with a
// genuinely non-90° cut) meets its two simple, square-cut neighbors:
//  - insertFromTop: cut PLUMB at the front and LEVEL at the back — a
//    vertical line through Of (matching the flat top's own vertical back
//    face) crossing the slanted piece's own inner edge gives innerB; a
//    horizontal line through Ob (matching the knee wall's own horizontal
//    top face) crossing that same inner edge gives innerC. Both boards meet
//    exactly at Of/Ob, zero overlap, flush outer surface. Two real
//    downsides though: the board-to-board seam this creates has some end
//    grain exposed right at the visible/interior transition (wants a bead
//    of sealant at that joint), and the corner's own angle at Of tightens
//    toward 0° as the slope steepens (arccos of the slope's own vertical
//    component) — an increasingly fragile sliver, not a knife-edge you can
//    actually cut at steep pitches.
//  - !insertFromTop ("from bottom", the default): don't anchor the slant's
//    own outer edge at Of/Ob at all. Instead connect topInner (the flat
//    top's own back-bottom corner, Of dropped straight down by t) to
//    backInner (the knee wall's own top-front corner, Ob pushed straight
//    in by t) — the two simple boxes' own REAL, already-existing corners.
//    A plain perpendicular offset from there (like insertFromTop's own
//    underside) would avoid overlap but leave a real gap — zero overlap
//    doesn't mean zero gap, they're independent claims, and this shape
//    already got that distinction wrong once. So the underside line
//    extends past the perpendicular offset until it actually reaches each
//    neighbor's own flat face: horizontal, at the flat top's own
//    underside height, for the front cap; vertical, at the knee wall's
//    own inner face, for the back cap. Both are still plain flat runs, no
//    compound angle — verified numerically (zero shared area AND zero
//    uncovered area against both neighbors) for shallow, 45°, and steep
//    slopes alike, not just assumed from the construction. The trade: the
//    flat top and knee wall's own corners (Of/Ob) now sit slightly proud
//    of the slant's surface — a small step in the outer profile at each
//    end instead of one continuous diagonal, and the actual slope angle
//    drifts a little from the Of-Ob line (matching it exactly only at
//    45°). Both are purely cosmetic; nothing here trades away buildability
//    for looks.
//  - squareCorners off: a true bisector miter at both joints (innerB,
//    innerC) regardless of insertFromTop, so all three pieces meet in one
//    continuous flush plane with zero overlap, through Of/Ob directly.
// Perpendicular offset construction shared by both insertFromTop and
// !insertFromTop: given the slant's own two OUTER (visible) corners, walk
// back t along the outward normal to get the underside line, then square
// crosscuts at each end. Returns everything the two modes need from there.
function perpConstruction(outerB, outerC, t){
  const runZ = outerB[0]-outerC[0], runY = outerB[1]-outerC[1];
  const outerLen = Math.hypot(runZ, runY);
  const dz = runZ/outerLen, dy = runY/outerLen; // unit direction, back -> front
  const nz = -dy, ny = dz;                       // outward unit normal
  return {
    underB: [outerB[0] - nz*t, outerB[1] - ny*t],
    underC: [outerC[0] - nz*t, outerC[1] - ny*t]
  };
}

// Side panel's own cross-section (Y-Z plane, any consistent unit): full
// height at the front edge, flat across to the slope's start, down to knee
// height at the back edge. In insertFromTop / miter modes the slant's own
// outer corners ARE Of/Ob, and the flat top/knee wall fit BETWEEN the
// sides (innerW), so this is a plain 5-point bend reaching Of/Ob directly.
// In the default !insertFromTop mode the flat top and knee wall instead
// span the FULL width (see render()), capping over the side panels the
// same way Cube's own top/bottom already do — so the side panel never
// needs to reach Of/Ob itself, or trace the little step between them and
// rj.outerB/outerC: the now full-width flat top/knee wall cover that
// whole strip (their own material spans clean past the side panel's own
// thickness), leaving the side panel free to stay a plain 5-point bend
// too, just bent at rj.outerB/outerC's height instead of Of/Ob's — no
// step, no "weird corner" where the two would otherwise have to share a
// tiny stub of silhouette. The back edge drops straight down from
// rj.outerC (constant Z) rather than angling back to the TRUE back wall
// (-D/2): the knee wall's own full-width box already covers that last
// t-deep strip on its own, and a diagonal from outerC to -D/2 would cut
// straight through it — a real collision, not just a cosmetic overlap.
function sidePanelPts(D, FD, H, KH, t, rj, squareCorners, insertFromTop){
  const stepped = squareCorners && !insertFromTop;
  return stepped ? [
    [ D/2, -H/2 + t ],
    [ D/2,  rj.outerB[1] ],
    rj.outerB,
    rj.outerC,
    [ rj.outerC[0], -H/2 + t ]
  ] : [
    [ D/2, -H/2 + t ],
    [ D/2,  H/2 ],
    [ D/2 - FD, H/2 ],
    [-D/2, -H/2 + KH ],
    [-D/2, -H/2 + t ]
  ];
}

function roofJoinery(D, FD, H, KH, t, squareCorners, insertFromTop){
  const Of = [D/2 - FD, H/2];
  const Ob = [-D/2, -H/2 + KH];

  let outerB, outerC; // the slant's own actual outer (visible) corners
  let innerB, innerC;
  if(squareCorners){
    if(insertFromTop){
      outerB = Of; outerC = Ob;
      const { underB, underC } = perpConstruction(outerB, outerC, t);
      innerB = crossVertical(underB, underC, Of[0]);     // plumb cut, matches the flat top's own vertical edge
      innerC = crossHorizontal(underB, underC, Ob[1]);   // level cut, matches the knee wall's own horizontal edge
    } else {
      // Anchor to the boxes' own real corners, not Of/Ob — see header.
      outerB = [Of[0], Of[1]-t];       // topInner
      outerC = [Ob[0]+t, Ob[1]];       // backInner
      const { underB, underC } = perpConstruction(outerB, outerC, t);
      // A plain perpendicular offset (underB/underC) stops short of each
      // neighbor's own flat face, leaving a real triangular gap between the
      // slant's own front/back cap and the box's own underside/inner face —
      // zero overlap doesn't mean zero gap, they're independent claims.
      // Extend the underside line past underB/underC until it actually
      // reaches that face: horizontal, at the flat top's own underside
      // height (outerB's own Y — its thickness runs in Y), for the front;
      // vertical, at the knee wall's own inner face (outerC's own Z — its
      // thickness runs in Z), for the back. The slant's cap edges become
      // outerB-to-innerB (still a flat run under the top panel) and
      // outerC-to-innerC (a flat run alongside the knee wall) instead of a
      // plain crosscut — still no compound angle, just a longer flat run.
      innerB = crossHorizontal(underB, underC, outerB[1]);
      innerC = crossVertical(underB, underC, outerC[0]);
    }
  } else {
    outerB = Of; outerC = Ob;
    const runZ = Of[0]-Ob[0], runY = Of[1]-Ob[1];
    const outerLen0 = Math.hypot(runZ, runY);
    const dz = runZ/outerLen0, dy = runY/outerLen0;
    const nz = -dy, ny = dz;           // outward unit normal
    const slopeIn = [-nz, -ny];        // slope segment's own inward normal
    const offB = miterOffset([0,-1], slopeIn, t);   // flat top's own inward normal is straight down
    const offC = miterOffset(slopeIn, [1,0], t);    // knee wall's own inward normal is +Z
    innerB = [Of[0]+offB[0], Of[1]+offB[1]];
    innerC = [Ob[0]+offC[0], Ob[1]+offC[1]];
  }
  const outerLen = Math.hypot(outerB[0]-outerC[0], outerB[1]-outerC[1]);
  const underLen = Math.hypot(innerB[0]-innerC[0], innerB[1]-innerC[1]);
  return { Of, Ob, outerB, outerC, innerB, innerC, outerLen, underLen };
}

export const SlopedShape = {
  id: 'sloped',
  label: 'Sloped roof',

  // Same rectangular footprint as Cube — the slope only reshapes the
  // elevation, not the outline the floor socket needs to follow.
  footprint(params){
    const { width, depth } = params;
    return [
      [-width/2, -depth/2],
      [-width/2,  depth/2],
      [ width/2,  depth/2],
      [ width/2, -depth/2]
    ];
  },

  ringOptions(params){
    return { squareCorners: !!params.square90, referenceAt: { 0:0, 1:0, 2:2, 3:2 } };
  },

  compute(params){
    const { width, height, depth, thickness, kneeHeight, flatDepth, square90, insertFromTop, frontGlass, vent, ventHeight, kick,
            kickHeight, kickGlass, channelGlass, channelDepth, glassOverlap, rateWood, rateGlass } = params;
    const t = thickness;
    const innerW = Math.max(width - 2*t, 1);
    const frontInnerH = Math.max(height - 2*t, 1);
    const squareCorners = !!square90;
    const rj = roofJoinery(depth, flatDepth, height, kneeHeight, t, squareCorners, !!insertFromTop);

    // In the default mode, the flat top and knee wall span the FULL width
    // (capping over the sides, like Cube's own top/bottom) instead of
    // fitting between them — see render()'s own comment for why.
    const roofCapsFullWidth = squareCorners && !insertFromTop;

    const parts = [];
    // sides — full depth like Cube's own reference sides. In
    // insertFromTop/miter modes the top pieces are narrower than full
    // width, fitting BETWEEN the sides (like Cube's own front/back fitting
    // between its sides), so this is a plain 5-point bend reaching the
    // TRUE Of/Ob roofline throughout. In the default mode the flat top and
    // knee wall cap over the sides instead, so the side panel is a plain
    // 5-point bend of its own, just bent at rj.outerB/outerC's height —
    // see sidePanelPts(). Reported as its own bounding w×h (see
    // bboxDims()), not the pentagon's net area — that's the blank it's
    // actually cut from.
    const sidePts = sidePanelPts(depth, flatDepth, height, kneeHeight, t, rj, squareCorners, !!insertFromTop);
    const sideDims = bboxDims(sidePts);
    parts.push({ name:'Side panel (sloped)', w: sideDims.w, h: sideDims.h, qty:2, material:'wood' });

    // top/back — square90 on: plain squared boxes (the slanted piece is
    // the one piece with a genuinely non-90° cut, at both ends), spanning
    // the FULL width in the default mode (capping over the side panels
    // rather than fitting between them, so the side panel never has to
    // trace the small step where the flat top/knee wall meet the slant's
    // own inset corner). Off: both also get a true bisector miter on one
    // edge, same as any other non-90° cut in this app (corner.js's angled
    // wall panels) — still a plain w×h (the bevel barely changes the
    // sheet size needed), just starred to flag that an angle needs
    // checking there too, not just on the slanted piece; unaffected by
    // roofCapsFullWidth, since insertFromTop/miter modes keep fitting
    // between the sides like Cube's own front/back.
    parts.push({ name:'Top panel (flat)' + (squareCorners ? '' : ' *'), w: roofCapsFullWidth ? width : innerW, h:flatDepth, qty:1, material:'wood' });
    // Knee wall's own top always reaches rj.Ob exactly — the shape's true,
    // full-nominal-kneeHeight corner. In insertFromTop mode that's also
    // exactly where the slant's own level cut lands (crossHorizontal fixes
    // it there by construction); in the default mode the knee wall is a
    // plain, unmodified box that was never touched in the first place — see
    // roofJoinery. Either way, a naive kneeHeight-t/-2t guess would either
    // undershoot (a real gap) or not line up with the true corner.
    const kneeWallBottomY = -(height/2 - t);
    const kneeWallHeight = rj.Ob[1] - kneeWallBottomY;
    parts.push({ name:'Back panel (knee wall)' + (squareCorners ? '' : ' *'), w: roofCapsFullWidth ? width : innerW, h:Math.max(kneeWallHeight,1), qty:1, material:'wood' });
    // slanted piece — fits between the side panels (innerW), same as
    // Cube's own front/back fitting between its sides; only ever its own
    // top and bottom edges are angled.
    parts.push({ name:'Slanted roof piece *', w:innerW, h:Math.max(rj.underLen, rj.outerLen), qty:1, material:'wood' });
    parts.push({ name:'Bottom panel', w:width, h:depth, qty:1, material:'wood' });

    // front — glass or wood, same [vent][glass][kick] stack as Cube
    if(frontGlass){
      const L = frontLayout(innerW, frontInnerH, {vent, ventHeight, kick, kickHeight, channelGlass, channelDepth});
      if(vent){
        parts.push({ name:'Ventilation strip', w:innerW, h:L.ventH, qty:1, material:'wood' });
      }
      if(kick){
        parts.push({ name:'Kick panel (soil retainer)', w:innerW, h:L.kickH, qty:1, material: kickGlass ? 'glass' : 'wood' });
      }
      const overlap = Math.max(glassOverlap, 0);
      const paneW = (L.glassW + overlap) / 2;
      parts.push({ name:'Front glass pane (sliding)', w:paneW, h:L.glassH, qty:2, material:'glass' });
      if(L.cd > 0){
        const runLength = 2*innerW + 2*L.midH;
        parts.push({ name:'Glass channel track', w:runLength, h:null, qty:1, material:'hardware', kind:'length' });
      }
    } else {
      parts.push({ name:'Front panel', w:innerW, h:frontInnerH, qty:1, material:'wood' });
    }

    let woodArea = 0, glassArea = 0;
    for(const p of parts){
      if(p.kind === 'length') continue;
      const areaTotal = (p.kind === 'area' ? p.area : (p.w * p.h) / 1e6) * p.qty;
      if(p.material === 'wood') woodArea += areaTotal;
      else glassArea += areaTotal;
    }
    const woodCost = woodArea * rateWood;
    const glassCost = glassArea * rateGlass;
    const total = woodCost + glassCost;

    const invalid = innerW <= 0 || frontInnerH <= 0 || (2*t >= width) || (2*t >= height)
      || kneeHeight <= 0 || kneeHeight > height || (kneeHeight - 2*t) <= 0
      || flatDepth <= 0 || flatDepth >= depth
      || (frontGlass && kick && kickHeight >= frontInnerH)
      || (frontGlass && vent && kick && (ventHeight + kickHeight) >= frontInnerH)
      || (frontGlass && channelGlass && channelDepth > 0 &&
          (frontLayout(innerW, frontInnerH, {vent, ventHeight, kick, kickHeight, channelGlass, channelDepth}).midH <= 2*channelDepth));

    return { parts, woodArea, glassArea, woodCost, glassCost, total, invalid };
  },

  render(group, params, result, helpers){
    const {mm, addBox, addPolygonSide, woodMat, glassMat, trackMat, flagMat} = helpers;
    const {width, height, depth, thickness, kneeHeight, flatDepth, square90, insertFromTop, frontGlass, vent, ventHeight, kick, kickHeight,
           kickGlass, channelGlass, channelDepth, glassOverlap} = params;
    const t = mm(thickness), W = mm(width), H = mm(height), D = mm(depth), KH = mm(kneeHeight), FD = mm(flatDepth);
    const innerW = W - 2*t, frontInnerH = H - 2*t;
    const innerW_mm = width - 2*thickness, frontInnerH_mm = height - 2*thickness;
    const squareCorners = !!square90;

    const rj = roofJoinery(D, FD, H, KH, t, squareCorners, !!insertFromTop);
    // In the default mode, the flat top and knee wall span the FULL width
    // instead of fitting between the sides — capping over them the same
    // way Cube's own top/bottom already do. That's what lets the side
    // panel stay a plain, un-stepped bend (see sidePanelPts() and
    // compute()'s matching comment): the flat top/knee wall's own material
    // now covers the whole strip where the small step between Of/Ob and
    // rj.outerB/outerC would otherwise have to live on the side panel's
    // own silhouette. insertFromTop/miter modes are unaffected — their
    // slant's own corners already sit exactly at Of/Ob, so there's no step
    // to absorb in the first place.
    const roofCapsFullWidth = squareCorners && !insertFromTop;

    // sides — cross-section in the Y-Z plane, extruded along X, full depth
    // like Cube's own reference sides. A plain 5-point bend either way:
    // reaching the TRUE Of/Ob roofline in insertFromTop/miter modes (where
    // the flat top/knee wall fit between the sides), or bent at
    // rj.outerB/outerC's height in the default mode (where they cap over
    // the sides instead) — see sidePanelPts().
    const sidePts = sidePanelPts(D, FD, H, KH, t, rj, squareCorners, !!insertFromTop);
    addPolygonSide(sidePts, t, -(W/2 - t/2), woodMat, undefined, 'Side panel (left)');
    addPolygonSide(sidePts, t,  (W/2 - t/2), woodMat, undefined, 'Side panel (right)');

    if(squareCorners){
      // flat top and knee wall stay simple, unmodified boxes — they don't
      // move at all, in EITHER insertFromTop or the default mode: the
      // slant is what conforms to them, never the other way round — see
      // roofJoinery. Only their WIDTH changes between the two.
      const roofW = roofCapsFullWidth ? W : innerW;
      addBox(roofW, t, FD, 0, H/2 - t/2, D/2 - FD/2, woodMat, undefined, undefined, undefined, 'Top panel (flat)');
      const kneeBottomY = -(H/2 - t);
      const kneeTopY = rj.Ob[1];
      addBox(roofW, kneeTopY - kneeBottomY, t, 0, (kneeTopY + kneeBottomY)/2, -(D/2 - t/2), woodMat, undefined, undefined, undefined, 'Back panel (knee wall)');
    } else {
      // both get a true bisector miter instead, flush against the slanted
      // piece with no overlap — see roofJoinery. That miter is a genuine
      // non-90° cut same as the slant's own, so both panels get flagMat
      // (see below) instead of plain woodMat, matching how corner.js and
      // socket.js already flag "confirm this angle with the manufacturer".
      const flatPts = [[D/2, H/2-t], [D/2, H/2], rj.Of, rj.innerB];
      addPolygonSide(flatPts, innerW, 0, flagMat, undefined, 'Top panel (flat)');
      const kneePts = [[-D/2, -(H/2-t)], rj.Ob, rj.innerC, [-D/2+t, -(H/2-t)]];
      addPolygonSide(kneePts, innerW, 0, flagMat, undefined, 'Back panel (knee wall)');
    }

    // slanted piece — fits between the side panels (innerW), like Cube's
    // own front/back fitting between its sides. Outer corners are
    // rj.outerB/outerC — Of/Ob themselves in insertFromTop/miter modes, or
    // the flat top/knee wall's own real corners (inset from Of/Ob by t) in
    // the default mode; inner corners are rj.innerB/innerC, offset
    // perpendicular from whichever outer corners are in play — see
    // roofJoinery. This piece has a genuinely non-90° cut in EVERY mode
    // (there's no configuration where it's a plain square-cut board), so
    // it always renders in flagMat, the same semi-transparent "check this
    // with whoever's cutting it" flag corner.js/socket.js use for their
    // own non-mitered angled panels — matching the "*" this piece's BOM
    // name already carries.
    addPolygonSide([rj.innerB, rj.outerB, rj.outerC, rj.innerC], innerW, 0, flagMat, undefined, 'Slanted roof piece');

    // bottom — full footprint, flat, same as Cube
    addBox(W, t, D, 0, -(H/2 - t/2), 0, woodMat, undefined, undefined, undefined, 'Bottom panel');

    // front — vent / kick / openable glass, identical stack to Cube's front
    if(frontGlass){
      const L = frontLayout(innerW_mm, frontInnerH_mm, {vent, ventHeight, kick, kickHeight, channelGlass, channelDepth});
      const frontZ = D/2 - t/2;

      if(vent){
        addBox(innerW, mm(L.ventH), t, 0, mm(L.ventY), frontZ, woodMat, undefined, undefined, undefined, 'Ventilation strip');
      }
      if(kick){
        addBox(innerW, mm(L.kickH), t, 0, mm(L.kickY), frontZ,
          kickGlass ? glassMat : woodMat, kickGlass ? 0x6FA8A0 : undefined, undefined, undefined, 'Kick panel');
      }

      const midY = mm(L.midY), midH = mm(L.midH), cd = mm(L.cd);
      if(L.cd > 0){
        const trackDepth = t * 0.8;
        const trackZ = D/2 - trackDepth/2;
        addBox(innerW, cd, trackDepth, 0, midY + midH/2 - cd/2, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (top)');
        addBox(innerW, cd, trackDepth, 0, midY - midH/2 + cd/2, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (bottom)');
        addBox(cd, midH - 2*cd, trackDepth, -(innerW/2 - cd/2), midY, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (left)');
        addBox(cd, midH - 2*cd, trackDepth, (innerW/2 - cd/2), midY, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (right)');
      }
      const overlap = Math.max(glassOverlap, 0);
      const paneW = mm((L.glassW + overlap) / 2);
      const paneOffsetX = mm((L.glassW - overlap) / 4);
      const paneGapZ = mm(6);
      addBox(paneW, mm(L.glassH), mm(4), -paneOffsetX, midY, frontZ - paneGapZ/2, glassMat, 0x6FA8A0, undefined, undefined, 'Front glass pane (left)');
      addBox(paneW, mm(L.glassH), mm(4),  paneOffsetX, midY, frontZ + paneGapZ/2, glassMat, 0x6FA8A0, undefined, undefined, 'Front glass pane (right)');
    } else {
      addBox(innerW, frontInnerH, t, 0, 0, (D/2 - t/2), woodMat, undefined, undefined, undefined, 'Front panel');
    }
  }
};
