// Azikr CAD — Tab: לוח חשמל (Physical DIN-Rail Front View, 4-Conductor Israeli Wiring, Manual Reorder & 1:1 Stickers)
'use strict';


// =========================================================================
// ELECTRICAL PANEL TAB: PHYSICAL DIN-RAIL LAYOUT, FRONT VIEW & 1:1 STICKERS
// =========================================================================
function getDinPolesWidth(poles) {
  const p = String(poles || '1P').toUpperCase();
  if (p === '4P' || p === '3P+N') return 4;
  if (p === '3P') return 3;
  if (p === '2P' || p === '1P+N') return 2;
  return 1;
}

function buildPanelDinLayout(analysis) {
  const m = state.meta;
  const mb = m.mainBreaker;
  const cols = Number(ui.panelCols) || 18;
  const sc = typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null;
  const items = [];

  // 1. Main Breaker -Q0 (IEC 81346-2)
  const mbBaseW = getDinPolesWidth(mb.poles);
  const mbAbb = (mb.type === 'MCB' && typeof resolveAbbMcbSpec === 'function')
    ? resolveAbbMcbSpec({ poles: mb.poles, amps: mb.amps, curve: mb.curve || 'C', ka: mb.ka || 10, abbSeries: mb.abbSeries || 'auto', isMain: true })
    : null;
  const mbW = mb.type === 'MCCB' ? Math.max(4, mbBaseW) : (mbAbb ? mbAbb.dinModules : mbBaseW);
  const mbKaEff = mbAbb ? mbAbb.breakingKa : (Number(mb.ka) || 10);
  items.push({
    itemKey: 'main',
    kind: 'panel',
    id: null,
    role: 'main',
    width: mbW,
    poleCount: mbAbb ? mbAbb.poleCount : mbBaseW,
    code: '-Q0',
    rating: `${mb.poles} ${mb.amps}A`,
    sub: mb.type === 'Isolator' ? 'מנתק ראשי' : (mbAbb ? `${mbAbb.shortModel} • ${mbKaEff}kA` : `${mb.type} ${mbKaEff}kA`),
    label: mbAbb && mbAbb.selective ? 'ראשי סלקטיבי' : 'מפסק ראשי',
    phase: m.systemType === '3P' ? '3~' : 'L1',
    accent: '#1e3a8a',
    ka: mbKaEff,
    breakingStamp: mbAbb ? mbAbb.breakingStamp : String(Math.round(mbKaEff * 1000)),
    abbModel: mbAbb ? mbAbb.shortModel : '',
    abbSeries: mbAbb ? mbAbb.seriesId : '',
    abbOrderCode: mbAbb ? mbAbb.orderCode : '',
    icuOk: sc ? sc.mainIcuOk : true,
    recommendedKa: sc ? sc.requiredMainKa : 10
  });

  // 2. Special DIN devices on main supply (IEC 81346-2)
  const allDistBlocks = typeof getEffectiveDistBlocks === 'function'
    ? getEffectiveDistBlocks(state)
    : (Array.isArray(m.distBlocks) ? m.distBlocks : []);
  const validRcdIdsSet = new Set(state.rcdGroups.map(r => r.id));
  const pushDistBlock = (db, xdNum) => {
    const spec = typeof getDistBlockSpec === 'function'
      ? getDistBlockSpec(db.model)
      : { id: '4x7', poles: 4, ways: 7, amps: 125, mods: 4 };
    items.push({
      itemKey: `db:${db.id}`,
      kind: 'panel',
      id: null,
      role: 'distblock',
      width: spec.mods,
      code: `-XD${xdNum}`,
      rating: `${spec.amps}A`,
      sub: `${spec.poles}×${spec.ways}`,
      label: `פס צבירה ${spec.poles}×${spec.ways}`,
      phase: spec.poles >= 4 ? '3~' : 'L1',
      accent: '#0284c7',
      dbSpec: spec
    });
  };

  if (m.hasTransferSwitch) {
    items.push({
      itemKey: 'transfer', kind: 'panel', id: null, role: 'transfer', width: 4,
      code: '-QS1', rating: '1-0-2', sub: m.transferSwitchSpec || '4P 40A',
      label: 'מחליף רשת/גנר׳', phase: '3~', accent: '#7c3aed'
    });
  }
  // Helper to push a circuit (plus optional series RCD right before it)
  const circIndexMap = new Map();
  state.circuits.forEach((c, idx) => circIndexMap.set(c.id, idx));

  const phaseAccent = (ph) => {
    if (ph === 'L1') return '#854d0e'; // חום
    if (ph === 'L2') return '#ea580c'; // חום-כתום
    if (ph === 'L3') return '#1c1917'; // חום-שחור
    return '#047857';                  // 3P
  };

  const pushCircuit = (c, extraProps) => {
    const origIdx = circIndexMap.has(c.id) ? circIndexMap.get(c.id) : 0;
    const num = origIdx + 1;
    if (c.hasSeriesRcd && c.device !== 'RCBO') {
      const srW = (c.poles === '3P' || c.poles === '3P+N' || c.poles === '4P') ? 4 : 2;
      items.push({
        itemKey: `sr:${c.id}`, kind: 'circuit', id: c.id, role: 'rcd', width: srW,
        code: `-FR${num}`, rating: `${c.amps}A`, sub: `30mA ${c.seriesRcdType || 'A'}`,
        label: `פחת ${c.name}`, phase: c.phase, accent: '#0284c7',
        fieldDone: Boolean(c.fieldDone)
      });
    }
    const cw = getDinPolesWidth(c.poles);
    const isRcbo = c.device === 'RCBO';
    const cAbb = (!isRcbo && c.device !== 'Reserve' && c.device !== 'MCCB' && typeof resolveAbbMcbSpec === 'function')
      ? resolveAbbMcbSpec({ poles: c.poles, amps: c.amps, curve: c.curve || 'C', ka: c.ka || 6, abbSeries: c.abbSeries || 'auto' })
      : null;
    const effectiveW = isRcbo ? Math.max(2, cw) : (cAbb ? cAbb.dinModules : cw);
    const cKaEff = cAbb ? cAbb.breakingKa : (Number(c.ka) || 6);
    const scC = (sc && sc.circuitMap) ? sc.circuitMap.get(c.id) : null;
    items.push(Object.assign({
      itemKey: `c:${c.id}`,
      kind: 'circuit',
      id: c.id,
      role: isRcbo ? 'rcbo' : 'mcb',
      width: effectiveW,
      poleCount: isRcbo ? effectiveW : (cAbb ? cAbb.poleCount : cw),
      code: (ui.showIecTags === false) ? `C${num}` : getIecDeviceTag(c, origIdx),
      rating: `${(cAbb ? cAbb.curve : (c.curve || 'C'))}${c.amps}`,
      sub: cAbb ? `${cAbb.shortModel} • ${c.crossSection || 2.5}mm²` : `${c.poles} • ${c.crossSection || 2.5}mm²`,
      label: c.name || `מעגל ${num}`,
      phase: c.phase || 'L1',
      accent: isRcbo ? '#2563eb' : phaseAccent(c.phase),
      fieldDone: Boolean(c.fieldDone),
      rcdGroupId: isRcbo ? null : (validRcdIdsSet.has(c.rcdGroupId) ? c.rcdGroupId : null),
      ka: cKaEff,
      breakingStamp: cAbb ? cAbb.breakingStamp : String(Math.round(cKaEff * 1000)),
      abbModel: cAbb ? cAbb.shortModel : '',
      abbSeries: cAbb ? cAbb.seriesId : '',
      abbOrderCode: cAbb ? cAbb.orderCode : '',
      compact1P1N: Boolean(cAbb && cAbb.compact1P1N),
      icuOk: scC ? scC.icuOk : true,
      recommendedKa: scC ? scC.recommendedKa : 6
    }, extraProps || {}));

    // v207 (IEC 81346 / Israeli Electricity Law): Contactor (-KM#) and Time Switch (-KT#) are SEPARATE DIN modules in series with the protective MCB (-Q#), NEVER replacing -Q#!
    const is3PCirc = c.poles === '3P' || c.poles === '3P+N' || c.poles === '4P';
    if (c.device === 'Timer' || c.device === 'TimerContactor') {
      items.push({
        itemKey: `ckt:${c.id}`,
        kind: 'circuit',
        id: c.id,
        role: 'control',
        ctrlKind: 'timeswitch',
        width: 2,
        code: `-KT${num}`,
        rating: '16A',
        sub: '16A ASTRO',
        label: `שעון ${c.name || 'מעגל ' + num}`,
        phase: '230V',
        accent: '#0284c7',
        rcdGroupId: validRcdIdsSet.has(c.rcdGroupId) ? c.rcdGroupId : null,
        targetKey: c.device === 'TimerContactor' ? `ckm:${c.id}` : `c:${c.id}`
      });
    }
    if (c.device === 'Contactor' || c.device === 'TimerContactor') {
      const kmAbb = typeof resolveAbbContactorSpec === 'function'
        ? resolveAbbContactorSpec({
            amps: Number(c.kmAmps) || Math.max(25, Number(c.amps) || 25),
            opMode: c.kmOpMode || 'ESB',
            contacts: c.kmContacts || (is3PCirc ? '4NO' : '2NO'),
            coilV: c.kmCoilV || '230V AC/DC',
            auxBlock: c.kmAux || ''
          })
        : null;
      const kmAmps = kmAbb ? kmAbb.amps : (Number(c.kmAmps) || Math.max(25, Number(c.amps) || 25));
      const kmContacts = kmAbb ? kmAbb.contacts : (c.kmContacts || (is3PCirc ? '4NO' : '2NO'));
      const kmCoilShort = kmAbb ? kmAbb.coilShort : (c.kmCoilV || '230V').replace(/\s*AC(\/DC)?/i, '');
      const kmWidth = kmAbb ? kmAbb.dinModules : (is3PCirc ? 3 : 2);
      items.push({
        itemKey: `ckm:${c.id}`,
        kind: 'circuit',
        id: c.id,
        role: 'control',
        ctrlKind: 'contactor',
        width: kmWidth,
        code: `-KM${num}`,
        rating: `${kmAmps}A`,
        sub: `${kmContacts} ${kmCoilShort}`,
        abbModel: kmAbb ? kmAbb.shortModel : '',
        hasManualOverride: Boolean(kmAbb && kmAbb.hasManualOverride),
        kmPoles: kmAbb ? kmAbb.poles : (is3PCirc ? 4 : 2),
        label: `מגען ${c.name || 'מעגל ' + num}`,
        phase: (kmAbb ? kmAbb.ueAcV >= 400 : is3PCirc) ? '3~' : '230V',
        accent: '#7c3aed',
        rcdGroupId: validRcdIdsSet.has(c.rcdGroupId) ? c.rcdGroupId : null,
        targetKey: ''
      });
    }
  };

  // v199/v205: Direct ungrouped MCBs sit IMMEDIATELY adjacent to Main RCD (-F0), or if no -F0 then immediately after -XD1 (or directly after -Q0 if no -XD1)!
  const mainDirectIds = new Set();
  if (m.hasMainRcd) {
    const mr = m.mainRcd || { poles: '4P', amps: 40, ma: 300, type: 'S' };
    const mrType = mr.type || 'S';
    items.push({
      itemKey: 'main-rcd', kind: 'main-rcd', id: null, role: 'rcd', width: mr.poles === '2P' ? 2 : 4,
      code: '-F0', rating: `${mr.amps}A`, sub: `${mr.ma}mA ${mrType}`,
      label: mrType === 'S' ? 'פחת ראשי S' : 'פחת ראשי', phase: mr.poles === '2P' ? 'L1' : '3~', accent: '#0369a1'
    });
    state.circuits
      .filter(c => c.device !== 'RCBO' && !c.hasSeriesRcd && !validRcdIdsSet.has(c.rcdGroupId))
      .forEach(c => {
        mainDirectIds.add(c.id);
        pushCircuit(c, { belongsToMainRcd: true });
      });
  }
  // Distribution blocks positioned after main breaker / main RCD (or orphaned from deleted RCD)
  allDistBlocks.forEach((db, idx) => {
    if (!db.after || db.after === 'main' || !validRcdIdsSet.has(db.after)) {
      pushDistBlock(db, idx + 1);
    }
  });
  // v205: When NO Main RCD exists, place direct MCBs belonging to -Q0 immediately after -XD1 (or immediately after -Q0 if no -XD1)
  if (!m.hasMainRcd) {
    state.circuits
      .filter(c => c.device !== 'RCBO' && !c.hasSeriesRcd && !validRcdIdsSet.has(c.rcdGroupId))
      .forEach(c => {
        mainDirectIds.add(c.id);
        pushCircuit(c, { belongsToMain: true });
      });
  }
  if (m.hasSpd) {
    items.push({
      itemKey: 'spd', kind: 'panel', id: null, role: 'spd', width: m.systemType === '3P' ? 4 : 2,
      code: '-FA1', rating: 'T2 40kA', sub: m.spdSpec || 'T2 4P',
      label: 'מגן ברקים SPD', phase: 'SPD', accent: '#dc2626'
    });
  }
  if (m.hasPhaseRelay) {
    items.push({
      itemKey: 'relay', kind: 'panel', id: null, role: 'relay', width: 2,
      code: '-KF1', rating: 'U</U>', sub: 'הגנת מתח',
      label: 'ממסר פאזות', phase: '3~', accent: '#d97706'
    });
  }
  if (m.hasMeter) {
    items.push({
      itemKey: 'meter', kind: 'panel', id: null, role: 'meter', width: 4,
      code: '-P1', rating: 'MID', sub: 'מונה אנרגיה',
      label: 'מונה kWh', phase: '3~', accent: '#0f766e'
    });
  }

  // 3. RCD groups followed immediately by any assigned distribution blocks & their child circuits
  state.rcdGroups.forEach((rcd, rIdx) => {
    const rcdW = getDinPolesWidth(rcd.poles || (m.systemType === '3P' ? '4P' : '2P'));
    items.push({
      itemKey: `rcd:${rcd.id}`,
      kind: 'rcd',
      id: rcd.id,
      role: 'rcd',
      width: rcdW,
      code: (ui.showIecTags === false) ? `F${rIdx + 1}` : `-F${rIdx + 1}`,
      rating: `${rcd.amps}A`,
      sub: `${rcd.ma || 30}mA ${rcd.type || 'A'}`,
      label: rcd.name || `פחת ${rIdx + 1}`,
      phase: rcdW >= 4 ? '3~' : 'L1',
      accent: '#2563eb'
    });
    allDistBlocks.forEach((db, idx) => {
      if (db.after === rcd.id) pushDistBlock(db, idx + 1);
    });
    state.circuits.filter(c => c.rcdGroupId === rcd.id && c.device !== 'RCBO').forEach(c => pushCircuit(c));
  });

  // 4. Direct circuits (RCBOs & series-RCD circuits)
  const validRcdIds = validRcdIdsSet;
  state.circuits.filter(c => !mainDirectIds.has(c.id) && (c.device === 'RCBO' || !validRcdIds.has(c.rcdGroupId))).forEach(c => pushCircuit(c));

  // 5. v194/v241: Modular DIN-Rail Control & Automation Modules (ABB ESB..N / EN..N, Relay, Time Switch, Impulse, Timer, 24V PSU)
  const ctrlMods = typeof getControlModules === 'function' ? getControlModules(state) : [];
  if (ctrlMods.length > 0) {
    const prefixCounts = {};
    ctrlMods.forEach(cm => {
      const spec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(cm.type) : null;
      if (!spec) return;
      prefixCounts[spec.prefix] = (prefixCounts[spec.prefix] || 0) + 1;
      const isKm = spec.kind === 'contactor';
      const defAmps = parseInt(spec.rating, 10) || (spec.mods >= 3 ? 40 : 25);
      const kmAbb = (isKm && typeof resolveAbbContactorSpec === 'function')
        ? resolveAbbContactorSpec({
            amps: Number(cm.amps) || defAmps,
            opMode: cm.opMode || 'ESB',
            contacts: cm.contacts || (spec.mods >= 3 ? '4NO' : '2NO'),
            coilV: cm.coilV || '230V AC/DC',
            auxBlock: cm.auxBlock || ''
          })
        : null;
      const effRating = kmAbb ? `${kmAbb.amps}A` : (cm.amps ? `${cm.amps}A` : spec.rating);
      const coilShort = kmAbb ? kmAbb.coilShort : (cm.coilV || '230V').replace(/\s*AC(\/DC)?/i, '');
      const effSub = kmAbb
        ? `${kmAbb.contacts} ${kmAbb.coilShort}`
        : ((spec.kind === 'relay' || spec.kind === 'impulse') && cm.coilV
          ? `${(spec.sub || '').split(' ')[0]} ${coilShort}`
          : spec.sub);
      const effWidth = kmAbb ? kmAbb.dinModules : spec.mods;
      items.push({
        itemKey: `cm:${cm.id}`,
        kind: 'control',
        id: cm.id,
        role: 'control',
        ctrlKind: spec.kind,
        width: effWidth,
        code: `${spec.prefix}${prefixCounts[spec.prefix]}`,
        rating: effRating,
        sub: effSub,
        abbModel: kmAbb ? kmAbb.shortModel : '',
        hasManualOverride: Boolean(kmAbb && kmAbb.hasManualOverride),
        kmPoles: kmAbb ? kmAbb.poles : (spec.mods >= 3 ? 4 : 2),
        label: cm.label || spec.name,
        phase: (kmAbb ? kmAbb.ueAcV >= 400 : (isKm && spec.mods >= 3)) ? '3~' : '230V',
        accent: spec.accent,
        targetKey: cm.targetKey || ''
      });
    });
  }

  // Priority 3: Apply custom manual DIN rail order while STRICTLY preserving:
  // (a) Main incoming SLD series backbone (-Q0 -> -QS1 -> -F0 -> direct MCBs -> main -XD -> direct -Q0 MCBs -> SPD/Relay/Meter) ALWAYS first at bottom-left!
  // (b) Each RCD electrically bound to its own child MCBs!
  if (Array.isArray(state.dinOrder) && state.dinOrder.length > 0) {
    const ordMap = new Map();
    state.dinOrder.forEach((k, i) => ordMap.set(k, i));

    const lockedMainChain = [];
    const units = [];
    const rcdUnitMap = new Map();
    items.forEach((it, orig) => {
      if (((it.kind === 'panel' || it.kind === 'main-rcd') && it.role !== 'control') || it.belongsToMainRcd || it.belongsToMain) {
        if (it.role === 'distblock') {
          const dbObj = allDistBlocks.find(d => `db:${d.id}` === it.itemKey);
          if (dbObj && dbObj.after && validRcdIdsSet.has(dbObj.after)) {
            if (rcdUnitMap.has(dbObj.after)) rcdUnitMap.get(dbObj.after).dbs.push({ it, orig });
            else units.push({ key: it.itemKey, orig, head: it, dbs: [], children: [] });
            return;
          }
        }
        // Main breaker (-Q0), Main RCD (-F0) + its adjacent MCBs, and series backbone stay locked at bottom-left!
        lockedMainChain.push(it);
      } else if (it.kind === 'rcd' && it.id) {
        const u = { key: it.itemKey, orig, head: it, dbs: [], children: [] };
        rcdUnitMap.set(it.id, u);
        units.push(u);
      } else if (it.rcdGroupId && rcdUnitMap.has(it.rcdGroupId)) {
        rcdUnitMap.get(it.rcdGroupId).children.push({ it, orig });
      } else {
        units.push({ key: it.itemKey, orig, head: it, dbs: [], children: [] });
      }
    });

    const getUnitRank = (u) => {
      if (ordMap.has(u.key)) return ordMap.get(u.key);
      let best = 10000 + u.orig;
      u.children.forEach(ch => {
        if (ordMap.has(ch.it.itemKey)) best = Math.min(best, ordMap.get(ch.it.itemKey) - 0.1);
      });
      return best;
    };

    units.sort((a, b) => getUnitRank(a) - getUnitRank(b) || a.orig - b.orig);
    items.length = 0;
    lockedMainChain.forEach(it => items.push(it));
    units.forEach(u => {
      items.push(u.head);
      u.dbs.forEach(d => items.push(d.it));
      u.children.sort((a, b) => {
        const ra = ordMap.has(a.it.itemKey) ? ordMap.get(a.it.itemKey) : (10000 + a.orig);
        const rb = ordMap.has(b.it.itemKey) ? ordMap.get(b.it.itemKey) : (10000 + b.orig);
        return ra - rb || a.orig - b.orig;
      });
      u.children.forEach(ch => items.push(ch.it));
    });
  }

  // v172/v174: Pack into DIN rows — ALWAYS keep each RCD together with its own child MCBs on the same row!
  const rows = [];
  let curRow = [];
  let curUsed = 0;
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const w = Math.min(cols, item.width);

    let forceNewRow = false;
    const isRegularRcdPack = item.kind === 'rcd' && item.id;
    const isSeriesRcdPack = item.role === 'rcd' && item.kind === 'circuit' && item.id && String(item.itemKey || '').startsWith('sr:');
    if ((isRegularRcdPack || isSeriesRcdPack) && curRow.length > 0) {
      let groupW = w;
      let firstChildW = 0;
      for (let j = idx + 1; j < items.length; j++) {
        const nxt = items[j];
        const belongsToRcd = isRegularRcdPack
          ? ((nxt.role === 'mcb' && nxt.rcdGroupId === item.id) || nxt.role === 'distblock')
          : (nxt.role === 'mcb' && nxt.id === item.id);
        if (belongsToRcd) {
          const nw = Math.min(cols, nxt.width);
          if (firstChildW === 0) firstChildW = nw;
          groupW += nw;
        } else {
          break;
        }
      }
      if ((groupW <= cols && curUsed + groupW > cols) || (firstChildW > 0 && curUsed + w + firstChildW > cols)) {
        forceNewRow = true;
      }
    }

    if ((forceNewRow || curUsed + w > cols) && curRow.length > 0) {
      rows.push({ items: curRow, used: curUsed });
      curRow = [];
      curUsed = 0;
    }
    curRow.push({ ...item, width: w, startSlot: curUsed });
    curUsed += w;
  }
  if (curRow.length > 0 || rows.length === 0) {
    rows.push({ items: curRow, used: curUsed });
  }

  const usedModules = items.reduce((s, i) => s + i.width, 0);
  const autoRows = Math.max(rows.length, Math.ceil((usedModules * 1.25) / cols));
  const minRows = Number(ui.panelRows) > 0 ? Math.max(rows.length, Number(ui.panelRows)) : autoRows;
  while (rows.length < minRows) {
    rows.push({ items: [], used: 0 });
  }

  const totalSlots = rows.length * cols;
  const spareModules = Math.max(0, totalSlots - usedModules);
  const sparePct = totalSlots > 0 ? Math.round((spareModules / totalSlots) * 100) : 0;
  const fillPct = totalSlots > 0 ? Math.min(100, Math.round((usedModules / totalSlots) * 100)) : 0;

  // Standard Israeli cabinet recommendation (needs >= 20% spare per IEC/Israeli standard)
  const stdSizes = [12, 18, 24, 36, 48, 54, 72, 96, 108, 144];
  const minReqWithSpare = Math.ceil(usedModules * 1.25);
  const recSize = stdSizes.find(s => s >= minReqWithSpare) || 144;
  const recRows = recSize <= 18 ? 1 : (recSize <= 36 ? 2 : (recSize <= 54 ? 3 : 4));

  return {
    cols,
    rows,
    items,
    usedModules,
    totalSlots,
    spareModules,
    sparePct,
    fillPct,
    recSize,
    recRows,
    sc,
    rtl: false
  };
}

let lastPanelSvgW = 824;
let lastPanelSvgH = 340;
let lastFpSvgW = FP_W;
let lastFpSvgH = FP_H;
let panelZoom = 1;
let panelBaseZoom = 1;
let fpBaseZoom = 1;
let sldBaseZoom = 1;
let panelPanX = 20;
let panelPanY = 20;
let panelDragMoved = false;

function computeBaseFitZoom(vpEl, contentW, contentH, pad = 0) {
  if (!vpEl || contentW <= 0 || contentH <= 0) return 0;
  const vw = vpEl.clientWidth;
  const vh = vpEl.clientHeight;
  if (vw <= 0 || vh <= 0) return 0;
  return Math.max(0.1, Math.min((vw - pad * 2) / contentW, (vh - pad * 2) / contentH));
}

function clampViewportPan(vpEl, contentW, contentH, zoom, panX, panY) {
  if (!vpEl) return { x: panX, y: panY, canPan: true };
  const vw = vpEl.clientWidth;
  const vh = vpEl.clientHeight;
  if (vw <= 0 || vh <= 0) return { x: panX, y: panY, canPan: true };
  const sw = contentW * zoom;
  const sh = contentH * zoom;
  const canPanX = sw > vw + 1;
  const canPanY = sh > vh + 1;
  const x = canPanX ? Math.max(vw - sw, Math.min(0, panX)) : (vw - sw) / 2;
  const y = canPanY ? Math.max(vh - sh, Math.min(0, panY)) : (vh - sh) / 2;
  return { x, y, canPan: canPanX || canPanY };
}

function zoomAroundCenter(vpEl, prevZoom, nextZoom, panX, panY) {
  if (!vpEl || prevZoom <= 0) return { x: panX, y: panY };
  const cx = vpEl.clientWidth / 2;
  const cy = vpEl.clientHeight / 2;
  return {
    x: cx - (cx - panX) * (nextZoom / prevZoom),
    y: cy - (cy - panY) * (nextZoom / prevZoom)
  };
}

function applyPanelTransform() {
  const vp = document.getElementById('panel-viewport');
  const stage = document.getElementById('panel-stage');
  const svg = document.querySelector('#panel-din-svg-host svg');
  const pad = vp && vp.clientWidth < 640 ? 4 : 8;
  const baseZ = computeBaseFitZoom(vp, lastPanelSvgW, lastPanelSvgH, pad);
  if (baseZ > 0) panelBaseZoom = baseZ;
  panelZoom = Math.max(panelBaseZoom, Math.min(panelBaseZoom * 5, panelZoom));
  const clamped = clampViewportPan(vp, lastPanelSvgW, lastPanelSvgH, panelZoom, panelPanX, panelPanY);
  panelPanX = clamped.x;
  panelPanY = clamped.y;
  if (vp) vp.classList.toggle('pan-locked', !clamped.canPan);
  if (svg) {
    svg.style.width = `${Math.round(lastPanelSvgW * panelZoom)}px`;
    svg.style.height = `${Math.round(lastPanelSvgH * panelZoom)}px`;
  }
  if (stage) stage.style.transform = `translate(${Math.round(panelPanX)}px, ${Math.round(panelPanY)}px)`;
  const pzPct = Math.round((panelZoom / (panelBaseZoom || 1)) * 100);
  document.querySelectorAll('[data-panel-zoom="fit"]').forEach(el => { el.textContent = `${pzPct}%`; });
}

function isForceLandscapeRotated() {
  return document.documentElement.classList.contains('force-landscape-rot');
}

function syncForceLandscapeMode() {
  const root = document.documentElement;
  root.classList.remove('force-landscape-rot');
  root.style.removeProperty('--fl-vw');
  root.style.removeProperty('--fl-vh');
  return false;
}

function toLocalDelta(dx, dy) {
  return isForceLandscapeRotated() ? { dx: dy, dy: -dx } : { dx, dy };
}

function toLocalPoint(el, clientX, clientY) {
  const r = el.getBoundingClientRect();
  if (!isForceLandscapeRotated()) return { x: clientX - r.left, y: clientY - r.top };
  return { x: clientY - r.top, y: r.right - clientX };
}

function fitPanelToViewport() {
  const vp = document.getElementById('panel-viewport');
  if (!vp) return;
  const vw = vp.clientWidth;
  const vh = vp.clientHeight;
  if (vw <= 0 || vh <= 0) return;
  const pad = vw < 640 ? 4 : 8;
  const baseZ = computeBaseFitZoom(vp, lastPanelSvgW, lastPanelSvgH, pad);
  if (baseZ <= 0) return;
  panelBaseZoom = baseZ;
  panelZoom = baseZ;
  panelPanX = Math.max(pad, (vw - lastPanelSvgW * panelZoom) / 2);
  panelPanY = Math.max(pad, (vh - lastPanelSvgH * panelZoom) / 2);
  applyPanelTransform();
}

// v206: Preserve user zoom & pan when selecting components or toggling sidebars (only re-fit when already at 100% fit)
function refreshPanelForViewport() {
  const vp = document.getElementById('panel-viewport');
  if (!vp) return;
  const pad = vp.clientWidth < 640 ? 4 : 8;
  const prevBase = panelBaseZoom || 1;
  const isZoomedIn = panelZoom > prevBase * 1.03;
  const nextBase = computeBaseFitZoom(vp, lastPanelSvgW, lastPanelSvgH, pad);
  if (!isZoomedIn) {
    fitPanelToViewport();
    return;
  }
  const relScale = panelZoom / prevBase;
  if (nextBase > 0) panelBaseZoom = nextBase;
  panelZoom = Math.max(panelBaseZoom, Math.min(panelBaseZoom * 5, panelBaseZoom * relScale));
  applyPanelTransform();
}

