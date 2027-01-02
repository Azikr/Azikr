// Azikr CAD — Tab: בדיקות ותקן (Engineering Analysis, Voltage Drop, Zs, SI 61439 Thermal, Iz Derating, Auto-Fix & Inspection Protocol)
'use strict';


// =========================================================================
// STAGE 1 PRO ENGINEERING ENGINE: VOLTAGE DROP, PHASE OPTIMIZER & SMART WIZARD
// =========================================================================

// Compute realistic furthest cable run length (meters) for a circuit from all Floor Plans (points + routed conduits)
function getFloorPlanCircuitLengthM(circuitId) {
  if (!circuitId) return 0;
  let maxM = 0;
  const floors = ensureFloorPlans();
  floors.forEach((fl, floorIdx) => {
    const riseM = floorIdx * 3.5;
    (fl.conduits || []).forEach(cd => {
      if (cd.circuitId === circuitId) {
        const len = conduitLengthMeters(fl, cd) + riseM + 2.0;
        if (len > maxM) maxM = len;
      }
    });
    (fl.points || []).forEach(pt => {
      if (pt.circuitId === circuitId) {
        const len = estimateCableLengthMeters(fl, pt) + riseM;
        if (len > maxM) maxM = len;
      }
    });
  });
  return maxM > 0 ? Math.round(maxM) : 0;
}

// Israeli Standard Voltage Drop Calculator (Cu rho70=0.0217, Al rho70=0.0355, R*cosPhi + X*sinPhi, cumulative feeder ΔU%)
function calculateVoltageDrop(opts) {
  const cosPhi = (isFinite(Number(opts.cosPhi)) && Number(opts.cosPhi) >= 0.5 && Number(opts.cosPhi) <= 1.0) ? Number(opts.cosPhi) : 0.95;
  const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
  const is3P = Boolean(opts.is3P);
  const isLighting = Boolean(opts.isLighting);
  const lengthM = Math.max(0, Number(opts.lengthM) || 0);
  const conductor = opts.conductor === 'Al' ? 'Al' : 'Cu';
  const rho = conductor === 'Al' ? 0.0355 : 0.0217;
  const xPerM = 0.00008; // 0.08 mΩ/m cable reactance (relevant for >=16mm²)
  const sec = Math.max(0.5, Number(opts.crossSection) || 2.5);
  const amps = Math.max(1, Number(opts.amps) || 16);
  const kw = Math.max(0, Number(opts.kw) || 0);
  const upstreamDuPct = Math.max(0, Number(opts.upstreamDuPct) || 0);
  const vNom = is3P ? 400 : 230;
  // Design current Ib: from kW when specified, else 80% of breaker In
  const ib = kw > 0
    ? (is3P ? (kw * 1000) / (Math.sqrt(3) * 400 * cosPhi) : (kw * 1000) / (230 * cosPhi))
    : amps * 0.8;
  const factor = is3P ? Math.sqrt(3) : 2;
  const duForSec = (s) => lengthM > 0 ? (factor * lengthM * ib * ((rho / s) * cosPhi + xPerM * sinPhi)) : 0;
  const duV = duForSec(sec);
  const duPct = (duV / vNom) * 100;
  const totalDuPct = duPct + upstreamDuPct;
  const limitPct = isLighting ? 3.0 : 5.0;

  // Minimum standard cross-section meeting BOTH breaker ampacity & Israeli cumulative voltage drop limit
  const minByBreaker = minCrossSectionForBreaker(amps, conductor);
  let recommendedSec = CROSS_SECTIONS[CROSS_SECTIONS.length - 1];
  for (let i = 0; i < CROSS_SECTIONS.length; i++) {
    const cand = CROSS_SECTIONS[i];
    if (cand < minByBreaker) continue;
    const candPct = ((duForSec(cand) / vNom) * 100) + upstreamDuPct;
    if (candPct <= limitPct) {
      recommendedSec = cand;
      break;
    }
  }
  let severity = 'ok';
  if (totalDuPct > limitPct) severity = 'error';
  else if (!isLighting && totalDuPct > 3.5) severity = 'warning';

  return {
    lengthM,
    conductor,
    cosPhi,
    ib,
    duV,
    duPct,
    upstreamDuPct,
    totalDuPct,
    limitPct,
    recommendedSec,
    ok: totalDuPct <= limitPct,
    severity
  };
}

// =========================================================================
// ENGINEERING ANALYSIS & VALIDATION
// =========================================================================
function isEvCircuit(c) {
  if (!c) return false;
  return c.icon === 'ev' || /\bev\b|טעינ|רכב חשמלי/i.test(String(c.name || ''));
}

function getSldCircuitCode(c, origIdx, allCircuits) {
  if (isEvCircuit(c)) {
    let evOrd = 0;
    for (let i = 0; i <= origIdx && i < allCircuits.length; i++) {
      if (isEvCircuit(allCircuits[i])) evOrd++;
    }
    return `EV${Math.max(1, evOrd)}`;
  }
  return `C${origIdx + 1}`;
}

function shouldSuggestDedicatedRcbo(c, validRcdIds) {
  if (!c || c.device === 'Reserve' || c.device === 'RCBO') return { suggest: false, reason: '' };
  if (!validRcdIds || !validRcdIds.has(c.rcdGroupId)) return { suggest: false, reason: '' };
  if (isEvCircuit(c)) {
    return {
      suggest: true,
      isEv: true,
      reason: 'עמדת EV מחוברת לפחת קבוצתי — מומלץ להעביר ל-RCBO ייעודי (Type B/A) לבידוד תקלות.'
    };
  }
  if (Number(c.amps) >= 25 || Number(c.kw) >= 5.5) {
    return {
      suggest: true,
      isEv: false,
      reason: `מעגל בעל זרם/הספק גבוה (${c.amps}A / ${Number(c.kw || 0).toFixed(1)}kW) על פחת קבוצתי — מומלץ לשקול RCBO ייעודי למניעת ניתוק שאר המעגלים.`
    };
  }
  return { suggest: false, reason: '' };
}

// IEC 81346-2 Reference Designations: Protective breaker is ALWAYS -Q# (or -FC# for RCBO); Contactors (-KM) and Timers (-KT) are separate series modules!
function getIecDeviceTag(c, origIdx) {
  const n = origIdx + 1;
  if (!c) return `-Q${n}`;
  if (c.device === 'RCBO') return `-FC${n}`;
  return `-Q${n}`;
}

// IEC 60364-4-41 / Israeli Electricity Law Fault Loop Impedance (Zs) Validator (U0 = 230V, cMin = 0.95, 0.4s trip + TT Ra support)
function calculateZsLimit(c, meta, shortCircuit) {
  const m = meta || (typeof state !== 'undefined' && state && state.meta) || {};
  const amps = Math.max(1, Number(c && c.amps) || 16);
  const curve = String((c && c.curve) || 'C').toUpperCase();
  const mult = curve === 'Z' ? 3 : (curve === 'B' ? 5 : (curve === 'E' ? 6.25 : (curve === 'K' ? 12 : (curve === 'D' ? 20 : 10)))); // IEC/ABB magnetic trip multiplier
  const ia = amps * mult;
  const cMin = 0.95; // IEC 60364-4-41 voltage factor
  const zsMaxTn = (cMin * 230) / ia; // 0.4s trip limit (cMin * U0 / Ia)
  const isTT = String(m.earthing || '').toUpperCase() === 'TT';
  // Check if protected by RCD (30mA/300mA) in TT system: Ra <= 50 / IΔn (Israeli practice <= 100Ω for 30mA)
  let rcdMa = 0;
  if (c && c.device === 'RCBO') rcdMa = Number(c.rcdMa) || 30;
  else if (c && c.hasSeriesRcd) rcdMa = Number((c.seriesRcd && c.seriesRcd.ma) || 30);
  else if (c && typeof state !== 'undefined' && Array.isArray(state.rcdGroups)) {
    const grp = state.rcdGroups.find(g => g.id === c.rcdGroupId);
    if (grp) rcdMa = Number(grp.ma) || 30;
  }
  if (!rcdMa && m.hasMainRcd) rcdMa = Number((m.mainRcd && m.mainRcd.ma) || 300);
  const ttRcdProtected = isTT && rcdMa > 0;
  const zsMax = ttRcdProtected ? Math.min(100, 50 / (rcdMa / 1000)) : zsMaxTn;
  const zsField = zsMax * 0.8;   // Cold-conductor field test limit (0.8 safety factor)

  // Theoretical calculated Zs from IEC 60909 short-circuit engine
  const scC = (shortCircuit && shortCircuit.circuitMap && c) ? shortCircuit.circuitMap.get(c.id) : null;
  const zsCalc = (scC && scC.ikEndA > 0) ? ((cMin * 230) / scC.ikEndA) : null;

  // Read BOTH c.zsOhm (Inspection Modal / Table) and c.zs (Inspector) seamlessly
  const rawVal = (c && c.zsOhm !== undefined && c.zsOhm !== '') ? c.zsOhm : (c ? c.zs : '');
  const rawStr = String(rawVal ?? '').trim().replace(',', '.');
  const parsed = rawStr !== '' ? Number(rawStr) : NaN;
  const hasVal = Number.isFinite(parsed) && parsed > 0;
  let status = 'none'; // 'none' | 'ok' | 'warning' | 'error'
  if (hasVal) {
    if (parsed > zsMax) status = 'error';
    else if (parsed > zsField) status = 'warning';
    else status = 'ok';
  }
  return { amps, curve, mult, ia, zsMax, zsField, zsCalc, isTT, ttRcdProtected, rcdMa, measured: hasVal ? parsed : null, status };
}

// SI 61439-1/2 / IEC 60890 Cabinet Thermal Power Dissipation Calculator (Watts)
function calculatePanelThermal(maxPhaseDemand, totalKw) {
  const rdf = Math.max(0.4, Math.min(1, Number(state.meta.diversityFactor) || 0.7));
  const rdf2 = rdf * rdf;
  const mb = state.meta.mainBreaker || { poles: '3P', amps: 40, type: 'MCB' };
  const mbIn = Math.max(16, Number(mb.amps) || 40);
  const mbPoles = (mb.poles === '4P' || mb.poles === '3P+N') ? 4 : (mb.poles === '3P' ? 3 : (mb.poles === '2P' || mb.poles === '1P+N' ? 2 : 1));
  const mbRatedPerPole = mbIn <= 25 ? 2.1 : (mbIn <= 40 ? 2.9 : (mbIn <= 63 ? 4.2 : 6.8));
  const mbLoadRatio = Math.min(1.15, Math.max(0.25, (Number(maxPhaseDemand) || 0) / mbIn));
  const mainWatts = mbRatedPerPole * Math.min(3, mbPoles) * (mbLoadRatio * mbLoadRatio);

  // RCDs (Main Selective + Group RCDs)
  let rcdWatts = 0;
  const rcdLoss = (poles, amps, loadFrac) => {
    const p = (poles === '4P') ? 3 : 2;
    const perPole = amps <= 40 ? 1.1 : (amps <= 63 ? 1.7 : 2.5);
    return perPole * p * Math.max(0.2, loadFrac * loadFrac);
  };
  if (state.meta.hasMainRcd) {
    const mr = getMainRcd();
    rcdWatts += rcdLoss(mr.poles, mr.amps, mbLoadRatio);
  }
  state.rcdGroups.forEach(g => {
    rcdWatts += rcdLoss(g.poles || '4P', Number(g.amps) || 40, Math.min(0.85, rdf));
  });

  // Outgoing Circuits (MCB / RCBO / Contactor / Timer)
  let circWatts = 0;
  let usedMods = mbPoles + (state.meta.hasMainRcd ? 4 : 0) + (state.meta.hasTransferSwitch ? 4 : 0)
    + (state.meta.hasSpd ? (state.meta.systemType === '3P' ? 4 : 2) : 0)
    + (state.meta.hasPhaseRelay ? 2 : 0) + (state.meta.hasMeter ? 4 : 0);
  state.rcdGroups.forEach(g => { usedMods += (g.poles === '4P' ? 4 : 2); });
  const effDbsThermal = typeof getEffectiveDistBlocks === 'function'
    ? getEffectiveDistBlocks(state)
    : (Array.isArray(state.meta.distBlocks) ? state.meta.distBlocks : []);
  effDbsThermal.forEach(db => {
    const spec = typeof getDistBlockSpec === 'function' ? getDistBlockSpec(db.model) : { mods: 4 };
    usedMods += (Number(spec.mods) || 4);
  });
  let ctrlWatts = 0;
  const ctrlModsThermal = typeof getControlModules === 'function' ? getControlModules(state) : [];
  ctrlModsThermal.forEach(cm => {
    const spec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(cm.type) : { mods: 1 };
    if (spec.kind === 'contactor' && typeof resolveAbbContactorSpec === 'function') {
      const defAmps = parseInt(spec.rating, 10) || (spec.mods >= 3 ? 40 : 25);
      const kmAbb = resolveAbbContactorSpec({
        amps: Number(cm.amps) || defAmps,
        opMode: cm.opMode || 'ESB',
        contacts: cm.contacts || (spec.mods >= 3 ? '4NO' : '2NO'),
        coilV: cm.coilV || '230V AC/DC'
      });
      usedMods += kmAbb.dinModules;
      ctrlWatts += kmAbb.totalPowerLossW * rdf2;
    } else {
      usedMods += (Number(spec.mods) || 1);
    }
  });

  state.circuits.forEach(c => {
    const cIs3P = isThreePhasePoles(c.poles);
    const cMods = cIs3P ? (c.poles === '4P' || c.poles === '3P+N' ? 4 : 3) : (c.poles === '2P' || c.poles === '1P+N' ? 2 : 1);
    usedMods += (c.device === 'RCBO' ? Math.max(2, cMods) : cMods);
    if (c.device === 'Reserve') return;
    const cIn = Math.max(6, Number(c.amps) || 16);
    const kw = Math.max(0, Number(c.kw) || 0);
    const cCos = getCircuitCosPhi(c);
    const iCalc = cIs3P ? (kw * 1000) / (Math.sqrt(3) * 400 * cCos) : (kw * 1000) / (230 * cCos);
    const loadFrac = Math.min(1.1, iCalc / cIn);
    const ratedPerPole = cIn <= 10 ? 1.8 : (cIn <= 16 ? 2.4 : (cIn <= 25 ? 3.1 : (cIn <= 40 ? 3.9 : 5.2)));
    const activePoles = cIs3P ? 3 : 1;
    let w = ratedPerPole * activePoles * (loadFrac * loadFrac) * rdf2;
    if (c.device === 'RCBO') w += 0.9;
    if (c.device === 'Contactor' || c.device === 'TimerContactor') {
      if (typeof resolveAbbContactorSpec === 'function') {
        const kmAbb = resolveAbbContactorSpec({
          amps: Number(c.kmAmps) || Math.max(25, Number(c.amps) || 25),
          opMode: c.kmOpMode || 'ESB',
          contacts: c.kmContacts || (cIs3P ? '4NO' : '2NO'),
          coilV: c.kmCoilV || '230V AC/DC'
        });
        usedMods += kmAbb.dinModules;
        w += kmAbb.coilHoldW + (activePoles * kmAbb.powerLossPerPoleW * (loadFrac * loadFrac) * rdf2);
      } else {
        w += 2.2;
      }
    }
    if (c.device === 'Timer' || c.device === 'TimerContactor') w += 0.8;
    circWatts += w;
  });

  const auxWatts = (state.meta.hasMeter ? 1.5 : 0) + (state.meta.hasPhaseRelay ? 1.2 : 0) + ctrlWatts;
  const wiringWatts = (mainWatts + rcdWatts + circWatts) * 0.15;
  const totalWatts = mainWatts + rcdWatts + circWatts + auxWatts + wiringWatts;

  // Standard residential/commercial/industrial enclosure thermal capacity (IEC 60890 / SI 61439-3, up to 240M)
  const cols = Number(ui.panelCols) || 18;
  const autoRows = Math.max(1, Math.ceil((Math.max(usedMods, 6) * 1.25) / cols));
  const effRows = Number(ui.panelRows) > 0 ? Math.max(autoRows, Number(ui.panelRows)) : autoRows;
  const enclosureMods = effRows * cols;
  const capTable = [
    [12, 22], [18, 28], [24, 34], [36, 46], [48, 58], [54, 64], [72, 80], [96, 102],
    [108, 118], [120, 132], [144, 155], [192, 195], [240, 235]
  ];
  let maxWatts = 250;
  for (const [mSz, cap] of capTable) {
    if (enclosureMods <= mSz) { maxWatts = cap; break; }
  }
  const loadPct = maxWatts > 0 ? (totalWatts / maxWatts) * 100 : 0;
  const ok = totalWatts <= maxWatts;
  const severity = totalWatts > maxWatts ? 'error' : (loadPct > 80 ? 'warning' : 'ok');
  return {
    totalWatts,
    maxWatts,
    loadPct,
    ok,
    severity,
    rdf,
    enclosureMods,
    breakdown: { mainWatts, rcdWatts, circWatts, auxWatts, wiringWatts }
  };
}

// Priority 2: IEC 60364-5-52 / Israeli Electricity Law Cable Ampacity Derating (Ib <= In <= Iz)
function calculateCableIz(c, meta) {
  const m = meta || state.meta || {};
  const cIs3P = isThreePhasePoles(c.poles);
  const sec = Number(c.crossSection) || 2.5;
  const amps = Number(c.amps) || 16;
  const kw = Math.max(0, Number(c.kw) || 0);
  const cosPhi = getCircuitCosPhi(c);
  const ib = cIs3P ? (kw * 1000) / (Math.sqrt(3) * 400 * cosPhi) : (kw * 1000) / (230 * cosPhi);

  // Base copper PVC 70°C ampacity Iz0 in concealed conduit (Method B1, IEC 60364-5-52 Table B.52.4, up to 120mm²)
  const base1P = { 1.5: 17.5, 2.5: 24, 4: 32, 6: 41, 10: 57, 16: 76, 25: 101, 35: 125, 50: 151, 70: 192, 95: 232, 120: 269 };
  const base3P = { 1.5: 15.5, 2.5: 21, 4: 28, 6: 36, 10: 50, 16: 68, 25: 89, 35: 110, 50: 134, 70: 171, 95: 207, 120: 239 };
  const table = cIs3P ? base3P : base1P;

  const cableStr = String(c.cableType || '');
  const isXlpe = /XLPE|N2XY|FRLS/i.test(cableStr);
  const insulMult = isXlpe ? 1.22 : 1.0;
  const condMult = c.conductor === 'Al' ? 0.78 : 1.0;

  const inst = String(c.install || 'צינור סמוי');
  let methodCode = 'B1';
  let methodMult = 1.0;
  if (inst.includes('תעלת')) { methodCode = 'B2'; methodMult = 0.92; }
  else if (inst.includes('גלויה')) { methodCode = 'C'; methodMult = 1.15; }
  else if (inst.includes('תת-קרקעי')) { methodCode = 'D'; methodMult = 1.20; }

  const ambTemp = Number(m.ambientTempC) || 30;
  const ktMapPvc = { 30: 1.0, 35: 0.94, 40: 0.87, 45: 0.79 };
  const ktMapXlpe = { 30: 1.0, 35: 0.96, 40: 0.91, 45: 0.87 };
  const kt = (isXlpe ? ktMapXlpe[ambTemp] : ktMapPvc[ambTemp]) || 1.0;

  const grp = Number(m.cableGrouping) || 1;
  const kgMap = { 1: 1.0, 2: 0.80, 3: 0.70, 4: 0.65, 6: 0.57 };
  const kg = kgMap[grp] || 1.0;

  const calcForSec = (s) => {
    const iz0 = table[s] || 24;
    return iz0 * insulMult * condMult * methodMult * kt * kg;
  };

  const iz = calcForSec(sec);
  const minRuleSec = minCrossSectionForBreaker(amps, c.conductor === 'Al' ? 'Al' : 'Cu');
  const recSec = CROSS_SECTIONS.find(s => s >= minRuleSec && calcForSec(s) >= amps) || 120;
  const okInIz = amps <= iz + 0.05;
  const okIbIn = ib <= amps + 0.1;

  return {
    ib,
    inAmps: amps,
    iz,
    kt,
    kg,
    ambTemp,
    grouping: grp,
    methodCode,
    isXlpe,
    peMinSec: typeof minPeCrossSection === 'function' ? minPeCrossSection(sec) : sec,
    ok: okInIz && okIbIn,
    okInIz,
    okIbIn,
    recommendedSec: recSec
  };
}

function nextStdRcdRating(minAmps) {
  return [25, 40, 63, 80, 100, 125].find(a => a >= minAmps) || 125;
}

function getCircuitCosPhi(c) {
  const explicit = Number(c && c.cosPhi);
  if (isFinite(explicit) && explicit >= 0.5 && explicit <= 1.0) return explicit;
  const icon = String((c && c.icon) || '').toLowerCase();
  const name = String((c && c.name) || '');
  if (icon === 'boiler' || icon === 'oven' || icon === 'heater' || /דוד|תנור|כיריים|חימום|מייבש/.test(name)) return 1.0;
  if (icon === 'ac' || icon === 'motor' || icon === 'pump' || /מזגן|מיזוג|vrf|מנוע|משאבה|מעלית|מדחס/i.test(name)) return 0.85;
  if (icon === 'ev' || /טעינה|\bev\b/i.test(name)) return 0.98;
  return 0.95;
}

