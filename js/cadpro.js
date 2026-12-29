// ===================================================================================
// v71 — CAD Pro module (inspired by desktop electrical CAD suites)
//   1. Component Library drawer (searchable, categorized, click / drag-to-add)
//   2. Project Booklet (cover sheet + TOC + ISO-style title block on every sheet)
//   3. Generic SVG → AutoCAD DXF (R12) exporter for SLD / DIN Panel / EV schematics
// Loaded after app.js — relies on globals from core/checks/boq/ev/sld/panel/app.
// ===================================================================================

// ---------- 1. Component Library ----------

// Extra Israeli-standard load presets (same shape as SMART_CIRCUIT_PRESETS — also enrich the Smart Circuit panel)
const LIB_EXTRA_PRESETS = [
  { id: 'garden_light',   icon: 'lighting', label: 'תאורת גינה IP65',        defName: 'תאורת גינה',           poles: '1P', amps: 10, curve: 'C', kw: 0.4, len: 30, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 3, is3P: false, ev: false },
  { id: 'outdoor_socket', icon: 'socket',   label: 'שקע חוץ IP44',           defName: 'שקע חוץ מוגן',          poles: '1P', amps: 16, curve: 'C', kw: 2.0, len: 20, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 3, is3P: false, ev: false },
  { id: 'laundry',        icon: 'socket',   label: 'מכונת כביסה / מייבש',    defName: 'כביסה ומייבש',          poles: '1P', amps: 16, curve: 'C', kw: 2.5, len: 15, rcdType: 'A', cable: 'H07V-U (גידים בצינור)', cores: 3, is3P: false, ev: false },
  { id: 'heat_pump',      icon: 'ac',       label: 'משאבת חום / VRF (3P)',   defName: 'משאבת חום VRF',         poles: '3P', amps: 20, curve: 'C', kw: 8.0, len: 25, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 5, is3P: true,  ev: false },
  { id: 'inst_heater',    icon: 'boiler',   label: 'מחמם מים מיידי (3P)',    defName: 'מחמם מים מיידי',        poles: '3P', amps: 20, curve: 'C', kw: 9.0, len: 15, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 5, is3P: true,  ev: false },
  { id: 'water_pump',     icon: 'motor',    label: 'משאבת מים / ביוב',        defName: 'משאבת מים',             poles: '1P', amps: 16, curve: 'D', kw: 1.1, len: 25, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 3, is3P: false, ev: false },
  { id: 'pool_pump',      icon: 'motor',    label: 'משאבת בריכה (3P)',        defName: 'משאבת בריכה',           poles: '3P', amps: 16, curve: 'D', kw: 2.2, len: 30, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 5, is3P: true,  ev: false },
  { id: 'gate_motor',     icon: 'motor',    label: 'מנוע שער חשמלי',          defName: 'מנוע שער',              poles: '1P', amps: 10, curve: 'C', kw: 0.5, len: 35, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 3, is3P: false, ev: false },
  { id: 'jacuzzi',        icon: 'motor',    label: 'ג׳קוזי / ספא',            defName: 'ג׳קוזי',                poles: '1P', amps: 20, curve: 'C', kw: 3.5, len: 20, rcdType: 'A', cable: 'NYY (ירוק)',            cores: 3, is3P: false, ev: false },
  { id: 'comm_rack',      icon: 'comm',     label: 'ארון תקשורת / ראוטר',     defName: 'ארון תקשורת',           poles: '1P', amps: 10, curve: 'C', kw: 0.3, len: 12, rcdType: 'A', cable: 'H07V-U (גידים בצינור)', cores: 3, is3P: false, ev: false }
];
if (typeof SMART_CIRCUIT_PRESETS !== 'undefined' && Array.isArray(SMART_CIRCUIT_PRESETS)) {
  LIB_EXTRA_PRESETS.forEach(p => { if (!SMART_CIRCUIT_PRESETS.some(x => x.id === p.id)) SMART_CIRCUIT_PRESETS.push(p); });
}

const LIB_CATEGORIES = [
  { id: 'light',  label: 'תאורה',            items: ['lighting', 'garden_light'] },
  { id: 'power',  label: 'שקעים וכוח',       items: ['sockets', 'power', 'outdoor_socket', 'laundry'] },
  { id: 'hvac',   label: 'מיזוג וחימום',     items: ['ac_1p', 'ac_3p', 'heat_pump', 'boiler', 'inst_heater', 'induction'] },
  { id: 'motor',  label: 'מנועים ומשאבות',   items: ['water_pump', 'pool_pump', 'gate_motor', 'jacuzzi', 'shutter'] },
  { id: 'ev',     label: 'טעינת רכב (EV)',   items: ['ev_11', 'ev_22'] },
  { id: 'comm',   label: 'תקשורת',           items: ['comm_rack'] },
  { id: 'prot',   label: 'הגנות וציוד לוח',  items: ['@rcd', '@subpanel', '@spd', '@mainrcd', '@phaserelay', '@ats', '@meter'] }
];

