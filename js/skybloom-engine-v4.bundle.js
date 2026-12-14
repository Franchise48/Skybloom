// =========================================================================
// SKYBLOOM CHRONICLES — ENGINE 4.0 UNIFIED BUNDLE (v20.0.0)
// Consolidated 32 modules into 1 authoritative file for zero-drift mobile deployment
// =========================================================================

/* ====== MODULE: js/engine-v4-core.js ====== */
// =========================================================================
// SKYBLOOM CHRONICLES — ENGINE 4.0 CORE SUPERVISOR (v20.0)
// Unified Architecture: DataTexture Zero-Skia-Leak Pipeline, Strict Light
// Budget Enforcer, 60FPS Mobile Governor, Live Diagnostics & Self-Heal Drawer
// =========================================================================
(() => {
  const ENGINE_VER = '4.0.0';
  const BUILD_TAG = 'v20.0';
  const CACHE_TAG = 'skybloom-chronicles-v20.0.0';
  const SAFE_MODE_KEY = 'skybloom_engine4_safe';
  const MAX_MOBILE_POINT_LIGHTS = 2;

  let safeMode = false;
  try { safeMode = localStorage.getItem(SAFE_MODE_KEY) === '1'; } catch (_) {}

  const errorLog = [];
  let dataTexCount = 0;
  let blockedLightCount = 0;

  function recordError(msg) {
    const t = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    errorLog.unshift(`[${t}] ${String(msg).slice(0, 140)}`);
    if (errorLog.length > 12) errorLog.length = 12;
  }

  window.addEventListener('error', (ev) => {
    recordError(`${ev.message || 'Error'} @ ${(ev.filename || '').split('/').pop()}:${ev.lineno || 0}`);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    recordError(`Promise: ${ev.reason && ev.reason.message ? ev.reason.message : ev.reason}`);
  });

  // 1. Convert any 2D <canvas> into a pure WebGL DataTexture (raw RGBA Uint8Array)
  // Eliminates Android Chrome Skia 2D-canvas GPU surface eviction blackouts!
  function canvasToDataTex(canvas, opts = {}) {
    if (typeof THREE === 'undefined' || !canvas || !canvas.width || !canvas.height) return null;
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = new Uint8Array(img.data.buffer.slice(0));
      const tex = new THREE.DataTexture(data, canvas.width, canvas.height, THREE.RGBAFormat);
      tex.flipY = opts.flipY !== undefined ? opts.flipY : true;
      tex.encoding = opts.encoding !== undefined ? opts.encoding : THREE.sRGBEncoding;
      tex.magFilter = opts.magFilter !== undefined ? opts.magFilter : THREE.NearestFilter;
      tex.minFilter = opts.minFilter !== undefined ? opts.minFilter : THREE.NearestFilter;
      tex.generateMipmaps = !!opts.generateMipmaps;
      if (opts.rx > 1 || opts.ry > 1 || opts.repeatWrap) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        if (opts.rx || opts.ry) tex.repeat.set(opts.rx || 1, opts.ry || 1);
      }
      tex.needsUpdate = true;
      dataTexCount++;
      if (opts.releaseCanvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      return tex;
    } catch (err) {
      recordError('DataTex fallback: ' + err.message);
      const fallback = new THREE.CanvasTexture(canvas);
      fallback.encoding = opts.encoding !== undefined ? opts.encoding : THREE.sRGBEncoding;
      fallback.magFilter = opts.magFilter !== undefined ? opts.magFilter : THREE.NearestFilter;
      fallback.minFilter = opts.minFilter !== undefined ? opts.minFilter : THREE.NearestFilter;
      fallback.generateMipmaps = !!opts.generateMipmaps;
      if (opts.rx > 1 || opts.ry > 1 || opts.repeatWrap) {
        fallback.wrapS = THREE.RepeatWrapping;
        fallback.wrapT = THREE.RepeatWrapping;
        if (opts.rx || opts.ry) fallback.repeat.set(opts.rx || 1, opts.ry || 1);
      }
      return fallback;
    }
  }

  // 2. Enforce strict PointLight budget on scene.add() so no module can trigger mid-game shader recompilation
  function installSceneGuard(targetScene) {
    if (!targetScene || targetScene._engine4Guarded) return;
    targetScene._engine4Guarded = true;
    const origAdd = targetScene.add.bind(targetScene);
    targetScene.add = function (...objs) {
      const filtered = [];
      let existingPL = 0;
      targetScene.traverse(n => { if (n && n.isPointLight) existingPL++; });
      for (const obj of objs) {
        if (obj && obj.isPointLight && existingPL >= MAX_MOBILE_POINT_LIGHTS) {
          blockedLightCount++;
          continue;
        }
        if (obj && obj.isPointLight) existingPL++;
        filtered.push(obj);
      }
      if (filtered.length > 0) return origAdd(...filtered);
      return targetScene;
    };
  }

  // 3. Redraw HUD 2D Canvases (Portraits & Minimap) on demand or after Android app-switch
  function reloadHUDCanvases() {
    try {
      if (typeof drawPortraitToCanvas === 'function') {
        if (typeof P1_CANVASES !== 'undefined' && P1_CANVASES[0]) drawPortraitToCanvas('hud-p1-portrait', P1_CANVASES[0]);
        if (typeof P2_CANVASES !== 'undefined' && P2_CANVASES[0]) drawPortraitToCanvas('hud-p2-portrait', P2_CANVASES[0]);
      }
      if (typeof drawMinimap === 'function') drawMinimap();
      if (typeof showToast === 'function' && typeof state !== 'undefined' && state.started) {
        showToast('Engine 4.0: Reloaded HUD portraits & minimap', '#7dd3fc');
      }
    } catch (e) {
      recordError('HUD reload: ' + e.message);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      setTimeout(reloadHUDCanvases, 180);
    }
  });

  // 4. Safe Mode Toggle (Ultra-Light Mobile Profile)
  function applySafeMode(enabled, notify = true) {
    safeMode = !!enabled;
    try { localStorage.setItem(SAFE_MODE_KEY, safeMode ? '1' : '0'); } catch (_) {}
    if (typeof renderer !== 'undefined') {
      renderer.shadowMap.enabled = !safeMode;
      const targetPr = safeMode ? 0.9 : Math.min(window.devicePixelRatio || 1, (typeof IS_MOBILE_GPU !== 'undefined' && IS_MOBILE_GPU) ? 1.15 : 1.5);
      if (Math.abs((renderer.getPixelRatio ? renderer.getPixelRatio() : 1) - targetPr) > 0.02) {
        renderer.setPixelRatio(targetPr);
      }
    }
    if (window.EngineCore && window.EngineCore.applyQuality) {
      window.EngineCore.applyQuality(safeMode ? 'battery' : 'auto');
    }
    if (notify && typeof showToast === 'function') {
      showToast(safeMode ? 'Engine 4.0 Safe Mode ON (Ultra-Light Mobile)' : 'Engine 4.0 Standard HD-2D Mode', '#fde047');
    }
    refreshDiagnosticsUI();
  }

  // 5. 1-Tap Force Update & Clear Cache (Preserves Save Data in localStorage!)
  async function forceUpdateAndClearCache() {
    try { if (typeof saveGame === 'function') saveGame(); } catch (_) {}
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch (_) {}
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (_) {}
    const url = new URL(window.location.href);
    url.searchParams.set('v', Date.now().toString());
    window.location.replace(url.toString());
  }

  // 6. Engine 4.0 Live Diagnostics & Self-Heal Modal
  function ensureDiagnosticsModal() {
    let modal = document.getElementById('engine4-diag-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'engine4-diag-modal';
    modal.className = 'fixed inset-0 z-[9995] hidden items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3';
    modal.innerHTML = `
      <div class="w-full max-w-md rounded-xl border border-amber-300/40 bg-slate-900/95 text-slate-100 shadow-2xl overflow-hidden">
        <div class="flex items-center justify-between px-4 py-2.5 border-b border-amber-300/20 bg-slate-950/70">
          <div>
            <div class="text-xs font-bold tracking-wider text-amber-300 uppercase">Engine 4.0 Diagnostics & Self-Heal</div>
            <div class="text-[10px] text-slate-400">Build ${BUILD_TAG} · Single-Bundle HD-2D Architecture</div>
          </div>
          <button id="e4-close-btn" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200">✕</button>
        </div>
        <div class="p-3.5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
          <div id="e4-metrics-grid" class="grid grid-cols-3 gap-2 text-center"></div>
          <div class="grid grid-cols-2 gap-2">
            <button id="e4-safemode-btn" class="py-2 px-2.5 rounded-lg font-bold text-[11px] border border-amber-400/40 bg-amber-500/15 text-amber-200">Safe Mode: OFF</button>
            <button id="e4-hud-reload-btn" class="py-2 px-2.5 rounded-lg font-bold text-[11px] border border-sky-400/40 bg-sky-500/15 text-sky-200">Reload Portraits & Map</button>
          </div>
          <button id="e4-force-update-btn" class="w-full py-2.5 px-3 rounded-lg font-bold text-xs border border-emerald-400/50 bg-emerald-600/25 text-emerald-200">
            ⟳ Force Update & Clear Browser Cache (Keeps Save)
          </button>
          <div>
            <div class="text-[10px] uppercase tracking-wider text-slate-400 mb-1">Runtime Health Log</div>
            <div id="e4-err-log" class="rounded-lg bg-slate-950/90 border border-slate-700/60 p-2 font-mono text-[10px] text-emerald-300 max-h-28 overflow-y-auto"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeDiagnostics(); });
    document.getElementById('e4-close-btn').addEventListener('click', closeDiagnostics);
    document.getElementById('e4-safemode-btn').addEventListener('click', () => applySafeMode(!safeMode, true));
    document.getElementById('e4-hud-reload-btn').addEventListener('click', reloadHUDCanvases);
    document.getElementById('e4-force-update-btn').addEventListener('click', forceUpdateAndClearCache);
    return modal;
  }

  function refreshDiagnosticsUI() {
    const grid = document.getElementById('e4-metrics-grid');
    if (!grid) return;
    const info = (typeof renderer !== 'undefined' && renderer.info) ? renderer.info : null;
    const draws = info && info.render ? info.render.calls : 0;
    const tris = info && info.render ? Math.round((info.render.triangles || 0) / 1000) + 'k' : '0k';
    const geos = info && info.memory ? info.memory.geometries : 0;
    const texs = info && info.memory ? info.memory.textures : 0;
    const dpr = (typeof renderer !== 'undefined' && renderer.getPixelRatio) ? renderer.getPixelRatio().toFixed(2) + '×' : '-';
    const fps = (window.EngineCore && window.EngineCore.getFps) ? window.EngineCore.getFps() : 60;
    let plCount = 0;
    if (typeof scene !== 'undefined') scene.traverse(n => { if (n && n.isPointLight) plCount++; });

    const cells = [
      ['BUILD', BUILD_TAG, 'text-amber-300'],
      ['FPS (CAP)', `${fps}`, 'text-emerald-300'],
      ['PIXEL RATIO', dpr, 'text-sky-300'],
      ['DRAW CALLS', `${draws}`, 'text-slate-100'],
      ['TRIANGLES', tris, 'text-slate-100'],
      ['POINT LIGHTS', `${plCount}/${MAX_MOBILE_POINT_LIGHTS}`, plCount <= MAX_MOBILE_POINT_LIGHTS ? 'text-emerald-300' : 'text-rose-400'],
      ['GEOMETRIES', `${geos}`, 'text-slate-200'],
      ['GPU TEXTURES', `${texs}`, 'text-slate-200'],
      ['DATA TEXS', `${dataTexCount}`, 'text-cyan-300']
    ];
    grid.innerHTML = cells.map(([k, v, cls]) =>
      `<div class="rounded-lg bg-slate-950/70 border border-slate-700/60 py-1.5 px-1">
         <div class="text-[9px] text-slate-400">${k}</div>
         <div class="text-xs font-bold ${cls}">${v}</div>
       </div>`
    ).join('');

    const sb = document.getElementById('e4-safemode-btn');
    if (sb) {
      sb.textContent = safeMode ? 'Safe Mode: ON' : 'Safe Mode: OFF';
      sb.className = safeMode
        ? 'py-2 px-2.5 rounded-lg font-bold text-[11px] border border-emerald-400/50 bg-emerald-500/25 text-emerald-200'
        : 'py-2 px-2.5 rounded-lg font-bold text-[11px] border border-amber-400/40 bg-amber-500/15 text-amber-200';
    }
    const logEl = document.getElementById('e4-err-log');
    if (logEl) {
      if (errorLog.length === 0) {
        logEl.className = 'rounded-lg bg-slate-950/90 border border-emerald-700/40 p-2 font-mono text-[10px] text-emerald-300 max-h-28 overflow-y-auto';
        logEl.textContent = `✓ Healthy · 0 runtime errors · Cache: ${CACHE_TAG} · Blocked extra lights: ${blockedLightCount}`;
      } else {
        logEl.className = 'rounded-lg bg-slate-950/90 border border-rose-700/50 p-2 font-mono text-[10px] text-rose-300 max-h-28 overflow-y-auto';
        logEl.textContent = errorLog.join('\n');
      }
    }
  }

  let diagInterval = null;
  function openDiagnostics() {
    const m = ensureDiagnosticsModal();
    m.classList.remove('hidden');
    m.classList.add('flex');
    refreshDiagnosticsUI();
    if (diagInterval) clearInterval(diagInterval);
    diagInterval = setInterval(refreshDiagnosticsUI, 800);
  }

  function closeDiagnostics() {
    const m = document.getElementById('engine4-diag-modal');
    if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    if (diagInterval) { clearInterval(diagInterval); diagInterval = null; }
  }

  window.addEventListener('load', () => {
    if (typeof scene !== 'undefined') installSceneGuard(scene);
    if (safeMode) setTimeout(() => applySafeMode(true, false), 250);
    // Make the Title Screen badge clickable to open Engine 4.0 Diagnostics / Force Update!
    const pwaBadge = document.getElementById('pwa-status-badge');
    if (pwaBadge) {
      pwaBadge.style.cursor = 'pointer';
      pwaBadge.title = 'Tap for Engine 4.0 Diagnostics & Cache Refresh';
      pwaBadge.addEventListener('click', openDiagnostics);
    }
  });

  window.Engine4 = {
    VERSION: ENGINE_VER,
    BUILD: BUILD_TAG,
    CACHE: CACHE_TAG,
    get isSafeMode() { return safeMode; },
    canvasToDataTex,
    installSceneGuard,
    reloadHUDCanvases,
    applySafeMode,
    forceUpdateAndClearCache,
    openDiagnostics,
    closeDiagnostics,
    recordError
  };
})();

;

/* ====== MODULE: js/audio.js ====== */
// Skybloom Chronicles — Audio, Save Keys & Haptics
const SAVE_KEY = 'skybloom_chronicles_v3';
const LEGACY_SAVE_KEY = 'skybloom_chronicles_v2';

let hapticsEnabled = true, tapToMoveEnabled = true;
function haptic(ms = 12) {
  try { if (hapticsEnabled && navigator.vibrate) navigator.vibrate(ms); } catch (_) {}
}

// Prevent any HUD button from stealing Space / Enter focus!
document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (btn) btn.blur();
});

// ---------- Synth RPG Audio Engine ----------
const Sound = {
  ctx: null, muted: false,
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  note(f1, f2, dur, type = 'triangle', vol = 0.09) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(now); o.stop(now + dur);
  },
  click() { this.note(740, 980, 0.04, 'triangle', 0.045); },
  jump() { this.note(230, 520, 0.12, 'triangle', 0.08); },
  land() { this.note(130, 65, 0.07, 'sine', 0.06); },
  dash() { this.note(420, 180, 0.11, 'triangle', 0.075); },
  slash(combo = 1) { this.note(460 + combo * 95, 120, 0.12, 'sawtooth', 0.085); },
  cast() { this.note(680, 1240, 0.14, 'sine', 0.085); },
  hit() { this.note(190, 70, 0.12, 'sawtooth', 0.1); },
  crit() { this.note(880, 1480, 0.13, 'sawtooth', 0.11); setTimeout(() => this.note(220, 80, 0.13, 'square', 0.1), 35); },
  hurt() { this.note(150, 62, 0.2, 'sawtooth', 0.12); },
  loot() { this.note(880, 1320, 0.1, 'sine', 0.09); },
  plant() { this.note(220, 330, 0.08, 'triangle', 0.09); },
  water() { this.note(440, 680, 0.08, 'sine', 0.075); setTimeout(() => this.note(600, 880, 0.09, 'sine', 0.075), 55); },
  harvest() { this.note(523, 659, 0.09, 'triangle', 0.09); setTimeout(() => this.note(784, 1046, 0.16, 'triangle', 0.09), 55); },
  dualTech() { [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.note(f, f * 1.04, 0.25, 'triangle', 0.1), i * 50)); },
  fanfare() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => setTimeout(() => this.note(f, f * 1.01, 0.32, 'triangle', 0.11), i * 90)); },
  levelUp() { this.fanfare(); }
};


;

/* ====== MODULE: js/sprites.js ====== */
// Skybloom Chronicles — Octopath HD-2D Pixel-Art Sprite Matrices
// =========================================================================
// TRUE OCTOPATH TRAVELER HD-2D PIXEL-ART ENGINE (HUE-SHIFTED PIXEL GRIDS)
// =========================================================================
function renderPixelGrid(grid, palette, scale = 1) {
  const h = grid.length, w = grid[0].length;
  const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c;
}

function canvasToPixelTex(canvas, rx = 1, ry = 1, releaseCanvas = false) {
  if (window.Engine4 && Engine4.canvasToDataTex) {
    return Engine4.canvasToDataTex(canvas, { rx, ry, releaseCanvas });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  if (rx > 1 || ry > 1) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rx, ry); }
  return tex;
}

function makePixelTexture(w, h, drawFn, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return canvasToPixelTex(c, rx, ry, true);
}

// --- OCTOPATH-STYLE 20x24 PIXEL-GRID HERO SPRITES (Idle, WalkA, WalkB, Jump, Slash) ---
// Hue-shifted palette: cool indigo outlines (#1c162b), warm sunlit highlights, deep teal/slate shadows
const ROWAN_PAL = {
  o: '#1c162b', // deep indigo ink outline
  H: '#a83226', h: '#e05b3f', d: '#661a18', // auburn hair (base, highlight, shadow)
  S: '#f5cfa0', s: '#d69d72', // skin + warm shadow
  E: '#162038', e: '#ffffff', // eyes
  R: '#b8252a', r: '#e0483e', k: '#6e141c', // crimson traveler cloak
  A: '#8b9bb4', a: '#dce5f2', m: '#4b5a73', // steel pauldrons/armor
  G: '#f2c14e', g: '#a6741e', // antique gold trim
  N: '#2b3654', n: '#1b2236', // dark navy tunic
  B: '#5c341d', b: '#381d0f', // leather boots/belt
  W: '#e8f1fc', w: '#9fb4d1', c: '#38bdf8'  // runeblade steel + cyan rune
};

const ROWAN_IDLE = [
  '....................',
  '.......oooooo.......',
  '.....oohHHhHHoo.....',
  '....ohHHHHHHHHdo....',
  '....oHdHddddHdHo....',
  '....ooAAGGGAAAoo....',
  '.....oSSSSSSSSo.....',
  '.....oSEeSSSEeo.....',
  '.....osSSSSSSso.....',
  '....ookRRRRRRkoo....',
  '...oAaRrrrrrrRAao...',
  '..oAmmRNNGGNNRmmAoW.',
  '..okRRRNNmmNNRRRkoW.',
  '..okRRkBBBBBBkRRkWW.',
  '...oRkkNNggNNkkRoGG.',
  '...oRkNNNNNNNNkRob..',
  '....ooNNn..nNNoo....',
  '.....oAAo..oAAo.....',
  '.....oBBo..oBBo.....',
  '.....obbo..obbo.....',
  '......oo....oo......',
  '....................'
];
const ROWAN_WALK_A = [
  '....................',
  '......oooooo........',
  '....oohHHhHHoo......',
  '...ohHHHHHHHHdo.....',
  '...oHdHddddHdHo.....',
  '...ooAAGGGAAAoo.....',
  '....oSSSSSSSSo......',
  '....oSEeSSSEeo......',
  '....osSSSSSSso......',
  '...ookRRRRRRkoo.....',
  '..oAaRrrrrrrRAao....',
  '.oAmmRNNGGNNRmmAoW..',
  '.okRRRNNmmNNRRRkoW..',
  '..okRRkBBBBBBkRRkWW.',
  '..oRkkNNggNNkkRoGG..',
  '...oRkNNNNNNNNkRob..',
  '....ooNNn..nNNoo....',
  '....oAAo....oAAo....',
  '...oBBo......oBBo...',
  '...obbo......obbo...',
  '....oo........oo....',
  '....................'
];
const ROWAN_WALK_B = [
  '....................',
  '........oooooo......',
  '......oohHHhHHoo....',
  '.....ohHHHHHHHHdo...',
  '.....oHdHddddHdHo...',
  '.....ooAAGGGAAAoo...',
  '......oSSSSSSSSo....',
  '......oSEeSSSEeo....',
  '......osSSSSSSso....',
  '.....ookRRRRRRkoo...',
  '....oAaRrrrrrrRAao..',
  '...oAmmRNNGGNNRmmAoW',
  '...okRRRNNmmNNRRRkoW',
  '....okRRkBBBBBBkRRkW',
  '....oRkkNNggNNkkRoGG',
  '.....oRkNNNNNNNNkRob',
  '......ooNNnnNNoo....',
  '......oAAooAAo......',
  '......oBBoobbo......',
  '.......oo..oo.......',
  '....................',
  '....................'
];
const ROWAN_JUMP = [
  '.......oooooo.......',
  '.....oohHHhHHoo.....',
  '....ohHHHHHHHHdo....',
  '....oHdHddddHdHo....',
  '....ooAAGGGAAAoo....',
  '.....oSSSSSSSSo.....',
  '.....oSEeSSSEeo.....',
  '...oookRRRRRRkooo...',
  '..oRraRrrrrrrRarRo..',
  '.oRRmmRNNGGNNRmmRRoW',
  '.okRRkNNBBBBNNkRRkWW',
  '..oRkoNNggggNNoRkoGG',
  '...oo.oAAooAAo.oo...',
  '......oBBo.oBBo.....',
  '......obbo..obbo....',
  '.......oo....oo.....',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................'
];
const ROWAN_SLASH = [
  '....................',
  '.......oooooo.......',
  '.....oohHHhHHoo.....',
  '....ohHHHHHHHHdo....',
  '....oHdHddddHdHo....',
  '....ooAAGGGAAAoo....',
  '.....oSSSSSSSSo.....',
  '.....oSEeSSSEeo.....',
  '....ookRRRRRRkoo....',
  '...oAaRrrrrrrRAao...',
  '..oAmmRNNGGNNRmmAo..',
  '..okRRRNNmmNNRRGWWWW',
  '..okRRkBBBBBBkRGcWWW',
  '...oRkkNNggNNkkRoGG.',
  '...oRkNNNNNNNNkRo...',
  '....ooNNn..nNNoo....',
  '....oAAo....oAAo....',
  '...oBBo......oBBo...',
  '...obbo......obbo...',
  '....oo........oo....',
  '....................',
  '....................'
];

const LYRA_PAL = {
  o: '#1c162b',
  H: '#e6b43c', h: '#fff099', d: '#9c681c', // golden blonde hair
  S: '#fae0be', s: '#dbb08a',
  E: '#1e3a8a', e: '#e0f2fe',
  W: '#f4f7fc', w: '#c4d2e8', // ivory vestments + cool shadow
  C: '#2d5bd6', c: '#6699ff', k: '#19327a', // royal cobalt cloak
  G: '#f2c14e', g: '#b07b1e',
  Q: '#38bdf8', q: '#bae6fd', // aether crystal
  B: '#5c341d', b: '#36235e'  // staff & boots
};

const LYRA_IDLE = [
  '....................',
  '.......oooooo.......',
  '.....oohHHhHHoo...oq',
  '....oWHHHHHHHHWo.oQq',
  '....oHhHHQQHHhHo..oG',
  '....oHdSSSSSSdHo..oB',
  '....oHdSEeSEedHo..oB',
  '....oHdsSSSSsdHo..oB',
  '....ooHGGGGGGHoo..oB',
  '...oCcWwwwwwwWCco.oB',
  '..oCckWWccccWWkcCoB.',
  '..oCckWWccccWWkcCoB.',
  '...oCkWWwwwwWWkCo.oB',
  '...oCkWGGGGGGWkCo.oB',
  '...oCkWWWWWWWWkCo.oB',
  '..oCckWWWWWWWWkcCo..',
  '..oCkGGGGGGGGGGkCo..',
  '...ooCkkWWWWkkCoo...',
  '.....obbo..obbo.....',
  '......oo....oo......',
  '....................',
  '....................'
];
const LYRA_WALK_A = [
  '....................',
  '......oooooo........',
  '....oohHHhHHoo....oq',
  '...oWHHHHHHHHWo..oQq',
  '...oHhHHQQHHhHo...oG',
  '...oHdSSSSSSdHo...oB',
  '...oHdSEeSEedHo...oB',
  '...oHdsSSSSsdHo...oB',
  '...ooHGGGGGGHoo...oB',
  '..oCcWwwwwwwWCco..oB',
  '.oCckWWccccWWkcCo.oB',
  '..oCckWWccccWWkcCoB.',
  '...oCkWWwwwwWWkCo.oB',
  '...oCkWGGGGGGWkCo.oB',
  '..oCckWWWWWWWWkcCo..',
  '..oCkGGGGGGGGGGkCo..',
  '...ooCkkWWWWkkCoo...',
  '....obbo....obbo....',
  '.....oo......oo.....',
  '....................',
  '....................',
  '....................'
];
const LYRA_JUMP = [
  '.......oooooo.......',
  '.....oohHHhHHoo...oq',
  '....oWHHHHHHHHWo.oQq',
  '....oHhHHQQHHhHo..oG',
  '....oHdSSSSSSdHo..oB',
  '....oHdSEeSEedHo..oB',
  '....ooHGGGGGGHoo..oB',
  '..oCCcWwwwwwwWcCCoB.',
  '.oCcckWWccccWWkccCo.',
  '..oCkWWGGGGGGWWkCo..',
  '..oCckWWWWWWWWkcCo..',
  '...ooCGGGGGGGGCoo...',
  '.....obbo..obbo.....',
  '......oo....oo......',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................'
];

// --- OCTOPATH PIXEL-ART TREES & FOLIAGE (64x64 Hand-Shaded Pixel Billboards!) ---
function makePixelTreeCanvas(style = 'oak') {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
  const pal = {
    oak:     { trunk: '#4f3220', tSh: '#2e1b11', l0: '#163628', l1: '#23593a', l2: '#39804a', l3: '#68b058', hi: '#a3d977' },
    autumn:  { trunk: '#4a2a1d', tSh: '#2b1610', l0: '#591d19', l1: '#94351c', l2: '#cc5b23', l3: '#eb8f34', hi: '#fad069' },
    shrine:  { trunk: '#333c52', tSh: '#1d2233', l0: '#182b52', l1: '#264b8a', l2: '#3c78bf', l3: '#6eb3eb', hi: '#bce6ff' },
    volcanic:{ trunk: '#261e2e', tSh: '#140f1a', l0: '#2d1c36', l1: '#4a253d', l2: '#7a2b2e', l3: '#c74824', hi: '#fca33d' }
  }[style];

  // Gnarled pixel trunk & roots
  ctx.fillStyle = pal.tSh; ctx.fillRect(28, 34, 9, 26); ctx.fillRect(24, 56, 17, 5);
  ctx.fillStyle = pal.trunk; ctx.fillRect(29, 34, 6, 25); ctx.fillRect(26, 56, 12, 4);
  ctx.fillStyle = '#6e4930'; ctx.fillRect(30, 36, 2, 20);

  // Layered dappled pixel-art leaf clusters (Octopath aesthetic!)
  const clusters = [
    [32, 24, 21, 16, pal.l0], [20, 30, 14, 11, pal.l0], [44, 30, 14, 11, pal.l0],
    [32, 21, 19, 14, pal.l1], [19, 27, 12, 10, pal.l1], [45, 27, 12, 10, pal.l1],
    [31, 18, 16, 12, pal.l2], [21, 24, 10, 8, pal.l2],  [42, 24, 10, 8, pal.l2],
    [29, 14, 12, 8, pal.l3],  [22, 20, 7, 5, pal.l3],   [39, 19, 7, 5, pal.l3],
    [27, 11, 7, 4, pal.hi],   [21, 18, 4, 2, pal.hi]
  ];
  clusters.forEach(([cx, cy, rx, ry, col]) => {
    ctx.fillStyle = col;
    for (let y = -ry; y <= ry; y += 2) {
      for (let x = -rx; x <= rx; x += 2) {
        const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
        const n = ((Math.abs(x * 13 + y * 29) % 10) / 10) * 0.28;
        if (d + n < 1.0) ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 2, 2);
      }
    }
  });
  return c;
}

// Grass Tuft & Wildflower Pixel Billboard (16x16)
function makeGrassTuftCanvas(flowerHex = null) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 16;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1d4a30';
  ctx.fillRect(3, 10, 2, 6); ctx.fillRect(7, 8, 2, 8); ctx.fillRect(11, 10, 2, 6);
  ctx.fillStyle = '#408f50';
  ctx.fillRect(2, 8, 2, 6); ctx.fillRect(6, 6, 2, 8); ctx.fillRect(10, 8, 2, 6);
  ctx.fillStyle = '#7acc6e';
  ctx.fillRect(2, 7, 1, 3); ctx.fillRect(6, 5, 1, 3); ctx.fillRect(11, 7, 1, 3);
  if (flowerHex) { ctx.fillStyle = flowerHex; ctx.fillRect(6, 4, 3, 2); ctx.fillStyle = '#fef08a'; ctx.fillRect(7, 4, 1, 1); }
  return c;
}

// High-detail Outlined Enemy & NPC Sprites (Hue-Shifted Indigo Outlines)
function makeOutlinedSprite(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
  fn(ctx);
  const img = ctx.getImageData(0, 0, w, h), src = new Uint8ClampedArray(img.data), out = img.data;
  const idx = (x, y) => (y * w + x) * 4;
  const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[idx(x, y) + 3] > 120;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = idx(x, y);
    if (src[i + 3] <= 120 && (op(x-1,y) || op(x+1,y) || op(x,y-1) || op(x,y+1))) {
      out[i] = 24; out[i+1] = 19; out[i+2] = 38; out[i+3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

const BRAM_CANVAS = makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(7,3,10,4,'#52627a'); px(8,4,8,2,'#8b9bb4'); px(8,5,3,2,'#f2c14e'); px(13,5,3,2,'#f2c14e');
  px(8,7,8,4,'#f0c497'); px(9,8,2,2,'#1c162b'); px(13,8,2,2,'#1c162b');
  px(7,10,10,5,'#e2e8f0'); px(9,14,6,2,'#cbd5e1');
  px(6,13,12,7,'#7c2d12'); px(8,14,8,5,'#a13d1c'); px(10,15,4,2,'#f2c14e');
  px(7,20,4,3,'#2b3654'); px(13,20,4,3,'#2b3654');
  px(19,8,4,4,'#64748b'); px(20,12,2,9,'#5c341d'); px(20,9,2,2,'#f97316');
});

const SLIME_TEX = canvasToPixelTex(makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(6,9,12,10,'#6b21a8'); px(5,11,14,8,'#7e22ce'); px(7,10,6,3,'#c084fc'); px(8,11,2,1,'#f5d0fe');
  px(8,14,2,3,'#1c162b'); px(14,14,2,3,'#1c162b'); px(8,14,1,1,'#fb7185'); px(14,14,1,1,'#fb7185');
  px(6,18,12,2,'#4c1d95');
}));

const WISP_TEX = canvasToPixelTex(makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(8,4,8,4,'#1e1b4b'); px(6,8,12,9,'#312e81'); px(8,9,8,6,'#4338ca');
  px(9,10,2,2,'#38bdf8'); px(13,10,2,2,'#38bdf8'); px(9,10,1,1,'#ffffff'); px(13,10,1,1,'#ffffff');
  px(6,17,3,4,'#1e1b4b'); px(10,17,4,5,'#1e1b4b'); px(15,17,3,4,'#1e1b4b');
}));

const KNIGHT_TEX = canvasToPixelTex(makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(9,2,6,3,'#dc2626'); px(8,5,8,5,'#475569'); px(9,7,6,2,'#0f172a'); px(10,7,2,1,'#f97316'); px(13,7,2,1,'#f97316');
  px(5,10,14,8,'#1e293b'); px(6,10,4,3,'#64748b'); px(14,10,4,3,'#64748b');
  px(9,11,6,6,'#991b1b'); px(11,12,2,4,'#f2c14e');
  px(7,18,4,5,'#334155'); px(13,18,4,5,'#334155');
  px(2,4,2,16,'#64748b'); px(1,4,4,4,'#f97316');
}));

const BOSS_TEX = canvasToPixelTex(makeOutlinedSprite(32, 32, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(3,6,6,12,'#312e81'); px(23,6,6,12,'#312e81'); // abyssal wings
  px(7,3,4,5,'#64748b'); px(21,3,4,5,'#64748b'); // horns
  px(11,6,10,6,'#1e1b2e'); px(12,8,3,2,'#f43f5e'); px(17,8,3,2,'#f43f5e');
  px(9,12,14,14,'#1e1b2e'); px(11,13,10,11,'#4c1d95'); px(14,15,4,4,'#e11d48'); px(15,16,2,2,'#fef08a');
  px(26,4,2,24,'#94a3b8'); px(18,3,10,3,'#f43f5e'); // scythe
}));

const BOSS2_TEX = canvasToPixelTex(makeOutlinedSprite(32, 32, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(10,2,2,5,'#facc15'); px(15,1,2,6,'#fef08a'); px(20,2,2,5,'#facc15');
  px(10,7,12,6,'#1c1917'); px(12,9,3,2,'#fb923c'); px(17,9,3,2,'#fb923c');
  px(7,13,18,14,'#1c1917'); px(10,14,12,11,'#9a3412'); px(13,16,6,6,'#f97316'); px(15,18,2,2,'#fef08a');
  px(3,10,4,14,'#f97316'); px(25,10,4,14,'#f97316');
}));

const LAMB_TEX = canvasToPixelTex(makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(7,10,10,7,'#f8fafc'); px(6,12,12,4,'#e2e8f0'); px(5,12,4,3,'#334155'); px(6,13,1,1,'#fef08a');
  px(8,17,2,4,'#475569'); px(14,17,2,4,'#475569');
}));

const P1_CANVASES = [ROWAN_IDLE, ROWAN_WALK_A, ROWAN_WALK_B, ROWAN_JUMP, ROWAN_SLASH].map(g => renderPixelGrid(g, ROWAN_PAL, 2));
const P2_CANVASES = [LYRA_IDLE, LYRA_WALK_A, LYRA_IDLE, LYRA_JUMP].map(g => renderPixelGrid(g, LYRA_PAL, 2));
const P1_TEX = P1_CANVASES.map(c => canvasToPixelTex(c));
const P2_TEX = P2_CANVASES.map(c => canvasToPixelTex(c));
const MIRA_CANVAS = makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(5,3,14,2,'#9f1239'); px(7,1,10,3,'#be123c'); px(8,4,8,1,'#f2c14e'); // merchant hat
  px(8,5,8,5,'#f7d0a6'); px(9,7,2,2,'#1c162b'); px(13,7,2,2,'#1c162b');
  px(7,10,10,2,'#f2c14e'); // gold scarf
  px(6,12,12,8,'#881337'); px(8,13,8,6,'#be123c'); px(16,13,4,5,'#a16207'); // burgundy cloak & satchel
  px(8,20,3,3,'#3b2218'); px(13,20,3,3,'#3b2218');
});
const GARETH_CANVAS = makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(10,1,4,3,'#dc2626'); // plume
  px(7,4,10,6,'#64748b'); px(9,6,6,2,'#1e293b'); px(10,6,1,1,'#f8fafc'); px(13,6,1,1,'#f8fafc'); // helm
  px(5,10,14,9,'#334155'); px(6,10,4,3,'#94a3b8'); px(14,10,4,3,'#94a3b8'); // pauldrons
  px(9,11,6,7,'#1d4ed8'); px(11,12,2,5,'#f2c14e'); // tabard
  px(7,19,4,4,'#475569'); px(13,19,4,4,'#475569');
  px(19,6,2,14,'#cbd5e1'); px(18,12,4,2,'#f2c14e'); // halberd
});
const SELENE_CANVAS = makeOutlinedSprite(24, 24, ctx => {
  const px = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  px(7,2,10,5,'#312e81'); px(9,3,6,2,'#e0f2fe'); // starlight hood
  px(8,6,8,4,'#f7d9c4'); px(9,7,2,2,'#38bdf8'); px(13,7,2,2,'#38bdf8');
  px(6,10,12,11,'#3730a3'); px(8,11,8,9,'#4f46e5'); px(10,11,4,8,'#e0f2fe'); // astral robes
  px(3,4,2,17,'#cbd5e1'); px(2,2,4,3,'#38bdf8'); px(3,3,2,1,'#ffffff'); // lunar staff
});

const BRAM_TEX = canvasToPixelTex(BRAM_CANVAS);
const MIRA_TEX = canvasToPixelTex(MIRA_CANVAS);
const GARETH_TEX = canvasToPixelTex(GARETH_CANVAS);
const SELENE_TEX = canvasToPixelTex(SELENE_CANVAS);

const TREE_TEX = {
  oak: canvasToPixelTex(makePixelTreeCanvas('oak')),
  autumn: canvasToPixelTex(makePixelTreeCanvas('autumn')),
  shrine: canvasToPixelTex(makePixelTreeCanvas('shrine')),
  volcanic: canvasToPixelTex(makePixelTreeCanvas('volcanic'))
};
const GRASS_TUFT_TEX = canvasToPixelTex(makeGrassTuftCanvas(null));
const FLOWER_GOLD_TEX = canvasToPixelTex(makeGrassTuftCanvas('#facc15'));
const FLOWER_BLUE_TEX = canvasToPixelTex(makeGrassTuftCanvas('#60a5fa'));

function drawPortraitToCanvas(canvasId, srcCanvas, bg = '#13192b') {
  const c = document.getElementById(canvasId); if (!c) return;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 48, 48);
  ctx.drawImage(srcCanvas, 4, 0, srcCanvas.width - 8, srcCanvas.height * 0.72, 0, 0, 48, 48);
}

// Rich Octopath-Style High-Contrast Pixel Terrain Textures (32x32)
const TEX = {
  grass: makePixelTexture(32, 32, (ctx) => {
    const shades = ['#2e5c3e', '#376b46', '#254c34', '#467d50'];
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const n = (x * 13 + y * 29 + ((x ^ y) * 7)) % 11;
      ctx.fillStyle = n < 4 ? shades[0] : (n < 7 ? shades[1] : (n < 9 ? shades[2] : shades[3]));
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = '#6da665';
    [[4,6],[13,18],[24,9],[19,27],[7,25],[27,21],[16,4]].forEach(([x,y]) => ctx.fillRect(x, y, 1, 2));
  }, 6, 6),
  autumnGrass: makePixelTexture(32, 32, (ctx) => {
    const shades = ['#7a542d', '#8c6334', '#634121', '#a3753b'];
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const n = (x * 11 + y * 23) % 10;
      ctx.fillStyle = shades[n % 4]; ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = '#d97706'; [[5,8],[18,12],[25,24],[10,26]].forEach(([x,y]) => ctx.fillRect(x, y, 2, 1));
  }, 5, 5),
  shrineStone: makePixelTexture(32, 32, (ctx) => {
    ctx.fillStyle = '#2d3a54'; ctx.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) for (let x = 0; x < 32; x += 8) {
      ctx.fillStyle = ((x + y) % 16 === 0) ? '#4b6085' : '#3d4f70';
      ctx.fillRect(x + 1, y + 1, 6, 6);
      ctx.fillStyle = '#6882ad'; ctx.fillRect(x + 1, y + 1, 5, 1);
    }
  }, 5, 5),
  obsidian: makePixelTexture(32, 32, (ctx) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const n = (x * 17 + y * 31) % 9;
      ctx.fillStyle = n < 3 ? '#1a1626' : (n < 7 ? '#292138' : '#382c4a');
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = '#ea580c';
    for (let i = 0; i < 14; i++) ctx.fillRect((i * 3) % 32, (i * 5) % 32, 2, 1);
    ctx.fillStyle = '#facc15'; ctx.fillRect(6, 10, 1, 1); ctx.fillRect(21, 20, 1, 1);
  }, 5, 5),
  cliffWall: makePixelTexture(32, 32, (ctx) => {
    ctx.fillStyle = '#362d2a'; ctx.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) {
      const ox = (y / 8) % 2 === 0 ? 0 : 8;
      for (let x = 0; x < 32; x += 16) {
        ctx.fillStyle = '#5c4e47'; ctx.fillRect((x + ox) % 32 + 1, y + 1, 14, 6);
        ctx.fillStyle = '#73635b'; ctx.fillRect((x + ox) % 32 + 1, y + 1, 13, 1);
        ctx.fillStyle = '#403530'; ctx.fillRect((x + ox) % 32 + 1, y + 6, 14, 1);
      }
    }
    // Moss overhang at top edge
    ctx.fillStyle = '#2e5c3e'; ctx.fillRect(0, 0, 32, 3);
    ctx.fillStyle = '#467d50'; for (let x = 0; x < 32; x += 4) ctx.fillRect(x, 2, 2, 2);
  }, 6, 2),
  cobble: makePixelTexture(32, 32, (ctx) => {
    ctx.fillStyle = '#363b47'; ctx.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) for (let x = 0; x < 32; x += 8) {
      const ox = (y / 8) % 2 === 0 ? 0 : 4;
      ctx.fillStyle = ((x + y) % 16 === 0) ? '#9aa3b2' : '#808999';
      ctx.fillRect((x + ox) % 32 + 1, y + 1, 6, 6);
      ctx.fillStyle = '#bcc4d1'; ctx.fillRect((x + ox) % 32 + 1, y + 1, 5, 1);
    }
  }, 4, 4),
  soilDry: makePixelTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#613820'; ctx.fillRect(0, 0, 16, 16);
    for (let y = 1; y < 16; y += 4) { ctx.fillStyle = '#422312'; ctx.fillRect(0, y, 16, 1); ctx.fillStyle = '#78472a'; ctx.fillRect(0, y+1, 16, 1); }
  }),
  soilWet: makePixelTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#361c0e'; ctx.fillRect(0, 0, 16, 16);
    for (let y = 1; y < 16; y += 4) { ctx.fillStyle = '#211007'; ctx.fillRect(0, y, 16, 1); ctx.fillStyle = '#4a2a16'; ctx.fillRect(0, y+1, 16, 1); }
  }),
  roof: makePixelTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#243b5e'; ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x += 4) {
      const ox = (y/4)%2===0 ? 0 : 2;
      ctx.fillStyle = '#37588a'; ctx.fillRect((x+ox)%16, y, 3, 3);
      ctx.fillStyle = '#182942'; ctx.fillRect((x+ox)%16, y+3, 4, 1);
    }
  }, 3, 2),
  timber: makePixelTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#d4c5ad'; ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#4d301d';
    ctx.fillRect(0, 0, 16, 2); ctx.fillRect(0, 14, 16, 2);
    ctx.fillRect(0, 0, 2, 16); ctx.fillRect(14, 0, 2, 16); ctx.fillRect(7, 0, 2, 16);
  }),
  plank: makePixelTexture(16, 16, (ctx) => {
    ctx.fillStyle = '#6e4527'; ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) { ctx.fillStyle = '#4a2c17'; ctx.fillRect(0, y, 16, 1); ctx.fillStyle = '#855634'; ctx.fillRect(0, y+1, 16, 1); }
  }, 2, 1)
};


;

/* ====== MODULE: js/world.js ====== */
// Skybloom Chronicles — Three.js HD-2D World, Islands, NPCs & Entities
// =========================================================================
// OCTOPATH HD-2D THREE.JS SCENE (TELEPHOTO DIORAMA CAMERA + TERRACED CLIFFS)
// =========================================================================
const container = document.getElementById('game-container');
const scene = new THREE.Scene();
if (window.Engine4) Engine4.installSceneGuard(scene);
// Wide 44° HD-2D diorama FOV for expansive floating-archipelago visibility!
const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 620);

const IS_MOBILE_GPU = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
window._webglContextLost = false;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: !IS_MOBILE_GPU,
    powerPreference: IS_MOBILE_GPU ? 'default' : 'high-performance',
    stencil: false,
    depth: true,
    alpha: false
  });
} catch (_) {
  renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false });
}
renderer.setClearColor(0x13203b, 1);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE_GPU ? 1.25 : 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = IS_MOBILE_GPU ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.domElement.style.background = '#0b1224';
if (container) container.style.background = '#0b1224';
container.appendChild(renderer.domElement);

renderer.domElement.addEventListener('webglcontextlost', (ev) => {
  ev.preventDefault();
  window._webglContextLost = true;
  try { if (typeof saveGame === 'function') saveGame(); } catch (_) {}
  let ov = document.getElementById('webgl-recover-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'webgl-recover-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(11,18,36,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#e2e8f0;font-family:sans-serif;text-align:center;padding:24px;';
    ov.innerHTML = '<div style="font-size:16px;font-weight:800;color:#fde68a;">3D Graphics Paused (Progress Saved)</div><div style="font-size:12px;color:#94a3b8;max-width:300px;">Android paused the WebGL context. Waiting to restore automatically, or tap below to resume immediately.</div><button type="button" onclick="location.reload()" style="padding:10px 20px;border-radius:10px;background:#f59e0b;color:#0f172a;font-weight:800;font-size:13px;border:none;">Resume Game Now</button>';
    document.body.appendChild(ov);
  }
  ov.style.display = 'flex';
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => {
  window._webglContextLost = false;
  const ov = document.getElementById('webgl-recover-overlay');
  if (ov) ov.style.display = 'none';
  if (typeof showToast === 'function') showToast('3D graphics restored!', '#6ee7b7');
}, false);

let skyMesh = null;
function buildSkyDome(topHex, midHex, botHex) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 256;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topHex); g.addColorStop(0.5, midHex); g.addColorStop(1, botHex);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  if (!skyMesh) {
    skyMesh = new THREE.Mesh(new THREE.SphereGeometry(360, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false }));
    scene.add(skyMesh);
  } else { if (skyMesh.material.map && !skyMesh.material.map._isAetherSky && skyMesh.material.map.dispose) skyMesh.material.map.dispose(); skyMesh.material.map = tex; skyMesh.material.needsUpdate = true; }
}

// Warm Octopath Golden-Hour, Amber Dusk & Moonlit Themes
const THEMES = {
  meadow: { top: '#1d2d4f', mid: '#6e7e99', bot: '#f2cfa0', fog: 0xa69b8d, hemiSky: 0xffefd1, hemiGnd: 0x263830, sun: 0xffd28a, sunI: 1.65 },
  peach:  { top: '#191433', mid: '#7d3e54', bot: '#eb9654', fog: 0x6b3b4e, hemiSky: 0xffc799, hemiGnd: 0x24182e, sun: 0xffa652, sunI: 1.7 },
  starry: { top: '#070a17', mid: '#142042', bot: '#263a66', fog: 0x111a36, hemiSky: 0x99ccff, hemiGnd: 0x101629, sun: 0x8bbef5, sunI: 1.25 }
};

const hemiLight = new THREE.HemisphereLight(0xffefd1, 0x263830, 0.62); scene.add(hemiLight);
const sunLight = new THREE.DirectionalLight(0xffd28a, 1.65);
// Dynamic follow-centered Octopath directional sunlight for crisp shadows across huge islands!
sunLight.position.set(38, 34, 22); sunLight.castShadow = true;
sunLight.shadow.mapSize.set(IS_MOBILE_GPU ? 512 : 1024, IS_MOBILE_GPU ? 512 : 1024); sunLight.shadow.camera.near = 6; sunLight.shadow.camera.far = 160;
const sd = 48;
sunLight.shadow.camera.left = -sd; sunLight.shadow.camera.right = sd; sunLight.shadow.camera.top = sd; sunLight.shadow.camera.bottom = -sd;
sunLight.shadow.bias = -0.0005; scene.add(sunLight); scene.add(sunLight.target);

// Warm Lantern & Hearth Point Lights
const forgeLight = new THREE.PointLight(0xff7b29, 3.2, 16); forgeLight.position.set(-6.0, 2.0, -2.5); scene.add(forgeLight);
const plazaLight = new THREE.PointLight(0xffcf70, 2.0, 14); plazaLight.position.set(0, 3.2, -4.2); scene.add(plazaLight);
const shrineLight = { intensity: 3.0, position: new THREE.Vector3(0, 4.5, -51.0) };
const spireLight = { intensity: 3.5, position: new THREE.Vector3(-51, 4.5, 0) };

function applyTheme(key) {
  const t = THEMES[key] || THEMES.meadow;
  buildSkyDome(t.top, t.mid, t.bot);
  scene.fog = new THREE.FogExp2(t.fog, 0.0036);
  hemiLight.color.setHex(t.hemiSky); hemiLight.groundColor.setHex(t.hemiGnd);
  sunLight.color.setHex(t.sun); sunLight.intensity = t.sunI;
  document.querySelectorAll('.theme-btn').forEach(b => {
    b.className = b.dataset.theme === key ? 'theme-btn ro-btn-gold py-1 text-[10px] font-bold' : 'theme-btn ro-btn py-1 text-[10px] font-bold';
  });
}
applyTheme('meadow');

// ---------- Terraced Voxel/Stone Diorama Islands (No Crude Cones!) ----------
const walkableSurfaces = [], clickableGroundMeshes = [], bobbingProps = [], billboardProps = [], islandGroups = [];

// Engine 2.0 Shared Geometry & Material Atlas (Cuts Android GPU memory & draw setup by ~70%)
// v19.2 Global GPU Disposal Helper (safely frees per-instance geometries/materials without touching shared atlases)
function disposeObject3D(obj, disposeTextures = false) {
  if (!obj) return;
  if (obj.parent) obj.parent.remove(obj);
  else if (typeof scene !== 'undefined') scene.remove(obj);
  if (typeof obj.traverse === 'function') {
    obj.traverse(child => {
      if (child.geometry && !child.geometry._shared && typeof child.geometry.dispose === 'function') {
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach(m => {
          if (!m || m._shared) return;
          if (disposeTextures && m.map && !m.map._shared && !m.map._isAetherSky && typeof m.map.dispose === 'function') {
            m.map.dispose();
          }
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }
}

const WORLD_SHARED = {
  treePlaneGeo: new THREE.PlaneGeometry(1, 1),
  treeShadowGeo: new THREE.CircleGeometry(0.28, 10),
  treeShadowMat: new THREE.MeshBasicMaterial({ color: 0x0b0e17, transparent: true, opacity: 0.4, depthWrite: false }),
  treeMats: {},
  tuftPlaneGeo: new THREE.PlaneGeometry(0.9, 0.9),
  tuftMats: new Map(),
  lampPostGeo: new THREE.CylinderGeometry(0.07, 0.11, 2.6, 6),
  lampPostMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.6 }),
  lampBulbGeo: new THREE.OctahedronGeometry(0.22, 0),
  lampBulbMat: new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.3 }),
  pillarStoneMat: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, flatShading: true }),
  pillarObsMat: new THREE.MeshStandardMaterial({ color: 0x2c223d, roughness: 0.85, flatShading: true }),
  pillarRuneMat: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.3 }),
  cloudMat: new THREE.MeshBasicMaterial({ color: 0xf7e8d0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
  plotSoilGeo: new THREE.BoxGeometry(1.75, 0.16, 1.75),
  plotBorderGeo: new THREE.BoxGeometry(1.92, 0.11, 1.92),
  plotBorderStdMat: new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 }),
  plotBorderBonusMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.9 }),
  plotGemGeo: new THREE.OctahedronGeometry(0.18, 0),
  plotGemMat: new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 1.0 }),
  oreRockGeo: new THREE.DodecahedronGeometry(0.72, 0),
  oreSpikeGeo: new THREE.OctahedronGeometry(0.28, 0),
  oreRockAetherMat: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, flatShading: true }),
  oreRockSunMat: new THREE.MeshStandardMaterial({ color: 0x3b2c40, roughness: 0.9, flatShading: true }),
  oreCrysAetherMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.05, flatShading: true }),
  oreCrysSunMat: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.05, flatShading: true }),
  chestBodyGeo: new THREE.BoxGeometry(1.15, 0.62, 0.8),
  chestBodyMat: new THREE.MeshStandardMaterial({ color: 0x6b3f1d, roughness: 0.85 }),
  chestTrimGeo: new THREE.BoxGeometry(1.2, 0.14, 0.84),
  chestTrimMat: new THREE.MeshStandardMaterial({ color: 0xe5be67, metalness: 0.4, roughness: 0.4 }),
  chestLidGeo: new THREE.BoxGeometry(1.18, 0.24, 0.82),
  chestLidMat: new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.8 }),
  chestGlowGeo: new THREE.OctahedronGeometry(0.18, 0),
  chestGlowMat: new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.3 }),
  wsBaseGeo: new THREE.CylinderGeometry(0.85, 1.05, 0.35, 6),
  wsBaseMat: new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true }),
  wsObeliskGeo: new THREE.OctahedronGeometry(0.62, 0),
  horizonCrysGeo: new THREE.OctahedronGeometry(1.1, 0),
  horizonCrysMat: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.85, flatShading: true }),
  bridgePostGeo: new THREE.BoxGeometry(0.26, 1.45, 0.26),
  bridgePostMat: new THREE.MeshStandardMaterial({ color: 0x4d301d }),
  bridgePlankGeo: new THREE.BoxGeometry(3.0, 0.24, 0.72),
  projGeo: new THREE.OctahedronGeometry(0.24, 0),
  projMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 }),
  lootShardGeo: new THREE.OctahedronGeometry(0.25, 0),
  lootCoreGeo: new THREE.OctahedronGeometry(0.3, 0),
  lootShardMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2, flatShading: true }),
  lootCoreMat: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.2, flatShading: true })
};

function addTerracedIsland(id, cx, cy, cz, w, d, topTex, wallTint = 0xffffff) {
  const g = new THREE.Group(); g.position.set(cx, cy, cz);
  const wallMat = new THREE.MeshStandardMaterial({ map: TEX.cliffWall, color: wallTint, roughness: 0.94 });
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.92 });

  // Top grass/stone terrace deck (beveled rectangular diorama slab)
  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), [wallMat, wallMat, topMat, wallMat, wallMat, wallMat]);
  topSlab.position.y = -0.275; topSlab.receiveShadow = true; topSlab.castShadow = true;
  g.add(topSlab); clickableGroundMeshes.push(topSlab);

  // Stepped stone cliff tiers underneath (authentic Octopath terraced cliffs!)
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 2.2, d * 0.88), wallMat);
  t1.position.y = -1.65; t1.receiveShadow = true; g.add(t1);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 2.6, d * 0.7), wallMat);
  t2.position.y = -4.05; g.add(t2);
  const t3 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 2.8, d * 0.44), wallMat);
  t3.position.y = -6.75; g.add(t3);

  scene.add(g);
  islandGroups.push({ id, group: g, cx, cz, radius: Math.max(w, d) * 0.65, isHorizon: false });
  walkableSurfaces.push({ id, type: 'rect', minX: cx - w/2 + 0.5, maxX: cx + w/2 - 0.5, minZ: cz - d/2 + 0.5, maxZ: cz + d/2 - 0.5, topY: cy, active: true });
}

// 7 Large-Scale Multi-Tiered HD-2D Sky Territories!
addTerracedIsland('home',      0,    0.0,   0,  42, 36, TEX.grass,       0xffffff);
addTerracedIsland('south',     0,   -0.4,  46,  38, 32, TEX.grass,       0xe8d9b8);
addTerracedIsland('east',     46,    0.4,  -1,  36, 32, TEX.autumnGrass, 0xd4b294);
addTerracedIsland('northeast',46,    1.1, -46,  36, 32, TEX.autumnGrass, 0xc29e7d);
addTerracedIsland('north',     0,    0.7, -46,  36, 32, TEX.shrineStone, 0xa8b8d4);
addTerracedIsland('farnorth',  0,    1.5, -92,  40, 34, TEX.shrineStone, 0x8ea8d8);
addTerracedIsland('west',    -46,    0.6,   0,  38, 32, TEX.obsidian,    0x4b3b5c);

function addTerraceLedge(id, cx, baseY, cz, w, h, d, tex) {
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86 }));
  slab.position.set(cx, baseY + h / 2, cz); slab.receiveShadow = true; slab.castShadow = true; scene.add(slab);
  clickableGroundMeshes.push(slab);
  walkableSurfaces.push({ id, type: 'rect', minX: cx - w/2, maxX: cx + w/2, minZ: cz - d/2, maxZ: cz + d/2, topY: baseY + h, active: true });
}
// Sanctuary Town Plaza + Steps + NW Jumpable Lookout Terrace
addTerraceLedge('plaza', 0, 0, -4.5, 14.0, 0.4, 10.0, TEX.cobble);
addTerraceLedge('step1', 0, 0, 1.0, 4.2, 0.2, 1.1, TEX.cobble);
addTerraceLedge('sanct_lookout', -15.5, 0, -13.0, 7.2, 0.72, 6.2, TEX.cobble);
// Sunmeadow Western Hillock
addTerraceLedge('south_hill', -12.5, -0.4, 41.0, 9.0, 0.65, 8.0, TEX.grass);
// Emberwood Eastern Ridge
addTerraceLedge('east_ridge', 55.0, 0.4, -7.5, 10.0, 0.7, 9.5, TEX.cobble);
// Whispering Watchtower Upper Fortress
addTerraceLedge('watch_ledge', 52.0, 1.1, -51.5, 12.0, 0.6, 10.5, TEX.cobble);
addTerraceLedge('watch_step', 46.0, 1.1, -51.5, 1.6, 0.3, 4.2, TEX.cobble);
// Aether Shrine Inner Sanctum
addTerraceLedge('shrine_sanctum', 0, 0.7, -50.5, 14.0, 0.55, 11.5, TEX.shrineStone);
addTerraceLedge('shrine_step', 0, 0.7, -44.2, 4.6, 0.28, 1.4, TEX.shrineStone);
// Obsidian Spire Magma Altar
addTerraceLedge('west_altar', -52.5, 0.6, 0, 13.0, 0.6, 11.5, TEX.obsidian);
addTerraceLedge('west_step', -45.5, 0.6, 0, 1.4, 0.3, 4.6, TEX.obsidian);
// Starfall Citadel Celestial Dais + Approach Step
addTerraceLedge('citadel_step', 0, 1.5, -88.5, 5.5, 0.3, 1.6, TEX.shrineStone);
addTerraceLedge('citadel_dais', 0, 1.5, -96.5, 16.0, 0.6, 14.0, TEX.shrineStone);

// Distant Decorative Horizon Floating Islets
function addHorizonIslet(cx, cy, cz, w, d, topTex, wallTint, treeStyle) {
  const g = new THREE.Group(); g.position.set(cx, cy, cz);
  const wMat = new THREE.MeshStandardMaterial({ map: TEX.cliffWall, color: wallTint, roughness: 0.94 });
  const tMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.92 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), [wMat, wMat, tMat, wMat, wMat, wMat]);
  slab.position.y = -0.25; g.add(slab);
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 2.5, d * 0.76), wMat); base1.position.y = -1.75; g.add(base1);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 3.0, d * 0.46), wMat); base2.position.y = -4.5; g.add(base2);
  const crys = new THREE.Mesh(WORLD_SHARED.horizonCrysGeo, WORLD_SHARED.horizonCrysMat);
  crys.position.y = 2.2; g.add(crys); bobbingProps.push({ mesh: crys, baseY: 2.2, phase: cx * 0.1, amp: 0.35, spin: true });
  scene.add(g);
  islandGroups.push({ id: 'hor_' + cx + '_' + cz, group: g, cx, cz, radius: Math.max(w, d) * 0.7, isHorizon: true });
  if (treeStyle) addPixelTree(cx - w * 0.2, cy, cz + d * 0.15, treeStyle, 5.2);
}

// Soft Drifting Cloud-Sea Layers Far Below
const cloudSea = [];
for (let i = 0; i < 34; i++) {
  const cl = new THREE.Mesh(
    new THREE.PlaneGeometry(34 + (i % 4) * 12, 16 + (i % 3) * 6),
    WORLD_SHARED.cloudMat
  );
  cl.rotation.x = -Math.PI / 2;
  cl.position.set(-125 + (i * 29) % 250, -12 - (i % 3) * 3.2, -125 + (i * 33) % 210);
  scene.add(cl); cloudSea.push(cl);
}

// Volumetric Golden Dust Motes Floating in 3D Space
const moteCount = 380;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(moteCount * 3);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 190;
  motePos[i * 3 + 1] = 0.6 + Math.random() * 14;
  motePos[i * 3 + 2] = (Math.random() - 0.5) * 195 - 22;
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motePoints = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0xffe6a3, size: 0.21, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(motePoints);

// Slanted Sunbeam Shafts
const godRays = [];
function addGodRay(x, y, z, color, radius = 3.2, height = 28) {
  const ray = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius, height, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  ray.position.set(x, y + height * 0.44, z); ray.rotation.z = -0.32; ray.rotation.x = 0.12; scene.add(ray); godRays.push(ray);
}
addGodRay(-2, 0.4, -3, 0xffe49e, 3.8, 28);
addGodRay(0, -0.4, 47, 0xffe49e, 4.0, 28);
addGodRay(46, 0.4, -2, 0xfdba74, 3.5, 28);
addGodRay(52, 1.7, -51.5, 0xfdba74, 3.6, 30);
addGodRay(0, 1.25, -50.5, 0x7dd3fc, 3.8, 30);
addGodRay(-52, 1.2, 0, 0xfb923c, 4.0, 28);
addGodRay(0, 2.1, -96.5, 0x93c5fd, 4.8, 34);

// ---------- Octopath-Style Pixel-Art Trees, Grass Tufts & Architecture ----------
function addPixelTree(x, y, z, style = 'oak', size = 4.8) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  let mat = WORLD_SHARED.treeMats[style];
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: TREE_TEX[style], transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 });
    WORLD_SHARED.treeMats[style] = mat;
  }
  const plane = new THREE.Mesh(WORLD_SHARED.treePlaneGeo, mat);
  plane.scale.set(size, size, 1);
  plane.position.y = size * 0.48; plane.castShadow = true; g.add(plane);
  const sh = new THREE.Mesh(WORLD_SHARED.treeShadowGeo, WORLD_SHARED.treeShadowMat);
  sh.scale.setScalar(size);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; g.add(sh);
  scene.add(g); billboardProps.push({ plane, shadow: sh, phase: x * 0.7 + z * 0.3 });
}
// Sanctuary Oaks
[[-17.5,0,-14.0,'oak',5.4],[-18.0,0,7.5,'oak',5.0],[17.5,0,-14.0,'oak',5.5],[17.8,0,-3.0,'oak',4.8],[-14.5,0,13.5,'oak',5.0],[10.5,0,14.0,'oak',4.8],[-18.2,0,-3.5,'oak',4.9]].forEach(a => addPixelTree(...a));
// Sunmeadow Overlook Oaks
[[-15.5,-0.4,35.5,'oak',5.2],[15.5,-0.4,35.5,'oak',5.0],[-16.0,-0.4,56.5,'oak',5.4],[15.2,-0.4,57.0,'oak',5.1],[6.5,-0.4,38.0,'oak',4.6]].forEach(a => addPixelTree(...a));
// Emberwood Autumn Forest
[[32.0,0.4,-13.5,'autumn',5.3],[59.5,0.4,-13.5,'autumn',5.5],[60.0,0.4,10.5,'autumn',5.0],[33.0,0.4,11.0,'autumn',4.8],[43.5,0.4,10.0,'autumn',4.6],[58.0,0.4,-1.0,'autumn',5.1]].forEach(a => addPixelTree(...a));
// Whispering Watchtower Highland Pines
[[32.0,1.1,-58.0,'autumn',5.3],[60.5,1.1,-58.0,'autumn',5.5],[60.0,1.1,-34.0,'autumn',4.9],[32.5,1.1,-34.0,'autumn',4.7]].forEach(a => addPixelTree(...a));
// Aether Shrine Crystalline Pines
[[-14.5,0.7,-58.5,'shrine',5.2],[14.5,0.7,-58.5,'shrine',5.4],[-15.0,0.7,-34.5,'shrine',4.7],[15.0,0.7,-34.5,'shrine',4.7]].forEach(a => addPixelTree(...a));
// Obsidian Spire Volcanic Trees
[[-32.5,0.6,-12.5,'volcanic',4.9],[-61.0,0.6,-12.5,'volcanic',5.4],[-61.0,0.6,12.5,'volcanic',5.2],[-33.0,0.6,12.0,'volcanic',4.8]].forEach(a => addPixelTree(...a));
// Starfall Citadel Celestial Pines
[[-16.5,1.5,-105.0,'shrine',5.8],[16.5,1.5,-105.0,'shrine',5.8],[-16.5,1.5,-79.5,'shrine',5.0],[16.5,1.5,-79.5,'shrine',5.0]].forEach(a => addPixelTree(...a));

// 6 Ambient Horizon Floating Islets
addHorizonIslet(-92, 3.0, -52, 16, 13, TEX.shrineStone, 0x8ea8d8, 'shrine');
addHorizonIslet(96, 2.2, -62, 18, 14, TEX.autumnGrass, 0xc29e7d, 'autumn');
addHorizonIslet(92, -1.5, 38, 15, 13, TEX.grass, 0xe8d9b8, 'oak');
addHorizonIslet(-88, -1.0, 44, 16, 13, TEX.grass, 0xd6d1c4, 'oak');
addHorizonIslet(-58, 3.8, -104, 16, 14, TEX.shrineStone, 0x9aaed4, 'shrine');
addHorizonIslet(58, 3.2, -102, 17, 13, TEX.shrineStone, 0x9aaed4, 'shrine');

// Swaying Pixel Grass Tufts & Wildflowers
function addGrassTuft(x, y, z, tex) {
  let mat = WORLD_SHARED.tuftMats.get(tex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
    WORLD_SHARED.tuftMats.set(tex, mat);
  }
  const plane = new THREE.Mesh(WORLD_SHARED.tuftPlaneGeo, mat);
  plane.position.set(x, y + 0.4, z); scene.add(plane);
  billboardProps.push({ plane, phase: x + z });
}
[[-11,0,6,GRASS_TUFT_TEX],[-13,0,10,FLOWER_GOLD_TEX],[9,0,10,GRASS_TUFT_TEX],[11,0,2,FLOWER_BLUE_TEX],[12,0,-8,GRASS_TUFT_TEX],[-13,0,-2,FLOWER_GOLD_TEX],[36,0.4,-4,GRASS_TUFT_TEX],[52,0.4,4,FLOWER_GOLD_TEX],[-8,0.7,-38,FLOWER_BLUE_TEX],[8,0.7,-38,FLOWER_BLUE_TEX],[-8,-0.4,38,FLOWER_GOLD_TEX],[8,-0.4,44,GRASS_TUFT_TEX],[4,1.5,-82,FLOWER_BLUE_TEX],[-4,1.5,-82,FLOWER_BLUE_TEX]].forEach(a => addGrassTuft(...a));

// Central Stone Aether Fountain on Raised Plaza
const fountain = new THREE.Group(); fountain.position.set(0, 0.4, -4.5);
const fBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.0, 0.55, 8), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8, flatShading: true }));
fBase.position.y = 0.28; fBase.castShadow = true; fBase.receiveShadow = true; fountain.add(fBase);
const fWater = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.15 }));
fWater.position.y = 0.52; fountain.add(fWater);
const fCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.95, flatShading: true }));
fCrystal.position.y = 1.75; fountain.add(fCrystal); bobbingProps.push({ mesh: fCrystal, baseY: 1.75, phase: 0, amp: 0.15, spin: true });
scene.add(fountain);

// Half-Timbered Sanctuary Guild Hall & Blacksmith Forge
const cottage = new THREE.Group(); cottage.position.set(-10.8, 0, -6.2); cottage.rotation.y = 0.28;
const cWalls = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.1, 4.2), new THREE.MeshStandardMaterial({ map: TEX.timber, roughness: 0.88 }));
cWalls.position.y = 1.55; cWalls.castShadow = true; cWalls.receiveShadow = true; cottage.add(cWalls);
const cRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.6, 4), new THREE.MeshStandardMaterial({ map: TEX.roof, roughness: 0.78 }));
cRoof.position.y = 4.3; cRoof.rotation.y = Math.PI / 4; cRoof.castShadow = true; cottage.add(cRoof);
const cWin = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.1), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.1 }));
cWin.position.set(1.3, 1.65, 2.12); cottage.add(cWin);
scene.add(cottage);

// Campfire Hearth
const campfire = new THREE.Group(); campfire.position.set(-7.5, 0, -2.5);
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2;
  const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true }));
  st.position.set(Math.cos(a) * 0.56, 0.14, Math.sin(a) * 0.56); campfire.add(st);
}
const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 5), new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 1.5, flatShading: true }));
flameMesh.position.y = 0.48; campfire.add(flameMesh); scene.add(campfire);

// Iron Streetlamps & Ruin Pillars
function addLamp(x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const post = new THREE.Mesh(WORLD_SHARED.lampPostGeo, WORLD_SHARED.lampPostMat);
  post.position.y = 1.3; post.castShadow = true; g.add(post);
  const bulb = new THREE.Mesh(WORLD_SHARED.lampBulbGeo, WORLD_SHARED.lampBulbMat);
  bulb.position.y = 2.68; g.add(bulb); scene.add(g);
}
[[-6.2,0.4,0.2],[6.2,0.4,0.2],[-6.2,0.4,-9.0],[6.2,0.4,-9.0],[18.5,0,-1.5],[-18.5,0,-1.5],[0,0,15.5],[0,0,-15.5]].forEach(([x,y,z]) => addLamp(x,y,z));

function addRuinPillar(x, y, z, h = 4.2, obsidian = false) {
  const mat = obsidian ? WORLD_SHARED.pillarObsMat : WORLD_SHARED.pillarStoneMat;
  const g = new THREE.Group(); g.position.set(x, y, z);
  const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, h, 0.9), mat); col.position.y = h / 2; col.castShadow = true; g.add(col);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.38, 1.25), mat); cap.position.y = h + 0.16; g.add(cap);
  if (obsidian) {
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.96), WORLD_SHARED.pillarRuneMat);
    rune.position.y = h * 0.65; g.add(rune);
  }
  scene.add(g);
}
[[-7.5,0.7,-55.5,4.8,false],[7.5,0.7,-55.5,4.8,false],[-38.0,0.6,-10.0,4.8,true],[-38.0,0.6,10.0,4.8,true],[-58.5,0.6,-8.5,5.4,true],[-58.5,0.6,8.5,5.4,true],[-8.5,1.5,-103.5,6.0,false],[8.5,1.5,-103.5,6.0,false],[-8.5,1.5,-89.5,5.2,false],[8.5,1.5,-89.5,5.2,false],[0,2.1,-103.0,6.8,false]].forEach(a => addRuinPillar(...a));

// Waterfall & Pond + Fishing Pier #1 on Sanctuary East Edge
const waterfallStrips = [];
const pond = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 5.2), new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45, roughness: 0.15 }));
pond.position.set(17.5, 0.02, 10.5); scene.add(pond);
for (let i = 0; i < 4; i++) {
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 7.6), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe, transparent: true, opacity: 0.62, side: THREE.DoubleSide }));
  s.position.set(20.6 + i * 0.26, -3.1, 11.8 + i * 0.14); s.rotation.y = -0.58; scene.add(s); waterfallStrips.push(s);
}

// Aether Shrine Crystal
const shrineGroup = new THREE.Group(); shrineGroup.position.set(0, 1.25, -53.5);
shrineGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true })));
const shrineCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95, flatShading: true }));
shrineCore.position.y = 2.8; shrineGroup.add(shrineCore); bobbingProps.push({ mesh: shrineCore, baseY: 2.8, phase: 1.2, amp: 0.25, spin: true });
scene.add(shrineGroup);

// Sunmeadow Overlook (South) Timber Gazebo & Pond #2
const gazebo = new THREE.Group(); gazebo.position.set(-10.5, -0.4, 48.0);
const gFloor = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 0.3, 6), new THREE.MeshStandardMaterial({ map: TEX.plank, roughness: 0.9 }));
gFloor.position.y = 0.15; gazebo.add(gFloor);
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2;
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.8, 0.24), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
  p.position.set(Math.cos(a) * 2.3, 1.55, Math.sin(a) * 2.3); p.castShadow = true; gazebo.add(p);
}
const gRoof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.0, 6), new THREE.MeshStandardMaterial({ map: TEX.roof, roughness: 0.8 }));
gRoof.position.y = 3.9; gRoof.castShadow = true; gazebo.add(gRoof);
scene.add(gazebo);
const southPond = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 4.6), new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45, roughness: 0.15 }));
southPond.position.set(13.5, -0.36, 56.5); scene.add(southPond);

// Whispering Watchtower (Northeast) Stone Tower + Beacon
const tower = new THREE.Group(); tower.position.set(53.0, 1.7, -53.0);
const tBody = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.4, 7.2, 8), new THREE.MeshStandardMaterial({ map: TEX.cobble, roughness: 0.88 }));
tBody.position.y = 3.6; tBody.castShadow = true; tBody.receiveShadow = true; tower.add(tBody);
const tTop = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.1, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true }));
tTop.position.y = 7.4; tower.add(tTop);
const tBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.88, 0), new THREE.MeshStandardMaterial({ color: 0xfdba74, emissive: 0xf97316, emissiveIntensity: 1.5, flatShading: true }));
tBeacon.position.y = 8.8; tower.add(tBeacon); bobbingProps.push({ mesh: tBeacon, baseY: 8.8, phase: 2.1, amp: 0.22, spin: true });
scene.add(tower);
const watchLight = { intensity: 3.0, position: new THREE.Vector3(53.0, 10.5, -53.0) };
const citadelLight = { intensity: 3.4, position: new THREE.Vector3(0, 6.2, -96.5) };

// ---------- 6 Suspension Bridges Connecting the 7 Large Territories ----------
const bridges = {};
function createBridge(id, sx, sy, sz, ex, ey, ez, costGold, costShards, label) {
  const dx = ex - sx, dz = ez - sz, len = Math.hypot(dx, dz), my = (sy + ey) / 2;
  const g = new THREE.Group(); const count = Math.max(6, Math.floor(len / 0.88));
  const plankMat = new THREE.MeshStandardMaterial({ map: TEX.plank, color: id === 'west' ? 0x6b4f78 : 0xffffff, roughness: 0.9 });
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const plank = new THREE.Mesh(WORLD_SHARED.bridgePlankGeo, plankMat);
    plank.position.set(sx + dx * t, sy + (ey - sy) * t - 0.08, sz + dz * t);
    plank.rotation.y = Math.atan2(dx, dz); plank.castShadow = true; plank.receiveShadow = true; g.add(plank);
    clickableGroundMeshes.push(plank);
  }
  g.visible = false; scene.add(g);
  const signPos = new THREE.Vector3(sx + (dx / len) * 0.4, sy + 0.7, sz + (dz / len) * 0.4);
  const sign = new THREE.Group(); sign.position.copy(signPos);
  sign.add(new THREE.Mesh(WORLD_SHARED.bridgePostGeo, WORLD_SHARED.bridgePostMat));
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.85, 0.18), new THREE.MeshStandardMaterial({ color: id === 'west' ? 0xf97316 : 0xe5be67, emissive: id === 'west' ? 0x9a3412 : 0x6b4c14, emissiveIntensity: 0.5 }));
  board.position.y = 0.65; sign.add(board); scene.add(sign);
  const surf = { id: 'bridge_' + id, type: 'bridge', sx, sy, sz, ex, ey, ez, minX: Math.min(sx, ex) - 1.7, maxX: Math.max(sx, ex) + 1.7, minZ: Math.min(sz, ez) - 1.7, maxZ: Math.max(sz, ez) + 1.7, topY: my, active: false };
  walkableSurfaces.push(surf);
  bridges[id] = { id, label, costGold, costShards, unlocked: false, group: g, sign, signPos, surf };
}
createBridge('south',    0,     0.0,  17.8,   0,   -0.4,  30.2,  25, 0, 'Sunmeadow Orchard Bridge');
createBridge('east',    20.8,   0.05, -1.0,  28.2,  0.4,  -1.0,  40, 0, 'Emberwood Bridge');
createBridge('ne',      46.0,   0.4, -16.8,  46.0,  1.1, -30.2,  65, 1, 'Skywatch Highland Bridge');
createBridge('north',    0,     0.05,-17.8,   0,    0.7, -30.2,  80, 0, 'Aether Shrine Bridge');
createBridge('west',   -20.8,   0.05,  0.0, -27.2,  0.6,   0.0, 100, 2, 'Obsidian Spire Bridge');
createBridge('farnorth', 0,     0.7, -61.8,   0,    1.5, -75.2, 140, 3, 'Starfall Citadel Bridge');

// ---------- Farming Plots (22 Total across Sanctuary, Sunmeadow, Emberwood, Watchtower & Shrine) ----------
const SEED_KEYS = ['carrot', 'berry', 'starflower', 'pumpkin'];
const CROPS = {
  carrot:     { name: 'Skyroot',     icon: '🥕', seedCost: 0,  sellPrice: 12, growTime: 10, color: 0xf97316, leaf: 0x22c55e, xp: 10 },
  berry:      { name: 'Mana Berry',  icon: '🍓', seedCost: 15, sellPrice: 36, growTime: 15, color: 0x3b82f6, leaf: 0x16a34a, xp: 18 },
  starflower: { name: 'Starflower',  icon: '🌸', seedCost: 30, sellPrice: 72, growTime: 20, color: 0xf472b6, leaf: 0x22c55e, xp: 30 },
  pumpkin:    { name: 'Sun Pumpkin', icon: '🎃', seedCost: 55, sellPrice: 145, growTime: 26, color: 0xf59e0b, leaf: 0x15803d, xp: 48 }
};
const plots = [];
function addPlot(x, y, z, bonus = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const soilMat = new THREE.MeshStandardMaterial({ map: TEX.soilDry, roughness: 0.96 });
  const soil = new THREE.Mesh(WORLD_SHARED.plotSoilGeo, soilMat);
  soil.position.y = 0.08; soil.receiveShadow = true; g.add(soil); clickableGroundMeshes.push(soil);
  const border = new THREE.Mesh(WORLD_SHARED.plotBorderGeo, bonus > 1 ? WORLD_SHARED.plotBorderBonusMat : WORLD_SHARED.plotBorderStdMat);
  border.position.y = 0.04; g.add(border);
  const cropGroup = new THREE.Group(); cropGroup.position.y = 0.16; g.add(cropGroup);
  const readyGem = new THREE.Mesh(WORLD_SHARED.plotGemGeo, WORLD_SHARED.plotGemMat);
  readyGem.position.y = 1.45; readyGem.visible = false; g.add(readyGem);
  scene.add(g);
  plots.push({ x, y, z, bonus, soilMat, cropGroup, readyGem, state: 'empty', cropKey: null, growth: 0 });
}
// Sanctuary Homestead (10 plots: 2x5)
for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) addPlot(-5.4 + c * 2.2, 0, 4.4 + r * 2.35, 1);
// Sunmeadow Orchard Fertile Terrace (6 plots, 1.5x yield)
for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) addPlot(-3.2 + c * 2.4, -0.4, 41.5 + r * 2.4, 1.5);
// Emberwood Woodland Plots (2 plots)
addPlot(36.0, 0.4, 5.5, 1.25); addPlot(38.6, 0.4, 5.5, 1.25);
// Whispering Watchtower Starlight Terrace (2 plots, 2x yield)
addPlot(36.5, 1.1, -39.5, 2); addPlot(39.2, 1.1, -39.5, 2);
// Aether Shrine Sanctum Plots (2 plots, 2x yield)
addPlot(-5.5, 0.7, -38.5, 2); addPlot(5.5, 0.7, -38.5, 2);

const SHARED_STEM_GEO = new THREE.BoxGeometry(0.14, 0.55, 0.14);
const SHARED_FRUIT_GEO = new THREE.DodecahedronGeometry(0.32, 0);
function rebuildCropVisual(p) {
  const wantMap = (p.state === 'watered' || p.state === 'ready') ? TEX.soilWet : TEX.soilDry;
  if (p.soilMat.map !== wantMap) { p.soilMat.map = wantMap; p.soilMat.needsUpdate = true; }
  p.readyGem.visible = p.state === 'ready';
  if (p.state === 'empty' || !p.cropKey) {
    p.cropGroup.visible = false;
    return;
  }
  const c = CROPS[p.cropKey], s = p.state === 'ready' ? 1.0 : (0.3 + p.growth * 0.65);
  if (!p.stemMesh) {
    p.stemMat = new THREE.MeshStandardMaterial({ color: c.leaf });
    p.stemMesh = new THREE.Mesh(SHARED_STEM_GEO, p.stemMat);
    p.stemMesh.position.y = 0.25;
    p.cropGroup.add(p.stemMesh);
    p.fruitMat = new THREE.MeshStandardMaterial({ color: c.color, emissive: 0x000000, emissiveIntensity: 0, flatShading: true });
    p.fruitMesh = new THREE.Mesh(SHARED_FRUIT_GEO, p.fruitMat);
    p.fruitMesh.position.y = 0.58;
    p.fruitMesh.castShadow = true;
    p.cropGroup.add(p.fruitMesh);
  }
  p.cropGroup.visible = true;
  p.cropGroup.scale.setScalar(s);
  p.stemMat.color.setHex(c.leaf);
  p.fruitMat.color.setHex(c.color);
  p.fruitMat.emissive.setHex(p.state === 'ready' ? c.color : 0x000000);
  p.fruitMat.emissiveIntensity = p.state === 'ready' ? 0.35 : 0;
}

// ---------- GENERAL RPG GAMEPLAY: Ore Veins, Treasure Chests, Fishing Piers & Fast-Travel Waystones ----------
const oreNodes = [];
function addOreVein(x, y, z, kind = 'aether') {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const isSun = kind === 'sunstone';
  const rock = new THREE.Mesh(WORLD_SHARED.oreRockGeo, isSun ? WORLD_SHARED.oreRockSunMat : WORLD_SHARED.oreRockAetherMat);
  rock.position.y = 0.42; rock.castShadow = true; g.add(rock);
  const crystalMat = isSun ? WORLD_SHARED.oreCrysSunMat : WORLD_SHARED.oreCrysAetherMat;
  const spikes = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(WORLD_SHARED.oreSpikeGeo, crystalMat);
    sp.position.set((i - 1) * 0.32, 0.85 + (i === 1 ? 0.2 : 0), (i % 2 - 0.5) * 0.25);
    sp.rotation.z = (i - 1) * 0.35; spikes.add(sp);
  }
  g.add(spikes); scene.add(g);
  oreNodes.push({ x, y, z, kind, group: g, spikes, ready: true, respawnT: 0 });
}
[
  [15.5, 0.0, -12.5, 'aether'],
  [12.5, -0.4, 42.5, 'aether'], [14.0, -0.4, 48.0, 'aether'],
  [40.0, 0.4, -12.0, 'aether'], [58.0, 0.4, 6.0, 'aether'],
  [34.5, 1.1, -55.0, 'aether'], [58.0, 1.1, -40.0, 'sunstone'],
  [-12.5, 0.7, -42.0, 'aether'], [12.5, 0.7, -42.0, 'aether'],
  [-35.0, 0.6, -10.5, 'sunstone'], [-36.0, 0.6, 10.5, 'sunstone'], [-58.0, 0.6, 4.5, 'sunstone'],
  [-13.5, 1.5, -99.0, 'sunstone'], [13.5, 1.5, -99.0, 'sunstone']
].forEach(a => addOreVein(...a));

const chests = [];
function addChest(id, x, y, z, gold, shards, cores, stews, label) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const body = new THREE.Mesh(WORLD_SHARED.chestBodyGeo, WORLD_SHARED.chestBodyMat);
  body.position.y = 0.31; body.castShadow = true; g.add(body);
  const trim = new THREE.Mesh(WORLD_SHARED.chestTrimGeo, WORLD_SHARED.chestTrimMat);
  trim.position.y = 0.52; g.add(trim);
  const lid = new THREE.Mesh(WORLD_SHARED.chestLidGeo, WORLD_SHARED.chestLidMat);
  lid.position.set(0, 0.72, 0); g.add(lid);
  const glow = new THREE.Mesh(WORLD_SHARED.chestGlowGeo, WORLD_SHARED.chestGlowMat);
  glow.position.y = 1.25; g.add(glow); bobbingProps.push({ mesh: glow, baseY: 1.25, phase: x + z, amp: 0.14, spin: true });
  scene.add(g);
  chests.push({ id, x, y, z, gold, shards, cores, stews, label, opened: false, lid, glow });
}
addChest('c1', -15.5, 0.72, -13.0, 35, 1, 0, 1, 'Sanctuary Lookout Chest');
addChest('c2', -12.5, 0.25,  41.0, 50, 1, 0, 1, 'Sunmeadow Hillock Chest');
addChest('c3',  55.5, 1.1,   -7.5, 65, 1, 0, 1, 'Emberwood Ridge Chest');
addChest('c4',  56.0, 1.7,  -49.0, 95, 2, 0, 1, 'Watchtower Vault Chest');
addChest('c5',   0.0, 1.25, -55.0,110, 1, 1, 1, 'Aether Reliquary Chest');
addChest('c6', -36.5, 0.6,   -6.5, 85, 2, 0, 1, 'Basalt Cache');
addChest('c7', -57.5, 1.2,    0.0,140, 0, 1, 2, 'Obsidian Sovereign Chest');
addChest('c8',   0.0, 2.1, -101.5,240, 2, 2, 2, 'Starfall Royal Chest');

const fishingSpots = [];
function addFishingPier(id, x, y, z, label) {
  const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.8), new THREE.MeshStandardMaterial({ map: TEX.plank, roughness: 0.9 }));
  pier.position.set(x, y + 0.1, z); pier.receiveShadow = true; pier.castShadow = true; scene.add(pier);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 16), new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  ripple.rotation.x = -Math.PI / 2; ripple.position.set(x + 1.6, y + 0.08, z); scene.add(ripple);
  fishingSpots.push({ id, x, y, z, label, ripple, cd: 0 });
}
addFishingPier('fish1', 14.6, 0.0, 10.5, 'Sanctuary Pond');
addFishingPier('fish2', 10.6, -0.4, 56.5, 'Sunmeadow Pond');

const waystones = [];
function addWaystone(id, name, x, y, z, unlocked = false) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const base = new THREE.Mesh(WORLD_SHARED.wsBaseGeo, WORLD_SHARED.wsBaseMat);
  base.position.y = 0.18; g.add(base);
  const obelisk = new THREE.Mesh(WORLD_SHARED.wsObeliskGeo, new THREE.MeshStandardMaterial({ color: unlocked ? 0x38bdf8 : 0x64748b, emissive: unlocked ? 0x0284c7 : 0x1e293b, emissiveIntensity: unlocked ? 1.1 : 0.2, flatShading: true }));
  obelisk.scale.set(0.85, 2.2, 0.85); obelisk.position.y = 1.9; g.add(obelisk);
  bobbingProps.push({ mesh: obelisk, baseY: 1.9, phase: x * 0.2, amp: 0.18, spin: true });
  scene.add(g);
  waystones.push({ id, name, x, y, z, unlocked, obelisk });
}
addWaystone('ws_home', 'Sanctuary Plaza', 5.8, 0.4, -4.5, true);
addWaystone('ws_east', 'Emberwood Frontier', 35.0, 0.4, -7.0, false);
addWaystone('ws_north', 'Aether Shrine', -10.5, 0.7, -36.5, false);
addWaystone('ws_citadel', 'Starfall Citadel', -11.5, 1.5, -81.0, false);

// ---------- HD-2D Sprite Billboard with Independent Ground Shadow ----------
function makeBillboard(tex, w, h, shadowR = 0.55) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.62 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  plane.position.y = h * 0.5; plane.castShadow = true; g.add(plane);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(shadowR, 14), new THREE.MeshBasicMaterial({ color: 0x060812, transparent: true, opacity: 0.52, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.05; scene.add(shadow);
  return { group: g, plane, mat, shadow };
}

// Engine 2.0 Zero-Allocation Dust Particle Pool (64 pre-warmed meshes, 0 runtime allocations!)
const DUST_GEO = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const DUST_POOL_SIZE = 64;
const dustParticles = [];
const _dustPool = [];
for (let i = 0; i < DUST_POOL_SIZE; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xefe2c6, transparent: true, opacity: 0.85 });
  const mesh = new THREE.Mesh(DUST_GEO, mat);
  mesh.visible = false;
  scene.add(mesh);
  _dustPool.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, active: false });
}
let _dustCursor = 0;
function spawnDust(pos, count = 5, color = 0xefe2c6) {
  for (let i = 0; i < count; i++) {
    const dp = _dustPool[_dustCursor];
    _dustCursor = (_dustCursor + 1) % DUST_POOL_SIZE;
    dp.mat.color.setHex(color);
    dp.mat.opacity = 0.85;
    dp.mesh.position.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + 0.15, pos.z + (Math.random() - 0.5) * 0.5);
    dp.mesh.visible = true;
    dp.vx = (Math.random() - 0.5) * 2.4;
    dp.vy = 1.2 + Math.random() * 1.4;
    dp.vz = (Math.random() - 0.5) * 2.4;
    dp.life = 0.35;
    if (!dp.active) { dp.active = true; dustParticles.push(dp); }
  }
}

// Engine 2.0 Zero-Allocation Projectile & Loot Mesh Pools
const _projMeshPool = [];
for (let i = 0; i < 32; i++) {
  const pm = new THREE.Mesh(WORLD_SHARED.projGeo, WORLD_SHARED.projMat);
  pm.visible = false;
  scene.add(pm);
  _projMeshPool.push(pm);
}
function acquireProjectileMesh() {
  for (let i = 0; i < _projMeshPool.length; i++) {
    if (!_projMeshPool[i].visible) { _projMeshPool[i].visible = true; return _projMeshPool[i]; }
  }
  const fallback = _projMeshPool[0];
  fallback.visible = true;
  return fallback;
}
function releaseProjectileMesh(m) {
  if (m) m.visible = false;
}

const _lootMeshPool = [];
for (let i = 0; i < 24; i++) {
  const lm = new THREE.Mesh(WORLD_SHARED.lootShardGeo, WORLD_SHARED.lootShardMat);
  lm.visible = false;
  scene.add(lm);
  _lootMeshPool.push(lm);
}
function releaseLootMesh(m) {
  if (m) m.visible = false;
}

const bramSprite = makeBillboard(BRAM_TEX, 1.95, 1.95, 0.55);
const bramPos = new THREE.Vector3(-5.2, 0.4, -3.5);
bramSprite.group.position.copy(bramPos); bramSprite.shadow.position.set(bramPos.x, bramPos.y + 0.04, bramPos.z); scene.add(bramSprite.group);

// Merchant Mira (Sanctuary Plaza East) + Wooden Market Canopy
const miraSprite = makeBillboard(MIRA_TEX, 1.9, 1.95, 0.52);
const miraPos = new THREE.Vector3(4.2, 0.4, -1.2);
miraSprite.group.position.copy(miraPos); miraSprite.shadow.position.set(miraPos.x, miraPos.y + 0.04, miraPos.z); scene.add(miraSprite.group);
const stall = new THREE.Group(); stall.position.set(5.6, 0.4, -0.4);
const sBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 1.1), new THREE.MeshStandardMaterial({ map: TEX.plank, roughness: 0.9 }));
sBase.position.y = 0.45; sBase.castShadow = true; stall.add(sBase);
const sCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 1.4), new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.8 }));
sCanopy.position.y = 2.2; sCanopy.rotation.x = 0.15; stall.add(sCanopy);
scene.add(stall);

// Skyguard Bounty Board (Sanctuary Plaza North)
const boardPos = new THREE.Vector3(2.4, 0.4, -8.2);
const bBoard = new THREE.Group(); bBoard.position.copy(boardPos);
bBoard.add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 0.16), new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })));
bBoard.children[0].position.y = 1.45;
const bPaper = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.19), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0x78350f, emissiveIntensity: 0.25 }));
bPaper.position.y = 1.45; bBoard.add(bPaper);
[-0.75, 0.75].forEach(ox => {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 0.18), new THREE.MeshStandardMaterial({ color: 0x3b2313 }));
  post.position.set(ox, 1.0, 0); bBoard.add(post);
});
scene.add(bBoard);

// Captain Gareth (Sunmeadow Overlook Gazebo)
const garethSprite = makeBillboard(GARETH_TEX, 2.0, 2.05, 0.55);
const garethPos = new THREE.Vector3(-7.2, -0.4, 47.5);
garethSprite.group.position.copy(garethPos); garethSprite.shadow.position.set(garethPos.x, garethPos.y + 0.04, garethPos.z); scene.add(garethSprite.group);

// Seer Selene (Aether Shrine Courtyard)
const seleneSprite = makeBillboard(SELENE_TEX, 1.95, 2.05, 0.52);
const selenePos = new THREE.Vector3(8.2, 0.7, -36.5);
seleneSprite.group.position.copy(selenePos); seleneSprite.shadow.position.set(selenePos.x, selenePos.y + 0.04, selenePos.z); scene.add(seleneSprite.group);

const lambSprite = makeBillboard(LAMB_TEX, 1.35, 1.35, 0.42);
const lamb = { pos: new THREE.Vector3(10.2, 0, 4.5), dir: 0, timer: 1.5, sprite: lambSprite };
lambSprite.group.position.copy(lamb.pos); scene.add(lambSprite.group);

const moveMarker = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.44, 16), new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
moveMarker.rotation.x = -Math.PI / 2; moveMarker.visible = false; scene.add(moveMarker);
const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 20), new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }));
targetRing.rotation.x = -Math.PI / 2; targetRing.visible = false; scene.add(targetRing);

// ---------- Party ----------
function makeHero(id, name, frames, sx, sz, maxHp, maxMp) {
  const b = makeBillboard(frames[0], 2.05, 2.25, 0.54);
  b.group.position.set(sx, 0.4, sz); scene.add(b.group);
  return {
    id, name, frames, sprite: b, pos: new THREE.Vector3(sx, 0.4, sz), vel: new THREE.Vector3(),
    facing: 1, onGround: true, coyoteT: 0, jumpBufferT: 0, stepDustT: 0,
    animT: 0, atkPoseT: 0, hp: maxHp, maxHp, mp: maxMp, maxMp, downed: false,
    atkCd: 0, hurtCd: 0, dashCd: 0, dashTimer: 0, comboStep: 0, comboReset: 0,
    moveTarget: null, targetEnemy: null, interactTarget: null
  };
}
const p1 = makeHero(1, 'Rowan', P1_TEX, -1.4, -1.2, 100, 40);
const p2 = makeHero(2, 'Lyra', P2_TEX, 1.4, -1.2, 85, 60);

const slashArc = new THREE.Mesh(new THREE.RingGeometry(0.95, 2.35, 16, 1, -Math.PI * 0.65, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
slashArc.rotation.x = -Math.PI / 2; scene.add(slashArc);
let slashFXTimer = 0, castFXTimer = 0, hitStopTimer = 0, shakeTimer = 0, shakeAmp = 0;

const castRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.25, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
castRing.rotation.x = -Math.PI / 2; scene.add(castRing);

// ---------- Enemies, Projectiles & Loot ----------
const enemies = [], projectiles = [], lootDrops = [];
const floatingLayer = document.getElementById('floating-layer');

function spawnEnemy(type, x, y, z) {
  const cfg = {
    slime:  { name: 'Gloom Ooze',       hp: 52,  atk: 8,  xp: 22, gold: 18, speed: 2.3, size: 1.55, tex: SLIME_TEX,  boss: false, shardRate: 0.45, coreRate: 0 },
    wisp:   { name: 'Whisper Wraith',   hp: 72,  atk: 11, xp: 34, gold: 28, speed: 3.1, size: 1.8,  tex: WISP_TEX,   boss: false, shardRate: 0.72, coreRate: 0.1 },
    knight: { name: 'Obsidian Raydric', hp: 118, atk: 15, xp: 56, gold: 45, speed: 3.3, size: 2.2,  tex: KNIGHT_TEX, boss: false, shardRate: 0.9,  coreRate: 0.6 },
    boss:   { name: 'Blighted Warden',  hp: 260, atk: 17, xp: 165, gold: 125, speed: 2.6, size: 3.5, tex: BOSS_TEX,   boss: true,  shardRate: 1.0,  coreRate: 0.5 },
    boss2:  { name: 'Ignis Sovereign',  hp: 440, atk: 24, xp: 280, gold: 220, speed: 2.9, size: 3.9, tex: BOSS2_TEX,  boss: true,  shardRate: 1.0,  coreRate: 1.0 },
    boss3:  { name: 'Astral Colossus',  hp: 640, atk: 28, xp: 420, gold: 360, speed: 3.0, size: 4.3, tex: BOSS_TEX,   boss: true,  shardRate: 1.0,  coreRate: 1.0 }
  }[type];
  const b = makeBillboard(cfg.tex, cfg.size, cfg.size, cfg.size * 0.34);
  b.group.position.set(x, y, z); b.shadow.position.set(x, y + 0.04, z); scene.add(b.group);
  let telegraph = null;
  if (cfg.boss) {
    telegraph = new THREE.Mesh(new THREE.RingGeometry(0.4, type === 'boss3' ? 5.0 : 4.4, 24), new THREE.MeshBasicMaterial({ color: type === 'boss3' ? 0x38bdf8 : (type === 'boss2' ? 0xf97316 : 0xf43f5e), side: THREE.DoubleSide, transparent: true, opacity: 0 }));
    telegraph.rotation.x = -Math.PI / 2; telegraph.position.set(x, y + 0.08, z); scene.add(telegraph);
  }
  const barEl = document.createElement('div');
  barEl.className = 'world-bar';
  barEl.innerHTML = `<div class="w-10 h-1 bg-slate-950/80 border border-slate-300/35 rounded-[1px] overflow-hidden"><div class="h-full bg-gradient-to-r from-rose-600 to-rose-400" style="width:100%"></div></div>`;
  floatingLayer.appendChild(barEl);
  const e = { type, ...cfg, maxHp: cfg.hp, home: new THREE.Vector3(x, y, z), pos: new THREE.Vector3(x, y, z), sprite: b, alive: true, respawnT: 0, hitCd: 0, flashT: 0, aoeTimer: 4.5, telegraph, barEl };
  enemies.push(e); return e;
}
// Sunmeadow Overlook (South) Squad
spawnEnemy('slime', 7.5, -0.4, 42.0); spawnEnemy('slime', 10.5, -0.4, 48.0); spawnEnemy('slime', -6.5, -0.4, 54.0); spawnEnemy('wisp', 5.5, -0.4, 54.0);
// Emberwood Frontier (East) Squad
spawnEnemy('slime', 39.0, 0.4, -4.5); spawnEnemy('slime', 49.0, 0.4, 5.5); spawnEnemy('slime', 53.0, 0.4, -1.5); spawnEnemy('wisp', 48.0, 0.4, -10.5); spawnEnemy('wisp', 55.0, 1.1, -7.5);
// Whispering Watchtower (Northeast) Squad
spawnEnemy('wisp', 38.0, 1.1, -48.0); spawnEnemy('wisp', 45.0, 1.1, -37.0); spawnEnemy('knight', 51.0, 1.1, -43.0); spawnEnemy('knight', 44.0, 1.1, -55.0);
// Aether Shrine (North) Squad + Ch. I MVP Boss
spawnEnemy('wisp', -9.5, 0.7, -44.0); spawnEnemy('wisp', 9.5, 0.7, -44.0);
const boss1 = spawnEnemy('boss', 0, 1.25, -50.5);
// Obsidian Spire (West) Squad + Ch. II MVP Boss
spawnEnemy('knight', -37.0, 0.6, -5.5); spawnEnemy('knight', -37.0, 0.6, 6.0); spawnEnemy('knight', -46.0, 0.6, -10.0); spawnEnemy('knight', -46.0, 0.6, 10.0);
const boss2 = spawnEnemy('boss2', -52.5, 1.2, 0);
// Starfall Citadel (Far North) Squad + Ch. III MVP Boss
spawnEnemy('knight', -10.5, 1.5, -84.0); spawnEnemy('knight', 10.5, 1.5, -84.0); spawnEnemy('knight', -12.0, 1.5, -96.0); spawnEnemy('knight', 12.0, 1.5, -96.0);
const boss3 = spawnEnemy('boss3', 0, 2.1, -96.5);

function spawnLoot(type, pos) {
  const isCore = type === 'core';
  let mesh = null;
  for (let i = 0; i < _lootMeshPool.length; i++) {
    if (!_lootMeshPool[i].visible) { mesh = _lootMeshPool[i]; break; }
  }
  if (!mesh) mesh = _lootMeshPool[0];
  mesh.geometry = isCore ? WORLD_SHARED.lootCoreGeo : WORLD_SHARED.lootShardGeo;
  mesh.material = isCore ? WORLD_SHARED.lootCoreMat : WORLD_SHARED.lootShardMat;
  mesh.position.set(pos.x + (Math.random() - 0.5), pos.y + 0.75, pos.z + (Math.random() - 0.5));
  mesh.visible = true;
  lootDrops.push({ type, mesh, velY: 4.2, groundY: pos.y + 0.35, life: 30 });
}


;

/* ====== MODULE: js/systems.js ====== */
// Skybloom Chronicles — RPG Systems, Quests, Combat, Modals & Touch Controls
// ---------- Skill Trees, Stats & State ----------
const SKILL_DEFS = {
  rowan: [
    { id: 'r_cleave', name: 'Magnum Cleave', cost: 1, desc: '360° blade arc & +25% Slash ATK.' },
    { id: 'r_grit',   name: 'Endure Guard',  cost: 1, desc: '+35 Max HP & 25% damage mitigation.' },
    { id: 'r_crit',   name: 'Aura Blade',    cost: 1, desc: '+20% Crit chance & 2.0× Crit damage.' }
  ],
  lyra: [
    { id: 'l_twin',    name: 'Double Bolt',   cost: 1, desc: 'Fires 2 homing Arcane Bolts per cast.' },
    { id: 'l_conduit', name: 'SP Recovery',   cost: 1, desc: '2× SP regen & +25 Max SP for Lyra.' },
    { id: 'l_nova',    name: 'Meteor Splash', cost: 1, desc: 'Bolts detonate in an AoE arcane nova.' }
  ],
  dual: [
    { id: 'cyclone',   name: 'Aether Cyclone', mp: 15, cost: 0, desc: 'AoE storm + Party Heal + 2× Bond Boost.' },
    { id: 'flare',     name: 'Chrono Flare',   mp: 20, cost: 1, desc: 'Massive 155+ AoE crimson boss-melter.' },
    { id: 'sanctuary', name: 'Sanctuary Hymn', mp: 18, cost: 1, desc: '+75 HP, revives partner & ripens crops.' }
  ]
};
const STAT_INFO = [
  { key: 'str', label: 'STR', desc: 'Blade ATK', color: 'text-emerald-300' },
  { key: 'int', label: 'INT', desc: 'Arcane MATK & SP', color: 'text-sky-300' },
  { key: 'vit', label: 'VIT', desc: 'Max HP & DEF', color: 'text-amber-300' },
  { key: 'agi', label: 'AGI', desc: 'Speed & Dash CD', color: 'text-cyan-300' },
  { key: 'dex', label: 'DEX', desc: 'Crit Chance', color: 'text-rose-300' }
];

const state = {
  started: false, coop: true, aiP2: true, p2LastInput: -99,
  day: 1, coins: 40, xp: 0, level: 1, sp: 1, statPoints: 3,
  stats: { str: 5, int: 5, vit: 5, agi: 5, dex: 5 },
  harvested: 0, foesSlain: 0, shards: 0, cores: 0, mined: 0, fished: 0, chestsOpened: 0, bountyRank: 1, claimedBounties: [], seleneBlessedDay: 0, bestRiftFloor: 0, gear: null, life: null, cottage: null, romance: null, drama: null, v10: null, mines: null, jobs: null, town: null,
  selectedSeed: 'carrot', bondBoost: 0, dualCd: 0,
  bag: { carrot: 0, berry: 0, starflower: 0, pumpkin: 0 },
  items: { stew: 1, tonic: 1 },
  upgrades: { blade: 0, staff: 0, armor: 0, relic: 0 },
  skills: { r_cleave: false, r_grit: false, r_crit: false, l_twin: false, l_conduit: false, l_nova: false },
  unlockedDuals: ['cyclone'], equippedDual: 'cyclone',
  boss1Defeated: false, boss2Defeated: false, boss3Defeated: false, boss4Defeated: false, victoryShown: false,
  growthMult: 1.0, walkSpeed: 10, photoMode: false, cutscenesSeen: {}
};

const getRowanAtk = () => Math.round((20 + state.upgrades.blade * 16 + state.stats.str * 2.4 + (window.SkybloomGear ? SkybloomGear.getBonus().rAtk : 0)) * (state.skills.r_cleave ? 1.25 : 1) * (window.SkybloomJobs ? SkybloomJobs.getRowanJob().atkMult : 1));
const getLyraMatk = () => Math.round((18 + state.upgrades.staff * 15 + state.stats.int * 2.6 + (window.SkybloomGear ? SkybloomGear.getBonus().lMatk : 0)) * (window.SkybloomJobs ? SkybloomJobs.getLyraJob().matkMult : 1));
const getPartyDef = () => Math.min(0.75, state.stats.vit * 0.018 + (state.skills.r_grit ? 0.22 : 0) + (window.SkybloomGear ? SkybloomGear.getBonus().def : 0));
const getCritChance = () => Math.min(0.85, 0.10 + state.stats.dex * 0.018 + (state.skills.r_crit ? 0.20 : 0) + (window.SkybloomGear ? SkybloomGear.getBonus().crit : 0));
const getMoveSpeed = () => state.walkSpeed + (state.stats.agi - 5) * 0.35;

const QUESTS = [
  { id: 'q1', title: 'Ch. I · Homestead Roots',      desc: 'Harvest 3 crops & visit Elder Bram or Mira',   lore: 'When the Skybloom Core fractured, Sanctuary Isle was all that remained fertile.', done: () => state.harvested >= 3 },
  { id: 'q2', title: 'Ch. I · Sunmeadow Orchard',    desc: 'Restore South Bridge & meet Captain Gareth',   lore: 'The southern orchards hold rich soil and the Skyguard outpost.', done: () => bridges.south.unlocked },
  { id: 'q3', title: 'Ch. I · Emberwood Crossing',   desc: 'Unlock East Bridge & slay 3 Blight foes',      lore: 'Cinder-blight creatures have overrun the autumn trails of Emberwood.', done: () => bridges.east.unlocked && state.foesSlain >= 3 },
  { id: 'q4', title: 'Ch. I · Aether Shrine MVP',    desc: 'Meet Seer Selene & defeat Blighted Warden',    lore: 'The Shrine guardian was twisted by dark aether drifting from the west.', done: () => state.boss1Defeated },
  { id: 'q5', title: 'Ch. II · Skywatch & Obsidian', desc: 'Restore NE Skywatch or West Obsidian Bridge',  lore: 'Ancient beacons light the high cliffs toward the volcanic frontier.', done: () => bridges.ne.unlocked || bridges.west.unlocked },
  { id: 'q6', title: 'Ch. II · Reign of Cinders',    desc: 'Defeat the Ignis Sovereign MVP (West Isle)',   lore: 'Shattering the Sovereign breaks the fiery curse over the archipelago.', done: () => state.boss2Defeated },
  { id: 'q7', title: 'Ch. III · Starfall Citadel',   desc: 'Ascend Far North & defeat Astral Colossus',    lore: 'The final fragment of the Skybloom Core rests atop Starfall Citadel.', done: () => state.boss3Defeated }
];

const BOUNTIES = [
  { id: 'b_ooze',   title: 'Clear the Ooze Tide',  desc: 'Slay 4 foes across the islands',     cur: () => state.foesSlain,    goal: 4, rewardTxt: '75Z · 60 XP',           claim: () => { state.coins += 75; addXp(60); } },
  { id: 'b_mine',   title: 'Crystal Prospector',   desc: 'Mine 3 sparkling Ore Veins',         cur: () => state.mined,        goal: 3, rewardTxt: '90Z · 1◆ · 70 XP',     claim: () => { state.coins += 90; state.shards += 1; addXp(70); } },
  { id: 'b_fish',   title: "Angler's Feast",       desc: 'Catch 2 fish at Scenic Piers',       cur: () => state.fished,       goal: 2, rewardTxt: '85Z · 2 Stews · 60 XP', claim: () => { state.coins += 85; state.items.stew += 2; addXp(60); } },
  { id: 'b_chest',  title: 'Relic Hunter',         desc: 'Open 3 hidden Treasure Chests',      cur: () => state.chestsOpened, goal: 3, rewardTxt: '130Z · 1● · 100 XP',   claim: () => { state.coins += 130; state.cores += 1; addXp(100); } },
  { id: 'b_boss',   title: 'Sovereign Slayer',     desc: 'Defeat any Chapter MVP Boss',        cur: () => (state.boss1Defeated?1:0)+(state.boss2Defeated?1:0)+(state.boss3Defeated?1:0), goal: 1, rewardTxt: '220Z · 2◆ · 1●', claim: () => { state.coins += 220; state.shards += 2; state.cores += 1; addXp(180); } }
];

function recalcStats() {
  const vitB = (state.stats.vit - 5) * 8, intB = (state.stats.int - 5) * 5;
  const gb = window.SkybloomGear ? SkybloomGear.getBonus() : { rHp: 0, lHp: 0 };
  const mb = (window.SkybloomAshen && SkybloomAshen.getMythicBonuses) ? SkybloomAshen.getMythicBonuses() : { atk: 0, matk: 0, hp: 0, mp: 0 };
  const sb = (window.SkybloomSpire && SkybloomSpire.getSetBonuses) ? SkybloomSpire.getSetBonuses() : { atk: 0, matk: 0, hp: 0, mp: 0 };
  p1.maxHp = 100 + state.upgrades.armor * 30 + (state.skills.r_grit ? 35 : 0) + vitB + gb.rHp + mb.hp + sb.hp;
  p2.maxHp = 85 + state.upgrades.armor * 30 + vitB + gb.lHp + mb.hp + sb.hp;
  p1.maxMp = 40 + (state.level - 1) * 5 + intB + mb.mp + sb.mp;
  p2.maxMp = 60 + (state.level - 1) * 6 + (state.skills.l_conduit ? 25 : 0) + intB + mb.mp + sb.mp;
  p1.bonusAtk = (mb.atk || 0) + (sb.atk || 0);
  p2.bonusAtk = (mb.matk || 0) + (sb.matk || 0);
  p1.hp = Math.min(p1.hp, p1.maxHp); p2.hp = Math.min(p2.hp, p2.maxHp);
  p1.mp = Math.min(p1.mp, p1.maxMp); p2.mp = Math.min(p2.mp, p2.maxMp);
}

function saveGame() {
  try {
    const enginePrefs = window.SkybloomEngine ? SkybloomEngine.getPrefs() : (state.enginePrefs || null);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      saveVersion: 4, savedAt: Date.now(), enginePrefs,
      day: state.day, coins: state.coins, xp: state.xp, level: state.level, sp: state.sp, statPoints: state.statPoints,
      stats: state.stats, harvested: state.harvested, foesSlain: state.foesSlain, shards: state.shards, cores: state.cores, mined: state.mined, fished: state.fished, chestsOpened: state.chestsOpened, victoryShown: state.victoryShown, bountyRank: state.bountyRank, claimedBounties: state.claimedBounties, seleneBlessedDay: state.seleneBlessedDay, bestRiftFloor: state.bestRiftFloor || 0, gear: state.gear, life: state.life, cottage: state.cottage, romance: state.romance, drama: state.drama, v10: state.v10, mines: state.mines, jobs: state.jobs, town: state.town, ashen: state.ashen, p5: state.p5, spire: state.spire, farmV2: state.farmV2,
      bag: state.bag, items: state.items, upgrades: state.upgrades, skills: state.skills,
      unlockedDuals: state.unlockedDuals, equippedDual: state.equippedDual,
      boss1Defeated: state.boss1Defeated, boss2Defeated: state.boss2Defeated, boss3Defeated: state.boss3Defeated, boss4Defeated: !!state.boss4Defeated, cutscenesSeen: state.cutscenesSeen,
      bridges: { south: bridges.south.unlocked, east: bridges.east.unlocked, ne: bridges.ne.unlocked, north: bridges.north.unlocked, west: bridges.west.unlocked, farnorth: bridges.farnorth.unlocked, southwest: !!(bridges.southwest && bridges.southwest.unlocked), northwest: !!(bridges.northwest && bridges.northwest.unlocked), farwest: !!(bridges.farwest && bridges.farwest.unlocked) },
      plots: plots.map(p => ({ state: p.state, cropKey: p.cropKey, growth: p.growth, tilled: !!p.tilled, fert: p.fert || null })),
      chests: chests.filter(c => c.opened).map(c => c.id),
      waystones: waystones.filter(w => w.unlocked).map(w => w.id)
    }));
  } catch (_) {}
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    ['day','coins','xp','level','sp','statPoints','harvested','foesSlain','shards','cores','mined','fished','chestsOpened','victoryShown','bountyRank','seleneBlessedDay','bestRiftFloor','boss1Defeated','boss2Defeated','boss3Defeated','boss4Defeated','equippedDual'].forEach(k => { if (d[k] !== undefined) state[k] = d[k]; });
    if (d.stats) Object.assign(state.stats, d.stats);
    if (d.bag) Object.assign(state.bag, d.bag);
    if (d.items) Object.assign(state.items, d.items);
    if (d.upgrades) Object.assign(state.upgrades, d.upgrades);
    if (d.skills) Object.assign(state.skills, d.skills);
    if (d.gear) state.gear = d.gear;
    if (d.life) state.life = d.life;
    if (d.cottage) state.cottage = d.cottage;
    if (d.romance) state.romance = d.romance;
    if (d.drama) state.drama = d.drama;
    if (d.v10) state.v10 = d.v10;
    if (d.mines) state.mines = d.mines;
    if (d.jobs) state.jobs = d.jobs;
    if (d.town) state.town = d.town;
    if (d.ashen) state.ashen = d.ashen;
    if (d.p5) state.p5 = d.p5;
    if (d.spire) state.spire = d.spire;
    if (d.farmV2) state.farmV2 = d.farmV2;
    if (d.enginePrefs) {
      state.enginePrefs = d.enginePrefs;
      if (window.SkybloomEngine && SkybloomEngine.applyPrefs) SkybloomEngine.applyPrefs(d.enginePrefs);
    }
    if (d.unlockedDuals) state.unlockedDuals = d.unlockedDuals;
    if (d.cutscenesSeen) state.cutscenesSeen = d.cutscenesSeen;
    if (Array.isArray(d.claimedBounties)) state.claimedBounties = d.claimedBounties;
    if (d.bridges) Object.entries(d.bridges).forEach(([k, v]) => {
      if (v && bridges[k]) { bridges[k].unlocked = true; bridges[k].group.visible = true; bridges[k].sign.visible = false; bridges[k].surf.active = true; }
    });
    if (Array.isArray(d.plots)) d.plots.forEach((pd, i) => { if (plots[i]) { plots[i].state = pd.state; plots[i].cropKey = pd.cropKey; plots[i].growth = pd.growth; plots[i].tilled = !!pd.tilled; plots[i].fert = pd.fert || null; rebuildCropVisual(plots[i]); } });
    if (Array.isArray(d.chests)) chests.forEach(c => { if (d.chests.includes(c.id)) { c.opened = true; c.lid.rotation.x = -1.25; c.lid.position.z = -0.32; c.glow.visible = false; } });
    if (Array.isArray(d.waystones)) waystones.forEach(w => { if (d.waystones.includes(w.id)) { w.unlocked = true; w.obelisk.material.color.setHex(0x38bdf8); w.obelisk.material.emissive.setHex(0x0284c7); w.obelisk.material.emissiveIntensity = 1.1; } });
    recalcStats(); p1.hp = p1.maxHp; p2.hp = p2.maxHp; p1.mp = p1.maxMp; p2.mp = p2.maxMp;
    return true;
  } catch (_) { return false; }
}
if (loadGame()) document.getElementById('save-hint').classList.remove('hidden');

// ---------- Cutscene System ----------
let cutsceneQueue = [];
function playCutscene(id, lines) {
  if (state.cutscenesSeen[id]) return;
  state.cutscenesSeen[id] = true; cutsceneQueue = lines.slice(); showNextCutscene();
}
const PORTRAIT_MAP = { rowan: P1_CANVASES[0], lyra: P2_CANVASES[0], bram: BRAM_CANVAS, mira: MIRA_CANVAS, gareth: GARETH_CANVAS, selene: SELENE_CANVAS };
function showNextCutscene() {
  const box = document.getElementById('cutscene-box');
  if (!cutsceneQueue.length) { box.classList.add('hidden'); return; }
  const cur = cutsceneQueue.shift();
  document.getElementById('cutscene-speaker').textContent = cur.speaker;
  document.getElementById('cutscene-text').textContent = cur.text;
  drawPortraitToCanvas('cutscene-portrait', PORTRAIT_MAP[cur.portrait] || BRAM_CANVAS);
  box.classList.remove('hidden');
}
document.getElementById('btn-cutscene-next').addEventListener('click', e => { e.stopPropagation(); Sound.click(); showNextCutscene(); });
document.getElementById('cutscene-box').addEventListener('click', () => { Sound.click(); showNextCutscene(); });

// ---------- Floating Numbers & Toast (Engine 2.0 Zero-Alloc DOM Pool) ----------
const floatingNums = [];
const _floatPool = [];
const FLOAT_POOL_SIZE = 24;
for (let i = 0; i < FLOAT_POOL_SIZE; i++) {
  const el = document.createElement('div');
  el.className = 'float-num';
  el.style.display = 'none';
  if (floatingLayer) floatingLayer.appendChild(el);
  _floatPool.push({ el, pos: new THREE.Vector3(), life: 0, maxLife: 1.0, active: false });
}
let _floatCursor = 0;
function spawnFloatingText(text, worldPos, color = '#fde047', size = 15) {
  const slot = _floatPool[_floatCursor];
  _floatCursor = (_floatCursor + 1) % FLOAT_POOL_SIZE;
  slot.el.textContent = text;
  slot.el.style.color = color;
  slot.el.style.fontSize = size + 'px';
  slot.el.style.display = 'block';
  slot.el.style.opacity = '1';
  slot.pos.set(worldPos.x + (Math.random() - 0.5) * 0.4, worldPos.y + 2.2, worldPos.z);
  slot.life = 1.0;
  slot.maxLife = 1.0;
  if (!slot.active) { slot.active = true; floatingNums.push(slot); }
}
let toastTimer = null;
function showToast(msg, color) {
  const ti = document.getElementById('toast-inner'); if (!ti) return;
  ti.textContent = msg; ti.style.color = color || '';
  const t = document.getElementById('toast'); t.style.opacity = '1'; t.style.transform = 'translate(-50%, 4px)';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translate(-50%, 0)'; }, 2400);
}

// ---------- Combat, Jump, Dash & Farming ----------
function addXp(amt) {
  state.xp += amt;
  const need = state.level * 100;
  if (state.xp >= need) {
    state.xp -= need; state.level++; state.sp++; state.statPoints += 3;
    recalcStats(); p1.hp = p1.maxHp; p2.hp = p2.maxHp; p1.mp = p1.maxMp; p2.mp = p2.maxMp;
    Sound.fanfare(); if (window.AetherEngineV3) AetherEngineV3.spawnShockwave3D(p1.pos, 0x38bdf8, 4.8); spawnFloatingText('LEVEL UP!!', p1.pos, '#fde047', 22);
    showToast(`Base Level ${state.level}! +1 SP & +3 Stat Points`);
  }
}

function damageEnemy(e, dmg, isCrit = false, fromNet = false) {
  if (isCrit && window.SkybloomEngineV5) SkybloomEngineV5.triggerShake(0.32);
  if (window.SkybloomJobs) dmg = SkybloomJobs.onEnemyHit(e, dmg, isCrit);
  if (!e.alive) return;
  if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastDamage) SkybloomCoop.broadcastDamage(e, dmg, isCrit);
  e.hp = Math.max(0, e.hp - dmg); e.flashT = 0.14;
  if (isCrit) { if (window.AetherEngineV3) AetherEngineV3.spawnShockwave3D(e.pos, 0xfde047, 3.2); if (window.SkybloomMapVFX) SkybloomMapVFX.spawnShockwave(e.pos, null, 2.8); Sound.crit(); hitStopTimer = 0.038; shakeTimer = 0.16; shakeAmp = 0.22; }
  else { Sound.hit(); shakeTimer = 0.09; shakeAmp = 0.09; }
  spawnFloatingText(isCrit ? `CRIT! ${dmg}` : `${dmg}`, e.pos, isCrit ? '#fde047' : '#ffffff', isCrit ? 19 : 14);
  if (e.hp <= 0) {
    e.alive = false; e.sprite.group.visible = false; e.sprite.shadow.visible = false; e.barEl.style.display = 'none';
    if (e.telegraph) e.telegraph.material.opacity = 0;
    if (p1.targetEnemy === e) p1.targetEnemy = null;
    e.respawnT = e.boss ? 50 : 20;
    state.foesSlain++; state.coins += e.gold; addXp(e.xp); if (window.SkybloomGear) SkybloomGear.onEnemyKilled(e); if (window.SkybloomRift) SkybloomRift.onEnemyKilled(e); if (window.SkybloomExpansion) SkybloomExpansion.onEnemyKilled(e); if (window.SkybloomRegions) SkybloomRegions.onEnemyKilled(e); if (window.SkybloomJobs) SkybloomJobs.onEnemyKilled(e); if (window.SkybloomAshen) SkybloomAshen.onEnemyKilled(e); if (window.SkybloomSpire) SkybloomSpire.onEnemyKilled(e); if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastLoot) SkybloomCoop.broadcastLoot(e.gold, e.xp);
    if (Math.random() < e.shardRate) spawnLoot('shard', e.pos);
    if (Math.random() < e.coreRate) spawnLoot('core', e.pos);
    if (e.boss) { spawnLoot('shard', e.pos); spawnLoot('core', e.pos); spawnFloatingText('MVP!!', e.pos, '#facc15', 26); }
    if (e === boss1 && !state.boss1Defeated) {
      state.boss1Defeated = true; state.sp += 1; state.statPoints += 3; Sound.fanfare();
      playCutscene('ch1_clear', [
        { speaker: 'Lyra', portrait: 'lyra', text: 'The Blighted Warden has fallen! Look west—the Obsidian Spire seal is breaking!' },
        { speaker: 'Elder Bram', portrait: 'bram', text: 'Gather 2 Aether Shards and 100 Zeny to rebuild the Western Bridge and challenge the Ignis Sovereign.' }
      ]);
    } else if (e === boss2 && !state.boss2Defeated) {
      state.boss2Defeated = true; state.sp += 1; state.statPoints += 3; Sound.fanfare();
      playCutscene('ch2_clear', [
        { speaker: 'Lyra', portrait: 'lyra', text: 'The Ignis Sovereign is defeated! Look beyond the Aether Shrine—the Starfall Citadel awaits in the far north!' }
      ]);
    } else if (e === boss3) {
      state.boss3Defeated = true; state.sp += 2; Sound.fanfare();
      playCutscene('ch3_clear', [
        { speaker: 'Seer Selene', portrait: 'selene', text: 'The Astral Colossus yields! The final fragment of the Skybloom Core shines once more across all seven islands!' },
        { speaker: 'Rowan', portrait: 'rowan', text: 'We did it, Lyra—the skies are clear, and Sanctuary can finally thrive in peace.' }
      ]);
      if (!state.victoryShown) {
        state.victoryShown = true;
        document.getElementById('stat-foes').textContent = state.foesSlain;
        document.getElementById('stat-harvested').textContent = state.harvested;
        document.getElementById('victory-screen').classList.remove('hidden');
        document.getElementById('victory-screen').classList.add('flex');
      }
    }
    saveGame(); updateHUD();
  }
}

function triggerRowanSlash() {
  if (p1.downed || p1.atkCd > 0) return;
  p1.comboStep = (p1.comboReset > 0) ? ((p1.comboStep % 3) + 1) : 1;
  p1.comboReset = 1.1; p1.atkCd = p1.comboStep === 3 ? 0.42 : 0.28; p1.atkPoseT = 0.22;
  Sound.slash(p1.comboStep);
  slashFXTimer = 0.22;
  slashArc.position.set(p1.pos.x, p1.pos.y + 0.85, p1.pos.z);
  slashArc.scale.setScalar(state.skills.r_cleave || p1.comboStep === 3 ? 1.4 : 1.0);
  slashArc.material.color.setHex(p1.comboStep === 3 ? 0xf97316 : 0xfde047);
  slashArc.rotation.z = p1.facing > 0 ? 0 : Math.PI;
  const base = getRowanAtk() * (p1.comboStep === 3 ? 1.45 : 1.0);
  const range = (state.skills.r_cleave || p1.comboStep === 3) ? 4.3 : 3.4;
  enemies.forEach(e => {
    if (e.alive && e.pos.distanceTo(p1.pos) < range) {
      const crit = Math.random() < getCritChance();
      damageEnemy(e, Math.round(base * (crit ? (state.skills.r_crit ? 2.0 : 1.55) : 1)), crit);
    }
  });
}

function triggerDash() {
  if (p1.downed || p1.dashCd > 0) return;
  p1.dashTimer = 0.22; p1.dashCd = Math.max(0.85, 1.5 - (state.stats.agi - 5) * 0.06);
  p1.hurtCd = Math.max(p1.hurtCd, 0.32); Sound.dash();
  spawnDust(p1.pos, 6, 0x7dd3fc);
  spawnFloatingText('EVADE', p1.pos, '#7dd3fc', 11);
}

function triggerLyraCast() {
  if (p2.downed || p2.atkCd > 0) return;
  if (p2.mp < 5) { showToast('Lyra needs SP — press [2] for Tonic'); return; }
  p2.mp -= 5; p2.atkCd = 0.36; Sound.cast();
  castFXTimer = 0.35; castRing.position.set(p2.pos.x, p2.pos.y + 0.1, p2.pos.z);
  const dmg = getLyraMatk();
  let target = p1.targetEnemy && p1.targetEnemy.alive ? p1.targetEnemy : null;
  if (!target) {
    let bestD = 15;
    enemies.forEach(e => { if (e.alive) { const d = e.pos.distanceTo(p2.pos); if (d < bestD) { bestD = d; target = e; } } });
  }
  const count = state.skills.l_twin ? 2 : 1;
  const _upY = triggerLyraCast._upY || (triggerLyraCast._upY = new THREE.Vector3(0, 1, 0));
  for (let i = 0; i < count; i++) {
    const orb = typeof acquireProjectileMesh === 'function'
      ? acquireProjectileMesh()
      : new THREE.Mesh(WORLD_SHARED.projGeo, WORLD_SHARED.projMat);
    orb.position.set(p2.pos.x, p2.pos.y + 1.1, p2.pos.z);
    if (!orb.parent) scene.add(orb);
    const dir = target
      ? new THREE.Vector3(target.pos.x - p2.pos.x, 0, target.pos.z - p2.pos.z).normalize()
      : new THREE.Vector3(p2.facing, 0, 0);
    if (count === 2) dir.applyAxisAngle(_upY, i === 0 ? -0.14 : 0.14);
    projectiles.push({ mesh: orb, dir, speed: 16.5, dmg, life: 1.35, nova: state.skills.l_nova });
  }
  updateHUD();
}

function triggerDualTech() {
  if (window.SkybloomSpire && SkybloomSpire.onDualTechUsed) SkybloomSpire.onDualTechUsed();
  if (state.dualCd > 0) return;
  const def = SKILL_DEFS.dual.find(d => d.id === state.equippedDual) || SKILL_DEFS.dual[0];
  if (p1.mp + p2.mp < def.mp) { showToast(`Need ${def.mp} combined SP for ${def.name}`); return; }
  let rem = def.mp;
  const p2Take = Math.min(p2.mp, Math.ceil(rem * 0.6)); p2.mp -= p2Take; rem -= p2Take;
  p1.mp = Math.max(0, p1.mp - rem);
  state.dualCd = 6.0; Sound.dualTech(); shakeTimer = 0.25; shakeAmp = 0.28;
  const mid = p1.pos.clone().add(p2.pos).multiplyScalar(0.5);
  if (def.id === 'cyclone') {
    state.bondBoost = 15;
    [p1, p2].forEach(h => { if (!h.downed) h.hp = Math.min(h.maxHp, h.hp + 25); });
    const dmg = 55 + getRowanAtk() + getLyraMatk();
    enemies.forEach(e => { if (e.alive && e.pos.distanceTo(mid) < 10.5) damageEnemy(e, dmg, true); });
    spawnFloatingText('✦ AETHER CYCLONE! ✦', mid, '#38bdf8', 20);
  } else if (def.id === 'flare') {
    const dmg = 115 + getRowanAtk() * 1.4 + getLyraMatk() * 1.4;
    enemies.forEach(e => { if (e.alive && e.pos.distanceTo(mid) < 12) damageEnemy(e, Math.round(dmg), true); });
    spawnFloatingText('🔥 CHRONO FLARE!! 🔥', mid, '#fb923c', 21);
  } else if (def.id === 'sanctuary') {
    [p1, p2].forEach(h => { h.downed = false; h.sprite.plane.rotation.z = 0; h.hp = Math.min(h.maxHp, h.hp + 75); });
    plots.forEach(p => { if (p.state === 'watered' && Math.hypot(p.x - mid.x, p.z - mid.z) < 12) { p.growth = 1; p.state = 'ready'; rebuildCropVisual(p); } });
    spawnFloatingText('✦ SANCTUARY HYMN! ✦', mid, '#4ade80', 20);
  }
  updateHUD();
}

function usePotion(type) {
  Sound.click();
  if (type === 'stew') {
    if (state.items.stew <= 0) { showToast('No Hearth Stew — cook at Forge [B]'); return; }
    state.items.stew--; Sound.harvest();
    [p1, p2].forEach(h => { if (!h.downed) { h.hp = Math.min(h.maxHp, h.hp + 45); spawnFloatingText('+45 HP', h.pos, '#4ade80', 14); } });
  } else {
    if (state.items.tonic <= 0) { showToast('No Aether Tonic — brew at Forge [B]'); return; }
    state.items.tonic--; Sound.water();
    [p1, p2].forEach(h => { h.mp = Math.min(h.maxMp, h.mp + 35); spawnFloatingText('+35 SP', h.pos, '#38bdf8', 14); });
  }
  updateHUD(); saveGame();
}

function cycleSeed() {
  Sound.click();
  const idx = (SEED_KEYS.indexOf(state.selectedSeed) + 1) % SEED_KEYS.length;
  state.selectedSeed = SEED_KEYS[idx];
  const c = CROPS[state.selectedSeed];
  document.getElementById('seed-icon').textContent = c.icon;
  document.getElementById('seed-cost').textContent = `${c.seedCost}Z ▾`;
  showToast(`Active Seed: ${c.name} (${c.seedCost} Zeny)`);
}

function tryAction(hero) {
  if (hero.downed) return;
  const partner = hero === p1 ? p2 : p1;
  if (state.coop && partner.downed && hero.pos.distanceTo(partner.pos) < 2.8) {
    partner.downed = false; partner.hp = Math.round(partner.maxHp * 0.55); partner.sprite.plane.rotation.z = 0;
    Sound.fanfare(); spawnFloatingText('REVIVED!', partner.pos, '#4ade80', 16); updateHUD(); return;
  }
  if (hero.pos.distanceTo(bramPos) < 3.4) { openModal('camp-modal'); return; }
  if (hero.pos.distanceTo(miraPos) < 3.4) { openModal('shop-modal'); return; }
  if (hero.pos.distanceTo(boardPos) < 3.2 || hero.pos.distanceTo(garethPos) < 3.4) {
    if (hero.pos.distanceTo(garethPos) < 3.4) {
      playCutscene('meet_gareth', [
        { speaker: 'Captain Gareth', portrait: 'gareth', text: 'Well met, Rowan & Lyra! Sunmeadow Overlook is our southern bastion. Claim your Skyguard contracts here anytime.' }
      ]);
    }
    openModal('bounty-modal'); return;
  }
  if (hero.pos.distanceTo(selenePos) < 3.5) {
    playCutscene('meet_selene', [
      { speaker: 'Seer Selene', portrait: 'selene', text: 'The Aether Shrine remembers the old world. Before the Shattering, these seven islands formed a single floating crown.' },
      { speaker: 'Seer Selene', portrait: 'selene', text: 'Take my Celestial Blessing—your Bond Resonance will surge whenever you return here each day.' }
    ]);
    [p1, p2].forEach(h => { h.downed = false; h.sprite.plane.rotation.z = 0; h.hp = h.maxHp; h.mp = h.maxMp; });
    if (state.seleneBlessedDay < state.day) {
      state.seleneBlessedDay = state.day; state.bondBoost = Math.max(state.bondBoost, 60);
      Sound.fanfare(); haptic(22); spawnFloatingText('CELESTIAL BLESSING!', hero.pos, '#7dd3fc', 16);
      showToast('Seer Selene: Full Heal & 60s Bond 2×!');
    } else {
      Sound.water(); showToast('Seer Selene restored your Party HP & SP!');
    }
    updateHUD(); saveGame(); return;
  }
  for (const br of Object.values(bridges)) {
    if (!br.unlocked && hero.pos.distanceTo(br.signPos) < 3.2) {
      if (state.coins >= br.costGold && state.shards >= br.costShards) {
        state.coins -= br.costGold; state.shards -= br.costShards;
        br.unlocked = true; br.group.visible = true; br.sign.visible = false; br.surf.active = true;
        Sound.fanfare(); showToast(`${br.label} restored!`);
        if (br.id === 'west') {
          playCutscene('west_open', [
            { speaker: 'Rowan', portrait: 'rowan', text: 'The Obsidian Spire rises ahead... watch for magma shockwaves.' },
            { speaker: 'Lyra', portrait: 'lyra', text: 'Jump or Evade with Shift and unleash Chrono Flare!' }
          ]);
        }
        updateHUD(); saveGame();
      } else showToast(`${br.label} needs ${br.costGold}Z${br.costShards ? ` & ${br.costShards} Shards` : ''}`);
      return;
    }
  }
  // Waystone Attune & Fast-Travel
  for (const ws of waystones) {
    if (Math.hypot(hero.pos.x - ws.x, hero.pos.z - ws.z) < 3.4) {
      if (!ws.unlocked) {
        ws.unlocked = true; ws.obelisk.material.color.setHex(0x38bdf8); ws.obelisk.material.emissive.setHex(0x0284c7); ws.obelisk.material.emissiveIntensity = 1.1;
        Sound.fanfare(); spawnFloatingText('WAYSTONE ATTUNED!', hero.pos, '#7dd3fc', 16);
      }
      [p1, p2].forEach(h => { h.downed = false; h.sprite.plane.rotation.z = 0; h.hp = h.maxHp; h.mp = h.maxMp; });
      openModal('waystone-modal'); saveGame(); updateHUD(); return;
    }
  }
  // Open Treasure Chests
  for (const ch of chests) {
    if (!ch.opened && Math.hypot(hero.pos.x - ch.x, hero.pos.z - ch.z) < 2.9) {
      ch.opened = true; ch.lid.rotation.x = -1.25; ch.lid.position.z = -0.32; ch.glow.visible = false;
      state.coins += ch.gold; state.shards += ch.shards; state.cores += ch.cores; state.items.stew += ch.stews; state.chestsOpened++;
      addXp(45); Sound.fanfare(); haptic(24); spawnDust(new THREE.Vector3(ch.x, ch.y + 0.5, ch.z), 10, 0xfde047);
      showToast(`${ch.label}: +${ch.gold}Z${ch.shards ? ` +${ch.shards}◆` : ''}${ch.cores ? ` +${ch.cores}●` : ''}`);
      spawnFloatingText(`+${ch.gold}Z`, hero.pos, '#fde047', 17); updateHUD(); saveGame(); return;
    }
  }
  // Mine Ore Veins
  for (const ore of oreNodes) {
    if (ore.ready && Math.hypot(hero.pos.x - ore.x, hero.pos.z - ore.z) < 3.0) {
      ore.ready = false; ore.respawnT = 45; ore.spikes.visible = false;
      const zGain = ore.kind === 'sunstone' ? 28 : 16;
      state.coins += zGain; state.mined++; addXp(ore.kind === 'sunstone' ? 28 : 16);
      if (ore.kind === 'sunstone') { state.cores++; spawnFloatingText('+1 CORE', hero.pos, '#fb923c', 15); }
      else { state.shards++; spawnFloatingText('+1 SHARD', hero.pos, '#38bdf8', 15); }
      Sound.hit(); haptic(18); spawnDust(new THREE.Vector3(ore.x, ore.y + 0.4, ore.z), 8, ore.kind === 'sunstone' ? 0xfb923c : 0x7dd3fc);
      updateHUD(); saveGame(); return;
    }
  }
  // Fish at Scenic Piers
  for (const fs of fishingSpots) {
    if (fs.cd <= 0 && Math.hypot(hero.pos.x - fs.x, hero.pos.z - fs.z) < 3.2) {
      fs.cd = 4.0; Sound.water(); haptic(16);
      const roll = Math.random();
      if (roll < 0.2) {
        state.coins += 75; p1.hp = p1.maxHp; p2.hp = p2.maxHp; addXp(35);
        showToast('Caught Golden Koi! +75Z & Full Heal'); spawnFloatingText('GOLDEN KOI! +75Z', hero.pos, '#fde047', 16);
      } else if (roll < 0.6) {
        state.coins += 32; p1.mp = Math.min(p1.maxMp, p1.mp + 22); p2.mp = Math.min(p2.maxMp, p2.mp + 22); addXp(20);
        showToast('Caught Mana Carp! +32Z & +22 SP'); spawnFloatingText('MANA CARP +32Z', hero.pos, '#7dd3fc', 15);
      } else {
        state.coins += 24; p1.hp = Math.min(p1.maxHp, p1.hp + 25); p2.hp = Math.min(p2.maxHp, p2.hp + 25); addXp(16);
        showToast('Caught Sky Perch! +24Z & +25 HP'); spawnFloatingText('SKY PERCH +24Z', hero.pos, '#4ade80', 15);
      }
      state.fished++; spawnDust(new THREE.Vector3(fs.x + 1.4, fs.y + 0.2, fs.z), 6, 0xbae6fd);
      updateHUD(); saveGame(); return;
    }
  }
  let nearest = null, bestD = 2.6;
  plots.forEach(p => { const d = Math.hypot(hero.pos.x - p.x, hero.pos.z - p.z); if (d < bestD) { bestD = d; nearest = p; } });
  if (Math.hypot(hero.pos.x - 6.8, hero.pos.z - 4.8) < 2.6 && window.SkybloomFarmV19) {
    openModal('harvest-ranch-modal'); SkybloomFarmV19.render(); return;
  }
  if (nearest) {
    if (window.SkybloomFarmV19 && SkybloomFarmV19.handlePlotInteract(hero, nearest)) return;
    const targets = state.upgrades.relic > 0 ? plots.filter(p => Math.hypot(p.x - nearest.x, p.z - nearest.z) < 2.8) : [nearest];
    if (nearest.state === 'empty') {
      const crop = CROPS[state.selectedSeed];
      if (state.coins < crop.seedCost) { showToast(`Need ${crop.seedCost}Z for ${crop.name}`); return; }
      state.coins -= crop.seedCost; nearest.state = 'planted'; nearest.cropKey = state.selectedSeed; nearest.growth = 0;
      rebuildCropVisual(nearest); if (window.SkybloomCoop) SkybloomCoop.broadcastFarm(nearest); Sound.plant(); spawnFloatingText(crop.name, hero.pos, '#fde047', 12);
    } else if (nearest.state === 'planted') {
      targets.forEach(p => { if (p.state === 'planted') { p.state = 'watered'; rebuildCropVisual(p); if (window.SkybloomCoop) SkybloomCoop.broadcastFarm(p); } });
      Sound.water(); spawnFloatingText(state.upgrades.relic ? '3×3 WATERED' : 'WATERED', hero.pos, '#38bdf8', 12);
    } else if (nearest.state === 'ready') {
      let count = 0;
      targets.forEach(p => {
        if (p.state === 'ready') {
          const c = CROPS[p.cropKey], mult = p.bonus * (state.bondBoost > 0 ? 2 : 1);
          state.bag[p.cropKey] = (state.bag[p.cropKey] || 0) + mult; state.harvested += mult; addXp(c.xp * p.bonus);
          p.state = 'empty'; p.cropKey = null; p.growth = 0; rebuildCropVisual(p); if (window.SkybloomCoop) SkybloomCoop.broadcastFarm(p, Math.round(c.sell * 0.5)); count += mult;
        }
      });
      Sound.harvest(); spawnFloatingText(`+${count} Harvest`, hero.pos, '#4ade80', 14);
    }
    updateHUD(); saveGame(); return;
  }
  if (hero === p1) triggerRowanSlash(); else triggerLyraCast();
}

// ---------- Modals & UI Rendering (Pauses Combat & Resets Joystick Cleanly) ----------
let activeModal = null;
function closeAllModals() {
  activeModal = null;
  ['status-modal','skills-modal','camp-modal','journal-modal','waystone-modal','shop-modal','bounty-modal','gear-modal','rift-modal','coop-modal','homestead-modal','cottage-modal','relations-modal','hub-menu-modal','drama-modal','codex-modal','airship-modal','jobs-modal','city-bazaar-modal','town-builder-modal','ashen-modal','world-map-modal','wardrobe-modal','spire-modal'].forEach(id => {
    const el = document.getElementById(id); if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
  });
}
function openModal(id) {
  Sound.click(); closeAllModals(); activeModal = id;
  if (typeof resetJoy === 'function') resetJoy();
  p1.moveTarget = null; p1.interactTarget = null; moveMarker.visible = false;
  const el = document.getElementById(id); if (!el) return; el.classList.remove('hidden'); el.classList.add('flex');
  if (id === 'status-modal') renderStatusModal();
  if (id === 'skills-modal') renderSkillModal();
  if (id === 'ashen-modal','world-map-modal','wardrobe-modal','spire-modal' && window.SkybloomAshen) SkybloomAshen.renderModal();
  if (id === 'camp-modal') { drawPortraitToCanvas('bram-portrait', BRAM_CANVAS); updateCampUI(); }
  if (id === 'journal-modal') renderJournal();
  if (id === 'waystone-modal') renderWaystones();
  if (id === 'shop-modal') { drawPortraitToCanvas('mira-portrait', MIRA_CANVAS); updateShopUI(); }
  if (id === 'bounty-modal') { drawPortraitToCanvas('gareth-portrait', GARETH_CANVAS); renderBounties('bounty-list'); }
  if (id === 'gear-modal' && window.SkybloomGear) SkybloomGear.renderModal();
  if (id === 'rift-modal' && window.SkybloomRift) SkybloomRift.renderRiftModal();
  if (id === 'homestead-modal' && window.SkybloomLife) SkybloomLife.renderModal();
  if (id === 'cottage-modal' && window.SkybloomCottage) SkybloomCottage.renderModal();
  if (id === 'relations-modal' && window.SkybloomRomance) SkybloomRomance.renderModal();
}

function renderStatusModal() {
  document.getElementById('stat-pts-val').textContent = state.statPoints;
  document.getElementById('der-atk').textContent = getRowanAtk();
  document.getElementById('der-matk').textContent = getLyraMatk();
  document.getElementById('der-def').textContent = Math.round(getPartyDef() * 100) + '%';
  document.getElementById('der-crit').textContent = Math.round(getCritChance() * 100) + '%';
  document.getElementById('der-spd').textContent = getMoveSpeed().toFixed(1);
  const wrap = document.getElementById('stat-rows'); wrap.innerHTML = '';
  STAT_INFO.forEach(s => {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between bg-slate-950/60 border border-white/10 rounded px-2.5 py-1.5';
    row.innerHTML = `<div><span class="font-rpg font-bold ${s.color}">${s.label}</span><span class="text-[10px] text-slate-400 ml-1.5">${s.desc}</span></div>
      <div class="flex items-center gap-2"><span class="font-bold text-white tabular-nums w-5 text-right">${state.stats[s.key]}</span>
      <button type="button" class="ro-btn-gold w-5 h-5 flex items-center justify-center font-black text-xs ${state.statPoints <= 0 ? 'opacity-35 pointer-events-none' : ''}">+</button></div>`;
    row.querySelector('button').addEventListener('click', () => {
      if (state.statPoints <= 0) return;
      state.statPoints--; state.stats[s.key]++; recalcStats(); Sound.click(); renderStatusModal(); updateHUD(); saveGame();
    });
    wrap.appendChild(row);
  });
}

function renderSkillModal() {
  document.getElementById('sp-val').textContent = state.sp;
  const buildCol = (elId, list) => {
    const wrap = document.getElementById(elId); wrap.innerHTML = '';
    list.forEach(sk => {
      const owned = state.skills[sk.id];
      const row = document.createElement('div');
      row.className = `p-2 rounded border ${owned ? 'bg-emerald-950/45 border-emerald-400/50' : 'bg-slate-900/70 border-white/10'} flex items-center justify-between gap-2`;
      row.innerHTML = `<div><div class="text-xs font-bold ${owned ? 'text-emerald-300' : 'text-amber-100'}">${sk.name}</div><div class="text-[10px] text-slate-400">${sk.desc}</div></div>
        <button type="button" class="${owned ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded' : 'ro-btn-gold'} px-2 py-1 text-[10px] font-extrabold shrink-0">${owned ? 'LEARNED' : sk.cost + ' SP'}</button>`;
      if (!owned) row.querySelector('button').addEventListener('click', () => {
        if (state.sp < sk.cost) { showToast('Earn SP by leveling up or slaying MVPs'); return; }
        state.sp -= sk.cost; state.skills[sk.id] = true; recalcStats(); Sound.fanfare(); renderSkillModal(); updateHUD(); saveGame();
      });
      wrap.appendChild(row);
    });
  };
  buildCol('tree-rowan', SKILL_DEFS.rowan); buildCol('tree-lyra', SKILL_DEFS.lyra);
  const dualWrap = document.getElementById('tree-dual'); dualWrap.innerHTML = '';
  SKILL_DEFS.dual.forEach(dt => {
    const owned = state.unlockedDuals.includes(dt.id), eq = state.equippedDual === dt.id;
    const card = document.createElement('div');
    card.className = `p-2 rounded border ${eq ? 'bg-amber-500/15 border-amber-300' : 'bg-slate-900/70 border-white/10'} flex flex-col justify-between gap-1.5`;
    card.innerHTML = `<div><div class="text-xs font-rpg font-bold text-amber-200">${dt.name}</div><div class="text-[10px] text-cyan-300">${dt.mp} SP</div><div class="text-[10px] text-slate-400 mt-0.5">${dt.desc}</div></div>
      <button type="button" class="${eq ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50 rounded' : 'ro-btn-gold'} py-1 text-[10px] font-extrabold">${eq ? 'EQUIPPED' : (owned ? 'EQUIP' : `UNLOCK (${dt.cost} SP)`)}</button>`;
    card.querySelector('button').addEventListener('click', () => {
      if (!owned) { if (state.sp < dt.cost) { showToast('Not enough SP'); return; } state.sp -= dt.cost; state.unlockedDuals.push(dt.id); Sound.fanfare(); } else Sound.click();
      state.equippedDual = dt.id; renderSkillModal(); updateHUD(); saveGame();
    });
    dualWrap.appendChild(card);
  });
}

const BLADE_TIERS = ['Iron Blade', 'Skyfire Blade', 'Chrono Greatsword'];
const STAFF_TIERS = ['Oak Staff', 'Starlight Rod', 'Aether Scepter'];
function updateCampUI() {
  ['carrot','berry','starflower','pumpkin'].forEach(k => { document.getElementById('bag-' + k).textContent = state.bag[k] || 0; });
  document.getElementById('bag-shards').textContent = state.shards;
  document.getElementById('bag-cores').textContent = state.cores;
  document.getElementById('sell-value').textContent = Object.entries(state.bag).reduce((s, [k, c]) => s + (CROPS[k] ? CROPS[k].sellPrice * c : 0), 0);
  const bBtn = document.getElementById('btn-upg-blade');
  if (state.upgrades.blade < 2) { document.getElementById('upg-blade-name').textContent = BLADE_TIERS[state.upgrades.blade + 1]; bBtn.textContent = state.upgrades.blade === 0 ? '60Z' : '120Z + 1●'; bBtn.disabled = false; }
  else { document.getElementById('upg-blade-name').textContent = 'Chrono Greatsword'; bBtn.textContent = 'MAX'; bBtn.disabled = true; }
  const sBtn = document.getElementById('btn-upg-staff');
  if (state.upgrades.staff < 2) { document.getElementById('upg-staff-name').textContent = STAFF_TIERS[state.upgrades.staff + 1]; sBtn.textContent = state.upgrades.staff === 0 ? '60Z' : '120Z + 1●'; sBtn.disabled = false; }
  else { document.getElementById('upg-staff-name').textContent = 'Aether Scepter'; sBtn.textContent = 'MAX'; sBtn.disabled = true; }
  const aBtn = document.getElementById('btn-upg-armor');
  aBtn.textContent = state.upgrades.armor >= 2 ? 'MAX' : `${75 + state.upgrades.armor * 55}Z`; aBtn.disabled = state.upgrades.armor >= 2;
  const rBtn = document.getElementById('btn-upg-relic');
  rBtn.textContent = state.upgrades.relic > 0 ? 'OWNED' : '2◆ 50Z'; rBtn.disabled = state.upgrades.relic > 0;
}

function renderWaystones() {
  const list = document.getElementById('waystone-list'); list.innerHTML = '';
  waystones.forEach(ws => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full px-3 py-2 rounded text-left flex items-center justify-between text-xs ${ws.unlocked ? 'ro-btn text-cyan-100' : 'bg-slate-950/60 border border-white/10 text-slate-500 opacity-60 cursor-not-allowed'}`;
    btn.innerHTML = `<span class="font-rpg font-bold">${ws.unlocked ? '◆ ' : '🔒 '}${ws.name}</span><span class="text-[10px]">${ws.unlocked ? 'Warp ▸' : 'Unattuned'}</span>`;
    if (ws.unlocked) btn.addEventListener('click', () => {
      p1.pos.set(ws.x, ws.y + 0.2, ws.z + 2.2); p2.pos.set(ws.x + 1.8, ws.y + 0.2, ws.z + 2.2);
      p1.vel.set(0,0,0); p2.vel.set(0,0,0); p1.moveTarget = null; moveMarker.visible = false;
      Sound.fanfare(); haptic(18); closeAllModals(); showToast('Warped to ' + ws.name);
    });
    list.appendChild(btn);
  });
}

function updateShopUI() {
  let sell = 0; SEED_KEYS.forEach(k => sell += (state.bag[k] || 0) * CROPS[k].sellPrice);
  document.getElementById('shop-sell-val').textContent = sell;
}

function renderBounties(targetId) {
  const list = document.getElementById(targetId); if (!list) return;
  list.innerHTML = '';
  const rankEl = document.getElementById('bounty-rank-val');
  if (rankEl) rankEl.textContent = state.bountyRank;
  BOUNTIES.forEach(b => {
    const claimed = state.claimedBounties.includes(b.id);
    const cur = Math.min(b.goal, b.cur());
    const ready = !claimed && cur >= b.goal;
    const row = document.createElement('div');
    row.className = `p-2.5 rounded border ${claimed ? 'bg-emerald-950/35 border-emerald-400/35 opacity-70' : (ready ? 'bg-amber-950/35 border-amber-300/60' : 'bg-slate-950/60 border-white/10')} flex items-center justify-between gap-2`;
    row.innerHTML = `<div class="min-w-0"><div class="font-rpg font-bold ${claimed ? 'text-emerald-300' : 'text-amber-200'}">${b.title}</div><div class="text-[10px] text-slate-300">${b.desc} (${cur}/${b.goal})</div><div class="text-[9px] text-cyan-300 mt-0.5">Reward: ${b.rewardTxt}</div></div>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = claimed ? 'px-2 py-1 text-[9px] font-bold text-emerald-300' : (ready ? 'ro-btn-gold px-2.5 py-1.5 text-[10px] font-extrabold shrink-0' : 'ro-btn px-2 py-1 text-[9px] opacity-55 shrink-0');
    btn.textContent = claimed ? 'DONE' : (ready ? 'CLAIM' : `${cur}/${b.goal}`);
    if (ready) btn.addEventListener('click', () => {
      state.claimedBounties.push(b.id); state.bountyRank++;
      b.claim(); Sound.fanfare(); haptic(22); showToast(`Contract Complete: ${b.title}!`);
      renderBounties('bounty-list'); renderBounties('journal-bounties'); updateHUD(); saveGame();
    });
    row.appendChild(btn); list.appendChild(row);
  });
}

function renderJournal() {
  const list = document.getElementById('journal-list'); list.innerHTML = '';
  QUESTS.forEach(q => {
    const done = q.done();
    const row = document.createElement('div');
    row.className = `p-2.5 rounded border ${done ? 'bg-emerald-950/45 border-emerald-400/45' : 'bg-slate-950/60 border-white/10'} space-y-1`;
    row.innerHTML = `<div class="flex items-center justify-between gap-2"><div class="font-rpg font-bold ${done ? 'text-emerald-300' : 'text-amber-200'}">${q.title}</div><span class="text-[9px] font-extrabold ${done ? 'text-emerald-300' : 'text-slate-500'}">${done ? 'CLEAR' : 'ACTIVE'}</span></div>
      <div class="text-[11px] text-slate-200">${q.desc}</div>
      <div class="text-[10px] text-slate-400 italic">${q.lore || ''}</div>`;
    list.appendChild(row);
  });
  renderBounties('journal-bounties');
}

function updateHUD() {
  document.getElementById('coins-val').textContent = state.coins;
  document.getElementById('shard-val').textContent = state.shards;
  document.getElementById('core-val').textContent = state.cores;
  document.getElementById('lvl-badge').textContent = state.level;
  document.getElementById('day-badge').textContent = `D${state.day}`;
  document.getElementById('xp-bar').style.width = Math.min(100, Math.round((state.xp / (state.level * 100)) * 100)) + '%';

  const spDot = document.getElementById('sp-dot');
  if (state.sp > 0) { spDot.textContent = state.sp; spDot.classList.remove('hidden'); } else spDot.classList.add('hidden');
  const stDot = document.getElementById('stat-dot');
  if (state.statPoints > 0) { stDot.textContent = state.statPoints; stDot.classList.remove('hidden'); } else stDot.classList.add('hidden');

  document.getElementById('p1-hp-bar').style.width = Math.max(0, (p1.hp / p1.maxHp) * 100) + '%';
  document.getElementById('p1-hp-txt').textContent = `${Math.ceil(p1.hp)}/${p1.maxHp}`;
  document.getElementById('p1-mp-bar').style.width = Math.max(0, (p1.mp / p1.maxMp) * 100) + '%';
  document.getElementById('p1-mp-txt').textContent = `${Math.floor(p1.mp)}/${p1.maxMp}`;
  document.getElementById('p1-weapon-tag').textContent = BLADE_TIERS[state.upgrades.blade];

  document.getElementById('p2-hp-bar').style.width = Math.max(0, (p2.hp / p2.maxHp) * 100) + '%';
  document.getElementById('p2-hp-txt').textContent = `${Math.ceil(p2.hp)}/${p2.maxHp}`;
  document.getElementById('p2-mp-bar').style.width = Math.max(0, (p2.mp / p2.maxMp) * 100) + '%';
  document.getElementById('p2-mp-txt').textContent = `${Math.floor(p2.mp)}/${p2.maxMp}`;
  document.getElementById('p2-weapon-tag').textContent = STAFF_TIERS[state.upgrades.staff];

  const dObj = SKILL_DEFS.dual.find(d => d.id === state.equippedDual) || SKILL_DEFS.dual[0];
  document.getElementById('active-dual-label').textContent = dObj.name.split(' ')[1] || dObj.name;
  document.getElementById('inv-stew').textContent = state.items.stew;
  document.getElementById('inv-tonic').textContent = state.items.tonic;

  const doneCount = QUESTS.filter(q => q.done()).length;
  const activeQ = QUESTS.find(q => !q.done());
  document.getElementById('quest-label').textContent = activeQ ? `Q${doneCount + 1}/${QUESTS.length}` : 'CLEAR';
  document.getElementById('quest-text').textContent = activeQ ? activeQ.desc : 'Free Play · Hunt MVPs';
}

// ---------- Minimap ----------
const mapCanvas = document.getElementById('minimap-canvas');
const mapCtx = mapCanvas ? mapCanvas.getContext('2d') : null;
function drawMinimap() {
  if (!mapCtx || document.getElementById('minimap-body').classList.contains('hidden')) return;
  const W = mapCanvas.width, H = mapCanvas.height;
  mapCtx.clearRect(0, 0, W, H);
  mapCtx.fillStyle = 'rgba(6, 10, 22, 0.5)'; mapCtx.fillRect(0, 0, W, H);
  const s = 0.48;
  const toMap = (x, z) => [W * 0.5 + x * s, H * 0.65 + z * s];
  [
    { x:0, z:0, w:42, d:36, col:'#2e5c3e' },
    { x:0, z:46, w:38, d:32, col:'#3e7346' },
    { x:46, z:-1, w:36, d:32, col:'#7a542d' },
    { x:46, z:-46, w:36, d:32, col:'#8c5f34' },
    { x:0, z:-46, w:36, d:32, col:'#3d4f70' },
    { x:0, z:-92, w:40, d:34, col:'#4c6594' },
    { x:-46, z:0, w:38, d:32, col:'#382c4a' }
  ].forEach(isl => {
    const [mx, my] = toMap(isl.x, isl.z);
    mapCtx.fillStyle = isl.col; mapCtx.fillRect(mx - isl.w * s * 0.5, my - isl.d * s * 0.5, isl.w * s, isl.d * s);
  });
  chests.forEach(c => {
    if (c.opened) return;
    const [cx, cy] = toMap(c.x, c.z);
    mapCtx.fillStyle = '#fde047'; mapCtx.fillRect(cx - 1.2, cy - 1.2, 2.4, 2.4);
  });
  waystones.forEach(w => {
    const [wx, wy] = toMap(w.x, w.z);
    mapCtx.fillStyle = w.unlocked ? '#38bdf8' : '#94a3b8';
    mapCtx.beginPath(); mapCtx.arc(wx, wy, 1.8, 0, Math.PI * 2); mapCtx.fill();
  });
  Object.values(bridges).forEach(b => {
    const [x1, y1] = toMap(b.surf.minX + 1.5, b.surf.minZ + 1.5), [x2, y2] = toMap(b.surf.maxX - 1.5, b.surf.maxZ - 1.5);
    mapCtx.strokeStyle = b.unlocked ? '#e5be67' : 'rgba(255,255,255,0.18)'; mapCtx.lineWidth = b.unlocked ? 2 : 1;
    mapCtx.beginPath(); mapCtx.moveTo(x1, y1); mapCtx.lineTo(x2, y2); mapCtx.stroke();
  });
  enemies.forEach(e => {
    if (!e.alive) return;
    const [ex, ey] = toMap(e.pos.x, e.pos.z);
    mapCtx.fillStyle = e.boss ? '#facc15' : '#f43f5e';
    mapCtx.beginPath(); mapCtx.arc(ex, ey, e.boss ? 2.8 : 1.7, 0, Math.PI * 2); mapCtx.fill();
  });
  [bramPos, miraPos, garethPos, selenePos].forEach(np => { const [nx, ny] = toMap(np.x, np.z); mapCtx.fillStyle = '#a7f3d0'; mapCtx.beginPath(); mapCtx.arc(nx, ny, 1.5, 0, Math.PI * 2); mapCtx.fill(); });
  const [p1x, p1y] = toMap(p1.pos.x, p1.pos.z); mapCtx.fillStyle = '#4ade80'; mapCtx.beginPath(); mapCtx.arc(p1x, p1y, 2.5, 0, Math.PI * 2); mapCtx.fill();
  const [p2x, p2y] = toMap(p2.pos.x, p2.pos.z); mapCtx.fillStyle = '#38bdf8'; mapCtx.beginPath(); mapCtx.arc(p2x, p2y, 2.1, 0, Math.PI * 2); mapCtx.fill();
}

// ---------- Controls (Snappy Jump Buffer + Focus Safe + Mouse/Gamepad) ----------
const keys = {};
window.addEventListener('keydown', e => {
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (!state.started) return;
  Sound.init();
  if (e.code === 'Escape') { closeAllModals(); document.getElementById('tuner-panel').classList.add('hidden'); return; }
  if (e.code === 'KeyC') { openModal('status-modal'); return; }
  if (e.code === 'KeyK') { openModal('skills-modal'); return; }
  if (e.code === 'KeyB') { openModal('camp-modal'); return; }
  if (e.code === 'KeyJ') { openModal('journal-modal'); return; }
  if (e.code === 'KeyT') { document.getElementById('tuner-panel').classList.toggle('hidden'); return; }
  if (e.code === 'KeyR') { cycleSeed(); return; }

  if (e.code === 'Space') p1.jumpBufferT = 0.16;
  if (e.code === 'KeyE') tryAction(p1);
  if (e.code === 'KeyF') triggerRowanSlash();
  if (e.code === 'ShiftLeft') triggerDash();
  if (e.code === 'KeyQ') triggerDualTech();
  if (e.code === 'Digit1') usePotion('stew');
  if (e.code === 'Digit2') usePotion('tonic');
  if (e.code === 'KeyZ') camYaw += 0.35;
  if (e.code === 'KeyX') camYaw -= 0.35;

  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Slash','Period','ShiftRight','KeyM'].includes(e.code)) state.p2LastInput = performance.now() / 1000;
  if (state.coop && (e.code === 'ShiftRight' || e.code === 'KeyM')) p2.jumpBufferT = 0.16;
  if (state.coop && e.code === 'Enter') tryAction(p2);
  if (state.coop && e.code === 'Slash') triggerLyraCast();
  if (state.coop && e.code === 'Period') triggerDualTech();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

let camYaw = 0.0, camZoom = 1.0, rightDragging = false, lastDragX = 0;
const raycaster = new THREE.Raycaster(), mouseNDC = new THREE.Vector2();
const canvasPointers = new Map();
let pinchStartDist = 0, pinchStartZoom = 1.0, touchTapCandidate = null;

function handleWorldTap(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouseNDC, camera);
  const eHits = raycaster.intersectObjects(enemies.filter(en => en.alive).map(en => en.sprite.plane));
  if (eHits.length) {
    const hitEnemy = enemies.find(en => en.sprite.plane === eHits[0].object);
    if (hitEnemy) { p1.targetEnemy = hitEnemy; p1.moveTarget = null; haptic(10); if (p1.pos.distanceTo(hitEnemy.pos) < 3.6) triggerRowanSlash(); return; }
  }
  if (!tapToMoveEnabled) return;
  const gHits = raycaster.intersectObjects(clickableGroundMeshes);
  if (gHits.length) {
    const pt = gHits[0].point;
    p1.targetEnemy = null; p1.moveTarget = new THREE.Vector3(pt.x, pt.y, pt.z);
    moveMarker.position.set(pt.x, pt.y + 0.08, pt.z); moveMarker.visible = true;
    const nearInteractable =
      pt.distanceTo(bramPos) < 2.6 || pt.distanceTo(miraPos) < 2.6 || pt.distanceTo(boardPos) < 2.6 || pt.distanceTo(garethPos) < 2.6 || pt.distanceTo(selenePos) < 2.6 ||
      plots.some(pl => Math.hypot(pl.x - pt.x, pl.z - pt.z) < 1.6) ||
      chests.some(ch => !ch.opened && Math.hypot(ch.x - pt.x, ch.z - pt.z) < 2.2) ||
      oreNodes.some(o => o.ready && Math.hypot(o.x - pt.x, o.z - pt.z) < 2.2) ||
      fishingSpots.some(f => Math.hypot(f.x - pt.x, f.z - pt.z) < 2.6) ||
      waystones.some(w => Math.hypot(w.x - pt.x, w.z - pt.z) < 2.6) ||
      Object.values(bridges).some(br => !br.unlocked && pt.distanceTo(br.signPos) < 2.6);
    p1.interactTarget = nearInteractable ? pt.clone() : null;
  }
}

renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', e => {
  if (!state.started) return;
  Sound.init();
  if (e.pointerType === 'mouse' && e.button === 2) { rightDragging = true; lastDragX = e.clientX; return; }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false });
  if (canvasPointers.size === 1) {
    touchTapCandidate = e.pointerId;
  } else if (canvasPointers.size === 2) {
    touchTapCandidate = null;
    const pts = [...canvasPointers.values()];
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = camZoom;
  }
});
window.addEventListener('pointermove', e => {
  if (rightDragging) { camYaw -= (e.clientX - lastDragX) * 0.008; lastDragX = e.clientX; return; }
  const rec = canvasPointers.get(e.pointerId);
  if (!rec) return;
  const dx = e.clientX - rec.x, dy = e.clientY - rec.y;
  rec.x = e.clientX; rec.y = e.clientY;
  if (Math.hypot(e.clientX - rec.startX, e.clientY - rec.startY) > 10) rec.moved = true;
  if (canvasPointers.size === 2) {
    const pts = [...canvasPointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStartDist > 12) camZoom = Math.max(0.62, Math.min(1.65, pinchStartZoom * (pinchStartDist / dist)));
  } else if (canvasPointers.size === 1 && rec.moved) {
    camYaw -= dx * 0.0075;
  }
});
function endCanvasPointer(e) {
  rightDragging = false;
  const rec = canvasPointers.get(e.pointerId);
  if (rec) {
    if (e.pointerId === touchTapCandidate && !rec.moved && canvasPointers.size === 1) {
      handleWorldTap(e.clientX, e.clientY);
    }
    canvasPointers.delete(e.pointerId);
    if (canvasPointers.size < 2) pinchStartDist = 0;
    if (canvasPointers.size === 0) touchTapCandidate = null;
  }
}
window.addEventListener('pointerup', endCanvasPointer);
window.addEventListener('pointercancel', endCanvasPointer);
renderer.domElement.addEventListener('wheel', e => { if (state.started) camZoom = Math.max(0.62, Math.min(1.65, camZoom + e.deltaY * 0.0007)); }, { passive: true });

// ---------- UI Bindings ----------
function startGame(coopMode) {
  Sound.init(); Sound.fanfare();
  state.started = true; state.coop = true; state.aiP2 = !coopMode;
  document.getElementById('toggle-coop').checked = true;
  document.getElementById('toggle-ai-p2').checked = state.aiP2;
  document.getElementById('p2-mode-tag').textContent = state.aiP2 ? 'AI' : 'P2';
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  drawPortraitToCanvas('hud-p1-portrait', P1_CANVASES[0]);
  drawPortraitToCanvas('hud-p2-portrait', P2_CANVASES[0]);
  updateHUD();
  playCutscene('intro', [
    { speaker: 'Elder Bram', portrait: 'bram', text: 'When the Skybloom Core shattered, our homeland broke into seven drifting islands. Only Sanctuary Plaza remains whole.' },
    { speaker: 'Lyra', portrait: 'lyra', text: 'Rowan and I can sense the Aether bridges waiting to be restored. Together, we can farm the terraces, gather shards, and heal the sky!' },
    { speaker: 'Merchant Mira', portrait: 'mira', text: 'Stop by my eastern stall for Chrono Fertilizer & supplies, and check the Bounty Board behind the fountain for Skyguard contracts!' }
  ]);
}

document.getElementById('btn-play-coop').addEventListener('click', () => startGame(true));
document.getElementById('btn-play-solo').addEventListener('click', () => startGame(false));
document.getElementById('btn-status').addEventListener('click', () => openModal('status-modal'));
document.getElementById('btn-close-status').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-status-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-skills').addEventListener('click', () => openModal('skills-modal'));
document.getElementById('btn-close-skills').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-skills-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-camp').addEventListener('click', () => openModal('camp-modal'));
document.getElementById('btn-close-camp').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-camp-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-journal').addEventListener('click', () => openModal('journal-modal'));
document.getElementById('btn-close-journal').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-journal-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-close-waystone').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-waystone-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-close-shop').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-shop-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-close-bounty').addEventListener('click', () => { Sound.click(); closeAllModals(); });
document.getElementById('btn-bounty-done').addEventListener('click', () => { Sound.click(); closeAllModals(); });

document.getElementById('tab-journal-story').addEventListener('click', () => {
  Sound.click();
  document.getElementById('journal-list').classList.remove('hidden');
  document.getElementById('journal-bounties').classList.add('hidden');
  document.getElementById('tab-journal-story').className = 'ro-btn-gold py-1.5 text-[10px] font-rpg font-extrabold uppercase';
  document.getElementById('tab-journal-bounties').className = 'ro-btn py-1.5 text-[10px] font-rpg font-bold uppercase';
});
document.getElementById('tab-journal-bounties').addEventListener('click', () => {
  Sound.click(); renderBounties('journal-bounties');
  document.getElementById('journal-list').classList.add('hidden');
  document.getElementById('journal-bounties').classList.remove('hidden');
  document.getElementById('tab-journal-bounties').className = 'ro-btn-gold py-1.5 text-[10px] font-rpg font-extrabold uppercase';
  document.getElementById('tab-journal-story').className = 'ro-btn py-1.5 text-[10px] font-rpg font-bold uppercase';
});

document.getElementById('btn-buy-fert').addEventListener('click', () => {
  if (state.coins < 35) { showToast('Need 35Z'); return; }
  state.coins -= 35; let ripened = 0;
  plots.forEach(p => { if (p.state === 'planted' || p.state === 'watered') { p.growth = 1; p.state = 'ready'; rebuildCropVisual(p); ripened++; } });
  Sound.fanfare(); haptic(20); showToast(ripened ? `Chrono Fertilizer ripened ${ripened} crops!` : 'Chrono Fertilizer applied (plant seeds first!)');
  updateShopUI(); updateHUD(); saveGame();
});
document.getElementById('btn-buy-tome').addEventListener('click', () => {
  if (state.coins < 90) { showToast('Need 90Z'); return; }
  state.coins -= 90; addXp(120); Sound.fanfare(); haptic(20); showToast('Aether XP Tome: +120 Party XP!');
  updateShopUI(); updateHUD(); saveGame();
});
document.getElementById('btn-buy-feather').addEventListener('click', () => {
  if (state.coins < 60) { showToast('Need 60Z'); return; }
  state.coins -= 60;
  [p1, p2].forEach(h => { h.downed = false; h.sprite.plane.rotation.z = 0; h.hp = h.maxHp; h.mp = h.maxMp; });
  Sound.fanfare(); haptic(20); showToast('Phoenix Feather: Full Party Revive & Restore!');
  updateShopUI(); updateHUD(); saveGame();
});
document.getElementById('btn-shop-stew').addEventListener('click', () => {
  if (state.coins < 20) { showToast('Need 20Z'); return; }
  state.coins -= 20; state.items.stew++; Sound.harvest(); showToast('+1 Hearth Stew'); updateShopUI(); updateHUD(); saveGame();
});
document.getElementById('btn-shop-tonic').addEventListener('click', () => {
  if (state.coins < 25) { showToast('Need 25Z'); return; }
  state.coins -= 25; state.items.tonic++; Sound.water(); showToast('+1 Aether Tonic'); updateShopUI(); updateHUD(); saveGame();
});
document.getElementById('btn-shop-sell').addEventListener('click', () => {
  let total = 0; SEED_KEYS.forEach(k => { total += (state.bag[k] || 0) * CROPS[k].sellPrice; state.bag[k] = 0; });
  if (total <= 0) { showToast('No harvested crops'); return; }
  state.coins += total; Sound.fanfare(); showToast(`Sold crops to Mira for +${total}Z!`); updateShopUI(); updateHUD(); saveGame();
});
document.getElementById('btn-cam-left').addEventListener('click', () => { Sound.click(); camYaw += 0.45; });
document.getElementById('btn-cam-right').addEventListener('click', () => { Sound.click(); camYaw -= 0.45; });
document.getElementById('btn-toggle-map').addEventListener('click', () => {
  Sound.click(); const body = document.getElementById('minimap-body');
  const isHidden = getComputedStyle(body).display === 'none';
  body.classList.remove('hidden', 'sm:flex', 'flex');
  body.classList.add(isHidden ? 'flex' : 'hidden');
  document.getElementById('btn-toggle-map').textContent = isHidden ? '−' : '+';
});

function bindOrb(id, fn, vib = 12) {
  const el = document.getElementById(id); if (!el) return;
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); Sound.init();
    el.classList.add('pressed'); haptic(vib); fn();
  });
  const rel = () => el.classList.remove('pressed');
  el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel); el.addEventListener('pointerleave', rel);
}
bindOrb('slot-slash', triggerRowanSlash, 14);
bindOrb('slot-dash', triggerDash, 16);
bindOrb('slot-cast', triggerLyraCast, 10);
bindOrb('slot-dual', triggerDualTech, 26);
bindOrb('btn-touch-jump', () => { p1.jumpBufferT = 0.16; }, 10);
bindOrb('btn-touch-act', () => { tryAction(p1); }, 14);

document.getElementById('interact-prompt').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation(); Sound.init(); haptic(14); tryAction(p1);
});
document.getElementById('p2-status-card').addEventListener('click', () => {
  state.aiP2 = !state.aiP2;
  document.getElementById('toggle-ai-p2').checked = state.aiP2;
  document.getElementById('p2-mode-tag').textContent = state.aiP2 ? 'AI' : 'P2';
  Sound.click(); showToast(state.aiP2 ? 'Lyra AI Partner: ON' : 'Lyra: Manual / Co-op');
});
document.getElementById('btn-cycle-dual').addEventListener('click', () => {
  Sound.click(); const idx = state.unlockedDuals.indexOf(state.equippedDual);
  state.equippedDual = state.unlockedDuals[(idx + 1) % state.unlockedDuals.length];
  updateHUD(); showToast('Dual Tech: ' + SKILL_DEFS.dual.find(d => d.id === state.equippedDual).name);
});
document.getElementById('btn-use-stew').addEventListener('click', () => usePotion('stew'));
document.getElementById('btn-use-tonic').addEventListener('click', () => usePotion('tonic'));
document.getElementById('btn-cycle-seed').addEventListener('click', cycleSeed);

document.getElementById('btn-upg-blade').addEventListener('click', () => {
  const t = state.upgrades.blade, g = t === 0 ? 60 : 120, c = t === 0 ? 0 : 1;
  if (state.coins < g || state.cores < c) { showToast(`Need ${g}Z${c ? ' & 1 Core' : ''}`); return; }
  state.coins -= g; state.cores -= c; state.upgrades.blade++; Sound.fanfare(); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-upg-staff').addEventListener('click', () => {
  const t = state.upgrades.staff, g = t === 0 ? 60 : 120, c = t === 0 ? 0 : 1;
  if (state.coins < g || state.cores < c) { showToast(`Need ${g}Z${c ? ' & 1 Core' : ''}`); return; }
  state.coins -= g; state.cores -= c; state.upgrades.staff++; Sound.fanfare(); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-upg-armor').addEventListener('click', () => {
  const g = 75 + state.upgrades.armor * 55;
  if (state.coins < g) { showToast(`Need ${g}Z`); return; }
  state.coins -= g; state.upgrades.armor++; recalcStats(); p1.hp = p1.maxHp; p2.hp = p2.maxHp; Sound.fanfare(); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-upg-relic').addEventListener('click', () => {
  if (state.upgrades.relic > 0) return;
  if (state.coins < 50 || state.shards < 2) { showToast('Need 2 Aether Shards & 50Z'); return; }
  state.coins -= 50; state.shards -= 2; state.upgrades.relic = 1; Sound.fanfare(); showToast('Aether Watering Can forged!'); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-cook-stew').addEventListener('click', () => {
  if (state.bag.carrot > 0) state.bag.carrot--; else if (state.coins >= 20) state.coins -= 20; else { showToast('Need 1 Skyroot or 20Z'); return; }
  state.items.stew++; Sound.harvest(); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-cook-tonic').addEventListener('click', () => {
  if (state.bag.berry > 0) state.bag.berry--; else if (state.coins >= 25) state.coins -= 25; else { showToast('Need 1 Mana Berry or 25Z'); return; }
  state.items.tonic++; Sound.water(); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-sell-crops').addEventListener('click', () => {
  let total = 0; SEED_KEYS.forEach(k => { total += (state.bag[k] || 0) * CROPS[k].sellPrice; state.bag[k] = 0; });
  if (total <= 0) { showToast('No harvested crops'); return; }
  state.coins += total; Sound.fanfare(); showToast(`Sold crops for +${total} Zeny!`); updateCampUI(); updateHUD(); saveGame();
});
document.getElementById('btn-rest-save').addEventListener('click', () => {
  state.day++; [p1, p2].forEach(h => { h.downed = false; h.sprite.plane.rotation.z = 0; h.hp = h.maxHp; h.mp = h.maxMp; });
  plots.forEach(p => { if (p.state === 'watered') { p.growth = 1; p.state = 'ready'; rebuildCropVisual(p); } });
  saveGame(); Sound.fanfare(); closeAllModals(); updateHUD(); showToast(`Day ${state.day} — Full HP/SP & Saved`);
});

document.getElementById('btn-tuner').addEventListener('click', () => { Sound.click(); document.getElementById('tuner-panel').classList.toggle('hidden'); });
document.getElementById('btn-close-tuner').addEventListener('click', () => document.getElementById('tuner-panel').classList.add('hidden'));
const _btnPhoto = document.getElementById('btn-photo'); if (_btnPhoto) _btnPhoto.addEventListener('click', () => {
  Sound.click(); state.photoMode = true; document.getElementById('hud').classList.add('hidden'); document.getElementById('tuner-panel').classList.add('hidden');
  document.getElementById('btn-exit-photo').classList.remove('hidden'); document.getElementById('btn-exit-photo').classList.add('flex');
});
const _btnExitPhoto = document.getElementById('btn-exit-photo'); if (_btnExitPhoto) _btnExitPhoto.addEventListener('click', () => {
  Sound.click(); state.photoMode = false; document.getElementById('hud').classList.remove('hidden');
  document.getElementById('btn-exit-photo').classList.add('hidden'); document.getElementById('btn-exit-photo').classList.remove('flex');
});
document.getElementById('btn-mute').addEventListener('click', () => {
  Sound.muted = !Sound.muted;
  document.getElementById('icon-sound-on').classList.toggle('hidden', Sound.muted);
  document.getElementById('icon-sound-off').classList.toggle('hidden', !Sound.muted);
});
document.getElementById('toggle-coop').addEventListener('change', e => {
  state.coop = e.target.checked; p2.sprite.group.visible = state.coop; p2.sprite.shadow.visible = state.coop;
  document.getElementById('p2-status-card').classList.toggle('hidden', !state.coop);
});
document.getElementById('toggle-ai-p2').addEventListener('change', e => {
  state.aiP2 = e.target.checked; document.getElementById('p2-mode-tag').textContent = state.aiP2 ? 'AI' : 'P2';
});
document.getElementById('tune-growth').addEventListener('input', e => { state.growthMult = parseFloat(e.target.value); document.getElementById('val-growth').textContent = state.growthMult.toFixed(1) + '×'; });
document.getElementById('tune-speed').addEventListener('input', e => { state.walkSpeed = parseInt(e.target.value, 10); document.getElementById('val-speed').textContent = state.walkSpeed; });
document.querySelectorAll('.theme-btn').forEach(b => b.addEventListener('click', () => { Sound.click(); applyTheme(b.dataset.theme); }));
document.getElementById('toggle-touch').addEventListener('change', e => {
  const tc = document.getElementById('touch-controls'); tc.classList.toggle('hidden', !e.target.checked); tc.classList.toggle('flex', e.target.checked);
});
document.getElementById('btn-reset-save').addEventListener('click', () => {
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(LEGACY_SAVE_KEY); } catch (_) {}
  location.reload();
});
document.getElementById('btn-keep-farming').addEventListener('click', () => {
  document.getElementById('victory-screen').classList.add('hidden'); document.getElementById('victory-screen').classList.remove('flex');
});

document.getElementById('toggle-taptomove').addEventListener('change', e => { tapToMoveEnabled = e.target.checked; });
document.getElementById('toggle-haptics').addEventListener('change', e => { hapticsEnabled = e.target.checked; });

// Smooth 360° Multi-Touch Virtual Analog Joystick
const joyVec = { x: 0, z: 0 };
const joyZone = document.getElementById('joy-zone');
const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
let joyPointerId = null, joyOriginX = 0, joyOriginY = 0;
const JOY_MAX_R = 40;

function resetJoy() {
  joyPointerId = null; joyVec.x = 0; joyVec.z = 0;
  joyBase.style.left = '50%'; joyBase.style.top = '50%';
  joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
}
joyZone.addEventListener('pointerdown', e => {
  if (joyPointerId !== null) return;
  e.preventDefault(); e.stopPropagation(); Sound.init();
  joyZone.setPointerCapture(e.pointerId);
  joyPointerId = e.pointerId;
  const rect = joyZone.getBoundingClientRect();
  const lx = Math.max(46, Math.min(rect.width - 46, e.clientX - rect.left));
  const ly = Math.max(46, Math.min(rect.height - 46, e.clientY - rect.top));
  joyOriginX = rect.left + lx; joyOriginY = rect.top + ly;
  joyBase.style.left = lx + 'px'; joyBase.style.top = ly + 'px';
  joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
});
joyZone.addEventListener('pointermove', e => {
  if (e.pointerId !== joyPointerId) return;
  e.preventDefault(); e.stopPropagation();
  let dx = e.clientX - joyOriginX, dy = e.clientY - joyOriginY;
  const dist = Math.hypot(dx, dy);
  if (dist > JOY_MAX_R) { dx = (dx / dist) * JOY_MAX_R; dy = (dy / dist) * JOY_MAX_R; }
  joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
  const dead = dist < 5 ? 0 : 1;
  joyVec.x = dead ? (dx / JOY_MAX_R) : 0;
  joyVec.z = dead ? (-dy / JOY_MAX_R) : 0;
});
joyZone.addEventListener('pointerup', e => { if (e.pointerId === joyPointerId) resetJoy(); });
joyZone.addEventListener('pointercancel', e => { if (e.pointerId === joyPointerId) resetJoy(); });


// Wire Gear, Astral Rift & 2P Co-op HUD buttons
(() => {
  const bGear = document.getElementById('btn-gear');
  const bRift = document.getElementById('btn-rift');
  const bCoop = document.getElementById('btn-coop');
  if (bGear) bGear.addEventListener('click', () => openModal('gear-modal'));
  if (bRift) bRift.addEventListener('click', () => openModal('rift-modal'));
  if (bCoop) bCoop.addEventListener('click', () => openModal('coop-modal'));
})();

(() => {
  const bHome = document.getElementById('btn-homestead');
  if (bHome) bHome.addEventListener('click', () => openModal('homestead-modal'));
})();

(() => {
  const bCot = document.getElementById('btn-cottage');
  const bRel = document.getElementById('btn-relations');
  const bMnt = document.getElementById('btn-mount-toggle');
  if (bCot) bCot.addEventListener('click', () => openModal('cottage-modal'));
  if (bRel) bRel.addEventListener('click', () => openModal('relations-modal'));
  if (bMnt) bMnt.addEventListener('click', () => { if (window.SkybloomCottage) SkybloomCottage.toggleMount(); });
})();

window.enterPhotoMode = function() {
  if (typeof closeAllModals === 'function') closeAllModals();
  Sound.click(); state.photoMode = true;
  const h = document.getElementById('hud'); if (h) h.classList.add('hidden');
  const tp = document.getElementById('tuner-panel'); if (tp) tp.classList.add('hidden');
  const ep = document.getElementById('btn-exit-photo'); if (ep) { ep.classList.remove('hidden'); ep.classList.add('flex'); }
};

window.leaveAllSpecialRegions = function(except) {
  try {
    if (except !== 'mines' && window.SkybloomRegions && SkybloomRegions.isInMine && SkybloomRegions.isInMine()) {
      SkybloomRegions.exitToSurface(true);
    }
    if (except !== 'city' && window.SkybloomCity && SkybloomCity.isInCity && SkybloomCity.isInCity()) {
      SkybloomCity.leavePortAurelia(true);
    }
    if (except !== 'ashen' && window.SkybloomAshen && SkybloomAshen.isInAshen && SkybloomAshen.isInAshen()) {
      SkybloomAshen.leaveAshenWastes(true);
    }
    if (except !== 'spire' && window.SkybloomSpire && SkybloomSpire.isInSpire && SkybloomSpire.isInSpire()) { SkybloomSpire.leaveSpire(true); }
    if (except !== 'rift' && window.SkybloomRift && SkybloomRift.isActive && SkybloomRift.isActive()) {
      SkybloomRift.exitRift();
    }
  } catch (_) {}
};

;

/* ====== MODULE: js/world-expansion.js ====== */
// Skybloom Chronicles — Major World Expansion: 3 New Massive Biomes (10 Floating Islands Total) + Chapter IV Boss
(() => {
  if (typeof addTerracedIsland !== 'function') return;

  // =========================================================================
  // ISLAND 8: WHISPERING WILLOW WOODS (Southwest — Enchanted Forest & 8 Bonus Farm Plots)
  // =========================================================================
  addTerracedIsland('southwest', -46, 0.0, 46, 38, 34, TEX.grass, 0x99f6e4);
  addTerraceLedge('willow_ledge', -56, 0.0, 52, 11.0, 0.65, 9.5, TEX.cobble);
  addGodRay(-46, 0.2, 46, 0x5eead4, 4.2, 28);

  // Bridge from Sunmeadow Overlook (0, -0.4, 46) -> Willow Woods (-46, 0.0, 46)
  createBridge('southwest', -19.0, -0.4, 46.0, -27.0, 0.0, 46.0, 110, 1, 'Willow Woods Bridge');

  // 8 Enchanted Forest Farm Plots (Total World Plots: 22 -> 30!)
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      addPlot(-41.5 + c * 2.4, 0.0, 40.5 + r * 2.5, 1.5);
    }
  }

  // Trees, Lamps, Ore, Chests, Waystone & Patrols
  [[-58, 36], [-56, 44], [-34, 56], [-48, 58], [-33, 35], [-60, 56]].forEach(([x, z], i) => {
    addPixelTree(x, 0.0, z, i % 2 === 0 ? 'oak' : 'autumn', 5.2);
  });
  addLamp(-34, 0.0, 46); addLamp(-50, 0.0, 46);
  addOreVein(-58, 0.65, 53, 'aether');
  addOreVein(-36, 0.0, 56, 'aether');
  addOreVein(-53, 0.0, 35, 'sunstone');
  addChest('c_willow1', -58.5, 0.65, 50.5, 165, 2, 0, 2, 'Willow Grove Chest');
  addChest('c_willow2', -34.0, 0.0, 57.5, 140, 2, 1, 1, 'Mossy Relic Chest');
  addWaystone('ws_willow', 'Willow Woods', -46.0, 0.0, 52.0, false);

  spawnEnemy('slime', -40, 0.0, 52);
  spawnEnemy('wisp', -52, 0.0, 42);
  spawnEnemy('wisp', -46, 0.0, 36);
  spawnEnemy('knight', -56, 0.65, 52);

  // =========================================================================
  // ISLAND 9: FROSTPEAK GLACIER (Northwest — Alpine Snow & Crystal Peaks)
  // =========================================================================
  addTerracedIsland('northwest', -46, 1.3, -46, 38, 34, TEX.shrineStone, 0xbae6fd);
  addTerraceLedge('frost_step', -46, 1.3, -40.5, 4.8, 0.32, 1.6, TEX.shrineStone);
  addTerraceLedge('frost_peak', -46, 1.3, -51.0, 14.0, 0.68, 11.5, TEX.shrineStone);
  addGodRay(-46, 1.5, -51, 0x7dd3fc, 4.6, 30);

  // Bridge from Aether Shrine (0, 0.7, -46) -> Frostpeak Glacier (-46, 1.3, -46)
  createBridge('northwest', -18.0, 0.7, -46.0, -27.0, 1.3, -46.0, 160, 2, 'Frostpeak Ice Bridge');

  [[-59, -36], [-34, -35], [-58, -56], [-34, -56]].forEach(([x, z]) => {
    addRuinPillar(x, 1.3, z, 5.2, false);
  });
  addLamp(-32, 1.3, -46); addLamp(-46, 1.98, -46);
  addOreVein(-56, 1.3, -42, 'sunstone');
  addOreVein(-36, 1.3, -52, 'aether');
  addOreVein(-46, 1.98, -55, 'sunstone');
  addChest('c_frost1', -50.5, 1.98, -53.5, 240, 3, 1, 2, 'Glacier Vault');
  addChest('c_frost2', -34.5, 1.3, -37.5, 195, 2, 1, 1, 'Frostbound Coffer');
  addWaystone('ws_frost', 'Frostpeak Glacier', -46.0, 1.3, -36.0, false);

  spawnEnemy('wisp', -38, 1.3, -42);
  spawnEnemy('knight', -54, 1.3, -46);
  spawnEnemy('knight', -46, 1.98, -51);
  spawnEnemy('knight', -40, 1.3, -54);

  // =========================================================================
  // ISLAND 10: SUNSPIRE SUMMIT (Far West — Chapter IV True Final Boss Arena)
  // =========================================================================
  addTerracedIsland('farwest', -92, 1.8, 0, 42, 36, TEX.shrineStone, 0xfde68a);
  addTerraceLedge('sunspire_step', -82.0, 1.8, 0, 1.8, 0.34, 5.5, TEX.shrineStone);
  addTerraceLedge('sunspire_dais', -94.0, 1.8, 0, 17.5, 0.70, 15.5, TEX.shrineStone);
  addGodRay(-94, 2.2, 0, 0xfef08a, 5.8, 34);

  // Bridge from Obsidian Spire (-46, 0.6, 0) -> Sunspire Summit (-92, 1.8, 0)
  createBridge('farwest', -65.0, 0.6, 0.0, -71.0, 1.8, 0.0, 240, 4, 'Sunspire Sky-Arch');

  [[-84, -12], [-84, 12], [-104, -12], [-104, 12], [-94, -14], [-94, 14]].forEach(([x, z]) => {
    addRuinPillar(x, 1.8, z, 6.2, false);
  });
  addLamp(-76, 1.8, -4); addLamp(-76, 1.8, 4);
  addOreVein(-82, 1.8, -10, 'sunstone');
  addOreVein(-82, 1.8, 10, 'sunstone');
  addChest('c_sun1', -105.0, 1.8, -6.5, 420, 4, 2, 3, 'Solaris Treasury');
  addChest('c_sun2', -105.0, 1.8, 6.5, 360, 4, 2, 2, 'Seraph Reliquary');
  addWaystone('ws_sunspire', 'Sunspire Summit', -78.0, 1.8, 0.0, false);

  // Chapter IV Final MVP Boss: Solarius, the Skybloom Seraph
  const boss4 = spawnEnemy('boss3', -95.0, 2.5, 0.0);
  boss4.name = 'Solarius · Skybloom Seraph';
  boss4.maxHp = 980; boss4.hp = 980;
  boss4.atk = 34; boss4.gold = 650; boss4.xp = 620;
  boss4.isBoss4 = true;
  spawnEnemy('knight', -85, 1.8, -7);
  spawnEnemy('knight', -85, 1.8, 7);

  // =========================================================================
  // REGISTER CHAPTER IV STORY QUESTS & ENDGAME BOUNTIES
  // =========================================================================
  if (typeof QUESTS !== 'undefined') {
    QUESTS.push(
      { id: 'q8',  title: 'Ch. IV · Whispering Willow Woods', desc: 'Restore SW Willow Bridge & farm enchanted soil', lore: 'Beyond Sunmeadow lies an ancient forest where crops grow 50% faster.', done: () => !!(bridges.southwest && bridges.southwest.unlocked) },
      { id: 'q9',  title: 'Ch. IV · Frostpeak Glacier',       desc: 'Cross the NW Ice Bridge to Frostpeak Glacier',   lore: 'Frozen obelisks preserve fragments of the original Skybloom Sunspire.', done: () => !!(bridges.northwest && bridges.northwest.unlocked) },
      { id: 'q10', title: 'Ch. IV · Sunspire Seraph MVP',     desc: 'Ascend Far West & defeat Solarius the Seraph',   lore: 'Only by besting the radiant Seraph can the 10-island realm know eternal peace.', done: () => !!state.boss4Defeated }
    );
  }
  if (typeof BOUNTIES !== 'undefined') {
    BOUNTIES.push(
      { id: 'b_willow', title: 'Enchanted Homesteader', desc: 'Harvest 12 total crops across the realm', cur: () => state.harvested, goal: 12, rewardTxt: '180Z · 2◆ · 140 XP', claim: () => { state.coins += 180; state.shards += 2; addXp(140); } },
      { id: 'b_rift',   title: 'Astral Rift Delver',    desc: 'Clear Floor 3 in The Astral Rift',        cur: () => state.bestRiftFloor || 0, goal: 3, rewardTxt: '280Z · 3◆ · 1●', claim: () => { state.coins += 280; state.shards += 3; state.cores += 1; addXp(240); } },
      { id: 'b_seraph', title: 'Seraph Vanquisher',     desc: 'Defeat Solarius at Sunspire Summit',      cur: () => state.boss4Defeated ? 1 : 0, goal: 1, rewardTxt: '500Z · 4◆ · 2●', claim: () => { state.coins += 500; state.shards += 4; state.cores += 2; addXp(400); } }
    );
  }

  window.SkybloomExpansion = {
    boss4,
    getZoneName(x, z) {
      if (x < -70) return 'Sunspire Summit';
      if (x < -25 && z > 24) return 'Willow Woods';
      if (x < -25 && z < -24) return 'Frostpeak';
      return null;
    },
    onEnemyKilled(e) {
      if (e && e.isBoss4 && !state.boss4Defeated) {
        state.boss4Defeated = true;
        state.shards += 5;
        state.cores += 3;
        if (window.SkybloomGear) SkybloomGear.grantCard('card_colossus', 'Solarius the Seraph');
        showToast('★ CHAPTER IV CLEAR! Solarius defeated! +5◆ +3●!', '#fef08a');
        saveGame();
      }
    }
  };
})();

;

/* ====== MODULE: js/stardew-life.js ====== */
// Skybloom Chronicles — Stardew Valley Homestead, Seasons, Artisan Goods, Animals, Hearts, Cooking & Community Bundles
(() => {
  const SEASONS = [
    { key: 'spring', name: 'Spring', icon: '🌸', favCrop: 'carrot',     festival: 'Skybloom Petal Festival' },
    { key: 'summer', name: 'Summer', icon: '☀',  favCrop: 'berry',      festival: 'Starlight Luau' },
    { key: 'autumn', name: 'Autumn', icon: '🍁', favCrop: 'pumpkin',    festival: 'Harvest Moon Fair' },
    { key: 'winter', name: 'Winter', icon: '❄',  favCrop: 'starflower', festival: 'Winter Star Feast' }
  ];
  const DAYS_PER_SEASON = 7;

  const ANIMALS_DB = [
    { id: 'lamb',    name: 'Clover (Lamb)',      cost: 0,   produce: 'wool',    produceName: 'Soft Wool',     val: 75,  icon: '🐑' },
    { id: 'hen',     name: 'Pip & Sunny (Hens)', cost: 90,  produce: 'egg',     produceName: 'Golden Egg',    val: 65,  icon: '🐔' },
    { id: 'cow',     name: 'Bramble (Cow)',      cost: 160, produce: 'milk',    produceName: 'Fresh Milk',    val: 85,  icon: '🐄' },
    { id: 'pig',     name: 'Truffle (Sky-Pig)',  cost: 280, produce: 'truffle', produceName: 'Black Truffle', val: 150, icon: '🐖' }
  ];

  const ARTISAN_DB = [
    { id: 'jar',    name: 'Preserves Jar', cost: 80,  inLabel: '2 Carrots or 2 Berries', outKey: 'jam',    outName: 'Artisan Jam',      val: 105, secs: 25,
      canStart: () => (state.bag.carrot >= 2 || state.bag.berry >= 2),
      consume:  () => { if (state.bag.berry >= 2) state.bag.berry -= 2; else state.bag.carrot -= 2; } },
    { id: 'keg',    name: 'Aether Keg',    cost: 140, inLabel: '2 Starflowers or 2 Pumpkins', outKey: 'wine', outName: 'Starflower Wine', val: 180, secs: 35,
      canStart: () => (state.bag.starflower >= 2 || state.bag.pumpkin >= 2),
      consume:  () => { if (state.bag.starflower >= 2) state.bag.starflower -= 2; else state.bag.pumpkin -= 2; } },
    { id: 'cheese', name: 'Cheese Press',  cost: 120, inLabel: '1 Fresh Milk', outKey: 'cheese', outName: 'Gold Cheese', val: 135, secs: 25,
      canStart: () => (ensureLife().pantry.milk || 0) >= 1,
      consume:  () => { ensureLife().pantry.milk -= 1; } },
    { id: 'bee',    name: 'Bee House',     cost: 110, inLabel: 'Passive Daily Honey', outKey: 'honey', outName: 'Wildflower Honey', val: 85, secs: 30,
      canStart: () => true,
      consume:  () => {} }
  ];

  const RECIPES_DB = [
    { id: 'soup',    name: 'Glazed Carrot Soup', desc: 'Full Party HP + 60s Swiftness',     reqTxt: '1 Carrot + 1 Milk',
      canCook: () => state.bag.carrot >= 1 && (ensureLife().pantry.milk || 0) >= 1,
      cook: () => { state.bag.carrot--; ensureLife().pantry.milk--; p1.hp = p1.maxHp; p2.hp = p2.maxHp; state.walkSpeed = 12.5; setTimeout(() => { state.walkSpeed = 10; }, 60000); } },
    { id: 'pancake', name: 'Sunberry Pancakes',  desc: 'Full Party HP/SP + 2× Bond (45s)',  reqTxt: '1 Berry + 1 Egg',
      canCook: () => state.bag.berry >= 1 && (ensureLife().pantry.egg || 0) >= 1,
      cook: () => { state.bag.berry--; ensureLife().pantry.egg--; p1.hp = p1.maxHp; p2.hp = p2.maxHp; p1.mp = p1.maxMp; p2.mp = p2.maxMp; state.bondBoost = Math.max(state.bondBoost, 45); } },
    { id: 'tart',    name: 'Starflower Tart',    desc: '+250 Party XP + Full SP Restore',   reqTxt: '1 Starflower + 1 Honey',
      canCook: () => state.bag.starflower >= 1 && (ensureLife().artisan.honey || 0) >= 1,
      cook: () => { state.bag.starflower--; ensureLife().artisan.honey--; p1.mp = p1.maxMp; p2.mp = p2.maxMp; addXp(250); } },
    { id: 'feast',   name: 'Harvest Moon Feast', desc: 'Full Revive + 120s Bond 2× + 150Z', reqTxt: '1 Pumpkin + 1 Cheese',
      canCook: () => state.bag.pumpkin >= 1 && (ensureLife().artisan.cheese || 0) >= 1,
      cook: () => { state.bag.pumpkin--; ensureLife().artisan.cheese--; p1.downed = false; p2.downed = false; p1.hp = p1.maxHp; p2.hp = p2.maxHp; state.bondBoost = Math.max(state.bondBoost, 120); state.coins += 150; } }
  ];

  const VILLAGERS = [
    { id: 'bram',   name: 'Elder Bram',     role: 'Blacksmith', loves: ['cheese', 'wool'],   perk: '3♥: +10% Forge Discount & Bonus Ore' },
    { id: 'mira',   name: 'Merchant Mira',  role: 'Caravan',    loves: ['wine', 'jam'],      perk: '3♥: +20% Shipping Bin Payouts' },
    { id: 'gareth', name: 'Captain Gareth', role: 'Skyguard',   loves: ['truffle', 'cheese'],perk: '3♥: +25% Combat & Bounty Zeny' },
    { id: 'selene', name: 'Seer Selene',    role: 'Shrine Seer',loves: ['honey', 'wine'],    perk: '3♥: Celestial Blessing + Daily SP Regen' }
  ];

  const BUNDLES_DB = [
    { id: 'pantry',   name: 'Homestead Pantry Bundle', reqTxt: '3 Carrots + 2 Sunberries', rewardTxt: 'Auto-Sprinklers water all crops every dawn!',
      canComplete: () => state.bag.carrot >= 3 && state.bag.berry >= 2,
      consume: () => { state.bag.carrot -= 3; state.bag.berry -= 2; } },
    { id: 'artisan',  name: 'Artisan Loft Bundle',     reqTxt: '1 Jam + 1 Honey + 1 Cheese', rewardTxt: '+35% Permanent Artisan Goods Value!',
      canComplete: () => { const a = ensureLife().artisan; return (a.jam || 0) >= 1 && (a.honey || 0) >= 1 && (a.cheese || 0) >= 1; },
      consume: () => { const a = ensureLife().artisan; a.jam--; a.honey--; a.cheese--; } },
    { id: 'aquarium', name: 'Pier Aquarium Bundle',    reqTxt: 'Catch 4 Fish + 1 Black Truffle', rewardTxt: '+150Z + Golden Carp Monster Card!',
      canComplete: () => state.fished >= 4 && (ensureLife().pantry.truffle || 0) >= 1,
      consume: () => { ensureLife().pantry.truffle--; state.coins += 150; if (window.SkybloomGear) SkybloomGear.grantCard('card_carp', 'Aquarium Bundle'); } },
    { id: 'boiler',   name: 'Skyboiler Room Bundle',   reqTxt: '3◆ Shards + 1● Core', rewardTxt: 'Sanctuary Hearth restores full HP/SP & +2 Hearts to all!',
      canComplete: () => state.shards >= 3 && state.cores >= 1,
      consume: () => { state.shards -= 3; state.cores -= 1; VILLAGERS.forEach(v => addHearts(v.id, 2)); } }
  ];

  function ensureLife() {
    if (!state.life) {
      state.life = {
        seasonIdx: 0,
        seasonDay: 1,
        animals: { lamb: { owned: true, hearts: 1, petDay: 0, ready: true }, hen: { owned: false, hearts: 0, petDay: 0, ready: false }, cow: { owned: false, hearts: 0, petDay: 0, ready: false }, pig: { owned: false, hearts: 0, petDay: 0, ready: false } },
        machines: { jar: { owned: false, timer: 0, ready: 0 }, keg: { owned: false, timer: 0, ready: 0 }, cheese: { owned: false, timer: 0, ready: 0 }, bee: { owned: false, timer: 0, ready: 0 } },
        pantry: { wool: 0, egg: 0, milk: 0, truffle: 0 },
        artisan: { jam: 0, wine: 0, cheese: 0, honey: 0 },
        hearts: { bram: 1, mira: 1, gareth: 0, selene: 0 },
        giftedDay: {},
        bundles: {},
        shippingBin: 0,
        lastShipSummary: ''
      };
    }
    return state.life;
  }

  let activeTab = 'farm';

  function getSeason() {
    const l = ensureLife();
    return SEASONS[l.seasonIdx % SEASONS.length];
  }

  function addHearts(npcId, amt) {
    const l = ensureLife();
    l.hearts[npcId] = Math.min(10, (l.hearts[npcId] || 0) + amt);
  }

  function getSellMult() {
    const l = ensureLife();
    let m = 1.0;
    if ((l.hearts.mira || 0) >= 3) m += 0.20;
    if (l.bundles.artisan) m += 0.35;
    return m;
  }

  function updateSeasonBadge() {
    const el = document.getElementById('season-badge');
    if (!el) return;
    const l = ensureLife();
    const s = getSeason();
    el.textContent = `${s.icon} ${s.name} D${l.seasonDay}/${DAYS_PER_SEASON}`;
  }

  function tick(dt) {
    const l = ensureLife();
    let changed = false;
    ARTISAN_DB.forEach(m => {
      const st = l.machines[m.id];
      if (!st || !st.owned) return;
      if (st.timer > 0) {
        st.timer = Math.max(0, st.timer - dt);
        if (st.timer === 0) {
          st.ready += 1;
          changed = true;
          if (typeof showToast === 'function') showToast(`✨ ${m.outName} is ready in your ${m.name}!`, '#fde68a');
        }
      } else if (m.id === 'bee' && st.ready < 3) {
        st.timer = m.secs;
      }
    });
    if (changed && activeModal === 'homestead-modal') renderModal();
  }

  function petAllAnimals() {
    const l = ensureLife();
    let petted = 0, collected = 0;
    ANIMALS_DB.forEach(a => {
      const st = l.animals[a.id];
      if (!st || !st.owned) return;
      if (st.petDay !== state.day) {
        st.petDay = state.day;
        st.hearts = Math.min(5, st.hearts + 1);
        petted++;
      }
      if (st.ready) {
        st.ready = false;
        l.pantry[a.produce] = (l.pantry[a.produce] || 0) + 1;
        collected++;
      }
    });
    if (petted > 0 || collected > 0) {
      Sound.levelUp();
      showToast(`♥ Petted ${petted} animals & collected ${collected} farm goods!`, '#f9a8d4');
      saveGame();
      renderModal();
    } else {
      showToast('All animals are already happy and tended today!', '#bae6fd');
    }
  }

  function buyAnimal(id) {
    const l = ensureLife();
    const a = ANIMALS_DB.find(x => x.id === id);
    if (!a || l.animals[id].owned) return;
    if (state.coins < a.cost) { showToast(`Need ${a.cost}Z to adopt ${a.name}!`, '#fda4af'); return; }
    state.coins -= a.cost;
    l.animals[id] = { owned: true, hearts: 1, petDay: 0, ready: true };
    Sound.levelUp();
    showToast(`${a.icon} Adopted ${a.name}!`, '#6ee7b7');
    updateHUD(); saveGame(); renderModal();
  }

  function buyMachine(id) {
    const l = ensureLife();
    const m = ARTISAN_DB.find(x => x.id === id);
    if (!m || l.machines[id].owned) return;
    if (state.coins < m.cost) { showToast(`Need ${m.cost}Z to build ${m.name}!`, '#fda4af'); return; }
    state.coins -= m.cost;
    l.machines[id] = { owned: true, timer: m.id === 'bee' ? m.secs : 0, ready: 0 };
    Sound.levelUp();
    showToast(`Built ${m.name} on your Homestead!`, '#fde68a');
    updateHUD(); saveGame(); renderModal();
  }

  function loadMachine(id) {
    const l = ensureLife();
    const m = ARTISAN_DB.find(x => x.id === id);
    const st = l.machines[id];
    if (!m || !st || !st.owned) return;
    if (st.ready > 0) {
      l.artisan[m.outKey] = (l.artisan[m.outKey] || 0) + st.ready;
      showToast(`Collected ${st.ready}× ${m.outName}!`, '#fde68a');
      st.ready = 0;
      Sound.click();
      saveGame(); renderModal();
      return;
    }
    if (st.timer > 0) { showToast(`${m.name} is still crafting (${Math.ceil(st.timer)}s)...`, '#bae6fd'); return; }
    if (!m.canStart()) { showToast(`Need ${m.inLabel}!`, '#fda4af'); return; }
    m.consume();
    st.timer = m.secs;
    Sound.click();
    showToast(`Started ${m.outName} in ${m.name}!`, '#6ee7b7');
    saveGame(); renderModal();
  }

  function shipAllGoods() {
    const l = ensureLife();
    const mult = getSellMult();
    let total = 0;
    const parts = [];
    const shipMap = [
      ['artisan', 'jam', 105, 'Jam'], ['artisan', 'wine', 180, 'Wine'], ['artisan', 'cheese', 135, 'Cheese'], ['artisan', 'honey', 85, 'Honey'],
      ['pantry', 'wool', 75, 'Wool'], ['pantry', 'egg', 65, 'Egg'], ['pantry', 'milk', 85, 'Milk'], ['pantry', 'truffle', 150, 'Truffle']
    ];
    shipMap.forEach(([bucket, key, baseVal, label]) => {
      const qty = l[bucket][key] || 0;
      if (qty > 0) {
        const earn = Math.round(qty * baseVal * mult);
        total += earn;
        parts.push(`${qty} ${label}`);
        l[bucket][key] = 0;
      }
    });
    if (total === 0) { showToast('No artisan or animal goods to place in the Shipping Bin!', '#fda4af'); return; }
    l.shippingBin += total;
    l.lastShipSummary = `${parts.join(', ')} (+${total}Z tonight)`;
    Sound.levelUp();
    showToast(`📦 Placed in Shipping Bin: +${total}Z payout on Sleep!`, '#fde68a');
    saveGame(); renderModal();
  }

  function cookRecipe(id) {
    const r = RECIPES_DB.find(x => x.id === id);
    if (!r) return;
    if (!r.canCook()) { showToast(`Need ${r.reqTxt} to cook ${r.name}!`, '#fda4af'); return; }
    r.cook();
    Sound.levelUp();
    showToast(`🍳 Cooked & enjoyed ${r.name}!`, '#fde68a');
    updateHUD(); saveGame(); renderModal();
  }

  function giveGift(npcId) {
    const l = ensureLife();
    const v = VILLAGERS.find(x => x.id === npcId);
    if (!v) return;
    if (l.giftedDay[npcId] === state.day) { showToast(`Already gave ${v.name} a gift today!`, '#bae6fd'); return; }
    // Try loved artisan/pantry gift first, then any artisan/crop
    let givenName = null, heartGain = 0;
    for (const k of v.loves) {
      if ((l.artisan[k] || 0) > 0) { l.artisan[k]--; givenName = k; heartGain = 2; break; }
      if ((l.pantry[k] || 0) > 0) { l.pantry[k]--; givenName = k; heartGain = 2; break; }
    }
    if (!givenName) {
      for (const k of ['jam', 'honey', 'cheese', 'wine']) {
        if ((l.artisan[k] || 0) > 0) { l.artisan[k]--; givenName = k; heartGain = 1; break; }
      }
    }
    if (!givenName) {
      for (const k of ['starflower', 'pumpkin', 'berry', 'carrot']) {
        if ((state.bag[k] || 0) > 0) { state.bag[k]--; givenName = k; heartGain = 1; break; }
      }
    }
    if (!givenName) { showToast('Harvest a crop or craft an artisan good to gift!', '#fda4af'); return; }
    l.giftedDay[npcId] = state.day;
    addHearts(npcId, heartGain);
    Sound.levelUp();
    showToast(`♥ Gifted ${givenName} to ${v.name}! (+${heartGain} Heart${heartGain > 1 ? 's · LOVED!' : ''})`, '#f9a8d4');
    saveGame(); renderModal();
  }

  function completeBundle(id) {
    const l = ensureLife();
    const b = BUNDLES_DB.find(x => x.id === id);
    if (!b || l.bundles[id]) return;
    if (!b.canComplete()) { showToast(`Need ${b.reqTxt}!`, '#fda4af'); return; }
    b.consume();
    l.bundles[id] = true;
    Sound.levelUp();
    showToast(`✦ Community Bundle Complete: ${b.name}!`, '#fde68a');
    updateHUD(); saveGame(); renderModal();
  }

  function sleepNewDay() {
    const l = ensureLife();
    state.day += 1;
    l.seasonDay += 1;
    let festivalMsg = '';
    if (l.seasonDay > DAYS_PER_SEASON) {
      l.seasonDay = 1;
      l.seasonIdx = (l.seasonIdx + 1) % SEASONS.length;
    }
    const season = getSeason();
    if (l.seasonDay === DAYS_PER_SEASON) {
      state.coins += 120;
      VILLAGERS.forEach(v => addHearts(v.id, 1));
      festivalMsg = ` 🎉 ${season.festival}! +120Z & +1♥ all villagers!`;
    }

    // Overnight Shipping Bin Payout
    let shipEarned = l.shippingBin || 0;
    if (shipEarned > 0) {
      state.coins += shipEarned;
      l.shippingBin = 0;
    }

    // Refresh animals & finish running artisan machines
    ANIMALS_DB.forEach(a => {
      if (l.animals[a.id] && l.animals[a.id].owned) l.animals[a.id].ready = true;
    });
    ARTISAN_DB.forEach(m => {
      const st = l.machines[m.id];
      if (st && st.owned && (st.timer > 0 || m.id === 'bee')) {
        st.timer = 0;
        st.ready = Math.min(5, st.ready + 1);
      }
    });

    // Advance watered crops & Auto-Sprinkler Bundle Waters All Planted Crops!
    if (typeof plots !== 'undefined') {
      plots.forEach(pl => {
        if (pl.state === 'watered') {
          pl.growth = 1;
          pl.state = 'ready';
          rebuildCropVisual(pl);
        } else if (pl.state === 'planted' && l.bundles.pantry) {
          pl.state = 'watered';
          rebuildCropVisual(pl);
        }
      });
    }

    // Full Party Rest
    p1.downed = false; p2.downed = false;
    p1.hp = p1.maxHp; p2.hp = p2.maxHp;
    p1.mp = p1.maxMp; p2.mp = p2.maxMp;

    if (window.SkybloomTownBuilder) SkybloomTownBuilder.onNewDayMorning();
    Sound.levelUp();
    updateSeasonBadge();
    updateHUD();
    saveGame();
    renderModal();
    showToast(`☀ ${season.name} Day ${l.seasonDay}!${shipEarned ? ` Shipped +${shipEarned}Z!` : ''}${festivalMsg}`, '#fde68a');
  }

  function renderModal() {
    const l = ensureLife();
    const s = getSeason();
    const header = document.getElementById('homestead-season-line');
    if (header) header.textContent = `${s.icon} ${s.name} Day ${l.seasonDay}/${DAYS_PER_SEASON} · Fav Crop: ${s.favCrop.toUpperCase()} · Bin: ${l.shippingBin}Z`;

    document.querySelectorAll('.home-tab-btn').forEach(btn => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle('ro-btn-gold', on);
      btn.classList.toggle('ro-btn', !on);
    });

    const body = document.getElementById('homestead-modal-body');
    if (!body) return;

    if (activeTab === 'farm') {
      body.innerHTML = `
        <div class="flex gap-1.5 mb-2.5">
          <button type="button" onclick="SkybloomLife.petAllAnimals()" class="flex-1 py-1.5 ro-btn-gold text-[10px] font-rpg font-extrabold">♥ Pet &amp; Collect Barn</button>
          <button type="button" onclick="SkybloomLife.shipAllGoods()" class="flex-1 py-1.5 ro-btn text-[10px] font-rpg font-bold text-amber-200">📦 Ship All Goods</button>
        </div>
        <div class="text-[9px] text-slate-300 mb-2 bg-slate-950/70 border border-white/10 rounded p-1.5">
          Pantry: 🐑 Wool <b>${l.pantry.wool||0}</b> · 🥚 Egg <b>${l.pantry.egg||0}</b> · 🥛 Milk <b>${l.pantry.milk||0}</b> · 🍄 Truffle <b>${l.pantry.truffle||0}</b><br/>
          Artisan: 🍓 Jam <b>${l.artisan.jam||0}</b> · 🍷 Wine <b>${l.artisan.wine||0}</b> · 🧀 Cheese <b>${l.artisan.cheese||0}</b> · 🍯 Honey <b>${l.artisan.honey||0}</b>
        </div>
        <div class="text-[10px] font-rpg font-bold text-amber-200 mb-1">Barn &amp; Coop Animals</div>
        <div class="grid grid-cols-2 gap-1.5 mb-3">
          ${ANIMALS_DB.map(a => {
            const st = l.animals[a.id];
            return st.owned
              ? `<div class="bg-slate-950/75 border border-emerald-400/30 rounded-lg p-2 text-[10px]">
                  <div class="font-bold text-emerald-200">${a.icon} ${a.name}</div>
                  <div class="text-rose-300 text-[9px]">${'♥'.repeat(st.hearts)}${'♡'.repeat(5-st.hearts)} · ${st.ready ? '<b class="text-amber-300">Produce Ready!</b>' : 'Tended'}</div>
                </div>`
              : `<button type="button" onclick="SkybloomLife.buyAnimal('${a.id}')" class="bg-slate-950/70 border border-amber-400/35 rounded-lg p-2 text-left text-[10px] hover:brightness-110">
                  <div class="font-bold text-amber-200">${a.icon} Adopt ${a.name}</div>
                  <div class="text-[9px] text-slate-300">${a.cost}Z · ${a.produceName} (${a.val}Z)</div>
                </button>`;
          }).join('')}
        </div>
        <div class="text-[10px] font-rpg font-bold text-amber-200 mb-1">Artisan Machines</div>
        <div class="space-y-1.5">
          ${ARTISAN_DB.map(m => {
            const st = l.machines[m.id];
            if (!st.owned) {
              return `<div class="flex items-center justify-between bg-slate-950/70 border border-white/15 rounded-lg px-2.5 py-1.5 text-[10px]">
                <div><div class="font-bold text-slate-200">${m.name}</div><div class="text-[9px] text-slate-400">${m.inLabel} → ${m.outName} (${m.val}Z)</div></div>
                <button type="button" onclick="SkybloomLife.buyMachine('${m.id}')" class="px-2 py-1 ro-btn-gold text-[9px] font-bold">Build ${m.cost}Z</button>
              </div>`;
            }
            const btnTxt = st.ready > 0 ? `Collect ×${st.ready}` : (st.timer > 0 ? `${Math.ceil(st.timer)}s` : 'Load');
            return `<div class="flex items-center justify-between bg-slate-950/80 border border-amber-400/40 rounded-lg px-2.5 py-1.5 text-[10px]">
              <div><div class="font-bold text-amber-200">${m.name}</div><div class="text-[9px] text-slate-300">${m.inLabel} → ${m.outName}</div></div>
              <button type="button" onclick="SkybloomLife.loadMachine('${m.id}')" class="px-2.5 py-1 ${st.ready > 0 ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${btnTxt}</button>
            </div>`;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'hearts') {
      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Give crops or artisan goods daily to build Stardew-style Friendship Hearts and unlock permanent town perks!</p>
        <div class="space-y-1.5">
          ${VILLAGERS.map(v => {
            const h = l.hearts[v.id] || 0;
            const gifted = l.giftedDay[v.id] === state.day;
            return `<div class="flex items-center justify-between bg-slate-950/75 border border-rose-400/30 rounded-lg px-2.5 py-2 text-[10px]">
              <div>
                <div class="font-bold text-amber-100">${v.name} <span class="text-[9px] text-slate-400">· ${v.role}</span></div>
                <div class="text-rose-400 text-[10px] tracking-tight">${'♥'.repeat(h)}<span class="text-slate-600">${'♥'.repeat(10 - h)}</span> (${h}/10)</div>
                <div class="text-[9px] text-emerald-300/90">${v.perk}</div>
                <div class="text-[8px] text-slate-400">Loves: ${v.loves.join(', ')}</div>
              </div>
              <button type="button" onclick="SkybloomLife.giveGift('${v.id}')" class="px-2.5 py-1.5 ${gifted ? 'ro-btn opacity-50' : 'ro-btn-gold'} text-[9px] font-rpg font-bold">${gifted ? 'Gifted ✓' : 'Gift ♥'}</button>
            </div>`;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'kitchen') {
      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Cook cozy farm-to-table meals from your crops, eggs, milk, and artisan goods for instant buffs!</p>
        <div class="space-y-1.5">
          ${RECIPES_DB.map(r => `
            <div class="flex items-center justify-between bg-slate-950/75 border border-amber-400/35 rounded-lg px-2.5 py-2 text-[10px]">
              <div>
                <div class="font-bold text-amber-200">🍳 ${r.name}</div>
                <div class="text-[9px] text-emerald-300">${r.desc}</div>
                <div class="text-[9px] text-slate-400">Recipe: ${r.reqTxt}</div>
              </div>
              <button type="button" onclick="SkybloomLife.cookRecipe('${r.id}')" class="px-2.5 py-1.5 ro-btn-gold text-[9px] font-rpg font-extrabold">COOK</button>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Restore Sanctuary's 4 Community Center Bundles to unlock permanent Stardew valley upgrades!</p>
        <div class="space-y-1.5">
          ${BUNDLES_DB.map(b => {
            const done = !!l.bundles[b.id];
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${done ? 'border-emerald-400/60' : 'border-amber-400/35'} rounded-lg px-2.5 py-2 text-[10px]">
              <div>
                <div class="font-bold ${done ? 'text-emerald-300' : 'text-amber-200'}">${done ? '✓ ' : '✦ '}${b.name}</div>
                <div class="text-[9px] text-slate-300">Needs: ${b.reqTxt}</div>
                <div class="text-[9px] text-cyan-300">Reward: ${b.rewardTxt}</div>
              </div>
              <button type="button" onclick="SkybloomLife.completeBundle('${b.id}')" class="px-2.5 py-1.5 ${done ? 'ro-btn opacity-50' : 'ro-btn-gold'} text-[9px] font-rpg font-bold">${done ? 'DONE' : 'DONATE'}</button>
            </div>`;
          }).join('')}
        </div>
      `;
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.home-tab-btn');
    if (tabBtn) {
      activeTab = tabBtn.dataset.tab;
      Sound.click();
      renderModal();
    }
  });

  window.SkybloomLife = {
    ensureLife,
    getSeason,
    updateSeasonBadge,
    tick,
    petAllAnimals,
    buyAnimal,
    buyMachine,
    loadMachine,
    shipAllGoods,
    cookRecipe,
    giveGift,
    completeBundle,
    sleepNewDay,
    renderModal
  };

  window.addEventListener('load', updateSeasonBadge);
})();

;

/* ====== MODULE: js/farming-ranching-v19.js ====== */
// Skybloom Chronicles — Harvest & Ranching 2.0 (v19.0)
// Massive Farming, Upgradeable Tools, 16-Crop Seasonal & Quality System,
// 3D Spinning Sprinklers, Interactive Fertilizers, and Robust 3D Animal Husbandry & Breeding!
(() => {
  const FARM_V19 = 'v19.0';

  // =========================================================================
  // 1. EXPANDED 16-CROP CATALOG (4 SEASONS, REGROWTH, GIANT MUTATIONS)
  // =========================================================================
  const EXTRA_CROPS = {
    tulip:       { name: 'Sun Tulip',        icon: '🌷', season: 'Spring', seedCost: 18,  sellPrice: 46,  growTime: 13, color: 0xf43f5e, leaf: 0x22c55e, xp: 20, regrow: false, giant: false },
    kale:        { name: 'Emerald Kale',     icon: '🥬', season: 'Spring', seedCost: 24,  sellPrice: 64,  growTime: 15, color: 0x10b981, leaf: 0x15803d, xp: 24, regrow: false, giant: false },
    tomato:      { name: 'Ruby Tomato',      icon: '🍅', season: 'Summer', seedCost: 32,  sellPrice: 54,  growTime: 16, color: 0xef4444, leaf: 0x16a34a, xp: 26, regrow: true,  giant: false },
    corn:        { name: 'Golden Corn',      icon: '🌽', season: 'Summer', seedCost: 45,  sellPrice: 68,  growTime: 18, color: 0xfacc15, leaf: 0x22c55e, xp: 32, regrow: true,  giant: false },
    melon:       { name: 'Sky Melon',        icon: '🍉', season: 'Summer', seedCost: 60,  sellPrice: 165, growTime: 24, color: 0xfb7185, leaf: 0x15803d, xp: 52, regrow: false, giant: true  },
    chili:       { name: 'Ember Chili',      icon: '🌶', season: 'Summer', seedCost: 40,  sellPrice: 92,  growTime: 17, color: 0xdc2626, leaf: 0x16a34a, xp: 34, regrow: true,  giant: false },
    grape:       { name: 'Starlight Grape',  icon: '🍇', season: 'Autumn', seedCost: 50,  sellPrice: 88,  growTime: 19, color: 0xa855f7, leaf: 0x166534, xp: 38, regrow: true,  giant: false },
    yam:         { name: 'Amber Yam',        icon: '🍠', season: 'Autumn', seedCost: 35,  sellPrice: 96,  growTime: 17, color: 0xd97706, leaf: 0x15803d, xp: 30, regrow: false, giant: false },
    mooncap:     { name: 'Mooncap Shroom',   icon: '🍄', season: 'Autumn', seedCost: 65,  sellPrice: 175, growTime: 22, color: 0x818cf8, leaf: 0x312e81, xp: 50, regrow: false, giant: false },
    frostberry:  { name: 'Frostberry',       icon: '🫐', season: 'Winter', seedCost: 48,  sellPrice: 82,  growTime: 18, color: 0x38bdf8, leaf: 0x0e7490, xp: 36, regrow: true,  giant: false },
    lotus:       { name: 'Crystal Lotus',    icon: '🪷', season: 'Winter', seedCost: 85,  sellPrice: 235, growTime: 25, color: 0x67e8f9, leaf: 0x0284c7, xp: 64, regrow: false, giant: true  },
    aetherfruit: { name: 'Ancient Aether',   icon: '🌟', season: 'All',    seedCost: 140, sellPrice: 295, growTime: 30, color: 0xfde047, leaf: 0x0284c7, xp: 95, regrow: true,  giant: true  }
  };

  // Register extra crops into global CROPS & SEED_KEYS + state.bag
  function registerExpandedCrops() {
    if (typeof CROPS === 'undefined' || typeof SEED_KEYS === 'undefined') return;
    CROPS.carrot.season = 'Spring';
    CROPS.berry.season = 'Spring'; CROPS.berry.regrow = true;
    CROPS.starflower.season = 'All';
    CROPS.pumpkin.season = 'Autumn'; CROPS.pumpkin.giant = true;

    Object.entries(EXTRA_CROPS).forEach(([k, def]) => {
      CROPS[k] = def;
      if (!SEED_KEYS.includes(k)) SEED_KEYS.push(k);
      if (typeof state !== 'undefined' && state.bag && state.bag[k] === undefined) state.bag[k] = 0;
    });
  }

  // =========================================================================
  // 2. UPGRADEABLE FARM TOOLS (4 TIERS) & FERTILIZERS
  // =========================================================================
  const TOOL_TIERS = [
    { tier: 0, name: 'Copper',    color: '#fdba74', aoe: 1.4, yieldBonus: 0,    qualBonus: 0,    cost: 0,   shards: 0 },
    { tier: 1, name: 'Iron',      color: '#cbd5e1', aoe: 2.8, yieldBonus: 0.20, qualBonus: 0.14, cost: 120, shards: 1 },
    { tier: 2, name: 'Gold',      color: '#fde047', aoe: 4.0, yieldBonus: 0.45, qualBonus: 0.28, cost: 280, shards: 3 },
    { tier: 3, name: 'Aetherium', color: '#38bdf8', aoe: 5.8, yieldBonus: 0.75, qualBonus: 0.45, cost: 550, shards: 6 }
  ];

  const TOOLS_DEF = [
    { id: 'smart',  icon: '✨', name: 'Auto-Farm',    desc: 'Smart plant, water & harvest' },
    { id: 'hoe',    icon: '⛏',  name: 'Tilling Hoe',  desc: 'Tills rich soil (+35% speed & quality)' },
    { id: 'can',    icon: '💧', name: 'Watering Can', desc: 'Waters AoE plots (refills at ponds/rain)' },
    { id: 'scythe', icon: '🌾', name: 'Harvest Scythe',desc: 'Wide harvest + bonus yield & Gold-Star' },
    { id: 'fert',   icon: '🧪', name: 'Fertilizer',   desc: 'Applies Speed-Gro / Quality / Giant mix' }
  ];

  const FERT_TYPES = {
    speed:   { name: 'Speed-Gro',       icon: '⚡', cost: 20, desc: '2× crop growth speed',            color: 0x38bdf8 },
    quality: { name: 'Gold Compost',    icon: '★',  cost: 30, desc: '+45% Gold/Aether star quality',   color: 0xfde047 },
    giant:   { name: 'Aether Bloom',    icon: '🌟', cost: 50, desc: '35% Giant Crop (5× harvest!)',    color: 0xf472b6 }
  };

  // =========================================================================
  // 3. ROBUST ANIMAL HUSBANDRY & BREEDING CATALOG (6 SPECIES)
  // =========================================================================
  const RANCH_SPECIES = {
    hen:   { name: 'Sky Hen',       icon: '🐔', cost: 90,  housing: 'coop', produce: 'Sky Egg',       baseVal: 32,  prodTime: 26, color: 0xfef3c7, accent: 0xef4444, scale: 0.55 },
    duck:  { name: 'Cloud Duck',    icon: '🦆', cost: 150, housing: 'coop', produce: 'Azure Feather', baseVal: 54,  prodTime: 32, color: 0x38bdf8, accent: 0xf59e0b, scale: 0.60 },
    lamb:  { name: 'Fluff Lamb',    icon: '🐑', cost: 220, housing: 'barn', produce: 'Cloud Wool',    baseVal: 78,  prodTime: 38, color: 0xf8fafc, accent: 0x94a3b8, scale: 0.78 },
    cow:   { name: 'Meadow Cow',    icon: '🐄', cost: 300, housing: 'barn', produce: 'Fresh Milk',    baseVal: 96,  prodTime: 40, color: 0xffffff, accent: 0x334155, scale: 0.96 },
    goat:  { name: 'Highland Goat', icon: '🐐', cost: 380, housing: 'barn', produce: 'Goat Milk',     baseVal: 124, prodTime: 44, color: 0xd6d3d1, accent: 0x78716c, scale: 0.86 },
    pig:   { name: 'Truffle Pig',   icon: '🐖', cost: 520, housing: 'barn', produce: 'Black Truffle', baseVal: 185, prodTime: 48, color: 0xf9a8d4, accent: 0xec4899, scale: 0.82 }
  };

  const ARTISAN_RECIPES = [
    { id: 'mayo',    name: 'Golden Mayo',     icon: '🫙', input: 'Sky Egg',       val: 72,  desc: 'Whipped Sky Egg' },
    { id: 'cheese',  name: 'Artisan Cheese',  icon: '🧀', input: 'Fresh Milk',    val: 195, desc: 'Aged Meadow Cheese' },
    { id: 'chevre',  name: 'Aged Chevre',     icon: '🧈', input: 'Goat Milk',     val: 255, desc: 'Premium Goat Cheese' },
    { id: 'cloth',   name: 'Starlight Cloth', icon: '🧵', input: 'Cloud Wool',    val: 180, desc: 'Spun Cloud Loom Cloth' },
    { id: 'trufOil', name: 'Truffle Oil',     icon: '🍾', input: 'Black Truffle', val: 390, desc: 'Gourmet Pressed Oil' }
  ];

  const DEFAULT_NAMES = ['Clover','Pip','Bramble','Mochi','Sunny','Biscuit','Nimbus','Hazel','Pebble','Milo','Rosie','Maple','Truffle','Breezy'];

  // =========================================================================
  // 4. PERSISTENT STATE (Saved inside state.farmV2 in Save v4)
  // =========================================================================
  function ensureFarmV2() {
    if (typeof state === 'undefined') return null;
    if (!state.farmV2) {
      state.farmV2 = {
        activeTool: 'smart',
        activeFert: 'speed',
        waterLevel: 40,
        waterMax: 40,
        tools: { hoe: 0, can: 0, scythe: 0, fert: 0 },
        fertBag: { speed: 3, quality: 2, giant: 1 },
        sprinklers: [], // [{ x, y, z, tier }]
        scarecrow: false,
        beeHouses: 0,
        honeyReady: 0,
        hay: 12,
        barnLevel: 1, // Lv1: 6 animals, Lv2: 12 + Auto-Feeder, Lv3: 20 + Auto-Collector
        animals: [
          { uid: 'a1', species: 'hen',  name: 'Clover', hearts: 1.5, fed: true, petted: false, prodT: 0, ready: true,  isBaby: false },
          { uid: 'a2', species: 'lamb', name: 'Nimbus', hearts: 1.0, fed: true, petted: false, prodT: 0, ready: false, isBaby: false }
        ],
        ranchBag: {}, // { 'Sky Egg': 2, '★ Fresh Milk': 1, ... }
        starBag: {},  // { '★ Skyroot': 3, '★★ Sun Pumpkin': 1, ... }
        totalShipped: 0
      };
    }
    return state.farmV2;
  }

  // =========================================================================
  // 5. 3D SPRINKLERS, SCARECROW, SHIPPING BIN & LIVE WANDERING RANCH ANIMALS
  // =========================================================================
  let worldBuilt = false;
  const sprinklerMeshes = [];
  const animalMeshes = new Map(); // uid -> { group, legs, x, z, dir, timer, heartEl }
  Object.values(SHARED_FARM_GEO).forEach(g => { if (g) g._shared = true; });
  Object.values(SHARED_FARM_MAT).forEach(m => { if (m) m._shared = true; });
  let scarecrowGroup = null;
  let shippingBinGroup = null;
  const SHARED_FARM_GEO = {
    sprinkBase: new THREE.CylinderGeometry(0.18, 0.24, 0.35, 8),
    sprinkArm:  new THREE.BoxGeometry(0.75, 0.08, 0.08),
    aniBody:    new THREE.BoxGeometry(0.85, 0.62, 1.15),
    aniHead:    new THREE.BoxGeometry(0.46, 0.44, 0.48),
    aniLeg:     new THREE.BoxGeometry(0.16, 0.34, 0.16),
    readyOrb:   new THREE.OctahedronGeometry(0.16, 0)
  };
  const SHARED_FARM_MAT = {
    sprinkMetal: new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.3 }),
    sprinkGold:  new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.3 }),
    readyMat:    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 1.2 }),
    legMat:      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
  };

  function rebuild3DFarmStructures() {
    if (typeof scene === 'undefined') return;
    const f = ensureFarmV2();
    if (!f) return;

    // 1. 3D Wooden Shipping Bin next to Sanctuary Homestead Plots
    if (!shippingBinGroup) {
      shippingBinGroup = new THREE.Group();
      shippingBinGroup.position.set(6.8, 0.0, 4.8);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.1), new THREE.MeshStandardMaterial({ map: TEX.plank, roughness: 0.88 }));
      box.position.y = 0.48; box.castShadow = true; shippingBinGroup.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 1.2), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
      lid.position.y = 1.02; shippingBinGroup.add(lid);
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), SHARED_FARM_MAT.readyMat);
      badge.position.y = 1.55; shippingBinGroup.add(badge);
      if (typeof bobbingProps !== 'undefined') bobbingProps.push({ mesh: badge, baseY: 1.55, phase: 1.2, amp: 0.12, spin: true });
      scene.add(shippingBinGroup);
    }

    // 2. 3D Scarecrow (appears when crafted!)
    if (f.scarecrow && !scarecrowGroup) {
      scarecrowGroup = new THREE.Group();
      scarecrowGroup.position.set(-7.6, 0.0, 5.6);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
      pole.position.y = 1.1; scarecrowGroup.add(pole);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
      arms.position.y = 1.65; scarecrowGroup.add(arms);
      const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: 0xf59e0b, flatShading: true }));
      head.position.y = 2.15; scarecrowGroup.add(head);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0x7c2d12, flatShading: true }));
      hat.position.y = 2.55; scarecrowGroup.add(hat);
      scene.add(scarecrowGroup);
    }

    // 3. 3D Spinning Sprinklers
    while (sprinklerMeshes.length < f.sprinklers.length) {
      const sp = f.sprinklers[sprinklerMeshes.length];
      const g = new THREE.Group();
      g.position.set(sp.x, sp.y + 0.16, sp.z);
      const base = new THREE.Mesh(SHARED_FARM_GEO.sprinkBase, sp.tier >= 2 ? SHARED_FARM_MAT.sprinkGold : SHARED_FARM_MAT.sprinkMetal);
      base.position.y = 0.18; g.add(base);
      const rotor = new THREE.Mesh(SHARED_FARM_GEO.sprinkArm, SHARED_FARM_MAT.sprinkMetal);
      rotor.position.y = 0.4; g.add(rotor);
      scene.add(g);
      sprinklerMeshes.push({ group: g, rotor, spec: sp });
    }

    // 4. Sync Live 3D Wandering Ranch Animals in Sanctuary East Pasture
    const activeIds = new Set(f.animals.map(a => a.uid));
    animalMeshes.forEach((rec, uid) => {
      if (!activeIds.has(uid)) { if (typeof disposeObject3D === 'function') disposeObject3D(rec.group); else scene.remove(rec.group); animalMeshes.delete(uid); }
    });
    f.animals.forEach((ani, idx) => {
      if (animalMeshes.has(ani.uid)) return;
      const sp = RANCH_SPECIES[ani.species] || RANCH_SPECIES.hen;
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.85, flatShading: true });
      const accMat = new THREE.MeshStandardMaterial({ color: sp.accent, roughness: 0.85, flatShading: true });
      const body = new THREE.Mesh(SHARED_FARM_GEO.aniBody, bodyMat);
      body.position.y = 0.52; body.castShadow = true; g.add(body);
      const head = new THREE.Mesh(SHARED_FARM_GEO.aniHead, accMat);
      head.position.set(0, 0.78, 0.68); head.castShadow = true; g.add(head);
      [[-0.25, 0.17, 0.34], [0.25, 0.17, 0.34], [-0.25, 0.17, -0.34], [0.25, 0.17, -0.34]].forEach(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(SHARED_FARM_GEO.aniLeg, SHARED_FARM_MAT.legMat);
        leg.position.set(lx, ly, lz); g.add(leg);
      });
      const readyOrb = new THREE.Mesh(SHARED_FARM_GEO.readyOrb, SHARED_FARM_MAT.readyMat);
      readyOrb.position.y = 1.45; readyOrb.visible = !!ani.ready; g.add(readyOrb);

      const sc = ani.isBaby ? sp.scale * 0.62 : sp.scale;
      g.scale.setScalar(sc);
      const sx = 8.2 + (idx % 4) * 2.1, sz = 7.8 + Math.floor(idx / 4) * 2.2;
      g.position.set(sx, 0, sz);
      scene.add(g);
      animalMeshes.set(ani.uid, { group: g, readyOrb, x: sx, z: sz, dir: idx * 1.4, timer: 1.5 + idx * 0.4 });
    });
  }

  // =========================================================================
  // 6. INTERACTIVE PLOT ACTIONS (TOOLS, QUALITY STARS, REGROWTH & GIANT CROPS)
  // =========================================================================
  function getCurrentSeasonName() {
    if (window.SkybloomLife && SkybloomLife.getSeason) return SkybloomLife.getSeason().name;
    return 'Spring';
  }

  function handlePlotInteract(hero, nearest) {
    const f = ensureFarmV2();
    if (!f || !nearest) return false;
    const tool = f.activeTool || 'smart';
    const toolTierIdx = tool === 'smart' ? Math.max(f.tools.hoe, f.tools.can, f.tools.scythe) : (f.tools[tool] || 0);
    const tier = TOOL_TIERS[toolTierIdx] || TOOL_TIERS[0];
    const aoe = Math.max(tier.aoe, (state.upgrades && state.upgrades.relic > 0) ? 2.8 : 1.4);
    const targets = plots.filter(p => Math.hypot(p.x - nearest.x, p.z - nearest.z) < aoe);

    // A. TILLING HOE
    if (tool === 'hoe') {
      let tilled = 0;
      targets.forEach(p => {
        if (!p.tilled) { p.tilled = true; tilled++; }
      });
      if (tilled) {
        Sound.hit(); if (typeof haptic === 'function') haptic(14);
        if (window.AetherEngineV35) AetherEngineV35.spawnRipple(nearest, 2.4, 0xd97706);
        spawnDust(nearest, 6, 0x92400e);
        spawnFloatingText(`TILLED ×${tilled} (+35% SPD)`, hero.pos, '#fde68a', 14);
        saveGame(); updateToolBeltUI();
      } else {
        showToast('Soil already tilled! Switch to Auto-Farm or Plant.', '#fde68a');
      }
      return true;
    }

    // B. FERTILIZER BAG
    if (tool === 'fert') {
      const fk = f.activeFert || 'speed';
      const have = f.fertBag[fk] || 0;
      if (have <= 0) {
        showToast(`Out of ${FERT_TYPES[fk].name}! Buy more in the Farm Hub.`, '#fca5a5');
        return true;
      }
      let applied = 0;
      targets.forEach(p => {
        if ((f.fertBag[fk] || 0) > 0 && p.fert !== fk) {
          p.fert = fk; f.fertBag[fk]--; applied++;
        }
      });
      if (applied) {
        Sound.water(); if (typeof haptic === 'function') haptic(14);
        spawnDust(nearest, 8, FERT_TYPES[fk].color);
        spawnFloatingText(`${FERT_TYPES[fk].icon} ×${applied}`, hero.pos, '#f472b6', 14);
        saveGame(); updateToolBeltUI();
      } else {
        showToast('Plots already fertilized with this mix!', '#fde68a');
      }
      return true;
    }

    // C. WATERING CAN (explicit or smart)
    if (tool === 'can' || (tool === 'smart' && nearest.state === 'planted')) {
      if (f.waterLevel <= 0) {
        showToast('Watering Can empty! Walk near a Pond or Fountain to refill.', '#7dd3fc');
        return true;
      }
      let watered = 0;
      targets.forEach(p => {
        if (p.state === 'planted' && f.waterLevel > 0) {
          p.state = 'watered'; f.waterLevel = Math.max(0, f.waterLevel - 1);
          rebuildCropVisual(p); watered++;
        }
      });
      if (watered) {
        Sound.water(); if (typeof haptic === 'function') haptic(14);
        if (window.AetherEngineV35) AetherEngineV35.spawnRipple(nearest, 2.6, 0x38bdf8);
        spawnDust(nearest, 6, 0x38bdf8);
        spawnFloatingText(`WATERED ×${watered}`, hero.pos, '#7dd3fc', 14);
        saveGame(); updateHUD(); updateToolBeltUI();
      }
      return true;
    }

    // D. HARVEST SCYTHE (explicit or smart)
    if (tool === 'scythe' || (tool === 'smart' && nearest.state === 'ready')) {
      const scTier = TOOL_TIERS[f.tools.scythe || 0];
      const curSeason = getCurrentSeasonName();
      let harvestedCount = 0, totalXp = 0, giants = 0, stars = 0;

      targets.forEach(p => {
        if (p.state !== 'ready' || !p.cropKey) return;
        const c = CROPS[p.cropKey];
        if (!c) return;
        const inSeason = c.season === 'All' || c.season === curSeason;
        let qty = Math.round((p.bonus || 1) * (1 + scTier.yieldBonus) * (inSeason ? 1.25 : 1.0));
        const isGiant = c.giant && (p.fert === 'giant' ? Math.random() < 0.35 : Math.random() < 0.08);
        if (isGiant) { qty *= 5; giants++; }

        // Quality Roll (Normal / ★ Silver / ★★ Gold / ✦ Aether)
        let qChance = scTier.qualBonus + (p.tilled ? 0.15 : 0) + (p.fert === 'quality' ? 0.45 : 0) + (f.scarecrow ? 0.15 : 0);
        const roll = Math.random();
        let prefix = '';
        if (roll < qChance * 0.35) { prefix = '✦ '; stars++; }
        else if (roll < qChance * 0.75) { prefix = '★★ '; stars++; }
        else if (roll < qChance) { prefix = '★ '; stars++; }

        if (prefix) {
          const sk = prefix + c.name;
          f.starBag[sk] = (f.starBag[sk] || 0) + qty;
        } else {
          state.bag[p.cropKey] = (state.bag[p.cropKey] || 0) + qty;
        }
        state.harvested += qty;
        totalXp += Math.round(c.xp * (isGiant ? 2.5 : 1));
        harvestedCount += qty;

        // Multi-Harvest Regrowth!
        if (c.regrow) {
          p.state = 'watered';
          p.growth = 0.55;
        } else {
          p.state = 'empty';
          p.cropKey = null;
          p.growth = 0;
          p.fert = null;
        }
        rebuildCropVisual(p);
      });

      if (harvestedCount) {
        addXp(totalXp);
        Sound.loot(); if (typeof haptic === 'function') haptic(giants ? 28 : 16);
        if (giants && window.AetherEngineV3) AetherEngineV3.spawnShockwave3D(hero.pos, 0xfde047, 4.2);
        const msg = giants ? `GIANT CROP! +${harvestedCount}` : (stars ? `★ QUALITY HARVEST ×${harvestedCount}` : `HARVESTED ×${harvestedCount}`);
        spawnFloatingText(msg, hero.pos, giants ? '#fde047' : '#4ade80', giants ? 19 : 15);
        showToast(giants ? `🌟 Giant Crop Mutation! Harvested ×${harvestedCount} (+${totalXp} XP)` : `Harvested ×${harvestedCount} crops (+${totalXp} XP)`, '#6ee7b7');
        saveGame(); updateHUD();
      }
      return true;
    }

    // E. SMART PLANTING (with 16 crops!)
    if (tool === 'smart' && nearest.state === 'empty') {
      const c = CROPS[state.selectedSeed] || CROPS.carrot;
      let planted = 0;
      targets.forEach(p => {
        if (p.state === 'empty' && state.coins >= c.seedCost) {
          state.coins -= c.seedCost;
          p.state = 'planted';
          p.cropKey = state.selectedSeed;
          p.growth = 0.08;
          rebuildCropVisual(p);
          planted++;
        }
      });
      if (planted) {
        Sound.plant(); if (typeof haptic === 'function') haptic(12);
        spawnDust(nearest, 5, 0x86efac);
        spawnFloatingText(`${c.icon} PLANTED ×${planted}`, hero.pos, '#86efac', 14);
        saveGame(); updateHUD();
      } else {
        showToast(`Need ${c.seedCost}Z for ${c.name} seeds!`, '#fca5a5');
      }
      return true;
    }

    return false;
  }

  // =========================================================================
  // 7. ROBUST RANCHING, BREEDING, ARTISAN & SHIPPING ACTIONS
  // =========================================================================
  function getBarnCap() {
    const lv = ensureFarmV2().barnLevel || 1;
    return lv === 1 ? 6 : (lv === 2 ? 12 : 20);
  }

  function buyRanchAnimal(speciesKey) {
    const f = ensureFarmV2();
    const sp = RANCH_SPECIES[speciesKey];
    if (!sp) return;
    if (f.animals.length >= getBarnCap()) {
      showToast(`Barn full (${getBarnCap()} max)! Upgrade Barn first.`, '#fca5a5');
      return;
    }
    if (state.coins < sp.cost) {
      showToast(`Need ${sp.cost}Z for a ${sp.name}!`, '#fca5a5');
      return;
    }
    state.coins -= sp.cost;
    const name = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
    f.animals.push({
      uid: 'a' + Date.now() + Math.floor(Math.random() * 99),
      species: speciesKey, name, hearts: 0.5, fed: true, petted: false, prodT: 0, ready: false, isBaby: false
    });
    Sound.fanfare();
    rebuild3DFarmStructures();
    saveGame(); updateHUD(); renderHarvestModal();
    showToast(`Welcomed ${name} the ${sp.name} to your pasture!`, '#6ee7b7');
  }

  function breedAnimals(speciesKey) {
    const f = ensureFarmV2();
    const sp = RANCH_SPECIES[speciesKey];
    if (!sp) return;
    if (f.animals.length >= getBarnCap()) { showToast('Barn is full! Upgrade Barn to breed more.', '#fca5a5'); return; }
    const eligible = f.animals.filter(a => a.species === speciesKey && !a.isBaby && a.hearts >= 3.0);
    if (eligible.length < 2) { showToast(`Need 2 adult ${sp.name}s with 3+ ♥ to breed!`, '#fde68a'); return; }
    const babyName = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)] + ' Jr.';
    f.animals.push({
      uid: 'b' + Date.now(), species: speciesKey, name: babyName, hearts: 1.5, fed: true, petted: true, prodT: 0, ready: false, isBaby: true
    });
    Sound.fanfare();
    rebuild3DFarmStructures();
    saveGame(); renderHarvestModal();
    showToast(`🍼 ${babyName} the Baby ${sp.name} was born with 1.5 ♥!`, '#fbcfe8');
  }

  function careAllAnimals() {
    const f = ensureFarmV2();
    let petted = 0, fed = 0, collected = 0;
    f.animals.forEach(a => {
      const sp = RANCH_SPECIES[a.species];
      if (!sp) return;
      if (!a.fed && f.hay > 0) { a.fed = true; f.hay--; fed++; }
      if (!a.petted) { a.petted = true; a.hearts = Math.min(5, +(a.hearts + 0.5).toFixed(1)); petted++; }
      if (a.ready && !a.isBaby) {
        a.ready = false; a.prodT = 0;
        const qual = a.hearts >= 4.5 ? '✦ ' : (a.hearts >= 3.0 ? '★ ' : '');
        const key = qual + sp.produce;
        f.ranchBag[key] = (f.ranchBag[key] || 0) + 1;
        collected++;
        const rec = animalMeshes.get(a.uid);
        if (rec) rec.readyOrb.visible = false;
      }
    });
    if (petted || fed || collected) {
      Sound.fanfare(); if (typeof haptic === 'function') haptic(16);
      showToast(`Ranch Care: ♥${petted} petted · 🌾${fed} fed · 📦${collected} collected!`, '#6ee7b7');
      saveGame(); renderHarvestModal();
    } else {
      showToast('All animals are already fed, petted & collected!', '#fde68a');
    }
  }

  function craftArtisan(recipeId) {
    const f = ensureFarmV2();
    const rec = ARTISAN_RECIPES.find(r => r.id === recipeId);
    if (!rec) return;
    // Match normal or starred raw ranch product
    const matchKey = Object.keys(f.ranchBag).find(k => f.ranchBag[k] > 0 && k.endsWith(rec.input));
    if (!matchKey) { showToast(`Need 1 ${rec.input} to craft ${rec.name}!`, '#fca5a5'); return; }
    f.ranchBag[matchKey]--;
    if (f.ranchBag[matchKey] <= 0) delete f.ranchBag[matchKey];
    const mult = matchKey.startsWith('✦') ? 1.8 : (matchKey.startsWith('★') ? 1.35 : 1.0);
    const outVal = Math.round(rec.val * mult);
    state.coins += outVal;
    addXp(28);
    Sound.loot();
    showToast(`Crafted & Sold ${rec.icon} ${rec.name} for +${outVal}Z!`, '#fde047');
    saveGame(); updateHUD(); renderHarvestModal();
  }

  function shipAllFarmAndRanchGoods() {
    const f = ensureFarmV2();
    let total = 0, items = 0;

    // 1. Normal crops in state.bag
    Object.entries(state.bag || {}).forEach(([k, qty]) => {
      if (qty > 0 && CROPS[k]) {
        total += qty * CROPS[k].sellPrice;
        items += qty;
        state.bag[k] = 0;
      }
    });

    // 2. Quality Starred Crops
    Object.entries(f.starBag || {}).forEach(([label, qty]) => {
      if (qty <= 0) return;
      const mult = label.startsWith('✦') ? 2.6 : (label.startsWith('★★') ? 1.85 : 1.35);
      const baseName = label.replace(/^[✦★\s]+/, '');
      const crop = Object.values(CROPS).find(c => c.name === baseName);
      total += Math.round(qty * (crop ? crop.sellPrice : 40) * mult);
      items += qty;
    });
    f.starBag = {};

    // 3. Ranch Products
    Object.entries(f.ranchBag || {}).forEach(([label, qty]) => {
      if (qty <= 0) return;
      const mult = label.startsWith('✦') ? 2.2 : (label.startsWith('★') ? 1.5 : 1.0);
      const baseName = label.replace(/^[✦★\s]+/, '');
      const sp = Object.values(RANCH_SPECIES).find(s => s.produce === baseName);
      total += Math.round(qty * (sp ? sp.baseVal : 50) * mult);
      items += qty;
    });
    f.ranchBag = {};

    // 4. Bee House Honey
    if (f.honeyReady > 0) {
      total += f.honeyReady * 95;
      items += f.honeyReady;
      f.honeyReady = 0;
    }

    if (items === 0) { showToast('Nothing ready to ship yet!', '#fde68a'); return; }
    state.coins += total;
    f.totalShipped = (f.totalShipped || 0) + total;
    addXp(Math.min(250, items * 8));
    Sound.fanfare(); if (typeof haptic === 'function') haptic(22);
    spawnFloatingText(`SHIPPED +${total}Z!`, p1.pos, '#fde047', 19);
    showToast(`📦 Shipped ${items} goods for +${total} Zeny!`, '#fde047');
    saveGame(); updateHUD(); renderHarvestModal();
  }

  function deploySprinkler(tier = 1) {
    const f = ensureFarmV2();
    const cost = tier === 2 ? 220 : 95;
    const shards = tier === 2 ? 2 : 0;
    if (state.coins < cost || state.shards < shards) {
      showToast(`Need ${cost}Z${shards ? ` + ${shards}◆` : ''} to craft Sprinkler!`, '#fca5a5');
      return;
    }
    state.coins -= cost; state.shards -= shards;
    f.sprinklers.push({ x: p1.pos.x, y: p1.pos.y, z: p1.pos.z, tier });
    Sound.fanfare();
    rebuild3DFarmStructures();
    saveGame(); updateHUD(); renderHarvestModal();
    showToast(`Deployed Tier-${tier} 3D Sprinkler at your position!`, '#7dd3fc');
  }

  function upgradeTool(toolId) {
    const f = ensureFarmV2();
    const cur = f.tools[toolId] || 0;
    if (cur >= 3) { showToast('Tool already at Aetherium max tier!', '#7dd3fc'); return; }
    const next = TOOL_TIERS[cur + 1];
    if (state.coins < next.cost || state.shards < next.shards) {
      showToast(`Need ${next.cost}Z + ${next.shards}◆ for ${next.name} tier!`, '#fca5a5');
      return;
    }
    state.coins -= next.cost; state.shards -= next.shards;
    f.tools[toolId] = cur + 1;
    if (toolId === 'can') { f.waterMax = 40 + (cur + 1) * 35; f.waterLevel = f.waterMax; }
    Sound.fanfare();
    saveGame(); updateHUD(); updateToolBeltUI(); renderHarvestModal();
    showToast(`Upgraded to ${next.name} ${TOOLS_DEF.find(t => t.id === toolId).name}!`, '#fde047');
  }

  // =========================================================================
  // 8. COMPACT ON-SCREEN FARM TOOL BELT + DEEP HARVEST & RANCHING MODAL
  // =========================================================================
  let harvestTab = 'ranch'; // 'ranch' | 'tools' | 'seeds' | 'artisan'

  function injectHarvestUI() {
    if (document.getElementById('farm-tool-belt')) return;

    // 1. Sleek Floating Farm Tool Strip above the Bottom Quick-Belt
    const belt = document.createElement('div');
    belt.id = 'farm-tool-belt';
    belt.className = 'fixed bottom-[54px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto hidden';
    belt.innerHTML = `<div class="ro-glass px-1.5 py-0.5 flex items-center gap-1 text-[9px] font-rpg font-bold" id="farm-tool-buttons"></div>`;
    document.body.appendChild(belt);

    // 2. Massive Harvest & Ranching 2.0 Modal
    const modal = document.createElement('div');
    modal.id = 'harvest-ranch-modal';
    modal.className = 'fixed inset-0 z-50 hidden bg-slate-950/80 backdrop-blur-sm items-center justify-center p-3';
    modal.innerHTML = `
      <div class="ro-panel w-full max-w-lg max-h-[88vh] flex flex-col rounded-xl p-3.5 border border-emerald-400/55">
        <div class="flex items-center justify-between mb-2">
          <div>
            <h2 class="font-rpg font-extrabold text-sm text-emerald-200">🌾 Harvest &amp; Ranching 2.0</h2>
            <div id="hr-summary-bar" class="text-[10px] text-slate-300 font-mono">Spring · Hay: 12 · Water: 40/40</div>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="SkybloomFarmV19.shipAll()" class="ro-btn-gold px-2.5 py-1 text-[10px] font-extrabold">📦 Ship All</button>
            <button type="button" onclick="closeAllModals()" class="ro-btn px-2.5 py-1 text-xs font-bold">✕</button>
          </div>
        </div>
        <div class="grid grid-cols-4 gap-1 mb-2.5">
          <button type="button" data-hr-tab="ranch" onclick="SkybloomFarmV19.setTab('ranch')" class="hr-tab-btn ro-btn-gold py-1.5 text-[9px] font-rpg font-extrabold">🐄 Ranch</button>
          <button type="button" data-hr-tab="tools" onclick="SkybloomFarmV19.setTab('tools')" class="hr-tab-btn ro-btn py-1.5 text-[9px] font-rpg font-bold">⛏ Tools</button>
          <button type="button" data-hr-tab="seeds" onclick="SkybloomFarmV19.setTab('seeds')" class="hr-tab-btn ro-btn py-1.5 text-[9px] font-rpg font-bold">🌱 16 Crops</button>
          <button type="button" data-hr-tab="artisan" onclick="SkybloomFarmV19.setTab('artisan')" class="hr-tab-btn ro-btn py-1.5 text-[9px] font-rpg font-bold">🧀 Artisan</button>
        </div>
        <div id="hr-modal-body" class="overflow-y-auto pr-1 flex-1 space-y-2 text-xs"></div>
      </div>`;
    document.body.appendChild(modal);

    // Wire #btn-homestead in Chronicle Menu to open Harvest & Ranching 2.0
    const bHome = document.getElementById('btn-homestead');
    if (bHome) {
      bHome.addEventListener('click', (e) => {
        e.stopImmediatePropagation();
        openModal('harvest-ranch-modal');
        renderHarvestModal();
      }, true);
    }
    updateToolBeltUI();
  }

  function updateToolBeltUI() {
    const wrap = document.getElementById('farm-tool-belt');
    const row = document.getElementById('farm-tool-buttons');
    if (!wrap || !row) return;
    const f = ensureFarmV2();
    if (!f) return;
    const show = typeof state !== 'undefined' && state.started && !state.photoMode;
    wrap.classList.toggle('hidden', !show);
    if (!show) return;

    row.innerHTML = TOOLS_DEF.map(t => {
      const on = f.activeTool === t.id;
      const extra = t.id === 'can' ? `<span class="text-[7px] text-sky-300">${f.waterLevel}</span>`
        : (t.id === 'fert' ? `<span class="text-[7px] text-pink-300">${f.fertBag[f.activeFert] || 0}</span>` : '');
      return `<button type="button" onclick="SkybloomFarmV19.selectTool('${t.id}')" class="px-1.5 py-1 rounded ${on ? 'bg-amber-400/25 border border-amber-300 text-amber-100' : 'text-slate-300 hover:text-white'} flex items-center gap-0.5"><span>${t.icon}</span>${extra}</button>`;
    }).join('') + `<button type="button" onclick="openModal('harvest-ranch-modal'); SkybloomFarmV19.render();" class="px-1.5 py-1 rounded bg-emerald-500/20 border border-emerald-400/45 text-emerald-200">🐄</button>`;
  }

  function renderHarvestModal() {
    const f = ensureFarmV2();
    const body = document.getElementById('hr-modal-body');
    const bar = document.getElementById('hr-summary-bar');
    if (!f || !body) return;
    const season = getCurrentSeasonName();
    if (bar) bar.textContent = `${season} · 🌾 Hay: ${f.hay} · 💧 Can: ${f.waterLevel}/${f.waterMax} · 🐄 ${f.animals.length}/${getBarnCap()}`;

    document.querySelectorAll('.hr-tab-btn').forEach(b => {
      const on = b.dataset.hrTab === harvestTab;
      b.className = on ? 'hr-tab-btn ro-btn-gold py-1.5 text-[9px] font-rpg font-extrabold' : 'hr-tab-btn ro-btn py-1.5 text-[9px] font-rpg font-bold text-slate-300';
    });

    if (harvestTab === 'ranch') {
      const barnCost = f.barnLevel === 1 ? 350 : 750;
      body.innerHTML = `
        <div class="flex gap-1.5">
          <button type="button" onclick="SkybloomFarmV19.careAll()" class="flex-1 ro-btn-gold py-2 text-[11px] font-extrabold">♥ Pet, Feed &amp; Collect All</button>
          <button type="button" onclick="SkybloomFarmV19.buyHay()" class="ro-btn px-3 py-2 text-[10px] font-bold text-amber-200">+10 Hay (35Z)</button>
          ${f.barnLevel < 3 ? `<button type="button" onclick="SkybloomFarmV19.upgradeBarn()" class="ro-btn px-2.5 py-2 text-[10px] font-bold text-cyan-200">Barn Lv.${f.barnLevel+1} (${barnCost}Z)</button>` : '<span class="px-2 py-2 text-[10px] text-emerald-300 font-bold">Barn MAX</span>'}
        </div>
        <div class="text-[10px] font-rpg font-bold text-emerald-200 pt-1">Your Pasture Animals (${f.animals.length}/${getBarnCap()})</div>
        <div class="space-y-1.5">
          ${f.animals.map(a => {
            const sp = RANCH_SPECIES[a.species];
            return `<div class="bg-slate-900/70 border border-white/10 rounded-lg p-2 flex items-center justify-between">
              <div>
                <div class="font-bold text-amber-100">${sp.icon} ${a.name} <span class="text-[10px] text-slate-400">(${a.isBaby ? 'Baby ' : ''}${sp.name})</span></div>
                <div class="text-[10px] text-rose-300">${'♥'.repeat(Math.floor(a.hearts))}${a.hearts % 1 ? '♡' : ''} (${a.hearts}/5) · ${a.fed ? '🌾 Fed' : '⚠ Hungry'} · ${a.ready ? '✨ Produce Ready!' : 'Grazing'}</div>
              </div>
              <button type="button" onclick="SkybloomFarmV19.breed('${a.species}')" class="ro-btn px-2 py-1 text-[9px] font-bold text-pink-200">Breed</button>
            </div>`;
          }).join('')}
        </div>
        <div class="text-[10px] font-rpg font-bold text-amber-200 pt-1">Adopt New Livestock</div>
        <div class="grid grid-cols-2 gap-1.5">
          ${Object.entries(RANCH_SPECIES).map(([k, sp]) => `
            <button type="button" onclick="SkybloomFarmV19.buyAnimal('${k}')" class="ro-btn p-2 text-left flex items-center justify-between">
              <div><div class="font-bold text-slate-100">${sp.icon} ${sp.name}</div><div class="text-[9px] text-slate-400">${sp.produce} (${sp.baseVal}Z)</div></div>
              <span class="text-[10px] font-extrabold text-amber-300">${sp.cost}Z</span>
            </button>`).join('')}
        </div>`;
    } else if (harvestTab === 'tools') {
      body.innerHTML = `
        <div class="text-[10px] font-rpg font-bold text-cyan-200">Upgrade Farming Tools (Larger AoE + Yield + Star Quality)</div>
        <div class="space-y-1.5">
          ${['hoe','can','scythe'].map(id => {
            const def = TOOLS_DEF.find(t => t.id === id);
            const cur = f.tools[id] || 0;
            const curT = TOOL_TIERS[cur], nxt = TOOL_TIERS[cur + 1];
            return `<div class="bg-slate-900/70 border border-white/10 rounded-lg p-2 flex items-center justify-between">
              <div>
                <div class="font-bold" style="color:${curT.color}">${def.icon} ${curT.name} ${def.name}</div>
                <div class="text-[10px] text-slate-400">${def.desc}</div>
              </div>
              ${nxt ? `<button type="button" onclick="SkybloomFarmV19.upgradeTool('${id}')" class="ro-btn-gold px-2.5 py-1 text-[10px] font-bold">${nxt.name} (${nxt.cost}Z${nxt.shards ? `+${nxt.shards}◆` : ''})</button>` : '<span class="text-cyan-300 font-bold text-[10px]">MAX</span>'}
            </div>`;
          }).join('')}
        </div>
        <div class="text-[10px] font-rpg font-bold text-amber-200 pt-1">3D Homestead Automation &amp; Fertilizers</div>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" onclick="SkybloomFarmV19.deploySprinkler(1)" class="ro-btn p-2 text-left"><div class="font-bold text-sky-200">💦 Quality Sprinkler</div><div class="text-[9px] text-slate-400">Auto-waters 3×3 · 95Z</div></button>
          <button type="button" onclick="SkybloomFarmV19.deploySprinkler(2)" class="ro-btn p-2 text-left border-amber-400/40"><div class="font-bold text-amber-200">✨ Aether Sprinkler</div><div class="text-[9px] text-slate-400">Auto-waters 5×5 · 220Z+2◆</div></button>
          <button type="button" onclick="SkybloomFarmV19.buyScarecrow()" class="ro-btn p-2 text-left"><div class="font-bold text-emerald-200">🎃 3D Scarecrow</div><div class="text-[9px] text-slate-400">${f.scarecrow ? 'Built (+15% Star Quality)' : '+15% Quality · 140Z'}</div></button>
          <button type="button" onclick="SkybloomFarmV19.buyBeeHouse()" class="ro-btn p-2 text-left"><div class="font-bold text-yellow-200">🐝 Bee House (${f.beeHouses})</div><div class="text-[9px] text-slate-400">Passive Honey (95Z) · 160Z</div></button>
        </div>
        <div class="grid grid-cols-3 gap-1.5 pt-1">
          ${Object.entries(FERT_TYPES).map(([k, ft]) => `
            <button type="button" onclick="SkybloomFarmV19.buyFert('${k}')" class="ro-btn p-1.5 text-center">
              <div class="font-bold text-[10px] text-pink-200">${ft.icon} ${ft.name}</div>
              <div class="text-[9px] text-slate-400">Own: ${f.fertBag[k] || 0} · +3 (${ft.cost}Z)</div>
            </button>`).join('')}
        </div>`;
    } else if (harvestTab === 'seeds') {
      body.innerHTML = `
        <div class="text-[10px] text-emerald-200">Tap any crop to equip its seeds! Crops matching <b>${season}</b> grow 40% faster &amp; yield +25% more.</div>
        <div class="grid grid-cols-2 gap-1.5">
          ${SEED_KEYS.map(k => {
            const c = CROPS[k];
            const active = state.selectedSeed === k;
            const inS = c.season === 'All' || c.season === season;
            return `<button type="button" onclick="SkybloomFarmV19.selectSeed('${k}')" class="${active ? 'ro-btn-gold' : 'ro-btn'} p-2 text-left">
              <div class="flex items-center justify-between"><span class="font-bold">${c.icon} ${c.name}</span><span class="text-[9px] font-mono">${c.seedCost}Z→${c.sellPrice}Z</span></div>
              <div class="text-[9px] ${inS ? 'text-emerald-300' : 'text-slate-400'}">${c.season}${c.regrow ? ' · ♻Regrows' : ''}${c.giant ? ' · 🌟Giant' : ''}</div>
            </button>`;
          }).join('')}
        </div>`;
    } else {
      const ranchList = Object.entries(f.ranchBag).filter(([, q]) => q > 0);
      const starList = Object.entries(f.starBag).filter(([, q]) => q > 0);
      body.innerHTML = `
        <div class="text-[10px] font-rpg font-bold text-amber-200">Artisan Press &amp; Loom (Instant Value Boost)</div>
        <div class="space-y-1.5">
          ${ARTISAN_RECIPES.map(r => `
            <div class="bg-slate-900/70 border border-white/10 rounded-lg p-2 flex items-center justify-between">
              <div><div class="font-bold text-amber-100">${r.icon} ${r.name}</div><div class="text-[10px] text-slate-400">Uses 1 ${r.input} → ${r.val}Z+</div></div>
              <button type="button" onclick="SkybloomFarmV19.craftArtisan('${r.id}')" class="ro-btn-gold px-2.5 py-1 text-[10px] font-bold">Craft</button>
            </div>`).join('')}
        </div>
        <div class="text-[10px] font-rpg font-bold text-cyan-200 pt-1">Ranch &amp; Quality Star Storage</div>
        <div class="bg-slate-900/60 border border-white/10 rounded-lg p-2 text-[10px] text-slate-300">
          ${[...ranchList, ...starList].map(([k, q]) => `<span class="inline-block mr-2 mb-1 px-1.5 py-0.5 rounded bg-slate-800 text-amber-200">${k} ×${q}</span>`).join('') || 'Harvest quality crops or collect from animals to fill storage!'}
        </div>`;
    }
  }

  // =========================================================================
  // 9. ZERO-ALLOCATION PER-FRAME TICK (SPRINKLERS, RANCH ANIMALS, GROWTH BOOST)
  // =========================================================================
  let tickAccum = 0;
  function tick(dt, now) {
    if (!worldBuilt && typeof scene !== 'undefined' && typeof plots !== 'undefined') {
      worldBuilt = true;
      registerExpandedCrops();
      rebuild3DFarmStructures();
      injectHarvestUI();
    }
    const f = ensureFarmV2();
    if (!f) return;

    // Spin 3D sprinklers smoothly
    for (let i = 0; i < sprinklerMeshes.length; i++) {
      sprinklerMeshes[i].rotor.rotation.y += dt * 4.5;
    }

    // Wander 3D Ranch Animals smoothly around Sanctuary East Pasture
    animalMeshes.forEach((rec) => {
      rec.timer -= dt;
      if (rec.timer <= 0) { rec.dir = Math.random() * Math.PI * 2; rec.timer = 2.0 + Math.random() * 2.5; }
      const nx = rec.x + Math.cos(rec.dir) * 0.85 * dt;
      const nz = rec.z + Math.sin(rec.dir) * 0.85 * dt;
      if (nx > 6.5 && nx < 15.8 && nz > 6.5 && nz < 13.5) { rec.x = nx; rec.z = nz; }
      else rec.dir += Math.PI * 0.7;
      rec.group.position.set(rec.x, 0, rec.z);
      rec.group.rotation.y = Math.atan2(Math.cos(rec.dir), Math.sin(rec.dir));
    });

    // Periodic 1 Hz Farm Automation: Sprinklers, Water Refill, Extra Growth Speed, Animal Produce, Bee Honey
    tickAccum += dt;
    if (tickAccum < 1.0) return;
    const step = tickAccum;
    tickAccum = 0;

    // Auto-refill watering can near Sanctuary Pond, Sunmeadow Pond, or Plaza Fountain
    if (typeof p1 !== 'undefined' && f.waterLevel < f.waterMax) {
      const nearWater = Math.hypot(p1.pos.x - 17.5, p1.pos.z - 10.5) < 5.5
        || Math.hypot(p1.pos.x - 13.5, p1.pos.z - 56.5) < 5.2
        || Math.hypot(p1.pos.x, p1.pos.z + 4.5) < 3.6;
      if (nearWater) {
        f.waterLevel = f.waterMax;
        updateToolBeltUI();
        showToast('💧 Watering Can refilled to full!', '#7dd3fc');
      }
    }

    // Sprinklers auto-water surrounding planted plots
    if (f.sprinklers.length && typeof plots !== 'undefined') {
      f.sprinklers.forEach(sp => {
        const rad = sp.tier >= 2 ? 5.6 : 3.4;
        plots.forEach(p => {
          if (p.state === 'planted' && Math.hypot(p.x - sp.x, p.z - sp.z) < rad) {
            p.state = 'watered';
            rebuildCropVisual(p);
          }
        });
      });
    }

    // Tilled soil, Speed-Gro fertilizer & Seasonal Match extra growth boost
    const curSeason = getCurrentSeasonName();
    if (typeof plots !== 'undefined') {
      plots.forEach(p => {
        if (p.state !== 'watered' || !p.cropKey || !CROPS[p.cropKey]) return;
        let bonusMult = 0;
        if (p.tilled) bonusMult += 0.35;
        if (p.fert === 'speed') bonusMult += 1.0;
        if (CROPS[p.cropKey].season === curSeason) bonusMult += 0.4;
        if (bonusMult > 0) {
          p.growth = Math.min(0.99, p.growth + (step * bonusMult) / CROPS[p.cropKey].growTime);
        }
      });
    }

    // Animal production timers & baby growth
    f.animals.forEach(a => {
      const sp = RANCH_SPECIES[a.species];
      if (!sp) return;
      if (f.barnLevel >= 2 && !a.fed && f.hay > 0) { a.fed = true; f.hay--; }
      if (a.fed && !a.ready) {
        a.prodT = (a.prodT || 0) + step;
        if (a.isBaby && a.prodT >= 45) { a.isBaby = false; a.prodT = 0; rebuild3DFarmStructures(); }
        else if (!a.isBaby && a.prodT >= sp.prodTime) {
          if (f.barnLevel >= 3) {
            // Auto-Collector!
            a.prodT = 0;
            const qual = a.hearts >= 4.5 ? '✦ ' : (a.hearts >= 3.0 ? '★ ' : '');
            const key = qual + sp.produce;
            f.ranchBag[key] = (f.ranchBag[key] || 0) + 1;
          } else {
            a.ready = true;
            const rec = animalMeshes.get(a.uid);
            if (rec) rec.readyOrb.visible = true;
          }
        }
      }
    });

    // Passive Bee House Honey
    if (f.beeHouses > 0 && Math.random() < 0.04 * f.beeHouses) {
      f.honeyReady = Math.min(20, (f.honeyReady || 0) + 1);
    }
  }

  window.SkybloomFarmV19 = {
    version: FARM_V19,
    tick,
    handlePlotInteract,
    render: renderHarvestModal,
    setTab(t) { harvestTab = t; renderHarvestModal(); },
    selectTool(id) {
      const f = ensureFarmV2();
      if (id === 'fert' && f.activeTool === 'fert') {
        const order = ['speed', 'quality', 'giant'];
        f.activeFert = order[(order.indexOf(f.activeFert) + 1) % order.length];
        showToast(`Fertilizer: ${FERT_TYPES[f.activeFert].icon} ${FERT_TYPES[f.activeFert].name}`, '#f472b6');
      } else {
        f.activeTool = id;
        const d = TOOLS_DEF.find(t => t.id === id);
        if (d) showToast(`Equipped: ${d.icon} ${d.name}`, '#fde68a');
      }
      if (typeof Sound !== 'undefined') Sound.click();
      updateToolBeltUI();
    },
    selectSeed(k) {
      state.selectedSeed = k;
      if (typeof updateHUD === 'function') updateHUD();
      showToast(`Selected Seed: ${CROPS[k].icon} ${CROPS[k].name}`, '#86efac');
      renderHarvestModal();
    },
    buyAnimal: buyRanchAnimal,
    breed: breedAnimals,
    careAll: careAllAnimals,
    craftArtisan,
    shipAll: shipAllFarmAndRanchGoods,
    deploySprinkler,
    upgradeTool,
    buyHay() {
      const f = ensureFarmV2();
      if (state.coins < 35) { showToast('Need 35Z for Hay!', '#fca5a5'); return; }
      state.coins -= 35; f.hay += 10; Sound.loot(); saveGame(); updateHUD(); renderHarvestModal();
    },
    upgradeBarn() {
      const f = ensureFarmV2();
      const cost = f.barnLevel === 1 ? 350 : 750;
      if (state.coins < cost) { showToast(`Need ${cost}Z to upgrade Barn!`, '#fca5a5'); return; }
      state.coins -= cost; f.barnLevel++; Sound.fanfare();
      showToast(`Barn upgraded to Lv.${f.barnLevel}! (${f.barnLevel === 2 ? 'Auto-Feeder unlocked!' : 'Auto-Collector unlocked!'})`, '#6ee7b7');
      saveGame(); updateHUD(); renderHarvestModal();
    },
    buyScarecrow() {
      const f = ensureFarmV2();
      if (f.scarecrow) return;
      if (state.coins < 140) { showToast('Need 140Z for 3D Scarecrow!', '#fca5a5'); return; }
      state.coins -= 140; f.scarecrow = true; Sound.fanfare(); rebuild3DFarmStructures(); saveGame(); updateHUD(); renderHarvestModal();
    },
    buyBeeHouse() {
      const f = ensureFarmV2();
      if (state.coins < 160) { showToast('Need 160Z for Bee House!', '#fca5a5'); return; }
      state.coins -= 160; f.beeHouses++; Sound.fanfare(); saveGame(); updateHUD(); renderHarvestModal();
    },
    buyFert(k) {
      const f = ensureFarmV2();
      const ft = FERT_TYPES[k];
      if (state.coins < ft.cost) { showToast(`Need ${ft.cost}Z!`, '#fca5a5'); return; }
      state.coins -= ft.cost; f.fertBag[k] = (f.fertBag[k] || 0) + 3; Sound.loot(); saveGame(); updateHUD(); updateToolBeltUI(); renderHarvestModal();
    },
    updateToolBeltUI
  };
})();

;

/* ====== MODULE: js/homestead-world.js ====== */
// Skybloom Chronicles — Physical 3D Sanctuary Barn Animals, Artisan Stations, Shipping Bin & Seasonal Trees
(() => {
  let built = false;
  const worldAnimals = [];
  const worldStations = {};
  let shippingBinGroup = null;
  let lastSeasonKey = '';

  // Pixel-art sprite generator helper for 16x16 cozy Stardew animals
  function makeAnimalTexture(rows, palette) {
    const cv = document.createElement('canvas');
    cv.width = 16; cv.height = 16;
    const ctx = cv.getContext('2d');
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch !== '.' && palette[ch]) {
          ctx.fillStyle = palette[ch];
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const tex = (window.Engine4 ? Engine4.canvasToDataTex(cv, { releaseCanvas: true }) : new THREE.CanvasTexture(cv));
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  const HEN_ROWS = [
    '................',
    '.......rr.......',
    '......rRRr......',
    '.....kYYYYk.....',
    '....kYYkYYYo....',
    '....kYYYYYYk....',
    '...kYYYYYYYYk...',
    '..kYYyYYYYyYYk..',
    '..kYYYYYYYYYYk..',
    '...kYYYYYYYYk...',
    '....kYYyyYYk....',
    '.....kYYYYk.....',
    '......o..o......',
    '.....oo..oo.....',
    '................',
    '................'
  ];
  const COW_ROWS = [
    '................',
    '...kk......kk...',
    '..kWWk....kWWk..',
    '..kWWWWWWWWWWk..',
    '.kWWkkWWWWkkWWk.',
    '.kWWWWWWWWWWWWk.',
    '.kWWkWWWWWWkWWk.',
    '.kWWWWWWWWWWWWk.',
    '..kWWppppppWWk..',
    '..kWWpkkkkpWWk..',
    '..kWWppppppWWk..',
    '...kWWkkWWWWk...',
    '...kWWk..kWWk...',
    '...kDDk..kDDk...',
    '................',
    '................'
  ];
  const PIG_ROWS = [
    '................',
    '....kk....kk....',
    '...kPPk..kPPk...',
    '...kPPPPPPPPk...',
    '..kPPPPPPPPPPk..',
    '..kPPkPPPPkPPk..',
    '..kPPPRRRRPPPk..',
    '..kPPPRkKRPPPk..',
    '..kPPPRRRRPPPk..',
    '..kPPPPPPPPPPk..',
    '...kPPpPPpPPk...',
    '...kPPPPPPPPk...',
    '....kPk..kPk....',
    '....kDk..kDk....',
    '................',
    '................'
  ];

  function buildSanctuaryHomestead3D() {
    if (built || typeof THREE === 'undefined' || typeof scene === 'undefined' || typeof makeBillboard !== 'function') return;
    built = true;

    // 1. Physical Wooden Shipping Bin beside Sanctuary Cottage
    shippingBinGroup = new THREE.Group();
    const binBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.95, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 })
    );
    binBody.position.y = 0.48;
    binBody.castShadow = true; binBody.receiveShadow = true;
    const binLid = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.18, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xa46c35, roughness: 0.78 })
    );
    binLid.position.y = 1.02;
    binLid.castShadow = true;
    const binBand = new THREE.Mesh(
      new THREE.BoxGeometry(1.54, 0.14, 1.09),
      new THREE.MeshStandardMaterial({ color: 0xe5be67, metalness: 0.5, roughness: 0.35 })
    );
    binBand.position.y = 0.72;
    shippingBinGroup.add(binBody, binLid, binBand);
    shippingBinGroup.position.set(-4.6, 0.4, 3.6);
    scene.add(shippingBinGroup);

    // 2. Physical 3D Artisan Stations (materialize as player builds them!)
    const stationSpecs = [
      { id: 'jar',    x: -7.2, z: 3.4, color: 0xbe123c, accent: 0xfda4af, shape: 'barrel' },
      { id: 'keg',    x: -8.9, z: 3.4, color: 0x78350f, accent: 0xc084fc, shape: 'barrel' },
      { id: 'cheese', x: -7.2, z: 5.3, color: 0xb45309, accent: 0xfde047, shape: 'press'  },
      { id: 'bee',    x: -8.9, z: 5.3, color: 0xd97706, accent: 0xfef08a, shape: 'hive'   }
    ];

    stationSpecs.forEach(sp => {
      const grp = new THREE.Group();
      const bodyGeo = sp.shape === 'barrel'
        ? new THREE.CylinderGeometry(0.45, 0.42, 1.05, 10)
        : new THREE.BoxGeometry(0.95, 1.0, 0.95);
      const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.8 }));
      body.position.y = 0.52;
      body.castShadow = true; body.receiveShadow = true;

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.18, 0.82),
        new THREE.MeshStandardMaterial({ color: sp.accent, emissive: sp.accent, emissiveIntensity: 0.25, roughness: 0.5 })
      );
      cap.position.y = 1.08;

      // Floating readiness gem
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.1 })
      );
      gem.position.y = 1.75;
      gem.visible = false;

      grp.add(body, cap, gem);
      grp.position.set(sp.x, 0.4, sp.z);
      grp.visible = false;
      scene.add(grp);
      worldStations[sp.id] = { id: sp.id, group: grp, gem, x: sp.x, z: sp.z };
    });

    // 3. Physical Pixel-Art Barn Animals Wandering Sanctuary Meadow
    const animalDefs = [
      { id: 'hen', tex: makeAnimalTexture(HEN_ROWS, { k: '#27170d', Y: '#fde047', y: '#eab308', r: '#ef4444', R: '#f87171', o: '#f97316' }), size: 1.25, homeX: -11.5, homeZ: 6.5, rad: 3.2 },
      { id: 'cow', tex: makeAnimalTexture(COW_ROWS, { k: '#1e1b18', W: '#f8fafc', p: '#f9a8d4', D: '#57534e' }), size: 1.85, homeX: -13.5, homeZ: 2.2, rad: 4.0 },
      { id: 'pig', tex: makeAnimalTexture(PIG_ROWS, { k: '#2b141a', P: '#f9a8d4', p: '#f472b6', R: '#fb7185', D: '#57534e' }), size: 1.45, homeX: -10.2, homeZ: -2.5, rad: 3.6 }
    ];

    animalDefs.forEach((def, idx) => {
      const b = makeBillboard(def.tex, def.size, def.size, def.size * 0.36);
      b.group.position.set(def.homeX, 0.4, def.homeZ);
      b.shadow.position.set(def.homeX, 0.44, def.homeZ);
      b.group.visible = false;

      // Floating heart / produce ready marker
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.9 })
      );
      marker.position.y = def.size + 0.35;
      marker.visible = false;
      b.group.add(marker);

      scene.add(b.group);
      worldAnimals.push({
        id: def.id,
        sprite: b,
        marker,
        homeX: def.homeX,
        homeZ: def.homeZ,
        rad: def.rad,
        angle: idx * 2.1,
        speed: 0.45 + idx * 0.12
      });
    });
  }

  function applySeasonalFoliageTint(seasonKey) {
    if (seasonKey === lastSeasonKey || typeof billboardProps === 'undefined') return;
    lastSeasonKey = seasonKey;
    const tintMap = {
      spring: 0xffffff,
      summer: 0xd9f99d,
      autumn: 0xfdba74,
      winter: 0xbae6fd
    };
    const hex = tintMap[seasonKey] || 0xffffff;
    billboardProps.forEach(bp => {
      if (bp && bp.plane && bp.plane.material && bp.plane.material.color) {
        bp.plane.material.color.setHex(hex);
      }
    });
  }

  function update(dt, now) {
    buildSanctuaryHomestead3D();
    if (!window.SkybloomLife) return;
    const life = window.SkybloomLife.ensureLife();
    const season = window.SkybloomLife.getSeason();
    applySeasonalFoliageTint(season.key);

    // Sync visible Artisan Stations & bounce ready gems
    Object.values(worldStations).forEach(st => {
      const data = life.machines[st.id];
      const owned = !!(data && data.owned);
      st.group.visible = owned;
      if (owned) {
        const isReady = (data.ready || 0) > 0;
        st.gem.visible = isReady;
        if (isReady) {
          st.gem.position.y = 1.7 + Math.sin(now * 4.2) * 0.16;
          st.gem.rotation.y = now * 2.2;
        }
      }
    });

    // Sync visible Barn Animals, gentle wandering & billboard alignment
    worldAnimals.forEach(an => {
      const data = life.animals[an.id];
      const owned = !!(data && data.owned);
      an.sprite.group.visible = owned;
      if (!owned) return;
      an.angle += dt * an.speed;
      const nx = an.homeX + Math.cos(an.angle) * an.rad;
      const nz = an.homeZ + Math.sin(an.angle * 0.8) * (an.rad * 0.75);
      const hop = Math.abs(Math.sin(now * 4.5 + an.angle)) * 0.14;
      an.sprite.group.position.set(nx, 0.4 + hop, nz);
      an.sprite.shadow.position.set(nx, 0.44, nz);
      if (typeof camera !== 'undefined') an.sprite.plane.quaternion.copy(camera.quaternion);

      const needsLove = data.ready || data.petDay !== state.day;
      an.marker.visible = needsLove;
      if (needsLove) {
        an.marker.rotation.y = now * 3;
        an.marker.position.y = 1.65 + Math.sin(now * 5) * 0.12;
      }
    });
  }

  function tryInteractNearby() {
    if (!window.SkybloomLife || typeof p1 === 'undefined') return false;
    const life = window.SkybloomLife.ensureLife();
    // 1. Check Shipping Bin
    if (shippingBinGroup && Math.hypot(p1.pos.x - shippingBinGroup.position.x, p1.pos.z - shippingBinGroup.position.z) < 2.6) {
      openModal('homestead-modal');
      return true;
    }
    // 2. Check built Artisan Stations
    for (const st of Object.values(worldStations)) {
      if (st.group.visible && Math.hypot(p1.pos.x - st.x, p1.pos.z - st.z) < 2.4) {
        window.SkybloomLife.loadMachine(st.id);
        return true;
      }
    }
    // 3. Check wandering Barn Animals
    for (const an of worldAnimals) {
      if (an.sprite.group.visible && Math.hypot(p1.pos.x - an.sprite.group.position.x, p1.pos.z - an.sprite.group.position.z) < 2.6) {
        window.SkybloomLife.petAllAnimals();
        return true;
      }
    }
    return false;
  }

  window.SkybloomHomestead3D = {
    update,
    tryInteractNearby
  };
})();

;

/* ====== MODULE: js/cottage-mounts.js ====== */
// Skybloom Chronicles — Customizable Cottage Interior, Furniture Decorating, Rideable Mounts & Companion Pets
(() => {
  const FURNITURE_DB = [
    { id: 'fireplace',  name: 'Stone Hearth Fireplace', cost: 110, x: 42, y: 12, w: 32, h: 16, col: '#ea580c', perk: '+20 Max HP & Cozy Evening Dates' },
    { id: 'bed',        name: 'Oak Four-Poster Bed',    cost: 140, x: 10, y: 16, w: 24, h: 30, col: '#9333ea', perk: '+15% Rest Recovery & Dawn Energy' },
    { id: 'rug',        name: 'Starflower Woven Rug',   cost: 75,  x: 40, y: 42, w: 36, h: 24, col: '#d97706', perk: '+10% Relationship RP Gain' },
    { id: 'bookshelf',  name: 'Alchemist Bookshelf',    cost: 120, x: 82, y: 12, w: 26, h: 14, col: '#78350f', perk: '+15 Max SP for Lyra' },
    { id: 'winebar',    name: 'Oak Wine & Cider Bar',   cost: 165, x: 82, y: 40, w: 26, h: 24, col: '#be123c', perk: 'Unlocks Home Wine Dates (+45 RP)' },
    { id: 'telescope',  name: 'Brass Star Telescope',   cost: 190, x: 10, y: 58, w: 18, h: 18, col: '#0284c7', perk: '+5% Global Crit & Stargaze Bonus' },
    { id: 'dining',     name: 'Grand Timber Table',     cost: 150, x: 42, y: 74, w: 34, h: 18, col: '#a16207', perk: 'Cooked Meals grant +20% longer buffs' },
    { id: 'musicbox',   name: 'Skybloom Music Box',     cost: 130, x: 86, y: 72, w: 18, h: 16, col: '#eab308', perk: '+1 Heart on Festival Mornings' }
  ];

  const MOUNTS_DB = [
    { id: 'strider',  name: 'Zephyr Sky-Strider', cost: 220, shards: 0, speedBonus: 4.5, jumpBonus: 1.5, color: '#facc15', desc: '+45% Travel Speed & High Glide Jump' },
    { id: 'moonstag', name: 'Obsidian Moon-Stag', cost: 420, shards: 2, speedBonus: 6.2, jumpBonus: 2.0, color: '#38bdf8', desc: '+62% Travel Speed & Moonlit Aura' }
  ];

  const PETS_DB = [
    { id: 'mochi',  name: 'Mochi (Shiba Pup)',     cost: 120, color: '#f59e0b', desc: 'Auto-magnetizes dropped Zeny & Loot!' },
    { id: 'nyx',    name: 'Nyx (Moonlight Cat)',   cost: 150, color: '#818cf8', desc: '+15% Monster Card & Ore Drop Luck!' },
    { id: 'pippin', name: 'Pippin (Aether Owl)',   cost: 180, color: '#34d399', desc: 'Restores +3 Party SP every second!' }
  ];

  function ensureCottage() {
    if (!state.cottage) {
      state.cottage = {
        ownedFurniture: ['bed'],
        placedFurniture: ['bed'],
        ownedMounts: [],
        activeMount: null,
        riding: false,
        ownedPets: [],
        activePet: null
      };
    }
    return state.cottage;
  }

  let activeTab = 'cottage';
  let petSprite = null;
  let mountAura = null;

  function makePetTexture(mainHex, accentHex) {
    const cv = document.createElement('canvas');
    cv.width = 16; cv.height = 16;
    const ctx = cv.getContext('2d');
    const rows = [
      '................',
      '....kk....kk....',
      '...kMMk..kMMk...',
      '...kMMMMMMMMk...',
      '..kMMkMMMMkMMk..',
      '..kMMMMMMMMMMk..',
      '..kMMMAAMMMAAk..',
      '...kMMMMMMMMk...',
      '...kMMAAAAmmk...',
      '....kMMMMMMk....',
      '....kMM..MMk....',
      '....kk....kk....',
      '................',
      '................',
      '................',
      '................'
    ];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const ch = rows[y][x];
        if (ch === 'k') ctx.fillStyle = '#18181b';
        else if (ch === 'M' || ch === 'm') ctx.fillStyle = mainHex;
        else if (ch === 'A') ctx.fillStyle = accentHex;
        else continue;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const tex = (window.Engine4 ? Engine4.canvasToDataTex(cv, { releaseCanvas: true }) : new THREE.CanvasTexture(cv));
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  function ensureWorldVisuals() {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || typeof makeBillboard !== 'function') return;
    const c = ensureCottage();

    // Companion pet sprite following Rowan
    if (c.activePet && !petSprite) {
      const pDef = PETS_DB.find(p => p.id === c.activePet) || PETS_DB[0];
      petSprite = makeBillboard(makePetTexture(pDef.color, '#fef3c7'), 1.05, 1.05, 0.32);
      scene.add(petSprite.group);
    }
    if (petSprite) {
      petSprite.group.visible = !!c.activePet;
    }

    // Mount ring glow under Rowan when mounted
    if (!mountAura) {
      mountAura = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 1.05, 20),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
      );
      mountAura.rotation.x = -Math.PI / 2;
      mountAura.visible = false;
      scene.add(mountAura);
    }
  }

  function toggleMount() {
    const c = ensureCottage();
    if (!c.activeMount) {
      showToast('Unlock a Mount in the Cottage & Mounts menu first!', '#fde68a');
      openModal('cottage-modal');
      return;
    }
    c.riding = !c.riding;
    const m = MOUNTS_DB.find(x => x.id === c.activeMount);
    state.walkSpeed = c.riding && m ? (10 + m.speedBonus) : 10;
    Sound.click();
    showToast(c.riding ? `Mounted ${m.name}! (+Speed)` : 'Dismounted.', '#bae6fd');
    const btn = document.getElementById('btn-mount-toggle');
    if (btn) btn.classList.toggle('ro-btn-gold', c.riding);
    saveGame();
  }

  function buyFurniture(id) {
    const c = ensureCottage();
    const f = FURNITURE_DB.find(x => x.id === id);
    if (!f) return;
    if (!c.ownedFurniture.includes(id)) {
      if (state.coins < f.cost) { showToast(`Need ${f.cost}Z for ${f.name}!`, '#fda4af'); return; }
      state.coins -= f.cost;
      c.ownedFurniture.push(id);
      c.placedFurniture.push(id);
      Sound.levelUp();
      showToast(`Placed ${f.name} in your Cottage!`, '#fde68a');
    } else {
      const idx = c.placedFurniture.indexOf(id);
      if (idx === -1) c.placedFurniture.push(id);
      else c.placedFurniture.splice(idx, 1);
      Sound.click();
    }
    recalcStats(); updateHUD(); saveGame(); renderModal();
  }

  function buyOrEquipMount(id) {
    const c = ensureCottage();
    const m = MOUNTS_DB.find(x => x.id === id);
    if (!m) return;
    if (!c.ownedMounts.includes(id)) {
      if (state.coins < m.cost || state.shards < m.shards) {
        showToast(`Need ${m.cost}Z ${m.shards ? `+ ${m.shards}◆` : ''} for ${m.name}!`, '#fda4af');
        return;
      }
      state.coins -= m.cost; state.shards -= m.shards;
      c.ownedMounts.push(id);
      Sound.levelUp();
      showToast(`Bonded with mount: ${m.name}!`, '#fde68a');
    }
    c.activeMount = id;
    c.riding = true;
    state.walkSpeed = 10 + m.speedBonus;
    updateHUD(); saveGame(); renderModal();
  }

  function buyOrEquipPet(id) {
    const c = ensureCottage();
    const p = PETS_DB.find(x => x.id === id);
    if (!p) return;
    if (!c.ownedPets.includes(id)) {
      if (state.coins < p.cost) { showToast(`Need ${p.cost}Z to adopt ${p.name}!`, '#fda4af'); return; }
      state.coins -= p.cost;
      c.ownedPets.push(id);
      Sound.levelUp();
      showToast(`Adopted companion pet ${p.name}!`, '#6ee7b7');
    }
    c.activePet = (c.activePet === id) ? null : id;
    if (petSprite) { if (typeof disposeObject3D === 'function') { disposeObject3D(petSprite.group, true); disposeObject3D(petSprite.shadow); } else { scene.remove(petSprite.group); if (petSprite.shadow) scene.remove(petSprite.shadow); } petSprite = null; }
    updateHUD(); saveGame(); renderModal();
  }

  function drawCottageFloorplan() {
    const cv = document.getElementById('cottage-floor-canvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const c = ensureCottage();
    ctx.clearRect(0, 0, cv.width, cv.height);

    // Warm timber cabin floor planks
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#4f311e';
    ctx.lineWidth = 1;
    for (let y = 0; y < cv.height; y += 12) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cv.width, y); ctx.stroke();
    }
    // Cabin walls
    ctx.strokeStyle = '#e5be67';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, cv.width - 4, cv.height - 4);

    // Draw placed furniture
    c.placedFurniture.forEach(fid => {
      const f = FURNITURE_DB.find(x => x.id === fid);
      if (!f) return;
      const fx = (f.x / 120) * cv.width;
      const fy = (f.y / 100) * cv.height;
      const fw = (f.w / 120) * cv.width;
      const fh = (f.h / 100) * cv.height;
      ctx.fillStyle = f.col;
      ctx.fillRect(fx, fy, fw, fh);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1;
      ctx.strokeRect(fx, fy, fw, fh);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px Inter, sans-serif';
      ctx.fillText(f.name.split(' ')[0], fx + 3, fy + fh / 2 + 3);
    });

    // Draw Rowan & Spouse indicator inside cottage
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(cv.width * 0.5, cv.height * 0.52, 5, 0, Math.PI * 2); ctx.fill();
  }

  function tick(dt, now) {
    ensureWorldVisuals();
    const c = ensureCottage();
    if (typeof p1 === 'undefined') return;

    // Update mount aura ring
    if (mountAura) {
      mountAura.visible = !!(c.riding && c.activeMount);
      if (mountAura.visible) {
        const m = MOUNTS_DB.find(x => x.id === c.activeMount);
        if (m) mountAura.material.color.set(m.color);
        mountAura.position.set(p1.pos.x, p1.pos.y + 0.08, p1.pos.z);
        mountAura.rotation.z = now * 2.5;
      }
    }

    // Companion pet follows Rowan smoothly + active pet perks
    if (petSprite && c.activePet) {
      const tx = p1.pos.x - 1.5;
      const tz = p1.pos.z + 1.4;
      petSprite.group.position.x += (tx - petSprite.group.position.x) * Math.min(1, dt * 4.5);
      petSprite.group.position.z += (tz - petSprite.group.position.z) * Math.min(1, dt * 4.5);
      petSprite.group.position.y = p1.pos.y + Math.abs(Math.sin(now * 6)) * 0.16;
      petSprite.shadow.position.set(petSprite.group.position.x, p1.pos.y + 0.05, petSprite.group.position.z);
      if (typeof camera !== 'undefined') petSprite.plane.quaternion.copy(camera.quaternion);

      if (c.activePet === 'pippin') {
        p1.mp = Math.min(p1.maxMp, p1.mp + dt * 3);
        p2.mp = Math.min(p2.maxMp, p2.mp + dt * 3);
      } else if (c.activePet === 'mochi' && typeof lootDrops !== 'undefined') {
        lootDrops.forEach(ld => {
          if (ld && ld.mesh && ld.mesh.position.distanceTo(p1.pos) < 8.5) {
            ld.mesh.position.lerp(p1.pos, dt * 4.5);
          }
        });
      }
    }
  }

  function renderModal() {
    const c = ensureCottage();
    document.querySelectorAll('.cot-tab-btn').forEach(btn => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle('ro-btn-gold', on);
      btn.classList.toggle('ro-btn', !on);
    });

    const body = document.getElementById('cottage-modal-body');
    if (!body) return;

    if (activeTab === 'cottage') {
      const spouseName = (window.SkybloomRomance && SkybloomRomance.getSpouseName()) || 'Lyra & Rowan';
      body.innerHTML = `
        <div class="mb-2 flex items-center justify-between text-[10px] bg-slate-950/75 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
          <span class="text-amber-200 font-bold">🏠 Home of ${spouseName}</span>
          <span class="text-emerald-300 font-semibold">${c.placedFurniture.length}/${FURNITURE_DB.length} Furnished</span>
        </div>
        <canvas id="cottage-floor-canvas" width="320" height="120" class="w-full rounded-lg border border-amber-400/40 mb-2.5"></canvas>
        <div class="space-y-1.5">
          ${FURNITURE_DB.map(f => {
            const owned = c.ownedFurniture.includes(f.id);
            const placed = c.placedFurniture.includes(f.id);
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${placed ? 'border-emerald-400/50' : 'border-white/15'} rounded-lg px-2.5 py-1.5 text-[10px]">
              <div>
                <div class="font-bold text-amber-100">${f.name}</div>
                <div class="text-[9px] text-emerald-300/90">${f.perk}</div>
              </div>
              <button type="button" onclick="SkybloomCottage.buyFurniture('${f.id}')" class="px-2.5 py-1 ${placed ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">
                ${owned ? (placed ? 'Placed ✓' : 'Place') : `Buy ${f.cost}Z`}
              </button>
            </div>`;
          }).join('')}
        </div>
      `;
      setTimeout(drawCottageFloorplan, 10);
    } else if (activeTab === 'mounts') {
      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Bond with Swift Mounts to traverse all 10 floating islands at high speed. Tap the HUD Mount toggle anytime!</p>
        <div class="space-y-2">
          ${MOUNTS_DB.map(m => {
            const owned = c.ownedMounts.includes(m.id);
            const active = c.activeMount === m.id;
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${active ? 'border-amber-400/70' : 'border-white/15'} rounded-lg px-3 py-2 text-[10px]">
              <div>
                <div class="font-bold text-amber-200">${m.name}</div>
                <div class="text-[9px] text-cyan-300">${m.desc}</div>
              </div>
              <button type="button" onclick="SkybloomCottage.buyOrEquipMount('${m.id}')" class="px-3 py-1.5 ${active ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-rpg font-bold">
                ${owned ? (active ? 'Active ✓' : 'Ride') : `${m.cost}Z${m.shards ? ` · ${m.shards}◆` : ''}`}
              </button>
            </div>`;
          }).join('')}
        </div>
      `;
    } else {
      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Adopt loyal companion pets that physically follow your party across the archipelago with passive bonuses!</p>
        <div class="space-y-2">
          ${PETS_DB.map(p => {
            const owned = c.ownedPets.includes(p.id);
            const active = c.activePet === p.id;
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${active ? 'border-emerald-400/70' : 'border-white/15'} rounded-lg px-3 py-2 text-[10px]">
              <div>
                <div class="font-bold text-emerald-200">${p.name}</div>
                <div class="text-[9px] text-slate-300">${p.desc}</div>
              </div>
              <button type="button" onclick="SkybloomCottage.buyOrEquipPet('${p.id}')" class="px-3 py-1.5 ${active ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-rpg font-bold">
                ${owned ? (active ? 'Following ✓' : 'Bring') : `Adopt ${p.cost}Z`}
              </button>
            </div>`;
          }).join('')}
        </div>
      `;
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.cot-tab-btn');
    if (tabBtn) { activeTab = tabBtn.dataset.tab; Sound.click(); renderModal(); }
  });

  window.SkybloomCottage = {
    ensureCottage,
    toggleMount,
    buyFurniture,
    buyOrEquipMount,
    buyOrEquipPet,
    tick,
    renderModal
  };
})();

;

/* ====== MODULE: js/villagers-romance.js ====== */
// Skybloom Chronicles — 4 New Adult NPCs, Physical 3D Homes, Mature Backstories, Branching Heart Events & Romance
(() => {
  const ADULT_NPCS = [
    {
      id: 'willow', name: 'Herbalist Willow', homeName: "Willow's Apothecary Cabin", island: 'Willow Woods',
      pos: { x: -41.5, y: 0.0, z: 49.5 }, roofCol: 0x0f766e, wallCol: 0x57534e, hair: '#047857', robe: '#115e59',
      bio: 'A former royal alchemist who walked away after her tonics were weaponized during the Shattering. She brews remedies in quiet exile, carrying the weight of the lives she could not save.',
      events: [
        { hearts: 2, title: 'Bitter Roots',
          prompt: 'Midnight rain taps against the apothecary glass. Willow sets down two steaming mugs, her hands stained with nightshade ink. "People think I live out here for peace. Truth is, I came here so nobody else would die from my formulas."',
          choices: [
            { label: '"Your remedies saved Sanctuary. Don\'t erase the good you\'ve done."', rp: 45, reply: 'Willow looks up, startled by your quiet certainty, and lets out a breath she seems to have held for years. "Maybe... stay for one more cup?"' },
            { label: '"Let me carry some of that burden with you tonight."', rp: 55, reply: 'Her fingers brush yours across the oak table. "I forgot what it felt like not to face the dark alone."' }
          ]
        },
        { hearts: 5, title: 'The Burned Ledger',
          prompt: 'By the glowing willow hearth, Willow holds her old royal ledger over the embers. "If I burn this, I close the door on who I was before the sky broke."',
          choices: [
            { label: '"Burn it. Tomorrow belongs to what we build here."', rp: 65, reply: 'The pages curl into emerald sparks. Willow leans her shoulder against yours, watching the smoke drift toward the stars.' },
            { label: '"Keep one page—to remind yourself how far you\'ve climbed."', rp: 60, reply: 'She tucks a single sketch of a skybloom into her pocket and smiles warmly. "You always see the steady ground."' }
          ]
        },
        { hearts: 8, title: 'Lanterns Over the Marsh',
          prompt: 'Willow pours two glasses of Starflower Wine on her cabin porch as fireflies rise above the willow canopy. "I spent five years keeping everyone at arm\'s length. You ruined that completely."',
          choices: [
            { label: 'Pull her close and watch the lanterns drift together', rp: 80, reply: 'She laughs softly against your chest, clinking her glass to yours. "Here\'s to ruining bad habits."' },
            { label: '"I\'m not going anywhere, Willow."', rp: 75, reply: 'Her eyes shine in the lantern glow. "Good. Because I\'ve already cleared a shelf for you inside."' }
          ]
        }
      ]
    },
    {
      id: 'marcus', name: 'Innkeeper Marcus', homeName: 'The Gilded Lantern Tavern', island: 'Sunmeadow Overlook',
      pos: { x: 8.5, y: -0.4, z: 41.5 }, roofCol: 0x9a3412, wallCol: 0x78350f, hair: '#92400e', robe: '#7c2d12',
      bio: 'A retired Skyguard veteran who traded his halberd for a tavern hearth after losing his first love in the Shattering. Behind dry humor and late-night pours, he is learning how to open his heart again.',
      events: [
        { hearts: 2, title: 'Last Call at Sunmeadow',
          prompt: 'After the tavern empties, Marcus slides a warm mug of spiced cider across the scarred bar. "Ten years of pouring drinks for heroes, and you\'re the first one who ever asks how the barkeep is holding up."',
          choices: [
            { label: '"Pour yourself one too. Tonight you\'re off duty."', rp: 50, reply: 'Marcus grins—a real, unguarded smile—and clinks his mug against yours. "Fair deal, friend."' },
            { label: '"Tell me about the nights you miss most."', rp: 55, reply: 'He leans on his elbows, his voice dropping low as the fire crackles. For an hour, the tavern feels like the warmest place in the sky.' }
          ]
        },
        { hearts: 5, title: 'Old Scars, New Timber',
          prompt: 'Behind the tavern, Marcus stands over an overgrown flowerbed. "Used to think moving on meant forgetting. Watching you rebuild these islands... made me realize it just means planting again."',
          choices: [
            { label: 'Kneel beside him and plant fresh Starflowers together', rp: 65, reply: 'Dirt on both your hands, he catches your eye and chuckles softly. "You\'ve got a dangerous way of making a man hopeful again."' },
            { label: '"She\'d be proud of the life you\'re building here."', rp: 60, reply: 'Marcus exhales slowly, gripping your shoulder with genuine warmth. "Thank you. I needed to hear that."' }
          ]
        },
        { hearts: 8, title: 'Firelight & Honesty',
          prompt: 'The tavern shutters are latched against the night wind. Marcus sets two glasses of aged wine by the hearth. "I\'m done hiding behind the bar counter. If you\'re willing to take a chance on a stubborn veteran, I\'m all in."',
          choices: [
            { label: 'Take his hand by the fireplace', rp: 80, reply: 'His calloused hand closes firmly around yours. "No more half-measures. Just us and whatever tomorrow brings."' },
            { label: 'Raise a toast to a second chapter together', rp: 75, reply: 'He smiles warmly, brushing a stray lock from your face. "Best toast I\'ve ever poured."' }
          ]
        }
      ]
    },
    {
      id: 'torin', name: 'Artificer Torin', homeName: 'Frostpeak Workshop', island: 'Frostpeak Glacier',
      pos: { x: -41.5, y: 1.3, z: -41.0 }, roofCol: 0x0369a1, wallCol: 0x475569, hair: '#cbd5e1', robe: '#1e3a8a',
      bio: 'Elder Bram\'s estranged younger brother and a relentless bridge engineer. Twelve years of pride kept them apart after the Shattering, leaving Torin buried in blueprints atop the frozen glacier.',
      events: [
        { hearts: 2, title: 'Cracked Blueprints',
          prompt: 'Torin rubs his eyes over frost-rimmed schematics. "Bram thinks I ran up here to sulk. I came up here because if the bridges fail again, the whole archipelago starves."',
          choices: [
            { label: '"He still talks about your craftsmanship, you know."', rp: 55, reply: 'Torin freezes, pencil hovering above the parchment. "...He does? Stubborn old forge-hound."' },
            { label: '"Take a break before you collapse. Let\'s share a meal."', rp: 45, reply: 'He reluctantly sets down his compass and laughs. "Fine. You\'re almost as bossy as my brother."' }
          ]
        },
        { hearts: 5, title: 'Two Forges, One Name',
          prompt: 'At the edge of the ice cliff, Torin holds an unsealed letter addressed to Elder Bram. "Twelve years is a long time to hold a grudge. What if he won\'t even read it?"',
          choices: [
            { label: '"Send it. Life up here is too short for proud silences."', rp: 70, reply: 'Torin seals the wax with a steady hand. "You\'ve got nerve—and you\'re right. Come back with me to Sanctuary soon."' },
            { label: '"Let\'s deliver it to him together over drinks."', rp: 65, reply: 'A rare, relieved grin breaks across his face. "Deal. If he swings a hammer at me, you\'re dodging first."' }
          ]
        },
        { hearts: 8, title: 'Aurora Above the Anvil',
          prompt: 'Green aurora ribbons shimmer across the glacier glass. Torin wraps his heavy coat around your shoulders. "I built my whole life out of iron and stone because they don\'t walk away. Turns out, neither do you."',
          choices: [
            { label: 'Lean in under the shared coat and watch the aurora', rp: 80, reply: 'He pulls you closer against the chill, his voice steady and warm. "Forget blueprints—this is the best thing I\'ve ever found."' },
            { label: '"We make a pretty unstoppable team, Torin."', rp: 75, reply: 'He laughs softly, resting his forehead lightly against yours. "The best in the sky."' }
          ]
        }
      ]
    },
    {
      id: 'nadia', name: 'Astronomer Nadia', homeName: 'Starlight Observatory', island: 'Whispering Watchtower',
      pos: { x: 48.5, y: 1.1, z: -44.5 }, roofCol: 0x6d28d9, wallCol: 0x334155, hair: '#a78bfa', robe: '#4c1d95',
      bio: 'A razor-sharp celestial scholar racing to map the fractured sky before the next eclipse. Years of sleepless ambition left her burned out—until your late-night visits gave her a reason to look down from the stars.',
      events: [
        { hearts: 2, title: 'Sleepless Constellations',
          prompt: 'Charts spill across the observatory floor. Nadia yawns, clutching cold tea. "Every council member called my eclipse math reckless. Tell me honestly—am I chasing ghosts?"',
          choices: [
            { label: '"You\'re the sharpest mind in the archipelago. Just don\'t burn yourself out."', rp: 55, reply: 'Nadia blinks, her sharp posture softening. "Careful... sincerity like that might actually get you invited back."' },
            { label: '"Show me the chart. Two pairs of eyes beat one."', rp: 50, reply: 'She clears a chair beside hers with a quick smile. "Finally, someone who speaks my language."' }
          ]
        },
        { hearts: 5, title: 'The Eclipse Gamble',
          prompt: 'On the watchtower balcony at dusk, Nadia closes her notebook. "For the first time in years, I\'m not terrified of being wrong. I\'m more afraid of missing real life while staring through a lens."',
          choices: [
            { label: '"Then put the lens down tonight and stay here with me."', rp: 70, reply: 'She sets the brass scope aside and laces her fingers through yours. "Best decision I\'ve made all season."' },
            { label: '"We can map the sky and still live in it."', rp: 60, reply: 'Nadia laughs warmly, tilting her head toward you. "Spoken like someone who knows how to balance two worlds."' }
          ]
        },
        { hearts: 8, title: 'Beneath the Falling Stars',
          prompt: 'A meteor shower streaks across the velvet night. Nadia turns away from the telescope to face you directly. "I\'ve charted a thousand orbits, and somehow you\'re the only gravity I can\'t escape."',
          choices: [
            { label: 'Share a quiet kiss beneath the meteor shower', rp: 85, reply: 'Nadia smiles softly, her hand resting on your cheek. "Definitely better than any constellation."' },
            { label: '"Then stop fighting the orbit, Nadia."', rp: 75, reply: 'She laughs, stepping right into your arms as starlight washes over the dome. "Consider me officially captured."' }
          ]
        }
      ]
    },
    {
      id: 'anya', name: 'Velvet Dancer Anya', homeName: 'The Crimson Parlor', island: 'Emberwood Frontier',
      pos: { x: 41.5, y: 0.4, z: 4.5 }, roofCol: 0x9f1239, wallCol: 0x4c0519, hair: '#1e1b4b', robe: '#e11d48',
      bio: 'A fearless, proudly sexual former sky-port performer with an unmistakable exhibitionist streak—she thrives on public thrills, daring silk outfits, getting caught red-handed by patrols, and making the whole town blush while never hiding what she wants.',
      events: [
        { hearts: 2, title: 'Velvet & Firelight',
          prompt: 'Anya slides effortlessly into your tavern booth, swirling a glass of crimson wine with a wicked grin. "You\'ve been swinging that blade all day, darling. Tell me—are you always this serious, or do you know how to misbehave after dark?"',
          choices: [
            { label: '"Pour another glass and find out, Anya."', rp: 55, reply: 'She laughs—low, bold, and thrilled—tracing a fingertip along the rim of your glass. "Now that\'s the spark I was hoping for. Don\'t keep me waiting."' },
            { label: '"You certainly don\'t waste time with small talk."', rp: 45, reply: '"Life\'s far too short for polite lies, sweetheart. If I want someone\'s attention, I take it."' }
          ]
        },
        { hearts: 5, title: 'Behind the Crimson Curtain',
          prompt: 'Candles flicker across velvet drapes inside her Emberwood parlor. Anya leans against the doorframe, silk shawl slipping off one shoulder. "Half the archipelago whispers about how freely I love. Let them talk—I\'d rather burn bright and enjoy every touch than fade away pretending to be modest."',
          choices: [
            { label: '"Never change for them. Your honesty is intoxicating."', rp: 70, reply: 'Anya steps right into your space, her smirk melting into genuine heat. "Careful, love—keep talking like that and I won\'t let you leave before sunrise."' },
            { label: '"Then lock the door and forget the rest of the world tonight."', rp: 75, reply: 'With a delighted laugh, she flips the brass latch and pulls you by the collar toward the candlelight. "My favorite kind of bold."' }
          ]
        },
        { hearts: 8, title: 'No Regrets Until Dawn',
          prompt: 'Emberwood\'s lantern glow spills across the balcony as Anya pulls you close, her breath warm against your ear. "I\'ve had plenty of flings across ten islands, darling—and I regret none of them. But you? You\'re the only one who makes me want to stay tangled up until morning... and come back for more tomorrow."',
          choices: [
            { label: 'Pull her into a deep, unhurried kiss and carry her inside', rp: 90, reply: 'She gasps softly against your lips, wrapping her arms around your neck with a fierce, radiant smile as the parlor curtains fall closed until dawn.' },
            { label: '"Then let\'s make tonight one neither of us forgets."', rp: 85, reply: 'Anya grins wickedly, lacing her fingers tight with yours as she leads you through the candlelit archway. "Challenge accepted, darling."' }
          ]
        }
      ]
    }
  ];

  // Classic 4 NPCs also integrated into Relationship & Romance panel
  const CORE_NPCS = [
    { id: 'bram',   name: 'Elder Bram',     homeName: 'Sanctuary Forge',    island: 'Sanctuary Isle',   bio: 'Master blacksmith who held Sanctuary together after the Shattering, quietly grieving his twelve-year estrangement from his brother Torin.' },
    { id: 'mira',   name: 'Merchant Mira',  homeName: 'Sky-Caravan Plaza',  island: 'Sanctuary Isle',   bio: 'Savvy sky-trader who rebuilt inter-island commerce from scratch; values ambition, honesty, and a good glass of Starflower Wine.' },
    { id: 'gareth', name: 'Captain Gareth', homeName: 'Sunmeadow Outpost',  island: 'Sunmeadow Overlook', bio: 'Disciplined Skyguard commander who carries the duty of protecting every settler, secretly longing for quiet mornings away from the blade.' },
    { id: 'selene', name: 'Seer Selene',    homeName: 'Aether Shrine',      island: 'Aether Shrine',    bio: 'Keeper of the Shrine\'s ancient memories; serene on the surface, yet deeply moved by mortal warmth and companionship.' }
  ];

  const ALL_ROSTER = [...ADULT_NPCS, ...CORE_NPCS];
  const worldNpcSprites = [];
  let homesBuilt = false;

  function ensureRomance() {
    if (!state.romance) {
      state.romance = {
        rp: { willow: 20, marcus: 20, torin: 10, nadia: 15, anya: 30, bram: 35, mira: 40, gareth: 25, selene: 25 },
        status: {},       // 'dating' | 'spouse'
        seenEvents: {},   // 'willow_2': true
        actionDay: {},    // 'willow_talk': day
        spouse: null
      };
    }
    return state.romance;
  }

  function getHearts(id) {
    const r = ensureRomance();
    const baseRp = r.rp[id] || 0;
    const lifeH = (state.life && state.life.hearts && state.life.hearts[id]) ? state.life.hearts[id] : 0;
    return Math.min(10, Math.max(lifeH, Math.floor(baseRp / 35)));
  }

  function addRP(id, pts) {
    const r = ensureRomance();
    const rugBonus = (state.cottage && state.cottage.placedFurniture && state.cottage.placedFurniture.includes('rug')) ? 1.15 : 1.0;
    let elixirMult = 1.0;
    if (state.v10 && state.v10.loveElixirActive) { elixirMult = 2.0; state.v10.loveElixirActive = false; }
    const gain = Math.round(pts * rugBonus * elixirMult);
    r.rp[id] = (r.rp[id] || 0) + gain;
    if (state.life && state.life.hearts) {
      state.life.hearts[id] = Math.max(state.life.hearts[id] || 0, getHearts(id));
    }
    return gain;
  }

  function makeNpcTex(hair, robe) {
    const cv = document.createElement('canvas');
    cv.width = 16; cv.height = 16;
    const ctx = cv.getContext('2d');
    const rows = [
      '....kkkkkk......',
      '...kHHHHHHk.....',
      '..kHHHHHHHHk....',
      '..kHHSSSSHHk....',
      '..kHSkSSkSHk....',
      '...kSSSSSSk.....',
      '....kRRRRk......',
      '...kRRRRRRk.....',
      '..kRGRRRRGRk....',
      '..kRRRRRRRRk....',
      '...kRRRRRRk.....',
      '...kRR..RRk.....',
      '...kDD..DDk.....',
      '................',
      '................',
      '................'
    ];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const ch = rows[y][x];
        if (ch === 'k') ctx.fillStyle = '#18181b';
        else if (ch === 'H') ctx.fillStyle = hair;
        else if (ch === 'S') ctx.fillStyle = '#f5d0b5';
        else if (ch === 'R') ctx.fillStyle = robe;
        else if (ch === 'G') ctx.fillStyle = '#e5be67';
        else if (ch === 'D') ctx.fillStyle = '#3f2e21';
        else continue;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const tex = (window.Engine4 ? Engine4.canvasToDataTex(cv, { releaseCanvas: true }) : new THREE.CanvasTexture(cv));
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  function buildNpcHomesAndSprites() {
    if (homesBuilt || typeof THREE === 'undefined' || typeof scene === 'undefined' || typeof makeBillboard !== 'function') return;
    homesBuilt = true;

    ADULT_NPCS.forEach(npc => {
      // 1. Cozy 3D NPC Home / Cabin / Tavern / Observatory
      const home = new THREE.Group();
      const walls = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 2.7, 3.8),
        new THREE.MeshStandardMaterial({ color: npc.wallCol, roughness: 0.88 })
      );
      walls.position.y = 1.35;
      walls.castShadow = true; walls.receiveShadow = true;

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(3.55, 1.95, 4),
        new THREE.MeshStandardMaterial({ color: npc.roofCol, roughness: 0.78 })
      );
      roof.position.y = 3.65;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;

      const winGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.0, 0.9),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      winGlow.position.set(1.1, 1.45, 1.92);

      const door = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.65, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 })
      );
      door.position.set(-0.6, 0.82, 1.91);

      home.add(walls, roof, winGlow, door);
      home.position.set(npc.pos.x, npc.pos.y, npc.pos.z - 2.8);
      scene.add(home);

      // 2. Pixel-art NPC standing outside their home
      const b = makeBillboard(makeNpcTex(npc.hair, npc.robe), 1.85, 1.85, 0.5);
      b.group.position.set(npc.pos.x, npc.pos.y, npc.pos.z);
      b.shadow.position.set(npc.pos.x, npc.pos.y + 0.05, npc.pos.z);
      scene.add(b.group);
      worldNpcSprites.push({ npc, sprite: b });
    });
  }

  let selectedId = 'willow';
  let activeEvent = null;

  function doAction(id, kind) {
    const r = ensureRomance();
    const npc = ALL_ROSTER.find(x => x.id === id);
    if (!npc) return;
    const dayKey = `${id}_${kind}`;
    if (r.actionDay[dayKey] === state.day && kind !== 'bouquet' && kind !== 'vow') {
      showToast(`Already shared ${kind} with ${npc.name} today — visit again tomorrow!`, '#bae6fd');
      return;
    }

    if (kind === 'talk') {
      r.actionDay[dayKey] = state.day;
      const g = addRP(id, 22);
      Sound.click();
      showToast(`💬 Deep conversation with ${npc.name} (+${g} RP)`, '#fde68a');
    } else if (kind === 'wine') {
      const hasWine = state.life && state.life.artisan && state.life.artisan.wine > 0;
      if (hasWine) state.life.artisan.wine--;
      else if (state.coins >= 30) state.coins -= 30;
      else { showToast('Need 1 Starflower Wine or 30Z for Tavern Drinks!', '#fda4af'); return; }
      r.actionDay[dayKey] = state.day;
      const g = addRP(id, 42);
      Sound.levelUp();
      showToast(`🍷 Shared late-night drinks with ${npc.name}! (+${g} RP)`, '#f9a8d4');
    } else if (kind === 'date') {
      if (getHearts(id) < 4) { showToast(`Reach 4♥ with ${npc.name} to invite them stargazing!`, '#fda4af'); return; }
      r.actionDay[dayKey] = state.day;
      const g = addRP(id, 60);
      Sound.levelUp();
      showToast(`✨ Romantic stargazing date with ${npc.name}! (+${g} RP)`, '#e879f9');
    } else if (kind === 'bouquet') {
      if (getHearts(id) < 6) { showToast(`Reach 6♥ to offer an Aether Bouquet!`, '#fda4af'); return; }
      if (state.coins < 120) { showToast('Aether Bouquet costs 120Z!', '#fda4af'); return; }
      state.coins -= 120;
      r.status[id] = 'dating';
      addRP(id, 50);
      Sound.levelUp();
      showToast(`💐 You and ${npc.name} are now officially Dating!`, '#f472b6');
    } else if (kind === 'vow') {
      if (getHearts(id) < 10) { showToast(`Reach 10♥ to propose with a Skybloom Vow Ring!`, '#fda4af'); return; }
      if (state.coins < 300 || state.shards < 2) { showToast('Skybloom Vow Ring costs 300Z + 2◆!', '#fda4af'); return; }
      state.coins -= 300; state.shards -= 2;
      r.status[id] = 'spouse';
      r.spouse = id;
      Sound.levelUp();
      showToast(`💍 Vow Ceremony Complete! ${npc.name} moved into your Sanctuary Cottage!`, '#fef08a');
    }
    updateHUD(); saveGame(); renderModal();
  }

  function startEvent(npcId, heartsReq) {
    const npc = ADULT_NPCS.find(x => x.id === npcId);
    if (!npc) return;
    const ev = npc.events.find(e => e.hearts === heartsReq);
    if (!ev) return;
    activeEvent = { npc, ev, replyText: null };
    renderModal();
  }

  function pickEventChoice(idx) {
    if (!activeEvent) return;
    const ch = activeEvent.ev.choices[idx];
    if (!ch) return;
    const r = ensureRomance();
    const evKey = `${activeEvent.npc.id}_${activeEvent.ev.hearts}`;
    if (!r.seenEvents[evKey]) {
      r.seenEvents[evKey] = true;
      addRP(activeEvent.npc.id, ch.rp);
    }
    activeEvent.replyText = ch.reply;
    Sound.levelUp();
    saveGame();
    renderModal();
  }

  function closeEvent() {
    activeEvent = null;
    renderModal();
  }

  function renderModal() {
    const r = ensureRomance();
    const body = document.getElementById('relations-modal-body');
    if (!body) return;

    if (activeEvent) {
      const { npc, ev, replyText } = activeEvent;
      body.innerHTML = `
        <div class="bg-slate-950/90 border border-rose-400/55 rounded-xl p-3.5 text-left">
          <div class="text-[9px] uppercase tracking-widest text-rose-300 font-bold mb-0.5">${ev.hearts}♥ Heart Event · ${npc.name}</div>
          <div class="flex items-center gap-2.5 mb-2"><canvas id="event-portrait-canvas" width="56" height="56" class="rounded-lg shrink-0"></canvas><h3 class="font-rpg font-extrabold text-sm text-amber-200">${ev.title}</h3></div>
          <p class="text-[11px] text-slate-200 leading-relaxed mb-3">${replyText || ev.prompt}</p>
          ${replyText
            ? `<button type="button" onclick="SkybloomRomance.closeEvent()" class="w-full py-2 ro-btn-gold text-xs font-rpg font-extrabold">Continue</button>`
            : `<div class="flex flex-col gap-2">
                ${ev.choices.map((c, i) => `<button type="button" onclick="SkybloomRomance.pickEventChoice(${i})" class="w-full text-left px-3 py-2 ro-btn text-[10px] font-semibold text-amber-100 hover:brightness-115">${c.label}</button>`).join('')}
              </div>`
          }
        </div>
      `;
      setTimeout(() => { if (window.SkybloomTownDrama) SkybloomTownDrama.drawNpcPortrait('event-portrait-canvas', npc.id); }, 10);
      return;
    }

    const npc = ALL_ROSTER.find(x => x.id === selectedId) || ADULT_NPCS[0];
    const h = getHearts(npc.id);
    const rp = r.rp[npc.id] || 0;
    const st = r.status[npc.id] === 'spouse' ? '💍 Spouse' : r.status[npc.id] === 'dating' ? '💐 Dating' : (h >= 4 ? 'Confidant' : 'Acquaintance');
    const adultDef = ADULT_NPCS.find(x => x.id === npc.id);

    body.innerHTML = `
      <div class="flex gap-1 overflow-x-auto pb-2 mb-2">
        ${ALL_ROSTER.map(v => `
          <button type="button" onclick="SkybloomRomance.selectNpc('${v.id}')" class="shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold ${v.id === npc.id ? 'ro-btn-gold' : 'ro-btn'}">
            ${v.name.split(' ')[1] || v.name} <span class="text-rose-300">${getHearts(v.id)}♥</span>
          </button>
        `).join('')}
      </div>

      <div class="bg-slate-950/80 border border-amber-400/35 rounded-xl p-3 mb-2.5">
        <div class="flex items-center gap-2.5 mb-1.5">
          <canvas id="npc-portrait-canvas" width="56" height="56" class="rounded-lg shrink-0 shadow-md"></canvas>
          <div class="flex-1"><div class="flex items-center justify-between mb-0.5"><div class="font-rpg font-extrabold text-sm text-amber-200">${npc.name}</div>
          <div class="flex items-center gap-1"><button type="button" onclick="window.SkybloomV10 && SkybloomV10.warpToNpc('${npc.id}')" class="px-2 py-0.5 ro-btn text-[9px] font-bold text-cyan-200">📍 Visit</button><span class="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-[9px] font-bold text-rose-200">${st}</span></div>
        </div>
        <div class="text-[9px] text-cyan-300 mb-1">🏠 ${npc.homeName} · ${npc.island} · ${rp} RP · <span class="text-amber-300">Now: ${(window.SkybloomSchedules && SkybloomSchedules.getLocationLabel(npc.id)) || npc.homeName}</span></div>
        <div class="text-rose-400 text-xs mb-1.5">${'♥'.repeat(h)}<span class="text-slate-600">${'♥'.repeat(10 - h)}</span> (${h}/10)</div>
        </div></div>
        <p class="text-[10px] text-slate-300 leading-relaxed mb-2">${npc.bio}</p>

        <div class="grid grid-cols-3 gap-1.5 mb-2">
          <button type="button" onclick="SkybloomRomance.doAction('${npc.id}','talk')" class="py-1.5 ro-btn text-[9px] font-bold text-amber-100">💬 Deep Talk</button>
          <button type="button" onclick="SkybloomRomance.doAction('${npc.id}','wine')" class="py-1.5 ro-btn text-[9px] font-bold text-rose-200">🍷 Share Wine</button>
          <button type="button" onclick="SkybloomRomance.doAction('${npc.id}','date')" class="py-1.5 ro-btn text-[9px] font-bold text-purple-200">${npc.id === 'anya' ? '🔥 Midnight Date' : '✨ Stargaze'}</button>
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" onclick="SkybloomRomance.doAction('${npc.id}','bouquet')" class="py-1.5 ro-btn text-[9px] font-bold text-pink-300 border-pink-400/40">💐 Bouquet (6♥ · 120Z)</button>
          <button type="button" onclick="SkybloomRomance.doAction('${npc.id}','vow')" class="py-1.5 ro-btn-gold text-[9px] font-rpg font-extrabold">💍 Vow Ring (10♥)</button>
        </div>
        ${window.SkybloomTownDrama ? SkybloomTownDrama.getOpinionsHtml(npc.id) : ""}
      </div>

      ${adultDef ? `
        <div class="text-[10px] font-rpg font-bold text-rose-200 mb-1">Mature Heart Events &amp; Storylines</div>
        <div class="space-y-1.5">
          ${adultDef.events.map(ev => {
            const unlocked = h >= ev.hearts;
            const seen = !!r.seenEvents[`${npc.id}_${ev.hearts}`];
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${unlocked ? 'border-rose-400/50' : 'border-white/10 opacity-55'} rounded-lg px-2.5 py-1.5 text-[10px]">
              <div>
                <div class="font-bold text-amber-100">${ev.hearts}♥ · ${ev.title}</div>
                <div class="text-[9px] text-slate-400">${seen ? 'Completed (Replayable)' : (unlocked ? 'Ready to trigger!' : `Reach ${ev.hearts}♥ to unlock`)}</div>
              </div>
              <button type="button" ${unlocked ? `onclick="SkybloomRomance.startEvent('${npc.id}',${ev.hearts})"` : 'disabled'} class="px-2.5 py-1 ${unlocked ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">
                ${unlocked ? (seen ? 'Replay' : 'Play ♥') : 'Locked'}
              </button>
            </div>`;
          }).join('')}
        </div>
      ` : ''}
    `;
    setTimeout(() => { if (window.SkybloomTownDrama) SkybloomTownDrama.drawNpcPortrait('npc-portrait-canvas', npc.id); }, 10);
  }

  function tick(dt, now) {
    buildNpcHomesAndSprites();
    if (typeof camera === 'undefined') return;
    worldNpcSprites.forEach(item => {
      item.sprite.plane.quaternion.copy(camera.quaternion);
      item.sprite.group.position.y = item.npc.pos.y + Math.sin(now * 2.2 + item.npc.pos.x) * 0.05;
    });
  }

  function tryTalkNearby() {
    if (typeof p1 === 'undefined') return false;
    for (const item of worldNpcSprites) {
      if (Math.hypot(p1.pos.x - item.npc.pos.x, p1.pos.z - item.npc.pos.z) < 3.0) {
        selectedId = item.npc.id;
        openModal('relations-modal');
        return true;
      }
    }
    return false;
  }

  window.SkybloomRomance = {
    getWorldNpcs: () => worldNpcSprites,
    ensureRomance,
    selectNpc(id) { selectedId = id; Sound.click(); renderModal(); },
    doAction,
    startEvent,
    pickEventChoice,
    closeEvent,
    renderModal,
    tick,
    tryTalkNearby,
    getSpouseName() {
      const r = ensureRomance();
      if (!r.spouse) return null;
      const n = ALL_ROSTER.find(x => x.id === r.spouse);
      return n ? `Rowan & ${n.name.split(' ')[1] || n.name}` : null;
    }
  };
})();

;

/* ====== MODULE: js/schedules-hud.js ====== */
// Skybloom Chronicles — Daily NPC Schedules, Gilded Lantern Tavern Nights & Streamlined Android Menu Hub
(() => {
  let schedulePhase = 'morning'; // 'morning' | 'plaza' | 'tavern'
  let phaseTimer = 0;

  // Coordinates for Sanctuary Town Plaza afternoon hangout & Sunmeadow Tavern Nights
  const PLAZA_SPOTS = {
    willow: { x: -3.2, y: 0.4, z: -2.2 },
    torin:  { x: 3.4,  y: 0.4, z: -4.2 },
    anya:   { x: 1.2,  y: 0.4, z: -1.8 },
    nadia:  { x: -1.8, y: 0.4, z: -6.2 }
  };

  const TAVERN_SPOTS = {
    marcus: { x: 8.5,  y: -0.4, z: 41.5 },
    anya:   { x: 6.4,  y: -0.4, z: 42.6 },
    willow: { x: 10.6, y: -0.4, z: 42.4 },
    torin:  { x: 7.2,  y: -0.4, z: 44.2 },
    nadia:  { x: 10.0, y: -0.4, z: 44.0 }
  };

  function detectPhaseFromBadge() {
    const wb = document.getElementById('weather-badge');
    const txt = wb ? wb.textContent : '';
    if (txt.startsWith('Sunset') || txt.startsWith('Night')) return 'tavern';
    if (txt.startsWith('Day')) return 'plaza';
    return 'morning';
  }

  function getLocationLabel(npcId) {
    if (schedulePhase === 'tavern' && TAVERN_SPOTS[npcId]) return '🍷 Gilded Lantern Tavern';
    if (schedulePhase === 'plaza' && PLAZA_SPOTS[npcId]) return '☀ Sanctuary Plaza';
    return 'At Home';
  }

  function tick(dt) {
    phaseTimer += dt;
    if (phaseTimer < 1.2) return;
    phaseTimer = 0;

    const nextPhase = detectPhaseFromBadge();
    if (nextPhase !== schedulePhase) {
      schedulePhase = nextPhase;
      const pill = document.getElementById('tavern-night-pill');
      if (pill) {
        const isTavern = schedulePhase === 'tavern';
        pill.classList.toggle('hidden', !isTavern);
        pill.classList.toggle('flex', isTavern);
      }
      if (schedulePhase === 'tavern' && state.started && typeof showToast === 'function') {
        showToast('🍷 Tavern Night at Sunmeadow! Anya & the townsfolk are gathering at Marcus\'s.', '#fda4af');
      }
    }

    // Move NPCs smoothly to their scheduled hangout coordinates
    if (!window.SkybloomRomance || typeof SkybloomRomance.getWorldNpcs !== 'function') return;
    const list = SkybloomRomance.getWorldNpcs();
    list.forEach(item => {
      const id = item.npc.id;
      let target = item.npc.pos;
      if (schedulePhase === 'tavern' && TAVERN_SPOTS[id]) target = TAVERN_SPOTS[id];
      else if (schedulePhase === 'plaza' && PLAZA_SPOTS[id]) target = PLAZA_SPOTS[id];

      item.sprite.group.position.x = target.x;
      item.sprite.group.position.z = target.z;
      item.sprite.shadow.position.set(target.x, target.y + 0.05, target.z);
    });
  }

  function openHubMenu() {
    openModal('hub-menu-modal');
    if (window.SkybloomEngine && SkybloomEngine.refreshHubHeader) SkybloomEngine.refreshHubHeader();
  }

  function launchFromHub(modalId) {
    openModal(modalId);
  }

  window.SkybloomSchedules = {
    tick,
    getPhase: () => schedulePhase,
    getLocationLabel,
    openHubMenu,
    launchFromHub
  };
})();

;

/* ====== MODULE: js/town-drama-portraits.js ====== */
// Skybloom Chronicles — HD-2D Pixel Character Portraits, Inter-NPC Opinions, Saucy Town Drama, Expanded Town & RPG Titles
(() => {
  // === 1. Crisp 24x24 Procedural Pixel-Art Character Portraits for All 9 NPCs ===
  const PORTRAIT_SPECS = {
    anya:   { bg1: '#4c0519', bg2: '#881337', hair: '#1e1b4b', skin: '#f7d5bc', eyes: '#f43f5e', outfit: '#e11d48', accent: '#fde047', lips: '#be123c', style: 'sultry' },
    willow: { bg1: '#064e3b', bg2: '#115e59', hair: '#047857', skin: '#f5d0b5', eyes: '#34d399', outfit: '#0f766e', accent: '#a7f3d0', lips: '#fb7185', style: 'calm' },
    marcus: { bg1: '#451a03', bg2: '#7c2d12', hair: '#78350f', skin: '#e8ba98', eyes: '#f59e0b', outfit: '#9a3412', accent: '#fcd34d', lips: '#b45309', style: 'beard' },
    torin:  { bg1: '#0c4a6e', bg2: '#1e3a8a', hair: '#cbd5e1', skin: '#ecc2a3', eyes: '#38bdf8', outfit: '#1d4ed8', accent: '#7dd3fc', lips: '#94a3b8', style: 'goggles' },
    nadia:  { bg1: '#2e1065', bg2: '#4c1d95', hair: '#a78bfa', skin: '#f3d1bc', eyes: '#c084fc', outfit: '#5b21b6', accent: '#fde68a', lips: '#ec4899', style: 'glasses' },
    bram:   { bg1: '#292524', bg2: '#44403c', hair: '#d6d3d1', skin: '#e2b08e', eyes: '#fbbf24', outfit: '#78350f', accent: '#e5be67', lips: '#a8a29e', style: 'beard' },
    mira:   { bg1: '#713f12', bg2: '#854d0e', hair: '#b45309', skin: '#f6d4ba', eyes: '#10b981', outfit: '#d97706', accent: '#fef08a', lips: '#f43f5e', style: 'calm' },
    gareth: { bg1: '#1e293b', bg2: '#334155', hair: '#475569', skin: '#eabca0', eyes: '#60a5fa', outfit: '#1e40af', accent: '#e5be67', lips: '#94a3b8', style: 'helm' },
    selene: { bg1: '#164e63', bg2: '#312e81', hair: '#e0f2fe', skin: '#fae0ce', eyes: '#67e8f9', outfit: '#4338ca', accent: '#fde047', lips: '#f472b6', style: 'crown' }
  };

  function drawNpcPortrait(canvasId, npcId) {
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const s = PORTRAIT_SPECS[npcId] || PORTRAIT_SPECS.anya;
    const g = 24;
    const scale = cv.width / g;
    ctx.imageSmoothingEnabled = false;

    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(w * scale), Math.ceil(h * scale));
    };

    // Rich Octopath-style twilight gradient backdrop
    px(0, 0, g, g, s.bg1);
    px(0, 12, g, 12, s.bg2);
    px(2, 2, 2, 2, s.accent); px(20, 3, 1, 1, s.accent);

    // Back hair / silhouette
    px(6, 4, 12, 14, s.hair);
    if (s.style === 'sultry' || s.style === 'calm' || s.style === 'crown') {
      px(5, 7, 14, 13, s.hair);
    }

    // Shoulders & outfit (with Anya's daring low-cut crimson velvet neckline!)
    px(4, 17, 16, 7, s.outfit);
    px(6, 17, 12, 2, s.accent);
    if (s.style === 'sultry') {
      px(9, 17, 6, 4, s.skin);
      px(10, 21, 4, 2, s.skin);
      px(8, 17, 1, 4, s.accent);
      px(15, 17, 1, 4, s.accent);
    } else {
      px(10, 16, 4, 3, s.skin);
    }

    // Face & soft shading
    px(8, 7, 8, 9, s.skin);
    px(7, 9, 10, 6, s.skin);
    px(8, 14, 8, 2, s.skin);

    // Hair bangs
    px(7, 5, 10, 3, s.hair);
    px(7, 7, 2, 3, s.hair);
    px(15, 7, 2, 3, s.hair);

    // Expressive eyes
    px(9, 10, 2, 2, '#111827');
    px(13, 10, 2, 2, '#111827');
    px(9, 10, 1, 1, s.eyes);
    px(13, 10, 1, 1, s.eyes);

    // Cheek blush & lips / beard
    if (s.style === 'sultry') {
      px(8, 12, 1, 1, '#fb7185'); px(15, 12, 1, 1, '#fb7185');
      px(10, 13, 4, 1, s.lips);
      px(13, 12, 1, 1, s.lips); // cheeky smirk
    } else if (s.style === 'beard') {
      px(8, 13, 8, 4, s.hair);
      px(10, 13, 4, 1, s.lips);
    } else {
      px(10, 13, 4, 1, s.lips);
    }

    // Unique accessories (goggles, glasses, crown, helm)
    if (s.style === 'goggles') {
      px(8, 6, 3, 2, '#38bdf8'); px(13, 6, 3, 2, '#38bdf8'); px(11, 6, 2, 1, '#e5be67');
    } else if (s.style === 'glasses') {
      px(8, 10, 3, 2, 'rgba(255,255,255,0.35)'); px(13, 10, 3, 2, 'rgba(255,255,255,0.35)');
    } else if (s.style === 'crown') {
      px(8, 4, 8, 2, '#fde047'); px(11, 3, 2, 2, '#67e8f9');
    } else if (s.style === 'helm') {
      px(7, 4, 10, 3, '#64748b'); px(11, 4, 2, 3, '#e5be67');
    }

    // Crisp gold portrait frame
    ctx.strokeStyle = '#e5be67';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, cv.width - 2, cv.height - 2);
  }

  // === 2. Inter-NPC Opinions & Town Gossip Web ===
  const NPC_OPINIONS = {
    anya: [
      { about: 'Captain Gareth', line: '"Poor Gareth turns bright red every time he catches me sunbathing by the pier. One of these days I\'ll make him drop that rulebook."' },
      { about: 'Innkeeper Marcus', line: '"Marcus pours stiff drinks and never judges when I sneak out his balcony window at midnight."' },
      { about: 'Merchant Mira', line: '"Mira acts scandalized when I stroll through the plaza in silk, yet she always asks where I bought it."' }
    ],
    gareth: [
      { about: 'Velvet Dancer Anya', line: '"I have issued Anya four public-decency notices this week! She just winks, signs them with lipstick, and asks if I\'m patrolling her alley tonight..."' },
      { about: 'Elder Bram', line: '"Bram forged my first shield. Watching him and Torin refuse to speak breaks my heart."' }
    ],
    willow: [
      { about: 'Velvet Dancer Anya', line: '"Anya buys my rose-oil elixirs by the crate. Honestly? Her shameless confidence is half the reason this town still feels alive."' },
      { about: 'Astronomer Nadia', line: '"Nadia pretends she only watches stars through that telescope, but she definitely saw who left the tavern together last Friday."' }
    ],
    marcus: [
      { about: 'Velvet Dancer Anya', line: '"Whenever Anya dances on the tavern table, my cider sales triple—and half the Skyguard forgets their patrol shift."' },
      { about: 'Herbalist Willow', line: '"Willow thinks she\'s invisible in the corner booth, but I always save her favorite vintage."' }
    ],
    torin: [
      { about: 'Elder Bram', line: '"Twelve years and he still swings a hammer like a stubborn ox. ...Still, nobody tempers steel like him."' },
      { about: 'Astronomer Nadia', line: '"Nadia\'s eclipse calculations are brilliant, even if she yells at me when my anvil shakes her lens."' }
    ],
    nadia: [
      { about: 'Velvet Dancer Anya', line: '"I aimed my telescope at Emberwood to chart a comet and accidentally caught Anya putting on quite a show on her balcony. She waved straight at the lens!"' },
      { about: 'Artificer Torin', line: '"Torin acts grumpy, yet he secretly rebuilt my observatory tripod in the middle of a blizzard."' }
    ],
    bram: [
      { about: 'Artificer Torin', line: '"Hmph. My brother thinks fancy Frostpeak gears beat honest Sanctuary iron. Tell him to come drink with me if he\'s brave enough."' },
      { about: 'Velvet Dancer Anya', line: '"That Anya woman walked right past my forge wearing practically nothing but a scarf! Nearly dropped a red-hot claymore on my boot!"' }
    ],
    mira: [
      { about: 'Innkeeper Marcus', line: '"Marcus is stealing my evening customers with those Tavern Nights—so I\'m raising my wine wholesale prices by 5%."' },
      { about: 'Velvet Dancer Anya', line: '"Say what you will about Anya, she\'s fearless—and she keeps the gossip mill turning faster than my caravan."' }
    ],
    selene: [
      { about: 'Velvet Dancer Anya', line: '"The stars do not shame passion, traveler. Anya\'s wild spirit reminds this fractured sky what it means to feel truly alive."' },
      { about: 'Captain Gareth', line: '"Gareth guards everyone\'s peace except his own. He needs someone bold enough to melt his armor."' }
    ]
  };

  // === 3. Playable Saucy Town Drama Events (Multi-Character Choices!) ===
  const TOWN_DRAMAS = [
    {
      id: 'drama_pier', title: 'The Sanctuary Pier Scandal', cast: ['anya', 'gareth'],
      summary: 'Captain Gareth catches Anya sunbathing daringly in plain view at the pier—and she loves the audience.',
      prompt: 'A small crowd gathers at Sanctuary Pier as Captain Gareth frantically holds up his cloak to block the view. Anya lounges on the warm planks in nothing but a sheer silk wrap, grinning wickedly as she spots you. "Oh, good—another witness! Tell the Captain he\'s welcome to inspect me closer if he thinks I\'m breaking the law." Gareth turns scarlet. "Traveler! Back me up here!"',
      choices: [
        { label: 'Play along with Anya & tease Gareth ("Looks completely legal to me, Captain.")',
          effects: { anya: 55, gareth: -10, mira: 20 },
          outcome: 'Anya blows you a kiss, letting her silk wrap slip an inch lower just to watch Gareth sputter. "See? The hero approves!" The crowd laughs and Mira immediately starts selling front-row berry cider.' },
        { label: 'Offer Anya your coat dramatically—and whisper a daring midnight dare',
          effects: { anya: 65, gareth: 30 },
          outcome: 'Gareth sighs in huge relief as you drape your coat over her shoulders—completely missing Anya\'s thrilled shiver when you whisper that she owes you a private encore on the balcony tonight.' }
      ]
    },
    {
      id: 'drama_balcony', title: 'Caught Red-Handed on the Balcony', cast: ['anya', 'nadia'],
      summary: 'A bold moonlit tryst with Anya gets interrupted when Gareth\'s patrol—and Nadia\'s telescope—sweep past!',
      prompt: 'Moonlight spills across the open Sanctuary Plaza balcony. Anya pulls you tight against the stone railing, her breath hot and racing as boots crunch on the cobblestones right below. "Shhh—don\'t move," she whispers, eyes sparkling with pure exhibitionist thrill as Gareth\'s lantern beam grazes the railing and Nadia\'s observatory lens glints across the ridge. "They\'re ten feet away... doesn\'t it make your heart hammer?"',
      choices: [
        { label: 'Hold her right in the lantern glow and kiss her anyway—let them see',
          effects: { anya: 85, nadia: 20, gareth: 15 },
          outcome: 'Anya gasps with breathless delight as you kiss her boldly right in the warm moonlight. Down below, Gareth freezes mid-step and drops his clipboard, while Anya laughs softly against your lips: "Best rush in the entire archipelago."' },
        { label: 'Pull her playfully behind the velvet curtain just before the light hits',
          effects: { anya: 60, gareth: 25 },
          outcome: 'She giggles softly in the shadows, her fingers gripping your shirt as the patrol passes. "Spoilsport—though I suppose we have the curtain all to ourselves now."' }
      ]
    },
    {
      id: 'drama_forge', title: 'The Brothers\' Forge Feud', cast: ['bram', 'torin'],
      summary: 'Elder Bram and Artificer Torin finally collide in Sanctuary Plaza after 12 years of silence.',
      prompt: 'Sparks practically fly in Sanctuary Plaza as Elder Bram and Artificer Torin stand nose-to-nose while Mira takes side bets. "Your Frostpeak bridges are over-engineered toys!" Bram bellows. "And your Sanctuary iron is stuck in the past, old man!" Torin snaps back. Both turn to you at once.',
      choices: [
        { label: '"Combine Bram\'s steel with Torin\'s aether-gears—and buy each other a drink."',
          effects: { bram: 50, torin: 55, marcus: 25 },
          outcome: 'Both brothers glare for three tense seconds... then snort in unison. By sunset, Marcus serves them a shared pitcher at the Gilded Lantern, and you earn +120Z in Forge respect!' },
        { label: 'Side with Mira and turn it into a live forging exhibition for the whole town',
          effects: { mira: 45, bram: 35, torin: 35 },
          outcome: 'The friendly forge-off draws the entire town square! Both brothers grin through the sweat, and Mira slips you a 100Z cut of the crowd\'s wagers.' }
      ]
    },
    {
      id: 'drama_tavern', title: 'Confessions After Last Call', cast: ['marcus', 'willow'],
      summary: 'Spiced wine flows at the Gilded Lantern as Willow, Marcus, and Anya trade scandalous truths.',
      prompt: 'Past midnight at the Gilded Lantern, Marcus locks the front door and sets a bottle of Starflower Reserve on the table. Anya spins an empty goblet. "Truth or dare, darlings—no cowardly answers. Willow, tell us who you\'ve been sneaking love-tonics to, or Marcus has to confess what he keeps locked behind the bar!"',
      choices: [
        { label: 'Take Anya\'s daring truth-or-dare challenge yourself to raise the stakes',
          effects: { anya: 60, marcus: 40, willow: 40 },
          outcome: 'The table erupts in cheers and blushes as you lean into the banter. By 2 AM, everyone\'s walls are down and friendships across the tavern deepen dramatically.' },
        { label: 'Pour another round and toast to everyone\'s worst-kept secrets',
          effects: { marcus: 50, willow: 45, anya: 45 },
          outcome: 'Glasses clink under the warm amber lanterns. Willow actually laughs out loud, and Marcus declares drinks on the house for the rest of the week.' }
      ]
    }
  ];

  // === 4. RPG Titles & Passive Mastery Perks ===
  const TITLES_DB = [
    { id: 'pioneer',    name: 'Skybloom Pioneer',   reqTxt: 'Default Title',                  unlocked: () => true,                                                     perk: '+5% All Zeny Earned' },
    { id: 'scandalous', name: 'Scandalous Duo',     reqTxt: 'Play any Anya Heart or Drama Event', unlocked: () => !!(state.drama && (state.drama.seen.drama_pier || state.drama.seen.drama_balcony)), perk: '+25% Relationship RP Gain' },
    { id: 'heartbreak', name: 'Archipelago Darling',reqTxt: 'Reach 5♥ with any Villager',     unlocked: () => Object.values((state.romance && state.romance.rp) || {}).some(v => v >= 175), perk: '+10% Global Crit Chance' },
    { id: 'artisan',    name: 'Master Homesteader', reqTxt: 'Harvest 10 Crops',               unlocked: () => state.harvested >= 10,                                    perk: '+20% Crop & Artisan Value' },
    { id: 'conqueror',  name: 'Rift & Seraph Bane', reqTxt: 'Clear Rift Fl.3 or Boss IV',     unlocked: () => (state.bestRiftFloor || 0) >= 3 || !!state.boss4Defeated, perk: '+15% Rowan ATK & Lyra MATK' }
  ];

  function ensureDrama() {
    if (!state.drama) {
      state.drama = { seen: {}, activeTitle: 'pioneer' };
    }
    return state.drama;
  }

  // === 5. Physical 3D Town Expansion on Sanctuary Isle (Aether Fountain & Rumor Board) ===
  let townExpanded = false;
  let fountainPos = new THREE.Vector3(0, 0.4, -4.5);

  function buildExpandedTown3D() {
    if (townExpanded || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    townExpanded = true;

    // Glowing Aether Plaza Fountain in Sanctuary Square
    const fGrp = new THREE.Group();
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.95, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 })
    );
    basin.position.y = 0.28; basin.receiveShadow = true; basin.castShadow = true;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.2 })
    );
    water.position.y = 0.52;
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.38, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: 0xe5be67, metalness: 0.45, roughness: 0.35 })
    );
    spire.position.y = 0.95;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.0 })
    );
    orb.position.y = 1.9;
    fGrp.add(basin, water, spire, orb);
    fGrp.position.copy(fountainPos);
    scene.add(fGrp);

    // Town Lantern Archway leading from Cottage into Plaza
    [-2.4, 2.4].forEach(ax => {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 3.2, 0.26),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
      );
      post.position.set(ax, 1.9, 1.2);
      post.castShadow = true;
      scene.add(post);
    });
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 0.28, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 })
    );
    beam.position.set(0, 3.45, 1.2);
    scene.add(beam);
  }

  let activeDrama = null;
  let dramaOutcome = null;

  function openDramaModal() {
    activeDrama = null;
    dramaOutcome = null;
    openModal('drama-modal');
    renderDramaModal();
  }

  function playDrama(id) {
    activeDrama = TOWN_DRAMAS.find(d => d.id === id) || null;
    dramaOutcome = null;
    renderDramaModal();
  }

  function pickDramaChoice(idx) {
    if (!activeDrama) return;
    const ch = activeDrama.choices[idx];
    if (!ch) return;
    const d = ensureDrama();
    d.seen[activeDrama.id] = true;
    if (state.romance && state.romance.rp) {
      Object.entries(ch.effects).forEach(([npcId, delta]) => {
        state.romance.rp[npcId] = Math.max(0, (state.romance.rp[npcId] || 0) + delta);
      });
    }
    if (activeDrama.id === 'drama_forge') state.coins += 100;
    dramaOutcome = { text: ch.outcome, effects: ch.effects };
    Sound.levelUp();
    saveGame();
    updateHUD();
    renderDramaModal();
  }

  function equipTitle(id) {
    const t = TITLES_DB.find(x => x.id === id);
    if (!t || !t.unlocked()) return;
    ensureDrama().activeTitle = id;
    Sound.click();
    showToast(`Equipped Title: ${t.name} (${t.perk})`, '#fde68a');
    saveGame();
    renderDramaModal();
  }

  function renderDramaModal() {
    const body = document.getElementById('drama-modal-body');
    if (!body) return;
    const d = ensureDrama();

    if (activeDrama) {
      const [pA, pB] = activeDrama.cast;
      body.innerHTML = `
        <div class="bg-slate-950/90 border border-rose-400/55 rounded-xl p-3.5">
          <div class="flex items-center justify-center gap-4 mb-2.5">
            <canvas id="drama-port-a" width="64" height="64" class="rounded-lg shadow-lg"></canvas>
            <span class="font-rpg font-black text-amber-300 text-xs">VS / WITH</span>
            <canvas id="drama-port-b" width="64" height="64" class="rounded-lg shadow-lg"></canvas>
          </div>
          <h3 class="font-rpg font-extrabold text-sm text-amber-200 text-center mb-2">${activeDrama.title}</h3>
          <p class="text-[11px] text-slate-200 leading-relaxed mb-3">${dramaOutcome ? dramaOutcome.text : activeDrama.prompt}</p>
          ${dramaOutcome
            ? `<div class="text-[10px] text-emerald-300 font-bold mb-2.5 text-center">${Object.entries(dramaOutcome.effects).map(([k,v]) => `${k.toUpperCase()} ${v>=0?'+':''}${v} RP`).join(' · ')}</div>
               <button type="button" onclick="SkybloomTownDrama.openDramaModal()" class="w-full py-2 ro-btn-gold text-xs font-rpg font-extrabold">Back to Town Gossip</button>`
            : `<div class="flex flex-col gap-2">${activeDrama.choices.map((c, i) => `<button type="button" onclick="SkybloomTownDrama.pickDramaChoice(${i})" class="w-full text-left px-3 py-2 ro-btn text-[10px] font-semibold text-amber-100">${c.label}</button>`).join('')}</div>`
          }
        </div>
      `;
      setTimeout(() => {
        drawNpcPortrait('drama-port-a', pA);
        drawNpcPortrait('drama-port-b', pB);
      }, 10);
      return;
    }

    body.innerHTML = `
      <div class="text-[10px] font-rpg font-bold text-rose-200 mb-1.5">🔥 Saucy Town Drama &amp; Gossip Events</div>
      <div class="space-y-1.5 mb-3">
        ${TOWN_DRAMAS.map(ev => {
          const seen = !!d.seen[ev.id];
          return `<div class="flex items-center justify-between bg-slate-950/75 border ${seen ? 'border-emerald-400/45' : 'border-rose-400/45'} rounded-lg px-2.5 py-2 text-[10px]">
            <div class="pr-2">
              <div class="font-bold text-amber-100">${ev.title}</div>
              <div class="text-[9px] text-slate-300">${ev.summary}</div>
            </div>
            <button type="button" onclick="SkybloomTownDrama.playDrama('${ev.id}')" class="shrink-0 px-2.5 py-1.5 ${seen ? 'ro-btn' : 'ro-btn-gold'} text-[9px] font-rpg font-bold">${seen ? 'Replay' : 'Watch 🔥'}</button>
          </div>`;
        }).join('')}
      </div>

      <div class="text-[10px] font-rpg font-bold text-amber-200 mb-1.5">🏆 Equipped RPG Title &amp; Mastery Perks</div>
      <div class="space-y-1.5">
        ${TITLES_DB.map(t => {
          const ok = t.unlocked();
          const eq = d.activeTitle === t.id;
          return `<div class="flex items-center justify-between bg-slate-950/75 border ${eq ? 'border-amber-400/70' : 'border-white/15'} rounded-lg px-2.5 py-1.5 text-[10px] ${ok ? '' : 'opacity-50'}">
            <div>
              <div class="font-bold text-amber-100">${t.name}</div>
              <div class="text-[9px] text-emerald-300">${t.perk} <span class="text-slate-400">(${t.reqTxt})</span></div>
            </div>
            <button type="button" ${ok ? `onclick="SkybloomTownDrama.equipTitle('${t.id}')"` : 'disabled'} class="px-2 py-1 ${eq ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${eq ? 'Active ✓' : (ok ? 'Equip' : 'Locked')}</button>
          </div>`;
        }).join('')}
      </div>
    `;
  }

  function getOpinionsHtml(npcId) {
    const ops = NPC_OPINIONS[npcId] || [];
    if (!ops.length) return '';
    return `
      <div class="mt-2 pt-2 border-t border-white/10">
        <div class="text-[9px] font-rpg font-bold text-amber-300 mb-1">💬 Town Opinions &amp; Gossip</div>
        <div class="space-y-1">
          ${ops.map(o => `<div class="text-[9px] text-slate-300"><b class="text-rose-200">On ${o.about}:</b> ${o.line}</div>`).join('')}
        </div>
      </div>
    `;
  }

  function tick() {
    buildExpandedTown3D();
  }

  window.SkybloomTownDrama = {
    drawNpcPortrait,
    getOpinionsHtml,
    openDramaModal,
    playDrama,
    pickDramaChoice,
    equipTitle,
    renderDramaModal,
    tick
  };
})();

;

/* ====== MODULE: js/living-world-v10.js ====== */
// Skybloom Chronicles — v10 Living World: Skyfall Events, Willow's Alchemy Cauldron, 12 Achievements & Quick NPC Warp
(() => {
  // === 1. Willow's Alchemy & Elixir Cauldron ===
  const ELIXIRS_DB = [
    { id: 'swift',   name: 'Swiftness Tonic',      reqTxt: '2 Carrots + 1 Honey',    desc: '+35% Speed for 90s',
      canBrew: () => state.bag.carrot >= 2 && ((state.life && state.life.artisan && state.life.artisan.honey) || 0) >= 1,
      brew: () => { state.bag.carrot -= 2; state.life.artisan.honey--; state.walkSpeed = 13.5; setTimeout(() => { state.walkSpeed = 10; }, 90000); } },
    { id: 'titan',   name: "Titan's Draught",      reqTxt: '2 Pumpkins + 1◆',        desc: '2× Bond & +25% Crit (90s)',
      canBrew: () => state.bag.pumpkin >= 2 && state.shards >= 1,
      brew: () => { state.bag.pumpkin -= 2; state.shards--; state.bondBoost = Math.max(state.bondBoost, 90); } },
    { id: 'roseoil', name: 'Rose-Oil Love Elixir', reqTxt: '2 Berries + 1 Honey',    desc: 'Next Relationship Action gives 2× RP!',
      canBrew: () => state.bag.berry >= 2 && ((state.life && state.life.artisan && state.life.artisan.honey) || 0) >= 1,
      brew: () => { state.bag.berry -= 2; state.life.artisan.honey--; ensureV10().loveElixirActive = true; } },
    { id: 'aether',  name: 'Aether Overflow Flask',reqTxt: '2 Starflowers + 1◆',     desc: 'Full Party HP/SP + 180 XP',
      canBrew: () => state.bag.starflower >= 2 && state.shards >= 1,
      brew: () => { state.bag.starflower -= 2; state.shards--; p1.hp = p1.maxHp; p2.hp = p2.maxHp; p1.mp = p1.maxMp; p2.mp = p2.maxMp; addXp(180); } },
    { id: 'phoenix', name: 'Phoenix Revival Vial', reqTxt: '1● Core + 1 Cheese',     desc: 'Full Revive + 2× Bond + 200Z',
      canBrew: () => state.cores >= 1 && ((state.life && state.life.artisan && state.life.artisan.cheese) || 0) >= 1,
      brew: () => { state.cores--; state.life.artisan.cheese--; p1.downed = false; p2.downed = false; p1.hp = p1.maxHp; p2.hp = p2.maxHp; state.bondBoost = Math.max(state.bondBoost, 75); state.coins += 200; } }
  ];

  // === 2. 12 Archipelago Achievements with Claimable Rewards ===
  const ACHIEVEMENTS_DB = [
    { id: 'ach_crop',   name: 'Green Thumb',         desc: 'Harvest 5 crops',                     done: () => state.harvested >= 5, rewardTxt: '80Z · 1◆', claim: () => { state.coins += 80; state.shards += 1; } },
    { id: 'ach_farm',   name: 'Valley Magnate',      desc: 'Harvest 25 total crops',              done: () => state.harvested >= 25, rewardTxt: '240Z · 2◆', claim: () => { state.coins += 240; state.shards += 2; } },
    { id: 'ach_slay',   name: 'Skyguard Vanguard',   desc: 'Slay 15 foes across the islands',     done: () => state.foesSlain >= 15, rewardTxt: '160Z · 2◆', claim: () => { state.coins += 160; state.shards += 2; } },
    { id: 'ach_card',   name: 'Card Collector',      desc: 'Collect 2 Monster Cards',             done: () => !!(state.gear && state.gear.cards && state.gear.cards.length >= 2), rewardTxt: '180Z · 1●', claim: () => { state.coins += 180; state.cores += 1; } },
    { id: 'ach_barn',   name: 'Cozy Rancher',        desc: 'Adopt 3 Barn/Coop animals',           done: () => !!(state.life && Object.values(state.life.animals).filter(a => a.owned).length >= 3), rewardTxt: '175Z · 1◆', claim: () => { state.coins += 175; state.shards += 1; } },
    { id: 'ach_heart',  name: 'Heartthrob',          desc: 'Reach 5♥ with any Villager',          done: () => !!(state.romance && Object.values(state.romance.rp).some(v => v >= 175)), rewardTxt: '200Z · 2◆', claim: () => { state.coins += 200; state.shards += 2; } },
    { id: 'ach_drama',  name: 'Talk of the Town',    desc: 'Experience 2 Town Drama events',      done: () => !!(state.drama && Object.keys(state.drama.seen).length >= 2), rewardTxt: '190Z · 1◆', claim: () => { state.coins += 190; state.shards += 1; } },
    { id: 'ach_vow',    name: 'Skybloom Vow',        desc: 'Marry a partner with a Vow Ring',     done: () => !!(state.romance && state.romance.spouse), rewardTxt: '350Z · 3◆ · 1●', claim: () => { state.coins += 350; state.shards += 3; state.cores += 1; } },
    { id: 'ach_home',   name: 'Interior Designer',   desc: 'Place 4 Furniture items in Cottage',  done: () => !!(state.cottage && state.cottage.placedFurniture.length >= 4), rewardTxt: '160Z · 1◆', claim: () => { state.coins += 160; state.shards += 1; } },
    { id: 'ach_mount',  name: 'Wind Rider',          desc: 'Unlock a Rideable Mount',             done: () => !!(state.cottage && state.cottage.ownedMounts.length >= 1), rewardTxt: '150Z · 1◆', claim: () => { state.coins += 150; state.shards += 1; } },
    { id: 'ach_rift',   name: 'Astral Delver',       desc: 'Clear Floor 3 in The Astral Rift',    done: () => (state.bestRiftFloor || 0) >= 3, rewardTxt: '260Z · 2◆ · 1●', claim: () => { state.coins += 260; state.shards += 2; state.cores += 1; } },
    { id: 'ach_seraph', name: 'Crown of Ten Isles',  desc: 'Defeat Solarius at Sunspire Summit',  done: () => !!state.boss4Defeated, rewardTxt: '600Z · 5◆ · 3●', claim: () => { state.coins += 600; state.shards += 5; state.cores += 3; } }
  ];

  // === 3. Live World Skyfall Events (3D Collectible Meteors & Realm Buffs) ===
  const activeMeteors = [];
  let skyEventTimer = 70;
  let activeSkyEvent = null;
  let activeSkyEventRemaining = 0;

  function ensureV10() {
    if (!state.v10) {
      state.v10 = { claimedAch: [], loveElixirActive: false };
    }
    return state.v10;
  }

  function spawnMeteorShard(x, y, z) {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.2, roughness: 0.25 })
    );
    mesh.position.set(x, y + 0.65, z);
    scene.add(mesh);
    activeMeteors.push({ mesh, baseY: y + 0.65, collected: false });
  }

  function triggerSkyfallEvent() {
    const roll = Math.floor(Math.random() * 3);
    if (roll === 0) {
      activeSkyEvent = '☄ Starfall Meteor Shower · Collect Glowing Shards!';
      activeSkyEventRemaining = 75;
      spawnMeteorShard(6.5, 0.0, 7.5);
      spawnMeteorShard(-8.5, 0.0, -7.5);
      spawnMeteorShard(3.5, -0.4, 48.0);
      showToast('☄ Starfall Meteor Shower! Glowing shards landed on Sanctuary & Sunmeadow!', '#fde047');
    } else if (roll === 1) {
      activeSkyEvent = '🌸 Golden Harvest Wind · Watered Crops Ripened!';
      activeSkyEventRemaining = 45;
      if (typeof plots !== 'undefined') {
        plots.forEach(pl => {
          if (pl.state === 'watered') { pl.growth = 1; pl.state = 'ready'; rebuildCropVisual(pl); }
        });
      }
      showToast('🌸 Golden Harvest Wind swept the archipelago — watered crops ripened!', '#6ee7b7');
    } else {
      activeSkyEvent = '🔥 Crimson Moon Surge · +2× Bond & Bonus Zeny!';
      activeSkyEventRemaining = 60;
      state.bondBoost = Math.max(state.bondBoost, 60);
      showToast('🔥 Crimson Moon Surge! 2× Bond Boost active across all 10 islands!', '#fb7185');
    }
    updateSkyEventBanner();
  }

  function updateSkyEventBanner() {
    const el = document.getElementById('sky-event-banner');
    if (!el) return;
    if (activeSkyEvent && activeSkyEventRemaining > 0) {
      el.textContent = `${activeSkyEvent} (${Math.ceil(activeSkyEventRemaining)}s)`;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  function tick(dt, now) {
    if (state.started) {
      skyEventTimer -= dt;
      if (skyEventTimer <= 0) {
        skyEventTimer = 140;
        triggerSkyfallEvent();
      }
    }
    if (activeSkyEventRemaining > 0) {
      activeSkyEventRemaining = Math.max(0, activeSkyEventRemaining - dt);
      if (Math.floor(now * 2) % 2 === 0) updateSkyEventBanner();
    }

    // Animate & auto-collect nearby Starfall Meteors
    for (let i = activeMeteors.length - 1; i >= 0; i--) {
      const m = activeMeteors[i];
      if (m.collected) continue;
      m.mesh.rotation.y = now * 3.0;
      m.mesh.position.y = m.baseY + Math.sin(now * 4 + i) * 0.2;
      if (typeof p1 !== 'undefined' && m.mesh.position.distanceTo(p1.pos) < 2.2) {
        m.collected = true;
        if (typeof disposeObject3D === 'function') disposeObject3D(m.mesh); else scene.remove(m.mesh);
        activeMeteors.splice(i, 1);
        state.coins += 55;
        state.shards += 1;
        addXp(45);
        Sound.levelUp();
        showToast('☄ Collected Starfall Meteor! +55Z · +1◆ Shard!', '#fde047');
        updateHUD(); saveGame();
      }
    }
  }

  // === 4. Quick Warp to Any NPC ===
  const NPC_WARP_COORDS = {
    anya:   { x: 41.5,  y: 0.4,  z: 6.8,   label: "Anya's Crimson Parlor" },
    willow: { x: -41.5, y: 0.0,  z: 52.0,  label: "Willow's Cabin" },
    marcus: { x: 8.5,   y: -0.4, z: 44.0,  label: 'Gilded Lantern Tavern' },
    torin:  { x: -41.5, y: 1.3,  z: -38.5, label: "Torin's Workshop" },
    nadia:  { x: 48.5,  y: 1.1,  z: -42.0, label: 'Starlight Observatory' },
    bram:   { x: -3.5,  y: 0.4,  z: -2.0,  label: 'Sanctuary Forge' },
    mira:   { x: 4.2,   y: 0.4,  z: 1.2,   label: "Mira's Caravan" },
    gareth: { x: -7.2,  y: -0.4, z: 49.5,  label: 'Sunmeadow Outpost' },
    selene: { x: 8.2,   y: 0.7,  z: -34.5, label: 'Aether Shrine' }
  };

  function warpToNpc(npcId) {
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('sanctuary');
    const dest = NPC_WARP_COORDS[npcId];
    if (!dest || typeof p1 === 'undefined') return;
    closeAllModals();
    p1.pos.set(dest.x, dest.y + 0.6, dest.z);
    p2.pos.set(dest.x + 1.8, dest.y + 0.6, dest.z);
    p1.velY = 0; p2.velY = 0;
    Sound.click();
    showToast(`✦ Warped to ${dest.label}!`, '#67e8f9');
  }

  let modalTab = 'alchemy';

  function brewElixir(id) {
    const el = ELIXIRS_DB.find(x => x.id === id);
    if (!el) return;
    if (!el.canBrew()) { showToast(`Need ${el.reqTxt} to brew ${el.name}!`, '#fda4af'); return; }
    el.brew();
    Sound.levelUp();
    showToast(`🧪 Brewed & drank ${el.name}! (${el.desc})`, '#a7f3d0');
    updateHUD(); saveGame(); renderModal();
  }

  function claimAchievement(id) {
    const v = ensureV10();
    const a = ACHIEVEMENTS_DB.find(x => x.id === id);
    if (!a || !a.done() || v.claimedAch.includes(id)) return;
    v.claimedAch.push(id);
    a.claim();
    Sound.levelUp();
    showToast(`🏆 Achievement Claimed: ${a.name} (${a.rewardTxt})`, '#fde047');
    updateHUD(); saveGame(); renderModal();
  }

  function renderModal() {
    const v = ensureV10();
    document.querySelectorAll('.v10-tab-btn').forEach(btn => {
      const on = btn.dataset.tab === modalTab;
      btn.classList.toggle('ro-btn-gold', on);
      btn.classList.toggle('ro-btn', !on);
    });
    const body = document.getElementById('codex-modal-body');
    if (!body) return;

    if (modalTab === 'alchemy') {
      body.innerHTML = `
        <div class="flex items-center justify-between mb-2">
          <p class="text-[10px] text-slate-300">Willow's Cauldron: brew crops, honey &amp; shards into potent elixirs!</p>
          <button type="button" onclick="SkybloomV10.triggerSkyfallEvent()" class="shrink-0 px-2 py-1 ro-btn text-[9px] font-bold text-amber-300">☄ Trigger Event</button>
        </div>
        <div class="space-y-1.5">
          ${ELIXIRS_DB.map(el => `
            <div class="flex items-center justify-between bg-slate-950/75 border border-emerald-400/35 rounded-lg px-2.5 py-2 text-[10px]">
              <div>
                <div class="font-bold text-emerald-200">🧪 ${el.name}</div>
                <div class="text-[9px] text-amber-200">${el.desc}</div>
                <div class="text-[9px] text-slate-400">Requires: ${el.reqTxt}</div>
              </div>
              <button type="button" onclick="SkybloomV10.brewElixir('${el.id}')" class="px-2.5 py-1.5 ro-btn-gold text-[9px] font-rpg font-extrabold">BREW</button>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      const doneCnt = ACHIEVEMENTS_DB.filter(a => a.done()).length;
      body.innerHTML = `
        <div class="text-[10px] text-amber-200 font-bold mb-2">🏆 Archipelago Codex: ${doneCnt}/${ACHIEVEMENTS_DB.length} Unlocked</div>
        <div class="space-y-1.5">
          ${ACHIEVEMENTS_DB.map(a => {
            const ok = a.done();
            const claimed = v.claimedAch.includes(a.id);
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${claimed ? 'border-emerald-400/50 opacity-75' : (ok ? 'border-amber-400/70' : 'border-white/10 opacity-60')} rounded-lg px-2.5 py-1.5 text-[10px]">
              <div>
                <div class="font-bold text-amber-100">${claimed ? '✓ ' : (ok ? '★ ' : '🔒 ')}${a.name}</div>
                <div class="text-[9px] text-slate-300">${a.desc} · <span class="text-emerald-300">${a.rewardTxt}</span></div>
              </div>
              <button type="button" ${ok && !claimed ? `onclick="SkybloomV10.claimAchievement('${a.id}')"` : 'disabled'} class="px-2.5 py-1 ${ok && !claimed ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">
                ${claimed ? 'Claimed' : (ok ? 'CLAIM' : 'Locked')}
              </button>
            </div>`;
          }).join('')}
        </div>
      `;
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.v10-tab-btn');
    if (tabBtn) { modalTab = tabBtn.dataset.tab; Sound.click(); renderModal(); }
  });

  window.SkybloomV10 = {
    ensureV10,
    tick,
    triggerSkyfallEvent,
    warpToNpc,
    brewElixir,
    claimAchievement,
    openModal() { openModal('codex-modal'); renderModal(); }
  };
})();

;

/* ====== MODULE: js/region-crystal-depths.js ====== */
// Skybloom Chronicles — Pillar 1 (v11): Sanctuary Airship Dock, Multi-Region Travel & Region 2: The Crystal Depths Mines
(() => {
  const MINE_ORIGIN = { x: 220, y: -18.0, z: 0 };
  const MINE_SIZE = 34;

  const GEMS_DB = [
    { key: 'amethyst',   name: 'Amethyst',       val: 65,  color: 0xc084fc, minFloor: 1 },
    { key: 'ruby',       name: 'Sun Ruby',       val: 110, color: 0xf43f5e, minFloor: 3 },
    { key: 'mithril',    name: 'Mithril Ore',    val: 155, color: 0x38bdf8, minFloor: 6 },
    { key: 'orichalcum', name: 'Orichalcum',     val: 260, color: 0xfacc15, minFloor: 11 }
  ];

  let dockBuilt = false;
  let cavernBuilt = false;
  let airshipMesh = null;
  const dockPos = new THREE.Vector3(17.5, 0.0, 11.5);

  const mineState = {
    inMine: false,
    floor: 1,
    savedPos: null,
    nodes: [],
    enemies: [],
    ladderMesh: null,
    ladderUnlocked: false
  };

  function ensureMines() {
    if (!state.mines) {
      state.mines = {
        maxFloor: 1,
        gems: { amethyst: 0, ruby: 0, mithril: 0, orichalcum: 0 },
        nodesMined: 0
      };
    }
    return state.mines;
  }

  // === 1. Physical 3D Sanctuary Airship Dock & Sky-Skiff ===
  function buildAirshipDock() {
    if (dockBuilt || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    dockBuilt = true;

    // Wooden dock pier extending off SE Sanctuary edge
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.35, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
    );
    pier.position.set(17.8, 0.0, 11.5);
    pier.receiveShadow = true; pier.castShadow = true;
    scene.add(pier);

    if (typeof walkableSurfaces !== 'undefined') {
      walkableSurfaces.push({
        id: 'airship_pier', type: 'rect',
        minX: 15.0, maxX: 20.6, minZ: 9.8, maxZ: 13.2,
        topY: 0.18, active: true
      });
    }

    // Gently bobbing 3D Sky-Skiff Airship moored beside pier
    airshipMesh = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.0, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 })
    );
    const prow = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 1.8, 4),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 })
    );
    prow.rotation.z = -Math.PI / 2;
    prow.position.x = 2.4;

    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe5be67, emissive: 0xb45309, emissiveIntensity: 0.2, roughness: 0.6 })
    );
    balloon.scale.set(1.55, 0.88, 0.92);
    balloon.position.y = 3.2;

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 2.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x451a03 })
    );
    mast.position.y = 1.4;

    const crystalEngine = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2 })
    );
    crystalEngine.position.set(-2.0, 0.2, 0);

    airshipMesh.add(hull, prow, balloon, mast, crystalEngine);
    airshipMesh.position.set(22.5, 0.6, 11.5);
    scene.add(airshipMesh);
  }

  // === 2. Physical 3D Underground Cavern Sector (Region 2: The Crystal Depths) ===
  function buildCavernSector() {
    if (cavernBuilt || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    cavernBuilt = true;

    const cx = MINE_ORIGIN.x, cy = MINE_ORIGIN.y, cz = MINE_ORIGIN.z;
    // Walkable cavern stone floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(MINE_SIZE, 1.2, MINE_SIZE),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.94 })
    );
    floor.position.set(cx, cy - 0.6, cz);
    floor.receiveShadow = true;
    scene.add(floor);

    if (typeof walkableSurfaces !== 'undefined') {
      walkableSurfaces.push({
        id: 'crystal_depths_floor', type: 'rect',
        minX: cx - MINE_SIZE / 2 + 0.8, maxX: cx + MINE_SIZE / 2 - 0.8,
        minZ: cz - MINE_SIZE / 2 + 0.8, maxZ: cz + MINE_SIZE / 2 - 0.8,
        topY: cy, active: true
      });
    }

    // Perimeter Cavern Crystal Pillars & Mine Torch Lights
    const pillarCoords = [
      [-14, -14], [0, -15], [14, -14], [-15, 0], [15, 0], [-14, 14], [0, 15], [14, 14]
    ];
    pillarCoords.forEach(([ox, oz], idx) => {
      const col = idx % 2 === 0 ? 0x38bdf8 : 0xc084fc;
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 6.2 + (idx % 3) * 1.5, 5),
        new THREE.MeshStandardMaterial({ color: 0x334155, emissive: col, emissiveIntensity: 0.22, roughness: 0.75 })
      );
      spire.position.set(cx + ox, cy + 3.0, cz + oz);
      scene.add(spire);
    });

    // v19.2: Subterranean glow handled via emissive crystal spires (avoids PointLight shader recompile on Android)

    // Mine Elevator Archway at South Entrance of Cavern
    const elev = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 3.6, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
    );
    elev.position.set(cx, cy + 1.8, cz + 14.5);
    scene.add(elev);

    // Descent Ladder Portal (glows emerald when floor is ready to descend!)
    const lad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.22, 14),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.1 })
    );
    lad.position.set(cx, cy + 0.12, cz - 12.0);
    lad.visible = false;
    scene.add(lad);
    mineState.ladderMesh = lad;
  }

  function clearMineFloor() {
    mineState.nodes.forEach(n => {
      if (typeof disposeObject3D === 'function') disposeObject3D(n.mesh);
      else scene.remove(n.mesh);
    });
    mineState.nodes = [];
    mineState.enemies.forEach(e => {
      e.alive = false;
      if (e.sprite && e.sprite.group) { e.sprite.group.visible = false; if (typeof disposeObject3D === 'function') disposeObject3D(e.sprite.group); else scene.remove(e.sprite.group); }
      if (e.sprite && e.sprite.shadow) { e.sprite.shadow.visible = false; if (typeof disposeObject3D === 'function') disposeObject3D(e.sprite.shadow); else scene.remove(e.sprite.shadow); }
      if (e.telegraph) { if (typeof disposeObject3D === 'function') disposeObject3D(e.telegraph); else scene.remove(e.telegraph); }
      if (e.barEl) { e.barEl.style.display = 'none'; if (e.barEl.remove) e.barEl.remove(); }
      const idx = enemies.indexOf(e);
      if (idx !== -1) enemies.splice(idx, 1);
    });
    mineState.enemies = [];
    if (mineState.ladderMesh) mineState.ladderMesh.visible = false;
    mineState.ladderUnlocked = false;
  }

  function spawnMineFloor(floor) {
    buildCavernSector();
    clearMineFloor();
    mineState.floor = floor;
    const ms = ensureMines();
    if (floor > ms.maxFloor) ms.maxFloor = floor;

    const cx = MINE_ORIGIN.x, cy = MINE_ORIGIN.y, cz = MINE_ORIGIN.z;
    p1.pos.set(cx, cy + 0.5, cz + 11.5);
    p2.pos.set(cx + 2.0, cy + 0.5, cz + 11.5);
    p1.velY = 0; p2.velY = 0;

    // Spawn 7 Crystal Mineral Nodes scaled by floor depth
    const availGems = GEMS_DB.filter(g => floor >= g.minFloor);
    for (let i = 0; i < 7; i++) {
      const gem = availGems[Math.floor(Math.random() * availGems.length)];
      const nx = cx + (Math.random() - 0.5) * 24;
      const nz = cz + (Math.random() - 0.5) * 20 - 1;
      const mesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.68, 0),
        new THREE.MeshStandardMaterial({ color: gem.color, emissive: gem.color, emissiveIntensity: 0.45, roughness: 0.35 })
      );
      mesh.position.set(nx, cy + 0.55, nz);
      scene.add(mesh);
      mineState.nodes.push({ mesh, gem, x: nx, z: nz, mined: false });
    }

    // Spawn Cavern Enemies (and Cavern Boss every 5th floor!)
    const isBossFloor = floor % 5 === 0;
    const foeCount = Math.min(6, 2 + Math.floor(floor / 3));
    for (let i = 0; i < foeCount; i++) {
      const ex = cx + (Math.random() - 0.5) * 20;
      const ez = cz + (Math.random() - 0.5) * 16 - 2;
      const t = floor >= 8 ? 'knight' : (i % 2 === 0 ? 'wisp' : 'slime');
      if (typeof spawnEnemy === 'function') {
        const e = spawnEnemy(t, ex, cy, ez);
        e.isMineEnemy = true;
        e.maxHp = Math.round(e.maxHp * (1 + (floor - 1) * 0.16));
        e.hp = e.maxHp;
        e.atk = Math.round(e.atk * (1 + (floor - 1) * 0.10));
        e.gold = Math.round(22 + floor * 9);
        mineState.enemies.push(e);
      }
    }
    if (isBossFloor && typeof spawnEnemy === 'function') {
      const b = spawnEnemy('boss', cx, cy, cz - 6);
      b.isMineEnemy = true;
      b.name = `Crystal Golem · Fl.${floor}`;
      b.maxHp = Math.round(240 + floor * 38);
      b.hp = b.maxHp;
      b.gold = 160 + floor * 25;
      mineState.enemies.push(b);
    }

    // Ladder unlocks immediately on non-boss floors, or after boss dies on 5th floors
    mineState.ladderUnlocked = !isBossFloor;
    if (mineState.ladderMesh) mineState.ladderMesh.visible = mineState.ladderUnlocked;

    updateMineHUD();
    saveGame();
    showToast(`⛏ Crystal Depths — Floor ${floor}${isBossFloor ? ' (BOSS FLOOR!)' : ''}`, '#c084fc');
  }

  function enterCrystalDepths(floor = 1, fromNet = false) {
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('mines');
    closeAllModals();
    if (!mineState.inMine) mineState.savedPos = p1.pos.clone();
    mineState.inMine = true;
    spawnMineFloor(floor);
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) SkybloomCoop.broadcastWarp('mines', floor);
    if (window.SkybloomMusic) window.SkybloomMusic.forceTheme(floor % 5 === 0 ? 'boss' : 'frontier');
  }

  function exitToSurface(fromNet = false) {
    if (!mineState.inMine) return;
    mineState.inMine = false;
    clearMineFloor();
    if (mineState.savedPos) {
      p1.pos.copy(mineState.savedPos);
      p2.pos.set(mineState.savedPos.x + 2, mineState.savedPos.y, mineState.savedPos.z);
    } else {
      p1.pos.set(15.5, 0.5, 11.5);
      p2.pos.set(14.0, 0.5, 11.5);
    }
    updateMineHUD();
    if (window.SkybloomMusic) window.SkybloomMusic.forceTheme(null);
    showToast('⚓ Returned to Sanctuary Airship Dock!', '#bae6fd');
  }

  function updateMineHUD() {
    const hud = document.getElementById('mine-hud');
    const txt = document.getElementById('mine-hud-text');
    if (!hud || !txt) return;
    if (mineState.inMine) {
      const leftNodes = mineState.nodes.filter(n => !n.mined).length;
      hud.classList.remove('hidden');
      hud.classList.add('flex');
      txt.textContent = `⛏ DEPTHS FL.${mineState.floor} · ${leftNodes} GEMS`;
    } else {
      hud.classList.add('hidden');
      hud.classList.remove('flex');
    }
  }

  function onEnemyKilled(e) {
    if (!mineState.inMine || !e.isMineEnemy) return;
    const anyBossAlive = mineState.enemies.some(foe => foe.boss && foe.alive);
    if (!anyBossAlive && !mineState.ladderUnlocked) {
      mineState.ladderUnlocked = true;
      if (mineState.ladderMesh) mineState.ladderMesh.visible = true;
      Sound.levelUp();
      showToast(`✦ Floor ${mineState.floor} Guardian Defeated! Descent Portal Unlocked!`, '#6ee7b7');
    }
  }

  function tryInteractNearby() {
    if (typeof p1 === 'undefined') return false;
    // 1. Airship Dock on Sanctuary Isle
    if (!mineState.inMine && Math.hypot(p1.pos.x - dockPos.x, p1.pos.z - dockPos.z) < 3.4) {
      openAirshipModal();
      return true;
    }
    if (!mineState.inMine) return false;

    // 2. Mine nearby Crystal Nodes
    for (const n of mineState.nodes) {
      if (!n.mined && Math.hypot(p1.pos.x - n.x, p1.pos.z - n.z) < 2.6) {
        n.mined = true;
        if (typeof disposeObject3D === 'function') disposeObject3D(n.mesh);
        else scene.remove(n.mesh);
        const ms = ensureMines();
        ms.gems[n.gem.key] = (ms.gems[n.gem.key] || 0) + 1;
        ms.nodesMined++;
        state.mined++;
        addXp(24 + mineState.floor * 3);
        Sound.click();
        showToast(`💎 Mined ${n.gem.name}! (${n.gem.val}Z value)`, '#e9d5ff');
        updateMineHUD(); updateHUD(); saveGame();
        return true;
      }
    }

    // 3. Descend Ladder Portal
    if (mineState.ladderUnlocked && mineState.ladderMesh && Math.hypot(p1.pos.x - mineState.ladderMesh.position.x, p1.pos.z - mineState.ladderMesh.position.z) < 2.6) {
      spawnMineFloor(mineState.floor + 1);
      return true;
    }
    return false;
  }

  function sellAllGems() {
    const ms = ensureMines();
    let total = 0;
    GEMS_DB.forEach(g => {
      const qty = ms.gems[g.key] || 0;
      if (qty > 0) { total += qty * g.val; ms.gems[g.key] = 0; }
    });
    if (total === 0) { showToast('No mined gems to sell yet!', '#fda4af'); return; }
    state.coins += total;
    Sound.levelUp();
    showToast(`💎 Sold all Crystal Depths gems for +${total} Zeny!`, '#fde047');
    updateHUD(); saveGame(); renderAirshipModal();
  }

  function smeltMithril() {
    const ms = ensureMines();
    if ((ms.gems.mithril || 0) >= 3) {
      ms.gems.mithril -= 3; state.shards += 2;
      Sound.levelUp(); showToast('⚒ Smelted 3 Mithril → +2◆ Aether Shards!', '#67e8f9');
      updateHUD(); saveGame(); renderAirshipModal();
    } else showToast('Need 3 Mithril Ore to smelt!', '#fda4af');
  }

  function smeltOrichalcum() {
    const ms = ensureMines();
    if ((ms.gems.orichalcum || 0) >= 2) {
      ms.gems.orichalcum -= 2; state.cores += 1;
      Sound.levelUp(); showToast('⚒ Smelted 2 Orichalcum → +1● Aether Core!', '#fde047');
      updateHUD(); saveGame(); renderAirshipModal();
    } else showToast('Need 2 Orichalcum to smelt!', '#fda4af');
  }

  function openAirshipModal() {
    openModal('airship-modal');
    renderAirshipModal();
  }

  function renderAirshipModal() {
    const body = document.getElementById('airship-modal-body');
    if (!body) return;
    const ms = ensureMines();
    const checkpoints = [1];
    for (let f = 5; f <= ms.maxFloor; f += 5) checkpoints.push(f);

    body.innerHTML = `
      <div class="bg-slate-950/80 border border-purple-400/45 rounded-xl p-3 mb-2.5">
        <div class="flex items-center justify-between mb-1">
          <div class="font-rpg font-extrabold text-sm text-purple-200">⛏ Region 2: The Crystal Depths</div>
          <span class="text-[9px] font-bold text-amber-300">Deepest: Fl.${ms.maxFloor}</span>
        </div>
        <p class="text-[10px] text-slate-300 mb-2">Stardew-style underground crystal mine with Elevator Checkpoints every 5 floors, rare gems, Mithril, Orichalcum &amp; Cavern Bosses.</p>
        <div class="flex flex-wrap gap-1.5 mb-2">
          ${checkpoints.map(fl => `<button type="button" onclick="SkybloomRegions.enterCrystalDepths(${fl})" class="px-2.5 py-1 ro-btn-gold text-[10px] font-rpg font-extrabold">Elevator Fl.${fl}</button>`).join('')}
          ${mineState.inMine ? `<button type="button" onclick="SkybloomRegions.exitToSurface(); closeAllModals();" class="px-2.5 py-1 ro-btn text-[10px] font-bold text-cyan-200">⚓ Surface</button>` : ''}
        </div>
        <div class="text-[9px] text-slate-300 bg-slate-900/90 border border-white/10 rounded p-2 mb-2">
          Gem Satchel: 💜 Amethyst <b>${ms.gems.amethyst||0}</b> · ❤️ Ruby <b>${ms.gems.ruby||0}</b> · 💠 Mithril <b>${ms.gems.mithril||0}</b> · 🌟 Orichalcum <b>${ms.gems.orichalcum||0}</b>
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" onclick="SkybloomRegions.sellAllGems()" class="py-1.5 ro-btn-gold text-[9px] font-bold">Sell Gems</button>
          <button type="button" onclick="SkybloomRegions.smeltMithril()" class="py-1.5 ro-btn text-[9px] font-bold text-cyan-200">3 Mith → 2◆</button>
          <button type="button" onclick="SkybloomRegions.smeltOrichalcum()" class="py-1.5 ro-btn text-[9px] font-bold text-amber-200">2 Ori → 1●</button>
        </div>
      </div>

      <div class="space-y-1.5 text-[10px]">
        <div class="flex items-center justify-between bg-slate-950/70 border border-emerald-400/40 rounded-lg px-3 py-2">
          <div><div class="font-bold text-emerald-200">🏝 Region 1: Skybloom Archipelago</div><div class="text-[9px] text-slate-400">10 Floating Islands · 30 Farm Plots · 9 Villagers</div></div>
          <span class="text-[9px] font-bold text-emerald-300">${mineState.inMine ? 'Surface' : 'HERE'}</span>
        </div>
        <div class="flex items-center justify-between bg-slate-950/80 border border-amber-400/55 rounded-lg px-3 py-2">
          <div><div class="font-bold text-amber-200">🏰 Region 3: Port Aurelia (Grand Sky-City)</div><div class="text-[9px] text-slate-300">Guild Hall, Thermal Bathhouse, Grand Bazaar &amp; City NPCs</div></div>
          <button type="button" onclick="SkybloomCity.enterPortAurelia()" class="px-2.5 py-1 ro-btn-gold text-[9px] font-rpg font-extrabold">FLY HERE</button>
        </div>
        <div class="flex items-center justify-between bg-slate-950/60 border border-white/10 rounded-lg px-3 py-2 opacity-65">
          <div><div class="font-bold text-rose-200">🌋 Region 4: The Ashen Wastes</div><div class="text-[9px] text-slate-400">Endgame Frontier · Chapters V–VII · World Bosses</div></div>
          <span class="text-[9px] font-bold text-slate-400">PLANNED</span>
        </div>
      </div>
    `;
  }

  function tick(dt, now) {
    buildAirshipDock();
    if (airshipMesh) {
      airshipMesh.position.y = 0.65 + Math.sin(now * 1.8) * 0.28;
      airshipMesh.rotation.z = Math.sin(now * 1.2) * 0.035;
    }
    if (mineState.inMine) {
      const zb = document.getElementById('zone-badge');
      if (zb) zb.textContent = `Depths Fl.${mineState.floor}`;
      mineState.nodes.forEach((n, i) => {
        if (!n.mined) n.mesh.rotation.y = now * 1.4 + i;
      });
      if (mineState.ladderMesh && mineState.ladderUnlocked) {
        mineState.ladderMesh.rotation.y = now * 2.5;
      }
    }
  }

  window.SkybloomRegions = {
    ensureMines,
    openAirshipModal,
    enterCrystalDepths,
    exitToSurface,
    descendNext() { if (mineState.inMine && mineState.ladderUnlocked) spawnMineFloor(mineState.floor + 1); else showToast('Defeat the Floor Guardian first!', '#fda4af'); },
    sellAllGems,
    smeltMithril,
    smeltOrichalcum,
    onEnemyKilled,
    tryInteractNearby,
    tick,
    isInMine: () => mineState.inMine
  };
})();

;

/* ====== MODULE: js/region-port-aurelia.js ====== */
// Skybloom Chronicles — Pillar 1B (v12): Region 3 — Port Aurelia (The Grand Sky-City)
(() => {
  const CITY_ORIGIN = { x: -220, y: 12.0, z: 0 };
  const CITY_SIZE = 44;

  let cityBuilt = false;
  let inCity = false;
  let savedReturnPos = null;
  const cityNpcs = [];

  const LANDMARKS = [
    { id: 'guild',    name: "Adventurers' Guild Hall", x: -220, z: -13, col: 0x1e3a8a, roof: 0xe5be67 },
    { id: 'bathhouse',name: 'Aurelian Thermal Bathhouse', x: -234, z: 2, col: 0x0f766e, roof: 0x38bdf8 },
    { id: 'bazaar',   name: 'The Grand Sky-Bazaar',    x: -206, z: 2,  col: 0x9a3412, roof: 0xf59e0b }
  ];

  function buildPortAurelia3D() {
    if (cityBuilt || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    cityBuilt = true;

    const cx = CITY_ORIGIN.x, cy = CITY_ORIGIN.y, cz = CITY_ORIGIN.z;

    // Grand Marble & Cobble Sky-City Plaza Slab
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(CITY_SIZE, 2.2, CITY_SIZE),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 })
    );
    slab.position.set(cx, cy - 1.1, cz);
    slab.receiveShadow = true;
    scene.add(slab);

    // Underside gilded citadel spire
    const under = new THREE.Mesh(
      new THREE.ConeGeometry(CITY_SIZE * 0.48, 14, 6),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
    );
    under.rotation.x = Math.PI;
    under.position.set(cx, cy - 9.0, cz);
    scene.add(under);

    if (typeof walkableSurfaces !== 'undefined') {
      walkableSurfaces.push({
        id: 'port_aurelia_plaza', type: 'rect',
        minX: cx - CITY_SIZE / 2 + 1.0, maxX: cx + CITY_SIZE / 2 - 1.0,
        minZ: cz - CITY_SIZE / 2 + 1.0, maxZ: cz + CITY_SIZE / 2 - 1.0,
        topY: cy, active: true
      });
    }

    // Central Golden Sky-Fountain Monument
    const fBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.6, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
    );
    fBase.position.set(cx, cy + 0.35, cz);
    const fWater = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8, 2.8, 0.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 })
    );
    fWater.position.set(cx, cy + 0.68, cz);
    const fSpire = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xd97706, emissiveIntensity: 0.8 })
    );
    fSpire.position.set(cx, cy + 2.8, cz);
    scene.add(fBase, fWater, fSpire);

    // Build 3 Major City Buildings (Guild Hall, Bathhouse, Grand Bazaar)
    LANDMARKS.forEach(lm => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(8.5, 4.4, 6.2),
        new THREE.MeshStandardMaterial({ color: lm.col, roughness: 0.8 })
      );
      body.position.y = 2.2;
      body.castShadow = true; body.receiveShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(6.6, 2.8, 4),
        new THREE.MeshStandardMaterial({ color: lm.roof, roughness: 0.65 })
      );
      roof.position.y = 5.8; roof.rotation.y = Math.PI / 4;
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 1.4),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      win.position.set(0, 2.3, 3.12);
      g.add(body, roof, win);
      g.position.set(lm.x, cy, lm.z);
      scene.add(g);
    });

    // v19.2: City windows use emissive BasicMaterial glow (avoids PointLight shader recompile on Android)

    // 3 City NPCs standing outside their landmarks
    if (typeof makeBillboard === 'function') {
      const npcDefs = [
        { id: 'vance',   name: 'Guildmaster Vance',   x: -220, z: -8.5, hair: '#cbd5e1', robe: '#1e40af', action: 'guild' },
        { id: 'celeste', name: 'Madame Celeste',      x: -230, z: 5.5,  hair: '#ec4899', robe: '#0d9488', action: 'bath' },
        { id: 'darius',  name: 'Baron Darius',        x: -210, z: 5.5,  hair: '#f59e0b', robe: '#7c2d12', action: 'bazaar' }
      ];
      npcDefs.forEach(nd => {
        const cv = document.createElement('canvas');
        cv.width = 16; cv.height = 16;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#18181b'; ctx.fillRect(4, 1, 8, 13);
        ctx.fillStyle = nd.hair;   ctx.fillRect(5, 2, 6, 3);
        ctx.fillStyle = '#f5d0b5'; ctx.fillRect(5, 4, 6, 4);
        ctx.fillStyle = nd.robe;   ctx.fillRect(4, 8, 8, 5);
        ctx.fillStyle = '#fde047'; ctx.fillRect(7, 8, 2, 5);
        const tex = (window.Engine4 ? Engine4.canvasToDataTex(cv, { releaseCanvas: true }) : new THREE.CanvasTexture(cv));
        tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
        const b = makeBillboard(tex, 1.9, 1.9, 0.52);
        b.group.position.set(nd.x, cy, nd.z);
        b.shadow.position.set(nd.x, cy + 0.05, nd.z);
        scene.add(b.group);
        cityNpcs.push({ ...nd, sprite: b });
      });
    }
  }

  function enterPortAurelia(fromNet = false) {
    closeAllModals();
    buildPortAurelia3D();
    if (!inCity && !(window.SkybloomRegions && SkybloomRegions.isInMine())) {
      savedReturnPos = p1.pos.clone();
    }
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('city');
    else if (window.SkybloomRegions && SkybloomRegions.isInMine()) SkybloomRegions.exitToSurface(true);
    inCity = true;
    p1.pos.set(CITY_ORIGIN.x, CITY_ORIGIN.y + 0.5, CITY_ORIGIN.z + 15.5);
    p2.pos.set(CITY_ORIGIN.x + 2.0, CITY_ORIGIN.y + 0.5, CITY_ORIGIN.z + 15.5);
    p1.velY = 0; p2.velY = 0;
    updateCityHUD();
    if (!fromNet && inCity && window.SkybloomCoop && SkybloomCoop.broadcastWarp) SkybloomCoop.broadcastWarp('city', 0);
    if (window.SkybloomMusic) window.SkybloomMusic.forceTheme('sanctuary');
    showToast('🏰 Arrived at Region 3: Port Aurelia — The Grand Sky-City!', '#fde047');
  }

  function leavePortAurelia(fromNet = false) {
    if (!inCity) return;
    inCity = false;
    if (savedReturnPos) {
      p1.pos.copy(savedReturnPos);
      p2.pos.set(savedReturnPos.x + 2, savedReturnPos.y, savedReturnPos.z);
    } else {
      p1.pos.set(15.5, 0.5, 11.5);
      p2.pos.set(14.0, 0.5, 11.5);
    }
    updateCityHUD();
    if (window.SkybloomMusic) window.SkybloomMusic.forceTheme(null);
    showToast('⚓ Flew back to Sanctuary Isle!', '#bae6fd');
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) SkybloomCoop.broadcastWarp('sanctuary', 0);
  }

  function updateCityHUD() {
    const hud = document.getElementById('city-hud');
    if (!hud) return;
    hud.classList.toggle('hidden', !inCity);
    hud.classList.toggle('flex', inCity);
  }

  function useBathhouse() {
    if (state.coins < 40) { showToast('Aurelian Thermal Bathhouse costs 40Z!', '#fda4af'); return; }
    state.coins -= 40;
    p1.downed = false; p2.downed = false;
    p1.hp = p1.maxHp; p2.hp = p2.maxHp;
    p1.mp = p1.maxMp; p2.mp = p2.maxMp;
    state.bondBoost = Math.max(state.bondBoost, 120);
    if (state.v10) state.v10.loveElixirActive = true;
    Sound.levelUp();
    updateHUD(); saveGame();
    showToast('♨ Soaked at Madame Celeste\'s Thermal Springs! Full Restore + 2× Bond & 2× Next RP!', '#67e8f9');
  }

  function buyBazaarItem(kind) {
    if (kind === 'tome') {
      if (state.coins < 180) { showToast('Grand XP Tome costs 180Z!', '#fda4af'); return; }
      state.coins -= 180; addXp(350); Sound.levelUp();
      showToast('📖 Read Grand Aurelian Tome! +350 Party XP!', '#fde047');
    } else if (kind === 'shards') {
      if (state.coins < 220) { showToast('Aether Shard Pack costs 220Z!', '#fda4af'); return; }
      state.coins -= 220; state.shards += 3; Sound.levelUp();
      showToast('◆ Purchased 3 Aether Shards at the Grand Bazaar!', '#67e8f9');
    } else if (kind === 'perfume') {
      if (state.coins < 110) { showToast('Velvet City Perfume costs 110Z!', '#fda4af'); return; }
      state.coins -= 110;
      if (state.romance && state.romance.rp) {
        Object.keys(state.romance.rp).forEach(k => { state.romance.rp[k] += 25; });
      }
      Sound.levelUp();
      showToast('🌹 Shared Luxury Aurelian Perfume! +25 RP with ALL Villagers!', '#f472b6');
    }
    updateHUD(); saveGame();
  }

  function tryInteractNearby() {
    if (!inCity || typeof p1 === 'undefined') return false;
    for (const n of cityNpcs) {
      if (Math.hypot(p1.pos.x - n.x, p1.pos.z - n.z) < 3.6) {
        if (n.action === 'guild' && window.SkybloomJobs) SkybloomJobs.openModal();
        else if (n.action === 'bath') useBathhouse();
        else openModal('city-bazaar-modal');
        return true;
      }
    }
    return false;
  }

  function tick(dt, now) {
    if (!inCity) return;
    const zb = document.getElementById('zone-badge');
    if (zb) zb.textContent = 'Port Aurelia';
    if (typeof camera !== 'undefined') {
      cityNpcs.forEach(n => {
        n.sprite.plane.quaternion.copy(camera.quaternion);
        n.sprite.group.position.y = CITY_ORIGIN.y + Math.sin(now * 2 + n.x) * 0.05;
      });
    }
  }

  window.SkybloomCity = {
    enterPortAurelia,
    leavePortAurelia,
    useBathhouse,
    buyBazaarItem,
    tryInteractNearby,
    tick,
    isInCity: () => inCity
  };
})();

;

/* ====== MODULE: js/jobs-break-combat.js ====== */
// Skybloom Chronicles — Pillar 2 (v12): Branching Job Classes, Octopath Break & Boost Combat & Bestiary Codex
(() => {
  const ROWAN_JOBS = [
    { id: 'squire',  name: 'Skybloom Squire', cost: 0,   atkMult: 1.0,  hpBonus: 0,  defBonus: 0,    critBonus: 0,    shieldDmg: 1, desc: 'Balanced starter vanguard.' },
    { id: 'paladin', name: 'Aegis Paladin',   cost: 150, atkMult: 1.12, hpBonus: 65, defBonus: 0.12, critBonus: 0.04, shieldDmg: 1, desc: '+65 HP, +12% DEF & Crits heal party 12% HP!' },
    { id: 'berserk', name: 'Crimson Berserker',cost: 150,atkMult: 1.32, hpBonus: 20, defBonus: 0,    critBonus: 0.12, shieldDmg: 1, desc: '+32% ATK & +12% Crit devastating melee burst!' },
    { id: 'dancer',  name: 'Blade Dancer',    cost: 150, atkMult: 1.18, hpBonus: 15, defBonus: 0.04, critBonus: 0.16, shieldDmg: 2, desc: 'Shreds 2 Break Shields per hit + +16% Crit!' }
  ];

  const LYRA_JOBS = [
    { id: 'apprentice', name: 'Aether Apprentice', cost: 0,   matkMult: 1.0,  mpBonus: 0,  regenBonus: 0,   desc: 'Balanced starter spellcaster.' },
    { id: 'archmage',   name: 'Starfall Archmage', cost: 150, matkMult: 1.34, mpBonus: 25, regenBonus: 1.0, desc: '+34% MATK & +25 Max SP arcane devastation!' },
    { id: 'priestess',  name: 'High Priestess',    cost: 150, matkMult: 1.12, mpBonus: 45, regenBonus: 2.5, desc: '+45 Max SP & passively heals Rowan every 4s!' },
    { id: 'chrono',     name: 'Chronomancer',      cost: 150, matkMult: 1.22, mpBonus: 30, regenBonus: 2.0, desc: 'Fast Dual Tech recharge & +20% Crit magic!' }
  ];

  const BESTIARY_LIST = [
    { type: 'slime',  name: 'Gloom Ooze',       shields: 2, drops: 'Zeny · ◆ Shard · Dew Slime Card' },
    { type: 'wisp',   name: 'Whisper Wraith',   shields: 3, drops: 'Zeny · ◆ Shard · Ember Stalker Card' },
    { type: 'knight', name: 'Obsidian Raydric', shields: 4, drops: 'Zeny · ◆ Shard · ● Core · Obsidian Knight Card' },
    { type: 'boss',   name: 'Blighted Warden',  shields: 5, drops: 'Ch. I MVP · Guaranteed ◆ & ● Core' },
    { type: 'boss2',  name: 'Ignis Sovereign',  shields: 6, drops: 'Ch. II MVP · High Zeny & Monster Cards' },
    { type: 'boss3',  name: 'Astral Colossus',  shields: 7, drops: 'Ch. III / IV MVP · Astral Colossus Card' }
  ];

  function ensureJobs() {
    if (!state.jobs) {
      state.jobs = {
        rJob: 'squire', lJob: 'apprentice',
        unlocked: ['squire', 'apprentice'],
        bp: 1, boostArmed: false,
        kills: {}, breaks: 0
      };
    }
    return state.jobs;
  }

  function getRowanJob() {
    const j = ensureJobs();
    return ROWAN_JOBS.find(x => x.id === j.rJob) || ROWAN_JOBS[0];
  }
  function getLyraJob() {
    const j = ensureJobs();
    return LYRA_JOBS.find(x => x.id === j.lJob) || LYRA_JOBS[0];
  }

  function selectJob(who, id) {
    const j = ensureJobs();
    const db = who === 'r' ? ROWAN_JOBS : LYRA_JOBS;
    const def = db.find(x => x.id === id);
    if (!def) return;
    if (!j.unlocked.includes(id)) {
      if (state.coins < def.cost) { showToast(`Job Advancement costs ${def.cost}Z!`, '#fda4af'); return; }
      state.coins -= def.cost;
      j.unlocked.push(id);
      Sound.levelUp();
      showToast(`⚔ Job Advanced: ${def.name}!`, '#fde047');
    }
    if (who === 'r') j.rJob = id;
    else j.lJob = id;
    recalcStats(); updateHUD(); saveGame(); renderModal();
  }

  // Octopath Shield Break & Boost Hook on every enemy hit
  function onEnemyHit(e, baseDmg, isCrit) {
    const j = ensureJobs();
    if (e.shieldMax === undefined) {
      const bEntry = BESTIARY_LIST.find(x => x.type === e.type);
      e.shieldMax = bEntry ? bEntry.shields : 2;
      e.shield = e.shieldMax;
      e.brokenTimer = 0;
    }

    // Build Boost Points (max 3 BP)
    j.bp = Math.min(3, (j.bp || 0) + 0.34);
    let mult = 1.0;
    let shieldHit = getRowanJob().shieldDmg || 1;

    if (j.boostArmed && j.bp >= 1) {
      j.bp = Math.max(0, j.bp - 1);
      j.boostArmed = false;
      mult *= 2.1;
      shieldHit += 1;
      showToast('⚡ BOOSTED STRIKE! (2.1× DMG)', '#fde047');
    }

    if (e.brokenTimer > 0) {
      mult *= 2.0; // 2x Damage during BREAK stun!
    } else {
      e.shield = Math.max(0, e.shield - shieldHit);
      if (e.shield === 0) {
        e.brokenTimer = 3.8;
        j.breaks = (j.breaks || 0) + 1;
        if (window.SkybloomEngineV5) SkybloomEngineV5.triggerShake(0.42);
        if (typeof spawnFloatingNum === 'function') spawnFloatingNum(e.pos, '★ BREAK!', '#fde047');
        Sound.levelUp();
      }
    }

    // Paladin passive crit heal
    if (isCrit && j.rJob === 'paladin') {
      p1.hp = Math.min(p1.maxHp, p1.hp + p1.maxHp * 0.12);
      p2.hp = Math.min(p2.maxHp, p2.hp + p2.maxHp * 0.12);
    }

    return Math.round(baseDmg * mult);
  }

  function onEnemyKilled(e) {
    const j = ensureJobs();
    j.kills[e.type] = (j.kills[e.type] || 0) + 1;
  }

  let healTick = 0;
  function tick(dt) {
    const j = ensureJobs();
    const lj = getLyraJob();
    // Passive Priestess / Chronomancer perks
    if (lj.regenBonus > 0 && typeof p2 !== 'undefined') {
      p2.mp = Math.min(p2.maxMp, p2.mp + dt * lj.regenBonus);
    }
    if (j.lJob === 'priestess' && typeof p1 !== 'undefined') {
      healTick += dt;
      if (healTick >= 4.0) {
        healTick = 0;
        if (!p1.downed && p1.hp < p1.maxHp) p1.hp = Math.min(p1.maxHp, p1.hp + p1.maxHp * 0.08);
      }
    }
    // Tick enemy Break stun timers & restore shields when recovered
    if (typeof enemies !== 'undefined') {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.brokenTimer > 0) {
          e.brokenTimer = Math.max(0, e.brokenTimer - dt);
          e.hitCd = Math.max(e.hitCd, 0.5); // Stunned while broken!
          if (e.brokenTimer === 0) e.shield = e.shieldMax || 2;
        }
      }
    }
    const bpBadge = document.getElementById('bp-pill');
    if (bpBadge) {
      const whole = Math.floor(j.bp || 0);
      bpBadge.textContent = j.boostArmed ? `⚡ BOOST ARMED` : `⚡ BP ${'◆'.repeat(whole)}${'◇'.repeat(3 - whole)}`;
      bpBadge.classList.toggle('border-amber-300', j.boostArmed || whole >= 1);
    }
  }

  function armBoost() {
    const j = ensureJobs();
    if ((j.bp || 0) < 1) { showToast('Land hits to build at least 1 Boost Point (BP)!', '#fda4af'); return; }
    j.boostArmed = !j.boostArmed;
    Sound.click();
    if (j.boostArmed) showToast('⚡ Boost Armed! Next hit deals 2.1× DMG & shreds extra Shield!', '#fde047');
  }

  let activeTab = 'jobs';

  function renderModal() {
    const j = ensureJobs();
    document.querySelectorAll('.job-tab-btn').forEach(btn => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle('ro-btn-gold', on);
      btn.classList.toggle('ro-btn', !on);
    });
    const body = document.getElementById('jobs-modal-body');
    if (!body) return;

    if (activeTab === 'jobs') {
      body.innerHTML = `
        <div class="text-[10px] font-rpg font-bold text-amber-200 mb-1">Rowan Vanguard Classes</div>
        <div class="space-y-1.5 mb-3">
          ${ROWAN_JOBS.map(job => {
            const unl = j.unlocked.includes(job.id);
            const eq = j.rJob === job.id;
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${eq ? 'border-amber-400/75' : 'border-white/15'} rounded-lg px-2.5 py-1.5 text-[10px]">
              <div><div class="font-bold text-amber-100">${job.name}</div><div class="text-[9px] text-emerald-300">${job.desc}</div></div>
              <button type="button" onclick="SkybloomJobs.selectJob('r','${job.id}')" class="px-2.5 py-1 ${eq ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${eq ? 'Active ✓' : (unl ? 'Switch' : `${job.cost}Z`)}</button>
            </div>`;
          }).join('')}
        </div>
        <div class="text-[10px] font-rpg font-bold text-cyan-200 mb-1">Lyra Arcane Classes</div>
        <div class="space-y-1.5">
          ${LYRA_JOBS.map(job => {
            const unl = j.unlocked.includes(job.id);
            const eq = j.lJob === job.id;
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${eq ? 'border-cyan-400/75' : 'border-white/15'} rounded-lg px-2.5 py-1.5 text-[10px]">
              <div><div class="font-bold text-cyan-100">${job.name}</div><div class="text-[9px] text-emerald-300">${job.desc}</div></div>
              <button type="button" onclick="SkybloomJobs.selectJob('l','${job.id}')" class="px-2.5 py-1 ${eq ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${eq ? 'Active ✓' : (unl ? 'Switch' : `${job.cost}Z`)}</button>
            </div>`;
          }).join('')}
        </div>
      `;
    } else {
      body.innerHTML = `
        <div class="text-[10px] text-amber-200 font-bold mb-2">Total Shield Breaks Triggered: ${j.breaks || 0} ★</div>
        <div class="space-y-1.5">
          ${BESTIARY_LIST.map(b => {
            const kills = j.kills[b.type] || 0;
            return `<div class="bg-slate-950/75 border border-white/15 rounded-lg px-2.5 py-2 text-[10px]">
              <div class="flex items-center justify-between"><span class="font-bold text-amber-100">${b.name}</span><span class="text-[9px] text-cyan-300">🛡 ${b.shields} Shields · Slain: <b>${kills}</b></span></div>
              <div class="text-[9px] text-slate-400 mt-0.5">Drops: ${b.drops}</div>
            </div>`;
          }).join('')}
        </div>
      `;
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.job-tab-btn');
    if (tabBtn) { activeTab = tabBtn.dataset.tab; Sound.click(); renderModal(); }
  });

  window.SkybloomJobs = {
    ensureJobs,
    getRowanJob,
    getLyraJob,
    selectJob,
    onEnemyHit,
    onEnemyKilled,
    tick,
    armBoost,
    openModal() { openModal('jobs-modal'); renderModal(); }
  };
})();

;

/* ====== MODULE: js/town-builder-rivals.js ====== */
// Skybloom Chronicles — Pillar 3 (v13): Sanctuary Town Builder Projects, Aging Cellar, Rival Drama & Spouse Routines
(() => {
  const PROJECTS_DB = [
    { id: 'greenhouse', name: 'Glass Sky-Greenhouse',     cost: 260, shards: 2, cores: 0, pos: { x: 12.5, y: 0.0, z: -10.5 },
      perk: '2× Crop Growth Speed year-round & +50% Harvest Bonus!', col: 0x38bdf8, roof: 0x67e8f9 },
    { id: 'cellar',     name: 'Oak Wine Aging Cellar',    cost: 320, shards: 3, cores: 0, pos: { x: -11.5, y: 0.0, z: 10.5 },
      perk: 'Age Wine/Cheese into Iridescent Vintage (420Z / 310Z)!', col: 0x57534e, roof: 0x78350f },
    { id: 'bakery',     name: 'Sanctuary Hearth Bakery',  cost: 220, shards: 1, cores: 0, pos: { x: -8.5, y: 0.0, z: -5.5 },
      perk: '+65Z Daily Town Income on Sleep & Free Daily Brioche!', col: 0xb45309, roof: 0xf59e0b },
    { id: 'pavilion',   name: 'Festival Lantern Pavilion',cost: 380, shards: 3, cores: 1, pos: { x: 9.5, y: 0.0, z: 9.5 },
      perk: 'Host Instant Festivals (+1♥ ALL Villagers & +200Z)!', col: 0x9f1239, roof: 0xe5be67 }
  ];

  const RIVAL_DRAMAS = [
    {
      id: 'rival_marcus_willow', title: 'Rival Spark: Marcus & Willow', cast: ['marcus', 'willow'],
      summary: 'Catch Marcus walking Willow home after Tavern Night with a hidden bouquet.',
      prompt: 'Past midnight along the lantern path, you spot Marcus nervously handing Willow a bundle of dried starflowers. Willow blushes deeply—until they both notice you standing beneath the archway. "Ah... evening, traveler," Marcus coughs, rubbing his neck.',
      choices: [
        { label: 'Give them a warm wink and cheer them on ("You two make a great pair!")',
          effects: { marcus: 45, willow: 45 }, bonusCoins: 110,
          outcome: 'Willow hides her smile behind the petals while Marcus laughs in huge relief. "Drinks and tonics on the house all week, friend!" (+110Z)' },
        { label: 'Step smoothly between them and claim Willow\'s hand for a late walk',
          effects: { willow: 75, marcus: -10 }, bonusCoins: 0,
          outcome: 'Willow\'s breath catches as she slips her fingers into yours, glancing apologetically at Marcus before whispering, "I was actually hoping it would be you."' }
      ]
    },
    {
      id: 'rival_anya_jealousy', title: 'Jealousy Dare: Anya\'s Confrontation', cast: ['anya', 'mira'],
      summary: 'Word spreads that you\'ve been flirting across town—and Anya calls you out in public.',
      prompt: 'Right in front of Mira\'s bustling Plaza stall, Anya hooks a finger into your collar and pulls you close enough for everyone to hear. "Word travels fast on these islands, darling. Hear you\'ve been keeping half the town warm at night. Feeling brave enough to tell me who\'s actually your favorite—right here in front of Mira?"',
      choices: [
        { label: '"Nobody comes close to you, Anya—let the whole plaza hear it."',
          effects: { anya: 85, mira: 25 }, bonusCoins: 0,
          outcome: 'Anya\'s eyes light up with pure triumph as she plants a lingering, shameless kiss on your cheek in front of the gasping square. Mira just shakes her head and grins: "Honestly, good for you two."' },
        { label: '"Why choose when the night is young and you love a crowd?"',
          effects: { anya: 75, mira: 35, willow: 20 }, bonusCoins: 50,
          outcome: 'Anya bursts out laughing, clearly delighted by the audacity. "Oh, I knew I liked you. Meet me on the balcony after sunset and we\'ll test that nerve."' }
      ]
    },
    {
      id: 'rival_torin_nadia', title: 'Rival Spark: Torin & Nadia', cast: ['torin', 'nadia'],
      summary: 'Torin secretly repairs Nadia\'s observatory lens during a glacier storm.',
      prompt: 'Inside Starlight Observatory, Torin stands covered in snow holding a freshly machined brass gear. Nadia stares at him, speechless. "You climbed the Watchtower in a gale... just to fix my tripod?" Torin shrugs stiffly, glancing at you for backup.',
      choices: [
        { label: 'Nudge Torin forward ("He\'s been polishing that lens for three nights straight, Nadia.")',
          effects: { torin: 55, nadia: 55 }, bonusCoins: 90,
          outcome: 'Nadia\'s sharp composure melts into a soft laugh as she hands Torin a hot mug of tea. Both thank you with +90Z in research grants!' },
        { label: 'Offer to stay and share the observatory skylight with Nadia yourself',
          effects: { nadia: 75, torin: -10 }, bonusCoins: 0,
          outcome: 'Nadia catches your eye with a knowing smile and sets out two extra chairs beneath the stars. "Torin, thank you for the gear—traveler, stay a while."' }
      ]
    }
  ];

  let meshesBuilt = false;
  const projectMeshes = {};
  let activeTab = 'build';
  let activeRival = null;
  let rivalOutcome = null;

  function ensureTown() {
    if (!state.town) {
      state.town = {
        built: {},         // greenhouse, cellar, bakery, pavilion
        caskTimer: 0,
        caskItem: null,    // 'wine' | 'cheese'
        iridescentWine: 0,
        agedCheese: 0,
        briocheDay: 0,
        festivalSeason: -1,
        seenRivals: {}
      };
    }
    return state.town;
  }

  function buildProjectMeshes() {
    if (meshesBuilt || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    meshesBuilt = true;

    PROJECTS_DB.forEach(pr => {
      const grp = new THREE.Group();
      const isGlass = pr.id === 'greenhouse';
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 2.8, 3.8),
        new THREE.MeshStandardMaterial({
          color: pr.col,
          transparent: isGlass,
          opacity: isGlass ? 0.52 : 1.0,
          roughness: isGlass ? 0.2 : 0.85
        })
      );
      body.position.y = 1.4;
      body.castShadow = !isGlass; body.receiveShadow = true;

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(3.6, 1.8, 4),
        new THREE.MeshStandardMaterial({ color: pr.roof, transparent: isGlass, opacity: isGlass ? 0.6 : 1.0, roughness: 0.7 })
      );
      roof.position.y = 3.6; roof.rotation.y = Math.PI / 4;

      const sign = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
      );
      sign.position.y = 4.9;

      grp.add(body, roof, sign);
      grp.position.set(pr.pos.x, pr.pos.y, pr.pos.z);
      grp.visible = false;
      scene.add(grp);
      projectMeshes[pr.id] = { grp, sign };
    });
  }

  function constructProject(id) {
    const t = ensureTown();
    const pr = PROJECTS_DB.find(x => x.id === id);
    if (!pr || t.built[id]) return;
    if (state.coins < pr.cost || state.shards < pr.shards || state.cores < pr.cores) {
      showToast(`Need ${pr.cost}Z ${pr.shards ? `+ ${pr.shards}◆` : ''} ${pr.cores ? `+ ${pr.cores}●` : ''}!`, '#fda4af');
      return;
    }
    state.coins -= pr.cost; state.shards -= pr.shards; state.cores -= pr.cores;
    t.built[id] = true;
    if (id === 'greenhouse') state.growthMult = 2.0;
    Sound.levelUp();
    showToast(`🏗 Built ${pr.name} on Sanctuary Isle!`, '#fde047');
    updateHUD(); saveGame(); renderModal();
  }

  function loadCask(kind) {
    const t = ensureTown();
    if (!t.built.cellar) { showToast('Build the Oak Wine Aging Cellar first!', '#fda4af'); return; }
    if (t.caskTimer > 0) { showToast(`Cask is aging (${Math.ceil(t.caskTimer)}s left)...`, '#bae6fd'); return; }
    if (kind === 'wine') {
      if (!state.life || !state.life.artisan || (state.life.artisan.wine || 0) < 1) { showToast('Need 1 Starflower Wine to age!', '#fda4af'); return; }
      state.life.artisan.wine--;
      t.caskItem = 'wine'; t.caskTimer = 30;
      showToast('🍷 Aging Starflower Wine into Iridescent Vintage (30s)...', '#e879f9');
    } else {
      if (!state.life || !state.life.artisan || (state.life.artisan.cheese || 0) < 1) { showToast('Need 1 Gold Cheese to age!', '#fda4af'); return; }
      state.life.artisan.cheese--;
      t.caskItem = 'cheese'; t.caskTimer = 30;
      showToast('🧀 Aging Gold Cheese into Aged Grand Reserve (30s)...', '#fde047');
    }
    Sound.click(); saveGame(); renderModal();
  }

  function sellCellarGoods() {
    const t = ensureTown();
    const earn = (t.iridescentWine || 0) * 420 + (t.agedCheese || 0) * 310;
    if (earn === 0) { showToast('No aged cellar goods ready to sell yet!', '#fda4af'); return; }
    t.iridescentWine = 0; t.agedCheese = 0;
    state.coins += earn;
    Sound.levelUp();
    showToast(`🍷 Sold Aged Cellar Vintages for +${earn} Zeny!`, '#fde047');
    updateHUD(); saveGame(); renderModal();
  }

  function claimBrioche() {
    const t = ensureTown();
    if (!t.built.bakery) { showToast('Build the Sanctuary Hearth Bakery first!', '#fda4af'); return; }
    if (t.briocheDay === state.day) { showToast('Already enjoyed today\'s fresh Brioche!', '#bae6fd'); return; }
    t.briocheDay = state.day;
    p1.hp = p1.maxHp; p2.hp = p2.maxHp; p1.mp = p1.maxMp; p2.mp = p2.maxMp;
    state.walkSpeed = 12.0; setTimeout(() => { state.walkSpeed = 10; }, 60000);
    Sound.levelUp();
    showToast('🥐 Fresh Bakery Brioche! Full HP/SP + 60s Swiftness!', '#fde047');
    updateHUD(); saveGame(); renderModal();
  }

  function hostFestival() {
    const t = ensureTown();
    if (!t.built.pavilion) { showToast('Build the Festival Lantern Pavilion first!', '#fda4af'); return; }
    const sIdx = (state.life && state.life.seasonIdx) || 0;
    if (t.festivalSeason === sIdx) { showToast('Already hosted a Pavilion Festival this season!', '#bae6fd'); return; }
    t.festivalSeason = sIdx;
    state.coins += 200;
    if (state.romance && state.romance.rp) {
      Object.keys(state.romance.rp).forEach(k => { state.romance.rp[k] += 35; });
    }
    Sound.levelUp();
    showToast('🏮 Pavilion Festival Hosted! +200Z & +1♥ with EVERY Villager!', '#f472b6');
    updateHUD(); saveGame(); renderModal();
  }

  // Triggered automatically every morning on Sleep!
  function onNewDayMorning() {
    const t = ensureTown();
    if (t.built.bakery) {
      state.coins += 65;
      showToast('🥐 Sanctuary Bakery Town Revenue: +65 Zeny!', '#fde047');
    }
    if (t.caskTimer > 0) {
      t.caskTimer = 0;
      if (t.caskItem === 'wine') t.iridescentWine = (t.iridescentWine || 0) + 1;
      else if (t.caskItem === 'cheese') t.agedCheese = (t.agedCheese || 0) + 1;
      t.caskItem = null;
    }
    // Spouse Morning Greeting & Gift!
    if (state.romance && state.romance.spouse) {
      const sp = state.romance.spouse;
      state.coins += 120;
      p1.hp = p1.maxHp; p2.hp = p2.maxHp;
      showToast(`💍 Good morning from ${sp.toUpperCase()}! Spouse gift: +120Z & Full Heart Warmth!`, '#f9a8d4');
    }
  }

  function playRival(id) {
    activeRival = RIVAL_DRAMAS.find(x => x.id === id) || null;
    rivalOutcome = null;
    renderModal();
  }

  function pickRivalChoice(idx) {
    if (!activeRival) return;
    const ch = activeRival.choices[idx];
    if (!ch) return;
    const t = ensureTown();
    t.seenRivals[activeRival.id] = true;
    if (state.romance && state.romance.rp) {
      Object.entries(ch.effects).forEach(([k, v]) => {
        state.romance.rp[k] = Math.max(0, (state.romance.rp[k] || 0) + v);
      });
    }
    if (ch.bonusCoins) state.coins += ch.bonusCoins;
    rivalOutcome = ch.outcome;
    Sound.levelUp();
    updateHUD(); saveGame(); renderModal();
  }

  function tick(dt, now) {
    buildProjectMeshes();
    const t = ensureTown();
    Object.entries(projectMeshes).forEach(([id, obj]) => {
      const on = !!t.built[id];
      obj.grp.visible = on;
      if (on) obj.sign.rotation.y = now * 2.2;
    });
    if (t.caskTimer > 0) {
      t.caskTimer = Math.max(0, t.caskTimer - dt);
      if (t.caskTimer === 0 && t.caskItem) {
        if (t.caskItem === 'wine') t.iridescentWine = (t.iridescentWine || 0) + 1;
        else t.agedCheese = (t.agedCheese || 0) + 1;
        showToast(`✨ Cellar Cask Finished! Ready to sell in Town Builder!`, '#e879f9');
        t.caskItem = null;
        saveGame();
      }
    }
  }

  function renderModal() {
    const t = ensureTown();
    document.querySelectorAll('.tb-tab-btn').forEach(btn => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle('ro-btn-gold', on);
      btn.classList.toggle('ro-btn', !on);
    });
    const body = document.getElementById('town-builder-body');
    if (!body) return;

    if (activeTab === 'build') {
      body.innerHTML = `
        <div class="space-y-1.5 mb-3">
          ${PROJECTS_DB.map(pr => {
            const done = !!t.built[pr.id];
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${done ? 'border-emerald-400/55' : 'border-amber-400/35'} rounded-lg px-2.5 py-2 text-[10px]">
              <div class="pr-2">
                <div class="font-bold ${done ? 'text-emerald-200' : 'text-amber-100'}">${done ? '✓ ' : '🏗 '}${pr.name}</div>
                <div class="text-[9px] text-cyan-300">${pr.perk}</div>
                ${!done ? `<div class="text-[9px] text-amber-300/90">Cost: ${pr.cost}Z · ${pr.shards}◆ ${pr.cores ? `· ${pr.cores}●` : ''}</div>` : ''}
              </div>
              <button type="button" ${done ? 'disabled' : `onclick="SkybloomTownBuilder.constructProject('${pr.id}')"`} class="shrink-0 px-2.5 py-1.5 ${done ? 'ro-btn opacity-55' : 'ro-btn-gold'} text-[9px] font-rpg font-bold">${done ? 'BUILT' : 'BUILD'}</button>
            </div>`;
          }).join('')}
        </div>
        <div class="bg-slate-950/80 border border-purple-400/40 rounded-lg p-2.5 text-[10px]">
          <div class="font-rpg font-bold text-purple-200 mb-1">🍷 Cellar Casks, Bakery &amp; Pavilion Actions</div>
          <div class="text-[9px] text-slate-300 mb-2">Iridescent Wine: <b>${t.iridescentWine||0}</b> (420Z) · Aged Cheese: <b>${t.agedCheese||0}</b> (310Z) ${t.caskTimer > 0 ? `· Aging ${Math.ceil(t.caskTimer)}s` : ''}</div>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" onclick="SkybloomTownBuilder.loadCask('wine')" class="py-1.5 ro-btn text-[9px] font-bold text-purple-200">Age Wine</button>
            <button type="button" onclick="SkybloomTownBuilder.loadCask('cheese')" class="py-1.5 ro-btn text-[9px] font-bold text-amber-200">Age Cheese</button>
            <button type="button" onclick="SkybloomTownBuilder.sellCellarGoods()" class="py-1.5 ro-btn-gold text-[9px] font-bold">Sell Vintages</button>
            <button type="button" onclick="SkybloomTownBuilder.claimBrioche()" class="py-1.5 ro-btn text-[9px] font-bold text-emerald-200">🥐 Daily Brioche</button>
          </div>
          <button type="button" onclick="SkybloomTownBuilder.hostFestival()" class="w-full mt-1.5 py-1.5 ro-btn text-[9px] font-rpg font-bold text-rose-200 border-rose-400/50">🏮 Host Pavilion Festival (+1♥ All &amp; +200Z)</button>
        </div>
      `;
    } else {
      if (activeRival) {
        const [pA, pB] = activeRival.cast;
        body.innerHTML = `
          <div class="bg-slate-950/90 border border-rose-400/55 rounded-xl p-3.5">
            <div class="flex items-center justify-center gap-4 mb-2">
              <canvas id="rival-port-a" width="56" height="56" class="rounded-lg"></canvas>
              <span class="font-rpg font-black text-rose-300 text-xs">♥ RIVAL ♥</span>
              <canvas id="rival-port-b" width="56" height="56" class="rounded-lg"></canvas>
            </div>
            <h3 class="font-rpg font-extrabold text-sm text-amber-200 text-center mb-1.5">${activeRival.title}</h3>
            <p class="text-[11px] text-slate-200 leading-relaxed mb-3">${rivalOutcome || activeRival.prompt}</p>
            ${rivalOutcome
              ? `<button type="button" onclick="SkybloomTownBuilder.closeRival()" class="w-full py-2 ro-btn-gold text-xs font-rpg font-extrabold">Back to Rival Drama</button>`
              : `<div class="flex flex-col gap-2">${activeRival.choices.map((c, i) => `<button type="button" onclick="SkybloomTownBuilder.pickRivalChoice(${i})" class="w-full text-left px-3 py-2 ro-btn text-[10px] font-semibold text-amber-100">${c.label}</button>`).join('')}</div>`
            }
          </div>
        `;
        setTimeout(() => {
          if (window.SkybloomTownDrama) {
            SkybloomTownDrama.drawNpcPortrait('rival-port-a', pA);
            SkybloomTownDrama.drawNpcPortrait('rival-port-b', pB);
          }
        }, 10);
        return;
      }

      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Playable rival romance sparks &amp; jealousy confrontations—encourage couples or step in yourself!</p>
        <div class="space-y-1.5">
          ${RIVAL_DRAMAS.map(r => {
            const seen = !!t.seenRivals[r.id];
            return `<div class="flex items-center justify-between bg-slate-950/75 border ${seen ? 'border-emerald-400/50' : 'border-rose-400/50'} rounded-lg px-2.5 py-2 text-[10px]">
              <div class="pr-2"><div class="font-bold text-amber-100">${r.title}</div><div class="text-[9px] text-slate-300">${r.summary}</div></div>
              <button type="button" onclick="SkybloomTownBuilder.playRival('${r.id}')" class="shrink-0 px-2.5 py-1.5 ${seen ? 'ro-btn' : 'ro-btn-gold'} text-[9px] font-rpg font-bold">${seen ? 'Replay' : 'Play ♥'}</button>
            </div>`;
          }).join('')}
        </div>
      `;
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.tb-tab-btn');
    if (tabBtn) { activeTab = tabBtn.dataset.tab; activeRival = null; Sound.click(); renderModal(); }
  });

  window.SkybloomTownBuilder = {
    ensureTown,
    constructProject,
    loadCask,
    sellCellarGoods,
    claimBrioche,
    hostFestival,
    onNewDayMorning,
    playRival,
    pickRivalChoice,
    closeRival() { activeRival = null; rivalOutcome = null; renderModal(); },
    tick,
    openModal() { openModal('town-builder-modal'); renderModal(); }
  };
})();

;

/* ====== MODULE: js/region-ashen-wastes.js ====== */
// Skybloom Chronicles — Pillar 4B: Region 4: The Ashen Wastes (Endgame Volcanic Frontier, Obsidian Forge & Chapters V–VII World Bosses)
(() => {
  const ASHEN_ORIGIN = { x: -145, y: 0, z: -110 };
  const ASHEN_RADIUS = 24;

  let ashenGroup = null;
  let ashenBuilt = false;
  let inAshen = false;
  let emberPoints = null;
  let bossRingMesh = null;
  let forgeFlame = null;
  let activeAshenEnemies = [];
  let savedReturnPos = null;

  const FORGE_RECIPES = [
    { id: 'obsidian_blade', name: 'Obsidian Greatsword', icon: '🗡️', desc: 'Rowan +28 ATK & +12% Crit', cores: 3, zeny: 800, atk: 28, matk: 0, hp: 30, mp: 0 },
    { id: 'cinder_staff', name: 'Cinderweave Staff', icon: '🔥', desc: 'Lyra +30 MATK & +45 Max SP', cores: 3, zeny: 800, atk: 0, matk: 30, hp: 20, mp: 45 },
    { id: 'sovereign_aegis', name: "Sovereign's Aegis", icon: '🛡️', desc: 'Party +120 Max HP & +18 DEF', cores: 4, zeny: 1200, atk: 8, matk: 8, hp: 120, mp: 20 }
  ];

  function ensureAshen() {
    if (!state.ashen) {
      state.ashen = {
        chapter: 5,          // 5 = Ember Rift, 6 = Molten Warden, 7 = Crown of Cinders, 8 = Ascendant Clear
        ashenCores: 0,
        wastesKills: 0,
        ignisDefeated: false,
        malakorDefeated: false,
        prestigeRank: 0,
        forged: []           // ids from FORGE_RECIPES
      };
    }
    if (!Array.isArray(state.ashen.forged)) state.ashen.forged = [];
    return state.ashen;
  }

  function getMythicBonuses() {
    const a = ensureAshen();
    let atk = 0, matk = 0, hp = 0, mp = 0;
    FORGE_RECIPES.forEach(r => {
      if (a.forged.includes(r.id)) {
        atk += r.atk; matk += r.matk; hp += r.hp; mp += r.mp;
      }
    });
    if (a.prestigeRank > 0) {
      atk += a.prestigeRank * 10;
      matk += a.prestigeRank * 10;
      hp += a.prestigeRank * 40;
    }
    return { atk, matk, hp, mp };
  }

  function buildAshenIsland() {
    if (ashenBuilt || typeof scene === 'undefined') return;
    ashenBuilt = true;
    ashenGroup = new THREE.Group();
    ashenGroup.position.set(ASHEN_ORIGIN.x, ASHEN_ORIGIN.y, ASHEN_ORIGIN.z);

    // Main volcanic basalt plateau
    const baseGeo = new THREE.CylinderGeometry(ASHEN_RADIUS, ASHEN_RADIUS * 0.78, 3.2, 24);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.92, metalness: 0.15 });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -1.6;
    baseMesh.receiveShadow = true;
    ashenGroup.add(baseMesh);

    // Glowing magma rim ring
    const lavaRim = new THREE.Mesh(
      new THREE.RingGeometry(ASHEN_RADIUS - 2.2, ASHEN_RADIUS + 0.4, 32),
      new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    lavaRim.rotation.x = -Math.PI / 2;
    lavaRim.position.y = 0.04;
    ashenGroup.add(lavaRim);

    // Scorched arena floor + Caldera boss rune ring
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(ASHEN_RADIUS - 2.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    ashenGroup.add(floor);
    if (typeof clickableGroundMeshes !== 'undefined') clickableGroundMeshes.push(floor);

    bossRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 7.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    bossRingMesh.rotation.x = -Math.PI / 2;
    bossRingMesh.position.set(0, 0.06, -5);
    ashenGroup.add(bossRingMesh);

    // 8 jagged obsidian basalt spires around the perimeter
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.35, metalness: 0.55, emissive: 0x7c2d12, emissiveIntensity: 0.25 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const dist = ASHEN_RADIUS - 4.2;
      const h = 4.5 + (i % 3) * 2.2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4, h, 5), spireMat);
      spire.position.set(Math.cos(ang) * dist, h * 0.5, Math.sin(ang) * dist);
      spire.rotation.y = ang;
      ashenGroup.add(spire);
    }

    // Obsidian Forge (Anvil + Brazier near south-west entry)
    const forgeBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.1, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.7 })
    );
    forgeBase.position.set(-8, 0.55, 10);
    ashenGroup.add(forgeBase);

    forgeFlame = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshBasicMaterial({ color: 0xfb923c })
    );
    forgeFlame.position.set(-8, 1.75, 10);
    ashenGroup.add(forgeFlame);

    // v19.2: Emissive forge flame only — avoids mid-game PointLight shader recompilation on Android GPUs

    // Return Airship Beacon (south-east entry)
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.7, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 })
    );
    beacon.position.set(8, 1.3, 11);
    ashenGroup.add(beacon);

    // Floating volcanic embers
    const emberCount = 48;
    const posArr = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * ASHEN_RADIUS * 1.6;
      posArr[i * 3 + 1] = Math.random() * 9 + 0.5;
      posArr[i * 3 + 2] = (Math.random() - 0.5) * ASHEN_RADIUS * 1.6;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    emberPoints = new THREE.Points(
      eGeo,
      new THREE.PointsMaterial({ color: 0xfb923c, size: 0.35, transparent: true, opacity: 0.9 })
    );
    ashenGroup.add(emberPoints);

    scene.add(ashenGroup);

    // Register walkable surface
    if (typeof surfaces !== 'undefined') {
      surfaces.push({
        type: 'circle',
        x: ASHEN_ORIGIN.x,
        z: ASHEN_ORIGIN.z,
        r: ASHEN_RADIUS - 1.5,
        y: ASHEN_ORIGIN.y,
        zone: 'Ashen Wastes',
        active: true
      });
    }
  }

  function clearAshenEnemies() {
    if (typeof enemies === 'undefined') return;
    activeAshenEnemies.forEach(e => {
      e.alive = false;
      if (e.sprite && e.sprite.group) { e.sprite.group.visible = false; if (typeof disposeObject3D === 'function') disposeObject3D(e.sprite.group); else if (typeof scene !== 'undefined') scene.remove(e.sprite.group); }
      if (e.sprite && e.sprite.shadow) { e.sprite.shadow.visible = false; if (typeof disposeObject3D === 'function') disposeObject3D(e.sprite.shadow); else if (typeof scene !== 'undefined') scene.remove(e.sprite.shadow); }
      if (e.telegraph) { if (typeof disposeObject3D === 'function') disposeObject3D(e.telegraph); else if (typeof scene !== 'undefined') scene.remove(e.telegraph); }
      if (e.barEl) { e.barEl.style.display = 'none'; if (e.barEl.remove) e.barEl.remove(); }
      const idx = enemies.indexOf(e);
      if (idx >= 0) enemies.splice(idx, 1);
    });
    activeAshenEnemies = [];
  }

  function spawnAshenEncounter(mode = 'patrol') {
    clearAshenEnemies();
    if (typeof spawnEnemy !== 'function') return;

    if (mode === 'patrol') {
      const spots = [
        { dx: -6, dz: -3, kind: 'knight', name: 'Obsidian Sentinel', hp: 220, atk: 24, gold: 85, xp: 55 },
        { dx: 6,  dz: -4, kind: 'wisp',  name: 'Magma Wyrm',        hp: 195, atk: 22, gold: 80, xp: 50 },
        { dx: 0,  dz: -10, kind: 'knight', name: 'Cinder Knight',    hp: 260, atk: 28, gold: 105, xp: 68 }
      ];
      spots.forEach(s => {
        const e = spawnEnemy(s.kind, ASHEN_ORIGIN.x + s.dx, ASHEN_ORIGIN.y, ASHEN_ORIGIN.z + s.dz);
        if (e) {
          e.name = s.name; e.maxHp = s.hp; e.hp = s.hp; e.atk = s.atk; e.gold = s.gold; e.xp = s.xp;
          e.isAshen = true; e.ashenRole = 'patrol';
          e.shieldMax = 4; e.shield = 4;
          activeAshenEnemies.push(e);
        }
      });
      showToast('🌋 Obsidian Sentinels emerge from the lava vents!', '#fb923c');
    } else if (mode === 'ignis') {
      const b = spawnEnemy(mode === 'malakor' ? 'boss3' : 'boss2', ASHEN_ORIGIN.x, ASHEN_ORIGIN.y, ASHEN_ORIGIN.z - 6);
      if (b) {
        b.name = 'Ignis-Vex, Molten Warden';
        b.maxHp = 950; b.hp = 950; b.atk = 38; b.gold = 1200; b.xp = 320;
        b.isAshen = true; b.ashenRole = 'ignis';
        b.shieldMax = 6; b.shield = 6;
        activeAshenEnemies.push(b);
      }
      if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
      showToast('🔥 WORLD BOSS: Ignis-Vex, the Molten Warden awakens!', '#f97316');
    } else if (mode === 'malakor') {
      const b = spawnEnemy(mode === 'malakor' ? 'boss3' : 'boss2', ASHEN_ORIGIN.x, ASHEN_ORIGIN.y, ASHEN_ORIGIN.z - 6);
      if (b) {
        b.name = 'Malakor, Ashen Sovereign';
        b.maxHp = 1650; b.hp = 1650; b.atk = 48; b.gold = 3000; b.xp = 650;
        b.isAshen = true; b.ashenRole = 'malakor'; b.enraged = false;
        b.shieldMax = 8; b.shield = 8;
        activeAshenEnemies.push(b);
      }
      if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
      showToast('👑 FINAL WORLD BOSS: Malakor, the Ashen Sovereign descends!', '#ef4444');
    }
  }

  function enterAshenWastes(fromNet = false) {
    buildAshenIsland();
    ensureAshen();
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('ashen');
    if (!inAshen) {
      savedReturnPos = { x: p1.pos.x, y: p1.pos.y, z: p1.pos.z };
    }
    inAshen = true;
    if (typeof closeAllModals === 'function') closeAllModals();
    p1.pos.set(ASHEN_ORIGIN.x, ASHEN_ORIGIN.y, ASHEN_ORIGIN.z + 13);
    p2.pos.set(ASHEN_ORIGIN.x + 2, ASHEN_ORIGIN.y, ASHEN_ORIGIN.z + 13.5);
    p1.moveTarget = null;
    if (typeof moveMarker !== 'undefined') moveMarker.visible = false;
    spawnAshenEncounter('patrol');
    if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
    showToast('🌋 Landed in Region 4: The Ashen Wastes!', '#fb923c');
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) {
      SkybloomCoop.broadcastWarp('ashen', 0);
    }
  }

  function leaveAshenWastes(fromNet = false) {
    if (!inAshen) return;
    inAshen = false;
    clearAshenEnemies();
    const ret = savedReturnPos || { x: 0, y: 0.4, z: 6 };
    p1.pos.set(ret.x, ret.y, ret.z);
    p2.pos.set(ret.x + 1.8, ret.y, ret.z + 1);
    p1.moveTarget = null;
    if (typeof closeAllModals === 'function') closeAllModals();
    showToast('✈️ Returned to Sanctuary Island.', '#67e8f9');
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) {
      SkybloomCoop.broadcastWarp('sanctuary', 0);
    }
  }

  function forgeMythic(id) {
    const a = ensureAshen();
    const rec = FORGE_RECIPES.find(r => r.id === id);
    if (!rec) return;
    if (a.forged.includes(id)) { showToast(`${rec.name} is already forged!`, '#fde68a'); return; }
    if (a.ashenCores < rec.cores || state.coins < rec.zeny) {
      showToast(`Need ${rec.cores} Ashen Cores & ${rec.zeny}Z!`, '#fda4af');
      return;
    }
    a.ashenCores -= rec.cores;
    state.coins -= rec.zeny;
    a.forged.push(id);
    if (typeof recalcStats === 'function') recalcStats();
    p1.hp = p1.maxHp; p2.hp = p2.maxHp;
    if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
    showToast(`⚒️ Forged ${rec.name}! Permanent mythic stats applied!`, '#fb923c');
    if (typeof updateHUD === 'function') updateHUD();
    if (typeof saveGame === 'function') saveGame();
    renderModal();
  }

  function onEnemyKilled(e) {
    if (!e || !e.isAshen) return;
    const a = ensureAshen();
    if (e.ashenRole === 'patrol') {
      a.wastesKills++;
      a.ashenCores++;
      spawnFloatingText('+1 ASHEN CORE', e.pos, '#fb923c', 16);
      if (a.chapter === 5 && a.wastesKills >= 5) {
        a.chapter = 6;
        state.coins += 600;
        if (typeof addXp === 'function') addXp(120);
        if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
        showToast('✦ Chapter V Complete! +600Z — Ignis-Vex unlocked in Ashen Menu!', '#fde047');
      }
    } else if (e.ashenRole === 'ignis') {
      a.ignisDefeated = true;
      a.ashenCores += 3;
      if (a.chapter <= 6) a.chapter = 7;
      if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
      showToast('🔥 Chapter VI Clear! Ignis-Vex defeated! +3 Ashen Cores — Challenge Malakor!', '#f97316');
    } else if (e.ashenRole === 'malakor') {
      a.malakorDefeated = true;
      a.ashenCores += 5;
      a.prestigeRank = (a.prestigeRank || 0) + 1;
      a.chapter = 8;
      if (typeof recalcStats === 'function') recalcStats();
      if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
      showToast(`👑 CHAPTER VII CLEAR! Malakor defeated — Ascendant Prestige Rank ${a.prestigeRank}!`, '#fde047');
    }
    if (typeof saveGame === 'function') saveGame();
  }

  function tryInteractNearby() {
    if (!inAshen) return false;
    const dForge = Math.hypot(p1.pos.x - (ASHEN_ORIGIN.x - 8), p1.pos.z - (ASHEN_ORIGIN.z + 10));
    if (dForge < 3.4) { openModal('ashen-modal'); return true; }
    const dBeacon = Math.hypot(p1.pos.x - (ASHEN_ORIGIN.x + 8), p1.pos.z - (ASHEN_ORIGIN.z + 11));
    if (dBeacon < 3.4) { leaveAshenWastes(); return true; }
    return false;
  }

  function renderModal() {
    const body = document.getElementById('ashen-modal-body');
    if (!body) return;
    const a = ensureAshen();
    const chLabel = a.chapter === 5 ? 'Ch. V: The Ember Rift'
      : a.chapter === 6 ? 'Ch. VI: Forge of the Fallen Star'
      : a.chapter === 7 ? 'Ch. VII: Crown of Cinders'
      : `Ascendant Endgame (Prestige ★${a.prestigeRank})`;

    body.innerHTML = `
      <div class="bg-gradient-to-r from-orange-950/90 to-red-950/80 border border-orange-400/40 rounded-lg p-3 mb-3">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-xs font-rpg font-extrabold text-orange-200">🌋 ${chLabel}</div>
            <div class="text-[10px] text-orange-100/80 mt-0.5">Ashen Cores: <b class="text-amber-300">${a.ashenCores}</b> · Wastes Foes Slain: <b>${a.wastesKills}/5</b> · Prestige: <b class="text-yellow-300">★${a.prestigeRank}</b></div>
          </div>
          ${inAshen
            ? `<button type="button" onclick="SkybloomAshen.leaveAshenWastes()" class="ro-btn px-2.5 py-1.5 text-[10px] font-bold text-cyan-200">✈️ Sanctuary</button>`
            : `<button type="button" onclick="SkybloomAshen.enterAshenWastes()" class="ro-btn-gold px-3 py-1.5 text-[10px] font-rpg font-extrabold">🌋 FLY HERE</button>`}
        </div>
      </div>

      <div class="mb-3">
        <div class="text-[10px] uppercase tracking-wider font-bold text-rose-300 mb-1.5">⚔️ World Boss Caldera Encounters</div>
        <div class="grid grid-cols-1 gap-1.5">
          <div class="bg-slate-950/75 border border-orange-400/30 rounded-lg p-2 flex items-center justify-between">
            <div>
              <div class="text-xs font-bold text-orange-200">Ch. V · Obsidian Patrol</div>
              <div class="text-[10px] text-slate-400">Sentinels & Magma Wyrms · Drops Ashen Cores</div>
            </div>
            <button type="button" onclick="SkybloomAshen.startEncounter('patrol')" class="ro-btn px-2.5 py-1 text-[10px] font-bold text-orange-200">SPAWN</button>
          </div>
          <div class="bg-slate-950/75 border border-amber-400/30 rounded-lg p-2 flex items-center justify-between">
            <div>
              <div class="text-xs font-bold text-amber-200">Ch. VI · Ignis-Vex, Molten Warden ${a.ignisDefeated ? '✅' : ''}</div>
              <div class="text-[10px] text-slate-400">950 HP · Shield 6 · +3 Cores & 1200Z</div>
            </div>
            <button type="button" onclick="SkybloomAshen.startEncounter('ignis')" class="ro-btn-gold px-2.5 py-1 text-[10px] font-rpg font-extrabold">${a.chapter >= 6 ? 'CHALLENGE' : 'LOCKED (Ch.V)'}</button>
          </div>
          <div class="bg-slate-950/75 border border-rose-500/40 rounded-lg p-2 flex items-center justify-between">
            <div>
              <div class="text-xs font-bold text-rose-200">Ch. VII · Malakor, Ashen Sovereign ${a.malakorDefeated ? '👑' : ''}</div>
              <div class="text-[10px] text-slate-400">1650 HP · Shield 8 · Phase-2 Rage · Unlocks Prestige</div>
            </div>
            <button type="button" onclick="SkybloomAshen.startEncounter('malakor')" class="ro-btn-gold px-2.5 py-1 text-[10px] font-rpg font-extrabold">${a.chapter >= 7 ? 'CHALLENGE' : 'LOCKED (Ch.VI)'}</button>
          </div>
        </div>
      </div>

      <div>
        <div class="text-[10px] uppercase tracking-wider font-bold text-amber-300 mb-1.5">⚒️ Obsidian Forge (Tier-4 Mythic Gear)</div>
        <div class="grid grid-cols-1 gap-1.5">
          ${FORGE_RECIPES.map(r => {
            const owned = a.forged.includes(r.id);
            return `<div class="bg-slate-950/75 border ${owned ? 'border-emerald-400/40' : 'border-white/10'} rounded-lg p-2 flex items-center justify-between">
              <div>
                <div class="text-xs font-bold ${owned ? 'text-emerald-300' : 'text-slate-100'}">${r.icon} ${r.name} ${owned ? '✓' : ''}</div>
                <div class="text-[10px] text-slate-400">${r.desc} · ${r.cores} Cores + ${r.zeny}Z</div>
              </div>
              <button type="button" onclick="SkybloomAshen.forgeMythic('${r.id}')" class="${owned ? 'ro-btn text-emerald-300' : 'ro-btn-gold'} px-2.5 py-1 text-[10px] font-rpg font-bold">${owned ? 'FORGED' : 'FORGE'}</button>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function startEncounter(mode) {
    const a = ensureAshen();
    if (mode === 'ignis' && a.chapter < 6) { showToast('Complete Chapter V (slay 5 Wastes foes) first!', '#fda4af'); return; }
    if (mode === 'malakor' && a.chapter < 7) { showToast('Defeat Ignis-Vex (Chapter VI) first!', '#fda4af'); return; }
    if (!inAshen) enterAshenWastes();
    else if (typeof closeAllModals === 'function') closeAllModals();
    spawnAshenEncounter(mode);
  }

  function tick(dt, now) {
    if (!ashenBuilt) buildAshenIsland();
    if (!inAshen) return;
    const zb = document.getElementById('zone-badge');
    if (zb) zb.textContent = '🌋 Ashen Wastes';

    if (forgeFlame) {
      forgeFlame.rotation.y = now * 2.4;
      forgeFlame.position.y = 1.75 + Math.sin(now * 4) * 0.14;
    }
    if (bossRingMesh) {
      bossRingMesh.rotation.z = now * 0.35;
    }
    if (emberPoints && emberPoints.geometry && emberPoints.geometry.attributes.position) {
      const arr = emberPoints.geometry.attributes.position.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] += dt * 1.4;
        if (arr[i] > 10) arr[i] = 0.4;
      }
      emberPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Malakor Phase-2 Cinder Rage check
    activeAshenEnemies.forEach(e => {
      if (e.alive && e.ashenRole === 'malakor' && !e.enraged && e.hp <= e.maxHp * 0.5) {
        e.enraged = true;
        e.atk = Math.round(e.atk * 1.28);
        e.shield = e.shieldMax;
        if (typeof spawnFloatingText === 'function') spawnFloatingText('🔥 CINDER RAGE! SHIELD RESTORED!', e.pos, '#ef4444', 18);
        if (typeof showToast === 'function') showToast('👑 Malakor enters Phase 2: Cinder Rage!', '#ef4444');
      }
    });
  }

  window.SkybloomAshen = {
    ensureAshen,
    getMythicBonuses,
    enterAshenWastes,
    leaveAshenWastes,
    startEncounter,
    forgeMythic,
    onEnemyKilled,
    tryInteractNearby,
    openModal: () => { openModal('ashen-modal'); renderModal(); },
    renderModal,
    tick,
    isInAshen: () => inAshen
  };
})();

;

/* ====== MODULE: js/world-map-vfx.js ====== */
// Skybloom Chronicles — Pillar 5: Full-Screen Interactive World & Region Map, Outfit/Armor Tints & Enhanced Spell VFX
(() => {
  const ISLAND_NODES = [
    { id: 'sanctuary',  name: 'Sanctuary Isle',       x: 0,    z: 0,    r: 18, col: '#4ade80', req: null,        tx: 0,    ty: 0.4, tz: 5 },
    { id: 'sunmeadow',  name: 'Sunmeadow Overlook',   x: 0,    z: 46,   r: 14, col: '#facc15', req: 'south',     tx: 0,    ty: -0.4, tz: 40 },
    { id: 'emberwood',  name: 'Emberwood Frontier',   x: 46,   z: 0,    r: 14, col: '#fb923c', req: 'east',      tx: 40,   ty: 0.4, tz: 0 },
    { id: 'watchtower', name: 'Whispering Watchtower',x: 46,   z: -46,  r: 13, col: '#a78bfa', req: 'ne',        tx: 42,   ty: 1.1, tz: -42 },
    { id: 'shrine',     name: 'Aether Shrine',        x: 0,    z: -46,  r: 14, col: '#38bdf8', req: 'north',     tx: 0,    ty: 0.7, tz: -40 },
    { id: 'spire',      name: 'Obsidian Spire',       x: -46,  z: 0,    r: 13, col: '#f87171', req: 'west',      tx: -40,  ty: 0.5, tz: 0 },
    { id: 'citadel',    name: 'Starfall Citadel',     x: 0,    z: -92,  r: 15, col: '#e879f9', req: 'farnorth',  tx: 0,    ty: 1.4, tz: -85 },
    { id: 'willow',     name: 'Willow Woods',         x: -44,  z: 44,   r: 13, col: '#34d399', req: 'southwest', tx: -40,  ty: 0.2, tz: 40 },
    { id: 'frostpeak',  name: 'Frostpeak Glacier',    x: -46,  z: -46,  r: 13, col: '#bae6fd', req: 'northwest', tx: -42,  ty: 0.8, tz: -42 },
    { id: 'sunspire',   name: 'Sunspire Summit',      x: -92,  z: 0,    r: 14, col: '#fde047', req: 'farwest',   tx: -86,  ty: 1.5, tz: 0 }
  ];

  const OUTFIT_TINTS = [
    { id: 'classic',  name: 'Classic Hero',     hex: 0xffffff, css: '#f8fafc', ring: 0xfde047 },
    { id: 'azure',    name: 'Aether Azure',     hex: 0xbae6fd, css: '#38bdf8', ring: 0x38bdf8 },
    { id: 'crimson',  name: 'Velvet Crimson',   hex: 0xfecdd3, css: '#fb7185', ring: 0xf43f5e },
    { id: 'emerald',  name: 'Verdant Ranger',   hex: 0xbbf7d0, css: '#4ade80', ring: 0x22c55e },
    { id: 'obsidian', name: 'Obsidian Knight',  hex: 0xd6d3d1, css: '#a8a29e', ring: 0xf97316 },
    { id: 'starfall', name: 'Starfall Gold',    hex: 0xfef08a, css: '#facc15', ring: 0xe879f9 }
  ];

  const VFX_THEMES = [
    { id: 'aether',   name: 'Classic Aether',   slash: 0xfde047, cast: 0x38bdf8, burst: 0x67e8f9, desc: 'Golden blade arcs & cerulean magic rings' },
    { id: 'inferno',  name: 'Solar Inferno',    slash: 0xf97316, cast: 0xef4444, burst: 0xfb923c, desc: 'Blazing magma slashes & ember shockwaves' },
    { id: 'aurora',   name: 'Frostfire Aurora', slash: 0x67e8f9, cast: 0x34d399, burst: 0xa7f3d0, desc: 'Glacial cyan trails & emerald aurora bursts' },
    { id: 'starfall', name: 'Void Starfall',    slash: 0xe879f9, cast: 0xa855f7, burst: 0xf0abfc, desc: 'Astral violet blades & cosmic nova rings' }
  ];

  const activeBursts = [];
  let p1AuraRing = null;
  let p2AuraRing = null;
  let aurasBuilt = false;

  function ensureP5() {
    if (!state.p5) {
      state.p5 = {
        rowanTint: 'classic',
        lyraTint: 'classic',
        vfxTheme: 'aether'
      };
    }
    return state.p5;
  }

  function getVfxTheme() {
    const p5 = ensureP5();
    return VFX_THEMES.find(v => v.id === p5.vfxTheme) || VFX_THEMES[0];
  }

  function ensureAuras() {
    if (aurasBuilt || typeof scene === 'undefined' || typeof THREE === 'undefined') return;
    aurasBuilt = true;
    const makeRing = (col) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.88, 24),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
      );
      m.rotation.x = -Math.PI / 2;
      scene.add(m);
      return m;
    };
    p1AuraRing = makeRing(0xfde047);
    p2AuraRing = makeRing(0x38bdf8);
    applyCosmetics();
  }

  function applyCosmetics() {
    const p5 = ensureP5();
    const rTint = OUTFIT_TINTS.find(t => t.id === p5.rowanTint) || OUTFIT_TINTS[0];
    const lTint = OUTFIT_TINTS.find(t => t.id === p5.lyraTint) || OUTFIT_TINTS[0];
    const vfx = getVfxTheme();

    if (typeof p1 !== 'undefined' && p1.sprite && p1.sprite.plane && p1.sprite.plane.material && p1.sprite.plane.material.color) {
      p1.sprite.plane.material.color.setHex(rTint.hex);
    }
    if (typeof p2 !== 'undefined' && p2.sprite && p2.sprite.plane && p2.sprite.plane.material && p2.sprite.plane.material.color) {
      p2.sprite.plane.material.color.setHex(lTint.hex);
    }
    if (p1AuraRing && p1AuraRing.material) p1AuraRing.material.color.setHex(rTint.ring);
    if (p2AuraRing && p2AuraRing.material) p2AuraRing.material.color.setHex(lTint.ring);

    if (typeof slashArc !== 'undefined' && slashArc && slashArc.material && slashArc.material.color) {
      slashArc.material.color.setHex(vfx.slash);
    }
    if (typeof castRing !== 'undefined' && castRing && castRing.material && castRing.material.color) {
      castRing.material.color.setHex(vfx.cast);
    }
  }

  function spawnShockwave(worldPos, colorHex, maxScale = 3.2) {
    if (typeof scene === 'undefined' || typeof THREE === 'undefined' || !worldPos) return;
    const col = colorHex || getVfxTheme().burst;
    if (window.AetherEngineV3 && AetherEngineV3.spawnShockwave3D) {
      AetherEngineV3.spawnShockwave3D(worldPos, col, maxScale);
      return;
    }
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(worldPos.x, (worldPos.y || 0) + 0.18, worldPos.z);
    scene.add(mesh);
    activeBursts.push({ mesh, life: 0.42, maxLife: 0.42, maxScale });
  }

  function isIslandUnlocked(node) {
    if (!node.req) return true;
    return typeof bridges !== 'undefined' && bridges[node.req] && !!bridges[node.req].unlocked;
  }

  function warpToIsland(islandId) {
    const node = ISLAND_NODES.find(n => n.id === islandId);
    if (!node) return;
    if (!isIslandUnlocked(node)) {
      showToast(`Unlock the bridge to ${node.name} first!`, '#fda4af');
      return;
    }
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('sanctuary');
    if (typeof closeAllModals === 'function') closeAllModals();
    p1.pos.set(node.tx, node.ty, node.tz);
    p2.pos.set(node.tx + 1.8, node.ty, node.tz + 1.2);
    p1.moveTarget = null;
    if (typeof moveMarker !== 'undefined') moveMarker.visible = false;
    spawnShockwave(p1.pos, getVfxTheme().burst, 4.0);
    if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
    showToast(`🗺️ Fast-traveled to ${node.name}!`, '#67e8f9');
    if (window.SkybloomCoop && SkybloomCoop.broadcastWarp) SkybloomCoop.broadcastWarp('sanctuary', 0);
  }

  function drawWorldMapCanvas() {
    const canvas = document.getElementById('world-map-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;

    // Deep sky sea backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = 0; gy < H; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    // World bounds: x in [-115, 70], z in [-115, 70]
    const toX = (wx) => ((wx + 115) / 185) * (W - 44) + 22;
    const toY = (wz) => ((wz + 115) / 185) * (H - 40) + 20;

    // Draw bridge connections from Sanctuary
    const links = [
      ['sanctuary','sunmeadow','south'], ['sanctuary','emberwood','east'], ['emberwood','watchtower','ne'],
      ['sanctuary','shrine','north'], ['sanctuary','spire','west'], ['shrine','citadel','farnorth'],
      ['sanctuary','willow','southwest'], ['spire','frostpeak','northwest'], ['spire','sunspire','farwest']
    ];
    links.forEach(([aId, bId, req]) => {
      const a = ISLAND_NODES.find(n => n.id === aId);
      const b = ISLAND_NODES.find(n => n.id === bId);
      const unlocked = typeof bridges !== 'undefined' && bridges[req] && bridges[req].unlocked;
      ctx.strokeStyle = unlocked ? 'rgba(250, 204, 21, 0.7)' : 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = unlocked ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(toX(a.x), toY(a.z));
      ctx.lineTo(toX(b.x), toY(b.z));
      ctx.stroke();
    });

    // Draw islands
    ISLAND_NODES.forEach(n => {
      const cx = toX(n.x), cy = toY(n.z);
      const unlocked = isIslandUnlocked(n);
      ctx.beginPath();
      ctx.arc(cx, cy, n.id === 'sanctuary' ? 14 : 10, 0, Math.PI * 2);
      ctx.fillStyle = unlocked ? n.col : '#334155';
      ctx.globalAlpha = unlocked ? 0.85 : 0.45;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = unlocked ? '#fef08a' : '#64748b';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = unlocked ? '#f8fafc' : '#94a3b8';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.name.split(' ')[0], cx, cy + 20);
    });

    // Draw live NPC pins
    if (window.SkybloomRomance && typeof SkybloomRomance.getWorldNpcs === 'function') {
      SkybloomRomance.getWorldNpcs().forEach(item => {
        const nx = toX(item.sprite.group.position.x);
        const ny = toY(item.sprite.group.position.z);
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fda4af';
        ctx.fill();
      });
    }

    // Draw Rowan & Lyra pins (if on Archipelago)
    const inSpecial = (window.SkybloomRegions && SkybloomRegions.isInMine())
      || (window.SkybloomCity && SkybloomCity.isInCity())
      || (window.SkybloomAshen && SkybloomAshen.isInAshen());
    if (!inSpecial && typeof p1 !== 'undefined') {
      const px = toX(p1.pos.x), py = toY(p1.pos.z);
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047'; ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  function renderWorldMapModal() {
    const body = document.getElementById('world-map-body');
    if (!body) return;
    const phase = window.SkybloomSchedules && SkybloomSchedules.getPhase ? SkybloomSchedules.getPhase() : 'morning';
    const phaseText = phase === 'tavern' ? '🍷 Tavern Night (NPCs at Sunmeadow)'
      : phase === 'plaza' ? '☀ Afternoon (NPCs at Sanctuary Plaza)'
      : '🌅 Morning (NPCs at Home)';

    body.innerHTML = `
      <div class="text-[10px] text-amber-200/90 mb-2 flex items-center justify-between">
        <span>Tap any unlocked island or region below to fast-travel</span>
        <span class="text-rose-200 font-bold">${phaseText}</span>
      </div>
      <div class="rounded-lg overflow-hidden border border-amber-400/40 mb-2.5 bg-slate-950">
        <canvas id="world-map-canvas" width="400" height="220" class="w-full h-auto block"></canvas>
      </div>
      <div class="text-[10px] uppercase tracking-wider font-bold text-cyan-300 mb-1">✈️ 4 Major Regions (One-Tap Flight)</div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-2.5">
        <button type="button" onclick="SkybloomMapVFX.warpToIsland('sanctuary')" class="ro-btn py-1.5 text-[10px] font-bold text-emerald-200">🏝️ Sanctuary</button>
        <button type="button" onclick="SkybloomRegions.enterCrystalDepths(1)" class="ro-btn py-1.5 text-[10px] font-bold text-purple-200">⛏️ Depths</button>
        <button type="button" onclick="SkybloomCity.enterPortAurelia()" class="ro-btn py-1.5 text-[10px] font-bold text-amber-200">🏙️ Aurelia</button>
        <button type="button" onclick="SkybloomAshen.enterAshenWastes()" class="ro-btn py-1.5 text-[10px] font-bold text-orange-200">🌋 Wastes</button>
      </div>
      <div class="text-[10px] uppercase tracking-wider font-bold text-amber-300 mb-1">🏝️ Archipelago Islands</div>
      <div class="grid grid-cols-2 gap-1.5">
        ${ISLAND_NODES.map(n => {
          const ok = isIslandUnlocked(n);
          return `<button type="button" onclick="SkybloomMapVFX.warpToIsland('${n.id}')" class="ro-btn px-2 py-1.5 text-left text-[10px] flex items-center justify-between ${ok ? 'text-slate-100' : 'opacity-45 text-slate-400'}">
            <span><span style="color:${n.col}">●</span> ${n.name}</span>
            <span class="text-[9px] font-bold ${ok ? 'text-emerald-300' : 'text-slate-500'}">${ok ? 'GO' : '🔒'}</span>
          </button>`;
        }).join('')}
      </div>
    `;
    drawWorldMapCanvas();
  }

  function renderWardrobeModal() {
    const body = document.getElementById('wardrobe-body');
    if (!body) return;
    const p5 = ensureP5();
    body.innerHTML = `
      <div class="mb-3">
        <div class="text-[10px] uppercase tracking-wider font-bold text-amber-300 mb-1.5">🛡️ Rowan Armor & Cloak Tint</div>
        <div class="grid grid-cols-3 gap-1.5">
          ${OUTFIT_TINTS.map(t => `
            <button type="button" onclick="SkybloomMapVFX.setTint('rowan','${t.id}')" class="ro-btn p-2 text-[10px] font-bold flex items-center gap-1.5 ${p5.rowanTint === t.id ? 'border-amber-300 text-amber-200 bg-amber-500/20' : 'text-slate-200'}">
              <span class="w-3 h-3 rounded-full inline-block border border-white/40" style="background:${t.css}"></span>
              <span class="truncate">${t.name}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="mb-3">
        <div class="text-[10px] uppercase tracking-wider font-bold text-cyan-300 mb-1.5">✨ Lyra Robe & Aura Tint</div>
        <div class="grid grid-cols-3 gap-1.5">
          ${OUTFIT_TINTS.map(t => `
            <button type="button" onclick="SkybloomMapVFX.setTint('lyra','${t.id}')" class="ro-btn p-2 text-[10px] font-bold flex items-center gap-1.5 ${p5.lyraTint === t.id ? 'border-cyan-300 text-cyan-200 bg-cyan-500/20' : 'text-slate-200'}">
              <span class="w-3 h-3 rounded-full inline-block border border-white/40" style="background:${t.css}"></span>
              <span class="truncate">${t.name}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div>
        <div class="text-[10px] uppercase tracking-wider font-bold text-fuchsia-300 mb-1.5">⚡ Combat & Spell VFX Theme</div>
        <div class="grid grid-cols-1 gap-1.5">
          ${VFX_THEMES.map(v => `
            <button type="button" onclick="SkybloomMapVFX.setVfxTheme('${v.id}')" class="ro-btn p-2 text-left flex items-center justify-between ${p5.vfxTheme === v.id ? 'border-fuchsia-400 bg-fuchsia-500/20' : ''}">
              <div>
                <div class="text-xs font-bold text-slate-100">${v.name}</div>
                <div class="text-[10px] text-slate-400">${v.desc}</div>
              </div>
              <span class="text-[10px] font-rpg font-bold ${p5.vfxTheme === v.id ? 'text-fuchsia-300' : 'text-slate-500'}">${p5.vfxTheme === v.id ? 'ACTIVE' : 'SELECT'}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function setTint(who, tintId) {
    const p5 = ensureP5();
    if (who === 'rowan') p5.rowanTint = tintId;
    else p5.lyraTint = tintId;
    applyCosmetics();
    const pos = who === 'rowan' ? p1.pos : p2.pos;
    spawnShockwave(pos, (OUTFIT_TINTS.find(t => t.id === tintId) || OUTFIT_TINTS[0]).ring, 2.5);
    if (typeof Sound !== 'undefined' && Sound.click) Sound.click();
    if (typeof saveGame === 'function') saveGame();
    renderWardrobeModal();
  }

  function setVfxTheme(themeId) {
    const p5 = ensureP5();
    p5.vfxTheme = themeId;
    applyCosmetics();
    spawnShockwave(p1.pos, getVfxTheme().burst, 3.6);
    if (typeof Sound !== 'undefined' && Sound.cast) Sound.cast();
    showToast(`⚡ Spell VFX set to ${getVfxTheme().name}!`, '#f0abfc');
    if (typeof saveGame === 'function') saveGame();
    renderWardrobeModal();
  }

  function tick(dt, now) {
    ensureAuras();
    if (p1AuraRing && typeof p1 !== 'undefined') {
      p1AuraRing.position.set(p1.pos.x, p1.pos.y + 0.06, p1.pos.z);
      p1AuraRing.rotation.z = now * 0.9;
    }
    if (p2AuraRing && typeof p2 !== 'undefined') {
      p2AuraRing.visible = !!(typeof state !== 'undefined' && state.coop);
      p2AuraRing.position.set(p2.pos.x, p2.pos.y + 0.06, p2.pos.z);
      p2AuraRing.rotation.z = -now * 0.9;
    }
    for (let i = activeBursts.length - 1; i >= 0; i--) {
      const b = activeBursts[i];
      b.life -= dt;
      const t = 1 - Math.max(0, b.life / b.maxLife);
      const sc = 1 + t * b.maxScale;
      b.mesh.scale.set(sc, sc, sc);
      b.mesh.material.opacity = Math.max(0, (1 - t) * 0.85);
      if (b.life <= 0) {
        if (typeof scene !== 'undefined') scene.remove(b.mesh);
        if (b.mesh.geometry && b.mesh.geometry.dispose) b.mesh.geometry.dispose();
        if (b.mesh.material && b.mesh.material.dispose) b.mesh.material.dispose();
        activeBursts.splice(i, 1);
      }
    }
  }

  // Tap top-right minimap box to open full-screen interactive World Map
  const mm = document.getElementById('minimap-canvas');
  if (mm) {
    mm.style.cursor = 'pointer';
    mm.addEventListener('click', () => {
      if (typeof openModal === 'function') openModal('world-map-modal');
    });
  }

  window.SkybloomMapVFX = {
    ensureP5,
    applyCosmetics,
    spawnShockwave,
    warpToIsland,
    setTint,
    setVfxTheme,
    openWorldMap: () => { openModal('world-map-modal'); renderWorldMapModal(); },
    openWardrobe: () => { openModal('wardrobe-modal'); renderWardrobeModal(); },
    renderWorldMapModal,
    renderWardrobeModal,
    tick
  };
})();

;

/* ====== MODULE: js/raids-sky-spire.js ====== */
// Skybloom Chronicles — Pillar 6: 100-Floor Endless Sky Spire, 2-Player Co-op Raids & Tier-5 Raid Armor Sets
(() => {
  const SPIRE_ORIGIN = { x: 145, y: 8, z: -110 };
  const SPIRE_RADIUS = 22;

  let spireGroup = null;
  let spireBuilt = false;
  let inSpire = false;
  let currentFloor = 1;
  let activeRaidId = null;
  let floorCleared = false;
  let haloRing = null;
  let activeSpireEnemies = [];
  let savedReturnPos = null;
  let regenAccum = 0;

  const RAIDS = [
    { id: 'leviathan', name: 'Twin-Star Leviathan',      recLv: 8,  hp: 820,  atk: 30, shield: 6,  crests: 4,  zeny: 900,  xp: 260, type: 'boss2', desc: 'Tidal astral wyrm · Weak to Dual Techs' },
    { id: 'seraphim',  name: 'Crimson Seraphim Council', recLv: 14, hp: 1350, atk: 42, shield: 8,  crests: 7,  zeny: 1800, xp: 480, type: 'boss2', desc: 'Radiant sky guardians · High magic burst' },
    { id: 'eclipse',   name: 'Astral Eclipse Dragon',    recLv: 20, hp: 2200, atk: 54, shield: 10, crests: 12, zeny: 3500, xp: 850, type: 'boss3', desc: 'Enrages at 40% HP · Drops 12 Raid Crests' }
  ];

  const RAID_SETS = [
    { id: 'valkyrie',  name: 'Valkyrie Aegis Set',       icon: '🪽', crests: 6,  zeny: 1200, atk: 22, matk: 8,  hp: 160, mp: 20, regen: 4, desc: '+160 HP, +22 ATK & +4 HP/s Regen' },
    { id: 'weaver',    name: 'Astral Weaver Set',        icon: '🌌', crests: 6,  zeny: 1200, atk: 8,  matk: 34, hp: 90,  mp: 110, regen: 2, desc: '+110 SP, +34 MATK & Rapid BP Charge' },
    { id: 'twinflame', name: 'Sovereign Twin-Flame Set', icon: '🔥', crests: 10, zeny: 2200, atk: 28, matk: 28, hp: 200, mp: 60,  regen: 5, desc: '+200 HP, +28 ATK/MATK & -30% Dual CD' }
  ];

  const MILESTONE_BOSSES = [
    'Aether Valkyrie', 'Tempest Behemoth', 'Solaris Archon', 'Obsidian Titan', 'Starlight Hydra',
    'Eclipse Warden', 'Celestial Wyrm', 'Void Sovereign', 'Astral Seraph', 'Chronos, Weaver of Skies'
  ];

  function ensureSpire() {
    if (!state.spire) {
      state.spire = {
        maxFloor: 1,
        highestCleared: 0,
        raidTokens: 0,
        raidsCleared: {},
        setsOwned: [],
        equippedSet: null
      };
    }
    if (!Array.isArray(state.spire.setsOwned)) state.spire.setsOwned = [];
    if (!state.spire.raidsCleared) state.spire.raidsCleared = {};
    return state.spire;
  }

  function getSetBonuses() {
    const sp = ensureSpire();
    const s = RAID_SETS.find(x => x.id === sp.equippedSet);
    if (!s) return { atk: 0, matk: 0, hp: 0, mp: 0, regen: 0, dualCdMult: 1 };
    return {
      atk: s.atk,
      matk: s.matk,
      hp: s.hp,
      mp: s.mp,
      regen: s.regen || 0,
      dualCdMult: s.id === 'twinflame' ? 0.7 : 1
    };
  }

  function buildSpireArena() {
    if (spireBuilt || typeof scene === 'undefined' || typeof THREE === 'undefined') return;
    spireBuilt = true;

    spireGroup = new THREE.Group();
    spireGroup.position.set(SPIRE_ORIGIN.x, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z);

    // Marble astral colosseum deck
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(SPIRE_RADIUS, SPIRE_RADIUS * 0.82, 2.8, 24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75, metalness: 0.2 })
    );
    deck.position.y = -1.4;
    deck.receiveShadow = true;
    spireGroup.add(deck);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(SPIRE_RADIUS - 1.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.85, metalness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.03;
    floor.receiveShadow = true;
    spireGroup.add(floor);
    if (typeof clickableGroundMeshes !== 'undefined') clickableGroundMeshes.push(floor);

    // Glowing gold/violet astral halo ring (zero extra PointLights for Android GPU safety)
    haloRing = new THREE.Mesh(
      new THREE.RingGeometry(8.5, 9.4, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.set(0, 0.07, -2);
    spireGroup.add(haloRing);

    // 8 celestial marble pillars with glowing gold caps
    const pilMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5, metalness: 0.25 });
    const capMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const dist = SPIRE_RADIUS - 2.4;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 7.2, 8), pilMat);
      pil.position.set(Math.cos(ang) * dist, 3.6, Math.sin(ang) * dist);
      spireGroup.add(pil);
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), capMat);
      cap.position.set(Math.cos(ang) * dist, 7.8, Math.sin(ang) * dist);
      spireGroup.add(cap);
    }

    scene.add(spireGroup);
    if (typeof walkableSurfaces !== 'undefined') {
      walkableSurfaces.push({
        id: 'sky_spire_arena',
        type: 'rect',
        minX: SPIRE_ORIGIN.x - SPIRE_RADIUS + 2,
        maxX: SPIRE_ORIGIN.x + SPIRE_RADIUS - 2,
        minZ: SPIRE_ORIGIN.z - SPIRE_RADIUS + 2,
        maxZ: SPIRE_ORIGIN.z + SPIRE_RADIUS - 2,
        topY: SPIRE_ORIGIN.y,
        active: true
      });
    }
  }

  function clearSpireEnemies() {
    if (typeof enemies === 'undefined') return;
    activeSpireEnemies.forEach(e => {
      e.alive = false;
      if (e.sprite && e.sprite.group) { e.sprite.group.visible = false; if (typeof disposeObject3D === 'function') disposeObject3D(e.sprite.group); else if (typeof scene !== 'undefined') scene.remove(e.sprite.group); }
      if (e.sprite && e.sprite.shadow) { e.sprite.shadow.visible = false; if (typeof disposeObject3D === 'function') disposeObject3D(e.sprite.shadow); else if (typeof scene !== 'undefined') scene.remove(e.sprite.shadow); }
      if (e.telegraph) { if (typeof disposeObject3D === 'function') disposeObject3D(e.telegraph); else if (typeof scene !== 'undefined') scene.remove(e.telegraph); }
      if (e.barEl) { e.barEl.style.display = 'none'; if (e.barEl.remove) e.barEl.remove(); }
      const idx = enemies.indexOf(e);
      if (idx >= 0) enemies.splice(idx, 1);
    });
    activeSpireEnemies = [];
  }

  function spawnFloorEncounter(floor) {
    clearSpireEnemies();
    floorCleared = false;
    activeRaidId = null;
    currentFloor = Math.max(1, Math.min(100, floor));
    if (typeof spawnEnemy !== 'function') return;

    const scale = 1 + (currentFloor - 1) * 0.14;
    const isBossFloor = currentFloor % 10 === 0;

    if (isBossFloor) {
      const bIdx = Math.min(MILESTONE_BOSSES.length - 1, Math.floor(currentFloor / 10) - 1);
      const b = spawnEnemy(currentFloor >= 50 ? 'boss3' : 'boss2', SPIRE_ORIGIN.x, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z - 5);
      if (b) {
        b.name = `Fl.${currentFloor} ${MILESTONE_BOSSES[bIdx]}`;
        b.maxHp = Math.round(420 * scale);
        b.hp = b.maxHp;
        b.atk = Math.round(20 + currentFloor * 0.45);
        b.gold = Math.round(220 + currentFloor * 18);
        b.xp = Math.round(120 + currentFloor * 12);
        b.isSpire = true;
        b.spireBoss = true;
        b.shieldMax = Math.min(10, 4 + Math.floor(currentFloor / 20));
        b.shield = b.shieldMax;
        activeSpireEnemies.push(b);
      }
      showToast(`🏰 Sky Spire Floor ${currentFloor} BOSS: ${MILESTONE_BOSSES[bIdx]}!`, '#facc15');
    } else {
      const spots = [
        { dx: -6, dz: -4, t: 'knight', n: `Spire Sentinel Fl.${currentFloor}` },
        { dx: 6,  dz: -4, t: 'wisp',   n: `Astral Wraith Fl.${currentFloor}` },
        { dx: 0,  dz: -9, t: 'knight', n: `Sky Lancer Fl.${currentFloor}` }
      ];
      spots.forEach(s => {
        const e = spawnEnemy(s.t, SPIRE_ORIGIN.x + s.dx, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z + s.dz);
        if (e) {
          e.name = s.n;
          e.maxHp = Math.round(115 * scale);
          e.hp = e.maxHp;
          e.atk = Math.round(13 + currentFloor * 0.3);
          e.gold = Math.round(45 + currentFloor * 5);
          e.xp = Math.round(32 + currentFloor * 3);
          e.isSpire = true;
          e.shieldMax = 3;
          e.shield = 3;
          activeSpireEnemies.push(e);
        }
      });
      showToast(`🏰 Sky Spire Floor ${currentFloor}/100 — Defeat all guardians!`, '#67e8f9');
    }
  }

  function enterSpire(floor = null, fromNet = false) {
    buildSpireArena();
    const sp = ensureSpire();
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('spire');
    if (!inSpire) savedReturnPos = { x: p1.pos.x, y: p1.pos.y, z: p1.pos.z };
    inSpire = true;
    if (typeof closeAllModals === 'function') closeAllModals();
    p1.pos.set(SPIRE_ORIGIN.x, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z + 11);
    p2.pos.set(SPIRE_ORIGIN.x + 2, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z + 11.5);
    p1.moveTarget = null;
    if (typeof moveMarker !== 'undefined') moveMarker.visible = false;
    const targetFl = floor || sp.maxFloor || 1;
    spawnFloorEncounter(targetFl);
    if (window.SkybloomMapVFX) SkybloomMapVFX.spawnShockwave(p1.pos, 0xfacc15, 4.0);
    if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) {
      SkybloomCoop.broadcastWarp('spire', targetFl);
    }
  }

  function startRaid(raidId, fromNet = false) {
    const r = RAIDS.find(x => x.id === raidId);
    if (!r) return;
    buildSpireArena();
    if (typeof leaveAllSpecialRegions === 'function') leaveAllSpecialRegions('spire');
    if (!inSpire) savedReturnPos = { x: p1.pos.x, y: p1.pos.y, z: p1.pos.z };
    inSpire = true;
    activeRaidId = raidId;
    floorCleared = false;
    if (typeof closeAllModals === 'function') closeAllModals();
    p1.pos.set(SPIRE_ORIGIN.x, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z + 11);
    p2.pos.set(SPIRE_ORIGIN.x + 2, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z + 11.5);
    p1.moveTarget = null;
    clearSpireEnemies();

    if (typeof spawnEnemy === 'function') {
      const b = spawnEnemy(r.type, SPIRE_ORIGIN.x, SPIRE_ORIGIN.y, SPIRE_ORIGIN.z - 5);
      if (b) {
        b.name = r.name;
        b.maxHp = r.hp; b.hp = r.hp; b.atk = r.atk; b.gold = r.zeny; b.xp = r.xp;
        b.isSpire = true; b.raidId = r.id; b.enraged = false;
        b.shieldMax = r.shield; b.shield = r.shield;
        activeSpireEnemies.push(b);
      }
    }
    if (window.SkybloomMapVFX) SkybloomMapVFX.spawnShockwave(p1.pos, 0xe879f9, 4.2);
    if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
    showToast(`⚔️ CO-OP RAID: ${r.name} — Use Dual Techs to shatter 3 Shields!`, '#f0abfc');
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) {
      SkybloomCoop.broadcastWarp('spire', 100);
    }
  }

  function leaveSpire(fromNet = false) {
    if (!inSpire) return;
    inSpire = false;
    activeRaidId = null;
    clearSpireEnemies();
    const ret = savedReturnPos || { x: 0, y: 0.4, z: 6 };
    p1.pos.set(ret.x, ret.y, ret.z);
    p2.pos.set(ret.x + 1.8, ret.y, ret.z + 1);
    p1.moveTarget = null;
    if (typeof closeAllModals === 'function') closeAllModals();
    showToast('✈️ Returned from the Sky Spire.', '#67e8f9');
    if (!fromNet && window.SkybloomCoop && SkybloomCoop.broadcastWarp) {
      SkybloomCoop.broadcastWarp('sanctuary', 0);
    }
  }

  function ascendNextFloor() {
    if (!inSpire) { enterSpire(); return; }
    if (!floorCleared) { showToast('Clear the current floor first!', '#fda4af'); return; }
    if (currentFloor >= 100) { showToast('👑 You conquered Floor 100 of the Sky Spire!', '#fde047'); return; }
    spawnFloorEncounter(currentFloor + 1);
  }

  function onDualTechUsed() {
    if (!inSpire) return;
    activeSpireEnemies.forEach(e => {
      if (e.alive && e.boss) {
        if (typeof e.shield === 'number' && e.shield > 0) {
          e.shield = Math.max(0, e.shield - 3);
        }
        const bonus = Math.round((p1.atk + p2.atk) * 1.4);
        if (typeof damageEnemy === 'function') damageEnemy(e, bonus, true);
        spawnFloatingText('⚡ CO-OP RESONANCE! -3 SHIELD', e.pos, '#f0abfc', 17);
      }
    });
  }

  function onEnemyKilled(e) {
    if (!e || !e.isSpire) return;
    const sp = ensureSpire();
    if (e.raidId) {
      const r = RAIDS.find(x => x.id === e.raidId);
      if (r) {
        sp.raidTokens += r.crests;
        sp.raidsCleared[r.id] = (sp.raidsCleared[r.id] || 0) + 1;
        floorCleared = true;
        if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
        showToast(`🏆 RAID CLEARED: ${r.name}! +${r.crests} Raid Crests!`, '#fde047');
      }
    } else {
      const remaining = activeSpireEnemies.filter(x => x.alive).length;
      if (remaining === 0) {
        floorCleared = true;
        if (currentFloor > sp.highestCleared) sp.highestCleared = currentFloor;
        const nextFl = Math.min(100, currentFloor + 1);
        if (nextFl > sp.maxFloor) sp.maxFloor = nextFl;
        const crestGain = currentFloor % 10 === 0 ? 3 : 1;
        sp.raidTokens += crestGain;
        if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
        showToast(`🏰 Floor ${currentFloor} Clear! +${crestGain} Raid Crest${crestGain > 1 ? 's' : ''} — Open Spire Menu to Ascend!`, '#6ee7b7');
      }
    }
    if (typeof saveGame === 'function') saveGame();
  }

  function craftOrEquipSet(setId) {
    const sp = ensureSpire();
    const s = RAID_SETS.find(x => x.id === setId);
    if (!s) return;
    if (!sp.setsOwned.includes(setId)) {
      if (sp.raidTokens < s.crests || state.coins < s.zeny) {
        showToast(`Need ${s.crests} Raid Crests & ${s.zeny}Z!`, '#fda4af');
        return;
      }
      sp.raidTokens -= s.crests;
      state.coins -= s.zeny;
      sp.setsOwned.push(setId);
      if (typeof Sound !== 'undefined' && Sound.fanfare) Sound.fanfare();
      showToast(`🛡️ Crafted & Equipped ${s.name}!`, '#fde047');
    } else {
      if (typeof Sound !== 'undefined' && Sound.click) Sound.click();
      showToast(`Equipped ${s.name}!`, '#67e8f9');
    }
    sp.equippedSet = setId;
    if (typeof recalcStats === 'function') recalcStats();
    p1.hp = Math.min(p1.maxHp, p1.hp + 80);
    p2.hp = Math.min(p2.maxHp, p2.hp + 80);
    if (typeof updateHUD === 'function') updateHUD();
    if (typeof saveGame === 'function') saveGame();
    renderModal();
  }

  function renderModal() {
    const body = document.getElementById('spire-modal-body');
    if (!body) return;
    const sp = ensureSpire();
    const checkpoints = [1];
    for (let fl = 10; fl <= sp.maxFloor; fl += 10) checkpoints.push(fl);

    body.innerHTML = `
      <div class="bg-gradient-to-r from-indigo-950/90 to-purple-950/80 border border-indigo-400/45 rounded-lg p-3 mb-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-xs font-rpg font-extrabold text-indigo-200">🏰 100-Floor Endless Sky Spire</div>
            <div class="text-[10px] text-indigo-100/80 mt-0.5">Best Floor: <b class="text-amber-300">${sp.highestCleared}/100</b> · Raid Crests: <b class="text-fuchsia-300">${sp.raidTokens}</b></div>
          </div>
          <div class="flex gap-1.5">
            ${inSpire && floorCleared && !activeRaidId ? `<button type="button" onclick="SkybloomSpire.ascendNextFloor()" class="ro-btn-gold px-2.5 py-1.5 text-[10px] font-rpg font-extrabold">⬆ Fl.${Math.min(100, currentFloor + 1)}</button>` : ''}
            ${inSpire
              ? `<button type="button" onclick="SkybloomSpire.leaveSpire()" class="ro-btn px-2.5 py-1.5 text-[10px] font-bold text-cyan-200">✈️ Exit</button>`
              : `<button type="button" onclick="SkybloomSpire.enterSpire(${sp.maxFloor})" class="ro-btn-gold px-3 py-1.5 text-[10px] font-rpg font-extrabold">ENTER Fl.${sp.maxFloor}</button>`}
          </div>
        </div>
        <div class="flex flex-wrap gap-1 mt-2">
          ${checkpoints.map(fl => `<button type="button" onclick="SkybloomSpire.enterSpire(${fl})" class="ro-btn px-2 py-0.5 text-[9px] font-bold text-amber-200">Fl.${fl}</button>`).join('')}
        </div>
      </div>

      <div class="mb-3">
        <div class="text-[10px] uppercase tracking-wider font-bold text-fuchsia-300 mb-1.5">⚔️ 2-Player Co-op Raids (Dual Techs Break 3 Shields!)</div>
        <div class="grid grid-cols-1 gap-1.5">
          ${RAIDS.map(r => {
            const clears = sp.raidsCleared[r.id] || 0;
            return `<div class="bg-slate-950/75 border border-fuchsia-400/30 rounded-lg p-2 flex items-center justify-between gap-2">
              <div>
                <div class="text-xs font-bold text-fuchsia-200">${r.name} ${clears > 0 ? `<span class="text-emerald-300 text-[9px]">(×${clears})</span>` : ''}</div>
                <div class="text-[10px] text-slate-400">Lv.${r.recLv}+ · ${r.hp} HP · +${r.crests} Crests & ${r.zeny}Z</div>
              </div>
              <button type="button" onclick="SkybloomSpire.startRaid('${r.id}')" class="ro-btn-gold px-2.5 py-1 text-[10px] font-rpg font-extrabold">RAID</button>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="text-[10px] uppercase tracking-wider font-bold text-amber-300 mb-1.5">🛡️ Tier-5 Raid Armor Sets</div>
        <div class="grid grid-cols-1 gap-1.5">
          ${RAID_SETS.map(s => {
            const owned = sp.setsOwned.includes(s.id);
            const eq = sp.equippedSet === s.id;
            return `<div class="bg-slate-950/75 border ${eq ? 'border-amber-400/70 bg-amber-500/10' : 'border-white/10'} rounded-lg p-2 flex items-center justify-between gap-2">
              <div>
                <div class="text-xs font-bold ${eq ? 'text-amber-200' : 'text-slate-100'}">${s.icon} ${s.name}</div>
                <div class="text-[10px] text-slate-400">${s.desc}${owned ? '' : ` · ${s.crests} Crests + ${s.zeny}Z`}</div>
              </div>
              <button type="button" onclick="SkybloomSpire.craftOrEquipSet('${s.id}')" class="${eq ? 'ro-btn text-emerald-300' : 'ro-btn-gold'} px-2.5 py-1 text-[10px] font-rpg font-bold">${eq ? 'EQUIPPED' : (owned ? 'EQUIP' : 'CRAFT')}</button>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function tick(dt, now) {
    // Passive Raid Armor Set HP regeneration
    const bonus = getSetBonuses();
    if (bonus.regen > 0 && state.started) {
      regenAccum += dt;
      if (regenAccum >= 1.0) {
        regenAccum = 0;
        if (typeof p1 !== 'undefined' && !p1.downed) p1.hp = Math.min(p1.maxHp, p1.hp + bonus.regen);
        if (typeof p2 !== 'undefined' && !p2.downed) p2.hp = Math.min(p2.maxHp, p2.hp + bonus.regen);
      }
    }

    if (!inSpire) return;
    const zb = document.getElementById('zone-badge');
    if (zb) zb.textContent = activeRaidId ? '⚔️ Co-op Raid' : `🏰 Spire Fl.${currentFloor}`;
    if (haloRing) haloRing.rotation.z = now * 0.45;

    // Astral Eclipse Dragon Phase-2 Enrage at 40% HP
    activeSpireEnemies.forEach(e => {
      if (e.alive && e.raidId === 'eclipse' && !e.enraged && e.hp <= e.maxHp * 0.4) {
        e.enraged = true;
        e.atk = Math.round(e.atk * 1.25);
        e.shield = e.shieldMax;
        if (typeof spawnFloatingText === 'function') spawnFloatingText('🌌 ECLIPSE FURY! SHIELD RESTORED!', e.pos, '#e879f9', 18);
        if (typeof showToast === 'function') showToast('🌌 Astral Eclipse Dragon enters Eclipse Fury!', '#f0abfc');
      }
    });
  }

  window.SkybloomSpire = {
    ensureSpire,
    getSetBonuses,
    enterSpire,
    startRaid,
    leaveSpire,
    ascendNextFloor,
    craftOrEquipSet,
    onDualTechUsed,
    onEnemyKilled,
    openModal: () => { openModal('spire-modal'); renderModal(); },
    renderModal,
    tick,
    isInSpire: () => inSpire
  };
})();

;

/* ====== MODULE: js/equipment.js ====== */
// Skybloom Chronicles — Ragnarok Online-Style Equipment, Crafting & Monster Card Slotting
(() => {
  const GEAR_DB = [
    // Rowan Weapons
    { id: 'iron_blade',       hero: 'r', slot: 'weapon', name: 'Iron Claymore',      rarity: 'Common',   atk: 6,  matk: 0,  hp: 0,  def: 0,    crit: 0.02, cost: { z: 0,   s: 0, c: 0 } },
    { id: 'sunforged_blade',  hero: 'r', slot: 'weapon', name: 'Sunforged Edge',     rarity: 'Rare',     atk: 18, matk: 0,  hp: 15, def: 0.02, crit: 0.05, cost: { z: 120, s: 2, c: 0 } },
    { id: 'obsidian_claymore',hero: 'r', slot: 'weapon', name: 'Obsidian Claymore',  rarity: 'Epic',     atk: 34, matk: 0,  hp: 30, def: 0.04, crit: 0.09, cost: { z: 260, s: 4, c: 1 } },
    { id: 'astral_greatsword',hero: 'r', slot: 'weapon', name: 'Astral Excalibur',   rarity: 'Mythic',   atk: 58, matk: 10, hp: 55, def: 0.06, crit: 0.14, cost: { z: 480, s: 7, c: 3 } },

    // Lyra Weapons
    { id: 'apprentice_wand',  hero: 'l', slot: 'weapon', name: 'Apprentice Rod',     rarity: 'Common',   atk: 0,  matk: 6,  hp: 0,  def: 0,    crit: 0.02, cost: { z: 0,   s: 0, c: 0 } },
    { id: 'bloom_staff',      hero: 'l', slot: 'weapon', name: 'Skybloom Scepter',   rarity: 'Rare',     atk: 0,  matk: 20, hp: 15, def: 0.02, crit: 0.05, cost: { z: 120, s: 2, c: 0 } },
    { id: 'ember_scepter',    hero: 'l', slot: 'weapon', name: 'Cinderflame Staff',  rarity: 'Epic',     atk: 0,  matk: 36, hp: 25, def: 0.03, crit: 0.09, cost: { z: 260, s: 4, c: 1 } },
    { id: 'starfall_codex',   hero: 'l', slot: 'weapon', name: 'Starfall Grimoire',  rarity: 'Mythic',   atk: 8,  matk: 62, hp: 45, def: 0.05, crit: 0.15, cost: { z: 480, s: 7, c: 3 } },

    // Armor (Shared Equip)
    { id: 'skyguard_plate',   hero: 'r', slot: 'armor',  name: 'Skyguard Brigandine',rarity: 'Rare',     atk: 4,  matk: 0,  hp: 45, def: 0.07, crit: 0,    cost: { z: 140, s: 2, c: 0 } },
    { id: 'obsidian_aegis',   hero: 'r', slot: 'armor',  name: 'Obsidian Aegis',     rarity: 'Epic',     atk: 10, matk: 0,  hp: 95, def: 0.12, crit: 0.03, cost: { z: 310, s: 5, c: 2 } },
    { id: 'aether_cloak',     hero: 'l', slot: 'armor',  name: 'Aetherweave Mantle', rarity: 'Rare',     atk: 0,  matk: 10, hp: 40, def: 0.06, crit: 0.03, cost: { z: 140, s: 2, c: 0 } },
    { id: 'valkyrie_vestment',hero: 'l', slot: 'armor',  name: 'Valkyrie Vestment',  rarity: 'Epic',     atk: 0,  matk: 22, hp: 85, def: 0.11, crit: 0.06, cost: { z: 310, s: 5, c: 2 } },

    // Accessories
    { id: 'clover_ring',      hero: 'any', slot: 'acc',  name: 'Sunmeadow Ring',     rarity: 'Rare',     atk: 6,  matk: 6,  hp: 25, def: 0.03, crit: 0.07, cost: { z: 160, s: 3, c: 0 } },
    { id: 'skybloom_signet',  hero: 'any', slot: 'acc',  name: 'Skybloom Signet',    rarity: 'Mythic',   atk: 20, matk: 20, hp: 65, def: 0.07, crit: 0.12, cost: { z: 420, s: 6, c: 2 } }
  ];

  const CARD_DB = [
    { id: 'card_slime',    name: 'Dew Slime Card',      rarity: 'Common', desc: '+35 Max HP · +3% DEF',            atk: 0,  matk: 0,  hp: 35, def: 0.03, crit: 0,    zenyMult: 0 },
    { id: 'card_wolf',     name: 'Ember Stalker Card',  rarity: 'Rare',   desc: '+14 ATK · +10% Crit',             atk: 14, matk: 0,  hp: 0,  def: 0,    crit: 0.10, zenyMult: 0 },
    { id: 'card_golem',    name: 'Rune Golem Card',     rarity: 'Rare',   desc: '+65 Max HP · +9% DEF',            atk: 0,  matk: 0,  hp: 65, def: 0.09, crit: 0,    zenyMult: 0 },
    { id: 'card_knight',   name: 'Obsidian Knight Card',rarity: 'Epic',   desc: '+24 ATK · +16 MATK · +6% Crit',   atk: 24, matk: 16, hp: 20, def: 0.03, crit: 0.06, zenyMult: 0 },
    { id: 'card_colossus', name: 'Astral Colossus Card',rarity: 'Mythic', desc: '+32 ATK · +32 MATK · +80 HP',     atk: 32, matk: 32, hp: 80, def: 0.06, crit: 0.10, zenyMult: 0.15 },
    { id: 'card_carp',     name: 'Golden Carp Card',    rarity: 'Rare',   desc: '+30% Zeny Drops · +12 MATK',      atk: 0,  matk: 12, hp: 20, def: 0,    crit: 0.04, zenyMult: 0.30 }
  ];

  const RARITY_COLOR = {
    Common: 'text-slate-200 border-slate-400/35',
    Rare:   'text-sky-300 border-sky-400/45',
    Epic:   'text-purple-300 border-purple-400/55',
    Mythic: 'text-amber-300 border-amber-400/70'
  };

  function ensureGearState() {
    if (!state.gear) {
      state.gear = {
        owned: ['iron_blade', 'apprentice_wand'],
        equipped: { r_weapon: 'iron_blade', r_armor: null, r_acc: null, l_weapon: 'apprentice_wand', l_armor: null, l_acc: null },
        cards: [],
        slotted: { r_card: null, l_card: null }
      };
    }
    return state.gear;
  }

  let activeTab = 'equip';

  function getBonus() {
    const g = ensureGearState();
    const b = { rAtk: 0, lMatk: 0, rHp: 0, lHp: 0, def: 0, crit: 0, zenyMult: 1 };
    const applyItem = (id, who) => {
      if (!id) return;
      const it = GEAR_DB.find(x => x.id === id);
      if (!it) return;
      if (who === 'r') { b.rAtk += it.atk; b.rHp += it.hp; }
      else { b.lMatk += it.matk; b.lHp += it.hp; }
      b.def += it.def;
      b.crit += it.crit;
    };
    applyItem(g.equipped.r_weapon, 'r');
    applyItem(g.equipped.r_armor, 'r');
    applyItem(g.equipped.r_acc, 'r');
    applyItem(g.equipped.l_weapon, 'l');
    applyItem(g.equipped.l_armor, 'l');
    applyItem(g.equipped.l_acc, 'l');

    [g.slotted.r_card, g.slotted.l_card].forEach((cid, idx) => {
      if (!cid) return;
      const c = CARD_DB.find(x => x.id === cid);
      if (!c) return;
      if (idx === 0) { b.rAtk += c.atk; b.rHp += c.hp; }
      else { b.lMatk += c.matk; b.lHp += c.hp; }
      b.def += c.def;
      b.crit += c.crit;
      b.zenyMult += c.zenyMult || 0;
    });
    return b;
  }

  function grantCard(cardId, reason) {
    const g = ensureGearState();
    const card = CARD_DB.find(c => c.id === cardId);
    if (!card) return;
    if (!g.cards.includes(cardId)) {
      g.cards.push(cardId);
      if (typeof Sound !== 'undefined') Sound.levelUp();
      if (typeof showToast === 'function') showToast(`★ CARD DROP: ${card.name}! (${reason || 'Battle'})`, '#fcd34d');
      saveGame();
    } else {
      state.coins += 35;
      if (typeof showToast === 'function') showToast(`Duplicate ${card.name} → +35 Zeny`, '#fbbf24');
    }
  }

  function onEnemyKilled(enemy) {
    const g = ensureGearState();
    const bonus = getBonus();
    if (bonus.zenyMult > 1) {
      const extra = Math.round(enemy.gold * (bonus.zenyMult - 1));
      if (extra > 0) state.coins += extra;
    }
    const auroraMult = (window.SkybloomWorldFX && window.SkybloomWorldFX.getWeather() === 'aurora') ? 1.6 : 1.0;
    const baseChance = enemy.boss ? 0.65 : 0.14;
    if (Math.random() < baseChance * auroraMult) {
      let pool = ['card_slime', 'card_wolf', 'card_golem'];
      if (enemy.boss || enemy.maxHp >= 140) pool = ['card_knight', 'card_colossus', 'card_golem'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      grantCard(pick, enemy.name || 'Monster');
    }
  }

  function craftItem(id) {
    const g = ensureGearState();
    const it = GEAR_DB.find(x => x.id === id);
    if (!it || g.owned.includes(id)) return;
    if (state.coins < it.cost.z || state.shards < it.cost.s || state.cores < it.cost.c) {
      showToast('Need more Zeny, ◆ Shards, or ● Cores!', '#fda4af');
      return;
    }
    state.coins -= it.cost.z;
    state.shards -= it.cost.s;
    state.cores -= it.cost.c;
    g.owned.push(id);
    Sound.levelUp();
    showToast(`Forged ${it.name}!`, '#fde68a');
    equipItem(id);
    saveGame();
    renderModal();
  }

  function equipItem(id, targetHero) {
    const g = ensureGearState();
    const it = GEAR_DB.find(x => x.id === id);
    if (!it || !g.owned.includes(id)) return;
    const h = targetHero || (it.hero === 'any' ? 'r' : it.hero);
    const slotKey = `${h}_${it.slot}`;
    g.equipped[slotKey] = (g.equipped[slotKey] === id) ? null : id;
    Sound.click();
    recalcStats();
    updateHUD();
    saveGame();
    renderModal();
  }

  function slotCard(cardId, who) {
    const g = ensureGearState();
    if (!g.cards.includes(cardId)) return;
    const key = who === 'l' ? 'l_card' : 'r_card';
    g.slotted[key] = (g.slotted[key] === cardId) ? null : cardId;
    Sound.click();
    recalcStats();
    updateHUD();
    saveGame();
    renderModal();
  }

  function renderModal() {
    const g = ensureGearState();
    const b = getBonus();
    const summaryEl = document.getElementById('gear-summary-bar');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <span>Rowan ATK <b class="text-amber-300">+${b.rAtk}</b></span>
        <span>Lyra MATK <b class="text-cyan-300">+${b.lMatk}</b></span>
        <span>DEF <b class="text-emerald-300">+${Math.round(b.def * 100)}%</b></span>
        <span>CRIT <b class="text-rose-300">+${Math.round(b.crit * 100)}%</b></span>
      `;
    }

    const body = document.getElementById('gear-modal-body');
    if (!body) return;

    document.querySelectorAll('.gear-tab-btn').forEach(btn => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle('ro-btn-gold', on);
      btn.classList.toggle('ro-btn', !on);
    });

    if (activeTab === 'equip') {
      const slotName = (id) => {
        const it = GEAR_DB.find(x => x.id === id);
        return it ? it.name : 'Empty';
      };
      const cardName = (id) => {
        const c = CARD_DB.find(x => x.id === id);
        return c ? c.name : 'No Card';
      };
      const ownedItems = GEAR_DB.filter(x => g.owned.includes(x.id));
      body.innerHTML = `
        <div class="grid grid-cols-2 gap-2 mb-3 text-[10px]">
          <div class="bg-slate-950/75 border border-amber-400/30 rounded-lg p-2">
            <div class="font-rpg font-bold text-amber-200 mb-1">Rowan Loadout</div>
            <div class="text-slate-300">Wpn: <span class="text-white font-semibold">${slotName(g.equipped.r_weapon)}</span></div>
            <div class="text-slate-300">Arm: <span class="text-white font-semibold">${slotName(g.equipped.r_armor)}</span></div>
            <div class="text-slate-300">Acc: <span class="text-white font-semibold">${slotName(g.equipped.r_acc)}</span></div>
            <div class="text-amber-300">Card: <span class="font-semibold">${cardName(g.slotted.r_card)}</span></div>
          </div>
          <div class="bg-slate-950/75 border border-cyan-400/30 rounded-lg p-2">
            <div class="font-rpg font-bold text-cyan-200 mb-1">Lyra Loadout</div>
            <div class="text-slate-300">Wpn: <span class="text-white font-semibold">${slotName(g.equipped.l_weapon)}</span></div>
            <div class="text-slate-300">Arm: <span class="text-white font-semibold">${slotName(g.equipped.l_armor)}</span></div>
            <div class="text-slate-300">Acc: <span class="text-white font-semibold">${slotName(g.equipped.l_acc)}</span></div>
            <div class="text-cyan-300">Card: <span class="font-semibold">${cardName(g.slotted.l_card)}</span></div>
          </div>
        </div>
        <div class="space-y-1.5">
          ${ownedItems.map(it => {
            const eqR = g.equipped[`r_${it.slot}`] === it.id;
            const eqL = g.equipped[`l_${it.slot}`] === it.id;
            return `
              <div class="flex items-center justify-between bg-slate-950/70 border ${RARITY_COLOR[it.rarity]} rounded-lg px-2.5 py-1.5 text-[10px]">
                <div>
                  <div class="font-bold">${it.name} <span class="opacity-70 text-[9px]">[${it.rarity} · ${it.slot.toUpperCase()}]</span></div>
                  <div class="text-slate-400 text-[9px]">${it.atk ? `ATK+${it.atk} ` : ''}${it.matk ? `MATK+${it.matk} ` : ''}${it.hp ? `HP+${it.hp} ` : ''}${it.def ? `DEF+${Math.round(it.def*100)}% ` : ''}${it.crit ? `CRIT+${Math.round(it.crit*100)}%` : ''}</div>
                </div>
                <div class="flex gap-1">
                  ${it.hero !== 'l' ? `<button type="button" onclick="SkybloomGear.equipItem('${it.id}','r')" class="px-2 py-1 rounded ${eqR ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${eqR ? 'Rowan ✓' : 'Rowan'}</button>` : ''}
                  ${it.hero !== 'r' ? `<button type="button" onclick="SkybloomGear.equipItem('${it.id}','l')" class="px-2 py-1 rounded ${eqL ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${eqL ? 'Lyra ✓' : 'Lyra'}</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (activeTab === 'craft') {
      const unowned = GEAR_DB.filter(x => !g.owned.includes(x.id));
      body.innerHTML = unowned.length === 0
        ? '<div class="text-center text-xs text-emerald-300 py-6 font-rpg">All Armory Blueprints Forged!</div>'
        : `<div class="space-y-1.5">${unowned.map(it => `
            <div class="flex items-center justify-between bg-slate-950/75 border ${RARITY_COLOR[it.rarity]} rounded-lg px-2.5 py-2 text-[10px]">
              <div>
                <div class="font-bold">${it.name} <span class="opacity-75 text-[9px]">[${it.rarity}]</span></div>
                <div class="text-slate-300 text-[9px]">${it.atk ? `ATK+${it.atk} ` : ''}${it.matk ? `MATK+${it.matk} ` : ''}${it.hp ? `HP+${it.hp} ` : ''}${it.def ? `DEF+${Math.round(it.def*100)}% ` : ''}${it.crit ? `CRIT+${Math.round(it.crit*100)}%` : ''}</div>
                <div class="text-amber-300/90 text-[9px]">Cost: ${it.cost.z}Z ${it.cost.s ? `· ${it.cost.s}◆` : ''} ${it.cost.c ? `· ${it.cost.c}●` : ''}</div>
              </div>
              <button type="button" onclick="SkybloomGear.craftItem('${it.id}')" class="px-2.5 py-1.5 ro-btn-gold text-[10px] font-rpg font-extrabold">FORGE</button>
            </div>
          `).join('')}</div>`;
    } else {
      body.innerHTML = `
        <p class="text-[10px] text-slate-300 mb-2">Slay monsters, bosses, and Astral Rift waves to drop rare RO-style Monster Cards. Socket 1 card per hero!</p>
        <div class="space-y-1.5">
          ${CARD_DB.map(c => {
            const owned = g.cards.includes(c.id);
            const onR = g.slotted.r_card === c.id;
            const onL = g.slotted.l_card === c.id;
            return `
              <div class="flex items-center justify-between bg-slate-950/75 border ${owned ? RARITY_COLOR[c.rarity] : 'border-white/10 opacity-50'} rounded-lg px-2.5 py-2 text-[10px]">
                <div>
                  <div class="font-bold">${owned ? '★ ' : '🔒 '}${c.name} <span class="text-[9px] opacity-75">[${c.rarity}]</span></div>
                  <div class="text-slate-300 text-[9px]">${c.desc}</div>
                </div>
                ${owned ? `
                  <div class="flex gap-1">
                    <button type="button" onclick="SkybloomGear.slotCard('${c.id}','r')" class="px-2 py-1 rounded ${onR ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${onR ? 'Rowan ✓' : 'Rowan'}</button>
                    <button type="button" onclick="SkybloomGear.slotCard('${c.id}','l')" class="px-2 py-1 rounded ${onL ? 'ro-btn-gold' : 'ro-btn'} text-[9px] font-bold">${onL ? 'Lyra ✓' : 'Lyra'}</button>
                  </div>
                ` : '<span class="text-[9px] text-slate-500 font-bold">DROP</span>'}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.gear-tab-btn');
    if (tabBtn) {
      activeTab = tabBtn.dataset.tab;
      Sound.click();
      renderModal();
    }
  });

  window.SkybloomGear = {
    ensureGearState,
    getBonus,
    grantCard,
    onEnemyKilled,
    craftItem,
    equipItem,
    slotCard,
    renderModal
  };
})();

;

/* ====== MODULE: js/weather-dungeons.js ====== */
// Skybloom Chronicles — Dynamic Day/Night Sky, Weather FX & Endless Astral Rift Dungeon
(() => {
  // === 1. Dynamic Day/Night & Weather System ===
  const WEATHERS = ['clear', 'rain', 'petals', 'aurora'];
  const WEATHER_LABELS = {
    clear:  '☀ Clear',
    rain:   '🌧 Rain · Auto-Water',
    petals: '🌸 Petal Breeze',
    aurora: '✦ Aurora · +60% Drops'
  };

  let timeOfDay = 0.28; // 0..1 (0.25 morning, 0.5 noon, 0.75 sunset, 0.95 night)
  let currentWeather = 'clear';
  let weatherTimer = 75;
  let rainWaterTick = 0;

  // 3D Weather Particle System (lightweight instanced points)
  let weatherPoints = null;
  let weatherPositions = null;
  const PARTICLE_COUNT = 180;

  function initWeatherParticles() {
    // v19.2: Delegate 3D weather particles to AetherEngineV3 when active to avoid duplicate GPU buffers
    if (window.AetherEngineV3) return;
    if (weatherPoints || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    const geo = new THREE.BufferGeometry();
    weatherPositions = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      weatherPositions[i * 3] = (Math.random() - 0.5) * 46;
      weatherPositions[i * 3 + 1] = Math.random() * 22 + 2;
      weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 46;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(weatherPositions, 3));
    const mat = new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.28, transparent: true, opacity: 0.75 });
    weatherPoints = new THREE.Points(geo, mat);
    weatherPoints.visible = false;
    scene.add(weatherPoints);
  }

  function setWeather(w) {
    currentWeather = w;
    initWeatherParticles();
    if (weatherPoints) {
      weatherPoints.visible = w !== 'clear';
      if (w === 'rain') { weatherPoints.material.color.setHex(0x93c5fd); weatherPoints.material.size = 0.24; }
      else if (w === 'petals') { weatherPoints.material.color.setHex(0xf9a8d4); weatherPoints.material.size = 0.34; }
      else if (w === 'aurora') { weatherPoints.material.color.setHex(0x5eead4); weatherPoints.material.size = 0.42; }
    }
    updateWeatherBadge();
    if (typeof showToast === 'function' && state.started) {
      showToast(`Weather shifted: ${WEATHER_LABELS[w]}`, '#bae6fd');
    }
  }

  function updateWeatherBadge() {
    const el = document.getElementById('weather-badge');
    if (!el) return;
    const phase = timeOfDay < 0.22 ? 'Dawn' : timeOfDay < 0.58 ? 'Day' : timeOfDay < 0.78 ? 'Sunset' : 'Night';
    el.textContent = `${phase} · ${WEATHER_LABELS[currentWeather]}`;
  }

  function update(dt, now) {
    initWeatherParticles();
    // Gentle 4-minute full day/night cycle
    timeOfDay = (timeOfDay + dt / 240) % 1;
    weatherTimer -= dt;
    if (weatherTimer <= 0) {
      weatherTimer = 65 + Math.random() * 45;
      const next = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
      setWeather(next);
    }

    // Smooth lighting & sky tint (v19.2: skip when AetherEngine owns the 24h sky/lighting loop)
    if (!window.AetherEngine && typeof sunLight !== 'undefined' && typeof scene !== 'undefined') {
      const sunAngle = timeOfDay * Math.PI * 2;
      const daylight = Math.max(0.18, Math.sin(sunAngle - Math.PI * 0.15) * 0.5 + 0.5);
      const isSunset = timeOfDay > 0.62 && timeOfDay < 0.80;
      const isNight = timeOfDay >= 0.80 || timeOfDay < 0.14;

      if (currentWeather === 'aurora') {
        sunLight.color.setHex(0x99f6e4);
        sunLight.intensity = 1.15;
        if (scene.background && scene.background.setHex) scene.background.setHex(0x0c1e2e);
        if (scene.fog) scene.fog.color.setHex(0x0c1e2e);
      } else if (isNight) {
        sunLight.color.setHex(0x93c5fd);
        sunLight.intensity = 0.72;
        if (scene.background && scene.background.setHex) scene.background.setHex(0x091124);
        if (scene.fog) scene.fog.color.setHex(0x091124);
      } else if (isSunset) {
        sunLight.color.setHex(0xfdba74);
        sunLight.intensity = 1.25;
        if (scene.background && scene.background.setHex) scene.background.setHex(0x2a1b2e);
        if (scene.fog) scene.fog.color.setHex(0x2a1b2e);
      } else {
        sunLight.color.setHex(currentWeather === 'rain' ? 0xcbd5e1 : 0xfff3d6);
        sunLight.intensity = currentWeather === 'rain' ? 0.95 : (1.1 + daylight * 0.28);
        const skyHex = currentWeather === 'rain' ? 0x1e293b : 0x1d3557;
        if (scene.background && scene.background.setHex) scene.background.setHex(skyHex);
        if (scene.fog) scene.fog.color.setHex(skyHex);
      }
    }

    // Animate particles around active hero
    if (weatherPoints && weatherPoints.visible && typeof p1 !== 'undefined') {
      weatherPoints.position.set(p1.pos.x, p1.pos.y, p1.pos.z);
      const posArr = weatherPoints.geometry.attributes.position.array;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        if (currentWeather === 'rain') {
          posArr[i * 3 + 1] -= dt * 19;
          posArr[i * 3] -= dt * 2.5;
        } else if (currentWeather === 'petals') {
          posArr[i * 3 + 1] -= dt * 2.4;
          posArr[i * 3] += Math.sin(now * 2 + i) * dt * 2.2;
        } else {
          posArr[i * 3 + 1] += Math.sin(now * 1.5 + i) * dt * 1.4;
        }
        if (posArr[i * 3 + 1] < -1) posArr[i * 3 + 1] = 20 + Math.random() * 4;
      }
      weatherPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Rain automatically waters planted crops every 3s; Aurora regens bonus SP
    if (currentWeather === 'rain' && typeof plots !== 'undefined') {
      rainWaterTick += dt;
      if (rainWaterTick > 3.0) {
        rainWaterTick = 0;
        let wateredAny = false;
        plots.forEach(pl => {
          if (pl.state === 'planted') {
            pl.state = 'watered';
            rebuildCropVisual(pl);
            wateredAny = true;
          }
        });
        if (wateredAny && typeof showToast === 'function') showToast('🌧 Sunshower watered your crops!', '#93c5fd');
      }
    } else if (currentWeather === 'aurora' && typeof p1 !== 'undefined') {
      p1.mp = Math.min(p1.maxMp, p1.mp + dt * 2.5);
      p2.mp = Math.min(p2.maxMp, p2.mp + dt * 3.0);
    }

    if (Math.floor(now * 2) % 6 === 0) updateWeatherBadge();
  }

  // === 2. The Astral Rift (Endless Procedural Dungeon) ===
  const rift = {
    active: false,
    floor: 0,
    remaining: 0,
    savedPos: null,
    spawned: []
  };

  function updateRiftHUD() {
    const hud = document.getElementById('rift-hud');
    const txt = document.getElementById('rift-hud-text');
    if (!hud || !txt) return;
    if (rift.active) {
      hud.classList.remove('hidden');
      hud.classList.add('flex');
      txt.textContent = `RIFT FL.${rift.floor} · ${rift.remaining} FOES LEFT`;
    } else {
      hud.classList.add('hidden');
      hud.classList.remove('flex');
    }
  }

  function startRift(startFloor = 1) {
    closeAllModals();
    rift.active = true;
    rift.floor = startFloor;
    rift.savedPos = p1.pos.clone();
    // Teleport party to Starfall Citadel Arena (unlocking island ground safely)
    p1.pos.set(0, 2.2, -88);
    p2.pos.set(2.2, 2.2, -88);
    p1.velY = 0; p2.velY = 0;
    p1.hp = p1.maxHp; p2.hp = p2.maxHp;
    p1.mp = p1.maxMp; p2.mp = p2.maxMp;
    setWeather('aurora');
    spawnRiftWave(startFloor);
    showToast(`✦ Entered The Astral Rift — Floor ${startFloor}!`, '#c084fc');
    if (window.SkybloomMusic) window.SkybloomMusic.forceTheme('boss');
  }

  function spawnRiftWave(floor) {
    // Clear any lingering previous rift enemies
    rift.spawned.forEach(e => { e.alive = false; e.sprite.group.visible = false; if (e.barEl) e.barEl.style.display = 'none'; if (e.telegraph) e.telegraph.visible = false; const idx = enemies.indexOf(e); if (idx !== -1) enemies.splice(idx, 1); });
    rift.spawned = [];

    const count = Math.min(8, 3 + Math.floor(floor * 0.75));
    const isBossFloor = floor % 3 === 0;
    const total = count + (isBossFloor ? 1 : 0);
    rift.remaining = total;

    const hpScale = 1 + (floor - 1) * 0.28;
    const atkScale = 1 + (floor - 1) * 0.16;

    for (let i = 0; i < total; i++) {
      const ang = (i / total) * Math.PI * 2;
      const rad = 7 + (i % 2) * 3.5;
      const ex = Math.cos(ang) * rad;
      const ez = -92 + Math.sin(ang) * rad;
      const bossWave = isBossFloor && i === total - 1;
      const baseType = bossWave ? 'boss3' : (i % 3 === 0 ? 'knight' : i % 2 === 0 ? 'wisp' : 'slime');

      if (typeof spawnEnemy === 'function') {
        const e = spawnEnemy(baseType, ex, 1.5, ez);
        e.isRiftEnemy = true;
        e.name = bossWave ? `Rift Warden Fl.${floor}` : `Astral ${e.name || 'Fiend'} +${floor}`;
        e.maxHp = Math.round(e.maxHp * hpScale * (bossWave ? 0.75 : 1));
        e.hp = e.maxHp;
        e.atk = Math.round((e.atk || 14) * atkScale);
        e.gold = Math.round((25 + floor * 12) * (bossWave ? 2.5 : 1));
        e.xp = Math.round((22 + floor * 10) * (bossWave ? 2.5 : 1));
        rift.spawned.push(e);
      }
    }
    updateRiftHUD();
  }

  function onEnemyKilled(enemy) {
    if (!rift.active || !enemy.isRiftEnemy) return;
    rift.remaining = Math.max(0, rift.remaining - 1);
    updateRiftHUD();
    if (rift.remaining === 0) {
      const cleared = rift.floor;
      state.bestRiftFloor = Math.max(state.bestRiftFloor || 0, cleared);
      const shardReward = cleared % 3 === 0 ? 2 : 1;
      const coreReward = cleared % 3 === 0 ? 1 : 0;
      state.shards += shardReward;
      state.cores += coreReward;
      state.coins += 45 + cleared * 20;
      addXp(50 + cleared * 25);
      Sound.levelUp();
      showToast(`✦ Rift Floor ${cleared} Cleared! +${shardReward}◆ ${coreReward ? `+${coreReward}●` : ''}`, '#fde68a');
      if (cleared % 3 === 0 && window.SkybloomGear) {
        const bossCards = ['card_knight', 'card_colossus', 'card_golem', 'card_wolf'];
        window.SkybloomGear.grantCard(bossCards[cleared % bossCards.length], `Rift Floor ${cleared}`);
      }
      saveGame();
      updateHUD();
      // Advance to next floor after brief breather
      rift.floor += 1;
      p1.hp = Math.min(p1.maxHp, p1.hp + p1.maxHp * 0.35);
      p2.hp = Math.min(p2.maxHp, p2.hp + p2.maxHp * 0.35);
      setTimeout(() => {
        if (rift.active) spawnRiftWave(rift.floor);
      }, 1600);
    }
  }

  function exitRift() {
    if (!rift.active) return;
    rift.active = false;
    rift.spawned.forEach(e => { e.alive = false; e.sprite.group.visible = false; if (e.barEl) e.barEl.style.display = 'none'; if (e.telegraph) e.telegraph.visible = false; const idx = enemies.indexOf(e); if (idx !== -1) enemies.splice(idx, 1); });
    rift.spawned = [];
    if (rift.savedPos) {
      p1.pos.copy(rift.savedPos);
      p2.pos.set(rift.savedPos.x + 2, rift.savedPos.y, rift.savedPos.z);
    } else {
      p1.pos.set(0, 1.2, 4);
      p2.pos.set(2, 1.2, 4);
    }
    setWeather('clear');
    updateRiftHUD();
    if (window.SkybloomMusic) window.SkybloomMusic.forceTheme(null);
    showToast('Returned safely to Sanctuary Isle.', '#93c5fd');
  }

  function renderRiftModal() {
    const bestEl = document.getElementById('rift-best-floor');
    if (bestEl) bestEl.textContent = `Floor ${state.bestRiftFloor || 0}`;
    const btnExit = document.getElementById('btn-rift-exit-modal');
    if (btnExit) btnExit.classList.toggle('hidden', !rift.active);
  }

  window.SkybloomWorldFX = {
    update,
    setWeather,
    getWeather: () => currentWeather,
    cycleWeather() {
      const idx = (WEATHERS.indexOf(currentWeather) + 1) % WEATHERS.length;
      setWeather(WEATHERS[idx]);
    }
  };

  window.SkybloomRift = {
    isActive: () => rift.active,
    startRift,
    exitRift,
    onEnemyKilled,
    renderRiftModal
  };
})();

;

/* ====== MODULE: js/coop-net.js ====== */
// Skybloom Chronicles — Pillar 4A: Full Shared-World 2-Player Online / Wi-Fi Co-op (PeerJS WebRTC)
(() => {
  let peer = null;
  let conn = null;
  let role = 'solo'; // 'solo' | 'host' (Rowan) | 'guest' (Lyra)
  let roomCode = '';
  let syncAccum = 0;
  let pingAccum = 0;
  let lastPingMs = 0;
  let pendingWarp = null;

  const EMOTES = [
    { icon: '❤️', label: 'Love', color: '#fda4af' },
    { icon: '⚔️', label: 'Attack!', color: '#fb923c' },
    { icon: '🌾', label: 'Farm', color: '#86efac' },
    { icon: '🎉', label: 'Nice!', color: '#fde047' },
    { icon: '📍', label: 'Follow!', color: '#67e8f9' }
  ];

  function makeRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function isLive() {
    return !!(conn && conn.open);
  }

  function send(pkt) {
    if (isLive()) {
      try { conn.send(pkt); } catch (_) {}
    }
  }

  function setStatus(msg, live = false) {
    const el = document.getElementById('coop-status-text');
    if (el) el.textContent = msg + (live && lastPingMs > 0 ? ` · ${lastPingMs}ms` : '');
    const dot = document.getElementById('coop-live-dot');
    if (dot) {
      dot.classList.toggle('bg-emerald-400', live);
      dot.classList.toggle('bg-slate-500', !live);
    }
  }

  function showPartnerWarpBanner(region, floor) {
    pendingWarp = { region, floor };
    let banner = document.getElementById('coop-warp-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'coop-warp-banner';
      banner.className = 'fixed top-16 left-1/2 -translate-x-1/2 z-40 ro-panel border border-emerald-400/70 rounded-xl px-3 py-2 flex items-center gap-2 shadow-xl';
      document.body.appendChild(banner);
    }
    const label = region === 'mines' ? `Crystal Depths Fl.${floor || 1}`
      : region === 'city' ? 'Port Aurelia'
      : region === 'ashen' ? 'The Ashen Wastes'
      : region === 'spire' ? `Sky Spire Fl.${floor || 1}`
      : 'Sanctuary Island';
    banner.innerHTML = `
      <span class="text-[11px] font-bold text-emerald-200">🤝 Partner entered <b>${label}</b></span>
      <button type="button" onclick="SkybloomCoop.acceptPartnerWarp()" class="ro-btn-gold px-2.5 py-1 text-[10px] font-rpg font-extrabold">JOIN</button>
      <button type="button" onclick="SkybloomCoop.dismissPartnerWarp()" class="ro-btn px-1.5 py-1 text-[10px]">✕</button>
    `;
    banner.classList.remove('hidden');
  }

  function acceptPartnerWarp() {
    if (!pendingWarp) return;
    const { region, floor } = pendingWarp;
    dismissPartnerWarp();
    if (region === 'mines' && window.SkybloomRegions) SkybloomRegions.enterCrystalDepths(floor || 1, true);
    else if (region === 'city' && window.SkybloomCity) SkybloomCity.enterPortAurelia(true);
    else if (region === 'ashen' && window.SkybloomAshen) SkybloomAshen.enterAshenWastes(true);
    else if (region === 'spire' && window.SkybloomSpire) SkybloomSpire.enterSpire(floor || 1, true);
    else {
      if (window.SkybloomRegions && SkybloomRegions.isInMine()) SkybloomRegions.exitToSurface(true);
      if (window.SkybloomCity && SkybloomCity.isInCity && SkybloomCity.isInCity()) SkybloomCity.leavePortAurelia(true);
      if (window.SkybloomAshen && SkybloomAshen.isInAshen()) SkybloomAshen.leaveAshenWastes(true);
    }
  }

  function dismissPartnerWarp() {
    pendingWarp = null;
    const b = document.getElementById('coop-warp-banner');
    if (b) b.classList.add('hidden');
  }

  function bindConnection(c) {
    conn = c;
    conn.on('open', () => {
      state.aiP2 = false;
      const p2Tag = document.getElementById('p2-mode-tag');
      if (p2Tag) p2Tag.textContent = 'LIVE';
      setStatus(role === 'host' ? `Connected! Partner joined as Lyra (Room ${roomCode})` : `Connected as Lyra to Room ${roomCode}!`, true);
      showToast('✦ Shared-World 2P Co-op Connected! Bosses, farms & loot synced.', '#6ee7b7');
      if (role === 'guest') {
        showToast('You control Lyra! Tap Emotes or Cast Bolts together.', '#67e8f9');
      }
    });

    conn.on('data', (pkt) => {
      if (!pkt || typeof pkt !== 'object') return;
      if (pkt.t === 'sync_p1' && role === 'guest') {
        p1.pos.lerp(new THREE.Vector3(pkt.x, pkt.y, pkt.z), 0.55);
        p1.facing = pkt.f;
        p1.hp = pkt.hp;
      } else if (pkt.t === 'sync_p2' && role === 'host') {
        p2.pos.lerp(new THREE.Vector3(pkt.x, pkt.y, pkt.z), 0.55);
        p2.facing = pkt.f;
        state.p2LastInput = performance.now() / 1000;
      } else if (pkt.t === 'action') {
        if (pkt.kind === 'bolt' && typeof triggerLyraCast === 'function') triggerLyraCast();
        if (pkt.kind === 'dual' && typeof triggerDualTech === 'function') triggerDualTech();
        if (pkt.kind === 'atk' && typeof triggerRowanSlash === 'function') triggerRowanSlash();
      } else if (pkt.t === 'dmg') {
        // Shared enemy & boss HP + Break Shield sync
        if (typeof enemies !== 'undefined' && enemies[pkt.idx] && enemies[pkt.idx].alive) {
          const e = enemies[pkt.idx];
          if (typeof pkt.shield === 'number') e.shield = pkt.shield;
          if (typeof damageEnemy === 'function') damageEnemy(e, pkt.dmg, !!pkt.crit, true);
        }
      } else if (pkt.t === 'farm') {
        // Shared farm plot sync
        if (typeof plots !== 'undefined' && plots[pkt.idx]) {
          const pl = plots[pkt.idx];
          pl.state = pkt.state;
          pl.cropKey = pkt.cropKey;
          pl.growth = pkt.growth;
          if (typeof rebuildCropVisual === 'function') rebuildCropVisual(pl);
          if (pkt.state === 'empty' && pkt.bonusZeny) {
            state.coins += pkt.bonusZeny;
            spawnFloatingText(`🤝 +${pkt.bonusZeny}Z`, new THREE.Vector3(pl.x, 1.2, pl.z), '#6ee7b7', 13);
            if (typeof updateHUD === 'function') updateHUD();
          }
        }
      } else if (pkt.t === 'loot') {
        // Shared Co-op Loot & EXP bonus (+50% share)
        const shareZ = Math.max(1, Math.round((pkt.coins || 0) * 0.5));
        const shareXp = Math.max(1, Math.round((pkt.xp || 0) * 0.5));
        state.coins += shareZ;
        if (typeof addXp === 'function') addXp(shareXp);
        const hero = role === 'guest' ? p2 : p1;
        spawnFloatingText(`🤝 +${shareZ}Z +${shareXp}XP`, hero.pos, '#6ee7b7', 14);
        if (typeof updateHUD === 'function') updateHUD();
      } else if (pkt.t === 'warp') {
        showPartnerWarpBanner(pkt.region, pkt.floor);
      } else if (pkt.t === 'emote') {
        const who = role === 'host' ? p2 : p1;
        spawnFloatingText(`${pkt.icon} ${pkt.label}`, who.pos, pkt.color || '#fde047', 19);
        if (typeof Sound !== 'undefined' && Sound.click) Sound.click();
      } else if (pkt.t === 'ping') {
        send({ t: 'pong', ts: pkt.ts });
      } else if (pkt.t === 'pong') {
        lastPingMs = Math.max(1, Math.round(performance.now() - pkt.ts));
        setStatus(role === 'host' ? `Connected! Partner as Lyra (Room ${roomCode})` : `Connected as Lyra (Room ${roomCode})`, true);
      }
    });

    conn.on('close', () => {
      disconnect();
      showToast('Co-op partner disconnected — AI Lyra resumed.', '#fde68a');
    });
  }

  function hostRoom() {
    if (typeof Peer === 'undefined') {
      setStatus('Co-op requires an active internet connection (PeerJS unavailable offline).', false);
      return;
    }
    disconnect();
    role = 'host';
    roomCode = makeRoomCode();
    const peerId = `skybloom-room-${roomCode}`;
    setStatus(`Opening Room ${roomCode}...`, false);
    const codeBox = document.getElementById('coop-room-code-display');
    if (codeBox) codeBox.textContent = roomCode;

    peer = new Peer(peerId);
    peer.on('open', () => {
      setStatus(`Room ${roomCode} Ready! Share this code with your partner to join as Lyra.`, false);
    });
    peer.on('connection', (incoming) => bindConnection(incoming));
    peer.on('error', (err) => {
      setStatus(`Room error: ${err.type || 'Could not open room'}. Tap Host again.`, false);
    });
  }

  function joinRoom(code) {
    if (typeof Peer === 'undefined') {
      setStatus('Co-op requires an active internet connection.', false);
      return;
    }
    const clean = (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      setStatus('Enter the 4-character Room Code from Host.', false);
      return;
    }
    disconnect();
    role = 'guest';
    roomCode = clean;
    setStatus(`Connecting to Room ${roomCode}...`, false);
    peer = new Peer();
    peer.on('open', () => {
      const c = peer.connect(`skybloom-room-${roomCode}`, { reliable: true });
      bindConnection(c);
    });
    peer.on('error', (err) => {
      setStatus(`Could not join ${roomCode}: ${err.type || 'Check code & retry'}.`, false);
    });
  }

  function reconnect() {
    if (role === 'guest' && roomCode) joinRoom(roomCode);
    else if (role === 'host') hostRoom();
    else showToast('Start or join a room first!', '#fde68a');
  }

  function disconnect() {
    try { if (conn) conn.close(); } catch (_) {}
    try { if (peer) peer.destroy(); } catch (_) {}
    conn = null; peer = null; role = 'solo'; lastPingMs = 0;
    state.aiP2 = true;
    const p2Tag = document.getElementById('p2-mode-tag');
    if (p2Tag) p2Tag.textContent = 'AI';
    dismissPartnerWarp();
    setStatus('Solo Mode (Smart AI Lyra active)', false);
  }

  function sendAction(kind) { send({ t: 'action', kind }); }

  function broadcastDamage(e, dmg, crit) {
    if (!isLive() || typeof enemies === 'undefined') return;
    const idx = enemies.indexOf(e);
    if (idx < 0) return;
    send({ t: 'dmg', idx, dmg, crit: !!crit, shield: e.shield });
  }

  function broadcastLoot(coins, xp) {
    if (!isLive()) return;
    send({ t: 'loot', coins, xp });
  }

  function broadcastFarm(plot, bonusZeny = 0) {
    if (!isLive() || typeof plots === 'undefined') return;
    const idx = plots.indexOf(plot);
    if (idx < 0) return;
    send({ t: 'farm', idx, state: plot.state, cropKey: plot.cropKey, growth: plot.growth, bonusZeny });
  }

  function broadcastWarp(region, floor = 0) {
    if (!isLive()) return;
    send({ t: 'warp', region, floor });
  }

  function sendEmote(idx) {
    const em = EMOTES[idx] || EMOTES[0];
    const hero = role === 'guest' ? p2 : p1;
    spawnFloatingText(`${em.icon} ${em.label}`, hero.pos, em.color, 19);
    if (typeof Sound !== 'undefined' && Sound.click) Sound.click();
    send({ t: 'emote', icon: em.icon, label: em.label, color: em.color });
  }

  function tick(dt) {
    if (!isLive()) return;
    syncAccum += dt;
    if (syncAccum >= 0.065) {
      syncAccum = 0;
      if (role === 'host') {
        send({ t: 'sync_p1', x: p1.pos.x, y: p1.pos.y, z: p1.pos.z, f: p1.facing, hp: p1.hp });
      } else if (role === 'guest') {
        send({ t: 'sync_p2', x: p2.pos.x, y: p2.pos.y, z: p2.pos.z, f: p2.facing });
      }
    }
    pingAccum += dt;
    if (pingAccum >= 3.0) {
      pingAccum = 0;
      send({ t: 'ping', ts: performance.now() });
    }
  }

  window.SkybloomCoop = {
    hostRoom,
    joinRoom,
    reconnect,
    disconnect,
    sendAction,
    broadcastDamage,
    broadcastLoot,
    broadcastFarm,
    broadcastWarp,
    sendEmote,
    acceptPartnerWarp,
    dismissPartnerWarp,
    tick,
    openModal: () => openModal('coop-modal'),
    getRole: () => role,
    isLive,
    getPing: () => lastPingMs
  };
})();

;

/* ====== MODULE: js/music.js ====== */
// Skybloom Chronicles — Procedural HD-2D Orchestral/Chiptune BGM Sequencer (Web Audio API)
(() => {
  let bgmEnabled = true;
  let bgmTimer = null;
  let stepIdx = 0;
  let activeTheme = 'sanctuary';
  let forcedTheme = null;

  // Melodic note frequencies (Octopath-inspired pastoral & battle motifs)
  const THEMES = {
    sanctuary: {
      tempo: 340,
      arp:  [293.66, 369.99, 440.00, 587.33, 440.00, 369.99, 329.63, 440.00, 493.88, 587.33, 659.25, 587.33, 440.00, 369.99, 329.63, 293.66],
      bass: [146.83, 146.83, 110.00, 110.00, 123.47, 123.47, 98.00,  110.00]
    },
    frontier: {
      tempo: 260,
      arp:  [220.00, 261.63, 329.63, 392.00, 440.00, 392.00, 329.63, 293.66, 261.63, 329.63, 392.00, 493.88, 440.00, 329.63, 293.63, 220.00],
      bass: [110.00, 110.00, 130.81, 130.81, 146.83, 146.83, 164.81, 110.00]
    },
    boss: {
      tempo: 185,
      arp:  [220.00, 233.08, 293.66, 329.63, 440.00, 329.63, 293.66, 233.08, 220.00, 329.63, 349.23, 440.00, 523.25, 440.00, 349.23, 329.63],
      bass: [110.00, 110.00, 116.54, 116.54, 146.83, 146.83, 164.81, 164.81]
    }
  };

  function playNote(freq, dur, type, gainPeak) {
    if (!bgmEnabled || typeof Sound === 'undefined' || Sound.muted || !Sound.ctx || Sound.ctx.state !== 'running') return;
    const ctx = Sound.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function scheduleStep() {
    const th = THEMES[forcedTheme || activeTheme] || THEMES.sanctuary;
    if (bgmEnabled && typeof Sound !== 'undefined' && !Sound.muted && Sound.ctx && Sound.ctx.state === 'running') {
      const leadFreq = th.arp[stepIdx % th.arp.length];
      playNote(leadFreq, th.tempo / 1000 * 1.35, activeTheme === 'boss' ? 'sawtooth' : 'triangle', activeTheme === 'boss' ? 0.028 : 0.036);
      if (stepIdx % 2 === 0) {
        const bassFreq = th.bass[Math.floor(stepIdx / 2) % th.bass.length];
        playNote(bassFreq, th.tempo / 1000 * 2.1, 'sine', 0.042);
      }
    }
    stepIdx = (stepIdx + 1) % 16;
    bgmTimer = setTimeout(scheduleStep, th.tempo);
  }

  function start() {
    if (!bgmTimer) scheduleStep();
  }

  function updateTheme() {
    if (forcedTheme) return;
    if (window.SkybloomRift && window.SkybloomRift.isActive()) {
      activeTheme = 'boss';
      return;
    }
    if (typeof p1 !== 'undefined') {
      const distHome = Math.hypot(p1.pos.x, p1.pos.z);
      if (p1.pos.z < -72 || p1.pos.x < -30) activeTheme = 'boss';
      else if (distHome < 24) activeTheme = 'sanctuary';
      else activeTheme = 'frontier';
    }
  }

  window.SkybloomMusic = {
    start,
    updateTheme,
    forceTheme(t) { forcedTheme = t; },
    toggle() {
      bgmEnabled = !bgmEnabled;
      const btn = document.getElementById('btn-toggle-bgm');
      if (btn) btn.textContent = bgmEnabled ? 'BGM: ON' : 'BGM: OFF';
      return bgmEnabled;
    },
    isEnabled: () => bgmEnabled
  };

  window.addEventListener('pointerdown', start, { once: true });
})();

;

/* ====== MODULE: js/graphics-polish.js ====== */
// Skybloom Chronicles — HD-2D Visual Polish: ACES Filmic Tone Mapping, Island Waterfalls, Warm Lantern Glow & Fireflies
(() => {
  let initialized = false;
  const waterfalls = [];
  const warmLights = [];
  let fireflies = null;
  let fireflyBase = null;
  const FIREFLY_COUNT = 90;

  function initGraphicsPolish() {
    if (initialized || typeof THREE === 'undefined' || typeof scene === 'undefined' || typeof renderer === 'undefined') return;
    initialized = true;

    // 1. Octopath-style ACES Filmic Tone Mapping & Richer Color Contrast
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    // 2. Cascading Translucent Waterfalls off Floating Island Edges into the Cloud Sea
    const wfSpecs = [
      { x: 18.5,  y: -5.2, z: 6.0,   w: 2.6, h: 11.5, rotY: Math.PI / 2,  col: 0x38bdf8 },
      { x: -18.5, y: -5.2, z: -8.0,  w: 2.2, h: 11.5, rotY: -Math.PI / 2, col: 0x67e8f9 },
      { x: 14.0,  y: -5.6, z: 61.5,  w: 3.0, h: 11.0, rotY: 0,            col: 0x38bdf8 },
      { x: -46.0, y: -4.2, z: -62.5, w: 3.4, h: 12.0, rotY: Math.PI,      col: 0xbae6fd }
    ];
    wfSpecs.forEach((sp, i) => {
      const geo = new THREE.PlaneGeometry(sp.w, sp.h, 1, 6);
      const mat = new THREE.MeshBasicMaterial({
        color: sp.col,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(sp.x, sp.y, sp.z);
      mesh.rotation.y = sp.rotY;
      scene.add(mesh);

      // Sparkling mist ring at the waterfall crest
      const foam = new THREE.Mesh(
        new THREE.CircleGeometry(sp.w * 0.65, 10),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
      );
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(sp.x, sp.y + sp.h * 0.5, sp.z);
      scene.add(foam);
      waterfalls.push({ mesh, foam, phase: i * 1.4 });
    });

    // 3. Warm Flickering Tavern, Cottage & Plaza Hearth Point Lights
    const lightSpots = [
      { x: 0,     y: 2.6, z: -4.5, col: 0x67e8f9, base: 1.1, dist: 16 }, // Plaza Aether Fountain
      { x: -3.2,  y: 2.5, z: 4.0,  col: 0xfdba74, base: 1.3, dist: 15 }, // Sanctuary Cottage Hearth
      { x: 8.5,   y: 2.0, z: 41.5, col: 0xfb923c, base: 1.5, dist: 18 }, // Gilded Lantern Tavern
      { x: 41.5,  y: 2.4, z: 4.5,  col: 0xfb7185, base: 1.4, dist: 16 }  // Crimson Parlor Lanterns
    ];
    lightSpots.forEach((ls, idx) => {
      const pl = { intensity: ls.base, position: { set(){} } }; // Android WebGL light budget: keep total PointLights <= 6
      pl.position.set(ls.x, ls.y, ls.z);
      // skipped extra PointLight for Android GPU shader compatibility
      warmLights.push({ light: pl, base: ls.base, phase: idx * 1.9 });
    });

    // 4. Drifting Golden Fireflies around Sanctuary & Willow Woods
    const ffGeo = new THREE.BufferGeometry();
    const ffPos = new Float32Array(FIREFLY_COUNT * 3);
    fireflyBase = new Float32Array(FIREFLY_COUNT * 3);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const inWillow = i >= 55;
      const bx = inWillow ? (-46 + (Math.random() - 0.5) * 30) : ((Math.random() - 0.5) * 34);
      const by = 0.8 + Math.random() * 3.8;
      const bz = inWillow ? (46 + (Math.random() - 0.5) * 28) : ((Math.random() - 0.5) * 30);
      ffPos[i * 3] = fireflyBase[i * 3] = bx;
      ffPos[i * 3 + 1] = fireflyBase[i * 3 + 1] = by;
      ffPos[i * 3 + 2] = fireflyBase[i * 3 + 2] = bz;
    }
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.24,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    fireflies = new THREE.Points(ffGeo, ffMat);
    scene.add(fireflies);
  }

  function tick(dt, now) {
    initGraphicsPolish();

    // Animate waterfall shimmer & foam pulse
    for (let i = 0; i < waterfalls.length; i++) {
      const wf = waterfalls[i];
      wf.mesh.material.opacity = 0.34 + Math.sin(now * 4.5 + wf.phase) * 0.1;
      const sc = 0.92 + Math.sin(now * 3.2 + wf.phase) * 0.12;
      wf.foam.scale.set(sc, sc, 1);
    }

    // Warm candle/hearth flicker (brighter at Sunset/Night)
    const wb = document.getElementById('weather-badge');
    const isDark = wb && (wb.textContent.startsWith('Sunset') || wb.textContent.startsWith('Night'));
    const mult = isDark ? 1.45 : 0.75;
    for (let i = 0; i < warmLights.length; i++) {
      const wl = warmLights[i];
      wl.light.intensity = (wl.base + Math.sin(now * 6.5 + wl.phase) * 0.18) * mult;
    }

    // Gentle firefly drift
    if (fireflies && fireflyBase) {
      const arr = fireflies.geometry.attributes.position.array;
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        arr[i * 3] = fireflyBase[i * 3] + Math.sin(now * 0.9 + i) * 0.9;
        arr[i * 3 + 1] = fireflyBase[i * 3 + 1] + Math.sin(now * 1.6 + i * 0.7) * 0.45;
        arr[i * 3 + 2] = fireflyBase[i * 3 + 2] + Math.cos(now * 0.8 + i) * 0.9;
      }
      fireflies.geometry.attributes.position.needsUpdate = true;
      fireflies.material.opacity = isDark ? 0.92 : 0.42;
    }
  }

  window.SkybloomGraphicsPolish = { tick };
})();

;

/* ====== MODULE: js/engine-core-v5.js ====== */
// Skybloom Chronicles — Engine 2.0 (v17.0): Camera Presets, Island/Prop Distance Streamer,
// Dynamic Resolution Governor, Live GPU Telemetry & Unified Chronicle Menu Controller
(() => {
  const ENGINE_VERSION = 'E4 · v20.0';
  let qualityMode = 'auto'; // 'auto' | 'high' | 'battery'
  let camPresetKey = 'hd2d'; // 'hd2d' | 'action' | 'farm'
  let frameCount = 0;
  let fpsTimer = 0;
  let currentFps = 60;
  let activePixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  let shakeTrauma = 0;
  let visiblePropsCount = 0;
  let visibleIslandsCount = 0;
  let bossZoomLerp = 1.0;

  const CAM_PRESETS = {
    hd2d:   { label: 'HD-2D',  dist: 29.5, height: 18.2, fov: 44, lookY: 0.9 },
    action: { label: 'ACTION', dist: 21.0, height: 12.6, fov: 48, lookY: 1.1 },
    farm:   { label: 'FARM',   dist: 36.5, height: 24.5, fov: 42, lookY: 0.6 }
  };
  const camCurrent = { dist: 29.5, height: 18.2, fov: 44, lookY: 0.9 };

  function applyQuality(mode) {
    qualityMode = CAM_PRESETS[mode] ? qualityMode : (mode || 'auto');
    if (typeof renderer === 'undefined') return;
    const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (qualityMode === 'high') {
      activePixelRatio = maxDpr;
      renderer.shadowMap.enabled = true;
    } else if (qualityMode === 'battery') {
      activePixelRatio = 0.9;
      renderer.shadowMap.enabled = false;
    } else {
      activePixelRatio = Math.min(maxDpr, (typeof IS_MOBILE_GPU !== 'undefined' && IS_MOBILE_GPU) ? 1.15 : 1.5);
      renderer.shadowMap.enabled = true;
    }
    if (Math.abs((renderer.getPixelRatio ? renderer.getPixelRatio() : 0) - activePixelRatio) > 0.01) {
      renderer.setPixelRatio(activePixelRatio);
    }
    updatePerfUI();
  }

  function applyCameraPreset(key, silent = false) {
    if (!CAM_PRESETS[key]) return;
    camPresetKey = key;
    const btn = document.getElementById('btn-cam-preset');
    if (btn) btn.title = `Camera: ${CAM_PRESETS[key].label}`;
    if (!silent && typeof showToast === 'function') {
      showToast(`Camera View: ${CAM_PRESETS[key].label}`, '#bae6fd');
    }
    if (!silent && typeof saveGame === 'function') saveGame();
  }

  function cycleCamera() {
    const order = ['hd2d', 'action', 'farm'];
    const next = order[(order.indexOf(camPresetKey) + 1) % order.length];
    applyCameraPreset(next, false);
  }

  function getCameraParams(dt, hasActiveBoss) {
    const target = CAM_PRESETS[camPresetKey] || CAM_PRESETS.hd2d;
    const k = Math.min(1, dt * 6.5);
    const wantBossMult = hasActiveBoss ? 0.92 : 1.0;
    bossZoomLerp += (wantBossMult - bossZoomLerp) * Math.min(1, dt * 3.5);
    camCurrent.dist += (target.dist * bossZoomLerp - camCurrent.dist) * k;
    camCurrent.height += (target.height * bossZoomLerp - camCurrent.height) * k;
    camCurrent.fov += (target.fov - camCurrent.fov) * k;
    camCurrent.lookY += (target.lookY - camCurrent.lookY) * k;
    if (typeof camera !== 'undefined' && Math.abs(camera.fov - camCurrent.fov) > 0.08) {
      camera.fov = camCurrent.fov;
      camera.updateProjectionMatrix();
    }
    return camCurrent;
  }

  function updatePerfUI() {
    const el = document.getElementById('engine-perf-readout');
    if (!el) return;
    let gpuTxt = '';
    if (typeof renderer !== 'undefined' && renderer.info) {
      const g = renderer.info.memory ? renderer.info.memory.geometries : 0;
      const dc = renderer.info.render ? renderer.info.render.calls : 0;
      gpuTxt = ` · G:${g} DC:${dc}`;
    }
    el.textContent = `${ENGINE_VERSION} · ${currentFps} FPS · ${qualityMode.toUpperCase()}${gpuTxt}`;
  }

  function triggerShake(amount = 0.35) {
    shakeTrauma = Math.min(1.0, Math.max(shakeTrauma, amount));
  }

  function tick(dt) {
    // 1. Rolling FPS monitor, Live GPU Telemetry & Dynamic Resolution Governor
    frameCount++;
    fpsTimer += dt;
    if (fpsTimer >= 1.2) {
      currentFps = Math.round(frameCount / fpsTimer);
      frameCount = 0;
      fpsTimer = 0;

      // Android WebGL Stability: Never call renderer.setPixelRatio() inside the render loop
      // (repeated backbuffer reallocation triggers webglcontextlost / white screen on Adreno & Mali GPUs).
      updatePerfUI();
    }

    // 2. Zero-Allocation Distance Culling for Islands & Billboard Props
    if (typeof p1 !== 'undefined') {
      const px = p1.pos.x, pz = p1.pos.z;

      // Island-level distance streamer
      if (typeof islandGroups !== 'undefined' && islandGroups.length) {
        const maxIslDist = qualityMode === 'battery' ? 115 : 155;
        let islVis = 0;
        for (let i = 0; i < islandGroups.length; i++) {
          const ig = islandGroups[i];
          const dx = ig.cx - px, dz = ig.cz - pz;
          const lim = maxIslDist + ig.radius;
          const show = (dx * dx + dz * dz) < (lim * lim);
          if (ig.group.visible !== show) ig.group.visible = show;
          if (show) islVis++;
        }
        visibleIslandsCount = islVis;
      }

      // Prop-level LOD culling
      if (typeof billboardProps !== 'undefined') {
        const maxDistSq = qualityMode === 'battery' ? 62 * 62 : 86 * 86;
        let vis = 0;
        for (let i = 0; i < billboardProps.length; i++) {
          const bp = billboardProps[i];
          if (!bp || !bp.plane) continue;
          const refObj = (bp.plane.parent && bp.plane.parent !== scene) ? bp.plane.parent : bp.plane;
          const dx = refObj.position.x - px;
          const dz = refObj.position.z - pz;
          const show = (dx * dx + dz * dz) < maxDistSq;
          bp.plane.visible = show;
          if (bp.shadow) bp.shadow.visible = show;
          if (show) vis++;
        }
        visiblePropsCount = vis;
      }
    }

    // 3. Smooth Trauma-Squared Camera Shake
    if (shakeTrauma > 0.005 && typeof camera !== 'undefined') {
      const mag = shakeTrauma * shakeTrauma * 0.55;
      camera.position.x += (Math.random() - 0.5) * mag;
      camera.position.y += (Math.random() - 0.5) * mag * 0.65;
      shakeTrauma = Math.max(0, shakeTrauma - dt * 2.6);
    } else {
      shakeTrauma = 0;
    }

    // 4. Update Zone Badge for Expansion Biomes
    if (window.SkybloomExpansion && typeof p1 !== 'undefined') {
      const zName = window.SkybloomExpansion.getZoneName(p1.pos.x, p1.pos.z);
      if (zName) {
        const zb = document.getElementById('zone-badge');
        if (zb) zb.textContent = zName;
      }
    }
  }

  // 5. Unified 5-Tab Chronicle Menu Controller
  let activeHubTab = 'world';
  function selectHubTab(tabId) {
    activeHubTab = tabId || 'world';
    document.querySelectorAll('.hub-tab-btn').forEach(btn => {
      const on = btn.dataset.hubTab === activeHubTab;
      btn.className = on
        ? 'hub-tab-btn ro-btn-gold py-1.5 px-1 text-[9px] font-rpg font-extrabold'
        : 'hub-tab-btn ro-btn py-1.5 px-1 text-[9px] font-rpg font-bold text-slate-300';
    });
    document.querySelectorAll('.hub-tab-pane').forEach(pane => {
      pane.classList.toggle('hidden', pane.dataset.hubPane !== activeHubTab);
    });
    refreshHubHeader();
  }

  function refreshHubHeader() {
    const sub = document.getElementById('hub-header-stats');
    if (sub && typeof state !== 'undefined') {
      const zone = (document.getElementById('zone-badge') || {}).textContent || 'Sanctuary';
      sub.textContent = `Lv.${state.level} · ${state.coins}Z · Day ${state.day} · ${zone}`;
    }
  }

  function quickSave() {
    if (typeof saveGame === 'function') saveGame();
    if (typeof Sound !== 'undefined' && Sound.click) Sound.click();
    if (typeof showToast === 'function') showToast('Game Saved (v4 Format)!', '#6ee7b7');
  }

  function getPrefs() {
    return { qualityMode, camPresetKey };
  }

  function applyPrefs(prefs) {
    if (!prefs) return;
    if (prefs.qualityMode) applyQuality(prefs.qualityMode);
    if (prefs.camPresetKey) applyCameraPreset(prefs.camPresetKey, true);
  }

  const api = {
    version: ENGINE_VERSION,
    getFps: () => currentFps,
    applyQuality,
    cycleQuality() {
      const order = ['auto', 'high', 'battery'];
      const next = order[(order.indexOf(qualityMode) + 1) % order.length];
      applyQuality(next);
      if (typeof showToast === 'function') showToast(`Graphics Quality: ${next.toUpperCase()}`, '#bae6fd');
      if (typeof saveGame === 'function') saveGame();
    },
    applyCameraPreset,
    cycleCamera,
    getCameraParams,
    triggerShake,
    tick,
    selectHubTab,
    refreshHubHeader,
    quickSave,
    getPrefs,
    applyPrefs,
    getStats: () => ({ fps: currentFps, qualityMode, camPresetKey, visiblePropsCount, visibleIslandsCount })
  };

  window.SkybloomEngine = api;
  window.SkybloomEngineV5 = api;

  window.addEventListener('load', () => {
    if (typeof state !== 'undefined' && state.enginePrefs) applyPrefs(state.enginePrefs);
    else applyQuality('auto');
    selectHubTab('world');
  });
})();

;

/* ====== MODULE: js/aether-engine-core.js ====== */
// Skybloom Chronicles — Aether Engine 2.5 Core (v17.5)
// Procedural PBR Bump Maps, Animated Water Caustics, 24h Celestial Sky/Sun/Starfield,
// InstancedMesh Biome Density (460+ props in 3 draw calls), 3D Windmill & Waterwheel,
// Live Directional Compass & In-Game GPU Performance Profiler.
(() => {
  const AETHER_VERSION = 'v19.1';
  let initialized = false;

  // Engine Feature Toggles
  const config = {
    dynamicSky: true,
    timeOfDay: 16.5, // Start in warm Octopath Golden Hour (0..24)
    timeSpeed: 0.14, // ~2.8 real minutes per full 24h cycle
    bumpEnabled: !(typeof IS_MOBILE_GPU !== 'undefined' && IS_MOBILE_GPU),
    compassEnabled: true
  };

  // Shared animation handles
  let waterCausticTex = null;
  let windmillBlades = null;
  let waterwheelMesh = null;
  let starField = null;
  let celestialDisc = null;
  let waypointBeam = null;
  let skyCanvas = null, skyCtx = null, skyTex = null;
  let skyUpdateAccum = 0;

  // Smoke & Ember zero-alloc pool
  const smokePool = [];
  const emberPool = [];

  // Instanced foliage/rocks handles
  let instGrass = null;
  let instRocks = null;
  let instCrystals = null;

  // FPS Sparkline Ring Buffer (60 samples)
  const fpsHistory = new Float32Array(60).fill(60);
  let fpsHead = 0;
  let fpsSampleAccum = 0;
  let framesInSample = 0;

  // =========================================================================
  // 1. PROCEDURAL PBR BUMP MAP & ANIMATED WATER CAUSTICS ENGINE
  // =========================================================================
  function makeProceduralBump(kind) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);

    // Deterministic PRNG for clean repeatable surface micro-relief
    let seed = kind.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 1337);
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    if (kind === 'cobble') {
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, 0, 128, 128);
      for (let r = 0; r < 8; r++) {
        for (let col = 0; col < 8; col++) {
          const ox = (r % 2) * 8;
          const x = (col * 16 + ox) % 128;
          const y = r * 16;
          const v = 165 + Math.floor(rnd() * 60);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x + 2, y + 2, 12, 12);
        }
      }
    } else if (kind === 'cliff') {
      for (let y = 0; y < 128; y += 8) {
        const v = 90 + Math.floor(rnd() * 95);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, 128, 7);
        ctx.fillStyle = '#303030';
        ctx.fillRect(0, y + 7, 128, 1);
      }
      for (let i = 0; i < 160; i++) {
        const v = 60 + Math.floor(rnd() * 140);
        ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 4 + rnd() * 14, 3 + rnd() * 6);
      }
    } else if (kind === 'plank') {
      for (let y = 0; y < 128; y += 16) {
        const v = 135 + Math.floor(rnd() * 55);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y + 1, 128, 14);
        ctx.fillStyle = '#2b2b2b';
        ctx.fillRect(0, y, 128, 2);
      }
    } else if (kind === 'obsidian') {
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 70; i++) {
        const v = 120 + Math.floor(rnd() * 110);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        const x = rnd() * 128, y = rnd() * 128;
        ctx.moveTo(x, y); ctx.lineTo(x + 14, y + 5); ctx.lineTo(x + 6, y + 16);
        ctx.fill();
      }
    } else {
      // grass / organic soil micro-blades
      for (let i = 0; i < 420; i++) {
        const v = 85 + Math.floor(rnd() * 135);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 3, 4 + rnd() * 6);
      }
    }

    const tex = (window.Engine4 ? Engine4.canvasToDataTex(c, { repeatWrap: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, encoding: THREE.LinearEncoding, releaseCanvas: true }) : new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  }

  function makeWaterCausticTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, 128, 128);
    // Shimmering cellular caustic rings
    for (let i = 0; i < 36; i++) {
      const x = (i * 37) % 128;
      const y = (i * 53) % 128;
      const r = 10 + (i % 4) * 5;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(186, 230, 253, 0.55)' : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const tex = (window.Engine4 ? Engine4.canvasToDataTex(c, { repeatWrap: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, releaseCanvas: true }) : new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 2.5);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  const bumpTextures = {};
  function applyPBRSurfaces() {
    if (typeof scene === 'undefined' || typeof TEX === 'undefined') return;
    bumpTextures.grass = makeProceduralBump('grass');
    bumpTextures.cobble = makeProceduralBump('cobble');
    bumpTextures.cliff = makeProceduralBump('cliff');
    bumpTextures.plank = makeProceduralBump('plank');
    bumpTextures.obsidian = makeProceduralBump('obsidian');
    waterCausticTex = makeWaterCausticTexture();

    scene.traverse(obj => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || !m.isMeshStandardMaterial || m.bumpMap) continue;
        if (m.map === TEX.grass || m.map === TEX.autumnGrass) {
          m.bumpMap = bumpTextures.grass; m.bumpScale = 0.08; m.needsUpdate = true;
        } else if (m.map === TEX.cobble || m.map === TEX.shrineStone) {
          m.bumpMap = bumpTextures.cobble; m.bumpScale = 0.14; m.needsUpdate = true;
        } else if (m.map === TEX.cliffWall) {
          m.bumpMap = bumpTextures.cliff; m.bumpScale = 0.22; m.needsUpdate = true;
        } else if (m.map === TEX.plank || m.map === TEX.timber) {
          m.bumpMap = bumpTextures.plank; m.bumpScale = 0.1; m.needsUpdate = true;
        } else if (m.map === TEX.obsidian) {
          m.bumpMap = bumpTextures.obsidian; m.bumpScale = 0.18; m.needsUpdate = true;
        }
      }
    });

    // Upgrade ponds & fountain water to animated caustics
    [typeof pond !== 'undefined' ? pond : null,
     typeof southPond !== 'undefined' ? southPond : null,
     typeof fWater !== 'undefined' ? fWater : null].forEach(w => {
      if (w && w.material) {
        w.material.map = waterCausticTex;
        w.material.roughness = 0.12;
        w.material.metalness = 0.18;
        w.material.needsUpdate = true;
      }
    });
  }

  function setBumpEnabled(on) {
    config.bumpEnabled = !!on;
    if (typeof scene === 'undefined') return;
    scene.traverse(obj => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (m && m.isMeshStandardMaterial && m.bumpMap) {
          m.bumpScale = config.bumpEnabled ? 0.14 : 0;
        }
      }
    });
  }

  // =========================================================================
  // 2. CONTINUOUS 24-HOUR CELESTIAL SKY, SUN/MOON ARC & STARFIELD
  // =========================================================================
  const SKY_STOPS = [
    { h: 0.0,  top: [6, 10, 26],   mid: [16, 28, 60],   bot: [30, 50, 92],   fog: [14, 24, 52],   sun: [130, 185, 250], sunI: 0.95, hSky: [135, 180, 245], hGnd: [14, 20, 40], stars: 0.95 },
    { h: 5.5,  top: [26, 22, 62],  mid: [168, 86, 114], bot: [246, 180, 128],fog: [135, 92, 108], sun: [255, 182, 122], sunI: 1.35, hSky: [255, 206, 175], hGnd: [34, 26, 46], stars: 0.35 },
    { h: 9.0,  top: [32, 68, 122], mid: [112, 162, 212],bot: [244, 222, 178],fog: [166, 182, 196],sun: [255, 238, 198], sunI: 1.65, hSky: [255, 246, 224], hGnd: [42, 60, 48], stars: 0.0  },
    { h: 13.5, top: [28, 78, 148], mid: [108, 174, 238],bot: [224, 240, 255],fog: [176, 198, 216],sun: [255, 248, 228], sunI: 1.80, hSky: [236, 246, 255], hGnd: [48, 68, 52], stars: 0.0  },
    { h: 17.2, top: [29, 45, 79],  mid: [128, 92, 116], bot: [244, 188, 118],fog: [162, 134, 120],sun: [255, 198, 118], sunI: 1.72, hSky: [255, 228, 186], hGnd: [38, 52, 44], stars: 0.12 },
    { h: 20.0, top: [20, 17, 46],  mid: [106, 48, 82],  bot: [224, 114, 72], fog: [96, 52, 74],   sun: [255, 140, 82],  sunI: 1.30, hSky: [235, 162, 146], hGnd: [28, 20, 42], stars: 0.58 },
    { h: 24.0, top: [6, 10, 26],   mid: [16, 28, 60],   bot: [30, 50, 92],   fog: [14, 24, 52],   sun: [130, 185, 250], sunI: 0.95, hSky: [135, 180, 245], hGnd: [14, 20, 40], stars: 0.95 }
  ];

  function lerpRGB(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }
  function rgbHex(c) { return (c[0] << 16) | (c[1] << 8) | c[2]; }
  function rgbCss(c) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

  function initSkyAndStars() {
    if (typeof scene === 'undefined') return;
    // Reusable gradient canvas for zero-allocation dynamic sky updates
    skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16; skyCanvas.height = 256;
    skyCtx = skyCanvas.getContext('2d', { willReadFrequently: true });
    skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex._isAetherSky = true;
    skyTex.encoding = THREE.sRGBEncoding;

    // 320-star 3D dome (1 draw call!)
    const starCount = 320;
    const sGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 310;
      sPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      sPos[i * 3 + 1] = Math.cos(phi) * r;
      sPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    starField = new THREE.Points(sGeo, new THREE.PointsMaterial({
      color: 0xe0f2fe, size: 1.7, transparent: true, opacity: 0.0, depthWrite: false, fog: false
    }));
    scene.add(starField);

    // Visible Glowing Sun / Moon Celestial Disc
    celestialDisc = new THREE.Mesh(
      new THREE.CircleGeometry(14, 20),
      new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.85, fog: false, depthWrite: false })
    );
    scene.add(celestialDisc);
  }

  function updateDynamicSky(dt, now) {
    if (!config.dynamicSky || typeof skyMesh === 'undefined' || !skyMesh) return;
    config.timeOfDay = (config.timeOfDay + dt * config.timeSpeed) % 24;
    skyUpdateAccum += dt;
    if (skyUpdateAccum < 4.0) return;
    skyUpdateAccum = 0;

    const h = config.timeOfDay;
    let s0 = SKY_STOPS[0], s1 = SKY_STOPS[1];
    for (let i = 0; i < SKY_STOPS.length - 1; i++) {
      if (h >= SKY_STOPS[i].h && h <= SKY_STOPS[i + 1].h) {
        s0 = SKY_STOPS[i]; s1 = SKY_STOPS[i + 1]; break;
      }
    }
    const span = Math.max(0.01, s1.h - s0.h);
    const t = (h - s0.h) / span;

    const top = lerpRGB(s0.top, s1.top, t);
    const mid = lerpRGB(s0.mid, s1.mid, t);
    const bot = lerpRGB(s0.bot, s1.bot, t);
    const fog = lerpRGB(s0.fog, s1.fog, t);
    const sun = lerpRGB(s0.sun, s1.sun, t);
    const hSky = lerpRGB(s0.hSky, s1.hSky, t);
    const hGnd = lerpRGB(s0.hGnd, s1.hGnd, t);
    const sunI = s0.sunI + (s1.sunI - s0.sunI) * t;
    const starOp = s0.stars + (s1.stars - s0.stars) * t;

    const g = skyCtx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, rgbCss(top));
    g.addColorStop(0.5, rgbCss(mid));
    g.addColorStop(1, rgbCss(bot));
    skyCtx.fillStyle = g;
    skyCtx.fillRect(0, 0, 16, 256);
    skyTex.needsUpdate = true;
    if (skyMesh.material.map !== skyTex) {
      skyMesh.material.map = skyTex;
      skyMesh.material.needsUpdate = true;
    }

    if (scene.fog) scene.fog.color.setHex(rgbHex(fog));
    if (typeof hemiLight !== 'undefined') {
      hemiLight.color.setHex(rgbHex(hSky));
      hemiLight.groundColor.setHex(rgbHex(hGnd));
    }
    if (typeof sunLight !== 'undefined') {
      sunLight.color.setHex(rgbHex(sun));
      sunLight.intensity = sunI;
    }
    if (starField) {
      starField.material.opacity = starOp * (0.85 + Math.sin(now * 2.1) * 0.15);
      starField.rotation.y = now * 0.004;
    }
    if (celestialDisc && typeof camera !== 'undefined') {
      const isNight = h < 5.5 || h > 20.0;
      const arcAngle = ((h - 6) / 12) * Math.PI;
      const dist = 260;
      const cx = (typeof camTarget !== 'undefined' ? camTarget.x : 0) + Math.cos(arcAngle) * dist * 0.72;
      const cy = Math.max(24, Math.abs(Math.sin(arcAngle)) * 145 + 24);
      const cz = (typeof camTarget !== 'undefined' ? camTarget.z : 0) - 180;
      celestialDisc.position.set(cx, cy, cz);
      celestialDisc.quaternion.copy(camera.quaternion);
      celestialDisc.material.color.setHex(isNight ? 0xdbeafe : 0xffe4a0);
    }
  }

  // =========================================================================
  // 3. INSTANCEDMESH BIOME DENSITY + 3D ANIMATED LANDMARKS
  // =========================================================================
  function buildInstancedBiomeDensity() {
    if (typeof scene === 'undefined' || !THREE.InstancedMesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Island regions to populate with lush grass/flowers, stones, and crystals
    const zones = [
      { cx: 0,   cy: 0.0,  cz: 0,   w: 36, d: 30, count: 72, palette: [0x4ade80, 0x22c55e, 0xfde047, 0xf472b6], skipCenter: true },
      { cx: 0,   cy: -0.4, cz: 46,  w: 32, d: 26, count: 64, palette: [0x4ade80, 0x86efac, 0xfacc15, 0xfb923c] },
      { cx: 46,  cy: 0.4,  cz: -1,  w: 30, d: 26, count: 56, palette: [0xf97316, 0xea580c, 0xfbbf24, 0x84cc16] },
      { cx: 46,  cy: 1.1,  cz: -46, w: 30, d: 26, count: 44, palette: [0xf59e0b, 0xd97706, 0xfde68a] },
      { cx: 0,   cy: 0.7,  cz: -46, w: 30, d: 26, count: 44, palette: [0x38bdf8, 0x7dd3fc, 0xa5f3fc] },
      { cx: 0,   cy: 1.5,  cz: -92, w: 34, d: 28, count: 40, palette: [0x60a5fa, 0x93c5fd, 0xc4b5fd] }
    ];

    // 320 Instanced Grass/Wildflower Tufts in ONE draw call
    const totalGrass = zones.reduce((s, z) => s + z.count, 0);
    const grassGeo = new THREE.ConeGeometry(0.16, 0.52, 4);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });
    instGrass = new THREE.InstancedMesh(grassGeo, grassMat, totalGrass);
    instGrass.receiveShadow = true;

    let seed = 481516;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    let idx = 0;
    zones.forEach(z => {
      for (let i = 0; i < z.count; i++) {
        let x = z.cx + (rnd() - 0.5) * z.w;
        let zz = z.cz + (rnd() - 0.5) * z.d;
        // Keep Sanctuary plaza & farm plots uncluttered
        if (z.skipCenter && Math.abs(x) < 9.5 && zz > -10 && zz < 10) {
          x = (x < 0 ? -12 : 12) + (rnd() - 0.5) * 6;
        }
        const sc = 0.7 + rnd() * 0.85;
        dummy.position.set(x, z.cy + 0.22 * sc, zz);
        dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.25);
        dummy.scale.set(sc, sc * (0.85 + rnd() * 0.5), sc);
        dummy.updateMatrix();
        instGrass.setMatrixAt(idx, dummy.matrix);
        color.setHex(z.palette[Math.floor(rnd() * z.palette.length)]);
        instGrass.setColorAt(idx, color);
        idx++;
      }
    });
    instGrass.instanceMatrix.needsUpdate = true;
    if (instGrass.instanceColor) instGrass.instanceColor.needsUpdate = true;
    scene.add(instGrass);

    // 110 Instanced Mossy Cliff Stones & Path Boulders in ONE draw call
    const rockGeo = new THREE.DodecahedronGeometry(0.36, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, flatShading: true });
    instRocks = new THREE.InstancedMesh(rockGeo, rockMat, 110);
    instRocks.receiveShadow = true;
    for (let i = 0; i < 110; i++) {
      const z = zones[i % zones.length];
      const edge = (i % 2 === 0 ? 1 : -1);
      const x = z.cx + edge * (z.w * 0.44 + (rnd() - 0.5) * 3.0);
      const zz = z.cz + (rnd() - 0.5) * z.d * 0.9;
      const sx = 0.65 + rnd() * 1.1, sy = 0.45 + rnd() * 0.65, sz = 0.65 + rnd() * 1.0;
      dummy.position.set(x, z.cy + 0.14 * sy, zz);
      dummy.rotation.set(rnd() * 0.4, rnd() * Math.PI * 2, rnd() * 0.4);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      instRocks.setMatrixAt(i, dummy.matrix);
    }
    instRocks.instanceMatrix.needsUpdate = true;
    scene.add(instRocks);

    // 48 Instanced Glowing Perimeter Aether Crystals in ONE draw call
    const crysGeo = new THREE.OctahedronGeometry(0.24, 0);
    const crysMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, flatShading: true });
    instCrystals = new THREE.InstancedMesh(crysGeo, crysMat, 48);
    for (let i = 0; i < 48; i++) {
      const z = zones[i % zones.length];
      const ang = (i / 48) * Math.PI * 2 * 3;
      const x = z.cx + Math.cos(ang) * (z.w * 0.46);
      const zz = z.cz + Math.sin(ang) * (z.d * 0.46);
      const sc = 0.7 + rnd() * 0.9;
      dummy.position.set(x, z.cy + 0.35 * sc, zz);
      dummy.rotation.set(0, rnd() * Math.PI, (rnd() - 0.5) * 0.3);
      dummy.scale.set(sc * 0.7, sc * 1.6, sc * 0.7);
      dummy.updateMatrix();
      instCrystals.setMatrixAt(i, dummy.matrix);
    }
    instCrystals.instanceMatrix.needsUpdate = true;
    scene.add(instCrystals);
  }

  function buildAnimatedLandmarks() {
    if (typeof scene === 'undefined') return;

    // A. Animated 3D Sanctuary Windmill overlooking the Homestead
    const wm = new THREE.Group();
    wm.position.set(-14.2, 0.0, 9.8);
    wm.rotation.y = 0.55;
    const wmBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.65, 5.2, 8),
      new THREE.MeshStandardMaterial({ map: TEX.timber, roughness: 0.88 })
    );
    wmBase.position.y = 2.6; wmBase.castShadow = true; wmBase.receiveShadow = true;
    wm.add(wmBase);
    const wmRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 1.8, 8),
      new THREE.MeshStandardMaterial({ map: TEX.roof, roughness: 0.8 })
    );
    wmRoof.position.y = 6.0; wmRoof.castShadow = true;
    wm.add(wmRoof);

    windmillBlades = new THREE.Group();
    windmillBlades.position.set(0, 4.45, 1.32);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x3b2313 }));
    hub.rotation.x = Math.PI / 2;
    windmillBlades.add(hub);
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9, side: THREE.DoubleSide });
    const armMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const armG = new THREE.Group();
      armG.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 0.12), armMat);
      spar.position.y = 1.55; armG.add(spar);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.35, 0.04), sailMat);
      sail.position.set(0.38, 1.85, 0.04); sail.castShadow = true; armG.add(sail);
      windmillBlades.add(armG);
    }
    wm.add(windmillBlades);
    scene.add(wm);

    // B. Animated 3D Waterwheel beside Sanctuary Pond
    const ww = new THREE.Group();
    ww.position.set(14.8, 0.45, 7.6);
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.12, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
    );
    ww.add(wheelRim);
    const paddleMat = new THREE.MeshStandardMaterial({ color: 0x784928, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.36), paddleMat);
      pad.rotation.z = a;
      ww.add(pad);
    }
    waterwheelMesh = ww;
    scene.add(ww);

    // C. Pooled Chimney Smoke & Campfire Embers (24 meshes total, 0 runtime allocs)
    const smokeGeo = new THREE.DodecahedronGeometry(0.26, 0);
    const emberGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    for (let i = 0; i < 12; i++) {
      const sm = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.35, depthWrite: false }));
      sm.position.set(-10.2, 5.2 + i * 0.45, -6.0);
      scene.add(sm);
      smokePool.push({ mesh: sm, phase: i / 12 });

      const em = new THREE.Mesh(emberGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xfb923c : 0xfde047, transparent: true, opacity: 0.85 }));
      em.position.set(-7.5, 0.6 + i * 0.25, -2.5);
      scene.add(em);
      emberPool.push({ mesh: em, phase: i / 12, ang: i * 1.3 });
    }

    // D. Upgrade moveMarker with Vertical Pulsing Waypoint Beacon Beam
    if (typeof moveMarker !== 'undefined' && moveMarker) {
      waypointBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.24, 2.2, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      waypointBeam.rotation.x = Math.PI / 2;
      waypointBeam.position.z = 1.1;
      moveMarker.add(waypointBeam);
    }
  }

  // =========================================================================
  // 4. LIVE DIRECTIONAL COMPASS BAR & ENGINE PROFILER MODAL
  // =========================================================================
  function injectEngineUI() {
    if (document.getElementById('aether-compass-wrap')) return;

    // Top-center sleek directional compass bar
    const compass = document.createElement('div');
    compass.id = 'aether-compass-wrap';
    compass.className = 'fixed top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none hidden sm:flex items-center justify-center';
    compass.innerHTML = `
      <div class="ro-glass px-3 py-0.5 flex items-center gap-2 text-[9px] font-rpg font-bold tracking-widest text-amber-100/90 border border-amber-300/30">
        <span id="compass-dir" class="text-amber-300">N</span>
        <span class="text-slate-500">|</span>
        <span id="compass-target" class="text-cyan-200 font-sans tracking-normal">⌂ Sanctuary</span>
        <span class="text-slate-500">|</span>
        <span id="compass-clock" class="text-amber-200 font-mono tracking-normal">16:30</span>
      </div>`;
    document.body.appendChild(compass);

    // Live Engine 2.5 Inspector & Control Modal
    const modal = document.createElement('div');
    modal.id = 'aether-profiler-modal';
    modal.className = 'fixed inset-0 z-50 hidden bg-slate-950/80 backdrop-blur-sm items-center justify-center p-3';
    modal.innerHTML = `
      <div class="ro-panel w-full max-w-md max-h-[88vh] overflow-y-auto rounded-xl p-4 border border-cyan-400/55">
        <div class="flex items-center justify-between mb-2.5">
          <div>
            <h2 class="font-rpg font-extrabold text-sm text-cyan-200">⚡ Aether Engine 3.5 Inspector</h2>
            <div class="text-[10px] text-slate-400">Real-Time GPU Telemetry, Camera &amp; Atmosphere</div>
          </div>
          <button type="button" onclick="closeAllModals()" class="ro-btn px-2.5 py-1 text-xs font-bold">✕</button>
        </div>

        <div class="bg-slate-950/75 border border-cyan-500/25 rounded-lg p-2 mb-2.5">
          <div class="flex items-center justify-between text-[10px] font-mono text-emerald-300 mb-1">
            <span id="prof-fps-lbl">60 FPS</span>
            <span id="prof-gpu-lbl" class="text-cyan-200">DC: 0 · Tri: 0 · Geo: 0</span>
          </div>
          <canvas id="prof-sparkline" width="360" height="44" class="w-full h-[44px] rounded bg-slate-900/80"></canvas>
        </div>

        <div class="grid grid-cols-3 gap-1.5 mb-2.5 text-[10px] font-rpg font-bold">
          <button type="button" onclick="SkybloomEngine.applyQuality('auto'); AetherEngine.refreshProfiler();" class="ro-btn py-1.5 text-emerald-200">AUTO GFX</button>
          <button type="button" onclick="SkybloomEngine.applyQuality('high'); AetherEngine.refreshProfiler();" class="ro-btn py-1.5 text-amber-200">HIGH GFX</button>
          <button type="button" onclick="SkybloomEngine.applyQuality('battery'); AetherEngine.refreshProfiler();" class="ro-btn py-1.5 text-sky-200">BATTERY</button>
        </div>

        <div class="grid grid-cols-3 gap-1.5 mb-2.5 text-[10px] font-rpg font-bold">
          <button type="button" onclick="SkybloomEngine.applyCameraPreset('hd2d'); AetherEngine.refreshProfiler();" class="ro-btn py-1.5 text-amber-100">🎥 HD-2D</button>
          <button type="button" onclick="SkybloomEngine.applyCameraPreset('action'); AetherEngine.refreshProfiler();" class="ro-btn py-1.5 text-rose-200">🎥 ACTION</button>
          <button type="button" onclick="SkybloomEngine.applyCameraPreset('farm'); AetherEngine.refreshProfiler();" class="ro-btn py-1.5 text-emerald-200">🎥 FARM</button>
        </div>

        <div class="text-[10px] font-rpg font-bold text-amber-200/90 mb-1">Celestial Time-of-Day</div>
        <div class="grid grid-cols-5 gap-1 mb-3 text-[9px] font-bold">
          <button type="button" onclick="AetherEngine.setTime(6.0)" class="ro-btn py-1.5 text-rose-200">Dawn</button>
          <button type="button" onclick="AetherEngine.setTime(12.5)" class="ro-btn py-1.5 text-sky-200">Noon</button>
          <button type="button" onclick="AetherEngine.setTime(17.2)" class="ro-btn py-1.5 text-amber-200">Golden</button>
          <button type="button" onclick="AetherEngine.setTime(22.5)" class="ro-btn py-1.5 text-indigo-200">Night</button>
          <button type="button" id="btn-prof-cycle" onclick="AetherEngine.toggleDynamicSky()" class="ro-btn-gold py-1.5">AUTO</button>
        </div>

        <div class="flex items-center justify-between gap-2 text-[10px]">
          <button type="button" id="btn-prof-bump" onclick="AetherEngine.toggleBump()" class="flex-1 ro-btn py-1.5 font-bold text-cyan-200">PBR Bump: ON</button>
          <button type="button" onclick="SkybloomEngine.quickSave()" class="flex-1 ro-btn-gold py-1.5 font-bold">💾 Quick Save (v4)</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    // Rewire FPS pill button to open Aether Engine Inspector
    const perfSpan = document.getElementById('engine-perf-readout');
    if (perfSpan && perfSpan.parentElement) {
      perfSpan.parentElement.setAttribute('onclick', 'window.AetherEngine && AetherEngine.openProfiler()');
    }
  }

  function updateCompass() {
    const wrap = document.getElementById('aether-compass-wrap');
    if (!wrap || typeof p1 === 'undefined' || typeof state === 'undefined') return;
    const bossOpen = document.getElementById('boss-bar-wrap') && !document.getElementById('boss-bar-wrap').classList.contains('hidden');
    if (!state.started || !config.compassEnabled || bossOpen || state.photoMode) {
      wrap.classList.add('hidden');
      wrap.classList.remove('flex');
      return;
    }
    wrap.classList.remove('hidden');
    wrap.classList.add('flex');

    const dirs = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
    const yaw = typeof camYaw !== 'undefined' ? camYaw : 0;
    const norm = (((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const dirIdx = Math.round(norm / (Math.PI / 4)) % 8;
    const dirEl = document.getElementById('compass-dir');
    if (dirEl) dirEl.textContent = dirs[dirIdx];

    // Show nearest live boss or nearest waystone distance
    let tgtTxt = '⌂ Sanctuary';
    if (typeof enemies !== 'undefined') {
      let nearBoss = null, bestD = 95;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive || !e.boss) continue;
        const d = Math.hypot(e.pos.x - p1.pos.x, e.pos.z - p1.pos.z);
        if (d < bestD) { bestD = d; nearBoss = e; }
      }
      if (nearBoss) tgtTxt = `☠ ${nearBoss.name} (${Math.round(bestD)}m)`;
      else if (typeof waystones !== 'undefined' && waystones.length) {
        let nw = waystones[0], wd = 999;
        for (let i = 0; i < waystones.length; i++) {
          const d = Math.hypot(waystones[i].x - p1.pos.x, waystones[i].z - p1.pos.z);
          if (d < wd) { wd = d; nw = waystones[i]; }
        }
        tgtTxt = `◆ ${nw.name} (${Math.round(wd)}m)`;
      }
    }
    const tgtEl = document.getElementById('compass-target');
    if (tgtEl) tgtEl.textContent = tgtTxt;

    const hh = Math.floor(config.timeOfDay);
    const mm = Math.floor((config.timeOfDay - hh) * 60);
    const clkEl = document.getElementById('compass-clock');
    if (clkEl) clkEl.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function refreshProfiler() {
    const fpsLbl = document.getElementById('prof-fps-lbl');
    const gpuLbl = document.getElementById('prof-gpu-lbl');
    const st = window.SkybloomEngine ? SkybloomEngine.getStats() : { fps: 60, qualityMode: 'auto', camPresetKey: 'hd2d' };
    if (fpsLbl) fpsLbl.textContent = `${AETHER_VERSION} · ${st.fps} FPS · ${st.qualityMode.toUpperCase()} · ${st.camPresetKey.toUpperCase()}`;
    if (gpuLbl && typeof renderer !== 'undefined' && renderer.info) {
      const r = renderer.info.render || {};
      const m = renderer.info.memory || {};
      gpuLbl.textContent = `DC:${r.calls || 0} · Tri:${Math.round((r.triangles || 0) / 1000)}k · Geo:${m.geometries || 0}`;
    }
    const bumpBtn = document.getElementById('btn-prof-bump');
    if (bumpBtn) bumpBtn.textContent = `PBR Bump: ${config.bumpEnabled ? 'ON' : 'OFF'}`;
    const cycBtn = document.getElementById('btn-prof-cycle');
    if (cycBtn) cycBtn.textContent = config.dynamicSky ? 'AUTO' : 'HOLD';

    // Draw 60-sample FPS sparkline
    const cv = document.getElementById('prof-sparkline');
    if (cv) {
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(cv.width, 12); ctx.stroke();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 60; i++) {
        const val = fpsHistory[(fpsHead + i) % 60];
        const x = (i / 59) * cv.width;
        const y = cv.height - Math.min(1, val / 65) * (cv.height - 6) - 3;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // =========================================================================
  // 5. MAIN PER-FRAME UPDATE (ZERO ALLOCATIONS)
  // =========================================================================
  let uiAccum = 0;
  function init() {
    if (initialized || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    initialized = true;
    if (config.bumpEnabled) applyPBRSurfaces(); else { waterCausticTex = makeWaterCausticTexture(); [typeof pond !== 'undefined' ? pond : null, typeof southPond !== 'undefined' ? southPond : null, typeof fWater !== 'undefined' ? fWater : null].forEach(w => { if (w && w.material) { w.material.map = waterCausticTex; w.material.needsUpdate = true; } }); }
    initSkyAndStars();
    buildInstancedBiomeDensity();
    buildAnimatedLandmarks();
    injectEngineUI();
  }

  function tick(dt, now) {
    if (!initialized) init();

    // Scroll animated water caustics
    if (waterCausticTex) {
      waterCausticTex.offset.x = (now * 0.06) % 1;
      waterCausticTex.offset.y = (now * 0.045) % 1;
    }

    // Rotate 3D Sanctuary Windmill & Waterwheel
    if (windmillBlades) windmillBlades.rotation.z -= dt * 0.72;
    if (waterwheelMesh) waterwheelMesh.rotation.z -= dt * 1.15;

    // Animate pooled chimney smoke & campfire embers
    for (let i = 0; i < smokePool.length; i++) {
      const sp = smokePool[i];
      const t = (now * 0.22 + sp.phase) % 1;
      sp.mesh.position.set(-10.2 + Math.sin(now + i) * 0.35 * t, 5.2 + t * 4.2, -6.0 + t * 0.6);
      const sc = 0.45 + t * 1.4;
      sp.mesh.scale.setScalar(sc);
      sp.mesh.material.opacity = (1 - t) * 0.32;

      const em = emberPool[i];
      const et = (now * 0.55 + em.phase) % 1;
      em.mesh.position.set(-7.5 + Math.cos(now * 2 + em.ang) * 0.38 * et, 0.5 + et * 2.6, -2.5 + Math.sin(now * 2 + em.ang) * 0.38 * et);
      em.mesh.material.opacity = (1 - et) * 0.9;
    }

    // Dynamic 24h Sky & Celestial Arc
    updateDynamicSky(dt, now);

    // Record FPS sparkline
    framesInSample++;
    fpsSampleAccum += dt;
    if (fpsSampleAccum >= 0.25) {
      fpsHistory[fpsHead] = Math.min(65, Math.round(framesInSample / fpsSampleAccum));
      fpsHead = (fpsHead + 1) % 60;
      framesInSample = 0;
      fpsSampleAccum = 0;
    }

    // Update Compass & Profiler at 4 Hz
    uiAccum += dt;
    if (uiAccum >= 0.25) {
      uiAccum = 0;
      updateCompass();
      const pm = document.getElementById('aether-profiler-modal');
      if (pm && !pm.classList.contains('hidden')) refreshProfiler();
    }
  }

  window.AetherEngine = {
    version: AETHER_VERSION,
    tick,
    openProfiler() {
      if (typeof openModal === 'function') openModal('aether-profiler-modal');
      refreshProfiler();
    },
    refreshProfiler,
    setTime(hour) {
      config.timeOfDay = hour % 24;
      config.dynamicSky = true;
      skyUpdateAccum = 1;
      updateDynamicSky(0, performance.now() / 1000);
      refreshProfiler();
      if (typeof showToast === 'function') showToast(`Sky Time set to ${String(Math.floor(hour)).padStart(2, '0')}:00`, '#fde68a');
    },
    toggleDynamicSky() {
      config.dynamicSky = !config.dynamicSky;
      refreshProfiler();
    },
    toggleBump() {
      setBumpEnabled(!config.bumpEnabled);
      refreshProfiler();
    },
    getConfig: () => config
  };
})();

;

/* ====== MODULE: js/aether-engine-v3.js ====== */
// Skybloom Chronicles — Aether Engine 3.0 (v18.0)
// Next-Gen HD-2D 3D World Overhaul:
// 1. Multi-Story 3D Architecture across all 7 Islands (Starlight Inn, Plaza Archway,
//    Homestead Barn & Trellises, Sunmeadow Pergola, Emberwood Outpost, Shrine Halo,
//    Obsidian Magma Fissures, Starfall Celestial Orrery)
// 2. Instanced 3D Stylized Layered Trees (Trunks + Multi-Tier Foliage Canopies) & Cobble Paths
// 3. Real-Time Volumetric 3D Weather Engine (Rain Streaks, Lightning, Biome Petals/Leaves/Embers/Snow)
// 4. Living Sky World (Flock of Gliding 3D Sky Birds + Cruising Distant Sky-Airships)
// 5. HD-2D Optical Atmosphere (Warm Tilt-Shift Vignette, Soft Lantern Halos, 3D Combat Shockwaves)
(() => {
  const V3_VERSION = 'v18.0';
  let initialized = false;

  const fxConfig = {
    weather: 'auto', // 'auto' | 'clear' | 'petals' | 'rain' | 'storm' | 'snow'
    hd2dVignette: true,
    birdsEnabled: true
  };

  // Animated handles
  const animatedRings = [];
  const magmaStrips = [];
  const lanternHalos = [];
  const skyBirds = [];
  const skyAirships = [];
  let weatherPoints = null;
  let weatherVel = null;
  let weatherModeActive = 'petals';
  let lightningTimer = 6.0;
  let lightningFlash = 0;

  // Zero-alloc 3D Shockwave Ring Pool (12 rings)
  const shockPool = [];
  const activeShocks = [];

  // =========================================================================
  // 1. SHARED ARCHITECTURAL MATERIALS (Zero Material Bloat on Android GPU)
  // =========================================================================
  function createArchMaterials() {
    return {
      stone: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, flatShading: true }),
      stoneDark: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, flatShading: true }),
      timber: new THREE.MeshStandardMaterial({ map: TEX.timber, roughness: 0.86 }),
      plank: new THREE.MeshStandardMaterial({ map: TEX.plank, roughness: 0.9 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x452716, roughness: 0.9 }),
      roofRed: new THREE.MeshStandardMaterial({ map: TEX.roof, roughness: 0.78 }),
      roofBlue: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.76, flatShading: true }),
      windowGlow: new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.35 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.35 }),
      cyanGlow: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 1.25 }),
      lavaGlow: new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 1.7 }),
      hay: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.95, flatShading: true }),
      sail: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85, side: THREE.DoubleSide }),
      bannerCrimson: new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.8, side: THREE.DoubleSide }),
      bannerAzure: new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.8, side: THREE.DoubleSide })
    };
  }

  function makeGlowHaloTex(hexCss) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, hexCss);
    g.addColorStop(0.4, hexCss.replace('1)', '0.45)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = (window.Engine4 ? Engine4.canvasToDataTex(c, { repeatWrap: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, releaseCanvas: true }) : new THREE.CanvasTexture(c));
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // =========================================================================
  // 2. GRAND 3D ARCHITECTURE ACROSS ALL 7 ISLANDS
  // =========================================================================
  function buildGrandArchitecture(M) {
    const haloWarmMat = new THREE.SpriteMaterial({ map: makeGlowHaloTex('rgba(255,210,120,1)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.72 });
    const haloCyanMat = new THREE.SpriteMaterial({ map: makeGlowHaloTex('rgba(100,220,255,1)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 });

    function addHalo(parent, x, y, z, scale, mat) {
      const sp = new THREE.Sprite(mat || haloWarmMat);
      sp.position.set(x, y, z);
      sp.scale.set(scale, scale, 1);
      parent.add(sp);
      lanternHalos.push({ sprite: sp, baseScale: scale, phase: x * 0.7 + z * 0.5 });
    }

    // --- A. SANCTUARY: GRAND TWO-STORY "STARLIGHT INN & TAVERN" (East of Plaza) ---
    const inn = new THREE.Group();
    inn.position.set(11.6, 0.0, -7.2);
    inn.rotation.y = -0.32;
    // Stone foundation + Ground floor
    const innBase = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.8, 5.0), M.stone);
    innBase.position.y = 1.4; innBase.castShadow = true; innBase.receiveShadow = true; inn.add(innBase);
    // Overhanging 2nd-story half-timber floor (authentic medieval JRPG silhouette!)
    const innUpper = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.7, 5.5), M.timber);
    innUpper.position.y = 4.15; innUpper.castShadow = true; innUpper.receiveShadow = true; inn.add(innUpper);
    // Steep double-pitched roof
    const innRoof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 3.2, 4), M.roofBlue);
    innRoof.position.y = 7.0; innRoof.rotation.y = Math.PI / 4; innRoof.castShadow = true; inn.add(innRoof);
    // Stone Chimney
    const innChim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.4, 0.9), M.stoneDark);
    innChim.position.set(-2.2, 6.2, -1.2); innChim.castShadow = true; inn.add(innChim);
    // Warm glowing windows (front & side)
    [[-1.8, 1.5, 2.54], [1.8, 1.5, 2.54], [-1.9, 4.1, 2.78], [0, 4.1, 2.78], [1.9, 4.1, 2.78]].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.1), M.windowGlow);
      w.position.set(wx, wy, wz); inn.add(w);
    });
    // Wooden Porch & Hanging Sign
    const porch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 1.8), M.plank);
    porch.position.set(0, 0.14, 3.2); porch.receiveShadow = true; inn.add(porch);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.0, 0.14), M.woodDark);
    door.position.set(0, 1.15, 2.52); inn.add(door);
    addHalo(inn, 0, 2.6, 3.1, 2.8, haloWarmMat);
    scene.add(inn);

    // --- B. SANCTUARY: STONE TRIUMPHAL ARCHWAY (North Gate to Aether Shrine) ---
    const arch = new THREE.Group();
    arch.position.set(0, 0.0, -15.4);
    [-2.8, 2.8].forEach(ox => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.6, 1.1), M.stone);
      pil.position.set(ox, 2.3, 0); pil.castShadow = true; pil.receiveShadow = true; arch.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 1.45), M.stoneDark);
      cap.position.set(ox, 4.75, 0); arch.add(cap);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.4), M.bannerAzure);
      ban.position.set(ox, 2.7, 0.6); arch.add(ban);
      addHalo(arch, ox, 5.2, 0, 2.1, haloCyanMat);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.95, 1.3), M.stone);
    lintel.position.set(0, 5.25, 0); lintel.castShadow = true; arch.add(lintel);
    const archGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), M.cyanGlow);
    archGem.position.set(0, 6.2, 0); arch.add(archGem);
    bobbingProps.push({ mesh: archGem, baseY: 6.2, phase: 0.5, amp: 0.16, spin: true });
    scene.add(arch);

    // --- C. SANCTUARY HOMESTEAD: BARN SILO, HAY BALES & FARM FENCE PERIMETER ---
    const barn = new THREE.Group();
    barn.position.set(-10.8, 0.0, 6.6);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 4.8, 10), M.stone);
    silo.position.y = 2.4; silo.castShadow = true; barn.add(silo);
    const siloCap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.6, 10), M.roofRed);
    siloCap.position.y = 5.5; siloCap.castShadow = true; barn.add(siloCap);
    // Stacked Hay Bales
    [[1.8, 0.42, 0.6], [2.7, 0.42, 0.3], [2.2, 1.2, 0.45]].forEach(([hx, hy, hz]) => {
      const hay = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 0.8), M.hay);
      hay.position.set(hx, hy, hz); hay.rotation.y = hx * 0.4; hay.castShadow = true; barn.add(hay);
    });
    scene.add(barn);

    // Rustic wooden fence posts framing the Sanctuary Homestead farm plots
    const fenceG = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.16, 0.88, 0.16);
    const railGeo = new THREE.BoxGeometry(2.2, 0.12, 0.08);
    for (let i = 0; i < 6; i++) {
      const fx = -7.2 + i * 2.2;
      const p1 = new THREE.Mesh(postGeo, M.woodDark); p1.position.set(fx, 0.44, 2.7); fenceG.add(p1);
      const p2 = new THREE.Mesh(postGeo, M.woodDark); p2.position.set(fx, 0.44, 8.6); fenceG.add(p2);
      if (i < 5) {
        const r1 = new THREE.Mesh(railGeo, M.plank); r1.position.set(fx + 1.1, 0.65, 2.7); fenceG.add(r1);
        const r2 = new THREE.Mesh(railGeo, M.plank); r2.position.set(fx + 1.1, 0.65, 8.6); fenceG.add(r2);
      }
    }
    scene.add(fenceG);

    // --- D. SUNMEADOW OVERLOOK: ORCHARD PERGOLA & LANTERN ARCH ---
    const perg = new THREE.Group();
    perg.position.set(0, -0.4, 34.0);
    [-2.4, 2.4].forEach(px => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 0.32), M.woodDark);
      col.position.set(px, 1.6, 0); col.castShadow = true; perg.add(col);
      addHalo(perg, px, 2.9, 0, 2.2, haloWarmMat);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 0.5), M.plank);
    beam.position.set(0, 3.25, 0); perg.add(beam);
    scene.add(perg);

    // --- E. EMBERWOOD FRONTIER: RANGER WATCH-OUTPOST ---
    const outpost = new THREE.Group();
    outpost.position.set(54.5, 1.1, -9.8);
    outpost.rotation.y = -0.6;
    const opBody = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.6, 3.2), M.timber);
    opBody.position.y = 1.3; opBody.castShadow = true; outpost.add(opBody);
    const opRoof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.0, 4), M.roofRed);
    opRoof.position.y = 3.55; opRoof.rotation.y = Math.PI / 4; opRoof.castShadow = true; outpost.add(opRoof);
    const opWin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.1), M.windowGlow);
    opWin.position.set(0, 1.4, 1.64); outpost.add(opWin);
    addHalo(outpost, 0, 1.8, 2.2, 2.4, haloWarmMat);
    scene.add(outpost);

    // --- F. AETHER SHRINE: FLOATING ORBITAL CRYSTAL HALO ---
    const shrineRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.14, 6, 28),
      M.cyanGlow
    );
    shrineRing.position.set(0, 5.2, -53.5);
    shrineRing.rotation.x = Math.PI / 2.2;
    scene.add(shrineRing);
    animatedRings.push({ mesh: shrineRing, rx: 0.18, ry: 0.55, rz: 0.25 });

    // --- G. OBSIDIAN SPIRE: GLOWING MAGMA FISSURES ---
    [[-44, 0.63, -4.5, 8.5, 0.5, 0.4], [-48, 0.63, 5.2, 9.2, 0.5, -0.35], [-52, 1.23, 0, 6.4, 0.55, 1.1]].forEach(([mx, my, mz, mw, md, rot]) => {
      const fissure = new THREE.Mesh(new THREE.PlaneGeometry(mw, md), M.lavaGlow);
      fissure.rotation.x = -Math.PI / 2;
      fissure.rotation.z = rot;
      fissure.position.set(mx, my, mz);
      scene.add(fissure);
      magmaStrips.push({ mesh: fissure, phase: mx + mz });
    });

    // --- H. STARFALL CITADEL: CELESTIAL ORRERY RINGS ABOVE FINAL BOSS DAIS ---
    [
      { r: 7.4, tube: 0.18, mat: M.gold, rx: 0.35, ry: 0.42, rz: 0.15 },
      { r: 5.6, tube: 0.15, mat: M.cyanGlow, rx: -0.45, ry: 0.3, rz: 0.38 },
      { r: 3.8, tube: 0.12, mat: M.gold, rx: 0.6, ry: -0.5, rz: 0.22 }
    ].forEach(cfg => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 6, 32), cfg.mat);
      ring.position.set(0, 11.5, -96.5);
      scene.add(ring);
      animatedRings.push({ mesh: ring, rx: cfg.rx, ry: cfg.ry, rz: cfg.rz });
    });

    // Add soft additive light halos to Sanctuary streetlamps!
    [[-6.2,3.1,0.2],[6.2,3.1,0.2],[-6.2,3.1,-9.0],[6.2,3.1,-9.0],[18.5,2.7,-1.5],[-18.5,2.7,-1.5],[0,2.7,15.5],[0,2.7,-15.5]].forEach(([lx,ly,lz]) => {
      addHalo(scene, lx, ly, lz, 2.2, haloWarmMat);
    });
  }

  // =========================================================================
  // 3. INSTANCED 3D STYLIZED LAYERED TREES & COBBLESTONE WALKWAYS (3 Draw Calls!)
  // =========================================================================
  function buildInstanced3DForestsAndPaths() {
    if (typeof scene === 'undefined' || !THREE.InstancedMesh) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    // 48 Full 3D Sculpted Stylized Trees around island borders (Trunk + 2-tier canopy = 2 draw calls!)
    const treeSpecs = [
      // Sanctuary lush perimeter
      [-16.2,0,-10.5,0x22c55e,1.15], [-16.8,0,2.5,0x16a34a,1.05], [-16.0,0,12.5,0x4ade80,1.1],
      [16.2,0,-12.5,0x22c55e,1.2], [16.5,0,3.2,0x16a34a,1.0], [12.5,0,13.2,0x4ade80,1.05],
      [-7.5,0,-14.8,0x22c55e,0.95], [8.5,0,-14.5,0x16a34a,1.0],
      // Sunmeadow orchard trees (warm spring greens & blossoms)
      [-15.5,-0.4,38.0,0x4ade80,1.15], [-15.8,-0.4,52.0,0xf472b6,1.1], [15.5,-0.4,39.5,0x22c55e,1.2],
      [15.2,-0.4,52.5,0xf472b6,1.05], [-4.5,-0.4,57.5,0x4ade80,1.1], [5.5,-0.4,57.5,0x22c55e,1.0],
      // Emberwood crimson & gold autumn forest
      [33.5,0.4,-11.5,0xf97316,1.2], [58.5,0.4,-11.0,0xea580c,1.25], [58.5,0.4,8.5,0xfbbf24,1.15],
      [34.0,0.4,9.5,0xf97316,1.1], [45.0,0.4,11.5,0xea580c,1.05], [57.5,0.4,-1.5,0xfbbf24,1.1],
      // Watchtower highland pines
      [33.5,1.1,-55.5,0xd97706,1.15], [58.5,1.1,-55.5,0xf59e0b,1.2], [58.5,1.1,-35.5,0xd97706,1.05], [33.5,1.1,-35.5,0xf59e0b,1.0],
      // Aether Shrine crystal-blue pines
      [-14.5,0.7,-55.5,0x38bdf8,1.15], [14.5,0.7,-55.5,0x0ea5e9,1.2], [-14.5,0.7,-36.0,0x7dd3fc,1.0], [14.5,0.7,-36.0,0x38bdf8,1.0],
      // Starfall Citadel celestial cypresses
      [-15.5,1.5,-102.5,0x60a5fa,1.3], [15.5,1.5,-102.5,0x818cf8,1.3], [-15.5,1.5,-81.5,0x38bdf8,1.1], [15.5,1.5,-81.5,0x60a5fa,1.1]
    ];

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92, flatShading: true });
    const instTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpecs.length);
    instTrunks.castShadow = true;

    const canopyGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
    const instCanopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpecs.length * 2);
    instCanopies.castShadow = true;

    treeSpecs.forEach(([x, y, z, hex, sc], i) => {
      dummy.position.set(x, y + 1.1 * sc, z);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      instTrunks.setMatrixAt(i, dummy.matrix);

      // Lower lush canopy tier
      dummy.position.set(x, y + 2.55 * sc, z);
      dummy.rotation.set(0.1, i * 1.1, 0.1);
      dummy.scale.set(sc * 1.05, sc * 0.85, sc * 1.05);
      dummy.updateMatrix();
      instCanopies.setMatrixAt(i * 2, dummy.matrix);
      col.setHex(hex);
      instCanopies.setColorAt(i * 2, col);

      // Upper sunlit crown tier
      dummy.position.set(x + 0.15, y + 3.55 * sc, z - 0.1);
      dummy.rotation.set(0.2, i * 1.7, -0.1);
      dummy.scale.set(sc * 0.72, sc * 0.72, sc * 0.72);
      dummy.updateMatrix();
      instCanopies.setMatrixAt(i * 2 + 1, dummy.matrix);
      col.setHex(hex).offsetHSL(0, 0.05, 0.09);
      instCanopies.setColorAt(i * 2 + 1, col);
    });
    instTrunks.instanceMatrix.needsUpdate = true;
    instCanopies.instanceMatrix.needsUpdate = true;
    if (instCanopies.instanceColor) instCanopies.instanceColor.needsUpdate = true;
    scene.add(instTrunks);
    scene.add(instCanopies);

    // Stepping Cobblestone Path Network across Sanctuary (1 draw call!)
    const pathPts = [];
    // Plaza South to Bridge South
    for (let z = 2.0; z <= 16.5; z += 1.45) pathPts.push([0 + Math.sin(z) * 0.25, 0.03, z]);
    // Plaza East to Emberwood Bridge
    for (let x = 7.8; x <= 19.5; x += 1.45) pathPts.push([x, 0.03, -1.0 + Math.cos(x) * 0.22]);
    // Plaza West to Obsidian Bridge
    for (let x = -7.8; x >= -19.5; x -= 1.45) pathPts.push([x, 0.03, 0.0 + Math.sin(x) * 0.22]);
    // Plaza North to Archway
    for (let z = -10.2; z >= -16.5; z -= 1.4) pathPts.push([0, 0.03, z]);

    const stepGeo = new THREE.CylinderGeometry(0.55, 0.62, 0.08, 6);
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9, flatShading: true });
    const instSteps = new THREE.InstancedMesh(stepGeo, stepMat, pathPts.length);
    instSteps.receiveShadow = true;
    pathPts.forEach(([px, py, pz], i) => {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.set(0.9 + (i % 3) * 0.14, 1, 0.78 + (i % 2) * 0.18);
      dummy.updateMatrix();
      instSteps.setMatrixAt(i, dummy.matrix);
    });
    instSteps.instanceMatrix.needsUpdate = true;
    scene.add(instSteps);
  }

  // =========================================================================
  // 4. LIVING SKY WORLD: GLIDING 3D SKY BIRDS & DISTANT CRUISING AIRSHIPS
  // =========================================================================
  function buildSkyWildlifeAndAirships(M) {
    // 10 Gliding 3D Sky Birds circling between islands
    const wingGeo = new THREE.BoxGeometry(0.55, 0.05, 0.22);
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const lw = new THREE.Mesh(wingGeo, birdMat); lw.position.x = -0.26;
      const rw = new THREE.Mesh(wingGeo, birdMat); rw.position.x = 0.26;
      g.add(lw); g.add(rw);
      scene.add(g);
      skyBirds.push({
        group: g, lw, rw,
        cx: (i % 2 === 0 ? 0 : 30) + (i - 5) * 4,
        cz: (i % 3 - 1) * 28,
        cy: 11 + (i % 4) * 3.2,
        rad: 14 + (i % 5) * 5.5,
        speed: 0.28 + (i % 3) * 0.09,
        phase: i * 1.1
      });
    }

    // 2 Cruising Distant Sky-Airships sailing across the horizon cloud-sea!
    for (let i = 0; i < 2; i++) {
      const ship = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.4, 2.0), M.woodDark);
      ship.add(hull);
      const balloon = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8), M.sail);
      balloon.scale.set(1.65, 0.85, 0.9);
      balloon.position.y = 3.4;
      ship.add(balloon);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 2.2), i === 0 ? M.bannerCrimson : M.bannerAzure);
      stripe.position.y = 3.4;
      ship.add(stripe);
      const keelLight = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), M.cyanGlow);
      keelLight.position.set(-2.9, 0.2, 0);
      ship.add(keelLight);
      scene.add(ship);
      skyAirships.push({
        group: ship,
        alt: 18 + i * 9,
        rad: 82 + i * 26,
        speed: (i === 0 ? 0.045 : -0.036),
        phase: i * Math.PI
      });
    }
  }

  // =========================================================================
  // 5. VOLUMETRIC 3D WEATHER ENGINE (RAIN, PETALS, LEAVES, EMBERS, SNOW)
  // =========================================================================
  const WEATHER_COUNT = 260;
  function initWeatherParticles() {
    if (typeof scene === 'undefined') return;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(WEATHER_COUNT * 3);
    weatherVel = new Float32Array(WEATHER_COUNT * 3);
    for (let i = 0; i < WEATHER_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 1] = Math.random() * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
      weatherVel[i * 3] = (Math.random() - 0.5) * 1.2;
      weatherVel[i * 3 + 1] = -(1.2 + Math.random() * 1.4);
      weatherVel[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfbcfe8, size: 0.26, transparent: true, opacity: 0.78, depthWrite: false
    });
    weatherPoints = new THREE.Points(geo, mat);
    scene.add(weatherPoints);

    // Zero-alloc 3D Shockwave Ring Pool
    const sGeo = new THREE.RingGeometry(0.6, 0.95, 24);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      shockPool.push({ mesh: m, life: 0, maxLife: 0.45, maxScale: 3.5, active: false });
    }
  }

  function resolveBiomeWeather() {
    if (fxConfig.weather !== 'auto') return fxConfig.weather;
    if (typeof p1 === 'undefined') return 'petals';
    if (p1.pos.x < -24) return 'embers';
    if (p1.pos.z < -26) return 'snow';
    if (p1.pos.x > 24) return 'leaves';
    return 'petals';
  }

  function updateWeather(dt, now) {
    if (!weatherPoints || typeof p1 === 'undefined') return;
    const mode = resolveBiomeWeather();
    if (mode !== weatherModeActive) {
      weatherModeActive = mode;
      const mat = weatherPoints.material;
      if (mode === 'clear') { weatherPoints.visible = false; return; }
      weatherPoints.visible = true;
      if (mode === 'rain' || mode === 'storm') { mat.color.setHex(0xbae6fd); mat.size = 0.22; mat.opacity = 0.72; }
      else if (mode === 'embers') { mat.color.setHex(0xfb923c); mat.size = 0.28; mat.opacity = 0.88; }
      else if (mode === 'leaves') { mat.color.setHex(0xf59e0b); mat.size = 0.3; mat.opacity = 0.85; }
      else if (mode === 'snow') { mat.color.setHex(0xe0f2fe); mat.size = 0.26; mat.opacity = 0.85; }
      else { mat.color.setHex(0xfbcfe8); mat.size = 0.26; mat.opacity = 0.8; }
    }
    if (mode === 'clear') return;

    const arr = weatherPoints.geometry.attributes.position.array;
    const isRain = mode === 'rain' || mode === 'storm';
    const isEmber = mode === 'embers';
    const fallMult = isRain ? 7.8 : (isEmber ? -1.4 : 1.0);
    const px = p1.pos.x, py = p1.pos.y, pz = p1.pos.z;

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const ix = i * 3;
      arr[ix] += (weatherVel[ix] + (isRain ? -1.8 : Math.sin(now * 1.4 + i) * 0.6)) * dt;
      arr[ix + 1] += weatherVel[ix + 1] * fallMult * dt;
      arr[ix + 2] += weatherVel[ix + 2] * dt;

      // Wrap around player so weather is dense everywhere with zero reallocation!
      if (arr[ix + 1] < py - 1 || arr[ix + 1] > py + 20) {
        arr[ix] = px + (Math.random() - 0.5) * 44;
        arr[ix + 1] = isEmber ? (py + 0.5 + Math.random() * 2) : (py + 14 + Math.random() * 6);
        arr[ix + 2] = pz + (Math.random() - 0.5) * 44;
      } else if (Math.abs(arr[ix] - px) > 24 || Math.abs(arr[ix + 2] - pz) > 24) {
        arr[ix] = px + (Math.random() - 0.5) * 44;
        arr[ix + 2] = pz + (Math.random() - 0.5) * 44;
      }
    }
    weatherPoints.geometry.attributes.position.needsUpdate = true;

    // Storm Lightning Flash
    if (mode === 'storm' && typeof sunLight !== 'undefined') {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 4.5 + Math.random() * 6;
        lightningFlash = 0.28;
        if (window.SkybloomEngine) SkybloomEngine.triggerShake(0.25);
      }
      if (lightningFlash > 0) {
        lightningFlash -= dt;
        sunLight.intensity = 3.6;
      }
    }
  }

  // =========================================================================
  // 6. HD-2D OPTICAL VIGNETTE & ENGINE 3.0 CONTROLS IN PROFILER
  // =========================================================================
  function injectHD2DOverlayAndControls() {
    if (!document.getElementById('hd2d-optical-vignette')) {
      const vig = document.createElement('div');
      vig.id = 'hd2d-optical-vignette';
      vig.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;background:radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 56%, rgba(8,12,26,0.42) 100%);transition:opacity .3s;';
      document.body.appendChild(vig);
    }

    // Add Weather & HD-2D Vignette buttons into Aether Profiler Modal when ready
    setTimeout(() => {
      const pm = document.getElementById('aether-profiler-modal');
      if (!pm || document.getElementById('aether-v3-weather-row')) return;
      const panel = pm.querySelector('.ro-panel');
      if (!panel) return;
      const row = document.createElement('div');
      row.id = 'aether-v3-weather-row';
      row.className = 'mt-2.5 pt-2.5 border-t border-white/10';
      row.innerHTML = `
        <div class="text-[10px] font-rpg font-bold text-cyan-200/90 mb-1">Volumetric 3D Weather &amp; HD-2D Optics</div>
        <div class="grid grid-cols-5 gap-1 mb-2 text-[9px] font-bold">
          <button type="button" onclick="AetherEngineV3.setWeather('auto')" class="ro-btn py-1.5 text-emerald-200">Auto</button>
          <button type="button" onclick="AetherEngineV3.setWeather('petals')" class="ro-btn py-1.5 text-pink-200">Petals</button>
          <button type="button" onclick="AetherEngineV3.setWeather('rain')" class="ro-btn py-1.5 text-sky-200">Rain</button>
          <button type="button" onclick="AetherEngineV3.setWeather('storm')" class="ro-btn py-1.5 text-indigo-200">Storm</button>
          <button type="button" onclick="AetherEngineV3.setWeather('snow')" class="ro-btn py-1.5 text-slate-100">Snow</button>
        </div>
        <button type="button" id="btn-v3-vig" onclick="AetherEngineV3.toggleVignette()" class="w-full ro-btn py-1.5 text-[10px] font-bold text-amber-200">HD-2D Tilt-Shift Vignette: ON</button>
      `;
      panel.appendChild(row);
    }, 600);
  }

  let shockCursor = 0;
  function spawnShockwave3D(pos, colorHex = 0xfde047, maxScale = 3.5) {
    if (!shockPool.length || !pos) return;
    const s = shockPool[shockCursor];
    shockCursor = (shockCursor + 1) % shockPool.length;
    s.mesh.position.set(pos.x, pos.y + 0.14, pos.z);
    s.mesh.material.color.setHex(colorHex);
    s.mesh.material.opacity = 0.85;
    s.mesh.scale.setScalar(0.4);
    s.mesh.visible = true;
    s.life = 0.42;
    s.maxLife = 0.42;
    s.maxScale = maxScale;
    if (!s.active) { s.active = true; activeShocks.push(s); }
  }

  function init() {
    if (initialized || typeof THREE === 'undefined' || typeof scene === 'undefined' || typeof TEX === 'undefined') return;
    initialized = true;
    const M = createArchMaterials();
    buildGrandArchitecture(M);
    buildInstanced3DForestsAndPaths();
    buildSkyWildlifeAndAirships(M);
    initWeatherParticles();
    injectHD2DOverlayAndControls();
  }

  function tick(dt, now) {
    if (!initialized) init();

    // Rotate Shrine Halo & Starfall Celestial Orrery
    for (let i = 0; i < animatedRings.length; i++) {
      const r = animatedRings[i];
      r.mesh.rotation.x += r.rx * dt;
      r.mesh.rotation.y += r.ry * dt;
      r.mesh.rotation.z += r.rz * dt;
    }

    // Pulse Obsidian Magma Fissures
    for (let i = 0; i < magmaStrips.length; i++) {
      const m = magmaStrips[i];
      m.mesh.material.emissiveIntensity = 1.35 + Math.sin(now * 3.2 + m.phase) * 0.45;
    }

    // Gentle Lantern Halo Pulse
    for (let i = 0; i < lanternHalos.length; i++) {
      const h = lanternHalos[i];
      const sc = h.baseScale * (0.92 + Math.sin(now * 4.0 + h.phase) * 0.1);
      h.sprite.scale.set(sc, sc, 1);
    }

    // Glide & Flap 3D Sky Birds
    if (fxConfig.birdsEnabled) {
      for (let i = 0; i < skyBirds.length; i++) {
        const b = skyBirds[i];
        const a = now * b.speed + b.phase;
        const nx = b.cx + Math.cos(a) * b.rad;
        const nz = b.cz + Math.sin(a) * b.rad;
        b.group.position.set(nx, b.cy + Math.sin(now * 1.5 + b.phase) * 1.2, nz);
        b.group.rotation.y = -a;
        const flap = Math.sin(now * 7.5 + b.phase) * 0.55;
        b.lw.rotation.z = flap;
        b.rw.rotation.z = -flap;
      }
    }

    // Cruise Distant Sky-Airships
    for (let i = 0; i < skyAirships.length; i++) {
      const s = skyAirships[i];
      const a = now * s.speed + s.phase;
      s.group.position.set(Math.cos(a) * s.rad, s.alt + Math.sin(now * 0.7 + i) * 1.1, Math.sin(a) * s.rad - 20);
      s.group.rotation.y = -a + (s.speed > 0 ? 0 : Math.PI);
    }

    // Update 3D Weather Particles
    updateWeather(dt, now);

    // Update Pooled 3D Shockwaves
    for (let i = activeShocks.length - 1; i >= 0; i--) {
      const s = activeShocks[i];
      s.life -= dt;
      const p = 1 - Math.max(0, s.life / s.maxLife);
      s.mesh.scale.setScalar(0.4 + p * s.maxScale);
      s.mesh.material.opacity = (1 - p) * 0.85;
      if (s.life <= 0) {
        s.mesh.visible = false;
        s.active = false;
        activeShocks.splice(i, 1);
      }
    }
  }

  window.AetherEngineV3 = {
    version: V3_VERSION,
    tick,
    spawnShockwave3D,
    setWeather(mode) {
      fxConfig.weather = mode;
      weatherModeActive = '';
      if (typeof showToast === 'function') showToast(`3D Weather: ${mode.toUpperCase()}`, '#bae6fd');
    },
    toggleVignette() {
      fxConfig.hd2dVignette = !fxConfig.hd2dVignette;
      const v = document.getElementById('hd2d-optical-vignette');
      if (v) v.style.opacity = fxConfig.hd2dVignette ? '1' : '0';
      const b = document.getElementById('btn-v3-vig');
      if (b) b.textContent = `HD-2D Tilt-Shift Vignette: ${fxConfig.hd2dVignette ? 'ON' : 'OFF'}`;
    }
  };
})();

;

/* ====== MODULE: js/aether-engine-v35.js ====== */
// Skybloom Chronicles — Aether Engine 3.5 (v18.5)
// Final Core Engine Polish before Gameplay Overhauls:
// 1. Instanced 3D Floating-Island Underside Stalactites & Glowing Under-Crystals (2 draw calls)
// 2. Dynamic Hero Visual Presence (Lyra Orbiting Arcane Motes, Combat/Dash Aura Rings)
// 3. Biome-Aware Footstep & Landing Ripple Pool (20 pre-allocated 3D rings/sparks)
// 4. Smart Movement Camera Look-Ahead + Joystick Sprint-Threshold Glow Feedback
// 5. Minimap 2.0 Live Overlay (Camera Vision Cone, Ready-Crop Gold Pulse, Boss Pings)
(() => {
  const V35_VERSION = 'v18.5';
  let initialized = false;

  const cfg = {
    lookAhead: true,
    heroAuras: true
  };

  // Hero 3D visual attachments
  let p1Aura = null, p2Aura = null;
  const lyraOrbs = [];

  // Zero-alloc Footstep / Landing Ripple Pool (20 rings)
  const ripplePool = [];
  const activeRipples = [];
  let rippleCursor = 0;
  let stepAccumP1 = 0, stepAccumP2 = 0;
  let p1WasAir = false;

  // Smooth Camera Look-Ahead offset
  const lookAheadVec = new THREE.Vector3();

  // =========================================================================
  // 1. INSTANCED 3D ISLAND UNDERSIDE STALACTITES & AETHER CRYSTALS
  // =========================================================================
  function buildIslandUndersides() {
    if (typeof scene === 'undefined' || !THREE.InstancedMesh) return;
    const dummy = new THREE.Object3D();
    const islands = [
      { cx: 0,   cy: 0.0,  cz: 0,   w: 40, d: 34 },
      { cx: 0,   cy: -0.4, cz: 46,  w: 36, d: 30 },
      { cx: 46,  cy: 0.4,  cz: -1,  w: 34, d: 30 },
      { cx: 46,  cy: 1.1,  cz: -46, w: 34, d: 30 },
      { cx: 0,   cy: 0.7,  cz: -46, w: 34, d: 30 },
      { cx: 0,   cy: 1.5,  cz: -92, w: 38, d: 32 },
      { cx: -46, cy: 0.6,  cz: 0,   w: 36, d: 30 }
    ];

    let seed = 99173;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    // 84 Sculpted Inverted Cliff Spires beneath the 7 floating islands (1 draw call!)
    const spireCount = islands.length * 12;
    const spireGeo = new THREE.ConeGeometry(1.4, 6.2, 5);
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.94, flatShading: true });
    const instSpires = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);

    // 42 Glowing Floating-Core Underside Crystals (1 draw call!)
    const underCrysCount = islands.length * 6;
    const underCrysGeo = new THREE.OctahedronGeometry(0.95, 0);
    const underCrysMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.1, flatShading: true });
    const instUnderCrys = new THREE.InstancedMesh(underCrysGeo, underCrysMat, underCrysCount);

    let sIdx = 0, cIdx = 0;
    islands.forEach(isl => {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + rnd() * 0.3;
        const rx = isl.w * (0.28 + rnd() * 0.16);
        const rz = isl.d * (0.28 + rnd() * 0.16);
        const sc = 0.65 + rnd() * 1.15;
        dummy.position.set(isl.cx + Math.cos(ang) * rx, isl.cy - 4.2 - rnd() * 2.4, isl.cz + Math.sin(ang) * rz);
        dummy.rotation.set(Math.PI, rnd() * Math.PI, (rnd() - 0.5) * 0.18);
        dummy.scale.set(sc * 0.85, sc * 1.1, sc * 0.85);
        dummy.updateMatrix();
        instSpires.setMatrixAt(sIdx++, dummy.matrix);
      }
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.4;
        const rx = isl.w * 0.34, rz = isl.d * 0.34;
        const sc = 0.7 + rnd() * 0.85;
        dummy.position.set(isl.cx + Math.cos(ang) * rx, isl.cy - 6.8 - rnd() * 1.8, isl.cz + Math.sin(ang) * rz);
        dummy.rotation.set(0.2, rnd() * Math.PI, 0.2);
        dummy.scale.set(sc * 0.7, sc * 1.5, sc * 0.7);
        dummy.updateMatrix();
        instUnderCrys.setMatrixAt(cIdx++, dummy.matrix);
      }
    });
    instSpires.instanceMatrix.needsUpdate = true;
    instUnderCrys.instanceMatrix.needsUpdate = true;
    scene.add(instSpires);
    scene.add(instUnderCrys);
  }

  // =========================================================================
  // 2. HERO AURA RINGS & LYRA'S ORBITING ARCANE MOTES
  // =========================================================================
  function buildHeroPresenceFX() {
    if (typeof scene === 'undefined') return;
    const ringGeo = new THREE.RingGeometry(0.62, 0.78, 22);
    p1Aura = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    p1Aura.rotation.x = -Math.PI / 2;
    scene.add(p1Aura);

    p2Aura = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    p2Aura.rotation.x = -Math.PI / 2;
    scene.add(p2Aura);

    // 2 Orbiting Arcane Crystal Motes around Lyra
    const orbGeo = new THREE.OctahedronGeometry(0.14, 0);
    const orbMat1 = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const orbMat2 = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(orbGeo, i === 0 ? orbMat1 : orbMat2);
      scene.add(m);
      lyraOrbs.push({ mesh: m, phase: i * Math.PI });
    }

    // Pre-allocate 20 Footstep / Water Ripple Rings
    const ripGeo = new THREE.RingGeometry(0.22, 0.34, 14);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(ripGeo, new THREE.MeshBasicMaterial({ color: 0xefe2c6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      ripplePool.push({ mesh: m, life: 0, maxLife: 0.45, maxScale: 2.2, active: false });
    }
  }

  function biomeTintAt(x, z) {
    if (x < -24) return 0xfb923c;       // Obsidian embers
    if (z < -24) return 0x7dd3fc;       // Aether / Starfall frost
    if (x > 24)  return 0xf59e0b;       // Emberwood autumn
    if (Math.hypot(x - 17.5, z - 10.5) < 4.5 || Math.hypot(x - 13.5, z - 56.5) < 4.2) return 0xbae6fd; // Pond water
    return 0xd9f99d;                    // Lush grass
  }

  function spawnRipple(pos, maxScale = 2.0, colorHex = null) {
    const r = ripplePool[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripplePool.length;
    r.mesh.position.set(pos.x, pos.y + 0.06, pos.z);
    r.mesh.material.color.setHex(colorHex !== null ? colorHex : biomeTintAt(pos.x, pos.z));
    r.mesh.material.opacity = 0.65;
    r.mesh.scale.setScalar(0.45);
    r.mesh.visible = true;
    r.life = 0.42;
    r.maxLife = 0.42;
    r.maxScale = maxScale;
    if (!r.active) { r.active = true; activeRipples.push(r); }
  }

  // =========================================================================
  // 3. MINIMAP 2.0 OVERLAY (CAMERA VISION CONE + READY CROPS + BOSS PINGS)
  // =========================================================================
  function enhanceMinimap() {
    const cv = document.getElementById('minimap-canvas');
    if (!cv || typeof p1 === 'undefined') return;
    const body = document.getElementById('minimap-body');
    if (body && body.classList.contains('hidden')) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const w = cv.width, h = cv.height;
    const cx = w * 0.5, cy = h * 0.55;
    const sc = 0.58; // world-to-minimap scale matching drawMinimap

    // Camera Vision Cone centered on Rowan
    const px = cx + p1.pos.x * sc;
    const pz = cy + p1.pos.z * sc;
    const yaw = typeof camYaw !== 'undefined' ? camYaw : 0;
    const lookAngle = -yaw - Math.PI / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.arc(px, pz, 18, lookAngle - 0.48, lookAngle + 0.48);
    ctx.closePath();
    ctx.fill();

    // Pulsing Gold Dots for Ready-to-Harvest Crops
    if (typeof plots !== 'undefined') {
      const pulse = 0.6 + Math.sin(performance.now() * 0.008) * 0.4;
      ctx.fillStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
      for (let i = 0; i < plots.length; i++) {
        if (plots[i].state !== 'ready') continue;
        const fx = cx + plots[i].x * sc;
        const fz = cy + plots[i].z * sc;
        ctx.beginPath();
        ctx.arc(fx, fz, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // 4. JOYSTICK SPRINT GLOW + PROFILER TOGGLES
  // =========================================================================
  function updateJoystickVisualFeedback() {
    const base = document.getElementById('joy-base');
    if (!base || typeof joyVec === 'undefined') return;
    const mag = Math.hypot(joyVec.x, joyVec.z);
    if (mag > 0.82) {
      base.style.boxShadow = '0 0 18px rgba(56, 189, 248, 0.55), inset 0 0 12px rgba(251, 191, 36, 0.35)';
    } else if (mag > 0.08) {
      base.style.boxShadow = '0 0 10px rgba(251, 191, 36, 0.32)';
    } else {
      base.style.boxShadow = '';
    }
  }

  function injectV35ProfilerControls() {
    setTimeout(() => {
      const pm = document.getElementById('aether-profiler-modal');
      if (!pm || document.getElementById('aether-v35-row')) return;
      const panel = pm.querySelector('.ro-panel');
      if (!panel) return;
      const row = document.createElement('div');
      row.id = 'aether-v35-row';
      row.className = 'mt-2 flex items-center gap-2 text-[10px]';
      row.innerHTML = `
        <button type="button" id="btn-v35-look" onclick="AetherEngineV35.toggleLookAhead()" class="flex-1 ro-btn py-1.5 font-bold text-emerald-200">Cam Lead: ON</button>
        <button type="button" id="btn-v35-aura" onclick="AetherEngineV35.toggleAuras()" class="flex-1 ro-btn py-1.5 font-bold text-amber-200">Hero Auras: ON</button>
      `;
      panel.appendChild(row);
    }, 800);
  }

  // =========================================================================
  // 5. MAIN ZERO-ALLOC PER-FRAME TICK
  // =========================================================================
  let mapAccum = 0;
  function init() {
    if (initialized || typeof THREE === 'undefined' || typeof scene === 'undefined') return;
    initialized = true;
    buildIslandUndersides();
    buildHeroPresenceFX();
    injectV35ProfilerControls();
  }

  function tick(dt, now) {
    if (!initialized) init();
    if (typeof p1 === 'undefined' || typeof p2 === 'undefined') return;

    // 1. Hero Ground Auras & Lyra Orbiting Arcane Motes
    const showAura = cfg.heroAuras && typeof state !== 'undefined' && state.started;
    if (p1Aura) {
      p1Aura.visible = showAura && !p1.downed;
      if (p1Aura.visible) {
        p1Aura.position.set(p1.pos.x, p1.pos.y + 0.07, p1.pos.z);
        p1Aura.rotation.z = now * 1.4;
        const flare = (p1.dashTimer > 0 || p1.atkPoseT > 0) ? 1.32 : 1.0;
        p1Aura.scale.setScalar(flare + Math.sin(now * 3.5) * 0.05);
        p1Aura.material.opacity = flare > 1 ? 0.62 : 0.28;
      }
    }
    if (p2Aura) {
      p2Aura.visible = showAura && !p2.downed && !!(state && state.coop);
      if (p2Aura.visible) {
        p2Aura.position.set(p2.pos.x, p2.pos.y + 0.07, p2.pos.z);
        p2Aura.rotation.z = -now * 1.6;
        p2Aura.scale.setScalar(1.0 + Math.sin(now * 3.8 + 1) * 0.05);
      }
    }
    for (let i = 0; i < lyraOrbs.length; i++) {
      const o = lyraOrbs[i];
      o.mesh.visible = showAura && !p2.downed && !!(state && state.coop);
      if (!o.mesh.visible) continue;
      const spd = p2.atkCd > 0 ? 5.2 : 2.1;
      const a = now * spd + o.phase;
      o.mesh.position.set(
        p2.pos.x + Math.cos(a) * 0.85,
        p2.pos.y + 1.35 + Math.sin(now * 3.0 + o.phase) * 0.22,
        p2.pos.z + Math.sin(a) * 0.85
      );
      o.mesh.rotation.y = now * 3;
    }

    // 2. Biome-Aware Footstep & Landing Ripples
    const spd1 = Math.hypot(p1.vel.x, p1.vel.z);
    if (p1.onGround && spd1 > 1.8) {
      stepAccumP1 += dt * spd1;
      if (stepAccumP1 > 2.6) { stepAccumP1 = 0; spawnRipple(p1.pos, 1.5); }
    }
    if (p1WasAir && p1.onGround) {
      spawnRipple(p1.pos, 2.8, 0xfde047);
    }
    p1WasAir = !p1.onGround;

    const spd2 = Math.hypot(p2.vel.x, p2.vel.z);
    if (p2.onGround && spd2 > 1.8 && state && state.coop) {
      stepAccumP2 += dt * spd2;
      if (stepAccumP2 > 3.2) { stepAccumP2 = 0; spawnRipple(p2.pos, 1.3); }
    }

    for (let i = activeRipples.length - 1; i >= 0; i--) {
      const r = activeRipples[i];
      r.life -= dt;
      const p = 1 - Math.max(0, r.life / r.maxLife);
      r.mesh.scale.setScalar(0.45 + p * r.maxScale);
      r.mesh.material.opacity = (1 - p) * 0.62;
      if (r.life <= 0) {
        r.mesh.visible = false;
        r.active = false;
        activeRipples.splice(i, 1);
      }
    }

    // 3. Smart Movement Camera Look-Ahead (applied smoothly to camTarget)
    if (cfg.lookAhead && typeof camTarget !== 'undefined' && typeof state !== 'undefined' && state.started) {
      const lx = Math.max(-2.2, Math.min(2.2, p1.vel.x * 0.24));
      const lz = Math.max(-2.2, Math.min(2.2, p1.vel.z * 0.24));
      lookAheadVec.x += (lx - lookAheadVec.x) * Math.min(1, dt * 4.0);
      lookAheadVec.z += (lz - lookAheadVec.z) * Math.min(1, dt * 4.0);
      camTarget.x += lookAheadVec.x * dt * 2.2;
      camTarget.z += lookAheadVec.z * dt * 2.2;
    }

    // 4. Joystick Sprint Glow & Minimap 2.0 Overlay (5 Hz)
    mapAccum += dt;
    if (mapAccum >= 0.2) {
      mapAccum = 0;
      updateJoystickVisualFeedback();
      enhanceMinimap();
    }
  }

  window.AetherEngineV35 = {
    version: V35_VERSION,
    tick,
    spawnRipple,
    toggleLookAhead() {
      cfg.lookAhead = !cfg.lookAhead;
      const b = document.getElementById('btn-v35-look');
      if (b) b.textContent = `Cam Lead: ${cfg.lookAhead ? 'ON' : 'OFF'}`;
    },
    toggleAuras() {
      cfg.heroAuras = !cfg.heroAuras;
      const b = document.getElementById('btn-v35-aura');
      if (b) b.textContent = `Hero Auras: ${cfg.heroAuras ? 'ON' : 'OFF'}`;
    }
  };
})();

;

/* ====== MODULE: js/engine.js ====== */
try { if (typeof renderer !== 'undefined' && renderer.setClearColor) renderer.setClearColor(0x1d2d4f, 1); } catch (_) {}
// Skybloom Chronicles — Physics, AI, Camera & Render Loop
// ---------- Physics with Snappy Jump, Coyote Time, & Elevation Steps ----------
function getGroundInfo(x, z) {
  let best = null, bestY = -999;
  for (const s of walkableSurfaces) {
    if (!s.active) continue;
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      let y = s.topY;
      if (s.type === 'bridge') {
        const dx = s.ex - s.sx, dz = s.ez - s.sz, lenSq = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - s.sx) * dx + (z - s.sz) * dz) / lenSq));
        y = s.sy + (s.ey - s.sy) * t;
      }
      if (!best || y > bestY) { best = s; bestY = y; }
    }
  }
  return best ? { surf: best, topY: bestY } : null;
}

function stepHero(hero, ix, iz, dt, isDash = false) {
  if (hero.atkCd > 0) hero.atkCd -= dt;
  if (hero.hurtCd > 0) hero.hurtCd -= dt;
  if (hero.dashCd > 0) hero.dashCd -= dt;
  if (hero.comboReset > 0) hero.comboReset -= dt;
  if (hero.atkPoseT > 0) hero.atkPoseT -= dt;
  if (hero.jumpBufferT > 0) hero.jumpBufferT -= dt;
  if (hero.onGround) hero.coyoteT = 0.12; else hero.coyoteT = Math.max(0, hero.coyoteT - dt);

  hero.mp = Math.min(hero.maxMp, hero.mp + dt * ((hero === p2 && state.skills.l_conduit) ? 5.0 : 2.3));
  if (hero.downed) { hero.sprite.plane.rotation.z = Math.PI * 0.45; return; }

  const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw), rightX = Math.cos(camYaw), rightZ = -Math.sin(camYaw);
  let vx = rightX * ix + fwdX * iz, vz = rightZ * ix + fwdZ * iz;
  const len = Math.hypot(vx, vz), spd = getMoveSpeed() * (isDash ? 2.45 : 1.0);
  if (len > 0.01) { vx = (vx / len) * spd; vz = (vz / len) * spd; }
  hero.vel.x += (vx - hero.vel.x) * Math.min(1, dt * 15);
  hero.vel.z += (vz - hero.vel.z) * Math.min(1, dt * 15);

  // Snappy Buffered Jump with Dust Puff & Squash-Stretch!
  if (hero.squashY === undefined) hero.squashY = 1.0;
  if (hero.jumpBufferT > 0 && hero.coyoteT > 0) {
    hero.vel.y = 9.4; hero.onGround = false; hero.coyoteT = 0; hero.jumpBufferT = 0;
    hero.squashY = 1.18;
    Sound.jump(); spawnDust(hero.pos, 5);
  }
  hero.vel.y -= 25 * dt;

  // Engine 2.5 Axis-Separated Wall Sliding (smooth glide along cliff edges & ledges)
  const nx = hero.pos.x + hero.vel.x * dt, nz = hero.pos.z + hero.vel.z * dt;
  const nextG = getGroundInfo(nx, nz);
  if (nextG && (nextG.topY <= hero.pos.y + 0.65)) {
    hero.pos.x = nx; hero.pos.z = nz;
  } else {
    const gx = getGroundInfo(nx, hero.pos.z);
    const gz = getGroundInfo(hero.pos.x, nz);
    let moved = false;
    if (gx && gx.topY <= hero.pos.y + 0.65) { hero.pos.x = nx; hero.vel.z *= 0.2; moved = true; }
    if (gz && gz.topY <= hero.pos.y + 0.65) { hero.pos.z = nz; hero.vel.x *= 0.2; moved = true; }
    if (!moved) {
      if (hero === p2 && state.aiP2 && nextG && nextG.topY > hero.pos.y + 0.65 && hero.onGround) {
        hero.jumpBufferT = 0.16;
      }
      hero.vel.x *= -0.1; hero.vel.z *= -0.1;
    }
  }

  const wasAir = !hero.onGround;
  hero.pos.y += hero.vel.y * dt;
  const cg = getGroundInfo(hero.pos.x, hero.pos.z);
  const groundY = cg ? cg.topY : -14;
  if (cg && hero.pos.y <= groundY && hero.vel.y <= 0) {
    hero.pos.y = groundY; hero.vel.y = 0; hero.onGround = true;
    if (wasAir) { hero.squashY = 0.84; Sound.land(); spawnDust(hero.pos, 4); }
  } else if (hero.pos.y > groundY + 0.05) {
    hero.onGround = false;
  }
  hero.squashY += (1.0 - hero.squashY) * Math.min(1, dt * 14);
  if (hero.pos.y < -12) { hero.pos.set(0, 1.5, -1.2); hero.vel.set(0, 0, 0); }

  hero.sprite.group.position.copy(hero.pos);
  // Ground shadow stays planted on surface and shrinks while jumping!
  const lift = Math.max(0, hero.pos.y - groundY);
  hero.sprite.shadow.position.set(hero.pos.x, Math.max(0, groundY) + 0.05, hero.pos.z);
  hero.sprite.shadow.scale.setScalar(Math.max(0.45, 1 - lift * 0.2));

  if (Math.abs(ix) > 0.05) hero.facing = ix > 0 ? 1 : -1;
  hero.sprite.plane.scale.set(hero.facing * (2.0 - hero.squashY), hero.squashY, 1);

  // Running footstep dust
  if (hero.onGround && len > 0.2) {
    hero.stepDustT -= dt;
    if (hero.stepDustT <= 0) { hero.stepDustT = 0.24; spawnDust(hero.pos, 1); }
  }

  // Crisp Octopath Pixel Pose Switching: Slash > Jump > Walk > Idle
  if (hero.atkPoseT > 0 && hero.frames[4]) {
    hero.sprite.mat.map = hero.frames[4];
  } else if (!hero.onGround && hero.frames[3]) {
    hero.sprite.mat.map = hero.frames[3];
  } else if (len > 0.05) {
    hero.animT += dt * 8.5;
    hero.sprite.mat.map = hero.frames[1 + (Math.floor(hero.animT) % 2)];
  } else {
    hero.sprite.mat.map = hero.frames[0];
  }
  hero.sprite.mat.emissive.setHex(hero.hurtCd > 0.25 ? (isDash ? 0x0ea5e9 : 0x991b1b) : 0x000000);
  hero.sprite.mat.emissiveIntensity = hero.hurtCd > 0.25 ? 0.65 : 0;
}

// Engine 2.0 Scratch Vectors (Zero per-frame GC / Vector3 allocation!)
const _engV1 = new THREE.Vector3(), _engV2 = new THREE.Vector3(), _engV3 = new THREE.Vector3(), _engFocus = new THREE.Vector3();

// Contextual In-World Prompt Updater (Zero-Alloc + Villager & Region Detection)
const interactEl = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
function updateInteractPrompt() {
  if (!state.started || state.photoMode || activeModal) { interactEl.classList.add('hidden'); return; }
  let label = null, worldP = null;
  if (p1.pos.distanceTo(bramPos) < 3.4) { label = 'Elder Bram · Forge'; worldP = bramPos; }
  else if (p1.pos.distanceTo(miraPos) < 3.4) { label = 'Merchant Mira · Shop'; worldP = miraPos; }
  else if (p1.pos.distanceTo(boardPos) < 3.2) { label = 'Skyguard Bounty Board'; worldP = boardPos; }
  else if (p1.pos.distanceTo(garethPos) < 3.4) { label = 'Captain Gareth · Bounties'; worldP = garethPos; }
  else if (p1.pos.distanceTo(selenePos) < 3.5) { label = 'Seer Selene · Blessing'; worldP = selenePos; }
  else {
    for (const br of Object.values(bridges)) {
      if (!br.unlocked && p1.pos.distanceTo(br.signPos) < 3.2) {
        label = `Restore ${br.label} (${br.costGold}Z${br.costShards ? ` + ${br.costShards}◆` : ''})`;
        worldP = br.signPos; break;
      }
    }
    if (!label) {
      for (const ws of waystones) {
        if (Math.hypot(p1.pos.x - ws.x, p1.pos.z - ws.z) < 3.4) { label = `Waystone · ${ws.name}`; worldP = _engV1.set(ws.x, ws.y + 1.2, ws.z); break; }
      }
    }
    if (!label) {
      for (const ch of chests) {
        if (!ch.opened && Math.hypot(p1.pos.x - ch.x, p1.pos.z - ch.z) < 2.9) { label = `Open ${ch.label}`; worldP = _engV1.set(ch.x, ch.y + 0.8, ch.z); break; }
      }
    }
    if (!label) {
      for (const ore of oreNodes) {
        if (ore.ready && Math.hypot(p1.pos.x - ore.x, p1.pos.z - ore.z) < 3.0) { label = ore.kind === 'sunstone' ? 'Mine Sunstone Ore' : 'Mine Aether Crystal'; worldP = _engV1.set(ore.x, ore.y + 0.8, ore.z); break; }
      }
    }
    if (!label) {
      for (const fs of fishingSpots) {
        if (fs.cd <= 0 && Math.hypot(p1.pos.x - fs.x, p1.pos.z - fs.z) < 3.2) { label = `Fish · ${fs.label}`; worldP = _engV1.set(fs.x + 1.0, fs.y + 0.6, fs.z); break; }
      }
    }
    if (!label) {
      let bestD = 2.6, np = null;
      plots.forEach(p => { const d = Math.hypot(p1.pos.x - p.x, p1.pos.z - p.z); if (d < bestD) { bestD = d; np = p; } });
      if (!np && Math.hypot(p1.pos.x - 6.8, p1.pos.z - 4.8) < 2.6) {
        label = 'Shipping Bin · Ranch Hub';
        worldP = _engV1.set(6.8, 0.8, 4.8);
      } else if (np) {
        label = np.state === 'empty' ? `Plant ${CROPS[state.selectedSeed].name}` : (np.state === 'planted' ? 'Water Crop' : (np.state === 'ready' ? 'Harvest Crop' : 'Growing...'));
        worldP = _engV1.set(np.x, np.y + 0.5, np.z);
      }
    }
  }
  const actBtn = document.getElementById('btn-touch-act');
  const actLbl = document.getElementById('touch-act-label');
  if (!label && window.SkybloomRomance && typeof SkybloomRomance.getWorldNpcs === 'function') {
    const npcs = SkybloomRomance.getWorldNpcs();
    for (let i = 0; i < npcs.length; i++) {
      const sp = npcs[i].sprite && npcs[i].sprite.group ? npcs[i].sprite.group.position : null;
      if (sp && Math.hypot(p1.pos.x - sp.x, p1.pos.z - sp.z) < 3.0) {
        label = `Talk · ${npcs[i].npc.name}`;
        worldP = _engV1.set(sp.x, sp.y + 0.6, sp.z);
        break;
      }
    }
  }
  if (label && worldP) {
    projVec.set(worldP.x, worldP.y + 2.2, worldP.z).project(camera);
    if (projVec.z >= 1) { interactEl.classList.add('hidden'); interactEl.classList.remove('flex'); return; }
    interactText.textContent = label;
    const px = Math.max(76, Math.min(window.innerWidth - 76, (projVec.x * 0.5 + 0.5) * window.innerWidth));
    const py = Math.max(96, Math.min(window.innerHeight - 180, (-projVec.y * 0.5 + 0.5) * window.innerHeight));
    interactEl.style.left = px + 'px';
    interactEl.style.top = py + 'px';
    interactEl.classList.remove('hidden'); interactEl.classList.add('flex');
    if (actBtn && actLbl) {
      actBtn.classList.add('context-ready');
      actLbl.textContent = label.includes('Forge') ? 'FORGE' : (label.includes('Shop') ? 'SHOP' : (label.includes('Bount') ? 'QUEST' : (label.includes('Blessing') ? 'BLESS' : (label.includes('Waystone') ? 'WARP' : (label.includes('Open') ? 'OPEN' : (label.includes('Mine') ? 'MINE' : (label.includes('Fish') ? 'FISH' : (label.includes('Restore') ? 'BRIDGE' : (label.includes('Plant') ? 'PLANT' : (label.includes('Water') ? 'WATER' : (label.includes('Harvest') ? 'HARVEST' : (label.includes('Talk') ? 'TALK' : 'ACT'))))))))))));
    }
  } else {
    interactEl.classList.add('hidden'); interactEl.classList.remove('flex');
    if (actBtn && actLbl) { actBtn.classList.remove('context-ready'); actLbl.textContent = 'ACT'; }
  }
}

const clock = new THREE.Clock(), camTarget = new THREE.Vector3(), camGoal = new THREE.Vector3(), projVec = new THREE.Vector3();
let hudTick = 0;

let _lastFrameTs = 0;
function animate(ts) {
  requestAnimationFrame(animate);
  if (document.hidden || window._webglContextLost) return;
  // v19.3: Cap 120Hz Android displays to ~60 FPS to prevent Skia 2D-canvas & WebGL GPU memory exhaustion
  if (typeof IS_MOBILE_GPU !== 'undefined' && IS_MOBILE_GPU && ts && (ts - _lastFrameTs) < 15.2) return;
  _lastFrameTs = ts || performance.now();
  const rawDt = Math.min(clock.getDelta(), 0.05);
  if (hitStopTimer > 0) { hitStopTimer -= rawDt; if (!window._webglContextLost) renderer.render(scene, camera); return; }
  const dt = rawDt, now = clock.elapsedTime;

  // Ambient Diorama Animations
  bobbingProps.forEach(b => { b.mesh.position.y = b.baseY + Math.sin(now * 1.4 + b.phase) * b.amp; if (b.spin) b.mesh.rotation.y += dt * 1.1; });
  waterfallStrips.forEach((s, i) => { s.position.y = -2.8 - ((now * 2.2 + i * 0.4) % 1.0) * 0.6; });
  godRays.forEach((r, i) => { r.material.opacity = 0.05 + Math.sin(now * 0.9 + i) * 0.022; });
  flameMesh.scale.y = 0.85 + Math.sin(now * 14) * 0.18;
  forgeLight.intensity = 2.8 + Math.sin(now * 12) * 0.4;
  cloudSea.forEach((cl, i) => { cl.position.x += dt * (0.4 + (i % 3) * 0.25); if (cl.position.x > 105) cl.position.x = -105; });

  // Drifting Dust Motes
  const mp = moteGeo.attributes.position.array;
  for (let i = 0; i < moteCount; i++) {
    mp[i * 3 + 1] += dt * 0.28;
    mp[i * 3] += Math.sin(now * 0.5 + i) * dt * 0.12;
    if (mp[i * 3 + 1] > 12) mp[i * 3 + 1] = 0.6;
  }
  moteGeo.attributes.position.needsUpdate = true;

  // Dust FX Particles (Engine 2.0 Zero-Alloc Pool)
  for (let i = dustParticles.length - 1; i >= 0; i--) {
    const dp = dustParticles[i]; dp.life -= dt;
    dp.mesh.position.x += dp.vx * dt; dp.mesh.position.y += dp.vy * dt; dp.mesh.position.z += dp.vz * dt;
    dp.vy -= 5 * dt; dp.mat.opacity = Math.max(0, dp.life / 0.35);
    if (dp.life <= 0) { dp.mesh.visible = false; dp.active = false; dustParticles.splice(i, 1); }
  }

  // Ore Node Respawn & Fishing Pier Ripples
  oreNodes.forEach(o => { if (!o.ready) { o.respawnT -= dt; if (o.respawnT <= 0) { o.ready = true; o.spikes.visible = true; } } });
  fishingSpots.forEach(f => {
    if (f.cd > 0) f.cd -= dt;
    const sc = 0.8 + ((now * 0.9 + f.x) % 1) * 0.9;
    f.ripple.scale.setScalar(sc); f.ripple.material.opacity = Math.max(0, 0.75 * (1.7 - sc));
  });

  // Cloud Lamb Wander
  lamb.timer -= dt; if (lamb.timer <= 0) { lamb.dir = Math.random() * Math.PI * 2; lamb.timer = 2.2 + Math.random() * 2; }
  const lx = lamb.pos.x + Math.cos(lamb.dir) * 1.1 * dt, lz = lamb.pos.z + Math.sin(lamb.dir) * 1.1 * dt;
  if (Math.hypot(lx - 10.2, lz - 4.5) < 4.5) { lamb.pos.x = lx; lamb.pos.z = lz; }
  lamb.sprite.group.position.copy(lamb.pos); lamb.sprite.shadow.position.set(lamb.pos.x, 0.04, lamb.pos.z);
  lamb.sprite.plane.scale.x = Math.cos(lamb.dir) >= 0 ? 1 : -1;

  function hurtHero(hero, rawDmg) {
    if (hero.downed || hero.hurtCd > 0) return;
    hero.hurtCd = 0.7;
    const dmg = Math.max(3, Math.round(rawDmg * (1 - getPartyDef())));
    hero.hp = Math.max(0, hero.hp - dmg);
    Sound.hurt(); haptic(20); shakeTimer = 0.14; shakeAmp = 0.16;
    spawnFloatingText(`-${dmg}`, hero.pos, '#fb7185', 15);
    if (hero.hp <= 0) {
      hero.downed = true;
      const aliveCount = (state.coop ? [p1, p2] : [p1]).filter(h => !h.downed).length;
      if (aliveCount === 0) {
        p1.pos.set(-1.4, 0.4, -1.2); p2.pos.set(1.4, 0.4, -1.2);
        p1.vel.set(0,0,0); p2.vel.set(0,0,0); p1.moveTarget = null; moveMarker.visible = false;
        [p1, p2].forEach(h => { h.downed = false; h.sprite.plane.rotation.z = 0; h.hp = Math.round(h.maxHp * 0.7); });
        showToast('Party retreated to Sanctuary Plaza!');
      }
    }
    updateHUD();
  }

  if (state.started && !activeModal) {
    if (state.bondBoost > 0) state.bondBoost = Math.max(0, state.bondBoost - dt);
    if (state.dualCd > 0) state.dualCd = Math.max(0, state.dualCd - dt);
    if (p1.dashTimer > 0) p1.dashTimer = Math.max(0, p1.dashTimer - dt);

    let gpX = 0, gpZ = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (pads[0]) {
      if (Math.abs(pads[0].axes[0]) > 0.2) gpX = pads[0].axes[0];
      if (Math.abs(pads[0].axes[1]) > 0.2) gpZ = -pads[0].axes[1];
      if (pads[0].buttons[0]?.pressed) p1.jumpBufferT = 0.14;
      if (pads[0].buttons[2]?.pressed) triggerRowanSlash();
      if (pads[0].buttons[1]?.pressed) triggerDash();
    }

    let p1x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joyVec.x + gpX;
    let p1z = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + joyVec.z + gpZ;
    if (Math.abs(p1x) > 0.05 || Math.abs(p1z) > 0.05) {
      p1.moveTarget = null; p1.interactTarget = null; moveMarker.visible = false;
    } else if (p1.targetEnemy && p1.targetEnemy.alive) {
      if (p1.pos.distanceTo(p1.targetEnemy.pos) > 2.4) {
        const dx = p1.targetEnemy.pos.x - p1.pos.x, dz = p1.targetEnemy.pos.z - p1.pos.z, c = Math.cos(camYaw), s = Math.sin(camYaw);
        p1x = dx * c - dz * s; p1z = -(dx * s + dz * c);
      } else triggerRowanSlash();
    } else if (p1.moveTarget) {
      const dx = p1.moveTarget.x - p1.pos.x, dz = p1.moveTarget.z - p1.pos.z;
      if (Math.hypot(dx, dz) < 0.65) { p1.moveTarget = null; moveMarker.visible = false; if (p1.interactTarget) { tryAction(p1); p1.interactTarget = null; } }
      else { const c = Math.cos(camYaw), s = Math.sin(camYaw); p1x = dx * c - dz * s; p1z = -(dx * s + dz * c); }
    } else if (p1.dashTimer > 0) { p1x = p1.facing; p1z = 0; }
    stepHero(p1, p1x, p1z, dt, p1.dashTimer > 0);

    if (state.coop) {
      let p2x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), p2z = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
      if (state.aiP2 && (performance.now() / 1000 - state.p2LastInput) > 5 && p2x === 0 && p2z === 0 && !p2.downed) {
        const distToP1 = p2.pos.distanceTo(p1.pos);
        if (distToP1 > 20) {
          p2.pos.set(p1.pos.x + 1.5, p1.pos.y + 0.2, p1.pos.z + 1.2); p2.vel.set(0, 0, 0);
        } else if (distToP1 > 3.6) {
          const dx = p1.pos.x - p2.pos.x, dz = p1.pos.z - p2.pos.z, c = Math.cos(camYaw), s = Math.sin(camYaw);
          p2x = (dx * c - dz * s) * 0.9; p2z = -(dx * s + dz * c) * 0.9;
        }
        const foe = enemies.find(e => e.alive && e.pos.distanceTo(p2.pos) < 12.5);
        if (foe && p2.atkCd <= 0 && p2.mp >= 8) triggerLyraCast();
      }
      stepHero(p2, p2x, p2z, dt, false);
    }

    if (p1.targetEnemy && p1.targetEnemy.alive) {
      targetRing.visible = true; targetRing.position.set(p1.targetEnemy.pos.x, p1.targetEnemy.pos.y + 0.09, p1.targetEnemy.pos.z); targetRing.rotation.z = now * 2.2;
    } else targetRing.visible = false;

    plots.forEach(p => {
      if (p.state === 'watered') {
        p.growth += (dt * state.growthMult * (state.bondBoost > 0 ? 1.8 : 1)) / CROPS[p.cropKey].growTime;
        if (p.growth >= 1) {
          p.growth = 1; p.state = 'ready';
          rebuildCropVisual(p);
        } else if (p.cropGroup && p.cropGroup.visible) {
          p.cropGroup.scale.setScalar(0.3 + p.growth * 0.65);
        }
      } else if (p.state === 'ready') p.readyGem.position.y = 1.45 + Math.sin(now * 4 + p.x) * 0.14;
    });

    let activeBoss = null;
    enemies.forEach(e => {
      if (!e.alive) {
        e.respawnT -= dt;
        if (e.respawnT <= 0) { e.alive = true; e.hp = e.maxHp; e.pos.copy(e.home); e.sprite.group.position.copy(e.pos); e.sprite.group.visible = true; e.sprite.shadow.visible = true; }
        return;
      }
      if (e.hitCd > 0) e.hitCd -= dt; if (e.flashT > 0) e.flashT -= dt;
      e.sprite.mat.emissive.setHex(e.flashT > 0 ? 0xffffff : 0x000000); e.sprite.mat.emissiveIntensity = e.flashT > 0 ? 0.9 : 0;

      const targets = state.coop ? [p1, p2].filter(h => !h.downed) : (p1.downed ? [] : [p1]);
      let bestH = null, bestD = e.boss ? 12.5 : 9.0;
      targets.forEach(h => { const d = h.pos.distanceTo(e.pos); if (d < bestD) { bestD = d; bestH = h; } });
      if (e.boss && bestD < 14.5) activeBoss = e;

      if (bestH) {
        const dir = _engV2.set(bestH.pos.x - e.pos.x, 0, bestH.pos.z - e.pos.z);
        if (dir.length() > 1.35) {
          dir.normalize();
          const nx = e.pos.x + dir.x * e.speed * dt, nz = e.pos.z + dir.z * e.speed * dt;
          const g = getGroundInfo(nx, nz); if (g) { e.pos.x = nx; e.pos.z = nz; e.pos.y = g.topY; }
        } else if (e.hitCd <= 0 && bestH.hurtCd <= 0) {
          e.hitCd = e.boss ? 1.35 : 1.15;
          hurtHero(bestH, e.atk);
        }
        if (e.boss && e.telegraph) {
          e.aoeTimer -= dt;
          if (e.aoeTimer < 1.25) { e.telegraph.position.set(e.pos.x, e.pos.y + 0.08, e.pos.z); e.telegraph.material.opacity = 0.28 + (1.25 - e.aoeTimer) * 0.45; }
          if (e.aoeTimer <= 0) {
            e.aoeTimer = e.type === 'boss3' ? 3.9 : (e.type === 'boss2' ? 4.3 : 5.4);
            e.telegraph.material.opacity = 0; Sound.hurt(); shakeTimer = 0.28; shakeAmp = 0.3;
            const skillName = e.type === 'boss3' ? 'ASTRAL CATACLYSM!' : (e.type === 'boss2' ? 'SOLAR SHOCKWAVE!' : 'BLIGHT NOVA!');
            const skillCol = e.type === 'boss3' ? '#38bdf8' : '#f97316';
            const shockR = e.type === 'boss3' ? 5.1 : 4.5;
            spawnFloatingText(skillName, e.pos, skillCol, 18);
            targets.forEach(h => {
              // Jumping over shockwave dodges it cleanly!
              if (h.pos.distanceTo(e.pos) < shockR && h.hurtCd <= 0 && h.onGround) {
                hurtHero(h, Math.round(e.atk * 1.3));
              }
            });
          }
        }
      } else {
        if (e.telegraph && e.telegraph.material.opacity > 0) { e.telegraph.material.opacity = 0; e.aoeTimer = 4.2; }
        const homeDist = e.pos.distanceTo(e.home);
        if (homeDist > 1.5) {
          const back = _engV2.set(e.home.x - e.pos.x, 0, e.home.z - e.pos.z).normalize();
          const nx = e.pos.x + back.x * (e.speed * 0.65) * dt, nz = e.pos.z + back.z * (e.speed * 0.65) * dt;
          const g = getGroundInfo(nx, nz); if (g) { e.pos.x = nx; e.pos.z = nz; e.pos.y = g.topY; }
        }
      }
      e.sprite.group.position.copy(e.pos); e.sprite.shadow.position.set(e.pos.x, e.pos.y + 0.05, e.pos.z);
      projVec.set(e.pos.x, e.pos.y - 0.15, e.pos.z).project(camera);
      const nearCam = e.pos.distanceTo(camTarget) < 30 || e.hp < e.maxHp;
      if (projVec.z < 1 && !e.boss && nearCam) {
        e.barEl.style.display = 'block';
        e.barEl.style.left = (projVec.x * 0.5 + 0.5) * window.innerWidth + 'px';
        e.barEl.style.top = (-projVec.y * 0.5 + 0.5) * window.innerHeight + 'px';
        e.barEl.firstChild.firstChild.style.width = Math.max(0, (e.hp / e.maxHp) * 100) + '%';
      } else e.barEl.style.display = 'none';
    });

    const bossWrap = document.getElementById('boss-bar-wrap'), questPill = document.getElementById('btn-journal');
    if (activeBoss) {
      bossWrap.classList.remove('hidden'); questPill.classList.add('hidden');
      document.getElementById('boss-name-label').textContent = activeBoss.name;
      document.getElementById('boss-hp-text').textContent = `${Math.ceil(activeBoss.hp)} / ${activeBoss.maxHp}`;
      document.getElementById('boss-hp-fill').style.width = `${(activeBoss.hp / activeBoss.maxHp) * 100}%`;
    } else { bossWrap.classList.add('hidden'); questPill.classList.remove('hidden'); }

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i]; pr.life -= dt; pr.mesh.position.addScaledVector(pr.dir, pr.speed * dt);
      let hit = false;
      for (const e of enemies) {
        if (e.alive && e.pos.distanceTo(pr.mesh.position) < 1.55) {
          damageEnemy(e, pr.dmg, false);
          if (pr.nova) enemies.forEach(o => { if (o !== e && o.alive && o.pos.distanceTo(e.pos) < 3.4) damageEnemy(o, Math.round(pr.dmg * 0.65), false); });
          hit = true; break;
        }
      }
      if (hit || pr.life <= 0) { if (typeof releaseProjectileMesh === 'function') releaseProjectileMesh(pr.mesh); else scene.remove(pr.mesh); projectiles.splice(i, 1); }
    }

    for (let i = lootDrops.length - 1; i >= 0; i--) {
      const l = lootDrops[i]; l.life -= dt; l.mesh.rotation.y += dt * 3;
      l.velY -= 14 * dt; l.mesh.position.y += l.velY * dt;
      if (l.mesh.position.y < l.groundY) { l.mesh.position.y = l.groundY; l.velY = 0; }
      const d1 = l.mesh.position.distanceTo(p1.pos), d2 = state.coop ? l.mesh.position.distanceTo(p2.pos) : 99;
      const collector = d1 <= d2 ? p1 : p2, dist = Math.min(d1, d2);
      if (dist < 4.5) { _engV3.set(collector.pos.x, collector.pos.y + 0.7, collector.pos.z); l.mesh.position.lerp(_engV3, dt * 7); }
      if (dist < 1.25 || l.life <= 0) {
        if (dist < 1.25) {
          Sound.loot();
          if (l.type === 'core') { state.cores++; spawnFloatingText('+1 Sunstone Core', collector.pos, '#fb923c', 13); }
          else { state.shards++; spawnFloatingText('+1 Aether Shard', collector.pos, '#38bdf8', 13); }
          updateHUD(); saveGame();
        }
        if (typeof releaseLootMesh === 'function') releaseLootMesh(l.mesh); else scene.remove(l.mesh); lootDrops.splice(i, 1);
      }
    }

    if (slashFXTimer > 0) { slashFXTimer -= dt; slashArc.material.opacity = Math.max(0, slashFXTimer / 0.22); }
    if (castFXTimer > 0) { castFXTimer -= dt; castRing.material.opacity = Math.max(0, castFXTimer / 0.35); castRing.scale.setScalar(1 + (0.35 - castFXTimer) * 2.2); }
    document.getElementById('cd-slash').style.height = Math.min(100, (Math.max(0, p1.atkCd) / 0.42) * 100) + '%';
    document.getElementById('cd-dash').style.height = Math.min(100, (Math.max(0, p1.dashCd) / 1.5) * 100) + '%';
    document.getElementById('cd-cast').style.height = Math.min(100, (Math.max(0, p2.atkCd) / 0.36) * 100) + '%';
    document.getElementById('cd-dual').style.height = Math.min(100, (Math.max(0, state.dualCd) / 6.0) * 100) + '%';

    updateInteractPrompt();

    hudTick += dt;
    if (hudTick > 0.2) {
      hudTick = 0;
      let zone = 'Sanctuary';
      if (p1.pos.z < -70) zone = 'Starfall Citadel';
      else if (p1.pos.x > 24 && p1.pos.z < -24) zone = 'Skywatch';
      else if (p1.pos.z > 24) zone = 'Sunmeadow';
      else if (p1.pos.x < -24) zone = 'Obsidian Spire';
      else if (p1.pos.x > 24) zone = 'Emberwood';
      else if (p1.pos.z < -24) zone = 'Aether Shrine';
      document.getElementById('zone-badge').textContent = zone;
      const bp = document.getElementById('boost-pill');
      if (state.bondBoost > 0) { bp.classList.remove('hidden'); bp.classList.add('flex'); document.getElementById('boost-timer').textContent = Math.ceil(state.bondBoost) + 's'; }
      else { bp.classList.add('hidden'); bp.classList.remove('flex'); }
      updateHUD(); drawMinimap();
    }

    // Engine 2.0 Spring-Damped HD-2D / Action / Farm Camera + Dynamic Boss Zoom
    if (state.coop) _engFocus.copy(p1.pos).lerp(p2.pos, 0.32);
    else _engFocus.copy(p1.pos);
    camTarget.lerp(_engFocus, Math.min(1, dt * 7.2));
    const camP = (window.SkybloomEngine && SkybloomEngine.getCameraParams)
      ? SkybloomEngine.getCameraParams(dt, !!activeBoss)
      : { dist: 29.5, height: 18.2, lookY: 0.9 };
    const baseDist = state.coop ? Math.min(42, camP.dist + p1.pos.distanceTo(p2.pos) * 0.45) : camP.dist;
    const dist = baseDist * camZoom;
    camGoal.set(camTarget.x + Math.sin(camYaw) * dist, camTarget.y + camP.height * camZoom, camTarget.z + Math.cos(camYaw) * dist);
    camera.position.lerp(camGoal, Math.min(1, dt * 6.0));
    if (shakeTimer > 0) {
      shakeTimer -= dt;
      camera.position.x += (Math.random() - 0.5) * shakeAmp;
      camera.position.y += (Math.random() - 0.5) * shakeAmp;
    }
    camera.lookAt(camTarget.x, camTarget.y + camP.lookY, camTarget.z);
    // Keep directional shadow frustum centered on the party for crisp shadows on every huge island
    sunLight.position.set(camTarget.x + 38, camTarget.y + 34, camTarget.z + 22);
    sunLight.target.position.copy(camTarget);
  } else if (!state.started) {
    const a = now * 0.10;
    camera.position.set(Math.sin(a) * 48, 24.5, Math.cos(a) * 48); camera.lookAt(0, 0.8, -8);
  }

  // Align All Pixel Billboards & Gentle Foliage Breeze Sway
  [p1.sprite, p2.sprite, bramSprite, miraSprite, garethSprite, seleneSprite, lamb.sprite, ...enemies.map(e => e.sprite)].forEach(b => b.plane.quaternion.copy(camera.quaternion));
  for (let i = 0; i < billboardProps.length; i++) {
    const bp = billboardProps[i];
    if (!bp.plane.visible) continue;
    bp.plane.quaternion.copy(camera.quaternion);
    bp.plane.rotation.z += Math.sin(now * 1.8 + bp.phase) * 0.025;
  }

  for (let i = floatingNums.length - 1; i >= 0; i--) {
    const f = floatingNums[i]; f.life -= dt; f.pos.y += dt * 1.45;
    projVec.copy(f.pos).project(camera);
    f.el.style.left = (projVec.x * 0.5 + 0.5) * window.innerWidth + 'px';
    f.el.style.top = (-projVec.y * 0.5 + 0.5) * window.innerHeight + 'px';
    f.el.style.opacity = Math.max(0, f.life / f.maxLife);
    if (f.life <= 0) { f.el.style.display = 'none'; f.active = false; floatingNums.splice(i, 1); }
  }
  try { if (window.SkybloomWorldFX) SkybloomWorldFX.update(dt, now); } catch (_) {}
  try { if (window.SkybloomLife) SkybloomLife.tick(dt); } catch (_) {}
  try { if (window.SkybloomHomestead3D) SkybloomHomestead3D.update(dt, now); } catch (_) {}
  try { if (window.SkybloomEngineV5) SkybloomEngineV5.tick(dt); } catch (_) {}
  try { if (window.AetherEngine) AetherEngine.tick(dt, now); } catch (_) {}
  try { if (window.AetherEngineV3) AetherEngineV3.tick(dt, now); } catch (_) {}
  try { if (window.AetherEngineV35) AetherEngineV35.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomFarmV19) SkybloomFarmV19.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomCottage) SkybloomCottage.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomRomance) SkybloomRomance.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomSchedules) SkybloomSchedules.tick(dt); } catch (_) {}
  try { if (window.SkybloomTownDrama) SkybloomTownDrama.tick(); } catch (_) {}
  try { if (window.SkybloomGraphicsPolish) SkybloomGraphicsPolish.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomV10) SkybloomV10.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomRegions) SkybloomRegions.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomCity) SkybloomCity.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomJobs) SkybloomJobs.tick(dt); } catch (_) {}
  try { if (window.SkybloomTownBuilder) SkybloomTownBuilder.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomAshen) SkybloomAshen.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomMapVFX) SkybloomMapVFX.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomSpire) SkybloomSpire.tick(dt, now); } catch (_) {}
  try { if (window.SkybloomCoop) SkybloomCoop.tick(dt); } catch (_) {}
  try { if (window.SkybloomMusic) SkybloomMusic.updateTheme(); } catch (_) {}
  if (!window._webglContextLost) renderer.render(scene, camera);
}

// v19.2: Debounced resize handler — prevents Android Chrome address-bar hide/show from thrashing WebGL backbuffer
let _resizeTimer = null, _lastW = window.innerWidth, _lastH = window.innerHeight;
window.addEventListener('resize', () => {
  if (_resizeTimer) clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => {
    if (window._webglContextLost) return;
    const nw = window.innerWidth, nh = window.innerHeight;
    if (Math.abs(nw - _lastW) < 4 && Math.abs(nh - _lastH) < 4) return;
    _lastW = nw; _lastH = nh;
    camera.aspect = nw / nh; camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  }, 180);
});

let _skybloomBooted = false;
function bootSkybloomLoop() {
  if (_skybloomBooted) return;
  _skybloomBooted = true;
  try {
    if (typeof drawPortraitToCanvas === 'function') {
      drawPortraitToCanvas('hud-p1-portrait', P1_CANVASES[0]);
      drawPortraitToCanvas('hud-p2-portrait', P2_CANVASES[0]);
    }
  } catch (err) { console.error('Portrait draw error:', err); }
  animate();
}
window.addEventListener('error', (ev) => {
  try {
    let b = document.getElementById('skybloom-err-bar');
    if (!b) {
      b = document.createElement('div');
      b.id = 'skybloom-err-bar';
      b.style.cssText = 'position:fixed;bottom:4px;left:4px;right:4px;z-index:9999;background:rgba(153,27,27,0.92);color:#fef2f2;font:11px monospace;padding:6px 10px;border-radius:8px;pointer-events:auto;';
      document.body.appendChild(b);
    }
    b.textContent = 'ERR: ' + (ev.message || ev.error) + ' @ ' + (ev.filename || '').split('/').pop() + ':' + (ev.lineno || '');
  } catch (_) {}
});
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootSkybloomLoop);
} else {
  bootSkybloomLoop();
}
window.addEventListener('load', bootSkybloomLoop);


// Android App Shell Bridge
window.SkybloomBridge = {
  saveKey: SAVE_KEY,
  forceSave() {
    try { if (typeof saveGame === 'function') saveGame(); } catch (_) {}
  },
  pauseForBackground() {
    try {
      if (typeof resetJoy === 'function') resetJoy();
      if (typeof saveGame === 'function') saveGame();
    } catch (_) {}
  },
  resetSave() {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(LEGACY_SAVE_KEY);
    location.reload();
  },
  getSaveSummary() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      const ch = d.ashen && d.ashen.chapter ? Math.min(7, d.ashen.chapter)
        : d.boss4Defeated ? 5 : d.boss3Defeated ? 4 : d.boss2Defeated ? 3 : d.boss1Defeated ? 2 : 1;
      return {
        level: d.level || 1,
        zeny: d.coins || d.zeny || 0,
        chapter: ch,
        day: d.day || 1,
      };
    } catch (_) {
      return null;
    }
  }
};

;

/* ====== MODULE: js/app-shell.js ====== */
// Skybloom Chronicles — Android PWA App Shell (Zero-Gradle Native-Like Layer)
(() => {
  let deferredInstallPrompt = null;
  let wakeLockSentinel = null;

  const titleScreen = document.getElementById('title-screen');
  const btnPlay = document.getElementById('btn-title-play');
  const btnNew = document.getElementById('btn-title-new');
  const btnInstall = document.getElementById('btn-title-install');
  const btnBackup = document.getElementById('btn-title-backup');
  const saveSummaryEl = document.getElementById('title-save-summary');
  const pwaStatusEl = document.getElementById('pwa-status-badge');

  const backupModal = document.getElementById('save-backup-modal');
  const backupText = document.getElementById('save-code-textarea');
  const btnBackupClose = document.getElementById('btn-backup-close');
  const btnCopyCode = document.getElementById('btn-copy-save-code');
  const btnImportCode = document.getElementById('btn-import-save-code');
  const btnDownloadJson = document.getElementById('btn-download-save-json');
  const backupMsg = document.getElementById('backup-status-msg');

  // Register Service Worker for full offline play & auto-update on new GitHub Pages deploys
  if ('serviceWorker' in navigator) {
    let _swRefreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (_swRefreshing) return;
      _swRefreshing = true;
      window.location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js?v=20.0.0').then((reg) => {
        if (reg && reg.update) reg.update().catch(() => {});
        if (pwaStatusEl) pwaStatusEl.textContent = 'Engine 4.0 (v20.0) · Offline Ready';
      }).catch(() => {
        if (pwaStatusEl) pwaStatusEl.textContent = 'Engine 4.0 (v20.0) · Android Web';
      });
    });
  }

  // Capture Android Chrome Install App prompt (generates WebAPK on Android)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (btnInstall) {
      btnInstall.classList.remove('hidden');
      btnInstall.textContent = 'Install App to Android Home Screen';
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (btnInstall) btnInstall.classList.add('hidden');
    if (pwaStatusEl) pwaStatusEl.textContent = 'Installed · Offline Ready';
  });

  async function engageAndroidImmersiveMode() {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      }
    } catch (_) {}
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (_) {}
    await requestWakeLock();
  }

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
      }
    } catch (_) {}
  }

  // Pause & auto-save cleanly when switching apps on Android
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (window.SkybloomBridge) window.SkybloomBridge.pauseForBackground();
      if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
        wakeLockSentinel = null;
      }
    } else if (titleScreen && titleScreen.classList.contains('hidden-screen')) {
      requestWakeLock();
    }
  });

  function refreshTitleSummary() {
    const info = window.SkybloomBridge ? window.SkybloomBridge.getSaveSummary() : null;
    if (info) {
      if (btnPlay) btnPlay.textContent = 'Continue Adventure';
      if (saveSummaryEl) {
        saveSummaryEl.textContent = `Lv.${info.level} · Chapter ${info.chapter} · Day ${info.day} · ${info.zeny} Zeny`;
        saveSummaryEl.classList.remove('hidden');
      }
      if (btnNew) btnNew.classList.remove('hidden');
    } else {
      if (btnPlay) btnPlay.textContent = 'Start New Adventure';
      if (saveSummaryEl) saveSummaryEl.classList.add('hidden');
      if (btnNew) btnNew.classList.add('hidden');
    }
  }

  if (btnPlay) {
    btnPlay.addEventListener('click', async () => {
      await engageAndroidImmersiveMode();
      try { if (typeof Sound !== 'undefined') Sound.init(); } catch (_) {}
      if (titleScreen) titleScreen.classList.add('hidden-screen');
    });
  }

  if (btnNew) {
    btnNew.addEventListener('click', () => {
      if (confirm('Start a brand-new adventure? Your current saved progress will be cleared.')) {
        if (window.SkybloomBridge) window.SkybloomBridge.resetSave();
      }
    });
  }

  if (btnInstall) {
    btnInstall.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
      } else {
        alert('In Chrome on Android: tap the 3-dot menu (⋮) in the top right and tap "Add to Home screen" → "Install".');
      }
    });
  }

  // Save Backup / Transfer Modal
  function openBackupModal() {
    if (!backupModal) return;
    if (window.SkybloomBridge) window.SkybloomBridge.forceSave();
    const key = window.SkybloomBridge ? window.SkybloomBridge.saveKey : 'skybloom_chronicles_v3';
    const raw = localStorage.getItem(key) || '';
    if (backupText) backupText.value = raw ? btoa(unescape(encodeURIComponent(raw))) : '';
    if (backupMsg) backupMsg.textContent = raw ? 'Current save loaded. Copy or download to back up.' : 'No save data yet — play first or paste a save code below.';
    backupModal.classList.remove('hidden');
  }

  if (btnBackup) btnBackup.addEventListener('click', openBackupModal);
  if (btnBackupClose) btnBackupClose.addEventListener('click', () => backupModal.classList.add('hidden'));

  if (btnCopyCode) {
    btnCopyCode.addEventListener('click', async () => {
      if (!backupText || !backupText.value.trim()) return;
      try {
        await navigator.clipboard.writeText(backupText.value.trim());
        if (backupMsg) backupMsg.textContent = 'Save code copied to clipboard!';
      } catch (_) {
        backupText.select();
        document.execCommand('copy');
        if (backupMsg) backupMsg.textContent = 'Save code selected & copied!';
      }
    });
  }

  if (btnImportCode) {
    btnImportCode.addEventListener('click', () => {
      if (!backupText || !backupText.value.trim()) return;
      try {
        const decoded = decodeURIComponent(escape(atob(backupText.value.trim())));
        JSON.parse(decoded);
        const key = window.SkybloomBridge ? window.SkybloomBridge.saveKey : 'skybloom_chronicles_v3';
        localStorage.setItem(key, decoded);
        if (backupMsg) backupMsg.textContent = 'Save imported! Reloading...';
        setTimeout(() => location.reload(), 600);
      } catch (_) {
        if (backupMsg) backupMsg.textContent = 'Invalid save code. Please paste the full backup string.';
      }
    });
  }

  if (btnDownloadJson) {
    btnDownloadJson.addEventListener('click', () => {
      const key = window.SkybloomBridge ? window.SkybloomBridge.saveKey : 'skybloom_chronicles_v3';
      const raw = localStorage.getItem(key);
      if (!raw) {
        if (backupMsg) backupMsg.textContent = 'No save data to download yet.';
        return;
      }
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'skybloom-chronicles-save.json';
      a.click();
      URL.revokeObjectURL(url);
      if (backupMsg) backupMsg.textContent = 'Downloaded skybloom-chronicles-save.json';
    });
  }

  // Expose helper to open Title / Backup from inside game Settings
  window.SkybloomAppShell = {
    openTitle() {
      refreshTitleSummary();
      if (titleScreen) titleScreen.classList.remove('hidden-screen');
    },
    openBackup: openBackupModal,
  };

  window.addEventListener('load', refreshTitleSummary);
})();

;
