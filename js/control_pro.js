// ===================================================================================
// v84 — Control Schematics Pro Extensions (control_pro.js)
//   - 3-Phase Motor Power Circuit (L1/L2/L3 → Q → KM → F → M 3~) synced to -K1/-F2
//   - Automatic Wire Numbers + Terminal Strip (-X1) & Printable Wire List
//   - Control Hardware ↔ BOQ Auto-Sync (counts unique physical devices by IEC tag)
//   - Personal Saved Control Schemes ("הסכמות שלי" in localStorage)
// ===================================================================================

const CTRL_SAVED_STORAGE_KEY = 'azikr_saved_control_schemes_v1';

// ---------- 1. 3-Phase Synchronized Power Circuit SVG ----------

function generatePowerCircuitSVGSection(scheme, sim, yL1, yN, yOut, forExport) {
  const ink = '#111827';
  const muted = '#475569';
  const border = '#94a3b8';

  // Find first contactor coil (-K1) and first thermal overload (-F2)
  const firstCoilRung = (scheme.rungs || []).find(r => r.output && r.output.kind === 'coil');
  const kmTag = (firstCoilRung && firstCoilRung.output.tag) ? firstCoilRung.output.tag : '-K1';
  const kmEnergized = Boolean(sim && sim.coils && sim.coils[kmTag]);

  let ovTag = '-F2';
  let ovTripped = false;
  (scheme.rungs || []).forEach(r => {
    (r.contacts || []).forEach(c => {
      if (c.kind === 'overload_nc') { ovTag = c.tag; if (!c.state) ovTripped = true; }
      if (typeof getAllParallelContacts === 'function') {
        getAllParallelContacts(c).forEach(p => {
          if (p.kind === 'overload_nc') { ovTag = p.tag; if (!p.state) ovTripped = true; }
        });
      }
    });
  });

  const motorRunning = kmEnergized && !ovTripped;
  const xs = [68, 98, 128]; // L1, L2, L3 vertical columns
  const peX = 158;
  const phaseColors = ['#92400e', '#111827', '#6b7280']; // Israeli standard L1 brown, L2 black, L3 grey
  const liveColor = '#dc2626';

  let s = `<g class="ctrl-power-section">`;
  // Section divider box
  s += `<rect x="28" y="${yL1 - 18}" width="176" height="${yN - yL1 + 48}" rx="6" fill="#f8fafc" stroke="${border}" stroke-width="1" stroke-dasharray="4,3"/>`;
  s += ctrlHeText(116, yL1 - 5, 'center', `font-size="10" font-weight="800" fill="#1e293b"`, 'מעגל כוח 3×400V');

  const yTop = yL1 + 12;
  const yQ = yL1 + 56;
  const yKm = yL1 + 132;
  const yOv = yL1 + 206;
  const yMot = Math.max(yOv + 66, yOut - 12);

  // Top phase labels
  ['L1', 'L2', 'L3'].forEach((lbl, i) => {
    const col = phaseColors[i];
    s += `<text x="${xs[i]}" y="${yTop - 3}" text-anchor="middle" font-size="9" font-weight="800" font-family="monospace" fill="${col}">${lbl}</text>`;
    // Incoming to Q
    s += `<line x1="${xs[i]}" y1="${yTop + 2}" x2="${xs[i]}" y2="${yQ - 10}" stroke="${liveColor}" stroke-width="2"/>`;
    // Q breaker closed symbol
    s += `<line x1="${xs[i]}" y1="${yQ - 10}" x2="${xs[i]}" y2="${yQ + 10}" stroke="${liveColor}" stroke-width="2.2"/>`;
    s += `<line x1="${xs[i] - 3.5}" y1="${yQ - 13}" x2="${xs[i] + 3.5}" y2="${yQ - 6}" stroke="${liveColor}" stroke-width="1.5"/>`;
    s += `<line x1="${xs[i] + 3.5}" y1="${yQ - 13}" x2="${xs[i] - 3.5}" y2="${yQ - 6}" stroke="${liveColor}" stroke-width="1.5"/>`;
    // Q to KM
    s += `<line x1="${xs[i]}" y1="${yQ + 10}" x2="${xs[i]}" y2="${yKm - 10}" stroke="${liveColor}" stroke-width="2"/>`;
    // KM power contact (closes when kmEnergized!)
    const kmCol = kmEnergized ? liveColor : ink;
    if (kmEnergized) {
      s += `<line x1="${xs[i]}" y1="${yKm - 10}" x2="${xs[i]}" y2="${yKm + 10}" stroke="${liveColor}" stroke-width="2.4"/>`;
    } else {
      s += `<line x1="${xs[i]}" y1="${yKm + 10}" x2="${xs[i] - 9}" y2="${yKm - 8}" stroke="${ink}" stroke-width="2"/>`;
    }
    // KM to Overload
    const postKmCol = kmEnergized ? liveColor : ink;
    s += `<line x1="${xs[i]}" y1="${yKm + 10}" x2="${xs[i]}" y2="${yOv - 10}" stroke="${postKmCol}" stroke-width="${kmEnergized ? 2.2 : 1.6}"/>`;
    // Overload bimetallic heater element
    const ovCol = ovTripped ? '#d97706' : (motorRunning ? liveColor : ink);
    s += `<path d="M${xs[i]},${yOv - 10} L${xs[i]},${yOv - 5} L${xs[i] - 5},${yOv - 5} L${xs[i] - 5},${yOv + 5} L${xs[i]},${yOv + 5} L${xs[i]},${yOv + 10}" fill="none" stroke="${ovCol}" stroke-width="1.8"/>`;
    // Overload to Motor
    const motWireCol = motorRunning ? liveColor : ink;
    s += `<line x1="${xs[i]}" y1="${yOv + 10}" x2="${xs[i]}" y2="${yMot - 22}" stroke="${motWireCol}" stroke-width="${motorRunning ? 2.4 : 1.6}"/>`;
    // Terminal numbers
    s += `<text x="${xs[i] + 5}" y="${yKm - 12}" font-size="7.5" font-family="monospace" fill="${muted}">${i * 2 + 1}</text>`;
    s += `<text x="${xs[i] + 5}" y="${yKm + 18}" font-size="7.5" font-family="monospace" fill="${muted}">${i * 2 + 2}</text>`;
  });

  // Mechanical linkage dashed lines across 3 poles
  s += `<line x1="${xs[0] - 4}" y1="${yQ}" x2="${xs[2]}" y2="${yQ}" stroke="${muted}" stroke-width="1" stroke-dasharray="3,2"/>`;
  s += `<line x1="${xs[0] - 6}" y1="${yKm}" x2="${xs[2]}" y2="${yKm}" stroke="${muted}" stroke-width="1" stroke-dasharray="3,2"/>`;
  s += `<line x1="${xs[0] - 6}" y1="${yOv}" x2="${xs[2]}" y2="${yOv}" stroke="#d97706" stroke-width="1" stroke-dasharray="3,2"/>`;

  // PE line to motor
  s += `<text x="${peX}" y="${yTop - 3}" text-anchor="middle" font-size="8.5" font-weight="800" font-family="monospace" fill="#16a34a">PE</text>`;
  s += `<line x1="${peX}" y1="${yTop + 2}" x2="${peX}" y2="${yMot}" stroke="#16a34a" stroke-width="1.8" stroke-dasharray="5,3"/>`;
  s += `<line x1="${peX}" y1="${yMot}" x2="${xs[1] + 24}" y2="${yMot}" stroke="#16a34a" stroke-width="1.8" stroke-dasharray="5,3"/>`;

  // Device tags on right side of 3P stack
  s += `<text x="142" y="${yQ + 3}" font-size="9.5" font-weight="800" font-family="monospace" fill="${ink}">-Q1</text>`;
  s += `<text x="142" y="${yKm + 3}" font-size="9.5" font-weight="800" font-family="monospace" fill="${kmEnergized ? '#2563eb' : ink}">${esc(kmTag)}</text>`;
  s += `<text x="142" y="${yOv + 3}" font-size="9.5" font-weight="800" font-family="monospace" fill="${ovTripped ? '#dc2626' : ink}">${esc(ovTag)}</text>`;

  // 3-Phase Induction Motor symbol M 3~
  if (motorRunning) {
    s += `<circle cx="${xs[1]}" cy="${yMot}" r="30" fill="#16a34a" opacity="0.18"/>`;
  }
  s += `<circle cx="${xs[1]}" cy="${yMot}" r="23" fill="${motorRunning ? '#16a34a' : '#ffffff'}" stroke="${motorRunning ? '#15803d' : ink}" stroke-width="2.2"/>`;
  s += `<text x="${xs[1]}" y="${yMot - 2}" text-anchor="middle" font-size="13" font-weight="900" font-family="monospace" fill="${motorRunning ? '#ffffff' : ink}">M</text>`;
  s += `<text x="${xs[1]}" y="${yMot + 11}" text-anchor="middle" font-size="9" font-weight="700" font-family="monospace" fill="${motorRunning ? '#dcfce7' : muted}">3~</text>`;

  // Live status pill under motor
  const statusBg = ovTripped ? '#dc2626' : (motorRunning ? '#16a34a' : '#64748b');
  const statusTxt = ovTripped ? 'TRIP!' : (motorRunning ? 'RUNNING' : 'STOP');
  s += `<rect x="${xs[1] - 30}" y="${yMot + 28}" width="60" height="16" rx="8" fill="${statusBg}"/>`;
  s += `<text x="${xs[1]}" y="${yMot + 39}" text-anchor="middle" font-size="8.5" font-weight="800" font-family="monospace" fill="#ffffff">${statusTxt}</text>`;

  s += `</g>`;
  return s;
}

