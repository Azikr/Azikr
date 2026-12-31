// ===================================================================================
// v225 — Clean Automatic Electrical Panel Wiring Engine (js/wiring.js)
// Single Source of Truth for:
//   1. Electrical Topology Graph (buildPanelWiringGraph) — Israeli Electricity Law
//   2. Uniform Orthogonal Duct Router & Comb Busbar Renderer (renderPanelAutoWiringSVG)
// Shared by BOTH the DIN Panel SVG renderer (panel.js) and Live Simulation (simulate.js).
// ===================================================================================

const WIRING_PHASE_COLORS = {
  L1: '#854d0e', // Brown (חום)
  L2: '#ea580c', // Brown-Orange (חום-כתום)
  L3: '#1c1917', // Brown-Black (חום-שחור)
  N:  '#2563eb', // Blue (כחול)
  PE: '#16a34a', // Green-Yellow (צהוב-ירוק)
  CTRL: '#7c3aed' // EPLAN Control Purple (סגול פיקוד)
};

/**
 * Stage 1: Compute the exact electrical wiring graph for a DIN panel layout.
 * Guarantees:
 *  - No double feeds (every load/RCD has exactly one upstream source)
 *  - No dangling wire ends
 *  - Main backbone: -Q0 -> (-QS1) -> (-F0) -> (-XD1)
 *  - Every Group RCD receives L1/L2/L3/N (or L1/N) from -XD1 (if present) or -F0 / -Q0
 *  - Every Group RCD feeds adjacent same-row child MCBs via Comb Busbar (פס גישור)
 *  - Non-adjacent / cross-row MCBs receive clean duct jumpers
 *  - Control modules (-KM/-KT/-KA) receive clean EPLAN purple control links
 */
