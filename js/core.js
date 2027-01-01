// Azikr CAD — Core State, Constants, Auto-Save, Saved Projects, Presets & Multi-Board Engine
'use strict';

// =========================================================================
// CONSTANTS & ISRAELI ELECTRICAL STANDARDS
// =========================================================================
const STORAGE_KEY = 'antigravity_sld_cad_v1';
const PROJECTS_STORAGE_KEY = 'antigravity_sld_projects_v1';

const LOAD_ICONS = [
  { id: 'lighting', label: 'תאורה (מאור)' },
  { id: 'socket', label: 'שקעי כוח / כללי' },
  { id: 'ac', label: 'מיזוג אוויר (מזגן)' },
  { id: 'boiler', label: 'דוד שמש / חימום' },
  { id: 'stove', label: 'כיריים / תנור' },
  { id: 'ev', label: 'עמדת טעינה (EV)' },
  { id: 'motor', label: 'מנוע / משאבה' },
  { id: 'shutter', label: 'תריס / שער חשמלי' },
  { id: 'comm', label: 'תקשורת / אינטרנט' },
  { id: 'subpanel', label: 'הזנה ללוח משנה' },
  { id: 'general', label: 'צרכן כללי' }
];

const RATINGS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160];
const CROSS_SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120];
const CABLE_TYPES = ['NYY', 'XLPE (N2XY)', 'H07V-U (בצינור)', 'FRLS (חסינת אש)'];
const INSTALL_METHODS = ['צינור סמוי', 'תעלת כבלים', 'התקנה גלויה', 'תת-קרקעי'];

// Minimum cross-section (mm²) per breaker rating (Israeli Electricity Law — תקנות העמסה והגנה של מוליכים)
function minCrossSectionForBreaker(amps, conductor) {
  let minCu = 50;
  if (amps <= 10) minCu = 1.5;
  else if (amps <= 16) minCu = 2.5;
  else if (amps <= 25) minCu = 4;
  else if (amps <= 32) minCu = 6;
  else if (amps <= 50) minCu = 10;
  else if (amps <= 63) minCu = 16;
  else if (amps <= 80) minCu = 25;
  else if (amps <= 100) minCu = 35;
  else if (amps <= 125) minCu = 50;
  else if (amps <= 160) minCu = 70;
  else minCu = 95;
  if (conductor === 'Al') {
    // Israeli Electricity Law: Aluminum minimum cross-section is 16mm² and ~1 step above copper
    const alIdx = CROSS_SECTIONS.findIndex(s => s >= minCu);
    const bumped = CROSS_SECTIONS[Math.min(CROSS_SECTIONS.length - 1, Math.max(0, alIdx) + 1)] || 95;
    return Math.max(16, bumped);
  }
  return minCu;
}

// IEC 60364-5-54 / Israeli Electricity Law minimum PE conductor cross-section (mm²)
function minPeCrossSection(phaseSec) {
  const s = Number(phaseSec) || 2.5;
  if (s <= 16) return s;
  if (s <= 35) return 16;
  const half = s / 2;
  return CROSS_SECTIONS.find(x => x >= half) || half;
}

function polesToCount(poles) {
  if (poles === '1P') return 1;
  if (poles === '1P+N' || poles === '2P') return 2;
  if (poles === '3P') return 3;
  return 4; // 3P+N, 4P
}

function isThreePhasePoles(poles) {
  return poles === '3P' || poles === '3P+N' || poles === '4P';
}

function defaultCoresForPoles(poles) {
  return isThreePhasePoles(poles) ? 5 : 3;
}

function uid(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 8);
}

// =========================================================================
// EMPTY BOARD INITIALIZER (ALWAYS STARTS BLANK)
// =========================================================================
function createEmptyBoard() {
  const today = new Date().toISOString().slice(0, 10);
  const firstFloor = createEmptyFloorPlan('קומת קרקע');
  return {
    meta: {
      projectName: 'פרויקט חדש',
      panelName: 'לוח חשמל חדש',
      designer: '',
      date: today,
      rev: 'A',
      systemType: '3P',
      earthing: 'TN-C-S',
      incomingCable: 'NYY 5x10mm²',
      supplyIkKa: 6.5,
      feederLengthM: 12,
      diversityFactor: 0.7,
      flowDir: 'rtl',
      mainBreaker: { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 },
      hasMainRcd: false,
      mainRcd: { poles: '4P', amps: 40, ma: 300, type: 'S' },
      hasTransferSwitch: false,
      transferSwitchSpec: '1-0-2 4P 40A',
      hasSpd: false,
      spdSpec: 'T2 4P 40kA',
      hasPhaseRelay: false,
      phaseRelaySpec: '3P U</U>',
      hasMeter: false,
      distBlocks: [],
      controlModules: [],
      combBusbar: 'auto',
      combBusbarType: 'pin'
    },
    rcdGroups: [],
    circuits: [],
    floorPlans: [firstFloor],
    activeFloorIdx: 0,
    floorPlan: firstFloor
  };
}

// v164: Insulated DIN-Rail Distribution Terminal Blocks (פס צבירה מבודד / בלוק חלוקה)
const DIST_BLOCK_MODELS = {
  '4x7':  { id: '4x7',  poles: 4, ways: 7,  amps: 125, mods: 4, label: '4×7 (125A) — 4 מודולים',  short: '4×7 125A',  mat: 75,  lab: 65 },
  '4x11': { id: '4x11', poles: 4, ways: 11, amps: 125, mods: 6, label: '4×11 (125A) — 6 מודולים', short: '4×11 125A', mat: 105, lab: 75 },
  '4x15': { id: '4x15', poles: 4, ways: 15, amps: 125, mods: 8, label: '4×15 (125A) — 8 מודולים', short: '4×15 125A', mat: 135, lab: 85 },
  '2x7':  { id: '2x7',  poles: 2, ways: 7,  amps: 100, mods: 3, label: '2×7 (100A) — 3 מודולים',  short: '2×7 100A',  mat: 55,  lab: 55 }
};

function getDistBlockSpec(modelId) {
  return DIST_BLOCK_MODELS[modelId] || DIST_BLOCK_MODELS['4x7'];
}

// v194: Modular DIN-Rail Control & Automation Modules (קונטקטור, ריליי, שעון שבת, ממסר צעד, טיימר, ספק 24V)
const CONTROL_MODULE_CATALOG = {
  contactor_4p: { id: 'contactor_4p', kind: 'contactor', prefix: '-KM', name: 'קונטקטור 4P 40A',  sub: '4NO 230V',  rating: '40A', mods: 3, accent: '#7c3aed', mat: 165, lab: 95 },
  contactor_2p: { id: 'contactor_2p', kind: 'contactor', prefix: '-KM', name: 'קונטקטור 2P 25A',  sub: '2NO 230V',  rating: '25A', mods: 2, accent: '#7c3aed', mat: 115, lab: 80 },
  relay:        { id: 'relay',        kind: 'relay',     prefix: '-KA', name: 'ריליי פיקוד 16A',  sub: '1CO 230V',  rating: '16A', mods: 1, accent: '#0d9488', mat: 68,  lab: 55 },
  timeswitch:      { id: 'timeswitch',      kind: 'timeswitch',      prefix: '-KT', name: 'שעון שבת דיגיטלי / אסטרו', sub: '16A ASTRO', rating: '16A', mods: 2, accent: '#0284c7', mat: 195, lab: 85 },
  timeswitch_mech: { id: 'timeswitch_mech', kind: 'timeswitch_mech', prefix: '-KT', name: 'שעון שבת מכני (אנלוגי)',  sub: '16A 24h',   rating: '16A', mods: 2, accent: '#2563eb', mat: 135, lab: 85 },
  impulse:      { id: 'impulse',      kind: 'impulse',   prefix: '-KA', name: 'ממסר צעד 16A',     sub: '16A 1NO',   rating: '16A', mods: 1, accent: '#f59e0b', mat: 95,  lab: 65 },
  timer:           { id: 'timer',           kind: 'timer',           prefix: '-KT', name: 'טיימר השהיה',              sub: '0.1s–10h',  rating: '16A',  mods: 1, accent: '#10b981', mat: 125, lab: 70 },
  psu_24v:         { id: 'psu_24v',         kind: 'psu',             prefix: '-G',  name: 'ספק כח 24V DC',            sub: '24V 2.5A',  rating: '60W',  mods: 3, accent: '#475569', mat: 185, lab: 85 },
  mccb_160:        { id: 'mccb_160',        kind: 'mccb',            prefix: '-Q',  name: 'מפסק תיבה יצוקה MCCB 160A', sub: '3P 36kA',   rating: '160A', mods: 4, accent: '#dc2626', mat: 680, lab: 220 },
  power_analyzer:  { id: 'power_analyzer',  kind: 'analyzer',        prefix: '-P',  name: 'אנלייזר רשת + שנאי זרם CT', sub: '3×400V CT', rating: 'MID',  mods: 4, accent: '#0f766e', mat: 540, lab: 190 },
  plc_smart:       { id: 'plc_smart',       kind: 'plc',             prefix: '-A',  name: 'בקר בית חכם / PLC (KNX)',   sub: '4DI / 4DO', rating: 'LAN',  mods: 4, accent: '#4f46e5', mat: 720, lab: 240 },
  dlb_ev:          { id: 'dlb_ev',          kind: 'dlb',             prefix: '-K',  name: 'בקר איזון עומסים EV (DLB)', sub: 'RS485 CT',  rating: 'DLB',  mods: 2, accent: '#16a34a', mat: 390, lab: 140 }
};

function getControlModuleSpec(typeId) {
  return CONTROL_MODULE_CATALOG[typeId] || CONTROL_MODULE_CATALOG.contactor_4p;
}

function getControlModules(board) {
  const b = board || (typeof state !== 'undefined' ? state : {});
  const m = b.meta || {};
  return Array.isArray(m.controlModules) ? m.controlModules : [];
}

