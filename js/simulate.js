// ===================================================================================
// v72 — Interactive Live Simulation Mode (Simulate) for SLD & DIN Panel
// Click Q0 (Main), RCD groups, or Circuit MCBs/RCBOs to trip/toggle power live,
// inspect cascading de-energization, live phase currents (L1/L2/L3), and overload.
// Pure runtime state — never mutates saved project state or undo history.
// ===================================================================================

const simState = {
  active: false,
  mainOn: true,
  rcdOff: {},
  circOff: {},
  useFullLoad: false
};

function isSimMainEnergized() {
  return Boolean(simState.mainOn);
}

function isSimRcdEnergized(rcdId) {
  if (!simState.mainOn) return false;
  if (!rcdId || rcdId === 'none') return true;
  return !simState.rcdOff[rcdId];
}

function isSimCircuitEnergized(circ) {
  if (!circ || !simState.mainOn) return false;
  if (circ.rcdGroupId && circ.rcdGroupId !== 'none' && simState.rcdOff[circ.rcdGroupId]) return false;
  return !simState.circOff[circ.id];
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
  const trippedRcds = Object.keys(simState.rcdOff).filter(k => simState.rcdOff[k]).length;

  return {
    is3P, df, liveKw, activeCount, totalCount,
    phaseAmps, maxPhaseA, imbalancePct, mainRatedA, overload, trippedRcds
  };
}

function setSimulationMode(on) {
  simState.active = Boolean(on);
  document.documentElement.classList.toggle('sim-mode', simState.active);
  if (simState.active) {
    if (typeof closeInspector === 'function') closeInspector();
    showToast('⚡ מצב סימולציה פעיל — לחץ על מפסק ראשי, פחת או מא״ז כדי להדליק/לכבות');
  } else {
    showToast('מצב סימולציה כובה — חזרת לעריכה רגילה');
  }
  syncSimulationUI();
}

function toggleSimulationMode() {
  setSimulationMode(!simState.active);
}

function simResetAll() {
  simState.mainOn = true;
  simState.rcdOff = {};
  simState.circOff = {};
  syncSimulationUI();
  showToast('⚡ כל המפסקים הופעלו (ON)');
}

function simTripFirstRcd() {
  const first = (state.rcdGroups || [])[0];
  if (!first) {
    showToast('אין קבוצות פחת בלוח לבדיקה');
    return;
  }
  simState.rcdOff[first.id] = !simState.rcdOff[first.id];
  syncSimulationUI();
  showToast(simState.rcdOff[first.id] ? `🧪 פחת ${first.name} הוקפץ (TRIP)!` : `✓ פחת ${first.name} הורם חזרה (ON)`);
}

function handleSimulationClick(kind, id) {
  if (!simState.active) return false;
  if (kind === 'panel') {
    simState.mainOn = !simState.mainOn;
    showToast(simState.mainOn ? '⚡ מפסק ראשי Q0 הופעל (ON)' : '⛔ מפסק ראשי Q0 כובה (OFF) — הלוח מנותק');
  } else if (kind === 'rcd' && id) {
    simState.rcdOff[id] = !simState.rcdOff[id];
    const g = (state.rcdGroups || []).find(x => x.id === id);
    const label = g ? g.name : 'פחת';
    showToast(simState.rcdOff[id] ? `⛔ ${label} נותק (TRIP)` : `⚡ ${label} הופעל (ON)`);
  } else if (kind === 'circuit' && id) {
    simState.circOff[id] = !simState.circOff[id];
    const c = (state.circuits || []).find(x => x.id === id);
    const label = c ? c.name : 'מעגל';
    showToast(simState.circOff[id] ? `⚪ ${label} כובה (OFF)` : `⚡ ${label} הופעל (ON)`);
  } else {
    return false;
  }
  syncSimulationUI();
  return true;
}

