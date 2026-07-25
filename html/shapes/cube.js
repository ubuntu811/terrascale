// Cube shape: 4 sides + top/bottom, optional front glass with vent/kick/channel-track zones.
//
// compute() is a pure function of params (no DOM/THREE) so it can run
// anywhere — a browser, a future Node backend re-verifying a price, etc. —
// without depending on this being a webpage.

// Front face stacks, top to bottom: [vent strip] [openable glass, in channel] [kick panel].
// The kick panel is a fixed, non-opening panel so substrate/soil doesn't spill out
// every time the glass is opened. Both the BOM calc and the 3D render read this
// same function so the numbers can never drift apart. Shared with corner.js's
// diagonal face — purely geometric (a width + a height in, some zone heights
// out), nothing cube-specific about it.
export function frontLayout(innerW, innerH, p){
  const ventH = p.vent ? Math.min(Math.max(p.ventHeight, 0), innerH) : 0;
  const kickH = p.kick ? Math.min(Math.max(p.kickHeight, 0), innerH) : 0;
  const midH  = Math.max(innerH - ventH - kickH, 1);
  const midY  = (kickH - ventH) / 2;      // center of the openable zone, relative to front center
  const ventY = innerH/2 - ventH/2;
  const kickY = -innerH/2 + kickH/2;
  const cd    = p.channelGlass ? Math.max(p.channelDepth, 0) : 0;
  const glassW = Math.max(innerW - 2*cd, 1);
  const glassH = Math.max(midH - 2*cd, 1);
  return { ventH, kickH, midH, midY, ventY, kickY, glassW, glassH, cd };
}