// v198: Standard Israeli Electrical Store DIN Enclosures Catalog (Hager Volta/Golf, ABB Mistral/AT, Schneider Pragma, Gewiss 40CD — DIN 43880 / SI 61439)
const STANDARD_ENCLOSURES = [
  { id: '12x1',  cols: 12, rows: 1,  mods: 12,  wMm: 300, hMm: 250,  dFlush: 95,  dSurface: 115, dInd: 150, cat: 'ביתי קטן' },
  { id: '18x1',  cols: 18, rows: 1,  mods: 18,  wMm: 410, hMm: 250,  dFlush: 95,  dSurface: 115, dInd: 150, cat: 'ביתי קטן' },
  { id: '12x2',  cols: 12, rows: 2,  mods: 24,  wMm: 300, hMm: 380,  dFlush: 100, dSurface: 120, dInd: 160, cat: 'דירת 2–3 חדרים' },
  { id: '18x2',  cols: 18, rows: 2,  mods: 36,  wMm: 410, hMm: 380,  dFlush: 105, dSurface: 125, dInd: 160, cat: 'דירת 3–4 חדרים' },
  { id: '12x3',  cols: 12, rows: 3,  mods: 36,  wMm: 300, hMm: 510,  dFlush: 105, dSurface: 125, dInd: 160, cat: 'צר וגבוה' },
  { id: '12x4',  cols: 12, rows: 4,  mods: 48,  wMm: 300, hMm: 640,  dFlush: 110, dSurface: 130, dInd: 180, cat: 'צר 4 שורות' },
  { id: '24x2',  cols: 24, rows: 2,  mods: 48,  wMm: 550, hMm: 450,  dFlush: 120, dSurface: 145, dInd: 200, cat: 'רחב 2 שורות' },
  { id: '18x3',  cols: 18, rows: 3,  mods: 54,  wMm: 410, hMm: 510,  dFlush: 115, dSurface: 135, dInd: 180, cat: 'דירת 4–5 חדרים (נפוץ)' },
  { id: '18x4',  cols: 18, rows: 4,  mods: 72,  wMm: 410, hMm: 640,  dFlush: 120, dSurface: 145, dInd: 200, cat: 'וילה / דירה גדולה' },
  { id: '24x3',  cols: 24, rows: 3,  mods: 72,  wMm: 550, hMm: 600,  dFlush: 130, dSurface: 160, dInd: 210, cat: 'מסחרי / עומק מוגדל' },
  { id: '24x4',  cols: 24, rows: 4,  mods: 96,  wMm: 550, hMm: 750,  dFlush: 140, dSurface: 165, dInd: 220, cat: 'מסחרי / בית חכם' },
  { id: '18x6',  cols: 18, rows: 6,  mods: 108, wMm: 430, hMm: 900,  dFlush: 140, dSurface: 165, dInd: 220, cat: 'רב-שורות צר' },
  { id: '24x5',  cols: 24, rows: 5,  mods: 120, wMm: 550, hMm: 900,  dFlush: 160, dSurface: 190, dInd: 250, cat: 'קומתי / תעשייתי' },
  { id: '24x6',  cols: 24, rows: 6,  mods: 144, wMm: 550, hMm: 1050, dFlush: 160, dSurface: 200, dInd: 250, cat: 'לוח ראשי גדול' },
  { id: '24x8',  cols: 24, rows: 8,  mods: 192, wMm: 600, hMm: 1350, dFlush: 200, dSurface: 250, dInd: 300, cat: 'ארון פח תעשייתי' },
  { id: '24x10', cols: 24, rows: 10, mods: 240, wMm: 600, hMm: 1650, dFlush: 220, dSurface: 280, dInd: 320, cat: 'ארון פח ראשי' }
];

function getEnclosureSpec(cols, rows, meta) {
  const c = Math.max(12, Number(cols) || 18);
  const r = Math.max(1, Number(rows) || 1);
  const m = meta || (typeof state !== 'undefined' && state && state.meta ? state.meta : {});
  const mount = m.enclosureMount || (c >= 24 && r >= 6 ? 'industrial' : 'flush');
  const ip = m.enclosureIp || (mount === 'industrial' ? 'IP55' : 'IP40');
  const mountLabels = { flush: 'שקוע בקיר', surface: 'על-הטיח', industrial: 'ארון פח תעשייתי' };
  const exact = STANDARD_ENCLOSURES.find(e => e.cols === c && e.rows === r);
  const wMm = exact ? exact.wMm : (c <= 12 ? 300 : (c <= 18 ? 410 : (r >= 8 ? 600 : 550)));
  const hMm = exact ? exact.hMm : (120 + r * (c >= 24 ? 150 : 130));
  const dMm = exact
    ? (mount === 'industrial' ? exact.dInd : (mount === 'surface' ? exact.dSurface : exact.dFlush))
    : (mount === 'industrial' ? 250 : (mount === 'surface' ? 145 : 115));
  return {
    id: exact ? exact.id : `${c}x${r}`,
    cols: c,
    rows: r,
    mods: c * r,
    wMm,
    hMm,
    dMm,
    mount,
    mountLabel: mountLabels[mount] || 'שקוע בקיר',
    ip,
    dimText: `${wMm}×${hMm}×${dMm} מ"מ`,
    cat: exact ? exact.cat : 'מותאם אישית'
  };
}

// v190: Auto-provision main insulated distribution block (-XD1) when 2+ downstream RCD/RCBO feeders exist
// (unless user explicitly added custom blocks or explicitly removed the auto block via distBlockAutoDisabled)
function getEffectiveDistBlocks(board) {
  const b = board || (typeof state !== 'undefined' ? state : {});
  const m = b.meta || {};
  const explicit = Array.isArray(m.distBlocks) ? m.distBlocks : [];
  if (explicit.length > 0) return explicit;
  if (m.distBlockAutoDisabled === true) return [];

  const rcdGroups = Array.isArray(b.rcdGroups) ? b.rcdGroups : [];
  const circuits = Array.isArray(b.circuits) ? b.circuits : [];
  const validRcdIds = new Set(rcdGroups.map(r => r.id));
  const seriesRcdCount = circuits.filter(c => c.device !== 'Reserve' && c.device !== 'RCBO' && c.hasSeriesRcd).length;
  const rcboCount = circuits.filter(c => c.device === 'RCBO').length;
  const rcdFeeders = rcdGroups.length + seriesRcdCount + rcboCount;
  if (rcdFeeders < 2) return [];

  const directActive = circuits.filter(c => c.device !== 'Reserve' && (c.device === 'RCBO' || !validRcdIds.has(c.rcdGroupId))).length;
  const auxTaps = (m.hasSpd ? 1 : 0) + (m.hasMeter ? 1 : 0) + (m.hasPhaseRelay ? 1 : 0);
  const totalMainFeeders = rcdGroups.length + directActive + auxTaps;
  let autoModel = '4x7';
  if (m.systemType === '1P') {
    autoModel = '2x7';
  } else if (totalMainFeeders > 10) {
    autoModel = '4x15';
  } else if (totalMainFeeders > 6) {
    autoModel = '4x11';
  }
  return [{ id: 'auto-xd1', model: autoModel, after: 'main', auto: true }];
}

// v178: Compute real terminal usage & capacity (ways - 1 outgoing terminals) for every configured distribution block (-XD)
function analyzeDistBlocksCapacity(board) {
  const b = board || (typeof state !== 'undefined' ? state : {});
  const m = b.meta || {};
  const dbs = getEffectiveDistBlocks(b);
  if (dbs.length === 0) return [];

  const rcdGroups = Array.isArray(b.rcdGroups) ? b.rcdGroups : [];
  const circuits = Array.isArray(b.circuits) ? b.circuits : [];
  const validRcdIds = new Set(rcdGroups.map(r => r.id));

  // Count total main-level outgoing feeders (RCD groups + direct active circuits + optional panel supply taps)
  const directActive = circuits.filter(c => c.device !== 'Reserve' && (c.device === 'RCBO' || !validRcdIds.has(c.rcdGroupId))).length;
  const auxTaps = (m.hasSpd ? 1 : 0) + (m.hasMeter ? 1 : 0) + (m.hasPhaseRelay ? 1 : 0);
  const totalMainFeeders = rcdGroups.length + directActive + auxTaps;

  // Allocate main-level feeders sequentially across main distribution blocks (if multiple exist)
  const mainBlocks = [];
  const rcdBlockMap = new Map();
  dbs.forEach((db, idx) => {
    const spec = getDistBlockSpec(db.model);
    const maxOut = Math.max(1, (Number(spec.ways) || 7) - 1);
    const isMain = !db.after || db.after === 'main' || !validRcdIds.has(db.after);
    const entry = {
      id: db.id,
      idx,
      code: `-XD${idx + 1}`,
      model: spec.id,
      spec,
      after: isMain ? 'main' : db.after,
      maxOut,
      usedOut: 0,
      spareOut: maxOut,
      overload: false,
      suggestedModel: null
    };
    if (isMain) {
      mainBlocks.push(entry);
    } else {
      if (!rcdBlockMap.has(db.after)) rcdBlockMap.set(db.after, []);
      rcdBlockMap.get(db.after).push(entry);
    }
  });

  // Distribute main feeders across mainBlocks
  let remMain = totalMainFeeders;
  mainBlocks.forEach((entry, i) => {
    const isLast = i === mainBlocks.length - 1;
    entry.usedOut = isLast ? remMain : Math.min(entry.maxOut, remMain);
    remMain = Math.max(0, remMain - entry.usedOut);
  });

  // Distribute per-RCD child circuits across blocks attached to that RCD
  rcdBlockMap.forEach((list, rcdId) => {
    const kids = circuits.filter(c => c.rcdGroupId === rcdId && c.device !== 'RCBO' && c.device !== 'Reserve');
    // Worst-case phase occupancy on 3P block vs total circuits on 1P block
    let remKids = kids.length;
    if (m.systemType === '3P' && list[0] && list[0].spec.poles >= 4) {
      const counts = { L1: 0, L2: 0, L3: 0 };
      kids.forEach(c => {
        if (c.poles === '3P' || c.poles === '3P+N' || c.poles === '4P') {
          counts.L1++; counts.L2++; counts.L3++;
        } else {
          const ph = ['L1', 'L2', 'L3'].includes(c.phase) ? c.phase : 'L1';
          counts[ph]++;
        }
      });
      remKids = Math.max(counts.L1, counts.L2, counts.L3);
    }
    list.forEach((entry, i) => {
      const isLast = i === list.length - 1;
      entry.usedOut = isLast ? remKids : Math.min(entry.maxOut, remKids);
      remKids = Math.max(0, remKids - entry.usedOut);
    });
  });

  // Finalize spareOut, overload & recommended upgrade model
  const allEntries = [...mainBlocks, ...Array.from(rcdBlockMap.values()).flat()].sort((a, b) => a.idx - b.idx);
  allEntries.forEach(e => {
    e.spareOut = Math.max(0, e.maxOut - e.usedOut);
    e.overload = e.usedOut > e.maxOut;
    if (e.overload) {
      if (e.usedOut <= 10 && e.spec.ways < 11) e.suggestedModel = '4x11';
      else if (e.usedOut <= 14 && e.spec.ways < 15) e.suggestedModel = '4x15';
      else e.suggestedModel = null; // Needs an additional distribution block
    }
  });
  return allEntries;
}

// v165/v183: Comb Busbar (פס גישור פינים / מזלג) helper — defaults to 'auto' when unset
function getEffectiveCombBusbar(meta) {
  const m = meta || (typeof state !== 'undefined' && state.meta) || {};
  const mode = m.combBusbar === undefined ? 'auto' : (m.combBusbar || 'none');
  if (mode === 'none') return { enabled: false, mode: 'none', poles: 0, type: 'pin', amps: 63, typeHeb: 'פינים', label: '' };
  const poles = mode === 'auto' ? (m.systemType === '1P' ? 1 : 3) : (mode === '1P' ? 1 : (mode === '4P' ? 4 : 3));
  const type = m.combBusbarType === 'fork' ? 'fork' : 'pin';
  const amps = poles === 1 ? 63 : 80;
  const typeHeb = type === 'fork' ? 'מזלג' : 'פינים';
  return {
    enabled: true,
    mode,
    poles,
    type,
    amps,
    typeHeb,
    label: `פס גישור ${typeHeb} ${poles}P ${amps}A`
  };
}

// =========================================================================
// STATE MANAGEMENT, AUTO-SAVE, SAVED PROJECTS & ISRAELI BOARD TEMPLATES
// =========================================================================
const PANEL_PRESET_TEMPLATES = [
  {
    id: 'studio_1p',
    badge: '1×40A',
    title: 'יחידת דיור (חד-פאזי)',
    desc: 'פחת 2P 40A + 6 מעגלים: תאורה, שקעים, מזגן, דוד, מקרר וכביסה'
  },
  {
    id: 'apt_3r_3p',
    badge: '3×25A',
    title: 'דירת 3 חדרים (תלת-פאזי)',
    desc: '2 פחתים 4P 40A + 10 מעגלים מאוזנים לתאורה, שקעים, מזגנים, דוד ומטבח'
  },
  {
    id: 'apt_5r_3p',
    badge: '3×40A',
    title: 'דירת 5 חדרים מלאה + SPD',
    desc: '3 פחתים 4P + מגן ברקים SPD + 15 מעגלים כולל כיריים 3P, תנור, מדיח, 3 מזגנים ודוד'
  },
  {
    id: 'villa_ev_3p',
    badge: '3×63A + EV',
    title: 'בית פרטי + עמדת EV + פחת S',
    desc: 'פחת ראשי סלקטיבי 300mA S + SPD + 3 פחתים 63A + RCBO Type B לעמדת טעינה 11kW'
  },
  {
    id: 'office_3p',
    badge: '3×40A מסחרי',
    title: 'משרד / חנות (תלת-פאזי)',
    desc: 'SPD + 2 פחתים + RCBO ייעודי לתקשורת/שרתים, מיזוג 3P, תאורת חירום ועמדות עבודה'
  }
];

