// Azikr CAD — Tab: כמויות ומחיר (BOM, Priced BOQ Material+Labor+VAT, WhatsApp & Customer Quote PDF)
'use strict';


// =========================================================================
// STAGE 3: PRICED BOQ (MATERIAL + LABOR + VAT) & CUSTOMER QUOTE PDF ENGINE
// =========================================================================
const PRICING_STORAGE_KEY = 'antigravity_sld_pricing_v1';

function getBrandTierMeta(tierId) {
  const tiers = (typeof BRAND_TIERS !== 'undefined' && BRAND_TIERS) ? BRAND_TIERS : {
    chint: { id: 'chint', label: 'Chint / כלכלי', shortName: 'Chint', mult: 0.78, badge: '×0.78' },
    hager: { id: 'hager', label: 'Hager / תקני', shortName: 'Hager', mult: 1.00, badge: '×1.00' },
    abb:   { id: 'abb',   label: 'ABB / Schneider פרמיום', shortName: 'ABB/Schneider', mult: 1.28, badge: '×1.28' }
  };
  return (tierId && tiers[tierId]) ? tiers[tierId] : tiers.hager;
}

function loadContractorProfile() {
  const def = {
    businessName: '',
    licenseNo: '',
    phone: '',
    email: '',
    logoDataUrl: '',
    brandTier: 'hager',
    signatureDataUrl: '',
    defaultVat: 18,
    priceOverrides: {}
  };
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    const merged = {
      ...def,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
      priceOverrides: (parsed && parsed.priceOverrides && typeof parsed.priceOverrides === 'object') ? parsed.priceOverrides : {}
    };
    merged.brandTier = getBrandTierMeta(merged.brandTier).id;
    merged.signatureDataUrl = typeof merged.signatureDataUrl === 'string' ? merged.signatureDataUrl : '';
    return merged;
  } catch {
    return def;
  }
}

