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

// ============================================================================
// Official ABB Installation Contactors Catalog Engine (ESB..N / EN..N)
// Source: ABB Catalog 2CDC103051C0201 Rev. C (Ateka / Afcon Israel)
// ============================================================================
const ABB_CONTACTOR_SPECS = {
  16: {
    amps: 16,
    prefix: '1SBE',
    ampDigit: '1',
    mods2P: 1,
    mods4P: 1,
    hasEN: false,
    contactsList: ['2NO', '2NC', '1NO+1NC'],
    defaultContacts: '2NO',
    ueAcV: 250,
    uiV: 400,
    ac1Kw1p: 3.7,
    ac1Kw3p: null,
    ac3Amps1p: 6,
    ac3Kw1p: 0.9,
    ac3Kw3p: null,
    powerLossPerPoleW: 0.9,
    coilHoldW: 2.5,
    coilPullW: 2.5,
    torqueMainNm: 1.2,
    torqueCtrlNm: 0.9,
    stripMainMm: 10,
    maxSolidMm2: 10,
    maxFlexMm2: 6,
    ledMaxAmpsPerPole: 3,
    cMaxUf: 45,
    weightKg: 0.140,
    needsDistancePiece: false,
    fuseGgA: 20
  },
  20: {
    amps: 20,
    prefix: '1SBE',
    ampDigit: '2',
    mods2P: 1,
    mods4P: 1,
    hasEN: true,
    contactsList: ['2NO', '2NC', '1NO+1NC'],
    enContactsList: ['2NO'],
    defaultContacts: '2NO',
    ueAcV: 250,
    uiV: 400,
    ac1Kw1p: 4.6,
    ac1Kw3p: null,
    ac3Amps1p: 9,
    ac3Kw1p: 1.3,
    ac3Kw3p: null,
    powerLossPerPoleW: 1.4,
    coilHoldW: 2.5,
    coilPullW: 2.5,
    torqueMainNm: 1.2,
    torqueCtrlNm: 0.9,
    stripMainMm: 10,
    maxSolidMm2: 10,
    maxFlexMm2: 6,
    ledMaxAmpsPerPole: 3,
    cMaxUf: 45,
    weightKg: 0.140,
    needsDistancePiece: false,
    fuseGgA: 20
  },
  25: {
    amps: 25,
    prefix: '1SAE',
    ampDigit: '3',
    mods2P: 2,
    mods4P: 2,
    hasEN: true,
    contactsList: ['4NO', '4NC', '2NO+2NC', '3NO+1NC', '1NO+3NC', '3NO'],
    enContactsList: ['4NO', '3NO+1NC', '3NO'],
    defaultContacts: '4NO',
    ueAcV: 400,
    uiV: 500,
    ac1Kw1p: 5.8,
    ac1Kw3p: 17.3,
    ac3Amps1p: 9,
    ac3Kw1p: 1.3,
    ac3Kw3p: 4.0,
    powerLossPerPoleW: 2.0,
    coilHoldW: 4.0,
    coilPullW: 4.0,
    torqueMainNm: 1.0,
    torqueCtrlNm: 0.9,
    stripMainMm: 10,
    maxSolidMm2: 10,
    maxFlexMm2: 10,
    ledMaxAmpsPerPole: 7,
    cMaxUf: 100,
    weightKg: 0.235,
    weightEnKg: 0.240,
    needsDistancePiece: true,
    fuseGgA: 35
  },
  40: {
    amps: 40,
    prefix: '1SAE',
    ampDigit: '4',
    mods2P: 3,
    mods4P: 3,
    hasEN: true,
    contactsList: ['4NO', '2NO+2NC', '3NO+1NC', '3NO', '2NO'],
    enContactsList: ['4NO', '3NO+1NC', '3NO', '2NO'],
    defaultContacts: '4NO',
    ueAcV: 400,
    uiV: 500,
    ac1Kw1p: 9.2,
    ac1Kw3p: 27.7,
    ac3Amps1p: 22,
    ac3Kw1p: 3.7,
    ac3Kw3p: 11.0,
    powerLossPerPoleW: 3.0,
    coilHoldW: 5.0,
    coilPullW: 5.0,
    torqueMainNm: 2.5,
    torqueCtrlNm: 0.9,
    stripMainMm: 13,
    maxSolidMm2: 25,
    maxFlexMm2: 16,
    ledMaxAmpsPerPole: 20,
    cMaxUf: 350,
    weightKg: 0.405,
    weightEnKg: 0.410,
    needsDistancePiece: true,
    fuseGgA: 63
  },
  63: {
    amps: 63,
    prefix: '1SAE',
    ampDigit: '5',
    mods2P: 3,
    mods4P: 3,
    hasEN: false,
    contactsList: ['4NO', '3NO+1NC', '3NO', '2NO', '1NO+1NC'],
    defaultContacts: '4NO',
    ueAcV: 400,
    uiV: 500,
    ac1Kw1p: 14.5,
    ac1Kw3p: 43.6,
    ac3Amps1p: 30,
    ac3Kw1p: 5.0,
    ac3Kw3p: 15.0,
    powerLossPerPoleW: 4.5,
    coilHoldW: 5.0,
    coilPullW: 70.0,
    torqueMainNm: 2.5,
    torqueCtrlNm: 0.9,
    stripMainMm: 13,
    maxSolidMm2: 25,
    maxFlexMm2: 16,
    ledMaxAmpsPerPole: 30,
    cMaxUf: 500,
    weightKg: 0.405,
    needsDistancePiece: true,
    fuseGgA: 80
  },
  100: {
    amps: 100,
    prefix: '1SAE',
    ampDigit: '6',
    mods2P: 3,
    mods4P: 6,
    hasEN: false,
    contactsList: ['4NO', '2NO'],
    defaultContacts: '4NO',
    ueAcV: 400,
    uiV: 500,
    ac1Kw1p: 23.0,
    ac1Kw3p: 69.3,
    ac3Amps1p: null,
    ac3Kw1p: null,
    ac3Kw3p: null,
    powerLossPerPoleW: 6.0,
    coilHoldW: 8.5,
    coilPullW: 100.0,
    torqueMainNm: 3.0,
    torqueCtrlNm: 0.9,
    stripMainMm: 15,
    maxSolidMm2: 50,
    maxFlexMm2: 35,
    ledMaxAmpsPerPole: 45,
    cMaxUf: 650,
    weightKg: 0.810,
    needsDistancePiece: true,
    fuseGgA: 125
  }
};

