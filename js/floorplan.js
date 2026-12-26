// Azikr CAD — Tab: תכנית בית (Architectural Electrical Floor Plan CAD, DXF & Elevations)
'use strict';


const FP_W = 1400;
const FP_H = 860;
const FP_LEGEND_W = 244;
const FP_PLAN_LEFT = 24 + FP_LEGEND_W + 12; // 280
const FP_PLAN_TOP = 24;
const FP_PLAN_W = FP_W - FP_PLAN_LEFT - 24; // 1096 (~16.6m @ 66px/m)
const FP_PLAN_H = FP_H - 48;                // 812  (~12.3m @ 66px/m => ~204m² sheet)
const FP_DEFAULT_PX_PER_M = 66;
const FP_MAX_AREA_M2 = 200;

const FP_SYMBOLS = [
  { id: 'socket',      label: 'שקע שירות יחיד',        short: 'שקע',         wall: true,  defH: 'h=30',  cat: 'socket' },
  { id: 'socket2',     label: 'שקע כפול (×2)',          short: 'שקע ×2',      wall: true,  defH: 'h=30',  cat: 'socket' },
  { id: 'power',       label: 'שקע כוח (16A)',          short: 'כוח',         wall: true,  defH: 'h=30',  cat: 'power'  },
  { id: 'wp_socket',   label: 'שקע מוגן מים (IP55)',    short: 'מוגן מים',    wall: true,  defH: 'h=110', cat: 'power'  },
  { id: 'light',       label: 'גוף תאורה תקרה',         short: 'תאורה',       wall: false, defH: '',      cat: 'light'  },
  { id: 'wall_light',  label: 'גוף תאורה קיר (אפליק)',  short: 'אפליק',       wall: true,  defH: 'h=210', cat: 'light'  },
  { id: 'spot',        label: 'ספוט / תאורה שקועה',     short: 'ספוט',        wall: false, defH: '',      cat: 'light'  },
  { id: 'switch',      label: 'מפסק יחיד (1)',          short: 'מפסק',        wall: true,  defH: 'h=110', cat: 'switch' },
  { id: 'switch2',     label: 'מפסק כפול (2)',          short: 'מפסק ×2',     wall: true,  defH: 'h=110', cat: 'switch' },
  { id: 'switch_2way', label: 'מפסק מחליף (6)',         short: 'מחליף',       wall: true,  defH: 'h=110', cat: 'switch' },
  { id: 'ac',          label: 'נקודת מיזוג (AC)',       short: 'מזגן',        wall: true,  defH: 'h=230', cat: 'heavy'  },
  { id: 'boiler',      label: 'דוד שמש / מפסק דוד',     short: 'דוד',         wall: true,  defH: 'h=130', cat: 'heavy'  },
  { id: 'stove',       label: 'כיריים / תנור',          short: 'כיריים',      wall: false, defH: 'h=60',  cat: 'heavy'  },
  { id: 'ev',          label: 'עמדת טעינה (EV)',        short: 'EV',          wall: true,  defH: 'h=120', cat: 'heavy'  },
  { id: 'motor',       label: 'מנוע / משאבה (M)',       short: 'מנוע',        wall: false, defH: 'h=40',  cat: 'heavy'  },
  { id: 'subpanel',    label: 'לוח משנה (DB)',          short: 'לוח משנה',    wall: true,  defH: 'h=150', cat: 'heavy'  },
  { id: 'shutter',     label: 'מפסק תריס חשמלי',        short: 'תריס',        wall: true,  defH: 'h=110', cat: 'other'  },
  { id: 'comm',        label: 'תקשורת / אינטרנט / TV',  short: 'תקשורת',      wall: true,  defH: 'h=30',  cat: 'other'  },
  { id: 'emergency',   label: 'תאורת חירום',            short: 'חירום',       wall: true,  defH: 'h=220', cat: 'light'  },
  { id: 'smoke',       label: 'גלאי עשן / אזעקה',       short: 'גלאי עשן',    wall: false, defH: '',      cat: 'other'  },
  { id: 'intercom',    label: 'אינטרקום / פעמון',       short: 'אינטרקום',    wall: true,  defH: 'h=140', cat: 'other'  },
  { id: 'junction',    label: 'קופסת חיבורים (JB)',     short: 'קופסת חיבור', wall: false, defH: 'h=230', cat: 'other'  },
  { id: 'camera',      label: 'מצלמת אבטחה (CCTV)',     short: 'מצלמה',       wall: true,  defH: 'h=250', cat: 'other'  },
  { id: 'wifi',        label: 'נקודת גישה Wi-Fi (AP)',  short: 'Wi-Fi',       wall: false, defH: 'h=270', cat: 'other'  },
  { id: 'net_rack',    label: 'ארון תקשורת / נתב',      short: 'ארון תקשורת', wall: true,  defH: 'h=200', cat: 'other'  }
];
const FP_ROOM_PRESETS = ['סלון', 'מטבח', 'חדר שינה', 'ממ"ד', 'אמבטיה', 'שירותים', 'מסדרון', 'מרפסת'];
const FP_FLOOR_PRESETS = ['קומת קרקע', 'קומה א׳', 'קומה ב׳', 'חצר / גג', 'מרתף / חניה'];
const FP_FURN_DEFS = {
  kitchen:  { label: 'שיש מטבח + כיור', wM: 2.60, hM: 0.65, w: 172, h: 43 },
  sofa:     { label: 'ספה',             wM: 2.20, hM: 0.90, w: 145, h: 59 },
  table:    { label: 'פינת אוכל',       wM: 1.60, hM: 0.95, w: 106, h: 63 },
  bed:      { label: 'מיטה זוגית',      wM: 1.60, hM: 2.00, w: 106, h: 132 },
  wardrobe: { label: 'ארון קיר',        wM: 1.80, hM: 0.60, w: 119, h: 40 },
  toilet:   { label: 'אסלה',            wM: 0.42, hM: 0.62, w: 28,  h: 41 },
  shower:   { label: 'מקלחון / אמבטיה', wM: 0.90, hM: 0.90, w: 59,  h: 59 }
};

function createEmptyFloorPlan(name) {
  return {
    id: uid('fl'),
    name: name || 'קומת קרקע',
    pxPerMeter: FP_DEFAULT_PX_PER_M,
    bgImage: '',
    bgOpacity: 0.45,
    showLines: false,
    showDims: true,
    rooms: [],
    walls: [],
    openings: [],
    wires: [],
    furniture: [],
    notes: [],
    measures: [],
    conduits: [],
    panelPos: { x: FP_PLAN_LEFT + 90, y: FP_PLAN_TOP + 80 },
    points: []
  };
}

function normalizeFloorPlanObj(fp, fallbackName) {
  if (!fp || typeof fp !== 'object') return createEmptyFloorPlan(fallbackName);
  if (!fp.id) fp.id = uid('fl');
  if (!fp.name) fp.name = fallbackName || 'קומת קרקע';
  if (typeof fp.pxPerMeter !== 'number' || !isFinite(fp.pxPerMeter) || fp.pxPerMeter < 8 || fp.pxPerMeter > 300) fp.pxPerMeter = FP_DEFAULT_PX_PER_M;
  if (!Array.isArray(fp.rooms)) fp.rooms = [];
  if (!Array.isArray(fp.walls)) fp.walls = [];
  if (!Array.isArray(fp.openings)) fp.openings = [];
  if (!Array.isArray(fp.wires)) fp.wires = [];
  if (!Array.isArray(fp.furniture)) fp.furniture = [];
  if (!Array.isArray(fp.notes)) fp.notes = [];
  if (!Array.isArray(fp.measures)) fp.measures = [];
  if (!Array.isArray(fp.conduits)) fp.conduits = [];
  if (!Array.isArray(fp.points)) fp.points = [];
  // Auto-upgrade legacy blank 40px/m floors to realistic 200 m² scale (66px/m)
  if (fp.pxPerMeter === 40 && !fp.bgImage && fp.rooms.length === 0 && fp.walls.length === 0 && fp.points.length === 0) {
    fp.pxPerMeter = FP_DEFAULT_PX_PER_M;
  }
  if (!fp.panelPos || typeof fp.panelPos.x !== 'number') fp.panelPos = { x: FP_PLAN_LEFT + 90, y: FP_PLAN_TOP + 80 };
  if (fp.panelPos.x < FP_PLAN_LEFT + 20) fp.panelPos.x = FP_PLAN_LEFT + 90;
  if (typeof fp.bgOpacity !== 'number') fp.bgOpacity = 0.45;
  if (typeof fp.showDims !== 'boolean') fp.showDims = true;
  return fp;
}

function ensureFloorPlans() {
  if (!Array.isArray(state.floorPlans) || state.floorPlans.length === 0) {
    const initial = (state.floorPlan && typeof state.floorPlan === 'object')
      ? normalizeFloorPlanObj(state.floorPlan, 'קומת קרקע')
      : createEmptyFloorPlan('קומת קרקע');
    state.floorPlans = [initial];
    state.activeFloorIdx = 0;
  } else {
    state.floorPlans = state.floorPlans.map((fl, i) => normalizeFloorPlanObj(fl, FP_FLOOR_PRESETS[i] || `קומה ${i + 1}`));
  }
  if (typeof state.activeFloorIdx !== 'number' || state.activeFloorIdx < 0 || state.activeFloorIdx >= state.floorPlans.length) {
    state.activeFloorIdx = 0;
  }
  state.floorPlan = state.floorPlans[state.activeFloorIdx];
  return state.floorPlans;
}

function ensureFloorPlan() {
  const floors = ensureFloorPlans();
  return floors[state.activeFloorIdx] || floors[0];
}

function getAllFloorPoints() {
  const res = [];
  ensureFloorPlans().forEach((fl, floorIdx) => {
    fl.points.forEach(pt => res.push({ floor: fl, floorIdx, pt }));
  });
  return res;
}

function fpPxPerM(fp) {
  return (fp && typeof fp.pxPerMeter === 'number' && fp.pxPerMeter >= 8) ? fp.pxPerMeter : FP_DEFAULT_PX_PER_M;
}

function computeFloorBuiltAreaM2(fp, excludeRoomId) {
  if (!fp || !Array.isArray(fp.rooms)) return 0;
  const pxM = fpPxPerM(fp);
  const sq = pxM * pxM;
  let total = 0;
  fp.rooms.forEach(r => {
    if (excludeRoomId && r.id === excludeRoomId) return;
    total += (Math.max(0, r.w) * Math.max(0, r.h)) / sq;
  });
  return Math.round(total * 10) / 10;
}

function isWetRoom(r) {
  if (typeof r.wet === 'boolean') return r.wet;
  const n = String(r.name || '');
  return /אמבט|מקלח|שירות|מרפסת|כביס/.test(n);
}

function roomsStrictlyOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function findRoomAtPoint(fp, x, y) {
  for (let i = fp.rooms.length - 1; i >= 0; i--) {
    const r = fp.rooms[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

function snapOpeningToNearestWall(fp, x, y, fallbackOrient) {
  const segs = [];
  fp.rooms.forEach(r => {
    segs.push({ orient: 'h', x1: r.x, x2: r.x + r.w, y: r.y });
    segs.push({ orient: 'h', x1: r.x, x2: r.x + r.w, y: r.y + r.h });
    segs.push({ orient: 'v', y1: r.y, y2: r.y + r.h, x: r.x });
    segs.push({ orient: 'v', y1: r.y, y2: r.y + r.h, x: r.x + r.w });
  });
  fp.walls.forEach(w => {
    if (Math.abs(w.y2 - w.y1) <= Math.abs(w.x2 - w.x1)) {
      segs.push({ orient: 'h', x1: Math.min(w.x1, w.x2), x2: Math.max(w.x1, w.x2), y: (w.y1 + w.y2) / 2 });
    } else {
      segs.push({ orient: 'v', y1: Math.min(w.y1, w.y2), y2: Math.max(w.y1, w.y2), x: (w.x1 + w.x2) / 2 });
    }
  });
  let best = null;
  let bestDist = 28;
  segs.forEach(s => {
    if (s.orient === 'h') {
      const cx = Math.max(s.x1, Math.min(s.x2, x));
      const d = Math.hypot(x - cx, y - s.y);
      if (d < bestDist) { bestDist = d; best = { x: Math.round(cx / 5) * 5, y: Math.round(s.y), orient: 'h' }; }
    } else {
      const cy = Math.max(s.y1, Math.min(s.y2, y));
      const d = Math.hypot(x - s.x, y - cy);
      if (d < bestDist) { bestDist = d; best = { x: Math.round(s.x), y: Math.round(cy / 5) * 5, orient: 'v' }; }
    }
  });
  return best || { x, y, orient: fallbackOrient || 'h' };
}

// Snap wall-mounted electrical symbols flush onto the nearest room/custom wall facing into the room!
// Angle convention: 0 = mounted on TOP wall facing DOWN, 90 = RIGHT wall facing LEFT, 180 = BOTTOM wall facing UP, 270 = LEFT wall facing RIGHT.
function snapPointToNearestWall(fp, x, y, symId, fallbackAngle) {
  const meta = FP_SYMBOLS.find(s => s.id === symId);
  if (!meta || !meta.wall) return { x, y, angle: 0, wallSeg: null };
  const segs = [];
  fp.rooms.forEach(r => {
    segs.push({ orient: 'h', x1: r.x + 8, x2: r.x + r.w - 8, fullStart: r.x, fullEnd: r.x + r.w, y: r.y,       inAngle: 0,   offsetY: 4,  offsetX: 0 });
    segs.push({ orient: 'h', x1: r.x + 8, x2: r.x + r.w - 8, fullStart: r.x, fullEnd: r.x + r.w, y: r.y + r.h, inAngle: 180, offsetY: -4, offsetX: 0 });
    segs.push({ orient: 'v', y1: r.y + 8, y2: r.y + r.h - 8, fullStart: r.y, fullEnd: r.y + r.h, x: r.x,       inAngle: 270, offsetX: 4,  offsetY: 0 });
    segs.push({ orient: 'v', y1: r.y + 8, y2: r.y + r.h - 8, fullStart: r.y, fullEnd: r.y + r.h, x: r.x + r.w, inAngle: 90,  offsetX: -4, offsetY: 0 });
  });
  fp.walls.forEach(w => {
    if (Math.abs(w.y2 - w.y1) <= Math.abs(w.x2 - w.x1)) {
      const wy = (w.y1 + w.y2) / 2;
      const below = y >= wy;
      const x1 = Math.min(w.x1, w.x2), x2 = Math.max(w.x1, w.x2);
      segs.push({ orient: 'h', x1, x2, fullStart: x1, fullEnd: x2, y: wy, inAngle: below ? 0 : 180, offsetY: below ? 4 : -4, offsetX: 0 });
    } else {
      const wx = (w.x1 + w.x2) / 2;
      const rightOf = x >= wx;
      const y1 = Math.min(w.y1, w.y2), y2 = Math.max(w.y1, w.y2);
      segs.push({ orient: 'v', y1, y2, fullStart: y1, fullEnd: y2, x: wx, inAngle: rightOf ? 270 : 90, offsetX: rightOf ? 4 : -4, offsetY: 0 });
    }
  });
  let best = null;
  let bestDist = 26;
  segs.forEach(s => {
    if (s.orient === 'h') {
      const cx = Math.max(s.x1, Math.min(s.x2, x));
      const d = Math.hypot(x - cx, y - s.y);
      if (d < bestDist) {
        bestDist = d;
        best = {
          x: Math.round(cx / 5) * 5,
          y: Math.round(s.y + s.offsetY),
          angle: s.inAngle,
          wallSeg: { orient: 'h', start: s.fullStart, end: s.fullEnd, wallCoord: s.y, offset: s.offsetY }
        };
      }
    } else {
      const cy = Math.max(s.y1, Math.min(s.y2, y));
      const d = Math.hypot(x - s.x, y - cy);
      if (d < bestDist) {
        bestDist = d;
        best = {
          x: Math.round(s.x + s.offsetX),
          y: Math.round(cy / 5) * 5,
          angle: s.inAngle,
          wallSeg: { orient: 'v', start: s.fullStart, end: s.fullEnd, wallCoord: s.x, offset: s.offsetX }
        };
      }
    }
  });
  return best || { x, y, angle: fallbackAngle || 0, wallSeg: null };
}

// Smart Room Edge-to-Edge Snap (snaps within 12px flush to neighboring room edges)
function snapRoomEdges(fp, rmId, x, y, w, h, isResize) {
  const thresh = 12;
  const xs = [];
  const ys = [];
  fp.rooms.forEach(r => {
    if (r.id === rmId) return;
    xs.push(r.x, r.x + r.w);
    ys.push(r.y, r.y + r.h);
  });
  let nx = x, ny = y, nw = w, nh = h;
  if (isResize) {
    let bestDx = thresh + 1, snapRight = null;
    xs.forEach(tx => { const d = Math.abs((x + w) - tx); if (d < bestDx) { bestDx = d; snapRight = tx; } });
    if (snapRight !== null && snapRight - x >= 60) nw = snapRight - x;
    let bestDy = thresh + 1, snapBot = null;
    ys.forEach(ty => { const d = Math.abs((y + h) - ty); if (d < bestDy) { bestDy = d; snapBot = ty; } });
    if (snapBot !== null && snapBot - y >= 60) nh = snapBot - y;
  } else {
    let bestDx = thresh + 1, deltaX = 0;
    xs.forEach(tx => {
      const dL = Math.abs(x - tx);
      if (dL < bestDx) { bestDx = dL; deltaX = tx - x; }
      const dR = Math.abs((x + w) - tx);
      if (dR < bestDx) { bestDx = dR; deltaX = tx - (x + w); }
    });
    if (bestDx <= thresh) nx = x + deltaX;
    let bestDy = thresh + 1, deltaY = 0;
    ys.forEach(ty => {
      const dT = Math.abs(y - ty);
      if (dT < bestDy) { bestDy = dT; deltaY = ty - y; }
      const dB = Math.abs((y + h) - ty);
      if (dB < bestDy) { bestDy = dB; deltaY = ty - (y + h); }
    });
    if (bestDy <= thresh) ny = y + deltaY;
  }
  return { x: nx, y: ny, w: nw, h: nh };
}

// CAD Color Mode Resolver: 'phase' | 'system' (Israeli consultant colors) | 'mono' (black/white laser plot)
function fpPointColor(symId, cm) {
  const mode = ui.fpColorMode || 'phase';
  if (mode === 'mono') return 'var(--cad-ink)';
  if (mode === 'system') {
    const meta = FP_SYMBOLS.find(s => s.id === symId);
    const cat = meta ? meta.cat : 'other';
    if (cat === 'light' || cat === 'switch') return '#1d4ed8'; // Lighting & switching = Blue
    if (cat === 'socket' || cat === 'power') return '#dc2626'; // Sockets & power = Red
    if (cat === 'heavy') return '#047857';                     // AC / Boiler / Stove / EV / Motor / DB = Green
    return '#7c3aed';                                          // Comm / Alarm / Shutter / Other = Purple
  }
  return cm ? cm.color : 'var(--cad-rcd-stroke)';
}

// Align & Evenly Distribute a group of points horizontally ('h') or vertically ('v')
function distributeFpPoints(fp, pts, axis) {
  if (!pts || pts.length < 2) return false;
  const sorted = pts.slice().sort((a, b) => axis === 'h' ? (a.x - b.x) : (a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const avgCross = Math.round(sorted.reduce((s, p) => s + (axis === 'h' ? p.y : p.x), 0) / sorted.length);
  const span = axis === 'h' ? (last.x - first.x) : (last.y - first.y);
  const step = sorted.length > 1 ? span / (sorted.length - 1) : 0;
  sorted.forEach((p, idx) => {
    if (axis === 'h') {
      p.x = Math.round(first.x + idx * step);
      p.y = avgCross;
    } else {
      p.y = Math.round(first.y + idx * step);
      p.x = avgCross;
    }
    const sn = snapPointToNearestWall(fp, p.x, p.y, p.symbol, p.angle || 0);
    p.x = sn.x;
    p.y = sn.y;
    p.angle = sn.angle;
  });
  return true;
}

// =========================================================================
// PRO-CAD ENGINE: ORTHO, OSNAP, SMART GUIDES, ALIGN, MIRROR, ELEVATION & DXF
// =========================================================================

// Snap vector (x1,y1)->(x2,y2) to nearest 45° increment (0°/45°/90°/...) when Ortho/Shift active
function applyOrthoConstraint(x1, y1, x2, y2, active) {
  if (!active) return { x: x2, y: y2 };
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: x2, y: y2 };
  const ang = Math.atan2(dy, dx);
  const snapAng = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: Math.round(x1 + Math.cos(snapAng) * dist),
    y: Math.round(y1 + Math.sin(snapAng) * dist)
  };
}

// OSNAP Endpoint: snap wall/conduit vertex within 12px to existing room corners or free wall endpoints
function snapWallEndpoint(fp, x, y, excludeWallId) {
  const thresh = 12;
  let best = null;
  let bestD = thresh + 1;
  const candidates = [];
  (fp.rooms || []).forEach(r => {
    candidates.push(
      { x: r.x, y: r.y },
      { x: r.x + r.w, y: r.y },
      { x: r.x, y: r.y + r.h },
      { x: r.x + r.w, y: r.y + r.h }
    );
  });
  (fp.walls || []).forEach(w => {
    if (w.id === excludeWallId) return;
    candidates.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
  });
  (fp.conduits || []).forEach(c => {
    (c.pts || []).forEach(p => candidates.push({ x: p.x, y: p.y }));
  });
  candidates.forEach(pt => {
    const d = Math.hypot(pt.x - x, pt.y - y);
    if (d < bestD) {
      bestD = d;
      best = { x: pt.x, y: pt.y, snapped: true };
    }
  });
  return best || { x, y, snapped: false };
}

// Smart Alignment Guides (OSNAP Room Centerline + Wall Midpoint + Sibling Points X/Y)
function computeSmartSnap(fp, x, y, excludeIds, wallSeg) {
  const guides = [];
  let nx = x;
  let ny = y;
  const thresh = 7;
  const excl = excludeIds instanceof Set ? excludeIds : new Set(excludeIds || []);

  // 1. Wall midpoint OSNAP for wall-mounted points
  if (wallSeg) {
    const mid = Math.round((wallSeg.start + wallSeg.end) / 2);
    if (wallSeg.orient === 'h' && Math.abs(nx - mid) <= thresh + 2) {
      nx = mid;
      guides.push({ type: 'midpoint', x: mid, y: wallSeg.wallCoord });
    } else if (wallSeg.orient === 'v' && Math.abs(ny - mid) <= thresh + 2) {
      ny = mid;
      guides.push({ type: 'midpoint', x: wallSeg.wallCoord, y: mid });
    }
  }

  // 2. Room Centerline X / Y snap (especially helpful for ceiling lights & furniture)
  const rm = findRoomAtPoint(fp, nx, ny);
  if (rm && !wallSeg) {
    const rcx = Math.round(rm.x + rm.w / 2);
    const rcy = Math.round(rm.y + rm.h / 2);
    if (Math.abs(nx - rcx) <= thresh) {
      nx = rcx;
      guides.push({ type: 'line', x1: rcx, y1: rm.y, x2: rcx, y2: rm.y + rm.h, color: '#d946ef' });
    }
    if (Math.abs(ny - rcy) <= thresh) {
      ny = rcy;
      guides.push({ type: 'line', x1: rm.x, y1: rcy, x2: rm.x + rm.w, y2: rcy, color: '#d946ef' });
    }
  }

  // 3. Sibling electrical points X / Y alignment
  let bestDx = thresh + 1, alignX = null, alignXRef = null;
  let bestDy = thresh + 1, alignY = null, alignYRef = null;
  (fp.points || []).forEach(p => {
    if (excl.has(p.id)) return;
    if (!wallSeg || wallSeg.orient === 'h') {
      const dx = Math.abs(p.x - nx);
      if (dx < bestDx) { bestDx = dx; alignX = p.x; alignXRef = p; }
    }
    if (!wallSeg || wallSeg.orient === 'v') {
      const dy = Math.abs(p.y - ny);
      if (dy < bestDy) { bestDy = dy; alignY = p.y; alignYRef = p; }
    }
  });
  if (alignX !== null && (!wallSeg || wallSeg.orient === 'h')) {
    nx = alignX;
    guides.push({ type: 'line', x1: alignX, y1: Math.min(ny, alignXRef.y) - 12, x2: alignX, y2: Math.max(ny, alignXRef.y) + 12, color: '#06b6d4' });
  }
  if (alignY !== null && (!wallSeg || wallSeg.orient === 'v')) {
    ny = alignY;
    guides.push({ type: 'line', x1: Math.min(nx, alignYRef.x) - 12, y1: alignY, x2: Math.max(nx, alignYRef.x) + 12, y2: alignY, color: '#06b6d4' });
  }
  return { x: nx, y: ny, guides };
}

// Compute exact routed Polyline conduit length in meters
function conduitLengthMeters(fp, cond) {
  if (!cond || !Array.isArray(cond.pts) || cond.pts.length < 2) return 0;
  let pxTotal = 0;
  for (let i = 1; i < cond.pts.length; i++) {
    pxTotal += Math.hypot(cond.pts[i].x - cond.pts[i - 1].x, cond.pts[i].y - cond.pts[i - 1].y);
  }
  return Math.round((pxTotal / fpPxPerM(fp)) * 100) / 100;
}

// 6-way Align for a group of points ('left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom')
function alignFpPoints(fp, pts, mode) {
  if (!pts || pts.length < 2) return false;
  const xs = pts.map(p => p.x);
  const ys = pts.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), midX = Math.round((minX + maxX) / 2);
  const minY = Math.min(...ys), maxY = Math.max(...ys), midY = Math.round((minY + maxY) / 2);
  pts.forEach(p => {
    if (mode === 'left') p.x = minX;
    else if (mode === 'centerH') p.x = midX;
    else if (mode === 'right') p.x = maxX;
    else if (mode === 'top') p.y = minY;
    else if (mode === 'centerV') p.y = midY;
    else if (mode === 'bottom') p.y = maxY;
    const sn = snapPointToNearestWall(fp, p.x, p.y, p.symbol, p.angle || 0);
    p.x = sn.x; p.y = sn.y; p.angle = sn.angle;
  });
  return true;
}

// Mirror a multi-selection group horizontally ('x') or vertically ('y') around its bounding center
function mirrorFpSelection(fp, items, axis) {
  if (!items || items.length === 0) return false;
  const objs = [];
  items.forEach(it => {
    if (it.kind === 'point') {
      const p = fp.points.find(x => x.id === it.id);
      if (p) objs.push({ kind: 'point', ref: p, cx: p.x, cy: p.y });
    } else if (it.kind === 'furn') {
      const f = fp.furniture.find(x => x.id === it.id);
      if (f) objs.push({ kind: 'furn', ref: f, cx: f.x + f.w / 2, cy: f.y + f.h / 2 });
    } else if (it.kind === 'room') {
      const r = fp.rooms.find(x => x.id === it.id);
      if (r) objs.push({ kind: 'room', ref: r, cx: r.x + r.w / 2, cy: r.y + r.h / 2 });
    } else if (it.kind === 'note') {
      const n = fp.notes.find(x => x.id === it.id);
      if (n) objs.push({ kind: 'note', ref: n, cx: n.x, cy: n.y });
    }
  });
  if (objs.length === 0) return false;
  const minX = Math.min(...objs.map(o => o.cx)), maxX = Math.max(...objs.map(o => o.cx));
  const minY = Math.min(...objs.map(o => o.cy)), maxY = Math.max(...objs.map(o => o.cy));
  const pivotX = (minX + maxX) / 2;
  const pivotY = (minY + maxY) / 2;
  objs.forEach(o => {
    if (o.kind === 'point') {
      if (axis === 'x') {
        o.ref.x = Math.round(2 * pivotX - o.ref.x);
        if (o.ref.angle === 90) o.ref.angle = 270;
        else if (o.ref.angle === 270) o.ref.angle = 90;
      } else {
        o.ref.y = Math.round(2 * pivotY - o.ref.y);
        if (o.ref.angle === 0) o.ref.angle = 180;
        else if (o.ref.angle === 180) o.ref.angle = 0;
      }
      const sn = snapPointToNearestWall(fp, o.ref.x, o.ref.y, o.ref.symbol, o.ref.angle || 0);
      o.ref.x = sn.x; o.ref.y = sn.y; o.ref.angle = sn.angle;
    } else if (o.kind === 'furn') {
      if (axis === 'x') o.ref.x = Math.round(2 * pivotX - (o.ref.x + o.ref.w));
      else o.ref.y = Math.round(2 * pivotY - (o.ref.y + o.ref.h));
    } else if (o.kind === 'room') {
      if (axis === 'x') o.ref.x = Math.round(2 * pivotX - (o.ref.x + o.ref.w));
      else o.ref.y = Math.round(2 * pivotY - (o.ref.y + o.ref.h));
    } else if (o.kind === 'note') {
      if (axis === 'x') o.ref.x = Math.round(2 * pivotX - o.ref.x);
      else o.ref.y = Math.round(2 * pivotY - o.ref.y);
    }
  });
  return true;
}

// Mirror all points, openings, and furniture inside a room horizontally ('x') or vertically ('y')
function mirrorFpRoom(fp, rm, axis) {
  if (!fp || !rm) return false;
  const pivotX = rm.x + rm.w / 2;
  const pivotY = rm.y + rm.h / 2;
  const inRm = (px, py) => px >= rm.x - 10 && px <= rm.x + rm.w + 10 && py >= rm.y - 10 && py <= rm.y + rm.h + 10;
  (fp.points || []).forEach(p => {
    if (!inRm(p.x, p.y)) return;
    if (axis === 'x') {
      p.x = Math.round(2 * pivotX - p.x);
      if (p.angle === 90) p.angle = 270;
      else if (p.angle === 270) p.angle = 90;
    } else {
      p.y = Math.round(2 * pivotY - p.y);
      if (p.angle === 0) p.angle = 180;
      else if (p.angle === 180) p.angle = 0;
    }
    const sn = snapPointToNearestWall(fp, p.x, p.y, p.symbol, p.angle || 0);
    p.x = sn.x; p.y = sn.y; p.angle = sn.angle;
  });
  (fp.furniture || []).forEach(f => {
    if (!inRm(f.x + f.w / 2, f.y + f.h / 2)) return;
    if (axis === 'x') f.x = Math.round(2 * pivotX - (f.x + f.w));
    else f.y = Math.round(2 * pivotY - (f.y + f.h));
  });
  (fp.openings || []).forEach(o => {
    if (!inRm(o.x, o.y)) return;
    if (axis === 'x') {
      o.x = Math.round(2 * pivotX - o.x);
      o.flip = o.flip === -1 ? 1 : -1;
    } else {
      o.y = Math.round(2 * pivotY - o.y);
      o.flip = o.flip === -1 ? 1 : -1;
    }
  });
  return true;
}

// Parse height string like "h=110", "30", "220 ס״מ" into numeric centimeters
function parseHeightCm(hStr, symId) {
  const m = String(hStr || '').match(/(\d+(?:\.\d+)?)/);
  if (m) return Math.max(5, Math.min(400, parseFloat(m[1])));
  const meta = FP_SYMBOLS.find(s => s.id === symId);
  if (meta && meta.defH) {
    const dm = String(meta.defH).match(/(\d+(?:\.\d+)?)/);
    if (dm) return parseFloat(dm[1]);
  }
  return 30;
}

// Architectural Wall Elevation View SVG (true installation heights above finished floor!)
function generateWallElevationSVG(fp, rm, side, ceilM) {
  const pxM = fpPxPerM(fp);
  const cH = Math.max(2.2, Math.min(4.5, Number(ceilM) || 2.7));
  const isHoriz = (side === 'top' || side === 'bottom');
  const wallLenPx = isHoriz ? rm.w : rm.h;
  const wallLenM = Math.max(0.5, wallLenPx / pxM);
  const sideLabels = { top: 'קיר צפוני (עליון)', bottom: 'קיר דרומי (תחתון)', left: 'קיר מערבי (שמאלי)', right: 'קיר מזרחי (ימני)' };

  const svgW = 860;
  const svgH = 440;
  const padL = 78, padR = 52, padT = 56, padB = 74;
  const drawW = svgW - padL - padR;
  const drawH = svgH - padT - padB;
  const scale = Math.min(drawW / wallLenM, drawH / cH);
  const wallDrawW = wallLenM * scale;
  const wallDrawH = cH * scale;
  const x0 = padL + (drawW - wallDrawW) / 2;
  const yFloor = padT + (drawH + wallDrawH) / 2;
  const yCeil = yFloor - wallDrawH;

  // Collect points mounted on this wall
  const wallPts = [];
  const circMeta = new Map();
  state.circuits.forEach((c, idx) => {
    const ph = c.poles === '3P' ? '3P' : (c.phase || 'L1');
    const col = ph === 'L1' ? '#854d0e' : (ph === 'L2' ? '#ea580c' : (ph === 'L3' ? '#1c1917' : '#047857'));
    circMeta.set(c.id, { num: idx + 1, c, color: col });
  });

  (fp.points || []).forEach(pt => {
    let onWall = false, distPx = 0;
    if (side === 'top' && Math.abs(pt.y - rm.y) <= 18 && pt.x >= rm.x - 4 && pt.x <= rm.x + rm.w + 4) {
      onWall = true; distPx = pt.x - rm.x;
    } else if (side === 'bottom' && Math.abs(pt.y - (rm.y + rm.h)) <= 18 && pt.x >= rm.x - 4 && pt.x <= rm.x + rm.w + 4) {
      onWall = true; distPx = pt.x - rm.x;
    } else if (side === 'left' && Math.abs(pt.x - rm.x) <= 18 && pt.y >= rm.y - 4 && pt.y <= rm.y + rm.h + 4) {
      onWall = true; distPx = pt.y - rm.y;
    } else if (side === 'right' && Math.abs(pt.x - (rm.x + rm.w)) <= 18 && pt.y >= rm.y - 4 && pt.y <= rm.y + rm.h + 4) {
      onWall = true; distPx = pt.y - rm.y;
    }
    if (onWall) {
      const distM = Math.max(0, Math.min(wallLenM, distPx / pxM));
      const hCm = parseHeightCm(pt.height, pt.symbol);
      wallPts.push({ pt, distM, hM: Math.min(cH - 0.08, hCm / 100), hCm, cm: circMeta.get(pt.circuitId) });
    }
  });
  wallPts.sort((a, b) => a.distM - b.distM);

  // Collect doors & windows on this wall
  const wallOps = [];
  (fp.openings || []).forEach(op => {
    let onWall = false, distPx = 0;
    if (side === 'top' && op.orient === 'h' && Math.abs(op.y - rm.y) <= 14 && op.x >= rm.x && op.x <= rm.x + rm.w) {
      onWall = true; distPx = op.x - rm.x;
    } else if (side === 'bottom' && op.orient === 'h' && Math.abs(op.y - (rm.y + rm.h)) <= 14 && op.x >= rm.x && op.x <= rm.x + rm.w) {
      onWall = true; distPx = op.x - rm.x;
    } else if (side === 'left' && op.orient === 'v' && Math.abs(op.x - rm.x) <= 14 && op.y >= rm.y && op.y <= rm.y + rm.h) {
      onWall = true; distPx = op.y - rm.y;
    } else if (side === 'right' && op.orient === 'v' && Math.abs(op.x - (rm.x + rm.w)) <= 14 && op.y >= rm.y && op.y <= rm.y + rm.h) {
      onWall = true; distPx = op.y - rm.y;
    }
    if (onWall) wallOps.push({ op, distM: distPx / pxM, lenM: (Number(op.len) || 36) / pxM });
  });

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" style="background:#ffffff; border-radius:8px; max-width:100%; height:auto;">`;
  // Title
  svg += `<text x="${svgW / 2}" y="24" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">חזית קיר: ${esc(rm.name || 'חדר')} — ${esc(sideLabels[side] || side)} (${wallLenM.toFixed(2)}m × ${cH.toFixed(2)}m)</text>`;
  svg += `<text x="${svgW / 2}" y="41" text-anchor="middle" font-family="sans-serif" font-size="10.5" fill="#64748b">גבהים מדויקים מעל פני ריצוף (0.00) • סה"כ ${wallPts.length} נקודות חשמל על הקיר</text>`;

  // Wall background rectangle
  svg += `<rect x="${x0}" y="${yCeil}" width="${wallDrawW}" height="${wallDrawH}" fill="#f8fafc" stroke="#0f172a" stroke-width="2.2"/>`;

  // Standard reference height lines (30cm, 110cm, 220cm)
  [
    { h: 0.30, lbl: 'h=30 (שקעים)' },
    { h: 1.10, lbl: 'h=110 (מפסקים/שיש)' },
    { h: 2.20, lbl: 'h=220 (מזגן/מאור)' }
  ].forEach(ref => {
    if (ref.h >= cH - 0.1) return;
    const ry = yFloor - ref.h * scale;
    svg += `<line x1="${x0}" y1="${ry.toFixed(1)}" x2="${x0 + wallDrawW}" y2="${ry.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.9" stroke-dasharray="5,4"/>`;
    svg += `<text x="${x0 - 6}" y="${(ry + 3.5).toFixed(1)}" text-anchor="end" font-family="monospace" font-size="8.5" fill="#64748b">${esc(ref.lbl)}</text>`;
  });

  // Subtle kitchen counter silhouette (0..90cm) if room is kitchen
  if (/מטבח/.test(rm.name || '')) {
    const cntH = 0.90 * scale;
    svg += `<rect x="${x0 + 2}" y="${(yFloor - cntH).toFixed(1)}" width="${wallDrawW - 4}" height="${cntH.toFixed(1)}" fill="#e2e8f0" fill-opacity="0.45" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3"/>`;
    svg += `<text x="${x0 + wallDrawW - 8}" y="${(yFloor - cntH + 14).toFixed(1)}" text-anchor="end" font-family="sans-serif" font-size="9.5" fill="#64748b">שיש מטבח (0.90m)</text>`;
  }

  // Doors & Windows
  wallOps.forEach(({ op, distM, lenM }) => {
    const ox = x0 + (distM - lenM / 2) * scale;
    const ow = lenM * scale;
    if (op.type === 'door') {
      const dh = Math.min(cH - 0.1, 2.10) * scale;
      svg += `<rect x="${ox.toFixed(1)}" y="${(yFloor - dh).toFixed(1)}" width="${ow.toFixed(1)}" height="${dh.toFixed(1)}" fill="#ffffff" stroke="#475569" stroke-width="1.6"/>`;
      svg += `<circle cx="${(ox + ow - 8).toFixed(1)}" cy="${(yFloor - 1.0 * scale).toFixed(1)}" r="2.5" fill="#475569"/>`;
      svg += `<text x="${(ox + ow / 2).toFixed(1)}" y="${(yFloor - dh / 2).toFixed(1)}" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#475569">דלת (${lenM.toFixed(2)}m)</text>`;
    } else if (op.type === 'window') {
      const wyBot = yFloor - 1.05 * scale;
      const wyTop = yFloor - Math.min(cH - 0.1, 2.15) * scale;
      svg += `<rect x="${ox.toFixed(1)}" y="${wyTop.toFixed(1)}" width="${ow.toFixed(1)}" height="${(wyBot - wyTop).toFixed(1)}" fill="#e0f2fe" fill-opacity="0.65" stroke="#0284c7" stroke-width="1.5"/>`;
      svg += `<line x1="${(ox + ow / 2).toFixed(1)}" y1="${wyTop.toFixed(1)}" x2="${(ox + ow / 2).toFixed(1)}" y2="${wyBot.toFixed(1)}" stroke="#0284c7" stroke-width="1"/>`;
      svg += `<text x="${(ox + ow / 2).toFixed(1)}" y="${((wyTop + wyBot) / 2 + 3).toFixed(1)}" text-anchor="middle" font-family="sans-serif" font-size="9.5" fill="#0369a1">חלון</text>`;
    } else {
      const dh = Math.min(cH - 0.1, 2.15) * scale;
      svg += `<rect x="${ox.toFixed(1)}" y="${(yFloor - dh).toFixed(1)}" width="${ow.toFixed(1)}" height="${dh.toFixed(1)}" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4,3"/>`;
    }
  });

  // Floor baseline & Ceiling level callouts
  svg += `<line x1="${x0 - 18}" y1="${yFloor}" x2="${x0 + wallDrawW + 18}" y2="${yFloor}" stroke="#0f172a" stroke-width="2.6"/>`;
  svg += `<text x="${x0 + wallDrawW + 6}" y="${yFloor + 3.5}" font-family="monospace" font-size="9.5" font-weight="700" fill="#0f172a">±0.00</text>`;
  svg += `<text x="${x0 + wallDrawW + 6}" y="${yCeil + 3.5}" font-family="monospace" font-size="9.5" font-weight="700" fill="#0f172a">+${cH.toFixed(2)}m</text>`;

  // Plot each electrical point at (distM, hM) with height leader & horizontal offset!
  wallPts.forEach((item, idx) => {
    const px = x0 + item.distM * scale;
    const py = yFloor - item.hM * scale;
    const col = fpPointColor(item.pt.symbol, item.cm);
    const strokeCol = col.startsWith('var(') ? '#0f172a' : col;
    const symMeta = FP_SYMBOLS.find(s => s.id === item.pt.symbol);
    const tag = item.cm ? `Q${item.cm.num}` : (symMeta ? symMeta.short : 'נק׳');

    // Vertical height drop-line to floor
    svg += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${yFloor}" stroke="${strokeCol}" stroke-width="0.9" stroke-dasharray="3,2" opacity="0.55"/>`;
    // Outlet / device box representation
    svg += `<rect x="${(px - 9).toFixed(1)}" y="${(py - 9).toFixed(1)}" width="18" height="18" rx="3" fill="#ffffff" stroke="${strokeCol}" stroke-width="1.8"/>`;
    svg += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.2" fill="${strokeCol}"/>`;
    // Tag + height pill above symbol (stagger slightly if close to previous)
    const staggerY = (idx > 0 && Math.abs(px - (x0 + wallPts[idx - 1].distM * scale)) < 44) ? -28 : -14;
    svg += `<rect x="${(px - 28).toFixed(1)}" y="${(py + staggerY - 10).toFixed(1)}" width="56" height="14" rx="3" fill="#ffffff" stroke="${strokeCol}" stroke-width="1"/>`;
    svg += `<text x="${px.toFixed(1)}" y="${(py + staggerY).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="${strokeCol}">${esc(tag)} h=${Math.round(item.hCm)}</text>`;
    // Horizontal distance tick below floor line
    const dimY = yFloor + 18 + (idx % 2) * 14;
    svg += `<line x1="${px.toFixed(1)}" y1="${yFloor}" x2="${px.toFixed(1)}" y2="${dimY + 4}" stroke="#94a3b8" stroke-width="0.8"/>`;
    svg += `<text x="${px.toFixed(1)}" y="${dimY + 13}" text-anchor="middle" font-family="monospace" font-size="8.5" font-weight="700" fill="#1e293b">${item.distM.toFixed(2)}m</text>`;
  });

  // Overall wall width dimension bar at bottom
  const totDimY = yFloor + 54;
  svg += `<line x1="${x0}" y1="${totDimY}" x2="${x0 + wallDrawW}" y2="${totDimY}" stroke="#0f172a" stroke-width="1.2"/>`;
  svg += `<line x1="${x0}" y1="${totDimY - 5}" x2="${x0}" y2="${totDimY + 5}" stroke="#0f172a" stroke-width="1.2"/>`;
  svg += `<line x1="${x0 + wallDrawW}" y1="${totDimY - 5}" x2="${x0 + wallDrawW}" y2="${totDimY + 5}" stroke="#0f172a" stroke-width="1.2"/>`;
  svg += `<rect x="${(x0 + wallDrawW / 2 - 26).toFixed(1)}" y="${totDimY - 8}" width="52" height="15" rx="3" fill="#ffffff"/>`;
  svg += `<text x="${(x0 + wallDrawW / 2).toFixed(1)}" y="${totDimY + 3}" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="#0f172a">${wallLenM.toFixed(2)} m</text>`;

  if (wallPts.length === 0) {
    svg += `<text x="${(x0 + wallDrawW / 2).toFixed(1)}" y="${(yCeil + wallDrawH / 2).toFixed(1)}" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#64748b">אין נקודות חשמל מוצבות על קיר זה</text>`;
  }
  svg += `</svg>`;
  return svg;
}

// Pure Standards-Compliant AutoCAD ASCII DXF (AC1009 / R12) Exporter in Real Meters
function generateProjectDXF() {
  const fp = ensureFloorPlan();
  const pxM = fpPxPerM(fp);
  const toX = (x) => ((x - FP_PLAN_LEFT) / pxM).toFixed(4);
  const toY = (y) => ((FP_H - y) / pxM).toFixed(4);
  const out = [];
  const add = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) { out.push(String(pairs[i]), String(pairs[i + 1])); } };

  // HEADER
  add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 6, 0, 'ENDSEC');

  // TABLES -> LAYER definitions (ACI colors)
  const layers = [
    ['ARCH_WALLS', 7],
    ['ARCH_OPENINGS', 4],
    ['ARCH_FURNITURE', 8],
    ['ELEC_LIGHTS', 5],
    ['ELEC_SOCKETS', 1],
    ['ELEC_HEAVY', 3],
    ['ELEC_WIRES', 6],
    ['ELEC_TEXT', 2]
  ];
  add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, layers.length);
  layers.forEach(([name, color]) => {
    add(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS');
  });
  add(0, 'ENDTAB', 0, 'ENDSEC');

  // ENTITIES
  add(0, 'SECTION', 2, 'ENTITIES');
  const dxfLine = (layer, x1, y1, x2, y2) => {
    add(0, 'LINE', 8, layer, 10, toX(x1), 20, toY(y1), 30, '0.0', 11, toX(x2), 21, toY(y2), 31, '0.0');
  };
  const dxfRect = (layer, x, y, w, h) => {
    dxfLine(layer, x, y, x + w, y);
    dxfLine(layer, x + w, y, x + w, y + h);
    dxfLine(layer, x + w, y + h, x, y + h);
    dxfLine(layer, x, y + h, x, y);
  };
  const dxfCircle = (layer, cx, cy, rPx) => {
    add(0, 'CIRCLE', 8, layer, 10, toX(cx), 20, toY(cy), 30, '0.0', 40, (rPx / pxM).toFixed(4));
  };
  const dxfText = (layer, x, y, hM, txt) => {
    const clean = String(txt || '').replace(/[\r\n]/g, ' ');
    if (!clean) return;
    add(0, 'TEXT', 8, layer, 10, toX(x), 20, toY(y), 30, '0.0', 40, hM.toFixed(3), 1, clean);
  };

  // Rooms + room labels
  (fp.rooms || []).forEach(r => {
    dxfRect('ARCH_WALLS', r.x, r.y, r.w, r.h);
    dxfText('ELEC_TEXT', r.x + r.w / 2 - 12, r.y + r.h / 2, 0.22, r.name || 'ROOM');
  });
  // Free walls
  (fp.walls || []).forEach(w => dxfLine('ARCH_WALLS', w.x1, w.y1, w.x2, w.y2));
  // Openings
  (fp.openings || []).forEach(op => {
    const half = (Number(op.len) || 36) / 2;
    if (op.orient === 'v') dxfLine('ARCH_OPENINGS', op.x, op.y - half, op.x, op.y + half);
    else dxfLine('ARCH_OPENINGS', op.x - half, op.y, op.x + half, op.y);
    if (op.type === 'door') dxfCircle('ARCH_OPENINGS', op.x, op.y, half * 0.45);
  });
  // Furniture
  (fp.furniture || []).forEach(f => dxfRect('ARCH_FURNITURE', f.x, f.y, f.w, f.h));
  // Panel symbol
  if (fp.panelPos) {
    dxfRect('ELEC_HEAVY', fp.panelPos.x - 22, fp.panelPos.y - 9, 44, 18);
    dxfLine('ELEC_HEAVY', fp.panelPos.x - 22, fp.panelPos.y + 9, fp.panelPos.x + 22, fp.panelPos.y - 9);
    dxfText('ELEC_TEXT', fp.panelPos.x - 20, fp.panelPos.y + 22, 0.18, 'DB / PANEL');
  }
  // Electrical points
  const circIdxMap = new Map(state.circuits.map((c, i) => [c.id, i + 1]));
  (fp.points || []).forEach(pt => {
    const meta = FP_SYMBOLS.find(s => s.id === pt.symbol);
    const cat = meta ? meta.cat : 'other';
    const layer = (cat === 'light' || cat === 'switch') ? 'ELEC_LIGHTS' : (cat === 'heavy' ? 'ELEC_HEAVY' : 'ELEC_SOCKETS');
    dxfCircle(layer, pt.x, pt.y, 7);
    dxfLine(layer, pt.x - 6, pt.y, pt.x + 6, pt.y);
    dxfLine(layer, pt.x, pt.y - 6, pt.x, pt.y + 6);
    const qNum = circIdxMap.get(pt.circuitId);
    const tag = `${qNum ? `Q${qNum}` : ''}${pt.height ? ` h=${pt.height}` : ''}${pt.label ? ` ${pt.label}` : ''}`.trim();
    if (tag) dxfText('ELEC_TEXT', pt.x + 10, pt.y - 8, 0.14, tag);
  });
  // Command wires (sampled quadratic Bezier)
  const ptById = new Map((fp.points || []).map(p => [p.id, p]));
  (fp.wires || []).forEach(wr => {
    const p1 = ptById.get(wr.fromId), p2 = ptById.get(wr.toId);
    if (!p1 || !p2) return;
    let cx = wr.cx, cy = wr.cy;
    if (typeof cx !== 'number' || typeof cy !== 'number') {
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x, dy = p2.y - p1.y, dist = Math.hypot(dx, dy) || 1;
      const bulge = Math.min(60, Math.max(22, dist * 0.24)) * (wr.bow === -1 ? -1 : 1);
      cx = mx - (dy / dist) * bulge;
      cy = my + (dx / dist) * bulge;
    }
    const steps = 10;
    let prevX = p1.x, prevY = p1.y;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, omt = 1 - t;
      const nx = omt * omt * p1.x + 2 * omt * t * cx + t * t * p2.x;
      const ny = omt * omt * p1.y + 2 * omt * t * cy + t * t * p2.y;
      dxfLine('ELEC_WIRES', prevX, prevY, nx, ny);
      prevX = nx; prevY = ny;
    }
  });
  // Routed Polyline Conduits
  (fp.conduits || []).forEach(cd => {
    const pts = cd.pts || [];
    for (let i = 1; i < pts.length; i++) {
      dxfLine('ELEC_WIRES', pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    }
  });
  // Notes & Measures
  (fp.notes || []).forEach(nt => dxfText('ELEC_TEXT', nt.x, nt.y, 0.16, nt.text || 'NOTE'));
  (fp.measures || []).forEach(ms => {
    dxfLine('ELEC_TEXT', ms.x1, ms.y1, ms.x2, ms.y2);
    const lenM = (Math.hypot(ms.x2 - ms.x1, ms.y2 - ms.y1) / pxM).toFixed(2);
    dxfText('ELEC_TEXT', (ms.x1 + ms.x2) / 2, (ms.y1 + ms.y2) / 2, 0.14, `${lenM}m`);
  });

  add(0, 'ENDSEC', 0, 'EOF');
  return out.join('\n') + '\n';
}

function estimateCableLengthMeters(fp, pt) {
  if (!fp || !fp.panelPos || !pt) return 0;
  const pxM = fpPxPerM(fp);
  const horizM = (Math.abs(pt.x - fp.panelPos.x) + Math.abs(pt.y - fp.panelPos.y)) / pxM;
  return Math.round((horizM + 2.5) * 2) / 2;
}

// =========================================================================
// SMART ISRAELI ELECTRICAL CODE CHECKS FOR HOUSE FLOOR PLANS (ALL FLOORS)
// =========================================================================
function analyzeFloorPlanChecks() {
  const floors = ensureFloorPlans();
  const issues = [];
  const flaggedPointIds = new Map(); // pt.id -> 'error' | 'warn'
  const flagPt = (id, sev) => {
    const prev = flaggedPointIds.get(id);
    if (!prev || (prev !== 'error' && sev === 'error')) flaggedPointIds.set(id, sev);
  };

  const circIndexMap = new Map(state.circuits.map((c, idx) => [c.id, { c, num: idx + 1 }]));
  const allPts = getAllFloorPoints();

  // Count points per circuit across ALL floors
  const ptsByCirc = new Map();
  allPts.forEach(entry => {
    if (!entry.pt.circuitId) return;
    if (!ptsByCirc.has(entry.pt.circuitId)) ptsByCirc.set(entry.pt.circuitId, []);
    ptsByCirc.get(entry.pt.circuitId).push(entry);
  });

  const dedicatedSyms = new Set(['ac', 'boiler', 'stove', 'ev', 'motor', 'subpanel']);
  const regularSockets = new Set(['socket', 'socket2', 'power']);
  const allSocketSyms = new Set(['socket', 'socket2', 'power', 'wp_socket']);
  const switchSyms = new Set(['switch', 'switch2', 'switch_2way']);
  const lightSyms = new Set(['light', 'wall_light', 'spot']);

  // 1. Per-floor & per-point spatial checks
  floors.forEach((fl, floorIdx) => {
    const flPrefix = floors.length > 1 ? `[${fl.name}] ` : '';
    const wiredPtIds = new Set();
    fl.wires.forEach(w => { wiredPtIds.add(w.fromId); wiredPtIds.add(w.toId); });

    fl.points.forEach(pt => {
      const room = findRoomAtPoint(fl, pt.x, pt.y);
      const sym = FP_SYMBOLS.find(s => s.id === pt.symbol) || { short: 'נקודה' };
      const cInfo = circIndexMap.get(pt.circuitId);
      const qStr = cInfo ? ` (Q${cInfo.num})` : '';

      // Rule A: Regular non-IP socket inside a wet room
      if (room && isWetRoom(room) && regularSockets.has(pt.symbol)) {
        flagPt(pt.id, 'error');
        issues.push({
          severity: 'error',
          floorIdx,
          floorName: fl.name,
          roomName: room.name,
          targetKind: 'fp-point',
          targetId: pt.id,
          msg: `${flPrefix}${sym.short}${qStr} בתוך חדר רטוב "${room.name}" — חוק החשמל מחייב שקע מוגן מים (IP55) והרחקה מאזורי 0/1`
        });
      }

      // Rule B: Switch not connected via command wire to any light
      if (switchSyms.has(pt.symbol) && !wiredPtIds.has(pt.id)) {
        flagPt(pt.id, 'warn');
        issues.push({
          severity: 'warn',
          floorIdx,
          floorName: fl.name,
          roomName: room ? room.name : '',
          targetKind: 'fp-point',
          targetId: pt.id,
          msg: `${flPrefix}${sym.short}${qStr}${room ? ` ב"${room.name}"` : ''} אינו מחובר בקו פיקוד לאף גוף תאורה (השתמש בכלי "〰️ פיקוד")`
        });
      }
    });

    // Rule C: Room with ceiling/wall lights but no switch at all
    fl.rooms.forEach(r => {
      const roomPts = fl.points.filter(p => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
      const hasLight = roomPts.some(p => lightSyms.has(p.symbol));
      const hasSwitchOrWire = roomPts.some(p => switchSyms.has(p.symbol) || (lightSyms.has(p.symbol) && wiredPtIds.has(p.id)));
      if (hasLight && !hasSwitchOrWire) {
        issues.push({
          severity: 'warn',
          floorIdx,
          floorName: fl.name,
          roomName: r.name,
          targetKind: 'fp-room',
          targetId: r.id,
          msg: `${flPrefix}בחדר "${r.name}" הוצבה תאורה אך לא הוצב מפסק הדלקה או קו פיקוד`
        });
      }
    });
  });

  // 2. Cross-floor Circuit Rules
  ptsByCirc.forEach((entries, cid) => {
    const cInfo = circIndexMap.get(cid);
    if (!cInfo) return;

    // Rule D: Dedicated heavy appliance sharing a circuit with other points
    const heavyEntry = entries.find(e => dedicatedSyms.has(e.pt.symbol));
    if (heavyEntry && entries.length > 1) {
      const sym = FP_SYMBOLS.find(s => s.id === heavyEntry.pt.symbol) || { short: 'צרכן כוח' };
      flagPt(heavyEntry.pt.id, 'warn');
      issues.push({
        severity: 'warn',
        floorIdx: heavyEntry.floorIdx,
        floorName: heavyEntry.floor.name,
        roomName: '',
        targetKind: 'fp-point',
        targetId: heavyEntry.pt.id,
        msg: `מעגל Q${cInfo.num} (${cInfo.c.name}): צרכן כוח ייעודי (${sym.short}) חולק קו עם עוד ${entries.length - 1} נקודות — מומלץ קו נפרד ישירות מהלוח`
      });
    }

    // Rule E: Too many sockets (>8) on a single circuit
    const sockCount = entries.filter(e => allSocketSyms.has(e.pt.symbol)).length;
    if (sockCount > 8) {
      issues.push({
        severity: 'warn',
        floorIdx: entries[0].floorIdx,
        floorName: entries[0].floor.name,
        roomName: '',
        targetKind: 'circuit',
        targetId: cid,
        msg: `מעגל Q${cInfo.num} (${cInfo.c.name}) מזין ${sockCount} שקעים — מומלץ לפצל לשני מעגלים (עד 8 שקעים למעגל 16A)`
      });
    }
  });

  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warnCount = issues.filter(i => i.severity === 'warn').length;
  return { issues, errorCount, warnCount, flaggedPointIds };
}

// =========================================================================
// ROOM-BY-ROOM ELECTRICAL BOQ & CABLE LENGTH ESTIMATOR (ALL FLOORS)
// =========================================================================
function computeFloorPlanBOQ() {
  const floors = ensureFloorPlans();
  const multiFloor = floors.length > 1;
  const roomRows = [];
  let totalPoints = 0;

  floors.forEach(fl => {
    const buckets = new Map();
    const getBucket = (key, label) => {
      if (!buckets.has(key)) {
        buckets.set(key, { key, floorName: fl.name, label, socket: 0, power: 0, light: 0, sw: 0, heavy: 0, other: 0, total: 0 });
      }
      return buckets.get(key);
    };
    fl.rooms.forEach(r => {
      getBucket(r.id, multiFloor ? `${fl.name} — ${r.name || 'חדר'}` : (r.name || 'חדר'));
    });
    fl.points.forEach(pt => {
      totalPoints++;
      const r = findRoomAtPoint(fl, pt.x, pt.y);
      const b = r
        ? getBucket(r.id, multiFloor ? `${fl.name} — ${r.name || 'חדר'}` : (r.name || 'חדר'))
        : getBucket('__none__', multiFloor ? `${fl.name} — חוץ / כללי` : 'חוץ / ללא חדר');
      const meta = FP_SYMBOLS.find(s => s.id === pt.symbol);
      const cat = meta ? meta.cat : 'other';
      if (cat === 'socket') b.socket++;
      else if (cat === 'power') b.power++;
      else if (cat === 'light') b.light++;
      else if (cat === 'switch') b.sw++;
      else if (cat === 'heavy') b.heavy++;
      else b.other++;
      b.total++;
    });
    buckets.forEach(b => {
      if (b.total > 0 || fl.rooms.some(r => r.id === b.key)) roomRows.push(b);
    });
  });

  // Cable length estimation by cableType + cores×crossSection using nearest-neighbor orthogonal chain per floor & circuit
  const cableGroups = new Map();
  let totalCableMeters = 0;
  const circMap = new Map(state.circuits.map(c => [c.id, c]));

  floors.forEach((fl, flIdx) => {
    const pxM = fpPxPerM(fl);
    const byCirc = new Map();
    fl.points.forEach(pt => {
      if (!pt.circuitId) return;
      if (!byCirc.has(pt.circuitId)) byCirc.set(pt.circuitId, []);
      byCirc.get(pt.circuitId).push(pt);
    });
    byCirc.forEach((pts, cid) => {
      const c = circMap.get(cid);
      if (!c) return;
      const remaining = pts.slice();
      let cur = { x: fl.panelPos.x, y: fl.panelPos.y };
      let chainPx = 0;
      while (remaining.length) {
        let bestIdx = 0;
        let bestD = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const d = Math.abs(remaining[i].x - cur.x) + Math.abs(remaining[i].y - cur.y);
          if (d < bestD) { bestD = d; bestIdx = i; }
        }
        const next = remaining.splice(bestIdx, 1)[0];
        chainPx += bestD;
        cur = next;
      }
      // Add vertical floor rise if on upper floor (+3.5m per floor index) + 2.5m drop per point + 15% routing slack
      const rawM = (chainPx / pxM) + (flIdx * 3.5) + (pts.length * 2.5);
      const estM = Math.ceil(rawM * 1.15);
      totalCableMeters += estM;

      const specKey = `${c.cableType}|${c.cores}x${c.crossSection}`;
      if (!cableGroups.has(specKey)) {
        cableGroups.set(specKey, {
          cableType: c.cableType || 'H07V-U',
          spec: `${c.cores}×${c.crossSection}mm²`,
          circuits: new Set(),
          meters: 0
        });
      }
      const g = cableGroups.get(specKey);
      g.circuits.add(cid);
      g.meters += estM;
    });
  });

  const cableRows = Array.from(cableGroups.values()).map(g => ({
    cableType: g.cableType,
    spec: g.spec,
    circuitCount: g.circuits.size,
    meters: g.meters
  })).sort((a, b) => b.meters - a.meters);

  return { roomRows, cableRows, totalPoints, totalCableMeters };
}

