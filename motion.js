/* 動態：什麼時候動、由誰觸發。只管看起來的樣子，不延後任何動作，不擋任何一次按。時長與曲線在 tokens.css，為什麼在 design/v4/motion-spec.md。
   三條規則寫在這裡，其他檔案不用再想：
   1. 鍵盤觸發的不動（byKey）；減少動態時只留透明度與顏色（calm）；不在前景時不動。
   2. 第二個動作來了，正在動的立刻到底。手指或滑鼠按下的那一刻先「停住」，放開才到底：正在移動的東西不會從按著的地方跑掉，按下與放開落在同一顆上。
   3. 畫面是整塊換掉的（innerHTML），所以先量、再畫、再從舊的樣子走到新的樣子；以任務的代號認人。 */
(() => {
  const root = document.documentElement, reduce = matchMedia("(prefers-reduced-motion: reduce)"), coarse = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)");
  const style = getComputedStyle(root), kept = {};
  const token = name => kept[name] ??= style.getPropertyValue("--" + name).trim();
  const ms = role => { const text = token("m-" + role); return parseFloat(text) * (/\ds$/.test(text) && !/ms$/.test(text) ? 1000 : 1) || 0; };
  const curve = name => token("e-" + name) || "ease-out";
  const calm = () => reduce.matches;

  // ---- 誰觸發的。按一下鍵盤之後，到下一次用手指或滑鼠以前，都算鍵盤
  let key = false, pointerAt = -1e9;
  const byKey = () => key;
  const quiet = () => key || document.hidden;
  const acted = () => !quiet() && performance.now() - pointerAt < 1500; // 人剛剛按的，不是別的分頁存檔、換日、改視窗大小
  const live = new Map(); // 正在動的：動畫 → { moves, done }
  function end(animation) { const item = live.get(animation); if (!item) return; live.delete(animation); item.done?.(); }
  function settle(list = [...live.keys()]) { for (const animation of list) if (live.has(animation)) { try { animation.finish(); } catch { animation.cancel(); } end(animation); } }
  let holding = 0;
  function hold() { // 會移動的停在原地，其餘到底
    for (const [animation, item] of [...live]) if (item.moves) animation.pause(); else { animation.finish(); end(animation); }
    clearTimeout(holding); if (live.size) holding = setTimeout(() => settle(), 500); // 按著不放，不等
  }
  const on = (type, run) => addEventListener(type, event => { if (event.isTrusted) run(event); }, { capture: true, passive: true });
  on("keydown", event => { if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return; settle(); if (!key) { key = true; root.classList.add("by-key"); } });
  on("pointerdown", () => { pointerAt = performance.now(); if (key) { key = false; root.classList.remove("by-key"); } if (live.size) hold(); });
  on("click", () => { if (live.size) settle(); }); // 在每一個處理它的人之前：他們量到的是最後的位置
  for (const type of ["pointerup", "pointercancel"]) on(type, () => { const old = [...live.keys()]; if (old.length) setTimeout(() => settle(old)); }); // 沒有變成一次點按的；放開那一下才開始的（卡片放下）不算在內
  on("wheel", () => { for (const [animation, item] of [...live]) if (item.moves) { animation.finish(); end(animation); } });

  // ---- 一段動畫。moves：會讓東西離開它最後的位置
  function run(element, frames, { time, ease = curve("out"), delay = 0, moves = false, pseudoElement, done, fill = "backwards" }) {
    if (quiet() || moves && calm() || !element?.animate || !time) { done?.(); return null; }
    const animation = element.animate(frames, { duration: time, easing: ease, delay, fill, ...(pseudoElement ? { pseudoElement } : {}) });
    live.set(animation, { moves, done });
    animation.onfinish = animation.oncancel = () => end(animation);
    return animation;
  }
  const fade = (element, time = ms("swap"), from = .35, more = {}) => run(element, [{ opacity: from }, { opacity: 1 }], { time, ease: "ease-out", ...more });
  const visible = element => Boolean(element?.isConnected && element.getClientRects().length);
  const onScreen = element => { const box = element.getBoundingClientRect(); return box.width > 0 && box.bottom > 0 && box.top < innerHeight; };

  // ---- 換頁。深一層：從右邊進來；退一層：從左邊回來；同一層互換（側欄、分頁）：只淡入
  function where() {
    if (uiState.surface !== "project") return { deep: 0, page: "view:" + (window.mobileWorkspace?.presentation() || uiState.view), view: uiState.view };
    const tasks = workspaceData[uiState.projectId]?.tasks || [], task = uiState.projectTab === "board" && tasks.find(item => item.id === uiState.focusRecordId);
    let deep = 1; for (let at = task, i = 0; at && i < 20; at = tasks.find(item => item.id === at.parentId), i++) deep++;
    return { deep, page: `case:${uiState.projectId}/${task ? task.id : uiState.projectTab}`, room: uiState.projectId, view: task ? "task" : "case-" + uiState.projectTab };
  }
  const regions = () => [projectRoom, mapView, listView, mobileOverview, document.querySelector(".docs-library.is-page")].filter(visible);
  let at = null;
  function arrive() {
    if (appFrame.classList.contains("is-booting")) return; // 第一張由 begin() 開場
    const was = at, now = where(); if (was && was.page === now.page) return;
    at = now; settle();
    const drill = was && now.deep !== was.deep ? Math.sign(now.deep - was.deep) : 0;
    const flows = lineNames[now.view] && !seen().has(now.view); // 線要開場的那一次：外框不動，線自己就是動態
    for (const region of regions()) {
      if (flows) fade(region, 110);
      else if (drill) {
        fade(region, ms(drill > 0 ? "drill" : "back") * .6);
        run(region, [{ translate: `${drill * parseFloat(token("m-far"))}px 0` }, { translate: "0 0" }], { time: ms(drill > 0 ? "drill" : "back"), moves: true });
      } else fade(region === projectRoom && was?.room === now.room && was.deep === now.deep && was.deep === 1 ? projectRoomContent : region);
    }
    open(now, drill);
  }

  // ---- 開場：每一種畫面，這次使用只播一次。列依序進來（最多八個先後）；線由 flow.js 畫（LINES）
  const openedKey = "personal-assistant-opened";
  const seen = () => { try { return new Set(JSON.parse(sessionStorage.getItem(openedKey)) || []); } catch { return new Set(); } };
  const rows = ".d-home-row:not(.d-home-sub), .tr, .kd, .docs-row, .fw, .d-next-row, .d-case-head, .m-case > summary", lineNames = { mine: "home", map: "map", list: "timeline", "case-timeline": "case-timeline", task: "task" };
  function open(now, drill = 0) {
    if (document.hidden) return; // 開在背景：還沒有人看到，下一次再說
    const done = seen(); if (done.has(now.view)) return; // 用鍵盤來的也算看過：下一次不補播
    done.add(now.view); try { sessionStorage.setItem(openedKey, JSON.stringify([...done])); } catch { /* 存不了就這一頁記得 */ }
    if (quiet()) return;
    const region = regions()[0]; if (!region) return;
    const columns = [];
    [...region.querySelectorAll(rows)].filter(onScreen).forEach(row => { // 每一欄各自從頭數，左右一起開始。第九列起跟第八列一起淡入：不管它的話，底下先站好了，上面還是空的
      const left = row.getBoundingClientRect().left, column = columns.find(one => Math.abs(one.left - left) < 160) || columns[columns.push({ left, n: 0 }) - 1], i = column.n++;
      fade(row, ms("rise") * .7, 0, { delay: Math.min(i, 7) * ms("step") });
      if (!drill && i < 8) run(row, [{ translate: "0 10px" }, { translate: "0 0" }], { time: ms("rise"), delay: i * ms("step"), moves: true }); // 往裡走的時候整頁已經在橫移，不再加第二個方向
    });
    const line = lineNames[now.view]; if (line && !calm()) requestAnimationFrame(() => { if (at === now && !quiet()) window.flowLines?.open(line, region); });
  }
  function begin() { at = where(); open(at); } // start.js：第一張畫好了

  // ---- 展開、收合：讓出來的高度與內容用同一條曲線，所以底下的一起走，不會有一格是疊著的。
  // 手機上底下的東西不可以在手指下跑（mobile.css 的同一條規則）：位置立刻到，只有新出現的淡入。
  const still = () => quiet() || calm() || coarse.matches;
  const seenPart = (element, height) => Math.min(height, Math.max(0, innerHeight - element.getBoundingClientRect().top / 1)); // 只走看得到的那一段，長清單才不會一閃就過
  const calmDown = element => settle([...live.keys()].filter(animation => animation.effect?.target === element)); // 同一塊還在走就先到底，它暫時改的樣式才會還回去
  function grow(element, { from = 0, frame } = {}) {
    calmDown(element);
    if (!visible(element)) return;
    fade(element, ms("fold"), 0);
    if (still()) return;
    const height = element.offsetHeight, to = seenPart(element, height); if (Math.abs(to - from) < 1) return;
    const before = element.style.overflow; element.style.overflow = "clip";
    run(element, [{ height: from + "px" }, { height: to + "px" }], { time: ms("fold"), moves: true, done: () => { element.style.overflow = before; frame?.(); } });
    each(frame);
  }
  // 收起來的東西已經不在頁面上了，留下的是影子：按不到、讀不到、沒有代號，走完就拿掉。
  function shade(element) {
    for (const node of [element, ...element.querySelectorAll("*")]) for (const { name, value } of [...node.attributes]) if (["id", "for", "name", "href"].includes(name) || name === "role" && value !== "separator" || name.startsWith("data-") || name.startsWith("aria-") && node !== element) node.removeAttribute(name);
    element.inert = true; return element;
  }
  function shrink(nodes, put, { frame } = {}) {
    if (still() || !nodes.length) return;
    const ghost = document.createElement("div"); ghost.inert = true; ghost.setAttribute("aria-hidden", "true"); ghost.className = "m-ghost"; ghost.style.overflow = "clip"; ghost.append(...nodes);
    shade(ghost);
    put(ghost); const height = seenPart(ghost, ghost.offsetHeight); if (!height) return ghost.remove();
    run(ghost, [{ height: height + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { time: ms("fold-out"), moves: true, done: () => { ghost.remove(); frame?.(); } });
    each(frame);
  }
  // 量著畫的線跟著走，直到高度到位
  function each(frame) { if (!frame) return; const mine = [...live.keys()].at(-1), step = () => { if (!live.has(mine)) return; frame(); requestAnimationFrame(step); }; requestAnimationFrame(step); }

  // 一份任務清單重畫前後：多出來的一串長出來，不見的一串收掉，其餘的不碰。
  const item = ".d-tree-item", idOf = element => element.firstElementChild?.dataset.workRow;
  function captureRows(surface) {
    if (quiet() || !visible(surface)) return null;
    const list = [...surface.querySelectorAll(item)]; if (list.length > 400) return null;
    return { top: surface.scrollTop, list: list.map(element => ({ id: idOf(element), element, next: element.nextElementSibling, up: element.parentElement.closest(item), open: visible(element) })) };
  }
  function settleRows(surface, before) {
    if (!surface || !visible(surface)) return;
    if (!before) return;
    const now = new Map([...surface.querySelectorAll(item)].map(element => [idOf(element), element])), was = new Map(before.list.map(entry => [entry.id, entry]));
    if (now.size && ![...now.keys()].some(id => was.has(id))) return; // 換了一份清單
    const runs = (list, element, link) => { const all = []; for (const entry of list) { const last = all.at(-1); if (last && link(last.at(-1), entry)) last.push(entry); else all.push([entry]); } return all; };
    const added = [...now].filter(([id, element]) => !was.has(id) && !(element.parentElement.closest(item) && !was.has(idOf(element.parentElement.closest(item))))).map(([, element]) => element).filter(visible);
    if (still()) { for (const element of added) fade(element, ms("fold"), 0); return; } // 手機、減少動態：位置立刻到，新的淡入
    for (const group of runs(added, null, (a, b) => a.nextElementSibling === b)) reveal(group);
    const gone = before.list.filter(entry => entry.open && !now.has(entry.id) && !(entry.up && !now.has(idOf(entry.up))));
    for (const group of runs(gone, null, (a, b) => a.next === b.element)) {
      const first = group[0], older = before.list.slice(0, before.list.indexOf(first)).reverse().find(entry => entry.up === first.up && now.has(entry.id)), up = first.up && now.get(idOf(first.up)), next = before.list.find(entry => entry.element === group.at(-1).next);
      const put = older ? ghost => now.get(older.id).after(ghost) : up ? ghost => up.firstElementChild.after(ghost) : next && now.has(next.id) ? ghost => now.get(next.id).before(ghost) : null;
      if (put) shrink(group.map(entry => entry.element), put);
    }
  }
  // 一串列從上往下露出來。不包一層（焦點會掉），所以最後一列的下緣先往上收、每一列照同一條曲線露到自己的位置。
  function reveal(group) {
    const heights = group.map(element => element.offsetHeight), all = heights.reduce((a, b) => a + b, 0), last = group.at(-1); if (!all) return;
    const time = ms("fold"); let y = 0;
    group.forEach((element, i) => {
      const from = y / all, to = (y + heights[i]) / all; y += heights[i];
      run(element, [{ clipPath: "inset(0 0 100% 0)", opacity: 0, offset: 0 }, ...(from ? [{ clipPath: "inset(0 0 100% 0)", opacity: 0, offset: from }] : []), { clipPath: "inset(0 0 0% 0)", opacity: 1, offset: to }, ...(to < 1 ? [{ clipPath: "inset(0 0 0% 0)", opacity: 1, offset: 1 }] : [])], { time, moves: true });
    });
    run(last, [{ marginBottom: -all + "px" }, { marginBottom: "0px" }], { time, moves: true });
  }
  // 案件列表的一塊：內容收在裡面，用 class 藏。收的時候先留著，走完才藏
  function fold(element, closing) {
    calmDown(element);
    if (!closing) return grow(element);
    if (still()) return;
    const shown = getComputedStyle(element).display; element.style.setProperty("display", shown === "none" ? "block" : shown, "important"); element.style.overflow = "clip";
    const height = seenPart(element, element.offsetHeight);
    run(element, [{ height: height + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { time: ms("fold-out"), moves: true, done: () => { element.style.removeProperty("display"); element.style.overflow = ""; } });
  }

  // ---- 換位置的卡（任務板）：從舊的位置走到新的
  const cardID = card => card.dataset.taskId;
  function captureCards(surface) {
    if (quiet() || calm()) return null;
    const cards = [...surface.querySelectorAll(".d-board-card")], all = new Map(cards.map(card => [cardID(card), card.getBoundingClientRect()]));
    const put = surface.querySelector(".kd.put"), gone = surface.querySelector(".d-board-card.gone"); if (put && gone) all.set(cardID(gone), put.getBoundingClientRect()); // 表單開著時，它看起來在虛線框那裡
    return all;
  }
  function settleCards(surface, before, frame) {
    if (!before) return; const scale = appLayoutScale(); let any = false;
    for (const card of surface.querySelectorAll(".d-board-card")) {
      const old = before.get(cardID(card)), box = card.getBoundingClientRect();
      if (!old) { if (onScreen(card)) fade(card, ms("fold"), 0); continue; }
      const x = (old.left - box.left) / scale, y = (old.top - box.top) / scale;
      if (Math.abs(x) + Math.abs(y) > 1 && (onScreen(card) || old.bottom > 0 && old.top < innerHeight)) run(card, [{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { time: ms("move"), ease: curve("move"), moves: true }) && (any = true);
    }
    if (any) each(frame);
  }

  // ---- 勾選：勾畫出來，那一列退成完成的樣子。列的位置、高度都不變（delivery.js 的 holdHeights）
  const boxes = id => [...document.querySelectorAll(`input[data-delivery-check="${CSS.escape(id)}"]`)].filter(box => box.checkVisibility?.() ?? visible(box));
  const nameOf = box => box.closest(".tr, .d-home-sub")?.querySelector(".nm, strong");
  const look = box => { const own = getComputedStyle(box), name = nameOf(box); return { edge: own.borderTopColor, face: own.backgroundColor, words: name && getComputedStyle(name).color }; };
  function tick(id, done) { // 重畫前叫一次，畫好後叫它回傳的那個
    if (quiet()) return () => {};
    const was = boxes(id)[0], before = was && look(was);
    return () => {
      for (const box of boxes(id)) {
        const now = look(box), name = nameOf(box), plain = getComputedStyle(box).appearance === "none" && getComputedStyle(box).opacity !== "0";
        if (before?.words && name) run(name, [{ color: before.words }, { color: now.words }], { time: ms("calm"), ease: "ease" });
        if (!plain) { const mark = box.parentElement.querySelector("svg"); if (mark) fade(mark, ms("tick"), 0); continue; } // 時間軸的框是圖示
        // before 量在按下之後：框已經換了樣子，所以從「還沒按」的那一邊出發
        run(box, done ? [{ backgroundColor: "transparent", borderColor: "var(--km, var(--k, var(--text-3)))" }, { backgroundColor: now.face, borderColor: now.edge }] : [{ backgroundColor: "var(--done)", borderColor: "var(--done)" }, { backgroundColor: now.face, borderColor: now.edge }], { time: ms("color"), ease: "ease" });
        if (!done) continue;
        run(box, [{ scale: .82 }, { scale: 1 }], { time: ms("tick"), moves: true });
        run(box, [{ clipPath: "inset(-1px 88% 100% -1px)" }, { clipPath: "inset(-1px 70% -1px -1px)", offset: .35 }, { clipPath: "inset(-1px -1px -1px -1px)" }], { time: ms("tick"), delay: 40, ease: "ease-out", moves: true, pseudoElement: "::after" }); // 先短的一筆往下，再長的一筆往上
      }
      if (done) for (const tools of document.querySelectorAll(`[data-done="${CSS.escape(id)}"]`)) if (visible(tools)) fade(tools, ms("dialog"), 0, { delay: ms("beat") });
    };
  }

  // ---- 選單從哪裡長：按的那一點，夾在選單自己的範圍裡
  let point = null; on("pointerdown", event => { point = { x: event.clientX, y: event.clientY }; });
  function from(menu, trigger) {
    const scale = appLayoutScale(), box = trigger.getBoundingClientRect(), near = point && performance.now() - pointerAt < 1000 && point.x >= box.left - 2 && point.x <= box.right + 2 && point.y >= box.top - 2 && point.y <= box.bottom + 2 ? point : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const clamp = (value, most) => Math.round(Math.max(0, Math.min(most, value))) + "px";
    menu.style.setProperty("--from", clamp(near.x / scale - parseFloat(menu.style.left), menu.offsetWidth) + " " + clamp(near.y / scale - parseFloat(menu.style.top), menu.offsetHeight));
  }

  // ---- 右側面板。只有真的打開才動；換一件、存檔重畫都不重播
  function panelIn(panel) {
    if (quiet()) return;
    const body = panel.querySelector(".pc");
    if (!panel.matches("dialog")) { fade(panel, ms("beat") * 2, 0); run(panel, [{ translate: "64px 0" }, { translate: "0 0" }], { time: ms("drawer"), ease: curve("drawer"), moves: true }); }
    if (body) fade(body, ms("menu"), 0, { delay: ms("beat") });
  }
  function panelOut(panel) { // 版面已經還給左邊了，走的是影子
    if (calm() || !acted() || !visible(panel)) return;
    const box = panel.getBoundingClientRect(), scale = appLayoutScale(), css = getComputedStyle(panel), ghost = document.createElement("div");
    ghost.inert = true; ghost.setAttribute("aria-hidden", "true"); ghost.className = "m-ghost";
    ghost.style.cssText = `position:fixed;z-index:8;pointer-events:none;box-sizing:border-box;left:${box.left / scale}px;top:${box.top / scale}px;width:${box.width / scale}px;height:${box.height / scale}px;background:${css.backgroundColor};border-left:${css.borderLeft};border-radius:${css.borderRadius}`;
    document.body.append(ghost);
    run(ghost, [{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "64px 0" }], { time: ms("drawer-out"), ease: curve("drawer"), done: () => ghost.remove() });
  }

  // ---- 訊息。第一次從它待的那一邊進來；已經在了就只換字
  function say(toast, again) {
    if (quiet()) return;
    if (again) { if (toast.firstElementChild) fade(toast.firstElementChild, ms("swap")); return; }
    fade(toast, ms("toast-out"), 0);
    run(toast, [{ translate: toast.classList.contains("is-top") ? "0 -100%" : "0 14px" }, { translate: "0 0" }], { time: ms("toast"), moves: true });
  }

  window.interfaceMotion = { run, fade, settle, ms, curve, byKey, calm, quiet, acted, arrive, begin, grow, shrink, shade, fold, captureRows, settleRows, captureCards, settleCards, tick, from, panelIn, panelOut, say, live, get at() { return at; } };

  // ---- 接在換頁的三個地方後面。重畫同一頁時 arrive 認得，什麼都不做
  for (const wrap of [() => { const draw = renderProjectRoom; renderProjectRoom = function(...args) { const result = draw(...args); arrive(); return result; }; },
    () => { const show = showPortfolioSurface; showPortfolioSurface = function(...args) { const result = show(...args); arrive(); return result; }; },
    () => { const view = setView; setView = function(...args) { const result = view(...args); if (uiState.surface !== "project") arrive(); return result; }; }]) wrap();
  // 移除、恢復、復原：清單少一列或多一列。不是人剛剛按的（別的分頁存檔）就直接換
  const refresh = refreshProjectDataSurface;
  refreshProjectDataSurface = function(...args) {
    const surface = acted() && [projectRoomContent, listView, mobileOverview].find(visible), before = surface && captureRows(surface), result = refresh(...args);
    if (before) settleRows(surface, before);
    return result;
  };
  // 文件庫：換一份文件是常做的事，桌機只淡入；手機是往裡走
  document.addEventListener("click", event => {
    const action = event.target.closest("[data-doc-action]")?.dataset.docAction; if (action !== "select" && action !== "list") return;
    const pane = document.querySelector(action === "select" ? ".docs-detail" : ".docs-browser"); if (!visible(pane)) return;
    fade(pane);
    if (coarse.matches) run(pane, [{ translate: `${action === "select" ? token("m-far") : "-" + token("m-far")} 0` }, { translate: "0 0" }], { time: ms(action === "select" ? "drill" : "back"), moves: true });
  });
  reduce.addEventListener("change", () => settle());
  document.addEventListener("visibilitychange", () => { if (document.hidden) settle(); });
})();
