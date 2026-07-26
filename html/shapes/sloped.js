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
// and knee wall as plain, simple square-cut boxes, with the slanted piece's
// own two ends tucked a little *under* them (a small, invisible overlap —
// see roofJoinery); OFF gives all three pieces a true bisector miter instead,
// so they meet in one continuous flush plane with no overlap, at the cost of
// an angled cut on the flat top and knee wall too, not just the slanted
// piece.

import { frontLayout } from './cube.js';

function polyArea(pts){
  let a = 0;
  for(let i=0;i<pts.length;i++){
    const [x1,y1] = pts[i], [x2,y2] = pts[(i+1)%pts.length];
    a += x1*y2 - x2*y1;
  }
  return Math.abs(a)/2;
}

function norm(v){ const l = Math.hypot(v[0], v[1]) || 1; return [v[0]/l, v[1]/l]; }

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
// raw mm from compute(), meters from render()). The OUTER (visible) surface
// always runs through the flat top's own true corner (Of) and the knee
// wall's own true corner (Ob) exactly — that's the shape's actual
// dimensions, unaffected by joinery style. squareCorners picks how the
// UNDERSIDE is cut at those same two points:
//  - true: a plain perpendicular offset from Of/Ob — the flat top and knee
//    wall stay simple squared boxes, and the slanted piece's own ends,
//    cut square to its own face, simply tuck a little under/behind them.
//    Overlapping solid wood is invisible, so that's harmless, not a defect.
//  - false: a true bisector miter at both joints (innerB, innerC), so all
//    three pieces meet in one continuous flush plane with zero overlap.
function roofJoinery(D, FD, H, KH, t, squareCorners){
  const Of = [D/2 - FD, H/2];
  const Ob = [-D/2, -H/2 + KH];
  const runZ = Of[0]-Ob[0], runY = Of[1]-Ob[1];
  const outerLen = Math.hypot(runZ, runY);
  const dz = runZ/outerLen, dy = runY/outerLen; // unit direction, back -> front
  const nz = -dy, ny = dz;                       // outward unit normal
  const slopeIn = [-nz, -ny];                     // slope segment's own inward normal

  let innerB, innerC;
  if(squareCorners){
    innerB = [Of[0] - nz*t, Of[1] - ny*t];
    innerC = [Ob[0] - nz*t, Ob[1] - ny*t];
  } else {
    const offB = miterOffset([0,-1], slopeIn, t);       // flat top's own inward normal is straight down
    const offC = miterOffset(slopeIn, [1,0], t);        // knee wall's own inward normal is +Z
    innerB = [Of[0]+offB[0], Of[1]+offB[1]];
    innerC = [Ob[0]+offC[0], Ob[1]+offC[1]];
  }
  const underLen = Math.hypot(innerB[0]-innerC[0], innerB[1]-innerC[1]);
  return { Of, Ob, innerB, innerC, outerLen, underLen };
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
    const { width, height, depth, thickness, kneeHeight, flatDepth, square90, frontGlass, vent, ventHeight, kick,
            kickHeight, kickGlass, channelGlass, channelDepth, glassOverlap, rateWood, rateGlass } = params;
    const t = thickness;
    const innerW = Math.max(width - 2*t, 1);
    const frontInnerH = Math.max(height - 2*t, 1);
    const squareCorners = !!square90;
    const rj = roofJoinery(depth, flatDepth, height, kneeHeight, t, squareCorners);

    const parts = [];
    // sides — 5-sided profile, full depth like Cube's own reference sides —
    // reported as area, not a simple w×h. Both top pieces (flat cap and
    // slanted) are narrower than full width, fitting BETWEEN the sides
    // (like Cube's own front/back fitting between its sides) rather than
    // capping over them — so the side panel is the one consistent, full-
    // extent reference member the whole way from front to back, reaching
    // the TRUE (un-inset) roofline throughout. One clean bend at the
    // transition (front flat run meeting the slope), not a step.
    const sidePts = [
      [ depth/2, -(height/2 - t) ],
      [ depth/2,   height/2 ],
      [ depth/2 - flatDepth, height/2 ],
      [-depth/2, -(height/2 - kneeHeight) ],
      [-depth/2, -(height/2 - t) ]
    ];
    const sideArea = polyArea(sidePts) / 1e6;
    parts.push({ name:'Side panel (sloped)', area: Math.max(sideArea, 0.01), qty:2, material:'wood', kind:'area' });

    // top/back — square90 on: plain squared boxes. Off: both also get a
    // true bisector miter on one edge, same as any other non-90° cut in
    // this app (corner.js's angled wall panels) — still a plain w×h (the
    // bevel barely changes the sheet size needed), just starred to flag
    // that an angle needs checking there too, not just on the slanted piece.
    // Fits between the side panels (innerW), same as the slanted piece and
    // Cube's own front/back — not full width, so the side panels can be
    // the one consistent reference member top to bottom, front to back.
    parts.push({ name:'Top panel (flat)' + (squareCorners ? '' : ' *'), w:innerW, h:flatDepth, qty:1, material:'wood' });
    // Knee wall's own top: in square90=on mode this must reach at least
    // rj.innerC's height — the slanted piece's own underside corner there —
    // not just kneeHeight-t. A plain vertical inset-by-t (kneeHeight-2t)
    // undershoots that whenever the roof actually slopes (the underside
    // offset is perpendicular to the slope, not vertical), leaving a real
    // gap between the two panels. Off mode already builds this as a quad
    // reaching the TRUE corner (rj.Ob) at the top, one inset-by-t at the
    // bottom — so its safe/longer dimension is kneeHeight-t, not -2t.
    const kneeWallBottomY = -(height/2 - t);
    const kneeWallHeight = squareCorners
      ? rj.innerC[1] - kneeWallBottomY
      : rj.Ob[1] - kneeWallBottomY;
    parts.push({ name:'Back panel (knee wall)' + (squareCorners ? '' : ' *'), w:innerW, h:Math.max(kneeWallHeight,1), qty:1, material:'wood' });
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
    const {mm, addBox, addPolygonSide, woodMat, glassMat, trackMat} = helpers;
    const {width, height, depth, thickness, kneeHeight, flatDepth, square90, frontGlass, vent, ventHeight, kick, kickHeight,
           kickGlass, channelGlass, channelDepth, glassOverlap} = params;
    const t = mm(thickness), W = mm(width), H = mm(height), D = mm(depth), KH = mm(kneeHeight), FD = mm(flatDepth);
    const innerW = W - 2*t, frontInnerH = H - 2*t;
    const innerW_mm = width - 2*thickness, frontInnerH_mm = height - 2*thickness;
    const squareCorners = !!square90;

    // sides — 5-sided cross-section in the Y-Z plane, extruded along X, full
    // depth like Cube's own reference sides. Both top pieces fit between
    // the sides (innerW) rather than capping over them, so the side panel
    // reaches the TRUE roofline the whole way front to back — one clean
    // bend at the transition, not a step — see compute()'s comment.
    const sidePts = [
      [ D/2, -H/2 + t ],          // bottom-front
      [ D/2,  H/2 ],              // top-front — TRUE height now
      [ D/2 - FD, H/2 ],          // transition — TRUE roofline
      [-D/2, -H/2 + KH ],         // top-back — TRUE corner
      [-D/2, -H/2 + t ]           // bottom-back
    ];
    addPolygonSide(sidePts, t, -(W/2 - t/2), woodMat, undefined, 'Side panel (left)');
    addPolygonSide(sidePts, t,  (W/2 - t/2), woodMat, undefined, 'Side panel (right)');

    const rj = roofJoinery(D, FD, H, KH, t, squareCorners);

    if(squareCorners){
      // flat top — fits between the sides (innerW), simple square-cut box
      addBox(innerW, t, FD, 0, H/2 - t/2, D/2 - FD/2, woodMat, undefined, undefined, undefined, 'Top panel (flat)');
      // knee wall — bottom inset by thickness as usual, but its TOP must
      // reach rj.innerC's own height, not a plain vertical inset-by-t
      // (KH-t): the slanted piece's underside meets it at innerC, offset
      // perpendicular to the slope rather than straight down, so a simple
      // -t undershoots it and leaves a gap for any actual slope angle.
      const kneeBottomY = -(H/2 - t);
      const kneeTopY = rj.innerC[1];
      addBox(innerW, kneeTopY - kneeBottomY, t, 0, (kneeTopY + kneeBottomY)/2, -(D/2 - t/2), woodMat, undefined, undefined, undefined, 'Back panel (knee wall)');
    } else {
      // both get a true bisector miter instead, flush against the slanted
      // piece with no overlap — see roofJoinery
      const flatPts = [[D/2, H/2-t], [D/2, H/2], rj.Of, rj.innerB];
      addPolygonSide(flatPts, innerW, 0, woodMat, undefined, 'Top panel (flat)');
      const kneePts = [[-D/2, -(H/2-t)], rj.Ob, rj.innerC, [-D/2+t, -(H/2-t)]];
      addPolygonSide(kneePts, innerW, 0, woodMat, undefined, 'Back panel (knee wall)');
    }

    // slanted piece — fits between the side panels (innerW), like Cube's
    // own front/back fitting between its sides; cut plumb-ish at the front
    // and level-ish at the back (or true-mitered, per square90) so it meets
    // the flat top and knee wall with no visible gap — see roofJoinery.
    addPolygonSide([rj.innerB, rj.Of, rj.Ob, rj.innerC], innerW, 0, woodMat, undefined, 'Slanted roof piece');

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
