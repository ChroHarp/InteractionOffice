import { Director } from './director.js';
import { StageRenderer } from './stage-renderer.js';
import { STOPS } from './world-config.js';

const els = {
  pixelCanvas: document.getElementById('pixel-stage'),
  postCanvas: document.getElementById('post-stage'),
  scrollTrack: document.getElementById('scroll-track'),
  brandHomeBtn: document.getElementById('brand-home-btn'),
  stopPanel: document.getElementById('stop-panel'),
  quickDock: document.getElementById('quick-dock'),
  dockToggleBtn: document.getElementById('dock-toggle-btn'),
  listView: document.getElementById('list-view'),
  listSearch: document.getElementById('list-search'),
  listGroups: document.getElementById('list-groups'),
  listBackStageBtn: document.getElementById('list-back-stage-btn'),
  dialog: document.getElementById('project-dialog'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogSubmeta: document.getElementById('dialog-submeta'),
  dialogDesc: document.getElementById('dialog-description'),
  dialogUsage: document.getElementById('dialog-usage'),
  dialogLocalNotice: document.getElementById('dialog-local-notice'),
  dialogLinks: document.getElementById('dialog-links')
};

const state = {
  categories: [],
  projects: [],
  catById: new Map(),
  projectsByCat: new Map(),
  currentRenderedStopId: null,
  currentHighlightedDockId: null,
  isListView: false,
  renderer: null,
  director: null
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

function createProjectCardEl(proj) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'project-card';

  const statusClass = proj.status === '完成' ? 'is-done' : 'is-wip';
  const tags = (proj.deployTags || [])
    .slice(0, 3)
    .map(t => `<span class="deploy-tag">${escapeHtml(t)}</span>`)
    .join('');

  btn.innerHTML = `
    <div class="card-head">
      <h3 class="card-title">${escapeHtml(proj.icon || '📦')} ${escapeHtml(proj.name)}</h3>
      <span class="status-badge ${statusClass}">${escapeHtml(proj.status)}</span>
    </div>
    <p class="card-summary">${escapeHtml(proj.summary)}</p>
    ${tags ? `<div class="tag-row">${tags}</div>` : ''}
  `;
  btn.addEventListener('click', () => openProjectModal(proj));
  return btn;
}

function renderStopPanel(stop) {
  const panel = els.stopPanel;
  if (!stop) {
    state.currentRenderedStopId = null;
    return;
  }

  state.currentRenderedStopId = stop.id;
  panel.style.setProperty('--stop-accent', stop.accentColor || '#e3b366');
  panel.className = 'stop-panel';

  if (stop.id === 'hero') {
    panel.classList.add('is-hero');
    panel.innerHTML = `
      <p class="stop-eyebrow">00 · ARCANE RUINS RING</p>
      <h1 class="stop-title">InteractionOffice｜奇幻遺跡環廊</h1>
      <p class="stop-tagline">
        收錄 7 大主題遺跡區、共 42 項教學、研究與行政數位工具。往下捲動或按方向鍵沿著環狀遺跡漫步，走過 07 區後可無縫繞回起點。
      </p>
      <div class="stop-engraved-rule" aria-hidden="true"></div>
      <button id="hero-start-btn" type="button" class="hero-cue">
        <span>往下捲動或按 → 開始探索</span>
        <span aria-hidden="true">→</span>
      </button>
    `;
    const btn = panel.querySelector('#hero-start-btn');
    if (btn) {
      btn.addEventListener('click', () => state.director.warpToStop('admin'));
    }
    return;
  }

  // Category stop (01..07): 2-column scrollable grid showing all items
  panel.classList.add('is-category');
  const cat = state.catById.get(stop.id);
  const allItems = state.projectsByCat.get(stop.id) || [];

  panel.innerHTML = `
    <div class="stop-head-row">
      <div>
        <p class="stop-eyebrow">
          <span>${escapeHtml(stop.index)}</span>
          <span>·</span>
          <span>${escapeHtml(stop.sceneLabel || stop.name)}</span>
          <span>·</span>
          <span>${allItems.length} 項工具</span>
        </p>
        <h2 class="stop-title">${escapeHtml(cat ? `${cat.icon} ${cat.name}` : stop.name)}</h2>
        <p class="stop-tagline">${escapeHtml(cat ? cat.tagline : stop.tagline)}</p>
      </div>
      ${
        allItems.length > 4
          ? '<span class="scroll-cue">❖ 移入滾輪捲動</span>'
          : ''
      }
    </div>
    <div class="stop-engraved-rule" aria-hidden="true"></div>
    <div class="stop-grid-scroll" id="stop-grid-scroll">
      <div class="stop-grid" id="stop-grid"></div>
    </div>
  `;

  const grid = panel.querySelector('#stop-grid');
  for (const proj of allItems) {
    grid.appendChild(createProjectCardEl(proj));
  }
}

function setupPanelHoverWheel() {
  els.stopPanel.addEventListener(
    'wheel',
    e => {
      const scrollEl = els.stopPanel.querySelector('#stop-grid-scroll');
      if (!scrollEl) return;
      if (scrollEl.scrollHeight <= scrollEl.clientHeight + 1) return;
      scrollEl.scrollTop += e.deltaY;
      e.preventDefault();
      e.stopPropagation();
    },
    { passive: false }
  );
}

function buildQuickDock() {
  els.quickDock.innerHTML = '';

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = 'dock-item';
  homeBtn.dataset.stopId = 'hero';
  homeBtn.innerHTML = `<span class="dock-num">00</span><span>星火石門</span>`;
  homeBtn.addEventListener('click', () => {
    if (state.isListView) setListView(false);
    state.director.warpToStop('hero');
  });
  els.quickDock.appendChild(homeBtn);

  for (const stop of STOPS) {
    if (stop.kind !== 'category') continue;
    const cat = state.catById.get(stop.id);
    if (!cat) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-item';
    btn.dataset.stopId = stop.id;
    btn.innerHTML = `<span class="dock-num">${stop.index}</span><span>${escapeHtml(cat.name)}</span>`;
    btn.addEventListener('click', () => {
      if (state.isListView) {
        setListView(false);
      }
      state.director.warpToStop(stop.id);
    });
    els.quickDock.appendChild(btn);
  }

  const divider = document.createElement('span');
  divider.className = 'dock-divider';
  divider.setAttribute('aria-hidden', 'true');
  els.quickDock.appendChild(divider);

  const modeBtn = document.createElement('button');
  modeBtn.id = 'mode-toggle-btn';
  modeBtn.type = 'button';
  modeBtn.className = 'dock-item dock-mode-btn';
  modeBtn.textContent = '📋 列表檢視';
  modeBtn.addEventListener('click', () => setListView(!state.isListView));
  els.quickDock.appendChild(modeBtn);
}

function updateActiveDock(stopId) {
  if (state.currentHighlightedDockId === stopId) return;
  state.currentHighlightedDockId = stopId;
  els.quickDock.querySelectorAll('.dock-item[data-stop-id]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.stopId === stopId);
  });
}