function analyzePanel() {
  const cosPhi = 0.95;
  const is3P = state.meta.systemType === '3P';
  const df = Number(state.meta.diversityFactor) || 0.7;

  let totalKw = 0;
  let totalKvar = 0;
  const phaseKw = { L1: 0, L2: 0, L3: 0 };
  const phaseAmpsNominal = { L1: 0, L2: 0, L3: 0 };
  const circuitIssues = new Map(); // circuitId -> [{severity, msg}]
  const vdMap = new Map();         // circuitId -> voltage drop result
  const zsMap = new Map();         // circuitId -> Zs loop impedance check
  const izMap = new Map();         // circuitId -> IEC 60364-5-52 ampacity check
  const issues = [];

  const mainIn = Number(state.meta.mainBreaker.amps) || 40;
  const mainRcd = state.meta.hasMainRcd ? getMainRcd() : null;

  // Stage 2 (v209): Israeli Electricity Law Main Incoming Feeder Validation (Iz, min section, PE, ΔU_feeder)
  const incomingStr = String(state.meta.incomingCable || (is3P ? 'NYY 5x10mm²' : 'NYY 3x10mm²'));
  const incomingCond = /\bAl\b|אלומיניום/i.test(incomingStr) ? 'Al' : 'Cu';
  const incomingSec = typeof parseCableCrossSectionMm2 === 'function'
    ? parseCableCrossSectionMm2(incomingStr, mainIn >= 63 ? 16 : 10)
    : 10;
  const feederLenM = Math.max(1, Number(state.meta.feederLengthM) || 12);
  const incomingVirtual = {
    poles: is3P ? '3P' : '1P',
    amps: mainIn,
    crossSection: incomingSec,
    cableType: incomingStr,
    conductor: incomingCond,
    install: 'צינור סמוי',
    kw: 0
  };
  const incomingIz = calculateCableIz(incomingVirtual, state.meta);
  const incomingReqSec = minCrossSectionForBreaker(mainIn, incomingCond);
  const incomingVd = calculateVoltageDrop({
    lengthM: feederLenM,
    kw: 0,
    amps: mainIn,
    is3P,
    crossSection: incomingSec,
    conductor: incomingCond,
    cosPhi: 0.95,
    isLighting: false
  });
  const incomingPeMin = typeof minPeCrossSection === 'function' ? minPeCrossSection(incomingSec) : incomingSec;
  const incomingFeeder = {
    cable: incomingStr,
    conductor: incomingCond,
    crossSection: incomingSec,
    reqSec: Math.max(incomingReqSec, incomingIz.recommendedSec),
    peMinSec: incomingPeMin,
    iz: incomingIz.iz,
    duPct: incomingVd.duPct,
    duV: incomingVd.duV,
    lengthM: feederLenM,
    ok: incomingSec >= incomingReqSec && incomingIz.okInIz
  };
  if (!incomingFeeder.ok) {
    const recS = incomingFeeder.reqSec;
    issues.push({
      severity: 'error',
      target: { kind: 'panel', id: null },
      msg: `כבל הזנה ראשי (${incomingStr}): חתך ${incomingSec}mm² אינו מספיק למפסק ראשי ${mainIn}A (Iz=${incomingIz.iz.toFixed(1)}A, נדרש ≥${recS}mm² ${incomingCond} + הארקה ${minPeCrossSection(recS)}mm² לפי חוק החשמל).`,
      fix: { kind: 'upgrade_incoming_cable', sec: recS, label: `שדרג כבל הזנה ל-${recS}mm²` }
    });
  } else if (incomingVd.duPct > 1.5) {
    issues.push({
      severity: 'warning',
      target: { kind: 'panel', id: null },
      msg: `מפל מתח בכבל ההזנה הראשי גבוה (${incomingVd.duPct.toFixed(1)}% באורך ${feederLenM}m) — מצמצם את יתרת מפל המתח המותרת למעגלים הסופיים.`
    });
  }

  // Mission 3: IEC 60909 Short-Circuit Current (Ik3/Ik1), Breaking Capacity (Icu) & Selectivity
  const shortCircuit = typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null;
  if (shortCircuit && !shortCircuit.mainIcuOk) {
    issues.push({
      severity: 'error',
      target: { kind: 'panel', id: null },
      msg: `כושר ניתוק מפסק ראשי Q0 (${shortCircuit.mainKa}kA) נמוך מזרם הקצר בלוח (${shortCircuit.busMaxIkKa.toFixed(2)}kA) — חובה לשדרג ל-${shortCircuit.requiredMainKa}kA!`,
      fix: { kind: 'upgrade_main_ka', ka: shortCircuit.requiredMainKa, label: `שדרג Q0 ל-${shortCircuit.requiredMainKa}kA` }
    });
  }

  // Validate optional Main Selective RCD + Selectivity vs Downstream RCDs + Type AC prohibition
  if (mainRcd) {
    if (mainRcd.amps < mainIn) {
      const targetA = nextStdRcdRating(mainIn);
      issues.push({
        severity: 'error',
        target: { kind: 'panel', id: null },
        msg: `פחת ראשי -F0 (${mainRcd.amps}A) קטן מהמפסק הראשי (${mainIn}A) — חריגה מחוק החשמל (אין הגנה מעומס יתר לפחת)!`,
        fix: { kind: 'upgrade_main_rcd_amps', amps: targetA, label: `שדרג ל-${targetA}A` }
      });
    }
    if (String(mainRcd.type || '').toUpperCase() === 'AC') {
      issues.push({
        severity: 'error',
        target: { kind: 'panel', id: null },
        msg: `פחת ראשי -F0 מוגדר כ-Type AC — אסור לשימוש לפי חוק החשמל בישראל (נדרש Type A או Type S).`,
        fix: { kind: 'upgrade_main_rcd_type_a', label: 'שנה ל-Type A' }
      });
    }
    if (!is3P && mainRcd.poles === '4P') {
      issues.push({
        severity: 'warning',
        target: { kind: 'panel', id: null },
        msg: `פחת ראשי מוגדר כ-4P בלוח חד-פאזי (מומלץ 2P).`,
        fix: { kind: 'set_main_rcd_2p', label: 'שנה ל-2P' }
      });
    }
    const hasDownstreamRcd = state.rcdGroups.length > 0 || state.circuits.some(c => c.device === 'RCBO' || c.hasSeriesRcd);
    const maxChildMa = Math.max(
      30,
      ...state.rcdGroups.map(g => Number(g.ma) || 30),
      ...state.circuits.filter(c => c.device === 'RCBO').map(c => Number(c.rcdMa) || 30)
    );
    if (hasDownstreamRcd && (mainRcd.type !== 'S' || Number(mainRcd.ma) < maxChildMa * 3)) {
      const reqMa = maxChildMa * 3 <= 100 ? 100 : 300;
      issues.push({
        severity: 'warning',
        target: { kind: 'panel', id: null },
        msg: `חוסר סלקטיביות פחת: פחת ראשי ${mainRcd.ma}mA Type ${mainRcd.type} אינו סלקטיבי מול פחתי המשנה (${maxChildMa}mA) — נדרש ≥${reqMa}mA Type S.`,
        fix: { kind: 'set_main_rcd_selective', ma: 300, label: 'הגדר 300mA Type S' }
      });
    }
  }

  // Validate RCD ratings vs Main Breaker OR downstream MCB phase sum (IEC 61008 / Israeli Electricity Law) + Type AC prohibition
  const validRcdMap = new Map(state.rcdGroups.map(g => [g.id, g]));
  state.rcdGroups.forEach(g => {
    const gAmps = Number(g.amps) || 40;
    const kids = state.circuits.filter(c => c.rcdGroupId === g.id && c.device !== 'Reserve' && c.device !== 'RCBO');
    const phaseSums = { L1: 0, L2: 0, L3: 0 };
    kids.forEach(c => {
      const a = Number(c.amps) || 16;
      if (isThreePhasePoles(c.poles)) { phaseSums.L1 += a; phaseSums.L2 += a; phaseSums.L3 += a; }
      else {
        const ph = (is3P && ['L1', 'L2', 'L3'].includes(c.phase)) ? c.phase : 'L1';
        phaseSums[ph] += a;
      }
    });
    const maxPhaseMcbSum = is3P ? Math.max(phaseSums.L1, phaseSums.L2, phaseSums.L3) : phaseSums.L1;
    if (gAmps < mainIn && (maxPhaseMcbSum === 0 || gAmps < maxPhaseMcbSum)) {
      const targetA = nextStdRcdRating(Math.min(mainIn, maxPhaseMcbSum > 0 ? maxPhaseMcbSum : mainIn));
      const isHardErr = maxPhaseMcbSum > gAmps || kids.length === 0;
      issues.push({
        severity: isHardErr ? 'error' : 'warning',
        target: { kind: 'rcd', id: g.id },
        msg: `ממסר פחת "${g.name}" (${gAmps}A) אינו מוגן מעומס יתר (ראשי ${mainIn}A${maxPhaseMcbSum > 0 ? `, סכום מא"זים בפאזה ${maxPhaseMcbSum}A` : ''}) — לפי חוק החשמל נדרש ≥${targetA}A.`,
        fix: { kind: 'upgrade_rcd_amps', rcdId: g.id, amps: targetA, label: `שדרג ל-${targetA}A` }
      });
    }
    if (String(g.type || '').toUpperCase() === 'AC') {
      issues.push({
        severity: 'error',
        target: { kind: 'rcd', id: g.id },
        msg: `פחת "${g.name}" מוגדר כ-Type AC — אסור לשימוש לפי חוק החשמל בישראל (נדרש Type A לפחות).`,
        fix: { kind: 'upgrade_rcd_type_a', rcdId: g.id, label: 'שנה ל-Type A' }
      });
    }
    if (!is3P && (g.poles === '4P')) {
      issues.push({
        severity: 'warning',
        target: { kind: 'rcd', id: g.id },
        msg: `פחת "${g.name}" מוגדר כ-4P בלוח חד-פאזי (מומלץ 2P).`,
        fix: { kind: 'set_rcd_2p', rcdId: g.id, label: 'שנה ל-2P' }
      });
    }
  });

  // Validate each circuit & accumulate phase loads
  state.circuits.forEach((c, idx) => {
    if (c.device === 'Reserve') return;
    const cNum = idx + 1;
    const kw = Math.max(0, Number(c.kw) || 0);
    totalKw += kw;

    const cList = [];
    const devHe = c.device === 'MCCB' ? 'מאמ"ת' : (c.device === 'RCBO' ? 'משולב פחת' : 'מא"ז');
    const reqSec = minCrossSectionForBreaker(Number(c.amps), c.conductor === 'Al' ? 'Al' : 'Cu');
    const izRes = calculateCableIz(c, state.meta);
    izMap.set(c.id, izRes);

    if (Number(c.crossSection) < reqSec) {
      const recS = Math.max(reqSec, izRes.recommendedSec);
      const msg = `מעגל ${cNum} (${c.name}): ${devHe} ${c.amps}A דורש חתך מוליך ≥ ${reqSec}mm² (נבחר ${c.crossSection}mm²).`;
      cList.push({ severity: 'error', msg });
      issues.push({
        severity: 'error',
        target: { kind: 'circuit', id: c.id },
        msg,
        fix: { kind: 'upgrade_cable_sec', circuitId: c.id, sec: recS, label: `הגדל ל-${recS}mm²` }
      });
    } else if (!izRes.okInIz) {
      const msg = `מעגל ${cNum} (${c.name}): לאחר מקדמי הפחתה (kt=${izRes.kt.toFixed(2)}, kg=${izRes.kg.toFixed(2)}) הזרם המתמיד Iz=${izRes.iz.toFixed(1)}A קטן מהמבטח In=${c.amps}A — נדרש ${izRes.recommendedSec}mm².`;
      cList.push({ severity: 'error', msg });
      issues.push({
        severity: 'error',
        target: { kind: 'circuit', id: c.id },
        msg,
        fix: { kind: 'upgrade_cable_sec', circuitId: c.id, sec: izRes.recommendedSec, label: `הגדל ל-${izRes.recommendedSec}mm²` }
      });
    }

    if (!izRes.okIbIn) {
      const msg = `מעגל ${cNum} (${c.name}): זרם עבודה Ib=${izRes.ib.toFixed(1)}A עובר את זרם המבטח In=${c.amps}A.`;
      cList.push({ severity: 'warning', msg });
      issues.push({ severity: 'warning', target: { kind: 'circuit', id: c.id }, msg });
    }

    if (Number(c.amps) > mainIn) {
      const msg = `מעגל ${cNum} (${c.name}): זרם ${devHe} (${c.amps}A) גדול מהמפסק הראשי (${mainIn}A).`;
      cList.push({ severity: 'error', msg });
      issues.push({ severity: 'error', target: { kind: 'circuit', id: c.id }, msg });
    } else if (!shortCircuit && Number(c.amps) >= mainIn * 0.8 && mainIn >= 25 && c.icon !== 'subpanel') {
      const msg = `סלקטיביות עומס: מעגל ${cNum} (${c.name}) עם מבטח ${c.amps}A קרוב מאוד למפסק הראשי (${mainIn}A) — קצר עלול להקפיץ גם את הראשי.`;
      cList.push({ severity: 'warning', msg });
      issues.push({ severity: 'warning', target: { kind: 'circuit', id: c.id }, msg });
    }

    const cIs3P = isThreePhasePoles(c.poles);
    if (!is3P && cIs3P) {
      const msg = `מעגל ${cNum} (${c.name}): מוגדר תלת-פאזי (${c.poles}) בתוך לוח חד-פאזי.`;
      cList.push({ severity: 'error', msg });
      issues.push({ severity: 'error', target: { kind: 'circuit', id: c.id }, msg });
    }

    if (cIs3P && c.cores < 4) {
      const msg = `מעגל ${cNum} (${c.name}): מעגל תלת-פאזי דורש כבל 4 או 5 גידים (נבחר ${c.cores}).`;
      cList.push({ severity: 'warning', msg });
      issues.push({
        severity: 'warning',
        target: { kind: 'circuit', id: c.id },
        msg,
        fix: { kind: 'upgrade_3p_cores', circuitId: c.id, label: 'שנה ל-5 גידים' }
      });
    }

    const hasSeriesRcd = Boolean(c.hasSeriesRcd && c.device !== 'RCBO');
    const sr = hasSeriesRcd ? getSeriesRcd(c) : null;
    if (sr) {
      if (sr.amps < Number(c.amps)) {
        const targetA = nextStdRcdRating(Number(c.amps));
        const msg = `מעגל ${cNum} (${c.name}): פחת טורי (${sr.amps}A) קטן מזרם ה${devHe} (${c.amps}A).`;
        cList.push({ severity: 'error', msg });
        issues.push({
          severity: 'error',
          target: { kind: 'circuit', id: c.id },
          msg,
          fix: { kind: 'upgrade_series_rcd_amps', circuitId: c.id, amps: targetA, label: `שדרג ל-${targetA}A` }
        });
      }
      if (String(sr.type || '').toUpperCase() === 'AC') {
        const msg = `מעגל ${cNum} (${c.name}): פחת טורי Type AC אסור לפי חוק החשמל בישראל (נדרש Type A לפחות).`;
        cList.push({ severity: 'error', msg });
        issues.push({
          severity: 'error',
          target: { kind: 'circuit', id: c.id },
          msg,
          fix: { kind: 'upgrade_series_rcd_type_a', circuitId: c.id, label: 'שנה ל-Type A' }
        });
      }
      const parentRcd = validRcdMap.get(c.rcdGroupId);
      if (parentRcd && Number(parentRcd.ma) <= 30 && sr.ma <= 30) {
        const msg = `מעגל ${cNum} (${c.name}): מחובר גם לקבוצת פחת ${parentRcd.ma}mA וגם לפחת טורי ${sr.ma}mA — להפרדה מלאה העבר להזנה ישירה.`;
        cList.push({ severity: 'warning', msg });
        issues.push({
          severity: 'warning',
          target: { kind: 'circuit', id: c.id },
          msg,
          fix: { kind: 'detach_double_rcd', circuitId: c.id, label: 'העבר להזנה ישירה' }
        });
      }
    }
    if (c.device === 'RCBO' && String(c.rcdType || 'A').toUpperCase() === 'AC') {
      const msg = `מעגל ${cNum} (${c.name}): משולב פחת-מא"ז (RCBO) מוגדר Type AC — אסור לפי חוק החשמל בישראל (נדרש Type A לפחות).`;
      cList.push({ severity: 'error', msg });
      issues.push({
        severity: 'error',
        target: { kind: 'circuit', id: c.id },
        msg,
        fix: { kind: 'upgrade_rcbo_type_a', circuitId: c.id, label: 'שנה ל-Type A' }
      });
    }

    const hasMain30mA = Boolean(mainRcd && mainRcd.ma <= 30);
    if (!validRcdMap.has(c.rcdGroupId) && c.device !== 'RCBO' && !hasSeriesRcd && !hasMain30mA && c.icon !== 'subpanel') {
      const isMandatory30mA = c.icon === 'socket' || c.icon === 'boiler' || isEvCircuit(c)
        || /שקע|רחצה|אמבט|מטבח|חצר|גינה|כביסה|מדיח|דוד/.test(String(c.name || ''));
      const sev30 = isMandatory30mA ? 'error' : 'warning';
      const msg = mainRcd
        ? `מעגל ${cNum} (${c.name}): משויך לפחת ראשי -F0 (${mainRcd.ma}mA ${mainRcd.type || 'S'}) — ${isMandatory30mA ? 'חובה לפי חוק החשמל הגנת פחת 30mA!' : 'להגנת אדם נדרש 30mA.'}`
        : `מעגל ${cNum} (${c.name}): אינו מוגן בפחת 30mA — ${isMandatory30mA ? 'חובה לפי חוק החשמל לשקעים/חדרים רטובים/דוד/EV!' : 'בדוק דרישת הגנת פחת 30mA.'}`;
      cList.push({ severity: sev30, msg });
      issues.push({
        severity: sev30,
        target: { kind: 'circuit', id: c.id },
        msg,
        fix: { kind: 'assign_rcd', circuitId: c.id, label: 'שייך לפחת 30mA' }
      });
    }

    // EV Charger Israeli Standard check (Type B RCD/RCBO + dedicated isolation off Group RCD)
    if (isEvCircuit(c)) {
      const grp = validRcdMap.get(c.rcdGroupId);
      const hasTypeB = (sr && sr.type === 'B') || (grp && grp.type === 'B') || (c.device === 'RCBO' && c.rcdType === 'B');
      if (!hasTypeB) {
        const msg = `מעגל ${cNum} (${c.name}): עמדת טעינה EV דורשת פחת Type B (או Type A עם גילוי זליגת 6mA DC מובנה בעמדה).`;
        cList.push({ severity: 'warning', msg });
        issues.push({
          severity: 'warning',
          target: { kind: 'circuit', id: c.id },
          msg,
          fix: { kind: 'convert_ev_rcbo_b', circuitId: c.id, label: 'הפוך ל-RCBO Type B' }
        });
      }
      if (grp && c.device !== 'RCBO') {
        const msg = `מעגל ${cNum} (${c.name}): עמדת EV מחוברת לפחת קבוצתי "${grp.name}" — מומלץ להעביר ל-RCBO ייעודי לבידוד תקלות.`;
        cList.push({ severity: 'warning', msg });
        issues.push({
          severity: 'warning',
          target: { kind: 'circuit', id: c.id },
          msg,
          fix: { kind: 'convert_ev_rcbo_b', circuitId: c.id, label: 'הפוך ל-RCBO Type B' }
        });
      }
    }

    // Voltage Drop calculation (uses circuit cosφ, reactance X, and cumulative feeder ΔU% per Israeli Electricity Law)
    const fpAutoLen = getFloorPlanCircuitLengthM(c.id);
    const explicitLen = Number(c.lengthM) || 0;
    const effLen = explicitLen > 0 ? explicitLen : (fpAutoLen > 0 ? fpAutoLen : 15);
    const cCosForVd = getCircuitCosPhi(c);
    const vd = calculateVoltageDrop({
      lengthM: effLen,
      kw,
      amps: Number(c.amps) || 16,
      is3P: cIs3P,
      crossSection: Number(c.crossSection) || 2.5,
      conductor: c.conductor === 'Al' ? 'Al' : 'Cu',
      cosPhi: cCosForVd,
      upstreamDuPct: incomingVd.duPct,
      isLighting: c.icon === 'lighting'
    });
    vd.lenSource = explicitLen > 0 ? 'manual' : (fpAutoLen > 0 ? 'floorplan' : 'default');
    vd.fpAutoLen = fpAutoLen;
    vdMap.set(c.id, vd);

    if (!vd.ok) {
      const recS = Math.max(Number(c.crossSection), vd.recommendedSec);
      const msg = `מעגל ${cNum} (${c.name}): מפל מתח מצטבר חורג ${vd.totalDuPct.toFixed(1)}% (מעגל ${vd.duPct.toFixed(1)}% + הזנה ${incomingVd.duPct.toFixed(1)}%, מותר ≤${vd.limitPct}%) — מומלץ להגדיל חתך ל-${recS}mm².`;
      cList.push({ severity: 'error', msg });
      issues.push({
        severity: 'error',
        target: { kind: 'circuit', id: c.id },
        msg,
        fix: { kind: 'upgrade_cable_sec', circuitId: c.id, sec: recS, label: `הגדל ל-${recS}mm²` }
      });
    } else if (vd.severity === 'warning') {
      const recS = Math.max(Number(c.crossSection), vd.recommendedSec);
      const msg = `מעגל ${cNum} (${c.name}): מפל מתח מצטבר גבוה יחסית ${vd.totalDuPct.toFixed(1)}% (מעגל ${vd.duPct.toFixed(1)}% + הזנה ${incomingVd.duPct.toFixed(1)}%) — לשקול הגדלת חתך ל-${recS}mm².`;
      cList.push({ severity: 'warning', msg });
      issues.push({
        severity: 'warning',
        target: { kind: 'circuit', id: c.id },
        msg,
        ...(recS > Number(c.crossSection) ? { fix: { kind: 'upgrade_cable_sec', circuitId: c.id, sec: recS, label: `הגדל ל-${recS}mm²` } } : {})
      });
    }

    // IEC 60364-4-41 Fault Loop Impedance (Zs) verification against breaker magnetic trip curve (B/C/D) + TT support
    const zsRes = calculateZsLimit(c, state.meta, shortCircuit);
    zsMap.set(c.id, zsRes);
    if (zsRes.status === 'error') {
      const canCurveB = (c.curve || 'C') !== 'B';
      const msg = `מעגל ${cNum} (${c.name}): עכבת לולאת תקלה Zs = ${zsRes.measured.toFixed(2)}Ω חורגת מהמקסימום המותר ${zsRes.zsMax.toFixed(2)}Ω למא"ז ${c.amps}A ${c.curve} (Ia=${zsRes.ia}A) — לא ינותק תוך 0.4 שניות!`;
      cList.push({ severity: 'error', msg });
      issues.push({
        severity: 'error',
        target: { kind: 'circuit', id: c.id },
        msg,
        ...(canCurveB ? { fix: { kind: 'upgrade_curve_b', circuitId: c.id, label: 'שנה לאופיין B' } } : {})
      });
    } else if (zsRes.status === 'warning') {
      const canCurveB = (c.curve || 'C') !== 'B';
      const msg = `מעגל ${cNum} (${c.name}): עכבת לולאת תקלה Zs = ${zsRes.measured.toFixed(2)}Ω גבולית (מעל סף מדידה בשטח ${zsRes.zsField.toFixed(2)}Ω במקדם 0.8) — מומלץ לשפר הארקה או לעבור לאופיין B.`;
      cList.push({ severity: 'warning', msg });
      issues.push({
        severity: 'warning',
        target: { kind: 'circuit', id: c.id },
        msg,
        ...(canCurveB ? { fix: { kind: 'upgrade_curve_b', circuitId: c.id, label: 'שנה לאופיין B' } } : {})
      });
    }

    // Mission 3: Per-circuit Short-Circuit Icu, Far-End Magnetic Trip (Ia) & Selectivity vs Q0 + ABB Catalog Checks
    const scC = shortCircuit && shortCircuit.circuitMap ? shortCircuit.circuitMap.get(c.id) : null;
    if (scC) {
      if (!scC.icuOk) {
        const recSer = typeof recommendAbbSeries === 'function' ? recommendAbbSeries(scC.recommendedKa, c.amps) : 'S200M';
        const msg = `מעגל ${cNum} (${c.name}): כושר ניתוק מבטח (${scC.breakerKa}kA) נמוך מזרם הקצר בלוח (${scC.ikBreakerKa.toFixed(2)}kA) — חובה לשדרג ל-${scC.recommendedKa}kA (ABB ${recSer})!`;
        cList.push({ severity: 'error', msg });
        issues.push({
          severity: 'error',
          target: { kind: 'circuit', id: c.id },
          msg,
          fix: { kind: 'upgrade_circuit_ka', circuitId: c.id, ka: scC.recommendedKa, series: recSer, label: `שדרג ל-${recSer} (${scC.recommendedKa}kA)` }
        });
      }
      if (!scC.magTripOk) {
        const canCurveB = (c.curve || 'C') !== 'B';
        const msg = `מעגל ${cNum} (${c.name}): זרם קצר בקצה כבל Ik_min (${Math.round(scC.ikEndA)}A) < זרם ניתוק מגנטי Ia (${scC.iaTripA}A) — מומלץ לעבור לאופיין B או להגדיל חתך כבל.`;
        cList.push({ severity: 'warning', msg });
        issues.push({
          severity: 'warning',
          target: { kind: 'circuit', id: c.id },
          msg,
          ...(canCurveB ? { fix: { kind: 'upgrade_curve_b', circuitId: c.id, label: 'שנה לאופיין B' } } : {})
        });
      }
      if (scC.selectivity && scC.selectivity.status === 'none') {
        const msg = `מעגל ${cNum} (${c.name}): סלקטיביות: ${scC.selectivity.detail}`;
        cList.push({ severity: 'warning', msg });
        issues.push({
          severity: 'warning',
          target: { kind: 'circuit', id: c.id },
          msg
        });
      }
    }

    // v235: ABB Catalog Terminal Conductor Cross-Section Check (S200: ≤35mm² solid / 25mm² flex, SN201: ≤16mm², S800: ≤70mm²)
    if (c.device !== 'Reserve' && c.device !== 'MCCB' && typeof resolveAbbMcbSpec === 'function' && typeof checkAbbTerminalCapacity === 'function') {
      const cAbb = resolveAbbMcbSpec({ poles: c.poles, amps: c.amps, curve: c.curve || 'C', ka: c.ka || 6, abbSeries: c.abbSeries || 'auto' });
      const termChk = checkAbbTerminalCapacity(c.crossSection, cAbb);
      if (!termChk.ok) {
        const msg = `מעגל ${cNum} (${c.name}): חתך המוליך (${c.crossSection}mm²) גדול מקיבולת המהדק של ABB ${cAbb.shortModel} (מקס׳ ${termChk.maxSolid}mm² קשיח / ${termChk.maxFlex}mm² גמיש)!`;
        cList.push({ severity: 'error', msg });
        issues.push({
          severity: 'error',
          target: { kind: 'circuit', id: c.id },
          msg,
          ...(termChk.suggestedSeries ? { fix: { kind: 'upgrade_circuit_series', circuitId: c.id, series: termChk.suggestedSeries, label: `עבור לסדרת ${termChk.suggestedSeries}` } } : {})
        });
      } else if (termChk.warn) {
        const msg = `מעגל ${cNum} (${c.name}): חתך ${c.crossSection}mm² במהדק ABB ${cAbb.shortModel} מותר רק במוליך קשיח (≤${termChk.maxSolid}mm²) — מוליך גמיש מוגבל ל-${termChk.maxFlex}mm².`;
        cList.push({ severity: 'warning', msg });
        issues.push({
          severity: 'warning',
          target: { kind: 'circuit', id: c.id },
          msg
        });
      }
    }

    // Phase & P/Q/S accumulation (using per-circuit realistic cosφ)
    const cCos = getCircuitCosPhi(c);
    const cKvar = kw > 0 ? kw * Math.tan(Math.acos(Math.min(1, Math.max(0.5, cCos)))) : 0;
    totalKvar += cKvar;
    if (cIs3P) {
      const iPhase = (kw * 1000) / (Math.sqrt(3) * 400 * cCos);
      phaseAmpsNominal.L1 += iPhase;
      phaseAmpsNominal.L2 += iPhase;
      phaseAmpsNominal.L3 += iPhase;
      phaseKw.L1 += kw / 3;
      phaseKw.L2 += kw / 3;
      phaseKw.L3 += kw / 3;
    } else {
      const ph = is3P ? (['L1', 'L2', 'L3'].includes(c.phase) ? c.phase : 'L1') : 'L1';
      const iPhase = (kw * 1000) / (230 * cCos);
      phaseAmpsNominal[ph] += iPhase;
      phaseKw[ph] += kw;
    }

    if (cList.length) circuitIssues.set(c.id, cList);
  });

  const totalKva = Math.hypot(totalKw, totalKvar);
  const weightedCosPhi = totalKva > 0.001 ? Math.min(1, totalKw / totalKva) : cosPhi;

  const phaseAmpsDemand = {
    L1: phaseAmpsNominal.L1 * df,
    L2: phaseAmpsNominal.L2 * df,
    L3: phaseAmpsNominal.L3 * df
  };

  const maxPhaseDemand = is3P
    ? Math.max(phaseAmpsDemand.L1, phaseAmpsDemand.L2, phaseAmpsDemand.L3)
    : phaseAmpsDemand.L1;

  const minPhaseDemand = is3P
    ? Math.min(phaseAmpsDemand.L1, phaseAmpsDemand.L2, phaseAmpsDemand.L3)
    : phaseAmpsDemand.L1;

  const imbalancePct = is3P && maxPhaseDemand > 0.1
    ? ((maxPhaseDemand - minPhaseDemand) / maxPhaseDemand) * 100
    : 0;

  // v178: Distribution block (-XD) outgoing terminal capacity check (ways - 1 outgoing terminals per bar)
  if (typeof analyzeDistBlocksCapacity === 'function') {
    const dbCaps = analyzeDistBlocksCapacity();
    dbCaps.forEach(cap => {
      if (cap.overload) {
        const sugLabel = cap.suggestedModel && typeof getDistBlockSpec === 'function'
          ? `שדרג ל-${getDistBlockSpec(cap.suggestedModel).poles}×${getDistBlockSpec(cap.suggestedModel).ways}`
          : 'הוסף פס צבירה נוסף';
        issues.push({
          severity: 'error',
          target: { kind: 'panel', id: null },
          msg: `פס צבירה מבודד ${cap.code} (${cap.spec.poles}×${cap.spec.ways}): נדרשות ${cap.usedOut} יציאות (לפחתים/מא"זים), אך קיימות רק ${cap.maxOut} יציאות פנויות (בורג 1 תפוס להזנה).`,
          fix: cap.suggestedModel
            ? { kind: 'upgrade_dist_block', dbId: cap.id, model: cap.suggestedModel, label: sugLabel }
            : { kind: 'add_dist_block', after: cap.after, model: cap.model, label: sugLabel }
        });
      }
    });
  }

  // v235: IEC 60947-4-1 / IEC 61095 / חוק החשמל — בדיקת מגענים ומודולי פיקוד (-KM / -KA / -KT)
  const ctrlModsCheck = typeof getControlModules === 'function' ? getControlModules(state) : [];
  if (ctrlModsCheck.length > 0 && typeof getControlModuleSpec === 'function') {
    const switchKindsCheck = new Set(['contactor', 'relay', 'impulse', 'timeswitch', 'timeswitch_mech', 'timer']);
    ctrlModsCheck.forEach(cm => {
      const spec = getControlModuleSpec(cm.type);
      if (!spec || !switchKindsCheck.has(spec.kind)) return;
      const cmName = cm.label || spec.name;
      if (!cm.targetKey) {
        issues.push({
          severity: 'warning',
          target: { kind: 'panel', id: null },
          msg: `מודול מיתוג/מגען "${cmName}" אינו משויך למעגל כוח או פיקוד — לפי IEC 60364 / חוק החשמל יש לחבר בטור אחרי מא"ז מגן ולסגור אפס סליל A2 לפס האפסים של הפחת.`
        });
        return;
      }
      if (String(cm.targetKey).startsWith('c:')) {
        const cid = String(cm.targetKey).slice(2);
        const circ = (state.circuits || []).find(x => x.id === cid);
        const cmAmps = parseInt(spec.rating, 10) || 0;
        if (circ && cmAmps > 0 && Number(circ.amps) > cmAmps) {
          issues.push({
            severity: 'error',
            target: { kind: 'circuit', id: circ.id },
            msg: `מודול "${cmName}" (${cmAmps}A) קטן מזרם המא"ז המגן עליו (${circ.amps}A במעגל "${circ.name}") — חריגה מ-IEC 60947-4-1 / חוק החשמל (אין הגנה מעומס יתר למגעים).`
          });
        }
      }
    });
  }

  // v239: Main Breaker (-Q0) Incoming Cable Terminal Capacity Check
  if (state.meta.mainBreaker && state.meta.mainBreaker.type === 'MCB' && typeof resolveAbbMcbSpec === 'function' && typeof parseCableCrossSectionMm2 === 'function') {
    const incMm2 = parseCableCrossSectionMm2(state.meta.incomingCable);
    if (incMm2 > 0) {
      const mb = state.meta.mainBreaker;
      const mbAbb = resolveAbbMcbSpec({ poles: mb.poles, amps: mb.amps, curve: mb.curve || 'C', ka: mb.ka || 10, abbSeries: mb.abbSeries || 'auto', isMain: true });
      const mbTerm = checkAbbTerminalCapacity(incMm2, mbAbb);
      if (!mbTerm.ok) {
        issues.push({
          severity: 'error',
          target: { kind: 'panel', id: null },
          msg: `מפסק ראשי -Q0 (${mbAbb.typeCode}): כבל ההזנה (${incMm2}mm²) גדול מקיבולת המהדק (${mbTerm.maxSolid}mm²) — נדרש מעבר לסדרת ${mbTerm.suggestedSeries || 'S800'} או פס צבירה!`,
          ...(mbTerm.suggestedSeries ? { fix: { kind: 'upgrade_main_series', series: mbTerm.suggestedSeries, label: `שדרג -Q0 ל-${mbTerm.suggestedSeries}` } } : {})
        });
      }
    }
  }

  if (maxPhaseDemand > mainIn) {
    issues.push({
      severity: 'error',
      target: { kind: 'panel', id: null },
      msg: `זרם הביקוש המרבי (${maxPhaseDemand.toFixed(1)}A) עובר את המפסק הראשי (${mainIn}A) — מומלץ להגדיל חיבור או להפחית עומס.`
    });
  }

  if (is3P && imbalancePct > 25 && state.circuits.length >= 3) {
    issues.push({
      severity: 'warning',
      target: { kind: 'panel', id: null },
      msg: `חוסר איזון בין הפאזות (${imbalancePct.toFixed(0)}%) — לחץ על "איזון פאזות אוטומטי" לשיפור החלוקה.`,
      fix: { kind: 'auto_balance', label: 'אזן פאזות' }
    });
  }

  // SI 61439 Thermal Power Dissipation check
  const thermal = calculatePanelThermal(maxPhaseDemand, totalKw);
  if (thermal.severity === 'error') {
    issues.push({
      severity: 'error',
      target: { kind: 'panel', id: null },
      msg: `פיזור חום בלוח (ת"י 61439): ${thermal.totalWatts.toFixed(1)}W חורג מיכולת הפיזור של ארון ${thermal.enclosureMods} מודולים (${thermal.maxWatts}W) — הגדל ארון או הוסף אוורור.`
    });
  } else if (thermal.severity === 'warning') {
    issues.push({
      severity: 'warning',
      target: { kind: 'panel', id: null },
      msg: `פיזור חום גבוה בלוח (ת"י 61439): ${thermal.totalWatts.toFixed(1)}W מתוך ${thermal.maxWatts}W (${thermal.loadPct.toFixed(0)}%) — מומלץ להגדיל ארון לרזרבה תרמית.`
    });
  }

  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warnCount = issues.filter(i => i.severity === 'warning').length;

  return {
    totalKw,
    totalKva,
    totalKvar,
    weightedCosPhi,
    phaseKw,
    phaseAmpsNominal,
    phaseAmpsDemand,
    maxPhaseDemand,
    imbalancePct,
    issues,
    circuitIssues,
    vdMap,
    zsMap,
    izMap,
    thermal,
    shortCircuit,
    incomingFeeder,
    errorCount,
    warnCount
  };
}

// Priority 2: Execute a single structured engineering auto-fix inside current mutation or commitChange
function mutateIssueFix(fix) {
  if (!fix || !fix.kind) return false;
  if (fix.kind === 'upgrade_incoming_cable') {
    const is3P = state.meta.systemType === '3P';
    const curStr = String(state.meta.incomingCable || (is3P ? 'NYY 5x10mm²' : 'NYY 3x10mm²'));
    const sec = Number(fix.sec) || 16;
    if (/[x×]\s*\d+(?:\.\d+)?/i.test(curStr)) {
      state.meta.incomingCable = curStr.replace(/([x×]\s*)\d+(?:\.\d+)?/i, `$1${sec}`);
    } else {
      state.meta.incomingCable = is3P ? `NYY 5x${sec}mm²` : `NYY 3x${sec}mm²`;
    }
    return true;
  }
  if (fix.kind === 'upgrade_main_rcd_type_a') {
    state.meta.mainRcd = { ...getMainRcd(), type: 'A' };
    return true;
  }
  if (fix.kind === 'upgrade_rcd_type_a') {
    const g = state.rcdGroups.find(x => x.id === fix.rcdId);
    if (!g) return false;
    g.type = 'A';
    return true;
  }
  if (fix.kind === 'upgrade_series_rcd_type_a') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.seriesRcd = { ...getSeriesRcd(c), type: 'A' };
    return true;
  }
  if (fix.kind === 'upgrade_rcbo_type_a') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.rcdType = 'A';
    return true;
  }
  if (fix.kind === 'upgrade_main_rcd_amps') {
    state.meta.mainRcd = { ...getMainRcd(), amps: fix.amps };
    return true;
  }
  if (fix.kind === 'set_main_rcd_2p') {
    state.meta.mainRcd = { ...getMainRcd(), poles: '2P' };
    return true;
  }
  if (fix.kind === 'set_main_rcd_selective') {
    state.meta.mainRcd = { ...getMainRcd(), ma: fix.ma || 300, type: 'S' };
    return true;
  }
  if (fix.kind === 'upgrade_rcd_amps') {
    const g = state.rcdGroups.find(x => x.id === fix.rcdId);
    if (!g) return false;
    g.amps = fix.amps;
    return true;
  }
  if (fix.kind === 'set_rcd_2p') {
    const g = state.rcdGroups.find(x => x.id === fix.rcdId);
    if (!g) return false;
    g.poles = '2P';
    return true;
  }
  if (fix.kind === 'upgrade_cable_sec') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.crossSection = Math.max(Number(c.crossSection) || 1.5, Number(fix.sec) || 2.5);
    return true;
  }
  if (fix.kind === 'upgrade_3p_cores') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.cores = 5;
    return true;
  }
  if (fix.kind === 'upgrade_series_rcd_amps') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.seriesRcd = { ...getSeriesRcd(c), amps: fix.amps };
    return true;
  }
  if (fix.kind === 'upgrade_dist_block') {
    if (!Array.isArray(state.meta.distBlocks)) state.meta.distBlocks = [];
    let db = state.meta.distBlocks.find(x => x.id === fix.dbId);
    if (!db && fix.dbId === 'auto-xd1') {
      db = { id: uid('db'), model: fix.model || '4x11', after: 'main' };
      state.meta.distBlocks.push(db);
      state.meta.distBlockAutoDisabled = false;
      return true;
    }
    if (!db) return false;
    db.model = fix.model || '4x11';
    return true;
  }
  if (fix.kind === 'add_dist_block') {
    if (!Array.isArray(state.meta.distBlocks)) state.meta.distBlocks = [];
    state.meta.distBlockAutoDisabled = false;
    state.meta.distBlocks.push({ id: uid('db'), model: fix.model || '4x7', after: fix.after || 'main' });
    return true;
  }
  if (fix.kind === 'detach_double_rcd') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.rcdGroupId = 'none';
    return true;
  }
  if (fix.kind === 'assign_rcd') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    if (state.rcdGroups.length === 0) {
      const newG = {
        id: uid('rcd'),
        name: 'פחת 1',
        poles: state.meta.systemType === '3P' ? '4P' : '2P',
        amps: nextStdRcdRating(Number(state.meta.mainBreaker.amps) || 40),
        ma: 30,
        type: 'A'
      };
      state.rcdGroups.push(newG);
    }
    c.rcdGroupId = state.rcdGroups[0].id;
    return true;
  }
  if (fix.kind === 'convert_ev_rcbo_b') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.device = 'RCBO';
    c.rcdGroupId = 'none';
    c.hasSeriesRcd = false;
    c.rcdMa = 30;
    c.rcdType = 'B';
    if (c.poles === '3P') c.poles = '3P+N';
    else if (c.poles === '1P') c.poles = '1P+N';
    return true;
  }
  if (fix.kind === 'upgrade_curve_b') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.curve = 'B';
    return true;
  }
  if (fix.kind === 'upgrade_main_ka') {
    if (!state.meta.mainBreaker) state.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
    state.meta.mainBreaker.ka = Number(fix.ka) || 10;
    if (fix.series) state.meta.mainBreaker.abbSeries = fix.series;
    else if (state.meta.mainBreaker.abbSeries && state.meta.mainBreaker.abbSeries !== 'auto') state.meta.mainBreaker.abbSeries = 'auto';
    return true;
  }
  if (fix.kind === 'upgrade_main_series') {
    if (!state.meta.mainBreaker) state.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
    state.meta.mainBreaker.abbSeries = fix.series || 'S800C';
    if (typeof ABB_MCB_SERIES !== 'undefined' && ABB_MCB_SERIES[state.meta.mainBreaker.abbSeries]) {
      state.meta.mainBreaker.ka = ABB_MCB_SERIES[state.meta.mainBreaker.abbSeries].breakingKa;
    }
    return true;
  }
  if (fix.kind === 'upgrade_circuit_ka') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.ka = Number(fix.ka) || 10;
    if (fix.series) c.abbSeries = fix.series;
    else if (c.abbSeries && c.abbSeries !== 'auto') c.abbSeries = 'auto';
    return true;
  }
  if (fix.kind === 'upgrade_circuit_series') {
    const c = state.circuits.find(x => x.id === fix.circuitId);
    if (!c) return false;
    c.abbSeries = fix.series || 'S200';
    if (typeof ABB_MCB_SERIES !== 'undefined' && ABB_MCB_SERIES[c.abbSeries]) {
      c.ka = ABB_MCB_SERIES[c.abbSeries].breakingKa;
    }
    return true;
  }
  if (fix.kind === 'auto_balance') {
    const plan = computeOptimizedPhases(state);
    if (plan && plan.moves && plan.moves.length) {
      plan.moves.forEach(mv => {
        const c = state.circuits.find(x => x.id === mv.id);
        if (c) c.phase = mv.to;
      });
      return true;
    }
    return false;
  }
  return false;
}

function applyIssueFix(fix) {
  if (!fix) return;
  let ok = false;
  commitChange(() => { ok = mutateIssueFix(fix); });
  if (ok) showToast(`✓ בוצע תיקון אוטומטי: ${fix.label || 'הושלם'}`);
}

