// Azikr CAD — Tab: שרטוט SLD (IEC 60617/81346/61082 Single-Line Diagram Renderer & Pan/Zoom)
'use strict';


// =========================================================================
// SVG SINGLE-LINE DIAGRAM RENDERER (IEC 60617 / ISRAELI STANDARD)
// =========================================================================
function esc(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function wrapHebrew(text, maxChars) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) {
    return [lines[0], lines.slice(1).join(' ').slice(0, maxChars - 1) + '…'];
  }
  return lines;
}

function phaseColorVar(phase, is3p) {
  if (is3p || phase === '3~') return 'var(--cad-3p)';
  if (phase === 'L1') return 'var(--cad-l1)';
  if (phase === 'L2') return 'var(--cad-l2)';
  return 'var(--cad-l3)';
}

function renderLoadSymbol(icon, cx, y) {
  const ink = 'var(--cad-ink)';
  const bg = 'var(--cad-bg)';
  switch (icon) {
    case 'lighting':
      return `
        <circle cx="${cx}" cy="${y + 16}" r="13" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <line x1="${cx - 9}" y1="${y + 7}" x2="${cx + 9}" y2="${y + 25}" stroke="${ink}" stroke-width="1.5"/>
        <line x1="${cx + 9}" y1="${y + 7}" x2="${cx - 9}" y2="${y + 25}" stroke="${ink}" stroke-width="1.5"/>
      `;
    case 'socket':
      return `
        <path d="M ${cx - 12} ${y + 18} A 12 12 0 0 1 ${cx + 12} ${y + 18}" fill="none" stroke="${ink}" stroke-width="1.7"/>
        <line x1="${cx}" y1="${y + 6}" x2="${cx}" y2="${y}" stroke="${ink}" stroke-width="1.6"/>
        <line x1="${cx - 8}" y1="${y + 18}" x2="${cx + 8}" y2="${y + 18}" stroke="${ink}" stroke-width="1.4"/>
        <line x1="${cx}" y1="${y + 18}" x2="${cx}" y2="${y + 27}" stroke="${ink}" stroke-width="1.4"/>
      `;
    case 'ac': {
      // IEC graphical cooling / air-conditioning symbol (6-point snowflake star in enclosure)
      const cy = y + 16;
      return `
        <rect x="${cx - 14}" y="${y + 3}" width="28" height="26" rx="2" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <g stroke="${ink}" stroke-width="1.45" stroke-linecap="round" fill="none">
          <line x1="${cx}" y1="${cy - 8.5}" x2="${cx}" y2="${cy + 8.5}"/>
          <line x1="${cx - 7.4}" y1="${cy - 4.25}" x2="${cx + 7.4}" y2="${cy + 4.25}"/>
          <line x1="${cx - 7.4}" y1="${cy + 4.25}" x2="${cx + 7.4}" y2="${cy - 4.25}"/>
          <path d="M ${cx - 2.3} ${cy - 6.3} L ${cx} ${cy - 4.4} L ${cx + 2.3} ${cy - 6.3}"/>
          <path d="M ${cx - 2.3} ${cy + 6.3} L ${cx} ${cy + 4.4} L ${cx + 2.3} ${cy + 6.3}"/>
          <path d="M ${cx - 6.4} ${cy - 1.3} L ${cx - 4.1} ${cy - 2.4} L ${cx - 4.6} ${cy - 5}"/>
          <path d="M ${cx + 6.4} ${cy + 1.3} L ${cx + 4.1} ${cy + 2.4} L ${cx + 4.6} ${cy + 5}"/>
          <path d="M ${cx - 6.4} ${cy + 1.3} L ${cx - 4.1} ${cy + 2.4} L ${cx - 4.6} ${cy + 5}"/>
          <path d="M ${cx + 6.4} ${cy - 1.3} L ${cx + 4.1} ${cy - 2.4} L ${cx + 4.6} ${cy - 5}"/>
        </g>
      `;
    }
    case 'boiler':
      return `
        <rect x="${cx - 13}" y="${y + 3}" width="26" height="26" rx="5" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <path d="M ${cx - 7} ${y + 21} l 3 -7 l 4 7 l 4 -7 l 3 7" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      `;
    case 'stove':
      return `
        <rect x="${cx - 14}" y="${y + 4}" width="28" height="24" rx="2" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <circle cx="${cx - 6}" cy="${y + 11}" r="3.2" fill="none" stroke="${ink}" stroke-width="1.3"/>
        <circle cx="${cx + 6}" cy="${y + 11}" r="3.2" fill="none" stroke="${ink}" stroke-width="1.3"/>
        <circle cx="${cx - 6}" cy="${y + 21}" r="3.2" fill="none" stroke="${ink}" stroke-width="1.3"/>
        <circle cx="${cx + 6}" cy="${y + 21}" r="3.2" fill="none" stroke="${ink}" stroke-width="1.3"/>
      `;
    case 'ev':
      return `
        <rect x="${cx - 16}" y="${y + 4}" width="32" height="23" rx="3" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <text x="${cx}" y="${y + 20}" text-anchor="middle" font-size="12" font-weight="700" fill="${ink}">EV</text>
      `;
    case 'motor':
      return `
        <circle cx="${cx}" cy="${y + 16}" r="14" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <text x="${cx}" y="${y + 20}" text-anchor="middle" font-size="12" font-weight="700" fill="${ink}">M</text>
      `;
    case 'shutter':
      return `
        <rect x="${cx - 14}" y="${y + 4}" width="28" height="24" rx="2" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>
        <path d="M ${cx - 4} ${y + 12} L ${cx - 4} ${y + 22} M ${cx - 7} ${y + 15} L ${cx - 4} ${y + 11} L ${cx - 1} ${y + 15}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M ${cx + 4} ${y + 10} L ${cx + 4} ${y + 20} M ${cx + 1} ${y + 17} L ${cx + 4} ${y + 21} L ${cx + 7} ${y + 17}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'comm':
      return `
        <polygon points="${cx},${y + 5} ${cx - 13},${y + 25} ${cx + 13},${y + 25}" fill="${bg}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="${cx}" cy="${y + 19}" r="2.2" fill="${ink}"/>
      `;
    case 'subpanel':
      return `
        <rect x="${cx - 17}" y="${y + 5}" width="34" height="20" fill="${bg}" stroke="${ink}" stroke-width="1.7"/>
        <polygon points="${cx - 17},${y + 25} ${cx + 17},${y + 5} ${cx + 17},${y + 25}" fill="${ink}" opacity="0.85"/>
      `;
    default:
      return `
        <polygon points="${cx - 6},${y + 10} ${cx + 6},${y + 10} ${cx},${y + 23}" fill="${ink}"/>
      `;
  }
}

function renderPoleSlashes(cx, y, poles) {
  const count = polesToCount(poles);
  const ink = 'var(--cad-ink)';
  let out = '';
  const spacing = 4.5;
  const startY = y - ((count - 1) * spacing) / 2;
  for (let i = 0; i < count; i++) {
    const sy = startY + i * spacing;
    out += `<line x1="${cx - 6}" y1="${sy + 3}" x2="${cx + 6}" y2="${sy - 3}" stroke="${ink}" stroke-width="1.3"/>`;
  }
  return out;
}

function renderBreakerSymbol(cx, yTop, device, poles) {
  // Vertical span: yTop to yTop + 58
  const ink = device === 'Reserve' ? 'var(--cad-muted)' : 'var(--cad-ink)';
  const bg = 'var(--cad-bg)';
  const dash = device === 'Reserve' ? 'stroke-dasharray="3,2"' : '';
  let s = '';
  // Top lead
  s += `<line x1="${cx}" y1="${yTop}" x2="${cx}" y2="${yTop + 10}" stroke="${ink}" stroke-width="1.8" ${dash}/>`;
  // Pole slashes above breaker
  s += renderPoleSlashes(cx, yTop + 4, poles);

  if (device === 'Isolator') {
    // IEC 60617 Switch-Disconnector (מפסק מנתק): horizontal bar + open circle at top contact, no trip actuator
    s += `<line x1="${cx - 6}" y1="${yTop + 10}" x2="${cx + 6}" y2="${yTop + 10}" stroke="${ink}" stroke-width="1.8"/>`;
    s += `<circle cx="${cx}" cy="${yTop + 10}" r="2.6" fill="${bg}" stroke="${ink}" stroke-width="1.4"/>`;
    s += `<line x1="${cx - 11}" y1="${yTop + 12}" x2="${cx}" y2="${yTop + 37}" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>`;
    s += `<circle cx="${cx}" cy="${yTop + 37}" r="2.2" fill="${ink}"/>`;
    s += `<line x1="${cx}" y1="${yTop + 37}" x2="${cx}" y2="${yTop + 58}" stroke="${ink}" stroke-width="1.8"/>`;
    return s;
  }

  // IEC circuit breaker cross at top contact
  s += `<line x1="${cx - 4}" y1="${yTop + 6}" x2="${cx + 4}" y2="${yTop + 14}" stroke="${ink}" stroke-width="1.6"/>`;
  s += `<line x1="${cx + 4}" y1="${yTop + 6}" x2="${cx - 4}" y2="${yTop + 14}" stroke="${ink}" stroke-width="1.6"/>`;
  // Switch blade opening left
  s += `<line x1="${cx - 11}" y1="${yTop + 11}" x2="${cx}" y2="${yTop + 37}" stroke="${ink}" stroke-width="1.9" stroke-linecap="round" ${dash}/>`;
  // Bottom contact dot
  s += `<circle cx="${cx}" cy="${yTop + 37}" r="2.2" fill="${ink}"/>`;

  // Thermal-magnetic actuator indicator on left of blade
  s += `<path d="M ${cx - 13} ${yTop + 21} h -5 v 6 h 5" fill="none" stroke="${ink}" stroke-width="1.2"/>`;
  s += `<line x1="${cx - 13}" y1="${yTop + 24}" x2="${cx - 6}" y2="${yTop + 24}" stroke="${ink}" stroke-width="1" stroke-dasharray="2,2"/>`;

  if (device === 'MCCB') {
    s += `<rect x="${cx - 21}" y="${yTop + 18}" width="7" height="12" fill="${bg}" stroke="${ink}" stroke-width="1.4"/>`;
  }

  // Bottom lead (drawn before inline overlays like KM / Timer so their white fill stays clean)
  s += `<line x1="${cx}" y1="${yTop + 37}" x2="${cx}" y2="${yTop + 58}" stroke="${ink}" stroke-width="1.8" ${dash}/>`;

  if (device === 'RCBO') {
    s += `<ellipse cx="${cx}" cy="${yTop + 47}" rx="8" ry="4" fill="none" stroke="var(--cad-rcd-stroke)" stroke-width="1.6"/>`;
    s += `<line x1="${cx - 8}" y1="${yTop + 47}" x2="${cx - 15}" y2="${yTop + 47}" stroke="var(--cad-rcd-stroke)" stroke-width="1.2" stroke-dasharray="2,2"/>`;
    s += `<line x1="${cx - 15}" y1="${yTop + 47}" x2="${cx - 15}" y2="${yTop + 28}" stroke="var(--cad-rcd-stroke)" stroke-width="1.2" stroke-dasharray="2,2"/>`;
  }

  if (device === 'Contactor') {
    s += `<rect x="${cx - 9}" y="${yTop + 42}" width="18" height="12" rx="1.5" fill="${bg}" stroke="${ink}" stroke-width="1.3"/>`;
    s += `<text x="${cx}" y="${yTop + 51}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${ink}">KM</text>`;
  }

  if (device === 'Timer') {
    // IEC Time Switch (שעון שבת): clock face circle with hands inline below breaker
    const ty = yTop + 48;
    s += `<circle cx="${cx}" cy="${ty}" r="7.5" fill="${bg}" stroke="${ink}" stroke-width="1.4"/>`;
    s += `<polyline points="${cx},${ty - 4.5} ${cx},${ty} ${cx + 3.5},${ty + 1.5}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  if (device === 'TimerContactor') {
    // Timer clock driving Contactor KM
    const ty = yTop + 48;
    s += `<circle cx="${cx - 17}" cy="${ty}" r="6.5" fill="${bg}" stroke="${ink}" stroke-width="1.3"/>`;
    s += `<polyline points="${cx - 17},${ty - 3.8} ${cx - 17},${ty} ${cx - 14},${ty + 1.2}" fill="none" stroke="${ink}" stroke-width="1.2" stroke-linecap="round"/>`;
    s += `<line x1="${cx - 10.5}" y1="${ty}" x2="${cx - 9}" y2="${ty}" stroke="${ink}" stroke-width="1.2"/>`;
    s += `<rect x="${cx - 9}" y="${yTop + 42}" width="18" height="12" rx="1.5" fill="${bg}" stroke="${ink}" stroke-width="1.3"/>`;
    s += `<text x="${cx}" y="${yTop + 51}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${ink}">KM</text>`;
  }

  return s;
}

