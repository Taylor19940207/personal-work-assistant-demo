/* Mobile presentation reuses the existing work actions and data model. */
(() => {
  const compact = matchMedia('(max-width: 719px), (pointer: coarse) and (max-width: 1100px)');
  const e = escapeHTML, openCases = new Set();
  let chosenView = null, viewScroll = {}, lastPresentation = null;
  const presentation = () => compact.matches ? uiState.view === 'mine' ? 'mine' : uiState.view === 'list' ? 'list' : (chosenView === 'tree' || chosenView === 'canvas' ? chosenView : null) || (innerWidth < 720 ? 'tree' : 'canvas') : null;
  const bar = document.createElement('div'); bar.className = 'm-toolbar';
  bar.innerHTML = `<button type="button" class="m-back" data-action="leave-project">${backIcon} <span></span></button><select class="m-case-select"></select><button type="button" data-action="open-command"></button><button type="button" data-doc-action="library"></button><button type="button" data-m-action="add">${ic("plus", "sm")}<span></span></button><button type="button" data-m-action="menu"></button>`;
  shell.bar.prepend(bar);
  const views = document.createElement('nav'); views.className = 'm-views'; views.innerHTML = ['mine', 'tree', 'canvas', 'list'].map(id => `<button type="button" data-m-view="${id}" aria-pressed="false"></button>`).join('');
  // The words of the bar and the four pages, in the language of now.
  function words() {
    const say = (where, key) => { where.textContent = t(key); };
    say(bar.querySelector('[data-action="open-command"]'), 'nav.search'); say(bar.querySelector('[data-doc-action]'), 'nav.docs'); say(bar.querySelector('[data-m-action="add"] span'), 'nav.add'); say(bar.querySelector('[data-m-action="menu"]'), 'mob.more');
    bar.querySelector('select').setAttribute('aria-label', t('mob.see')); views.setAttribute('aria-label', t('mob.views'));
    for (const [id, key] of [['mine', 'nav.mine'], ['tree', 'nav.cases'], ['canvas', 'nav.map'], ['list', 'nav.list']]) say(views.querySelector(`[data-m-view="${id}"]`), key);
  }
  words(); addEventListener('languagechange-app', () => { words(); sync(); });
  workspace.prepend(views);
  const controls = document.createElement('div'); controls.className = 'm-map-controls';
  controls.innerHTML = `<button type="button" data-action="fit">顯示全圖</button><details><summary>工具</summary><div><button type="button" data-action="zoom-in">${ic("plus", "sm")} 放大</button><button type="button" data-action="zoom-out">${ic("minus", "sm")} 縮小</button><button type="button" data-action="map-alerts" aria-pressed="false">只看要注意的</button><button type="button" data-m-action="help">操作說明</button></div></details>`;
  mapView.append(controls);
  const menu = document.createElement('dialog'); menu.className = 'm-menu'; menu.setAttribute('aria-labelledby', 'm-menu-title'); document.body.append(menu);
  let returnFocus = null;
  function showMenu(title, content) {
    returnFocus = document.activeElement;
    menu.innerHTML = `<header><h2 id="m-menu-title" tabindex="-1" autofocus>${title}</h2><button type="button" data-m-close>${t("common.close")}</button></header><div class="m-menu-body">${content}</div>`;
    menu.showModal(); menu.querySelector('h2').focus();
  }
  menu.addEventListener('close', () => {
    // A close event may arrive after the next sheet has already opened.
    if (!menu.open && !document.querySelector('dialog[open]') && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  });
  // Close this sheet before an existing handler opens its contextual form.
  menu.addEventListener('click', event => { if (event.target.closest('button')) menu.close(); }, true);
  const item = (title, attr, description = '') => `<button type="button" ${attr}><strong>${title}</strong>${description ? `<small>${description}</small>` : ''}</button>`;
  function sync() {
    const mobile = compact.matches, project = uiState.surface === 'project', mode = presentation();
    document.documentElement.classList.toggle('m-layout', mobile);
    appFrame.classList.toggle('m-canvas', mobile && !project && mode === 'canvas');
    appFrame.classList.toggle('m-project', mobile && project); // one level down: the way back instead of the tabs
    const back = bar.querySelector(".m-back");
    const current = project && uiState.projectTab === "board" && workspaceData[uiState.projectId]?.tasks.find(task => task.id === uiState.focusRecordId);
    if (current) {
      delete back.dataset.action;
      back.dataset.deliveryAction = "work-up";
      back.dataset.work = current.id;
      back.innerHTML = `${backIcon} <span>${t(history.state?.fromWork?.timelineOrigin ? "mob.toTimeline" : history.state?.fromWork?.listOrigin ? "mob.toList" : "mob.up")}</span>`;
      const parent = workspaceData[uiState.projectId].tasks.find(task => task.id === current.parentId);
      back.setAttribute("aria-label", history.state?.fromWork?.timelineOrigin ? t("mob.toTimeline") : history.state?.fromWork?.listOrigin ? projectRoomHeader.querySelector(".project-back")?.title || t("mob.toListItem") : parent ? t("mob.toParent", { name: parent.title }) : t("mob.toTasks"));
    } else {
      delete back.dataset.deliveryAction; delete back.dataset.work; back.removeAttribute("aria-label");
      back.dataset.action = "leave-project"; back.innerHTML = `${backIcon} <span>${t("mob.all")}</span>`;
    }
    const select = bar.querySelector('select');
    const selected = uiState.focusProjectId || '';
    const options = `<option value="">${t(selected ? 'head.showAll' : 'head.allCases')}</option>` + getPortfolioProjects().map(p => `<option value="${e(p.id)}">${e(p.name)}</option>`).join('');
    if (select.innerHTML !== options) select.innerHTML = options;
    select.value = selected;
    const add = bar.querySelector('[data-m-action="add"]');
    add.hidden = project && workspaceData[uiState.projectId]?.lifecycle === 'archived'; // read-only: nothing to add to
    views.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mView === mode)));
  }
  function paths() {
    if (!compact.matches) return;
    mobileOverview.querySelector('.d-portfolio-list > .d-help')?.remove();
    for (const section of mobileOverview.querySelectorAll('section[data-mobile-case]')) {
      const id = section.dataset.mobileCase, project = getProject(id), data = workspaceData[id];
      if (!project || !data) continue;
      const totals = deliveryModel.summary(data);
      const details = document.createElement('details'); details.className = 'm-case'; details.dataset.mobileCase = id;
      details.open = openCases.has(id);
      // The same words as the desktop list and the map, late first; the days stand at the right edge, so cases compare at a glance.
      const marks = deliveryModel.caseMarks(project), { big, tier, note } = deliveryModel.deliveryOf(project), state = deliveryModel.caseState(project, marks);
      details.innerHTML = `<summary><span class="m-case-fold">${ic('go')}</span><strong>${e(project.name)}</strong><span class="d-case-days" data-tier="${tier}"><span>${big}</span><small>${e(note)}</small></span>${marks.length ? `<span class="d-case-marks">${deliveryModel.caseMarksHTML(marks)}</span>` : ""}<small class="m-case-quiet">${state ? `<span class="d-case-state">${e(state)}</span> ` : ""}${totals.direct.length ? deliveryModel.requiredTag(data) : ""}</small></summary><div class="m-case-works d-case-works"></div>`;
      const body = details.querySelector('.m-case-works');
      const link = section.querySelector('.d-project-link');
      if (link) { link.innerHTML = `<span>${t('case.open')}</span>${ic('go', 'sm')}`; body.append(link); }
      for (const child of [...section.querySelectorAll('.d-case-works > .d-tree-item')]) body.append(child);
      if (!body.querySelector('.d-tree-item')) body.append(...section.querySelectorAll('.d-case-works > .empty'));
      if (data.goal.title && data.goal.title !== project.name) body.insertAdjacentHTML('afterbegin', `<p class="d-help">${tx('case.goalIs', { name: data.goal.title })}</p>`);
      details.addEventListener('toggle', () => { if (details.open) openCases.add(id); else openCases.delete(id); });
      section.replaceWith(details);
    }
  }
  function compactRoom() {
    if (!compact.matches || uiState.surface !== 'project') return;
    const header = projectRoomHeader, copy = header.querySelector('.project-heading-copy');
    if (projectRoom.classList.contains("reading-work") || !copy || header.querySelector('.m-project-info')) return;
    const details = document.createElement('details'); details.className = 'm-project-info';
    // The line itself has the figures of the desktop heading (late first, then how long is left); opened, it has the rest: 交付目標, 調整期限, 管理案件.
    const status = header.querySelector('.project-heading-status'), figures = status?.querySelectorAll('.figure') || [], inline = figure => figure ? figure.outerHTML.replace(/<(\/?)p/g, '<$1span').replace('class="figure', `class="figure${figure.closest('.project-deadline-control') ? ' m-days' : ''}`) : '';
    const { done, total } = deliveryModel.progress(workspaceData[uiState.projectId]), days = status?.querySelector('.project-deadline-control .figure strong');
    if (days) days.innerHTML = deliveryModel.deliveryOf(getProject(uiState.projectId)).figure; // no date under it here, so it says of what
    details.innerHTML = `<summary><span class="m-figures">${[...figures].map(inline).join('')}</span><small>${total ? t('case.infoLine', { done, total }) : ''}</small><span class="m-more-facts">${t('case.info')}${ic('down', 'sm')}</span></summary><div class="m-project-facts"></div>`;
    const facts = details.querySelector('div');
    if (status) { figures.forEach(el => el.remove()); facts.append(status); }
    const tools = copy.querySelector('.w-project-tools'); if (tools) facts.append(tools);
    header.append(details);
    sync();
  }
  const renderPaths = renderMobileOverview;
  renderMobileOverview = function(...args) { const result = renderPaths(...args); paths(); return result; };
  // The tab strip is wider than the phone: say so with a fade on the side that has more, and keep the current tab in sight.
  function tabsHint() {
    const tabs = projectTabs;
    if (!compact.matches) { tabs.classList.remove('has-more', 'has-less'); return; }
    const active = tabs.querySelector('.project-tab.is-active');
    if (active && tabs.clientWidth) {
      const a = active.getBoundingClientRect(), t = tabs.getBoundingClientRect();
      if (a.left < t.left) tabs.scrollLeft -= t.left - a.left + 12;
      else if (a.right > t.right) tabs.scrollLeft += a.right - t.right + 12;
    }
    const max = tabs.scrollWidth - tabs.clientWidth;
    tabs.classList.toggle('has-more', max > 4 && tabs.scrollLeft < max - 4);
    tabs.classList.toggle('has-less', tabs.scrollLeft > 4);
  }
  projectTabs.addEventListener('scroll', () => tabsHint(), { passive: true });
  addEventListener('resize', () => tabsHint());
  const renderRoom = renderProjectRoom;
  renderProjectRoom = function(...args) { const result = renderRoom(...args); compactRoom(); sync(); tabsHint(); requestAnimationFrame(tabsHint); return result; };
  window.mobileWorkspace = { presentation, sync };
  bar.querySelector('select').addEventListener('change', event => {
    const id = event.target.value;
    if (id) openCases.add(id);
    setCaseFilter(id);
  });
  document.addEventListener('click', event => {
    const viewButton = event.target.closest('[data-m-view]');
    if (viewButton) {
      viewScroll[presentation()] = window.scrollY;
      chosenView = viewButton.dataset.mView;
      setView(['mine', 'list'].includes(chosenView) ? chosenView : 'map');
      requestAnimationFrame(() => window.scrollTo({ top: chosenView === 'canvas' ? 0 : viewScroll[chosenView] || 0, behavior: 'instant' }));
      return;
    }
    const action = event.target.closest('[data-m-action]')?.dataset.mAction;
    if (action === 'menu') showMenu(t('mob.tools'),
      item(t('nav.settings'), 'data-workspace-action="settings"', t('mob.settingsText')) +
      item(t('head.manage'), 'data-workspace-action="manager"', t('mob.manageText')) +
      item(t('mob.help'), 'data-m-action="help"') + '<a class="d-action" href="./glossary.html" target="_blank" rel="noopener">' + t('nav.glossary') + ' ' + ic("out", "sm") + '</a>');
    if (action === 'help') {
      controls.querySelector('details').open = false;
      showMenu('操作說明', '<p>展開案件可查看任務狀態，點任務名稱開啟任務。</p><p>拓樸圖可單指拖曳、雙指縮放。點名稱先看摘要，再開啟任務或選「更多」（' + ic("more") + '）；點數字展開子任務。</p><p class="map-legend"><span data-tier="urgent"><i class="map-glyph"></i>緊急：逾期、問題</span> <span data-tier="attention"><i class="map-glyph"></i>要處理：今天、核對、補件</span> <span data-tier="waiting"><i class="map-glyph"></i>等對方</span> <span data-tier="normal"><i class="map-glyph"></i>正常</span></p><p>「顯示全圖」會將全部案件縮放至畫面內。</p><p>時間軸依日期顯示各案件的進度。</p>');
    }
    if (action === 'add') {
      showMenu(t('nav.add'), deliveryModel.addMenuItems().map(entry => item(entry.label, entry.attrs, entry.hint)).join(''));
    }
    if (action === 'issue') openCaptureDialog('issue');
    if (action === 'work') openCaptureDialog('task');
    if (action === 'progress') openCaptureDialog('note');
  });
  // Native modal dialogs make the background inert, but do not lock page scrolling.
  // Keep the page at its exact position throughout nested/successive dialogs.
  let lockedScroll = null, stickyPositions = [];
  const root = document.documentElement;
  function lockPage() {
    if (!compact.matches || lockedScroll) return;
    lockedScroll = { x: scrollX, y: scrollY };
    stickyPositions = [...document.querySelectorAll('.m-views, .project-tabs')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).position === 'sticky')
      .map(el => ({ el, top: el.getBoundingClientRect().top, translate: el.style.translate }));
    root.style.setProperty('--m-page-top', `${-lockedScroll.y}px`);
    root.classList.add('m-modal-open');
    stickyPositions.forEach(({ el, top }) => { el.style.translate = `0 ${top - el.getBoundingClientRect().top}px`; });
  }
  function syncModalLock() {
    if (compact.matches && document.querySelector('dialog[open]')) return lockPage();
    if (!lockedScroll) return;
    const position = lockedScroll; lockedScroll = null;
    root.classList.remove('m-modal-open'); root.style.removeProperty('--m-page-top');
    stickyPositions.forEach(({ el, translate }) => { el.style.translate = translate; }); stickyPositions = [];
    window.scrollTo({ left: position.x, top: position.y, behavior: 'instant' });
  }
  const nativeShowModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function(...args) {
    lockPage();
    try { return nativeShowModal.apply(this, args); }
    finally { syncModalLock(); }
  };
  new MutationObserver(syncModalLock).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'], childList: true });
  // Also contain gestures on older mobile browsers without overscroll containment.
  let touchY = null;
  document.addEventListener('touchstart', event => { touchY = event.touches.length === 1 ? event.touches[0].clientY : null; }, { passive: true });
  document.addEventListener('touchmove', event => {
    if (!lockedScroll || touchY === null || event.touches.length !== 1) return;
    const y = event.touches[0].clientY, delta = touchY - y; touchY = y;
    const dialog = event.target.closest?.('dialog[open]');
    if (dialog) {
      for (let el = event.target; el && dialog.contains(el); el = el.parentElement) {
        const style = getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1 &&
          ((delta > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) || (delta < 0 && el.scrollTop > 0))) return;
      }
    }
    if (event.cancelable) event.preventDefault();
  }, { passive: false });
  compact.addEventListener('change', syncModalLock);
  function visualSize() {
    const viewport = window.visualViewport;
    document.documentElement.style.setProperty('--m-visible-height', `${viewport?.height || innerHeight}px`);
    document.documentElement.style.setProperty('--m-visible-top', `${viewport?.offsetTop || 0}px`);
  }
  window.visualViewport?.addEventListener('resize', visualSize);
  window.visualViewport?.addEventListener('scroll', visualSize);
  window.addEventListener('resize', () => {
    visualSize(); sync();
    if (uiState.surface === 'project') {
      // Re-render only at the compact/desktop boundary, not on keyboard resize.
      if (lastPresentation !== compact.matches) renderProjectRoom();
    }
    lastPresentation = compact.matches;
  });
  compact.addEventListener('change', () => { sync(); if (uiState.surface === 'project') renderProjectRoom(); });
  visualSize(); sync(); lastPresentation = compact.matches;
})();
