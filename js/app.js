// Azikr CAD — App Bootstrap, Navigation, Exports (SVG/PNG/CSV/PDF/Dossier), Event Wiring & PWA
'use strict';

// Initialize active project state (auto-restored from localStorage or blank board) once all modules are loaded
state = loadAutosavedState();


// =========================================================================
// USER ACTIONS & NAVIGATION
// =========================================================================
function isDockedDesktopLayout() {
  return window.innerWidth >= 1024 && window.innerHeight >= 540;
}

function getActiveToolsSidebar() {
  return document.getElementById('app-right-rail');
}

function openRightRail() {
  const rail = document.getElementById('app-right-rail');
  if (rail) rail.classList.remove('is-collapsed');
}

function syncToolsToggleBtn() {
  const rail = document.getElementById('app-right-rail');
  if (rail) rail.classList.remove('is-collapsed');
}

function getInlineDockForView(viewName) {
  const v = viewName || ui.view;
  if (v === 'panel') return document.getElementById('panel-inline-dock');
  if (v === 'floorplan') return document.getElementById('fp-inline-dock');
  return document.getElementById('shared-inline-dock');
}

function isInspectorOpen() {
  const p = document.getElementById('inspector-panel');
  if (p && !p.classList.contains('hidden')) return true;
  const dock = getInlineDockForView();
  if (dock && !dock.classList.contains('hidden')) return true;
  return false;
}

function syncInspectorToggleBtn() {
  const btn = document.getElementById('btn-toggle-inspector');
  if (!btn) return;
  const hasDockedSidebar = ui.view === 'canvas' || ui.view === 'panel' || ui.view === 'floorplan';
  btn.classList.toggle('hidden', hasDockedSidebar);
  const isOpen = isInspectorOpen();
  btn.style.borderColor = isOpen ? 'var(--primary)' : '';
  btn.style.color = isOpen ? 'var(--primary)' : '';
}

function syncMobileDrawerBackdrop() {
  const bd = document.getElementById('tools-drawer-backdrop');
  if (bd) bd.classList.add('hidden');
}

function closeMobileToolsDrawer() {
  // Right rail is permanently docked across all platforms (desktop, tablet, mobile)
}

function toggleToolsSidebar() {
  // Right rail is permanently docked across all platforms
  openRightRail();
}

function syncRightSidebarActiveState() {
  const isOpen = isInspectorOpen();
  const activeSub = (isOpen && ui.selection && ui.selection.kind === 'tool-sub') ? ui.selection.id : '';
  document.querySelectorAll('[data-sub-panel]').forEach(btn => {
    btn.classList.toggle('is-active', btn.getAttribute('data-sub-panel') === activeSub);
  });
}

function openToolSubPanel(panelId) {
  ui.selection = { kind: 'tool-sub', id: panelId };
  openInspector();
  renderInspector(analyzePanel());
  syncRightSidebarActiveState();
}