function renderListView() {
  const q = (els.listSearch.value || '').trim().toLowerCase();
  els.listGroups.innerHTML = '';
  let totalShown = 0;

  for (const stop of STOPS) {
    if (stop.kind !== 'category') continue;
    const cat = state.catById.get(stop.id);
    if (!cat) continue;
    const items = (state.projectsByCat.get(stop.id) || []).filter(p => {
      if (!q) return true;
      const hay = `${p.name} ${p.summary} ${p.description} ${(p.deployTags || []).join(' ')} ${cat.name}`.toLowerCase();
      return hay.includes(q);
    });
    if (items.length === 0) continue;
    totalShown += items.length;

    const section = document.createElement('section');
    section.className = 'list-group';
    section.innerHTML = `
      <div class="list-group-head">
        <h2 class="list-group-title">${escapeHtml(stop.index)} · ${escapeHtml(cat.icon)} ${escapeHtml(cat.name)}</h2>
        <span class="list-group-meta">${items.length} 項 · ${escapeHtml(cat.tagline)}</span>
      </div>
      <div class="list-grid"></div>
    `;
    const grid = section.querySelector('.list-grid');
    for (const proj of items) {
      grid.appendChild(createProjectCardEl(proj));
    }
    els.listGroups.appendChild(section);
  }

  if (totalShown === 0) {
    els.listGroups.innerHTML = '<div class="empty-state">找不到符合關鍵字的館藏專案，請換個關鍵字試試。</div>';
  }
}