function renderRcdSymbol(cx, yTop) {
  // Vertical span: yTop to yTop + 52
  const ink = 'var(--cad-ink)';
  const accent = 'var(--cad-rcd-stroke)';
  return `
    <line x1="${cx}" y1="${yTop}" x2="${cx}" y2="${yTop + 10}" stroke="${ink}" stroke-width="2"/>
    <circle cx="${cx}" cy="${yTop + 10}" r="2.3" fill="${ink}"/>
    <line x1="${cx - 11}" y1="${yTop + 11}" x2="${cx}" y2="${yTop + 34}" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${yTop + 34}" r="2.3" fill="${ink}"/>
    <line x1="${cx}" y1="${yTop + 34}" x2="${cx}" y2="${yTop + 54}" stroke="${ink}" stroke-width="2"/>
    <ellipse cx="${cx}" cy="${yTop + 44}" rx="10" ry="4.5" fill="none" stroke="${accent}" stroke-width="1.8"/>
    <path d="M ${cx - 10} ${yTop + 44} H ${cx - 18} V ${yTop + 22} H ${cx - 6}" fill="none" stroke="${accent}" stroke-width="1.3" stroke-dasharray="3,2"/>
  `;
}

const SLD_MAX_SLOTS_PER_SHEET = 8;

function buildSLDSheets() {
  const groupOrder = [];
  const validRcdIds = new Set(state.rcdGroups.map(g => g.id));

  state.rcdGroups.forEach((g, idx) => {
    const list = state.circuits
      .map((c, origIdx) => ({ c, origIdx }))
      .filter(item => item.c.rcdGroupId === g.id && item.c.device !== 'RCBO');
    groupOrder.push({ kind: 'rcd', group: g, rcdIndex: idx + 1, items: list });
  });

  const directItems = state.circuits
    .map((c, origIdx) => ({ c, origIdx }))
    .filter(item => item.c.device === 'RCBO' || !validRcdIds.has(item.c.rcdGroupId));
  if (directItems.length > 0) {
    groupOrder.push({ kind: 'direct', group: null, rcdIndex: 0, items: directItems });
  }

  // Split any single oversized group (> SLD_MAX_SLOTS_PER_SHEET) into clean chunks
  const chunkedGroups = [];
  groupOrder.forEach(entry => {
    if (entry.items.length <= SLD_MAX_SLOTS_PER_SHEET) {
      chunkedGroups.push({ ...entry, isContinued: false });
    } else {
      for (let i = 0; i < entry.items.length; i += SLD_MAX_SLOTS_PER_SHEET) {
        chunkedGroups.push({
          ...entry,
          items: entry.items.slice(i, i + SLD_MAX_SLOTS_PER_SHEET),
          isContinued: i > 0
        });
      }
    }
  });

  if (chunkedGroups.length === 0) {
    return [{ sheetIdx: 0, totalSheets: 1, groups: [], circuitCount: 0, firstNum: 0, lastNum: 0 }];
  }

  const sheets = [];
  let curGroups = [];
  let curSlots = 0;

  chunkedGroups.forEach(entry => {
    const need = Math.max(1, entry.items.length);
    if (curGroups.length > 0 && (curSlots + need) > SLD_MAX_SLOTS_PER_SHEET) {
      sheets.push({ groups: curGroups });
      curGroups = [];
      curSlots = 0;
    }
    curGroups.push(entry);
    curSlots += need;
  });
  if (curGroups.length > 0) sheets.push({ groups: curGroups });

  const totalSheets = sheets.length;
  return sheets.map((sh, idx) => {
    const nums = [];
    sh.groups.forEach(g => g.items.forEach(it => nums.push(it.origIdx + 1)));
    return {
      sheetIdx: idx,
      totalSheets,
      groups: sh.groups,
      circuitCount: nums.length,
      firstNum: nums.length ? Math.min(...nums) : 0,
      lastNum: nums.length ? Math.max(...nums) : 0
    };
  });
}

function setSldSheet(idx) {
  const sheets = buildSLDSheets();
  const next = Math.max(0, Math.min(sheets.length - 1, Number(idx) || 0));
  ui.sldSheet = next;
  if (typeof refreshSldForViewport === 'function') {
    refreshSldForViewport();
  } else if (typeof renderAll === 'function') {
    renderAll();
  }
}

function renderSldSheetBar(sheets) {
  const bar = document.getElementById('sld-sheet-bar');
  if (!bar) return;
  if (!sheets || sheets.length <= 1) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }
  const cur = Math.max(0, Math.min(sheets.length - 1, Number(ui.sldSheet) || 0));
  bar.classList.remove('hidden');
  const btns = sheets.map((sh, i) => {
    const active = i === cur;
    const st = active
      ? 'background:var(--primary);color:var(--primary-foreground);border-color:var(--primary);font-weight:700;'
      : 'background:var(--card);color:var(--foreground);border-color:var(--border);';
    const rangeHint = sh.circuitCount > 0 ? `מעגלים ${sh.firstNum}–${sh.lastNum}` : 'ריק';
    return `<button type="button" data-sld-sheet-btn="${i}" title="גיליון ${i + 1} (${rangeHint})" style="${st}" class="px-2 py-0.5 rounded-md border text-[11px] font-mono ltr-num transition-opacity hover:opacity-90">${i + 1}</button>`;
  }).join('');

  bar.innerHTML = `
    <div class="flex items-center justify-between text-[10.5px]">
      <span class="font-semibold text-[var(--muted-foreground)]">גיליון SLD</span>
      <span class="font-mono ltr-num text-[var(--muted-foreground)]">${cur + 1}/${sheets.length}</span>
    </div>
    <div class="flex items-center gap-1 flex-wrap">
      <button type="button" data-sld-sheet-nav="-1" ${cur <= 0 ? 'disabled' : ''} class="px-1.5 py-0.5 border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[10.5px] disabled:opacity-35">◀</button>
      ${btns}
      <button type="button" data-sld-sheet-nav="1" ${cur >= sheets.length - 1 ? 'disabled' : ''} class="px-1.5 py-0.5 border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-[10.5px] disabled:opacity-35">▶</button>
    </div>
  `;

  bar.querySelectorAll('[data-sld-sheet-btn]').forEach(b => {
    b.addEventListener('click', () => setSldSheet(Number(b.getAttribute('data-sld-sheet-btn'))));
  });
  bar.querySelectorAll('[data-sld-sheet-nav]').forEach(b => {
    b.addEventListener('click', () => setSldSheet(cur + Number(b.getAttribute('data-sld-sheet-nav'))));
  });
}

function generateAllSLDSheetsSVG(analysis) {
  const sheets = buildSLDSheets();
  return sheets.map((_, idx) => generateSLDSVG(analysis, true, idx));
}