function addSvgSimBadge(groupEl, energized, label) {
  try {
    const bb = groupEl.getBBox();
    if (!bb || bb.width <= 0 || bb.height <= 0) return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'sim-badge');
    g.setAttribute('pointer-events', 'none');

    const w = label.length > 3 ? 34 : 26;
    const h = 13;
    const x = bb.x + bb.width - w - 2;
    const y = bb.y + 2;

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', energized ? '#16a34a' : '#dc2626');
    rect.setAttribute('stroke', '#ffffff');
    rect.setAttribute('stroke-width', '0.8');

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', x + w / 2);
    txt.setAttribute('y', y + 9.5);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '8.5');
    txt.setAttribute('font-weight', '800');
    txt.setAttribute('font-family', 'monospace');
    txt.setAttribute('fill', '#ffffff');
    txt.textContent = label;

    g.appendChild(rect);
    g.appendChild(txt);
    groupEl.appendChild(g);
  } catch (e) { /* ignore hidden SVG getBBox */ }
}

function applySimToSvgHost(hostSelector) {
  const svg = document.querySelector(`${hostSelector} svg`);
  if (!svg) return;

  // Clean previous badges & classes
  svg.querySelectorAll('.sim-badge').forEach(el => el.remove());
  svg.querySelectorAll('.sim-energized, .sim-off').forEach(el => {
    el.classList.remove('sim-energized', 'sim-off');
  });

  if (!simState.active) return;

  const seenPanel = new Set();
  svg.querySelectorAll('.svg-clickable').forEach(el => {
    const kind = el.getAttribute('data-kind');
    const id = el.getAttribute('data-id') || '';
    let energized = true;
    let badgeText = 'ON';

    if (kind === 'panel') {
      energized = isSimMainEnergized();
      badgeText = energized ? 'ON' : 'OFF';
      // Avoid stacking multiple badges on secondary panel blocks in SLD
      const key = `${hostSelector}:panel`;
      const addBadge = !seenPanel.has(key);
      seenPanel.add(key);
      el.classList.add(energized ? 'sim-energized' : 'sim-off');
      if (addBadge) addSvgSimBadge(el, energized, badgeText);
      return;
    }

    if (kind === 'rcd') {
      const ownOff = Boolean(simState.rcdOff[id]);
      energized = isSimRcdEnergized(id);
      badgeText = energized ? 'ON' : (ownOff ? 'TRIP' : 'OFF');
    } else if (kind === 'circuit') {
      const c = (state.circuits || []).find(x => x.id === id);
      energized = isSimCircuitEnergized(c);
      const upstreamOff = !simState.mainOn || (c && c.rcdGroupId && c.rcdGroupId !== 'none' && simState.rcdOff[c.rcdGroupId]);
      badgeText = energized ? 'ON' : (upstreamOff ? 'NO V' : 'OFF');
    } else {
      return;
    }

    el.classList.add(energized ? 'sim-energized' : 'sim-off');
    addSvgSimBadge(el, energized, badgeText);
  });
}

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

  if (statusEl) {
    if (!simState.mainOn) {
      statusEl.textContent = '⛔ הזנה ראשית כבויה';
      statusEl.style.cssText = 'background:#dc2626;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    } else if (m.overload) {
      statusEl.textContent = `⚠ עומס יתר (${m.maxPhaseA.toFixed(1)}A > ${m.mainRatedA}A)`;
      statusEl.style.cssText = 'background:#dc2626;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    } else {
      statusEl.textContent = '⚡ סימולציה חיה';
      statusEl.style.cssText = 'background:#16a34a;color:#ffffff;';
      statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold';
    }
  }

  if (metricsEl) {
    const phaseHtml = m.is3P
      ? `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L1 ${m.phaseAmps.L1.toFixed(1)}A</span>
         <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L2 ${m.phaseAmps.L2.toFixed(1)}A</span>
         <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L3 ${m.phaseAmps.L3.toFixed(1)}A</span>`
      : `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] font-mono ltr-num">L1 ${m.phaseAmps.L1.toFixed(1)}A</span>`;
    metricsEl.innerHTML = `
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
  const resetBtn = document.getElementById('btn-sim-reset');
  if (resetBtn) resetBtn.addEventListener('click', simResetAll);
  const mainBtn = document.getElementById('btn-sim-main');
  if (mainBtn) mainBtn.addEventListener('click', () => handleSimulationClick('panel', null));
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
