// Corner shape: pentagon footprint (a rectangle with one corner sliced off
// diagonally), for units meant to sit flush in a room corner. The cut is
// specified as the two actual wall lengths you'd buy/cut — sideX (the
// front-facing wall segment, along X) and sideZ (the right-side wall
// segment, along Z) — not as "how much gets cut away." That's the
// dimension a builder actually cares about; not a fixed 45°, either, so an
// extreme ratio between them (e.g. a short sideZ relative to sideX) gives a
// shallow, near-flush "14° corner" cut just as easily as a symmetric one.
// Walls stay vertical; this only reshapes the footprint, not the elevation.
//
// Deliberately NOT solved here: the actual joinery angle at the two new
// pentagon corners (where the corner panel meets the front-infill and
// right-side panels). Panel dimensions are nominal, straight-line lengths —
// mitering/beveling that seam for a tight fit is on whoever builds it. A
// future per-part 3D/STEP export is the real fix for that, not this calc.

// cx/cz below are the "setback" the rest of the math is built around
// (how far the diagonal cuts in from the true corner) — derived from the
// user-facing sideX/sideZ wall lengths, not entered directly.
function clampSides(width, depth, sideX, sideZ){
  const cx = Math.min(Math.max(width - sideX, 0), Math.max(width - 1, 0));
  const cz = Math.min(Math.max(depth - sideZ, 0), Math.max(depth - 1, 0));
  return { cx, cz };
}

// Outer pentagon vertices (XZ, mm), corner cut at the +X,+Z corner
function footprintPoints(width, depth, cx, cz){
  return [
    [-width/2, -depth/2],
    [-width/2,  depth/2],
    [ width/2-cx, depth/2],
    [ width/2, depth/2-cz],
    [ width/2, -depth/2]
  ];
}

// Top/bottom panels must stop at the INNER face of the two full-height
// reference walls (left side, right-side) so they sit between them, same as
// cube's top/bottom using innerW instead of width — otherwise they run the
// full outer footprint and physically overlap both side panels by a full
// wall-thickness. The other three edges (back, front-infill, diagonal) are
// thin slices the panel rests on top of in Y, same non-overlap logic as
// cube's back panel, so they stay at the true outer footprint.
function topBottomPoints(width, depth, cx, cz, t){
  return [
    [-(width/2-t), -depth/2],
    [-(width/2-t),  depth/2],
    [ width/2-cx,   depth/2],
    [ width/2-t,    depth/2-cz],
    [ width/2-t,   -depth/2]
  ];
}

function polyArea(pts){
  let a = 0;
  for(let i=0;i<pts.length;i++){
    const [x1,y1] = pts[i], [x2,y2] = pts[(i+1)%pts.length];
    a += x1*y2 - x2*y1;
  }
  return Math.abs(a)/2;
}

// Sliding glass, not structural wood — thin, like cube's front glass (4mm),
// not the wall thickness. Using wall thickness here made the two panes
// thick enough to physically interpenetrate each other and the front-infill
// panel with only a small track gap between them.
const GLASS_THICKNESS_MM = 4;

