/* 設定。桌機是浮在工作上的一扇視窗：左邊分類（帶著目前的值），右邊一次一類。手機是同一扇視窗鋪滿畫面：先分類，再進去一層。
   視窗是 <dialog>，返回與 Esc 走 app.js 的同一套規則（leaveDialog、多一格的瀏覽紀錄）；開著時網址是 #view=settings&set=…&log=…。
   每個選擇按了就算、自己存，沒有儲存鈕；資料的動作先問過，表單在 workspace.js。 */
(() => {
  const compact = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)"), systemDark = matchMedia("(prefers-color-scheme: dark)");
  const e = escapeHTML, dialog = document.createElement("dialog"); dialog.id = "settings-window"; dialog.className = "v-dlg v2"; dialog.setAttribute("aria-labelledby", "settings-title");
  document.querySelector(".app-frame").after(dialog); // before the forms that may open over it
  let at = { set: "look", log: "" }, failed = {}, shown = "", height = 0;
  const unreadable = () => workspaceUnreadable, state = () => shell.saveState;
  const person = () => appSettings.get("person"), device = () => appSettings.get("device");
  const who = () => person().displayName.trim() || t("common.me");

  // ---------- 零件
  const button = (icon, words, action, { cls = "", label = "", more = "" } = {}) => `<button type="button" class="v-btn ${cls}" data-workspace-action="${action}"${label ? ` aria-label="${e(label)}"` : ""} ${more}>${icon ? ic(icon) : ""}${words}</button>`;
  const row = (title, sub = "", right = "") => `<div class="v-row"><div class="v-tx"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</div>${right}</div>`;
  const enter = (title, value, attrs) => `<button type="button" class="v-row" ${attrs}><span class="v-tx"><b>${title}</b></span><span class="v-v">${value}</span>${ic("go")}</button>`;
  const group = (title, rows, foot = "", cls = "") => rows ? `<section class="v-gp ${cls}">${title ? `<h2>${title}</h2>` : ""}<div class="v-rows">${rows}</div>${foot ? `<p class="v-foot">${foot}</p>` : ""}</section>` : "";
  const wrong = name => failed[name] ? `<p class="v-err" role="alert">${ic("late", "sg")}${t(failed[name])}</p>` : "";
  const storage = () => { const tier = { failed: "urgent", unreadable: "urgent", otherTab: "attention" }[state()] || "normal"; return `<span class="v-sto" data-tier="${tier}">${ic(tier === "normal" ? "local" : "late", "sg")}${t("save." + (tier === "normal" ? "local" : state()))}</span>`; };

  // ---------- 紀錄（只增加，不改寫）
  const logs = { restore: "log.restore", case: "log.case", raw: "log.raw" };
  const logOf = kind => deletionLog.filter(item => item.kind === kind);
  const by = ({ actor, via }) => actor && via ? t("log.by", { name: meName(actor), place: i18n.record(via) }) : meName(actor) || (via ? t("log.byPlace", { place: i18n.record(via) }) : "");
  const logList = kind => `<div class="v-rows v-log"><ol>${logOf(kind).map(item => `<li class="${item.undone ? "is-undone" : ""}"><time datetime="${e(item.at)}">${e(i18n.when(item.at))}</time><div><b>${e(kind === "case" ? item.detail : kind === "raw" ? i18n.record(item.detail) : item.undone ? t("log.undone", { title: i18n.record(item.title) }) : i18n.record(item.title))}</b>${[
    kind === "restore" && i18n.record(item.detail), by(item), item.undone && t("log.undoneBy", { when: i18n.when(item.undone.at), by: by(item.undone) }), item.undone && i18n.record(item.undone.detail)].filter(Boolean).map(line => `<p>${e(line)}</p>`).join("")}</div></li>`).join("")}</ol></div>`;

  // ---------- 五類：[名稱, 目前的值, 內容]
  const themes = ["dark", "light", "system"], sizes = ["standard", "large"], themeName = name => t("look." + name);
  const radio = (name, value, chosen) => `<input type="radio" name="${name}" value="${value}"${value === chosen ? " checked" : ""}>`;
  const seg = () => `<div class="v-seg" role="radiogroup" aria-label="${t("look.size")}">${sizes.map(size => `<label>${radio("textSize", size, device().textSize)}${ic(size === "large" ? "textlg" : "textsm")}${t("look." + size)}</label>`).join("")}</div>`;
  // Each language in its own words, so it can be found by who cannot read the one on the screen.
  const language = () => `<span class="v-pick"><select class="v-field" name="language" aria-label="${t("look.language")}">${[["system", t("look.system")], ["zh-Hant", "繁體中文"], ["ja", "日本語"], ["en", "English"]].map(([value, name]) => `<option value="${value}"${value === device().language ? " selected" : ""}>${name}</option>`).join("")}</select>${ic("down")}</span>`; // i18n-data
  const systemNote = () => person().theme === "system" ? `<p class="v-foot">${t("look.systemNow", { theme: themeName(systemDark.matches ? "dark" : "light") })}</p>` : "";
  const languageNote = () => i18n.lang === "zh-Hant" ? "" : `<p class="v-foot">${t("look.partly")}</p>`;
  const undoFile = () => { const saved = workspaceManager.savedUndo(), entry = saved && deletionLog.find(item => item.id === saved.restoreId), file = entry?.detail.split("；")[0]; return { at: saved?.at, file: /\.json$/i.test(file || "") ? file : "" }; }; // i18n-data
  const rawName = raw => raw.at ? t("raw.kept", { when: i18n.stamp(raw.at) }) : t("raw.keptUndated");
  const categories = {
    look: ["set.look", () => t("set.lookValue", { theme: themeName(person().theme), size: t("look." + device().textSize) }), () => {
      const { theme } = person(), { textSize } = device();
      if (compact.matches) return `<section class="v-gp"><h2>${t("look.theme")}</h2><div class="v-themes" role="radiogroup" aria-label="${t("look.theme")}">${themes.map(name => `<label>${radio("theme", name, theme)}${demoHome.mini(name)}<span class="v-cap"><i class="v-tick">${ic("tick")}</i>${themeName(name)}</span></label>`).join("")}</div>${wrong("theme")}${systemNote()}</section>`
        + group("", row(t("look.size"), t("look.deviceOnly"), seg()) + row(t("look.language"), t("look.deviceOnly"), language())) + wrong("textSize") + wrong("language") + languageNote();
      return `<div class="v-live"><div class="v-stage">${demoHome.mini(theme, textSize)}<span class="v-cap">${t("look.preview", { theme: themeName(theme), size: t("look." + textSize) })}</span></div>
        <div class="v-pickers"><h2>${t("look.theme")}</h2><div class="v-tlist" role="radiogroup" aria-label="${t("look.theme")}">${themes.map(name => `<label>${radio("theme", name, theme)}<i class="v-sw ${name}"></i><span>${themeName(name)}</span><i class="v-tick">${ic("tick")}</i></label>`).join("")}</div>${wrong("theme")}${systemNote()}
        <h2>${t("look.size")}</h2>${seg()}<p class="v-foot">${t("look.deviceOnly")}</p>${wrong("textSize")}<h2>${t("look.language")}</h2>${language()}${wrong("language")}</div></div>${languageNote()}`;
    }],
    name: ["set.name", who, () => group("", row(t("name.field"), "", `<input id="set-my-name" class="v-field" data-my-name type="text" maxlength="40" autocomplete="name" aria-label="${t("name.field")}" placeholder="${t("common.me")}" value="${e(person().displayName)}"${failed.name ? ' aria-invalid="true"' : ""}>`)
      + row(t("name.sample"), "", `<span class="v-v" data-name-sample>${tx("name.sampleValue", { when: i18n.when(new Date()), name: who() })}</span>`), t("name.foot")) + wrong("name")],
    data: ["set.data", () => unreadable() ? t("set.unreadable") : t("set.dataValue", { cases: topologyProjects.length, docs: documentLibrary.documents.length }), () => {
      const kept = keptRaws(), backup = unreadable() ? "" : group(t("data.backup"), row(t("data.export"), tx("data.exportSub", { cases: topologyProjects.length, docs: documentLibrary.documents.length }), button("export", t("data.exportGo"), "export", { cls: "is-pri", label: t("data.export") })), t("data.exportFoot"));
      const undo = localStorage.getItem(workspaceManager.undoKey) ? undoFile() : null, mergeKept = localStorage.getItem(deliveryModel.subtaskBackupKey);
      const restore = group(t("data.restore"), row(t("data.import"), t("data.importSub"), button("import", t("data.importGo"), "import", { label: t("data.import") }))
        + (undo ? row(t("data.undo"), undo.at ? e(undo.file ? t("data.undoSub", { when: i18n.when(undo.at), file: undo.file }) : i18n.when(undo.at)) : "", button("undo", t("data.undoGo"), "undo-import", { label: t("data.undo") })) : "")
        + (mergeKept ? row(t("data.merge"), t("data.mergeSub"), button("", t("data.mergeGo"), "restore-subtasks", { label: t("data.merge") })) : ""));
      const records = group(t("data.logs"), Object.entries(logs).filter(([kind]) => logOf(kind).length).map(([kind, name]) => enter(t(name), `<b class="n">${logOf(kind).length}</b>`, `data-settings-log="${kind}"`)).join(""), "", "is-slim");
      // Every original that could not be read, for as long as there is any. While today's data is unreadable nothing can be stored, the record of a deletion neither: no deleting then.
      const line = (name, sub, more = "") => row(e(name), sub, button("download", t("raw.download"), "download-raw", { label: t("raw.downloadLabel", { which: name }), more }) + (more && !unreadable() ? button("trash", t("raw.delete"), "delete-raw", { cls: "is-dgr", label: t("raw.deleteLabel", { which: name }), more }) : ""));
      const raws = group(t("raw.title"), (unreadable() ? line(t("raw.now"), t("raw.nowSub")) : "") + kept.map(raw => line(rawName(raw), workspaceManager.rawSize((localStorage.getItem(raw.key) || "").length), `data-raw="${e(raw.key)}"`)).join(""), t("raw.foot"));
      return unreadable() ? raws + restore + records : backup + restore + records + raws;
    }],
    sync: ["set.sync", () => unreadable() ? t("set.unreadable") : ["failed", "otherTab"].includes(state()) ? t("save." + state()) : t("save.local"), () => group("", row(t("sync.where"), "", storage()) + row(t("sync.across"), "", `<span class="v-v">${t("sync.notYet")}</span>`)
      + enter(t("sync.other"), t("sync.otherHow"), 'data-settings-set="data"'), t("sync.foot"))],
    about: ["set.about", () => appRelease.version, () => group("", row(t("about.version"), "", `<span class="v-v">${t("about.versionValue", { version: appRelease.version, date: i18n.calendar(appRelease.date) })}</span>${button("copy", t("about.copy"), "copy-version", { label: t("about.copyLabel") })}`)
      + `<a class="v-row" href="./glossary.html" target="_blank" rel="noopener"><span class="v-tx"><b>${t("nav.glossary")}</b></span>${ic("out")}</a>`)]
  };
  // For a report of a problem: the number inside every file's address is the one this page was really loaded with.
  const versionInfo = () => [appRelease.version, new URL(document.querySelector('script[src*="settings-window.js"]').src).searchParams.get("v") || "—", i18n.lang, document.documentElement.dataset.theme, `${innerWidth}x${innerHeight}`, navigator.userAgent].join(" | ");

  // ---------- 畫
  const title = () => at.log ? t(logs[at.log]) : at.set ? t(categories[at.set][0]) : t("set.title");
  const alarm = () => state() === "failed" ? `<div class="v-alarm" role="alert">${ic("late", "sg")}${t("set.alarmFailed")}${button("", t("save.retry"), "retry-save")}</div>` : unreadable() ? `<div class="v-alarm" role="alert">${ic("late", "sg")}${t("set.alarmUnreadable")}</div>` : "";
  function render(focus = "") {
    if (!dialog.open) return;
    const phone = compact.matches; if (!phone && !at.set) at.set = "look";
    if (at.log && !logOf(at.log).length) at.log = "";
    const held = dialog.contains(document.activeElement) ? document.activeElement : null, typed = held?.matches("[data-my-name]") ? held.value : null;
    const again = focus || (!held ? "" : held.matches("h1") ? "h1" : held.id ? "#" + held.id : held.dataset.raw ? `[data-workspace-action="${held.dataset.workspaceAction}"][data-raw="${CSS.escape(held.dataset.raw)}"]` : held.dataset.workspaceAction ? `[data-workspace-action="${held.dataset.workspaceAction}"]` : held.dataset.settingsLog ? `[data-settings-log="${held.dataset.settingsLog}"]` : held.matches(".v-cat") ? `.v-cat[data-settings-set="${held.dataset.settingsSet}"]` : held.type === "radio" ? `input[name="${held.name}"]:checked` : held.name ? `[name="${held.name}"]` : "");
    const list = `<ol>${Object.entries(categories).map(([id, [name, value]]) => `<li><button type="button" class="v-cat" data-settings-set="${id}"${!phone && id === at.set ? ' aria-current="page"' : ""}><span>${t(name)}</span><small>${e(value())}</small>${phone ? ic("go") : ""}</button>${phone && id === "look" ? demoHome.mini(person().theme) : ""}</li>`).join("")}</ol>`;
    const body = at.log ? logList(at.log) : at.set ? categories[at.set][2]() : "", key = `${at.set}/${at.log}/${phone}`, top = shown === key ? dialog.querySelector(".v-sb")?.scrollTop || 0 : 0;
    const heading = `<h1 id="settings-title" tabindex="-1">${title()}</h1>`;
    dialog.innerHTML = phone
      ? `<div class="v-bar"><button type="button" class="v-back" data-settings-back>${ic("back")}${t(at.log ? "set.data" : at.set ? "set.title" : "set.back")}</button>${heading}</div>${at.set ? `<div class="v-sb" data-settings="${at.set}">${alarm()}${body}</div>` : `<nav class="v-sn" aria-label="${t("set.categories")}">${alarm()}${list}</nav>`}`
      : `<nav class="v-sn" aria-label="${t("set.categories")}"><div class="v-sn-h">${t("set.title")}</div>${list}</nav><div class="v-sp"><div class="v-sp-h">${at.log ? `<button type="button" class="v-ib" data-settings-back aria-label="${t("set.backTo", { name: t("set.data") })}">${ic("back")}</button>` : ""}${heading}</div><div class="v-sb" data-settings="${at.set}">${alarm()}${body}</div></div><button type="button" class="v-ib v-close is-left" data-settings-close aria-label="${t("set.close")}" data-tip="${t("set.closeTip")}">${ic("close")}</button>`;
    demoHome.fit(dialog);
    if (typed !== null && dialog.querySelector("[data-my-name]")) dialog.querySelector("[data-my-name]").value = typed;
    const pane = dialog.querySelector(".v-sb"); if (pane && top) pane.scrollTop = top;
    if (again) (dialog.querySelector(again) || dialog.querySelector("h1")).focus({ preventScroll: true });
    const now = phone ? 0 : dialog.offsetHeight, motion = window.interfaceMotion;
    if (motion && shown && shown !== key) { // a category is a tab: a fade. On the phone, and into a log, it is one level in or out
      const level = value => { const [set, log] = value.split("/"); return (phone && set ? 1 : 0) + (log ? 1 : 0); }, step = Math.sign(level(key) - level(shown)), part = pane || dialog.querySelector(".v-sn");
      if (height && now && height !== now) motion.run(dialog, [{ height: height + "px" }, { height: now + "px" }], { time: motion.ms("fold"), ease: motion.curve("move"), moves: true });
      motion.fade(part);
      if (step) motion.run(part, [{ translate: step * parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--m-far")) + "px 0" }, { translate: "0 0" }], { time: motion.ms(step > 0 ? "drill" : "back"), moves: true });
    }
    height = now; shown = key; layerAddress();
  }
  const address = () => dialog.open ? "#view=settings" + (at.set ? "&set=" + at.set : "") + (at.log ? "&log=" + at.log : "") : "";

  // ---------- 走動。名字先存再離開：直接換掉畫面時，欄位不會自己送出。
  function keepName() { const field = dialog.querySelector("[data-my-name]"); if (field && field.value.trim() !== person().displayName) saveName(field); }
  function go(set, log = "", focus = "h1") { keepName(); failed = {}; at = { set, log }; render(focus); }
  function open(set = "", log = "") {
    if (!categories[set]) set = ""; if (!logs[log]) log = ""; if (log) set = "data"; // an address may say anything
    if (dialog.open) return go(set || at.set, log);
    if (openPanelName()) closeInspector();
    at = { set: set || (compact.matches ? "" : "look"), log }; failed = {}; shown = ""; height = 0;
    dialog.showModal(); render("h1");
    const motion = window.interfaceMotion; if (!motion) return;
    motion.fade(dialog, motion.ms("dialog"), 0); if (!compact.matches) motion.run(dialog, [{ scale: ".985", translate: "0 10px" }, { scale: "1", translate: "0 0" }], { time: motion.ms("dialog"), moves: true });
  }
  // 一層一層：返回先回上一層（紀錄 → 資料與備份；手機的分類 → 清單），到頂才關。答 true 表示還開著。
  dialog.stepBack = () => {
    if (at.log) { const kind = at.log; go("data", "", `[data-settings-log="${kind}"]`); return true; }
    if (compact.matches && at.set) { const from = at.set; go("", "", `.v-cat[data-settings-set="${from}"]`); return true; }
    return false;
  };
  dialog.addEventListener("cancel", keepName);
  dialog.addEventListener("close", () => { if (dialog.open) return; keepName(); dialog.innerHTML = ""; if (document.activeElement === document.body) (shell.desk ? shell.side : shell.bar).querySelector('[data-workspace-action="settings"], [data-m-action="menu"]')?.focus({ preventScroll: true }); });
  dialog.addEventListener("click", event => {
    const set = event.target.closest("[data-settings-set]"), log = event.target.closest("[data-settings-log]");
    if (set) return go(set.dataset.settingsSet, "", set.matches(".v-cat") && !compact.matches ? `.v-cat[data-settings-set="${set.dataset.settingsSet}"]` : "h1");
    if (log) return go("data", log.dataset.settingsLog);
    if (event.target.closest("[data-settings-back]")) return dialog.stepBack() || leaveDialog(dialog);
    if (event.target.closest("[data-settings-close]")) return leaveDialog(dialog);
    if (event.target.closest('[data-workspace-action="copy-version"]')) navigator.clipboard.writeText(versionInfo()).then(() => showToast(t("about.copied")), () => showToast(t("about.copyFailed", { info: versionInfo() })));
  });

  // ---------- 選了就算
  function saveName(field) {
    const displayName = field.value.trim(), stored = appSettings.set("person", { displayName });
    if (stored) { field.value = displayName; delete failed.name; } else failed.name = "name.failed";
    if (dialog.open) render();
    if (!stored && dialog.querySelector("[data-my-name]")) dialog.querySelector("[data-my-name]").value = field.value; // what was typed stays
    showToast(stored ? t("name.saved", { name: who() }) : t("name.failed"));
  }
  dialog.addEventListener("input", event => { if (event.target.matches("[data-my-name]")) dialog.querySelector("[data-name-sample] b").textContent = event.target.value.trim() || t("common.me"); });
  dialog.addEventListener("change", event => {
    const field = event.target;
    if (field.matches("[data-my-name]")) return saveName(field);
    const record = { theme: "person", textSize: "device", language: "device" }[field.name]; if (!record) return;
    failed = appSettings.set(record, { [field.name]: field.value }) ? {} : { [field.name]: { theme: "look.themeFailed", textSize: "look.sizeFailed", language: "look.languageFailed" }[field.name] };
    render();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing && event.target.matches("[data-my-name]")) return event.target.blur();
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (!step || !event.target.matches(".v-cat")) return;
    event.preventDefault(); const all = [...dialog.querySelectorAll(".v-cat")]; all[(all.indexOf(event.target) + step + all.length) % all.length].focus();
  });
  compact.addEventListener("change", () => render()); systemDark.addEventListener("change", () => render());
  addEventListener("storage", () => render()); addEventListener("languagechange-app", () => render()); addEventListener("resize", () => demoHome.fit(dialog));

  window.settingsWindow = { open, render, address, element: dialog, close: () => { if (dialog.open) dialog.close(); }, focus: () => { if (dialog.open) (dialog.querySelector("h1") || dialog).focus({ preventScroll: true }); }, get isOpen() { return dialog.open; } };
})();