function saveContractorProfile(profile) {
  try {
    localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

function defaultWorkDescription(board) {
  const b = board || state;
  const sysTxt = b.meta.systemType === '3P'
    ? `תלת-פאזי 3×${b.meta.mainBreaker.amps}A`
    : `חד-פאזי 1×${b.meta.mainBreaker.amps}A`;
  const activeCircs = (b.circuits || []).filter(c => c.device !== 'Reserve').length;
  const pts = (b.floorPlans || []).reduce((s, fl) => s + (fl.points ? fl.points.length : 0), 0);
  const ptsTxt = pts > 0 ? `, כולל פריסת תשתיות והתקנת ${pts} נקודות חשמל ואביזרי קצה על פי תכנית החשמל המצורפת` : '';
  return `ביצוע עבודות חשמל עבור "${b.meta.projectName || 'פרויקט'}" — אספקה, הרכבה וחיווט ${b.meta.panelName || 'לוח חשמל ראשי'} (${sysTxt}, ${activeCircs} מעגלים)${ptsTxt}. כל העבודות והציוד יבוצעו בהתאם לתקנות חוק החשמל הישראלי וציוד בעל תו תקן.`;
}

function ensureProjectQuote(board) {
  const b = board || state;
  const prof = loadContractorProfile();
  const defTier = getBrandTierMeta(prof.brandTier).id;
  if (!b.quote || typeof b.quote !== 'object') {
    const yr = new Date().getFullYear();
    const randNum = 100 + Math.floor((Date.now() / 1000) % 899);
    b.quote = {
      quoteNumber: `Q-${yr}-${randNum}`,
      clientName: '',
      clientPhone: '',
      siteAddress: '',
      validDays: 30,
      brandTier: defTier,
      markupPct: 0,
      discountPct: 0,
      vatPct: typeof prof.defaultVat === 'number' ? prof.defaultVat : 18,
      showSplitToClient: false,
      workDescription: '',
      terms: 'תנאי תשלום: 30% מקדמה באישור ההצעה, 40% בגמר תשתיות/צנרת, 30% במסירה ובדיקה.\nאחריות: 12 חודשים על טיב העבודה והחומרים בהתאם לחוק החשמל.\nהערה: ההצעה אינה כוללת אגרות חברת החשמל (חח"י) אלא אם צוין אחרת.',
      customItems: []
    };
  }
  if (!Array.isArray(b.quote.customItems)) b.quote.customItems = [];
  if (typeof b.quote.vatPct !== 'number' || !isFinite(b.quote.vatPct)) b.quote.vatPct = 18;
  if (typeof b.quote.markupPct !== 'number' || !isFinite(b.quote.markupPct)) b.quote.markupPct = 0;
  else b.quote.markupPct = Math.max(0, Math.min(100, b.quote.markupPct));
  if (typeof b.quote.discountPct !== 'number' || !isFinite(b.quote.discountPct)) b.quote.discountPct = 0;
  if (typeof b.quote.validDays !== 'number' || !isFinite(b.quote.validDays)) b.quote.validDays = 30;
  const knownTiers = (typeof BRAND_TIERS !== 'undefined' && BRAND_TIERS) ? BRAND_TIERS : { chint: 1, hager: 1, abb: 1 };
  if (!b.quote.brandTier || !knownTiers[b.quote.brandTier]) b.quote.brandTier = defTier;
  return b.quote;
}

function formatILS(amount) {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  return '₪' + n.toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// Realistic Israeli 2025/2026 market default unit prices (ILS before VAT)
function getDefaultUnitPrices(key, group, spec) {
  const s = String(spec || '');
  if (group === 'panel') {
    if (key === 'panel||enclosure') {
      const m = s.match(/(\d+)\s*מקום/);
      const slots = m ? Number(m[1]) : 36;
      if (slots <= 24) return { mat: 185, lab: 420 };
      if (slots <= 36) return { mat: 270, lab: 580 };
      if (slots <= 48) return { mat: 360, lab: 740 };
      return { mat: 520, lab: 950 };
    }
    if (/Type B/i.test(s)) return { mat: 780, lab: 120 };
    if (/RCD|פחת/i.test(s)) return /4P/.test(s) ? { mat: 165, lab: 85 } : { mat: 130, lab: 75 };
    if (/SPD|נחשולים/i.test(s)) return { mat: 320, lab: 110 };
    if (/MCCB/i.test(s)) return { mat: 540, lab: 180 };
    if (/מפסק מחליף/i.test(s)) return { mat: 420, lab: 180 };
    if (/חוסר פאזה/i.test(s)) return { mat: 260, lab: 95 };
    if (/מונה|רב-מודד/i.test(s)) return { mat: 340, lab: 110 };
    if (/RCBO/i.test(s)) return { mat: 145, lab: 65 };
    if (/Contactor|מגען/i.test(s)) return { mat: 135, lab: 75 };
    if (/שעון שבת|טיימר/i.test(s)) return { mat: 125, lab: 65 };
    if (/פס צבירה מבודד/i.test(s)) {
      if (/4×15|4x15/i.test(s)) return { mat: 135, lab: 85 };
      if (/4×11|4x11/i.test(s)) return { mat: 105, lab: 75 };
      if (/2×7|2x7/i.test(s)) return { mat: 55, lab: 55 };
      return { mat: 75, lab: 65 };
    }
    if (/מכסי קצה|מהדקי הזנה/i.test(s)) return { mat: 18, lab: 15 };
    if (/פס גישור/i.test(s)) {
      if (/4P/i.test(s)) return { mat: 78, lab: 40 };
      if (/3P/i.test(s)) return { mat: 58, lab: 35 };
      return { mat: 28, lab: 25 };
    }
    if (/פס אפס|פס הארקה|מהדק/i.test(s)) return { mat: 22, lab: 25 };
    if (/עתודה|ספייר/i.test(s)) return { mat: 18, lab: 15 };
    if (/ראשי|Switch-Disconnector/i.test(key + ' ' + s)) return /3P|4P/.test(s) ? { mat: 145, lab: 95 } : { mat: 65, lab: 60 };
    if (/3P|4P/.test(s)) return { mat: 82, lab: 55 };
    if (/2P/.test(s)) return { mat: 52, lab: 45 };
    return { mat: 24, lab: 36 };
  }
  if (group === 'cable') {
    if (/5×16|5x16/.test(s)) return { mat: 46, lab: 16 };
    if (/5×10|5x10/.test(s)) return { mat: 34, lab: 14 };
    if (/5×6|5x6/.test(s)) return { mat: 24, lab: 11 };
    if (/5×4|5x4/.test(s)) return { mat: 17, lab: 9 };
    if (/5×2\.5|5x2\.5/.test(s)) return { mat: 11, lab: 7 };
    if (/3×6|3x6/.test(s)) return { mat: 15, lab: 9 };
    if (/3×4|3x4/.test(s)) return { mat: 10, lab: 7 };
    if (/3×2\.5|3x2\.5/.test(s)) return { mat: 5.5, lab: 5 };
    return { mat: 3.5, lab: 4 };
  }
  if (group === 'points') {
    const table = {
      'pt||light':      { mat: 45,  lab: 165 },
      'pt||switch':     { mat: 38,  lab: 95  },
      'pt||socket':     { mat: 42,  lab: 155 },
      'pt||socket2':    { mat: 58,  lab: 185 },
      'pt||power':      { mat: 68,  lab: 215 },
      'pt||ac':         { mat: 85,  lab: 260 },
      'pt||heavy':      { mat: 120, lab: 290 },
      'pt||ev':         { mat: 450, lab: 950 },
      'pt||comm':       { mat: 65,  lab: 165 },
      'pt||camera':     { mat: 180, lab: 240 },
      'pt||wifi':       { mat: 95,  lab: 185 },
      'pt||net_rack':   { mat: 380, lab: 450 },
      'pt||shutter':    { mat: 55,  lab: 165 }
    };
    return table[key] || { mat: 55, lab: 165 };
  }
  return { mat: 0, lab: 0 };
}

// Shared helper: compute exact per-RCD isolated Neutral bars (-XN0, -XN1, -XN2...) + 1 shared Earth bar (-XPE)
function buildPanelTerminalBarsSpec(targetBoard) {
  const b = targetBoard || state;
  const m = b.meta || {};
  const rcdGroups = b.rcdGroups || [];
  const circuits = b.circuits || [];
  const validRcdIds = new Set(rcdGroups.map(g => g.id));
  const activeCircs = circuits.filter(c => c.device !== 'Reserve');
  const directCircs = activeCircs.filter(c => c.device === 'RCBO' || !validRcdIds.has(c.rcdGroupId));
  const neutralBars = [];

  const effDbs = typeof getEffectiveDistBlocks === 'function'
    ? getEffectiveDistBlocks(b)
    : (Array.isArray(m.distBlocks) ? m.distBlocks : []);
  const hasMainDist = effDbs.some(db => !db.after || db.after === 'main' || !validRcdIds.has(db.after));

  const needMainN0 = rcdGroups.length === 0
    || directCircs.length > 0
    || (!hasMainDist && (rcdGroups.length >= 2 || Boolean(m.hasSpd) || Boolean(m.hasMeter)));

  if (needMainN0) {
    const feeders = rcdGroups.length + directCircs.length + (m.hasSpd ? 1 : 0) + (m.hasMeter ? 1 : 0) + 1;
    neutralBars.push({
      code: '-XN0',
      rcdCode: 'ראשי',
      label: '-XN0 • ראשי',
      role: 'main-n',
      circuits: feeders,
      terminals: Math.max(4, Math.min(14, feeders + 2))
    });
  }

  rcdGroups.forEach((g, idx) => {
    const grpCircs = activeCircs.filter(c => c.rcdGroupId === g.id && c.device !== 'RCBO').length;
    neutralBars.push({
      code: `-XN${idx + 1}`,
      rcdCode: `-F${idx + 1}`,
      label: `-XN${idx + 1} • F${idx + 1}`,
      role: 'rcd-n',
      rcdId: g.id,
      circuits: grpCircs,
      terminals: Math.max(4, Math.min(16, grpCircs + 2))
    });
  });

  const earthBar = {
    code: '-XPE',
    label: '-XPE • הארקה',
    terminals: Math.max(8, Math.min(20, activeCircs.length + 3))
  };

  return { neutralBars, earthBar };
}

function buildPricedBOQ(targetBoard, overrideBrandTier) {
  const b = targetBoard || state;
  const quote = ensureProjectQuote(b);
  const prof = loadContractorProfile();
  const overrides = prof.priceOverrides || {};
  const brandMeta = getBrandTierMeta(overrideBrandTier || quote.brandTier || prof.brandTier || 'hager');
  const brandTier = brandMeta.id;
  const brandMult = Number(brandMeta.mult) || 1;

  const prevState = state;
  const swapped = targetBoard && targetBoard !== state;
  if (swapped) state = targetBoard;
  let bom, fpBoq, allPts;
  try {
    bom = buildBOM();
    fpBoq = computeFloorPlanBOQ();
    allPts = getAllFloorPoints().map(e => e.pt);
  } finally {
    if (swapped) state = prevState;
  }

  // v201: Real-world Israeli store manufacturer SKU lookup (Hager / ABB / Chint)
  const getManufacturerPartSku = (tier, key, name) => {
    const s = String(name || '');
    const k = String(key || '');
    const t = tier === 'abb' ? 'abb' : (tier === 'chint' ? 'chint' : 'hager');
    if (k === 'panel||enclosure') {
      const mMatch = s.match(/(\d+)M/);
      const mods = mMatch ? parseInt(mMatch[1], 10) : 36;
      const isSurf = s.includes('על-הטיח');
      if (t === 'hager') return isSurf ? `Hager VS${mods}TD` : `Hager VA${mods}CN`;
      if (t === 'abb')   return isSurf ? `ABB 1SLM004101A${mods}` : `ABB 1SLM004100A${mods}`;
      return `Chint NX8-${mods}M`;
    }
    if (k === 'panel||neutral_bars') return t === 'hager' ? 'Hager KN10N' : (t === 'abb' ? 'ABB N-BAR-10' : 'Chint N-10');
    if (k === 'panel||earth_bar')    return t === 'hager' ? 'Hager KN14E' : (t === 'abb' ? 'ABB PE-BAR-14' : 'Chint PE-14');
    if (s.includes('בלוק חלוקה') || s.includes('פס צבירה')) {
      return t === 'hager' ? 'Hager KJ01C' : (t === 'abb' ? 'ABB DBL125-4' : 'Chint UKK-125A');
    }
    if (s.includes('פס גישור')) {
      return t === 'hager' ? 'Hager KDN363A' : (t === 'abb' ? 'ABB PS3/12' : 'Chint BB-3P-63');
    }
    if (s.includes('קונטקטור 4P')) return t === 'hager' ? 'Hager ESC440' : (t === 'abb' ? 'ABB ESB40-40N' : 'Chint NCH8-40/40');
    if (s.includes('קונטקטור 2P')) return t === 'hager' ? 'Hager ESC225' : (t === 'abb' ? 'ABB ESB25-20N' : 'Chint NCH8-25/20');
    if (s.includes('ריליי פיקוד')) return t === 'hager' ? 'Hager ERM116' : (t === 'abb' ? 'ABB CR-P230AC' : 'Chint NJR-16');
    if (s.includes('שעון שבת דיגיטלי')) return t === 'hager' ? 'Hager EG103E' : (t === 'abb' ? 'ABB D1-ASTRO' : 'Chint KG316T');
    if (s.includes('שעון שבת מכני')) return t === 'hager' ? 'Hager EH010' : (t === 'abb' ? 'ABB AT3e' : 'Chint NKG3-M');
    if (s.includes('ממסר צעד')) return t === 'hager' ? 'Hager EPN510' : (t === 'abb' ? 'ABB E290-16-10' : 'Chint NJB-16');
    if (s.includes('טיימר השהיה')) return t === 'hager' ? 'Hager EZN001' : (t === 'abb' ? 'ABB CT-MFD.12' : 'Chint JSZ3-A');
    if (s.includes('ספק כח 24V')) return t === 'hager' ? 'Hager TGA200' : (t === 'abb' ? 'ABB CP-D 24/2.5' : 'Chint NDR-60-24');
    if (s.includes('MCCB')) return t === 'hager' ? 'Hager HDA160Z' : (t === 'abb' ? 'ABB XT2N 160' : 'Chint NM8N-160');
    if (s.includes('אנלייזר רשת')) return t === 'hager' ? 'Hager EC360' : (t === 'abb' ? 'ABB M4M 20' : 'Chint DTSU666');
    if (s.includes('בקר בית חכם')) return t === 'hager' ? 'Hager TJA470' : (t === 'abb' ? 'ABB KNX-SA/S4' : 'Shelly Pro 4PM');
    if (s.includes('איזון עומסים')) return t === 'hager' ? 'Hager XEV304' : (t === 'abb' ? 'ABB B23-DLB' : 'Chint DDSU666-EV');
    if (s.includes('SPD') || s.includes('מגן ברקים')) return t === 'hager' ? 'Hager SPN440D' : (t === 'abb' ? 'ABB OVR T2 3N 40' : 'Chint NU6-II/40');
    if (s.includes('פחת') || s.includes('RCD')) {
      const aMatch = s.match(/(\d+)A/);
      const amps = aMatch ? aMatch[1] : '40';
      const is4P = s.includes('4P');
      if (t === 'hager') return is4P ? `Hager CDA4${amps}D` : `Hager CDA2${amps}D`;
      if (t === 'abb')   return is4P ? `ABB F204 A-${amps}/0.03` : `ABB F202 A-${amps}/0.03`;
      return `Chint NL1-63 ${is4P ? '4P' : '2P'} ${amps}A`;
    }
    if (s.includes('מא"ז') || s.includes('MCB') || s.includes('מפסק ראשי')) {
      const cMatch = s.match(/([BCDEKZ])(\d+)/) || s.match(/אופיין\s+([BCDEKZ])/);
      const curve = cMatch ? cMatch[1] : 'C';
      const amps = (cMatch && cMatch[2]) ? cMatch[2] : ((s.match(/(\d+)A/) || [])[1] || '16');
      const pMatch = s.match(/([1234])P(?:\+N)?/);
      const pNum = pMatch ? pMatch[1] : '1';
      if (t === 'hager') return `Hager M${curve}N${pNum}${amps.padStart(2, '0')}`;
      if (t === 'abb') {
        if (typeof resolveAbbMcbSpec === 'function') {
          const kaMatch = s.match(/(\d+(?:\.\d+)?)kA/i);
          const abb = resolveAbbMcbSpec({
            poles: pMatch ? pMatch[0] : '1P',
            amps: Number(amps) || 16,
            curve,
            ka: kaMatch ? Number(kaMatch[1]) : 6
          });
          return `ABB ${abb.typeCode} • ${abb.orderCode}`;
        }
        return `ABB S20${pNum}-${curve}${amps}`;
      }
      return `Chint NB1-63 ${pNum}P ${curve}${amps}`;
    }
    return '';
  };

  const items = [];
  const addRow = (key, group, groupLabel, name, unit, qty, customId, abbMeta) => {
    if (!qty || qty <= 0) return;
    const defP = getDefaultUnitPrices(key, group, name);
    const ov = overrides[key];
    const hasMatOverride = Boolean(ov && typeof ov.mat === 'number' && isFinite(ov.mat));
    const hasLabOverride = Boolean(ov && typeof ov.lab === 'number' && isFinite(ov.lab));
    const defaultMat = (group === 'panel') ? Math.round(defP.mat * brandMult) : defP.mat;
    const matUnit = hasMatOverride ? ov.mat : defaultMat;
    const labUnit = hasLabOverride ? ov.lab : defP.lab;
    const matTotal = qty * matUnit;
    const labTotal = qty * labUnit;
    let sku = '';
    if (group === 'panel' && !customId) {
      if (brandTier === 'abb' && abbMeta && abbMeta.orderCode) {
        sku = `ABB ${abbMeta.typeCode} • ${abbMeta.orderCode}`;
      } else {
        sku = getManufacturerPartSku(brandTier, key, name);
      }
    }
    const displayName = sku ? `${name} [${sku}]` : name;
    items.push({
      key,
      group,
      groupLabel,
      name: displayName,
      sku,
      abbMeta: abbMeta || null,
      unit,
      qty,
      matUnit,
      labUnit,
      matTotal,
      labTotal,
      rowTotal: matTotal + labTotal,
      isCustom: Boolean(customId),
      customId: customId || null
    });
  };

  // 1. Panel Enclosure + DIN Switchgear + Per-RCD Isolated Neutral Bars (-XN#) & Shared Earth Bar (-XPE)
  if (bom.rows.length > 0 && (b.circuits.length > 0 || b.rcdGroups.length > 0)) {
    const pCols = (typeof ui !== 'undefined' && Number(ui.panelCols)) ? Number(ui.panelCols) : 18;
    const autoRows = Math.max(1, Math.ceil((bom.totalDin * 1.25) / pCols));
    const pRows = (typeof ui !== 'undefined' && Number(ui.panelRows) > 0) ? Math.max(autoRows, Number(ui.panelRows)) : autoRows;
    const enc = typeof getEnclosureSpec === 'function' ? getEnclosureSpec(pCols, pRows, b.meta) : null;
    const encDesc = enc
      ? `ארון לוח חשמל תקני ${enc.mods}M (${enc.rows}×${enc.cols}) • ${enc.mountLabel} • ${enc.ip} • מידות ${enc.dimText} + פסי צבירה וחיווט פנימי`
      : `ארון לוח חשמל תקני ${Math.max(24, Math.ceil((bom.totalDin * 1.25) / 12) * 12)} מקום + פסי צבירה וחיווט פנימי`;
    addRow('panel||enclosure', 'panel', 'ציוד לוח', encDesc, 'יח׳', 1);
    const termSpec = buildPanelTerminalBarsSpec(b);
    const nCodes = termSpec.neutralBars.map(nb => nb.code).join(', ');
    addRow('panel||neutral_bars', 'panel', 'ציוד לוח', `פס אפסים מבודד DIN — נפרד לכל פחת (${nCodes})`, 'יח׳', termSpec.neutralBars.length);
    addRow('panel||earth_bar', 'panel', 'ציוד לוח', 'פס הארקה ראשי משותף DIN (-XPE)', 'יח׳', 1);
  }
  bom.rows.forEach(r => {
    const key = `panel||${r.category}||${r.spec}`;
    addRow(key, 'panel', 'ציוד לוח', `${r.category} — ${r.spec}`, 'יח׳', r.qty, null, r.abbMeta || null);
  });

  // 2. Cables (from Floor Plan BOQ if placed, else fallback to circuit lengthM!)
  if (fpBoq.cableRows.length > 0) {
    fpBoq.cableRows.forEach(c => {
      const key = `cable||${c.cableType}||${c.spec}`;
      addRow(key, 'cable', 'כבלים וצנרת', `כבל/מוליך ${c.cableType} ${c.spec}`, 'מ׳', c.meters);
    });
  } else {
    const fallbackCables = new Map();
    (b.circuits || []).forEach(c => {
      if (c.device === 'Reserve') return;
      const len = Math.max(5, Number(c.lengthM) || 16);
      const spec = `${c.cores || 3}×${c.crossSection || 2.5}mm²`;
      const cType = c.cableType || 'H07V-U';
      const k = `${cType}||${spec}`;
      if (!fallbackCables.has(k)) fallbackCables.set(k, { cType, spec, meters: 0 });
      fallbackCables.get(k).meters += Math.round(len * 1.1);
    });
    fallbackCables.forEach(v => {
      addRow(`cable||${v.cType}||${v.spec}`, 'cable', 'כבלים וצנרת', `כבל/מוליך ${v.cType} ${v.spec}`, 'מ׳', v.meters);
    });
  }

  // 3. Floor Plan Electrical Points (grouped cleanly for contractor quoting)
  const ptBuckets = [
    { key: 'pt||light',    label: 'נקודת מאור / ספוט / תאורת קיר',         syms: ['light', 'wall_light', 'spot', 'emergency'] },
    { key: 'pt||switch',   label: 'אביזר מפסק (יחיד / כפול / מחליף)',       syms: ['switch', 'switch2', 'switch_2way'] },
    { key: 'pt||socket',   label: 'נקודת שקע שירות רגיל (16A)',              syms: ['socket'] },
    { key: 'pt||socket2',  label: 'נקודת שקע שירות כפול (×2)',               syms: ['socket2'] },
    { key: 'pt||power',    label: 'נקודת שקע כוח / מוגן מים IP55',          syms: ['power', 'wp_socket'] },
    { key: 'pt||ac',       label: 'נקודת מיזוג אוויר (AC) ייעודית',          syms: ['ac'] },
    { key: 'pt||heavy',    label: 'נקודת כוח כבדה (דוד / כיריים / מנוע)',   syms: ['boiler', 'stove', 'motor', 'subpanel'] },
    { key: 'pt||ev',       label: 'התקנה וחיבור עמדת טעינה לרכב חשמלי (EV)', syms: ['ev'] },
    { key: 'pt||shutter',  label: 'נקודת תריס חשמלי + מפסק',                 syms: ['shutter'] },
    { key: 'pt||comm',     label: 'נקודת תקשורת / אינטרנט / TV / גלאי',      syms: ['comm', 'intercom', 'smoke'] },
    { key: 'pt||camera',   label: 'תשתית והתקנת מצלמת אבטחה (CCTV)',         syms: ['camera'] },
    { key: 'pt||wifi',     label: 'נקודת גישה Wi-Fi תקרתית (AP)',           syms: ['wifi'] },
    { key: 'pt||net_rack', label: 'התקנת ארון תקשורת / נתב מרכזי',          syms: ['net_rack'] }
  ];
  ptBuckets.forEach(bk => {
    const cnt = allPts.filter(p => bk.syms.includes(p.symbol)).length;
    if (cnt > 0) addRow(bk.key, 'points', 'נקודות ואביזרים', bk.label, 'נק׳', cnt);
  });

  // 4. Custom Extra Contractor Items
  quote.customItems.forEach(ci => {
    const qty = Math.max(1, Number(ci.qty) || 1);
    const matUnit = Math.max(0, Number(ci.matUnit) || 0);
    const labUnit = Math.max(0, Number(ci.labUnit) || 0);
    const matTotal = qty * matUnit;
    const labTotal = qty * labUnit;
    items.push({
      key: `custom||${ci.id}`,
      group: 'custom',
      groupLabel: 'עבודות נוספות',
      name: ci.name || 'סעיף מותאם',
      unit: ci.unit || 'קומפלט',
      qty,
      matUnit,
      labUnit,
      matTotal,
      labTotal,
      rowTotal: matTotal + labTotal,
      isCustom: true,
      customId: ci.id
    });
  });

  const materialSum = items.reduce((s, it) => s + it.matTotal, 0);
  const laborSum = items.reduce((s, it) => s + it.labTotal, 0);
  const baseSubtotal = materialSum + laborSum;
  const markupPct = Math.max(0, Math.min(100, Number(quote.markupPct) || 0));
  const markupAmount = baseSubtotal * (markupPct / 100);
  const subtotalBeforeDiscount = baseSubtotal + markupAmount;
  const discountPct = Math.max(0, Math.min(50, Number(quote.discountPct) || 0));
  const discountAmount = subtotalBeforeDiscount * (discountPct / 100);
  const netBeforeVat = Math.max(0, subtotalBeforeDiscount - discountAmount);
  const vatPct = Math.max(0, Math.min(30, Number(quote.vatPct) || 0));
  const vatAmount = netBeforeVat * (vatPct / 100);
  const grandTotal = netBeforeVat + vatAmount;

  return {
    items,
    brandTier,
    brandMeta,
    materialSum,
    laborSum,
    baseSubtotal,
    markupPct,
    markupAmount,
    subtotalBeforeDiscount,
    discountPct,
    discountAmount,
    netBeforeVat,
    vatPct,
    vatAmount,
    grandTotal,
    quote,
    profile: prof
  };
}

function buildWhatsAppQuoteText(targetBoard) {
  const b = targetBoard || state;
  const boq = buildPricedBOQ(b);
  const q = boq.quote;
  const p = boq.profile;
  const mf = 1 + (boq.markupPct / 100);
  const lines = [];
  lines.push(`⚡ *הצעת מחיר לעבודות חשמל — ${q.quoteNumber}*`);
  if (p.businessName) lines.push(`*${p.businessName}*${p.licenseNo ? ' (' + p.licenseNo + ')' : ''}`);
  if (q.clientName) lines.push(`לכבוד: ${q.clientName}`);
  lines.push(`פרויקט: ${b.meta.projectName || 'עבודות חשמל'}${q.siteAddress ? ' • ' + q.siteAddress : ''}`);
  lines.push(`ציוד לוח: ${boq.brandMeta.label}`);
  lines.push('━━━━━━━━━━━━━━━━━━');
  boq.items.forEach((it, idx) => {
    lines.push(`${idx + 1}. ${it.name} (${it.qty} ${it.unit}) — ${formatILS(it.rowTotal * mf)}`);
  });
  lines.push('━━━━━━━━━━━━━━━━━━');
  if (boq.discountPct > 0) {
    lines.push(`סכום ביניים: ${formatILS(boq.subtotalBeforeDiscount)}`);
    lines.push(`הנחה (${boq.discountPct}%): -${formatILS(boq.discountAmount)}`);
  }
  lines.push(`סה"כ לפני מע"מ: ${formatILS(boq.netBeforeVat)}`);
  lines.push(`מע"מ (${boq.vatPct}%): ${formatILS(boq.vatAmount)}`);
  lines.push(`💰 *סה"כ לתשלום כולל מע"מ: ${formatILS(boq.grandTotal)}*`);
  lines.push(`תוקף ההצעה: ${q.validDays} ימים.`);
  if (p.phone) lines.push(`לתיאום ואישור: ${p.phone}`);
  return lines.join('\n');
}

function generateQuotePrintHTML(targetBoard) {
  const b = targetBoard || state;
  const boq = buildPricedBOQ(b);
  const q = boq.quote;
  const p = boq.profile;
  const today = new Date().toLocaleDateString('he-IL');
  const workDesc = (q.workDescription && q.workDescription.trim()) ? q.workDescription.trim() : defaultWorkDescription(b);
  // v110: Client Quote Pack strictly hides internal/wholesale material vs. labor cost breakdown
  const splitCols = false;
  const mf = 1 + (boq.markupPct / 100);
  const hasSig = Boolean(p.signatureDataUrl);

  const rowsHtml = boq.items.length
    ? boq.items.map((it, idx) => {
        const dispMat = it.matUnit * mf;
        const dispLab = it.labUnit * mf;
        const dispRow = it.rowTotal * mf;
        return `
        <tr>
          <td style="text-align:center;font-family:monospace;color:#4b5563;">${idx + 1}</td>
          <td><span style="font-size:10px;color:#6b7280;">[${esc(it.groupLabel)}]</span> ${esc(it.name)}</td>
          <td style="text-align:center;font-family:monospace;font-weight:600;">${it.qty} ${esc(it.unit)}</td>
          ${splitCols
            ? `<td style="text-align:left;font-family:monospace;">${formatILS(dispMat)}</td><td style="text-align:left;font-family:monospace;">${formatILS(dispLab)}</td>`
            : `<td style="text-align:left;font-family:monospace;">${formatILS(dispMat + dispLab)}</td>`}
          <td style="text-align:left;font-family:monospace;font-weight:700;">${formatILS(dispRow)}</td>
        </tr>
      `;
      }).join('')
    : `<tr><td colspan="${splitCols ? 6 : 5}" style="text-align:center;padding:12px;color:#6b7280;">אין סעיפים לתמחור בפרויקט זה</td></tr>`;

  return `
    <div class="print-page" style="direction:rtl;font-family:'Heebo',system-ui,sans-serif;color:#111827;padding:4mm 2mm;">
      <!-- Header: Logo + Business Info + Quote Metadata -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #1d4ed8;padding-bottom:10px;margin-bottom:12px;gap:16px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${p.logoDataUrl ? `<img src="${p.logoDataUrl}" alt="Logo" style="max-height:58px;max-width:150px;object-fit:contain;" />` : ''}
          <div>
            <div style="font-size:19px;font-weight:800;color:#0f172a;line-height:1.2;">${esc(p.businessName || 'הצעת מחיר לעבודות חשמל')}</div>
            ${p.licenseNo ? `<div style="font-size:11px;color:#374151;margin-top:2px;">${esc(p.licenseNo)}</div>` : ''}
            <div style="font-size:11px;color:#4b5563;margin-top:2px;">
              ${[p.phone ? 'טל׳: ' + p.phone : '', p.email || ''].filter(Boolean).map(esc).join('  •  ')}
            </div>
          </div>
        </div>
        <div style="text-align:left;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px 12px;min-width:170px;">
          <div style="font-size:15px;font-weight:800;color:#1d4ed8;">הצעת מחיר</div>
          <div style="font-size:11px;margin-top:3px;font-family:monospace;">מס׳: <strong>${esc(q.quoteNumber)}</strong></div>
          <div style="font-size:11px;">תאריך: ${esc(today)}</div>
          <div style="font-size:11px;">תוקף: ${q.validDays} ימים</div>
        </div>
      </div>

      <!-- Client & Project Details -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;font-size:11.5px;">
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;background:#ffffff;">
          <div style="font-size:10px;color:#64748b;font-weight:700;margin-bottom:3px;">פרטי הלקוח</div>
          <div><strong>לכבוד:</strong> ${esc(q.clientName || 'לקוח יקר')}</div>
          ${q.clientPhone ? `<div><strong>טלפון:</strong> <span style="direction:ltr;unicode-bidi:embed;">${esc(q.clientPhone)}</span></div>` : ''}
          ${q.siteAddress ? `<div><strong>כתובת אתר:</strong> ${esc(q.siteAddress)}</div>` : ''}
        </div>
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;background:#ffffff;">
          <div style="font-size:10px;color:#64748b;font-weight:700;margin-bottom:3px;">פרטי הפרויקט</div>
          <div><strong>פרויקט:</strong> ${esc(b.meta.projectName || '—')}</div>
          <div><strong>לוח:</strong> ${esc(b.meta.panelName || '—')} (<span style="font-family:monospace;">${b.meta.systemType === '3P' ? '3×' : '1×'}${b.meta.mainBreaker.amps}A</span>)</div>
          <div><strong>ציוד לוח:</strong> ${esc(boq.brandMeta.label)}</div>
        </div>
      </div>

      <!-- Work Description -->
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-right:4px solid #1d4ed8;border-radius:6px;padding:8px 10px;margin-bottom:12px;font-size:11.5px;line-height:1.55;">
        <div style="font-weight:700;color:#0f172a;margin-bottom:3px;">תיאור העבודה והמפרט הטכני:</div>
        <div style="white-space:pre-line;">${esc(workDesc)}</div>
      </div>

      <!-- Itemized Pricing Table -->
      <table class="print-tbl" style="font-size:11px;">
        <thead>
          <tr>
            <th style="width:28px;text-align:center;">#</th>
            <th>תיאור סעיף / רכיב</th>
            <th style="width:74px;text-align:center;">כמות</th>
            ${splitCols
              ? '<th style="width:78px;text-align:left;">חומר ליח׳</th><th style="width:78px;text-align:left;">עבודה ליח׳</th>'
              : '<th style="width:88px;text-align:left;">מחיר ליח׳</th>'}
            <th style="width:94px;text-align:left;">סה"כ</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <!-- Financial Totals Box -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-top:14px;">
        <div style="flex:1;font-size:10.5px;color:#374151;line-height:1.6;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;background:#ffffff;">
          <div style="font-weight:700;color:#0f172a;margin-bottom:3px;">תנאי תשלום, הערות ואחריות:</div>
          <div style="white-space:pre-line;">${esc(q.terms || '')}</div>
        </div>
        <div style="min-width:240px;border:1.5px solid #1d4ed8;border-radius:8px;overflow:hidden;font-size:11.5px;">
          <div style="padding:6px 10px;display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;">
            <span>סה"כ חומרים ועבודה:</span>
            <strong style="font-family:monospace;">${formatILS(boq.subtotalBeforeDiscount)}</strong>
          </div>
          ${boq.discountPct > 0 ? `
          <div style="padding:6px 10px;display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;color:#15803d;">
            <span>הנחה (${boq.discountPct}%):</span>
            <strong style="font-family:monospace;">-${formatILS(boq.discountAmount)}</strong>
          </div>` : ''}
          <div style="padding:6px 10px;display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;">
            <span>סה"כ לפני מע"מ:</span>
            <strong style="font-family:monospace;">${formatILS(boq.netBeforeVat)}</strong>
          </div>
          <div style="padding:6px 10px;display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;">
            <span>מע"מ (${boq.vatPct}%):</span>
            <strong style="font-family:monospace;">${formatILS(boq.vatAmount)}</strong>
          </div>
          <div style="padding:8px 10px;display:flex;justify-content:space-between;background:#1d4ed8;color:#ffffff;font-size:13px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
            <strong>סה"כ לתשלום:</strong>
            <strong style="font-family:monospace;">${formatILS(boq.grandTotal)}</strong>
          </div>
        </div>
      </div>

      <!-- Dual Signature Block (Contractor + Client Approval) -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:26px;padding-top:12px;border-top:1px dashed #94a3b8;font-size:11px;align-items:end;">
        <div>
          <div style="font-weight:700;margin-bottom:${hasSig ? '6px' : '26px'};">חתימת קבלן החשמל / מגיש ההצעה:</div>
          ${hasSig ? `<img src="${p.signatureDataUrl}" alt="חתימת קבלן" style="max-height:48px;max-width:200px;object-fit:contain;display:block;margin-bottom:4px;" />` : ''}
          <div style="border-bottom:1px solid #475569;margin-bottom:4px;"></div>
          <div style="color:#475569;">${esc(p.businessName || 'שם החשמלאי')} • תאריך: ${esc(today)}</div>
        </div>
        <div>
          <div style="font-weight:700;margin-bottom:26px;">אישור וחתימת הלקוח לביצוע העבודה:</div>
          <div style="border-bottom:1px solid #475569;margin-bottom:4px;"></div>
          <div style="color:#475569;">שם: ${esc(q.clientName || '__________________')} • תאריך: ____/____/20__</div>
        </div>
      </div>
    </div>
  `;
}


// =========================================================================
// BILL OF MATERIALS (BOM) GENERATOR
// =========================================================================
function buildBOM() {
  const map = new Map();
  function addItem(category, spec, dinPerUnit, abbMeta) {
    const key = category + '||' + spec;
    if (!map.has(key)) map.set(key, { category, spec, qty: 0, dinPerUnit, abbMeta: abbMeta || null });
    map.get(key).qty += 1;
  }

  const mb = state.meta.mainBreaker;
  if (mb.type === 'Isolator') {
    addItem('מפסק מנתק ראשי', `Switch-Disconnector ${mb.poles} ${mb.amps}A`, polesToCount(mb.poles));
  } else {
    const mbAbb = (mb.type === 'MCB' && typeof resolveAbbMcbSpec === 'function')
      ? resolveAbbMcbSpec({ poles: mb.poles, amps: mb.amps, curve: mb.curve || 'C', ka: mb.ka || 10, abbSeries: mb.abbSeries || 'auto', isMain: true })
      : null;
    const mainCat = mb.type === 'MCCB' ? 'מאמ"ת ראשי (MCCB)' : (mbAbb && mbAbb.selective ? 'מפסק ראשי סלקטיבי (S750 DR)' : 'מא"ז ראשי (MCB)');
    const mbDin = mbAbb ? mbAbb.dinModules : polesToCount(mb.poles);
    const mbKa = mbAbb ? mbAbb.breakingKa : mb.ka;
    const mbCurve = mbAbb ? mbAbb.curve : (mb.curve || 'C');
    addItem(mainCat, `${mb.type} ${mb.poles} ${mb.amps}A ${mbCurve} (${mbKa}kA)`, mbDin, mbAbb);
  }

  if (state.meta.hasTransferSwitch) {
    const tsMods = state.meta.systemType === '3P' ? 4 : 2;
    addItem('מפסק מחליף', `מפסק מחליף רשת/גנרטור ${state.meta.transferSwitchSpec}`, tsMods);
  }
  if (state.meta.hasSpd) {
    const spdMods = state.meta.systemType === '3P' ? 4 : 2;
    addItem('הגנת נחשולים', `SPD ${state.meta.spdSpec}`, spdMods);
  }
  if (state.meta.hasPhaseRelay) {
    const prMods = state.meta.systemType === '3P' ? 2 : 1;
    addItem('הגנת מתח / פאזה', `ממסר חוסר פאזה ומתח ${state.meta.phaseRelaySpec}`, prMods);
  }
  if (state.meta.hasMeter) {
    addItem('מדידה', state.meta.systemType === '3P' ? 'רב-מודד / מונה תלת-פאזי DIN' : 'מונה חד-פאזי DIN', state.meta.systemType === '3P' ? 4 : 2);
  }

  if (state.meta.hasMainRcd) {
    const mr = getMainRcd();
    const mrAbb = typeof resolveAbbRcdSpec === 'function' ? resolveAbbRcdSpec(mr) : null;
    addItem('ממסר פחת ראשי', `RCD ${mr.poles} ${mr.amps}A / ${mr.ma}mA Type ${mr.type}`, polesToCount(mr.poles), mrAbb);
  }

  const effDbsBoq = typeof getEffectiveDistBlocks === 'function'
    ? getEffectiveDistBlocks(state)
    : (Array.isArray(state.meta.distBlocks) ? state.meta.distBlocks : []);
  if (effDbsBoq.length > 0) {
    effDbsBoq.forEach(db => {
      const spec = typeof getDistBlockSpec === 'function'
        ? getDistBlockSpec(db.model)
        : { poles: 4, ways: 7, amps: 125, mods: 4 };
      addItem('פס צבירה מבודד', `פס צבירה מבודד DIN ${spec.poles}×${spec.ways} (${spec.amps}A) — ${spec.mods} מודולים`, spec.mods);
    });
  }

  // v194/v241: Modular DIN-Rail Control & Automation Modules (ABB ESB..N / EN..N, Relay, Time Switch, Impulse, Timer, 24V PSU)
  const ctrlModsBoq = typeof getControlModules === 'function' ? getControlModules(state) : [];
  ctrlModsBoq.forEach(cm => {
    const spec = typeof getControlModuleSpec === 'function' ? getControlModuleSpec(cm.type) : null;
    if (!spec) return;
    if (spec.kind === 'contactor' && typeof resolveAbbContactorSpec === 'function') {
      const defAmps = parseInt(spec.rating, 10) || (spec.mods >= 3 ? 40 : 25);
      const kmAbb = resolveAbbContactorSpec({
        amps: Number(cm.amps) || defAmps,
        opMode: cm.opMode || 'ESB',
        contacts: cm.contacts || (spec.mods >= 3 ? '4NO' : '2NO'),
        coilV: cm.coilV || '230V AC/DC',
        auxBlock: cm.auxBlock || ''
      });
      const modeHeb = kmAbb.hasManualOverride ? 'ידני/אוטומטי' : 'אוטומטי שקט';
      addItem(
        'מגען (Contactor)',
        `ABB ${kmAbb.typeCode} (${kmAbb.amps}A ${kmAbb.contacts} ${kmAbb.coilV}, ${modeHeb})`,
        kmAbb.dinModules,
        { ...kmAbb, torqueNm: kmAbb.torqueMainNm }
      );
      if (kmAbb.auxSpec) {
        addItem(
          'אביזר מגען (מגע עזר)',
          `ABB ${kmAbb.auxSpec.type} (${kmAbb.auxSpec.name})`,
          kmAbb.auxSpec.mods,
          { typeCode: kmAbb.auxSpec.type, orderCode: kmAbb.auxSpec.orderCode, weightKg: kmAbb.auxSpec.weightKg, torqueNm: 0.9 }
        );
      }
      return;
    }
    const effSub = (cm.amps || cm.coilV ? `${cm.amps ? `${cm.amps}A ` : ''}${cm.coilV || spec.sub}` : spec.sub);
    addItem('מודול פיקוד ובקרה', `${spec.name} (${effSub}) — ${spec.mods} מודולים`, spec.mods);
  });

  // v165: Comb Busbar (פס גישור פינים / מזלג) strips (12M) + End Caps & Feed Terminals
  const combCfg = typeof getEffectiveCombBusbar === 'function' ? getEffectiveCombBusbar(state.meta) : { enabled: false };
  if (combCfg.enabled) {
    let totalCombMods = 0;
    let combRunsCount = 0;
    if (typeof buildPanelDinLayout === 'function') {
      const layout = buildPanelDinLayout();
      (layout.rows || []).forEach(row => {
        let runMods = 0;
        let lastEnd = -1;
        (row.items || []).forEach(it => {
          if (it.role === 'mcb') {
            if (lastEnd === -1 || it.startSlot === lastEnd) {
              runMods += it.width;
            } else {
              if (runMods >= 2) { totalCombMods += runMods; combRunsCount += 1; }
              runMods = it.width;
            }
            lastEnd = it.startSlot + it.width;
          } else {
            if (runMods >= 2) { totalCombMods += runMods; combRunsCount += 1; }
            runMods = 0;
            lastEnd = -1;
          }
        });
        if (runMods >= 2) { totalCombMods += runMods; combRunsCount += 1; }
      });
    } else {
      const mcbMods = state.circuits.filter(c => c.device === 'MCB').reduce((s, c) => s + polesToCount(c.poles), 0);
      if (mcbMods >= 2) { totalCombMods = mcbMods; combRunsCount = 1; }
    }
    if (totalCombMods >= 2) {
      const strips12M = Math.max(1, Math.ceil(totalCombMods / 12));
      for (let i = 0; i < strips12M; i++) {
        addItem('פס גישור (Comb Busbar)', `פס גישור ${combCfg.typeHeb} ${combCfg.poles}P ${combCfg.amps}A (מוט 12 מודולים)`, 0);
      }
      for (let j = 0; j < Math.max(1, combRunsCount); j++) {
        addItem('אביזרי פס גישור', `סט מכסי קצה (End Caps) + מהדקי הזנה לפס גישור ${combCfg.poles}P`, 0);
      }
    }
  }

  state.rcdGroups.forEach(g => {
    const gAbb = typeof resolveAbbRcdSpec === 'function' ? resolveAbbRcdSpec(g) : null;
    addItem('ממסר פחת', `RCD ${g.poles} ${g.amps}A / ${g.ma}mA Type ${g.type}`, polesToCount(g.poles), gAbb);
  });

  const validRcdIds = new Set(state.rcdGroups.map(g => g.id));
  let hasDirectCircuits = false;

  state.circuits.forEach(c => {
    if (!validRcdIds.has(c.rcdGroupId)) hasDirectCircuits = true;
    const cAbb = typeof resolveAbbMcbSpec === 'function'
      ? resolveAbbMcbSpec({ poles: c.poles, amps: c.amps, curve: c.curve || 'C', ka: c.ka || 6, abbSeries: c.abbSeries || 'auto' })
      : null;
    const pCount = cAbb ? cAbb.dinModules : polesToCount(c.poles);
    const mcbSpecTxt = cAbb
      ? `MCB ${cAbb.poles} ${c.amps}A אופיין ${cAbb.curve} (${cAbb.breakingKa}kA)`
      : `MCB ${c.poles} ${c.amps}A אופיין ${c.curve}`;
    const pushCircuitContactorBoq = () => {
      const is3pC = isThreePhasePoles(c.poles);
      if (typeof resolveAbbContactorSpec === 'function') {
        const kmAbb = resolveAbbContactorSpec({
          amps: Number(c.kmAmps) || Math.max(25, Number(c.amps) || 25),
          opMode: c.kmOpMode || 'ESB',
          contacts: c.kmContacts || (is3pC ? '4NO' : '2NO'),
          coilV: c.kmCoilV || '230V AC/DC',
          auxBlock: c.kmAux || ''
        });
        addItem(
          'מגען (Contactor)',
          `ABB ${kmAbb.typeCode} (${kmAbb.amps}A ${kmAbb.contacts} ${kmAbb.coilV})`,
          kmAbb.dinModules,
          { ...kmAbb, torqueNm: kmAbb.torqueMainNm }
        );
        if (kmAbb.auxSpec) {
          addItem(
            'אביזר מגען (מגע עזר)',
            `ABB ${kmAbb.auxSpec.type} (${kmAbb.auxSpec.name})`,
            kmAbb.auxSpec.mods,
            { typeCode: kmAbb.auxSpec.type, orderCode: kmAbb.auxSpec.orderCode, weightKg: kmAbb.auxSpec.weightKg, torqueNm: 0.9 }
          );
        }
      } else {
        const kmA = Number(c.kmAmps) || Math.max(20, c.amps);
        const kmCt = c.kmContacts ? ` ${c.kmContacts}` : '';
        const kmV = c.kmCoilV || '230V AC';
        addItem('מגען (Contactor)', `Contactor ${c.poles} ${kmA}A${kmCt} ${kmV}`, Math.max(1, polesToCount(c.poles)));
      }
    };
    if (c.device === 'MCB') {
      addItem('מא"ז (MCB)', mcbSpecTxt, pCount, cAbb);
    } else if (c.device === 'RCBO') {
      const rcboAbb = typeof resolveAbbRcboSpec === 'function' ? resolveAbbRcboSpec(c) : null;
      const rcboMa = (rcboAbb && rcboAbb.ma) || Number(c.rcdMa) || 30;
      const rcboType = (c.rcdType || 'A');
      addItem('מא"ז משולב פחת (RCBO)', `RCBO ${c.poles} ${c.amps}A ${c.curve || 'C'} / ${rcboMa}mA Type ${rcboType}`, rcboAbb ? rcboAbb.dinModules : Math.max(2, polesToCount(c.poles)), rcboAbb);
    } else if (c.device === 'MCCB') {
      addItem('מאמ"ת (MCCB)', `MCCB ${c.poles} ${c.amps}A`, Math.max(3, polesToCount(c.poles) + 1));
    } else if (c.device === 'Contactor') {
      addItem('מא"ז (MCB)', mcbSpecTxt, pCount, cAbb);
      pushCircuitContactorBoq();
    } else if (c.device === 'Timer') {
      addItem('מא"ז (MCB)', mcbSpecTxt, pCount, cAbb);
      addItem('שעון שבת / טיימר', 'שעון שבת מודולרי DIN 16A (עם רזרבת כוח)', 2);
    } else if (c.device === 'TimerContactor') {
      addItem('מא"ז (MCB)', mcbSpecTxt, pCount, cAbb);
      addItem('שעון שבת / טיימר', 'שעון שבת מודולרי DIN 16A (עם רזרבת כוח)', 2);
      pushCircuitContactorBoq();
    } else if (c.device === 'Reserve') {
      addItem('עתודה (ספייר)', `מקום / מא"ז עתודה ${c.poles} ${c.amps}A`, polesToCount(c.poles));
    }
    if (c.device !== 'Reserve' && c.device !== 'RCBO' && c.hasSeriesRcd) {
      const sr = getSeriesRcd(c);
      const srPoles = isThreePhasePoles(c.poles) ? '4P' : '2P';
      const srAbb = typeof resolveAbbRcdSpec === 'function' ? resolveAbbRcdSpec({ ...sr, poles: srPoles }) : null;
      addItem('ממסר פחת (מעגל בודד)', `RCD ${srPoles} ${sr.amps}A / ${sr.ma}mA Type ${sr.type}`, polesToCount(srPoles), srAbb);
    }
  });

  const rows = Array.from(map.values());
  const totalDin = rows.reduce((acc, r) => acc + r.qty * r.dinPerUnit, 0);
  const totalWeightKg = rows.reduce((acc, r) => acc + r.qty * ((r.abbMeta && r.abbMeta.weightKg) || 0), 0);
  return { rows, totalDin, totalWeightKg };
}


function selectBoqBrandTier(tierId) {
  const meta = getBrandTierMeta(tierId);
  ensureProjectQuote().brandTier = meta.id;
  const prof = loadContractorProfile();
  prof.brandTier = meta.id;
  saveContractorProfile(prof);
  if (typeof persistState === 'function') persistState();
  renderPricedBOQ();
  const qModal = document.getElementById('quote-modal');
  if (qModal && !qModal.classList.contains('hidden') && typeof renderQuoteModalSummary === 'function') {
    renderQuoteModalSummary();
  }
  if (typeof renderEvView === 'function') renderEvView();
}

function wireBoqProControls() {
  const tierBar = document.getElementById('boq-brand-tier-bar');
  if (tierBar && !tierBar.dataset.boqProBound) {
    tierBar.dataset.boqProBound = '1';
    tierBar.querySelectorAll('button[data-brand-tier]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tier = btn.getAttribute('data-brand-tier');
        if (!tier) return;
        selectBoqBrandTier(tier);
        const meta = getBrandTierMeta(tier);
        if (typeof showToast === 'function') showToast(`רמת ציוד לוח עודכנה ל-${meta.label}`);
      });
    });
  }

  const exportBtn = document.getElementById('btn-export-pricelist');
  if (exportBtn && !exportBtn.dataset.boqProBound) {
    exportBtn.dataset.boqProBound = '1';
    exportBtn.addEventListener('click', () => {
      const prof = loadContractorProfile();
      const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        businessName: prof.businessName || '',
        licenseNo: prof.licenseNo || '',
        phone: prof.phone || '',
        email: prof.email || '',
        brandTier: getBrandTierMeta(prof.brandTier).id,
        defaultVat: typeof prof.defaultVat === 'number' && isFinite(prof.defaultVat) ? prof.defaultVat : 18,
        priceOverrides: prof.priceOverrides || {}
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      if (typeof downloadBlob === 'function') {
        downloadBlob(blob, 'razcad-pricelist.json');
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'razcad-pricelist.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      if (typeof showToast === 'function') showToast('המחירון האישי יוצא לקובץ razcad-pricelist.json');
    });
  }

  const importBtn = document.getElementById('btn-import-pricelist');
  const importInp = document.getElementById('input-import-pricelist');
  if (importBtn && importInp && !importBtn.dataset.boqProBound) {
    importBtn.dataset.boqProBound = '1';
    importBtn.addEventListener('click', () => importInp.click());
  }
  if (importInp && !importInp.dataset.boqProBound) {
    importInp.dataset.boqProBound = '1';
    importInp.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Invalid JSON');
          }
          const hasKnownKey = ['priceOverrides', 'brandTier', 'defaultVat', 'businessName', 'licenseNo', 'phone', 'email'].some(k => k in parsed);
          if (!hasKnownKey) throw new Error('Unrecognized pricelist format');

          const prof = loadContractorProfile();
          if (typeof parsed.businessName === 'string') prof.businessName = parsed.businessName.trim();
          if (typeof parsed.licenseNo === 'string') prof.licenseNo = parsed.licenseNo.trim();
          if (typeof parsed.phone === 'string') prof.phone = parsed.phone.trim();
          if (typeof parsed.email === 'string') prof.email = parsed.email.trim();
          if (typeof parsed.defaultVat === 'number' && isFinite(parsed.defaultVat)) {
            prof.defaultVat = Math.max(0, Math.min(30, parsed.defaultVat));
          }
          if (typeof parsed.brandTier === 'string') {
            const validTier = getBrandTierMeta(parsed.brandTier).id;
            prof.brandTier = validTier;
            ensureProjectQuote().brandTier = validTier;
          }

          let mergedCount = 0;
          if (parsed.priceOverrides && typeof parsed.priceOverrides === 'object' && !Array.isArray(parsed.priceOverrides)) {
            const nextOverrides = { ...(prof.priceOverrides || {}) };
            Object.entries(parsed.priceOverrides).forEach(([k, v]) => {
              if (!v || typeof v !== 'object') return;
              const entry = { ...(nextOverrides[k] || {}) };
              let updated = false;
              if (typeof v.mat === 'number' && isFinite(v.mat) && v.mat >= 0) {
                entry.mat = v.mat;
                updated = true;
              }
              if (typeof v.lab === 'number' && isFinite(v.lab) && v.lab >= 0) {
                entry.lab = v.lab;
                updated = true;
              }
              if (updated) {
                nextOverrides[k] = entry;
                mergedCount += 1;
              }
            });
            prof.priceOverrides = nextOverrides;
          }

          saveContractorProfile(prof);
          if (typeof persistState === 'function') persistState();
          renderPricedBOQ();
          const qModal = document.getElementById('quote-modal');
          if (qModal && !qModal.classList.contains('hidden') && typeof renderQuoteModalSummary === 'function') {
            renderQuoteModalSummary();
          }
          if (typeof renderEvView === 'function') renderEvView();
          if (typeof showToast === 'function') {
            showToast(mergedCount > 0
              ? `המחירון האישי נטען בהצלחה (${mergedCount} מחירים מותאמים)`
              : 'הגדרות המחירון האישי נטענו בהצלחה');
          }
        } catch {
          if (typeof showToast === 'function') showToast('שגיאה בקריאת קובץ המחירון — ודא שזהו קובץ JSON תקין');
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });
  }
}