const LIB_DEVICE_ITEMS = {
  '@rcd':        { label: '🛡️ קבוצת פחת 30mA',          spec: '2P/4P • 40A • Type A', kind: 'action' },
  '@subpanel':   { label: '🗄️ לוח משנה',                spec: 'הזנה + מבטח ראשי',      kind: 'action' },
  '@spd':        { label: '⚡ מגן ברקים SPD',            spec: 'T2 4P 40kA',            kind: 'toggle', key: 'hasSpd' },
  '@mainrcd':    { label: '🛡️ פחת ראשי סלקטיבי',         spec: '4P 300mA Type S',       kind: 'toggle', key: 'hasMainRcd' },
  '@phaserelay': { label: '🔁 ממסר פאזות',               spec: '3P U</U>',              kind: 'toggle', key: 'hasPhaseRelay' },
  '@ats':        { label: '🔀 מחליף 1-0-2 (גנרטור)',     spec: '4P 40A',                kind: 'toggle', key: 'hasTransferSwitch' },
  '@meter':      { label: '📟 מונה צריכה',               spec: 'kWh דיגיטלי',           kind: 'toggle', key: 'hasMeter' }
};

let libSearchTerm = '';

function libPreset(id) {
  return (typeof SMART_CIRCUIT_PRESETS !== 'undefined' ? SMART_CIRCUIT_PRESETS : []).find(p => p.id === id) || null;
}

function libRecommendedKa() {
  try {
    if (typeof calculateBoardShortCircuit === 'function' && typeof nextStandardBreakingCapacityKa === 'function') {
      const sc = calculateBoardShortCircuit(state);
      return Math.max(6, nextStandardBreakingCapacityKa(sc.busMaxIkKa));
    }
  } catch (e) { /* fall through */ }
  return 6;
}

function addLibraryCircuit(presetId) {
  const pr = libPreset(presetId);
  if (!pr || typeof computeSmartCircuitSpec !== 'function') return null;
  const spec = computeSmartCircuitSpec(presetId, pr.kw, pr.len, 'Cu', pr.defName);
  if (!spec) return null;
  const ka = libRecommendedKa();
  const newCirc = {
    id: uid('c'),
    name: spec.name || pr.defName,
    icon: spec.icon || pr.icon,
    device: spec.device || 'MCB',
    poles: spec.poles,
    amps: spec.amps,
    curve: pr.curve || spec.curve || 'C',
    ka,
    rcdGroupId: spec.rcdGroupId,
    hasSeriesRcd: spec.hasSeriesRcd,
    seriesRcd: spec.seriesRcd || undefined,
    phase: spec.phase,
    kw: spec.kw,
    lengthM: spec.lengthM,
    conductor: spec.conductor,
    cableType: spec.cableType,
    cores: spec.cores,
    crossSection: spec.crossSection,
    install: spec.install
  };
  commitChange(() => { state.circuits.push(newCirc); });
  if (ui.view === 'canvas') setTimeout(fitToViewport, 30);
  else if (ui.view === 'panel' && typeof refreshPanelForViewport === 'function') setTimeout(refreshPanelForViewport, 30);
  showToast(`📚 נוסף מהספרייה: Q${state.circuits.length} ${newCirc.name} — ${newCirc.poles} ${newCirc.amps}A ${newCirc.curve} ${ka}kA • ${newCirc.cores}×${newCirc.crossSection}mm²`);
  renderLibraryDrawer();
  return newCirc;
}

function runLibraryDevice(key) {
  const it = LIB_DEVICE_ITEMS[key];
  if (!it) return;
  if (key === '@rcd') {
    const b = document.getElementById('btn-add-rcd');
    if (b) b.click();
  } else if (key === '@subpanel') {
    if (typeof addSubPanel === 'function') addSubPanel();
  } else if (it.kind === 'toggle') {
    const next = !state.meta[it.key];
    commitChange(() => { state.meta[it.key] = next; });
    showToast(`${it.label.replace(/^\S+\s/, '')} ${next ? 'נוסף ללוח' : 'הוסר מהלוח'}`);
  }
  renderLibraryDrawer();
}

function libItemMatches(id) {
  if (!libSearchTerm) return true;
  const q = libSearchTerm.toLowerCase();
  const pr = libPreset(id);
  const dev = LIB_DEVICE_ITEMS[id];
  const hay = pr ? `${pr.label} ${pr.defName} ${pr.poles} ${pr.amps}A ${pr.kw}kW ${pr.id}` : (dev ? `${dev.label} ${dev.spec}` : id);
  const h = hay.toLowerCase();
  // Every word must match; tolerate Hebrew construct-state endings (משאבה ↔ משאבת)
  return q.split(/\s+/).filter(Boolean).every(w => h.includes(w) || (w.length > 3 && h.includes(w.slice(0, -1))));
}