function openInspector() {
  const p = document.getElementById('inspector-panel');
  const content = document.getElementById('inspector-dock-content');
  const dock = getInlineDockForView();

  // Hide any other inline dock first
  ['panel-inline-dock', 'fp-inline-dock', 'shared-inline-dock'].forEach(id => {
    const el = document.getElementById(id);
    if (el && el !== dock) {
      el.classList.add('hidden');
      el.closest('.sld-sidebar')?.classList.remove('has-inline-dock');
    }
  });

  if (dock && content) {
    // Dock inside unified #app-right-rail across ALL tabs — never open a second external sidebar!
    if (p) {
      p.classList.add('hidden');
      p.classList.remove('flex', 'lg:flex');
    }
    if (dock.getAttribute('data-inline-mode')) {
      dock.innerHTML = '';
      dock.removeAttribute('data-inline-mode');
    }
    if (content.parentElement !== dock) dock.appendChild(content);
    dock.classList.remove('hidden');
    const sb = dock.closest('.sld-sidebar');
    if (sb) {
      sb.classList.add('has-inline-dock');
      sb.classList.remove('is-collapsed');
    }
    openRightRail();
    if (typeof setRailModeTab === 'function' && (ui.view === 'panel' || ui.view === 'canvas')) {
      setRailModeTab(ui.view === 'panel' ? 'panel' : 'sld', 'edit');
    }
    setTimeout(() => { try { dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (p) {
    if (content && content.parentElement !== p) p.appendChild(content);
    p.classList.remove('hidden');
    p.classList.add('flex');
  }
  syncInspectorToggleBtn();
  syncRightSidebarActiveState();
  if (ui.view === 'canvas') setTimeout(refreshSldForViewport, 30);
  else if (ui.view === 'panel') setTimeout(refreshPanelForViewport, 30);
  else if (ui.view === 'floorplan') setTimeout(refreshFpForViewport, 30);
}

function closeInspector() {
  const p = document.getElementById('inspector-panel');
  if (p) {
    p.classList.add('hidden');
    p.classList.remove('flex', 'lg:flex');
  }
  ['panel-inline-dock', 'fp-inline-dock', 'shared-inline-dock'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('hidden');
      el.removeAttribute('data-inline-mode');
      el.closest('.sld-sidebar')?.classList.remove('has-inline-dock');
    }
  });
  if (ui.selection && (ui.selection.kind === 'smart-circuit' || ui.selection.kind === 'tool-sub')) {
    ui.selection = { kind: 'none', id: null };
  }
  syncInspectorToggleBtn();
  syncRightSidebarActiveState();
  if (ui.view === 'canvas') setTimeout(refreshSldForViewport, 30);
  else if (ui.view === 'panel') setTimeout(refreshPanelForViewport, 30);
  else if (ui.view === 'floorplan') setTimeout(refreshFpForViewport, 30);
}

function selectEntity(kind, id, shouldOpenInspector) {
  ui.selection = { kind, id };
  const isInlineBoardView = ui.view === 'canvas' || ui.view === 'panel';
  const activeHostId = ui.view === 'panel' ? 'panel-inline-dock' : 'sld-smart-inline';
  if (kind === 'rcd' && isInlineBoardView && typeof renderInlineRcdEditor === 'function') {
    closeInspector();
    openRightRail();
    renderInlineRcdEditor(id);
    setTimeout(() => { try { document.getElementById(activeHostId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (kind === 'circuit' && isInlineBoardView && typeof renderInlineCircuitEditor === 'function') {
    closeInspector();
    openRightRail();
    renderInlineCircuitEditor(id);
    setTimeout(() => { try { document.getElementById(activeHostId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (kind === 'control' && isInlineBoardView && typeof renderInlineControlModuleEditor === 'function') {
    closeInspector();
    openRightRail();
    renderInlineControlModuleEditor(id);
    setTimeout(() => { try { document.getElementById(activeHostId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (kind === 'main-rcd' && isInlineBoardView && typeof renderInlineMainRcdEditor === 'function') {
    closeInspector();
    openRightRail();
    renderInlineMainRcdEditor();
    setTimeout(() => { try { document.getElementById(activeHostId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (kind === 'panel' && isInlineBoardView && typeof renderInlinePanelEditor === 'function') {
    closeInspector();
    openRightRail();
    renderInlinePanelEditor();
    setTimeout(() => { try { document.getElementById(activeHostId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (shouldOpenInspector) {
    openInspector();
  }
  syncRightSidebarActiveState();
  renderAll();
}

function setView(viewName) {
  ui.view = viewName;
  if (isInspectorOpen()) {
    closeInspector();
  }
  ['canvas', 'panel', 'floorplan', 'table', 'checks', 'boq', 'ev'].forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) {
      if (v === viewName) el.classList.remove('hidden');
      else el.classList.add('hidden');
    }
  });
  // Show the matching tool panel inside unified #app-right-rail
  document.getElementById('sld-tools-sidebar')?.classList.toggle('hidden', viewName !== 'canvas');
  document.getElementById('panel-tools-sidebar')?.classList.toggle('hidden', viewName !== 'panel');
  document.getElementById('fp-tools-sidebar')?.classList.toggle('hidden', viewName !== 'floorplan');

  syncToolsToggleBtn();
  syncInspectorToggleBtn();
  syncRightSidebarActiveState();
  const activeTitleEl = document.getElementById('right-rail-active-title');
  document.querySelectorAll('.view-tab').forEach(btn => {
    const active = btn.getAttribute('data-view') === viewName;
    btn.classList.toggle('is-active', active);
    if (active && activeTitleEl) {
      const fullLbl = btn.querySelector('.tab-lbl-full');
      activeTitleEl.textContent = fullLbl ? fullLbl.textContent : (btn.getAttribute('title') || '');
    }
  });
  if (viewName === 'canvas') setTimeout(refreshSldForViewport, 30);
  else if (viewName === 'panel') { renderPanelView(); setTimeout(fitPanelToViewport, 30); }
  else if (viewName === 'floorplan') setTimeout(refreshFpForViewport, 30);
  else if (viewName === 'boq') renderPricedBOQ();
  else if (viewName === 'ev') renderEvView();
  if (typeof renderSimulationHud === 'function') renderSimulationHud();
}

function addNewCircuit(preferredRcdId, count, keepSelection) {
  const n = Math.max(1, Math.min(24, parseInt(count, 10) || 1));
  const defaultRcd = preferredRcdId || (state.rcdGroups[0] ? state.rcdGroups[0].id : 'none');
  const rcdObj = state.rcdGroups.find(g => g.id === defaultRcd);
  const fixedRcdPhase = (rcdObj && rcdObj.poles === '2P' && ['L1', 'L2', 'L3'].includes(rcdObj.phase)) ? rcdObj.phase : null;
  const startNum = state.circuits.length + 1;
  const phases = ['L1', 'L2', 'L3'];
  const created = [];
  for (let i = 0; i < n; i++) {
    const num = startNum + i;
    const nextPhase = fixedRcdPhase || (state.meta.systemType === '3P' ? phases[(num - 1) % 3] : 'L1');
    created.push({
      id: uid('c'),
      name: `מעגל כוח ${num}`,
      rcdGroupId: defaultRcd,
      device: 'MCB',
      poles: '1P',
      amps: 16,
      curve: 'C',
      phase: nextPhase,
      cableType: 'H07V-U (בצינור)',
      cores: 3,
      crossSection: 2.5,
      install: 'צינור סמוי',
      kw: 2.0,
      icon: 'socket',
      hasSeriesRcd: false
    });
  }
  commitChange(() => {
    created.forEach(c => state.circuits.push(c));
    if (!keepSelection) {
      ui.selection = { kind: 'circuit', id: created[created.length - 1].id };
    }
  });
  if (state.circuits.length === n || n > 1) setTimeout(fitToViewport, 25);
  showToast(n === 1 ? `נוסף מעגל ${startNum}` : `נוספו ${n} מעגלים (${startNum}–${startNum + n - 1})`);
}

function addNewRcdGroup() {
  const idx = state.rcdGroups.length + 1;
  const newG = {
    id: uid('rcd'),
    name: `פחת ${idx}`,
    poles: state.meta.systemType === '3P' ? '4P' : '2P',
    amps: Math.max(40, Number(state.meta.mainBreaker.amps) || 40),
    ma: 30,
    type: 'A'
  };
  commitChange(() => {
    state.rcdGroups.push(newG);
    ui.selection = { kind: 'rcd', id: newG.id };
  });
  if ((ui.view === 'canvas' || ui.view === 'panel') && typeof renderInlineRcdEditor === 'function') {
    closeInspector();
    const sb = document.getElementById(ui.view === 'panel' ? 'panel-tools-sidebar' : 'sld-tools-sidebar');
    if (sb) sb.classList.remove('is-collapsed');
    syncToolsToggleBtn();
    renderInlineRcdEditor(newG.id);
    setTimeout(() => { try { document.getElementById(ui.view === 'panel' ? 'panel-inline-dock' : 'sld-smart-inline')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else if (!isDockedDesktopLayout()) {
    openInspector();
  }
  showToast(`נוספה קבוצת ${newG.name}`);
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2400);
}

// =========================================================================
// EXPORT: SVG / PNG / PRINT / JSON
// =========================================================================
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Priority 3: Excel-compatible UTF-8 BOM CSV Exporters (BOQ & Circuit Schedule)
function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function exportBoqCSV() {
  const boq = buildPricedBOQ();
  const m = state.meta || {};
  const lines = [
    ['פרויקט', m.projectName || '', 'לוח', m.panelName || '', 'תאריך', m.date || ''],
    [],
    ['תחום', 'רכיב / תיאור', 'כמות', 'יחידה', 'חומר ליח׳ (₪)', 'עבודה ליח׳ (₪)', 'סה״כ חומר (₪)', 'סה״כ עבודה (₪)', 'סה״כ שורה (₪)'],
    ...boq.items.map(it => [
      it.groupLabel || '',
      it.name || '',
      it.qty,
      it.unit || 'יח׳',
      it.matUnit.toFixed(2),
      it.labUnit.toFixed(2),
      it.matTotal.toFixed(2),
      it.labTotal.toFixed(2),
      it.rowTotal.toFixed(2)
    ]),
    [],
    ['סיכום חומר', '', '', '', '', '', boq.materialSum.toFixed(2), '', ''],
    ['סיכום עבודה', '', '', '', '', '', '', boq.laborSum.toFixed(2), ''],
    ['סיכום ביניים', '', '', '', '', '', '', '', boq.subtotalBeforeDiscount.toFixed(2)],
    ...(boq.discountPct > 0 ? [[`הנחה (${boq.discountPct}%)`, '', '', '', '', '', '', '', (-boq.discountAmount).toFixed(2)]] : []),
    [`מע״מ (${boq.vatPct}%)`, '', '', '', '', '', '', '', boq.vatAmount.toFixed(2)],
    ['סה״כ לתשלום כולל מע״מ (₪)', '', '', '', '', '', '', '', boq.grandTotal.toFixed(2)]
  ];
  const csv = '\uFEFF' + lines.map(row => row.map(csvCell).join(',')).join('\r\n');
  const safeName = String(m.panelName || 'boq').replace(/[^\w\u0590-\u05FF-]+/g, '_');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `razcad_boq_${safeName}.csv`);
  showToast('כתב הכמויות יוצא לקובץ Excel / CSV בהצלחה!');
}

function exportScheduleCSV() {
  const an = analyzePanel();
  const m = state.meta || {};
  const rcdNameMap = new Map(state.rcdGroups.map((g, i) => [g.id, `-F${i + 1} (${g.name})`]));
  const lines = [
    ['פרויקט', m.projectName || '', 'לוח', m.panelName || '', 'הזנה', m.systemType === '3P' ? `3x${m.mainBreaker.amps}A` : `1x${m.mainBreaker.amps}A`, 'תאריך', m.date || ''],
    [],
    ['קוד IEC', 'תיאור מעגל', 'קבוצת פחת', 'מבטח', 'קטבים', 'זרם (A)', 'אופיין', 'פאזה', 'סוג כבל', 'גידים×חתך', 'הספק (kW)', 'אורך (מ׳)', 'מפל מתח ΔU%', 'Iz מתוקן (A)', 'Zs נמדד (Ω)', 'Zs מותר (Ω)', 'בידוד (MΩ)', 'הערות'],
    ...state.circuits.map((c, idx) => {
      const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, idx) : `-Q${idx + 1}`;
      const vd = an.vdMap.get(c.id);
      const iz = an.izMap.get(c.id);
      const zs = an.zsMap.get(c.id);
      return [
        tag,
        c.name || '',
        c.device === 'RCBO' ? 'משולב פחת (ישיר)' : (rcdNameMap.get(c.rcdGroupId) || 'ישיר'),
        c.device || 'MCB',
        c.poles || '1P',
        c.amps || 16,
        c.curve || 'C',
        c.phase || 'L1',
        c.cableType || '',
        `${c.cores || 3}x${c.crossSection || 2.5}mm²`,
        Number(c.kw || 0).toFixed(2),
        vd ? (vd.lengthM || 15) : (c.lengthM || 15),
        vd ? vd.duPct.toFixed(2) : '',
        iz ? iz.iz.toFixed(1) : '',
        zs && zs.measured !== null ? zs.measured.toFixed(2) : '',
        zs ? zs.zsMax.toFixed(2) : '',
        c.insulMohm || '',
        c.testNotes || ''
      ];
    })
  ];
  const csv = '\uFEFF' + lines.map(row => row.map(csvCell).join(',')).join('\r\n');
  const safeName = String(m.panelName || 'schedule').replace(/[^\w\u0590-\u05FF-]+/g, '_');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `razcad_circuits_${safeName}.csv`);
  showToast('טבלת המעגלים יוצאה לקובץ Excel / CSV בהצלחה!');
}

function exportSVG() {
  const isFp = ui.view === 'floorplan';
  const isEv = ui.view === 'ev';
  const isPanel = ui.view === 'panel';
  const an = analyzePanel();
  const svgText = isEv ? generateEvSLDSVG(calculateEvPlan(), true) : (isPanel ? generatePanelDinSVG(buildPanelDinLayout(an), an, true) : (isFp ? generateFloorPlanSVG(true) : generateSLDSVG(an, true)));
  const fname = isEv ? 'ev_charger_sld.svg' : (isPanel ? 'electrical_panel_din_front.svg' : (isFp ? 'house_electrical_plan.svg' : 'single_line_diagram.svg'));
  downloadBlob(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), fname);
  showToast(isEv ? 'סכמת EV (SVG) הורדה בהצלחה' : (isPanel ? 'חזית לוח החשמל (SVG) הורדה בהצלחה' : (isFp ? 'תכנית הבית הורדה כקובץ SVG' : 'קובץ שרטוט SVG הורד בהצלחה')));
}

function renderPngBlob(cb) {
  const isFp = ui.view === 'floorplan';
  const svgText = isFp ? generateFloorPlanSVG(true) : generateSLDSVG(analyzePanel(), true);
  const w = isFp ? FP_W : lastSvgWidth;
  const h = isFp ? FP_H : lastSvgHeight;
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const outW = img.naturalWidth || w;
    const outH = img.naturalHeight || h;
    const canvas = document.createElement('canvas');
    canvas.width = outW * scale;
    canvas.height = outH * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, outW, outH);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => cb(blob, isFp), 'image/png');
  };
  img.src = url;
}

function exportPNG() {
  renderPngBlob((blob, isFp) => {
    if (blob) downloadBlob(blob, isFp ? 'house_electrical_plan.png' : 'single_line_diagram.png');
    showToast(isFp ? 'תמונת PNG של תכנית הבית הורדה' : 'תמונת PNG ברזולוציה גבוהה הורדה');
  });
}

function sharePNG() {
  renderPngBlob(async (blob, isFp) => {
    if (!blob) return;
    const fname = isFp ? 'house_electrical_plan.png' : 'single_line_diagram.png';
    const file = new File([blob], fname, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: isFp ? `תכנית חשמל — ${state.meta.panelName}` : (state.meta.panelName || 'שרטוט חשמל חד-קווי'),
          text: `${state.meta.panelName} — ${state.meta.projectName}`,
          files: [file]
        });
        showToast('השרטוט שותף בהצלחה');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    downloadBlob(blob, fname);
    showToast('שיתוף ישיר לא נתמך בדפדפן זה — התמונה הורדה');
  });
}

function setPrintPageOrientation(mode) {
  let styleEl = document.getElementById('dynamic-print-page-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'dynamic-print-page-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = mode === 'portrait'
    ? '@media print { @page { size: A4 portrait; margin: 10mm; } }'
    : '@media print { @page { size: A4 landscape; margin: 5mm; } }';
}

function printDiagram() {
  setPrintPageOrientation('landscape');
  const isFp = ui.view === 'floorplan';
  const isEv = ui.view === 'ev';
  const isPanel = ui.view === 'panel';
  const an = analyzePanel();
  const host = document.getElementById('print-sheet-host');
  if (!isEv && !isPanel && !isFp && typeof generateAllSLDSheetsSVG === 'function') {
    const sldSvgs = generateAllSLDSheetsSVG(an);
    host.innerHTML = sldSvgs.length > 1
      ? sldSvgs.map(s => `<div class="print-page">${s}</div>`).join('')
      : sldSvgs[0];
  } else {
    host.innerHTML = isEv ? generateEvSLDSVG(calculateEvPlan(), true) : (isPanel ? generatePanelDinSVG(buildPanelDinLayout(an), an, true) : (isFp ? generateFloorPlanSVG(true) : generateSLDSVG(an, true)));
  }
  setTimeout(() => window.print(), 60);
}

function printEvSLD() {
  setPrintPageOrientation('landscape');
  const host = document.getElementById('print-sheet-host');
  host.innerHTML = `<div class="print-page">${generateEvSLDSVG(calculateEvPlan(), true)}</div>`;
  setTimeout(() => window.print(), 60);
}

function printCustomerQuote() {
  setPrintPageOrientation('portrait');
  const host = document.getElementById('print-sheet-host');
  host.innerHTML = generateQuotePrintHTML();
  setTimeout(() => window.print(), 80);
}

// v71: Pages builder shared by the classic dossier and the Project Booklet (cover + TOC + title blocks)
function buildFullDossierPagesHTML() {
  const analysis = analyzePanel();
  const layout = buildPanelDinLayout(analysis);
  const termSpec = buildPanelTerminalBarsSpec();
  const th = analysis.thermal || calculatePanelThermal(analysis.maxPhaseDemand, analysis.totalKw);
  const fpChecks = analyzeFloorPlanChecks();
  const bom = buildBOM();
  const fpBoq = computeFloorPlanBOQ();
  const floors = ensureFloorPlans();
  const hasEvCirc = state.circuits.some(c => typeof isEvCircuit === 'function' ? isEvCircuit(c) : c.icon === 'ev');
  const sysTxt = state.meta.systemType === '3P' ? `3×${state.meta.mainBreaker.amps}A` : `1×${state.meta.mainBreaker.amps}A`;

  let pageNum = 0;
  let pages = '';

  // Page 1..N: Single-Line Diagram (SLD — auto multi-sheet IEC 61082)
  const sldSheetsSvg = typeof generateAllSLDSheetsSVG === 'function'
    ? generateAllSLDSheetsSVG(analysis)
    : [generateSLDSVG(analysis, true)];
  sldSheetsSvg.forEach((sldSvg, sIdx) => {
    pageNum += 1;
    const sheetSuffix = sldSheetsSvg.length > 1 ? ` (גיליון ${sIdx + 1}/${sldSheetsSvg.length})` : '';
    pages += `<div class="print-page">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f2937;padding-bottom:4px;margin-bottom:6px;direction:rtl;font-size:12px;">
        <strong>עמוד ${pageNum} — סכמה חד-קווית (SLD)${sheetSuffix}: ${esc(state.meta.panelName)} (${esc(state.meta.projectName)})</strong>
        <span style="font-family:monospace;">${esc(sysTxt)} • ${esc(state.meta.earthing)} • מהדורה ${esc(state.meta.rev)} • ${esc(state.meta.date)}</span>
      </div>
      ${sldSvg}
    </div>`;
  });

  // Page 2: Physical DIN Panel Front-View (SI 61439)
  pageNum += 1;
  pages += `<div class="print-page">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f2937;padding-bottom:4px;margin-bottom:6px;direction:rtl;font-size:12px;">
      <strong>עמוד ${pageNum} — חזית לוח חשמל פיזית (DIN — ת״י 61439): ${esc(state.meta.panelName)}</strong>
      <span style="font-family:monospace;">${layout.usedModules}/${layout.totalSlots}M (רזרבה ${layout.sparePct}%) • פסי אפס: ${termSpec.neutralBars.length} • ΔP=${th.totalWatts.toFixed(1)}W/${th.maxWatts}W</span>
    </div>
    ${generatePanelDinSVG(layout, analysis, true)}
  </div>`;

  // Page 3: Circuit Schedule (IEC 81346-2 + ΔU% + Zs) + Engineering Checks & SI 61439 Thermal Summary
  pageNum += 1;
  const allChecks = [
    ...analysis.issues.map(i => ({ sev: i.severity, src: 'לוח', msg: i.msg })),
    ...fpChecks.issues.map(i => ({ sev: i.severity, src: 'תכנית בית', msg: i.msg }))
  ];
  const phaseStrip = state.meta.systemType === '3P'
    ? `L1: ${analysis.phaseAmpsDemand.L1.toFixed(1)}A | L2: ${analysis.phaseAmpsDemand.L2.toFixed(1)}A | L3: ${analysis.phaseAmpsDemand.L3.toFixed(1)}A (חוסר איזון ${analysis.imbalancePct.toFixed(0)}%)`
    : `L1: ${analysis.phaseAmpsDemand.L1.toFixed(1)}A`;
  const dKva = typeof analysis.totalKva === 'number' ? analysis.totalKva : analysis.totalKw;
  const dKvar = typeof analysis.totalKvar === 'number' ? analysis.totalKvar : 0;
  const dCos = typeof analysis.weightedCosPhi === 'number' ? analysis.weightedCosPhi : 0.95;
  pages += `<div class="print-page" style="direction:rtl;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f2937;padding-bottom:4px;margin-bottom:6px;font-size:13px;">
      <strong>עמוד ${pageNum} — טבלת מעגלים (IEC 81346-2), תרמיקה ובדיקות חוק החשמל</strong>
      <span style="font-family:monospace;font-size:11px;">${esc(state.meta.panelName)} • ${state.circuits.length} מעגלים • P=${analysis.totalKw.toFixed(1)}kW | S=${dKva.toFixed(1)}kVA | Q=${dKvar.toFixed(1)}kVAr (cosφ=${dCos.toFixed(2)})</span>
    </div>
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:5px 8px;margin-bottom:7px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:4px;font-size:10.5px;">
      <span><strong>איזון פאזות (RDF ${state.meta.diversityFactor}):</strong> <span style="font-family:monospace;">${esc(phaseStrip)}</span></span>
      <span><strong>הספקים (P / S / Q):</strong> <span style="font-family:monospace;direction:ltr;display:inline-block;">${analysis.totalKw.toFixed(1)}kW / ${dKva.toFixed(1)}kVA / ${dKvar.toFixed(1)}kVAr</span></span>
      <span><strong>פיזור חום (ת״י 61439):</strong> <span style="font-family:monospace;color:${th.ok ? '#15803d' : '#b91c1c'};">${th.totalWatts.toFixed(1)}W / ${th.maxWatts}W (${th.ok ? 'תקין ✓' : 'חריגה ✕'})</span></span>
      <span><strong>פסי אפס מבודדים:</strong> <span style="font-family:monospace;">${termSpec.neutralBars.length}</span></span>
    </div>
    <table class="print-tbl">
      <thead>
        <tr>
          <th>קוד IEC</th><th>תיאור מעגל</th><th>מבטח</th><th>זרם</th><th>פאזה</th><th>כבל / חתך</th><th>הספק (kW)</th><th>מפל מתח ΔU%</th><th>Zs (Ω)</th>
        </tr>
      </thead>
      <tbody>
        ${state.circuits.length ? state.circuits.map((c, idx) => {
          const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, idx) : `-Q${idx + 1}`;
          const vd = analysis.vdMap && analysis.vdMap.get(c.id);
          const zs = analysis.zsMap && analysis.zsMap.get(c.id);
          const vdTxt = vd ? `${vd.duPct.toFixed(1)}% (${vd.lengthM || 15}m)` : '—';
          const zsTxt = zs ? (zs.measured > 0 ? `${zs.measured.toFixed(2)} / ≤${zs.zsMax.toFixed(2)}` : `≤${zs.zsMax.toFixed(2)}`) : '—';
          return `
            <tr>
              <td style="font-family:monospace;font-weight:700;direction:ltr;">${esc(tag)}</td>
              <td>${esc(c.name)}</td>
              <td style="font-family:monospace;">${esc(c.device)} ${esc(c.poles)}</td>
              <td style="font-family:monospace;">${c.amps}A (${esc(c.curve || 'C')})</td>
              <td style="font-family:monospace;">${esc(c.phase)}</td>
              <td style="font-family:monospace;">${esc(c.cableType)} ${c.cores}×${c.crossSection}mm²</td>
              <td style="font-family:monospace;">${Number(c.kw || 0).toFixed(1)}</td>
              <td style="font-family:monospace;color:${vd && !vd.ok ? '#b91c1c' : '#0f172a'};">${esc(vdTxt)}</td>
              <td style="font-family:monospace;color:${zs && zs.status === 'error' ? '#b91c1c' : '#0f172a'};">${esc(zsTxt)}</td>
            </tr>
          `;
        }).join('') : '<tr><td colspan="9">אין מעגלים בלוח</td></tr>'}
      </tbody>
    </table>
    <div style="margin-top:10px;">
      <strong style="font-size:12px;">דוח בדיקות תקינות (לוח חשמל + תכנית בית):</strong>
      ${allChecks.length === 0
        ? '<div style="margin-top:4px;padding:6px;border:1px solid #16a34a;color:#15803d;font-size:11px;">✓ כל הבדיקות עברו בהצלחה — לא נמצאו ליקויים.</div>'
        : `<ul style="margin-top:4px;padding-right:18px;font-size:10.5px;line-height:1.45;">
            ${allChecks.map(ch => `<li><strong>[${ch.src}] ${ch.sev === 'error' ? '⛔ שגיאה:' : '⚠ אזהרה:'}</strong> ${esc(ch.msg)}</li>`).join('')}
          </ul>`}
    </div>
  </div>`;

  // Optional EV Charging SLD Page (when an EV circuit exists in panel)
  if (hasEvCirc) {
    pageNum += 1;
    const evCalc = calculateEvPlan();
    pages += `<div class="print-page">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f2937;padding-bottom:4px;margin-bottom:6px;direction:rtl;font-size:12px;">
        <strong>עמוד ${pageNum} — סכמה ותכנון עמדת טעינה לרכב חשמלי (EV)</strong>
        <span style="font-family:monospace;">${evCalc.cfg.evKw}kW • MCB ${evCalc.evIs3P ? '3P' : '1P'} ${evCalc.evBreakerAmps}A C ${evCalc.evRecommendedKa || 6}kA + RCD Type B • ${evCalc.evIs3P ? 5 : 3}×${evCalc.evCableSec}mm² (${evCalc.cfg.evLengthM}m)</span>
      </div>
      ${generateEvSLDSVG(evCalc, true)}
    </div>`;
  }

  // Floor Plan Pages: One page per Floor Plan (with IEC legend & title block)
  floors.forEach((fl, idx) => {
    pageNum += 1;
    pages += `<div class="print-page">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f2937;padding-bottom:4px;margin-bottom:6px;direction:rtl;font-size:12px;">
        <strong>עמוד ${pageNum} — תכנית חשמל אדריכלית: ${esc(fl.name)}</strong>
        <span style="font-family:monospace;">PLAN-0${idx + 1} • 1m=${Math.round(fpPxPerM(fl))}px</span>
      </div>
      ${generateFloorPlanSVG(true, null, fl, idx)}
    </div>`;
  });

  // Final Page: Complete BOQ (Switchgear + Room-by-Room Points + Cable Length Totals)
  pageNum += 1;
  pages += `<div class="print-page" style="direction:rtl;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1f2937;padding-bottom:4px;margin-bottom:8px;font-size:13px;">
      <strong>עמוד ${pageNum} — כתב כמויות מלא (ציוד לוח, נקודות לפי חדרים וכבלים)</strong>
      <span style="font-family:monospace;font-size:11px;">~${bom.totalDin} מודולי DIN • ${fpBoq.totalPoints} נקודות • ~${fpBoq.totalCableMeters} מ׳ כבל</span>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <div>
        <strong style="font-size:11.5px;">1. כתב כמויות ציוד לוח (BOM)</strong>
        <table class="print-tbl">
          <thead><tr><th>קטגוריה</th><th>מפרט</th><th>כמות</th><th>DIN</th></tr></thead>
          <tbody>
            ${bom.rows.map(r => `<tr><td>${esc(r.category)}</td><td style="font-family:monospace;">${esc(r.spec)}</td><td style="font-family:monospace;font-weight:700;">${r.qty}</td><td style="font-family:monospace;">${r.qty * r.dinPerUnit}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div>
        <strong style="font-size:11.5px;">2. אומדן אורך כבלים וצנרת במטרים</strong>
        <table class="print-tbl">
          <thead><tr><th>סוג כבל</th><th>חתך</th><th>מעגלים</th><th>אורך משוער</th></tr></thead>
          <tbody>
            ${fpBoq.cableRows.length ? fpBoq.cableRows.map(c => `<tr><td>${esc(c.cableType)}</td><td style="font-family:monospace;">${esc(c.spec)}</td><td style="font-family:monospace;">${c.circuitCount}</td><td style="font-family:monospace;font-weight:700;">~${c.meters} מ׳</td></tr>`).join('') : '<tr><td colspan="4">טרם מוקמו נקודות בתכנית הבית</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
    <div style="margin-top:12px;">
      <strong style="font-size:11.5px;">3. פירוט נקודות חשמל לפי קומות וחדרים</strong>
      <table class="print-tbl">
        <thead><tr><th>קומה / חדר</th><th>שקעים</th><th>כוח/IP</th><th>תאורה</th><th>מפסקים</th><th>מיזוג/כבד</th><th>אחר</th><th>סה"כ</th></tr></thead>
        <tbody>
          ${fpBoq.roomRows.length ? fpBoq.roomRows.map(r => `<tr><td>${esc(r.label)}</td><td>${r.socket || '—'}</td><td>${r.power || '—'}</td><td>${r.light || '—'}</td><td>${r.sw || '—'}</td><td>${r.heavy || '—'}</td><td>${r.other || '—'}</td><td style="font-weight:700;">${r.total}</td></tr>`).join('') : '<tr><td colspan="8">טרם הוצבו חדרים או נקודות</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>`;

  return pages;
}

function printFullDossier() {
  setPrintPageOrientation('landscape');
  const pages = buildFullDossierPagesHTML();
  const host = document.getElementById('print-sheet-host');
  host.classList.remove('booklet-mode');
  host.innerHTML = pages;
  setTimeout(() => window.print(), 80);
}

// =========================================================================
// EVENT WIRING
// =========================================================================
document.querySelectorAll('.view-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    setView(btn.getAttribute('data-view'));
    if (window.innerWidth < 768) closeMobileToolsDrawer();
  });
});

document.getElementById('btn-table-add').addEventListener('click', () => {
  const cnt = Math.max(1, Math.min(24, parseInt(document.getElementById('inp-table-add-count').value, 10) || 1));
  addNewCircuit(null, cnt, false);
});
document.getElementById('btn-smart-circuit-canvas').addEventListener('click', () => {
  if (typeof toggleInlineSmartCircuit === 'function') toggleInlineSmartCircuit();
  else openSmartCircuitModal();
});
document.getElementById('btn-smart-circuit-table').addEventListener('click', openSmartCircuitModal);
document.getElementById('btn-add-rcd').addEventListener('click', () => {
  if (typeof toggleInlineNewRcd === 'function') toggleInlineNewRcd();
  else addNewRcdGroup();
});
document.getElementById('btn-sel-panel').addEventListener('click', () => selectEntity('panel', null, true));
document.getElementById('btn-auto-balance').addEventListener('click', () => autoBalancePhases(false));
document.getElementById('btn-checks-autobalance').addEventListener('click', () => autoBalancePhases(false));
document.getElementById('stat-issues-btn').addEventListener('click', () => setView('checks'));

function syncSldDisplayButtons() {
  const btnFull = document.getElementById('btn-sld-mode-full');
  const btnComp = document.getElementById('btn-sld-mode-compact');
  const isComp = Boolean(ui.sldCompact);
  if (btnFull) btnFull.classList.toggle('is-active', !isComp);
  if (btnComp) btnComp.classList.toggle('is-active', isComp);
}

function setSldCompactMode(compact) {
  ui.sldCompact = Boolean(compact);
  ui.showTable = !ui.sldCompact;
  syncSldDisplayButtons();
  renderAll();
  setTimeout(refreshSldForViewport, 20);
}

const btnSldFull = document.getElementById('btn-sld-mode-full');
const btnSldComp = document.getElementById('btn-sld-mode-compact');
if (btnSldFull) btnSldFull.addEventListener('click', () => setSldCompactMode(false));
if (btnSldComp) btnSldComp.addEventListener('click', () => setSldCompactMode(true));
syncSldDisplayButtons();

// Stage 1: Quick Voltage Drop Calculator Wiring
['vdc-sys', 'vdc-type', 'vdc-kw', 'vdc-len', 'vdc-cond', 'vdc-sec'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', renderQuickVdCalc);
    el.addEventListener('change', renderQuickVdCalc);
  }
});
renderQuickVdCalc();

// Stage 1: Before / After Phase Optimizer Modal Wiring
const closePbModal = () => {
  document.getElementById('phase-balance-modal').classList.add('hidden');
  pendingPhasePlan = null;
};
document.getElementById('btn-pb-close').addEventListener('click', closePbModal);
document.getElementById('btn-pb-cancel').addEventListener('click', closePbModal);
document.getElementById('phase-balance-modal').addEventListener('click', (e) => {
  if (e.target.id === 'phase-balance-modal') closePbModal();
});
document.getElementById('btn-pb-apply').addEventListener('click', () => {
  if (pendingPhasePlan && pendingPhasePlan.moves.length > 0) {
    const plan = pendingPhasePlan;
    commitChange(() => {
      state.circuits.forEach(c => {
        if (plan.proposed.has(c.id)) c.phase = plan.proposed.get(c.id);
      });
    });
    showToast(`הפאזות אוזנו! אי-איזון ירד מ-${plan.before.imb.toFixed(0)}% ל-${plan.after.imb.toFixed(0)}%`);
  }
  closePbModal();
});

// Smart Circuit & EV Wizard is docked in the left-side #inspector-panel (wired inside renderInspector)

// Stage 3: Priced BOQ & Customer Quote PDF Modal Controller & Wiring
function renderQuoteModalSummary() {
  const host = document.getElementById('quote-modal-summary');
  if (!host) return;
  const boq = buildPricedBOQ();
  const brandMeta = (typeof BRAND_TIERS !== 'undefined' && BRAND_TIERS[boq.brandTier]) ? BRAND_TIERS[boq.brandTier] : { shortName: 'Hager' };
  const markupTxt = boq.markupPct > 0 ? ` • רווח (${boq.markupPct}%): <strong class="font-mono ltr-num">+${formatILS(boq.markupAmount)}</strong>` : '';
  host.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-[10px] text-[var(--muted-foreground)]">סיכום הצעת מחיר (${boq.items.length} סעיפים • ציוד ${esc(brandMeta.shortName)})</div>
        <div class="text-xs font-medium">חומרים: <strong class="font-mono ltr-num">${formatILS(boq.materialSum)}</strong> • עבודה: <strong class="font-mono ltr-num">${formatILS(boq.laborSum)}</strong>${markupTxt} • לפני מע"מ: <strong class="font-mono ltr-num">${formatILS(boq.netBeforeVat)}</strong></div>
      </div>
      <div class="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-bold font-mono text-sm ltr-num">
        סה"כ כולל מע"מ (${boq.vatPct}%): ${formatILS(boq.grandTotal)}
      </div>
    </div>
  `;
}

function syncQuoteLogoPreview(logoDataUrl) {
  const wrap = document.getElementById('quote-logo-preview-wrap');
  const img = document.getElementById('quote-logo-preview');
  const clr = document.getElementById('btn-quote-logo-clear');
  if (!wrap || !img || !clr) return;
  if (logoDataUrl) {
    img.src = logoDataUrl;
    wrap.classList.remove('hidden');
    clr.classList.remove('hidden');
  } else {
    img.removeAttribute('src');
    wrap.classList.add('hidden');
    clr.classList.add('hidden');
  }
}

function openQuoteModal() {
  const modal = document.getElementById('quote-modal');
  if (!modal) return;
  const prof = loadContractorProfile();
  const q = ensureProjectQuote();
  document.getElementById('inp-q-biz-name').value = prof.businessName || '';
  document.getElementById('inp-q-biz-lic').value = prof.licenseNo || '';
  document.getElementById('inp-q-biz-phone').value = prof.phone || '';
  document.getElementById('inp-q-biz-email').value = prof.email || '';
  syncQuoteLogoPreview(prof.logoDataUrl || '');

  document.getElementById('inp-q-client-name').value = q.clientName || '';
  document.getElementById('inp-q-client-phone').value = q.clientPhone || '';
  document.getElementById('inp-q-site-addr').value = q.siteAddress || '';
  document.getElementById('inp-q-number').value = q.quoteNumber || '';
  document.getElementById('inp-q-valid-days').value = String(q.validDays || 30);
  document.getElementById('inp-q-work-desc').value = (q.workDescription && q.workDescription.trim()) ? q.workDescription : defaultWorkDescription();
  document.getElementById('inp-q-terms').value = q.terms || '';
  document.getElementById('chk-q-show-split').checked = Boolean(q.showSplitToClient);
  const qMarkupEl = document.getElementById('inp-q-markup');
  if (qMarkupEl) qMarkupEl.value = String(q.markupPct || 0);
  document.getElementById('inp-q-discount').value = String(q.discountPct || 0);
  document.getElementById('inp-q-vat').value = String(q.vatPct != null ? q.vatPct : 18);
  renderQuoteModalSummary();
  modal.classList.remove('hidden');
  if (typeof syncQuoteSignaturePad === 'function') syncQuoteSignaturePad();
}

const closeQuoteModal = () => {
  const modal = document.getElementById('quote-modal');
  if (modal) modal.classList.add('hidden');
};

const saveQuoteModalInputs = () => {
  const prof = loadContractorProfile();
  prof.businessName = document.getElementById('inp-q-biz-name').value.trim();
  prof.licenseNo = document.getElementById('inp-q-biz-lic').value.trim();
  prof.phone = document.getElementById('inp-q-biz-phone').value.trim();
  prof.email = document.getElementById('inp-q-biz-email').value.trim();
  const vatVal = Math.max(0, Math.min(30, Number(document.getElementById('inp-q-vat').value) || 0));
  prof.defaultVat = vatVal;
  saveContractorProfile(prof);

  const q = ensureProjectQuote();
  q.clientName = document.getElementById('inp-q-client-name').value.trim();
  q.clientPhone = document.getElementById('inp-q-client-phone').value.trim();
  q.siteAddress = document.getElementById('inp-q-site-addr').value.trim();
  q.quoteNumber = document.getElementById('inp-q-number').value.trim() || q.quoteNumber;
  q.validDays = Math.max(1, Math.min(180, Number(document.getElementById('inp-q-valid-days').value) || 30));
  q.workDescription = document.getElementById('inp-q-work-desc').value;
  q.terms = document.getElementById('inp-q-terms').value;
  q.showSplitToClient = document.getElementById('chk-q-show-split').checked;
  const qMarkupEl = document.getElementById('inp-q-markup');
  if (qMarkupEl) q.markupPct = Math.max(0, Math.min(100, Number(qMarkupEl.value) || 0));
  q.discountPct = Math.max(0, Math.min(50, Number(document.getElementById('inp-q-discount').value) || 0));
  q.vatPct = vatVal;
  renderQuoteModalSummary();
  renderPricedBOQ();
};

const btnQuoteHeader = document.getElementById('btn-quote-header');
if (btnQuoteHeader) btnQuoteHeader.addEventListener('click', openQuoteModal);
document.getElementById('btn-open-quote-modal').addEventListener('click', openQuoteModal);
document.getElementById('btn-quote-close').addEventListener('click', closeQuoteModal);
document.getElementById('btn-quote-cancel').addEventListener('click', closeQuoteModal);
document.getElementById('quote-modal').addEventListener('click', (e) => {
  if (e.target.id === 'quote-modal') closeQuoteModal();
});

['inp-q-biz-name', 'inp-q-biz-lic', 'inp-q-biz-phone', 'inp-q-biz-email', 'inp-q-client-name', 'inp-q-client-phone', 'inp-q-site-addr', 'inp-q-number', 'inp-q-valid-days', 'inp-q-work-desc', 'inp-q-terms', 'chk-q-show-split', 'inp-q-markup', 'inp-q-discount', 'inp-q-vat'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', saveQuoteModalInputs);
    el.addEventListener('change', saveQuoteModalInputs);
  }
});

document.getElementById('btn-quote-logo').addEventListener('click', () => {
  document.getElementById('input-quote-logo').click();
});
document.getElementById('input-quote-logo').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxW = 420, maxH = 180;
      const ratio = Math.min(1, maxW / (img.naturalWidth || maxW), maxH / (img.naturalHeight || maxH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || maxW) * ratio));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || maxH) * ratio));
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      const prof = loadContractorProfile();
      prof.logoDataUrl = dataUrl;
      saveContractorProfile(prof);
      syncQuoteLogoPreview(dataUrl);
      showToast('הלוגו העסקי נשמר בהצלחה');
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});
document.getElementById('btn-quote-logo-clear').addEventListener('click', () => {
  const prof = loadContractorProfile();
  prof.logoDataUrl = '';
  saveContractorProfile(prof);
  syncQuoteLogoPreview('');
  showToast('הלוגו הוסר');
});

const copyWhatsAppQuote = () => {
  const txt = buildWhatsAppQuoteText();
  navigator.clipboard?.writeText(txt)
    .then(() => showToast('סיכום הצעת המחיר הועתק ללוח — מוכן להדבקה בוואטסאפ!'))
    .catch(() => showToast('לא ניתן להעתיק אוטומטית'));
};
document.getElementById('btn-copy-whatsapp-quote').addEventListener('click', copyWhatsAppQuote);
document.getElementById('btn-quote-whatsapp').addEventListener('click', () => {
  saveQuoteModalInputs();
  copyWhatsAppQuote();
});
document.getElementById('btn-quote-print').addEventListener('click', () => {
  saveQuoteModalInputs();
  closeQuoteModal();
  printCustomerQuote();
});

document.getElementById('btn-reset-prices').addEventListener('click', () => {
  const prof = loadContractorProfile();
  prof.priceOverrides = {};
  saveContractorProfile(prof);
  renderPricedBOQ();
  showToast('המחירון אופס למחירי ברירת המחדל בישראל');
});
const boqMarkupInp = document.getElementById('inp-boq-markup');
if (boqMarkupInp) {
  boqMarkupInp.addEventListener('input', (e) => {
    ensureProjectQuote().markupPct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    renderPricedBOQ();
  });
}
document.getElementById('inp-boq-discount').addEventListener('input', (e) => {
  ensureProjectQuote().discountPct = Math.max(0, Math.min(50, Number(e.target.value) || 0));
  renderPricedBOQ();
});
document.getElementById('inp-boq-vat').addEventListener('input', (e) => {
  const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
  ensureProjectQuote().vatPct = v;
  const prof = loadContractorProfile();
  prof.defaultVat = v;
  saveContractorProfile(prof);
  renderPricedBOQ();
});
document.querySelectorAll('#priced-boq-card button[data-add-qitem]').forEach(btn => {
  btn.addEventListener('click', () => {
    const parts = (btn.getAttribute('data-add-qitem') || '').split('|');
    const [name, unit, qty, mat, lab] = parts;
    commitChange(() => {
      ensureProjectQuote().customItems.push({
        id: uid('qi'),
        name: name || 'סעיף עבודה',
        unit: unit || 'קומפלט',
        qty: Number(qty) || 1,
        matUnit: Number(mat) || 0,
        labUnit: Number(lab) || 0
      });
    });
    showToast(`נוסף סעיף "${name}" לכתב הכמויות`);
  });
});
document.getElementById('btn-add-custom-qitem').addEventListener('click', () => {
  commitChange(() => {
    ensureProjectQuote().customItems.push({
      id: uid('qi'),
      name: 'עבודות חשמל נוספות / שונות',
      unit: 'קומפלט',
      qty: 1,
      matUnit: 200,
      labUnit: 450
    });
  });
  showToast('נוסף סעיף מותאם אישית — ניתן לערוך את השם והמחיר בטבלה');
});

// EV Charger Planner Event Wiring
const syncEvInputsToState = () => {
  const s = ensureEvConfig();
  s.evEnabled = document.getElementById('chk-ev-enabled').checked;
  s.evKw = Number(document.getElementById('inp-ev-kw').value) || 11;
  s.evLengthM = Math.max(3, Math.min(150, Number(document.getElementById('inp-ev-len').value) || 25));
  s.evConductor = document.getElementById('inp-ev-cond').value === 'Al' ? 'Al' : 'Cu';
  s.evDlm = document.getElementById('chk-ev-dlm').checked;
  renderEvView();
  renderPricedBOQ();
};

['chk-ev-enabled', 'inp-ev-kw', 'inp-ev-len', 'inp-ev-cond', 'chk-ev-dlm'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', syncEvInputsToState);
    el.addEventListener('change', syncEvInputsToState);
  }
});

document.querySelectorAll('#view-ev button[data-ev-preset]').forEach(btn => {
  btn.addEventListener('click', () => {
    const kw = Number(btn.getAttribute('data-ev-preset')) || 11;
    commitChange(() => {
      const s = ensureEvConfig();
      s.evEnabled = true;
      s.evKw = kw;
    });
    showToast(`נטענה תצורת עמדת טעינה ${kw}kW — ניתן לסנכרן ללוח בלחיצה!`);
  });
});
document.getElementById('btn-ev-sync-panel').addEventListener('click', () => {
  const desc = syncEvOnlyToMainPanel();
  showToast(`עמדת טעינה ${desc} נוספה/עודכנה בלוח הראשי!`);
});
document.getElementById('btn-ev-export-svg').addEventListener('click', () => {
  const svgText = generateEvSLDSVG(calculateEvPlan(), true);
  downloadBlob(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), 'ev_charger_sld.svg');
  showToast('סכמת EV (SVG) הורדה בהצלחה');
});
document.getElementById('btn-ev-print').addEventListener('click', printEvSLD);

// Electrical Panel Tab Event Listeners (Physical DIN Rail Front View & 1:1 Labels)
function exportPanelDinSvg() {
  const an = analyzePanel();
  const svgText = generatePanelDinSVG(buildPanelDinLayout(an), an, true);
  downloadBlob(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), 'electrical_panel_din_front.svg');
  showToast('חזית לוח החשמל (SVG) הורדה בהצלחה');
}
document.getElementById('btn-panel-smart-circuit').addEventListener('click', () => {
  if (typeof toggleInlineSmartCircuit === 'function') toggleInlineSmartCircuit();
  else openSmartCircuitModal();
});
document.getElementById('btn-panel-add-rcd').addEventListener('click', () => {
  if (typeof toggleInlineNewRcd === 'function') toggleInlineNewRcd();
  else addNewRcdGroup();
});

// Panel CAD Viewport Pan, Pinch-Zoom & Wheel Zoom
const panelVp = document.getElementById('panel-viewport');
const panelPointers = new Map();
let panelDragStart = null;
let panelPinchStart = null;

window.addEventListener('resize', () => {
  if (ui.view === 'panel' && typeof refreshPanelForViewport === 'function') refreshPanelForViewport();
});

if (panelVp) {
  panelVp.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    panelPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (panelPointers.size === 1) {
      panelDragMoved = false;
      panelDragStart = { x: e.clientX, y: e.clientY, panX: panelPanX, panY: panelPanY };
      if (!panelVp.classList.contains('pan-locked')) panelVp.classList.add('grabbing');
    } else if (panelPointers.size === 2) {
      const pts = Array.from(panelPointers.values());
      const mid = toLocalPoint(panelVp, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      panelPinchStart = {
        dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
        midX: mid.x,
        midY: mid.y,
        zoom: panelZoom, panX: panelPanX, panY: panelPanY
      };
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!panelPointers.has(e.pointerId)) return;
    panelPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (panelPointers.size === 2 && panelPinchStart) {
      const pts = Array.from(panelPointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const mid = toLocalPoint(panelVp, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      const nextZ = Math.max(panelBaseZoom, Math.min(panelBaseZoom * 5, panelPinchStart.zoom * (dist / panelPinchStart.dist)));
      panelPanX = mid.x - (panelPinchStart.midX - panelPinchStart.panX) * (nextZ / panelPinchStart.zoom);
      panelPanY = mid.y - (panelPinchStart.midY - panelPinchStart.panY) * (nextZ / panelPinchStart.zoom);
      panelZoom = nextZ;
      panelDragMoved = true;
      applyPanelTransform();
    } else if (panelPointers.size === 1 && panelDragStart) {
      if (panelVp.classList.contains('pan-locked')) return;
      const d = toLocalDelta(e.clientX - panelDragStart.x, e.clientY - panelDragStart.y);
      if (Math.hypot(d.dx, d.dy) > 4) panelDragMoved = true;
      if (panelDragMoved) {
        panelPanX = panelDragStart.panX + d.dx;
        panelPanY = panelDragStart.panY + d.dy;
        applyPanelTransform();
      }
    }
  });
  const onPanelPtrEnd = (e) => {
    if (!panelPointers.has(e.pointerId)) return;
    panelPointers.delete(e.pointerId);
    if (panelPointers.size < 2) panelPinchStart = null;
    if (panelPointers.size === 0) {
      panelDragStart = null;
      panelVp.classList.remove('grabbing');
      setTimeout(() => { panelDragMoved = false; }, 30);
    }
  };
  window.addEventListener('pointerup', onPanelPtrEnd);
  window.addEventListener('pointercancel', onPanelPtrEnd);
  panelVp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const pt = toLocalPoint(panelVp, e.clientX, e.clientY);
    const prevZ = panelZoom;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    panelZoom = Math.max(panelBaseZoom, Math.min(panelBaseZoom * 5, prevZ * factor));
    panelPanX = pt.x - (pt.x - panelPanX) * (panelZoom / prevZ);
    panelPanY = pt.y - (pt.y - panelPanY) * (panelZoom / prevZ);
    applyPanelTransform();
  }, { passive: false });
}

document.getElementById('btn-undo')?.addEventListener('click', undo);
document.getElementById('btn-redo')?.addEventListener('click', redo);

// Export dropdown
const exportBtn = document.getElementById('btn-export-menu');
const exportMenu = document.getElementById('export-dropdown');
exportBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  updateSavedProjectsBadge();
  exportMenu.classList.toggle('hidden');
});
document.addEventListener('click', () => exportMenu.classList.add('hidden'));

document.getElementById('act-open-projects').addEventListener('click', openProjectsModal);
const sldProjBtn = document.getElementById('btn-sld-projects');
if (sldProjBtn) sldProjBtn.addEventListener('click', openProjectsModal);
document.getElementById('act-save-to-library').addEventListener('click', () => saveCurrentProjectToLibrary(false));
const projectsModalEl = document.getElementById('projects-modal');
document.getElementById('btn-projects-close').addEventListener('click', () => projectsModalEl.classList.add('hidden'));
projectsModalEl.addEventListener('click', (e) => { if (e.target === projectsModalEl) projectsModalEl.classList.add('hidden'); });
document.getElementById('btn-projects-save-cur').addEventListener('click', () => saveCurrentProjectToLibrary(false));
document.getElementById('inp-projects-search').addEventListener('input', renderProjectsModal);
document.getElementById('btn-projects-new-empty').addEventListener('click', () => {
  commitChange(() => {
    state = createEmptyBoard();
    ui.selection = { kind: 'panel', id: null };
  });
  projectsModalEl.classList.add('hidden');
  setTimeout(fitToViewport, 40);
  showToast('נפתח קובץ שרטוט ריק');
});
updateSavedProjectsBadge();

document.getElementById('act-new-empty').addEventListener('click', () => {
  commitChange(() => {
    state = createEmptyBoard();
    ui.selection = { kind: 'panel', id: null };
  });
  setTimeout(fitToViewport, 40);
  showToast('נפתח קובץ שרטוט ריק');
});
document.getElementById('act-export-svg').addEventListener('click', exportSVG);
document.getElementById('act-export-dxf').addEventListener('click', () => {
  // v71: context-aware DXF — SLD / DIN panel / EV schematics via the generic SVG→DXF converter
  if (ui.view !== 'floorplan' && typeof exportActiveViewDXF === 'function') {
    exportActiveViewDXF();
    return;
  }
  const dxf = generateProjectDXF();
  const flName = (ensureFloorPlan().name || 'floorplan').replace(/\s+/g, '_');
  downloadBlob(new Blob([dxf], { type: 'application/dxf;charset=utf-8' }), `razcad_${flName}.dxf`);
  showToast('קובץ AutoCAD (.dxf) יוצא בהצלחה בשכבות תקניות!');
});
document.getElementById('act-export-png').addEventListener('click', exportPNG);
document.getElementById('act-share-png').addEventListener('click', sharePNG);
document.getElementById('act-print').addEventListener('click', printDiagram);
document.getElementById('act-print-stickers')?.addEventListener('click', () => {
  if (typeof openPanelStickersPrint === 'function') openPanelStickersPrint();
});
document.getElementById('act-print-dossier').addEventListener('click', printFullDossier);
document.getElementById('act-open-inspection').addEventListener('click', openInspectionModal);
document.getElementById('act-print-quote').addEventListener('click', openQuoteModal);
document.getElementById('btn-checks-dossier').addEventListener('click', printFullDossier);
document.getElementById('btn-checks-autofix-all').addEventListener('click', autoFixAllIssues);
document.getElementById('btn-open-inspection').addEventListener('click', openInspectionModal);
const inspModalEl = document.getElementById('inspection-modal');
document.getElementById('btn-insp-close').addEventListener('click', () => inspModalEl.classList.add('hidden'));
document.getElementById('btn-insp-cancel').addEventListener('click', () => inspModalEl.classList.add('hidden'));
inspModalEl.addEventListener('click', (e) => { if (e.target === inspModalEl) inspModalEl.classList.add('hidden'); });
document.getElementById('btn-insp-print').addEventListener('click', printInspectionProtocol);
document.getElementById('inp-amb-temp').addEventListener('change', (e) => {
  commitChange(() => { state.meta.ambientTempC = Number(e.target.value) || 30; });
});
document.getElementById('inp-cable-group').addEventListener('change', (e) => {
  commitChange(() => { state.meta.cableGrouping = Number(e.target.value) || 1; });
});
// Priority 3: Excel / CSV Exporters, Sub-Panels & Manual DIN Reorder
document.getElementById('act-export-boq-csv').addEventListener('click', exportBoqCSV);
document.getElementById('act-export-sched-csv').addEventListener('click', exportScheduleCSV);
document.getElementById('btn-boq-export-csv').addEventListener('click', exportBoqCSV);
document.getElementById('btn-table-export-csv').addEventListener('click', exportScheduleCSV);
document.getElementById('btn-sld-add-subpanel')?.addEventListener('click', addSubPanel);
document.getElementById('btn-panel-add-subpanel')?.addEventListener('click', addSubPanel);
document.getElementById('btn-boards-bar-add')?.addEventListener('click', addSubPanel);
const btnBoardsTree = document.getElementById('btn-boards-bar-tree');
if (btnBoardsTree) btnBoardsTree.addEventListener('click', () => { if (typeof openRiserTreeModal === 'function') openRiserTreeModal(); });
document.getElementById('btn-sld-riser-tree')?.addEventListener('click', () => { if (typeof toggleInlineBoardTree === 'function') toggleInlineBoardTree(); });
document.getElementById('btn-panel-riser-tree')?.addEventListener('click', () => { if (typeof toggleInlineBoardTree === 'function') toggleInlineBoardTree(); });
const riserModal = document.getElementById('riser-tree-modal');
if (riserModal) {
  const closeRiser = () => riserModal.classList.add('hidden');
  const rc = document.getElementById('btn-riser-close');
  const rcan = document.getElementById('btn-riser-cancel');
  const rpr = document.getElementById('btn-riser-print');
  if (rc) rc.addEventListener('click', closeRiser);
  if (rcan) rcan.addEventListener('click', closeRiser);
  riserModal.addEventListener('click', (e) => { if (e.target === riserModal) closeRiser(); });
  if (rpr) rpr.addEventListener('click', () => {
    setPrintPageOrientation('landscape');
    const host = document.getElementById('print-sheet-host');
    host.classList.remove('booklet-mode');
    host.innerHTML = `<div class="print-page">${generateRiserDiagramSVG(true)}</div>`;
    setTimeout(() => window.print(), 60);
  });
}
document.getElementById('btn-panel-move-right').addEventListener('click', () => moveSelectedDinItem(1));
document.getElementById('btn-panel-move-left').addEventListener('click', () => moveSelectedDinItem(-1));
document.getElementById('btn-panel-reset-order').addEventListener('click', resetDinOrder);
document.getElementById('btn-panel-print-labels')?.addEventListener('click', () => {
  if (typeof printPanelLabels === 'function') printPanelLabels();
});
document.getElementById('btn-panel-wire-list')?.addEventListener('click', () => {
  if (typeof openEplanWireTerminalModal === 'function') openEplanWireTerminalModal();
});
['btn-sld-comp-lib', 'btn-panel-comp-lib'].forEach(id => {
  document.getElementById(id)?.addEventListener('click', () => {
    if (typeof openComponentLibraryModal === 'function') openComponentLibraryModal();
  });
});
['btn-sld-full-dossier', 'btn-panel-full-dossier', 'btn-checks-full-dossier', 'btn-footer-quick-pdf'].forEach(id => {
  document.getElementById(id)?.addEventListener('click', () => {
    if (typeof printFullInstallationDossier === 'function') printFullInstallationDossier();
  });
});
document.getElementById('btn-footer-quick-save')?.addEventListener('click', () => {
  if (typeof saveCurrentProjectToLibrary === 'function') saveCurrentProjectToLibrary(false);
});

// v224 Example 2: Expand-Under-Menu Right Panel (all menus stay visible; sub-panel opens directly under clicked menu with colored branch line)
const RAIL_BRANCH_MAP = {
  panel: {
    'smart':           { btn: 'btn-panel-smart-circuit', accent: '#2563eb' },
    'new-rcd':         { btn: 'btn-panel-add-rcd',       accent: '#059669' },
    'din-accessories': { btn: 'btn-panel-comp-lib',      accent: '#d97706' },
    'board-tree':      { btn: 'btn-panel-riser-tree',    accent: '#7c3aed' },
    'panel-config':    { btn: 'btn-panel-config',        accent: '#64748b' },
    'panel-export':    { btn: 'btn-panel-export',        accent: '#0284c7' }
  },
  sld: {
    'smart':           { btn: 'btn-smart-circuit-canvas', accent: '#2563eb' },
    'new-rcd':         { btn: 'btn-add-rcd',              accent: '#059669' },
    'panel':           { btn: 'btn-sel-panel',            accent: '#0284c7' },
    'phase-balance':   { btn: 'btn-auto-balance',         accent: '#d97706' },
    'din-accessories': { btn: 'btn-sld-comp-lib',         accent: '#d97706' },
    'board-tree':      { btn: 'btn-sld-riser-tree',       accent: '#7c3aed' }
  }
};

function syncInlineBranchDock(target) {
  const t = target === 'panel' ? 'panel' : 'sld';
  const toolsPane = document.querySelector(`[data-rail-pane="${t}:tools"]`);
  const inlineEl = document.getElementById(t === 'panel' ? 'panel-inline-dock' : 'sld-smart-inline');
  if (!toolsPane || !inlineEl) return;

  toolsPane.classList.remove('is-hidden');
  toolsPane.querySelectorAll('.is-branch-open').forEach(b => b.classList.remove('is-branch-open'));

  if (inlineEl.classList.contains('hidden')) return;

  const rawMode = inlineEl.getAttribute('data-inline-mode') || (typeof ui !== 'undefined' && ui.inspectorSection ? ui.inspectorSection : '');
  const mapEntry = (RAIL_BRANCH_MAP[t] || {})[rawMode] || null;
  const anchorBtn = mapEntry ? document.getElementById(mapEntry.btn) : null;

  if (anchorBtn && anchorBtn.parentElement === toolsPane) {
    inlineEl.style.setProperty('--branch-accent', mapEntry.accent || 'var(--primary)');
    anchorBtn.classList.add('is-branch-open');
    if (anchorBtn.nextElementSibling !== inlineEl) {
      anchorBtn.insertAdjacentElement('afterend', inlineEl);
    }
  } else {
    // Selected breaker/RCD editor -> neatly open at the very top while ALL menu buttons remain visible below!
    inlineEl.style.setProperty('--branch-accent', '#0284c7');
    if (toolsPane.firstElementChild !== inlineEl) {
      toolsPane.prepend(inlineEl);
    }
  }
  setTimeout(() => {
    try { (anchorBtn || inlineEl).scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
  }, 20);
}

// Keep setRailModeTab alias for full backwards compatibility
function setRailModeTab(target, tab) {
  syncInlineBranchDock(target);
}

// Toggle-to-close: clicking an already-expanded menu button folds its sub-panel cleanly
['panel', 'sld'].forEach(t => {
  const entries = Object.values(RAIL_BRANCH_MAP[t] || {});
  entries.forEach(({ btn }) => {
    const btnEl = document.getElementById(btn);
    if (!btnEl) return;
    btnEl.addEventListener('click', (e) => {
      const inlineEl = document.getElementById(t === 'panel' ? 'panel-inline-dock' : 'sld-smart-inline');
      if (btnEl.classList.contains('is-branch-open') && inlineEl && !inlineEl.classList.contains('hidden')) {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (typeof closeInspector === 'function') closeInspector();
        inlineEl.classList.add('hidden');
        inlineEl.removeAttribute('data-inline-mode');
        syncInlineBranchDock(t);
      }
    }, true);
  });
});

[
  { target: 'sld', id: 'sld-smart-inline' },
  { target: 'panel', id: 'panel-inline-dock' }
].forEach(({ target, id }) => {
  const el = document.getElementById(id);
  if (!el || typeof MutationObserver === 'undefined') return;
  const obs = new MutationObserver(() => {
    syncInlineBranchDock(target);
  });
  obs.observe(el, { attributes: true, attributeFilter: ['class', 'data-inline-mode'], childList: true });
});
document.getElementById('act-save-json').addEventListener('click', () => {
  downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'sld_project.json');
  showToast('קובץ פרויקט JSON נשמר');
});
document.getElementById('act-load-json').addEventListener('click', () => {
  document.getElementById('input-load-json').click();
});
document.getElementById('input-load-json').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || !parsed.meta || !Array.isArray(parsed.circuits)) throw new Error('Invalid');
      commitChange(() => {
        state = parsed;
        ensureFloorPlans();
        ui.selection = { kind: 'panel', id: null };
      });
      setTimeout(() => {
        if (ui.view === 'floorplan') refreshFpForViewport();
        else refreshSldForViewport();
      }, 40);
      showToast('הפרויקט נטען בהצלחה');
    } catch {
      showToast('שגיאה: קובץ JSON לא תקין');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

// Table filters
document.getElementById('table-search').addEventListener('input', (e) => {
  ui.search = e.target.value;
  renderScheduleTable(analyzePanel());
});
document.getElementById('table-filter-phase').addEventListener('change', (e) => {
  ui.filterPhase = e.target.value;
  renderScheduleTable(analyzePanel());
});

// Copy Panel BOM
document.getElementById('btn-copy-bom').addEventListener('click', () => {
  const bom = buildBOM();
  const text = [
    `כתב כמויות - ${state.meta.panelName} (${state.meta.projectName})`,
    '----------------------------------------',
    ...bom.rows.map(r => `${r.qty}x  ${r.spec}  [${r.category}]`),
    '----------------------------------------',
    `סה"כ מודולי DIN: ${bom.totalDin}`
  ].join('\n');
  navigator.clipboard?.writeText(text).then(() => showToast('רשימת הציוד הועתקה ללוח')).catch(() => showToast('לא ניתן להעתיק אוטומטית'));
});

// Copy Floor Plan Room BOQ & Cable Totals
document.getElementById('btn-copy-fp-boq').addEventListener('click', () => {
  const fpBoq = computeFloorPlanBOQ();
  const lines = [
    `כתב כמויות נקודות וכבלים - ${state.meta.projectName} (${state.meta.panelName})`,
    '========================================',
    'פירוט נקודות לפי קומות וחדרים:',
    ...fpBoq.roomRows.map(r => `• ${r.label}: סה"כ ${r.total} (שקעים:${r.socket}, כוח/IP:${r.power}, תאורה:${r.light}, מפסקים:${r.sw}, כבד:${r.heavy}, אחר:${r.other})`),
    '----------------------------------------',
    'אומדן אורך כבלים במטרים:',
    ...fpBoq.cableRows.map(c => `• ${c.cableType} ${c.spec} (${c.circuitCount} מעגלים): ~${c.meters} מ׳`),
    '========================================',
    `סה"כ נקודות: ${fpBoq.totalPoints} | סה"כ כבלים משוער: ~${fpBoq.totalCableMeters} מ׳`
  ];
  navigator.clipboard?.writeText(lines.join('\n')).then(() => showToast('כתב הכמויות הועתק ללוח')).catch(() => showToast('לא ניתן להעתיק אוטומטית'));
});

// Right-side tools sidebar toggle (Desktop collapsible + Mobile right drawer)
document.getElementById('btn-toggle-tools')?.addEventListener('click', toggleToolsSidebar);
document.getElementById('btn-rail-reopen')?.addEventListener('click', toggleToolsSidebar);
document.getElementById('tools-drawer-backdrop').addEventListener('click', () => {
  closeMobileToolsDrawer();
  if (!isDockedDesktopLayout()) closeInspector();
});
document.querySelectorAll('.btn-close-tools-drawer').forEach(btn => btn.addEventListener('click', closeMobileToolsDrawer));
const INLINE_DOCK_BTN_IDS = new Set([
  'btn-smart-circuit-canvas', 'btn-add-rcd', 'btn-sel-panel', 'btn-auto-balance',
  'btn-sld-riser-tree', 'btn-panel-smart-circuit', 'btn-panel-add-rcd', 'btn-panel-riser-tree'
]);
document.querySelectorAll('.sld-sidebar .sld-tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.hasAttribute('data-sub-panel') || INLINE_DOCK_BTN_IDS.has(btn.id)) return;
    if (!isDockedDesktopLayout()) closeMobileToolsDrawer();
  });
});

// Inspector toggle (removed from top header in v121; guarded for safety)
document.getElementById('btn-toggle-inspector')?.addEventListener('click', () => {
  if (ui.view === 'canvas') {
    const inlineHost = document.getElementById('sld-smart-inline');
    if (inlineHost && !inlineHost.classList.contains('hidden')) {
      inlineHost.classList.add('hidden');
      inlineHost.removeAttribute('data-inline-mode');
    } else if (typeof renderInlinePanelEditor === 'function') {
      selectEntity('panel', null, true);
    }
    return;
  }
  if (!isInspectorOpen()) {
    if (ui.selection.kind === 'none') {
      ui.selection = { kind: 'panel', id: null };
      renderAll();
    }
    openInspector();
  } else {
    closeInspector();
  }
});
document.getElementById('btn-close-inspector').addEventListener('click', closeInspector);

// Keyboard shortcuts (Undo/Redo + Pro-CAD Floor Plan Controls)
window.addEventListener('keydown', (e) => {
  // Close active modals or Smart Circuit sidebar on Escape even while focused inside inputs
  if (e.key === 'Escape') {
    for (const mid of ['quote-modal', 'wall-elev-modal', 'phase-balance-modal']) {
      const m = document.getElementById(mid);
      if (m && !m.classList.contains('hidden')) {
        m.classList.add('hidden');
        return;
      }
    }
    if (ui.selection && (ui.selection.kind === 'smart-circuit' || ui.selection.kind === 'tool-sub')) {
      closeInspector();
      return;
    }
  }

  const tag = document.activeElement ? document.activeElement.tagName : '';
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
  if (typing) return;

  const keyLow = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && keyLow === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo(); else undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && keyLow === 'y') {
    e.preventDefault();
    redo();
    return;
  }

  if (ui.view !== 'floorplan') return;

  // Spacebar hold = temporary Pan
  if (e.code === 'Space' && !e.repeat) {
    e.preventDefault();
    ui.fpSpacePan = true;
    fpViewport.style.cursor = 'grab';
    return;
  }
  if (e.key === 'Enter' && ui.fpPolyDraft && ui.fpPolyDraft.pts.length >= 2) {
    e.preventDefault();
    finishFpPolyDraft();
    return;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (ui.fpPolyDraft) { ui.fpPolyDraft = null; renderFloorPlan(); return; }
    if (ui.fpWireFromId) { ui.fpWireFromId = null; renderFloorPlan(); return; }
    if (ui.fpMultiSel && ui.fpMultiSel.length > 0) {
      ui.fpMultiSel = [];
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      renderFloorPlan();
      return;
    }
    if (ui.fpTool !== 'select') setFpTool('select');
    return;
  }
  if ((e.ctrlKey || e.metaKey) && keyLow === 'd') {
    e.preventDefault();
    duplicateFpMultiSelection();
    return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if ((ui.fpMultiSel && ui.fpMultiSel.length > 0) || (ui.selection.kind && ui.selection.kind.startsWith('fp-'))) {
      e.preventDefault();
      deleteFpMultiSelection();
    }
    return;
  }
  if (keyLow === 'f' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    fitFpToViewport();
    return;
  }
  if (keyLow === 'r' && !e.ctrlKey && !e.metaKey) {
    const locks = ui.fpLocks || {};
    if (ui.selection.kind === 'fp-point' && !locks.electrical) {
      e.preventDefault();
      commitChange(() => {
        const p = ensureFloorPlan().points.find(x => x.id === ui.selection.id);
        if (p) p.angle = ((Number(p.angle) || 0) + 90) % 360;
      });
    } else if (ui.selection.kind === 'fp-furn' && !locks.furniture) {
      e.preventDefault();
      commitChange(() => {
        const f = ensureFloorPlan().furniture.find(x => x.id === ui.selection.id);
        if (f) { const t = f.w; f.w = f.h; f.h = t; f.rot = ((f.rot || 0) + 90) % 360; }
      });
    } else if (ui.selection.kind === 'fp-opening' && !locks.structure) {
      e.preventDefault();
      commitChange(() => {
        const o = ensureFloorPlan().openings.find(x => x.id === ui.selection.id);
        if (o) o.orient = o.orient === 'v' ? 'h' : 'v';
      });
    }
    return;
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const pxM = fpPxPerM(ensureFloorPlan());
    const stepPx = Math.max(1, Math.round((e.shiftKey ? 0.20 : 0.05) * pxM));
    const dx = e.key === 'ArrowRight' ? stepPx : (e.key === 'ArrowLeft' ? -stepPx : 0);
    const dy = e.key === 'ArrowDown' ? stepPx : (e.key === 'ArrowUp' ? -stepPx : 0);
    if (nudgeFpSelection(dx, dy)) e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && ui.fpSpacePan) {
    ui.fpSpacePan = false;
    fpViewport.style.cursor = '';
  }
});

function handleViewportResize() {
  syncForceLandscapeMode();
  syncToolsToggleBtn();
  syncInspectorToggleBtn();
  if (ui.view === 'canvas') refreshSldForViewport();
  else if (ui.view === 'panel' && typeof refreshPanelForViewport === 'function') refreshPanelForViewport();
  else if (ui.view === 'floorplan') refreshFpForViewport();
}
window.addEventListener('resize', handleViewportResize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', handleViewportResize);
}

// Smooth rotated touch-scroll (vertical + horizontal) with inertial momentum for all scrollable views/sidebars/modals in force-landscape-rot
let lastRotScrollDragTs = 0;
function attachRotatedTouchScroll(el) {
  if (!el || el.dataset.rotScrollBound) return;
  el.dataset.rotScrollBound = '1';
  let active = false, axis = '', startX = 0, startY = 0, prevX = 0, prevY = 0, lastTs = 0, vel = 0, rafId = 0;
  const stopMomentum = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } };
  el.addEventListener('touchstart', (e) => {
    if (!isForceLandscapeRotated() || e.touches.length !== 1) return;
    const tEl = e.target;
    if (tEl && tEl.tagName === 'INPUT' && tEl.type === 'range') return;
    stopMomentum();
    const t = e.touches[0];
    active = true;
    axis = '';
    startX = prevX = t.clientX;
    startY = prevY = t.clientY;
    lastTs = performance.now();
    vel = 0;
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!active || !isForceLandscapeRotated() || e.touches.length !== 1) return;
    const t = e.touches[0];
    const canY = el.scrollHeight > el.clientHeight + 1;
    const canX = el.scrollWidth > el.clientWidth + 1;
    if (!canY && !canX) return;
    if (!axis) {
      const total = toLocalDelta(t.clientX - startX, t.clientY - startY);
      if (Math.abs(total.dy) < 6 && Math.abs(total.dx) < 6) return;
      if (Math.abs(total.dy) >= Math.abs(total.dx) && canY) axis = 'y';
      else if (Math.abs(total.dx) > Math.abs(total.dy) && canX) axis = 'x';
      else if (canY) axis = 'y';
      else if (canX) axis = 'x';
      else { active = false; return; }
    }
    e.preventDefault();
    const now = performance.now();
    lastRotScrollDragTs = now;
    const step = toLocalDelta(t.clientX - prevX, t.clientY - prevY);
    const dt = Math.max(8, now - lastTs);
    if (axis === 'y') {
      el.scrollTop -= step.dy;
      vel = (-step.dy / dt) * 16;
    } else {
      el.scrollLeft -= step.dx;
      vel = (-step.dx / dt) * 16;
    }
    prevX = t.clientX;
    prevY = t.clientY;
    lastTs = now;
  }, { passive: false });
  const onEnd = () => {
    if (!active) return;
    active = false;
    if (axis) lastRotScrollDragTs = performance.now();
    if (!axis || Math.abs(vel) < 0.6) return;
    const glideAxis = axis;
    let v = Math.max(-36, Math.min(36, vel));
    const stepGlide = () => {
      if (Math.abs(v) < 0.35) { rafId = 0; return; }
      if (glideAxis === 'y') {
        const before = el.scrollTop;
        el.scrollTop += v;
        if (Math.abs(el.scrollTop - before) < 0.1) { rafId = 0; return; }
      } else {
        const before = el.scrollLeft;
        el.scrollLeft += v;
        if (Math.abs(el.scrollLeft - before) < 0.1) { rafId = 0; return; }
      }
      v *= 0.92;
      rafId = requestAnimationFrame(stepGlide);
    };
    rafId = requestAnimationFrame(stepGlide);
  };
  el.addEventListener('touchend', onEnd, { passive: true });
  el.addEventListener('touchcancel', onEnd, { passive: true });
}
document.querySelectorAll(
  '.sld-sidebar, #inspector-body, #rot-select-list, #export-dropdown, #view-checks, #view-boq, #view-ev, #view-table .overflow-auto, #checks-list, #fp-checks-list, #wall-elev-host, #phase-balance-body, #quote-modal-body'
).forEach(attachRotatedTouchScroll);

// Upright In-App Text/Number Prompt Modal (replaces sideways Android window.prompt dialogs)
let pendingPromptCb = null;
const rotPromptOverlay = document.getElementById('rot-prompt-overlay');
const rotPromptTitle = document.getElementById('rot-prompt-title');
const rotPromptLabel = document.getElementById('rot-prompt-label');
const rotPromptInput = document.getElementById('rot-prompt-input');
const rotPromptOk = document.getElementById('btn-rot-prompt-ok');
const rotPromptCancel = document.getElementById('btn-rot-prompt-cancel');
const rotPromptClose = document.getElementById('btn-rot-prompt-close');

function closeUprightPrompt() {
  pendingPromptCb = null;
  if (rotPromptOverlay) rotPromptOverlay.classList.add('hidden');
}

function openUprightPrompt({ title, label, defaultValue, inputType, placeholder, onConfirm }) {
  if (!rotPromptOverlay || !rotPromptInput) {
    const fallback = window.prompt(label || title || '', defaultValue ?? '');
    if (fallback !== null && onConfirm) onConfirm(fallback);
    return;
  }
  pendingPromptCb = onConfirm || null;
  if (rotPromptTitle) rotPromptTitle.textContent = title || 'הזנת ערך';
  if (rotPromptLabel) rotPromptLabel.textContent = label || '';
  rotPromptInput.type = inputType || 'text';
  if (inputType === 'number') {
    rotPromptInput.setAttribute('step', 'any');
    rotPromptInput.setAttribute('inputmode', 'decimal');
    rotPromptInput.classList.add('ltr-num', 'font-mono');
  } else {
    rotPromptInput.removeAttribute('step');
    rotPromptInput.removeAttribute('inputmode');
    rotPromptInput.classList.remove('ltr-num', 'font-mono');
  }
  rotPromptInput.placeholder = placeholder || '';
  rotPromptInput.value = defaultValue != null ? String(defaultValue) : '';
  rotPromptOverlay.classList.remove('hidden');
  setTimeout(() => {
    try { rotPromptInput.focus(); rotPromptInput.select(); } catch (e) {}
  }, 40);
}

function submitUprightPrompt() {
  const cb = pendingPromptCb;
  const val = rotPromptInput ? rotPromptInput.value : '';
  closeUprightPrompt();
  if (cb) cb(val);
}
if (rotPromptOk) rotPromptOk.addEventListener('click', submitUprightPrompt);
if (rotPromptCancel) rotPromptCancel.addEventListener('click', closeUprightPrompt);
if (rotPromptClose) rotPromptClose.addEventListener('click', closeUprightPrompt);
if (rotPromptOverlay) {
  rotPromptOverlay.addEventListener('click', (e) => {
    if (e.target === rotPromptOverlay) closeUprightPrompt();
  });
}
if (rotPromptInput) {
  rotPromptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submitUprightPrompt(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeUprightPrompt(); }
  });
}

// Wire mobile Undo/Redo buttons in sidebars
document.querySelectorAll('[data-undo-btn]').forEach(b => b.addEventListener('click', undo));
document.querySelectorAll('[data-redo-btn]').forEach(b => b.addEventListener('click', redo));

// Upright Landscape <select> Picker for force-landscape-rot (prevents sideways Android/iOS OS select dialogs!)
let activeRotSelect = null;
const rotSelOverlay = document.getElementById('rot-select-overlay');
const rotSelTitle = document.getElementById('rot-select-title');
const rotSelList = document.getElementById('rot-select-list');
const rotSelCloseBtn = document.getElementById('btn-rot-select-close');

function closeRotatedSelectPicker() {
  activeRotSelect = null;
  if (rotSelOverlay) rotSelOverlay.classList.add('hidden');
}

function inferSelectLabel(sel) {
  if (!sel) return 'בחר אפשרות';
  const t = sel.getAttribute('title') || sel.getAttribute('aria-label');
  if (t && t.trim()) return t.trim();
  const prev = sel.previousElementSibling;
  if (prev && prev.tagName === 'LABEL' && prev.textContent.trim()) return prev.textContent.trim().replace(/:$/, '');
  const parentLbl = sel.closest('label');
  if (parentLbl) {
    const span = parentLbl.querySelector('span');
    if (span && span.textContent.trim()) return span.textContent.trim().replace(/:$/, '');
  }
  const wrap = sel.parentElement;
  if (wrap) {
    const lbl = wrap.querySelector('label');
    if (lbl && lbl.textContent.trim()) return lbl.textContent.trim().replace(/:$/, '');
  }
  return 'בחר אפשרות';
}

function openRotatedSelectPicker(sel) {
  if (!sel || sel.disabled || !rotSelOverlay || !rotSelList) return;
  activeRotSelect = sel;
  if (rotSelTitle) rotSelTitle.textContent = inferSelectLabel(sel);
  rotSelList.innerHTML = '';

  const curIdx = sel.selectedIndex;
  const appendOpt = (opt) => {
    const isSel = opt.index === curIdx;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = Boolean(opt.disabled);
    btn.className = isSel
      ? 'w-full px-3 py-2.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold flex items-center justify-between gap-2 text-right transition-colors'
      : 'w-full px-3 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[var(--foreground)] flex items-center justify-between gap-2 text-right transition-colors disabled:opacity-40';
    btn.style.fontSize = '12px';
    btn.innerHTML = `<span class="flex-1 truncate">${esc(opt.textContent || opt.label || opt.value)}</span><span class="shrink-0 font-bold" style="font-size:13px;">${isSel ? '✓' : '○'}</span>`;
    btn.addEventListener('click', () => {
      if (activeRotSelect) {
        const target = activeRotSelect;
        const changed = target.selectedIndex !== opt.index;
        target.selectedIndex = opt.index;
        target.value = opt.value;
        closeRotatedSelectPicker();
        if (changed) {
          target.dispatchEvent(new Event('input', { bubbles: true }));
          target.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        closeRotatedSelectPicker();
      }
    });
    rotSelList.appendChild(btn);
    return isSel ? btn : null;
  };

  let activeBtn = null;
  Array.from(sel.children).forEach(child => {
    if (child.tagName === 'OPTGROUP') {
      const grp = document.createElement('div');
      grp.className = 'px-2 pt-2 pb-1 font-semibold text-[var(--muted-foreground)]';
      grp.style.fontSize = '11px';
      grp.textContent = child.label || '';
      rotSelList.appendChild(grp);
      Array.from(child.children).forEach(opt => {
        if (opt.tagName === 'OPTION') {
          const hit = appendOpt(opt);
          if (hit) activeBtn = hit;
        }
      });
    } else if (child.tagName === 'OPTION') {
      const hit = appendOpt(child);
      if (hit) activeBtn = hit;
    }
  });

  rotSelOverlay.classList.remove('hidden');
  requestAnimationFrame(() => {
    if (activeBtn && activeBtn.scrollIntoView) {
      try { activeBtn.scrollIntoView({ block: 'center' }); } catch (e) {}
    } else {
      rotSelList.scrollTop = 0;
    }
  });
}

if (rotSelCloseBtn) rotSelCloseBtn.addEventListener('click', closeRotatedSelectPicker);
if (rotSelOverlay) {
  rotSelOverlay.addEventListener('click', (e) => {
    if (e.target === rotSelOverlay) closeRotatedSelectPicker();
  });
}

// Intercept native <select> taps/clicks in force-landscape-rot before Android/iOS opens a sideways OS dialog
let rotSelTouch = null;
document.addEventListener('touchstart', (e) => {
  if (!isForceLandscapeRotated() || e.touches.length !== 1) { rotSelTouch = null; return; }
  const sel = e.target && e.target.closest ? e.target.closest('select') : null;
  if (!sel || sel.disabled) { rotSelTouch = null; return; }
  const t = e.touches[0];
  rotSelTouch = { el: sel, x: t.clientX, y: t.clientY, moved: false };
}, { capture: true, passive: true });

document.addEventListener('touchmove', (e) => {
  if (!rotSelTouch || !e.touches.length) return;
  const t = e.touches[0];
  if (Math.hypot(t.clientX - rotSelTouch.x, t.clientY - rotSelTouch.y) > 8) {
    rotSelTouch.moved = true;
  }
}, { capture: true, passive: true });

document.addEventListener('touchend', (e) => {
  if (!rotSelTouch) return;
  const info = rotSelTouch;
  rotSelTouch = null;
  if (!isForceLandscapeRotated() || info.moved) return;
  if (performance.now() - lastRotScrollDragTs < 140) return;
  e.preventDefault();
  e.stopPropagation();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  openRotatedSelectPicker(info.el);
}, { capture: true, passive: false });

document.addEventListener('touchcancel', () => { rotSelTouch = null; }, { capture: true, passive: true });

document.addEventListener('mousedown', (e) => {
  if (!isForceLandscapeRotated()) return;
  const sel = e.target && e.target.closest ? e.target.closest('select') : null;
  if (!sel || sel.disabled) return;
  e.preventDefault();
  e.stopPropagation();
}, true);

document.addEventListener('click', (e) => {
  if (!isForceLandscapeRotated()) return;
  const sel = e.target && e.target.closest ? e.target.closest('select') : null;
  if (!sel || sel.disabled) return;
  e.preventDefault();
  e.stopPropagation();
  if (rotSelOverlay && rotSelOverlay.classList.contains('hidden')) {
    openRotatedSelectPicker(sel);
  }
}, true);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (rotPromptOverlay && !rotPromptOverlay.classList.contains('hidden')) closeUprightPrompt();
    else if (rotSelOverlay && !rotSelOverlay.classList.contains('hidden')) closeRotatedSelectPicker();
  }
});

// Wire Mission 4: Mobile Field Work Mode button
const fieldModeBtn = document.getElementById('btn-field-mode');
if (fieldModeBtn) fieldModeBtn.addEventListener('click', () => toggleFieldMode());

// Wire right-sidebar category buttons whose sub-buttons open in the left sidebar
document.querySelectorAll('[data-sub-panel]').forEach(btn => {
  btn.addEventListener('click', () => {
    openToolSubPanel(btn.getAttribute('data-sub-panel'));
  });
});

// Initial boot — native upright responsive layout with permanent right rail across mobile, tablet, and desktop
syncForceLandscapeMode();
updateUndoRedoButtons();
setView('canvas');
syncInspectorToggleBtn();
renderAll();
setTimeout(handleViewportResize, 60);
setTimeout(handleViewportResize, 250);

window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    handleViewportResize();
    syncMobileDrawerBackdrop();
  }, 140);
});