function setQuoteSigStatus(hasSig) {
  const statusEl = document.getElementById('quote-sig-status');
  if (!statusEl) return;
  if (hasSig) {
    statusEl.textContent = '✓ חתימה שמורה';
    statusEl.style.color = '#15803d';
    statusEl.style.background = 'rgba(22, 163, 74, 0.14)';
    statusEl.style.fontWeight = '600';
  } else {
    statusEl.textContent = 'ללא חתימה';
    statusEl.style.color = '';
    statusEl.style.background = '';
    statusEl.style.fontWeight = '';
  }
}

function initQuoteSignaturePad() {
  const canvas = document.getElementById('quote-sig-canvas');
  if (!canvas || canvas.dataset.sigBound) return;
  canvas.dataset.sigBound = '1';

  let drawing = false;
  let hasMoved = false;
  let activePointerId = null;

  const getCanvasPt = (e) => {
    const r = canvas.getBoundingClientRect();
    const rotated = document.documentElement.classList.contains('force-landscape-rot');
    if (rotated) {
      const localX = e.clientY - r.top;
      const localY = r.right - e.clientX;
      const dispW = r.height || canvas.width;
      const dispH = r.width || canvas.height;
      return {
        x: (localX / dispW) * canvas.width,
        y: (localY / dispH) * canvas.height
      };
    }
    const dispW = r.width || canvas.width;
    const dispH = r.height || canvas.height;
    return {
      x: ((e.clientX - r.left) / dispW) * canvas.width,
      y: ((e.clientY - r.top) / dispH) * canvas.height
    };
  };

  const applyInkStyle = (ctx) => {
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  // Prevent rotated modal touch-scroll from hijacking finger strokes on mobile portrait
  canvas.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  canvas.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    drawing = true;
    hasMoved = false;
    activePointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    applyInkStyle(ctx);
    const pt = getCanvasPt(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    applyInkStyle(ctx);
    const pt = getCanvasPt(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    hasMoved = true;
  });

  const endStroke = (e, isCancel) => {
    if (!drawing || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    const ctx = canvas.getContext('2d');
    if (ctx && !hasMoved && !isCancel) {
      applyInkStyle(ctx);
      const pt = getCanvasPt(e);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    drawing = false;
    activePointerId = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    if (!isCancel || hasMoved) {
      const prof = loadContractorProfile();
      prof.signatureDataUrl = canvas.toDataURL('image/png');
      saveContractorProfile(prof);
      setQuoteSigStatus(true);
    }
  };

  canvas.addEventListener('pointerup', (e) => endStroke(e, false));
  canvas.addEventListener('pointercancel', (e) => endStroke(e, true));

  const clearBtn = document.getElementById('btn-quote-sig-clear');
  if (clearBtn && !clearBtn.dataset.sigBound) {
    clearBtn.dataset.sigBound = '1';
    clearBtn.addEventListener('click', () => {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      const prof = loadContractorProfile();
      prof.signatureDataUrl = '';
      saveContractorProfile(prof);
      setQuoteSigStatus(false);
      if (typeof showToast === 'function') showToast('החתימה הדיגיטלית נוקתה');
    });
  }
}

function syncQuoteSignaturePad() {
  initQuoteSignaturePad();
  const canvas = document.getElementById('quote-sig-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  const prof = loadContractorProfile();
  if (prof.signatureDataUrl) {
    setQuoteSigStatus(true);
    const img = new Image();
    img.onload = () => {
      const c2 = canvas.getContext('2d');
      if (!c2) return;
      c2.clearRect(0, 0, canvas.width, canvas.height);
      c2.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = prof.signatureDataUrl;
  } else {
    setQuoteSigStatus(false);
  }
}

function renderPricedBOQ() {
  const summaryEl = document.getElementById('priced-boq-summary');
  const tbodyEl = document.getElementById('priced-boq-tbody');
  if (!summaryEl || !tbodyEl) return;

  wireBoqProControls();

  const boq = buildPricedBOQ();
  const q = boq.quote;

  const navBoqBadge = document.getElementById('nav-boq-badge');
  if (navBoqBadge) {
    if (boq.items.length > 0 && boq.grandTotal > 0) {
      navBoqBadge.textContent = formatILS(boq.grandTotal);
      navBoqBadge.classList.remove('hidden');
    } else {
      navBoqBadge.classList.add('hidden');
    }
  }

  const markupInp = document.getElementById('inp-boq-markup');
  const discInp = document.getElementById('inp-boq-discount');
  const vatInp = document.getElementById('inp-boq-vat');
  if (markupInp && document.activeElement !== markupInp) markupInp.value = String(boq.markupPct);
  if (discInp && document.activeElement !== discInp) discInp.value = String(boq.discountPct);
  if (vatInp && document.activeElement !== vatInp) vatInp.value = String(boq.vatPct);

  // Highlight active Equipment Brand Tier button
  const tierBar = document.getElementById('boq-brand-tier-bar');
  if (tierBar) {
    tierBar.querySelectorAll('button[data-brand-tier]').forEach(btn => {
      const isActive = btn.getAttribute('data-brand-tier') === boq.brandTier;
      btn.style.background = isActive ? 'var(--primary)' : 'var(--card)';
      btn.style.color = isActive ? 'var(--primary-foreground)' : 'var(--foreground)';
      btn.style.borderColor = isActive ? 'var(--primary)' : 'var(--border)';
      btn.style.fontWeight = isActive ? '700' : '500';
    });
  }

  // Live 3-brand total comparison strip (clickable pills)
  const compareEl = document.getElementById('boq-brand-compare');
  if (compareEl) {
    const compareTiers = [
      { id: 'chint', label: 'Chint', total: buildPricedBOQ(state, 'chint').grandTotal },
      { id: 'hager', label: 'Hager', total: buildPricedBOQ(state, 'hager').grandTotal },
      { id: 'abb',   label: 'ABB',   total: buildPricedBOQ(state, 'abb').grandTotal }
    ];
    compareEl.innerHTML = compareTiers.map(ct => {
      const isActive = ct.id === boq.brandTier;
      return `<button type="button" data-compare-tier="${ct.id}" class="px-2 py-0.5 rounded-md border transition-colors" style="background:${isActive ? 'var(--primary)' : 'var(--card)'};color:${isActive ? 'var(--primary-foreground)' : 'var(--foreground)'};border-color:${isActive ? 'var(--primary)' : 'var(--border)'};font-weight:${isActive ? '700' : '500'};cursor:pointer;">${ct.label}: ${formatILS(ct.total)}</button>`;
    }).join('<span style="color:var(--muted-foreground);">|</span>');
    compareEl.querySelectorAll('button[data-compare-tier]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tier = btn.getAttribute('data-compare-tier');
        if (!tier || tier === boq.brandTier) return;
        selectBoqBrandTier(tier);
        const meta = getBrandTierMeta(tier);
        if (typeof showToast === 'function') showToast(`רמת ציוד לוח עודכנה ל-${meta.label}`);
      });
    });
  }

  const totalSwWeightKg = boq.items.reduce((acc, it) => acc + ((it.abbMeta && it.abbMeta.weightKg) ? (it.abbMeta.weightKg * it.qty) : 0), 0);

  summaryEl.innerHTML = `
    <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">סה"כ חומרים</div>
      <div class="font-bold font-mono ltr-num" style="font-size:16px;">${formatILS(boq.materialSum)}</div>
    </div>
    <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">סה"כ עבודה</div>
      <div class="font-bold font-mono ltr-num" style="font-size:16px;">${formatILS(boq.laborSum)}</div>
    </div>
    ${boq.markupPct > 0 ? `
    <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">רווח קבלני (${boq.markupPct}%)</div>
      <div class="font-bold font-mono ltr-num" style="font-size:16px;color:var(--success);">+${formatILS(boq.markupAmount)}</div>
    </div>` : ''}
    <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">לפני מע"מ${boq.discountPct > 0 ? ` (אחרי ${boq.discountPct}% הנחה)` : ''}</div>
      <div class="font-bold font-mono ltr-num" style="font-size:16px;">${formatILS(boq.netBeforeVat)}</div>
    </div>
    ${totalSwWeightKg > 0 ? `
    <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)]">
      <div class="text-[10px] text-[var(--muted-foreground)]">משקל ציוד ABB + מומנט</div>
      <div class="font-bold font-mono ltr-num" style="font-size:15px;">${totalSwWeightKg.toFixed(2)} kg</div>
      <div class="text-[9.5px] text-[var(--muted-foreground)] font-mono ltr-num">S200: 2.8Nm • SN: 1.2Nm</div>
    </div>` : ''}
    <div class="p-3 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)]">
      <div class="text-[10px]" style="opacity:0.9;">סה"כ לתשלום כולל מע"מ (${boq.vatPct}%)</div>
      <div class="font-bold font-mono ltr-num" style="font-size:16px;">${formatILS(boq.grandTotal)}</div>
    </div>
  `;

  if (boq.items.length === 0) {
    tbodyEl.innerHTML = `<tr><td colspan="7" class="py-2 text-center text-[var(--muted-foreground)]" style="padding-top:12px;padding-bottom:12px;">הוסף מעגלים בלוח או נקודות בתכנית הבית כדי לקבל תמחור אוטומטי מלא</td></tr>`;
    return;
  }

  tbodyEl.innerHTML = boq.items.map(it => {
    const am = it.abbMeta;
    const abbSubLine = am
      ? `<div class="text-[10px] text-[var(--muted-foreground)] font-mono ltr-num mt-0.5">ABB ${esc(am.typeCode)} • מק״ט ${esc(am.orderCode)} • ${am.torqueNm} Nm • ${(am.weightKg * it.qty).toFixed(2)} kg • מהדק ≤${am.maxWireSolidMm2}mm²</div>`
      : '';
    return `
    <tr class="hover:bg-[var(--secondary)]/40">
      <td class="py-2 px-2.5 text-[var(--muted-foreground)] whitespace-nowrap">${esc(it.groupLabel)}</td>
      <td class="py-2 px-2.5 font-medium">
        ${it.isCustom
          ? `<input type="text" data-qcustom-name="${esc(it.customId)}" value="${esc(it.name)}" class="w-full px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] text-xs" />`
          : `<div>${esc(it.name)}</div>${abbSubLine}`}
      </td>
      <td class="py-2 px-2 font-mono ltr-num whitespace-nowrap">
        ${it.isCustom
          ? `<input type="number" min="1" step="1" data-qcustom-qty="${esc(it.customId)}" value="${it.qty}" class="px-1.5 py-1 rounded bg-[var(--background)] border border-[var(--border)] text-xs ltr-num" style="width:54px;" /> <span class="text-[10px] text-[var(--muted-foreground)]">${esc(it.unit)}</span>`
          : `<strong>${it.qty}</strong> <span class="text-[10px] text-[var(--muted-foreground)]">${esc(it.unit)}</span>`}
      </td>
      <td class="py-2 px-2">
        <input type="number" min="0" step="1" data-price-key="${esc(it.key)}" data-price-field="mat" data-custom-id="${esc(it.customId || '')}" value="${it.matUnit}" class="px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] text-xs font-mono ltr-num" style="width:74px;" />
      </td>
      <td class="py-2 px-2">
        <input type="number" min="0" step="1" data-price-key="${esc(it.key)}" data-price-field="lab" data-custom-id="${esc(it.customId || '')}" value="${it.labUnit}" class="px-2 py-1 rounded bg-[var(--background)] border border-[var(--border)] text-xs font-mono ltr-num" style="width:74px;" />
      </td>
      <td class="py-2 px-2.5 font-mono font-bold ltr-num whitespace-nowrap">${formatILS(it.rowTotal)}</td>
      <td class="py-2 px-2 text-center">
        ${it.isCustom
          ? `<button type="button" data-del-qcustom="${esc(it.customId)}" title="מחק סעיף" class="px-1.5 py-0.5 rounded text-[var(--error)] hover:bg-[var(--secondary)] font-bold">✕</button>`
          : ''}
      </td>
    </tr>
  `;
  }).join('');

  tbodyEl.querySelectorAll('input[data-price-key]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const val = Math.max(0, Number(e.target.value) || 0);
      const key = inp.getAttribute('data-price-key');
      const field = inp.getAttribute('data-price-field');
      const customId = inp.getAttribute('data-custom-id');
      if (customId) {
        commitChange(() => {
          const ci = ensureProjectQuote().customItems.find(x => x.id === customId);
          if (ci) {
            if (field === 'mat') ci.matUnit = val;
            else ci.labUnit = val;
          }
        });
      } else {
        const prof = loadContractorProfile();
        const cur = prof.priceOverrides[key] || {};
        if (field === 'mat') cur.mat = val;
        else cur.lab = val;
        prof.priceOverrides[key] = cur;
        saveContractorProfile(prof);
        renderPricedBOQ();
        if (!document.getElementById('quote-modal').classList.contains('hidden')) renderQuoteModalSummary();
      }
    });
  });

  tbodyEl.querySelectorAll('input[data-qcustom-name]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const cid = inp.getAttribute('data-qcustom-name');
      commitChange(() => {
        const ci = ensureProjectQuote().customItems.find(x => x.id === cid);
        if (ci) ci.name = e.target.value;
      });
    });
  });

  tbodyEl.querySelectorAll('input[data-qcustom-qty]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const cid = inp.getAttribute('data-qcustom-qty');
      const qty = Math.max(1, Number(e.target.value) || 1);
      commitChange(() => {
        const ci = ensureProjectQuote().customItems.find(x => x.id === cid);
        if (ci) ci.qty = qty;
      });
    });
  });

  tbodyEl.querySelectorAll('button[data-del-qcustom]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.getAttribute('data-del-qcustom');
      commitChange(() => {
        const qObj = ensureProjectQuote();
        qObj.customItems = qObj.customItems.filter(x => x.id !== cid);
      });
      showToast('הסעיף הוסר מכתב הכמויות');
    });
  });
}

