// Azikr CAD — Tab: עמדות EV (EV Charger Engineering, DLM CT & Feeder SLD)
'use strict';


// =========================================================================
// EV CHARGER ENGINEERING & FEEDER SLD
// =========================================================================
function ensureEvConfig(board) {
  const b = board || state;
  if (!b.ev || typeof b.ev !== "object") {
    const legacy = b.solar && typeof b.solar === "object" ? b.solar : {};
    b.ev = {
      evEnabled: legacy.evEnabled !== false,
      evKw: Number(legacy.evKw) || 11,
      evLengthM: Math.max(3, Math.min(150, Number(legacy.evLengthM) || 25)),
      evConductor: legacy.evConductor === "Al" ? "Al" : "Cu",
      evDlm: legacy.evDlm !== false
    };
  }
  const s = b.ev;
  s.evKw = Number(s.evKw) || 11;
  s.evLengthM = Math.max(3, Math.min(150, Number(s.evLengthM) || 25));
  s.evConductor = s.evConductor === "Al" ? "Al" : "Cu";
  return s;
}

function calculateEvPlan(board) {
  const b = board || state;
  const cfg = ensureEvConfig(b);

  const evIs3P = cfg.evKw >= 11;
  const evAmpsNom = evIs3P
    ? (cfg.evKw * 1000) / (Math.sqrt(3) * 400 * 0.98)
    : (cfg.evKw * 1000) / (230 * 0.98);
  const evBreakerAmps = RATINGS.find(r => r >= evAmpsNom * 1.05) || 32;
  const evMinSec = minCrossSectionForBreaker(evBreakerAmps);
  const evVdInit = calculateVoltageDrop({
    lengthM: cfg.evLengthM,
    kw: cfg.evKw,
    amps: evBreakerAmps,
    is3P: evIs3P,
    crossSection: evMinSec,
    conductor: cfg.evConductor,
    isLighting: false
  });
  const evCableSec = evVdInit.recommendedSec;
  const evVd = calculateVoltageDrop({
    lengthM: cfg.evLengthM,
    kw: cfg.evKw,
    amps: evBreakerAmps,
    is3P: evIs3P,
    crossSection: evCableSec,
    conductor: cfg.evConductor,
    isLighting: false
  });
  const chargeHours20to80 = (60 * 0.6) / Math.max(1, cfg.evKw * 0.92);

  const sc = typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit(b) : null;
  const evBusIkKa = sc ? (evIs3P ? sc.ik3BusKa : sc.ik1BusKa) : 5.5;
  const evRecommendedKa = (typeof nextStandardBreakingCapacityKa === 'function')
    ? nextStandardBreakingCapacityKa(evBusIkKa)
    : (evBusIkKa > 6 ? 10 : 6);

  // End-of-EV-cable minimum 1P short-circuit current (IEC 60909: busbar impedance + EV feeder cable loop)
  const u0 = 230;
  const cMax = 1.05;
  const cMin = 0.95;
  const panelIs3P = b.meta && b.meta.systemType === "3P";
  let rBus1;
  let xBus1;
  if (sc) {
    const zSrc = (cMax * u0) / (Math.max(1.0, sc.supplyIkKa) * 1000);
    const rSrc = zSrc * 0.287;
    const xSrc = zSrc * 0.958;
    const rhoF = sc.feederIsAl ? 0.036 : 0.0225;
    const rF = (rhoF * sc.feederLengthM) / Math.max(1.5, sc.feederSec);
    const xF = 0.00008 * sc.feederLengthM;
    rBus1 = rSrc + (panelIs3P ? rF * 1.65 : rF * 2.0);
    xBus1 = xSrc + (panelIs3P ? xF * 1.65 : xF * 2.0);
  } else {
    const zBusFallback = (cMax * u0) / (Math.max(0.2, evBusIkKa) * 1000);
    rBus1 = zBusFallback * 0.55;
    xBus1 = zBusFallback * 0.835;
  }
  const rhoEv = cfg.evConductor === "Al" ? 0.036 : 0.0225;
  const rEvLoop = rBus1 + (2 * rhoEv * cfg.evLengthM) / Math.max(1.5, evCableSec);
  const xEvLoop = xBus1 + (2 * 0.00008 * cfg.evLengthM);
  const zEvLoop = Math.hypot(rEvLoop, xEvLoop);
  const evEndIkA = (cMin * u0) / Math.max(0.01, zEvLoop);
  const evMagTripOk = evEndIkA >= evBreakerAmps * 10;

  const alerts = [];
  const mainIn = Number(b.meta && b.meta.mainBreaker ? b.meta.mainBreaker.amps : 40) || 40;
  if (cfg.evEnabled) {
    if (evIs3P && !panelIs3P) {
      alerts.push({ level: "warn", msg: `עמדת EV ${cfg.evKw}kW הינה תלת-פאזית, אך הלוח הראשי מוגדר חד-פאזי (1P) — סנכרון ללוח ישדרג ל-3P.` });
    }
    if (!cfg.evDlm && (evBreakerAmps >= mainIn || evAmpsNom > mainIn * 0.65)) {
      alerts.push({ level: "warn", msg: `חיבור ראשי ${mainIn}A מול עמדת EV ${evBreakerAmps}A ללא DLM — מומלץ מאוד להפעיל מנהל עומסים דינמי (DLM) למניעת קפיצת ראשי.` });
    }
    if (evRecommendedKa >= 10) {
      alerts.push({ level: "warn", msg: `זרם הקצר הצפוי בלוח (${evBusIkKa.toFixed(2)}kA) גבוה מ-6kA — יש להתקין מא"ז ייעודי לעמדת ה-EV בכושר ניתוק ${evRecommendedKa}kA (Icu ≥ ${evRecommendedKa}kA).` });
    }
    if (!evMagTripOk) {
      alerts.push({ level: "warn", msg: `זרם הקצר בקצה כבל ה-EV (${Math.round(evEndIkA)}A) נמוך מסף הניתוק המגנטי של מא"ז ${evBreakerAmps}A אופיין C (${evBreakerAmps * 10}A) — מומלץ להגדיל חתך כבל או לבחור אופיין B.` });
    }
  }

  return {
    cfg,
    evIs3P,
    evAmpsNom,
    evBreakerAmps,
    evCableSec,
    evVd,
    chargeHours20to80,
    alerts,
    evBusIkKa,
    evRecommendedKa,
    evEndIkA,
    evMagTripOk
  };
}

