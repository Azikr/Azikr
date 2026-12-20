// ===================================================================================
// v86 — CODESYS / IEC 61131-3 PLC Engineering Suite (plc_codesys.js)
//   1. Watch & Force Table (%IX / %QX, live BOOL / ET / PT / CV / PV, Force TRUE/FALSE)
//   2. Structured Text (ST) Auto-Compiler (PROGRAM PLC_PRG ... END_PROGRAM + .st export)
//   3. Interactive Industrial HMI Visualization Panel (live buttons, lamps, gauges, FB)
// ===================================================================================

let plcCodesysTab = 'watch';

function plcSafeIdent(tag) {
  let s = String(tag || 'VAR').trim().replace(/^-+/, '').replace(/[^A-Za-z0-9_]/g, '_');
  if (!s) s = 'VAR';
  if (/^[0-9]/.test(s)) s = 'V_' + s;
  return s;
}

function plcNormTag(tag) {
  return String(tag || '').trim().toUpperCase();
}

// Collect deduplicated inputs, outputs, timers, counters with PLC addresses (%IX/%QX)
function collectPlcVariables(scheme, sim) {
  const inputs = [];
  const outputs = [];
  const timers = [];
  const counters = [];
  const seenIn = new Set();
  const seenOut = new Set();

  let ixIdx = 0;
  let qxIdx = 0;

  (scheme.rungs || []).forEach((r, rIdx) => {
    const visitContact = (c) => {
      if (!c) return;
      if (isAutoControlledKind(c.kind)) return;
      const norm = plcNormTag(c.tag);
      if (!norm || seenIn.has(norm)) return;
      seenIn.add(norm);
      const addr = `%IX${Math.floor(ixIdx / 8)}.${ixIdx % 8}`;
      ixIdx++;
      const val = evalContactClosed(c, scheme, sim.coils || {});
      inputs.push({
        addr,
        tag: c.tag,
        norm,
        ident: plcSafeIdent(c.tag),
        kind: c.kind,
        label: c.label || c.tag,
        contact: c,
        value: Boolean(val),
        force: Object.prototype.hasOwnProperty.call(ctrlSimForces, norm) ? ctrlSimForces[norm] : undefined
      });
    };
    (r.contacts || []).forEach(c => {
      visitContact(c);
      if (typeof getAllParallelContacts === 'function') getAllParallelContacts(c).forEach(visitContact);
    });

    const out = r.output;
    if (!out) return;
    const norm = plcNormTag(out.tag);
    if (!norm || seenOut.has(norm)) return;
    seenOut.add(norm);
    const rr = sim.rungResults[rIdx] || { energized: false };
    const force = Object.prototype.hasOwnProperty.call(ctrlSimForces, norm) ? ctrlSimForces[norm] : undefined;

    if (out.kind === 'timer') {
      const mode = out.timerMode === 'TOF' ? 'TOF' : (out.timerMode === 'TP' ? 'TP' : 'TON');
      const pt = Math.max(1, Number(out.delaySec) || 3);
      const et = typeof ctrlSimTimerET[out.tag] === 'number' ? ctrlSimTimerET[out.tag] : 0;
      const q = Boolean(sim.timers && sim.timers[out.tag]);
      timers.push({
        addr: 'FB',
        tag: out.tag,
        norm,
        ident: plcSafeIdent(out.tag),
        mode,
        pt,
        et,
        q,
        inVal: Boolean(rr.energized),
        label: out.label || r.title || out.tag,
        out,
        force
      });
    } else if (out.kind === 'counter') {
      const mode = out.counterMode === 'CTD' ? 'CTD' : 'CTU';
      const pv = Math.max(1, Number(out.presetVal) || 3);
      const cv = typeof ctrlSimCounterCV[out.tag] === 'number' ? ctrlSimCounterCV[out.tag] : (mode === 'CTD' ? pv : 0);
      const q = Boolean(sim.counters && sim.counters[out.tag]);
      counters.push({
        addr: 'FB',
        tag: out.tag,
        norm,
        ident: plcSafeIdent(out.tag),
        mode,
        pv,
        cv,
        q,
        inVal: Boolean(rr.energized),
        label: out.label || r.title || out.tag,
        out,
        force
      });
    } else {
      const addr = `%QX${Math.floor(qxIdx / 8)}.${qxIdx % 8}`;
      qxIdx++;
      outputs.push({
        addr,
        tag: out.tag,
        norm,
        ident: plcSafeIdent(out.tag),
        kind: out.kind,
        color: out.color || '#2563eb',
        label: out.label || r.title || out.tag,
        value: Boolean(rr.energized),
        out,
        force
      });
    }
  });

  return { inputs, outputs, timers, counters };
}