function createPresetBoard(templateId) {
  const b = createEmptyBoard();
  const mkC = (opts) => ({
    id: uid('c'),
    name: opts.name,
    rcdGroupId: opts.rcd || 'none',
    device: opts.device || 'MCB',
    poles: opts.poles || '1P',
    amps: opts.amps || 16,
    curve: opts.curve || 'C',
    phase: opts.phase || 'L1',
    cableType: opts.cableType || 'H07V-U (בצינור)',
    cores: opts.cores || 3,
    crossSection: opts.sec || 2.5,
    install: opts.install || 'צינור סמוי',
    kw: opts.kw ?? 2.0,
    lengthM: opts.len || 15,
    icon: opts.icon || 'socket',
    hasSeriesRcd: false,
    ...(opts.rcdMa ? { rcdMa: opts.rcdMa } : {}),
    ...(opts.rcdType ? { rcdType: opts.rcdType } : {})
  });

  if (templateId === 'studio_1p') {
    b.meta.projectName = 'יחידת דיור — תבנית';
    b.meta.panelName = 'לוח דירתי חד-פאזי';
    b.meta.systemType = '1P';
    b.meta.incomingCable = 'NYY 3x10mm²';
    b.meta.mainBreaker = { type: 'MCB', poles: '1P+N', amps: 40, curve: 'C', ka: 10 };
    const r1 = { id: uid('rcd'), name: 'פחת ראשי', poles: '2P', amps: 40, ma: 30, type: 'A' };
    b.rcdGroups = [r1];
    b.circuits = [
      mkC({ name: 'תאורה כללית', rcd: r1.id, amps: 10, sec: 1.5, kw: 0.8, icon: 'lighting', len: 14 }),
      mkC({ name: 'שקעי חדר וסלון', rcd: r1.id, amps: 16, sec: 2.5, kw: 2.0, icon: 'socket', len: 16 }),
      mkC({ name: 'שקעי מטבחון ומקרר', rcd: r1.id, amps: 16, sec: 2.5, kw: 2.4, icon: 'socket', len: 14 }),
      mkC({ name: 'מזגן 1.5 כ״ס', rcd: r1.id, amps: 16, sec: 2.5, kw: 1.8, icon: 'ac', len: 18 }),
      mkC({ name: 'דוד שמש', rcd: r1.id, amps: 16, sec: 2.5, kw: 2.5, icon: 'boiler', len: 20 }),
      mkC({ name: 'מכונת כביסה', rcd: r1.id, amps: 16, sec: 2.5, kw: 2.2, icon: 'socket', len: 15 })
    ];
    return b;
  }

  if (templateId === 'apt_3r_3p') {
    b.meta.projectName = 'דירת 3 חדרים — תבנית';
    b.meta.panelName = 'לוח ראשי דירתי';
    b.meta.systemType = '3P';
    b.meta.incomingCable = 'NYY 5x10mm²';
    b.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 25, curve: 'C', ka: 10 };
    const r1 = { id: uid('rcd'), name: 'פחת תאורה ושקעים', poles: '4P', amps: 40, ma: 30, type: 'A' };
    const r2 = { id: uid('rcd'), name: 'פחת מטבח וכוח', poles: '4P', amps: 40, ma: 30, type: 'A' };
    b.rcdGroups = [r1, r2];
    b.circuits = [
      mkC({ name: 'תאורה סלון ומטבח', rcd: r1.id, amps: 10, phase: 'L1', sec: 1.5, kw: 0.9, icon: 'lighting', len: 16 }),
      mkC({ name: 'תאורה חדרים ורחצה', rcd: r1.id, amps: 10, phase: 'L2', sec: 1.5, kw: 0.8, icon: 'lighting', len: 18 }),
      mkC({ name: 'שקעי סלון ותקשורת', rcd: r1.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.0, icon: 'socket', len: 15 }),
      mkC({ name: 'שקעי חדרי שינה', rcd: r1.id, amps: 16, phase: 'L1', sec: 2.5, kw: 1.8, icon: 'socket', len: 20 }),
      mkC({ name: 'מזגן סלון', rcd: r1.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.4, icon: 'ac', len: 18 }),
      mkC({ name: 'מזגן חדר שינה', rcd: r2.id, amps: 16, phase: 'L3', sec: 2.5, kw: 1.6, icon: 'ac', len: 22 }),
      mkC({ name: 'שקעי שירות מטבח', rcd: r2.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.4, icon: 'socket', len: 14 }),
      mkC({ name: 'תנור אפייה', rcd: r2.id, amps: 16, phase: 'L2', sec: 2.5, kw: 3.0, icon: 'stove', len: 14 }),
      mkC({ name: 'דוד שמש', rcd: r2.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.5, icon: 'boiler', len: 22 }),
      mkC({ name: 'מכונת כביסה', rcd: r2.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.2, icon: 'socket', len: 16 })
    ];
    return b;
  }

  if (templateId === 'villa_ev_3p') {
    b.meta.projectName = 'בית פרטי + EV — תבנית';
    b.meta.panelName = 'לוח ראשי בית פרטי';
    b.meta.systemType = '3P';
    b.meta.incomingCable = 'NYY 5x16mm²';
    b.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 63, curve: 'C', ka: 10 };
    b.meta.hasMainRcd = true;
    b.meta.mainRcd = { poles: '4P', amps: 63, ma: 300, type: 'S' };
    b.meta.hasSpd = true;
    b.meta.spdSpec = 'T2 4P 40kA';
    const r1 = { id: uid('rcd'), name: 'פחת קומת קרקע', poles: '4P', amps: 63, ma: 30, type: 'A' };
    const r2 = { id: uid('rcd'), name: 'פחת מטבח ומיזוג', poles: '4P', amps: 63, ma: 30, type: 'A' };
    const r3 = { id: uid('rcd'), name: 'פחת חוץ וחדרים', poles: '4P', amps: 63, ma: 30, type: 'A' };
    b.rcdGroups = [r1, r2, r3];
    b.circuits = [
      mkC({ name: 'תאורה סלון ומטבח', rcd: r1.id, amps: 10, phase: 'L1', sec: 1.5, kw: 1.1, icon: 'lighting', len: 18 }),
      mkC({ name: 'שקעי סלון ופינת אוכל', rcd: r1.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.2, icon: 'socket', len: 18 }),
      mkC({ name: 'תריסים חשמליים', rcd: r1.id, amps: 10, phase: 'L3', sec: 1.5, kw: 1.0, icon: 'shutter', len: 22 }),
      mkC({ name: 'כיריים אינדוקציה (3P)', rcd: r2.id, poles: '3P', amps: 16, phase: '3~', cores: 5, sec: 2.5, kw: 7.2, icon: 'stove', len: 16 }),
      mkC({ name: 'תנור אפייה', rcd: r2.id, amps: 16, phase: 'L1', sec: 2.5, kw: 3.2, icon: 'stove', len: 16 }),
      mkC({ name: 'מדיח כלים', rcd: r2.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.2, icon: 'socket', len: 16 }),
      mkC({ name: 'מיזוג מרכזי (3P)', rcd: r2.id, poles: '3P', amps: 20, phase: '3~', cores: 5, sec: 4, kw: 6.5, icon: 'ac', len: 24 }),
      mkC({ name: 'דוד שמש', rcd: r3.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.5, icon: 'boiler', len: 26 }),
      mkC({ name: 'תאורת גינה ושער', rcd: r3.id, amps: 10, phase: 'L1', cableType: 'NYY', sec: 2.5, kw: 1.2, icon: 'lighting', len: 30 }),
      mkC({ name: 'כביסה ומייבש', rcd: r3.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.8, icon: 'socket', len: 18 }),
      mkC({ name: 'עמדת טעינה EV 11kW', rcd: 'none', device: 'RCBO', poles: '3P+N', amps: 20, phase: '3~', cableType: 'XLPE (N2XY)', cores: 5, sec: 6, kw: 11.0, icon: 'ev', len: 28, rcdMa: 30, rcdType: 'B' })
    ];
    return b;
  }

  if (templateId === 'office_3p') {
    b.meta.projectName = 'משרד / חנות — תבנית';
    b.meta.panelName = 'לוח חשמל מסחרי';
    b.meta.systemType = '3P';
    b.meta.incomingCable = 'NYY 5x16mm²';
    b.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
    b.meta.hasSpd = true;
    b.meta.spdSpec = 'T2 4P 40kA';
    const r1 = { id: uid('rcd'), name: 'פחת תאורה ועמדות', poles: '4P', amps: 40, ma: 30, type: 'A' };
    const r2 = { id: uid('rcd'), name: 'פחת מיזוג ומטבחון', poles: '4P', amps: 40, ma: 30, type: 'A' };
    b.rcdGroups = [r1, r2];
    b.circuits = [
      mkC({ name: 'תאורה ראשית LED', rcd: r1.id, amps: 10, phase: 'L1', sec: 1.5, kw: 1.2, icon: 'lighting', len: 20 }),
      mkC({ name: 'תאורת חירום ושילוט', rcd: r1.id, amps: 10, phase: 'L2', sec: 1.5, kw: 0.4, icon: 'lighting', len: 22 }),
      mkC({ name: 'שקעי עמדות א׳', rcd: r1.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.4, icon: 'socket', len: 18 }),
      mkC({ name: 'שקעי עמדות ב׳', rcd: r1.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.4, icon: 'socket', len: 22 }),
      mkC({ name: 'מיזוג VRF תלת-פאזי', rcd: r2.id, poles: '3P', amps: 25, phase: '3~', cores: 5, sec: 6, kw: 9.0, icon: 'ac', len: 25 }),
      mkC({ name: 'מטבחון ובר מים', rcd: r2.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.8, icon: 'socket', len: 16 }),
      mkC({ name: 'מקרר ומיקרוגל', rcd: r2.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.2, icon: 'socket', len: 16 }),
      mkC({ name: 'ארון תקשורת ושרתים', rcd: 'none', device: 'RCBO', poles: '1P+N', amps: 16, phase: 'L1', sec: 2.5, kw: 1.8, icon: 'comm', len: 15, rcdMa: 30, rcdType: 'A' })
    ];
    return b;
  }

  // Default: apt_5r_3p (5-room Israeli apartment)
  b.meta.projectName = 'דירת 5 חדרים — תבנית';
  b.meta.panelName = 'לוח ראשי דירתי';
  b.meta.systemType = '3P';
  b.meta.incomingCable = 'NYY 5x10mm²';
  b.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
  b.meta.hasSpd = true;
  b.meta.spdSpec = 'T2 4P 40kA';
  const r1 = { id: uid('rcd'), name: 'פחת תאורה ושקעים', poles: '4P', amps: 40, ma: 30, type: 'A' };
  const r2 = { id: uid('rcd'), name: 'פחת מטבח וכוח', poles: '4P', amps: 40, ma: 30, type: 'A' };
  const r3 = { id: uid('rcd'), name: 'פחת מיזוג ודוד', poles: '4P', amps: 40, ma: 30, type: 'A' };
  b.rcdGroups = [r1, r2, r3];
  b.circuits = [
    mkC({ name: 'תאורה סלון ומטבח', rcd: r1.id, amps: 10, phase: 'L1', sec: 1.5, kw: 1.0, icon: 'lighting', len: 16 }),
    mkC({ name: 'תאורה חדרי שינה', rcd: r1.id, amps: 10, phase: 'L2', sec: 1.5, kw: 0.9, icon: 'lighting', len: 22 }),
    mkC({ name: 'שקעי סלון ותקשורת', rcd: r1.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.2, icon: 'socket', len: 16 }),
    mkC({ name: 'שקעי חדרים א׳-ב׳', rcd: r1.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.0, icon: 'socket', len: 22 }),
    mkC({ name: 'שקעי הורים ורחצה', rcd: r1.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.0, icon: 'socket', len: 24 }),
    mkC({ name: 'כיריים אינדוקציה 3P', rcd: r2.id, poles: '3P', amps: 16, phase: '3~', cores: 5, sec: 2.5, kw: 7.2, icon: 'stove', len: 15 }),
    mkC({ name: 'תנור אפייה', rcd: r2.id, amps: 16, phase: 'L3', sec: 2.5, kw: 3.2, icon: 'stove', len: 15 }),
    mkC({ name: 'מדיח כלים', rcd: r2.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.2, icon: 'socket', len: 15 }),
    mkC({ name: 'שקעי שירות מטבח', rcd: r2.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.5, icon: 'socket', len: 14 }),
    mkC({ name: 'מכונת כביסה', rcd: r2.id, amps: 16, phase: 'L3', sec: 2.5, kw: 2.2, icon: 'socket', len: 18 }),
    mkC({ name: 'מייבש כביסה', rcd: r2.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.4, icon: 'socket', len: 18 }),
    mkC({ name: 'מזגן סלון', rcd: r3.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.6, icon: 'ac', len: 18 }),
    mkC({ name: 'מזגן חדר הורים', rcd: r3.id, amps: 16, phase: 'L3', sec: 2.5, kw: 1.8, icon: 'ac', len: 24 }),
    mkC({ name: 'מזגני חדרים', rcd: r3.id, amps: 16, phase: 'L1', sec: 2.5, kw: 2.0, icon: 'ac', len: 24 }),
    mkC({ name: 'דוד שמש', rcd: r3.id, amps: 16, phase: 'L2', sec: 2.5, kw: 2.5, icon: 'boiler', len: 22 })
  ];
  return b;
}

