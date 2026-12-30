// ===================================================================================
// v218 — Manual Clean-Board Wiring ("חיווט ידני מאפס"), Live Electrical Panel
// Simulation, Physical 3D DIN Lever Flip & Animated Current Flow Tracing
// ===================================================================================

const simState = {
  active: false,
  mainOn: true,
  mainRcdOff: false,
  rcdOff: {},
  circOff: {},
  ctrlOff: {},
  useFullLoad: false,
  pickingTrace: false,
  tracedKey: null
};

const wireMode = {
  active: false,
  first: null, // { kind, id, dinKey, side: 'top'|'bot', label }
  style: 'wire' // 'wire' | 'comb'
};

// -----------------------------------------------------------------------------------
// 1. Helpers & Manual Wiring Graph Engine
// -----------------------------------------------------------------------------------

function isManualWiringActive() {
  return Boolean(state && state.meta && state.meta.manualWiring);
}

function getCustomWires() {
  if (!state) return [];
  if (!Array.isArray(state.customWires)) state.customWires = [];
  return state.customWires;
}

function hasMainRcdEnabled() {
  return Boolean(state && state.meta && state.meta.mainRcd && state.meta.mainRcd.enabled);
}

function getAllControlModulesSafe() {
  if (typeof getControlModules === 'function') return getControlModules(state) || [];
  return (state && state.meta && Array.isArray(state.meta.controlModules)) ? state.meta.controlModules : [];
}

function isNodeOwnSwitchOn(dinKey) {
  if (dinKey === 'main') return simState.mainOn;
  if (dinKey === 'main-rcd') return !simState.mainRcdOff;
  if (dinKey.startsWith('rcd:')) return !simState.rcdOff[dinKey.slice(4)];
  if (dinKey.startsWith('cm:')) return !simState.ctrlOff[dinKey.slice(3)];
  if (dinKey.startsWith('c:')) return !simState.circOff[dinKey.slice(2)];
  return true;
}

// BFS over user-drawn customWires starting strictly from -Q0 ('main')
function computeManualGraphState() {
  const wires = getCustomWires();
  const powerTargets = new Set();
  wires.forEach(w => { if (w.kind !== 'control') powerTargets.add(w.toKey); });

  const outEdges = new Map(); // fromKey -> [toKey] (all continuity edges)
  const ctrlGates = new Map(); // targetKey -> [cmKey] (parallel control gates when target already has its own power feed)
  wires.forEach(w => {
    if (w.kind === 'control' && powerTargets.has(w.toKey)) {
      // Target already has a power feed -> this control wire acts as an interlocking gate
      if (!ctrlGates.has(w.toKey)) ctrlGates.set(w.toKey, []);
      ctrlGates.get(w.toKey).push(w.fromKey);
    } else {
      // Direct power feed OR series contactor/relay chain (-Q0 -> -KM1 -> -Q1 / -KM1 -> -KA1)
      if (!outEdges.has(w.fromKey)) outEdges.set(w.fromKey, []);
      outEdges.get(w.fromKey).push(w.toKey);
    }
  });

  // 1. Structural reachability from 'main' (ignoring breaker ON/OFF)
  const wiredNodes = new Set(['main']);
  const parentOf = new Map();
  const q1 = ['main'];
  while (q1.length > 0) {
    const cur = q1.shift();
    (outEdges.get(cur) || []).forEach(nxt => {
      if (!wiredNodes.has(nxt)) {
        wiredNodes.add(nxt);
        parentOf.set(nxt, cur);
        q1.push(nxt);
      }
    });
  }
  // Also mark parallel-gate control targets as wired if their source is wired
  wires.forEach(w => {
    if (wiredNodes.has(w.fromKey)) wiredNodes.add(w.toKey);
  });

  // 2. Live voltage propagation (respecting every breaker/contactor/relay switch)
  const hasUpstreamVoltage = new Set(['main']);
  const energizedNodes = new Set();
  const canPassThrough = (k) => {
    if (!isNodeOwnSwitchOn(k)) return false;
    const gates = ctrlGates.get(k) || [];
    for (const cmKey of gates) {
      if (!isNodeOwnSwitchOn(cmKey)) return false;
    }
    return true;
  };

  if (canPassThrough('main')) {
    energizedNodes.add('main');
    const q2 = ['main'];
    while (q2.length > 0) {
      const cur = q2.shift();
      (outEdges.get(cur) || []).forEach(nxt => {
        hasUpstreamVoltage.add(nxt);
        if (!energizedNodes.has(nxt) && canPassThrough(nxt)) {
          energizedNodes.add(nxt);
          q2.push(nxt);
        }
      });
    }
  }

  return { wiredNodes, parentOf, hasUpstreamVoltage, energizedNodes, ctrlFor: ctrlGates };
}

function getManualChainToMain(targetKey, mg) {
  const chain = [];
  const seen = new Set();
  let cur = targetKey;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    chain.unshift(cur);
    if (cur === 'main') break;
    cur = mg.parentOf.get(cur) || null;
  }
  return chain;
}

// -----------------------------------------------------------------------------------
// 2. Electrical Continuity & Live Current Engine (Auto + Manual)
// -----------------------------------------------------------------------------------

function isSimMainEnergized() {
  return Boolean(simState.mainOn);
}

function isSimMainRcdEnergized() {
  if (isManualWiringActive()) {
    const mg = computeManualGraphState();
    return mg.energizedNodes.has('main-rcd');
  }
  if (!simState.mainOn) return false;
  if (!hasMainRcdEnabled()) return true;
  return !simState.mainRcdOff;
}

function isSimRcdEnergized(rcdId) {
  if (isManualWiringActive()) {
    const mg = computeManualGraphState();
    return mg.energizedNodes.has(`rcd:${rcdId}`);
  }
  if (!isSimMainRcdEnergized()) return false;
  if (!rcdId || rcdId === 'none') return true;
  return !simState.rcdOff[rcdId];
}

function isSimCtrlEnergized(cmId, visited) {
  if (isManualWiringActive()) {
    const mg = computeManualGraphState();
    return mg.energizedNodes.has(`cm:${cmId}`);
  }
  if (!isSimMainRcdEnergized()) return false;
  if (!cmId) return true;
  if (simState.ctrlOff[cmId]) return false;
  const seen = visited || new Set();
  if (seen.has(cmId)) return true;
  seen.add(cmId);
  const upstream = getAllControlModulesSafe().filter(m => m.targetKey === `cm:${cmId}`);
  for (const up of upstream) {
    if (!isSimCtrlEnergized(up.id, seen)) return false;
  }
  return true;
}

function getControllingModulesForTarget(targetKey) {
  if (!targetKey) return [];
  return getAllControlModulesSafe().filter(m => m.targetKey === targetKey);
}

function isSimCircuitEnergized(circ) {
  if (!circ) return false;
  if (isManualWiringActive()) {
    const mg = computeManualGraphState();
    return mg.energizedNodes.has(`c:${circ.id}`);
  }
  if (!isSimMainRcdEnergized()) return false;
  if (circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none') {
    if (simState.rcdOff[circ.rcdGroupId]) return false;
  }
  const ctrls = getControllingModulesForTarget(`c:${circ.id}`);
  for (const cm of ctrls) {
    if (!isSimCtrlEnergized(cm.id)) return false;
  }
  return !simState.circOff[circ.id];
}

function getCircuitDisconnectReason(circ) {
  if (!circ) return '';
  if (isManualWiringActive()) {
    const mg = computeManualGraphState();
    const key = `c:${circ.id}`;
    if (!mg.wiredNodes.has(key)) return 'לא מחווט ללוח';
    const chain = getManualChainToMain(key, mg);
    for (const k of chain) {
      if (!isNodeOwnSwitchOn(k)) return describeNodeByKey('', '', k);
      const ctrls = mg.ctrlFor.get(k) || [];
      for (const cmK of ctrls) {
        if (!isNodeOwnSwitchOn(cmK)) return describeNodeByKey('', '', cmK);
      }
    }
    return '';
  }
  if (!simState.mainOn) return '-Q0 (מפסק ראשי)';
  if (hasMainRcdEnabled() && simState.mainRcdOff) return '-F0 (פחת ראשי)';
  if (circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none' && simState.rcdOff[circ.rcdGroupId]) {
    const idx = (state.rcdGroups || []).findIndex(x => x.id === circ.rcdGroupId);
    const g = (state.rcdGroups || [])[idx];
    return g ? `-F${idx + 1} (${g.name})` : 'פחת קבוצה';
  }
  const ctrls = getControllingModulesForTarget(`c:${circ.id}`);
  for (const cm of ctrls) {
    if (!isSimCtrlEnergized(cm.id)) return cm.label || 'מודול פיקוד';
  }
  if (simState.circOff[circ.id]) return circ.name || 'מא״ז כבוי';
  return '';
}