// ---------- 1. Watch & Force Table ----------

function setPlcForce(normTag, mode) {
  if (mode === 'auto') {
    delete ctrlSimForces[normTag];
  } else if (mode === 'true') {
    ctrlSimForces[normTag] = true;
  } else if (mode === 'false') {
    ctrlSimForces[normTag] = false;
  }
  renderControlView();
}

function unforceAllPlc() {
  Object.keys(ctrlSimForces).forEach(k => delete ctrlSimForces[k]);
  renderControlView();
  showToast('🔓 כל האילוצים (Forces) שוחררו');
}

function resetAllPlcCounters() {
  const scheme = ensureControlScheme();
  (scheme.rungs || []).forEach(r => {
    if (r.output && r.output.kind === 'counter') {
      const pv = Math.max(1, Number(r.output.presetVal) || 3);
      ctrlSimCounterCV[r.output.tag] = r.output.counterMode === 'CTD' ? pv : 0;
      ctrlSimCounterQ[r.output.tag] = false;
      ctrlSimCounterPrevIn[r.output.tag] = false;
    }
  });
  renderControlView();
  showToast('↺ כל המונים אופסו');
}

function renderPlcForceButtons(norm, force) {
  const mk = (m, lbl, activeBg) => {
    const isAct = (m === 'auto' && force === undefined) || (m === 'true' && force === true) || (m === 'false' && force === false);
    const st = isAct
      ? `background:${activeBg};color:#ffffff;border-color:${activeBg};font-weight:800;`
      : 'background:var(--card);color:var(--muted-foreground);border-color:var(--border);';
    return `<button type="button" data-plc-force="${esc(norm)}" data-plc-fmode="${m}" style="${st}" class="px-1.5 py-0.5 rounded border text-[10px] font-mono">${lbl}</button>`;
  };
  return `<div class="inline-flex items-center gap-0.5">${mk('auto', 'AUTO', '#475569')}${mk('true', '1', '#d97706')}${mk('false', '0', '#dc2626')}</div>`;
}