function buildPanelWiringGraph(layout, appState) {
  const m = (appState && appState.meta) || {};
  const is3P = m.systemType === '3P';
  const allItems = [];
  (layout.rows || []).forEach((row, rIdx) => {
    (row.items || []).forEach(it => allItems.push({ ...it, rIdx }));
  });

  const byKey = new Map();
  allItems.forEach(it => { if (it.itemKey) byKey.set(it.itemKey, it); });

  const edges = []; // { id, fromKey, toKey, kind: 'power'|'comb'|'neutral'|'control', conductors: ['L1',...] }
  const combGroups = []; // { fromKey, rIdx, items: [childItem,...] }
  let edgeSeq = 0;
  const pushEdge = (fromKey, toKey, kind, conductors) => {
    if (!fromKey || !toKey || fromKey === toKey) return;
    if (!byKey.has(fromKey) || !byKey.has(toKey)) return;
    edges.push({ id: `aw_${++edgeSeq}`, fromKey, toKey, kind, conductors });
  };

  const mainItem = allItems.find(it => it.role === 'main') || null;
  const transferItem = allItems.find(it => it.role === 'transfer') || null;
  const mainRcdItem = byKey.get('main-rcd') || null;
  const mainXdItem = allItems.find(it => it.role === 'distblock' && it.rIdx === 0) || allItems.find(it => it.role === 'distblock') || null;

  const fullPhases = is3P ? ['L1', 'L2', 'L3'] : ['L1'];
  const fullWithN = is3P ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'N'];

  // 1. Main Incoming Series Backbone: -Q0 -> (-QS1) -> (-F0) -> (-XD1)
  let backboneTail = mainItem ? mainItem.itemKey : null;
  if (backboneTail && transferItem && transferItem.itemKey !== backboneTail) {
    pushEdge(backboneTail, transferItem.itemKey, 'power', fullPhases);
    backboneTail = transferItem.itemKey;
  }
  if (backboneTail && mainRcdItem && mainRcdItem.itemKey !== backboneTail) {
    pushEdge(backboneTail, mainRcdItem.itemKey, 'power', fullWithN);
    backboneTail = mainRcdItem.itemKey;
  }
  if (backboneTail && mainXdItem && mainXdItem.itemKey !== backboneTail) {
    pushEdge(backboneTail, mainXdItem.itemKey, 'power', fullWithN);
    backboneTail = mainXdItem.itemKey;
  }

  // Primary feeder for downstream RCDs and direct circuits
  const primaryDistKey = mainXdItem ? mainXdItem.itemKey : backboneTail;

  // 2. Main-row accessories (SPD, Meter, Phase Relay) tapped cleanly from primary feeder / -Q0
  allItems.forEach(it => {
    if (it.role === 'spd' || it.role === 'meter' || it.role === 'relay') {
      const feed = primaryDistKey || (mainItem ? mainItem.itemKey : null);
      if (feed && feed !== it.itemKey) {
        const conds = (it.width >= 3 && is3P) ? fullWithN : (it.width === 2 ? ['L1', 'N'] : ['L1']);
        pushEdge(feed, it.itemKey, 'power', conds);
      }
    }
  });

  // 3. Group RCDs (-F1, -F2...) & Series RCDs (-FR...) fed from primaryDistKey (-XD1 / -F0 / -Q0)
  const groupRcds = allItems.filter(it => it.role === 'rcd' && it.itemKey !== 'main-rcd');
  groupRcds.forEach(rcd => {
    const feed = primaryDistKey;
    if (feed && feed !== rcd.itemKey) {
      const conds = (is3P && rcd.width >= 3) ? fullWithN : ['L1', 'N'];
      pushEdge(feed, rcd.itemKey, 'power', conds);
    }
  });

  // 4. Helper to compute circuit phase conductors
  const getCircuitConductors = (it) => {
    if (it.width >= 4) return ['L1', 'L2', 'L3', 'N'];
    if (it.width === 3) return ['L1', 'L2', 'L3'];
    const ph = (is3P && (it.phase === 'L2' || it.phase === 'L3')) ? it.phase : 'L1';
    return it.width === 2 ? [ph, 'N'] : [ph];
  };

  // 5. Feed Circuits (MCBs & RCBOs) — prefer Comb Busbar for adjacent same-row MCBs right after their parent RCD!
  const coveredByComb = new Set();

  // Check each RCD (Group RCDs + Main RCD) for contiguous same-row child MCBs -> Comb Busbar!
  const allRcdFeeders = [
    ...(mainRcdItem ? [mainRcdItem] : []),
    ...groupRcds
  ];
  allRcdFeeders.forEach(rcd => {
    const row = (layout.rows || [])[rcd.rIdx];
    if (!row || !row.items) return;
    const idxInRow = row.items.findIndex(x => x.itemKey === rcd.itemKey);
    if (idxInRow < 0) return;

    const isGroup = rcd.kind === 'rcd' && rcd.id;
    const isSeries = rcd.kind === 'circuit' && rcd.id && String(rcd.itemKey || '').startsWith('sr:');
    const isMainRcd = rcd.itemKey === 'main-rcd';

    const combChildren = [];
    for (let j = idxInRow + 1; j < row.items.length; j++) {
      const cand = row.items[j];
      const matches = isGroup
        ? (cand.role === 'mcb' && cand.rcdGroupId === rcd.id)
        : (isSeries
          ? (cand.role === 'mcb' && cand.id === rcd.id)
          : (isMainRcd && cand.role === 'mcb' && (!cand.rcdGroupId || cand.rcdGroupId === 'none')));
      if (matches) {
        combChildren.push(cand);
      } else {
        break;
      }
    }
    if (combChildren.length > 0) {
      combGroups.push({ fromKey: rcd.itemKey, rIdx: rcd.rIdx, items: combChildren });
      combChildren.forEach(ch => {
        coveredByComb.add(ch.itemKey);
        pushEdge(rcd.itemKey, ch.itemKey, 'comb', getCircuitConductors(ch));
      });
    }
  });

  // Remaining circuits (RCBOs, direct circuits, or non-adjacent MCBs) -> clean duct wires
  allItems.forEach(it => {
    if (it.role !== 'mcb' && it.role !== 'rcbo') return;
    if (coveredByComb.has(it.itemKey)) return;

    let feedKey = null;
    if (it.role === 'mcb' && it.rcdGroupId && it.rcdGroupId !== 'none' && byKey.has(`rcd:${it.rcdGroupId}`)) {
      feedKey = `rcd:${it.rcdGroupId}`;
    } else if (it.role === 'mcb' && byKey.has(`sr:${it.id}`)) {
      feedKey = `sr:${it.id}`;
    } else {
      feedKey = primaryDistKey || (mainItem ? mainItem.itemKey : null);
    }

    if (feedKey && feedKey !== it.itemKey) {
      pushEdge(feedKey, it.itemKey, 'power', getCircuitConductors(it));
    }
  });

  // 6. Control Modules (-KM / -KT / -KA) -> EPLAN Purple Control Links
  allItems.forEach(it => {
    if (it.role === 'control' && it.targetKey && byKey.has(it.targetKey)) {
      pushEdge(it.itemKey, it.targetKey, 'control', ['CTRL']);
    }
  });

  return { edges, combGroups, mainItem, mainRcdItem, mainXdItem };
}

