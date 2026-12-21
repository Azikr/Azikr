// ===================================================================================
// v84 — IEC 60617 Control Schematics Pro (js/control.js)
// Blank-start interactive ladder editor & live simulator:
//   - Series / Multi-Parallel / Nested Series-in-Parallel contacts
//   - Live TON/TOF Timer countdown simulation, E-Stop, 3-pos HOA selector, Overload NO
//   - Edit Mode for both contacts AND outputs (coil/timer/lamp/horn, color, delay)
//   - Synchronized 3-Phase Power Circuit, Wire Numbers, Terminal Strip, BOQ Sync
// ===================================================================================

let ctrlSimCoils = {};
let ctrlSimTimerDone = {};     // tag -> boolean (Q)
let ctrlSimTimerStart = {};    // tag -> timestamp ms
let ctrlSimTimerRem = {};      // tag -> remaining seconds
let ctrlSimTimerET = {};       // tag -> elapsed seconds (ET)
let ctrlSimTimerPrevIn = {};   // tag -> previous IN (for TP rising edge)
let ctrlSimCounterCV = {};     // tag -> current integer count (CV)
let ctrlSimCounterPrevIn = {}; // tag -> previous CU/CD input (rising edge)
let ctrlSimCounterQ = {};      // tag -> boolean (Q)
let ctrlSimForces = {};        // tag (UPPER) -> true | false (CODESYS Force override)
let ctrlSimTimerHandle = null;

const ctrlEditor = {
  mode: 'sim',           // 'sim' | 'edit'
  targetRungIdx: 0,
  placement: 'series',   // 'series' | 'parallel'
  seriesPos: -1,         // -1 = end, 0 = top, 1..n = after contact i-1
  parContactId: '',
  selectedCid: null,
  selectedRungOutId: null
};

const CTRL_COMPONENTS = [
  { kind: 'pb_no',          icon: '⏺', name: 'לחצן הפעלה (NO)',        prefix: '-S',  termIn: '13', termOut: '14', defState: false },
  { kind: 'pb_nc',          icon: '⏹', name: 'לחצן עצירה (NC)',        prefix: '-S',  termIn: '11', termOut: '12', defState: true  },
  { kind: 'estop_nc',       icon: '🛑', name: 'לחצן חירום פטרייה (NC)', prefix: '-SE', termIn: '11', termOut: '12', defState: true  },
  { kind: 'sw_no',          icon: '🔘', name: 'מפסק הפעלה (NO)',       prefix: '-S',  termIn: '13', termOut: '14', defState: false },
  { kind: 'selector_hoa',   icon: '🎛️', name: 'בורר ידני/0/אוטו',       prefix: '-SA', termIn: '13', termOut: '14', defState: false, hoaPos: '0' },
  { kind: 'mcb_nc',         icon: '⚡', name: 'מא״ז פיקוד (NC)',        prefix: '-F',  termIn: '1',  termOut: '2',  defState: true  },
  { kind: 'overload_nc',    icon: '🔥', name: 'הגנה תרמית (NC)',        prefix: '-F',  termIn: '95', termOut: '96', defState: true  },
  { kind: 'overload_no',    icon: '🚨', name: 'מגע תקלה תרמית (NO)',    prefix: '-F',  termIn: '97', termOut: '98', isOverloadNo: true },
  { kind: 'timer_no',       icon: '⏱️', name: 'שעון שבת / טיימר ידני',  prefix: '-KT', termIn: '15', termOut: '18', defState: false },
  { kind: 'timer_aux_no',   icon: '⏳', name: 'מגע טיימר מושהה (NO)',   prefix: '-KT', termIn: '15', termOut: '18', isTimerAux: true },
  { kind: 'timer_aux_nc',   icon: '⌛', name: 'מגע טיימר מושהה (NC)',   prefix: '-KT', termIn: '15', termOut: '16', isTimerAux: true },
  { kind: 'counter_aux_no', icon: '🔢', name: 'מגע מונה CTU/CTD (NO)',  prefix: '-KC', termIn: '15', termOut: '18', isCounterAux: true },
  { kind: 'counter_aux_nc', icon: '🔢', name: 'מגע מונה CTU/CTD (NC)',  prefix: '-KC', termIn: '15', termOut: '16', isCounterAux: true },
  { kind: 'sensor_no',      icon: '💧', name: 'חיישן / מצוף / פוטוצל',  prefix: '-B',  termIn: '13', termOut: '14', defState: false },
  { kind: 'sensor_nc',      icon: '🌡️', name: 'תרמוסטט (NC)',           prefix: '-BT', termIn: '11', termOut: '12', defState: true  },
  { kind: 'aux_no',         icon: '🔗', name: 'מגע עזר מגען (NO)',      prefix: '-K',  termIn: '13', termOut: '14', isAux: true       },
  { kind: 'aux_nc',         icon: '⛓️', name: 'מגע עזר מגען (NC)',      prefix: '-K',  termIn: '21', termOut: '22', isAux: true       }
];

