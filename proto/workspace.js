/* Project lifecycle, local attachment bodies, and portable backup transactions. */
(() => {
  "use strict";
  const e = escapeHTML;
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const clone = value => JSON.parse(JSON.stringify(value));
  const undoKey = window.exampleWorkspace ? "personal-assistant-examples-before-restore" : "personal-assistant-before-restore-v6";
  const snapshot = () => documentModel.snapshot();
  const activity = (data, title, detail = "", taskId = "", more = {}) => {
    const entry = { id: uid("activity"), kind: "note", ...recordText(title, detail), taskId, date: localISODate(), at: new Date().toISOString(), actor: appSettings.me(), via: deliveryModel.place(), ...more };
    data.activity.unshift(entry);
    const task = data.tasks.find(item => item.id === taskId);
    if (task) { task.history ||= []; task.history.unshift({ ...entry }); }
  };
  function persist() { if (!saveWorkspaceData()) throw new Error(workspaceSaveError || t("say.storeFull")); }
  function install(state) {
    const definitions = state.projects.map(projectDefinition);
    topologyProjects.splice(0, topologyProjects.length, ...definitions);
    documentModel.restore(state);
    Object.values(workspaceData).forEach(deliveryModel.normalize);
  }
  // Rows of a sent list carry itemId instead of an id of their own.
  const identity = item => item && typeof item === "object" ? item.id ?? item.itemId : null;
  // Put saved values back into the live objects (matched by id) instead of replacing them,
  // so an open form that still holds a work, request or step keeps pointing at current data.
  function restoreInto(live, saved) {
    if (Array.isArray(saved)) {
      const pool = new Map((Array.isArray(live) ? live : []).filter(item => identity(item) != null).map(item => [identity(item), item]));
      const next = saved.map(item => identity(item) != null && pool.has(identity(item)) ? restoreInto(pool.get(identity(item)), item) : item);
      if (!Array.isArray(live)) return next;
      live.length = 0; live.push(...next); return live;
    }
    if (saved && typeof saved === "object") {
      const target = live && typeof live === "object" && !Array.isArray(live) ? live : {};
      for (const key of Object.keys(target)) if (!Object.hasOwn(saved, key)) delete target[key];
      for (const [key, value] of Object.entries(saved)) target[key] = restoreInto(target[key], value);
      return target;
    }
    return saved;
  }
  function rollback(state) {
    const target = JSON.parse(JSON.stringify(state));
    topologyProjects.splice(0, topologyProjects.length, ...target.projects.map(projectDefinition));
    documentLibrary.documents = target.documentLibrary?.documents || [];
    if (target.deletionLog) deletionLog.splice(0, deletionLog.length, ...target.deletionLog);
    // Taken out and put back in the saved order, so what is stored next is byte for byte what it was.
    const live = { ...workspaceData };
    for (const id of Object.keys(workspaceData)) delete workspaceData[id];
    for (const [id, saved] of Object.entries(target.workspaceData)) workspaceData[id] = restoreInto(live[id], saved);
    documentModel.hydrate(workspaceData);
    Object.values(workspaceData).forEach(deliveryModel.normalize);
  }
  function transact(change) {
    const before = snapshot();
    try { const result = change(); persist(); refreshProjectDataSurface(); return result; }
    catch (error) { rollback(before); refreshProjectDataSurface(); throw error; }
  }
  // Adds the case to memory only: for a caller that has more to change and stores all of it once.
  function addProject({ name, goal, criteria = "", due = "", color = "#83e8d3" }) {
    if (!String(name || "").trim() || !String(goal || "").trim()) throw i18n.error("say.needCaseBoth");
    const project = projectDefinition({ id: uid("project"), name, color, isSample: false });
    topologyProjects.push(project);
    const data = emptyWorkspaceData();
    data.goal = { title: goal.trim(), criteria, acceptedAt: "", result: "" };
    data.deadlineDate = normalizeDateValue(due);
    workspaceData[project.id] = data;
    deliveryModel.normalize(data);
    activity(data, said("stored.caseAdd"), listOf([project.name, project.name !== data.goal.title && data.goal.title], "slash"));
    return project;
  }
  const createProject = values => transact(() => addProject(values));
  function renameProject(id, name) {
    const project = getProject(id), nextName = String(name || "").trim();
    if (!project || !nextName) throw i18n.error("say.needCaseName");
    const previous = project.name; if (nextName === previous) return previous; // the same name: nothing is stored or written down
    transact(() => {
      project.name = nextName; const change = changed("", previous, nextName);
      activity(workspaceData[id], said("stored.caseRename"), change.piece, "", change.more);
      // Cases extended from this one remember it by id; the name they show follows the rename.
      for (const other of Object.values(workspaceData)) if (other?.origin?.projectId === id) other.origin.name = nextName;
    });
    return previous;
  }
  function archiveProject(id) {
    const data = workspaceData[id]; if (!data || data.lifecycle === "archived") return;
    transact(() => {
      data.archivedFrom = data.lifecycle; data.lifecycle = "archived"; data.archivedAt = new Date().toISOString();
      activity(data, said("stored.caseArchive"), said("stored.caseArchiveText"));
    });
    if (uiState.focusProjectId === id) uiState.focusProjectId = null;
  }
  // Gone for good. Only an archived case can be deleted, and the caller must have typed its exact name.
  function deleteProject(id, typedName) {
    const project = getProject(id), data = workspaceData[id];
    if (!project || !data) throw i18n.error("say.caseMissing");
    if (data.lifecycle !== "archived") throw i18n.error("say.archiveFirst");
    if (String(typedName || "").trim() !== project.name) throw i18n.error("say.nameDiffers");
    transact(() => {
      topologyProjects.splice(topologyProjects.indexOf(project), 1);
      delete workspaceData[id];
      // Its own records go with it, so this one is kept outside: only the name, never what was in it.
      deletionLog.unshift({ id: uid("deletion"), kind: "case", actor: appSettings.me(), title: "永久刪除案件", detail: project.name, projectId: id, date: localISODate(), at: new Date().toISOString(), via: "管理案件" });
    });
    if (uiState.focusProjectId === id) uiState.focusProjectId = null;
  }
  const named = (label, names) => names.length ? label + names.join("、") : "";
  const restoreRecord = (more, detail) => ({ id: uid("restore"), kind: "restore", actor: appSettings.me(), title: "還原備份", detail, projectId: "", date: localISODate(), at: new Date().toISOString(), via: "設定", ...more });
  function restoreProject(id) {
    const data = workspaceData[id]; if (!data || data.lifecycle !== "archived") return;
    transact(() => {
      data.lifecycle = ["active", "paused", "completed"].includes(data.archivedFrom) ? data.archivedFrom : "active";
      data.archivedAt = ""; activity(data, said("stored.caseRestore"), said("stored.caseRestoreText"));
    });
  }

  let databasePromise;
  function database() {
    if (!databasePromise) databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(window.exampleWorkspace ? "personal-assistant-example-attachments" : "personal-assistant-attachments", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("bodies", { keyPath: "id" });
      request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
      request.onerror = () => { databasePromise = null; reject(i18n.error("say.noDatabase")); };
      request.onblocked = () => reject(i18n.error("say.databaseBusy"));
    });
    return databasePromise;
  }
  async function readBody(id) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const request = db.transaction("bodies", "readonly").objectStore("bodies").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(i18n.error("say.docUnreadable"));
    });
  }
  async function writeBodies(records) {
    if (!records.length) return;
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("bodies", "readwrite");
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(i18n.error("say.docNotStored"));
      transaction.onabort = () => reject(i18n.error("say.docStopped"));
      try { records.forEach(record => transaction.objectStore("bodies").add(record)); }
      catch { transaction.abort(); reject(i18n.error("say.docsNotStored")); }
    });
  }
  async function removeBodies(ids) {
    if (!ids.length) return;
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("bodies", "readwrite");
      ids.forEach(id => transaction.objectStore("bodies").delete(id));
      transaction.oncomplete = resolve; transaction.onerror = reject;
    });
  }
  async function hash(blob) {
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  }
  function base64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onerror = () => reject(i18n.error("say.fileUnreadable"));
      reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.readAsDataURL(blob);
    });
  }
  let uploadContext = null;
  function fileContext() {
    const data = uiState.surface === "project" && workspaceData[uiState.projectId];
    if (!data) return {};
    const task = uiState.projectTab === "board" && data.tasks.find(item => item.id === uiState.focusRecordId);
    return { projectId: uiState.projectId, kind: task ? "task" : "project", id: task ? task.id : null };
  }
  chooseEvidenceFiles = function(kind, id = null) {
    const current = fileContext();
    if (!kind) { kind = current.kind || "project"; id = current.id || null; }
    uploadContext = { projectId: uiState.projectId, kind, id };
    evidenceTarget = { kind, id }; evidenceInput.click();
  };
  evidenceInput.addEventListener("cancel", () => { uploadContext = null; evidenceTarget = { kind: "project", id: null }; });
  let uploadQueue = Promise.resolve();
  function storeFiles(files, context = {}, onStored) {
    const selected = Array.from(files), target = { ...context };
    const result = uploadQueue.then(() => storeFilesNow(selected, target, onStored));
    uploadQueue = result.catch(() => {});
    return whileSaving(result);
  }
  async function storeFilesNow(files, context, onStored) {
    const selected = Array.from(files), projectId = context.projectId;
    const data = workspaceData[projectId];
    if (projectId && !data) throw i18n.error("say.caseGoneCheck");
    if (!selected.length) return [];
    if ((context.fileId || context.documentId) && selected.length !== 1) throw i18n.error("say.oneFile");
    if (workspaceLoadError) throw new Error(workspaceLoadError);
    const records = [];
    for (const file of selected) records.push({ id: uid("blob"), name: file.name, type: file.type || "application/octet-stream", size: file.size, sha256: await hash(file), blob: file, createdAt: new Date().toISOString() });
    const newRecords = [];
    for (const record of records) {
      const stored = documentLibrary.documents.flatMap(doc => doc.versions).find(version => version.sha256 === record.sha256 && version.blobId);
      const sameBatch = newRecords.find(item => item.sha256 === record.sha256);
      const body = stored ? await readBody(stored.blobId) : null;
      if (body && await hash(body.blob) === record.sha256) record.id = stored.blobId;
      else if (sameBatch) record.id = sameBatch.id;
      else newRecords.push(record);
    }
    await writeBodies(newRecords);
    if (projectId && workspaceData[projectId] !== data) {
      await removeBodies(newRecords.map(record => record.id));
      throw i18n.error("say.caseReloaded");
    }
    const before = snapshot();
    let results;
    try {
      results = documentModel.ingest(records, context);
      if (data && !context.quiet) results.forEach(file => activity(data, said("stored.fileKept", { x: file.name }), said("stored.fileKeptText"), context.kind === "task" ? context.id : context.kind === "issue" ? data.issues.find(issue => issue.id === context.id)?.taskId || "" : ""));
      onStored?.(results);
      persist();
    } catch (error) {
      rollback(before); // the same live objects, so the form that asked can simply be sent again
      await removeBodies(newRecords.map(record => record.id)).catch(() => {});
      throw error;
    }
    refreshProjectDataSurface();
    return results;
  }
  addEvidenceFiles = async function(files) {
    const selected = Array.from(files);
    const context = uploadContext || { projectId: uiState.projectId, ...evidenceTarget };
    uploadContext = null;
    context.kind ||= evidenceTarget.kind || "project"; context.id ||= evidenceTarget.id;
    if (!selected.length) return;
    showToast(t("say.storing", { n: selected.length }));
    try { await storeFiles(selected, context); showToast(context.kind === "task" ? t("say.storedTask", { n: selected.length }) : t("say.storedCase", { n: selected.length })); }
    catch (error) { showToast(userMessage(error, { what: t("say.docNotAdded"), next: t("say.pickAgain") })); }
    evidenceTarget = { kind: "project", id: null };
  };
  // Drop events must use the surface they actually landed on, not an old file-picker target.
  document.addEventListener("drop", event => { if (event.target.closest(".evidence-drop")) uploadContext = null; }, true);
  const safeURL = value => { try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.href : ""; } catch { return ""; } };
  function fileActions(file, version = documentModel.current(file)) {
    if (version?.blobId) return `<button type="button" class="d-action" data-workspace-action="open-file" data-file="${e(file.id)}" data-version="${e(version.id)}">${t("file.open")}</button><button type="button" class="d-action" data-workspace-action="download-file" data-file="${e(file.id)}" data-version="${e(version.id)}">${t("file.download")}</button>`;
    if (safeURL(version?.url)) return `<a href="${e(safeURL(version.url))}" target="_blank" rel="noopener noreferrer">${t("file.source")} ${ic("out", "sm")}</a>`;
    return `<small>${t("file.nameOnly")}</small>`;
  }
  let activePreview = null;
  async function accessFile(fileId, versionId, download = false, trigger = document.activeElement) {
    const context = trigger?.dataset?.previewContext;
    if (trigger && !trigger.isConnected) trigger = document.activeElement; // picked in a menu, which is gone by now: the button that opened the menu has the focus again
    const data = workspaceData[uiState.projectId];
    const file = data?.files.find(item => item.id === fileId) || documentModel.find(fileId);
    const version = versionId ? file?.versions.find(item => item.id === versionId) : documentModel.current(file);
    if (!version) throw i18n.error("say.versionMissing");
    if (!version.blobId && safeURL(version.url)) return void window.open(safeURL(version.url), "_blank", "noopener"); // a record names links as well
    if (!version.blobId) throw i18n.error("say.sourceOnly");
    const route = location.href;
    const record = await readBody(version.blobId);
    if (!record?.blob) throw i18n.error("say.originalMissing");
    if (await hash(record.blob) !== version.sha256) throw i18n.error("say.docDiffers");
    const mime = String(record.type || "").split(";")[0].trim().toLowerCase();
    const previewable = /^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain|audio\/[\w.+-]+|video\/[\w.+-]+)$/.test(mime);
    if (download || !previewable) {
      const url = URL.createObjectURL(record.blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = version.name; anchor.click();
      if (!download) showToast(t("say.noPreview", { name: version.name }));
      setTimeout(() => URL.revokeObjectURL(url),60000);
      return;
    }
    if (location.href !== route || (trigger && !trigger.isConnected) || activePreview?.open) return;
    const work = data?.tasks.find(work=>work.id===uiState.focusRecordId);
    const source = trigger?.closest(".docs-library") ? t("nav.docs") :
      [getProject(uiState.projectId)?.name,context || work?.title].filter(Boolean).join(" / ");
    const back = (trigger?.closest(".rl-item") || trigger?.closest(".d-dialog")?.querySelector('[name="rowState"]')) ? t("mob.toListItem") : trigger?.closest(".d-work-detail") ? t("say.backToTask") : t("say.closePreview");
    const preview = document.createElement("dialog");
    preview.className = "w-file-preview";
    preview.setAttribute("aria-labelledby","file-preview-name");
    const versionLabel = "v" + (file.versions.findIndex(v=>v.id===version.id)+1);
    preview.innerHTML = `<header><div><small>${e(source)}</small><h2 id="file-preview-name">${e(version.name)}</h2><span>${e(versionLabel)}${version.date ? " · "+e(dayLabel(version.date)) : ""}</span></div><button type="button" class="dialog-close" data-preview-close autofocus aria-label="${back}" title="${back}">${ic("close")}</button></header><div class="w-preview-body"></div><footer><a download="${e(version.name)}">${t("say.downloadThis")}</a></footer>`;
    const url = URL.createObjectURL(record.blob.slice(0,record.blob.size,mime));
    preview.querySelector("a").href = url;
    const body = preview.querySelector(".w-preview-body");
    const fileTag = mime === "text/plain" ? "pre" : mime === "application/pdf" ? "iframe" : mime.startsWith("image/") ? "img" : mime.split("/")[0];
    const viewer = document.createElement(fileTag);
    if (fileTag === "pre") viewer.textContent = await record.blob.text();
    else {
      if (fileTag === "iframe") viewer.title = version.name;
      if (fileTag === "img") viewer.alt = version.name;
      if (fileTag === "audio" || fileTag === "video") viewer.controls = true;
      viewer.src = url;
    }
    if (location.href !== route || (trigger && !trigger.isConnected) || activePreview?.open) { URL.revokeObjectURL(url); return; }
    body.append(viewer);
    preview.querySelector("[data-preview-close]").onclick = () => preview.close();
    preview.addEventListener("close",()=>{
      URL.revokeObjectURL(url); preview.remove();
      if (activePreview === preview) activePreview = null;
      if (trigger?.isConnected && route === location.href) trigger.focus({preventScroll:true});
    },{once:true});
    document.body.append(preview);
    activePreview = preview;
    preview.showModal();
  }
  window.addEventListener("popstate",()=>{if(activePreview?.open) activePreview.close();});