function renderLibraryDrawer() {
  const list = document.getElementById('lib-list');
  if (!list) return;
  const counts = {};
  (state.circuits || []).forEach(c => { counts[c.name] = (counts[c.name] || 0) + 1; });
  let html = '';
  let shown = 0;
  LIB_CATEGORIES.forEach(cat => {
    const items = cat.items.filter(libItemMatches);
    if (!items.length) return;
    html += `<div class="lib-cat"><div class="lib-cat-title">${esc(cat.label)} <span class="lib-cat-count">${items.length}</span></div>`;
    items.forEach(id => {
      shown += 1;
      const pr = libPreset(id);
      if (pr) {
        const used = counts[pr.defName] || 0;
        html += `<button type="button" class="lib-item" draggable="true" data-lib-add="${esc(id)}" title="לחץ או גרור לשרטוט להוספה">
          <span class="lib-item-name">${esc(pr.label)}</span>
          <span class="lib-item-spec ltr-num">${esc(pr.poles)} ${pr.amps}A ${esc(pr.curve)} • ${pr.kw}kW${pr.rcdType === 'B' ? ' • Type B' : ''}${used ? ` <b class="lib-used">×${used}</b>` : ''}</span>
        </button>`;
      } else {
        const dev = LIB_DEVICE_ITEMS[id];
        const on = dev.kind === 'toggle' && Boolean(state.meta[dev.key]);
        html += `<button type="button" class="lib-item${on ? ' is-on' : ''}" data-lib-dev="${esc(id)}">
          <span class="lib-item-name">${esc(dev.label)}</span>
          <span class="lib-item-spec ltr-num">${esc(dev.spec)}${dev.kind === 'toggle' ? ` • <b>${on ? '✓ מותקן' : '+ הוסף'}</b>` : ''}</span>
        </button>`;
      }
    });
    html += `</div>`;
  });
  if (!shown) html = `<div class="lib-empty">לא נמצאו רכיבים עבור "${esc(libSearchTerm)}"</div>`;
  list.innerHTML = html;
  const kaEl = document.getElementById('lib-ka-hint');
  if (kaEl) kaEl.textContent = `מא״ז חדש יקבל Icu ${libRecommendedKa()}kA לפי Ik בלוח`;
}

function toggleLibraryDrawer(force) {
  const dr = document.getElementById('lib-drawer');
  if (!dr) return;
  const open = typeof force === 'boolean' ? force : dr.classList.contains('hidden');
  dr.classList.toggle('hidden', !open);
  const btn = document.getElementById('btn-sld-library');
  if (btn) btn.classList.toggle('is-active', open);
  if (open) {
    renderLibraryDrawer();
    const s = document.getElementById('lib-search');
    if (s && window.matchMedia('(pointer:fine)').matches) setTimeout(() => s.focus(), 30);
  }
}

function initLibraryDrawer() {
  const btn = document.getElementById('btn-sld-library');
  if (btn) btn.addEventListener('click', () => toggleLibraryDrawer());
  const close = document.getElementById('btn-lib-close');
  if (close) close.addEventListener('click', () => toggleLibraryDrawer(false));
  const search = document.getElementById('lib-search');
  if (search) search.addEventListener('input', () => { libSearchTerm = search.value.trim(); renderLibraryDrawer(); });
  const list = document.getElementById('lib-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const add = e.target.closest('[data-lib-add]');
      if (add) { addLibraryCircuit(add.getAttribute('data-lib-add')); return; }
      const dev = e.target.closest('[data-lib-dev]');
      if (dev) runLibraryDevice(dev.getAttribute('data-lib-dev'));
    });
    list.addEventListener('dragstart', (e) => {
      const add = e.target.closest('[data-lib-add]');
      if (!add || !e.dataTransfer) return;
      e.dataTransfer.setData('text/azikr-lib', add.getAttribute('data-lib-add'));
      e.dataTransfer.effectAllowed = 'copy';
    });
  }
  const vp = document.getElementById('cad-viewport');
  if (vp) {
    vp.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('text/azikr-lib')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        vp.classList.add('lib-drop-target');
      }
    });
    vp.addEventListener('dragleave', () => vp.classList.remove('lib-drop-target'));
    vp.addEventListener('drop', (e) => {
      vp.classList.remove('lib-drop-target');
      const id = e.dataTransfer ? e.dataTransfer.getData('text/azikr-lib') : '';
      if (id) { e.preventDefault(); addLibraryCircuit(id); }
    });
  }
}

// ---------- 2. Project Booklet ----------

function bookletMeta() {
  const m = state.meta;
  return {
    projectName: m.projectName || '',
    panelName: m.panelName || '',
    clientName: m.clientName || '',
    siteAddress: m.siteAddress || '',
    designer: m.designer || '',
    designerLicense: m.designerLicense || '',
    drawingPrefix: m.drawingPrefix || 'EL',
    rev: m.rev || 'A',
    date: m.date || new Date().toISOString().slice(0, 10)
  };
}

function extractDossierSheets() {
  const tmp = document.createElement('div');
  tmp.innerHTML = buildFullDossierPagesHTML();
  return Array.from(tmp.children).filter(el => el.classList.contains('print-page')).map((el, i) => {
    const strong = el.querySelector('strong');
    const rawTitle = strong ? strong.textContent : `גיליון ${i + 1}`;
    const title = rawTitle.replace(/^\s*עמוד\s+\d+\s*[—-]\s*/, '').trim();
    if (strong) strong.textContent = title;
    return { title, el };
  });
}

function bookletDrawingNo(meta, sheetNo) {
  return `${meta.drawingPrefix}-${String(sheetNo).padStart(2, '0')}`;
}

