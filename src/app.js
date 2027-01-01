import { Director } from './director.js';
import { StageRenderer } from './stage-renderer.js';
import { STOPS } from './world-config.js';

const els = {
  pixelCanvas: document.getElementById('pixel-stage'),
  postCanvas: document.getElementById('post-stage'),
  stageShade: document.getElementById('stage-shade'),
  scrollTrack: document.getElementById('scroll-track'),
  brandHomeBtn: document.getElementById('brand-home-btn'),
  stopOverlay: document.getElementById('stop-overlay'),
  quickDock: document.getElementById('quick-dock'),
  dockToggleBtn: document.getElementById('dock-toggle-btn'),
  listView: document.getElementById('list-view'),
  listSub: document.getElementById('list-sub'),
  listSearch: document.getElementById('list-search'),
  listGroups: document.getElementById('list-groups'),
  listBackStageBtn: document.getElementById('list-back-stage-btn'),
  dialog: document.getElementById('project-dialog'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogSubmeta: document.getElementById('dialog-submeta'),
  dialogDesc: document.getElementById('dialog-description'),
  dialogPromptsSection: document.getElementById('dialog-prompts-section'),
  dialogPrompts: document.getElementById('dialog-prompts'),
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
  activePanelStopId: null,
  currentHighlightedDockId: null,
  panelElsByStopId: new Map(),
  lastRenderedShade: -1,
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

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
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

  const prompts = Array.isArray(proj.starterPrompts) ? proj.starterPrompts : [];
  els.dialogPrompts.innerHTML = '';
  els.dialogPromptsSection.hidden = prompts.length === 0;
  for (const item of prompts) {
    const card = document.createElement('div');
    card.className = 'prompt-card';

    const head = document.createElement('div');
    head.className = 'prompt-card-head';

    const title = document.createElement('h3');
    title.className = 'prompt-title';
    title.textContent = item.title || '啟動提示詞';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'pixel-btn prompt-copy-btn';
    copyBtn.textContent = '📋 複製提示詞';
    let copyTimer = null;
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(item.prompt || '');
      if (copyTimer) clearTimeout(copyTimer);
      copyBtn.textContent = ok ? '✓ 已複製' : '複製失敗';
      copyBtn.classList.toggle('is-copied', ok);
      copyTimer = setTimeout(() => {
        copyBtn.textContent = '📋 複製提示詞';
        copyBtn.classList.remove('is-copied');
      }, 1800);
    });

    head.appendChild(title);
    head.appendChild(copyBtn);

    const pre = document.createElement('pre');
    pre.className = 'prompt-code';
    pre.textContent = item.prompt || '';

    card.appendChild(head);
    card.appendChild(pre);
    els.dialogPrompts.appendChild(card);
  }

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

function buildStopPanelEl(stop) {
  const panelEl = document.createElement('section');
  panelEl.className = stop.id === 'hero'
    ? 'stop-panel is-hero is-hidden'
    : 'stop-panel is-category is-hidden';
  panelEl.dataset.stopId = stop.id;
  panelEl.style.setProperty('--stop-accent', stop.accentColor || '#e3b366');
  panelEl.style.opacity = '0';
  panelEl.style.transform = 'translate3d(0, 10px, 0)';

  if (stop.id === 'hero') {
    panelEl.innerHTML = `
      <p class="stop-eyebrow">00 · ARCANE RUINS RING</p>
      <h1 class="stop-title">InteractionOffice｜奇幻遺跡環廊</h1>
      <p class="stop-tagline">
        收錄 ${state.categories.length} 大主題遺跡區、共 ${state.projects.length} 項教學、研究與行政數位工具。往下捲動或按方向鍵沿著環狀遺跡漫步，走過 07 區後可無縫繞回起點。
      </p>
      <div class="stop-engraved-rule" aria-hidden="true"></div>
      <button type="button" class="hero-cue">
        <span>往下捲動或按 → 開始探索</span>
        <span aria-hidden="true">→</span>
      </button>
    `;
    const btn = panelEl.querySelector('.hero-cue');
    if (btn) {
      btn.addEventListener('click', () => state.director.warpToStop('admin'));
    }
    return { panelEl, scrollEl: null };
  }

  // Category stop (01..07): 2-column scrollable grid showing all items
  const cat = state.catById.get(stop.id);
  const allItems = state.projectsByCat.get(stop.id) || [];

  panelEl.innerHTML = `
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
    <div class="stop-grid-scroll">
      <div class="stop-grid"></div>
    </div>
  `;

  const scrollEl = panelEl.querySelector('.stop-grid-scroll');
  const grid = panelEl.querySelector('.stop-grid');
  for (const proj of allItems) {
    grid.appendChild(createProjectCardEl(proj));
  }

  panelEl.addEventListener(
    'wheel',
    e => {
      if (!scrollEl || scrollEl.scrollHeight <= scrollEl.clientHeight + 1) return;
      scrollEl.scrollTop += e.deltaY;
      e.preventDefault();
      e.stopPropagation();
    },
    { passive: false }
  );

  return { panelEl, scrollEl };
}

