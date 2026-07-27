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
// The four flat walls (left, front-infill, right-side, back) are built as
// true mitered panels via ringPanels() — see geom.js. Two panels built that
// way from the same footprint always share their end points exactly, so
// they close with zero gap and zero overlap at any corner angle, including
// the two genuinely non-90° ones (front-infill–diagonal, diagonal–right-
// side) where the actual cut angle depends on the user's own sideX/sideZ
// numbers. The drawing shows that real angle; the cut list reports the
// longer (outer) edge with a `*` — order that, then miter to the shown
// shape (you can always remove material, not add it back).

import { ringPanels } from './geom.js';
import { frontLayout } from './cube.js';

function clampSides(width, depth, sideX, sideZ){
  const cx = Math.min(Math.max(width - sideX, 0), Math.max(width - 1, 0));
  const cz = Math.min(Math.max(depth - sideZ, 0), Math.max(depth - 1, 0));
  return { cx, cz };
}

// Outer pentagon vertices (XZ, mm), corner cut at the +X,+Z corner. Edge
// order: 0 left, 1 front-infill, 2 diagonal, 3 right-side, 4 back.
function footprintPoints(width, depth, cx, cz){
  return [
    [-width/2, -depth/2],
    [-width/2,  depth/2],
    [ width/2-cx, depth/2],
    [ width/2, depth/2-cz],
    [ width/2, -depth/2]
  ];
}