function getEvCableUnitPrice(cores, sec, conductor) {
  const table5 = {
    1.5: { mat: 7, lab: 6 },
    2.5: { mat: 11, lab: 7 },
    4:   { mat: 17, lab: 9 },
    6:   { mat: 24, lab: 11 },
    10:  { mat: 34, lab: 14 },
    16:  { mat: 46, lab: 16 },
    25:  { mat: 72, lab: 20 },
    35:  { mat: 98, lab: 24 },
    50:  { mat: 135, lab: 28 }
  };
  const table3 = {
    1.5: { mat: 3.5, lab: 4 },
    2.5: { mat: 5.5, lab: 5 },
    4:   { mat: 10, lab: 7 },
    6:   { mat: 15, lab: 9 },
    10:  { mat: 22, lab: 12 },
    16:  { mat: 32, lab: 14 },
    25:  { mat: 48, lab: 18 },
    35:  { mat: 66, lab: 22 },
    50:  { mat: 92, lab: 26 }
  };
  const tbl = cores >= 5 ? table5 : table3;
  const base = tbl[sec] || (cores >= 5 ? { mat: 24, lab: 11 } : { mat: 15, lab: 9 });
  const mat = conductor === "Al" ? Math.round(base.mat * 0.72 * 10) / 10 : base.mat;
  return { mat, lab: base.lab };
}