function generateSLDSVG(analysis, forExport, sheetIdxOverride) {
  const isCompact = Boolean(ui.sldCompact);
  const showTable = !isCompact && ui.showTable && state.circuits.length > 0;
  const flowRtl = state.meta.flowDir !== 'ltr';
  const sc = (analysis && analysis.shortCircuit) || (typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null);

  const sheets = buildSLDSheets();
  const validRcdIds = new Set(state.rcdGroups.map(g => g.id));
  const totalSheets = sheets.length;
  if (typeof ui.sldSheet !== 'number' || isNaN(ui.sldSheet)) ui.sldSheet = 0;
  if (ui.sldSheet >= totalSheets) ui.sldSheet = Math.max(0, totalSheets - 1);
  const sheetIdx = (typeof sheetIdxOverride === 'number')
    ? Math.max(0, Math.min(totalSheets - 1, sheetIdxOverride))
    : ui.sldSheet;
  const isFirstSheet = sheetIdx === 0;
  const hasPrevSheet = sheetIdx > 0;
  const hasNextSheet = sheetIdx < totalSheets - 1;
  if (!forExport) renderSldSheetBar(sheets);

  const groupOrder = sheets[sheetIdx].groups;

  // Fixed IEC 61082 Standard Form Sheet: always 12 uniform circuit columns aligned 1:1 with Title Block
  const FIXED_SLOTS = SLD_MAX_SLOTS_PER_SHEET;
  const colW = isCompact ? 136 : 146;
  const headerColW = showTable ? 124 : 0;
  const tbLeftFixed = 32;
  const baseW = tbLeftFixed * 2 + headerColW + FIXED_SLOTS * colW;

  const topOff = isFirstSheet && state.meta.hasTransferSwitch ? 64 : 0;
  const _validRcdIdsSld = new Set(state.rcdGroups.map(r => r.id));
  const _effDbsSld = typeof getEffectiveDistBlocks === 'function' ? getEffectiveDistBlocks(state) : (Array.isArray(state.meta.distBlocks) ? state.meta.distBlocks : []);
  const hasMainDbOnSheet = isFirstSheet && _effDbsSld.some(db => !db.after || db.after === 'main' || !_validRcdIdsSld.has(db.after));
  const mainRcdOff = (isFirstSheet && state.meta.hasMainRcd ? 76 : 0) + (hasMainDbOnSheet ? 34 : 0);
  const contYOff = isFirstSheet ? 0 : -82; // Continuation sheets start cleanly at main busbar without empty top gap
  const hasAnySeriesRcd = state.circuits.some(c => c.device !== 'Reserve' && c.device !== 'RCBO' && c.hasSeriesRcd);
  const circRcdOff = hasAnySeriesRcd ? 68 : 0;
  const tableH = showTable ? 192 : 0;
  const titleBlockH = 74;
  const vpEl = !forExport ? document.getElementById('cad-viewport') : null;
  const isShortLandscape = !forExport && vpEl && vpEl.clientHeight > 0 && vpEl.clientHeight < 500 && vpEl.clientWidth > vpEl.clientHeight;
  const baseYTableTop = (state.circuits.length === 0 && isShortLandscape)
    ? (368 + topOff + mainRcdOff)
    : ((showTable ? 516 : 570) + topOff + mainRcdOff + circRcdOff + contYOff);
  const frameBottomPad = 24;

  // Base content height before adapting sheet aspect ratio to viewport
  const baseH = baseYTableTop + tableH + 14 + titleBlockH + 8 + frameBottomPad;

  let W = baseW;
  let H = baseH;
  let extraV = 0;
  let isPortraitVp = false;
  if (!forExport) {
    if (vpEl && vpEl.clientWidth > 120 && vpEl.clientHeight > 120) {
      const rawVpAspect = vpEl.clientWidth / vpEl.clientHeight;
      isPortraitVp = rawVpAspect < 1;
      const vpAspect = Math.max(1.38, rawVpAspect);
      if (W / H > vpAspect) {
        H = Math.ceil(W / vpAspect);
        extraV = Math.max(0, H - baseH);
      } else if (W / H < vpAspect) {
        W = Math.ceil(H * vpAspect);
      }
    }
  } else {
    // Match ISO A4 Landscape printable area (287mm x 197mm with 5mm page margins)
    const a4Aspect = 287 / 197;
    if (W / H > a4Aspect) {
      H = Math.ceil(W / a4Aspect);
      extraV = Math.max(0, H - baseH);
    } else if (W / H < a4Aspect) {
      W = Math.ceil(H * a4Aspect);
    }
  }
  const vShift = extraV > 0 ? Math.round(isPortraitVp ? Math.min(extraV * 0.14, 180) : extraV * 0.25) : 0;

  // Vertical landmarks
  const yFeedTop = 50 + vShift;
  const yMainBrkTop = 104 + topOff + vShift;
  const yAuxBranch = 178 + topOff + vShift;
  const yMainRcdTop = yAuxBranch + 14;
  const yMainBus = 194 + topOff + mainRcdOff + contYOff + vShift; // Upper distribution busbar
  const yRcdTop = 216 + topOff + mainRcdOff + contYOff + vShift;
  const ySubBus = 294 + topOff + mainRcdOff + contYOff + vShift;  // Circuit busbar
  const yCircBrkTop = 322 + topOff + mainRcdOff + contYOff + vShift;
  const yTitleTop = H - frameBottomPad - titleBlockH - 8;
  const yTableTop = showTable ? (yTitleTop - tableH - 8) : (baseYTableTop + vShift);
  const yLoadTop = showTable ? Math.max(450 + topOff + mainRcdOff + circRcdOff + contYOff + vShift, yTableTop - 48) : (450 + topOff + mainRcdOff + circRcdOff + contYOff + vShift);
  const yCableEnd = yLoadTop - 4;

  if (!forExport) {
    lastSvgWidth = W;
    lastSvgHeight = H;
  }

  // Exact 1:1 horizontal alignment with bottom ISO 7200 Title Block [tbLeftFixed .. W - tbLeftFixed]
  const tbWFixed = W - tbLeftFixed * 2;
  const circuitsAreaLeft = flowRtl ? tbLeftFixed : (tbLeftFixed + headerColW);
  const circuitsAreaRight = flowRtl ? (tbLeftFixed + tbWFixed - headerColW) : (tbLeftFixed + tbWFixed);
  const actualCircuitsSpan = circuitsAreaRight - circuitsAreaLeft;
  const fixedSlotW = actualCircuitsSpan / FIXED_SLOTS;
  const startEdgeX = circuitsAreaLeft;
  const centerX = tbLeftFixed + tbWFixed / 2;

  // Assign each group & circuit to its exact column on the fixed 12-slot sheet grid
  const groupGeo = [];
  const visualSlots = [];
  let slotCursor = 0;

  groupOrder.forEach(entry => {
    const slotCount = Math.max(1, entry.items.length);
    const gWidth = slotCount * fixedSlotW;
    const rightX = flowRtl ? (circuitsAreaRight - slotCursor * fixedSlotW) : (circuitsAreaLeft + (slotCursor + slotCount) * fixedSlotW);
    const leftX = rightX - gWidth;
    slotCursor += slotCount;

    const itemXs = [];
    if (entry.items.length === 0) {
      const cx = (leftX + rightX) / 2;
      visualSlots.push({ cx, colLeft: leftX, colWidth: gWidth, emptyForGroup: entry.group });
    } else {
      entry.items.forEach((item, j) => {
        const colLeft = flowRtl ? (rightX - (j + 1) * fixedSlotW) : (leftX + j * fixedSlotW);
        const cx = colLeft + fixedSlotW / 2;
        itemXs.push(cx);
        visualSlots.push({ cx, colLeft, colWidth: fixedSlotW, c: item.c, origIdx: item.origIdx });
      });
    }

    const midX = (leftX + rightX) / 2;
    const rcdX = Math.max(leftX + 34, Math.min(midX, rightX - 188));
    groupGeo.push({ ...entry, slotCount, gWidth, leftX, rightX, rcdX, itemXs });
  });

  // Determine if single-RCD direct feed or multi-group upper busbar
  const hasMultipleFeeds = groupGeo.length > 1 || (groupGeo.length === 1 && groupGeo[0].kind === 'direct');

  // Inline style block for exported standalone SVG (pure crisp black/white CAD ink)
  const exportStyle = forExport ? `
    <style>
      svg {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
        --cad-bg: #ffffff;
        --cad-ink: #111827;
        --cad-muted: #4b5563;
        --cad-grid: #e5e7eb;
        --cad-border: #1f2937;
        --cad-table-head: #f3f4f6;
        --cad-table-stripe: #f9fafb;
        --cad-bus: #0f172a;
        --cad-rcd-bg: #eff6ff;
        --cad-rcd-stroke: #2563eb;
        --cad-sel: #2563eb;
        --cad-l1: #854d0e;
        --cad-l2: #ea580c;
        --cad-l3: #1c1917;
        --cad-3p: #047857;
        --cad-warn: #d97706;
        --cad-err: #dc2626;
      }
    </style>
  ` : '';

  function svgTextHe(x, y, side, attrs, content) {
    const anchor = side === 'right-of' ? 'end' : (side === 'left-of' ? 'start' : 'middle');
    const bidiSafe = String(content).replace(/(^|[\s(])(-[A-Z]+[0-9]*)(?=[\s—–•)]|$)/g, '$1\u200E$2\u200E');
    return `<text x="${x}" y="${y}" direction="rtl" unicode-bidi="embed" text-anchor="${anchor}" ${attrs}>${bidiSafe}</text>`;
  }
  function svgTextLtr(x, y, side, attrs, content) {
    const anchor = side === 'right-of' ? 'start' : (side === 'left-of' ? 'end' : 'middle');
    return `<text x="${x}" y="${y}" direction="ltr" unicode-bidi="embed" text-anchor="${anchor}" ${attrs}>${content}</text>`;
  }

  const hasCircSel = !forExport && ui.selection && ui.selection.kind === 'circuit' && Boolean(ui.selection.id);
  let svg = `<svg class="${hasCircSel ? 'sld-has-selection' : ''}" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block; direction:ltr; background:var(--cad-bg);">`;
  svg += exportStyle;

  // Sheet background
  svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="var(--cad-bg)"/>`;

  // IEC 61082-1 Technical Drawing Coordinate Frame (Columns 1-8, Rows A-F)
  const fOut = 8;
  const fIn = 24;
  const fInW = W - fIn * 2;
  const fInH = H - fIn - frameBottomPad;
  const fOutW = W - fOut * 2;
  const fOutH = H - fOut - (frameBottomPad - 16);
  svg += `<rect x="${fOut}" y="${fOut}" width="${fOutW}" height="${fOutH}" fill="none" stroke="var(--cad-border)" stroke-width="1.2" opacity="0.8"/>`;
  svg += `<rect x="${fIn}" y="${fIn}" width="${fInW}" height="${fInH}" fill="none" stroke="var(--cad-border)" stroke-width="1.6"/>`;
  const gridCols = 8;
  const gridColW = fInW / gridCols;
  for (let ci = 0; ci < gridCols; ci++) {
    const gx = fIn + ci * gridColW;
    const gMid = gx + gridColW / 2;
    if (ci > 0) {
      svg += `<line x1="${gx}" y1="${fOut}" x2="${gx}" y2="${fIn}" stroke="var(--cad-border)" stroke-width="0.7" opacity="0.65"/>`;
      svg += `<line x1="${gx}" y1="${H - frameBottomPad}" x2="${gx}" y2="${H - frameBottomPad + 16}" stroke="var(--cad-border)" stroke-width="0.7" opacity="0.65"/>`;
    }
    svg += `<text x="${gMid}" y="${fOut + 11.5}" text-anchor="middle" font-size="9" font-family="monospace" font-weight="700" fill="var(--cad-muted)">${ci + 1}</text>`;
    svg += `<text x="${gMid}" y="${H - frameBottomPad + 11.5}" text-anchor="middle" font-size="9" font-family="monospace" font-weight="700" fill="var(--cad-muted)">${ci + 1}</text>`;
  }
  const rowLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const gridRowH = fInH / rowLetters.length;
  for (let ri = 0; ri < rowLetters.length; ri++) {
    const gy = fIn + ri * gridRowH;
    const gMid = gy + gridRowH / 2 + 3;
    if (ri > 0) {
      svg += `<line x1="${fOut}" y1="${gy}" x2="${fIn}" y2="${gy}" stroke="var(--cad-border)" stroke-width="0.7" opacity="0.65"/>`;
      svg += `<line x1="${W - fIn}" y1="${gy}" x2="${W - fOut}" y2="${gy}" stroke="var(--cad-border)" stroke-width="0.7" opacity="0.65"/>`;
    }
    svg += `<text x="${fOut + 8}" y="${gMid}" text-anchor="middle" font-size="9" font-family="monospace" font-weight="700" fill="var(--cad-muted)">${rowLetters[ri]}</text>`;
    svg += `<text x="${W - fOut - 8}" y="${gMid}" text-anchor="middle" font-size="9" font-family="monospace" font-weight="700" fill="var(--cad-muted)">${rowLetters[ri]}</text>`;
  }

  // =====================================================================
  // 1. INCOMING SUPPLY (+ OPTIONAL 1-0-2 TRANSFER SWITCH) + MAIN BREAKER -Q0
  //    (Rendered on Sheet 1; continuation sheets receive busbar from prev sheet)
  // =====================================================================
  const panelSel = !forExport && ui.selection.kind === 'panel';
  const mainRcdSel = !forExport && ui.selection.kind === 'main-rcd';
  const mb = state.meta.mainBreaker;
  const sysVoltage = state.meta.systemType === '3P' ? '3×400/230V 50Hz' : '1×230V 50Hz';

  if (isFirstSheet) {
    svg += `<g class="svg-clickable ${panelSel ? 'is-selected' : ''}" data-kind="panel">`;
    const selTopH = 146 + topOff;
    svg += `<rect class="selected-ring" x="${centerX - 30}" y="${30 + vShift}" width="224" height="${selTopH}" rx="6" fill="var(--cad-sel)" fill-opacity="0.06" stroke="var(--cad-sel)" stroke-width="1.5" opacity="0"/>`;
    svg += `<rect class="hover-ring" x="${centerX - 30}" y="${30 + vShift}" width="224" height="${selTopH}" rx="6" fill="var(--cad-sel)" opacity="0"/>`;

    // Supply source header & arrow
    svg += `<polygon points="${centerX - 6},${yFeedTop} ${centerX + 6},${yFeedTop} ${centerX},${yFeedTop + 10}" fill="var(--cad-ink)"/>`;

    if (state.meta.hasTransferSwitch) {
      // Grid (I) drops to Transfer Switch (y=102..144)
      const yTsTop = 102;
      const yTsBot = 144;
      svg += `<line x1="${centerX}" y1="${yFeedTop + 8}" x2="${centerX}" y2="${yTsTop}" stroke="var(--cad-ink)" stroke-width="2.2"/>`;
      svg += renderPoleSlashes(centerX, yFeedTop + 30, state.meta.systemType === '3P' ? '4P' : '2P');

      // Generator (G) source feeding horizontally from left into terminal II
      const genX = centerX - 140;
      const genY = yTsTop + 8;
      svg += `<circle cx="${genX}" cy="${genY}" r="16" fill="var(--cad-bg)" stroke="var(--cad-ink)" stroke-width="1.8"/>`;
      svg += `<text x="${genX}" y="${genY + 5}" font-size="13" font-weight="700" fill="var(--cad-ink)" text-anchor="middle">G</text>`;
      svg += svgTextHe(genX - 22, genY + 4, 'left-of', 'font-size="12" font-weight="600" fill="var(--cad-ink)"', 'גנרטור (II)');
      svg += `<polyline points="${genX + 16},${genY} ${centerX - 18},${genY}" fill="none" stroke="var(--cad-ink)" stroke-width="1.8" stroke-dasharray="5,3"/>`;

      // IEC 1-0-2 Changeover Switch symbol
      svg += `<circle cx="${centerX}" cy="${yTsTop}" r="2.6" fill="var(--cad-bg)" stroke="var(--cad-ink)" stroke-width="1.5"/>`;
      svg += `<circle cx="${centerX - 18}" cy="${genY}" r="2.6" fill="var(--cad-bg)" stroke="var(--cad-ink)" stroke-width="1.5"/>`;
      svg += `<circle cx="${centerX}" cy="${yTsBot}" r="2.8" fill="var(--cad-ink)"/>`;
      svg += `<line x1="${centerX - 6}" y1="${yTsTop + 2}" x2="${centerX}" y2="${yTsBot}" stroke="var(--cad-ink)" stroke-width="2.1" stroke-linecap="round"/>`;
      svg += `<path d="M ${centerX - 15} ${yTsTop + 14} A 18 18 0 0 1 ${centerX - 2} ${yTsTop + 9}" fill="none" stroke="var(--cad-muted)" stroke-width="1.1" stroke-dasharray="2,2"/>`;
      svg += `<line x1="${centerX}" y1="${yTsBot}" x2="${centerX}" y2="${yMainBrkTop}" stroke="var(--cad-ink)" stroke-width="2.2"/>`;

      // Labels for Transfer Switch (IEC 81346-2: -QS1)
      svg += svgTextHe(centerX + 18, yTsTop + 14, 'right-of', 'font-size="12" font-weight="700" fill="var(--cad-ink)"', '-QS1 — מפסק מחליף 1-0-2');
      svg += svgTextLtr(centerX + 18, yTsTop + 30, 'right-of', 'font-size="12" font-family="monospace" fill="var(--cad-muted)"', esc(state.meta.transferSwitchSpec));
    } else {
      svg += `<line x1="${centerX}" y1="${yFeedTop + 8}" x2="${centerX}" y2="${yMainBrkTop}" stroke="var(--cad-ink)" stroke-width="2.2"/>`;
      svg += renderPoleSlashes(centerX, yFeedTop + 34, state.meta.systemType === '3P' ? '4P' : '2P');
    }

    // Incoming supply labels (placed cleanly to the right of trunk)
    svg += svgTextHe(centerX + 18, yFeedTop + 10, 'right-of', 'font-size="12" font-weight="700" fill="var(--cad-ink)"', `הזנה ראשית (${esc(state.meta.earthing)})`);
    svg += svgTextLtr(centerX + 18, yFeedTop + 26, 'right-of', 'font-size="12" fill="var(--cad-muted)"', esc(sysVoltage));
    if (!isCompact) {
      svg += svgTextLtr(centerX + 18, yFeedTop + 42, 'right-of', 'font-size="12" font-family="monospace" fill="var(--cad-ink)"', esc(state.meta.incomingCable));
    }

    // Main Breaker / Isolator Symbol (IEC 81346-2: -Q0)
    svg += renderBreakerSymbol(centerX, yMainBrkTop, mb.type, mb.poles);
    const q0Title = mb.type === 'Isolator' ? '-Q0 — מפסק מנתק ראשי' : '-Q0 — מפסק ראשי';
    const mainKa = Number(mb.ka) || 10;
    const mainIcuFail = Boolean(sc && !sc.mainIcuOk && mb.type !== 'Isolator');
    svg += svgTextHe(centerX + 18, yMainBrkTop + 18, 'right-of', 'font-size="12" font-weight="700" fill="var(--cad-ink)"', q0Title);
    if (mb.type === 'Isolator') {
      svg += svgTextLtr(centerX + 18, yMainBrkTop + 34, 'right-of', 'font-size="12" font-family="monospace" font-weight="600" fill="var(--cad-ink)"', `Isolator ${esc(mb.poles)} ${mb.amps}A`);
      if (!isCompact) {
        svg += svgTextHe(centerX + 18, yMainBrkTop + 49, 'right-of', 'font-size="11" fill="var(--cad-muted)"', 'ללא הגנת זרם');
        if (sc) svg += svgTextLtr(centerX + 18, yMainBrkTop + 63, 'right-of', 'font-size="11" font-family="monospace" fill="var(--cad-muted)"', `Ik=${sc.busMaxIkKa.toFixed(1)}kA`);
      } else if (sc) {
        svg += svgTextLtr(centerX + 18, yMainBrkTop + 49, 'right-of', 'font-size="10.5" font-family="monospace" fill="var(--cad-muted)"', `Ik=${sc.busMaxIkKa.toFixed(1)}kA`);
      }
    } else {
      svg += svgTextLtr(centerX + 18, yMainBrkTop + 34, 'right-of', 'font-size="12" font-family="monospace" font-weight="600" fill="var(--cad-ink)"', `${esc(mb.type)} ${esc(mb.poles)} ${mb.amps}A ${esc(mb.curve)}`);
      const ikTxt = sc ? ` • Ik=${sc.busMaxIkKa.toFixed(1)}kA` : '';
      if (!isCompact || mainIcuFail) {
        const icuAttrs = mainIcuFail
          ? 'font-size="11.5" font-family="monospace" font-weight="700" fill="#dc2626"'
          : 'font-size="11.5" font-family="monospace" fill="var(--cad-muted)"';
        svg += svgTextLtr(centerX + 18, yMainBrkTop + 49, 'right-of', icuAttrs, `Icu = ${mainKa}kA${ikTxt}`);
      } else if (sc) {
        svg += svgTextLtr(centerX + 18, yMainBrkTop + 49, 'right-of', 'font-size="10.8" font-family="monospace" fill="var(--cad-muted)"', `Icu=${mainKa}kA${ikTxt}`);
      }
      if (mainIcuFail) {
        svg += svgTextHe(centerX + 18, yMainBrkTop + 63, 'right-of', 'font-size="10.8" font-weight="700" fill="#dc2626"', `⚠ נדרש ${sc.requiredMainKa}kA`);
      }
    }
    svg += `</g>`;

    // Trunk from main breaker bottom down to optional Main Selective RCD, optional Distribution Block (-XD1), and main distribution bus
    const mainDbs = _effDbsSld.filter((db) => {
      const validRcdIds = new Set(state.rcdGroups.map(r => r.id));
      return !db.after || db.after === 'main' || !validRcdIds.has(db.after);
    });
    const xdTopY = yMainBus - 24;
    if (state.meta.hasMainRcd) {
      const mr = getMainRcd();
      svg += `<line x1="${centerX}" y1="${yMainBrkTop + 58}" x2="${centerX}" y2="${yMainRcdTop}" stroke="var(--cad-ink)" stroke-width="2.4"/>`;
      svg += `<g class="svg-clickable ${mainRcdSel ? 'is-selected' : ''}" data-kind="main-rcd" data-din-key="main-rcd" style="cursor:pointer;">`;
      svg += `<rect class="selected-ring" x="${centerX - 30}" y="${yMainRcdTop - 6}" width="224" height="66" rx="6" fill="var(--cad-sel)" fill-opacity="0.06" stroke="var(--cad-sel)" stroke-width="1.5" opacity="0"/>`;
      svg += `<rect class="hover-ring" x="${centerX - 30}" y="${yMainRcdTop - 6}" width="224" height="66" rx="6" fill="var(--cad-sel)" opacity="0"/>`;
      svg += renderRcdSymbol(centerX, yMainRcdTop);
      const f0Title = mr.type === 'S' ? '-F0 — פחת ראשי סלקטיבי' : '-F0 — פחת ראשי';
      svg += svgTextHe(centerX + 18, yMainRcdTop + 17, 'right-of', 'font-size="12" font-weight="700" fill="var(--cad-rcd-stroke)"', f0Title);
      svg += svgTextLtr(centerX + 18, yMainRcdTop + 34, 'right-of', 'font-size="12" font-family="monospace" fill="var(--cad-ink)"', `${esc(mr.poles)} ${mr.amps}A / ${mr.ma}mA`);
      if (!isCompact) svg += svgTextLtr(centerX + 18, yMainRcdTop + 49, 'right-of', 'font-size="12" font-family="monospace" fill="var(--cad-muted)"', `Type ${esc(mr.type)}`);
      svg += `</g>`;
      svg += `<line x1="${centerX}" y1="${yMainRcdTop + 54}" x2="${centerX}" y2="${mainDbs.length ? xdTopY : yMainBus}" stroke="var(--cad-ink)" stroke-width="2.4"/>`;
    } else {
      svg += `<line x1="${centerX}" y1="${yMainBrkTop + 58}" x2="${centerX}" y2="${mainDbs.length ? xdTopY : yMainBus}" stroke="var(--cad-ink)" stroke-width="2.4"/>`;
    }

    // v181: Main Insulated Distribution Block (-XD1) in series on trunk right before branching to RCDs (-F1, -F2...)
    if (mainDbs.length > 0) {
      const dbCaps = typeof analyzeDistBlocksCapacity === 'function' ? analyzeDistBlocksCapacity() : [];
      const firstCap = dbCaps.find(x => x.id === mainDbs[0].id);
      const spec = firstCap ? firstCap.spec : (typeof getDistBlockSpec === 'function' ? getDistBlockSpec(mainDbs[0].model) : { poles: 4, ways: 7, amps: 125 });
      const anyOver = mainDbs.some(d => {
        const c = dbCaps.find(x => x.id === d.id);
        return Boolean(c && c.overload);
      });
      const xdTag = mainDbs.length > 1 ? `-XD1..${mainDbs.length}` : '-XD1';
      const boxStroke = anyOver ? '#dc2626' : '#0284c7';
      const boxFill = anyOver ? '#fef2f2' : '#f0f9ff';
      svg += `<rect x="${centerX - 20}" y="${xdTopY}" width="40" height="16" rx="3" fill="${boxFill}" stroke="${boxStroke}" stroke-width="1.8"/>`;
      for (let d = 0; d < 4; d++) {
        svg += `<circle cx="${centerX - 12 + d * 8}" cy="${xdTopY + 8}" r="2.2" fill="${boxStroke}"/>`;
      }
      svg += `<line x1="${centerX}" y1="${xdTopY + 16}" x2="${centerX}" y2="${yMainBus}" stroke="var(--cad-ink)" stroke-width="2.4"/>`;
      svg += svgTextHe(centerX + 26, xdTopY + 6, 'right-of', `font-size="11.5" font-weight="700" fill="${boxStroke}"`, `${xdTag} — מודול חלוקה`);
      const capTxt = firstCap ? `${spec.poles}×${spec.ways} ${spec.amps}A (${firstCap.usedOut}/${firstCap.maxOut})` : `${spec.poles}×${spec.ways} ${spec.amps}A`;
      svg += svgTextLtr(centerX + 26, xdTopY + 19, 'right-of', `font-size="10.8" font-family="monospace" fill="${anyOver ? '#dc2626' : 'var(--cad-muted)'}"`, anyOver ? `⚠ ${capTxt}` : capTxt);
    }

    // =====================================================================
    // 2. OPTIONAL AUXILIARY BRANCHES OFF MAIN TRUNK (SPD, METER, PHASE RELAY)
    // =====================================================================
    if (state.meta.hasSpd) {
      const spdX = Math.max(195, centerX - 185);
      svg += `<g class="svg-clickable" data-kind="panel">`;
      svg += `<circle cx="${centerX}" cy="${yAuxBranch}" r="3" fill="var(--cad-ink)"/>`;
      svg += `<polyline points="${centerX},${yAuxBranch} ${spdX},${yAuxBranch} ${spdX},${yAuxBranch - 52}" fill="none" stroke="var(--cad-ink)" stroke-width="1.6"/>`;
      svg += `<rect x="${spdX - 18}" y="${yAuxBranch - 84}" width="36" height="32" rx="2" fill="var(--cad-bg)" stroke="var(--cad-ink)" stroke-width="1.6"/>`;
      svg += `<path d="M ${spdX} ${yAuxBranch - 78} L ${spdX - 5} ${yAuxBranch - 68} L ${spdX + 1} ${yAuxBranch - 68} L ${spdX - 2} ${yAuxBranch - 58}" fill="none" stroke="var(--cad-warn)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
      svg += `<line x1="${spdX}" y1="${yAuxBranch - 84}" x2="${spdX}" y2="${yAuxBranch - 98}" stroke="var(--cad-ink)" stroke-width="1.5"/>`;
      svg += `<line x1="${spdX - 11}" y1="${yAuxBranch - 98}" x2="${spdX + 11}" y2="${yAuxBranch - 98}" stroke="var(--cad-ink)" stroke-width="1.8"/>`;
      svg += `<line x1="${spdX - 7}" y1="${yAuxBranch - 103}" x2="${spdX + 7}" y2="${yAuxBranch - 103}" stroke="var(--cad-ink)" stroke-width="1.5"/>`;
      svg += `<line x1="${spdX - 3}" y1="${yAuxBranch - 108}" x2="${spdX + 3}" y2="${yAuxBranch - 108}" stroke="var(--cad-ink)" stroke-width="1.3"/>`;
      svg += svgTextHe(spdX - 24, yAuxBranch - 71, 'left-of', 'font-size="12" font-weight="700" fill="var(--cad-ink)"', '-FA1 — מגן נחשולים SPD');
      svg += svgTextLtr(spdX - 24, yAuxBranch - 56, 'left-of', 'font-size="12" font-family="monospace" fill="var(--cad-muted)"', esc(state.meta.spdSpec));
      svg += `</g>`;
    }

    if (state.meta.hasMeter) {
      const mX = Math.min(W - 165, centerX + 235);
      svg += `<g class="svg-clickable" data-kind="panel">`;
      svg += `<circle cx="${centerX}" cy="${yAuxBranch}" r="3" fill="var(--cad-ink)"/>`;
      svg += `<polyline points="${centerX},${yAuxBranch} ${mX},${yAuxBranch} ${mX},${yAuxBranch - 48}" fill="none" stroke="var(--cad-ink)" stroke-width="1.5" stroke-dasharray="4,2"/>`;
      svg += `<circle cx="${mX}" cy="${yAuxBranch - 66}" r="18" fill="var(--cad-bg)" stroke="var(--cad-ink)" stroke-width="1.6"/>`;
      svg += `<text x="${mX}" y="${yAuxBranch - 62}" font-size="12" font-weight="700" fill="var(--cad-ink)" text-anchor="middle">kWh</text>`;
      svg += svgTextHe(mX + 24, yAuxBranch - 62, 'right-of', 'font-size="12" fill="var(--cad-muted)"', '-P1 — רב-מודד / מונה');
      svg += `</g>`;
    }

    if (state.meta.hasPhaseRelay) {
      // Place neatly on left if SPD is off, otherwise on right clear of Meter
      const putLeft = !state.meta.hasSpd;
      const prX = putLeft
        ? Math.max(195, centerX - 185)
        : Math.min(W - 175, centerX + (state.meta.hasMeter ? 395 : 235));
      const prSide = putLeft ? 'left-of' : 'right-of';
      const prLx = putLeft ? (prX - 24) : (prX + 24);
      svg += `<g class="svg-clickable" data-kind="panel">`;
      svg += `<circle cx="${centerX}" cy="${yAuxBranch}" r="3" fill="var(--cad-ink)"/>`;
      svg += `<polyline points="${centerX},${yAuxBranch} ${prX},${yAuxBranch} ${prX},${yAuxBranch - 48}" fill="none" stroke="var(--cad-ink)" stroke-width="1.5" stroke-dasharray="4,2"/>`;
      svg += `<rect x="${prX - 18}" y="${yAuxBranch - 80}" width="36" height="32" rx="3" fill="var(--cad-bg)" stroke="var(--cad-ink)" stroke-width="1.6"/>`;
      svg += `<text x="${prX}" y="${yAuxBranch - 60}" font-size="11" font-family="monospace" font-weight="700" fill="var(--cad-ink)" text-anchor="middle">U&lt;&gt;</text>`;
      svg += svgTextHe(prLx, yAuxBranch - 69, prSide, 'font-size="12" font-weight="700" fill="var(--cad-ink)"', '-KF1 — ממסר חוסר פאזה');
      svg += svgTextLtr(prLx, yAuxBranch - 54, prSide, 'font-size="12" font-family="monospace" fill="var(--cad-muted)"', esc(state.meta.phaseRelaySpec));
      svg += `</g>`;
    }
  } else {
    // Continuation Sheet Header Banner (IEC 61082 cross-reference)
    svg += svgTextHe(centerX, yMainBus - 42, 'center', 'font-size="13" font-weight="800" fill="var(--cad-ink)"', `${esc(state.meta.panelName)} — המשך פס חלוקה ראשי (גיליון ${sheetIdx + 1} מתוך ${totalSheets})`);
    svg += svgTextLtr(centerX, yMainBus - 25, 'center', 'font-size="11" font-family="monospace" fill="var(--cad-muted)"', `-Q0 ${esc(mb.poles)} ${mb.amps}A • ${esc(sysVoltage)} • ${esc(state.meta.earthing)}`);
  }

  // =====================================================================
  // 3. UPPER DISTRIBUTION BUSBAR & RCD GROUPS (+ IEC 61082 SHEET ARROWS)
  // =====================================================================
  const busPhaseTag = state.meta.systemType === '3P' ? 'L1 • L2 • L3 • N • PE' : 'L1 • N • PE';
  if (hasMultipleFeeds || totalSheets > 1) {
    const dropXs = isFirstSheet ? [centerX] : [];
    groupGeo.forEach(g => {
      if (g.kind === 'rcd') {
        dropXs.push(g.rcdX);
      } else {
        g.itemXs.forEach(x => dropXs.push(x));
      }
    });
    if (!dropXs.length) dropXs.push(centerX);
    const busMinX = Math.max(fIn + 22, Math.min(...dropXs, startEdgeX + 8) - 24);
    const busMaxX = Math.min(W - fIn - 22, Math.max(...dropXs, startEdgeX + actualCircuitsSpan - 8) + 24);
    svg += `<line x1="${busMinX}" y1="${yMainBus}" x2="${busMaxX}" y2="${yMainBus}" stroke="var(--cad-bus)" stroke-width="4" stroke-linecap="round"/>`;
    if (isFirstSheet) {
      svg += `<circle cx="${centerX}" cy="${yMainBus}" r="3.8" fill="var(--cad-bus)"/>`;
    }
    const leftHasBadge = (flowRtl && hasNextSheet) || (!flowRtl && hasPrevSheet);
    const rightHasBadge = (flowRtl && hasPrevSheet) || (!flowRtl && hasNextSheet);
    if (!leftHasBadge) {
      svg += svgTextHe(busMinX + 4, yMainBus - 10, 'right-of', 'font-size="11.5" font-weight="600" fill="var(--cad-muted)"', 'פס חלוקה ראשי');
    }
    if (!isCompact && !rightHasBadge) {
      if ((busMaxX - centerX) >= 150) {
        svg += svgTextLtr(busMaxX - 4, yMainBus - 10, 'left-of', 'font-size="10.5" font-family="monospace" font-weight="600" fill="var(--cad-muted)"', busPhaseTag);
      } else if ((centerX - busMinX) >= 245) {
        svg += svgTextLtr(centerX - 18, yMainBus - 10, 'left-of', 'font-size="10.5" font-family="monospace" font-weight="600" fill="var(--cad-muted)"', busPhaseTag);
      }
    }

    // IEC 61082 Continuation Arrows (clickable in interactive mode!)
    const drawContBadge = (edgeX, dir, targetIdx, label) => {
      const isLeft = dir === 'left';
      const tipX = isLeft ? (edgeX - 14) : (edgeX + 14);
      const pts = isLeft
        ? `${edgeX},${yMainBus - 7} ${tipX},${yMainBus} ${edgeX},${yMainBus + 7}`
        : `${edgeX},${yMainBus - 7} ${tipX},${yMainBus} ${edgeX},${yMainBus + 7}`;
      const cursor = !forExport ? 'style="cursor:pointer;"' : '';
      const gotoAttr = !forExport ? `data-goto-sheet="${targetIdx}"` : '';
      const txtX = isLeft ? (edgeX + 2) : (edgeX - 2);
      const txtSide = isLeft ? 'right-of' : 'left-of';
      return `<g class="sld-sheet-arrow" ${gotoAttr} ${cursor}>
        <polygon points="${pts}" fill="var(--cad-rcd-stroke)"/>
        <rect x="${isLeft ? edgeX - 18 : edgeX - 142}" y="${yMainBus - 34}" width="160" height="22" rx="5" fill="var(--cad-rcd-bg)" stroke="var(--cad-rcd-stroke)" stroke-width="1.1"/>
        ${svgTextHe(isLeft ? edgeX + 62 : edgeX - 62, yMainBus - 19, 'center', 'font-size="10.5" font-weight="700" fill="var(--cad-rcd-stroke)"', label)}
      </g>`;
    };

    if (hasPrevSheet) {
      // Incoming from previous sheet: on right edge in RTL, on left edge in LTR
      svg += flowRtl
        ? drawContBadge(busMaxX, 'right', sheetIdx - 1, `► המשך מגיליון ${sheetIdx}`)
        : drawContBadge(busMinX, 'left', sheetIdx - 1, `◄ המשך מגיליון ${sheetIdx}`);
    }
    if (hasNextSheet) {
      // Outgoing to next sheet: on left edge in RTL, on right edge in LTR
      svg += flowRtl
        ? drawContBadge(busMinX, 'left', sheetIdx + 1, `◄ המשך לגיליון ${sheetIdx + 2}`)
        : drawContBadge(busMaxX, 'right', sheetIdx + 1, `המשך לגיליון ${sheetIdx + 2} ►`);
    }
  } else if (groupGeo.length === 1 && groupGeo[0].kind === 'rcd') {
    svg += `<line x1="${centerX}" y1="${yMainBus}" x2="${groupGeo[0].rcdX}" y2="${yMainBus}" stroke="var(--cad-ink)" stroke-width="2.2"/>`;
  } else if (groupGeo.length === 0) {
    // Blank board state: draw clean main busbar ready for RCD groups / circuits
    const busL = centerX - 240;
    const busR = centerX + 240;
    svg += `<line x1="${busL}" y1="${yMainBus}" x2="${busR}" y2="${yMainBus}" stroke="var(--cad-bus)" stroke-width="4" stroke-linecap="round"/>`;
    svg += `<circle cx="${centerX}" cy="${yMainBus}" r="3.8" fill="var(--cad-bus)"/>`;
    svg += svgTextHe(busL + 4, yMainBus - 10, 'right-of', 'font-size="11.5" font-weight="600" fill="var(--cad-muted)"', 'פס חלוקה ראשי');
    svg += svgTextLtr(busR - 4, yMainBus - 10, 'left-of', 'font-size="10.5" font-family="monospace" font-weight="600" fill="var(--cad-muted)"', busPhaseTag);
    if (!forExport) {
      const emptyBoxY = Math.max(yMainBus + 48, Math.round(yMainBus + (yTitleTop - yMainBus - 84) / 2));
      svg += `<rect x="${centerX - 210}" y="${emptyBoxY}" width="420" height="84" rx="10" fill="none" stroke="var(--cad-grid)" stroke-width="1.5" stroke-dasharray="6,4"/>`;
      svg += svgTextHe(centerX, emptyBoxY + 36, 'center', 'font-size="14" font-weight="700" fill="var(--cad-muted)"', 'קובץ שרטוט ריק');
      svg += svgTextHe(centerX, emptyBoxY + 60, 'center', 'font-size="12" fill="var(--cad-muted)"', 'הוסף קבוצת פחת מתפריט הכלים או מעגל מטבלת המעגלים להתחלת השרטוט');
    }
  }

  // Draw each Group RCD Protection Zone & its sub-busbar (unmistakable grouping for -F1 / -F2 / ...)
  groupGeo.forEach(g => {
    if (g.kind === 'rcd') {
      const isSel = !forExport && ui.selection.kind === 'rcd' && ui.selection.id === g.group.id;
      const rcdX = g.rcdX;
      const lx = rcdX + 18;
      const ringL = Math.max(g.leftX + 6, rcdX - 24);
      const ringR = (groupGeo.length === 1) ? (rcdX + 188) : Math.min(g.rightX - 6, rcdX + 184);
      const ringW = Math.max(170, ringR - ringL);
      const rawName = String(g.group.name || `פחת ${g.rcdIndex}`) + (g.isContinued ? ' (המשך)' : '');
      const dispName = rawName.length > 22 ? (rawName.slice(0, 21) + '…') : rawName;

      svg += `<g class="svg-clickable ${isSel ? 'is-selected' : ''}" data-kind="rcd" data-id="${esc(g.group.id)}">`;
      svg += `<rect class="selected-ring" x="${ringL}" y="${yRcdTop - 8}" width="${ringW}" height="72" rx="6" fill="var(--cad-sel)" fill-opacity="0.06" stroke="var(--cad-sel)" stroke-width="1.5" opacity="0"/>`;
      svg += `<rect class="hover-ring" x="${ringL}" y="${yRcdTop - 8}" width="${ringW}" height="72" rx="6" fill="var(--cad-sel)" opacity="0"/>`;

      // Drop from upper busbar to RCD
      svg += `<circle cx="${rcdX}" cy="${yMainBus}" r="3.2" fill="var(--cad-bus)"/>`;
      svg += `<line x1="${rcdX}" y1="${yMainBus}" x2="${rcdX}" y2="${yRcdTop}" stroke="var(--cad-ink)" stroke-width="2"/>`;

      // RCD Symbol
      svg += renderRcdSymbol(rcdX, yRcdTop);

      // Drop from RCD bottom to sub-busbar
      svg += `<line x1="${rcdX}" y1="${yRcdTop + 54}" x2="${rcdX}" y2="${ySubBus}" stroke="var(--cad-rcd-stroke)" stroke-width="2.3"/>`;

      // RCD Labels cleanly to the right of RCD symbol, strictly inside group bounds (IEC 81346-2: -F1)
      const rcdPhaseNote = (state.meta.systemType === '3P' && g.group.poles === '2P' && ['L1', 'L2', 'L3'].includes(g.group.phase)) ? ` • ${g.group.phase}` : '';
      svg += svgTextHe(lx, yRcdTop + 17, 'right-of', 'font-size="12" font-weight="700" fill="var(--cad-rcd-stroke)"', `-F${g.rcdIndex} — ${esc(dispName)}`);
      svg += svgTextLtr(lx, yRcdTop + 34, 'right-of', 'font-size="11.5" font-family="monospace" font-weight="600" fill="var(--cad-ink)"', `${esc(g.group.poles)} ${g.group.amps}A / ${g.group.ma}mA${rcdPhaseNote}`);
      if (!isCompact) {
        svg += svgTextLtr(lx, yRcdTop + 49, 'right-of', 'font-size="11" font-family="monospace" fill="var(--cad-muted)"', `RCD Type ${esc(g.group.type)}`);
      }
      svg += `</g>`;

      // Bold blue sub-busbar strictly bounded inside [g.leftX + 14, g.rightX - 14]
      let subL, subR;
      if (g.itemXs.length > 0) {
        subL = Math.max(g.leftX + 14, Math.min(Math.min(...g.itemXs) - 28, rcdX - 20));
        subR = Math.min(g.rightX - 14, Math.max(Math.max(...g.itemXs) + 28, rcdX + 20));
      } else {
        subL = g.leftX + 18;
        subR = g.rightX - 18;
      }
      svg += `<line x1="${subL}" y1="${ySubBus}" x2="${subR}" y2="${ySubBus}" stroke="var(--cad-rcd-stroke)" stroke-width="3.8" stroke-linecap="round"/>`;
      svg += `<circle cx="${rcdX}" cy="${ySubBus}" r="3.8" fill="var(--cad-rcd-stroke)"/>`;
    }
  });

  // =====================================================================
  // 4. OUTGOING CIRCUITS (GROUP RCD vs COMBINED RCBO + 3-LINE CIRCUIT CARDS)
  // =====================================================================
  visualSlots.forEach((slot) => {
    const cx = slot.cx;

    if (slot.emptyForGroup) {
      svg += svgTextHe(cx, yCircBrkTop + 40, 'center', 'font-size="12" fill="var(--cad-muted)"', '(קבוצה ריקה)');
      return;
    }

    const c = slot.c;
    const cNum = slot.origIdx + 1;
    const circCode = getSldCircuitCode(c, slot.origIdx, state.circuits);
    const isRcbo = c.device === 'RCBO';
    const isDirect = isRcbo || !validRcdIds.has(c.rcdGroupId);
    const rcboHint = shouldSuggestDedicatedRcbo(c, validRcdIds);
    const tapY = isDirect ? yMainBus : ySubBus;
    const tapColor = isDirect ? 'var(--cad-bus)' : 'var(--cad-rcd-stroke)';
    const isSel = !forExport && ui.selection.kind === 'circuit' && ui.selection.id === c.id;
    const cIssues = analysis.circuitIssues.get(c.id) || [];
    const hasErr = cIssues.some(i => i.severity === 'error');
    const hasWarn = cIssues.some(i => i.severity === 'warning');
    const cIs3P = isThreePhasePoles(c.poles);
    const phLabel = cIs3P ? '3P' : (state.meta.systemType === '3P' ? c.phase : 'L1');
    const phColor = phaseColorVar(cIs3P ? '3~' : phLabel, cIs3P);
    const rcboMa = c.rcdMa || 30;
    const rcboType = c.rcdType || 'A';
    const cKa = Number(c.ka) || 6;
    const scC = (sc && sc.circuitMap && c.device !== 'Reserve') ? sc.circuitMap.get(c.id) : null;
    const icuFail = Boolean(scC && !scC.icuOk);
    const selNone = Boolean(scC && scC.selectivity && scC.selectivity.status === 'none');
    const titleExtras = [];
    if (rcboHint.suggest) titleExtras.push(rcboHint.reason);
    if (scC) {
      titleExtras.push(`Ik=${scC.ikBreakerKa.toFixed(1)}kA / Icu=${scC.breakerKa}kA${icuFail ? ` (נדרש ${scC.recommendedKa}kA)` : ''}`);
      if (selNone && scC.selectivity.detail) titleExtras.push(scC.selectivity.detail);
    }

    svg += `<g class="svg-clickable sld-circ-group ${isSel ? 'is-selected' : ''}" data-kind="circuit" data-id="${esc(c.id)}">`;
    svg += `<title>${esc(circCode)} — ${esc(c.name)}${titleExtras.length ? ' | ' + esc(titleExtras.join(' | ')) : ''}</title>`;
    const selTopY = isRcbo ? (yCircBrkTop - 22) : (yCircBrkTop - 14);
    const selBotY = showTable ? (yTableTop + tableH + 6) : (yLoadTop + 116);
    const selH = selBotY - selTopY;
    const selBoxW = Math.min(slot.colWidth - 4, colW + 4);
    svg += `<rect class="selected-ring" x="${cx - selBoxW / 2}" y="${selTopY}" width="${selBoxW}" height="${selH}" rx="6" fill="var(--cad-sel)" fill-opacity="0.06" stroke="var(--cad-sel)" stroke-width="1.5" opacity="0"/>`;
    svg += `<rect class="hover-ring" x="${cx - selBoxW / 2}" y="${selTopY}" width="${selBoxW}" height="${selH}" rx="6" fill="var(--cad-sel)" opacity="0"/>`;

    // Busbar tap-off dot + feeder drop to breaker / RCBO block
    svg += `<circle cx="${cx}" cy="${tapY}" r="3.2" fill="${tapColor}"/>`;
    svg += `<line x1="${cx}" y1="${tapY}" x2="${cx}" y2="${isRcbo ? (yCircBrkTop - 16) : yCircBrkTop}" stroke="var(--cad-ink)" stroke-width="1.8"/>`;

    if (isDirect && !isRcbo) {
      svg += `<rect x="${cx - 20}" y="${ySubBus - 10}" width="40" height="18" rx="4" fill="var(--cad-bg)" stroke="var(--cad-grid)" stroke-width="1"/>`;
      svg += svgTextHe(cx, ySubBus + 3, 'center', 'font-size="10.5" fill="var(--cad-muted)"', 'ישיר');
    }

    if (isRcbo) {
      // Distinct single-stage Combined RCBO housing block directly on circuit branch
      svg += `<rect x="${cx - 21}" y="${yCircBrkTop - 6}" width="42" height="68" rx="6" fill="var(--cad-rcd-bg)" fill-opacity="0.6" stroke="var(--cad-rcd-stroke)" stroke-width="1.4"/>`;
      svg += `<rect x="${cx - 19}" y="${yCircBrkTop - 16}" width="38" height="13" rx="3.5" fill="var(--cad-rcd-stroke)"/>`;
      svg += svgTextLtr(cx, yCircBrkTop - 6.5, 'center', 'font-size="8.5" font-family="monospace" font-weight="800" fill="#ffffff"', 'RCBO');
    }

    // Breaker / RCBO IEC Symbol
    svg += renderBreakerSymbol(cx, yCircBrkTop, c.device, c.poles);

    // LEFT of breaker: crisp Phase badge (offset wider for RCBO housing block)
    if (c.device !== 'Reserve') {
      const phBoxX = isRcbo ? (cx - 54) : (cx - 48);
      svg += `<rect x="${phBoxX}" y="${yCircBrkTop + 17}" width="26" height="16" rx="4" fill="var(--cad-bg)" stroke="${phColor}" stroke-width="1.3"/>`;
      svg += svgTextLtr(phBoxX + 13, yCircBrkTop + 29, 'center', `font-size="10" font-family="monospace" font-weight="700" fill="${phColor}"`, esc(phLabel));
    }

    // RIGHT of breaker: IEC 81346-2 Reference Designation (-Q#, -FC#, -KM#, -KT#) + Compact 2-line Rating (fits strictly inside column box even at 3.8mm)
    const iecTag = (ui.showIecTags === false) ? `C${slot.origIdx + 1}` : getIecDeviceTag(c, slot.origIdx);
    const rLblX = isRcbo ? (cx + 24) : (cx + 14);
    const ratingLine = `${esc(c.poles)} ${esc(c.curve || 'C')}${c.amps}`;
    svg += svgTextLtr(rLblX, yCircBrkTop + 13, 'right-of', 'font-size="10.2" font-family="monospace" font-weight="800" fill="var(--cad-ink)"', esc(iecTag));
    if (c.device !== 'Reserve') {
      svg += svgTextLtr(rLblX, yCircBrkTop + 27, 'right-of', `font-size="${ratingLine.length > 7 ? '9.0' : '9.8'}" font-family="monospace" font-weight="700" fill="${icuFail ? '#dc2626' : 'var(--cad-ink)'}"`, ratingLine);
      const kaSub = isRcbo ? `${cKa}kA ${rcboMa}mA` : `${cKa}kA`;
      svg += svgTextLtr(rLblX, yCircBrkTop + 40, 'right-of', `font-size="8.6" font-family="monospace" font-weight="600" fill="${icuFail ? '#dc2626' : (isRcbo ? 'var(--cad-rcd-stroke)' : 'var(--cad-muted)')}"`, kaSub);
      if (selNone) {
        const selNoteY = yCircBrkTop + 53;
        svg += `<g><title>${esc(scC.selectivity.detail || scC.selectivity.shortLabel || 'חוסר סלקטיביות')}</title>`;
        svg += svgTextHe(rLblX, selNoteY, 'right-of', 'font-size="8.0" font-weight="700" fill="var(--cad-warn)"', '⚠ סלקטיביות');
        svg += `</g>`;
      }
    }

    // Outgoing cable line (with optional per-circuit Series RCD, or spare dashed stub for Reserve)
    const hasSeriesRcd = Boolean(c.hasSeriesRcd && c.device !== 'RCBO' && c.device !== 'Reserve');
    const sr = hasSeriesRcd ? getSeriesRcd(c) : null;
    if (c.device === 'Reserve') {
      svg += `<line x1="${cx}" y1="${yCircBrkTop + 58}" x2="${cx}" y2="${yCableEnd - 12}" stroke="var(--cad-muted)" stroke-width="1.6" stroke-dasharray="4,3"/>`;
      svg += `<circle cx="${cx}" cy="${yCableEnd - 8}" r="4.5" fill="var(--cad-bg)" stroke="var(--cad-muted)" stroke-width="1.6"/>`;
      if (showTable) {
        svg += svgTextHe(cx, yCableEnd + 14, 'center', 'font-size="11.5" font-weight="600" fill="var(--cad-muted)"', 'עתודה (ספייר)');
      }
    } else {
      if (hasSeriesRcd) {
        const yCircRcdTop = yCircBrkTop + 68;
        svg += `<line x1="${cx}" y1="${yCircBrkTop + 58}" x2="${cx}" y2="${yCircRcdTop}" stroke="var(--cad-ink)" stroke-width="1.8"/>`;
        svg += renderRcdSymbol(cx, yCircRcdTop);
        svg += svgTextLtr(cx + 14, yCircRcdTop + 18, 'right-of', 'font-size="10.5" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"', 'RCD');
        svg += svgTextLtr(cx + 14, yCircRcdTop + 32, 'right-of', 'font-size="10.5" font-family="monospace" fill="var(--cad-ink)"', `${sr.ma}mA ${esc(sr.type)}`);
        if (!isCompact) svg += svgTextLtr(cx + 14, yCircRcdTop + 46, 'right-of', 'font-size="10" font-family="monospace" fill="var(--cad-muted)"', `${sr.amps}A`);
        svg += `<line x1="${cx}" y1="${yCircRcdTop + 54}" x2="${cx}" y2="${yCableEnd}" stroke="var(--cad-ink)" stroke-width="1.8"/>`;
      } else {
        svg += `<line x1="${cx}" y1="${yCircBrkTop + 58}" x2="${cx}" y2="${yCableEnd}" stroke="var(--cad-ink)" stroke-width="1.8"/>`;
      }

      const yCab = yCircBrkTop + 84 + circRcdOff;
      if (ui.showCableLabels !== false) {
        svg += `<line x1="${cx - 6}" y1="${yCab + 4}" x2="${cx + 6}" y2="${yCab - 4}" stroke="var(--cad-ink)" stroke-width="1.3"/>`;
        if (!isCompact || showTable) {
          svg += svgTextLtr(cx + 10, yCab, 'right-of', 'font-size="11" font-family="monospace" font-weight="600" fill="var(--cad-ink)"', `${c.cores}×${c.crossSection}`);
          svg += svgTextLtr(cx + 10, yCab + 14, 'right-of', 'font-size="10" fill="var(--cad-muted)"', esc(c.cableType.split(' ')[0]));
        } else {
          svg += svgTextLtr(cx + 10, yCab + 3, 'right-of', 'font-size="10.5" font-family="monospace" font-weight="600" fill="var(--cad-muted)"', `${c.cores}×${c.crossSection}`);
        }
      }

      if (hasErr || hasWarn) {
        const bCol = hasErr ? 'var(--cad-err)' : 'var(--cad-warn)';
        svg += `<circle cx="${cx - 22}" cy="${yCab}" r="8.5" fill="${bCol}"/>`;
        svg += `<text x="${cx - 22}" y="${yCab + 4}" font-size="11.5" font-weight="800" fill="#ffffff" text-anchor="middle">!</text>`;
      }

      // Load IEC Symbol
      svg += renderLoadSymbol(c.icon, cx, yLoadTop);
    }

    // UNIFIED 3-LINE SLD CIRCUIT CARD (Default & Compact view when 7-row bottom table is hidden)
    if (!showTable) {
      const cardW = Math.min(slot.colWidth - 8, colW - 8);
      const cardH = 68;
      const cardX = cx - cardW / 2;
      const cardY = yLoadTop + 44;
      const isFieldDone = c.fieldDone === true;
      const isFieldHighlight = !forExport && Boolean(ui.fieldMode) && isFieldDone;
      const cardBorder = isFieldHighlight
        ? '#16a34a'
        : (icuFail ? '#dc2626' : (isRcbo ? 'var(--cad-rcd-stroke)' : (rcboHint.suggest ? 'var(--cad-warn)' : 'var(--cad-border)')));
      const cardStrokeW = isFieldHighlight || icuFail || isRcbo || rcboHint.suggest ? (icuFail && !isFieldHighlight ? 1.6 : 1.4) : 1.1;
      const cardHdrFill = isRcbo ? 'var(--cad-rcd-bg)' : 'var(--cad-table-head)';

      // Card container
      svg += `<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="6" fill="var(--cad-bg)" stroke="${cardBorder}" stroke-width="${cardStrokeW}"/>`;
      // Row 1 shaded header strip (rounded top corners)
      svg += `<path d="M ${cardX + 6} ${cardY + 0.6} H ${cardX + cardW - 6} Q ${cardX + cardW - 0.6} ${cardY + 0.6} ${cardX + cardW - 0.6} ${cardY + 6} V ${cardY + 23} H ${cardX + 0.6} V ${cardY + 6} Q ${cardX + 0.6} ${cardY + 0.6} ${cardX + 6} ${cardY + 0.6} Z" fill="${cardHdrFill}"/>`;
      svg += `<line x1="${cardX}" y1="${cardY + 23}" x2="${cardX + cardW}" y2="${cardY + 23}" stroke="var(--cad-grid)" stroke-width="0.9"/>`;
      svg += `<line x1="${cardX}" y1="${cardY + 46}" x2="${cardX + cardW}" y2="${cardY + 46}" stroke="var(--cad-grid)" stroke-width="0.9"/>`;

      // Smart Visual Warning Corner Badge (suggests moving EV / high-current circuit off Group RCD to dedicated RCBO)
      if (rcboHint.suggest) {
        const bW = 58;
        const bH = 13.5;
        const rcboBadgeX = isFieldDone ? (cardX + 16) : (cardX + 4);
        svg += `<g><title>${esc(rcboHint.reason)}</title>`;
        svg += `<rect x="${rcboBadgeX}" y="${cardY - 10}" width="${bW}" height="${bH}" rx="3.5" fill="#fef3c7" stroke="var(--cad-warn)" stroke-width="1"/>`;
        svg += svgTextLtr(rcboBadgeX + bW / 2, cardY - 0.5, 'center', 'font-size="8.2" font-family="monospace" font-weight="800" fill="#b45309"', '⚡ RCBO?');
        svg += `</g>`;
      }

      // Short-Circuit Breaking Capacity Warning Pill Badge (top-right edge of circuit card, clear of top-left Field Done & RCBO? badges)
      if (icuFail) {
        const icuBadgeW = 44;
        const icuBadgeH = 13.5;
        const icuBadgeX = cardX + cardW - 46;
        svg += `<g><title>כושר ניתוק נמוך (${scC.breakerKa}kA &lt; Ik ${scC.ikBreakerKa.toFixed(1)}kA) — נדרש ${scC.recommendedKa}kA</title>`;
        svg += `<rect x="${icuBadgeX}" y="${cardY - 10}" width="${icuBadgeW}" height="${icuBadgeH}" rx="3.5" fill="#dc2626" stroke="#ffffff" stroke-width="0.9"/>`;
        svg += svgTextLtr(icuBadgeX + icuBadgeW / 2, cardY - 0.5, 'center', 'font-size="8.0" font-family="monospace" font-weight="800" fill="#ffffff"', `⚠ ${scC.recommendedKa}kA!`);
        svg += `</g>`;
      }

      // Field Verified Badge (top-left corner of circuit card when c.fieldDone === true)
      if (isFieldDone) {
        const badgeCx = cardX + 7;
        const badgeCy = cardY + 7;
        svg += `<g><title>בוצע ואומת בשטח</title>`;
        svg += `<circle cx="${badgeCx}" cy="${badgeCy}" r="6" fill="#16a34a" stroke="#ffffff" stroke-width="1.2"/>`;
        svg += `<text x="${badgeCx}" y="${badgeCy + 3.1}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#ffffff">✓</text>`;
        svg += `</g>`;
      }

      // ROW 1 — Identity (Code • Short Name) + Phase pill (L1 / L2 / L3 / 3P)
      if (c.device !== 'Reserve') {
        const phPillX = isFieldDone ? (cardX + 16) : (cardX + 5);
        svg += `<rect x="${phPillX}" y="${cardY + 4}" width="24" height="15" rx="3.5" fill="var(--cad-bg)" stroke="${phColor}" stroke-width="1.2"/>`;
        svg += svgTextLtr(phPillX + 12, cardY + 14.8, 'center', `font-size="9" font-family="monospace" font-weight="800" fill="${phColor}"`, esc(phLabel));
      }
      const rawTitle = String(c.name || '').trim() || (c.device === 'Reserve' ? 'עתודה' : `מעגל ${cNum}`);
      const maxTitleChars = isFieldDone && c.device !== 'Reserve'
        ? Math.max(6, (isCompact ? 11 : 13) - circCode.length)
        : Math.max(8, (isCompact ? 13 : 15) - circCode.length);
      const shortTitle = rawTitle.length > maxTitleChars ? (rawTitle.slice(0, maxTitleChars - 1) + '…') : rawTitle;
      svg += svgTextHe(cardX + cardW - 6, cardY + 15.2, 'left-of', 'font-size="9.6" font-weight="700" fill="var(--cad-ink)"', `${esc(circCode)} • ${esc(shortTitle)}`);

      // ROW 2 — Protection (MCB-only under Group RCD; combined RCBO rating + 30mA on RCBO; includes Icu kA rating)
      const kaMarkup = icuFail ? `<tspan fill="#dc2626" font-weight="800">${cKa}kA</tspan>` : `${cKa}kA`;
      if (c.device === 'Reserve') {
        svg += svgTextHe(cx, cardY + 38.5, 'center', 'font-size="10" font-weight="600" fill="var(--cad-muted)"', `עתודה ${esc(c.poles)}`);
      } else if (isRcbo) {
        const rcboBase = `RCBO ${esc(c.poles)} ${c.amps}A ${esc(c.curve)}/${rcboMa}mA`;
        const rcboSep = isCompact ? ' ' : ' • ';
        const rcboLen = rcboBase.length + rcboSep.length + String(cKa).length + 2;
        const rcboFs = isCompact ? (rcboLen > 23 ? 7.3 : 7.8) : (rcboLen > 25 ? 7.5 : 8.1);
        svg += svgTextLtr(cx, cardY + 38.5, 'center', `font-size="${rcboFs}" font-family="monospace" font-weight="800" fill="var(--cad-rcd-stroke)"`, `${rcboBase}${rcboSep}${kaMarkup}`);
      } else if (hasSeriesRcd) {
        const srBase = isCompact
          ? `${esc(c.poles)} ${c.amps}A ${esc(c.curve)}+${sr.ma}mA`
          : `${esc(c.poles)} ${c.amps}A ${esc(c.curve)} + ${sr.ma}mA`;
        const srLen = srBase.length + 3 + String(cKa).length + 2;
        const srFs = isCompact ? (srLen > 21 ? 7.6 : 8.2) : (srLen > 22 ? 7.8 : 8.4);
        svg += svgTextLtr(cx, cardY + 38.5, 'center', `font-size="${srFs}" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"`, `${srBase} • ${kaMarkup}`);
      } else {
        const devTag = { MCB: 'MCB', MCCB: 'MCCB', Contactor: 'KM', Timer: 'T', TimerContactor: 'T+KM' }[c.device] || 'MCB';
        const mcbBase = `${devTag} ${esc(c.poles)} ${c.amps}A ${esc(c.curve)}`;
        const mcbLen = mcbBase.length + 3 + String(cKa).length + 2;
        const mcbFs = mcbLen > 20 ? 8.2 : (mcbLen > 17 ? 8.8 : 9.2);
        svg += svgTextLtr(cx, cardY + 38.5, 'center', `font-size="${mcbFs}" font-family="monospace" font-weight="700" fill="var(--cad-ink)"`, `${mcbBase} • ${kaMarkup}`);
      }

      // ROW 3 — Cable Cross-Section & Primary Load Power
      if (c.device === 'Reserve') {
        svg += svgTextLtr(cx, cardY + 60.5, 'center', 'font-size="9.5" font-family="monospace" fill="var(--cad-muted)"', '—');
      } else {
        const cabPwrTxt = `${c.cores}×${c.crossSection}mm² • ${Number(c.kw || 0).toFixed(1)}kW`;
        svg += svgTextLtr(cx, cardY + 60.5, 'center', 'font-size="9.4" font-family="monospace" font-weight="600" fill="var(--cad-muted)"', cabPwrTxt);
      }
    }
    svg += `</g>`;
  });

  // =====================================================================
  // 5. STRUCTURED CIRCUIT DATA TABLE STRIP (FIXED 12-SLOT GRID ALIGNED 1:1 TO TITLE BLOCK)
  // =====================================================================
  if (showTable) {
    const fullLeft = tbLeftFixed;
    const fullRight = tbLeftFixed + tbWFixed;
    const fullW = tbWFixed;
    const hdrX = flowRtl ? (fullRight - headerColW) : fullLeft;

    const rcdTagMap = new Map(state.rcdGroups.map((g, i) => [g.id, `F${i + 1}`]));

    const rowsDef = [
      { label: 'מס׳ מעגל', h: 24 },
      { label: 'תיאור מעגל', h: 42 },
      { label: 'מא"ז / מאמ"ת', h: 26 },
      { label: 'פאזה', h: 24 },
      { label: 'שיוך לפחת', h: 24 },
      { label: 'כבל וחתך', h: 26 },
      { label: 'הספק (kW)', h: 26 }
    ];

    svg += `<rect x="${fullLeft}" y="${yTableTop}" width="${fullW}" height="${tableH}" fill="var(--cad-bg)" stroke="var(--cad-border)" stroke-width="1.3"/>`;
    svg += `<rect x="${hdrX}" y="${yTableTop}" width="${headerColW}" height="${tableH}" fill="var(--cad-table-head)" stroke="var(--cad-border)" stroke-width="1"/>`;

    let ry = yTableTop;
    rowsDef.forEach((rd, rIdx) => {
      if (rIdx > 0) {
        svg += `<line x1="${fullLeft}" y1="${ry}" x2="${fullRight}" y2="${ry}" stroke="var(--cad-grid)" stroke-width="1"/>`;
      }
      svg += svgTextHe(hdrX + headerColW / 2, ry + rd.h / 2 + 4, 'center', 'font-size="12" font-weight="700" fill="var(--cad-ink)"', rd.label);
      ry += rd.h;
    });

    // Draw all 12 fixed column dividers so unused slots remain clean empty grid cells
    for (let si = 1; si < FIXED_SLOTS; si++) {
      const gx = circuitsAreaLeft + si * fixedSlotW;
      svg += `<line x1="${gx}" y1="${yTableTop}" x2="${gx}" y2="${yTableTop + tableH}" stroke="var(--cad-grid)" stroke-width="1"/>`;
    }

    visualSlots.forEach((slot) => {
      const cx = slot.cx;
      const colLeft = slot.colLeft;
      const cellW = slot.colWidth;

      if (slot.emptyForGroup) {
        svg += svgTextHe(cx, yTableTop + tableH / 2 + 4, 'center', 'font-size="12" fill="var(--cad-muted)"', '—');
        return;
      }
      const c = slot.c;
      const cNum = slot.origIdx + 1;
      const cIs3P = isThreePhasePoles(c.poles);
      const phLabel = cIs3P ? '3~' : (state.meta.systemType === '3P' ? c.phase : 'L1');
      const phColor = phaseColorVar(phLabel, cIs3P);

      const isTblSel = !forExport && ui.selection && ui.selection.kind === 'circuit' && ui.selection.id === c.id;
      svg += `<g class="svg-clickable sld-circ-group ${isTblSel ? 'is-selected' : ''}" data-kind="circuit" data-id="${esc(c.id)}">`;
      svg += `<rect x="${colLeft}" y="${yTableTop}" width="${cellW}" height="${tableH}" fill="transparent"/>`;

      let cy = yTableTop;
      svg += svgTextLtr(cx, cy + 16, 'center', 'font-size="12" font-weight="700" font-family="monospace" fill="var(--cad-ink)"', `${cNum}`);
      cy += rowsDef[0].h;

      const curFontScale = (typeof window !== 'undefined' && typeof window._sldFontScale === 'number' && isFinite(window._sldFontScale)) ? window._sldFontScale : 1;
      const descMaxChars = Math.max(8, Math.round(14 / Math.max(1, curFontScale)));
      const nameLines = wrapHebrew(c.name, descMaxChars);
      if (nameLines.length === 1) {
        svg += svgTextHe(cx, cy + 25, 'center', 'font-size="11.5" font-weight="600" fill="var(--cad-ink)"', esc(nameLines[0]));
      } else {
        svg += svgTextHe(cx, cy + 16, 'center', 'font-size="11" font-weight="600" fill="var(--cad-ink)"', esc(nameLines[0]));
        svg += svgTextHe(cx, cy + 33, 'center', 'font-size="11" font-weight="600" fill="var(--cad-ink)"', esc(nameLines[1]));
      }
      cy += rowsDef[1].h;

      if (c.device === 'Reserve') {
        svg += svgTextHe(cx, cy + 17, 'center', 'font-size="11.5" fill="var(--cad-muted)"', `עתודה ${esc(c.poles)}`);
      } else {
        const devMap = { MCB: '', RCBO: 'RCBO ', MCCB: 'MCCB ', Contactor: 'KM ', Timer: 'T ', TimerContactor: 'T+KM ' };
        const devPrefix = devMap[c.device] ?? '';
        const tScC = (sc && sc.circuitMap) ? sc.circuitMap.get(c.id) : null;
        const tIcuFail = Boolean(tScC && !tScC.icuOk);
        const tKa = Number(c.ka) || 6;
        const tSpec = `${esc(devPrefix)}${esc(c.poles)} ${esc(c.curve || 'C')}${c.amps} ${tKa}kA`;
        const tFs = tSpec.length > 15 ? '9.8' : '11';
        const tStyle = tIcuFail
          ? `font-size="${tFs}" font-family="monospace" font-weight="700" fill="#dc2626"`
          : `font-size="${tFs}" font-family="monospace" fill="var(--cad-ink)"`;
        svg += svgTextLtr(cx, cy + 17, 'center', tStyle, tSpec);
      }
      cy += rowsDef[2].h;

      svg += svgTextLtr(cx, cy + 16, 'center', `font-size="12" font-family="monospace" font-weight="700" fill="${phColor}"`, esc(phLabel));
      cy += rowsDef[3].h;

      const rcdTag = rcdTagMap.get(c.rcdGroupId);
      const hasSeriesRcd = Boolean(c.device !== 'Reserve' && c.device !== 'RCBO' && c.hasSeriesRcd);
      if (rcdTag && hasSeriesRcd) {
        svg += svgTextLtr(cx, cy + 16, 'center', 'font-size="11" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"', `${rcdTag}+RCD`);
      } else if (rcdTag) {
        svg += svgTextLtr(cx, cy + 16, 'center', 'font-size="12" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"', rcdTag);
      } else if (hasSeriesRcd) {
        const sr = getSeriesRcd(c);
        svg += svgTextLtr(cx, cy + 16, 'center', 'font-size="11.5" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"', `RCD ${sr.ma}mA`);
      } else if (c.device === 'RCBO') {
        svg += svgTextLtr(cx, cy + 16, 'center', 'font-size="12" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"', 'RCBO');
      } else if (state.meta.hasMainRcd) {
        svg += svgTextLtr(cx, cy + 16, 'center', 'font-size="12" font-family="monospace" font-weight="700" fill="var(--cad-rcd-stroke)"', 'F0');
      } else {
        svg += svgTextHe(cx, cy + 16, 'center', 'font-size="12" fill="var(--cad-muted)"', 'ישיר');
      }
      cy += rowsDef[4].h;

      if (c.device === 'Reserve') {
        svg += svgTextHe(cx, cy + 17, 'center', 'font-size="12" fill="var(--cad-muted)"', '—');
        cy += rowsDef[5].h;
        svg += svgTextHe(cx, cy + 17, 'center', 'font-size="12" fill="var(--cad-muted)"', '—');
      } else {
        svg += svgTextLtr(cx, cy + 17, 'center', 'font-size="12" font-family="monospace" fill="var(--cad-ink)"', `${esc(c.cableType.split(' ')[0])} ${c.cores}×${c.crossSection}`);
        cy += rowsDef[5].h;
        svg += svgTextLtr(cx, cy + 17, 'center', 'font-size="12" font-family="monospace" fill="var(--cad-muted)"', `${Number(c.kw || 0).toFixed(1)} kW`);
      }
      svg += `</g>`;
    });
  }

  // =====================================================================
  // 6. ISO 7200 ENGINEERING TITLE BLOCK (כותרת תכנית תקנית + תקן + דף)
  // =====================================================================
  const tbLeft = 32;
  const tbW = W - 64;
  const th = analysis.thermal || calculatePanelThermal(analysis.maxPhaseDemand, analysis.totalKw);
  svg += `<g class="svg-clickable" data-kind="panel">`;
  svg += `<rect x="${tbLeft}" y="${yTitleTop}" width="${tbW}" height="${titleBlockH}" fill="var(--cad-table-head)" stroke="var(--cad-border)" stroke-width="1.4"/>`;

  const c1 = tbLeft + tbW * 0.24;
  const c2 = tbLeft + tbW * 0.50;
  const c3 = tbLeft + tbW * 0.76;
  svg += `<line x1="${c1}" y1="${yTitleTop}" x2="${c1}" y2="${yTitleTop + titleBlockH}" stroke="var(--cad-border)" stroke-width="1"/>`;
  svg += `<line x1="${c2}" y1="${yTitleTop}" x2="${c2}" y2="${yTitleTop + titleBlockH}" stroke="var(--cad-border)" stroke-width="1"/>`;
  svg += `<line x1="${c3}" y1="${yTitleTop}" x2="${c3}" y2="${yTitleTop + titleBlockH}" stroke="var(--cad-border)" stroke-width="1"/>`;

  // Box 4 (Rightmost): Project & Panel Name
  svg += svgTextHe(tbLeft + tbW - 12, yTitleTop + 21, 'left-of', 'font-size="11" fill="var(--cad-muted)"', 'שם פרויקט ולוח:');
  svg += svgTextHe(tbLeft + tbW - 12, yTitleTop + 42, 'left-of', 'font-size="14" font-weight="700" fill="var(--cad-ink)"', esc(state.meta.panelName));
  svg += svgTextHe(tbLeft + tbW - 12, yTitleTop + 61, 'left-of', 'font-size="11.5" fill="var(--cad-muted)"', esc(state.meta.projectName));

  // Box 3: Electrical System Specs
  svg += svgTextHe(c3 - 12, yTitleTop + 21, 'left-of', 'font-size="11" fill="var(--cad-muted)"', 'נתוני הזנה ושיטת הגנה:');
  svg += svgTextLtr(c3 - 12, yTitleTop + 42, 'left-of', 'font-size="11.5" font-family="monospace" font-weight="700" fill="var(--cad-ink)"', `${esc(sysVoltage)} | ${esc(state.meta.earthing)}`);
  svg += svgTextLtr(c3 - 12, yTitleTop + 61, 'left-of', 'font-size="11" font-family="monospace" fill="var(--cad-muted)"', `-Q0: ${esc(mb.poles)} ${mb.amps}A | ${esc(state.meta.incomingCable)}`);

  // Box 2: Load, Apparent/Reactive Power (P/S/Q) & SI 61439 Thermal Summary
  const totKva = typeof analysis.totalKva === 'number' ? analysis.totalKva : (analysis.totalKw / 0.95);
  const totKvar = typeof analysis.totalKvar === 'number' ? analysis.totalKvar : Math.sqrt(Math.max(0, totKva * totKva - analysis.totalKw * analysis.totalKw));
  const effCos = typeof analysis.weightedCosPhi === 'number' ? analysis.weightedCosPhi : 0.95;
  svg += svgTextHe(c2 - 12, yTitleTop + 20, 'left-of', 'font-size="10.5" fill="var(--cad-muted)"', `עומסים והספקים (RDF ${state.meta.diversityFactor} | cosφ ${effCos.toFixed(2)}):`);
  svg += svgTextLtr(c2 - 12, yTitleTop + 41, 'left-of', 'font-size="10.8" font-family="monospace" font-weight="700" fill="var(--cad-ink)"', `P=${analysis.totalKw.toFixed(1)}kW | S=${totKva.toFixed(1)}kVA | Q=${totKvar.toFixed(1)}kVAr`);
  const phText = state.meta.systemType === '3P'
    ? `Imax=${analysis.maxPhaseDemand.toFixed(1)}A | ΔP=${th.totalWatts.toFixed(1)}W | L1:${analysis.phaseAmpsDemand.L1.toFixed(0)} L2:${analysis.phaseAmpsDemand.L2.toFixed(0)} L3:${analysis.phaseAmpsDemand.L3.toFixed(0)}A`
    : `Imax=${analysis.maxPhaseDemand.toFixed(1)}A | ΔP=${th.totalWatts.toFixed(1)}W | L1:${analysis.phaseAmpsDemand.L1.toFixed(1)}A (1~)`;
  svg += svgTextLtr(c2 - 12, yTitleTop + 61, 'left-of', 'font-size="10.2" font-family="monospace" fill="var(--cad-muted)"', phText);

  // Box 1 (Leftmost): ISO 7200 Designer, Standard, Date, Rev & Sheet X/Y
  const sldSheetNum = String(sheetIdx + 1).padStart(2, '0');
  svg += svgTextHe(c1 - 12, yTitleTop + 21, 'left-of', 'font-size="11" fill="var(--cad-muted)"', `מתכנן: ${esc(state.meta.designer || '—')} • ${esc(state.meta.date)}`);
  svg += svgTextLtr(c1 - 12, yTitleTop + 42, 'left-of', 'font-size="10.5" font-family="monospace" font-weight="600" fill="var(--cad-ink)"', 'IEC 60617 / 81346 / SI 61439');
  svg += svgTextLtr(c1 - 12, yTitleTop + 61, 'left-of', 'font-size="11" font-family="monospace" font-weight="800" fill="var(--cad-ink)"', `REV ${esc(state.meta.rev)} • SLD-${sldSheetNum} • Sheet ${sheetIdx + 1}/${totalSheets}`);
  svg += `</g>`;

  svg += `</svg>`;
  const sldFontScale = (typeof window !== 'undefined' && typeof window._sldFontScale === 'number' && isFinite(window._sldFontScale)) ? window._sldFontScale : 1;
  if (Math.abs(sldFontScale - 1) > 0.001) {
    svg = svg.replace(/font-size="([0-9]+(?:\.[0-9]+)?)"/g, (_, sz) => `font-size="${(parseFloat(sz) * sldFontScale).toFixed(2)}"`);
  }
  return svg;
}