function loadSavedProjectsList() {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSavedProjectsList(list) {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
  updateSavedProjectsBadge(list.length);
}

function updateSavedProjectsBadge(count) {
  const el = document.getElementById('export-saved-count');
  if (el) el.textContent = String(typeof count === 'number' ? count : loadSavedProjectsList().length);
}

function loadAutosavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyBoard();
    const parsed = JSON.parse(raw);
    if (parsed && parsed.meta && Array.isArray(parsed.circuits)) {
      if (!Array.isArray(parsed.rcdGroups)) parsed.rcdGroups = [];
      return parsed;
    }
  } catch {
    // Ignore malformed localStorage
  }
  return createEmptyBoard();
}

let state = null; // Initialized on boot in js/app.js after all tab modules load
let ui = {
  view: 'canvas', // 'canvas' | 'floorplan' | 'table' | 'checks'
  selection: { kind: 'panel', id: null }, // 'panel' | 'circuit' | 'rcd' | 'none' | 'fp-point' | 'fp-room' | 'fp-wall' | 'fp-opening' | 'fp-wire' | 'fp-furn' | 'fp-note' | 'fp-measure'
  paperMode: true,
  showTable: true,
  sldCompact: false,
  showIecTags: true,
  showCableLabels: true,
  panelCols: 18,
  panelRows: 0,
  panelShowLabels: true,
  panelShowWires: true,
  zoom: 1,
  panX: 24,
  panY: 16,
  fpTool: 'select', // 'select' | 'box' | 'place' | 'wire' | 'conduit' | 'opening' | 'wall' | 'furn' | 'measure' | 'note' | 'calibrate'
  fpOpeningType: 'door',
  fpFurnType: 'kitchen',
  fpWireFromId: null,
  fpCircuitId: '__new__',
  fpSymbol: 'socket',
  fpColorMode: 'phase', // 'phase' | 'system' | 'mono'
  fpSpotlightCircId: '',
  fpLocks: { structure: false, furniture: false, electrical: false, annotations: false },
  fpVis: { furniture: true, wires: true, annotations: true },
  fpMultiSel: [],
  fpGridSnapM: 0,
  fpOrtho: false,
  fpSpacePan: false,
  fpPolyDraft: null,
  fpZoom: 1,
  fpPanX: 20,
  fpPanY: 16,
  search: '',
  filterPhase: 'all',
  fieldMode: false,
  fieldOnlyPending: false
};