function renderPlcWatchTab(scheme, sim) {
  const vars = collectPlcVariables(scheme, sim);
  const forcedCount = Object.keys(ctrlSimForces).length;
  const rows = [];

  const boolPill = (v, forced) => {
    const bg = forced !== undefined ? '#d97706' : (v ? '#16a34a' : '#64748b');
    return `<span style="background:${bg};color:#ffffff;" class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ltr-num">${v ? 'TRUE' : 'FALSE'}${forced !== undefined ? ' ⚡' : ''}</span>`;
  };

  vars.inputs.forEach(v => {
    rows.push(`<tr class="border-b border-[var(--border)]">
      <td class="py-1.5 px-2 font-mono ltr-num text-[11px]" style="color:#0284c7;">${esc(v.addr)}</td>
      <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(v.tag)} <span class="text-[10px] text-[var(--muted-foreground)]">(${esc(v.ident)})</span></td>
      <td class="py-1.5 px-2 font-mono text-[10.5px]">BOOL (IN)</td>
      <td class="py-1.5 px-2">${esc(v.label)}</td>
      <td class="py-1.5 px-2">${boolPill(v.value, v.force)}</td>
      <td class="py-1.5 px-2">${renderPlcForceButtons(v.norm, v.force)}</td>
    </tr>`);
  });

  vars.outputs.forEach(v => {
    rows.push(`<tr class="border-b border-[var(--border)]">
      <td class="py-1.5 px-2 font-mono ltr-num text-[11px]" style="color:#16a34a;">${esc(v.addr)}</td>
      <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(v.tag)} <span class="text-[10px] text-[var(--muted-foreground)]">(${esc(v.ident)})</span></td>
      <td class="py-1.5 px-2 font-mono text-[10.5px]">BOOL (OUT)</td>
      <td class="py-1.5 px-2">${esc(v.label)}</td>
      <td class="py-1.5 px-2">${boolPill(v.value, v.force)}</td>
      <td class="py-1.5 px-2">${renderPlcForceButtons(v.norm, v.force)}</td>
    </tr>`);
  });

  vars.timers.forEach(t => {
    rows.push(`<tr class="border-b border-[var(--border)]">
      <td class="py-1.5 px-2 font-mono ltr-num text-[11px]" style="color:#7c3aed;">FB</td>
      <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(t.tag)} <span class="text-[10px] text-[var(--muted-foreground)]">(${esc(t.ident)})</span></td>
      <td class="py-1.5 px-2 font-mono text-[10.5px] font-bold" style="color:#7c3aed;">${t.mode}</td>
      <td class="py-1.5 px-2">${esc(t.label)}</td>
      <td class="py-1.5 px-2 flex items-center gap-1.5 flex-wrap">${boolPill(t.q, t.force)} <span class="font-mono text-[10.5px] ltr-num px-1.5 py-0.5 rounded bg-[var(--secondary)]">ET:${t.et.toFixed(1)}s / PT:${t.pt}s</span></td>
      <td class="py-1.5 px-2">${renderPlcForceButtons(t.norm, t.force)}</td>
    </tr>`);
  });

  vars.counters.forEach(c => {
    rows.push(`<tr class="border-b border-[var(--border)]">
      <td class="py-1.5 px-2 font-mono ltr-num text-[11px]" style="color:#0284c7;">FB</td>
      <td class="py-1.5 px-2 font-mono font-bold ltr-num">${esc(c.tag)} <span class="text-[10px] text-[var(--muted-foreground)]">(${esc(c.ident)})</span></td>
      <td class="py-1.5 px-2 font-mono text-[10.5px] font-bold" style="color:#0284c7;">${c.mode}</td>
      <td class="py-1.5 px-2">${esc(c.label)}</td>
      <td class="py-1.5 px-2 flex items-center gap-1.5 flex-wrap">${boolPill(c.q, c.force)} <span class="font-mono text-[10.5px] ltr-num px-1.5 py-0.5 rounded bg-[var(--secondary)]">CV:${c.cv} / PV:${c.pv}</span> <button type="button" data-plc-creset="${esc(c.tag)}" class="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] text-[10px] font-bold">↺ R</button></td>
      <td class="py-1.5 px-2">${renderPlcForceButtons(c.norm, c.force)}</td>
    </tr>`);
  });

  const emptyMsg = !rows.length
    ? `<div class="p-6 text-center text-[var(--muted-foreground)]">הוסף ענפים ומגעים בסכמת הפיקוד כדי לצפות במשתני ה-PLC בזמן אמת.</div>`
    : `<div class="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)]">
        <table class="w-full text-right border-collapse text-xs">
          <thead>
            <tr class="bg-[var(--secondary)] text-[var(--muted-foreground)] border-b border-[var(--border)]">
              <th class="py-1.5 px-2">כתובת</th>
              <th class="py-1.5 px-2">תג / משתנה</th>
              <th class="py-1.5 px-2">טיפוס</th>
              <th class="py-1.5 px-2">תיאור</th>
              <th class="py-1.5 px-2">ערך חי (Live)</th>
              <th class="py-1.5 px-2">אילוץ (Force)</th>
            </tr>
          </thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>`;

  return `
    <div class="space-y-2.5">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2 text-xs">
          <span class="font-bold">👁️ טבלת Watch & Force חיה</span>
          ${forcedCount > 0 ? `<span style="background:#d97706;color:#ffffff;" class="px-2 py-0.5 rounded-full text-[10px] font-bold">⚡ ${forcedCount} משתנים מאולצים</span>` : `<span class="px-2 py-0.5 rounded-full bg-[var(--secondary)] text-[10px] text-[var(--muted-foreground)]">ללא אילוצים</span>`}
        </div>
        <div class="flex items-center gap-1.5">
          <button id="btn-plc-unforce-all" type="button" class="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] text-[11px] font-semibold">🔓 שחרר הכל (Unforce)</button>
          <button id="btn-plc-reset-counters" type="button" class="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] text-[11px] font-semibold">↺ אפס מונים</button>
          <button id="btn-plc-reset-sim" type="button" class="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] text-[11px] font-semibold">↺ איפוס PLC</button>
        </div>
      </div>
      ${emptyMsg}
    </div>
  `;
}

// ---------- 2. Structured Text (ST) Auto-Compiler (IEC 61131-3) ----------