// =========================================================================
// PAN & ZOOM ENGINE (MOUSE + TOUCH PINCH-TO-ZOOM)
// =========================================================================
const viewport = document.getElementById('cad-viewport');
const stage = document.getElementById('cad-stage');
const activePointers = new Map();
let isDraggingMoved = false;
let dragStartX = 0, dragStartY = 0;
let panStartX = 0, panStartY = 0;
let pinchStartDist = 0, pinchStartZoom = 1;
let pinchMidX = 0, pinchMidY = 0, pinchPanX = 0, pinchPanY = 0;

function applyTransform() {
  const pad = viewport && viewport.clientWidth < 640 ? 6 : 10;
  const baseZ = computeBaseFitZoom(viewport, lastSvgWidth, lastSvgHeight, pad);
  if (baseZ > 0) sldBaseZoom = baseZ;
  ui.zoom = Math.max(sldBaseZoom, Math.min(sldBaseZoom * 5, ui.zoom));
  const clamped = clampViewportPan(viewport, lastSvgWidth, lastSvgHeight, ui.zoom, ui.panX, ui.panY);
  ui.panX = clamped.x;
  ui.panY = clamped.y;
  if (viewport) viewport.classList.toggle('pan-locked', !clamped.canPan);
  const svg = document.querySelector('#svg-host svg');
  if (svg) {
    const sw = Math.round(lastSvgWidth * ui.zoom);
    const sh = Math.round(lastSvgHeight * ui.zoom);
    svg.style.width = `${sw}px`;
    svg.style.height = `${sh}px`;
  }
  stage.style.transform = `translate(${Math.round(ui.panX)}px, ${Math.round(ui.panY)}px)`;
  const zPct = Math.round((ui.zoom / (sldBaseZoom || 1)) * 100);
  document.querySelectorAll('[data-sld-zoom="fit"]').forEach(el => { el.textContent = `${zPct}%`; });
}