const historyStack = [];
const redoStack = [];
let lastSvgWidth = 1100;
let lastSvgHeight = 790;

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    // Also keep matching Saved Project library entry in sync automatically
    if (state && state.projectId) {
      const list = loadSavedProjectsList();
      const idx = list.findIndex(p => p.id === state.projectId);
      if (idx >= 0) {
        const m = state.meta || {};
        const mb = m.mainBreaker || { amps: 40 };
        list[idx] = {
          ...list[idx],
          name: m.projectName || 'פרויקט ללא שם',
          panelName: m.panelName || 'לוח חשמל',
          systemLabel: m.systemType === '3P' ? `3×${mb.amps}A` : `1×${mb.amps}A`,
          circuitsCount: Array.isArray(state.circuits) ? state.circuits.length : 0,
          updatedAt: new Date().toISOString(),
          data: JSON.parse(JSON.stringify(state))
        };
        saveSavedProjectsList(list);
      }
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function saveCurrentProjectToLibrary(asCopy) {
  const list = loadSavedProjectsList();
  const m = state.meta || {};
  const mb = m.mainBreaker || { amps: 40 };
  const now = new Date().toISOString();
  let pid = (!asCopy && state.projectId) ? state.projectId : uid('proj');
  state.projectId = pid;
  const entry = {
    id: pid,
    name: m.projectName || 'פרויקט ללא שם',
    panelName: m.panelName || 'לוח חשמל',
    systemLabel: m.systemType === '3P' ? `3×${mb.amps}A` : `1×${mb.amps}A`,
    circuitsCount: Array.isArray(state.circuits) ? state.circuits.length : 0,
    updatedAt: now,
    data: JSON.parse(JSON.stringify(state))
  };
  const existingIdx = list.findIndex(p => p.id === pid);
  if (existingIdx >= 0) {
    list[existingIdx] = entry;
  } else {
    list.unshift(entry);
  }
  saveSavedProjectsList(list);
  persistState();
  renderProjectsModal();
  showToast(existingIdx >= 0 ? `הפרויקט "${entry.name}" עודכן בספרייה` : `הפרויקט "${entry.name}" נשמר בספריית הפרויקטים`);
}

function openSavedProject(projId) {
  const list = loadSavedProjectsList();
  const found = list.find(p => p.id === projId);
  if (!found || !found.data) return;
  commitChange(() => {
    state = JSON.parse(JSON.stringify(found.data));
    state.projectId = found.id;
    ensureFloorPlans();
    ui.selection = { kind: 'panel', id: null };
  });
  const modal = document.getElementById('projects-modal');
  if (modal) modal.classList.add('hidden');
  setTimeout(() => {
    if (ui.view === 'panel') fitPanelToViewport();
    else if (ui.view === 'floorplan') refreshFpForViewport();
    else refreshSldForViewport();
  }, 40);
  showToast(`נפתח הפרויקט "${found.name}"`);
}

function duplicateSavedProject(projId) {
  const list = loadSavedProjectsList();
  const found = list.find(p => p.id === projId);
  if (!found || !found.data) return;
  const copyData = JSON.parse(JSON.stringify(found.data));
  const newId = uid('proj');
  copyData.projectId = newId;
  if (copyData.meta) copyData.meta.projectName = `${found.name} (עותק)`;
  const copyEntry = {
    ...found,
    id: newId,
    name: `${found.name} (עותק)`,
    updatedAt: new Date().toISOString(),
    data: copyData
  };
  list.unshift(copyEntry);
  saveSavedProjectsList(list);
  renderProjectsModal();
  showToast(`נוצר עותק "${copyEntry.name}"`);
}

function deleteSavedProject(projId) {
  const list = loadSavedProjectsList();
  const next = list.filter(p => p.id !== projId);
  if (state.projectId === projId) delete state.projectId;
  saveSavedProjectsList(next);
  persistState();
  renderProjectsModal();
  showToast('הפרויקט נמחק מהספרייה');
}

function loadPresetBoardTemplate(templateId) {
  const tpl = PANEL_PRESET_TEMPLATES.find(t => t.id === templateId);
  commitChange(() => {
    state = createPresetBoard(templateId);
    ensureFloorPlans();
    ui.selection = { kind: 'panel', id: null };
  });
  const modal = document.getElementById('projects-modal');
  if (modal) modal.classList.add('hidden');
  setTimeout(() => {
    if (ui.view === 'panel') fitPanelToViewport();
    else if (ui.view === 'floorplan') refreshFpForViewport();
    else refreshSldForViewport();
  }, 40);
  showToast(`נטענה תבנית: ${tpl ? tpl.title : templateId}`);
}

function renderProjectsModal() {
  const tplGrid = document.getElementById('projects-templates-grid');
  const listEl = document.getElementById('projects-saved-list');
  if (!tplGrid || !listEl) return;

  tplGrid.innerHTML = PANEL_PRESET_TEMPLATES.map(t => `
    <button type="button" data-load-preset="${esc(t.id)}" class="text-right p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--secondary)] transition-colors flex flex-col gap-1">
      <div class="flex items-center justify-between gap-1.5 w-full">
        <strong class="text-xs text-[var(--foreground)]">${esc(t.title)}</strong>
        <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--primary)] font-mono font-bold text-[10px] ltr-num shrink-0">${esc(t.badge)}</span>
      </div>
      <span class="text-[11px] text-[var(--muted-foreground)] leading-snug">${esc(t.desc)}</span>
    </button>
  `).join('');

  tplGrid.querySelectorAll('[data-load-preset]').forEach(btn => {
    btn.addEventListener('click', () => loadPresetBoardTemplate(btn.getAttribute('data-load-preset')));
  });

  const searchQ = (document.getElementById('inp-projects-search')?.value || '').trim().toLowerCase();
  const list = loadSavedProjectsList();
  updateSavedProjectsBadge(list.length);
  const filtered = searchQ
    ? list.filter(p => (p.name || '').toLowerCase().includes(searchQ) || (p.panelName || '').toLowerCase().includes(searchQ))
    : list;

  if (!filtered.length) {
    listEl.innerHTML = `<div class="p-4 rounded-xl bg-[var(--card)] border border-dashed border-[var(--border)] text-center text-[var(--muted-foreground)]">
      ${list.length ? 'לא נמצאו פרויקטים התואמים לחיפוש.' : 'טרם נשמרו פרויקטים בספרייה — לחץ על "+ שמור פרויקט נוכחי" כדי לשמור לקוח/פרויקט למעבר מהיר.'}
    </div>`;
    return;
  }

  const fmtDate = (iso) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('he-IL') + ' ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  listEl.innerHTML = filtered.map(p => {
    const isCur = state && state.projectId === p.id;
    return `
      <div class="p-2.5 rounded-xl bg-[var(--card)] border ${isCur ? 'border-[var(--primary)]' : 'border-[var(--border)]'} flex items-center justify-between gap-2 flex-wrap">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <strong class="text-xs truncate">${esc(p.name)}</strong>
            ${isCur ? '<span class="px-1.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[10px] font-bold">פתוח כעת</span>' : ''}
            <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono text-[10px] ltr-num">${esc(p.systemLabel || '3×40A')}</span>
          </div>
          <div class="text-[11px] text-[var(--muted-foreground)] mt-0.5">
            ${esc(p.panelName)} • ${Number(p.circuitsCount || 0)} מעגלים • עודכן: <span class="ltr-num">${esc(fmtDate(p.updatedAt))}</span>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-proj-open="${esc(p.id)}" class="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90">פתח</button>
          <button type="button" data-proj-dup="${esc(p.id)}" class="px-2 py-1 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)]">שכפל</button>
          <button type="button" data-proj-del="${esc(p.id)}" class="px-2 py-1 rounded-lg border border-[var(--border)] text-[var(--error)] hover:bg-[var(--secondary)]">מחק</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-proj-open]').forEach(btn => {
    btn.addEventListener('click', () => openSavedProject(btn.getAttribute('data-proj-open')));
  });
  listEl.querySelectorAll('[data-proj-dup]').forEach(btn => {
    btn.addEventListener('click', () => duplicateSavedProject(btn.getAttribute('data-proj-dup')));
  });
  listEl.querySelectorAll('[data-proj-del]').forEach(btn => {
    btn.addEventListener('click', () => deleteSavedProject(btn.getAttribute('data-proj-del')));
  });
}

function openProjectsModal() {
  renderProjectsModal();
  const modal = document.getElementById('projects-modal');
  if (modal) modal.classList.remove('hidden');
}

function pushHistory() {
  historyStack.push(JSON.stringify(state));
  if (historyStack.length > 40) historyStack.shift();
  redoStack.length = 0;
  updateUndoRedoButtons();
}

function commitChange(mutator, skipHistory) {
  if (!skipHistory) pushHistory();
  mutator();
  persistState();
  renderAll();
}

function undo() {
  if (!historyStack.length) return;
  redoStack.push(JSON.stringify(state));
  state = JSON.parse(historyStack.pop());
  persistState();
  updateUndoRedoButtons();
  renderAll();
  showToast('בוטלה פעולה אחרונה');
}

function redo() {
  if (!redoStack.length) return;
  historyStack.push(JSON.stringify(state));
  state = JSON.parse(redoStack.pop());
  persistState();
  updateUndoRedoButtons();
  renderAll();
  showToast('הפעולה שוחזרה');
}

function updateUndoRedoButtons() {
  const u = document.getElementById('btn-undo');
  const r = document.getElementById('btn-redo');
  const canUndo = historyStack.length > 0;
  const canRedo = redoStack.length > 0;
  if (u) u.disabled = !canUndo;
  if (r) r.disabled = !canRedo;
  document.querySelectorAll('[data-undo-btn]').forEach(b => { b.disabled = !canUndo; });
  document.querySelectorAll('[data-redo-btn]').forEach(b => { b.disabled = !canRedo; });
}

// =========================================================================
// MASTER RENDER
// =========================================================================
// PRIORITY 3: MULTI-BOARD / SUB-PANELS ENGINE (MAIN + SUB-PANELS WITH LOAD CASCADE)
// =========================================================================
function snapshotActiveBoardFields() {
  return {
    meta: JSON.parse(JSON.stringify(state.meta || {})),
    rcdGroups: JSON.parse(JSON.stringify(state.rcdGroups || [])),
    circuits: JSON.parse(JSON.stringify(state.circuits || [])),
    dinOrder: Array.isArray(state.dinOrder) ? [...state.dinOrder] : [],
    inspection: state.inspection ? JSON.parse(JSON.stringify(state.inspection)) : undefined
  };
}

function ensureProjectBoards() {
  if (!Array.isArray(state.boards) || state.boards.length === 0) {
    const mainId = state.activeBoardId || 'board_main';
    state.boards = [{
      id: mainId,
      isMain: true,
      parentBoardId: null,
      linkedCircuitId: null,
      ...snapshotActiveBoardFields()
    }];
    state.activeBoardId = mainId;
  }
  const mainBoard = state.boards.find(b => b.isMain) || state.boards[0];
  state.boards.forEach(b => {
    if (b.isMain) b.parentBoardId = null;
    else if (!b.parentBoardId || !state.boards.some(p => p.id === b.parentBoardId)) b.parentBoardId = mainBoard.id;
  });
  if (!state.activeBoardId || !state.boards.some(b => b.id === state.activeBoardId)) {
    state.activeBoardId = state.boards[0].id;
  }
  return state.boards;
}

function getBoardDepth(boardId, boards) {
  let d = 0;
  let cur = boards.find(b => b.id === boardId);
  const seen = new Set();
  while (cur && cur.parentBoardId && !seen.has(cur.id)) {
    seen.add(cur.id);
    d++;
    cur = boards.find(b => b.id === cur.parentBoardId);
  }
  return d;
}

function getBoardTierCode(depth) {
  if (depth <= 0) return 'MDB';
  if (depth === 1) return 'SDB';
  return 'SSDB';
}

function getBoardsInTreeOrder(boards) {
  const ordered = [];
  const visited = new Set();
  const visit = (parentId) => {
    boards.filter(b => (b.parentBoardId || null) === parentId).forEach(b => {
      if (visited.has(b.id)) return;
      visited.add(b.id);
      ordered.push(b);
      visit(b.id);
    });
  };
  visit(null);
  boards.forEach(b => { if (!visited.has(b.id)) ordered.push(b); });
  return ordered;
}

function syncActiveBoardIntoList() {
  const boards = ensureProjectBoards();
  const cur = boards.find(b => b.id === state.activeBoardId);
  if (cur) {
    const snap = snapshotActiveBoardFields();
    cur.meta = snap.meta;
    cur.rcdGroups = snap.rcdGroups;
    cur.circuits = snap.circuits;
    cur.dinOrder = snap.dinOrder;
    cur.inspection = snap.inspection;
  }
}

// Bottom-up hierarchical load cascade: SSDB -> SDB -> MDB
function syncSubPanelFeederLoads() {
  const boards = ensureProjectBoards();
  const byDepthDesc = [...boards].sort((a, b) => getBoardDepth(b.id, boards) - getBoardDepth(a.id, boards));
  byDepthDesc.forEach(b => {
    if (b.isMain || !b.linkedCircuitId || !b.parentBoardId) return;
    const parent = boards.find(p => p.id === b.parentBoardId);
    if (!parent) return;
    const parentCircs = (state.activeBoardId === parent.id) ? state.circuits : (parent.circuits || []);
    const feeder = parentCircs.find(c => c.id === b.linkedCircuitId);
    if (!feeder) return;
    const subCircs = (state.activeBoardId === b.id) ? state.circuits : (b.circuits || []);
    const subMeta = (state.activeBoardId === b.id) ? state.meta : (b.meta || {});
    const subKw = subCircs.filter(c => c.device !== 'Reserve').reduce((s, c) => s + Math.max(0, Number(c.kw) || 0), 0);
    const subDf = Number(subMeta.diversityFactor) || 0.7;
    const effKw = Math.max(0.5, Number((subKw * subDf).toFixed(1)));
    feeder.kw = effKw;
    if (subMeta.panelName) feeder.name = `הזנה — ${subMeta.panelName}`;
  });
}

function switchActiveBoard(boardId) {
  const boards = ensureProjectBoards();
  if (boardId === state.activeBoardId) return;
  const target = boards.find(b => b.id === boardId);
  if (!target) return;
  commitChange(() => {
    syncActiveBoardIntoList();
    syncSubPanelFeederLoads();
    const tgt = state.boards.find(b => b.id === boardId);
    state.activeBoardId = tgt.id;
    state.meta = JSON.parse(JSON.stringify(tgt.meta));
    state.rcdGroups = JSON.parse(JSON.stringify(tgt.rcdGroups || []));
    state.circuits = JSON.parse(JSON.stringify(tgt.circuits || []));
    state.dinOrder = Array.isArray(tgt.dinOrder) ? [...tgt.dinOrder] : [];
    state.inspection = tgt.inspection ? JSON.parse(JSON.stringify(tgt.inspection)) : undefined;
    ui.selection = { kind: 'panel', id: null };
    ui.selectedDinKey = '';
    ui.sldSheet = 0;
    syncSubPanelFeederLoads();
  });
  setTimeout(() => {
    if (ui.view === 'panel') fitPanelToViewport();
    else if (ui.view === 'canvas') refreshSldForViewport();
  }, 35);
  showToast(`עברת ל-${state.meta.panelName || 'לוח'}`);
}

function addSubPanel(parentBoardIdOverride) {
  let parentLabel = 'לוח ראשי';
  commitChange(() => {
    const boards = ensureProjectBoards();
    syncActiveBoardIntoList();
    const parentId = (typeof parentBoardIdOverride === 'string' && boards.some(b => b.id === parentBoardIdOverride))
      ? parentBoardIdOverride
      : state.activeBoardId;
    const parentBoard = boards.find(b => b.id === parentId) || boards.find(b => b.isMain) || boards[0];
    const parentDepth = getBoardDepth(parentBoard.id, boards);
    const newDepth = parentDepth + 1;
    const isSubSub = newDepth >= 2;
    const basePrefix = isSubSub ? 'תת-לוח משנה' : 'לוח משנה';
    const usedNames = new Set(boards.map(b => String((b.meta && b.meta.panelName) || '').trim()));
    let nextNum = 1;
    while (usedNames.has(`${basePrefix} ${nextNum}`)) nextNum++;
    const is3P = (parentBoard.meta && parentBoard.meta.systemType) === '3P';
    const subName = `${basePrefix} ${nextNum}`;
    const subId = uid('board');
    const feederId = uid('c');
    parentLabel = (parentBoard.meta && parentBoard.meta.panelName) || 'לוח ראשי';

    const parentAmps = Number(parentBoard.meta && parentBoard.meta.mainBreaker && parentBoard.meta.mainBreaker.amps) || 40;
    const feederAmps = isSubSub ? Math.min(20, parentAmps) : Math.min(25, parentAmps);
    const feederSection = isSubSub ? 4 : 6;

    // Create linked feeder circuit on Parent Board
    const feederCirc = {
      id: feederId,
      name: `הזנה — ${subName}`,
      rcdGroupId: 'none',
      device: 'MCB',
      poles: is3P ? '3P' : '1P',
      amps: feederAmps,
      curve: 'C',
      phase: is3P ? '3~' : 'L1',
      cableType: 'NYY',
      cores: is3P ? 5 : 3,
      crossSection: feederSection,
      install: 'צינור סמוי',
      kw: 3.5,
      lengthM: 20,
      icon: 'subpanel',
      hasSeriesRcd: false,
      linkedSubPanelId: subId
    };
    if (state.activeBoardId === parentBoard.id) {
      state.circuits.push(feederCirc);
      parentBoard.circuits = JSON.parse(JSON.stringify(state.circuits));
    } else {
      parentBoard.circuits = [...(parentBoard.circuits || []), feederCirc];
    }

    // Create starter Sub-Panel / Sub-Sub-Panel board
    const subRcdId = uid('rcd');
    const today = (parentBoard.meta && parentBoard.meta.date) || new Date().toISOString().slice(0, 10);
    const subBoard = {
      id: subId,
      isMain: false,
      parentBoardId: parentBoard.id,
      linkedCircuitId: feederId,
      meta: {
        ...JSON.parse(JSON.stringify(parentBoard.meta)),
        panelName: subName,
        date: today,
        incomingCable: is3P ? `NYY 5x${feederSection}mm²` : `NYY 3x${feederSection}mm²`,
        mainBreaker: { type: 'MCB', poles: is3P ? '3P' : '1P', amps: feederAmps, curve: 'C', ka: 10 },
        hasMainRcd: false,
        hasTransferSwitch: false,
        hasSpd: false,
        hasPhaseRelay: false,
        hasMeter: false,
        distBlocks: [],
        combBusbar: 'auto',
        combBusbarType: 'pin'
      },
      rcdGroups: [{ id: subRcdId, name: isSubSub ? 'פחת תת-לוח' : 'פחת לוח משנה', poles: is3P ? '4P' : '2P', amps: 40, ma: 30, type: 'A' }],
      circuits: [
        { id: uid('c'), name: 'תאורה אזורית', rcdGroupId: subRcdId, device: 'MCB', poles: '1P', amps: 10, curve: 'C', phase: 'L1', cableType: 'H07V-U (בצינור)', cores: 3, crossSection: 1.5, install: 'צינור סמוי', kw: 1.0, lengthM: 12, icon: 'lighting', hasSeriesRcd: false },
        { id: uid('c'), name: 'שקעי שירות', rcdGroupId: subRcdId, device: 'MCB', poles: '1P', amps: 16, curve: 'C', phase: is3P ? 'L2' : 'L1', cableType: 'H07V-U (בצינור)', cores: 3, crossSection: 2.5, install: 'צינור סמוי', kw: 2.2, lengthM: 14, icon: 'socket', hasSeriesRcd: false }
      ],
      dinOrder: []
    };
    boards.push(subBoard);

    // Switch immediately into the newly created board
    state.activeBoardId = subId;
    state.meta = JSON.parse(JSON.stringify(subBoard.meta));
    state.rcdGroups = JSON.parse(JSON.stringify(subBoard.rcdGroups));
    state.circuits = JSON.parse(JSON.stringify(subBoard.circuits));
    state.dinOrder = [];
    state.inspection = undefined;
    ui.selection = { kind: 'panel', id: null };
    ui.selectedDinKey = '';
    ui.sldSheet = 0;
    syncSubPanelFeederLoads();
  });
  setTimeout(() => {
    if (ui.view === 'panel') fitPanelToViewport();
    else if (ui.view === 'canvas') refreshSldForViewport();
  }, 35);
  showToast(`נוסף ${state.meta.panelName} תחת ${parentLabel}`);
}

function deleteSubPanel(boardId) {
  const boards = ensureProjectBoards();
  const target = boards.find(b => b.id === boardId);
  if (!target || target.isMain) return;
  commitChange(() => {
    syncActiveBoardIntoList();
    // Collect target + all descendant boards recursively
    const toRemove = new Set([boardId]);
    let added = true;
    while (added) {
      added = false;
      boards.forEach(b => {
        if (!toRemove.has(b.id) && b.parentBoardId && toRemove.has(b.parentBoardId)) {
          toRemove.add(b.id);
          added = true;
        }
      });
    }
    const parentBoard = boards.find(b => b.id === target.parentBoardId) || boards.find(b => b.isMain) || boards[0];
    // Remove linked feeder circuit from parent board
    if (target.linkedCircuitId && parentBoard) {
      if (state.activeBoardId === parentBoard.id) {
        state.circuits = state.circuits.filter(c => c.id !== target.linkedCircuitId);
        parentBoard.circuits = JSON.parse(JSON.stringify(state.circuits));
      } else {
        parentBoard.circuits = (parentBoard.circuits || []).filter(c => c.id !== target.linkedCircuitId);
      }
    }
    state.boards = boards.filter(b => !toRemove.has(b.id));
    if (toRemove.has(state.activeBoardId)) {
      const fallback = state.boards.find(b => b.id === parentBoard.id) || state.boards[0];
      state.activeBoardId = fallback.id;
      state.meta = JSON.parse(JSON.stringify(fallback.meta));
      state.rcdGroups = JSON.parse(JSON.stringify(fallback.rcdGroups || []));
      state.circuits = JSON.parse(JSON.stringify(fallback.circuits || []));
      state.dinOrder = Array.isArray(fallback.dinOrder) ? [...fallback.dinOrder] : [];
      state.inspection = fallback.inspection ? JSON.parse(JSON.stringify(fallback.inspection)) : undefined;
      ui.selection = { kind: 'panel', id: null };
      ui.selectedDinKey = '';
      ui.sldSheet = 0;
    }
    syncSubPanelFeederLoads();
  });
  showToast('הלוח ומעגל ההזנה המקושר הוסרו');
}

function generateRiserDiagramSVG(forExport) {
  const boards = ensureProjectBoards();
  syncActiveBoardIntoList();
  syncSubPanelFeederLoads();

  // Build tree nodes with subtree widths for clean orthogonal CAD layout
  const byId = new Map(boards.map(b => [b.id, b]));
  const childrenOf = (pid) => boards.filter(b => (b.parentBoardId || null) === pid);
  const root = boards.find(b => b.isMain) || boards[0];

  const NODE_W = 210;
  const NODE_H = 82;
  const GAP_X = 36;
  const GAP_Y = 74;

  const measure = (id) => {
    const kids = childrenOf(id);
    if (!kids.length) return { id, w: NODE_W, kids: [] };
    const measuredKids = kids.map(k => measure(k.id));
    const totalW = measuredKids.reduce((s, k) => s + k.w, 0) + (measuredKids.length - 1) * GAP_X;
    return { id, w: Math.max(NODE_W, totalW), kids: measuredKids };
  };
  const tree = measure(root.id);

  const positions = [];
  const edges = [];
  let maxDepth = 0;
  const place = (node, leftX, depth) => {
    maxDepth = Math.max(maxDepth, depth);
    const cx = leftX + node.w / 2;
    const y = 62 + depth * (NODE_H + GAP_Y);
    positions.push({ id: node.id, x: cx - NODE_W / 2, y, cx, depth });
    let curX = leftX;
    const kidsSpan = node.kids.reduce((s, k) => s + k.w, 0) + Math.max(0, node.kids.length - 1) * GAP_X;
    if (kidsSpan < node.w) curX += (node.w - kidsSpan) / 2;
    node.kids.forEach(k => {
      const kCx = curX + k.w / 2;
      const kY = 62 + (depth + 1) * (NODE_H + GAP_Y);
      edges.push({ fromId: node.id, toId: k.id, x1: cx, y1: y + NODE_H, x2: kCx, y2: kY });
      place(k, curX, depth + 1);
      curX += k.w + GAP_X;
    });
  };
  place(tree, 40, 0);

  const W = Math.max(680, tree.w + 80);
  const H = Math.max(300, 62 + (maxDepth + 1) * NODE_H + maxDepth * GAP_Y + 52);

  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;direction:ltr;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;">`;
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`;
  s += `<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#1f2937" stroke-width="1.4"/>`;
  s += `<text x="${W - 22}" y="32" direction="rtl" unicode-bidi="embed" text-anchor="start" font-size="13" font-weight="800" fill="#111827">תרשים עץ הזנות לוחות (Riser Diagram) — ${esc(state.meta.projectName || 'פרויקט')}</text>`;
  s += `<text x="22" y="32" font-size="10.5" font-family="monospace" fill="#475569">IEC 61082 • ${boards.length} BOARDS</text>`;

  // Orthogonal feeder lines + cable/breaker spec
  edges.forEach(e => {
    const midY = (e.y1 + e.y2) / 2;
    const child = byId.get(e.toId);
    const parent = byId.get(e.fromId);
    const pCircs = parent ? (state.activeBoardId === parent.id ? state.circuits : (parent.circuits || [])) : [];
    const feeder = child && child.linkedCircuitId ? pCircs.find(c => c.id === child.linkedCircuitId) : null;
    const spec = feeder ? `${feeder.poles} ${feeder.amps}A • ${feeder.cableType} ${feeder.cores}×${feeder.crossSection}mm²` : (child && child.meta ? child.meta.incomingCable : '');
    s += `<polyline points="${e.x1},${e.y1} ${e.x1},${midY} ${e.x2},${midY} ${e.x2},${e.y2}" fill="none" stroke="#334155" stroke-width="2"/>`;
    s += `<polygon points="${e.x2 - 4},${e.y2 - 7} ${e.x2 + 4},${e.y2 - 7} ${e.x2},${e.y2}" fill="#334155"/>`;
    if (spec) {
      s += `<rect x="${e.x2 - 76}" y="${midY + 4}" width="152" height="16" rx="2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.8"/>`;
      s += `<text x="${e.x2}" y="${midY + 15}" text-anchor="middle" font-size="9.5" font-family="monospace" fill="#334155">${esc(spec)}</text>`;
    }
  });

  // Board cards
  positions.forEach(pos => {
    const b = byId.get(pos.id);
    if (!b) return;
    const isAct = b.id === state.activeBoardId;
    const bm = isAct ? state.meta : (b.meta || {});
    const bc = isAct ? state.circuits : (b.circuits || []);
    const mb = bm.mainBreaker || { poles: '3P', amps: 40 };
    const kw = bc.filter(c => c.device !== 'Reserve').reduce((sum, c) => sum + Math.max(0, Number(c.kw) || 0), 0);
    const tier = getBoardTierCode(pos.depth);
    const hdrBg = pos.depth === 0 ? '#1e293b' : (pos.depth === 1 ? '#1d4ed8' : '#0f766e');
    const borderCol = isAct ? '#2563eb' : '#475569';
    const bw = isAct ? 2.4 : 1.3;
    const clickAttr = !forExport ? `data-riser-board="${esc(b.id)}" style="cursor:pointer;"` : '';
    s += `<g ${clickAttr}>`;
    s += `<rect x="${pos.x}" y="${pos.y}" width="${NODE_W}" height="${NODE_H}" rx="3" fill="#ffffff" stroke="${borderCol}" stroke-width="${bw}"/>`;
    s += `<rect x="${pos.x}" y="${pos.y}" width="${NODE_W}" height="22" rx="2" fill="${hdrBg}"/>`;
    s += `<text x="${pos.x + 8}" y="${pos.y + 15}" font-size="10" font-family="monospace" font-weight="800" fill="#ffffff">${tier}</text>`;
    s += `<text x="${pos.x + NODE_W - 8}" y="${pos.y + 15}" direction="rtl" unicode-bidi="embed" text-anchor="start" font-size="11" font-weight="700" fill="#ffffff">${esc(bm.panelName || tier)}</text>`;
    s += `<text x="${pos.cx}" y="${pos.y + 42}" text-anchor="middle" font-size="11" font-family="monospace" font-weight="700" fill="#0f172a">-Q0 ${esc(mb.poles)} ${mb.amps}A • ${bc.length} מעגלים</text>`;
    s += `<text x="${pos.cx}" y="${pos.y + 60}" text-anchor="middle" font-size="10.5" font-family="monospace" fill="#475569">P=${kw.toFixed(1)}kW • ${esc(bm.earthing || 'TN-C-S')}</text>`;
    if (isAct && !forExport) {
      s += `<text x="${pos.cx}" y="${pos.y + 75}" text-anchor="middle" font-size="9" font-weight="700" fill="#2563eb">● פעיל כעת</text>`;
    }
    s += `</g>`;
  });

  s += `</svg>`;
  return s;
}

function openRiserTreeModal() {
  const modal = document.getElementById('riser-tree-modal');
  const body = document.getElementById('riser-tree-body');
  if (!modal || !body) return;
  modal.classList.remove('hidden');
  const boards = getBoardsInTreeOrder(ensureProjectBoards());
  syncActiveBoardIntoList();
  syncSubPanelFeederLoads();

  const treeRows = boards.map(b => {
    const depth = getBoardDepth(b.id, boards);
    const tier = getBoardTierCode(depth);
    const isAct = b.id === state.activeBoardId;
    const bm = isAct ? state.meta : (b.meta || {});
    const bc = isAct ? state.circuits : (b.circuits || []);
    const mb = bm.mainBreaker || { poles: '3P', amps: 40 };
    const padR = depth * 18;
    return `<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-[var(--border)] ${isAct ? 'bg-[var(--secondary)]' : ''}" style="padding-right:${10 + padR}px;">
      <button type="button" data-riser-board="${esc(b.id)}" class="flex items-center gap-2 text-right min-w-0 flex-1">
        <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--background)]">${depth > 0 ? '↳ ' : ''}${tier}</span>
        <strong class="text-xs truncate">${esc(bm.panelName || tier)}</strong>
        <span class="font-mono text-[10.5px] text-[var(--muted-foreground)] ltr-num">${esc(mb.poles)} ${mb.amps}A • ${bc.length} מעגלים</span>
      </button>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" data-riser-add-child="${esc(b.id)}" class="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] text-[10.5px] font-semibold">+ תת-לוח</button>
        ${!b.isMain ? `<button type="button" data-riser-del="${esc(b.id)}" class="px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--error)] text-[10.5px]">✕</button>` : ''}
      </div>
    </div>`;
  }).join('');

  body.innerHTML = `
    <div class="space-y-3">
      <div class="rounded border border-[var(--border)] bg-[var(--card)] overflow-hidden">
        <div class="px-2.5 py-1.5 bg-[var(--secondary)] border-b border-[var(--border)] text-[11px] font-bold">היררכיית לוחות הפרויקט (MDB ← SDB ← SSDB)</div>
        <div>${treeRows}</div>
      </div>
      <div class="overflow-auto rounded border border-[var(--border)] p-2" style="background:#ffffff;">
        ${generateRiserDiagramSVG(false)}
      </div>
    </div>
  `;

  body.querySelectorAll('[data-riser-board]').forEach(el => {
    el.addEventListener('click', () => {
      switchActiveBoard(el.getAttribute('data-riser-board'));
      modal.classList.add('hidden');
    });
  });
  body.querySelectorAll('[data-riser-add-child]').forEach(el => {
    el.addEventListener('click', () => {
      addSubPanel(el.getAttribute('data-riser-add-child'));
      openRiserTreeModal();
    });
  });
  body.querySelectorAll('[data-riser-del]').forEach(el => {
    el.addEventListener('click', () => {
      deleteSubPanel(el.getAttribute('data-riser-del'));
      openRiserTreeModal();
    });
  });
}

function renderProjectBoardsBar() {
  const bar = document.getElementById('project-boards-bar');
  const tabsEl = document.getElementById('project-boards-tabs');
  const noteEl = document.getElementById('project-boards-cascade-note');
  const boards = ensureProjectBoards();
  syncActiveBoardIntoList();
  document.querySelectorAll('[data-riser-badge="1"]').forEach(badge => {
    badge.textContent = String(boards.length);
    badge.classList.toggle('hidden', boards.length <= 1);
  });
  if (!bar || !tabsEl) return;
  bar.classList.add('hidden');
  return;
  const ordered = getBoardsInTreeOrder(boards);
  tabsEl.innerHTML = ordered.map(b => {
    const isCur = b.id === state.activeBoardId;
    const depth = getBoardDepth(b.id, boards);
    const tier = getBoardTierCode(depth);
    const prefix = depth === 0 ? 'MDB' : (depth === 1 ? '↳ SDB' : '↳↳ SSDB');
    const bm = isCur ? state.meta : (b.meta || {});
    const mb = bm.mainBreaker || { amps: 40 };
    const sys = bm.systemType === '3P' ? `3×${mb.amps}A` : `1×${mb.amps}A`;
    const cCnt = (isCur ? state.circuits : (b.circuits || [])).length;
    return `
      <div class="inline-flex flex-nowrap items-center shrink-0 border ${isCur ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]' : 'border-[var(--border)] bg-[var(--background)] text-[var(--foreground)]'} overflow-hidden" style="height:24px;border-radius:3px;">
        <button type="button" data-switch-board="${esc(b.id)}" class="px-2 h-full text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90">
          <span class="font-mono text-[9.5px] opacity-80">${prefix}</span>
          <span>${esc(bm.panelName || tier)}</span>
          <span class="font-mono text-[10px] opacity-85 ltr-num">${esc(sys)} · ${cCnt}</span>
        </button>
        ${!b.isMain ? `<button type="button" data-del-board="${esc(b.id)}" title="מחק לוח" class="px-1.5 h-full inline-flex items-center justify-center text-[10px] border-r border-black/15 hover:bg-black/15 shrink-0">✕</button>` : ''}
      </div>
    `;
  }).join('');

  if (noteEl) {
    noteEl.textContent = `${boards.length} לוחות בפרויקט (קסקדת עומס פעילה)`;
  }

  tabsEl.querySelectorAll('[data-switch-board]').forEach(btn => {
    btn.addEventListener('click', () => switchActiveBoard(btn.getAttribute('data-switch-board')));
  });
  tabsEl.querySelectorAll('[data-del-board]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteSubPanel(btn.getAttribute('data-del-board'));
    });
  });
}