export const CornerShape = {
  id: 'corner',
  label: 'Corner',

  // See cube.js's footprint() — same contract, used by shared accessories
  // like the floor socket so they follow the actual cut corner instead of
  // a bounding rectangle (which would leave a stumble hazard past the cut).
  footprint(params){
    const { width, depth, sideX, sideZ } = params;
    const { cx, cz } = clampSides(width, depth, sideX, sideZ);
    return footprintPoints(width, depth, cx, cz);
  },

  compute(params){
    const { width, depth, height, thickness, sideX, sideZ, frontGlass, glassOverlap,
            channelGlass, channelDepth, rateWood, rateGlass } = params;
    const t = thickness;
    const { cx, cz } = clampSides(width, depth, sideX, sideZ);
    const innerH = Math.max(height - 2*t, 1);
    const diagLen = Math.hypot(cx, cz);
    // channel track shrinks the actual glass opening, same idea as cube's front glass
    const cd = (frontGlass && channelGlass) ? Math.max(channelDepth, 0) : 0;
    const openLen = Math.max(diagLen - 2*cd, 1);
    const openH = Math.max(innerH - 2*cd, 1);

    const parts = [];
    // Left side panel is the one full-height, fully-uninset reference member.
    // The right side panel is uninset only at its back (reference) end — at
    // its other end it's pulled back by one thickness from the diagonal
    // joint, same reasoning as the front-infill panel below.
    parts.push({ name:'Side panel (left)', w:depth, h:height, qty:1, material:'wood' });
    parts.push({ name:'Side panel (right, cut)', w:Math.max(depth - cz - t, 1), h:height, qty:1, material:'wood' });
    // back panel sits between both side panels, inset by t on each end — same as cube.
    parts.push({ name:'Back panel', w:Math.max(width - 2*t, 1), h:innerH, qty:1, material:'wood' });
    // front-infill is inset by t at the left (side-panel) end as usual, AND
    // pulled back by another t at the diagonal end — without that second
    // pullback, this panel's own thickness physically overlaps the glass/
    // corner panel's thickness right at their shared vertex (real bug, not
    // just an "unsolved miter angle" — the deferred joint is now a small
    // gap you'd trim/fill, not an impossible overlap).
    parts.push({ name:'Front infill panel', w:Math.max(width - cx - 2*t, 1), h:innerH, qty:1, material:'wood' });
    // the angled viewing face — same sliding-pane reasoning as cube's front:
    // a single fixed pane can't open, so glass here is two overlapping panes
    // sliding along the diagonal. A solid (non-glass) corner face has no
    // reason to be split, so it stays one fixed panel.
    if(frontGlass){
      const overlap = Math.max(glassOverlap, 0);
      const paneLen = (openLen + overlap) / 2;
      parts.push({ name:'Corner panel (sliding)', w:paneLen, h:openH, qty:2, material:'glass' });
      if(cd > 0){
        const runLength = 2*diagLen + 2*innerH; // perimeter of the opening the track follows
        parts.push({ name:'Corner channel track', w:runLength, h:null, qty:1, material:'hardware', kind:'length' });
      }
    } else {
      parts.push({ name:'Corner panel', w:diagLen, h:innerH, qty:1, material:'wood' });
    }

    // Top/bottom are pentagon-shaped — reported as area, not w×h (like the
    // channel track's run-length, this is a "not a simple rectangle" part).
    // Exact area of the actual inset panel (matches render() precisely,
    // rather than an outer-footprint approximation).
    const panelArea = Math.max(polyArea(topBottomPoints(width, depth, cx, cz, t)) / 1e6, 0.01);
    parts.push({ name:'Top panel (pentagon)', area:panelArea, qty:1, material:'wood', kind:'area' });
    parts.push({ name:'Bottom panel (pentagon)', area:panelArea, qty:1, material:'wood', kind:'area' });

    let woodArea = 0, glassArea = 0;
    for(const p of parts){
      const a = p.kind === 'area' ? p.area * p.qty : (p.w * p.h / 1e6) * p.qty;
      if(p.material === 'wood') woodArea += a; else glassArea += a;
    }
    const woodCost = woodArea * rateWood;
    const glassCost = glassArea * rateGlass;
    const total = woodCost + glassCost;

    // angle of the corner panel relative to each wall it meets — useful to
    // know ("is this a 14° corner?") even though we don't solve the joint itself
    const angleFromFront = cx > 0 ? Math.atan2(cz, cx) * 180/Math.PI : 90;
    const angleFromRight = 90 - angleFromFront;

    const invalid = cx <= 0 || cz <= 0 || cx >= width || cz >= depth
      || innerH <= 0 || (width - 2*t) <= 0 || (width - cx - t) <= 0
      || (cd > 0 && (diagLen <= 2*cd || innerH <= 2*cd));

    return { parts, woodArea, glassArea, woodCost, glassCost, total, invalid, angleFromFront, angleFromRight };
  },

  render(group, params, result, helpers){
    const { mm, addBox, addPolygon, woodMat, glassMat, trackMat, flagMat } = helpers;
    const { width, depth, height, thickness, frontGlass, glassOverlap, channelGlass, channelDepth } = params;
    const { cx: cx_mm, cz: cz_mm } = clampSides(width, depth, params.sideX, params.sideZ);
    const t = mm(thickness), W = mm(width), D = mm(depth), H = mm(height);
    const cx = mm(cx_mm), cz = mm(cz_mm);
    const innerH = H - 2*t;
    const L = Math.hypot(cx, cz);
    const cd = mm((frontGlass && channelGlass) ? Math.max(channelDepth, 0) : 0);

    // left side panel (full length, reference member)
    addBox(t, H, D, -(W/2 - t/2), 0, 0, woodMat);
    // right side panel — uninset at its back end, pulled back by t at the
    // diagonal end (see the matching note in compute()). Uses flagMat
    // (see-through) because that pulled-back end isn't mitered to the
    // corner panel's actual angle — flags "confirm this cut" rather than
    // presenting an unsolved joint as if it were fully specified.
    const rightLen = (D - cz) - t;
    addBox(t, H, rightLen, (W/2 - t/2), 0, -(cz + t)/2, flagMat, undefined);
    // back panel — inset between both side panels
    addBox(W - 2*t, innerH, t, 0, 0, -(D/2 - t/2), woodMat);
    // front infill — inset at the left (side-panel) end, pulled back by t
    // again at the diagonal end (see compute()); same flagMat reasoning.
    const frontInfillW = (W - cx) - 2*t;
    addBox(frontInfillW, innerH, t, -cx/2, 0, D/2 - t/2, flagMat, undefined);
    // corner (diagonal) panel — rotated to align with the P3→P4 edge, inset
    // inward along that edge's own outward normal
    const nx = cz / L, nz = cx / L;              // outward unit normal
    const dx = cx / L, dz = -cz / L;             // unit direction along P3->P4
    const midX = W/2 - cx/2 - nx*t/2, midZ = D/2 - cz/2 - nz*t/2;
    const rotY = Math.atan2(cz, cx);

    if(cd > 0){
      // channel track frame — thin strips ringing the opening the glass
      // seats into, same idea as cube's, but in the rotated tangent/normal
      // frame instead of plain X/Z
      const trackDepth = t * 0.8;
      const halfLen = L/2, halfH = innerH/2;
      addBox(L, cd, trackDepth, midX, halfH - cd/2, midZ, trackMat, undefined, rotY); // top
      addBox(L, cd, trackDepth, midX, -(halfH - cd/2), midZ, trackMat, undefined, rotY); // bottom
      addBox(cd, innerH - 2*cd, trackDepth,
        midX - dx*(halfLen - cd/2), 0, midZ - dz*(halfLen - cd/2), trackMat, undefined, rotY); // near end
      addBox(cd, innerH - 2*cd, trackDepth,
        midX + dx*(halfLen - cd/2), 0, midZ + dz*(halfLen - cd/2), trackMat, undefined, rotY); // far end
    }

    // the actual opening the glass (or solid panel) sits in — shrunk by the
    // channel track's insertion depth on every side it's captured by, same
    // reasoning as cube's glassW/glassH
    const openLen = Math.max(L - 2*cd, 0.001);
    const openH = Math.max(innerH - 2*cd, 0.001);

    if(frontGlass){
      // two sliding panes on separate parallel tracks, overlapping in the middle
      const glassT = mm(GLASS_THICKNESS_MM);
      const overlap = Math.max(mm(glassOverlap), 0);
      const paneLen = (openLen + overlap) / 2;
      const along = (openLen - overlap) / 4;
      const gap = mm(6) / 2; // separates the two tracks visually/physically
      addBox(paneLen, openH, glassT, midX - dx*along - nx*gap, 0, midZ - dz*along - nz*gap, glassMat, 0x6FA8A0, rotY);
      addBox(paneLen, openH, glassT, midX + dx*along + nx*gap, 0, midZ + dz*along + nz*gap, glassMat, 0x6FA8A0, rotY);
    } else {
      addBox(L, innerH, t, midX, 0, midZ, flagMat, undefined, rotY);
    }

    // top / bottom — inset between the two reference side walls, matching compute()
    const pts = topBottomPoints(width, depth, cx_mm, cz_mm, thickness).map(([x,z]) => [mm(x), mm(z)]);
    addPolygon(pts, t, H/2 - t/2, woodMat);
    addPolygon(pts, t, -(H/2 - t/2), woodMat);
  }
};