export const CubeShape = {
  id: 'cube',
  label: 'Cube',

  // Outer footprint in the XZ plane (mm) — used by shared accessories like
  // the floor socket, which need to know the shape's outline without caring
  // about its internal wall/glass layout. Edge order: 0 left, 1 front,
  // 2 right, 3 back.
  footprint(params){
    const { width, depth } = params;
    return [
      [-width/2, -depth/2],
      [-width/2,  depth/2],
      [ width/2,  depth/2],
      [ width/2, -depth/2]
    ];
  },

  // Exposed so the floor socket can build with the same reference/square-
  // corner preference the walls already use above: left and right run full
  // depth (reference at every corner they touch), front and back are
  // crosscut short by one thickness at each end to fit between them.
  ringOptions(params){
    return { squareCorners: !!params.square90, referenceAt: { 0:0, 1:0, 2:2, 3:2 } };
  },

  compute(params){
    const {width, height, depth, thickness, frontGlass, vent, ventHeight, kick, kickHeight, kickGlass,
           channelGlass, channelDepth, glassOverlap, rateWood, rateGlass} = params;
    const t = thickness;
    const innerW = Math.max(width - 2*t, 1);
    const innerH = Math.max(height - 2*t, 1);

    const parts = [];
    // Top/bottom are now the full-width reference members, sides fit between
    // them (inset in height) — top caps over the sides rather than sides
    // reaching flush with the top, so end grain on the side panels stays
    // tucked under cover instead of exposed at the seam where condensation
    // would run.
    parts.push({ name:'Side panel', w:depth, h:innerH, qty:2, material:'wood' });
    // top / bottom
    parts.push({ name:'Top panel', w:width, h:depth, qty:1, material:'wood' });
    parts.push({ name:'Bottom panel', w:width, h:depth, qty:1, material:'wood' });
    // back
    parts.push({ name:'Back panel', w:innerW, h:innerH, qty:1, material:'wood' });

    // front — glass or wood
    if(frontGlass){
      const L = frontLayout(innerW, innerH, {vent, ventHeight, kick, kickHeight, channelGlass, channelDepth});
      if(vent){
        parts.push({ name:'Ventilation strip', w:innerW, h:L.ventH, qty:1, material:'wood' });
      }
      if(kick){
        parts.push({ name:'Kick panel (soil retainer)', w:innerW, h:L.kickH, qty:1, material: kickGlass ? 'glass' : 'wood' });
      }
      // Glass sits inside a channel/track on every side it's captured by — the
      // opening is the visible size, but the pane itself must be smaller by the
      // channel's insertion depth on each edge, or it won't seat in the groove.
      //
      // It's also not one fixed pane — a single full-width sheet can't open.
      // Real sliding glass is two panes on parallel tracks that overlap in the
      // middle, so each pane is wider than half the opening by half the
      // overlap. That means two panes use MORE glass than one fixed pane
      // would, not less — the overlap is real material, not a rounding trick.
      const overlap = Math.max(glassOverlap, 0);
      const paneW = (L.glassW + overlap) / 2;
      parts.push({ name:'Front glass pane (sliding)', w:paneW, h:L.glassH, qty:2, material:'glass' });
      if(L.cd > 0){
        const runLength = 2*innerW + 2*L.midH; // perimeter of the openable zone the track follows
        parts.push({ name:'Glass channel track', w:runLength, h:null, qty:1, material:'hardware', kind:'length' });
      }
    } else {
      parts.push({ name:'Front panel', w:innerW, h:innerH, qty:1, material:'wood' });
    }

    let woodArea = 0, glassArea = 0;
    for(const p of parts){
      if(p.kind === 'length') continue; // hardware run-length items aren't priced by area
      const areaEach = (p.w * p.h) / 1e6; // mm² -> m²
      const areaTotal = areaEach * p.qty;
      if(p.material === 'wood') woodArea += areaTotal;
      else glassArea += areaTotal;
    }
    const woodCost = woodArea * rateWood;
    const glassCost = glassArea * rateGlass;
    const total = woodCost + glassCost;

    const invalid = innerW <= 0 || innerH <= 0 || (2*t >= width) || (2*t >= height)
      || (frontGlass && kick && kickHeight >= innerH)
      || (frontGlass && vent && kick && (ventHeight + kickHeight) >= innerH)
      || (frontGlass && channelGlass && channelDepth > 0 &&
          (frontLayout(innerW, innerH, {vent, ventHeight, kick, kickHeight, channelGlass, channelDepth}).midH <= 2*channelDepth));

    return { parts, woodArea, glassArea, woodCost, glassCost, total, invalid };
  },

  render(group, params, result, helpers){
    const {mm, addBox, woodMat, glassMat, trackMat} = helpers;
    const {width, height, depth, thickness, frontGlass, vent, ventHeight, kick, kickHeight, kickGlass,
           channelGlass, channelDepth, glassOverlap} = params;
    const t = mm(thickness), W = mm(width), H = mm(height), D = mm(depth);
    const innerW = W - 2*t, innerH = H - 2*t;
    const innerW_mm = width - 2*thickness, innerH_mm = height - 2*thickness;

    // sides — inset in height, fit between the top/bottom reference members
    addBox(t, innerH, D, -(W/2 - t/2), 0, 0, woodMat, undefined, undefined, undefined, 'Side panel (left)');
    addBox(t, innerH, D,  (W/2 - t/2), 0, 0, woodMat, undefined, undefined, undefined, 'Side panel (right)');
    // top / bottom — full width, cap over the sides
    addBox(W, t, D, 0,  (H/2 - t/2), 0, woodMat, undefined, undefined, undefined, 'Top panel');
    addBox(W, t, D, 0, -(H/2 - t/2), 0, woodMat, undefined, undefined, undefined, 'Bottom panel');
    // back
    addBox(innerW, innerH, t, 0, 0, -(D/2 - t/2), woodMat, undefined, undefined, undefined, 'Back panel');

    // front — vent (top) / kick panel (bottom, retains substrate) / openable glass (middle)
    if(frontGlass){
      const L = frontLayout(innerW_mm, innerH_mm, {vent, ventHeight, kick, kickHeight, channelGlass, channelDepth});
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
        // channel track frame — thin strips ringing the openable zone the glass seats into
        const trackDepth = t * 0.8;
        const trackZ = D/2 - trackDepth/2;
        addBox(innerW, cd, trackDepth, 0, midY + midH/2 - cd/2, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (top)');
        addBox(innerW, cd, trackDepth, 0, midY - midH/2 + cd/2, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (bottom)');
        addBox(cd, midH - 2*cd, trackDepth, -(innerW/2 - cd/2), midY, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (left)');
        addBox(cd, midH - 2*cd, trackDepth, (innerW/2 - cd/2), midY, trackZ, trackMat, undefined, undefined, undefined, 'Glass channel track (right)');
      }
      // two sliding panes on separate parallel tracks, overlapping in the middle
      const overlap = Math.max(glassOverlap, 0);
      const paneW = mm((L.glassW + overlap) / 2);
      const paneOffsetX = mm((L.glassW - overlap) / 4);
      const paneGapZ = mm(6); // separates the two tracks visually/physically
      addBox(paneW, mm(L.glassH), mm(4), -paneOffsetX, midY, frontZ - paneGapZ/2, glassMat, 0x6FA8A0, undefined, undefined, 'Front glass pane (left)');
      addBox(paneW, mm(L.glassH), mm(4),  paneOffsetX, midY, frontZ + paneGapZ/2, glassMat, 0x6FA8A0, undefined, undefined, 'Front glass pane (right)');
    } else {
      addBox(innerW, innerH, t, 0, 0, (D/2 - t/2), woodMat, undefined, undefined, undefined, 'Front panel');
    }
  }
};