// ---------- 2. Automatic Wire List & Terminal Strip (-X1) ----------

function buildControlWireList(scheme) {
  const wires = [];
  const terminals = [];
  let wireNo = 1;
  let termNo = 1;

  (scheme.rungs || []).forEach((rung, rIdx) => {
    const col = `.${rIdx + 1}`;
    const contacts = rung.contacts || [];
    const out = rung.output || { tag: '-K', termIn: 'A1', termOut: 'A2', label: '' };
    let prevNode = `L1 (230V)`;

    contacts.forEach((c) => {
      const wId = `W${wireNo++}`;
      wires.push({ wire: wId, col, from: prevNode, to: `${c.tag}:${c.termIn || '13'}`, note: c.label || '' });
      // External field devices get terminal strip -X1 entries
      if (['pb_no', 'pb_nc', 'estop_nc', 'sw_no', 'selector_hoa', 'sensor_no', 'sensor_nc'].includes(c.kind)) {
        terminals.push({ term: `-X1:${termNo++}`, wire: wId, device: `${c.tag}:${c.termIn || '13'}`, desc: `${c.label || c.tag} (כניסה)` });
      }

      const chains = typeof getParallelChains === 'function' ? getParallelChains(c) : [];
      chains.forEach((chain) => {
        let pPrev = prevNode;
        chain.forEach((pc, pci) => {
          const pwId = pci === 0 ? wId : `W${wireNo++}`;
          if (pci > 0) {
            wires.push({ wire: pwId, col, from: pPrev, to: `${pc.tag}:${pc.termIn || '13'}`, note: `${pc.label || ''} (מקביל)` });
          } else {
            wires.push({ wire: wId, col, from: prevNode, to: `${pc.tag}:${pc.termIn || '13'}`, note: `${pc.label || ''} (מקביל)` });
          }
          if (['pb_no', 'pb_nc', 'estop_nc', 'sw_no', 'selector_hoa', 'sensor_no', 'sensor_nc'].includes(pc.kind)) {
            terminals.push({ term: `-X1:${termNo++}`, wire: pwId, device: `${pc.tag}:${pc.termIn || '13'}`, desc: `${pc.label || pc.tag} (מקביל)` });
          }
          pPrev = `${pc.tag}:${pc.termOut || '14'}`;
        });
      });

      prevNode = `${c.tag}:${c.termOut || '14'}`;
    });

    const outWire = `W${wireNo++}`;
    wires.push({ wire: outWire, col, from: prevNode, to: `${out.tag}:${out.termIn || 'A1'}`, note: out.label || '' });
    if (out.kind === 'lamp' || out.kind === 'horn') {
      terminals.push({ term: `-X1:${termNo++}`, wire: outWire, device: `${out.tag}:${out.termIn || 'X1'}`, desc: out.label || out.tag });
    }
    wires.push({ wire: 'N', col, from: `${out.tag}:${out.termOut || 'A2'}`, to: 'N (0V)', note: 'אפס משותף' });
  });

  return { wires, terminals };
}

