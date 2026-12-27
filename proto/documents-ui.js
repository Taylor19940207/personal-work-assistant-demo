/* One library entry per document, with case references and a dated history. */
(() => {
  const e = escapeHTML, model = documentModel;
  const labels = { added: "加入文件", updated: "更新文件", received: "收到文件", provided: "已送出文件", returned: "被退回／需修改", confirmed: "對方已確認", incomplete: "收到部分／待補件", receipt_confirmed: "已核對收到的資料", reused: "再次加入相同內容", linked: "加入案件", unlinked: "移出案件", legacy: "既有版本", renamed: "更新文件資訊", note: "補充紀錄" };
  const library = document.createElement("dialog"); library.className = "docs-library"; library.lang = "zh-Hant"; library.setAttribute("aria-label", "文件庫"); document.body.append(library);
  const modal = document.createElement("dialog"); modal.className = "w-dialog docs-form"; modal.setAttribute("aria-labelledby", "docs-form-title"); document.body.append(modal);
  const input = document.createElement("input"); input.type = "file"; input.multiple = true; input.hidden = true; document.body.append(input);
  let selectedId = "", term = "", historyMode = "document", handler, busy = false, previousFocus;
  let libraryContext = {}, pendingIntakeContext = null;
  const contextLabel = () => libraryContext.kind === "task" ? workspaceData[libraryContext.projectId]?.tasks.find(task => task.id === libraryContext.id)?.title : libraryContext.projectId ? getProject(libraryContext.projectId)?.name : "";
  const addLabel = () => libraryContext.kind === "task" ? `${ic("plus", "sm")}${t("say.addToTask")}` : libraryContext.projectId ? `${ic("plus", "sm")}${t("say.addToCase")}` : `${ic("plus", "sm")}${t("rec.addDoc")}`;
  const button = (title, action, id = "", extra = "") => `<button type="button" class="d-action" data-doc-action="${action}" data-document="${e(id)}" ${extra}>${title}</button>`;
  const field = (label, name, value = "", type = "text") => `<label>${label}${type === "textarea" ? `<textarea name="${name}" rows="3">${e(value)}</textarea>` : `<input name="${name}" type="${type}" value="${e(value)}">`}</label>`;
  const val = (values, name) => String(values.get(name) || "").trim();
  const versionNumber = (doc, id) => doc.versions.findIndex(v => v.id === id) + 1;
  function showForm(title, intro, body, submit, callback, edits = false) {
    previousFocus = document.activeElement; handler = callback;
    modal.innerHTML = `<form><header><h2 id="docs-form-title">${title}</h2><button type="button" data-doc-close aria-label="${t("common.close")}">${ic("close")}</button></header><p class="d-help">${intro}</p><div class="d-form-fields">${body}</div><p class="d-form-error" role="alert"></p><footer><button type="button" data-doc-close>${t("common.cancel")}</button><button type="submit" class="primary-action">${submit}</button></footer></form>`;
    if (!modal.open) modal.showModal();
    if (edits) needsChange(modal.querySelector("form"));
    modal.querySelector("input:not([type=hidden]),select,textarea")?.focus();
  }
  modal.addEventListener("click", event => { if (event.target.closest("[data-doc-close]")) leaveDialog(modal); });
  modal.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  modal.addEventListener("close", () => { if (previousFocus?.isConnected) previousFocus.focus(); });
  modal.addEventListener("submit", async event => {
    event.preventDefault(); if (busy) return;
    const values = new FormData(event.target); busy = true;
    modal.querySelectorAll("button").forEach(el => { el.disabled = true; });
    try { await handler(values); modal.close(); render(); }
    catch (error) { showFormError(modal, error); }
    finally { busy = false; modal.querySelectorAll("button").forEach(el => { el.disabled = false; }); }
  });
  const safeURL = value => { try { const u = new URL(value); return ["http:", "https:"].includes(u.protocol) ? u.href : ""; } catch { return ""; } };
  const usageText = doc => model.usages(doc.id).map(use => use.name).join("、");
  const searchText = doc => [doc.name, doc.subject, doc.note, ...(doc.aliases || []), usageText(doc), ...doc.events.flatMap(item => [item.date, item.person, item.channel, item.note, item.originalName])].filter(Boolean).join(" ").toLowerCase();
  const available = version => Boolean(version?.blobId || safeURL(version?.url));
  function renderList() {
    const list = library.querySelector(".docs-list"); if (!list) return;
    const docs = documentLibrary.documents.filter(doc => !doc.archived && searchText(doc).includes(term.toLowerCase())).sort((a, b) => (b.events.at(-1)?.recordedAt || b.date || "").localeCompare(a.events.at(-1)?.recordedAt || a.date || ""));
    library.querySelector("[data-doc-count]").textContent = `${docs.length} 份文件`;
    list.innerHTML = docs.map(doc => `<button type="button" class="docs-row ${doc.id === selectedId ? "is-selected" : ""}" data-doc-action="select" data-document="${e(doc.id)}"><strong>${e(doc.name)}</strong><span>${e(doc.subject || usageText(doc) || "還沒有用於任何案件")}</span><small>v${versionNumber(doc, model.current(doc)?.id)} · ${e(doc.date ? dayLabel(doc.date) : "日期未記錄")} · ${model.usages(doc.id).length} 個案件</small></button>`).join("") || `<div class="command-empty"><strong>找不到「${e(term)}」</strong><span>可以用原檔名、對象、案件或日期搜尋。</span>${button("清除文字", "clear-search")}</div>`;
  }
  function render() {
    if (!library.open) return;
    if (!library.querySelector(".docs-list")) {
      library.innerHTML = `<header class="docs-header"><div><h2 tabindex="-1" autofocus${isPage() ? ' aria-level="1"' : ""}>文件庫</h2><p>${contextLabel() ? `新增文件將歸入「${e(contextLabel())}」。` : "查詢文件版本、使用案件與收發紀錄。"}</p></div><div class="d-actions">${button(addLabel(), "add")}${button("加入來源連結", "source")}</div><button type="button" data-doc-action="close" aria-label="關閉文件庫">${ic("close")}</button></header><div class="docs-body"><aside class="docs-browser"><label class="docs-search">搜尋文件<input type="search" data-doc-search placeholder="名稱、案件、對象、日期" value="${e(term)}"></label><small data-doc-count></small><div class="docs-list"></div></aside><section class="docs-detail"></section></div>`;
    }
    renderList();
    const detail = library.querySelector(".docs-detail"), doc = model.find(selectedId);
    library.classList.toggle("has-document", Boolean(doc));
    const none = !documentLibrary.documents.some(item => !item.archived);
    library.classList.toggle("is-empty", none);
    if (!doc) { detail.innerHTML = none ? emptyPage("還沒有文件", "加入的檔案會留在這台裝置，並保留每個版本。", `<button type="button" class="primary-action" data-doc-action="add">${addLabel()}</button>${button("加入來源連結", "source")}`) : emptyLine("選一份文件，就會看到目前版本與歷次收發紀錄。"); return; }
    const version = model.current(doc), usages = model.usages(doc.id);
    const events = doc.events.filter(item => historyMode === "all" || !["linked", "unlinked", "renamed", "reused"].includes(item.type)).sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.recordedAt || "").localeCompare(a.recordedAt || ""));
    detail.innerHTML = `<div class="docs-mobile-back">${button(`${backIcon} 文件列表`, "list")}</div><div class="docs-title"><div><p class="d-eyebrow">${e(doc.subject || "文件")}</p><h2>${e(doc.name)}</h2><p>目前 v${versionNumber(doc, version?.id)} · ${e(doc.size || "來源文件")} · ${e(version?.name || "")}</p></div>${button("編輯資訊", "edit", doc.id)}</div><div class="docs-main-actions">${version?.blobId || safeURL(version?.url) ? button("開啟目前版本", "open", doc.id) : `<small>只有檔名，還沒有原檔</small>`}${button("更新文件", "update", doc.id)}${button("記錄送出", "provide", doc.id)}${button(usages.length ? "共用至其他案件" : "用於案件", "link", doc.id)}</div>${doc.note ? `<p class="d-help">${e(doc.note)}</p>` : ""}<section class="docs-section"><h3>${usages.length} 個案件使用中</h3><div class="docs-usages">${usages.map(use => `<button type="button" class="d-context-link" data-doc-action="case" data-project="${e(use.projectId)}" data-file="${e(use.file.id)}"><strong>${e(use.name)}${use.archived ? " · 已封存" : ""}</strong><span>${use.file.workIds.map(id => workspaceData[use.projectId].tasks.find(t => t.id === id)?.title).filter(Boolean).map(e).join("、") || "案件共用資料"}</span></button>`).join("") || emptyLine("還沒有用於任何案件。")}</div></section><section class="docs-section"><div class="d-section-title"><div><h3>文件履歷</h3><p>依實際日期列出收發與修改紀錄。收到對方回覆後，可補登確認結果。</p></div>${button(ic("plus", "sm") + "補登文件往來", "record", doc.id)}</div><div class="d-actions docs-history-filter"><button type="button" class="d-action" data-doc-action="history-document" aria-pressed="${historyMode === "document"}">收發與修改</button><button type="button" class="d-action" data-doc-action="history-all" aria-pressed="${historyMode === "all"}">全部紀錄</button></div><div class="docs-history">${events.map(item => {
      const replaced = doc.events.some(next => next.supersedesId === item.id);
      const lineage = new Set([item.id]); let prior = item; while (prior?.supersedesId && !lineage.has(prior.supersedesId)) { lineage.add(prior.supersedesId); prior = doc.events.find(entry => entry.id === prior.supersedesId); }
      const related = doc.events.filter(next => lineage.has(next.relatedEventId) && !next.undone && !doc.events.some(last => last.supersedesId === next.id)).at(-1);
      const request = item.requestId && workspaceData[item.projectId]?.tasks.find(work => work.id === item.taskId)?.requests.find(r => r.id === item.requestId);
      const round = request?.rounds?.find(r => r.id === item.roundId);
      let response = "";
      if (item.type === "provided" && !replaced && !item.undone) {
        if (!item.requestId && !related) response = button("記錄退回／確認", "response", doc.id, `data-event="${e(item.id)}"`);
        else if (round?.state === "waiting" && (!round.items?.length || round.items.some(row => !row.response && row.artifacts.some(ref => ref.versionId === item.versionId))) && (request.items || (request.state === "waiting" && request.rounds.at(-1) === round)))
          response = `<button type="button" class="d-action" data-delivery-action="round-reply" data-project="${e(item.projectId)}" data-work="${e(item.taskId)}" data-item="${e(request.id)}" data-round="${e(round.id)}" data-version="${e(item.versionId)}">記錄這次送出的回覆</button>`;
      }
      return `<article class="docs-event ${replaced ? "is-corrected" : ""}"><time>${e(item.date ? dayLabel(item.date) : "日期未記錄")}</time><div><strong>${item.undone ? "已復原：" : ""}${e(labels[item.type] || item.type)}${replaced ? " · 已更正" : ""} ${item.versionId ? `· v${versionNumber(doc, item.versionId)}` : ""}</strong><p>${e([item.person, item.channel, item.projectId && getProject(item.projectId)?.name].filter(Boolean).join(" · "))}</p>${item.note ? `<p>${e(item.note)}</p>` : ""}${item.originalName && item.originalName !== doc.name ? `<small>當時檔名：${e(item.originalName)}</small>` : ""}${related ? `<small>後續：${e(labels[related.type])} · ${e(dayLabel(related.date))}</small>` : ""}${item.recordedAt ? `<small>記錄日 ${e(dayLabel(localISODate(new Date(item.recordedAt)), new Date(item.recordedAt).toTimeString().slice(0, 5)))}</small>` : ""}${item.undone ? `<small>${e([item.undone.actor, deliveryModel.whenOf(item.undone), "復原", item.undone.via && `· 從「${item.undone.via}」`].filter(Boolean).join(" "))}</small>` : ""}${safeURL(item.proofURL) ? `<a href="${e(safeURL(item.proofURL))}" target="_blank" rel="noopener noreferrer">開啟往來／憑證 ${ic("out", "sm")}</a>` : ""}${item.proofDocumentId ? button("開啟憑證", "open", item.proofDocumentId, `data-version="${e(item.proofVersionId || "")}"`) : ""}<div class="docs-event-actions">${item.versionId && available(doc.versions.find(v => v.id === item.versionId)) ? button("開啟當時版本", "open", doc.id, `data-version="${e(item.versionId)}"`) : ""}${response}${!item.requestId && !["legacy", "linked", "unlinked", "renamed"].includes(item.type) && !replaced ? button("更正紀錄", "correct", doc.id, `data-event="${e(item.id)}"`) : ""}</div></div></article>`;
    }).join("") || emptyLine("還沒有收發紀錄。")}</div></section><details class="docs-versions"><summary>版本與原始檔名 · ${doc.versions.length} 版</summary>${doc.versions.map((v, index) => `<div class="w-version"><span>v${index + 1} · ${e(v.name)}${v.id === version?.id ? " · 目前使用" : ""}<small>${e(v.date ? dayLabel(v.date) : "")} ${e(v.note || "")}</small></span>${available(v) ? button("開啟", "open", doc.id, `data-version="${e(v.id)}"`) : `<small>只有檔名，還沒有原檔</small>`}${button("記錄送出這一版", "provide", doc.id, `data-version="${e(v.id)}"`)}</div>`).join("")}</details>`;
  }
  // ---- 桌機：文件庫是一頁（#view=docs），在工作區裡，側欄留著；這一筆瀏覽紀錄記得從哪個案件來、開著哪一份。手機：照舊鋪滿畫面，返回關掉。
  const compact = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)"), isPage = () => library.classList.contains("is-page");
  const remember = () => history.replaceState({ ...history.state, docs: { context: libraryContext, id: selectedId } }, "");
  function sync() {
    const here = uiState.surface === "portfolio" && uiState.view === "docs" && !compact.matches;
    if (!here) { if (isPage()) { library.classList.remove("is-page"); library.close(); document.body.append(library); } return; }
    const { context = {}, id = "" } = history.state?.docs || {};
    if (!isPage()) { if (library.open) library.close(); library.classList.add("is-page"); workspace.append(library); library.setAttribute("open", ""); library.innerHTML = ""; }
    else if (JSON.stringify(context) !== JSON.stringify(libraryContext)) library.innerHTML = "";
    libraryContext = context; selectedId = id; render();
  }
  function openModal() { libraryContext = workspaceManager.fileContext(); library.innerHTML = ""; library.showModal(); }
  // An address of 文件庫 opened on the phone: it lies over 我的任務 there.
  function openAddress() { if (compact.matches && viewOf(location.hash) === "docs" && !library.open) { history.replaceState({ surface: "portfolio", view: "mine" }, "", location.pathname + location.search); openModal(); render(); } }
  // The window crosses the line between the two while it is open: the same document, in the other form.
  compact.addEventListener("change", () => {
    const id = selectedId, context = libraryContext;
    if (compact.matches && isPage()) { uiState.preferredView = uiState.mobilePreferredView = "mine"; history.replaceState({ surface: "portfolio", view: "mine" }, "", location.pathname + location.search); showPortfolioSurface(); openModal(); libraryContext = context; selectedId = id; library.innerHTML = ""; render(); }
    else if (!compact.matches && library.open && !isPage()) { library.close(); openPortfolioView("docs"); libraryContext = context; selectedId = id; library.innerHTML = ""; remember(); render(); }
  });
  function open(id = "") {
    if (compact.matches || topDialog()) { selectedId = id; if (!library.open) openModal(); render(); }
    else { if (!isPage()) openPortfolioView("docs"); selectedId = id; remember(); render(); }
    if (id) { library.querySelector(".docs-detail").scrollTop = 0; const title = library.querySelector(".docs-title h2"); title.setAttribute("tabindex", "-1"); title.focus({ preventScroll: true }); } else library.querySelector(matchMedia("(pointer: coarse)").matches || library.classList.contains("is-empty") ? ".docs-header h2" : "[data-doc-search]")?.focus({ preventScroll: true });
  }
  library.addEventListener("input", event => { if (event.target.matches("[data-doc-search]")) { term = event.target.value; renderList(); } });
  async function intake(files, context = { ...libraryContext }) {
    try { const result = await workspaceManager.storeFiles([...files], context); selectedId = result[0]?.documentId || result[0]?.id || selectedId; if (isPage()) remember(); render(); showToast(context.kind === "task" ? t("say.docToTask") : context.projectId ? t("say.docToCase") : t("say.docToLibrary")); }
    catch (error) { showToast(userMessage(error, { what: t("say.docNotAdded"), next: t("say.pickAgain") })); }
  }
  input.addEventListener("change", () => { const files = [...input.files]; input.value = ""; const context = pendingIntakeContext || { ...libraryContext }; pendingIntakeContext = null; if (files.length) intake(files, context); });
  input.addEventListener("cancel", () => { pendingIntakeContext = null; });
  library.addEventListener("dragover", event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); });
  library.addEventListener("drop", event => { if (event.dataTransfer.files.length) { event.preventDefault(); intake(event.dataTransfer.files); } });
  function choose(projectId, taskId = "") {
    const data = workspaceData[projectId]; if (!data) return;
    const existing = id => data.files.some(file => file.documentId === id && (!taskId || file.workIds.includes(taskId)));
    showForm(t("file.fromLibrary"), tx("say.pickHelp", { name: getProject(projectId).name, name2: taskId ? ` / ${data.tasks.find(t => t.id === taskId)?.title || ""}` : "" }), `<label>${t("say.findDocs")}<input type="search" data-doc-pick-search placeholder="${t("say.pickHint")}"></label><div class="docs-picker">${documentLibrary.documents.filter(doc => !doc.archived).map(doc => `<label class="d-check" data-doc-match="${e(searchText(doc))}"><input type="checkbox" name="documents" value="${e(doc.id)}" ${existing(doc.id) ? "checked disabled" : ""}><span>${e(doc.name)}<small>${e(doc.subject || usageText(doc))}${existing(doc.id) ? ` · ${t("say.picked")}` : ""}</small></span></label>`).join("") || `<p class="d-help">${t("say.libraryEmpty")}</p>`}</div>`, t("say.pickGo"), values => model.mutate(() => values.getAll("documents").forEach(id => model.link(id, projectId, taskId))));
  }
  modal.addEventListener("input", event => { if (event.target.matches("[data-doc-pick-search]")) modal.querySelectorAll("[data-doc-match]").forEach(row => { row.hidden = !row.dataset.docMatch.includes(event.target.value.trim().toLowerCase()); }); });
  function update(doc) {
    const baseVersionId = model.current(doc)?.id;
    if (model.current(doc)?.url && !model.current(doc)?.blobId) return showForm(t("say.updateLink"), t("say.updateLinkHelp"), field(t("say.sourceUrl"), "url", model.current(doc).url, "url") + field(t("say.updateNote"), "note", "", "textarea"), t("say.saveUpdate"), values => model.mutate(() => {
      const live = model.find(doc.id), url = safeURL(val(values, "url"));
      if (!url) throw i18n.error("say.badUrl");
      if (model.current(live)?.id !== baseVersionId) throw i18n.error("say.sourceChanged");
      if (url !== model.current(live).url) { const version = { id: `version-${crypto.randomUUID()}`, name: live.name, url, source: "link", date: localISODate(), note: val(values, "note") }; live.versions.push(version); Object.assign(live, { currentVersionId: version.id, url, date: version.date }); model.event(live, "updated", { note: version.note }); }
    }), true);
    showForm(t("file.update"), tx("say.updateDocHelp", { name: doc.name, n: model.usages(doc.id).length > 1 ? ` · ${t("say.sharedBy", { n: model.usages(doc.id).length })}` : "" }), `${fileField({ label: t("say.updatedFile"), name: "versionFile" })}${field(t("say.changeNote"), "note", "", "textarea")}<details><summary>${t("say.moreSource")}</summary><div class="d-form-fields"><label>${t("say.thisUpdate")}<select name="eventType"><option value="updated">${t("say.iUpdated")}</option><option value="received">${t("say.theyUpdated")}</option></select></label>${field(t("say.actualDate"), "date", localISODate(), "date")}${field(t("say.person"), "person")}</div></details>`, t("say.saveUpdate"), async values => {
      const file = values.get("versionFile"); if (!(file instanceof File) || !file.name) throw i18n.error("say.needUpdated");
      await workspaceManager.storeFiles([file], { documentId: doc.id, baseVersionId, note: val(values, "note"), date: val(values, "date") || localISODate(), person: val(values, "person"), eventType: val(values, "eventType") || "updated" });
      showToast(t("say.docUpdated"));
    });
  }
  function recordForm(doc, kind = "received", versionId = "", related, correction) {
    const v = versionId || correction?.versionId || related?.versionId || model.current(doc).id;
    const kinds = related ? [["returned", t("say.returned")], ["confirmed", t("say.theyConfirmed")]] : [["received", t("say.received")], ["provided", t("say.provided")], ["returned", t("say.returned")], ["confirmed", t("say.theyConfirmed")], ["note", t("done.add")]];
    if (correction && !kinds.some(([key]) => key === correction.type)) kinds.push([correction.type, labels[correction.type] || correction.type]);
    const origin = correction || related;
    const original = origin || {};
    const active = library.open ? libraryContext : workspaceManager.fileContext();
    const contextProject = origin ? original.projectId || "" : active.projectId || "";
    const contextTask = origin ? original.taskId || "" : active.kind === "task" ? active.id : "";
    const work = workspaceData[contextProject]?.tasks.find(task => task.id === contextTask);
    const contacts = [...new Set((work?.requests || []).filter(request => request.state !== "cancelled" && request.direction === (kind === "received" ? "inbound" : "outbound")).map(request => request.person).filter(Boolean))];
    const suggestions = [...new Set([...contacts, work?.owner].filter(Boolean))];
    const person = origin ? original.person || "" : contacts.length === 1 ? contacts[0] : "";
    const contextSummary = contextProject ? `<p class="d-help">${tx("say.loggedIn", { name: getProject(contextProject)?.name || "" })}${work ? ` / ${e(work.title)}` : ""}</p>` : "";
    showForm(correction ? t("say.correctEntry") : kind === "provided" ? t("do.sent") : related ? t("do.reply") : t("say.addEntry"), kind === "provided" ? t("say.provideHelp") : t("say.entryHelp"),
      `${contextSummary}${kind === "provided" ? `<div class="d-actions" data-provision-actions ${available(doc.versions.find(item => item.id === v)) ? "" : "hidden"}>${button(doc.versions.find(item => item.id === v)?.blobId ? t("say.downloadPicked") : t("say.openSource"), "prepare", doc.id)}${navigator.share ? button(t("say.share"), "share", doc.id) : ""}</div>` : ""}${kind === "provided" && !correction ? `<input type="hidden" name="type" value="provided">` : `<label>${t("say.entryKind")}<select name="type">${kinds.map(([value, title]) => `<option value="${value}" ${value === (correction?.type || kind) ? "selected" : ""}>${title}</option>`).join("")}</select></label>`}<label>${t("say.docVersion")}<select name="versionId" ${related ? "disabled" : ""}>${doc.versions.map((version, index) => `<option value="${e(version.id)}" ${version.id === v ? "selected" : ""}>v${index + 1} · ${e(version.name)}</option>`).join("")}</select></label>${field(t("say.actualDate"), "date", correction?.date || localISODate(), "date")}${field(t("say.personOptional"), "person", person).replace('name="person"', 'name="person" list="docs-known-people"')}<datalist id="docs-known-people">${suggestions.map(name => `<option value="${e(name)}"></option>`).join("")}</datalist>${field(t("say.noteOptional"), "note", correction?.note || "", "textarea")}<details><summary>${t("say.channelMore")}</summary><div class="d-form-fields">${field(t("say.channel"), "channel", original.channel || "")}<label>${t("say.usedIn")}<select name="projectId"><option value="">${t("say.notSet")}</option>${topologyProjects.map(project => `<option value="${e(project.id)}" ${project.id === contextProject ? "selected" : ""}>${e(project.name)}</option>`).join("")}</select></label>${field(t("say.proofUrl"), "proofURL", correction?.proofURL || "", "url")}${fileField({ label: t("say.proofFile"), name: "proofFile" })}</div></details>`, t("say.saveEntry"), async values => {
      const date = val(values, "date") || localISODate(), selectedVersion = related?.versionId || val(values, "versionId"), type = val(values, "type"), proofURL = val(values, "proofURL");
      if (date > localISODate() || !parseDueValue(date)) throw i18n.error("say.badDate");
      if (related && date < related.date) throw i18n.error("say.replyBeforeSent");
      if (proofURL && !safeURL(proofURL)) throw i18n.error("say.proofHttp");
      if (!kinds.some(([value]) => value === type)) throw i18n.error("say.badKind");
      const proof = values.get("proofFile");
      const write = proofDoc => {
        const live = model.find(doc.id);
        const projectId = val(values, "projectId"), taskId = projectId === contextProject && workspaceData[contextProject]?.tasks.some(task => task.id === contextTask) ? contextTask : "";
        if (projectId) model.link(live.id, projectId, taskId);
        model.event(live, type, { date, versionId: selectedVersion, person: val(values, "person"), channel: val(values, "channel"), note: val(values, "note"), projectId, taskId, proofURL: safeURL(proofURL), proofDocumentId: proofDoc?.id || correction?.proofDocumentId || "", proofVersionId: proofDoc ? model.current(proofDoc).id : correction?.proofVersionId || "", relatedEventId: related?.id || correction?.relatedEventId || "", supersedesId: correction?.id || "", verification: "manual" });
      };
      // The proof and the entry are one write: a failure must not leave the proof behind in the library.
      if (proof instanceof File && proof.name) await workspaceManager.storeFiles([proof], {}, ([proofDoc]) => write(proofDoc));
      else model.mutate(() => write(null));
      showToast(t("say.historyUpdated"));
    }, Boolean(correction));
    modal.dataset.version = v;
    if (!origin) {
      let suggestedPerson = person;
      const typeField = modal.querySelector('[name="type"]'), personField = modal.querySelector('[name="person"]');
      typeField.addEventListener("change", () => {
        const people = [...new Set((work?.requests || []).filter(request => request.state !== "cancelled" && request.direction === (typeField.value === "received" ? "inbound" : "outbound")).map(request => request.person).filter(Boolean))];
        const next = people.length === 1 ? people[0] : "";
        if (personField.value === suggestedPerson) personField.value = next;
        suggestedPerson = next;
        modal.querySelector('#docs-known-people').innerHTML = [...new Set([...people, work?.owner].filter(Boolean))].map(name => `<option value="${e(name)}"></option>`).join("");
      });
    }
    const versionSelect = modal.querySelector('[name="versionId"]');
    versionSelect.addEventListener("change", () => {
      const actions = modal.querySelector("[data-provision-actions]"), chosen = doc.versions.find(item => item.id === versionSelect.value);
      if (actions) { actions.hidden = !available(chosen); actions.querySelector('[data-doc-action="prepare"]').textContent = chosen?.blobId ? t("say.downloadPicked") : t("say.openSource"); }
    });
  }
  async function openVersion(doc, versionId, download = false) {
    const version = versionId ? doc.versions.find(v => v.id === versionId) : model.current(doc);
    if (!version) throw i18n.error("say.entryVersionGone");
    if (version.blobId) return workspaceManager.accessFile(doc.id, version.id, download);
    if (safeURL(version.url)) { const a = document.createElement("a"); a.href = safeURL(version.url); a.target = "_blank"; a.rel = "noopener noreferrer"; a.click(); return; }
    throw i18n.error("say.nameOnlyHint");
  }
  document.addEventListener("click", async event => {
    const control = event.target.closest("[data-doc-action]"); if (!control || control.disabled) return;
    const action = control.dataset.docAction, doc = model.find(control.dataset.document);
    try {
      if (action === "history-document" || action === "history-all") { historyMode = action === "history-all" ? "all" : "document"; return render(); }
      if (action === "library") return open();
      if (action === "close") return library.close();
      if (action === "list") { selectedId = ""; if (isPage()) remember(); return render(); }
      if (action === "clear-search") { term = ""; const search = library.querySelector("[data-doc-search]"); search.value = ""; search.focus(); return renderList(); }
      if (action === "add") { pendingIntakeContext = { ...libraryContext }; return input.click(); }
      if (action === "choose") return choose(control.dataset.project || uiState.projectId, control.dataset.work || "");
      if (action === "case") { if (!isPage()) library.close(); return openProjectRoom(control.dataset.project, "files", true, control.dataset.file); }
      if (action === "source") {
        const context = { ...libraryContext };
        return showForm(t("say.addSource"), contextLabel() ? tx("say.sourceGoesTo", { name: contextLabel() }) : t("say.sourceAlone"), field(t("say.sourceUrl"), "url", "", "url") + field(t("say.nameOptional"), "name"), t("say.addSourceGo"), values => model.mutate(() => {
          const item = model.source({ ...context, url: val(values, "url"), name: val(values, "name") }); selectedId = item.documentId || item.id; if (isPage()) remember();
        }));
      }
      if (!doc) throw i18n.error("say.docGone");
      if (action === "select") return open(doc.id);
      if (action === "update") return update(doc);
      if (action === "open") return await openVersion(doc, control.dataset.version);
      if (action === "provide") return recordForm(doc, "provided", control.dataset.version);
      if (action === "record") return recordForm(doc);
      if (action === "response") return recordForm(doc, "returned", "", doc.events.find(item => item.id === control.dataset.event));
      if (action === "correct") return recordForm(doc, doc.events.find(item => item.id === control.dataset.event).type, "", null, doc.events.find(item => item.id === control.dataset.event));
      if (action === "prepare") return await openVersion(doc, modal.querySelector('[name="versionId"]').value, true);
      if (action === "share") {
        const version = doc.versions.find(v => v.id === modal.querySelector('[name="versionId"]').value);
        if (version.blobId) { const body = await workspaceManager.readBody(version.blobId); if (!body?.blob) throw i18n.error("say.docFileMissing"); const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await body.blob.arrayBuffer()))].map(n => n.toString(16).padStart(2, "0")).join(""); if (version.sha256 && digest !== version.sha256) throw i18n.error("say.shareStopped"); const file = new File([body.blob], version.name, { type: body.type }); if (!navigator.canShare?.({ files: [file] })) throw i18n.error("say.cantShare"); await navigator.share({ files: [file], title: doc.name }); }
        else if (safeURL(version.url)) await navigator.share({ url: safeURL(version.url), title: doc.name });
        return;
      }
      if (action === "edit") return showForm(t("say.docInfo"), t("say.docInfoHelp"), field(t("say.docName"), "name", doc.name) + field(t("say.docSubject"), "subject", doc.subject || "") + field(t("say.remarkOptional"), "note", doc.note || "", "textarea"), t("say.saveInfo"), values => model.mutate(() => { const name = val(values, "name"); if (!name) throw i18n.error("say.needDocName"); const live = model.find(doc.id); live.aliases = [...new Set([...live.aliases, live.name, name])]; live.name = name; live.subject = val(values, "subject"); live.note = val(values, "note"); model.event(live, "renamed", { note: "更新顯示名稱或文件資訊" }); }), true);
      if (action === "link") return showForm(t("say.shareCases"), t("say.shareCasesHelp"), `<div class="docs-picker">${topologyProjects.map(project => { const exists = model.usages(doc.id).some(use => use.projectId === project.id); return `<label class="d-check"><input type="checkbox" name="projects" value="${e(project.id)}" ${exists ? "checked disabled" : ""}><span>${e(project.name)}${exists ? ` · ${t("say.picked")}` : ""}</span></label>`; }).join("")}</div>`, t("say.shareGo"), values => model.mutate(() => values.getAll("projects").forEach(id => model.link(doc.id, id))));
    } catch (error) { if (error.name !== "AbortError") showToast(userMessage(error, { what: t("say.docNotDone"), impact: t("say.docSame") })); }
  });
  deleteEvidence = function(fileId) {
    const projectId = uiState.projectId, data = workspaceData[projectId], file = data?.files.find(item => item.id === fileId);
    if (!file) return;
    if (data.tasks.some(task => workUsesFile(task, fileId))) return showToast(t("say.docInUse"));
    try {
      const position = data.files.indexOf(file), docId = file.documentId, name = file.name; let entry;
      model.mutate(() => {
        data.files.splice(position, 1); model.event(model.find(docId), "unlinked", { projectId, note: "移出案件，文件與歷史仍保留" });
        // Its own record in the case, with what the case knew of it, so that it can be put back from there as well.
        entry = deliveryModel.record(data, null, said("stored.fileOut", { x: name }), said("stored.fileStays"), { kind: "note", undo: { file: { file: JSON.parse(JSON.stringify(file)), index: position } } });
      });
      showToast(t("say.docOffCase", { name }), { label: t("common.undo"), run: () => deliveryModel.takeBack(projectId, entry.id) });
    } catch (error) { showToast(userMessage(error, { what: t("say.docStillCase") })); }
  };
  const previousRefresh = refreshProjectDataSurface;
  refreshProjectDataSurface = function(...args) { model.sync(); const result = previousRefresh(...args); render(); return result; };
  
  window.documentUI = { open, sync, openAddress, choose, render, recordForm, update };
})();
