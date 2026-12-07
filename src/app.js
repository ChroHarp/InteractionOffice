import { loadHdObjectScene, loadOfficeScene } from './scene-loader.js';
import {
  CameraController,
  computeCameraState,
  intersectRayAABB,
  project3DTo2D,
  screenToRay
} from './camera.js';

const RENDER_W = 1280;
const RENDER_H = 720;
const IDLE_FRAME_MS = 1000 / 30;
const FPS_SAMPLE_MS = 3000;
const MIN_ACCEPTABLE_FPS = 20;

const els = {
  canvas: document.getElementById('office-canvas'),
  fallbackStage: document.getElementById('fallback-stage'),
  fallbackHotspots: document.getElementById('fallback-hotspots'),
  hoverLabel: document.getElementById('hover-label'),
  hoverName: document.getElementById('hover-label-name'),
  hoverCount: document.getElementById('hover-label-count'),
  hoverSub: document.getElementById('hover-label-sub'),
  drawer: document.getElementById('category-drawer'),
  drawerTitle: document.getElementById('drawer-title'),
  drawerMeta: document.getElementById('drawer-meta'),
  drawerCloseBtn: document.getElementById('drawer-close-btn'),
  searchInput: document.getElementById('project-search'),
  drawerList: document.getElementById('drawer-list'),
  quickDock: document.getElementById('quick-dock'),
  dockToggleBtn: document.getElementById('dock-toggle-btn'),
  dialog: document.getElementById('project-dialog'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogSubmeta: document.getElementById('dialog-submeta'),
  dialogDesc: document.getElementById('dialog-description'),
  dialogUsage: document.getElementById('dialog-usage'),
  dialogLocalNotice: document.getElementById('dialog-local-notice'),
  dialogLinks: document.getElementById('dialog-links'),
  loadingBanner: document.getElementById('loading-banner')
};

const state = {
  categories: [],
  projects: [],
  activeCategoryId: null,
  hoveredCategoryId: null,
  highlightedCategoryId: null,
  isFallback: false,
  cameraCtrl: null,
  renderer: null,
  world: null,
  compositeWorld: null,
  compositeCache: new Map(),
  meta: null,
  highlights: null,
  dirtyRows: new Set(),
  hdLoadToken: 0,
  needsFullUpload: false
};

function setupDialogLightDismissFallback(dialog) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  let pressedOutside = false;
  const isOutside = e => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  dialog.addEventListener('pointerdown', e => {
    pressedOutside = isOutside(e);
  });
  dialog.addEventListener('pointerup', e => {
    if (pressedOutside && isOutside(e)) dialog.close();
  });
}

function buildQuickDock() {
  els.quickDock.innerHTML = '';
  for (const cat of state.categories) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-item';
    btn.dataset.categoryId = cat.id;
    btn.innerHTML = `<span>${cat.icon}</span><span>${cat.name}</span><span class="dock-badge">${cat.count}</span>`;
    btn.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      if (!state.compositeWorld && (!state.activeCategoryId || cat.id !== state.activeCategoryId)) {
        setHighlighted(cat.id);
      }
    });
    btn.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') {
        setHighlighted(null);
      }
    });
    btn.addEventListener('click', () => selectCategory(cat.id));
    els.quickDock.appendChild(btn);
  }
}

function buildFallbackHotspots() {
  els.fallbackHotspots.innerHTML = '';
  for (const cat of state.categories) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot-btn';
    btn.dataset.categoryId = cat.id;
    btn.setAttribute('aria-label', `${cat.objectName}（${cat.name}，${cat.count} 件專案）`);

    const hs = cat.fallbackHotspot;
    const leftPct = hs.leftPct ?? Math.max(0, hs.xPct - 5);
    const topPct = hs.topPct ?? Math.max(0, hs.yPct - 5);
    const widthPct = hs.widthPct ?? 10;
    const heightPct = hs.heightPct ?? 10;

    btn.style.left = `${leftPct}%`;
    btn.style.top = `${topPct}%`;
    btn.style.width = `${widthPct}%`;
    btn.style.height = `${heightPct}%`;
    btn.innerHTML = `<span class="hotspot-label"><span>${cat.icon} ${cat.objectName}</span><span class="hotspot-count">${cat.count}</span></span>`;
    btn.addEventListener('click', () => selectCategory(cat.id));
    els.fallbackHotspots.appendChild(btn);
  }
}