function getCircuitLiveAmps(c) {
  if (!c || !isSimCircuitEnergized(c)) return 0;
  const df = simState.useFullLoad ? 1.0 : (Number(state.meta.diversityFactor) || 0.7);
  const cosPhi = 0.95;
  const effKw = Math.max(0, Number(c.kw) || 0) * df;
  if (effKw <= 0) return 0;
  if (c.poles === '3P' || c.poles === '4P' || c.phase === '3~') {
    return (effKw * 1000) / (Math.sqrt(3) * 400 * cosPhi);
  }
  return (effKw * 1000) / (230 * cosPhi);
}

function getRcdLiveAmps(rcdId) {
  if (!isSimRcdEnergized(rcdId)) return 0;
  const is3P = state.meta.systemType === '3P';
  const ph = { L1: 0, L2: 0, L3: 0 };
  const manual = isManualWiringActive();
  const mg = manual ? computeManualGraphState() : null;
  const rcdKey = `rcd:${rcdId}`;

  (state.circuits || []).forEach(c => {
    if (manual) {
      const chain = getManualChainToMain(`c:${c.id}`, mg);
      if (!chain.includes(rcdKey)) return;
    } else {
      if (c.device === 'RCBO' || c.rcdGroupId !== rcdId) return;
    }
    const a = getCircuitLiveAmps(c);
    if (a <= 0) return;
    if (c.poles === '3P' || c.poles === '4P' || c.phase === '3~') {
      ph.L1 += a; ph.L2 += a; ph.L3 += a;
    } else {
      const p = (is3P && (c.phase === 'L2' || c.phase === 'L3')) ? c.phase : 'L1';
      ph[p] += a;
    }
  });
  return is3P ? Math.max(ph.L1, ph.L2, ph.L3) : ph.L1;
}

function computeSimulationMetrics() {
  const is3P = state.meta.systemType === '3P';
  const df = simState.useFullLoad ? 1.0 : (Number(state.meta.diversityFactor) || 0.7);
  const cosPhi = 0.95;
  const phaseAmps = { L1: 0, L2: 0, L3: 0 };
  let liveKw = 0;
  let activeCount = 0;
  const totalCount = (state.circuits || []).length;

  (state.circuits || []).forEach(c => {
    if (!isSimCircuitEnergized(c)) return;
    activeCount += 1;
    const kw = Math.max(0, Number(c.kw) || 0);
    liveKw += kw;
    const effKw = kw * df;
    if (c.poles === '3P' || c.poles === '4P' || c.phase === '3~') {
      const a = (effKw * 1000) / (Math.sqrt(3) * 400 * cosPhi);
      phaseAmps.L1 += a;
      phaseAmps.L2 += a;
      phaseAmps.L3 += a;
    } else {
      const a = (effKw * 1000) / (230 * cosPhi);
      const ph = (is3P && (c.phase === 'L2' || c.phase === 'L3')) ? c.phase : 'L1';
      phaseAmps[ph] += a;
    }
  });

  const maxPhaseA = is3P ? Math.max(phaseAmps.L1, phaseAmps.L2, phaseAmps.L3) : phaseAmps.L1;
  const avgPhaseA = is3P ? (phaseAmps.L1 + phaseAmps.L2 + phaseAmps.L3) / 3 : phaseAmps.L1;
  const imbalancePct = (is3P && avgPhaseA > 0.1) ? ((maxPhaseA - avgPhaseA) / avgPhaseA) * 100 : 0;
  const mainRatedA = Number(state.meta.mainBreaker && state.meta.mainBreaker.amps) || 40;
  const overload = simState.mainOn && maxPhaseA > mainRatedA;
  const trippedRcds = Object.keys(simState.rcdOff).filter(k => simState.rcdOff[k]).length + (simState.mainRcdOff ? 1 : 0);

  return {
    is3P, df, liveKw, activeCount, totalCount,
    phaseAmps, maxPhaseA, imbalancePct, mainRatedA, overload, trippedRcds
  };
}

// -----------------------------------------------------------------------------------
// 3. Manual Clean-Board Wiring + Auto Re-Assign Mode ("חיווט ידני מאפס")
// -----------------------------------------------------------------------------------

function describeNodeByKey(kind, id, dinKey) {
  if (dinKey === 'main' || (kind === 'panel' && !dinKey)) return '-Q0 (מפסק ראשי)';
  if (dinKey === 'main-rcd') return '-F0 (פחת ראשי)';
  if (dinKey && dinKey.startsWith('rcd:')) {
    const rId = dinKey.slice(4);
    const idx = (state.rcdGroups || []).findIndex(x => x.id === rId);
    const g = (state.rcdGroups || [])[idx];
    return g ? `-F${idx + 1} (${g.name})` : 'פחת';
  }
  if (dinKey && dinKey.startsWith('c:')) {
    const cId = dinKey.slice(2);
    const idx = (state.circuits || []).findIndex(x => x.id === cId);
    const c = (state.circuits || [])[idx];
    return c ? `-Q${idx + 1} (${c.name})` : 'מא״ז';
  }
  if (dinKey && dinKey.startsWith('cm:')) {
    const cmId = dinKey.slice(3);
    const cm = getAllControlModulesSafe().find(x => x.id === cmId);
    return cm ? (cm.label || 'מודול פיקוד') : 'מודול פיקוד';
  }
  if (dinKey && dinKey.startsWith('db:')) return '-XD1 (בלוק חלוקה)';
  if (dinKey === 'spd') return '-FA1 (SPD)';
  if (dinKey === 'meter') return 'מונה חשמל';
  if (dinKey === 'phase-relay') return 'ממסר פאזות';
  return dinKey || id || kind;
}

function isWireSelectableNode(dinKey) {
  if (!dinKey) return false;
  if (dinKey === 'main' || dinKey === 'main-rcd') return true;
  if (dinKey.startsWith('rcd:') || dinKey.startsWith('c:') || dinKey.startsWith('cm:') || dinKey.startsWith('db:')) return true;
  return false;
}

function hasCustomWireCycle(fromKey, toKey) {
  if (fromKey === toKey) return true;
  const wires = getCustomWires();
  const visited = new Set([fromKey]);
  const stack = [toKey];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (cur === fromKey) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    wires.forEach(w => {
      if (w.fromKey === cur) stack.push(w.toKey);
    });
  }
  return false;
}

function canManualWireFromTo(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return false;
  if (toKey === 'main') return false; // Nothing feeds -Q0 from inside the board
  if (hasCustomWireCycle(fromKey, toKey)) return false;

  // Control module can wire to any circuit or another control module
  if (fromKey.startsWith('cm:')) {
    return toKey.startsWith('c:') || toKey.startsWith('cm:');
  }

  // Circuits (-Q#) are final outgoing loads (they don't feed other breakers)
  if (fromKey.startsWith('c:')) return false;

  // Power feeders: main (-Q0), main-rcd (-F0), distblock (-XD), group rcd (-F1..)
  if (fromKey === 'main') {
    return toKey === 'main-rcd' || toKey.startsWith('db:') || toKey.startsWith('rcd:') || toKey.startsWith('c:') || toKey.startsWith('cm:');
  }
  if (fromKey === 'main-rcd') {
    return toKey.startsWith('db:') || toKey.startsWith('rcd:') || toKey.startsWith('c:') || toKey.startsWith('cm:');
  }
  if (fromKey.startsWith('db:')) {
    return toKey.startsWith('rcd:') || toKey.startsWith('c:') || toKey.startsWith('cm:');
  }
  if (fromKey.startsWith('rcd:')) {
    if (toKey.startsWith('c:')) {
      const c = (state.circuits || []).find(x => x.id === toKey.slice(2));
      const rcd = (state.rcdGroups || []).find(x => x.id === fromKey.slice(4));
      if (!c || !rcd) return false;
      if (c.device === 'RCBO') return false;
      const is3PCirc = c.poles === '3P' || c.poles === '4P' || c.phase === '3~';
      const is2PRcd = rcd.poles === '2P' || rcd.poles === 2;
      if (is3PCirc && is2PRcd) return false;
      return true;
    }
    return toKey.startsWith('db:') || toKey.startsWith('cm:');
  }
  return false;
}

function setManualWiringMode(enable, clearExisting) {
  const next = Boolean(enable);
  if (typeof commitChange === 'function') {
    commitChange(() => {
      state.meta.manualWiring = next;
      if (clearExisting || !Array.isArray(state.customWires)) {
        state.customWires = [];
      }
    });
  } else {
    state.meta.manualWiring = next;
    if (clearExisting || !Array.isArray(state.customWires)) state.customWires = [];
  }
  wireMode.first = null;
  syncWireModeUI();
  if (simState.active) syncSimulationUI();
}