// i18n:start
  function renderFile(file, data, compact = false, extra = "") {
    const version = documentModel.current(file);
    const consumers = (file.workIds || []).map(id => data.tasks.find(task => task.id === id)?.title).filter(Boolean);
    const submitted = data.tasks.some(task => workUsesFile(task, file.id));
    return `<article class="${compact ? "d-evidence" : "evidence-item"}" data-record-target="${e(file.id)}"><div class="w-file-identity"><button type="button" class="d-context-link" data-doc-action="select" data-document="${e(file.documentId)}"><strong>${e(file.name)}</strong><small>${t("file.trail")}</small></button><small>${e(i18n.constant(file.size) || t("file.sourceDoc"))} · ${t("file.versions", { n: file.versions.length })} · ${consumers.length ? e(consumers.join(t("list.comma"))) : e(evidenceContextLabel(data, file))}</small></div><div class="w-file-actions">${fileActions(file, version)}<button type="button" class="d-action" data-workspace-action="file-version" data-file="${e(file.id)}">${t("file.update")}</button><button type="button" class="d-action" data-doc-action="provide" data-document="${e(file.documentId)}">${t("file.provide")}</button>${!compact && !submitted ? `<button type="button" class="d-action" data-delete-evidence="${e(file.id)}">${t("file.removeCase")}</button>` : ""}${extra}</div>${file.versions.length > 1 ? `<details><summary>${t("file.showVersions", { n: file.versions.length })}</summary>${file.versions.map((item, index) => `<div class="w-version"><span>v${index + 1} · ${e(item.name)}<small>${e(item.date ? dayLabel(item.date) : "")} ${e(item.note || "")}</small></span><div class="w-file-actions">${fileActions(file, item)}</div></div>`).join("")}</details>` : ""}${submitted && !compact ? `<small>${t("file.inUse")}</small>` : ""}</article>`;
  }
  renderEvidenceItem = (file, data) => renderFile(file, data);
  // 任務文件 on the task page: one row a document. Its name opens it; its history and the rest are behind 「⋯」. Files can be dropped anywhere on the page.
  function taskFiles(project, data, task, frozen = false) {
    const files = data.files.filter(file => file.workIds?.includes(task.id) || file.linkedType === "task" && file.linkedId === task.id);
    if (!files.length) return "";
    const rows = files.map(file => {
      const version = documentModel.current(file), link = !version?.blobId && safeURL(version?.url), others = (file.workIds || []).filter(id => id !== task.id).length, at = `data-file="${e(file.id)}" data-version="${e(version?.id || "")}"`;
      const about = [version?.blobId || link ? i18n.constant(file.size) || t("file.sourceDoc") : t("file.nameOnly"), t("file.versions", { n: file.versions.length }), others && t("task.docShared", { n: others + 1 })].filter(Boolean).join(" · ");
      const open = version?.blobId ? `<button type="button" class="nm" data-workspace-action="open-file" ${at} title="${e(file.name)}">${e(file.name)}</button>` : link ? `<a class="nm" href="${e(link)}" target="_blank" rel="noopener noreferrer" title="${e(file.name)}">${e(file.name)}</a>` : `<button type="button" class="nm" data-doc-action="select" data-document="${e(file.documentId)}" title="${e(file.name)}">${e(file.name)}</button>`;
      return `<div class="fr" data-record-target="${e(file.id)}">${ic(link ? "out" : "docs")}${open}<small>${e(about)}</small>${version?.blobId ? `<button type="button" class="ib" data-workspace-action="download-file" ${at} aria-label="${tx("task.downloadThat", { name: file.name })}" title="${t("file.download")}">${ic("download")}</button>` : ""}${frozen ? "" : `<button type="button" class="ib" data-delivery-action="part-menu" data-part="file" data-work="${e(task.id)}" data-item="${e(file.id)}" data-menu-key="file/${e(file.id)}" aria-label="${tx("row.more", { name: file.name })}" title="${t("row.moreTip")}" aria-haspopup="menu" aria-expanded="false">${ic("more")}</button>`}</div>`;
    }).join("");
    return `<section class="sec d-files" data-work-section="files"><header><h2>${t("say.taskDocs")} <i>${files.length}</i></h2>${frozen ? "" : `<span class="rt0"><button type="button" class="ad" data-delivery-action="part-menu" data-part="docs" data-work="${e(task.id)}" data-menu-key="docs" aria-haspopup="menu" aria-expanded="false">${ic("plus")}${t("rec.addDoc")}</button></span>`}</header>${rows}</section>`;
  }
  renderProjectFiles = function(data) {
    return `<div class="project-surface w-files-surface"><div class="surface-heading"><div><h2>${t("tab.files")}</h2><p>${t("file.intro")}</p></div><div class="surface-actions"><button type="button" class="secondary-action" data-doc-action="choose">${t("file.fromLibrary")}</button><button type="button" class="secondary-action" data-action="open-link">${t("rec.addLink")}</button><button type="button" class="primary-action" data-action="choose-files">${t("rec.addDoc")}</button></div></div><button type="button" class="evidence-drop w-drop-zone" data-action="choose-files"><strong>${t(matchMedia("(pointer: coarse)").matches ? "file.choose" : "file.drop")}</strong><span>${t("file.dropText")}</span></button><div class="evidence-list w-evidence-library">${data.files.map(file => renderFile(file, data)).join("") || emptyLine(t("file.noneYet"))}</div></div>`;
  };