function buildApartmentTemplate(key, floorName) {
  const P = FP_DEFAULT_PX_PER_M; // 66 px/m => ~16.6m x 12.3m (~200 m² sheet)
  const normKey = key === 'studio' ? 'apt1' : key;
  const base = {
    id: uid('fl'),
    name: floorName || 'קומת קרקע',
    pxPerMeter: P,
    bgImage: '', bgOpacity: 0.45, showLines: false, showDims: true,
    walls: [], wires: [], notes: [], measures: [], conduits: [], points: []
  };
  function makePlan(totalWm, totalHm, buildFn) {
    const ox = Math.round(FP_PLAN_LEFT + (FP_PLAN_W - totalWm * P) / 2);
    const oy = Math.round(FP_PLAN_TOP + (FP_PLAN_H - totalHm * P) / 2);
    const rx = (m) => ox + Math.round(m * P);
    const ry = (m) => oy + Math.round(m * P);
    const sz = (m) => Math.round(m * P);
    const rm = (name, x, y, w, h, wet) => ({ id: uid('rm'), name, x: rx(x), y: ry(y), w: sz(w), h: sz(h), ...(wet ? { wet: true } : {}) });
    const op = (type, x, y, lenM, orient, flip = 1) => ({ id: uid('op'), type, x: rx(x), y: ry(y), len: sz(lenM), orient, flip });
    const fn = (type, x, y, wM, hM, rot = 0) => ({ id: uid('fn'), type, x: rx(x), y: ry(y), w: sz(wM), h: sz(hM), rot });
    const built = buildFn({ rx, ry, rm, op, fn });
    return { ...base, ...built };
  }

  // 1. דירת חדר (~36 מ"ר)
  if (normKey === 'apt1') {
    return makePlan(7.2, 5.0, ({ rx, ry, rm, op, fn }) => ({
      panelPos: { x: rx(0.65), y: ry(0.28) },
      rooms: [
        rm('מבואה',              0,   0,   2.4, 2.4),
        rm('מקלחת ושירותים',     0,   2.4, 2.4, 2.6, true),
        rm('חדר מגורים ושינה',   2.4, 0,   4.8, 5.0)
      ],
      openings: [
        op('door',    1.55, 0,   0.90, 'h', 1),
        op('opening', 2.4,  1.2, 1.30, 'v', 1),
        op('door',    1.2,  2.4, 0.70, 'h', 1),
        op('window',  7.2,  2.0, 1.80, 'v', 1),
        op('window',  5.3,  5.0, 1.10, 'h', 1),
        op('window',  0,    3.7, 0.65, 'v', 1)
      ],
      furniture: [
        fn('wardrobe', 0.14, 0.70, 0.55, 1.40, 90),
        fn('shower',   0.14, 2.55, 0.90, 0.90, 0),
        fn('toilet',   1.70, 4.15, 0.42, 0.62, 0),
        fn('bed',      2.75, 0.25, 1.55, 1.95, 0),
        fn('sofa',     4.95, 0.75, 2.00, 0.85, 0),
        fn('kitchen',  4.50, 4.24, 2.45, 0.62, 0)
      ]
    }));
  }

  // 2. דירת 2 חדרים (~59 מ"ר כולל מרפסת)
  if (normKey === 'apt2') {
    return makePlan(9.2, 7.2, ({ rx, ry, rm, op, fn }) => ({
      panelPos: { x: rx(5.15), y: ry(0.26) },
      rooms: [
        rm('חדר שינה',       0,   0,   3.4, 3.8),
        rm('מקלחת ושירותים', 0,   3.8, 3.4, 2.0, true),
        rm('מסדרון',         3.4, 0,   1.2, 5.8),
        rm('סלון',           4.6, 0,   4.6, 3.6),
        rm('מטבח',           4.6, 3.6, 4.6, 2.2),
        rm('מרפסת',          4.6, 5.8, 4.6, 1.4, true)
      ],
      openings: [
        op('door',    4.0,  0,   0.90, 'h', 1),
        op('opening', 4.6,  1.6, 1.50, 'v', 1),
        op('opening', 6.9,  3.6, 3.00, 'h', 1),
        op('opening', 6.9,  5.8, 2.20, 'h', 1),
        op('door',    3.4,  1.9, 0.80, 'v', 1),
        op('door',    3.4,  4.8, 0.70, 'v', 1),
        op('window',  9.2,  1.8, 1.80, 'v', 1),
        op('window',  9.2,  4.7, 1.00, 'v', 1),
        op('window',  0,    1.9, 1.30, 'v', 1),
        op('window',  0,    4.8, 0.70, 'v', 1)
      ],
      furniture: [
        fn('bed',      0.22, 1.15, 1.90, 1.55, 90),
        fn('wardrobe', 1.45, 0.12, 1.75, 0.56, 0),
        fn('shower',   0.14, 3.94, 0.90, 0.90, 0),
        fn('toilet',   2.35, 5.00, 0.42, 0.62, 0),
        fn('sofa',     6.80, 0.45, 2.15, 0.88, 0),
        fn('table',    4.85, 4.15, 1.45, 0.90, 0),
        fn('kitchen',  6.60, 5.05, 2.45, 0.62, 0)
      ]
    }));
  }

  // 3. דירת 3 חדרים (~85 מ"ר כולל מרפסת)
  if (normKey === 'apt3') {
    return makePlan(10.1, 8.6, ({ rx, ry, rm, op, fn }) => ({
      panelPos: { x: rx(5.65), y: ry(0.26) },
      rooms: [
        rm('חדר שינה 1',     0,   0,   3.8, 3.6),
        rm('אמבטיה ושירותים', 0,   3.6, 3.8, 1.8, true),
        rm('חדר שינה 2',     0,   5.4, 3.8, 3.2),
        rm('מסדרון',         3.8, 0,   1.3, 7.2),
        rm('סלון',           5.1, 0,   5.0, 4.2),
        rm('מטבח ופינת אוכל', 5.1, 4.2, 5.0, 2.8),
        rm('מרפסת',          5.1, 7.0, 5.0, 1.6, true)
      ],
      openings: [
        op('door',    6.6,  0,   0.90, 'h', 1),
        op('opening', 5.1,  1.9, 1.50, 'v', 1),
        op('opening', 7.6,  4.2, 3.40, 'h', 1),
        op('opening', 7.6,  7.0, 2.40, 'h', 1),
        op('door',    3.8,  1.8, 0.80, 'v', 1),
        op('door',    3.8,  4.5, 0.70, 'v', 1),
        op('door',    3.8,  6.2, 0.80, 'v', 1),
        op('window',  10.1, 2.1, 1.90, 'v', 1),
        op('window',  10.1, 5.6, 1.10, 'v', 1),
        op('window',  0,    1.8, 1.30, 'v', 1),
        op('window',  0,    4.5, 0.70, 'v', 1),
        op('window',  0,    7.0, 1.30, 'v', 1)
      ],
      furniture: [
        fn('bed',      0.22, 1.05, 1.95, 1.60, 90),
        fn('wardrobe', 1.75, 0.12, 1.85, 0.58, 0),
        fn('shower',   0.14, 3.74, 0.90, 0.90, 0),
        fn('toilet',   2.55, 4.62, 0.42, 0.62, 0),
        fn('bed',      0.22, 6.45, 1.90, 1.45, 90),
        fn('sofa',     7.55, 0.55, 2.25, 0.90, 0),
        fn('table',    5.35, 4.85, 1.55, 0.95, 0),
        fn('kitchen',  7.30, 6.24, 2.60, 0.62, 0)
      ]
    }));
  }

  // 4. דירת 4 חדרים + ממ"ד (~106 מ"ר כולל מרפסת)
  if (normKey === 'apt4') {
    return makePlan(12.0, 9.2, ({ rx, ry, rm, op, fn }) => ({
      panelPos: { x: rx(5.70), y: ry(0.26) },
      rooms: [
        rm('חדר הורים',     0,   0,   3.8, 3.5),
        rm('ממ"ד',          0,   3.5, 3.8, 2.8),
        rm('חדר ילדים',     0,   6.3, 3.8, 2.9),
        rm('מסדרון',        3.8, 0,   1.3, 8.2),
        rm('סלון',          5.1, 0,   6.9, 3.8),
        rm('אמבטיה',        5.1, 3.8, 2.4, 2.6, true),
        rm('שירותי אורחים', 5.1, 6.4, 2.4, 1.8, true),
        rm('מטבח',          7.5, 3.8, 4.5, 3.2),
        rm('מרפסת',         7.5, 7.0, 4.5, 2.2, true)
      ],
      openings: [
        op('door',    6.7,  0,   0.90, 'h', 1),
        op('opening', 5.1,  1.9, 1.50, 'v', 1),
        op('opening', 9.7,  3.8, 3.00, 'h', 1),
        op('opening', 9.7,  7.0, 2.40, 'h', 1),
        op('door',    3.8,  1.8, 0.80, 'v', 1),
        op('door',    3.8,  4.9, 0.80, 'v', 1),
        op('door',    3.8,  7.2, 0.80, 'v', 1),
        op('door',    5.1,  5.1, 0.70, 'v', -1),
        op('door',    5.1,  7.3, 0.70, 'v', -1),
        op('window',  12.0, 1.9, 2.00, 'v', 1),
        op('window',  12.0, 5.4, 1.20, 'v', 1),
        op('window',  0,    1.75, 1.35, 'v', 1),
        op('window',  0,    4.9, 1.00, 'v', 1),
        op('window',  0,    7.75, 1.35, 'v', 1)
      ],
      furniture: [
        fn('bed',      0.22, 1.00, 1.95, 1.60, 90),
        fn('wardrobe', 1.75, 0.12, 1.85, 0.58, 0),
        fn('bed',      0.22, 7.10, 1.85, 1.40, 90),
        fn('shower',   6.42, 3.94, 0.92, 0.92, 0),
        fn('toilet',   6.82, 5.60, 0.42, 0.62, 0),
        fn('toilet',   6.82, 7.35, 0.42, 0.62, 0),
        fn('sofa',     9.35, 0.55, 2.35, 0.92, 0),
        fn('table',    7.80, 4.45, 1.60, 0.95, 0),
        fn('kitchen',  9.20, 6.24, 2.65, 0.62, 0)
      ]
    }));
  }

  // 5. דירת 5 חדרים + ממ"ד (~134 מ"ר כולל מרפסת)
  return makePlan(14.0, 9.8, ({ rx, ry, rm, op, fn }) => ({
    panelPos: { x: rx(5.55), y: ry(0.28) },
    rooms: [
      rm('חדר הורים',       0,   0,   3.8, 3.8),
      rm('ממ"ד',            0,   3.8, 3.8, 2.9),
      rm('חדר ילדים 1',     0,   6.7, 3.8, 3.1),
      rm('מסדרון',          3.8, 0,   1.3, 9.8),
      rm('מבואה',           5.1, 0,   2.4, 2.3),
      rm('שירותי אורחים',   5.1, 2.3, 2.4, 1.7, true),
      rm('אמבטיה',          5.1, 4.0, 2.4, 2.7, true),
      rm('חדר ילדים 2',     5.1, 6.7, 3.8, 3.1),
      rm('סלון',            7.5, 0,   6.5, 4.0),
      rm('מטבח ופינת אוכל', 7.5, 4.0, 6.5, 2.7),
      rm('מרפסת שמש',       8.9, 6.7, 5.1, 2.4, true)
    ],
    openings: [
      op('door',    6.3,  0,   0.90, 'h', 1),
      op('opening', 5.1,  1.2, 1.30, 'v', 1),
      op('opening', 7.5,  1.2, 1.60, 'v', 1),
      op('opening', 10.7, 4.0, 4.20, 'h', 1),
      op('opening', 11.4, 6.7, 2.60, 'h', 1),
      op('door',    3.8,  1.9, 0.80, 'v', 1),
      op('door',    3.8,  5.2, 0.80, 'v', 1),
      op('door',    3.8,  8.1, 0.80, 'v', 1),
      op('door',    5.1,  3.15, 0.70, 'v', -1),
      op('door',    5.1,  5.35, 0.70, 'v', -1),
      op('door',    5.1,  8.1, 0.80, 'v', -1),
      op('window',  14.0, 2.0, 2.10, 'v', 1),
      op('window',  14.0, 5.35, 1.30, 'v', 1),
      op('window',  0,    1.9, 1.40, 'v', 1),
      op('window',  0,    5.25, 1.00, 'v', 1),
      op('window',  0,    8.25, 1.40, 'v', 1),
      op('window',  7.0,  9.8, 1.40, 'h', 1)
    ],
    furniture: [
      fn('bed',      0.22, 1.15, 2.00, 1.60, 90),
      fn('wardrobe', 1.75, 0.12, 1.85, 0.58, 0),
      fn('bed',      0.22, 7.60, 1.85, 1.40, 90),
      fn('bed',      6.80, 7.60, 1.85, 1.40, 90),
      fn('toilet',   6.82, 2.85, 0.42, 0.62, 0),
      fn('shower',   6.42, 4.14, 0.92, 0.92, 0),
      fn('toilet',   6.82, 5.85, 0.42, 0.62, 0),
      fn('sofa',     11.20, 0.55, 2.45, 0.92, 0),
      fn('table',    8.00, 4.65, 1.70, 0.95, 0),
      fn('kitchen',  10.85, 5.95, 2.95, 0.62, 0)
    ]
  }));
}

function buildCircuitFromFpPoint(symbol, roomName) {
  const is3P = state.meta.systemType === '3P';
  const defaultRcd = state.rcdGroups[0] ? state.rcdGroups[0].id : 'none';
  const nextNum = state.circuits.length + 1;
  const phases = ['L1', 'L2', 'L3'];
  const nextPhase = is3P ? phases[(nextNum - 1) % 3] : 'L1';
  const suffix = roomName ? ` — ${roomName}` : ` ${nextNum}`;
  const presets = {
    light:       { name: `תאורה${suffix}`,          amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.8, icon: 'lighting' },
    wall_light:  { name: `תאורה${suffix}`,          amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.6, icon: 'lighting' },
    spot:        { name: `תאורת ספוטים${suffix}`,   amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.8, icon: 'lighting' },
    emergency:   { name: `תאורת חירום${suffix}`,    amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.3, icon: 'lighting' },
    switch:      { name: `תאורה${suffix}`,          amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.8, icon: 'lighting' },
    switch2:     { name: `תאורה${suffix}`,          amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.8, icon: 'lighting' },
    switch_2way: { name: `תאורה${suffix}`,          amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.8, icon: 'lighting' },
    socket:      { name: `שקעים${suffix}`,          amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.0, icon: 'socket' },
    socket2:     { name: `שקעים${suffix}`,          amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.0, icon: 'socket' },
    power:       { name: `שקע כוח${suffix}`,        amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.5, icon: 'socket' },
    wp_socket:   { name: `שקע מוגן מים${suffix}`,   amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.0, icon: 'socket' },
    ac:          { name: `מזגן${suffix}`,           amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.2, icon: 'ac' },
    boiler:      { name: `דוד שמש${suffix}`,        amps: 16, poles: '2P', sec: 2.5, cores: 3, kw: 2.5, icon: 'boiler' },
    stove:       { name: `כיריים${suffix}`,         amps: 16, poles: is3P ? '3P' : '1P', sec: 2.5, cores: is3P ? 5 : 3, kw: is3P ? 7.2 : 3.0, icon: 'stove' },
    ev:          { name: `עמדת טעינה EV${suffix}`,  amps: 16, poles: is3P ? '3P' : '1P', sec: 2.5, cores: is3P ? 5 : 3, kw: is3P ? 11.0 : 3.6, icon: 'ev', hasSeriesRcd: true },
    motor:       { name: `מנוע / משאבה${suffix}`,   amps: 16, poles: is3P ? '3P' : '1P', sec: 2.5, cores: is3P ? 5 : 3, kw: 2.2, icon: 'motor' },
    subpanel:    { name: `הזנה ללוח משנה${suffix}`, amps: 25, poles: is3P ? '3P' : '1P', sec: 6,   cores: is3P ? 5 : 3, kw: is3P ? 10.0 : 4.5, icon: 'subpanel' },
    shutter:     { name: `תריסים${suffix}`,         amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.6, icon: 'shutter' },
    comm:        { name: `תקשורת${suffix}`,         amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.3, icon: 'comm' },
    smoke:       { name: `גילוי אש / אזעקה${suffix}`,amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.2, icon: 'comm' },
    intercom:    { name: `אינטרקום / פעמון${suffix}`,amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.2, icon: 'comm' },
    camera:      { name: `מצלמות אבטחה${suffix}`,   amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.25, icon: 'comm' },
    wifi:        { name: `נקודות גישה Wi-Fi${suffix}`, amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.15, icon: 'comm' },
    net_rack:    { name: `ארון תקשורת${suffix}`,    amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.4, icon: 'comm' },
    junction:    { name: `קופסת חיבורים${suffix}`,  amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.5, icon: 'general' }
  };
  const pr = presets[symbol] || presets.socket;
  const cIs3P = isThreePhasePoles(pr.poles);
  return {
    id: uid('c'),
    name: pr.name,
    rcdGroupId: pr.hasSeriesRcd ? 'none' : defaultRcd,
    device: 'MCB',
    poles: pr.poles,
    amps: pr.amps,
    curve: 'C',
    phase: cIs3P ? '3~' : nextPhase,
    cableType: 'H07V-U (בצינור)',
    cores: pr.cores,
    crossSection: pr.sec,
    install: 'צינור סמוי',
    kw: pr.kw,
    icon: pr.icon,
    hasSeriesRcd: Boolean(pr.hasSeriesRcd),
    seriesRcd: pr.hasSeriesRcd ? { amps: 40, ma: 30, type: 'A' } : undefined
  };
}

function defaultFpSymbolForCircuit(c) {
  if (!c) return 'socket';
  const map = {
    lighting: 'light',
    socket: 'socket',
    ac: 'ac',
    boiler: 'boiler',
    stove: 'stove',
    ev: 'ev',
    shutter: 'shutter',
    comm: 'comm',
    motor: 'motor',
    subpanel: 'subpanel',
    general: 'socket'
  };
  return map[c.icon] || 'socket';
}

function getMainRcd() {
  const defPoles = state.meta.systemType === '3P' ? '4P' : '2P';
  const defAmps = Math.max(40, Number(state.meta.mainBreaker && state.meta.mainBreaker.amps) || 40);
  const mr = state.meta.mainRcd || {};
  return {
    poles: mr.poles || defPoles,
    amps: Number(mr.amps) || defAmps,
    ma: Number(mr.ma) || 300,
    type: mr.type || 'S'
  };
}

function getSeriesRcd(c) {
  const sr = (c && c.seriesRcd) || {};
  return {
    amps: Number(sr.amps) || Math.max(25, Number(c && c.amps) || 25),
    ma: Number(sr.ma) || 30,
    type: sr.type || 'A'
  };
}



// =========================================================================
// STAGE 2: ARCHITECTURAL ROOM AUTO-POPULATION
// =========================================================================
function autoPopulateRoomPoints(fp, rm, opts) {
  if (!fp || !rm) return { addedPoints: 0, addedWires: 0 };
  const cfg = opts || {};
  const board = cfg.board || state;
  const circMap = cfg.circMap || {};
  const is3P = board.meta && board.meta.systemType === '3P';

  const ensureDefaultRcdId = () => {
    if (board.rcdGroups && board.rcdGroups.length > 0) return board.rcdGroups[0].id;
    const rg = { id: uid('rcd'), name: 'פחת 1 (Type A)', poles: is3P ? '4P' : '2P', amps: Number(board.meta.mainBreaker && board.meta.mainBreaker.amps) || 40, ma: 30, type: 'A' };
    if (!Array.isArray(board.rcdGroups)) board.rcdGroups = [];
    board.rcdGroups.push(rg);
    return rg.id;
  };

  const resolveCirc = (key, symId, labelHint) => {
    if (circMap[key]) return circMap[key];
    const iconMap = { light: 'lighting', socket: 'socket', kitchen_sock: 'socket', power: 'socket', ac: 'ac', boiler: 'boiler', stove: 'stove', shutter: 'shutter', comm: 'comm', security: 'comm' };
    const wantIcon = iconMap[key] || 'socket';
    const existing = (board.circuits || []).find(c => c.device !== 'Reserve' && c.icon === wantIcon);
    if (existing) {
      circMap[key] = existing.id;
      return existing.id;
    }
    const rcdId = ensureDefaultRcdId();
    const num = (board.circuits || []).length + 1;
    const phases = ['L1', 'L2', 'L3'];
    const ph = is3P ? phases[(num - 1) % 3] : 'L1';
    const specTable = {
      light:        { name: `תאורה${labelHint ? ' — ' + labelHint : ''}`, amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.9, icon: 'lighting' },
      socket:       { name: `שקעים${labelHint ? ' — ' + labelHint : ''}`, amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.0, icon: 'socket' },
      kitchen_sock: { name: 'שקעי שירות מטבח', amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.4, icon: 'socket' },
      power:        { name: `שקע כוח${labelHint ? ' — ' + labelHint : ''}`, amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.2, icon: 'socket' },
      ac:           { name: `מזגן${labelHint ? ' — ' + labelHint : ''}`, amps: 16, poles: '1P', sec: 2.5, cores: 3, kw: 2.0, icon: 'ac' },
      boiler:       { name: 'דוד שמש / חימום מים', amps: 16, poles: '2P', sec: 2.5, cores: 3, kw: 2.5, icon: 'boiler' },
      stove:        { name: 'כיריים / תנור', amps: 16, poles: is3P ? '3P' : '1P', sec: 2.5, cores: is3P ? 5 : 3, kw: is3P ? 7.2 : 3.0, icon: 'stove' },
      shutter:      { name: 'תריסים חשמליים', amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.7, icon: 'shutter' },
      comm:         { name: 'תקשורת / אינטרנט / Wi-Fi', amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.4, icon: 'comm' },
      security:     { name: 'מצלמות אבטחה (CCTV)', amps: 10, poles: '1P', sec: 1.5, cores: 3, kw: 0.3, icon: 'comm' }
    };
    const sp = specTable[key] || specTable.socket;
    const cIs3P = isThreePhasePoles(sp.poles);
    const nc = {
      id: uid('c'),
      name: sp.name,
      rcdGroupId: rcdId,
      device: 'MCB',
      poles: sp.poles,
      amps: sp.amps,
      curve: 'C',
      ka: 6,
      phase: cIs3P ? '3~' : ph,
      cableType: 'H07V-U (בצינור)',
      cores: sp.cores,
      crossSection: sp.sec,
      install: 'בקיר (בצינור)',
      lengthM: 16,
      conductor: 'Cu',
      kw: sp.kw,
      icon: sp.icon
    };
    board.circuits.push(nc);
    circMap[key] = nc.id;
    return nc.id;
  };

  let addedPoints = 0;
  let addedWires = 0;
  const addPt = (symbol, rx, ry, circId, heightOverride, label) => {
    const meta = FP_SYMBOLS.find(s => s.id === symbol);
    let px = Math.round(rx);
    let py = Math.round(ry);
    let angle = 0;
    if (meta && meta.wall) {
      const sn = snapPointToNearestWall(fp, px, py, symbol, 0);
      px = sn.x;
      py = sn.y;
      angle = sn.angle;
    } else {
      px = Math.max(rm.x + 18, Math.min(rm.x + rm.w - 18, px));
      py = Math.max(rm.y + 18, Math.min(rm.y + rm.h - 18, py));
    }
    const pt = {
      id: uid('pt'),
      x: px,
      y: py,
      angle,
      height: heightOverride !== undefined ? heightOverride : (meta ? meta.defH : ''),
      symbol,
      circuitId: circId || '',
      label: label || ''
    };
    fp.points.push(pt);
    addedPoints++;
    return pt;
  };
  const addWire = (fromPt, toPt) => {
    if (!fromPt || !toPt) return;
    fp.wires.push({ id: uid('wr'), fromId: fromPt.id, toId: toPt.id, bow: 1 });
    addedWires++;
  };

  const rName = String(rm.name || '');
  const cx = rm.x + rm.w / 2;
  const cy = rm.y + rm.h / 2;
  const x1 = rm.x, x2 = rm.x + rm.w;
  const y1 = rm.y, y2 = rm.y + rm.h;

  if (/סלון|מגורים|קבלה|חלל מרכזי/.test(rName)) {
    const lCirc = resolveCirc('light', 'light', rName);
    const sCirc = resolveCirc('socket', 'socket2', rName);
    const cCirc = resolveCirc('comm', 'comm', 'סלון');
    const sw = addPt('switch2', x1 + 4, y1 + Math.min(48, rm.h * 0.28), lCirc, 'h=110');
    if (rm.w >= 240) {
      const l1 = addPt('light', rm.x + rm.w * 0.34, cy, lCirc, '');
      const l2 = addPt('light', rm.x + rm.w * 0.68, cy, lCirc, '');
      addWire(sw, l1);
      addWire(sw, l2);
    } else {
      const l1 = addPt('light', cx, cy, lCirc, '');
      addWire(sw, l1);
    }
    addPt('socket2', rm.x + rm.w * 0.30, y1 + 4, sCirc, 'h=30');
    addPt('socket2', rm.x + rm.w * 0.72, y1 + 4, sCirc, 'h=30');
    addPt('comm', x2 - 4, rm.y + rm.h * 0.65, cCirc, 'h=30', 'TV/רשת');
    if (cfg.addAc !== false) {
      addPt('ac', x2 - 4, rm.y + Math.min(42, rm.h * 0.22), resolveCirc('ac', 'ac', rName), 'h=230');
    }
    if (cfg.addShutter) {
      addPt('shutter', x2 - 4, rm.y + rm.h * 0.85, resolveCirc('shutter', 'shutter', rName), 'h=110');
    }
  } else if (/מטבח/.test(rName)) {
    const lCirc = resolveCirc('light', 'light', 'מטבח');
    const ksCirc = resolveCirc('kitchen_sock', 'wp_socket', 'מטבח');
    const pCirc = resolveCirc('power', 'power', 'מקרר');
    const l1 = addPt('light', cx, cy, lCirc, '');
    const sw = addPt('switch', x1 + 4, y1 + Math.min(40, rm.h * 0.25), lCirc, 'h=110');
    addWire(sw, l1);
    addPt('wp_socket', rm.x + rm.w * 0.30, y2 - 4, ksCirc, 'h=110', 'שיש');
    addPt('wp_socket', rm.x + rm.w * 0.72, y2 - 4, ksCirc, 'h=110', 'שיש');
    addPt('power', x1 + 4, y2 - Math.min(42, rm.h * 0.25), pCirc, 'h=30', 'מקרר');
    if (!cfg.skipStove && !/מטבחון/.test(rName)) {
      addPt('stove', cx, y2 - Math.min(28, rm.h * 0.20), resolveCirc('stove', 'stove', 'מטבח'), 'h=60', 'כיריים');
    }
  } else if (/אמבט|מקלח|שירות|כביס/.test(rName)) {
    const lCirc = resolveCirc('light', 'light', rName);
    const sCirc = resolveCirc('socket', 'wp_socket', rName);
    const l1 = addPt('light', cx, cy, lCirc, '');
    const sw = addPt('switch', x2 - 4, y1 + Math.min(34, rm.h * 0.28), lCirc, 'h=110');
    addWire(sw, l1);
    addPt('wp_socket', rm.x + rm.w * 0.50, y1 + 4, sCirc, 'h=120', 'IP55');
    if (cfg.addBoiler && /אמבט|מקלח/.test(rName)) {
      addPt('boiler', x2 - 4, y2 - Math.min(36, rm.h * 0.25), resolveCirc('boiler', 'boiler', 'דוד'), 'h=130', 'דוד');
    }
    if (cfg.addWasher && /אמבט|כביס/.test(rName)) {
      addPt('power', x1 + 4, y2 - Math.min(34, rm.h * 0.25), resolveCirc('power', 'power', 'כביסה'), 'h=60', 'כביסה');
    }
  } else if (/מסדרון|כניס|לובי|פרוזדור/.test(rName)) {
    const lCirc = resolveCirc('light', 'spot', 'מסדרון');
    const cCirc = resolveCirc('comm', 'smoke', 'תקשורת');
    const sp1 = addPt('spot', cx, rm.y + rm.h * 0.30, lCirc, '');
    const sw = addPt('switch_2way', x2 - 4, rm.y + Math.min(54, rm.h * 0.18), lCirc, 'h=110');
    addWire(sw, sp1);
    if (rm.h >= 240) {
      const sp2 = addPt('spot', cx, rm.y + rm.h * 0.72, lCirc, '');
      addWire(sw, sp2);
    }
    addPt('smoke', cx, cy, cCirc, '', 'גלאי');
    if (!/קומה א|קומה ב/.test(rName)) {
      addPt('intercom', x1 + 4, y1 + Math.min(40, rm.h * 0.16), cCirc, 'h=140');
    }
  } else if (/מרפסת|חצר|גינה|גג/.test(rName)) {
    const lCirc = resolveCirc('light', 'wall_light', rName);
    const sCirc = resolveCirc('socket', 'wp_socket', rName);
    const wl = addPt('wall_light', cx, y1 + 4, lCirc, 'h=210');
    const sw = addPt('switch', rm.x + rm.w * 0.22, y1 + 4, lCirc, 'h=110');
    addWire(sw, wl);
    addPt('wp_socket', rm.x + rm.w * 0.78, y1 + 4, sCirc, 'h=40', 'IP55');
  } else {
    // Bedroom / Mamad / Office / Conference room
    const isOfficeRm = /משרד|ישיבות|עבודה/.test(rName);
    const lCirc = resolveCirc('light', 'light', rName);
    const sCirc = resolveCirc('socket', isOfficeRm ? 'socket2' : 'socket', rName);
    const cCirc = resolveCirc('comm', 'comm', rName);
    const l1 = addPt('light', cx, cy, lCirc, '');
    const sw = addPt('switch_2way', x2 - 4, rm.y + Math.min(44, rm.h * 0.25), lCirc, 'h=110');
    addWire(sw, l1);
    addPt(isOfficeRm ? 'socket2' : 'socket', rm.x + rm.w * 0.32, y1 + 4, sCirc, 'h=30');
    addPt(isOfficeRm ? 'socket2' : 'socket', rm.x + rm.w * 0.68, y2 - 4, sCirc, 'h=30');
    addPt('comm', x1 + 4, rm.y + rm.h * 0.68, cCirc, 'h=30');
    if (cfg.addAc !== false) {
      addPt('ac', rm.x + rm.w * 0.55, y1 + 4, resolveCirc('ac', 'ac', rName), 'h=230');
    }
    if (cfg.addShutter) {
      addPt('shutter', x1 + 4, rm.y + rm.h * 0.28, resolveCirc('shutter', 'shutter', rName), 'h=110');
    }
  }

  return { addedPoints, addedWires };
}