// =========================================================================
// PWA INSTALL PROMPT, THEME TOGGLE & OFFLINE SERVICE WORKER
// =========================================================================
const themeBtn = document.getElementById('btn-theme-toggle');
const ICON_SUN = '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
const ICON_MOON = '<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
function syncThemeIcon() {
  const cur = document.documentElement.getAttribute('data-theme');
  const isDark = cur === 'dark' || (!cur && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (themeBtn) themeBtn.innerHTML = isDark ? ICON_SUN : ICON_MOON;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#16191f' : '#ffffff');
}
if (themeBtn) {
  syncThemeIcon();
  themeBtn.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    const isDark = cur === 'dark' || (!cur && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const next = isDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    syncThemeIcon();
  });
}

// v101/v145: Dual CAD Font Height Controls in ISO 3098 mm (2.5mm baseline = 1.00x; Drawing default 3.8mm, UI default 2.5mm)
const UI_FONT_MM_KEY = 'sld_ui_font_mm';
const SLD_FONT_MM_KEY = 'razcad_sld_font_mm_v2';
const UI_FONT_MM_STEPS = [2.0, 2.2, 2.5, 2.8, 3.0, 3.2, 3.4, 3.6];
const SLD_FONT_MM_STEPS = [1.8, 2.0, 2.2, 2.5, 2.8, 3.0, 3.2, 3.5, 3.8];
const FONT_MM_DEFAULT = 2.5;
const SLD_FONT_MM_DEFAULT = 3.8;