// i18n:end

  function bodyReferences(data, library = documentLibrary) {
    const ids = new Map();
    library.documents.forEach(doc => doc.versions.forEach(version => { if (version.blobId) ids.set(version.blobId, version); }));
    Object.values(data).forEach(project => project.files.forEach(file => (file.versions || []).forEach(version => {
      if (version.blobId) ids.set(version.blobId, version);
    })));
    return ids;
  }
  async function buildBackup() {
    const state = snapshot(), attachments = [];
    for (const [id, version] of bodyReferences(state.workspaceData, state.documentLibrary)) {
      const body = await readBody(id);
      if (!body?.blob) throw i18n.error("error.exportMissing", { name: version.name });
      const checksum = await hash(body.blob);
      if (version.sha256 && checksum !== version.sha256) throw i18n.error("error.exportChanged", { name: version.name });
      attachments.push({ id, name: body.name, type: body.type, size: body.blob.size, sha256: checksum, data: await base64(body.blob) });
    }
    return { format: "personal-assistant.bundle", schemaVersion: 6, exportedAt: new Date().toISOString(), ...state, attachments };
  }
  async function prepareImport(file) {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { throw i18n.error("error.notBackup"); }
    if (Number(parsed.schemaVersion || parsed.version || 0) > 6) throw i18n.error("error.newer");
    const incoming = parsed.workspaceData || parsed;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) throw i18n.error("error.noCases");
    const definitions = Array.isArray(parsed.projects) ? parsed.projects : Object.keys(incoming).map(id => {
      const known = getProject(id);
      if (!known) throw i18n.error("say.backupNoName", { x: id });
      return { id, name: known.name, color: known.color, isSample: known.isSample !== false };
    });
    const projects = definitions.map(projectDefinition);
    if (new Set(projects.map(project => project.id)).size !== projects.length) throw i18n.error("say.backupSameCase");
    if (Object.keys(incoming).some(id => !projects.some(project => project.id === id))) throw i18n.error("say.backupNoCase");
    const imported = {}, library = clone(parsed.documentLibrary || { documents: [] });
    documentModel.validate(library);
    for (const project of projects) {
      const candidate = incoming[project.id];
      if (!candidate || !["tasks", "issues", "decisions", "files", "activity"].every(key => Array.isArray(candidate[key]))) throw i18n.error("say.backupCasePart", { name: project.name });
      imported[project.id] = migrateProjectData(project, clone(candidate), emptyWorkspaceData());
      documentModel.hydrate({ [project.id]: imported[project.id] }, library);
      deliveryModel.normalize(imported[project.id]);
      const data = imported[project.id];
      if (new Set(data.tasks.map(task => task.id)).size !== data.tasks.length || new Set(data.files.map(item => item.id)).size !== data.files.length) throw i18n.error("say.backupCaseDouble", { name: project.name });
    }
    const deletions = readDeletions(parsed.deletionLog);
    if (!projects.length && !library.documents.length && !deletions.length) throw i18n.error("error.nothingInside");
    const records = [], seen = new Set();
    if (parsed.attachments != null && !Array.isArray(parsed.attachments)) throw i18n.error("say.backupDocs");
    for (const entry of parsed.attachments || []) {
      if (!entry || typeof entry.id !== "string" || seen.has(entry.id) || typeof entry.data !== "string" || !/^[a-f0-9]{64}$/i.test(entry.sha256 || "")) throw i18n.error("say.backupDocIds");
      seen.add(entry.id);
      let bytes;
      try { bytes = Uint8Array.from(atob(entry.data), char => char.charCodeAt(0)); } catch { throw i18n.error("say.backupDocBroken", { name: entry.name }); }
      const blob = new Blob([bytes], { type: entry.type || "application/octet-stream" });
      if (blob.size !== entry.size || await hash(blob) !== entry.sha256) throw i18n.error("error.fileChanged", { name: entry.name });
      records.push({ id: entry.id, blob, name: entry.name, type: blob.type, size: blob.size, sha256: entry.sha256, createdAt: new Date().toISOString() });
    }
    for (const [id, version] of bodyReferences(imported, library)) {
      const record = records.find(item => item.id === id);
      if (!record || version.sha256 && record.sha256 !== version.sha256) throw i18n.error("error.fileMissing", { name: version.name });
    }
    return { projects, workspaceData: imported, documentLibrary: library, deletionLog: deletions, records, fileName: file.name };
  }
  // The case already here that this backup case is "the same one": same id, or a copy that an earlier import made from it.
  function existingFor(project) {
    if (getProject(project.id)) return { id: project.id, how: "same" };
    const copy = Object.keys(workspaceData).find(id => workspaceData[id]?.importedFrom?.projectId === project.id && getProject(id));
    return copy ? { id: copy, how: "copy" } : null;
  }
  // forced: old id -> the id it must keep (the case being overwritten); every other id becomes a fresh one.
  function remapEntities(data, forced = new Map()) {
    const ids = new Map();
    function collect(value) {
      if (!value || typeof value !== "object") return;
      if (!Array.isArray(value) && typeof value.id === "string") ids.set(value.id, forced.get(value.id) || uid("copy"));
      Object.values(value).forEach(collect);
    }
    function rewrite(value) {
      if (typeof value === "string") return ids.get(value) || value;
      if (Array.isArray(value)) return value.map(rewrite);
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [ids.get(key) || key, rewrite(item)]));
      return value;
    }
    collect(data); return rewrite(data);
  }
  const now2 = () => new Date().toISOString();
  async function applyImport(prepared, mode = "copy") {
    if (!["copy", "replace"].includes(mode)) throw i18n.error("error.pickMode");
    const blobs = new Map(), records = [];
    for (const record of prepared.records) {
      const known = documentLibrary.documents.flatMap(doc => doc.versions).find(v => v.sha256 === record.sha256 && v.blobId);
      const stored = known ? await readBody(known.blobId) : null;
      const previous = records.find(item => item.sha256 === record.sha256);
      const id = stored && await hash(stored.blob) === record.sha256 ? known.blobId : previous?.id || uid("blob");
      blobs.set(record.id, id);
      if (!previous && id !== known?.blobId) records.push({ ...record, id });
    }
    await writeBodies(records);
    // Snapshot immediately before the synchronous metadata commit, after file IO.
    const before = snapshot(), previousError = workspaceLoadError, previousUnreadable = workspaceUnreadable;
    const previousRaw = unreadableRaw();
    const previousUndo = localStorage.getItem(undoKey), keptRaw = unreadablePrefix + Date.now();
    const importedIds = [], cameIn = [], replaced = [];
    let undoTouched = false;
    try {
      let incoming = clone({ projects: prepared.projects, workspaceData: prepared.workspaceData, documentLibrary: prepared.documentLibrary });
      for (const doc of incoming.documentLibrary.documents) for (const version of doc.versions) if (version.blobId) version.blobId = blobs.get(version.blobId);
      // Only a real clash needs fresh ids. Importing into a workspace where nothing matches keeps the backup's own ids,
      // so a second import of the same file is recognised as the same case instead of piling up a look-alike.
      const matches = prepared.projects.map(existingFor);
      const originalIds = prepared.projects.map(project => project.id);
      if (mode === "copy" && matches.some(Boolean)) incoming = remapEntities(incoming);
      else if (mode === "replace" && matches.some(match => match?.how === "copy")) incoming = remapEntities(incoming, new Map(matches.map((match, index) => match && [originalIds[index], match.id]).filter(Boolean)));
      for (const doc of incoming.documentLibrary.documents) {
        const existingDoc = documentModel.find(doc.id);
        if (existingDoc) {
          for (const version of doc.versions) {
            const prior = existingDoc.versions.find(v => v.id === version.id);
            if (prior && (prior.sha256 !== version.sha256 || prior.url !== version.url)) throw i18n.error("error.versionClash");
          }
          doc.versions.push(...existingDoc.versions.filter(v => !doc.versions.some(item => item.id === v.id)));
          doc.events.push(...existingDoc.events.filter(item => !doc.events.some(event => event.id === item.id)));
          Object.assign(existingDoc, doc);
        } else documentLibrary.documents.push(doc);
      }
      for (const [index, source] of incoming.projects.entries()) {
        const existing = getProject(source.id);
        const duplicate = mode === "copy" && Boolean(matches[index]);
        const definition = projectDefinition({ ...source, name: duplicate ? `${source.name}（匯入副本）` : source.name, isSample: false }); // i18n-data
        const data = incoming.workspaceData[source.id];
        // Remember which backup case a fresh copy came from, so importing that backup again says "already here".
        if (mode === "copy" && matches.some(Boolean)) data.importedFrom = { projectId: originalIds[index], at: now2() };
        else if (existing && workspaceData[source.id]?.importedFrom) data.importedFrom = workspaceData[source.id].importedFrom;
        documentModel.hydrate({ [source.id]: data });
        (existing ? replaced : cameIn).push(definition.name);
        if (existing) Object.assign(existing, definition); else topologyProjects.push(definition);
        workspaceData[definition.id] = data; activity(data, said("stored.fromBackup"), prepared.fileName);
        importedIds.push(definition.id);
      }
      const newDeletions = clone(prepared.deletionLog || []).filter(item => !deletionLog.some(known => known.id === item.id));
      deletionLog.push(...newDeletions); deletionLog.sort((a, b) => b.at.localeCompare(a.at));
      // Outside the cases: 復原上次還原 takes their own 「由備份還原」 away with them.
      const entry = restoreRecord({}, [prepared.fileName, named("新增案件：", cameIn), named("覆蓋案件：", replaced), !importedIds.length && "只有文件", previousUnreadable && "還原前的資料讀不出來，已另存"].filter(Boolean).join("；"));
      deletionLog.unshift(entry);
      // The way back first, the data last: once the data is stored nothing is left that could still fail.
      // It says exactly what this restore touched, so undo reverses only that; existing blob records remain available to it.
      const priorDocIds = new Set(before.documentLibrary.documents.map(doc => doc.id));
      const undo = JSON.stringify({ ...before, at: new Date().toISOString(), ...(previousUnreadable && { unreadable: true }), importedIds, restoreId: entry.id, addedDeletionIds: newDeletions.map(item => item.id), addedDocIds: incoming.documentLibrary.documents.map(doc => doc.id).filter(id => !priorDocIds.has(id)) });
      storeTogether([...(previousError && previousRaw ? [[keptRaw, previousRaw]] : []), [undoKey, undo]]);
      undoTouched = true;
      workspaceLoadError = ""; workspaceUnreadable = false; persist();
    } catch (error) {
      rollback(before); workspaceLoadError = previousError; workspaceUnreadable = previousUnreadable;
      if (undoTouched) {
        localStorage.removeItem(undoKey); if (previousUndo) localStorage.setItem(undoKey, previousUndo);
        if (previousError && previousRaw) localStorage.removeItem(keptRaw);
      }
      await removeBodies(records.map(record => record.id)).catch(() => {});
      refreshProjectDataSurface();
      throw error;
    }
    refreshProjectDataSurface();
    document.querySelector(".w-load-error")?.remove();
    return importedIds;
  }
  // Which cases 復原上次還原 takes out and which it puts back, for the form that asks.
  function undoReach() {
    const saved = JSON.parse(localStorage.getItem(undoKey) || "null"); if (!saved) return [];
    const here = (saved.importedIds || saved.projects.map(project => project.id)).map(getProject).filter(Boolean), before = new Set(saved.projects.map(project => project.id));
    return [[t("form.undoOut"), here.filter(project => !before.has(project.id)).map(project => project.name)], [t("form.undoBack"), here.filter(project => before.has(project.id)).map(project => project.name)]];
  }
  // One original that could not be read, put aside earlier. Out of the store first: a full store has no room for the record otherwise. Not stored, and it is back.
  function deleteRaw(key, detail) {
    const raw = keptRaws().some(item => item.key === key) && localStorage.getItem(key);
    if (!raw) throw i18n.error("error.rawGone");
    localStorage.removeItem(key);
    try { transact(() => { deletionLog.unshift({ id: uid("deletion"), kind: "raw", actor: appSettings.me(), title: "刪除原始資料", detail, projectId: "", date: localISODate(), at: new Date().toISOString(), via: "設定" }); }); }
    catch (error) { localStorage.setItem(key, raw); refreshProjectDataSurface(); throw error; } // drawn once without it, on the way back
  }
  const savedUndo = () => { try { return JSON.parse(localStorage.getItem(undoKey) || "null"); } catch { return null; } };
