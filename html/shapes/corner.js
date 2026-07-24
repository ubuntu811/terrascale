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
    const { width, depth, height, thickness, sideX, sideZ, frontGlass, glassOverlap, rateWood, rateGlass } = params;
    const t = thickness;
    const { cx, cz } = clampSides(width, depth, sideX, sideZ);
    const innerH = Math.max(height - 2*t, 1);
    const diagLen = Math.hypot(cx, cz);

    const parts = [];
    // left + shortened-right side panels are the reference members (full
    // height, uninset) — same role cube's two side panels play.
    parts.push({ name:'Side panel (left)', w:depth, h:height, qty:1, material:'wood' });
    parts.push({ name:'Side panel (right, cut)', w:Math.max(depth - cz, 1), h:height, qty:1, material:'wood' });
    // back panel sits between both side panels, inset by t on each end — same as cube.
    parts.push({ name:'Back panel', w:Math.max(width - 2*t, 1), h:innerH, qty:1, material:'wood' });
    // front-infill sits between the left side panel and the cut corner — inset
    // only at the side-panel end, per the deferred-joint note above.
    parts.push({ name:'Front infill panel', w:Math.max(width - cx - t, 1), h:innerH, qty:1, material:'wood' });
    // the angled viewing face — same sliding-pane reasoning as cube's front:
    // a single fixed pane can't open, so glass here is two overlapping panes
    // sliding along the diagonal. A solid (non-glass) corner face has no
    // reason to be split, so it stays one fixed panel.
    if(frontGlass){
      const overlap = Math.max(glassOverlap, 0);
      const paneLen = (diagLen + overlap) / 2;
      parts.push({ name:'Corner panel (sliding)', w:paneLen, h:innerH, qty:2, material:'glass' });
    } else {
      parts.push({ name:'Corner panel', w:diagLen, h:innerH, qty:1, material:'wood' });
    }

    // Top/bottom are pentagon-shaped — reported as area, not w×h (like the
    // channel track's run-length, this is a "not a simple rectangle" part).
    // First-order inward-offset approximation: exact for a rectangle, a
    // small over/under-estimate right at the cut corner — fine given the
    // joint there isn't precision-solved anyway (see module note).
    const outerArea = (width*depth - (cx*cz)/2) / 1e6;
    const perimeter = 2*depth + 2*width - cx - cz + diagLen;
    const panelArea = Math.max(outerArea - (perimeter * t) / 1e6, 0.01);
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
      || innerH <= 0 || (width - 2*t) <= 0 || (width - cx - t) <= 0;

    return { parts, woodArea, glassArea, woodCost, glassCost, total, invalid, angleFromFront, angleFromRight };
  },

  render(group, params, result, helpers){
    const { mm, addBox, addPolygon, woodMat, glassMat } = helpers;
    const { width, depth, height, thickness, frontGlass, glassOverlap } = params;
    const { cx: cx_mm, cz: cz_mm } = clampSides(width, depth, params.sideX, params.sideZ);
    const t = mm(thickness), W = mm(width), D = mm(depth), H = mm(height);
    const cx = mm(cx_mm), cz = mm(cz_mm);
    const innerH = H - 2*t;
    const L = Math.hypot(cx, cz);

    // outer pentagon vertices in the XZ plane (meters), corner cut at +X,+Z
    const [P1, P2, P3, P4, P5] = footprintPoints(width, depth, cx_mm, cz_mm).map(([x,z]) => [mm(x), mm(z)]);

    // left side panel (full length, reference member)
    addBox(t, H, D, -(W/2 - t/2), 0, 0, woodMat);
    // right side panel (shortened by the cut, still uninset)
    const rightLen = D - cz;
    addBox(t, H, rightLen, (W/2 - t/2), 0, -cz/2, woodMat);
    // back panel — inset between both side panels
    addBox(W - 2*t, innerH, t, 0, 0, -(D/2 - t/2), woodMat);
    // front infill — inset at the left (side-panel) end only
    const frontInfillW = (W - cx) - t;
    addBox(frontInfillW, innerH, t, (t - cx)/2, 0, D/2 - t/2, woodMat);
    // corner (diagonal) panel — rotated to align with the P3→P4 edge, inset
    // inward along that edge's own outward normal
    const nx = cz / L, nz = cx / L;              // outward unit normal
    const dx = cx / L, dz = -cz / L;             // unit direction along P3->P4
    const midX = W/2 - cx/2 - nx*t/2, midZ = D/2 - cz/2 - nz*t/2;
    const rotY = Math.atan2(cz, cx);
    if(frontGlass){
      // two sliding panes on separate parallel tracks, overlapping in the middle
      const overlap = Math.max(mm(glassOverlap), 0);
      const paneLen = (L + overlap) / 2;
      const along = (L - overlap) / 4;
      const gap = mm(6) / 2; // separates the two tracks visually/physically
      addBox(paneLen, innerH, t, midX - dx*along - nx*gap, 0, midZ - dz*along - nz*gap, glassMat, 0x6FA8A0, rotY);
      addBox(paneLen, innerH, t, midX + dx*along + nx*gap, 0, midZ + dz*along + nz*gap, glassMat, 0x6FA8A0, rotY);
    } else {
      addBox(L, innerH, t, midX, 0, midZ, woodMat, undefined, rotY);
    }

    // top / bottom — pentagon-shaped, same nominal footprint as compute()
    const pts = [P1, P2, P3, P4, P5];
    addPolygon(pts, t, H/2 - t/2, woodMat);
    addPolygon(pts, t, -(H/2 - t/2), woodMat);
  }
};
