/* Project lifecycle, local attachment bodies, and portable backup transactions. */
(() => {
  "use strict";
  const e = escapeHTML;
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const clone = value => JSON.parse(JSON.stringify(value));
  const undoKey = window.exampleWorkspace ? "personal-assistant-examples-before-restore" : "personal-assistant-before-restore-v6";
  const snapshot = () => documentModel.snapshot();
  const activity = (data, title, detail = "", taskId = "") => {
    const entry = { id: uid("activity"), kind: "note", title, detail, taskId, date: localISODate(), at: new Date().toISOString(), actor: appSettings.me(), via: deliveryModel.place() };
    data.activity.unshift(entry);
    const task = data.tasks.find(item => item.id === taskId);
    if (task) { task.history ||= []; task.history.unshift({ ...entry }); }
  };
  function persist() { if (!saveWorkspaceData()) throw new Error(workspaceSaveError || "變更尚未儲存。請檢查瀏覽器的儲存空間與權限，再試一次。"); }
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
    if (!String(name || "").trim() || !String(goal || "").trim()) throw new Error("請填寫案件名稱與交付目標");
    const project = projectDefinition({ id: uid("project"), name, color, isSample: false });
    topologyProjects.push(project);
    const data = emptyWorkspaceData();
    data.goal = { title: goal.trim(), criteria, acceptedAt: "", result: "" };
    data.deadlineDate = normalizeDateValue(due);
    workspaceData[project.id] = data;
    deliveryModel.normalize(data);
    activity(data, "建立案件", project.name === data.goal.title ? project.name : `${project.name} / ${data.goal.title}`);
    return project;
  }
  const createProject = values => transact(() => addProject(values));
  function renameProject(id, name) {
    const project = getProject(id), nextName = String(name || "").trim();
    if (!project || !nextName) throw new Error("請填寫案件名稱");
    const previous = project.name;
    transact(() => {
      project.name = nextName; activity(workspaceData[id], "案件改名", `${previous} → ${nextName}`);
      // Cases extended from this one remember it by id; the name they show follows the rename.
      for (const other of Object.values(workspaceData)) if (other?.origin?.projectId === id) other.origin.name = nextName;
    });
    return previous;
  }
  function archiveProject(id) {
    const data = workspaceData[id]; if (!data || data.lifecycle === "archived") return;
    transact(() => {
      data.archivedFrom = data.lifecycle; data.lifecycle = "archived"; data.archivedAt = new Date().toISOString();
      activity(data, "封存案件", "移出日常總覽與今日要處理；任務、問題與文件保留。");
    });
    if (uiState.focusProjectId === id) uiState.focusProjectId = null;
  }
  // Gone for good. Only an archived case can be deleted, and the caller must have typed its exact name.
  function deleteProject(id, typedName) {
    const project = getProject(id), data = workspaceData[id];
    if (!project || !data) throw new Error("找不到這個案件");
    if (data.lifecycle !== "archived") throw new Error("請先封存案件，封存後才能永久刪除");
    if (String(typedName || "").trim() !== project.name) throw new Error("輸入的名稱與案件名稱不同，沒有刪除");
    transact(() => {
      topologyProjects.splice(topologyProjects.indexOf(project), 1);
      delete workspaceData[id];
      // Its own records go with it, so this one is kept outside: only the name, never what was in it.
      deletionLog.unshift({ id: uid("deletion"), kind: "case", actor: appSettings.me(), title: "永久刪除案件", detail: project.name, projectId: id, date: localISODate(), at: new Date().toISOString(), via: "管理案件" });
    });
    if (uiState.focusProjectId === id) uiState.focusProjectId = null;
  }
  // In 設定, nothing until there is one.
  const logList = (kind, name, row) => { const list = deletionLog.filter(item => item.kind === kind); return !list.length ? "" : `<details class="d-work-options"><summary>${name} · ${list.length}</summary><div>${list.map(item => `<div class="d-history${item.undone ? " is-undone" : ""}"><time>${e(deliveryModel.whenOf(item))}</time><div>${row(item)}${deliveryModel.recordFacts(item)}</div></div>`).join("")}</div></details>`; };
  const deletionList = () => logList("case", "永久刪除的案件", item => `<strong>${e(item.detail)}</strong>`)
    + logList("raw", "刪除的原始資料", item => `<strong>${e(item.detail)}</strong>`)
    + logList("restore", "還原的紀錄", item => `<strong>${e(deliveryModel.titleOf(item))}</strong><p>${e(item.detail)}</p>${item.undone ? `<p>${e(item.undone.detail)}</p>` : ""}`);
  const named = (label, names) => names.length ? label + names.join("、") : "";
  const restoreRecord = (more, detail) => ({ id: uid("restore"), kind: "restore", actor: appSettings.me(), title: "還原備份", detail, projectId: "", date: localISODate(), at: new Date().toISOString(), via: "設定", ...more });
  function restoreProject(id) {
    const data = workspaceData[id]; if (!data || data.lifecycle !== "archived") return;
    transact(() => {
      data.lifecycle = ["active", "paused", "completed"].includes(data.archivedFrom) ? data.archivedFrom : "active";
      data.archivedAt = ""; activity(data, "還原封存案件", "恢復封存前的案件狀態。");
    });
  }

  let databasePromise;
  function database() {
    if (!databasePromise) databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(window.exampleWorkspace ? "personal-assistant-example-attachments" : "personal-assistant-attachments", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("bodies", { keyPath: "id" });
      request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
      request.onerror = () => { databasePromise = null; reject(new Error("無法開啟本機的文件儲存空間。請確認瀏覽器允許儲存資料，再重新整理頁面")); };
      request.onblocked = () => reject(new Error("文件儲存空間被另一個頁面占用，請關閉其他工作台分頁後再試"));
    });
    return databasePromise;
  }
  async function readBody(id) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const request = db.transaction("bodies", "readonly").objectStore("bodies").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("文件讀不出來。請重新整理頁面後再試一次"));
    });
  }
  async function writeBodies(records) {
    if (!records.length) return;
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("bodies", "readwrite");
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(new Error("文件沒有儲存，可能是本機空間不足；原有資料沒有變動。請清出空間後再試一次"));
      transaction.onabort = () => reject(new Error("文件儲存中斷，原有資料沒有變動。請再試一次"));
      try { records.forEach(record => transaction.objectStore("bodies").add(record)); }
      catch { transaction.abort(); reject(new Error("這批文件都沒有儲存，原有資料沒有變動。請重新選擇檔案")); }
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
      const reader = new FileReader(); reader.onerror = () => reject(new Error("這個檔案讀不出來，沒有加入。請確認檔案可以開啟，再重新選擇"));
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
    if (projectId && !data) throw new Error("這個案件已經不在了，請回案件頁確認");
    if (!selected.length) return [];
    if ((context.fileId || context.documentId) && selected.length !== 1) throw new Error("每個版本限選一個檔案");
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
      throw new Error("案件剛被還原或重新載入，這次的文件尚未加入，請重新選擇檔案");
    }
    const before = snapshot();
    let results;
    try {
      results = documentModel.ingest(records, context);
      if (data && !context.quiet) results.forEach(file => activity(data, `保存文件：${file.name}`, "文件庫保存內容，案件引用同一份文件", context.kind === "task" ? context.id : context.kind === "issue" ? data.issues.find(issue => issue.id === context.id)?.taskId || "" : ""));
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
    showToast(`正在儲存 ${selected.length} 份文件…`);
    try { await storeFiles(selected, context); showToast(context.kind === "task" ? `已加入此任務，${selected.length} 份文件已存入文件庫` : `已加入此案件，${selected.length} 份文件已存入文件庫`); }
    catch (error) { showToast(userMessage(error, { what: "文件沒有加入", next: "請重新選擇檔案再試一次" })); }
    evidenceTarget = { kind: "project", id: null };
  };
  // Drop events must use the surface they actually landed on, not an old file-picker target.
  document.addEventListener("drop", event => { if (event.target.closest(".evidence-drop")) uploadContext = null; }, true);
  const safeURL = value => { try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.href : ""; } catch { return ""; } };
  function fileActions(file, version = documentModel.current(file)) {
    if (version?.blobId) return `<button type="button" class="d-action" data-workspace-action="open-file" data-file="${e(file.id)}" data-version="${e(version.id)}">開啟</button><button type="button" class="d-action" data-workspace-action="download-file" data-file="${e(file.id)}" data-version="${e(version.id)}">下載</button>`;
    if (safeURL(version?.url)) return `<a href="${e(safeURL(version.url))}" target="_blank" rel="noopener noreferrer">開啟來源 ↗</a>`;
    return `<small>只有檔名，還沒有原檔</small>`;
  }
  let activePreview = null;
  async function accessFile(fileId, versionId, download = false, trigger = document.activeElement) {
    const data = workspaceData[uiState.projectId];
    const file = data?.files.find(item => item.id === fileId) || documentModel.find(fileId);
    const version = versionId ? file?.versions.find(item => item.id === versionId) : documentModel.current(file);
    if (!version) throw new Error("找不到指定版本，請從完整備份還原");
    if (!version.blobId && safeURL(version.url)) return void window.open(safeURL(version.url), "_blank", "noopener"); // a record names links as well
    if (!version.blobId) throw new Error("這個版本只記了來源，尚未加入檔案");
    const route = location.href;
    const record = await readBody(version.blobId);
    if (!record?.blob) throw new Error("找不到原始檔案，可能已清除瀏覽器資料。請由完整備份還原。");
    if (await hash(record.blob) !== version.sha256) throw new Error("文件內容與儲存時不同，請從完整備份還原");
    const mime = String(record.type || "").split(";")[0].trim().toLowerCase();
    const previewable = /^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain|audio\/[\w.+-]+|video\/[\w.+-]+)$/.test(mime);
    if (download || !previewable) {
      const url = URL.createObjectURL(record.blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = version.name; anchor.click();
      if (!download) showToast("這個格式無法預覽，已改為下載原檔：" + version.name);
      setTimeout(() => URL.revokeObjectURL(url),60000);
      return;
    }
    if (location.href !== route || (trigger && !trigger.isConnected) || activePreview?.open) return;
    const work = data?.tasks.find(work=>work.id===uiState.focusRecordId);
    const source = trigger?.closest(".docs-library") ? "文件庫" :
      [getProject(uiState.projectId)?.name,trigger?.dataset.previewContext || work?.title].filter(Boolean).join(" / ");
    const back = (trigger?.closest(".rl-list") || trigger?.closest(".d-dialog")?.querySelector('[name="rowState"]')) ? "回到清單項目" : trigger?.closest(".d-work-detail") ? "回到任務" : "關閉預覽";
    const preview = document.createElement("dialog");
    preview.className = "w-file-preview";
    preview.setAttribute("aria-labelledby","file-preview-name");
    const versionLabel = "v" + (file.versions.findIndex(v=>v.id===version.id)+1);
    preview.innerHTML = `<header><div><small>${e(source)}</small><h2 id="file-preview-name">${e(version.name)}</h2><span>${e(versionLabel)}${version.date ? " · "+e(dayLabel(version.date)) : ""}</span></div><button type="button" class="d-action" data-preview-close autofocus>${back}</button></header><div class="w-preview-body"></div><footer><a download="${e(version.name)}">下載這個版本</a></footer>`;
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
  function renderFile(file, data, compact = false, extra = "") {
    const version = documentModel.current(file);
    const consumers = (file.workIds || []).map(id => data.tasks.find(task => task.id === id)?.title).filter(Boolean);
    const submitted = data.tasks.some(task => workUsesFile(task, file.id));
    return `<article class="${compact ? "d-evidence" : "evidence-item"}" data-record-target="${e(file.id)}"><div class="w-file-identity"><button type="button" class="d-context-link" data-doc-action="select" data-document="${e(file.documentId)}"><strong>${e(file.name)}</strong><small>開啟文件履歷</small></button><small>${e(file.size || "來源文件")} · ${file.versions.length} 個版本 · ${consumers.length ? e(consumers.join("、")) : e(evidenceContextLabel(data, file))}</small></div><div class="w-file-actions">${fileActions(file, version)}<button type="button" class="d-action" data-workspace-action="file-version" data-file="${e(file.id)}">更新文件</button><button type="button" class="d-action" data-doc-action="provide" data-document="${e(file.documentId)}">記錄送出</button>${!compact && !submitted ? `<button type="button" class="d-action" data-delete-evidence="${e(file.id)}">從案件移除</button>` : ""}${extra}</div>${file.versions.length > 1 ? `<details><summary>查看 ${file.versions.length} 個版本</summary>${file.versions.map((item, index) => `<div class="w-version"><span>v${index + 1} · ${e(item.name)}<small>${e(item.date ? dayLabel(item.date) : "")} ${e(item.note || "")}</small></span><div class="w-file-actions">${fileActions(file, item)}</div></div>`).join("")}</details>` : ""}${submitted && !compact ? `<small>清單、任務結果或送出紀錄仍使用這份文件</small>` : ""}</article>`;
  }
  renderEvidenceItem = (file, data) => renderFile(file, data);
  renderProjectFiles = function(data) {
    return `<div class="project-surface w-files-surface"><div class="surface-heading"><div><h2>文件與連結</h2><p>新增的文件會存入文件庫，並連結至本案件。</p></div><div class="surface-actions"><button type="button" class="secondary-action" data-doc-action="choose">從文件庫加入</button><button type="button" class="secondary-action" data-action="open-link">新增連結</button><button type="button" class="primary-action" data-action="choose-files">加入文件</button></div></div><button type="button" class="evidence-drop w-drop-zone" data-action="choose-files"><strong>${matchMedia("(pointer: coarse)").matches ? "選擇檔案" : "拖入檔案或選擇檔案"}</strong><span>檔案留在本機瀏覽器，不會上傳到網路。</span></button><div class="evidence-list w-evidence-library">${data.files.map(file => renderFile(file, data)).join("") || emptyLine("還沒有文件。加入後會連結到這個案件，也存入文件庫。")}</div></div>`;
  };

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
      if (!body?.blob) throw new Error(`文件「${version.name}」缺少原始檔案。請先從舊備份補回，再重新備份。`);
      const checksum = await hash(body.blob);
      if (version.sha256 && checksum !== version.sha256) throw new Error(`文件「${version.name}」的內容和儲存時不同，沒有產生備份。請先更新或移除這份文件`);
      attachments.push({ id, name: body.name, type: body.type, size: body.blob.size, sha256: checksum, data: await base64(body.blob) });
    }
    return { format: "personal-assistant.bundle", schemaVersion: 6, exportedAt: new Date().toISOString(), ...state, attachments };
  }
  async function prepareImport(file) {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { throw new Error("這個檔案不是備份檔，現有資料沒有變動。請選擇由這個工作台匯出的備份檔"); }
    if (Number(parsed.schemaVersion || parsed.version || 0) > 6) throw new Error("這份備份來自較新版本，請先更新工作台");
    const incoming = parsed.workspaceData || parsed;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) throw new Error("備份沒有案件資料");
    const definitions = Array.isArray(parsed.projects) ? parsed.projects : Object.keys(incoming).map(id => {
      const known = getProject(id);
      if (!known) throw new Error(`備份缺少案件 ${id} 的名稱定義`);
      return { id, name: known.name, color: known.color, isSample: known.isSample !== false };
    });
    const projects = definitions.map(projectDefinition);
    if (new Set(projects.map(project => project.id)).size !== projects.length) throw new Error("備份含有重複的案件識別碼");
    if (Object.keys(incoming).some(id => !projects.some(project => project.id === id))) throw new Error("備份有案件資料但缺少相對應的案件定義");
    const imported = {}, library = clone(parsed.documentLibrary || { documents: [] });
    documentModel.validate(library);
    for (const project of projects) {
      const candidate = incoming[project.id];
      if (!candidate || !["tasks", "issues", "decisions", "files", "activity"].every(key => Array.isArray(candidate[key]))) throw new Error(`案件「${project.name}」的資料不完整`);
      imported[project.id] = migrateProjectData(project, clone(candidate), emptyWorkspaceData());
      documentModel.hydrate({ [project.id]: imported[project.id] }, library);
      deliveryModel.normalize(imported[project.id]);
      const data = imported[project.id];
      if (new Set(data.tasks.map(task => task.id)).size !== data.tasks.length || new Set(data.files.map(item => item.id)).size !== data.files.length) throw new Error(`案件「${project.name}」有重複任務或文件識別碼`);
    }
    const deletions = readDeletions(parsed.deletionLog);
    if (!projects.length && !library.documents.length && !deletions.length) throw new Error("備份內沒有可還原的案件或文件");
    const records = [], seen = new Set();
    if (parsed.attachments != null && !Array.isArray(parsed.attachments)) throw new Error("備份的文件清單格式不正確");
    for (const entry of parsed.attachments || []) {
      if (!entry || typeof entry.id !== "string" || seen.has(entry.id) || typeof entry.data !== "string" || !/^[a-f0-9]{64}$/i.test(entry.sha256 || "")) throw new Error("備份的文件識別碼不完整或重複");
      seen.add(entry.id);
      let bytes;
      try { bytes = Uint8Array.from(atob(entry.data), char => char.charCodeAt(0)); } catch { throw new Error(`備份內的文件「${entry.name}」內容損壞`); }
      const blob = new Blob([bytes], { type: entry.type || "application/octet-stream" });
      if (blob.size !== entry.size || await hash(blob) !== entry.sha256) throw new Error(`備份內的文件「${entry.name}」和備份時不同，沒有變更現有資料。請改用另一份備份`);
      records.push({ id: entry.id, blob, name: entry.name, type: blob.type, size: blob.size, sha256: entry.sha256, createdAt: new Date().toISOString() });
    }
    for (const [id, version] of bodyReferences(imported, library)) {
      const record = records.find(item => item.id === id);
      if (!record || version.sha256 && record.sha256 !== version.sha256) throw new Error(`備份缺少文件「${version.name}」的正確內容，尚未還原任何案件。請改用另一份備份`);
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
    if (!["copy", "replace"].includes(mode)) throw new Error("請選擇還原方式");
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
            if (prior && (prior.sha256 !== version.sha256 || prior.url !== version.url)) throw new Error("備份與現有文件使用相同版本識別碼但內容不同，請改用新增副本");
          }
          doc.versions.push(...existingDoc.versions.filter(v => !doc.versions.some(item => item.id === v.id)));
          doc.events.push(...existingDoc.events.filter(item => !doc.events.some(event => event.id === item.id)));
          Object.assign(existingDoc, doc);
        } else documentLibrary.documents.push(doc);
      }
      for (const [index, source] of incoming.projects.entries()) {
        const existing = getProject(source.id);
        const duplicate = mode === "copy" && Boolean(matches[index]);
        const definition = projectDefinition({ ...source, name: duplicate ? `${source.name}（匯入副本）` : source.name, isSample: false });
        const data = incoming.workspaceData[source.id];
        // Remember which backup case a fresh copy came from, so importing that backup again says "already here".
        if (mode === "copy" && matches.some(Boolean)) data.importedFrom = { projectId: originalIds[index], at: now2() };
        else if (existing && workspaceData[source.id]?.importedFrom) data.importedFrom = workspaceData[source.id].importedFrom;
        documentModel.hydrate({ [source.id]: data });
        (existing ? replaced : cameIn).push(definition.name);
        if (existing) Object.assign(existing, definition); else topologyProjects.push(definition);
        workspaceData[definition.id] = data; activity(data, "由備份還原", prepared.fileName);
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
    return [["會拿掉還原時帶進來的案件", here.filter(project => !before.has(project.id)).map(project => project.name)], ["回到還原前的內容", here.filter(project => before.has(project.id)).map(project => project.name)]];
  }
  // One original that could not be read, put aside earlier. Out of the store first: a full store has no room for the record otherwise. Not stored, and it is back.
  function deleteRaw(key, detail) {
    const raw = keptRaws().some(item => item.key === key) && localStorage.getItem(key);
    if (!raw) throw new Error("這一份已經不在這台裝置上，沒有刪除任何資料。請重新開啟「設定」");
    localStorage.removeItem(key);
    try { transact(() => { deletionLog.unshift({ id: uid("deletion"), kind: "raw", actor: appSettings.me(), title: "刪除原始資料", detail, projectId: "", date: localISODate(), at: new Date().toISOString(), via: "設定" }); }); }
    catch (error) { localStorage.setItem(key, raw); refreshProjectDataSurface(); throw error; } // drawn once without it, on the way back
  }
  const savedUndo = () => { try { return JSON.parse(localStorage.getItem(undoKey) || "null"); } catch { return null; } };
  // Before a new restore: there is one way back only, and which one is given up.
  function replacesUndo() {
    const saved = savedUndo(); if (!saved) return "";
    const names = undoReach().flatMap(([, list]) => list), at = saved.at ? `${e(deliveryModel.whenOf(saved))} ` : "";
    return `<p class="d-help">復原點只有一個，這次還原會換掉它：之後「復原上次還原」只能取消這一次，不能再取消 ${at}那次還原${names.length ? `（${names.map(name => `「${e(name)}」`).join("、")}）` : ""}。</p>`;
  }
  // The one form that takes a restore back, from 設定 and from the message right after it.
  const undoForm = () => display("復原上次還原", "案件會回到上次還原之前的狀態；還原之後在這些案件做的編輯也會被復原。", namedCases(undoReach())
    + (savedUndo()?.unreadable ? `<p class="d-help">上次還原之前的資料讀不出來，所以沒有舊案件可以放回。${keptRaws().length ? "讀不出來的原始資料另存在這台裝置，不會刪除，可以在「設定」下載。" : "另存的原始資料已經刪除。"}</p>` : "")
    + `<p class="d-help">需要保留目前編輯時，先匯出一份完整備份。</p>`, "回到還原前", () => { undoImport(); showToast("已復原上次還原"); });
  const namedCases = groups => groups.filter(([, names]) => names.length).map(([label, names]) => `<div class="w-named-cases"><strong>${label}</strong><ul class="w-import-list">${names.map(name => `<li>${e(name)}</li>`).join("")}</ul></div>`).join("");
  function undoImport() {
    const saved = JSON.parse(localStorage.getItem(undoKey) || "null");
    if (!saved) throw new Error("沒有可復原的還原紀錄");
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
      entry.undone = { actor: appSettings.me(), at: new Date().toISOString(), via: "設定", detail: [named("拿掉案件：", wentOut), named("回到還原前的內容：", wentBack), files && `拿掉 ${files} 份文件`].filter(Boolean).join("；") || "沒有拿掉案件" };
      install(current); persist(); localStorage.removeItem(undoKey);
      if (saved.held) localStorage.removeItem(deliveryModel.subtaskHoldKey), saved.held.length && localStorage.setItem(deliveryModel.subtaskHoldKey, JSON.stringify(saved.held)); // back from before the merge
    } catch (error) { rollback(before); refreshProjectDataSurface(); throw error; }
    uiState.focusProjectId = null;
    history.replaceState({ surface: "portfolio" }, "", "#view=map"); showPortfolioSurface();
  }
  let exporting = false;
  exportWorkspaceBackup = async function() {
    if (exporting) return;
    exporting = true; showToast("正在整理案件與所有文件版本，請稍候…");
    try {
      const bundle = await buildBackup();
      const blob = new Blob([JSON.stringify(bundle)], { type: "application/json" });
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = `personal-assistant-${localISODate()}.pawork.json`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showToast(`已建立完整備份：${bundle.projects.length} 個案件、${bundle.attachments.length} 個文件版本`);
    } catch (error) { showToast(userMessage(error, { what: "備份沒有產生" })); }
    finally { exporting = false; }
  };

  const dialog = document.createElement("dialog"); dialog.className = "w-dialog"; dialog.setAttribute("aria-labelledby", "w-title"); document.body.append(dialog);
  let handler, busy = false, previousFocus;
  const button = (label, action, extra = "") => `<button type="button" class="d-action" data-workspace-action="${action}" ${extra}>${label}</button>`;
  const field = (label, name, value = "", type = "text", required = false) => `<label>${label}${required && !/必填/.test(label) ? "（必填）" : ""}${type === "textarea" ? `<textarea name="${name}" rows="3" ${required ? "required" : ""}>${e(value)}</textarea>` : `<input name="${name}" type="${type}" value="${e(value)}" ${required ? "required" : ""}>`}</label>`;
  function display(title, intro, content, submit = "", onSubmit = null, { danger = false, wide = false } = {}) {
    previousFocus = document.activeElement; handler = onSubmit;
    dialog.classList.toggle("is-wide", wide);
    dialog.innerHTML = `<form><header><div><h2 id="w-title">${title}</h2></div><button type="button" data-w-close aria-label="關閉">×</button></header><p class="d-help">${intro}</p><div class="d-form-fields">${content}</div><p class="d-form-error" role="alert"></p>${submit ? `<footer><button type="button" data-w-close>取消</button><button type="submit" class="primary-action${danger ? " is-danger" : ""}">${submit}</button></footer>` : ""}</form>`;
    if (!dialog.open) dialog.showModal();
    const firstField = dialog.querySelector("input:not([data-project-search]), textarea, select");
    if (firstField) firstField.focus();
    else { const heading = dialog.querySelector("h2"); heading.setAttribute("tabindex", "-1"); heading.focus(); }
  }
  dialog.addEventListener("click", event => { if (event.target.closest("[data-w-close]")) leaveDialog(dialog); });
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => { if (dialog.open) return; if (previousFocus?.isConnected) previousFocus.focus(); else if (uiState.surface === "settings" && !topDialog()) settingsView.querySelector("h1").focus({ preventScroll: true }); });
  dialog.addEventListener("submit", async event => {
    event.preventDefault(); if (!handler || busy) return;
    const values = new FormData(event.target); busy = true;
    dialog.querySelectorAll("button").forEach(element => { element.disabled = true; });
    try { await handler(values); dialog.close(); }
    catch (error) { showFormError(dialog, error); }
    finally { busy = false; dialog.querySelectorAll("button").forEach(element => { element.disabled = false; }); }
  });
  const value = (values, key) => { const text = String(values.get(key) || "").trim(); return text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim() ? text : ""; };
  function newProjectDialog() {
    display("建立案件", "預設以案件名稱作為交付目標。",
      field("案件名稱", "name", "", "text", true) + field("預計交付日（選填）", "due", "", "date") +
      '<details class="d-work-options"><summary>自訂交付目標與完成標準</summary><div>' + field("交付目標", "goal") + field("完成標準", "criteria", "", "textarea") + '</div></details>', "建立案件", values => {
        const project = createProject({ name: value(values, "name"), goal: value(values, "goal") || value(values, "name"), criteria: value(values, "criteria"), due: value(values, "due") });
        openProjectRoom(project.id, "overview"); showToast(`已建立案件「${project.name}」`);
      });
  }
  const rawName = ({ at }) => at ? `${e(deliveryModel.whenOf({ at: new Date(at).toISOString() }))} 另存` : "另存的一份";
  const sizeText = length => length < 1024 ? `${length} 字` : `約 ${Math.round(length / 1024).toLocaleString()} 千字`;
  // In 設定 for as long as there is any: every original that could not be read, to be fetched.
  function rawSection() {
    const kept = keptRaws(); if (!kept.length && !workspaceUnreadable) return "";
    // Nothing can be stored while today's data is unreadable, the record of a deletion neither: no deleting then.
    const line = (text, extra = "") => `<div class="set-row"><p>${text}</p><div class="d-actions">${button("下載原始資料", "download-raw", extra)}${extra && !workspaceUnreadable ? button("刪除", "delete-raw", `${extra} aria-label="刪除：${text}"`) : ""}</div></div>`;
    return `<div class="set-raw"><h3>讀不出來的原始資料</h3><p class="d-help">原始資料還在這台裝置，不會自動刪除。下載後可以保存，或另行處理${kept.length && !workspaceUnreadable ? "；確定不需要了，可以逐份刪除" : ""}。</p>${workspaceUnreadable ? line("目前的資料") : ""}${kept.map(raw => line(rawName(raw), `data-raw="${e(raw.key)}"`)).join("")}</div>`;
  }
  let managerTab = "active";
  function manager() {
    const archived = managerTab === "archived";
    const samplePage = location.protocol === "file:" && !location.pathname.includes("/dist/") ? "./dist/examples.html" : "./examples.html";
    const projects = topologyProjects.filter(project => (workspaceData[project.id].lifecycle === "archived") === archived);
    display("管理案件", "",
      `<div class="w-manager-tools">${button("＋ 建立案件", "new-project")}${window.exampleWorkspace ? '<a class="d-action" href="./index.html">回我的工作區</a>' : '<a class="d-action" href="'+samplePage+'" target="_blank" rel="noopener">開啟範例案件 ↗</a>'}${button(`目前案件 ${getPortfolioProjects().length}`, "active", `aria-pressed="${!archived}"`)}${button(`已封存 ${topologyProjects.length - getPortfolioProjects().length}`, "archived", `aria-pressed="${archived}"`)}</div>${projects.length ? `<label>搜尋案件<input type="search" data-project-search placeholder="案件名稱或交付目標" autocomplete="off"></label>` : ""}<div class="w-project-list">${projects.map(project => `<div class="w-project-row" data-search="${e(`${project.name} ${workspaceData[project.id].goal.title || ""}`.toLowerCase())}"><button type="button" class="d-work-link" data-workspace-action="open-project" data-project="${e(project.id)}"><strong>${e(project.name)}</strong><small>${e(workspaceData[project.id].goal.title || project.name)} · ${e(getProjectSnapshot(project).state)}</small></button>${button(archived ? "還原" : "管理", archived ? "restore-project" : "manage-project", `data-project="${e(project.id)}"`)}${archived ? button("管理", "manage-project", `data-project="${e(project.id)}"`) : ""}</div>`).join("") || `<p class="d-help">${archived ? "沒有已封存的案件。" : "沒有進行中的案件。可以建立案件，或到「已封存」還原。"}</p>`}<p class="d-help" data-project-search-empty hidden>找不到符合的案件。換個較短的字試試。</p></div><p class="d-help w-elsewhere">備份、還原與刪除紀錄在 ${button("設定", "settings")}</p>`, "", null, { wide: true });
  }
  // The end of the top bar, opened: where the data is and, when something is wrong, the ways out.
  function storageDialog() {
    const state = document.querySelector(".local-indicator").dataset.storageState;
    const [title, text, actions] = {
      failed: ["沒有儲存", "上次的變更沒有儲存，畫面已回到變更前。儲存空間可能滿了，請先匯出備份，再清出空間。", button("再試一次", "retry-save") + button("匯出完整備份", "export")],
      otherTab: ["需要重新載入", "另一個分頁有較新的資料。重新載入前，這個分頁的新變更不會儲存。", button("重新載入", "reload")],
      unreadable: ["資料讀不出來", "這台裝置上的資料讀不出來，已停止儲存，原始資料沒有變動。", button("匯入備份", "import") + button("下載原始資料", "download-raw")]
    }[state] || ["資料存在哪裡", "資料只在這台裝置的這個瀏覽器。清除瀏覽器資料前，請先匯出備份。", button("匯出完整備份", "export")];
    display(title, text, `<div class="d-actions">${actions}</div>`);
  }
  dialog.addEventListener("input", event => {
    if (!event.target.matches("[data-project-search]")) return;
    const term = event.target.value.trim().toLowerCase();
    const rows = [...dialog.querySelectorAll(".w-project-row")];
    rows.forEach(row => { row.hidden = !row.dataset.search.includes(term); });
    dialog.querySelector("[data-project-search-empty]").hidden = !term || rows.some(row => !row.hidden);
  });
  // ---- 設定. Every choice holds at once and is stored by itself; there is no button to save. The deeds of 資料 ask first, each in the form it always had.
  const choice = (name, label, options, chosen, help) => `<div class="set-row"><div><h3 id="set-${name}">${label}</h3><p class="d-help">${help}</p></div><div class="set-choice" role="radiogroup" aria-labelledby="set-${name}">${options.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}"${value === chosen ? " checked" : ""}><span>${text}</span></label>`).join("")}</div></div>`;
  const deed = (title, help, actions) => `<div class="set-row"><div><h3>${title}</h3><p class="d-help">${help}</p></div><div class="d-actions">${actions}</div></div>`;
  const group = (id, title, content) => `<section data-settings="${id}" aria-labelledby="settings-${id}"><h2 id="settings-${id}">${title}</h2><div class="set-body">${content}</div></section>`;
  // The files are asked for by version (?v=): the one this page was really loaded with.
  const appVersion = new URL(document.querySelector('script[src*="settings.js"]').src).searchParams.get("v") || "未標示";
  window.renderSettings = function() {
    const active = settingsView.contains(document.activeElement) ? document.activeElement : null, typed = active?.matches("[data-my-name]") ? active.value : null;
    const again = active && (active.matches("h1") ? "h1" : active.matches("[data-my-name]") ? "[data-my-name]" : active.dataset.raw ? `[data-workspace-action="${active.dataset.workspaceAction}"][data-raw="${CSS.escape(active.dataset.raw)}"]` : active.dataset.workspaceAction ? `[data-workspace-action="${active.dataset.workspaceAction}"]` : active.name ? `input[name="${active.name}"]:checked` : "");
    const nameOf = item => item.querySelector("summary").textContent.split(" · ")[0], opened = [...settingsView.querySelectorAll("details[open]")].map(nameOf);
    const { theme, displayName } = appSettings.get("person"), { textSize } = appSettings.get("device");
    settingsView.innerHTML = `<header class="settings-head"><button class="project-back" type="button" data-action="leave-settings" aria-label="返回上一頁">${backIcon}</button><h1 id="settings-title" tabindex="-1">設定</h1></header>`
      + group("look", "外觀", choice("theme", "主題", [["dark", "深色"], ["light", "淺色"], ["system", "跟隨系統"]], theme, "「跟隨系統」會照這台裝置的深色或淺色設定，裝置切換時跟著換。")
        + choice("textSize", "文字大小", [["standard", "標準"], ["large", "大"]], textSize, "只影響這台裝置。"))
      + group("name", "我的名字", `<div class="set-row"><label class="set-name" for="set-my-name"><h3>名字</h3><span class="d-help">寫在之後的每一筆紀錄上，說明是誰做的。沒填時寫「我」；已經寫下的紀錄不會改。</span></label><span class="w-field"><input id="set-my-name" data-my-name type="text" maxlength="40" autocomplete="name" placeholder="我" value="${e(displayName)}"></span></div>`)
      + group("data", "資料", deed("備份", "包含案件、文件庫、各版原檔和文件履歷；外部連結只備份網址。不含這一頁的外觀和名字。", button("匯出完整備份", "export"))
        + deed("還原", "選了備份檔，會先列出裡面的案件，確認後才還原。", button("從備份匯入", "import") + (localStorage.getItem(undoKey) ? button("復原上次還原", "undo-import") : ""))
        + (localStorage.getItem(deliveryModel.subtaskBackupKey) ? deed("子任務整併前", "整併子任務之前留下的一份。會先列出哪些案件會變動。", button("還原到子任務整併前", "restore-subtasks")) : "")
        + deletionList() + rawSection())
      + group("sync", "同步狀態", `<div class="set-row"><div><h3>僅存本機</h3><p class="d-help">資料只存在這台裝置的這個瀏覽器。跨裝置同步尚未提供：要在另一台裝置使用，請匯出完整備份，再到那台裝置匯入。清除瀏覽器資料前，也請先匯出。</p></div></div>`)
      + group("about", "關於", `<div class="set-row"><div><h3>版本</h3><p class="d-help set-version">${e(appVersion)}</p></div></div>` + deed("用語辭典", "畫面上的用詞是什麼意思，以及舊名稱。", '<a class="d-action" href="./glossary.html" target="_blank" rel="noopener">開啟用語辭典 ↗</a>'));
    for (const item of settingsView.querySelectorAll("details")) item.open = opened.includes(nameOf(item));
    if (typed !== null) settingsView.querySelector("[data-my-name]").value = typed;
    if (again) (settingsView.querySelector(again) || settingsView.querySelector("h1")).focus({ preventScroll: true });
  };
  settingsView.addEventListener("change", event => {
    const field = event.target;
    if (field.matches("[data-my-name]")) {
      const displayName = field.value = field.value.trim();
      return showToast(!appSettings.set("person", { displayName }) ? "名字沒有儲存，儲存空間可能滿了。紀錄仍照原本的名字寫。" : displayName ? `之後的紀錄會寫「${displayName}」` : "之後的紀錄會寫「我」");
    }
    const who = { theme: "person", textSize: "device" }[field.name]; if (!who || appSettings.set(who, { [field.name]: field.value })) return;
    settingsView.querySelector(`input[name="${field.name}"][value="${appSettings.get(who)[field.name]}"]`).checked = true;
    showToast(`${field.name === "theme" ? "主題" : "文字大小"}沒有儲存，儲存空間可能滿了，所以維持原來的。請清出空間後再選一次。`);
  });
  settingsView.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && event.target.matches("[data-my-name]")) event.target.blur(); });
  addEventListener("storage", () => { if (uiState.surface === "settings") renderSettings(); }); // changed in another tab
  function manageProject(id) {
    const project = getProject(id), data = workspaceData[id]; if (!project || !data) return;
    display(`管理「${e(project.name)}」`, "修改案件名稱，或調整封存狀態。",
      field("案件名稱", "name", project.name, "text", true) + `<div class="w-lifecycle"><p class="d-help">${data.lifecycle === "archived" ? "此案件已封存，還原後會回到封存前的狀態。" : "封存後，案件會自日常清單移至封存區。"}</p>${button(data.lifecycle === "archived" ? "還原案件" : "封存案件", data.lifecycle === "archived" ? "restore-project" : "archive-project", `data-project="${e(id)}"`)}</div>${data.lifecycle === "archived" ? `<div class="w-lifecycle w-danger"><p class="d-help">不再需要這個案件時，可以永久刪除。刪除後無法復原，請先匯出備份。</p>${button("永久刪除…", "delete-project", `data-project="${e(id)}"`).replace('class="d-action"', 'class="d-action is-danger"')}</div>` : ""}`, "儲存名稱", values => {
        const previous = renameProject(id, value(values, "name"));
        showToast("案件名稱已更新", { label: "復原改名", run: () => { renameProject(id, previous); showToast("已復原案件名稱"); } });
      });
  }
  importWorkspaceBackup = async function(file) {
    showToast("正在檢查備份與文件是否完整…");
    try {
      const prepared = await prepareImport(file);
      const matched = prepared.projects.map(existingFor), conflicts = matched.filter(Boolean).length;
      const names = prepared.projects.filter((project, index) => matched[index]).map(project => `「${e(project.name)}」`).join("、");
      display("還原備份", `已檢查 ${prepared.projects.length} 個案件與 ${prepared.records.length} 個文件版本。${conflicts ? `其中 ${names} 已存在（先前已匯入或本來就有），請選擇要覆蓋，還是另存為副本。` : ""}`,
        `<ul class="w-import-list">${prepared.projects.map((project, index) => `<li>${e(project.name)} · ${prepared.workspaceData[project.id].tasks.length} 項任務${matched[index] ? "（已存在）" : ""}</li>`).join("")}</ul>` + (conflicts ? `<label>已存在的案件如何處理<select name="mode"><option value="replace">覆蓋：用備份取代目前的內容（之後可復原）</option><option value="copy">另存：新增一份副本，保留目前案件</option></select></label>` : `<input type="hidden" name="mode" value="copy">`) + `<p class="d-help">未出現在備份中的案件會保留。還原原案件也會還原共用文件的目前版本，所有引用案件都會看到變更；既有的額外版本與履歷保留。${workspaceUnreadable ? "目前讀不出來的原始資料會先另存在這台裝置，不會刪除，之後可以在「設定」下載。" : "還原前會保存整個工作區的復原點。"}</p>${replacesUndo()}`, "確認還原", async values => {
          const ids = await applyImport(prepared, value(values, "mode"));
          openProjectRoom(ids[0], "overview"); showToast(`已還原 ${ids.length} 個案件與文件`, { label: "復原", run: undoForm });
        });
    } catch (error) { showToast(userMessage(error, { what: "備份沒有還原", next: "請改用另一份由這個工作台匯出的備份檔" })); }
  };
  document.addEventListener("click", async event => {
    const control = event.target.closest("[data-workspace-action]"); if (!control || control.disabled) return;
    const action = control.dataset.workspaceAction, id = control.dataset.project || uiState.projectId;
    try {
      if (action === "manager") return manager();
      if (action === "settings") { dialog.close(); return openSettings(); }
      if (action === "storage") return storageDialog();
      if (action === "retry-save") { dialog.close(); return trySavingAgain(); }
      if (action === "reload") return location.reload();
      if (action === "new-project") return newProjectDialog();
      if (action === "active" || action === "archived") { managerTab = action; return manager(); }
      if (action === "manage-project") return manageProject(id);
      if (action === "open-project") { dialog.close(); return openProjectRoom(id, "overview"); }
      if (action === "archive-project") {
        archiveProject(id); dialog.close(); uiState.focusProjectId = null;
        history.replaceState({ surface: "portfolio" }, "", "#view=map"); showPortfolioSurface();
        return showToast(`已封存「${getProject(id)?.name || "案件"}」，資料保留在「管理案件」`, { label: "復原", run: () => { restoreProject(id); refreshProjectDataSurface(); showToast("已還原案件，回到封存前的狀態"); } });
      }
      if (action === "delete-project") {
        const project = getProject(id), data = workspaceData[id]; if (!project || data?.lifecycle !== "archived") throw new Error("請先封存案件，封存後才能永久刪除");
        const parts = [`${data.tasks.length} 項任務`, `${data.issues.length} 個問題`, `${data.files.length} 份文件連結`, `${data.appointments.length} 筆行程`];
        return display("永久刪除案件", `將永久刪除「${e(project.name)}」：${parts.join("、")}，以及全部紀錄。刪除後無法復原。`,
          `<p class="d-help">文件庫裡的文件本身會保留。建議先匯出一份完整備份。</p><div class="d-actions">${button("先匯出完整備份", "export-keep")}</div>` + field(`請輸入案件名稱「${e(project.name)}」以確認`, "confirm", "", "text", true), "永久刪除", values => {
            deleteProject(id, value(values, "confirm"));
            history.replaceState({ surface: "portfolio" }, "", "#view=map"); showPortfolioSurface();
            showToast(`已永久刪除「${project.name}」，文件庫裡的文件仍保留`);
          }, { danger: true });
      }
      if (action === "export-keep") return exportWorkspaceBackup();
      if (action === "restore-project") { restoreProject(id); dialog.close(); openProjectRoom(id, "overview"); return showToast(`已還原「${getProject(id)?.name || "案件"}」，回到封存前的狀態`); }
      if (action === "export") { dialog.close(); return exportWorkspaceBackup(); }
      if (action === "import") { dialog.close(); return backupInput.click(); }
      if (action === "download-raw") {
        const raw = localStorage.getItem(control.dataset.raw || (workspaceUnreadable ? "" : keptRaws()[0]?.key) || "") || unreadableRaw();
        const url = URL.createObjectURL(new Blob([raw], { type: "application/json" })), anchor = document.createElement("a");
        anchor.href = url; anchor.download = `personal-assistant-unreadable-${localISODate()}.json`; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return showToast("已下載讀不出來的原始資料（原始內容仍保留在這台裝置）");
      }
      if (action === "delete-raw") {
        const kept = keptRaws().find(item => item.key === control.dataset.raw); if (!kept) return refreshProjectDataSurface();
        const day = kept.at ? new Date(kept.at) : null, size = sizeText((localStorage.getItem(kept.key) || "").length);
        const which = `${day ? `${localISODate(day)} ${String(day.getHours()).padStart(2, "0")}:${String(day.getMinutes()).padStart(2, "0")} 另存` : "另存的一份"}（${size}）`;
        return display("刪除原始資料", `將刪除 ${e(which)}的那一份讀不出來的原始資料。刪除後無法復原；目前的案件和其他份不受影響。`,
          `<p class="d-help">還沒有保存的話，先下載一份。會留下紀錄：誰、何時、刪了哪一份，不留內容。</p><div class="d-actions">${button("下載原始資料", "download-raw", `data-raw="${e(kept.key)}"`)}</div>`, "刪除", () => {
            deleteRaw(kept.key, which); refreshProjectDataSurface(); showToast(`已刪除 ${which}的原始資料`);
          }, { danger: true });
      }
      if (action === "undo-import") return undoForm();
      if (action === "restore-subtasks") {
        const plan = deliveryModel.beforeSubtaskMigration();
        return display("還原到子任務整併前", workspaceUnreadable ? "目前的資料讀不出來，無法列出整併之後新增的案件。還原前會把讀不出來的原始資料另存在這台裝置，不會刪除。" : `只有整併前就有的案件會回到當時的內容${plan.at ? `（${e(deliveryModel.whenOf(plan))}）` : ""}；之後新增的案件和文件都會保留。`,
          namedCases([["回到整併前的內容，之後在這些案件做的修改會拿掉", plan.back], [workspaceUnreadable ? "會放回的案件" : "會放回已刪除的案件", plan.returned], ["之後新增，不會變動", plan.stay]])
          + (workspaceUnreadable ? "" : `<p class="d-help">還原後可以在「設定」按「復原上次還原」回到現在${localStorage.getItem(undoKey) ? "；更早那次還原就不能再復原" : ""}。</p>`) + `<p class="d-help">小事項會維持原樣，不會再自動整併；要改成子任務時，在案件頁按「整併為子任務」。</p>`, "還原並重新載入", () => { deliveryModel.restoreBeforeSubtaskMigration(); }, { danger: true });
      }
      if (action === "open-file" || action === "download-file") return await accessFile(control.dataset.file, control.dataset.version, action === "download-file", control);
      if (action === "upload-task") return chooseEvidenceFiles("task", control.dataset.work);
      if (action === "link-task") return openLinkDialog("task", control.dataset.work);
      if (action === "file-version") {
        const file = workspaceData[id]?.files.find(item => item.id === control.dataset.file);
        if (!file) throw new Error("這份文件已經不在這個案件，請重新開啟案件確認");
        if (window.documentUI) return documentUI.update(documentModel.find(file.documentId));
        return display("加入檔案新版本", `為「${e(file.name)}」加入新版本。原版本及已送出紀錄保持原樣。`, `<label>新版本檔案<input type="file" name="versionFile" required></label>` + field("版本變更說明", "note", "", "textarea", true), "儲存新版本", async values => {
          const note = value(values, "note"); if (!note) throw new Error("請留下版本變更說明");
          const selected = values.get("versionFile");
          if (!(selected instanceof File) || !selected.name) throw new Error("請選擇新版本檔案");
          await storeFiles([selected], { projectId: id, fileId: file.id, kind: "project", note });
          showToast("已儲存新版本，先前送出的版本仍然保留");
        });
      }
    } catch (error) { showToast(userMessage(error)); }
  });

  // 唯讀 (an archived case, a cancelled task): what cannot be done is not there, instead of there and refused. Opening, downloading and
  // moving about stay; a line that tells something but would open a form stays as plain text; a status list becomes the status it shows.
  const readOnlyLine = document.createElement("div");
  readOnlyLine.className = "read-only-line"; readOnlyLine.hidden = true; readOnlyLine.setAttribute("role", "status");
  readOnlyLine.innerHTML = `<p><strong>已封存</strong>，只能查看。任務、文件與紀錄都保留。</p>${button("還原案件", "restore-project")}`;
  projectRoomHeader.after(readOnlyLine);
  const stillWorks = ["open", "expand", "work-up", "issues", "show-delivery", "restore-work", "list-visit"].map(name => `[data-delivery-action="${name}"]`)
    .concat(["open-file", "download-file", "manage-project"].map(name => `[data-workspace-action="${name}"]`),
      '[data-doc-action="select"]', '[data-action="leave-project"]', "[data-project-tab]", "[data-open-project-tab]", "[data-open-project]", '[class^="chron-"]:not([data-delivery-action])', "[data-chron-mode]", "[data-chron-nav]", "[data-chron-close]", "[data-chron-week]", "[data-chron-bin]").join();
  function readOnly(root, data) {
    for (const select of root.querySelectorAll("select[data-task-move]")) {
      const work = data.tasks.find(task => task.id === select.dataset.taskMove), shown = document.createElement("span");
      shown.className = "d-status"; shown.dataset.status = work.status; shown.textContent = taskStatusLabel(work.status);
      (select.closest(".d-state-control") || select).replaceWith(shown);
    }
    for (const control of root.querySelectorAll("button, .d-file-more")) {
      if (control.matches(stillWorks)) continue;
      if (!control.matches(".d-context-link, .rl-item")) { control.remove(); continue; }
      const line = document.createElement("div"); line.className = control.className + " is-static"; line.innerHTML = control.innerHTML; control.replaceWith(line);
    }
  }
  const originalRoom = renderProjectRoom;
  renderProjectRoom = function() {
    originalRoom();
    const data = workspaceData[uiState.projectId]; if (!data) return;
    projectRoom.classList.toggle("d-frozen", data.lifecycle === "archived");
    const heading = projectRoomHeader.querySelector(".project-heading-copy");
    if (!projectRoom.classList.contains("reading-work")) heading?.insertAdjacentHTML("beforeend", `<div class="w-project-tools">${button("管理這個案件", "manage-project")}${uiState.projectTab === "overview" && !data.tasks.length && data.lifecycle === "active" ? '<button type="button" class="d-action" data-delivery-action="goal">設定目標</button>' : ""}</div>`);
    const archived = data.lifecycle === "archived";
    readOnlyLine.hidden = !archived;
    const work = data.tasks.find(task => task.id === uiState.focusRecordId);
    if (uiState.projectTab === "board" && work) {
      const link = projectRoomContent.querySelector('[data-delivery-action="evidence"]');
      const section = link?.closest("section");
      if (section) {
        section.dataset.workSection = "files";
        const files = data.files.filter(file => file.workIds?.includes(work.id) || file.linkedType === "task" && file.linkedId === work.id);
        section.innerHTML = `<div class="d-section-title"><h3>任務文件</h3><button type="button" class="d-action primary-action evidence-drop" title="選擇或拖入檔案" data-workspace-action="upload-task" data-work="${e(work.id)}" data-evidence-kind="task" data-evidence-id="${e(work.id)}">加入文件</button></div>
          ${files.map(file => renderFile(file, data, true, `<button type="button" class="d-action" data-delivery-action="unlink" data-work="${e(work.id)}" data-item="${e(file.id)}">從任務移除</button>`)).join("")}`;
        section.insertAdjacentHTML("beforeend",`<details class="d-file-more"><summary>從文件庫或連結加入</summary><div class="d-actions"><button type="button" class="d-action" data-doc-action="choose" data-work="${e(work.id)}">從文件庫加入</button><button type="button" class="d-action" data-workspace-action="link-task" data-work="${e(work.id)}">加入連結</button></div></details>`);
      }
      // Submission history opens its pinned version, not today's current version.
      projectRoomContent.querySelectorAll(".d-request").forEach(card => {
        card.querySelectorAll(".d-round").forEach((round, roundIndex) => {
          const refs = work.requests.find(req=>req.id===card.dataset.requestId)?.rounds[roundIndex]?.artifacts || [];
          const controls = refs.map(ref => { const file = data.files.find(item => item.id === ref.fileId); const version = file?.versions.find(item => item.id === ref.versionId); return file && version?.blobId ? `<div class="w-file-actions"><span>${e(version.name)} · ${e(ref.versionLabel)}</span>${fileActions(file, version)}</div>` : ""; }).join("");
          if (controls) round.insertAdjacentHTML("beforeend", controls);
        });
      });
    }
    if (archived) { readOnly(projectRoomHeader, data); readOnly(projectRoomContent, data); }
    else projectRoomContent.querySelectorAll(".d-frozen").forEach(part => readOnly(part, data));
  };
  // The heading's figures follow the picked case, like the two counts in the top bar; 待解決問題 is that same count.
  updatePortfolioSummary = function() {
    const inScope = id => !uiState.focusProjectId || uiState.focusProjectId === id;
    const projects = getPortfolioProjects().filter(project => inScope(project.id));
    portfolioProjectCount.textContent = projects.filter(project => workspaceData[project.id].lifecycle === "active").length;
    portfolioIssueCount.textContent = deliveryModel.openIssueCount(uiState.focusProjectId);
    portfolioNearCount.textContent = getAttentionItems().filter(item => inScope(item.projectId) && ["逾期", "期限", "案件逾期", "案件期限", "重要日期", "行程"].includes(item.kind)).length;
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
    mapEmpty.innerHTML = !nothing ? "" : workspaceUnreadable ? window.unreadableCard() : noCasesPage("還沒有案件", "建立後，這裡會畫出任務怎麼通往交付。");
    if (nothing) { topologyLayout = { width: 800, height: 380, projectY: new Map() }; mapStage.style.width = "800px"; mapStage.style.height = "380px"; mapStage.innerHTML = ""; }
  };
  const controls = document.createElement("div"); controls.className = "w-overview-actions";
  controls.innerHTML = `${button("管理案件", "manager")}`;
  workspaceHeading.querySelector("div")?.append(controls);
  if (window.exampleWorkspace) document.querySelector(".sample-flag").textContent = "範例工作區"; else document.querySelector(".sample-flag").remove(); // that the data is on this device only is said at the other end of the bar
  const brand = document.querySelector(".identity strong");
  brand.outerHTML = `<button type="button" class="w-brand" data-action="brand-menu" aria-haspopup="menu" aria-expanded="false" aria-label="個人工作台：設定、管理案件、用語辭典">個人工作台 <i class="fold-mark is-down" aria-hidden="true"></i></button>`;
  if (workspaceLoadError) {
    showSaveState(workspaceUnreadable ? "unreadable" : "failed");
    const notice = document.createElement("div"); notice.className = "w-load-error"; notice.setAttribute("role", "alert");
    // In the page flow (never laid over the controls). Data that is readable but cannot be written can also be exported.
    notice.innerHTML = `<span class="state" data-tier="urgent">${workspaceUnreadable ? "資料讀不出來" : "沒有儲存"}</span><span>${e(workspaceLoadError)}</span> ${button("匯入備份", "import")}${workspaceUnreadable ? button("下載原始資料", "download-raw") : button("匯出備份", "export-keep")}`; workspace.prepend(notice);
    toast.classList.remove("is-visible"); // the same words are in the notice, which stays
  }
  window.workspaceManager = { createProject, addProject, renameProject, archiveProject, restoreProject, deleteProject, storeFiles, fileContext, readBody, buildBackup, prepareImport, applyImport, undoImport, undoKey, restoreRecord, accessFile, snapshot, rollback, newProjectDialog };
  refreshProjectDataSurface();
})();