// i18n:start
  // Before a new restore: there is one way back only, and which one is given up.
  const quoted = names => names.map(name => t("form.quoted", { name })).join(t("list.comma"));
  function replacesUndo() {
    const saved = savedUndo(); if (!saved) return "";
    const names = undoReach().flatMap(([, list]) => list);
    return `<p class="d-help">${saved.at && names.length ? tx("form.importUndoWhich", { when: i18n.when(saved.at), names: quoted(names) }) : t("form.importUndo")}</p>`;
  }
  // The one form that takes a restore back, from 設定 and from the message right after it.
  const undoForm = () => display(t("data.undo"), t("form.undoIntro"), namedCases(undoReach())
    + (savedUndo()?.unreadable ? `<p class="d-help">${t(keptRaws().length ? "form.undoRawKept" : "form.undoRawGone")}</p>` : "")
    + `<p class="d-help">${t("form.undoKeep")}</p>`, t("form.undoGo"), () => { undoImport(); settingsWindow.render(); showToast(t("toast.undone")); });
  const namedCases = groups => groups.filter(([, names]) => names.length).map(([label, names]) => `<div class="w-named-cases"><strong>${label}</strong><ul class="w-import-list">${names.map(name => `<li>${e(name)}</li>`).join("")}</ul></div>`).join("");