function fitToViewport() {
  const vw = viewport.clientWidth;
  const vh = viewport.clientHeight;
  if (vw <= 0 || vh <= 0) return;
  const pad = vw < 640 ? 6 : 10;
  const baseZ = computeBaseFitZoom(viewport, lastSvgWidth, lastSvgHeight, pad);
  if (baseZ <= 0) return;
  sldBaseZoom = baseZ;
  ui.zoom = baseZ;
  ui.panX = Math.max(pad, (vw - lastSvgWidth * ui.zoom) / 2);
  ui.panY = Math.max(pad, (vh - lastSvgHeight * ui.zoom) / 2);
  applyTransform();
}

function refreshSldForViewport() {
  if (ui.view !== 'canvas') return;
  const svgHost = document.getElementById('svg-host');
  if (svgHost) {
    svgHost.innerHTML = generateSLDSVG(analyzePanel(), false);
    svgHost.querySelectorAll('.svg-clickable').forEach(el => {
      el.addEventListener('click', (e) => {
        if (isDraggingMoved) return;
        e.stopPropagation();
        const kind = el.getAttribute('data-kind');
        const id = el.getAttribute('data-id') || null;
        if (typeof handleSimulationClick === 'function' && handleSimulationClick(kind, id)) return;
        selectEntity(kind, id, true);
      });
    });
    svgHost.querySelectorAll('[data-goto-sheet]').forEach(el => {
      el.addEventListener('click', (e) => {
        if (isDraggingMoved) return;
        e.stopPropagation();
        setSldSheet(Number(el.getAttribute('data-goto-sheet')));
      });
    });
  }
  fitToViewport();
  if (typeof applySimToSvgHost === 'function') applySimToSvgHost('#svg-host');
}

