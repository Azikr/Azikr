// Azikr CAD — Shared Inspector & Tool Sub-Panels Renderer
'use strict';


// =========================================================================
// INSPECTOR PANEL RENDERER
// =========================================================================
function renderToolSubPanel(subId, badge, title, body, footer) {
  const btnCls = (active) => active
    ? 'px-2 py-1.5 rounded-lg font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors text-center'
    : 'px-2 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] transition-colors text-center';
  const rowBtnCls = (active) => active
    ? 'w-full px-2.5 py-2 rounded-lg font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors flex items-center justify-between'
    : 'w-full px-2.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] transition-colors flex items-center justify-between';

  const renderGridOrthoControls = () => `
    <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2">
      <div class="font-semibold" style="font-size:11px;">עזרי שרטוט ורשת</div>
      <button type="button" data-sub-ortho="1" class="${rowBtnCls(Boolean(ui.fpOrtho))}" style="font-size:11px;">
        <span>נעילת זווית Ortho (0°/45°/90°)</span>
        <span class="font-mono">${ui.fpOrtho ? 'פעיל ✓' : 'כבוי'}</span>
      </button>
      <div>
        <div class="text-[var(--muted-foreground)] mb-1" style="font-size:10.5px;">הצמדה לרשת</div>
        <div class="grid grid-cols-2 gap-1">
          ${[['0', 'חופשי'], ['0.05', '5 ס"מ'], ['0.1', '10 ס"מ'], ['0.25', '25 ס"מ']].map(([val, lbl]) => {
            const active = Math.abs((ui.fpGridSnapM || 0) - parseFloat(val)) < 0.001;
            return `<button type="button" data-sub-grid="${val}" class="${btnCls(active)}" style="font-size:11px;">${lbl}</button>`;
          }).join('')}
        </div>
      </div>
    </div>
  `;
  const bindGridOrthoControls = () => {
    const ob = body.querySelector('[data-sub-ortho]');
    if (ob) ob.addEventListener('click', () => {
      ui.fpOrtho = !ui.fpOrtho;
      showToast(ui.fpOrtho ? 'נעילת זווית Ortho (0° / 45° / 90°) הופעלה' : 'נעילת זווית Ortho בוטלה');
      renderInspector(analyzePanel());
    });
    body.querySelectorAll('[data-sub-grid]').forEach(b => {
      b.addEventListener('click', () => {
        ui.fpGridSnapM = parseFloat(b.getAttribute('data-sub-grid')) || 0;
        showToast(ui.fpGridSnapM > 0 ? `הצמדה לרשת: ${Math.round(ui.fpGridSnapM * 100)} ס"מ` : 'הצמדה לרשת: חופשי');
        renderInspector(analyzePanel());
      });
    });
  };

  const renderCircuitPickerHtml = (labelText) => {
    syncFpCircuitSelect();
    const ptCounts = new Map();
    getAllFloorPoints().forEach(({ pt }) => {
      if (pt.circuitId) ptCounts.set(pt.circuitId, (ptCounts.get(pt.circuitId) || 0) + 1);
    });
    const opts = `<option value="__new__" ${ui.fpCircuitId === '__new__' ? 'selected' : ''}>+ מעגל חדש בלוח (אוטומטי)</option>` +
      state.circuits.map((c, i) => {
        const cnt = ptCounts.get(c.id) || 0;
        const mark = cnt > 0 ? `✓ (${cnt})` : '○ טרם מוקם';
        return `<option value="${esc(c.id)}" ${ui.fpCircuitId === c.id ? 'selected' : ''}>Q${i + 1} — ${esc(c.name)} [${mark}]</option>`;
      }).join('');
    return `
      <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1">
        <label class="block font-semibold" style="font-size:11px;">${labelText}</label>
        <select id="sub-fp-circuit-select" class="w-full px-2 py-1.5 rounded-md bg-[var(--card)] border border-[var(--border)] text-xs">${opts}</select>
      </div>
    `;
  };
  const bindCircuitPicker = (syncSym) => {
    const sel = document.getElementById('sub-fp-circuit-select');
    if (sel) sel.addEventListener('change', (e) => {
      ui.fpCircuitId = e.target.value;
      if (syncSym) {
        const circ = state.circuits.find(c => c.id === ui.fpCircuitId);
        if (circ) ui.fpSymbol = defaultFpSymbolForCircuit(circ);
        renderInspector(analyzePanel());
      }
    });
  };

  // 1. SLD Display sub-panel
  if (subId === 'sld-view') {
    badge.textContent = 'תצוגה';
    title.textContent = 'תצוגת שרטוט';
    const tblEffective = !ui.sldCompact && Boolean(ui.showTable);
    body.innerHTML = `
      <div class="space-y-2">
        <button type="button" id="sub-sld-compact" class="${rowBtnCls(Boolean(ui.sldCompact))}" style="font-size:11.5px;">
          <span>מצב תצוגה קומפקטי (נקי)</span>
          <span class="font-mono">${ui.sldCompact ? 'קומפקטי ✓' : 'מלא'}</span>
        </button>
        <button type="button" id="sub-sld-paper" class="${rowBtnCls(Boolean(ui.paperMode))}" style="font-size:11.5px;">
          <span>נייר לבן (הדפסה)</span>
          <span class="font-mono">${ui.paperMode ? 'פעיל ✓' : 'כבוי'}</span>
        </button>
        <button type="button" id="sub-sld-table" class="${rowBtnCls(tblEffective)}" style="font-size:11.5px;${ui.sldCompact ? ' opacity:0.55;' : ''}">
          <span>טבלת נתונים מתחת לשרטוט</span>
          <span class="font-mono">${tblEffective ? 'מוצג ✓' : 'מוסתר'}</span>
        </button>
      </div>
    `;
    document.getElementById('sub-sld-compact').addEventListener('click', () => {
      setSldCompactMode(!ui.sldCompact);
    });
    document.getElementById('sub-sld-paper').addEventListener('click', () => {
      ui.paperMode = !ui.paperMode;
      renderAll();
    });
    document.getElementById('sub-sld-table').addEventListener('click', () => {
      if (typeof toggleSldDataTable === 'function') {
        toggleSldDataTable();
      } else if (ui.sldCompact) {
        ui.showTable = true;
        setSldCompactMode(false);
      } else {
        ui.showTable = !ui.showTable;
        renderAll();
        setTimeout(refreshSldForViewport, 20);
      }
    });
    return;
  }

  // 2. Electrical Panel Cabinet Config sub-panel
  if (subId === 'panel-config') {
    badge.textContent = 'ארון';
    title.textContent = 'תצורת ארון חשמל';
    const showWires = ui.panelShowWires !== false;
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold" style="font-size:11px;">מודולים בשורה (DIN)</div>
          <div class="grid grid-cols-3 gap-1">
            ${[12, 18, 24].map(n => `<button type="button" data-pcols="${n}" class="${btnCls(ui.panelCols === n)} font-mono ltr-num" style="font-size:11px;">${n}M</button>`).join('')}
          </div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold" style="font-size:11px;">מספר שורות בארון</div>
          <div class="grid grid-cols-3 gap-1">
            ${[[0, 'אוטומטי'], [1, '1'], [2, '2'], [3, '3'], [4, '4']].map(([n, lbl]) => `<button type="button" data-prows="${n}" class="${btnCls((ui.panelRows || 0) === n)}" style="font-size:11px;">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="space-y-1.5">
          <button type="button" id="sub-panel-labels" class="${rowBtnCls(Boolean(ui.panelShowLabels))}" style="font-size:11.5px;">
            <span>מדבקות זיהוי מעגלים</span>
            <span class="font-mono">${ui.panelShowLabels ? 'מוצג ✓' : 'מוסתר'}</span>
          </button>
          <button type="button" id="sub-panel-wires" class="${rowBtnCls(showWires)}" style="font-size:11.5px;">
            <span>חיווט ומהדקי אפס/הארקה</span>
            <span class="font-mono">${showWires ? 'מוצג ✓' : 'מוסתר'}</span>
          </button>
        </div>
      </div>
    `;
    body.querySelectorAll('[data-pcols]').forEach(b => b.addEventListener('click', () => {
      ui.panelCols = parseInt(b.getAttribute('data-pcols'), 10) || 18;
      renderPanelView();
      setTimeout(fitPanelToViewport, 20);
      renderInspector(analyzePanel());
    }));
    body.querySelectorAll('[data-prows]').forEach(b => b.addEventListener('click', () => {
      ui.panelRows = parseInt(b.getAttribute('data-prows'), 10) || 0;
      renderPanelView();
      setTimeout(fitPanelToViewport, 20);
      renderInspector(analyzePanel());
    }));
    document.getElementById('sub-panel-labels').addEventListener('click', () => {
      ui.panelShowLabels = !ui.panelShowLabels;
      renderPanelView();
      setTimeout(fitPanelToViewport, 20);
      renderInspector(analyzePanel());
    });
    document.getElementById('sub-panel-wires').addEventListener('click', () => {
      ui.panelShowWires = !(ui.panelShowWires !== false);
      renderPanelView();
      setTimeout(fitPanelToViewport, 20);
      renderInspector(analyzePanel());
    });
    return;
  }

  // 3. Electrical Panel Export & Print sub-panel
  if (subId === 'panel-export') {
    badge.textContent = 'ייצוא';
    title.textContent = 'ייצוא והדפסת לוח';
    body.innerHTML = `
      <div class="space-y-2">
        <button type="button" id="sub-panel-svg" class="${rowBtnCls(false)}" style="font-size:11.5px;">
          <span>הורד שרטוט חזית לוח (SVG)</span>
          <span class="text-[var(--muted-foreground)]" style="font-size:10.5px;">וקטורי</span>
        </button>
        <button type="button" id="sub-panel-print" class="${rowBtnCls(true)}" style="font-size:11.5px;">
          <span>הדפסת מדבקות לוח 1:1</span>
          <span class="font-mono">A4</span>
        </button>
      </div>
    `;
    document.getElementById('sub-panel-svg').addEventListener('click', exportPanelDinSvg);
    document.getElementById('sub-panel-print').addEventListener('click', printPanelLabels);
    return;
  }

  // 4. Floor Plan: Electrical Point Placement sub-buttons
  if (subId === 'fp-place') {
    badge.textContent = 'נקודה';
    title.textContent = 'הצבת נקודת חשמל';
    body.innerHTML = `
      <div class="space-y-2.5">
        ${renderCircuitPickerHtml('שיוך למעגל מהלוח:')}
        <div>
          <div class="font-semibold mb-1" style="font-size:11px;">בחר סוג נקודה / סמל תקני:</div>
          <div class="grid grid-cols-2 gap-1">
            ${FP_SYMBOLS.map(s => `<button type="button" data-sub-sym="${esc(s.id)}" title="${esc(s.label)}" class="${btnCls(ui.fpSymbol === s.id)} text-right leading-tight truncate" style="font-size:11px;">${esc(s.short || s.label)}</button>`).join('')}
          </div>
        </div>
      </div>
    `;
    bindCircuitPicker(true);
    body.querySelectorAll('[data-sub-sym]').forEach(b => b.addEventListener('click', () => {
      ui.fpSymbol = b.getAttribute('data-sub-sym');
      if (ui.fpTool !== 'place') setFpTool('place');
      renderInspector(analyzePanel());
    }));
    return;
  }

  // 5. Floor Plan: Opening sub-buttons
  if (subId === 'fp-opening') {
    badge.textContent = 'פתח';
    title.textContent = 'הצבת דלת / חלון';
    const opts = [
      { id: 'door', label: 'דלת', desc: 'כנף דלת נפתחת על קיר' },
      { id: 'window', label: 'חלון', desc: 'חלון חוץ / פנים על קיר' },
      { id: 'opening', label: 'פתח מעבר', desc: 'מעבר פתוח ללא כנף' }
    ];
    body.innerHTML = `
      <div class="space-y-1.5">
        <div class="text-[var(--muted-foreground)]" style="font-size:11px;">בחר סוג פתח ולחץ על כל קיר בתכנית:</div>
        ${opts.map(o => `
          <button type="button" data-sub-opening="${o.id}" class="${rowBtnCls(ui.fpOpeningType === o.id)} text-right" style="font-size:11.5px;">
            <span>${o.label}</span>
            <span style="font-size:10px; opacity:0.8;">${o.desc}</span>
          </button>
        `).join('')}
      </div>
    `;
    body.querySelectorAll('[data-sub-opening]').forEach(b => b.addEventListener('click', () => {
      ui.fpOpeningType = b.getAttribute('data-sub-opening');
      if (ui.fpTool !== 'opening') setFpTool('opening');
      renderInspector(analyzePanel());
    }));
    return;
  }

  // 6. Floor Plan: Furniture sub-buttons
  if (subId === 'fp-furn') {
    badge.textContent = 'ריהוט';
    title.textContent = 'הצבת ריהוט אדריכלי';
    const furnOpts = [
      ['kitchen', 'שיש מטבח + כיור'],
      ['sofa', 'ספה (סלון)'],
      ['table', 'פינת אוכל'],
      ['bed', 'מיטה זוגית'],
      ['wardrobe', 'ארון קיר'],
      ['toilet', 'אסלה'],
      ['shower', 'מקלחון / אמבטיה']
    ];
    body.innerHTML = `
      <div class="space-y-2">
        <div class="text-[var(--muted-foreground)]" style="font-size:11px;">בחר רהיט ולחץ בתוך חדר להצבה:</div>
        <div class="grid grid-cols-2 gap-1">
          ${furnOpts.map(([id, lbl]) => `<button type="button" data-sub-furn="${id}" class="${btnCls(ui.fpFurnType === id)} text-right leading-tight" style="font-size:11px;">${lbl}</button>`).join('')}
        </div>
      </div>
    `;
    body.querySelectorAll('[data-sub-furn]').forEach(b => b.addEventListener('click', () => {
      ui.fpFurnType = b.getAttribute('data-sub-furn');
      if (ui.fpTool !== 'furn') setFpTool('furn');
      renderInspector(analyzePanel());
    }));
    return;
  }

  // 7. Floor Plan: Conduit Polyline sub-buttons
  if (subId === 'fp-conduit') {
    badge.textContent = 'צנרת';
    title.textContent = 'שרטוט תוואי צנרת';
    const canFinish = Boolean(ui.fpPolyDraft && ui.fpPolyDraft.pts && ui.fpPolyDraft.pts.length >= 2);
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--muted-foreground)] leading-tight" style="font-size:11px;">
          לחץ נקודות עוקבות בתכנית לציור צנרת/כבל שבור. לסיום לחץ על הכפתור מטה או לחיצה כפולה.
        </div>
        <button type="button" id="btn-fp-finish-poly-sub" ${canFinish ? '' : 'disabled'} class="w-full px-2.5 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90 disabled:opacity-35">✓ סיים צנרת</button>
        ${renderCircuitPickerHtml('שיוך צנרת למעגל:')}
        ${renderGridOrthoControls()}
      </div>
    `;
    document.getElementById('btn-fp-finish-poly-sub').addEventListener('click', finishFpPolyDraft);
    bindCircuitPicker(false);
    bindGridOrthoControls();
    return;
  }

  // 8. Floor Plan: Wall sub-buttons
  if (subId === 'fp-wall') {
    badge.textContent = 'קיר';
    title.textContent = 'ציור קיר פנימי';
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--muted-foreground)] leading-tight" style="font-size:11px;">
          גרור על התכנית לציור קיר פנימי. נצמד אוטומטית לפינות קיימות (OSNAP).
        </div>
        ${renderGridOrthoControls()}
        <button type="button" id="sub-back-select" class="${rowBtnCls(false)}" style="font-size:11px;">
          <span>חזור לכלי בחירה</span><span>↩</span>
        </button>
      </div>
    `;
    bindGridOrthoControls();
    document.getElementById('sub-back-select').addEventListener('click', () => { setFpTool('select'); closeInspector(); });
    return;
  }

  // 9. Floor Plan: Wire / Measure / Note contextual sub-panels
  if (subId === 'fp-wire' || subId === 'fp-measure' || subId === 'fp-note') {
    const meta = {
      'fp-wire':    ['פיקוד', 'חיבור קו פיקוד', 'לחץ על נקודת מפסק ואז על גוף התאורה (או נקודת היעד) לציור קשת פיקוד תקנית.'],
      'fp-measure': ['מדידה', 'סרגל מדידה', 'לחץ וגרור בין כל 2 נקודות בתכנית למדידת מרחק מדויק במטרים.'],
      'fp-note':    ['הערה', 'הוספת הערת ביצוע', 'לחץ בכל מקום בתכנית להוספת הערת טקסט לשטח (למשל הנמכת גבס / הכנה לתלת-פאזי).']
    }[subId];
    badge.textContent = meta[0];
    title.textContent = meta[1];
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--muted-foreground)] leading-tight" style="font-size:11px;">${meta[2]}</div>
        ${subId === 'fp-measure' ? renderGridOrthoControls() : ''}
        <button type="button" id="sub-back-select" class="${rowBtnCls(false)}" style="font-size:11px;">
          <span>חזור לכלי בחירה</span><span>↩</span>
        </button>
      </div>
    `;
    if (subId === 'fp-measure') bindGridOrthoControls();
    document.getElementById('sub-back-select').addEventListener('click', () => { setFpTool('select'); closeInspector(); });
    return;
  }

  // 10. Floor Plan: Rooms & Apartment Templates sub-buttons
  if (subId === 'fp-rooms') {
    badge.textContent = 'חדרים';
    title.textContent = 'חדרים ותבניות דירה';
    const templates = [
      ['apt1', 'דירת חדר (~36 מ"ר)'],
      ['apt2', 'דירת 2 חדרים (~58 מ"ר)'],
      ['apt3', 'דירת 3 חדרים (~85 מ"ר)'],
      ['apt4', 'דירת 4 חדרים + ממ"ד (~106 מ"ר)'],
      ['apt5', 'דירת 5 חדרים + ממ"ד (~134 מ"ר)']
    ];
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" id="sub-fp-add-room" class="px-2 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90" style="font-size:11px;">+ הוסף חדר</button>
          <button type="button" id="sub-fp-autopop" class="px-2 py-2 rounded-lg border font-semibold text-[var(--primary)] bg-[var(--background)] hover:bg-[var(--secondary)]" style="font-size:11px; border-color:var(--primary);">⚡ אכלס נקודות</button>
        </div>
        <div class="space-y-1">
          <div class="font-semibold" style="font-size:11px;">טען תבנית דירה מוכנה:</div>
          ${templates.map(([id, lbl]) => `<button type="button" data-sub-tpl="${id}" class="${rowBtnCls(false)} text-right" style="font-size:11px;"><span>${lbl}</span><span class="text-[var(--muted-foreground)]">←</span></button>`).join('')}
        </div>
        <button type="button" data-sub-tpl="clear" class="w-full px-2.5 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium" style="font-size:11px;">נקה קומה נוכחית</button>
      </div>
    `;
    document.getElementById('sub-fp-add-room').addEventListener('click', addFpRoom);
    document.getElementById('sub-fp-autopop').addEventListener('click', runFpAutoPopulate);
    body.querySelectorAll('[data-sub-tpl]').forEach(b => b.addEventListener('click', () => applyFpTemplate(b.getAttribute('data-sub-tpl'))));
    return;
  }

  // 11. Floor Plan: Floors Management sub-buttons
  if (subId === 'fp-floors') {
    badge.textContent = 'קומות';
    title.textContent = 'ניהול קומות ומפלסים';
    const floors = ensureFloorPlans();
    const activeIdx = state.activeFloorIdx || 0;
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="space-y-1">
          <div class="font-semibold" style="font-size:11px;">בחר קומה פעילה:</div>
          ${floors.map((fl, i) => `
            <button type="button" data-sub-floor="${i}" class="${rowBtnCls(i === activeIdx)}" style="font-size:11.5px;">
              <span>${esc(fl.name)}</span>
              <span class="font-mono" style="opacity:0.8;">${fl.points.length} נק׳</span>
            </button>
          `).join('')}
        </div>
        <button type="button" id="sub-fp-add-floor" class="w-full px-2.5 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90" style="font-size:11.5px;">+ הוסף קומה חדשה</button>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" id="sub-fp-rename-floor" class="${btnCls(false)}" style="font-size:11px;">שנה שם</button>
          ${floors.length > 1 ? `<button type="button" id="sub-fp-del-floor" class="px-2 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium" style="font-size:11px;">מחק קומה</button>` : '<div></div>'}
        </div>
      </div>
    `;
    body.querySelectorAll('[data-sub-floor]').forEach(b => b.addEventListener('click', () => switchFpFloor(Number(b.getAttribute('data-sub-floor')))));
    document.getElementById('sub-fp-add-floor').addEventListener('click', addNewFpFloor);
    document.getElementById('sub-fp-rename-floor').addEventListener('click', renameCurrentFloor);
    const delBtn = document.getElementById('sub-fp-del-floor');
    if (delBtn) delBtn.addEventListener('click', deleteCurrentFloor);
    return;
  }

  // 12. Floor Plan: Layers & Display sub-buttons
  if (subId === 'fp-layers') {
    badge.textContent = 'שכבות';
    title.textContent = 'שכבות ותצוגה';
    const fp = ensureFloorPlan();
    const locks = ui.fpLocks || {};
    const vis = ui.fpVis || {};
    const elecModeOn = Boolean(locks.structure && locks.furniture);
    syncFpCircuitSelect();
    const layersDef = [
      { k: 'structure',   label: 'שלד (חדרים/קירות)', hasVis: false },
      { k: 'furniture',   label: 'ריהוט אדריכלי',     hasVis: true  },
      { k: 'electrical',  label: 'חשמל ופיקוד',       hasVis: true, visKey: 'wires' },
      { k: 'annotations', label: 'הערות ומדידות',     hasVis: true  }
    ];
    body.innerHTML = `
      <div class="space-y-2.5">
        <button type="button" id="sub-fp-elec-mode" class="${rowBtnCls(elecModeOn)}" style="font-size:11px;">
          <span>${elecModeOn ? '🔓 שחרר נעילת שלד + ריהוט' : '⚡ נעל שלד + ריהוט (עבודת חשמל)'}</span>
        </button>
        <div class="space-y-1">
          ${layersDef.map(l => {
            const isLocked = Boolean(locks[l.k]);
            const vk = l.visKey || l.k;
            const shown = vis[vk] !== false;
            return `
              <div class="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
                <span class="font-medium truncate" style="font-size:11px;">${l.label}</span>
                <div class="flex items-center gap-1 shrink-0">
                  ${l.hasVis ? `<button type="button" data-sub-vis="${vk}" class="px-1.5 py-0.5 rounded border border-[var(--border)] ${shown ? 'bg-[var(--card)]' : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'}">${shown ? '👁️' : '🚫'}</button>` : ''}
                  <button type="button" data-sub-lock="${l.k}" class="px-1.5 py-0.5 rounded ${isLocked ? 'bg-[var(--warning)] text-white font-bold' : 'border border-[var(--border)] bg-[var(--card)]'}">${isLocked ? '🔒' : '🔓'}</button>
                </div>
              </div>
            `;
          }).join('')}
          <button type="button" id="sub-fp-layers-reset" class="w-full text-[var(--primary)] py-1 rounded hover:bg-[var(--secondary)] font-medium" style="font-size:11px;">שחרר והצג הכל</button>
        </div>
        ${renderGridOrthoControls()}
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2">
          <div>
            <div class="font-semibold mb-1" style="font-size:11px;">ערכת צבע:</div>
            <div class="grid grid-cols-3 gap-1">
              ${[['phase', 'פאזות'], ['system', 'מערכות'], ['mono', 'ש/ל']].map(([id, lbl]) => `<button type="button" data-sub-color="${id}" class="${btnCls((ui.fpColorMode || 'phase') === id)}" style="font-size:11px;">${lbl}</button>`).join('')}
            </div>
          </div>
          <div>
            <label class="block font-semibold mb-1" style="font-size:11px;">הדגש מעגל בודד:</label>
            <select id="sub-fp-spotlight" class="w-full px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] text-xs">
              <option value="">🔍 כל המעגלים</option>
              ${state.circuits.map((c, i) => `<option value="${esc(c.id)}" ${ui.fpSpotlightCircId === c.id ? 'selected' : ''}>🔍 Q${i + 1} — ${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-2 gap-1">
            <button type="button" id="sub-fp-dims" class="${btnCls(fp.showDims !== false)}" style="font-size:11px;">מידות ${fp.showDims !== false ? '✓' : ''}</button>
            <button type="button" id="sub-fp-lines" class="${btnCls(Boolean(fp.showLines))}" style="font-size:11px;">קווי מעגל ${fp.showLines ? '✓' : ''}</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('sub-fp-elec-mode').addEventListener('click', () => {
      const both = !(ui.fpLocks.structure && ui.fpLocks.furniture);
      ui.fpLocks.structure = both;
      ui.fpLocks.furniture = both;
      renderFloorPlan();
      renderInspector(analyzePanel());
    });
    body.querySelectorAll('[data-sub-lock]').forEach(b => b.addEventListener('click', () => {
      const k = b.getAttribute('data-sub-lock');
      ui.fpLocks[k] = !ui.fpLocks[k];
      renderFloorPlan();
      renderInspector(analyzePanel());
    }));
    body.querySelectorAll('[data-sub-vis]').forEach(b => b.addEventListener('click', () => {
      const k = b.getAttribute('data-sub-vis');
      ui.fpVis[k] = !(ui.fpVis[k] !== false);
      renderFloorPlan();
      renderInspector(analyzePanel());
    }));
    document.getElementById('sub-fp-layers-reset').addEventListener('click', () => {
      ui.fpLocks = { structure: false, furniture: false, electrical: false, annotations: false };
      ui.fpVis = { furniture: true, wires: true, annotations: true };
      renderFloorPlan();
      renderInspector(analyzePanel());
      showToast('כל השכבות שוחררו ומוצגות');
    });
    bindGridOrthoControls();
    body.querySelectorAll('[data-sub-color]').forEach(b => b.addEventListener('click', () => {
      ui.fpColorMode = b.getAttribute('data-sub-color');
      renderFloorPlan();
      renderInspector(analyzePanel());
    }));
    document.getElementById('sub-fp-spotlight').addEventListener('change', (e) => {
      ui.fpSpotlightCircId = e.target.value;
      renderFloorPlan();
    });
    document.getElementById('sub-fp-dims').addEventListener('click', () => {
      commitChange(() => { ensureFloorPlan().showDims = !(ensureFloorPlan().showDims !== false); });
    });
    document.getElementById('sub-fp-lines').addEventListener('click', () => {
      commitChange(() => { ensureFloorPlan().showLines = !ensureFloorPlan().showLines; });
    });
    return;
  }

  // 13. Floor Plan: Background & Scale sub-buttons
  if (subId === 'fp-bg') {
    badge.textContent = 'רקע';
    title.textContent = 'רקע וקנה מידה';
    const fp = ensureFloorPlan();
    const opVal = typeof fp.bgOpacity === 'number' ? fp.bgOpacity : 0.45;
    body.innerHTML = `
      <div class="space-y-2.5">
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <span class="text-[var(--muted-foreground)]" style="font-size:11px;">קנה מידה נוכחי</span>
          <span id="fp-scale-badge-sub" class="font-mono ltr-num font-bold" style="font-size:11px;">1m=${Math.round(fpPxPerM(fp))}px</span>
        </div>
        <button type="button" id="sub-fp-bg-upload" class="${rowBtnCls(false)}" style="font-size:11.5px;">
          <span>העלה תמונת רקע (תכנית אדריכל)</span><span>🖼</span>
        </button>
        <button type="button" id="sub-fp-calibrate" class="${rowBtnCls(ui.fpTool === 'calibrate')}" style="font-size:11.5px;">
          <span>כיול קנה מידה על קיר ידוע</span><span>🎯</span>
        </button>
        ${fp.bgImage ? `
          <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
            <div class="flex items-center justify-between" style="font-size:11px;">
              <span class="text-[var(--muted-foreground)]">שקיפות רקע</span>
              <span id="sub-fp-op-val" class="font-mono ltr-num font-semibold">${Math.round(opVal * 100)}%</span>
            </div>
            <input id="sub-fp-bg-opacity" type="range" min="0.15" max="0.9" step="0.05" value="${opVal}" class="w-full accent-[var(--primary)]" />
          </div>
          <button type="button" id="sub-fp-bg-clear" class="w-full px-2.5 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium" style="font-size:11px;">הסר תמונת רקע</button>
        ` : ''}
      </div>
    `;
    document.getElementById('sub-fp-bg-upload').addEventListener('click', () => {
      const inp = document.getElementById('input-fp-bg');
      if (inp) inp.click();
    });
    document.getElementById('sub-fp-calibrate').addEventListener('click', () => {
      if (ui.fpTool === 'calibrate') setFpTool('select');
      else {
        setFpTool('calibrate');
        showToast('גרור קו לאורך קיר בעל אורך ידוע לכיול קנה המידה');
      }
      renderInspector(analyzePanel());
    });
    const opInp = document.getElementById('sub-fp-bg-opacity');
    if (opInp) opInp.addEventListener('input', (e) => {
      const val = Math.max(0.15, Math.min(0.9, parseFloat(e.target.value) || 0.45));
      ensureFloorPlan().bgOpacity = val;
      const lbl = document.getElementById('sub-fp-op-val');
      if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
      renderFloorPlan();
    });
    const clrBtn = document.getElementById('sub-fp-bg-clear');
    if (clrBtn) clrBtn.addEventListener('click', () => {
      commitChange(() => { ensureFloorPlan().bgImage = ''; });
      showToast('תמונת הרקע הוסרה');
    });
    return;
  }
}

function renderInspector(analysis) {
  const badge = document.getElementById('inspector-badge');
  const title = document.getElementById('inspector-title');
  const body = document.getElementById('inspector-body');
  const footer = document.getElementById('inspector-footer');
  if (footer) {
    footer.classList.add('hidden');
    footer.innerHTML = '';
  }

  if (ui.selection.kind === 'tool-sub') {
    renderToolSubPanel(ui.selection.id, badge, title, body, footer);
    return;
  }

  if (ui.selection.kind === 'smart-circuit') {
    badge.textContent = '⚡ חדש';
    title.textContent = 'הוספת מעגל חדש';
    body.innerHTML = `
      <div class="space-y-2.5">
        <div>
          <div class="font-semibold mb-1" style="font-size:11px;">1. סוג צרכן (תקינה ישראלית):</div>
          <div id="sc-presets-grid" class="grid grid-cols-2 gap-1">
            ${SMART_CIRCUIT_PRESETS.map(p => `<button type="button" data-sc-preset="${esc(p.id)}" class="px-1.5 py-1.5 rounded-lg text-right leading-tight border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] transition-colors" style="font-size:11px;">${esc(p.label)}</button>`).join('')}
          </div>
        </div>
        <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2">
          <div class="font-semibold" style="font-size:11px;">2. נתוני התקנה:</div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1" style="font-size:10.5px;">שם המעגל</label>
            <input id="inp-sc-name" type="text" class="w-full px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] text-xs" />
          </div>
          <div class="space-y-2">
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1" style="font-size:10.5px;">הספק (kW)</label>
              <input id="inp-sc-kw" type="number" step="0.1" min="0.1" max="100" class="w-full px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] font-mono ltr-num text-xs" />
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1" style="font-size:10.5px;">אורך כבל (מ׳)</label>
              <input id="inp-sc-len" type="number" step="1" min="1" max="300" value="18" class="w-full px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] font-mono ltr-num text-xs" />
            </div>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1" style="font-size:10.5px;">חומר מוליך</label>
            <select id="inp-sc-cond" class="w-full px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)] text-xs">
              <option value="Cu">נחושת (Cu)</option>
              <option value="Al">אלומיניום (Al)</option>
            </select>
          </div>
        </div>
        <div id="sc-preview-card" class="p-2 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-1.5"></div>
      </div>
    `;
    if (footer) {
      footer.classList.remove('hidden');
      footer.innerHTML = `
        <div class="flex items-center gap-1.5">
          <button id="btn-sc-add" type="button" class="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-semibold hover:opacity-90">+ הוסף מעגל ללוח</button>
          <button id="btn-sc-cancel" type="button" class="px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] text-xs font-medium">ביטול</button>
        </div>
      `;
    }
    body.querySelectorAll('[data-sc-preset]').forEach(btn => {
      btn.addEventListener('click', () => selectSmartPreset(btn.getAttribute('data-sc-preset')));
    });
    ['inp-sc-name', 'inp-sc-kw', 'inp-sc-len', 'inp-sc-cond'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', renderSmartCircuitPreview);
        el.addEventListener('change', renderSmartCircuitPreview);
      }
    });
    const addBtn = document.getElementById('btn-sc-add');
    if (addBtn) addBtn.addEventListener('click', addSmartCircuitFromSidebar);
    const cancelBtn = document.getElementById('btn-sc-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', closeInspector);
    selectSmartPreset(activeSmartPresetId || 'sockets');
    return;
  }

  if (ui.selection.kind === 'none') {
    badge.textContent = 'לוח';
    title.textContent = 'מאפיינים';
    body.innerHTML = '<div class="py-8 text-center text-[var(--muted-foreground)]">בחר מעגל, קבוצת פחת או רכיב בתכנית הבית לעריכה.</div>';
    return;
  }

  if (ui.selection.kind === 'fp-multi') {
    const fp = ensureFloorPlan();
    const items = (ui.fpMultiSel || []).slice();
    if (items.length === 0) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const selPts = items.filter(i => i.kind === 'point').map(i => fp.points.find(p => p.id === i.id)).filter(Boolean);
    badge.textContent = `${items.length} נבחרו`;
    title.textContent = 'פעולות קבוצתיות (בחירה מרובה)';

    body.innerHTML = `
      <div class="space-y-3">
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--muted-foreground)]">
          נבחרו <strong class="text-[var(--foreground)] font-mono">${items.length}</strong> רכיבים (${selPts.length} נקודות חשמל). ניתן לגרור יחד, להזיז בחיצים או להחיל פעולה קבוצתית:
        </div>
        ${selPts.length > 0 ? `
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2">
            <div class="font-semibold">⚡ עריכה מרוכזת ל-${selPts.length} נקודות</div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">שייך הכל למעגל</label>
              <div class="flex gap-1.5">
                <select id="inp-fpm-circ" class="flex-1 px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)]">
                  <option value="">בחר מעגל...</option>
                  ${state.circuits.map((c, i) => `<option value="${esc(c.id)}">Q${i + 1} — ${esc(c.name)}</option>`).join('')}
                </select>
                <button id="btn-fpm-apply-circ" type="button" class="px-2.5 py-1 rounded bg-[var(--primary)] text-[var(--primary-foreground)] font-medium">החל</button>
              </div>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">גובה התקנה אחיד (ס"מ)</label>
              <div class="flex gap-1.5">
                <input id="inp-fpm-height" type="text" placeholder="h=30 / h=110" class="flex-1 px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono ltr-num" />
                <button id="btn-fpm-apply-h" type="button" class="px-2.5 py-1 rounded bg-[var(--primary)] text-[var(--primary-foreground)] font-medium">החל</button>
              </div>
            </div>
          </div>
        ` : ''}
        ${selPts.length >= 2 ? `
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-2">
            <div class="font-semibold">✨ יישור ופיזור (${selPts.length} נקודות)</div>
            <div class="grid gap-1.5" style="grid-template-columns:repeat(3, minmax(0, 1fr));">
              <button type="button" data-fpm-align="left" class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]">⫤ שמאל</button>
              <button type="button" data-fpm-align="centerH" class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]">⫦ מרכז X</button>
              <button type="button" data-fpm-align="right" class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]">⫥ ימין</button>
              <button type="button" data-fpm-align="top" class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]">⫨ למעלה</button>
              <button type="button" data-fpm-align="centerV" class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]">⫪ מרכז Y</button>
              <button type="button" data-fpm-align="bottom" class="px-1.5 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)]">⫩ למטה</button>
            </div>
            <div class="flex gap-1.5">
              <button id="btn-fpm-dist-h" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↔ פזר אופקית</button>
              <button id="btn-fpm-dist-v" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↕ פזר אנכית</button>
            </div>
          </div>
        ` : ''}
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold">🪞 שיקוף מראה (Mirror)</div>
          <div class="flex gap-1.5">
            <button id="btn-fpm-mirror-x" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↔ שיקוף אופקי</button>
            <button id="btn-fpm-mirror-y" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↕ שיקוף אנכי</button>
          </div>
        </div>
        <div class="pt-3 border-t border-[var(--border)] flex flex-col gap-2">
          <button id="btn-fpm-dup" type="button" class="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">📋 שכפל קבוצה (Ctrl+D)</button>
          <button id="btn-fpm-clear" type="button" class="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)]">נקה בחירה (Esc)</button>
          <button id="btn-fpm-del" type="button" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק הכל (${items.length})</button>
        </div>
      </div>
    `;

    const applyCirc = document.getElementById('btn-fpm-apply-circ');
    if (applyCirc) {
      applyCirc.addEventListener('click', () => {
        const cid = document.getElementById('inp-fpm-circ').value;
        if (!cid) return;
        const ids = new Set(selPts.map(p => p.id));
        commitChange(() => {
          ensureFloorPlan().points.forEach(p => { if (ids.has(p.id)) p.circuitId = cid; });
        });
        showToast(`שויכו ${ids.size} נקודות למעגל הנבחר`);
      });
    }
    const applyH = document.getElementById('btn-fpm-apply-h');
    if (applyH) {
      applyH.addEventListener('click', () => {
        const val = document.getElementById('inp-fpm-height').value.trim();
        const ids = new Set(selPts.map(p => p.id));
        commitChange(() => {
          ensureFloorPlan().points.forEach(p => { if (ids.has(p.id)) p.height = val; });
        });
        showToast(`עודכן גובה ל-${ids.size} נקודות`);
      });
    }
    body.querySelectorAll('[data-fpm-align]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-fpm-align');
        const ids = new Set(selPts.map(p => p.id));
        commitChange(() => {
          const curFp = ensureFloorPlan();
          alignFpPoints(curFp, curFp.points.filter(p => ids.has(p.id)), mode);
        });
        showToast('הנקודות יושרו בהצלחה!');
      });
    });
    const fpmDistH = document.getElementById('btn-fpm-dist-h');
    if (fpmDistH) fpmDistH.addEventListener('click', () => {
      const ids = new Set(selPts.map(p => p.id));
      commitChange(() => { const curFp = ensureFloorPlan(); distributeFpPoints(curFp, curFp.points.filter(p => ids.has(p.id)), 'h'); });
      showToast('הנקודות פוזרו אופקית!');
    });
    const fpmDistV = document.getElementById('btn-fpm-dist-v');
    if (fpmDistV) fpmDistV.addEventListener('click', () => {
      const ids = new Set(selPts.map(p => p.id));
      commitChange(() => { const curFp = ensureFloorPlan(); distributeFpPoints(curFp, curFp.points.filter(p => ids.has(p.id)), 'v'); });
      showToast('הנקודות פוזרו אנכית!');
    });
    document.getElementById('btn-fpm-mirror-x').addEventListener('click', () => {
      commitChange(() => { mirrorFpSelection(ensureFloorPlan(), ui.fpMultiSel, 'x'); });
      showToast('בוצע שיקוף אופקי לקבוצה!');
    });
    document.getElementById('btn-fpm-mirror-y').addEventListener('click', () => {
      commitChange(() => { mirrorFpSelection(ensureFloorPlan(), ui.fpMultiSel, 'y'); });
      showToast('בוצע שיקוף אנכי לקבוצה!');
    });
    document.getElementById('btn-fpm-dup').addEventListener('click', () => duplicateFpMultiSelection());
    document.getElementById('btn-fpm-clear').addEventListener('click', () => {
      ui.fpMultiSel = [];
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      renderFloorPlan();
    });
    document.getElementById('btn-fpm-del').addEventListener('click', () => deleteFpMultiSelection());
    return;
  }

  if (ui.selection.kind === 'fp-point') {
    const fp = ensureFloorPlan();
    const pxM = fpPxPerM(fp);
    const pIdx = fp.points.findIndex(p => p.id === ui.selection.id);
    if (pIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const pt = fp.points[pIdx];
    const symObj = FP_SYMBOLS.find(s => s.id === pt.symbol) || FP_SYMBOLS[0];
    const cIdx = state.circuits.findIndex(c => c.id === pt.circuitId);
    const linkedCirc = cIdx >= 0 ? state.circuits[cIdx] : null;
    const sameCircCount = linkedCirc ? fp.points.filter(p => p.circuitId === linkedCirc.id).length : 0;
    const estLenM = estimateCableLengthMeters(fp, pt);
    const curRoom = findRoomAtPoint(fp, pt.x, pt.y) || fp.rooms.find(r => pt.x >= r.x - 16 && pt.x <= r.x + r.w + 16 && pt.y >= r.y - 16 && pt.y <= r.y + r.h + 16);
    const wallSn = symObj.wall ? snapPointToNearestWall(fp, pt.x, pt.y, pt.symbol, pt.angle || 0) : null;
    const wallSeg = wallSn && wallSn.wallSeg ? wallSn.wallSeg : null;
    const distFromStartM = wallSeg ? (Math.max(0, (wallSeg.orient === 'h' ? pt.x : pt.y) - wallSeg.start) / pxM).toFixed(2) : '';
    const wallLenM = wallSeg ? ((wallSeg.end - wallSeg.start) / pxM).toFixed(2) : '';
    const siblingGroup = curRoom
      ? fp.points.filter(p => p.symbol === pt.symbol && p.x >= curRoom.x - 8 && p.x <= curRoom.x + curRoom.w + 8 && p.y >= curRoom.y - 8 && p.y <= curRoom.y + curRoom.h + 8)
      : fp.points.filter(p => p.symbol === pt.symbol && p.circuitId === pt.circuitId);
    const isSpot = linkedCirc && ui.fpSpotlightCircId === linkedCirc.id;
    badge.textContent = linkedCirc ? `Q${cIdx + 1}` : 'נקודה';
    title.textContent = symObj.label;

    body.innerHTML = `
      <div class="space-y-3">
        ${linkedCirc ? `
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
            <div class="flex items-center justify-between gap-1.5">
              <span class="font-semibold truncate">מעגל מקושר: Q${cIdx + 1}</span>
              <div class="flex items-center gap-1 shrink-0">
                <button id="btn-fpp-spotlight" type="button" class="px-2 py-0.5 rounded border border-[var(--border)] ${isSpot ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--card)] hover:bg-[var(--secondary)]'} font-medium">${isSpot ? '🔍 מודגש' : '🔍 הדגש'}</button>
                <button id="btn-fpp-goto-circ" type="button" class="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">ערוך בלוח</button>
              </div>
            </div>
            <div class="text-[var(--muted-foreground)] truncate">${esc(linkedCirc.name)} • <span class="font-mono ltr-num">${esc(linkedCirc.poles)} ${linkedCirc.amps}A • ${linkedCirc.crossSection}mm²</span></div>
            <div class="text-[var(--muted-foreground)]">נקודות במעגל: <strong class="font-mono ltr-num">${sameCircCount}</strong> • מרחק משוער מהלוח: <strong class="font-mono ltr-num">~${estLenM}m</strong></div>
          </div>
        ` : ''}
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">סמל נקודת חשמל תקני</label>
          <select id="inp-fpp-sym" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            ${FP_SYMBOLS.map(s => `<option value="${s.id}" ${pt.symbol === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">שיוך למעגל בלוח</label>
          <select id="inp-fpp-circ" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <option value="__new__">+ צור מעגל חדש בלוח ושייך אליו</option>
            ${state.circuits.map((c, i) => `<option value="${esc(c.id)}" ${pt.circuitId === c.id ? 'selected' : ''}>Q${i + 1} — ${esc(c.name)} (${c.amps}A)</option>`).join('')}
          </select>
        </div>
        <div class="space-y-2.5">
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">גובה התקנה (ס"מ)</label>
            <input id="inp-fpp-height" type="text" value="${esc(pt.height || '')}" placeholder="h=30 / h=110" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" />
          </div>
          <div>
            ${symObj.wall ? `<button id="btn-fpp-rot" type="button" class="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">↻ סובב 90° (R)</button>` : `<div class="text-[var(--muted-foreground)] py-1.5 text-center">נקודת תקרה/רצפה</div>`}
          </div>
        </div>
        ${wallSeg ? `
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="font-semibold">📏 מרחק מדויק מפינת הקיר (מ׳)</span>
              <span class="font-mono ltr-num text-[var(--muted-foreground)]">קיר: ${wallLenM}m</span>
            </div>
            <div class="flex gap-1.5">
              <input id="inp-fpp-corner-m" type="number" step="0.05" min="0.1" max="${wallLenM}" value="${distFromStartM}" class="flex-1 px-2 py-1 rounded bg-[var(--card)] border border-[var(--border)] font-mono ltr-num" />
              <button id="btn-fpp-corner-go" type="button" class="px-2.5 py-1 rounded bg-[var(--primary)] text-[var(--primary-foreground)] font-medium">הזז</button>
            </div>
            ${curRoom ? `<button id="btn-fpp-elev" type="button" class="w-full px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">📐 הצג חזית גבהים לקיר זה</button>` : ''}
          </div>
        ` : ''}
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">תווית / הערה קצרה (אופציונלי)</label>
          <input id="inp-fpp-label" type="text" value="${esc(pt.label || '')}" placeholder="לדוגמה: מעל שיש / תנור" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
        </div>
        ${siblingGroup.length >= 2 ? `
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
            <div class="font-semibold">✨ יישור ופיזור אחיד (${siblingGroup.length}× ${esc(symObj.short)}${curRoom ? ` ב"${esc(curRoom.name)}"` : ''})</div>
            <div class="flex gap-2">
              <button id="btn-fpp-dist-h" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↔ פזר אופקית</button>
              <button id="btn-fpp-dist-v" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↕ פזר אנכית</button>
            </div>
          </div>
        ` : ''}
        <div class="pt-3 border-t border-[var(--border)] flex flex-col gap-2">
          <button id="btn-fpp-dup" class="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)]">שכפל נקודה (Ctrl+D)</button>
          <button id="btn-fpp-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק נקודה מהתכנית</button>
          ${linkedCirc ? `<button id="btn-fpp-del-both" class="w-full px-3 py-1.5 rounded-lg bg-[var(--error)] text-white hover:opacity-90 font-medium">מחק מעגל Q${cIdx + 1} מהלוח ומהתכנית</button>` : ''}
        </div>
      </div>
    `;
    const cornerGo = document.getElementById('btn-fpp-corner-go');
    if (cornerGo && wallSeg) {
      cornerGo.addEventListener('click', () => {
        const m = parseFloat(document.getElementById('inp-fpp-corner-m').value);
        if (!isFinite(m) || m < 0) return;
        commitChange(() => {
          const curFp = ensureFloorPlan();
          const curPt = curFp.points[pIdx];
          const dPx = Math.max(8, Math.min((wallSeg.end - wallSeg.start) - 8, Math.round(m * fpPxPerM(curFp))));
          if (wallSeg.orient === 'h') curPt.x = wallSeg.start + dPx;
          else curPt.y = wallSeg.start + dPx;
        });
        showToast(`הנקודה הוזזה למרחק ${m.toFixed(2)}m מפינת הקיר`);
      });
    }
    const elevBtn = document.getElementById('btn-fpp-elev');
    if (elevBtn && curRoom) {
      elevBtn.addEventListener('click', () => {
        const ang = Number(pt.angle) || 0;
        const side = ang === 0 ? 'top' : (ang === 180 ? 'bottom' : (ang === 270 ? 'left' : 'right'));
        openWallElevationModal(curRoom.id, side);
      });
    }
    const spotBtn = document.getElementById('btn-fpp-spotlight');
    if (spotBtn && linkedCirc) {
      spotBtn.addEventListener('click', () => {
        ui.fpSpotlightCircId = (ui.fpSpotlightCircId === linkedCirc.id) ? '' : linkedCirc.id;
        renderAll();
        showToast(ui.fpSpotlightCircId ? `מודגש מעגל Q${cIdx + 1} בלבד` : 'הוסרה הדגשת המעגל');
      });
    }
    const distHBtn = document.getElementById('btn-fpp-dist-h');
    if (distHBtn) {
      distHBtn.addEventListener('click', () => {
        const ids = new Set(siblingGroup.map(p => p.id));
        commitChange(() => {
          const curFp = ensureFloorPlan();
          distributeFpPoints(curFp, curFp.points.filter(p => ids.has(p.id)), 'h');
        });
        showToast(`פוזרו ${siblingGroup.length} נקודות בשורה ישרה!`);
      });
    }
    const distVBtn = document.getElementById('btn-fpp-dist-v');
    if (distVBtn) {
      distVBtn.addEventListener('click', () => {
        const ids = new Set(siblingGroup.map(p => p.id));
        commitChange(() => {
          const curFp = ensureFloorPlan();
          distributeFpPoints(curFp, curFp.points.filter(p => ids.has(p.id)), 'v');
        });
        showToast(`פוזרו ${siblingGroup.length} נקודות בטור ישר!`);
      });
    }
    const gotoCircBtn = document.getElementById('btn-fpp-goto-circ');
    if (gotoCircBtn && linkedCirc) {
      gotoCircBtn.addEventListener('click', () => {
        selectEntity('circuit', linkedCirc.id, true);
      });
    }
    document.getElementById('inp-fpp-sym').addEventListener('change', e => commitChange(() => {
      const curFp = ensureFloorPlan();
      const curPt = curFp.points[pIdx];
      const prevSym = FP_SYMBOLS.find(s => s.id === curPt.symbol);
      const nextSym = FP_SYMBOLS.find(s => s.id === e.target.value);
      curPt.symbol = e.target.value;
      if (nextSym && (!curPt.height || (prevSym && curPt.height === prevSym.defH))) {
        curPt.height = nextSym.defH || '';
      }
      if (nextSym && nextSym.wall) {
        const sn = snapPointToNearestWall(curFp, curPt.x, curPt.y, curPt.symbol, curPt.angle || 0);
        curPt.x = sn.x;
        curPt.y = sn.y;
        curPt.angle = sn.angle;
      }
    }));
    document.getElementById('inp-fpp-circ').addEventListener('change', e => {
      if (e.target.value === '__new__') {
        const curPt = ensureFloorPlan().points[pIdx];
        const rm = findRoomAtPoint(ensureFloorPlan(), curPt.x, curPt.y);
        const newC = buildCircuitFromFpPoint(curPt.symbol, rm ? rm.name : '');
        commitChange(() => {
          state.circuits.push(newC);
          ensureFloorPlan().points[pIdx].circuitId = newC.id;
        });
        ui.fpCircuitId = newC.id;
        showToast(`נוצר מעגל Q${state.circuits.length} בלוח ושויך לנקודה`);
      } else {
        commitChange(() => { ensureFloorPlan().points[pIdx].circuitId = e.target.value; });
      }
    });
    document.getElementById('inp-fpp-height').addEventListener('change', e => commitChange(() => { ensureFloorPlan().points[pIdx].height = e.target.value.trim(); }));
    const rotBtn = document.getElementById('btn-fpp-rot');
    if (rotBtn) {
      rotBtn.addEventListener('click', () => commitChange(() => {
        const curPt = ensureFloorPlan().points[pIdx];
        curPt.angle = ((Number(curPt.angle) || 0) + 90) % 360;
      }));
    }
    document.getElementById('inp-fpp-label').addEventListener('change', e => commitChange(() => { ensureFloorPlan().points[pIdx].label = e.target.value; }));
    document.getElementById('btn-fpp-dup').addEventListener('click', () => {
      commitChange(() => {
        const cur = ensureFloorPlan().points[pIdx];
        const copy = {
          ...cur,
          id: uid('pt'),
          x: Math.min(FP_W - 40, Math.max(FP_PLAN_LEFT + 20, cur.x + 30)),
          y: Math.min(FP_H - 40, Math.max(FP_PLAN_TOP + 20, cur.y + 30))
        };
        ensureFloorPlan().points.push(copy);
        ui.selection = { kind: 'fp-point', id: copy.id };
      });
      showToast('הנקודה שוכפלה');
    });
    document.getElementById('btn-fpp-del').addEventListener('click', () => {
      const delPtId = pt.id;
      closeInspector();
      commitChange(() => {
        const curFp = ensureFloorPlan();
        curFp.points.splice(pIdx, 1);
        curFp.wires = curFp.wires.filter(w => w.fromId !== delPtId && w.toId !== delPtId);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('הנקודה נמחקה');
    });
    const delBothBtn = document.getElementById('btn-fpp-del-both');
    if (delBothBtn && linkedCirc) {
      delBothBtn.addEventListener('click', () => {
        const delId = linkedCirc.id;
        closeInspector();
        commitChange(() => {
          const ci = state.circuits.findIndex(c => c.id === delId);
          if (ci !== -1) state.circuits.splice(ci, 1);
          ensureFloorPlans().forEach(fl => {
            const removedIds = new Set(fl.points.filter(p => p.circuitId === delId).map(p => p.id));
            fl.points = fl.points.filter(p => p.circuitId !== delId);
            fl.wires = fl.wires.filter(w => !removedIds.has(w.fromId) && !removedIds.has(w.toId));
          });
          ui.selection = { kind: 'none', id: null };
        });
        showToast('המעגל וכל נקודותיו נמחקו מהלוח ומכל הקומות');
      });
    }
    return;
  }

  if (ui.selection.kind === 'fp-opening') {
    const fp = ensureFloorPlan();
    const pxM = fpPxPerM(fp);
    const oIdx = fp.openings.findIndex(o => o.id === ui.selection.id);
    if (oIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const op = fp.openings[oIdx];
    const typeNames = { door: 'דלת', window: 'חלון', opening: 'פתח מעבר' };
    badge.textContent = 'פתח';
    title.textContent = typeNames[op.type] || 'פתח';

    body.innerHTML = `
      <div class="space-y-3">
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">סוג פתח</label>
          <select id="inp-fpo-type" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <option value="door" ${op.type === 'door' ? 'selected' : ''}>🚪 דלת</option>
            <option value="window" ${op.type === 'window' ? 'selected' : ''}>🪟 חלון</option>
            <option value="opening" ${op.type === 'opening' ? 'selected' : ''}>⬜ פתח מעבר פתוח</option>
          </select>
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">רוחב פתח (מטר)</label>
          <input id="inp-fpo-len" type="number" step="0.1" min="0.5" max="4.0" value="${((Number(op.len) || pxM) / pxM).toFixed(1)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        </div>
        <div class="flex gap-2">
          <button id="btn-fpo-rot" type="button" class="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">↻ סובב 90°</button>
          ${op.type === 'door' ? `<button id="btn-fpo-flip" type="button" class="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">⇄ הפוך פתיחה</button>` : ''}
        </div>
        <div class="pt-3 border-t border-[var(--border)]">
          <button id="btn-fpo-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק פתח</button>
        </div>
      </div>
    `;
    document.getElementById('inp-fpo-type').addEventListener('change', e => commitChange(() => { ensureFloorPlan().openings[oIdx].type = e.target.value; }));
    document.getElementById('inp-fpo-len').addEventListener('change', e => commitChange(() => {
      const m = Math.max(0.5, Math.min(4.0, Number(e.target.value) || 0.9));
      const curFp = ensureFloorPlan();
      curFp.openings[oIdx].len = Math.round(m * fpPxPerM(curFp));
    }));
    document.getElementById('btn-fpo-rot').addEventListener('click', () => commitChange(() => {
      const cur = ensureFloorPlan().openings[oIdx];
      cur.orient = cur.orient === 'v' ? 'h' : 'v';
    }));
    const flipBtn = document.getElementById('btn-fpo-flip');
    if (flipBtn) flipBtn.addEventListener('click', () => commitChange(() => {
      const cur = ensureFloorPlan().openings[oIdx];
      cur.flip = cur.flip === -1 ? 1 : -1;
    }));
    document.getElementById('btn-fpo-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().openings.splice(oIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('הפתח נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'fp-room') {
    const fp = ensureFloorPlan();
    const pxM = fpPxPerM(fp);
    const rIdx = fp.rooms.findIndex(r => r.id === ui.selection.id);
    if (rIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const r = fp.rooms[rIdx];
    badge.textContent = 'חדר';
    title.textContent = r.name || 'חדר';

    body.innerHTML = `
      <div class="space-y-3">
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">שם החדר</label>
          <input id="inp-fpr-name" type="text" value="${esc(r.name || '')}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${FP_ROOM_PRESETS.map(p => `<button type="button" data-room-preset="${esc(p)}" class="px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)]">${esc(p)}</button>`).join('')}
        </div>
        <div class="space-y-2.5">
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">רוחב (מטר)</label>
            <input id="inp-fpr-w" type="number" step="0.5" min="1.5" max="25" value="${(r.w / pxM).toFixed(1)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">אורך (מטר)</label>
            <input id="inp-fpr-h" type="number" step="0.5" min="1.5" max="16" value="${(r.h / pxM).toFixed(1)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
          </div>
        </div>
        <label class="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[var(--border)] bg-[var(--background)]">
          <input id="chk-fpr-wet" type="checkbox" class="accent-[var(--primary)]" ${isWetRoom(r) ? 'checked' : ''} />
          <span>חדר רטוב (סימון ריצוף אדריכלי)</span>
        </label>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold">⚡ אכלוס נקודות חשמל אוטומטי בחדר</div>
          <button id="btn-fpr-autopop" type="button" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90">✨ אכלס נקודות סטנדרט בחדר</button>
          <div class="text-[10px] text-[var(--muted-foreground)]">מציב תאורה, מפסק + קו פיקוד, שקעים, תקשורת ומיזוג לפי סוג החדר</div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold">✨ הוסף שורת ספוטים מפוזרת שווה</div>
          <div class="flex gap-1.5">
            <button type="button" data-add-spots="2" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">+2 ספוטים</button>
            <button type="button" data-add-spots="3" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">+3 ספוטים</button>
            <button type="button" data-add-spots="4" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">+4 ספוטים</button>
          </div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold">🪞 שיקוף מראה לתכולת החדר</div>
          <div class="flex gap-1.5">
            <button id="btn-fpr-mirror-x" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↔ שיקוף אופקי</button>
            <button id="btn-fpr-mirror-y" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">↕ שיקוף אנכי</button>
          </div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="font-semibold">📐 מבט חזית קיר (גבהים מעל ריצוף)</div>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-wall-elev="top" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">⬆ קיר צפוני</button>
            <button type="button" data-wall-elev="bottom" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">⬇ קיר דרומי</button>
            <button type="button" data-wall-elev="right" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">➡ קיר מזרחי</button>
            <button type="button" data-wall-elev="left" class="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">⬅ קיר מערבי</button>
          </div>
        </div>
        <div class="pt-3 border-t border-[var(--border)]">
          <button id="btn-fpr-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק חדר</button>
        </div>
      </div>
    `;
    document.getElementById('inp-fpr-name').addEventListener('change', e => commitChange(() => { ensureFloorPlan().rooms[rIdx].name = e.target.value; }));
    body.querySelectorAll('button[data-room-preset]').forEach(btn => {
      btn.addEventListener('click', () => commitChange(() => { ensureFloorPlan().rooms[rIdx].name = btn.getAttribute('data-room-preset'); }));
    });
    document.getElementById('inp-fpr-w').addEventListener('change', e => {
      const curFp = ensureFloorPlan();
      const pxM = fpPxPerM(curFp);
      const rm = curFp.rooms[rIdx];
      if (!rm) return;
      const curHm = Math.max(0.8, rm.h / pxM);
      const otherArea = computeFloorBuiltAreaM2(curFp, rm.id);
      const maxAreaWm = Math.max(1.2, (FP_MAX_AREA_M2 - otherArea) / curHm);
      const maxSheetWm = Math.max(1.2, (FP_W - 28 - rm.x) / pxM);
      const reqM = Math.max(1.2, Math.min(16, Number(e.target.value) || 3.6));
      const clampedM = Math.min(reqM, maxAreaWm, maxSheetWm);
      if (reqM > clampedM + 0.05) showToast(`מגבלת שטח לדף: ${FP_MAX_AREA_M2} מ"ר (למבנה גדול יותר הוסף קומה)`);
      commitChange(() => { ensureFloorPlan().rooms[rIdx].w = Math.round(clampedM * pxM); });
    });
    document.getElementById('inp-fpr-h').addEventListener('change', e => {
      const curFp = ensureFloorPlan();
      const pxM = fpPxPerM(curFp);
      const rm = curFp.rooms[rIdx];
      if (!rm) return;
      const curWm = Math.max(0.8, rm.w / pxM);
      const otherArea = computeFloorBuiltAreaM2(curFp, rm.id);
      const maxAreaHm = Math.max(1.2, (FP_MAX_AREA_M2 - otherArea) / curWm);
      const maxSheetHm = Math.max(1.2, (FP_H - 28 - rm.y) / pxM);
      const reqM = Math.max(1.2, Math.min(12, Number(e.target.value) || 3.2));
      const clampedM = Math.min(reqM, maxAreaHm, maxSheetHm);
      if (reqM > clampedM + 0.05) showToast(`מגבלת שטח לדף: ${FP_MAX_AREA_M2} מ"ר (למבנה גדול יותר הוסף קומה)`);
      commitChange(() => { ensureFloorPlan().rooms[rIdx].h = Math.round(clampedM * pxM); });
    });
    document.getElementById('chk-fpr-wet').addEventListener('change', e => commitChange(() => {
      ensureFloorPlan().rooms[rIdx].wet = e.target.checked;
    }));
    document.getElementById('btn-fpr-autopop').addEventListener('click', () => {
      let res = { addedPoints: 0, addedWires: 0 };
      commitChange(() => {
        const curFp = ensureFloorPlan();
        const curRm = curFp.rooms[rIdx];
        if (curRm) res = autoPopulateRoomPoints(curFp, curRm, { addBoiler: /אמבט|מקלח/.test(curRm.name || '') && !curFp.points.some(p => p.symbol === 'boiler') });
      });
      showToast(`אוכלסו ${res.addedPoints} נקודות ו-${res.addedWires} קווי פיקוד ב"${r.name || 'חדר'}"!`);
    });
    document.getElementById('btn-fpr-mirror-x').addEventListener('click', () => {
      commitChange(() => { const curFp = ensureFloorPlan(); mirrorFpRoom(curFp, curFp.rooms[rIdx], 'x'); });
      showToast('בוצע שיקוף אופקי לחדר!');
    });
    document.getElementById('btn-fpr-mirror-y').addEventListener('click', () => {
      commitChange(() => { const curFp = ensureFloorPlan(); mirrorFpRoom(curFp, curFp.rooms[rIdx], 'y'); });
      showToast('בוצע שיקוף אנכי לחדר!');
    });
    body.querySelectorAll('button[data-wall-elev]').forEach(btn => {
      btn.addEventListener('click', () => {
        openWallElevationModal(r.id, btn.getAttribute('data-wall-elev'));
      });
    });
    body.querySelectorAll('button[data-add-spots]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cnt = Number(btn.getAttribute('data-add-spots')) || 3;
        const curFp = ensureFloorPlan();
        const rm = curFp.rooms[rIdx];
        if (!rm) return;
        // Reuse selected circuit if it's a lighting circuit, else find existing lighting circuit, else create one!
        let targetCirc = state.circuits.find(c => c.id === ui.fpCircuitId && c.icon === 'lighting')
          || state.circuits.find(c => c.icon === 'lighting');
        let createdCirc = null;
        if (!targetCirc) {
          createdCirc = buildCircuitFromFpPoint('spot', rm.name || '');
          targetCirc = createdCirc;
        }
        const horiz = rm.w >= rm.h;
        commitChange(() => {
          if (createdCirc) state.circuits.push(createdCirc);
          const activeFp = ensureFloorPlan();
          for (let k = 1; k <= cnt; k++) {
            const frac = k / (cnt + 1);
            const sx = horiz ? Math.round(rm.x + rm.w * frac) : Math.round(rm.x + rm.w / 2);
            const sy = horiz ? Math.round(rm.y + rm.h / 2) : Math.round(rm.y + rm.h * frac);
            activeFp.points.push({ id: uid('pt'), x: sx, y: sy, angle: 0, height: '', symbol: 'spot', circuitId: targetCirc.id, label: '' });
          }
        });
        ui.fpCircuitId = targetCirc.id;
        showToast(`נוספו ${cnt} ספוטים מפוזרים שווה ב"${rm.name || 'חדר'}"!`);
      });
    });
    document.getElementById('btn-fpr-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().rooms.splice(rIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('החדר נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'fp-wire') {
    const fp = ensureFloorPlan();
    const wIdx = fp.wires.findIndex(w => w.id === ui.selection.id);
    if (wIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const wr = fp.wires[wIdx];
    const p1 = fp.points.find(p => p.id === wr.fromId);
    const p2 = fp.points.find(p => p.id === wr.toId);
    const s1 = p1 ? (FP_SYMBOLS.find(s => s.id === p1.symbol)?.short || 'נקודה') : 'נקודה';
    const s2 = p2 ? (FP_SYMBOLS.find(s => s.id === p2.symbol)?.short || 'נקודה') : 'נקודה';
    badge.textContent = 'פיקוד';
    title.textContent = 'קו פיקוד / הדלקה';
    body.innerHTML = `
      <div class="space-y-3">
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--muted-foreground)]">
          מחבר בין <strong class="text-[var(--foreground)]">${esc(s1)}</strong> לבין <strong class="text-[var(--foreground)]">${esc(s2)}</strong>
          <div class="mt-1">💡 גרור את הנקודה התכולה על הקשת בשרטוט כדי לכופף את המסלול בחופשיות.</div>
        </div>
        <button id="btn-fpwr-flip" type="button" class="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">⇄ הפוך כיוון קשת</button>
        <button id="btn-fpwr-reset" type="button" class="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">↩ אפס עיקול אוטומטי</button>
        <div class="pt-3 border-t border-[var(--border)]">
          <button id="btn-fpwr-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק קו פיקוד</button>
        </div>
      </div>
    `;
    document.getElementById('btn-fpwr-flip').addEventListener('click', () => commitChange(() => {
      const cur = ensureFloorPlan().wires[wIdx];
      delete cur.cx; delete cur.cy;
      cur.bow = cur.bow === -1 ? 1 : -1;
    }));
    document.getElementById('btn-fpwr-reset').addEventListener('click', () => commitChange(() => {
      const cur = ensureFloorPlan().wires[wIdx];
      delete cur.cx; delete cur.cy;
    }));
    document.getElementById('btn-fpwr-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().wires.splice(wIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('קו הפיקוד נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'fp-conduit') {
    const fp = ensureFloorPlan();
    const cdIdx = (fp.conduits || []).findIndex(c => c.id === ui.selection.id);
    if (cdIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const cd = fp.conduits[cdIdx];
    const lenM = conduitLengthMeters(fp, cd);
    badge.textContent = 'צנרת';
    title.textContent = 'תוואי צנרת / כבל שבור';
    body.innerHTML = `
      <div class="space-y-3">
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] flex items-center justify-between">
          <span class="text-[var(--muted-foreground)]">אורך תוואי מדויק:</span>
          <strong class="font-mono ltr-num text-sm">${lenM.toFixed(2)} מ׳ (${(cd.pts || []).length} נק׳)</strong>
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">שיוך למעגל בלוח</label>
          <select id="inp-fpcd-circ" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <option value="">ללא שיוך (כללי / תשתית)</option>
            ${state.circuits.map((c, i) => `<option value="${esc(c.id)}" ${cd.circuitId === c.id ? 'selected' : ''}>Q${i + 1} — ${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">סגנון קו</label>
          <select id="inp-fpcd-style" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <option value="solid" ${cd.style !== 'dashed' ? 'selected' : ''}>קו רציף (תוואי רצפה / תקרה)</option>
            <option value="dashed" ${cd.style === 'dashed' ? 'selected' : ''}>קו מקווקו (תוואי נסתר / חוץ)</option>
          </select>
        </div>
        <div class="pt-3 border-t border-[var(--border)]">
          <button id="btn-fpcd-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק תוואי צנרת</button>
        </div>
      </div>
    `;
    document.getElementById('inp-fpcd-circ').addEventListener('change', e => commitChange(() => { ensureFloorPlan().conduits[cdIdx].circuitId = e.target.value; }));
    document.getElementById('inp-fpcd-style').addEventListener('change', e => commitChange(() => { ensureFloorPlan().conduits[cdIdx].style = e.target.value; }));
    document.getElementById('btn-fpcd-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().conduits.splice(cdIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('תוואי הצנרת נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'fp-furn') {
    const fp = ensureFloorPlan();
    const fIdx = fp.furniture.findIndex(f => f.id === ui.selection.id);
    if (fIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const fn = fp.furniture[fIdx];
    const def = FP_FURN_DEFS[fn.type] || { label: 'ריהוט' };
    badge.textContent = 'ריהוט';
    title.textContent = def.label;
    body.innerHTML = `
      <div class="space-y-3">
        <div class="text-[var(--muted-foreground)]">אלמנט אדריכלי להמחשת מיקום נקודות החשמל בחדר.</div>
        <button id="btn-fpfn-rot" type="button" class="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)] font-medium">↻ סובב 90°</button>
        <div class="pt-3 border-t border-[var(--border)]">
          <button id="btn-fpfn-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק ריהוט</button>
        </div>
      </div>
    `;
    document.getElementById('btn-fpfn-rot').addEventListener('click', () => commitChange(() => {
      const cur = ensureFloorPlan().furniture[fIdx];
      cur.rot = ((Number(cur.rot) || 0) + 90) % 360;
    }));
    document.getElementById('btn-fpfn-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().furniture.splice(fIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('אלמנט הריהוט נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'fp-wall') {
    const fp = ensureFloorPlan();
    const wIdx = fp.walls.findIndex(w => w.id === ui.selection.id);
    if (wIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    badge.textContent = 'קיר';
    title.textContent = 'קיר פנימי';
    body.innerHTML = `
      <div class="space-y-3">
        <div class="text-[var(--muted-foreground)]">קיר מצויר על גבי תכנית הבית.</div>
        <button id="btn-fpw-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק קיר</button>
      </div>
    `;
    document.getElementById('btn-fpw-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().walls.splice(wIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('הקיר נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'fp-note') {
    const fp = ensureFloorPlan();
    const nIdx = fp.notes.findIndex(n => n.id === ui.selection.id);
    if (nIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const nt = fp.notes[nIdx];
    badge.textContent = 'הערה';
    title.textContent = 'הערת ביצוע בשטח';
    const notePresets = ['הנמכת גבס 15 ס"מ', 'הכנה לתלת-פאזי', 'צינור 25 מ"מ לתקשורת', 'שקע בגובה 110 ס"מ', 'נקודת מים / ניקוז'];
    body.innerHTML = `
      <div class="space-y-3">
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">טקסט ההערה</label>
          <input id="inp-fpn-text" type="text" value="${esc(nt.text || '')}" placeholder="לדוגמה: הנמכת גבס 15 ס״מ" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${notePresets.map(p => `<button type="button" data-note-preset="${esc(p)}" class="px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)]">${esc(p)}</button>`).join('')}
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">סגנון הדגשה</label>
          <select id="inp-fpn-accent" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <option value="info" ${nt.accent !== 'warn' ? 'selected' : ''}>רגיל (כחול טכני)</option>
            <option value="warn" ${nt.accent === 'warn' ? 'selected' : ''}>הדגשת אזהרה (כתום)</option>
          </select>
        </div>
        <div class="pt-3 border-t border-[var(--border)]">
          <button id="btn-fpn-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק הערה</button>
        </div>
      </div>
    `;
    document.getElementById('inp-fpn-text').addEventListener('change', e => commitChange(() => { ensureFloorPlan().notes[nIdx].text = e.target.value; }));
    body.querySelectorAll('button[data-note-preset]').forEach(btn => {
      btn.addEventListener('click', () => commitChange(() => { ensureFloorPlan().notes[nIdx].text = btn.getAttribute('data-note-preset'); }));
    });
    document.getElementById('inp-fpn-accent').addEventListener('change', e => commitChange(() => { ensureFloorPlan().notes[nIdx].accent = e.target.value; }));
    document.getElementById('btn-fpn-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().notes.splice(nIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('ההערה נמחקה');
    });
    return;
  }

  if (ui.selection.kind === 'fp-measure') {
    const fp = ensureFloorPlan();
    const mIdx = fp.measures.findIndex(m => m.id === ui.selection.id);
    if (mIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const ms = fp.measures[mIdx];
    const lenM = (Math.hypot(ms.x2 - ms.x1, ms.y2 - ms.y1) / fpPxPerM(fp)).toFixed(2);
    badge.textContent = 'מדידה';
    title.textContent = `קו מדידה (${lenM}m)`;
    body.innerHTML = `
      <div class="space-y-3">
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          אורך מדוד: <strong class="font-mono ltr-num">${lenM} מ׳</strong> (קנ"מ נוכחי: <span class="font-mono ltr-num">1m=${Math.round(fpPxPerM(fp))}px</span>)
        </div>
        <button id="btn-fpm-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק קו מדידה</button>
      </div>
    `;
    document.getElementById('btn-fpm-del').addEventListener('click', () => {
      closeInspector();
      commitChange(() => {
        ensureFloorPlan().measures.splice(mIdx, 1);
        ui.selection = { kind: 'none', id: null };
      });
      showToast('קו המדידה נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'circuit') {
    const idx = state.circuits.findIndex(c => c.id === ui.selection.id);
    if (idx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const c = state.circuits[idx];
    const cIssues = analysis.circuitIssues.get(c.id) || [];
    const cIs3P = isThreePhasePoles(c.poles);
    const is3PPanel = state.meta.systemType === '3P';
    const validRcdIds = new Set(state.rcdGroups.map(g => g.id));
    const circCode = getSldCircuitCode(c, idx, state.circuits);
    const rcboHint = shouldSuggestDedicatedRcbo(c, validRcdIds);

    badge.textContent = circCode;
    title.textContent = c.name || `מעגל ${idx + 1}`;

    body.innerHTML = `
      ${rcboHint.suggest ? `
        <div class="p-2.5 rounded-lg border text-xs space-y-2 mb-2" style="border-color:var(--warning); background:var(--background);">
          <div class="font-semibold" style="color:var(--warning);">⚡ המלצת תכנון: מעבר ל-RCBO ייעודי</div>
          <div class="text-[var(--muted-foreground)] leading-relaxed">${esc(rcboHint.reason)}</div>
          <button id="btn-c-convert-rcbo" type="button" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90">⚡ העבר ל-RCBO ייעודי (${rcboHint.isEv ? '30mA Type B' : '30mA Type A'})</button>
        </div>
      ` : ''}
      ${cIssues.length ? `
        <div class="space-y-1.5">
          ${cIssues.map(iss => `
            <div class="p-2.5 rounded-lg border text-xs ${iss.severity === 'error'
              ? 'border-[var(--error)] text-[var(--error)] bg-[var(--background)]'
              : 'border-[var(--warning)] text-[var(--warning)] bg-[var(--background)]'}">
              ⚠ ${esc(iss.msg)}
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="space-y-3">
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">תיאור מעגל / צרכן</label>
          <input id="inp-c-name" type="text" value="${esc(c.name)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]" />
        </div>

        <div class="space-y-2.5">
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">סמל צרכן</label>
            <select id="inp-c-icon" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              ${LOAD_ICONS.map(ic => `<option value="${ic.id}" ${c.icon === ic.id ? 'selected' : ''}>${ic.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">קבוצת פחת</label>
            <select id="inp-c-rcd" ${c.device === 'RCBO' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] disabled:opacity-60">
              ${state.rcdGroups.map(g => `<option value="${esc(g.id)}" ${c.device !== 'RCBO' && c.rcdGroupId === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}
              <option value="none" ${c.device === 'RCBO' || c.rcdGroupId === 'none' ? 'selected' : ''}>${c.device === 'RCBO' ? 'RCBO (פחת עצמאי)' : (state.meta.hasMainRcd ? `-F0 פחת ראשי (${(state.meta.mainRcd && state.meta.mainRcd.ma) || 300}mA ${(state.meta.mainRcd && state.meta.mainRcd.type) || 'S'}) — אוטומטי` : 'ללא / הזנה ישירה מהפס')}</option>
            </select>
          </div>
        </div>

        <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
          <div class="font-semibold text-[var(--foreground)]">רכיב הגנה (מא"ז / מאמ"ת / RCBO)</div>
          <div class="space-y-2.5">
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">סוג רכיב</label>
              <select id="inp-c-device" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
                <option value="MCB" ${c.device === 'MCB' ? 'selected' : ''}>מא"ז (MCB)</option>
                <option value="RCBO" ${c.device === 'RCBO' ? 'selected' : ''}>מא"ז משולב פחת (RCBO)</option>
                <option value="MCCB" ${c.device === 'MCCB' ? 'selected' : ''}>מאמ"ת (MCCB)</option>
                <option value="Contactor" ${c.device === 'Contactor' ? 'selected' : ''}>מא"ז + מגען</option>
                <option value="Timer" ${c.device === 'Timer' ? 'selected' : ''}>מא"ז + שעון שבת</option>
                <option value="TimerContactor" ${c.device === 'TimerContactor' ? 'selected' : ''}>מא"ז + שעון שבת + מגען</option>
                <option value="Reserve" ${c.device === 'Reserve' ? 'selected' : ''}>עתודה (ספייר)</option>
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">קטבים</label>
              <select id="inp-c-poles" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                ${['1P', '1P+N', '2P', '3P', '3P+N', '4P'].map(p => `<option value="${p}" ${c.poles === p ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">זרם נקוב (In)</label>
              <select id="inp-c-amps" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                ${RATINGS.map(a => `<option value="${a}" ${Number(c.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">אופיין ניתוק</label>
              <select id="inp-c-curve" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                ${['B', 'C', 'D', 'K', 'Z', 'TM'].map(cv => `<option value="${cv}" ${c.curve === cv ? 'selected' : ''}>${cv}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">כושר ניתוק (Icu kA)</label>
              <select id="inp-c-ka" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                ${[4.5, 6, 10, 15, 25, 36, 50].map(k => `<option value="${k}" ${(Number(c.ka) || 6) === k ? 'selected' : ''}>${k}kA</option>`).join('')}
              </select>
            </div>
            ${(() => {
              const sc = typeof calculateBoardShortCircuit === 'function' ? calculateBoardShortCircuit() : null;
              const scC = sc && sc.circuitMap ? sc.circuitMap.get(c.id) : null;
              if (!scC) return '';
              const icuCol = scC.icuOk ? 'var(--success)' : 'var(--error)';
              const selCol = scC.selectivity.status === 'none' ? 'var(--warn)' : 'var(--success)';
              return `
                <div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-[10.5px] space-y-0.5">
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-[var(--muted-foreground)]">זרם קצר בלוח / קצה:</span>
                    <span class="font-mono ltr-num font-bold">${scC.ikBreakerKa.toFixed(2)}kA • ${Math.round(scC.ikEndA)}A</span>
                  </div>
                  <div class="flex items-center justify-between gap-1">
                    <span style="color:${icuCol}; font-weight:700;">${scC.icuOk ? `✓ Icu ${scC.breakerKa}kA תקין` : `⚠ נדרש ${scC.recommendedKa}kA!`}</span>
                    <span style="color:${selCol}; font-weight:600;">${esc(scC.selectivity.shortLabel)}</span>
                  </div>
                </div>
              `;
            })()}
            ${c.device === 'RCBO' ? `
              <div>
                <label class="block text-[var(--muted-foreground)] mb-1">רגישות פחת RCBO (IΔn)</label>
                <select id="inp-c-rcbo-ma" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                  ${[10, 30, 100, 300].map(m => `<option value="${m}" ${(Number(c.rcdMa) || 30) === m ? 'selected' : ''}>${m}mA</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[var(--muted-foreground)] mb-1">סוג פחת RCBO (Type)</label>
                <select id="inp-c-rcbo-type" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                  ${['A', 'B', 'F', 'AC'].map(t => `<option value="${t}" ${(c.rcdType || 'A') === t ? 'selected' : ''}>Type ${t}</option>`).join('')}
                </select>
              </div>
            ` : ''}
          </div>
          ${c.device !== 'RCBO' && c.device !== 'Reserve' ? (() => {
            const sr = getSeriesRcd(c);
            return `
              <label class="flex items-center justify-between cursor-pointer pt-1">
                <span>פחת נפרד בטור אחרי המא"ז (למעגל זה)</span>
                <input id="inp-c-srcd" type="checkbox" class="accent-[var(--primary)]" ${c.hasSeriesRcd ? 'checked' : ''} />
              </label>
              ${c.hasSeriesRcd ? `
                <div class="space-y-2">
                  <div>
                    <label class="block text-[var(--muted-foreground)] mb-1">זרם פחת (In)</label>
                    <select id="inp-c-srcd-amps" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                      ${[25, 40, 63, 80, 100].map(a => `<option value="${a}" ${sr.amps === a ? 'selected' : ''}>${a}A</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="block text-[var(--muted-foreground)] mb-1">רגישות (IΔn)</label>
                    <select id="inp-c-srcd-ma" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                      ${[10, 30, 100, 300].map(m => `<option value="${m}" ${sr.ma === m ? 'selected' : ''}>${m}mA</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="block text-[var(--muted-foreground)] mb-1">סוג פחת טורי (Type)</label>
                    <select id="inp-c-srcd-type" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                      ${['A', 'B', 'AC', 'F'].map(t => `<option value="${t}" ${sr.type === t ? 'selected' : ''}>Type ${t}</option>`).join('')}
                    </select>
                  </div>
                </div>
              ` : ''}
            `;
          })() : ''}
        </div>

        <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
          <div class="font-semibold text-[var(--foreground)]">פאזה ועומס</div>
          <div class="space-y-2.5">
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">שיוך פאזה</label>
              <select id="inp-c-phase" ${cIs3P || !is3PPanel ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num disabled:opacity-50">
                ${cIs3P
                  ? `<option value="3~" selected>3~ (L1-L2-L3)</option>`
                  : ['L1', 'L2', 'L3'].map(ph => `<option value="${ph}" ${c.phase === ph ? 'selected' : ''}>${ph}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">הספק משוער (kW)</label>
              <input id="inp-c-kw" type="number" step="0.1" min="0" max="200" value="${Number(c.kw || 0)}" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num disabled:opacity-50" />
            </div>
          </div>
        </div>

        <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
          <div class="font-semibold text-[var(--foreground)]">כבל, מוליכים ומפל מתח</div>
          <div class="space-y-2.5">
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">סוג כבל</label>
              <select id="inp-c-cable" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] disabled:opacity-50">
                ${CABLE_TYPES.map(ct => `<option value="${esc(ct)}" ${c.cableType === ct ? 'selected' : ''}>${esc(ct)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">שיטת התקנה</label>
              <select id="inp-c-install" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] disabled:opacity-50">
                ${INSTALL_METHODS.map(m => `<option value="${esc(m)}" ${c.install === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">מספר גידים</label>
              <select id="inp-c-cores" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num disabled:opacity-50">
                ${[2, 3, 4, 5].map(n => `<option value="${n}" ${Number(c.cores) === n ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">חתך (mm²)</label>
              <select id="inp-c-sec" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num disabled:opacity-50">
                ${CROSS_SECTIONS.map(s => `<option value="${s}" ${Number(c.crossSection) === s ? 'selected' : ''}>${s} mm²</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">אורך כבל (מטר)</label>
              <input id="inp-c-len" type="number" step="1" min="0" max="500" value="${Number(c.lengthM) || ''}" placeholder="${(() => { const vd = analysis.vdMap && analysis.vdMap.get(c.id); return vd ? `${vd.lengthM} (אוטו׳)` : '15'; })()}" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num disabled:opacity-50" />
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">חומר מוליך</label>
              <select id="inp-c-cond" ${c.device === 'Reserve' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] disabled:opacity-50">
                <option value="Cu" ${c.conductor !== 'Al' ? 'selected' : ''}>נחושת (Cu)</option>
                <option value="Al" ${c.conductor === 'Al' ? 'selected' : ''}>אלומיניום (Al)</option>
              </select>
            </div>
          </div>
          ${(() => {
            const vd = analysis.vdMap && analysis.vdMap.get(c.id);
            if (!vd || c.device === 'Reserve') return '';
            const clr = vd.severity === 'error' ? 'var(--error)' : (vd.severity === 'warning' ? 'var(--warning)' : 'var(--success)');
            const srcLbl = vd.lenSource === 'floorplan' ? 'מתכנית הבית' : (vd.lenSource === 'manual' ? 'ידני' : 'ברירת מחדל 15m');
            const needUpgrade = vd.recommendedSec > Number(c.crossSection);
            return `
              <div class="p-2.5 rounded-lg bg-[var(--background)] border space-y-1.5" style="border-color:${clr};">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold">מפל מתח (ΔU):</span>
                  <strong class="font-mono ltr-num" style="color:${clr};">${vd.duPct.toFixed(2)}% (${vd.duV.toFixed(1)}V) ${vd.ok ? '✓' : '⚠ חורג!'}</strong>
                </div>
                <div class="text-[var(--muted-foreground)] flex items-center justify-between gap-1 flex-wrap">
                  <span>אורך: <strong class="font-mono ltr-num">${vd.lengthM}m</strong> (${srcLbl})</span>
                  <span>סף תקן: <strong class="font-mono ltr-num">≤${vd.limitPct}%</strong> • מומלץ: <strong class="font-mono ltr-num">${vd.recommendedSec}mm²</strong></span>
                </div>
                <div class="flex gap-1.5 flex-wrap">
                  ${vd.fpAutoLen > 0 ? `<button id="btn-c-pull-len" type="button" class="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--secondary)] font-medium">📍 משוך אורך מהתכנית (${vd.fpAutoLen}m)</button>` : ''}
                  ${needUpgrade ? `<button id="btn-c-fix-sec" type="button" class="flex-1 px-2 py-1 rounded bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90">✨ הגדל ל-${vd.recommendedSec}mm²</button>` : ''}
                </div>
              </div>
            `;
          })()}
        </div>

        <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
          <div class="font-semibold text-[var(--foreground)]">בדיקות, תקן ודגם (שכבה משנית)</div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">עכבת לולאת תקלה Zs (Ω)</label>
            <input id="inp-c-zs" type="text" value="${esc(c.zs || '')}" placeholder="לדוגמה: 0.42" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" />
            ${c.device !== 'Reserve' ? (() => {
              const zs = (analysis.zsMap && analysis.zsMap.get(c.id)) || calculateZsLimit(c);
              const zClr = zs.status === 'error' ? 'var(--error)' : (zs.status === 'warning' ? 'var(--warning)' : (zs.status === 'ok' ? 'var(--success)' : 'var(--muted-foreground)'));
              const zMsg = zs.status === 'error'
                ? `✕ חורג ממקס׳ ${zs.zsMax.toFixed(2)}Ω (לא ינותק תוך 0.4s!)`
                : (zs.status === 'warning'
                  ? `⚠ גבולי — מעל סף שטח ${zs.zsField.toFixed(2)}Ω (מקס׳ ${zs.zsMax.toFixed(2)}Ω)`
                  : (zs.status === 'ok'
                    ? `✓ תקין (${zs.measured.toFixed(2)}Ω ≤ ${zs.zsField.toFixed(2)}Ω בשטח)`
                    : `סף ל-${zs.amps}A ${zs.curve}: ≤${zs.zsField.toFixed(2)}Ω בשטח (מקס׳ ${zs.zsMax.toFixed(2)}Ω)`));
              return `<div class="mt-1 text-[10.5px] font-medium" style="color:${zClr};">${zMsg}</div>`;
            })() : ''}
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">התנגדות בידוד (MΩ)</label>
            <input id="inp-c-insul" type="text" value="${esc(c.insulMohm || '')}" placeholder="לדוגמה: >250" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono ltr-num" />
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">יצרן / דגם מבטח</label>
            <input id="inp-c-model" type="text" value="${esc(c.model || '')}" placeholder="לדוגמה: ABB S201-C16" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">הערות בדיקה</label>
            <input id="inp-c-notes" type="text" value="${esc(c.testNotes || '')}" placeholder="תוצאות בדיקה / הערות שטח" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
          </div>
        </div>

        <div class="pt-3 border-t border-[var(--border)] flex flex-wrap gap-2">
          <button id="btn-c-move-prev" class="flex-1 px-2 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)]">→ הזז</button>
          <button id="btn-c-move-next" class="flex-1 px-2 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--secondary)]">הזז ←</button>
          <button id="btn-c-del" class="w-full px-2.5 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק מעגל</button>
        </div>
      </div>
    `;

    // Bind circuit events
    const updateField = (fn) => commitChange(() => fn(state.circuits[idx]));
    const convRcboBtn = document.getElementById('btn-c-convert-rcbo');
    if (convRcboBtn) {
      convRcboBtn.addEventListener('click', () => {
        const targetType = rcboHint.isEv ? 'B' : 'A';
        updateField(x => {
          x.device = 'RCBO';
          x.rcdGroupId = 'none';
          x.hasSeriesRcd = false;
          x.rcdMa = 30;
          x.rcdType = targetType;
        });
        setTimeout(refreshSldForViewport, 20);
        showToast(`המעגל הועבר ל-RCBO ייעודי (30mA Type ${targetType}) בהזנה ישירה מהפס!`);
      });
    }
    document.getElementById('inp-c-name').addEventListener('change', e => updateField(x => x.name = e.target.value));
    document.getElementById('inp-c-icon').addEventListener('change', e => updateField(x => x.icon = e.target.value));
    document.getElementById('inp-c-rcd').addEventListener('change', e => updateField(x => x.rcdGroupId = e.target.value));
    document.getElementById('inp-c-device').addEventListener('change', e => updateField(x => {
      x.device = e.target.value;
      if (x.device === 'Reserve') {
        x.kw = 0;
        x.hasSeriesRcd = false;
        if (!x.name || x.name.startsWith('מעגל כוח')) x.name = 'עתודה (ספייר)';
      } else if (x.device === 'RCBO') {
        x.hasSeriesRcd = false;
        x.rcdGroupId = 'none';
        if (!x.rcdMa) x.rcdMa = 30;
        if (!x.rcdType) x.rcdType = isEvCircuit(x) ? 'B' : 'A';
      }
    }));
    const rcboMaEl = document.getElementById('inp-c-rcbo-ma');
    if (rcboMaEl) rcboMaEl.addEventListener('change', e => updateField(x => { x.rcdMa = Number(e.target.value) || 30; }));
    const rcboTypeEl = document.getElementById('inp-c-rcbo-type');
    if (rcboTypeEl) rcboTypeEl.addEventListener('change', e => updateField(x => { x.rcdType = e.target.value || 'A'; }));
    document.getElementById('inp-c-zs').addEventListener('change', e => updateField(x => {
      const s = e.target.value.trim().replace(',', '.');
      x.zs = s;
      x.zsOhm = s === '' ? '' : (isFinite(Number(s)) ? Number(s) : '');
    }));
    document.getElementById('inp-c-insul').addEventListener('change', e => updateField(x => x.insulMohm = e.target.value.trim()));
    document.getElementById('inp-c-model').addEventListener('change', e => updateField(x => x.model = e.target.value.trim()));
    document.getElementById('inp-c-notes').addEventListener('change', e => updateField(x => x.testNotes = e.target.value.trim()));
    const srcdChk = document.getElementById('inp-c-srcd');
    if (srcdChk) srcdChk.addEventListener('change', e => {
      updateField(x => {
        x.hasSeriesRcd = e.target.checked;
        if (x.hasSeriesRcd && !x.seriesRcd) {
          x.seriesRcd = getSeriesRcd(x);
        }
      });
      setTimeout(fitToViewport, 20);
    });
    const srcdAmps = document.getElementById('inp-c-srcd-amps');
    if (srcdAmps) srcdAmps.addEventListener('change', e => updateField(x => {
      x.seriesRcd = { ...getSeriesRcd(x), amps: Number(e.target.value) };
    }));
    const srcdMa = document.getElementById('inp-c-srcd-ma');
    if (srcdMa) srcdMa.addEventListener('change', e => updateField(x => {
      x.seriesRcd = { ...getSeriesRcd(x), ma: Number(e.target.value) };
    }));
    const srcdType = document.getElementById('inp-c-srcd-type');
    if (srcdType) srcdType.addEventListener('change', e => updateField(x => {
      x.seriesRcd = { ...getSeriesRcd(x), type: e.target.value };
    }));
    document.getElementById('inp-c-poles').addEventListener('change', e => updateField(x => {
      x.poles = e.target.value;
      if (isThreePhasePoles(x.poles)) {
        x.phase = '3~';
        if (x.cores < 4) x.cores = 5;
      } else {
        if (x.phase === '3~') x.phase = 'L1';
        if (x.cores > 3) x.cores = 3;
      }
    }));
    document.getElementById('inp-c-amps').addEventListener('change', e => updateField(x => {
      x.amps = Number(e.target.value);
    }));
    document.getElementById('inp-c-curve').addEventListener('change', e => updateField(x => x.curve = e.target.value));
    const cKaEl = document.getElementById('inp-c-ka');
    if (cKaEl) cKaEl.addEventListener('change', e => updateField(x => x.ka = Number(e.target.value)));
    document.getElementById('inp-c-phase').addEventListener('change', e => updateField(x => x.phase = e.target.value));
    document.getElementById('inp-c-kw').addEventListener('change', e => updateField(x => x.kw = Math.max(0, Number(e.target.value) || 0)));
    document.getElementById('inp-c-cable').addEventListener('change', e => updateField(x => x.cableType = e.target.value));
    document.getElementById('inp-c-install').addEventListener('change', e => updateField(x => x.install = e.target.value));
    document.getElementById('inp-c-cores').addEventListener('change', e => updateField(x => x.cores = Number(e.target.value)));
    document.getElementById('inp-c-sec').addEventListener('change', e => updateField(x => x.crossSection = Number(e.target.value)));
    document.getElementById('inp-c-len').addEventListener('change', e => updateField(x => {
      const v = Number(e.target.value);
      x.lengthM = (isFinite(v) && v > 0) ? Math.round(v) : 0;
    }));
    document.getElementById('inp-c-cond').addEventListener('change', e => updateField(x => x.conductor = e.target.value));
    const pullLenBtn = document.getElementById('btn-c-pull-len');
    if (pullLenBtn) {
      pullLenBtn.addEventListener('click', () => {
        const vd = analysis.vdMap && analysis.vdMap.get(c.id);
        if (vd && vd.fpAutoLen > 0) {
          updateField(x => { x.lengthM = vd.fpAutoLen; });
          showToast(`נמשך אורך כבל (${vd.fpAutoLen}m) מתכנית הבית`);
        }
      });
    }
    const fixSecBtn = document.getElementById('btn-c-fix-sec');
    if (fixSecBtn) {
      fixSecBtn.addEventListener('click', () => {
        const vd = analysis.vdMap && analysis.vdMap.get(c.id);
        if (vd && vd.recommendedSec) {
          updateField(x => { x.crossSection = vd.recommendedSec; });
          showToast(`חתך הכבל עודכן ל-${vd.recommendedSec}mm² בהתאם לחישוב מפל המתח!`);
        }
      });
    }

    document.getElementById('btn-c-move-prev').addEventListener('click', () => {
      if (idx > 0) commitChange(() => {
        const [item] = state.circuits.splice(idx, 1);
        state.circuits.splice(idx - 1, 0, item);
      });
    });
    document.getElementById('btn-c-move-next').addEventListener('click', () => {
      if (idx < state.circuits.length - 1) commitChange(() => {
        const [item] = state.circuits.splice(idx, 1);
        state.circuits.splice(idx + 1, 0, item);
      });
    });
    document.getElementById('btn-c-del').addEventListener('click', () => {
      const delId = c.id;
      const removedPts = getAllFloorPoints().filter(e => e.pt.circuitId === delId).length;
      closeInspector();
      document.getElementById('export-dropdown').classList.add('hidden');
      commitChange(() => {
        state.circuits.splice(idx, 1);
        ensureFloorPlans().forEach(fl => {
          const removedIds = new Set(fl.points.filter(p => p.circuitId === delId).map(p => p.id));
          fl.points = fl.points.filter(p => p.circuitId !== delId);
          fl.wires = fl.wires.filter(w => !removedIds.has(w.fromId) && !removedIds.has(w.toId));
        });
        ui.selection = { kind: 'none', id: null };
      });
      setView('canvas');
      showToast(removedPts ? `המעגל נמחק (והוסרו ${removedPts} נקודות מתכנית הבית)` : 'המעגל נמחק');
    });
    return;
  }

  if (ui.selection.kind === 'rcd') {
    const gIdx = state.rcdGroups.findIndex(g => g.id === ui.selection.id);
    if (gIdx === -1) {
      ui.selection = { kind: 'none', id: null };
      closeInspector();
      return renderInspector(analysis);
    }
    const g = state.rcdGroups[gIdx];
    badge.textContent = `F${gIdx + 1}`;
    title.textContent = g.name;

    const is3pPanel = state.meta.systemType === '3P';
    const rcdPhase = g.poles === '4P' ? '3~' : (g.phase && ['L1', 'L2', 'L3'].includes(g.phase) ? g.phase : 'L1');

    body.innerHTML = `
      <div class="space-y-3">
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">שם קבוצת פחת</label>
          <input id="inp-r-name" type="text" value="${esc(g.name)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
        </div>
        <div class="space-y-2.5">
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">קטבים</label>
            <select id="inp-r-poles" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              <option value="2P" ${g.poles === '2P' ? 'selected' : ''}>2P (חד-פאזי)</option>
              <option value="4P" ${g.poles === '4P' ? 'selected' : ''}>4P (תלת-פאזי)</option>
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">פאזה מזינה</label>
            <select id="inp-r-phase" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" ${g.poles === '4P' || !is3pPanel ? 'disabled' : ''}>
              ${g.poles === '4P'
                ? `<option value="3~" selected>3~ (L1 + L2 + L3)</option>`
                : (is3pPanel
                  ? ['L1', 'L2', 'L3'].map(ph => `<option value="${ph}" ${rcdPhase === ph ? 'selected' : ''}>פאזה ${ph}</option>`).join('')
                  : `<option value="L1" selected>פאזה L1 (חד-פאזי)</option>`)}
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">זרם נקוב (In)</label>
            <select id="inp-r-amps" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              ${[25, 40, 63, 80, 100].map(a => `<option value="${a}" ${Number(g.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">רגישות (IΔn)</label>
            <select id="inp-r-ma" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              ${[10, 30, 100, 300].map(m => `<option value="${m}" ${Number(g.ma) === m ? 'selected' : ''}>${m}mA</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">סוג (Type)</label>
            <select id="inp-r-type" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              ${['A', 'AC', 'B', 'F'].map(t => `<option value="${t}" ${g.type === t ? 'selected' : ''}>Type ${t}</option>`).join('')}
            </select>
          </div>
          ${(() => {
            const feedOpts = typeof getRcdFeederOptions === 'function' ? getRcdFeederOptions(state, g.id) : [{ key: 'auto', label: '⚡ אוטומטי (תקני)' }];
            const curFeed = (g.fedFrom && feedOpts.some(o => o.key === g.fedFrom)) ? g.fedFrom : 'auto';
            return `
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">מוזן מ־ (מקור הזנה)</label>
              <select id="inp-r-fedfrom" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
                ${feedOpts.map(o => `<option value="${esc(o.key)}" ${curFeed === o.key ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </div>`;
          })()}
        </div>
        <div class="pt-3 border-t border-[var(--border)] flex flex-col gap-2">
          <div class="text-[var(--muted-foreground)] font-medium">הוספת מעגלים לקבוצה זו</div>
          <div class="flex items-center gap-1.5">
            <input id="inp-r-add-count" type="number" min="1" max="24" value="1" class="px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-center ltr-num" style="width:58px" />
            <button id="btn-r-add-circuit" class="flex-1 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-medium">+ הוסף מעגלים</button>
          </div>
          <button id="btn-r-del" class="w-full px-3 py-1.5 rounded-lg border border-[var(--error)] text-[var(--error)] hover:bg-[var(--secondary)] font-medium">מחק קבוצת פחת</button>
        </div>
      </div>
    `;

    const updR = (fn) => commitChange(() => fn(state.rcdGroups[gIdx]));
    document.getElementById('inp-r-name').addEventListener('change', e => updR(x => x.name = e.target.value));
    document.getElementById('inp-r-poles').addEventListener('change', e => updR(x => {
      x.poles = e.target.value;
      if (x.poles === '4P') {
        x.phase = '3~';
      } else {
        if (!['L1', 'L2', 'L3'].includes(x.phase)) x.phase = 'L1';
        state.circuits.forEach(c => {
          if (c.rcdGroupId === x.id && c.poles !== '3P' && c.poles !== '4P' && c.device !== 'RCBO') c.phase = x.phase;
        });
      }
    }));
    document.getElementById('inp-r-phase').addEventListener('change', e => updR(x => {
      x.phase = e.target.value;
      if (x.poles === '2P' && ['L1', 'L2', 'L3'].includes(x.phase)) {
        state.circuits.forEach(c => {
          if (c.rcdGroupId === x.id && c.poles !== '3P' && c.poles !== '4P' && c.device !== 'RCBO') c.phase = x.phase;
        });
      }
    }));
    document.getElementById('inp-r-amps').addEventListener('change', e => updR(x => x.amps = Number(e.target.value)));
    document.getElementById('inp-r-ma').addEventListener('change', e => updR(x => x.ma = Number(e.target.value)));
    document.getElementById('inp-r-type').addEventListener('change', e => updR(x => x.type = e.target.value));
    document.getElementById('inp-r-fedfrom')?.addEventListener('change', e => updR(x => { x.fedFrom = e.target.value || 'auto'; }));
    document.getElementById('btn-r-add-circuit').addEventListener('click', () => {
      const cnt = Math.max(1, Math.min(24, parseInt(document.getElementById('inp-r-add-count').value, 10) || 1));
      addNewCircuit(g.id, cnt, true);
    });
    document.getElementById('btn-r-del').addEventListener('click', () => {
      closeInspector();
      document.getElementById('export-dropdown').classList.add('hidden');
      commitChange(() => {
        state.rcdGroups.splice(gIdx, 1);
        const fallback = state.rcdGroups[0] ? state.rcdGroups[0].id : 'none';
        state.circuits.forEach(c => { if (c.rcdGroupId === g.id) c.rcdGroupId = fallback; });
        ui.selection = { kind: 'none', id: null };
      });
      setView('canvas');
      showToast('קבוצת הפחת נמחקה');
    });
    return;
  }

  // DEFAULT: PANEL & MAIN SUPPLY INSPECTOR
  const m = state.meta;
  const mb = m.mainBreaker;
  badge.textContent = 'ראשי';
  title.textContent = 'מאפייני לוח והזנה ראשית';

  body.innerHTML = `
    <div class="space-y-3">
      <div>
        <label class="block text-[var(--muted-foreground)] mb-1">שם הלוח</label>
        <input id="inp-m-panel" type="text" value="${esc(m.panelName)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
      </div>
      <div>
        <label class="block text-[var(--muted-foreground)] mb-1">שם הפרויקט</label>
        <input id="inp-m-proj" type="text" value="${esc(m.projectName)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
      </div>
      <div class="space-y-2.5">
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">מתכנן / חשמלאי</label>
          <input id="inp-m-des" type="text" value="${esc(m.designer)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">מהדורה</label>
          <input id="inp-m-rev" type="text" value="${esc(m.rev)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">תאריך</label>
          <input id="inp-m-date" type="date" value="${esc(m.date || '')}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        </div>
      </div>

      <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
        <div class="font-semibold">מערכת והזנה ראשית</div>
        <div class="space-y-2.5">
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">רשת מתח</label>
            <select id="inp-m-sys" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              <option value="3P" ${m.systemType === '3P' ? 'selected' : ''}>תלת-פאזי 3×400V</option>
              <option value="1P" ${m.systemType === '1P' ? 'selected' : ''}>חד-פאזי 1×230V</option>
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">שיטת הארקה</label>
            <select id="inp-m-earth" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              ${['TN-C-S', 'TN-S', 'TT', 'IT'].map(e => `<option value="${e}" ${m.earthing === e ? 'selected' : ''}>${e}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">כבל הזנה ראשי</label>
          <input id="inp-m-cable" type="text" value="${esc(m.incomingCable)}" class="w-full px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        </div>
      </div>

      <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
        <div class="font-semibold">מפסק ראשי (Q0)</div>
        <div class="space-y-2.5">
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">סוג מפסק</label>
            <select id="inp-mb-type" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              <option value="MCB" ${mb.type === 'MCB' ? 'selected' : ''}>מא"ז (MCB)</option>
              <option value="MCCB" ${mb.type === 'MCCB' ? 'selected' : ''}>מאמ"ת (MCCB)</option>
              <option value="Isolator" ${mb.type === 'Isolator' ? 'selected' : ''}>מפסק מנתק (ללא הגנה)</option>
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">קטבים</label>
            <select id="inp-mb-poles" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              ${['1P', '1P+N', '2P', '3P', '3P+N', '4P'].map(p => `<option value="${p}" ${mb.poles === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">זרם נקוב</label>
            <select id="inp-mb-amps" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
              ${[16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160].map(a => `<option value="${a}" ${Number(mb.amps) === a ? 'selected' : ''}>${a}A</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[var(--muted-foreground)] mb-1">כושר ניתוק (kA)</label>
            <select id="inp-mb-ka" ${mb.type === 'Isolator' ? 'disabled' : ''} class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num disabled:opacity-50">
              ${[6, 10, 15, 25, 36, 50].map(k => `<option value="${k}" ${Number(mb.ka) === k ? 'selected' : ''}>${k}kA</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">זרם קצר הזנה (Ik)</label>
              <select id="inp-m-supply-ik" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                ${[3.5, 6.5, 10, 15].map(k => `<option value="${k}" ${(Number(m.supplyIkKa) || 6.5) === k ? 'selected' : ''}>${k}kA</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-[var(--muted-foreground)] mb-1">אורך מזין (מ׳)</label>
              <input id="inp-m-feeder-len" type="number" min="1" max="200" step="1" value="${Number(m.feederLengthM) || 12}" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
            </div>
          </div>
        </div>
      </div>

      <div class="pt-2 border-t border-[var(--border)] space-y-2.5">
        <div class="font-semibold">רכיבי לוח מיוחדים ותצוגה</div>
        <label class="flex items-center justify-between cursor-pointer">
          <span>פחת ראשי סלקטיבי (אחרי מפסק ראשי)</span>
          <input id="inp-m-mainrcd" type="checkbox" class="accent-[var(--primary)]" ${m.hasMainRcd ? 'checked' : ''} />
        </label>
        ${m.hasMainRcd ? (() => {
          const mr = getMainRcd();
          return `
            <div class="space-y-2">
              <div>
                <label class="block text-[var(--muted-foreground)] mb-1">קטבים</label>
                <select id="inp-mr-poles" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                  <option value="2P" ${mr.poles === '2P' ? 'selected' : ''}>2P (חד-פאזי)</option>
                  <option value="4P" ${mr.poles === '4P' ? 'selected' : ''}>4P (תלת-פאזי)</option>
                </select>
              </div>
              <div>
                <label class="block text-[var(--muted-foreground)] mb-1">זרם נקוב (In)</label>
                <select id="inp-mr-amps" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                  ${[25, 40, 63, 80, 100, 125].map(a => `<option value="${a}" ${mr.amps === a ? 'selected' : ''}>${a}A</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[var(--muted-foreground)] mb-1">רגישות (IΔn)</label>
                <select id="inp-mr-ma" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                  ${[30, 100, 300, 500].map(v => `<option value="${v}" ${mr.ma === v ? 'selected' : ''}>${v}mA</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[var(--muted-foreground)] mb-1">סוג (Type)</label>
                <select id="inp-mr-type" class="w-full px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num">
                  <option value="S" ${mr.type === 'S' ? 'selected' : ''}>Type S (סלקטיבי)</option>
                  <option value="A" ${mr.type === 'A' ? 'selected' : ''}>Type A</option>
                  <option value="AC" ${mr.type === 'AC' ? 'selected' : ''}>Type AC</option>
                  <option value="B" ${mr.type === 'B' ? 'selected' : ''}>Type B</option>
                </select>
              </div>
            </div>
          `;
        })() : ''}
        <label class="flex items-center justify-between cursor-pointer">
          <span>מפסק מחליף 1-0-2 (רשת / גנרטור)</span>
          <input id="inp-m-ts" type="checkbox" class="accent-[var(--primary)]" ${m.hasTransferSwitch ? 'checked' : ''} />
        </label>
        ${m.hasTransferSwitch ? `
          <input id="inp-m-tsspec" type="text" value="${esc(m.transferSwitchSpec || '1-0-2 4P 40A')}" placeholder="1-0-2 4P 40A" class="w-full px-2.5 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        ` : ''}
        <label class="flex items-center justify-between cursor-pointer">
          <span>מגן ברקים ונחשולי מתח (SPD)</span>
          <input id="inp-m-spd" type="checkbox" class="accent-[var(--primary)]" ${m.hasSpd ? 'checked' : ''} />
        </label>
        ${m.hasSpd ? `
          <input id="inp-m-spdspec" type="text" value="${esc(m.spdSpec)}" placeholder="T2 4P 40kA" class="w-full px-2.5 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        ` : ''}
        <label class="flex items-center justify-between cursor-pointer">
          <span>ממסר חוסר פאזה / הגנת מתח</span>
          <input id="inp-m-pr" type="checkbox" class="accent-[var(--primary)]" ${m.hasPhaseRelay ? 'checked' : ''} />
        </label>
        ${m.hasPhaseRelay ? `
          <input id="inp-m-prspec" type="text" value="${esc(m.phaseRelaySpec || '3P U</U>')}" placeholder="3P U</U>" class="w-full px-2.5 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] ltr-num" />
        ` : ''}
        <label class="flex items-center justify-between cursor-pointer">
          <span>רב-מודד / מונה אנרגיה (kWh)</span>
          <input id="inp-m-meter" type="checkbox" class="accent-[var(--primary)]" ${m.hasMeter ? 'checked' : ''} />
        </label>
        <div>
          <div class="flex justify-between mb-1">
            <span class="text-[var(--muted-foreground)]">מקדם ביקוש (בו-זמניות)</span>
            <span class="font-mono ltr-num font-semibold">${m.diversityFactor}</span>
          </div>
          <input id="inp-m-df" type="range" min="0.4" max="1" step="0.05" value="${m.diversityFactor}" class="w-full accent-[var(--primary)]" />
        </div>
        <div>
          <label class="block text-[var(--muted-foreground)] mb-1">כיוון סידור מעגלים בשרטוט</label>
          <select id="inp-m-dir" class="w-full px-2 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            <option value="rtl" ${m.flowDir !== 'ltr' ? 'selected' : ''}>ימין לשמאל (תקן עברי)</option>
            <option value="ltr" ${m.flowDir === 'ltr' ? 'selected' : ''}>שמאל לימין (בינלאומי)</option>
          </select>
        </div>
      </div>
    </div>
  `;

  const updM = (fn) => commitChange(() => fn(state.meta));
  document.getElementById('inp-m-panel').addEventListener('change', e => updM(x => x.panelName = e.target.value));
  document.getElementById('inp-m-proj').addEventListener('change', e => updM(x => x.projectName = e.target.value));
  document.getElementById('inp-m-des').addEventListener('change', e => updM(x => x.designer = e.target.value));
  document.getElementById('inp-m-rev').addEventListener('change', e => updM(x => x.rev = e.target.value));
  document.getElementById('inp-m-date').addEventListener('change', e => updM(x => x.date = e.target.value));
  document.getElementById('inp-m-sys').addEventListener('change', e => updM(x => {
    x.systemType = e.target.value;
    x.mainBreaker.poles = x.systemType === '3P' ? '3P' : '1P';
    if (x.mainRcd) x.mainRcd.poles = x.systemType === '3P' ? '4P' : '2P';
  }));
  document.getElementById('inp-m-earth').addEventListener('change', e => updM(x => x.earthing = e.target.value));
  document.getElementById('inp-m-cable').addEventListener('change', e => updM(x => x.incomingCable = e.target.value));
  document.getElementById('inp-mb-type').addEventListener('change', e => updM(x => x.mainBreaker.type = e.target.value));
  document.getElementById('inp-mb-poles').addEventListener('change', e => updM(x => x.mainBreaker.poles = e.target.value));
  document.getElementById('inp-mb-amps').addEventListener('change', e => updM(x => x.mainBreaker.amps = Number(e.target.value)));
  document.getElementById('inp-mb-ka').addEventListener('change', e => updM(x => x.mainBreaker.ka = Number(e.target.value)));
  const supIkEl = document.getElementById('inp-m-supply-ik');
  if (supIkEl) supIkEl.addEventListener('change', e => updM(x => x.supplyIkKa = Number(e.target.value) || 6.5));
  const fdrLenEl = document.getElementById('inp-m-feeder-len');
  if (fdrLenEl) fdrLenEl.addEventListener('change', e => updM(x => x.feederLengthM = Math.max(1, Math.min(250, Number(e.target.value) || 12))));
  document.getElementById('inp-m-mainrcd').addEventListener('change', e => {
    updM(x => {
      x.hasMainRcd = e.target.checked;
      if (x.hasMainRcd && !x.mainRcd) x.mainRcd = getMainRcd();
    });
    setTimeout(fitToViewport, 20);
  });
  const mrPoles = document.getElementById('inp-mr-poles');
  if (mrPoles) mrPoles.addEventListener('change', e => updM(x => { x.mainRcd = { ...getMainRcd(), poles: e.target.value }; }));
  const mrAmps = document.getElementById('inp-mr-amps');
  if (mrAmps) mrAmps.addEventListener('change', e => updM(x => { x.mainRcd = { ...getMainRcd(), amps: Number(e.target.value) }; }));
  const mrMa = document.getElementById('inp-mr-ma');
  if (mrMa) mrMa.addEventListener('change', e => updM(x => { x.mainRcd = { ...getMainRcd(), ma: Number(e.target.value) }; }));
  const mrType = document.getElementById('inp-mr-type');
  if (mrType) mrType.addEventListener('change', e => updM(x => { x.mainRcd = { ...getMainRcd(), type: e.target.value }; }));
  document.getElementById('inp-m-ts').addEventListener('change', e => {
    updM(x => x.hasTransferSwitch = e.target.checked);
    setTimeout(fitToViewport, 20);
  });
  const tsSpecEl = document.getElementById('inp-m-tsspec');
  if (tsSpecEl) tsSpecEl.addEventListener('change', e => updM(x => x.transferSwitchSpec = e.target.value));
  document.getElementById('inp-m-spd').addEventListener('change', e => updM(x => x.hasSpd = e.target.checked));
  const spdSpecEl = document.getElementById('inp-m-spdspec');
  if (spdSpecEl) spdSpecEl.addEventListener('change', e => updM(x => x.spdSpec = e.target.value));
  document.getElementById('inp-m-pr').addEventListener('change', e => {
    updM(x => x.hasPhaseRelay = e.target.checked);
    setTimeout(fitToViewport, 20);
  });
  const prSpecEl = document.getElementById('inp-m-prspec');
  if (prSpecEl) prSpecEl.addEventListener('change', e => updM(x => x.phaseRelaySpec = e.target.value));
  document.getElementById('inp-m-meter').addEventListener('change', e => {
    updM(x => x.hasMeter = e.target.checked);
    setTimeout(fitToViewport, 20);
  });
  document.getElementById('inp-m-df').addEventListener('input', e => updM(x => x.diversityFactor = Number(e.target.value)));
  document.getElementById('inp-m-dir').addEventListener('change', e => updM(x => x.flowDir = e.target.value));
}