// i18n:end
  function undoImport() {
    const saved = JSON.parse(localStorage.getItem(undoKey) || "null");
    if (!saved) throw i18n.error("error.noUndo");
    const before = snapshot();
    try {
      // Reverse only what the restore touched; anything created or changed afterwards stays.
      const current = clone(before);
      const touched = new Set(saved.importedIds || saved.projects.map(project => project.id)), wentOut = [], wentBack = [];
      for (const id of touched) {
        const prior = saved.projects.find(project => project.id === id), name = getProject(id)?.name;
        if (name) (prior ? wentBack : wentOut).push(name);
        if (prior) { current.workspaceData[id] = saved.workspaceData[id]; current.projects = current.projects.map(project => project.id === id ? prior : project); }
        else { delete current.workspaceData[id]; current.projects = current.projects.filter(project => project.id !== id); }
      }
      const added = new Set(saved.addedDocIds || []), files = current.documentLibrary.documents.filter(doc => added.has(doc.id)).length;
      current.deletionLog = current.deletionLog.filter(item => !(saved.addedDeletionIds || []).includes(item.id));
      current.documentLibrary.documents = current.documentLibrary.documents.filter(doc => !added.has(doc.id));
      for (const doc of saved.documentLibrary.documents) {
        const at = current.documentLibrary.documents.findIndex(item => item.id === doc.id);
        if (at >= 0) current.documentLibrary.documents[at] = doc; else current.documentLibrary.documents.push(doc);
      }
      // On the record of that restore, as every 復原. One from before restores were written down gets its record now; who did it is not known.
      let entry = current.deletionLog.find(item => item.id === saved.restoreId);
      if (!entry) { const at = new Date(saved.at || Date.now()); current.deletionLog.push(entry = restoreRecord({ actor: "", via: "", at: at.toISOString(), date: localISODate(at) }, "還原當時沒有留下紀錄")); current.deletionLog.sort((a, b) => b.at.localeCompare(a.at)); }
      entry.undone = { actor: appSettings.me(), at: new Date().toISOString(), via: "設定", detail: [named("拿掉案件：", wentOut), named("回到還原前的內容：", wentBack), files && `拿掉 ${files} 份文件`].filter(Boolean).join("；") || "沒有拿掉案件" }; // i18n-data
      install(current); persist(); localStorage.removeItem(undoKey);
      if (saved.held) localStorage.removeItem(deliveryModel.subtaskHoldKey), saved.held.length && localStorage.setItem(deliveryModel.subtaskHoldKey, JSON.stringify(saved.held)); // back from before the merge
    } catch (error) { rollback(before); refreshProjectDataSurface(); throw error; }
    uiState.focusProjectId = null;
    history.replaceState(...portfolioEntry()); showPortfolioSurface();
  }
