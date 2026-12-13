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

  const alerts = [];
  const mainIn = Number(b.meta && b.meta.mainBreaker ? b.meta.mainBreaker.amps : 40) || 40;
  const panelIs3P = b.meta && b.meta.systemType === "3P";
  if (cfg.evEnabled) {
    if (evIs3P && !panelIs3P) {
      alerts.push({ level: "warn", msg: `עמדת EV ${cfg.evKw}kW הינה תלת-פאזית, אך הלוח הראשי מוגדר חד-פאזי (1P) — סנכרון ללוח ישדרג ל-3P.` });
    }
    if (!cfg.evDlm && (evBreakerAmps >= mainIn || evAmpsNom > mainIn * 0.65)) {
      alerts.push({ level: "warn", msg: `חיבור ראשי ${mainIn}A מול עמדת EV ${evBreakerAmps}A ללא DLM — מומלץ מאוד להפעיל מנהל עומסים דינמי (DLM) למניעת קפיצת ראשי.` });
    }
  }

  return { cfg, evIs3P, evAmpsNom, evBreakerAmps, evCableSec, evVd, chargeHours20to80, alerts };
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

    <rect x="705" y="${cy - 44}" width="145" height="88" rx="7" fill="#eff6ff" stroke="${accent}" stroke-width="1.8"/>
    <text x="777" y="${cy - 22}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${accent}">מא"ז ייעודי (MCB)</text>
    <text x="777" y="${cy - 2}" text-anchor="middle" font-size="11.5" font-weight="800" fill="${ink}">${c.evIs3P ? "3P" : "1P"} ${c.evBreakerAmps}A אופיין C</text>
    <text x="777" y="${cy + 18}" text-anchor="middle" font-size="9.5" fill="${muted}">כושר ניתוק 6kA / 10kA</text>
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
    <text x="${W - 40}" y="${H - 43}" text-anchor="end" font-size="11.5" font-weight="800" fill="${ink}">פרויקט: ${esc(state.meta.projectName || "פרויקט")} • עמדת EV ${cfg.evKw}kW • כבל ${c.evIs3P ? 5 : 3}×${c.evCableSec}mm² (${cfg.evLengthM}m) • מא"ז ${c.evBreakerAmps}A + פחת Type B</text>
    <text x="40" y="${H - 43}" text-anchor="start" font-size="10" font-family="monospace" fill="${muted}">${esc(state.meta.date || "")}</text>
  </svg>`;
}

function syncEvOnlyToMainPanel() {
  const calc = calculateEvPlan();
  const cfg = calc.cfg;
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
      ka: 6,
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
  return `EV ${cfg.evKw}kW (${calc.evIs3P ? "3P" : "1P"} ${calc.evBreakerAmps}A + Type B)`;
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
      <div class="font-bold font-mono ltr-num text-[var(--primary)]" style="font-size:16px;">${calc.evIs3P ? '3P' : '1P'} ${calc.evBreakerAmps}A + Type B</div>
      <div class="text-[10px] text-[var(--muted-foreground)]">פחת טורי 30mA Type B (זליגת DC)</div>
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
    <div>• <strong>ממסר פחת חובה:</strong> <strong class="font-mono ltr-num">RCD ${calc.evIs3P ? '4P' : '2P'} ${Math.max(40, calc.evBreakerAmps)}A / 30mA Type B</strong> (או Type A + זיהוי 6mA DC תקני)</div>
    <div>• <strong>כבל הזנה (${cfg.evLengthM}m ${cfg.evConductor}):</strong> <strong class="font-mono ltr-num">${calc.evIs3P ? 5 : 3}×${calc.evCableSec}mm²</strong> • מפל מתח <strong class="font-mono ltr-num ${calc.evVd.severity !== 'error' ? 'text-[var(--success)]' : 'text-[var(--error)]'}">${calc.evVd.duPct.toFixed(2)}%</strong> (סף תקן 5%)</div>
    <div>• <strong>ניהול עומסים:</strong> ${cfg.evDlm ? '✓ מנהל עומסים דינמי DLM (חיישן CT בלוח הראשי)' : 'ללא מנהל עומסים DLM'}</div>
  ` : `<div class="text-[var(--muted-foreground)]">תכנון עמדת EV כבוי כעת. סמן "עמדת EV פעילה בפרויקט" כדי לכלול אותה בסכמות ובלוח.</div>`;

  const evAlerts = calc.alerts;
  const evAlertsEl = document.getElementById('ev-alerts-box');
  if (evAlertsEl) {
    if (evAlerts.length === 0) {
      evAlertsEl.innerHTML = `<div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--success)] font-medium">✓ התכנון עומד בהנחיות מינהל החשמל לעמדות טעינה (חתך, מפל מתח, Type B ו-DLM).</div>`;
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
}
