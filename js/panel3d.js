// ===================================================================================
// v245 — Photorealistic Three.js PBR + Official ABB CAD 3D Panel Viewer (js/panel3d.js)
// Loads real ABB CATIA/STEP engineering models (S200/S201, F204, DS201) with studio
// HDRI reflections (RoomEnvironment), PCF soft shadows, 4x retina dynamic ABB front
// decals, galvanized 35mm DIN rails, slotted Panduit ducts, true 3D cylindrical
// rear-routed wiring with live current-flow pulses, Z-axis explode, and X-Ray mode.
// ===================================================================================

import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';

const panel3dState = {
  active: false,
  yaw: 24,
  pitch: 14,
  explode: 0,
  targetExplode: 0,
  xray: false,
  simFlow: true,
  rafId: null,
  modelsLoaded: false,
  modelsLoading: false,
  needsRebuild: true
};

const PANEL3D_PRESETS = [
  { id: 'front', label: 'חזית',      az: 0,    el: 4,  exp: 0,  distMul: 1.0 },
  { id: 'iso',   label: '3D זווית',  az: 28,   el: 14, exp: 0,  distMul: 1.05 },
  { id: 'exp',   label: 'פירוק Z',   az: 46,   el: 18, exp: 80, distMul: 1.18 },
  { id: 'side',  label: 'מבט צד',    az: 78,   el: 10, exp: 25, distMul: 1.08 },
  { id: 'rear',  label: 'מאחורי DIN', az: 152, el: 14, exp: 15, distMul: 1.12 }
];

// Three.js singleton context
let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let panelRoot = null;
let envRT = null;
let sceneRadius = 260;

// Smooth camera tween target
let camTween = null;

// Cached official ABB GLB templates (normalized in mm: X=width centered, Y=height centered, Z=0 back -> +front)
const ABB_MODEL_URLS = {
  s200_1p:    './assets/models/abb_s200_1p.glb',
  f204:       './assets/models/abb_f204.glb',
  f202:       './assets/models/abb_f202.glb',
  ds201:      './assets/models/abb_ds201.glb',
  ovr_t2_3n:  './assets/models/abb_ovr_t2_3n.glb',
  ovr_t2_1n:  './assets/models/abb_ovr_t2_1n.glb',
  ot63_f3:    './assets/models/abb_ot63_f3.glb',
  xt1_3p:     './assets/models/abb_xt1_3p.glb',
  busbar_12m: './assets/models/abb_busbar_12m.glb'
};
const abbTemplates = {};
const abbLoading = new Set();
let gltfLoader = null;

// Reusable animated current-flow pulse beads along energized 3D wires
let flowPulses = [];
let clickableBreakers = [];
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

// Shared studio PBR materials
const MATS = {
  cabPlate: null,
  cabFrame: null,
  dinSteel: null,
  ductGrey: null,
  brass: null,
  copper: null,
  combWhite: null,
  nBlue: null,
  peGreen: null,
  abbGrey: null,
  abbWhite: null,
  abbBlack: null,
  abbBlue: null,
  abbRed: null,
  distBlue: null
};

function initSharedMaterials() {
  if (MATS.cabPlate) return;
  MATS.cabPlate = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.45 });
  MATS.cabFrame = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.25 });
  MATS.dinSteel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.88 });
  // Procedural slotted Panduit wiring duct texture
  const dc = document.createElement('canvas');
  dc.width = 64; dc.height = 256;
  const dctx = dc.getContext('2d');
  dctx.fillStyle = '#94a3b8';
  dctx.fillRect(0, 0, 64, 256);
  dctx.fillStyle = '#334155';
  for (let y = 8; y < 256; y += 22) {
    dctx.fillRect(4, y, 16, 10);
    dctx.fillRect(44, y, 16, 10);
  }
  dctx.fillStyle = 'rgba(255,255,255,0.22)';
  dctx.fillRect(22, 0, 20, 256);
  const dTex = new THREE.CanvasTexture(dc);
  dTex.wrapS = dTex.wrapT = THREE.RepeatWrapping;
  dTex.repeat.set(1, 3);
  dTex.colorSpace = THREE.SRGBColorSpace;
  MATS.ductGrey = new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.52, metalness: 0.08 });
  MATS.brass    = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.28, metalness: 0.88 });
  MATS.copper   = new THREE.MeshStandardMaterial({ color: 0xc87533, roughness: 0.26, metalness: 0.90 });
  MATS.combWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.40, metalness: 0.05 });
  MATS.nBlue    = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.38, metalness: 0.08 });
  MATS.peGreen  = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.38, metalness: 0.08 });
  MATS.abbGrey  = new THREE.MeshStandardMaterial({ color: 0xe4e8ec, roughness: 0.48, metalness: 0.04 });
  MATS.abbWhite = new THREE.MeshStandardMaterial({ color: 0xf3f6f9, roughness: 0.44, metalness: 0.04 });
  MATS.abbBlack = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.34, metalness: 0.08 });
  MATS.abbBlue  = new THREE.MeshStandardMaterial({ color: 0x0c4a9e, roughness: 0.32, metalness: 0.08 });
  MATS.abbRed   = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.06 });
  MATS.distBlue = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8, roughness: 0.18, metalness: 0.05, transmission: 0.45, transparent: true, opacity: 0.72
  });
}