// i18n:start
  let exporting = false;
  exportWorkspaceBackup = async function() {
    if (exporting) return;
    exporting = true; showToast(t("toast.exporting"));
    try {
      const bundle = await buildBackup();
      const blob = new Blob([JSON.stringify(bundle)], { type: "application/json" });
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = `personal-assistant-${localISODate()}.pawork.json`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showToast(t("toast.exported", { cases: bundle.projects.length, docs: documentLibrary.documents.length, files: bundle.attachments.length }));
    } catch (error) { showToast(saidMessage(error, "toast.exportFailed")); }
    finally { exporting = false; }
  };

  const dialog = document.createElement("dialog"); dialog.className = "w-dialog"; dialog.setAttribute("aria-labelledby", "w-title"); document.body.append(dialog);
  let handler, busy = false, previousFocus;
  const button = (label, action, extra = "") => `<button type="button" class="d-action" data-workspace-action="${action}" ${extra}>${label}</button>`;
// i18n:end
  const field = (label, name, value = "", type = "text", required = false) => `<label>${required && !/必填/.test(label) ? t("manage.required", { label }) : label}${type === "textarea" ? `<textarea name="${name}" rows="3" ${required ? "required" : ""}>${e(value)}</textarea>` : `<input name="${name}" type="${type}" value="${e(value)}" ${required ? "required" : ""}>`}</label>`;
  function display(title, intro, content, submit = "", onSubmit = null, { danger = false, wide = false } = {}) {
    previousFocus = document.activeElement; handler = onSubmit;
    dialog.classList.toggle("is-wide", wide);
    dialog.innerHTML = `<form><header><div><h2 id="w-title">${title}</h2></div><button type="button" data-w-close aria-label="${t("common.close")}" class="dialog-close">${ic("close")}</button></header><p class="d-help">${intro}</p><div class="d-form-fields">${content}</div><p class="d-form-error" role="alert"></p>${submit ? `<footer><button type="button" data-w-close>${t("common.cancel")}</button><button type="submit" class="primary-action${danger ? " is-danger" : ""}">${submit}</button></footer>` : ""}</form>`;
    if (!dialog.open) dialog.showModal();
    const firstField = dialog.querySelector("input:not([data-project-search]), textarea, select");
    if (firstField) firstField.focus();
    else { const heading = dialog.querySelector("h2"); heading.setAttribute("tabindex", "-1"); heading.focus(); }
  }
  dialog.addEventListener("click", event => { if (event.target.closest("[data-w-close]")) leaveDialog(dialog); });
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => { if (dialog.open) return; if (previousFocus?.isConnected) previousFocus.focus(); else window.settingsWindow?.focus(); });
  dialog.addEventListener("submit", async event => {
    event.preventDefault(); if (!handler || busy) return;
    const values = new FormData(event.target); busy = true;
    dialog.querySelectorAll("button").forEach(element => { element.disabled = true; });
    try { await handler(values); dialog.close(); }
    catch (error) { showFormError(dialog, error); }
    finally { busy = false; dialog.querySelectorAll("button").forEach(element => { element.disabled = false; }); }
  });
  const value = (values, key) => { const text = String(values.get(key) || "").trim(); return text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim() ? text : ""; };
// i18n:start
  function newProjectDialog() {
    display(t("manage.create"), t("manage.createIntro"),
      field(t("manage.name"), "name", "", "text", true) + field(t("manage.due"), "due", "", "date") +
      `<details class="d-work-options"><summary>${t("manage.options")}</summary><div>` + field(t("case.goal"), "goal") + field(t("manage.criteria"), "criteria", "", "textarea") + "</div></details>", t("manage.create"), values => {
        const project = createProject({ name: value(values, "name"), goal: value(values, "goal") || value(values, "name"), criteria: value(values, "criteria"), due: value(values, "due") });
        openProjectRoom(project.id, "overview"); showToast(t("manage.created", { name: project.name }));
      });
  }
  const rawSize = length => length < 1024 ? t("raw.size", { n: length }) : t("raw.sizeK", { n: Math.round(length / 1024) });
  const sizeText = length => length < 1024 ? `${length} 字` : `約 ${Math.round(length / 1024).toLocaleString()} 千字`; // i18n-data: as it stands on the record of a deletion
// i18n:start
  let managerTab = "active";
  function manager() {
    const archived = managerTab === "archived";
    const samplePage = location.protocol === "file:" && !location.pathname.includes("/dist/") ? "./dist/examples.html" : "./examples.html";
    const projects = topologyProjects.filter(project => (workspaceData[project.id].lifecycle === "archived") === archived);
    display(t("head.manage"), "",
      `<div class="w-manager-tools">${button(ic("plus", "sm") + t("manage.create"), "new-project")}${window.exampleWorkspace ? `<a class="d-action" href="./index.html">${t("manage.mine")}</a>` : `<a class="d-action" href="${samplePage}" target="_blank" rel="noopener">${t("case.openExample")} ${ic("out", "sm")}</a>`}${button(t("manage.current", { n: getPortfolioProjects().length }), "active", `aria-pressed="${!archived}"`)}${button(t("manage.archived", { n: topologyProjects.length - getPortfolioProjects().length }), "archived", `aria-pressed="${archived}"`)}</div>
      ${projects.length ? `<label>${t("manage.search")}<input type="search" data-project-search placeholder="${t("manage.placeholder")}" autocomplete="off"></label>` : ""}
      <div class="w-project-list">${projects.map(project => `<div class="w-project-row" data-search="${e(`${project.name} ${workspaceData[project.id].goal.title || ""}`.toLowerCase())}"><button type="button" class="d-work-link" data-workspace-action="open-project" data-project="${e(project.id)}"><strong>${e(project.name)}</strong><small>${e(workspaceData[project.id].goal.title || project.name)} · ${e(getProjectSnapshot(project).state)}</small></button>${button(t(archived ? "manage.restore" : "manage.manage"), archived ? "restore-project" : "manage-project", `data-project="${e(project.id)}"`)}${archived ? button(t("manage.manage"), "manage-project", `data-project="${e(project.id)}"`) : ""}</div>`).join("") || `<p class="d-help">${t(archived ? "manage.noneArchived" : "manage.noneActive")}</p>`}<p class="d-help" data-project-search-empty hidden>${t("manage.noMatch")}</p></div>
      <p class="d-help w-elsewhere">${t("manage.elsewhere", { link: button(t("nav.settings"), "settings", 'data-set="data"') })}</p>`, "", null, { wide: true });
  }
  // The end of the top bar, opened: where the data is and, when something is wrong, the ways out.
  function storageDialog() {
    const [title, text, actions] = {
      failed: [t("save.failed"), t("save.failedText"), button(t("save.retry"), "retry-save") + button(t("data.export"), "export")],
      otherTab: [t("save.otherTab"), t("save.otherTabText"), button(t("save.reload"), "reload")],
      unreadable: [t("save.unreadable"), t("save.unreadableText"), button(t("save.importBackup"), "import") + button(t("form.rawDownload"), "download-raw")]
    }[shell.saveState] || [t("save.whereTitle"), t("save.whereText"), button(t("data.export"), "export")];
    display(title, text, `<div class="d-actions">${actions}</div>`);
  }
// i18n:end
  dialog.addEventListener("input", event => {
    if (!event.target.matches("[data-project-search]")) return;
    const term = event.target.value.trim().toLowerCase();
    const rows = [...dialog.querySelectorAll(".w-project-row")];
    rows.forEach(row => { row.hidden = !row.dataset.search.includes(term); });
    dialog.querySelector("[data-project-search-empty]").hidden = !term || rows.some(row => !row.hidden);
  });
