// ===================================================================================
// v217 — Live Electrical Panel Simulation, Physical Lever Flip, Animated Current
// Flow Tracing & Bidirectional Smart Interactive Wiring ("מי מתחבר לאן")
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
  first: null // { kind, id, dinKey, label }
};

// -----------------------------------------------------------------------------------
// 1. Electrical Continuity & Live Current Engine
// -----------------------------------------------------------------------------------

function hasMainRcdEnabled() {
  return Boolean(state && state.meta && state.meta.mainRcd && state.meta.mainRcd.enabled);
}

function isSimMainEnergized() {
  return Boolean(simState.mainOn);
}

function isSimMainRcdEnergized() {
  if (!simState.mainOn) return false;
  if (!hasMainRcdEnabled()) return true;
  return !simState.mainRcdOff;
}

function isSimRcdEnergized(rcdId) {
  if (!isSimMainRcdEnergized()) return false;
  if (!rcdId || rcdId === 'none') return true;
  return !simState.rcdOff[rcdId];
}

function getAllControlModulesSafe() {
  if (typeof getControlModules === 'function') return getControlModules(state) || [];
  return (state && state.meta && Array.isArray(state.meta.controlModules)) ? state.meta.controlModules : [];
}

function isSimCtrlEnergized(cmId, visited) {
  if (!isSimMainRcdEnergized()) return false;
  if (!cmId) return true;
  if (simState.ctrlOff[cmId]) return false;
  const seen = visited || new Set();
  if (seen.has(cmId)) return true;
  seen.add(cmId);
  const mods = getAllControlModulesSafe();
  const upstream = mods.filter(m => m.targetKey === `cm:${cmId}`);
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
  if (!circ || !isSimMainRcdEnergized()) return false;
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

// -----------------------------------------------------------------------------------
// 2. Bidirectional Smart Interactive Wiring Mode ("מי מתחבר לאן")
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
  if (dinKey && dinKey.startsWith('db:')) return 'בלוק חלוקה (-XD)';
  return dinKey || id || kind;
}

function getCurrentFeedLabelForCircuit(c) {
  if (!c) return '';
  if (c.device === 'RCBO') return 'RCBO עצמאי';
  if (c.rcdGroupId && c.rcdGroupId !== 'none') {
    const idx = (state.rcdGroups || []).findIndex(x => x.id === c.rcdGroupId);
    const g = (state.rcdGroups || [])[idx];
    return g ? `-F${idx + 1} (${g.name})` : 'פחת';
  }
  return hasMainRcdEnabled() ? '-F0 (פחת ראשי)' : '-Q0 (הזנה ראשית)';
}

function isWireSelectableNode(dinKey) {
  if (!dinKey) return false;
  if (dinKey === 'main' || dinKey === 'main-rcd') return true;
  if (dinKey.startsWith('rcd:') || dinKey.startsWith('c:') || dinKey.startsWith('cm:')) return true;
  if (dinKey.startsWith('db:')) {
    const dbId = dinKey.slice(3);
    const dbs = (state.meta && Array.isArray(state.meta.distBlocks)) ? state.meta.distBlocks : [];
    return dbs.some(x => x.id === dbId);
  }
  return false;
}

function hasControlCycle(srcCmId, targetDinKey) {
  if (!targetDinKey || !targetDinKey.startsWith('cm:')) return false;
  const mods = getAllControlModulesSafe();
  const visited = new Set([srcCmId]);
  let cur = targetDinKey.slice(3);
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    const m = mods.find(x => x.id === cur);
    if (!m || !m.targetKey || !m.targetKey.startsWith('cm:')) break;
    cur = m.targetKey.slice(3);
  }
  return false;
}