function openControlWiresModal() {
  const modal = document.getElementById('ctrl-wires-modal');
  const body = document.getElementById('ctrl-wires-body');
  if (!modal || !body) return;
  const scheme = ensureControlScheme();
  const { wires, terminals } = buildControlWireList(scheme);

  body.innerHTML = `
    <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));">
      <div>
        <div class="font-bold text-xs mb-1.5">🔌 פס מהדקים חיצוני (-X1) — ${terminals.length} מהדקים</div>
        <table class="w-full text-xs border-collapse border border-[var(--border)]">
          <thead><tr class="bg-[var(--secondary)]"><th class="p-1.5 border border-[var(--border)]">מהדק</th><th class="p-1.5 border border-[var(--border)]">חוט</th><th class="p-1.5 border border-[var(--border)]">רכיב</th><th class="p-1.5 border border-[var(--border)]">תיאור</th></tr></thead>
          <tbody>
            ${terminals.length ? terminals.map(t => `<tr><td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num">${esc(t.term)}</td><td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(t.wire)}</td><td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(t.device)}</td><td class="p-1.5 border border-[var(--border)]">${esc(t.desc)}</td></tr>`).join('') : '<tr><td colspan="4" class="p-2 text-center text-[var(--muted-foreground)]">אין אביזרי שטח חיצוניים בסכמה</td></tr>'}
          </tbody>
        </table>
      </div>
      <div>
        <div class="font-bold text-xs mb-1.5">🧵 רשימת חיווט פנימי (Wire List) — ${wires.length} חוטים</div>
        <table class="w-full text-xs border-collapse border border-[var(--border)]">
          <thead><tr class="bg-[var(--secondary)]"><th class="p-1.5 border border-[var(--border)]">חוט</th><th class="p-1.5 border border-[var(--border)]">ענף</th><th class="p-1.5 border border-[var(--border)]">מ-</th><th class="p-1.5 border border-[var(--border)]">אל-</th></tr></thead>
          <tbody>
            ${wires.length ? wires.map(w => `<tr><td class="p-1.5 border border-[var(--border)] font-mono font-bold ltr-num">${esc(w.wire)}</td><td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(w.col)}</td><td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(w.from)}</td><td class="p-1.5 border border-[var(--border)] font-mono ltr-num">${esc(w.to)}</td></tr>`).join('') : '<tr><td colspan="4" class="p-2 text-center text-[var(--muted-foreground)]">הדף ריק — הוסף ענפי פיקוד</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

function printControlWireList() {
  const scheme = ensureControlScheme();
  const { wires, terminals } = buildControlWireList(scheme);
  setPrintPageOrientation('portrait');
  const host = document.getElementById('print-sheet-host');
  host.classList.remove('booklet-mode');
  host.innerHTML = `<div class="print-page" style="direction:rtl;">
    <h2 style="font-size:16px;font-weight:800;border-bottom:2px solid #0f172a;padding-bottom:4px;margin-bottom:8px;">טבלת מהדקים (-X1) ורשימת חיווט פיקוד — ${esc(state.meta.projectName || 'פרויקט')}</h2>
    <h3 style="font-size:13px;font-weight:700;margin:8px 0 4px;">פס מהדקים (-X1)</h3>
    <table class="print-tbl"><thead><tr><th>מהדק</th><th>מס׳ חוט</th><th>רכיב והדק</th><th>תיאור</th></tr></thead><tbody>
      ${terminals.length ? terminals.map(t => `<tr><td style="font-family:monospace;">${esc(t.term)}</td><td style="font-family:monospace;">${esc(t.wire)}</td><td style="font-family:monospace;">${esc(t.device)}</td><td>${esc(t.desc)}</td></tr>`).join('') : '<tr><td colspan="4">אין מהדקים</td></tr>'}
    </tbody></table>
    <h3 style="font-size:13px;font-weight:700;margin:12px 0 4px;">רשימת חיווט (Wire List)</h3>
    <table class="print-tbl"><thead><tr><th>חוט</th><th>ענף</th><th>מנקודה</th><th>אל נקודה</th><th>הערה</th></tr></thead><tbody>
      ${wires.map(w => `<tr><td style="font-family:monospace;">${esc(w.wire)}</td><td style="font-family:monospace;">${esc(w.col)}</td><td style="font-family:monospace;">${esc(w.from)}</td><td style="font-family:monospace;">${esc(w.to)}</td><td>${esc(w.note)}</td></tr>`).join('')}
    </tbody></table>
  </div>`;
  setTimeout(() => window.print(), 70);
}

// ---------- 3. Control Hardware ↔ BOQ Auto-Sync ----------

function computeControlBOQRows(targetBoard) {
  const b = targetBoard || state;
  const scheme = b && b.controlScheme;
  if (!scheme || !Array.isArray(scheme.rungs) || !scheme.rungs.length) return [];

  // Deduplicate physical devices by IEC tag so shared tags (-F2, -S1) count once!
  const devices = new Map();
  const reg = (tag, bucket) => {
    const norm = String(tag || '').trim().toUpperCase();
    if (!norm || devices.has(norm)) return;
    devices.set(norm, bucket);
  };

  scheme.rungs.forEach(r => {
    const out = r.output;
    if (out) {
      if (out.kind === 'timer') reg(out.tag, 'ctrl||timer');
      else if (out.kind === 'counter') reg(out.tag, 'ctrl||counter');
      else if (out.kind === 'lamp') reg(out.tag, 'ctrl||lamp');
      else if (out.kind === 'horn') reg(out.tag, 'ctrl||horn');
      else reg(out.tag, 'ctrl||coil');
    }
    const visit = (c) => {
      if (!c) return;
      if (c.kind === 'mcb_nc') reg(c.tag, 'ctrl||mcb');
      else if (c.kind === 'overload_nc') reg(c.tag, 'ctrl||overload');
      else if (c.kind === 'estop_nc') reg(c.tag, 'ctrl||estop');
      else if (c.kind === 'selector_hoa') reg(c.tag, 'ctrl||selector');
      else if (c.kind === 'pb_no' || c.kind === 'pb_nc' || c.kind === 'sw_no') reg(c.tag, 'ctrl||btn');
      else if (c.kind === 'timer_no') reg(c.tag, 'ctrl||timer');
      else if (c.kind === 'sensor_no' || c.kind === 'sensor_nc') reg(c.tag, 'ctrl||sensor');
    };
    (r.contacts || []).forEach(c => {
      visit(c);
      if (typeof getAllParallelContacts === 'function') getAllParallelContacts(c).forEach(visit);
    });
  });

  const labels = {
    'ctrl||coil':     'מגען פיקוד / כוח 230V AC (DIN)',
    'ctrl||timer':    'טיימר השהיה / שעון שבת (DIN)',
    'ctrl||counter':  'מונה פולסים דיגיטלי CTU/CTD (DIN)',
    'ctrl||lamp':     'נורית חיווי LED ללוח פיקוד (22mm)',
    'ctrl||horn':     'צופר / זמזם התראה ללוח פיקוד',
    'ctrl||mcb':      'מא״ז פיקוד 1P 6A (DIN)',
    'ctrl||overload': 'ממסר הגנה תרמית למנוע (Overload)',
    'ctrl||btn':      'לחצן פיקוד / מפסק 22mm (NO/NC)',
    'ctrl||estop':    'לחצן חירום פטרייה E-Stop (נעילה)',
    'ctrl||selector': 'בורר 3 מצבים (ידני / 0 / אוטומטי)',
    'ctrl||sensor':   'חיישן / מצוף / פוטוצל / תרמוסטט',
    'ctrl||power3p':  'מפסק מגן מנוע תלת-פאזי 3P (מעגל כוח)'
  };

  const counts = {};
  devices.forEach(bucket => { counts[bucket] = (counts[bucket] || 0) + 1; });
  if (scheme.showPowerCircuit) counts['ctrl||power3p'] = 1;

  return Object.keys(counts).map(key => ({
    key,
    label: labels[key] || 'רכיב פיקוד',
    qty: counts[key]
  }));
}

// ---------- 4. Personal Saved Control Schemes ("הסכמות שלי") ----------

function loadSavedControlSchemes() {
  try {
    const raw = localStorage.getItem(CTRL_SAVED_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function persistSavedControlSchemes(arr) {
  try { localStorage.setItem(CTRL_SAVED_STORAGE_KEY, JSON.stringify(arr)); } catch (e) {}
}

function saveCurrentControlScheme(customName) {
  const scheme = ensureControlScheme();
  if (!scheme.rungs.length) {
    showToast('הדף ריק — הוסף לפחות ענף אחד לפני שמירה');
    return;
  }
  const name = String(customName || '').trim() || scheme.name || `סכמת פיקוד ${new Date().toLocaleDateString('he-IL')}`;
  const list = loadSavedControlSchemes();
  const copy = JSON.parse(JSON.stringify(scheme));
  copy.name = name;
  list.unshift({
    id: uid('cs'),
    name,
    savedAt: new Date().toISOString().slice(0, 10),
    rungCount: copy.rungs.length,
    scheme: copy
  });
  persistSavedControlSchemes(list.slice(0, 40));
  renderSavedControlSchemesList();
  showToast(`💾 הסכמה "${name}" נשמרה ב-"הסכמות שלי"`);
}

function loadSavedControlSchemeById(id) {
  const found = loadSavedControlSchemes().find(s => s.id === id);
  if (!found || !found.scheme) return;
  ctrlSimCoils = {};
  if (typeof ctrlSimTimerDone !== 'undefined') Object.keys(ctrlSimTimerDone).forEach(k => delete ctrlSimTimerDone[k]);
  commitChange(() => {
    state.controlScheme = JSON.parse(JSON.stringify(found.scheme));
  });
  ctrlEditor.targetRungIdx = 0;
  ctrlEditor.selectedCid = null;
  ctrlEditor.selectedRungOutId = null;
  renderControlView();
  const modal = document.getElementById('ctrl-schemes-modal');
  if (modal) modal.classList.add('hidden');
  showToast(`📂 נטענה הסכמה "${found.name}"`);
}

function deleteSavedControlSchemeById(id) {
  const list = loadSavedControlSchemes().filter(s => s.id !== id);
  persistSavedControlSchemes(list);
  renderSavedControlSchemesList();
  showToast('🗑️ הסכמה הוסרה מהרשימה');
}

function renderSavedControlSchemesList() {
  const host = document.getElementById('ctrl-schemes-list');
  if (!host) return;
  const list = loadSavedControlSchemes();
  if (!list.length) {
    host.innerHTML = `<div class="p-4 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-lg">עדיין לא שמרת סכמות פיקוד אישיות.<br/>בנה סכמה למעלה ושמור אותה כאן לשימוש חוזר בפרויקטים הבאים!</div>`;
    return;
  }
  host.innerHTML = list.map(s => `
    <div class="flex items-center justify-between gap-2 p-2 rounded-lg border border-[var(--border)] bg-[var(--card)] text-xs">
      <div class="min-w-0">
        <div class="font-bold truncate">${esc(s.name)}</div>
        <div class="text-[10px] text-[var(--muted-foreground)] font-mono ltr-num">${esc(s.savedAt)} • ${s.rungCount} ענפים</div>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" data-cs-load="${esc(s.id)}" class="px-2.5 py-1 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold">טען</button>
        <button type="button" data-cs-del="${esc(s.id)}" class="px-2 py-1 rounded-md border border-[var(--border)] text-[var(--error)]">🗑️</button>
      </div>
    </div>
  `).join('');
  host.querySelectorAll('[data-cs-load]').forEach(b => b.addEventListener('click', () => loadSavedControlSchemeById(b.getAttribute('data-cs-load'))));
  host.querySelectorAll('[data-cs-del]').forEach(b => b.addEventListener('click', () => deleteSavedControlSchemeById(b.getAttribute('data-cs-del'))));
}

function openControlSchemesModal() {
  const modal = document.getElementById('ctrl-schemes-modal');
  if (!modal) return;
  const inp = document.getElementById('inp-ctrl-save-name');
  if (inp) inp.value = '';
  renderSavedControlSchemesList();
  modal.classList.remove('hidden');
}

// ---------- Init Pro Modals ----------
(function initControlProModals() {
  const wModal = document.getElementById('ctrl-wires-modal');
  const closeW = () => wModal && wModal.classList.add('hidden');
  ['btn-ctrl-wires-close', 'btn-ctrl-wires-cancel'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', closeW);
  });
  if (wModal) wModal.addEventListener('click', (e) => { if (e.target === wModal) closeW(); });
  const printW = document.getElementById('btn-ctrl-wires-print');
  if (printW) printW.addEventListener('click', () => { closeW(); printControlWireList(); });

  const sModal = document.getElementById('ctrl-schemes-modal');
  const closeS = () => sModal && sModal.classList.add('hidden');
  ['btn-ctrl-schemes-close', 'btn-ctrl-schemes-cancel'].forEach(id => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', closeS);
  });
  if (sModal) sModal.addEventListener('click', (e) => { if (e.target === sModal) closeS(); });
  const saveBtn = document.getElementById('btn-ctrl-save-scheme');
  if (saveBtn) saveBtn.addEventListener('click', () => {
    const inp = document.getElementById('inp-ctrl-save-name');
    saveCurrentControlScheme(inp ? inp.value : '');
    if (inp) inp.value = '';
  });
})();