// i18n:start
  function manageProject(id) {
    const project = getProject(id), data = workspaceData[id]; if (!project || !data) return;
    const archived = data.lifecycle === "archived";
    display(tx("manage.title", { name: project.name }), t("manage.intro"),
      field(t("manage.name"), "name", project.name, "text", true) + `<div class="w-lifecycle"><p class="d-help">${t(archived ? "manage.archivedText" : "manage.archiveText")}</p>${button(t(archived ? "manage.restoreCase" : "manage.archiveCase"), archived ? "restore-project" : "archive-project", `data-project="${e(id)}"`)}</div>${archived ? `<div class="w-lifecycle w-danger"><p class="d-help">${t("manage.deleteText")}</p>${button(t("manage.delete"), "delete-project", `data-project="${e(id)}"`).replace('class="d-action"', 'class="d-action is-danger"')}</div>` : ""}`, t("manage.saveName"), values => {
        const previous = renameProject(id, value(values, "name"));
        showToast(t("manage.renamed"), { label: t("manage.undoRename"), run: () => { renameProject(id, previous); showToast(t("manage.renamedBack")); } });
      });
    needsChange(dialog.querySelector("form"));
  }
  importWorkspaceBackup = async function(file) {
    showToast(t("toast.checking"));
    try {
      const prepared = await prepareImport(file);
      toast.classList.remove("is-visible"); // the check is through; what it found is said in the form
      const matched = prepared.projects.map(existingFor), conflicts = matched.filter(Boolean).length;
      const names = quoted(prepared.projects.filter((project, index) => matched[index]).map(project => project.name));
      display(t("form.importTitle"), tx(conflicts ? "form.importIntroKnown" : "form.importIntro", { cases: prepared.projects.length, docs: prepared.records.length, names }),
        `<ul class="w-import-list">${prepared.projects.map((project, index) => `<li>${tx(matched[index] ? "form.importRowKnown" : "form.importRow", { name: project.name, n: prepared.workspaceData[project.id].tasks.length })}</li>`).join("")}</ul>` + (conflicts ? `<label>${t("form.importMode")}<select name="mode"><option value="replace">${t("form.importReplace")}</option><option value="copy">${t("form.importCopy")}</option></select></label>` : `<input type="hidden" name="mode" value="copy">`) + `<p class="d-help">${t(workspaceUnreadable ? "form.importKeptUnreadable" : "form.importKept")}</p>${replacesUndo()}`, t("form.importGo"), async values => {
          const ids = await applyImport(prepared, value(values, "mode"));
          openProjectRoom(ids[0], "overview"); showToast(t("toast.restored", { n: ids.length }), { label: t("common.undo"), run: undoForm });
        });
    } catch (error) { showToast(saidMessage(error, "toast.restoreFailed", "toast.restoreNext")); }
  };