function autoPopulateFloorPoints(fp, opts) {
  if (!fp || !Array.isArray(fp.rooms) || fp.rooms.length === 0) {
    return { roomsPopulated: 0, pointsAdded: 0, wiresAdded: 0 };
  }
  const cfg = opts || {};
  let roomsPopulated = 0;
  let pointsAdded = 0;
  let wiresAdded = 0;
  let boilerPlaced = fp.points.some(p => p.symbol === 'boiler');
  fp.rooms.forEach(rm => {
    const hasAny = !cfg.force && fp.points.some(p => p.x >= rm.x && p.x <= rm.x + rm.w && p.y >= rm.y && p.y <= rm.y + rm.h);
    if (hasAny) return;
    const wantBoiler = !boilerPlaced && /אמבט|מקלח/.test(rm.name || '');
    const res = autoPopulateRoomPoints(fp, rm, { ...cfg, addBoiler: wantBoiler });
    if (wantBoiler) boilerPlaced = true;
    if (res.addedPoints > 0) {
      roomsPopulated++;
      pointsAdded += res.addedPoints;
      wiresAdded += res.addedWires;
    }
  });
  return { roomsPopulated, pointsAdded, wiresAdded };
}


// =========================================================================
// HOUSE FLOOR PLAN SVG RENDERER (PRO ARCHITECTURAL ELECTRICAL CAD)
// =========================================================================
// Angle convention (for wall-mounted symbols):
//   0 = top wall (projects DOWN +y into room)
//  90 = right wall (projects LEFT -x into room)
// 180 = bottom wall (projects UP -y into room)
// 270 = left wall (projects RIGHT +x into room)
function renderFpSymbol(sym, x, y, col, angle, forLegend) {
  const bg = 'var(--cad-bg)';
  const meta = FP_SYMBOLS.find(s => s.id === sym);
  const isWall = meta ? meta.wall : false;
  const rot = isWall && !forLegend ? (Number(angle) || 0) : 0;
  const yShift = (forLegend && isWall) ? -6 : 0;
  const xform = `translate(${x},${y + yShift})${rot ? ` rotate(${rot})` : ''}`;
  const counterRot = rot ? ` rotate(${-rot})` : '';

  let inner = `<circle cx="0" cy="${isWall ? 6 : 0}" r="14" fill="transparent"/>`;
  switch (sym) {
    case 'socket':
      // Standard Israeli/IEC grounded single socket
      inner += `<line x1="0" y1="0" x2="0" y2="6" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/>`;
      inner += `<line x1="-4.5" y1="3" x2="4.5" y2="3" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      inner += `<path d="M -6.5 12.5 A 6.5 6.5 0 0 1 6.5 12.5" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'socket2':
      // Double grounded socket (twin cups)
      inner += `<line x1="-6" y1="0" x2="6" y2="0" stroke="${col}" stroke-width="1.6"/>`;
      inner += `<line x1="-5.5" y1="0" x2="-5.5" y2="5.5" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<line x1="5.5" y1="0" x2="5.5" y2="5.5" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<line x1="-8.5" y1="2.8" x2="-2.5" y2="2.8" stroke="${col}" stroke-width="1.4"/>`;
      inner += `<line x1="2.5" y1="2.8" x2="8.5" y2="2.8" stroke="${col}" stroke-width="1.4"/>`;
      inner += `<path d="M -10.5 11 A 5 5 0 0 1 -0.5 11" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      inner += `<path d="M 0.5 11 A 5 5 0 0 1 10.5 11" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case 'power':
      // Dedicated 16A power socket (filled half-moon cup)
      inner += `<line x1="0" y1="0" x2="0" y2="6" stroke="${col}" stroke-width="2.1" stroke-linecap="round"/>`;
      inner += `<line x1="-5" y1="3" x2="5" y2="3" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      inner += `<path d="M -7 13 A 7 7 0 0 1 7 13 Z" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
      break;
    case 'wp_socket':
      // Waterproof IP55 socket (closed base + diagonal seal mark)
      inner += `<line x1="0" y1="0" x2="0" y2="5.5" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/>`;
      inner += `<line x1="-4.5" y1="2.8" x2="4.5" y2="2.8" stroke="${col}" stroke-width="1.5"/>`;
      inner += `<path d="M -6.5 12 A 6.5 6.5 0 0 1 6.5 12 Z" fill="${bg}" stroke="${col}" stroke-width="1.9"/>`;
      inner += `<line x1="-4.5" y1="10" x2="4.5" y2="10" stroke="${col}" stroke-width="1.2"/>`;
      inner += `<g transform="translate(0,18)${counterRot}"><text x="0" y="2.5" text-anchor="middle" font-size="6.8" font-weight="800" font-family="monospace" fill="${col}">IP</text></g>`;
      break;
    case 'light':
      // Standard ceiling light fixture (architectural X cross)
      inner += `<line x1="-8" y1="-8" x2="8" y2="8" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
      inner += `<line x1="8" y1="-8" x2="-8" y2="8" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
      inner += `<circle cx="0" cy="0" r="2.3" fill="${bg}" stroke="${col}" stroke-width="1.6"/>`;
      break;
    case 'wall_light':
      // Wall sconce / applique light
      inner += `<line x1="-5" y1="0" x2="5" y2="0" stroke="${col}" stroke-width="1.8"/>`;
      inner += `<line x1="0" y1="0" x2="0" y2="9" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<line x1="-5.5" y1="4.5" x2="5.5" y2="15.5" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/>`;
      inner += `<line x1="5.5" y1="4.5" x2="-5.5" y2="15.5" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/>`;
      break;
    case 'spot':
      // Recessed ceiling spotlight
      inner += `<circle cx="0" cy="0" r="5.5" fill="${bg}" stroke="${col}" stroke-width="1.8"/>`;
      inner += `<circle cx="0" cy="0" r="1.9" fill="${col}"/>`;
      inner += `<line x1="0" y1="-9.5" x2="0" y2="-7" stroke="${col}" stroke-width="1.4" stroke-linecap="round"/>`;
      inner += `<line x1="0" y1="7" x2="0" y2="9.5" stroke="${col}" stroke-width="1.4" stroke-linecap="round"/>`;
      inner += `<line x1="-9.5" y1="0" x2="-7" y2="0" stroke="${col}" stroke-width="1.4" stroke-linecap="round"/>`;
      inner += `<line x1="7" y1="0" x2="9.5" y2="0" stroke="${col}" stroke-width="1.4" stroke-linecap="round"/>`;
      break;
    case 'switch':
      // Single-pole architectural switch (1)
      inner += `<line x1="0" y1="0" x2="0" y2="2" stroke="${col}" stroke-width="1.6"/>`;
      inner += `<circle cx="0" cy="5.5" r="3.6" fill="${bg}" stroke="${col}" stroke-width="1.9"/>`;
      inner += `<line x1="2.6" y1="8.1" x2="9.5" y2="15" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/>`;
      inner += `<line x1="7.5" y1="17" x2="11.5" y2="13" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case 'switch2':
      // Double-gang switch (2)
      inner += `<line x1="0" y1="0" x2="0" y2="2" stroke="${col}" stroke-width="1.6"/>`;
      inner += `<circle cx="0" cy="5.5" r="3.6" fill="${bg}" stroke="${col}" stroke-width="1.9"/>`;
      inner += `<line x1="2.6" y1="8.1" x2="10.5" y2="16" stroke="${col}" stroke-width="1.9" stroke-linecap="round"/>`;
      inner += `<line x1="8.5" y1="18" x2="12.5" y2="14" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`;
      inner += `<line x1="5.8" y1="15.3" x2="9.8" y2="11.3" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`;
      break;
    case 'switch_2way':
      // 2-way changeover switch (6 / מחליף)
      inner += `<line x1="0" y1="0" x2="0" y2="2" stroke="${col}" stroke-width="1.6"/>`;
      inner += `<circle cx="0" cy="5.5" r="3.6" fill="${bg}" stroke="${col}" stroke-width="1.9"/>`;
      inner += `<line x1="2.6" y1="8.1" x2="9" y2="14.5" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      inner += `<line x1="7.2" y1="16.3" x2="10.8" y2="12.7" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`;
      inner += `<line x1="-2.6" y1="8.1" x2="-9" y2="14.5" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      inner += `<line x1="-10.8" y1="12.7" x2="-7.2" y2="16.3" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`;
      break;
    case 'ac':
      // Authentic IEC air conditioning unit (square + 6-point geometric snowflake)
      inner += `<rect x="-8.5" y="0" width="17" height="17" rx="1.4" fill="${bg}" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<g transform="translate(0,8.5)">`;
      inner += `<line x1="0" y1="-5.5" x2="0" y2="5.5" stroke="${col}" stroke-width="1.25" stroke-linecap="round"/>`;
      inner += `<line x1="-4.8" y1="-2.75" x2="4.8" y2="2.75" stroke="${col}" stroke-width="1.25" stroke-linecap="round"/>`;
      inner += `<line x1="4.8" y1="-2.75" x2="-4.8" y2="2.75" stroke="${col}" stroke-width="1.25" stroke-linecap="round"/>`;
      inner += `<path d="M-1.5,-4.2 L0,-2.8 L1.5,-4.2 M-1.5,4.2 L0,2.8 L1.5,4.2 M-4.2,-1.1 L-2.5,-1.4 L-3.1,-3.1 M4.2,1.1 L2.5,1.4 L3.1,3.1 M4.2,-1.1 L2.5,-1.4 L3.1,-3.1 M-4.2,1.1 L-2.5,1.4 L-3.1,3.1" fill="none" stroke="${col}" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round"/>`;
      inner += `</g>`;
      break;
    case 'boiler':
      // Authentic Israeli 2-pole boiler switch with pilot lamp indicator dot
      inner += `<circle cx="-3.5" cy="11.5" r="3.4" fill="${bg}" stroke="${col}" stroke-width="1.8"/>`;
      inner += `<line x1="-1.1" y1="9.1" x2="6.8" y2="1.2" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>`;
      inner += `<line x1="4.5" y1="1.2" x2="8.2" y2="4.9" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      inner += `<line x1="2.2" y1="3.5" x2="5.9" y2="7.2" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      inner += `<circle cx="5.2" cy="12" r="2.1" fill="${col}"/>`;
      break;
    case 'stove':
      // Authentic IEC electric range / cooktop heavy outlet (half-dome on line + 3 prongs)
      inner += `<line x1="-10" y1="5.5" x2="10" y2="5.5" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`;
      inner += `<path d="M -6.5 5.5 A 6.5 6.5 0 0 1 6.5 5.5" fill="none" stroke="${col}" stroke-width="1.8"/>`;
      inner += `<line x1="0" y1="-1" x2="0" y2="-6.5" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      inner += `<line x1="-4.5" y1="0.2" x2="-6.2" y2="-5.2" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      inner += `<line x1="4.5" y1="0.2" x2="6.2" y2="-5.2" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      break;
    case 'ev':
      // Authentic EV charging station pedestal icon with screen, lightning & cable
      inner += `<g transform="translate(0,8.5)${counterRot}">`;
      inner += `<rect x="-5.5" y="-8.5" width="9.5" height="16" rx="1.4" fill="${bg}" stroke="${col}" stroke-width="1.5"/>`;
      inner += `<line x1="-7" y1="7.5" x2="5.5" y2="7.5" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
      inner += `<rect x="-3.5" y="-6.2" width="5.5" height="3.2" rx="0.6" fill="none" stroke="${col}" stroke-width="1"/>`;
      inner += `<polygon points="0,-1.5 -2.2,2.2 -0.3,2.2 -1.2,5.5 2,1.2 0.1,1.2" fill="${col}"/>`;
      inner += `<path d="M 4 -2.5 H 6.2 Q 7.8 -2.5 7.8 -0.8 V 3.5 Q 7.8 5.2 6 5.2 H 4" fill="none" stroke="${col}" stroke-width="1.2" stroke-linecap="round"/>`;
      inner += `</g>`;
      break;
    case 'motor':
      // Electric motor / pump (IEC M circle)
      inner += `<circle cx="0" cy="0" r="9.5" fill="${bg}" stroke="${col}" stroke-width="1.9"/>`;
      inner += `<text x="0" y="3.5" text-anchor="middle" font-size="10.5" font-weight="800" font-family="monospace" fill="${col}">M</text>`;
      break;
    case 'subpanel':
      // Sub-distribution board (DB) half-filled architectural box
      inner += `<rect x="-13" y="0" width="26" height="11" fill="${bg}" stroke="${col}" stroke-width="1.8"/>`;
      inner += `<polygon points="-13,0 13,0 -13,11" fill="${col}"/>`;
      inner += `<g transform="translate(0,17)${counterRot}"><text x="0" y="2.5" text-anchor="middle" font-size="7" font-weight="800" font-family="monospace" fill="${col}">DB</text></g>`;
      break;
    case 'shutter':
      // Electric rolling shutter switch
      inner += `<rect x="-7" y="1" width="14" height="13.5" rx="1.5" fill="${bg}" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<path d="M 0 3.2 L -3.5 6.8 H 3.5 Z M 0 12.2 L -3.5 8.6 H 3.5 Z" fill="${col}"/>`;
      break;
    case 'comm':
      // Telecom / Ethernet / TV architectural triangle
      inner += `<polygon points="0,13.5 -7.5,1 7.5,1" fill="${bg}" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"/>`;
      inner += `<polygon points="0,13.5 0,1 7.5,1" fill="${col}" fill-opacity="0.45"/>`;
      break;
    case 'emergency':
      // Emergency exit / backup luminaire (half-filled architectural rectangle)
      inner += `<rect x="-11" y="1" width="22" height="10" rx="1.2" fill="${bg}" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<rect x="-11" y="1" width="11" height="10" fill="${col}" fill-opacity="0.65"/>`;
      inner += `<g transform="translate(5.5,6)${counterRot}"><text x="0" y="2.6" text-anchor="middle" font-size="7.2" font-weight="800" font-family="monospace" fill="${col}">E</text></g>`;
      break;
    case 'smoke':
      // Authentic smoke detector (S in circle + curved upper detection arc)
      inner += `<circle cx="0" cy="1" r="6.8" fill="${bg}" stroke="${col}" stroke-width="1.6"/>`;
      inner += `<text x="0" y="3.8" text-anchor="middle" font-size="8" font-weight="800" font-family="monospace" fill="${col}">S</text>`;
      inner += `<path d="M -9.2 1 A 9.2 9.2 0 0 1 9.2 1" fill="none" stroke="${col}" stroke-width="1.4" stroke-linecap="round"/>`;
      break;
    case 'intercom':
      // Authentic IEC doorbell / intercom chime dome with clapper
      inner += `<path d="M -8 10 A 8 8 0 0 1 8 10 Z" fill="${bg}" stroke="${col}" stroke-width="1.7" stroke-linejoin="round"/>`;
      inner += `<line x1="0" y1="10" x2="0" y2="12.5" stroke="${col}" stroke-width="1.5"/>`;
      inner += `<circle cx="0" cy="13.8" r="1.7" fill="${col}"/>`;
      break;
    case 'junction':
      // Authentic IEC junction box (JB): solid center dot with 4 crosshair stubs
      inner += `<line x1="-9.5" y1="0" x2="9.5" y2="0" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
      inner += `<line x1="0" y1="-9.5" x2="0" y2="9.5" stroke="${col}" stroke-width="1.5" stroke-linecap="round"/>`;
      inner += `<circle cx="0" cy="0" r="3.4" fill="${col}"/>`;
      break;
    case 'camera':
      // CCTV security camera body + lens cone facing into room
      inner += `<rect x="-6.5" y="1" width="13" height="8" rx="1.5" fill="${bg}" stroke="${col}" stroke-width="1.7"/>`;
      inner += `<polygon points="-3.5,9 3.5,9 6,14.5 -6,14.5" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="1.3"/>`;
      inner += `<circle cx="0" cy="5" r="1.8" fill="${col}"/>`;
      break;
    case 'wifi':
      // Ceiling Wi-Fi Access Point (AP) concentric signal arcs
      inner += `<circle cx="0" cy="0" r="9.5" fill="${bg}" stroke="${col}" stroke-width="1.3" stroke-dasharray="2.5,2"/>`;
      inner += `<circle cx="0" cy="4.5" r="1.8" fill="${col}"/>`;
      inner += `<path d="M -3.5 1.8 A 4.8 4.8 0 0 1 3.5 1.8" fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      inner += `<path d="M -6.2 -1.2 A 8.5 8.5 0 0 1 6.2 -1.2" fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>`;
      break;
    case 'net_rack':
      // Structured cabling / Network Rack (NR) cabinet box
      inner += `<rect x="-11" y="1" width="22" height="11" rx="1.5" fill="${bg}" stroke="${col}" stroke-width="1.8"/>`;
      inner += `<line x1="-8" y1="4.5" x2="8" y2="4.5" stroke="${col}" stroke-width="1.2"/>`;
      inner += `<line x1="-8" y1="8.5" x2="8" y2="8.5" stroke="${col}" stroke-width="1.2"/>`;
      inner += `<circle cx="-6" cy="4.5" r="1" fill="${col}"/>`;
      inner += `<circle cx="-6" cy="8.5" r="1" fill="${col}"/>`;
      break;
    default:
      inner += `<circle cx="0" cy="0" r="4.5" fill="${col}"/>`;
  }
  return `<g transform="${xform}">${inner}</g>`;
}

