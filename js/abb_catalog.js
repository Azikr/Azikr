// Azikr CAD — Official ABB System pro M compact® Catalog Engine (2CSC 400 002 D0211)
// Provides authentic ABB Type Codes, Order Codes, Breaking Capacities, Weights, Tightening Torques,
// Terminal Conductor Capacities, DIN Module Widths (1M / 1.5M), and Ik-based Series Auto-Selection.
'use strict';

const ABB_MCB_SERIES = {
  S200: {
    id: 'S200',
    name: 'ABB S200 (6kA)',
    shortLabel: 'S200',
    standard: 'IEC/EN 60898-1',
    breakingKa: 6,
    breakingStamp: '6000',
    maxAmps: 63,
    minAmps: 0.5,
    curves: ['B', 'C', 'D', 'K', 'Z'],
    modPerPole: 1,
    weightPerPoleKg: 0.125,
    torqueNm: 2.8,
    maxWireSolidMm2: 35,
    maxWireFlexMm2: 25,
    prefix: '2CDS25',
    selective: false,
    compact1P1N: false
  },
  S200M: {
    id: 'S200M',
    name: 'ABB S200M (10kA)',
    shortLabel: 'S200M',
    standard: 'IEC/EN 60898-1',
    breakingKa: 10,
    breakingStamp: '10000',
    maxAmps: 63,
    minAmps: 0.5,
    curves: ['B', 'C', 'D', 'K', 'Z'],
    modPerPole: 1,
    weightPerPoleKg: 0.125,
    torqueNm: 2.8,
    maxWireSolidMm2: 35,
    maxWireFlexMm2: 25,
    prefix: '2CDS27',
    selective: false,
    compact1P1N: false
  },
  S200P: {
    id: 'S200P',
    name: 'ABB S200P (15–25kA)',
    shortLabel: 'S200P',
    standard: 'IEC/EN 60898-1 / 60947-2',
    breakingKa: 25,
    breakingStamp: '25000',
    maxAmps: 63,
    minAmps: 0.5,
    curves: ['B', 'C', 'D', 'K', 'Z'],
    modPerPole: 1,
    weightPerPoleKg: 0.140,
    torqueNm: 2.8,
    maxWireSolidMm2: 25,
    maxWireFlexMm2: 25,
    prefix: '2CDS28',
    selective: false,
    compact1P1N: false
  },
  SN201: {
    id: 'SN201',
    name: 'ABB SN201 (1P+N ב-1M, 6kA)',
    shortLabel: 'SN201',
    standard: 'IEC/EN 60898-1',
    breakingKa: 6,
    breakingStamp: '6000',
    maxAmps: 40,
    minAmps: 2,
    curves: ['B', 'C', 'D'],
    modPerPole: 1,
    weightPerPoleKg: 0.110,
    torqueNm: 1.2,
    maxWireSolidMm2: 16,
    maxWireFlexMm2: 10,
    prefix: '2CSS255101R',
    selective: false,
    compact1P1N: true
  },
  SN201M: {
    id: 'SN201M',
    name: 'ABB SN201M (1P+N ב-1M, 10kA)',
    shortLabel: 'SN201M',
    standard: 'IEC/EN 60898-1',
    breakingKa: 10,
    breakingStamp: '10000',
    maxAmps: 40,
    minAmps: 2,
    curves: ['B', 'C', 'D'],
    modPerPole: 1,
    weightPerPoleKg: 0.110,
    torqueNm: 1.2,
    maxWireSolidMm2: 16,
    maxWireFlexMm2: 10,
    prefix: '2CSS275101R',
    selective: false,
    compact1P1N: true
  },
  S750DR: {
    id: 'S750DR',
    name: 'ABB S750 DR (ראשי סלקטיבי 25kA)',
    shortLabel: 'S750DR',
    standard: 'DIN VDE 0641-21 / EN 60947-2',
    breakingKa: 25,
    breakingStamp: '25000',
    maxAmps: 63,
    minAmps: 16,
    curves: ['E', 'K'],
    modPerPole: 1.5,
    weightPerPoleKg: 0.350,
    torqueNm: 2.8,
    maxWireSolidMm2: 50,
    maxWireFlexMm2: 35,
    prefix: '2CDH78',
    selective: true,
    compact1P1N: false
  },
  S800C: {
    id: 'S800C',
    name: 'ABB S800C (תעשייתי 25kA, 1.5M)',
    shortLabel: 'S800C',
    standard: 'IEC/EN 60947-2',
    breakingKa: 25,
    breakingStamp: '25000',
    maxAmps: 125,
    minAmps: 10,
    curves: ['B', 'C', 'D', 'K'],
    modPerPole: 1.5,
    weightPerPoleKg: 0.240,
    torqueNm: 3.5,
    maxWireSolidMm2: 70,
    maxWireFlexMm2: 50,
    prefix: '2CCS88',
    selective: false,
    compact1P1N: false
  },
  S800N: {
    id: 'S800N',
    name: 'ABB S800N (תעשייתי 36kA, 1.5M)',
    shortLabel: 'S800N',
    standard: 'IEC/EN 60947-2',
    breakingKa: 36,
    breakingStamp: '36000',
    maxAmps: 125,
    minAmps: 10,
    curves: ['B', 'C', 'D', 'K'],
    modPerPole: 1.5,
    weightPerPoleKg: 0.240,
    torqueNm: 3.5,
    maxWireSolidMm2: 70,
    maxWireFlexMm2: 50,
    prefix: '2CCS89',
    selective: false,
    compact1P1N: false
  },
  S800S: {
    id: 'S800S',
    name: 'ABB S800S (תעשייתי 50kA, 1.5M)',
    shortLabel: 'S800S',
    standard: 'IEC/EN 60947-2',
    breakingKa: 50,
    breakingStamp: '50000',
    maxAmps: 125,
    minAmps: 10,
    curves: ['B', 'C', 'D', 'K'],
    modPerPole: 1.5,
    weightPerPoleKg: 0.245,
    torqueNm: 3.5,
    maxWireSolidMm2: 70,
    maxWireFlexMm2: 50,
    prefix: '2CCS86',
    selective: false,
    compact1P1N: false
  }
};