const ABB_CONTACTOR_COIL_CODES = {
  '12': { code: '14', label: '12V AC/DC' },
  '24': { code: '01', label: '24V AC/DC' },
  '42': { code: '02', label: '42V AC/DC' },
  '48': { code: '03', label: '48V AC/DC' },
  '110': { code: '04', label: '110V AC/DC' },
  '230': { code: '06', label: '230V AC/DC' },
  '240': { code: '05', label: '240V AC/DC' },
  '400': { code: '07', label: '400V AC/DC' }
};

const ABB_CONTACTOR_CONTACT_CODES = {
  '2NO': { code: '20', no: 2, nc: 0, poles: 2 },
  '2NC': { code: '02', no: 0, nc: 2, poles: 2 },
  '1NO+1NC': { code: '11', no: 1, nc: 1, poles: 2 },
  '3NO': { code: '30', no: 3, nc: 0, poles: 3 },
  '4NO': { code: '40', no: 4, nc: 0, poles: 4 },
  '4NC': { code: '04', no: 0, nc: 4, poles: 4 },
  '2NO+2NC': { code: '22', no: 2, nc: 2, poles: 4 },
  '3NO+1NC': { code: '31', no: 3, nc: 1, poles: 4 },
  '1NO+3NC': { code: '13', no: 1, nc: 3, poles: 4 }
};

const ABB_CONTACTOR_ACCESSORIES = {
  'EH04-11N': { type: 'EH04-11N', orderCode: '1SAE901901R1011', name: 'מגע עזר 1NO+1NC', mods: 0.5, weightKg: 0.040 },
  'EH04-20N': { type: 'EH04-20N', orderCode: '1SAE901901R1020', name: 'מגע עזר 2NO',     mods: 0.5, weightKg: 0.040 },
  'ESB-DIS':  { type: 'ESB-DIS',  orderCode: 'GHE3201902R0001', name: 'מרווח תרמי 0.5M', mods: 0.5, weightKg: 0.002 }
};