function bookletTitleBlockHTML(meta, sheetTitle, sheetNo, total) {
  const cell = 'border:1px solid #1f2937;padding:2px 6px;vertical-align:top;';
  const lab = 'display:block;font-size:7.5px;color:#64748b;line-height:1.1;';
  const val = 'display:block;font-size:10px;font-weight:700;color:#0f172a;line-height:1.25;';
  return `<table class="bk-title-block" style="width:100%;border-collapse:collapse;direction:rtl;margin-top:4px;font-family:inherit;">
    <tr>
      <td style="${cell}width:24%;"><span style="${lab}">פרויקט / לוח</span><span style="${val}">${esc(meta.projectName)}</span><span style="${lab}">${esc(meta.panelName)}</span></td>
      <td style="${cell}width:20%;"><span style="${lab}">לקוח / כתובת</span><span style="${val}">${esc(meta.clientName || '—')}</span><span style="${lab}">${esc(meta.siteAddress || '—')}</span></td>
      <td style="${cell}width:24%;"><span style="${lab}">שם הגיליון</span><span style="${val}">${esc(sheetTitle)}</span></td>
      <td style="${cell}width:14%;"><span style="${lab}">מתכנן / רישיון</span><span style="${val}">${esc(meta.designer || '—')}</span><span style="${lab}">${esc(meta.designerLicense || '')}</span></td>
      <td style="${cell}width:18%;"><span style="${lab}">מס׳ שרטוט • מהדורה • תאריך</span><span style="${val}font-family:monospace;direction:ltr;text-align:right;">${esc(bookletDrawingNo(meta, sheetNo))} • Rev ${esc(meta.rev)}</span><span style="${lab}direction:ltr;text-align:right;font-family:monospace;">${esc(meta.date)} • גיליון ${sheetNo}/${total} • RazCAD</span></td>
    </tr>
  </table>`;
}

function bookletCoverHTML(meta, sheets, total) {
  const an = analyzePanel();
  let sc = null;
  try { sc = typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit(state) : null; } catch (e) { sc = null; }
  const prof = typeof loadContractorProfile === 'function' ? loadContractorProfile() : {};
  const sys = state.meta.systemType === '3P' ? `3×${state.meta.mainBreaker.amps}A 400V` : `1×${state.meta.mainBreaker.amps}A 230V`;
  const kpi = (label, value) => `<div style="flex:1;min-width:110px;border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;"><div style="font-size:9px;color:#64748b;">${label}</div><div style="font-size:14px;font-weight:800;font-family:monospace;direction:ltr;text-align:right;">${value}</div></div>`;
  const tocRows = [`<tr><td style="font-family:monospace;">1</td><td style="font-family:monospace;direction:ltr;text-align:right;">${esc(bookletDrawingNo(meta, 1))}</td><td>שער, תוכן עניינים ואישורים</td></tr>`]
    .concat(sheets.map((s, i) => `<tr><td style="font-family:monospace;">${i + 2}</td><td style="font-family:monospace;direction:ltr;text-align:right;">${esc(bookletDrawingNo(meta, i + 2))}</td><td>${esc(s.title)}</td></tr>`)).join('');
  const sigBox = (label, img) => `<div style="flex:1;border:1px solid #94a3b8;border-radius:6px;padding:6px 8px;min-height:70px;"><div style="font-size:9px;color:#64748b;">${label}</div>${img ? `<img src="${img}" alt="חתימה" style="max-height:40px;max-width:160px;object-fit:contain;display:block;margin-top:4px;"/>` : '<div style="height:40px;"></div>'}<div style="border-top:1px solid #94a3b8;font-size:8.5px;color:#64748b;padding-top:2px;">חתימה ותאריך</div></div>`;
  return `<div class="print-page bk-cover" style="direction:rtl;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f172a;padding-bottom:6px;">
      <div>
        <div style="font-size:11px;color:#2563eb;font-weight:700;letter-spacing:0.5px;">חוברת תכנון חשמל • ELECTRICAL DESIGN BOOKLET</div>
        <div style="font-size:24px;font-weight:900;color:#0f172a;line-height:1.2;">${esc(meta.projectName)}</div>
        <div style="font-size:13px;color:#334155;">${esc(meta.panelName)}${meta.siteAddress ? ` • ${esc(meta.siteAddress)}` : ''}</div>
      </div>
      <div style="text-align:left;font-family:monospace;font-size:11px;direction:ltr;">
        <div style="font-size:16px;font-weight:800;">${esc(bookletDrawingNo(meta, 1))}</div>
        <div>Rev ${esc(meta.rev)} • ${esc(meta.date)}</div>
        <div>${total} sheets</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;">
      ${kpi('מערכת הזנה', esc(sys))}
      ${kpi('מעגלים', String(state.circuits.length))}
      ${kpi('הספק פעיל (P)', `${an.totalKw.toFixed(1)} kW`)}
      ${kpi('הספק מדומה (S)', `${(typeof an.totalKva === 'number' ? an.totalKva : an.totalKw).toFixed(1)} kVA`)}
      ${kpi('ריאקטיבי (Q)', `${(typeof an.totalKvar === 'number' ? an.totalKvar : 0).toFixed(1)} kVAr`)}
      ${kpi('שיטת הארקה', esc(state.meta.earthing))}
      ${sc ? kpi('זרם קצר בלוח Ik', `${sc.busMaxIkKa.toFixed(2)} kA`) : ''}
      ${kpi('בדיקות פתוחות', String(an.issues.length))}
    </div>
    <div style="display:flex;gap:12px;align-items:flex-start;">
      <div style="flex:1.4;">
        <div style="font-size:12px;font-weight:800;margin-bottom:3px;">תוכן עניינים</div>
        <table class="print-tbl bk-toc"><thead><tr><th style="width:44px;">גיליון</th><th style="width:90px;">מס׳ שרטוט</th><th>תיאור</th></tr></thead><tbody>${tocRows}</tbody></table>
      </div>
      <div style="flex:1;">
        <div style="font-size:12px;font-weight:800;margin-bottom:3px;">פרטי הפרויקט</div>
        <table class="print-tbl"><tbody>
          <tr><th>לקוח</th><td>${esc(meta.clientName || '—')}</td></tr>
          <tr><th>כתובת האתר</th><td>${esc(meta.siteAddress || '—')}</td></tr>
          <tr><th>מתכנן</th><td>${esc(meta.designer || '—')}</td></tr>
          <tr><th>מס׳ רישיון</th><td>${esc(meta.designerLicense || '—')}</td></tr>
          <tr><th>קבלן מבצע</th><td>${esc(prof.businessName || '—')}</td></tr>
        </tbody></table>
        <div style="font-size:12px;font-weight:800;margin:6px 0 3px;">טבלת מהדורות</div>
        <table class="print-tbl"><thead><tr><th>Rev</th><th>תאריך</th><th>תיאור</th></tr></thead><tbody>
          <tr><td style="font-family:monospace;">${esc(meta.rev)}</td><td style="font-family:monospace;">${esc(meta.date)}</td><td>הוצאה לביצוע</td></tr>
        </tbody></table>
      </div>
    </div>
    <div style="display:flex;gap:8px;margin-top:8px;">
      ${sigBox('מתכנן החשמל', '')}
      ${sigBox('קבלן חשמל מבצע', prof.signatureDataUrl || '')}
      ${sigBox('אישור הלקוח', '')}
    </div>
    ${bookletTitleBlockHTML(meta, 'שער, תוכן עניינים ואישורים', 1, total)}
  </div>`;
}