function buildEvCostEstimate(calc, board) {
  const c = calc || calculateEvPlan(board);
  const cfg = c.cfg;
  const b = board || state;
  const q = typeof ensureProjectQuote === "function" ? ensureProjectQuote(b) : { vatPct: 18, brandTier: "hager" };
  const prof = typeof loadContractorProfile === "function" ? loadContractorProfile() : {};
  const hasTiers = typeof BRAND_TIERS !== "undefined" && BRAND_TIERS;
  const rawTier = (q && q.brandTier) || (prof && prof.brandTier) || "hager";
  const brandKey = (hasTiers && BRAND_TIERS[rawTier]) ? rawTier : "hager";
  const brandMeta = (hasTiers && BRAND_TIERS[brandKey])
    ? BRAND_TIERS[brandKey]
    : { id: "hager", label: "Hager / תקני", shortName: "Hager", mult: 1.0, badge: "×1.00" };
  const mult = Number(brandMeta.mult) || 1.0;

  const is10Ka = (c.evRecommendedKa || 6) >= 10;
  const mcbBaseMat = c.evIs3P ? (is10Ka ? 110 : 82) : (is10Ka ? 42 : 24);
  const mcbMat = Math.round(mcbBaseMat * mult);
  const mcbLab = c.evIs3P ? 55 : 36;

  const rcdBaseMat = c.evIs3P ? 780 : 620;
  const rcdMat = Math.round(rcdBaseMat * mult);
  const rcdLab = 120;

  const cores = c.evIs3P ? 5 : 3;
  const cableRate = getEvCableUnitPrice(cores, c.evCableSec, cfg.evConductor);

  const items = [
    {
      name: `מא"ז ייעודי לעמדת EV — ${c.evIs3P ? "3P" : "1P"} ${c.evBreakerAmps}A אופיין C (Icu ${c.evRecommendedKa || 6}kA)`,
      note: `ציוד ${brandMeta.shortName}`,
      qty: 1,
      unit: "יח׳",
      matUnit: mcbMat,
      labUnit: mcbLab
    },
    {
      name: `ממסר פחת ייעודי RCD ${c.evIs3P ? "4P" : "2P"} ${Math.max(40, c.evBreakerAmps)}A / 30mA Type B`,
      note: `הגנת זליגת DC • ${brandMeta.shortName}`,
      qty: 1,
      unit: "יח׳",
      matUnit: rcdMat,
      labUnit: rcdLab
    },
    {
      name: `כבל הזנה ${cfg.evConductor === "Al" ? "XLPE (Al)" : "NYY / XLPE (Cu)"} ${cores}×${c.evCableSec}mm²`,
      note: `אורך ${cfg.evLengthM} מ׳ (ΔU ${c.evVd.duPct.toFixed(2)}%)`,
      qty: cfg.evLengthM,
      unit: "מ׳",
      matUnit: cableRate.mat,
      labUnit: cableRate.lab
    }
  ];

  if (cfg.evDlm) {
    items.push({
      name: `ערכת מנהל עומסים דינמי DLM CT (${c.evIs3P ? "3P" : "1P"}) + כבל תקשורת`,
      note: "מניעת קפיצת ראשי בלוח",
      qty: 1,
      unit: "סט",
      matUnit: c.evIs3P ? 420 : 280,
      labUnit: 220
    });
  }

  items.push({
    name: "התקנת עמדת טעינה EV, חיווט ללוח ובדיקות תקן (LT + זליגת 6mA DC)",
    note: "עבודה ובדיקות מסירה (ללא יחידת העמדה)",
    qty: 1,
    unit: "קומפלט",
    matUnit: 0,
    labUnit: 950
  });

  const rows = items.map(it => {
    const matTotal = it.qty * it.matUnit;
    const labTotal = it.qty * it.labUnit;
    return { ...it, matTotal, labTotal, rowTotal: matTotal + labTotal };
  });

  const materialSum = rows.reduce((s, r) => s + r.matTotal, 0);
  const laborSum = rows.reduce((s, r) => s + r.labTotal, 0);
  const subtotalBeforeVat = materialSum + laborSum;
  const vatPct = (q && typeof q.vatPct === "number" && isFinite(q.vatPct))
    ? Math.max(0, Math.min(30, q.vatPct))
    : 18;
  const vatAmount = subtotalBeforeVat * (vatPct / 100);
  const grandTotal = subtotalBeforeVat + vatAmount;

  return {
    brandKey,
    brandMeta,
    rows,
    materialSum,
    laborSum,
    subtotalBeforeVat,
    vatPct,
    vatAmount,
    grandTotal
  };
}