function setWireMode(on) {
  const next = Boolean(on);
  if (next && simState.active) {
    simState.active = false;
    simState.pickingTrace = false;
    simState.tracedKey = null;
    document.documentElement.classList.remove('sim-mode');
    syncSimulationUI();
  }
  wireMode.active = next;
  wireMode.first = null;
  document.documentElement.classList.toggle('wire-mode', wireMode.active);

  if (wireMode.active) {
    if (typeof closeInspector === 'function') closeInspector();
    // Entering Wire Mode activates Clean-Board Manual Wiring automatically!
    if (!isManualWiringActive()) {
      setManualWiringMode(true, false);
      showToast('🔌 מצב חיווט ידני מאפס — הלוח נקי מחוטים! התחל בלחיצה על -Q0 ואז על הרכיב הבא');
    } else {
      showToast('🔌 מצב חיווט ידני פעיל — לחץ על מקור (כגון -Q0 / -XD1 / -F1) ואז על רכיב ירוק לחיבור');
    }
  } else {
    showToast('מצב חיווט נסגר — החיווט שלך נשמר ופעיל גם בסימולציה!');
  }
  syncWireModeUI();
}

function toggleWireMode() {
  setWireMode(!wireMode.active);
}

function undoLastCustomWire() {
  const wires = getCustomWires();
  if (wires.length === 0) return;
  if (typeof commitChange === 'function') {
    commitChange(() => { state.customWires.pop(); });
  } else {
    state.customWires.pop();
  }
  showToast('↩ החיבור האחרון בוטל');
  syncWireModeUI();
}

function clearAllCustomWires() {
  if (typeof commitChange === 'function') {
    commitChange(() => {
      state.meta.manualWiring = true;
      state.customWires = [];
    });
  } else {
    state.meta.manualWiring = true;
    state.customWires = [];
  }
  wireMode.first = null;
  showToast('🧹 כל החוטים נוקו — הלוח מוכן לחיווט מחדש מ--Q0');
  syncWireModeUI();
}

function handleCustomWireClick(wireId) {
  if (!wireMode.active || !isManualWiringActive()) return;
  const wires = getCustomWires();
  const idx = wires.findIndex(w => w.id === wireId);
  if (idx < 0) return;
  const w = wires[idx];
  if (typeof commitChange === 'function') {
    commitChange(() => { state.customWires.splice(idx, 1); });
  } else {
    state.customWires.splice(idx, 1);
  }
  showToast(`🗑 החוט ${describeNodeByKey('', '', w.fromKey)} → ${describeNodeByKey('', '', w.toKey)} הוסר`);
  syncWireModeUI();
}

function setWireStyle(nextStyle) {
  wireMode.style = nextStyle === 'comb' ? 'comb' : 'wire';
  if (wireMode.style === 'comb' && wireMode.first) {
    wireMode.first.side = 'bot';
  }
  showToast(wireMode.style === 'comb'
    ? '⚡ מצב פס גישור (Comb ▼) — לחץ ▼ של הפחת ואז ▼ של המא״זים באותה שורה'
    : '🔌 מצב חוטים בתעלה — לחץ ▲ (למעלה) או ▼ (למטה) בכל רכיב');
  syncWireModeUI();
}

function renderWireModeHud() {
  const hud = document.getElementById('wire-hud-bar');
  if (!hud) return;
  if (!wireMode.active) {
    hud.classList.add('hidden');
    return;
  }
  hud.classList.remove('hidden');
  const manual = isManualWiringActive();
  const wires = getCustomWires();
  const badgeEl = document.getElementById('wire-hud-badge');
  const msgEl = document.getElementById('wire-hud-msg');
  const undoBtn = document.getElementById('btn-wire-undo');
  const clearBtn = document.getElementById('btn-wire-clear-all');
  const toggleAutoBtn = document.getElementById('btn-wire-toggle-auto');
  const cancelBtn = document.getElementById('btn-wire-cancel-src');
  const cableBtn = document.getElementById('btn-wire-style-cable');
  const combBtn = document.getElementById('btn-wire-style-comb');

  if (badgeEl) {
    badgeEl.textContent = manual ? `🔌 חיווט ידני (${wires.length})` : '⚡ חיווט אוטומטי';
    badgeEl.style.background = manual ? '#7c3aed' : '#0284c7';
  }
  if (cableBtn) {
    cableBtn.classList.toggle('hidden', !manual);
    cableBtn.classList.toggle('is-active', wireMode.style === 'wire');
  }
  if (combBtn) {
    combBtn.classList.toggle('hidden', !manual);
    combBtn.classList.toggle('is-active', wireMode.style === 'comb');
  }
  if (undoBtn) undoBtn.classList.toggle('hidden', !manual || wires.length === 0);
  if (clearBtn) clearBtn.classList.toggle('hidden', !manual || wires.length === 0);
  if (toggleAutoBtn) {
    toggleAutoBtn.textContent = manual ? '⚡ חזור לחיווט אוטומטי' : '🧹 חיווט ידני מאפס';
  }
  if (cancelBtn) cancelBtn.classList.toggle('hidden', !wireMode.first);

  if (msgEl) {
    if (!manual) {
      msgEl.textContent = 'מצב אוטומטי — לחץ "🧹 חיווט ידני מאפס" כדי לנקות חוטים ולחווט בעצמך מ--Q0';
    } else if (wireMode.first) {
      const sHeb = wireMode.first.side === 'top' ? '▲ למעלה' : '▼ למטה';
      const styleHeb = wireMode.style === 'comb' ? ' (פס גישור ▼)' : '';
      msgEl.innerHTML = `מקור: <strong style="color:#6d28d9;">${wireMode.first.label} [${sHeb}]</strong>${styleHeb} ← לחץ על <strong>▲</strong> או <strong>▼</strong> ברכיב היעד`;
    } else if (wires.length === 0) {
      msgEl.innerHTML = 'שלב 1: לחץ על <strong>▲ למעלה</strong> או <strong>▼ למטה</strong> של <strong style="color:#6d28d9;">-Q0 (מפסק ראשי)</strong>';
    } else {
      msgEl.textContent = wireMode.style === 'comb'
        ? 'מצב פס גישור: לחץ ▼ של הפחת ← ואז ▼ של המא״זים באותה שורה (לחיצה על פס מוחקת)'
        : 'בחר ▲ (למעלה) או ▼ (למטה) ברכיב מקור ← ואז ▲ או ▼ ברכיב יעד (לחיצה על חוט מוחקת)';
    }
  }
}

function addWirePortStrips(groupEl, kind, id, effKey, wires) {
  try {
    const bb = groupEl.getBBox();
    if (!bb || bb.width <= 0 || bb.height <= 0) return;
    const ns = 'http://www.w3.org/2000/svg';
    const isSrcMod = Boolean(wireMode.first && wireMode.first.dinKey === effKey);
    const isValidTgt = Boolean(wireMode.first && !isSrcMod && canManualWireFromTo(wireMode.first.dinKey, effKey));
    const isStartHint = !wireMode.first && wires.length === 0 && effKey === 'main';
    const isCombMode = wireMode.style === 'comb';

    ['top', 'bot'].forEach(side => {
      const isPickedPort = isSrcMod && wireMode.first.side === side;
      const stripH = 14;
      const stripW = Math.max(24, bb.width - 6);
      const sx = bb.x + (bb.width - stripW) / 2;
      const sy = side === 'top' ? (bb.y + 1.5) : (bb.y + bb.height - stripH - 1.5);

      let fill = '#0284c7';
      if (isPickedPort) fill = '#7c3aed';
      else if (isStartHint && side === 'top') fill = '#7c3aed';
      else if (isCombMode && side === 'bot') fill = '#d97706';
      else if (isValidTgt) fill = '#059669';
      else if (wireMode.first && !isSrcMod && !isValidTgt) fill = '#64748b';

      const pg = document.createElementNS(ns, 'g');
      pg.setAttribute('class', 'wire-port-strip');
      pg.setAttribute('data-port-key', effKey);
      pg.setAttribute('data-port-side', side);

      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', sx);
      rect.setAttribute('y', sy);
      rect.setAttribute('width', stripW);
      rect.setAttribute('height', stripH);
      rect.setAttribute('rx', '3');
      rect.setAttribute('fill', fill);
      rect.setAttribute('fill-opacity', isPickedPort || isValidTgt || (isCombMode && side === 'bot') ? '0.96' : '0.84');
      rect.setAttribute('stroke', '#ffffff');
      rect.setAttribute('stroke-width', isPickedPort ? '1.6' : '0.9');

      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', sx + stripW / 2);
      txt.setAttribute('y', sy + 10.2);
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', stripW >= 54 ? '8.2' : '8.5');
      txt.setAttribute('font-weight', '800');
      txt.setAttribute('fill', '#ffffff');
      if (stripW >= 58) {
        txt.textContent = side === 'top'
          ? (isPickedPort ? '▲ מקור' : '▲ למעלה')
          : (isPickedPort ? '▼ מקור' : (isCombMode ? '▼ גישור' : '▼ למטה'));
      } else {
        txt.textContent = side === 'top' ? '▲' : '▼';
      }

      pg.appendChild(rect);
      pg.appendChild(txt);
      pg.addEventListener('click', (e) => {
        e.stopPropagation();
        handleWirePortClick(kind, id, effKey, side);
      });
      groupEl.appendChild(pg);
    });
  } catch (e) { /* ignore hidden SVG */ }
}