function buildProjectBookletHTML(selectedIdx) {
  const meta = bookletMeta();
  const all = extractDossierSheets();
  const sheets = Array.isArray(selectedIdx) ? all.filter((_, i) => selectedIdx.includes(i)) : all;
  const total = sheets.length + 1;
  let html = bookletCoverHTML(meta, sheets, total);
  sheets.forEach((s, i) => {
    s.el.classList.add('bk-sheet');
    s.el.insertAdjacentHTML('beforeend', bookletTitleBlockHTML(meta, s.title, i + 2, total));
    html += s.el.outerHTML;
  });
  return { html, total };
}

function printProjectBooklet(selectedIdx) {
  setPrintPageOrientation('landscape');
  const { html } = buildProjectBookletHTML(selectedIdx);
  const host = document.getElementById('print-sheet-host');
  host.classList.add('booklet-mode');
  host.innerHTML = html;
  setTimeout(() => window.print(), 80);
}

function openBookletModal() {
  const modal = document.getElementById('booklet-modal');
  if (!modal) return;
  const meta = bookletMeta();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set('inp-bk-client', meta.clientName);
  set('inp-bk-address', meta.siteAddress);
  set('inp-bk-designer', meta.designer);
  set('inp-bk-license', meta.designerLicense);
  set('inp-bk-prefix', meta.drawingPrefix);
  set('inp-bk-rev', meta.rev);
  const sheets = extractDossierSheets();
  const list = document.getElementById('bk-sheet-list');
  if (list) {
    list.innerHTML = `<label class="bk-sheet-row is-fixed"><input type="checkbox" checked disabled /> <span class="font-mono ltr-num">${esc(bookletDrawingNo(meta, 1))}</span> <span>שער, תוכן עניינים ואישורים</span></label>` +
      sheets.map((s, i) => `<label class="bk-sheet-row"><input type="checkbox" data-bk-sheet="${i}" checked /> <span class="font-mono ltr-num" data-bk-no="${i}"></span> <span>${esc(s.title)}</span></label>`).join('');
  }
  refreshBookletNumbers();
  modal.classList.remove('hidden');
}

function getBookletSelection() {
  return Array.from(document.querySelectorAll('[data-bk-sheet]')).filter(c => c.checked).map(c => Number(c.getAttribute('data-bk-sheet')));
}

function refreshBookletNumbers() {
  const prefixEl = document.getElementById('inp-bk-prefix');
  const meta = Object.assign(bookletMeta(), { drawingPrefix: (prefixEl && prefixEl.value.trim()) || 'EL' });
  let n = 1;
  document.querySelectorAll('[data-bk-sheet]').forEach(c => {
    const i = c.getAttribute('data-bk-sheet');
    const no = document.querySelector(`[data-bk-no="${i}"]`);
    if (c.checked) { n += 1; if (no) no.textContent = bookletDrawingNo(meta, n); }
    else if (no) no.textContent = '—';
  });
  const cnt = document.getElementById('bk-sheet-count');
  if (cnt) cnt.textContent = `${n} גיליונות`;
}