function resolveAbbContactorSpec(input) {
  const inp = input || {};
  const validAmps = [16, 20, 25, 40, 63, 100];
  const rawAmps = Number(inp.amps) || 40;
  const amps = validAmps.includes(rawAmps)
    ? rawAmps
    : (validAmps.find(a => a >= rawAmps) || 100);
  const meta = ABB_CONTACTOR_SPECS[amps] || ABB_CONTACTOR_SPECS[40];

  const wantEN = String(inp.opMode || 'ESB').toUpperCase() === 'EN';
  const opMode = (wantEN && meta.hasEN) ? 'EN' : 'ESB';
  const modeDigit = opMode === 'EN' ? '2' : '1';

  // Normalize contacts to a valid configuration for this rating & mode
  const allowedContacts = (opMode === 'EN' && meta.enContactsList) ? meta.enContactsList : meta.contactsList;
  const rawContacts = String(inp.contacts || meta.defaultContacts).toUpperCase().replace(/\s+/g, '');
  let contacts = allowedContacts.includes(rawContacts) ? rawContacts : meta.defaultContacts;
  // If user asked for 2NO on 25A (4-pole frame), map cleanly to 4NO; if 4NO on 16/20A, map to 2NO
  if (!allowedContacts.includes(contacts)) contacts = allowedContacts[0];
  const cMeta = ABB_CONTACTOR_CONTACT_CODES[contacts] || ABB_CONTACTOR_CONTACT_CODES['4NO'];

  // Parse coil voltage number (e.g. '230V AC/DC' -> '230')
  const coilMatch = String(inp.coilV || '230V AC/DC').match(/(\d+)/);
  const coilKey = (coilMatch && ABB_CONTACTOR_COIL_CODES[coilMatch[1]]) ? coilMatch[1] : '230';
  const coilMeta = ABB_CONTACTOR_COIL_CODES[coilKey];

  const dinModules = cMeta.poles <= 2 ? meta.mods2P : meta.mods4P;
  const widthDigit = String(dinModules);
  const typeCode = `${opMode}${amps}-${cMeta.code}N-${coilMeta.code}`;
  const shortModel = `${opMode}${amps}-${cMeta.code}N`;
  const orderCode = `${meta.prefix}${widthDigit}${meta.ampDigit}${modeDigit}111R${coilMeta.code}${cMeta.code}`;

  const weightKg = (opMode === 'EN' && meta.weightEnKg) ? meta.weightEnKg : meta.weightKg;
  const activePoles = cMeta.poles <= 2 ? 2 : (cMeta.poles === 3 ? 3 : 4);
  const totalPowerLossW = Number((meta.coilHoldW + activePoles * meta.powerLossPerPoleW).toFixed(1));
  const auxSpec = (inp.auxBlock && ABB_CONTACTOR_ACCESSORIES[inp.auxBlock]) ? ABB_CONTACTOR_ACCESSORIES[inp.auxBlock] : null;

  return {
    opMode,
    hasManualOverride: opMode === 'EN',
    amps,
    contacts,
    noCount: cMeta.no,
    ncCount: cMeta.nc,
    poles: cMeta.poles,
    coilV: coilMeta.label,
    coilShort: `${coilKey}V`,
    coilCode: coilMeta.code,
    dinModules,
    typeCode,
    shortModel,
    orderCode,
    standard: 'IEC/EN 61095 / 60947-4-1',
    ueAcV: meta.ueAcV,
    uiV: meta.uiV,
    ac1Kw1p: meta.ac1Kw1p,
    ac1Kw3p: meta.ac1Kw3p,
    ac3Amps1p: meta.ac3Amps1p,
    ac3Kw1p: meta.ac3Kw1p,
    ac3Kw3p: meta.ac3Kw3p,
    powerLossPerPoleW: meta.powerLossPerPoleW,
    coilHoldW: meta.coilHoldW,
    totalPowerLossW,
    torqueMainNm: meta.torqueMainNm,
    torqueCtrlNm: meta.torqueCtrlNm,
    stripMainMm: meta.stripMainMm,
    maxSolidMm2: meta.maxSolidMm2,
    maxFlexMm2: meta.maxFlexMm2,
    ledMaxAmpsPerPole: meta.ledMaxAmpsPerPole,
    cMaxUf: meta.cMaxUf,
    weightKg,
    needsDistancePiece: meta.needsDistancePiece,
    fuseGgA: meta.fuseGgA,
    auxSpec
  };
}