function initThreeRenderer() {
  if (renderer) return true;
  const canvas = document.getElementById('panel-3d-canvas');
  if (!canvas) return false;

  initSharedMaterials();

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  // Studio environment reflections (HDRI softboxes for realistic metallic screws & DIN rails)
  const pmrem = new THREE.PMREMGenerator(renderer);
  envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();

  // 3-Point Studio CAD Lighting (EPLAN Pro Panel / SolidWorks feel)
  const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x334155, 0.58);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.12);
  keyLight.position.set(240, 320, 420);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 60;
  keyLight.shadow.camera.far = 1400;
  const sDim = 420;
  keyLight.shadow.camera.left = -sDim;
  keyLight.shadow.camera.right = sDim;
  keyLight.shadow.camera.top = sDim;
  keyLight.shadow.camera.bottom = -sDim;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.6;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
  fillLight.position.set(-280, 120, 220);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xfef3c7, 0.45);
  rimLight.position.set(80, -220, -320);
  scene.add(rimLight);

  camera = new THREE.PerspectiveCamera(36, 1.6, 5, 4500);
  camera.position.set(220, 130, 560);

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.78;
  controls.zoomSpeed = 0.95;
  controls.panSpeed = 0.85;
  controls.minDistance = 120;
  controls.maxDistance = 2200;
  controls.target.set(0, 0, 20);
  controls.addEventListener('start', () => { camTween = null; });

  panelRoot = new THREE.Group();
  scene.add(panelRoot);

  // Click-to-toggle breaker in simulation mode
  canvas.addEventListener('pointerdown', e => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', e => {
    if (!panel3dState.active) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist > 6) return;
    handle3DClick(e, canvas);
  });

  // Preload core S200 + Busbar immediately; all other ABB families lazy-load on demand!
  ensureAbbModel('s200_1p');
  ensureAbbModel('busbar_12m');
  return true;
}

function ensureAbbModel(key) {
  if (!key || !ABB_MODEL_URLS[key]) return null;
  if (abbTemplates[key]) return abbTemplates[key];
  if (abbLoading.has(key)) return null;
  if (!gltfLoader) gltfLoader = new GLTFLoader();

  abbLoading.add(key);
  panel3dState.modelsLoading = true;
  panel3dState.modelsLoaded = false;
  update3DHud();

  gltfLoader.load(
    ABB_MODEL_URLS[key],
    gltf => {
      const grp = gltf.scene;
      grp.traverse(obj => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material) {
            obj.material.envMapIntensity = 0.82;
            obj.material.needsUpdate = true;
          }
        }
      });
      abbTemplates[key] = grp;
      abbLoading.delete(key);
      if (abbLoading.size === 0) {
        panel3dState.modelsLoading = false;
        panel3dState.modelsLoaded = true;
      }
      if (panel3dState.active) {
        panel3dState.needsRebuild = true;
        renderPanel3D(true);
      }
    },
    undefined,
    err => {
      console.warn('[RazCAD 3D] Model load warning:', key, err);
      abbLoading.delete(key);
      if (abbLoading.size === 0) {
        panel3dState.modelsLoading = false;
        panel3dState.modelsLoaded = true;
      }
      update3DHud();
    }
  );
  return null;
}

function handle3DClick(e, canvas) {
  if (!clickableBreakers.length) return;
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(clickableBreakers, true);
  if (!hits.length) return;
  let obj = hits[0].object;
  while (obj && !obj.userData?.itemKey) obj = obj.parent;
  const key = obj?.userData?.itemKey;
  if (!key) return;
  if (typeof simState !== 'undefined' && simState.active && typeof toggleSimBreaker === 'function') {
    toggleSimBreaker(key);
    renderPanel3D(true);
  }
}