function generateEvSLDSVG(calc, forExport) {
  const c = calc || calculateEvPlan();
  const cfg = c.cfg;
  const W = 1120;
  const H = 360;
  const bg = forExport ? "#ffffff" : "var(--cad-bg)";
  const ink = forExport ? "#111827" : "var(--cad-ink)";
  const muted = forExport ? "#4b5563" : "var(--cad-muted)";
  const border = forExport ? "#1f2937" : "var(--cad-border)";
  const accent = "#1d4ed8";
  const evCol = "#0284c7";
  const okCol = "#047857";
  const warnCol = "#d97706";

  const mainAmps = Number(state.meta && state.meta.mainBreaker ? state.meta.mainBreaker.amps : 40) || 40;
  const sysTxt = (state.meta && state.meta.systemType === "3P") ? `3×${mainAmps}A` : `1×${mainAmps}A`;
  const cy = 155;
  const icuKa = c.evRecommendedKa || 6;
  const busIkKa = Number(c.evBusIkKa || 5.5);
  const icuColor = icuKa >= 10 ? warnCol : muted;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="width:100%;height:auto;display:block;font-family:'Heebo',system-ui,sans-serif;">
    <rect x="0" y="0" width="${W}" height="${H}" fill="${bg}"/>
    <rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="8" fill="none" stroke="${border}" stroke-width="1.6"/>
    <text x="${W - 32}" y="42" text-anchor="end" font-size="14" font-weight="800" fill="${ink}">EV CHARGER FEEDER — סכמה חד-קווית להזנת עמדת טעינה</text>
    <text x="32" y="42" text-anchor="start" font-size="10.5" font-weight="700" fill="${evCol}">הנחיות מינהל החשמל • RCD Type B</text>

    <rect x="890" y="${cy - 54}" width="185" height="108" rx="8" fill="#f8fafc" stroke="${border}" stroke-width="2.2"/>
    <text x="982" y="${cy - 28}" text-anchor="middle" font-size="12" font-weight="800" fill="${ink}">לוח חשמל ראשי</text>
    <text x="982" y="${cy - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${accent}">ראשי ${esc(sysTxt)} (${esc(state.meta.earthing || "TN-C-S")})</text>
    <text x="982" y="${cy + 14}" text-anchor="middle" font-size="9.5" fill="${cfg.evDlm ? okCol : muted}">${cfg.evDlm ? "✓ חיישן זרם DLM CT מותקן" : "ללא מנהל עומסים DLM"}</text>
    <text x="982" y="${cy + 34}" text-anchor="middle" font-size="9" fill="${muted}">${esc(state.meta.panelName || "לוח ראשי")}</text>

    <line x1="890" y1="${cy}" x2="235" y2="${cy}" stroke="${evCol}" stroke-width="2.8"/>

    <rect x="690" y="${cy - 44}" width="174" height="88" rx="7" fill="#eff6ff" stroke="${accent}" stroke-width="1.8"/>
    <text x="777" y="${cy - 22}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${accent}">מא"ז ייעודי (MCB)</text>
    <text x="777" y="${cy - 2}" text-anchor="middle" font-size="11.5" font-weight="800" fill="${ink}">${c.evIs3P ? "3P" : "1P"} ${c.evBreakerAmps}A אופיין C</text>
    <text x="777" y="${cy + 18}" text-anchor="middle" font-size="8.8" font-weight="${icuKa >= 10 ? "700" : "500"}" fill="${icuColor}">כושר ניתוק Icu = ${icuKa}kA (Ik=${busIkKa.toFixed(1)}kA)</text>
    <text x="777" y="${cy + 34}" text-anchor="middle" font-size="9" fill="${muted}">זרם עבודה Ib=${c.evAmpsNom.toFixed(1)}A</text>

    <rect x="515" y="${cy - 44}" width="155" height="88" rx="7" fill="#ecfdf5" stroke="${okCol}" stroke-width="2"/>
    <text x="592" y="${cy - 22}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${okCol}">🛡️ פחת חובה (RCD)</text>
    <text x="592" y="${cy - 2}" text-anchor="middle" font-size="11" font-weight="800" fill="${ink}">${c.evIs3P ? "4P" : "2P"} ${Math.max(40, c.evBreakerAmps)}A / 30mA</text>
    <text x="592" y="${cy + 18}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${okCol}">Type B (הגנת זליגת DC)</text>
    <text x="592" y="${cy + 34}" text-anchor="middle" font-size="8.5" fill="${muted}">טורי ייעודי לעמדת הטעינה</text>

    <rect x="275" y="${cy - 36}" width="205" height="72" rx="7" fill="#ffffff" stroke="${c.evVd.severity !== "error" ? evCol : warnCol}" stroke-width="1.6" stroke-dasharray="5,3"/>
    <text x="377" y="${cy - 14}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${ink}">כבל הזנה ${cfg.evConductor === "Al" ? "XLPE (Al)" : "NYY / XLPE (Cu)"}</text>
    <text x="377" y="${cy + 5}" text-anchor="middle" font-size="11.5" font-weight="800" fill="${evCol}">${c.evIs3P ? 5 : 3}×${c.evCableSec}mm² • אורך ${cfg.evLengthM}m</text>
    <text x="377" y="${cy + 24}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${c.evVd.severity !== "error" ? okCol : warnCol}">מפל מתח ΔU = ${c.evVd.duPct.toFixed(2)}% (תקן ≤ 5%)</text>

    <rect x="45" y="${cy - 56}" width="190" height="112" rx="10" fill="#e0f2fe" stroke="${evCol}" stroke-width="2.4"/>
    <text x="140" y="${cy - 28}" text-anchor="middle" font-size="12.5" font-weight="800" fill="${evCol}">🚗 עמדת טעינה EV</text>
    <text x="140" y="${cy - 6}" text-anchor="middle" font-size="13" font-weight="800" fill="${ink}">${cfg.evKw} kW (${c.evIs3P ? "3P 400V" : "1P 230V"})</text>
    <text x="140" y="${cy + 16}" text-anchor="middle" font-size="9.5" fill="${muted}">טעינה 20%→80%: ~${c.chargeHours20to80.toFixed(1)} שעות</text>
    <text x="140" y="${cy + 36}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${okCol}">${cfg.evDlm ? "✓ ניהול עומסים דינמי DLM" : "ללא מנהל עומסים DLM"}</text>

    <rect x="24" y="${H - 72}" width="${W - 48}" height="48" rx="6" fill="#f8fafc" stroke="${border}" stroke-width="1.3"/>
    <text x="${W - 40}" y="${H - 43}" text-anchor="end" font-size="11.5" font-weight="800" fill="${ink}">פרויקט: ${esc(state.meta.projectName || "פרויקט")} • עמדת EV ${cfg.evKw}kW • כבל ${c.evIs3P ? 5 : 3}×${c.evCableSec}mm² (${cfg.evLengthM}m) • מא"ז ${c.evBreakerAmps}A (${icuKa}kA) + פחת Type B</text>
    <text x="40" y="${H - 43}" text-anchor="start" font-size="10" font-family="monospace" fill="${muted}">${esc(state.meta.date || "")}</text>
  </svg>`;
}

function syncEvOnlyToMainPanel() {
  const calc = calculateEvPlan();
  const cfg = calc.cfg;
  const reqKa = calc.evRecommendedKa || 6;
  commitChange(() => {
    cfg.evEnabled = true;
    if (calc.evIs3P && state.meta.systemType !== "3P") {
      state.meta.systemType = "3P";
      state.meta.mainBreaker.poles = "3P";
      state.meta.mainBreaker.amps = Math.max(40, Number(state.meta.mainBreaker.amps) || 40);
      state.meta.incomingCable = state.meta.mainBreaker.amps >= 63 ? "NYY 5x16mm²" : "NYY 5x10mm²";
    }
    const evName = `עמדת טעינה EV ${cfg.evKw}kW${cfg.evDlm ? " (DLM)" : ""}`;
    const evSpec = {
      name: evName,
      rcdGroupId: "none",
      device: "MCB",
      poles: calc.evIs3P ? "3P" : "1P",
      amps: calc.evBreakerAmps,
      curve: "C",
      ka: reqKa,
      phase: calc.evIs3P ? "3~" : "L1",
      cableType: cfg.evConductor === "Al" ? "XLPE (שחור)" : "NYY",
      cores: calc.evIs3P ? 5 : 3,
      crossSection: calc.evCableSec,
      install: "בצינור / תעלה",
      lengthM: cfg.evLengthM,
      conductor: cfg.evConductor,
      kw: cfg.evKw,
      icon: "ev",
      hasSeriesRcd: true,
      seriesRcd: { amps: Math.max(40, calc.evBreakerAmps), ma: 30, type: "B" }
    };
    const exEv = state.circuits.find(x => x.icon === "ev");
    if (exEv) Object.assign(exEv, evSpec);
    else state.circuits.push({ id: uid("c"), ...evSpec });
  });
  return `EV ${cfg.evKw}kW (${calc.evIs3P ? "3P" : "1P"} ${calc.evBreakerAmps}A ${reqKa}kA + Type B)`;
}


function renderEvView() {
  const kpiEl = document.getElementById('ev-kpi-strip');
  const specEl = document.getElementById('ev-spec-box');
  const sldHost = document.getElementById('ev-sld-host');
  if (!kpiEl || !specEl || !sldHost) return;

  const calc = calculateEvPlan();
  const cfg = calc.cfg;
  const syncVal = (id, val, isChk) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isChk) el.checked = Boolean(val);
    else if (document.activeElement !== el) el.value = String(val);
  };
  syncVal('chk-ev-enabled', cfg.evEnabled, true);
  syncVal('inp-ev-kw', cfg.evKw, false);
  syncVal('inp-ev-len', cfg.evLengthM, false);
  syncVal('inp-ev-cond', cfg.evConductor, false);
  syncVal('chk-ev-dlm', cfg.evDlm, true);

  kpiEl.innerHTML = `
    <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">🚗 הספק וזרם עבודה</div>
      <div class="font-bold font-mono ltr-num" style="font-size:16px;">${cfg.evKw} kW (${calc.evAmpsNom.toFixed(1)}A)</div>
      <div class="text-[10px] text-[var(--muted-foreground)]">${calc.evIs3P ? 'הזנה תלת-פאזית 3×400V' : 'הזנה חד-פאזית 1×230V'}</div>
    </div>
    <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">🛡️ מא"ז ופחת חובה</div>
      <div class="font-bold font-mono ltr-num text-[var(--primary)]" style="font-size:16px;">${calc.evIs3P ? '3P' : '1P'} ${calc.evBreakerAmps}A ${calc.evRecommendedKa}kA + Type B</div>
      <div class="text-[10px] text-[var(--muted-foreground)]">פחת טורי 30mA Type B • Ik=${calc.evBusIkKa.toFixed(1)}kA</div>
    </div>
    <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">📏 כבל מומלץ ומפל מתח</div>
      <div class="font-bold font-mono ltr-num ${calc.evVd.severity !== 'error' ? 'text-[var(--success)]' : 'text-[var(--error)]'}" style="font-size:16px;">${calc.evIs3P ? 5 : 3}×${calc.evCableSec}mm² (ΔU ${calc.evVd.duPct.toFixed(2)}%)</div>
      <div class="text-[10px] text-[var(--muted-foreground)]">אורך ${cfg.evLengthM} מ׳ • ${cfg.evConductor === 'Al' ? 'אלומיניום' : 'נחושת'}</div>
    </div>
    <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">⏱️ זמן טעינה משוער (20%→80%)</div>
      <div class="font-bold" style="font-size:15px;"><span class="font-mono ltr-num">~${calc.chargeHours20to80.toFixed(1)}</span> שעות</div>
      <div class="text-[10px] text-[var(--muted-foreground)]">לסוללת רכב 60kWh ${cfg.evDlm ? '• ✓ DLM' : ''}</div>
    </div>
  `;

  specEl.innerHTML = cfg.evEnabled ? `
    <div>• <strong>מבטח ראשי לעמדה:</strong> מא"ז <strong class="font-mono ltr-num">${calc.evIs3P ? '3P' : '1P'} ${calc.evBreakerAmps}A C</strong> (זרם עבודה <span class="font-mono ltr-num">Ib=${calc.evAmpsNom.toFixed(1)}A</span>)</div>
    <div>• <strong>זרם קצר בלוח (Ik) וכושר ניתוק נדרש:</strong> <strong class="font-mono ltr-num">${calc.evBusIkKa.toFixed(2)}kA</strong> ← <strong class="font-mono ltr-num ${calc.evRecommendedKa >= 10 ? 'text-[var(--warning)]' : 'text-[var(--success)]'}">Icu ${calc.evRecommendedKa}kA</strong> • קצר בקצה כבל: <span class="font-mono ltr-num">${Math.round(calc.evEndIkA)}A</span> (<span class="${calc.evMagTripOk ? 'text-[var(--success)]' : 'text-[var(--warning)]'} font-semibold">${calc.evMagTripOk ? '✓ ניתוק מגנטי תקין' : '⚠ מתחת לסף מגנטי'}</span>)</div>
    <div>• <strong>ממסר פחת חובה:</strong> <strong class="font-mono ltr-num">RCD ${calc.evIs3P ? '4P' : '2P'} ${Math.max(40, calc.evBreakerAmps)}A / 30mA Type B</strong> (או Type A + זיהוי 6mA DC תקני)</div>
    <div>• <strong>כבל הזנה (${cfg.evLengthM}m ${cfg.evConductor}):</strong> <strong class="font-mono ltr-num">${calc.evIs3P ? 5 : 3}×${calc.evCableSec}mm²</strong> • מפל מתח <strong class="font-mono ltr-num ${calc.evVd.severity !== 'error' ? 'text-[var(--success)]' : 'text-[var(--error)]'}">${calc.evVd.duPct.toFixed(2)}%</strong> (סף תקן 5%)</div>
    <div>• <strong>ניהול עומסים:</strong> ${cfg.evDlm ? '✓ מנהל עומסים דינמי DLM (חיישן CT בלוח הראשי)' : 'ללא מנהל עומסים DLM'}</div>
  ` : `<div class="text-[var(--muted-foreground)]">תכנון עמדת EV כבוי כעת. סמן "עמדת EV פעילה בפרויקט" כדי לכלול אותה בסכמות ובלוח.</div>`;

  const evAlerts = calc.alerts;
  const evAlertsEl = document.getElementById('ev-alerts-box');
  if (evAlertsEl) {
    if (evAlerts.length === 0) {
      evAlertsEl.innerHTML = `<div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--success)] font-medium">✓ התכנון עומד בהנחיות מינהל החשמל לעמדות טעינה (חתך, מפל מתח, כושר ניתוק Icu, Type B ו-DLM).</div>`;
    } else {
      evAlertsEl.innerHTML = evAlerts.map(a => `
        <div class="p-2.5 rounded-lg bg-[var(--background)] border text-xs flex items-center gap-2 ${a.level === 'error' ? 'border-[var(--error)] text-[var(--error)]' : 'border-[var(--warning)] text-[var(--warning)]'}">
          <span>${a.level === 'error' ? '⛔' : '⚠'}</span>
          <span class="text-[var(--foreground)] font-medium">${esc(a.msg)}</span>
        </div>
      `).join('');
    }
  }

  sldHost.innerHTML = generateEvSLDSVG(calc, false);

  // Mission 4: Live EV Turnkey Installation Cost Estimate synced with active BOQ Brand Tier
  const boqCardEl = document.getElementById('ev-boq-estimate-card');
  if (boqCardEl) {
    const fmtMoney = (v) => (typeof formatILS === 'function')
      ? formatILS(v)
      : ('₪' + Math.round(Number(v) || 0).toLocaleString('he-IL'));

    if (!cfg.evEnabled) {
      boqCardEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold">💰 אומדן עלות התקנת עמדת EV (חומר + עבודה)</h3>
            <p class="text-xs text-[var(--muted-foreground)]">סמן "עמדת EV פעילה בפרויקט" כדי להציג תמחור חי לפי רמת הציוד הפעילה בכתב הכמויות.</p>
          </div>
          <button id="btn-ev-goto-boq" type="button" class="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] font-medium">💰 פתח כמויות ומחיר</button>
        </div>
      `;
    } else {
      const est = buildEvCostEstimate(calc, state);
      const isSynced = Array.isArray(state.circuits) && state.circuits.some(x => x.icon === 'ev');

      boqCardEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="text-sm font-bold">💰 אומדן עלות התקנת עמדת EV (חומר + עבודה)</h3>
              <span class="px-2 py-0.5 rounded-full bg-[var(--secondary)] text-[var(--primary)] font-mono font-bold text-[10px] ltr-num">🏷️ ${esc(est.brandMeta.shortName)} (${esc(est.brandMeta.badge)})</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${isSynced ? 'bg-[var(--secondary)] text-[var(--success)]' : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'}">${isSynced ? '✓ מסונכרן בלוח' : 'טרם סונכרן ללוח'}</span>
            </div>
            <p class="text-xs text-[var(--muted-foreground)] mt-0.5">תמחור חי מסונכרן עם רמת הציוד הפעילה ב-BOQ (${esc(est.brandMeta.label)}) — כולל מא"ז ${calc.evRecommendedKa}kA, פחת Type B, כבל ${cfg.evLengthM}מ׳${cfg.evDlm ? ', חיישן DLM' : ''} ועבודת התקנה ובדיקה</p>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <button id="btn-ev-goto-boq" type="button" class="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] font-medium">🏷️ התאם מחירים / מותג ב-BOQ</button>
            <button id="btn-ev-sync-and-quote" type="button" class="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90">📄 סנכרן והפק הצעת מחיר (PDF)</button>
          </div>
        </div>

        <div class="overflow-x-auto rounded-lg border border-[var(--border)]">
          <table class="w-full text-xs text-right border-collapse">
            <thead>
              <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] border-b border-[var(--border)]">
                <th class="py-2 px-2.5 font-semibold">רכיב / עבודה</th>
                <th class="py-2 px-2 font-semibold text-center">כמות</th>
                <th class="py-2 px-2 font-semibold text-left">חומר</th>
                <th class="py-2 px-2 font-semibold text-left">עבודה</th>
                <th class="py-2 px-2.5 font-semibold text-left">סה"כ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border)]">
              ${est.rows.map(r => `
                <tr class="hover:bg-[var(--secondary)]/40">
                  <td class="py-2 px-2.5">
                    <div class="font-medium">${esc(r.name)}</div>
                    <div class="text-[10px] text-[var(--muted-foreground)]">${esc(r.note)}</div>
                  </td>
                  <td class="py-2 px-2 text-center font-mono ltr-num whitespace-nowrap">${r.qty} <span class="text-[10px] text-[var(--muted-foreground)]">${esc(r.unit)}</span></td>
                  <td class="py-2 px-2 text-left font-mono ltr-num whitespace-nowrap">${fmtMoney(r.matTotal)}</td>
                  <td class="py-2 px-2 text-left font-mono ltr-num whitespace-nowrap">${fmtMoney(r.labTotal)}</td>
                  <td class="py-2 px-2.5 text-left font-mono font-bold ltr-num whitespace-nowrap">${fmtMoney(r.rowTotal)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="grid gap-2.5" style="grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));">
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">סה"כ לפני מע"מ</div>
            <div class="font-bold font-mono ltr-num text-sm">${fmtMoney(est.subtotalBeforeVat)}</div>
            <div class="text-[10px] text-[var(--muted-foreground)]">חומר ${fmtMoney(est.materialSum)} • עבודה ${fmtMoney(est.laborSum)}</div>
          </div>
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <div class="text-[10px] text-[var(--muted-foreground)]">מע"מ (${est.vatPct}%)</div>
            <div class="font-bold font-mono ltr-num text-sm">${fmtMoney(est.vatAmount)}</div>
            <div class="text-[10px] text-[var(--muted-foreground)]">לפי הגדרות הצעת המחיר</div>
          </div>
          <div class="p-2.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)]">
            <div class="text-[10px]" style="opacity:0.9;">סה"כ משוער כולל מע"מ</div>
            <div class="font-bold font-mono ltr-num" style="font-size:16px;">${fmtMoney(est.grandTotal)}</div>
            <div class="text-[10px]" style="opacity:0.85;">תשתית והתקנה (ללא עמדת EV עצמה)</div>
          </div>
        </div>
      `;
    }

    const btnSyncAndQuote = document.getElementById('btn-ev-sync-and-quote');
    if (btnSyncAndQuote) {
      btnSyncAndQuote.addEventListener('click', () => {
        const hasEv = Array.isArray(state.circuits) && state.circuits.some(x => x.icon === 'ev');
        if (!hasEv) {
          const desc = syncEvOnlyToMainPanel();
          if (typeof showToast === 'function') showToast(`עמדת טעינה ${desc} סונכרנה ללוח הראשי!`);
        }
        if (typeof openQuoteModal === 'function') openQuoteModal();
      });
    }

    const btnGotoBoq = document.getElementById('btn-ev-goto-boq');
    if (btnGotoBoq) {
      btnGotoBoq.addEventListener('click', () => {
        if (typeof setView === 'function') setView('boq');
      });
    }
  }
}