// =========================================================================
// OFFICIAL ABB RESIDUAL CURRENT PROTECTION CATALOG (פחתים.pdf — IEC 61008 / IEC 61009)
// F200 RCCBs (AC, A, A AP-R High Immunity, A S Selective, B, B S) & DS201 / DS201 M / DS200 RCBOs
// =========================================================================
const ABB_RCD_AMP_CODE = { 16: '16', 25: '25', 40: '40', 63: '63', 80: '80', 100: '90', 125: '95' };
const ABB_RCD_MA_DIGIT = { 10: '0', 30: '1', 100: '2', 300: '3', 500: '4', 1000: '5' };
const ABB_RCD_MA_LABEL = { 10: '0.01', 30: '0.03', 100: '0.1', 300: '0.3', 500: '0.5', 1000: '1' };

function resolveAbbRcdSpec(input) {
  const inp = input || {};
  const polesStr = String(inp.poles || '4P').toUpperCase();
  const is4P = polesStr === '4P' || polesStr === '3P+N' || polesStr === '3P';
  const polesNum = is4P ? 4 : 2;
  const rawAmps = Number(inp.amps) || 40;
  // Snap to nearest official F200 rating
  const stdAmps = [16, 25, 40, 63, 80, 100, 125];
  const amps = stdAmps.find(a => a >= rawAmps) || 125;
  const rawMa = Number(inp.ma) || 30;
  const stdMa = [10, 30, 100, 300, 500, 1000];
  const ma = stdMa.find(v => v >= rawMa) || 300;
  const rawType = String(inp.type || 'A').toUpperCase().trim();

  // Map type to official F200 family: AC | A | AP-R | S (A S) | B | B S
  let typeCodeDigit = '1'; // A
  let typeTag = 'A';
  let typeSuffix = '';
  let surgeA = 250;
  let selective = false;
  let highImmunity = false;
  let effectivePoles = polesNum;

  if (rawType === 'AC') {
    typeCodeDigit = '0'; typeTag = 'AC'; surgeA = 250;
  } else if (rawType === 'AP-R' || rawType === 'APR' || rawType === 'A AP-R') {
    typeCodeDigit = '4'; typeTag = 'A'; typeSuffix = ' AP-R'; surgeA = 3000; highImmunity = true;
  } else if (rawType === 'S' || rawType === 'A S' || rawType === 'AS') {
    typeCodeDigit = '2'; typeTag = 'A S'; surgeA = 5000; selective = true;
  } else if (rawType === 'B S' || rawType === 'BS') {
    typeCodeDigit = '8'; typeTag = 'B S'; surgeA = 5000; selective = true; effectivePoles = 4;
  } else if (rawType === 'B') {
    typeCodeDigit = '5'; typeTag = 'B'; surgeA = 3000; effectivePoles = 4;
  } else {
    typeCodeDigit = '1'; typeTag = 'A'; surgeA = 250;
  }

  const ampCode = ABB_RCD_AMP_CODE[amps] || '40';
  const maDigit = ABB_RCD_MA_DIGIT[ma] || '1';
  const maLbl = ABB_RCD_MA_LABEL[ma] || '0.03';

  // F204 B / B S 125A uses 2CSF204{5|8}23R{ma}950; all other F200 use 2CSF20{2|4}{type}01R{ma}{amp}0
  const midVer = ((typeCodeDigit === '5' || typeCodeDigit === '8') && amps === 125) ? '23' : '01';
  const orderCode = `2CSF20${effectivePoles}${typeCodeDigit}${midVer}R${maDigit}${ampCode}0`;
  const shortModel = `F20${effectivePoles} ${typeTag}${typeSuffix}`;
  const typeCode = `F20${effectivePoles} ${typeTag}-${amps}/${maLbl}${typeSuffix}`;

  const isTypeB = typeCodeDigit === '5' || typeCodeDigit === '8';
  const weightKg = isTypeB
    ? 0.500
    : (effectivePoles === 2 ? 0.225 : (amps >= 125 ? 0.500 : (amps >= 80 ? 0.405 : 0.375)));
  const torqueNm = amps >= 125 ? 3.0 : 2.8;
  const maxWireSolidMm2 = amps > 63 ? 35 : 25;
  const maxWireFlexMm2 = amps > 63 ? 35 : 25;

  return {
    seriesId: `F20${effectivePoles}`,
    shortModel,
    typeCode,
    orderCode,
    standard: 'IEC/EN 61008',
    poles: `${effectivePoles}P`,
    dinModules: effectivePoles,
    amps,
    ma,
    type: rawType,
    surgeA,
    selective,
    highImmunity,
    breakingKa: 10,
    weightKg,
    torqueNm,
    maxWireSolidMm2,
    maxWireFlexMm2
  };
}