function nearestFontStep(val, steps) {
  let best = steps[0];
  let bestDiff = Math.abs(val - best);
  for (let i = 1; i < steps.length; i++) {
    const d = Math.abs(val - steps[i]);
    if (d < bestDiff) { bestDiff = d; best = steps[i]; }
  }
  return best;
}
function applyUiFontMm(mmVal, persist) {
  const mm = nearestFontStep(mmVal, UI_FONT_MM_STEPS);
  const scale = Math.round((mm / FONT_MM_DEFAULT) * 1000) / 1000;
  document.documentElement.style.setProperty('--ui-font-scale', String(scale));
  const txt = `${mm.toFixed(1)}mm`;
  document.querySelectorAll('[data-ui-font="reset"]').forEach(el => { el.textContent = txt; });
  if (persist) {
    try { localStorage.setItem(UI_FONT_MM_KEY, String(mm)); } catch (_) {}
  }
  return mm;
}
function applySldFontMm(mmVal, persist, rerender) {
  const mm = nearestFontStep(mmVal, SLD_FONT_MM_STEPS);
  const scale = Math.round((mm / FONT_MM_DEFAULT) * 1000) / 1000;
  window._sldFontScale = scale;
  const txt = `${mm.toFixed(1)}mm`;
  document.querySelectorAll('[data-sld-font="reset"]').forEach(el => { el.textContent = txt; });
  if (persist) {
    try { localStorage.setItem(SLD_FONT_MM_KEY, String(mm)); } catch (_) {}
  }
  if (rerender && typeof renderAll === 'function') renderAll();
  return mm;
}
(function initFontScaleControls() {
  ui.sldCompact = false;
  ui.showTable = true;
  ui.showIecTags = true;
  ui.showCableLabels = true;
  let savedUi = FONT_MM_DEFAULT;
  let savedSld = SLD_FONT_MM_DEFAULT;
  try {
    const u = parseFloat(localStorage.getItem(UI_FONT_MM_KEY));
    if (isFinite(u) && u >= 1.5 && u <= 4.0) savedUi = u;
    const d = parseFloat(localStorage.getItem(SLD_FONT_MM_KEY));
    if (isFinite(d) && d >= 1.5 && d <= 4.0) savedSld = d;
  } catch (_) {}
  let curUi = applyUiFontMm(savedUi, false);
  let curSld = applySldFontMm(savedSld, false, Math.abs(savedSld - FONT_MM_DEFAULT) > 0.01);

  const decUi = () => {
    const idx = UI_FONT_MM_STEPS.indexOf(curUi);
    if (idx > 0) curUi = applyUiFontMm(UI_FONT_MM_STEPS[idx - 1], true);
  };
  const incUi = () => {
    const idx = UI_FONT_MM_STEPS.indexOf(curUi);
    if (idx >= 0 && idx < UI_FONT_MM_STEPS.length - 1) curUi = applyUiFontMm(UI_FONT_MM_STEPS[idx + 1], true);
  };
  const rstUi = () => { curUi = applyUiFontMm(FONT_MM_DEFAULT, true); };

  const decSld = () => {
    const idx = SLD_FONT_MM_STEPS.indexOf(curSld);
    if (idx > 0) curSld = applySldFontMm(SLD_FONT_MM_STEPS[idx - 1], true, true);
  };
  const incSld = () => {
    const idx = SLD_FONT_MM_STEPS.indexOf(curSld);
    if (idx >= 0 && idx < SLD_FONT_MM_STEPS.length - 1) curSld = applySldFontMm(SLD_FONT_MM_STEPS[idx + 1], true, true);
  };
  const rstSld = () => { curSld = applySldFontMm(SLD_FONT_MM_DEFAULT, true, true); };

  document.querySelectorAll('[data-ui-font="dec"]').forEach(b => b.addEventListener('click', decUi));
  document.querySelectorAll('[data-ui-font="inc"]').forEach(b => b.addEventListener('click', incUi));
  document.querySelectorAll('[data-ui-font="reset"]').forEach(b => b.addEventListener('click', rstUi));
  document.querySelectorAll('[data-sld-font="dec"]').forEach(b => b.addEventListener('click', decSld));
  document.querySelectorAll('[data-sld-font="inc"]').forEach(b => b.addEventListener('click', incSld));
  document.querySelectorAll('[data-sld-font="reset"]').forEach(b => b.addEventListener('click', rstSld));
})();