// Official ABB Order-Code amp encoding (verified from 2CSC 400 002 D0211)
const ABB_AMP_CODE_BCD = {
  0.5: '098', 1: '001', 1.6: '097', 2: '002', 3: '003', 4: '004',
  6: '006', 8: '008', 10: '010', 13: '013', 16: '016', 20: '020',
  25: '025', 32: '032', 40: '040', 50: '050', 63: '063',
  80: '080', 100: '082', 125: '084'
};

const ABB_AMP_CODE_KZ = {
  0.5: '015', 1: '021', 1.6: '025', 2: '027', 3: '031', 4: '033',
  6: '037', 8: '040', 10: '042', 13: '044', 16: '046', 20: '048',
  25: '051', 32: '053', 40: '055', 50: '057', 63: '060',
  80: '080', 100: '082', 125: '084'
};

const ABB_CURVE_DIGIT = { B: '5', C: '4', D: '1', E: '2', K: '7', Z: '8' };

function recommendAbbSeries(kaOrIk, amps, opts) {
  const o = opts || {};
  const ka = Math.max(4.5, Number(kaOrIk) || 6);
  const In = Math.max(1, Number(amps) || 16);
  if (o.selective && In >= 16 && In <= 63) return 'S750DR';
  if (o.compact1P1N && In <= 40) return ka > 6 ? 'SN201M' : 'SN201';
  if (In > 63 || ka > 25) {
    if (ka > 36) return 'S800S';
    if (ka > 25) return 'S800N';
    return 'S800C';
  }
  if (ka > 10) return 'S200P';
  if (ka > 6) return 'S200M';
  return 'S200';
}