function getPinchMetrics() {
  const pts = Array.from(activePointers.values());
  const dx = pts[1].x - pts[0].x;
  const dy = pts[1].y - pts[0].y;
  const mid = toLocalPoint(viewport, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
  return {
    dist: Math.hypot(dx, dy) || 1,
    midX: mid.x,
    midY: mid.y
  };
}

viewport.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 1) {
    isDraggingMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    panStartX = ui.panX;
    panStartY = ui.panY;
    if (!viewport.classList.contains('pan-locked')) viewport.classList.add('grabbing');
  } else if (activePointers.size === 2) {
    isDraggingMoved = true;
    const m = getPinchMetrics();
    pinchStartDist = m.dist;
    pinchStartZoom = ui.zoom;
    pinchMidX = m.midX;
    pinchMidY = m.midY;
    pinchPanX = ui.panX;
    pinchPanY = ui.panY;
  }
});

window.addEventListener('pointermove', (e) => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2) {
    const m = getPinchMetrics();
    const newZoom = Math.max(sldBaseZoom, Math.min(sldBaseZoom * 5, pinchStartZoom * (m.dist / pinchStartDist)));
    const scaleRatio = newZoom / pinchStartZoom;
    ui.zoom = newZoom;
    ui.panX = m.midX - (pinchMidX - pinchPanX) * scaleRatio;
    ui.panY = m.midY - (pinchMidY - pinchPanY) * scaleRatio;
    applyTransform();
  } else if (activePointers.size === 1) {
    if (viewport.classList.contains('pan-locked')) return;
    const d = toLocalDelta(e.clientX - dragStartX, e.clientY - dragStartY);
    if (Math.abs(d.dx) > 4 || Math.abs(d.dy) > 4) isDraggingMoved = true;
    if (isDraggingMoved) {
      ui.panX = panStartX + d.dx;
      ui.panY = panStartY + d.dy;
      applyTransform();
    }
  }
});

function onPointerEnd(e) {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.delete(e.pointerId);
  if (activePointers.size === 1) {
    const rem = Array.from(activePointers.values())[0];
    dragStartX = rem.x;
    dragStartY = rem.y;
    panStartX = ui.panX;
    panStartY = ui.panY;
  } else if (activePointers.size === 0) {
    viewport.classList.remove('grabbing');
    setTimeout(() => { isDraggingMoved = false; }, 25);
  }
}
window.addEventListener('pointerup', onPointerEnd);
window.addEventListener('pointercancel', onPointerEnd);

viewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  const pt = toLocalPoint(viewport, e.clientX, e.clientY);
  const prevZoom = ui.zoom;
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  ui.zoom = Math.max(sldBaseZoom, Math.min(sldBaseZoom * 5, prevZoom * factor));
  ui.panX = pt.x - (pt.x - ui.panX) * (ui.zoom / prevZoom);
  ui.panY = pt.y - (pt.y - ui.panY) * (ui.zoom / prevZoom);
  applyTransform();
}, { passive: false });