function applyWireModeHighlights(hostSelector) {
  const svg = document.querySelector(`${hostSelector} svg`);
  if (!svg) return;
  svg.querySelectorAll('.wire-badge, .wire-port-strip').forEach(el => el.remove());
  svg.querySelectorAll('.wire-src-selected, .wire-target-valid, .wire-target-dim').forEach(el => {
    el.classList.remove('wire-src-selected', 'wire-target-valid', 'wire-target-dim');
  });
  if (!wireMode.active || !isManualWiringActive()) return;

  const wires = getCustomWires();
  const seenKeys = new Set();
  const srcKey = wireMode.first ? wireMode.first.dinKey : null;

  svg.querySelectorAll('.svg-clickable').forEach(el => {
    const dk = el.getAttribute('data-din-key') || '';
    const k = el.getAttribute('data-kind') || '';
    const i = el.getAttribute('data-id') || '';
    const effKey = dk || (k === 'panel' ? 'main' : (k === 'rcd' ? `rcd:${i}` : `c:${i}`));
    const isFirstEl = !seenKeys.has(effKey);
    seenKeys.add(effKey);

    if (!isWireSelectableNode(effKey)) return;

    if (srcKey) {
      if (effKey === srcKey) el.classList.add('wire-src-selected');
      else if (canManualWireFromTo(srcKey, effKey)) el.classList.add('wire-target-valid');
      else el.classList.add('wire-target-dim');
    } else if (wires.length === 0 && effKey === 'main') {
      el.classList.add('wire-target-valid');
    }

    // Add interactive ▲ (top) and ▼ (bottom) terminal strips on the DIN breaker body (first element per key)
    if (isFirstEl && hostSelector === '#panel-din-svg-host') {
      addWirePortStrips(el, k, i, effKey, wires);
    }
  });
}

function syncWireModeUI() {
  ['btn-sld-wire-mode', 'btn-panel-wire-mode'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle('is-active', wireMode.active);
  });
  renderWireModeHud();
  applyWireModeHighlights('#svg-host');
  applyWireModeHighlights('#panel-din-svg-host');
}

function handleWirePortClick(kind, id, dinKey, side) {
  if (!wireMode.active) return false;
  if (!isManualWiringActive()) setManualWiringMode(true, false);
  const effKey = dinKey || (kind === 'panel' ? 'main' : (kind === 'rcd' ? `rcd:${id}` : `c:${id}`));
  const label = describeNodeByKey(kind, id, effKey);
  const chosenSide = (side === 'bot') ? 'bot' : 'top';
  const sideHeb = chosenSide === 'top' ? '▲ למעלה' : '▼ למטה';

  // Step 1: Select Source + Side (▲ or ▼)
  if (!wireMode.first) {
    if (!isWireSelectableNode(effKey)) {
      showToast('⚠ בחר רכיב מקור לחיווט: מפסק ראשי (-Q0), פחת (-F0 / -F1..), בלוק חלוקה (-XD1) או פיקוד');
      return true;
    }
    if (effKey.startsWith('c:')) {
      showToast('ℹ מא״ז הוא צרכן קצה — בחר קודם את צד היציאה (▲/▼) של המזין (-Q0 / -F0 / -XD1 / -F1..) ואז את המא״ז');
      return true;
    }
    wireMode.first = { kind, id, dinKey: effKey, side: chosenSide, label };
    showToast(`🔌 מקור: ${label} [${sideHeb}] — כעת לחץ ▲ או ▼ ברכיב היעד`);
    syncWireModeUI();
    return true;
  }

  // Clicking same module: if same side -> clear; if opposite side -> switch side!
  if (wireMode.first.dinKey === effKey) {
    if (wireMode.first.side === chosenSide) {
      wireMode.first = null;
      showToast('בחירת המקור נוקתה');
    } else {
      wireMode.first.side = chosenSide;
      showToast(`🔌 צד היציאה ב-${label} הוחלף ל-[${sideHeb}]`);
    }
    syncWireModeUI();
    return true;
  }

  const fromKey = wireMode.first.dinKey;
  const fromSide = wireMode.first.side;
  const toKey = effKey;
  const toSide = chosenSide;
  const wires = getCustomWires();

  // If exact wire already exists, toggle/remove it!
  const existingIdx = wires.findIndex(w => w.fromKey === fromKey && w.toKey === toKey);
  if (existingIdx >= 0) {
    if (typeof commitChange === 'function') {
      commitChange(() => { state.customWires.splice(existingIdx, 1); });
    } else {
      state.customWires.splice(existingIdx, 1);
    }
    showToast(`🗑 חיבור הוסר: ${wireMode.first.label} → ${label}`);
    syncWireModeUI();
    return true;
  }

  if (!canManualWireFromTo(fromKey, toKey)) {
    if (fromKey.startsWith('rcd:') && toKey.startsWith('c:')) {
      const c = (state.circuits || []).find(x => x.id === toKey.slice(2));
      const rcd = (state.rcdGroups || []).find(x => x.id === fromKey.slice(4));
      if (c && c.device === 'RCBO') {
        showToast('⛔ RCBO כולל פחת פנימי — חבר אותו ישירות ל--Q0 / -XD1 ולא אחרי פחת קבוצה');
        return true;
      }
      if (c && rcd && (c.poles === '3P' || c.poles === '4P') && (rcd.poles === '2P' || rcd.poles === 2)) {
        showToast(`⛔ חסימת חוק החשמל: מעגל תלת-פאזי (${c.name}) לא יכול להתחבר לפחת 2P (${rcd.name})`);
        return true;
      }
    }
    if (isWireSelectableNode(toKey) && !toKey.startsWith('c:')) {
      wireMode.first = { kind, id, dinKey: toKey, side: chosenSide, label };
      showToast(`🔌 מקור הוחלף ל-${label} [${sideHeb}] — לחץ ▲ או ▼ ברכיב היעד`);
      syncWireModeUI();
      return true;
    }
    showToast(`⚠ לא ניתן לחבר ${wireMode.first.label} אל ${label}`);
    return true;
  }

  const wireKind = fromKey.startsWith('cm:') ? 'control' : 'power';
  if (wireKind === 'power') {
    const existingFeed = wires.find(w => w.kind !== 'control' && w.toKey === toKey);
    if (existingFeed) {
      showToast(`⛔ הזנה כפולה! ${label} כבר מוזן מ-${describeNodeByKey('', '', existingFeed.fromKey)} — לחץ על החוט הקיים למחיקה קודם`);
      return true;
    }
  }

  const isComb = wireMode.style === 'comb' && wireKind === 'power' && fromSide === 'bot' && toSide === 'bot';
  const newWire = {
    id: 'cw_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    fromKey,
    fromSide,
    toKey,
    toSide,
    kind: wireKind,
    style: isComb ? 'comb' : 'wire'
  };

  if (typeof commitChange === 'function') {
    commitChange(() => {
      if (!Array.isArray(state.customWires)) state.customWires = [];
      state.customWires.push(newWire);
    });
  } else {
    state.customWires.push(newWire);
  }

  const fIcon = fromSide === 'top' ? '▲' : '▼';
  const tIcon = toSide === 'top' ? '▲' : '▼';
  const isSeriesAdvance = (fromKey === 'main' && (toKey === 'main-rcd' || toKey.startsWith('db:'))) ||
                          (fromKey === 'main-rcd' && toKey.startsWith('db:'));
  if (isSeriesAdvance) {
    // Advance to opposite side of the newly connected series component (entered top -> ready to exit bottom!)
    const nextSide = toSide === 'top' ? 'bot' : 'top';
    wireMode.first = { kind, id, dinKey: toKey, side: nextSide, label };
    showToast(`✅ חובר: ${describeNodeByKey('', '', fromKey)} (${fIcon}) → ${label} (${tIcon})`);
  } else {
    showToast(isComb
      ? `⚡ פס גישור חובר: ${wireMode.first.label} (▼) → ${label} (▼)`
      : `✅ חובר: ${wireMode.first.label} (${fIcon}) → ${label} (${tIcon})`);
  }
  syncWireModeUI();
  return true;
}