function generatePanelDinSVG(layout, analysis, forExport) {
  const m = state.meta;
  const showWires = ui.panelShowWires !== false;
  // v225: Legacy inline wiring blocks disabled; all automatic wiring is rendered cleanly by js/wiring.js
  const drawAutoWires = false;
  const termSpec = buildPanelTerminalBarsSpec();
  const MOD_W = 42;
  const effDistBlocks = typeof getEffectiveDistBlocks === 'function'
    ? getEffectiveDistBlocks(state)
    : (Array.isArray(m.distBlocks) ? m.distBlocks : []);
  const row0HasXd = layout.rows.length > 0 && layout.rows[0].items && layout.rows[0].items.some(it => it.role === 'distblock');
  const upperXdTargetCount = (showWires && row0HasXd && layout.rows.length > 1)
    ? layout.rows.slice(1).reduce((sum, rr) => sum + ((rr && rr.items) ? rr.items.filter(it => it.role === 'rcd' || it.role === 'spd' || it.role === 'meter' || it.role === 'relay').length : 0), 0)
    : 0;
  const railW = layout.cols * MOD_W;
  const nBarCount = (termSpec && Array.isArray(termSpec.neutralBars)) ? termSpec.neutralBars.length : 0;
  const nBarGap = nBarCount > 8 ? 6 : (nBarCount > 5 ? 9 : 14);
  const maxBarsPerRow = Math.max(4, Math.floor((railW + nBarGap) / (60 + nBarGap)));
  const nBarRowCount = nBarCount > 0 ? Math.max(1, Math.ceil(nBarCount / maxBarsPerRow)) : 1;
  const useNeutralHarness = showWires && nBarCount >= 4;
  const PAD_X = (upperXdTargetCount >= 2 || useNeutralHarness) ? 56 : 52;
  const HEADER_H = 54;
  const TOP_N_H = showWires
    ? (nBarRowCount * 36 + (useNeutralHarness ? 26 : Math.max(22, 10 + nBarCount * 4.5)))
    : 0;
  const hasUpperSupplyTargets = layout.rows.length > 1 && layout.rows.slice(1).some(rr =>
    rr && rr.items && rr.items.some(it => it.role === 'rcd' || it.role === 'spd' || it.role === 'meter' || it.role === 'relay')
  );
  const hasStarDist = showWires && effDistBlocks.length > 0 && state.rcdGroups.length >= 2;
  const hasUpperRiser = showWires && layout.rows.length > 1 && (effDistBlocks.length > 0 || hasUpperSupplyTargets);
  const baseWireTopH = hasStarDist
    ? Math.min(72, Math.max(hasUpperRiser ? 58 : 36, 36 + Math.min(3, state.rcdGroups.length - 1) * 16))
    : (hasUpperRiser ? 56 : 34);
  const WIRE_TOP_H = showWires ? baseWireTopH : 6;
  const BREAKER_H = 158;
  const WIRE_BOT_H = showWires ? 34 : 0;
  const LABEL_H = ui.panelShowLabels ? 48 : 0;
  const ROW_GAP = showWires ? 14 : 18;
  const ROW_TOTAL_H = WIRE_TOP_H + BREAKER_H + WIRE_BOT_H + LABEL_H + ROW_GAP;
  const BOT_PE_H = showWires ? 54 : 0;
  const FOOTER_H = 26;

  const svgW = Math.max(700, railW + PAD_X * 2);
  const railX0 = Math.round((svgW - railW) / 2);
  const svgH = HEADER_H + TOP_N_H + layout.rows.length * ROW_TOTAL_H + BOT_PE_H + FOOTER_H;
  if (!forExport) {
    lastPanelSvgW = svgW;
    lastPanelSvgH = svgH;
  }

  const sysTxt = m.systemType === '3P' ? `3×${m.mainBreaker.amps}A` : `1×${m.mainBreaker.amps}A`;
  const parts = [];
  const sizeAttrs = forExport ? `width="100%" style="max-width:${svgW}px; display:block; margin:0 auto;` : `width="${svgW}" height="${svgH}" style="display:block;`;
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" direction="ltr" viewBox="0 0 ${svgW} ${svgH}" ${sizeAttrs} direction:ltr; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">`);
  parts.push(`<defs>
    <filter id="breakerShadow" x="-12%" y="-10%" width="128%" height="128%">
      <feDropShadow dx="1.4" dy="4.2" stdDeviation="2.8" flood-color="#0f172a" flood-opacity="0.28"/>
    </filter>
    <filter id="railShadow" x="-4%" y="-25%" width="108%" height="175%">
      <feDropShadow dx="0" dy="2.4" stdDeviation="1.9" flood-color="#0f172a" flood-opacity="0.22"/>
    </filter>
    <filter id="wireShadow" x="-8%" y="-8%" width="116%" height="116%">
      <feDropShadow dx="1" dy="2.2" stdDeviation="1.3" flood-color="#0f172a" flood-opacity="0.25"/>
    </filter>
    <linearGradient id="dinMetal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#64748b"/>
      <stop offset="12%" stop-color="#cbd5e1"/>
      <stop offset="28%" stop-color="#f8fafc"/>
      <stop offset="52%" stop-color="#e2e8f0"/>
      <stop offset="76%" stop-color="#cbd5e1"/>
      <stop offset="90%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#475569"/>
    </linearGradient>
    <linearGradient id="cabShell" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="48%" stop-color="#f4f6f9"/>
      <stop offset="100%" stop-color="#dfe5ee"/>
    </linearGradient>
    <linearGradient id="cabInterior" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e5e9f0"/>
      <stop offset="18%" stop-color="#eef1f6"/>
      <stop offset="82%" stop-color="#eaedf3"/>
      <stop offset="100%" stop-color="#dce2ec"/>
    </linearGradient>
    <linearGradient id="cabAoTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.22"/>
      <stop offset="35%" stop-color="#0f172a" stop-opacity="0.07"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cabAoLeft" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.18"/>
      <stop offset="40%" stop-color="#0f172a" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cabAoRight" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.15"/>
      <stop offset="40%" stop-color="#0f172a" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cabAoBot" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="voltaRailVert" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="22%" stop-color="#e2e8f0"/>
      <stop offset="50%" stop-color="#f8fafc"/>
      <stop offset="78%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="hagerClip" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#3f3f46"/>
      <stop offset="25%" stop-color="#18181b"/>
      <stop offset="85%" stop-color="#09090b"/>
      <stop offset="100%" stop-color="#27272a"/>
    </linearGradient>
    <linearGradient id="qcBlue" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#60a5fa"/>
      <stop offset="16%" stop-color="#2563eb"/>
      <stop offset="82%" stop-color="#1d4ed8"/>
      <stop offset="100%" stop-color="#1e3a8a"/>
    </linearGradient>
    <linearGradient id="qcGreen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4ade80"/>
      <stop offset="18%" stop-color="#16a34a"/>
      <stop offset="82%" stop-color="#15803d"/>
      <stop offset="100%" stop-color="#14532d"/>
    </linearGradient>
    <linearGradient id="qcYellow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="25%" stop-color="#facc15"/>
      <stop offset="85%" stop-color="#eab308"/>
      <stop offset="100%" stop-color="#ca8a04"/>
    </linearGradient>
    <linearGradient id="hagerBusbar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f1f5f9"/>
      <stop offset="45%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#cbd5e1"/>
    </linearGradient>
    <linearGradient id="abbBodyTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#dcdfe4"/>
      <stop offset="18%" stop-color="#eff1f5"/>
      <stop offset="72%" stop-color="#e5e8ed"/>
      <stop offset="100%" stop-color="#cfd4dc"/>
    </linearGradient>
    <linearGradient id="abbBodyBot" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#d2d7df"/>
      <stop offset="30%" stop-color="#eceff3"/>
      <stop offset="85%" stop-color="#dfe3ea"/>
      <stop offset="100%" stop-color="#c4cad4"/>
    </linearGradient>
    <linearGradient id="abbFace" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="20%" stop-color="#f8fafc"/>
      <stop offset="80%" stop-color="#eff2f6"/>
      <stop offset="100%" stop-color="#e1e6ed"/>
    </linearGradient>
    <linearGradient id="abbSideShadow" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.17"/>
      <stop offset="55%" stop-color="#0f172a" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="screwWell" cx="50%" cy="44%" r="58%">
      <stop offset="0%" stop-color="#090d12"/>
      <stop offset="58%" stop-color="#272e38"/>
      <stop offset="88%" stop-color="#64748b"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </radialGradient>
    <linearGradient id="screwHead" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="38%" stop-color="#cbd5e1"/>
      <stop offset="78%" stop-color="#64748b"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="abbPocket" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#090c10"/>
      <stop offset="48%" stop-color="#171c22"/>
      <stop offset="100%" stop-color="#2c333c"/>
    </linearGradient>
    <linearGradient id="abbDolly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#646d78"/>
      <stop offset="16%" stop-color="#2e343c"/>
      <stop offset="74%" stop-color="#14181d"/>
      <stop offset="100%" stop-color="#3b424c"/>
    </linearGradient>
    <linearGradient id="abbDollyLip" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#757f8c"/>
      <stop offset="45%" stop-color="#374151"/>
      <stop offset="100%" stop-color="#0f1318"/>
    </linearGradient>
    <linearGradient id="dollyShadow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.58"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="abbTestWhite" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="70%" stop-color="#eceee9"/>
      <stop offset="100%" stop-color="#d4d8d0"/>
    </linearGradient>
    <linearGradient id="termBlockBody" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f4f5f1"/>
      <stop offset="50%" stop-color="#e3e6e0"/>
      <stop offset="100%" stop-color="#cdd2c9"/>
    </linearGradient>
    <linearGradient id="spdCart" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fdfdfb"/>
      <stop offset="100%" stop-color="#e7eae4"/>
    </linearGradient>
    <linearGradient id="lcdGlass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>`);

  // Helper: photorealistic insulated 3D copper wire path
  const renderWire = (d, col, hi, w = 4.4) => `
    <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.35" stroke-width="${w + 1.3}" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${hi}" stroke-opacity="0.42" stroke-width="1.15" stroke-linecap="round"/>
  `;

  // Helper: yellow-green PE striped earth wire
  const renderPeWire = (d, w = 4.2) => `
    <path d="${d}" fill="none" stroke="#14532d" stroke-opacity="0.35" stroke-width="${w + 1.2}" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#eab308" stroke-width="${w}" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#16a34a" stroke-width="${w - 0.6}" stroke-dasharray="7 6" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#fef08a" stroke-opacity="0.4" stroke-width="1" stroke-linecap="round"/>
  `;

  // Helper: photorealistic Israeli insulated 3D wire path (L1 brown, L2 brown-orange, L3 brown-black, N blue)
  // v185/v191: Unified sleek gauge across panel (2.35px standard, 2.6px main supply, or thin 1.3-1.8px for multi-bundle -XD1 risers)
  const renderPhaseWire = (d, phKey, w = 2.35, isTap = false) => {
    const ew = w >= 4.1 ? 2.6 : (w < 2.35 ? Math.max(1.15, w) : 2.35);
    const outW = (ew + Math.min(0.72, ew * 0.30)).toFixed(2);
    const hiW = Math.min(0.72, ew * 0.30).toFixed(2);
    const cap = isTap ? 'butt' : 'round';
    if (phKey === 'N') {
      return `
        <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.30" stroke-width="${outW}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#2563eb" stroke-width="${ew}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#93c5fd" stroke-opacity="0.50" stroke-width="${hiW}" stroke-linecap="${cap}"/>
      `;
    }
    if (phKey === 'L2') {
      // חום-כתום: Brown outer PVC insulation with vivid orange longitudinal tracer stripe
      return `
        <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.30" stroke-width="${outW}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#7c2d12" stroke-width="${ew}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#f97316" stroke-width="${(ew * 0.48).toFixed(2)}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#fed7aa" stroke-opacity="0.45" stroke-width="${Math.min(0.52, ew * 0.22).toFixed(2)}" stroke-linecap="${cap}"/>
      `;
    }
    if (phKey === 'L3') {
      // חום-שחור: Warm brown outer PVC insulation with jet-black longitudinal tracer stripe
      return `
        <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.30" stroke-width="${outW}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#92400e" stroke-width="${ew}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#09090b" stroke-width="${(ew * 0.50).toFixed(2)}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#6b7280" stroke-opacity="0.38" stroke-width="${Math.min(0.48, ew * 0.20).toFixed(2)}" stroke-linecap="${cap}"/>
      `;
    }
    // L1 = חום (Solid rich brown)
    return `
      <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.30" stroke-width="${outW}" stroke-linecap="${cap}"/>
      <path d="${d}" fill="none" stroke="#7c2d12" stroke-width="${ew}" stroke-linecap="${cap}"/>
      <path d="${d}" fill="none" stroke="#d97706" stroke-opacity="0.46" stroke-width="${hiW}" stroke-linecap="${cap}"/>
    `;
  };

  // Helper: resolve exact Israeli conductor phase key for a device pole ('L1' | 'L2' | 'L3' | 'N')
  const polePhaseKey = (item, poleIdx, isNeutralPole, is3PBoard) => {
    if (isNeutralPole) return 'N';
    if (!is3PBoard) return 'L1';
    if (item.width >= 3) {
      return ['L1', 'L2', 'L3'][poleIdx % 3];
    }
    const ph = String(item.phase || 'L1');
    if (ph === 'L2') return 'L2';
    if (ph === 'L3') return 'L3';
    return 'L1';
  };

  // Helper: render realistic deep recessed Phillips/Pozidriv terminal screw cavity (ABB style)
  const renderTerminalScrew = (cx, cy) => `
    <rect x="${cx - 9}" y="${cy - 8.5}" width="18" height="17" rx="3" fill="#d5d9d2" stroke="#b3b8ae" stroke-width="0.6"/>
    <circle cx="${cx}" cy="${cy}" r="6.8" fill="url(#screwWell)"/>
    <circle cx="${cx}" cy="${cy}" r="4.6" fill="url(#screwHead)" stroke="#475569" stroke-width="0.6"/>
    <line x1="${cx - 3.1}" y1="${cy}" x2="${cx + 3.1}" y2="${cy}" stroke="#272c33" stroke-width="1.15" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy - 2.9}" x2="${cx}" y2="${cy + 2.9}" stroke="#3b424c" stroke-width="0.95" stroke-linecap="round"/>
    <line x1="${cx - 1.8}" y1="${cy - 1.8}" x2="${cx + 1.8}" y2="${cy + 1.8}" stroke="#4b5563" stroke-opacity="0.45" stroke-width="0.5"/>
  `;

  // Helper: render photorealistic ABB charcoal-black toggle lever + red I-ON mechanical window
  const renderAbbToggle = (x, y, w, polesCount, showRedFlag = true) => {
    const out = [];
    const pCount = Math.max(1, polesCount);
    const pW = w / pCount;

    // Recessed mechanical switch pockets per pole
    for (let p = 0; p < pCount; p++) {
      const px = x + p * pW;
      const cx = px + 6;
      const cw = pW - 12;
      // Outer molded bezel recess
      out.push(`<rect x="${cx - 1.5}" y="${y - 1.5}" width="${cw + 3}" height="34" rx="3" fill="#dcdfd8" stroke="#b6bbb1" stroke-width="0.65"/>`);
      // Deep dark switch slot
      out.push(`<rect x="${cx}" y="${y}" width="${cw}" height="31" rx="2.2" fill="url(#abbPocket)" stroke="#374151" stroke-width="0.6"/>`);
      // Red I-ON mechanical indicator window inside pocket (authentic ABB System Pro M look!)
      if (showRedFlag) {
        out.push(`<g class="din-lever-flag">`);
        out.push(`<rect x="${cx + 2}" y="${y + 21}" width="${cw - 4}" height="8" rx="1.2" fill="#b91c1c" stroke="#7f1d1d" stroke-width="0.45"/>`);
        out.push(`<text x="${px + pW / 2}" y="${y + 27}" text-anchor="middle" fill="#ffffff" font-size="5.6" font-weight="800" font-family="monospace">I-ON</text>`);
        out.push(`</g>`);
      }
    }

    out.push(`<g class="din-lever-handle">`);
    if (pCount > 1) {
      // Cast shadow beneath ganged charcoal tie-bar
      out.push(`<rect x="${x + 4.5}" y="${y + 13}" width="${w - 9}" height="7.5" rx="1.5" fill="url(#dollyShadow)"/>`);
      // Continuous sculpted charcoal-black tie-bar handle spanning all poles (pushed UP = ON)
      out.push(`<rect x="${x + 4}" y="${y + 1.5}" width="${w - 8}" height="14" rx="3" fill="url(#abbDolly)" stroke="#0f1318" stroke-width="0.85"/>`);
      // Sculpted curved ergonomic thumb lip at bottom edge of tie-bar
      out.push(`<rect x="${x + 5.5}" y="${y + 10.5}" width="${w - 11}" height="4.2" rx="1.8" fill="url(#abbDollyLip)"/>`);
      // Top metallic-matte specular highlight ridge
      out.push(`<line x1="${x + 8}" y1="${y + 3.6}" x2="${x + w - 8}" y2="${y + 3.6}" stroke="#ffffff" stroke-opacity="0.34" stroke-width="1.2" stroke-linecap="round"/>`);
    } else {
      const cx = x + 6;
      const cw = w - 12;
      // Cast shadow beneath raised lever
      out.push(`<rect x="${cx + 1}" y="${y + 13}" width="${cw - 2}" height="7.5" rx="1.5" fill="url(#dollyShadow)"/>`);
      // Sculpted 3D charcoal-black toggle lever (ON = UP)
      out.push(`<rect x="${cx + 1}" y="${y + 1.5}" width="${cw - 2}" height="14" rx="2.8" fill="url(#abbDolly)" stroke="#0f1318" stroke-width="0.8"/>`);
      // Ergonomic curved thumb grip ridge
      out.push(`<rect x="${cx + 2.2}" y="${y + 10.5}" width="${cw - 4.4}" height="4" rx="1.6" fill="url(#abbDollyLip)"/>`);
      // Top specular highlight
      out.push(`<line x1="${cx + 4}" y1="${y + 3.6}" x2="${cx + cw - 4}" y2="${y + 3.6}" stroke="#ffffff" stroke-opacity="0.36" stroke-width="1.15" stroke-linecap="round"/>`);
    }
    out.push(`</g>`);
    return out.join('');
  };

  // 1. Photorealistic Hager Volta White Flush-Mount Cabinet Frame + Recessed 3D Metal Cavity
  parts.push(`<rect x="1" y="1" width="${svgW - 2}" height="${svgH - 2}" rx="7" fill="url(#cabShell)" stroke="#cbd5e1" stroke-width="1.8"/>`);
  // Crisp outer top-left studio highlight & bottom-right frame bevel
  parts.push(`<path d="M 8 2.5 L ${svgW - 8} 2.5 M 2.5 8 L 2.5 ${svgH - 8}" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>`);
  parts.push(`<rect x="18" y="14" width="${svgW - 36}" height="${svgH - 28}" rx="3.5" fill="url(#cabInterior)" stroke="#94a3b8" stroke-width="1.1"/>`);

  // Subtle stamped sheet-metal horizontal ribs on backplate (authentic Hager Volta steel backbox)
  for (let ribY = HEADER_H + 34; ribY < svgH - FOOTER_H - 32; ribY += 46) {
    parts.push(`<line x1="28" y1="${ribY}" x2="${svgW - 28}" y2="${ribY}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.5"/>`);
    parts.push(`<line x1="28" y1="${ribY + 1.8}" x2="${svgW - 28}" y2="${ribY + 1.8}" stroke="#94a3b8" stroke-opacity="0.22" stroke-width="1"/>`);
  }

  // Realistic 4-sided Inner Ambient Occlusion Shadows cast by the thick white flush frame
  parts.push(`<rect x="18.5" y="14.5" width="${svgW - 37}" height="18" rx="3" fill="url(#cabAoTop)" pointer-events="none"/>`);
  parts.push(`<rect x="18.5" y="14.5" width="16" height="${svgH - 29}" rx="3" fill="url(#cabAoLeft)" pointer-events="none"/>`);
  parts.push(`<rect x="${svgW - 34.5}" y="14.5" width="16" height="${svgH - 29}" rx="3" fill="url(#cabAoRight)" pointer-events="none"/>`);
  parts.push(`<rect x="18.5" y="${svgH - 28.5}" width="${svgW - 37}" height="14" rx="3" fill="url(#cabAoBot)" pointer-events="none"/>`);

  // Galvanized vertical side chassis rails with stamped oblong cutouts & metallic depth shadow
  const leftRailX = 24;
  const rightRailX = svgW - 36;
  [leftRailX, rightRailX].forEach((ux) => {
    parts.push(`<g filter="url(#railShadow)">`);
    parts.push(`<rect x="${ux}" y="${HEADER_H + 6}" width="12" height="${svgH - HEADER_H - FOOTER_H - 18}" rx="1.5" fill="url(#voltaRailVert)" stroke="#64748b" stroke-width="0.75"/>`);
    parts.push(`<line x1="${ux + 3}" y1="${HEADER_H + 7}" x2="${ux + 3}" y2="${svgH - FOOTER_H - 13}" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1"/>`);
    for (let hy = HEADER_H + 18; hy < svgH - FOOTER_H - 20; hy += 22) {
      parts.push(`<rect x="${ux + 4}" y="${hy - 3}" width="4" height="6.5" rx="2" fill="#475569" opacity="0.62"/>`);
      parts.push(`<rect x="${ux + 4.4}" y="${hy - 2.4}" width="3.2" height="5.2" rx="1.6" fill="#cbd5e1" opacity="0.35"/>`);
    }
    parts.push(`</g>`);
  });

  // 4 Corner Flush-Frame Recessed Metallic Screws
  [[10, 10], [svgW - 10, 10], [10, svgH - 10], [svgW - 10, svgH - 10]].forEach(([sx, sy]) => {
    parts.push(`<circle cx="${sx}" cy="${sy}" r="4.2" fill="#cbd5e1" stroke="#94a3b8" stroke-width="0.6"/>`);
    parts.push(`<circle cx="${sx}" cy="${sy}" r="3.1" fill="url(#screwHead)" stroke="#64748b" stroke-width="0.6"/>`);
    parts.push(`<line x1="${sx - 1.9}" y1="${sy - 1.9}" x2="${sx + 1.9}" y2="${sy + 1.9}" stroke="#334155" stroke-width="0.9"/>`);
    parts.push(`<line x1="${sx - 1.9}" y1="${sy + 1.9}" x2="${sx + 1.9}" y2="${sy - 1.9}" stroke="#475569" stroke-width="0.65"/>`);
  });

  // Clean White/Slate Hager Technical Nameplate Header (recessed with crisp top shadow)
  const encSpec = typeof getEnclosureSpec === 'function' ? getEnclosureSpec(layout.cols, layout.rows.length, m) : null;
  const encDimPart = encSpec ? ` • &#x2066;${encSpec.wMm}×${encSpec.hMm}×${encSpec.dMm}&#x2069; מ"מ` : '';
  const encLeftPart = encSpec ? `${encSpec.mountLabel} • ${encSpec.ip}` : 'IP30/40';
  parts.push(`<rect x="${railX0}" y="18" width="${railW}" height="32" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" filter="url(#railShadow)"/>`);
  parts.push(`<rect x="${railX0}" y="18" width="4.5" height="32" rx="1.5" fill="url(#qcBlue)"/>`);
  parts.push(`<text x="${railX0 + railW - 12}" y="32" text-anchor="start" direction="rtl" unicode-bidi="isolate" fill="#0f172a" font-size="12.2" font-weight="800">${esc(m.panelName)} — ${esc(m.projectName)}</text>`);
  parts.push(`<text x="${railX0 + railW - 12}" y="44" text-anchor="start" direction="rtl" unicode-bidi="isolate" fill="#64748b" font-size="9.0">ת"י 61439 • ארון &#x2066;${layout.totalSlots}M (${layout.rows.length}×${layout.cols})&#x2069;${encDimPart} • &#x2066;${layout.usedModules}&#x2069; בשימוש / &#x2066;${layout.spareModules}&#x2069; פנויים</text>`);
  parts.push(`<text x="${railX0 + 12}" y="32" text-anchor="start" fill="#1d4ed8" font-size="11.2" font-weight="800" font-family="monospace">${esc(sysTxt)} • ${esc(m.earthing)}</text>`);
  parts.push(`<text x="${railX0 + 12}" y="44" text-anchor="start" fill="#475569" font-size="9" font-family="monospace">${esc(m.incomingCable)} • ${esc(encLeftPart)}</text>`);

  // 1b. TOP Hager QuickConnect Isolated Blue Neutral Blocks (-XN0, -XN1, -XN2...)
  const neutralBarPos = new Map();
  const neutralHarnessTaps = [];
  const topCarrierY = HEADER_H + 5;
  const nBarRowH = 36;
  const lastCarrierBotY = topCarrierY + (nBarRowCount - 1) * nBarRowH + 28;
  if (showWires && TOP_N_H > 0) {
    const nBars = termSpec.neutralBars;
    const gap = nBarGap;
    const perRow = Math.max(1, Math.ceil(nBars.length / nBarRowCount));

    let globalIdx = 0;
    for (let rN = 0; rN < nBarRowCount; rN++) {
      const rowBars = nBars.slice(rN * perRow, (rN + 1) * perRow);
      if (rowBars.length === 0) continue;
      const rowY = topCarrierY + rN * nBarRowH;
      const usableW = Math.max(60, railW - gap * Math.max(0, rowBars.length - 1));
      const totalWeight = rowBars.reduce((s, nb) => s + Math.max(4, nb.terminals), 0);

      // Molded light-gray QuickConnect carrier rail across top
      parts.push(`<rect x="${railX0 - 4}" y="${rowY + 4}" width="${railW + 8}" height="14" rx="2" fill="url(#hagerBusbar)" stroke="#94a3b8" stroke-width="0.8" filter="url(#railShadow)"/>`);

      // Compute exact integer widths that STRICTLY sum to usableW (ZERO right-edge overflow!)
      const rawWidths = rowBars.map(nb => Math.max(48, (usableW * Math.max(4, nb.terminals)) / totalWeight));
      const rawSum = rawWidths.reduce((a, b) => a + b, 0);
      const scaleW = rawSum > usableW ? (usableW / rawSum) : 1;

      let curX = railX0;
      rowBars.forEach((nb, localIdx) => {
        const isLastInRow = localIdx === rowBars.length - 1;
        const wBar = isLastInRow
          ? Math.max(44, (railX0 + railW) - curX)
          : Math.max(44, Math.floor(rawWidths[localIdx] * scaleW));
        const bxN = curX;
        const idx = globalIdx++;
        neutralBarPos.set(nb.code, { x: bxN + Math.min(24, wBar * 0.25), midX: bxN + wBar / 2, bxN, wBar, portY: rowY + 26, rowIdx: rN, idx });
        const tip = nb.role === 'main-n'
          ? `פס אפס ראשי QuickConnect (${nb.code}) — חלוקת אפס לפני הפחתים`
          : `פס אפסים מבודד QuickConnect (${nb.code}) עבור ${nb.rcdCode} (${nb.circuits} מעגלים)`;
        parts.push(`<g filter="url(#breakerShadow)"><title>${esc(tip)}</title>`);
        // 3D Blue Hager QuickConnect upper polymer housing
        parts.push(`<rect x="${bxN}" y="${rowY}" width="${wBar}" height="18" rx="3" fill="url(#qcBlue)" stroke="#1e3a8a" stroke-width="0.85"/>`);
        parts.push(`<line x1="${bxN + 3}" y1="${rowY + 1.8}" x2="${bxN + wBar - 3}" y2="${rowY + 1.8}" stroke="#93c5fd" stroke-opacity="0.7" stroke-width="1.2" stroke-linecap="round"/>`);
        // Lower sculpted white QuickConnect push-in terminal ports strip
        parts.push(`<rect x="${bxN + 2}" y="${rowY + 17}" width="${wBar - 4}" height="11.5" rx="2" fill="url(#abbFace)" stroke="#60a5fa" stroke-width="0.8"/>`);
        const labelReserve = wBar < 76 ? 26 : 30;
        const ports = Math.max(2, Math.min(nb.terminals, Math.floor((wBar - labelReserve) / 8.5)));
        const pSpan = Math.max(8, wBar - labelReserve - 6);
        const pStep = ports > 1 ? Math.min(10.5, pSpan / (ports - 1)) : 0;
        for (let i = 0; i < ports; i++) {
          const px = bxN + 8 + i * pStep;
          parts.push(`<rect x="${px - 2.1}" y="${rowY + 19.5}" width="4.2" height="6.5" rx="1" fill="#e2e8f0" stroke="#64748b" stroke-width="0.5"/>`);
          parts.push(`<rect x="${px - 1.0}" y="${rowY + 21.5}" width="2.0" height="2.6" rx="0.4" fill="#334155"/>`);
          parts.push(`<circle cx="${px}" cy="${rowY + 10.5}" r="2.3" fill="url(#screwWell)"/>`);
          parts.push(`<circle cx="${px}" cy="${rowY + 10.5}" r="1.3" fill="url(#screwHead)"/>`);
        }
        // Crisp white label badge on right end of blue block
        const lblFs = wBar < 72 ? 6.4 : 7.2;
        parts.push(`<text x="${bxN + wBar - 4.5}" y="${rowY + 12}" text-anchor="end" fill="#ffffff" font-size="${lblFs}" font-weight="800" font-family="monospace">${esc(nb.code)}</text>`);
        parts.push(`</g>`);
        curX += wBar + gap;
      });
    }
  }

  const trunc = (s, n) => {
    const str = String(s || '');
    return str.length > n ? str.slice(0, n - 1) + '…' : str;
  };

  // v182/v189/v190: Continuous Left-Duct Vertical Supply Riser from -XD1 (or fallback -F0/-Q0 when no -XD1) UP to EVERY upper-row RCD (dedicated star-branched feeders — NO daisy-chaining & ZERO dangling ends!)
  const xdStarHandledUpperKeys = new Set();
  if (drawAutoWires && layout.rows.length > 1) {
    const row0 = layout.rows[0];
    const mainXd = row0 && row0.items ? row0.items.find(it => it.role === 'distblock') : null;
    const upperSupplyRows = [];
    for (let r = 1; r < layout.rows.length; r++) {
      const rr = layout.rows[r];
      const targets = (rr && rr.items) ? rr.items.filter(it => it.role === 'rcd' || it.role === 'spd' || it.role === 'meter' || it.role === 'relay') : [];
      if (targets.length > 0) upperSupplyRows.push({ r, targets });
    }
    const fallbackSrc = !mainXd && row0 && row0.items
      ? (row0.items.find(it => it.itemKey === 'main-rcd' && it.role === 'rcd') || row0.items.find(it => it.role === 'main'))
      : null;
    if ((mainXd || fallbackSrc) && upperSupplyRows.length > 0) {
      const is3PRiser = m.systemType === '3P';
      const riserKeys = is3PRiser ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'N'];
      const visRow0 = layout.rows.length - 1;
      const row0TopY = HEADER_H + TOP_N_H + visRow0 * ROW_TOTAL_H;
      const ry0 = row0TopY + WIRE_TOP_H;
      const rBend = 5.5;
      const rStar = 4.8;

      if (mainXd) {
        // v194: Style 5 — Zip-Tied Bundled Cable Harness (צמה עם אזיקונים שחורים) from -XD1 TOP to upper-row RCDs
        const allUpperTargets = [];
        upperSupplyRows.forEach(({ r, targets }) => {
          const rVis = (layout.rows.length - 1) - r;
          const rTopY = HEADER_H + TOP_N_H + rVis * ROW_TOTAL_H;
          const rRy = rTopY + WIRE_TOP_H;
          targets.forEach((dst, dIdx) => {
            xdStarHandledUpperKeys.add(dst.itemKey);
            allUpperTargets.push({ r, rTopY, rRy, dst, dIdx, rowTargetCount: targets.length });
          });
        });

        const nBundles = allUpperTargets.length;
        const xdVc = layout.rtl ? (layout.cols - mainXd.startSlot - mainXd.width) : mainXd.startSlot;
        const xdBx = railX0 + xdVc * MOD_W;
        const xdBw = mainXd.width * MOD_W;
        const xdIdx0 = row0.items.indexOf(mainXd);
        const xdFedFromBottom = xdIdx0 > 0 && row0.items[xdIdx0 - 1].role === 'rcd';
        const hasRow0RightRcds = row0.items.slice(xdIdx0 + 1).some(it => it.role !== 'mcb' && it.role !== 'rcbo' && it.role !== 'control');
        const polesPerBundle = is3PRiser ? 4 : 2;

        if (nBundles === 1) {
          // Single upper-row RCD: crisp 4-conductor ribbon directly from -XD1 TOP
          const itemB = allUpperTargets[0];
          const { dst, rTopY, rRy } = itemB;
          const dstVc = layout.rtl ? (layout.cols - dst.startSlot - dst.width) : dst.startSlot;
          const dstBx = railX0 + dstVc * MOD_W;
          const dstIsNeutralLast = (dst.width === 4) || (dst.width === 2 && (dst.role === 'rcd' || dst.role === 'spd' || dst.role === 'relay'));
          const polesToFeed = [];
          for (let p = 0; p < dst.width; p++) {
            const isN = dstIsNeutralLast && p === dst.width - 1;
            const phKey = polePhaseKey(dst, p, isN, is3PRiser);
            polesToFeed.push({ p, phKey, dstX: dstBx + p * MOD_W + MOD_W / 2 });
          }
          const xdZoneX0 = xdFedFromBottom ? (xdBx + 12) : (xdBx + xdBw * 0.44);
          const xdZoneX1 = hasRow0RightRcds ? (xdBx + xdBw * 0.62) : (xdBx + xdBw - 12);
          const slotInnerW = Math.max(12, xdZoneX1 - xdZoneX0);
          const intraPitch = 5.0;
          const singleBundleW = (polesToFeed.length - 1) * intraPitch;
          const ductLeftX = Math.max(18, (railX0 - 10) - singleBundleW);
          const sweepTopY = row0TopY + 4.5;
          const rCur = 5.2;

          parts.push(`<g filter="url(#wireShadow)">`);
          polesToFeed.forEach((pf, k) => {
            const revK = (polesToFeed.length - 1) - k;
            const srcX = xdZoneX0 + (polesToFeed.length > 1 ? (k * (slotInnerW / (polesToFeed.length - 1))) : (slotInnerW / 2));
            const sweepY = sweepTopY + revK * intraPitch;
            const ductX = ductLeftX + revK * intraPitch;
            const dstY = Math.max(rTopY + 3 + revK * 2.2, (rRy - 8) - k * 5.2);
            const dstX = pf.dstX;
            const pathD =
              `M ${srcX} ${ry0 + 11} ` +
              `L ${srcX} ${sweepY + rCur} ` +
              `C ${srcX} ${sweepY + rCur * 0.35}, ${srcX - rCur * 0.35} ${sweepY}, ${srcX - rCur} ${sweepY} ` +
              `L ${ductX + rCur} ${sweepY} ` +
              `C ${ductX + rCur * 0.35} ${sweepY}, ${ductX} ${sweepY - rCur * 0.35}, ${ductX} ${sweepY - rCur} ` +
              `L ${ductX} ${dstY + rCur} ` +
              `C ${ductX} ${dstY + rCur * 0.35}, ${ductX + rCur * 0.35} ${dstY}, ${ductX + rCur} ${dstY} ` +
              `L ${dstX - rCur} ${dstY} ` +
              `C ${dstX - rCur * 0.35} ${dstY}, ${dstX} ${dstY + rCur * 0.35}, ${dstX} ${dstY + rCur} ` +
              `L ${dstX} ${rRy + 5}`;
            parts.push(renderPhaseWire(pathD, pf.phKey, 2.25, true));
          });
          parts.push(`</g>`);
        } else {
          // 2+ upper-row RCDs: Style 5 Zip-Tied Bundled Cable Harness
          const xdExitX = xdFedFromBottom
            ? (hasRow0RightRcds ? (xdBx + xdBw * 0.38) : (xdBx + xdBw * 0.50))
            : (hasRow0RightRcds ? (xdBx + xdBw * 0.52) : (xdBx + xdBw * 0.66));
          const hSweepY = row0TopY + 12.5;
          const hx = Math.max(20, railX0 - 22);
          const hRad = 9;

          // Pre-compute peel-out branches for each upper RCD
          let topMostDstY = hSweepY - 20;
          const harnessBranches = [];
          allUpperTargets.forEach((itemB) => {
            const { dst, rTopY, rRy, dIdx, rowTargetCount } = itemB;
            const dstVc = layout.rtl ? (layout.cols - dst.startSlot - dst.width) : dst.startSlot;
            const dstBx = railX0 + dstVc * MOD_W;
            const dstIsNeutralLast = (dst.width === 4) || (dst.width === 2 && (dst.role === 'rcd' || dst.role === 'spd' || dst.role === 'relay'));
            const polesToFeed = [];
            for (let p = 0; p < dst.width; p++) {
              const isN = dstIsNeutralLast && p === dst.width - 1;
              const phKey = polePhaseKey(dst, p, isN, is3PRiser);
              polesToFeed.push({ p, phKey, dstX: dstBx + p * MOD_W + MOD_W / 2 });
            }
            const rowPitch = rowTargetCount >= 2 ? 4.0 : 5.2;
            const rowBundleGap = rowTargetCount >= 2 ? 4.8 : 0;
            const rowBundleH = (polesToFeed.length - 1) * rowPitch + rowBundleGap;
            const rowBaseBottomY = rRy - 8 - dIdx * rowBundleH;
            const branchWires = polesToFeed.map((pf, k) => {
              const revK = (polesToFeed.length - 1) - k;
              const dstY = Math.max(rTopY + 3 + revK * 2.2, rowBaseBottomY - k * rowPitch);
              if (dstY < topMostDstY) topMostDstY = dstY;
              return { phKey: pf.phKey, dstX: pf.dstX, dstY, rRy };
            });
            harnessBranches.push({ branchWires, midY: (branchWires[0].dstY + branchWires[branchWires.length - 1].dstY) / 2 });
          });

          parts.push(`<g filter="url(#wireShadow)">`);
          // 1. Sleek dark-slate outer cable harness jacket
          const trunkPath =
            `M ${xdExitX} ${ry0 + 11} ` +
            `L ${xdExitX} ${hSweepY + hRad} ` +
            `C ${xdExitX} ${hSweepY + hRad * 0.35}, ${xdExitX - hRad * 0.35} ${hSweepY}, ${xdExitX - hRad} ${hSweepY} ` +
            `L ${hx + hRad} ${hSweepY} ` +
            `C ${hx + hRad * 0.35} ${hSweepY}, ${hx} ${hSweepY - hRad * 0.35}, ${hx} ${hSweepY - hRad} ` +
            `L ${hx} ${topMostDstY}`;
          parts.push(`<path d="${trunkPath}" fill="none" stroke="#334155" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`);

          // 2. Color-coded inner phase/neutral strands visible along the harness
          riserKeys.forEach((pk, k) => {
            const off = (k - (riserKeys.length - 1) / 2) * 2.15;
            const sx = xdExitX + off;
            const sy = hSweepY - off;
            const vx = hx - off;
            const strandPath =
              `M ${sx} ${ry0 + 11} ` +
              `L ${sx} ${sy + hRad} ` +
              `C ${sx} ${sy + hRad * 0.35}, ${sx - hRad * 0.35} ${sy}, ${sx - hRad} ${sy} ` +
              `L ${vx + hRad} ${sy} ` +
              `C ${vx + hRad * 0.35} ${sy}, ${vx} ${sy - hRad * 0.35}, ${vx} ${sy - hRad} ` +
              `L ${vx} ${topMostDstY}`;
            parts.push(renderPhaseWire(strandPath, pk, 1.45, false));
          });

          // 3. Clean 4-wire peel-outs from left harness into every upper-row RCD's top terminals
          const rPeel = 4.6;
          harnessBranches.forEach(({ branchWires }) => {
            branchWires.forEach((bwIt) => {
              const peelPath =
                `M ${hx + 3} ${bwIt.dstY} ` +
                `L ${bwIt.dstX - rPeel} ${bwIt.dstY} ` +
                `C ${bwIt.dstX - rPeel * 0.35} ${bwIt.dstY}, ${bwIt.dstX} ${bwIt.dstY + rPeel * 0.35}, ${bwIt.dstX} ${bwIt.dstY + rPeel} ` +
                `L ${bwIt.dstX} ${bwIt.rRy + 5}`;
              parts.push(renderPhaseWire(peelPath, bwIt.phKey, 2.0, true));
            });
          });

          // 4. Black nylon zip-ties (אזיקונים שחורים) evenly spaced along horizontal & vertical harness
          for (let zx = hx + 22; zx < xdExitX - 18; zx += 34) {
            parts.push(`<rect x="${zx}" y="${hSweepY - 6.8}" width="3.2" height="13.6" rx="1" fill="#0f172a" stroke="#475569" stroke-width="0.4"/>`);
          }
          for (let zy = topMostDstY + 20; zy < hSweepY - 18; zy += 34) {
            parts.push(`<rect x="${hx - 6.8}" y="${zy}" width="13.6" height="3.2" rx="1" fill="#0f172a" stroke="#475569" stroke-width="0.4"/>`);
          }
          // Extra zip-tie collar just below each row's peel-out point
          harnessBranches.forEach(({ midY }) => {
            parts.push(`<rect x="${hx - 6.8}" y="${midY + 9}" width="13.6" height="3.2" rx="1" fill="#0f172a" stroke="#475569" stroke-width="0.4"/>`);
          });

          // 5. Crisp harness feeder-count badge (e.g. 4×4) near the bottom-left elbow
          const badgeTxt = `${polesPerBundle}×${nBundles}`;
          parts.push(`<rect x="${hx - 14}" y="${hSweepY + 9}" width="28" height="11.5" rx="2.5" fill="#0f172a" stroke="#64748b" stroke-width="0.6"/>`);
          parts.push(`<text x="${hx}" y="${hSweepY + 17.2}" text-anchor="middle" fill="#f8fafc" font-size="7.2" font-weight="800" font-family="monospace">${badgeTxt}</text>`);

          parts.push(`</g>`);
        }
      } else if (fallbackSrc) {
        const ductXByPhase = {};
        riserKeys.forEach((pk, p) => { ductXByPhase[pk] = railX0 - 25 + p * 5.2; });
        const upperBranches = [];
        const minTopYByPhase = {};
        upperSupplyRows.forEach(({ r, targets }) => {
          const rVis = (layout.rows.length - 1) - r;
          const rTopY = HEADER_H + TOP_N_H + rVis * ROW_TOTAL_H;
          const rRy = rTopY + WIRE_TOP_H;
          const isMulti = targets.length >= 2;
          const pitch = isMulti ? 4.2 : 5.8;
          const bundleGap = isMulti ? 4.5 : 0;
          targets.forEach((dst, dIdx) => {
            xdStarHandledUpperKeys.add(dst.itemKey);
            const dstVc = layout.rtl ? (layout.cols - dst.startSlot - dst.width) : dst.startSlot;
            const dstBx = railX0 + dstVc * MOD_W;
            const dstIsNeutralLast = (dst.width === 4) || (dst.width === 2 && (dst.role === 'rcd' || dst.role === 'spd' || dst.role === 'relay'));
            const polesToFeed = [];
            for (let p = 0; p < dst.width; p++) {
              const isN = dstIsNeutralLast && p === dst.width - 1;
              const phKey = polePhaseKey(dst, p, isN, is3PRiser);
              polesToFeed.push({ p, phKey, dstX: dstBx + p * MOD_W + MOD_W / 2 });
            }
            const bundleH = polesToFeed.length * pitch + bundleGap;
            const baseBottomY = rRy - 8 - dIdx * bundleH;
            polesToFeed.forEach((pf, k) => {
              const revIdx = (polesToFeed.length - 1) - k;
              const laneY = Math.max(rTopY + 3 + k * 2.4, baseBottomY - revIdx * pitch);
              if (minTopYByPhase[pf.phKey] === undefined || laneY < minTopYByPhase[pf.phKey]) {
                minTopYByPhase[pf.phKey] = laneY;
              }
              upperBranches.push({ pk: pf.phKey, laneY, dstX: pf.dstX, rRy });
            });
          });
        });

        parts.push(`<g filter="url(#wireShadow)">`);
        const srcVc = layout.rtl ? (layout.cols - fallbackSrc.startSlot - fallbackSrc.width) : fallbackSrc.startSlot;
        const srcBx = railX0 + srcVc * MOD_W;
        const srcIsNLast = (fallbackSrc.width === 4) || (fallbackSrc.width === 2 && (fallbackSrc.role === 'rcd' || fallbackSrc.role === 'main'));
        const poleXMap = {};
        for (let p = 0; p < fallbackSrc.width; p++) {
          const isN = srcIsNLast && p === fallbackSrc.width - 1;
          const phKey = polePhaseKey(fallbackSrc, p, isN, is3PRiser);
          poleXMap[phKey] = srcBx + p * MOD_W + MOD_W / 2;
        }
        riserKeys.forEach((pk, p) => {
          const topStopY = minTopYByPhase[pk];
          if (topStopY === undefined) return;
          const ductX = ductXByPhase[pk];
          const srcX = poleXMap[pk];
          if (fallbackSrc.role === 'rcd' && srcX !== undefined) {
            const botY0 = ry0 + BREAKER_H + 22 + p * 3.4;
            const trunkD = `M ${srcX} ${ry0 + BREAKER_H - 4} L ${srcX} ${botY0 - rStar} C ${srcX} ${botY0 - rStar * 0.35}, ${srcX - rStar * 0.35} ${botY0}, ${srcX - rStar} ${botY0} L ${ductX + rStar} ${botY0} C ${ductX + rStar * 0.35} ${botY0}, ${ductX} ${botY0 - rStar * 0.35}, ${ductX} ${botY0 - rStar} L ${ductX} ${topStopY + rStar}`;
            parts.push(renderPhaseWire(trunkD, pk, 2.35, true));
          } else if (srcX !== undefined) {
            const laneY0 = row0TopY + 3.5 + p * 4.6;
            const trunkD = `M ${srcX} ${ry0 + 5} L ${srcX} ${laneY0 + rBend} C ${srcX} ${laneY0 + rBend * 0.35}, ${srcX - rBend * 0.35} ${laneY0}, ${srcX - rBend} ${laneY0} L ${ductX + rBend} ${laneY0} C ${ductX + rBend * 0.35} ${laneY0}, ${ductX} ${laneY0 - rBend * 0.35}, ${ductX} ${laneY0 - rBend} L ${ductX} ${topStopY + rStar}`;
            parts.push(renderPhaseWire(trunkD, pk, 2.35, true));
          } else {
            const startY0 = ry0 + BREAKER_H + 24;
            const trunkD = `M ${ductX} ${startY0} L ${ductX} ${topStopY + rStar}`;
            parts.push(renderPhaseWire(trunkD, pk, 2.35, true));
          }
        });
        upperBranches.forEach(br => {
          const ductX = ductXByPhase[br.pk] !== undefined ? ductXByPhase[br.pk] : (railX0 - 25);
          const branchD = `M ${ductX} ${br.laneY + rStar} C ${ductX} ${br.laneY + rStar * 0.35}, ${ductX + rStar * 0.35} ${br.laneY}, ${ductX + rStar} ${br.laneY} L ${br.dstX - rStar} ${br.laneY} C ${br.dstX - rStar * 0.35} ${br.laneY}, ${br.dstX} ${br.laneY + rStar * 0.35}, ${br.dstX} ${br.laneY + rStar} L ${br.dstX} ${br.rRy + 5}`;
          parts.push(renderPhaseWire(branchD, br.pk, 2.35, true));
        });
        parts.push(`</g>`);
      }
    }
    // v186/v187: When Main RCD (-F0) exists without -XD1 and feeds direct MCBs (!rcdGroupId) on upper rows (Row 2+),
    // chain cleanly from the rightmost matching phase poles of Row 1's Comb Busbar (never double-wiring -F0 or crossing -Q0 incoming supply!)
    // up the right vertical duct into the matching phase poles of each upper row's direct MCB Comb Busbar!
    const mainF0 = (!mainXd && row0 && row0.items) ? row0.items.find(it => it.itemKey === 'main-rcd' && it.role === 'rcd') : null;
    if (mainF0) {
      const upperDirectMcbRows = [];
      for (let r = 1; r < layout.rows.length; r++) {
        const rr = layout.rows[r];
        const directMcbs = (rr && rr.items) ? rr.items.filter(it => it.role === 'mcb' && !it.rcdGroupId) : [];
        if (directMcbs.length > 0) upperDirectMcbRows.push({ r, mcbs: directMcbs });
      }
      if (upperDirectMcbRows.length > 0) {
        const is3PF0 = m.systemType === '3P' && mainF0.width >= 3;
        const f0Phases = is3PF0 ? ['L1', 'L2', 'L3'] : ['L1'];
        const visRow0 = layout.rows.length - 1;
        const row0TopY = HEADER_H + TOP_N_H + visRow0 * ROW_TOTAL_H;
        const ry0 = row0TopY + WIRE_TOP_H;
        const rBend = 5.5;
        const maxUp = upperDirectMcbRows[upperDirectMcbRows.length - 1];

        // Helper: find rightmost pole X for each phase across a list of MCBs
        const rightmostPhaseX = (mcbList, fallbackItem) => {
          const map = {};
          mcbList.forEach(cm => {
            const vc = layout.rtl ? (layout.cols - cm.startSlot - cm.width) : cm.startSlot;
            const bxC = railX0 + vc * MOD_W;
            const isNLast = (cm.width === 4) || (cm.width === 2);
            for (let cp = 0; cp < cm.width; cp++) {
              const pk = polePhaseKey(cm, cp, isNLast && cp === cm.width - 1, is3PF0);
              if (pk !== 'N') map[pk] = bxC + cp * MOD_W + MOD_W / 2;
            }
          });
          if (fallbackItem) {
            const fVc = layout.rtl ? (layout.cols - fallbackItem.startSlot - fallbackItem.width) : fallbackItem.startSlot;
            const fBx = railX0 + fVc * MOD_W;
            f0Phases.forEach((pk, p) => {
              if (map[pk] === undefined) map[pk] = fBx + p * MOD_W + MOD_W / 2;
            });
          }
          return map;
        };

        const row0DirectMcbs = (row0.items || []).filter(it => it.role === 'mcb' && !it.rcdGroupId);
        const srcPhaseX = rightmostPhaseX(row0DirectMcbs, mainF0);
        const maxDstPhaseX = rightmostPhaseX(maxUp.mcbs, null);

        parts.push(`<g filter="url(#wireShadow)">`);
        f0Phases.forEach((pk, p) => {
          const srcX = srcPhaseX[pk];
          const maxDstX = maxDstPhaseX[pk];
          if (srcX === undefined || maxDstX === undefined) return;
          // Strictly BELOW -F0 blue N wire (+14.5) and strictly ABOVE Row 0 label strip (+37)
          const botLane0 = ry0 + BREAKER_H + 20.5 + p * 4.5;
          // Right vertical duct, neatly to the RIGHT of -XN0 blue N wire (+14)
          const ductRightX = Math.min(svgW - 14, railX0 + railW + 21 + p * 4.8);
          const maxVis = (layout.rows.length - 1) - maxUp.r;
          const maxRy = HEADER_H + TOP_N_H + maxVis * ROW_TOTAL_H + WIRE_TOP_H;
          const maxBotY = maxRy + BREAKER_H + 14.5 + p * 4.8;

          // Continuous path: Row 1 Comb Busbar right end -> right vertical duct -> Row N Comb Busbar right end (ZERO crossing over -Q0!)
          const f0RiserD = `M ${srcX} ${ry0 + BREAKER_H - 4} L ${srcX} ${botLane0 - rBend} C ${srcX} ${botLane0 - rBend * 0.35}, ${srcX + rBend * 0.35} ${botLane0}, ${srcX + rBend} ${botLane0} L ${ductRightX - rBend} ${botLane0} C ${ductRightX - rBend * 0.35} ${botLane0}, ${ductRightX} ${botLane0 - rBend * 0.35}, ${ductRightX} ${botLane0 - rBend} L ${ductRightX} ${maxBotY + rBend} C ${ductRightX} ${maxBotY + rBend * 0.35}, ${ductRightX - rBend * 0.35} ${maxBotY}, ${ductRightX - rBend} ${maxBotY} L ${maxDstX + rBend} ${maxBotY} C ${maxDstX + rBend * 0.35} ${maxBotY}, ${maxDstX} ${maxBotY - rBend * 0.35}, ${maxDstX} ${maxBotY - rBend} L ${maxDstX} ${maxRy + BREAKER_H - 4}`;
          parts.push(renderPhaseWire(f0RiserD, pk, 2.35, true));

          // Tap any intermediate upper rows if 3+ rows of direct MCBs exist
          upperDirectMcbRows.forEach(entry => {
            if (entry.r === maxUp.r) return;
            const eDstMap = rightmostPhaseX(entry.mcbs, null);
            const eDstX = eDstMap[pk];
            if (eDstX === undefined) return;
            const eVis = (layout.rows.length - 1) - entry.r;
            const eRy = HEADER_H + TOP_N_H + eVis * ROW_TOTAL_H + WIRE_TOP_H;
            const eBotY = eRy + BREAKER_H + 14.5 + p * 4.8;
            const tapD = `M ${ductRightX} ${eBotY + rBend} C ${ductRightX} ${eBotY + rBend * 0.35}, ${ductRightX - rBend * 0.35} ${eBotY}, ${ductRightX - rBend} ${eBotY} L ${eDstX + rBend} ${eBotY} C ${eDstX + rBend * 0.35} ${eBotY}, ${eDstX} ${eBotY - rBend * 0.35}, ${eDstX} ${eBotY - rBend} L ${eDstX} ${eRy + BREAKER_H - 4}`;
            parts.push(renderPhaseWire(tapD, pk, 2.35, true));
          });
        });
        parts.push(`</g>`);
      }
    }
  }

  // 2. Render DIN Rows bottom-to-top (Israeli standard: Main Breaker -Q0 starts at bottom-left and rows stack upwards)
  layout.rows.forEach((row, rIdx) => {
    const visRow = (layout.rows.length - 1) - rIdx;
    const rowTopY = HEADER_H + TOP_N_H + visRow * ROW_TOTAL_H;
    const ry = rowTopY + WIRE_TOP_H;

    // Authentic 3D sculpted Hager black snap-on side clips flanking each DIN row
    [leftRailX - 1, rightRailX - 1].forEach((cxClip) => {
      parts.push(`<g filter="url(#railShadow)">`);
      parts.push(`<rect x="${cxClip}" y="${ry + 61}" width="14" height="34" rx="2.5" fill="url(#hagerClip)" stroke="#3f3f46" stroke-width="0.7"/>`);
      parts.push(`<line x1="${cxClip + 2}" y1="${ry + 63}" x2="${cxClip + 12}" y2="${ry + 63}" stroke="#71717a" stroke-opacity="0.7" stroke-width="1"/>`);
      parts.push(`<rect x="${cxClip + 3}" y="${ry + 73}" width="8" height="10" rx="1" fill="#27272a" stroke="#52525b" stroke-width="0.5"/>`);
      parts.push(`</g>`);
    });

    const is3PBoard = m.systemType === '3P';
    // v184/v185: On Row 0 when an upper-row riser occupies the top band (rowTopY+3..18), keep local -Q0/-F0 bus cleanly in the LOWER band (ry-26..ry-9) — ZERO crossings!
    const useLowerLocalTopBand = rIdx === 0 && hasUpperRiser && WIRE_TOP_H >= 52;
    const topRailY = useLowerLocalTopBand
      ? (is3PBoard
        ? { L1: ry - 26, L2: ry - 20.5, L3: ry - 15, N: ry - 9.5 }
        : { L1: ry - 20, N: ry - 12 })
      : (is3PBoard
        ? { L1: rowTopY + 5, L2: rowTopY + 11.5, L3: rowTopY + 18, N: rowTopY + 24.5 }
        : { L1: rowTopY + 10, N: rowTopY + 18 });
    const botRailY = is3PBoard
      ? { L1: ry + BREAKER_H + 8, L2: ry + BREAKER_H + 13.5, L3: ry + BREAKER_H + 19, N: ry + BREAKER_H + 24.5 }
      : { L1: ry + BREAKER_H + 10, N: ry + BREAKER_H + 18 };
    const railKeys = is3PBoard ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'N'];

    // v167: Authentic Israeli Panel Wiring Topology:
    // 1. Supply enters BOTTOM of -Q0 -> exits TOP of -Q0 -> enters TOP of -XD1 (or top supply rail if no -XD1)
    // 2. -XD1 receives Neutral (N) from bottom-left -> exits TOP (L1,L2,L3,N) into TOP of -F1 (RCDs)
    // 3. -F1 exits BOTTOM -> feeds BOTTOM of child MCBs (via Comb Busbar or bottom jumpers)
    // 4. MCBs/RCBOs exit individually straight UP from TOP terminals to loads ("לצרכן") — NO horizontal top rail shorting MCB tops!
    const hasUpperActiveRows = layout.rows.some((rr, idx) => idx > rIdx && rr.items && rr.items.length > 0);
    const combCfgRow = typeof getEffectiveCombBusbar === 'function' ? getEffectiveCombBusbar(m) : { enabled: false };
    const dbSeriesPairs = [];
    const handledTopKeys = new Set(xdStarHandledUpperKeys);
    const handledBotKeys = new Set();
    const handledRcdPhaseBotKeys = new Set();
    const rcdCombRuns = [];
    const rcdCombCoveredMcbKeys = new Set();
    const rcdCombCoveredRcdKeys = new Set();
    if (drawAutoWires && row.items.length > 0) {
      for (let i = 0; i < row.items.length; i++) {
        const it = row.items[i];
        if (it.role === 'main') {
          handledBotKeys.add(it.itemKey);
        }
        if (it.role === 'control') {
          handledTopKeys.add(it.itemKey);
          handledBotKeys.add(it.itemKey);
        }
        if (it.role === 'distblock' && i > 0) {
          let sIdx = i - 1;
          while (sIdx > 0 && row.items[sIdx].belongsToMainRcd) sIdx--;
          const prev = row.items[sIdx];
          if (prev.role === 'main' || prev.role === 'rcd' || prev.role === 'transfer') {
            dbSeriesPairs.push({ src: prev, db: it, srcIdx: sIdx, dbIdx: i });
            handledTopKeys.add(it.itemKey);
            handledBotKeys.add(it.itemKey);
            if (prev.role === 'main') handledTopKeys.add(prev.itemKey);
            if (prev.role === 'rcd' && sIdx === i - 1) handledBotKeys.add(prev.itemKey);
          }
        }
      }
    }
    // v183/v185/v186: Direct RCD-to-MCB Comb Busbar runs — covers group RCDs (-F1..), series RCDs (-FR..), AND Main RCD (-F0) when feeding ungrouped direct MCBs!
    if (drawAutoWires && combCfgRow.enabled && row.items.length > 0) {
      for (let i = 0; i < row.items.length; i++) {
        const rcdIt = row.items[i];
        const isGroupRcd = rcdIt.role === 'rcd' && rcdIt.kind === 'rcd' && rcdIt.id;
        const isSeriesRcd = rcdIt.role === 'rcd' && rcdIt.kind === 'circuit' && rcdIt.id && String(rcdIt.itemKey || '').startsWith('sr:');
        const isMainRcd = rcdIt.role === 'rcd' && rcdIt.itemKey === 'main-rcd';
        if ((!isGroupRcd && !isSeriesRcd && !isMainRcd) || handledBotKeys.has(rcdIt.itemKey)) continue;
        const childMcbs = [];
        for (let j = i + 1; j < row.items.length; j++) {
          const cand = row.items[j];
          const isChild = isGroupRcd
            ? (cand.role === 'mcb' && cand.rcdGroupId === rcdIt.id)
            : (isSeriesRcd
              ? (cand.role === 'mcb' && cand.id === rcdIt.id)
              : (cand.role === 'mcb' && !cand.rcdGroupId));
          if (isChild) childMcbs.push(cand);
          else break;
        }
        if (childMcbs.length === 0) continue;
        const rcdVc = layout.rtl ? (layout.cols - rcdIt.startSlot - rcdIt.width) : rcdIt.startSlot;
        const rcdIsNeutralLast = (rcdIt.width === 4) || (rcdIt.width === 2);
        const skipCol = rcdIsNeutralLast ? (rcdVc + rcdIt.width - 1) : -1;
        let startCol = rcdVc;
        let endCol = rcdVc + rcdIt.width;
        childMcbs.forEach(cm => {
          const cmVc = layout.rtl ? (layout.cols - cm.startSlot - cm.width) : cm.startSlot;
          startCol = Math.min(startCol, cmVc);
          endCol = Math.max(endCol, cmVc + cm.width);
          rcdCombCoveredMcbKeys.add(cm.itemKey);
        });
        rcdCombCoveredRcdKeys.add(rcdIt.itemKey);
        rcdCombRuns.push({ startCol, endCol, skipCol, rcdGroupId: rcdIt.id || 'main-rcd', rcdCode: rcdIt.code });
      }
    }

    // Horizontal rear 4-conductor harnesses (Israeli standard: חום, חום-כתום, חום-שחור, כחול)
    if (drawAutoWires && row.items.length > 0) {
      const rTop = 8.5;
      const rBot = 7.5;
      // Top supply bus ONLY spans supply-side devices (main without -XD, rcd, spd, meter, relay, transfer) — NEVER MCB/RCBO/control tops!
      const topBusItems = row.items.filter(it => !handledTopKeys.has(it.itemKey) && it.role !== 'mcb' && it.role !== 'rcbo' && it.role !== 'control');
      // Bottom distribution bus ONLY spans RCDs + MCBs/RCBOs (not -Q0, -XD1, or control modules)
      const botBusItems = row.items.filter(it => !handledBotKeys.has(it.itemKey) && (it.role === 'rcd' || it.role === 'mcb' || it.role === 'rcbo'));

      parts.push(`<g filter="url(#wireShadow)">`);

      // Main breaker (-Q0) incoming supply enters from bottom-left duct into BOTTOM terminals of -Q0
      const mainItem = row.items.find(it => it.role === 'main');
      if (mainItem) {
        const mVc = layout.rtl ? (layout.cols - mainItem.startSlot - mainItem.width) : mainItem.startSlot;
        const mBx = railX0 + mVc * MOD_W;
        const mIsNeutralLast = (mainItem.width === 4) || (mainItem.width === 2);
        for (let p = 0; p < mainItem.width; p++) {
          const mpcx = mBx + p * MOD_W + MOD_W / 2;
          const isN = mIsNeutralLast && p === mainItem.width - 1;
          const phKey = polePhaseKey(mainItem, p, isN, is3PBoard);
          const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;
          const inBotPath = `M ${railX0 - 8} ${bY} L ${mpcx - rBot} ${bY} C ${mpcx - rBot * 0.28} ${bY}, ${mpcx} ${bY - rBot * 0.32}, ${mpcx} ${bY - rBot} L ${mpcx} ${ry + BREAKER_H - 4}`;
          parts.push(renderPhaseWire(inBotPath, phKey, 4.2, true));
        }
      }

      // Segment top supply bus around any distblock (-XD) so power NEVER bypasses -Q0/-F0 and -XD!
      // Example: [-Q0, -F0] is one upstream segment; [-F1, -F2] after -XD1 is fed directly by -XD1's top output!
      const topSegments = [];
      let curSeg = [];
      row.items.forEach(it => {
        if (it.role === 'distblock') {
          if (curSeg.length > 0) { topSegments.push(curSeg); curSeg = []; }
        } else if (!handledTopKeys.has(it.itemKey) && it.role !== 'mcb' && it.role !== 'rcbo' && it.role !== 'control') {
          curSeg.push(it);
        }
      });
      if (curSeg.length > 0) topSegments.push(curSeg);

      // v170/v188: Helper — Star-wired thin dedicated feeders (L1,L2,L3,N) directly from -XD to EACH downstream RCD/supply device on this row!
      // Upper rows are already fed by the continuous left-duct vertical riser — NEVER draw dangling open stubs!
      const drawXdTopToDownstreamRcds = (db, dbIdx, outColX, dbPoles, wireCols, dbBx, dbBw) => {
        const downstreamTopItems = row.items.slice(dbIdx + 1).filter(it => it.role !== 'mcb' && it.role !== 'rcbo' && it.role !== 'control');
        if (downstreamTopItems.length === 0) return;

        const nRcds = downstreamTopItems.length;
        const isMultiStar = nRcds >= 2;
        const wireW = isMultiStar ? 2.1 : 3.4;
        const rStar = isMultiStar ? 4.5 : rTop;
        const pitch = isMultiStar ? 3.8 : 5.8;
        const bundleGap = isMultiStar ? 4.0 : 0;
        const availZoneX0 = dbBx + dbBw * 0.46;
        const availZoneW = Math.max(24, dbBw * 0.48);

        downstreamTopItems.forEach((dst, dIdx) => {
          // Mark downstream RCD top as fully handled by its dedicated star feeder (no generic shared rail tap!)
          handledTopKeys.add(dst.itemKey);
          const dstVc = layout.rtl ? (layout.cols - dst.startSlot - dst.width) : dst.startSlot;
          const dstBx = railX0 + dstVc * MOD_W;
          const dstIsNeutralLast = (dst.width === 4) || (dst.width === 2 && (dst.role === 'rcd' || dst.role === 'spd' || dst.role === 'relay'));
          const polesToFeed = [];
          for (let p = 0; p < dst.width; p++) {
            const isN = dstIsNeutralLast && p === dst.width - 1;
            const phKey = polePhaseKey(dst, p, isN, is3PBoard);
            polesToFeed.push({ p, phKey, dstX: dstBx + p * MOD_W + MOD_W / 2 });
          }

          // Stack bundles bottom-up: closest RCD (-F1) uses lowest lane, farther RCDs (-F2, -F3) step smoothly upward (ZERO crossings!)
          const bundleH = polesToFeed.length * pitch + bundleGap;
          const baseBottomY = ry - 8 - dIdx * bundleH;

          // Spread exit X columns neatly across -XD's right half (inner RCD exits slightly left, outer RCDs slightly right)
          const slotW = availZoneW / nRcds;
          const groupX0 = availZoneX0 + dIdx * slotW;

          polesToFeed.forEach((pf, k) => {
            // Order inside each bundle: N lowest (closest to breaker), L3, L2, L1 highest (no crossings entering L1..N left-to-right!)
            const revIdx = (polesToFeed.length - 1) - k;
            const laneY = Math.max(rowTopY + 2 + k * 2.4, baseBottomY - revIdx * pitch);
            const srcX = Math.min(dbBx + dbBw - 8, groupX0 + ((k + 0.5) * (Math.max(12, slotW - 2) / polesToFeed.length)));
            const dstX = pf.dstX;
            const starPath = `M ${srcX} ${ry + 11} L ${srcX} ${laneY + rStar} C ${srcX} ${laneY + rStar * 0.35}, ${srcX + rStar * 0.28} ${laneY}, ${srcX + rStar} ${laneY} L ${dstX - rStar} ${laneY} C ${dstX - rStar * 0.28} ${laneY}, ${dstX} ${laneY + rStar * 0.35}, ${dstX} ${laneY + rStar} L ${dstX} ${ry + 5}`;
            parts.push(renderPhaseWire(starPath, pf.phKey, wireW, true));
          });
        });
      };

      topSegments.forEach(seg => {
        // Skip segments immediately after a distblock (already drawn continuously from -XD top by drawXdTopToDownstreamRcds!)
        const firstIdx = row.items.indexOf(seg[0]);
        const precededByXd = firstIdx > 0 && row.items.slice(0, firstIdx).some(x => x.role === 'distblock');
        if (precededByXd) return;
        if (seg.length >= 2 || (rIdx > 0 && seg.length === 1)) {
          const txs = seg.map(it => {
            const vc = layout.rtl ? (layout.cols - it.startSlot - it.width) : it.startSlot;
            return [railX0 + vc * MOD_W, railX0 + (vc + it.width) * MOD_W];
          });
          const firstSegIt = seg[0];
          const fsVc = layout.rtl ? (layout.cols - firstSegIt.startSlot - firstSegIt.width) : firstSegIt.startSlot;
          const fsBx = railX0 + fsVc * MOD_W;
          const lastSegIt = seg[seg.length - 1];
          const lsVc = layout.rtl ? (layout.cols - lastSegIt.startSlot - lastSegIt.width) : lastSegIt.startSlot;
          const lsBx = railX0 + lsVc * MOD_W;
          const mainHasN = firstSegIt.role === 'main' && (firstSegIt.width === 4 || firstSegIt.width === 2);
          railKeys.forEach((pk) => {
            const pIdx = pk === 'L1' ? 0 : (pk === 'L2' ? 1 : (pk === 'L3' ? 2 : (lastSegIt.width - 1)));
            let startX;
            if (rIdx > 0) {
              startX = railX0 - 8;
            } else if (firstSegIt.role === 'main') {
              if (pk === 'N' && !mainHasN) {
                startX = railX0 - 8;
              } else {
                const srcIdx = pk === 'L1' ? 0 : (pk === 'L2' ? 1 : (pk === 'L3' ? 2 : (firstSegIt.width - 1)));
                startX = fsBx + Math.min(srcIdx, firstSegIt.width - 1) * MOD_W + MOD_W / 2 + rTop;
              }
            } else {
              startX = Math.max(railX0 - 2, Math.min(...txs.map(a => a[0])) + 4);
            }
            const endX = lsBx + Math.min(pIdx, lastSegIt.width - 1) * MOD_W + MOD_W / 2 - rTop;
            if (endX > startX) {
              if (rIdx === 0 && firstSegIt.role === 'main' && pk === 'N' && !mainHasN) {
                // v193: Incoming main Neutral rises continuously from bottom-left supply entry up beside -Q0 into -F0 TOP (no floating mid-air start!)
                const nTurnX = railX0 - 5.5;
                const nBotInY = botRailY.N !== undefined ? botRailY.N : (ry + BREAKER_H + 24.5);
                const rN = 5.5;
                const fullNPath = `M ${railX0 - 12} ${nBotInY} L ${nTurnX - rN} ${nBotInY} C ${nTurnX - rN * 0.35} ${nBotInY}, ${nTurnX} ${nBotInY - rN * 0.35}, ${nTurnX} ${nBotInY - rN} L ${nTurnX} ${topRailY[pk] + rN} C ${nTurnX} ${topRailY[pk] + rN * 0.35}, ${nTurnX + rN * 0.35} ${topRailY[pk]}, ${nTurnX + rN} ${topRailY[pk]} L ${endX} ${topRailY[pk]}`;
                parts.push(renderPhaseWire(fullNPath, pk, 2.35, true));
              } else {
                parts.push(renderPhaseWire(`M ${startX} ${topRailY[pk]} L ${endX} ${topRailY[pk]}`, pk, 3.6, false));
              }
            }
          });
        }
      });

      // v169/v174/v183/v185/v186: Per-RCD isolated bottom output buses — covers group RCDs (-F1..), series RCDs (-FR..), AND Main RCD (-F0) feeding direct MCBs!
      for (let i = 0; i < row.items.length; i++) {
        const rcdIt = row.items[i];
        const isGroupRcd = rcdIt.role === 'rcd' && rcdIt.kind === 'rcd' && rcdIt.id;
        const isSeriesRcd = rcdIt.role === 'rcd' && rcdIt.kind === 'circuit' && rcdIt.id && String(rcdIt.itemKey || '').startsWith('sr:');
        const isMainRcd = rcdIt.role === 'rcd' && rcdIt.itemKey === 'main-rcd';
        if ((!isGroupRcd && !isSeriesRcd && !isMainRcd) || handledBotKeys.has(rcdIt.itemKey)) continue;
        // v183/v185/v186: When direct RCD-to-MCB Comb Busbar is active for this RCD, L1/L2/L3 are bridged directly by the Comb Busbar — zero bottom phase jumper wires!
        if (rcdCombCoveredRcdKeys.has(rcdIt.itemKey)) {
          handledRcdPhaseBotKeys.add(rcdIt.itemKey);
          continue;
        }
        // Collect immediately following child MCBs that ACTUALLY belong to this RCD (never feed another RCD's MCBs!)
        const childMcbs = [];
        for (let j = i + 1; j < row.items.length; j++) {
          const cand = row.items[j];
          const isChild = isGroupRcd
            ? (cand.role === 'mcb' && cand.rcdGroupId === rcdIt.id)
            : (isSeriesRcd
              ? (cand.role === 'mcb' && cand.id === rcdIt.id)
              : (cand.role === 'mcb' && !cand.rcdGroupId));
          if (isChild) childMcbs.push(cand);
          else break;
        }
        const rcdVc = layout.rtl ? (layout.cols - rcdIt.startSlot - rcdIt.width) : rcdIt.startSlot;
        const rcdBx = railX0 + rcdVc * MOD_W;
        const rcdIsNeutralLast = (rcdIt.width === 4) || (rcdIt.width === 2);
        const phasePoleCount = rcdIsNeutralLast ? (rcdIt.width - 1) : rcdIt.width;

        if (childMcbs.length > 0) {
          handledRcdPhaseBotKeys.add(rcdIt.itemKey);
          // Map each phase to its rightmost matching child MCB pole X
          const maxPoleXByPhase = {};
          childMcbs.forEach(cm => {
            const cmVc = layout.rtl ? (layout.cols - cm.startSlot - cm.width) : cm.startSlot;
            const cmBx = railX0 + cmVc * MOD_W;
            const cmIsNLast = (cm.width === 4) || (cm.width === 2);
            for (let cp = 0; cp < cm.width; cp++) {
              const cpKey = polePhaseKey(cm, cp, cmIsNLast && cp === cm.width - 1, is3PBoard);
              const px = cmBx + cp * MOD_W + MOD_W / 2;
              maxPoleXByPhase[cpKey] = Math.max(maxPoleXByPhase[cpKey] || 0, px);
            }
          });

          for (let p = 0; p < phasePoleCount; p++) {
            const spcx = rcdBx + p * MOD_W + MOD_W / 2;
            const phKey = polePhaseKey(rcdIt, p, false, is3PBoard);
            const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;
            // Wire jumpers (when combBusbar === 'none'): run strictly from this RCD's pole to the EXACT rightmost child MCB pole using this phase
            const maxPoleX = maxPoleXByPhase[phKey] || 0;
            if (maxPoleX > spcx + rBot) {
              const endX = maxPoleX - rBot;
              const runPath = `M ${spcx} ${ry + BREAKER_H - 4} L ${spcx} ${bY - rBot} C ${spcx} ${bY - rBot * 0.32}, ${spcx + rBot * 0.28} ${bY}, ${spcx + rBot} ${bY} L ${endX} ${bY}`;
              parts.push(renderPhaseWire(runPath, phKey, 3.8, true));
            }
          }
        }
      }

      // Draw true series wiring for each (src breaker/RCD -> distblock) pair
      dbSeriesPairs.forEach(({ src, db, dbIdx }) => {
        const srcVc = layout.rtl ? (layout.cols - src.startSlot - src.width) : src.startSlot;
        const srcBx = railX0 + srcVc * MOD_W;
        const dbVc = layout.rtl ? (layout.cols - db.startSlot - db.width) : db.startSlot;
        const dbBx = railX0 + dbVc * MOD_W;
        const dbBw = db.width * MOD_W;
        const dbPoles = (db.dbSpec && db.dbSpec.poles === 2) ? ['L1', 'N'] : ['L1', 'L2', 'L3', 'N'];
        const wireCols = Math.min(db.width, dbPoles.length);
        const srcIsNeutralLast = (src.width === 4) || (src.width === 2 && (src.role === 'rcd' || src.role === 'main'));

        if (src.role === 'main') {
          // -Q0 TOP output -> enters TOP-LEFT of -XD1 (L1, L2, L3); Neutral (N) enters BOTTOM of -XD1 from supply
          const inColX = {};
          const outColX = {};
          const halfW = dbBw * 0.48;
          for (let p = 0; p < wireCols; p++) {
            inColX[dbPoles[p]] = dbBx + 14 + ((p + 0.5) * ((halfW - 14) / Math.max(1, wireCols - 1)));
            outColX[dbPoles[p]] = dbBx + halfW + ((p + 0.5) * ((dbBw - halfW - 10) / wireCols));
          }
          const fedDbPhases = new Set();
          for (let p = 0; p < src.width; p++) {
            const spcx = srcBx + p * MOD_W + MOD_W / 2;
            const isN = srcIsNeutralLast && p === src.width - 1;
            const phKey = polePhaseKey(src, p, isN, is3PBoard);
            const tY = topRailY[phKey] !== undefined ? topRailY[phKey] : topRailY.L1;
            const targetX = inColX[phKey];
            if (targetX !== undefined) {
              fedDbPhases.add(phKey);
              const dir = targetX >= spcx ? 1 : -1;
              const q0ToXdPath = `M ${spcx} ${ry + 5} L ${spcx} ${tY + rTop} C ${spcx} ${tY + rTop * 0.35}, ${spcx + dir * rTop * 0.28} ${tY}, ${spcx + dir * rTop} ${tY} L ${targetX - dir * rTop} ${tY} C ${targetX - dir * rTop * 0.28} ${tY}, ${targetX} ${tY + rTop * 0.35}, ${targetX} ${tY + rTop} L ${targetX} ${ry + 11}`;
              parts.push(renderPhaseWire(q0ToXdPath, phKey, 4.0, true));
            }
          }
          // Incoming Neutral (N) blue wire enters BOTTOM of -XD1 from left supply duct
          if (dbPoles.includes('N') && !fedDbPhases.has('N')) {
            const nX = dbBx + dbBw - 18;
            const bY = botRailY.N !== undefined ? botRailY.N : botRailY.L1;
            const nInPath = `M ${railX0 - 8} ${bY} L ${nX - rBot} ${bY} C ${nX - rBot * 0.28} ${bY}, ${nX} ${bY - rBot * 0.32}, ${nX} ${bY - rBot} L ${nX} ${ry + BREAKER_H - 11}`;
            parts.push(renderPhaseWire(nInPath, 'N', 4.0, true));
          }
          // Outgoing from TOP-RIGHT of -XD1 -> feeds ALL downstream RCDs (-F1, -F2, ...)
          drawXdTopToDownstreamRcds(db, dbIdx, outColX, dbPoles, wireCols, dbBx, dbBw);

          // v205: Feed adjacent direct MCBs (belongsToMain) sitting immediately right of -XD1 cleanly from -XD1 BOTTOM!
          const adjMainMcbs = [];
          for (let j = dbIdx + 1; j < row.items.length; j++) {
            if (row.items[j].belongsToMain) adjMainMcbs.push(row.items[j]);
            else break;
          }
          if (adjMainMcbs.length > 0) {
            const firstPoleByPhase = {};
            const allPolesByPhase = {};
            adjMainMcbs.forEach(mc => {
              handledBotKeys.add(mc.itemKey);
              const mcVc = layout.rtl ? (layout.cols - mc.startSlot - mc.width) : mc.startSlot;
              const mcBx = railX0 + mcVc * MOD_W;
              for (let p = 0; p < mc.width; p++) {
                const isN = (mc.width === 2 || mc.width === 4) && p === mc.width - 1;
                if (isN) continue;
                const phKey = polePhaseKey(mc, p, false, is3PBoard);
                const px = mcBx + p * MOD_W + MOD_W / 2;
                if (firstPoleByPhase[phKey] === undefined) firstPoleByPhase[phKey] = px;
                if (!allPolesByPhase[phKey]) allPolesByPhase[phKey] = [];
                allPolesByPhase[phKey].push(px);
              }
            });
            const rFeed = 5.5;
            ['L1', 'L2', 'L3'].forEach((phKey, pi) => {
              const poles = allPolesByPhase[phKey];
              if (!poles || poles.length === 0) return;
              const srcX = dbBx + 24 + pi * Math.min(28, (dbBw - 68) / 2);
              const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;
              // If Comb Busbar covers adjMainMcbs (2+ MCBs), feed the first pole of each phase; otherwise feed every pole
              const targets = (combCfgRow.enabled && adjMainMcbs.length >= 2) ? [poles[0]] : poles;
              targets.forEach(dstX => {
                const feedPath = `M ${srcX} ${ry + BREAKER_H - 11} L ${srcX} ${bY - rFeed} C ${srcX} ${bY - rFeed * 0.35}, ${srcX + rFeed * 0.35} ${bY}, ${srcX + rFeed} ${bY} L ${dstX - rFeed} ${bY} C ${dstX - rFeed * 0.35} ${bY}, ${dstX} ${bY - rFeed * 0.35}, ${dstX} ${bY - rFeed} L ${dstX} ${ry + BREAKER_H - 4}`;
                parts.push(renderPhaseWire(feedPath, phKey, 2.5, true));
              });
            });
          }
        } else {
          // RCD (-F0 main RCD or -F1) BOTTOM output -> enters BOTTOM of -XD -> exits TOP of -XD to ALL downstream RCDs!
          const dbColX = {};
          for (let p = 0; p < wireCols; p++) {
            dbColX[dbPoles[p]] = dbBx + ((p + 0.5) * (dbBw / wireCols));
          }
          for (let p = 0; p < src.width; p++) {
            const spcx = srcBx + p * MOD_W + MOD_W / 2;
            const isN = srcIsNeutralLast && p === src.width - 1;
            const phKey = polePhaseKey(src, p, isN, is3PBoard);
            const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;
            const targetX = dbColX[phKey];
            if (targetX !== undefined) {
              const dir = targetX >= spcx ? 1 : -1;
              const seriesPath = `M ${spcx} ${ry + BREAKER_H - 4} L ${spcx} ${bY - rBot} C ${spcx} ${bY - rBot * 0.32}, ${spcx + dir * rBot * 0.28} ${bY}, ${spcx + dir * rBot} ${bY} L ${targetX - dir * rBot} ${bY} C ${targetX - dir * rBot * 0.28} ${bY}, ${targetX} ${bY - rBot * 0.32}, ${targetX} ${bY - rBot} L ${targetX} ${ry + BREAKER_H - 10}`;
              parts.push(renderPhaseWire(seriesPath, phKey, 4.0, true));
            }
          }
          // Feed downstream RCDs (-F1, -F2...) from TOP of -XD (if any), AND feed downstream MCBs directly into their BOTTOM terminals!
          drawXdTopToDownstreamRcds(db, dbIdx, dbColX, dbPoles, wireCols, dbBx, dbBw);
          const dbChildMcbs = [];
          for (let j = dbIdx + 1; j < row.items.length; j++) {
            if (row.items[j].role === 'mcb' || row.items[j].role === 'rcbo') dbChildMcbs.push(row.items[j]);
            else break;
          }
          if (dbChildMcbs.length > 0) {
            const firstM = dbChildMcbs[0];
            const fmVc = layout.rtl ? (layout.cols - firstM.startSlot - firstM.width) : firstM.startSlot;
            const totalM = dbChildMcbs.reduce((s, c) => s + c.width, 0);
            const firstXByPh = {};
            const maxXByPh = {};
            dbChildMcbs.forEach(cm => {
              const cmVc = layout.rtl ? (layout.cols - cm.startSlot - cm.width) : cm.startSlot;
              const cmBx = railX0 + cmVc * MOD_W;
              const cmIsN = (cm.width === 4) || (cm.width === 2);
              for (let cp = 0; cp < cm.width; cp++) {
                const cpKey = polePhaseKey(cm, cp, cmIsN && cp === cm.width - 1, is3PBoard);
                const px = cmBx + cp * MOD_W + MOD_W / 2;
                if (firstXByPh[cpKey] === undefined) firstXByPh[cpKey] = px;
                maxXByPh[cpKey] = Math.max(maxXByPh[cpKey] || 0, px);
              }
            });
            for (let p = 0; p < wireCols; p++) {
              const phKey = dbPoles[p];
              if (phKey === 'N' && !firstXByPh.N) continue;
              const spcx = dbColX[phKey];
              const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;
              if (combCfgRow.enabled && totalM >= 2 && phKey !== 'N') {
                const tpcx = firstXByPh[phKey] !== undefined ? firstXByPh[phKey] : (p < totalM ? (railX0 + (fmVc + p) * MOD_W + MOD_W / 2) : 0);
                if (tpcx > spcx + rBot) {
                  const pth = `M ${spcx} ${ry + BREAKER_H - 10} L ${spcx} ${bY - rBot} C ${spcx} ${bY - rBot * 0.32}, ${spcx + rBot * 0.28} ${bY}, ${spcx + rBot} ${bY} L ${tpcx - rBot} ${bY} C ${tpcx - rBot * 0.28} ${bY}, ${tpcx} ${bY - rBot * 0.32}, ${tpcx} ${bY - rBot} L ${tpcx} ${ry + BREAKER_H - 4}`;
                  parts.push(renderPhaseWire(pth, phKey, 3.8, true));
                }
              } else {
                const maxPx = maxXByPh[phKey] || 0;
                if (maxPx > spcx + rBot) {
                  const pth = `M ${spcx} ${ry + BREAKER_H - 10} L ${spcx} ${bY - rBot} C ${spcx} ${bY - rBot * 0.32}, ${spcx + rBot * 0.28} ${bY}, ${spcx + rBot} ${bY} L ${maxPx - rBot} ${bY}`;
                  parts.push(renderPhaseWire(pth, phKey, 3.8, true));
                }
              }
            }
          }
        }
      });

      parts.push(`</g>`);
    }

    // Pre-compute exact MCB keys covered by a Comb Busbar (either direct RCD-to-MCB busbar or 2+ module direct MCB run)
    const combCoveredKeys = new Set(rcdCombCoveredMcbKeys);
    if (drawAutoWires && combCfgRow.enabled && row.items.length > 0) {
      let runItems = [];
      let runMods = 0;
      let runGrp = null;
      const flushRun = () => {
        if (runMods >= 2) runItems.forEach(k => combCoveredKeys.add(k));
        runItems = []; runMods = 0; runGrp = null;
      };
      row.items.forEach(it => {
        if (it.role === 'mcb' && !rcdCombCoveredMcbKeys.has(it.itemKey)) {
          const gKey = it.rcdGroupId || '__direct__';
          if (runGrp !== null && runGrp !== gKey) flushRun();
          runGrp = gKey;
          runItems.push(it.itemKey);
          runMods += it.width;
        } else {
          flushRun();
        }
      });
      flushRun();
    }

    // Photorealistic Brushed Galvanized 35mm Slotted Omega DIN Rail Bar with 3D cast shadow
    parts.push(`<g filter="url(#railShadow)">`);
    parts.push(`<rect x="${railX0 - 8}" y="${ry + 58}" width="${railW + 16}" height="42" rx="2" fill="url(#dinMetal)" stroke="#64748b" stroke-width="0.9"/>`);
    parts.push(`<line x1="${railX0 - 7}" y1="${ry + 60}" x2="${railX0 + railW + 7}" y2="${ry + 60}" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1"/>`);
    parts.push(`<line x1="${railX0 - 8}" y1="${ry + 65}" x2="${railX0 + railW + 8}" y2="${ry + 65}" stroke="#475569" stroke-width="1" opacity="0.55"/>`);
    parts.push(`<line x1="${railX0 - 8}" y1="${ry + 93}" x2="${railX0 + railW + 8}" y2="${ry + 93}" stroke="#475569" stroke-width="1" opacity="0.55"/>`);
    for (let sx = railX0 + 12; sx < railX0 + railW - 16; sx += 34) {
      parts.push(`<rect x="${sx}" y="${ry + 76}" width="14" height="6" rx="3" fill="#475569" opacity="0.55"/>`);
      parts.push(`<rect x="${sx + 0.8}" y="${ry + 77}" width="12.4" height="4.2" rx="2" fill="#94a3b8" opacity="0.3"/>`);
    }
    parts.push(`</g>`);

    // Row Number tag on outer left margin
    parts.push(`<text x="${railX0 - 12}" y="${ry + 83}" text-anchor="end" fill="#64748b" font-size="9" font-weight="700" font-family="monospace">R${rIdx + 1}</text>`);

    const occupied = new Array(layout.cols).fill(false);
    let rowRcdNCount = 0;

    row.items.forEach(item => {
      for (let s = item.startSlot; s < item.startSlot + item.width && s < layout.cols; s++) occupied[s] = true;
      const visualCol = layout.rtl ? (layout.cols - item.startSlot - item.width) : item.startSlot;
      const bx = railX0 + visualCol * MOD_W;
      const bw = item.width * MOD_W;
      const midX = bx + bw / 2;
      const isSel = !forExport && (
        (ui.selectedDinKey && item.itemKey && ui.selectedDinKey === item.itemKey) ||
        (!ui.selectedDinKey && ui.selection && ui.selection.kind === item.kind && (item.id === null ? ui.selection.id === null : ui.selection.id === item.id))
      );
      const isNeutralLast = (item.width === 4) || (item.width === 2 && (item.role === 'rcd' || item.role === 'rcbo' || item.role === 'spd' || item.role === 'main' || item.role === 'mcb' || item.role === 'relay'));

      // Insulated colored top & bottom wires seated EXACTLY on their matching color rail (behind breaker body!)
      if (drawAutoWires) {
        const rTop = 8.5;
        const rBot = 7.5;
        const skipTop = handledTopKeys.has(item.itemKey);
        const skipBot = handledBotKeys.has(item.itemKey);
        if (item.role === 'distblock') {
          if (!skipTop || !skipBot) {
            const dbPoles = (item.dbSpec && item.dbSpec.poles === 2) ? ['L1', 'N'] : ['L1', 'L2', 'L3', 'N'];
            const wireCols = Math.min(item.width, dbPoles.length);
            for (let p = 0; p < wireCols; p++) {
              const pcx = bx + ((p + 0.5) * (bw / wireCols));
              const phKey = dbPoles[p];
              const tY = topRailY[phKey] !== undefined ? topRailY[phKey] : topRailY.L1;
              const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;
              if (!skipTop) {
                const topPath = `M ${pcx - rTop} ${tY} C ${pcx - rTop * 0.28} ${tY}, ${pcx} ${tY + rTop * 0.35}, ${pcx} ${tY + rTop} L ${pcx} ${ry + 10}`;
                parts.push(renderPhaseWire(topPath, phKey, 4.2, true));
              }
              if (!skipBot) {
                const botPath = `M ${pcx} ${ry + BREAKER_H - 10} L ${pcx} ${bY - rBot} C ${pcx} ${bY - rBot * 0.32}, ${pcx + rBot * 0.28} ${bY}, ${pcx + rBot} ${bY}`;
                parts.push(renderPhaseWire(botPath, phKey, 3.8, true));
              }
            }
          }
        } else if (item.role === 'mcb' || item.role === 'rcbo') {
          // Final circuit MCB / RCBO:
          // - TOP: Individual vertical outgoing wire straight UP to consumer load ("לצרכן") — NO horizontal top rail!
          // - BOTTOM: Incoming feed from RCD bottom / Comb Busbar
          for (let p = 0; p < item.width; p++) {
            const pcx = bx + p * MOD_W + MOD_W / 2;
            const isN = isNeutralLast && p === item.width - 1;
            const phKey = polePhaseKey(item, p, isN, is3PBoard);
            const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;

            // Outgoing load wire rising cleanly UP out of top terminal
            const loadOutY = rowTopY + 3;
            parts.push(renderPhaseWire(`M ${pcx} ${ry + 5} L ${pcx} ${loadOutY}`, phKey, 3.6, true));
            // Subtle upward exit arrow tip indicating circuit goes UP to load ("לצרכן")
            parts.push(`<polygon points="${pcx},${loadOutY - 3.5} ${pcx - 3},${loadOutY + 1.5} ${pcx + 3},${loadOutY + 1.5}" fill="#64748b" opacity="0.72"/>`);

            // Incoming bottom feed wire (skipped ONLY when physically covered by a 2+ module Comb Busbar!)
            if (!skipBot && !combCoveredKeys.has(item.itemKey)) {
              const botPath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${bY - rBot} C ${pcx} ${bY - rBot * 0.32}, ${pcx - rBot * 0.28} ${bY}, ${pcx - rBot} ${bY}`;
              parts.push(renderPhaseWire(botPath, phKey, 3.8, true));
            }
          }
        } else {
          for (let p = 0; p < item.width; p++) {
            const pcx = bx + p * MOD_W + MOD_W / 2;
            const isN = isNeutralLast && p === item.width - 1;
            const phKey = polePhaseKey(item, p, isN, is3PBoard);
            const tY = topRailY[phKey] !== undefined ? topRailY[phKey] : topRailY.L1;
            const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;

            // Top feeder wire: branches seamlessly off its exact matching color rail -> crisp 90° bend into top terminal
            if (!skipTop) {
              const topPath = item.role === 'main'
                ? `M ${pcx} ${ry + 5} L ${pcx} ${tY + rTop} C ${pcx} ${tY + rTop * 0.35}, ${pcx + rTop * 0.28} ${tY}, ${pcx + rTop} ${tY}`
                : `M ${pcx - rTop} ${tY} C ${pcx - rTop * 0.28} ${tY}, ${pcx} ${tY + rTop * 0.35}, ${pcx} ${tY + rTop} L ${pcx} ${ry + 5}`;
              parts.push(renderPhaseWire(topPath, phKey, 4.2, true));
            }

            // Bottom outgoing wire: drops vertically out of bottom terminal -> crisp 90° bend flush onto its exact matching color rail
            if (!skipBot) {
              if (item.role === 'spd') {
                if (isN) {
                  // v193: SPD PE conductor connects continuously down to the -XPE earth bar (no floating stub!)
                  const xpeBarTopY = HEADER_H + TOP_N_H + layout.rows.length * ROW_TOTAL_H + 24;
                  const pePath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${xpeBarTopY}`;
                  parts.push(renderPeWire(pePath, 3.2));
                }
              } else if (item.role === 'rcd' && isN) {
                // v171/v184: RCD bottom Neutral (N) conductor runs in its own spaced lane between Comb Busbar and label strip -> right side duct -> Neutral bar (-XN1, -XN2...)
                const xnTag = String(item.code || '-F1').replace(/^-?F/, '-XN');
                const barInfo = neutralBarPos.get(xnTag) || neutralBarPos.get('-XN1') || neutralBarPos.get('-XN0');
                const nIdx = barInfo ? barInfo.idx : 0;
                const localNIdx = rowRcdNCount++;
                const nY = rcdCombRuns.length > 0
                  ? Math.min(ry + BREAKER_H + WIRE_BOT_H - 3, ry + BREAKER_H + 14.5 + localNIdx * 5.8)
                  : Math.min(ry + BREAKER_H + WIRE_BOT_H - 2, (botRailY.N !== undefined ? botRailY.N : (ry + BREAKER_H + 24)) + localNIdx * 4.2);
                if (barInfo) {
                  const rTurn = 5.5;
                  if (useNeutralHarness) {
                    const nHarnessX = railX0 + railW + 22;
                    const tapPath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${nY - rTurn} C ${pcx} ${nY - rTurn * 0.35}, ${pcx + rTurn * 0.35} ${nY}, ${pcx + rTurn} ${nY} L ${nHarnessX - 3} ${nY}`;
                    parts.push(renderPhaseWire(tapPath, 'N', 2.0, true));
                    neutralHarnessTaps.push({ nY, barInfo });
                  } else {
                    const sideX = Math.min(svgW - 18, railX0 + railW + 14 + nIdx * 5.0);
                    const topLaneY = barInfo.portY + 6 + nIdx * 4.5;
                    const sidePath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${nY - rTurn} C ${pcx} ${nY - rTurn * 0.35}, ${pcx + rTurn * 0.35} ${nY}, ${pcx + rTurn} ${nY} L ${sideX - rTurn} ${nY} C ${sideX - rTurn * 0.35} ${nY}, ${sideX} ${nY - rTurn * 0.35}, ${sideX} ${nY - rTurn} L ${sideX} ${topLaneY + rTurn} C ${sideX} ${topLaneY + rTurn * 0.35}, ${sideX - rTurn * 0.35} ${topLaneY}, ${sideX - rTurn} ${topLaneY} L ${barInfo.midX + rTurn} ${topLaneY} C ${barInfo.midX + rTurn * 0.35} ${topLaneY}, ${barInfo.midX} ${topLaneY - rTurn * 0.35}, ${barInfo.midX} ${topLaneY - rTurn} L ${barInfo.midX} ${barInfo.portY}`;
                    parts.push(renderPhaseWire(sidePath, 'N', 2.2, true));
                  }
                } else {
                  const nBotPath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${nY - 2}`;
                  parts.push(renderPhaseWire(nBotPath, 'N', 2.4, true));
                }
              } else if (item.role === 'rcd') {
                // Already routed by per-RCD isolated bottom bus (or empty RCD with no child MCBs on this row — no dangling stubs!)
              } else {
                const botPath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${bY - rBot} C ${pcx} ${bY - rBot * 0.32}, ${pcx + rBot * 0.28} ${bY}, ${pcx + rBot} ${bY}`;
                parts.push(renderPhaseWire(botPath, phKey, 3.8, true));
              }
            }
          }
        }
      }

      parts.push(`<g class="svg-clickable${isSel ? ' is-selected' : ''}" data-kind="${esc(item.kind)}" data-id="${esc(item.id || '')}" data-din-key="${esc(item.itemKey || '')}" filter="url(#breakerShadow)" style="cursor:pointer;">`);

      // Bottom DIN rail latch tab
      parts.push(`<rect x="${midX - 6}" y="${ry + BREAKER_H - 4}" width="12" height="4" rx="1" fill="#8b929b" stroke="#4b5563" stroke-width="0.6"/>`);

      if (item.role === 'distblock') {
        // Photorealistic 3D Insulated DIN Distribution Block (פס צבירה מבודד 4x7 / 4x11 / 4x15 / 2x7)
        const spec = item.dbSpec || { poles: 4, ways: 7, amps: 125, mods: item.width };
        const poles = spec.poles === 2 ? 2 : 4;
        const ways = spec.ways || 7;
        const bodyY = ry + 11;
        const bodyH = BREAKER_H - 22;

        // Molded ivory-gray insulated polycarbonate housing with side cheeks
        parts.push(`<rect x="${bx + 0.8}" y="${bodyY}" width="${bw - 1.6}" height="${bodyH}" rx="3.2" fill="#e5e7eb" stroke="${isSel ? '#2563eb' : '#64748b'}" stroke-width="${isSel ? 2.3 : 1}"/>`);
        parts.push(`<rect x="${bx + 2}" y="${bodyY + 2}" width="${bw - 4}" height="${bodyH - 4}" rx="2.4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.7"/>`);
        // Left & right insulated side cheeks
        parts.push(`<rect x="${bx + 2}" y="${bodyY + 2}" width="6.5" height="${bodyH - 4}" rx="1.6" fill="#d1d5db" stroke="#9ca3af" stroke-width="0.5"/>`);
        parts.push(`<rect x="${bx + bw - 8.5}" y="${bodyY + 2}" width="6.5" height="${bodyH - 4}" rx="1.6" fill="#d1d5db" stroke="#9ca3af" stroke-width="0.5"/>`);

        // Top engraved header bar: -XD1 • 4×7 125A
        parts.push(`<text x="${bx + 11}" y="${bodyY + 12}" fill="#0f172a" font-size="7.4" font-weight="800" font-family="monospace">${esc(item.code)}</text>`);
        parts.push(`<text x="${bx + bw - 11}" y="${bodyY + 12}" text-anchor="end" fill="#0369a1" font-size="7" font-weight="800" font-family="monospace">${spec.poles}×${spec.ways} ${spec.amps}A</text>`);

        // Recessed inner terminal cavity
        const cavX = bx + 9.5;
        const cavW = bw - 19;
        const cavY = bodyY + 16;
        const cavH = bodyH - 24;
        parts.push(`<rect x="${cavX}" y="${cavY}" width="${cavW}" height="${cavH}" rx="2" fill="#f1f5f9" stroke="#94a3b8" stroke-width="0.8"/>`);

        // Multi-row solid brass terminal bars + recessed screw sockets + phase color markers
        const rowLabels = poles === 2 ? ['L', 'N'] : ['L1', 'L2', 'L3', 'N'];
        const rowColors = poles === 2 ? ['#854d0e', '#2563eb'] : ['#854d0e', '#ea580c', '#1c1917', '#2563eb'];
        const rowStep = cavH / poles;
        const barX = cavX + 18;
        const barW = cavW - 21;

        for (let r = 0; r < poles; r++) {
          const rowCy = cavY + rowStep * (r + 0.5);
          const barH = Math.min(14, rowStep - 6);
          // Insulated white barrier divider between brass rows
          if (r > 0) {
            const sepY = cavY + rowStep * r;
            parts.push(`<line x1="${cavX + 1}" y1="${sepY}" x2="${cavX + cavW - 1}" y2="${sepY}" stroke="#cbd5e1" stroke-width="1.6"/>`);
          }
          // Phase indicator dot + micro label on left of each row
          parts.push(`<circle cx="${cavX + 4.2}" cy="${rowCy}" r="2.1" fill="${rowColors[r]}"/>`);
          parts.push(`<text x="${cavX + 16}" y="${rowCy + 2.2}" text-anchor="end" fill="#334155" font-size="5.4" font-weight="800" font-family="monospace">${rowLabels[r]}</text>`);

          // Solid brass distribution bar
          parts.push(`<rect x="${barX}" y="${rowCy - barH / 2}" width="${barW}" height="${barH}" rx="1.4" fill="#d97706" fill-opacity="0.88" stroke="#92400e" stroke-width="0.65"/>`);
          parts.push(`<rect x="${barX + 0.8}" y="${rowCy - barH / 2 + 0.8}" width="${barW - 1.6}" height="${Math.max(2, barH * 0.34)}" rx="0.8" fill="#fde047" fill-opacity="0.45"/>`);

          // Brass terminal screw holes (hole 0 = incoming clamp, 1..usedOut = occupied outgoing, rest = spare)
          const dbCapList = typeof analyzeDistBlocksCapacity === 'function' ? analyzeDistBlocksCapacity() : [];
          const dbCap = dbCapList.find(x => `db:${x.id}` === item.itemKey) || null;
          const usedOutgoing = dbCap ? dbCap.usedOut : 0;
          const holeCount = Math.min(ways, Math.max(4, Math.floor(barW / 9)));
          for (let h = 0; h < holeCount; h++) {
            const hx = barX + ((h + 0.5) * (barW / holeCount));
            const hr = h === 0 ? Math.min(4.2, barH * 0.34) : Math.min(3.3, barH * 0.28);
            const isIncoming = h === 0;
            const isOccupied = isIncoming || (h <= usedOutgoing);
            const holeFill = isIncoming ? '#1e293b' : (isOccupied ? '#9a3412' : '#78350f');
            const holeStroke = isOccupied ? '#38bdf8' : '#fef08a';
            parts.push(`<circle cx="${hx}" cy="${rowCy}" r="${hr}" fill="${holeFill}" stroke="${holeStroke}" stroke-width="${isOccupied ? '0.85' : '0.45'}"/>`);
            parts.push(`<line x1="${hx - hr * 0.65}" y1="${rowCy}" x2="${hx + hr * 0.65}" y2="${rowCy}" stroke="${isOccupied ? '#ffffff' : '#d1d5db'}" stroke-width="0.7"/>`);
          }
        }

        // Translucent Cyan-Blue Hinged Protective Front Cover (signature look of insulated distribution block)
        const dbCapListTop = typeof analyzeDistBlocksCapacity === 'function' ? analyzeDistBlocksCapacity() : [];
        const dbCapTop = dbCapListTop.find(x => `db:${x.id}` === item.itemKey) || null;
        const dbOverload = Boolean(dbCapTop && dbCapTop.overload);
        parts.push(`<rect x="${cavX - 1}" y="${cavY - 1}" width="${cavW + 2}" height="${cavH + 2}" rx="2.4" fill="${dbOverload ? '#fca5a5' : '#38bdf8'}" fill-opacity="${dbOverload ? '0.24' : '0.22'}" stroke="${dbOverload ? '#dc2626' : '#0284c7'}" stroke-width="${dbOverload ? '1.6' : '1.2'}"/>`);
        // Crisp diagonal glass reflection sheen on blue cover
        parts.push(`<polygon points="${cavX + 3},${cavY + 1} ${cavX + cavW * 0.42},${cavY + 1} ${cavX + cavW * 0.16},${cavY + cavH - 1} ${cavX + 1},${cavY + cavH - 1}" fill="#ffffff" fill-opacity="0.24"/>`);
        // Top hinge pins & bottom snap tab on cover
        parts.push(`<rect x="${cavX + 6}" y="${cavY - 2.2}" width="10" height="2.4" rx="0.8" fill="${dbOverload ? '#dc2626' : '#0284c7'}"/>`);
        parts.push(`<rect x="${cavX + cavW - 16}" y="${cavY - 2.2}" width="10" height="2.4" rx="0.8" fill="${dbOverload ? '#dc2626' : '#0284c7'}"/>`);
        parts.push(`<rect x="${midX - 8}" y="${cavY + cavH - 0.5}" width="16" height="3" rx="1" fill="${dbOverload ? '#dc2626' : '#0284c7'}"/>`);
        // Subtle yellow lightning safety badge on top-right of blue cover
        const lx = cavX + cavW - 10;
        const ly = cavY + 5;
        parts.push(`<polygon points="${lx},${ly} ${lx + 6.5},${ly + 10.5} ${lx - 6.5},${ly + 10.5}" fill="#facc15" fill-opacity="0.92" stroke="#854d0e" stroke-width="0.6"/>`);
        parts.push(`<path d="M${lx + 0.6} ${ly + 2.8} L${lx - 1.4} ${ly + 6.4} L${lx + 0.4} ${ly + 6.4} L${lx - 0.8} ${ly + 9.4}" fill="none" stroke="#1e293b" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>`);
        // Capacity pill badge on bottom-right when overloaded (or compact usage count)
        if (dbCapTop) {
          const capTxt = dbOverload ? `⚠ ${dbCapTop.usedOut}/${dbCapTop.maxOut}` : `${dbCapTop.usedOut}/${dbCapTop.maxOut}`;
          const capW = dbOverload ? 36 : 26;
          const capX = cavX + cavW - capW - 2;
          const capY = cavY + cavH - 12.5;
          parts.push(`<rect x="${capX}" y="${capY}" width="${capW}" height="10.5" rx="2.5" fill="${dbOverload ? '#dc2626' : '#0369a1'}" fill-opacity="0.92" stroke="#ffffff" stroke-width="0.7"/>`);
          parts.push(`<text x="${capX + capW / 2}" y="${capY + 7.6}" text-anchor="middle" fill="#ffffff" font-size="6.4" font-weight="800" font-family="monospace">${capTxt}</text>`);
        }
      } else {
      // Molded ABB System Pro M Compact 3-Tier Off-White Thermoplastic Body
      parts.push(`<rect x="${bx + 0.6}" y="${ry + 2.5}" width="${bw - 1.2}" height="${BREAKER_H - 6}" rx="2.2" fill="url(#abbBodyTop)" stroke="${isSel ? '#2563eb' : '#7b828a'}" stroke-width="${isSel ? 2.3 : 0.9}"/>`);
      // Bottom terminal shelf
      parts.push(`<rect x="${bx + 1.1}" y="${ry + 125}" width="${bw - 2.2}" height="${BREAKER_H - 129}" rx="1.6" fill="url(#abbBodyBot)"/>`);
      // Protruding bright matte-white front escutcheon faceplate
      parts.push(`<rect x="${bx + 1.1}" y="${ry + 28}" width="${bw - 2.2}" height="97.5" rx="1.4" fill="url(#abbFace)" stroke="#a3a9a0" stroke-width="0.7"/>`);
      // Subtle 3D left shadow & top/bottom bevel lines
      parts.push(`<rect x="${bx + 1.3}" y="${ry + 28.5}" width="4" height="96" fill="url(#abbSideShadow)"/>`);
      parts.push(`<line x1="${bx + 2}" y1="${ry + 29}" x2="${bx + bw - 2}" y2="${ry + 29}" stroke="#ffffff" stroke-width="1.3"/>`);
      parts.push(`<line x1="${bx + 2}" y1="${ry + 125}" x2="${bx + bw - 2}" y2="${ry + 125}" stroke="#6b7280" stroke-opacity="0.48" stroke-width="1.2"/>`);

      // Helper for Modular Installation Contactor (-KM): parse exact NO/NC contact list from item.sub (e.g. '4NC 230V', '2NO+2NC', '4NO', '2NO')
      const isContactorMod = item.role === 'control' && item.ctrlKind === 'contactor';
      let contactorContacts = [];
      if (isContactorMod) {
        const subUp = String(item.sub || '').toUpperCase();
        const tokens = subUp.match(/(\d+)\s*(NO|NC)/g);
        if (tokens && tokens.length) {
          tokens.forEach(tok => {
            const mTok = tok.match(/(\d+)\s*(NO|NC)/);
            if (!mTok) return;
            const cnt = Math.min(4, Math.max(1, Number(mTok[1]) || 1));
            for (let k = 0; k < cnt && contactorContacts.length < 4; k++) contactorContacts.push(mTok[2]);
          });
        }
        if (contactorContacts.length === 0) {
          const defCnt = item.width >= 3 ? 4 : 2;
          for (let k = 0; k < defCnt; k++) contactorContacts.push('NO');
        }
      }

      // Per-Pole Deep Recessed Phillips Screws + Engraved Terminal Numbers + Module Seams (supports 1M, 1.5M/pole, SN201 1P+N & Contactor A1/A2+Power)
      const poleCnt = Math.max(1, Number(item.poleCount) || Math.round(item.width) || 1);
      const polePitch = bw / poleCnt;
      if (item.compact1P1N) {
        // SN201 / SN201M: 1P+N in 1M (17.6mm) — dual compact L + N terminals!
        parts.push(renderTerminalScrew(bx + bw * 0.30, ry + 15.5));
        parts.push(renderTerminalScrew(bx + bw * 0.72, ry + 15.5));
        parts.push(renderTerminalScrew(bx + bw * 0.30, ry + 139));
        parts.push(renderTerminalScrew(bx + bw * 0.72, ry + 139));
        parts.push(`<text x="${bx + bw - 4}" y="${ry + 26.5}" text-anchor="end" fill="#2563eb" font-size="6.4" font-weight="800" font-family="monospace">N</text>`);
        parts.push(`<text x="${bx + bw - 4}" y="${ry + 133}" text-anchor="end" fill="#2563eb" font-size="6.4" font-weight="800" font-family="monospace">N</text>`);
      } else if (isContactorMod) {
        // Authentic Modular Contactor (-KM): Power poles 1-3-5-7 / 2-4-6-8 on left + dedicated recessed A1/A2 coil screws on right
        const nPow = bw < 60 ? Math.min(2, contactorContacts.length) : contactorContacts.length;
        const coilW = bw < 60 ? 14 : 22;
        const powAreaW = bw - coilW - 2;
        const powPitch = powAreaW / nPow;
        for (let p = 0; p < nPow; p++) {
          const pcx = bx + 2 + (p + 0.5) * powPitch;
          parts.push(renderTerminalScrew(pcx, ry + 15.5));
          parts.push(renderTerminalScrew(pcx, ry + 139));
          parts.push(`<text x="${pcx}" y="${ry + 26.8}" text-anchor="middle" fill="#475569" font-size="5.6" font-weight="800" font-family="monospace">${p * 2 + 1}</text>`);
          parts.push(`<text x="${pcx}" y="${ry + 132.8}" text-anchor="middle" fill="#475569" font-size="5.6" font-weight="800" font-family="monospace">${p * 2 + 2}</text>`);
          if (p > 0) {
            const sx = bx + 2 + p * powPitch;
            parts.push(`<line x1="${sx}" y1="${ry + 4}" x2="${sx}" y2="${ry + 28}" stroke="#c2c7be" stroke-width="0.7"/>`);
            parts.push(`<line x1="${sx}" y1="${ry + 125}" x2="${sx}" y2="${ry + BREAKER_H - 4}" stroke="#c2c7be" stroke-width="0.7"/>`);
          }
        }
        // Dedicated Coil Terminal Bay (A1 top-right, A2 bottom-right)
        const coilSepX = bx + bw - coilW;
        const coilCx = bx + bw - coilW / 2;
        parts.push(`<line x1="${coilSepX}" y1="${ry + 4}" x2="${coilSepX}" y2="${ry + 28}" stroke="#a78bfa" stroke-width="0.9"/>`);
        parts.push(`<line x1="${coilSepX}" y1="${ry + 125}" x2="${coilSepX}" y2="${ry + BREAKER_H - 4}" stroke="#a78bfa" stroke-width="0.9"/>`);
        parts.push(renderTerminalScrew(coilCx, ry + 15.5));
        parts.push(renderTerminalScrew(coilCx, ry + 139));
        parts.push(`<text x="${coilCx}" y="${ry + 26.8}" text-anchor="middle" fill="#7c3aed" font-size="5.8" font-weight="800" font-family="monospace">A1</text>`);
        parts.push(`<text x="${coilCx}" y="${ry + 132.8}" text-anchor="middle" fill="#7c3aed" font-size="5.8" font-weight="800" font-family="monospace">A2</text>`);
      } else {
        for (let p = 0; p < poleCnt; p++) {
          const pcx = bx + p * polePitch + polePitch / 2;
          parts.push(renderTerminalScrew(pcx, ry + 15.5));
          parts.push(renderTerminalScrew(pcx, ry + 139));
          const isN = isNeutralLast && p === poleCnt - 1;
          if (isN) {
            parts.push(`<text x="${bx + (p + 1) * polePitch - 4.5}" y="${ry + 26.5}" text-anchor="end" fill="#2563eb" font-size="6.8" font-weight="800" font-family="monospace">N</text>`);
            parts.push(`<text x="${bx + (p + 1) * polePitch - 4.5}" y="${ry + 133}" text-anchor="end" fill="#2563eb" font-size="6.8" font-weight="800" font-family="monospace">N</text>`);
          }
          // Hairline vertical molding seam between poles (hidden on smooth RCD faceplate)
          if (p > 0) {
            const seamX = bx + p * polePitch;
            if (item.role === 'rcd' || item.role === 'control') {
              parts.push(`<line x1="${seamX}" y1="${ry + 4}" x2="${seamX}" y2="${ry + 28}" stroke="#c2c7be" stroke-width="0.8"/>`);
              parts.push(`<line x1="${seamX}" y1="${ry + 125}" x2="${seamX}" y2="${ry + BREAKER_H - 4}" stroke="#c2c7be" stroke-width="0.8"/>`);
            } else {
              parts.push(`<line x1="${seamX}" y1="${ry + 4}" x2="${seamX}" y2="${ry + BREAKER_H - 4}" stroke="#c2c7be" stroke-width="0.85"/>`);
            }
          }
        }
      }

      // 3. Photorealistic Hardware Faceplate Details by Device Type (ABB System Pro M Compact)
      if (item.role === 'control') {
        const ck = item.ctrlKind || 'relay';
        const acc = item.accent || '#7c3aed';
        const cxMid = bx + bw / 2;
        // Top colored identification band
        parts.push(`<rect x="${bx + 1.5}" y="${ry + 40}" width="${bw - 3}" height="4.2" fill="${acc}"/>`);
        if (bw >= 72) {
          parts.push(`<text x="${bx + 6}" y="${ry + 37}" fill="#0f172a" font-size="7.2" font-weight="800" font-family="monospace">${esc(item.code)}</text>`);
          parts.push(`<text x="${bx + bw - 6}" y="${ry + 37}" text-anchor="end" fill="${acc}" font-size="6.4" font-weight="700" font-family="monospace">${esc(item.rating || '')}</text>`);
        } else {
          parts.push(`<text x="${cxMid}" y="${ry + 37}" text-anchor="middle" fill="#0f172a" font-size="7.0" font-weight="800" font-family="monospace">${esc(item.code)}</text>`);
        }

        if (ck === 'contactor') {
          // Official ABB ESB..N (Automatic) & EN..N (Manual/Auto 0-AUTO-I) Installation Contactor faceplate + IEC 60617 NO/NC diagram
          const abbLbl = item.abbModel || (item.width >= 3 ? 'ESB40-40N' : (item.width === 2 ? 'ESB25-40N' : 'ESB20-20N'));
          const isEn = Boolean(item.hasManualOverride);
          if (bw < 60) {
            // 1M Compact ABB ESB16..N / ESB20..N / EN20..N
            parts.push(`<rect x="${bx + 4}" y="${ry + 47}" width="16" height="7" rx="1" fill="#dc2626"/>`);
            parts.push(`<text x="${bx + 12}" y="${ry + 52.5}" text-anchor="middle" fill="#ffffff" font-size="4.8" font-weight="900" font-family="sans-serif">ABB</text>`);
            parts.push(`<text x="${cxMid}" y="${ry + 62}" text-anchor="middle" fill="#0f172a" font-size="5.1" font-weight="800" font-family="monospace">${esc(abbLbl.slice(0, 9))}</text>`);
            parts.push(`<rect x="${bx + 6}" y="${ry + 67}" width="${bw - 12}" height="12" rx="1.8" fill="#0f172a"/>`);
            parts.push(`<rect x="${bx + 9}" y="${ry + 69.5}" width="${bw - 18}" height="7" rx="1" fill="#dc2626"/>`);
            parts.push(`<text x="${cxMid}" y="${ry + 75}" text-anchor="middle" fill="#ffffff" font-size="5.2" font-weight="800" font-family="monospace">ON</text>`);
            if (isEn) {
              parts.push(`<rect x="${bx + 6}" y="${ry + 83}" width="${bw - 12}" height="20" rx="2" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.7"/>`);
              parts.push(`<text x="${cxMid}" y="${ry + 90}" text-anchor="middle" fill="#475569" font-size="4.6" font-weight="700" font-family="monospace">0 A I</text>`);
              parts.push(`<rect x="${cxMid - 4}" y="${ry + 92}" width="8" height="8" rx="1.2" fill="#1e293b"/>`);
            } else {
              parts.push(`<text x="${cxMid}" y="${ry + 95}" text-anchor="middle" fill="#475569" font-size="5.2" font-weight="700" font-family="monospace">${esc(item.rating || '20A')}</text>`);
            }
            parts.push(`<text x="${cxMid}" y="${ry + 114}" text-anchor="middle" fill="#475569" font-size="5.0" font-weight="700" font-family="monospace">${esc((item.sub || '2NO').slice(0, 9))}</text>`);
          } else {
            // 2M / 3M / 6M ABB ESB25..N / ESB40..N / ESB63..N / ESB100..N & EN25..N / EN40..N
            parts.push(`<rect x="${bx + 6}" y="${ry + 47}" width="18" height="7.5" rx="1" fill="#dc2626"/>`);
            parts.push(`<text x="${bx + 15}" y="${ry + 52.8}" text-anchor="middle" fill="#ffffff" font-size="5.2" font-weight="900" font-family="sans-serif">ABB</text>`);
            parts.push(`<text x="${bx + 27}" y="${ry + 53}" fill="#0f172a" font-size="6.0" font-weight="800" font-family="monospace">${esc(abbLbl)}</text>`);
            const diagW = bw >= 110 ? 54 : 36;
            parts.push(`<rect x="${bx + 6}" y="${ry + 58}" width="${diagW}" height="30" rx="2" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.8"/>`);
            // Coil symbol inside diagram box (A1/A2)
            parts.push(`<rect x="${bx + 9.5}" y="${ry + 67}" width="7.5" height="12" fill="none" stroke="#6d28d9" stroke-width="0.9"/>`);
            const nContacts = contactorContacts.length || Math.min(4, Math.max(2, Number(item.kmPoles) || (item.width >= 3 ? 4 : 2)));
            const stepX = nContacts >= 4 ? (bw >= 110 ? 8.8 : 6.2) : (nContacts === 3 ? 10.5 : 8.5);
            for (let c = 0; c < nContacts; c++) {
              const lx = bx + 22.5 + c * stepX;
              if (lx >= bx + 6 + diagW - 2) continue;
              const isNc = contactorContacts[c] === 'NC';
              if (isNc) {
                // IEC 60617 Normally Closed (NC) contact: upper terminal with horizontal hook + closed touching blade
                parts.push(`<line x1="${lx}" y1="${ry + 62}" x2="${lx}" y2="${ry + 70}" stroke="#334155" stroke-width="0.9"/>`);
                parts.push(`<line x1="${lx - 3.2}" y1="${ry + 70}" x2="${lx}" y2="${ry + 70}" stroke="#334155" stroke-width="0.95"/>`);
                parts.push(`<line x1="${lx - 2.3}" y1="${ry + 68.5}" x2="${lx}" y2="${ry + 76}" stroke="#334155" stroke-width="0.95"/>`);
                parts.push(`<line x1="${lx}" y1="${ry + 76}" x2="${lx}" y2="${ry + 84}" stroke="#334155" stroke-width="0.9"/>`);
              } else {
                // IEC 60617 Normally Open (NO) contact: open gap between upper terminal and angled blade
                parts.push(`<line x1="${lx}" y1="${ry + 62}" x2="${lx}" y2="${ry + 69}" stroke="#334155" stroke-width="0.9"/>`);
                parts.push(`<line x1="${lx - 2.5}" y1="${ry + 70.5}" x2="${lx}" y2="${ry + 76}" stroke="#334155" stroke-width="0.95"/>`);
                parts.push(`<line x1="${lx}" y1="${ry + 76}" x2="${lx}" y2="${ry + 84}" stroke="#334155" stroke-width="0.9"/>`);
              }
            }
            // Right side: Red I-ON mechanical status window (+ 0-AUTO-I selector on EN..N)
            const selX = bx + 6 + diagW + 5;
            const selW = Math.max(26, (bx + bw - 6) - selX);
            parts.push(`<rect x="${selX}" y="${ry + 58}" width="${selW}" height="14" rx="2" fill="#0f172a"/>`);
            parts.push(`<rect x="${selX + 3}" y="${ry + 61}" width="${selW - 6}" height="8" rx="1" fill="#dc2626"/>`);
            parts.push(`<text x="${selX + selW / 2}" y="${ry + 67.2}" text-anchor="middle" fill="#ffffff" font-size="5.8" font-weight="800" font-family="monospace">I-ON</text>`);
            if (isEn) {
              parts.push(`<rect x="${selX}" y="${ry + 76}" width="${selW}" height="26" rx="2.5" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/>`);
              parts.push(`<text x="${selX + selW / 2}" y="${ry + 84}" text-anchor="middle" fill="#475569" font-size="5.2" font-weight="700" font-family="monospace">0 AUTO I</text>`);
              parts.push(`<rect x="${selX + selW / 2 - 5}" y="${ry + 87}" width="10" height="11" rx="1.5" fill="#1e293b"/>`);
            } else {
              parts.push(`<rect x="${selX}" y="${ry + 76}" width="${selW}" height="20" rx="2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.7"/>`);
              parts.push(`<text x="${selX + selW / 2}" y="${ry + 85}" text-anchor="middle" fill="#475569" font-size="5.0" font-weight="700" font-family="monospace">AC/DC</text>`);
              parts.push(`<text x="${selX + selW / 2}" y="${ry + 92.5}" text-anchor="middle" fill="#059669" font-size="4.8" font-weight="700" font-family="monospace">HUM-FREE</text>`);
            }
            parts.push(`<text x="${cxMid}" y="${ry + 114}" text-anchor="middle" fill="#475569" font-size="6.2" font-weight="700" font-family="monospace">${esc(item.sub || '230V~')}</text>`);
          }
        } else if (ck === 'relay') {
          // Control Relay 1M (-KA): Green LED + 16A rating + Teal TEST pushbutton + A1/A2 markings
          parts.push(`<text x="${bx + 5}" y="${ry + 26.5}" fill="#0d9488" font-size="5.8" font-weight="800" font-family="monospace">A1</text>`);
          parts.push(`<text x="${bx + 5}" y="${ry + 133}" fill="#0d9488" font-size="5.8" font-weight="800" font-family="monospace">A2</text>`);
          parts.push(`<circle cx="${cxMid - 7}" cy="${ry + 56}" r="3.4" fill="#22c55e" stroke="#15803d" stroke-width="0.7"/>`);
          parts.push(`<text x="${cxMid + 6}" y="${ry + 58.5}" text-anchor="middle" fill="#0f766e" font-size="6.5" font-weight="800" font-family="monospace">16A</text>`);
          // Contact symbol
          parts.push(`<rect x="${bx + 6}" y="${ry + 67}" width="${bw - 12}" height="20" rx="2" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.7"/>`);
          parts.push(`<text x="${cxMid}" y="${ry + 79.5}" text-anchor="middle" fill="#334155" font-size="6.0" font-weight="700" font-family="monospace">11-14</text>`);
          // Teal TEST button
          parts.push(`<rect x="${bx + 7}" y="${ry + 94}" width="${bw - 14}" height="16" rx="2.5" fill="#0d9488" stroke="#0f766e" stroke-width="0.8"/>`);
          parts.push(`<text x="${cxMid}" y="${ry + 104.5}" text-anchor="middle" fill="#ffffff" font-size="6.6" font-weight="800" font-family="monospace">TEST</text>`);
        } else if (ck === 'timeswitch') {
          // Digital Time Switch / Astro 2M (-KT): Green backlit LCD 07:53 + 4 programming buttons
          parts.push(`<rect x="${bx + 8}" y="${ry + 50}" width="${bw - 16}" height="32" rx="2.5" fill="#0f172a" stroke="#475569" stroke-width="0.9"/>`);
          parts.push(`<rect x="${bx + 11}" y="${ry + 53}" width="${bw - 22}" height="26" rx="1.5" fill="#a7f3d0"/>`);
          parts.push(`<text x="${cxMid}" y="${ry + 68}" text-anchor="middle" fill="#064e3b" font-size="11.5" font-weight="800" font-family="monospace">07:53</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 76.5}" text-anchor="middle" fill="#047857" font-size="5.5" font-weight="700" font-family="monospace">AUTO • ON</text>`);
          // 4 tactile keypad buttons
          const btnW = (bw - 24) / 4;
          ['MENU', '-', '+', 'OK'].forEach((lbl, bi) => {
            const bxx = bx + 8 + bi * (btnW + 2.6);
            parts.push(`<rect x="${bxx}" y="${ry + 89}" width="${btnW}" height="12" rx="1.8" fill="${bi === 3 ? '#0284c7' : '#334155'}"/>`);
            parts.push(`<text x="${bxx + btnW / 2}" y="${ry + 97}" text-anchor="middle" fill="#ffffff" font-size="4.8" font-weight="800" font-family="monospace">${lbl}</text>`);
          });
          parts.push(`<text x="${cxMid}" y="${ry + 115}" text-anchor="middle" fill="#0369a1" font-size="6.0" font-weight="700" font-family="monospace">ASTRO 16A</text>`);
        } else if (ck === 'timeswitch_mech') {
          // Classic Mechanical Analog 24h Time Switch 2M (-KT): Circular dial with tappet pins + clock hands + I/AUTO/0 switch
          const dialCy = ry + 72;
          const dialR = 20.5;
          // Outer recessed dial bezel
          parts.push(`<circle cx="${cxMid}" cy="${dialCy}" r="${dialR + 2.5}" fill="#e2e8f0" stroke="#64748b" stroke-width="0.9"/>`);
          // 24 radial tappet segments around circumference (evening/night hours pushed out in blue)
          for (let h = 0; h < 24; h++) {
            const ang = (h / 24) * Math.PI * 2 - Math.PI / 2;
            const isOnPin = (h >= 17 && h <= 23) || (h >= 5 && h <= 7);
            const r1 = dialR - 3.2;
            const r2 = isOnPin ? (dialR + 1.8) : (dialR - 0.3);
            const x1 = cxMid + Math.cos(ang) * r1;
            const y1 = dialCy + Math.sin(ang) * r1;
            const x2 = cxMid + Math.cos(ang) * r2;
            const y2 = dialCy + Math.sin(ang) * r2;
            parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isOnPin ? '#2563eb' : '#94a3b8'}" stroke-width="${isOnPin ? 2.1 : 1.1}" stroke-linecap="round"/>`);
          }
          // Inner white clock face + 24/6/12/18 markings + pointer arrow + hands
          parts.push(`<circle cx="${cxMid}" cy="${dialCy}" r="${dialR - 4.2}" fill="#ffffff" stroke="#475569" stroke-width="0.8"/>`);
          parts.push(`<text x="${cxMid}" y="${dialCy - 9.5}" text-anchor="middle" fill="#1e293b" font-size="4.6" font-weight="800" font-family="monospace">24</text>`);
          parts.push(`<text x="${cxMid + 11.5}" y="${dialCy + 1.5}" text-anchor="middle" fill="#475569" font-size="4.4" font-weight="700" font-family="monospace">6</text>`);
          parts.push(`<text x="${cxMid}" y="${dialCy + 12.8}" text-anchor="middle" fill="#1e293b" font-size="4.6" font-weight="800" font-family="monospace">12</text>`);
          parts.push(`<text x="${cxMid - 11}" y="${dialCy + 1.5}" text-anchor="middle" fill="#475569" font-size="4.4" font-weight="700" font-family="monospace">18</text>`);
          // Clock hands (hour + minute) + center pin
          parts.push(`<line x1="${cxMid}" y1="${dialCy}" x2="${cxMid - 5.5}" y2="${dialCy - 4.5}" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round"/>`);
          parts.push(`<line x1="${cxMid}" y1="${dialCy}" x2="${cxMid + 7}" y2="${dialCy - 6}" stroke="#dc2626" stroke-width="1.1" stroke-linecap="round"/>`);
          parts.push(`<circle cx="${cxMid}" cy="${dialCy}" r="1.8" fill="#1e293b"/>`);
          // Bottom manual override switch (I  AUTO  0)
          parts.push(`<rect x="${bx + 12}" y="${ry + 98}" width="${bw - 24}" height="12" rx="2" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.7"/>`);
          parts.push(`<rect x="${cxMid - 7}" y="${ry + 99.5}" width="14" height="9" rx="1.2" fill="#1e293b"/>`);
          parts.push(`<text x="${bx + 17}" y="${ry + 106.2}" text-anchor="middle" fill="#dc2626" font-size="5.5" font-weight="800" font-family="monospace">I</text>`);
          parts.push(`<text x="${bx + bw - 17}" y="${ry + 106.2}" text-anchor="middle" fill="#475569" font-size="5.5" font-weight="800" font-family="monospace">0</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 118}" text-anchor="middle" fill="#1d4ed8" font-size="5.8" font-weight="700" font-family="monospace">24h MECH 16A</text>`);
        } else if (ck === 'impulse') {
          // Impulse / Latching Relay 1M (-KA): Amber toggle indicator + A1/A2
          parts.push(`<text x="${bx + 5}" y="${ry + 26.5}" fill="#b45309" font-size="5.8" font-weight="800" font-family="monospace">A1</text>`);
          parts.push(`<text x="${bx + 5}" y="${ry + 133}" fill="#b45309" font-size="5.8" font-weight="800" font-family="monospace">A2</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 55}" text-anchor="middle" fill="#b45309" font-size="6.5" font-weight="800" font-family="monospace">16A</text>`);
          parts.push(`<rect x="${bx + 8}" y="${ry + 62}" width="${bw - 16}" height="28" rx="2.5" fill="#1e293b"/>`);
          parts.push(`<rect x="${bx + 11}" y="${ry + 80}" width="${bw - 22}" height="6.5" rx="1" fill="#f59e0b"/>`);
          parts.push(`<text x="${cxMid}" y="${ry + 73}" text-anchor="middle" fill="#f8fafc" font-size="5.6" font-weight="700" font-family="monospace">STEP</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 106}" text-anchor="middle" fill="#475569" font-size="6.0" font-weight="700" font-family="monospace">1NO</text>`);
        } else if (ck === 'timer') {
          // Multifunction Delay Timer 1M (-KT): Power/Relay LEDs + 2 rotary dials
          parts.push(`<circle cx="${cxMid - 7}" cy="${ry + 53}" r="2.8" fill="#22c55e"/>`);
          parts.push(`<circle cx="${cxMid + 7}" cy="${ry + 53}" r="2.8" fill="#ef4444"/>`);
          // Top rotary dial (Time Range)
          parts.push(`<circle cx="${cxMid}" cy="${ry + 73}" r="10" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/>`);
          parts.push(`<line x1="${cxMid}" y1="${ry + 73}" x2="${cxMid + 6}" y2="${ry + 67}" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round"/>`);
          // Bottom rotary dial (Delay Value)
          parts.push(`<circle cx="${cxMid}" cy="${ry + 99}" r="10" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/>`);
          parts.push(`<line x1="${cxMid}" y1="${ry + 99}" x2="${cxMid - 6}" y2="${ry + 93}" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round"/>`);
          parts.push(`<text x="${cxMid}" y="${ry + 118}" text-anchor="middle" fill="#047857" font-size="5.8" font-weight="800" font-family="monospace">0.1s–10h</text>`);
        } else if (ck === 'psu') {
          // DIN 24V DC Power Supply 3M (-G): Cooling vents + Green DC OK LED + Vadj trimmer + +24V/-24V labels
          parts.push(`<text x="${bx + 10}" y="${ry + 26.5}" fill="#dc2626" font-size="5.8" font-weight="800" font-family="monospace">+24V</text>`);
          parts.push(`<text x="${bx + bw - 10}" y="${ry + 26.5}" text-anchor="end" fill="#1e293b" font-size="5.8" font-weight="800" font-family="monospace">-24V</text>`);
          parts.push(`<text x="${bx + MOD_W * 0.5}" y="${ry + 123.2}" text-anchor="middle" fill="#854d0e" font-size="6.0" font-weight="800" font-family="monospace">L</text>`);
          parts.push(`<text x="${bx + MOD_W * 1.5}" y="${ry + 123.2}" text-anchor="middle" fill="#2563eb" font-size="6.0" font-weight="800" font-family="monospace">N</text>`);
          parts.push(`<text x="${bx + MOD_W * 2.5}" y="${ry + 123.2}" text-anchor="middle" fill="#15803d" font-size="6.0" font-weight="800" font-family="monospace">PE</text>`);
          // Cooling louver slots on left
          for (let v = 0; v < 6; v++) {
            parts.push(`<rect x="${bx + 9}" y="${ry + 52 + v * 7.5}" width="${bw * 0.44}" height="3.8" rx="1" fill="#94a3b8" opacity="0.72"/>`);
          }
          // Right side: DC OK LED + Voltage adjust trimmer
          const rxCol = bx + bw * 0.74;
          parts.push(`<circle cx="${rxCol}" cy="${ry + 59}" r="4.0" fill="#22c55e" stroke="#15803d" stroke-width="0.8"/>`);
          parts.push(`<text x="${rxCol}" y="${ry + 71}" text-anchor="middle" fill="#15803d" font-size="6.0" font-weight="800" font-family="monospace">DC OK</text>`);
          parts.push(`<circle cx="${rxCol}" cy="${ry + 86}" r="6.5" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/>`);
          parts.push(`<line x1="${rxCol - 4}" y1="${ry + 86}" x2="${rxCol + 4}" y2="${ry + 86}" stroke="#334155" stroke-width="1.3"/>`);
          parts.push(`<text x="${rxCol}" y="${ry + 99}" text-anchor="middle" fill="#475569" font-size="5.2" font-weight="700" font-family="monospace">Vadj</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 115}" text-anchor="middle" fill="#334155" font-size="6.8" font-weight="800" font-family="monospace">24V DC • 60W</text>`);
        } else if (ck === 'mccb') {
          // Molded Case Circuit Breaker 4M (-Q MCCB 160A): Heavy-duty industrial handle + Ir/Im trip dials + Red TEST push
          parts.push(`<rect x="${bx + 6}" y="${ry + 48}" width="${bw - 12}" height="70" rx="3" fill="#e2e8f0" stroke="#64748b" stroke-width="0.9"/>`);
          // Industrial wide black toggle handle + red ON indicator
          parts.push(`<rect x="${bx + 18}" y="${ry + 55}" width="${bw - 36}" height="24" rx="3" fill="#0f172a" stroke="#334155" stroke-width="1"/>`);
          parts.push(`<rect x="${bx + 26}" y="${ry + 59}" width="${bw - 52}" height="9" rx="1.5" fill="#dc2626"/>`);
          parts.push(`<text x="${cxMid}" y="${ry + 65.5}" text-anchor="middle" fill="#ffffff" font-size="6.4" font-weight="800" font-family="monospace">ON • 160A</text>`);
          // Adjustable Thermal Ir & Magnetic Im rotary trip dials + yellow TEST button
          const d1x = bx + 26, d2x = cxMid, tBtnX = bx + bw - 34;
          parts.push(`<circle cx="${d1x}" cy="${ry + 94}" r="8" fill="#ffffff" stroke="#475569" stroke-width="0.9"/><line x1="${d1x}" y1="${ry + 94}" x2="${d1x + 5}" y2="${ry + 90}" stroke="#dc2626" stroke-width="1.4"/>`);
          parts.push(`<text x="${d1x}" y="${ry + 109}" text-anchor="middle" fill="#334155" font-size="5.5" font-weight="800" font-family="monospace">Ir 0.8-1</text>`);
          parts.push(`<circle cx="${d2x}" cy="${ry + 94}" r="8" fill="#ffffff" stroke="#475569" stroke-width="0.9"/><line x1="${d2x}" y1="${ry + 94}" x2="${d2x - 4}" y2="${ry + 89}" stroke="#0f172a" stroke-width="1.4"/>`);
          parts.push(`<text x="${d2x}" y="${ry + 109}" text-anchor="middle" fill="#334155" font-size="5.5" font-weight="800" font-family="monospace">Im 5-10</text>`);
          parts.push(`<rect x="${tBtnX}" y="${ry + 87}" width="22" height="14" rx="2" fill="#facc15" stroke="#a16207" stroke-width="0.8"/>`);
          parts.push(`<text x="${tBtnX + 11}" y="${ry + 96}" text-anchor="middle" fill="#422006" font-size="5.6" font-weight="800" font-family="monospace">TRIP</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 116}" text-anchor="middle" fill="#991b1b" font-size="5.8" font-weight="800" font-family="monospace">MCCB 36kA • IEC 60947-2</text>`);
        } else if (ck === 'analyzer') {
          // Digital 3P Power Analyzer + CT 4M (-P): Dark OLED V/A/kW/cosφ display + 4 nav keys
          parts.push(`<rect x="${bx + 9}" y="${ry + 49}" width="${bw - 18}" height="44" rx="3" fill="#0f172a" stroke="#334155" stroke-width="1.1"/>`);
          parts.push(`<text x="${bx + 15}" y="${ry + 61}" fill="#38bdf8" font-size="7.2" font-weight="800" font-family="monospace">400V  50.0Hz</text>`);
          parts.push(`<text x="${bx + 15}" y="${ry + 73}" fill="#4ade80" font-size="7.8" font-weight="800" font-family="monospace">${(analysis ? analysis.totalKw : 12.4).toFixed(1)} kW  PF 0.96</text>`);
          parts.push(`<text x="${bx + 15}" y="${ry + 85}" fill="#facc15" font-size="6.6" font-weight="700" font-family="monospace">CT 100/5A • THD 2.1%</text>`);
          // 4 tactile buttons below OLED
          const aBtnW = (bw - 32) / 4;
          ['V/I', 'kW', 'THD', 'SET'].forEach((lbl, bi) => {
            const bxx = bx + 10 + bi * (aBtnW + 4);
            parts.push(`<rect x="${bxx}" y="${ry + 98}" width="${aBtnW}" height="12" rx="2" fill="${bi === 3 ? '#0f766e' : '#334155'}"/>`);
            parts.push(`<text x="${bxx + aBtnW / 2}" y="${ry + 106}" text-anchor="middle" fill="#ffffff" font-size="5.4" font-weight="800" font-family="monospace">${lbl}</text>`);
          });
          parts.push(`<text x="${cxMid}" y="${ry + 119}" text-anchor="middle" fill="#0f766e" font-size="5.6" font-weight="700" font-family="monospace">RS485 MODBUS • MID</text>`);
        } else if (ck === 'plc') {
          // Smart Home / KNX / PLC Controller 4M (-A): RUN/LAN/WIFI LEDs + 4DI/4DO status bar + RJ45 Ethernet port
          parts.push(`<rect x="${bx + 8}" y="${ry + 49}" width="${bw - 16}" height="20" rx="2.5" fill="#1e293b"/>`);
          const leds = [['RUN', '#22c55e'], ['LAN', '#38bdf8'], ['BUS', '#facc15'], ['ERR', '#475569']];
          leds.forEach(([lbl, col], li) => {
            const lx = bx + 20 + li * ((bw - 40) / 3);
            parts.push(`<circle cx="${lx}" cy="${ry + 56}" r="2.8" fill="${col}"/>`);
            parts.push(`<text x="${lx}" y="${ry + 65.5}" text-anchor="middle" fill="#e2e8f0" font-size="4.8" font-weight="700" font-family="monospace">${lbl}</text>`);
          });
          // I/O status matrix
          parts.push(`<rect x="${bx + 8}" y="${ry + 74}" width="${bw * 0.54}" height="32" rx="2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>`);
          parts.push(`<text x="${bx + 13}" y="${ry + 84}" fill="#4f46e5" font-size="5.8" font-weight="800" font-family="monospace">IN:  I1 I2 I3 I4</text>`);
          parts.push(`<text x="${bx + 13}" y="${ry + 97}" fill="#0f766e" font-size="5.8" font-weight="800" font-family="monospace">OUT: Q1 Q2 Q3 Q4</text>`);
          // RJ45 Ethernet jack on right
          const rjX = bx + bw * 0.68;
          parts.push(`<rect x="${rjX}" y="${ry + 76}" width="26" height="24" rx="2" fill="#334155" stroke="#94a3b8" stroke-width="0.9"/>`);
          parts.push(`<rect x="${rjX + 4}" y="${ry + 80}" width="18" height="14" rx="1" fill="#0f172a"/>`);
          parts.push(`<text x="${rjX + 13}" y="${ry + 107}" text-anchor="middle" fill="#475569" font-size="5.2" font-weight="800" font-family="monospace">RJ45</text>`);
          parts.push(`<text x="${cxMid}" y="${ry + 118}" text-anchor="middle" fill="#4338ca" font-size="5.8" font-weight="800" font-family="monospace">KNX / PLC • 24V DC</text>`);
        } else if (ck === 'dlb') {
          // EV Dynamic Load Balancer 2M (-K DLB): Green EV LED + 3-phase bargraph + RS485
          parts.push(`<circle cx="${cxMid - 14}" cy="${ry + 56}" r="3.4" fill="#22c55e" stroke="#15803d" stroke-width="0.7"/>`);
          parts.push(`<text x="${cxMid + 6}" y="${ry + 58.5}" text-anchor="middle" fill="#15803d" font-size="6.4" font-weight="800" font-family="monospace">EV DLB</text>`);
          // 3-phase live load bargraph
          parts.push(`<rect x="${bx + 9}" y="${ry + 66}" width="${bw - 18}" height="32" rx="2" fill="#0f172a" stroke="#475569" stroke-width="0.8"/>`);
          [['L1', '#854d0e', 0.72], ['L2', '#ea580c', 0.58], ['L3', '#38bdf8', 0.64]].forEach(([lbl, col, pct], bi) => {
            const by = ry + 71 + bi * 9;
            parts.push(`<text x="${bx + 13}" y="${by + 5}" fill="#cbd5e1" font-size="5.2" font-weight="700" font-family="monospace">${lbl}</text>`);
            parts.push(`<rect x="${bx + 24}" y="${by}" width="${Math.round((bw - 38) * pct)}" height="5.5" rx="1" fill="${col}"/>`);
          });
          parts.push(`<text x="${cxMid}" y="${ry + 111}" text-anchor="middle" fill="#166534" font-size="5.8" font-weight="800" font-family="monospace">CT • RS485</text>`);
        }
      } else if (item.role === 'spd') {
        // Pluggable Replaceable SPD Cartridges
        for (let p = 0; p < item.width; p++) {
          const isNpe = p === item.width - 1 && item.width >= 4;
          const px = bx + p * MOD_W + 4;
          const pw = MOD_W - 8;
          const cartCol = isNpe ? '#2563eb' : '#dc2626';
          parts.push(`<rect x="${px}" y="${ry + 33}" width="${pw}" height="87" rx="2.5" fill="url(#spdCart)" stroke="#9ca3af" stroke-width="0.85"/>`);
          parts.push(`<rect x="${px + 2.5}" y="${ry + 35}" width="${pw - 5}" height="5.5" rx="1" fill="${cartCol}"/>`);
          parts.push(`<rect x="${px + 6}" y="${ry + 46}" width="${pw - 12}" height="12" rx="2" fill="#111827" stroke="#64748b" stroke-width="0.65"/>`);
          parts.push(`<rect x="${px + 7.5}" y="${ry + 47.5}" width="${pw - 15}" height="9" rx="1.2" fill="#16a34a"/>`);
          parts.push(`<text x="${px + pw / 2}" y="${ry + 72}" text-anchor="middle" fill="#111827" font-size="8" font-weight="800" font-family="monospace">${isNpe ? 'N-PE' : 'L' + (p + 1)}</text>`);
          parts.push(`<text x="${px + pw / 2}" y="${ry + 83}" text-anchor="middle" fill="${cartCol}" font-size="7" font-weight="700" font-family="monospace">T2</text>`);
          parts.push(`<text x="${px + pw / 2}" y="${ry + 94}" text-anchor="middle" fill="#4b5563" font-size="6.2" font-family="monospace">275V~</text>`);
          parts.push(`<text x="${px + pw / 2}" y="${ry + 104}" text-anchor="middle" fill="#4b5563" font-size="6.2" font-family="monospace">40kA</text>`);
        }
      } else if (item.role === 'meter') {
        // Industrial Digital MID kWh Energy Meter
        parts.push(`<rect x="${bx + 1.5}" y="${ry + 37}" width="${bw - 3}" height="4" fill="#2563eb"/>`);
        parts.push(`<text x="${bx + 9}" y="${ry + 35}" fill="#374151" font-size="7.5" font-weight="800" font-family="monospace">MID kWh</text>`);
        parts.push(`<text x="${bx + bw - 9}" y="${ry + 35}" text-anchor="end" fill="#6b7280" font-size="6.8" font-family="monospace">3×230/400V</text>`);
        parts.push(`<rect x="${bx + 10}" y="${ry + 47}" width="${bw - 20}" height="42" rx="3" fill="url(#lcdGlass)" stroke="#475569" stroke-width="1.2"/>`);
        parts.push(`<text x="${bx + bw - 16}" y="${ry + 67}" text-anchor="end" fill="#38bdf8" font-size="13" font-weight="800" font-family="monospace">${analysis.totalKw.toFixed(1)} kW</text>`);
        parts.push(`<text x="${bx + bw - 16}" y="${ry + 81}" text-anchor="end" fill="#94a3b8" font-size="8.5" font-family="monospace">Imax ${analysis.maxPhaseDemand.toFixed(1)}A • 50Hz</text>`);
        parts.push(`<circle cx="${bx + 20}" cy="${ry + 104}" r="3.2" fill="#ef4444" stroke="#991b1b" stroke-width="0.7"/>`);
        parts.push(`<text x="${bx + 27}" y="${ry + 106.5}" fill="#4b5563" font-size="6.8" font-family="monospace">1000 imp/kWh</text>`);
        parts.push(`<rect x="${bx + bw - 34}" y="${ry + 97}" width="22" height="14" rx="3" fill="url(#abbTestWhite)" stroke="#9ca3af" stroke-width="0.8"/>`);
        parts.push(`<text x="${bx + bw - 23}" y="${ry + 106.5}" text-anchor="middle" fill="#374151" font-size="7" font-weight="700">SET</text>`);
      } else if (item.role === 'rcbo') {
        // Authentic ABB DS201 / DS200 RCBO with blue accent stripe & blue T test button
        const leftX = bx + 6;
        const rcboModel = (Number(item.ka) || 6) >= 10 ? (item.width >= 3 ? 'DS203M' : 'DS201M') : (item.width >= 3 ? 'DS203' : 'DS201');
        parts.push(`<rect x="${bx + 1.5}" y="${ry + 42}" width="${bw - 3}" height="4.5" fill="#2563eb"/>`);
        parts.push(`<text x="${leftX}" y="${ry + 38.5}" fill="#1e293b" font-size="6.8" font-weight="800" font-family="monospace">${esc(item.code)} ${esc(item.rating)}</text>`);
        parts.push(`<text x="${bx + bw - 5}" y="${ry + 38.5}" text-anchor="end" fill="#0369a1" font-size="6.0" font-weight="800" font-family="monospace">${esc(rcboModel)}</text>`);

        // Left pole: blue recessed square T (TEST) pushbutton
        const tbX = bx + 8;
        const tbY = ry + 54;
        parts.push(`<rect x="${tbX - 1}" y="${tbY - 1}" width="24" height="22" rx="2.5" fill="#dbeafe" stroke="#93c5fd" stroke-width="0.7"/>`);
        parts.push(`<rect x="${tbX + 1}" y="${tbY + 1}" width="20" height="18" rx="2" fill="#2563eb" stroke="#1d4ed8" stroke-width="0.75"/>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 13.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800">T</text>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 28}" text-anchor="middle" fill="#475569" font-size="5.6" font-family="monospace">TEST</text>`);

        // Subtle IEC Type A waveform mark on lower-left
        const icoX = bx + 9;
        const icoY = ry + 93;
        parts.push(`<rect x="${icoX}" y="${icoY}" width="20" height="11" rx="1" fill="#ffffff" stroke="#64748b" stroke-width="0.7"/>`);
        parts.push(`<path d="M${icoX + 2.5} ${icoY + 5.5} Q${icoX + 5.5} ${icoY + 1.5} ${icoX + 8.5} ${icoY + 5.5} T${icoX + 14.5} ${icoY + 5.5}" fill="none" stroke="#1f2937" stroke-width="0.9"/>`);
        parts.push(`<path d="M${icoX + 14.5} ${icoY + 8.5} Q${icoX + 16.5} ${icoY + 4.5} ${icoX + 18.5} ${icoY + 8.5}" fill="none" stroke="#4b5563" stroke-width="0.8"/>`);

        // Right pole: Real IEC breaking capacity stamp + toggle lever + red I-ON window
        const rightPoleX = bx + bw - MOD_W;
        const rcboKaNum = Math.round((Number(item.ka) || 6) * 1000);
        const rcboIcuFail = item.icuOk === false;
        parts.push(`<rect x="${rightPoleX + 8.5}" y="${ry + 55}" width="25" height="9.5" fill="${rcboIcuFail ? '#fee2e2' : '#ffffff'}" stroke="${rcboIcuFail ? '#dc2626' : '#64748b'}" stroke-width="${rcboIcuFail ? '1.1' : '0.65'}"/>`);
        parts.push(`<text x="${rightPoleX + 21}" y="${ry + 62.2}" text-anchor="middle" fill="${rcboIcuFail ? '#b91c1c' : '#1f2937'}" font-size="6.4" font-weight="700" font-family="monospace">${rcboKaNum}</text>`);
        parts.push(renderAbbToggle(rightPoleX, ry + 75, MOD_W, 1, true));
      } else if (item.role === 'rcd') {
        // Authentic ABB F200 (F202 / F204) 2M / 4M RCCB with blue accent stripe, T test button & IEC A/AP-R/S/B badges
        const leftX = bx + 8;
        const isWide = item.width >= 3;
        const subUp = String(item.sub || '').toUpperCase();
        const isApr = subUp.includes('AP-R') || subUp.includes('APR');
        const isSel = /\bS\b/.test(subUp) || subUp.includes('TYPE S') || subUp.includes('B S');
        const isTypeB = /\bB\b/.test(subUp) || subUp.includes('B S');
        const fModel = `F20${isWide ? '4' : '2'} ${isTypeB ? (isSel ? 'B S' : 'B') : (isApr ? 'AP-R' : (isSel ? 'A S' : 'A'))}`;

        parts.push(`<rect x="${bx + 1.5}" y="${ry + 43}" width="${bw - 3}" height="5" fill="${isSel ? '#0f766e' : '#2563eb'}"/>`);
        parts.push(`<text x="${isWide ? leftX : (bx + 4.5)}" y="${ry + 39}" fill="#1e293b" font-size="${isWide ? '8.2' : '6.4'}" font-weight="800" font-family="monospace">${esc(item.code)}${isWide ? ' • ' : ' '}${esc(item.rating)}</text>`);
        parts.push(`<text x="${bx + bw - (isWide ? 8 : 4.5)}" y="${ry + 39}" text-anchor="end" fill="#64748b" font-size="${isWide ? '6.8' : '5.5'}" font-weight="700" font-family="monospace">${esc(item.sub)}</text>`);

        // Blue pill TEST button
        const tbX = isWide ? (bx + bw - 74) : (bx + 10);
        const tbY = ry + 57;
        parts.push(`<rect x="${tbX - 1.5}" y="${tbY - 1.5}" width="25" height="14" rx="7" fill="#dbeafe" stroke="#93c5fd" stroke-width="0.7"/>`);
        parts.push(`<rect x="${tbX}" y="${tbY}" width="22" height="11" rx="5.5" fill="#2563eb" stroke="#1d4ed8" stroke-width="0.7"/>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 8}" text-anchor="middle" fill="#ffffff" font-size="7.2" font-weight="800">T</text>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 19.5}" text-anchor="middle" fill="#475569" font-size="5.5" font-family="monospace">TEST</text>`);

        // Official ABB F202/F204 series stamp + IEC waveform & [S] / AP-R / B badges
        const icoX = leftX;
        const icoY = ry + 61;
        if (isWide) {
          parts.push(`<text x="${icoX}" y="${ry + 57}" fill="#0369a1" font-size="6.6" font-weight="800" font-family="monospace">${esc(fModel)}</text>`);
          parts.push(`<rect x="${icoX}" y="${icoY + 3}" width="22" height="12" rx="1" fill="#ffffff" stroke="#64748b" stroke-width="0.75"/>`);
          parts.push(`<path d="M${icoX + 2.5} ${icoY + 9} Q${icoX + 5.5} ${icoY + 4.5} ${icoX + 8.5} ${icoY + 9} T${icoX + 15} ${icoY + 9}" fill="none" stroke="#1f2937" stroke-width="0.95"/>`);
          parts.push(`<path d="M${icoX + 15.5} ${icoY + 12.5} Q${icoX + 17.5} ${icoY + 8} ${icoX + 19.5} ${icoY + 12.5}" fill="none" stroke="#4b5563" stroke-width="0.85"/>`);
          if (isSel) {
            parts.push(`<rect x="${icoX + 25}" y="${icoY + 3}" width="12" height="12" rx="1" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.85"/>`);
            parts.push(`<text x="${icoX + 31}" y="${icoY + 11.5}" text-anchor="middle" fill="#0f766e" font-size="7.2" font-weight="800" font-family="monospace">S</text>`);
          } else if (isApr) {
            parts.push(`<rect x="${icoX + 25}" y="${icoY + 3}" width="24" height="12" rx="2" fill="#ecfdf5" stroke="#059669" stroke-width="0.8"/>`);
            parts.push(`<text x="${icoX + 37}" y="${icoY + 11.2}" text-anchor="middle" fill="#047857" font-size="5.8" font-weight="800" font-family="monospace">AP-R</text>`);
          } else if (isTypeB) {
            parts.push(`<rect x="${icoX + 25}" y="${icoY + 3}" width="14" height="12" rx="1" fill="#eff6ff" stroke="#1d4ed8" stroke-width="0.85"/>`);
            parts.push(`<text x="${icoX + 32}" y="${icoY + 11.5}" text-anchor="middle" fill="#1d4ed8" font-size="7.2" font-weight="800" font-family="monospace">B</text>`);
          }
          parts.push(`<text x="${icoX}" y="${ry + 90}" fill="#475569" font-size="6.8" font-family="monospace">400V~ • 10kA</text>`);
        } else {
          parts.push(`<text x="${leftX}" y="${ry + 88}" fill="#0369a1" font-size="6.0" font-weight="800" font-family="monospace">${esc(fModel)}</text>`);
          parts.push(`<text x="${leftX}" y="${ry + 99}" fill="#64748b" font-size="6.0" font-family="monospace">230V~</text>`);
        }

        // Subtle lower horizontal molded ridge line on RCD body
        parts.push(`<line x1="${bx + 2}" y1="${ry + 113}" x2="${bx + bw - 2}" y2="${ry + 113}" stroke="#cbd5e1" stroke-width="1"/>`);

        // Right-side charcoal-black toggle switch + red I-ON indicator
        const togW = isWide ? Math.round(MOD_W * 1.15) : MOD_W;
        const togX = bx + bw - togW - (isWide ? 4 : 0);
        parts.push(renderAbbToggle(togX, ry + 75, togW, 1, true));
      } else {
        // Authentic ABB System pro M compact® 1P / 1P+N (1M) / 2P / 3P / 4P MCB & Main Breaker
        const isMain = item.role === 'main';
        const isMulti = item.width >= 2 || poleCnt >= 2;
        const hasBlueStripe = isMain || isMulti;
        const defaultKa = isMain ? (Number(m.mainBreaker.ka) || 10) : 6;
        const kaNum = item.breakingStamp ? String(item.breakingStamp) : String(Math.round((Number(item.ka) || defaultKa) * 1000));
        const abbLbl = item.abbModel || '';
        const icuFail = item.icuOk === false;
        const kaBoxFill = icuFail ? '#fee2e2' : '#ffffff';
        const kaBoxStroke = icuFail ? '#dc2626' : '#64748b';
        const kaBoxSw = icuFail ? '1.1' : '0.65';
        const kaTxtFill = icuFail ? '#b91c1c' : '#1f2937';
        const kaBoxW = kaNum.length >= 5 ? 27 : 23;

        if (hasBlueStripe) {
          // Crisp horizontal blue accent stripe on Main & Multi-pole breakers
          parts.push(`<rect x="${bx + 1.5}" y="${ry + 43}" width="${bw - 3}" height="4.5" fill="${item.abbSeries === 'S750DR' ? '#0f766e' : '#2563eb'}"/>`);
          if (item.width <= 1.5) {
            const shortMainRating = String(item.rating || '').replace(/^1P\s*/i, '');
            parts.push(`<text x="${midX}" y="${ry + 39}" text-anchor="middle" fill="#1e293b" font-size="6.4" font-weight="800" font-family="monospace">${esc(item.code)} ${esc(shortMainRating)}</text>`);
            parts.push(`<rect x="${midX - kaBoxW / 2}" y="${ry + 53}" width="${kaBoxW}" height="9.5" fill="${kaBoxFill}" stroke="${kaBoxStroke}" stroke-width="${kaBoxSw}"/>`);
            parts.push(`<text x="${midX}" y="${ry + 60.2}" text-anchor="middle" fill="${kaTxtFill}" font-size="6.1" font-weight="700" font-family="monospace">${esc(kaNum)}</text>`);
          } else {
            const shortSub = abbLbl || (item.width <= 2 ? String(item.sub || '').split('•')[0].trim() : item.sub);
            parts.push(`<text x="${bx + 6}" y="${ry + 39}" fill="#1e293b" font-size="7.5" font-weight="800" font-family="monospace">${esc(item.code)} ${esc(item.rating)}</text>`);
            parts.push(`<text x="${bx + bw - 6}" y="${ry + 39}" text-anchor="end" fill="#475569" font-size="6.4" font-weight="700" font-family="monospace">${esc(shortSub)}</text>`);
            // Crisp IEC [6000] / [10000] / [25000] / [50000] breaking capacity box
            parts.push(`<rect x="${bx + 6}" y="${ry + 53}" width="${kaBoxW}" height="9.5" fill="${kaBoxFill}" stroke="${kaBoxStroke}" stroke-width="${kaBoxSw}"/>`);
            parts.push(`<text x="${bx + 6 + kaBoxW / 2}" y="${ry + 60.2}" text-anchor="middle" fill="${kaTxtFill}" font-size="6.3" font-weight="700" font-family="monospace">${esc(kaNum)}</text>`);
            parts.push(`<text x="${bx + bw - 6}" y="${ry + 60.2}" text-anchor="end" fill="#64748b" font-size="6.3" font-family="monospace">${poleCnt >= 3 ? '400V~' : '230V~'}</text>`);
          }
        } else {
          // Clean Crisp White ABB 1P / SN201 (1P+N in 1M) MCB
          parts.push(`<circle cx="${bx + bw - 6.5}" cy="${ry + 34.5}" r="2.2" fill="${item.accent}"/>`);
          parts.push(`<text x="${bx + 4}" y="${ry + 36.5}" fill="#64748b" font-size="6.1" font-weight="700" font-family="monospace">${esc(item.code)}</text>`);
          if (abbLbl) {
            parts.push(`<text x="${bx + 4}" y="${ry + 43.2}" fill="#0369a1" font-size="5.3" font-weight="800" font-family="monospace">${esc(abbLbl)}</text>`);
          }
          parts.push(`<text x="${bx + 4}" y="${ry + 52.5}" fill="#0f172a" font-size="9.6" font-weight="800" font-family="monospace">${esc(item.rating)}</text>`);
          // Authentic micro IEC [6000]/[10000]/[25000] + Class [3] print with clean spacing
          const smallKaW = kaNum.length >= 5 ? 24 : 21.5;
          parts.push(`<rect x="${bx + 3.5}" y="${ry + 55.5}" width="${smallKaW}" height="8.5" fill="${kaBoxFill}" stroke="${kaBoxStroke}" stroke-width="${kaBoxSw}"/>`);
          parts.push(`<text x="${bx + 3.5 + smallKaW / 2}" y="${ry + 62}" text-anchor="middle" fill="${kaTxtFill}" font-size="5.7" font-weight="700" font-family="monospace">${esc(kaNum)}</text>`);
          const clsX = bx + 3.5 + smallKaW + 2;
          parts.push(`<rect x="${clsX}" y="${ry + 55.5}" width="8" height="8.5" fill="#ffffff" stroke="#64748b" stroke-width="0.65"/>`);
          parts.push(`<text x="${clsX + 4}" y="${ry + 62}" text-anchor="middle" fill="#1f2937" font-size="5.9" font-weight="700" font-family="monospace">3</text>`);
        }

        // Molded horizontal ridge line right above toggle pocket
        parts.push(`<line x1="${bx + 2}" y1="${ry + 69}" x2="${bx + bw - 2}" y2="${ry + 69}" stroke="#cbd5e1" stroke-width="0.8"/>`);

        // Photorealistic Charcoal-Black Toggle Lever (+ linked tie-bar for multi-pole!) + Red I-ON window
        parts.push(renderAbbToggle(bx, ry + 75, bw, poleCnt, true));

        // Micro phase code on bottom edge of faceplate
        parts.push(`<text x="${midX}" y="${ry + 120}" text-anchor="middle" fill="#64748b" font-size="6.4" font-weight="700" font-family="monospace">${esc(item.compact1P1N ? '1P+N' : item.phase)}</text>`);
      }
      }

      // Short-Circuit Icu Violation Badge on upper-left corner of breaker face (clear of Field Done checkmark)
      if (item.icuOk === false) {
        const recKaTxt = `⚠${item.recommendedKa || 10}kA`;
        const badgeW = Math.min(bw - 4, Math.max(28, Math.round(recKaTxt.length * 5.8 + 4)));
        const badgeX = bx + 2;
        const badgeY = ry + 20.5;
        parts.push(`<g class="icu-warn-badge" pointer-events="none">`);
        parts.push(`<rect x="${badgeX}" y="${badgeY}" width="${badgeW}" height="10.5" rx="2.5" fill="#dc2626" stroke="#ffffff" stroke-width="0.8"/>`);
        parts.push(`<text x="${badgeX + badgeW / 2}" y="${badgeY + 7.6}" text-anchor="middle" fill="#ffffff" font-size="6.3" font-weight="800" font-family="monospace">${esc(recKaTxt)}</text>`);
        parts.push(`</g>`);
      }

      // Subtle non-intrusive green checkmark indicator on breaker body top-left in active Field Mode
      if (item.fieldDone && !forExport && ui.fieldMode) {
        const bcx = bx + 7.5;
        const bcy = ry + 9.5;
        parts.push(`<g class="field-done-badge" pointer-events="none">`);
        parts.push(`<circle cx="${bcx}" cy="${bcy}" r="5.2" fill="#16a34a" fill-opacity="0.92" stroke="#ffffff" stroke-width="1"/>`);
        parts.push(`<path d="M ${bcx - 2.3} ${bcy + 0.1} L ${bcx - 0.6} ${bcy + 1.9} L ${bcx + 2.5} ${bcy - 1.8}" fill="none" stroke="#ffffff" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`</g>`);
      }

      // Selection / hover overlay ring
      parts.push(`<rect class="hover-ring" x="${bx + 0.6}" y="${ry + 2.5}" width="${bw - 1.2}" height="${BREAKER_H - 6}" rx="2.2" fill="#3b82f6" opacity="0"/>`);
      parts.push(`</g>`);

      // Under-Rail Hebrew Sticker Strip (aligned 1:1 with module!)
      if (ui.panelShowLabels) {
        const ly = ry + BREAKER_H + WIRE_BOT_H + 3;
        const maxChars = item.width === 1 ? 7 : (item.width === 2 ? 11 : 22);
        const words = String(item.label || '').split(/\s+/);
        let line1 = '', line2 = '';
        words.forEach(w => {
          if ((line1 + ' ' + w).trim().length <= maxChars) line1 = (line1 + ' ' + w).trim();
          else line2 = (line2 + ' ' + w).trim();
        });
        if (!line1) line1 = trunc(item.label, maxChars);
        if (line2) line2 = trunc(line2, maxChars);

        const pFs = (typeof window !== 'undefined' && typeof window._sldFontScale === 'number' && isFinite(window._sldFontScale)) ? window._sldFontScale : 1;
        const compactRating = (item.width === 1 && item.role === 'main') ? String(item.rating || '').replace(/^1P\s*/i, '') : item.rating;
        const codeTitle = `${item.code} ${compactRating}`;
        const baseCodeFs = (item.width === 1 && codeTitle.length > 7) ? 6.0 : (item.width === 1 ? 6.6 : 8.2);
        const fsCode = (baseCodeFs * pFs).toFixed(2);
        const fsL1 = ((item.width === 1 ? 6.6 : (item.width === 2 ? 7.4 : 8.0)) * pFs).toFixed(2);
        const fsL2 = ((item.width === 1 ? 6.4 : (item.width === 2 ? 7.2 : 7.8)) * pFs).toFixed(2);
        const fsSingle = ((item.width === 1 ? 6.8 : (item.width === 2 ? 7.6 : 8.2)) * pFs).toFixed(2);
        parts.push(`<g class="svg-clickable" data-kind="${esc(item.kind)}" data-id="${esc(item.id || '')}" data-field-sticker-cid="${esc(item.kind === 'circuit' ? (item.id || '') : '')}" style="cursor:pointer;">`);
        parts.push(`<rect x="${bx + 1}" y="${ly}" width="${bw - 2}" height="${LABEL_H - 5}" rx="3" fill="${item.fieldDone ? '#f0fdf4' : '#ffffff'}" stroke="${item.fieldDone ? '#16a34a' : '#cbd5e1'}" stroke-width="${item.fieldDone ? '1.15' : '0.95'}"/>`);
        parts.push(`<rect x="${bx + 1}" y="${ly}" width="${bw - 2}" height="3.5" rx="1.2" fill="${item.accent}"/>`);
        parts.push(`<text x="${midX}" y="${ly + 13.5}" text-anchor="middle" fill="#0f172a" font-size="${fsCode}" font-weight="800" font-family="monospace">${esc(codeTitle)}</text>`);
        if (line2) {
          parts.push(`<text x="${midX}" y="${ly + 25}" text-anchor="middle" fill="#334155" font-size="${fsL1}" font-weight="600" direction="rtl">${esc(line1)}</text>`);
          parts.push(`<text x="${midX}" y="${ly + 36}" text-anchor="middle" fill="#475569" font-size="${fsL2}" direction="rtl">${esc(line2)}</text>`);
        } else {
          parts.push(`<text x="${midX}" y="${ly + 30}" text-anchor="middle" fill="#334155" font-size="${fsSingle}" font-weight="600" direction="rtl">${esc(line1)}</text>`);
        }
        if (item.fieldDone) {
          const scx = bx + 5.5;
          const scy = ly + 4.5;
          parts.push(`<circle cx="${scx}" cy="${scy}" r="5.5" fill="#16a34a" stroke="#ffffff" stroke-width="1"/>`);
          parts.push(`<text x="${scx}" y="${scy + 2.8}" text-anchor="middle" fill="#ffffff" font-size="8" font-weight="800">✓</text>`);
        }
        parts.push(`</g>`);
      }
    });

    // v165/v183/v193: Photorealistic 3D Insulated Comb Busbar (פס גישור פינים / מזלג)
    // Spans directly from RCD bottom L1/L2/L3 (skipping RCD N and any 2P MCB N pole cleanly), matching exact MCB phase colors!
    const combCfg = typeof getEffectiveCombBusbar === 'function' ? getEffectiveCombBusbar(m) : { enabled: false };
    let lastCombEndCol = -1;
    if (drawAutoWires && combCfg.enabled && row.items.length > 0) {
      // Build visual-column -> actual pole phase & neutral map for exact phase indicator alignment
      const colPoleMap = new Map();
      const phaseColorHex = { L1: '#854d0e', L2: '#ea580c', L3: '#1c1917', N: '#2563eb' };
      row.items.forEach(it => {
        const vc = layout.rtl ? (layout.cols - it.startSlot - it.width) : it.startSlot;
        const isNLast = (it.width === 4) || (it.width === 2 && (it.role === 'rcd' || it.role === 'rcbo' || it.role === 'spd' || it.role === 'main' || it.role === 'mcb' || it.role === 'relay'));
        for (let p = 0; p < it.width; p++) {
          const isN = isNLast && p === it.width - 1;
          const phKey = polePhaseKey(it, p, isN, is3PBoard);
          colPoleMap.set(vc + p, { isN, phKey });
        }
      });

      const mcbRuns = [];
      let curRun = null;
      row.items.forEach(it => {
        if (it.role === 'mcb' && !rcdCombCoveredMcbKeys.has(it.itemKey)) {
          const vc = layout.rtl ? (layout.cols - it.startSlot - it.width) : it.startSlot;
          const grpKey = it.rcdGroupId || '__direct__';
          if (!curRun) {
            curRun = { startCol: vc, endCol: vc + it.width, skipCol: -1, rcdGroupId: grpKey };
          } else if (curRun.rcdGroupId === grpKey && vc === curRun.endCol) {
            curRun.endCol = vc + it.width;
          } else if (curRun.rcdGroupId === grpKey && vc + it.width === curRun.startCol) {
            curRun.startCol = vc;
          } else {
            mcbRuns.push(curRun);
            curRun = { startCol: vc, endCol: vc + it.width, skipCol: -1, rcdGroupId: grpKey };
          }
        } else if (curRun) {
          mcbRuns.push(curRun);
          curRun = null;
        }
      });
      if (curRun) mcbRuns.push(curRun);

      const allCombRuns = [
        ...rcdCombRuns,
        ...mcbRuns.filter(run => (run.endCol - run.startCol) >= 2)
      ];

      const combPhaseCols = combCfg.poles === 1
        ? ['#854d0e']
        : (combCfg.poles === 4 ? ['#854d0e', '#ea580c', '#1c1917', '#2563eb'] : ['#854d0e', '#ea580c', '#1c1917']);

      allCombRuns.forEach(run => {
        lastCombEndCol = Math.max(lastCombEndCol, run.endCol);
        const spanMods = run.endCol - run.startCol;
        const barX = railX0 + run.startCol * MOD_W + 2;
        const barW = spanMods * MOD_W - 4;
        const barY = ry + BREAKER_H - 4;
        const barH = 10.5;
        const screwY = ry + 139.5;
        const skipCol = typeof run.skipCol === 'number' ? run.skipCol : -1;

        parts.push(`<g class="comb-busbar" pointer-events="none">`);
        // Copper pins or forks rising UP from bottom insulated shroud into each phase terminal screw (skips RCD N & any 2P MCB N pole!)
        for (let k = 0; k < spanMods; k++) {
          const col = run.startCol + k;
          const cInfo = colPoleMap.get(col);
          if (col === skipCol || (cInfo && cInfo.isN && combCfg.poles !== 4)) continue;
          const pinX = railX0 + col * MOD_W + MOD_W / 2;
          if (combCfg.type === 'fork') {
            parts.push(`<path d="M ${pinX - 3.6} ${barY + 0.5} L ${pinX - 3.6} ${screwY} L ${pinX - 1.6} ${screwY} L ${pinX - 1.6} ${screwY + 5.2} L ${pinX + 1.6} ${screwY + 5.2} L ${pinX + 1.6} ${screwY} L ${pinX + 3.6} ${screwY} L ${pinX + 3.6} ${barY + 0.5} Z" fill="#d97706" stroke="#92400e" stroke-width="0.6"/>`);
          } else {
            parts.push(`<rect x="${pinX - 2.2}" y="${screwY}" width="4.4" height="${(barY + 0.5) - screwY}" rx="0.9" fill="#d97706" stroke="#92400e" stroke-width="0.6"/>`);
            parts.push(`<rect x="${pinX - 1.1}" y="${screwY + 1}" width="1.2" height="${Math.max(2, barY - screwY - 1)}" fill="#fde68a" opacity="0.65"/>`);
          }
        }
        // Molded light-gray insulated polycarbonate shroud body seated along bottom terminals
        parts.push(`<rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="2" fill="#e2e8f0" stroke="#64748b" stroke-width="0.9"/>`);
        parts.push(`<line x1="${barX + 5}" y1="${barY + 1.5}" x2="${barX + barW - 5}" y2="${barY + 1.5}" stroke="#ffffff" stroke-width="1.2" opacity="0.85"/>`);
        // Dark-gray protective End Caps (מכסי קצה) on both ends
        parts.push(`<rect x="${barX - 1.5}" y="${barY - 0.5}" width="5.5" height="${barH + 1}" rx="1.4" fill="#64748b" stroke="#334155" stroke-width="0.65"/>`);
        parts.push(`<rect x="${barX + barW - 4}" y="${barY - 0.5}" width="5.5" height="${barH + 1}" rx="1.4" fill="#64748b" stroke="#334155" stroke-width="0.65"/>`);
        // Phase color indicators per module slot — matches ACTUAL MCB phase color, with recessed N clearance on Neutral poles!
        for (let k = 0; k < spanMods; k++) {
          const col = run.startCol + k;
          const dotX = railX0 + col * MOD_W + MOD_W / 2;
          const cInfo = colPoleMap.get(col);
          if (col === skipCol || (cInfo && cInfo.isN && combCfg.poles !== 4)) {
            parts.push(`<rect x="${dotX - 6}" y="${barY + 1.2}" width="12" height="${barH - 2.4}" rx="1.4" fill="#eff6ff" stroke="#2563eb" stroke-width="0.7" stroke-dasharray="1.5,1"/>`);
            parts.push(`<text x="${dotX}" y="${barY + 7.4}" text-anchor="middle" fill="#1d4ed8" font-size="6.2" font-weight="800" font-family="monospace">N</text>`);
            continue;
          }
          const phaseIdx = (skipCol >= 0 && col > skipCol) ? (k - 1) : k;
          const pCol = (cInfo && phaseColorHex[cInfo.phKey]) ? phaseColorHex[cInfo.phKey] : combPhaseCols[phaseIdx % combPhaseCols.length];
          parts.push(`<rect x="${dotX - 4.5}" y="${barY + 3.2}" width="9" height="3.8" rx="1" fill="${pCol}" opacity="0.88"/>`);
        }
        // Subtle laser-etched spec badge (centered over child MCB segment when RCD N pole is skipped, so N notch stays 100% visible)
        const badgeStartX = skipCol >= 0 ? (railX0 + (skipCol + 1) * MOD_W + 2) : barX;
        const badgeAvailW = (barX + barW) - badgeStartX;
        if (badgeAvailW >= 82) {
          const tagW = Math.min(68, badgeAvailW - 10);
          const tagX = badgeStartX + (badgeAvailW - tagW) / 2;
          parts.push(`<rect x="${tagX}" y="${barY + 1.4}" width="${tagW}" height="7.6" rx="1.5" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.5"/>`);
          parts.push(`<text x="${tagX + tagW / 2}" y="${barY + 7.1}" text-anchor="middle" fill="#1e293b" font-size="5.6" font-weight="800" font-family="monospace">${combCfg.poles}P ${combCfg.amps}A ${combCfg.type === 'fork' ? 'FORK' : 'PIN'}</text>`);
        }
        parts.push(`</g>`);
      });
    }

    // Open Hager Volta DIN Rail Vacant Slots + Authentic Yellow Safety Caps (ONLY on up to 2 spare slots right next to an active Comb Busbar!)
    for (let s = 0; s < layout.cols; s++) {
      if (occupied[s]) continue;
      const visualCol = layout.rtl ? (layout.cols - 1 - s) : s;
      const sx = railX0 + visualCol * MOD_W;
      parts.push(`<g class="panel-spare-slot" data-panel-add="1" style="cursor:pointer;">`);
      // Clean subtle interactive hit area over the open metallic DIN rail
      parts.push(`<rect x="${sx + 1.5}" y="${ry + 28}" width="${MOD_W - 3}" height="106" rx="2" fill="#ffffff" fill-opacity="0.12" stroke="#cbd5e1" stroke-opacity="0.65" stroke-width="0.6" stroke-dasharray="2.5,2.5"/>`);
      parts.push(`<text x="${sx + MOD_W / 2}" y="${ry + 73}" text-anchor="middle" fill="#94a3b8" font-size="12.5" font-weight="600">+</text>`);
      parts.push(`<text x="${sx + MOD_W / 2}" y="${ry + 86}" text-anchor="middle" fill="#94a3b8" font-size="7">פנוי</text>`);
      // v193: Authentic Hager yellow comb-busbar touch-protection cap ONLY immediately after an active Comb Busbar (NEVER next to -XD1 or on rows without a Comb Busbar!)
      if (drawAutoWires && lastCombEndCol > 0 && visualCol >= lastCombEndCol && visualCol < lastCombEndCol + 2) {
        const capMidX = sx + MOD_W / 2;
        parts.push(`<g filter="url(#railShadow)">`);
        parts.push(`<rect x="${sx + 4}" y="${ry + 126}" width="${MOD_W - 8}" height="16" rx="2.2" fill="url(#qcYellow)" stroke="#a16207" stroke-width="0.8"/>`);
        parts.push(`<line x1="${sx + 6}" y1="${ry + 128}" x2="${sx + MOD_W - 6}" y2="${ry + 128}" stroke="#fef9c3" stroke-opacity="0.85" stroke-width="1"/>`);
        parts.push(`<path d="M ${capMidX + 1.2} ${ry + 130} L ${capMidX - 2.4} ${ry + 135} L ${capMidX + 0.2} ${ry + 135} L ${capMidX - 1.2} ${ry + 140} L ${capMidX + 2.4} ${ry + 134.5} L ${capMidX - 0.1} ${ry + 134.5} Z" fill="#713f12"/>`);
        parts.push(`</g>`);
      }
      parts.push(`</g>`);
      if (ui.panelShowLabels) {
        const ly = ry + BREAKER_H + WIRE_BOT_H + 3;
        parts.push(`<rect x="${sx + 1.2}" y="${ly}" width="${MOD_W - 2.4}" height="${LABEL_H - 5}" rx="3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.75" stroke-dasharray="2,2"/>`);
        parts.push(`<text x="${sx + MOD_W / 2}" y="${ly + 24}" text-anchor="middle" fill="#94a3b8" font-size="7.2">רזרבה</text>`);
      }
    }
  });

  // 2b. v196: Right-Duct Zip-Tied Blue Neutral Harness (צמת אפסים עם אזיקונים) when 4+ Neutral bars exist — ZERO overflow!
  if (useNeutralHarness && neutralHarnessTaps.length > 0) {
    const nHarnessX = railX0 + railW + 22;
    const nTopBusY = lastCarrierBotY + 12;
    const maxTapY = Math.max(...neutralHarnessTaps.map(t => t.nY));
    const hRad = 8;

    // Group tapped Neutral bars by their carrier row (usually row 0, or row 0 + row 1 on huge 16+ bar panels)
    const barsByRow = new Map();
    neutralHarnessTaps.forEach(({ barInfo }) => {
      const rKey = barInfo.rowIdx || 0;
      if (!barsByRow.has(rKey)) barsByRow.set(rKey, new Map());
      barsByRow.get(rKey).set(barInfo.idx, barInfo);
    });

    const topMostRowBusY = Math.min(
      nTopBusY,
      ...Array.from(barsByRow.keys()).map(rKey => (rKey === nBarRowCount - 1 ? nTopBusY : (topCarrierY + rKey * nBarRowH + 31.5)))
    );

    parts.push(`<g filter="url(#wireShadow)">`);
    // Vertical right-duct Neutral harness jacket + inner blue strands
    const vPath = `M ${nHarnessX} ${maxTapY} L ${nHarnessX} ${topMostRowBusY}`;
    parts.push(`<path d="${vPath}" fill="none" stroke="#1e3a8a" stroke-width="9.5" stroke-linecap="round"/>`);
    [-2.4, 0, 2.4].forEach(off => {
      parts.push(renderPhaseWire(`M ${nHarnessX + off} ${maxTapY} L ${nHarnessX + off} ${topMostRowBusY}`, 'N', 1.4, false));
    });

    // Horizontal top Neutral harness per carrier row + clean peel-outs into every -XN block
    barsByRow.forEach((barMap, rKey) => {
      const rowBars = Array.from(barMap.values());
      const minMidX = Math.min(...rowBars.map(b => b.midX));
      const rowBusY = rKey === nBarRowCount - 1 ? nTopBusY : (topCarrierY + rKey * nBarRowH + 31.5);
      const hPath = `M ${nHarnessX} ${rowBusY + hRad} C ${nHarnessX} ${rowBusY + hRad * 0.35}, ${nHarnessX - hRad * 0.35} ${rowBusY}, ${nHarnessX - hRad} ${rowBusY} L ${minMidX} ${rowBusY}`;
      parts.push(`<path d="${hPath}" fill="none" stroke="#1e3a8a" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/>`);
      [-1.7, 0, 1.7].forEach(off => {
        const sPath = `M ${nHarnessX + off} ${rowBusY + hRad} C ${nHarnessX + off} ${rowBusY + off + hRad * 0.35}, ${nHarnessX + off - hRad * 0.35} ${rowBusY + off}, ${nHarnessX + off - hRad} ${rowBusY + off} L ${minMidX} ${rowBusY + off}`;
        parts.push(renderPhaseWire(sPath, 'N', 1.25, false));
      });
      // Peel-out blue lead straight UP into each Neutral block's push-in port
      rowBars.forEach(b => {
        parts.push(renderPhaseWire(`M ${b.midX} ${rowBusY - 2} L ${b.midX} ${b.portY}`, 'N', 2.0, true));
      });
      // Black nylon zip-ties along horizontal top Neutral harness
      for (let zx = minMidX + 26; zx < nHarnessX - 18; zx += 48) {
        parts.push(`<rect x="${zx}" y="${rowBusY - 5.0}" width="2.8" height="10.0" rx="0.9" fill="#0f172a" stroke="#475569" stroke-width="0.35"/>`);
      }
    });

    // Black nylon zip-ties along vertical right-duct Neutral harness
    for (let zy = topMostRowBusY + 22; zy < maxTapY - 14; zy += 36) {
      parts.push(`<rect x="${nHarnessX - 6.0}" y="${zy}" width="12.0" height="3.0" rx="0.9" fill="#0f172a" stroke="#475569" stroke-width="0.35"/>`);
    }

    // Crisp N×count badge near top-right elbow
    const nBadgeTxt = `N×${nBarCount}`;
    parts.push(`<rect x="${nHarnessX - 15}" y="${topMostRowBusY - 16}" width="30" height="11" rx="2.5" fill="#1e3a8a" stroke="#93c5fd" stroke-width="0.6"/>`);
    parts.push(`<text x="${nHarnessX}" y="${topMostRowBusY - 8.2}" text-anchor="middle" fill="#ffffff" font-size="6.8" font-weight="800" font-family="monospace">${nBadgeTxt}</text>`);
    parts.push(`</g>`);
  }

  // 2c. v225: Clean Automatic Electrical Panel Wiring Engine (js/wiring.js)
  if (showWires && typeof renderPanelAutoWiringSVG === 'function') {
    const posByKey = new Map();
    layout.rows.forEach((rObj, rIdx) => {
      const vRow = (layout.rows.length - 1) - rIdx;
      const rTopY = HEADER_H + TOP_N_H + vRow * ROW_TOTAL_H;
      const rRy = rTopY + WIRE_TOP_H;
      (rObj.items || []).forEach(it => {
        const vc = layout.rtl ? (layout.cols - it.startSlot - it.width) : it.startSlot;
        posByKey.set(it.itemKey, { bx: railX0 + vc * MOD_W, bw: it.width * MOD_W, ry: rRy, rTopY, rIdx, item: it });
      });
    });

    // Map RCD id / 'main' -> top Neutral Bar terminal position { x, midX, portY }
    const nBarCenterByKey = new Map();
    (termSpec.neutralBars || []).forEach(nb => {
      const np = neutralBarPos.get(nb.code);
      if (!np) return;
      const info = { x: np.x, midX: np.midX, portY: np.portY };
      if (nb.role === 'main-n') nBarCenterByKey.set('main', info);
      else if (nb.rcdId) nBarCenterByKey.set(nb.rcdId, info);
    });

    parts.push(renderPanelAutoWiringSVG(layout, {
      posByKey,
      railX0,
      railW,
      MOD_W,
      BREAKER_H,
      HEADER_H,
      TOP_N_H,
      nBarCenterByKey
    }));
  }

  // 3. Photorealistic Bottom Hager QuickConnect Green-Yellow PE Earth Bar (-XPE) + Curved PE Trunk
  if (showWires && BOT_PE_H > 0) {
    const tbTop = HEADER_H + TOP_N_H + layout.rows.length * ROW_TOTAL_H + 6;
    const peBar = termSpec.earthBar;
    const barY = tbTop + 16;
    const barH = 27;
    const peW = Math.min(railW, Math.max(260, Math.round(railW * 0.86)));
    const peX = railX0 + Math.round((railW - peW) / 2);
    const pillW = 86;
    const pillX = peX + peW - pillW - 8;
    const portsStart = peX + 14;
    const portsEnd = pillX - 10;
    const availW = Math.max(40, portsEnd - portsStart);
    const drawCount = Math.max(6, Math.min(peBar.terminals, Math.floor(availW / 14)));
    const stepX = drawCount > 1 ? Math.min(18, (availW - 8) / (drawCount - 1)) : 0;

    parts.push(`<g><title>פס הארקה ראשי QuickConnect (-XPE) — משותף לכל הלוח (${peBar.terminals} הדקים)</title>`);
    // Molded light-gray bottom carrier rail
    parts.push(`<rect x="${railX0 - 4}" y="${barY + 6}" width="${railW + 8}" height="14" rx="2" fill="url(#hagerBusbar)" stroke="#94a3b8" stroke-width="0.8" filter="url(#railShadow)"/>`);

    // v175/v176: Direct incoming main PE conductor into Port 0 + individual vertical PE wires rising UP to circuits ("למעגלים") — NO redundant horizontal PE bar!
    parts.push(`<g filter="url(#wireShadow)">`);
    const bottomRowY0 = HEADER_H + TOP_N_H + (layout.rows.length - 1) * ROW_TOTAL_H;
    const peInY = bottomRowY0 + WIRE_TOP_H + BREAKER_H + 29;
    const peDuctX = railX0 - 2;
    const firstPortX = portsStart + 4;
    const rPe = 7;
    const mainPePath = `M ${railX0 - 12} ${peInY} L ${peDuctX - rPe} ${peInY} C ${peDuctX - rPe * 0.3} ${peInY}, ${peDuctX} ${peInY + rPe * 0.3}, ${peDuctX} ${peInY + rPe} L ${peDuctX} ${tbTop + 3 - rPe} C ${peDuctX} ${tbTop + 3 - rPe * 0.3}, ${peDuctX + rPe * 0.3} ${tbTop + 3}, ${peDuctX + rPe} ${tbTop + 3} L ${firstPortX - rPe} ${tbTop + 3} C ${firstPortX - rPe * 0.3} ${tbTop + 3}, ${firstPortX} ${tbTop + 3 + rPe * 0.3}, ${firstPortX} ${tbTop + 3 + rPe} L ${firstPortX} ${barY + 2}`;
    parts.push(renderPeWire(mainPePath, 4.4));
    const activePeCount = Math.min(drawCount - 1, state.circuits.filter(c => c.device !== 'Reserve').length);
    for (let i = 1; i <= activePeCount; i++) {
      const sx = portsStart + 4 + i * stepX;
      parts.push(renderPeWire(`M ${sx} ${barY + 2} L ${sx} ${tbTop - 2}`, 2.6));
      parts.push(`<polygon points="${sx},${tbTop - 5.5} ${sx - 2.6},${tbTop - 1} ${sx + 2.6},${tbTop - 1}" fill="#15803d" opacity="0.78"/>`);
    }
    parts.push(`</g>`);

    // 3D Molded Hager QuickConnect Green-Yellow Block with realistic cast drop shadow
    parts.push(`<g filter="url(#breakerShadow)">`);
    parts.push(`<rect x="${peX}" y="${barY}" width="${peW}" height="${barH}" rx="3.5" fill="url(#qcGreen)" stroke="#14532d" stroke-width="0.9"/>`);
    // Top vivid yellow QuickConnect push-in release strip
    parts.push(`<rect x="${peX + 2}" y="${barY + 1.5}" width="${peW - 4}" height="10.5" rx="2" fill="url(#qcYellow)" stroke="#a16207" stroke-width="0.65"/>`);
    parts.push(`<line x1="${peX + 4}" y1="${barY + 2.8}" x2="${peX + peW - 4}" y2="${barY + 2.8}" stroke="#fef9c3" stroke-opacity="0.75" stroke-width="1"/>`);
    // Subtle modular segment joints along the PE bar (like Hager 3-block PE bar in photo!)
    for (let seg = 1; seg <= 2; seg++) {
      const segX = peX + Math.round((peW - pillW - 14) * (seg / 3));
      parts.push(`<line x1="${segX}" y1="${barY + 1}" x2="${segX}" y2="${barY + barH - 1}" stroke="#14532d" stroke-opacity="0.45" stroke-width="1.2"/>`);
    }

    // Individual QuickConnect push-in slots + recessed metallic clamp screws
    for (let i = 0; i < drawCount; i++) {
      const sx = portsStart + 4 + i * stepX;
      parts.push(`<rect x="${sx - 2.2}" y="${barY + 3.8}" width="4.4" height="6.2" rx="1" fill="#fef9c3" stroke="#a16207" stroke-width="0.55"/>`);
      parts.push(`<rect x="${sx - 1.0}" y="${barY + 5.6}" width="2.0" height="2.6" rx="0.4" fill="#713f12"/>`);
      parts.push(`<circle cx="${sx}" cy="${barY + 19.5}" r="3.1" fill="url(#screwWell)"/>`);
      parts.push(`<circle cx="${sx}" cy="${barY + 19.5}" r="1.8" fill="url(#screwHead)"/>`);
    }

    // Crisp -XPE • הארקה badge on right side
    parts.push(`<rect x="${pillX}" y="${barY + 5.5}" width="${pillW}" height="16" rx="3" fill="#ffffff" stroke="#15803d" stroke-width="0.9"/>`);
    parts.push(`<text x="${pillX + pillW / 2}" y="${barY + 16.2}" text-anchor="middle" fill="#15803d" font-size="7.8" font-weight="800">&#x2066;-XPE&#x2069; • הארקה</text>`);
    parts.push(`</g>`);
    parts.push(`</g>`);
  }

  // Bottom Cabinet Engineering Footer Strip (ISO 7200 + SI 61439 Thermal — responsive to 12M narrow cabinets)
  const thP = (analysis && analysis.thermal) || calculatePanelThermal(analysis ? analysis.maxPhaseDemand : 0, analysis ? analysis.totalKw : 0);
  const fy = svgH - 11;
  const isNarrowCab = railW < 560;
  const fSize = isNarrowCab ? 8.2 : 9.5;
  const rightFooterTxt = isNarrowCab
    ? `&#x2066;ΔP=${thP.totalWatts.toFixed(0)}W/${thP.maxWatts}W&#x2069; • פסי אפס: &#x2066;${termSpec.neutralBars.length}&#x2069; • מומלץ: &#x2066;${layout.recSize}M&#x2069;`
    : `מתכנן: ${esc(m.designer || '—')} • מהדורה &#x2066;${esc(m.rev)}&#x2069; • &#x2066;${esc(m.date)}&#x2069; • פיזור חום &#x2066;ΔP=${thP.totalWatts.toFixed(1)}W/${thP.maxWatts}W&#x2069; • פסי אפס: &#x2066;${termSpec.neutralBars.length}&#x2069; • מומלץ: &#x2066;${layout.recSize}M&#x2069;`;
  const leftFooterTxt = isNarrowCab ? 'RazCAD • SI 61439' : 'RazCAD • IEC 81346 / SI 61439 • Sheet 1/1';
  parts.push(`<text x="${railX0 + railW}" y="${fy}" text-anchor="start" direction="rtl" unicode-bidi="isolate" fill="#475569" font-size="${fSize}">${rightFooterTxt}</text>`);
  parts.push(`<text x="${railX0}" y="${fy}" text-anchor="start" fill="#475569" font-size="${fSize}" font-family="monospace">${leftFooterTxt}</text>`);
  parts.push(`</svg>`);
  return parts.join('');
}