function getCloseUpComposition() {
  return window.innerWidth <= 760 ? [0.5, 0.30] : [0.35, 0.52];
}

function syncFallbackHotspotsBox() {
  if (!state.isFallback) return;
  const rect = els.fallbackStage.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const scale = Math.max(rect.width / RENDER_W, rect.height / RENDER_H);
  const drawnW = RENDER_W * scale;
  const drawnH = RENDER_H * scale;
  const left = (rect.width - drawnW) * 0.5;
  const top = (rect.height - drawnH) * 0.5;
  els.fallbackHotspots.style.left = `${left}px`;
  els.fallbackHotspots.style.top = `${top}px`;
  els.fallbackHotspots.style.width = `${drawnW}px`;
  els.fallbackHotspots.style.height = `${drawnH}px`;
  els.fallbackHotspots.style.right = 'auto';
  els.fallbackHotspots.style.bottom = 'auto';
}

function updateActiveButtons() {
  for (const btn of els.quickDock.querySelectorAll('.dock-item')) {
    btn.classList.toggle('is-active', btn.dataset.categoryId === state.activeCategoryId);
  }
  for (const btn of els.fallbackHotspots.querySelectorAll('.hotspot-btn')) {
    btn.classList.toggle('is-active', btn.dataset.categoryId === state.activeCategoryId);
  }
}