// Fallback when clicking the middle of a breaker instead of ▲ / ▼ strip
function handleWireModeClick(kind, id, dinKey) {
  if (!wireMode.active) return false;
  const effKey = dinKey || (kind === 'panel' ? 'main' : (kind === 'rcd' ? `rcd:${id}` : `c:${id}`));
  const defaultSide = (wireMode.style === 'comb' || effKey.startsWith('c:')) ? 'bot' : (wireMode.first ? 'bot' : 'top');
  return handleWirePortClick(kind, id, effKey, defaultSide);
}

// -----------------------------------------------------------------------------------
// 4. Simulation Mode & Trace Mode Controls
// -----------------------------------------------------------------------------------

function setSimulationMode(on) {
  const next = Boolean(on);
  if (next && wireMode.active) {
    wireMode.active = false;
    wireMode.first = null;
    document.documentElement.classList.remove('wire-mode');
    syncWireModeUI();
  }
  simState.active = next;
  if (!next) {
    simState.pickingTrace = false;
    simState.tracedKey = null;
  }
  document.documentElement.classList.toggle('sim-mode', simState.active);
  if (simState.active) {
    if (typeof closeInspector === 'function') closeInspector();
    const extra = isManualWiringActive() ? ' (לפי החיווט הידני שלך!)' : '';
    showToast(`⚡ סימולציה חיה פעילה${extra} — לחץ על מפסקים להרמה/הורדה או הפעל "🔍 מעקב זרם"`);
  } else {
    showToast('מצב סימולציה כובה — חזרת לעריכה רגילה');
  }
  syncSimulationUI();
}

function toggleSimulationMode() {
  setSimulationMode(!simState.active);
}

function toggleTracePicker() {
  if (!simState.active) setSimulationMode(true);
  simState.pickingTrace = !simState.pickingTrace;
  if (simState.pickingTrace) {
    showToast('🔍 לחץ על מא״ז או פחת בלוח כדי לנעול עליו את מעקב הזרם');
  } else {
    showToast('בחירת מעגל למעקב בוטלה');
  }
  syncSimulationUI();
}

function clearSimTrace() {
  simState.pickingTrace = false;
  simState.tracedKey = null;
  syncSimulationUI();
  showToast('מעקב הזרם נוקה');
}

function simResetAll() {
  simState.mainOn = true;
  simState.mainRcdOff = false;
  simState.rcdOff = {};
  simState.circOff = {};
  simState.ctrlOff = {};
  syncSimulationUI();
  showToast('⚡ כל המפסקים הורמו (ON)');
}

function simTripFirstRcd() {
  const first = (state.rcdGroups || [])[0];
  if (!first) {
    if (hasMainRcdEnabled()) {
      simState.mainRcdOff = !simState.mainRcdOff;
      syncSimulationUI();
      showToast(simState.mainRcdOff ? '🧪 פחת ראשי -F0 הוקפץ (TRIP)!' : '✓ פחת ראשי -F0 הורם חזרה (ON)');
      return;
    }
    showToast('אין קבוצות פחת בלוח לבדיקה');
    return;
  }
  simState.rcdOff[first.id] = !simState.rcdOff[first.id];
  syncSimulationUI();
  showToast(simState.rcdOff[first.id] ? `🧪 פחת ${first.name} הוקפץ (TRIP)!` : `✓ פחת ${first.name} הורם חזרה (ON)`);
}

function handleSimulationClick(kind, id, dinKey) {
  if (!simState.active) return false;
  const effKey = dinKey || (kind === 'panel' ? 'main' : (kind === 'rcd' ? `rcd:${id}` : `c:${id}`));

  if (simState.pickingTrace && (effKey.startsWith('c:') || effKey.startsWith('rcd:') || effKey.startsWith('cm:'))) {
    simState.tracedKey = effKey;
    simState.pickingTrace = false;
    showToast(`🔍 מעקב נעול על ${describeNodeByKey(kind, id, effKey)} — כעת ניתן להרים/להוריד מפסקים ולראות את הזרם משתנה חי!`);
    syncSimulationUI();
    return true;
  }

  if (effKey === 'main-rcd') {
    simState.mainRcdOff = !simState.mainRcdOff;
    showToast(simState.mainRcdOff ? '⛔ פחת ראשי -F0 הורד (TRIP)' : '⚡ פחת ראשי -F0 הורם (ON)');
  } else if (effKey.startsWith('cm:')) {
    const cmId = effKey.slice(3);
    simState.ctrlOff[cmId] = !simState.ctrlOff[cmId];
    const lbl = describeNodeByKey(kind, id, effKey);
    showToast(simState.ctrlOff[cmId] ? `⚪ ${lbl} כובה (OFF)` : `⚡ ${lbl} הופעל (ON)`);
  } else if (effKey === 'main' || (kind === 'panel' && !effKey.startsWith('db:') && effKey !== 'spd' && effKey !== 'meter' && effKey !== 'phase-relay' && effKey !== 'transfer')) {
    simState.mainOn = !simState.mainOn;
    showToast(simState.mainOn ? '⚡ מפסק ראשי -Q0 הורם (ON)' : '⛔ מפסק ראשי -Q0 הורד (OFF) — הלוח מנותק');
  } else if (kind === 'rcd' && id) {
    simState.rcdOff[id] = !simState.rcdOff[id];
    const g = (state.rcdGroups || []).find(x => x.id === id);
    const label = g ? g.name : 'פחת';
    showToast(simState.rcdOff[id] ? `⛔ פחת ${label} הורד (TRIP)` : `⚡ פחת ${label} הורם (ON)`);
  } else if (kind === 'circuit' && id) {
    simState.circOff[id] = !simState.circOff[id];
    const c = (state.circuits || []).find(x => x.id === id);
    const label = c ? c.name : 'מעגל';
    showToast(simState.circOff[id] ? `⚪ מא״ז ${label} הורד (OFF)` : `⚡ מא״ז ${label} הורם (ON)`);
  } else {
    return false;
  }
  syncSimulationUI();
  return true;
}

// -----------------------------------------------------------------------------------
// 5. Physical 3D DIN Lever Flip, Live Badges & Animated Current Flow Overlay
// -----------------------------------------------------------------------------------

function setPhysicalLeverVisual(groupEl, isOn, isTripped) {
  groupEl.querySelectorAll('.din-lever-handle').forEach(h => {
    h.setAttribute('transform', isOn ? '' : 'translate(0, 14)');
  });
  groupEl.querySelectorAll('.din-lever-flag').forEach(fl => {
    fl.setAttribute('transform', isOn ? '' : 'translate(0, -19)');
    const rect = fl.querySelector('rect');
    const txt = fl.querySelector('text');
    if (rect) {
      if (!rect.hasAttribute('data-sim-orig-fill')) rect.setAttribute('data-sim-orig-fill', rect.getAttribute('fill') || '#b91c1c');
      rect.setAttribute('fill', isOn ? (rect.getAttribute('data-sim-orig-fill') || '#b91c1c') : '#16a34a');
    }
    if (txt) {
      if (!txt.hasAttribute('data-sim-orig-text')) txt.setAttribute('data-sim-orig-text', (txt.textContent || '').trim());
      txt.textContent = isOn ? (txt.getAttribute('data-sim-orig-text') || 'I-ON') : (isTripped ? 'TRIP' : 'O-OFF');
    }
  });
  groupEl.querySelectorAll('text').forEach(t => {
    if (t.closest('.din-lever-flag')) return;
    const orig = t.getAttribute('data-sim-orig-text') || (t.textContent || '').trim();
    if (orig !== 'I-ON' && orig !== 'ON') return;
    if (!t.hasAttribute('data-sim-orig-text')) t.setAttribute('data-sim-orig-text', orig);
    const prev = t.previousElementSibling;
    const isRect = prev && prev.tagName && prev.tagName.toLowerCase() === 'rect';
    if (isRect && !prev.hasAttribute('data-sim-orig-fill')) prev.setAttribute('data-sim-orig-fill', prev.getAttribute('fill') || '#dc2626');
    if (isOn) {
      t.textContent = orig;
      if (isRect) prev.setAttribute('fill', prev.getAttribute('data-sim-orig-fill') || '#dc2626');
    } else {
      t.textContent = isTripped ? 'TRIP' : 'O-OFF';
      if (isRect) prev.setAttribute('fill', '#16a34a');
    }
  });
}

function restorePhysicalLevers(svg) {
  svg.querySelectorAll('.din-lever-handle, .din-lever-flag').forEach(el => el.removeAttribute('transform'));
  svg.querySelectorAll('rect[data-sim-orig-fill]').forEach(r => {
    r.setAttribute('fill', r.getAttribute('data-sim-orig-fill'));
    r.removeAttribute('data-sim-orig-fill');
  });
  svg.querySelectorAll('text[data-sim-orig-text]').forEach(t => {
    t.textContent = t.getAttribute('data-sim-orig-text');
    t.removeAttribute('data-sim-orig-text');
  });
}