// v106: CAD Status Bar Zoom/Fit Controls (SLD & DIN Panel)
function zoomSldBy(factor) {
  const vp = document.getElementById('cad-viewport');
  if (!vp || typeof applyTransform !== 'function') return;
  const prevZ = ui.zoom;
  const nextZ = Math.max(sldBaseZoom, Math.min(sldBaseZoom * 5, prevZ * factor));
  if (Math.abs(nextZ - prevZ) < 0.0005) return;
  const p = typeof zoomAroundCenter === 'function' ? zoomAroundCenter(vp, prevZ, nextZ, ui.panX, ui.panY) : { x: ui.panX, y: ui.panY };
  ui.zoom = nextZ;
  ui.panX = p.x;
  ui.panY = p.y;
  applyTransform();
}
function zoomPanelBy(factor) {
  const vp = document.getElementById('panel-viewport');
  if (!vp || typeof applyPanelTransform !== 'function') return;
  const prevZ = panelZoom;
  const nextZ = Math.max(panelBaseZoom, Math.min(panelBaseZoom * 5, prevZ * factor));
  if (Math.abs(nextZ - prevZ) < 0.0005) return;
  const p = typeof zoomAroundCenter === 'function' ? zoomAroundCenter(vp, prevZ, nextZ, panelPanX, panelPanY) : { x: panelPanX, y: panelPanY };
  panelZoom = nextZ;
  panelPanX = p.x;
  panelPanY = p.y;
  applyPanelTransform();
}
document.querySelectorAll('[data-sld-zoom="in"]').forEach(b => b.addEventListener('click', () => zoomSldBy(1.2)));
document.querySelectorAll('[data-sld-zoom="out"]').forEach(b => b.addEventListener('click', () => zoomSldBy(1 / 1.2)));
document.querySelectorAll('[data-sld-zoom="fit"]').forEach(b => b.addEventListener('click', () => { if (typeof fitToViewport === 'function') fitToViewport(); }));
document.querySelectorAll('[data-panel-zoom="in"]').forEach(b => b.addEventListener('click', () => zoomPanelBy(1.2)));
document.querySelectorAll('[data-panel-zoom="out"]').forEach(b => b.addEventListener('click', () => zoomPanelBy(1 / 1.2)));
document.querySelectorAll('[data-panel-zoom="fit"]').forEach(b => b.addEventListener('click', () => { if (typeof fitPanelToViewport === 'function') fitPanelToViewport(); }));