function autoFixAllIssues() {
  const analysis = analyzePanel();
  const fixable = analysis.issues.filter(i => i.fix);
  if (!fixable.length) {
    showToast('אין ליקויים הזמינים לתיקון אוטומטי');
    return;
  }
  let fixedCount = 0;
  commitChange(() => {
    const seen = new Set();
    fixable.forEach(iss => {
      const key = `${iss.fix.kind}:${iss.fix.circuitId || iss.fix.rcdId || 'panel'}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (mutateIssueFix(iss.fix)) fixedCount++;
    });
  });
  showToast(fixedCount ? `⚡ תוקנו אוטומטית ${fixedCount} חריגות תקן!` : 'לא נדרשו שינויים נוספים');
}

// Priority 2: Official Electrical Installation Inspection Protocol (IEC 60364-6 / חוק החשמל)
function ensureInspectionData() {
  if (!state.inspection || typeof state.inspection !== 'object') {
    state.inspection = {};
  }
  const insp = state.inspection;
  if (!insp.testType) insp.testType = 'מסירת מתקן חדש (טופס 4)';
  if (insp.inspectorName === undefined) insp.inspectorName = state.meta.designer || '';
  if (insp.inspectorLicense === undefined) insp.inspectorLicense = '';
  if (insp.instrumentModel === undefined) insp.instrumentModel = 'Fluke 1664 FC / Metrel MI3152';
  if (insp.siteAddress === undefined) insp.siteAddress = (state.quoteMeta && state.quoteMeta.siteAddress) || '';
  if (insp.clientName === undefined) insp.clientName = (state.quoteMeta && state.quoteMeta.clientName) || '';
  if (insp.mainZs === undefined) insp.mainZs = '';
  if (insp.earthRe === undefined) insp.earthRe = '';
  if (insp.mainInsul === undefined) insp.mainInsul = '>500';
  if (!insp.peContinuity) insp.peContinuity = 'תקין (≤0.2Ω)';
  if (!insp.phaseSeq) insp.phaseSeq = state.meta.systemType === '3P' ? 'L1-L2-L3 תקין' : 'חד-פאזי';
  if (!insp.visualCheck) insp.visualCheck = 'תקין';
  if (insp.generalNotes === undefined) insp.generalNotes = 'המתקן נבדק בהתאם לתקנות החשמל ו-IEC 60364-6 ונמצא תקין להפעלה.';
  if (!insp.rcdTests || typeof insp.rcdTests !== 'object') insp.rcdTests = {};
  return insp;
}

function getInspectionRcdDevices() {
  const list = [];
  if (state.meta.hasMainRcd) {
    const mr = getMainRcd();
    list.push({ id: 'main_rcd', code: '-F0', name: 'פחת ראשי סלקטיבי', spec: `${mr.poles} ${mr.amps}A ${mr.ma}mA Type ${mr.type}`, ma: mr.ma, isTypeS: mr.type === 'S' });
  }
  state.rcdGroups.forEach((g, idx) => {
    list.push({ id: g.id, code: `-F${idx + 1}`, name: g.name || `פחת ${idx + 1}`, spec: `${g.poles} ${g.amps}A ${g.ma}mA Type ${g.type || 'A'}`, ma: g.ma || 30, isTypeS: g.type === 'S' });
  });
  state.circuits.forEach((c, idx) => {
    if (c.device === 'RCBO') {
      const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, idx) : `-FC${idx + 1}`;
      list.push({ id: `rcbo_${c.id}`, code: tag, name: c.name, spec: `RCBO ${c.poles} ${c.amps}A ${c.rcdMa || 30}mA Type ${c.rcdType || 'A'}`, ma: c.rcdMa || 30, isTypeS: false });
    }
  });
  return list;
}

function renderInspectionModal() {
  const body = document.getElementById('inspection-modal-body');
  if (!body) return;
  const insp = ensureInspectionData();
  const an = analyzePanel();
  const rcdDevs = getInspectionRcdDevices();
  rcdDevs.forEach(d => {
    if (!insp.rcdTests[d.id]) {
      insp.rcdTests[d.id] = { halfNoTrip: true, t1xMs: d.isTypeS ? '180' : '24', t5xMs: d.isTypeS ? '65' : '12', testBtnOk: true };
    }
  });

  body.innerHTML = `
    <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));">
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2">
        <strong class="block text-xs">👷 פרטי בודק, מתקן ומכשיר מדידה</strong>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">סוג בדיקה</label>
            <select id="insp-test-type" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              ${['מסירת מתקן חדש (טופס 4)', 'בדיקה תקופתית', 'הגדלת חיבור', 'בדיקה לאחר שיפוץ'].map(t => `<option value="${esc(t)}" ${insp.testType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">מכשיר מדידה (מכויל)</label>
            <input id="insp-instrument" type="text" value="${esc(insp.instrumentModel)}" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">שם חשמלאי / בודק</label>
            <input id="insp-name" type="text" value="${esc(insp.inspectorName)}" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">מספר רישיון</label>
            <input id="insp-lic" type="text" value="${esc(insp.inspectorLicense)}" placeholder="לדוגמה: 123456" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">שם מזמין / לקוח</label>
            <input id="insp-client" type="text" value="${esc(insp.clientName)}" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">כתובת המתקן</label>
            <input id="insp-addr" type="text" value="${esc(insp.siteAddress)}" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
          </div>
        </div>
      </div>

      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2">
        <strong class="block text-xs">⚡ מדידות ראשיות ובדיקות חוק החשמל</strong>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">לולאת תקלה ראשית LT / Zs (Ω)</label>
            <input id="insp-main-zs" type="text" value="${esc(insp.mainZs)}" placeholder="לדוגמה: 0.42" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">התנגדות אלקטרודת הארקה Re (Ω)</label>
            <input id="insp-earth-re" type="text" value="${esc(insp.earthRe)}" placeholder="לדוגמה: 1.8" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">התנגדות בידוד ראשי R_iso (MΩ)</label>
            <input id="insp-main-insul" type="text" value="${esc(insp.mainInsul)}" placeholder=">500" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" />
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">רציפות מוליך הארקה (PE)</label>
            <select id="insp-pe-cont" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              ${['תקין (≤0.2Ω)', 'נכשל — נדרש תיקון'].map(v => `<option value="${esc(v)}" ${insp.peContinuity === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">סדר פאזות</label>
            <select id="insp-phase-seq" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              ${['L1-L2-L3 תקין', 'חד-פאזי', 'הפוך — תוקן'].map(v => `<option value="${esc(v)}" ${insp.phaseSeq === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">בדיקה חזותית ושילוט לוח</label>
            <select id="insp-visual" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              ${['תקין', 'ליקוי קל — הוער', 'נכשל'].map(v => `<option value="${esc(v)}" ${insp.visualCheck === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>
    </div>

    <!-- RCD / RCBO Trip Time Tests -->
    <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2">
      <strong class="block text-xs">🛡️ בדיקת זמני ניתוק מפסקי פחת (RCD / RCBO)</strong>
      <div class="overflow-x-auto rounded-lg border border-[var(--border)]">
        <table class="w-full text-xs text-right border-collapse">
          <thead>
            <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] border-b border-[var(--border)]">
              <th class="py-1.5 px-2">קוד</th>
              <th class="py-1.5 px-2">תיאור ומפרט</th>
              <th class="py-1.5 px-2 text-center">0.5×IΔn (לא ניתק)</th>
              <th class="py-1.5 px-2">1×IΔn (ms)</th>
              <th class="py-1.5 px-2">5×IΔn (ms)</th>
              <th class="py-1.5 px-2 text-center">לחצן TEST</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border)]">
            ${rcdDevs.length ? rcdDevs.map(d => {
              const rt = insp.rcdTests[d.id];
              return `
                <tr>
                  <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(d.code)}</td>
                  <td class="py-1.5 px-2">${esc(d.name)} <span class="text-[10px] text-[var(--muted-foreground)] font-mono ltr-num">(${esc(d.spec)})</span></td>
                  <td class="py-1.5 px-2 text-center"><input type="checkbox" data-rcd-field="halfNoTrip" data-rcd-id="${esc(d.id)}" ${rt.halfNoTrip ? 'checked' : ''} class="accent-[var(--primary)]" /></td>
                  <td class="py-1.5 px-2"><input type="text" data-rcd-field="t1xMs" data-rcd-id="${esc(d.id)}" value="${esc(rt.t1xMs)}" class="w-16 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" /></td>
                  <td class="py-1.5 px-2"><input type="text" data-rcd-field="t5xMs" data-rcd-id="${esc(d.id)}" value="${esc(rt.t5xMs)}" class="w-16 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" /></td>
                  <td class="py-1.5 px-2 text-center"><input type="checkbox" data-rcd-field="testBtnOk" data-rcd-id="${esc(d.id)}" ${rt.testBtnOk ? 'checked' : ''} class="accent-[var(--primary)]" /></td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="6" class="py-2 text-center text-[var(--muted-foreground)]">לא מוגדרים מפסקי פחת / RCBO בלוח</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Circuits Zs & Insulation Live Sync Table -->
    <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2">
      <strong class="block text-xs">📊 מדידות מעגלים סופיים (Zs מול Zs_max ובידוד MΩ — מסונכרן ללוח)</strong>
      <div class="overflow-x-auto rounded-lg border border-[var(--border)] max-h-56 overflow-y-auto">
        <table class="w-full text-xs text-right border-collapse">
          <thead>
            <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] border-b border-[var(--border)]">
              <th class="py-1.5 px-2">קוד</th>
              <th class="py-1.5 px-2">מעגל</th>
              <th class="py-1.5 px-2">מבטח</th>
              <th class="py-1.5 px-2">Zs מותר</th>
              <th class="py-1.5 px-2">Zs נמדד (Ω)</th>
              <th class="py-1.5 px-2">בידוד (MΩ)</th>
              <th class="py-1.5 px-2">סטטוס</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border)]">
            ${state.circuits.length ? state.circuits.map((c, idx) => {
              const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, idx) : `-Q${idx + 1}`;
              const zs = an.zsMap.get(c.id);
              const ok = !zs || zs.status !== 'error';
              return `
                <tr>
                  <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(tag)}</td>
                  <td class="py-1.5 px-2">${esc(c.name)}</td>
                  <td class="py-1.5 px-2 font-mono ltr-num">${c.amps}A ${esc(c.curve || 'C')}</td>
                  <td class="py-1.5 px-2 font-mono ltr-num text-[var(--muted-foreground)]">≤${zs ? zs.zsMax.toFixed(2) : '—'}Ω</td>
                  <td class="py-1.5 px-2"><input type="number" step="0.01" min="0" data-circ-insp="zsOhm" data-circ-id="${esc(c.id)}" value="${c.zsOhm !== undefined && c.zsOhm !== '' ? esc(c.zsOhm) : ''}" placeholder="0.85" class="w-20 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" /></td>
                  <td class="py-1.5 px-2"><input type="text" data-circ-insp="insulMohm" data-circ-id="${esc(c.id)}" value="${c.insulMohm !== undefined && c.insulMohm !== '' ? esc(c.insulMohm) : ''}" placeholder=">500" class="w-20 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" /></td>
                  <td class="py-1.5 px-2 font-semibold ${ok ? 'text-[var(--success)]' : 'text-[var(--error)]'}">${ok ? '✓ עבר' : '⛔ חורג'}</td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="7" class="py-2 text-center text-[var(--muted-foreground)]">אין מעגלים בלוח</td></tr>'}
          </tbody>
        </table>
      </div>
      <div>
        <label class="block text-[10px] text-[var(--muted-foreground)] mb-1">סיכום והערות הבודק</label>
        <textarea id="insp-notes" rows="2" class="w-full p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs">${esc(insp.generalNotes)}</textarea>
      </div>
    </div>
  `;

  const bindField = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => {
      ensureInspectionData()[key] = el.value;
      persistState();
    });
  };
  bindField('insp-test-type', 'testType');
  bindField('insp-instrument', 'instrumentModel');
  bindField('insp-name', 'inspectorName');
  bindField('insp-lic', 'inspectorLicense');
  bindField('insp-client', 'clientName');
  bindField('insp-addr', 'siteAddress');
  bindField('insp-main-zs', 'mainZs');
  bindField('insp-earth-re', 'earthRe');
  bindField('insp-main-insul', 'mainInsul');
  bindField('insp-pe-cont', 'peContinuity');
  bindField('insp-phase-seq', 'phaseSeq');
  bindField('insp-visual', 'visualCheck');
  bindField('insp-notes', 'generalNotes');

  body.querySelectorAll('[data-rcd-field]').forEach(el => {
    el.addEventListener('change', () => {
      const rid = el.getAttribute('data-rcd-id');
      const f = el.getAttribute('data-rcd-field');
      const rt = ensureInspectionData().rcdTests;
      if (!rt[rid]) rt[rid] = {};
      rt[rid][f] = el.type === 'checkbox' ? el.checked : el.value;
      persistState();
    });
  });

  body.querySelectorAll('[data-circ-insp]').forEach(el => {
    el.addEventListener('change', () => {
      const cid = el.getAttribute('data-circ-id');
      const f = el.getAttribute('data-circ-insp');
      const c = state.circuits.find(x => x.id === cid);
      if (!c) return;
      commitChange(() => {
        if (f === 'zsOhm') {
          c.zsOhm = el.value === '' ? '' : Number(el.value);
          c.zs = el.value === '' ? '' : String(el.value).trim();
        }
        else c.insulMohm = el.value;
      });
      renderInspectionModal();
    });
  });
}

function openInspectionModal() {
  renderInspectionModal();
  const modal = document.getElementById('inspection-modal');
  if (modal) modal.classList.remove('hidden');
}

function printInspectionProtocol() {
  setPrintPageOrientation('portrait');
  const insp = ensureInspectionData();
  const an = analyzePanel();
  const th = an.thermal || calculatePanelThermal(an.maxPhaseDemand, an.totalKw);
  const m = state.meta;
  const sysTxt = m.systemType === '3P' ? `3×${m.mainBreaker.amps}A` : `1×${m.mainBreaker.amps}A`;
  const rcdDevs = getInspectionRcdDevices();
  const overallPass = an.errorCount === 0 && !String(insp.peContinuity).includes('נכשל') && !String(insp.visualCheck).includes('נכשל');

  const host = document.getElementById('print-sheet-host');
  host.innerHTML = `
    <div class="print-page" style="direction:rtl; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; color:#0f172a; padding:2mm;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2.5px solid #0f172a; padding-bottom:6px; margin-bottom:10px;">
        <div>
          <div style="font-size:16pt; font-weight:800;">פרוטוקול בדיקת מתקן חשמל</div>
          <div style="font-size:9.5pt; color:#475569;">בהתאם לחוק החשמל (תקנות החשמל) ותקן IEC 60364-6 / ת״י 61439 • ${esc(insp.testType)}</div>
        </div>
        <div style="text-align:left; font-family:monospace; font-size:9pt;">
          <div><strong>תאריך:</strong> ${esc(m.date)}</div>
          <div><strong>מהדורה:</strong> ${esc(m.rev)}</div>
          <div style="margin-top:2px; padding:2px 6px; border-radius:4px; font-weight:800; background:${overallPass ? '#dcfce7' : '#fee2e2'}; color:${overallPass ? '#15803d' : '#b91c1c'};">${overallPass ? '✓ המתקן עבר בדיקה' : '⛔ נדרש תיקון ליקויים'}</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px; font-size:9pt;">
        <div style="border:1px solid #cbd5e1; border-radius:4px; padding:6px 8px;">
          <div style="font-weight:800; border-bottom:1px solid #e2e8f0; padding-bottom:2px; margin-bottom:4px;">1. פרטי הפרויקט והלוח</div>
          <div><strong>פרויקט:</strong> ${esc(m.projectName)}</div>
          <div><strong>לוח:</strong> ${esc(m.panelName)} (<span style="font-family:monospace;">${esc(sysTxt)} • ${esc(m.earthing)}</span>)</div>
          <div><strong>לקוח / כתובת:</strong> ${esc(insp.clientName || '—')} • ${esc(insp.siteAddress || '—')}</div>
          <div><strong>כבל הזנה ראשי:</strong> <span style="font-family:monospace;">${esc(m.incomingCable)}</span></div>
        </div>
        <div style="border:1px solid #cbd5e1; border-radius:4px; padding:6px 8px;">
          <div style="font-weight:800; border-bottom:1px solid #e2e8f0; padding-bottom:2px; margin-bottom:4px;">2. פרטי הבודק ומדידות ראשיות</div>
          <div><strong>חשמלאי / בודק:</strong> ${esc(insp.inspectorName || '—')} (רישיון: <span style="font-family:monospace;">${esc(insp.inspectorLicense || '—')}</span>)</div>
          <div><strong>מכשיר מדידה:</strong> <span style="font-family:monospace;">${esc(insp.instrumentModel)}</span></div>
          <div><strong>LT / Zs ראשי:</strong> <span style="font-family:monospace;">${esc(insp.mainZs || '—')} Ω</span> • <strong>Re:</strong> <span style="font-family:monospace;">${esc(insp.earthRe || '—')} Ω</span> • <strong>בידוד:</strong> <span style="font-family:monospace;">${esc(insp.mainInsul)} MΩ</span></div>
          <div><strong>רציפות PE:</strong> ${esc(insp.peContinuity)} • <strong>פאזות:</strong> ${esc(insp.phaseSeq)} • <strong>תרמיקה:</strong> <span style="font-family:monospace;">${th.totalWatts.toFixed(1)}W/${th.maxWatts}W</span></div>
        </div>
      </div>

      <div style="margin-bottom:10px;">
        <div style="font-size:10pt; font-weight:800; margin-bottom:4px;">3. בדיקת מפסקי פחת (RCD / RCBO)</div>
        <table class="print-tbl" style="font-size:8.5pt;">
          <thead>
            <tr><th>קוד IEC</th><th>רכיב</th><th>מפרט</th><th>0.5×IΔn</th><th>1×IΔn (ms)</th><th>5×IΔn (ms)</th><th>לחצן T</th><th>תוצאה</th></tr>
          </thead>
          <tbody>
            ${rcdDevs.length ? rcdDevs.map(d => {
              const rt = (insp.rcdTests && insp.rcdTests[d.id]) || { halfNoTrip: true, t1xMs: '24', t5xMs: '12', testBtnOk: true };
              const lim1 = d.isTypeS ? 500 : 300;
              const lim5 = d.isTypeS ? 150 : 40;
              const pass = rt.halfNoTrip && rt.testBtnOk && (Number(rt.t1xMs) <= lim1) && (Number(rt.t5xMs) <= lim5);
              return `
                <tr>
                  <td style="font-family:monospace;font-weight:700;direction:ltr;">${esc(d.code)}</td>
                  <td>${esc(d.name)}</td>
                  <td style="font-family:monospace;">${esc(d.spec)}</td>
                  <td>${rt.halfNoTrip ? 'לא ניתק ✓' : 'ניתק ✕'}</td>
                  <td style="font-family:monospace;">${esc(rt.t1xMs)} ms</td>
                  <td style="font-family:monospace;">${esc(rt.t5xMs)} ms</td>
                  <td>${rt.testBtnOk ? 'תקין ✓' : 'נכשל ✕'}</td>
                  <td style="font-weight:700;color:${pass ? '#15803d' : '#b91c1c'};">${pass ? 'עבר ✓' : 'נכשל ✕'}</td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="8">אין מפסקי פחת בלוח</td></tr>'}
          </tbody>
        </table>
      </div>

      <div style="margin-bottom:10px;">
        <div style="font-size:10pt; font-weight:800; margin-bottom:4px;">4. בדיקת מעגלים סופיים (עכבת לולאת תקלה Zs, בידוד, מפל מתח והעמסת כבל Iz)</div>
        <table class="print-tbl" style="font-size:8.2pt;">
          <thead>
            <tr><th>קוד</th><th>מעגל</th><th>מבטח</th><th>כבל</th><th>Iz (A)</th><th>ΔU%</th><th>Zs נמדד / מותר</th><th>בידוד MΩ</th><th>סטטוס</th></tr>
          </thead>
          <tbody>
            ${state.circuits.length ? state.circuits.map((c, idx) => {
              const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, idx) : `-Q${idx + 1}`;
              const vd = an.vdMap.get(c.id);
              const zs = an.zsMap.get(c.id);
              const iz = an.izMap.get(c.id);
              const ok = (!vd || vd.ok) && (!zs || zs.status !== 'error') && (!iz || iz.okInIz);
              const zsTxt = zs ? (zs.measured !== null ? `${zs.measured.toFixed(2)} / ≤${zs.zsMax.toFixed(2)}Ω` : `— / ≤${zs.zsMax.toFixed(2)}Ω`) : '—';
              const cAbb = (c.device !== 'Reserve' && c.device !== 'MCCB' && typeof resolveAbbMcbSpec === 'function')
                ? resolveAbbMcbSpec({ poles: c.poles, amps: c.amps, curve: c.curve || 'C', ka: c.ka || 6, abbSeries: c.abbSeries || 'auto' })
                : null;
              const abbTxt = cAbb ? `<div style="font-size:6.8pt;color:#475569;">ABB ${esc(cAbb.typeCode)} • ${esc(cAbb.orderCode)} (${cAbb.torqueNm}Nm)</div>` : '';
              return `
                <tr>
                  <td style="font-family:monospace;font-weight:700;direction:ltr;">${esc(tag)}</td>
                  <td>${esc(c.name)}</td>
                  <td style="font-family:monospace;">${esc(c.device)} ${c.amps}A ${esc(c.curve || 'C')}${abbTxt}</td>
                  <td style="font-family:monospace;">${c.cores}×${c.crossSection}mm²</td>
                  <td style="font-family:monospace;">${iz ? iz.iz.toFixed(0) + 'A' : '—'}</td>
                  <td style="font-family:monospace;">${vd ? vd.duPct.toFixed(1) + '%' : '—'}</td>
                  <td style="font-family:monospace;">${esc(zsTxt)}</td>
                  <td style="font-family:monospace;">${esc(c.insulMohm || '>500')}</td>
                  <td style="font-weight:700;color:${ok ? '#15803d' : '#b91c1c'};">${ok ? 'עבר ✓' : 'נכשל ✕'}</td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="9">אין מעגלים בלוח</td></tr>'}
          </tbody>
        </table>
      </div>

      <div style="border:1px solid #cbd5e1; border-radius:4px; padding:6px 8px; margin-bottom:14px; font-size:8.8pt;">
        <strong>5. הערות וסיכום בדיקה חזותית (${esc(insp.visualCheck)}):</strong>
        <div style="margin-top:3px; color:#334155;">${esc(insp.generalNotes || '—')}</div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:18px; margin-top:20px; padding-top:10px; border-top:1px dashed #94a3b8; font-size:9pt;">
        ${(() => {
          const prof = typeof loadContractorProfile === 'function' ? loadContractorProfile() : {};
          const sigImg = prof && prof.signatureDataUrl
            ? `<img src="${prof.signatureDataUrl}" alt="חתימה" style="max-height:36px; max-width:130px; object-fit:contain; display:block; margin:4px 0 2px;"/>`
            : `<div style="margin-top:18px;"></div>`;
          const licTxt = prof && prof.licenseNo ? `${esc(prof.businessName || m.designer || 'חשמלאי')} • רישיון ${esc(prof.licenseNo)}` : 'שם, מס׳ רישיון וחתימה';
          return `
        <div>
          <div style="font-weight:700;">חשמלאי מבצע:</div>
          ${sigImg}
          <div style="border-bottom:1px solid #334155;"></div>
          <div style="font-size:8pt; color:#64748b; margin-top:2px;">${licTxt}</div>
        </div>`;
        })()}
        <div>
          <div style="font-weight:700;">בודק חשמל מוסמך:</div>
          <div style="margin-top:18px; border-bottom:1px solid #334155;"></div>
          <div style="font-size:8pt; color:#64748b; margin-top:2px;">${esc(insp.inspectorName || 'שם')} • רישיון ${esc(insp.inspectorLicense || '_____')}</div>
        </div>
        <div>
          <div style="font-weight:700;">אישור מזמין / לקוח:</div>
          <div style="margin-top:18px; border-bottom:1px solid #334155;"></div>
          <div style="font-size:8pt; color:#64748b; margin-top:2px;">שם, חתימה ותאריך</div>
        </div>
      </div>
    </div>
  `;
  setTimeout(() => window.print(), 80);
}

// Compute Before / After Phase Optimization Plan (LPT Greedy + Local Swap Refinement)
function computeOptimizedPhases(targetBoard) {
  const b = targetBoard || state;
  const cosPhi = 0.95;
  const df = Number(b.meta.diversityFactor) || 0.7;
  const calcStats = (phaseOverrides) => {
    const kwMap = { L1: 0, L2: 0, L3: 0 };
    const ampsNom = { L1: 0, L2: 0, L3: 0 };
    b.circuits.forEach(c => {
      if (c.device === 'Reserve') return;
      const kw = Math.max(0, Number(c.kw) || 0);
      if (isThreePhasePoles(c.poles)) {
        const iPh = (kw * 1000) / (Math.sqrt(3) * 400 * cosPhi);
        ['L1', 'L2', 'L3'].forEach(p => { ampsNom[p] += iPh; kwMap[p] += kw / 3; });
      } else {
        const ph = (phaseOverrides && phaseOverrides.get(c.id)) || (['L1', 'L2', 'L3'].includes(c.phase) ? c.phase : 'L1');
        const iPh = (kw * 1000) / (230 * cosPhi);
        ampsNom[ph] += iPh;
        kwMap[ph] += kw;
      }
    });
    const ampsDem = { L1: ampsNom.L1 * df, L2: ampsNom.L2 * df, L3: ampsNom.L3 * df };
    const maxA = Math.max(ampsDem.L1, ampsDem.L2, ampsDem.L3);
    const minA = Math.min(ampsDem.L1, ampsDem.L2, ampsDem.L3);
    const imb = maxA > 0.1 ? ((maxA - minA) / maxA) * 100 : 0;
    return { kwMap, ampsNom, ampsDem, maxA, minA, imb };
  };

  const before = calcStats(null);
  const singlePhase = b.circuits
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => c.device !== 'Reserve' && !isThreePhasePoles(c.poles));

  // 1. Largest-Processing-Time-First greedy assignment
  const sorted = [...singlePhase].sort((a, b) => ((Number(b.c.kw) || 0) - (Number(a.c.kw) || 0)) || ((Number(b.c.amps) || 0) - (Number(a.c.amps) || 0)));
  const loads = { L1: 0, L2: 0, L3: 0 };
  const proposed = new Map();
  sorted.forEach(({ c }) => {
    const w = (Number(c.kw) || 0) > 0 ? Number(c.kw) : (Number(c.amps) * 0.15);
    let minPh = 'L1';
    if (loads.L2 < loads[minPh]) minPh = 'L2';
    if (loads.L3 < loads[minPh]) minPh = 'L3';
    proposed.set(c.id, minPh);
    loads[minPh] += w;
  });

  // 2. Local pairwise swap refinement to further reduce max-min spread
  const spreadOf = (m) => {
    const s = calcStats(m);
    return s.maxA - s.minA;
  };
  let bestSpread = spreadOf(proposed);
  for (let pass = 0; pass < 4; pass++) {
    let improvedPass = false;
    for (let i = 0; i < singlePhase.length; i++) {
      const ci = singlePhase[i].c;
      const curPh = proposed.get(ci.id);
      for (const candPh of ['L1', 'L2', 'L3']) {
        if (candPh === curPh) continue;
        proposed.set(ci.id, candPh);
        const sp = spreadOf(proposed);
        if (sp + 0.05 < bestSpread) {
          bestSpread = sp;
          improvedPass = true;
          break;
        } else {
          proposed.set(ci.id, curPh);
        }
      }
    }
    if (!improvedPass) break;
  }

  const after = calcStats(proposed);
  const moves = [];
  singlePhase.forEach(({ c, idx }) => {
    const from = ['L1', 'L2', 'L3'].includes(c.phase) ? c.phase : 'L1';
    const to = proposed.get(c.id) || from;
    if (from !== to) moves.push({ id: c.id, num: idx + 1, name: c.name, kw: Number(c.kw) || 0, from, to });
  });
  return { before, after, proposed, moves, improved: after.imb + 0.5 < before.imb || moves.length > 0 };
}

let pendingPhasePlan = null;
function autoBalancePhases(silent) {
  if (state.meta.systemType !== '3P') {
    showToast('לוח חד-פאזי — כל המעגלים על פאזה L1');
    return;
  }
  const plan = computeOptimizedPhases();
  if (silent) {
    commitChange(() => {
      state.circuits.forEach(c => {
        if (plan.proposed.has(c.id)) c.phase = plan.proposed.get(c.id);
      });
    });
    showToast('הפאזות L1 / L2 / L3 אוזנו אוטומטית');
    return;
  }
  pendingPhasePlan = plan;
  if (typeof renderInlinePhaseBalance === 'function' && (ui.view === 'canvas' || ui.view === 'panel')) {
    renderInlinePhaseBalance();
  } else {
    openPhaseBalanceModal(plan);
  }
}

// v110: Live Inline Phase Balance tool inside SLD / DIN Panel right sidebar (replaces full-screen modal so SLD stays visible!)
function renderInlinePhaseBalance() {
  const host = getActiveInlineHost();
  if (!host) return;
  if (typeof closeInspector === 'function') closeInspector();
  if (ui.selection && ui.selection.kind !== 'none') {
    ui.selection = { kind: 'none', id: null };
    const sldSvg = document.querySelector('#svg-host svg');
    if (sldSvg) {
      sldSvg.classList.remove('sld-has-selection');
      sldSvg.querySelectorAll('.sld-circ-selected').forEach(el => el.classList.remove('sld-circ-selected'));
    }
  }
  if (typeof openRightRail === 'function') openRightRail();
  else {
    const sb = host.closest('.sld-sidebar');
    if (sb) sb.classList.remove('is-collapsed');
    if (typeof syncToolsToggleBtn === 'function') syncToolsToggleBtn();
  }

  const an = analyzePanel();
  const l1 = an.phaseAmpsDemand.L1 || 0;
  const l2 = an.phaseAmpsDemand.L2 || 0;
  const l3 = an.phaseAmpsDemand.L3 || 0;
  const maxPh = Math.max(l1, l2, l3, 1);
  const minPh = Math.min(l1, l2, l3);
  const imbPct = maxPh > 0.1 ? Math.round(((maxPh - minPh) / maxPh) * 100) : 0;
  const imbCol = imbPct <= 15 ? 'var(--success)' : (imbPct <= 25 ? 'var(--warning)' : 'var(--error)');

  const barRow = (lbl, val, col) => `
    <div class="space-y-0.5">
      <div class="flex items-center justify-between text-[10px] font-mono ltr-num">
        <strong style="color:${col};">${lbl}</strong>
        <span>${val.toFixed(1)}A</span>
      </div>
      <div class="w-full h-1.5 bg-[var(--secondary)] overflow-hidden" style="border-radius:2px;">
        <div style="width:${Math.min(100, Math.round((val / maxPh) * 100))}%; height:100%; background:${col};"></div>
      </div>
    </div>
  `;

  const singlePhaseCircs = state.circuits
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => c.device !== 'Reserve' && !isThreePhasePoles(c.poles));

  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'phase-balance');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <div class="flex items-center gap-1 min-w-0">
        <span class="px-1 py-0.2 bg-[var(--secondary)] font-mono text-[10px] font-bold">3~</span>
        <strong class="text-[11px] truncate">איזון פאזות חי</strong>
      </div>
      <button id="btn-pbi-close" type="button" title="סגור (Esc)" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="p-1.5 bg-[var(--background)] border border-[var(--border)] space-y-1.5">
      ${barRow('L1', l1, '#b45309')}
      ${barRow('L2', l2, '#ea580c')}
      ${barRow('L3', l3, '#64748b')}
      <div class="flex items-center justify-between pt-1 border-t border-[var(--border)] text-[10px]">
        <span class="text-[var(--muted-foreground)]">אי-איזון:</span>
        <strong class="font-mono ltr-num" style="color:${imbCol};">${imbPct}%</strong>
      </div>
    </div>
    <button id="btn-pbi-auto" type="button" class="w-full py-1.5 bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[11px] hover:opacity-90">⚡ אזן פאזות אוטומטית</button>
    <div class="space-y-1 max-h-48 overflow-y-auto no-scrollbar">
      ${singlePhaseCircs.length ? singlePhaseCircs.map(({ c, idx }) => `
        <div class="flex items-center justify-between gap-1 px-1 py-0.5 bg-[var(--background)] border border-[var(--border)] text-[10px]">
          <span class="truncate flex-1" title="${esc(c.name)}"><strong class="font-mono">Q${idx + 1}</strong> ${esc(c.name)}</span>
          <div class="flex items-center gap-0.5 shrink-0 font-mono ltr-num">
            ${['L1', 'L2', 'L3'].map(ph => `
              <button type="button" data-pbi-cid="${esc(c.id)}" data-pbi-ph="${ph}" class="px-1 py-0.2 text-[9.5px] font-bold border ${c.phase === ph ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]' : 'bg-[var(--card)] border-[var(--border)] hover:bg-[var(--secondary)]'}">${ph}</button>
            `).join('')}
          </div>
        </div>
      `).join('') : '<div class="text-[10px] text-[var(--muted-foreground)] text-center py-2">אין מעגלים חד-פאזיים לאיזון</div>'}
    </div>
  `;

  document.getElementById('btn-pbi-close')?.addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
  });
  document.getElementById('btn-pbi-auto')?.addEventListener('click', () => {
    autoBalancePhases(true);
    renderInlinePhaseBalance();
  });
  host.querySelectorAll('[data-pbi-cid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.getAttribute('data-pbi-cid');
      const ph = btn.getAttribute('data-pbi-ph');
      commitChange(() => {
        const circ = state.circuits.find(x => x.id === cid);
        if (circ) circ.phase = ph;
      });
    });
  });
  setTimeout(() => { try { host.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
}

// v118/v119: Live Inline Board Tree (EPLAN-style compact 1-line collapsible tree) docked in right sidebar
const collapsedBoardTreeIds = new Set();

function renderInlineBoardTree() {
  const host = getActiveInlineHost();
  if (!host) return;
  if (typeof closeInspector === 'function') closeInspector();
  if (ui.selection && ui.selection.kind !== 'none') {
    ui.selection = { kind: 'none', id: null };
    const sldSvg = document.querySelector('#svg-host svg');
    if (sldSvg) {
      sldSvg.classList.remove('sld-has-selection');
      sldSvg.querySelectorAll('.sld-circ-selected').forEach(el => el.classList.remove('sld-circ-selected'));
    }
  }
  if (typeof openRightRail === 'function') openRightRail();
  else {
    const sb = host.closest('.sld-sidebar');
    if (sb) sb.classList.remove('is-collapsed');
    if (typeof syncToolsToggleBtn === 'function') syncToolsToggleBtn();
  }

  const boards = getBoardsInTreeOrder(ensureProjectBoards());
  syncActiveBoardIntoList();
  syncSubPanelFeederLoads();

  const childrenMap = new Map();
  boards.forEach(b => {
    const pid = b.parentBoardId || null;
    if (!childrenMap.has(pid)) childrenMap.set(pid, []);
    childrenMap.get(pid).push(b.id);
  });
  const isHiddenByCollapse = (b) => {
    let cur = b;
    let guard = 0;
    while (cur && cur.parentBoardId && guard++ < 12) {
      if (collapsedBoardTreeIds.has(cur.parentBoardId)) return true;
      cur = boards.find(x => x.id === cur.parentBoardId);
    }
    return false;
  };

  const activeAnalysis = (typeof analyzePanel === 'function') ? analyzePanel() : null;
  const calcBoardLoadPct = (b, isAct, bm, bc, mb) => {
    const maxA = Math.max(1, Number(mb.amps) || 40);
    if (isAct && activeAnalysis) {
      return Math.max(0, Math.min(100, Math.round((activeAnalysis.maxPhaseDemand / maxA) * 100)));
    }
    const totalKw = (bc || []).reduce((s, c) => s + (c.device === 'Reserve' ? 0 : (Number(c.kw) || 0)), 0);
    const rdf = Number(bm.rdf) || 0.7;
    const is3P = (bm.systemType || '3P') === '3P';
    const estA = is3P ? ((totalKw * rdf * 1000) / (Math.sqrt(3) * 400 * 0.95)) : ((totalKw * rdf * 1000) / (230 * 0.95));
    return Math.max(0, Math.min(100, Math.round((estA / maxA) * 100)));
  };

  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'board-tree');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1.5 pb-1.5 border-b border-[var(--border)]">
      <div class="flex items-center gap-1.5 min-w-0">
        <strong class="text-[11px] truncate">עץ לוחות והזנות</strong>
        <span class="px-1.5 py-0.5 rounded-full font-mono text-[9.5px] font-extrabold ltr-num shrink-0" style="line-height:1; background:rgba(59,130,246,0.16); color:var(--primary);">${boards.length}</span>
      </div>
      <button id="btn-bti-close" type="button" title="סגור (Esc)" class="w-5 h-5 rounded flex items-center justify-center bg-[var(--secondary)] hover:opacity-80 text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div style="max-height:240px; overflow-y:auto; overscroll-behavior:contain;" class="space-y-1.5 py-0.5">
      ${boards.filter(b => !isHiddenByCollapse(b)).map(b => {
        const depth = getBoardDepth(b.id, boards);
        const tier = getBoardTierCode(depth);
        const isAct = b.id === state.activeBoardId;
        const bm = isAct ? state.meta : (b.meta || {});
        const bc = isAct ? state.circuits : (b.circuits || []);
        const mb = bm.mainBreaker || { poles: '3P', amps: 40 };
        const sysTxt = (bm.systemType || '3P') === '3P' ? `3×${mb.amps}A` : `1×${mb.amps}A`;
        const hasKids = (childrenMap.get(b.id) || []).length > 0;
        const isCol = collapsedBoardTreeIds.has(b.id);
        const pct = calcBoardLoadPct(b, isAct, bm, bc, mb);
        const tierCol = depth === 0 ? '#f59e0b' : (depth === 1 ? '#3b82f6' : '#14b8a6');
        const barCol = pct >= 95 ? '#ef4444' : (pct >= 80 ? '#f59e0b' : tierCol);
        const indentR = Math.min(20, depth * 10);
        const tip = `${bm.panelName || tier} • ${sysTxt} • ${bc.length} מעגלים • עומס ${pct}%`;
        return `
          <div class="rounded-lg border p-1.5 space-y-1 transition bg-[var(--background)]" style="margin-right:${indentR}px; border-color:${isAct ? 'var(--primary)' : 'var(--border)'}; ${isAct ? 'box-shadow:0 0 0 1px rgba(59,130,246,0.28);' : ''}">
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center gap-1 min-w-0 flex-1">
                ${hasKids
                  ? `<button type="button" data-bti-toggle="${esc(b.id)}" title="${isCol ? 'הרחב' : 'כווץ'}" class="w-3.5 h-4 flex items-center justify-center text-[9px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] shrink-0">${isCol ? '◂' : '▾'}</button>`
                  : ''}
                <button type="button" data-bti-switch="${esc(b.id)}" title="${esc(tip)}" class="flex items-center gap-1.5 min-w-0 flex-1 text-right">
                  <span class="px-1.5 py-0.5 rounded font-mono text-[8.5px] font-extrabold shrink-0" style="line-height:1.1; background:${tierCol}22; color:${tierCol};">${tier}</span>
                  <span class="text-[11px] font-bold truncate">${esc(bm.panelName || tier)}</span>
                </button>
              </div>
              <div class="flex items-center gap-0.5 shrink-0">
                <button type="button" data-bti-add="${esc(b.id)}" title="הוסף תת-לוח תחת ${esc(bm.panelName || tier)}" class="w-5 h-5 rounded flex items-center justify-center border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] text-[11px] font-bold" style="line-height:1;">+</button>
                ${!b.isMain ? `<button type="button" data-bti-del="${esc(b.id)}" title="מחק לוח" class="w-4 h-5 rounded flex items-center justify-center text-[9.5px] text-[var(--error)] hover:bg-[var(--secondary)]">✕</button>` : ''}
              </div>
            </div>
            <button type="button" data-bti-switch="${esc(b.id)}" class="w-full block text-right space-y-1">
              <div class="flex items-center justify-between text-[9.5px] text-[var(--muted-foreground)] font-mono">
                <span class="ltr-num">${esc(sysTxt)} • ${bc.length} מעגלים</span>
                <span class="ltr-num font-bold" style="color:${pct >= 80 ? barCol : 'inherit'};">${pct}%</span>
              </div>
              <div class="w-full rounded-full overflow-hidden" style="height:3.5px; background:rgba(148,163,184,0.22);">
                <div class="h-full rounded-full transition-all" style="width:${Math.max(pct > 0 ? 4 : 0, pct)}%; background:${barCol};"></div>
              </div>
            </button>
          </div>
        `;
      }).join('')}
    </div>
    <button id="btn-bti-riser-modal" type="button" class="w-full py-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] font-semibold text-[10.5px] flex items-center justify-center gap-1.5">
      <span>🖨️</span><span>תרשים עץ והדפסה (Riser PDF)</span>
    </button>
  `;

  document.getElementById('btn-bti-close')?.addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
  });
  host.querySelectorAll('[data-bti-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-bti-toggle');
      if (collapsedBoardTreeIds.has(id)) collapsedBoardTreeIds.delete(id);
      else collapsedBoardTreeIds.add(id);
      renderInlineBoardTree();
    });
  });
  host.querySelectorAll('[data-bti-switch]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchActiveBoard(btn.getAttribute('data-bti-switch'));
    });
  });
  host.querySelectorAll('[data-bti-add]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pid = btn.getAttribute('data-bti-add');
      collapsedBoardTreeIds.delete(pid);
      addSubPanel(pid);
    });
  });
  host.querySelectorAll('[data-bti-del]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteSubPanel(btn.getAttribute('data-bti-del'));
    });
  });
  document.getElementById('btn-bti-riser-modal')?.addEventListener('click', () => {
    if (typeof openRiserTreeModal === 'function') openRiserTreeModal();
  });
}

function toggleInlineBoardTree(forceOpen) {
  const host = getActiveInlineHost();
  if (!host) { if (typeof openRiserTreeModal === 'function') openRiserTreeModal(); return; }
  const isSameMode = host.getAttribute('data-inline-mode') === 'board-tree' && !host.classList.contains('hidden');
  const open = typeof forceOpen === 'boolean' ? forceOpen : !isSameMode;
  if (open) {
    renderInlineBoardTree();
    setTimeout(() => { try { host.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
  }
}

// Israeli Standard Smart Auto Circuit & EV Load Presets
const SMART_CIRCUIT_PRESETS = [
  { id: 'lighting',  icon: 'lighting', label: 'תאורה / מאור',          defName: 'תאורה',              poles: '1P', amps: 10, curve: 'C', kw: 0.8,  len: 18, rcdType: 'A', cable: 'H07V-U (גידים בצינור)', cores: 3, is3P: false, ev: false },
  { id: 'sockets',   icon: 'socket',   label: 'שקעים כללי',            defName: 'שקעים כללי',         poles: '1P', amps: 16, curve: 'C', kw: 2.2,  len: 18, rcdType: 'A', cable: 'H07V-U (גידים בצינור)', cores: 3, is3P: false, ev: false },
  { id: 'power',     icon: 'socket',   label: 'שקע כוח (תנור/מדיח)',   defName: 'שקע כוח מטבח',      poles: '1P', amps: 16, curve: 'C', kw: 2.5,  len: 16, rcdType: 'A', cable: 'NYY (ירוק)',           cores: 3, is3P: false, ev: false },
  { id: 'boiler',    icon: 'boiler',   label: 'דוד שמש / חימום',       defName: 'דוד שמש',            poles: '1P', amps: 16, curve: 'C', kw: 2.5,  len: 22, rcdType: 'A', cable: 'NYY (ירוק)',           cores: 3, is3P: false, ev: false },
  { id: 'ac_1p',     icon: 'ac',       label: 'מזגן עילי (1P)',        defName: 'מזגן עילי',          poles: '1P', amps: 16, curve: 'C', kw: 2.0,  len: 20, rcdType: 'A', cable: 'NYY (ירוק)',           cores: 3, is3P: false, ev: false },
  { id: 'ac_3p',     icon: 'ac',       label: 'מזגן מיני מרכזי (3P)',  defName: 'מזגן מיני מרכזי',   poles: '3P', amps: 16, curve: 'C', kw: 5.5,  len: 22, rcdType: 'A', cable: 'NYY (ירוק)',           cores: 5, is3P: true,  ev: false },
  { id: 'induction', icon: 'stove',    label: 'כיריים אינדוקציה',      defName: 'כיריים אינדוקציה',   poles: '3P', amps: 16, curve: 'C', kw: 7.4,  len: 15, rcdType: 'A', cable: 'NYY (ירוק)',           cores: 5, is3P: true,  ev: false },
  { id: 'ev_11',     icon: 'ev',       label: 'עמדת EV 11kW',          defName: 'עמדת טעינה EV 11kW', poles: '3P', amps: 20, curve: 'C', kw: 11.0, len: 30, rcdType: 'B', cable: 'XLPE (שחור)',          cores: 5, is3P: true,  ev: true  },
  { id: 'ev_22',     icon: 'ev',       label: 'עמדת EV 22kW',          defName: 'עמדת טעינה EV 22kW', poles: '3P', amps: 32, curve: 'C', kw: 22.0, len: 30, rcdType: 'B', cable: 'XLPE (שחור)',          cores: 5, is3P: true,  ev: true  },
  { id: 'shutter',   icon: 'shutter',  label: 'תריסים / תקשורת',       defName: 'תריסים חשמליים',     poles: '1P', amps: 10, curve: 'C', kw: 0.6,  len: 18, rcdType: 'A', cable: 'H07V-U (גידים בצינור)', cores: 3, is3P: false, ev: false }
];

// Auto-select Israeli MCB, Cable Cross-Section, RCD Type, Phase & EV DLM recommendations!
function computeSmartCircuitSpec(presetId, kwInput, lengthMInput, conductorInput, customName) {
  const preset = SMART_CIRCUIT_PRESETS.find(p => p.id === presetId) || SMART_CIRCUIT_PRESETS[0];
  const panelIs3P = state.meta.systemType === '3P';
  const is3P = preset.is3P && panelIs3P;
  const kw = Math.max(0.1, Number(kwInput) || preset.kw);
  const lengthM = Math.max(1, Number(lengthMInput) || preset.len);
  const conductor = conductorInput === 'Al' ? 'Al' : 'Cu';
  const cosPhi = 0.95;

  // Design current Ib
  const ib = is3P ? (kw * 1000) / (Math.sqrt(3) * 400 * cosPhi) : (kw * 1000) / (230 * cosPhi);
  // For EV continuous loads (>=3h), apply 1.15× continuous margin; otherwise pick next standard rating >= Ib
  const reqAmps = preset.ev ? ib * 1.15 : ib;
  const stdAmps = RATINGS.find(a => a >= Math.max(preset.amps, reqAmps)) || RATINGS[RATINGS.length - 1];

  // Calculate voltage drop & pick smallest standard cross-section that passes BOTH ampacity & ΔU% limit!
  const vdInit = calculateVoltageDrop({
    lengthM, kw, amps: stdAmps, is3P,
    crossSection: minCrossSectionForBreaker(stdAmps),
    conductor,
    isLighting: preset.icon === 'lighting'
  });
  const chosenSec = vdInit.recommendedSec;
  const vdFinal = calculateVoltageDrop({
    lengthM, kw, amps: stdAmps, is3P,
    crossSection: chosenSec,
    conductor,
    isLighting: preset.icon === 'lighting'
  });

  // Pick least-loaded phase automatically for 1-phase circuits
  let chosenPhase = is3P ? '3~' : 'L1';
  if (!is3P && panelIs3P) {
    const an = analyzePanel();
    chosenPhase = 'L1';
    if (an.phaseAmpsDemand.L2 < an.phaseAmpsDemand[chosenPhase]) chosenPhase = 'L2';
    if (an.phaseAmpsDemand.L3 < an.phaseAmpsDemand[chosenPhase]) chosenPhase = 'L3';
  }

  // Pick best RCD group or series Type B RCD for EV
  const notes = [];
  let rcdGroupId = state.rcdGroups[0] ? state.rcdGroups[0].id : 'none';
  let hasSeriesRcd = false;
  let seriesRcd = null;
  if (preset.ev) {
    const typeBGroup = state.rcdGroups.find(g => g.type === 'B');
    if (typeBGroup) {
      rcdGroupId = typeBGroup.id;
    } else {
      rcdGroupId = 'none';
      hasSeriesRcd = true;
      seriesRcd = { amps: Math.max(40, stdAmps), ma: 30, type: 'B' };
    }
    const mainIn = Number(state.meta.mainBreaker.amps) || 40;
    if (!panelIs3P) {
      notes.push('⚠ לוח חד-פאזי: טעינה תלת-פאזית (11/22kW) מחייבת הסבה ללוח 3×400V; בלוח זה הותאם לעמדה חד-פאזית.');
    } else if (stdAmps >= mainIn || (ib > mainIn * 0.65)) {
      notes.push(`⚠ חיבור ראשי ${mainIn}A: מומלץ להתקין מנהל עומסים דינמי (DLM) או לשקול הגדלת חיבור ל-${Math.max(40, stdAmps + 8)}A.`);
    }
    notes.push('✓ נבחר פחת טורי 30mA Type B תקני (הגנה מפני זליגת DC בעמדות טעינה).');
  }
  if (chosenSec > minCrossSectionForBreaker(stdAmps)) {
    notes.push(`📏 חתך הכבל הוגדל אוטומטית ל-${chosenSec}mm² עקב מפל מתח באורך ${lengthM}m.`);
  }

  return {
    preset,
    name: (customName && customName.trim()) ? customName.trim() : preset.defName,
    icon: preset.icon,
    device: 'MCB',
    poles: is3P ? '3P' : '1P',
    amps: stdAmps,
    curve: preset.curve,
    kw,
    lengthM,
    conductor,
    cableType: conductor === 'Al' ? 'XLPE (שחור)' : preset.cable,
    cores: is3P ? 5 : 3,
    crossSection: chosenSec,
    install: preset.ev ? 'בצינור / תעלה' : 'בקיר (בצינור)',
    phase: chosenPhase,
    rcdGroupId,
    hasSeriesRcd,
    seriesRcd,
    vd: vdFinal,
    notes
  };
}


// Quick Standalone Voltage Drop Calculator (inside Checks View)
function renderQuickVdCalc() {
  const resEl = document.getElementById('vdc-result');
  if (!resEl) return;
  const sys = document.getElementById('vdc-sys').value;
  const type = document.getElementById('vdc-type').value;
  const kw = Math.max(0.1, Number(document.getElementById('vdc-kw').value) || 3.5);
  const len = Math.max(1, Number(document.getElementById('vdc-len').value) || 35);
  const cond = document.getElementById('vdc-cond').value;
  const sec = Number(document.getElementById('vdc-sec').value) || 2.5;
  const is3P = sys === '3P';
  const ib = is3P ? (kw * 1000) / (Math.sqrt(3) * 400 * 0.95) : (kw * 1000) / (230 * 0.95);
  const estAmps = RATINGS.find(a => a >= ib) || RATINGS[RATINGS.length - 1];
  const vd = calculateVoltageDrop({
    lengthM: len,
    kw,
    amps: estAmps,
    is3P,
    crossSection: sec,
    conductor: cond,
    isLighting: type === 'lighting'
  });
  const col = vd.severity === 'error' ? 'var(--error)' : (vd.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
  const statusTxt = vd.ok ? (vd.severity === 'warning' ? '⚠ תקין אך קרוב לגבול' : '✓ עומד בתקן חוק החשמל') : `❌ חורג מהתקן (מותר ≤${vd.limitPct}%)`;
  resEl.innerHTML = `
    <div class="flex items-center gap-3 flex-wrap">
      <span>זרם עבודה: <strong class="font-mono ltr-num">${vd.ib.toFixed(1)}A</strong> (מא"ז מומלץ: <strong class="font-mono ltr-num">${estAmps}A</strong>)</span>
      <span>מפל מתח: <strong class="font-mono ltr-num text-sm" style="color:${col};">${vd.duPct.toFixed(2)}% (${vd.duV.toFixed(1)}V)</strong></span>
    </div>
    <div class="flex items-center gap-2.5 flex-wrap">
      <span>חתך כבל נדרש: <strong class="font-mono ltr-num px-2 py-0.5 rounded bg-[var(--secondary)]">${vd.recommendedSec} mm² ${cond}</strong></span>
      <span class="font-bold" style="color:${col};">${statusTxt}</span>
    </div>
  `;
}

// Before / After Phase Optimizer Modal Renderer
function openPhaseBalanceModal(plan) {
  const mod = document.getElementById('phase-balance-modal');
  const body = document.getElementById('phase-balance-body');
  const applyBtn = document.getElementById('btn-pb-apply');
  const mainIn = Number(state.meta.mainBreaker.amps) || 40;
  const phases = [
    { key: 'L1', label: 'L1 (R)', color: 'var(--warning)' },
    { key: 'L2', label: 'L2 (S)', color: 'var(--chart-2)' },
    { key: 'L3', label: 'L3 (T)', color: 'var(--chart-1)' }
  ];
  const renderBars = (stats) => phases.map(p => {
    const dem = stats.ampsDem[p.key];
    const pct = Math.min(100, (dem / Math.max(1, mainIn)) * 100);
    return `
      <div class="space-y-1">
        <div class="flex justify-between font-mono ltr-num">
          <span class="font-bold">${p.label}</span>
          <span>${dem.toFixed(1)}A (${stats.kwMap[p.key].toFixed(1)} kW)</span>
        </div>
        <div class="w-full rounded-full bg-[var(--secondary)] overflow-hidden" style="height:8px;">
          <div class="h-full rounded-full" style="width:${pct.toFixed(1)}%; background:${p.color};"></div>
        </div>
      </div>
    `;
  }).join('');

  const beforeImb = plan.before.imb.toFixed(0);
  const afterImb = plan.after.imb.toFixed(0);
  const improvedBadge = plan.moves.length === 0
    ? `<span class="px-2.5 py-1 rounded-full bg-[var(--secondary)] font-bold" style="color:var(--success);">✓ הפאזות כבר מאוזנות בצורה אופטימלית!</span>`
    : `<span class="px-2.5 py-1 rounded-full bg-[var(--secondary)] font-bold" style="color:var(--success);">אי-איזון יורד מ-${beforeImb}% ← ל-${afterImb}% (${plan.moves.length} העברות)</span>`;

  body.innerHTML = `
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <span class="text-[var(--muted-foreground)]">זרם ביקוש לפי מפסק ראשי <strong class="font-mono ltr-num">${mainIn}A</strong>:</span>
      ${improvedBadge}
    </div>
    <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit, minmax(230px, 1fr));">
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2.5">
        <div class="flex items-center justify-between">
          <strong class="text-xs">לפני האיזון</strong>
          <span class="font-mono ltr-num font-bold" style="color:${plan.before.imb > 25 ? 'var(--error)' : 'var(--muted-foreground)'};">אי-איזון ${beforeImb}%</span>
        </div>
        ${renderBars(plan.before)}
      </div>
      <div class="p-3 rounded-xl bg-[var(--card)] border space-y-2.5" style="border-color:var(--success);">
        <div class="flex items-center justify-between">
          <strong class="text-xs" style="color:var(--success);">אחרי האופטימיזציה ✨</strong>
          <span class="font-mono ltr-num font-bold" style="color:var(--success);">אי-איזון ${afterImb}%</span>
        </div>
        ${renderBars(plan.after)}
      </div>
    </div>
    ${plan.moves.length > 0 ? `
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-1.5">
        <div class="font-semibold">מעגלים שיועברו בין הפאזות (${plan.moves.length}):</div>
        <div class="space-y-1 overflow-y-auto" style="max-height:160px;">
          ${plan.moves.map(mv => `
            <div class="flex items-center justify-between px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)]">
              <span><strong class="font-mono ltr-num">Q${mv.num}</strong> — ${esc(mv.name)} <span class="text-[var(--muted-foreground)] font-mono ltr-num">(${mv.kw.toFixed(1)}kW)</span></span>
              <span class="font-mono ltr-num font-bold">${mv.from} → <span style="color:var(--primary);">${mv.to}</span></span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}
  `;
  if (applyBtn) applyBtn.disabled = plan.moves.length === 0;
  mod.classList.remove('hidden');
}

// Smart Auto Circuit & EV Wizard Controller (Docked in Left-Side Inspector Sidebar)
let activeSmartPresetId = 'sockets';
function renderSmartCircuitPreview() {
  const nameEl = document.getElementById('inp-sc-name');
  const kwEl = document.getElementById('inp-sc-kw');
  const lenEl = document.getElementById('inp-sc-len');
  const condEl = document.getElementById('inp-sc-cond');
  const card = document.getElementById('sc-preview-card');
  if (!nameEl || !kwEl || !lenEl || !condEl || !card) return null;
  const spec = computeSmartCircuitSpec(activeSmartPresetId, kwEl.value, lenEl.value, condEl.value, nameEl.value);
  const vdCol = spec.vd.severity === 'error' ? 'var(--error)' : (spec.vd.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
  const rcdTxt = spec.hasSeriesRcd
    ? `טורי Type ${spec.seriesRcd.type} (${spec.seriesRcd.amps}A)`
    : (state.rcdGroups.find(g => g.id === spec.rcdGroupId)?.name || 'פחת קבוצתי Type A');

  card.innerHTML = `
    <div class="flex items-center justify-between gap-1 flex-wrap">
      <strong style="font-size:11px;">3. מפרט אוטומטי:</strong>
      <span class="font-mono ltr-num font-bold" style="font-size:10.5px; color:${vdCol};">ΔU ${spec.vd.duPct.toFixed(2)}% ${spec.vd.ok ? '✓' : '⚠'}</span>
    </div>
    <div class="grid grid-cols-2 gap-1.5">
      <div class="px-1.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-[10px] text-[var(--muted-foreground)]">מא"ז (MCB)</div>
        <strong class="font-mono ltr-num" style="font-size:11px;">${spec.poles} ${spec.amps}A ${spec.curve}</strong>
      </div>
      <div class="px-1.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-[10px] text-[var(--muted-foreground)]">כבל וחתך</div>
        <strong class="font-mono ltr-num" style="font-size:11px;">${spec.cores}×${spec.crossSection}mm² ${spec.conductor}</strong>
      </div>
      <div class="px-1.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-[10px] text-[var(--muted-foreground)]">הגנת פחת</div>
        <strong class="leading-tight block truncate" style="font-size:10.5px;" title="${esc(rcdTxt)}">${esc(rcdTxt)}</strong>
      </div>
      <div class="px-1.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-[10px] text-[var(--muted-foreground)]">פאזה מאוזנת</div>
        <strong class="font-mono ltr-num" style="font-size:11px;">${esc(spec.phase)}</strong>
      </div>
    </div>
    ${spec.notes.length ? `
      <div class="space-y-1 pt-1">
        ${spec.notes.map(n => `<div class="px-2 py-1 rounded-md bg-[var(--background)] border border-[var(--border)] leading-tight" style="font-size:10.5px; color:${n.startsWith('⚠') ? 'var(--warning)' : 'var(--foreground)'};">${esc(n)}</div>`).join('')}
      </div>
    ` : ''}
  `;
  return spec;
}

function selectSmartPreset(presetId) {
  activeSmartPresetId = presetId;
  const pr = SMART_CIRCUIT_PRESETS.find(p => p.id === presetId) || SMART_CIRCUIT_PRESETS[0];
  const nameEl = document.getElementById('inp-sc-name');
  const kwEl = document.getElementById('inp-sc-kw');
  const lenEl = document.getElementById('inp-sc-len');
  const condEl = document.getElementById('inp-sc-cond');
  if (nameEl) nameEl.value = pr.defName;
  if (kwEl) kwEl.value = pr.kw;
  if (lenEl) lenEl.value = pr.len;
  if (condEl) condEl.value = 'Cu';
  document.querySelectorAll('[data-sc-preset]').forEach(btn => {
    const active = btn.getAttribute('data-sc-preset') === presetId;
    btn.className = active
      ? 'px-1.5 py-1.5 rounded-lg text-right leading-tight font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
      : 'px-1.5 py-1.5 rounded-lg text-right leading-tight border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] transition-colors';
    btn.style.fontSize = '11px';
  });
  renderSmartCircuitPreview();
}

function addSmartCircuitFromSidebar() {
  const spec = renderSmartCircuitPreview();
  if (!spec) return;
  const newCirc = {
    id: uid('c'),
    name: spec.name,
    icon: spec.icon,
    device: spec.device,
    poles: spec.poles,
    amps: spec.amps,
    curve: spec.curve,
    ka: 6,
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
  commitChange(() => {
    state.circuits.push(newCirc);
  });
  if (ui.view === 'panel' && typeof refreshPanelForViewport === 'function') setTimeout(refreshPanelForViewport, 30);
  else if (ui.view === 'canvas') setTimeout(fitToViewport, 30);
  showToast(`נוסף מעגל Q${state.circuits.length} (${newCirc.name}) — ${newCirc.poles} ${newCirc.amps}A • ${newCirc.cores}×${newCirc.crossSection}mm²!`);
}

function openSmartCircuitModal() {
  if ((ui.view === 'canvas' || ui.view === 'panel') && typeof toggleInlineSmartCircuit === 'function') {
    toggleInlineSmartCircuit(true);
    return;
  }
  ui.selection = { kind: 'smart-circuit', id: null };
  openInspector();
  renderInspector(analyzePanel());
  syncRightSidebarActiveState();
}

// v109: Shared compact inline host for BOTH SLD (#sld-smart-inline) and DIN Panel (#panel-inline-dock)
function getActiveInlineHost() {
  if (ui && ui.view === 'panel') {
    const dock = document.getElementById('panel-inline-dock');
    const content = document.getElementById('inspector-dock-content');
    const inspPanel = document.getElementById('inspector-panel');
    if (dock && content && content.parentElement === dock && inspPanel) {
      inspPanel.appendChild(content);
    }
    return dock;
  }
  return document.getElementById('sld-smart-inline');
}

// v96/v153/v154/v156: Inline New Circuit Panel — 1 item per row + live overrides + 1-tap inline RCD creation
let sciOverrides = { poles: null, amps: null, curve: null, crossSection: null, phase: null, rcdGroupId: null };

function resetSciOverrides() {
  sciOverrides = { poles: null, amps: null, curve: null, crossSection: null, phase: null, rcdGroupId: null };
}

function createQuickDefaultRcdGroup() {
  const nextIdx = state.rcdGroups.length + 1;
  const is3pPanel = state.meta.systemType === '3P';
  const poles = is3pPanel ? '4P' : '2P';
  const phase = is3pPanel ? '3~' : 'L1';
  const rawAmps = Math.max(40, Number(state.meta.mainBreaker?.amps) || 40);
  const stdAmps = [25, 40, 63, 80, 100].find(a => a >= rawAmps) || 63;
  const newG = { id: uid('rcd'), name: `פחת ${nextIdx}`, poles, phase, amps: stdAmps, ma: 30, type: 'A' };
  commitChange(() => {
    state.rcdGroups.push(newG);
  });
  showToast(`נוספה קבוצת ${newG.name} (${poles} ${stdAmps}A 30mA Type A)`);
  return newG;
}

function getEffectiveSmartSpec() {
  const presEl = document.getElementById('inp-sci-preset');
  const nameEl = document.getElementById('inp-sci-name');
  const kwEl = document.getElementById('inp-sci-kw');
  const lenEl = document.getElementById('inp-sci-len');
  const condEl = document.getElementById('inp-sci-cond');
  if (!presEl || !nameEl || !kwEl || !lenEl || !condEl) return null;
  const spec = computeSmartCircuitSpec(presEl.value, kwEl.value, lenEl.value, condEl.value, nameEl.value);
  const panelIs3P = state.meta.systemType === '3P';
  if (sciOverrides.poles && (sciOverrides.poles === '1P' || panelIs3P)) {
    spec.poles = sciOverrides.poles;
  }
  const is3P = (spec.poles === '3P' || spec.poles === '4P') && panelIs3P;
  spec.cores = is3P ? 5 : 3;
  if (sciOverrides.amps) spec.amps = Number(sciOverrides.amps);
  if (sciOverrides.curve) spec.curve = sciOverrides.curve;
  if (sciOverrides.crossSection) spec.crossSection = Number(sciOverrides.crossSection);
  if (sciOverrides.rcdGroupId !== null) {
    spec.rcdGroupId = sciOverrides.rcdGroupId;
    if (sciOverrides.rcdGroupId !== 'none') spec.hasSeriesRcd = false;
  }
  if (is3P) {
    spec.phase = '3~';
  } else if (sciOverrides.phase && ['L1', 'L2', 'L3'].includes(sciOverrides.phase) && panelIs3P) {
    spec.phase = sciOverrides.phase;
  } else if (!panelIs3P) {
    spec.phase = 'L1';
  }
  spec.vd = calculateVoltageDrop({
    lengthM: spec.lengthM,
    kw: spec.kw,
    amps: spec.amps,
    is3P,
    crossSection: spec.crossSection,
    conductor: spec.conductor,
    isLighting: spec.icon === 'lighting'
  });
  return spec;
}

function renderInlineSmartPreview() {
  const prevEl = document.getElementById('sci-preview');
  if (!prevEl) return null;
  const spec = getEffectiveSmartSpec();
  if (!spec) return null;
  const panelIs3P = state.meta.systemType === '3P';
  const is3P = spec.poles === '3P' || spec.poles === '4P';
  const vdCol = spec.vd.severity === 'error' ? 'var(--error)' : (spec.vd.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
  const selCls = 'bg-transparent border border-[var(--border)]/70 rounded px-1 py-0.5 font-mono ltr-num text-[10.5px] font-bold text-[var(--foreground)] cursor-pointer hover:border-[var(--primary)]';
  prevEl.innerHTML = `
    <div class="flex items-center justify-between gap-1.5 py-0.5 border-b border-[var(--border)]/60 text-[10.5px]">
      <span class="text-[var(--muted-foreground)] shrink-0">מא"ז</span>
      <div class="flex items-center gap-1" dir="ltr">
        <select id="sci-ov-poles" title="קטבים" class="${selCls}">
          <option value="1P" ${spec.poles === '1P' ? 'selected' : ''}>1P</option>
          ${panelIs3P ? `<option value="3P" ${spec.poles === '3P' ? 'selected' : ''}>3P</option>` : ''}
        </select>
        <select id="sci-ov-amps" title="זרם (A)" class="${selCls}">
          ${[6, 10, 13, 16, 20, 25, 32, 40, 50, 63].map(a => `<option value="${a}" ${Number(spec.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
        </select>
        <select id="sci-ov-curve" title="אופיין" class="${selCls}">
          ${['B', 'C', 'D', 'K', 'Z'].map(cv => `<option value="${cv}" ${spec.curve === cv ? 'selected' : ''}>${cv}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="flex items-center justify-between gap-1.5 py-0.5 border-b border-[var(--border)]/60 text-[10.5px]">
      <span class="text-[var(--muted-foreground)] shrink-0">כבל</span>
      <select id="sci-ov-cs" title="חתך כבל" class="${selCls}" dir="ltr">
        ${[1.5, 2.5, 4, 6, 10, 16, 25, 35, 50].map(s => `<option value="${s}" ${Number(spec.crossSection) === s ? 'selected' : ''}>${spec.cores}×${s}mm² ${spec.conductor}</option>`).join('')}
      </select>
    </div>
    <div class="flex items-center justify-between gap-1.5 py-0.5 border-b border-[var(--border)]/60 text-[10.5px]">
      <span class="text-[var(--muted-foreground)] shrink-0">פאזה</span>
      <select id="sci-ov-phase" title="פאזה" class="${selCls}" dir="ltr" ${is3P || !panelIs3P ? 'disabled' : ''}>
        ${is3P
          ? `<option value="3~" selected>3~</option>`
          : (panelIs3P
            ? ['L1', 'L2', 'L3'].map(ph => `<option value="${ph}" ${spec.phase === ph ? 'selected' : ''}>${ph}</option>`).join('')
            : `<option value="L1" selected>L1</option>`)}
      </select>
    </div>
    <div class="flex items-center justify-between gap-1.5 py-0.5 border-b border-[var(--border)]/60 text-[10.5px]">
      <span class="text-[var(--muted-foreground)] shrink-0">פחת</span>
      <select id="sci-ov-rcd" title="שיוך לפחת" class="max-w-[138px] bg-transparent border border-[var(--border)]/70 rounded px-1 py-0.5 text-[10.5px] font-semibold text-[var(--foreground)] cursor-pointer hover:border-[var(--primary)]">
        <option value="none" ${!spec.rcdGroupId || spec.rcdGroupId === 'none' ? 'selected' : ''}>${state.meta.hasMainRcd ? `-F0 פחת ראשי (${(state.meta.mainRcd && state.meta.mainRcd.ma) || 300}mA ${(state.meta.mainRcd && state.meta.mainRcd.type) || 'S'}) — אוטומטי` : 'ישיר מפס ראשי'}</option>
        ${state.rcdGroups.map((g, gi) => `<option value="${esc(g.id)}" ${spec.rcdGroupId === g.id ? 'selected' : ''}>-F${gi + 1} ${esc(g.name)}</option>`).join('')}
        <option value="__new__">+ צור פחת חדש...</option>
      </select>
    </div>
    <div class="flex items-center justify-between gap-2 py-0.5 text-[10.5px]">
      <span class="text-[var(--muted-foreground)]">מפל מתח (ΔU)</span>
      <span class="font-mono ltr-num font-bold" style="color:${vdCol};">${spec.vd.duPct.toFixed(2)}%</span>
    </div>
  `;

  document.getElementById('sci-ov-poles')?.addEventListener('change', (e) => {
    sciOverrides.poles = e.target.value;
    if (sciOverrides.poles === '3P') sciOverrides.phase = null;
    renderInlineSmartPreview();
  });
  document.getElementById('sci-ov-amps')?.addEventListener('change', (e) => {
    sciOverrides.amps = Number(e.target.value);
    renderInlineSmartPreview();
  });
  document.getElementById('sci-ov-curve')?.addEventListener('change', (e) => {
    sciOverrides.curve = e.target.value;
    renderInlineSmartPreview();
  });
  document.getElementById('sci-ov-cs')?.addEventListener('change', (e) => {
    sciOverrides.crossSection = Number(e.target.value);
    renderInlineSmartPreview();
  });
  document.getElementById('sci-ov-phase')?.addEventListener('change', (e) => {
    sciOverrides.phase = e.target.value;
    renderInlineSmartPreview();
  });
  document.getElementById('sci-ov-rcd')?.addEventListener('change', (e) => {
    if (e.target.value === '__new__') {
      const newG = createQuickDefaultRcdGroup();
      sciOverrides.rcdGroupId = newG.id;
    } else {
      sciOverrides.rcdGroupId = e.target.value;
    }
    renderInlineSmartPreview();
  });
  return spec;
}

function addInlineSmartCircuit() {
  const spec = getEffectiveSmartSpec();
  if (!spec) return;
  const newCirc = {
    id: uid('c'),
    name: spec.name,
    icon: spec.icon,
    device: spec.device,
    poles: spec.poles,
    amps: spec.amps,
    curve: spec.curve,
    ka: 6,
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
  commitChange(() => {
    state.circuits.push(newCirc);
  });
  setTimeout(fitToViewport, 30);
  sciOverrides.phase = null; // auto-balance next circuit phase
  renderInlineSmartPreview();
  showToast(`נוסף מעגל Q${state.circuits.length} (${newCirc.name}) — ${newCirc.poles} ${newCirc.amps}A ${newCirc.curve} • ${newCirc.cores}×${newCirc.crossSection}mm²`);
}

function renderInlineSmartCircuit() {
  const host = getActiveInlineHost();
  if (!host) return;
  resetSciOverrides();
  const curPr = SMART_CIRCUIT_PRESETS.find(p => p.id === activeSmartPresetId) || SMART_CIRCUIT_PRESETS[0];
  const initKwSld = Math.max(1, Math.min(22, Math.floor(curPr.kw)));
  const initLenSld = Math.max(10, Math.min(100, Math.round(curPr.len / 10) * 10));
  const stepBtnCls = 'flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold text-sm select-none cursor-pointer';
  host.innerHTML = `
    <div class="flex items-center justify-between">
      <strong class="text-[11px] text-[var(--foreground)]">הוספת מעגל חדש</strong>
      <button id="btn-sci-close" type="button" title="סגור" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold">✕</button>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סוג צרכן</label>
      <select id="inp-sci-preset" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
        ${SMART_CIRCUIT_PRESETS.map(p => `<option value="${esc(p.id)}" ${p.id === curPr.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שם המעגל</label>
      <input id="inp-sci-name" type="text" value="${esc(curPr.defName)}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label class="text-[10px] text-[var(--muted-foreground)]">הספק (kW)</label>
        <span class="text-[9px] text-[var(--muted-foreground)]">סליידר ×1 • ±0.1</span>
      </div>
      <div class="flex items-center gap-1.5" dir="ltr">
        <button id="btn-sci-kw-minus" type="button" title="-0.1 kW" style="height:34px;font-size:16px;" class="${stepBtnCls}">−</button>
        <input id="inp-sci-kw" type="number" step="0.1" min="0.1" max="50" value="${curPr.kw}" style="width:52px;height:34px;" class="shrink-0 px-1 text-center bg-[var(--background)] border border-[var(--border)] font-mono ltr-num font-bold text-xs" />
        <button id="btn-sci-kw-plus" type="button" title="+0.1 kW" style="height:34px;font-size:16px;" class="${stepBtnCls}">+</button>
      </div>
      <div dir="ltr" class="px-0.5">
        <input id="sld-sci-kw" type="range" min="1" max="22" step="1" value="${initKwSld}" class="w-full h-1.5 accent-[var(--primary)] cursor-pointer" />
      </div>
    </div>
    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label class="text-[10px] text-[var(--muted-foreground)]">אורך (מ׳)</label>
        <span class="text-[9px] text-[var(--muted-foreground)]">סליידר ×10 • ±1</span>
      </div>
      <div class="flex items-center gap-1.5" dir="ltr">
        <button id="btn-sci-len-minus" type="button" title="-1 מ׳" style="height:34px;font-size:16px;" class="${stepBtnCls}">−</button>
        <input id="inp-sci-len" type="number" step="1" min="1" max="200" value="${curPr.len}" style="width:52px;height:34px;" class="shrink-0 px-1 text-center bg-[var(--background)] border border-[var(--border)] font-mono ltr-num font-bold text-xs" />
        <button id="btn-sci-len-plus" type="button" title="+1 מ׳" style="height:34px;font-size:16px;" class="${stepBtnCls}">+</button>
      </div>
      <div dir="ltr" class="px-0.5">
        <input id="sld-sci-len" type="range" min="10" max="100" step="10" value="${initLenSld}" class="w-full h-1.5 accent-[var(--primary)] cursor-pointer" />
      </div>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מוליך</label>
      <select id="inp-sci-cond" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
        <option value="Cu" selected>נחושת (Cu)</option>
        <option value="Al">אלומיניום (Al)</option>
      </select>
    </div>
    <div id="sci-preview" class="p-1.5 bg-[var(--background)] border border-[var(--border)] space-y-0.5"></div>
    <button id="btn-sci-add" type="button" class="w-full py-1.5 bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[11px] hover:opacity-90">+ הוסף מעגל ללוח</button>
  `;

  const kwInp = document.getElementById('inp-sci-kw');
  const lenInp = document.getElementById('inp-sci-len');
  const kwSld = document.getElementById('sld-sci-kw');
  const lenSld = document.getElementById('sld-sci-len');

  const setKwVal = (val) => {
    const v = Math.max(0.1, Math.min(50, Math.round((Number(val) || 0.1) * 10) / 10));
    kwInp.value = v;
    kwSld.value = Math.max(1, Math.min(22, Math.floor(v)));
    resetSciOverrides();
    renderInlineSmartPreview();
  };
  const setLenVal = (val) => {
    const v = Math.max(1, Math.min(200, Math.round(Number(val) || 1)));
    lenInp.value = v;
    lenSld.value = Math.max(10, Math.min(100, Math.round(v / 10) * 10));
    resetSciOverrides();
    renderInlineSmartPreview();
  };

  document.getElementById('btn-sci-close').addEventListener('click', () => toggleInlineSmartCircuit(false));
  document.getElementById('inp-sci-preset').addEventListener('change', (e) => {
    activeSmartPresetId = e.target.value;
    resetSciOverrides();
    const pr = SMART_CIRCUIT_PRESETS.find(p => p.id === activeSmartPresetId) || SMART_CIRCUIT_PRESETS[0];
    document.getElementById('inp-sci-name').value = pr.defName;
    kwInp.value = pr.kw;
    lenInp.value = pr.len;
    kwSld.value = Math.max(1, Math.min(22, Math.floor(pr.kw)));
    lenSld.value = Math.max(10, Math.min(100, Math.round(pr.len / 10) * 10));
    renderInlineSmartPreview();
  });
  kwSld.addEventListener('input', () => setKwVal(kwSld.value));
  lenSld.addEventListener('input', () => setLenVal(lenSld.value));
  document.getElementById('btn-sci-kw-minus').addEventListener('click', () => setKwVal((Number(kwInp.value) || 0.1) - 0.1));
  document.getElementById('btn-sci-kw-plus').addEventListener('click', () => setKwVal((Number(kwInp.value) || 0) + 0.1));
  document.getElementById('btn-sci-len-minus').addEventListener('click', () => setLenVal((Number(lenInp.value) || 1) - 1));
  document.getElementById('btn-sci-len-plus').addEventListener('click', () => setLenVal((Number(lenInp.value) || 0) + 1));
  kwInp.addEventListener('input', () => { kwSld.value = Math.max(1, Math.min(22, Math.floor(Number(kwInp.value) || 1))); resetSciOverrides(); renderInlineSmartPreview(); });
  lenInp.addEventListener('input', () => { lenSld.value = Math.max(10, Math.min(100, Math.round((Number(lenInp.value) || 10) / 10) * 10)); resetSciOverrides(); renderInlineSmartPreview(); });
  document.getElementById('inp-sci-cond')?.addEventListener('change', () => { resetSciOverrides(); renderInlineSmartPreview(); });
  document.getElementById('inp-sci-name')?.addEventListener('input', renderInlineSmartPreview);
  document.getElementById('btn-sci-add').addEventListener('click', addInlineSmartCircuit);
  renderInlineSmartPreview();
}

function toggleInlineSmartCircuit(forceOpen) {
  const host = getActiveInlineHost();
  if (!host) { openSmartCircuitModal(); return; }
  const isSameMode = host.getAttribute('data-inline-mode') === 'smart' && !host.classList.contains('hidden');
  const open = typeof forceOpen === 'boolean' ? forceOpen : !isSameMode;
  host.classList.toggle('hidden', !open);
  if (open) {
    if (ui.selection && ui.selection.kind !== 'none') {
      ui.selection = { kind: 'none', id: null };
      const sldSvg = document.querySelector('#svg-host svg');
      if (sldSvg) {
        sldSvg.classList.remove('sld-has-selection');
        sldSvg.querySelectorAll('.sld-circ-selected').forEach(el => el.classList.remove('sld-circ-selected'));
      }
    }
    const sb = host.closest('.sld-sidebar');
    if (sb) sb.classList.remove('is-collapsed');
    if (typeof syncToolsToggleBtn === 'function') syncToolsToggleBtn();
    host.setAttribute('data-inline-mode', 'smart');
    renderInlineSmartCircuit();
    setTimeout(() => { try { host.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else {
    host.removeAttribute('data-inline-mode');
  }
}

// v122/v153: Inline New RCD Group Form in right sidebar — 1 field per row
function renderInlineNewRcd(initialRole) {
  const host = getActiveInlineHost();
  if (!host) return;
  const nextIdx = state.rcdGroups.length + 1;
  const is3pPanel = state.meta.systemType === '3P';
  const defPoles = is3pPanel ? '4P' : '2P';
  const defAmps = Math.max(40, Number(state.meta.mainBreaker?.amps) || 40);
  const ampOpts = [25, 40, 63, 80, 100, 125];
  const selAmps = ampOpts.includes(defAmps) ? defAmps : (ampOpts.find(a => a >= defAmps) || 63);
  const role = initialRole === 'main' ? 'main' : 'group';
  const isMain = role === 'main';
  const curMr = state.meta.mainRcd || (typeof getMainRcd === 'function' ? getMainRcd() : { poles: defPoles, amps: selAmps, ma: 300, type: 'S' });
  const initPoles = isMain ? (curMr.poles || defPoles) : defPoles;
  const initAmps = isMain ? (Number(curMr.amps) || selAmps) : selAmps;
  const initMa = isMain ? (Number(curMr.ma) || 300) : 30;
  const initType = isMain ? (curMr.type || 'S') : 'A';

  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <strong class="text-[11px] text-[var(--foreground)]">הוספת פחת חדש</strong>
      <button id="btn-nri-close" type="button" title="סגור (Esc)" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="grid grid-cols-2 gap-1">
      <button id="btn-nri-role-group" type="button" class="py-1 rounded border text-[10.5px] font-bold ${!isMain ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]' : 'border-[var(--border)] bg-[var(--background)] text-[var(--foreground)]'}">פחת קבוצתי (-F${nextIdx})</button>
      <button id="btn-nri-role-main" type="button" class="py-1 rounded border text-[10.5px] font-bold ${isMain ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]' : 'border-[var(--border)] bg-[var(--background)] text-[var(--foreground)]'}">פחת ראשי (-F0)${state.meta.hasMainRcd ? ' ✓' : ''}</button>
    </div>
    ${!isMain ? `
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שם קבוצת פחת</label>
      <input id="inp-nri-name" type="text" value="פחת ${nextIdx}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    ` : `<div class="px-2 py-1 rounded bg-[var(--secondary)] text-[10px] text-[var(--muted-foreground)]">פחת ראשי (-F0) מותקן בטור מיד אחרי המפסק הראשי (-Q0). מומלץ 300mA Type S לסלקטיביות.</div>`}
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">קטבים</label>
      <select id="inp-nri-poles" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        <option value="4P" ${initPoles === '4P' ? 'selected' : ''}>4P (תלת-פאזי)</option>
        <option value="2P" ${initPoles === '2P' ? 'selected' : ''}>2P (חד-פאזי)</option>
      </select>
    </div>
    ${!isMain ? `
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">פאזה</label>
      <select id="inp-nri-phase" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]" ${initPoles === '4P' ? 'disabled' : ''}>
        ${initPoles === '4P'
          ? '<option value="3~" selected>3~</option>'
          : '<option value="L1" selected>L1</option><option value="L2">L2</option><option value="L3">L3</option>'}
      </select>
    </div>
    ` : ''}
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">זרם (A)</label>
      <select id="inp-nri-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        ${ampOpts.map(a => `<option value="${a}" ${initAmps === a ? 'selected' : ''}>${a}A</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">רגישות</label>
      <select id="inp-nri-ma" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        ${[10, 30, 100, 300, 500].map(m => `<option value="${m}" ${m === initMa ? 'selected' : ''}>${m}mA</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סוג (Type)</label>
      <select id="inp-nri-type" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        <option value="A" ${initType === 'A' ? 'selected' : ''}>Type A (תקני)</option>
        <option value="AP-R" ${initType === 'AP-R' ? 'selected' : ''}>Type A AP-R (חסינות 3000A)</option>
        <option value="S" ${initType === 'S' ? 'selected' : ''}>Type A S (סלקטיבי 5000A)</option>
        <option value="B" ${initType === 'B' ? 'selected' : ''}>Type B (EV / ממירים)</option>
        <option value="B S" ${initType === 'B S' ? 'selected' : ''}>Type B S (סלקטיבי EV)</option>
        <option value="F" ${initType === 'F' ? 'selected' : ''}>Type F</option>
      </select>
    </div>
    ${!isMain ? `
    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label class="text-[10px] text-[var(--muted-foreground)]">מעגלים ראשוניים</label>
        <span id="lbl-nri-circs" class="font-mono text-[10px] font-bold text-[var(--foreground)]">0</span>
      </div>
      <div class="flex items-center gap-1.5" dir="ltr">
        <button id="btn-nri-circs-minus" type="button" title="-1" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">−</button>
        <input id="inp-nri-circs" type="number" min="0" max="12" value="0" style="width:52px;height:34px;" class="shrink-0 px-1 text-center bg-[var(--background)] border border-[var(--border)] font-mono ltr-num font-bold text-xs" />
        <button id="btn-nri-circs-plus" type="button" title="+1" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">+</button>
      </div>
      <div dir="ltr" class="px-0.5">
        <input id="sld-nri-circs" type="range" min="0" max="12" step="1" value="0" class="w-full h-1.5 accent-[var(--primary)] cursor-pointer" />
      </div>
    </div>
    <button id="btn-nri-add" type="button" class="w-full py-1.5 bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[11px] hover:opacity-90">+ הוסף פחת ללוח</button>
    ` : `
    <button id="btn-nri-save-main" type="button" class="w-full py-1.5 bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[11px] hover:opacity-90">${state.meta.hasMainRcd ? '✓ עדכן פחת ראשי (-F0)' : '+ הוסף פחת ראשי (-F0)'}</button>
    ${state.meta.hasMainRcd ? `<button id="btn-nri-del-main" type="button" class="w-full py-1 rounded border border-red-500/50 text-red-600 font-semibold text-[10.5px] hover:bg-red-500/10">✕ הסר פחת ראשי (-F0)</button>` : ''}
    `}
  `;

  document.getElementById('btn-nri-close')?.addEventListener('click', () => toggleInlineNewRcd(false));
  document.getElementById('btn-nri-role-group')?.addEventListener('click', () => renderInlineNewRcd('group'));
  document.getElementById('btn-nri-role-main')?.addEventListener('click', () => renderInlineNewRcd('main'));

  const polesEl = document.getElementById('inp-nri-poles');
  const phaseEl = document.getElementById('inp-nri-phase');
  const nriCircInp = document.getElementById('inp-nri-circs');
  const nriCircSld = document.getElementById('sld-nri-circs');
  const nriCircLbl = document.getElementById('lbl-nri-circs');
  const setNriCircs = (val) => {
    const v = Math.max(0, Math.min(12, Math.round(Number(val) || 0)));
    if (nriCircInp) nriCircInp.value = v;
    if (nriCircSld) nriCircSld.value = v;
    if (nriCircLbl) nriCircLbl.textContent = String(v);
  };
  nriCircSld?.addEventListener('input', () => setNriCircs(nriCircSld.value));
  nriCircInp?.addEventListener('input', () => setNriCircs(nriCircInp.value));
  document.getElementById('btn-nri-circs-minus')?.addEventListener('click', () => setNriCircs((Number(nriCircInp?.value) || 0) - 1));
  document.getElementById('btn-nri-circs-plus')?.addEventListener('click', () => setNriCircs((Number(nriCircInp?.value) || 0) + 1));

  polesEl?.addEventListener('change', () => {
    if (!phaseEl) return;
    const is4p = polesEl.value === '4P';
    phaseEl.disabled = is4p;
    phaseEl.innerHTML = is4p
      ? '<option value="3~" selected>3~</option>'
      : '<option value="L1" selected>L1</option><option value="L2">L2</option><option value="L3">L3</option>';
  });

  document.getElementById('btn-nri-add')?.addEventListener('click', () => {
    const name = (document.getElementById('inp-nri-name')?.value || '').trim() || `פחת ${state.rcdGroups.length + 1}`;
    const poles = polesEl?.value || defPoles;
    const phase = poles === '4P' ? '3~' : (phaseEl?.value || 'L1');
    const amps = Number(document.getElementById('inp-nri-amps')?.value) || 40;
    const ma = Number(document.getElementById('inp-nri-ma')?.value) || 30;
    const type = document.getElementById('inp-nri-type')?.value || 'A';
    const initCircs = Math.max(0, Math.min(12, parseInt(document.getElementById('inp-nri-circs')?.value, 10) || 0));
    const newG = { id: uid('rcd'), name, poles, phase, amps, ma, type };
    commitChange(() => {
      state.rcdGroups.push(newG);
    });
    if (initCircs > 0 && typeof addNewCircuit === 'function') {
      addNewCircuit(newG.id, initCircs, true);
    }
    showToast(`נוספה קבוצת ${newG.name} (${poles} ${amps}A ${ma}mA ${type})`);
    renderInlineNewRcd('group');
  });

  document.getElementById('btn-nri-save-main')?.addEventListener('click', () => {
    const poles = polesEl?.value || defPoles;
    const amps = Number(document.getElementById('inp-nri-amps')?.value) || 40;
    const ma = Number(document.getElementById('inp-nri-ma')?.value) || 300;
    const type = document.getElementById('inp-nri-type')?.value || 'S';
    commitChange(() => {
      state.meta.hasMainRcd = true;
      state.meta.mainRcd = { poles, amps, ma, type };
    });
    showToast(`✓ פחת ראשי (-F0) עודכן: ${poles} ${amps}A ${ma}mA Type ${type}`);
    renderInlineNewRcd('main');
  });

  document.getElementById('btn-nri-del-main')?.addEventListener('click', () => {
    commitChange(() => {
      state.meta.hasMainRcd = false;
    });
    showToast('פחת ראשי (-F0) הוסר מהלוח');
    renderInlineNewRcd('main');
  });
}

function toggleInlineNewRcd(forceOpen) {
  const host = getActiveInlineHost();
  if (!host) { if (typeof addNewRcdGroup === 'function') addNewRcdGroup(); return; }
  const isSameMode = host.getAttribute('data-inline-mode') === 'new-rcd' && !host.classList.contains('hidden');
  const open = typeof forceOpen === 'boolean' ? forceOpen : !isSameMode;
  host.classList.toggle('hidden', !open);
  if (open) {
    if (ui.selection && ui.selection.kind !== 'none') {
      ui.selection = { kind: 'none', id: null };
      const sldSvg = document.querySelector('#svg-host svg');
      if (sldSvg) {
        sldSvg.classList.remove('sld-has-selection');
        sldSvg.querySelectorAll('.sld-circ-selected').forEach(el => el.classList.remove('sld-circ-selected'));
      }
    }
    const sb = host.closest('.sld-sidebar');
    if (sb) sb.classList.remove('is-collapsed');
    if (typeof syncToolsToggleBtn === 'function') syncToolsToggleBtn();
    host.setAttribute('data-inline-mode', 'new-rcd');
    renderInlineNewRcd();
    setTimeout(() => { try { host.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 30);
  } else {
    host.removeAttribute('data-inline-mode');
  }
}

// v97/v153/v157: Inline RCD Group Editor in SLD right sidebar — 1 field per row + slider for adding circuits
function renderInlineRcdEditor(rcdId) {
  const host = getActiveInlineHost();
  if (!host) return;
  const gIdx = state.rcdGroups.findIndex(g => g.id === rcdId);
  if (gIdx === -1) {
    if (host.getAttribute('data-inline-mode') === 'rcd') {
      host.classList.add('hidden');
      host.removeAttribute('data-inline-mode');
    }
    return;
  }
  const g = state.rcdGroups[gIdx];
  const is3pPanel = state.meta.systemType === '3P';
  const rcdPhase = g.poles === '4P' ? '3~' : (g.phase && ['L1', 'L2', 'L3'].includes(g.phase) ? g.phase : 'L1');
  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'rcd');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <div class="flex items-center gap-1 min-w-0">
        <span class="px-1 py-0.2 bg-[var(--secondary)] font-mono text-[10px] font-bold">F${gIdx + 1}</span>
        <strong class="text-[11px] truncate">${esc(g.name)}</strong>
      </div>
      <button id="btn-ri-close" type="button" title="סגור" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שם קבוצת פחת</label>
      <input id="inp-ri-name" type="text" value="${esc(g.name)}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">קטבים</label>
      <select id="inp-ri-poles" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        <option value="2P" ${g.poles === '2P' ? 'selected' : ''}>2P</option>
        <option value="4P" ${g.poles === '4P' ? 'selected' : ''}>4P</option>
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">פאזה</label>
      <select id="inp-ri-phase" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]" ${g.poles === '4P' || !is3pPanel ? 'disabled' : ''}>
        ${g.poles === '4P'
          ? `<option value="3~" selected>3~</option>`
          : (is3pPanel
            ? ['L1', 'L2', 'L3'].map(ph => `<option value="${ph}" ${rcdPhase === ph ? 'selected' : ''}>${ph}</option>`).join('')
            : `<option value="L1" selected>L1</option>`)}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">זרם (In)</label>
      <select id="inp-ri-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[25, 40, 63, 80, 100].map(a => `<option value="${a}" ${Number(g.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">רגישות</label>
      <select id="inp-ri-ma" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[10, 30, 100, 300].map(m => `<option value="${m}" ${Number(g.ma) === m ? 'selected' : ''}>${m}mA</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סוג (Type)</label>
      <select id="inp-ri-type" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        <option value="A" ${g.type === 'A' ? 'selected' : ''}>Type A (תקני)</option>
        <option value="AP-R" ${g.type === 'AP-R' ? 'selected' : ''}>Type A AP-R (חסינות 3000A)</option>
        <option value="S" ${g.type === 'S' ? 'selected' : ''}>Type A S (סלקטיבי 5000A)</option>
        <option value="B" ${g.type === 'B' ? 'selected' : ''}>Type B (EV / ממירים)</option>
        <option value="B S" ${g.type === 'B S' ? 'selected' : ''}>Type B S (סלקטיבי EV)</option>
        <option value="F" ${g.type === 'F' ? 'selected' : ''}>Type F</option>
        <option value="AC" ${g.type === 'AC' ? 'selected' : ''}>Type AC</option>
      </select>
    </div>
    ${typeof resolveAbbRcdSpec === 'function' ? (() => {
      const rAbb = resolveAbbRcdSpec(g);
      return `<div class="p-1.5 rounded bg-[var(--secondary)]/60 border border-[var(--border)] text-[9.5px] font-mono ltr-num space-y-0.5">
        <div class="font-bold text-[var(--foreground)]">ABB ${esc(rAbb.typeCode)}</div>
        <div class="text-[var(--muted-foreground)]">${esc(rAbb.orderCode)} • ${rAbb.torqueNm} Nm</div>
        <div class="text-[var(--muted-foreground)]">${rAbb.weightKg} kg • ${rAbb.surgeA}A (8/20μs) • ≤${rAbb.maxWireSolidMm2}mm²</div>
      </div>`;
    })() : ''}
    ${(() => {
      const feedOpts = typeof getRcdFeederOptions === 'function' ? getRcdFeederOptions(state, g.id) : [{ key: 'auto', label: '⚡ אוטומטי (תקני)' }];
      const curFeed = (g.fedFrom && feedOpts.some(o => o.key === g.fedFrom)) ? g.fedFrom : 'auto';
      const upstreamRcd = curFeed.startsWith('rcd:') ? (state.rcdGroups || []).find(x => x.id === curFeed.slice(4)) : null;
      const nonSelective = upstreamRcd && Number(upstreamRcd.ma || 30) <= Number(g.ma || 30);
      return `
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">מוזן מ־ (מקור הזנה)</label>
        <select id="inp-ri-fedfrom" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
          ${feedOpts.map(o => `<option value="${esc(o.key)}" ${curFeed === o.key ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
        ${nonSelective ? `<div class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">⚠ אין סלקטיביות: פחת מזין (${upstreamRcd.ma}mA) אינו סלקטיבי מול ${g.ma}mA</div>` : ''}
      </div>`;
    })()}
    <div class="pt-1 border-t border-[var(--border)] space-y-1.5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] text-[var(--muted-foreground)]">הוספת מעגלים לקבוצה</span>
        <span id="lbl-ri-add-count" class="font-mono text-[10px] font-bold text-[var(--foreground)]">1</span>
      </div>
      <div class="flex items-center gap-1.5" dir="ltr">
        <button id="btn-ri-cnt-minus" type="button" title="-1" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">−</button>
        <input id="inp-ri-add-count" type="number" min="1" max="24" value="1" style="width:52px;height:34px;" class="shrink-0 px-1 text-center bg-[var(--background)] border border-[var(--border)] font-mono ltr-num font-bold text-xs" />
        <button id="btn-ri-cnt-plus" type="button" title="+1" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">+</button>
      </div>
      <div dir="ltr" class="px-0.5">
        <input id="sld-ri-add-count" type="range" min="1" max="16" step="1" value="1" class="w-full h-1.5 accent-[var(--primary)] cursor-pointer" />
      </div>
      <button id="btn-ri-add-circ" type="button" class="w-full py-1.5 bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[11px] hover:opacity-90">+ הוסף מעגלים לקבוצה</button>
      <button id="btn-ri-del" type="button" class="w-full py-1 border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-semibold text-[10.5px]">מחק קבוצת פחת</button>
    </div>
  `;

  const updR = (fn) => commitChange(() => fn(state.rcdGroups[gIdx]));
  document.getElementById('btn-ri-close').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    ui.selection = { kind: 'none', id: null };
    renderAll();
  });
  document.getElementById('inp-ri-name').addEventListener('change', e => updR(x => x.name = e.target.value));
  document.getElementById('inp-ri-poles').addEventListener('change', e => updR(x => {
    x.poles = e.target.value;
    if (x.poles === '4P') {
      x.phase = '3~';
    } else {
      if (!['L1', 'L2', 'L3'].includes(x.phase)) x.phase = 'L1';
      state.circuits.forEach(c => {
        if (c.rcdGroupId === x.id && c.poles !== '3P' && c.poles !== '4P' && c.device !== 'RCBO') c.phase = x.phase;
      });
    }
  }));
  document.getElementById('inp-ri-phase').addEventListener('change', e => updR(x => {
    x.phase = e.target.value;
    if (x.poles === '2P' && ['L1', 'L2', 'L3'].includes(x.phase)) {
      state.circuits.forEach(c => {
        if (c.rcdGroupId === x.id && c.poles !== '3P' && c.poles !== '4P' && c.device !== 'RCBO') c.phase = x.phase;
      });
    }
  }));
  document.getElementById('inp-ri-amps').addEventListener('change', e => updR(x => x.amps = Number(e.target.value)));
  document.getElementById('inp-ri-ma').addEventListener('change', e => updR(x => x.ma = Number(e.target.value)));
  document.getElementById('inp-ri-type').addEventListener('change', e => updR(x => x.type = e.target.value));
  document.getElementById('inp-ri-fedfrom')?.addEventListener('change', e => updR(x => { x.fedFrom = e.target.value || 'auto'; }));
  const riCntInp = document.getElementById('inp-ri-add-count');
  const riCntSld = document.getElementById('sld-ri-add-count');
  const riCntLbl = document.getElementById('lbl-ri-add-count');
  const setRiCnt = (val) => {
    const v = Math.max(1, Math.min(24, Math.round(Number(val) || 1)));
    if (riCntInp) riCntInp.value = v;
    if (riCntSld) riCntSld.value = Math.min(16, v);
    if (riCntLbl) riCntLbl.textContent = String(v);
  };
  riCntSld?.addEventListener('input', () => setRiCnt(riCntSld.value));
  riCntInp?.addEventListener('input', () => setRiCnt(riCntInp.value));
  document.getElementById('btn-ri-cnt-minus')?.addEventListener('click', () => setRiCnt((Number(riCntInp?.value) || 1) - 1));
  document.getElementById('btn-ri-cnt-plus')?.addEventListener('click', () => setRiCnt((Number(riCntInp?.value) || 1) + 1));
  document.getElementById('btn-ri-add-circ').addEventListener('click', () => {
    const cnt = Math.max(1, Math.min(24, parseInt(riCntInp?.value, 10) || 1));
    addNewCircuit(g.id, cnt, true);
  });
  document.getElementById('btn-ri-del').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    commitChange(() => {
      state.rcdGroups.splice(gIdx, 1);
      const fallback = state.rcdGroups[0] ? state.rcdGroups[0].id : 'none';
      state.circuits.forEach(c => { if (c.rcdGroupId === g.id) c.rcdGroupId = fallback; });
      ui.selection = { kind: 'none', id: null };
    });
    showToast('קבוצת הפחת נמחקה');
  });
}

// v104/v153: Inline Main Panel & Main Breaker Editor in SLD right sidebar — 1 field per row
function renderInlinePanelEditor() {
  const host = getActiveInlineHost();
  if (!host) return;
  const m = state.meta;
  const mb = m.mainBreaker;
  const mr = m.mainRcd || (typeof getMainRcd === 'function' ? getMainRcd() : { poles: m.systemType === '3P' ? '4P' : '2P', amps: mb.amps, ma: 300, type: 'S' });
  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'panel');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <div class="flex items-center gap-1 min-w-0">
        <span class="px-1 py-0.2 bg-[var(--secondary)] font-mono text-[10px] font-bold">Q0</span>
        <strong class="text-[11px] truncate">הגדרות המפסק הראשי</strong>
      </div>
      <button id="btn-pi-close" type="button" title="סגור" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שם הלוח</label>
      <input id="inp-pi-panel" type="text" value="${esc(m.panelName)}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שם פרויקט / לקוח</label>
      <input id="inp-pi-proj" type="text" value="${esc(m.projectName || '')}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שיטת הזנה</label>
      <select id="inp-pi-sys" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
        <option value="3P" ${m.systemType === '3P' ? 'selected' : ''}>3×400V (תלת-פאזי)</option>
        <option value="1P" ${m.systemType === '1P' ? 'selected' : ''}>1×230V (חד-פאזי)</option>
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שיטת הארקה</label>
      <select id="inp-pi-earth" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${['TN-C-S', 'TN-S', 'TT', 'IT'].map(e => `<option value="${e}" ${m.earthing === e ? 'selected' : ''}>${e}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">כבל הזנה ראשי</label>
      <input id="inp-pi-cable" type="text" value="${esc(m.incomingCable || '')}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]" />
    </div>
    <div class="pt-1 border-t border-[var(--border)] space-y-1.5">
      <div class="text-[10px] font-bold text-[var(--muted-foreground)]">מפסק ראשי (-Q0)</div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">סוג מפסק</label>
        <select id="inp-pi-mbtype" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
          ${['MCB', 'MCCB', 'Isolator'].map(t => `<option value="${t}" ${mb.type === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">קטבים</label>
        <select id="inp-pi-mbpoles" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
          ${['1P', '2P', '3P', '4P'].map(p => `<option value="${p}" ${mb.poles === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">זרם נקוב (In)</label>
        <select id="inp-pi-mbamps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
          ${[25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 400].map(a => `<option value="${a}" ${Number(mb.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">כושר ניתוק Icu (kA)</label>
        <select id="inp-pi-mbka" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
          ${[6, 10, 15, 25, 36, 50].map(k => `<option value="${k}" ${Number(mb.ka || 10) === k ? 'selected' : ''}>${k}kA</option>`).join('')}
        </select>
      </div>
      ${mb.type === 'MCB' ? (() => {
        const mbAbb = typeof resolveAbbMcbSpec === 'function'
          ? resolveAbbMcbSpec({ poles: mb.poles, amps: mb.amps, curve: mb.curve || 'C', ka: mb.ka || 10, abbSeries: mb.abbSeries || 'auto', isMain: true })
          : null;
        const curSer = mb.abbSeries || 'auto';
        return `
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">סדרת ABB (-Q0)</label>
        <select id="inp-pi-mbseries" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[10.5px]">
          <option value="auto" ${curSer === 'auto' ? 'selected' : ''}>אוטומטי לפי Icu / In</option>
          <option value="S200" ${curSer === 'S200' ? 'selected' : ''}>S200 (6kA • 1M)</option>
          <option value="S200M" ${curSer === 'S200M' ? 'selected' : ''}>S200M (10kA • 1M)</option>
          <option value="S200P" ${curSer === 'S200P' ? 'selected' : ''}>S200P (15–25kA • 1M)</option>
          <option value="S750DR" ${curSer === 'S750DR' ? 'selected' : ''}>S750 DR (ראשי סלקטיבי 25kA • 1.5M)</option>
          <option value="S800C" ${curSer === 'S800C' ? 'selected' : ''}>S800C (25kA עד 125A • 1.5M)</option>
          <option value="S800N" ${curSer === 'S800N' ? 'selected' : ''}>S800N (36kA עד 125A • 1.5M)</option>
          <option value="S800S" ${curSer === 'S800S' ? 'selected' : ''}>S800S (50kA עד 125A • 1.5M)</option>
        </select>
      </div>
      ${mbAbb ? `<div class="p-1.5 rounded bg-[var(--secondary)]/60 border border-[var(--border)] text-[9.5px] font-mono ltr-num space-y-0.5">
        <div class="font-bold text-[var(--foreground)]">ABB ${esc(mbAbb.typeCode)}</div>
        <div class="text-[var(--muted-foreground)]">${esc(mbAbb.orderCode)} • ${mbAbb.torqueNm} Nm</div>
        <div class="text-[var(--muted-foreground)]">${mbAbb.weightKg} kg • ≤${mbAbb.maxWireSolidMm2}mm² • ${mbAbb.dinModules}M</div>
      </div>` : ''}`;
      })() : ''}
    </div>
    <div class="pt-1.5 border-t border-[var(--border)]">
      <button id="btn-pi-goto-mainrcd" type="button" class="w-full px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[10.5px] font-semibold">🛡 הגדרות פחת ראשי (-F0)${m.hasMainRcd ? ' ✓' : ''}</button>
    </div>
    <div class="pt-1 border-t border-[var(--border)] space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מתכנן</label>
      <input id="inp-pi-designer" type="text" value="${esc(m.designer || '')}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
  `;

  const updM = (fn) => commitChange(() => fn(state.meta));
  document.getElementById('btn-pi-close').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    ui.selection = { kind: 'none', id: null };
    renderAll();
  });
  document.getElementById('inp-pi-panel').addEventListener('change', e => updM(x => x.panelName = e.target.value));
  document.getElementById('inp-pi-proj').addEventListener('change', e => updM(x => x.projectName = e.target.value));
  document.getElementById('inp-pi-sys').addEventListener('change', e => updM(x => {
    x.systemType = e.target.value;
    x.mainBreaker.poles = x.systemType === '3P' ? '3P' : '1P';
    if (x.mainRcd) x.mainRcd.poles = x.systemType === '3P' ? '4P' : '2P';
  }));
  document.getElementById('inp-pi-earth').addEventListener('change', e => updM(x => x.earthing = e.target.value));
  document.getElementById('inp-pi-cable').addEventListener('change', e => updM(x => x.incomingCable = e.target.value));
  document.getElementById('inp-pi-mbtype').addEventListener('change', e => updM(x => x.mainBreaker.type = e.target.value));
  document.getElementById('inp-pi-mbpoles').addEventListener('change', e => updM(x => x.mainBreaker.poles = e.target.value));
  document.getElementById('inp-pi-mbamps').addEventListener('change', e => updM(x => x.mainBreaker.amps = Number(e.target.value)));
  document.getElementById('inp-pi-mbka').addEventListener('change', e => updM(x => {
    x.mainBreaker.ka = Number(e.target.value);
    if (x.mainBreaker.abbSeries && x.mainBreaker.abbSeries !== 'auto') x.mainBreaker.abbSeries = 'auto';
  }));
  document.getElementById('inp-pi-mbseries')?.addEventListener('change', e => updM(x => {
    x.mainBreaker.abbSeries = e.target.value;
    if (e.target.value !== 'auto' && typeof ABB_MCB_SERIES !== 'undefined' && ABB_MCB_SERIES[e.target.value]) {
      x.mainBreaker.ka = ABB_MCB_SERIES[e.target.value].breakingKa;
      if (e.target.value === 'S750DR') x.mainBreaker.curve = 'E';
    }
  }));
  document.getElementById('btn-pi-goto-mainrcd')?.addEventListener('click', () => {
    if (state.meta.hasMainRcd && typeof selectEntity === 'function') {
      selectEntity('main-rcd', null, true);
      return;
    }
    const h = getActiveInlineHost();
    if (h) { h.setAttribute('data-inline-mode', 'new-rcd'); h.classList.remove('hidden'); }
    renderInlineNewRcd('main');
  });
  document.getElementById('inp-pi-designer').addEventListener('change', e => updM(x => x.designer = e.target.value));
}

// Inline Main RCD (-F0) Editor in right sidebar — matches other device editors 1:1
function renderInlineMainRcdEditor() {
  const host = getActiveInlineHost();
  if (!host) return;
  if (!state.meta || !state.meta.hasMainRcd) {
    if (host.getAttribute('data-inline-mode') === 'main-rcd') {
      host.classList.add('hidden');
      host.removeAttribute('data-inline-mode');
    }
    return;
  }
  const m = state.meta;
  const is3pPanel = m.systemType === '3P';
  const defPoles = is3pPanel ? '4P' : '2P';
  const mr = m.mainRcd || (typeof getMainRcd === 'function' ? getMainRcd() : { poles: defPoles, amps: Math.max(40, Number(m.mainBreaker?.amps) || 40), ma: 300, type: 'S' });
  const mrPoles = mr.poles || defPoles;
  const mrAmps = Number(mr.amps) || 40;
  const mrMa = Number(mr.ma) || 300;
  const mrType = mr.type || 'S';
  const mrMods = mrPoles === '2P' ? 2 : 4;
  const hasChildRcds = Array.isArray(state.rcdGroups) && state.rcdGroups.length > 0;
  const selOk = !hasChildRcds || (mrType === 'S' && mrMa >= 100);
  const mainIn = Number(m.mainBreaker?.amps) || 40;
  const ampOk = mrAmps >= mainIn;

  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'main-rcd');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <div class="flex items-center gap-1 min-w-0">
        <span class="px-1 py-0.2 font-mono text-[10px] font-bold text-white" style="background:#0369a1;" dir="ltr">-F0</span>
        <strong class="text-[11px] truncate">${mrType === 'S' ? 'פחת ראשי סלקטיבי' : 'פחת ראשי'}</strong>
      </div>
      <button id="btn-mri-close" type="button" title="סגור (Esc)" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--secondary)] text-[10px] flex items-center justify-between gap-1">
      <span class="font-mono font-bold" dir="ltr">${mrMods}M • IEC 61008</span>
      <span class="text-[var(--muted-foreground)] font-mono" dir="ltr">${mrPoles === '2P' ? '1×230V' : '3×400V'}</span>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">קטבים</label>
      <select id="inp-mri-poles" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        <option value="4P" ${mrPoles === '4P' ? 'selected' : ''}>4P (תלת-פאזי)</option>
        <option value="2P" ${mrPoles === '2P' ? 'selected' : ''}>2P (חד-פאזי)</option>
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">זרם נקוב (In)</label>
      <select id="inp-mri-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[25, 40, 63, 80, 100, 125].map(a => `<option value="${a}" ${mrAmps === a ? 'selected' : ''}>${a}A</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">רגישות (IΔn)</label>
      <select id="inp-mri-ma" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[30, 100, 300, 500].map(v => `<option value="${v}" ${mrMa === v ? 'selected' : ''}>${v}mA</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סוג (Type)</label>
      <select id="inp-mri-type" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        <option value="S" ${mrType === 'S' ? 'selected' : ''}>Type A S (סלקטיבי 5000A)</option>
        <option value="B S" ${mrType === 'B S' ? 'selected' : ''}>Type B S (סלקטיבי EV 5000A)</option>
        <option value="AP-R" ${mrType === 'AP-R' ? 'selected' : ''}>Type A AP-R (חסינות 3000A)</option>
        <option value="A" ${mrType === 'A' ? 'selected' : ''}>Type A (תקני)</option>
        <option value="B" ${mrType === 'B' ? 'selected' : ''}>Type B (EV / ממירים)</option>
        <option value="F" ${mrType === 'F' ? 'selected' : ''}>Type F</option>
        <option value="AC" ${mrType === 'AC' ? 'selected' : ''}>Type AC</option>
      </select>
    </div>
    ${typeof resolveAbbRcdSpec === 'function' ? (() => {
      const mrAbb = resolveAbbRcdSpec({ poles: mrPoles, amps: mrAmps, ma: mrMa, type: mrType });
      return `<div class="p-1.5 rounded bg-[var(--secondary)]/60 border border-[var(--border)] text-[9.5px] font-mono ltr-num space-y-0.5">
        <div class="font-bold text-[var(--foreground)]">ABB ${esc(mrAbb.typeCode)}</div>
        <div class="text-[var(--muted-foreground)]">${esc(mrAbb.orderCode)} • ${mrAbb.torqueNm} Nm</div>
        <div class="text-[var(--muted-foreground)]">${mrAbb.weightKg} kg • ${mrAbb.surgeA}A (8/20μs) • ≤${mrAbb.maxWireSolidMm2}mm²</div>
      </div>`;
    })() : ''}
    ${!ampOk ? `<div class="px-1.5 py-1 rounded border border-red-500/40 bg-red-500/10 text-[10px] text-red-600 font-medium">⚠ זרם הפחת (${mrAmps}A) קטן מהמפסק הראשי (${mainIn}A)</div>` : ''}
    ${!selOk ? `<div class="px-1.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 font-medium">⚠ לסלקטיביות מול פחתי המשנה מומלץ ≥100mA Type S</div>` : `<div class="px-1.5 py-1 rounded border border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 font-medium">✓ ${hasChildRcds ? 'סלקטיבי ותקני מול פחתי המשנה' : 'מותקן בטור אחרי -Q0'}</div>`}
    <div class="pt-1 border-t border-[var(--border)]">
      <button id="btn-mri-del" type="button" class="w-full py-1 border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-semibold text-[10.5px]">הסר פחת ראשי (-F0)</button>
    </div>
  `;

  const updMr = (fn) => commitChange(() => {
    const cur = state.meta.mainRcd || (typeof getMainRcd === 'function' ? getMainRcd() : { poles: defPoles, amps: mrAmps, ma: mrMa, type: mrType });
    const next = { ...cur };
    fn(next);
    state.meta.mainRcd = next;
  });

  document.getElementById('btn-mri-close').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    ui.selection = { kind: 'none', id: null };
    ui.selectedDinKey = '';
    renderAll();
  });
  document.getElementById('inp-mri-poles').addEventListener('change', e => updMr(x => { x.poles = e.target.value; }));
  document.getElementById('inp-mri-amps').addEventListener('change', e => updMr(x => { x.amps = Number(e.target.value) || 40; }));
  document.getElementById('inp-mri-ma').addEventListener('change', e => updMr(x => { x.ma = Number(e.target.value) || 300; }));
  document.getElementById('inp-mri-type').addEventListener('change', e => updMr(x => { x.type = e.target.value || 'S'; }));
  document.getElementById('btn-mri-del').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    commitChange(() => {
      state.meta.hasMainRcd = false;
      ui.selection = { kind: 'none', id: null };
      ui.selectedDinKey = '';
    });
    showToast('הפחת הראשי (-F0) הוסר מהלוח');
  });
}

// v106/v153: Inline Circuit Editor in SLD right sidebar — 1 field per row
function renderInlineCircuitEditor(circuitId) {
  const host = getActiveInlineHost();
  if (!host) return;
  const cIdx = state.circuits.findIndex(c => c.id === circuitId);
  if (cIdx === -1) {
    if (host.getAttribute('data-inline-mode') === 'circuit') {
      host.classList.add('hidden');
      host.removeAttribute('data-inline-mode');
    }
    return;
  }
  const c = state.circuits[cIdx];
  const is3pPanel = state.meta.systemType === '3P';
  const is3pCirc = c.poles === '3P' || c.poles === '4P';
  const iecTag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, cIdx) : `C${cIdx + 1}`;
  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'circuit');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <div class="flex items-center gap-1 min-w-0">
        <span class="px-1 py-0.2 bg-[var(--secondary)] font-mono text-[10px] font-bold">${esc(iecTag)}</span>
        <strong class="text-[11px] truncate">${esc(c.name || 'מעגל ' + (cIdx + 1))}</strong>
      </div>
      <button id="btn-ci-close" type="button" title="סגור (Esc)" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שם / תיאור מעגל</label>
      <input id="inp-ci-name" type="text" value="${esc(c.name || '')}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">רכיב הגנה</label>
      <select id="inp-ci-dev" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        ${['MCB', 'RCBO', 'Contactor', 'Timer', 'TimerContactor', 'Reserve'].map(d => `<option value="${d}" ${c.device === d ? 'selected' : ''}>${d}</option>`).join('')}
      </select>
    </div>
    ${(c.device === 'Contactor' || c.device === 'TimerContactor') ? (() => {
      const kmAbb = typeof resolveAbbContactorSpec === 'function'
        ? resolveAbbContactorSpec({
            amps: Number(c.kmAmps) || Math.max(25, Number(c.amps) || 25),
            opMode: c.kmOpMode || 'ESB',
            contacts: c.kmContacts || (is3pCirc ? '4NO' : '2NO'),
            coilV: c.kmCoilV || '230V AC/DC',
            auxBlock: c.kmAux || ''
          })
        : null;
      const kmAmps = kmAbb ? kmAbb.amps : (Number(c.kmAmps) || Math.max(25, Number(c.amps) || 25));
      const kmOpMode = kmAbb ? kmAbb.opMode : (c.kmOpMode || 'ESB');
      const kmContacts = kmAbb ? kmAbb.contacts : (c.kmContacts || (is3pCirc ? '4NO' : '2NO'));
      const kmCoilV = kmAbb ? kmAbb.coilV : (c.kmCoilV || '230V AC/DC');
      const kmMods = kmAbb ? kmAbb.dinModules : (is3pCirc ? 3 : 2);
      const specRow = (typeof ABB_CONTACTOR_SPECS !== 'undefined' && ABB_CONTACTOR_SPECS[kmAmps]) || null;
      const validContacts = specRow ? ((kmOpMode === 'EN' && specRow.enContactsList) ? specRow.enContactsList : specRow.contactsList) : ['2NO', '4NO', '2NO+2NC', '3NO+1NC', '1NO+1NC', '4NC'];
      const kmCs = Number(c.crossSection) || 0;
      const kmTermOk = !kmAbb || !kmCs || kmCs <= kmAbb.maxSolidMm2;
      return `
    <div class="p-1.5 rounded border border-[var(--border)] bg-[var(--secondary)]/50 space-y-1.5">
      <div class="flex items-center justify-between gap-1">
        <span class="text-[10px] font-bold" style="color:#7c3aed;">נתוני קונטקטור ABB (-KM${cIdx + 1})</span>
        <span class="text-[9.5px] font-mono text-[var(--muted-foreground)]" dir="ltr">${kmMods}M • IEC 61095</span>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">סדרה / מצב הפעלה</label>
        <select id="inp-ci-km-mode" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[10.5px]">
          <option value="ESB" ${kmOpMode === 'ESB' ? 'selected' : ''}>ESB..N — אוטומטי (שקט AC/DC)</option>
          <option value="EN" ${kmOpMode === 'EN' ? 'selected' : ''} ${specRow && !specRow.hasEN ? 'disabled' : ''}>EN..N — ידני/אוטומטי (0-AUTO-I)${specRow && !specRow.hasEN ? ' (20–40A)' : ''}</option>
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">זרם נקוב מגען (AC-1 / AC-7a)</label>
        <select id="inp-ci-km-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
          ${[16, 20, 25, 40, 63, 100].map(a => `<option value="${a}" ${kmAmps === a ? 'selected' : ''}>${a}A</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">תצורת מגעים</label>
        <select id="inp-ci-km-contacts" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
          ${validContacts.map(ct => `<option value="${ct}" ${kmContacts === ct ? 'selected' : ''}>${ct}</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">מתח סליל (A1-A2 AC/DC)</label>
        <select id="inp-ci-km-coilv" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
          ${['230V AC/DC', '24V AC/DC', '12V AC/DC', '48V AC/DC', '110V AC/DC', '400V AC/DC'].map(v => `<option value="${v}" ${kmCoilV === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
      <div class="space-y-1">
        <label class="block text-[10px] text-[var(--muted-foreground)]">מגע עזר צדדי (אופציונלי)</label>
        <select id="inp-ci-km-aux" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[10.5px]">
          <option value="" ${!c.kmAux ? 'selected' : ''}>ללא מגע עזר</option>
          <option value="EH04-11N" ${c.kmAux === 'EH04-11N' ? 'selected' : ''}>EH04-11N (1NO+1NC • 0.5M)</option>
          <option value="EH04-20N" ${c.kmAux === 'EH04-20N' ? 'selected' : ''}>EH04-20N (2NO • 0.5M)</option>
        </select>
      </div>
      ${kmAbb ? `<div class="p-1.5 rounded bg-[var(--background)] border ${kmTermOk ? 'border-[var(--border)]' : 'border-[var(--error)]'} text-[9.5px] font-mono ltr-num space-y-0.5">
        <div class="font-bold text-[var(--foreground)]">ABB ${esc(kmAbb.typeCode)}</div>
        <div class="text-[var(--muted-foreground)]">${esc(kmAbb.orderCode)} • ${kmAbb.torqueMainNm} Nm</div>
        <div class="text-[var(--muted-foreground)]">AC-1: ${kmAbb.ac1Kw3p ? kmAbb.ac1Kw3p + 'kW (3~)' : kmAbb.ac1Kw1p + 'kW (1~)'} • LED≤${kmAbb.ledMaxAmpsPerPole}A/פאזה</div>
        <div class="${kmTermOk ? 'text-[var(--muted-foreground)]' : 'text-[var(--error)] font-bold'}">${kmAbb.weightKg} kg • מהדק ≤${kmAbb.maxSolidMm2}mm² • P=${kmAbb.totalPowerLossW}W</div>
      </div>` : ''}
    </div>`;
    })() : ''}
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">קטבים</label>
      <select id="inp-ci-poles" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${['1P', '1P+N', '2P', '3P', '4P'].map(p => `<option value="${p}" ${c.poles === p ? 'selected' : ''}>${p}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">זרם (In)</label>
      <select id="inp-ci-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[6, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125].map(a => `<option value="${a}" ${Number(c.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">אופיין</label>
      <select id="inp-ci-curve" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono text-[11px]">
        ${['B', 'C', 'D', 'K', 'Z'].map(cv => `<option value="${cv}" ${(c.curve || 'C') === cv ? 'selected' : ''}>${cv}${cv === 'K' ? ' (מנועים/שנאים)' : (cv === 'Z' ? ' (אלקטרוניקה)' : '')}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">כושר ניתוק (kA)</label>
      <select id="inp-ci-ka" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[6, 10, 15, 25, 36, 50].map(k => `<option value="${k}" ${Number(c.ka || 6) === k ? 'selected' : ''}>${k}kA</option>`).join('')}
      </select>
    </div>
    ${c.device !== 'Reserve' && c.device !== 'MCCB' ? (() => {
      const cAbb = typeof resolveAbbMcbSpec === 'function'
        ? resolveAbbMcbSpec({ poles: c.poles, amps: c.amps, curve: c.curve || 'C', ka: c.ka || 6, abbSeries: c.abbSeries || 'auto' })
        : null;
      const curSer = c.abbSeries || 'auto';
      const termChk = (cAbb && typeof checkAbbTerminalCapacity === 'function') ? checkAbbTerminalCapacity(c.crossSection, cAbb) : { ok: true };
      return `
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סדרת ABB</label>
      <select id="inp-ci-abbseries" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[10.5px]">
        <option value="auto" ${curSer === 'auto' ? 'selected' : ''}>אוטומטי לפי kA / In</option>
        <option value="S200" ${curSer === 'S200' ? 'selected' : ''}>S200 (6kA • 1M)</option>
        <option value="S200M" ${curSer === 'S200M' ? 'selected' : ''}>S200M (10kA • 1M)</option>
        <option value="S200P" ${curSer === 'S200P' ? 'selected' : ''}>S200P (15–25kA • 1M)</option>
        <option value="SN201" ${curSer === 'SN201' ? 'selected' : ''}>SN201 (1P+N ב-1M • 6kA)</option>
        <option value="SN201M" ${curSer === 'SN201M' ? 'selected' : ''}>SN201M (1P+N ב-1M • 10kA)</option>
        <option value="S800C" ${curSer === 'S800C' ? 'selected' : ''}>S800C (25kA • 1.5M)</option>
        <option value="S800N" ${curSer === 'S800N' ? 'selected' : ''}>S800N (36kA • 1.5M)</option>
        <option value="S800S" ${curSer === 'S800S' ? 'selected' : ''}>S800S (50kA • 1.5M)</option>
      </select>
    </div>
    ${cAbb ? `<div class="p-1.5 rounded bg-[var(--secondary)]/60 border ${termChk.ok ? 'border-[var(--border)]' : 'border-[var(--error)]'} text-[9.5px] font-mono ltr-num space-y-0.5">
      <div class="font-bold text-[var(--foreground)]">ABB ${esc(cAbb.typeCode)}</div>
      <div class="text-[var(--muted-foreground)]">${esc(cAbb.orderCode)} • ${cAbb.torqueNm} Nm</div>
      <div class="${termChk.ok ? 'text-[var(--muted-foreground)]' : 'text-[var(--error)] font-bold'}">${cAbb.weightKg} kg • מהדק ≤${cAbb.maxWireSolidMm2}mm² • ${cAbb.dinModules}M</div>
    </div>` : ''}`;
    })() : ''}
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">פאזה</label>
      <select id="inp-ci-phase" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]" ${is3pCirc || !is3pPanel ? 'disabled' : ''}>
        ${is3pCirc
          ? `<option value="3~" selected>3~</option>`
          : (is3pPanel
            ? ['L1', 'L2', 'L3'].map(ph => `<option value="${ph}" ${c.phase === ph ? 'selected' : ''}>${ph}</option>`).join('')
            : `<option value="L1" selected>L1</option>`)}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שיוך לפחת</label>
      <select id="inp-ci-rcd" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" ${c.device === 'RCBO' ? 'disabled' : ''}>
        <option value="none" ${!c.rcdGroupId || c.rcdGroupId === 'none' ? 'selected' : ''}>${state.meta.hasMainRcd ? `-F0 פחת ראשי (${(state.meta.mainRcd && state.meta.mainRcd.ma) || 300}mA ${(state.meta.mainRcd && state.meta.mainRcd.type) || 'S'}) — אוטומטי` : 'ישיר מפס ראשי'}</option>
        ${state.rcdGroups.map((g, gi) => `<option value="${esc(g.id)}" ${c.rcdGroupId === g.id ? 'selected' : ''}>-F${gi + 1} ${esc(g.name)}</option>`).join('')}
        <option value="__new__">+ צור פחת חדש...</option>
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מס׳ גידים</label>
      <select id="inp-ci-cores" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[2, 3, 4, 5].map(n => `<option value="${n}" ${Number(c.cores || 3) === n ? 'selected' : ''}>${n}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">חתך (mm²)</label>
      <select id="inp-ci-cs" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[1.5, 2.5, 4, 6, 10, 16, 25, 35, 50].map(s => `<option value="${s}" ${Number(c.crossSection) === s ? 'selected' : ''}>${s} mm²</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סוג כבל</label>
      <select id="inp-ci-ctype" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
        ${['N2XY (XLPE)', 'NYM-J', 'H07V-U (בצינור)', 'N2XH (ללא הלוגן)'].map(t => `<option value="${esc(t)}" ${(c.cableType || '').startsWith(t.split(' ')[0]) ? 'selected' : ''}>${esc(t)}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label class="text-[10px] text-[var(--muted-foreground)]">הספק (kW)</label>
        <span class="text-[9px] text-[var(--muted-foreground)]">סליידר ×1 • ±0.1</span>
      </div>
      <div class="flex items-center gap-1.5" dir="ltr">
        <button id="btn-ci-kw-minus" type="button" title="-0.1 kW" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">−</button>
        <input id="inp-ci-kw" type="number" step="0.1" min="0" max="200" value="${Number(c.kw || 0)}" style="width:52px;height:34px;" class="shrink-0 px-1 text-center bg-[var(--background)] border border-[var(--border)] font-mono ltr-num font-bold text-xs" />
        <button id="btn-ci-kw-plus" type="button" title="+0.1 kW" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">+</button>
      </div>
      <div dir="ltr" class="px-0.5">
        <input id="sld-ci-kw" type="range" min="1" max="22" step="1" value="${Math.max(1, Math.min(22, Math.floor(Number(c.kw || 1))))}" class="w-full h-1.5 accent-[var(--primary)] cursor-pointer" />
      </div>
    </div>
    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label class="text-[10px] text-[var(--muted-foreground)]">אורך (מ׳)</label>
        <span class="text-[9px] text-[var(--muted-foreground)]">סליידר ×10 • ±1</span>
      </div>
      <div class="flex items-center gap-1.5" dir="ltr">
        <button id="btn-ci-len-minus" type="button" title="-1 מ׳" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">−</button>
        <input id="inp-ci-len" type="number" step="1" min="1" max="500" value="${Number(c.lengthM || 15)}" style="width:52px;height:34px;" class="shrink-0 px-1 text-center bg-[var(--background)] border border-[var(--border)] font-mono ltr-num font-bold text-xs" />
        <button id="btn-ci-len-plus" type="button" title="+1 מ׳" style="height:34px;font-size:16px;" class="flex-1 inline-flex items-center justify-center rounded border border-[var(--border)] bg-[var(--secondary)] hover:opacity-85 font-bold select-none cursor-pointer">+</button>
      </div>
      <div dir="ltr" class="px-0.5">
        <input id="sld-ci-len" type="range" min="10" max="100" step="10" value="${Math.max(10, Math.min(100, Math.round(Number(c.lengthM || 15) / 10) * 10))}" class="w-full h-1.5 accent-[var(--primary)] cursor-pointer" />
      </div>
    </div>
    <div class="pt-1 border-t border-[var(--border)]">
      <button id="btn-ci-del" type="button" class="w-full py-1 border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-semibold text-[10.5px]">מחק מעגל</button>
    </div>
  `;

  const updC = (fn) => commitChange(() => fn(state.circuits[cIdx]));
  document.getElementById('btn-ci-close').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    ui.selection = { kind: 'none', id: null };
    renderAll();
  });
  document.getElementById('inp-ci-name').addEventListener('change', e => updC(x => x.name = e.target.value));
  document.getElementById('inp-ci-dev').addEventListener('change', e => updC(x => {
    x.device = e.target.value;
    if (x.device === 'RCBO') x.rcdGroupId = 'none';
  }));
  document.getElementById('inp-ci-km-mode')?.addEventListener('change', e => updC(x => { x.kmOpMode = e.target.value || 'ESB'; }));
  document.getElementById('inp-ci-km-amps')?.addEventListener('change', e => updC(x => { x.kmAmps = Number(e.target.value) || 25; }));
  document.getElementById('inp-ci-km-contacts')?.addEventListener('change', e => updC(x => { x.kmContacts = e.target.value; }));
  document.getElementById('inp-ci-km-coilv')?.addEventListener('change', e => updC(x => { x.kmCoilV = e.target.value; }));
  document.getElementById('inp-ci-km-aux')?.addEventListener('change', e => updC(x => { x.kmAux = e.target.value || ''; }));
  document.getElementById('inp-ci-poles').addEventListener('change', e => updC(x => {
    x.poles = e.target.value;
    if (x.poles === '3P' || x.poles === '4P') { x.phase = '3~'; x.cores = 5; }
    else { if (x.phase === '3~') x.phase = 'L1'; if (Number(x.cores) >= 4) x.cores = 3; }
  }));
  document.getElementById('inp-ci-amps').addEventListener('change', e => updC(x => x.amps = Number(e.target.value)));
  document.getElementById('inp-ci-curve').addEventListener('change', e => updC(x => x.curve = e.target.value));
  document.getElementById('inp-ci-ka')?.addEventListener('change', e => updC(x => {
    x.ka = Number(e.target.value);
    if (x.abbSeries && x.abbSeries !== 'auto') x.abbSeries = 'auto';
  }));
  document.getElementById('inp-ci-abbseries')?.addEventListener('change', e => updC(x => {
    x.abbSeries = e.target.value;
    if (e.target.value !== 'auto' && typeof ABB_MCB_SERIES !== 'undefined' && ABB_MCB_SERIES[e.target.value]) {
      const serMeta = ABB_MCB_SERIES[e.target.value];
      x.ka = serMeta.breakingKa;
      if (serMeta.compact1P1N) {
        x.poles = '1P+N';
        if (x.phase === '3~') x.phase = 'L1';
        if (Number(x.amps) > 40) x.amps = 40;
      }
    }
  }));
  document.getElementById('inp-ci-phase').addEventListener('change', e => updC(x => x.phase = e.target.value));
  document.getElementById('inp-ci-rcd').addEventListener('change', e => {
    if (e.target.value === '__new__') {
      const newG = createQuickDefaultRcdGroup();
      updC(x => { x.rcdGroupId = newG.id; });
      return;
    }
    updC(x => {
      x.rcdGroupId = e.target.value;
      const grp = state.rcdGroups.find(g => g.id === x.rcdGroupId);
      if (grp && grp.poles === '2P' && ['L1', 'L2', 'L3'].includes(grp.phase) && x.poles !== '3P' && x.poles !== '4P') {
        x.phase = grp.phase;
      }
    });
  });
  document.getElementById('inp-ci-cores').addEventListener('change', e => updC(x => x.cores = Number(e.target.value)));
  document.getElementById('inp-ci-cs').addEventListener('change', e => updC(x => x.crossSection = Number(e.target.value)));
  document.getElementById('inp-ci-ctype').addEventListener('change', e => updC(x => x.cableType = e.target.value));
  const setCiKw = (v) => updC(x => x.kw = Math.max(0, Math.min(200, Math.round((Number(v) || 0) * 10) / 10)));
  const setCiLen = (v) => updC(x => x.lengthM = Math.max(1, Math.min(500, Math.round(Number(v) || 15))));
  document.getElementById('inp-ci-kw').addEventListener('change', e => setCiKw(e.target.value));
  document.getElementById('btn-ci-kw-minus').addEventListener('click', () => setCiKw((Number(c.kw) || 0) - 0.1));
  document.getElementById('btn-ci-kw-plus').addEventListener('click', () => setCiKw((Number(c.kw) || 0) + 0.1));
  document.getElementById('sld-ci-kw').addEventListener('change', e => setCiKw(e.target.value));
  document.getElementById('inp-ci-len').addEventListener('change', e => setCiLen(e.target.value));
  document.getElementById('btn-ci-len-minus').addEventListener('click', () => setCiLen((Number(c.lengthM) || 15) - 1));
  document.getElementById('btn-ci-len-plus').addEventListener('click', () => setCiLen((Number(c.lengthM) || 15) + 1));
  document.getElementById('sld-ci-len').addEventListener('change', e => setCiLen(e.target.value));
  document.getElementById('btn-ci-del').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    commitChange(() => {
      state.circuits.splice(cIdx, 1);
      ui.selection = { kind: 'none', id: null };
    });
    showToast('המעגל נמחק');
  });
}

// Inline Control Module Editor in right sidebar (Contactor ABB ESB..N/EN..N, Relay, Time Switch, Timer, PSU, etc.)
function renderInlineControlModuleEditor(cmId) {
  const host = getActiveInlineHost();
  if (!host) return;
  const list = (state.meta && Array.isArray(state.meta.controlModules)) ? state.meta.controlModules : [];
  const cmIdx = list.findIndex(x => x.id === cmId);
  if (cmIdx === -1) {
    if (host.getAttribute('data-inline-mode') === 'control') {
      host.classList.add('hidden');
      host.removeAttribute('data-inline-mode');
    }
    return;
  }
  const cm = list[cmIdx];
  const spec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(cm.type) : CONTROL_MODULE_CATALOG.contactor_4p;

  // Compute IEC designation tag (matching buildPanelDinLayout)
  let prefixIdx = 0;
  for (let i = 0; i <= cmIdx; i++) {
    const s = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(list[i].type) : null;
    if (s && s.prefix === spec.prefix) prefixIdx++;
  }
  const iecTag = `${spec.prefix}${prefixIdx || 1}`;
  const stdMap = {
    contactor: 'IEC 61095',
    relay: 'IEC 61810',
    impulse: 'IEC 61810',
    timeswitch: 'IEC 60730',
    timeswitch_mech: 'IEC 60730',
    timer: 'IEC 61812',
    psu: 'IEC 62368',
    mccb: 'IEC 60947-2',
    analyzer: 'IEC 62053',
    plc: 'IEC 61131',
    dlb: 'IEC 61851'
  };
  const isContactor = spec.kind === 'contactor';
  const hasCoil = isContactor || spec.kind === 'relay' || spec.kind === 'impulse';
  const defaultAmps = parseInt(spec.rating, 10) || (spec.mods >= 3 ? 40 : 25);
  const defaultContacts = spec.mods >= 3 ? '4NO' : '2NO';

  const kmAbb = (isContactor && typeof resolveAbbContactorSpec === 'function')
    ? resolveAbbContactorSpec({
        amps: Number(cm.amps) || defaultAmps,
        opMode: cm.opMode || 'ESB',
        contacts: cm.contacts || defaultContacts,
        coilV: cm.coilV || '230V AC/DC',
        auxBlock: cm.auxBlock || ''
      })
    : null;

  const effAmps = kmAbb ? kmAbb.amps : (Number(cm.amps) || defaultAmps);
  const effOpMode = kmAbb ? kmAbb.opMode : (cm.opMode || 'ESB');
  const effContacts = kmAbb ? kmAbb.contacts : (cm.contacts || defaultContacts);
  const effCoilV = kmAbb ? kmAbb.coilV : (cm.coilV || '230V AC/DC');
  const effMods = kmAbb ? kmAbb.dinModules : spec.mods;
  const stdStr = kmAbb ? 'IEC 61095 / 60947-4-1' : (stdMap[spec.kind] || 'IEC 61439');
  const phaseStr = isContactor
    ? (kmAbb && kmAbb.ueAcV >= 400 ? '3~ (400V AC)' : '1~ (250V AC)')
    : '230V AC';

  const specRow = (isContactor && typeof ABB_CONTACTOR_SPECS !== 'undefined' && ABB_CONTACTOR_SPECS[effAmps]) || null;
  const validContacts = specRow
    ? ((effOpMode === 'EN' && specRow.enContactsList) ? specRow.enContactsList : specRow.contactsList)
    : ['4NO', '2NO', '2NO+2NC', '3NO+1NC', '1NO+1NC', '4NC'];

  const circOpts = (state.circuits || [])
    .filter(c => c.device !== 'Reserve')
    .map((c, ci) => `<option value="c:${esc(c.id)}" ${cm.targetKey === `c:${c.id}` ? 'selected' : ''}>-Q${ci + 1} — ${esc(c.name || 'מעגל ' + (ci + 1))}</option>`)
    .join('');
  const otherCmOpts = list
    .filter(other => other.id !== cm.id)
    .map((other, oi) => {
      const os = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(other.type) : { name: 'מודול' };
      return `<option value="cm:${esc(other.id)}" ${cm.targetKey === `cm:${other.id}` ? 'selected' : ''}>${esc(other.label || os.name || 'מודול ' + (oi + 1))}</option>`;
    })
    .join('');

  const catalogOpts = Object.values(CONTROL_MODULE_CATALOG)
    .map(it => `<option value="${esc(it.id)}" ${cm.type === it.id ? 'selected' : ''}>${esc(it.name)} (${it.mods}M)</option>`)
    .join('');

  host.classList.remove('hidden');
  host.setAttribute('data-inline-mode', 'control');
  host.innerHTML = `
    <div class="flex items-center justify-between gap-1">
      <div class="flex items-center gap-1 min-w-0">
        <span class="px-1 py-0.2 font-mono text-[10px] font-bold text-white" style="background:${esc(spec.accent || '#7c3aed')};" dir="ltr">${esc(iecTag)}</span>
        <strong class="text-[11px] truncate">${esc(cm.label || spec.name)}</strong>
      </div>
      <button id="btn-cm-close" type="button" title="סגור (Esc)" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
    </div>
    <div class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--secondary)] text-[10px] flex items-center justify-between gap-1">
      <span class="font-mono font-bold" dir="ltr">${effMods}M • ${esc(stdStr)}</span>
      <span class="text-[var(--muted-foreground)] font-mono" dir="ltr">${esc(phaseStr)}</span>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">תיאור במדבקה</label>
      <input id="inp-cm-label" type="text" value="${esc(cm.label || spec.name)}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סוג מודול</label>
      <select id="inp-cm-type" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
        ${catalogOpts}
      </select>
    </div>
    ${isContactor ? `
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">סדרת ABB / מצב הפעלה</label>
      <select id="inp-cm-mode" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[10.5px]">
        <option value="ESB" ${effOpMode === 'ESB' ? 'selected' : ''}>ESB..N — אוטומטי (שקט AC/DC)</option>
        <option value="EN" ${effOpMode === 'EN' ? 'selected' : ''} ${specRow && !specRow.hasEN ? 'disabled' : ''}>EN..N — ידני/אוטומטי (0-AUTO-I)${specRow && !specRow.hasEN ? ' (20–40A)' : ''}</option>
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">זרם נקוב (AC-1 / AC-7a)</label>
      <select id="inp-cm-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[16, 20, 25, 40, 63, 100].map(a => `<option value="${a}" ${effAmps === a ? 'selected' : ''}>${a}A</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">תצורת מגעים</label>
      <select id="inp-cm-contacts" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${validContacts.map(ct => `<option value="${ct}" ${effContacts === ct ? 'selected' : ''}>${ct}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מתח סליל (A1-A2 AC/DC)</label>
      <select id="inp-cm-coilv" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${['230V AC/DC', '24V AC/DC', '12V AC/DC', '48V AC/DC', '110V AC/DC', '400V AC/DC'].map(v => `<option value="${v}" ${effCoilV === v ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מגע עזר צדדי (אופציונלי)</label>
      <select id="inp-cm-aux" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[10.5px]">
        <option value="" ${!cm.auxBlock ? 'selected' : ''}>ללא מגע עזר</option>
        <option value="EH04-11N" ${cm.auxBlock === 'EH04-11N' ? 'selected' : ''}>EH04-11N (1NO+1NC • 0.5M)</option>
        <option value="EH04-20N" ${cm.auxBlock === 'EH04-20N' ? 'selected' : ''}>EH04-20N (2NO • 0.5M)</option>
      </select>
    </div>
    ${kmAbb ? `<div class="p-1.5 rounded bg-[var(--secondary)]/60 border border-[var(--border)] text-[9.5px] font-mono ltr-num space-y-0.5">
      <div class="font-bold text-[var(--foreground)]">ABB ${esc(kmAbb.typeCode)}</div>
      <div class="text-[var(--muted-foreground)]">${esc(kmAbb.orderCode)} • ${kmAbb.torqueMainNm} Nm (סליל ${kmAbb.torqueCtrlNm} Nm)</div>
      <div class="text-[var(--muted-foreground)]">AC-1: ${kmAbb.ac1Kw3p ? kmAbb.ac1Kw3p + 'kW (3~)' : kmAbb.ac1Kw1p + 'kW (1~)'}${kmAbb.ac3Kw3p ? ` • AC-3: ${kmAbb.ac3Kw3p}kW` : (kmAbb.ac3Kw1p ? ` • AC-3: ${kmAbb.ac3Kw1p}kW` : '')}</div>
      <div class="text-[var(--muted-foreground)]">LED≤${kmAbb.ledMaxAmpsPerPole}A/פאזה • Cmax=${kmAbb.cMaxUf}µF • הפשטה ${kmAbb.stripMainMm}mm</div>
      <div class="text-[var(--muted-foreground)]">${kmAbb.weightKg} kg • מהדק ≤${kmAbb.maxSolidMm2}mm² • P=${kmAbb.totalPowerLossW}W</div>
    </div>` : ''}` : (hasCoil ? `
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">זרם נקוב (In)</label>
      <select id="inp-cm-amps" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${[8, 10, 16, 20, 25].map(a => `<option value="${a}" ${effAmps === a ? 'selected' : ''}>${a}A</option>`).join('')}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מתח סליל (A1-A2)</label>
      <select id="inp-cm-coilv" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-[11px]">
        ${['230V AC', '24V AC/DC', '12V DC'].map(v => `<option value="${v}" ${effCoilV === v ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </div>` : `
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">מפרט טכני</label>
      <div class="px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] font-mono text-[10.5px]" dir="ltr">${esc(spec.rating)} • ${esc(spec.sub)}</div>
    </div>`)}
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">שולט על (קישור פיקוד)</label>
      <select id="inp-cm-target" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
        <option value="" ${!cm.targetKey ? 'selected' : ''}>ללא קישור פיקוד</option>
        ${otherCmOpts}
        ${circOpts}
      </select>
    </div>
    <div class="space-y-1">
      <label class="block text-[10px] text-[var(--muted-foreground)]">הערה / דגם מותאם (אופציונלי)</label>
      <input id="inp-cm-model" type="text" value="${esc(cm.model || '')}" placeholder="${kmAbb ? `ברירת מחדל: ABB ${kmAbb.typeCode}` : 'דגם / מק"ט'}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
    </div>
    <div class="pt-1 border-t border-[var(--border)]">
      <button id="btn-cm-del" type="button" class="w-full py-1 border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-semibold text-[10.5px]">מחק מודול מהלוח</button>
    </div>
  `;

  const updCm = (fn) => commitChange(() => {
    const arr = (state.meta && Array.isArray(state.meta.controlModules)) ? state.meta.controlModules : [];
    const target = arr.find(x => x.id === cmId);
    if (target) fn(target);
  });

  document.getElementById('btn-cm-close').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    ui.selection = { kind: 'none', id: null };
    ui.selectedDinKey = '';
    renderAll();
  });
  document.getElementById('inp-cm-label').addEventListener('change', e => updCm(x => { x.label = e.target.value.trim() || spec.name; }));
  document.getElementById('inp-cm-type').addEventListener('change', e => updCm(x => {
    const oldSpec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(x.type) : null;
    const newType = e.target.value;
    const newSpec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(newType) : null;
    x.type = newType;
    if (newSpec) {
      if (!x.label || (oldSpec && x.label === oldSpec.name)) x.label = newSpec.name;
      delete x.amps;
      delete x.contacts;
      delete x.opMode;
    }
  }));
  document.getElementById('inp-cm-mode')?.addEventListener('change', e => updCm(x => { x.opMode = e.target.value || 'ESB'; }));
  document.getElementById('inp-cm-amps')?.addEventListener('change', e => updCm(x => { x.amps = Number(e.target.value) || defaultAmps; }));
  document.getElementById('inp-cm-contacts')?.addEventListener('change', e => updCm(x => { x.contacts = e.target.value; }));
  document.getElementById('inp-cm-coilv')?.addEventListener('change', e => updCm(x => { x.coilV = e.target.value; }));
  document.getElementById('inp-cm-aux')?.addEventListener('change', e => updCm(x => { x.auxBlock = e.target.value || ''; }));
  document.getElementById('inp-cm-target').addEventListener('change', e => updCm(x => { x.targetKey = e.target.value || ''; }));
  document.getElementById('inp-cm-model').addEventListener('change', e => updCm(x => { x.model = e.target.value.trim(); }));
  document.getElementById('btn-cm-del').addEventListener('click', () => {
    host.classList.add('hidden');
    host.removeAttribute('data-inline-mode');
    commitChange(() => {
      if (state.meta && Array.isArray(state.meta.controlModules)) {
        state.meta.controlModules = state.meta.controlModules.filter(x => x.id !== cmId);
      }
      ui.selection = { kind: 'none', id: null };
      ui.selectedDinKey = '';
    });
    showToast('המודול הוסר מהלוח');
  });
}

function renderChecksAndBOM(analysis) {
  // Mission 4: Field Installation & Commissioning Progress Summary Card
  const fieldCard = document.getElementById('checks-field-progress-card');
  if (fieldCard) {
    const prog = typeof computeFieldProgress === 'function'
      ? computeFieldProgress()
      : { circDone: 0, circTotal: 0, ptDone: 0, ptTotal: 0, zsDone: 0, insulDone: 0, totalDone: 0, totalItems: 0, pct: 0 };
    const kpiColor = (done, total) => (total > 0 && done >= total ? '#16a34a' : 'var(--foreground)');
    const pillStyle = prog.pct > 0
      ? 'background:rgba(22,163,74,0.14); color:#16a34a;'
      : 'background:var(--secondary); color:var(--muted-foreground);';

    fieldCard.className = 'bg-[var(--card)] border border-[var(--border)] rounded-xl p-4 space-y-3';
    fieldCard.style.borderColor = ui.fieldMode ? '#16a34a' : '';
    fieldCard.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-sm font-bold">🛠️ התקדמות ביצוע ומדידות שטח</h2>
          <span class="text-xs font-semibold px-2.5 py-1 rounded-full" style="${pillStyle}"><span class="font-mono ltr-num">${prog.pct}%</span> הושלם</span>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button id="btn-checks-goto-field-table" type="button" class="text-xs font-semibold px-2.5 py-1 rounded-lg hover:opacity-90" style="background:#16a34a; color:#ffffff;">⚡ מילוי מדידות וצ׳קליסט מהיר</button>
          <button id="btn-checks-field-protocol" type="button" class="text-xs font-semibold px-2.5 py-1 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)]">📋 פרוטוקול בדיקה (PDF)</button>
        </div>
      </div>
      <div class="w-full h-3 rounded-full bg-[var(--secondary)] overflow-hidden border border-[var(--border)]">
        <div class="h-full rounded-full transition-all duration-300" style="width:${prog.pct}%; background:#16a34a;"></div>
      </div>
      <div class="grid gap-2 text-xs" style="grid-template-columns:repeat(auto-fit, minmax(145px, 1fr));">
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">מעגלים שבוצעו</div>
          <div class="text-sm font-mono font-bold ltr-num" style="color:${kpiColor(prog.circDone, prog.circTotal)};">${prog.circDone} / ${prog.circTotal}</div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">נקודות בתכנית שבוצעו</div>
          <div class="text-sm font-mono font-bold ltr-num" style="color:${kpiColor(prog.ptDone, prog.ptTotal)};">${prog.ptDone} / ${prog.ptTotal}</div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">מדידות Zs שהוזנו</div>
          <div class="text-sm font-mono font-bold ltr-num" style="color:${kpiColor(prog.zsDone, prog.circTotal)};">${prog.zsDone} / ${prog.circTotal}</div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">מדידות בידוד (MΩ)</div>
          <div class="text-sm font-mono font-bold ltr-num" style="color:${kpiColor(prog.insulDone, prog.circTotal)};">${prog.insulDone} / ${prog.circTotal}</div>
        </div>
      </div>
    `;

    const gotoTableBtn = fieldCard.querySelector('#btn-checks-goto-field-table');
    if (gotoTableBtn) {
      gotoTableBtn.addEventListener('click', () => {
        ui.fieldMode = true;
        if (typeof syncFieldModeUi === 'function') syncFieldModeUi();
        if (typeof setView === 'function') setView('table');
        if (typeof renderAll === 'function') renderAll();
      });
    }
    const protocolBtn = fieldCard.querySelector('#btn-checks-field-protocol');
    if (protocolBtn) {
      protocolBtn.addEventListener('click', () => {
        if (typeof openInspectionModal === 'function') openInspectionModal();
      });
    }
  }

  const is3P = state.meta.systemType === '3P';
  const mainIn = Number(state.meta.mainBreaker.amps) || 40;
  const barsEl = document.getElementById('phase-bars-container');
  const phases = is3P
    ? [
        { key: 'L1', label: 'פאזה L1 (חום)', color: '#854d0e' },
        { key: 'L2', label: 'פאזה L2 (חום-כתום)', color: '#ea580c' },
        { key: 'L3', label: 'פאזה L3 (חום-שחור)', color: '#292524' }
      ]
    : [{ key: 'L1', label: 'פאזה יחידה L1 (חום)', color: '#854d0e' }];

  barsEl.innerHTML = phases.map(p => {
    const ampsD = analysis.phaseAmpsDemand[p.key];
    const ampsN = analysis.phaseAmpsNominal[p.key];
    const kw = analysis.phaseKw[p.key];
    const pct = Math.min(100, (ampsD / mainIn) * 100);
    const over = ampsD > mainIn;
    return `
      <div class="space-y-1">
        <div class="flex items-center justify-between text-xs gap-2">
          <span class="font-semibold">${p.label}</span>
          <span class="flex items-center gap-1.5 ${over ? 'text-[var(--error)] font-bold' : ''}">
            <span class="font-mono ltr-num">${ampsD.toFixed(1)}A / ${mainIn}A</span>
            <span class="text-[var(--muted-foreground)]">(מותקן: <span class="font-mono ltr-num">${kw.toFixed(1)}kW | ${ampsN.toFixed(1)}A</span>)</span>
          </span>
        </div>
        <div class="w-full h-3 rounded-full bg-[var(--secondary)] overflow-hidden border border-[var(--border)]">
          <div class="h-full rounded-full transition-all duration-300" style="width:${pct.toFixed(1)}%; background:${over ? 'var(--error)' : p.color};"></div>
        </div>
      </div>
    `;
  }).join('') + (is3P ? `
    <div class="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
      <span class="text-[var(--muted-foreground)]">הפרש חוסר איזון בין הפאזות:</span>
      <span class="font-bold ${analysis.imbalancePct > 25 ? 'text-[var(--warning)]' : 'text-[var(--success)]'}"><span class="font-mono ltr-num">${analysis.imbalancePct.toFixed(0)}%</span> ${analysis.imbalancePct <= 25 ? '(מאוזן ✓)' : '(מומלץ לאזן)'}</span>
    </div>
  ` : '');

  // SI 61439 Thermal Dissipation & Israeli Conductor Standard Card
  const thBody = document.getElementById('thermal-61439-body');
  const thPill = document.getElementById('thermal-summary-pill');
  const th = analysis.thermal || calculatePanelThermal(analysis.maxPhaseDemand, analysis.totalKw);
  if (thPill) {
    if (th.severity === 'error') {
      thPill.textContent = 'חריגה תרמית ✕';
      thPill.style.background = 'rgba(220,38,38,0.14)';
      thPill.style.color = 'var(--error)';
    } else if (th.severity === 'warning') {
      thPill.textContent = 'עומס תרמי גבוה ⚠';
      thPill.style.background = 'rgba(217,119,6,0.15)';
      thPill.style.color = 'var(--warning)';
    } else {
      thPill.textContent = 'עומד בת"י 61439 ✓';
      thPill.style.background = 'rgba(22,163,74,0.14)';
      thPill.style.color = 'var(--success)';
    }
  }
  if (thBody) {
    const b = th.breakdown;
    const barClr = th.severity === 'error' ? 'var(--error)' : (th.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
    const zsChecked = analysis.zsMap ? Array.from(analysis.zsMap.values()).filter(z => z.measured !== null) : [];
    const zsFails = zsChecked.filter(z => z.status === 'error').length;
    thBody.innerHTML = `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span>פיזור חום משוער בלוח (מקדם בו-זמניות <strong class="font-mono ltr-num">RDF=${th.rdf}</strong>):</span>
          <strong class="font-mono ltr-num" style="color:${barClr};">${th.totalWatts.toFixed(1)}W / ${th.maxWatts}W (${th.loadPct.toFixed(0)}%)</strong>
        </div>
        <div class="w-full h-3 rounded-full bg-[var(--secondary)] overflow-hidden border border-[var(--border)]">
          <div class="h-full rounded-full transition-all duration-300" style="width:${Math.min(100, th.loadPct).toFixed(1)}%; background:${barClr};"></div>
        </div>
      </div>
      <div class="grid gap-2" style="grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));">
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">מפסק ראשי (-Q0)</div>
          <div class="font-mono font-bold ltr-num">${b.mainWatts.toFixed(1)} W</div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">פחתים (-F0/-F#)</div>
          <div class="font-mono font-bold ltr-num">${b.rcdWatts.toFixed(1)} W</div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">מא"זים וציוד (-Q/-FC)</div>
          <div class="font-mono font-bold ltr-num">${(b.circWatts + b.auxWatts).toFixed(1)} W</div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">קיבולת ארון (${th.enclosureMods}M)</div>
          <div class="font-mono font-bold ltr-num">${th.maxWatts} W</div>
        </div>
      </div>
      <div class="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 flex-wrap text-[11px] text-[var(--muted-foreground)]">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-semibold text-[var(--foreground)]">צבעי מוליכים (תקנות החשמל):</span>
          <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:#854d0e;"></span>L1 חום</span>
          <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:#ea580c;"></span>L2 חום-כתום</span>
          <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:#1c1917;"></span>L3 חום-שחור</span>
          <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:#2563eb;"></span>N כחול</span>
          <span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:linear-gradient(135deg,#eab308 50%,#16a34a 50%);"></span>PE צהוב-ירוק</span>
        </div>
        <span>בדיקות Zs שהוזנו: <strong class="font-mono ltr-num">${zsChecked.length}</strong>${zsFails > 0 ? ` (<span style="color:var(--error);">${zsFails} חורגים!</span>)` : ''}</span>
      </div>
    `;
  }

  // Validation list (with 1-click Auto-Fix buttons + Auto-Fix All toggle)
  const pill = document.getElementById('checks-summary-pill');
  const listEl = document.getElementById('checks-list');
  const autoFixAllBtn = document.getElementById('btn-checks-autofix-all');
  const fixableCount = analysis.issues.filter(i => i.fix).length;
  if (autoFixAllBtn) {
    autoFixAllBtn.classList.toggle('hidden', fixableCount === 0);
    autoFixAllBtn.textContent = `⚡ תקן הכל (${fixableCount})`;
  }

  // v110: Current Board vs. Total Project alert summary banner
  const boardsArr = Array.isArray(state.boards) ? state.boards : [];
  let projTotalIssues = analysis.issues.length;
  if (boardsArr.length > 1) {
    boardsArr.forEach(b => {
      if (!b || b.id === state.activeBoardId) return;
      const bCircs = Array.isArray(b.circuits) ? b.circuits : [];
      const bRcds = Array.isArray(b.rcdGroups) ? b.rcdGroups : [];
      const validIds = new Set(bRcds.map(g => g.id));
      bCircs.forEach(c => {
        if (c.device === 'Reserve') return;
        const maxA = ({ 1.5: 10, 2.5: 16, 4: 20, 6: 25, 10: 40, 16: 63 })[Number(c.crossSection)] || 63;
        if (Number(c.amps) > maxA) projTotalIssues++;
        if (c.device !== 'RCBO' && !validIds.has(c.rcdGroupId) && !(b.meta && b.meta.hasMainRcd)) projTotalIssues++;
      });
    });
  }
  const scopeBannerHtml = boardsArr.length > 1
    ? `<div class="mb-2 px-2.5 py-1.5 bg-[var(--background)] border border-[var(--border)] text-[11px] flex items-center justify-between flex-wrap gap-2">
        <span>לוח נוכחי (<strong>${esc(state.meta.panelName)}</strong>): <strong class="font-mono ltr-num">${analysis.issues.length}</strong> התראות</span>
        <span class="text-[var(--muted-foreground)]">סה״כ בפרויקט (${boardsArr.length} לוחות): <strong class="font-mono ltr-num text-[var(--foreground)]">${projTotalIssues}</strong> התראות</span>
      </div>`
    : '';

  if (analysis.issues.length === 0) {
    pill.textContent = 'הלוח תקין ✓';
    pill.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--secondary)] text-[var(--success)]';
    listEl.innerHTML = scopeBannerHtml + `<div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--success)]">✓ כל חתכי המוליכים (Iz), המא"זים/מאמ"תים, הסלקטיביות, ממסרי הפחת ואיזון הפאזות תקינים.</div>`;
  } else {
    pill.textContent = `${analysis.errorCount} שגיאות • ${analysis.warnCount} אזהרות`;
    pill.className = `text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--secondary)] ${analysis.errorCount ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`;
    listEl.innerHTML = scopeBannerHtml + analysis.issues.map((iss, i) => `
      <div class="w-full text-right p-2.5 rounded-lg border text-xs flex items-center gap-2 ${iss.severity === 'error'
        ? 'border-[var(--error)]/60 text-[var(--error)]'
        : 'border-[var(--warning)]/60 text-[var(--warning)]'}">
        <span>${iss.severity === 'error' ? '⛔' : '⚠'}</span>
        <span class="flex-1 text-[var(--foreground)] leading-snug">${esc(iss.msg)}</span>
        <div class="flex items-center gap-1.5 shrink-0">
          ${iss.fix ? `<button type="button" data-autofix-idx="${i}" class="px-2 py-1 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[11px] hover:opacity-90">⚡ ${esc(iss.fix.label || 'תקן')}</button>` : ''}
          ${iss.target ? `<button type="button" data-issue-idx="${i}" title="הדגש רכיב זה בשרטוט ה-SLD" class="px-2 py-1 rounded-md border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--secondary)] text-[11px] font-medium">הדגש ב-SLD</button>` : ''}
        </div>
      </div>
    `).join('');
    listEl.querySelectorAll('button[data-autofix-idx]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const iss = analysis.issues[Number(btn.getAttribute('data-autofix-idx'))];
        if (iss && iss.fix) applyIssueFix(iss.fix);
      });
    });
    listEl.querySelectorAll('button[data-issue-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const iss = analysis.issues[Number(btn.getAttribute('data-issue-idx'))];
        if (iss && iss.target) {
          if (iss.target.kind === 'circuit' && typeof buildSLDSheets === 'function') {
            const sheets = buildSLDSheets();
            const foundIdx = sheets.findIndex(sh => sh.visualSlots.some(s => s.c && s.c.id === iss.target.id));
            if (foundIdx >= 0) ui.sldSheetIndex = foundIdx;
          }
          setView('canvas');
          selectEntity(iss.target.kind, iss.target.id, true);
        }
      });
    });
  }

  // Priority 2: Cable Ampacity Derating (Ib <= In <= Iz) & Selectivity Card
  const ambSel = document.getElementById('inp-amb-temp');
  const grpSel = document.getElementById('inp-cable-group');
  if (ambSel) ambSel.value = String(Number(state.meta.ambientTempC) || 30);
  if (grpSel) grpSel.value = String(Number(state.meta.cableGrouping) || 1);
  const derPill = document.getElementById('derating-summary-pill');
  const derBody = document.getElementById('derating-selectivity-body');
  if (derBody) {
    const activeCircs = state.circuits.filter(c => c.device !== 'Reserve');
    const izFails = activeCircs.filter(c => {
      const r = analysis.izMap && analysis.izMap.get(c.id);
      return r && !r.okInIz;
    });
    const mainRcd = state.meta.hasMainRcd ? getMainRcd() : null;
    const selOk = !mainRcd || state.rcdGroups.length === 0 || (mainRcd.type === 'S' && Number(mainRcd.ma) >= 100);
    if (derPill) {
      if (izFails.length > 0) {
        derPill.textContent = `${izFails.length} חריגות Iz ✕`;
        derPill.style.background = 'rgba(220,38,38,0.14)';
        derPill.style.color = 'var(--error)';
      } else if (!selOk) {
        derPill.textContent = 'אזהרת סלקטיביות ⚠';
        derPill.style.background = 'rgba(217,119,6,0.15)';
        derPill.style.color = 'var(--warning)';
      } else {
        derPill.textContent = 'Iz וסלקטיביות תקינים ✓';
        derPill.style.background = 'rgba(22,163,74,0.14)';
        derPill.style.color = 'var(--success)';
      }
    }
    const selStatusHtml = `
      <div class="flex items-center justify-between gap-2 flex-wrap p-2 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <span><strong>סלקטיביות פחתים (-F0 מול -F#):</strong> ${mainRcd
          ? (selOk ? `<span style="color:var(--success);font-weight:700;">✓ סלקטיבי (${mainRcd.ma}mA Type ${mainRcd.type})</span>` : `<span style="color:var(--warning);font-weight:700;">⚠ פחת ראשי ${mainRcd.ma}mA Type ${mainRcd.type} אינו סלקטיבי</span>`)
          : '<span class="text-[var(--muted-foreground)]">פחתים מקבילים ללא פחת ראשי (סלקטיביות קבוצתית ✓)</span>'}</span>
        <span class="text-[var(--muted-foreground)]">תנאי תקן: <strong class="font-mono ltr-num">Ib ≤ In ≤ Iz</strong></span>
      </div>
    `;
    if (!activeCircs.length) {
      derBody.innerHTML = selStatusHtml + `<div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] text-center text-[var(--muted-foreground)]">הוסף מעגלים לחישוב אוטומטי של זרם מתמיד מתוקן (Iz).</div>`;
    } else {
      derBody.innerHTML = selStatusHtml + `
        <div class="overflow-x-auto rounded-lg border border-[var(--border)] max-h-60 overflow-y-auto">
          <table class="w-full text-xs text-right border-collapse">
            <thead>
              <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] border-b border-[var(--border)]">
                <th class="py-1.5 px-2">קוד</th>
                <th class="py-1.5 px-2">מעגל</th>
                <th class="py-1.5 px-2">התקנה / בידוד</th>
                <th class="py-1.5 px-2">חתך</th>
                <th class="py-1.5 px-2">Ib (A)</th>
                <th class="py-1.5 px-2">In (A)</th>
                <th class="py-1.5 px-2">Iz מתוקן (A)</th>
                <th class="py-1.5 px-2">סטטוס</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border)]">
              ${activeCircs.map((c, idx) => {
                const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, idx) : `-Q${idx + 1}`;
                const r = analysis.izMap.get(c.id) || calculateCableIz(c, state.meta);
                return `
                  <tr class="hover:bg-[var(--secondary)]/40">
                    <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(tag)}</td>
                    <td class="py-1.5 px-2">${esc(c.name)}</td>
                    <td class="py-1.5 px-2 text-[var(--muted-foreground)]">${esc(r.methodCode)} • ${r.isXlpe ? 'XLPE 90°' : 'PVC 70°'} <span class="font-mono ltr-num">(${(r.kt * r.kg).toFixed(2)}×)</span></td>
                    <td class="py-1.5 px-2 font-mono ltr-num">${c.crossSection}mm²</td>
                    <td class="py-1.5 px-2 font-mono ltr-num">${r.ib.toFixed(1)}A</td>
                    <td class="py-1.5 px-2 font-mono font-semibold ltr-num">${r.inAmps}A</td>
                    <td class="py-1.5 px-2 font-mono font-bold ltr-num" style="color:${r.okInIz ? 'var(--success)' : 'var(--error)'};">${r.iz.toFixed(1)}A</td>
                    <td class="py-1.5 px-2">
                      ${r.okInIz
                        ? '<span style="color:var(--success);font-weight:700;">✓ תקין</span>'
                        : `<button type="button" data-iz-fix-cid="${esc(c.id)}" data-iz-fix-sec="${r.recommendedSec}" class="px-2 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-[10.5px]">⚡ הגדל ל-${r.recommendedSec}mm²</button>`}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
      derBody.querySelectorAll('[data-iz-fix-cid]').forEach(btn => {
        btn.addEventListener('click', () => {
          applyIssueFix({
            kind: 'upgrade_cable_sec',
            circuitId: btn.getAttribute('data-iz-fix-cid'),
            sec: Number(btn.getAttribute('data-iz-fix-sec')),
            label: `הגדל ל-${btn.getAttribute('data-iz-fix-sec')}mm²`
          });
        });
      });
    }
  }

  // Mission 3: IEC 60909 Short-Circuit Current (Ik3 / Ik1), Breaking Capacity (Icu 6kA/10kA) & Selectivity Card
  const scCard = document.getElementById('short-circuit-card');
  const sc = analysis.shortCircuit || (typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null);
  if (scCard && sc) {
    const scSupplySel = document.getElementById('inp-sc-supply-ik');
    if (scSupplySel) {
      const matchOpt = Array.from(scSupplySel.options).find(o => Math.abs(Number(o.value) - sc.supplyIkKa) < 0.01);
      scSupplySel.value = matchOpt ? matchOpt.value : String(sc.supplyIkKa);
      if (!scSupplySel.dataset.scBound) {
        scSupplySel.dataset.scBound = '1';
        scSupplySel.addEventListener('change', () => {
          const val = Math.max(1.0, Math.min(50, Number(scSupplySel.value) || 6.5));
          commitChange(() => { state.meta.supplyIkKa = val; });
        });
      }
    }

    const scFeederInp = document.getElementById('inp-sc-feeder-len');
    if (scFeederInp) {
      scFeederInp.value = String(sc.feederLengthM);
      if (!scFeederInp.dataset.scBound) {
        scFeederInp.dataset.scBound = '1';
        scFeederInp.addEventListener('change', () => {
          const val = Math.max(1, Math.min(250, Math.round(Number(scFeederInp.value) || 12)));
          commitChange(() => { state.meta.feederLengthM = val; });
        });
      }
    }

    const scBadge = document.getElementById('sc-status-badge');
    if (scBadge) {
      if (sc.icuFailCount > 0) {
        scBadge.textContent = `⚠ ${sc.icuFailCount} חריגות Icu`;
        scBadge.style.background = 'rgba(220,38,38,0.14)';
        scBadge.style.color = 'var(--error)';
      } else if (sc.selWarnCount > 0) {
        scBadge.textContent = `⚠ ${sc.selWarnCount} התראות סלקטיביות`;
        scBadge.style.background = 'rgba(217,119,6,0.15)';
        scBadge.style.color = 'var(--warning)';
      } else {
        scBadge.innerHTML = `✓ תקין (<span class="font-mono ltr-num">${sc.busMaxIkKa.toFixed(2)}kA</span>)`;
        scBadge.style.background = 'rgba(22,163,74,0.14)';
        scBadge.style.color = 'var(--success)';
      }
    }

    const scUpgradeBtn = document.getElementById('btn-sc-upgrade-icu');
    if (scUpgradeBtn) {
      scUpgradeBtn.classList.toggle('hidden', sc.icuFailCount === 0);
      if (!scUpgradeBtn.dataset.scBound) {
        scUpgradeBtn.dataset.scBound = '1';
        scUpgradeBtn.addEventListener('click', () => {
          const curSc = calculateBoardShortCircuit();
          let upgraded = 0;
          commitChange(() => {
            if (!curSc.mainIcuOk) {
              if (!state.meta.mainBreaker) state.meta.mainBreaker = { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
              state.meta.mainBreaker.ka = curSc.requiredMainKa;
              upgraded++;
            }
            state.circuits.forEach(c => {
              const entry = curSc.circuitMap.get(c.id);
              if (entry && !entry.icuOk) {
                c.ka = entry.recommendedKa;
                upgraded++;
              }
            });
          });
          if (upgraded > 0) {
            showToast(`⚡ שודרגו ${upgraded} מבטחים לכושר ניתוק Icu מתאים!`);
          } else {
            showToast('✓ כל המבטחים כבר עומדים בכושר הניתוק הנדרש');
          }
        });
      }
    }

    const scKpisEl = document.getElementById('sc-summary-kpis');
    if (scKpisEl) {
      const mb = state.meta.mainBreaker || { type: 'MCB', amps: 40 };
      scKpisEl.innerHTML = `
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">Ik3 מקסימלי בלוח</div>
          <div class="text-sm font-mono font-bold ltr-num">${sc.ik3BusKa.toFixed(2)} kA</div>
          <div class="text-[10px] text-[var(--muted-foreground)]">מזין <span class="font-mono ltr-num">${sc.feederLengthM}m · ${sc.feederSec}mm² ${sc.feederIsAl ? 'Al' : 'Cu'}</span></div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">Ik1 חד-פאזי בלוח</div>
          <div class="text-sm font-mono font-bold ltr-num">${sc.ik1BusKa.toFixed(2)} kA</div>
          <div class="text-[10px] text-[var(--muted-foreground)]">הזנה <span class="font-mono ltr-num">${sc.supplyIkKa} kA</span></div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-[10px] text-[var(--muted-foreground)]">כושר ניתוק מינימלי נדרש</div>
          <div class="text-sm font-mono font-bold ltr-num" style="color:${sc.requiredMainKa >= 10 ? 'var(--warning)' : 'var(--foreground)'};">≥ ${sc.requiredMainKa} kA</div>
          <div class="text-[10px] text-[var(--muted-foreground)]">IEC 60909</div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border" style="border-color:${sc.mainIcuOk ? 'var(--border)' : 'var(--error)'};">
          <div class="text-[10px] text-[var(--muted-foreground)]">מפסק ראשי Q0</div>
          <div class="text-sm font-bold" style="color:${sc.mainIcuOk ? 'var(--success)' : 'var(--error)'};"><span class="font-mono ltr-num">${sc.mainKa}kA</span> ${sc.mainIcuOk ? '✓ תקין' : '✕ נמוך מדי!'}</div>
          <div class="text-[10px] text-[var(--muted-foreground)]">${esc(mb.type || 'MCB')} <span class="font-mono ltr-num">${Number(mb.amps) || 40}A</span></div>
        </div>
      `;
    }

    const scTbody = document.getElementById('sc-tbody');
    if (scTbody) {
      const activeScCircs = state.circuits
        .map((c, origIdx) => ({ c, origIdx }))
        .filter(({ c }) => c.device !== 'Reserve');
      if (!activeScCircs.length) {
        scTbody.innerHTML = `<tr><td colspan="8" class="py-3 text-center text-[var(--muted-foreground)]">הוסף מעגלים לחישוב זרם קצר (Ik), כושר ניתוק (Icu) וסלקטיביות.</td></tr>`;
      } else {
        scTbody.innerHTML = activeScCircs.map(({ c, origIdx }) => {
          const scC = sc.circuitMap.get(c.id);
          if (!scC) return '';
          const tag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, origIdx) : `-Q${origIdx + 1}`;
          const selColor = scC.selectivity.status === 'full'
            ? 'var(--success)'
            : (scC.selectivity.status === 'none' ? 'var(--warning)' : 'var(--muted-foreground)');
          const selWeight = scC.selectivity.status === 'partial' ? '500' : '700';
          return `
            <tr class="hover:bg-[var(--secondary)]/40">
              <td class="py-2 px-2.5 font-mono font-bold ltr-num">${esc(tag)}</td>
              <td class="py-2 px-2.5 font-medium">${esc(c.name)}</td>
              <td class="py-2 px-2 font-mono ltr-num">${esc(c.poles || '1P')} ${Number(c.amps) || 16}A ${esc(c.curve || 'C')} / <strong>${scC.breakerKa}kA</strong></td>
              <td class="py-2 px-2 font-mono font-semibold ltr-num">${scC.ikBreakerKa.toFixed(2)} kA</td>
              <td class="py-2 px-2 font-mono ltr-num" style="color:${scC.magTripOk ? 'var(--foreground)' : 'var(--warning)'};">${Math.round(scC.ikEndA)} A</td>
              <td class="py-2 px-2">
                <span class="font-mono ltr-num">${scC.iaTripA} A</span>
                ${scC.magTripOk
                  ? '<span class="mr-1 font-bold" style="color:var(--success);">✓</span>'
                  : '<span class="mr-1 font-bold" style="color:var(--warning);" title="זרם קצר בקצה נמוך מזרם הניתוק המגנטי Ia">⚠ נמוך</span>'}
              </td>
              <td class="py-2 px-2" title="${esc(scC.selectivity.detail)}">
                <span style="color:${selColor}; font-weight:${selWeight};">${esc(scC.selectivity.shortLabel)}</span>
              </td>
              <td class="py-2 px-2.5">
                ${scC.icuOk
                  ? '<span style="color:var(--success); font-weight:700;">✓ תקין</span>'
                  : `<button type="button" data-sc-fix-cid="${esc(c.id)}" data-sc-fix-ka="${scC.recommendedKa}" class="px-2 py-0.5 rounded text-white font-semibold text-[10.5px] hover:opacity-90" style="background:#dc2626;">⚡ שדרג ל-${scC.recommendedKa}kA</button>`}
              </td>
            </tr>
          `;
        }).join('');

        scTbody.querySelectorAll('[data-sc-fix-cid]').forEach(btn => {
          btn.addEventListener('click', () => {
            const ka = Number(btn.getAttribute('data-sc-fix-ka'));
            applyIssueFix({
              kind: 'upgrade_circuit_ka',
              circuitId: btn.getAttribute('data-sc-fix-cid'),
              ka,
              label: `שדרג ל-${ka}kA`
            });
          });
        });
      }
    }
  }

  // BOM table
  const bom = buildBOM();
  document.getElementById('bom-din-modules').textContent = `סה"כ ~${bom.totalDin} מודולי DIN (מומלץ לוח ${Math.ceil((bom.totalDin * 1.25) / 12) * 12} מקום)`;
  document.getElementById('bom-tbody').innerHTML = bom.rows.map(r => `
    <tr class="hover:bg-[var(--secondary)]/40">
      <td class="py-2 px-3 text-[var(--muted-foreground)]">${esc(r.category)}</td>
      <td class="py-2 px-3 font-mono ltr-num font-medium">${esc(r.spec)}</td>
      <td class="py-2 px-3 font-mono font-bold ltr-num">${r.qty}</td>
      <td class="py-2 px-3 font-mono text-[var(--muted-foreground)] ltr-num">${r.qty * r.dinPerUnit}</td>
    </tr>
  `).join('');

  // Floor Plan Smart Electrical Code Checks (All Floors)
  const fpChecks = analyzeFloorPlanChecks();
  const fpPill = document.getElementById('fp-checks-pill');
  const fpListEl = document.getElementById('fp-checks-list');
  if (fpChecks.issues.length === 0) {
    fpPill.textContent = 'תכנית הבית תקינה ✓';
    fpPill.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--secondary)] text-[var(--success)]';
    fpListEl.innerHTML = `<div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--success)]">✓ לא נמצאו ליקויים בתכנית הבית (אזורי רטיבות, קווי כוח ייעודיים, עומס שקעים וקווי פיקוד תקינים).</div>`;
  } else {
    fpPill.textContent = `${fpChecks.errorCount} שגיאות • ${fpChecks.warnCount} אזהרות`;
    fpPill.className = `text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--secondary)] ${fpChecks.errorCount ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`;
    fpListEl.innerHTML = fpChecks.issues.map((iss, i) => `
      <button data-fp-issue-idx="${i}" class="w-full text-right p-2.5 rounded-lg border text-xs flex items-start gap-2 hover:bg-[var(--secondary)] transition-colors ${iss.severity === 'error'
        ? 'border-[var(--error)]/60 text-[var(--error)]'
        : 'border-[var(--warning)]/60 text-[var(--warning)]'}">
        <span>${iss.severity === 'error' ? '⛔' : '⚠'}</span>
        <span class="flex-1 text-[var(--foreground)]">${esc(iss.msg)}</span>
        <span class="text-[var(--primary)] shrink-0 underline">הצג בתכנית</span>
      </button>
    `).join('');
    fpListEl.querySelectorAll('button[data-fp-issue-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const iss = fpChecks.issues[Number(btn.getAttribute('data-fp-issue-idx'))];
        if (!iss) return;
        if (iss.targetKind === 'circuit') {
          setView('canvas');
          selectEntity('circuit', iss.targetId, true);
        } else {
          state.activeFloorIdx = iss.floorIdx || 0;
          state.floorPlan = ensureFloorPlans()[state.activeFloorIdx];
          setView('floorplan');
          selectEntity(iss.targetKind, iss.targetId, true);
        }
      });
    });
  }

  // Floor Plan Room-by-Room BOQ & Cable Length Estimator
  const fpBoq = computeFloorPlanBOQ();
  document.getElementById('fp-boq-summary-pill').textContent = `סה"כ ${fpBoq.totalPoints} נקודות • ~${fpBoq.totalCableMeters} מ׳ כבלים (${ensureFloorPlans().length} קומות)`;
  const roomsTbody = document.getElementById('fp-boq-rooms-tbody');
  if (fpBoq.roomRows.length === 0) {
    roomsTbody.innerHTML = `<tr><td colspan="8" class="py-2 text-center text-[var(--muted-foreground)]">טרם הוצבו חדרים או נקודות בתכנית הבית</td></tr>`;
  } else {
    roomsTbody.innerHTML = fpBoq.roomRows.map(r => `
      <tr class="hover:bg-[var(--secondary)]/40">
        <td class="py-2 px-2.5 font-medium">${esc(r.label)}</td>
        <td class="py-2 px-2 font-mono ltr-num">${r.socket || '—'}</td>
        <td class="py-2 px-2 font-mono ltr-num">${r.power || '—'}</td>
        <td class="py-2 px-2 font-mono ltr-num">${r.light || '—'}</td>
        <td class="py-2 px-2 font-mono ltr-num">${r.sw || '—'}</td>
        <td class="py-2 px-2 font-mono ltr-num">${r.heavy || '—'}</td>
        <td class="py-2 px-2 font-mono ltr-num">${r.other || '—'}</td>
        <td class="py-2 px-2 font-mono font-bold ltr-num">${r.total}</td>
      </tr>
    `).join('');
  }
  const cablesTbody = document.getElementById('fp-boq-cables-tbody');
  if (fpBoq.cableRows.length === 0) {
    cablesTbody.innerHTML = `<tr><td colspan="4" class="py-2 text-center text-[var(--muted-foreground)]">הצב נקודות המשויכות למעגלים לחישוב אורך כבלים אוטומטי</td></tr>`;
  } else {
    cablesTbody.innerHTML = fpBoq.cableRows.map(c => `
      <tr class="hover:bg-[var(--secondary)]/40">
        <td class="py-2 px-3">${esc(c.cableType)}</td>
        <td class="py-2 px-3 font-mono ltr-num font-medium">${esc(c.spec)}</td>
        <td class="py-2 px-3 font-mono ltr-num">${c.circuitCount}</td>
        <td class="py-2 px-3 font-mono font-bold ltr-num">~${c.meters} מ׳</td>
      </tr>
    `).join('');
  }

  renderEplanSelectivityAndCableSchedule(analysis);
  renderPricedBOQ();
}

// v203: EPLAN Phase 3 — Time-Current Selectivity Curves (IEC 60898 B/C/D) & Cable Schedule + 40% Conduit Fill
let _selectedTccCircuitId = '';
function renderEplanSelectivityAndCableSchedule(analysis) {
  // 1. Time-Current Selectivity Curves (Log-Log SVG: I = 10..10000A, t = 0.01..1000s)
  const selEl = document.getElementById('sel-tcc-circuit');
  const pillEl = document.getElementById('tcc-verdict-pill');
  const hostEl = document.getElementById('tcc-svg-host');
  const activeCircs = (state.circuits || []).filter(c => c.device !== 'Reserve');

  if (selEl && hostEl) {
    if (activeCircs.length === 0) {
      selEl.innerHTML = '<option value="">אין מעגלים</option>';
      if (pillEl) { pillEl.textContent = '—'; pillEl.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--secondary)] text-[var(--muted-foreground)]'; }
      hostEl.innerHTML = '<div class="p-4 text-center text-xs text-[var(--muted-foreground)]">הוסף לפחות מעגל אחד להצגת גרף סלקטיביות ועקומות ניתוק.</div>';
    } else {
      if (!_selectedTccCircuitId || !activeCircs.some(c => c.id === _selectedTccCircuitId)) {
        _selectedTccCircuitId = activeCircs[0].id;
      }
      selEl.innerHTML = activeCircs.map((c, idx) => `<option value="${esc(c.id)}" ${c.id === _selectedTccCircuitId ? 'selected' : ''}>-Q${idx + 1} (${esc(c.curve || 'C')}${c.amps}A) — ${esc(c.name || 'מעגל')}</option>`).join('');
      selEl.onchange = () => {
        _selectedTccCircuitId = selEl.value;
        renderEplanSelectivityAndCableSchedule(analysis);
      };

      const circ = activeCircs.find(c => c.id === _selectedTccCircuitId) || activeCircs[0];
      const cIdx = activeCircs.indexOf(circ);
      const mb = (state.meta && state.meta.mainBreaker) || { amps: 40, curve: 'C', type: 'MCB' };
      const inMain = Math.max(16, Number(mb.amps) || 40);
      const curveMain = (mb.curve || 'C').toUpperCase();
      const inCirc = Math.max(6, Number(circ.amps) || 16);
      const curveCirc = (circ.curve || 'C').toUpperCase();

      const magBounds = (crv) => crv === 'B' ? [3, 5] : (crv === 'D' ? [10, 20] : [5, 10]);
      const [mLoMain, mHiMain] = magBounds(curveMain);
      const [mLoCirc, mHiCirc] = magBounds(curveCirc);

      const scBoardKa = (analysis && analysis.shortCircuit && analysis.shortCircuit.ik3Ka) ? analysis.shortCircuit.ik3Ka : 4.5;
      const ikAmps = Math.max(100, Math.round(scBoardKa * 1000));
      const isLimit = Math.round(inMain * mLoMain);

      // Selectivity verdict
      let verdictTxt = '';
      let verdictStyle = '';
      if (inMain < inCirc * 1.55) {
        verdictTxt = `⚠ אין סלקטיביות (יחס ${ (inMain / inCirc).toFixed(2) } < 1.6)`;
        verdictStyle = 'background:rgba(220,38,38,0.12);color:#dc2626;';
      } else if (ikAmps <= isLimit) {
        verdictTxt = `✓ סלקטיביות מלאה עד ${ikAmps}A`;
        verdictStyle = 'background:rgba(22,163,74,0.12);color:#16a34a;';
      } else {
        verdictTxt = `⚡ סלקטיביות חלקית עד Is=${isLimit}A (Ik=${ikAmps}A)`;
        verdictStyle = 'background:rgba(217,119,6,0.12);color:#d97706;';
      }
      if (pillEl) {
        pillEl.textContent = verdictTxt;
        pillEl.style.cssText = verdictStyle;
      }

      // Build Log-Log SVG Chart
      const W = 740, H = 290, padL = 54, padR = 24, padT = 22, padB = 38;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const logImin = 1, logImax = 4; // 10A .. 10,000A
      const logTmin = -2, logTmax = 3; // 0.01s .. 1000s
      const mapX = (I) => padL + ((Math.log10(Math.max(10, Math.min(10000, I))) - logImin) / (logImax - logImin)) * plotW;
      const mapY = (t) => padT + ((logTmax - Math.log10(Math.max(0.01, Math.min(1000, t)))) / (logTmax - logTmin)) * plotH;

      const buildTripCurveBand = (In, mLo, mHi) => {
        const upperPts = [];
        const lowerPts = [];
        // Thermal region: 1.13*In (1000s) down to magnetic threshold
        const mults = [1.13, 1.25, 1.45, 1.8, 2.2, 2.8, mLo * 0.98];
        mults.forEach(k => {
          const I = In * k;
          const tMin = Math.max(0.08, 60 / Math.pow(Math.max(0.15, k - 1.0), 2.1));
          const tMax = Math.min(1000, tMin * 3.8);
          lowerPts.push([mapX(I), mapY(tMin)]);
          upperPts.push([mapX(I), mapY(tMax)]);
        });
        // Magnetic drop
        lowerPts.push([mapX(In * mLo), mapY(0.015)]);
        lowerPts.push([mapX(10000), mapY(0.012)]);
        upperPts.push([mapX(In * mHi), mapY(0.09)]);
        upperPts.push([mapX(In * mHi), mapY(0.022)]);
        upperPts.push([mapX(10000), mapY(0.020)]);
        const poly = [...upperPts, ...lowerPts.reverse()].map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
        return poly;
      };

      const mainPoly = buildTripCurveBand(inMain, mLoMain, mHiMain);
      const circPoly = buildTripCurveBand(inCirc, mLoCirc, mHiCirc);
      const ikX = mapX(ikAmps);
      const isX = mapX(isLimit);

      let gridSvg = '';
      [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].forEach(I => {
        const x = mapX(I);
        const major = [10, 100, 1000, 10000].includes(I);
        gridSvg += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="${major ? 0.9 : 0.45}" stroke-dasharray="${major ? '' : '2,2'}"/>`;
        gridSvg += `<text x="${x.toFixed(1)}" y="${padT + plotH + 14}" text-anchor="middle" fill="#64748b" font-size="8.5" font-family="monospace">${I >= 1000 ? (I / 1000) + 'kA' : I + 'A'}</text>`;
      });
      [0.01, 0.1, 1, 10, 100, 1000].forEach(t => {
        const y = mapY(t);
        gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.7"/>`;
        gridSvg += `<text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="8.5" font-family="monospace">${t}s</text>`;
      });

      hostEl.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:780px;display:block;margin:0 auto;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;" direction="ltr">
          ${gridSvg}
          <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="none" stroke="#475569" stroke-width="1"/>
          <polygon points="${mainPoly}" fill="#2563eb" fill-opacity="0.28" stroke="#1d4ed8" stroke-width="1.5"/>
          <polygon points="${circPoly}" fill="#ea580c" fill-opacity="0.34" stroke="#c2410c" stroke-width="1.5"/>
          <line x1="${isX.toFixed(1)}" y1="${padT}" x2="${isX.toFixed(1)}" y2="${padT + plotH}" stroke="#16a34a" stroke-width="1.3" stroke-dasharray="4,3"/>
          <text x="${(isX + 4).toFixed(1)}" y="${padT + 13}" fill="#15803d" font-size="8.5" font-weight="800" font-family="monospace">Is=${isLimit}A</text>
          <line x1="${ikX.toFixed(1)}" y1="${padT}" x2="${ikX.toFixed(1)}" y2="${padT + plotH}" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="5,3"/>
          <text x="${(ikX - 4).toFixed(1)}" y="${padT + 25}" text-anchor="end" fill="#dc2626" font-size="8.5" font-weight="800" font-family="monospace">Ik=${scBoardKa.toFixed(1)}kA</text>
          <text x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="700">Current I (Amperes — Log Scale)</text>
          <text x="14" y="${padT + plotH / 2}" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="700" transform="rotate(-90 14 ${padT + plotH / 2})">Trip Time t (s)</text>
          <!-- Legend -->
          <rect x="${padL + 8}" y="${padT + plotH - 36}" width="215" height="30" rx="4" fill="#ffffff" fill-opacity="0.92" stroke="#cbd5e1" stroke-width="0.8"/>
          <rect x="${padL + 14}" y="${padT + plotH - 30}" width="10" height="7" fill="#2563eb" fill-opacity="0.45" stroke="#1d4ed8"/>
          <text x="${padL + 29}" y="${padT + plotH - 24}" fill="#0f172a" font-size="8.5" font-weight="700" font-family="monospace">-Q0 Main: ${curveMain}${inMain}A (${mLoMain}-${mHiMain}×In)</text>
          <rect x="${padL + 14}" y="${padT + plotH - 18}" width="10" height="7" fill="#ea580c" fill-opacity="0.45" stroke="#c2410c"/>
          <text x="${padL + 29}" y="${padT + plotH - 12}" fill="#0f172a" font-size="8.5" font-weight="700" font-family="monospace">-Q${cIdx + 1} Load: ${curveCirc}${inCirc}A (${mLoCirc}-${mHiCirc}×In)</text>
        </svg>
      `;
    }
  }

  // 2. Cable Schedule & 40% Conduit Fill Table
  const csBody = document.getElementById('cable-schedule-body');
  const csvBtn = document.getElementById('btn-cable-sched-csv');
  if (!csBody) return;

  // Approximate outer diameters (mm) for standard Israeli NYY / XLPE / H07V-U cables
  const estimateCableOdMm = (cores, sec, cType) => {
    const isSingleWires = String(cType || '').includes('H07V');
    if (isSingleWires) {
      const singleOd = ({ 1.5: 2.9, 2.5: 3.5, 4: 4.2, 6: 4.8, 10: 6.2, 16: 7.4 })[sec] || 4.0;
      return { areaMm2: cores * Math.PI * Math.pow(singleOd / 2, 2), odMm: Math.sqrt(cores) * singleOd };
    }
    const baseOd = ({ 1.5: 9.2, 2.5: 10.6, 4: 12.0, 6: 13.6, 10: 16.5, 16: 19.5, 25: 24.0 })[sec] || 11.5;
    const od = cores >= 5 ? baseOd * 1.16 : baseOd;
    return { areaMm2: Math.PI * Math.pow(od / 2, 2), odMm: od };
  };
  // Standard Israeli rigid/corrugated conduits (outer Ø -> inner diameter mm)
  const stdConduits = [
    { label: 'Ø16', innerMm: 11.8 },
    { label: 'Ø20', innerMm: 15.2 },
    { label: 'Ø25', innerMm: 19.8 },
    { label: 'Ø32', innerMm: 26.2 },
    { label: 'Ø40', innerMm: 33.4 },
    { label: 'Ø50', innerMm: 42.6 }
  ];

  const schedRows = activeCircs.map((c, idx) => {
    const is3P = c.poles === '3P' || c.poles === '3P+N' || c.poles === '4P';
    const cores = Number(c.cores) || (is3P ? 5 : 3);
    const sec = Number(c.crossSection) || 2.5;
    const len = Number(c.lengthM) || 18;
    const cType = (c.cableType || 'NYY (XLPE)').split(' ')[0];
    const vdObj = analysis && analysis.vdMap ? analysis.vdMap.get(c.id) : null;
    const vdPct = vdObj && typeof vdObj.duPct === 'number' ? vdObj.duPct : 0;
    const { areaMm2, odMm } = estimateCableOdMm(cores, sec, c.cableType);
    const chosen = stdConduits.find(cd => (areaMm2 / (Math.PI * Math.pow(cd.innerMm / 2, 2))) <= 0.40) || stdConduits[stdConduits.length - 1];
    const fillPct = Math.round((areaMm2 / (Math.PI * Math.pow(chosen.innerMm / 2, 2))) * 100);
    return {
      wTag: `-W${idx + 1}`,
      qTag: `-Q${idx + 1}`,
      name: c.name || `מעגל ${idx + 1}`,
      spec: `${cType} ${cores}×${sec}mm²`,
      len,
      vdPct,
      odMm: odMm.toFixed(1),
      conduit: chosen.label,
      fillPct
    };
  });

  if (schedRows.length === 0) {
    csBody.innerHTML = '<div class="p-4 text-center text-[var(--muted-foreground)]">הוסף מעגלים בלוח כדי להפיק טבלת כבלים וחישוב קוטר צינורות.</div>';
  } else {
    const totalMeters = schedRows.reduce((s, r) => s + r.len, 0);
    csBody.innerHTML = `
      <table class="w-full text-xs border-collapse">
        <thead>
          <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] text-right">
            <th class="p-1.5 border border-[var(--border)]">כבל</th>
            <th class="p-1.5 border border-[var(--border)]">מא"ז</th>
            <th class="p-1.5 border border-[var(--border)]">צרכן / מעגל</th>
            <th class="p-1.5 border border-[var(--border)]">סוג וחתך</th>
            <th class="p-1.5 border border-[var(--border)]">אורך</th>
            <th class="p-1.5 border border-[var(--border)]">מפל מתח ΔU%</th>
            <th class="p-1.5 border border-[var(--border)]">קוטר חיצוני</th>
            <th class="p-1.5 border border-[var(--border)]">צינור מומלץ (≤40%)</th>
          </tr>
        </thead>
        <tbody>
          ${schedRows.map(r => {
            const vdClr = r.vdPct > 5 ? '#dc2626' : (r.vdPct > 3 ? '#d97706' : '#16a34a');
            return `
              <tr class="hover:bg-[var(--secondary)]/50">
                <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num">${esc(r.wTag)}</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(r.qTag)}</td>
                <td class="p-1.5 border border-[var(--border)] font-semibold">${esc(r.name)}</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(r.spec)}</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${r.len} מ׳</td>
                <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num" style="color:${vdClr};">${r.vdPct.toFixed(2)}%</td>
                <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">~${r.odMm} מ"מ</td>
                <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num text-[var(--primary)]">${esc(r.conduit)} (${r.fillPct}%)</td>
              </tr>
            `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr class="bg-[var(--secondary)] font-bold">
            <td colspan="4" class="p-1.5 border border-[var(--border)]">סה״כ ${schedRows.length} כבלי יציאה</td>
            <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${totalMeters} מ׳</td>
            <td colspan="3" class="p-1.5 border border-[var(--border)] text-[var(--muted-foreground)] font-normal">מחושב לפי כלל 40% מילוי צינור (ת"י / חוק החשמל)</td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  if (csvBtn) {
    csvBtn.onclick = () => {
      const bom = '\uFEFF';
      const csv = bom + 'CableTag,Breaker,Load,Spec,LengthM,VdPct,OuterDiaMm,Conduit,FillPct\n' +
        schedRows.map(r => [r.wTag, r.qTag, r.name, r.spec, r.len, r.vdPct.toFixed(2), r.odMm, r.conduit, r.fillPct + '%'].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'razcad_cable_conduit_schedule.csv');
      if (typeof showToast === 'function') showToast('טבלת כבלים וצינורות יוצאה ל-CSV');
    };
  }

  renderEplanMultiBoardCascade(analysis);
}

// v204: EPLAN Phase 4 — Multi-Board Hierarchy & Cascaded Short-Circuit (Ik) + Cumulative Voltage Drop (ΔU%)
function renderEplanMultiBoardCascade(analysis) {
  const body = document.getElementById('multiboard-cascade-body');
  const addBtn = document.getElementById('btn-checks-add-subpanel');
  const printBtn = document.getElementById('btn-checks-print-insp');
  if (addBtn) addBtn.onclick = () => { if (typeof addSubPanel === 'function') addSubPanel(); };
  if (printBtn) printBtn.onclick = () => { if (typeof printInspectionProtocol === 'function') printInspectionProtocol(); };
  if (!body) return;

  const boards = (Array.isArray(state.boards) && state.boards.length > 0) ? state.boards : [state];
  const baseIkKa = (analysis && analysis.shortCircuit && analysis.shortCircuit.ik3Ka) ? analysis.shortCircuit.ik3Ka : 4.5;
  const baseZOhm = 230 / Math.max(100, baseIkKa * 1000); // Equivalent upstream source impedance (Ω)

  // Compute cascaded Ik & cumulative ΔU% for each board following parentBoardId -> feeder circuit
  const boardMetrics = new Map();
  const computeBoard = (b, depth = 0) => {
    if (!b || depth > 8) return { ikKa: baseIkKa, feederVd: 0, totalZ: baseZOhm };
    if (boardMetrics.has(b.id)) return boardMetrics.get(b.id);
    const bm = b.meta || {};
    const bCircs = (b.circuits || []).filter(c => c.device !== 'Reserve');
    const bKw = bCircs.reduce((s, c) => s + (Number(c.kw) || 0), 0);
    const is3P = bm.systemType === '3P';
    const df = Number(bm.diversityFactor) || 0.7;
    const bAmps = is3P ? ((bKw * 1000 * df) / (400 * 1.732 * 0.95)) : ((bKw * 1000 * df) / (230 * 0.95));

    if (b.isMain || !b.parentBoardId) {
      const mObj = {
        board: b, depth: 0, parentName: 'הזנה ראשית (חח״י)', feederSpec: bm.incomingCable || 'NYY 5×10mm²',
        feederVd: 0, maxSubVd: 1.5, cumVd: 1.5, ikKa: baseIkKa, totalZ: baseZOhm, kw: bKw, amps: bAmps, circCount: bCircs.length
      };
      boardMetrics.set(b.id, mObj);
      return mObj;
    }

    const parent = boards.find(p => p.id === b.parentBoardId) || boards[0];
    const pMet = computeBoard(parent, depth + 1);
    const feederCirc = (parent.circuits || []).find(c => c.id === b.linkedCircuitId) || null;
    const fLen = feederCirc ? (Number(feederCirc.lengthM) || 20) : 20;
    const fSec = feederCirc ? (Number(feederCirc.crossSection) || 10) : 10;
    const fCores = feederCirc ? (Number(feederCirc.cores) || (is3P ? 5 : 3)) : (is3P ? 5 : 3);
    const fType = feederCirc ? (feederCirc.cableType || 'NYY').split(' ')[0] : 'NYY';

    // Feeder cable impedance & cascaded short-circuit Ik
    const rFeeder = fLen / (56 * fSec); // Copper 56 m/(Ω·mm²)
    const totalZ = pMet.totalZ + (is3P ? rFeeder : 2 * rFeeder);
    const ikKa = Math.max(0.2, (230 / totalZ) / 1000);

    // Feeder voltage drop ΔU%
    const feederVd = is3P
      ? ((1.732 * Math.max(1, bAmps) * fLen * 0.95) / (56 * fSec * 400)) * 100
      : ((2 * Math.max(1, bAmps) * fLen * 0.95) / (56 * fSec * 230)) * 100;

    // Worst final circuit ΔU% inside this sub-panel
    let maxSubVd = 0;
    bCircs.forEach(c => {
      const cLen = Number(c.lengthM) || 16;
      const cSec = Number(c.crossSection) || 2.5;
      const cKw = Number(c.kw) || 1.5;
      const c3P = c.poles === '3P' || c.poles === '3P+N' || c.poles === '4P';
      const cI = c3P ? ((cKw * 1000) / (400 * 1.732 * 0.95)) : ((cKw * 1000) / (230 * 0.95));
      const cVd = c3P ? ((1.732 * cI * cLen * 0.95) / (56 * cSec * 400)) * 100 : ((2 * cI * cLen * 0.95) / (56 * cSec * 230)) * 100;
      if (cVd > maxSubVd) maxSubVd = cVd;
    });

    const mObj = {
      board: b, depth: pMet.depth + 1, parentName: (parent.meta && parent.meta.panelName) || 'לוח ראשי',
      feederSpec: `${fType} ${fCores}×${fSec}mm² (${fLen}m)`,
      feederVd: pMet.feederVd + feederVd, maxSubVd, cumVd: pMet.feederVd + feederVd + maxSubVd,
      ikKa, totalZ, kw: bKw, amps: bAmps, circCount: bCircs.length
    };
    boardMetrics.set(b.id, mObj);
    return mObj;
  };

  const rows = boards.map(b => computeBoard(b));
  body.innerHTML = `
    <table class="w-full text-xs border-collapse">
      <thead>
        <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] text-right">
          <th class="p-1.5 border border-[var(--border)]">לוח</th>
          <th class="p-1.5 border border-[var(--border)]">מוזן מ-</th>
          <th class="p-1.5 border border-[var(--border)]">כבל הזנה</th>
          <th class="p-1.5 border border-[var(--border)]">מעגלים / עומס</th>
          <th class="p-1.5 border border-[var(--border)]">זרם קצר משורשר Ik</th>
          <th class="p-1.5 border border-[var(--border)]">מפל מתח מצטבר ΔU%</th>
          <th class="p-1.5 border border-[var(--border)]">פעולה</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => {
          const isCur = r.board.id === state.activeBoardId;
          const vdOk = r.cumVd <= 5.0;
          const roleTag = r.depth === 0 ? 'MDB' : (r.depth === 1 ? 'SDB' : 'SSDB');
          return `
            <tr class="${isCur ? 'bg-[var(--primary)]/10' : 'hover:bg-[var(--secondary)]/50'}">
              <td class="p-1.5 border border-[var(--border)] font-bold">
                <span class="px-1 py-0.5 rounded bg-[var(--secondary)] font-mono text-[10px] ml-1">${roleTag}</span>
                ${esc((r.board.meta && r.board.meta.panelName) || 'לוח')}
              </td>
              <td class="p-1.5 border border-[var(--border)] text-[var(--muted-foreground)]">${esc(r.parentName)}</td>
              <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(r.feederSpec)}</td>
              <td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${r.circCount} מע׳ • ${r.kw.toFixed(1)}kW (${r.amps.toFixed(1)}A)</td>
              <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num text-[var(--primary)]">${r.ikKa.toFixed(2)} kA</td>
              <td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num" style="color:${vdOk ? '#16a34a' : '#dc2626'};">
                ${r.cumVd.toFixed(2)}% ${vdOk ? '✓' : '⚠ >5%'}
              </td>
              <td class="p-1.5 border border-[var(--border)]">
                ${isCur
                  ? '<span class="text-[10px] font-bold text-[var(--primary)]">לוח פעיל</span>'
                  : `<button type="button" data-mb-switch="${esc(r.board.id)}" class="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[10.5px] font-semibold">עבור ללוח</button>`}
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;

  body.querySelectorAll('[data-mb-switch]').forEach(btn => {
    btn.addEventListener('click', () => {
      const bid = btn.getAttribute('data-mb-switch');
      if (typeof switchActiveBoard === 'function') switchActiveBoard(bid);
    });
  });
}

// =========================================================================
// STAGE 3 (v212): FOCUSED DIN PANEL ACCESSORIES LIBRARY (ZERO DUPLICATION WITH ADD CIRCUIT / ADD RCD)
// =========================================================================
const COMPONENT_LIBRARY_CATEGORIES = [
  { id: 'all',        label: 'הכל', icon: '⚡' },
  { id: 'control',    label: 'פיקוד ובקרה', icon: '⚙' },
  { id: 'metering',   label: 'מדידה וחלוקה', icon: '📊' },
  { id: 'panel_prot', label: 'הגנות לוח ואנרגיה', icon: '🛡' }
];

const ELECTRICAL_COMPONENT_LIBRARY = [
  // 1. Control & Automation (-KM, -KA, -KT, -G, -A)
  { id: 'lib_km_4p',       cat: 'control', iec: '-KM', std: 'IEC 61095', mods: '3M', sku: 'Hager ESC440',      name: 'קונטקטור 4P 40A (230V)',       desc: 'מגען כוח לפיקוד תאורה/מיזוג/דודים',                  action: { kind: 'ctrl', type: 'contactor_4p' } },
  { id: 'lib_km_2p',       cat: 'control', iec: '-KM', std: 'IEC 61095', mods: '2M', sku: 'Hager ESC225',      name: 'קונטקטור 2P 25A (230V)',       desc: 'מגען חד-פאזי להדלקות ודודים',                        action: { kind: 'ctrl', type: 'contactor_2p' } },
  { id: 'lib_ka_relay',    cat: 'control', iec: '-KA', std: 'IEC 61810', mods: '1M', sku: 'Finder 40.52',      name: 'ריליי פיקוד 16A (1CO)',         desc: 'ממסר פיקוד עזר 230V / מגע יבש',                      action: { kind: 'ctrl', type: 'relay' } },
  { id: 'lib_kt_astro',    cat: 'control', iec: '-KT', std: 'IEC 60730', mods: '2M', sku: 'Hager EGN100',      name: 'שעון שבת דיגיטלי / אסטרונומי',  desc: 'תזמון שבועי ואסטרונומי 16A עם סוללת גיבוי',           action: { kind: 'ctrl', type: 'timeswitch' } },
  { id: 'lib_kt_mech',     cat: 'control', iec: '-KT', std: 'IEC 60730', mods: '2M', sku: 'Hager EH111',       name: 'שעון שבת מכני (אנלוגי 24h)',    desc: 'חוגה אנלוגית עם זיזים + בורר I / AUTO / 0',          action: { kind: 'ctrl', type: 'timeswitch_mech' } },
  { id: 'lib_ka_impulse',  cat: 'control', iec: '-KA', std: 'IEC 60669', mods: '1M', sku: 'Hager EPN510',      name: 'ממסר צעד 16A (Impulse Relay)',  desc: 'הדלקת תאורה מלחצנים מרובים',                         action: { kind: 'ctrl', type: 'impulse' } },
  { id: 'lib_kt_timer',    cat: 'control', iec: '-KT', std: 'IEC 61812', mods: '1M', sku: 'Hager EZN001',      name: 'טיימר השהיה (0.1s–10h)',        desc: 'השהיית הפעלה/כיבוי למאווררים ופיקוד',                action: { kind: 'ctrl', type: 'timer' } },
  { id: 'lib_g_psu24',     cat: 'control', iec: '-G',  std: 'IEC 61204', mods: '3M', sku: 'MeanWell HDR-60-24',name: 'ספק כח 24V DC (60W)',           desc: 'הזנת מתח נמוך מאוד לבקרי PLC / KNX / מגע יבש',       action: { kind: 'ctrl', type: 'psu_24v' } },
  { id: 'lib_a_plc',       cat: 'control', iec: '-A',  std: 'IEC 61131', mods: '4M', sku: 'Siemens LOGO! 8',   name: 'בקר בית חכם / PLC (KNX)',       desc: 'בקר אוטומציה 4DI/4DO + תקשורת LAN',                  action: { kind: 'ctrl', type: 'plc_smart' } },

  // 2. Metering & Distribution (-XD, -P, -K)
  { id: 'lib_xd_4x7',      cat: 'metering', iec: '-XD', std: 'IEC 60947-7-1', mods: '4M', sku: 'Legrand 004884',    name: 'בלוק חלוקה מבודד 4×7 (125A)',  desc: 'פס חלוקה ראשי ל-L1/L2/L3/N עם 6 יציאות נקיות',       action: { kind: 'distblock', model: '4x7' } },
  { id: 'lib_xd_4x11',     cat: 'metering', iec: '-XD', std: 'IEC 60947-7-1', mods: '6M', sku: 'Legrand 004886',    name: 'בלוק חלוקה מבודד 4×11 (125A)', desc: 'פס חלוקה מורחב עד 10 פחתים/יציאות',                  action: { kind: 'distblock', model: '4x11' } },
  { id: 'lib_p_analyzer',  cat: 'metering', iec: '-P',  std: 'IEC 62053',     mods: '4M', sku: 'Socomec Diris A-20',name: 'אנלייזר רשת + שנאי זרם CT',    desc: 'מדידת הספקים, cosφ, הרמוניות וזרם בכל פאזה',         action: { kind: 'ctrl', type: 'power_analyzer' } },
  { id: 'lib_meter',       cat: 'metering', iec: '-P',  std: 'MID EN 50470',  mods: '4M', sku: 'ABB B23 112',       name: 'מונה חשמל תלת-פאזי DIN (MID)', desc: 'הפעלת מונה חשמל ראשי בלוח וב-SLD',                   action: { kind: 'metaToggle', key: 'hasMeter', label: 'מונה חשמל DIN' } },
  { id: 'lib_phase_relay', cat: 'metering', iec: '-K',  std: 'IEC 60255',     mods: '2M', sku: 'ABB CM-PVS',        name: 'ממסר פאזות והגנת מתח (U</U>)', desc: 'הגנה מפני אובדן פאזה, היפוך פאזות ומתח יתר',         action: { kind: 'metaToggle', key: 'hasPhaseRelay', label: 'ממסר פאזות U</U>' } },

  // 3. Panel Protection & Energy (SPD, ATS, DLB, MCCB)
  { id: 'lib_spd_t2',      cat: 'panel_prot', iec: '-F', std: 'IEC 61643-11',  mods: '4M', sku: 'Hager SPN440D',  name: 'מגן ברקים ונחשולי מתח SPD Type 2 (40kA)', desc: 'הגנת לוח וציוד אלקטרוני בפני נחשולי מתח',         action: { kind: 'metaToggle', key: 'hasSpd', label: 'מגן ברקים SPD Type 2' } },
  { id: 'lib_ats',         cat: 'panel_prot', iec: '-Q', std: 'IEC 60947-6-1', mods: '4M', sku: 'Hager SFT440',   name: 'מחליף רשת-גנרטור (1-0-2 / ATS)',           desc: 'הפעלת בורר רשת-גנרטור 4P בראש הלוח',             action: { kind: 'metaToggle', key: 'hasTransferSwitch', label: 'מחליף רשת-גנרטור 1-0-2' } },
  { id: 'lib_dlb_ev',      cat: 'panel_prot', iec: '-K', std: 'IEC 61851',     mods: '2M', sku: 'RazCAD DLB-CT',  name: 'בקר איזון עומסים דינמי EV (DLB)',          desc: 'מניעת קפיצת ראשי בזמן טעינת רכב (RS485 + CT)',    action: { kind: 'ctrl', type: 'dlb_ev' } },
  { id: 'lib_mccb_160',    cat: 'panel_prot', iec: '-Q', std: 'IEC 60947-2',   mods: '4M', sku: 'ABB XT1N 160',   name: 'מפסק תיבה יצוקה MCCB 3P 160A 36kA',        desc: 'מפסק כוח תעשייתי / מסחרי על פס DIN',              action: { kind: 'ctrl', type: 'mccb_160' } }
];

function addComponentFromLibrary(itemId, removeMode) {
  const item = ELECTRICAL_COMPONENT_LIBRARY.find(x => x.id === itemId);
  if (!item || !item.action) return;
  const act = item.action;
  if (act.kind === 'ctrl') {
    if (removeMode) {
      commitChange(() => {
        const list = Array.isArray(state.meta.controlModules) ? state.meta.controlModules : [];
        const lastIdx = list.map(x => x.type).lastIndexOf(act.type);
        if (lastIdx >= 0) list.splice(lastIdx, 1);
      });
      showToast(`הוסר מודול DIN: ${item.name}`);
      return;
    }
    commitChange(() => {
      if (!Array.isArray(state.meta.controlModules)) state.meta.controlModules = [];
      const spec = getControlModuleSpec(act.type);
      state.meta.controlModules.push({ id: uid('cm'), type: act.type, label: spec.name, targetId: '' });
    });
    showToast(`✓ נוסף מודול DIN: ${item.name}`);
  } else if (act.kind === 'distblock') {
    if (removeMode) {
      commitChange(() => {
        const list = Array.isArray(state.meta.distBlocks) ? state.meta.distBlocks : [];
        const lastIdx = list.map(x => x.model).lastIndexOf(act.model || '4x7');
        if (lastIdx >= 0) list.splice(lastIdx, 1);
        if (list.length === 0) state.meta.distBlockAutoDisabled = true;
      });
      showToast(`הוסר בלוק חלוקה: ${item.name}`);
      return;
    }
    commitChange(() => {
      if (!Array.isArray(state.meta.distBlocks)) state.meta.distBlocks = [];
      state.meta.distBlockAutoDisabled = false;
      state.meta.distBlocks.push({ id: uid('db'), model: act.model || '4x7', after: 'main' });
    });
    showToast(`✓ נוסף בלוק חלוקה: ${item.name}`);
  } else if (act.kind === 'metaToggle') {
    const nextVal = !Boolean(state.meta[act.key]);
    commitChange(() => { state.meta[act.key] = nextVal; });
    showToast(nextVal ? `✓ הופעל בלוח: ${act.label}` : `הוסר מהלוח: ${act.label}`);
  }
}

function openComponentLibraryModal() {
  const host = typeof getActiveInlineHost === 'function'
    ? getActiveInlineHost()
    : document.getElementById(ui.view === 'panel' ? 'panel-inline-dock' : 'sld-smart-inline');
  if (!host) return;
  const oldModal = document.getElementById('comp-lib-modal');
  if (oldModal) oldModal.style.display = 'none';

  host.setAttribute('data-inline-mode', 'din-accessories');
  host.classList.remove('hidden');
  host.closest('.sld-sidebar')?.classList.add('has-inline-dock');
  if (typeof setRailModeTab === 'function' && (ui.view === 'panel' || ui.view === 'canvas')) {
    setRailModeTab(ui.view === 'panel' ? 'panel' : 'sld', 'edit');
  }
  if (typeof openRightRail === 'function') openRightRail();

  let activeCat = 'control'; // 'control' | 'metering' | 'panel_prot'
  let selectedId = 'lib_km_4p';

  const CATS = [
    { id: 'control', label: 'פיקוד' },
    { id: 'metering', label: 'חלוקה' },
    { id: 'panel_prot', label: 'הגנות' }
  ];

  const renderForm = () => {
    const catItems = ELECTRICAL_COMPONENT_LIBRARY.filter(it => it.cat === activeCat);
    if (!catItems.some(it => it.id === selectedId) && catItems.length > 0) {
      selectedId = catItems[0].id;
    }
    const item = catItems.find(it => it.id === selectedId) || catItems[0];
    const act = (item && item.action) || {};
    const m = state.meta || {};
    const isToggle = act.kind === 'metaToggle';
    const isOn = isToggle && Boolean(m[act.key]);

    // Build contextual value fields (matching renderInlineNewRcd 1:1!)
    let extraFields = '';
    if (act.kind === 'ctrl') {
      const cms = Array.isArray(m.controlModules) ? m.controlModules : [];
      const circOpts = (state.circuits || [])
        .filter(c => c.device !== 'Reserve')
        .map((c, ci) => `<option value="c:${esc(c.id)}">-Q${ci + 1} — ${esc(c.name || 'מעגל ' + (ci + 1))}</option>`)
        .join('');
      const cmOpts = cms.map((cm, ci) => `<option value="cm:${esc(cm.id)}">${esc(cm.label || 'מודול ' + (ci + 1))}</option>`).join('');
      extraFields = `
        <div class="space-y-1">
          <label class="block text-[10px] text-[var(--muted-foreground)]">תיאור במדבקה</label>
          <input id="inp-da-label" type="text" value="${esc(item.name)}" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]" />
        </div>
        <div class="space-y-1">
          <label class="block text-[10px] text-[var(--muted-foreground)]">שולט על (אופציונלי)</label>
          <select id="inp-da-target" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
            <option value="">ללא קישור פיקוד</option>
            ${cmOpts}
            ${circOpts}
          </select>
        </div>`;
    } else if (act.kind === 'distblock') {
      extraFields = `
        <div class="space-y-1">
          <label class="block text-[10px] text-[var(--muted-foreground)]">מיקום בלוח</label>
          <select id="inp-da-after" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
            <option value="main">${m.hasMainRcd ? 'אחרי פחת ראשי (-F0)' : 'אחרי מפסק ראשי (-Q0)'}</option>
            ${(state.rcdGroups || []).map((r, rIdx) => `<option value="${esc(r.id)}">אחרי פחת -F${rIdx + 1} (${esc(r.name || 'פחת')})</option>`).join('')}
          </select>
        </div>`;
    } else if (isToggle) {
      extraFields = `
        <div class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--secondary)] text-[10.5px] flex items-center justify-between">
          <span class="text-[var(--muted-foreground)]">${esc(item.std)} • ${esc(item.mods)}</span>
          <strong style="color:${isOn ? '#16a34a' : 'var(--muted-foreground)'};">${isOn ? '✓ מותקן בלוח' : 'לא מותקן'}</strong>
        </div>`;
    }

    // Build compact installed accessories list
    const installedRows = [];
    ELECTRICAL_COMPONENT_LIBRARY.forEach(it => {
      if (it.action && it.action.kind === 'metaToggle' && m[it.action.key]) {
        installedRows.push({ kind: 'toggle', id: it.id, tag: it.iec, label: it.action.label || it.name });
      }
    });
    const effDbs = typeof getEffectiveDistBlocks === 'function' ? getEffectiveDistBlocks(state) : (Array.isArray(m.distBlocks) ? m.distBlocks : []);
    effDbs.forEach((db, i) => {
      installedRows.push({ kind: 'db', id: db.id, tag: `-XD${i + 1}`, label: `פס צבירה ${(db.model || '4x7').replace('x', '×')}` });
    });
    const cmsAll = Array.isArray(m.controlModules) ? m.controlModules : [];
    const pCnt = {};
    cmsAll.forEach(cm => {
      const spec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(cm.type) : { prefix: '-KM', name: 'פיקוד' };
      pCnt[spec.prefix] = (pCnt[spec.prefix] || 0) + 1;
      installedRows.push({ kind: 'cm', id: cm.id, tag: `${spec.prefix}${pCnt[spec.prefix]}`, label: cm.label || spec.name });
    });

    const installedHtml = installedRows.length > 0 ? `
      <div class="pt-1.5 border-t border-[var(--border)] space-y-1">
        <div class="text-[10px] text-[var(--muted-foreground)] font-semibold">מותקנים בלוח (${installedRows.length})</div>
        <div class="space-y-1">
          ${installedRows.map(r => `
            <div class="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[10.5px]">
              <span class="truncate"><strong class="font-mono text-[var(--primary)]" dir="ltr">${esc(r.tag)}</strong> ${esc(r.label)}</span>
              <button type="button" data-da-del-kind="${r.kind}" data-da-del-id="${esc(r.id)}" title="הסר מהלוח" class="px-1 text-[var(--error)] font-bold shrink-0 cursor-pointer">✕</button>
            </div>`).join('')}
        </div>
      </div>` : '';

    host.innerHTML = `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-1">
          <strong class="text-[11px]">אביזרי לוח (DIN)</strong>
          <button id="btn-close-comp-lib-inline" type="button" title="סגור" class="px-1 py-0.2 bg-[var(--secondary)] text-[10px] font-bold shrink-0">✕</button>
        </div>
        <div class="grid grid-cols-3 gap-1">
          ${CATS.map(c => `
            <button type="button" data-da-cat="${c.id}" class="py-1 rounded font-semibold text-[11px] border ${
              activeCat === c.id
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--secondary)]'
            }">${c.label}</button>`).join('')}
        </div>
        <div class="space-y-1">
          <label class="block text-[10px] text-[var(--muted-foreground)]">סוג אביזר</label>
          <select id="inp-da-item" class="w-full px-1.5 py-1 bg-[var(--background)] border border-[var(--border)] text-[11px]">
            ${catItems.map(it => `<option value="${esc(it.id)}" ${it.id === selectedId ? 'selected' : ''}>${esc(it.name)} (${esc(it.iec)} • ${esc(it.mods)})</option>`).join('')}
          </select>
        </div>
        ${extraFields}
        <button id="btn-da-submit" type="button" class="w-full py-1.5 font-semibold text-[11px] hover:opacity-90 ${
          isOn
            ? 'border border-[var(--error)] text-[var(--error)] bg-[var(--background)]'
            : 'bg-[var(--primary)] text-[var(--primary-foreground)]'
        }">${isOn ? '✕ הסר אביזר מהלוח' : '+ הוסף אביזר ללוח'}</button>
        ${installedHtml}
      </div>
    `;

    host.querySelector('#btn-close-comp-lib-inline')?.addEventListener('click', () => {
      host.classList.add('hidden');
      host.removeAttribute('data-inline-mode');
      host.closest('.sld-sidebar')?.classList.remove('has-inline-dock');
      if (typeof setRailModeTab === 'function' && (ui.view === 'panel' || ui.view === 'canvas')) {
        setRailModeTab(ui.view === 'panel' ? 'panel' : 'sld', 'tools');
      }
    });

    host.querySelectorAll('[data-da-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCat = btn.getAttribute('data-da-cat');
        renderForm();
      });
    });

    host.querySelector('#inp-da-item')?.addEventListener('change', e => {
      selectedId = e.target.value;
      renderForm();
    });

    host.querySelector('#btn-da-submit')?.addEventListener('click', () => {
      if (!item || !item.action) return;
      if (act.kind === 'ctrl') {
        const lbl = (host.querySelector('#inp-da-label')?.value || '').trim() || item.name;
        const tgt = host.querySelector('#inp-da-target')?.value || '';
        commitChange(() => {
          if (!Array.isArray(state.meta.controlModules)) state.meta.controlModules = [];
          state.meta.controlModules.push({ id: uid('cm'), type: act.type, label: lbl, targetKey: tgt });
        });
        showToast(`✓ נוסף ללוח: ${lbl}`);
      } else if (act.kind === 'distblock') {
        const after = host.querySelector('#inp-da-after')?.value || 'main';
        commitChange(() => {
          if (!Array.isArray(state.meta.distBlocks)) state.meta.distBlocks = [];
          state.meta.distBlockAutoDisabled = false;
          state.meta.distBlocks.push({ id: uid('db'), model: act.model || '4x7', after });
        });
        showToast(`✓ נוסף בלוק חלוקה: ${item.name}`);
      } else if (act.kind === 'metaToggle') {
        addComponentFromLibrary(item.id, false);
      }
      renderForm();
    });

    host.querySelectorAll('[data-da-del-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-da-del-kind');
        const id = btn.getAttribute('data-da-del-id');
        if (k === 'toggle') {
          addComponentFromLibrary(id, false);
        } else if (k === 'cm') {
          commitChange(() => {
            state.meta.controlModules = (state.meta.controlModules || []).filter(x => x.id !== id);
          });
          showToast('המודול הוסר מהלוח');
        } else if (k === 'db') {
          commitChange(() => {
            if (id === 'auto-xd1') {
              state.meta.distBlocks = [];
              state.meta.distBlockAutoDisabled = true;
            } else {
              state.meta.distBlocks = (state.meta.distBlocks || []).filter(x => x.id !== id);
              if (state.meta.distBlocks.length === 0) state.meta.distBlockAutoDisabled = true;
            }
          });
          showToast('פס הצבירה הוסר מהלוח');
        }
        renderForm();
      });
    });
  };

  renderForm();
}

// =========================================================================
// STAGE 4 (v209): ONE-CLICK FULL INSTALLATION DOSSIER PDF (תיק מתקן להגשה)
// =========================================================================
function printFullInstallationDossier() {
  const an = analyzePanel();
  const m = state.meta || {};
  const mb = m.mainBreaker || { type: 'MCB', poles: '3P', amps: 40, curve: 'C', ka: 10 };
  const insp = typeof ensureInspectionData === 'function' ? ensureInspectionData() : {};
  const sldSvg = typeof generateSLDSVG === 'function' ? generateSLDSVG(an, true) : '';
  const panelSvg = (typeof buildPanelDinLayout === 'function' && typeof generatePanelDinSVG === 'function')
    ? generatePanelDinSVG(buildPanelDinLayout(an), an, true)
    : '';
  const fd = an.incomingFeeder || { cable: m.incomingCable, crossSection: 10, peMinSec: 10, iz: 50, duPct: 0.5, lengthM: 12, ok: true };
  const sc = an.shortCircuit || { busMaxIkKa: 4.6, mainKa: mb.ka || 10 };
  const th = an.thermal || { totalWatts: 0, maxWatts: 46, loadPct: 0 };

  const activeCircs = (state.circuits || []).filter(c => c.device !== 'Reserve');
  const circRows = activeCircs.map((c, i) => {
    const vd = an.vdMap.get(c.id);
    const iz = an.izMap.get(c.id);
    const zs = an.zsMap.get(c.id);
    const scC = sc.circuitMap ? sc.circuitMap.get(c.id) : null;
    const tag = getIecDeviceTag(c, i);
    const peSec = typeof minPeCrossSection === 'function' ? minPeCrossSection(c.crossSection) : c.crossSection;
    const zsDisp = zs && zs.measured !== null
      ? `${zs.measured.toFixed(2)}Ω`
      : (zs && zs.zsCalc ? `~${zs.zsCalc.toFixed(2)}Ω` : '—');
    return `<tr>
      <td style="font-family:monospace;font-weight:700;">${esc(tag)}</td>
      <td>${esc(c.name)}</td>
      <td style="font-family:monospace;">${esc(c.device)} ${esc(c.poles)} ${c.amps}A ${esc(c.curve || 'C')}</td>
      <td style="font-family:monospace;">${esc(c.cableType)} ${c.cores}×${c.crossSection}mm² (PE ${peSec})</td>
      <td style="font-family:monospace;">${Number(c.kw || 0).toFixed(1)}kW / ${iz ? iz.ib.toFixed(1) : '—'}A</td>
      <td style="font-family:monospace;">${iz ? iz.iz.toFixed(1) + 'A' : '—'}</td>
      <td style="font-family:monospace;color:${vd && !vd.ok ? '#dc2626' : '#0f172a'};">${vd ? vd.totalDuPct.toFixed(2) + '%' : '—'}</td>
      <td style="font-family:monospace;">${scC ? scC.ikEndKa.toFixed(2) + 'kA' : '—'}</td>
      <td style="font-family:monospace;">${zsDisp} / ≤${zs ? zs.zsMax.toFixed(2) : '—'}Ω</td>
      <td style="font-family:monospace;">${esc(c.insulMohm || '—')}</td>
    </tr>`;
  }).join('');

  const issueRows = an.issues.length
    ? an.issues.map(it => `<li style="margin:3px 0;color:${it.severity === 'error' ? '#b91c1c' : '#92400e'};"><strong>${it.severity === 'error' ? '✕ שגיאת תקן:' : '⚠ אזהרה:'}</strong> ${esc(it.msg)}</li>`).join('')
    : '<li style="color:#15803d;font-weight:700;">✓ כל בדיקות חוק החשמל, ת"י 61439, IEC 60364 ו-IEC 60909 עברו בהצלחה ללא חריגות!</li>';

  const sigImg = (insp && insp.signatureDataUrl)
    ? `<img src="${insp.signatureDataUrl}" alt="חתימה" style="max-height:68px;max-width:220px;border-bottom:1px solid #334155;" />`
    : '<div style="height:48px;border-bottom:1px solid #64748b;width:200px;"></div>';

  const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8" />
    <title>תיק מתקן חשמל מלא — ${esc(m.projectName || 'RazCAD')}</title>
    <style>
      @page { size: A4 landscape; margin: 10mm; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 14px; background: #fff; }
      .page { page-break-after: always; }
      .page:last-child { page-break-after: auto; }
      h1 { margin: 0 0 6px; font-size: 20px; color: #0f172a; }
      h2 { margin: 0 0 8px; font-size: 14px; color: #1d4ed8; border-bottom: 2px solid #1d4ed8; padding-bottom: 3px; }
      .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0 14px; }
      .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
      .kpi-l { font-size: 10px; color: #475569; }
      .kpi-v { font-size: 14px; font-weight: 800; font-family: monospace; margin-top: 2px; direction: ltr; text-align: right; }
      table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
      th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: right; }
      th { background: #e2e8f0; font-weight: 700; }
      .svg-box { border: 1px solid #cbd5e1; padding: 6px; background: #fff; text-align: center; }
      .svg-box svg { max-width: 100%; max-height: 165mm; height: auto; }
      .no-print { margin-bottom: 12px; display: flex; gap: 8px; }
      @media print { .no-print { display: none !important; } body { padding: 0; } }
    </style></head><body>
    <div class="no-print">
      <button onclick="window.print()" style="padding:8px 16px;background:#1d4ed8;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨 הדפס / שמור תיק מתקן PDF</button>
      <button onclick="window.close()" style="padding:8px 14px;background:#e2e8f0;color:#0f172a;border:none;border-radius:8px;font-weight:700;cursor:pointer;">סגור</button>
    </div>

    <div class="page">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f172a;padding-bottom:10px;margin-bottom:12px;">
        <div>
          <h1>תיק מתקן חשמל להגשה — ${esc(m.projectName || 'פרויקט')}</h1>
          <div style="font-size:13px;color:#334155;">לוח: <strong>${esc(m.panelName || 'לוח ראשי')}</strong> • מתכנן: <strong>${esc(m.designer || '—')}</strong> • תאריך: <span style="font-family:monospace;">${esc(m.date || '')}</span> • מהדורה: ${esc(m.rev || 'A')}</div>
        </div>
        <div style="text-align:left;font-family:monospace;font-size:11px;color:#475569;">
          <div><strong>RazCAD Engineering</strong></div>
          <div>חוק החשמל • IEC 60364 • SI 61439 • IEC 81346</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-l">הזנה ראשית ושיטת הארקה</div><div class="kpi-v">${m.systemType === '3P' ? '3×' : '1×'}${mb.amps}A • ${esc(m.earthing || 'TN-C-S')}</div></div>
        <div class="kpi"><div class="kpi-l">כבל הזנה + הארקה (PE)</div><div class="kpi-v">${esc(fd.cable)} • PE≥${fd.peMinSec}mm²</div></div>
        <div class="kpi"><div class="kpi-l">זרם קצר בלוח (Ik / Icu)</div><div class="kpi-v">${sc.busMaxIkKa.toFixed(2)}kA / ${sc.mainKa}kA</div></div>
        <div class="kpi"><div class="kpi-l">עומס כולל / פיזור חום (61439)</div><div class="kpi-v">${an.totalKw.toFixed(1)}kW • ${th.totalWatts.toFixed(1)}/${th.maxWatts}W</div></div>
      </div>

      <h2>תמצית בדיקות תקינות לפי חוק החשמל (${an.errorCount} שגיאות, ${an.warnCount} אזהרות)</h2>
      <ul style="font-size:11.5px;line-height:1.55;padding-right:18px;">${issueRows}</ul>

      <div style="margin-top:18px;display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid #cbd5e1;padding-top:12px;">
        <div style="font-size:11.5px;">
          <div><strong>שם החשמלאי / המתכנן:</strong> ${esc(insp.electricianName || m.designer || '________________')}</div>
          <div><strong>מספר רישיון חשמלאי:</strong> ${esc(insp.licenseNo || '________________')}</div>
          <div><strong>מכשיר בדיקה (מגר / לופ טסטר):</strong> ${esc(insp.meterModel || '________________')}</div>
        </div>
        <div style="text-align:center;">
          ${sigImg}
          <div style="font-size:10.5px;color:#475569;margin-top:4px;">חתימה וחותמת מתכנן / חשמלאי מוסמך</div>
        </div>
      </div>
    </div>

    <div class="page">
      <h2>עמוד 2 — שרטוט חד-קווי (SLD — IEC 60617 / IEC 81346)</h2>
      <div class="svg-box">${sldSvg}</div>
    </div>

    <div class="page">
      <h2>עמוד 3 — תכנית חזית לוח חשמל וחיווט (DIN — SI 61439)</h2>
      <div class="svg-box">${panelSvg}</div>
    </div>

    <div class="page">
      <h2>עמוד 4 — טבלת מעגלים, כבלים וחישובי תקן (חוק החשמל / IEC 60364)</h2>
      <table>
        <thead>
          <tr>
            <th>סימון</th><th>תיאור מעגל</th><th>מבטח</th><th>כבל + PE</th><th>הספק / Ib</th><th>Iz מתמיד</th><th>ΔU% מצטבר</th><th>Ik קצה</th><th>Zs (מדוד/מחושב / מקס׳)</th><th>בידוד MΩ</th>
          </tr>
        </thead>
        <tbody>${circRows || '<tr><td colspan="10" style="text-align:center;">אין מעגלים פעילים בלוח</td></tr>'}</tbody>
      </table>
    </div>
  </body></html>`;

  const w = window.open('', '_blank', 'width=1180,height=820');
  if (!w) {
    showToast('הדפדפן חסם חלון קופץ — אפשר חלונות קופצים להפקת תיק המתקן');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}