function parseCableCrossSectionMm2(cableStr) {
  const s = String(cableStr || '').replace(',', '.');
  const m = s.match(/[x×]\s*(\d+(?:\.\d+)?)/i) || s.match(/(\d+(?:\.\d+)?)\s*mm/i);
  if (!m) return 0;
  const v = Number(m[1]);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

function resolveAbbMcbSpec(input) {
  const inp = input || {};
  const polesStr = String(inp.poles || '1P').toUpperCase();
  const amps = Math.max(1, Number(inp.amps) || 16);
  const rawCurve = String(inp.curve || 'C').toUpperCase();
  const ka = Math.max(4.5, Number(inp.ka) || (inp.isMain ? 10 : 6));
  const explicitSeries = (inp.abbSeries && inp.abbSeries !== 'auto' && ABB_MCB_SERIES[inp.abbSeries])
    ? inp.abbSeries
    : null;

  let seriesId = explicitSeries || recommendAbbSeries(ka, amps, {
    selective: Boolean(inp.isSelective),
    compact1P1N: Boolean(inp.compact1P1N)
  });

  // Safety fallback if user picked SN201 on >1P+N or >40A
  if ((seriesId === 'SN201' || seriesId === 'SN201M') && (polesStr === '3P' || polesStr === '4P' || polesStr === '3P+N' || amps > 40)) {
    seriesId = seriesId === 'SN201M' ? 'S200M' : 'S200';
  }
  // Safety fallback if amps > 63 on S200 family -> S800
  if ((seriesId === 'S200' || seriesId === 'S200M' || seriesId === 'S200P' || seriesId === 'S750DR') && amps > 63) {
    seriesId = ka > 36 ? 'S800S' : (ka > 25 ? 'S800N' : 'S800C');
  }

  const meta = ABB_MCB_SERIES[seriesId] || ABB_MCB_SERIES.S200;

  // Determine effective breaking capacity (S200P is 25kA up to 25A, 15kA for 32-63A per catalog P59!)
  let effectiveKa = meta.breakingKa;
  if (seriesId === 'S200P' && amps >= 32) {
    effectiveKa = 15;
  }
  const breakingStamp = String(Math.round(effectiveKa * 1000));

  // Normalize curve to supported set for this series
  let curve = rawCurve;
  if (seriesId === 'S750DR') {
    curve = (rawCurve === 'K') ? 'K' : 'E';
  } else if (!meta.curves.includes(curve)) {
    curve = meta.curves.includes('C') ? 'C' : meta.curves[0];
  }

  // Pole counts & DIN module width
  const is1PN = polesStr === '1P+N';
  const is3PN = polesStr === '3P+N';
  const electricalPoles = polesStr === '4P' || is3PN ? 4 : (polesStr === '3P' ? 3 : (polesStr === '2P' || is1PN ? 2 : 1));

  let dinModules = electricalPoles * meta.modPerPole;
  let poleCount = electricalPoles;
  if (meta.compact1P1N) {
    dinModules = 1; // 17.6mm total width for 1P+N!
    poleCount = 1;
  }

  const weightKg = Number((meta.compact1P1N ? meta.weightPerPoleKg : (electricalPoles * meta.weightPerPoleKg)).toFixed(3));

  // Build authentic ABB Type Code & Order Code
  const isKZ = curve === 'K' || curve === 'Z';
  const ampCode = (isKZ ? ABB_AMP_CODE_KZ[amps] : ABB_AMP_CODE_BCD[amps]) || String(Math.round(amps)).padStart(3, '0');
  const curveDigit = ABB_CURVE_DIGIT[curve] || '4';

  let typeCode = '';
  let orderCode = '';
  let shortModel = '';

  if (seriesId === 'SN201' || seriesId === 'SN201M') {
    const mSuf = seriesId === 'SN201M' ? ' M' : '';
    shortModel = seriesId;
    typeCode = `SN201${mSuf} ${curve}${amps}`;
    orderCode = `${meta.prefix}${ampCode}${curveDigit}`;
  } else if (seriesId === 'S750DR') {
    const pNum = Math.min(4, Math.max(1, electricalPoles));
    shortModel = `S75${pNum}DR`;
    typeCode = `S 75${pNum} DR-${curve}${amps}`;
    orderCode = `${meta.prefix}${pNum}010R${ampCode}${curveDigit}`;
  } else if (seriesId === 'S800S' || seriesId === 'S800N' || seriesId === 'S800C') {
    const pNum = Math.min(4, Math.max(1, electricalPoles));
    const tierChar = seriesId.slice(-1); // S, N, C
    shortModel = `S80${pNum}${tierChar}`;
    typeCode = `S80${pNum}${tierChar}-${curve}${amps}`;
    orderCode = `${meta.prefix}${pNum}001R${ampCode}${curveDigit}`;
  } else {
    // S200 / S200M / S200P
    const poleCode = is1PN ? '5' : (is3PN ? '6' : String(Math.min(4, Math.max(1, electricalPoles))));
    const modelP = is1PN ? '1' : (is3PN ? '3' : String(Math.min(4, Math.max(1, electricalPoles))));
    const naSuf = (is1PN || is3PN) ? ' NA' : '';
    const serSuf = seriesId === 'S200M' ? ' M' : (seriesId === 'S200P' ? ' P' : '');
    shortModel = `S20${modelP}${seriesId === 'S200M' ? 'M' : (seriesId === 'S200P' ? 'P' : '')}`;
    typeCode = `S 20${modelP}${serSuf}-${curve} ${amps}${naSuf}`;
    orderCode = `${meta.prefix}${poleCode}001R${ampCode}${curveDigit}`;
  }

  return {
    seriesId,
    seriesName: meta.name,
    shortModel,
    typeCode,
    orderCode,
    standard: meta.standard,
    curve,
    amps,
    poles: meta.compact1P1N ? '1P+N (1M)' : polesStr,
    electricalPoles,
    poleCount,
    dinModules,
    modPerPole: meta.modPerPole,
    breakingKa: effectiveKa,
    breakingStamp,
    weightKg,
    torqueNm: meta.torqueNm,
    maxWireSolidMm2: meta.maxWireSolidMm2,
    maxWireFlexMm2: meta.maxWireFlexMm2,
    selective: meta.selective,
    compact1P1N: meta.compact1P1N
  };
}

// Helper: check terminal wire cross-section against ABB breaker spec
function checkAbbTerminalCapacity(crossSectionMm2, abbSpec) {
  const cs = Number(crossSectionMm2) || 0;
  if (!cs || !abbSpec) return { ok: true, warn: false, maxSolid: 35, maxFlex: 25 };
  const maxSolid = abbSpec.maxWireSolidMm2 || 35;
  const maxFlex = abbSpec.maxWireFlexMm2 || 25;
  if (cs > maxSolid) {
    return {
      ok: false,
      warn: false,
      maxSolid,
      maxFlex,
      suggestedSeries: cs <= 35 ? (abbSpec.breakingKa > 6 ? 'S200M' : 'S200') : (abbSpec.breakingKa > 36 ? 'S800S' : (abbSpec.breakingKa > 25 ? 'S800N' : 'S800C'))
    };
  }
  if (cs > maxFlex) {
    return { ok: true, warn: true, maxSolid, maxFlex, suggestedSeries: null };
  }
  return { ok: true, warn: false, maxSolid, maxFlex, suggestedSeries: null };
}