// v110/v152: Immersive Full-Screen Canvas Toggle (hides Android nav bar via Fullscreen API when supported)
function setCadFullscreen(on) {
  const enable = Boolean(on);
  document.documentElement.classList.toggle('cad-fullscreen', enable);
  try {
    if (enable && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    } else if (!enable && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch {}
  setTimeout(() => {
    if (ui.view === 'canvas' && typeof refreshSldForViewport === 'function') refreshSldForViewport();
    else if (ui.view === 'panel' && typeof refreshPanelForViewport === 'function') refreshPanelForViewport();
    else if (ui.view === 'floorplan' && typeof refreshFpForViewport === 'function') refreshFpForViewport();
  }, 60);
}
document.querySelectorAll('[data-cad-fullscreen="1"]').forEach(b => b.addEventListener('click', () => {
  setCadFullscreen(!document.documentElement.classList.contains('cad-fullscreen'));
}));
document.getElementById('btn-exit-fullscreen')?.addEventListener('click', () => setCadFullscreen(false));

// v116/v145: 5-Mode Studio Navigation Toggle on App Logo (#btn-logo-tab-mode): 10 (default) -> 11 -> 12 -> 14 -> 15
const MOBILE_TAB_MODES = ['10', '11', '12', '14', '15'];
const MOBILE_TAB_MODE_LABELS = {
  '10': 'סרט זהב דק + התראות (10)',
  '11': 'קפסולה מתרחבת (11)',
  '12': 'מטריצת אריחי CAD (12)',
  '14': 'פס צד אנכי VS Code (14)',
  '15': 'דוק עיגולים (15)'
};
const MOBILE_TAB_MODE_KEY = 'razcad_nav_mode_v3';
let currentMobileTabMode = (() => {
  try {
    const saved = localStorage.getItem(MOBILE_TAB_MODE_KEY);
    if (MOBILE_TAB_MODES.includes(saved)) return saved;
  } catch (_) {}
  return '10';
})();

function applyMobileTabMode(mode, silent) {
  const next = MOBILE_TAB_MODES.includes(mode) ? mode : '10';
  currentMobileTabMode = next;
  const root = document.documentElement;
  MOBILE_TAB_MODES.forEach(m => root.classList.remove('nav-mode-' + m));
  root.classList.add('nav-mode-' + next);
  try { localStorage.setItem(MOBILE_TAB_MODE_KEY, next); } catch (_) {}
  if (!silent) {
    const idx = MOBILE_TAB_MODES.indexOf(next) + 1;
    showToast(`תצוגת לשוניות (${idx}/5): ${MOBILE_TAB_MODE_LABELS[next]}`);
    setTimeout(() => {
      if (ui.view === 'canvas' && typeof refreshSldForViewport === 'function') refreshSldForViewport();
      else if (ui.view === 'panel' && typeof refreshPanelForViewport === 'function') refreshPanelForViewport();
      else if (ui.view === 'floorplan' && typeof refreshFpForViewport === 'function') refreshFpForViewport();
    }, 35);
  }
}
applyMobileTabMode(currentMobileTabMode, true);
document.getElementById('btn-logo-tab-mode')?.addEventListener('click', () => {
  const nextIdx = (MOBILE_TAB_MODES.indexOf(currentMobileTabMode) + 1) % MOBILE_TAB_MODES.length;
  applyMobileTabMode(MOBILE_TAB_MODES[nextIdx], false);
});
document.getElementById('rail-alert-chip')?.addEventListener('click', () => {
  setView('checks');
});

// v106/v110: Engineering CAD Keyboard Shortcuts (Esc = exit fullscreen/close/deselect, Delete = delete selected, Ctrl+0 = Fit to screen)
window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);

  if ((e.ctrlKey || e.metaKey) && e.key === '0') {
    e.preventDefault();
    if (ui.view === 'canvas' && typeof fitToViewport === 'function') fitToViewport();
    else if (ui.view === 'panel' && typeof fitPanelToViewport === 'function') fitPanelToViewport();
    else if (ui.view === 'floorplan' && typeof fitFpToViewport === 'function') fitFpToViewport();
    return;
  }

  if (e.key === 'Escape') {
    const openModal = document.querySelector('.modal-backdrop:not(.hidden)');
    if (openModal) {
      openModal.classList.add('hidden');
      return;
    }
    if (document.documentElement.classList.contains('cad-fullscreen')) {
      setCadFullscreen(false);
      return;
    }
    const inlineHost = typeof getActiveInlineHost === 'function' ? getActiveInlineHost() : document.getElementById('sld-smart-inline');
    let closedSomething = false;
    if (inlineHost && !inlineHost.classList.contains('hidden')) {
      inlineHost.classList.add('hidden');
      inlineHost.removeAttribute('data-inline-mode');
      closedSomething = true;
    }
    if (isInspectorOpen()) {
      closeInspector();
      closedSomething = true;
    }
    if (ui.selection && ui.selection.kind !== 'none') {
      ui.selection = { kind: 'none', id: null };
      closedSomething = true;
    }
    if (closedSomething) renderAll();
    return;
  }

  if (!isTyping && (e.key === 'Delete' || e.key === 'Backspace') && (ui.view === 'canvas' || ui.view === 'panel')) {
    if (!ui.selection) return;
    if (ui.selection.kind === 'main-rcd' && state.meta && state.meta.hasMainRcd) {
      e.preventDefault();
      const inlineHost = typeof getActiveInlineHost === 'function' ? getActiveInlineHost() : document.getElementById('panel-inline-dock');
      if (inlineHost && inlineHost.getAttribute('data-inline-mode') === 'main-rcd') {
        inlineHost.classList.add('hidden');
        inlineHost.removeAttribute('data-inline-mode');
      }
      commitChange(() => {
        state.meta.hasMainRcd = false;
        ui.selection = { kind: 'none', id: null };
        ui.selectedDinKey = '';
      });
      showToast('הפחת הראשי (-F0) הוסר מהלוח (Ctrl+Z לביטול)');
      return;
    }
    if (!ui.selection.id) return;
    if (ui.selection.kind === 'circuit') {
      const idx = state.circuits.findIndex(c => c.id === ui.selection.id);
      if (idx !== -1) {
        e.preventDefault();
        const inlineHost = typeof getActiveInlineHost === 'function' ? getActiveInlineHost() : document.getElementById('sld-smart-inline');
        if (inlineHost && inlineHost.getAttribute('data-inline-mode') === 'circuit') {
          inlineHost.classList.add('hidden');
          inlineHost.removeAttribute('data-inline-mode');
        }
        commitChange(() => {
          state.circuits.splice(idx, 1);
          ui.selection = { kind: 'none', id: null };
        });
        showToast('המעגל נמחק (Ctrl+Z לביטול)');
      }
    } else if (ui.selection.kind === 'rcd') {
      const idx = state.rcdGroups.findIndex(g => g.id === ui.selection.id);
      if (idx !== -1) {
        e.preventDefault();
        const delId = state.rcdGroups[idx].id;
        const inlineHost = typeof getActiveInlineHost === 'function' ? getActiveInlineHost() : document.getElementById('sld-smart-inline');
        if (inlineHost && inlineHost.getAttribute('data-inline-mode') === 'rcd') {
          inlineHost.classList.add('hidden');
          inlineHost.removeAttribute('data-inline-mode');
        }
        commitChange(() => {
          state.rcdGroups.splice(idx, 1);
          const fallback = state.rcdGroups[0] ? state.rcdGroups[0].id : 'none';
          state.circuits.forEach(c => { if (c.rcdGroupId === delId) c.rcdGroupId = fallback; });
          ui.selection = { kind: 'none', id: null };
        });
        showToast('קבוצת הפחת נמחקה (Ctrl+Z לביטול)');
      }
    } else if (ui.selection.kind === 'control') {
      const list = (state.meta && Array.isArray(state.meta.controlModules)) ? state.meta.controlModules : [];
      const delId = ui.selection.id;
      if (list.some(x => x.id === delId)) {
        e.preventDefault();
        const inlineHost = typeof getActiveInlineHost === 'function' ? getActiveInlineHost() : document.getElementById('panel-inline-dock');
        if (inlineHost && inlineHost.getAttribute('data-inline-mode') === 'control') {
          inlineHost.classList.add('hidden');
          inlineHost.removeAttribute('data-inline-mode');
        }
        commitChange(() => {
          state.meta.controlModules = (state.meta.controlModules || []).filter(x => x.id !== delId);
          ui.selection = { kind: 'none', id: null };
          ui.selectedDinKey = '';
        });
        showToast('המודול הוסר מהלוח (Ctrl+Z לביטול)');
      }
    }
  }
});