function addSvgSimBadge(groupEl, energized, label, bgOverride) {
  try {
    const bb = groupEl.getBBox();
    if (!bb || bb.width <= 0 || bb.height <= 0) return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'sim-badge');
    g.setAttribute('pointer-events', 'none');

    const w = Math.max(26, label.length * 5.4 + 8);
    const h = 13.5;
    const x = bb.x + bb.width - w - 2;
    const y = bb.y + 2;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', bgOverride || (energized ? '#0f766e' : '#dc2626'));
    rect.setAttribute('stroke', '#ffffff');
    rect.setAttribute('stroke-width', '0.9');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', x + w / 2);
    txt.setAttribute('y', y + 9.8);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '8.0');
    txt.setAttribute('font-weight', '800');
    txt.setAttribute('font-family', 'monospace');
    txt.setAttribute('fill', '#ffffff');
    txt.textContent = label;

    g.appendChild(rect);
    g.appendChild(txt);
    groupEl.appendChild(g);
  } catch (e) { /* ignore hidden SVG getBBox */ }
}

function buildTraceChainForKey(targetKey, keyMap, mg) {
  if (mg) {
    return getManualChainToMain(targetKey, mg).filter(k => keyMap.has(k));
  }
  const chain = [];
  if (keyMap.has('main')) chain.push('main');
  if (hasMainRcdEnabled() && keyMap.has('main-rcd')) chain.push('main-rcd');

  let firstDbKey = null;
  for (const k of keyMap.keys()) {
    if (k.startsWith('db:')) { firstDbKey = k; break; }
  }

  if (targetKey.startsWith('c:')) {
    const circ = (state.circuits || []).find(x => x.id === targetKey.slice(2));
    if (firstDbKey) chain.push(firstDbKey);
    if (circ && circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none') {
      const rKey = `rcd:${circ.rcdGroupId}`;
      if (keyMap.has(rKey)) chain.push(rKey);
    }
    getControllingModulesForTarget(targetKey).forEach(cm => {
      const cmKey = `cm:${cm.id}`;
      if (keyMap.has(cmKey)) chain.push(cmKey);
    });
    if (keyMap.has(targetKey)) chain.push(targetKey);
  } else if (targetKey.startsWith('rcd:') || targetKey.startsWith('cm:')) {
    if (firstDbKey) chain.push(firstDbKey);
    if (keyMap.has(targetKey)) chain.push(targetKey);
  }
  return chain;
}