function renderFpFurniture(f, isSel) {
  const w = Number(f.w) || 60;
  const h = Number(f.h) || 40;
  const cx = f.x + w / 2;
  const cy = f.y + h / 2;
  const rot = Number(f.rot) || 0;
  const stroke = isSel ? 'var(--cad-sel)' : 'var(--cad-muted)';
  const sw = isSel ? '1.6' : '1.05';
  const op = isSel ? '0.9' : '0.52';

  const furnLocked = Boolean(ui.fpLocks && ui.fpLocks.furniture);
  let g = `<g data-fp-kind="furn" data-fp-id="${esc(f.id)}" transform="translate(${cx},${cy}) rotate(${rot}) translate(${-w / 2},${-h / 2})" opacity="${op}" style="cursor:${(ui.fpTool === 'select' && !furnLocked) ? 'move' : 'inherit'};">`;
  g += `<rect x="0" y="0" width="${w}" height="${h}" rx="2" fill="var(--cad-bg)" fill-opacity="0.65" stroke="${stroke}" stroke-width="${sw}"/>`;

  if (f.type === 'kitchen') {
    // Countertop + sink basin + 4-burner outline
    g += `<rect x="${w * 0.14}" y="${h * 0.18}" width="${w * 0.24}" height="${h * 0.64}" rx="3" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<circle cx="${w * 0.26}" cy="${h * 0.45}" r="2.2" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<rect x="${w * 0.64}" y="${h * 0.16}" width="${w * 0.24}" height="${h * 0.68}" rx="2" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<circle cx="${w * 0.71}" cy="${h * 0.36}" r="2.6" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<circle cx="${w * 0.81}" cy="${h * 0.36}" r="2.6" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<circle cx="${w * 0.71}" cy="${h * 0.64}" r="2.6" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<circle cx="${w * 0.81}" cy="${h * 0.64}" r="2.6" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
  } else if (f.type === 'sofa') {
    // Backrest + armrests + 3 seat cushions
    g += `<rect x="0" y="0" width="${w}" height="${h * 0.28}" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<rect x="0" y="0" width="${w * 0.1}" height="${h}" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<rect x="${w * 0.9}" y="0" width="${w * 0.1}" height="${h}" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<line x1="${w * 0.37}" y1="${h * 0.28}" x2="${w * 0.37}" y2="${h}" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<line x1="${w * 0.63}" y1="${h * 0.28}" x2="${w * 0.63}" y2="${h}" stroke="${stroke}" stroke-width="0.8"/>`;
  } else if (f.type === 'table') {
    // Dining table with 4 subtle chair arcs
    g += `<rect x="${w * 0.16}" y="-7" width="${w * 0.24}" height="6" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<rect x="${w * 0.6}" y="-7" width="${w * 0.24}" height="6" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<rect x="${w * 0.16}" y="${h + 1}" width="${w * 0.24}" height="6" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    g += `<rect x="${w * 0.6}" y="${h + 1}" width="${w * 0.24}" height="6" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
  } else if (f.type === 'bed') {
    // Double bed with headboard, 2 pillows, duvet fold line
    g += `<rect x="0" y="0" width="${w}" height="6" fill="${stroke}" fill-opacity="0.25"/>`;
    g += `<rect x="${w * 0.08}" y="10" width="${w * 0.38}" height="16" rx="3" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<rect x="${w * 0.54}" y="10" width="${w * 0.38}" height="16" rx="3" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<line x1="0" y1="34" x2="${w}" y2="34" stroke="${stroke}" stroke-width="0.9"/>`;
  } else if (f.type === 'wardrobe') {
    // Architectural closet with diagonal X lines
    g += `<line x1="0" y1="0" x2="${w}" y2="${h}" stroke="${stroke}" stroke-width="0.75" stroke-dasharray="4,3"/>`;
    g += `<line x1="${w}" y1="0" x2="0" y2="${h}" stroke="${stroke}" stroke-width="0.75" stroke-dasharray="4,3"/>`;
    g += `<line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${h}" stroke="${stroke}" stroke-width="0.85"/>`;
  } else if (f.type === 'toilet') {
    // Tank + rounded bowl
    g += `<rect x="2" y="2" width="${w - 4}" height="9" rx="1.5" fill="none" stroke="${stroke}" stroke-width="0.9"/>`;
    g += `<ellipse cx="${w / 2}" cy="${h * 0.64}" rx="${w * 0.38}" ry="${h * 0.31}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
  } else if (f.type === 'shower') {
    // Shower tray with diagonal drain X & center drain circle
    g += `<line x1="3" y1="3" x2="${w - 3}" y2="${h - 3}" stroke="${stroke}" stroke-width="0.75"/>`;
    g += `<line x1="${w - 3}" y1="3" x2="3" y2="${h - 3}" stroke="${stroke}" stroke-width="0.75"/>`;
    g += `<circle cx="${w / 2}" cy="${h / 2}" r="3.5" fill="var(--cad-bg)" stroke="${stroke}" stroke-width="0.9"/>`;
  }

  if (isSel) {
    g += `<rect x="-3" y="-3" width="${w + 6}" height="${h + 6}" rx="3" fill="none" stroke="var(--cad-sel)" stroke-width="1.5" stroke-dasharray="4,2"/>`;
  }
  g += `</g>`;
  return g;
}

function generateFloorPlanSVG(forExport, wallDraft, floorOverride, floorIdxOverride) {
  const fp = floorOverride || ensureFloorPlan();
  const flIdx = (typeof floorIdxOverride === 'number') ? floorIdxOverride : (state.activeFloorIdx || 0);
  const pxM = fpPxPerM(fp);
  const fpCheckFlags = !forExport ? analyzeFloorPlanChecks().flaggedPointIds : new Map();
  const vpEl = !forExport ? document.getElementById('fp-viewport') : null;
  const frameBottomPad = 14;
  let W = FP_W;
  let H = FP_H;
  if (!forExport) {
    if (vpEl && vpEl.clientWidth > 120 && vpEl.clientHeight > 120) {
      const vpAspect = vpEl.clientWidth / vpEl.clientHeight;
      if (W / H > vpAspect) {
        H = Math.ceil(W / vpAspect);
      } else if (W / H < vpAspect) {
        W = Math.ceil(H * vpAspect);
      }
    }
    lastFpSvgW = W;
    lastFpSvgH = H;
  } else {
    const a4Aspect = 287 / 197;
    if (W / H > a4Aspect) H = Math.ceil(W / a4Aspect);
    else if (W / H < a4Aspect) W = Math.ceil(H * a4Aspect);
  }
  const legX = 24;
  const legY = 24;
  const legW = FP_LEGEND_W;
  const legH = H - 24 - (frameBottomPad + 10);
  const planLeft = FP_PLAN_LEFT;
  const planTop = FP_PLAN_TOP;
  const planW = W - planLeft - 24;
  const planH = legH;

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
    return `<text x="${x}" y="${y}" direction="rtl" unicode-bidi="embed" text-anchor="${anchor}" ${attrs}>${content}</text>`;
  }
  function svgTextLtr(x, y, side, attrs, content) {
    const anchor = side === 'right-of' ? 'start' : (side === 'left-of' ? 'end' : 'middle');
    return `<text x="${x}" y="${y}" direction="ltr" unicode-bidi="embed" text-anchor="${anchor}" ${attrs}>${content}</text>`;
  }

  // Map circuits to number + color + amps + point count
  const circMeta = new Map();
  const ptCountsByCirc = new Map();
  fp.points.forEach(p => {
    if (p.circuitId) ptCountsByCirc.set(p.circuitId, (ptCountsByCirc.get(p.circuitId) || 0) + 1);
  });
  state.circuits.forEach((c, idx) => {
    const cIs3P = isThreePhasePoles(c.poles);
    const ph = cIs3P ? '3~' : (state.meta.systemType === '3P' ? c.phase : 'L1');
    circMeta.set(c.id, {
      num: idx + 1,
      name: c.name,
      amps: c.amps,
      poles: c.poles,
      color: phaseColorVar(ph, cIs3P),
      count: ptCountsByCirc.get(c.id) || 0
    });
  });

  const gridMinor = Math.max(12, Math.round(pxM / 2));
  const gridMajor = gridMinor * 2;
  let svg = `<svg id="fp-svg-root" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block; direction:ltr; background:var(--cad-bg);">`;
  svg += exportStyle;
  svg += `<defs>
    <pattern id="fp-grid-minor" width="${gridMinor}" height="${gridMinor}" patternUnits="userSpaceOnUse">
      <path d="M ${gridMinor} 0 L 0 0 0 ${gridMinor}" fill="none" stroke="var(--cad-grid)" stroke-width="0.55"/>
    </pattern>
    <pattern id="fp-grid-major" width="${gridMajor}" height="${gridMajor}" patternUnits="userSpaceOnUse">
      <rect width="${gridMajor}" height="${gridMajor}" fill="url(#fp-grid-minor)"/>
      <path d="M ${gridMajor} 0 L 0 0 0 ${gridMajor}" fill="none" stroke="var(--cad-grid)" stroke-width="1.05"/>
    </pattern>
    <pattern id="fp-wet-tiles" width="12" height="12" patternUnits="userSpaceOnUse">
      <path d="M 12 0 L 0 0 0 12" fill="none" stroke="var(--cad-muted)" stroke-width="0.45" opacity="0.32"/>
    </pattern>
    <pattern id="fp-wall-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="#273244"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#94a3b8" stroke-opacity="0.35" stroke-width="1.2"/>
    </pattern>
    <pattern id="fp-mamad-hatch" width="7" height="7" patternUnits="userSpaceOnUse">
      <rect width="7" height="7" fill="#1e293b"/>
      <path d="M 0 7 L 7 0 M -1 1 L 1 -1 M 6 8 L 8 6" stroke="#cbd5e1" stroke-opacity="0.45" stroke-width="1.1"/>
      <path d="M 0 0 L 7 7 M -1 6 L 1 8 M 6 -1 L 8 1" stroke="#cbd5e1" stroke-opacity="0.28" stroke-width="0.9"/>
    </pattern>
    <clipPath id="fp-plan-clip"><rect x="${planLeft}" y="${planTop}" width="${planW}" height="${planH}"/></clipPath>
  </defs>`;

  // Outer CAD sheet border
  svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="var(--cad-bg)"/>`;
  svg += `<rect x="14" y="14" width="${W - 28}" height="${H - 14 - frameBottomPad}" fill="none" stroke="var(--cad-border)" stroke-width="1.9"/>`;
  svg += `<rect x="18" y="18" width="${W - 36}" height="${H - 18 - frameBottomPad - 4}" fill="none" stroke="var(--cad-border)" stroke-width="0.6"/>`;

  // Main drawing frame
  svg += `<rect x="${planLeft}" y="${planTop}" width="${planW}" height="${planH}" fill="url(#fp-grid-major)" stroke="var(--cad-border)" stroke-width="1.2"/>`;

  svg += `<g clip-path="url(#fp-plan-clip)">`;

  // Optional uploaded background image (architect plan / photo)
  if (fp.bgImage) {
    svg += `<image x="${planLeft}" y="${planTop}" width="${planW}" height="${planH}" preserveAspectRatio="xMidYMid meet" opacity="${fp.bgOpacity}" href="${esc(fp.bgImage)}" xlink:href="${esc(fp.bgImage)}" style="pointer-events:none;"/>`;
  }

  // Empty hint when no rooms, walls, bgImage, or points
  if (!forExport && fp.rooms.length === 0 && fp.walls.length === 0 && !fp.bgImage && fp.points.length === 0) {
    const cx = planLeft + planW / 2;
    const cy = planTop + planH / 2;
    svg += `<rect x="${cx - 265}" y="${cy - 60}" width="530" height="120" rx="10" fill="var(--cad-bg)" fill-opacity="0.94" stroke="var(--cad-border)" stroke-width="1.2" stroke-dasharray="6,4"/>`;
    svg += svgTextHe(cx, cy - 18, 'center', 'font-size="15" font-weight="700" fill="var(--cad-ink)"', 'תכנית חשמל אדריכלית תקנית');
    svg += svgTextHe(cx, cy + 8, 'center', 'font-size="12" fill="var(--cad-muted)"', 'בחר "תבנית דירה..." בתפריט הכלים להתחלה מיידית, או לחץ "+ הוסף חדר" לבנייה חופשית');
    svg += svgTextHe(cx, cy + 30, 'center', 'font-size="11.5" fill="var(--cad-muted)"', 'נקודות החשמל נצמדות ומסתובבות אוטומטית על הקירות • חבר מפסקים למנורות עם "פיקוד"');
  }

  // 1. Rooms (connected components for automatic overlap wall removal!)
  const roomVisited = new Array(fp.rooms.length).fill(false);
  const roomComponents = [];
  for (let i = 0; i < fp.rooms.length; i++) {
    if (roomVisited[i]) continue;
    const comp = [];
    const q = [i];
    roomVisited[i] = true;
    while (q.length) {
      const cur = q.shift();
      comp.push(fp.rooms[cur]);
      for (let j = 0; j < fp.rooms.length; j++) {
        if (!roomVisited[j] && roomsStrictlyOverlap(fp.rooms[cur], fp.rooms[j])) {
          roomVisited[j] = true;
          q.push(j);
        }
      }
    }
    roomComponents.push(comp);
  }

  const locks = ui.fpLocks || {};
  const vis = ui.fpVis || { furniture: true, wires: true, annotations: true };
  const spotId = !forExport ? (ui.fpSpotlightCircId || '') : '';
  const structLocked = Boolean(locks.structure);
  const furnLocked = Boolean(locks.furniture);
  const elecLocked = Boolean(locks.electrical);
  const annLocked = Boolean(locks.annotations);

  // 1a. Room floor fills (including subtle architectural tile hatch for wet rooms)
  fp.rooms.forEach(r => {
    const isSel = !forExport && ui.selection.kind === 'fp-room' && ui.selection.id === r.id;
    const wet = isWetRoom(r);
    svg += `<g class="fp-draggable" data-fp-kind="room" data-fp-id="${esc(r.id)}" style="cursor:${(ui.fpTool === 'select' && !structLocked) ? 'move' : 'inherit'};">`;
    svg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${wet ? 'var(--cad-rcd-bg)' : 'var(--cad-bg)'}" fill-opacity="${fp.bgImage ? '0.32' : (wet ? '0.55' : '0.92')}" stroke="${isSel ? 'var(--cad-sel)' : 'none'}" stroke-width="${isSel ? '2' : '0'}" stroke-dasharray="${isSel ? '5,3' : ''}"/>`;
    if (wet) {
      svg += `<rect x="${r.x + 4}" y="${r.y + 4}" width="${Math.max(0, r.w - 8)}" height="${Math.max(0, r.h - 8)}" fill="url(#fp-wet-tiles)" style="pointer-events:none;"/>`;
    }
    svg += `</g>`;
  });

  const isMultiSel = (kind, id) => !forExport && Array.isArray(ui.fpMultiSel) && ui.fpMultiSel.some(m => m.kind === kind && m.id === id);

  // 1b. Architectural Furniture Outlines (respects layer visibility & lock)
  if (vis.furniture !== false) {
    fp.furniture.forEach(f => {
      const isSel = (!forExport && ui.selection.kind === 'fp-furn' && ui.selection.id === f.id) || isMultiSel('furn', f.id);
      svg += renderFpFurniture(f, isSel);
    });
  }

  // 1c. Architectural Hatched Room Walls (8px blockwork / 11px reinforced concrete ממ"ד) with automatic interior overlap wall removal
  const isMamadRoom = (r) => /ממ["״']?ד|מקלט|מרחב מוגן/i.test(String((r && r.name) || ''));
  const wallThick = 8;
  const wallHalf = wallThick / 2;
  const renderRoomWallStroke = (r, isSel) => {
    const mamad = isMamadRoom(r);
    const sw = isSel ? (mamad ? 11.5 : 8.5) : (mamad ? 11 : wallThick);
    const outerCol = isSel ? 'var(--cad-sel)' : 'var(--cad-border)';
    const hatchUrl = mamad ? 'url(#fp-mamad-hatch)' : 'url(#fp-wall-hatch)';
    return (
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="${outerCol}" stroke-width="${sw}" stroke-linejoin="miter"/>` +
      (!isSel ? `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="${hatchUrl}" stroke-width="${Math.max(4, sw - 2.2)}" stroke-linejoin="miter"/>` : '')
    );
  };
  roomComponents.forEach((comp, cIdx) => {
    if (comp.length === 1) {
      const r = comp[0];
      const isSel = (!forExport && ui.selection.kind === 'fp-room' && ui.selection.id === r.id) || isMultiSel('room', r.id);
      svg += `<g style="pointer-events:none;">${renderRoomWallStroke(r, isSel)}</g>`;
    } else {
      const maskId = `fp-room-merge-${cIdx}`;
      svg += `<defs><mask id="${maskId}">`;
      svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="white"/>`;
      comp.forEach(r => {
        svg += `<rect x="${r.x + wallHalf}" y="${r.y + wallHalf}" width="${Math.max(0, r.w - wallThick)}" height="${Math.max(0, r.h - wallThick)}" fill="black"/>`;
      });
      svg += `</mask></defs>`;
      svg += `<g mask="url(#${maskId})" style="pointer-events:none;">`;
      comp.forEach(r => {
        const isSel = (!forExport && ui.selection.kind === 'fp-room' && ui.selection.id === r.id) || isMultiSel('room', r.id);
        svg += renderRoomWallStroke(r, isSel);
      });
      svg += `</g>`;
    }
  });

  // 1d. Automatic Architectural Exterior Dimension Lines (45° tick slashes + exact meters)
  if (fp.showDims !== false && fp.rooms.length > 0) {
    const ptInAnyRoom = (px, py) => fp.rooms.some(rm => px > rm.x + 1 && px < rm.x + rm.w - 1 && py > rm.y + 1 && py < rm.y + rm.h - 1);
    const dimCol = 'var(--cad-muted)';
    const drawHDim = (x1, x2, wallY, side) => {
      const dy = side * 20;
      const y = wallY + dy;
      const lenM = ((x2 - x1) / pxM).toFixed(2);
      const mx = (x1 + x2) / 2;
      svg += `<g opacity="0.85" style="pointer-events:none;">`;
      svg += `<line x1="${x1}" y1="${wallY + side * 6}" x2="${x1}" y2="${y + side * 5}" stroke="${dimCol}" stroke-width="0.7"/>`;
      svg += `<line x1="${x2}" y1="${wallY + side * 6}" x2="${x2}" y2="${y + side * 5}" stroke="${dimCol}" stroke-width="0.7"/>`;
      svg += `<line x1="${x1 - 4}" y1="${y}" x2="${x2 + 4}" y2="${y}" stroke="${dimCol}" stroke-width="0.85"/>`;
      svg += `<line x1="${x1 - 3.5}" y1="${y + 3.5}" x2="${x1 + 3.5}" y2="${y - 3.5}" stroke="${dimCol}" stroke-width="1.35"/>`;
      svg += `<line x1="${x2 - 3.5}" y1="${y + 3.5}" x2="${x2 + 3.5}" y2="${y - 3.5}" stroke="${dimCol}" stroke-width="1.35"/>`;
      svg += `<rect x="${mx - 18}" y="${y - 7}" width="36" height="13" rx="2" fill="var(--cad-bg)" fill-opacity="0.92"/>`;
      svg += svgTextLtr(mx, y + 3, 'center', `font-size="9.5" font-family="monospace" font-weight="600" fill="${dimCol}"`, lenM);
      svg += `</g>`;
    };
    const drawVDim = (y1, y2, wallX, side) => {
      const dx = side * 20;
      const x = wallX + dx;
      const lenM = ((y2 - y1) / pxM).toFixed(2);
      const my = (y1 + y2) / 2;
      svg += `<g opacity="0.85" style="pointer-events:none;">`;
      svg += `<line x1="${wallX + side * 6}" y1="${y1}" x2="${x + side * 5}" y2="${y1}" stroke="${dimCol}" stroke-width="0.7"/>`;
      svg += `<line x1="${wallX + side * 6}" y1="${y2}" x2="${x + side * 5}" y2="${y2}" stroke="${dimCol}" stroke-width="0.7"/>`;
      svg += `<line x1="${x}" y1="${y1 - 4}" x2="${x}" y2="${y2 + 4}" stroke="${dimCol}" stroke-width="0.85"/>`;
      svg += `<line x1="${x - 3.5}" y1="${y1 + 3.5}" x2="${x + 3.5}" y2="${y1 - 3.5}" stroke="${dimCol}" stroke-width="1.35"/>`;
      svg += `<line x1="${x - 3.5}" y1="${y2 + 3.5}" x2="${x + 3.5}" y2="${y2 - 3.5}" stroke="${dimCol}" stroke-width="1.35"/>`;
      svg += `<g transform="translate(${x},${my}) rotate(-90)">`;
      svg += `<rect x="-18" y="-7" width="36" height="13" rx="2" fill="var(--cad-bg)" fill-opacity="0.92"/>`;
      svg += `<text x="0" y="3" text-anchor="middle" font-size="9.5" font-family="monospace" font-weight="600" fill="${dimCol}">${lenM}</text>`;
      svg += `</g></g>`;
    };

    fp.rooms.forEach(r => {
      if (!ptInAnyRoom(r.x + r.w / 2, r.y - 14)) drawHDim(r.x, r.x + r.w, r.y, -1);
      if (!ptInAnyRoom(r.x + r.w / 2, r.y + r.h + 14)) drawHDim(r.x, r.x + r.w, r.y + r.h, 1);
      if (!ptInAnyRoom(r.x - 14, r.y + r.h / 2)) drawVDim(r.y, r.y + r.h, r.x, -1);
      if (!ptInAnyRoom(r.x + r.w + 14, r.y + r.h / 2)) drawVDim(r.y, r.y + r.h, r.x + r.w, 1);
    });
  }

  // 1e. Room labels (name + area in m²) with crisp translucent paper halo + resize handles
  fp.rooms.forEach(r => {
    const isSel = (!forExport && ui.selection.kind === 'fp-room' && ui.selection.id === r.id) || isMultiSel('room', r.id);
    const areaM2 = ((r.w / pxM) * (r.h / pxM)).toFixed(1);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const rName = String(r.name || 'חדר');
    const haloW = Math.min(Math.max(54, rName.length * 7.8 + 18), Math.max(54, r.w - 16));
    svg += `<rect x="${cx - haloW / 2}" y="${cy - 17}" width="${haloW}" height="34" rx="4" fill="var(--cad-bg)" fill-opacity="0.86" style="pointer-events:none;"/>`;
    svg += svgTextHe(cx, cy - 2, 'center', 'font-size="12.8" font-weight="700" fill="var(--cad-ink)" style="pointer-events:none;"', esc(rName));
    svg += svgTextHe(cx, cy + 12.5, 'center', 'font-size="9.8" fill="var(--cad-muted)" style="pointer-events:none;"', `${areaM2} מ"ר`);
    if (!forExport && ui.fpTool === 'select' && !structLocked) {
      svg += `<rect class="fp-resize-handle" data-fp-resize="${esc(r.id)}" x="${r.x + r.w - 11}" y="${r.y + r.h - 11}" width="11" height="11" rx="2" fill="${isSel ? 'var(--cad-sel)' : 'var(--cad-muted)'}" fill-opacity="0.75"/>`;
    }
  });

  // 2. Custom Interior Walls
  fp.walls.forEach(w => {
    const isSel = !forExport && ui.selection.kind === 'fp-wall' && ui.selection.id === w.id;
    svg += `<g data-fp-kind="wall" data-fp-id="${esc(w.id)}" style="cursor:${(ui.fpTool === 'select' && !structLocked) ? 'pointer' : 'inherit'};">`;
    svg += `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke="transparent" stroke-width="14"/>`;
    svg += `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke="${isSel ? 'var(--cad-sel)' : 'var(--cad-border)'}" stroke-width="${isSel ? '6.5' : '5.5'}" stroke-linecap="square"/>`;
    svg += `</g>`;
  });

  // Live wall / measure / calibration / corner-distance guide / smart-guides / OSNAP / box-select preview
  if (wallDraft && !forExport) {
    // Smart Alignment Guides & Wall Midpoint OSNAP
    if (Array.isArray(wallDraft.guides) && wallDraft.guides.length > 0) {
      wallDraft.guides.forEach(g => {
        if (g.type === 'line') {
          svg += `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="${g.color || '#06b6d4'}" stroke-width="1.2" stroke-dasharray="4,3" opacity="0.88" style="pointer-events:none;"/>`;
        } else if (g.type === 'midpoint') {
          svg += `<polygon points="${g.x},${g.y - 6} ${g.x - 5.5},${g.y + 4.5} ${g.x + 5.5},${g.y + 4.5}" fill="none" stroke="#10b981" stroke-width="1.8" style="pointer-events:none;"/>`;
        }
      });
    }
    // OSNAP Endpoint green square marker
    if (wallDraft.snapPt) {
      svg += `<rect x="${wallDraft.snapPt.x - 4.5}" y="${wallDraft.snapPt.y - 4.5}" width="9" height="9" fill="none" stroke="#10b981" stroke-width="2" style="pointer-events:none;"/>`;
    }
    if (wallDraft.type === 'drag-guide' && wallDraft.wallSeg) {
      const ws = wallDraft.wallSeg;
      const gCol = 'var(--cad-sel)';
      if (ws.orient === 'h') {
        const gy = ws.wallCoord + (ws.offset > 0 ? 18 : -18);
        const d1 = Math.max(0, wallDraft.x - ws.start);
        const d2 = Math.max(0, ws.end - wallDraft.x);
        svg += `<g style="pointer-events:none;">`;
        svg += `<line x1="${ws.start}" y1="${gy}" x2="${ws.end}" y2="${gy}" stroke="${gCol}" stroke-width="1.3" stroke-dasharray="4,2"/>`;
        svg += `<line x1="${ws.start}" y1="${gy - 5}" x2="${ws.start}" y2="${gy + 5}" stroke="${gCol}" stroke-width="1.5"/>`;
        svg += `<line x1="${wallDraft.x}" y1="${gy - 5}" x2="${wallDraft.x}" y2="${gy + 5}" stroke="${gCol}" stroke-width="1.5"/>`;
        svg += `<line x1="${ws.end}" y1="${gy - 5}" x2="${ws.end}" y2="${gy + 5}" stroke="${gCol}" stroke-width="1.5"/>`;
        if (d1 >= 18) {
          const m1x = (ws.start + wallDraft.x) / 2;
          svg += `<rect x="${m1x - 20}" y="${gy - 8}" width="40" height="14" rx="3" fill="var(--cad-bg)" stroke="${gCol}" stroke-width="1"/>`;
          svg += svgTextLtr(m1x, gy + 2, 'center', `font-size="9" font-family="monospace" font-weight="700" fill="${gCol}"`, `${(d1 / pxM).toFixed(2)}m`);
        }
        if (d2 >= 18) {
          const m2x = (wallDraft.x + ws.end) / 2;
          svg += `<rect x="${m2x - 20}" y="${gy - 8}" width="40" height="14" rx="3" fill="var(--cad-bg)" stroke="${gCol}" stroke-width="1"/>`;
          svg += svgTextLtr(m2x, gy + 2, 'center', `font-size="9" font-family="monospace" font-weight="700" fill="${gCol}"`, `${(d2 / pxM).toFixed(2)}m`);
        }
        svg += `</g>`;
      } else {
        const gx = ws.wallCoord + (ws.offset > 0 ? 18 : -18);
        const d1 = Math.max(0, wallDraft.y - ws.start);
        const d2 = Math.max(0, ws.end - wallDraft.y);
        svg += `<g style="pointer-events:none;">`;
        svg += `<line x1="${gx}" y1="${ws.start}" x2="${gx}" y2="${ws.end}" stroke="${gCol}" stroke-width="1.3" stroke-dasharray="4,2"/>`;
        svg += `<line x1="${gx - 5}" y1="${ws.start}" x2="${gx + 5}" y2="${ws.start}" stroke="${gCol}" stroke-width="1.5"/>`;
        svg += `<line x1="${gx - 5}" y1="${wallDraft.y}" x2="${gx + 5}" y2="${wallDraft.y}" stroke="${gCol}" stroke-width="1.5"/>`;
        svg += `<line x1="${gx - 5}" y1="${ws.end}" x2="${gx + 5}" y2="${ws.end}" stroke="${gCol}" stroke-width="1.5"/>`;
        if (d1 >= 18) {
          const m1y = (ws.start + wallDraft.y) / 2;
          svg += `<rect x="${gx - 20}" y="${m1y - 7}" width="40" height="14" rx="3" fill="var(--cad-bg)" stroke="${gCol}" stroke-width="1"/>`;
          svg += svgTextLtr(gx, m1y + 3, 'center', `font-size="9" font-family="monospace" font-weight="700" fill="${gCol}"`, `${(d1 / pxM).toFixed(2)}m`);
        }
        if (d2 >= 18) {
          const m2y = (wallDraft.y + ws.end) / 2;
          svg += `<rect x="${gx - 20}" y="${m2y - 7}" width="40" height="14" rx="3" fill="var(--cad-bg)" stroke="${gCol}" stroke-width="1"/>`;
          svg += svgTextLtr(gx, m2y + 3, 'center', `font-size="9" font-family="monospace" font-weight="700" fill="${gCol}"`, `${(d2 / pxM).toFixed(2)}m`);
        }
        svg += `</g>`;
      }
    } else if (wallDraft.type === 'draw-measure' || wallDraft.type === 'draw-calibrate') {
      const dPx = Math.hypot(wallDraft.x2 - wallDraft.x1, wallDraft.y2 - wallDraft.y1);
      const mx = (wallDraft.x1 + wallDraft.x2) / 2;
      const my = (wallDraft.y1 + wallDraft.y2) / 2;
      const col = wallDraft.type === 'draw-calibrate' ? 'var(--cad-warn)' : 'var(--cad-sel)';
      const lbl = wallDraft.type === 'draw-calibrate' ? `${Math.round(dPx)}px` : `${(dPx / pxM).toFixed(2)}m`;
      svg += `<line x1="${wallDraft.x1}" y1="${wallDraft.y1}" x2="${wallDraft.x2}" y2="${wallDraft.y2}" stroke="${col}" stroke-width="2" stroke-dasharray="5,3"/>`;
      svg += `<circle cx="${wallDraft.x1}" cy="${wallDraft.y1}" r="3.5" fill="${col}"/>`;
      svg += `<circle cx="${wallDraft.x2}" cy="${wallDraft.y2}" r="3.5" fill="${col}"/>`;
      svg += `<rect x="${mx - 26}" y="${my - 10}" width="52" height="17" rx="4" fill="var(--cad-bg)" stroke="${col}" stroke-width="1.2"/>`;
      svg += svgTextLtr(mx, my + 2, 'center', `font-size="10" font-family="monospace" font-weight="700" fill="${col}"`, lbl);
    } else if (wallDraft.type === 'draw-wall') {
      const dPx = Math.hypot(wallDraft.x2 - wallDraft.x1, wallDraft.y2 - wallDraft.y1);
      const mx = (wallDraft.x1 + wallDraft.x2) / 2, my = (wallDraft.y1 + wallDraft.y2) / 2;
      svg += `<line x1="${wallDraft.x1}" y1="${wallDraft.y1}" x2="${wallDraft.x2}" y2="${wallDraft.y2}" stroke="var(--cad-sel)" stroke-width="5" stroke-dasharray="6,4" stroke-linecap="square"/>`;
      if (dPx >= 15) {
        svg += `<rect x="${mx - 24}" y="${my - 10}" width="48" height="16" rx="3" fill="var(--cad-bg)" stroke="var(--cad-sel)" stroke-width="1"/>`;
        svg += svgTextLtr(mx, my + 2, 'center', 'font-size="9.5" font-family="monospace" font-weight="700" fill="var(--cad-sel)"', `${(dPx / pxM).toFixed(2)}m`);
      }
    } else if (wallDraft.type === 'box-select') {
      const bx = Math.min(wallDraft.x1, wallDraft.x2);
      const by = Math.min(wallDraft.y1, wallDraft.y2);
      const bw = Math.abs(wallDraft.x2 - wallDraft.x1);
      const bh = Math.abs(wallDraft.y2 - wallDraft.y1);
      svg += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="rgba(37,99,235,0.12)" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="5,3" style="pointer-events:none;"/>`;
    }
  }

  // 2b. Architectural Openings: Doors, Triple-Line Windows & Open Passages
  fp.openings.forEach(op => {
    const isSel = !forExport && ui.selection.kind === 'fp-opening' && ui.selection.id === op.id;
    const len = Number(op.len) || 40;
    const half = len / 2;
    const rot = op.orient === 'v' ? 90 : 0;
    const flip = op.flip === -1 ? -1 : 1;
    const strokeCol = isSel ? 'var(--cad-sel)' : 'var(--cad-border)';

    svg += `<g data-fp-kind="opening" data-fp-id="${esc(op.id)}" transform="translate(${op.x},${op.y}) rotate(${rot})" style="cursor:${(ui.fpTool === 'select' && !structLocked) ? 'move' : 'inherit'};">`;
    svg += `<rect x="${-half - 4}" y="${op.type === 'door' ? (flip > 0 ? -10 : -len - 4) : -12}" width="${len + 8}" height="${op.type === 'door' ? len + 14 : 24}" fill="transparent"/>`;
    svg += `<rect x="${-half}" y="-5.5" width="${len}" height="11" fill="var(--cad-bg)"/>`;
    svg += `<line x1="${-half}" y1="-5" x2="${-half}" y2="5" stroke="${strokeCol}" stroke-width="2.2"/>`;
    svg += `<line x1="${half}" y1="-5" x2="${half}" y2="5" stroke="${strokeCol}" stroke-width="2.2"/>`;

    if (op.type === 'window') {
      svg += `<rect x="${-half}" y="-4" width="${len}" height="8" fill="var(--cad-rcd-bg)" stroke="${strokeCol}" stroke-width="1.2"/>`;
      svg += `<line x1="${-half}" y1="-1.3" x2="${half}" y2="-1.3" stroke="var(--cad-rcd-stroke)" stroke-width="1"/>`;
      svg += `<line x1="${-half}" y1="1.3" x2="${half}" y2="1.3" stroke="var(--cad-rcd-stroke)" stroke-width="1"/>`;
    } else if (op.type === 'door') {
      const dy = flip * len;
      const sweep = flip > 0 ? 0 : 1;
      const leafY = flip > 0 ? 0 : dy;
      svg += `<rect x="${-half}" y="${leafY}" width="3.4" height="${len}" fill="var(--cad-bg)" stroke="${strokeCol}" stroke-width="1.4"/>`;
      svg += `<path d="M ${-half + 3.2} ${dy} A ${len} ${len} 0 0 ${sweep} ${half} 0" fill="none" stroke="${strokeCol}" stroke-width="1.15" opacity="0.72"/>`;
    } else {
      svg += `<line x1="${-half}" y1="0" x2="${half}" y2="0" stroke="var(--cad-muted)" stroke-width="0.9" stroke-dasharray="3,3" opacity="0.6"/>`;
    }
    if (isSel) {
      svg += `<rect x="${-half - 4}" y="-8.5" width="${len + 8}" height="17" rx="3" fill="none" stroke="var(--cad-sel)" stroke-width="1.6" stroke-dasharray="3,2"/>`;
    }
    svg += `</g>`;
  });

  // 3. Optional Circuit Grouping & Home-Run Lines (clean nearest-neighbor chaining!)
  if (fp.showLines) {
    const byCirc = new Map();
    fp.points.forEach(pt => {
      if (!pt.circuitId) return;
      if (!byCirc.has(pt.circuitId)) byCirc.set(pt.circuitId, []);
      byCirc.get(pt.circuitId).push(pt);
    });
    byCirc.forEach((pts, cid) => {
      const cm = circMeta.get(cid);
      const col = fpPointColor(pts[0].symbol, cm);
      const dimOut = spotId && cid !== spotId;
      const remaining = pts.slice();
      let cur = { x: fp.panelPos.x, y: fp.panelPos.y };
      let first = true;
      while (remaining.length) {
        let bestIdx = 0;
        let bestD = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const d = Math.hypot(remaining[i].x - cur.x, remaining[i].y - cur.y);
          if (d < bestD) { bestD = d; bestIdx = i; }
        }
        const next = remaining.splice(bestIdx, 1)[0];
        const mx = (cur.x + next.x) / 2;
        const my = (cur.y + next.y) / 2;
        const dx = next.x - cur.x;
        const dy = next.y - cur.y;
        const dist = Math.hypot(dx, dy) || 1;
        const bulge = Math.min(34, dist * 0.14);
        const qx = mx - (dy / dist) * bulge;
        const qy = my + (dx / dist) * bulge;
        svg += `<path d="M ${cur.x} ${cur.y} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${next.x} ${next.y}" fill="none" stroke="${col}" stroke-width="${first ? '1.35' : '1.15'}" stroke-dasharray="${first ? '6,4' : '2,2'}" opacity="${dimOut ? '0.12' : (first ? '0.68' : '0.78')}" style="pointer-events:none;"/>`;
        cur = next;
        first = false;
      }
    });
  }

  // 3b. Curved Dashed Switch-to-Light Command Lines (custom Bezier handle + layer visibility & spotlight)
  const ptMap = new Map(fp.points.map(p => [p.id, p]));
  if (vis.wires !== false) {
    fp.wires.forEach(wr => {
      const p1 = ptMap.get(wr.fromId);
      const p2 = ptMap.get(wr.toId);
      if (!p1 || !p2) return;
      const isSel = !forExport && ui.selection.kind === 'fp-wire' && ui.selection.id === wr.id;
      const cm = circMeta.get(p1.circuitId) || circMeta.get(p2.circuitId);
      const col = isSel ? 'var(--cad-sel)' : fpPointColor(p1.symbol, cm);
      const dimOut = spotId && p1.circuitId !== spotId && p2.circuitId !== spotId;
      let cx = wr.cx;
      let cy = wr.cy;
      if (typeof cx !== 'number' || typeof cy !== 'number') {
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy) || 1;
        const bulge = Math.min(60, Math.max(22, dist * 0.24)) * (wr.bow === -1 ? -1 : 1);
        cx = mx - (dy / dist) * bulge;
        cy = my + (dx / dist) * bulge;
      }
      const dPath = `M ${p1.x} ${p1.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x} ${p2.y}`;

      svg += `<g data-fp-kind="wire" data-fp-id="${esc(wr.id)}" opacity="${dimOut ? '0.14' : '1'}" style="cursor:${(ui.fpTool === 'select' && !elecLocked) ? 'pointer' : 'inherit'};">`;
      svg += `<path d="${dPath}" fill="none" stroke="transparent" stroke-width="12"/>`;
      svg += `<path d="${dPath}" fill="none" stroke="${col}" stroke-width="${isSel ? '2.4' : '1.55'}" stroke-dasharray="5,3" opacity="0.88"/>`;
      svg += `<circle cx="${p1.x}" cy="${p1.y}" r="2.2" fill="${col}"/>`;
      svg += `<circle cx="${p2.x}" cy="${p2.y}" r="2.2" fill="${col}"/>`;
      svg += `</g>`;

      // Draggable Bezier Control Handle when selected in edit mode!
      if (isSel && !elecLocked) {
        svg += `<line x1="${p1.x}" y1="${p1.y}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#06b6d4" stroke-width="0.9" stroke-dasharray="3,2" opacity="0.7" style="pointer-events:none;"/>`;
        svg += `<line x1="${p2.x}" y1="${p2.y}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#06b6d4" stroke-width="0.9" stroke-dasharray="3,2" opacity="0.7" style="pointer-events:none;"/>`;
        svg += `<circle data-fp-wire-handle="${esc(wr.id)}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6" fill="#06b6d4" stroke="#ffffff" stroke-width="2" style="cursor:grab;"/>`;
      }
    });

    // 3c. Routed Polyline Conduits / Cable Trays (fp.conduits)
    (fp.conduits || []).forEach(cd => {
      const pts = cd.pts || [];
      if (pts.length < 2) return;
      const isSel = !forExport && ui.selection.kind === 'fp-conduit' && ui.selection.id === cd.id;
      const cm = cd.circuitId ? circMeta.get(cd.circuitId) : null;
      const col = isSel ? 'var(--cad-sel)' : (ui.fpColorMode === 'mono' ? 'var(--cad-ink)' : (cm ? cm.color : '#ea580c'));
      const dimOut = spotId && cd.circuitId && cd.circuitId !== spotId;
      const ptsAttr = pts.map(p => `${p.x},${p.y}`).join(' ');
      const lenM = conduitLengthMeters(fp, cd);
      const midPt = pts[Math.floor(pts.length / 2)];
      const prevPt = pts[Math.max(0, Math.floor(pts.length / 2) - 1)];
      const lx = (midPt.x + prevPt.x) / 2;
      const ly = (midPt.y + prevPt.y) / 2;
      const tagTxt = `${cm ? `Q${cm.num} ` : ''}${lenM.toFixed(1)}m`;

      svg += `<g data-fp-kind="conduit" data-fp-id="${esc(cd.id)}" opacity="${dimOut ? '0.14' : '1'}" style="cursor:${(ui.fpTool === 'select' && !elecLocked) ? 'pointer' : 'inherit'};">`;
      svg += `<polyline points="${ptsAttr}" fill="none" stroke="transparent" stroke-width="14" stroke-linejoin="round"/>`;
      svg += `<polyline points="${ptsAttr}" fill="none" stroke="${col}" stroke-width="${isSel ? '3' : '2.2'}" stroke-linejoin="round" stroke-linecap="round" ${cd.style === 'dashed' ? 'stroke-dasharray="7,4"' : ''}/>`;
      pts.forEach(p => { svg += `<circle cx="${p.x}" cy="${p.y}" r="${isSel ? '3.5' : '2.5'}" fill="${col}"/>`; });
      const bw = Math.max(38, tagTxt.length * 5.8 + 10);
      svg += `<rect x="${(lx - bw / 2).toFixed(1)}" y="${(ly - 8).toFixed(1)}" width="${bw}" height="14" rx="3" fill="var(--cad-bg)" fill-opacity="0.94" stroke="${col}" stroke-width="0.9"/>`;
      svg += svgTextLtr(lx, ly + 2, 'center', `font-size="8.6" font-family="monospace" font-weight="700" fill="${col}" style="pointer-events:none;"`, esc(tagTxt));
      svg += `</g>`;
    });
  }

  // Live Polyline Conduit Draft Preview
  if (!forExport && ui.fpPolyDraft && Array.isArray(ui.fpPolyDraft.pts) && ui.fpPolyDraft.pts.length > 0) {
    const dPts = ui.fpPolyDraft.pts;
    const allPts = (typeof ui.fpPolyDraft.curX === 'number') ? [...dPts, { x: ui.fpPolyDraft.curX, y: ui.fpPolyDraft.curY }] : dPts;
    if (dPts.length >= 2) {
      svg += `<polyline points="${dPts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#ea580c" stroke-width="2.4" stroke-linejoin="round" style="pointer-events:none;"/>`;
    }
    if (allPts.length >= 2) {
      const last = dPts[dPts.length - 1];
      const cur = allPts[allPts.length - 1];
      svg += `<line x1="${last.x}" y1="${last.y}" x2="${cur.x}" y2="${cur.y}" stroke="#ea580c" stroke-width="2" stroke-dasharray="5,3" style="pointer-events:none;"/>`;
      const segM = (Math.hypot(cur.x - last.x, cur.y - last.y) / pxM).toFixed(2);
      const totM = conduitLengthMeters(fp, { pts: allPts }).toFixed(2);
      svg += `<rect x="${cur.x + 10}" y="${cur.y - 18}" width="84" height="16" rx="3" fill="var(--cad-bg)" stroke="#ea580c" stroke-width="1" style="pointer-events:none;"/>`;
      svg += svgTextLtr(cur.x + 52, cur.y - 7, 'center', 'font-size="8.8" font-family="monospace" font-weight="700" fill="#ea580c" style="pointer-events:none;"', `${segM}m (Σ${totM}m)`);
    }
    dPts.forEach(p => { svg += `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="#ea580c" stroke="#ffffff" stroke-width="1.2" style="pointer-events:none;"/>`; });
    if (ui.fpPolyDraft.snapPt) {
      svg += `<rect x="${ui.fpPolyDraft.snapPt.x - 4.5}" y="${ui.fpPolyDraft.snapPt.y - 4.5}" width="9" height="9" fill="none" stroke="#10b981" stroke-width="2" style="pointer-events:none;"/>`;
    }
  }

  // 4. Architectural Electrical Panel Symbol on Floor Plan (draggable when electrical unlocked)
  const px = fp.panelPos.x;
  const py = fp.panelPos.y;
  svg += `<g data-fp-kind="panel" style="cursor:${(ui.fpTool === 'select' && !elecLocked) ? 'move' : 'inherit'};">`;
  svg += `<rect x="${px - 22}" y="${py - 9}" width="44" height="18" fill="var(--cad-bg)" stroke="var(--cad-bus)" stroke-width="2"/>`;
  svg += `<polygon points="${px - 22},${py - 9} ${px + 22},${py - 9} ${px - 22},${py + 9}" fill="var(--cad-bus)"/>`;
  svg += `<rect x="${px - 28}" y="${py + 12}" width="56" height="14" rx="3" fill="var(--cad-bg)" fill-opacity="0.92" stroke="var(--cad-bus)" stroke-width="0.9"/>`;
  svg += svgTextHe(px, py + 22, 'center', 'font-size="9.5" font-weight="700" fill="var(--cad-ink)" style="pointer-events:none;"', 'לוח חשמל');
  svg += `</g>`;

  // 5. Authentic Israeli Electrical Points + Automatic Label Anti-Collision Engine
  const labelBoxes = fp.points.map(pt => {
    const cm = circMeta.get(pt.circuitId);
    const meta = FP_SYMBOLS.find(s => s.id === pt.symbol);
    const isWall = meta ? meta.wall : false;
    const ang = isWall ? (Number(pt.angle) || 0) : 0;
    const qTxt = cm ? `Q${cm.num}` : '';
    const hTxt = (pt.height || '').trim();
    const fullTxt = cm ? (hTxt ? `${qTxt} ${hTxt}` : qTxt) : hTxt;
    const pillW = fullTxt ? Math.max(24, Math.round(fullTxt.length * 5.6 + 10)) : 24;
    const hasNote = Boolean(pt.label && pt.label.trim());
    const pillH = hasNote ? 23 : 13;
    let tx = pt.x, ty = pt.y + 28;
    if (isWall) {
      if (ang === 0)        { tx = pt.x;                  ty = pt.y + 28; }
      else if (ang === 180) { tx = pt.x;                  ty = pt.y - 23; }
      else if (ang === 90)  { tx = pt.x - 19 - pillW / 2; ty = pt.y + 3;  }
      else if (ang === 270) { tx = pt.x + 19 + pillW / 2; ty = pt.y + 3;  }
    } else {
      tx = pt.x + 13 + pillW / 2;
      ty = pt.y - 4;
    }
    return { pt, cm, meta, isWall, ang, hTxt, fullTxt, pillW, pillH, origTx: tx, origTy: ty, tx, ty };
  });

  // 8-iteration gentle label repulsion so adjacent sockets never collide!
  for (let iter = 0; iter < 8; iter++) {
    let movedAny = false;
    for (let i = 0; i < labelBoxes.length; i++) {
      const a = labelBoxes[i];
      if (!a.fullTxt && !(a.pt.label && a.pt.label.trim())) continue;
      for (let j = i + 1; j < labelBoxes.length; j++) {
        const b = labelBoxes[j];
        if (!b.fullTxt && !(b.pt.label && b.pt.label.trim())) continue;
        const overlapX = (a.pillW / 2 + b.pillW / 2 + 3) - Math.abs(a.tx - b.tx);
        const overlapY = (a.pillH / 2 + b.pillH / 2 + 2.5) - Math.abs(a.ty - b.ty);
        if (overlapX > 0 && overlapY > 0) {
          movedAny = true;
          if (overlapY <= overlapX) {
            const push = overlapY / 2 + 0.6;
            if (a.ty <= b.ty) { a.ty -= push; b.ty += push; }
            else { a.ty += push; b.ty -= push; }
          } else {
            const push = overlapX / 2 + 0.6;
            if (a.tx <= b.tx) { a.tx -= push; b.tx += push; }
            else { a.tx += push; b.tx -= push; }
          }
        }
      }
    }
    if (!movedAny) break;
  }

  labelBoxes.forEach(item => {
    const { pt, cm, isWall, ang, hTxt, fullTxt, pillW, origTx, origTy, tx, ty } = item;
    const isSel = (!forExport && ui.selection.kind === 'fp-point' && ui.selection.id === pt.id) || isMultiSel('point', pt.id);
    const isWireSrc = !forExport && ui.fpTool === 'wire' && ui.fpWireFromId === pt.id;
    const isSpotMatch = spotId && pt.circuitId === spotId;
    const dimOut = spotId && pt.circuitId !== spotId;
    const col = fpPointColor(pt.symbol, cm);

    const ptCursor = (ui.fpTool === 'select')
      ? (ui.fieldMode ? 'pointer' : (!elecLocked ? 'move' : 'inherit'))
      : (ui.fpTool === 'wire' ? 'crosshair' : 'inherit');
    svg += `<g data-fp-kind="point" data-fp-id="${esc(pt.id)}" opacity="${dimOut ? '0.16' : '1'}" style="cursor:${ptCursor};">`;
    const hlx = isWall ? pt.x + (ang === 270 ? 6 : (ang === 90 ? -6 : 0)) : pt.x;
    const hly = isWall ? pt.y + (ang === 0 ? 6 : (ang === 180 ? -6 : 0)) : pt.y;
    if (isSel || isWireSrc || isSpotMatch) {
      const ringCol = isSpotMatch && !isSel && !isWireSrc ? col : 'var(--cad-sel)';
      svg += `<circle cx="${hlx}" cy="${hly}" r="16" fill="${(isWireSrc || isSpotMatch) ? ringCol : 'none'}" fill-opacity="${isWireSrc ? '0.16' : (isSpotMatch ? '0.12' : '0')}" stroke="${ringCol}" stroke-width="${isSpotMatch ? '1.8' : '2'}" stroke-dasharray="${(isWireSrc || isSpotMatch) ? '' : '3.5,2.5'}"/>`;
    }
    if (ui.fieldMode && !forExport) {
      svg += `<circle class="fp-field-hit" cx="${hlx}" cy="${hly}" r="15" fill="transparent" stroke="none"/>`;
      if (!pt.fieldDone) {
        svg += `<circle cx="${hlx}" cy="${hly}" r="13" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="3,2" opacity="0.55" style="pointer-events:none;"/>`;
      }
    }
    svg += renderFpSymbol(pt.symbol, pt.x, pt.y, col, ang, false);

    // Subtle hairline leader if anti-collision nudged the label >= 6px
    if (Math.hypot(tx - origTx, ty - origTy) >= 6 && (cm || hTxt)) {
      svg += `<line x1="${origTx}" y1="${origTy - 3}" x2="${tx}" y2="${ty - 3}" stroke="${col}" stroke-width="0.7" opacity="0.55" style="pointer-events:none;"/>`;
    }

    if (cm) {
      svg += `<rect x="${tx - pillW / 2}" y="${ty - 9.5}" width="${pillW}" height="12.5" rx="2.5" fill="var(--cad-bg)" fill-opacity="0.94" stroke="${col}" stroke-width="0.9" style="pointer-events:none;"/>`;
      svg += svgTextLtr(tx, ty - 0.5, 'center', `font-size="8.6" font-family="monospace" font-weight="700" fill="${col}" style="pointer-events:none;"`, esc(fullTxt));
    } else if (hTxt) {
      svg += svgTextLtr(tx, ty, 'center', `font-size="8.5" font-family="monospace" font-weight="600" fill="var(--cad-muted)" style="pointer-events:none;"`, esc(hTxt));
    }
    if (pt.label && pt.label.trim()) {
      const lbl = pt.label.trim().slice(0, 16);
      svg += svgTextHe(tx, ty + 11.5, 'center', 'font-size="9.5" font-weight="600" fill="var(--cad-ink)" style="pointer-events:none;"', esc(lbl));
    }
    // Subtle code-check alert indicator in edit mode
    const flagSev = fpCheckFlags.get(pt.id);
    if (flagSev && !dimOut) {
      const fCol = flagSev === 'error' ? 'var(--cad-err)' : 'var(--cad-warn)';
      const fx = pt.fieldDone === true ? pt.x - 11 : pt.x + 11;
      const fy = pt.y - 11;
      svg += `<circle cx="${fx}" cy="${fy}" r="5.5" fill="${fCol}" stroke="var(--cad-bg)" stroke-width="1" style="pointer-events:none;"/>`;
      svg += `<text x="${fx}" y="${fy + 3}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#ffffff" style="pointer-events:none;">!</text>`;
    }
    // Field Work Mode installed checkmark badge
    if (pt.fieldDone === true) {
      svg += `<g class="fp-field-done-badge" transform="translate(${pt.x + 11},${pt.y - 11})" style="pointer-events:none;">`;
      svg += `<circle cx="0" cy="0" r="6" fill="#16a34a" stroke="#ffffff" stroke-width="1.3"/>`;
      svg += `<path d="M-2.8,0.2 L-0.8,2.2 L3.0,-2.1" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
      svg += `</g>`;
    }
    svg += `</g>`;
  });

  // 5b. Free Architectural Measurement Rulers & Field Execution Callout Notes (respects annotations visibility & lock)
  if (vis.annotations !== false) {
    (fp.measures || []).forEach(ms => {
      const isSel = !forExport && ui.selection.kind === 'fp-measure' && ui.selection.id === ms.id;
      const dPx = Math.hypot(ms.x2 - ms.x1, ms.y2 - ms.y1);
      const lenM = (dPx / pxM).toFixed(2);
      const mx = (ms.x1 + ms.x2) / 2;
      const my = (ms.y1 + ms.y2) / 2;
      const col = isSel ? 'var(--cad-sel)' : (ui.fpColorMode === 'mono' ? 'var(--cad-ink)' : 'var(--cad-rcd-stroke)');
      svg += `<g data-fp-kind="measure" data-fp-id="${esc(ms.id)}" style="cursor:${(ui.fpTool === 'select' && !annLocked) ? 'pointer' : 'inherit'};">`;
      svg += `<line x1="${ms.x1}" y1="${ms.y1}" x2="${ms.x2}" y2="${ms.y2}" stroke="transparent" stroke-width="14"/>`;
      svg += `<line x1="${ms.x1}" y1="${ms.y1}" x2="${ms.x2}" y2="${ms.y2}" stroke="${col}" stroke-width="${isSel ? '2.2' : '1.4'}" stroke-dasharray="4,2"/>`;
      svg += `<circle cx="${ms.x1}" cy="${ms.y1}" r="3" fill="${col}"/>`;
      svg += `<circle cx="${ms.x2}" cy="${ms.y2}" r="3" fill="${col}"/>`;
      svg += `<rect x="${mx - 24}" y="${my - 9}" width="48" height="16" rx="3" fill="var(--cad-bg)" fill-opacity="0.94" stroke="${col}" stroke-width="${isSel ? '1.5' : '1'}"/>`;
      svg += svgTextLtr(mx, my + 2.5, 'center', `font-size="9.5" font-family="monospace" font-weight="700" fill="${col}" style="pointer-events:none;"`, `${lenM}m`);
      svg += `</g>`;
    });

    (fp.notes || []).forEach(nt => {
      const isSel = (!forExport && ui.selection.kind === 'fp-note' && ui.selection.id === nt.id) || isMultiSel('note', nt.id);
      const txt = (nt.text || 'הערת ביצוע').trim().slice(0, 38);
      const boxW = Math.max(82, Math.min(240, txt.length * 6.8 + 20));
      const col = isSel ? 'var(--cad-sel)' : (nt.accent === 'warn' ? 'var(--cad-warn)' : 'var(--cad-border)');
      svg += `<g data-fp-kind="note" data-fp-id="${esc(nt.id)}" transform="translate(${nt.x},${nt.y})" style="cursor:${(ui.fpTool === 'select' && !annLocked) ? 'move' : 'inherit'};">`;
      svg += `<rect x="0" y="0" width="${boxW}" height="22" rx="4" fill="var(--cad-bg)" fill-opacity="0.95" stroke="${col}" stroke-width="${isSel ? '2' : '1.1'}" stroke-dasharray="${isSel ? '4,2' : ''}"/>`;
      svg += `<rect x="${boxW - 4}" y="0" width="4" height="22" rx="1" fill="${ui.fpColorMode === 'mono' ? 'var(--cad-ink)' : (nt.accent === 'warn' ? 'var(--cad-warn)' : 'var(--cad-rcd-stroke)')}"/>`;
      svg += svgTextHe(boxW - 10, 14.5, 'left-of', 'font-size="10.2" font-weight="600" fill="var(--cad-ink)" style="pointer-events:none;"', esc(txt));
      svg += `</g>`;
    });
  }

  // 5b. Architectural ISO Graphic Scale Bar (bottom-right of plan frame)
  const sbMeters = (pxM * 3 <= 240) ? 3 : 2;
  const sbBarW = Math.round(pxM * sbMeters);
  const sbBoxW = sbBarW + 24;
  const sbBoxH = 26;
  const sbX = planLeft + planW - sbBoxW - 14;
  const sbY = planTop + planH - sbBoxH - 12;
  const sbBarX = sbX + 12;
  const sbBarY = sbY + 15;
  svg += `<g class="fp-scale-bar" style="pointer-events:none;">`;
  svg += `<rect x="${sbX}" y="${sbY}" width="${sbBoxW}" height="${sbBoxH}" rx="3" fill="var(--cad-bg)" fill-opacity="0.92" stroke="var(--cad-border)" stroke-width="0.8"/>`;
  // First meter subdivided into two 0.5m segments, then alternating 1m segments
  const halfM = pxM / 2;
  svg += `<rect x="${sbBarX}" y="${sbBarY}" width="${halfM}" height="5" fill="var(--cad-ink)" stroke="var(--cad-border)" stroke-width="0.6"/>`;
  svg += `<rect x="${sbBarX + halfM}" y="${sbBarY}" width="${halfM}" height="5" fill="var(--cad-bg)" stroke="var(--cad-border)" stroke-width="0.6"/>`;
  for (let m = 1; m < sbMeters; m++) {
    const fill = (m % 2 === 1) ? 'var(--cad-ink)' : 'var(--cad-bg)';
    svg += `<rect x="${sbBarX + m * pxM}" y="${sbBarY}" width="${pxM}" height="5" fill="${fill}" stroke="var(--cad-border)" stroke-width="0.6"/>`;
  }
  for (let m = 0; m <= sbMeters; m++) {
    const tx = sbBarX + m * pxM;
    const lbl = m === 0 ? '0' : `${m}m`;
    svg += svgTextLtr(tx, sbBarY - 3, 'center', 'font-size="8.2" font-family="monospace" font-weight="700" fill="var(--cad-ink)"', lbl);
  }
  svg += `</g>`;

  svg += `</g>`; // end plan clip

  // =========================================================================
  // 6. LEFT CAD BLUEPRINT SIDEBAR (DYNAMIC IEC LEGEND + TITLE BLOCK)
  // =========================================================================
  svg += `<rect x="${legX}" y="${legY}" width="${legW}" height="${legH}" fill="var(--cad-bg)" stroke="var(--cad-border)" stroke-width="1.3"/>`;

  // 6a. Symbol Legend Header
  svg += `<rect x="${legX}" y="${legY}" width="${legW}" height="26" fill="var(--cad-table-head)" stroke="var(--cad-border)" stroke-width="1"/>`;
  svg += svgTextHe(legX + legW / 2, legY + 17, 'center', 'font-size="11.5" font-weight="700" fill="var(--cad-ink)"', 'מקרא סמלים תקני (IEC)');

  const symCounts = {};
  fp.points.forEach(p => { symCounts[p.symbol] = (symCounts[p.symbol] || 0) + 1; });
  const legendList = FP_SYMBOLS;

  const legAvailH = (legH - 166) - 26;
  const legRowH = Math.min(25, Math.floor((legAvailH / Math.max(1, legendList.length)) * 10) / 10);
  legendList.forEach((sym, i) => {
    const ry = legY + 26 + i * legRowH;
    const cnt = symCounts[sym.id] || 0;
    if (cnt > 0) {
      svg += `<rect x="${legX + 1}" y="${ry}" width="${legW - 2}" height="${legRowH}" fill="var(--cad-rcd-bg)" fill-opacity="0.45"/>`;
    } else if (i % 2 === 1) {
      svg += `<rect x="${legX + 1}" y="${ry}" width="${legW - 2}" height="${legRowH}" fill="var(--cad-table-stripe)"/>`;
    }
    svg += renderFpSymbol(sym.id, legX + 26, ry + legRowH / 2, 'var(--cad-ink)', 0, true);
    if (cnt > 0) {
      const badgeW = cnt >= 100 ? 30 : (cnt >= 10 ? 26 : 22);
      const by = ry + (legRowH - 14) / 2;
      svg += `<rect x="${legX + 46}" y="${by}" width="${badgeW}" height="14" rx="3" fill="var(--cad-sel)" fill-opacity="0.16" stroke="var(--cad-sel)" stroke-width="0.9"/>`;
      svg += svgTextLtr(legX + 46 + badgeW / 2, by + 10.2, 'center', 'font-size="9.3" font-family="monospace" font-weight="800" fill="var(--cad-sel)"', `×${cnt}`);
    }
    svg += svgTextHe(legX + legW - 10, ry + legRowH / 2 + 3.5, 'left-of', `font-size="9.9" font-weight="${cnt > 0 ? '700' : '400'}" fill="var(--cad-ink)"`, esc(sym.label));
  });

  // 6b. Architectural Title Block + North Arrow
  const tbY = legY + legH - 166;
  svg += `<line x1="${legX}" y1="${tbY}" x2="${legX + legW}" y2="${tbY}" stroke="var(--cad-border)" stroke-width="1.4"/>`;
  svg += `<rect x="${legX}" y="${tbY}" width="${legW}" height="32" fill="var(--cad-table-head)" stroke="var(--cad-border)" stroke-width="0.9"/>`;

  const nx = legX + 24;
  const ny = tbY + 16;
  svg += `<circle cx="${nx}" cy="${ny}" r="11" fill="var(--cad-bg)" stroke="var(--cad-border)" stroke-width="1"/>`;
  svg += `<polygon points="${nx},${ny - 9} ${nx + 4.5},${ny + 6} ${nx},${ny + 2.5}" fill="var(--cad-border)"/>`;
  svg += `<polygon points="${nx},${ny - 9} ${nx - 4.5},${ny + 6} ${nx},${ny + 2.5}" fill="var(--cad-bg)" stroke="var(--cad-border)" stroke-width="0.9"/>`;
  svg += `<text x="${nx + 15}" y="${ny + 3.5}" font-size="9" font-weight="800" font-family="monospace" fill="var(--cad-ink)">N</text>`;

  svg += svgTextHe(legX + legW - 10, tbY + 20, 'left-of', 'font-size="11.5" font-weight="800" fill="var(--cad-ink)"', `תכנית חשמל — ${esc((fp.name || 'קומה 1').slice(0, 14))}`);

  svg += svgTextHe(legX + legW - 10, tbY + 52, 'left-of', 'font-size="11.5" font-weight="700" fill="var(--cad-ink)"', esc((state.meta.panelName || 'לוח ראשי').slice(0, 24)));
  svg += svgTextHe(legX + legW - 10, tbY + 70, 'left-of', 'font-size="10.2" fill="var(--cad-muted)"', esc((state.meta.projectName || '').slice(0, 28)));

  const sysLabel = state.meta.systemType === '3P' ? `3×${state.meta.mainBreaker.amps}A` : `1×${state.meta.mainBreaker.amps}A`;
  const builtAreaM2 = computeFloorBuiltAreaM2(fp);
  svg += `<line x1="${legX}" y1="${tbY + 82}" x2="${legX + legW}" y2="${tbY + 82}" stroke="var(--cad-grid)" stroke-width="1"/>`;
  svg += svgTextHe(legX + legW - 10, tbY + 99, 'left-of', 'font-size="9.6" fill="var(--cad-ink)"', `שטח: ${builtAreaM2} מ"ר  •  חדרים: ${fp.rooms.length}  •  נקודות: ${fp.points.length}`);
  svg += svgTextLtr(legX + 10, tbY + 116, 'right-of', 'font-size="9.5" font-family="monospace" font-weight="700" fill="var(--cad-muted)"', `RazCAD • ${sysLabel}`);
  svg += svgTextHe(legX + legW - 10, tbY + 116, 'left-of', 'font-size="9.4" font-weight="700" fill="var(--cad-muted)"', 'קנ"מ 1:50');

  // Bottom Title Block Grid (Date / Rev / Sheet)
  const tbBotY = tbY + 128;
  svg += `<line x1="${legX}" y1="${tbBotY}" x2="${legX + legW}" y2="${tbBotY}" stroke="var(--cad-border)" stroke-width="1"/>`;
  svg += `<line x1="${legX + 95}" y1="${tbBotY}" x2="${legX + 95}" y2="${legY + legH}" stroke="var(--cad-border)" stroke-width="0.9"/>`;
  svg += `<line x1="${legX + 165}" y1="${tbBotY}" x2="${legX + 165}" y2="${legY + legH}" stroke="var(--cad-border)" stroke-width="0.9"/>`;

  svg += svgTextLtr(legX + 47, tbBotY + 14, 'center', 'font-size="8.5" font-family="monospace" fill="var(--cad-muted)"', 'DATE');
  svg += svgTextLtr(legX + 47, tbBotY + 29, 'center', 'font-size="10" font-family="monospace" font-weight="700" fill="var(--cad-ink)"', esc(state.meta.date));

  svg += svgTextLtr(legX + 130, tbBotY + 14, 'center', 'font-size="8.5" font-family="monospace" fill="var(--cad-muted)"', 'REV');
  svg += svgTextLtr(legX + 130, tbBotY + 29, 'center', 'font-size="10.5" font-family="monospace" font-weight="700" fill="var(--cad-ink)"', esc(state.meta.rev));

  svg += svgTextLtr(legX + 204, tbBotY + 14, 'center', 'font-size="8.5" font-family="monospace" fill="var(--cad-muted)"', 'SHEET');
  svg += svgTextLtr(legX + 204, tbBotY + 29, 'center', 'font-size="10.5" font-family="monospace" font-weight="800" fill="var(--cad-ink)"', `PLAN-0${flIdx + 1}`);

  svg += `</svg>`;
  return svg;
}


