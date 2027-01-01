// ===================================================================================
// v225 — Live Electrical Panel Simulation, Physical 3D DIN Lever Flip
// & Real-Wire Animated Current Flow Tracing (built on top of js/wiring.js)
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

// -----------------------------------------------------------------------------------
// 1. Helpers & Electrical Continuity Engine
// -----------------------------------------------------------------------------------

function hasMainRcdEnabled() {
  return Boolean(state && state.meta && (state.meta.hasMainRcd || (state.meta.mainRcd && state.meta.mainRcd.enabled)));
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

function isSimMainEnergized() {
  return Boolean(simState.mainOn);
}

function isSimMainRcdEnergized() {
  if (!simState.mainOn) return false;
  if (!hasMainRcdEnabled()) return true;
  return !simState.mainRcdOff;
}

function isSimRcdEnergized(rcdId, visited) {
  if (!rcdId || rcdId === 'none') return isSimMainRcdEnergized();
  if (simState.rcdOff[rcdId]) return false;
  const seen = visited || new Set();
  if (seen.has(rcdId)) return false;
  seen.add(rcdId);

  const g = (state.rcdGroups || []).find(x => x.id === rcdId);
  const feed = (g && g.fedFrom && g.fedFrom !== 'auto') ? g.fedFrom : null;
  if (!feed) return isSimMainRcdEnergized();
  if (feed === 'main' || feed === 'transfer') return isSimMainEnergized();
  if (feed === 'main-rcd' || feed.startsWith('db:')) return isSimMainRcdEnergized();
  if (feed.startsWith('cm:')) return isSimCtrlEnergized(feed.slice(3));
  if (feed.startsWith('rcd:')) return isSimRcdEnergized(feed.slice(4), seen);
  return isSimMainRcdEnergized();
}

function isSimCtrlEnergized(cmId, visited) {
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
  if (circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none') {
    if (!isSimRcdEnergized(circ.rcdGroupId)) return false;
  } else {
    if (!isSimMainRcdEnergized()) return false;
  }
  const ctrls = getControllingModulesForTarget(`c:${circ.id}`);
  for (const cm of ctrls) {
    if (!isSimCtrlEnergized(cm.id)) return false;
  }
  return !simState.circOff[circ.id];
}

function isSimNodeEnergized(dinKey) {
  if (!dinKey) return false;
  if (dinKey === 'main') return isSimMainEnergized();
  if (dinKey === 'main-rcd') return isSimMainRcdEnergized();
  if (dinKey.startsWith('db:')) return isSimMainRcdEnergized();
  if (dinKey.startsWith('rcd:')) return isSimRcdEnergized(dinKey.slice(4));
  if (dinKey.startsWith('cm:')) return isSimCtrlEnergized(dinKey.slice(3));
  if (dinKey.startsWith('c:')) {
    const c = (state.circuits || []).find(x => x.id === dinKey.slice(2));
    return isSimCircuitEnergized(c);
  }
  return isSimMainEnergized();
}

function hasAnyLiveChildUnderFeeder(feederKey) {
  if (!feederKey || !isSimNodeEnergized(feederKey)) return false;
  const circuits = state.circuits || [];
  if (feederKey.startsWith('rcd:')) {
    const rcdId = feederKey.slice(4);
    return circuits.some(c => c.device !== 'RCBO' && c.rcdGroupId === rcdId && isSimCircuitEnergized(c));
  }
  if (feederKey === 'main-rcd' || feederKey === 'main' || feederKey.startsWith('db:')) {
    return circuits.some(c => isSimCircuitEnergized(c));
  }
  return false;
}

function getCircuitDisconnectReason(circ) {
  if (!circ) return '';
  if (!simState.mainOn) return '-Q0 (מפסק ראשי)';
  if (circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none') {
    if (!isSimRcdEnergized(circ.rcdGroupId)) {
      const idx = (state.rcdGroups || []).findIndex(x => x.id === circ.rcdGroupId);
      const g = (state.rcdGroups || [])[idx];
      if (simState.rcdOff[circ.rcdGroupId]) return g ? `-F${idx + 1} (${g.name})` : 'פחת קבוצה';
      if (g && g.fedFrom && g.fedFrom !== 'auto') return describeNodeByKey('', '', g.fedFrom);
      if (hasMainRcdEnabled() && simState.mainRcdOff) return '-F0 (פחת ראשי)';
    }
  } else if (hasMainRcdEnabled() && simState.mainRcdOff) {
    return '-F0 (פחת ראשי)';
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

  (state.circuits || []).forEach(c => {
    if (c.device === 'RCBO' || c.rcdGroupId !== rcdId) return;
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

// -----------------------------------------------------------------------------------
// 2. Simulation Mode & Locked Trace Controls
// -----------------------------------------------------------------------------------

function setSimulationMode(on) {
  const next = Boolean(on);
  simState.active = next;
  if (!next) {
    simState.pickingTrace = false;
    simState.tracedKey = null;
  }
  document.documentElement.classList.toggle('sim-mode', simState.active);
  if (simState.active) {
    if (typeof closeInspector === 'function') closeInspector();
    showToast('⚡ סימולציה חיה פעילה — לחץ על מפסקים להרמה/הורדה או הפעל "🔍 מעקב זרם"');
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
  const effKey = dinKey || (kind === 'panel' ? 'main' : (kind === 'main-rcd' ? 'main-rcd' : (kind === 'rcd' ? `rcd:${id}` : (kind === 'control' ? `cm:${id}` : `c:${id}`))));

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
// 3. Physical 3D DIN Lever Flip, Live Badges & Real-Wire Animated Flow Overlay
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

function buildTraceChainForKey(targetKey, keyMap) {
  let firstDbKey = null;
  for (const k of keyMap.keys()) {
    if (k.startsWith('db:')) { firstDbKey = k; break; }
  }

  const pushUnique = (arr, k) => { if (k && keyMap.has(k) && !arr.includes(k)) arr.push(k); };
  const buildMainBackbone = (stopAt) => {
    const bb = [];
    pushUnique(bb, 'main');
    if (stopAt === 'main') return bb;
    if (keyMap.has('transfer')) { pushUnique(bb, 'transfer'); if (stopAt === 'transfer') return bb; }
    if (hasMainRcdEnabled() && keyMap.has('main-rcd')) { pushUnique(bb, 'main-rcd'); if (stopAt === 'main-rcd') return bb; }
    if (firstDbKey) { pushUnique(bb, firstDbKey); if (stopAt === firstDbKey) return bb; }
    return bb;
  };

  const buildRcdChain = (rcdId, visited) => {
    const seen = visited || new Set();
    if (seen.has(rcdId)) return buildMainBackbone();
    seen.add(rcdId);
    const g = (state.rcdGroups || []).find(x => x.id === rcdId);
    const feed = (g && g.fedFrom && g.fedFrom !== 'auto' && keyMap.has(g.fedFrom)) ? g.fedFrom : null;
    let base;
    if (!feed) {
      base = buildMainBackbone();
    } else if (feed === 'main' || feed === 'transfer' || feed === 'main-rcd' || feed.startsWith('db:')) {
      base = buildMainBackbone(feed);
    } else if (feed.startsWith('rcd:')) {
      base = buildRcdChain(feed.slice(4), seen);
    } else if (feed.startsWith('cm:')) {
      base = buildMainBackbone();
      pushUnique(base, feed);
    } else {
      base = buildMainBackbone();
    }
    pushUnique(base, `rcd:${rcdId}`);
    return base;
  };

  if (targetKey.startsWith('rcd:')) {
    return buildRcdChain(targetKey.slice(4));
  }
  if (targetKey.startsWith('c:')) {
    const circ = (state.circuits || []).find(x => x.id === targetKey.slice(2));
    const chain = (circ && circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none' && keyMap.has(`rcd:${circ.rcdGroupId}`))
      ? buildRcdChain(circ.rcdGroupId)
      : buildMainBackbone();
    getControllingModulesForTarget(targetKey).forEach(cm => pushUnique(chain, `cm:${cm.id}`));
    pushUnique(chain, targetKey);
    return chain;
  }
  const chain = buildMainBackbone();
  pushUnique(chain, targetKey);
  return chain;
}

function drawSimFlowOverlay(svg, keyMap) {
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
    under.setAttribute('stroke', energized ? 'rgba(6, 182, 212, 0.30)' : 'rgba(220, 38, 38, 0.24)');
    under.setAttribute('stroke-width', fast ? '5.5' : '3.6');
    under.setAttribute('stroke-linecap', 'round');
    under.setAttribute('stroke-linejoin', 'round');
    overlay.appendChild(under);

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', energized ? '#06b6d4' : '#dc2626');
    path.setAttribute('stroke-width', fast ? '2.6' : '2.0');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    if (energized) path.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
    else path.setAttribute('stroke-dasharray', '4 4');
    overlay.appendChild(path);
    addNodeDot(p1.cx, sameRow ? p1.botY : p1.topY, energized);
    addNodeDot(p2.cx, p2.botY, energized);
  };

  // Animate glowing current pulse directly along a real js/wiring.js wire group
  const animateRealAutoWire = (wg, energized, fast) => {
    if (!wg) return false;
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
      pulse.setAttribute('stroke', energized ? '#22d3ee' : '#dc2626');
      pulse.setAttribute('stroke-width', fast ? '2.8' : '2.1');
      pulse.setAttribute('stroke-linecap', 'round');
      pulse.setAttribute('stroke-linejoin', 'round');
      if (energized) pulse.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
      else pulse.setAttribute('stroke-dasharray', '4 4');
      overlay.appendChild(pulse);
    });
    return true;
  };

  // Animate glowing current pulse directly along a real js/wiring.js Comb Busbar
  const animateRealCombBusbar = (cg, energized, fast, targetEl) => {
    if (!cg) return false;
    const bar = cg.querySelector('rect.comb-body') || cg.querySelector('rect[fill="#f8fafc"], rect[fill="#475569"]');
    if (!bar) return false;
    const bx = Number(bar.getAttribute('x') || 0);
    const by = Number(bar.getAttribute('y') || 0) + Number(bar.getAttribute('height') || 11.5) / 2;
    const bw = Number(bar.getAttribute('width') || 0);
    let x1 = bx + 4;
    let x2 = bx + bw - 4;
    if (targetEl) {
      const tp = getBoxCenter(targetEl);
      if (tp) {
        x2 = Math.min(x2, Math.max(x1 + 8, tp.cx));
      }
    }
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', `M ${x1} ${by} L ${x2} ${by}`);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', energized ? '#06b6d4' : '#dc2626');
    line.setAttribute('stroke-width', fast ? '3.4' : '2.5');
    line.setAttribute('stroke-linecap', 'round');
    if (energized) line.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
    else line.setAttribute('stroke-dasharray', '4 4');
    overlay.appendChild(line);
    return true;
  };

  const drawOutgoingLoadArrow = (dinKey, fast) => {
    const el = keyMap.get(dinKey);
    if (!el) return;
    const pEnd = getBoxCenter(el);
    if (!pEnd) return;
    const out = document.createElementNS(ns, 'path');
    out.setAttribute('d', `M ${pEnd.cx} ${pEnd.topY} L ${pEnd.cx} ${pEnd.topY - (fast ? 24 : 16)}`);
    out.setAttribute('fill', 'none');
    out.setAttribute('stroke', '#10b981');
    out.setAttribute('stroke-width', fast ? '3.4' : '2.5');
    out.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
    overlay.appendChild(out);
    const arrow = document.createElementNS(ns, 'polygon');
    const tipY = pEnd.topY - (fast ? 28 : 20);
    const baseY = pEnd.topY - (fast ? 19 : 13);
    arrow.setAttribute('points', `${pEnd.cx},${tipY} ${pEnd.cx - 4.2},${baseY} ${pEnd.cx + 4.2},${baseY}`);
    arrow.setAttribute('fill', '#10b981');
    overlay.appendChild(arrow);
  };

  const autoWires = Array.from(svg.querySelectorAll('.auto-wire-group'));
  const autoCombs = Array.from(svg.querySelectorAll('.auto-comb-group'));
  const autoNeutrals = Array.from(svg.querySelectorAll('.auto-neutral-wire'));
  const hasRealAutoWiring = autoWires.length > 0 || autoCombs.length > 0;

  if (simState.tracedKey && keyMap.has(simState.tracedKey)) {
    const chain = buildTraceChainForKey(simState.tracedKey, keyMap);
    const chainSet = new Set(chain);

    svg.querySelectorAll('.svg-clickable').forEach(el => {
      const dk = el.getAttribute('data-din-key') || '';
      const k = el.getAttribute('data-kind') || '';
      const i = el.getAttribute('data-id') || '';
      const effKey = dk || (k === 'panel' ? 'main' : (k === 'rcd' ? `rcd:${i}` : `c:${i}`));
      if (chainSet.has(effKey)) el.classList.add('sim-trace-lit');
      else el.classList.add('sim-trace-dim');
    });

    if (hasRealAutoWiring) {
      autoWires.forEach(el => { el.style.opacity = '0.16'; });
      autoCombs.forEach(el => { el.style.opacity = '0.20'; });
      autoNeutrals.forEach(el => { el.style.opacity = '0.16'; });
    }

    let liveSoFar = true;
    for (let idx = 0; idx < chain.length; idx++) {
      const curKey = chain[idx];
      const curOn = isNodeOwnSwitchOn(curKey);
      if (idx > 0) {
        const prevKey = chain[idx - 1];
        const segLive = liveSoFar && curOn;
        let drewReal = false;
        if (hasRealAutoWiring) {
          const wg = autoWires.find(w =>
            w.getAttribute('data-wire-from') === prevKey &&
            w.getAttribute('data-wire-to') === curKey
          );
          if (wg) {
            wg.style.opacity = '1';
            drewReal = animateRealAutoWire(wg, segLive, true);
          } else {
            const cg = autoCombs.find(c => c.getAttribute('data-comb-from') === prevKey);
            if (cg) {
              cg.style.opacity = '1';
              drewReal = animateRealCombBusbar(cg, segLive, true, keyMap.get(curKey));
            }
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
  } else if (hasRealAutoWiring) {
    // Live Simulation directly on top of js/wiring.js real wires & Comb Busbars!
    autoWires.forEach(wg => {
      const fromKey = wg.getAttribute('data-wire-from') || '';
      const toKey = wg.getAttribute('data-wire-to') || '';
      const hasFlow = isSimNodeEnergized(fromKey) && isSimNodeEnergized(toKey);
      wg.style.opacity = hasFlow ? '1' : '0.28';
      if (hasFlow) animateRealAutoWire(wg, true, false);
    });

    autoCombs.forEach(cg => {
      const fromKey = cg.getAttribute('data-comb-from') || '';
      const feederLive = isSimNodeEnergized(fromKey);
      const anyChildLive = hasAnyLiveChildUnderFeeder(fromKey);
      if (feederLive && anyChildLive) {
        cg.style.opacity = '1';
        animateRealCombBusbar(cg, true, false, null);
      } else if (feederLive) {
        cg.style.opacity = '0.82';
      } else {
        cg.style.opacity = '0.28';
      }
    });

    autoNeutrals.forEach(nw => {
      const fromKey = nw.getAttribute('data-wire-from') || '';
      nw.style.opacity = isSimNodeEnergized(fromKey) ? '1' : '0.28';
    });

    // Green outgoing load arrows on every actively energized MCB
    (state.circuits || []).forEach(c => {
      if (isSimCircuitEnergized(c)) drawOutgoingLoadArrow(`c:${c.id}`, false);
    });
  } else if (simState.mainOn) {
    // SLD view fallback backbone animation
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
  svg.querySelectorAll('.auto-wire-group, .auto-comb-group, .auto-neutral-wire').forEach(el => { el.style.opacity = ''; });
  svg.querySelectorAll('.sim-energized, .sim-off, .sim-trace-dim, .sim-trace-lit').forEach(el => {
    el.classList.remove('sim-energized', 'sim-off', 'sim-trace-dim', 'sim-trace-lit');
  });
  restorePhysicalLevers(svg);

  if (!simState.active) return;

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

    if (effKey === 'main-rcd') {
      ownSwitchOn = !simState.mainRcdOff;
      isTripped = Boolean(simState.mainRcdOff);
      energized = isSimMainRcdEnergized();
      badgeText = energized ? 'ON' : (isTripped ? 'TRIP' : 'NO V');
    } else if (effKey.startsWith('db:')) {
      energized = isSimMainRcdEnergized();
      badgeText = energized ? 'LIVE' : 'NO V';
      el.classList.add(energized ? 'sim-energized' : 'sim-off');
      if (isFirstForKey) addSvgSimBadge(el, energized, badgeText);
      return;
    } else if (effKey === 'spd' || effKey === 'meter' || effKey === 'phase-relay' || effKey === 'transfer' || effKey.startsWith('acc:')) {
      energized = isSimMainEnergized();
      el.classList.add(energized ? 'sim-energized' : 'sim-off');
      return;
    } else if (effKey.startsWith('cm:')) {
      const cmId = effKey.slice(3);
      ownSwitchOn = !simState.ctrlOff[cmId];
      energized = isSimCtrlEnergized(cmId);
      badgeText = energized ? 'ON' : (ownSwitchOn ? 'NO V' : 'OFF');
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
      badgeText = energized ? `${rAmps.toFixed(1)}A` : (isTripped ? 'TRIP' : 'NO V');
    } else if (kind === 'circuit') {
      const c = (state.circuits || []).find(x => x.id === id);
      ownSwitchOn = !simState.circOff[id];
      energized = isSimCircuitEnergized(c);
      const amps = getCircuitLiveAmps(c);
      badgeText = energized ? `${amps.toFixed(1)}A` : (ownSwitchOn ? 'NO V' : 'OFF');
    } else {
      return;
    }

    el.classList.add(energized ? 'sim-energized' : 'sim-off');
    setPhysicalLeverVisual(el, ownSwitchOn, isTripped);
    if (isFirstForKey) addSvgSimBadge(el, energized, badgeText);
  });

  drawSimFlowOverlay(svg, keyMap);
}

// -----------------------------------------------------------------------------------
// 4. Simulation HUD & Controls Binding
// -----------------------------------------------------------------------------------

function renderSimulationHud() {
  const hud = document.getElementById('sim-hud-bar');
  if (!hud) return;
  ['btn-panel-simulate', 'btn-sld-simulate'].forEach(id => {
    document.getElementById(id)?.classList.remove('is-branch-open');
  });
  if (!simState.active) {
    hud.classList.add('hidden');
    return;
  }
  const activeView = (typeof ui !== 'undefined' && ui.view) ? ui.view : 'panel';
  const anchorId = activeView === 'panel' ? 'btn-panel-simulate' : 'btn-sld-simulate';
  const anchorBtn = document.getElementById(anchorId);
  if (anchorBtn && anchorBtn.parentElement) {
    anchorBtn.classList.add('is-branch-open');
    if (anchorBtn.nextElementSibling !== hud) {
      anchorBtn.insertAdjacentElement('afterend', hud);
    }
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
      statusEl.textContent = '⚡ סימולציה חיה';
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
}

(function bootSimulation() {
  initSimulationControls();
})();