function setListView(active) {
  state.isListView = active;
  document.body.classList.toggle('is-list-view', active);
  els.listView.hidden = !active;

  const modeBtn = document.getElementById('mode-toggle-btn');
  if (modeBtn) {
    modeBtn.textContent = active ? '✦ 舞台檢視' : '📋 列表檢視';
  }

  if (active) {
    state.director.setEnabled(false);
    renderListView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else {
    state.director.setEnabled(true);
    state.renderer.resize();
    state.director.setVirtualWidth(state.renderer.virtualW);
    state.director.syncScrollTrack();
    state.director.resetScrollBuffer();
    if (document.activeElement && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }
}

async function init() {
  setupDialogLightDismissFallback(els.dialog);
  setupPanelHoverWheel();

  const [catRes, projRes] = await Promise.all([
    fetch('./data/categories.json'),
    fetch('./data/projects.json')
  ]);
  if (!catRes.ok || !projRes.ok) {
    throw new Error('無法載入分類或專案資料');
  }

  state.categories = await catRes.json();
  state.projects = await projRes.json();

  for (const cat of state.categories) {
    state.catById.set(cat.id, cat);
    state.projectsByCat.set(cat.id, []);
  }
  for (const proj of state.projects) {
    const list = state.projectsByCat.get(proj.categoryId);
    if (list) list.push(proj);
  }

  state.renderer = new StageRenderer(els.pixelCanvas, els.postCanvas);
  state.director = new Director({
    scrollTrack: els.scrollTrack,
    dialogEl: els.dialog,
    onStopChange: stop => {
      renderStopPanel(stop);
    }
  });
  state.director.setVirtualWidth(state.renderer.virtualW);

  buildQuickDock();
  renderStopPanel(STOPS[0]);
  updateActiveDock(STOPS[0].id);

  els.brandHomeBtn.addEventListener('click', () => {
    if (state.isListView) setListView(false);
    state.director.warpToStop('hero');
  });

  els.dockToggleBtn.addEventListener('click', () => {
    const collapsed = !els.quickDock.hidden;
    els.quickDock.hidden = collapsed;
    els.dockToggleBtn.setAttribute('aria-expanded', String(!collapsed));
    els.dockToggleBtn.textContent = collapsed ? '▴ 展開導覽列' : '▾ 收合導覽列';
  });

  els.listSearch.addEventListener('input', renderListView);
  els.listBackStageBtn.addEventListener('click', () => setListView(false));

  window.addEventListener('resize', () => {
    if (!state.isListView) {
      state.renderer.resize();
      state.director.setVirtualWidth(state.renderer.virtualW);
      state.director.syncScrollTrack();
    }
  });

  let lastTime = performance.now();
  function frame(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    if (!state.isListView) {
      state.director.update(dt);
      document.documentElement.style.setProperty('--shade', state.director.shade.toFixed(3));
      const shouldHidePanel = !state.director.activeStopId || state.director.shade < 0.03;
      if (els.stopPanel.hidden !== shouldHidePanel) {
        els.stopPanel.hidden = shouldHidePanel;
      }
      if (state.director.nearestStop) {
        updateActiveDock(state.director.nearestStop.id);
      }
      state.renderer.render(state.director, dt, now / 1000);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

init().catch(err => {
  console.error('InteractionOffice 初始化失敗:', err);
});
