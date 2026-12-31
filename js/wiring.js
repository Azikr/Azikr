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
/**
 * Returns the list of valid upstream feeders currently installed in the board
 * for a Group RCD's "מוזן מ־" selector (always starting with 'auto').
 */
function getRcdFeederOptions(appState, excludeRcdId) {
  const st = appState || (typeof state !== 'undefined' ? state : {});
  const m = st.meta || {};
  const opts = [
    { key: 'auto', label: '⚡ אוטומטי (תקני)' },
    { key: 'main', label: '-Q0 (מפסק ראשי)' }
  ];
  if (m.hasMainRcd || (m.mainRcd && m.mainRcd.enabled)) {
    opts.push({ key: 'main-rcd', label: '-F0 (פחת ראשי)' });
  }
  if (m.hasTransferSwitch) {
    opts.push({ key: 'transfer', label: '-QS1 (בורר רשת/גנרטור)' });
  }
  const distBlocks = typeof getEffectiveDistBlocks === 'function'
    ? getEffectiveDistBlocks(st)
    : (Array.isArray(m.distBlocks) ? m.distBlocks : []);
  distBlocks.forEach((db, idx) => {
    const spec = typeof getDistBlockSpec === 'function' ? getDistBlockSpec(db.model) : null;
    const sub = spec ? `${spec.poles}×${spec.ways} ${spec.amps}A` : 'בלוק חלוקה';
    opts.push({ key: `db:${db.id}`, label: `-XD${idx + 1} (${sub})` });
  });
  const ctrlMods = typeof getControlModules === 'function'
    ? (getControlModules(st) || [])
    : (Array.isArray(m.controlModules) ? m.controlModules : []);
  ctrlMods.forEach(cm => {
    opts.push({ key: `cm:${cm.id}`, label: `${cm.label || cm.code || 'פיקוד'} (פיקוד/קונטקטור)` });
  });
  const rcdGroups = st.rcdGroups || [];
  const createsCycle = (candId) => {
    const seen = new Set([excludeRcdId]);
    let cur = candId;
    while (cur) {
      if (seen.has(cur)) return true;
      seen.add(cur);
      const obj = rcdGroups.find(x => x.id === cur);
      if (!obj || !obj.fedFrom || !obj.fedFrom.startsWith('rcd:')) break;
      cur = obj.fedFrom.slice(4);
    }
    return false;
  };
  rcdGroups.forEach((rg, idx) => {
    if (rg.id === excludeRcdId) return;
    if (createsCycle(rg.id)) return;
    opts.push({ key: `rcd:${rg.id}`, label: `-F${idx + 1} (${rg.name})` });
  });
  return opts;
}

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
  const mainHasN = mainItem && (mainItem.width === 4 || mainItem.width === 2);
  if (backboneTail && transferItem && transferItem.itemKey !== backboneTail) {
    pushEdge(backboneTail, transferItem.itemKey, 'power', fullPhases);
    backboneTail = transferItem.itemKey;
  }
  if (backboneTail && mainRcdItem && mainRcdItem.itemKey !== backboneTail) {
    // A 3P main breaker (-Q0) has only L1/L2/L3 (no N pole); only pass N if upstream device actually has an N pole
    const condsToF0 = (backboneTail === 'main' && !mainHasN) ? fullPhases : fullWithN;
    pushEdge(backboneTail, mainRcdItem.itemKey, 'power', condsToF0);
    backboneTail = mainRcdItem.itemKey;
  }
  if (backboneTail && mainXdItem && mainXdItem.itemKey !== backboneTail) {
    const condsToXd = (backboneTail === 'main' && !mainHasN) ? fullPhases : fullWithN;
    pushEdge(backboneTail, mainXdItem.itemKey, 'power', condsToXd);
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

  // 3. Group RCDs (-F1, -F2...) & Series RCDs (-FR...) fed from their chosen fedFrom (or auto primaryDistKey)
  const groupRcds = allItems.filter(it => it.role === 'rcd' && it.itemKey !== 'main-rcd');
  const rcdGroupById = new Map(((appState && appState.rcdGroups) || []).map(g => [g.id, g]));
  groupRcds.forEach(rcd => {
    const rcdObj = rcd.kind === 'rcd' && rcd.id ? rcdGroupById.get(rcd.id) : null;
    const customFeed = (rcdObj && rcdObj.fedFrom && rcdObj.fedFrom !== 'auto' && byKey.has(rcdObj.fedFrom) && rcdObj.fedFrom !== rcd.itemKey)
      ? rcdObj.fedFrom
      : null;
    const feed = customFeed || primaryDistKey;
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

  // Helper: convert an orthogonal polyline [[x,y],...] into an EPLAN/ABB 45° chamfered SVG path
  const buildChamferedPath = (pts, chamfer = 5) => {
    if (!pts || pts.length < 2) return '';
    // Remove duplicate consecutive points
    const clean = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = clean[clean.length - 1];
      if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) > 0.5) clean.push(pts[i]);
    }
    if (clean.length === 2) {
      return `M ${clean[0][0]} ${clean[0][1]} L ${clean[1][0]} ${clean[1][1]}`;
    }
    let d = `M ${clean[0][0]} ${clean[0][1]}`;
    for (let i = 1; i < clean.length - 1; i++) {
      const p0 = clean[i - 1], p1 = clean[i], p2 = clean[i + 1];
      const v1x = p1[0] - p0[0], v1y = p1[1] - p0[1];
      const v2x = p2[0] - p1[0], v2y = p2[1] - p1[1];
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      const c = Math.min(chamfer, l1 * 0.42, l2 * 0.42);
      if (c < 1) {
        d += ` L ${p1[0]} ${p1[1]}`;
      } else {
        const ax = p1[0] - (v1x / l1) * c;
        const ay = p1[1] - (v1y / l1) * c;
        const bx = p1[0] + (v2x / l2) * c;
        const by = p1[1] + (v2y / l2) * c;
        d += ` L ${ax.toFixed(1)} ${ay.toFixed(1)} L ${bx.toFixed(1)} ${by.toFixed(1)}`;
      }
    }
    const last = clean[clean.length - 1];
    d += ` L ${last[0]} ${last[1]}`;
    return d;
  };

  // Track cable harness envelopes for sleek EPLAN bundle bands (אזיקונים)
  const leftHarness = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const rightHarness = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const horizBundles = []; // { x1, x2, minY, maxY }
  const wireMarkers = []; // { x, y, label } — Yellow EPLAN wire marker sleeves (L1/L2/L3/N)

  const trackBox = (box, x, y1, y2) => {
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, Math.min(y1, y2));
    box.maxY = Math.max(box.maxY, Math.max(y1, y2));
  };

  // 3. Dedicated Neutral Wires (N) from each RCD's Neutral pole up into its top Neutral Bar (-XN#) terminal
  if (nBarCenterByKey && TOP_N_H > 0) {
    let nLane = 0;
    posByKey.forEach((pos, key) => {
      if (pos.item.role !== 'rcd') return;
      const nKey = key === 'main-rcd' ? 'main' : (pos.item.id || 'main');
      const barInfo = nBarCenterByKey.get(nKey);
      if (!barInfo) return;
      const targetBarX = typeof barInfo === 'number' ? barInfo : barInfo.x;
      const targetPortY = typeof barInfo === 'number' ? (HEADER_H + 26) : barInfo.portY;
      const busY = HEADER_H + TOP_N_H - 5 - (nLane % 4) * 2.6;
      const nX = getPoleX(pos, 'N', 3, 4);
      const nBotY = pos.ry + BREAKER_H - 6;
      const rightDuctX = railX0 + railW + 6 + (nLane % 4) * 3.0;
      const outY = pos.ry + BREAKER_H + 17 + (nLane % 3) * 3.0;
      const d = buildChamferedPath([
        [nX, nBotY], [nX, outY], [rightDuctX, outY], [rightDuctX, busY], [targetBarX, busY], [targetBarX, targetPortY]
      ], 4.5);
      trackBox(rightHarness, rightDuctX, busY, outY);
      parts.push(`<g class="auto-neutral-wire" data-wire-from="${esc(key)}" data-wire-to="nbar:${esc(nKey)}">`);
      parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.0" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>`);
      parts.push(`<path d="${d}" fill="none" stroke="${WIRING_PHASE_COLORS.N}" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>`);
      parts.push(`<circle cx="${nX}" cy="${nBotY}" r="1.9" fill="${WIRING_PHASE_COLORS.N}" stroke="#ffffff" stroke-width="0.5"/>`);
      parts.push(`<circle cx="${targetBarX}" cy="${targetPortY}" r="2.1" fill="${WIRING_PHASE_COLORS.N}" stroke="#ffffff" stroke-width="0.5"/>`);
      parts.push(`</g>`);
      nLane++;
    });
  }

  // 4. EPLAN / ABB 45° Chamfered Parallel Ribbon Power & Control Wires
  let crossRowIdx = 0;
  let sameRowIdx = 0;
  let ctrlIdx = 0;

  graph.edges.forEach(edge => {
    if (edge.kind === 'comb') return; // already rendered as White Comb Busbar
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
      const laneS = Math.max(src.rTopY + 5, src.ry - 13 - (ctrlIdx % 3) * 4.5);
      const laneD = Math.max(dst.rTopY + 5, dst.ry - 13 - (ctrlIdx % 3) * 4.5);
      const pts = sameRow
        ? [[srcX, srcY], [srcX, laneS], [dstX, laneS], [dstX, dstY]]
        : [[srcX, srcY], [srcX, laneS], [railX0 + railW + 10 + (ctrlIdx % 3) * 3.5, laneS], [railX0 + railW + 10 + (ctrlIdx % 3) * 3.5, laneD], [dstX, laneD], [dstX, dstY]];
      const d = buildChamferedPath(pts, 4.5);
      parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>`);
      parts.push(`<path d="${d}" fill="none" stroke="${WIRING_PHASE_COLORS.CTRL}" stroke-width="1.9" stroke-dasharray="5,2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
      parts.push(`<circle cx="${srcX}" cy="${srcY}" r="2.0" fill="${WIRING_PHASE_COLORS.CTRL}" stroke="#ffffff" stroke-width="0.5"/>`);
      parts.push(`<circle cx="${dstX}" cy="${dstY}" r="2.0" fill="${WIRING_PHASE_COLORS.CTRL}" stroke="#ffffff" stroke-width="0.5"/>`);
      ctrlIdx++;
    } else if (sameRow) {
      // Real Israeli panel standard:
      // - RCD (-F0 / -F#) receives LINE at TOP and outputs protected LOAD from BOTTOM!
      // - MCB/RCBO loads receive feed at BOTTOM.
      // - Main (-Q0) / Distblock (-XD1) exit from TOP to feed next top-fed device (-F0 / -F1 / SPD).
      const isLoadMcb = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
      const srcIsRcd = src.item.role === 'rcd';
      const fSide = (isLoadMcb || srcIsRcd) ? 'bot' : 'top';
      const tSide = (isLoadMcb || srcIsRcd) ? 'bot' : 'top';
      let runMinY = Infinity, runMaxY = -Infinity;

      // Compute clean straight gap between the two modules for centered zip-tie placement
      const leftMod = src.bx < dst.bx ? src : dst;
      const rightMod = src.bx < dst.bx ? dst : src;
      const gapX = (leftMod.bx + leftMod.bw + rightMod.bx) / 2;

      conds.forEach((cond, ci) => {
        const srcX = getPoleX(src, cond, ci, conds.length);
        const dstX = getPoleX(dst, cond, ci, conds.length);
        const srcY = fSide === 'top' ? (src.ry + 6) : (src.ry + BREAKER_H - 6);
        const dstY = tSide === 'top' ? (dst.ry + 6) : (dst.ry + BREAKER_H - 6);
        const off = ci * 2.8;
        const laneY = fSide === 'top'
          ? Math.max(src.rTopY + 4, src.ry - 14 - off)
          : (src.ry + BREAKER_H + 8 + off);
        const d = buildChamferedPath([
          [srcX, srcY], [srcX, laneY], [dstX, laneY], [dstX, dstY]
        ], 5);
        const col = WIRING_PHASE_COLORS[cond] || WIRING_PHASE_COLORS.L1;

        runMinY = Math.min(runMinY, laneY);
        runMaxY = Math.max(runMaxY, laneY);

        parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.58"/>`);
        parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`<circle cx="${srcX}" cy="${srcY}" r="1.9" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);
        parts.push(`<circle cx="${dstX}" cy="${dstY}" r="1.9" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);

        // Yellow EPLAN wire marker sleeve (L1/L2/L3/N) neatly above top-fed RCD terminals
        if (tSide === 'top' && dst.item.role === 'rcd') {
          wireMarkers.push({ x: dstX, y: dst.ry - 4.8, label: cond });
        }
      });
      if (conds.length >= 2) {
        horizBundles.push({ singleX: gapX, minY: runMinY, maxY: runMaxY });
      }
      sameRowIdx++;
    } else {
      // Cross-row EPLAN feeder ribbon (-XD1 on Row 0 -> -F1/-F2/-F3 / -FC11 on upper rows)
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
        const off = ci * 2.6;
        const laneS = Math.max(src.rTopY + 4, src.ry - 10 - riserSlot * 3.2 - off);
        const laneD = tSide === 'top'
          ? Math.max(dst.rTopY + 4, dst.ry - 14 - off)
          : (dst.ry + BREAKER_H + 10 + off);
        const ductX = Math.max(10, railX0 - 12 - riserSlot * 3.2 - off);
        const d = buildChamferedPath([
          [srcX, srcY], [srcX, laneS], [ductX, laneS], [ductX, laneD], [dstX, laneD], [dstX, dstY]
        ], 5.5);
        const col = WIRING_PHASE_COLORS[cond] || WIRING_PHASE_COLORS.L1;

        trackBox(leftHarness, ductX, laneS, laneD);
        sMinX = Math.min(sMinX, ductX, srcX); sMaxX = Math.max(sMaxX, ductX, srcX);
        sMinY = Math.min(sMinY, laneS); sMaxY = Math.max(sMaxY, laneS);
        dMinX = Math.min(dMinX, ductX, dstX); dMaxX = Math.max(dMaxX, ductX, dstX);
        dMinY = Math.min(dMinY, laneD); dMaxY = Math.max(dMaxY, laneD);

        parts.push(`<path d="${d}" fill="none" stroke="#ffffff" stroke-width="3.0" stroke-linecap="round" stroke-linejoin="round" opacity="0.54"/>`);
        parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`<circle cx="${srcX}" cy="${srcY}" r="1.9" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);
        parts.push(`<circle cx="${dstX}" cy="${dstY}" r="1.9" fill="${col}" stroke="#ffffff" stroke-width="0.5"/>`);

        // Yellow EPLAN wire marker sleeve (L1/L2/L3/N) neatly above top-fed RCD terminals
        if (tSide === 'top' && dst.item.role === 'rcd') {
          wireMarkers.push({ x: dstX, y: dst.ry - 4.8, label: cond });
        }
      });
      if (conds.length >= 2) {
        if (sMaxX - sMinX >= 70) horizBundles.push({ x1: sMinX, x2: sMaxX, minY: sMinY, maxY: sMaxY });
        if (dMaxX - dMinX >= 60) horizBundles.push({ x1: dMinX, x2: dMaxX, minY: dMinY, maxY: dMaxY });
      }
      crossRowIdx++;
    }

    parts.push(`</g>`);
  });

  // 5. Sleek EPLAN Bundle Bands (אזיקוני צמה עדינים) — spaced cleanly ONLY on straight segments
  parts.push(`<g class="auto-wire-zipties" pointer-events="none">`);

  // Left vertical feeder harness bands
  if (isFinite(leftHarness.minX) && (leftHarness.maxY - leftHarness.minY) >= 40) {
    const tx = leftHarness.minX - 2.2;
    const tw = Math.max(6.5, (leftHarness.maxX - leftHarness.minX) + 4.4);
    for (let zy = leftHarness.minY + 26; zy <= leftHarness.maxY - 22; zy += 52) {
      parts.push(`<rect x="${tx}" y="${zy - 1.4}" width="${tw}" height="2.8" rx="0.8" fill="#0f172a" stroke="#475569" stroke-width="0.35"/>`);
    }
  }

  // Right vertical neutral harness bands
  if (isFinite(rightHarness.minX) && (rightHarness.maxY - rightHarness.minY) >= 40) {
    const tx = rightHarness.minX - 2.0;
    const tw = Math.max(6.0, (rightHarness.maxX - rightHarness.minX) + 4.0);
    for (let zy = rightHarness.minY + 26; zy <= rightHarness.maxY - 22; zy += 54) {
      parts.push(`<rect x="${tx}" y="${zy - 1.3}" width="${tw}" height="2.6" rx="0.8" fill="#0f172a" stroke="#475569" stroke-width="0.35"/>`);
    }
  }

  // Horizontal feeder ribbon bands
  const placedHorizTieKey = new Set();
  horizBundles.forEach(hb => {
    const ty = hb.minY - 2.0;
    const th = Math.max(6.0, (hb.maxY - hb.minY) + 4.0);
    if (typeof hb.singleX === 'number') {
      const k = `${Math.round(hb.singleX / 16)}_${Math.round(ty / 16)}`;
      if (!placedHorizTieKey.has(k)) {
        placedHorizTieKey.add(k);
        parts.push(`<rect x="${hb.singleX - 1.3}" y="${ty}" width="2.6" height="${th}" rx="0.8" fill="#0f172a" stroke="#475569" stroke-width="0.35"/>`);
      }
      return;
    }
    const startX = hb.x1 + 28;
    const endX = hb.x2 - 28;
    if (endX <= startX) return;
    for (let zx = startX; zx <= endX; zx += 62) {
      const k = `${Math.round(zx / 20)}_${Math.round(ty / 16)}`;
      if (placedHorizTieKey.has(k)) continue;
      placedHorizTieKey.add(k);
      parts.push(`<rect x="${zx - 1.3}" y="${ty}" width="2.6" height="${th}" rx="0.8" fill="#0f172a" stroke="#475569" stroke-width="0.35"/>`);
    }
  });

  // 6. Yellow EPLAN / ABB Wire Marker Sleeves (L1 / L2 / L3 / N)
  if (wireMarkers.length > 0) {
    parts.push(`<g class="auto-wire-markers">`);
    wireMarkers.forEach(mk => {
      parts.push(`<rect x="${mk.x - 6.8}" y="${mk.y - 4.4}" width="13.6" height="8.6" rx="1.8" fill="#fef08a" stroke="#ca8a04" stroke-width="0.65"/>`);
      parts.push(`<text x="${mk.x}" y="${mk.y + 2.3}" text-anchor="middle" fill="#0f172a" font-size="6.2" font-weight="800" font-family="monospace">${esc(mk.label)}</text>`);
    });
    parts.push(`</g>`);
  }

  parts.push(`</g>`);
  parts.push(`</g>`);
  return parts.join('');
}
