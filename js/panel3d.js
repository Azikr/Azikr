// ===================================================================================
// v244 — Photorealistic ABB System pro M compact® 3D Electrical Panel Viewer (js/panel3d.js)
// Dynamically builds a 360° rotatable 3D cabinet directly from buildPanelDinLayout()
// and buildPanelWiringGraph() with 3-tier ABB stepped housings, perspective-aligned
// ABB faceplates (S200/F200/DS201/ESB..N), metallic terminal screws, sculpted 3D toggles,
// raised blue T TEST pushbuttons, Exploded Z-axis layers, X-Ray mode, and Live 3D Current Flow.
// ===================================================================================

const panel3dState = {
  active: false,
  yaw: 26,
  pitch: 12,
  targetYaw: 26,
  targetPitch: 12,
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
  { id: 'iso',   label: '3D זווית', yaw: 26, pitch: 12, exp: 0 },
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

// Helper: map local 2D faceplate coordinates (0..localW, 0..localH) onto projected 3D quad (pTL, pTR, pBL)
function panel3dApplyQuadTransform(ctx, pTL, pTR, pBL, localW, localH) {
  const ux = (pTR.x - pTL.x) / localW;
  const uy = (pTR.y - pTL.y) / localW;
  const vx = (pBL.x - pTL.x) / localH;
  const vy = (pBL.y - pTL.y) / localH;
  ctx.transform(ux, uy, vx, vy, pTL.x, pTL.y);
}

// Photorealistic ABB System pro M compact® Faceplate drawn in true 3D perspective onto front escutcheon quad
function drawAbb3DFaceplate(ctx, b, localW, localH) {
  const it = b.item || {};
  const role = it.role || 'mcb';
  const isRcd = role === 'rcd';
  const isRcbo = role === 'rcbo';
  const isMain = role === 'main';
  const isCtrl = role === 'control';
  const isDist = role === 'distblock';
  const isSpd = role === 'spd';
  const poles = Math.max(1, Number(it.poleCount) || Math.round(it.width) || 1);

  ctx.direction = 'ltr';

  // Subtle top highlight bevel & bottom shadow bevel on protruding ABB nose
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillRect(0.5, 0.5, localW - 1, 1.4);
  ctx.fillStyle = 'rgba(100,116,139,0.22)';
  ctx.fillRect(0.5, localH - 1.6, localW - 1, 1.2);

  // Vertical hairline pole seams on multi-pole MCBs
  if ((role === 'mcb' || isMain) && poles >= 2) {
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 0.6;
    for (let p = 1; p < poles; p++) {
      const sx = (p * localW) / poles;
      ctx.beginPath();
      ctx.moveTo(sx, 1);
      ctx.lineTo(sx, localH - 1);
      ctx.stroke();
    }
  }

  if (isDist) {
    // Translucent blue DIN Distribution Block (-XD1) showing internal brass busbars
    ctx.fillStyle = '#0369a1';
    ctx.font = '800 5.6px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(it.code || '-XD1', 3, 7);
    ctx.textAlign = 'right';
    ctx.fillText(it.rating || '125A', localW - 3, 7);
    for (let r = 0; r < 4; r++) {
      const by = 11 + r * 8.2;
      ctx.fillStyle = '#b45309';
      ctx.fillRect(4, by, localW - 8, 5.2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(4, by, localW - 8, 1.6);
      for (let h = 0; h < 6; h++) {
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.arc(8 + h * ((localW - 16) / 5), by + 2.6, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (isSpd) {
    // Pluggable ABB OVR T2 SPD cartridges
    const pCnt = Math.max(2, Math.round(it.width) || 4);
    const pw = localW / pCnt;
    for (let p = 0; p < pCnt; p++) {
      const px = p * pw + 1.5;
      const cw = pw - 3;
      const isNpe = p === pCnt - 1 && pCnt >= 4;
      ctx.fillStyle = isNpe ? '#2563eb' : '#dc2626';
      ctx.fillRect(px, 2, cw, 3.2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px + 2, 8, cw - 4, 6);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(px + 3, 9, cw - 6, 4);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 5.0px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isNpe ? 'N-PE' : `L${p + 1}`, px + cw / 2, 22);
      ctx.fillStyle = '#475569';
      ctx.font = '700 4.2px monospace';
      ctx.fillText('T2 40kA', px + cw / 2, 30);
    }
    return;
  }

  if (isRcd) {
    // Official ABB F200 (F202 / F204) RCCB Faceplate
    const subUp = String(it.sub || '').toUpperCase();
    const isApr = subUp.includes('AP-R') || subUp.includes('APR');
    const isSel = /\bS\b/.test(subUp) || subUp.includes('TYPE S') || subUp.includes('B S');
    const isTypeB = /\bB\b/.test(subUp) || subUp.includes('B S');
    const isWide = localW >= 48;
    const fModel = `F20${isWide ? '4' : '2'} ${isTypeB ? (isSel ? 'B S' : 'B') : (isApr ? 'AP-R' : (isSel ? 'A S' : 'A'))}`;

    ctx.fillStyle = isSel ? '#0f766e' : '#1d4ed8';
    ctx.fillRect(1, 9.5, localW - 2, 2.6);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(2.5, 2.2, 11.5, 5.2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 4.2px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ABB', 8.25, 6.2);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 5.6px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${it.code || '-F1'}`, 16, 6.8);
    ctx.fillStyle = '#475569';
    ctx.font = '700 4.8px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${it.rating || '40A'} ${it.sub || '30mA'}`, localW - 2.5, 6.8);

    ctx.fillStyle = '#0369a1';
    ctx.font = '800 5.2px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(fModel, 3, 18.5);

    if (isWide) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, 21.5, 14, 7.5);
      ctx.strokeRect(3, 21.5, 14, 7.5);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(4.5, 25.2);
      ctx.quadraticCurveTo(6.5, 22.5, 8.5, 25.2);
      ctx.quadraticCurveTo(10.5, 27.8, 12.5, 25.2);
      ctx.stroke();

      if (isSel) {
        ctx.fillStyle = '#f0fdfa'; ctx.strokeStyle = '#0f766e';
        ctx.fillRect(19, 21.5, 8, 7.5); ctx.strokeRect(19, 21.5, 8, 7.5);
        ctx.fillStyle = '#0f766e'; ctx.font = '800 5.2px monospace'; ctx.textAlign = 'center';
        ctx.fillText('S', 23, 27);
      } else if (isApr) {
        ctx.fillStyle = '#ecfdf5'; ctx.strokeStyle = '#059669';
        ctx.fillRect(19, 21.5, 15, 7.5); ctx.strokeRect(19, 21.5, 15, 7.5);
        ctx.fillStyle = '#047857'; ctx.font = '800 4.3px monospace'; ctx.textAlign = 'center';
        ctx.fillText('AP-R', 26.5, 26.8);
      } else if (isTypeB) {
        ctx.fillStyle = '#eff6ff'; ctx.strokeStyle = '#1d4ed8';
        ctx.fillRect(19, 21.5, 9, 7.5); ctx.strokeRect(19, 21.5, 9, 7.5);
        ctx.fillStyle = '#1d4ed8'; ctx.font = '800 5.2px monospace'; ctx.textAlign = 'center';
        ctx.fillText('B', 23.5, 27);
      }
      ctx.fillStyle = '#64748b';
      ctx.font = '700 4.5px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('400V~ • 10kA', 3, 37);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '700 4.4px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('230V~', 3, 36);
    }
    return;
  }

  if (isRcbo) {
    const rcboModel = (Number(it.ka) || 6) >= 10 ? (localW >= 48 ? 'DS203M' : 'DS201M') : (localW >= 48 ? 'DS203' : 'DS201');
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(1, 9.2, localW - 2, 2.4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(2, 2.2, 10, 4.8);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 3.8px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ABB', 7, 5.8);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 5.0px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`${it.code || '-FC1'}`, 13.5, 6.4);
    ctx.fillStyle = '#0369a1'; ctx.font = '800 4.6px monospace'; ctx.textAlign = 'right';
    ctx.fillText(rcboModel, localW - 2, 6.4);
    const kaStr = String(Math.round((Number(it.ka) || 6) * 1000));
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.6;
    ctx.fillRect(localW - 15, 13.5, 13, 5.5); ctx.strokeRect(localW - 15, 13.5, 13, 5.5);
    ctx.fillStyle = '#1e293b'; ctx.font = '700 4.2px monospace'; ctx.textAlign = 'center';
    ctx.fillText(kaStr, localW - 8.5, 17.6);
    return;
  }

  if (isCtrl) {
    const acc = it.accent || '#7c3aed';
    ctx.fillStyle = acc;
    ctx.fillRect(1, 8.8, localW - 2, 2.3);
    ctx.fillStyle = '#0f172a'; ctx.font = '800 5.2px monospace'; ctx.textAlign = 'left';
    ctx.fillText(it.code || '-KM1', 2.5, 6.5);
    if (localW >= 28) {
      ctx.fillStyle = acc; ctx.font = '700 4.5px monospace'; ctx.textAlign = 'right';
      ctx.fillText(it.rating || '', localW - 2.5, 6.5);
    }
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(2.5, 13, 10, 4.6);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 3.7px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ABB', 7.5, 16.5);
    if (localW >= 32) {
      ctx.fillStyle = '#0f172a'; ctx.font = '800 4.6px monospace'; ctx.textAlign = 'left';
      ctx.fillText(it.abbModel || 'ESB40-40N', 14.5, 16.8);
    }
    if (localW >= 32) {
      const dw = Math.min(24, localW * 0.45);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 0.6;
      ctx.fillRect(2.5, 20, dw, 14); ctx.strokeRect(2.5, 20, dw, 14);
      ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 0.65;
      ctx.strokeRect(4.2, 24, 3.6, 6);
      const nC = Math.min(4, Math.max(2, Number(it.kmPoles) || (it.width >= 3 ? 4 : 2)));
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.65;
      for (let c = 0; c < nC; c++) {
        const lx = 10.5 + c * ((dw - 10) / Math.max(1, nC));
        ctx.beginPath();
        ctx.moveTo(lx, 22); ctx.lineTo(lx, 25.5);
        ctx.moveTo(lx - 1.3, 26.2); ctx.lineTo(lx, 29); ctx.lineTo(lx, 32);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#475569'; ctx.font = '700 4.4px monospace'; ctx.textAlign = 'center';
    ctx.fillText((it.sub || '230V~').slice(0, 14), localW / 2, localH - 3);
    return;
  }

  // Official ABB System pro M compact® MCB / Main Breaker (S200 / S200M / S200P / SN201 / S750DR / S800)
  const isWideMcb = localW >= 30;
  const kaStr = it.breakingStamp ? String(it.breakingStamp) : String(Math.round((Number(it.ka) || (isMain ? 10 : 6)) * 1000));
  const abbModel = it.abbModel || (isWideMcb ? `S20${poles}` : 'S201');

  if (isMain || isWideMcb) {
    ctx.fillStyle = it.abbSeries === 'S750DR' ? '#0f766e' : '#1d4ed8';
    ctx.fillRect(1, 9.2, localW - 2, 2.3);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(2.5, 2.0, 10.5, 5.0);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 4.0px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ABB', 7.75, 5.8);
    const shortRat = String(it.rating || '').replace(/^[1-4]P\s*/i, '');
    ctx.fillStyle = '#0f172a'; ctx.font = '800 4.8px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`${it.code || '-Q0'} ${shortRat}`, 14.5, 6.4);
    ctx.fillStyle = '#0369a1'; ctx.font = '800 4.6px monospace'; ctx.textAlign = 'right';
    ctx.fillText(abbModel, localW - 2.5, 6.4);
    const kw = kaStr.length >= 5 ? 16 : 13.5;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.6;
    ctx.fillRect(3, 13.2, kw, 5.5); ctx.strokeRect(3, 13.2, kw, 5.5);
    ctx.fillStyle = '#1e293b'; ctx.font = '700 4.3px monospace'; ctx.textAlign = 'center';
    ctx.fillText(kaStr, 3 + kw / 2, 17.3);
    ctx.fillStyle = '#64748b'; ctx.font = '700 4.4px monospace'; ctx.textAlign = 'right';
    ctx.fillText(poles >= 3 ? '400V~' : '230V~', localW - 3, 17.3);
  } else {
    // Crisp 1M ABB S201 / SN201 Faceplate (zero overlap)
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(1.5, 1.8, 7.6, 3.8);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 3.0px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ABB', 5.3, 4.7);
    ctx.fillStyle = '#0369a1'; ctx.font = '800 3.0px monospace'; ctx.textAlign = 'right';
    ctx.fillText(abbModel.slice(0, 5), localW - 1.2, 4.7);
    ctx.fillStyle = '#475569'; ctx.font = '700 3.8px monospace'; ctx.textAlign = 'left';
    ctx.fillText(it.code || '-Q1', 1.6, 10.0);
    ctx.fillStyle = it.accent || '#854d0e';
    ctx.beginPath(); ctx.arc(localW - 2.6, 8.6, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.font = '800 5.3px monospace'; ctx.textAlign = 'left';
    ctx.fillText(it.rating || 'C16', 1.6, 15.8);
    const kw = kaStr.length >= 5 ? 10.6 : 9.4;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 0.45;
    ctx.fillRect(1.4, localH - 8.2, kw, 4.6); ctx.strokeRect(1.4, localH - 8.2, kw, 4.6);
    ctx.fillStyle = '#1e293b'; ctx.font = '700 3.1px monospace'; ctx.textAlign = 'center';
    ctx.fillText(kaStr, 1.4 + kw / 2, localH - 4.8);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(1.4 + kw + 0.9, localH - 8.2, 3.8, 4.6);
    ctx.strokeRect(1.4 + kw + 0.9, localH - 8.2, 3.8, 4.6);
    ctx.fillStyle = '#1e293b'; ctx.fillText('3', 1.4 + kw + 2.8, localH - 4.8);
  }
}

// Recessed Metallic Terminal Screws drawn on Top & Bottom ABB Terminal Shelves
function drawAbb3DTerminalLedge(ctx, b, localW, localH) {
  const it = b.item || {};
  const poles = Math.max(1, Number(it.poleCount) || Math.round(it.width) || 1);
  const isNLast = it.role === 'rcd' || it.role === 'rcbo' || it.role === 'spd' || it.compact1P1N;
  const pitch = localW / poles;
  for (let p = 0; p < poles; p++) {
    const cx = (p + 0.5) * pitch;
    const cy = localH * 0.52;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - Math.min(5.2, pitch * 0.34), cy - 4.2, Math.min(10.4, pitch * 0.68), 8.4);
    ctx.fillStyle = '#64748b';
    ctx.beginPath(); ctx.arc(cx, cy, Math.min(3.3, pitch * 0.24), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.arc(cx - 0.5, cy - 0.5, Math.min(2.2, pitch * 0.16), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx - 1.8, cy); ctx.lineTo(cx + 1.8, cy);
    ctx.moveTo(cx, cy - 1.8); ctx.lineTo(cx, cy + 1.8);
    ctx.stroke();
    if (isNLast && p === poles - 1) {
      ctx.fillStyle = '#2563eb'; ctx.font = '800 4.0px monospace'; ctx.textAlign = 'right';
      ctx.fillText('N', (p + 1) * pitch - 1.5, localH - 1.5);
    }
  }
}

function buildPanel3DSceneData(expFrac, xrayOn) {
  const layout = typeof buildPanelDinLayout === 'function' ? buildPanelDinLayout() : null;
  if (!layout || !layout.rows || layout.rows.length === 0) return { boxes: [], wires: [], camDist: 650 };

  const graph = typeof buildPanelWiringGraph === 'function'
    ? buildPanelWiringGraph(layout, state)
    : { edges: [], combGroups: [] };

  const cols = Math.max(12, layout.cols || 18);
  const rowCount = Math.max(1, layout.rows.length);

  // World units (1 module = 18 units wide, 1 row = 114 units tall, real ABB 85mm/45mm stepped proportions!)
  const MOD = 18;
  const ROW_H = 114;
  const BRK_H = 74;
  const NOSE_H = 44;
  const LEDGE_H = (BRK_H - NOSE_H) / 2;
  const railW = cols * MOD;
  const cabW = railW + 58;
  const cabH = rowCount * ROW_H + 94;

  const zBack = -62 - expFrac * 52;
  const zRear = -34 - expFrac * 18;
  const zRail = -14 + expFrac * 10;
  const zBrk  = -8  + expFrac * 26;
  const zComb = 28  + expFrac * 52;

  const boxes = [];
  const wires = [];
  const posByKey = new Map();

  // Layer 0: Cabinet Backplate & Outer Steel Enclosure Walls (strictly behind rails & breakers!)
  boxes.push({
    kind: 'cabinet', layer: 0,
    x0: -cabW / 2, y0: -cabH / 2, z0: zBack - 6,
    x1: cabW / 2,  y1: cabH / 2,  z1: zBack,
    base: '#dfe6ee', alpha: xrayOn ? 0.16 : 0.96
  });

  if (expFrac < 0.35) {
    const rimA = (xrayOn ? 0.14 : 0.82) * (1 - expFrac * 2.5);
    boxes.push({ kind: 'rim', layer: 0, x0: -cabW / 2, y0: -cabH / 2, z0: zBack, x1: -cabW / 2 + 6, y1: cabH / 2, z1: zBrk + 34, base: '#cbd5e1', alpha: rimA });
    boxes.push({ kind: 'rim', layer: 0, x0: cabW / 2 - 6, y0: -cabH / 2, z0: zBack, x1: cabW / 2, y1: cabH / 2, z1: zBrk + 34, base: '#cbd5e1', alpha: rimA });
  }

  // Layer 2: Top Blue Neutral Bar(s) (-XN#) & Bottom Green-Yellow Earth Bar (-XPE)
  const nTopY = -cabH / 2 + 16;
  const peBotY = cabH / 2 - 22;
  const rcdCount = Math.max(1, (state.rcdGroups || []).length + (state.meta && state.meta.hasMainRcd ? 1 : 0));
  const nBarSpan = Math.min(railW - 12, Math.max(120, railW * 0.88));
  const nBarW = (nBarSpan - (rcdCount - 1) * 8) / rcdCount;
  const nBarPos = new Map();
  for (let i = 0; i < rcdCount; i++) {
    const nx0 = -nBarSpan / 2 + i * (nBarW + 8);
    boxes.push({
      kind: 'nbar', layer: 2, label: `-XN${i + 1}`,
      x0: nx0, y0: nTopY, z0: zRail,
      x1: nx0 + nBarW, y1: nTopY + 11, z1: zRail + 12,
      base: '#2563eb', alpha: 0.98
    });
    nBarPos.set(i, { x: nx0 + nBarW / 2, y: nTopY + 6 });
  }
  boxes.push({
    kind: 'pebar', layer: 2, label: '-XPE',
    x0: -railW * 0.44, y0: peBotY, z0: zRail,
    x1: railW * 0.44,  y1: peBotY + 11, z1: zRail + 12,
    base: '#16a34a', alpha: 0.98
  });

  // Layer 2-5: DIN Rails + Real Stepped 3-Tier ABB System pro M compact® Modules
  const simActive = typeof simState !== 'undefined' && simState.active;
  layout.rows.forEach((row, rIdx) => {
    const vRow = (rowCount - 1) - rIdx;
    const rowY = -cabH / 2 + 44 + vRow * ROW_H + ROW_H / 2;

    [-railW / 2 - 6, railW / 2 + 6].forEach(sx => {
      boxes.push({
        kind: 'standoff', layer: 1,
        x0: sx - 4, y0: rowY - 5, z0: zBack,
        x1: sx + 4, y1: rowY + 5, z1: zRail,
        base: '#94a3b8', alpha: 0.95
      });
    });

    // 35mm Omega-Hat Brushed Steel DIN Rail
    boxes.push({
      kind: 'rail', layer: 2,
      x0: -railW / 2 - 10, y0: rowY - 9, z0: zRail,
      x1: railW / 2 + 10,  y1: rowY + 9, z1: zRail + 3,
      base: '#94a3b8', alpha: xrayOn ? 0.40 : 0.98
    });
    boxes.push({
      kind: 'rail', layer: 2,
      x0: -railW / 2 - 10, y0: rowY - 6, z0: zRail + 3,
      x1: railW / 2 + 10,  y1: rowY + 6, z1: zRail + 6.5,
      base: '#cbd5e1', alpha: xrayOn ? 0.42 : 0.99
    });

    (row.items || []).forEach(it => {
      const vc = layout.rtl ? (cols - it.startSlot - it.width) : it.startSlot;
      const x0 = -railW / 2 + vc * MOD + 0.8;
      const w = it.width * MOD - 1.6;
      const y0 = rowY - BRK_H / 2;
      const noseY0 = rowY - NOSE_H / 2;
      posByKey.set(it.itemKey, { x0, w, cx: x0 + w / 2, y0, yC: rowY, rIdx, item: it });

      const isRcd = it.role === 'rcd';
      const isRcbo = it.role === 'rcbo';
      const isDist = it.role === 'distblock';
      const isSpd = it.role === 'spd';
      const isCtrl = it.role === 'control';
      const baseAlpha = xrayOn ? 0.30 : 0.99;

      let switchOn = true;
      if (simActive && typeof isNodeOwnSwitchOn === 'function') {
        switchOn = isNodeOwnSwitchOn(it.itemKey);
      }

      // TIER 1 (Layer 3): Rear Full-Height DIN Housing (zBrk -> zBrk + 22)
      boxes.push({
        kind: 'breaker_base', layer: 3,
        x0, y0, z0: zBrk,
        x1: x0 + w, y1: y0 + BRK_H, z1: zBrk + 22,
        base: isDist ? '#bae6fd' : '#e2e8f0',
        alpha: baseAlpha
      });

      // Top & Bottom Terminal Ledges with Metallic Pozidriv Screws
      if (!isDist) {
        boxes.push({
          kind: 'terminal_ledge', layer: 3, item: it, localW: w, localH: LEDGE_H,
          x0: x0 + 0.4, y0: y0 + 0.4, z0: zBrk + 22,
          x1: x0 + w - 0.4, y1: noseY0, z1: zBrk + 26,
          base: '#eef2f6', alpha: baseAlpha
        });
        boxes.push({
          kind: 'terminal_ledge', layer: 3, item: it, localW: w, localH: LEDGE_H,
          x0: x0 + 0.4, y0: noseY0 + NOSE_H, z0: zBrk + 22,
          x1: x0 + w - 0.4, y1: y0 + BRK_H - 0.4, z1: zBrk + 26,
          base: '#eef2f6', alpha: baseAlpha
        });
      }

      // TIER 2 (Layer 4): Protruding 45mm ABB Front Escutcheon Nose with Perspective-Aligned Faceplate
      boxes.push({
        kind: 'breaker_nose', layer: 4, item: it, localW: w, localH: isDist ? BRK_H - 4 : NOSE_H,
        x0: x0 + 0.3,
        y0: isDist ? (y0 + 2) : noseY0,
        z0: zBrk + 22,
        x1: x0 + w - 0.3,
        y1: isDist ? (y0 + BRK_H - 2) : (noseY0 + NOSE_H),
        z1: zBrk + 38,
        base: isDist ? '#e0f2fe' : '#f8fafc',
        alpha: xrayOn ? 0.38 : (isDist ? 0.90 : 0.99)
      });

      // TIER 3 (Layer 5): Sculpted 3D Actuators
      if (isRcd || isRcbo) {
        const isWide = w >= 48;
        const tbW = isWide ? 10 : 7.5;
        const tbH = isWide ? 6 : 6.5;
        const tbX = isRcd ? (isWide ? (x0 + w - 31) : (x0 + 3.5)) : (x0 + 3.5);
        const tbY = isRcd ? (noseY0 + 16) : (noseY0 + 14);
        boxes.push({
          kind: 'test_btn', layer: 5, label: 'T',
          x0: tbX, y0: tbY, z0: zBrk + 38,
          x1: tbX + tbW, y1: tbY + tbH, z1: zBrk + 42.5,
          base: '#2563eb', alpha: xrayOn ? 0.55 : 1
        });
      }

      if (isCtrl && it.ctrlKind === 'contactor') {
        const indW = Math.min(20, w * 0.38);
        const indX = x0 + w - indW - 3;
        boxes.push({
          kind: 'flag', layer: 5,
          x0: indX, y0: noseY0 + 21, z0: zBrk + 38,
          x1: indX + indW, y1: noseY0 + 26.5, z1: zBrk + 40,
          base: switchOn ? '#dc2626' : '#16a34a', alpha: xrayOn ? 0.55 : 1
        });
      } else if (!isDist && !isSpd && !isCtrl && it.role !== 'meter' && it.role !== 'relay') {
        const lw = (isRcd || isRcbo) ? Math.min(14, w * 0.28) : Math.max(9.5, w - 4.2);
        const lx = (isRcd || isRcbo) ? (x0 + w - lw - 2.5) : (x0 + (w - lw) / 2);
        const ly = switchOn ? (rowY - 1.5) : (rowY + 6.5);
        boxes.push({
          kind: 'pocket', layer: 5,
          x0: lx - 0.8, y0: rowY - 4, z0: zBrk + 38,
          x1: lx + lw + 0.8, y1: rowY + 14.5, z1: zBrk + 39.2,
          base: '#334155', alpha: xrayOn ? 0.45 : 1
        });
        boxes.push({
          kind: 'flag', layer: 5,
          x0: lx + 0.6, y0: switchOn ? (ly + 7.2) : (ly - 5.2), z0: zBrk + 38.8,
          x1: lx + lw - 0.6, y1: switchOn ? (ly + 11.4) : (ly - 1.0), z1: zBrk + 40.5,
          base: switchOn ? '#dc2626' : '#16a34a', alpha: xrayOn ? 0.55 : 1
        });
        boxes.push({
          kind: 'lever', layer: 5,
          x0: lx, y0: ly, z0: zBrk + 39.2,
          x1: lx + lw, y1: ly + 6.6, z1: zBrk + 49.5,
          base: '#1e293b', alpha: xrayOn ? 0.5 : 1
        });
      }
    });
  });

  // White Insulated 3D Comb Busbars + Copper Pins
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

    const barY = src.y0 + BRK_H + 2;
    const drawPins = (pos, skipN) => {
      const poles = Math.max(1, Number(pos.item.poleCount) || Math.round(pos.item.width) || 1);
      for (let p = 0; p < poles; p++) {
        if (skipN && ((poles >= 4 && p === poles - 1) || (poles === 2 && p === 1))) continue;
        const px = pos.x0 + (p + 0.5) * (pos.w / poles);
        boxes.push({
          kind: 'pin', layer: 4,
          x0: px - 1.8, y0: barY - 7, z0: zBrk + 16,
          x1: px + 1.8, y1: barY + 1, z1: zComb,
          base: '#d97706', alpha: 1
        });
      }
    };
    drawPins(src, src.item.role === 'rcd');
    dsts.forEach(dp => drawPins(dp, false));

    boxes.push({
      kind: 'comb', layer: 5, label: 'ABB PS3/12',
      x0: minX, y0: barY, z0: zComb,
      x1: maxX, y1: barY + 8.5, z1: zComb + 7.5,
      base: '#f8fafc', alpha: 1
    });
  });

  // Real 3D Rear-Routed Conductors behind the DIN rails
  const phaseCols = typeof WIRING_PHASE_COLORS !== 'undefined'
    ? WIRING_PHASE_COLORS
    : { L1: '#854d0e', L2: '#ea580c', L3: '#1c1917', N: '#2563eb', PE: '#16a34a', CTRL: '#7c3aed' };

  const getPoleX = (pos, cond, ci, cCount) => {
    const poles = Math.max(1, Number(pos.item.poleCount) || Math.round(pos.item.width) || 1);
    if (poles >= 3 && (cond === 'L1' || cond === 'L2' || cond === 'L3' || cond === 'N')) {
      const p = cond === 'L1' ? 0 : (cond === 'L2' ? 1 : (cond === 'L3' ? 2 : Math.min(3, poles - 1)));
      return pos.x0 + (p + 0.5) * (pos.w / poles);
    }
    if (poles === 2 && (cond === 'N' || cond === 'L1' || cond === 'L2' || cond === 'L3')) {
      return pos.x0 + ((cond === 'N' ? 1 : 0) + 0.5) * (pos.w / 2);
    }
    return pos.x0 + (ci + 0.5) * (pos.w / Math.max(1, cCount));
  };

  const mainPos = posByKey.get('main');
  if (mainPos) {
    const is3P = (state.meta && state.meta.systemType) === '3P';
    const inPh = is3P ? ['L1', 'L2', 'L3'] : ['L1'];
    if (graph.mainHasN) inPh.push('N');
    inPh.forEach((ph, pi) => {
      const px = getPoleX(mainPos, ph, pi, inPh.length);
      const botY = mainPos.y0 + BRK_H - 4;
      wires.push({
        color: phaseCols[ph], width: 2.7, live: !simActive || (typeof isSimMainEnergized === 'function' && isSimMainEnergized()),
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
      const zr = zRear - (ci % 4) * 2.4 - (sameRow ? 0 : (crossIdx % 3) * 3.2);

      if (sameRow) {
        const isLoad = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
        const sy = isLoad ? (src.y0 + BRK_H - 4) : (src.y0 + 4);
        const dy = isLoad ? (dst.y0 + BRK_H - 4) : (dst.y0 + 4);
        const ly = isLoad ? (sy + 10 + ci * 2.2) : (sy - 10 - ci * 2.2);
        wires.push({
          color: col, width: 2.2, live: isLive,
          pts: [
            [sx, sy, zBrk + 16], [sx, ly, zBrk + 16], [sx, ly, zr],
            [dx, ly, zr], [dx, ly, zBrk + 16], [dx, dy, zBrk + 16]
          ]
        });
      } else {
        const isLoad = dst.item.role === 'mcb' || dst.item.role === 'rcbo';
        const sy = src.y0 + 4;
        const dy = isLoad ? (dst.y0 + BRK_H - 4) : (dst.y0 + 4);
        const syOut = sy - 9 - ci * 2.0;
        const dyOut = isLoad ? (dy + 9 + ci * 2.0) : (dy - 9 - ci * 2.0);
        const ductX = -railW / 2 - 14 - (crossIdx % 4) * 3.0 - ci * 1.8;
        wires.push({
          color: col, width: 2.3, live: isLive,
          pts: [
            [sx, sy, zBrk + 16], [sx, syOut, zBrk + 16], [sx, syOut, zr],
            [ductX, syOut, zr], [ductX, dyOut, zr], [dx, dyOut, zr],
            [dx, dyOut, zBrk + 16], [dx, dy, zBrk + 16]
          ]
        });
      }
    });
    if (!sameRow) crossIdx++;
  });

  let nIdx = 0;
  posByKey.forEach((pos) => {
    if (pos.item.role !== 'rcd') return;
    const targetBar = nBarPos.get(nIdx % rcdCount);
    if (!targetBar) return;
    const nx = getPoleX(pos, 'N', 3, 4);
    const nBot = pos.y0 + BRK_H - 4;
    const rightDuctX = railW / 2 + 12 + (nIdx % 3) * 3.0;
    const zr = zRear - 12;
    wires.push({
      color: '#2563eb', width: 2.0, live: false,
      pts: [
        [nx, nBot, zBrk + 16], [nx, nBot + 10, zBrk + 16], [nx, nBot + 10, zr],
        [rightDuctX, nBot + 10, zr], [rightDuctX, targetBar.y, zr],
        [targetBar.x, targetBar.y, zr], [targetBar.x, targetBar.y, zRail + 6]
      ]
    });
    nIdx++;
  });

  if (rowCount >= 2) {
    const tieX = -railW / 2 - 18;
    for (let ty = -cabH / 2 + 80; ty <= cabH / 2 - 70; ty += 68) {
      boxes.push({
        kind: 'tie', layer: 1,
        x0: tieX - 9, y0: ty - 2, z0: zRear - 14,
        x1: tieX + 9, y1: ty + 2, z1: zRear + 3,
        base: '#0f172a', alpha: 1
      });
    }
  }

  const camDist = Math.max(680, Math.max(cabW, cabH) * 1.66);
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
    bg.addColorStop(0, '#f1f5f9');
    bg.addColorStop(1, '#dbe4ee');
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

  const normYaw = ((panel3dState.yaw % 360) + 540) % 360 - 180;
  const viewingFromFront = Math.abs(normYaw) < 92;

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
    const baseLayer = b.layer !== undefined ? b.layer : 3;
    const effLayer = viewingFromFront ? baseLayer : (5 - baseLayer);

    faces.forEach(f => {
      const p0 = proj[f.idx[0]], p1 = proj[f.idx[1]], p2 = proj[f.idx[2]];
      const cross = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
      if (cross < 0 && b.alpha > 0.85) return;
      const rn = panel3dRot(f.n[0], f.n[1], f.n[2], cy, sy, cp, sp);
      const dot = Math.max(0, rn.x * PANEL3D_LIGHT.x + rn.y * PANEL3D_LIGHT.y + rn.z * PANEL3D_LIGHT.z);
      const fill = panel3dShade(b.base, 0.72 + 0.30 * dot);
      const avgZ = f.idx.reduce((a, i) => a + rot[i].z, 0) / 4;
      drawList.push({
        layer: effLayer,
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
          ctx.strokeStyle = b.kind === 'tie' ? '#020617' : (b.kind === 'breaker_nose' ? 'rgba(100,116,139,0.55)' : 'rgba(71,85,105,0.40)');
          ctx.lineWidth = b.kind === 'breaker_nose' ? 0.85 : 0.55;
          ctx.stroke();

          if (f.isFront && cross > 0) {
            if (b.kind === 'breaker_nose' && b.item && b.localW && b.localH) {
              ctx.save();
              ctx.clip();
              panel3dApplyQuadTransform(ctx, proj[4], proj[5], proj[7], b.localW, b.localH);
              drawAbb3DFaceplate(ctx, b, b.localW, b.localH);
              ctx.restore();
            } else if (b.kind === 'terminal_ledge' && b.item && b.localW && b.localH) {
              ctx.save();
              ctx.clip();
              panel3dApplyQuadTransform(ctx, proj[4], proj[5], proj[7], b.localW, b.localH);
              drawAbb3DTerminalLedge(ctx, b, b.localW, b.localH);
              ctx.restore();
            } else if (b.label) {
              const cx = (proj[4].x + proj[6].x) / 2;
              const sc = proj[4].scale;
              const midY = (proj[4].y + proj[6].y) / 2;
              ctx.direction = 'ltr';
              ctx.fillStyle = (b.kind === 'nbar' || b.kind === 'pebar' || b.kind === 'test_btn') ? '#ffffff' : '#334155';
              const fs = b.kind === 'test_btn' ? 6.2 : (b.kind === 'comb' ? 6.4 : 7.5);
              ctx.font = `800 ${Math.max(6, Math.round(fs * sc))}px monospace`;
              ctx.textAlign = 'center';
              ctx.fillText(b.label, cx, midY + 2.5 * sc);
            }
          }
          ctx.restore();
        }
      });
    });
  });

  const wireLayer = viewingFromFront ? 1.5 : 3.5;
  wires.forEach(w => {
    const rotPts = w.pts.map(([x, y, z]) => panel3dRot(x, y, z, cy, sy, cp, sp));
    const projPts = rotPts.map(p => panel3dProject(p, W, H, camDist));
    for (let i = 0; i < projPts.length - 1; i++) {
      const a = projPts[i], b = projPts[i + 1];
      const avgZ = (rotPts[i].z + rotPts[i + 1].z) / 2;
      const lw = Math.max(1.6, w.width * ((a.scale + b.scale) / 2));
      drawList.push({
        layer: wireLayer,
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
            ctx.lineWidth = Math.max(1.0, lw * 0.50);
            ctx.setLineDash([6, 10]);
            ctx.lineDashOffset = -panel3dState.pulsePhase;
            ctx.stroke();
          }
          ctx.restore();
        }
      });
    }
  });

  drawList.sort((a, b) => (a.layer !== b.layer ? a.layer - b.layer : a.z - b.z));
  drawList.forEach(it => it.draw());

  const hud = document.getElementById('panel-3d-hud');
  if (hud) {
    hud.textContent = `3D ABB PRO • ${Math.round(panel3dState.yaw)}°${panel3dState.explode > 0 ? ` • Z+${Math.round(panel3dState.explode)}%` : ''}`;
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
    if (typeof showToast === 'function') showToast('🧊 תצוגת 3D ABB פעילה — גרור לסיבוב 360° או פרק שכבות Z לראות חיווט אחורי');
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