function renderPanelView(analysis) {
  const an = analysis || analyzePanel();
  const layout = buildPanelDinLayout(an);
  if (typeof renderPanel3D === 'function' && typeof panel3dState !== 'undefined' && panel3dState.active) {
    renderPanel3D(true);
  }

  // Update nav tab badge
  const navPanelBadge = document.getElementById('nav-panel-badge');
  if (navPanelBadge) {
    if (state.circuits.length > 0 || state.rcdGroups.length > 0) {
      navPanelBadge.textContent = `${layout.usedModules}/${layout.totalSlots}M`;
      navPanelBadge.classList.remove('hidden');
    } else {
      navPanelBadge.classList.add('hidden');
    }
  }

  const statsEl = document.getElementById('panel-status-stats');
  const svgHost = document.getElementById('panel-din-svg-host');
  if (!svgHost) return;

  const m = state.meta;
  const mb = m.mainBreaker;
  const sysTxt = m.systemType === '3P' ? `3×${mb.amps}A` : `1×${mb.amps}A`;
  const spareOk = layout.sparePct >= 20;
  const th = an.thermal || calculatePanelThermal(an.maxPhaseDemand, an.totalKw);
  const thColor = th.severity === 'error' ? 'var(--error)' : (th.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
  const termSpec = buildPanelTerminalBarsSpec();
  const prog = typeof computeFieldProgress === 'function' ? computeFieldProgress() : { circDone: 0, circTotal: 0 };
  const fieldStatHtml = (ui.fieldMode || prog.circDone > 0)
    ? `<span>בוצעו בשטח: <strong class="font-mono ltr-num" style="color:var(--success);">${prog.circDone}/${prog.circTotal} ✓</strong></span>`
    : '';
  const sc = layout.sc || (typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null);
  const scStatHtml = sc
    ? (sc.icuFailCount > 0
      ? `<span style="color:#dc2626; font-weight:700;">Ik בלוח: <strong class="font-mono ltr-num" style="color:#dc2626;">${sc.busMaxIkKa.toFixed(1)}kA</strong> • ⚠ ${sc.icuFailCount} חריגות Icu</span>`
      : `<span>Ik בלוח: <strong class="font-mono ltr-num" style="color:var(--success);">${sc.busMaxIkKa.toFixed(1)}kA ✓</strong></span>`)
    : '';

  if (statsEl) {
    statsEl.innerHTML = `
      <span>מודולים: <strong class="font-mono ltr-num">${layout.usedModules}/${layout.totalSlots}M (${layout.fillPct}%)</strong></span>
      <span>רזרבה: <strong class="font-mono ltr-num" style="color:${spareOk ? 'var(--success)' : 'var(--warning)'};">${layout.spareModules}M (${layout.sparePct}%) ${spareOk ? '✓' : '⚠'}</strong></span>
      ${scStatHtml}
      ${fieldStatHtml}
      <span class="desk-only">פסי אפס: <strong class="font-mono ltr-num text-[var(--primary)]">${termSpec.neutralBars.length}</strong></span>
      <span class="desk-only">פיזור חום (61439): <strong class="font-mono ltr-num" style="color:${thColor};">${th.totalWatts.toFixed(1)}W/${th.maxWatts}W ${th.ok ? '✓' : '✕'}</strong></span>
      <span class="desk-only">הזנה: <strong class="font-mono ltr-num">${esc(sysTxt)} • ${an.maxPhaseDemand.toFixed(1)}A</strong></span>
    `;
  }

  // Render interactive DIN rail front view SVG
  const prevW = lastPanelSvgW, prevH = lastPanelSvgH;
  svgHost.innerHTML = generatePanelDinSVG(layout, an, false);
  svgHost.querySelectorAll('.svg-clickable').forEach(el => {
    el.addEventListener('click', (e) => {
      if (panelDragMoved) return;
      e.stopPropagation();
      const fieldStickerCid = el.getAttribute('data-field-sticker-cid') || '';
      if (ui.fieldMode && fieldStickerCid) {
        const target = state.circuits.find(c => c.id === fieldStickerCid);
        if (target) {
          const nextDone = !target.fieldDone;
          const circName = target.name || 'מעגל';
          commitChange(() => {
            const c = state.circuits.find(x => x.id === fieldStickerCid);
            if (c) c.fieldDone = nextDone;
          });
          showToast(nextDone ? `✓ ${circName} סומן כבוצע בשטח` : `בוטל סימון ביצוע`);
          return;
        }
      }
      const pKind = el.getAttribute('data-kind');
      const pId = el.getAttribute('data-id') || null;
      const pDinKey = el.getAttribute('data-din-key') || '';
      if (typeof handleSimulationClick === 'function' && handleSimulationClick(pKind, pId, pDinKey)) return;
      ui.selectedDinKey = pDinKey;
      selectEntity(pKind, pId, true);
    });
  });
  if (typeof applySimToSvgHost === 'function') applySimToSvgHost('#panel-din-svg-host');
  svgHost.querySelectorAll('.panel-spare-slot').forEach(el => {
    el.addEventListener('click', (e) => {
      if (panelDragMoved) return;
      e.stopPropagation();
      openSmartCircuitModal();
    });
  });

  // Sync toolbar controls
  const syncVal = (id, val, isChk) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isChk) el.checked = Boolean(val);
    else if (document.activeElement !== el) el.value = String(val ?? '');
  };
  syncVal('inp-panel-cols', ui.panelCols, false);
  syncVal('inp-panel-rows', ui.panelRows, false);
  syncVal('chk-panel-labels', ui.panelShowLabels, true);
  syncVal('chk-panel-wires', ui.panelShowWires !== false, true);

  if (ui.view === 'panel' && (prevW !== lastPanelSvgW || prevH !== lastPanelSvgH)) {
    setTimeout(refreshPanelForViewport, 20);
  } else {
    applyPanelTransform();
  }
}