function compileContactToST(c) {
  if (!c) return 'TRUE';
  if (c.kind === 'aux_no') return plcSafeIdent(c.coilRef || c.tag);
  if (c.kind === 'aux_nc') return `NOT ${plcSafeIdent(c.coilRef || c.tag)}`;
  if (c.kind === 'timer_aux_no') return `${plcSafeIdent(c.coilRef || c.tag)}.Q`;
  if (c.kind === 'timer_aux_nc') return `NOT ${plcSafeIdent(c.coilRef || c.tag)}.Q`;
  if (c.kind === 'counter_aux_no') return `${plcSafeIdent(c.coilRef || c.tag)}.Q`;
  if (c.kind === 'counter_aux_nc') return `NOT ${plcSafeIdent(c.coilRef || c.tag)}.Q`;
  if (c.kind === 'overload_no') return `NOT ${plcSafeIdent(c.linkTag || c.tag)}`;
  const id = plcSafeIdent(c.tag);
  // Physical NC contacts are wired closed at rest (TRUE when healthy/unpressed)
  return id;
}

function compileRungExprToST(contacts) {
  if (!contacts || !contacts.length) return 'TRUE';
  const seriesTerms = contacts.map(c => {
    const mainExpr = compileContactToST(c);
    const chains = typeof getParallelChains === 'function' ? getParallelChains(c) : [];
    if (!chains.length) return mainExpr;
    const branches = [mainExpr];
    chains.forEach(chain => {
      if (!chain || !chain.length) return;
      const chainExpr = chain.map(compileContactToST).join(' AND ');
      branches.push(chain.length > 1 ? `(${chainExpr})` : chainExpr);
    });
    return `(${branches.join(' OR ')})`;
  });
  return seriesTerms.join(' AND ');
}

function generateStructuredTextST(scheme) {
  const sim = evaluateControlScheme(scheme);
  const vars = collectPlcVariables(scheme, sim);
  const lines = [];
  const projName = (typeof state !== 'undefined' && state.meta && state.meta.projectName) ? state.meta.projectName : 'Azikr Control';

  lines.push(`(* ======================================================== *)`);
  lines.push(`(* IEC 61131-3 Structured Text — Generated by Azikr CAD     *)`);
  lines.push(`(* Project: ${projName} | Scheme: ${scheme.name || 'Control'} *)`);
  lines.push(`(* Compatible with CODESYS V3.5 / TwinCAT 3 / OpenPLC       *)`);
  lines.push(`(* ======================================================== *)`);
  lines.push(``);
  lines.push(`PROGRAM PLC_PRG`);
  lines.push(`VAR`);

  if (vars.inputs.length) {
    lines.push(`    (* Digital Inputs *)`);
    vars.inputs.forEach(v => {
      lines.push(`    ${v.ident} AT ${v.addr} : BOOL; (* ${v.tag} - ${v.label} *)`);
    });
  }
  if (vars.outputs.length) {
    lines.push(`    (* Digital Outputs / Coils *)`);
    vars.outputs.forEach(v => {
      lines.push(`    ${v.ident} AT ${v.addr} : BOOL; (* ${v.tag} - ${v.label} *)`);
    });
  }
  if (vars.timers.length) {
    lines.push(`    (* IEC 61131-3 Timers *)`);
    vars.timers.forEach(t => {
      lines.push(`    ${t.ident} : ${t.mode}; (* ${t.tag} - ${t.label}, PT=${t.pt}s *)`);
    });
  }
  if (vars.counters.length) {
    lines.push(`    (* IEC 61131-3 Counters *)`);
    vars.counters.forEach(c => {
      lines.push(`    ${c.ident} : ${c.mode}; (* ${c.tag} - ${c.label}, PV=${c.pv} *)`);
      lines.push(`    ${c.ident}_RST : BOOL; (* Manual Reset for ${c.tag} *)`);
    });
  }

  lines.push(`END_VAR`);
  lines.push(``);

  if (!(scheme.rungs || []).length) {
    lines.push(`(* Empty ladder — add rungs in the Control Schematic tab *)`);
  } else {
    (scheme.rungs || []).forEach((r, idx) => {
      const out = r.output || { tag: `-K${idx + 1}`, kind: 'coil', label: '' };
      const id = plcSafeIdent(out.tag);
      const expr = compileRungExprToST(r.contacts || []);
      lines.push(`(* Rung ${idx + 1}: ${r.title || out.label || out.tag} *)`);
      if (out.kind === 'timer') {
        const pt = Math.max(1, Number(out.delaySec) || 3);
        lines.push(`${id}(IN := ${expr}, PT := T#${pt}S);`);
      } else if (out.kind === 'counter') {
        const pv = Math.max(1, Number(out.presetVal) || 3);
        if (out.counterMode === 'CTD') {
          lines.push(`${id}(CD := ${expr}, LOAD := ${id}_RST, PV := ${pv});`);
        } else {
          lines.push(`${id}(CU := ${expr}, RESET := ${id}_RST, PV := ${pv});`);
        }
      } else {
        lines.push(`${id} := ${expr};`);
      }
      lines.push(``);
    });
  }

  lines.push(`END_PROGRAM`);
  return lines.join('\n');
}

