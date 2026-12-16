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
  const mbW = mb.type === 'MCCB' ? Math.max(4, mbBaseW) : mbBaseW;
  items.push({
    itemKey: 'main',
    kind: 'panel',
    id: null,
    role: 'main',
    width: mbW,
    code: '-Q0',
    rating: `${mb.poles} ${mb.amps}A`,
    sub: mb.type === 'Isolator' ? 'מנתק ראשי' : `${mb.type} ${mb.ka}kA`,
    label: 'מפסק ראשי',
    phase: m.systemType === '3P' ? '3~' : 'L1',
    accent: '#1e3a8a',
    ka: Number(mb.ka) || 10,
    icuOk: sc ? sc.mainIcuOk : true,
    recommendedKa: sc ? sc.requiredMainKa : 10
  });

  // 2. Special DIN devices on main supply (IEC 81346-2)
  if (m.hasTransferSwitch) {
    items.push({
      itemKey: 'transfer', kind: 'panel', id: null, role: 'transfer', width: 4,
      code: '-QS1', rating: '1-0-2', sub: m.transferSwitchSpec || '4P 40A',
      label: 'מחליף רשת/גנר׳', phase: '3~', accent: '#7c3aed'
    });
  }
  if (m.hasMainRcd) {
    const mr = m.mainRcd || { poles: '4P', amps: 40, ma: 300, type: 'S' };
    items.push({
      itemKey: 'main-rcd', kind: 'panel', id: null, role: 'rcd', width: mr.poles === '2P' ? 2 : 4,
      code: '-F0', rating: `${mr.amps}A`, sub: `${mr.ma}mA S`,
      label: 'פחת ראשי S', phase: '3~', accent: '#0369a1'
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

  // Helper to push a circuit (plus optional series RCD right before it)
  const circIndexMap = new Map();
  state.circuits.forEach((c, idx) => circIndexMap.set(c.id, idx));

  const phaseAccent = (ph) => {
    if (ph === 'L1') return '#854d0e'; // חום
    if (ph === 'L2') return '#ea580c'; // חום-כתום
    if (ph === 'L3') return '#1c1917'; // חום-שחור
    return '#047857';                  // 3P
  };

  const pushCircuit = (c) => {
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
    const effectiveW = isRcbo ? Math.max(2, cw) : cw;
    const scC = (sc && sc.circuitMap) ? sc.circuitMap.get(c.id) : null;
    items.push({
      itemKey: `c:${c.id}`,
      kind: 'circuit',
      id: c.id,
      role: isRcbo ? 'rcbo' : 'mcb',
      width: effectiveW,
      code: getIecDeviceTag(c, origIdx),
      rating: `${c.curve || 'C'}${c.amps}`,
      sub: `${c.poles} • ${c.crossSection || 2.5}mm²`,
      label: c.name || `מעגל ${num}`,
      phase: c.phase || 'L1',
      accent: isRcbo ? '#2563eb' : phaseAccent(c.phase),
      fieldDone: Boolean(c.fieldDone),
      ka: Number(c.ka) || 6,
      icuOk: scC ? scC.icuOk : true,
      recommendedKa: scC ? scC.recommendedKa : 6
    });
  };

  // 3. RCD groups followed immediately by their child circuits (excluding RCBOs which feed direct)
  state.rcdGroups.forEach((rcd, rIdx) => {
    const rcdW = getDinPolesWidth(rcd.poles || (m.systemType === '3P' ? '4P' : '2P'));
    items.push({
      itemKey: `rcd:${rcd.id}`,
      kind: 'rcd',
      id: rcd.id,
      role: 'rcd',
      width: rcdW,
      code: `-F${rIdx + 1}`,
      rating: `${rcd.amps}A`,
      sub: `${rcd.ma || 30}mA ${rcd.type || 'A'}`,
      label: rcd.name || `פחת ${rIdx + 1}`,
      phase: rcdW >= 4 ? '3~' : 'L1',
      accent: '#2563eb'
    });
    state.circuits.filter(c => c.rcdGroupId === rcd.id && c.device !== 'RCBO').forEach(pushCircuit);
  });

  // 4. Direct circuits (RCBOs & non-grouped feeders)
  const validRcdIds = new Set(state.rcdGroups.map(r => r.id));
  state.circuits.filter(c => c.device === 'RCBO' || !validRcdIds.has(c.rcdGroupId)).forEach(pushCircuit);

  // Priority 3: Apply custom manual DIN rail order if configured by electrician
  if (Array.isArray(state.dinOrder) && state.dinOrder.length > 0) {
    const ordMap = new Map();
    state.dinOrder.forEach((k, i) => ordMap.set(k, i));
    const withOrig = items.map((it, orig) => ({ it, orig, rank: ordMap.has(it.itemKey) ? ordMap.get(it.itemKey) : (10000 + orig) }));
    withOrig.sort((a, b) => a.rank - b.rank || a.orig - b.orig);
    items.length = 0;
    withOrig.forEach(x => items.push(x.it));
  }

  // Pack into DIN rows without splitting any multi-module device across rows
  const rows = [];
  let curRow = [];
  let curUsed = 0;
  items.forEach(item => {
    const w = Math.min(cols, item.width);
    if (curUsed + w > cols && curRow.length > 0) {
      rows.push({ items: curRow, used: curUsed });
      curRow = [];
      curUsed = 0;
    }
    curRow.push({ ...item, width: w, startSlot: curUsed });
    curUsed += w;
  });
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
    rtl: (m.flowDir || 'rtl') === 'rtl'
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
  panelZoom = Math.max(panelBaseZoom, Math.min(panelBaseZoom * 3, panelZoom));
  const clamped = clampViewportPan(vp, lastPanelSvgW, lastPanelSvgH, panelZoom, panelPanX, panelPanY);
  panelPanX = clamped.x;
  panelPanY = clamped.y;
  if (vp) vp.classList.toggle('pan-locked', !clamped.canPan);
  if (svg) {
    svg.style.width = `${Math.round(lastPanelSvgW * panelZoom)}px`;
    svg.style.height = `${Math.round(lastPanelSvgH * panelZoom)}px`;
  }
  if (stage) stage.style.transform = `translate(${Math.round(panelPanX)}px, ${Math.round(panelPanY)}px)`;
}

function isForceLandscapeRotated() {
  return document.documentElement.classList.contains('force-landscape-rot');
}

function syncForceLandscapeMode() {
  const vv = window.visualViewport;
  const vw = Math.round(Math.min(
    window.innerWidth || Infinity,
    document.documentElement.clientWidth || Infinity,
    (vv && vv.width > 0 && (vv.scale || 1) <= 1.05) ? vv.width : Infinity
  ));
  const vh = Math.round(Math.min(
    window.innerHeight || Infinity,
    document.documentElement.clientHeight || Infinity,
    (vv && vv.height > 0 && (vv.scale || 1) <= 1.05) ? vv.height : Infinity
  ));
  const activeTag = document.activeElement && document.activeElement.tagName;
  const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
  const root = document.documentElement;
  const wasRotated = root.classList.contains('force-landscape-rot');
  const shouldRotate = (isTyping && wasRotated && vw <= 640) ? true : (vw <= 640 && vh > vw);
  root.classList.toggle('force-landscape-rot', shouldRotate);
  if (shouldRotate && Number.isFinite(vw) && Number.isFinite(vh) && vw > 0 && vh > 0) {
    root.style.setProperty('--fl-vw', `${vw}px`);
    if (!isTyping) root.style.setProperty('--fl-vh', `${vh}px`);
  } else if (!shouldRotate) {
    root.style.removeProperty('--fl-vw');
    root.style.removeProperty('--fl-vh');
  }
  return shouldRotate;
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

function generatePanelDinSVG(layout, analysis, forExport) {
  const m = state.meta;
  const showWires = ui.panelShowWires !== false;
  const termSpec = buildPanelTerminalBarsSpec();
  const multiNeutralRow = termSpec.neutralBars.length >= 3;
  const MOD_W = 42;
  const PAD_X = 44;
  const HEADER_H = 62;
  const WIRE_TOP_H = showWires ? 36 : 6;
  const BREAKER_H = 158;
  const WIRE_BOT_H = showWires ? 31 : 0;
  const LABEL_H = ui.panelShowLabels ? 48 : 0;
  const ROW_GAP = showWires ? 14 : 20;
  const ROW_TOTAL_H = WIRE_TOP_H + BREAKER_H + WIRE_BOT_H + LABEL_H + ROW_GAP;
  const TERM_BAR_H = showWires ? (multiNeutralRow ? 104 : 58) : 0;
  const FOOTER_H = 26;

  const railW = layout.cols * MOD_W;
  const svgW = Math.max(700, railW + PAD_X * 2);
  const railX0 = Math.round((svgW - railW) / 2);
  const svgH = HEADER_H + layout.rows.length * ROW_TOTAL_H + TERM_BAR_H + FOOTER_H;
  if (!forExport) {
    lastPanelSvgW = svgW;
    lastPanelSvgH = svgH;
  }

  const sysTxt = m.systemType === '3P' ? `3×${m.mainBreaker.amps}A` : `1×${m.mainBreaker.amps}A`;
  const parts = [];
  const sizeAttrs = forExport ? `width="100%" style="max-width:${svgW}px; display:block; margin:0 auto;` : `width="${svgW}" height="${svgH}" style="display:block;`;
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" direction="ltr" viewBox="0 0 ${svgW} ${svgH}" ${sizeAttrs} direction:ltr; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">`);
  parts.push(`<defs>
    <linearGradient id="dinMetal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6b7280"/>
      <stop offset="22%" stop-color="#d1d5db"/>
      <stop offset="50%" stop-color="#f3f4f6"/>
      <stop offset="78%" stop-color="#9ca3af"/>
      <stop offset="100%" stop-color="#4b5563"/>
    </linearGradient>
    <linearGradient id="cabShell" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e5e8ec"/>
      <stop offset="100%" stop-color="#cfd5dd"/>
    </linearGradient>
    <linearGradient id="cabInterior" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#d4d8de"/>
      <stop offset="50%" stop-color="#c9ced6"/>
      <stop offset="100%" stop-color="#bfc5ce"/>
    </linearGradient>
    <linearGradient id="abbBodyTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e6e8e3"/>
      <stop offset="55%" stop-color="#f2f3ef"/>
      <stop offset="100%" stop-color="#dcdfd8"/>
    </linearGradient>
    <linearGradient id="abbBodyBot" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#dbded7"/>
      <stop offset="38%" stop-color="#eff0ec"/>
      <stop offset="100%" stop-color="#d2d6ce"/>
    </linearGradient>
    <linearGradient id="abbFace" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fdfdfb"/>
      <stop offset="68%" stop-color="#f5f6f2"/>
      <stop offset="100%" stop-color="#e8ebe4"/>
    </linearGradient>
    <linearGradient id="abbSideShadow" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="screwWell" cx="50%" cy="46%" r="56%">
      <stop offset="0%" stop-color="#0f1318"/>
      <stop offset="62%" stop-color="#2c333c"/>
      <stop offset="100%" stop-color="#7c8590"/>
    </radialGradient>
    <linearGradient id="screwHead" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f3f4f6"/>
      <stop offset="45%" stop-color="#b9c0c8"/>
      <stop offset="100%" stop-color="#5c6470"/>
    </linearGradient>
    <linearGradient id="abbPocket" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b0e12"/>
      <stop offset="55%" stop-color="#191e24"/>
      <stop offset="100%" stop-color="#2a3038"/>
    </linearGradient>
    <linearGradient id="abbDolly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#58606a"/>
      <stop offset="18%" stop-color="#2d3238"/>
      <stop offset="76%" stop-color="#181b1f"/>
      <stop offset="100%" stop-color="#3c424a"/>
    </linearGradient>
    <linearGradient id="abbDollyLip" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6b7280"/>
      <stop offset="50%" stop-color="#374151"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <linearGradient id="dollyShadow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.52"/>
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
  const renderPhaseWire = (d, phKey, w = 4.2, isTap = false) => {
    const cap = isTap ? 'butt' : 'round';
    if (phKey === 'N') {
      return `
        <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.34" stroke-width="${w + 1.15}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#2563eb" stroke-width="${w}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#93c5fd" stroke-opacity="0.48" stroke-width="1.05" stroke-linecap="${cap}"/>
      `;
    }
    if (phKey === 'L2') {
      // חום-כתום: Brown outer PVC insulation with vivid orange longitudinal tracer stripe
      return `
        <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.34" stroke-width="${w + 1.15}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#7c2d12" stroke-width="${w}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#f97316" stroke-width="${(w * 0.48).toFixed(2)}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#fed7aa" stroke-opacity="0.42" stroke-width="0.65" stroke-linecap="${cap}"/>
      `;
    }
    if (phKey === 'L3') {
      // חום-שחור: Warm brown outer PVC insulation with jet-black longitudinal tracer stripe
      return `
        <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.34" stroke-width="${w + 1.15}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#92400e" stroke-width="${w}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#09090b" stroke-width="${(w * 0.52).toFixed(2)}" stroke-linecap="${cap}"/>
        <path d="${d}" fill="none" stroke="#6b7280" stroke-opacity="0.35" stroke-width="0.6" stroke-linecap="${cap}"/>
      `;
    }
    // L1 = חום (Solid rich brown)
    return `
      <path d="${d}" fill="none" stroke="#0f172a" stroke-opacity="0.34" stroke-width="${w + 1.15}" stroke-linecap="${cap}"/>
      <path d="${d}" fill="none" stroke="#7c2d12" stroke-width="${w}" stroke-linecap="${cap}"/>
      <path d="${d}" fill="none" stroke="#d97706" stroke-opacity="0.44" stroke-width="1.05" stroke-linecap="${cap}"/>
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
        out.push(`<rect x="${cx + 2}" y="${y + 21}" width="${cw - 4}" height="8" rx="1.2" fill="#b91c1c" stroke="#7f1d1d" stroke-width="0.45"/>`);
        out.push(`<text x="${px + pW / 2}" y="${y + 27}" text-anchor="middle" fill="#ffffff" font-size="5.6" font-weight="800" font-family="monospace">I-ON</text>`);
      }
    }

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
    return out.join('');
  };

  // 1. Outer Industrial Cabinet Frame + Brushed Steel Backplate
  parts.push(`<rect x="2" y="2" width="${svgW - 4}" height="${svgH - 4}" rx="10" fill="url(#cabShell)" stroke="#475569" stroke-width="2"/>`);
  parts.push(`<rect x="10" y="10" width="${svgW - 20}" height="${svgH - 20}" rx="6" fill="url(#cabInterior)" stroke="#94a3b8" stroke-width="1"/>`);

  // Perforated vertical galvanized steel chassis uprights (left & right, just like real enclosure)
  [14, svgW - 25].forEach((ux) => {
    parts.push(`<rect x="${ux}" y="60" width="11" height="${svgH - 82}" rx="2" fill="#b8c0ca" stroke="#8b94a0" stroke-width="0.7"/>`);
    for (let hy = 72; hy < svgH - 30; hy += 16) {
      parts.push(`<circle cx="${ux + 5.5}" cy="${hy}" r="2" fill="#4b5563" opacity="0.65"/>`);
    }
  });

  // 4 Corner Cabinet Mounting Screws
  [[20, 20], [svgW - 20, 20], [20, svgH - 20], [svgW - 20, svgH - 20]].forEach(([sx, sy]) => {
    parts.push(`<circle cx="${sx}" cy="${sy}" r="4.2" fill="url(#screwHead)" stroke="#64748b" stroke-width="0.9"/>`);
    parts.push(`<line x1="${sx - 2.5}" y1="${sy - 2.5}" x2="${sx + 2.5}" y2="${sy + 2.5}" stroke="#475569" stroke-width="1"/>`);
  });

  // Engraved Dark Cabinet Nameplate Header
  parts.push(`<rect x="${railX0}" y="16" width="${railW}" height="38" rx="6" fill="#111827" stroke="#374151" stroke-width="0.8"/>`);
  parts.push(`<text x="${railX0 + railW - 14}" y="33" text-anchor="end" fill="#ffffff" font-size="13" font-weight="700">${esc(m.panelName)} — ${esc(m.projectName)}</text>`);
  parts.push(`<text x="${railX0 + railW - 14}" y="47" text-anchor="end" fill="#9ca3af" font-size="10">ת"י 61439 • ארון ${layout.totalSlots} מודולים (${layout.rows.length}×${layout.cols}) • ${layout.usedModules} בשימוש / ${layout.spareModules} פנויים</text>`);
  parts.push(`<text x="${railX0 + 14}" y="34" text-anchor="start" fill="#60a5fa" font-size="12" font-weight="700" font-family="monospace">${esc(sysTxt)} • ${esc(m.earthing)}</text>`);
  parts.push(`<text x="${railX0 + 14}" y="47" text-anchor="start" fill="#d1d5db" font-size="9.5" font-family="monospace">${esc(m.incomingCable)} • IP40</text>`);

  const trunc = (s, n) => {
    const str = String(s || '');
    return str.length > n ? str.slice(0, n - 1) + '…' : str;
  };

  // 2. Render DIN Rows (with realistic insulated wiring harnesses above & below!)
  layout.rows.forEach((row, rIdx) => {
    const rowTopY = HEADER_H + rIdx * ROW_TOTAL_H;
    const ry = rowTopY + WIRE_TOP_H;

    const is3PBoard = m.systemType === '3P';
    const topRailY = is3PBoard
      ? { L1: rowTopY + 5, L2: rowTopY + 11, L3: rowTopY + 17, N: rowTopY + 23 }
      : { L1: rowTopY + 11, N: rowTopY + 19 };
    const botRailY = is3PBoard
      ? { L1: ry + BREAKER_H + 8, L2: ry + BREAKER_H + 13.5, L3: ry + BREAKER_H + 19, N: ry + BREAKER_H + 24.5 }
      : { L1: ry + BREAKER_H + 10, N: ry + BREAKER_H + 18 };
    const railKeys = is3PBoard ? ['L1', 'L2', 'L3', 'N'] : ['L1', 'N'];

    // Horizontal rear 4-conductor harnesses (Israeli standard: חום, חום-כתום, חום-שחור, כחול) spanning only active devices
    if (showWires && row.items.length > 0) {
      const xs = row.items.map(it => {
        const vc = layout.rtl ? (layout.cols - it.startSlot - it.width) : it.startSlot;
        return [railX0 + vc * MOD_W, railX0 + (vc + it.width) * MOD_W];
      });
      const hx1 = Math.max(railX0 - 2, Math.min(...xs.map(a => a[0])) + 4);
      const hx2 = Math.min(railX0 + railW + 2, Math.max(...xs.map(a => a[1])) - 4);
      railKeys.forEach((pk) => {
        parts.push(renderPhaseWire(`M ${hx1} ${topRailY[pk]} L ${hx2} ${topRailY[pk]}`, pk, 4.2, false));
        parts.push(renderPhaseWire(`M ${hx1} ${botRailY[pk]} L ${hx2} ${botRailY[pk]}`, pk, 3.8, false));
      });
    }

    // Deep Recessed DIN Bay + Brushed Steel 35mm DIN Rail Bar
    parts.push(`<rect x="${railX0 - 5}" y="${ry}" width="${railW + 10}" height="${BREAKER_H}" rx="4" fill="#9ca3af" stroke="#64748b" stroke-width="1"/>`);
    parts.push(`<rect x="${railX0 - 3}" y="${ry + 2}" width="${railW + 6}" height="${BREAKER_H - 4}" rx="3" fill="#b7bec8"/>`);
    parts.push(`<rect x="${railX0 - 2}" y="${ry + 58}" width="${railW + 4}" height="42" fill="url(#dinMetal)"/>`);
    parts.push(`<line x1="${railX0 - 2}" y1="${ry + 64}" x2="${railX0 + railW + 2}" y2="${ry + 64}" stroke="#475569" stroke-width="0.9" opacity="0.6"/>`);
    parts.push(`<line x1="${railX0 - 2}" y1="${ry + 94}" x2="${railX0 + railW + 2}" y2="${ry + 94}" stroke="#475569" stroke-width="0.9" opacity="0.6"/>`);
    for (let sx = railX0 + 12; sx < railX0 + railW - 16; sx += 34) {
      parts.push(`<rect x="${sx}" y="${ry + 76}" width="14" height="6" rx="3" fill="#64748b" opacity="0.55"/>`);
    }

    // Row Number tag on outer left margin
    parts.push(`<text x="${railX0 - 11}" y="${ry + 83}" text-anchor="end" fill="#475569" font-size="9.5" font-weight="700" font-family="monospace">R${rIdx + 1}</text>`);

    const occupied = new Array(layout.cols).fill(false);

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
      if (showWires) {
        const rTop = 8.5;
        const rBot = 7.5;
        for (let p = 0; p < item.width; p++) {
          const pcx = bx + p * MOD_W + MOD_W / 2;
          const isN = isNeutralLast && p === item.width - 1;
          const phKey = polePhaseKey(item, p, isN, is3PBoard);
          const tY = topRailY[phKey] !== undefined ? topRailY[phKey] : topRailY.L1;
          const bY = botRailY[phKey] !== undefined ? botRailY[phKey] : botRailY.L1;

          // Top feeder wire: branches seamlessly off its exact matching color rail -> crisp 90° bend into top terminal
          const topPath = `M ${pcx - rTop} ${tY} C ${pcx - rTop * 0.28} ${tY}, ${pcx} ${tY + rTop * 0.35}, ${pcx} ${tY + rTop} L ${pcx} ${ry + 5}`;
          parts.push(renderPhaseWire(topPath, phKey, 4.2, true));

          // Bottom outgoing wire: drops vertically out of bottom terminal -> crisp 90° bend flush onto its exact matching color rail
          if (item.role === 'spd') {
            if (isN) {
              const pePath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${bY - rBot} C ${pcx} ${bY - rBot * 0.32}, ${pcx + rBot * 0.28} ${bY}, ${pcx + rBot + 4} ${bY}`;
              parts.push(renderPeWire(pePath, 4.0));
            }
          } else {
            const botPath = `M ${pcx} ${ry + BREAKER_H - 4} L ${pcx} ${bY - rBot} C ${pcx} ${bY - rBot * 0.32}, ${pcx + rBot * 0.28} ${bY}, ${pcx + rBot} ${bY}`;
            parts.push(renderPhaseWire(botPath, phKey, 3.8, true));
          }
        }
      }

      parts.push(`<g class="svg-clickable${isSel ? ' is-selected' : ''}" data-kind="${esc(item.kind)}" data-id="${esc(item.id || '')}" data-din-key="${esc(item.itemKey || '')}" style="cursor:pointer;">`);

      // Bottom DIN rail latch tab
      parts.push(`<rect x="${midX - 6}" y="${ry + BREAKER_H - 4}" width="12" height="4" rx="1" fill="#8b929b" stroke="#4b5563" stroke-width="0.6"/>`);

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

      // Per-Pole Deep Recessed Phillips Screws + Engraved Terminal Numbers + Module Seams
      for (let p = 0; p < item.width; p++) {
        const pcx = bx + p * MOD_W + MOD_W / 2;
        parts.push(renderTerminalScrew(pcx, ry + 15.5));
        parts.push(renderTerminalScrew(pcx, ry + 139));
        const isN = isNeutralLast && p === item.width - 1;
        if (isN) {
          parts.push(`<text x="${bx + (p + 1) * MOD_W - 4.5}" y="${ry + 26.5}" text-anchor="end" fill="#2563eb" font-size="6.8" font-weight="800" font-family="monospace">N</text>`);
          parts.push(`<text x="${bx + (p + 1) * MOD_W - 4.5}" y="${ry + 133}" text-anchor="end" fill="#2563eb" font-size="6.8" font-weight="800" font-family="monospace">N</text>`);
        }
        // Hairline vertical molding seam between 18mm poles (hidden on smooth RCD faceplate)
        if (p > 0) {
          if (item.role === 'rcd') {
            parts.push(`<line x1="${bx + p * MOD_W}" y1="${ry + 4}" x2="${bx + p * MOD_W}" y2="${ry + 28}" stroke="#c2c7be" stroke-width="0.8"/>`);
            parts.push(`<line x1="${bx + p * MOD_W}" y1="${ry + 125}" x2="${bx + p * MOD_W}" y2="${ry + BREAKER_H - 4}" stroke="#c2c7be" stroke-width="0.8"/>`);
          } else {
            parts.push(`<line x1="${bx + p * MOD_W}" y1="${ry + 4}" x2="${bx + p * MOD_W}" y2="${ry + BREAKER_H - 4}" stroke="#c2c7be" stroke-width="0.85"/>`);
          }
        }
      }

      // 3. Photorealistic Hardware Faceplate Details by Device Type (ABB System Pro M Compact)
      if (item.role === 'spd') {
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
        parts.push(`<rect x="${bx + 1.5}" y="${ry + 37}" width="${bw - 3}" height="4" fill="#dc2626"/>`);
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
        // Authentic ABB 2M RCBO (like the 4 units on bottom row of reference photo!)
        const leftX = bx + 6;
        // Crisp full-width ABB red accent stripe
        parts.push(`<rect x="${bx + 1.5}" y="${ry + 42}" width="${bw - 3}" height="5" fill="#dc2626"/>`);
        parts.push(`<text x="${leftX}" y="${ry + 38.5}" fill="#374151" font-size="6.8" font-weight="800" font-family="monospace">${esc(item.code)} ${esc(item.rating)}</text>`);
        const rcboShortSub = item.width <= 2 ? String(item.sub || '').split('•').pop().trim() : item.sub;
        parts.push(`<text x="${bx + bw - 5}" y="${ry + 38.5}" text-anchor="end" fill="#6b7280" font-size="6.1" font-family="monospace">${esc(rcboShortSub)}</text>`);

        // Left pole: molded white recessed square T (TEST) pushbutton
        const tbX = bx + 8;
        const tbY = ry + 54;
        parts.push(`<rect x="${tbX - 1}" y="${tbY - 1}" width="24" height="22" rx="2.5" fill="#d5d9d2" stroke="#b0b5ac" stroke-width="0.7"/>`);
        parts.push(`<rect x="${tbX + 1}" y="${tbY + 1}" width="20" height="18" rx="2" fill="url(#abbTestWhite)" stroke="#9ca3af" stroke-width="0.75"/>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 13.5}" text-anchor="middle" fill="#4b5563" font-size="10.5" font-weight="800">T</text>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 28}" text-anchor="middle" fill="#6b7280" font-size="5.6" font-family="monospace">TEST</text>`);

        // Subtle IEC Type A waveform mark on lower-left
        const icoX = bx + 9;
        const icoY = ry + 93;
        parts.push(`<rect x="${icoX}" y="${icoY}" width="20" height="11" rx="1" fill="#ffffff" stroke="#6b7280" stroke-width="0.7"/>`);
        parts.push(`<path d="M${icoX + 2.5} ${icoY + 5.5} Q${icoX + 5.5} ${icoY + 1.5} ${icoX + 8.5} ${icoY + 5.5} T${icoX + 14.5} ${icoY + 5.5}" fill="none" stroke="#1f2937" stroke-width="0.9"/>`);
        parts.push(`<path d="M${icoX + 14.5} ${icoY + 8.5} Q${icoX + 16.5} ${icoY + 4.5} ${icoX + 18.5} ${icoY + 8.5}" fill="none" stroke="#4b5563" stroke-width="0.8"/>`);

        // Right pole: Real IEC breaking capacity stamp + ABB charcoal-black toggle lever + red I-ON window
        const rightPoleX = bx + bw - MOD_W;
        const rcboKaNum = Math.round((Number(item.ka) || 6) * 1000);
        const rcboIcuFail = item.icuOk === false;
        parts.push(`<rect x="${rightPoleX + 8.5}" y="${ry + 55}" width="25" height="9.5" fill="${rcboIcuFail ? '#fee2e2' : '#ffffff'}" stroke="${rcboIcuFail ? '#dc2626' : '#6b7280'}" stroke-width="${rcboIcuFail ? '1.1' : '0.65'}"/>`);
        parts.push(`<text x="${rightPoleX + 21}" y="${ry + 62.2}" text-anchor="middle" fill="${rcboIcuFail ? '#b91c1c' : '#1f2937'}" font-size="6.4" font-weight="700" font-family="monospace">${rcboKaNum}</text>`);
        parts.push(renderAbbToggle(rightPoleX, ry + 75, MOD_W, 1, true));
      } else if (item.role === 'rcd') {
        // Authentic ABB 2M / 4M RCD (like the wide unit on bottom-right of reference photo!)
        const leftX = bx + 8;
        const isWide = item.width >= 3;
        // Crisp full-width ABB red accent stripe
        parts.push(`<rect x="${bx + 1.5}" y="${ry + 43}" width="${bw - 3}" height="5.5" fill="#dc2626"/>`);
        parts.push(`<text x="${leftX}" y="${ry + 39}" fill="#1f2937" font-size="8.2" font-weight="800" font-family="monospace">${esc(item.code)} • ${esc(item.rating)}</text>`);
        parts.push(`<text x="${bx + bw - 8}" y="${ry + 39}" text-anchor="end" fill="#6b7280" font-size="7" font-weight="700" font-family="monospace">${esc(item.sub)}</text>`);

        // Recessed white oval/pill TEST button (just like right RCD in photo!)
        const tbX = isWide ? (bx + bw - 74) : (bx + 10);
        const tbY = ry + 57;
        parts.push(`<rect x="${tbX - 1.5}" y="${tbY - 1.5}" width="25" height="14" rx="7" fill="#cfd4cc" stroke="#9ca3af" stroke-width="0.7"/>`);
        parts.push(`<rect x="${tbX}" y="${tbY}" width="22" height="11" rx="5.5" fill="url(#abbTestWhite)" stroke="#9ca3af" stroke-width="0.7"/>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 8}" text-anchor="middle" fill="#4b5563" font-size="7.2" font-weight="800">T</text>`);
        parts.push(`<text x="${tbX + 11}" y="${tbY + 19.5}" text-anchor="middle" fill="#6b7280" font-size="5.5" font-family="monospace">TEST</text>`);

        // Subtle IEC Type A/B waveform box & differential markings on clean white left area
        const icoX = leftX;
        const icoY = ry + 61;
        if (isWide) {
          parts.push(`<rect x="${icoX}" y="${icoY}" width="22" height="12" rx="1" fill="#ffffff" stroke="#6b7280" stroke-width="0.75"/>`);
          parts.push(`<path d="M${icoX + 2.5} ${icoY + 6} Q${icoX + 5.5} ${icoY + 1.5} ${icoX + 8.5} ${icoY + 6} T${icoX + 15} ${icoY + 6}" fill="none" stroke="#1f2937" stroke-width="0.95"/>`);
          parts.push(`<path d="M${icoX + 15.5} ${icoY + 9.5} Q${icoX + 17.5} ${icoY + 5} ${icoX + 19.5} ${icoY + 9.5}" fill="none" stroke="#4b5563" stroke-width="0.85"/>`);
          parts.push(`<text x="${icoX + 28}" y="${icoY + 9.5}" fill="#4b5563" font-size="7.2" font-family="monospace">400V~ 50Hz</text>`);
        } else {
          parts.push(`<text x="${leftX}" y="${ry + 92}" fill="#6b7280" font-size="6.4" font-family="monospace">230V~</text>`);
        }

        // Subtle lower horizontal molded ridge line on RCD body (like photo)
        parts.push(`<line x1="${bx + 2}" y1="${ry + 113}" x2="${bx + bw - 2}" y2="${ry + 113}" stroke="#cfd4cc" stroke-width="1"/>`);

        // Right-side charcoal-black toggle switch + red I-ON indicator
        const togW = isWide ? Math.round(MOD_W * 1.15) : MOD_W;
        const togX = bx + bw - togW - (isWide ? 4 : 0);
        parts.push(renderAbbToggle(togX, ry + 75, togW, 1, true));
      } else {
        // Authentic ABB System Pro M Compact 1P / 2P / 3P / 4P MCB & Main Breaker
        const isMain = item.role === 'main';
        const isMulti = item.width >= 2;
        const hasRedStripe = isMain || isMulti;
        const defaultKa = isMain ? (Number(m.mainBreaker.ka) || 10) : 6;
        const kaNum = Math.round((Number(item.ka) || defaultKa) * 1000);
        const icuFail = item.icuOk === false;
        const kaBoxFill = icuFail ? '#fee2e2' : '#ffffff';
        const kaBoxStroke = icuFail ? '#dc2626' : '#6b7280';
        const kaBoxSw = icuFail ? '1.1' : '0.65';
        const kaTxtFill = icuFail ? '#b91c1c' : '#1f2937';

        if (hasRedStripe) {
          // Iconic ABB horizontal red accent stripe on Main & Multi-pole breakers (Row 2 left of photo!)
          parts.push(`<rect x="${bx + 1.5}" y="${ry + 43}" width="${bw - 3}" height="5" fill="#dc2626"/>`);
          const shortSub = item.width <= 2 ? String(item.sub || '').split('•')[0].trim() : item.sub;
          parts.push(`<text x="${bx + 6}" y="${ry + 39}" fill="#1f2937" font-size="7.6" font-weight="800" font-family="monospace">${esc(item.code)} ${esc(item.rating)}</text>`);
          if (item.width >= 2) {
            parts.push(`<text x="${bx + bw - 6}" y="${ry + 39}" text-anchor="end" fill="#6b7280" font-size="6.4" font-family="monospace">${esc(shortSub)}</text>`);
          }
          // Crisp subtle IEC [10000] / [6000] rating below red stripe
          parts.push(`<rect x="${bx + 6}" y="${ry + 53}" width="26" height="9.5" fill="${kaBoxFill}" stroke="${kaBoxStroke}" stroke-width="${kaBoxSw}"/>`);
          parts.push(`<text x="${bx + 19}" y="${ry + 60.2}" text-anchor="middle" fill="${kaTxtFill}" font-size="6.5" font-weight="700" font-family="monospace">${kaNum}</text>`);
          parts.push(`<text x="${bx + bw - 6}" y="${ry + 60.2}" text-anchor="end" fill="#6b7280" font-size="6.4" font-family="monospace">${item.width >= 3 ? '400V~' : '230V~'}</text>`);
        } else {
          // Clean Classic Matte-White ABB 1P MCB (Row 1 of reference photo!)
          // Subtle top micro phase dot for instant electrician identification
          parts.push(`<circle cx="${bx + bw - 6.5}" cy="${ry + 35}" r="2.3" fill="${item.accent}"/>`);
          parts.push(`<text x="${bx + 4.5}" y="${ry + 38}" fill="#6b7280" font-size="6.5" font-weight="700" font-family="monospace">${esc(item.code)}</text>`);
          parts.push(`<text x="${bx + 4.5}" y="${ry + 50}" fill="#111827" font-size="10.2" font-weight="800" font-family="monospace">${esc(item.rating)}</text>`);
          // Authentic micro IEC [6000] + Class [3] print with clean spacing
          parts.push(`<rect x="${bx + 4}" y="${ry + 53.5}" width="22" height="8.5" fill="${kaBoxFill}" stroke="${kaBoxStroke}" stroke-width="${kaBoxSw}"/>`);
          parts.push(`<text x="${bx + 15}" y="${ry + 60}" text-anchor="middle" fill="${kaTxtFill}" font-size="6.0" font-weight="700" font-family="monospace">${kaNum}</text>`);
          parts.push(`<rect x="${bx + 28}" y="${ry + 53.5}" width="8.5" height="8.5" fill="#ffffff" stroke="#6b7280" stroke-width="0.65"/>`);
          parts.push(`<text x="${bx + 32.25}" y="${ry + 60}" text-anchor="middle" fill="#1f2937" font-size="6.1" font-weight="700" font-family="monospace">3</text>`);
        }

        // Molded horizontal ridge line right above toggle pocket
        parts.push(`<line x1="${bx + 2}" y1="${ry + 69}" x2="${bx + bw - 2}" y2="${ry + 69}" stroke="#d5d9d2" stroke-width="0.8"/>`);

        // Photorealistic Charcoal-Black ABB Toggle Lever (+ linked tie-bar for multi-pole!) + Red I-ON window
        parts.push(renderAbbToggle(bx, ry + 75, bw, item.width, true));

        // Micro phase code on bottom edge of faceplate
        parts.push(`<text x="${midX}" y="${ry + 120}" text-anchor="middle" fill="#6b7280" font-size="6.6" font-weight="700" font-family="monospace">${esc(item.phase)}</text>`);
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
        const maxChars = item.width === 1 ? 8 : (item.width === 2 ? 15 : 22);
        const words = String(item.label || '').split(/\s+/);
        let line1 = '', line2 = '';
        words.forEach(w => {
          if ((line1 + ' ' + w).trim().length <= maxChars) line1 = (line1 + ' ' + w).trim();
          else line2 = (line2 + ' ' + w).trim();
        });
        if (!line1) line1 = trunc(item.label, maxChars);
        if (line2) line2 = trunc(line2, maxChars);

        parts.push(`<g class="svg-clickable" data-kind="${esc(item.kind)}" data-id="${esc(item.id || '')}" data-field-sticker-cid="${esc(item.kind === 'circuit' ? (item.id || '') : '')}" style="cursor:pointer;">`);
        parts.push(`<rect x="${bx + 1}" y="${ly}" width="${bw - 2}" height="${LABEL_H - 5}" rx="3" fill="${item.fieldDone ? '#f0fdf4' : '#ffffff'}" stroke="${item.fieldDone ? '#16a34a' : '#cbd5e1'}" stroke-width="${item.fieldDone ? '1.15' : '0.95'}"/>`);
        parts.push(`<rect x="${bx + 1}" y="${ly}" width="${bw - 2}" height="3.5" rx="1.2" fill="${item.accent}"/>`);
        parts.push(`<text x="${midX}" y="${ly + 13.5}" text-anchor="middle" fill="#0f172a" font-size="8.2" font-weight="800" font-family="monospace">${esc(item.code)} ${esc(item.rating)}</text>`);
        if (line2) {
          parts.push(`<text x="${midX}" y="${ly + 25}" text-anchor="middle" fill="#334155" font-size="8" font-weight="600" direction="rtl">${esc(line1)}</text>`);
          parts.push(`<text x="${midX}" y="${ly + 36}" text-anchor="middle" fill="#475569" font-size="7.8" direction="rtl">${esc(line2)}</text>`);
        } else {
          parts.push(`<text x="${midX}" y="${ly + 30}" text-anchor="middle" fill="#334155" font-size="8.2" font-weight="600" direction="rtl">${esc(line1)}</text>`);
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

    // Realistic Matte Off-White DIN Blank Cover Plates (clickable to add new circuit)
    for (let s = 0; s < layout.cols; s++) {
      if (occupied[s]) continue;
      const visualCol = layout.rtl ? (layout.cols - 1 - s) : s;
      const sx = railX0 + visualCol * MOD_W;
      parts.push(`<g class="panel-spare-slot" data-panel-add="1" style="cursor:pointer;">`);
      parts.push(`<rect x="${sx + 1.2}" y="${ry + 28}" width="${MOD_W - 2.4}" height="97.5" rx="1.8" fill="#ecefe9" fill-opacity="0.92" stroke="#a3a9a0" stroke-width="0.7"/>`);
      parts.push(`<line x1="${sx + 2.5}" y1="${ry + 29.2}" x2="${sx + MOD_W - 2.5}" y2="${ry + 29.2}" stroke="#ffffff" stroke-width="1"/>`);
      parts.push(`<text x="${sx + MOD_W / 2}" y="${ry + 76}" text-anchor="middle" fill="#9ca3af" font-size="14" font-weight="500">+</text>`);
      parts.push(`<text x="${sx + MOD_W / 2}" y="${ry + 90}" text-anchor="middle" fill="#9ca3af" font-size="7.5">פנוי</text>`);
      parts.push(`</g>`);
      if (ui.panelShowLabels) {
        const ly = ry + BREAKER_H + WIRE_BOT_H + 3;
        parts.push(`<rect x="${sx + 1.2}" y="${ly}" width="${MOD_W - 2.4}" height="${LABEL_H - 5}" rx="3" fill="#f8fafc" stroke="#d1d5db" stroke-width="0.8" stroke-dasharray="2,2"/>`);
        parts.push(`<text x="${sx + MOD_W / 2}" y="${ly + 24}" text-anchor="middle" fill="#9ca3af" font-size="7.4">רזרבה</text>`);
      }
    }
  });

  // 3. Authentic Bottom DIN Isolated Neutral Bars per RCD (-XN0, -XN1, -XN2...) + Shared Earth Bar (-XPE)
  if (showWires) {
    const tbTop = HEADER_H + layout.rows.length * ROW_TOTAL_H + 4;
    const nBars = termSpec.neutralBars;
    const peBar = termSpec.earthBar;

    const renderBottomTermBar = (x0, rowTopY, wBar, labelText, labelColor, isPe, reqCount, tipText) => {
      const barY = rowTopY + 17;
      const barH = 26;
      const clipW = 10;
      const pillW = Math.min(isPe ? 78 : 66, Math.max(48, Math.floor(wBar * 0.42)));
      const pillX = x0 + wBar - clipW - 4 - pillW;
      const screwsStart = x0 + clipW + 6;
      const screwsEnd = pillX - 6;
      const availW = Math.max(16, screwsEnd - screwsStart);
      const drawCount = Math.max(2, Math.min(reqCount, Math.floor(availW / 12)));
      const stepX = drawCount > 1 ? Math.min(18, (availW - 8) / (drawCount - 1)) : 0;

      parts.push(`<g><title>${esc(tipText || labelText)}</title>`);
      // Separate rear horizontal loom directly above THIS isolated block only (no bridge across RCD groups!)
      const loomX1 = x0 + 4;
      const loomX2 = x0 + wBar - 4;
      parts.push(isPe
        ? renderPeWire(`M ${loomX1} ${rowTopY + 4} L ${loomX2} ${rowTopY + 4}`, 4.8)
        : renderWire(`M ${loomX1} ${rowTopY + 4} L ${loomX2} ${rowTopY + 4}`, '#2563eb', '#93c5fd', 4.8));

      // Incoming curved wires landing into each screw well
      for (let i = 0; i < drawCount; i++) {
        const sx = screwsStart + 4 + i * stepX;
        const wd = `M ${sx + (i % 2 ? 4 : -4)} ${rowTopY + 4} C ${sx + (i % 2 ? 3 : -3)} ${rowTopY + 11}, ${sx} ${rowTopY + 12}, ${sx} ${barY + 3}`;
        parts.push(isPe ? renderPeWire(wd, 3.1) : renderWire(wd, '#2563eb', '#93c5fd', 3.1));
      }

      // Insulated DIN mounting end-clips (Blue for isolated Neutral bars, Green for shared PE Earth bar)
      const clipFill = isPe ? '#1f8f55' : '#2563eb';
      const clipStroke = isPe ? '#14532d' : '#1e40af';
      parts.push(`<rect x="${x0}" y="${barY - 2}" width="${clipW}" height="${barH + 4}" rx="2.5" fill="${clipFill}" stroke="${clipStroke}" stroke-width="0.9"/>`);
      parts.push(`<rect x="${x0 + wBar - clipW}" y="${barY - 2}" width="${clipW}" height="${barH + 4}" rx="2.5" fill="${clipFill}" stroke="${clipStroke}" stroke-width="0.9"/>`);

      // Light-gray modular polyamide terminal block body
      parts.push(`<rect x="${x0 + clipW - 1}" y="${barY}" width="${wBar - (clipW - 1) * 2}" height="${barH}" rx="2.5" fill="url(#termBlockBody)" stroke="#7b828a" stroke-width="0.9"/>`);
      parts.push(`<line x1="${x0 + clipW}" y1="${barY + 13}" x2="${x0 + wBar - clipW}" y2="${barY + 13}" stroke="#a3a9a0" stroke-width="0.7"/>`);

      // Individual recessed steel screw wells
      for (let i = 0; i < drawCount; i++) {
        const sx = screwsStart + 4 + i * stepX;
        parts.push(`<circle cx="${sx}" cy="${barY + 7}" r="3.4" fill="url(#screwWell)"/>`);
        parts.push(`<circle cx="${sx}" cy="${barY + 7}" r="2.0" fill="url(#screwHead)"/>`);
        parts.push(`<circle cx="${sx}" cy="${barY + 19}" r="3.4" fill="url(#screwWell)"/>`);
        parts.push(`<circle cx="${sx}" cy="${barY + 19}" r="2.0" fill="url(#screwHead)"/>`);
      }

      // Crisp bar label pill on right edge
      const hasHeb = /[\u0590-\u05FF]/.test(labelText);
      const partsLbl = String(labelText).split('•').map(s => s.trim());
      const pillContent = (hasHeb && partsLbl.length === 2)
        ? `<tspan direction="ltr" unicode-bidi="isolate">${esc(partsLbl[0])}</tspan> • ${esc(partsLbl[1])}`
        : esc(labelText);
      parts.push(`<rect x="${pillX}" y="${barY + 5}" width="${pillW}" height="16" rx="3" fill="#ffffff" stroke="${labelColor}" stroke-width="0.9"/>`);
      parts.push(`<text x="${pillX + pillW / 2}" y="${barY + 15.8}" direction="${hasHeb ? 'rtl' : 'ltr'}" unicode-bidi="embed" text-anchor="middle" fill="${labelColor}" font-size="${pillW < 56 ? 7.2 : 7.8}" font-weight="800">${pillContent}</text>`);
      parts.push(`</g>`);
    };

    const distributeNeutralBars = (startX, totalW, rowTopY) => {
      const gap = 12;
      const usableW = totalW - gap * Math.max(0, nBars.length - 1);
      const totalWeight = nBars.reduce((s, nb) => s + Math.max(4, nb.terminals), 0);
      let curX = startX;
      nBars.forEach((nb, idx) => {
        const weight = Math.max(4, nb.terminals);
        const wBar = idx === nBars.length - 1
          ? Math.max(92, (startX + totalW) - curX)
          : Math.max(92, Math.floor((usableW * weight) / totalWeight));
        const tip = nb.role === 'main-n'
          ? `פס אפס ראשי (${nb.code}) — חלוקת אפס לפני הפחתים ולמעגלים ישירים/RCBO`
          : `פס אפסים מבודד (${nb.code}) עבור ${nb.rcdCode} (${nb.circuits} מעגלים) — מופרד משאר הפחתים`;
        renderBottomTermBar(curX, rowTopY, wBar, nb.label, '#1d4ed8', false, nb.terminals, tip);
        curX += wBar + gap;
      });
    };

    if (multiNeutralRow) {
      // Row A: All isolated per-RCD Neutral blocks (-XN0, -XN1, -XN2...) across full width
      distributeNeutralBars(railX0, railW, tbTop);
      // Row B: Single shared Earth bar (-XPE) across full width
      renderBottomTermBar(railX0, tbTop + 48, railW, '-XPE • הארקה', '#15803d', true, peBar.terminals, 'פס הארקה ראשי משותף לכל הלוח (-XPE)');
    } else {
      // Compact 1-row layout: 1-2 isolated Neutral blocks on left, shared Earth bar on right
      const peGap = 18;
      const nZoneW = nBars.length === 2 ? Math.floor((railW - peGap) * 0.58) : Math.floor((railW - peGap) * 0.5);
      const peZoneW = railW - peGap - nZoneW;
      distributeNeutralBars(railX0, nZoneW, tbTop);
      renderBottomTermBar(railX0 + nZoneW + peGap, tbTop, peZoneW, '-XPE • הארקה', '#15803d', true, peBar.terminals, 'פס הארקה ראשי משותף לכל הלוח (-XPE)');
    }
  }

  // Bottom Cabinet Engineering Footer Strip (ISO 7200 + SI 61439 Thermal)
  const thP = (analysis && analysis.thermal) || calculatePanelThermal(analysis ? analysis.maxPhaseDemand : 0, analysis ? analysis.totalKw : 0);
  const fy = svgH - 11;
  parts.push(`<text x="${railX0 + railW}" y="${fy}" text-anchor="end" fill="#475569" font-size="9.5">מתכנן: ${esc(m.designer || '—')} • מהדורה ${esc(m.rev)} • ${esc(m.date)} • פיזור חום ΔP=${thP.totalWatts.toFixed(1)}W/${thP.maxWatts}W • פסי אפס: ${termSpec.neutralBars.length} • מומלץ: ${layout.recSize}M</text>`);
  parts.push(`<text x="${railX0}" y="${fy}" text-anchor="start" fill="#475569" font-size="9.5" font-family="monospace">Azikr CAD • IEC 81346 / SI 61439 • Sheet 1/1</text>`);
  parts.push(`</svg>`);
  return parts.join('');
}

function renderPanelView(analysis) {
  const an = analysis || analyzePanel();
  const layout = buildPanelDinLayout(an);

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
      if (typeof handleSimulationClick === 'function' && handleSimulationClick(pKind, pId)) return;
      ui.selectedDinKey = el.getAttribute('data-din-key') || '';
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
    setTimeout(fitPanelToViewport, 20);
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
        <div style="font-size:7.5pt; font-weight:700; color:#1e293b; line-height:1.15; word-break:break-word;">${esc(item.label)}</div>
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