// =========================================================================
// FLOOR PLAN VIEW CONTROLLER (PRO ARCHITECTURAL CAD INTERACTION ENGINE)
// =========================================================================
const fpViewport = document.getElementById('fp-viewport');
const fpStage = document.getElementById('fp-stage');
const fpSvgHost = document.getElementById('fp-svg-host');

function applyFpTransform() {
  const baseZ = computeBaseFitZoom(fpViewport, lastFpSvgW, lastFpSvgH, 0);
  if (baseZ > 0) fpBaseZoom = baseZ;
  ui.fpZoom = Math.max(fpBaseZoom, Math.min(fpBaseZoom * 3, ui.fpZoom));
  const clamped = clampViewportPan(fpViewport, lastFpSvgW, lastFpSvgH, ui.fpZoom, ui.fpPanX, ui.fpPanY);
  ui.fpPanX = clamped.x;
  ui.fpPanY = clamped.y;
  if (fpViewport) fpViewport.classList.toggle('pan-locked', !clamped.canPan);
  const svg = fpSvgHost ? fpSvgHost.querySelector('svg') : null;
  if (svg) {
    let sw = Math.round(lastFpSvgW * ui.fpZoom);
    let sh = Math.round(lastFpSvgH * ui.fpZoom);
    if (fpViewport && !clamped.canPan && Math.abs(fpViewport.clientWidth - sw) <= 3 && Math.abs(fpViewport.clientHeight - sh) <= 3) {
      sw = fpViewport.clientWidth;
      sh = fpViewport.clientHeight;
      ui.fpPanX = 0;
      ui.fpPanY = 0;
    }
    svg.style.width = `${sw}px`;
    svg.style.height = `${sh}px`;
  }
  fpStage.style.transform = `translate(${Math.round(ui.fpPanX)}px, ${Math.round(ui.fpPanY)}px)`;
}

function fitFpToViewport() {
  const vw = fpViewport.clientWidth;
  const vh = fpViewport.clientHeight;
  if (vw <= 0 || vh <= 0) return;
  const baseZ = computeBaseFitZoom(fpViewport, lastFpSvgW, lastFpSvgH, 0);
  if (baseZ <= 0) return;
  fpBaseZoom = baseZ;
  ui.fpZoom = baseZ;
  ui.fpPanX = Math.max(0, (vw - lastFpSvgW * ui.fpZoom) / 2);
  ui.fpPanY = Math.max(0, (vh - lastFpSvgH * ui.fpZoom) / 2);
  applyFpTransform();
}

function refreshFpForViewport() {
  if (ui.view !== 'floorplan') return;
  renderFloorPlan();
  fitFpToViewport();
}

function setFpTool(tool) {
  ui.fpTool = tool;
  ui.fpWireFromId = null;
  if (tool !== 'conduit') ui.fpPolyDraft = null;
  document.querySelectorAll('.fp-tool-btn').forEach(btn => {
    const active = btn.getAttribute('data-fp-tool') === tool;
    btn.className = active
      ? 'fp-tool-btn fp-grid-btn is-active'
      : 'fp-tool-btn fp-grid-btn';
  });
  fpViewport.classList.toggle('fp-mode-place', tool === 'place' || tool === 'opening' || tool === 'furn' || tool === 'wire' || tool === 'note');
  fpViewport.classList.toggle('fp-mode-wall', tool === 'wall' || tool === 'measure' || tool === 'calibrate' || tool === 'conduit' || tool === 'box');

  const hint = document.getElementById('fp-hint');
  if (hint) {
    if (tool === 'place') {
      hint.textContent = 'לחץ ליד קיר או בחדר להצבת נקודת חשמל (שקעים ומפסקים נצמדים ומסתובבים אוטומטית על הקיר!)';
    } else if (tool === 'box') {
      hint.textContent = '⬚ גרור מלבן בחירה סביב נקודות/רהיטים/חדרים לפעולות קבוצתיות (יישור, פיזור, שיקוף, הזזה, שכפול)';
    } else if (tool === 'conduit') {
      hint.textContent = '🔀 לחץ נקודות עוקבות לשרטוט תוואי צנרת/כבל שבור (Shift/Ortho ל-90°/45°) • לחיצה כפולה או Enter לסיום';
    } else if (tool === 'wire') {
      hint.textContent = 'לחץ על נקודת מפסק ואז על גוף תאורה (או נקודת יעד) לציור קו פיקוד מקושת תקני';
    } else if (tool === 'opening') {
      hint.textContent = 'לחץ על כל קיר של חדר או קיר פנימי כדי להציב דלת, חלון או פתח מעבר (נצמד ומסתובב אוטומטית)';
    } else if (tool === 'wall') {
      hint.textContent = 'לחץ וגרור לציור קיר פנימי • נצמד אוטומטית לפינות קיימות (OSNAP) ולזוויות 90°/45° ב-Ortho';
    } else if (tool === 'furn') {
      hint.textContent = 'לחץ בחדר להצבת אלמנט ריהוט אדריכלי להמחשת מיקום השקעים והתאורה';
    } else if (tool === 'measure') {
      hint.textContent = 'לחץ וגרור בין כל 2 נקודות בתכנית למדידת מרחק מדויק במטרים';
    } else if (tool === 'note') {
      hint.textContent = 'לחץ בכל מקום בתכנית להוספת הערת ביצוע בשטח (למשל הנמכת גבס / הכנה לתלת-פאזי)';
    } else if (tool === 'calibrate') {
      hint.textContent = '🎯 כיול קנ"מ: לחץ וגרור לאורך קיר בעל אורך ידוע בתמונת הרקע והזן את אורכו האמיתי במטרים';
    } else {
      hint.textContent = 'קיצורי CAD: חיצים להזזה (Shift×4) • Space+גרירה ל-Pan • R לסיבוב • Ctrl+D לשכפול • Shift+בחירה לבחירה מרובה • F להתאמה';
    }
  }
  renderFloorPlan();
}

function syncFpCircuitSelect() {
  const ptCounts = new Map();
  getAllFloorPoints().forEach(({ pt }) => {
    if (pt.circuitId) ptCounts.set(pt.circuitId, (ptCounts.get(pt.circuitId) || 0) + 1);
  });
  const validIds = new Set(state.circuits.map(c => c.id));
  if (ui.fpCircuitId !== '__new__' && !validIds.has(ui.fpCircuitId)) {
    const firstUnplaced = state.circuits.find(c => c.device !== 'Reserve' && !ptCounts.has(c.id));
    ui.fpCircuitId = firstUnplaced ? firstUnplaced.id : (state.circuits[0] ? state.circuits[0].id : '__new__');
  }
  if (ui.fpSpotlightCircId && !validIds.has(ui.fpSpotlightCircId)) ui.fpSpotlightCircId = '';
}

function syncFpLayersUi() {
  const finPolyBtn = document.getElementById('btn-fp-finish-poly-sub');
  if (finPolyBtn) {
    const canFinish = Boolean(ui.fpPolyDraft && ui.fpPolyDraft.pts && ui.fpPolyDraft.pts.length >= 2);
    finPolyBtn.disabled = !canFinish;
  }
}

function renderFloorTabs() {
  // Floor tabs and actions are rendered inside the left-sidebar 'fp-floors' sub-panel
}

