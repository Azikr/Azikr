// ===================================================================================
// v232 — Real-Time 3D Interactive Electrical Panel Viewer (js/panel3d.js)
// Dynamically builds a 360° rotatable 3D cabinet directly from buildPanelDinLayout()
// and buildPanelWiringGraph() with Exploded Z-axis layers, X-Ray mode, rear-routed
// EPLAN 45° conductors behind DIN rails, White Comb Busbars, and Live 3D Current Flow.
// ===================================================================================

const panel3dState = {
  active: false,
  yaw: 32,
  pitch: 14,
  targetYaw: 32,
  targetPitch: 14,
  explode: 0,
  targetExplode: 0,
  zoom: 1.0,
  xray: false,
  simFlow: true,
  dragging: false,
  lastX: 0,
  lastY: 0,
  pulsePhase: 0,
  rafId: null,
  cachedScene: null,
  cachedExplode: -1,
  cachedXray: null
};

const PANEL3D_PRESETS = [
  { id: 'front', label: 'חזית', yaw: 0, pitch: 4, exp: 0 },
  { id: 'iso',   label: '3D זווית', yaw: 32, pitch: 14, exp: 0 },
  { id: 'exp',   label: 'פירוק Z', yaw: 44, pitch: 18, exp: 80 },
  { id: 'side',  label: 'מבט צד', yaw: 78, pitch: 10, exp: 25 },
  { id: 'rear',  label: 'מאחורי DIN', yaw: 154, pitch: 14, exp: 15 }
];

const PANEL3D_LIGHT = { x: 0.40, y: -0.52, z: 0.75 };

function panel3dRot(x, y, z, cy, sy, cp, sp) {
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  return { x: x1, y: y2, z: z2 };
}

function panel3dProject(p, W, H, dist) {
  const fov = Math.min(W, H) * 1.45 * panel3dState.zoom;
  const scale = fov / Math.max(140, dist - p.z);
  return { x: W / 2 + p.x * scale, y: H / 2 + p.y * scale, z: p.z, scale };
}