/**
 * Stage 2: Render the clean automatic wiring SVG layer directly from buildPanelWiringGraph().
 * Uses uniform conductor thickness (2.2px), exact phase-to-pole terminal mapping,
 * clean left-duct vertical risers between rows, and photorealistic Comb Busbars.
 */
function renderPanelAutoWiringSVG(layout, ctx) {
  const {
    posByKey, railX0, railW, MOD_W, BREAKER_H,
    HEADER_H, TOP_N_H, nBarCenterByKey
  } = ctx;
  const m = state.meta || {};
  const is3P = m.systemType === '3P';
  const graph = buildPanelWiringGraph(layout, state);
  const parts = [];

  // Map L1/L2/L3/N to the exact physical pole screw X on multi-pole devices
  const getPoleX = (pos, cond, ci, cCount) => {
    const wMods = Math.max(1, pos.item.width || 1);
    if (wMods >= 3 && (cond === 'L1' || cond === 'L2' || cond === 'L3' || cond === 'N')) {
      const pIdx = cond === 'L1' ? 0 : (cond === 'L2' ? 1 : (cond === 'L3' ? 2 : Math.min(3, wMods - 1)));
      return pos.bx + ((pIdx + 0.5) * (pos.bw / wMods));
    }
    if (wMods === 2 && (cond === 'N' || cond === 'L1' || cond === 'L2' || cond === 'L3')) {
      const pIdx = cond === 'N' ? 1 : 0;
      return pos.bx + ((pIdx + 0.5) * (pos.bw / 2));
    }
    return pos.bx + ((ci + 0.5) * (pos.bw / Math.max(1, cCount)));
  };

  parts.push(`<g class="auto-wiring-layer" filter="url(#wireShadow)">`);

  // 1. Incoming Main Supply entering BOTTOM of -Q0 (Israeli standard)
  const mainPos = posByKey.get('main');
  if (mainPos) {
    const inPhases = is3P ? ['L1', 'L2', 'L3'] : ['L1'];
    inPhases.forEach((ph, pi) => {
      const px = getPoleX(mainPos, ph, pi, inPhases.length);
      const botY = mainPos.ry + BREAKER_H - 6;
      const col = WIRING_PHASE_COLORS[ph];
      parts.push(`<path d="M ${px} ${botY + 20} L ${px} ${botY}" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" opacity="0.6"/>`);
      parts.push(`<path d="M ${px} ${botY + 20} L ${px} ${botY}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>`);
      parts.push(`<circle cx="${px}" cy="${botY}" r="2.2" fill="${col}" stroke="#ffffff" stroke-width="0.6"/>`);
    });
  }

  // 2. Photorealistic Insulated Comb Busbars (פס גישור) for RCD -> adjacent same-row MCBs
  graph.combGroups.forEach(cg => {
    const src = posByKey.get(cg.fromKey);
    if (!src || !cg.items || cg.items.length === 0) return;
    let minX = src.bx + 6;
    let maxX = src.bx + src.bw - 6;
    const dstPositions = [];
    cg.items.forEach(ch => {
      const dp = posByKey.get(ch.itemKey);
      if (!dp) return;
      dstPositions.push(dp);
      minX = Math.min(minX, dp.bx + 6);
      maxX = Math.max(maxX, dp.bx + dp.bw - 6);
    });
    if (dstPositions.length === 0) return;

    const barY = src.ry + BREAKER_H + 3;
    const barH = 11.5;
    const barW = (maxX - minX) + 4;
    const combLbl = barW >= 170 ? 'COMB BUSBAR • פס גישור' : (barW >= 84 ? 'פס גישור' : 'COMB');

    parts.push(`<g class="auto-comb-group" data-comb-from="${esc(cg.fromKey)}">`);
    const drawTeeth = (pos, skipNeutral) => {
      const cols = Math.max(1, pos.item.width || 1);
      for (let c = 0; c < cols; c++) {
        if (skipNeutral && ((cols >= 4 && c === cols - 1) || (cols === 2 && c === 1))) continue;
        const tx = pos.bx + (c + 0.5) * (pos.bw / cols);
        parts.push(`<rect x="${tx - 3}" y="${src.ry + BREAKER_H - 6}" width="6" height="11" rx="1" fill="#d97706" stroke="#92400e" stroke-width="0.65"/>`);
      }
    };
    drawTeeth(src, src.item.role === 'rcd');
    dstPositions.forEach(dp => drawTeeth(dp, false));

    parts.push(`<rect class="comb-body" x="${minX - 2}" y="${barY}" width="${barW}" height="${barH}" rx="2.5" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.95"/>`);
    parts.push(`<line x1="${minX}" y1="${barY + 1.5}" x2="${maxX}" y2="${barY + 1.5}" stroke="#ffffff" stroke-width="1.0"/>`);
    parts.push(`<line x1="${minX}" y1="${barY + barH - 1.2}" x2="${maxX}" y2="${barY + barH - 1.2}" stroke="#cbd5e1" stroke-width="0.9"/>`);
    parts.push(`<text x="${(minX + maxX) / 2}" y="${barY + 8.3}" text-anchor="middle" fill="#334155" font-size="6.2" font-weight="800" font-family="monospace">${combLbl}</text>`);
    parts.push(`</g>`);
  });

  // Track cable harness envelopes for realistic black nylon zip-ties (אזיקונים)
  const leftHarness = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const rightHarness = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const horizBundles = []; // { x1, x2, minY, maxY }

  const trackBox = (box, x, y1, y2) => {
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, Math.min(y1, y2));
    box.maxY = Math.max(box.maxY, Math.max(y1, y2));
  };

  // 3. Dedicated Neutral Wires (N) from each RCD's Neutral pole up to its top Neutral Bar (-XN#)
  if (nBarCenterByKey && TOP_N_H > 0) {
    const nBarY = HEADER_H + TOP_N_H - 6;
    let nLane = 0;
    posByKey.forEach((pos, key) => {
      if (pos.item.role !== 'rcd') return;
      const nKey = key === 'main-rcd' ? 'main' : (pos.item.id || 'main');
      const targetBarX = nBarCenterByKey.get(nKey);
      if (typeof targetBarX !== 'number') return;
      const nX = getPoleX(pos, 'N', 3, 4);
      const nBotY = pos.ry + BREAKER_H - 6;
      const rightDuctX = railX0 + railW + 6 + (nLane % 4) * 3.5;
      const outY = pos.ry + BREAKER_H + 17 + (nLane % 3) * 3.2;
      const d = `M ${nX} ${nBotY} L ${nX} ${outY} L ${rightDuctX} ${outY} L ${rightDuctX} ${nBarY} L ${targetBarX} ${nBarY}`;
      trackBox(rightHarness, rightDuctX, nBarY, outY);
      parts.push(`<g class="auto-neutral-wire" data-wire-from="${esc(key)}" data-wire-to="nbar:${esc(nKey)}">`);
      parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/>`);
      parts.push(`<path d="${d}" fill="none" stroke="${WIRING_PHASE_COLORS.N}" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>`);
      parts.push(`<circle cx="${nX}" cy="${nBotY}" r="2.0" fill="${WIRING_PHASE_COLORS.N}" stroke="#ffffff" stroke-width="0.5"/>`);
      parts.push(`</g>`);
      nLane++;
    });
  }

  // 4. Duct-Routed Power & Control Wires (uniform 2.2px conductors, bundled into harnesses!)
  let crossRowIdx = 0;
  let sameRowIdx = 0;
  let ctrlIdx = 0;

  graph.edges.forEach(edge => {
    if (edge.kind === 'comb') return; // already rendered as Comb Busbar
    const src = posByKey.get(edge.fromKey);
    const dst = posByKey.get(edge.toKey);
    if (!src || !dst) return;

    const isCtrl = edge.kind === 'control';
    const sameRow = src.rIdx === dst.rIdx;
    const conds = edge.conductors || ['L1'];

    parts.push(`<g class="auto-wire-group" data-wire-from="${esc(edge.fromKey)}" data-wire-to="${esc(edge.toKey)}" data-wire-kind="${esc(edge.kind)}">`);

    if (isCtrl) {
      const srcX = src.bx + src.bw - MOD_W * 0.5;
      const dstX = dst.bx + MOD_W * 0.5;
      const srcY = src.ry + 6;
      const dstY = dst.ry + 6;
      const laneS = Math.max(src.rTopY + 5, src.ry - 13 - (ctrlIdx % 3) * 5);
      const laneD = Math.max(dst.rTopY + 5, dst.ry - 13 - (ctrlIdx % 3) * 5);
      let d = '';
      if (sameRow) {
        d = `M ${srcX} ${srcY} L ${srcX} ${laneS} L ${dstX} ${laneS} L ${dstX} ${dstY}`;
      } else {
        const ductX = railX0 + railW + 10 + (ctrlIdx % 3) * 4;
        d = `M ${srcX} ${srcY} L ${srcX} ${laneS} L ${ductX} ${laneS} L ${ductX} ${laneD} L ${dstX} ${laneD} L ${dstX} ${dstY}`;
      }
      parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>`);
      parts.push(`<path d="${d}" fill="none" stroke="${WIRING_PHASE_COLORS.CTRL}" stroke-width="2.0" stroke-dasharray="5,2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
      parts.push(`<circle cx="${srcX}" cy="${srcY}" r="2.2" fill="${WIRING_PHASE_COLORS.CTRL}" stroke="#ffffff" stroke-width="0.6"/>`);
      parts.push(`<circle cx="${dstX}" cy="${dstY}" r="2.2" fill="${WIRING_PHASE_COLORS.CTRL}" stroke="#ffffff" stroke-width="0.6"/>`);
      ctrlIdx++;
    } else if (sameRow) {
      // Same-row power connection:
      // - Series backbone (-Q0 -> -F0 -> -XD1, or -Q0 -> SPD): TOP-to-TOP neatly in top duct!
      // - Feeder -> MCB/RCBO on same row (non-comb): BOTTOM-to-BOTTOM neatly in bottom duct!
      const isLoadMcb = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
      const fSide = isLoadMcb ? 'bot' : 'top';
      const tSide = isLoadMcb ? 'bot' : 'top';
      const baseLane = (sameRowIdx % 3) * 4.5;
      let runMinX = Infinity, runMaxX = -Infinity, runMinY = Infinity, runMaxY = -Infinity;

      conds.forEach((cond, ci) => {
        const srcX = getPoleX(src, cond, ci, conds.length);
        const dstX = getPoleX(dst, cond, ci, conds.length);
        const srcY = fSide === 'top' ? (src.ry + 6) : (src.ry + BREAKER_H - 6);
        const dstY = tSide === 'top' ? (dst.ry + 6) : (dst.ry + BREAKER_H - 6);
        const off = ci * 3.0;
        const laneY = fSide === 'top'
          ? Math.max(src.rTopY + 4, src.ry - 9 - baseLane - off)
          : (src.ry + BREAKER_H + 8 + baseLane + off);
        const d = `M ${srcX} ${srcY} L ${srcX} ${laneY} L ${dstX} ${laneY} L ${dstX} ${dstY}`;
        const col = WIRING_PHASE_COLORS[cond] || WIRING_PHASE_COLORS.L1;

        runMinX = Math.min(runMinX, srcX, dstX);
        runMaxX = Math.max(runMaxX, srcX, dstX);
        runMinY = Math.min(runMinY, laneY);
        runMaxY = Math.max(runMaxY, laneY);

        parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.62"/>`);
        parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`<circle cx="${srcX}" cy="${srcY}" r="2.0" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);
        parts.push(`<circle cx="${dstX}" cy="${dstY}" r="2.0" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);
      });
      if (conds.length >= 2 && (runMaxX - runMinX) >= 34) {
        horizBundles.push({ x1: runMinX, x2: runMaxX, minY: runMinY, maxY: runMaxY });
      }
      sameRowIdx++;
    } else {
      // Cross-row power feeder (e.g. -XD1 on Row 0 -> -F1/-F2/-F3 on upper rows):
      // Exits TOP of feeder -> Left vertical trunking harness -> enters TOP of upper RCD (or BOTTOM of upper MCB)!
      const isLoadMcb = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
      const tSide = isLoadMcb ? 'bot' : 'top';
      const riserSlot = crossRowIdx % 5;
      let sMinY = Infinity, sMaxY = -Infinity, sMinX = Infinity, sMaxX = -Infinity;
      let dMinY = Infinity, dMaxY = -Infinity, dMinX = Infinity, dMaxX = -Infinity;

      conds.forEach((cond, ci) => {
        const srcX = getPoleX(src, cond, ci, conds.length);
        const dstX = getPoleX(dst, cond, ci, conds.length);
        const srcY = src.ry + 6;
        const dstY = tSide === 'top' ? (dst.ry + 6) : (dst.ry + BREAKER_H - 6);
        const off = ci * 2.8;
        const laneS = Math.max(src.rTopY + 4, src.ry - 9 - riserSlot * 3.5 - off);
        const laneD = tSide === 'top'
          ? Math.max(dst.rTopY + 4, dst.ry - 9 - off)
          : (dst.ry + BREAKER_H + 8 + off);
        const ductX = Math.max(10, railX0 - 12 - riserSlot * 3.6 - off);
        const d = `M ${srcX} ${srcY} L ${srcX} ${laneS} L ${ductX} ${laneS} L ${ductX} ${laneD} L ${dstX} ${laneD} L ${dstX} ${dstY}`;
        const col = WIRING_PHASE_COLORS[cond] || WIRING_PHASE_COLORS.L1;

        trackBox(leftHarness, ductX, laneS, laneD);
        sMinX = Math.min(sMinX, ductX, srcX); sMaxX = Math.max(sMaxX, ductX, srcX);
        sMinY = Math.min(sMinY, laneS); sMaxY = Math.max(sMaxY, laneS);
        dMinX = Math.min(dMinX, ductX, dstX); dMaxX = Math.max(dMaxX, ductX, dstX);
        dMinY = Math.min(dMinY, laneD); dMaxY = Math.max(dMaxY, laneD);

        parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.58"/>`);
        parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`<circle cx="${srcX}" cy="${srcY}" r="2.0" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);
        parts.push(`<circle cx="${dstX}" cy="${dstY}" r="2.0" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);
      });
      if (conds.length >= 2) {
        if (sMaxX - sMinX >= 45) horizBundles.push({ x1: sMinX, x2: sMaxX, minY: sMinY, maxY: sMaxY });
        if (dMaxX - dMinX >= 36) horizBundles.push({ x1: dMinX, x2: dMaxX, minY: dMinY, maxY: dMaxY });
      }
      crossRowIdx++;
    }

    parts.push(`</g>`);
  });

  // 5. Realistic Black Nylon Zip-Ties (אזיקונים) wrapping the bundled harnesses!
  parts.push(`<g class="auto-wire-zipties" pointer-events="none">`);

  // Left vertical feeder harness zip-ties
  if (isFinite(leftHarness.minX) && (leftHarness.maxY - leftHarness.minY) >= 28) {
    const tx = leftHarness.minX - 2.6;
    const tw = Math.max(7, (leftHarness.maxX - leftHarness.minX) + 5.2);
    for (let zy = leftHarness.minY + 18; zy <= leftHarness.maxY - 14; zy += 34) {
      parts.push(`<rect x="${tx}" y="${zy - 1.6}" width="${tw}" height="3.2" rx="1.1" fill="#0f172a" stroke="#475569" stroke-width="0.45"/>`);
      parts.push(`<rect x="${tx - 1.6}" y="${zy - 2.1}" width="2.4" height="4.2" rx="0.7" fill="#1e293b" stroke="#64748b" stroke-width="0.35"/>`);
    }
  }

  // Right vertical neutral harness zip-ties
  if (isFinite(rightHarness.minX) && (rightHarness.maxY - rightHarness.minY) >= 28) {
    const tx = rightHarness.minX - 2.4;
    const tw = Math.max(6.5, (rightHarness.maxX - rightHarness.minX) + 4.8);
    for (let zy = rightHarness.minY + 20; zy <= rightHarness.maxY - 14; zy += 36) {
      parts.push(`<rect x="${tx}" y="${zy - 1.5}" width="${tw}" height="3.0" rx="1.0" fill="#0f172a" stroke="#475569" stroke-width="0.4"/>`);
      parts.push(`<rect x="${tx + tw - 0.8}" y="${zy - 2.0}" width="2.3" height="4.0" rx="0.7" fill="#1e293b" stroke="#64748b" stroke-width="0.35"/>`);
    }
  }

  // Horizontal feeder bundle zip-ties
  const placedHorizTieKey = new Set();
  horizBundles.forEach(hb => {
    const ty = hb.minY - 2.3;
    const th = Math.max(6.5, (hb.maxY - hb.minY) + 4.6);
    const startX = hb.x1 + 18;
    const endX = hb.x2 - 16;
    if (endX <= startX) {
      const mx = (hb.x1 + hb.x2) / 2;
      const k = `${Math.round(mx / 14)}_${Math.round(ty / 14)}`;
      if (!placedHorizTieKey.has(k)) {
        placedHorizTieKey.add(k);
        parts.push(`<rect x="${mx - 1.5}" y="${ty}" width="3.0" height="${th}" rx="1.0" fill="#0f172a" stroke="#475569" stroke-width="0.4"/>`);
      }
      return;
    }
    for (let zx = startX; zx <= endX; zx += 42) {
      const k = `${Math.round(zx / 14)}_${Math.round(ty / 14)}`;
      if (placedHorizTieKey.has(k)) continue;
      placedHorizTieKey.add(k);
      parts.push(`<rect x="${zx - 1.5}" y="${ty}" width="3.0" height="${th}" rx="1.0" fill="#0f172a" stroke="#475569" stroke-width="0.4"/>`);
    }
  });

  parts.push(`</g>`);
  parts.push(`</g>`);
  return parts.join('');
}