function resolveAbbRcboSpec(input) {
  const inp = input || {};
  const polesStr = String(inp.poles || '1P+N').toUpperCase();
  const is3or4P = polesStr === '3P' || polesStr === '3P+N' || polesStr === '4P';
  const is2P = polesStr === '2P';
  const amps = Math.max(2, Number(inp.amps) || 16);
  const rawCurve = String(inp.curve || 'C').toUpperCase();
  const curve = ['B', 'C', 'K'].includes(rawCurve) ? rawCurve : 'C';
  const ka = Number(inp.ka) || 6;
  const isM = ka >= 10;
  const rawMa = Number(inp.rcdMa || inp.ma) || 30;
  const ma = [10, 30, 100, 300].find(v => v >= rawMa) || 30;
  const rawType = String(inp.rcdType || inp.type || 'A').toUpperCase().trim();

  const isApr = rawType === 'AP-R' || rawType === 'APR';
  const isAc = rawType === 'AC';
  const typeDigit = isAc ? '0' : (isApr ? '4' : '1');
  const typeLbl = isAc ? 'AC' : (isApr ? 'APR' : 'A');
  const maDigit = ABB_RCD_MA_DIGIT[ma] || '1';
  const curveDigit = ABB_CURVE_DIGIT[curve] || '4';
  const amp2 = String(Math.round(amps)).padStart(2, '0');

  let shortModel = '';
  let typeCode = '';
  let orderCode = '';
  let dinModules = 2;
  let weightKg = 0.240;

  if (is3or4P || (is2P && amps > 40)) {
    // DS200 / DS200 M (2P/3P/4P up to 63A)
    const pNum = polesStr === '4P' || polesStr === '3P+N' ? 4 : (polesStr === '3P' ? 3 : 2);
    const maLbl = ABB_RCD_MA_LABEL[ma] || '0.03';
    shortModel = `DS20${pNum}${isM ? 'M' : ''}`;
    typeCode = `DS20${pNum}${isM ? ' M' : ''} ${typeLbl}-${curve}${amps}/${maLbl}`;
    orderCode = `2CSR2${isM ? '7' : '5'}${pNum}${typeDigit}01R${maDigit}${amp2}${curveDigit}`;
    dinModules = pNum === 4 ? 4 : (pNum === 3 ? 4 : 2);
    weightKg = pNum === 4 ? 0.780 : (pNum === 3 ? 0.610 : 0.440);
  } else {
    // DS201 / DS201 M (1P+N in 2M, 6kA / 10kA, up to 40A)
    shortModel = `DS201${isM ? 'M' : ''} ${typeLbl}${ma}`;
    typeCode = `DS201${isM ? ' M' : ''} ${curve}${amps} ${typeLbl}${ma}`;
    orderCode = `2CSR2${isM ? '7' : '5'}5${typeDigit}40R${maDigit}${amp2}${curveDigit}`;
    dinModules = 2;
    weightKg = 0.240;
  }

  return {
    seriesId: is3or4P ? 'DS200' : 'DS201',
    shortModel,
    typeCode,
    orderCode,
    standard: 'IEC/EN 61009',
    poles: polesStr,
    dinModules,
    amps,
    curve,
    ma,
    type: rawType,
    surgeA: isApr ? 3000 : 250,
    breakingKa: isM ? 10 : 6,
    breakingStamp: isM ? '10000' : '6000',
    weightKg,
    torqueNm: 2.8,
    maxWireSolidMm2: 25,
    maxWireFlexMm2: 25
  };
}