let deferredInstallPrompt = null;
const installBtn = document.getElementById('btn-install-pwa');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installBtn) installBtn.classList.remove('hidden');
});
if (installBtn) {
  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const res = await deferredInstallPrompt.userChoice;
    if (res && res.outcome === 'accepted') showToast('האפליקציה הותקנה בהצלחה!');
    deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
  });
}
window.addEventListener('appinstalled', () => {
  if (installBtn) installBtn.classList.add('hidden');
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !swReloaded) {
      swReloaded = true;
      window.location.reload();
    }
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

// v161: Floating Full-Width Mobile Quick-Edit Bar (intercepts cramped right-rail text inputs on mobile/landscape)
(() => {
  const bar = document.getElementById('mobile-quick-edit-bar');
  const lbl = document.getElementById('mqe-label');
  const inp = document.getElementById('mqe-input');
  const btnClear = document.getElementById('mqe-clear');
  const btnOk = document.getElementById('mqe-ok');
  const btnCancel = document.getElementById('mqe-cancel');
  const presetsEl = document.getElementById('mqe-presets');
  const rail = document.getElementById('app-right-rail');
  if (!bar || !inp || !rail) return;

  const MQE_PRESETS = {
    'inp-pi-panel': ['לוח ראשי', 'לוח קומה א׳', 'לוח קומה ב׳', 'לוח משנה', 'לוח חצר', 'לוח גג'],
    'inp-pi-cable': ['NYY 5×10mm²', 'NYY 5×16mm²', 'NYY 5×25mm²', 'NYY 3×10mm²'],
    'inp-nri-name': ['פחת ראשי', 'פחת שקעים', 'פחת תאורה', 'פחת מזגנים', 'פחת מטבח', 'פחת חצר'],
    'inp-ri-name':  ['פחת ראשי', 'פחת שקעים', 'פחת תאורה', 'פחת מזגנים', 'פחת מטבח', 'פחת חצר'],
    'inp-sci-name': ['שקעים כללי', 'תאורה', 'מזגן עילי', 'תנור אפייה', 'כיריים', 'דוד שמש', 'מכונת כביסה', 'עמדת טעינה EV'],
    'inp-ci-name':  ['שקעים כללי', 'תאורה', 'מזגן עילי', 'תנור אפייה', 'כיריים', 'דוד שמש', 'מכונת כביסה', 'עמדת טעינה EV']
  };

  let activeTarget = null;
  let ignoreNextFocus = false;

  function isCompactMobileViewport() {
    return window.innerWidth <= 960 || window.innerHeight <= 540;
  }

  function closeMqe(commit) {
    const tgt = activeTarget;
    activeTarget = null;
    bar.classList.add('hidden');
    if (tgt && commit) {
      tgt.value = inp.value;
      tgt.dispatchEvent(new Event('input', { bubbles: true }));
      tgt.dispatchEvent(new Event('change', { bubbles: true }));
    }
    try { inp.blur(); } catch {}
    if (tgt) {
      ignoreNextFocus = true;
      try { tgt.blur(); } catch {}
      setTimeout(() => { ignoreNextFocus = false; }, 180);
    }
  }

  function openMqeFor(targetEl) {
    activeTarget = targetEl;
    const parentLabel = targetEl.closest('div')?.querySelector('label')?.textContent?.trim();
    const title = parentLabel || targetEl.getAttribute('placeholder') || 'עריכת שדה';
    if (lbl) lbl.textContent = `עריכת: ${title}`;
    inp.value = targetEl.value || '';
    inp.setAttribute('dir', targetEl.classList.contains('ltr-num') ? 'ltr' : 'auto');

    const chips = MQE_PRESETS[targetEl.id] || [];
    if (presetsEl) {
      if (chips.length > 0) {
        presetsEl.innerHTML = chips.map(ch =>
          `<button type="button" data-mqe-val="${esc(ch)}" class="px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--secondary)] text-[var(--foreground)] text-[11px] font-semibold whitespace-nowrap shrink-0 hover:opacity-85">${esc(ch)}</button>`
        ).join('');
        presetsEl.classList.remove('hidden');
        presetsEl.querySelectorAll('[data-mqe-val]').forEach(btn => {
          btn.addEventListener('click', () => {
            inp.value = btn.getAttribute('data-mqe-val') || '';
            closeMqe(true);
          });
        });
      } else {
        presetsEl.innerHTML = '';
        presetsEl.classList.add('hidden');
      }
    }

    bar.classList.remove('hidden');
    setTimeout(() => {
      try {
        inp.focus();
        const len = inp.value.length;
        inp.setSelectionRange(len, len);
      } catch {}
    }, 20);
  }

  rail.addEventListener('focusin', (e) => {
    if (ignoreNextFocus || !isCompactMobileViewport()) return;
    const t = e.target;
    if (!t || t.tagName !== 'INPUT') return;
    const tp = (t.type || 'text').toLowerCase();
    if (tp !== 'text' && tp !== 'search') return;
    if (t.readOnly || t.disabled) return;
    openMqeFor(t);
  });

  btnClear?.addEventListener('click', () => { inp.value = ''; inp.focus(); });
  btnOk?.addEventListener('click', () => closeMqe(true));
  btnCancel?.addEventListener('click', () => closeMqe(false));
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); closeMqe(true); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMqe(false); }
  });
})();