function createEmptyControlScheme() {
  return {
    id: 'custom',
    name: 'סכמת פיקוד',
    subtitle: 'מעגל פיקוד 230V AC • תקינת IEC 60617',
    showPowerCircuit: false,
    showWireNums: false,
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
  stopControlTimerLoop();
  ctrlSimCoils = {};
  ctrlSimTimerDone = {};
  ctrlSimTimerStart = {};
  ctrlSimTimerRem = {};
  ctrlEditor.targetRungIdx = 0;
  ctrlEditor.seriesPos = -1;
  ctrlEditor.parContactId = '';
  ctrlEditor.selectedCid = null;
  ctrlEditor.selectedRungOutId = null;
  commitChange(() => {
    state.controlScheme = createEmptyControlScheme();
  });
  renderControlView();
  showToast('🗑️ דף הפיקוד נוקה');
}

// Nested Series-in-Parallel normalizer: returns Array<Array<Contact>> (each parallel branch is a series chain!)
function getParallelChains(c) {
  if (!c) return [];
  if (c.parallel) {
    c.parallels = Array.isArray(c.parallels) ? c.parallels : [];
    if (!c.parallels.some(x => x && !Array.isArray(x) && x.id === c.parallel.id)) {
      c.parallels.unshift([c.parallel]);
    }
    delete c.parallel;
  }
  if (!Array.isArray(c.parallels) || !c.parallels.length) return [];
  // Normalize every entry into an array (series chain inside that parallel branch)
  c.parallels = c.parallels.map(entry => Array.isArray(entry) ? entry.filter(Boolean) : (entry ? [entry] : [])).filter(ch => ch.length > 0);
  return c.parallels;
}

function getAllParallelContacts(c) {
  const out = [];
  getParallelChains(c).forEach(ch => ch.forEach(item => out.push(item)));
  return out;
}

function isNormallyClosedKind(kind) {
  return ['pb_nc', 'estop_nc', 'mcb_nc', 'overload_nc', 'aux_nc', 'timer_aux_nc', 'counter_aux_nc', 'sensor_nc'].includes(kind);
}

function isAutoControlledKind(kind) {
  return ['aux_no', 'aux_nc', 'timer_aux_no', 'timer_aux_nc', 'counter_aux_no', 'counter_aux_nc', 'overload_no'].includes(kind);
}

function getContactsByTag(scheme, tag) {
  const norm = String(tag || '').trim().toUpperCase();
  if (!norm) return [];
  const res = [];
  (scheme.rungs || []).forEach(r => {
    (r.contacts || []).forEach(c => {
      if (String(c.tag || '').trim().toUpperCase() === norm) res.push(c);
      getAllParallelContacts(c).forEach(p => {
        if (String(p.tag || '').trim().toUpperCase() === norm) res.push(p);
      });
    });
  });
  return res;
}

function isOverloadTripped(scheme, tag) {
  const norm = String(tag || '').trim().toUpperCase();
  for (const r of (scheme.rungs || [])) {
    for (const c of (r.contacts || [])) {
      if (c.kind === 'overload_nc' && String(c.tag || '').trim().toUpperCase() === norm) return !c.state;
      for (const p of getAllParallelContacts(c)) {
        if (p.kind === 'overload_nc' && String(p.tag || '').trim().toUpperCase() === norm) return !p.state;
      }
    }
  }
  return false;
}

function evalContactClosed(contact, scheme, coils) {
  if (!contact) return true;
  // CODESYS Watch/Force Table override check
  const normTag = String(contact.tag || '').trim().toUpperCase();
  if (!isAutoControlledKind(contact.kind) && Object.prototype.hasOwnProperty.call(ctrlSimForces, normTag)) {
    const forcedActuated = Boolean(ctrlSimForces[normTag]);
    return isNormallyClosedKind(contact.kind) ? !forcedActuated : forcedActuated;
  }
  if (contact.kind === 'aux_no') return Boolean(coils[contact.coilRef || contact.tag]);
  if (contact.kind === 'aux_nc') return !coils[contact.coilRef || contact.tag];
  if (contact.kind === 'timer_aux_no') return Boolean(ctrlSimTimerDone[contact.coilRef || contact.tag]);
  if (contact.kind === 'timer_aux_nc') return !ctrlSimTimerDone[contact.coilRef || contact.tag];
  if (contact.kind === 'counter_aux_no') return Boolean(ctrlSimCounterQ[contact.coilRef || contact.tag]);
  if (contact.kind === 'counter_aux_nc') return !ctrlSimCounterQ[contact.coilRef || contact.tag];
  if (contact.kind === 'overload_no') return isOverloadTripped(scheme, contact.linkTag || contact.tag);
  if (contact.kind === 'selector_hoa') return contact.hoaPos === 'M' || contact.hoaPos === 'A' || Boolean(contact.state);
  return Boolean(contact.state);
}

function stopControlTimerLoop() {
  if (ctrlSimTimerHandle) {
    clearInterval(ctrlSimTimerHandle);
    ctrlSimTimerHandle = null;
  }
}

function syncControlTimersAndCounters(scheme, rungResults) {
  const now = Date.now();
  let anyCounting = false;

  (scheme.rungs || []).forEach((r, idx) => {
    const out = r.output;
    if (!out) return;
    const tag = out.tag;
    const energized = Boolean(rungResults[idx] && rungResults[idx].energized);

    // IEC 61131-3 Timers: TON, TOF, TP (Pulse)
    if (out.kind === 'timer') {
      const delayMs = Math.max(500, (Number(out.delaySec) || 3) * 1000);
      const mode = out.timerMode === 'TOF' ? 'TOF' : (out.timerMode === 'TP' ? 'TP' : 'TON');
      const prevIn = Boolean(ctrlSimTimerPrevIn[tag]);
      ctrlSimTimerPrevIn[tag] = energized;

      if (mode === 'TON') {
        if (energized) {
          if (!ctrlSimTimerStart[tag]) ctrlSimTimerStart[tag] = now;
          const elapsed = now - ctrlSimTimerStart[tag];
          ctrlSimTimerET[tag] = Math.min(delayMs, elapsed) / 1000;
          if (elapsed >= delayMs) {
            ctrlSimTimerDone[tag] = true;
            ctrlSimTimerRem[tag] = 0;
          } else {
            ctrlSimTimerDone[tag] = false;
            ctrlSimTimerRem[tag] = (delayMs - elapsed) / 1000;
            anyCounting = true;
          }
        } else {
          delete ctrlSimTimerStart[tag];
          ctrlSimTimerDone[tag] = false;
          ctrlSimTimerET[tag] = 0;
          delete ctrlSimTimerRem[tag];
        }
      } else if (mode === 'TOF') {
        if (energized) {
          delete ctrlSimTimerStart[tag];
          ctrlSimTimerDone[tag] = true;
          ctrlSimTimerET[tag] = 0;
          delete ctrlSimTimerRem[tag];
        } else if (ctrlSimTimerDone[tag]) {
          if (!ctrlSimTimerStart[tag]) ctrlSimTimerStart[tag] = now;
          const elapsed = now - ctrlSimTimerStart[tag];
          ctrlSimTimerET[tag] = Math.min(delayMs, elapsed) / 1000;
          if (elapsed >= delayMs) {
            ctrlSimTimerDone[tag] = false;
            delete ctrlSimTimerStart[tag];
            delete ctrlSimTimerRem[tag];
          } else {
            ctrlSimTimerRem[tag] = (delayMs - elapsed) / 1000;
            anyCounting = true;
          }
        }
      } else {
        // TP (Pulse Timer): rising edge starts a fixed PT pulse regardless of IN dropping
        if (energized && !prevIn && !ctrlSimTimerStart[tag]) {
          ctrlSimTimerStart[tag] = now;
          ctrlSimTimerDone[tag] = true;
        }
        if (ctrlSimTimerStart[tag]) {
          const elapsed = now - ctrlSimTimerStart[tag];
          ctrlSimTimerET[tag] = Math.min(delayMs, elapsed) / 1000;
          if (elapsed >= delayMs) {
            ctrlSimTimerDone[tag] = false;
            delete ctrlSimTimerStart[tag];
            delete ctrlSimTimerRem[tag];
          } else {
            ctrlSimTimerDone[tag] = true;
            ctrlSimTimerRem[tag] = (delayMs - elapsed) / 1000;
            anyCounting = true;
          }
        } else {
          ctrlSimTimerDone[tag] = false;
          ctrlSimTimerET[tag] = 0;
        }
      }
    }

    // IEC 61131-3 Counters: CTU (Count Up) & CTD (Count Down)
    if (out.kind === 'counter') {
      const pv = Math.max(1, Number(out.presetVal) || 5);
      const isDown = out.counterMode === 'CTD';
      if (typeof ctrlSimCounterCV[tag] !== 'number') ctrlSimCounterCV[tag] = isDown ? pv : 0;
      const oNorm = String(tag || '').trim().toUpperCase();
      const hasForce = Object.prototype.hasOwnProperty.call(ctrlSimForces, oNorm);
      const hasContacts = Boolean(r.contacts && r.contacts.length);
      const effIn = hasContacts ? energized : false;
      const prevIn = Boolean(ctrlSimCounterPrevIn[tag]);
      if (effIn && !prevIn) {
        ctrlSimCounterCV[tag] = isDown ? Math.max(0, ctrlSimCounterCV[tag] - 1) : (ctrlSimCounterCV[tag] + 1);
      }
      ctrlSimCounterPrevIn[tag] = effIn;
      ctrlSimCounterQ[tag] = hasForce ? Boolean(ctrlSimForces[oNorm]) : (isDown ? (ctrlSimCounterCV[tag] <= 0) : (ctrlSimCounterCV[tag] >= pv));
    }

    if (out.kind === 'timer') {
      const oNorm = String(tag || '').trim().toUpperCase();
      if (Object.prototype.hasOwnProperty.call(ctrlSimForces, oNorm)) {
        ctrlSimTimerDone[tag] = Boolean(ctrlSimForces[oNorm]);
      }
    }
  });

  if (anyCounting && !ctrlSimTimerHandle) {
    ctrlSimTimerHandle = setInterval(() => {
      if (ui.view !== 'control') { stopControlTimerLoop(); return; }
      renderControlView();
    }, 120);
  } else if (!anyCounting && ctrlSimTimerHandle) {
    stopControlTimerLoop();
  }
}

// Evaluate ladder continuity with multi-pass fixpoint (self-hold, multi-parallel, nested series-in-parallel, timers, counters, force!)
function evaluateControlScheme(scheme) {
  let coils = Object.assign({}, ctrlSimCoils);
  let rungResults = [];

  for (let pass = 0; pass < 4; pass++) {
    const nextCoils = {};
    rungResults = (scheme.rungs || []).map(rung => {
      let power = true;
      const segs = [];
      (rung.contacts || []).forEach(c => {
        const mainClosed = evalContactClosed(c, scheme, coils);
        const chains = getParallelChains(c);
        const chainResults = chains.map(ch => {
          let pPow = power;
          const items = ch.map(item => {
            const cl = evalContactClosed(item, scheme, coils);
            const inP = pPow;
            const outP = pPow && cl;
            pPow = outP;
            return { inPower: inP, closed: cl, outPower: outP };
          });
          return { items, closedAll: ch.every(item => evalContactClosed(item, scheme, coils)), outPower: pPow };
        });
        const branchClosed = mainClosed || chainResults.some(cr => cr.closedAll);
        const outPower = power && branchClosed;
        segs.push({ inPower: power, mainClosed, chainResults, outPower });
        power = outPower;
      });
      if (rung.output) {
        const oNorm = String(rung.output.tag || '').trim().toUpperCase();
        if (Object.prototype.hasOwnProperty.call(ctrlSimForces, oNorm)) {
          power = Boolean(ctrlSimForces[oNorm]);
        }
        if ((rung.output.kind === 'coil' || rung.output.kind === 'timer') && power) {
          nextCoils[rung.output.tag] = true;
        }
      }
      return { rungId: rung.id, energized: power, segs };
    });
    coils = nextCoils;
  }
  ctrlSimCoils = coils;
  syncControlTimersAndCounters(scheme, rungResults);
  return { coils, rungResults, timers: ctrlSimTimerDone, counters: ctrlSimCounterQ };
}

function setPhysicalDeviceActuated(scheme, tag, actuated) {
  getContactsByTag(scheme, tag).forEach(item => {
    if (isAutoControlledKind(item.kind)) return;
    item.state = isNormallyClosedKind(item.kind) ? !actuated : actuated;
  });
}

function toggleControlContactById(cid) {
  const scheme = ensureControlScheme();
  let found = null;
  for (const r of (scheme.rungs || [])) {
    for (const c of (r.contacts || [])) {
      if (c.id === cid) { found = c; break; }
      const pMatch = getAllParallelContacts(c).find(p => p.id === cid);
      if (pMatch) { found = pMatch; break; }
    }
    if (found) break;
  }
  if (!found) return;
  if (isAutoControlledKind(found.kind)) {
    showToast(`מגע עזר ${found.tag} נשלט אוטומטית על ידי הסליל/טיימר/הגנה שלו`);
    return;
  }

  // 3-Position HOA Selector (0 -> M ידני -> A אוטומטי -> 0)
  if (found.kind === 'selector_hoa') {
    const order = ['0', 'M', 'A'];
    const cur = found.hoaPos || (found.state ? 'M' : '0');
    const next = order[(order.indexOf(cur) + 1) % order.length];
    getContactsByTag(scheme, found.tag).forEach(item => {
      item.hoaPos = next;
      item.state = next !== '0';
    });
    evaluateControlScheme(scheme);
    renderControlView();
    const lbl = next === 'M' ? 'ידני (MAN)' : (next === 'A' ? 'אוטומטי (AUTO)' : 'כבוי (0)');
    showToast(`🎛️ בורר ${found.tag}: ${lbl}`);
    return;
  }

  // Momentary push-buttons (START / STOP): pulse all contacts sharing this tag, evaluate latch, then spring back!
  if (found.kind === 'pb_no' || found.kind === 'pb_nc') {
    setPhysicalDeviceActuated(scheme, found.tag, true);
    evaluateControlScheme(scheme);
    renderControlView();
    setTimeout(() => {
      setPhysicalDeviceActuated(scheme, found.tag, false);
      evaluateControlScheme(scheme);
      renderControlView();
    }, 320);
    showToast(`${found.kind === 'pb_nc' ? '⏹' : '▶'} נלחץ לחצן ${found.tag} (${found.label})`);
    return;
  }

  const wasActuated = isNormallyClosedKind(found.kind) ? !found.state : Boolean(found.state);
  setPhysicalDeviceActuated(scheme, found.tag, !wasActuated);
  evaluateControlScheme(scheme);
  renderControlView();
  const peers = getContactsByTag(scheme, found.tag).length;
  const syncNote = peers > 1 ? ` (${peers} מגעים מסונכרנים)` : '';
  showToast(`${found.tag} (${found.label}): ${found.state ? 'סגור (ON)' : 'פתוח (OFF)'}${syncNote}`);
}

function resetControlSimulation() {
  const scheme = ensureControlScheme();
  stopControlTimerLoop();
  ctrlSimCoils = {};
  ctrlSimTimerDone = {};
  ctrlSimTimerStart = {};
  ctrlSimTimerRem = {};
  ctrlSimTimerET = {};
  ctrlSimTimerPrevIn = {};
  ctrlSimCounterCV = {};
  ctrlSimCounterPrevIn = {};
  ctrlSimCounterQ = {};
  ctrlSimForces = {};
  const resetItem = (c) => {
    if (!c) return;
    if (c.kind === 'selector_hoa') { c.hoaPos = '0'; c.state = false; }
    else if (isNormallyClosedKind(c.kind)) c.state = true;
    else if (c.kind === 'pb_no') c.state = false;
  };
  (scheme.rungs || []).forEach(r => {
    (r.contacts || []).forEach(c => {
      resetItem(c);
      getAllParallelContacts(c).forEach(resetItem);
    });
  });
  evaluateControlScheme(scheme);
  renderControlView();
  showToast('↺ סימולציית הפיקוד, הטיימרים, המונים והאילוצים אופסו');
}

function addCustomControlRung(kind) {
  const scheme = ensureControlScheme();
  const idBase = uid('cr');
  let newRung;
  if (kind === 'timer') {
    const ktTag = nextControlTag(scheme, '-KT');
    newRung = {
      id: idBase,
      title: `טיימר השהיה ${ktTag}`,
      contacts: [],
      output: { tag: ktTag, label: `טיימר TON (3s)`, kind: 'timer', timerMode: 'TON', delaySec: 3, termIn: 'A1', termOut: 'A2', color: '#7c3aed' }
    };
  } else if (kind === 'counter') {
    const kcTag = nextControlTag(scheme, '-KC');
    newRung = {
      id: idBase,
      title: `מונה ${kcTag}`,
      contacts: [],
      output: { tag: kcTag, label: `מונה CTU (PV=5)`, kind: 'counter', counterMode: 'CTU', presetVal: 5, termIn: 'CU', termOut: 'R', color: '#0284c7' }
    };
  } else if (kind === 'lamp') {
    const hTag = nextControlTag(scheme, '-H');
    newRung = {
      id: idBase,
      title: `נורית חיווי ${hTag}`,
      contacts: [],
      output: { tag: hTag, label: 'נורית חיווי', kind: 'lamp', termIn: 'X1', termOut: 'X2', color: '#16a34a' }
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
  ctrlEditor.selectedRungOutId = null;
  renderControlView();
  showToast('ענף פיקוד הוסר');
}

// Helper for Hebrew+mixed SVG text (keeps RTL bidi order while anchoring predictably)
function ctrlHeText(x, y, align, attrs, text) {
  const anchor = align === 'right-of' ? 'end' : (align === 'left-of' ? 'start' : 'middle');
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" direction="rtl" unicode-bidi="embed" ${attrs}>${esc(text)}</text>`;
}

function svgWireBadge(x, y, wireLabel) {
  return `<g pointer-events="none"><rect x="${x - 14}" y="${y - 6}" width="28" height="12" rx="3" fill="#eff6ff" stroke="#93c5fd" stroke-width="0.8"/><text x="${x}" y="${y + 3}" text-anchor="middle" font-size="7.5" font-weight="800" font-family="monospace" fill="#1d4ed8">${esc(wireLabel)}</text></g>`;
}

// Draw an IEC 60617 contact symbol centered at (x, y) spanning y-20 to y+20
function svgControlContact(c, x, y, isClosed, inLive, outLive, forExport, rungIdx) {
  const ink = '#111827';
  const muted = '#475569';
  const topCol = inLive ? '#dc2626' : ink;
  const botCol = outLive ? '#dc2626' : ink;
  const symCol = (inLive && isClosed) ? '#dc2626' : ink;
  const isEdit = !forExport && ctrlEditor.mode === 'edit';
  const simClickable = !forExport && !isAutoControlledKind(c.kind);
  const clickable = isEdit || simClickable;
  const isSelected = isEdit && ctrlEditor.selectedCid === c.id;

  let s = `<g ${clickable ? `class="ctrl-clickable" data-ctrl-cid="${esc(c.id)}" data-rung-idx="${rungIdx}" style="cursor:pointer;"` : ''}>`;
  s += `<title>${esc(c.tag)} — ${esc(c.label)}${isEdit ? ' (לחץ לעריכה/מחיקה)' : (simClickable ? ' (לחץ להפעלה/כיבוי)' : '')}</title>`;
  if (isSelected) {
    s += `<rect x="${x - 32}" y="${y - 23}" width="112" height="46" rx="7" class="ctrl-selected-ring"/>`;
  }
  if (clickable) s += `<rect x="${x - 30}" y="${y - 22}" width="96" height="44" rx="6" fill="transparent"/>`;
  s += `<line x1="${x}" y1="${y - 20}" x2="${x}" y2="${y - 9}" stroke="${topCol}" stroke-width="${inLive ? 2.4 : 1.7}"/>`;
  s += `<line x1="${x}" y1="${y + 9}" x2="${x}" y2="${y + 20}" stroke="${botCol}" stroke-width="${outLive ? 2.4 : 1.7}"/>`;

  const isNc = isNormallyClosedKind(c.kind);
  if (isClosed) {
    s += `<line x1="${x}" y1="${y - 9}" x2="${x}" y2="${y + 9}" stroke="${symCol}" stroke-width="2.4"/>`;
    if (isNc) s += `<line x1="${x - 5}" y1="${y - 9}" x2="${x + 1}" y2="${y - 9}" stroke="${symCol}" stroke-width="1.8"/>`;
  } else {
    s += `<line x1="${x}" y1="${y + 9}" x2="${x - 10}" y2="${y - 8}" stroke="${symCol}" stroke-width="2"/>`;
    if (isNc) s += `<line x1="${x - 6}" y1="${y - 9}" x2="${x}" y2="${y - 9}" stroke="${symCol}" stroke-width="1.6"/>`;
  }

  // Actuator decoration
  const ax = isClosed ? x - 12 : x - 16;
  if (c.kind === 'pb_no' || c.kind === 'pb_nc') {
    s += `<line x1="${ax}" y1="${y}" x2="${isClosed ? x : x - 5}" y2="${y}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="2,2"/>`;
    s += `<path d="M${ax - 4},${y - 7} L${ax},${y - 7} L${ax},${y + 7} L${ax - 4},${y + 7}" fill="none" stroke="${ink}" stroke-width="1.6"/>`;
  } else if (c.kind === 'estop_nc') {
    // Red mushroom E-Stop symbol
    s += `<line x1="${ax}" y1="${y}" x2="${isClosed ? x : x - 5}" y2="${y}" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="2,2"/>`;
    s += `<path d="M${ax},${y - 8} A7,8 0 0,0 ${ax},${y + 8} Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.2"/>`;
  } else if (c.kind === 'selector_hoa') {
    s += `<line x1="${ax}" y1="${y}" x2="${isClosed ? x : x - 5}" y2="${y}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="2,2"/>`;
    s += `<circle cx="${ax - 4}" cy="${y}" r="5.5" fill="#eff6ff" stroke="#2563eb" stroke-width="1.4"/>`;
    s += `<text x="${ax - 4}" y="${y + 3}" text-anchor="middle" font-size="7" font-weight="900" font-family="monospace" fill="#1d4ed8">${esc(c.hoaPos || '0')}</text>`;
  } else if (c.kind === 'mcb_nc') {
    s += `<line x1="${x - 4}" y1="${y - 13}" x2="${x + 4}" y2="${y - 5}" stroke="${symCol}" stroke-width="1.6"/>`;
    s += `<line x1="${x + 4}" y1="${y - 13}" x2="${x - 4}" y2="${y - 5}" stroke="${symCol}" stroke-width="1.6"/>`;
  } else if (c.kind === 'overload_nc' || c.kind === 'overload_no') {
    s += `<path d="M${ax - 5},${y - 6} L${ax - 5},${y - 2} L${ax - 1},${y - 2} L${ax - 1},${y + 2} L${ax - 5},${y + 2} L${ax - 5},${y + 6}" fill="none" stroke="#d97706" stroke-width="1.5"/>`;
  } else if (c.kind === 'timer_no' || c.kind === 'timer_aux_no' || c.kind === 'timer_aux_nc') {
    s += `<path d="M${ax - 4},${y - 5} A5,5 0 0,0 ${ax - 4},${y + 5}" fill="none" stroke="#7c3aed" stroke-width="1.7"/>`;
  } else if (c.kind === 'sensor_no' || c.kind === 'sensor_nc') {
    s += `<circle cx="${ax - 4}" cy="${y}" r="4.5" fill="none" stroke="#0284c7" stroke-width="1.5"/>`;
  } else if (c.kind === 'sw_no') {
    s += `<line x1="${ax - 4}" y1="${y - 5}" x2="${ax}" y2="${y}" stroke="${ink}" stroke-width="1.6"/>`;
    s += `<line x1="${ax}" y1="${y}" x2="${isClosed ? x : x - 5}" y2="${y}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="2,2"/>`;
  }

  s += `<text x="${x + 7}" y="${y - 10}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(c.termIn || '')}</text>`;
  s += `<text x="${x + 7}" y="${y + 17}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(c.termOut || '')}</text>`;
  s += `<text x="${x + 24}" y="${y - 1}" text-anchor="start" font-size="11" font-weight="800" font-family="monospace" fill="${symCol}">${esc(c.tag)}</text>`;
  const lblExtra = c.kind === 'selector_hoa' ? ` [${c.hoaPos === 'M' ? 'ידני' : (c.hoaPos === 'A' ? 'אוטו' : '0')}]` : '';
  s += ctrlHeText(x + 24, y + 12, 'right-of', `font-size="9.5" fill="${muted}"`, (c.label || '') + lblExtra);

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
  const STEP_Y = 64;
  const PAR_W = 122;
  const powerOffset = scheme.showPowerCircuit ? 210 : 0;

  // Compute dynamic rung widths & heights (accounting for nested series-in-parallel chains!)
  const rungWidths = rungs.map(r => {
    const maxPar = Math.max(0, ...(r.contacts || []).map(c => getParallelChains(c).length));
    return Math.max(290, 220 + maxPar * PAR_W + (maxPar > 0 ? 40 : 0));
  });
  const rungXs = [];
  let curX = 110 + powerOffset;
  rungWidths.forEach(w => {
    rungXs.push(curX);
    curX += w;
  });

  // Compute row heights per rung so nested series-in-parallel chains never overlap!
  const rungContactLayouts = rungs.map(r => {
    let yOff = 0;
    const rows = (r.contacts || []).map(c => {
      const chains = getParallelChains(c);
      const maxChainLen = Math.max(1, ...chains.map(ch => ch.length));
      const rowH = maxChainLen * STEP_Y;
      const topY = yOff;
      yOff += rowH;
      return { topY, rowH, maxChainLen };
    });
    return { rows, totalH: Math.max(4 * STEP_Y, yOff) };
  });

  const maxStackH = Math.max(4 * STEP_Y, ...rungContactLayouts.map(l => l.totalH));
  const W = Math.max(1180, curX + 40);
  const yL1 = 66;
  const yOut = yL1 + 36 + maxStackH + 24;
  const yN = yOut + 58;
  const H = yN + 98;
  const needsScroll = !forExport && (maxStackH > 4 * STEP_Y + 4 || W > 1220);

  // Build cross-reference map for coils, timers & counters
  const xref = {};
  rungs.forEach((r, rIdx) => {
    const addRef = (c) => {
      if (['aux_no', 'aux_nc', 'timer_aux_no', 'timer_aux_nc', 'counter_aux_no', 'counter_aux_nc'].includes(c.kind)) {
        const k = c.coilRef || c.tag;
        (xref[k] = xref[k] || []).push(`${c.termIn}/${c.termOut} -> .${rIdx + 1}`);
      }
    };
    (r.contacts || []).forEach(c => {
      addRef(c);
      getAllParallelContacts(c).forEach(addRef);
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

  svg += ctrlHeText(W - 30, 38, 'left-of', `font-size="14" font-weight="800" fill="${ink}"`, scheme.name);
  svg += ctrlHeText(30, 38, 'right-of', `font-size="10.5" font-weight="700" fill="#2563eb"`, scheme.subtitle || 'IEC 60617 • 230V AC 50Hz');

  // Optional 3-Phase Synchronized Power Circuit on the left!
  if (scheme.showPowerCircuit && typeof generatePowerCircuitSVGSection === 'function') {
    svg += generatePowerCircuitSVGSection(scheme, sim, yL1, yN, yOut, forExport);
  }

  // Interactive Rung Dropzones
  if (!forExport) {
    rungs.forEach((rung, idx) => {
      const x = rungXs[idx];
      const rw = rungWidths[idx];
      const isTarget = ctrlEditor.targetRungIdx === idx;
      svg += `<rect class="ctrl-rung-drop${isTarget ? ' is-target' : ''}" data-rung-drop="${idx}" x="${x - 52}" y="${yL1 - 22}" width="${rw - 20}" height="${yN - yL1 + 52}" rx="8"/>`;
    });
  }

  // L1 (230V) top rail & N (0V) bottom rail (starts after power circuit if enabled)
  const railLeft = 48 + powerOffset;
  svg += `<line x1="${railLeft}" y1="${yL1}" x2="${W - 44}" y2="${yL1}" stroke="#dc2626" stroke-width="2.6"/>`;
  svg += `<text x="${railLeft - 6}" y="${yL1 + 4}" text-anchor="end" font-size="11" font-weight="800" font-family="monospace" fill="#dc2626">L1</text>`;
  svg += `<text x="${W - 38}" y="${yL1 + 4}" text-anchor="start" font-size="9" font-family="monospace" fill="#dc2626">230V</text>`;

  svg += `<line x1="${railLeft}" y1="${yN}" x2="${W - 44}" y2="${yN}" stroke="#2563eb" stroke-width="2.6"/>`;
  svg += `<text x="${railLeft - 6}" y="${yN + 4}" text-anchor="end" font-size="11" font-weight="800" font-family="monospace" fill="#2563eb">N</text>`;
  svg += `<text x="${W - 38}" y="${yN + 4}" text-anchor="start" font-size="9" font-family="monospace" fill="#2563eb">0V</text>`;

  const dropSlots = [];
  let wireCounter = 1;

  // Render each vertical rung
  rungs.forEach((rung, idx) => {
    const x = rungXs[idx];
    const rr = sim.rungResults[idx] || { energized: false, segs: [] };
    const contacts = rung.contacts || [];
    const layout = rungContactLayouts[idx];
    const isTarget = !forExport && ctrlEditor.targetRungIdx === idx;

    svg += `<text class="ctrl-rung-hdr" data-select-rung="${idx}" x="${x}" y="56" text-anchor="middle" font-size="11" font-weight="800" font-family="monospace" fill="${isTarget ? '#2563eb' : muted}" style="${forExport ? '' : 'cursor:pointer;'}">.${idx + 1}${isTarget ? ' ★' : ''}</text>`;
    svg += `<circle cx="${x}" cy="${yL1}" r="3.2" fill="#dc2626"/>`;

    let prevY = yL1;
    if (!forExport) {
      dropSlots.push({ mode: 'series', rungIdx: idx, insertIdx: 0, x: x - 34, y: yL1 + 3, w: 68, h: 16, label: '+ בטור כאן' });
    }

    contacts.forEach((c, ci) => {
      const row = layout.rows[ci];
      const topBusY = yL1 + 16 + row.topY;
      const botBusY = topBusY + row.rowH - 24;
      const cy = topBusY + 20;
      const seg = rr.segs[ci] || { inPower: false, mainClosed: false, chainResults: [], outPower: false };
      const chains = getParallelChains(c);

      // Vertical wire into top of contact row
      svg += `<line x1="${x}" y1="${prevY}" x2="${x}" y2="${cy - 20}" stroke="${seg.inPower ? '#dc2626' : ink}" stroke-width="${seg.inPower ? 2.4 : 1.7}"/>`;
      const wNum = `W${wireCounter++}`;
      if (scheme.showWireNums) svg += svgWireBadge(x - 22, (prevY + cy - 20) / 2, wNum);

      // Main contact
      svg += svgControlContact(c, x, cy, seg.mainClosed, seg.inPower, seg.inPower && seg.mainClosed, forExport, idx);
      // Extend main branch down to botBusY if parallel chains are taller than 1 contact
      if (botBusY > cy + 20) {
        svg += `<line x1="${x}" y1="${cy + 20}" x2="${x}" y2="${botBusY}" stroke="${(seg.inPower && seg.mainClosed) ? '#dc2626' : ink}" stroke-width="${(seg.inPower && seg.mainClosed) ? 2.4 : 1.7}"/>`;
      }

      // Parallel chains (supports 1, 2, 3+ parallel branches AND multiple contacts in series inside each parallel branch!)
      if (chains.length) {
        const lastPx = x + chains.length * PAR_W;
        const pColTop = seg.inPower ? '#dc2626' : ink;
        svg += `<line x1="${x}" y1="${topBusY}" x2="${lastPx}" y2="${topBusY}" stroke="${pColTop}" stroke-width="${seg.inPower ? 2.2 : 1.5}"/>`;
        svg += `<circle cx="${x}" cy="${topBusY}" r="2.6" fill="${pColTop}"/>`;

        const anyParLive = seg.inPower && (seg.chainResults || []).some(cr => cr.closedAll);
        svg += `<line x1="${x}" y1="${botBusY}" x2="${lastPx}" y2="${botBusY}" stroke="${anyParLive ? '#dc2626' : ink}" stroke-width="${anyParLive ? 2.2 : 1.5}"/>`;
        svg += `<circle cx="${x}" cy="${botBusY}" r="2.6" fill="${seg.outPower ? '#dc2626' : ink}"/>`;

        chains.forEach((chain, pi) => {
          const px = x + (pi + 1) * PAR_W;
          const cr = (seg.chainResults || [])[pi] || { items: [], closedAll: false };
          if (pi < chains.length - 1) {
            svg += `<circle cx="${px}" cy="${topBusY}" r="2.3" fill="${pColTop}"/>`;
            svg += `<circle cx="${px}" cy="${botBusY}" r="2.3" fill="${anyParLive ? '#dc2626' : ink}"/>`;
          }
          let pPrevY = topBusY;
          chain.forEach((pItem, pci) => {
            const pCy = topBusY + 20 + pci * STEP_Y;
            const pRes = cr.items[pci] || { inPower: false, closed: false, outPower: false };
            if (pCy - 20 > pPrevY) {
              svg += `<line x1="${px}" y1="${pPrevY}" x2="${px}" y2="${pCy - 20}" stroke="${pRes.inPower ? '#dc2626' : ink}" stroke-width="${pRes.inPower ? 2.2 : 1.6}"/>`;
              if (scheme.showWireNums && pci > 0) svg += svgWireBadge(px - 22, (pPrevY + pCy - 20) / 2, `W${wireCounter++}`);
            }
            svg += svgControlContact(pItem, px, pCy, pRes.closed, pRes.inPower, pRes.outPower, forExport, idx);
            pPrevY = pCy + 20;
          });
          if (botBusY > pPrevY) {
            const tailLive = seg.inPower && cr.closedAll;
            svg += `<line x1="${px}" y1="${pPrevY}" x2="${px}" y2="${botBusY}" stroke="${tailLive ? '#dc2626' : ink}" stroke-width="${tailLive ? 2.2 : 1.6}"/>`;
          }
        });
      }

      if (!forExport) {
        const slotParX = x + chains.length * PAR_W + 92;
        dropSlots.push({ mode: 'parallel', rungIdx: idx, parCid: c.id, x: slotParX, y: cy - 12, w: 76, h: 24, label: '⇄ במקביל' });
        dropSlots.push({ mode: 'series', rungIdx: idx, insertIdx: ci + 1, x: x - 34, y: botBusY + 4, w: 68, h: 16, label: '+ בטור כאן' });
      }

      prevY = botBusY;
    });

    // Wire down to output
    const outCol = rr.energized ? '#dc2626' : ink;
    svg += `<line x1="${x}" y1="${prevY}" x2="${x}" y2="${yOut - 18}" stroke="${outCol}" stroke-width="${rr.energized ? 2.5 : 1.7}"/>`;
    if (scheme.showWireNums) svg += svgWireBadge(x - 22, (prevY + yOut - 18) / 2, `W${wireCounter++}`);
    svg += `<line x1="${x}" y1="${yOut + 18}" x2="${x}" y2="${yN}" stroke="#2563eb" stroke-width="${rr.energized ? 2.4 : 1.6}"/>`;
    svg += `<circle cx="${x}" cy="${yN}" r="3.2" fill="#2563eb"/>`;

    // Output symbol (Coil / Timer / Counter / Lamp / Horn) — clickable in Edit Mode!
    const out = rung.output || { tag: '-K', label: '', kind: 'coil', termIn: 'A1', termOut: 'A2', color: '#2563eb' };
    const isEdit = !forExport && ctrlEditor.mode === 'edit';
    const outSelected = isEdit && ctrlEditor.selectedRungOutId === rung.id;
    const isTimerDone = out.kind === 'timer' && Boolean(ctrlSimTimerDone[out.tag]);
    const isCounterDone = out.kind === 'counter' && Boolean(ctrlSimCounterQ[out.tag]);
    const timerRem = out.kind === 'timer' ? ctrlSimTimerRem[out.tag] : undefined;
    const activeFill = (rr.energized || isTimerDone || isCounterDone) ? (out.color || '#2563eb') : '#ffffff';
    const activeStroke = (rr.energized || isTimerDone || isCounterDone) ? (out.color || '#2563eb') : ink;

    svg += `<g ${isEdit ? `class="ctrl-out-clickable" data-ctrl-out-rung="${esc(rung.id)}" style="cursor:pointer;"` : ''}>`;
    if (outSelected) svg += `<rect x="${x - 28}" y="${yOut - 24}" width="118" height="48" rx="7" class="ctrl-selected-ring"/>`;
    if (isEdit) svg += `<rect x="${x - 24}" y="${yOut - 20}" width="108" height="40" rx="6" fill="transparent"/>`;

    if (out.kind === 'lamp') {
      if (rr.energized) svg += `<circle cx="${x}" cy="${yOut}" r="24" fill="${out.color || '#16a34a'}" opacity="0.22"/>`;
      svg += `<circle cx="${x}" cy="${yOut}" r="16" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2.2"/>`;
      svg += `<line x1="${x - 11}" y1="${yOut - 11}" x2="${x + 11}" y2="${yOut + 11}" stroke="${rr.energized ? '#ffffff' : ink}" stroke-width="1.8"/>`;
      svg += `<line x1="${x + 11}" y1="${yOut - 11}" x2="${x - 11}" y2="${yOut + 11}" stroke="${rr.energized ? '#ffffff' : ink}" stroke-width="1.8"/>`;
    } else if (out.kind === 'horn') {
      if (rr.energized) svg += `<circle cx="${x}" cy="${yOut}" r="24" fill="#dc2626" opacity="0.22"/>`;
      svg += `<polygon points="${x - 14},${yOut - 10} ${x + 2},${yOut - 10} ${x + 14},${yOut - 17} ${x + 14},${yOut + 17} ${x + 2},${yOut + 10} ${x - 14},${yOut + 10}" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2"/>`;
    } else if (out.kind === 'counter') {
      // IEC 61131-3 Counter Function Block (CTU / CTD)
      const pv = Math.max(1, Number(out.presetVal) || 5);
      const cv = typeof ctrlSimCounterCV[out.tag] === 'number' ? ctrlSimCounterCV[out.tag] : (out.counterMode === 'CTD' ? pv : 0);
      if (isCounterDone) svg += `<rect x="${x - 28}" y="${yOut - 21}" width="56" height="42" rx="5" fill="${out.color || '#0284c7'}" opacity="0.2"/>`;
      svg += `<rect x="${x - 23}" y="${yOut - 16}" width="46" height="32" rx="2" fill="${isCounterDone ? (out.color || '#0284c7') : '#ffffff'}" stroke="${activeStroke}" stroke-width="2.2"/>`;
      svg += `<text x="${x}" y="${yOut - 4}" text-anchor="middle" font-size="7.5" font-weight="800" font-family="monospace" fill="${isCounterDone ? '#e0f2fe' : '#0284c7'}">${esc(out.counterMode || 'CTU')}</text>`;
      svg += `<text x="${x}" y="${yOut + 9}" text-anchor="middle" font-size="9.5" font-weight="900" font-family="monospace" fill="${isCounterDone ? '#ffffff' : ink}">${cv}/${pv}</text>`;
    } else if (out.kind === 'timer') {
      // IEC Timer Coil (TON / TOF / TP with live countdown)
      if (rr.energized || isTimerDone) svg += `<rect x="${x - 26}" y="${yOut - 20}" width="52" height="40" rx="5" fill="${out.color || '#7c3aed'}" opacity="0.18"/>`;
      svg += `<rect x="${x - 21}" y="${yOut - 15}" width="42" height="30" rx="2" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2.2"/>`;
      svg += `<line x1="${x - 9}" y1="${yOut - 15}" x2="${x - 9}" y2="${yOut + 15}" stroke="${(rr.energized || isTimerDone) ? '#ffffff' : activeStroke}" stroke-width="1.4"/>`;
      svg += `<line x1="${x - 21}" y1="${yOut - 15}" x2="${x - 9}" y2="${yOut + 15}" stroke="${(rr.energized || isTimerDone) ? '#ffffff' : activeStroke}" stroke-width="1.1"/>`;
      svg += `<line x1="${x - 9}" y1="${yOut - 15}" x2="${x - 21}" y2="${yOut + 15}" stroke="${(rr.energized || isTimerDone) ? '#ffffff' : activeStroke}" stroke-width="1.1"/>`;
      const tTxt = (typeof timerRem === 'number' && timerRem > 0) ? `${timerRem.toFixed(1)}s` : (isTimerDone ? 'ON' : `${out.delaySec || 3}s`);
      svg += `<text x="${x + 6}" y="${yOut + 3.5}" text-anchor="middle" font-size="8.5" font-weight="800" font-family="monospace" fill="${(rr.energized || isTimerDone) ? '#ffffff' : ink}">${tTxt}</text>`;
    } else {
      if (rr.energized) svg += `<rect x="${x - 24}" y="${yOut - 20}" width="48" height="40" rx="5" fill="${out.color || '#2563eb'}" opacity="0.18"/>`;
      svg += `<rect x="${x - 19}" y="${yOut - 15}" width="38" height="30" rx="2" fill="${activeFill}" stroke="${activeStroke}" stroke-width="2.2"/>`;
      if (rr.energized) svg += `<text x="${x}" y="${yOut + 4}" text-anchor="middle" font-size="9.5" font-weight="800" font-family="monospace" fill="#ffffff">ON</text>`;
    }

    svg += `<text x="${x + 7}" y="${yOut - 19}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(out.termIn || 'A1')}</text>`;
    svg += `<text x="${x + 7}" y="${yOut + 28}" text-anchor="start" font-size="9" font-family="monospace" fill="${muted}">${esc(out.termOut || 'A2')}</text>`;
    svg += `<text x="${x + 26}" y="${yOut - 2}" text-anchor="start" font-size="11.5" font-weight="800" font-family="monospace" fill="${(rr.energized || isTimerDone || isCounterDone) ? (out.color || '#2563eb') : ink}">${esc(out.tag)}</text>`;
    svg += ctrlHeText(x + 26, yOut + 11, 'right-of', `font-size="9.5" fill="${muted}"`, out.label || '');
    svg += `</g>`;

    svg += ctrlHeText(x, yN + 20, 'center', `font-size="10.5" font-weight="700" fill="${ink}"`, rung.title || '');
    const refs = xref[out.tag];
    if (refs && refs.length) {
      svg += `<text x="${x}" y="${yN + 35}" text-anchor="middle" font-size="9" font-family="monospace" fill="#2563eb">${esc(refs.join(' | '))}</text>`;
    }
  });

  if (!rungs.length) {
    svg += `<rect class="ctrl-rung-drop" data-rung-drop="0" x="${railLeft + 24}" y="${yL1 + 16}" width="${W - railLeft - 80}" height="${yN - yL1 - 32}" rx="12"/>`;
    svg += ctrlHeText((railLeft + W) / 2, (yL1 + yN) / 2 - 12, 'center', `font-size="16" font-weight="800" fill="#64748b"`, 'דף פיקוד ריק');
    svg += ctrlHeText((railLeft + W) / 2, (yL1 + yN) / 2 + 14, 'center', `font-size="12" fill="#94a3b8"`, 'לחץ על "+ מגען", "+ טיימר", "+ נורית" או "+ צופר" למעלה, או לחץ/גרור רכיב מהפאנל הימני');
  }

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

  svg += `<rect x="24" y="${H - 50}" width="${W - 48}" height="28" rx="4" fill="#f8fafc" stroke="${border}" stroke-width="1"/>`;
  svg += ctrlHeText(W - 36, H - 32, 'left-of', `font-size="10.5" font-weight="700" fill="${ink}"`, `פרויקט: ${state.meta.projectName || 'פרויקט'} • ${state.meta.panelName || 'לוח ראשי'} • פיקוד IEC 60617`);
  svg += `<text x="36" y="${H - 32}" text-anchor="start" font-size="9.5" font-family="monospace" fill="${muted}">${esc(state.meta.date || '')} • Azikr CAD</text>`;
  svg += `</svg>`;
  return svg;
}

function nextControlTag(scheme, prefix) {
  const used = new Set();
  (scheme.rungs || []).forEach(r => {
    if (r.output && r.output.tag) used.add(String(r.output.tag).trim().toUpperCase());
    (r.contacts || []).forEach(c => {
      if (c.tag) used.add(String(c.tag).trim().toUpperCase());
      getAllParallelContacts(c).forEach(p => { if (p.tag) used.add(String(p.tag).trim().toUpperCase()); });
    });
  });
  for (let n = 1; n < 99; n++) {
    const candidate = `${prefix}${n}`;
    if (!used.has(candidate.toUpperCase())) return candidate;
  }
  return `${prefix}${Date.now() % 100}`;
}

function getAvailableTagsByKind(scheme, kinds, fallback) {
  const tags = [];
  (scheme.rungs || []).forEach(r => {
    if (r.output && kinds.includes(r.output.kind) && r.output.tag && !tags.includes(r.output.tag)) tags.push(r.output.tag);
    (r.contacts || []).forEach(c => {
      if (kinds.includes(c.kind) && c.tag && !tags.includes(c.tag)) tags.push(c.tag);
      getAllParallelContacts(c).forEach(p => {
        if (kinds.includes(p.kind) && p.tag && !tags.includes(p.tag)) tags.push(p.tag);
      });
    });
  });
  return tags.length ? tags : [fallback];
}

function findContactRefById(scheme, cid) {
  for (let ri = 0; ri < (scheme.rungs || []).length; ri++) {
    const list = scheme.rungs[ri].contacts || [];
    for (let ci = 0; ci < list.length; ci++) {
      if (list[ci].id === cid) return { rungIdx: ri, contactIdx: ci, isParallel: false, chainIdx: -1, posInChain: -1, contact: list[ci], parent: null };
      const chains = getParallelChains(list[ci]);
      for (let chi = 0; chi < chains.length; chi++) {
        const pi = chains[chi].findIndex(p => p.id === cid);
        if (pi >= 0) return { rungIdx: ri, contactIdx: ci, isParallel: true, chainIdx: chi, posInChain: pi, contact: chains[chi][pi], parent: list[ci] };
      }
    }
  }
  return null;
}

function makeNewContactFromDef(scheme, def) {
  const coils = getAvailableTagsByKind(scheme, ['coil'], '-K1');
  const timers = getAvailableTagsByKind(scheme, ['timer'], '-KT1');
  const counters = getAvailableTagsByKind(scheme, ['counter'], '-KC1');
  const overloads = getAvailableTagsByKind(scheme, ['overload_nc'], '-F2');
  const newContact = {
    id: uid('cc'),
    tag: def.isAux ? coils[0] : (def.isTimerAux ? timers[0] : (def.isCounterAux ? counters[0] : (def.isOverloadNo ? overloads[0] : nextControlTag(scheme, def.prefix)))),
    label: def.name.replace(/\s*\([^)]*\)\s*/g, '').trim(),
    kind: def.kind,
    termIn: def.termIn,
    termOut: def.termOut
  };
  if (def.isAux) newContact.coilRef = coils[0];
  else if (def.isTimerAux) newContact.coilRef = timers[0];
  else if (def.isCounterAux) newContact.coilRef = counters[0];
  else if (def.isOverloadNo) newContact.linkTag = overloads[0];
  else {
    newContact.state = Boolean(def.defState);
    if (def.hoaPos) newContact.hoaPos = def.hoaPos;
  }
  return newContact;
}

function addControlComponent(compKind, rungIdxOverride, placementOverride, parContactIdOverride, seriesPosOverride) {
  const scheme = ensureControlScheme();
  const def = CTRL_COMPONENTS.find(c => c.kind === compKind) || CTRL_COMPONENTS[0];
  const placement = placementOverride || ctrlEditor.placement || 'series';
  const newContact = makeNewContactFromDef(scheme, def);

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
      const chains = getParallelChains(anchor);
      anchor.parallels = chains;
      anchor.parallels.push([newContact]);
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
  if (ctrlEditor.mode === 'edit') {
    ctrlEditor.selectedCid = newContact.id;
    ctrlEditor.selectedRungOutId = null;
  }
  renderControlView();
  showToast(`+ נוסף ${newContact.tag} (${newContact.label}) לענף .${rIdx + 1} (${modeLabel})`);
}

// Nested Series-in-Parallel: append a contact in series INSIDE an existing parallel branch!
function addNestedSeriesInParallel(parentCid, chainIdx, compKind) {
  const scheme = ensureControlScheme();
  const ref = findContactRefById(scheme, parentCid);
  if (!ref) return;
  const anchor = ref.isParallel ? ref.parent : ref.contact;
  const chains = getParallelChains(anchor);
  const cIdx = (typeof chainIdx === 'number' && chainIdx >= 0 && chainIdx < chains.length) ? chainIdx : (chains.length - 1);
  if (cIdx < 0) return;
  const def = CTRL_COMPONENTS.find(c => c.kind === compKind) || CTRL_COMPONENTS[3]; // sw_no default
  const newContact = makeNewContactFromDef(scheme, def);
  commitChange(() => {
    chains[cIdx].push(newContact);
    anchor.parallels = chains;
  });
  ctrlEditor.selectedCid = newContact.id;
  ctrlEditor.selectedRungOutId = null;
  renderControlView();
  showToast(`+ נוסף ${newContact.tag} בטור בתוך הענף המקביל!`);
}

function deleteControlContact(cid) {
  const scheme = ensureControlScheme();
  const ref = findContactRefById(scheme, cid);
  if (!ref) return;
  commitChange(() => {
    const rung = scheme.rungs[ref.rungIdx];
    if (ref.isParallel) {
      const chains = getParallelChains(ref.parent);
      if (chains[ref.chainIdx]) {
        chains[ref.chainIdx].splice(ref.posInChain, 1);
        if (!chains[ref.chainIdx].length) chains.splice(ref.chainIdx, 1);
      }
      if (chains.length) ref.parent.parallels = chains;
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
  if (!ref) return;
  const list = ref.isParallel ? getParallelChains(ref.parent)[ref.chainIdx] : scheme.rungs[ref.rungIdx].contacts;
  const idx = ref.isParallel ? ref.posInChain : ref.contactIdx;
  const nextIdx = idx + delta;
  if (!list || nextIdx < 0 || nextIdx >= list.length) return;
  commitChange(() => {
    const [item] = list.splice(idx, 1);
    list.splice(nextIdx, 0, item);
  });
  renderControlView();
}

function setControlMode(mode) {
  ctrlEditor.mode = mode === 'edit' ? 'edit' : 'sim';
  if (ctrlEditor.mode === 'sim') {
    ctrlEditor.selectedCid = null;
    ctrlEditor.selectedRungOutId = null;
  }
  const btnSim = document.getElementById('btn-ctrl-mode-sim');
  const btnEdit = document.getElementById('btn-ctrl-mode-edit');
  if (btnSim) btnSim.classList.toggle('is-active', ctrlEditor.mode === 'sim');
  if (btnEdit) btnEdit.classList.toggle('is-active', ctrlEditor.mode === 'edit');
  renderControlView();
  showToast(ctrlEditor.mode === 'edit' ? '✏️ מצב עריכה — לחץ על כל מגע או סליל/נורית לעריכה, מחיקה או הוספה בטור במקביל' : '▶ מצב סימולציה — לחץ על לחצנים, בורר או טיימרים לבדיקת זרימת זרם');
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

  const serSel = document.getElementById('inp-ctrl-ser-pos');
  if (serSel) {
    const opts = [`<option value="0">בתחילת הענף (מעל הכל)</option>`];
    list.forEach((c, i) => {
      if (i < list.length - 1) opts.push(`<option value="${i + 1}">אחרי ${esc(c.tag)} (${esc(c.label)})</option>`);
    });
    opts.push(`<option value="-1">בסוף הענף${list.length ? ` (אחרי ${esc(list[list.length - 1].tag)})` : ''}</option>`);
    serSel.innerHTML = opts.join('');
    const validVals = opts.map(o => o.match(/value="([^"]+)"/)[1]);
    if (!validVals.includes(String(ctrlEditor.seriesPos))) ctrlEditor.seriesPos = -1;
    serSel.value = String(ctrlEditor.seriesPos);
  }

  const parSel = document.getElementById('inp-ctrl-par-contact');
  if (parSel) {
    if (!list.length) {
      parSel.innerHTML = `<option value="">(אין מגעים בענף — ייווסף בטור)</option>`;
      ctrlEditor.parContactId = '';
    } else {
      parSel.innerHTML = list.map(c => {
        const chains = getParallelChains(c);
        const parNote = chains.length ? ` (+${chains.length} במקביל)` : '';
        return `<option value="${esc(c.id)}">${esc(c.tag)} — ${esc(c.label)}${parNote}</option>`;
      }).join('');
      if (!list.some(c => c.id === ctrlEditor.parContactId)) ctrlEditor.parContactId = list[list.length - 1].id;
      parSel.value = ctrlEditor.parContactId;
    }
  }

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
    listEl.addEventListener('dragend', () => document.documentElement.classList.remove('ctrl-dragging'));
  }

  renderControlEditBox();
}

function renderControlEditBox() {
  const box = document.getElementById('ctrl-edit-box');
  if (!box) return;
  const scheme = ensureControlScheme();

  // Case A: Editing a Rung Output (Coil / Timer / Lamp / Horn)
  if (ctrlEditor.mode === 'edit' && ctrlEditor.selectedRungOutId) {
    const rung = (scheme.rungs || []).find(r => r.id === ctrlEditor.selectedRungOutId);
    if (!rung || !rung.output) { box.classList.add('hidden'); return; }
    const out = rung.output;
    const colors = [
      { v: '#2563eb', n: 'כחול' }, { v: '#16a34a', n: 'ירוק' }, { v: '#dc2626', n: 'אדום' },
      { v: '#ea580c', n: 'כתום' }, { v: '#eab308', n: 'צהוב' }, { v: '#7c3aed', n: 'סגול' }
    ];
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="flex items-center justify-between">
        <strong class="text-[11px] text-[var(--primary)]">✏️ עריכת יציאה ${esc(out.tag)}</strong>
        <button id="btn-ctrl-edit-close" type="button" class="px-1 rounded bg-[var(--secondary)] text-[10px]">✕</button>
      </div>
      <div class="grid grid-cols-2 gap-1">
        <label class="text-[10px] text-[var(--muted-foreground)]">תג IEC<input id="inp-oe-tag" type="text" value="${esc(out.tag)}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]"/></label>
        <label class="text-[10px] text-[var(--muted-foreground)]">סוג<select id="inp-oe-kind" class="w-full px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] text-[11px] text-[var(--foreground)]">
          <option value="coil" ${out.kind === 'coil' ? 'selected' : ''}>מגען (Coil)</option>
          <option value="timer" ${out.kind === 'timer' ? 'selected' : ''}>טיימר (Timer)</option>
          <option value="counter" ${out.kind === 'counter' ? 'selected' : ''}>מונה (Counter)</option>
          <option value="lamp" ${out.kind === 'lamp' ? 'selected' : ''}>נורית (Lamp)</option>
          <option value="horn" ${out.kind === 'horn' ? 'selected' : ''}>צופר (Horn)</option>
        </select></label>
      </div>
      <label class="block text-[10px] text-[var(--muted-foreground)]">תיאור יציאה<input id="inp-oe-label" type="text" value="${esc(out.label || '')}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] text-[11px] text-[var(--foreground)]"/></label>
      <label class="block text-[10px] text-[var(--muted-foreground)]">כותרת ענף<input id="inp-oe-title" type="text" value="${esc(rung.title || '')}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] text-[11px] text-[var(--foreground)]"/></label>
      ${out.kind === 'timer' ? `<div class="grid grid-cols-2 gap-1">
        <label class="text-[10px] text-[var(--muted-foreground)]">השהיה PT (שנ׳)<input id="inp-oe-delay" type="number" min="1" max="60" value="${Number(out.delaySec) || 3}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]"/></label>
        <label class="text-[10px] text-[var(--muted-foreground)]">מצב טיימר<select id="inp-oe-tmode" class="w-full px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono text-[11px] text-[var(--foreground)]">
          <option value="TON" ${(!out.timerMode || out.timerMode === 'TON') ? 'selected' : ''}>TON (השהיית הפעלה)</option>
          <option value="TOF" ${out.timerMode === 'TOF' ? 'selected' : ''}>TOF (השהיית כיבוי)</option>
          <option value="TP" ${out.timerMode === 'TP' ? 'selected' : ''}>TP (פולס קבוע)</option>
        </select></label>
      </div>` : ''}
      ${out.kind === 'counter' ? `<div class="grid grid-cols-2 gap-1">
        <label class="text-[10px] text-[var(--muted-foreground)]">ערך יעד (PV)<input id="inp-oe-pv" type="number" min="1" max="999" value="${Number(out.presetVal) || 3}" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]"/></label>
        <label class="text-[10px] text-[var(--muted-foreground)]">מצב מונה<select id="inp-oe-cmode" class="w-full px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono text-[11px] text-[var(--foreground)]">
          <option value="CTU" ${out.counterMode !== 'CTD' ? 'selected' : ''}>CTU (ספירה עולה)</option>
          <option value="CTD" ${out.counterMode === 'CTD' ? 'selected' : ''}>CTD (ספירה יורדת)</option>
        </select></label>
      </div>
      <button id="btn-oe-creset" type="button" class="w-full py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] text-[10.5px] font-semibold">↺ אפס מונה (${esc(out.tag)})</button>` : ''}
      <div class="flex items-center justify-between gap-1 flex-wrap pt-0.5">
        <div class="flex items-center gap-1 flex-wrap">
          ${colors.map(cl => `<button type="button" data-oe-col="${cl.v}" title="${cl.n}" style="width:18px;height:18px;border-radius:999px;background:${cl.v};border:${out.color === cl.v ? '2px solid #0f172a' : '1px solid #cbd5e1'};"></button>`).join('')}
        </div>
        <button id="btn-oe-del-rung" type="button" class="px-2 py-0.5 rounded border border-[var(--error)] text-[var(--error)] bg-[var(--card)] text-[10.5px] font-bold">🗑️ מחק ענף</button>
      </div>
    `;
    const applyOut = () => {
      out.tag = (document.getElementById('inp-oe-tag').value || '').trim() || out.tag;
      out.kind = document.getElementById('inp-oe-kind').value;
      out.label = (document.getElementById('inp-oe-label').value || '').trim();
      rung.title = (document.getElementById('inp-oe-title').value || '').trim();
      if (out.kind === 'timer') {
        const dEl = document.getElementById('inp-oe-delay');
        const mEl = document.getElementById('inp-oe-tmode');
        if (dEl) out.delaySec = Math.max(1, Math.min(60, Number(dEl.value) || 3));
        if (mEl) out.timerMode = mEl.value;
      }
      if (out.kind === 'counter') {
        const pvEl = document.getElementById('inp-oe-pv');
        const cmEl = document.getElementById('inp-oe-cmode');
        if (pvEl) out.presetVal = Math.max(1, Math.min(999, Math.round(Number(pvEl.value) || 3)));
        if (cmEl) out.counterMode = cmEl.value;
      }
      renderControlView();
    };
    ['inp-oe-tag', 'inp-oe-kind', 'inp-oe-label', 'inp-oe-title', 'inp-oe-delay', 'inp-oe-tmode', 'inp-oe-pv', 'inp-oe-cmode'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', applyOut);
    });
    const btnCReset = document.getElementById('btn-oe-creset');
    if (btnCReset) btnCReset.addEventListener('click', () => resetControlCounter(out.tag));
    const btnDelRung = document.getElementById('btn-oe-del-rung');
    if (btnDelRung) btnDelRung.addEventListener('click', () => deleteControlRung(rung.id));
    box.querySelectorAll('[data-oe-col]').forEach(b => b.addEventListener('click', () => { out.color = b.getAttribute('data-oe-col'); renderControlView(); }));
    const bc = document.getElementById('btn-ctrl-edit-close');
    if (bc) bc.addEventListener('click', () => { ctrlEditor.selectedRungOutId = null; renderControlView(); });
    return;
  }

  // Case B: Editing a Contact
  const ref = ctrlEditor.selectedCid ? findContactRefById(scheme, ctrlEditor.selectedCid) : null;
  if (ctrlEditor.mode !== 'edit' || !ref) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const c = ref.contact;
  const isAux = c.kind === 'aux_no' || c.kind === 'aux_nc';
  const isTimerAux = c.kind === 'timer_aux_no' || c.kind === 'timer_aux_nc';
  const isCounterAux = c.kind === 'counter_aux_no' || c.kind === 'counter_aux_nc';
  const isOvNo = c.kind === 'overload_no';
  const refTags = isAux ? getAvailableTagsByKind(scheme, ['coil'], '-K1')
    : (isTimerAux ? getAvailableTagsByKind(scheme, ['timer'], '-KT1')
    : (isCounterAux ? getAvailableTagsByKind(scheme, ['counter'], '-KC1')
    : (isOvNo ? getAvailableTagsByKind(scheme, ['overload_nc'], '-F2') : [])));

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
    ${refTags.length ? `<label class="block text-[10px] text-[var(--muted-foreground)]">משויך ל-<select id="inp-ce-coil" class="w-full px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] font-mono ltr-num text-[11px] text-[var(--foreground)]">${refTags.map(t => `<option value="${esc(t)}" ${(c.coilRef || c.linkTag || c.tag) === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}
    ${ref.isParallel ? `<div class="pt-0.5 flex gap-1 items-center">
      <select id="inp-ce-nested-kind" class="min-w-0 flex-1 px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] text-[10.5px]">${CTRL_COMPONENTS.map(d => `<option value="${esc(d.kind)}">${d.icon} ${esc(d.name)}</option>`).join('')}</select>
      <button id="btn-ce-add-nested" type="button" class="px-2 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-foreground)] text-[10.5px] font-bold shrink-0">+ בטור כאן</button>
    </div>` : ''}
    <div class="flex items-center gap-1 pt-0.5">
      <button id="btn-ce-up" type="button" class="flex-1 py-1 rounded border border-[var(--border)] bg-[var(--card)] text-[10.5px] font-semibold">↑ למעלה</button>
      <button id="btn-ce-down" type="button" class="flex-1 py-1 rounded border border-[var(--border)] bg-[var(--card)] text-[10.5px] font-semibold">↓ למטה</button>
      <button id="btn-ce-del" type="button" class="flex-1 py-1 rounded border border-[var(--error)] text-[var(--error)] bg-[var(--card)] text-[10.5px] font-bold">🗑️ מחק</button>
    </div>
  `;

  const apply = () => {
    c.tag = (document.getElementById('inp-ce-tag').value || '').trim() || c.tag;
    c.label = (document.getElementById('inp-ce-label').value || '').trim();
    c.termIn = (document.getElementById('inp-ce-tin').value || '').trim();
    c.termOut = (document.getElementById('inp-ce-tout').value || '').trim();
    const coilEl = document.getElementById('inp-ce-coil');
    if (coilEl) {
      if (isOvNo) c.linkTag = coilEl.value;
      else c.coilRef = coilEl.value;
      c.tag = coilEl.value;
    }
    renderControlView();
  };
  ['inp-ce-tag', 'inp-ce-label', 'inp-ce-tin', 'inp-ce-tout', 'inp-ce-coil'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', apply);
  });
  const btnClose = document.getElementById('btn-ctrl-edit-close');
  if (btnClose) btnClose.addEventListener('click', () => { ctrlEditor.selectedCid = null; renderControlView(); });
  const btnNested = document.getElementById('btn-ce-add-nested');
  if (btnNested) btnNested.addEventListener('click', () => {
    const kEl = document.getElementById('inp-ce-nested-kind');
    addNestedSeriesInParallel(c.id, ref.chainIdx, kEl ? kEl.value : 'sw_no');
  });
  const btnUp = document.getElementById('btn-ce-up');
  if (btnUp) btnUp.addEventListener('click', () => moveControlContact(c.id, -1));
  const btnDown = document.getElementById('btn-ce-down');
  if (btnDown) btnDown.addEventListener('click', () => moveControlContact(c.id, 1));
  const btnDel = document.getElementById('btn-ce-del');
  if (btnDel) btnDel.addEventListener('click', () => deleteControlContact(c.id));
}

function resetControlCounter(tag) {
  const scheme = ensureControlScheme();
  const rung = (scheme.rungs || []).find(r => r.output && r.output.tag === tag);
  const mode = (rung && rung.output && rung.output.counterMode === 'CTD') ? 'CTD' : 'CTU';
  const pv = Math.max(1, Number(rung && rung.output && rung.output.presetVal) || 3);
  ctrlSimCounterCV[tag] = mode === 'CTD' ? pv : 0;
  ctrlSimCounterQ[tag] = false;
  ctrlSimCounterPrevIn[tag] = false;
  renderControlView();
  showToast(`↺ מונה ${tag} אופס`);
}

function renderControlView() {
  const host = document.getElementById('control-svg-host');
  if (!host) return;
  const scheme = ensureControlScheme();
  const sim = evaluateControlScheme(scheme);

  // Sync Pro toggle buttons
  const pwrBtn = document.getElementById('btn-ctrl-power');
  if (pwrBtn) pwrBtn.classList.toggle('is-active', Boolean(scheme.showPowerCircuit));
  const wnBtn = document.getElementById('btn-ctrl-wirenums');
  if (wnBtn) wnBtn.classList.toggle('is-active', Boolean(scheme.showWireNums));

  // Render SVG
  host.innerHTML = generateControlSchematicSVG(false);

  host.querySelectorAll('.ctrl-clickable').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const cid = el.getAttribute('data-ctrl-cid');
      const rIdx = Number(el.getAttribute('data-rung-idx'));
      if (!isNaN(rIdx)) ctrlEditor.targetRungIdx = rIdx;
      if (ctrlEditor.mode === 'edit') {
        ctrlEditor.selectedCid = cid;
        ctrlEditor.selectedRungOutId = null;
        const pal = document.getElementById('ctrl-palette');
        if (pal) pal.classList.remove('hidden');
        renderControlView();
      } else {
        toggleControlContactById(cid);
      }
    });
  });

  host.querySelectorAll('.ctrl-out-clickable').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const rid = el.getAttribute('data-ctrl-out-rung');
      const rung = (scheme.rungs || []).find(r => r.id === rid);
      if (ctrlEditor.mode === 'sim' && rung && rung.output && rung.output.kind === 'counter') {
        resetControlCounter(rung.output.tag);
        return;
      }
      ctrlEditor.selectedRungOutId = rid;
      ctrlEditor.selectedCid = null;
      const pal = document.getElementById('ctrl-palette');
      if (pal) pal.classList.remove('hidden');
      renderControlView();
    });
  });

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
      if (kind) { e.preventDefault(); addControlComponent(kind, rIdx); }
    });
  });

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
        addControlComponent(kind, rIdx, 'parallel', slot.getAttribute('data-par-cid') || '');
      } else {
        const insertIdx = Number(slot.getAttribute('data-insert-idx'));
        addControlComponent(kind, rIdx, 'series', '', isNaN(insertIdx) ? -1 : insertIdx);
      }
    });
  });

  // Render interactive control strip
  const bar = document.getElementById('ctrl-sim-buttons');
  if (bar) {
    const btns = [];
    const seenTags = new Set();
    (scheme.rungs || []).forEach(r => {
      (r.contacts || []).forEach(c => {
        const list = [c, ...getAllParallelContacts(c)];
        list.forEach(item => {
          if (isAutoControlledKind(item.kind)) return;
          const norm = String(item.tag || '').trim().toUpperCase();
          if (seenTags.has(norm)) return;
          seenTags.add(norm);
          const on = item.kind === 'selector_hoa' ? (item.hoaPos && item.hoaPos !== '0') : Boolean(item.state);
          const isPb = item.kind === 'pb_no' || item.kind === 'pb_nc';
          const btnStyle = on ? 'background:#16a34a;color:#ffffff;border-color:#15803d;' : 'background:var(--card);color:var(--foreground);border-color:var(--border);';
          const extra = item.kind === 'selector_hoa' ? ` [${item.hoaPos || '0'}]` : '';
          btns.push(`<button type="button" data-ctrl-btn="${esc(item.id)}" style="${btnStyle}" class="px-2 py-0.5 rounded-lg border text-[11px] font-semibold transition-colors">${isPb ? '⏺ ' : (on ? '🟢 ' : '⚪ ')}<span class="font-mono ltr-num">${esc(item.tag)}</span> ${esc(item.label)}${extra}</button>`);
        });
      });
    });
    bar.innerHTML = btns.join('');
    bar.querySelectorAll('[data-ctrl-btn]').forEach(b => {
      b.addEventListener('click', () => toggleControlContactById(b.getAttribute('data-ctrl-btn')));
    });
  }

  // Render live output status badges
  const statusEl = document.getElementById('ctrl-live-status');
  if (statusEl) {
    statusEl.innerHTML = (scheme.rungs || []).map((r, i) => {
      const rr = sim.rungResults[i] || { energized: false };
      const out = r.output || {};
      const isT = out.kind === 'timer';
      const isC = out.kind === 'counter';
      const done = isT ? Boolean(ctrlSimTimerDone[out.tag])
        : (isC ? Boolean(ctrlSimCounterQ[out.tag]) : rr.energized);
      const rem = isT ? ctrlSimTimerRem[out.tag] : undefined;
      const pv = isC ? Math.max(1, Number(out.presetVal) || 3) : 0;
      const cv = isC ? (typeof ctrlSimCounterCV[out.tag] === 'number' ? ctrlSimCounterCV[out.tag] : (out.counterMode === 'CTD' ? pv : 0)) : 0;
      const badgeTxt = isC
        ? `${cv}/${pv} ${done ? 'Q' : ''}`.trim()
        : ((typeof rem === 'number' && rem > 0) ? `${rem.toFixed(1)}s` : (done ? 'ON' : 'OFF'));
      const pillStyle = done
        ? 'background:#16a34a;color:#ffffff;'
        : (isC ? 'background:#0284c7;color:#ffffff;' : ((typeof rem === 'number' && rem > 0) ? 'background:#7c3aed;color:#ffffff;' : 'background:var(--secondary);color:var(--muted-foreground);'));
      return `<div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${done ? (out.color || '#16a34a') : '#94a3b8'};"></span>
          <span class="font-mono font-bold ltr-num">${esc(out.tag || '')}</span>
          <span class="truncate">${esc(out.label || r.title)}</span>
          <span style="${pillStyle}" class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ltr-num">${badgeTxt}</span>
        </div>
        <button type="button" data-ctrl-del-rung="${esc(r.id)}" title="מחק ענף" class="px-1.5 py-0.5 rounded text-[10px] text-[var(--error)] hover:bg-[var(--secondary)]">✕</button>
      </div>`;
    }).join('');
    statusEl.querySelectorAll('[data-ctrl-del-rung]').forEach(b => {
      b.addEventListener('click', () => deleteControlRung(b.getAttribute('data-ctrl-del-rung')));
    });
  }

  renderControlPalette();
  if (typeof refreshPlcCodesysModal === 'function') refreshPlcCodesysModal();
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
  const delTargetBtn = document.getElementById('btn-ctrl-del-target-rung');
  if (delTargetBtn) delTargetBtn.addEventListener('click', () => {
    const sc = ensureControlScheme();
    const r = (sc.rungs || [])[ctrlEditor.targetRungIdx];
    if (r) deleteControlRung(r.id);
    else showToast('אין ענף למחיקה');
  });
  const btnSer = document.getElementById('btn-ctrl-place-series');
  if (btnSer) btnSer.addEventListener('click', () => setControlPlacement('series'));
  const btnPar = document.getElementById('btn-ctrl-place-parallel');
  if (btnPar) btnPar.addEventListener('click', () => setControlPlacement('parallel'));
  const serSel = document.getElementById('inp-ctrl-ser-pos');
  if (serSel) serSel.addEventListener('change', () => { ctrlEditor.seriesPos = Number(serSel.value); });
  const parSel = document.getElementById('inp-ctrl-par-contact');
  if (parSel) parSel.addEventListener('change', () => { ctrlEditor.parContactId = parSel.value; });

  const addCoil = document.getElementById('btn-ctrl-add-coil');
  if (addCoil) addCoil.addEventListener('click', () => addCustomControlRung('coil'));
  const addTimer = document.getElementById('btn-ctrl-add-timer');
  if (addTimer) addTimer.addEventListener('click', () => addCustomControlRung('timer'));
  const addCounter = document.getElementById('btn-ctrl-add-counter');
  if (addCounter) addCounter.addEventListener('click', () => addCustomControlRung('counter'));
  const addLamp = document.getElementById('btn-ctrl-add-lamp');
  if (addLamp) addLamp.addEventListener('click', () => addCustomControlRung('lamp'));
  const addHorn = document.getElementById('btn-ctrl-add-horn');
  if (addHorn) addHorn.addEventListener('click', () => addCustomControlRung('horn'));

  const codesysBtn = document.getElementById('btn-ctrl-codesys');
  if (codesysBtn) codesysBtn.addEventListener('click', () => {
    if (typeof openPlcCodesysModal === 'function') openPlcCodesysModal('watch');
  });

  const pwrBtn = document.getElementById('btn-ctrl-power');
  if (pwrBtn) pwrBtn.addEventListener('click', () => {
    const sc = ensureControlScheme();
    commitChange(() => { sc.showPowerCircuit = !sc.showPowerCircuit; });
    renderControlView();
    showToast(sc.showPowerCircuit ? '⚡ מעגל כוח תלת-פאזי (M 3~) הופעל' : 'מעגל כוח הוסתר');
  });
  const wnBtn = document.getElementById('btn-ctrl-wirenums');
  if (wnBtn) wnBtn.addEventListener('click', () => {
    const sc = ensureControlScheme();
    commitChange(() => { sc.showWireNums = !sc.showWireNums; });
    renderControlView();
  });
  const wiresBtn = document.getElementById('btn-ctrl-wires');
  if (wiresBtn) wiresBtn.addEventListener('click', () => { if (typeof openControlWiresModal === 'function') openControlWiresModal(); });
  const schemesBtn = document.getElementById('btn-ctrl-my-schemes');
  if (schemesBtn) schemesBtn.addEventListener('click', () => { if (typeof openControlSchemesModal === 'function') openControlSchemesModal(); });
  const boqBtn = document.getElementById('btn-ctrl-sync-boq');
  if (boqBtn) boqBtn.addEventListener('click', () => {
    if (typeof setView === 'function') setView('boq');
    showToast('💰 ציוד הפיקוד מסונכרן אוטומטית בכתב הכמויות (קבוצת "ציוד פיקוד IEC")');
  });

  const resetBtn = document.getElementById('btn-ctrl-reset');
  if (resetBtn) resetBtn.addEventListener('click', resetControlSimulation);
  const clearBtn = document.getElementById('btn-ctrl-clear');
  if (clearBtn) clearBtn.addEventListener('click', clearControlScheme);
  const dxfBtn = document.getElementById('btn-ctrl-dxf');
  if (dxfBtn) dxfBtn.addEventListener('click', () => { if (typeof exportActiveViewDXF === 'function') exportActiveViewDXF('control'); });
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