function renderDrawerList() {
  const cat = state.categories.find(c => c.id === state.activeCategoryId);
  if (!cat) return;

  const query = els.searchInput.value.trim().toLowerCase();
  const items = state.projects.filter(p => {
    if (p.categoryId !== cat.id) return false;
    if (!query) return true;
    const haystack = [p.name, p.summary, p.description, ...(p.deployTags || [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  els.drawerList.innerHTML = '';
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = '找不到符合關鍵字的專案，請嘗試其他搜尋詞。';
    els.drawerList.appendChild(empty);
    return;
  }

  for (const proj of items) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'project-card';

    const statusClass = proj.status === '完成' ? 'is-done' : 'is-wip';
    const tagsHtml = (proj.deployTags || [])
      .map(t => `<span class="deploy-tag">${escapeHtml(t)}</span>`)
      .join('');

    card.innerHTML = `
      <div class="card-head">
        <h3 class="card-title">${escapeHtml(proj.icon || '📦')} ${escapeHtml(proj.name)}</h3>
        <span class="status-badge ${statusClass}">${escapeHtml(proj.status)}</span>
      </div>
      <p class="card-summary">${escapeHtml(proj.summary)}</p>
      <div class="tag-row">${tagsHtml}</div>
    `;
    card.addEventListener('click', () => openProjectModal(proj));
    els.drawerList.appendChild(card);
  }
}

function getOrBuildCompositeWorld(catId, hdData, hdCount) {
  if (state.compositeCache.has(catId)) {
    return state.compositeCache.get(catId);
  }
  const baseCount = state.world.count;
  const mergedData = new Float32Array((baseCount + hdCount) * 16);
  mergedData.set(state.world.data.subarray(0, baseCount * 16), 0);

  // Hide low-res splats of this object in-place while keeping the entire office room intact
  const group = state.highlights?.get(catId);
  if (group) {
    for (let j = 0; j < group.indices.length; j++) {
      mergedData[group.indices[j] * 16 + 3] = 0;
    }
  }

  mergedData.set(hdData.subarray(0, hdCount * 16), baseCount * 16);

  const composite = {
    ...state.world,
    data: mergedData,
    count: baseCount + hdCount,
    detail: 20,
    dither: 0.1
  };
  state.compositeCache.set(catId, composite);
  return composite;
}

function selectCategory(categoryId) {
  const cat = state.categories.find(c => c.id === categoryId);
  if (!cat) return;

  state.activeCategoryId = cat.id;
  state.hoveredCategoryId = null;
  els.hoverLabel.hidden = true;
  setHighlighted(null);

  if (state.cameraCtrl) {
    state.cameraCtrl.setGoal({
      ...cat.camera,
      composition: getCloseUpComposition()
    });
    state.cameraCtrl.setParallax(0, 0, false);
  }

  els.drawerTitle.textContent = `${cat.icon} ${cat.name}`;
  els.drawerMeta.textContent = `${cat.objectName} · 收錄 ${cat.count} 件公開工具 · ${cat.tagline}`;
  els.searchInput.value = '';
  renderDrawerList();

  els.drawer.hidden = false;
  updateActiveButtons();

  if (state.isFallback) return;

  const token = ++state.hdLoadToken;
  loadHdObjectScene(cat.id)
    .then(({ data, count }) => {
      if (token !== state.hdLoadToken || state.activeCategoryId !== cat.id || state.isFallback) {
        return;
      }
      state.compositeWorld = getOrBuildCompositeWorld(cat.id, data, count);
      state.dirtyRows.clear();
      state.needsFullUpload = true;
    })
    .catch(err => {
      console.warn(`載入高精細物件 (${cat.id}) 失敗，維持標準精度:`, err);
    });
}

function closeCategoryDrawer() {
  state.hdLoadToken++;
  state.activeCategoryId = null;
  setHighlighted(null);
  els.drawer.hidden = true;

  if (state.compositeWorld) {
    state.compositeWorld = null;
    state.dirtyRows.clear();
    state.needsFullUpload = true;
  }

  if (state.cameraCtrl) {
    state.cameraCtrl.resetToOverview();
  }
  updateActiveButtons();
}

function openProjectModal(proj) {
  els.dialogTitle.textContent = `${proj.icon || '📦'} ${proj.name}`;

  const statusClass = proj.status === '完成' ? 'is-done' : 'is-wip';
  const tagsHtml = (proj.deployTags || [])
    .map(t => `<span class="deploy-tag">${escapeHtml(t)}</span>`)
    .join('');

  els.dialogSubmeta.innerHTML = `
    <span>${escapeHtml(proj.category)}</span>
    <span class="status-badge ${statusClass}">${escapeHtml(proj.status)}</span>
    ${tagsHtml}
  `;

  els.dialogDesc.textContent = proj.description || proj.summary;
  els.dialogUsage.textContent = proj.usage || '請參閱專案連結取得使用說明。';

  els.dialogLinks.innerHTML = '';
  const hasLive = Boolean(proj.liveUrl);
  const hasRepo = Boolean(proj.repoUrl);
  els.dialogLocalNotice.hidden = hasLive || hasRepo;

  if (hasLive) {
    const a = document.createElement('a');
    a.className = 'pixel-btn is-primary';
    a.href = proj.liveUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = '🚀 開啟線上主頁';
    els.dialogLinks.appendChild(a);
  }

  if (hasRepo) {
    const a = document.createElement('a');
    a.className = 'pixel-btn';
    a.href = proj.repoUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = '💻 檢視 GitHub 程式碼';
    els.dialogLinks.appendChild(a);
  }

  if (!hasLive && !hasRepo) {
    const badge = document.createElement('span');
    badge.className = 'pixel-btn';
    badge.textContent = '📦 本地／研究工具說明';
    els.dialogLinks.appendChild(badge);
  }

  els.dialog.showModal();
}

function activateFallbackMode(reason) {
  if (state.isFallback) return;
  state.isFallback = true;
  if (state.renderer) {
    try {
      state.renderer.dispose();
    } catch (_) {}
    state.renderer = null;
  }
  els.canvas.hidden = true;
  els.fallbackStage.hidden = false;
  els.hoverLabel.hidden = true;
  setHighlighted(null);
  console.info(`已切換至靜態降級模式 (${reason})`);
  syncFallbackHotspotsBox();
  requestAnimationFrame(syncFallbackHotspotsBox);
}

function pointInBox(x, y, z, box) {
  return (
    x >= box.min[0] &&
    x <= box.max[0] &&
    y >= box.min[1] &&
    y <= box.max[1] &&
    z >= box.min[2] &&
    z <= box.max[2]
  );
}

function brightenPackedRgb(packed) {
  const p = packed >>> 0;
  const r = p & 255;
  const g = (p >>> 8) & 255;
  const b = (p >>> 16) & 255;
  const nr = Math.min(255, Math.round(r + (255 - r) * 0.34 + 14));
  const ng = Math.min(255, Math.round(g + (255 - g) * 0.34 + 14));
  const nb = Math.min(255, Math.round(b + (255 - b) * 0.34 + 14));
  return (nr + (ng << 8) + (nb << 16)) >>> 0;
}

function computeHoverAnim(catId, x, y, z, origKraw) {
  const isEmissive = ((origKraw >>> 4) & 2) !== 0;
  switch (catId) {
    case 'admin':
      return isEmissive
        ? { k: 4, ph: x * 2.0, sp: 7.0, rg: 0 }
        : { k: 6, ph: 0, sp: 4.5, rg: 0.024 };
    case 'games':
      return isEmissive
        ? { k: 4, ph: (x + z) * 2.0, sp: 9.5, rg: 0 }
        : { k: 6, ph: 0, sp: 6.0, rg: 0.04 };
    case 'math':
      if (y >= 1.28 && z >= -5.85) {
        return { k: 6, ph: x * 1.4, sp: 4.2, rg: 0.09 };
      }
      return isEmissive
        ? { k: 4, ph: x * 1.5, sp: 6.5, rg: 0 }
        : { k: 4, ph: 0, sp: 4.5, rg: 0 };
    case 'class':
      if (y >= 3.6) {
        return { k: 6, ph: 0, sp: 5.2, rg: 0.055 };
      }
      return { k: 4, ph: z * 1.8, sp: 6.0, rg: 0 };
    case 'ai':
      return isEmissive
        ? { k: 4, ph: x * 2.2, sp: 9.0, rg: 0 }
        : { k: 6, ph: 0, sp: 4.8, rg: 0.028 };
    case 'automation':
      if (isEmissive) {
        return { k: 4, ph: y * 3.2, sp: 11.5, rg: 0 };
      }
      if (y >= 1.32 && x >= 4.5) {
        return { k: 6, ph: x * 1.5, sp: 5.5, rg: 0.036 };
      }
      return { k: 4, ph: 0, sp: 5.0, rg: 0 };
    case 'hardware':
      if (y >= 1.16 && x <= -4.45) {
        return { k: 6, ph: 0, sp: 7.5, rg: 0.052 };
      }
      return { k: 4, ph: x * 2.0, sp: 7.5, rg: 0 };
    default:
      return { k: 6, ph: 0, sp: 5.0, rg: 0.038 };
  }
}

function buildObjectHighlights(world, meta, categories) {
  const solidCount = Math.min(meta?.solidCount ?? world.count, world.count);
  const data = world.data;
  const buckets = new Map(categories.map(cat => [cat.id, []]));

  for (let i = 0; i < solidCount; i++) {
    const base = i * 16;
    const x = data[base];
    const y = data[base + 1];
    const z = data[base + 2];

    for (const cat of categories) {
      const boxes = cat.hitBoxes || [cat.aabb];
      let matched = false;
      for (const box of boxes) {
        if (pointInBox(x, y, z, box)) {
          matched = true;
          break;
        }
      }
      if (matched) {
        buckets.get(cat.id).push(i);
        break;
      }
    }
  }

  const map = new Map();
  for (const cat of categories) {
    const list = buckets.get(cat.id);
    const n = list.length;
    const indices = new Uint32Array(list);
    const origColor = new Float32Array(n);
    const brightColor = new Float32Array(n);
    const origKraw = new Float32Array(n);
    const origT3 = new Float32Array(n * 4);
    const hoverKraw = new Float32Array(n);
    const hoverT3 = new Float32Array(n * 4);
    const rowSet = new Set();

    for (let j = 0; j < n; j++) {
      const idx = indices[j];
      const base = idx * 16;
      const col = data[base + 7];
      const kraw = data[base + 11];
      origColor[j] = col;
      brightColor[j] = brightenPackedRgb(col);
      origKraw[j] = kraw;
      origT3[j * 4] = data[base + 12];
      origT3[j * 4 + 1] = data[base + 13];
      origT3[j * 4 + 2] = data[base + 14];
      origT3[j * 4 + 3] = data[base + 15];

      const anim = computeHoverAnim(cat.id, data[base], data[base + 1], data[base + 2], kraw);
      hoverKraw[j] = (kraw & ~15) | anim.k;
      hoverT3[j * 4] = anim.ph;
      hoverT3[j * 4 + 1] = anim.sp;
      hoverT3[j * 4 + 2] = anim.rg;
      hoverT3[j * 4 + 3] = 0;

      rowSet.add(idx >> 9);
    }

    map.set(cat.id, {
      indices,
      origColor,
      brightColor,
      origKraw,
      origT3,
      hoverKraw,
      hoverT3,
      rows: Array.from(rowSet).sort((a, b) => a - b)
    });
  }
  return map;
}

function setHighlighted(categoryId) {
  const nextId = categoryId || null;
  if (state.highlightedCategoryId === nextId) return;
  if (!state.world || !state.highlights) {
    state.highlightedCategoryId = nextId;
    return;
  }

  const data = state.world.data;

  // Restore previously highlighted object splats
  if (state.highlightedCategoryId) {
    const prev = state.highlights.get(state.highlightedCategoryId);
    if (prev) {
      for (let j = 0; j < prev.indices.length; j++) {
        const base = prev.indices[j] * 16;
        data[base + 7] = prev.origColor[j];
        data[base + 11] = prev.origKraw[j];
        data[base + 12] = prev.origT3[j * 4];
        data[base + 13] = prev.origT3[j * 4 + 1];
        data[base + 14] = prev.origT3[j * 4 + 2];
        data[base + 15] = prev.origT3[j * 4 + 3];
      }
      for (const r of prev.rows) state.dirtyRows.add(r);
    }
  }

  state.highlightedCategoryId = nextId;

  // Apply hover brightening + per-object thematic GPU animation
  if (nextId) {
    const next = state.highlights.get(nextId);
    if (next) {
      for (let j = 0; j < next.indices.length; j++) {
        const base = next.indices[j] * 16;
        data[base + 7] = next.brightColor[j];
        data[base + 11] = next.hoverKraw[j];
        data[base + 12] = next.hoverT3[j * 4];
        data[base + 13] = next.hoverT3[j * 4 + 1];
        data[base + 14] = next.hoverT3[j * 4 + 2];
        data[base + 15] = next.hoverT3[j * 4 + 3];
      }
      for (const r of next.rows) state.dirtyRows.add(r);
    }
  }
}

function canvasPointFromEvent(e) {
  const rect = els.canvas.getBoundingClientRect();
  // Match CSS object-fit: cover mapping from client coordinates to 960x540 buffer
  const scale = Math.max(rect.width / RENDER_W, rect.height / RENDER_H);
  const drawnW = RENDER_W * scale;
  const drawnH = RENDER_H * scale;
  const offsetX = rect.left + (rect.width - drawnW) * 0.5;
  const offsetY = rect.top + (rect.height - drawnH) * 0.5;
  return {
    x: (e.clientX - offsetX) / scale,
    y: (e.clientY - offsetY) / scale,
    normX: ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
    normY: ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1
  };
}

function pickCategoryAtCanvasPoint(cx, cy) {
  if (!state.cameraCtrl) return null;
  const renderCam = state.cameraCtrl.getRenderCam();
  const camState = computeCameraState(renderCam, RENDER_W, RENDER_H);
  const { origin, direction } = screenToRay(cx, cy, camState);

  let bestCat = null;
  let bestT = Infinity;
  for (const cat of state.categories) {
    const boxes = cat.hitBoxes || [cat.aabb];
    for (const box of boxes) {
      const hitT = intersectRayAABB(origin, direction, box);
      if (hitT !== null && hitT < bestT) {
        bestT = hitT;
        bestCat = cat;
      }
    }
  }
  return { category: bestCat, camState };
}

function updateHoverLabelPosition() {
  if (
    !state.hoveredCategoryId ||
    state.hoveredCategoryId === state.activeCategoryId ||
    state.isFallback ||
    !state.cameraCtrl
  ) {
    els.hoverLabel.hidden = true;
    return;
  }
  const cat = state.categories.find(c => c.id === state.hoveredCategoryId);
  if (!cat) {
    els.hoverLabel.hidden = true;
    return;
  }

  const renderCam = state.cameraCtrl.getRenderCam();
  const camState = computeCameraState(renderCam, RENDER_W, RENDER_H);
  const proj = project3DTo2D(cat.labelAnchor, camState);
  if (!proj.visible) {
    els.hoverLabel.hidden = true;
    return;
  }

  const rect = els.canvas.getBoundingClientRect();
  const scale = Math.max(rect.width / RENDER_W, rect.height / RENDER_H);
  const drawnW = RENDER_W * scale;
  const drawnH = RENDER_H * scale;
  const offsetX = rect.left + (rect.width - drawnW) * 0.5;
  const offsetY = rect.top + (rect.height - drawnH) * 0.5;

  const screenX = Math.max(100, Math.min(window.innerWidth - 100, offsetX + proj.x * scale));
  const screenY = Math.max(85, Math.min(window.innerHeight - 95, offsetY + proj.y * scale));

  els.hoverLabel.style.left = `${screenX}px`;
  els.hoverLabel.style.top = `${screenY}px`;
  els.hoverName.textContent = `${cat.icon} ${cat.objectName}`;
  els.hoverCount.textContent = `(${cat.count})`;
  els.hoverSub.textContent = `${cat.name} · 點擊拉近查看`;
  els.hoverLabel.hidden = false;
}

async function startWebGLLoop() {
  // Force locked 1280x720 internal resolution (devicePixelRatio = 1)
  els.canvas.width = RENDER_W;
  els.canvas.height = RENDER_H;

  if (!window.WebGL2RenderingContext) {
    activateFallbackMode('無 WebGL 2');
    return;
  }

  const kitObj = typeof KIT !== 'undefined' ? KIT : globalThis.KIT;
  const pixelLookObj = typeof PixelLook !== 'undefined' ? PixelLook : globalThis.PixelLook;
  if (typeof pixelLookObj?.glsl !== 'string') {
    activateFallbackMode('缺少渲染核心');
    return;
  }

  let renderer;
  try {
    const { createRenderer } = await import('../vendor/ink-studio/webgl.mjs');
    renderer = createRenderer(els.canvas, {
      toolkit: { KIT: kitObj, PixelLook: pixelLookObj },
      input: false
    });
  } catch (err) {
    console.warn('WebGL 2 initialization failed, switching to fallback:', err);
    activateFallbackMode('WebGL 啟動失敗');
    return;
  }

  state.renderer = renderer;
  let prevNow = performance.now();
  let lastDrawNow = 0;
  let simTime = 0;

  // 3-second FPS monitor for Graceful Fallback
  const perfStart = prevNow;
  let perfFrames = 0;
  let perfChecked = false;

  function tick(now) {
    if (state.isFallback) return;

    const dt = (now - prevNow) / 1000;
    prevNow = now;

    const activeWorld = state.compositeWorld || state.world;
    const isMoving = state.cameraCtrl.step(dt);
    const isActive =
      isMoving ||
      state.needsFullUpload ||
      Boolean(state.hoveredCategoryId) ||
      Boolean(state.highlightedCategoryId) ||
      state.dirtyRows.size > 0;

    // Idle throttling: 30fps for drifting dust particles after initial 3s FPS check, 60fps during Lerp / hover
    if (perfChecked && !isActive && now - lastDrawNow < IDLE_FRAME_MS) {
      requestAnimationFrame(tick);
      return;
    }
    lastDrawNow = now;
    simTime += Math.min(dt, 0.08);

    const changedRows = state.needsFullUpload
      ? undefined
      : state.dirtyRows.size > 0
        ? Array.from(state.dirtyRows)
        : [];
    state.needsFullUpload = false;
    state.dirtyRows.clear();

    const cam = state.cameraCtrl.getRenderCam();
    try {
      renderer.render(activeWorld, {
        width: RENDER_W,
        height: RENDER_H,
        time: simTime,
        changedRows,
        colored: true,
        target: cam.target,
        dist: cam.dist,
        yaw: cam.yaw,
        pitch: cam.pitch,
        fov: cam.fov,
        composition: cam.composition
      });
    } catch (err) {
      console.warn('Render error, falling back:', err);
      activateFallbackMode('渲染降級');
      return;
    }

    updateHoverLabelPosition();

    // Check first 3 seconds average FPS
    if (!perfChecked) {
      perfFrames++;
      const elapsed = now - perfStart;
      if (elapsed >= FPS_SAMPLE_MS) {
        perfChecked = true;
        const avgFps = (perfFrames * 1000) / elapsed;
        if (avgFps < MIN_ACCEPTABLE_FPS) {
          activateFallbackMode(`${Math.round(avgFps)} FPS`);
          return;
        }
      }
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

function bindEvents() {
  setupDialogLightDismissFallback(els.dialog);

  els.dialog.addEventListener('close', () => {
    els.dialog.returnValue = '';
  });

  els.drawerCloseBtn.addEventListener('click', closeCategoryDrawer);
  els.searchInput.addEventListener('input', renderDrawerList);

  els.dockToggleBtn.addEventListener('click', () => {
    const collapsed = els.quickDock.hidden;
    els.quickDock.hidden = !collapsed;
    els.dockToggleBtn.setAttribute('aria-expanded', String(collapsed));
    els.dockToggleBtn.textContent = collapsed
      ? '▾ 收合快速導覽列 (7 大分類)'
      : '▴ 展開快速導覽列 (7 大分類)';
  });

  // Layered ESC dismissal: Dialog (native) -> Category Drawer -> Return to overview
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (els.dialog.open) return;
    if (!els.drawer.hidden || state.activeCategoryId) {
      e.preventDefault();
      closeCategoryDrawer();
    }
  });

  window.addEventListener('resize', () => {
    syncFallbackHotspotsBox();
    if (state.activeCategoryId && state.cameraCtrl) {
      const activeCat = state.categories.find(c => c.id === state.activeCategoryId);
      if (activeCat) {
        state.cameraCtrl.setGoal({
          ...activeCat.camera,
          composition: getCloseUpComposition()
        });
      }
    }
  });

  els.canvas.addEventListener('pointermove', e => {
    if (state.isFallback || !state.cameraCtrl) return;
    const pt = canvasPointFromEvent(e);
    state.cameraCtrl.setParallax(pt.normX, pt.normY, !state.activeCategoryId);

    const { category } = pickCategoryAtCanvasPoint(pt.x, pt.y);
    const hoverId = category && category.id !== state.activeCategoryId ? category.id : null;
    state.hoveredCategoryId = hoverId;
    setHighlighted(state.compositeWorld ? null : hoverId);
    els.canvas.classList.toggle('is-interactive', Boolean(category));
    updateHoverLabelPosition();
  });

  els.canvas.addEventListener('pointerleave', () => {
    state.hoveredCategoryId = null;
    setHighlighted(null);
    els.canvas.classList.remove('is-interactive');
    els.hoverLabel.hidden = true;
    state.cameraCtrl?.setParallax(0, 0, false);
  });

  els.canvas.addEventListener('click', e => {
    if (state.isFallback || !state.cameraCtrl) return;
    const pt = canvasPointFromEvent(e);
    const { category } = pickCategoryAtCanvasPoint(pt.x, pt.y);
    if (category) {
      selectCategory(category.id);
    } else if (state.activeCategoryId) {
      closeCategoryDrawer();
    }
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function init() {
  try {
    const { world, meta, categories, projects } = await loadOfficeScene();
    state.world = world;
    state.meta = meta;
    state.categories = categories;
    state.projects = projects;
    state.cameraCtrl = new CameraController(world.cam);
    state.highlights = buildObjectHighlights(world, meta, categories);

    buildQuickDock();
    buildFallbackHotspots();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    if (params.get('fallback') === '1') {
      activateFallbackMode('手動預覽');
    } else {
      await startWebGLLoop();
    }
  } catch (err) {
    console.error(err);
  } finally {
    els.loadingBanner.classList.add('is-hidden');
    setTimeout(() => {
      els.loadingBanner.hidden = true;
    }, 450);
  }
}

init();
