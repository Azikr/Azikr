// Azikr CAD — Tab: מעגלים (Circuit Schedule Table Renderer)
'use strict';


// =========================================================================
// TABLE & CHECKS/BOM VIEW RENDERERS
// =========================================================================
function renderScheduleTable(analysis) {
  const tbody = document.getElementById('schedule-tbody');
  const rcdMap = new Map(state.rcdGroups.map((g, i) => [g.id, `F${i + 1} — ${g.name}`]));
  const q = ui.search.trim().toLowerCase();

  const rows = state.circuits
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => {
      if (q && !c.name.toLowerCase().includes(q) && !c.cableType.toLowerCase().includes(q)) return false;
      const ph = isThreePhasePoles(c.poles) ? '3~' : c.phase;
      if (ui.filterPhase !== 'all' && ph !== ui.filterPhase) return false;
      return true;
    });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-[var(--muted-foreground)]">לא נמצאו מעגלים תואמים.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(({ c, idx }) => {
    const cIs3P = isThreePhasePoles(c.poles);
    const ph = cIs3P ? '3~' : (state.meta.systemType === '3P' ? c.phase : 'L1');
    const iss = analysis.circuitIssues.get(c.id) || [];
    const hasErr = iss.some(i => i.severity === 'error');
    const hasWarn = iss.some(i => i.severity === 'warning');
    const statusHtml = hasErr
      ? `<span class="px-2 py-0.5 rounded-full text-xs font-semibold text-[var(--error)] border border-[var(--error)]">שגיאה</span>`
      : hasWarn
        ? `<span class="px-2 py-0.5 rounded-full text-xs font-semibold text-[var(--warning)] border border-[var(--warning)]">אזהרה</span>`
        : `<span class="px-2 py-0.5 rounded-full text-xs font-semibold text-[var(--success)]">תקין ✓</span>`;

    const selectedCls = (ui.selection.kind === 'circuit' && ui.selection.id === c.id) ? 'bg-[var(--secondary)]' : '';
    const groupLabel = rcdMap.get(c.rcdGroupId);
    const hasSeriesRcd = Boolean(c.device !== 'Reserve' && c.device !== 'RCBO' && c.hasSeriesRcd);
    const srText = hasSeriesRcd ? `פחת טורי ${getSeriesRcd(c).ma}mA ${getSeriesRcd(c).type}` : '';
    const rcdLabel = groupLabel && hasSeriesRcd
      ? `${groupLabel} + ${srText}`
      : groupLabel || (hasSeriesRcd ? srText : (c.device === 'RCBO' ? 'RCBO (פחת עצמאי)' : (state.meta.hasMainRcd ? 'F0 — פחת ראשי' : 'הזנה ישירה')));
    const devText = c.device === 'Reserve'
      ? `עתודה (${c.poles} ${c.amps}A)`
      : `${c.device === 'Timer' ? 'Timer+MCB' : c.device === 'TimerContactor' ? 'Timer+KM+MCB' : c.device} ${c.poles} ${c.amps}A ${c.curve}`;
    const cableText = c.device === 'Reserve' ? '—' : `${c.cableType.split(' ')[0]} ${c.cores}×${c.crossSection}mm²${c.conductor === 'Al' ? ' Al' : ''}`;
    const kwText = c.device === 'Reserve' ? '—' : Number(c.kw || 0).toFixed(1);
    const vd = analysis.vdMap && analysis.vdMap.get(c.id);
    const vdHtml = (!vd || c.device === 'Reserve')
      ? '—'
      : (() => {
        const col = vd.severity === 'error' ? 'var(--error)' : (vd.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
        const srcIc = vd.lenSource === 'floorplan' ? '📍' : '';
        return `<span class="font-mono ltr-num font-semibold" style="color:${col};" title="מפל מתח ${vd.duV.toFixed(1)}V • מומלץ ${vd.recommendedSec}mm²">${srcIc}${vd.lengthM}m • ${vd.duPct.toFixed(1)}%</span>`;
      })();
    const fpPtCount = ensureFloorPlan().points.filter(p => p.circuitId === c.id).length;
    const fpBadge = fpPtCount > 0
      ? `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--primary)] font-mono ltr-num" style="margin-right:6px" title="נקודות ממוקמות בתכנית הבית">📍${fpPtCount}</span>`
      : '';
    return `
      <tr data-cid="${esc(c.id)}" class="hover:bg-[var(--secondary)]/60 cursor-pointer transition-colors ${selectedCls}">
        <td class="py-2.5 px-3 font-mono font-bold ltr-num">${idx + 1}</td>
        <td class="py-2.5 px-3 font-medium">${esc(c.name)}${fpBadge}</td>
        <td class="py-2.5 px-3 text-[var(--muted-foreground)]">${esc(rcdLabel)}</td>
        <td class="py-2.5 px-3 font-mono ltr-num">${esc(devText)}</td>
        <td class="py-2.5 px-3 font-mono font-bold ltr-num">${esc(ph)}</td>
        <td class="py-2.5 px-3 font-mono ltr-num">${esc(cableText)}</td>
        <td class="py-2.5 px-3 font-mono ltr-num">${esc(kwText)}</td>
        <td class="py-2.5 px-3">${vdHtml}</td>
        <td class="py-2.5 px-3">${statusHtml}</td>
        <td class="py-2.5 px-3 text-left">
          <button data-edit-cid="${esc(c.id)}" class="px-2 py-1 rounded border border-[var(--border)] hover:bg-[var(--background)]">ערוך</button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('tr[data-cid]').forEach(tr => {
    tr.addEventListener('click', () => {
      selectEntity('circuit', tr.getAttribute('data-cid'), true);
    });
  });
}