// Create crisp 4x Retina ABB Front Faceplate Decal texture for any device
function makeAbbDecalTexture(item, wMm, hMm, switchOn) {
  const scale = 12; // 12 px per mm (~300 DPI!)
  const cw = Math.max(96, Math.round(wMm * scale));
  const ch = Math.max(96, Math.round(hMm * scale));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d');
  ctx.direction = 'ltr';

  const role = item.role || 'mcb';
  const isRcd = role === 'rcd';
  const isRcbo = role === 'rcbo';
  const isMain = role === 'main';
  const isCtrl = role === 'control';
  const isSpd = role === 'spd';
  const isDist = role === 'distblock';

  // Crisp ABB faceplate background
  ctx.fillStyle = isDist ? '#e0f2fe' : '#f1f5f9';
  ctx.fillRect(0, 0, cw, ch);

  // Subtle top/bottom micro-bevel
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(0, 0, cw, 3);
  ctx.fillStyle = 'rgba(100,116,139,0.22)';
  ctx.fillRect(0, ch - 3, cw, 3);

  const pad = Math.round(cw * 0.06);

  // ABB Red Logo
  ctx.fillStyle = '#e11d2a';
  const logoSz = Math.min(Math.round(ch * 0.22), Math.round(cw * 0.26));
  ctx.font = `900 ${logoSz}px Arial, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ABB', pad, Math.round(ch * 0.07));

  // Right-side IEC device code (-Q1, -F1, -KM1)
  ctx.fillStyle = '#475569';
  const codeSz = Math.max(12, Math.round(logoSz * 0.56));
  ctx.font = `700 ${codeSz}px monospace`;
  ctx.textAlign = 'right';
  ctx.fillText((item.code || '').slice(0, 7), cw - pad, Math.round(ch * 0.10));

  // Series & Rating line
  ctx.textAlign = 'left';
  const rating = item.rating || (isRcd ? '40A 30mA' : (isSpd ? 'T2 40kA' : 'C16'));
  const series = isRcd ? 'F204 A'
    : isRcbo ? 'DS201'
    : isSpd ? 'OVR T2'
    : isCtrl ? (item.ctrlKind === 'contactor' ? 'ESB40-N' : 'CTRL')
    : isDist ? 'D4/125A'
    : (isMain ? 'S203M' : 'S201');

  const serSz = Math.max(14, Math.round(ch * 0.17));
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${serSz}px Arial, sans-serif`;
  ctx.fillText(series, pad, Math.round(ch * 0.34));

  const ratSz = Math.max(13, Math.round(ch * 0.18));
  ctx.fillStyle = isRcd ? '#1d4ed8' : (isSpd ? '#b91c1c' : '#0f172a');
  ctx.font = `900 ${ratSz}px monospace`;
  ctx.fillText(String(rating).slice(0, 12), pad, Math.round(ch * 0.55));

  // Bottom mini status & short-circuit box (6000 / 10000)
  const kA = isMain ? '10000' : '6000';
  if (role === 'mcb' || isMain || isRcbo) {
    const bx = pad, by = Math.round(ch * 0.77), bw = Math.round(cw * 0.38), bh = Math.round(ch * 0.16);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#1e293b';
    ctx.font = `700 ${Math.max(10, Math.round(bh * 0.68))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kA, bx + bw / 2, by + bh / 2 + 1);
  }

  // Live ON/OFF pill on bottom-right
  const pillW = Math.round(cw * 0.28);
  const pillH = Math.round(ch * 0.15);
  const px = cw - pad - pillW;
  const py = Math.round(ch * 0.77);
  ctx.fillStyle = switchOn ? '#dc2626' : '#16a34a';
  ctx.fillRect(px, py, pillW, pillH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(10, Math.round(pillH * 0.72))}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(switchOn ? 'I' : '0', px + pillW / 2, py + pillH / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
  return tex;
}

// Create circuit label strip under each DIN rail
function makeLabelPlateTexture(text, subText, accentHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 72);
  ctx.fillStyle = accentHex || '#0284c7';
  ctx.fillRect(0, 0, 256, 10);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 253, 69);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, 14), 128, 34);
  if (subText) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 18px monospace';
    ctx.fillText(String(subText).slice(0, 16), 128, 57);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Clone a normalized ABB GLB template with optional X-Ray transparency
function cloneAbbTemplate(key, xrayOn) {
  const tpl = abbTemplates[key];
  if (!tpl) return null;
  const clone = tpl.clone(true);
  if (xrayOn) {
    clone.traverse(obj => {
      if (obj.isMesh && obj.material) {
        obj.material = obj.material.clone();
        obj.material.transparent = true;
        obj.material.opacity = 0.28;
        obj.material.depthWrite = false;
      }
    });
  }
  return clone;
}

// Build a realistic 3D stepped PBR studio module for non-STEP devices (Contactor, SPD, DistBlock, Meter, Relay)
function buildProceduralStudioModule(it, wMm, hMm, switchOn, xrayOn) {
  const grp = new THREE.Group();
  const op = xrayOn ? 0.28 : 1.0;
  const tr = xrayOn;

  const mkMat = (hex, rough = 0.46, metal = 0.05) => new THREE.MeshStandardMaterial({
    color: hex, roughness: rough, metalness: metal, transparent: tr, opacity: op, depthWrite: !tr
  });

  const isDist = it.role === 'distblock';
  const isSpd = it.role === 'spd';
  const isCtrl = it.role === 'control';
  const poles = Math.max(1, Number(it.poleCount) || Math.round(it.width) || 1);

  // Rear full-height DIN housing (Z = 0..44mm)
  const bodyGeo = new THREE.BoxGeometry(wMm - 0.6, hMm, 44);
  const bodyMat = isDist ? MATS.distBlue : mkMat(0xe2e8f0, 0.50, 0.04);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, 0, 22);
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  // Front protruding 45mm escutcheon nose (Z = 44..64mm)
  const noseH = isDist ? hMm - 6 : 45;
  const noseGeo = new THREE.BoxGeometry(wMm - 0.8, noseH, 20);
  const nose = new THREE.Mesh(noseGeo, isDist ? MATS.distBlue : mkMat(0xf1f5f9, 0.44, 0.04));
  nose.position.set(0, 0, 54);
  nose.castShadow = true;
  nose.receiveShadow = true;
  grp.add(nose);

  if (isDist) {
    // 4 internal copper distribution busbars visible through translucent blue cover
    for (let r = 0; r < 4; r++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(wMm - 8, 6.5, 14), MATS.copper);
      bar.position.set(0, 26 - r * 17, 36);
      grp.add(bar);
    }
  } else {
    // Top & bottom metallic Pozidriv terminal screws
    const screwGeo = new THREE.CylinderGeometry(3.1, 3.1, 5, 14);
    screwGeo.rotateX(Math.PI / 2);
    const wellGeo = new THREE.CylinderGeometry(4.0, 4.0, 4, 14);
    wellGeo.rotateX(Math.PI / 2);
    const wellMat = mkMat(0x334155, 0.6, 0.1);
    const pCount = Math.min(4, Math.max(1, poles));
    for (let p = 0; p < pCount; p++) {
      const sx = -wMm / 2 + (p + 0.5) * (wMm / pCount);
      [-34, 34].forEach(sy => {
        const well = new THREE.Mesh(wellGeo, wellMat);
        well.position.set(sx, sy, 43);
        grp.add(well);
        const scr = new THREE.Mesh(screwGeo, MATS.dinSteel);
        scr.position.set(sx, sy, 44.5);
        grp.add(scr);
      });
    }

    if (isSpd) {
      // 4 pluggable ABB OVR cartridges with green/red status windows
      for (let p = 0; p < pCount; p++) {
        const cx = -wMm / 2 + (p + 0.5) * (wMm / pCount);
        const cart = new THREE.Mesh(new THREE.BoxGeometry((wMm / pCount) - 2.2, 34, 8), mkMat(p === pCount - 1 ? 0x1d4ed8 : 0xdc2626, 0.35, 0.06));
        cart.position.set(cx, -2, 67);
        cart.castShadow = true;
        grp.add(cart);
        const win = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.5, 1.5), mkMat(0x16a34a, 0.25, 0.05));
        win.position.set(cx, 8, 71.2);
        grp.add(win);
      }
    } else if (isCtrl && it.ctrlKind === 'contactor') {
      // ABB ESB40-N status flag + recessed A1/A2 coil terminals
      const flag = new THREE.Mesh(new THREE.BoxGeometry(11, 7, 3), mkMat(switchOn ? 0xdc2626 : 0x16a34a, 0.3, 0.05));
      flag.position.set(wMm * 0.22, -6, 65);
      grp.add(flag);
    } else {
      // Fallback breaker toggle lever (if GLB still loading)
      const lev = new THREE.Mesh(new THREE.BoxGeometry(Math.max(10, wMm - 5), 8, 12), MATS.abbBlack);
      lev.position.set(0, switchOn ? -1 : -10, 69);
      lev.rotation.x = switchOn ? -0.35 : 0.35;
      lev.castShadow = true;
      grp.add(lev);
    }
  }

  // Crisp front decal
  const decalW = Math.max(12, wMm - 2.2);
  const decalH = isDist ? 24 : 20;
  const decalTex = makeAbbDecalTexture(it, decalW, decalH, switchOn);
  const decalMat = new THREE.MeshStandardMaterial({
    map: decalTex, roughness: 0.42, metalness: 0.02, transparent: tr, opacity: op,
    polygonOffset: true, polygonOffsetFactor: -2
  });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(decalW, decalH), decalMat);
  decal.position.set(0, isDist ? 24 : 11, 64.4);
  grp.add(decal);

  return grp;
}

// Build a single DIN device group using official ABB CAD GLB when applicable (with on-demand lazy loading)!
function buildDinDevice3D(it, wMm, hMm, switchOn, xrayOn) {
  const grp = new THREE.Group();
  grp.userData.itemKey = it.itemKey;

  const role = it.role || 'mcb';
  const poles = Math.max(1, Number(it.poleCount) || Math.round(it.width) || 1);
  const isMain = role === 'main';
  const isMcbLike = role === 'mcb' || isMain;
  const isRcd = role === 'rcd';
  const isRcbo = role === 'rcbo';
  const isSpd = role === 'spd';
  const isSwitch = role === 'switch' || role === 'isolator' || (it.ctrlKind === 'isolator') || /מנתק|OT\d/i.test(it.label || it.rating || '');
  const ampNum = parseInt(String(it.amp || it.rating || '').match(/(\d+)\s*A/i)?.[1] || '0', 10);

  const addDecal = (dw, dh, yPos, zPos) => {
    const decalTex = makeAbbDecalTexture(it, dw, dh, switchOn);
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(dw, dh),
      new THREE.MeshStandardMaterial({
        map: decalTex, roughness: 0.44, metalness: 0.02,
        transparent: xrayOn, opacity: xrayOn ? 0.35 : 1,
        polygonOffset: true, polygonOffsetFactor: -2
      })
    );
    decal.position.set(0, yPos, zPos);
    grp.add(decal);
  };

  // 1. Official ABB Tmax XT1 3P MCCB for heavy Main Breakers (> 63A / MCCB)
  if (isMain && (ampNum > 63 || /MCCB|XT\d/i.test(it.rating || it.sub || ''))) {
    ensureAbbModel('xt1_3p');
    const m = cloneAbbTemplate('xt1_3p', xrayOn);
    if (m) {
      const sY = 104 / 130.0;
      m.scale.set(Math.max(wMm, 72) / 76.2, sY, 0.78);
      grp.add(m);
      addDecal(Math.max(wMm, 66) - 8, 22, 18, 76.6);
      return grp;
    }
  }

  // 2. Official ABB OT63/80F3 DIN-Rail Switch-Disconnector
  if (isSwitch) {
    ensureAbbModel('ot63_f3');
    const m = cloneAbbTemplate('ot63_f3', xrayOn);
    if (m) {
      m.scale.set(wMm / 52.5, hMm / 91.0, 1);
      grp.add(m);
      addDecal(Math.max(14, wMm - 4), 18, 16, 72.5);
      return grp;
    }
  }

  // 3. Official ABB F204 4P RCD (CATIA V5 STEP -> GLB)
  if (isRcd && poles >= 4) {
    ensureAbbModel('f204');
    const m = cloneAbbTemplate('f204', xrayOn);
    if (m) {
      m.scale.set(wMm / 70.78, 1, 1);
      grp.add(m);
      addDecal(wMm - 6, 20, 15.0, 69.05);
      return grp;
    }
  }

  // 4. Official ABB F202 2P RCD (Real 2-pole F202 CATIA STEP -> GLB!)
  if (isRcd && poles <= 2) {
    ensureAbbModel('f202');
    const m = cloneAbbTemplate('f202', xrayOn);
    if (m) {
      m.scale.set(wMm / 35.0, 1, 1);
      grp.add(m);
      addDecal(wMm - 4, 18, 15.0, 66.8);
      return grp;
    }
  }

  // 5. Official ABB DS201 2M RCBO (CATIA V5 STEP -> GLB)
  if (isRcbo) {
    ensureAbbModel('ds201');
    const m = cloneAbbTemplate('ds201', xrayOn);
    if (m) {
      m.scale.set(wMm / 35.0, 1, 1);
      grp.add(m);
      addDecal(wMm - 4, 18, 15.5, 67.25);
      return grp;
    }
  }

  // 6. Official ABB eOVR T2 3P+N / 1P+N Surge Protection Device (SPD)
  if (isSpd) {
    const key = (poles >= 3 || wMm >= 50) ? 'ovr_t2_3n' : 'ovr_t2_1n';
    const baseW = key === 'ovr_t2_3n' ? 98.89 : 62.9;
    ensureAbbModel(key);
    const m = cloneAbbTemplate(key, xrayOn);
    if (m) {
      m.scale.set(wMm / baseW, hMm / 129.37, 1.0);
      grp.add(m);
      addDecal(Math.max(14, wMm - 5), 17, 16, 65.5);
      return grp;
    }
  }

  // 7. Official ABB S200 / S200M 1P-4P MCB (instanced with interlocking tie-bar!)
  if (isMcbLike) {
    ensureAbbModel('s200_1p');
    if (abbTemplates.s200_1p) {
      const nPoles = Math.max(1, Math.min(4, Math.round(it.width) || poles));
      const singleW = wMm / nPoles;
      for (let p = 0; p < nPoles; p++) {
        const m = cloneAbbTemplate('s200_1p', xrayOn);
        if (!m) continue;
        m.scale.set((singleW - 0.15) / 17.4, 1, 1);
        m.position.x = -wMm / 2 + (p + 0.5) * singleW;
        grp.add(m);
      }
      if (nPoles >= 2) {
        const tie = new THREE.Mesh(
          new THREE.BoxGeometry(wMm - 5.5, 6.2, 6.5),
          xrayOn ? new THREE.MeshStandardMaterial({ color: 0x181c22, transparent: true, opacity: 0.3 }) : MATS.abbBlack
        );
        tie.position.set(0, -10.5, 70.2);
        tie.castShadow = true;
        grp.add(tie);
      }
      addDecal(Math.max(13.5, wMm - 2.4), 18.0, 14.2, 64.85);
      return grp;
    }
  }

  // Studio PBR procedural module for Contactor, Distribution Block, Meter, Relay (or while GLB streams in)
  const proc = buildProceduralStudioModule(it, wMm, hMm, switchOn, xrayOn);
  grp.add(proc);
  return grp;
}

function disposeGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse(obj => {
      if (obj.isMesh) {
        // Don't dispose shared GLB template geometries/materials
        if (!obj.userData.sharedGeo && obj.geometry && !obj.parent?.userData?.fromTemplate) {
          // Safe selective dispose for procedurally generated textures/materials
          if (obj.material && obj.material.map && obj.material.map.isCanvasTexture) {
            obj.material.map.dispose();
            obj.material.dispose();
          }
        }
      }
    });
  }
}

function rebuildThreePanelScene() {
  if (!panelRoot) return;
  disposeGroup(panelRoot);
  flowPulses = [];
  clickableBreakers = [];

  if (typeof buildPanelDinLayout !== 'function' || typeof buildPanelWiringGraph !== 'function') return;

  const layout = buildPanelDinLayout();
  const graph = buildPanelWiringGraph(layout);
  const cols = layout.cols || 12;
  const rowCount = Math.max(1, (layout.rows || []).length);

  // Real DIN 43880 dimensions in millimeters!
  const MOD = 17.5;
  const ROW_H = 148;
  const BRK_H = 88;
  const railW = cols * MOD;
  const cabW = railW + 96;
  const cabH = rowCount * ROW_H + 115;

  const exp = panel3dState.explode; // 0..100
  const xrayOn = panel3dState.xray;

  // Z-axis layers (mm): +Z is forward toward viewer
  const zBack = -22 - exp * 0.72;
  const zWire = -10 - exp * 0.36;
  const zRail = 0;
  const zBrk  = 7.5 + exp * 0.58;
  const zComb = zBrk + 26 + exp * 0.22;

  // 1. Galvanized Steel Enclosure Backplate + Powder-Coated Perimeter Frame
  const plateMat = xrayOn
    ? new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.4, transparent: true, opacity: 0.16, depthWrite: false })
    : MATS.cabPlate;
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 4), plateMat);
  backPlate.position.set(0, 0, zBack);
  backPlate.receiveShadow = true;
  panelRoot.add(backPlate);

  // Perimeter cabinet frame rails (RAL 7035 steel enclosure)
  const frameMat = xrayOn
    ? new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, transparent: true, opacity: 0.22, depthWrite: false })
    : MATS.cabFrame;
  const frameD = 42;
  const frameZ = zBack + frameD / 2;
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(cabW + 12, 10, frameD), frameMat);
  topFrame.position.set(0, cabH / 2 + 5, frameZ);
  panelRoot.add(topFrame);
  const botFrame = new THREE.Mesh(new THREE.BoxGeometry(cabW + 12, 10, frameD), frameMat);
  botFrame.position.set(0, -cabH / 2 - 5, frameZ);
  panelRoot.add(botFrame);
  const leftFrame = new THREE.Mesh(new THREE.BoxGeometry(10, cabH + 10, frameD), frameMat);
  leftFrame.position.set(-cabW / 2 - 5, 0, frameZ);
  panelRoot.add(leftFrame);
  const rightFrame = new THREE.Mesh(new THREE.BoxGeometry(10, cabH + 10, frameD), frameMat);
  rightFrame.position.set(cabW / 2 + 5, 0, frameZ);
  panelRoot.add(rightFrame);

  // Vertical Slotted Panduit Wiring Ducts on left & right sides
  [-railW / 2 - 28, railW / 2 + 28].forEach(dx => {
    const duct = new THREE.Mesh(new THREE.BoxGeometry(22, cabH - 34, 34), xrayOn ? frameMat : MATS.ductGrey);
    duct.position.set(dx, 0, zRail + 17);
    duct.receiveShadow = true;
    panelRoot.add(duct);
  });

  // 2. Top Neutral Terminal Bars (-XN) & Bottom Earth Bar (-XPE)
  const nGroups = Math.max(1, (graph.neutralGroups || []).length);
  const nTopY = cabH / 2 - 24;
  const peBotY = -cabH / 2 + 24;
  const nBarPos = new Map();
  const nBarW = Math.min(110, (railW - 24) / nGroups - 14);
  for (let i = 0; i < nGroups; i++) {
    const nx = -railW / 2 + 12 + i * (nBarW + 14) + nBarW / 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(nBarW, 13, 14), MATS.nBlue);
    bar.position.set(nx, nTopY, zRail + 7);
    bar.castShadow = true;
    panelRoot.add(bar);
    // Brass screw strip
    const brass = new THREE.Mesh(new THREE.BoxGeometry(nBarW - 6, 5, 6), MATS.brass);
    brass.position.set(nx, nTopY, zRail + 14);
    panelRoot.add(brass);
    nBarPos.set(i, { x: nx, y: nTopY });
  }

  const peW = railW * 0.84;
  const peBar = new THREE.Mesh(new THREE.BoxGeometry(peW, 13, 14), MATS.peGreen);
  peBar.position.set(0, peBotY, zRail + 7);
  peBar.castShadow = true;
  panelRoot.add(peBar);
  const peBrass = new THREE.Mesh(new THREE.BoxGeometry(peW - 8, 5, 6), MATS.brass);
  peBrass.position.set(0, peBotY, zRail + 14);
  panelRoot.add(peBrass);

  // 3. DIN Rails + Official ABB 3D CAD Modules
  const posByKey = new Map();
  const simActive = typeof simState !== 'undefined' && simState.active;

  (layout.rows || []).forEach((row, rIdx) => {
    // Row 0 = TOP row (+Y), last row = BOTTOM row (-Y)
    const rowY = cabH / 2 - 58 - rIdx * ROW_H - ROW_H / 2;

    // Steel mounting standoffs connecting backplate to DIN rail
    [-railW / 2 - 8, railW / 2 + 8].forEach(sx => {
      const standLen = Math.max(4, zRail - zBack);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, standLen, 10), MATS.dinSteel);
      stand.rotation.x = Math.PI / 2;
      stand.position.set(sx, rowY, zBack + standLen / 2);
      panelRoot.add(stand);
    });

    // 35mm Galvanized Omega-Hat DIN Rail (exact 3-part profile!)
    const railLen = railW + 24;
    const rBack = new THREE.Mesh(new THREE.BoxGeometry(railLen, 25, 1.8), MATS.dinSteel);
    rBack.position.set(0, rowY, zRail + 1);
    rBack.receiveShadow = true;
    panelRoot.add(rBack);
    [-14.5, 14.5].forEach(ly => {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(railLen, 5.5, 7.5), MATS.dinSteel);
      lip.position.set(0, rowY + ly, zRail + 4);
      lip.castShadow = true;
      lip.receiveShadow = true;
      panelRoot.add(lip);
    });

    // Horizontal Panduit duct between rows
    if (rIdx < rowCount - 1) {
      const midY = rowY - ROW_H / 2;
      const hDuct = new THREE.Mesh(new THREE.BoxGeometry(railW + 30, 18, 28), xrayOn ? frameMat : MATS.ductGrey);
      hDuct.position.set(0, midY, zRail + 14);
      panelRoot.add(hDuct);
    }

    (row.items || []).forEach(it => {
      const vc = layout.rtl ? (cols - it.startSlot - it.width) : it.startSlot;
      const wMm = Math.max(17.2, it.width * MOD - 0.3);
      const cx = -railW / 2 + vc * MOD + (it.width * MOD) / 2;
      posByKey.set(it.itemKey, { x0: cx - wMm / 2, w: wMm, cx, yC: rowY, yTop: rowY + BRK_H / 2, yBot: rowY - BRK_H / 2, rIdx, item: it });

      let switchOn = true;
      if (simActive && typeof isNodeOwnSwitchOn === 'function') {
        switchOn = isNodeOwnSwitchOn(it.itemKey);
      }

      const dev = buildDinDevice3D(it, wMm, BRK_H, switchOn, xrayOn);
      dev.position.set(cx, rowY, zBrk);
      panelRoot.add(dev);
      clickableBreakers.push(dev);

      // Small printed circuit ID tag cleanly below the comb busbar
      if (it.label || it.code) {
        const tagW = Math.min(wMm - 1.2, 34);
        const tagTex = makeLabelPlateTexture(it.label || it.code, it.rating || '', it.role === 'rcd' ? '#2563eb' : (it.role === 'main' ? '#dc2626' : '#0284c7'));
        const tag = new THREE.Mesh(
          new THREE.PlaneGeometry(tagW, 9.5),
          new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.5 })
        );
        tag.position.set(cx, rowY - BRK_H / 2 - 14.5, zBrk + 33);
        panelRoot.add(tag);
      }
    });
  });

  // 4. Official ABB PS 4/12/16 Insulated Comb Busbars with Real Copper Fork Teeth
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
    if (!dsts.length) return;

    const barY = src.yBot - 2.5;
    const combW = Math.max(16, maxX - minX);
    ensureAbbModel('busbar_12m');
    const bbModel = cloneAbbTemplate('busbar_12m', xrayOn);
    if (bbModel) {
      bbModel.scale.set(combW / 212.3, 0.72, 0.72);
      bbModel.position.set((minX + maxX) / 2, barY, zComb - 8);
      panelRoot.add(bbModel);
    } else {
      const comb = new THREE.Mesh(new THREE.BoxGeometry(combW, 10, 9), MATS.combWhite);
      comb.position.set((minX + maxX) / 2, barY - 3, zComb);
      comb.castShadow = true;
      panelRoot.add(comb);
    }
  });

  // 5. True 3D Cylindrical Conductors (TubeGeometry along CatmullRomCurve3) routed behind DIN rails
  const phaseCols = typeof WIRING_PHASE_COLORS !== 'undefined'
    ? WIRING_PHASE_COLORS
    : { L1: '#854d0e', L2: '#ea580c', L3: '#1c1917', N: '#2563eb', PE: '#16a34a', CTRL: '#7c3aed' };

  const getPoleX = (pos, cond, ci, cCount) => {
    const poles = Math.max(1, Number(pos.item.poleCount) || Math.round(pos.item.width) || 1);
    if (poles >= 3 && (cond === 'L1' || cond === 'L2' || cond === 'L3' || cond === 'N')) {
      const p = cond === 'L1' ? 0 : (cond === 'L2' ? 1 : (cond === 'L3' ? 2 : Math.min(3, poles - 1)));
      return pos.x0 + (p + 0.5) * (pos.w / poles);
    }
    return pos.x0 + ((ci + 0.5) / Math.max(1, cCount)) * pos.w;
  };

  const wireMatCache = new Map();
  const getWireMat = (hex) => {
    if (!wireMatCache.has(hex)) {
      wireMatCache.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, metalness: 0.08 }));
    }
    return wireMatCache.get(hex);
  };

  const pulseGeo = new THREE.SphereGeometry(2.6, 8, 8);
  const pulseMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  const add3DWire = (ptsArr, colorHex, radiusMm, live) => {
    const vecs = ptsArr.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.18);
    const segs = Math.min(48, Math.max(16, vecs.length * 6));
    const geo = new THREE.TubeGeometry(curve, segs, radiusMm, 7, false);
    const mesh = new THREE.Mesh(geo, getWireMat(colorHex));
    mesh.castShadow = false;
    panelRoot.add(mesh);

    if (panel3dState.simFlow && live) {
      // 2 glowing cyan energy pulses gliding smoothly along the 3D conductor
      for (let k = 0; k < 2; k++) {
        const bead = new THREE.Mesh(pulseGeo, pulseMat);
        panelRoot.add(bead);
        flowPulses.push({ mesh: bead, curve, phase: k * 0.5, speed: 0.22 });
      }
    }
  };

  const zTerm = zBrk + 28;
  const trunkX = -railW / 2 - 26;
  let routeIdx = 0;

  (graph.routes || []).forEach(r => {
    const src = posByKey.get(r.fromKey);
    const dst = posByKey.get(r.toKey);
    if (!src || !dst) return;
    const conds = r.conductors || ['L1'];
    const live = !simActive || (typeof isNodeEnergized === 'function' ? isNodeEnergized(r.fromKey) : true);
    const isPower = (r.kind === 'main-to-rcd' || r.kind === 'main-to-dist' || r.kind === 'dist-to-rcd' || r.kind === 'main-to-spd');
    const radius = isPower ? 2.1 : 1.45;
    const laneZ = zWire + ((routeIdx % 5) - 2) * 2.2;
    routeIdx++;

    conds.forEach((cond, ci) => {
      const col = phaseCols[cond] || '#64748b';
      const sx = getPoleX(src, cond, ci, conds.length);
      const dx = getPoleX(dst, cond, ci, conds.length);
      const sy = r.fromPort === 'top' ? (src.yTop - 4) : (src.yBot + 4);
      const dy = r.toPort === 'top' ? (dst.yTop - 4) : (dst.yBot + 4);
      const outSY = r.fromPort === 'top' ? (src.yTop + 14) : (src.yBot - 14);
      const outDY = r.toPort === 'top' ? (dst.yTop + 14) : (dst.yBot - 14);

      if (src.rIdx === dst.rIdx) {
        add3DWire([
          [sx, sy, zTerm],
          [sx, outSY, zTerm - 10],
          [sx, outSY, laneZ],
          [dx, outDY, laneZ],
          [dx, outDY, zTerm - 10],
          [dx, dy, zTerm]
        ], col, radius, live);
      } else {
        const tx = trunkX + ((ci - 1.5) * 3.2);
        add3DWire([
          [sx, sy, zTerm],
          [sx, outSY, laneZ],
          [tx, outSY, laneZ],
          [tx, outDY, laneZ],
          [dx, outDY, laneZ],
          [dx, dy, zTerm]
        ], col, radius, live);
      }
    });
  });

  // Neutral connections from RCDs to top -XN bars
  (graph.neutralGroups || []).forEach((ng, gi) => {
    const bar = nBarPos.get(gi);
    const src = posByKey.get(ng.rcdKey);
    if (!bar || !src) return;
    const live = !simActive || (typeof isNodeEnergized === 'function' ? isNodeEnergized(ng.rcdKey) : true);
    const sx = src.x0 + src.w - 8;
    add3DWire([
      [sx, src.yTop - 4, zTerm],
      [sx, src.yTop + 14, zWire - 2],
      [bar.x, bar.y - 12, zWire - 2],
      [bar.x, bar.y, zRail + 12]
    ], phaseCols.N || '#2563eb', 1.9, live);
  });

  // Update bounding radius for ideal camera framing
  sceneRadius = Math.max(200, Math.hypot(cabW, cabH) * 0.52);
  if (controls) {
    controls.maxDistance = sceneRadius * 5.2;
  }
  if (renderer) renderer.shadowMap.needsUpdate = true;

  update3DHud();
}

function update3DHud() {
  const hud = document.getElementById('panel-3d-hud');
  if (!hud) return;
  const tag = panel3dState.modelsLoaded ? '3D ABB CAD PBR' : 'טוען מודלי ABB...';
  const deg = camera && controls
    ? Math.round(THREE.MathUtils.radToDeg(Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z)))
    : Math.round(panel3dState.yaw);
  hud.textContent = `${tag} • ${deg}°${panel3dState.explode > 0 ? ` • Z+${Math.round(panel3dState.explode)}%` : ''}`;
}

function applyPresetCamera(preset) {
  if (!camera || !controls) return;
  const dist = sceneRadius * 2.15 * (preset.distMul || 1.0);
  const az = THREE.MathUtils.degToRad(preset.az);
  const el = THREE.MathUtils.degToRad(preset.el);
  const tx = 0, ty = 0, tz = 24;
  const px = tx + Math.sin(az) * Math.cos(el) * dist;
  const py = ty + Math.sin(el) * dist;
  const pz = tz + Math.cos(az) * Math.cos(el) * dist;
  camTween = {
    toPos: new THREE.Vector3(px, py, pz),
    toTgt: new THREE.Vector3(tx, ty, tz)
  };
  panel3dState.targetExplode = preset.exp;
}

function renderPanel3D(forceRebuild = false) {
  if (!panel3dState.active) return;
  if (!initThreeRenderer()) return;

  const host = document.getElementById('panel-3d-host');
  if (!host) return;
  const W = host.clientWidth || 800;
  const H = host.clientHeight || 520;
  if (renderer.domElement.width !== Math.round(W * renderer.getPixelRatio()) ||
      renderer.domElement.height !== Math.round(H * renderer.getPixelRatio())) {
    renderer.setSize(W, H, false);
    camera.aspect = W / Math.max(1, H);
    camera.updateProjectionMatrix();
  }

  if (forceRebuild || panel3dState.needsRebuild) {
    rebuildThreePanelScene();
    panel3dState.needsRebuild = false;
  }

  renderer.render(scene, camera);
  update3DHud();
}

let lastTime = 0;
function panel3dTick(now) {
  if (!panel3dState.active) { panel3dState.rafId = null; return; }
  const dt = Math.min(0.05, ((now || performance.now()) - (lastTime || now || performance.now())) / 1000);
  lastTime = now || performance.now();

  // Smooth Z-axis explode animation
  if (Math.abs(panel3dState.targetExplode - panel3dState.explode) > 0.25) {
    panel3dState.explode += (panel3dState.targetExplode - panel3dState.explode) * 0.14;
    const sl = document.getElementById('panel-3d-explode');
    if (sl) sl.value = Math.round(panel3dState.explode);
    panel3dState.needsRebuild = true;
  }

  // Smooth camera preset tween
  if (camTween && camera && controls) {
    camera.position.lerp(camTween.toPos, 0.12);
    controls.target.lerp(camTween.toTgt, 0.12);
    if (camera.position.distanceTo(camTween.toPos) < 1.5) camTween = null;
  }

  if (controls) controls.update();

  // Animate live current-flow pulses along 3D cables
  if (panel3dState.simFlow && flowPulses.length) {
    for (let i = 0; i < flowPulses.length; i++) {
      const fp = flowPulses[i];
      fp.phase = (fp.phase + dt * fp.speed) % 1;
      fp.curve.getPointAt(fp.phase, fp.mesh.position);
      fp.mesh.visible = true;
    }
  } else if (flowPulses.length) {
    for (let i = 0; i < flowPulses.length; i++) flowPulses[i].mesh.visible = false;
  }

  renderPanel3D(false);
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
    panel3dState.needsRebuild = true;
    initThreeRenderer();
    setTimeout(() => {
      renderPanel3D(true);
      applyPresetCamera(PANEL3D_PRESETS[1]); // Smoothly frame in 3D isometric angle
    }, 30);
    if (!panel3dState.rafId) panel3dState.rafId = requestAnimationFrame(panel3dTick);
    if (typeof showToast === 'function') showToast('🧊 תצוגת 3D ABB CAD (Three.js PBR) פעילה — גרור לסיבוב 360°, גלגלת לזום');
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
      applyPresetCamera(p);
    });
  });

  const expSlider = document.getElementById('panel-3d-explode');
  if (expSlider) {
    expSlider.addEventListener('input', e => {
      panel3dState.explode = panel3dState.targetExplode = Number(e.target.value);
      panel3dState.needsRebuild = true;
      renderPanel3D(true);
    });
  }

  const xrayBtn = document.getElementById('btn-panel-3d-xray');
  if (xrayBtn) {
    xrayBtn.addEventListener('click', () => {
      panel3dState.xray = !panel3dState.xray;
      xrayBtn.classList.toggle('is-active', panel3dState.xray);
      panel3dState.needsRebuild = true;
      renderPanel3D(true);
    });
  }

  const simBtn = document.getElementById('btn-panel-3d-sim');
  if (simBtn) {
    simBtn.classList.toggle('is-active', panel3dState.simFlow);
    simBtn.addEventListener('click', () => {
      panel3dState.simFlow = !panel3dState.simFlow;
      simBtn.classList.toggle('is-active', panel3dState.simFlow);
      panel3dState.needsRebuild = true;
      renderPanel3D(true);
    });
  }

  window.addEventListener('resize', () => {
    if (panel3dState.active) renderPanel3D(false);
  });
}

// Expose globals for compatibility with classic scripts (js/panel.js)
window.panel3dState = panel3dState;
window.renderPanel3D = renderPanel3D;
window.setPanel3DMode = setPanel3DMode;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPanel3DControls);
} else {
  initPanel3DControls();
}