// Priority 3: Manual DIN Module Reordering (visually aware of RTL / LTR flow direction)
function resolveSelectedDinKey(layout) {
  if (ui.selectedDinKey && layout.items.some(i => i.itemKey === ui.selectedDinKey)) return ui.selectedDinKey;
  if (!ui.selection) return '';
  if (ui.selection.kind === 'circuit' && ui.selection.id) return `c:${ui.selection.id}`;
  if (ui.selection.kind === 'rcd' && ui.selection.id) return `rcd:${ui.selection.id}`;
  if (ui.selection.kind === 'control' && ui.selection.id) return `cm:${ui.selection.id}`;
  if (ui.selection.kind === 'main-rcd') return 'main-rcd';
  if (ui.selection.kind === 'panel') return 'main';
  return '';
}

function moveSelectedDinItem(visualDelta) {
  const an = analyzePanel();
  const layout = buildPanelDinLayout(an);
  const key = resolveSelectedDinKey(layout);
  if (!key) {
    showToast('בחר קודם רכיב בלוח ה-DIN כדי להזיז אותו');
    return;
  }
  const keys = layout.items.map(i => i.itemKey);
  const idx = keys.indexOf(key);
  if (idx < 0) return;
  // In RTL flow, slot 0 is on the right -> moving visually RIGHT (+1) means decreasing index (-1)
  const idxDelta = layout.rtl ? -visualDelta : visualDelta;
  const targetIdx = idx + idxDelta;
  if (targetIdx < 0 || targetIdx >= keys.length) {
    showToast(visualDelta > 0 ? 'הרכיב כבר בקצה הימני של הלוח' : 'הרכיב כבר בקצה השמאלי של הלוח');
    return;
  }
  ui.selectedDinKey = key;
  commitChange(() => {
    const next = [...keys];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    state.dinOrder = next;
  });
}