function saveBookletMeta() {
  const g = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  commitChange(() => {
    state.meta.clientName = g('inp-bk-client');
    state.meta.siteAddress = g('inp-bk-address');
    state.meta.designer = g('inp-bk-designer');
    state.meta.designerLicense = g('inp-bk-license');
    state.meta.drawingPrefix = g('inp-bk-prefix') || 'EL';
    state.meta.rev = g('inp-bk-rev') || state.meta.rev || 'A';
  });
}

function initBookletModal() {
  const open = document.getElementById('act-print-booklet');
  if (open) open.addEventListener('click', () => {
    const menu = document.getElementById('export-dropdown');
    if (menu) menu.classList.add('hidden');
    openBookletModal();
  });
  const modal = document.getElementById('booklet-modal');
  const close = () => modal && modal.classList.add('hidden');
  ['btn-bk-close', 'btn-bk-cancel'].forEach(id => { const b = document.getElementById(id); if (b) b.addEventListener('click', close); });
  if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  const list = document.getElementById('bk-sheet-list');
  if (list) list.addEventListener('change', refreshBookletNumbers);
  const prefix = document.getElementById('inp-bk-prefix');
  if (prefix) prefix.addEventListener('input', refreshBookletNumbers);
  const print = document.getElementById('btn-bk-print');
  if (print) print.addEventListener('click', () => {
    saveBookletMeta();
    const sel = getBookletSelection();
    close();
    printProjectBooklet(sel);
  });
  const dxfAll = document.getElementById('btn-bk-dxf');
  if (dxfAll) dxfAll.addEventListener('click', () => { saveBookletMeta(); exportActiveViewDXF('canvas'); });
}

// ---------- 3. SVG → DXF (AutoCAD R12 ASCII) ----------

function dxfVisualText(s) {
  const str = String(s || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!/[\u0590-\u05FF]/.test(str)) return str;
  const tokens = str.match(/[A-Za-z0-9][A-Za-z0-9.,:\/×=+\-%_²³Ω°~]*|[^A-Za-z0-9]/g) || [];
  const mirror = { '(': ')', ')': '(', '[': ']', ']': '[', '<': '>', '>': '<', '{': '}', '}': '{' };
  return tokens.reverse().map(t => (t.length === 1 && mirror[t]) ? mirror[t] : t).join('');
}

function dxfEncode(s) {
  const clean = Array.from(String(s))
    .filter(ch => { const cp = ch.codePointAt(0); return cp <= 0xFFFF && cp !== 0xFE0F && cp !== 0x200D; })
    .join('').replace(/\s{2,}/g, ' ').trim();
  // Hebrew letters stay raw (written as ANSI_1255 bytes); every other non-ASCII char → \U+XXXX
  return clean.replace(/[^\x20-\x7E\u05D0-\u05EA]/g, ch => '\\U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
}

// Encode the DXF text to Windows-1255 bytes (declared via $DWGCODEPAGE = ANSI_1255)
function dxfToCp1255Bytes(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const cp = str.charCodeAt(i);
    bytes[i] = cp < 0x80 ? cp : ((cp >= 0x05D0 && cp <= 0x05EA) ? 0xE0 + (cp - 0x05D0) : 0x3F);
  }
  return bytes;
}

function dxfColorFromCss(css) {
  const m = String(css || '').match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
  if (!m) return 7;
  const r = +m[1] / 255, g = +m[2] / 255, b = +m[3] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (d < 0.12) return l < 0.35 ? 7 : (l < 0.75 ? 8 : 9);
  let h;
  if (max === r) h = 60 * (((g - b) / d) % 6);
  else if (max === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  if (h < 15 || h >= 345) return 1;
  if (h < 50) return 30;
  if (h < 70) return 2;
  if (h < 170) return 3;
  if (h < 200) return 4;
  if (h < 260) return 5;
  return 6;
}

function cssPaintVisible(v) {
  if (!v || v === 'none' || v === 'transparent') return false;
  const m = String(v).match(/rgba\([^)]*,\s*([\d.]+)\)/);
  return !(m && parseFloat(m[1]) === 0);
}