function drawSimFlowOverlay(svg, keyMap, mg) {
  const ns = 'http://www.w3.org/2000/svg';
  const overlay = document.createElementNS(ns, 'g');
  overlay.setAttribute('class', 'sim-flow-overlay');
  overlay.setAttribute('pointer-events', 'none');

  const getBoxCenter = (el) => {
    try {
      const bb = el.getBBox();
      if (!bb || bb.width <= 0 || bb.height <= 0) return null;
      return { cx: bb.x + bb.width / 2, topY: bb.y + 3, botY: bb.y + bb.height - 3, midY: bb.y + bb.height / 2 };
    } catch (e) { return null; }
  };

  const addNodeDot = (x, y, energized) => {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', x);
    c.setAttribute('cy', y);
    c.setAttribute('r', '3.6');
    c.setAttribute('fill', energized ? '#06b6d4' : '#dc2626');
    c.setAttribute('stroke', '#ffffff');
    c.setAttribute('stroke-width', '1.2');
    overlay.appendChild(c);
  };

  const addSegmentPath = (p1, p2, energized, fast) => {
    if (!p1 || !p2) return;
    const sameRow = Math.abs(p1.midY - p2.midY) < 35;
    let d;
    if (sameRow) {
      const busY = Math.max(p1.botY, p2.botY) + 9;
      d = `M ${p1.cx} ${p1.botY} L ${p1.cx} ${busY} L ${p2.cx} ${busY} L ${p2.cx} ${p2.botY}`;
    } else {
      const ductY = p1.topY - 12;
      const entryY = p2.botY + 12;
      const sideX = Math.min(p1.cx, p2.cx) - 24;
      d = `M ${p1.cx} ${p1.topY} L ${p1.cx} ${ductY} L ${sideX} ${ductY} L ${sideX} ${entryY} L ${p2.cx} ${entryY} L ${p2.cx} ${p2.botY}`;
    }
    const under = document.createElementNS(ns, 'path');
    under.setAttribute('d', d);
    under.setAttribute('fill', 'none');
    under.setAttribute('stroke', energized ? 'rgba(6, 182, 212, 0.32)' : 'rgba(220, 38, 38, 0.25)');
    under.setAttribute('stroke-width', fast ? '6' : '3.8');
    under.setAttribute('stroke-linecap', 'round');
    under.setAttribute('stroke-linejoin', 'round');
    overlay.appendChild(under);

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', energized ? '#06b6d4' : '#dc2626');
    path.setAttribute('stroke-width', fast ? '2.8' : '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    if (energized) path.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
    else path.setAttribute('stroke-dasharray', '4 4');
    overlay.appendChild(path);
    addNodeDot(p1.cx, sameRow ? p1.botY : p1.topY, energized);
    addNodeDot(p2.cx, p2.botY, energized);
  };

  // Helper: animate directly along the exact rendered SVG paths of a user-drawn custom wire!
  const animateRealCustomWire = (wireId, energized, fast) => {
    const wg = svg.querySelector(`.custom-wire-group[data-custom-wire-id="${wireId}"]`);
    if (!wg) return false;
    if (wg.classList.contains('custom-comb-group')) {
      const bar = wg.querySelector('rect[fill="#475569"]');
      if (!bar) return false;
      const bx = Number(bar.getAttribute('x') || 0);
      const by = Number(bar.getAttribute('y') || 0) + Number(bar.getAttribute('height') || 12) / 2;
      const bw = Number(bar.getAttribute('width') || 0);
      const line = document.createElementNS(ns, 'path');
      line.setAttribute('d', `M ${bx + 4} ${by} L ${bx + bw - 4} ${by}`);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', energized ? '#22d3ee' : '#dc2626');
      line.setAttribute('stroke-width', fast ? '3.4' : '2.6');
      line.setAttribute('stroke-linecap', 'round');
      if (energized) line.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
      else line.setAttribute('stroke-dasharray', '4 4');
      overlay.appendChild(line);
      return true;
    }
    const paths = Array.from(wg.querySelectorAll('path')).filter(p => {
      const st = p.getAttribute('stroke') || '';
      return st !== 'transparent' && st !== '#ffffff';
    });
    if (paths.length === 0) return false;
    paths.forEach(p => {
      const d = p.getAttribute('d');
      if (!d) return;
      const pulse = document.createElementNS(ns, 'path');
      pulse.setAttribute('d', d);
      pulse.setAttribute('fill', 'none');
      pulse.setAttribute('stroke', energized ? '#06b6d4' : '#dc2626');
      pulse.setAttribute('stroke-width', fast ? '3.0' : '2.4');
      pulse.setAttribute('stroke-linecap', 'round');
      pulse.setAttribute('stroke-linejoin', 'round');
      if (energized) pulse.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
      else pulse.setAttribute('stroke-dasharray', '4 4');
      overlay.appendChild(pulse);
    });
    return true;
  };

  const drawOutgoingLoadArrow = (dinKey, fast) => {
    const el = keyMap.get(dinKey);
    if (!el) return;
    const pEnd = getBoxCenter(el);
    if (!pEnd) return;
    const out = document.createElementNS(ns, 'path');
    out.setAttribute('d', `M ${pEnd.cx} ${pEnd.topY} L ${pEnd.cx} ${pEnd.topY - (fast ? 24 : 18)}`);
    out.setAttribute('fill', 'none');
    out.setAttribute('stroke', '#10b981');
    out.setAttribute('stroke-width', fast ? '3.5' : '2.6');
    out.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
    overlay.appendChild(out);
    const arrow = document.createElementNS(ns, 'polygon');
    const tipY = pEnd.topY - (fast ? 28 : 21);
    const baseY = pEnd.topY - (fast ? 19 : 14);
    arrow.setAttribute('points', `${pEnd.cx},${tipY} ${pEnd.cx - 4.5},${baseY} ${pEnd.cx + 4.5},${baseY}`);
    arrow.setAttribute('fill', '#10b981');
    overlay.appendChild(arrow);
  };

  if (simState.tracedKey && keyMap.has(simState.tracedKey)) {
    const chain = buildTraceChainForKey(simState.tracedKey, keyMap, mg);
    const chainSet = new Set(chain);

    svg.querySelectorAll('.svg-clickable').forEach(el => {
      const dk = el.getAttribute('data-din-key') || '';
      const k = el.getAttribute('data-kind') || '';
      const i = el.getAttribute('data-id') || '';
      const effKey = dk || (k === 'panel' ? 'main' : (k === 'rcd' ? `rcd:${i}` : `c:${i}`));
      if (chainSet.has(effKey)) el.classList.add('sim-trace-lit');
      else el.classList.add('sim-trace-dim');
    });

    const wires = mg ? getCustomWires() : [];
    if (mg) {
      svg.querySelectorAll('.custom-wire-group').forEach(wg => { wg.style.opacity = '0.22'; });
    }

    let liveSoFar = !mg || mg.wiredNodes.has(simState.tracedKey);
    for (let idx = 0; idx < chain.length; idx++) {
      const curKey = chain[idx];
      const curOn = isNodeOwnSwitchOn(curKey);
      if (idx > 0) {
        const prevKey = chain[idx - 1];
        const segLive = liveSoFar && curOn;
        let drewReal = false;
        if (mg) {
          const wMatch = wires.find(w => w.fromKey === prevKey && w.toKey === curKey);
          if (wMatch) {
            const wg = svg.querySelector(`.custom-wire-group[data-custom-wire-id="${wMatch.id}"]`);
            if (wg) wg.style.opacity = '1';
            drewReal = animateRealCustomWire(wMatch.id, segLive, true);
          }
        }
        if (!drewReal) {
          addSegmentPath(getBoxCenter(keyMap.get(prevKey)), getBoxCenter(keyMap.get(curKey)), segLive, true);
        }
      }
      if (!curOn && liveSoFar) {
        const pStop = getBoxCenter(keyMap.get(curKey));
        if (pStop) {
          const stopCircle = document.createElementNS(ns, 'circle');
          stopCircle.setAttribute('cx', pStop.cx);
          stopCircle.setAttribute('cy', pStop.midY);
          stopCircle.setAttribute('r', '11');
          stopCircle.setAttribute('fill', '#dc2626');
          stopCircle.setAttribute('stroke', '#ffffff');
          stopCircle.setAttribute('stroke-width', '2.2');
          overlay.appendChild(stopCircle);
          const stopTxt = document.createElementNS(ns, 'text');
          stopTxt.setAttribute('x', pStop.cx);
          stopTxt.setAttribute('y', pStop.midY + 3.8);
          stopTxt.setAttribute('text-anchor', 'middle');
          stopTxt.setAttribute('fill', '#ffffff');
          stopTxt.setAttribute('font-size', '11');
          stopTxt.setAttribute('font-weight', '900');
          stopTxt.textContent = '✕';
          overlay.appendChild(stopTxt);
        }
        liveSoFar = false;
      }
    }

    if (liveSoFar && simState.tracedKey.startsWith('c:')) {
      drawOutgoingLoadArrow(simState.tracedKey, true);
    }
  } else if (mg) {
    // Manual Wiring Live Simulation: animate ONLY real custom wires where BOTH ends are energized (current actually flows!)
    const wires = getCustomWires();
    const combFlowAnimated = new Set();
    wires.forEach(w => {
      const hasFlow = mg.energizedNodes.has(w.fromKey) && mg.energizedNodes.has(w.toKey);
      const wg = svg.querySelector(`.custom-wire-group[data-custom-wire-id="${w.id}"]`);
      if (w.style === 'comb') {
        if (hasFlow && !combFlowAnimated.has(w.fromKey)) {
          combFlowAnimated.add(w.fromKey);
          // Find the rendered comb group for this feeder
          const combWires = wires.filter(x => x.style === 'comb' && x.fromKey === w.fromKey);
          const lastW = combWires[combWires.length - 1];
          if (lastW) animateRealCustomWire(lastW.id, true, false);
        }
      } else {
        if (wg) wg.style.opacity = hasFlow ? '1' : '0.32';
        if (hasFlow) animateRealCustomWire(w.id, true, false);
      }
    });
    // Dim comb busbars that have zero live circuits on them
    svg.querySelectorAll('.custom-comb-group').forEach(cg => {
      const wid = cg.getAttribute('data-custom-wire-id');
      const wObj = wires.find(x => x.id === wid);
      const anyLive = wObj && combFlowAnimated.has(wObj.fromKey);
      cg.style.opacity = anyLive ? '1' : '0.38';
    });
    // Outgoing green load arrows on every actively energized MCB
    (state.circuits || []).forEach(c => {
      const ck = `c:${c.id}`;
      if (mg.energizedNodes.has(ck)) drawOutgoingLoadArrow(ck, false);
    });
  } else if (simState.mainOn) {
    const backbone = [];
    if (keyMap.has('main')) backbone.push('main');
    if (hasMainRcdEnabled() && keyMap.has('main-rcd')) backbone.push('main-rcd');
    for (const k of keyMap.keys()) {
      if (k.startsWith('db:')) { backbone.push(k); break; }
    }
    let live = simState.mainOn;
    for (let i = 1; i < backbone.length; i++) {
      if (!isNodeOwnSwitchOn(backbone[i - 1])) live = false;
      if (live) addSegmentPath(getBoxCenter(keyMap.get(backbone[i - 1])), getBoxCenter(keyMap.get(backbone[i])), true, false);
    }
  }

  if (overlay.childNodes.length > 0) svg.appendChild(overlay);
}

function applySimToSvgHost(hostSelector) {
  const svg = document.querySelector(`${hostSelector} svg`);
  if (!svg) return;

  svg.querySelectorAll('.sim-badge, .sim-flow-overlay').forEach(el => el.remove());
  svg.querySelectorAll('.custom-wire-group').forEach(el => { el.style.opacity = ''; });
  svg.querySelectorAll('.sim-energized, .sim-off, .sim-trace-dim, .sim-trace-lit').forEach(el => {
    el.classList.remove('sim-energized', 'sim-off', 'sim-trace-dim', 'sim-trace-lit');
  });
  restorePhysicalLevers(svg);

  if (!simState.active) return;

  const manual = isManualWiringActive();
  const mg = manual ? computeManualGraphState() : null;
  const keyMap = new Map();
  const seenBadgeKeys = new Set();

  svg.querySelectorAll('.svg-clickable').forEach(el => {
    const kind = el.getAttribute('data-kind') || '';
    const id = el.getAttribute('data-id') || '';
    const dk = el.getAttribute('data-din-key') || '';
    const effKey = dk || (kind === 'panel' ? 'main' : (kind === 'rcd' ? `rcd:${id}` : `c:${id}`));
    const isFirstForKey = !seenBadgeKeys.has(effKey);
    if (!keyMap.has(effKey)) keyMap.set(effKey, el);
    seenBadgeKeys.add(effKey);

    let energized = true;
    let ownSwitchOn = true;
    let isTripped = false;
    let badgeText = 'ON';
    let badgeBg = null;

    const isUnwired = manual && effKey !== 'main' && !mg.wiredNodes.has(effKey);

    if (effKey === 'main-rcd') {
      ownSwitchOn = !simState.mainRcdOff;
      isTripped = Boolean(simState.mainRcdOff);
      energized = isSimMainRcdEnergized();
      badgeText = isUnwired ? 'לא מחווט' : (energized ? 'ON' : (isTripped ? 'TRIP' : 'NO V'));
      if (isUnwired) badgeBg = '#64748b';
    } else if (effKey.startsWith('db:')) {
      energized = manual ? mg.energizedNodes.has(effKey) : isSimMainRcdEnergized();
      badgeText = isUnwired ? 'לא מחווט' : (energized ? 'LIVE' : 'NO V');
      if (isUnwired) badgeBg = '#64748b';
      el.classList.add(energized ? 'sim-energized' : 'sim-off');
      if (isFirstForKey) addSvgSimBadge(el, energized, badgeText, badgeBg);
      return;
    } else if (effKey === 'spd' || effKey === 'meter' || effKey === 'phase-relay' || effKey === 'transfer' || effKey.startsWith('acc:')) {
      energized = isSimMainEnergized();
      el.classList.add(energized ? 'sim-energized' : 'sim-off');
      return;
    } else if (effKey.startsWith('cm:')) {
      const cmId = effKey.slice(3);
      ownSwitchOn = !simState.ctrlOff[cmId];
      energized = isSimCtrlEnergized(cmId);
      badgeText = isUnwired ? 'לא מחווט' : (energized ? 'ON' : (ownSwitchOn ? 'NO V' : 'OFF'));
      if (isUnwired) badgeBg = '#64748b';
    } else if (kind === 'panel') {
      ownSwitchOn = isSimMainEnergized();
      energized = ownSwitchOn;
      const m = computeSimulationMetrics();
      badgeText = energized ? `${m.maxPhaseA.toFixed(0)}A` : 'OFF';
      el.classList.add(energized ? 'sim-energized' : 'sim-off');
      setPhysicalLeverVisual(el, ownSwitchOn, false);
      if (isFirstForKey) addSvgSimBadge(el, energized, badgeText);
      return;
    } else if (kind === 'rcd') {
      ownSwitchOn = !simState.rcdOff[id];
      isTripped = Boolean(simState.rcdOff[id]);
      energized = isSimRcdEnergized(id);
      const rAmps = getRcdLiveAmps(id);
      badgeText = isUnwired ? 'לא מחווט' : (energized ? `${rAmps.toFixed(1)}A` : (isTripped ? 'TRIP' : 'NO V'));
      if (isUnwired) badgeBg = '#64748b';
    } else if (kind === 'circuit') {
      const c = (state.circuits || []).find(x => x.id === id);
      ownSwitchOn = !simState.circOff[id];
      energized = isSimCircuitEnergized(c);
      const amps = getCircuitLiveAmps(c);
      badgeText = isUnwired ? 'לא מחווט' : (energized ? `${amps.toFixed(1)}A` : (ownSwitchOn ? 'NO V' : 'OFF'));
      if (isUnwired) badgeBg = '#64748b';
    } else {
      return;
    }

    el.classList.add(energized ? 'sim-energized' : 'sim-off');
    setPhysicalLeverVisual(el, ownSwitchOn, isTripped);
    if (isFirstForKey) addSvgSimBadge(el, energized, badgeText, badgeBg);
  });

  drawSimFlowOverlay(svg, keyMap, mg);
}

// -----------------------------------------------------------------------------------
// 6. Simulation HUD & Controls Binding
// -----------------------------------------------------------------------------------

function renderSimulationHud() {
  const hud = document.getElementById('sim-hud-bar');
  if (!hud) return;
  if (!simState.active) {
    hud.classList.add('hidden');
    return;
  }
  hud.classList.remove('hidden');
  const m = computeSimulationMetrics();
  const statusEl = document.getElementById('sim-hud-status');
  const metricsEl = document.getElementById('sim-hud-metrics');
  const mainBtn = document.getElementById('btn-sim-main');
  const loadBtn = document.getElementById('btn-sim-fullload');
  const traceBtn = document.getElementById('btn-sim-trace');
  const clearTraceBtn = document.getElementById('btn-sim-clear-trace');

  if (statusEl) {
    if (simState.pickingTrace) {
      statusEl.textContent = '🔍 בחר מא״ז למעקב...';
      statusEl.style.cssText = 'background:#0284c7;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    } else if (!simState.mainOn) {
      statusEl.textContent = '⛔ הזנה ראשית כבויה';
      statusEl.style.cssText = 'background:#dc2626;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    } else if (m.overload) {
      statusEl.textContent = `⚠ עומס יתר (${m.maxPhaseA.toFixed(1)}A > ${m.mainRatedA}A)`;
      statusEl.style.cssText = 'background:#dc2626;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    } else if (simState.tracedKey) {
      statusEl.textContent = '🔍 מעקב זרם חי';
      statusEl.style.cssText = 'background:#0284c7;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    } else {
      statusEl.textContent = isManualWiringActive() ? '⚡ סימולציה (חיווט ידני)' : '⚡ סימולציה חיה';
      statusEl.style.cssText = 'background:#16a34a;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    }
  }

  if (metricsEl) {
    let traceHtml = '';
    if (simState.tracedKey && simState.tracedKey.startsWith('c:')) {
      const c = (state.circuits || []).find(x => x.id === simState.tracedKey.slice(2));
      if (c) {
        const live = isSimCircuitEnergized(c);
        const amps = getCircuitLiveAmps(c);
        const stopReason = getCircuitDisconnectReason(c);
        traceHtml = live
          ? `<span class="px-2 py-0.5 rounded font-bold" style="background:#cffafe;color:#0e7490;">🔍 ${c.name}: ${amps.toFixed(1)}A זורם ⚡</span>`
          : `<span class="px-2 py-0.5 rounded font-bold" style="background:#fee2e2;color:#b91c1c;">⛔ ${c.name}: ${stopReason}</span>`;
      }
    }
    const phaseHtml = m.is3P
      ? `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L1 ${m.phaseAmps.L1.toFixed(1)}A</span>
         <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L2 ${m.phaseAmps.L2.toFixed(1)}A</span>
         <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L3 ${m.phaseAmps.L3.toFixed(1)}A</span>`
      : `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L1 ${m.phaseAmps.L1.toFixed(1)}A</span>`;
    metricsEl.innerHTML = `
      ${traceHtml}
      <span>פעילים: <strong class="font-mono ltr-num">${m.activeCount}/${m.totalCount}</strong></span>
      <span>הספק חי: <strong class="font-mono ltr-num">${m.liveKw.toFixed(1)} kW</strong></span>
      ${phaseHtml}
    `;
  }

  if (mainBtn) mainBtn.textContent = simState.mainOn ? '⛔ כבה ראשי' : '⚡ הפעל ראשי';
  if (loadBtn) {
    loadBtn.textContent = simState.useFullLoad ? 'עומס 100% ✓' : `ביקוש RDF (${m.df})`;
    loadBtn.classList.toggle('is-active', simState.useFullLoad);
  }
  if (traceBtn) {
    traceBtn.classList.toggle('is-active', simState.pickingTrace || Boolean(simState.tracedKey));
    traceBtn.textContent = simState.pickingTrace ? '🔍 לחץ על מא״ז...' : (simState.tracedKey ? '🔍 החלף מעקב' : '🔍 מעקב זרם');
  }
  if (clearTraceBtn) clearTraceBtn.classList.toggle('hidden', !simState.tracedKey);
}

function syncSimulationUI() {
  ['btn-sld-simulate', 'btn-panel-simulate'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.classList.toggle('is-active', simState.active);
  });
  renderSimulationHud();
  applySimToSvgHost('#svg-host');
  applySimToSvgHost('#panel-din-svg-host');
}

function initSimulationControls() {
  ['btn-sld-simulate', 'btn-panel-simulate'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', toggleSimulationMode);
  });
  ['btn-sld-wire-mode', 'btn-panel-wire-mode'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', toggleWireMode);
  });
  const traceBtn = document.getElementById('btn-sim-trace');
  if (traceBtn) traceBtn.addEventListener('click', toggleTracePicker);
  const clearTraceBtn = document.getElementById('btn-sim-clear-trace');
  if (clearTraceBtn) clearTraceBtn.addEventListener('click', clearSimTrace);
  const resetBtn = document.getElementById('btn-sim-reset');
  if (resetBtn) resetBtn.addEventListener('click', simResetAll);
  const mainBtn = document.getElementById('btn-sim-main');
  if (mainBtn) mainBtn.addEventListener('click', () => handleSimulationClick('panel', null, 'main'));
  const rcdBtn = document.getElementById('btn-sim-trip-rcd');
  if (rcdBtn) rcdBtn.addEventListener('click', simTripFirstRcd);
  const loadBtn = document.getElementById('btn-sim-fullload');
  if (loadBtn) loadBtn.addEventListener('click', () => {
    simState.useFullLoad = !simState.useFullLoad;
    syncSimulationUI();
  });
  const exitBtn = document.getElementById('btn-sim-exit');
  if (exitBtn) exitBtn.addEventListener('click', () => setSimulationMode(false));

  const wireCableBtn = document.getElementById('btn-wire-style-cable');
  if (wireCableBtn) wireCableBtn.addEventListener('click', () => setWireStyle('wire'));
  const wireCombBtn = document.getElementById('btn-wire-style-comb');
  if (wireCombBtn) wireCombBtn.addEventListener('click', () => setWireStyle('comb'));
  const wireUndoBtn = document.getElementById('btn-wire-undo');
  if (wireUndoBtn) wireUndoBtn.addEventListener('click', undoLastCustomWire);
  const wireClearBtn = document.getElementById('btn-wire-clear-all');
  if (wireClearBtn) wireClearBtn.addEventListener('click', clearAllCustomWires);
  const wireToggleAutoBtn = document.getElementById('btn-wire-toggle-auto');
  if (wireToggleAutoBtn) wireToggleAutoBtn.addEventListener('click', () => {
    const nextManual = !isManualWiringActive();
    setManualWiringMode(nextManual, false);
    showToast(nextManual ? '🧹 מצב חיווט ידני מאפס פעיל' : '⚡ חזרת לחיווט אוטומטי מלא');
  });
  const wireCancelBtn = document.getElementById('btn-wire-cancel-src');
  if (wireCancelBtn) wireCancelBtn.addEventListener('click', () => {
    wireMode.first = null;
    syncWireModeUI();
  });
  const wireExitBtn = document.getElementById('btn-wire-exit');
  if (wireExitBtn) wireExitBtn.addEventListener('click', () => setWireMode(false));
}

(function bootSimulation() {
  initSimulationControls();
})();