function renderFloorPlan(wallDraft) {
  const fp = ensureFloorPlan();
  syncFpCircuitSelect();
  syncFpLayersUi();
  fpSvgHost.className = (ui.paperMode ? 'cad-paper-mode' : 'cad-theme-mode') + ' shadow-md rounded-sm overflow-hidden';
  fpSvgHost.innerHTML = generateFloorPlanSVG(false, wallDraft);
  applyFpTransform();
  const scaleBadge = document.getElementById('fp-scale-badge-sub');
  if (scaleBadge) scaleBadge.textContent = `1m=${Math.round(fpPxPerM(fp))}px`;

  const areaEl = document.getElementById('fp-stat-area');
  if (areaEl) {
    const areaM2 = computeFloorBuiltAreaM2(fp);
    areaEl.textContent = areaM2 % 1 === 0 ? String(Math.round(areaM2)) : areaM2.toFixed(1);
    areaEl.style.color = areaM2 >= FP_MAX_AREA_M2 ? 'var(--error)' : (areaM2 >= 180 ? 'var(--warning)' : '');
  }
  document.getElementById('fp-stat-rooms').textContent = fp.rooms.length;
  document.getElementById('fp-stat-points').textContent = fp.points.length;

  // Live bidirectional Panel <-> ALL Floors sync badge
  const activeCircs = state.circuits.filter(c => c.device !== 'Reserve');
  const placedIds = new Set(getAllFloorPoints().map(e => e.pt.circuitId).filter(Boolean));
  const placedCount = activeCircs.filter(c => placedIds.has(c.id)).length;
  const syncBtn = document.getElementById('fp-sync-btn');
  if (activeCircs.length === 0) {
    syncBtn.textContent = '⚡ סנכרון מלא פעיל (הצבת נקודה תיצור מעגל בלוח)';
    syncBtn.className = 'px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] text-[var(--primary)] hover:opacity-85 transition-opacity';
  } else if (placedCount === activeCircs.length) {
    syncBtn.textContent = `✓ מסונכרן מלא (${placedCount}/${activeCircs.length} מעגלים בבית)`;
    syncBtn.className = 'px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] text-[var(--success)] hover:opacity-85 transition-opacity';
  } else {
    const remaining = activeCircs.length - placedCount;
    syncBtn.textContent = `סנכרון לוח: ${placedCount}/${activeCircs.length} (חסרים ${remaining} — לחץ להצבה)`;
    syncBtn.className = 'px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] text-[var(--warning)] hover:opacity-85 transition-opacity';
  }

  // Live Floor Plan Code Checks pill
  const fpChecks = analyzeFloorPlanChecks();
  const chkBtn = document.getElementById('fp-checks-btn');
  if (fpChecks.issues.length === 0) {
    chkBtn.textContent = '✓ תכנית תקינה';
    chkBtn.className = 'px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] text-[var(--success)] hover:opacity-85 transition-opacity';
  } else {
    chkBtn.textContent = `⚠ ${fpChecks.issues.length} התראות תקן`;
    chkBtn.className = `px-2.5 py-0.5 rounded-full font-semibold bg-[var(--secondary)] ${fpChecks.errorCount ? 'text-[var(--error)]' : 'text-[var(--warning)]'} hover:opacity-85 transition-opacity`;
  }

  const counts = {};
  fp.points.forEach(p => { counts[p.symbol] = (counts[p.symbol] || 0) + 1; });
  const parts = FP_SYMBOLS.filter(s => counts[s.id]).map(s => `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)]">${esc(s.short)}: <strong>${counts[s.id]}</strong></span>`);
  document.getElementById('fp-stat-breakdown').innerHTML = parts.length ? parts.join('') : '<span>הצב נקודות על התכנית לספירה אוטומטית</span>';
}

function fpClientToSvg(clientX, clientY, rawMode) {
  const svgEl = document.getElementById('fp-svg-root');
  if (!svgEl) return { x: FP_PLAN_LEFT + 120, y: FP_PLAN_TOP + 120 };
  const rect = svgEl.getBoundingClientRect();
  let x, y;
  if (isForceLandscapeRotated()) {
    x = ((clientY - rect.top) / rect.height) * lastFpSvgW;
    y = ((rect.right - clientX) / rect.width) * lastFpSvgH;
  } else {
    x = ((clientX - rect.left) / rect.width) * lastFpSvgW;
    y = ((clientY - rect.top) / rect.height) * lastFpSvgH;
  }
  const gridM = Number(ui.fpGridSnapM) || 0;
  if (!rawMode && gridM > 0) {
    const stepPx = Math.max(2, gridM * fpPxPerM(ensureFloorPlan()));
    x = FP_PLAN_LEFT + Math.round((x - FP_PLAN_LEFT) / stepPx) * stepPx;
    y = FP_PLAN_TOP + Math.round((y - FP_PLAN_TOP) / stepPx) * stepPx;
  } else {
    x = Math.round(x);
    y = Math.round(y);
  }
  return {
    x: Math.max(FP_PLAN_LEFT + 8, Math.min(lastFpSvgW - 28, x)),
    y: Math.max(FP_PLAN_TOP + 8, Math.min(lastFpSvgH - 28, y))
  };
}

// Finalize active Polyline Conduit routing draft
function finishFpPolyDraft() {
  const draft = ui.fpPolyDraft;
  ui.fpPolyDraft = null;
  if (!draft || !Array.isArray(draft.pts) || draft.pts.length < 2) {
    renderFloorPlan();
    return;
  }
  const cid = (ui.fpCircuitId && ui.fpCircuitId !== '__new__' && state.circuits.some(c => c.id === ui.fpCircuitId)) ? ui.fpCircuitId : '';
  const newCd = { id: uid('cd'), pts: draft.pts.map(p => ({ x: p.x, y: p.y })), circuitId: cid, style: 'solid', label: '' };
  commitChange(() => {
    ensureFloorPlan().conduits.push(newCd);
  });
  const lenM = conduitLengthMeters(ensureFloorPlan(), newCd);
  selectEntity('fp-conduit', newCd.id, true);
  showToast(`נוסף תוואי צנרת באורך ${lenM.toFixed(2)} מ׳`);
}

// Duplicate selected entity OR entire multi-selection group (Ctrl+D)
function duplicateFpMultiSelection() {
  const fp = ensureFloorPlan();
  if (ui.fpMultiSel && ui.fpMultiSel.length > 0) {
    const nextSel = [];
    commitChange(() => {
      const curFp = ensureFloorPlan();
      ui.fpMultiSel.forEach(it => {
        if (it.kind === 'point') {
          const orig = curFp.points.find(p => p.id === it.id);
          if (orig) {
            const cp = { ...orig, id: uid('pt'), x: Math.min(FP_W - 36, orig.x + 28), y: Math.min(FP_H - 36, orig.y + 28) };
            curFp.points.push(cp);
            nextSel.push({ kind: 'point', id: cp.id });
          }
        } else if (it.kind === 'furn') {
          const orig = curFp.furniture.find(f => f.id === it.id);
          if (orig) {
            const cp = { ...orig, id: uid('fn'), x: Math.min(FP_W - 36 - orig.w, orig.x + 28), y: Math.min(FP_H - 36 - orig.h, orig.y + 28) };
            curFp.furniture.push(cp);
            nextSel.push({ kind: 'furn', id: cp.id });
          }
        } else if (it.kind === 'room') {
          const orig = curFp.rooms.find(r => r.id === it.id);
          if (orig) {
            const cp = { ...orig, id: uid('rm'), x: Math.min(FP_W - 36 - orig.w, orig.x + 28), y: Math.min(FP_H - 36 - orig.h, orig.y + 28) };
            curFp.rooms.push(cp);
            nextSel.push({ kind: 'room', id: cp.id });
          }
        } else if (it.kind === 'note') {
          const orig = curFp.notes.find(n => n.id === it.id);
          if (orig) {
            const cp = { ...orig, id: uid('nt'), x: Math.min(FP_W - 120, orig.x + 24), y: Math.min(FP_H - 36, orig.y + 24) };
            curFp.notes.push(cp);
            nextSel.push({ kind: 'note', id: cp.id });
          }
        }
      });
      ui.fpMultiSel = nextSel;
      ui.selection = { kind: 'fp-multi', id: null };
    });
    showToast(`שוכפלו ${nextSel.length} רכיבים!`);
    return true;
  }
  // Single entity duplicate fallback
  if (ui.selection.kind === 'fp-point') {
    const orig = fp.points.find(p => p.id === ui.selection.id);
    if (!orig) return false;
    commitChange(() => {
      const cp = { ...orig, id: uid('pt'), x: Math.min(FP_W - 36, orig.x + 28), y: Math.min(FP_H - 36, orig.y + 28) };
      ensureFloorPlan().points.push(cp);
      ui.selection = { kind: 'fp-point', id: cp.id };
    });
    showToast('הנקודה שוכפלה');
    return true;
  }
  if (ui.selection.kind === 'fp-furn') {
    const orig = fp.furniture.find(f => f.id === ui.selection.id);
    if (!orig) return false;
    commitChange(() => {
      const cp = { ...orig, id: uid('fn'), x: Math.min(FP_W - 36 - orig.w, orig.x + 28), y: Math.min(FP_H - 36 - orig.h, orig.y + 28) };
      ensureFloorPlan().furniture.push(cp);
      ui.selection = { kind: 'fp-furn', id: cp.id };
    });
    showToast('הריהוט שוכפל');
    return true;
  }
  if (ui.selection.kind === 'fp-room') {
    const orig = fp.rooms.find(r => r.id === ui.selection.id);
    if (!orig) return false;
    commitChange(() => {
      const cp = { ...orig, id: uid('rm'), name: `${orig.name || 'חדר'} (עותק)`, x: Math.min(FP_W - 36 - orig.w, orig.x + 28), y: Math.min(FP_H - 36 - orig.h, orig.y + 28) };
      ensureFloorPlan().rooms.push(cp);
      ui.selection = { kind: 'fp-room', id: cp.id };
    });
    showToast('החדר שוכפל');
    return true;
  }
  return false;
}

// Delete multi-selection group OR active floor plan entity (Delete / Backspace)
function deleteFpMultiSelection() {
  if (ui.fpMultiSel && ui.fpMultiSel.length > 0) {
    const cnt = ui.fpMultiSel.length;
    const ptIds = new Set(ui.fpMultiSel.filter(i => i.kind === 'point').map(i => i.id));
    const fnIds = new Set(ui.fpMultiSel.filter(i => i.kind === 'furn').map(i => i.id));
    const rmIds = new Set(ui.fpMultiSel.filter(i => i.kind === 'room').map(i => i.id));
    const ntIds = new Set(ui.fpMultiSel.filter(i => i.kind === 'note').map(i => i.id));
    closeInspector();
    commitChange(() => {
      const curFp = ensureFloorPlan();
      curFp.points = curFp.points.filter(p => !ptIds.has(p.id));
      curFp.wires = curFp.wires.filter(w => !ptIds.has(w.fromId) && !ptIds.has(w.toId));
      curFp.furniture = curFp.furniture.filter(f => !fnIds.has(f.id));
      curFp.rooms = curFp.rooms.filter(r => !rmIds.has(r.id));
      curFp.notes = curFp.notes.filter(n => !ntIds.has(n.id));
      ui.fpMultiSel = [];
      ui.selection = { kind: 'none', id: null };
    });
    showToast(`נמחקו ${cnt} רכיבים`);
    return true;
  }
  const k = ui.selection.kind, id = ui.selection.id;
  if (!k || !k.startsWith('fp-')) return false;
  closeInspector();
  commitChange(() => {
    const curFp = ensureFloorPlan();
    if (k === 'fp-point') {
      curFp.points = curFp.points.filter(p => p.id !== id);
      curFp.wires = curFp.wires.filter(w => w.fromId !== id && w.toId !== id);
    } else if (k === 'fp-room') curFp.rooms = curFp.rooms.filter(r => r.id !== id);
    else if (k === 'fp-wall') curFp.walls = curFp.walls.filter(w => w.id !== id);
    else if (k === 'fp-opening') curFp.openings = curFp.openings.filter(o => o.id !== id);
    else if (k === 'fp-wire') curFp.wires = curFp.wires.filter(w => w.id !== id);
    else if (k === 'fp-conduit') curFp.conduits = (curFp.conduits || []).filter(c => c.id !== id);
    else if (k === 'fp-furn') curFp.furniture = curFp.furniture.filter(f => f.id !== id);
    else if (k === 'fp-note') curFp.notes = curFp.notes.filter(n => n.id !== id);
    else if (k === 'fp-measure') curFp.measures = curFp.measures.filter(m => m.id !== id);
    ui.selection = { kind: 'none', id: null };
  });
  showToast('הרכיב נמחק');
  return true;
}

// Keyboard precision Nudge (Arrow keys = 5cm, Shift+Arrow = 20cm)
function nudgeFpSelection(dxPx, dyPx) {
  const locks = ui.fpLocks || {};
  if (ui.fpMultiSel && ui.fpMultiSel.length > 0) {
    commitChange(() => {
      const curFp = ensureFloorPlan();
      ui.fpMultiSel.forEach(it => {
        if (it.kind === 'point' && !locks.electrical) {
          const p = curFp.points.find(x => x.id === it.id);
          if (p) { p.x = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28, p.x + dxPx)); p.y = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28, p.y + dyPx)); }
        } else if (it.kind === 'furn' && !locks.furniture) {
          const f = curFp.furniture.find(x => x.id === it.id);
          if (f) { f.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 28 - f.w, f.x + dxPx)); f.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 28 - f.h, f.y + dyPx)); }
        } else if (it.kind === 'room' && !locks.structure) {
          const r = curFp.rooms.find(x => x.id === it.id);
          if (r) { r.x = Math.max(FP_PLAN_LEFT + 4, Math.min(FP_W - 28 - r.w, r.x + dxPx)); r.y = Math.max(FP_PLAN_TOP + 4, Math.min(FP_H - 28 - r.h, r.y + dyPx)); }
        } else if (it.kind === 'note' && !locks.annotations) {
          const n = curFp.notes.find(x => x.id === it.id);
          if (n) { n.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 120, n.x + dxPx)); n.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 36, n.y + dyPx)); }
        }
      });
    });
    return true;
  }
  const k = ui.selection.kind, id = ui.selection.id;
  if (k === 'fp-point' && !locks.electrical) {
    commitChange(() => {
      const curFp = ensureFloorPlan();
      const p = curFp.points.find(x => x.id === id);
      if (!p) return;
      const sn = snapPointToNearestWall(curFp, p.x + dxPx, p.y + dyPx, p.symbol, p.angle || 0);
      p.x = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28, sn.x));
      p.y = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28, sn.y));
      p.angle = sn.angle;
    });
    return true;
  }
  if (k === 'fp-room' && !locks.structure) {
    commitChange(() => {
      const r = ensureFloorPlan().rooms.find(x => x.id === id);
      if (r) { r.x = Math.max(FP_PLAN_LEFT + 4, Math.min(FP_W - 28 - r.w, r.x + dxPx)); r.y = Math.max(FP_PLAN_TOP + 4, Math.min(FP_H - 28 - r.h, r.y + dyPx)); }
    });
    return true;
  }
  if (k === 'fp-furn' && !locks.furniture) {
    commitChange(() => {
      const f = ensureFloorPlan().furniture.find(x => x.id === id);
      if (f) { f.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 28 - f.w, f.x + dxPx)); f.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 28 - f.h, f.y + dyPx)); }
    });
    return true;
  }
  if (k === 'fp-note' && !locks.annotations) {
    commitChange(() => {
      const n = ensureFloorPlan().notes.find(x => x.id === id);
      if (n) { n.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 120, n.x + dxPx)); n.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 36, n.y + dyPx)); }
    });
    return true;
  }
  if (k === 'fp-opening' && !locks.structure) {
    commitChange(() => {
      const curFp = ensureFloorPlan();
      const o = curFp.openings.find(x => x.id === id);
      if (!o) return;
      const sn = snapOpeningToNearestWall(curFp, o.x + dxPx, o.y + dyPx, o.orient);
      o.x = sn.x; o.y = sn.y; o.orient = sn.orient;
    });
    return true;
  }
  return false;
}

// Wall Elevation Modal controller
let activeWallElev = null;
function renderActiveWallElevation() {
  if (!activeWallElev) return;
  const fp = ensureFloorPlan();
  const rm = fp.rooms.find(r => r.id === activeWallElev.roomId);
  if (!rm) return;
  const ceilM = parseFloat(document.getElementById('inp-wall-elev-ceil').value) || 2.7;
  const sideNames = { top: 'קיר צפוני', bottom: 'קיר דרומי', left: 'קיר מערבי', right: 'קיר מזרחי' };
  document.getElementById('wall-elev-title').textContent = `${rm.name || 'חדר'} — ${sideNames[activeWallElev.side] || ''}`;
  document.getElementById('wall-elev-host').innerHTML = generateWallElevationSVG(fp, rm, activeWallElev.side, ceilM);
}
function openWallElevationModal(roomId, side) {
  activeWallElev = { roomId, side: side || 'top' };
  renderActiveWallElevation();
  document.getElementById('wall-elev-modal').classList.remove('hidden');
}

function addFpRoom() {
  const fp = ensureFloorPlan();
  const pxM = fpPxPerM(fp);
  const curArea = computeFloorBuiltAreaM2(fp);
  const remArea = FP_MAX_AREA_M2 - curArea;
  if (remArea < 3) {
    showToast(`הגעת למגבלת ${FP_MAX_AREA_M2} מ"ר לקומה — למבנה גדול יותר הוסף קומה (+ קומה)`);
    return;
  }
  const idx = fp.rooms.length;
  const presets = ['סלון', 'מטבח', 'חדר שינה 1', 'חדר שינה 2', 'אמבטיה', 'ממ"ד', 'מסדרון', 'מרפסת'];
  let wm = 3.6;
  let hm = 3.2;
  if (wm * hm > remArea) {
    const scale = Math.sqrt(remArea / (wm * hm));
    wm = Math.max(1.5, Math.floor(wm * scale * 10) / 10);
    hm = Math.max(1.5, Math.floor(hm * scale * 10) / 10);
  }
  const rw = Math.round(wm * pxM);
  const rh = Math.round(hm * pxM);
  const col = idx % 3;
  const row = Math.floor(idx / 3) % 3;
  const rx = Math.min(FP_W - 28 - rw, FP_PLAN_LEFT + 70 + col * (rw + 24));
  const ry = Math.min(FP_H - 28 - rh, FP_PLAN_TOP + 70 + row * (rh + 24));
  const newRoom = {
    id: uid('rm'),
    name: presets[idx] || `חדר ${idx + 1}`,
    x: Math.max(FP_PLAN_LEFT + 12, rx),
    y: Math.max(FP_PLAN_TOP + 12, ry),
    w: rw,
    h: rh
  };
  commitChange(() => {
    ensureFloorPlan().rooms.push(newRoom);
  });
  showToast(`נוסף חדר "${newRoom.name}" (${(wm * hm).toFixed(1)} מ"ר) — חפיפה עם חדר אחר תסיר את הקיר ביניהם`);
}

const fpPointers = new Map();
let fpAction = null;
let fpPinchDist = 0, fpPinchZoom = 1, fpPinchMidX = 0, fpPinchMidY = 0, fpPinchPanX = 0, fpPinchPanY = 0;

function getFpPinchMetrics() {
  const pts = Array.from(fpPointers.values());
  const mid = toLocalPoint(fpViewport, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
  return {
    dist: Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
    midX: mid.x,
    midY: mid.y
  };
}

fpViewport.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  fpPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (fpPointers.size === 2) {
    fpAction = null;
    const m = getFpPinchMetrics();
    fpPinchDist = m.dist;
    fpPinchZoom = ui.fpZoom;
    fpPinchMidX = m.midX;
    fpPinchMidY = m.midY;
    fpPinchPanX = ui.fpPanX;
    fpPinchPanY = ui.fpPanY;
    return;
  }

  // Spacebar held = temporary Pan from ANY tool (like AutoCAD/Figma)!
  if (ui.fpSpacePan) {
    fpAction = { type: 'pan', startX: e.clientX, startY: e.clientY, panX: ui.fpPanX, panY: ui.fpPanY, moved: false };
    fpViewport.classList.add('grabbing');
    return;
  }

  const svgPt = fpClientToSvg(e.clientX, e.clientY);
  const fp = ensureFloorPlan();

  if (ui.fpTool === 'place') {
    const symObj = FP_SYMBOLS.find(s => s.id === ui.fpSymbol) || FP_SYMBOLS[0];
    const snapped = snapPointToNearestWall(fp, svgPt.x, svgPt.y, symObj.id, 0);
    let targetCircId = ui.fpCircuitId;
    let autoCreated = null;
    if (!targetCircId || targetCircId === '__new__' || targetCircId === 'none' || !state.circuits.some(c => c.id === targetCircId)) {
      const room = findRoomAtPoint(fp, snapped.x, snapped.y) || findRoomAtPoint(fp, svgPt.x, svgPt.y);
      autoCreated = buildCircuitFromFpPoint(symObj.id, room ? room.name : '');
      targetCircId = autoCreated.id;
    }
    const newPt = {
      id: uid('pt'),
      x: snapped.x,
      y: snapped.y,
      angle: snapped.angle || 0,
      height: symObj.defH || '',
      symbol: symObj.id,
      circuitId: targetCircId,
      label: ''
    };
    commitChange(() => {
      if (autoCreated) state.circuits.push(autoCreated);
      ensureFloorPlan().points.push(newPt);
    });
    if (autoCreated) {
      ui.fpCircuitId = autoCreated.id;
      syncFpCircuitSelect();
      showToast(`נוצר מעגל Q${state.circuits.length} (${autoCreated.name}) בלוח והוצב בתכנית`);
    } else {
      const cIdx = state.circuits.findIndex(c => c.id === targetCircId);
      showToast(`הוצב ${symObj.short} על מעגל Q${cIdx + 1}`);
    }
    return;
  }

  if (ui.fpTool === 'conduit') {
    let vx = svgPt.x, vy = svgPt.y;
    if (ui.fpPolyDraft && ui.fpPolyDraft.pts.length > 0) {
      const prev = ui.fpPolyDraft.pts[ui.fpPolyDraft.pts.length - 1];
      const oc = applyOrthoConstraint(prev.x, prev.y, vx, vy, ui.fpOrtho || e.shiftKey);
      vx = oc.x; vy = oc.y;
    }
    const ep = snapWallEndpoint(fp, vx, vy, null);
    vx = ep.x; vy = ep.y;
    if (!ui.fpPolyDraft) {
      ui.fpPolyDraft = { pts: [{ x: vx, y: vy }], curX: vx, curY: vy, snapPt: ep.snapped ? ep : null };
      showToast('נקודה 1 נוספה — המשך ללחוץ לנקודות שבירה, לחיצה כפולה או Enter לסיום');
    } else {
      const last = ui.fpPolyDraft.pts[ui.fpPolyDraft.pts.length - 1];
      if (Math.hypot(vx - last.x, vy - last.y) < 10 && ui.fpPolyDraft.pts.length >= 2) {
        finishFpPolyDraft();
        return;
      }
      ui.fpPolyDraft.pts.push({ x: vx, y: vy });
      ui.fpPolyDraft.curX = vx;
      ui.fpPolyDraft.curY = vy;
    }
    renderFloorPlan();
    return;
  }

  if (ui.fpTool === 'wire') {
    const ptEl = e.target.closest && e.target.closest('[data-fp-kind="point"]');
    if (!ptEl) {
      if (ui.fpWireFromId) {
        ui.fpWireFromId = null;
        renderFloorPlan();
        showToast('בוטלה בחירת נקודת ההתחלה לקו הפיקוד');
      } else {
        showToast('לחץ על נקודת מפסק ואז על גוף תאורה לחיבור קו פיקוד');
      }
      return;
    }
    const ptId = ptEl.getAttribute('data-fp-id');
    if (!ui.fpWireFromId) {
      ui.fpWireFromId = ptId;
      renderFloorPlan();
      showToast('בחר נקודת יעד (לדוגמה גוף תאורה) להשלמת קו הפיקוד');
    } else if (ui.fpWireFromId === ptId) {
      ui.fpWireFromId = null;
      renderFloorPlan();
    } else {
      const fromId = ui.fpWireFromId;
      const toId = ptId;
      const exists = fp.wires.some(w => (w.fromId === fromId && w.toId === toId) || (w.fromId === toId && w.toId === fromId));
      ui.fpWireFromId = null;
      if (exists) {
        renderFloorPlan();
        showToast('כבר קיים קו פיקוד בין שתי נקודות אלו');
      } else {
        commitChange(() => {
          ensureFloorPlan().wires.push({ id: uid('wr'), fromId, toId, bow: 1 });
        });
        showToast('חובר קו פיקוד מקושת!');
      }
    }
    return;
  }

  if (ui.fpTool === 'opening') {
    const snapped = snapOpeningToNearestWall(fp, svgPt.x, svgPt.y, 'h');
    const pxM = fpPxPerM(fp);
    const defLensM = { door: 0.80, window: 1.20, opening: 1.60 };
    const typeNames = { door: 'דלת', window: 'חלון', opening: 'פתח מעבר' };
    const newOp = {
      id: uid('op'),
      type: ui.fpOpeningType || 'door',
      x: snapped.x,
      y: snapped.y,
      len: Math.round((defLensM[ui.fpOpeningType] || 0.80) * pxM),
      orient: snapped.orient,
      flip: 1
    };
    commitChange(() => {
      ensureFloorPlan().openings.push(newOp);
    });
    showToast(`נוסף ${typeNames[newOp.type] || 'פתח'} על הקיר`);
    return;
  }

  if (ui.fpTool === 'furn') {
    const typeKey = ui.fpFurnType || 'kitchen';
    const def = FP_FURN_DEFS[typeKey] || FP_FURN_DEFS.kitchen;
    const pxM = fpPxPerM(fp);
    const fw = Math.round((def.wM || (def.w / FP_DEFAULT_PX_PER_M)) * pxM);
    const fh = Math.round((def.hM || (def.h / FP_DEFAULT_PX_PER_M)) * pxM);
    const fx = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28 - fw, Math.round(svgPt.x - fw / 2)));
    const fy = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28 - fh, Math.round(svgPt.y - fh / 2)));
    const newFn = { id: uid('fn'), type: typeKey, x: fx, y: fy, w: fw, h: fh, rot: 0 };
    commitChange(() => {
      ensureFloorPlan().furniture.push(newFn);
    });
    showToast(`נוסף ${def.label} — עבור ל"בחר" לגרירה או סיבוב`);
    return;
  }

  if (ui.fpTool === 'note') {
    const newNt = {
      id: uid('nt'),
      x: Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 140, svgPt.x)),
      y: Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 42, svgPt.y)),
      text: 'הערת ביצוע',
      accent: 'info'
    };
    commitChange(() => {
      ensureFloorPlan().notes.push(newNt);
    });
    selectEntity('fp-note', newNt.id, true);
    showToast('נוספה הערה — ערוך את הטקסט במאפיינים');
    return;
  }

  if (ui.fpTool === 'wall') {
    const ep = snapWallEndpoint(fp, svgPt.x, svgPt.y, null);
    fpAction = { type: 'draw-wall', x1: ep.x, y1: ep.y, x2: ep.x, y2: ep.y, snapPt: ep.snapped ? ep : null };
    return;
  }

  if (ui.fpTool === 'measure') {
    const ep = snapWallEndpoint(fp, svgPt.x, svgPt.y, null);
    fpAction = { type: 'draw-measure', x1: ep.x, y1: ep.y, x2: ep.x, y2: ep.y, snapPt: ep.snapped ? ep : null };
    return;
  }

  if (ui.fpTool === 'calibrate') {
    fpAction = { type: 'draw-calibrate', x1: svgPt.x, y1: svgPt.y, x2: svgPt.x, y2: svgPt.y };
    return;
  }

  if (ui.fpTool === 'box') {
    fpAction = { type: 'box-select', x1: svgPt.x, y1: svgPt.y, x2: svgPt.x, y2: svgPt.y };
    return;
  }

  const locks = ui.fpLocks || {};

  // Draggable Bezier control handle on selected switch command wire
  const wireHandleEl = e.target.closest && e.target.closest('[data-fp-wire-handle]');
  if (wireHandleEl && !locks.electrical) {
    const id = wireHandleEl.getAttribute('data-fp-wire-handle');
    fpAction = { type: 'drag-wire-handle', id, startSvgX: svgPt.x, startSvgY: svgPt.y, moved: false, snapshot: JSON.stringify(state) };
    return;
  }

  const resizeEl = e.target.closest && e.target.closest('[data-fp-resize]');
  if (resizeEl && !locks.structure) {
    const id = resizeEl.getAttribute('data-fp-resize');
    const rm = fp.rooms.find(r => r.id === id);
    if (rm) {
      fpAction = { type: 'resize-room', id, startSvgX: svgPt.x, startSvgY: svgPt.y, origW: rm.w, origH: rm.h, moved: false, snapshot: JSON.stringify(state) };
      return;
    }
  }

  const itemEl = e.target.closest && e.target.closest('[data-fp-kind]');
  if (itemEl) {
    const kind = itemEl.getAttribute('data-fp-kind');
    const id = itemEl.getAttribute('data-fp-id');
    const isUnlocked =
      ((kind === 'point' || kind === 'panel' || kind === 'wire' || kind === 'conduit') && !locks.electrical) ||
      ((kind === 'opening' || kind === 'room' || kind === 'wall') && !locks.structure) ||
      (kind === 'furn' && !locks.furniture) ||
      ((kind === 'note' || kind === 'measure') && !locks.annotations);

    // Shift+Click toggles multi-selection for points/furn/rooms/notes!
    if (e.shiftKey && isUnlocked && ['point', 'furn', 'room', 'note'].includes(kind)) {
      if (!Array.isArray(ui.fpMultiSel)) ui.fpMultiSel = [];
      // Pull in current single selection if starting a multi-select
      if (ui.fpMultiSel.length === 0 && ui.selection.id && ['fp-point', 'fp-furn', 'fp-room', 'fp-note'].includes(ui.selection.kind)) {
        ui.fpMultiSel.push({ kind: ui.selection.kind.replace('fp-', ''), id: ui.selection.id });
      }
      const exIdx = ui.fpMultiSel.findIndex(m => m.kind === kind && m.id === id);
      if (exIdx >= 0) ui.fpMultiSel.splice(exIdx, 1);
      else ui.fpMultiSel.push({ kind, id });
      if (ui.fpMultiSel.length >= 2) {
        ui.selection = { kind: 'fp-multi', id: null };
        renderAll();
        openInspector();
      } else if (ui.fpMultiSel.length === 1) {
        const only = ui.fpMultiSel[0];
        ui.fpMultiSel = [];
        selectEntity(`fp-${only.kind}`, only.id, true);
      } else {
        ui.selection = { kind: 'none', id: null };
        closeInspector();
        renderAll();
      }
      return;
    }

    // If clicking an item already inside multi-selection (>= 2 items), drag the ENTIRE group together!
    if (isUnlocked && Array.isArray(ui.fpMultiSel) && ui.fpMultiSel.length >= 2 && ui.fpMultiSel.some(m => m.kind === kind && m.id === id)) {
      const origItems = ui.fpMultiSel.map(m => {
        if (m.kind === 'point') { const p = fp.points.find(x => x.id === m.id); return p ? { kind: 'point', id: m.id, x: p.x, y: p.y } : null; }
        if (m.kind === 'furn') { const f = fp.furniture.find(x => x.id === m.id); return f ? { kind: 'furn', id: m.id, x: f.x, y: f.y } : null; }
        if (m.kind === 'room') { const r = fp.rooms.find(x => x.id === m.id); return r ? { kind: 'room', id: m.id, x: r.x, y: r.y } : null; }
        if (m.kind === 'note') { const n = fp.notes.find(x => x.id === m.id); return n ? { kind: 'note', id: m.id, x: n.x, y: n.y } : null; }
        return null;
      }).filter(Boolean);
      fpAction = { type: 'drag-multi', startSvgX: svgPt.x, startSvgY: svgPt.y, origItems, moved: false, snapshot: JSON.stringify(state) };
      return;
    }

    // Clear multi-select on normal click on a single item
    if (isUnlocked && ui.fpMultiSel && ui.fpMultiSel.length > 0) {
      ui.fpMultiSel = [];
    }

    if (kind === 'point' && !locks.electrical) {
      const pt = fp.points.find(p => p.id === id);
      if (pt) {
        fpAction = { type: 'drag-point', id, startSvgX: svgPt.x, startSvgY: svgPt.y, origX: pt.x, origY: pt.y, origAngle: pt.angle || 0, moved: false, snapshot: JSON.stringify(state) };
        return;
      }
    } else if (kind === 'point' && locks.electrical && ui.fieldMode === true && ui.fpTool === 'select') {
      const pt = fp.points.find(p => p.id === id);
      if (pt) {
        fpAction = { type: 'field-tap-point', id, startSvgX: svgPt.x, startSvgY: svgPt.y, moved: false };
        return;
      }
    } else if (kind === 'opening' && !locks.structure) {
      const op = fp.openings.find(o => o.id === id);
      if (op) {
        fpAction = { type: 'drag-opening', id, startSvgX: svgPt.x, startSvgY: svgPt.y, origX: op.x, origY: op.y, origOrient: op.orient, moved: false, snapshot: JSON.stringify(state) };
        return;
      }
    } else if (kind === 'furn' && !locks.furniture) {
      const fn = fp.furniture.find(f => f.id === id);
      if (fn) {
        fpAction = { type: 'drag-furn', id, startSvgX: svgPt.x, startSvgY: svgPt.y, origX: fn.x, origY: fn.y, moved: false, snapshot: JSON.stringify(state) };
        return;
      }
    } else if (kind === 'note' && !locks.annotations) {
      const nt = fp.notes.find(n => n.id === id);
      if (nt) {
        fpAction = { type: 'drag-note', id, startSvgX: svgPt.x, startSvgY: svgPt.y, origX: nt.x, origY: nt.y, moved: false, snapshot: JSON.stringify(state) };
        return;
      }
    } else if (kind === 'panel' && !locks.electrical) {
      fpAction = { type: 'drag-panel', startSvgX: svgPt.x, startSvgY: svgPt.y, origX: fp.panelPos.x, origY: fp.panelPos.y, moved: false, snapshot: JSON.stringify(state) };
      return;
    } else if (kind === 'room' && !locks.structure) {
      const rm = fp.rooms.find(r => r.id === id);
      if (rm) {
        fpAction = { type: 'drag-room', id, startSvgX: svgPt.x, startSvgY: svgPt.y, origX: rm.x, origY: rm.y, moved: false, snapshot: JSON.stringify(state) };
        return;
      }
    } else if (kind === 'measure' && !locks.annotations) {
      selectEntity('fp-measure', id, true);
      return;
    } else if (kind === 'wire' && !locks.electrical) {
      selectEntity('fp-wire', id, true);
      return;
    } else if (kind === 'conduit' && !locks.electrical) {
      selectEntity('fp-conduit', id, true);
      return;
    } else if (kind === 'wall' && !locks.structure) {
      selectEntity('fp-wall', id, true);
      return;
    }
  }

  // Shift+Drag in select mode starts marquee Box Select!
  if (e.shiftKey && ui.fpTool === 'select') {
    fpAction = { type: 'box-select', x1: svgPt.x, y1: svgPt.y, x2: svgPt.x, y2: svgPt.y };
    return;
  }

  fpAction = { type: 'pan', startX: e.clientX, startY: e.clientY, panX: ui.fpPanX, panY: ui.fpPanY, moved: false };
  fpViewport.classList.add('grabbing');
});

