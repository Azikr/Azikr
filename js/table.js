// Azikr CAD — Tab: מעגלים (Circuit Schedule Table Renderer)
'use strict';


// =========================================================================
// TABLE & CHECKS/BOM VIEW RENDERERS
// =========================================================================
let _tablePendingQuickFocus = null;

function renderScheduleTable(analysis) {
  const tbody = document.getElementById('schedule-tbody');
  if (!tbody) return;
  const banner = document.getElementById('table-field-banner');
  const prog = typeof computeFieldProgress === 'function'
    ? computeFieldProgress()
    : { circDone: 0, circTotal: 0, ptDone: 0, ptTotal: 0, zsDone: 0, insulDone: 0, totalDone: 0, totalItems: 0, pct: 0 };
  const circPct = prog.circTotal > 0 ? Math.round((prog.circDone / prog.circTotal) * 100) : 0;

  if (banner) {
    const allCircDone = prog.circTotal > 0 && prog.circDone >= prog.circTotal;
    const allZsDone = prog.circTotal > 0 && prog.zsDone >= prog.circTotal;
    const allInsulDone = prog.circTotal > 0 && prog.insulDone >= prog.circTotal;
    const pendingBtnStyle = ui.fieldOnlyPending
      ? 'background:#16a34a; border-color:#15803d; color:#ffffff;'
      : 'background:var(--background); border-color:var(--border); color:var(--foreground);';

    banner.className = 'bg-[var(--card)] border border-[var(--border)] rounded-xl p-3 space-y-2 text-xs';
    banner.style.borderColor = ui.fieldMode ? '#16a34a' : '';
    banner.style.background = ui.fieldMode ? 'rgba(22,163,74,0.04)' : '';
    banner.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-bold text-xs">🛠️ צ׳קליסט ביצוע ומדידות שטח</span>
          <span class="px-2 py-0.5 rounded-full font-semibold" style="background:${allCircDone ? 'rgba(22,163,74,0.16)' : 'var(--secondary)'}; color:${allCircDone ? '#16a34a' : 'var(--foreground)'};">
            <span class="font-mono ltr-num">${prog.circDone}/${prog.circTotal}</span> מעגלים (<span class="font-mono ltr-num">${circPct}%</span>)
          </span>
          <span class="px-2 py-0.5 rounded-full bg-[var(--secondary)] font-mono ltr-num" style="color:${allZsDone ? '#16a34a' : 'var(--muted-foreground)'}; ${allZsDone ? 'font-weight:600;' : ''}">Zs: ${prog.zsDone}/${prog.circTotal}</span>
          <span class="px-2 py-0.5 rounded-full bg-[var(--secondary)]" style="color:${allInsulDone ? '#16a34a' : 'var(--muted-foreground)'}; ${allInsulDone ? 'font-weight:600;' : ''}">בידוד: <span class="font-mono ltr-num">${prog.insulDone}/${prog.circTotal}</span></span>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button id="btn-table-only-pending" type="button" class="px-2.5 py-1 rounded-lg border font-semibold transition-colors" style="${pendingBtnStyle}">ממתינים בלבד</button>
          <button id="btn-table-mark-all-done" type="button" class="px-2.5 py-1 rounded-lg border font-semibold hover:opacity-90" style="background:rgba(22,163,74,0.12); border-color:rgba(22,163,74,0.4); color:#16a34a;" ${state.circuits.length ? '' : 'disabled'}>✓ סמן הכל בוצע</button>
          ${prog.circDone > 0 ? `<button id="btn-table-clear-done" type="button" class="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] font-medium">↺ אפס סימונים</button>` : ''}
        </div>
      </div>
      <div class="w-full rounded-full bg-[var(--secondary)] overflow-hidden border border-[var(--border)]" style="height:8px;">
        <div style="width:${circPct}%; height:100%; background:#16a34a; border-radius:9999px; transition:width 220ms ease;"></div>
      </div>
    `;

    const btnPending = document.getElementById('btn-table-only-pending');
    if (btnPending) {
      btnPending.addEventListener('click', () => {
        ui.fieldOnlyPending = !ui.fieldOnlyPending;
        renderScheduleTable(analyzePanel());
      });
    }
    const btnMarkAll = document.getElementById('btn-table-mark-all-done');
    if (btnMarkAll) {
      btnMarkAll.addEventListener('click', () => {
        if (!state.circuits.length) return;
        commitChange(() => {
          state.circuits.forEach(c => { c.fieldDone = true; });
        });
        if (typeof showToast === 'function') showToast('✓ כל המעגלים סומנו כבוצעו');
      });
    }
    const btnClearDone = document.getElementById('btn-table-clear-done');
    if (btnClearDone) {
      btnClearDone.addEventListener('click', () => {
        commitChange(() => {
          state.circuits.forEach(c => { c.fieldDone = false; });
        });
        if (typeof showToast === 'function') showToast('↺ סימוני הביצוע אופסו');
      });
    }
  }

  const rcdMap = new Map(state.rcdGroups.map((g, i) => [g.id, `F${i + 1} — ${g.name}`]));
  const q = ui.search.trim().toLowerCase();

  const rows = state.circuits
    .map((c, origIdx) => ({ c, origIdx }))
    .filter(({ c, origIdx }) => {
      if (ui.fieldOnlyPending && c.fieldDone === true) return false;
      if (q) {
        const iecTag = (typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, origIdx) : `Q${origIdx + 1}`).toLowerCase();
        if (
          !(c.name || '').toLowerCase().includes(q) &&
          !(c.cableType || '').toLowerCase().includes(q) &&
          !iecTag.includes(q)
        ) return false;
      }
      const ph = isThreePhasePoles(c.poles) ? '3~' : c.phase;
      if (ui.filterPhase !== 'all' && ph !== ui.filterPhase) return false;
      return true;
    });

  if (!rows.length) {
    const emptyMsg = ui.fieldOnlyPending && state.circuits.length > 0
      ? '✓ כל המעגלים הושלמו! אין מעגלים ממתינים להצגה.'
      : 'לא נמצאו מעגלים תואמים.';
    tbody.innerHTML = `<tr><td colspan="12" class="py-8 text-center text-[var(--muted-foreground)]">${emptyMsg}</td></tr>`;
    _tablePendingQuickFocus = null;
    return;
  }

  const inpWidth = ui.fieldMode ? 76 : 66;
  const chkSizeStyle = ui.fieldMode ? 'width:34px; height:34px; font-size:16px;' : 'width:26px; height:26px; font-size:13px;';
  const sc = (analysis && analysis.shortCircuit) || (typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null);

  tbody.innerHTML = rows.map(({ c, origIdx }) => {
    const cIs3P = isThreePhasePoles(c.poles);
    const ph = cIs3P ? '3~' : (state.meta.systemType === '3P' ? c.phase : 'L1');
    const isReserve = c.device === 'Reserve';
    const isDone = Boolean(c.fieldDone);
    const scC = (!isReserve && sc && sc.circuitMap) ? sc.circuitMap.get(c.id) : null;
    const iecTag = typeof getIecDeviceTag === 'function' ? getIecDeviceTag(c, origIdx) : `Q${origIdx + 1}`;

    const zsVal = (c.zsOhm !== undefined && c.zsOhm !== '')
      ? c.zsOhm
      : ((c.zs !== undefined && c.zs !== '') ? c.zs : '');
    const insulVal = (c.insulMohm !== undefined && c.insulMohm !== null) ? String(c.insulMohm) : '';
    let zs = (analysis && analysis.zsMap) ? analysis.zsMap.get(c.id) : null;
    if (!isReserve && (!zs || zs.status === 'none') && zsVal !== '' && typeof calculateZsLimit === 'function') {
      zs = calculateZsLimit({ ...c, zs: zsVal });
    }

    const iss = (analysis && analysis.circuitIssues && analysis.circuitIssues.get(c.id)) || [];
    const hasErr = iss.some(i => i.severity === 'error') || (!isReserve && zs && zs.status === 'error') || Boolean(scC && !scC.icuOk);
    const hasWarn = iss.some(i => i.severity === 'warning') || (!isReserve && zs && zs.status === 'warning') || Boolean(scC && scC.selectivity && scC.selectivity.status === 'none');
    let statusSubHtml = '';
    if (scC && !scC.icuOk) {
      statusSubHtml = `<div class="text-[10px] whitespace-nowrap mt-0.5" style="color:#dc2626;">Icu נמוך</div>`;
    } else if (scC && scC.selectivity && scC.selectivity.status === 'none') {
      statusSubHtml = `<div class="text-[10px] whitespace-nowrap mt-0.5" style="color:#d97706;" title="${esc(scC.selectivity.detail || '')}">סלקטיביות!</div>`;
    }
    const statusBadgeHtml = hasErr
      ? `<span class="px-2 py-0.5 rounded-full text-xs font-semibold text-[var(--error)] border border-[var(--error)] whitespace-nowrap">שגיאה</span>`
      : hasWarn
        ? `<span class="px-2 py-0.5 rounded-full text-xs font-semibold text-[var(--warning)] border border-[var(--warning)] whitespace-nowrap">אזהרה</span>`
        : `<span class="px-2 py-0.5 rounded-full text-xs font-semibold text-[var(--success)] whitespace-nowrap">תקין ✓</span>`;
    const statusHtml = `${statusBadgeHtml}${statusSubHtml}`;

    const selectedCls = (ui.selection.kind === 'circuit' && ui.selection.id === c.id) ? 'bg-[var(--secondary)]' : '';
    const rowStyle = isDone ? 'style="background:rgba(22,163,74,0.06);"' : '';
    const chkStyle = isDone
      ? `${chkSizeStyle} display:inline-flex; align-items:center; justify-content:center; border-radius:8px; background:#16a34a; border:1.5px solid #15803d; color:#ffffff; font-weight:700; line-height:1; cursor:pointer;`
      : `${chkSizeStyle} display:inline-flex; align-items:center; justify-content:center; border-radius:8px; background:var(--background); border:1.5px solid var(--border); color:var(--muted-foreground); line-height:1; cursor:pointer;`;
    const doneBadge = isDone
      ? `<span class="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-semibold" style="margin-right:6px; background:rgba(22,163,74,0.14); color:#16a34a;">בוצע ✓</span>`
      : '';

    const groupLabel = rcdMap.get(c.rcdGroupId);
    const hasSeriesRcd = Boolean(!isReserve && c.device !== 'RCBO' && c.hasSeriesRcd);
    const srText = hasSeriesRcd ? `פחת טורי ${getSeriesRcd(c).ma}mA ${getSeriesRcd(c).type}` : '';
    const rcdLabel = groupLabel && hasSeriesRcd
      ? `${groupLabel} + ${srText}`
      : groupLabel || (hasSeriesRcd ? srText : (c.device === 'RCBO' ? 'RCBO (פחת עצמאי)' : (state.meta.hasMainRcd ? 'F0 — פחת ראשי' : 'הזנה ישירה')));
    const devText = isReserve
      ? `עתודה (${c.poles} ${c.amps}A)`
      : `${c.device === 'Timer' ? 'Timer+MCB' : c.device === 'TimerContactor' ? 'Timer+KM+MCB' : c.device} ${c.poles} ${c.amps}A ${c.curve}`;
    const icuBadgeHtml = !scC
      ? ''
      : (scC.icuOk
        ? `<span class="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded bg-[var(--secondary)] ltr-num text-[10px] text-[var(--muted-foreground)]" title="כושר ניתוק ${scC.breakerKa}kA (Ik=${scC.ikBreakerKa.toFixed(2)}kA)">${scC.breakerKa}kA</span>`
        : `<button type="button" data-quick-ka="${esc(c.id)}" data-rec-ka="${scC.recommendedKa}" class="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-bold ltr-num" style="background:rgba(220,38,38,0.12); color:#dc2626; border:1px solid #dc2626; cursor:pointer;" title="זרם קצר בלוח ${scC.ikBreakerKa.toFixed(2)}kA גבוה מכושר הניתוק — לחץ לשדרוג מהיר">⚠ ${scC.breakerKa}kA → ${scC.recommendedKa}kA</button>`);
    const cableText = isReserve ? '—' : `${c.cableType.split(' ')[0]} ${c.cores}×${c.crossSection}mm²${c.conductor === 'Al' ? ' Al' : ''}`;
    const kwText = isReserve ? '—' : Number(c.kw || 0).toFixed(1);
    const vd = analysis && analysis.vdMap && analysis.vdMap.get(c.id);
    const vdHtml = (!vd || isReserve)
      ? '—'
      : (() => {
        const col = vd.severity === 'error' ? 'var(--error)' : (vd.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
        const srcIc = vd.lenSource === 'floorplan' ? '📍' : '';
        return `<span class="font-mono ltr-num font-semibold" style="color:${col};" title="מפל מתח ${vd.duV.toFixed(1)}V • מומלץ ${vd.recommendedSec}mm²">${srcIc}${vd.lengthM}m • ${vd.duPct.toFixed(1)}%</span>`;
      })();

    const zsBorderStyle = zs && zs.status === 'error'
      ? 'border-color:var(--error); background:rgba(220,38,38,0.08);'
      : (zs && zs.status === 'warning'
        ? 'border-color:var(--warning);'
        : (zs && zs.status === 'ok' ? 'border-color:#16a34a;' : ''));
    const zsTitle = zs
      ? `Zs נמדד (Ω) — מקס׳ מותר ${zs.zsMax.toFixed(2)}Ω (סף שטח ${zs.zsField.toFixed(2)}Ω) • Enter למעגל הבא`
      : 'עכבת לולאת תקלה Zs (Ω) • Enter למעגל הבא';
    const insulBorderStyle = insulVal.trim() !== '' ? 'border-color:#16a34a;' : '';
    const fieldMeasureHtml = isReserve
      ? '<span class="text-[var(--muted-foreground)]">—</span>'
      : `
        <div class="flex items-center gap-1" style="min-width:${inpWidth * 2 + 6}px;">
          <input type="number" step="0.01" min="0" inputmode="decimal" data-quick-zs="${esc(c.id)}" value="${zsVal !== '' ? esc(zsVal) : ''}" placeholder="Zs Ω" title="${esc(zsTitle)}" class="field-quick-inp rounded-md bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-xs" style="width:${inpWidth}px; padding:3px 6px; ${zsBorderStyle}" />
          <input type="text" data-quick-insul="${esc(c.id)}" value="${esc(insulVal)}" placeholder="MΩ" title="התנגדות בידוד (MΩ), לדוגמה >500 • Enter למעגל הבא" class="field-quick-inp rounded-md bg-[var(--background)] border border-[var(--border)] font-mono ltr-num text-xs" style="width:${inpWidth}px; padding:3px 6px; ${insulBorderStyle}" />
        </div>
      `;

    const fpPtCount = ensureFloorPlan().points.filter(p => p.circuitId === c.id).length;
    const fpBadge = fpPtCount > 0
      ? `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--primary)] font-mono ltr-num" style="margin-right:6px" title="נקודות ממוקמות בתכנית הבית">📍${fpPtCount}</span>`
      : '';

    return `
      <tr data-cid="${esc(c.id)}" ${rowStyle} class="hover:bg-[var(--secondary)]/60 cursor-pointer transition-colors ${selectedCls}">
        <td class="py-2 px-2 text-center">
          <button type="button" class="field-chk-btn" data-field-toggle="${esc(c.id)}" aria-pressed="${isDone ? 'true' : 'false'}" title="${isDone ? 'בוצע בשטח — לחץ לביטול' : 'סמן מעגל כבוצע בשטח'}" style="${chkStyle}">${isDone ? '✓' : ''}</button>
        </td>
        <td class="py-2.5 px-3 font-mono font-bold"><span class="ltr-num">${esc(iecTag)}</span></td>
        <td class="py-2.5 px-3 font-medium">${esc(c.name)}${doneBadge}${fpBadge}</td>
        <td class="py-2.5 px-3 text-[var(--muted-foreground)]">${esc(rcdLabel)}</td>
        <td class="py-2.5 px-3 font-mono">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="ltr-num">${esc(devText)}</span>
            ${icuBadgeHtml}
          </div>
        </td>
        <td class="py-2.5 px-3 font-mono font-bold ltr-num">${esc(ph)}</td>
        <td class="py-2.5 px-3 font-mono ltr-num">${esc(cableText)}</td>
        <td class="py-2.5 px-3 font-mono ltr-num">${esc(kwText)}</td>
        <td class="py-2.5 px-3">${vdHtml}</td>
        <td class="py-2 px-3">${fieldMeasureHtml}</td>
        <td class="py-2.5 px-3">${statusHtml}</td>
        <td class="py-2.5 px-3 text-left">
          <button data-edit-cid="${esc(c.id)}" class="px-2 py-1 rounded border border-[var(--border)] hover:bg-[var(--background)]">ערוך</button>
        </td>
      </tr>
    `;
  }).join('');

  // Toggle field completion checkbox without selecting row
  tbody.querySelectorAll('[data-field-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cid = btn.getAttribute('data-field-toggle');
      const circ = state.circuits.find(x => x.id === cid);
      if (!circ) return;
      commitChange(() => {
        circ.fieldDone = !circ.fieldDone;
      });
    });
  });

  // Quick-upgrade breaker breaking capacity (Icu kA) without selecting row
  tbody.querySelectorAll('button[data-quick-ka]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cid = btn.getAttribute('data-quick-ka');
      const recKa = Number(btn.getAttribute('data-rec-ka'));
      const circ = state.circuits.find(x => x.id === cid);
      if (!circ || !Number.isFinite(recKa) || recKa <= 0) return;
      commitChange(() => {
        circ.ka = recKa;
      });
      if (typeof showToast === 'function') {
        showToast(`⚡ כושר הניתוק של "${circ.name || 'המעגל'}" שודרג ל-${recKa}kA`);
      }
    });
  });

  // Rapid inline Zs entry + Enter-to-next-row walk-through
  const commitQuickZs = (cid, rawVal) => {
    const circ = state.circuits.find(x => x.id === cid);
    if (!circ) return false;
    const trimmed = String(rawVal || '').trim().replace(',', '.');
    const nextNum = trimmed === '' ? '' : Number(trimmed);
    if (trimmed !== '' && (!Number.isFinite(nextNum) || nextNum < 0)) return false;
    const curVal = (circ.zsOhm !== undefined && circ.zsOhm !== '') ? circ.zsOhm : '';
    if (curVal === nextNum && String(circ.zs || '') === (nextNum === '' ? '' : String(nextNum))) return false;
    commitChange(() => {
      circ.zsOhm = nextNum;
      circ.zs = nextNum === '' ? '' : String(nextNum);
    });
    return true;
  };

  tbody.querySelectorAll('input[data-quick-zs]').forEach(inp => {
    inp.addEventListener('click', e => e.stopPropagation());
    inp.addEventListener('change', () => {
      commitQuickZs(inp.getAttribute('data-quick-zs'), inp.value);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      const all = Array.from(tbody.querySelectorAll('input[data-quick-zs]'));
      const idx = all.indexOf(inp);
      const nextEl = idx >= 0 && idx + 1 < all.length ? all[idx + 1] : null;
      const nextCid = nextEl ? nextEl.getAttribute('data-quick-zs') : null;
      _tablePendingQuickFocus = nextCid ? { attr: 'data-quick-zs', cid: nextCid } : null;
      const didCommit = commitQuickZs(inp.getAttribute('data-quick-zs'), inp.value);
      if (!didCommit) {
        _tablePendingQuickFocus = null;
        if (nextEl) {
          nextEl.focus();
          if (typeof nextEl.select === 'function') nextEl.select();
        } else {
          inp.blur();
        }
      }
    });
  });

  // Rapid inline Insulation (MΩ) entry + Enter-to-next-row walk-through
  const commitQuickInsul = (cid, rawVal) => {
    const circ = state.circuits.find(x => x.id === cid);
    if (!circ) return false;
    const nextStr = String(rawVal || '').trim();
    const curStr = String(circ.insulMohm || '').trim();
    if (curStr === nextStr) return false;
    commitChange(() => {
      circ.insulMohm = nextStr;
    });
    return true;
  };

  tbody.querySelectorAll('input[data-quick-insul]').forEach(inp => {
    inp.addEventListener('click', e => e.stopPropagation());
    inp.addEventListener('change', () => {
      commitQuickInsul(inp.getAttribute('data-quick-insul'), inp.value);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      const all = Array.from(tbody.querySelectorAll('input[data-quick-insul]'));
      const idx = all.indexOf(inp);
      const nextEl = idx >= 0 && idx + 1 < all.length ? all[idx + 1] : null;
      const nextCid = nextEl ? nextEl.getAttribute('data-quick-insul') : null;
      _tablePendingQuickFocus = nextCid ? { attr: 'data-quick-insul', cid: nextCid } : null;
      const didCommit = commitQuickInsul(inp.getAttribute('data-quick-insul'), inp.value);
      if (!didCommit) {
        _tablePendingQuickFocus = null;
        if (nextEl) {
          nextEl.focus();
          if (typeof nextEl.select === 'function') nextEl.select();
        } else {
          inp.blur();
        }
      }
    });
  });

  // Row click selects circuit (ignoring clicks on inline controls)
  tbody.querySelectorAll('tr[data-cid]').forEach(tr => {
    tr.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.field-chk-btn, .field-quick-inp, [data-quick-ka]')) return;
      selectEntity('circuit', tr.getAttribute('data-cid'), true);
    });
  });

  // Restore focus to next row's quick-entry input after Enter-triggered re-render
  if (_tablePendingQuickFocus) {
    const { attr, cid } = _tablePendingQuickFocus;
    _tablePendingQuickFocus = null;
    const target = Array.from(tbody.querySelectorAll(`input[${attr}]`)).find(el => el.getAttribute(attr) === cid);
    if (target) {
      target.focus();
      if (typeof target.select === 'function') target.select();
    }
  }
}