function svgMarkupToDXF(markup, prefix) {
  const P = String(prefix || 'CAD').toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const holder = document.createElement('div');
  holder.setAttribute('aria-hidden', 'true');
  holder.style.cssText = 'position:fixed;left:-30000px;top:0;width:1600px;height:1200px;opacity:0;pointer-events:none;overflow:hidden;';
  holder.innerHTML = markup;
  document.body.appendChild(holder);
  const out = [];
  const add = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) out.push(String(pairs[i]), String(pairs[i + 1])); };
  const stats = { lines: 0, polylines: 0, circles: 0, texts: 0 };
  try {
    const svg = holder.querySelector('svg');
    if (!svg) throw new Error('no svg');
    svg.style.width = '1600px';
    svg.style.height = 'auto';
    const vbv = svg.viewBox && svg.viewBox.baseVal;
    const vb = (vbv && vbv.width) ? { x: vbv.x, y: vbv.y, w: vbv.width, h: vbv.height } : (() => { const bb = svg.getBBox(); return { x: bb.x, y: bb.y, w: bb.width || 1000, h: bb.height || 700 }; })();
    const S = 420 / vb.w; // fit to A3 width in millimetres
    const rootInv = svg.getScreenCTM().inverse();
    const tp = (m, x, y) => {
      const px = m.a * x + m.c * y + m.e;
      const py = m.b * x + m.d * y + m.f;
      return [((px - vb.x) * S).toFixed(3), ((vb.y + vb.h - py) * S).toFixed(3)];
    };
    const layers = [[`${P}_GEOM`, 7], [`${P}_WARN`, 1], [`${P}_DASHED`, 8], [`${P}_TEXT`, 2], [`${P}_FRAME`, 9]];
    add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1255', 9, '$INSUNITS', 70, 4,
      9, '$EXTMIN', 10, '0.0', 20, '0.0', 30, '0.0', 9, '$EXTMAX', 10, (vb.w * S).toFixed(3), 20, (vb.h * S).toFixed(3), 30, '0.0', 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, layers.length);
    layers.forEach(([n, c]) => add(0, 'LAYER', 2, n, 70, 0, 62, c, 6, 'CONTINUOUS'));
    add(0, 'ENDTAB', 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'ENTITIES');

    const poly = (layer, color, pts, closed) => {
      if (pts.length < 2) return;
      if (pts.length === 2 && !closed) {
        add(0, 'LINE', 8, layer, 62, color, 10, pts[0][0], 20, pts[0][1], 30, '0.0', 11, pts[1][0], 21, pts[1][1], 31, '0.0');
        stats.lines += 1;
        return;
      }
      add(0, 'POLYLINE', 8, layer, 62, color, 66, 1, 10, '0.0', 20, '0.0', 30, '0.0', 70, closed ? 1 : 0);
      pts.forEach(p => add(0, 'VERTEX', 8, layer, 10, p[0], 20, p[1], 30, '0.0'));
      add(0, 'SEQEND', 8, layer);
      stats.polylines += 1;
    };

    const els = svg.querySelectorAll('line,rect,circle,ellipse,polyline,polygon,path,text');
    els.forEach(el => {
      if (el.closest('defs,clipPath,mask,marker,pattern,symbol,title,foreignObject')) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
      const sm = el.getScreenCTM();
      if (!sm) return;
      const m = rootInv.multiply(sm);
      const tag = el.tagName.toLowerCase();

      if (tag === 'text') {
        const parts = Array.from(el.querySelectorAll('tspan')).filter(t => t.hasAttribute('x') || t.hasAttribute('y'));
        const runs = parts.length ? parts : [el];
        runs.forEach(run => {
          const txt = (run.textContent || '').trim();
          if (!txt) return;
          const rcs = run === el ? cs : getComputedStyle(run);
          const ax = parseFloat((run.getAttribute('x') || el.getAttribute('x') || '0').split(/[\s,]+/)[0]) || 0;
          const ay = parseFloat((run.getAttribute('y') || el.getAttribute('y') || '0').split(/[\s,]+/)[0]) || 0;
          const [x, y] = tp(m, ax, ay);
          const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
          const fs = parseFloat(rcs.fontSize) || 10;
          const h = Math.max(0.5, fs * 0.72 * scale * S).toFixed(3);
          const anchor = rcs.textAnchor || 'start';
          const rtl = rcs.direction === 'rtl';
          let just = 0;
          if (anchor === 'middle') just = 1;
          else if ((anchor === 'end' && !rtl) || (anchor === 'start' && rtl)) just = 2;
          const rot = -Math.atan2(m.b, m.a) * 180 / Math.PI;
          const color = dxfColorFromCss(rcs.fill);
          const layer = color === 1 ? `${P}_WARN` : `${P}_TEXT`;
          const val = dxfEncode(dxfVisualText(txt));
          if (just === 0) add(0, 'TEXT', 8, layer, 62, color, 10, x, 20, y, 30, '0.0', 40, h, 1, val, 50, rot.toFixed(2));
          else add(0, 'TEXT', 8, layer, 62, color, 10, x, 20, y, 30, '0.0', 40, h, 1, val, 50, rot.toFixed(2), 72, just, 11, x, 21, y, 31, '0.0');
          stats.texts += 1;
        });
        return;
      }

      const hasStroke = cssPaintVisible(cs.stroke) && parseFloat(cs.strokeWidth) > 0;
      const hasFill = cssPaintVisible(cs.fill);
      if (!hasStroke && !(hasFill && tag === 'circle')) return;
      const color = dxfColorFromCss(hasStroke ? cs.stroke : cs.fill);
      const dashed = cs.strokeDasharray && cs.strokeDasharray !== 'none';
      const layer = color === 1 ? `${P}_WARN` : (dashed ? `${P}_DASHED` : `${P}_GEOM`);
      const num = (a) => parseFloat(el.getAttribute(a)) || 0;

      if (tag === 'line') {
        poly(layer, color, [tp(m, num('x1'), num('y1')), tp(m, num('x2'), num('y2'))], false);
      } else if (tag === 'rect') {
        const x = num('x'), y = num('y'), w = num('width'), h = num('height');
        if (w <= 0 || h <= 0) return;
        const isFrame = w >= vb.w * 0.9 && h >= vb.h * 0.85;
        poly(isFrame ? `${P}_FRAME` : layer, color, [tp(m, x, y), tp(m, x + w, y), tp(m, x + w, y + h), tp(m, x, y + h)], true);
      } else if (tag === 'circle') {
        const [cx, cy] = tp(m, num('cx'), num('cy'));
        const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
        const r = num('r') * scale * S;
        if (r <= 0) return;
        add(0, 'CIRCLE', 8, layer, 62, color, 10, cx, 20, cy, 30, '0.0', 40, r.toFixed(3));
        stats.circles += 1;
      } else if (tag === 'ellipse') {
        const cx = num('cx'), cy = num('cy'), rx = num('rx'), ry = num('ry');
        const pts = [];
        for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; pts.push(tp(m, cx + rx * Math.cos(a), cy + ry * Math.sin(a))); }
        poly(layer, color, pts, true);
      } else if (tag === 'polyline' || tag === 'polygon') {
        const nums = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(n => !isNaN(n));
        const pts = [];
        for (let i = 0; i + 1 < nums.length; i += 2) pts.push(tp(m, nums[i], nums[i + 1]));
        poly(layer, color, pts, tag === 'polygon');
      } else if (tag === 'path') {
        const d = el.getAttribute('d') || '';
        if (/^[MmLlHhVvZz0-9eE.,\s+-]+$/.test(d)) {
          // Straight-segment path: exact parse
          const toks = d.match(/[MmLlHhVvZz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
          let i = 0, cmd = 'M', cx = 0, cy = 0, sx = 0, sy = 0, cur = [];
          const flush = (closed) => { if (cur.length > 1) poly(layer, color, cur.map(p => tp(m, p[0], p[1])), closed); cur = []; };
          while (i < toks.length) {
            if (/[A-Za-z]/.test(toks[i])) { cmd = toks[i]; i += 1; if (cmd === 'Z' || cmd === 'z') { flush(true); cx = sx; cy = sy; continue; } }
            const n = () => parseFloat(toks[i++]);
            if (cmd === 'M' || cmd === 'm') {
              flush(false);
              const x = n(), y = n();
              cx = cmd === 'm' ? cx + x : x; cy = cmd === 'm' ? cy + y : y; sx = cx; sy = cy;
              cur.push([cx, cy]);
              cmd = cmd === 'm' ? 'l' : 'L';
            } else if (cmd === 'L' || cmd === 'l') {
              const x = n(), y = n();
              cx = cmd === 'l' ? cx + x : x; cy = cmd === 'l' ? cy + y : y; cur.push([cx, cy]);
            } else if (cmd === 'H' || cmd === 'h') {
              const x = n(); cx = cmd === 'h' ? cx + x : x; cur.push([cx, cy]);
            } else if (cmd === 'V' || cmd === 'v') {
              const y = n(); cy = cmd === 'v' ? cy + y : y; cur.push([cx, cy]);
            } else { i += 1; }
          }
          flush(false);
        } else {
          // Curves / arcs: adaptive sampling with sub-path break detection
          let len = 0;
          try { len = el.getTotalLength(); } catch (e) { len = 0; }
          if (!len) return;
          const steps = Math.min(240, Math.max(12, Math.ceil(len / 3)));
          const step = len / steps;
          let cur = [];
          let prev = null;
          for (let k = 0; k <= steps; k++) {
            const p = el.getPointAtLength(k * step);
            if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > step * 1.6 + 0.5) { poly(layer, color, cur, false); cur = []; }
            cur.push(tp(m, p.x, p.y));
            prev = p;
          }
          poly(layer, color, cur, /[Zz]\s*$/.test(d));
        }
      }
    });
    add(0, 'ENDSEC', 0, 'EOF');
  } finally {
    holder.remove();
  }
  const dxf = out.join('\n') + '\n';
  return { dxf, bytes: dxfToCp1255Bytes(dxf), stats };
}