function renderPlcStTab(scheme) {
  const code = generateStructuredTextST(scheme);
  return `
    <div class="space-y-2.5">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <strong class="text-xs">📝 קוד Structured Text (IEC 61131-3 / CODESYS V3.5)</strong>
          <div class="text-[10.5px] text-[var(--muted-foreground)]">נוצר אוטומטית מהסכמה החשמלית — מוכן להדבקה ישירה ב-CODESYS / TwinCAT / OpenPLC</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button id="btn-plc-copy-st" type="button" class="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-semibold">📋 העתק קוד ST</button>
          <button id="btn-plc-dl-st" type="button" class="px-3 py-1 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] text-[11px] font-semibold">⬇️ הורד .st</button>
        </div>
      </div>
      <pre id="plc-st-code" dir="ltr" class="p-3 rounded-xl font-mono text-[11.5px] leading-relaxed overflow-auto border border-[var(--border)]" style="background:#0f172a;color:#e2e8f0;max-height:58vh;white-space:pre;">${esc(code)}</pre>
    </div>
  `;
}

// ---------- 3. Interactive Industrial HMI Visualization Panel ----------

function renderPlcHmiTab(scheme, sim) {
  const vars = collectPlcVariables(scheme, sim);
  const hasAnything = vars.inputs.length || vars.outputs.length || vars.timers.length || vars.counters.length;
  if (!hasAnything) {
    return `<div class="p-8 text-center text-[var(--muted-foreground)]">הדף ריק — הוסף לחצנים, מגענים, נוריות, טיימרים או מונים כדי ליצור מסך HMI אוטומטי.</div>`;
  }

  // Operator controls (Pushbuttons, E-Stop, HOA Selector, Switches/Sensors)
  const controlsHtml = vars.inputs.map(v => {
    const c = v.contact;
    if (c.kind === 'estop_nc') {
      const engaged = !c.state;
      return `<div class="flex flex-col items-center gap-1.5 p-2.5 rounded-xl" style="background:#1e293b;border:1px solid #334155;min-width:110px;">
        <button type="button" data-hmi-cid="${esc(c.id)}" style="width:62px;height:62px;border-radius:999px;background:radial-gradient(circle at 35% 30%, #ef4444, #991b1b);border:4px solid #facc15;box-shadow:${engaged ? 'inset 0 4px 10px rgba(0,0,0,0.7)' : '0 5px 12px rgba(0,0,0,0.55)'};color:#ffffff;font-weight:900;font-size:10px;cursor:pointer;">E-STOP</button>
        <div class="font-mono text-[11px] font-bold ltr-num" style="color:#f8fafc;">${esc(v.tag)}</div>
        <div class="text-[10px] truncate max-w-[100px]" style="color:${engaged ? '#f87171' : '#94a3b8'};">${engaged ? 'לחוץ (מופסק)' : esc(v.label)}</div>
      </div>`;
    }
    if (c.kind === 'selector_hoa') {
      const pos = c.hoaPos || '0';
      const deg = pos === 'MAN' ? -45 : (pos === 'AUTO' ? 45 : 0);
      return `<div class="flex flex-col items-center gap-1.5 p-2.5 rounded-xl" style="background:#1e293b;border:1px solid #334155;min-width:118px;">
        <div class="flex items-center justify-between w-full text-[9px] font-mono px-1" style="color:#cbd5e1;"><span>MAN</span><span>0</span><span>AUTO</span></div>
        <button type="button" data-hmi-cid="${esc(c.id)}" style="width:54px;height:54px;border-radius:999px;background:#0f172a;border:3px solid #64748b;display:flex;align-items:center;justify-content:center;cursor:pointer;position:relative;">
          <span style="width:8px;height:36px;background:#e2e8f0;border-radius:4px;display:block;transform:rotate(${deg}deg);transition:transform .15s;"></span>
        </button>
        <div class="font-mono text-[11px] font-bold ltr-num" style="color:#38bdf8;">${esc(v.tag)} [${pos}]</div>
        <div class="text-[10px] truncate max-w-[104px]" style="color:#94a3b8;">${esc(v.label)}</div>
      </div>`;
    }
    if (c.kind === 'pb_no' || c.kind === 'pb_nc') {
      const isNc = c.kind === 'pb_nc';
      const pressed = isNc ? !c.state : Boolean(c.state);
      const grad = isNc
        ? 'radial-gradient(circle at 35% 30%, #f87171, #b91c1c)'
        : 'radial-gradient(circle at 35% 30%, #4ade80, #15803d)';
      return `<div class="flex flex-col items-center gap-1.5 p-2.5 rounded-xl" style="background:#1e293b;border:1px solid #334155;min-width:108px;">
        <button type="button" data-hmi-cid="${esc(c.id)}" style="width:56px;height:56px;border-radius:999px;background:${grad};border:3px solid #cbd5e1;box-shadow:${pressed ? 'inset 0 4px 10px rgba(0,0,0,0.65)' : '0 4px 10px rgba(0,0,0,0.45)'};color:#ffffff;font-weight:800;font-size:11px;cursor:pointer;">${isNc ? 'STOP' : 'START'}</button>
        <div class="font-mono text-[11px] font-bold ltr-num" style="color:#f8fafc;">${esc(v.tag)}</div>
        <div class="text-[10px] truncate max-w-[98px]" style="color:#94a3b8;">${esc(v.label)}</div>
      </div>`;
    }
    // Generic toggle / sensor / MCB / overload
    const isOn = v.value;
    return `<div class="flex flex-col items-center gap-1.5 p-2.5 rounded-xl" style="background:#1e293b;border:1px solid #334155;min-width:112px;">
      <button type="button" data-hmi-cid="${esc(c.id)}" style="width:68px;height:34px;border-radius:999px;background:${isOn ? '#16a34a' : '#475569'};border:2px solid #94a3b8;position:relative;cursor:pointer;transition:background .15s;">
        <span style="position:absolute;top:3px;${isOn ? 'right:4px;' : 'left:4px;'}width:24px;height:24px;border-radius:999px;background:#ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></span>
      </button>
      <div class="font-mono text-[11px] font-bold ltr-num" style="color:#f8fafc;">${esc(v.tag)}</div>
      <div class="text-[10px] truncate max-w-[100px]" style="color:${isOn ? '#4ade80' : '#94a3b8'};">${esc(v.label)}</div>
    </div>`;
  }).join('');

  // Pilot Lamps & Coils
  const indicatorsHtml = vars.outputs.map(v => {
    const col = v.color || (v.kind === 'coil' ? '#2563eb' : '#16a34a');
    const glow = v.value ? `0 0 18px ${col}, inset 0 0 8px rgba(255,255,255,0.6)` : 'inset 0 2px 6px rgba(0,0,0,0.6)';
    const bg = v.value ? col : '#334155';
    const icon = v.kind === 'horn' ? '🔊' : (v.kind === 'coil' ? '⚡' : '');
    return `<div class="flex flex-col items-center gap-1.5 p-2.5 rounded-xl" style="background:#1e293b;border:1px solid #334155;min-width:108px;">
      <div style="width:46px;height:46px;border-radius:999px;background:${bg};border:3px solid #94a3b8;box-shadow:${glow};display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:18px;transition:all .15s;">${icon}</div>
      <div class="font-mono text-[11px] font-bold ltr-num" style="color:#f8fafc;">${esc(v.tag)}</div>
      <div class="text-[10px] truncate max-w-[98px]" style="color:${v.value ? '#f8fafc' : '#94a3b8'};">${esc(v.label)}</div>
      <span style="background:${v.value ? '#16a34a' : '#475569'};color:#ffffff;" class="px-1.5 py-0.2 rounded font-mono text-[9.5px] font-bold">${v.value ? 'ON' : 'OFF'}</span>
    </div>`;
  }).join('');

  // 3-Phase Motor Gauge if contactor or power circuit exists
  const firstCoil = vars.outputs.find(o => o.kind === 'coil');
  let motorHtml = '';
  if (firstCoil || scheme.showPowerCircuit) {
    const running = firstCoil ? firstCoil.value : false;
    motorHtml = `<div class="flex flex-col items-center gap-1.5 p-2.5 rounded-xl" style="background:#1e293b;border:1px solid ${running ? '#16a34a' : '#334155'};min-width:124px;">
      <div style="width:54px;height:54px;border-radius:999px;background:${running ? '#16a34a' : '#0f172a'};border:3px solid ${running ? '#86efac' : '#64748b'};box-shadow:${running ? '0 0 18px rgba(22,163,74,0.65)' : 'none'};display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ffffff;font-family:monospace;font-weight:900;">
        <span style="font-size:14px;line-height:1;">M</span>
        <span style="font-size:9px;opacity:0.85;">3~</span>
      </div>
      <div class="font-mono text-[11px] font-bold ltr-num" style="color:#f8fafc;">${esc(firstCoil ? firstCoil.tag : '-M1')}</div>
      <span style="background:${running ? '#16a34a' : '#475569'};color:#ffffff;" class="px-2 py-0.5 rounded-full font-mono text-[9.5px] font-bold">${running ? 'RUNNING' : 'STOPPED'}</span>
    </div>`;
  }

  // Digital Timers & Counters Displays
  const fbHtml = [
    ...vars.timers.map(t => {
      const pct = Math.min(100, Math.round((t.et / Math.max(0.1, t.pt)) * 100));
      return `<div class="p-2.5 rounded-xl space-y-1.5" style="background:#0f172a;border:1px solid ${t.q ? '#16a34a' : '#4c1d95'};min-width:155px;">
        <div class="flex items-center justify-between text-[10.5px] font-mono">
          <span style="color:#c4b5fd;font-weight:800;">${esc(t.tag)} (${t.mode})</span>
          <span style="background:${t.q ? '#16a34a' : '#475569'};color:#ffffff;" class="px-1.5 rounded text-[9.5px] font-bold">Q:${t.q ? '1' : '0'}</span>
        </div>
        <div class="font-mono text-base font-bold ltr-num text-center py-1 rounded" style="background:#020617;color:#38bdf8;border:1px solid #1e293b;">${t.et.toFixed(1)}s / ${t.pt}s</div>
        <div style="height:6px;background:#1e293b;border-radius:999px;overflow:hidden;"><div style="width:${pct}%;height:100%;background:${t.q ? '#16a34a' : '#8b5cf6'};transition:width .1s;"></div></div>
      </div>`;
    }),
    ...vars.counters.map(c => {
      return `<div class="p-2.5 rounded-xl space-y-1.5" style="background:#0f172a;border:1px solid ${c.q ? '#16a34a' : '#0369a1'};min-width:155px;">
        <div class="flex items-center justify-between text-[10.5px] font-mono">
          <span style="color:#7dd3fc;font-weight:800;">${esc(c.tag)} (${c.mode})</span>
          <span style="background:${c.q ? '#16a34a' : '#475569'};color:#ffffff;" class="px-1.5 rounded text-[9.5px] font-bold">Q:${c.q ? '1' : '0'}</span>
        </div>
        <div class="font-mono text-lg font-bold ltr-num text-center py-1 rounded" style="background:#020617;color:#4ade80;border:1px solid #1e293b;">${c.cv} / ${c.pv}</div>
        <button type="button" data-plc-creset="${esc(c.tag)}" class="w-full py-0.5 rounded text-[10px] font-bold" style="background:#1e293b;color:#e2e8f0;border:1px solid #475569;cursor:pointer;">↺ RESET (${esc(c.tag)})</button>
      </div>`;
    })
  ].join('');

  return `
    <div class="rounded-xl p-3.5 space-y-3.5" style="background:linear-gradient(180deg, #0f172a 0%, #1e293b 100%);border:2px solid #334155;color:#f8fafc;">
      <div class="flex items-center justify-between border-b pb-2" style="border-color:#334155;">
        <div class="flex items-center gap-2">
          <span style="width:10px;height:10px;border-radius:999px;background:#22c55e;box-shadow:0 0 8px #22c55e;"></span>
          <strong class="text-xs font-mono">HMI OPERATOR PANEL — ${esc(scheme.name || 'PLC_PRG')}</strong>
        </div>
        <span class="text-[10px] font-mono" style="color:#94a3b8;">ONLINE • RUN</span>
      </div>
      ${controlsHtml ? `<div class="space-y-1.5">
        <div class="text-[10.5px] font-bold" style="color:#94a3b8;">🎛️ פיקוד וכניסות מפעיל (לחץ להפעלה חיה)</div>
        <div class="flex items-stretch gap-2.5 flex-wrap">${controlsHtml}</div>
      </div>` : ''}
      ${(indicatorsHtml || motorHtml) ? `<div class="space-y-1.5">
        <div class="text-[10.5px] font-bold" style="color:#94a3b8;">💡 חיוויים, מגענים ומנוע</div>
        <div class="flex items-stretch gap-2.5 flex-wrap">${motorHtml}${indicatorsHtml}</div>
      </div>` : ''}
      ${fbHtml ? `<div class="space-y-1.5">
        <div class="text-[10.5px] font-bold" style="color:#94a3b8;">⏱️ בלוקי פונקציה (Timers & Counters)</div>
        <div class="flex items-stretch gap-2.5 flex-wrap">${fbHtml}</div>
      </div>` : ''}
    </div>
  `;
}