function prebuildStopPanels() {
  state.panelElsByStopId.clear();
  const mounted = [];
  for (const stop of STOPS) {
    const entry = buildStopPanelEl(stop);
    state.panelElsByStopId.set(stop.id, entry);
    mounted.push(entry.panelEl);
  }
  els.stopOverlay.replaceChildren(...mounted);
}

function renderStopPanel(stop) {
  if (!stop) {
    state.currentRenderedStopId = null;
    return;
  }
  if (state.currentRenderedStopId === stop.id) return;
  if (!state.panelElsByStopId.has(stop.id)) return;

  if (state.activePanelStopId && state.activePanelStopId !== stop.id) {
    const prev = state.panelElsByStopId.get(state.activePanelStopId);
    if (prev) {
      prev.panelEl.style.opacity = '0';
      prev.panelEl.classList.add('is-hidden');
      if (prev.scrollEl && prev.scrollEl.scrollTop !== 0) {
        prev.scrollEl.scrollTop = 0;
      }
    }
  }

  state.currentRenderedStopId = stop.id;
  state.activePanelStopId = stop.id;
  state.lastRenderedShade = -1;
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
      const promptHay = (p.starterPrompts || []).map(sp => `${sp.title} ${sp.prompt}`).join(' ');
      const hay = `${p.name} ${p.summary} ${p.description} ${p.usage} ${promptHay} ${(p.deployTags || []).join(' ')} ${cat.name}`.toLowerCase();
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

  const [catRes, projRes] = await Promise.all([
    fetch('./data/categories.json'),
    fetch('./data/projects.json')
  ]);
  if (!catRes.ok || !projRes.ok) {
    throw new Error('無法載入分類或專案資料');
  }

  state.categories = await catRes.json();
  state.projects = await projRes.json();

  if (els.listSub) {
    els.listSub.textContent = `收錄 ${state.categories.length} 大主題遺跡區、共 ${state.projects.length} 項公開教學、研究與行政工具。`;
  }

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
  prebuildStopPanels();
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
      const shade = state.director.shade;
      const activeEntry = state.activePanelStopId
        ? state.panelElsByStopId.get(state.activePanelStopId)
        : null;
      const shouldHidePanel = shade < 0.015;

      if (Math.abs(shade - state.lastRenderedShade) > 0.001) {
        state.lastRenderedShade = shade;
        els.stageShade.style.opacity = (shade * 0.68).toFixed(3);
        if (activeEntry) {
          activeEntry.panelEl.style.opacity = shade.toFixed(3);
          activeEntry.panelEl.style.transform = `translate3d(0, ${((1 - shade) * 10).toFixed(2)}px, 0)`;
        }
      }
      if (activeEntry) {
        activeEntry.panelEl.classList.toggle('is-hidden', shouldHidePanel);
        if (shouldHidePanel && activeEntry.scrollEl && activeEntry.scrollEl.scrollTop !== 0) {
          activeEntry.scrollEl.scrollTop = 0;
        }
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