function getViewSchematicSVG(view) {
  const an = analyzePanel();
  if (view === 'panel') return { svg: generatePanelDinSVG(buildPanelDinLayout(an), an, true), prefix: 'PANEL', label: 'חזית לוח DIN' };
  if (view === 'ev' && typeof generateEvSLDSVG === 'function') return { svg: generateEvSLDSVG(calculateEvPlan(), true), prefix: 'EV', label: 'סכמת עמדת EV' };
  return { svg: generateSLDSVG(an, true), prefix: 'SLD', label: 'סכמה חד-קווית' };
}

function exportActiveViewDXF(forceView) {
  const view = forceView || ui.view;
  const src = getViewSchematicSVG(view);
  const { bytes, stats } = svgMarkupToDXF(src.svg, src.prefix);
  const proj = String(state.meta.projectName || 'project').replace(/[\\/:*?"<>|\s]+/g, '_');
  downloadBlob(new Blob([bytes], { type: 'application/dxf;charset=windows-1255' }), `razcad_${src.prefix.toLowerCase()}_${proj}.dxf`);
  showToast(`📐 ${src.label} יוצאה ל-AutoCAD (DXF): ${stats.lines + stats.polylines} קווים • ${stats.circles} עיגולים • ${stats.texts} טקסטים`);
  return stats;
}

// ---------- Init ----------
(function initCadPro() {
  initLibraryDrawer();
  initBookletModal();
})();