// i18n:end
  document.addEventListener("click", async event => {
    const control = event.target.closest("[data-workspace-action]"); if (!control || control.disabled) return;
    const action = control.dataset.workspaceAction, id = control.dataset.project || uiState.projectId;
    try {
      if (action === "manager") return manager();
      if (action === "settings") { dialog.close(); return settingsWindow.open(control.dataset.set || ""); }
      if (action === "account") return ["failed", "otherTab", "unreadable"].includes(shell.saveState) ? storageDialog() : settingsWindow.open("name");
      if (action === "storage") return storageDialog();
      if (action === "retry-save") { dialog.close(); return trySavingAgain(); }
      if (action === "reload") return location.reload();
      if (action === "new-project") return newProjectDialog();
      if (action === "active" || action === "archived") { managerTab = action; return manager(); }
      if (action === "manage-project") return manageProject(id);
      if (action === "open-project") { dialog.close(); return openProjectRoom(id, "overview"); }
      if (action === "archive-project") {
        archiveProject(id); dialog.close(); uiState.focusProjectId = null;
        history.replaceState(...portfolioEntry()); showPortfolioSurface();
        return showToast(t("manage.archivedSaid", { name: getProject(id)?.name || t("find.case") }), { label: t("common.undo"), run: () => { restoreProject(id); refreshProjectDataSurface(); showToast(t("manage.restoredSaid")); } });
      }
      if (action === "delete-project") {
        const project = getProject(id), data = workspaceData[id]; if (!project || data?.lifecycle !== "archived") throw i18n.error("say.archiveFirst");
        return display(t("manage.deleteTitle"), tx("manage.deleteIntro", { name: project.name, tasks: data.tasks.length, issues: data.issues.length, docs: data.files.length, events: data.appointments.length }),
          `<p class="d-help">${t("manage.deleteKeeps")}</p><div class="d-actions">${button(t("manage.exportFirst"), "export-keep")}</div>` + field(tx("manage.typeName", { name: project.name }), "confirm", "", "text", true), t("manage.deleteNow"), values => {
            deleteProject(id, value(values, "confirm"));
            history.replaceState(...portfolioEntry()); showPortfolioSurface();
            showToast(t("manage.deleted", { name: project.name }));
          }, { danger: true });
      }
      if (action === "export-keep") return exportWorkspaceBackup();
      if (action === "restore-project") { restoreProject(id); dialog.close(); openProjectRoom(id, "overview"); return showToast(t("manage.restoredNamed", { name: getProject(id)?.name || t("find.case") })); }
      if (action === "export") { dialog.close(); return exportWorkspaceBackup(); }
      if (action === "import") { dialog.close(); return backupInput.click(); }
// i18n:start
      if (action === "download-raw") {
        const raw = localStorage.getItem(control.dataset.raw || (workspaceUnreadable ? "" : keptRaws()[0]?.key) || "") || unreadableRaw();
        const url = URL.createObjectURL(new Blob([raw], { type: "application/json" })), anchor = document.createElement("a");
        anchor.href = url; anchor.download = `personal-assistant-unreadable-${localISODate()}.json`; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return showToast(t("toast.rawDownloaded"));
      }
      if (action === "delete-raw") {
        const kept = keptRaws().find(item => item.key === control.dataset.raw); if (!kept) return refreshProjectDataSurface();
        const day = kept.at ? new Date(kept.at) : null, length = (localStorage.getItem(kept.key) || "").length;
        const onRecord = `${day ? `${localISODate(day)} ${String(day.getHours()).padStart(2, "0")}:${String(day.getMinutes()).padStart(2, "0")} 另存` : "另存的一份"}（${sizeText(length)}）`; // i18n-data
        const size = rawSize(length), which = day ? t("form.rawWhich", { when: `${localISODate(day)} ${i18n.clock(day)}`, size }) : t("form.rawWhichUndated", { size });
        return display(t("form.rawTitle"), tx("form.rawIntro", { which }),
          `<p class="d-help">${t("form.rawHelp")}</p><div class="d-actions">${button(t("form.rawDownload"), "download-raw", `data-raw="${e(kept.key)}"`)}</div>`, t("form.rawGo"), () => {
            deleteRaw(kept.key, onRecord); refreshProjectDataSurface(); showToast(t("toast.rawDeleted", { which }));
          }, { danger: true });
      }
      if (action === "undo-import") return undoForm();
      if (action === "restore-subtasks") {
        const plan = deliveryModel.beforeSubtaskMigration();
        return display(t("data.merge"), workspaceUnreadable ? t("form.mergeUnreadable") : plan.at ? tx("form.mergeIntroAt", { when: i18n.when(plan.at) }) : t("form.mergeIntro"),
          namedCases([[t("form.mergeBack"), plan.back], [t(workspaceUnreadable ? "form.mergeReturnedUnreadable" : "form.mergeReturned"), plan.returned], [t("form.mergeStay"), plan.stay]])
          + (workspaceUnreadable ? "" : `<p class="d-help">${t(localStorage.getItem(undoKey) ? "form.mergeUndoOnce" : "form.mergeUndo")}</p>`) + `<p class="d-help">${t("form.mergeSmall")}</p>`, t("form.mergeGo"), () => { deliveryModel.restoreBeforeSubtaskMigration(); }, { danger: true });
      }
// i18n:end
      if (action === "open-file" || action === "download-file") return await accessFile(control.dataset.file, control.dataset.version, action === "download-file", control);
      if (action === "upload-task") return chooseEvidenceFiles("task", control.dataset.work);
      if (action === "link-task") return openLinkDialog("task", control.dataset.work);
      if (action === "file-version") {
        const file = workspaceData[id]?.files.find(item => item.id === control.dataset.file);
        if (!file) throw i18n.error("say.docLeftCase");
        if (window.documentUI) return documentUI.update(documentModel.find(file.documentId));
        return display(t("say.newFileVersion"), tx("say.newFileHelp", { name: file.name }), fileField({ label: t("say.newFileField"), name: "versionFile" }) + field(t("say.versionNote"), "note", "", "textarea", true), t("say.saveVersion"), async values => {
          const note = value(values, "note"); if (!note) throw i18n.error("say.needWhatChanged");
          const selected = values.get("versionFile");
          if (!(selected instanceof File) || !selected.name) throw i18n.error("say.needNewFile");
          await storeFiles([selected], { projectId: id, fileId: file.id, kind: "project", note });
          showToast(t("say.versionSaved"));
        });
      }
    } catch (error) { showToast(userMessage(error)); }
  });

  // 唯讀 (an archived case, a cancelled task): what cannot be done is not there, instead of there and refused. Opening, downloading and
  // moving about stay; a line that tells something but would open a form stays as plain text; a status list becomes the status it shows.
  const readOnlyLine = document.createElement("div");
  readOnlyLine.className = "read-only-line"; readOnlyLine.hidden = true; readOnlyLine.setAttribute("role", "status");
  const frozenWords = () => { readOnlyLine.innerHTML = `<p>${t("manage.frozen")}</p>${button(t("manage.restoreCase"), "restore-project")}`; }; frozenWords(); addEventListener("languagechange-app", frozenWords);
  projectRoomHeader.after(readOnlyLine);
  const stillWorks = ["open", "expand", "work-up", "issues", "show-delivery", "restore-work", "list-visit"].map(name => `[data-delivery-action="${name}"]`)
    .concat(["open-file", "download-file", "manage-project"].map(name => `[data-workspace-action="${name}"]`),
      '[data-doc-action="select"]', '[data-action="leave-project"]', "[data-project-tab]", "[data-open-project-tab]", "[data-open-project]", '[class^="chron-"]:not([data-delivery-action])', "[data-chron-mode]", "[data-chron-nav]", "[data-chron-close]", "[data-chron-week]", "[data-chron-bin]", "[data-road='fold']", "[data-road='rounds']", ".tk .nm[data-delivery-action='open']", "[data-ts]").join();
  function readOnly(root, data) {
    for (const select of root.querySelectorAll("select[data-task-move]")) {
      const work = data.tasks.find(task => task.id === select.dataset.taskMove), shown = document.createElement("span");
      shown.className = "d-status v-tg is-calm"; shown.dataset.status = work.status; shown.textContent = statusWord(work.status);
      (select.closest(".d-state-control") || select).replaceWith(shown);
    }
    for (const control of root.querySelectorAll("button, .d-file-more")) {
      if (control.matches(stillWorks)) continue;
      if (!control.matches(".d-context-link, .tk .nm")) { control.remove(); continue; }
      const line = document.createElement(control.matches(".nm") ? "span" : "div"); line.className = control.className + " is-static"; line.innerHTML = control.innerHTML; control.replaceWith(line);
    }
  }
  const originalRoom = renderProjectRoom;
  renderProjectRoom = function() {
    originalRoom();
    const data = workspaceData[uiState.projectId]; if (!data) return;
    projectRoom.classList.toggle("d-frozen", data.lifecycle === "archived");
    const heading = projectRoomHeader.querySelector(".project-heading-copy");
    if (!projectRoom.classList.contains("reading-work")) heading?.insertAdjacentHTML("beforeend", `<div class="w-project-tools">${button(t("case.manageThis"), "manage-project")}${uiState.projectTab === "overview" && !data.tasks.length && data.lifecycle === "active" ? '<button type="button" class="d-action" data-delivery-action="goal">' + t("case.setGoal") + '</button>' : ""}</div>`);
    const archived = data.lifecycle === "archived";
    readOnlyLine.hidden = !archived;
    if (archived) { readOnly(projectRoomHeader, data); readOnly(projectRoomContent, data); }
    else projectRoomContent.querySelectorAll(".d-frozen").forEach(part => readOnly(part, data));
  };
  // The heading's figures follow the picked case, like the two counts in the top bar; 待解決問題 is that same count.
  updatePortfolioSummary = function() {
    const inScope = id => !uiState.focusProjectId || uiState.focusProjectId === id;
    const projects = getPortfolioProjects().filter(project => inScope(project.id));
    showSummary({ active: projects.filter(project => workspaceData[project.id].lifecycle === "active").length, issues: deliveryModel.openIssueCount(uiState.focusProjectId),
      dates: getAttentionItems().filter(item => inScope(item.projectId) && (["case", "event", "milestone"].includes(item.type) || item.type === "task" && !item.requestId && item.dated)).length });
  };
  const mapEmpty = document.createElement("div"); mapEmpty.className = "map-empty"; mapEmpty.hidden = true; mapView.append(mapEmpty);
  const previousTopology = renderTopology;
  renderTopology = function() {
    syncCaseFilter();
    previousTopology();
    syncTopCounts();
    // Nothing to draw: the page says so beside the canvas, not on it (there it would shrink with the zoom), and the map's tools step aside.
    const nothing = workspaceUnreadable || !getPortfolioProjects().length;
    mapView.classList.toggle("is-empty", nothing); appFrame.classList.toggle("no-cases", nothing);
    mapEmpty.hidden = !nothing;
    mapEmpty.innerHTML = !nothing ? "" : workspaceUnreadable ? window.unreadableCard() : mapGraph.blank + noCasesPage(t("case.none"), t("say.mapEmpty"));
  };
  const controls = document.createElement("div"); controls.className = "w-overview-actions";
  const manage = () => { controls.innerHTML = `<button type="button" class="d-action v-btn" data-workspace-action="manager">${t("head.manage")}</button>`; }; manage(); addEventListener("languagechange-app", manage);
  workspaceHeading.querySelector("div")?.append(controls);
// i18n:start
  if (workspaceLoadError) {
    showSaveState(workspaceUnreadable ? "unreadable" : "failed");
    const notice = document.createElement("div"); notice.className = "w-load-error"; notice.setAttribute("role", "alert");
    // In the page flow (never laid over the controls). Data that is readable but cannot be written can also be exported.
    notice.innerHTML = `<span class="state" data-tier="urgent">${t(workspaceUnreadable ? "save.unreadable" : "save.failed")}</span><span>${e(workspaceLoadError)}</span> ${button(t("save.importBackup"), "import")}${workspaceUnreadable ? button(t("form.rawDownload"), "download-raw") : button(t("save.exportBackup"), "export-keep")}`; workspace.prepend(notice);
    toast.classList.remove("is-visible"); // the same words are in the notice, which stays
  }
// i18n:end
  window.workspaceManager = { taskFiles, rawSize, savedUndo, createProject, addProject, renameProject, archiveProject, restoreProject, deleteProject, storeFiles, fileContext, readBody, buildBackup, prepareImport, applyImport, undoImport, undoKey, restoreRecord, accessFile, snapshot, rollback, newProjectDialog };
})();