// Bounding w×h of a non-rectangular profile — what actually gets ordered
// and cut from, not the polygon's own net area. No vendor charges for the
// trimmed-away corner as if it were free, so the cut list (and the cost
// it drives) should reflect the blank's real size, not the shape's area.
function bboxDims(pts){
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

// Sliding glass, not structural wood — thin, like cube's front glass (4mm),
// not the wall thickness. Using wall thickness here made the two panes
// thick enough to physically interpenetrate each other and the front-infill
// panel with only a small track gap between them.
const GLASS_THICKNESS_MM = 4;

const WALL_NAMES = ['Side panel (left)', 'Front infill panel', null, 'Side panel (right, cut)', 'Back panel'];

// Which edge is the full-length "reference" one at each 90° vertex — the
// other is crosscut short to butt against it, so its seam is hidden behind
// the reference edge's own uncut corner. left (0) and back (4) sit flush
// against the room's actual walls once installed — nobody ever sees that
// side — so front-infill (1) and right-side (3), the two faces that DO
// show, get the clean full-length corner instead, matching how a person
// building this would naturally hide the ugly joint behind the visible
// one rather than the other way round. The P1 vertex (left×back) is
// entirely hidden either way, so which of the two "wins" there is
// arbitrary — left is picked only because exactly one edge per 90° vertex
// must be named, or that corner is left uncovered. Only meaningful when
// params.square90 is on; the two genuinely non-90° corners (front-infill–
// diagonal, diagonal–right-side) always miter regardless, there's no
// square alternative for those.
const REFERENCE_AT = { 0: 0, 1: 1, 4: 3 };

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

  // Exposed so shared accessories (the floor socket) can build with the same
  // reference/square-corner preference the walls use below.
  ringOptions(params){
    return { squareCorners: !!params.square90, referenceAt: REFERENCE_AT };
  },

  compute(params){
    const { width, depth, height, thickness, sideX, sideZ, frontGlass, vent, ventHeight,
            kick, kickHeight, kickGlass, glassOverlap,
            channelGlass, channelDepth, rateWood, rateGlass } = params;
    const t = thickness;
    const { cx, cz } = clampSides(width, depth, sideX, sideZ);
    const innerH = Math.max(height - 2*t, 1);
    const footprintMM = footprintPoints(width, depth, cx, cz);
    const panels = ringPanels(footprintMM, 0, t, this.ringOptions(params));
    const diagLen = panels[2].outerLen; // true P3-P4 distance

    const parts = [];
    panels.forEach((p, i) => {
      if(i === 2) return; // diagonal — reported separately below
      const name = WALL_NAMES[i] + (p.needsCut ? ' *' : '');
      parts.push({ name, w:Math.max(p.outerLen, p.innerLen, 1), h:innerH, qty:1, material:'wood' });
    });
    // the angled viewing face stacks the same way cube's front does: [vent
    // strip] [openable glass, in channel] [kick panel] — only meaningful
    // alongside glass, same as cube (a solid face has no zone to open, so
    // it stays one fixed panel, no vent/kick split).
    if(frontGlass){
      const L = frontLayout(diagLen, innerH, { vent, ventHeight, kick, kickHeight, channelGlass, channelDepth });
      if(vent){
        parts.push({ name:'Ventilation strip', w:diagLen, h:L.ventH, qty:1, material:'wood' });
      }
      if(kick){
        parts.push({ name:'Kick panel (soil retainer)', w:diagLen, h:L.kickH, qty:1, material: kickGlass ? 'glass' : 'wood' });
      }
      // same sliding-pane reasoning as cube's front: a single fixed pane
      // can't open, so glass here is two overlapping panes sliding along
      // the diagonal.
      const overlap = Math.max(glassOverlap, 0);
      const paneLen = (L.glassW + overlap) / 2;
      parts.push({ name:'Corner panel (sliding)', w:paneLen, h:L.glassH, qty:2, material:'glass' });
      if(L.cd > 0){
        const runLength = 2*diagLen + 2*L.midH; // perimeter of the openable zone the track follows
        parts.push({ name:'Corner channel track', w:runLength, h:null, qty:1, material:'hardware', kind:'length' });
      }
    } else {
      const diag = panels[2];
      const name = 'Corner panel' + (diag.needsCut ? ' *' : '');
      parts.push({ name, w:Math.max(diag.outerLen, diag.innerLen, 1), h:innerH, qty:1, material:'wood' });
    }

    // Top/bottom are pentagon-shaped — reported as their own bounding w×h
    // (the corner-cut pentagon's own extremes never exceed the original
    // width×depth rectangle, since the cut only removes an interior
    // corner, not a full edge), not the pentagon's own net area: that's
    // the actual blank whoever's cutting this starts from, same as any
    // other non-90° panel in this app. They're the full-footprint
    // reference members, capping over the walls (which now reach the true
    // footprint exactly, mitered, so top/bottom sits flush all the way
    // round with no unsupported overhang).
    const panelDims = bboxDims(footprintMM);
    parts.push({ name:'Top panel (pentagon)', w:panelDims.w, h:panelDims.h, qty:1, material:'wood' });
    parts.push({ name:'Bottom panel (pentagon)', w:panelDims.w, h:panelDims.h, qty:1, material:'wood' });

    let woodArea = 0, glassArea = 0;
    for(const p of parts){
      const a = p.kind === 'area' ? p.area * p.qty : (p.w * p.h / 1e6) * p.qty;
      if(p.material === 'wood') woodArea += a; else glassArea += a;
    }
    const woodCost = woodArea * rateWood;
    const glassCost = glassArea * rateGlass;
    const total = woodCost + glassCost;

    // angle of the corner panel relative to each wall it meets — useful to
    // know ("is this a 14° corner?") even though the joint itself is a
    // straight-cut miter, not curved
    const angleFromFront = cx > 0 ? Math.atan2(cz, cx) * 180/Math.PI : 90;
    const angleFromRight = 90 - angleFromFront;

    const invalid = cx <= 0 || cz <= 0 || cx >= width || cz >= depth
      || innerH <= 0 || (width - 2*t) <= 0 || panels[1].innerLen <= 0 || panels[3].innerLen <= 0
      || (frontGlass && kick && kickHeight >= innerH)
      || (frontGlass && vent && kick && (ventHeight + kickHeight) >= innerH)
      || (frontGlass && channelGlass && channelDepth > 0 &&
          frontLayout(diagLen, innerH, { vent, ventHeight, kick, kickHeight, channelGlass, channelDepth }).midH <= 2*channelDepth);

    return { parts, woodArea, glassArea, woodCost, glassCost, total, invalid, angleFromFront, angleFromRight };
  },

  render(group, params, result, helpers){
    const { mm, addBox, addPolygon, woodMat, glassMat, trackMat, flagMat } = helpers;
    const { width, depth, height, thickness, frontGlass, vent, ventHeight, kick, kickHeight, kickGlass,
            glassOverlap, channelGlass, channelDepth } = params;
    const { cx: cx_mm, cz: cz_mm } = clampSides(width, depth, params.sideX, params.sideZ);
    const t = mm(thickness), H = mm(height);
    const innerH = H - 2*t;
    const footprintMM = footprintPoints(width, depth, cx_mm, cz_mm);
    const panels = ringPanels(footprintMM, 0, params.thickness, this.ringOptions(params));

    // left / front-infill / right-side / back — true mitered panels, each
    // sharing its end points exactly with its neighbor, so they close with
    // no gap or overlap regardless of the corner angle at either end.
    panels.forEach((p, i) => {
      if(i === 2) return; // diagonal — handled below (glass/solid + track)
      const quad = p.quad.map(([x,z]) => [mm(x), mm(z)]);
      addPolygon(quad, innerH, 0, p.needsCut ? flagMat : woodMat, undefined, undefined, WALL_NAMES[i]);
    });

    // corner (diagonal) panel/opening — rotated to align with the true
    // P3→P4 edge, inset inward along that edge's own outward normal. Length
    // is the true, un-fudged P3-P4 distance — front-infill/right-side now
    // reach exactly that far themselves (see panels above), so this needs
    // no extension to meet them.
    const W = mm(width), D = mm(depth);
    const cx = mm(cx_mm), cz = mm(cz_mm);
    const L = mm(panels[2].outerLen);
    const nx = cz / L, nz = cx / L;              // outward unit normal
    const dx = cx / L, dz = -cz / L;             // unit direction along P3->P4
    const midX = W/2 - cx/2 - nx*t/2, midZ = D/2 - cz/2 - nz*t/2;
    const rotY = Math.atan2(cz, cx);

    if(frontGlass){
      // same [vent strip] [openable, in channel] [kick panel] stack as
      // cube's front — see frontLayout — just in this panel's own local Y
      // (vent/kick don't shift in the tangent/normal plane, only in height)
      const layout = frontLayout(panels[2].outerLen, height - 2*thickness,
        { vent, ventHeight, kick, kickHeight, channelGlass, channelDepth });
      const midY = mm(layout.midY), midH = mm(layout.midH), cd = mm(layout.cd);

      if(vent){
        addBox(L, mm(layout.ventH), t, midX, mm(layout.ventY), midZ, woodMat, undefined, rotY, undefined, 'Ventilation strip');
      }
      if(kick){
        addBox(L, mm(layout.kickH), t, midX, mm(layout.kickY), midZ,
          kickGlass ? glassMat : woodMat, kickGlass ? 0x6FA8A0 : undefined, rotY, undefined, 'Kick panel');
      }

      if(cd > 0){
        // channel track frame — thin strips ringing the opening the glass
        // seats into, same idea as cube's, but in the rotated tangent/normal
        // frame instead of plain X/Z
        const trackDepth = t * 0.8;
        const halfLen = L/2, halfMidH = midH/2;
        addBox(L, cd, trackDepth, midX, midY + halfMidH - cd/2, midZ, trackMat, undefined, rotY, undefined, 'Corner channel track (top)'); // top
        addBox(L, cd, trackDepth, midX, midY - (halfMidH - cd/2), midZ, trackMat, undefined, rotY, undefined, 'Corner channel track (bottom)'); // bottom
        addBox(cd, midH - 2*cd, trackDepth,
          midX - dx*(halfLen - cd/2), midY, midZ - dz*(halfLen - cd/2), trackMat, undefined, rotY, undefined, 'Corner channel track (near)'); // near end
        addBox(cd, midH - 2*cd, trackDepth,
          midX + dx*(halfLen - cd/2), midY, midZ + dz*(halfLen - cd/2), trackMat, undefined, rotY, undefined, 'Corner channel track (far)'); // far end
      }

      // the actual opening the glass sits in — shrunk by the channel
      // track's insertion depth on every side it's captured by, same
      // reasoning as cube's glassW/glassH
      const openLen = Math.max(L - 2*cd, 0.001);
      const openH = Math.max(midH - 2*cd, 0.001);

      // two sliding panes on separate parallel tracks, overlapping in the middle
      const glassT = mm(GLASS_THICKNESS_MM);
      const overlap = Math.max(mm(glassOverlap), 0);
      const paneLen = (openLen + overlap) / 2;
      const along = (openLen - overlap) / 4;
      const gap = mm(6) / 2; // separates the two tracks visually/physically
      addBox(paneLen, openH, glassT, midX - dx*along - nx*gap, midY, midZ - dz*along - nz*gap, glassMat, 0x6FA8A0, rotY, undefined, 'Corner panel (sliding, near)');
      addBox(paneLen, openH, glassT, midX + dx*along + nx*gap, midY, midZ + dz*along + nz*gap, glassMat, 0x6FA8A0, rotY, undefined, 'Corner panel (sliding, far)');
    } else {
      addBox(L, innerH, t, midX, 0, midZ, flagMat, undefined, rotY, undefined, 'Corner panel');
    }

    // top / bottom — full outer footprint, cap over the walls (which now
    // reach the true footprint exactly, mitered, so this sits flush all
    // the way round with no unsupported overhang)
    const pts = footprintMM.map(([x,z]) => [mm(x), mm(z)]);
    addPolygon(pts, t, H/2 - t/2, woodMat, undefined, undefined, 'Top panel (pentagon)');
    addPolygon(pts, t, -(H/2 - t/2), woodMat, undefined, undefined, 'Bottom panel (pentagon)');
  }
};