// =========================================================================
// MISSION 3 & 4 SHARED CORE: SHORT-CIRCUIT (IEC 60909) & EQUIPMENT BRAND TIERS
// =========================================================================
const BRAND_TIERS = {
  chint: { id: 'chint', label: 'Chint / כלכלי', shortName: 'Chint', mult: 0.78, badge: '×0.78' },
  hager: { id: 'hager', label: 'Hager / תקני', shortName: 'Hager', mult: 1.00, badge: '×1.00' },
  abb:   { id: 'abb',   label: 'ABB / Schneider פרמיום', shortName: 'ABB/Schneider', mult: 1.28, badge: '×1.28' }
};

function parseCableCrossSectionMm2(cableStr, fallbackMm2) {
  const s = String(cableStr || '');
  const m = s.match(/[x×]\s*(\d+(?:\.\d+)?)/i) || s.match(/(\d+(?:\.\d+)?)\s*mm/i);
  const v = m ? Number(m[1]) : Number(fallbackMm2 || 10);
  return (isFinite(v) && v >= 1.5 && v <= 400) ? v : (Number(fallbackMm2) || 10);
}

function nextStandardBreakingCapacityKa(ikKa) {
  const stds = [6, 10, 15, 25, 36, 50];
  return stds.find(k => k >= ikKa - 0.02) || 50;
}