function panel3dShade(hex, factor) {
  if (!hex || hex[0] !== '#' || hex.length < 7) return hex || '#cbd5e1';
  const n = parseInt(hex.slice(1, 7), 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function buildPanel3DSceneData(expFrac, xrayOn) {
  const layout = typeof buildPanelDinLayout === 'function' ? buildPanelDinLayout() : null;
  if (!layout || !layout.rows || layout.rows.length === 0) return { boxes: [], wires: [], camDist: 650 };

  const graph = typeof buildPanelWiringGraph === 'function'
    ? buildPanelWiringGraph(layout, state)
    : { edges: [], combGroups: [] };

  const cols = Math.max(12, layout.cols || 18);
  const rowCount = Math.max(1, layout.rows.length);

  // World units (1 module = 18 units wide, 1 row = 112 units tall)
  const MOD = 18;
  const ROW_H = 112;
  const BRK_H = 66;
  const railW = cols * MOD;
  const cabW = railW + 56;
  const cabH = rowCount * ROW_H + 92;

  // Z-layer coordinates driven by Exploded Layers slider (0..1)
  const zBack = -62 - expFrac * 52;   // Cabinet backplate
  const zRear = -34 - expFrac * 18;   // Rear wiring harness behind DIN rails (Z = -1)
  const zRail = -14 + expFrac * 10;   // DIN rails (Z = 0)
  const zBrk  = -8  + expFrac * 26;   // Breakers (Z = 0)
  const zComb = 34  + expFrac * 52;   // White Comb Busbar (Z = +1)

  const boxes = [];
  const wires = [];
  const posByKey = new Map();

  // 1. Cabinet Backplate & Outer Depth Walls
  boxes.push({
    kind: 'cabinet',
    x0: -cabW / 2, y0: -cabH / 2, z0: zBack - 6,
    x1: cabW / 2,  y1: cabH / 2,  z1: zBack,
    base: '#e2e8f0', alpha: xrayOn ? 0.18 : 0.94
  });

  if (expFrac < 0.35) {
    const rimA = (xrayOn ? 0.14 : 0.68) * (1 - expFrac * 2.5);
    boxes.push({ kind: 'rim', x0: -cabW / 2, y0: -cabH / 2, z0: zBack, x1: -cabW / 2 + 6, y1: cabH / 2, z1: zBrk + 36, base: '#cbd5e1', alpha: rimA });
    boxes.push({ kind: 'rim', x0: cabW / 2 - 6, y0: -cabH / 2, z0: zBack, x1: cabW / 2, y1: cabH / 2, z1: zBrk + 36, base: '#cbd5e1', alpha: rimA });
  }

  // 2. Top Blue Neutral Bar(s) (-XN#) & Bottom Green-Yellow Earth Bar (-XPE)
  const nTopY = -cabH / 2 + 18;
  const peBotY = cabH / 2 - 22;
  const rcdCount = Math.max(1, (state.rcdGroups || []).length + (state.meta && state.meta.hasMainRcd ? 1 : 0));
  const nBarSpan = Math.min(railW - 12, Math.max(120, railW * 0.88));
  const nBarW = (nBarSpan - (rcdCount - 1) * 10) / rcdCount;
  const nBarPos = new Map();
  for (let i = 0; i < rcdCount; i++) {
    const nx0 = -nBarSpan / 2 + i * (nBarW + 10);
    const code = `-XN${i + 1}`;
    boxes.push({
      kind: 'nbar', label: code,
      x0: nx0, y0: nTopY, z0: zRail,
      x1: nx0 + nBarW, y1: nTopY + 11, z1: zRail + 12,
      base: '#2563eb', alpha: 0.96
    });
    nBarPos.set(i, { x: nx0 + nBarW / 2, y: nTopY + 6 });
  }
  boxes.push({
    kind: 'pebar', label: '-XPE',
    x0: -railW * 0.44, y0: peBotY, z0: zRail,
    x1: railW * 0.44,  y1: peBotY + 11, z1: zRail + 12,
    base: '#16a34a', alpha: 0.96
  });

  // 3. DIN Rails + Standoffs + All Real Board Modules
  const simActive = typeof simState !== 'undefined' && simState.active;
  layout.rows.forEach((row, rIdx) => {
    // Row 0 is bottom, row (rowCount - 1) is top
    const vRow = (rowCount - 1) - rIdx;
    const rowY = -cabH / 2 + 44 + vRow * ROW_H + ROW_H / 2;

    // Standoffs connecting backplate to DIN rail
    [-railW / 2 - 6, railW / 2 + 6].forEach(sx => {
      boxes.push({
        kind: 'standoff',
        x0: sx - 4, y0: rowY - 5, z0: zBack,
        x1: sx + 4, y1: rowY + 5, z1: zRail,
        base: '#94a3b8', alpha: 0.9
      });
    });

    // Metallic DIN rail
    boxes.push({
      kind: 'rail',
      x0: -railW / 2 - 10, y0: rowY - 8, z0: zRail,
      x1: railW / 2 + 10,  y1: rowY + 8, z1: zRail + 6,
      base: '#cbd5e1', alpha: xrayOn ? 0.40 : 0.98
    });

    (row.items || []).forEach(it => {
      const vc = layout.rtl ? (cols - it.startSlot - it.width) : it.startSlot;
      const x0 = -railW / 2 + vc * MOD + 1;
      const w = it.width * MOD - 2;
      const y0 = rowY - BRK_H / 2;
      posByKey.set(it.itemKey, { x0, w, cx: x0 + w / 2, y0, yC: rowY, rIdx, item: it });

      const isRcd = it.role === 'rcd';
      const isDist = it.role === 'distblock';
      const isSpd = it.role === 'spd';
      const isCtrl = it.role === 'control';
      const baseCol = isDist ? '#e0f2fe' : '#ffffff';
      const accentCol = isRcd ? '#2563eb' : (isSpd ? '#dc2626' : (isDist ? '#0284c7' : (isCtrl ? '#7c3aed' : null)));

      // Check live switch state if simulation is running
      let switchOn = true;
      if (simActive && typeof isNodeOwnSwitchOn === 'function') {
        switchOn = isNodeOwnSwitchOn(it.itemKey);
      }

      boxes.push({
        kind: 'breaker',
        label: it.code || '',
        abbModel: it.abbModel || '',
        breakingStamp: it.breakingStamp || '',
        isRcd,
        x0, y0, z0: zBrk,
        x1: x0 + w, y1: y0 + BRK_H, z1: zBrk + 36,
        base: baseCol,
        alpha: xrayOn ? 0.30 : 0.98
      });

      if (accentCol) {
        boxes.push({
          kind: 'accent',
          x0: x0 + 1.5, y0: y0 + 10, z0: zBrk + 36,
          x1: x0 + w - 1.5, y1: y0 + 14, z1: zBrk + 37.2,
          base: accentCol, alpha: xrayOn ? 0.45 : 1
        });
      }

      // 3D Toggle Lever + ON/OFF Flag on switchable breakers
      if (!isDist && !isSpd && it.role !== 'meter' && it.role !== 'relay') {
        const lw = isRcd ? Math.min(16, w * 0.28) : Math.max(9, w - 5);
        const lx = isRcd ? (x0 + w - lw - 4) : (x0 + (w - lw) / 2);
        const ly = switchOn ? (rowY - 6) : (rowY + 4);
        boxes.push({
          kind: 'lever',
          x0: lx, y0: ly, z0: zBrk + 36,
          x1: lx + lw, y1: ly + 10, z1: zBrk + 46,
          base: '#1e293b', alpha: xrayOn ? 0.45 : 1
        });
        boxes.push({
          kind: 'flag',
          x0: lx + 1, y0: switchOn ? (ly + 11) : (ly - 6), z0: zBrk + 36,
          x1: lx + lw - 1, y1: switchOn ? (ly + 16) : (ly - 1), z1: zBrk + 38,
          base: switchOn ? '#dc2626' : '#16a34a', alpha: xrayOn ? 0.5 : 1
        });
      }
    });
  });

  // 4. White 3D Comb Busbars + Copper Pins (Z = +1)
  (graph.combGroups || []).forEach(cg => {
    const src = posByKey.get(cg.fromKey);
    if (!src || !cg.items || cg.items.length === 0) return;
    let minX = src.x0 + 3;
    let maxX = src.x0 + src.w - 3;
    const dsts = [];
    cg.items.forEach(ch => {
      const dp = posByKey.get(ch.itemKey);
      if (!dp) return;
      dsts.push(dp);
      minX = Math.min(minX, dp.x0 + 3);
      maxX = Math.max(maxX, dp.x0 + dp.w - 3);
    });
    if (dsts.length === 0) return;

    const barY = src.y0 + BRK_H + 3;
    const drawPins = (pos, skipN) => {
      const poles = Math.max(1, Number(pos.item.poleCount) || Math.round(pos.item.width) || 1);
      for (let p = 0; p < poles; p++) {
        if (skipN && ((poles >= 4 && p === poles - 1) || (poles === 2 && p === 1))) continue;
        const px = pos.x0 + (p + 0.5) * (pos.w / poles);
        boxes.push({
          kind: 'pin',
          x0: px - 2, y0: barY - 8, z0: zBrk + 22,
          x1: px + 2, y1: barY + 1, z1: zComb,
          base: '#d97706', alpha: 1
        });
      }
    };
    drawPins(src, src.item.role === 'rcd');
    dsts.forEach(dp => drawPins(dp, false));

    boxes.push({
      kind: 'comb', label: 'COMB',
      x0: minX, y0: barY, z0: zComb,
      x1: maxX, y1: barY + 9, z1: zComb + 8,
      base: '#f8fafc', alpha: 1
    });
  });

  // 5. Real 3D Rear-Routed Conductors behind the DIN rails (Z = zRear)!
  const phaseCols = typeof WIRING_PHASE_COLORS !== 'undefined'
    ? WIRING_PHASE_COLORS
    : { L1: '#854d0e', L2: '#ea580c', L3: '#1c1917', N: '#2563eb', PE: '#16a34a', CTRL: '#7c3aed' };

  const getPoleX = (pos, cond, ci, cCount) => {
    const wMods = Math.max(1, pos.item.width || 1);
    if (wMods >= 3 && (cond === 'L1' || cond === 'L2' || cond === 'L3' || cond === 'N')) {
      const pIdx = cond === 'L1' ? 0 : (cond === 'L2' ? 1 : (cond === 'L3' ? 2 : Math.min(3, wMods - 1)));
      return pos.x0 + (pIdx + 0.5) * (pos.w / wMods);
    }
    if (wMods === 2 && (cond === 'N' || cond === 'L1' || cond === 'L2' || cond === 'L3')) {
      const pIdx = cond === 'N' ? 1 : 0;
      return pos.x0 + (pIdx + 0.5) * (pos.w / 2);
    }
    return pos.x0 + (ci + 0.5) * (pos.w / Math.max(1, cCount));
  };

  // Incoming 3P/1P supply from bottom rear into -Q0 bottom
  const mainPos = posByKey.get('main');
  if (mainPos) {
    const inPh = (state.meta && state.meta.systemType === '3P') ? ['L1', 'L2', 'L3'] : ['L1'];
    inPh.forEach((ph, pi) => {
      const px = getPoleX(mainPos, ph, pi, inPh.length);
      const botY = mainPos.y0 + BRK_H - 3;
      wires.push({
        color: phaseCols[ph], width: 2.8, live: !simActive || (typeof isSimMainEnergized === 'function' && isSimMainEnergized()),
        pts: [
          [px, peBotY + 8, zRear],
          [px, botY + 10, zRear],
          [px, botY + 10, zBrk + 16],
          [px, botY, zBrk + 16]
        ]
      });
    });
  }

  let crossIdx = 0;
  (graph.edges || []).forEach(edge => {
    if (edge.kind === 'comb') return;
    const src = posByKey.get(edge.fromKey);
    const dst = posByKey.get(edge.toKey);
    if (!src || !dst) return;
    const conds = edge.conductors || ['L1'];
    const sameRow = src.rIdx === dst.rIdx;
    const isLive = !simActive || (
      typeof isSimNodeEnergized === 'function' &&
      isSimNodeEnergized(edge.fromKey) &&
      isSimNodeEnergized(edge.toKey)
    );

    conds.forEach((cond, ci) => {
      const sx = getPoleX(src, cond, ci, conds.length);
      const dx = getPoleX(dst, cond, ci, conds.length);
      const col = phaseCols[cond] || phaseCols.L1;
      const zr = zRear - (ci % 4) * 2.6 - (sameRow ? 0 : (crossIdx % 3) * 3.5);

      if (sameRow) {
        const isLoad = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
        const sy = isLoad ? (src.y0 + BRK_H - 3) : (src.y0 + 3);
        const dy = isLoad ? (dst.y0 + BRK_H - 3) : (dst.y0 + 3);
        const ly = isLoad ? (sy + 10 + ci * 2.2) : (sy - 10 - ci * 2.2);
        wires.push({
          color: col, width: 2.3, live: isLive,
          pts: [
            [sx, sy, zBrk + 16],
            [sx, ly, zBrk + 16],
            [sx, ly, zr],
            [dx, ly, zr],
            [dx, ly, zBrk + 16],
            [dx, dy, zBrk + 16]
          ]
        });
      } else {
        // Cross-row: dives BEHIND DIN rail -> routes neatly behind rails to upper RCD/MCB!
        const isLoad = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
        const sy = src.y0 + 3;
        const dy = isLoad ? (dst.y0 + BRK_H - 3) : (dst.y0 + 3);
        const syOut = sy - 9 - ci * 2.0;
        const dyOut = isLoad ? (dy + 9 + ci * 2.0) : (dy - 9 - ci * 2.0);
        const ductX = -railW / 2 - 14 - (crossIdx % 4) * 3.2 - ci * 2.0;
        wires.push({
          color: col, width: 2.4, live: isLive,
          pts: [
            [sx, sy, zBrk + 16],
            [sx, syOut, zBrk + 16],
            [sx, syOut, zr],
            [ductX, syOut, zr],
            [ductX, dyOut, zr],
            [dx, dyOut, zr],
            [dx, dyOut, zBrk + 16],
            [dx, dy, zBrk + 16]
          ]
        });
      }
    });
    if (!sameRow) crossIdx++;
  });

  // Rear Neutral returns from each RCD -> behind rails -> top blue -XN# bar
  let nIdx = 0;
  posByKey.forEach((pos, key) => {
    if (pos.item.role !== 'rcd') return;
    const targetBar = nBarPos.get(nIdx % rcdCount);
    if (!targetBar) return;
    const nx = getPoleX(pos, 'N', 3, 4);
    const nBot = pos.y0 + BRK_H - 3;
    const rightDuctX = railW / 2 + 12 + (nIdx % 3) * 3.2;
    const zr = zRear - 12;
    wires.push({
      color: '#2563eb', width: 2.1, live: false,
      pts: [
        [nx, nBot, zBrk + 16],
        [nx, nBot + 10, zBrk + 16],
        [nx, nBot + 10, zr],
        [rightDuctX, nBot + 10, zr],
        [rightDuctX, targetBar.y, zr],
        [targetBar.x, targetBar.y, zr],
        [targetBar.x, targetBar.y, zRail + 6]
      ]
    });
    nIdx++;
  });

  // 3D Zip-ties along left vertical rear harness
  if (rowCount >= 2) {
    const tieX = -railW / 2 - 18;
    for (let ty = -cabH / 2 + 80; ty <= cabH / 2 - 70; ty += 68) {
      boxes.push({
        kind: 'tie',
        x0: tieX - 9, y0: ty - 2, z0: zRear - 14,
        x1: tieX + 9, y1: ty + 2, z1: zRear + 3,
        base: '#0f172a', alpha: 1
      });
    }
  }

  const camDist = Math.max(660, Math.max(cabW, cabH) * 1.68);
  return { boxes, wires, camDist };
}

function renderPanel3D(forceRebuild) {
  if (!panel3dState.active) return;
  const canvas = document.getElementById('panel-3d-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  const W = rect.width, H = rect.height;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const isDark = document.documentElement.classList.contains('dark');
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (isDark) {
    bg.addColorStop(0, '#0b1120');
    bg.addColorStop(1, '#1e293b');
  } else {
    bg.addColorStop(0, '#f8fafc');
    bg.addColorStop(1, '#e2e8f0');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const expFrac = panel3dState.explode / 100;
  if (forceRebuild || !panel3dState.cachedScene || Math.abs(panel3dState.cachedExplode - expFrac) > 0.002 || panel3dState.cachedXray !== panel3dState.xray) {
    panel3dState.cachedScene = buildPanel3DSceneData(expFrac, panel3dState.xray);
    panel3dState.cachedExplode = expFrac;
    panel3dState.cachedXray = panel3dState.xray;
  }

  const { boxes, wires, camDist } = panel3dState.cachedScene;
  const yawRad = (panel3dState.yaw * Math.PI) / 180;
  const pitchRad = (panel3dState.pitch * Math.PI) / 180;
  const cy = Math.cos(yawRad), sy = Math.sin(yawRad);
  const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);

  const drawList = [];

  boxes.forEach(b => {
    const raw = [
      [b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x1, b.y1, b.z0], [b.x0, b.y1, b.z0],
      [b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]
    ];
    const rot = raw.map(([x, y, z]) => panel3dRot(x, y, z, cy, sy, cp, sp));
    const proj = rot.map(p => panel3dProject(p, W, H, camDist));
    const faces = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1], isFront: true },
      { idx: [1, 0, 3, 2], n: [0, 0, -1] },
      { idx: [5, 1, 2, 6], n: [1, 0, 0] },
      { idx: [0, 4, 7, 3], n: [-1, 0, 0] },
      { idx: [0, 1, 5, 4], n: [0, -1, 0] },
      { idx: [7, 6, 2, 3], n: [0, 1, 0] }
    ];
    faces.forEach(f => {
      const p0 = proj[f.idx[0]], p1 = proj[f.idx[1]], p2 = proj[f.idx[2]];
      const cross = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
      if (cross < 0 && b.alpha > 0.85) return;
      const rn = panel3dRot(f.n[0], f.n[1], f.n[2], cy, sy, cp, sp);
      const dot = Math.max(0, rn.x * PANEL3D_LIGHT.x + rn.y * PANEL3D_LIGHT.y + rn.z * PANEL3D_LIGHT.z);
      const fill = panel3dShade(b.base, 0.68 + 0.34 * dot);
      const avgZ = f.idx.reduce((a, i) => a + rot[i].z, 0) / 4;
      drawList.push({
        z: avgZ,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = b.alpha;
          ctx.beginPath();
          f.idx.forEach((vi, k) => {
            const v = proj[vi];
            if (k === 0) ctx.moveTo(v.x, v.y);
            else ctx.lineTo(v.x, v.y);
          });
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = b.kind === 'tie' ? '#020617' : 'rgba(71,85,105,0.5)';
          ctx.lineWidth = b.kind === 'breaker' ? 0.85 : 0.6;
          ctx.stroke();

          if (f.isFront && b.label && cross > 0) {
            const cx = (proj[4].x + proj[6].x) / 2;
            const sc = proj[4].scale;
            const midY = (proj[4].y + proj[6].y) / 2;
            const cy2 = midY + (b.kind === 'breaker' ? -22 * sc : 3 * sc);
            ctx.direction = 'ltr';
            ctx.fillStyle = (b.kind === 'nbar' || b.kind === 'pebar') ? '#ffffff' : (b.isRcd ? '#1d4ed8' : '#0f172a');
            ctx.font = `800 ${Math.max(7, Math.round((b.kind === 'breaker' ? 8.0 : 7.5) * sc))}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(b.label, cx, cy2);
            if (b.kind === 'breaker' && (b.abbModel || b.breakingStamp) && sc > 0.55) {
              if (b.abbModel) {
                ctx.fillStyle = '#0369a1';
                ctx.font = `700 ${Math.max(5.2, Math.round(5.6 * sc))}px monospace`;
                ctx.fillText(b.abbModel, cx, midY - 14.5 * sc);
              }
              if (b.breakingStamp) {
                ctx.fillStyle = '#475569';
                ctx.font = `700 ${Math.max(5.0, Math.round(5.2 * sc))}px monospace`;
                ctx.fillText(`[${b.breakingStamp}]`, cx, midY + 24 * sc);
              }
            }
          }
          ctx.restore();
        }
      });
    });
  });

  wires.forEach(w => {
    const rotPts = w.pts.map(([x, y, z]) => panel3dRot(x, y, z, cy, sy, cp, sp));
    const projPts = rotPts.map(p => panel3dProject(p, W, H, camDist));
    for (let i = 0; i < projPts.length - 1; i++) {
      const a = projPts[i], b = projPts[i + 1];
      const avgZ = (rotPts[i].z + rotPts[i + 1].z) / 2;
      const lw = Math.max(1.5, w.width * ((a.scale + b.scale) / 2));
      drawList.push({
        z: avgZ,
        draw: () => {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = w.color;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.stroke();

          if (panel3dState.simFlow && w.live) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = Math.max(1.0, lw * 0.52);
            ctx.setLineDash([6, 10]);
            ctx.lineDashOffset = -panel3dState.pulsePhase;
            ctx.stroke();
          }
          ctx.restore();
        }
      });
    }
  });

  drawList.sort((a, b) => a.z - b.z);
  drawList.forEach(it => it.draw());

  const hud = document.getElementById('panel-3d-hud');
  if (hud) {
    hud.textContent = `3D PRO • ${Math.round(panel3dState.yaw)}°${panel3dState.explode > 0 ? ` • Z+${Math.round(panel3dState.explode)}%` : ''}`;
  }
}

function panel3dTick() {
  if (!panel3dState.active) { panel3dState.rafId = null; return; }
  let dirty = false;
  if (!panel3dState.dragging) {
    if (Math.abs(panel3dState.targetYaw - panel3dState.yaw) > 0.15) {
      panel3dState.yaw += (panel3dState.targetYaw - panel3dState.yaw) * 0.16;
      dirty = true;
    }
    if (Math.abs(panel3dState.targetPitch - panel3dState.pitch) > 0.15) {
      panel3dState.pitch += (panel3dState.targetPitch - panel3dState.pitch) * 0.16;
      dirty = true;
    }
    if (Math.abs(panel3dState.targetExplode - panel3dState.explode) > 0.2) {
      panel3dState.explode += (panel3dState.targetExplode - panel3dState.explode) * 0.16;
      const sl = document.getElementById('panel-3d-explode');
      if (sl) sl.value = Math.round(panel3dState.explode);
      dirty = true;
    }
  }
  if (panel3dState.simFlow) {
    panel3dState.pulsePhase = (panel3dState.pulsePhase + 0.65) % 16;
    dirty = true;
  }
  if (dirty) renderPanel3D(false);
  panel3dState.rafId = requestAnimationFrame(panel3dTick);
}

function setPanel3DMode(on) {
  const next = Boolean(on);
  panel3dState.active = next;
  const vp2d = document.getElementById('panel-viewport');
  const host3d = document.getElementById('panel-3d-host');
  const ctrl = document.getElementById('panel-3d-controls');
  const btn = document.getElementById('btn-panel-3d');

  if (vp2d) vp2d.classList.toggle('hidden', next);
  if (host3d) host3d.classList.toggle('hidden', !next);
  if (btn) {
    btn.classList.toggle('is-active', next);
    btn.classList.toggle('is-branch-open', next);
  }
  if (ctrl) {
    if (next && btn && btn.parentElement && btn.nextElementSibling !== ctrl) {
      btn.insertAdjacentElement('afterend', ctrl);
    }
    ctrl.classList.toggle('hidden', !next);
  }

  if (next) {
    panel3dState.cachedScene = null;
    setTimeout(() => renderPanel3D(true), 20);
    if (!panel3dState.rafId) panel3dState.rafId = requestAnimationFrame(panel3dTick);
    if (typeof showToast === 'function') showToast('🧊 תצוגת 3D פעילה — גרור לסיבוב 360° או פרק שכבות Z לראות חיווט אחורי');
  } else if (panel3dState.rafId) {
    cancelAnimationFrame(panel3dState.rafId);
    panel3dState.rafId = null;
  }
}

function initPanel3DControls() {
  const btn = document.getElementById('btn-panel-3d');
  if (btn) btn.addEventListener('click', () => setPanel3DMode(!panel3dState.active));

  const exitBtn = document.getElementById('btn-panel-3d-exit');
  if (exitBtn) exitBtn.addEventListener('click', () => setPanel3DMode(false));

  document.querySelectorAll('[data-p3d-preset]').forEach(b => {
    b.addEventListener('click', () => {
      const p = PANEL3D_PRESETS.find(x => x.id === b.getAttribute('data-p3d-preset'));
      if (!p) return;
      panel3dState.targetYaw = p.yaw;
      panel3dState.targetPitch = p.pitch;
      panel3dState.targetExplode = p.exp;
      renderPanel3D(false);
    });
  });

  const expSlider = document.getElementById('panel-3d-explode');
  if (expSlider) {
    expSlider.addEventListener('input', e => {
      panel3dState.explode = panel3dState.targetExplode = Number(e.target.value);
      renderPanel3D(true);
    });
  }

  const xrayBtn = document.getElementById('btn-panel-3d-xray');
  if (xrayBtn) {
    xrayBtn.addEventListener('click', () => {
      panel3dState.xray = !panel3dState.xray;
      xrayBtn.classList.toggle('is-active', panel3dState.xray);
      renderPanel3D(true);
    });
  }

  const simBtn = document.getElementById('btn-panel-3d-sim');
  if (simBtn) {
    simBtn.classList.toggle('is-active', panel3dState.simFlow);
    simBtn.addEventListener('click', () => {
      panel3dState.simFlow = !panel3dState.simFlow;
      simBtn.classList.toggle('is-active', panel3dState.simFlow);
      renderPanel3D(false);
    });
  }

  const canvas = document.getElementById('panel-3d-canvas');
  if (canvas) {
    const onDown = (x, y) => { panel3dState.dragging = true; panel3dState.lastX = x; panel3dState.lastY = y; };
    const onMove = (x, y) => {
      if (!panel3dState.dragging || !panel3dState.active) return;
      panel3dState.yaw += (x - panel3dState.lastX) * 0.6;
      panel3dState.pitch = Math.max(-50, Math.min(50, panel3dState.pitch + (y - panel3dState.lastY) * 0.45));
      panel3dState.targetYaw = panel3dState.yaw;
      panel3dState.targetPitch = panel3dState.pitch;
      panel3dState.lastX = x;
      panel3dState.lastY = y;
      renderPanel3D(false);
    };
    const onUp = () => { panel3dState.dragging = false; };

    canvas.addEventListener('mousedown', e => onDown(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('touchstart', e => { if (e.touches[0]) onDown(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    canvas.addEventListener('touchmove', e => { if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    window.addEventListener('touchend', onUp);
    canvas.addEventListener('wheel', e => {
      if (!panel3dState.active) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      panel3dState.zoom = Math.max(0.55, Math.min(2.4, panel3dState.zoom + delta));
      renderPanel3D(false);
    }, { passive: false });
    window.addEventListener('resize', () => { if (panel3dState.active) renderPanel3D(false); });
  }
}

(function bootPanel3D() {
  initPanel3DControls();
})();