function resetDinOrder() {
  if (!Array.isArray(state.dinOrder) || state.dinOrder.length === 0) {
    showToast('הלוח כבר מסודר בסדר האוטומטי התקני');
    return;
  }
  commitChange(() => {
    state.dinOrder = [];
  });
  showToast('סדר המודולים בלוח אופס לסידור אוטומטי לפי קבוצות פחת');
}

function printPanelLabels() {
  setPrintPageOrientation('landscape');
  const an = analyzePanel();
  const layout = buildPanelDinLayout(an);
  const m = state.meta;
  const sysTxt = m.systemType === '3P' ? `3×${m.mainBreaker.amps}A` : `1×${m.mainBreaker.amps}A`;
  const MOD_MM = 17.5; // True physical 1:1 DIN module width (IEC 60715 / ABB / Hager / Schneider)
  const MAX_STRIP_MODS = 15; // 15 × 17.5mm = 262.5mm — fits cleanly on A4 landscape (277mm usable width)

  const renderCellHtml = (cell) => {
    if (cell.type === 'spare') {
      return `<div style="width:${MOD_MM.toFixed(1)}mm; min-height:22mm; border:0.3mm dashed #cbd5e1; box-sizing:border-box; display:flex; align-items:center; justify-content:center; font-size:6.5pt; color:#94a3b8;">פנוי</div>`;
    }
    const item = cell.item;
    return `
      <div style="width:${(item.width * MOD_MM).toFixed(1)}mm; min-height:22mm; border:0.4mm solid #334155; border-top:2.2mm solid ${item.accent}; box-sizing:border-box; padding:1.2mm 0.8mm; display:flex; flex-direction:column; justify-content:space-between; align-items:center; text-align:center; background:#fff; overflow:hidden;">
        <div style="font-family:monospace; font-size:8pt; font-weight:800; color:#0f172a; line-height:1.1;">${esc(item.code)}</div>
        <div style="font-size:${(7.5 * ((typeof window !== 'undefined' && typeof window._sldFontScale === 'number' && isFinite(window._sldFontScale)) ? window._sldFontScale : 1)).toFixed(1)}pt; font-weight:700; color:#1e293b; line-height:1.15; word-break:break-word;">${esc(item.label)}</div>
        <div style="font-family:monospace; font-size:6.8pt; color:#475569;">${esc(item.rating)} ${item.phase !== 'SPD' ? esc(item.phase) : ''}</div>
      </div>
    `;
  };

  const rowsHtml = layout.rows.map((row, rIdx) => {
    const orderedItems = (layout.rtl ? [...row.items].reverse() : [...row.items]).map(item => ({ type: 'item', width: item.width, item }));
    const usedW = row.items.reduce((s, i) => s + i.width, 0);
    const spareCells = Array.from({ length: Math.max(0, layout.cols - usedW) }).map(() => ({ type: 'spare', width: 1 }));
    const visualCells = layout.rtl ? [...spareCells, ...orderedItems] : [...orderedItems, ...spareCells];

    // Split wide rows (>15M such as 18M/24M) cleanly into balanced 1:1 strips without ever cutting a breaker in half
    const strips = [];
    if (layout.cols <= MAX_STRIP_MODS) {
      strips.push({ cells: visualCells, mods: layout.cols, startM: 1, endM: layout.cols });
    } else {
      const targetMax = Math.min(MAX_STRIP_MODS, Math.ceil(layout.cols / Math.ceil(layout.cols / MAX_STRIP_MODS)));
      let cur = [];
      let curMods = 0;
      let cursorM = 1;
      visualCells.forEach((cell) => {
        if (cur.length > 0 && (curMods + cell.width > MAX_STRIP_MODS || (curMods >= targetMax && curMods + cell.width > targetMax))) {
          strips.push({ cells: cur, mods: curMods, startM: cursorM, endM: cursorM + curMods - 1 });
          cursorM += curMods;
          cur = [];
          curMods = 0;
        }
        cur.push(cell);
        curMods += cell.width;
      });
      if (cur.length > 0) {
        strips.push({ cells: cur, mods: curMods, startM: cursorM, endM: cursorM + curMods - 1 });
      }
    }

    return strips.map((st, sIdx) => {
      const partLbl = strips.length > 1 ? ` — חלק ${sIdx + 1}/${strips.length} (מודולים ${st.startM}–${st.endM} משמאל לימין)` : '';
      const joinHint = strips.length > 1 ? ' • ✂ הדבקה צמודה 1:1' : '';
      return `
        <div style="margin-bottom:6mm; page-break-inside:avoid;">
          <div style="font-size:8.8pt; font-weight:700; margin-bottom:1.6mm; color:#334155;">✂ שורה ${rIdx + 1}${partLbl} (${st.mods} מודולים × ${MOD_MM} מ״מ = ${(st.mods * MOD_MM).toFixed(1)} מ״מ${joinHint})</div>
          <div style="display:flex; flex-direction:row; direction:ltr; border:0.5mm dashed #64748b; padding:0.8mm; width:fit-content; background:#fff;">${st.cells.map(renderCellHtml).join('')}</div>
        </div>
      `;
    }).join('');
  }).join('');

  // Physical 50mm calibration ruler so the electrician verifies 100% (unscaled) print output
  const rulerHtml = `
    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:1mm;">
      <div style="font-size:7pt; color:#475569; font-weight:700;">סרגל כיול 1:1 — מדוד 50 מ״מ (הדפס ב-100% ללא הקטנה)</div>
      <div style="width:50mm; height:4.5mm; border:0.35mm solid #0f172a; box-sizing:border-box; display:flex; direction:ltr; background:#fff;">
        <div style="width:10mm; height:100%; background:#0f172a;"></div>
        <div style="width:10mm; height:100%; background:#fff;"></div>
        <div style="width:10mm; height:100%; background:#0f172a;"></div>
        <div style="width:10mm; height:100%; background:#fff;"></div>
        <div style="width:10mm; height:100%; background:#0f172a;"></div>
      </div>
      <div style="width:50mm; display:flex; justify-content:space-between; font-family:monospace; font-size:6pt; color:#334155; direction:ltr;">
        <span>0</span><span>10</span><span>20</span><span>30</span><span>40</span><span>50mm</span>
      </div>
    </div>
  `;

  const host = document.getElementById('print-sheet-host');
  host.innerHTML = `
    <div class="print-page" style="direction:rtl; padding:4mm;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f172a; padding-bottom:3mm; margin-bottom:5mm; gap:6mm;">
        <div>
          <div style="font-size:13.5pt; font-weight:800;">מדבקות סימון לוח חשמל 1:1 (17.5 מ״מ למודול) — ${esc(m.panelName)}</div>
          <div style="font-size:9pt; color:#475569;">פרויקט: ${esc(m.projectName)} • הזנה: ${esc(sysTxt)} (${esc(m.earthing)}) • ${esc(m.date)} • ${layout.usedModules}/${layout.totalSlots} מודולים</div>
        </div>
        ${rulerHtml}
      </div>
      ${rowsHtml}
    </div>
    <div class="print-page">
      ${generatePanelDinSVG(layout, an, true)}
    </div>
  `;
  setTimeout(() => window.print(), 70);
}