// ---------- Modal Controller ----------

function openPlcCodesysModal(tab) {
  const modal = document.getElementById('plc-codesys-modal');
  if (!modal) return;
  if (tab) plcCodesysTab = tab;
  modal.classList.remove('hidden');
  refreshPlcCodesysModal();
}

function refreshPlcCodesysModal() {
  const modal = document.getElementById('plc-codesys-modal');
  const body = document.getElementById('plc-codesys-body');
  if (!modal || !body || modal.classList.contains('hidden')) return;

  modal.querySelectorAll('[data-plc-tab]').forEach(btn => {
    const isAct = btn.getAttribute('data-plc-tab') === plcCodesysTab;
    btn.style.background = isAct ? 'var(--primary)' : 'var(--background)';
    btn.style.color = isAct ? 'var(--primary-foreground)' : 'var(--foreground)';
    btn.style.borderColor = isAct ? 'var(--primary)' : 'var(--border)';
  });

  const scheme = ensureControlScheme();
  const sim = evaluateControlScheme(scheme);

  if (plcCodesysTab === 'watch') {
    body.innerHTML = renderPlcWatchTab(scheme, sim);
    body.querySelectorAll('[data-plc-force]').forEach(btn => {
      btn.addEventListener('click', () => {
        setPlcForce(btn.getAttribute('data-plc-force'), btn.getAttribute('data-plc-fmode'));
      });
    });
    const unf = document.getElementById('btn-plc-unforce-all');
    if (unf) unf.addEventListener('click', unforceAllPlc);
    const rCnt = document.getElementById('btn-plc-reset-counters');
    if (rCnt) rCnt.addEventListener('click', resetAllPlcCounters);
    const rSim = document.getElementById('btn-plc-reset-sim');
    if (rSim) rSim.addEventListener('click', resetControlSimulation);
  } else if (plcCodesysTab === 'st') {
    body.innerHTML = renderPlcStTab(scheme);
    const copyBtn = document.getElementById('btn-plc-copy-st');
    if (copyBtn) copyBtn.addEventListener('click', () => {
      const code = generateStructuredTextST(scheme);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => showToast('📋 קוד ST הועתק ללוח (CODESYS Ready)'));
      } else {
        showToast('📋 קוד ST מוכן');
      }
    });
    const dlBtn = document.getElementById('btn-plc-dl-st');
    if (dlBtn) dlBtn.addEventListener('click', () => {
      const code = generateStructuredTextST(scheme);
      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'PLC_PRG.st';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      showToast('⬇️ קובץ PLC_PRG.st הורד בהצלחה');
    });
  } else {
    body.innerHTML = renderPlcHmiTab(scheme, sim);
    body.querySelectorAll('[data-hmi-cid]').forEach(btn => {
      btn.addEventListener('click', () => toggleControlContactById(btn.getAttribute('data-hmi-cid')));
    });
  }

  body.querySelectorAll('[data-plc-creset]').forEach(btn => {
    btn.addEventListener('click', () => resetControlCounter(btn.getAttribute('data-plc-creset')));
  });
}

(function initPlcCodesysModal() {
  const modal = document.getElementById('plc-codesys-modal');
  if (!modal) return;
  const close = () => modal.classList.add('hidden');
  const bc = document.getElementById('btn-plc-codesys-close');
  const bcan = document.getElementById('btn-plc-codesys-cancel');
  if (bc) bc.addEventListener('click', close);
  if (bcan) bcan.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelectorAll('[data-plc-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      plcCodesysTab = btn.getAttribute('data-plc-tab') || 'watch';
      refreshPlcCodesysModal();
    });
  });
})();