// Check if two keys (in either order) can be electrically wired together
function canWirePair(keyA, keyB) {
  if (!keyA || !keyB || keyA === keyB) return false;
  const isFeed = (k) => k === 'main' || k === 'main-rcd' || k.startsWith('rcd:');
  const isCirc = (k) => k.startsWith('c:');
  const isCtrl = (k) => k.startsWith('cm:');
  const isExplicitDb = (k) => {
    if (!k.startsWith('db:')) return false;
    const dbs = (state.meta && Array.isArray(state.meta.distBlocks)) ? state.meta.distBlocks : [];
    return dbs.some(x => x.id === k.slice(3));
  };

  // Feed <-> Circuit
  if ((isFeed(keyA) && isCirc(keyB)) || (isCirc(keyA) && isFeed(keyB))) {
    const feedK = isFeed(keyA) ? keyA : keyB;
    const circK = isCirc(keyA) ? keyA : keyB;
    const c = (state.circuits || []).find(x => x.id === circK.slice(2));
    if (!c) return false;
    if (feedK.startsWith('rcd:')) {
      if (c.device === 'RCBO') return false;
      const rcd = (state.rcdGroups || []).find(x => x.id === feedK.slice(4));
      if (!rcd) return false;
      const is3PCirc = c.poles === '3P' || c.poles === '4P' || c.phase === '3~';
      const is2PRcd = rcd.poles === '2P' || rcd.poles === 2;
      if (is3PCirc && is2PRcd) return false;
    }
    return true;
  }

  // Control Module <-> Circuit or Control Module
  if (isCtrl(keyA) && (isCirc(keyB) || isCtrl(keyB))) {
    return !hasControlCycle(keyA.slice(3), keyB);
  }
  if (isCirc(keyA) && isCtrl(keyB)) {
    return true;
  }

  // Feed <-> Explicit DistBlock
  if ((isFeed(keyA) && isExplicitDb(keyB)) || (isExplicitDb(keyA) && isFeed(keyB))) {
    return true;
  }

  return false;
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
    showToast('🔌 מצב חיווט חכם פעיל — לחץ על כל רכיב (מא״ז, פחת או קונטקטור) ואז על היעד הירוק');
  } else {
    showToast('מצב חיווט חכם כובה');
  }
  syncWireModeUI();
}

function toggleWireMode() {
  setWireMode(!wireMode.active);
}

function renderWireModeHud() {
  const hud = document.getElementById('wire-hud-bar');
  if (!hud) return;
  if (!wireMode.active) {
    hud.classList.add('hidden');
    return;
  }
  hud.classList.remove('hidden');
  const msgEl = document.getElementById('wire-hud-msg');
  const cancelBtn = document.getElementById('btn-wire-cancel-src');
  if (wireMode.first) {
    let extra = '';
    if (wireMode.first.dinKey.startsWith('c:')) {
      const c = (state.circuits || []).find(x => x.id === wireMode.first.dinKey.slice(2));
      if (c) extra = ` <span style="opacity:0.8;">(כרגע ב-${getCurrentFeedLabelForCircuit(c)})</span>`;
    }
    if (msgEl) {
      msgEl.innerHTML = `נבחר: <strong style="color:#6d28d9;">${wireMode.first.label}</strong>${extra} ← לחץ על אחד הרכיבים המוארים <strong style="color:#059669;">בירוק</strong> לחיבור`;
    }
    if (cancelBtn) cancelBtn.classList.remove('hidden');
  } else {
    if (msgEl) {
      msgEl.textContent = 'שלב 1: לחץ על כל רכיב (מא״ז, פחת, ראשי או קונטקטור) כדי לחבר אותו לרכיב אחר';
    }
    if (cancelBtn) cancelBtn.classList.add('hidden');
  }
}

function addWireTargetBadge(groupEl, text, bgColor) {
  try {
    const bb = groupEl.getBBox();
    if (!bb || bb.width <= 0 || bb.height <= 0) return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'wire-badge');
    g.setAttribute('pointer-events', 'none');

    const w = Math.max(30, text.length * 5.6 + 8);
    const h = 13.5;
    const x = bb.x + (bb.width - w) / 2;
    const y = bb.y + 2;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', bgColor);
    rect.setAttribute('stroke', '#ffffff');
    rect.setAttribute('stroke-width', '0.9');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', x + w / 2);
    txt.setAttribute('y', y + 9.8);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '8');
    txt.setAttribute('font-weight', '800');
    txt.setAttribute('fill', '#ffffff');
    txt.textContent = text;

    g.appendChild(rect);
    g.appendChild(txt);
    groupEl.appendChild(g);
  } catch (e) { /* ignore hidden SVG */ }
}