// v202: EPLAN-Grade Automatic Wire Numbering (From-To Wire List) & Terminal Strip Schedule (-X1)
function generateEplanWireAndTerminalData() {
  const m = state.meta || {};
  const is3P = m.systemType === '3P';
  const mainAmps = Number((m.mainBreaker && m.mainBreaker.amps) || 40);
  const mainSec = mainAmps >= 80 ? '16mm²' : (mainAmps >= 50 ? '10mm²' : '6mm²');
  const layout = typeof buildPanelDinLayout === 'function' ? buildPanelDinLayout() : { items: [] };
  const allItems = layout.items || [];
  const itemByKey = new Map(allItems.map(it => [it.itemKey, it]));

  const wires = [];
  let wNum = 1;
  const sigMeta = {
    L1:   { color: 'חום',        hex: '#854d0e' },
    L2:   { color: 'חום-כתום',   hex: '#ea580c' },
    L3:   { color: 'חום-שחור',   hex: '#1c1917' },
    N:    { color: 'כחול',       hex: '#2563eb' },
    PE:   { color: 'צהוב-ירוק',  hex: '#16a34a' },
    CTRL: { color: 'סגול (פיקוד)', hex: '#7c3aed' }
  };
  const addW = (sig, sec, from, to, note) => {
    const sm = sigMeta[sig] || sigMeta.L1;
    wires.push({
      no: `W${String(wNum++).padStart(2, '0')}`,
      sig,
      color: sm.color,
      hex: sm.hex,
      sec,
      from,
      to,
      note: note || ''
    });
  };

  const phases = is3P ? ['L1', 'L2', 'L3'] : ['L1'];
  const mainXd = allItems.find(it => it.role === 'distblock');
  const mainRcd = allItems.find(it => it.itemKey === 'main-rcd');
  const rcdGroupsItems = allItems.filter(it => it.role === 'rcd' && it.kind === 'rcd');

  // 1. Incoming supply -> -Q0 -> (-F0) -> (-XD1)
  phases.forEach((ph, idx) => {
    const tIn = idx * 2 + 1;
    const tOut = idx * 2 + 2;
    addW(ph, mainSec, `הזנה ראשית (${ph})`, `-Q0:${tIn}`, 'כבל הזנה ראשי');
    if (mainRcd) {
      addW(ph, mainSec, `-Q0:${tOut}`, `-F0:${tIn}`, 'גישור ראשי לפחת ראשי');
      if (mainXd) addW(ph, mainSec, `-F0:${tOut}`, `${mainXd.code}:${ph}`, 'הזנת מודול חלוקה');
    } else if (mainXd) {
      addW(ph, mainSec, `-Q0:${tOut}`, `${mainXd.code}:${ph}`, 'הזנת מודול חלוקה');
    }
  });
  // Main Neutral & PE
  if (mainRcd) {
    addW('N', mainSec, 'הזנה ראשית (N)', '-F0:N(1)', 'אפס ראשי לפחת ראשי');
    if (mainXd) addW('N', mainSec, '-F0:N(2)', `${mainXd.code}:N`, 'אפס למודול חלוקה');
    else addW('N', mainSec, '-F0:N(2)', '-XN0:1', 'אפס לפס אפסים ראשי');
  } else if (mainXd) {
    addW('N', mainSec, 'הזנה ראשית (N)', `${mainXd.code}:N`, 'אפס למודול חלוקה');
  } else {
    addW('N', mainSec, 'הזנה ראשית (N)', '-XN0:1', 'אפס לפס אפסים ראשי');
  }
  addW('PE', mainSec, 'הזנה ראשית (PE)', '-XPE:1', 'הארקה ראשית ישירה');

  // 2. Distribution block (-XD1) -> Group RCDs (-F1, -F2...) & RCD -> Neutral bars (-XN1..)
  rcdGroupsItems.forEach((rcd, ri) => {
    const rcdPhases = rcd.width >= 4 ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'N'];
    const rcdSec = (parseInt(rcd.rating, 10) || 40) >= 63 ? '10mm²' : '6mm²';
    const srcCode = mainXd ? mainXd.code : (mainRcd ? '-F0' : '-Q0');
    rcdPhases.forEach((ph, pi) => {
      const dstTerm = ph === 'N' ? 'N(1)' : String(pi * 2 + 1);
      addW(ph, rcdSec, `${srcCode}:${ph}`, `${rcd.code}:${dstTerm}`, mainXd ? 'צמה עם אזיקונים' : 'הזנת פחת');
    });
    const xnCode = String(rcd.code || '-F1').replace(/^-?F/, '-XN');
    addW('N', rcdSec, `${rcd.code}:N(2)`, `${xnCode}:1`, `אפס מבודד לפחת ${rcd.code}`);
  });

  // 3. RCD -> Child MCBs (Comb Busbar / Jumpers) + Control Wiring (Purple CTRL)
  const combEnabled = (typeof getEffectiveCombBusbar === 'function' ? getEffectiveCombBusbar(m).enabled : true);
  allItems.filter(it => it.role === 'mcb' || it.role === 'rcbo').forEach(mc => {
    const parentRcd = mc.rcdGroupId
      ? rcdGroupsItems.find(r => r.id === mc.rcdGroupId)
      : (mainRcd && mc.belongsToMainRcd ? mainRcd : null);
    const srcDev = parentRcd ? parentRcd.code : (mainXd ? mainXd.code : '-Q0');
    const mcPhases = mc.phase === '3P' ? ['L1', 'L2', 'L3'] : [mc.phase || 'L1'];
    mcPhases.forEach((ph, pi) => {
      addW(ph, combEnabled ? 'פס גישור' : '4mm²', `${srcDev}:${ph}`, `${mc.code}:${pi * 2 + 1}`, combEnabled ? 'Comb Busbar' : 'גישור פנימי');
    });
  });

  const switchKinds = new Set(['contactor', 'relay', 'impulse', 'timeswitch', 'timeswitch_mech', 'timer']);
  const coilKinds = new Set(['contactor', 'relay', 'impulse']);
  const controlledCoils = new Set();
  allItems.filter(it => it.role === 'control' && it.targetKey).forEach(cm => {
    const dst = itemByKey.get(cm.targetKey);
    if (dst && dst.role === 'control') controlledCoils.add(dst.itemKey);
  });
  allItems.filter(it => it.role === 'control').forEach(cm => {
    const isSwitch = switchKinds.has(cm.ctrlKind);
    const dst = cm.targetKey ? itemByKey.get(cm.targetKey) : null;
    const circuitProt = String(cm.itemKey || '').startsWith('ckm:') ? itemByKey.get(`c:${cm.id}`) : null;
    const prot = (isSwitch && circuitProt) ? circuitProt : ((isSwitch && dst && (dst.role === 'mcb' || dst.role === 'rcbo')) ? dst : null);
    if (prot) {
      const pPhases = prot.width >= 4 ? ['L1', 'L2', 'L3', 'N'] : (prot.width === 3 ? ['L1', 'L2', 'L3'] : [prot.phase || 'L1']);
      const sec = (parseInt(prot.rating, 10) || 16) >= 25 ? '4mm²' : '2.5mm²';
      pPhases.forEach((ph, pi) => {
        const tOut = ph === 'N' ? 'N' : String(pi * 2 + 2);
        const tIn = ph === 'N' ? '7' : String(pi * 2 + 1);
        addW(ph, sec, `${prot.code}:${tOut}`, `${cm.code}:${tIn}`, `כוח בטור אחרי מא"ז (${prot.code} → ${cm.code})`);
      });
      if (coilKinds.has(cm.ctrlKind)) {
        const parentRcd = prot.rcdGroupId ? rcdGroupsItems.find(r => r.id === prot.rcdGroupId) : null;
        const xnCode = parentRcd ? String(parentRcd.code || '-F1').replace(/^-?F/, '-XN') : '-XN0';
        if (!controlledCoils.has(cm.itemKey)) {
          addW('CTRL', '1.5mm²', 'פיקוד חיצוני', `${cm.code}:A1`, `הזנת סליל פיקוד 230V (${cm.label})`);
        }
        addW('N', '1.5mm²', `${cm.code}:A2`, `${xnCode}:N`, `חזרת אפס סליל A2 לפס האפסים של הפחת`);
      }
    } else if (dst) {
      addW('CTRL', '1.5mm²', `${cm.code}:14`, `${dst.code}:${dst.role === 'control' ? 'A1' : '1'}`, `פיקוד: ${cm.label} ← ${dst.label}`);
    }
  });

  // 4. Terminal Strip Schedule (-X1:1..N) for every outgoing field circuit
  const terminals = [];
  let termNo = 1;
  const rcdNameMap = new Map((state.rcdGroups || []).map((g, i) => [g.id, `-F${i + 1} (${g.name || 'פחת'})`]));
  (state.circuits || []).filter(c => c.device !== 'Reserve').forEach((c, ci) => {
    const code = `-Q${ci + 1}`;
    const is3PCirc = c.poles === '3P' || c.poles === '3P+N' || c.poles === '4P';
    const cPhases = is3PCirc ? ['L1', 'L2', 'L3'] : [c.phase || 'L1'];
    const cableSpec = `${(c.cableType || 'NYY').split(' ')[0]} ${c.cores || (is3PCirc ? 5 : 3)}×${c.crossSection || 2.5}mm²`;
    const rcdLabel = rcdNameMap.get(c.rcdGroupId) || (mainRcd ? '-F0 (פחת ראשי)' : 'ישיר');
    const xnCode = c.rcdGroupId && rcdNameMap.has(c.rcdGroupId)
      ? `-XN${(state.rcdGroups || []).findIndex(g => g.id === c.rcdGroupId) + 1}`
      : '-XN0';
    cPhases.forEach((ph, pi) => {
      const sm = sigMeta[ph] || sigMeta.L1;
      terminals.push({
        term: `-X1:${termNo++}`,
        sig: ph,
        color: sm.color,
        hex: sm.hex,
        src: `${code}:${pi * 2 + 2}`,
        cable: cableSpec,
        load: c.name || `מעגל ${ci + 1}`,
        rcd: rcdLabel
      });
    });
    terminals.push({
      term: `-X1:${termNo++}`,
      sig: 'N',
      color: sigMeta.N.color,
      hex: sigMeta.N.hex,
      src: `${xnCode}`,
      cable: cableSpec,
      load: c.name || `מעגל ${ci + 1}`,
      rcd: rcdLabel
    });
    terminals.push({
      term: `-X1:${termNo++}`,
      sig: 'PE',
      color: sigMeta.PE.color,
      hex: sigMeta.PE.hex,
      src: '-XPE',
      cable: cableSpec,
      load: c.name || `מעגל ${ci + 1}`,
      rcd: rcdLabel
    });
  });

  return { wires, terminals };
}

