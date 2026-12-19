// ===================================================================================
// v72 — IEC 60617 Control Schematics Tab (פיקוד) with Live Ladder Simulation
// Supports Israeli control circuits: DOL Start/Stop, Boiler+Timer, Garden Photocell,
// Water/Sewage Pump + Float + Overload, Staircase Timer, and custom rung editing.
// ===================================================================================

const CONTROL_PRESETS = {
  dol: {
    id: 'dol',
    name: 'הפעלת מגען ישירה (Start/Stop + אחיזה עצמית)',
    subtitle: 'מעגל פיקוד 230V AC • תקינת IEC 60617',
    rungs: [
      {
        id: 'r1',
        title: 'הפעלה ואחיזה עצמית',
        contacts: [
          { id: 'c_f1', tag: '-F1', label: 'מא״ז פיקוד 6A', kind: 'mcb_nc', termIn: '1', termOut: '2', state: true },
          { id: 'c_f2', tag: '-F2', label: 'הגנה תרמית', kind: 'overload_nc', termIn: '95', termOut: '96', state: true },
          { id: 'c_s0', tag: '-S0', label: 'עצירה (STOP)', kind: 'pb_nc', termIn: '11', termOut: '12', state: true },
          {
            id: 'c_s1', tag: '-S1', label: 'הפעלה (START)', kind: 'pb_no', termIn: '13', termOut: '14', state: false,
            parallel: { id: 'c_k1_h', tag: '-K1', label: 'אחיזה עצמית', kind: 'aux_no', coilRef: '-K1', termIn: '13', termOut: '14' }
          }
        ],
        output: { tag: '-K1', label: 'מגען ראשי', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' }
      },
      {
        id: 'r2',
        title: 'חיווי פעולה',
        contacts: [
          { id: 'c_k1_run', tag: '-K1', label: 'מגע עזר מגען', kind: 'aux_no', coilRef: '-K1', termIn: '23', termOut: '24' }
        ],
        output: { tag: '-H1', label: 'נורית פעולה (ירוק)', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#16a34a' }
      },
      {
        id: 'r3',
        title: 'חיווי תקלת עומס יתר',
        contacts: [
          { id: 'c_f2_flt', tag: '-F2', label: 'מגע תקלה תרמית', kind: 'overload_no', linkTag: '-F2', termIn: '97', termOut: '98' }
        ],
        output: { tag: '-H2', label: 'נורית תקלה (אדום)', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#dc2626' }
      }
    ]
  },
  boiler: {
    id: 'boiler',
    name: 'פיקוד דוד שמש + שעון שבת + עקיפה ידנית',
    subtitle: 'מעגל פיקוד 230V AC • דוד חשמלי עם מגען 2P',
    rungs: [
      {
        id: 'r1',
        title: 'פיקוד שעון / עקיפה',
        contacts: [
          { id: 'b_f1', tag: '-F1', label: 'מא״ז פיקוד 6A', kind: 'mcb_nc', termIn: '1', termOut: '2', state: true },
          {
            id: 'b_kt1', tag: '-KT1', label: 'שעון שבת / טיימר', kind: 'timer_no', termIn: '15', termOut: '18', state: true,
            parallel: { id: 'b_s1', tag: '-S1', label: 'מפסק עקיפה ידני', kind: 'sw_no', termIn: '13', termOut: '14', state: false }
          },
          { id: 'b_th', tag: '-BT1', label: 'תרמוסטט דוד (<60°C)', kind: 'sensor_nc', termIn: '11', termOut: '12', state: true }
        ],
        output: { tag: '-K1', label: 'מגען דוד 25A', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' }
      },
      {
        id: 'r2',
        title: 'נורית דוד פועל',
        contacts: [
          { id: 'b_k1_h', tag: '-K1', label: 'מגע עזר מגען', kind: 'aux_no', coilRef: '-K1', termIn: '13', termOut: '14' }
        ],
        output: { tag: '-H1', label: 'דוד מחמם (כתום)', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#ea580c' }
      }
    ]
  },
  garden: {
    id: 'garden',
    name: 'תאורת חוץ / גינה (פוטוצל + שעון + ידני)',
    subtitle: 'מעגל פיקוד 230V AC • בקרת תאורה חיצונית',
    rungs: [
      {
        id: 'r1',
        title: 'פוטוצל + שעון / ידני',
        contacts: [
          { id: 'g_f1', tag: '-F1', label: 'מא״ז פיקוד 6A', kind: 'mcb_nc', termIn: '1', termOut: '2', state: true },
          {
            id: 'g_b1', tag: '-B1', label: 'חיישן אור (פוטוצל)', kind: 'sensor_no', termIn: '13', termOut: '14', state: true,
            parallel: { id: 'g_s1', tag: '-S1', label: 'מפסק הפעלה ידנית', kind: 'sw_no', termIn: '13', termOut: '14', state: false }
          },
          { id: 'g_kt1', tag: '-KT1', label: 'שעון אסטרונומי', kind: 'timer_no', termIn: '15', termOut: '18', state: true }
        ],
        output: { tag: '-K1', label: 'מגען תאורת חוץ', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' }
      },
      {
        id: 'r2',
        title: 'חיווי תאורה בלוח',
        contacts: [
          { id: 'g_k1_a', tag: '-K1', label: 'מגע עזר מגען', kind: 'aux_no', coilRef: '-K1', termIn: '13', termOut: '14' }
        ],
        output: { tag: '-H1', label: 'תאורת חוץ פעילה', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#16a34a' }
      }
    ]
  },
  pump: {
    id: 'pump',
    name: 'משאבת מים / ביוב (מצוף + ידני + אזעקת תקלה)',
    subtitle: 'מעגל פיקוד 230V AC • בקרת מפלס והגנת מנוע',
    rungs: [
      {
        id: 'r1',
        title: 'פיקוד מצוף / בדיקה',
        contacts: [
          { id: 'p_f1', tag: '-F1', label: 'מא״ז פיקוד 6A', kind: 'mcb_nc', termIn: '1', termOut: '2', state: true },
          { id: 'p_f2', tag: '-F2', label: 'הגנה תרמית מנוע', kind: 'overload_nc', termIn: '95', termOut: '96', state: true },
          {
            id: 'p_b1', tag: '-B1', label: 'מצוף מפלס גבוה', kind: 'sensor_no', termIn: '13', termOut: '14', state: true,
            parallel: { id: 'p_s1', tag: '-S1', label: 'לחצן בדיקה ידני', kind: 'sw_no', termIn: '13', termOut: '14', state: false }
          }
        ],
        output: { tag: '-K1', label: 'מגען משאבה', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' }
      },
      {
        id: 'r2',
        title: 'נורית משאבה עובדת',
        contacts: [
          { id: 'p_k1_r', tag: '-K1', label: 'מגע עזר מגען', kind: 'aux_no', coilRef: '-K1', termIn: '13', termOut: '14' }
        ],
        output: { tag: '-H1', label: 'משאבה פועלת', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#16a34a' }
      },
      {
        id: 'r3',
        title: 'צופר ונורית תקלה',
        contacts: [
          { id: 'p_f2_o', tag: '-F2', label: 'תקלה תרמית', kind: 'overload_no', linkTag: '-F2', termIn: '97', termOut: '98' }
        ],
        output: { tag: '-H2', label: 'צופר תקלת משאבה', kind: 'horn', termIn: 'X1', termOut: 'X2', color: '#dc2626' }
      }
    ]
  },
  staircase: {
    id: 'staircase',
    name: 'תאורת חדר מדרגות (לחצנים + אוטומט מדרגות)',
    subtitle: 'מעגל פיקוד 230V AC • טיימר מדרגות 3 דקות',
    rungs: [
      {
        id: 'r1',
        title: 'לחצני קומות → טיימר',
        contacts: [
          { id: 'st_f1', tag: '-F1', label: 'מא״ז פיקוד 6A', kind: 'mcb_nc', termIn: '1', termOut: '2', state: true },
          {
            id: 'st_s1', tag: '-S1', label: 'לחצן קומה א׳', kind: 'sw_no', termIn: '13', termOut: '14', state: false,
            parallel: { id: 'st_s2', tag: '-S2', label: 'לחצן קומה ב׳', kind: 'sw_no', termIn: '13', termOut: '14', state: false }
          }
        ],
        output: { tag: '-KT1', label: 'אוטומט מדרגות', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#7c3aed' }
      },
      {
        id: 'r2',
        title: 'מגע יציאה לתאורה',
        contacts: [
          { id: 'st_kt_c', tag: '-KT1', label: 'מגע השהיה (3 דק׳)', kind: 'aux_no', coilRef: '-KT1', termIn: '15', termOut: '18' }
        ],
        output: { tag: '-E1', label: 'גופי תאורת מדרגות', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#eab308' }
      }
    ]
  }
};

// Runtime simulation state for momentary push buttons & energized coils
let ctrlSimCoils = {};

// v78: Control Schematic Editor state (target rung, series/parallel, sim/edit mode, selection)
const ctrlEditor = {
  mode: 'sim',           // 'sim' | 'edit'
  targetRungIdx: 0,
  placement: 'series',   // 'series' | 'parallel'
  seriesPos: -1,         // -1 = end, 0 = top, 1..n = after contact i-1
  parContactId: '',
  selectedCid: null
};

const CTRL_COMPONENTS = [
  { kind: 'pb_no',       icon: '⏺', name: 'לחצן הפעלה (NO)',       prefix: '-S',  termIn: '13', termOut: '14', defState: false },
  { kind: 'pb_nc',       icon: '⏹', name: 'לחצן עצירה (NC)',       prefix: '-S',  termIn: '11', termOut: '12', defState: true  },
  { kind: 'sw_no',       icon: '🔘', name: 'מפסק הפעלה (NO)',      prefix: '-S',  termIn: '13', termOut: '14', defState: false },
  { kind: 'mcb_nc',      icon: '⚡', name: 'מא״ז פיקוד (NC)',       prefix: '-F',  termIn: '1',  termOut: '2',  defState: true  },
  { kind: 'overload_nc', icon: '🔥', name: 'הגנה תרמית (NC)',       prefix: '-F',  termIn: '95', termOut: '96', defState: true  },
  { kind: 'timer_no',    icon: '⏱️', name: 'מגע טיימר / שעון (NO)', prefix: '-KT', termIn: '15', termOut: '18', defState: false },
  { kind: 'sensor_no',   icon: '💧', name: 'חיישן / מצוף / פוטוצל', prefix: '-B',  termIn: '13', termOut: '14', defState: false },
  { kind: 'sensor_nc',   icon: '🌡️', name: 'תרמוסטט (NC)',          prefix: '-BT', termIn: '11', termOut: '12', defState: true  },
  { kind: 'aux_no',      icon: '🔗', name: 'מגע עזר מגען (NO)',     prefix: '-K',  termIn: '13', termOut: '14', isAux: true       },
  { kind: 'aux_nc',      icon: '⛓️', name: 'מגע עזר מגען (NC)',     prefix: '-K',  termIn: '21', termOut: '22', isAux: true       }
];

function createEmptyControlScheme() {
  return {
    id: 'custom',
    name: 'סכמת פיקוד',
    subtitle: 'מעגל פיקוד 230V AC • תקינת IEC 60617',
    rungs: []
  };
}

function ensureControlScheme() {
  if (!state.controlScheme || !Array.isArray(state.controlScheme.rungs)) {
    state.controlScheme = createEmptyControlScheme();
  }
  return state.controlScheme;
}

function clearControlScheme() {
  ctrlSimCoils = {};
  ctrlEditor.targetRungIdx = 0;
  ctrlEditor.seriesPos = -1;
  ctrlEditor.parContactId = '';
  ctrlEditor.selectedCid = null;
  commitChange(() => {
    state.controlScheme = createEmptyControlScheme();
  });
  renderControlView();
  showToast('🗑️ דף הפיקוד נוקה');
}

function getContactParallels(c) {
  if (!c) return [];
  if (Array.isArray(c.parallels)) {
    if (c.parallel) {
      if (!c.parallels.some(p => p && p.id === c.parallel.id)) c.parallels.unshift(c.parallel);
      delete c.parallel;
    }
    return c.parallels;
  }
  if (c.parallel) {
    c.parallels = [c.parallel];
    delete c.parallel;
    return c.parallels;
  }
  return [];
}

// Find if a linked overload NC contact with tag (e.g. -F2) is tripped (state === false)
function isOverloadTripped(scheme, tag) {
  for (const r of scheme.rungs) {
    for (const c of (r.contacts || [])) {
      if (c.kind === 'overload_nc' && c.tag === tag) return !c.state;
      for (const p of getContactParallels(c)) {
        if (p.kind === 'overload_nc' && p.tag === tag) return !p.state;
      }
    }
  }
  return false;
}

function evalContactClosed(contact, scheme, coils) {
  if (!contact) return true;
  if (contact.kind === 'aux_no') return Boolean(coils[contact.coilRef || contact.tag]);
  if (contact.kind === 'aux_nc') return !coils[contact.coilRef || contact.tag];
  if (contact.kind === 'overload_no') return isOverloadTripped(scheme, contact.linkTag || contact.tag);
  return Boolean(contact.state);
}

// Evaluate ladder continuity with multi-pass fixpoint (handles self-holding latches & multi-parallel branches!)
function evaluateControlScheme(scheme) {
  let coils = Object.assign({}, ctrlSimCoils);
  let rungResults = [];

  for (let pass = 0; pass < 4; pass++) {
    const nextCoils = {};
    rungResults = scheme.rungs.map(rung => {
      let power = true;
      const segs = [];
      (rung.contacts || []).forEach(c => {
        const mainClosed = evalContactClosed(c, scheme, coils);
        const pars = getContactParallels(c);
        const parStates = pars.map(p => evalContactClosed(p, scheme, coils));
        const branchClosed = mainClosed || parStates.some(Boolean);
        const outPower = power && branchClosed;
        segs.push({ inPower: power, mainClosed, parStates, outPower });
        power = outPower;
      });
      if (rung.output && rung.output.kind === 'coil' && power) {
        nextCoils[rung.output.tag] = true;
      }
      return { rungId: rung.id, energized: power, segs };
    });
    coils = nextCoils;
  }
  ctrlSimCoils = coils;
  return { coils, rungResults };
}

function toggleControlContactById(cid) {
  const scheme = ensureControlScheme();
  let found = null;
  for (const r of scheme.rungs) {
    for (const c of (r.contacts || [])) {
      if (c.id === cid) { found = c; break; }
      const pMatch = getContactParallels(c).find(p => p.id === cid);
      if (pMatch) { found = pMatch; break; }
    }
    if (found) break;
  }
  if (!found) return;
  if (found.kind === 'aux_no' || found.kind === 'aux_nc' || found.kind === 'overload_no') {
    showToast(`מגע עזר ${found.tag} נשלט אוטומטית על ידי הסליל/הגנה שלו`);
    return;
  }

  // Momentary push-buttons (START / STOP): pulse, evaluate latch, then spring back!
  if (found.kind === 'pb_no') {
    found.state = true;
    evaluateControlScheme(scheme);
    renderControlView();
    setTimeout(() => {
      found.state = false;
      evaluateControlScheme(scheme);
      renderControlView();
    }, 320);
    showToast(`▶ נלחץ לחצן ${found.tag} (${found.label})`);
    return;
  }
  if (found.kind === 'pb_nc') {
    found.state = false;
    evaluateControlScheme(scheme);
    renderControlView();
    setTimeout(() => {
      found.state = true;
      evaluateControlScheme(scheme);
      renderControlView();
    }, 320);
    showToast(`⏹ נלחץ לחצן עצירה ${found.tag} (${found.label})`);
    return;
  }

  found.state = !found.state;
  evaluateControlScheme(scheme);
  renderControlView();
  showToast(`${found.tag} (${found.label}): ${found.state ? 'סגור (ON)' : 'פתוח (OFF)'}`);
}

function resetControlSimulation() {
  const scheme = ensureControlScheme();
  ctrlSimCoils = {};
  scheme.rungs.forEach(r => {
    (r.contacts || []).forEach(c => {
      if (c.kind === 'mcb_nc' || c.kind === 'overload_nc' || c.kind === 'pb_nc' || c.kind === 'sensor_nc') c.state = true;
      else if (c.kind === 'pb_no') c.state = false;
    });
  });
  evaluateControlScheme(scheme);
  renderControlView();
  showToast('↺ סימולציית הפיקוד אופסה');
}

function addCustomControlRung(kind) {
  const scheme = ensureControlScheme();
  const idx = scheme.rungs.length + 1;
  const idBase = uid('cr');
  let newRung;
  if (kind === 'lamp') {
    const hTag = nextControlTag(scheme, '-H');
    newRung = {
      id: idBase,
      title: `נורית חיווי ${hTag}`,
      contacts: [],
      output: { tag: hTag, label: `נורית חיווי`, kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#16a34a' }
    };
  } else if (kind === 'horn') {
    const pTag = nextControlTag(scheme, '-P');
    newRung = {
      id: idBase,
      title: `צופר ${pTag}`,
      contacts: [],
      output: { tag: pTag, label: 'צופר התראה', kind: 'horn', termIn: 'X1', termOut: 'X2', color: '#dc2626' }
    };
  } else {
    const kTag = nextControlTag(scheme, '-K');
    newRung = {
      id: idBase,
      title: `מגען ${kTag}`,
      contacts: [],
      output: { tag: kTag, label: `מגען ${kTag}`, kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' }
    };
  }
  commitChange(() => { scheme.rungs.push(newRung); });
  ctrlEditor.targetRungIdx = scheme.rungs.length - 1;
  ctrlEditor.seriesPos = -1;
  ctrlEditor.parContactId = '';
  renderControlView();
  showToast(`+ נוסף ענף .${scheme.rungs.length}: ${newRung.title}`);
}

function deleteControlRung(rungId) {
  const scheme = ensureControlScheme();
  commitChange(() => {
    scheme.rungs = scheme.rungs.filter(r => r.id !== rungId);
  });
  if (ctrlEditor.targetRungIdx >= scheme.rungs.length) {
    ctrlEditor.targetRungIdx = Math.max(0, scheme.rungs.length - 1);
  }
  ctrlEditor.selectedCid = null;
  renderControlView();
  showToast('ענף פיקוד הוסר');
}

// Helper for Hebrew+mixed SVG text (keeps RTL bidi order while anchoring predictably)
// align: 'right-of' (extends right from x), 'left-of' (extends left from x), 'center'
function ctrlHeText(x, y, align, attrs, text) {
  const anchor = align === 'right-of' ? 'end' : (align === 'left-of' ? 'start' : 'middle');
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" direction="rtl" unicode-bidi="embed" ${attrs}>${esc(text)}</text>`;
}

// Draw an IEC 60617 contact symbol centered at (x, y) spanning y-20 to y+20
function svgControlContact(c, x, y, isClosed, inLive, outLive, forExport, rungIdx) {
  const ink = '#111827';
  const muted = '#475569';
  const topCol = inLive ? '#dc2626' : ink;
  const botCol = outLive ? '#dc2626' : ink;
  const symCol = (inLive && isClosed) ? '#dc2626' : ink;
  const isEdit = !forExport && ctrlEditor.mode === 'edit';
  const simClickable = !forExport && !['aux_no', 'aux_nc', 'overload_no'].includes(c.kind);
  const clickable = isEdit || simClickable;
  const isSelected = isEdit && ctrlEditor.selectedCid === c.id;

  let s = `<g ${clickable ? `class="ctrl-clickable" data-ctrl-cid="${esc(c.id)}" data-rung-idx="${rungIdx}" style="cursor:pointer;"` : ''}>`;
  s += `<title>${esc(c.tag)} — ${esc(c.label)}${isEdit ? ' (לחץ לעריכה/מחיקה)' : (simClickable ? ' (לחץ להפעלה/כיבוי)' : '')}</title>`;
  if (isSelected) {
    s += `<rect x="${x - 32}" y="${y - 23}" width="110" height="46" rx="7" class="ctrl-selected-ring"/>`;
  }
  // Hitbox
  if (clickable) s += `<rect x="${x - 30}" y="${y - 22}" width="92" height="44" rx="6" fill="transparent"/>`;
  // Top & bottom stubs
  s += `<line x1="${x}" y1="${y - 20}" x2="${x}" y2="${y - 9}" stroke="${topCol}" stroke-width="${inLive ? 2.4 : 1.7}"/>`;
  s += `<line x1="${x}" y1="${y + 9}" x2="${x}" y2="${y + 20}" stroke="${botCol}" stroke-width="${outLive ? 2.4 : 1.7}"/>`;

  const isNc = ['pb_nc', 'mcb_nc', 'overload_nc', 'aux_nc', 'sensor_nc'].includes(c.kind);

  if (isClosed) {
    // Closed blade vertical
    s += `<line x1="${x}" y1="${y - 9}" x2="${x}" y2="${y + 9}" stroke="${symCol}" stroke-width="2.4"/>`;
    if (isNc) s += `<line x1="${x - 5}" y1="${y - 9}" x2="${x + 1}" y2="${y - 9}" stroke="${symCol}" stroke-width="1.8"/>`;
  } else {
    // Open blade angled left
    s += `<line x1="${x}" y1="${y + 9}" x2="${x - 10}" y2="${y - 8}" stroke="${symCol}" stroke-width="2"/>`;
    if (isNc) s += `<line x1="${x - 6}" y1="${y - 9}" x2="${x}" y2="${y - 9}" stroke="${symCol}" stroke-width="1.6"/>`;
  }

  // Actuator decoration on left of blade
  const ax = isClosed ? x - 12 : x - 16;
  if (c.kind === 'pb_no' || c.kind === 'pb_nc') {
    s += `<line x1="${ax}" y1="${y}" x2="${isClosed ? x : x - 5}" y2="${y}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="2,2"/>`;
    s += `<path d="M${ax - 4},${y - 7} L${ax},${y - 7} L${ax},${y + 7} L${ax - 4},${y + 7}" fill="none" stroke="${ink}" stroke-width="1.6"/>`;
  } else if (c.kind === 'mcb_nc') {
    s += `<line x1="${x - 4}" y1="${y - 13}" x2="${x + 4}" y2="${y - 5}" stroke="${symCol}" stroke-width="1.6"/>`;
    s += `<line x1="${x + 4}" y1="${y - 13}" x2="${x - 4}" y2="${y - 5}" stroke="${symCol}" stroke-width="1.6"/>`;
  } else if (c.kind === 'overload_nc' || c.kind === 'overload_no') {
    s += `<path d="M${ax - 5},${y - 6} L${ax - 5},${y - 2} L${ax - 1},${y - 2} L${ax - 1},${y + 2} L${ax - 5},${y + 2} L${ax - 5},${y + 6}" fill="none" stroke="#d97706" stroke-width="1.5"/>`;
  } else if (c.kind === 'timer_no') {
    s += `<path d="M${ax - 4},${y - 5} A5,5 0 0,0 ${ax - 4},${y + 5}" fill="none" stroke="#7c3aed" stroke-width="1.6"/>`;
  } else if (c.kind === 'sensor_no' || c.kind === 'sensor_nc') {
    s += `<circle cx="${ax - 4}" cy="${y}" r="4.5" fill="none" stroke="#0284c7" stroke-width="1.5"/>`;
  } else if (c.kind === 'sw_no') {
    s += `<line x1="${ax - 4}" y1="${y - 5}" x2="${ax}" y2="${y}" stroke="${ink}" stroke-width="1.6"/>`;
    s += `<line x1="${ax}" y1="${y}" x2="${isClosed ? x : x - 5}" y2="${y}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="2,2"/>`;
  }

  // Terminal numbers (LTR)
  s += `<text x="${x + 7}" y="${y - 10}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(c.termIn || '')}</text>`;
  s += `<text x="${x + 7}" y="${y + 17}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(c.termOut || '')}</text>`;
  // Tag (LTR) & Hebrew label (RTL, extending right from x+24)
  s += `<text x="${x + 24}" y="${y - 1}" text-anchor="start" font-size="11" font-weight="800" font-family="monospace" fill="${symCol}">${esc(c.tag)}</text>`;
  s += ctrlHeText(x + 24, y + 12, 'right-of', `font-size="9.5" fill="${muted}"`, c.label);

  // Interactive ON/OFF dot
  if (simClickable) {
    s += `<circle cx="${x - 24}" cy="${y - 13}" r="3.8" fill="${isClosed ? '#16a34a' : '#94a3b8'}"/>`;
  }
  s += `</g>`;
  return s;
}

function generateControlSchematicSVG(forExport) {
  const scheme = ensureControlScheme();
  const sim = evaluateControlScheme(scheme);
  const bg = '#ffffff';
  const ink = '#111827';
  const muted = '#475569';
  const border = '#334155';

  const rungs = scheme.rungs || [];
  const STEP_Y = 64; // Fixed vertical spacing per contact — never squashes when rung grows long!
  const PAR_W = 122; // Fixed horizontal spacing per parallel branch
  const rungWidths = rungs.map(r => {
    const maxPar = Math.max(0, ...(r.contacts || []).map(c => getContactParallels(c).length));
    return Math.max(290, 220 + maxPar * PAR_W + (maxPar > 0 ? 40 : 0));
  });
  const rungXs = [];
  let curX = 110;
  rungWidths.forEach(w => {
    rungXs.push(curX);
    curX += w;
  });

  const maxContacts = Math.max(4, ...rungs.map(r => (r.contacts || []).length));
  const W = Math.max(1180, curX + 40);
  const yL1 = 66;
  const yOut = yL1 + 36 + maxContacts * STEP_Y + 24;
  const yN = yOut + 58;
  const H = yN + 98;
  const needsScroll = !forExport && (maxContacts > 4 || W > 1220);

  // Build cross-reference map for coils: coilTag -> list of "termIn/termOut -> .col"
  const xref = {};
  rungs.forEach((r, rIdx) => {
    (r.contacts || []).forEach(c => {
      if (c.kind === 'aux_no' || c.kind === 'aux_nc') {
        const k = c.coilRef || c.tag;
        (xref[k] = xref[k] || []).push(`${c.termIn}/${c.termOut} -> .${rIdx + 1}`);
      }
      getContactParallels(c).forEach(p => {
        if (p.kind === 'aux_no' || p.kind === 'aux_nc') {
          const k = p.coilRef || p.tag;
          (xref[k] = xref[k] || []).push(`${p.termIn}/${p.termOut} -> .${rIdx + 1}`);
        }
      });
    });
  });

  const svgClass = forExport ? '' : (needsScroll ? 'ctrl-svg-scroll' : 'ctrl-svg-fit');
  const svgStyle = forExport
    ? `width:100%;height:auto;display:block;direction:ltr;font-family:'Heebo',system-ui,sans-serif;`
    : (needsScroll
        ? `width:${W}px;height:${H}px;min-width:${W}px;min-height:${H}px;display:block;direction:ltr;font-family:'Heebo',system-ui,sans-serif;`
        : `width:100%;height:100%;display:block;direction:ltr;font-family:'Heebo',system-ui,sans-serif;`);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" class="${svgClass}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" style="${svgStyle}">`;
  svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="${bg}"/>`;
  svg += `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="4" fill="none" stroke="${border}" stroke-width="1.6"/>`;

  // Header (proper RTL Hebrew text)
  svg += ctrlHeText(W - 30, 38, 'left-of', `font-size="14" font-weight="800" fill="${ink}"`, scheme.name);
  svg += ctrlHeText(30, 38, 'right-of', `font-size="10.5" font-weight="700" fill="#2563eb"`, scheme.subtitle || 'IEC 60617 • 230V AC 50Hz');

  // Interactive Rung Dropzones (for Drag & Drop and Rung Target Selection)
  if (!forExport) {
    rungs.forEach((rung, idx) => {
      const x = rungXs[idx];
      const rw = rungWidths[idx];
      const isTarget = ctrlEditor.targetRungIdx === idx;
      svg += `<rect class="ctrl-rung-drop${isTarget ? ' is-target' : ''}" data-rung-drop="${idx}" x="${x - 52}" y="${yL1 - 22}" width="${rw - 20}" height="${yN - yL1 + 52}" rx="8"/>`;
    });
  }

  // L1 (230V) top rail & N (0V) bottom rail
  svg += `<line x1="48" y1="${yL1}" x2="${W - 44}" y2="${yL1}" stroke="#dc2626" stroke-width="2.6"/>`;
  svg += `<text x="42" y="${yL1 + 4}" text-anchor="end" font-size="11" font-weight="800" font-family="monospace" fill="#dc2626">L1</text>`;
  svg += `<text x="${W - 38}" y="${yL1 + 4}" text-anchor="start" font-size="9" font-family="monospace" fill="#dc2626">230V</text>`;

  svg += `<line x1="48" y1="${yN}" x2="${W - 44}" y2="${yN}" stroke="#2563eb" stroke-width="2.6"/>`;
  svg += `<text x="42" y="${yN + 4}" text-anchor="end" font-size="11" font-weight="800" font-family="monospace" fill="#2563eb">N</text>`;
  svg += `<text x="${W - 38}" y="${yN + 4}" text-anchor="start" font-size="9" font-family="monospace" fill="#2563eb">0V</text>`;

  const dropSlots = [];

  // Render each vertical rung
  rungs.forEach((rung, idx) => {
    const x = rungXs[idx];
    const rr = sim.rungResults[idx] || { energized: false, segs: [] };
    const contacts = rung.contacts || [];
    const isTarget = !forExport && ctrlEditor.targetRungIdx === idx;

    // Column index badge at top (click to select target rung)
    svg += `<text class="ctrl-rung-hdr" data-select-rung="${idx}" x="${x}" y="56" text-anchor="middle" font-size="11" font-weight="800" font-family="monospace" fill="${isTarget ? '#2563eb' : muted}" style="${forExport ? '' : 'cursor:pointer;'}">.${idx + 1}${isTarget ? ' ★' : ''}</text>`;
    // Junction dot on L1
    svg += `<circle cx="${x}" cy="${yL1}" r="3.2" fill="#dc2626"/>`;

    let prevY = yL1;

    if (!forExport) {
      // Top series insertion slot (index 0)
      dropSlots.push({ mode: 'series', rungIdx: idx, insertIdx: 0, x: x - 34, y: yL1 + 3, w: 68, h: 16, label: '+ בטור כאן' });
    }

    contacts.forEach((c, ci) => {
      const cy = yL1 + 36 + ci * STEP_Y;
      const seg = rr.segs[ci] || { inPower: false, mainClosed: false, parStates: [], outPower: false };
      const pars = getContactParallels(c);

      // Vertical wire from prevY to cy-20
      svg += `<line x1="${x}" y1="${prevY}" x2="${x}" y2="${cy - 20}" stroke="${seg.inPower ? '#dc2626' : ink}" stroke-width="${seg.inPower ? 2.4 : 1.7}"/>`;
      svg += svgControlContact(c, x, cy, seg.mainClosed, seg.inPower, seg.inPower && seg.mainClosed, forExport, idx);

      // Multiple parallel branches (1, 2, 3+ contacts in parallel!)
      if (pars.length) {
        const lastPx = x + pars.length * PAR_W;
        const pColTop = seg.inPower ? '#dc2626' : ink;
        svg += `<line x1="${x}" y1="${cy - 20}" x2="${lastPx}" y2="${cy - 20}" stroke="${pColTop}" stroke-width="${seg.inPower ? 2.2 : 1.5}"/>`;
        svg += `<circle cx="${x}" cy="${cy - 20}" r="2.6" fill="${pColTop}"/>`;

        // Bottom return bus segments (each segment colored live if any branch to its right is closed!)
        const anyParLive = seg.inPower && (seg.parStates || []).some(Boolean);
        svg += `<line x1="${x}" y1="${cy + 20}" x2="${lastPx}" y2="${cy + 20}" stroke="${anyParLive ? '#dc2626' : ink}" stroke-width="${anyParLive ? 2.2 : 1.5}"/>`;
        svg += `<circle cx="${x}" cy="${cy + 20}" r="2.6" fill="${seg.outPower ? '#dc2626' : ink}"/>`;

        pars.forEach((p, pi) => {
          const px = x + (pi + 1) * PAR_W;
          const pClosed = Boolean((seg.parStates || [])[pi]);
          if (pi < pars.length - 1) {
            svg += `<circle cx="${px}" cy="${cy - 20}" r="2.3" fill="${pColTop}"/>`;
            svg += `<circle cx="${px}" cy="${cy + 20}" r="2.3" fill="${anyParLive ? '#dc2626' : ink}"/>`;
          }
          svg += svgControlContact(p, px, cy, pClosed, seg.inPower, seg.inPower && pClosed, forExport, idx);
        });
      }

      if (!forExport) {
        // Exact parallel drop slot right next to the rightmost branch of THIS contact
        const slotParX = x + pars.length * PAR_W + 92;
        dropSlots.push({ mode: 'parallel', rungIdx: idx, parCid: c.id, x: slotParX, y: cy - 12, w: 76, h: 24, label: `⇄ במקביל` });
        // Exact series drop slot right below THIS contact (index ci + 1)
        const midY = cy + 20 + (STEP_Y - 40) / 2 - 8;
        dropSlots.push({ mode: 'series', rungIdx: idx, insertIdx: ci + 1, x: x - 34, y: midY, w: 68, h: 16, label: '+ בטור כאן' });
      }

      prevY = cy + 20;
    });

    // Wire down to output
    const outCol = rr.energized ? '#dc2626' : ink;
    svg += `<line x1="${x}" y1="${prevY}" x2="${x}" y2="${yOut - 18}" stroke="${outCol}" stroke-width="${rr.energized ? 2.5 : 1.7}"/>`;
    svg += `<line x1="${x}" y1="${yOut + 18}" x2="${x}" y2="${yN}" stroke="#2563eb" stroke-width="${rr.energized ? 2.4 : 1.6}"/>`;
    svg += `<circle cx="${x}" cy="${yN}" r="3.2" fill="#2563eb"/>`;

    // Output symbol (Coil / Lamp / Horn)
    const out = rung.output || { tag: '-K', label: '', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' };
    const activeFill = rr.energized ? (out.color || '#2563eb') : '#ffffff';
    const activeStroke = rr.energized ? (out.color || '#2563eb') : ink;

    if (out.kind === 'lamp') {
      if (rr.energized) {
        svg += `<circle cx="${x}" cy="${yOut}" r="24" fill="${out.color || '#16a34a'}" opacity="0.22"/>`;
      }
      svg += `<circle cx="${x}" cy="${yOut}" r="16" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2.2"/>`;
      svg += `<line x1="${x - 11}" y1="${yOut - 11}" x2="${x + 11}" y2="${yOut + 11}" stroke="${rr.energized ? '#ffffff' : ink}" stroke-width="1.8"/>`;
      svg += `<line x1="${x + 11}" y1="${yOut - 11}" x2="${x - 11}" y2="${yOut + 11}" stroke="${rr.energized ? '#ffffff' : ink}" stroke-width="1.8"/>`;
    } else if (out.kind === 'horn') {
      if (rr.energized) {
        svg += `<circle cx="${x}" cy="${yOut}" r="24" fill="#dc2626" opacity="0.22"/>`;
      }
      svg += `<polygon points="${x - 14},${yOut - 10} ${x + 2},${yOut - 10} ${x + 14},${yOut - 17} ${x + 14},${yOut + 17} ${x + 2},${yOut + 10} ${x - 14},${yOut + 10}" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2"/>`;
    } else {
      // IEC Contactor / Relay Coil rectangle
      if (rr.energized) {
        svg += `<rect x="${x - 24}" y="${yOut - 20}" width="48" height="40" rx="5" fill="${out.color || '#2563eb'}" opacity="0.18"/>`;
      }
      svg += `<rect x="${x - 19}" y="${yOut - 15}" width="38" height="30" rx="2" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2.2"/>`;
      if (rr.energized) {
        svg += `<text x="${x}" y="${yOut + 4}" text-anchor="middle" font-size="9.5" font-weight="800" font-family="monospace" fill="#ffffff">ON</text>`;
      }
    }

    // Output terminals & labels
    svg += `<text x="${x + 7}" y="${yOut - 19}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(out.termIn || 'A1')}</text>`;
    svg += `<text x="${x + 7}" y="${yOut + 28}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(out.termOut || 'A2')}</text>`;
    svg += `<text x="${x + 26}" y="${yOut - 2}" text-anchor="start" font-size="11.5" font-weight="800" font-family="monospace" fill="${rr.energized ? (out.color || '#2563eb') : ink}">${esc(out.tag)}</text>`;
    svg += ctrlHeText(x + 26, yOut + 11, 'right-of', `font-size="9.5" fill="${muted}"`, out.label || '');

    // Footer rung title & coil cross-reference
    svg += ctrlHeText(x, yN + 20, 'center', `font-size="10.5" font-weight="700" fill="${ink}"`, rung.title || '');
    const refs = xref[out.tag];
    if (refs && refs.length) {
      svg += `<text x="${x}" y="${yN + 35}" text-anchor="middle" font-size="9" font-family="monospace" fill="#2563eb">${esc(refs.join(' | '))}</text>`;
    }
  });

  // Blank page hint when no rungs exist yet
  if (!rungs.length) {
    svg += `<rect class="ctrl-rung-drop" data-rung-drop="0" x="80" y="${yL1 + 16}" width="${W - 160}" height="${yN - yL1 - 32}" rx="12"/>`;
    svg += ctrlHeText(W / 2, (yL1 + yN) / 2 - 12, 'center', `font-size="16" font-weight="800" fill="#64748b"`, 'דף פיקוד ריק');
    svg += ctrlHeText(W / 2, (yL1 + yN) / 2 + 14, 'center', `font-size="12" fill="#94a3b8"`, 'לחץ על "+ מגען", "+ נורית" או "+ צופר" למעלה, או לחץ/גרור רכיב מהפאנל הימני כדי להתחיל');
  }

  // Exact Series & Parallel Drop Slots Layer (revealed automatically while dragging a component!)
  if (!forExport && dropSlots.length) {
    svg += `<g class="ctrl-slots-layer">`;
    dropSlots.forEach(sl => {
      const attrs = sl.mode === 'parallel'
        ? `data-drop-mode="parallel" data-rung-idx="${sl.rungIdx}" data-par-cid="${esc(sl.parCid)}"`
        : `data-drop-mode="series" data-rung-idx="${sl.rungIdx}" data-insert-idx="${sl.insertIdx}"`;
      const txtCol = sl.mode === 'parallel' ? '#15803d' : '#1d4ed8';
      svg += `<g class="ctrl-slot" ${attrs}>`;
      svg += `<rect x="${sl.x}" y="${sl.y}" width="${sl.w}" height="${sl.h}" rx="4"/>`;
      svg += ctrlHeText(sl.x + sl.w / 2, sl.y + sl.h / 2 + 3, 'center', `font-size="8.5" font-weight="800" fill="${txtCol}" pointer-events="none"`, sl.label);
      svg += `</g>`;
    });
    svg += `</g>`;
  }

  // Bottom title strip
  svg += `<rect x="24" y="${H - 50}" width="${W - 48}" height="28" rx="4" fill="#f8fafc" stroke="${border}" stroke-width="1"/>`;
  svg += ctrlHeText(W - 36, H - 32, 'left-of', `font-size="10.5" font-weight="700" fill="${ink}"`, `פרויקט: ${state.meta.projectName || 'פרויקט'} • ${state.meta.panelName || 'לוח ראשי'} • פיקוד IEC 60617`);
  svg += `<text x="36" y="${H - 32}" text-anchor="start" font-size="9.5" font-family="monospace" fill="${muted}">${esc(state.meta.date || '')} • Azikr CAD</text>`;
  svg += `</svg>`;
  return svg;
}

function nextControlTag(scheme, prefix) {
  const used = new Set();
  (scheme.rungs || []).forEach(r => {
    if (r.output && r.output.tag) used.add(r.output.tag);
    (r.contacts || []).forEach(c => {
      used.add(c.tag);
      getContactParallels(c).forEach(p => used.add(p.tag));
    });
  });
  for (let n = 1; n < 99; n++) {
    const candidate = `${prefix}${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix}${Date.now() % 100}`;
}

function getAvailableCoilTags(scheme) {
  const tags = [];
  (scheme.rungs || []).forEach(r => {
    if (r.output && r.output.kind === 'coil' && r.output.tag && !tags.includes(r.output.tag)) {
      tags.push(r.output.tag);
    }
  });
  return tags.length ? tags : ['-K1'];
}

function findContactRefById(scheme, cid) {
  for (let ri = 0; ri < (scheme.rungs || []).length; ri++) {
    const list = scheme.rungs[ri].contacts || [];
    for (let ci = 0; ci < list.length; ci++) {
      if (list[ci].id === cid) return { rungIdx: ri, contactIdx: ci, isParallel: false, parIdx: -1, contact: list[ci], parent: null };
      const pars = getContactParallels(list[ci]);
      const pi = pars.findIndex(p => p.id === cid);
      if (pi >= 0) return { rungIdx: ri, contactIdx: ci, isParallel: true, parIdx: pi, contact: pars[pi], parent: list[ci] };
    }
  }
  return null;
}

function addControlComponent(compKind, rungIdxOverride, placementOverride, parContactIdOverride, seriesPosOverride) {
  const scheme = ensureControlScheme();
  const def = CTRL_COMPONENTS.find(c => c.kind === compKind) || CTRL_COMPONENTS[0];
  const placement = placementOverride || ctrlEditor.placement || 'series';
  const coils = getAvailableCoilTags(scheme);
  const newContact = {
    id: uid('cc'),
    tag: def.isAux ? coils[0] : nextControlTag(scheme, def.prefix),
    label: def.name.replace(/\s*\([^)]*\)\s*/g, '').trim(),
    kind: def.kind,
    termIn: def.termIn,
    termOut: def.termOut
  };
  if (def.isAux) {
    newContact.coilRef = coils[0];
  } else {
    newContact.state = Boolean(def.defState);
  }

  let rIdx = 0;
  let modeLabel = 'בטור';
  commitChange(() => {
    if (!scheme.rungs.length) {
      const kTag = nextControlTag(scheme, '-K');
      scheme.rungs.push({
        id: uid('cr'),
        title: `מגען ${kTag}`,
        contacts: [],
        output: { tag: kTag, label: `מגען ${kTag}`, kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' }
      });
    }
    rIdx = Math.max(0, Math.min(scheme.rungs.length - 1, typeof rungIdxOverride === 'number' ? rungIdxOverride : ctrlEditor.targetRungIdx));
    const rung = scheme.rungs[rIdx];
    rung.contacts = rung.contacts || [];
    if (placement === 'parallel' && rung.contacts.length > 0) {
      const targetId = parContactIdOverride || ctrlEditor.parContactId;
      const anchor = rung.contacts.find(c => c.id === targetId) || rung.contacts[rung.contacts.length - 1];
      const pars = getContactParallels(anchor);
      anchor.parallels = pars;
      anchor.parallels.push(newContact);
      modeLabel = `במקביל ל-${anchor.tag} (${anchor.parallels.length} במקביל)`;
    } else {
      const rawPos = typeof seriesPosOverride === 'number' ? seriesPosOverride : ctrlEditor.seriesPos;
      const insertAt = (rawPos < 0 || rawPos > rung.contacts.length) ? rung.contacts.length : rawPos;
      rung.contacts.splice(insertAt, 0, newContact);
      ctrlEditor.parContactId = newContact.id;
      modeLabel = insertAt === 0 ? 'בטור בתחילת הענף' : (insertAt === rung.contacts.length - 1 ? 'בטור בסוף הענף' : `בטור אחרי ${rung.contacts[insertAt - 1].tag}`);
    }
  });
  ctrlEditor.targetRungIdx = rIdx;
  if (ctrlEditor.mode === 'edit') ctrlEditor.selectedCid = newContact.id;
  renderControlView();
  showToast(`+ נוסף ${newContact.tag} (${newContact.label}) לענף .${rIdx + 1} (${modeLabel})`);
}

function deleteControlContact(cid) {
  const scheme = ensureControlScheme();
  const ref = findContactRefById(scheme, cid);
  if (!ref) return;
  commitChange(() => {
    const rung = scheme.rungs[ref.rungIdx];
    if (ref.isParallel) {
      const pars = getContactParallels(ref.parent);
      if (ref.parIdx >= 0) pars.splice(ref.parIdx, 1);
      if (pars.length) ref.parent.parallels = pars;
      else delete ref.parent.parallels;
    } else {
      rung.contacts.splice(ref.contactIdx, 1);
    }
  });
  ctrlEditor.selectedCid = null;
  renderControlView();
  showToast(`🗑️ המגע ${ref.contact.tag} הוסר מהענף`);
}

function moveControlContact(cid, delta) {
  const scheme = ensureControlScheme();
  const ref = findContactRefById(scheme, cid);
  if (!ref || ref.isParallel) return;
  const list = scheme.rungs[ref.rungIdx].contacts;
  const nextIdx = ref.contactIdx + delta;
  if (nextIdx < 0 || nextIdx >= list.length) return;
  commitChange(() => {
    const [item] = list.splice(ref.contactIdx, 1);
    list.splice(nextIdx, 0, item);
  });
  renderControlView();
}

function setControlMode(mode) {
  ctrlEditor.mode = mode === 'edit' ? 'edit' : 'sim';
  if (ctrlEditor.mode === 'sim') ctrlEditor.selectedCid = null;
  const btnSim = document.getElementById('btn-ctrl-mode-sim');
  const btnEdit = document.getElementById('btn-ctrl-mode-edit');
  if (btnSim) btnSim.classList.toggle('is-active', ctrlEditor.mode === 'sim');
  if (btnEdit) btnEdit.classList.toggle('is-active', ctrlEditor.mode === 'edit');
  renderControlView();
  showToast(ctrlEditor.mode === 'edit' ? '✏️ מצב עריכה — לחץ על כל מגע לעריכה/מחיקה או גרור רכיבים' : '▶ מצב סימולציה — לחץ על לחצנים ומפסקים לבדיקת זרימת זרם');
}

function setControlPlacement(placement) {
  ctrlEditor.placement = placement === 'parallel' ? 'parallel' : 'series';
  const btnSer = document.getElementById('btn-ctrl-place-series');
  const btnPar = document.getElementById('btn-ctrl-place-parallel');
  const serWrap = document.getElementById('ctrl-ser-wrap');
  const parWrap = document.getElementById('ctrl-par-wrap');
  if (btnSer) btnSer.classList.toggle('is-active', ctrlEditor.placement === 'series');
  if (btnPar) btnPar.classList.toggle('is-active', ctrlEditor.placement === 'parallel');
  if (serWrap) serWrap.classList.toggle('hidden', ctrlEditor.placement !== 'series');
  if (parWrap) parWrap.classList.toggle('hidden', ctrlEditor.placement !== 'parallel');
  renderControlPalette();
}

function renderControlPalette() {
  const scheme = ensureControlScheme();
  if (ctrlEditor.targetRungIdx >= scheme.rungs.length) ctrlEditor.targetRungIdx = Math.max(0, scheme.rungs.length - 1);

  // Sync Target Rung select
  const rungSel = document.getElementById('inp-ctrl-target-rung');
  if (rungSel) {
    if (!scheme.rungs.length) {
      rungSel.innerHTML = `<option value="0">(דף ריק — ייווצר ענף .1 אוטומטית)</option>`;
      rungSel.value = '0';
    } else {
      rungSel.innerHTML = scheme.rungs.map((r, i) => `<option value="${i}">ענף .${i + 1} — ${esc(r.output ? r.output.tag : '')} ${esc(r.title || '')}</option>`).join('');
      rungSel.value = String(ctrlEditor.targetRungIdx);
    }
  }

  const targetRung = scheme.rungs[ctrlEditor.targetRungIdx];
  const list = targetRung ? (targetRung.contacts || []) : [];

  // Sync Series Position select (exact spot in rung: top / after each contact / end)
  const serSel = document.getElementById('inp-ctrl-ser-pos');
  if (serSel) {
    const opts = [`<option value="0">בתחילת הענף (מעל הכל)</option>`];
    list.forEach((c, i) => {
      if (i < list.length - 1) {
        opts.push(`<option value="${i + 1}">אחרי ${esc(c.tag)} (${esc(c.label)})</option>`);
      }
    });
    opts.push(`<option value="-1">בסוף הענף${list.length ? ` (אחרי ${esc(list[list.length - 1].tag)})` : ''}</option>`);
    serSel.innerHTML = opts.join('');
    const validVals = opts.map(o => o.match(/value="([^"]+)"/)[1]);
    if (!validVals.includes(String(ctrlEditor.seriesPos))) ctrlEditor.seriesPos = -1;
    serSel.value = String(ctrlEditor.seriesPos);
  }

  // Sync Parallel Contact select (exact contact to wire in parallel with)
  const parSel = document.getElementById('inp-ctrl-par-contact');
  if (parSel) {
    if (!list.length) {
      parSel.innerHTML = `<option value="">(אין מגעים בענף — ייווסף בטור)</option>`;
      ctrlEditor.parContactId = '';
    } else {
      parSel.innerHTML = list.map(c => {
        const pars = getContactParallels(c);
        const parNote = pars.length ? ` (+${pars.length} במקביל)` : '';
        return `<option value="${esc(c.id)}">${esc(c.tag)} — ${esc(c.label)}${parNote}</option>`;
      }).join('');
      if (!list.some(c => c.id === ctrlEditor.parContactId)) {
        ctrlEditor.parContactId = list[list.length - 1].id;
      }
      parSel.value = ctrlEditor.parContactId;
    }
  }

  // Render draggable component buttons
  const listEl = document.getElementById('ctrl-comp-list');
  if (listEl && !listEl.dataset.built) {
    listEl.dataset.built = '1';
    listEl.innerHTML = CTRL_COMPONENTS.map(c => `
      <button type="button" class="ctrl-comp-btn" draggable="true" data-ctrl-comp="${esc(c.kind)}" title="לחץ להוספה או גרור לנקודת בטור/במקביל בשרטוט">
        <span>${c.icon} ${esc(c.name)}</span>
        <span class="font-mono text-[9.5px] text-[var(--muted-foreground)] ltr-num">${esc(c.termIn)}/${esc(c.termOut)}</span>
      </button>
    `).join('');
    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ctrl-comp]');
      if (btn) addControlComponent(btn.getAttribute('data-ctrl-comp'));
    });
    listEl.addEventListener('dragstart', (e) => {
      const btn = e.target.closest('[data-ctrl-comp]');
      if (!btn || !e.dataTransfer) return;
      e.dataTransfer.setData('text/azikr-ctrl', btn.getAttribute('data-ctrl-comp'));
      e.dataTransfer.effectAllowed = 'copy';
      document.documentElement.classList.add('ctrl-dragging');
    });
    listEl.addEventListener('dragend', () => {
      document.documentElement.classList.remove('ctrl-dragging');
    });
  }

  renderControlEditBox();
}

function renderControlEditBox() {
  const box = document.getElementById('ctrl-edit-box');
  if (!box) return;
  const scheme = ensureControlScheme();
  const ref = ctrlEditor.selectedCid ? findContactRefById(scheme, ctrlEditor.selectedCid) : null;
  if (ctrlEditor.mode !== 'edit' || !ref) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const c = ref.contact;
  const coils = getAvailableCoilTags(scheme);
  const isAux = c.kind === 'aux_no' || c.kind === 'aux_nc';
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex items-center justify-between">
      <strong class="text-[11px] text-[var(--primary)]">✏️ עריכת מגע ${esc(c.tag)}</strong>
      <button id="btn-ctrl-edit-close" type="button" class="px-1 rounded bg-[var(--secondary)] text-[10px]">✕</button>
    </div>
    <div class="grid grid-cols-2 gap-1">
      <label class="text-[10px] text-[var(--muted-foreground)]">תג IEC<input id="inp-ce-tag" type="text" value="${esc(c.tag)}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]"/></label>
      <label class="text-[10px] text-[var(--muted-foreground)]">הדקים<div class="flex gap-1"><input id="inp-ce-tin" type="text" value="${esc(c.termIn || '')}" class="min-w-0 flex-1 px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]"/><input id="inp-ce-tout" type="text" value="${esc(c.termOut || '')}" class="min-w-0 flex-1 px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]"/></div></label>
    </div>
    <label class="block text-[10px] text-[var(--muted-foreground)]">תיאור<input id="inp-ce-label" type="text" value="${esc(c.label || '')}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] text-[11px] text-[var(--foreground)]"/></label>
    ${isAux ? `<label class="block text-[10px] text-[var(--muted-foreground)]">משויך לסליל<select id="inp-ce-coil" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]">${coils.map(t => `<option value="${esc(t)}" ${(c.coilRef || c.tag) === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}
    <div class="flex items-center gap-1 pt-0.5">
      ${!ref.isParallel ? `<button id="btn-ce-up" type="button" class="flex-1 py-1 rounded border border-[var(--border)] bg-[var(--card)] text-[10.5px] font-semibold">↑ למעלה</button><button id="btn-ce-down" type="button" class="flex-1 py-1 rounded border border-[var(--border)] bg-[var(--card)] text-[10.5px] font-semibold">↓ למטה</button>` : ''}
      <button id="btn-ce-del" type="button" class="flex-1 py-1 rounded border border-[var(--error)] text-[var(--error)] bg-[var(--card)] text-[10.5px] font-bold">🗑️ מחק</button>
    </div>
  `;

  const apply = () => {
    c.tag = (document.getElementById('inp-ce-tag').value || '').trim() || c.tag;
    c.label = (document.getElementById('inp-ce-label').value || '').trim();
    c.termIn = (document.getElementById('inp-ce-tin').value || '').trim();
    c.termOut = (document.getElementById('inp-ce-tout').value || '').trim();
    const coilEl = document.getElementById('inp-ce-coil');
    if (coilEl) { c.coilRef = coilEl.value; c.tag = coilEl.value; }
    renderControlView();
  };
  ['inp-ce-tag', 'inp-ce-label', 'inp-ce-tin', 'inp-ce-tout', 'inp-ce-coil'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', apply);
  });
  const btnClose = document.getElementById('btn-ctrl-edit-close');
  if (btnClose) btnClose.addEventListener('click', () => { ctrlEditor.selectedCid = null; renderControlView(); });
  const btnUp = document.getElementById('btn-ce-up');
  if (btnUp) btnUp.addEventListener('click', () => moveControlContact(c.id, -1));
  const btnDown = document.getElementById('btn-ce-down');
  if (btnDown) btnDown.addEventListener('click', () => moveControlContact(c.id, 1));
  const btnDel = document.getElementById('btn-ce-del');
  if (btnDel) btnDel.addEventListener('click', () => deleteControlContact(c.id));
}

function renderControlView() {
  const host = document.getElementById('control-svg-host');
  if (!host) return;
  const scheme = ensureControlScheme();
  const sim = evaluateControlScheme(scheme);

  // Sync preset dropdown
  const sel = document.getElementById('inp-ctrl-preset');
  if (sel && CONTROL_PRESETS[scheme.id]) sel.value = scheme.id;

  // Render SVG
  host.innerHTML = generateControlSchematicSVG(false);

  // Contact click handler (Simulate vs Edit Mode)
  host.querySelectorAll('.ctrl-clickable').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const cid = el.getAttribute('data-ctrl-cid');
      const rIdx = Number(el.getAttribute('data-rung-idx'));
      if (!isNaN(rIdx)) ctrlEditor.targetRungIdx = rIdx;
      if (ctrlEditor.mode === 'edit') {
        ctrlEditor.selectedCid = cid;
        const pal = document.getElementById('ctrl-palette');
        if (pal) pal.classList.remove('hidden');
        renderControlView();
      } else {
        toggleControlContactById(cid);
      }
    });
  });

  // Rung header & dropzone click/drag handlers
  host.querySelectorAll('[data-select-rung]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      ctrlEditor.targetRungIdx = Number(el.getAttribute('data-select-rung')) || 0;
      renderControlView();
    });
  });

  host.querySelectorAll('.ctrl-rung-drop').forEach(zone => {
    const rIdx = Number(zone.getAttribute('data-rung-drop')) || 0;
    zone.addEventListener('click', () => {
      ctrlEditor.targetRungIdx = rIdx;
      ctrlEditor.seriesPos = -1;
      ctrlEditor.parContactId = '';
      renderControlView();
    });
    zone.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('text/azikr-ctrl')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        zone.classList.add('is-dragover');
      }
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-dragover'));
    zone.addEventListener('drop', (e) => {
      zone.classList.remove('is-dragover');
      document.documentElement.classList.remove('ctrl-dragging');
      const kind = e.dataTransfer ? e.dataTransfer.getData('text/azikr-ctrl') : '';
      if (kind) {
        e.preventDefault();
        addControlComponent(kind, rIdx);
      }
    });
  });

  // Exact Series & Parallel Drop Slots on the SVG
  host.querySelectorAll('.ctrl-slot').forEach(slot => {
    slot.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('text/azikr-ctrl')) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
        slot.classList.add('is-over');
      }
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('is-over'));
    slot.addEventListener('drop', (e) => {
      slot.classList.remove('is-over');
      document.documentElement.classList.remove('ctrl-dragging');
      const kind = e.dataTransfer ? e.dataTransfer.getData('text/azikr-ctrl') : '';
      if (!kind) return;
      e.preventDefault();
      e.stopPropagation();
      const mode = slot.getAttribute('data-drop-mode');
      const rIdx = Number(slot.getAttribute('data-rung-idx')) || 0;
      if (mode === 'parallel') {
        const parCid = slot.getAttribute('data-par-cid') || '';
        addControlComponent(kind, rIdx, 'parallel', parCid);
      } else {
        const insertIdx = Number(slot.getAttribute('data-insert-idx'));
        addControlComponent(kind, rIdx, 'series', '', isNaN(insertIdx) ? -1 : insertIdx);
      }
    });
  });

  // Render interactive control strip (buttons for every toggleable contact)
  const bar = document.getElementById('ctrl-sim-buttons');
  if (bar) {
    const btns = [];
    scheme.rungs.forEach(r => {
      (r.contacts || []).forEach(c => {
        const list = [c, ...getContactParallels(c)];
        list.forEach(item => {
          if (['aux_no', 'aux_nc', 'overload_no'].includes(item.kind)) return;
          const on = Boolean(item.state);
          const isPb = item.kind === 'pb_no' || item.kind === 'pb_nc';
          const btnStyle = on ? 'background:#16a34a;color:#ffffff;border-color:#15803d;' : 'background:var(--card);color:var(--foreground);border-color:var(--border);';
          btns.push(`<button type="button" data-ctrl-btn="${esc(item.id)}" style="${btnStyle}" class="px-2 py-0.5 rounded-lg border text-[11px] font-semibold transition-colors">${isPb ? '⏺ ' : (on ? '🟢 ' : '⚪ ')}<span class="font-mono ltr-num">${esc(item.tag)}</span> ${esc(item.label)}</button>`);
        });
      });
    });
    bar.innerHTML = btns.join('');
    bar.querySelectorAll('[data-ctrl-btn]').forEach(b => {
      b.addEventListener('click', () => toggleControlContactById(b.getAttribute('data-ctrl-btn')));
    });
  }

  // Render live coil/output status badges + rung delete controls
  const statusEl = document.getElementById('ctrl-live-status');
  if (statusEl) {
    statusEl.innerHTML = scheme.rungs.map((r, i) => {
      const rr = sim.rungResults[i] || { energized: false };
      const out = r.output || {};
      const pillStyle = rr.energized ? 'background:#16a34a;color:#ffffff;' : 'background:var(--secondary);color:var(--muted-foreground);';
      return `<div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${rr.energized ? (out.color || '#16a34a') : '#94a3b8'};"></span>
          <span class="font-mono font-bold ltr-num">${esc(out.tag || '')}</span>
          <span class="truncate">${esc(out.label || r.title)}</span>
          <span style="${pillStyle}" class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold">${rr.energized ? 'ON' : 'OFF'}</span>
        </div>
        <button type="button" data-ctrl-del-rung="${esc(r.id)}" title="מחק ענף" class="px-1.5 py-0.5 rounded text-[10px] text-[var(--error)] hover:bg-[var(--secondary)]">✕</button>
      </div>`;
    }).join('');
    statusEl.querySelectorAll('[data-ctrl-del-rung]').forEach(b => {
      b.addEventListener('click', () => deleteControlRung(b.getAttribute('data-ctrl-del-rung')));
    });
  }

  renderControlPalette();
}

function initControlTab() {
  const btnSim = document.getElementById('btn-ctrl-mode-sim');
  if (btnSim) btnSim.addEventListener('click', () => setControlMode('sim'));
  const btnEdit = document.getElementById('btn-ctrl-mode-edit');
  if (btnEdit) btnEdit.addEventListener('click', () => setControlMode('edit'));

  const pal = document.getElementById('ctrl-palette');
  const palBtn = document.getElementById('btn-ctrl-palette');
  const togglePal = (force) => {
    if (!pal) return;
    const open = typeof force === 'boolean' ? force : pal.classList.contains('hidden');
    pal.classList.toggle('hidden', !open);
    if (palBtn) palBtn.classList.toggle('is-active', open);
  };
  if (palBtn) palBtn.addEventListener('click', () => togglePal());
  const palClose = document.getElementById('btn-ctrl-palette-close');
  if (palClose) palClose.addEventListener('click', () => togglePal(false));

  const rungSel = document.getElementById('inp-ctrl-target-rung');
  if (rungSel) rungSel.addEventListener('change', () => {
    ctrlEditor.targetRungIdx = Number(rungSel.value) || 0;
    ctrlEditor.seriesPos = -1;
    ctrlEditor.parContactId = '';
    renderControlView();
  });
  const btnSer = document.getElementById('btn-ctrl-place-series');
  if (btnSer) btnSer.addEventListener('click', () => setControlPlacement('series'));
  const btnPar = document.getElementById('btn-ctrl-place-parallel');
  if (btnPar) btnPar.addEventListener('click', () => setControlPlacement('parallel'));
  const serSel = document.getElementById('inp-ctrl-ser-pos');
  if (serSel) serSel.addEventListener('change', () => { ctrlEditor.seriesPos = Number(serSel.value); });
  const parSel = document.getElementById('inp-ctrl-par-contact');
  if (parSel) parSel.addEventListener('change', () => { ctrlEditor.parContactId = parSel.value; });

  const resetBtn = document.getElementById('btn-ctrl-reset');
  if (resetBtn) resetBtn.addEventListener('click', resetControlSimulation);
  const clearBtn = document.getElementById('btn-ctrl-clear');
  if (clearBtn) clearBtn.addEventListener('click', clearControlScheme);
  const addCoil = document.getElementById('btn-ctrl-add-coil');
  if (addCoil) addCoil.addEventListener('click', () => addCustomControlRung('coil'));
  const addLamp = document.getElementById('btn-ctrl-add-lamp');
  if (addLamp) addLamp.addEventListener('click', () => addCustomControlRung('lamp'));
  const addHorn = document.getElementById('btn-ctrl-add-horn');
  if (addHorn) addHorn.addEventListener('click', () => addCustomControlRung('horn'));
  const dxfBtn = document.getElementById('btn-ctrl-dxf');
  if (dxfBtn) dxfBtn.addEventListener('click', () => {
    if (typeof exportActiveViewDXF === 'function') exportActiveViewDXF('control');
  });
  const printBtn = document.getElementById('btn-ctrl-print');
  if (printBtn) printBtn.addEventListener('click', () => {
    setPrintPageOrientation('landscape');
    const host = document.getElementById('print-sheet-host');
    host.classList.remove('booklet-mode');
    host.innerHTML = `<div class="print-page">${generateControlSchematicSVG(true)}</div>`;
    setTimeout(() => window.print(), 60);
  });
}

(function bootControlTab() {
  initControlTab();
})();
