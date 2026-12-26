/* 桌機外殼：側欄。手機與窄的觸控畫面（mobile.css 的 compact）維持原本的頂部導覽。
   同一時間只有一種在頁面上：今日、問題、儲存狀態的元素（#today-count、#issue-count、.local-indicator）跟著換，另一種整個拿掉。
   畫面上的事不在這裡決定：數字由 app.js 的 syncTopCounts 給，按下去走原本的 data-action／data-view／data-doc-action。 */
const shell = (() => {
  const compact = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)");
  const frame = document.querySelector(".app-frame"), bar = frame.querySelector(".command-bar");
  const apple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const side = document.createElement("aside"); side.className = "v-side v2";
  const pages = [["cases", "nav.cases"], ["map", "nav.map"], ["list", "nav.list"], ["docs", "nav.docs"]];
  let drawn = false, counts = { today: null, issues: null }, save = "local", lineAt = null;

  // ---- 收合：只有按鈕與 Ctrl \ 會改，全站同一個狀態，記在這台裝置。換頁、改視窗寬度都不動它；第一次在這台裝置打開時，照當時的視窗決定（1100 以下是收合，其餘展開）並且馬上記下來，之後換視窗大小再打開也一樣。內容自己適應剩下的寬度。
  const view = () => typeof uiState === "undefined" ? "mine" : uiState.surface === "project" ? "cases" : uiState.view;
  const atFirst = innerWidth <= 1100 ? "rail" : "open", isRail = () => (appSettings.get("device").rail || atFirst) === "rail";
  function fold() {
    appSettings.set("device", { rail: isRail() ? "open" : "rail" });
    sync();
    dispatchEvent(new Event("resize")); // the map and the time line measure themselves again, the same way as when the window changes
  }
  // 拓樸圖在側欄展開時只排得下一欄、收起來就排得下兩欄：說一次，由人決定。離開那一頁、按掉或自己收過，就不再說。
  function hint() {
    const old = frame.querySelector(".v-hint"), told = appSettings.get("device").railHint === "seen";
    const useful = side.isConnected && !told && !isRail() && view() === "map" && window.mapColumns?.() === 1 && window.mapColumns(side.offsetWidth - 52) === 2;
    if (useful === Boolean(old)) return;
    if (old) { old.remove(); if (!told) appSettings.set("device", { railHint: "seen" }); return; }
    frame.querySelector(".workspace-heading > div").insertAdjacentHTML("afterend", `<p class="v-hint" role="note"><span>${t("nav.hint")}</span><button type="button" class="v-lk" data-shell="fold">${t("nav.fold")}</button><button type="button" class="v-ib" data-shell="hint" aria-label="${t("nav.hintClose")}">${ic("close")}</button></p>`);
  }
  const forgetHint = () => { frame.querySelector(".v-hint")?.remove(); appSettings.set("device", { railHint: "seen" }); };

  const keys = () => `<span class="v-keys" aria-hidden="true"><kbd>${apple ? ic("cmd") : "Ctrl"}</kbd><kbd>K</kbd></span>`;
  // 設定的預覽也用這一份畫（live 為否）：沒有 id、沒有動作。
  function html({ live = true, name = "", state = "local", zero = 0 } = {}) {
    const go = attrs => live ? attrs : "";
    const item = (icon, key, attrs, meta = "") => `<li>${live && attrs.startsWith("href") ? "<a" : '<button type="button"'} class="v-item" ${go(attrs)} data-tip="${t(key)}">${ic(icon)}<span class="v-l">${t(key)}</span>${meta && !meta.startsWith("<button") ? meta : ""}${live && attrs.startsWith("href") ? "</a>" : "</button>"}${meta.startsWith("<button") ? meta : ""}</li>`;
    const today = live ? '<button id="today-count" class="v-meta" type="button" data-action="open-attention" aria-expanded="false" aria-controls="node-inspector" hidden></button>' : "";
    return `<div class="v-top"><button type="button" class="v-ws" ${go(`data-action="brand-menu" aria-haspopup="menu" aria-expanded="false" aria-label="${t("nav.menu")}"`)}><span class="v-mark">${logoMark}</span>${live && window.exampleWorkspace ? `<span class="v-l sample-flag">${t("app.sample")}</span>` : `<span class="v-l">${t("app.name")}</span>`}${ic("down", "sm")}</button><button type="button" class="v-ib v-fold" ${go('data-shell="fold"')} data-tip="${t("nav.fold")}">${ic("side")}</button></div>
      <div class="v-do"><button type="button" class="v-find command-trigger" ${go('data-action="open-command"')} data-tip="${t("nav.search")}" aria-label="${t("nav.search")}">${ic("find")}<span class="v-l">${t("nav.search")}</span>${keys()}</button><button type="button" class="v-ib v-add add-button" ${go('data-action="add-menu" aria-haspopup="menu" aria-expanded="false"')} data-tip="${t("nav.add")}" aria-label="${t("nav.add")}">${ic("plus")}</button></div>
      <nav class="v-nav" ${go(`aria-label="${t("nav.label")}"`)}><svg class="flow v-track" aria-hidden="true"><path/></svg><ol>${item("mine", "nav.mine", 'href="#view=mine" data-view="mine"', today)}${item("issue", "nav.issues", 'id="issue-count" data-action="open-issues" aria-expanded="false" aria-controls="node-inspector"', `<span class="v-meta is-zero"><b>${zero}</b></span>`)}</ol>
      <ol>${pages.map(([id, key]) => item(id, key, `href="#view=${id}" data-view="${id}"`)).join("")}</ol></nav>
      <div class="v-end"><button type="button" class="v-item" ${go('data-workspace-action="settings" aria-haspopup="dialog"')} data-tip="${t("nav.settings")}">${ic("set")}<span class="v-l">${t("nav.settings")}</span></button>
      <button type="button" class="v-me" ${go('data-workspace-action="account"')}><span class="v-av"></span><span class="v-me-l"><b></b><span class="v-sto${live ? " local-indicator" : ""}"${live ? ' aria-live="polite"' : ""}></span></span>${ic("pick", "sm")}</button></div>`;
  }
  // 名字只有第一個字當頭像；沒有名字時是人形，不寫「我」。
  const paintMe = (root, name, state) => {
    const [words, tier] = saveState(state), who = name.trim();
    root.querySelector(".v-av").innerHTML = who ? escapeText([...who][0]) : ic("me");
    root.querySelector(".v-me-l > b").textContent = who || t("common.me");
    const line = root.querySelector(".v-sto"); line.dataset.storageState = state; line.dataset.tier = tier;
    line.innerHTML = ic(tier === "urgent" || tier === "attention" ? "late" : "local", "sg") + `<span class="v-l">${escapeText(words)}</span>`;
    return words;
  };
  const escapeText = value => value.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  const saveState = state => [t("save." + state), { local: "normal", saving: "normal", saved: "done", failed: "urgent", otherTab: "attention", unreadable: "urgent" }[state]];

  // ---- 今日與問題的件數。{ total, late, scope, label, title }
  function paintCounts() {
    const today = document.querySelector("#today-count"), issues = document.querySelector("#issue-count");
    for (const [el, count] of [[today, counts.today], [issues, counts.issues]]) {
      if (!el || !count) continue;
      const isDesk = side.contains(el), slot = isDesk && el === issues ? el.querySelector(".v-meta") : el;
      const markup = isDesk
        ? `${count.scope ? `<i class="v-scope count-scope">${escapeText(count.scope)}</i>` : ""}${count.late ? `<i class="v-late count-late" data-n="${count.late}">${t("count.late", { n: count.late })}</i>` : ""}<b>${count.total}</b>`
        : `<span class="count-face">${count.scope && !count.scopeApart ? `<small class="count-scope">${escapeText(count.scope)}</small>` : ""}<span>${t(el === today ? "count.todayName" : "count.issuesName")} <b>${count.total}</b></span>${count.late ? `<span class="count-late">${t("count.late", { n: count.late })}</span>` : ""}</span>`;
      if (slot.innerHTML !== markup) slot.innerHTML = markup;
      for (const node of new Set([slot, el])) node.classList.toggle("is-zero", !count.total);
      el.classList.toggle("has-late", Boolean(count.late)); el.classList.toggle("is-scoped", Boolean(count.scope));
      el.setAttribute("aria-label", count.label); el.title = count.title;
    }
    // 首頁自己就有很大的「今日 N」，側欄那時不重複寫。
    if (today && side.contains(today)) today.hidden = view() === "mine";
  }
  const paintSave = () => {
    if (side.isConnected) {
      const name = appSettings.get("person").displayName, words = paintMe(side, name, save), row = side.querySelector(".v-me"), trouble = ["failed", "otherTab", "unreadable"].includes(save);
      row.setAttribute("aria-label", t(trouble ? "account.troubleLabel" : "account.label", { name: name.trim() || t("common.me"), state: words })); row.dataset.tip = `${name.trim() || t("common.me")} · ${words}`;
    } else {
      const mark = bar.querySelector(".local-indicator"), [words, tier] = saveState(save);
      mark.dataset.storageState = save; mark.dataset.tier = tier; mark.textContent = words; mark.title = t("save.whereTitle");
    }
  };

  // ---- 線：從導覽頂端走到現在這一項再彎進去。換一項時順著走過去。
  const path = y => `M6 0V${Math.max(0, y - 8)}C6 ${y - 3} 8 ${y} 13 ${y}`;
  function drawLine(root = side) {
    const line = root.querySelector(".v-track"), here = root.querySelector(".v-nav [aria-current]");
    if (!line || !here || !here.offsetHeight || line.getClientRects().length === 0) return;
    const y = here.offsetTop + here.offsetParent.offsetTop * (here.offsetParent !== line.parentNode) + here.offsetHeight / 2 + 10;
    line.style.height = y + 4 + "px"; line.firstChild.setAttribute("d", path(y));
    if (root !== side) return;
    if (lineAt !== null && lineAt !== y && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      line.style.height = Math.max(y, lineAt) + 4 + "px";
      line.firstChild.animate([{ d: `path("${path(lineAt)}")` }, { d: `path("${path(y)}")` }], { duration: 180, easing: "cubic-bezier(.22,.7,.24,1)" });
    }
    lineAt = y;
  }

  // ---- 照現在的樣子：哪一頁、收合與否、件數。不重畫，所以焦點與滑過的狀態都留著。
  function sync() {
    if (!side.isConnected || !drawn) return;
    const here = view(), rail = isRail();
    frame.classList.toggle("is-rail", rail);
    for (const link of side.querySelectorAll("[data-view]")) if (link.dataset.view === here) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    for (const el of side.querySelectorAll(".v-item:not(#issue-count)")) if (rail) el.setAttribute("aria-label", el.dataset.tip); else el.removeAttribute("aria-label");
    const key = side.querySelector(".v-fold"), name = t(rail ? "nav.unfold" : "nav.fold"); key.dataset.tip = name; key.setAttribute("aria-label", name); key.setAttribute("aria-expanded", String(!rail));
    paintCounts(); drawLine(); hint();
  }
  function draw() {
    const held = side.contains(document.activeElement) ? [...side.querySelectorAll("button, a")].indexOf(document.activeElement) : -1;
    side.setAttribute("aria-label", t("nav.side")); side.innerHTML = html(); drawn = true;
    paintSave(); sync();
    if (held >= 0) side.querySelectorAll("button, a")[held]?.focus();
  }
  // 換版面：另一種外殼整個拿掉，同一個 id 不會有兩個。
  function place() {
    const desk = !compact.matches;
    frame.classList.toggle("v-app", desk);
    if (desk && !appSettings.get("device").rail) appSettings.set("device", { rail: atFirst });
    if (desk) { bar.remove(); if (!side.isConnected) frame.prepend(side); draw(); }
    else { frame.classList.remove("is-rail"); side.remove(); if (!bar.isConnected) frame.prepend(bar); paintSave(); paintCounts(); }
  }
  compact.addEventListener("change", place); 
  addEventListener("languagechange-app", () => { if (side.isConnected) draw(); else { paintSave(); paintCounts(); } });
  addEventListener("appsettings", () => { if (side.isConnected) { paintSave(); sync(); } });
  addEventListener("storage", () => { if (side.isConnected) { paintSave(); sync(); } });
  document.addEventListener("click", event => { const key = event.target.closest("[data-shell]")?.dataset.shell; if (key === "fold") fold(); else if (key === "hint") forgetHint(); });
  document.addEventListener("keydown", event => { if (event.key === "\\" && (event.metaKey || event.ctrlKey) && side.isConnected && !topDialog()) { event.preventDefault(); fold(); } });
  document.fonts?.ready.then(() => drawLine());
  translatePage();
  place();
  return {
    sync, bar, side, html, paintMe, drawLine, fold,
    get desk() { return side.isConnected; },
    get saveState() { return save; },
    setCounts(next) { counts = next; paintCounts(); },
    setSave(state) { save = state; paintSave(); return saveState(state); }
  };
})();