function applyWireModeHighlights(hostSelector) {
  const svg = document.querySelector(`${hostSelector} svg`);
  if (!svg) return;
  svg.querySelectorAll('.wire-badge').forEach(el => el.remove());
  svg.querySelectorAll('.wire-src-selected, .wire-target-valid, .wire-target-dim').forEach(el => {
    el.classList.remove('wire-src-selected', 'wire-target-valid', 'wire-target-dim');
  });
  if (!wireMode.active || !wireMode.first) return;

  const srcKey = wireMode.first.dinKey;
  const seenKeys = new Set();
  svg.querySelectorAll('.svg-clickable').forEach(el => {
    const dk = el.getAttribute('data-din-key') || '';
    const k = el.getAttribute('data-kind') || '';
    const i = el.getAttribute('data-id') || '';
    const effKey = dk || (k === 'panel' ? 'main' : (k === 'rcd' ? `rcd:${i}` : `c:${i}`));
    const isFirstEl = !seenKeys.has(effKey);
    seenKeys.add(effKey);

    if (effKey === srcKey) {
      el.classList.add('wire-src-selected');
      if (isFirstEl) addWireTargetBadge(el, 'נבחר', '#7c3aed');
    } else if (canWirePair(srcKey, effKey)) {
      el.classList.add('wire-target-valid');
      if (isFirstEl) addWireTargetBadge(el, '+ חבר', '#059669');
    } else {
      el.classList.add('wire-target-dim');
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

function executeWireConnection(feedKey, targetKey, batchKeepFirst) {
  // 1. Group RCD <-> Circuit
  if (feedKey.startsWith('rcd:') && targetKey.startsWith('c:')) {
    const rcd = (state.rcdGroups || []).find(x => x.id === feedKey.slice(4));
    const circ = (state.circuits || []).find(x => x.id === targetKey.slice(2));
    if (!rcd || !circ) return false;
    if (circ.device === 'RCBO') {
      showToast('⛔ מעגל זה הוא מא״ז-פחת משולב (RCBO) בעל הגנת פחת עצמאית — לא מחברים בטור לפחת קבוצה');
      return false;
    }
    const is3PCirc = circ.poles === '3P' || circ.poles === '4P' || circ.phase === '3~';
    const is2PRcd = rcd.poles === '2P' || rcd.poles === 2;
    if (is3PCirc && is2PRcd) {
      showToast(`⛔ חסימת חוק החשמל: מעגל תלת-פאזי (${circ.name}) לא יכול להתחבר לפחת חד-פאזי 2P (${rcd.name})`);
      return false;
    }
    if (typeof commitChange === 'function') {
      commitChange(() => { circ.rcdGroupId = rcd.id; });
    } else {
      circ.rcdGroupId = rcd.id;
    }
    showToast(`✅ ${circ.name} חובר לפחת ${rcd.name}`);
    if (!batchKeepFirst) wireMode.first = null;
    syncWireModeUI();
    return true;
  }

  // 2. Main (-Q0) or Main RCD (-F0) <-> Circuit
  if ((feedKey === 'main' || feedKey === 'main-rcd') && targetKey.startsWith('c:')) {
    const circ = (state.circuits || []).find(x => x.id === targetKey.slice(2));
    if (!circ) return false;
    const needsRcdWarn = circ.device !== 'RCBO' && !hasMainRcdEnabled() && /שקע|מכונת|מדיח|דוד|אמבט|מטבח|חדר רחצה|ג׳קוזי|בריכה|חוץ/i.test(circ.name || '');
    if (typeof commitChange === 'function') {
      commitChange(() => { circ.rcdGroupId = 'none'; });
    } else {
      circ.rcdGroupId = 'none';
    }
    if (needsRcdWarn) {
      showToast(`⚠ ${circ.name} חובר להזנה ישירה — שים לב: מעגל בית-תקע/רטוב מחייב פחת 30mA לפי חוק החשמל!`);
    } else {
      showToast(`✅ ${circ.name} חובר להזנה ראשית (${describeNodeByKey('panel', null, feedKey)})`);
    }
    if (!batchKeepFirst) wireMode.first = null;
    syncWireModeUI();
    return true;
  }

  // 3. Control Module -> Circuit or Control Module
  if (feedKey.startsWith('cm:') && (targetKey.startsWith('c:') || targetKey.startsWith('cm:'))) {
    const srcCmId = feedKey.slice(3);
    const cm = getAllControlModulesSafe().find(x => x.id === srcCmId);
    if (!cm) return false;
    if (targetKey.startsWith('cm:') && hasControlCycle(srcCmId, targetKey)) {
      showToast('⛔ נחסמה לולאת פיקוד מעגלית בין מודולי פיקוד');
      return false;
    }
    if (typeof commitChange === 'function') {
      commitChange(() => { cm.targetKey = targetKey; });
    } else {
      cm.targetKey = targetKey;
    }
    showToast(`✅ פיקוד חובר: ${describeNodeByKey('panel', srcCmId, feedKey)} שולט על ${describeNodeByKey('', '', targetKey)}`);
    if (!batchKeepFirst) wireMode.first = null;
    syncWireModeUI();
    return true;
  }

  // 4. Main / RCD -> explicit DistBlock
  if ((feedKey === 'main' || feedKey === 'main-rcd' || feedKey.startsWith('rcd:')) && targetKey.startsWith('db:')) {
    const dbId = targetKey.slice(3);
    const dbs = (state.meta && Array.isArray(state.meta.distBlocks)) ? state.meta.distBlocks : [];
    const db = dbs.find(x => x.id === dbId);
    if (!db) {
      showToast('ℹ בלוק החלוקה האוטומטי (-XD1) מוזן קבוע לאחר המפסק/פחת הראשי');
      return false;
    }
    const nextAfter = feedKey.startsWith('rcd:') ? feedKey.slice(4) : 'main';
    if (typeof commitChange === 'function') {
      commitChange(() => { db.after = nextAfter; });
    } else {
      db.after = nextAfter;
    }
    showToast(`✅ בלוק חלוקה חובר להזנה מ-${describeNodeByKey('', '', feedKey)}`);
    wireMode.first = null;
    syncWireModeUI();
    return true;
  }

  return false;
}

function handleWireModeClick(kind, id, dinKey) {
  if (!wireMode.active) return false;
  const effKey = dinKey || (kind === 'panel' ? 'main' : (kind === 'rcd' ? `rcd:${id}` : `c:${id}`));
  const label = describeNodeByKey(kind, id, effKey);

  // Step 1: Select ANY eligible component (MCB, RCD, Main, Control)
  if (!wireMode.first) {
    if (!isWireSelectableNode(effKey)) {
      showToast('⚠ רכיב זה אינו ניתן לחיווט ידני — בחר מא״ז, פחת, מפסק ראשי או מודול פיקוד');
      return true;
    }
    wireMode.first = { kind, id, dinKey: effKey, label };
    showToast(`🔌 נבחר: ${label} — לחץ על רכיב מואר בירוק לחיבור`);
    syncWireModeUI();
    return true;
  }

  // Clicking same component clears selection
  if (wireMode.first.dinKey === effKey) {
    wireMode.first = null;
    showToast('הבחירה נוקתה — בחר רכיב חדש');
    syncWireModeUI();
    return true;
  }

  const keyA = wireMode.first.dinKey;
  const keyB = effKey;

  // Try direct order (A -> B) — keep source selected for fast batch wiring when A is a feeder (RCD/Main)
  const isBatchFeeder = keyA.startsWith('rcd:') || keyA === 'main' || keyA === 'main-rcd';
  if (executeWireConnection(keyA, keyB, isBatchFeeder)) return true;

  // Try reverse order (B -> A) — e.g., user clicked MCB first, then RCD/Main/Control!
  if (executeWireConnection(keyB, keyA, false)) return true;

  // If user clicked another selectable node that isn't a valid pair (e.g., clicked another RCD while RCD was selected), switch selection smoothly
  if (isWireSelectableNode(effKey)) {
    wireMode.first = { kind, id, dinKey: effKey, label };
    showToast(`🔌 בחירה הוחלפה ל-${label} — לחץ על רכיב מואר בירוק לחיבור`);
    syncWireModeUI();
    return true;
  }

  showToast(`⚠ לא ניתן לחבר ${wireMode.first.label} אל ${label}`);
  return true;
}

// -----------------------------------------------------------------------------------
// 3. Simulation Mode & Trace Mode Controls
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
    showToast('⚡ סימולציה חיה פעילה — לחץ על כל מפסק להרמה/הורדה, או לחץ "🔍 מעקב זרם" למעקב אחרי מא״ז');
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

  // When waiting to pick a trace target: lock trace onto clicked circuit/RCD/control, then return to live lever toggling!
  if (simState.pickingTrace && (effKey.startsWith('c:') || effKey.startsWith('rcd:') || effKey.startsWith('cm:'))) {
    simState.tracedKey = effKey;
    simState.pickingTrace = false;
    showToast(`🔍 מעקב נעול על ${describeNodeByKey(kind, id, effKey)} — כעת ניתן להרים/להוריד מפסקים ולראות את הזרם משתנה חי!`);
    syncSimulationUI();
    return true;
  }

  // Live Breaker Lever Toggle (works even while a trace is locked!)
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
// 4. Physical 3D DIN Lever Flip, Live Badges & Animated Current Flow Overlay
// -----------------------------------------------------------------------------------

function setPhysicalLeverVisual(groupEl, isOn, isTripped) {
  // Physically move the 3D ABB toggle handle DOWN (+14px) when OFF/TRIP, UP (0px) when ON
  groupEl.querySelectorAll('.din-lever-handle').forEach(h => {
    h.setAttribute('transform', isOn ? '' : 'translate(0, 14)');
  });

  // Slide the mechanical indicator window UP (-19px) & switch Red I-ON -> Green O-OFF/TRIP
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

  // Fallback for non-ABB control modules (-KM) with plain I-ON text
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

function addSvgSimBadge(groupEl, energized, label) {
  try {
    const bb = groupEl.getBBox();
    if (!bb || bb.width <= 0 || bb.height <= 0) return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'sim-badge');
    g.setAttribute('pointer-events', 'none');

    const w = Math.max(26, label.length * 5.6 + 8);
    const h = 13.5;
    const x = bb.x + bb.width - w - 2;
    const y = bb.y + 2;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', energized ? '#0f766e' : '#dc2626');
    rect.setAttribute('stroke', '#ffffff');
    rect.setAttribute('stroke-width', '0.9');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', x + w / 2);
    txt.setAttribute('y', y + 9.8);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '8.2');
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
  const chain = [];
  if (keyMap.has('main')) chain.push('main');
  if (hasMainRcdEnabled() && keyMap.has('main-rcd')) chain.push('main-rcd');

  let firstDbKey = null;
  for (const k of keyMap.keys()) {
    if (k.startsWith('db:')) { firstDbKey = k; break; }
  }

  if (targetKey.startsWith('c:')) {
    const cId = targetKey.slice(2);
    const circ = (state.circuits || []).find(x => x.id === cId);
    if (firstDbKey) chain.push(firstDbKey);
    if (circ && circ.device !== 'RCBO' && circ.rcdGroupId && circ.rcdGroupId !== 'none') {
      const rKey = `rcd:${circ.rcdGroupId}`;
      if (keyMap.has(rKey)) chain.push(rKey);
    }
    const ctrls = getControllingModulesForTarget(targetKey);
    ctrls.forEach(cm => {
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

function isNodeOwnSwitchOn(dinKey) {
  if (dinKey === 'main') return simState.mainOn;
  if (dinKey === 'main-rcd') return !simState.mainRcdOff;
  if (dinKey.startsWith('rcd:')) return !simState.rcdOff[dinKey.slice(4)];
  if (dinKey.startsWith('cm:')) return !simState.ctrlOff[dinKey.slice(3)];
  if (dinKey.startsWith('c:')) return !simState.circOff[dinKey.slice(2)];
  return true;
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
      return {
        cx: bb.x + bb.width / 2,
        topY: bb.y + 3,
        botY: bb.y + bb.height - 3,
        midY: bb.y + bb.height / 2
      };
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
    if (energized) {
      path.setAttribute('class', fast ? 'sim-flow-pulse-fast' : 'sim-flow-pulse');
    } else {
      path.setAttribute('stroke-dasharray', '4 4');
    }
    overlay.appendChild(path);
    addNodeDot(p1.cx, sameRow ? p1.botY : p1.topY, energized);
    addNodeDot(p2.cx, p2.botY, energized);
  };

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

    let liveSoFar = true;
    for (let idx = 0; idx < chain.length; idx++) {
      const curKey = chain[idx];
      const curOn = isNodeOwnSwitchOn(curKey);
      if (idx > 0) {
        addSegmentPath(getBoxCenter(keyMap.get(chain[idx - 1])), getBoxCenter(keyMap.get(curKey)), liveSoFar, true);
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

    // Outgoing load flow pulse from the traced circuit when energized
    if (liveSoFar && simState.tracedKey.startsWith('c:')) {
      const pEnd = getBoxCenter(keyMap.get(simState.tracedKey));
      if (pEnd) {
        const out = document.createElementNS(ns, 'path');
        out.setAttribute('d', `M ${pEnd.cx} ${pEnd.topY} L ${pEnd.cx} ${pEnd.topY - 24}`);
        out.setAttribute('fill', 'none');
        out.setAttribute('stroke', '#10b981');
        out.setAttribute('stroke-width', '3.5');
        out.setAttribute('class', 'sim-flow-pulse-fast');
        overlay.appendChild(out);
        const arrow = document.createElementNS(ns, 'polygon');
        arrow.setAttribute('points', `${pEnd.cx},${pEnd.topY - 28} ${pEnd.cx - 5},${pEnd.topY - 19} ${pEnd.cx + 5},${pEnd.topY - 19}`);
        arrow.setAttribute('fill', '#10b981');
        overlay.appendChild(arrow);
      }
    }
  } else if (simState.mainOn) {
    // Subtle live feed pulse on main backbone when no trace is locked
    const backbone = [];
    if (keyMap.has('main')) backbone.push('main');
    if (hasMainRcdEnabled() && keyMap.has('main-rcd')) backbone.push('main-rcd');
    for (const k of keyMap.keys()) {
      if (k.startsWith('db:')) { backbone.push(k); break; }
    }
    let live = simState.mainOn;
    for (let i = 1; i < backbone.length; i++) {
      if (!isNodeOwnSwitchOn(backbone[i - 1])) live = false;
      if (live) {
        addSegmentPath(getBoxCenter(keyMap.get(backbone[i - 1])), getBoxCenter(keyMap.get(backbone[i])), true, false);
      }
    }
  }

  if (overlay.childNodes.length > 0) svg.appendChild(overlay);
}

function applySimToSvgHost(hostSelector) {
  const svg = document.querySelector(`${hostSelector} svg`);
  if (!svg) return;

  svg.querySelectorAll('.sim-badge, .sim-flow-overlay').forEach(el => el.remove());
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
// 5. Simulation HUD & Controls Binding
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
          : `<span class="px-2 py-0.5 rounded font-bold" style="background:#fee2e2;color:#b91c1c;">⛔ ${c.name}: מנותק ב-${stopReason}</span>`;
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
  if (clearTraceBtn) {
    clearTraceBtn.classList.toggle('hidden', !simState.tracedKey);
  }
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