// Double-click finishes active Polyline Conduit routing
fpViewport.addEventListener('dblclick', (e) => {
  if (ui.fpTool === 'conduit' && ui.fpPolyDraft && ui.fpPolyDraft.pts.length >= 2) {
    e.preventDefault();
    finishFpPolyDraft();
  }
});

// 60fps Lightweight CAD Crosshair + Live X,Y Meters Coordinate Readout + Polyline Hover Preview
const fpCrossH = document.getElementById('fp-crosshair-h');
const fpCrossV = document.getElementById('fp-crosshair-v');
const fpCoordBadge = document.getElementById('fp-coord-badge');
fpViewport.addEventListener('pointermove', (e) => {
  if (ui.view !== 'floorplan') return;
  const showCross = ['place', 'wall', 'conduit', 'measure', 'calibrate', 'box'].includes(ui.fpTool) && !ui.fpSpacePan;
  if (fpCrossH && fpCrossV) {
    fpCrossH.classList.toggle('hidden', !showCross);
    fpCrossV.classList.toggle('hidden', !showCross);
    if (showCross) {
      const local = toLocalPoint(fpViewport, e.clientX, e.clientY);
      fpCrossH.style.top = `${Math.round(local.y)}px`;
      fpCrossV.style.left = `${Math.round(local.x)}px`;
    }
  }
  const svgPt = fpClientToSvg(e.clientX, e.clientY);
  const fp = ensureFloorPlan();
  if (fpCoordBadge) {
    const pxM = fpPxPerM(fp);
    const xm = Math.max(0, (svgPt.x - FP_PLAN_LEFT) / pxM).toFixed(2);
    const ym = Math.max(0, (svgPt.y - FP_PLAN_TOP) / pxM).toFixed(2);
    fpCoordBadge.textContent = `X: ${xm}m  Y: ${ym}m`;
  }
  // Live rubber-band preview while drawing polyline conduit
  if (ui.fpTool === 'conduit' && ui.fpPolyDraft && ui.fpPolyDraft.pts.length > 0 && !fpAction) {
    const prev = ui.fpPolyDraft.pts[ui.fpPolyDraft.pts.length - 1];
    const oc = applyOrthoConstraint(prev.x, prev.y, svgPt.x, svgPt.y, ui.fpOrtho || e.shiftKey);
    const ep = snapWallEndpoint(fp, oc.x, oc.y, null);
    ui.fpPolyDraft.curX = ep.x;
    ui.fpPolyDraft.curY = ep.y;
    ui.fpPolyDraft.snapPt = ep.snapped ? ep : null;
    renderFloorPlan();
  }
});
fpViewport.addEventListener('pointerleave', () => {
  if (fpCrossH) fpCrossH.classList.add('hidden');
  if (fpCrossV) fpCrossV.classList.add('hidden');
});

window.addEventListener('pointermove', (e) => {
  if (!fpPointers.has(e.pointerId)) return;
  fpPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (fpPointers.size === 2) {
    const m = getFpPinchMetrics();
    const newZoom = Math.max(fpBaseZoom, Math.min(fpBaseZoom * 3, fpPinchZoom * (m.dist / fpPinchDist)));
    const ratio = newZoom / fpPinchZoom;
    ui.fpZoom = newZoom;
    ui.fpPanX = m.midX - (fpPinchMidX - fpPinchPanX) * ratio;
    ui.fpPanY = m.midY - (fpPinchMidY - fpPinchPanY) * ratio;
    applyFpTransform();
    return;
  }

  if (!fpAction) return;
  if (fpAction.type === 'pan') {
    const d = toLocalDelta(e.clientX - fpAction.startX, e.clientY - fpAction.startY);
    if (Math.abs(d.dx) > 4 || Math.abs(d.dy) > 4) fpAction.moved = true;
    if (fpAction.moved) {
      ui.fpPanX = fpAction.panX + d.dx;
      ui.fpPanY = fpAction.panY + d.dy;
      applyFpTransform();
    }
    return;
  }

  const svgPt = fpClientToSvg(e.clientX, e.clientY);
  const fp = ensureFloorPlan();

  if (fpAction.type === 'box-select') {
    fpAction.x2 = svgPt.x;
    fpAction.y2 = svgPt.y;
    renderFloorPlan(fpAction);
    return;
  }

  if (fpAction.type === 'draw-wall' || fpAction.type === 'draw-measure' || fpAction.type === 'draw-calibrate') {
    let x2 = svgPt.x;
    let y2 = svgPt.y;
    if (ui.fpOrtho || e.shiftKey) {
      const oc = applyOrthoConstraint(fpAction.x1, fpAction.y1, x2, y2, true);
      x2 = oc.x; y2 = oc.y;
    } else {
      if (Math.abs(x2 - fpAction.x1) < 12) x2 = fpAction.x1;
      else if (Math.abs(y2 - fpAction.y1) < 12) y2 = fpAction.y1;
    }
    if (fpAction.type === 'draw-wall' || fpAction.type === 'draw-measure') {
      const ep = snapWallEndpoint(fp, x2, y2, null);
      x2 = ep.x; y2 = ep.y;
      fpAction.snapPt = ep.snapped ? ep : null;
    }
    fpAction.x2 = x2;
    fpAction.y2 = y2;
    renderFloorPlan(fpAction);
    return;
  }

  const dx = svgPt.x - fpAction.startSvgX;
  const dy = svgPt.y - fpAction.startSvgY;
  if (Math.abs(dx) >= 4 || Math.abs(dy) >= 4) fpAction.moved = true;
  if (!fpAction.moved) return;

  if (fpAction.type === 'drag-wire-handle') {
    const wr = fp.wires.find(w => w.id === fpAction.id);
    if (wr) {
      wr.cx = svgPt.x;
      wr.cy = svgPt.y;
      renderFloorPlan();
    }
  } else if (fpAction.type === 'drag-multi') {
    const locks = ui.fpLocks || {};
    fpAction.origItems.forEach(it => {
      if (it.kind === 'point' && !locks.electrical) {
        const p = fp.points.find(x => x.id === it.id);
        if (p) { p.x = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28, it.x + dx)); p.y = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28, it.y + dy)); }
      } else if (it.kind === 'furn' && !locks.furniture) {
        const f = fp.furniture.find(x => x.id === it.id);
        if (f) { f.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 28 - f.w, it.x + dx)); f.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 28 - f.h, it.y + dy)); }
      } else if (it.kind === 'room' && !locks.structure) {
        const r = fp.rooms.find(x => x.id === it.id);
        if (r) { r.x = Math.max(FP_PLAN_LEFT + 4, Math.min(FP_W - 28 - r.w, it.x + dx)); r.y = Math.max(FP_PLAN_TOP + 4, Math.min(FP_H - 28 - r.h, it.y + dy)); }
      } else if (it.kind === 'note' && !locks.annotations) {
        const n = fp.notes.find(x => x.id === it.id);
        if (n) { n.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 120, it.x + dx)); n.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 36, it.y + dy)); }
      }
    });
    renderFloorPlan();
  } else if (fpAction.type === 'drag-point') {
    const pt = fp.points.find(p => p.id === fpAction.id);
    if (pt) {
      const rawX = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28, fpAction.origX + dx));
      const rawY = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28, fpAction.origY + dy));
      const snapped = snapPointToNearestWall(fp, rawX, rawY, pt.symbol, fpAction.origAngle || 0);
      const smart = computeSmartSnap(fp, snapped.x, snapped.y, [pt.id], snapped.wallSeg);
      pt.x = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28, smart.x));
      pt.y = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28, smart.y));
      pt.angle = snapped.angle;
      const draftObj = (snapped.wallSeg || smart.guides.length > 0)
        ? { type: snapped.wallSeg ? 'drag-guide' : 'smart-guides', x: pt.x, y: pt.y, wallSeg: snapped.wallSeg, guides: smart.guides }
        : null;
      renderFloorPlan(draftObj);
    }
  } else if (fpAction.type === 'drag-opening') {
    const op = fp.openings.find(o => o.id === fpAction.id);
    if (op) {
      const snapped = snapOpeningToNearestWall(fp, fpAction.origX + dx, fpAction.origY + dy, fpAction.origOrient);
      op.x = Math.max(FP_PLAN_LEFT + 8, Math.min(FP_W - 28, snapped.x));
      op.y = Math.max(FP_PLAN_TOP + 8, Math.min(FP_H - 28, snapped.y));
      op.orient = snapped.orient;
      renderFloorPlan();
    }
  } else if (fpAction.type === 'drag-furn') {
    const fn = fp.furniture.find(f => f.id === fpAction.id);
    if (fn) {
      const cx = fpAction.origX + dx + fn.w / 2;
      const cy = fpAction.origY + dy + fn.h / 2;
      const smart = computeSmartSnap(fp, cx, cy, [], null);
      fn.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 28 - fn.w, Math.round(smart.x - fn.w / 2)));
      fn.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 28 - fn.h, Math.round(smart.y - fn.h / 2)));
      renderFloorPlan(smart.guides.length > 0 ? { type: 'smart-guides', guides: smart.guides } : null);
    }
  } else if (fpAction.type === 'drag-note') {
    const nt = fp.notes.find(n => n.id === fpAction.id);
    if (nt) {
      nt.x = Math.max(FP_PLAN_LEFT + 6, Math.min(FP_W - 120, fpAction.origX + dx));
      nt.y = Math.max(FP_PLAN_TOP + 6, Math.min(FP_H - 36, fpAction.origY + dy));
      renderFloorPlan();
    }
  } else if (fpAction.type === 'drag-panel') {
    fp.panelPos.x = Math.max(FP_PLAN_LEFT + 28, Math.min(FP_W - 48, fpAction.origX + dx));
    fp.panelPos.y = Math.max(FP_PLAN_TOP + 18, Math.min(FP_H - 48, fpAction.origY + dy));
    renderFloorPlan();
  } else if (fpAction.type === 'drag-room') {
    const rm = fp.rooms.find(r => r.id === fpAction.id);
    if (rm) {
      const rawX = Math.max(FP_PLAN_LEFT + 4, Math.min(FP_W - 28 - rm.w, fpAction.origX + dx));
      const rawY = Math.max(FP_PLAN_TOP + 4, Math.min(FP_H - 28 - rm.h, fpAction.origY + dy));
      const sn = snapRoomEdges(fp, rm.id, rawX, rawY, rm.w, rm.h, false);
      rm.x = Math.max(FP_PLAN_LEFT + 4, Math.min(FP_W - 28 - rm.w, sn.x));
      rm.y = Math.max(FP_PLAN_TOP + 4, Math.min(FP_H - 28 - rm.h, sn.y));
      renderFloorPlan();
    }
  } else if (fpAction.type === 'resize-room') {
    const rm = fp.rooms.find(r => r.id === fpAction.id);
    if (rm) {
      const pxM = fpPxPerM(fp);
      const rawW = Math.max(60, Math.min(FP_W - 28 - rm.x, fpAction.origW + dx));
      const rawH = Math.max(60, Math.min(FP_H - 28 - rm.y, fpAction.origH + dy));
      const sn = snapRoomEdges(fp, rm.id, rm.x, rm.y, rawW, rawH, true);
      let nextW = Math.max(60, Math.min(FP_W - 28 - rm.x, sn.w));
      let nextH = Math.max(60, Math.min(FP_H - 28 - rm.y, sn.h));
      const otherArea = computeFloorBuiltAreaM2(fp, rm.id);
      const maxAreaPx2 = Math.max(60 * 60, (FP_MAX_AREA_M2 - otherArea) * pxM * pxM);
      if (nextW * nextH > maxAreaPx2) {
        const ratio = Math.sqrt(maxAreaPx2 / (nextW * nextH));
        nextW = Math.max(60, Math.floor(nextW * ratio));
        nextH = Math.max(60, Math.floor(nextH * ratio));
      }
      rm.w = nextW;
      rm.h = nextH;
      renderFloorPlan();
    }
  }
});

function onFpPointerEnd(e) {
  if (!fpPointers.has(e.pointerId)) return;
  fpPointers.delete(e.pointerId);

  if (fpPointers.size === 0) {
    fpViewport.classList.remove('grabbing');
    const act = fpAction;
    fpAction = null;
    if (!act) return;

    if (act.type === 'box-select') {
      const x1 = Math.min(act.x1, act.x2), x2 = Math.max(act.x1, act.x2);
      const y1 = Math.min(act.y1, act.y2), y2 = Math.max(act.y1, act.y2);
      const fp = ensureFloorPlan();
      const locks = ui.fpLocks || {};
      const vis = ui.fpVis || {};
      const found = [];
      if (x2 - x1 >= 8 || y2 - y1 >= 8) {
        if (!locks.electrical) {
          fp.points.forEach(p => { if (p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2) found.push({ kind: 'point', id: p.id }); });
        }
        if (!locks.furniture && vis.furniture !== false) {
          fp.furniture.forEach(f => {
            const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
            if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2) found.push({ kind: 'furn', id: f.id });
          });
        }
        if (!locks.annotations && vis.annotations !== false) {
          fp.notes.forEach(n => { if (n.x >= x1 && n.x <= x2 && n.y >= y1 && n.y <= y2) found.push({ kind: 'note', id: n.id }); });
        }
        if (!locks.structure) {
          fp.rooms.forEach(r => { if (r.x >= x1 && r.x + r.w <= x2 && r.y >= y1 && r.y + r.h <= y2) found.push({ kind: 'room', id: r.id }); });
        }
      }
      if (found.length >= 2) {
        ui.fpMultiSel = found;
        ui.selection = { kind: 'fp-multi', id: null };
        if (ui.fpTool === 'box') setFpTool('select');
        renderAll();
        openInspector();
        showToast(`נבחרו ${found.length} רכיבים — גרור יחד או השתמש בפעולות הקבוצתיות`);
      } else if (found.length === 1) {
        ui.fpMultiSel = [];
        if (ui.fpTool === 'box') setFpTool('select');
        selectEntity(`fp-${found[0].kind}`, found[0].id, true);
      } else {
        ui.fpMultiSel = [];
        renderFloorPlan();
      }
      return;
    }

    if (act.type === 'draw-wall') {
      if (Math.hypot(act.x2 - act.x1, act.y2 - act.y1) >= 20) {
        commitChange(() => {
          ensureFloorPlan().walls.push({ id: uid('wl'), x1: act.x1, y1: act.y1, x2: act.x2, y2: act.y2 });
        });
        showToast('נוסף קיר פנימי');
      } else {
        renderFloorPlan();
      }
      return;
    }

    if (act.type === 'draw-measure') {
      const dPx = Math.hypot(act.x2 - act.x1, act.y2 - act.y1);
      if (dPx >= 15) {
        const lenM = (dPx / fpPxPerM(ensureFloorPlan())).toFixed(2);
        commitChange(() => {
          ensureFloorPlan().measures.push({ id: uid('ms'), x1: act.x1, y1: act.y1, x2: act.x2, y2: act.y2 });
        });
        showToast(`נוספה מדידה: ${lenM} מ׳`);
      } else {
        renderFloorPlan();
      }
      return;
    }

    if (act.type === 'draw-calibrate') {
      const dPx = Math.hypot(act.x2 - act.x1, act.y2 - act.y1);
      if (dPx >= 20) {
        const curGuess = (dPx / fpPxPerM(ensureFloorPlan())).toFixed(1);
        openUprightPrompt({
          title: 'כיול קנה מידה',
          label: 'מה האורך האמיתי של הקטע שסימנת (במטרים)?',
          defaultValue: curGuess,
          inputType: 'number',
          placeholder: 'לדוגמה: 4.5',
          onConfirm: (ans) => {
            const realM = ans !== null ? parseFloat(String(ans).replace(',', '.')) : NaN;
            if (isFinite(realM) && realM >= 0.2 && realM <= 100) {
              const newPxPerM = Math.max(8, Math.min(300, dPx / realM));
              commitChange(() => {
                ensureFloorPlan().pxPerMeter = Math.round(newPxPerM * 10) / 10;
              });
              showToast(`קנה המידה כויל: 1 מ׳ = ${Math.round(newPxPerM)} פיקסלים`);
            }
          }
        });
      }
      setFpTool('select');
      return;
    }

    if (act.type === 'field-tap-point') {
      if (!act.moved && ui.fieldMode === true && ui.fpTool === 'select') {
        const curPt = ensureFloorPlan().points.find(p => p.id === act.id);
        if (curPt) {
          const nextDone = !curPt.fieldDone;
          commitChange(() => {
            const p = ensureFloorPlan().points.find(x => x.id === act.id);
            if (p) p.fieldDone = nextDone;
          });
          showToast(nextDone ? '✓ נקודה סומנה כבוצעה בשטח' : 'בוטל סימון נקודה');
        }
      }
      return;
    }

    if (act.type === 'drag-point' || act.type === 'drag-opening' || act.type === 'drag-furn' || act.type === 'drag-note' || act.type === 'drag-room' || act.type === 'resize-room' || act.type === 'drag-panel' || act.type === 'drag-multi' || act.type === 'drag-wire-handle') {
      if (act.moved && act.snapshot) {
        historyStack.push(act.snapshot);
        if (historyStack.length > 40) historyStack.shift();
        redoStack.length = 0;
        updateUndoRedoButtons();
        renderAll();
      } else if (!act.moved) {
        if (act.type === 'drag-point') {
          if (ui.fieldMode === true && ui.fpTool === 'select') {
            const curPt = ensureFloorPlan().points.find(p => p.id === act.id);
            if (curPt) {
              const nextDone = !curPt.fieldDone;
              commitChange(() => {
                const p = ensureFloorPlan().points.find(x => x.id === act.id);
                if (p) p.fieldDone = nextDone;
              });
              showToast(nextDone ? '✓ נקודה סומנה כבוצעה בשטח' : 'בוטל סימון נקודה');
            }
          } else {
            selectEntity('fp-point', act.id, true);
          }
        }
        else if (act.type === 'drag-opening') selectEntity('fp-opening', act.id, true);
        else if (act.type === 'drag-furn') selectEntity('fp-furn', act.id, true);
        else if (act.type === 'drag-note') selectEntity('fp-note', act.id, true);
        else if (act.type === 'drag-room') selectEntity('fp-room', act.id, true);
        else if (act.type === 'drag-panel') selectEntity('panel', null, true);
        else if (act.type === 'drag-multi') { ui.selection = { kind: 'fp-multi', id: null }; renderAll(); openInspector(); }
      }
    }
  }
}
window.addEventListener('pointerup', onFpPointerEnd);
window.addEventListener('pointercancel', onFpPointerEnd);

fpViewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  const pt = toLocalPoint(fpViewport, e.clientX, e.clientY);
  const prevZoom = ui.fpZoom;
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  ui.fpZoom = Math.max(fpBaseZoom, Math.min(fpBaseZoom * 3, prevZoom * factor));
  ui.fpPanX = pt.x - (pt.x - ui.fpPanX) * (ui.fpZoom / prevZoom);
  ui.fpPanY = pt.y - (pt.y - ui.fpPanY) * (ui.fpZoom / prevZoom);
  applyFpTransform();
}, { passive: false });

// Floor Plan Toolbar Wiring & Left-Sidebar Action Helpers
const FP_TOOLS_WITH_SUBPANEL = new Set(['place', 'wire', 'conduit', 'opening', 'wall', 'furn', 'measure', 'note']);
document.querySelectorAll('.fp-tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tool = btn.getAttribute('data-fp-tool');
    setFpTool(tool);
    if (FP_TOOLS_WITH_SUBPANEL.has(tool)) {
      openToolSubPanel('fp-' + tool);
    } else if (ui.selection && ui.selection.kind === 'tool-sub') {
      closeInspector();
    }
  });
});

function applyFpTemplate(val) {
  if (!val) return;
  const curName = ensureFloorPlan().name;
  if (val === 'clear') {
    commitChange(() => {
      const emptyFl = createEmptyFloorPlan(curName);
      state.floorPlans[state.activeFloorIdx] = emptyFl;
      state.floorPlan = emptyFl;
      ui.selection = { kind: 'none', id: null };
    });
    showToast(`הקומה "${curName}" נוקתה (מעגלי הלוח נשמרו)`);
  } else {
    const tplNames = {
      apt1: 'דירת חדר (~36 מ"ר)',
      apt2: 'דירת 2 חדרים (~58 מ"ר)',
      apt3: 'דירת 3 חדרים (~85 מ"ר)',
      apt4: 'דירת 4 חדרים + ממ"ד (~106 מ"ר)',
      apt5: 'דירת 5 חדרים + ממ"ד (~134 מ"ר)'
    };
    commitChange(() => {
      const built = buildApartmentTemplate(val, curName);
      state.floorPlans[state.activeFloorIdx] = built;
      state.floorPlan = built;
      ui.selection = { kind: 'none', id: null };
    });
    showToast(`נטענה תבנית ${tplNames[val] || 'דירה'} ל"${curName}" — הצב כעת את מעגלי הלוח!`);
  }
  closeInspector();
  requestAnimationFrame(refreshFpForViewport);
}

function switchFpFloor(nextIdx) {
  if (nextIdx === state.activeFloorIdx) return;
  state.activeFloorIdx = nextIdx;
  state.floorPlan = ensureFloorPlans()[nextIdx];
  ui.fpMultiSel = [];
  ui.fpPolyDraft = null;
  ui.fpWireFromId = null;
  renderFloorPlan();
  if (ui.selection && ui.selection.kind === 'tool-sub') renderInspector(analyzePanel());
  requestAnimationFrame(fitFpToViewport);
}

function addNewFpFloor() {
  const fls = ensureFloorPlans();
  const defName = FP_FLOOR_PRESETS[fls.length] || `קומה ${fls.length + 1}`;
  commitChange(() => {
    const newFl = createEmptyFloorPlan(defName);
    state.floorPlans.push(newFl);
    state.activeFloorIdx = state.floorPlans.length - 1;
    state.floorPlan = newFl;
    ui.fpMultiSel = [];
    ui.fpPolyDraft = null;
  });
  showToast(`נוספה קומה "${defName}" (מחוברת לאותו לוח חשמל)`);
  requestAnimationFrame(fitFpToViewport);
}

function renameCurrentFloor() {
  const cur = ensureFloorPlan();
  openUprightPrompt({
    title: 'שינוי שם קומה',
    label: 'הזן שם חדש לקומה / המפלס:',
    defaultValue: cur.name || 'קומת קרקע',
    inputType: 'text',
    placeholder: 'לדוגמה: קומה א׳',
    onConfirm: (nextName) => {
      if (nextName && nextName.trim()) {
        commitChange(() => { ensureFloorPlan().name = nextName.trim().slice(0, 24); });
        showToast(`שם הקומה עודכן ל-"${nextName.trim()}"`);
      }
    }
  });
}

function deleteCurrentFloor() {
  const floors = ensureFloorPlans();
  if (floors.length <= 1) return;
  const curName = floors[state.activeFloorIdx].name;
  commitChange(() => {
    state.floorPlans.splice(state.activeFloorIdx, 1);
    state.activeFloorIdx = Math.max(0, state.activeFloorIdx - 1);
    state.floorPlan = state.floorPlans[state.activeFloorIdx];
  });
  showToast(`הקומה "${curName}" נמחקה`);
  requestAnimationFrame(refreshFpForViewport);
}

function runFpAutoPopulate() {
  const cur = ensureFloorPlan();
  if (!cur.rooms || cur.rooms.length === 0) {
    showToast('הוסף חדרים (או בחר תבנית דירה) כדי לאכלס נקודות חשמל אוטומטית');
    return;
  }
  let res = { roomsPopulated: 0, pointsAdded: 0, wiresAdded: 0 };
  commitChange(() => {
    res = autoPopulateFloorPoints(ensureFloorPlan());
  });
  if (res.pointsAdded === 0) {
    showToast('בכל החדרים בקומה כבר קיימות נקודות (ניתן לאכלס חדר ספציפי דרך חלונית החדר)');
  } else {
    showToast(`אוכלסו ${res.roomsPopulated} חדרים (${res.pointsAdded} נקודות ו-${res.wiresAdded} קווי פיקוד)!`);
  }
}

// Wall Elevation Modal Wiring
document.getElementById('btn-wall-elev-close').addEventListener('click', () => {
  document.getElementById('wall-elev-modal').classList.add('hidden');
});
document.getElementById('wall-elev-modal').addEventListener('click', (e) => {
  if (e.target.id === 'wall-elev-modal') document.getElementById('wall-elev-modal').classList.add('hidden');
});
document.getElementById('inp-wall-elev-ceil').addEventListener('change', renderActiveWallElevation);
document.getElementById('btn-wall-elev-svg').addEventListener('click', () => {
  const host = document.getElementById('wall-elev-host');
  if (!host || !host.innerHTML) return;
  downloadBlob(new Blob([host.innerHTML], { type: 'image/svg+xml;charset=utf-8' }), 'wall_elevation.svg');
  showToast('חזית הקיר הורדה כ-SVG');
});
document.getElementById('fp-checks-btn').addEventListener('click', () => {
  setView('checks');
  const card = document.getElementById('fp-checks-card');
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.getElementById('fp-sync-btn').addEventListener('click', () => {
  const placedIds = new Set(getAllFloorPoints().map(e => e.pt.circuitId).filter(Boolean));
  const nextUnplaced = state.circuits.find(c => c.device !== 'Reserve' && !placedIds.has(c.id));
  if (nextUnplaced) {
    ui.fpCircuitId = nextUnplaced.id;
    ui.fpSymbol = defaultFpSymbolForCircuit(nextUnplaced);
    setFpTool('place');
    openToolSubPanel('fp-place');
    const cIdx = state.circuits.findIndex(c => c.id === nextUnplaced.id);
    showToast(`בחר מיקום בבית עבור מעגל Q${cIdx + 1} — ${nextUnplaced.name}`);
  } else {
    ui.fpCircuitId = '__new__';
    setFpTool('place');
    openToolSubPanel('fp-place');
    showToast('כל מעגלי הלוח מוקמו! לחיצה בתכנית תיצור מעגל חדש בלוח');
  }
});
document.getElementById('input-fp-bg').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxW = 1400, maxH = 1000;
      const ratio = Math.min(1, maxW / (img.naturalWidth || maxW), maxH / (img.naturalHeight || maxH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || maxW) * ratio));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || maxH) * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      commitChange(() => { ensureFloorPlan().bgImage = dataUrl; });
      showToast('תמונת רקע נטענה בהצלחה');
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});