function calculateBoardShortCircuit(targetBoard) {
  const b = targetBoard || state;
  const m = (b && b.meta) ? b.meta : {};
  const mb = m.mainBreaker || { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
  const is3P = m.systemType === '3P';
  const u0 = 230;
  const cMax = 1.05;
  const cMin = 0.95;

  const supplyIkKa = Math.max(1.0, Math.min(50, Number(m.supplyIkKa) || 6.5));
  const feederLengthM = Math.max(1, Math.min(250, Number(m.feederLengthM) || 12));
  const feederIsAl = /\bAl\b|אלומיניום/i.test(String(m.incomingCable || ''));
  const feederSec = parseCableCrossSectionMm2(m.incomingCable, mb.amps >= 63 ? 16 : 10);

  const zSrc = (cMax * u0) / (supplyIkKa * 1000);
  const rSrc = zSrc * 0.287;
  const xSrc = zSrc * 0.958;

  const rhoFeeder = feederIsAl ? 0.036 : 0.0225;
  const rFeeder = (rhoFeeder * feederLengthM) / feederSec;
  const xFeeder = 0.00008 * feederLengthM;

  const rBus = rSrc + rFeeder;
  const xBus = xSrc + xFeeder;
  const zBus = Math.hypot(rBus, xBus);
  const ik3BusKa = Math.max(0.2, (cMax * u0) / (zBus * 1000));

  const rBus1 = rSrc + (is3P ? rFeeder * 1.65 : rFeeder * 2.0);
  const xBus1 = xSrc + (is3P ? xFeeder * 1.65 : xFeeder * 2.0);
  const zBus1 = Math.hypot(rBus1, xBus1);
  const ik1BusKa = Math.max(0.15, (cMax * u0) / (zBus1 * 1000));

  const busMaxIkKa = is3P ? ik3BusKa : ik1BusKa;
  const requiredMainKa = nextStandardBreakingCapacityKa(busMaxIkKa);
  const mainKa = Number(mb.ka) || 10;
  const mainIcuOk = mb.type === 'Isolator' ? true : (mainKa >= busMaxIkKa - 0.05);

  const circuitMap = new Map();
  let icuFailCount = mainIcuOk ? 0 : 1;
  let magWarnCount = 0;
  let selWarnCount = 0;

  (b.circuits || []).forEach(c => {
    if (c.device === 'Reserve') return;
    const cIs3P = isThreePhasePoles(c.poles);
    const ikBreakerKa = cIs3P ? ik3BusKa : ik1BusKa;
    const breakerKa = Number(c.ka) || 6;
    const recommendedKa = nextStandardBreakingCapacityKa(ikBreakerKa);
    const icuOk = breakerKa >= ikBreakerKa - 0.05;
    if (!icuOk) icuFailCount++;

    const lenM = Math.max(3, Number(c.lengthM) || 16);
    const sec = Math.max(1.5, Number(c.crossSection) || 2.5);
    const rhoC = c.conductor === 'Al' ? 0.036 : 0.0225;
    const rLoop = rBus1 + (2 * rhoC * lenM) / sec;
    const xLoop = xBus1 + (2 * 0.00008 * lenM);
    const zLoop = Math.hypot(rLoop, xLoop);
    const ikEndA = (cMin * u0) / Math.max(0.01, zLoop);
    const ikEndKa = ikEndA / 1000;

    const amps = Math.max(1, Number(c.amps) || 16);
    const curve = String(c.curve || 'C');
    const mult = curve === 'B' ? 5 : (curve === 'D' ? 20 : 10);
    const iaTripA = amps * mult;
    const magTripOk = ikEndA >= iaTripA;
    if (!magTripOk) magWarnCount++;

    const mainAmps = Math.max(1, Number(mb.amps) || 40);
    const ratio = mainAmps / amps;
    let selectivity;
    if (mb.type === 'Isolator') {
      selectivity = { status: 'full', shortLabel: 'מנתק (תקין)', detail: 'Q0 מנתק — סלקטיביות מול נתיך חח"י' };
    } else if (mb.type === 'MCCB') {
      if (ratio >= 1.6) {
        selectivity = { status: 'full', shortLabel: 'סלקטיבי מלא ✓', detail: `MCCB ${mainAmps}A מול ${amps}A (יחס ×${ratio.toFixed(1)})` };
      } else {
        selectivity = { status: 'none', shortLabel: 'חוסר סלקטיביות!', detail: `יחס זרמים נמוך (×${ratio.toFixed(2)}) בין ראשי ${mainAmps}A למא"ז ${amps}A` };
      }
    } else {
      if (ratio < 1.6) {
        selectivity = { status: 'none', shortLabel: 'סיכון קפיצת ראשי!', detail: `יחס ×${ratio.toFixed(2)} (<1.6) — קצר או עומס עלולים להקפיץ ראשי Q0 (${mainAmps}A)` };
      } else if (ratio >= 2.5 && (mb.curve === 'D' || (mb.curve === 'C' && curve === 'B'))) {
        selectivity = { status: 'full', shortLabel: 'סלקטיבי גבוה ✓', detail: `יחס ×${ratio.toFixed(1)} ואופיין מדרג (Q0 ${mb.curve || 'C'} מול ${curve})` };
      } else {
        selectivity = { status: 'partial', shortLabel: 'חלקית (תקני)', detail: `סלקטיביות עומס-יתר (×${ratio.toFixed(1)}), חלקית בקצר גבוה` };
      }
    }
    if (selectivity.status === 'none') selWarnCount++;

    circuitMap.set(c.id, {
      circuitId: c.id,
      ikBreakerKa,
      breakerKa,
      recommendedKa,
      icuOk,
      ikEndA,
      ikEndKa,
      iaTripA,
      magTripOk,
      selectivity
    });
  });

  return {
    supplyIkKa,
    feederLengthM,
    feederSec,
    feederIsAl,
    ik3BusKa,
    ik1BusKa,
    busMaxIkKa,
    requiredMainKa,
    mainKa,
    mainIcuOk,
    circuitMap,
    icuFailCount,
    magWarnCount,
    selWarnCount,
    allOk: icuFailCount === 0 && magWarnCount === 0 && selWarnCount === 0
  };
}

// Mission 4: Electrician Mobile Field Mode & Installation Progress Helpers
function computeFieldProgress() {
  const activeCircs = (state && Array.isArray(state.circuits))
    ? state.circuits.filter(c => c.device !== 'Reserve')
    : [];
  const circTotal = activeCircs.length;
  const circDone = activeCircs.filter(c => Boolean(c.fieldDone)).length;
  const zsDone = activeCircs.filter(c => {
    const v = (c.zsOhm !== undefined && c.zsOhm !== '') ? c.zsOhm : c.zs;
    return v !== undefined && String(v).trim() !== '' && !isNaN(Number(String(v).replace(',', '.')));
  }).length;
  const insulDone = activeCircs.filter(c => String(c.insulMohm || '').trim() !== '').length;

  let ptTotal = 0;
  let ptDone = 0;
  try {
    const floors = typeof ensureFloorPlans === 'function' ? ensureFloorPlans() : [];
    floors.forEach(fl => {
      (fl.points || []).forEach(pt => {
        ptTotal += 1;
        if (pt.fieldDone) ptDone += 1;
      });
    });
  } catch {
    // Floor plan optional
  }

  const totalItems = circTotal + ptTotal;
  const totalDone = circDone + ptDone;
  const pct = totalItems > 0 ? Math.round((totalDone / totalItems) * 100) : 0;
  return { circDone, circTotal, ptDone, ptTotal, zsDone, insulDone, totalDone, totalItems, pct };
}

function syncFieldModeUi() {
  document.documentElement.classList.toggle('field-mode', Boolean(ui.fieldMode));
  const btn = document.getElementById('btn-field-mode');
  const badge = document.getElementById('field-progress-badge');
  if (btn) btn.classList.toggle('is-active', Boolean(ui.fieldMode));
  if (badge) {
    const prog = computeFieldProgress();
    if (prog.totalItems > 0 && (ui.fieldMode || prog.totalDone > 0)) {
      badge.textContent = `${prog.pct}%`;
      badge.classList.remove('hidden');
      if (ui.fieldMode) {
        badge.style.background = 'rgba(255,255,255,0.22)';
        badge.style.color = '#ffffff';
      } else {
        badge.style.background = 'var(--secondary)';
        badge.style.color = prog.pct === 100 ? 'var(--success)' : 'var(--foreground)';
      }
    } else {
      badge.classList.add('hidden');
    }
  }
}

function toggleFieldMode(forceVal) {
  ui.fieldMode = typeof forceVal === 'boolean' ? forceVal : !ui.fieldMode;
  syncFieldModeUi();
  renderAll();
  showToast(ui.fieldMode
    ? '🛠️ מצב עבודה בשטח פעיל — לחץ על ✓ לסימון ביצוע או הזן Zs ובידוד במהירות'
    : 'מצב עבודה בשטח כובה');
}

function renderAll() {
  ensureFloorPlans();
  ensureProjectBoards();
  syncActiveBoardIntoList();
  syncSubPanelFeederLoads();
  renderProjectBoardsBar();
  syncFieldModeUi();
  const analysis = analyzePanel();
  const fpChecks = analyzeFloorPlanChecks();

  // Header subtitle
  const sysTxt = state.meta.systemType === '3P' ? `3×${state.meta.mainBreaker.amps}A` : `1×${state.meta.mainBreaker.amps}A`;
  const hdrSub = document.getElementById('header-subtitle');
  if (hdrSub) hdrSub.innerHTML = `${esc(state.meta.panelName)} • <span class="ltr-num">${esc(sysTxt)}</span> • <span class="ltr-num">${esc(state.meta.earthing)}</span>`;

  // Render SVG Canvas
  const svgHost = document.getElementById('svg-host');
  svgHost.className = (ui.paperMode ? 'cad-paper-mode' : 'cad-theme-mode') + ' shadow-md rounded-sm overflow-hidden';
  svgHost.innerHTML = generateSLDSVG(analysis, false);

  // Attach SVG click selection handlers
  svgHost.querySelectorAll('.svg-clickable').forEach(el => {
    el.addEventListener('click', (e) => {
      if (isDraggingMoved) return;
      e.stopPropagation();
      const kind = el.getAttribute('data-kind');
      const id = el.getAttribute('data-id') || null;
      const dinKey = el.getAttribute('data-din-key') || (kind === 'panel' ? 'main' : (kind === 'main-rcd' ? 'main-rcd' : (kind === 'rcd' ? `rcd:${id}` : (kind === 'control' ? `cm:${id}` : `c:${id}`))));
      if (typeof handleSimulationClick === 'function' && handleSimulationClick(kind, id, dinKey)) return;
      selectEntity(kind, id, true);
    });
  });
  svgHost.querySelectorAll('[data-goto-sheet]').forEach(el => {
    el.addEventListener('click', (e) => {
      if (isDraggingMoved) return;
      e.stopPropagation();
      if (typeof setSldSheet === 'function') setSldSheet(Number(el.getAttribute('data-goto-sheet')));
    });
  });

  if (ui.view === 'canvas' || ui.view === 'panel') {
    const inlineHost = document.getElementById(ui.view === 'panel' ? 'panel-inline-dock' : 'sld-smart-inline');
    const inlineOpen = Boolean(inlineHost && !inlineHost.classList.contains('hidden'));
    const inlineMode = inlineOpen ? (inlineHost.getAttribute('data-inline-mode') || '') : '';
    if (inlineMode === 'phase-balance' && typeof renderInlinePhaseBalance === 'function') {
      renderInlinePhaseBalance();
    } else if (inlineMode === 'board-tree' && typeof renderInlineBoardTree === 'function') {
      renderInlineBoardTree();
    } else if (inlineMode === 'smart') {
      if (typeof renderInlineSmartPreview === 'function') renderInlineSmartPreview();
    } else if (inlineMode === 'new-rcd') {
      // Keep inline New RCD form open until user closes or selects another component
    } else if (ui.selection && ui.selection.kind === 'rcd' && typeof renderInlineRcdEditor === 'function') {
      renderInlineRcdEditor(ui.selection.id);
    } else if (ui.selection && ui.selection.kind === 'circuit' && typeof renderInlineCircuitEditor === 'function') {
      renderInlineCircuitEditor(ui.selection.id);
    } else if (ui.selection && ui.selection.kind === 'control' && typeof renderInlineControlModuleEditor === 'function') {
      renderInlineControlModuleEditor(ui.selection.id);
    } else if (ui.selection && ui.selection.kind === 'main-rcd' && typeof renderInlineMainRcdEditor === 'function') {
      renderInlineMainRcdEditor();
    } else if (ui.selection && ui.selection.kind === 'panel' && inlineMode === 'panel' && typeof renderInlinePanelEditor === 'function') {
      renderInlinePanelEditor();
    }
  }

  // Update bottom status bar (100% real-time sync: circuits, kW, RDF demand Imax, L1/L2/L3)
  document.getElementById('stat-count').textContent = state.circuits.length;
  const statKwEl = document.getElementById('stat-kw');
  const kvaVal = typeof analysis.totalKva === 'number' ? analysis.totalKva : analysis.totalKw;
  const kvarVal = typeof analysis.totalKvar === 'number' ? analysis.totalKvar : 0;
  const cosVal = typeof analysis.weightedCosPhi === 'number' ? analysis.weightedCosPhi : 0.95;
  statKwEl.textContent = `${analysis.totalKw.toFixed(1)} kW (${kvaVal.toFixed(1)} kVA)`;
  statKwEl.title = `פעיל P=${analysis.totalKw.toFixed(1)} kW • מדומה S=${kvaVal.toFixed(1)} kVA • ריאקטיבי Q=${kvarVal.toFixed(1)} kVAr • cosφ=${cosVal.toFixed(2)}`;
  document.getElementById('stat-df').textContent = state.meta.diversityFactor;
  document.getElementById('stat-demand').textContent = `Imax ${analysis.maxPhaseDemand.toFixed(1)}A`;

  const phEl = document.getElementById('stat-phases');
  if (state.meta.systemType === '3P') {
    phEl.innerHTML = `
      <span class="px-1 py-0.5 rounded bg-[var(--secondary)]">L1 ${analysis.phaseAmpsDemand.L1.toFixed(1)}A</span>
      <span class="px-1 py-0.5 rounded bg-[var(--secondary)]">L2 ${analysis.phaseAmpsDemand.L2.toFixed(1)}A</span>
      <span class="px-1 py-0.5 rounded bg-[var(--secondary)]">L3 ${analysis.phaseAmpsDemand.L3.toFixed(1)}A</span>
    `;
  } else {
    phEl.innerHTML = `<span class="px-1 py-0.5 rounded bg-[var(--secondary)]">L1 ${analysis.phaseAmpsDemand.L1.toFixed(1)}A</span>`;
  }

  const issBtn = document.getElementById('stat-issues-btn');
  const navBadge = document.getElementById('nav-alert-badge');
  const totalIssues = analysis.issues.length + fpChecks.issues.length;
  const totalErrors = analysis.errorCount + fpChecks.errorCount;
  if (analysis.issues.length === 0) {
    issBtn.textContent = '✓ תקין';
    issBtn.className = 'px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] text-[var(--success)]';
  } else {
    issBtn.textContent = `⚠ ${analysis.issues.length} התראות`;
    issBtn.className = `px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] ${analysis.errorCount ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`;
  }
  if (totalIssues === 0) {
    if (navBadge) navBadge.classList.add('hidden');
  } else {
    if (navBadge) {
      navBadge.textContent = totalIssues;
      navBadge.className = `px-1.5 py-0.2 rounded-full text-xs font-bold ${totalErrors ? 'bg-[var(--error)] text-white' : 'bg-[var(--warning)] text-white'}`;
      navBadge.classList.remove('hidden');
    }
  }
  const railAlertChip = document.getElementById('rail-alert-chip');
  if (railAlertChip) {
    if (totalIssues === 0) {
      railAlertChip.textContent = '✓ תקין';
      railAlertChip.className = 'is-ok';
      railAlertChip.title = 'אין חריגות תקן — לחץ למעבר לבדיקות ותקן';
    } else {
      railAlertChip.textContent = `⚠ ${totalIssues}`;
      railAlertChip.className = totalErrors ? 'is-err' : 'is-warn';
      railAlertChip.title = `${totalIssues} התראות תקן — לחץ למעבר ללשונית בדיקות ותקן`;
    }
  }

  // Update other views & Inspector
  renderScheduleTable(analysis);
  renderChecksAndBOM(analysis);
  renderFloorPlan();
  renderPanelView(analysis);
  renderEvView();
  renderInspector(analysis);
  applyTransform();
  if (typeof syncSimulationUI === 'function') syncSimulationUI();
}