function openEplanWireTerminalModal() {
  const existing = document.getElementById('eplan-wire-modal');
  if (existing) existing.remove();
  const data = generateEplanWireAndTerminalData();
  const m = state.meta || {};

  const modal = document.createElement('div');
  modal.id = 'eplan-wire-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(15,23,42,0.62);';
  modal.innerHTML = `
    <div class="bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] shadow-2xl" style="width:100%;max-width:880px;max-height:86vh;display:flex;flex-direction:column;border-radius:12px;overflow:hidden;" dir="rtl">
      <div class="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 bg-[var(--secondary)]">
        <div>
          <div class="text-sm font-extrabold">טבלת חיווט פנימי (From–To) ופסי מהדקים (-X1) — EPLAN</div>
          <div class="text-[11px] text-[var(--muted-foreground)]">${esc(m.panelName || 'לוח חשמל')} • ${data.wires.length} מוליכים • ${data.terminals.length} מהדקים</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button id="btn-eplan-csv" type="button" class="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] text-xs font-semibold hover:bg-[var(--secondary)]">ייצוא CSV</button>
          <button id="btn-eplan-print" type="button" class="px-2.5 py-1 rounded bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-semibold hover:opacity-90">הדפס / PDF</button>
          <button id="btn-eplan-close" type="button" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] text-xs font-bold">✕</button>
        </div>
      </div>
      <div class="px-4 pt-2 border-b border-[var(--border)] flex gap-2 bg-[var(--background)]">
        <button id="tab-eplan-wires" type="button" class="px-3 py-1.5 text-xs font-bold border-b-2 border-[var(--primary)] text-[var(--primary)]">טבלת חיווט (${data.wires.length})</button>
        <button id="tab-eplan-terms" type="button" class="px-3 py-1.5 text-xs font-semibold border-b-2 border-transparent text-[var(--muted-foreground)]">פסי מהדקים -X1 (${data.terminals.length})</button>
      </div>
      <div id="eplan-modal-body" class="flex-1 overflow-auto p-3"></div>
    </div>
  `;
  document.body.appendChild(modal);

  let activeTab = 'wires';
  const bodyEl = document.getElementById('eplan-modal-body');

  const renderTab = () => {
    const tW = document.getElementById('tab-eplan-wires');
    const tT = document.getElementById('tab-eplan-terms');
    if (activeTab === 'wires') {
      tW.className = 'px-3 py-1.5 text-xs font-bold border-b-2 border-[var(--primary)] text-[var(--primary)]';
      tT.className = 'px-3 py-1.5 text-xs font-semibold border-b-2 border-transparent text-[var(--muted-foreground)]';
      bodyEl.innerHTML = `
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] text-right">
              <th class="p-1.5 border border-[var(--border)]">מס׳ חוט</th>
              <th class="p-1.5 border border-[var(--border)]">אות / צבע</th>
              <th class="p-1.5 border border-[var(--border)]">חתך</th>
              <th class="p-1.5 border border-[var(--border)]">מאיפה (From)</th>
              <th class="p-1.5 border border-[var(--border)]">לאן (To)</th>
              <th class="p-1.5 border border-[var(--border)]">הערה</th>
            </tr>
          </thead>
          <tbody>
            ${data.wires.map(w => `
              <tr class="hover:bg-[var(--secondary)]">
                <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num">${esc(w.no)}</td>
                <td class="p-1.5 border border-[var(--border)] whitespace-nowrap"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${w.hex};margin-left:5px;vertical-align:middle;"></span><strong>${esc(w.sig)}</strong> (${esc(w.color)})</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(w.sec)}</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num font-semibold">${esc(w.from)}</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num font-semibold">${esc(w.to)}</td>
                <td class="p-1.5 border border-[var(--border)] text-[var(--muted-foreground)]">${esc(w.note)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else {
      tT.className = 'px-3 py-1.5 text-xs font-bold border-b-2 border-[var(--primary)] text-[var(--primary)]';
      tW.className = 'px-3 py-1.5 text-xs font-semibold border-b-2 border-transparent text-[var(--muted-foreground)]';
      bodyEl.innerHTML = data.terminals.length === 0
        ? `<div class="p-6 text-center text-xs text-[var(--muted-foreground)]">אין עדיין מעגלי יציאה בלוח. הוסף מעגלים כדי להפיק פס מהדקים -X1.</div>`
        : `
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] text-right">
              <th class="p-1.5 border border-[var(--border)]">מהדק</th>
              <th class="p-1.5 border border-[var(--border)]">פאזה / צבע</th>
              <th class="p-1.5 border border-[var(--border)]">הזנה פנימית</th>
              <th class="p-1.5 border border-[var(--border)]">כבל יציאה</th>
              <th class="p-1.5 border border-[var(--border)]">צרכן / מעגל</th>
              <th class="p-1.5 border border-[var(--border)]">קבוצת פחת</th>
            </tr>
          </thead>
          <tbody>
            ${data.terminals.map(t => `
              <tr class="hover:bg-[var(--secondary)]">
                <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num">${esc(t.term)}</td>
                <td class="p-1.5 border border-[var(--border)] whitespace-nowrap"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${t.hex};margin-left:5px;vertical-align:middle;"></span><strong>${esc(t.sig)}</strong> (${esc(t.color)})</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num font-semibold">${esc(t.src)}</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(t.cable)}</td>
                <td class="p-1.5 border border-[var(--border)] font-semibold">${esc(t.load)}</td>
                <td class="p-1.5 border border-[var(--border)] text-[var(--muted-foreground)]">${esc(t.rcd)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  };
  renderTab();

  document.getElementById('tab-eplan-wires').addEventListener('click', () => { activeTab = 'wires'; renderTab(); });
  document.getElementById('tab-eplan-terms').addEventListener('click', () => { activeTab = 'terms'; renderTab(); });
  document.getElementById('btn-eplan-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  document.getElementById('btn-eplan-csv').addEventListener('click', () => {
    const bom = '\uFEFF';
    const csv = activeTab === 'wires'
      ? bom + 'WireNo,Signal,Color,Section,From,To,Note\n' + data.wires.map(w => [w.no, w.sig, w.color, w.sec, w.from, w.to, w.note].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
      : bom + 'Terminal,Signal,Color,InternalSource,Cable,Load,RCD\n' + data.terminals.map(t => [t.term, t.sig, t.color, t.src, t.cable, t.load, t.rcd].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), activeTab === 'wires' ? 'razcad_wire_list.csv' : 'razcad_terminal_strip_X1.csv');
    if (typeof showToast === 'function') showToast('קובץ CSV יוצא בהצלחה');
  });
  document.getElementById('btn-eplan-print').addEventListener('click', () => {
    const host = document.getElementById('print-sheet-host');
    if (!host) { window.print(); return; }
    if (typeof setPrintPageOrientation === 'function') setPrintPageOrientation('portrait');
    host.innerHTML = `
      <div class="print-page" style="direction:rtl; padding:6mm;">
        <h2 style="font-size:14pt; font-weight:800; border-bottom:2px solid #0f172a; padding-bottom:2mm; margin-bottom:4mm;">
          ${activeTab === 'wires' ? 'טבלת חיווט פנימי (From–To Wire List)' : 'רשימת פסי מהדקים (-X1 Terminal Strip)'} — ${esc(m.panelName || 'לוח חשמל')}
        </h2>
        ${bodyEl.innerHTML}
      </div>
    `;
    modal.remove();
    setTimeout(() => window.print(), 70);
  });
}

