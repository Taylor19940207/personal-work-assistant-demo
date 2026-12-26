/* Delivery model: work is authoritative; the map is a projection, never a source. */
(() => {
  "use strict";
  const e = escapeHTML;
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const now = () => new Date().toISOString();
  const statusName = value => value === "cancelled" ? "已取消" : boardColumns.find(column => column.id === value)?.label || "未開始";
  const requestNames = { preparing: "準備中", revise: "需要修改", accepted: "已確認", cancelled: "已結束" };
  const inboundNames = { checking: "待核對", preparing: "待索取資料", accepted: "資料已收齊", cancelled: "已結束" };
  const requestName = (request, state = request.state, person = request.person) => state === "waiting" ? waitText(person) : state === "revise" && request.direction === "inbound" ? waitText(person) + "補件"
    : (request.direction === "inbound" ? inboundNames : requestNames)[state] || state;
  const phaseNames = { start: "開始任務", submit: "送交確認", deliver: "完成交付" };
  const expanded = new Set(); // map branches (collapsed by default)
  const collapsedRows = new Set(); // list rows are open by default; only the ones the user folds are remembered here, never saved
  const groupOpen = new Map();
  const homeStepsOpen = new Set();
  // Sub-tasks ticked off on the page one is on: id -> { projectId, parentId, entryId, base, note, draft, files, open, timer }. See 剛完成的那一列.
  const justDone = new Map(), homeKept = new Map();
  const visibleCounts = new Map();

  // One kind of sub-task: a work whose parentId points at its parent. The old per-task checklist
  // ("small items") is converted into those works. Idempotent: converted items are emptied, and a step
  // whose id already exists as a work is never created twice.
  function migrateChecklists(data) {
    if (migrationHeld(data)) return 0; // restored to "before the merge" on purpose: stays as it was until the person merges it
    let moved = 0;
    const known = new Map(data.tasks.map(task => [task.id, task.id])); // id -> the task that owns it
    for (const task of [...data.tasks]) {
      if (!Array.isArray(task.checklist) || !task.checklist.length) { if (task.checklist && !Array.isArray(task.checklist)) task.checklist = []; continue; }
      // A list item's step belongs to the task whose list it sits in, so a renamed step only re-points that task's own items.
      const renamed = new Map();
      for (const step of task.checklist) {
        if (!step || typeof step !== "object") continue;
        let id = typeof step.id === "string" && step.id ? step.id : "step-" + crypto.randomUUID();
        const existing = data.tasks.find(item => item.id === id);
        if (existing && existing.parentId === task.id) { moved++; continue; }
        if (known.has(id)) { const next = id + "-sub-" + crypto.randomUUID().slice(0, 8); if (known.get(id) !== task.id) renamed.set(id, next); id = next; }
        known.set(id, task.id);
        // A name-less old step still becomes a visible, findable sub-task; an extremely long one is kept whole (the screens clip it).
        const title = String(step.title ?? "").trim() || "（未命名子任務）";
        const finishedAt = step.done ? String(step.completedAt || step.doneAt || (task.status === "done" && task.completedAt) || now()) : "";
        data.tasks.push({ id, title, parentId: task.id, status: step.done ? "done" : "queue", priority: "normal", required: true,
          owner: "", criteria: "", due: typeof step.due === "string" ? step.due : "", dueTime: "", detail: "", requests: [], checklist: [], ...(finishedAt && { completedAt: finishedAt }) });
        moved++;
      }
      task.checklist = [];
      if (renamed.size) for (const request of task.requests || []) for (const item of request.items || []) if (renamed.has(item.stepId)) item.stepId = renamed.get(item.stepId);
    }
    data.subtaskModelVersion = 1;
    return moved;
  }
  // A sub-task with nothing but a name (and maybe a date): shown with a one-step check box.
  // Anything hung on it makes it a full task: owner, standard, hand-offs, its own sub-tasks, documents, appointments,
  // problems, conditions (its own or other tasks' on it), milestones, notes, or a list item that points at it.
  function hangsOn(data, task) {
    const id = task.id;
    return data.files.some(file => (file.workIds || []).includes(id) || file.linkedType === "task" && file.linkedId === id)
      || data.appointments.some(item => item.taskId === id)
      || data.issues.some(item => item.taskId === id)
      || data.tasks.some(other => other.id !== id && ((other.conditions || []).some(item => item.workId === id) || (other.dependsOn || []).includes(id)));
  }
  // A checklist item that points at the sub-task as its to-do (or as its source). The sub-task still reads as a plain tick box,
  // but it cannot simply be removed: the list would point at nothing. It is cancelled instead.
  const listLinked = (data, task) => data.tasks.some(other => (other.requests || []).some(request => (request.items || []).some(item => item.stepId === task.id || item.sourceId === task.id)));
  // 「完成時必須附依據」: whoever hands the work out can ask for it (task.requireProof; nothing on screen sets it yet). Such a task is never one press.
  const needsProof = task => task?.requireProof === true;
  const isRemovable = (data, task) => isLight(data, task) && !listLinked(data, task);
  function isLight(data, task) {
    return Boolean(task.parentId) && task.status !== "cancelled" && !needsProof(task) && !task.criteria && !task.detail && !(task.requests || []).length && !children(data, task.id).length
      && !(task.conditions || []).length && !(task.dependsOn || []).length && !(task.milestones || []).length && !(task.reviewRounds || []).length
      && !(task.history || []).some(item => item.title === "任務紀錄" || item.title === "更新現況") && !hangsOn(data, task);
  }
  const lightChildren = (data, task) => children(data, task.id).filter(child => isLight(data, child));
  const openLight = (data, task) => lightChildren(data, task).filter(child => taskOpen(child));

  // Two tasks must never share an id (a hand-edited or damaged save): the later one gets a new id, so each shows once.
  function repairDuplicateIds(data) {
    const seen = new Set();
    for (const task of data.tasks) {
      if (typeof task?.id !== "string" || !task.id) task.id = "work-" + crypto.randomUUID();
      else if (seen.has(task.id)) { task.previousId = task.id; task.id = "work-" + crypto.randomUUID(); }
      seen.add(task.id);
    }
  }
  function normalize(data) {
    repairDuplicateIds(data);
    const firstMigration = !data.deliveryModelVersion;
    data.appointments ||= [];
    data.goal ||= { title: "", criteria: "", acceptedAt: "", result: "" };
    migrateChecklists(data);
    for (const task of data.tasks) {
      task.parentId ||= "";
      // An empty due date stays empty; "未排定" is only ever shown, never stored (older saves did store it).
      if (typeof task.due !== "string" || /^(未排定|尚未排定)$/.test(task.due.trim())) task.due = "";
      task.required = task.required !== false;
      task.owner ||= "";
      task.criteria ||= "";
      task.checklist ||= [];
      task.requests ||= [];
      task.reviewRounds ||= [];
      task.conditions ||= [];
      task.history ||= [];
      task.milestones ||= [];
      task.requests.forEach(request => { request.direction ||= "outbound"; });
      if (firstMigration) {
        task.legacyDependencies = [...(task.dependsOn || [])];
        if (task.review?.person || task.review?.request) task.reviewRounds.push({
          id: uid("review"), person: task.review.person || "未記錄", request: task.review.request || "舊版確認紀錄",
          expectedDate: task.review.expectedDate || "", sentAt: task.review.sentAt || "", reply: task.review.reply || "",
          state: task.status === "review" ? "waiting" : task.review.result ? "accepted" : "legacy", legacy: true
        });
      }
      if (task.parentId && !data.tasks.some(item => item.id === task.parentId)) {
        task.previousParentId = task.parentId;
        task.parentId = "";
      }
    }
    // Recover invalid imported hierarchies without deleting work.
    for (const task of data.tasks) {
      const visited = new Set([task.id]);
      let parentId = task.parentId;
      while (parentId) {
        if (visited.has(parentId)) { task.previousParentId = task.parentId; task.parentId = ""; break; }
        visited.add(parentId);
        parentId = data.tasks.find(item => item.id === parentId)?.parentId || "";
      }
    }
    for (const file of data.files) {
      file.workIds ||= file.linkedType === "task" && file.linkedId ? [file.linkedId] : [];
      file.versions ||= [{ id: `${file.id}-v1`, name: file.name, url: file.url || "", date: file.date, source: file.source, note: file.note || "" }];
    }
    data.deliveryModelVersion = 1;
  }
  const subtaskBackupKey = window.exampleWorkspace ? "personal-assistant-examples-before-subtask-migration" : "personal-assistant-before-subtask-migration";
  // Projects whose data was put back to "before the merge": they are not merged again on load. The person merges them by choice.
  const subtaskHoldKey = subtaskBackupKey + "-hold";
  const heldProjects = () => { try { const list = JSON.parse(localStorage.getItem(subtaskHoldKey) || "[]"); return Array.isArray(list) ? list : []; } catch { return []; } };
  function migrationHeld(data) {
    const held = heldProjects();
    if (!held.length) return false;
    const id = Object.keys(workspaceData).find(key => workspaceData[key] === data);
    return Boolean(id) && held.includes(id);
  }
  const hasOldChecklist = data => (data.tasks || []).some(task => Array.isArray(task.checklist) && task.checklist.length);
  // First time old small items are found: keep the stored values exactly as they were, before anything is converted or saved.
  function backupBeforeSubtaskMigration() {
    if (localStorage.getItem(subtaskBackupKey) || !Object.values(workspaceData).some(hasOldChecklist)) return;
    const entries = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === workspaceStorageKey || key.startsWith("personal-assistant-workspaces-")) entries[key] = localStorage.getItem(key);
    }
    // Older-version copies are never touched by the merge, so they need no second copy here when the current key holds the data.
    if (entries[workspaceStorageKey]) for (const key of Object.keys(entries)) if (key !== workspaceStorageKey) delete entries[key];
    if (!Object.keys(entries).length) return;
    try { localStorage.setItem(subtaskBackupKey, JSON.stringify({ version: 1, at: new Date().toISOString(), storageKey: workspaceStorageKey, entries })); }
    catch (error) {
      console.warn("Unable to keep the pre-migration backup", error);
      workspaceLoadError = "無法在整併子任務前留下備份（瀏覽器儲存空間不足），已停止寫入以保留原始資料。請先匯出備份或清出空間後重新整理。";
    }
  }
  // What 「還原到子任務整併前」 would leave, without doing it: the form names the cases from this and the action stores it, so they cannot differ.
  // Only the cases that were there before the merge go back. A case added since has nothing to go back to: it stays, and so do all documents.
  function beforeSubtaskMigration() {
    const saved = JSON.parse(localStorage.getItem(subtaskBackupKey) || "null");
    if (!saved?.entries) throw new Error("沒有整併子任務前的備份");
    const current = workspaceManager.snapshot(), nameOf = (list, id) => list.find(project => project.id === id)?.name;
    const older = Object.keys(saved.entries).filter(key => key !== saved.storageKey).sort().at(-1); // stored by a version before 6: no list of cases of its own
    const kept = JSON.parse(saved.entries[saved.storageKey] ?? saved.entries[older] ?? "null");
    const data = kept?.workspaceData || kept;
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("整併子任務前的備份讀不出來");
    const projects = (Array.isArray(kept.projects) ? kept.projects : Object.keys(data).map(id => [...current.projects, ...builtInProjects].find(project => project.id === id)).filter(Boolean)).filter(project => data[project.id]);
    const old = new Set(projects.map(project => project.id)), added = current.projects.filter(project => !old.has(project.id));
    const documents = structuredClone(current.documentLibrary.documents);
    for (const doc of kept.documentLibrary?.documents || []) {
      const here = documents.find(item => item.id === doc.id);
      if (!here) { documents.push(doc); continue; }
      for (const list of ["versions", "events"]) here[list].push(...(doc[list] || []).filter(item => !here[list].some(known => known.id === item.id)));
    }
    const payload = { ...(kept.workspaceData && kept), schemaVersion: workspaceSchemaVersion, projects: [...projects, ...added],
      workspaceData: { ...Object.fromEntries(projects.map(project => [project.id, data[project.id]])), ...Object.fromEntries(added.map(project => [project.id, current.workspaceData[project.id]])) },
      documentLibrary: { ...kept.documentLibrary, documents } };
    return { saved, payload, current, ids: [...old], at: saved.at || "", // names: go back / come back from being deleted / stay
      back: projects.filter(project => nameOf(current.projects, project.id)).map(project => nameOf(current.projects, project.id)), returned: projects.filter(project => !nameOf(current.projects, project.id)).map(project => project.name), stay: added.map(project => project.name) };
  }
  // One step back, and one step forth again: 復原上次還原 undoes it like any other restore, and it is on the same record outside the cases.
  // The revision is moved forward so another tab holding the old revision is still refused. Run again, the migration is deterministic.
  function restoreBeforeSubtaskMigration({ reload = true } = {}) {
    const { saved, payload, current, ids, back, returned, stay } = beforeSubtaskMigration();
    if (otherTabAhead()) throw new Error(workspaceSaveError); // never over what another tab has just saved
    // Put back means stay put: those projects are not merged again when the page loads.
    const held = Object.entries(payload.workspaceData).filter(([, data]) => hasOldChecklist(data)).map(([id]) => id);
    const named = (label, names) => names.length && label + names.join("、");
    const entry = workspaceManager.restoreRecord({ title: "還原到子任務整併前" }, [named("回到整併前的內容：", back), named(workspaceUnreadable ? "放回案件：" : "放回已刪除的案件：", returned), named("之後新增、沒有變動：", stay), workspaceUnreadable && "還原前的資料讀不出來，已另存"].filter(Boolean).join("；"));
    payload.deletionLog = [entry, ...current.deletionLog]; // what was deleted for good stays known
    payload.revision = Math.max(Number(payload.revision) || 0, readStoredRevision()) + 1;
    const knownDocs = new Set(current.documentLibrary.documents.map(doc => doc.id)), unreadable = workspaceUnreadable && unreadableRaw();
    storeTogether([
      // Unreadable data is no state to come back to: it is kept aside instead.
      workspaceUnreadable ? [unreadablePrefix + Date.now(), unreadable] : [workspaceManager.undoKey, JSON.stringify({ ...current, at: entry.at, importedIds: ids, restoreId: entry.id, held: heldProjects(), addedDocIds: payload.documentLibrary.documents.map(doc => doc.id).filter(id => !knownDocs.has(id)) })],
      ...Object.entries(saved.entries).filter(([key]) => key !== saved.storageKey),
      [subtaskHoldKey, held.length ? JSON.stringify(held) : null],
      [saved.storageKey, JSON.stringify(payload)]
    ]);
    if (reload) reloadPage();
    return saved;
  }
  backupBeforeSubtaskMigration();
  Object.values(workspaceData).forEach(normalize);

  const children = (data, parentId = "") => data.tasks.filter(task => (task.parentId || "") === parentId);
  function descendants(data, id) {
    const result = [];
    const seen = new Set([id]);
    const queue = [...children(data, id)];
    while (queue.length) {
      const task = queue.shift();
      if (seen.has(task.id)) continue;
      seen.add(task.id); result.push(task); queue.push(...children(data, task.id));
    }
    return result;
  }
  function scope(data, task) { return task ? [task, ...descendants(data, task.id)] : data.tasks; }
  // ---- One place that says what counts as progress, what a parent derives from below, and what is late.
  const isCancelled = task => task?.status === "cancelled";
  const liveKids = (data, id) => children(data, id).filter(child => !isCancelled(child));
  // Required all the way up (to `stop`, exclusive of anything above it) and never cancelled.
  function requiredPath(data, task, stopId = "") {
    for (let up = task, guard = 0; up && guard < 64; up = data.tasks.find(item => item.id === up.parentId), guard++) {
      if (isCancelled(up) || up.required === false) return false;
      if (stopId && up.parentId === stopId) return true;
    }
    return true;
  }
  // Required items = tasks with nothing below them (cancelled ones do not count as "below"), required, not cancelled.
  // progress(data) / progress(projectId) = the whole case; progress(data, null, task) = under that task only.
  function progress(source, projectId = null, root = null) {
    const data = typeof source === "string" ? workspaceData[source] : source?.tasks ? source : workspaceData[projectId];
    if (!data) return { total: 0, done: 0, percent: 0, leaves: [], incomplete: [], pending: [], label: "還沒有必要事項" };
    const top = typeof root === "string" ? data.tasks.find(item => item.id === root) : root;
    const pool = top ? descendants(data, top.id) : data.tasks;
    const leaves = pool.filter(item => !isCancelled(item) && !liveKids(data, item.id).length && requiredPath(data, item, top?.id || ""));
    const incomplete = leaves.filter(item => item.status !== "done");
    const done = leaves.length - incomplete.length;
    // Counting is by the bottom-most items; but a task that has things below it is still finished by saying so,
    // so for "can this be delivered / completed" the required parents that are not marked done are pending too.
    const parents = pool.filter(item => !isCancelled(item) && liveKids(data, item.id).length && item.status !== "done" && requiredPath(data, item, top?.id || ""));
    return { total: leaves.length, done, percent: leaves.length ? Math.round(done / leaves.length * 100) : 0, leaves, incomplete, pending: [...incomplete, ...parents],
      label: leaves.length ? `必要事項 ${done}/${leaves.length} 完成` + (!incomplete.length && parents.length ? ` · ${parents.length} 項上層任務待確認完成` : "") : "還沒有必要事項" };
  }
  // What the work below says about a task: cancelled stays cancelled; with live required items below, they decide.
  function deriveStatus(data, task) {
    if (isCancelled(task)) return "cancelled";
    if (!liveKids(data, task.id).length) return task.status;
    const below = progress(data, null, task);
    if (!below.total) return task.status;
    if (!below.incomplete.length) return "done";
    const started = descendants(data, task.id).some(item => !isCancelled(item) && item.status !== "queue");
    return started ? "doing" : "queue";
  }
  // Late / due, for one task. Finished and cancelled work is never late.
  function dueInfo(task) {
    if (!task || task.status === "done" || isCancelled(task)) return { state: task?.status === "cancelled" ? "cancelled" : "done", days: null, dueAt: Infinity, short: "", display: "", overdue: false };
    const meta = getDueMeta(task.due, task.dueTime);
    return { ...meta, overdue: meta.state === "overdue" };
  }
  function summary(data, task = null) {
    const works = scope(data, task);
    const ids = new Set(works.map(item => item.id));
    const below = progress(data, null, task);
    const direct = below.leaves, incomplete = below.pending;
    const issues = data.issues.filter(issue => issue.status === "open" && (!task || ids.has(issue.taskId)));
    const requests = works.flatMap(item => item.requests || []);
    const waiting = requests.filter(item => item.state === "waiting");
    const revise = requests.filter(item => item.state === "revise");
    const active = works.filter(item => ["doing", "review"].includes(item.status));
    const overdue = works.filter(item => dueInfo(item).overdue);
    const changed = works.some(item => item.status === "done" && children(data, item.id).some(child => child.required && taskOpen(child)));
    return { works, direct, incomplete, issues, waiting, revise, active, overdue, changed };
  }
  function blockers(data, task, phase) {
    return (task.conditions || []).filter(condition => condition.phase === phase)
      // A condition on a task that is done, cancelled or no longer exists asks for nothing: it never holds anyone up.
      .filter(condition => { const source = data.tasks.find(item => item.id === condition.workId); return source && !["done", "cancelled"].includes(source.status); });
  }
  // What a condition currently asks of the person, in words, with the way out.
  function conditionNote(data, condition) {
    const source = data.tasks.find(item => item.id === condition.workId);
    if (!source) return "（原任務已移除，不再卡住；可解除）";
    if (source.status === "cancelled") return "（原任務已取消，不再卡住；可解除）";
    if (source.status === "done") return "（已完成）";
    return "（尚未完成，會卡住；完成它或按「解除條件」才會放行）";
  }
  function dependencyRows(data, task, riskOnly = false) {
    if (task.status === "done") return "";
    const requiredPath = work => work.required && (!work.parentId || requiredPath(data.tasks.find(parent => parent.id === work.parentId)));
    return task.conditions.map(condition => {
      const source = data.tasks.find(item => item.id === condition.workId);
      if (!source || source.status === "done" || isCancelled(source)) return "";
      const deadline = condition.latest || normalizeDateValue(task.due);
      const atRisk = requiredPath(task) && deadline && deadline <= localISODate();
      if (riskOnly && !atRisk) return "";
      const text = task.title + " · " + phaseNames[condition.phase] + "前需完成「" + source.title + "」";
      return '<button type="button" class="d-context-link" data-delivery-action="open" data-work="' + e(source.id) + '"><strong>' + (atRisk ? "交付風險 · " : "受阻 · ") + e(text) + '</strong><span>' + e(deadline ? "最晚處理 " + deadline : "還沒有最晚處理日") + '</span></button>';
    }).join("");
  }
  // One user action leaves one log entry. While a form is submitting, record() collects; flushRecords()
  // then writes a single entry per work: the meaningful event, with any state change appended to it.
  // File saves are dropped here because the document history already holds them.
  let recordBatch = null;
  // Every record says who (我的名字 of that moment), when, and from which page (`via`). `more`: what a completion adds, see transition.
  function writeRecord(data, task, title, detail = "", more = {}) {
    const entry = { id: uid("activity"), kind: "task", actor: appSettings.me(), title, detail, date: localISODate(), at: now(), via: place(), taskId: task?.id || "", ...more };
    if (!entry.changes && /→/.test(title + detail)) entry.changes = []; // arrows, but none of ours
    data.activity.unshift(entry);
    // What 復原 needs stays with the case's copy only: it can be long, and one is enough.
    if (task) { const { undo, ...copy } = entry; task.history.unshift({ ...copy, status: task.status }); }
    if (entry.undo) lastUndoable = { data, id: entry.id };
    return entry;
  }
  let lastUndoable = null; // what the form that is being saved wrote and can take back: the message after it offers 復原
  // A changed deadline is written as what it was and what it is now (`dueChange`), with full dates: 「明天」 would be wrong in a week.
  const dueText = (day, time = "") => { const date = normalizeDateValue(day); return date ? [date, time].filter(Boolean).join(" ") : "未排定"; };
  const dueChange = (name, from, to) => { const change = changed(name, from, to); return change && { ...change, more: { ...change.more, dueChange: { from, to } } }; };
  // The page one is on, in the words of its tab.
  function place() {
    if (/^今日/.test(openPanelName())) return "今日面板";
    if (window.settingsWindow?.isOpen) return "設定"; // i18n-data
    if (uiState.surface === "project") return uiState.projectTab === "board" ? workspaceData[uiState.projectId]?.tasks.some(item => item.id === uiState.focusRecordId) ? "任務頁" : "任務板" : uiState.projectTab === "timeline" ? "時間軸" : "案件頁";
    return { mine: "我的任務", cases: "案件列表", tree: "案件列表", canvas: "拓樸圖", map: "拓樸圖", list: "時間軸", docs: "文件庫" }[window.mobileWorkspace?.presentation() || uiState.view] || "";
  }
  // The same record stands in the case's list and in its task's: whatever is added to it later goes into every copy.
  const copiesOf = (data, id) => [...data.activity, ...data.tasks.flatMap(task => task.history || [])].filter(item => item.id === id);
  // ---- How a record reads, wherever it is listed.
  const titleOf = item => (item.undone ? "已復原：" : "") + recordWords(item, "title");
  // To the minute, in the time of this device. A document event has a day of its own; the oldest records have no time.
  function whenOf(item) {
    const at = item.at && !item.documentEventId ? new Date(item.at) : null;
    if (!at || isNaN(at)) return dayLabel(String(item.date || item.at || "").slice(0, 10));
    return dayLabel(localISODate(at)) + " " + [at.getHours(), at.getMinutes()].map(n => String(n).padStart(2, "0")).join(":");
  }
  const byline = item => [item.actor, item.via && `從「${item.via}」`].filter(Boolean).join(" · ");
  function recordFacts(item) {
    const files = (item.artifacts || []).map(ref => `<button type="button" class="d-record-file" data-workspace-action="open-file" data-file="${e(ref.fileId)}" data-version="${e(ref.versionId)}">${e(ref.name)}</button>`).join("");
    return [item.criteria && `<small class="d-record-by">對照完成標準：${e(item.criteria)}</small>`, files && `<div class="d-record-files">附檔 ${files}</div>`, byline(item) && `<small class="d-record-by">${e(byline(item))}</small>`,
      item.undone && `<small class="d-record-by">${e([item.undone.actor, whenOf(item.undone), "復原", item.undone.via && `· 從「${item.undone.via}」`].filter(Boolean).join(" "))}</small>`].filter(Boolean).join("");
  }
  // 任務紀錄. The latest completion that still stands can be taken back from here, long after the toast has gone.
  function historyRows(data, task) {
    const items = historyWithBelow(data, task), last = frozenCase(data) || isCancelled(task) ? null : items.find(item => item.completes && !item.undone);
    const offered = item => frozenCase(data) || isCancelled(task) || item.completes && item !== last ? null : undoable(data, item.id);
    return items.map(item => `<div class="d-history${item.undone ? " is-undone" : ""}"><time>${e(whenOf(item))}</time><div><strong>${e(titleOf(item))}</strong>${item.from ? `<small>來自子任務「${e(item.from)}」</small>` : ""}<p>${e(recordWords(item, "detail"))}</p>${recordFacts(item)}</div>${offered(item) ? undoButton(data, item) : ""}</div>`).join("") || emptyLine("還沒有紀錄。");
  }
  const undoButton = (data, entry, name = data.tasks.find(item => item.id === entry.completes)?.title || "", look = "d-done-act") => `<button type="button" class="${look}" data-delivery-action="undo-done" data-project="${e(projectOf(data))}" data-item="${e(entry.id)}" aria-label="復原「${e(name || entry.title)}」${name ? "的完成" : ""}">復原</button>`;
  // In 完整紀錄: the same offer, for what was removed, checked, received, sent or withdrawn. A completion is taken back on its task's page.
  const recordUndo = (data, entry) => !entry.completes && !frozenCase(data) && undoable(data, entry.id) ? undoButton(data, entry, "", "record-state") : "";
  const projectOf = data => Object.keys(workspaceData).find(id => workspaceData[id] === data) || "";
  // A line is written once, on the task it happened on. The parent's list also shows what was logged on the work below it
  // (a view only, nothing is copied), each marked with the sub-task it came from.
  function historyWithBelow(data, task) {
    const below = descendants(data, task.id).flatMap(child => (child.history || []).map(item => ({ ...item, from: child.title })));
    // Ticking a plain sub-task is written on its parent; its own page shows those lines too.
    const own = (data.tasks.find(item => item.id === task.parentId)?.history || []).filter(item => (item.completes === task.id || item.reopens === task.id) && !task.history.some(mine => mine.id === item.id));
    if (!below.length && !own.length) return task.history;
    return [...task.history, ...own, ...below].sort((a, b) => String(b.at || b.date).localeCompare(String(a.at || a.date)));
  }
  // How a log line reads in lists: its title, plus the sub-task / short note it is about when the title alone could be any of several.
  function activityLabel(data, item) {
    const note = recordWords(item, "detail").replace(/\s+/g, " ").trim();
    const task = item.taskId && data.tasks.find(work => work.id === item.taskId);
    const named = (text) => text && (item.title.includes(text) || note.includes(text));
    // A long note is left out whole rather than cut mid-sentence; the full text is in 完整紀錄.
    const parts = [titleOf(item)];
    if (note && note.length <= 28 && !item.title.includes(note)) parts.push(note);
    const tail = task && !named(task.title) ? "（" + task.title + "）" : "";
    return parts.join(" · ") + tail;
  }
  function record(data, task, title, detail = "", more = {}) {
    if (recordBatch) recordBatch.push({ data, task, title, detail, more });
    else return writeRecord(data, task, title, detail, more);
  }
  function flushRecords() {
    const batch = recordBatch || []; recordBatch = null;
    const isTransition = item => item.more.changes?.some(change => changeText(change) === item.title) && !item.detail?.includes("改派");
    const isFileNote = item => /^(保存文件|共用文件更新)/.test(item.title);
    const groups = new Map();
    for (const item of batch) { const key = item.data.activity + "|" + (item.task?.id || ""); (groups.get(key) || groups.set(key, []).get(key)).push(item); }
    for (const items of [...groups.values()].reverse()) {
      const meaningful = items.filter(item => !isTransition(item) && !isFileNote(item));
      const primary = meaningful.at(-1) || items.find(item => !isFileNote(item)) || items[0];
      const changes = items.filter(item => item !== primary && isTransition(item)).map(item => item.title);
      const extra = meaningful.filter(item => item !== primary).map(item => item.title + (item.detail ? "：" + item.detail : ""));
      const detail = [primary.detail, ...extra, changes.length && "（" + changes.join("；") + "）"].filter(Boolean).join(" · ");
      writeRecord(primary.data, primary.task, primary.title, detail, allChanges(...items.map(item => ({ more: { ...item.more, changes: item.more.changes || [] } }))));
    }
  }
  // Taken just before a one-step action changes memory; if the store refuses, memory is put back and nothing looks done.
  let pendingBefore = null;
  const begin = () => { pendingBefore = window.workspaceManager?.snapshot() || null; };
  function commit(message) {
    const saved = saveWorkspaceData();
    if (!saved && pendingBefore) window.workspaceManager.rollback(pendingBefore);
    pendingBefore = null;
    refreshProjectDataSurface();
    if (saved && message) showToast(message);
    return saved;
  }
  function openWork(projectId, taskId) {
    openProjectRoom(projectId, "board", true, taskId);
  }
  const oldFocusRecord = focusProjectRecord;
  focusProjectRecord = function(recordId) {
    if (projectRoomContent.querySelector(".d-work-detail") && workspaceData[uiState.projectId]?.tasks.some(task => task.id === recordId)) {
      projectRoomContent.scrollTop = 0;
      projectRoom.scrollTop = 0;
      const title = projectRoomHeader.querySelector("h1");
      title?.setAttribute("tabindex", "-1"); title?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior:"instant" });
      return;
    }
    return oldFocusRecord(recordId);
  };
  const frozenMessage = "案件已封存，只能查看，這次沒有變更。要修改請先還原案件。";
  const cancelledMessage = "這項任務已取消，只能查看，這次沒有變更。要修改請先按「恢復這項」。";
  const hasContentMessage = "沒有移除：這項子任務已有內容。請改用「取消這項」，內容會保留。";
  const unchangedStatus = { impact: "任務狀態沒有變動", next: "請重新開啟任務，確認內容後再試一次" };
  function badge(task) { return `<span class="d-status" data-status="${e(task.status)}">${statusName(task.status)}</span>`; }
  function workPeople(task) {
    const person = assignmentOf(task)?.person;
    return [person && "負責人：" + person, task.owner && "聯絡窗口：" + task.owner].filter(Boolean).join(" · ");
  }
  const workCurrent = task => task.status === "done" ? task.completionNote || "任務已完成" : task.detail || (task.criteria ? "完成標準：" + task.criteria : "");
  function action(label, name, id = "", extra = "") {
    return `<button type="button" class="d-action" data-delivery-action="${name}" data-work="${e(id)}" ${extra}>${label}</button>`;
  }
  const dateLabel = value => e(dayLabel(value)); // the site-wide date rule, escaped for HTML
  const dueLabel = (value, time = "") => getDueMeta(value, time).short; // the same rule for a deadline still open: late reads 「逾期 N 天」
  function workAppointment(data, task) {
    return task.dateAppointmentId && data.appointments.find(item => item.id === task.dateAppointmentId && item.taskId === task.id && item.status !== "cancelled");
  }
  function workAppointmentLabel(item) {
    return item ? [item.status === "held" ? "已舉行" : "行程", dayLabel(item.date, item.time)].filter(Boolean).join(" ") : "";
  }
  function workMeta(task, data, { calendar = false } = {}) {
    const due = normalizeDateValue(task.due);
    const assignment = assignmentOf(task);
    const handoff = normalizeDateValue(assignment?.due);
    return [workPeople(task), task.required === false && !isCancelled(task) && "非必要", due && "任務期限 " + (calendar ? calendarDate(due, task.dueTime) : taskOpen(task) && !frozenCase(data) ? dueLabel(due, task.dueTime) : dayLabel(due)), workAppointmentLabel(workAppointment(data, task)), handoff && handoff !== due && "交件日 " + (!frozenCase(data) && requestOutstanding(data, assignment) && !reviewable(assignment) ? dueLabel(handoff) : dayLabel(handoff))].filter(Boolean).join(" · ");
  }
  function milestoneDates(item) {
    return [item.plannedDate && "預計 " + dayLabel(item.plannedDate), item.committedDate && "已約定 " + dayLabel(item.committedDate),
      item.actualDate && "實際 " + dayLabel(item.actualDate)].filter(Boolean).join(" · ") || "日期待定";
  }
  // Explain why an accepted hand-off has not finished the work yet.
  function subHint(data, task) {
    if (task.status === "done") return "";
    const open = progress(data, null, task).pending.length;
    const assignment = assignmentOf(task);
    if (!open || assignment?.state !== "accepted") return "";
    return `<p class="d-sub-hint">對方交件已核對合格，但還有 ${open} 項子任務未完成；全部完成後才能完成這項任務。</p>`;
  }
  // Cancelled work is folded by default (you open it to look); everything else is open until the person folds it.
  const cancelledOpen = new Set();
  const rowOpen = task => isCancelled(task) ? cancelledOpen.has(task.id) : !collapsedRows.has(task.id);
  // What sits below a task, in the words the case header uses: the required items under it, not a count of rows.
  function belowText(data, task) {
    const kids = children(data, task.id);
    if (!kids.length) return "";
    const below = progress(data, null, task), cancelled = kids.filter(isCancelled).length;
    return [below.total && `自己底下必要事項 ${below.done}/${below.total} 完成`, cancelled && `${cancelled} 項已取消`].filter(Boolean).join(" · ");
  }
  // A task that carries a 應備清單 says how far it is, so a row does not look empty next to a list that is half done.
  function listProgressText(data, task) {
    const lists_ = (task.requests || []).filter(request => request.items?.length);
    if (!lists_.length) return "";
    const total = lists_.reduce((sum, request) => sum + request.items.length, 0);
    const ready = lists_.reduce((sum, request) => sum + lists.stats(data, request), 0);
    return `清單已備妥 ${ready}/${total} 項`;
  }
  const frozenCase = data => data?.lifecycle === "archived";
  // What 「⋯」 offers on a row: only what can be done right now, with the same conditions as the task page.
  function rowActions(data, task) {
    if (data?.lifecycle !== "active") return [];
    const parent = data.tasks.find(item => item.id === task.parentId);
    const open = { name: "open", label: "開啟任務" };
    if (isCancelled(task)) return isCancelled(parent) ? [] : [open, { name: "restore-work", label: "恢復" }];
    // On a cancelled task's own page everything below it is read-only as well.
    if (uiState.surface === "project" && uiState.projectTab === "board" && isCancelled(data.tasks.find(item => item.id === uiState.focusRecordId))) return [];
    const done = task.status === "done";
    return [
      { name: "sub", label: "新增子任務" }, open,
      { name: "edit", label: "編輯任務", hint: "名稱、期限、歸屬" },
      !done && { name: "assign", label: assignmentOf(task) ? "調整指派" : "指派" },
      // A plain sub-task is simply removed (with an undo); anything with content is cancelled instead, and a cancelled one can be brought back.
      isRemovable(data, task) ? { name: "remove-step", label: "移除", hint: "可復原", work: task.parentId, item: task.id, last: true }
        : !done && { name: "cancel-work", label: "取消這項", last: true }
    ].filter(Boolean);
  }
  // ---- 流向線. One way to draw a line, for the map, the case tree, 我的任務 and (as plain segments) the time line: the same curve, the same stroke
  // (--w-path / --w-late in tokens.css), red and thicker only on the way to something late.
  const flowCurve = (x1, y1, x2, y2, bend) => `M${x1} ${y1} C${x1 + bend} ${y1},${x2 - bend} ${y2},${x2} ${y2}`;
  const flowSVG = (paths, name = "") => `<svg class="flow${name ? " " + name : ""}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
  // From the line that comes down from above into this row; and that line itself, going on to the next one. Both are drawn, neither is a box with a
  // background: a box is moved to whole pixels, a drawn line is not, and where they met there was a step.
  const lineTo = (d, urgent, name) => flowSVG(`<path${urgent ? ' class="is-urgent"' : ""} d="${d}"/>`, name + (urgent ? " is-late" : ""));
  const branchLine = urgent => lineTo("M0 0 C0 70,30 100,100 100", urgent, "d-branch");
  const trunkLine = (urgent, name = "") => lineTo("M0 0 V100", urgent, "d-trunk" + name);
  // The state of one task, for every list: what mapStatusReader says first, else the task's own status. `rest`: whatever else is true of it.
  // Folded, a row speaks for what is below it too, as its node on the map does.
  function taskMark(reader, project, task, folded = false) {
    const data = workspaceData[project.id];
    if (!reader || frozenCase(data) || isCancelled(task)) return null;
    const mark = mapNodeStatus(reader, project, task, folded);
    if (!mark.text) return null;
    const others = mark.own.slice(mark.summed ? 0 : 1);
    return { tier: mark.tier, text: mark.text, others, rest: others.map(item => item.text), late: mark.own[0]?.kind === "late" };
  }
  const markTag = (mark, name = "") => mark ? `<span class="${name ? name + " " : ""}d-mark" data-tier="${mark.tier}">${e(mark.text)}</span>` : "";
  // What else is true besides that one state: of the task itself, and (`below`) of what is under it, counted as everywhere else.
  function moreMarks(reader, project, task, mark, below = true) {
    const data = workspaceData[project.id];
    if (frozenCase(data) || isCancelled(task)) return "";
    const under = below ? reader.total(project, liveBelow(data, task.id)) : [];
    const parts = [mark?.others.length && caseMarksHTML(mark.others, false), summary(data, task).changed && `<span class="state" data-tier="attention">子任務有變動，請再確認</span>`, under.length && `<span class="d-below-marks">子任務 ${caseMarksHTML(under)}</span>`].filter(Boolean);
    return parts.length ? `<span class="d-signals">${parts.join("")}</span>` : "";
  }
  // On a wide page a case's line runs straight across to its first task; the line to the others leaves it on the way (at 24 of its 70px). Red as far as the late one needs it.
  const caseLine = (first, any) => flowSVG([[0, 34.3, any], [34.3, 100, first]].sort((a, b) => a[2] - b[2]).map(([from, to, late]) => `<path${late ? ' class="is-urgent"' : ""} d="M${from} 50 H${to}"/>`).join(""), "d-case-line");
  const isUrgentBranch = (reader, project, task) => Boolean(reader) && !frozenCase(workspaceData[project.id]) && !isCancelled(task) && [task, ...liveBelow(workspaceData[project.id], task.id)].some(item => reader.of(project, item)[0]?.tier === "urgent");
  // Rows that hang on one line. A stretch of the line is red while something late is still to come on it.
  const workRows = (project, tasks, reader, depth = 0, branch = depth > 0) => {
    const urgent = tasks.map(task => isUrgentBranch(reader, project, task));
    return tasks.map((task, index) => workRow(project, task, depth, reader, branch && { urgent: urgent[index], ahead: urgent.slice(index + 1).some(Boolean), more: index < tasks.length - 1, first: !depth && !index })).join("");
  };
  function workRow(project, task, depth = 0, reader = mapStatusReader(), branch = null) {
    const data = workspaceData[project.id];
    const kids = children(data, task.id);
    const isOpen = rowOpen(task);
    const light = isLight(data, task);
    const cancelled = isCancelled(task);
    const lead = kids.length ? action(isOpen ? foldIcon : openIcon, "expand", task.id, `data-tree="row" aria-label="${isOpen ? "收合" : "展開"} ${e(task.title)}" aria-expanded="${isOpen}"`)
      : light ? `<label class="d-tree-check-hit"><input type="checkbox" class="d-tree-check" data-delivery-check="${e(task.id)}" data-work="${e(task.parentId)}" aria-label="完成「${e(task.title)}」" ${task.status === "done" ? "checked" : ""} ${frozenCase(data) ? "disabled" : ""}></label>`
      : `<span class="d-tree-dot" aria-hidden="true"></span>`;
    // A plain sub-task is ticked with its box, so the status tag only appears when it is something other than to-do / done.
    const mark = taskMark(reader, project, task, kids.length > 0 && !isOpen);
    const tag = mark ? markTag(mark, light ? "" : "d-status") : light && ["queue", "done"].includes(task.status) ? "" : badge(task);
    // The tag has taken the place of the status, and says how late it is: the line below then gives the status and the date itself.
    const facts = [mark && !light ? statusName(task.status) : "", mark?.rest.length ? (kids.length && !isOpen ? "這項：" : "") + mark.rest.join("、") : "", workMeta(task, data, { calendar: Boolean(mark?.late) }), listProgressText(data, task), belowText(data, task), summary(data, task).changed && !frozenCase(data) ? "子任務有變動，請再確認" : ""];
    // Everything else that can be done to the row sits behind one 「⋯」; no 「⋯」 when there is nothing to do (read-only case, a task under a cancelled one).
    const more = rowActions(data, task).length ? action(moreIcon, "row-menu", task.id, `data-project="${e(project.id)}" aria-label="「${e(task.title)}」的更多操作" title="更多操作" aria-haspopup="menu" aria-expanded="false"`).replace('class="d-action"', 'class="d-action d-row-more"') : "";
    return `<div class="d-tree-item" style="--depth:${Math.min(depth, 8)}">${branch?.more ? trunkLine(branch.ahead) : ""}
      <div class="d-tree-row${branch ? " is-branch" : ""}${light ? " is-light" : ""}${cancelled ? " is-cancelled" : ""}" data-work-row="${e(task.id)}">
        ${branch?.first ? caseLine(branch.urgent, branch.urgent || branch.ahead) : ""}${branch ? branchLine(branch.urgent) : ""}${isOpen && kids.length ? trunkLine(kids.some(kid => isUrgentBranch(reader, project, kid)), " is-start") : ""}${lead}
        <button class="d-work-link" type="button" data-delivery-action="open" data-project="${e(project.id)}" data-work="${e(task.id)}"><strong>${e(task.title)}</strong><small>${facts.filter(Boolean).map(e).join(" · ")}</small></button>
        ${tag}${doneTools(project.id, task)}
        ${more}
      </div>
      ${isOpen ? workRows(project, kids, reader, depth + 1) : ""}
    </div>`;
  }

  const oldSnapshot = getProjectSnapshot;
  getProjectSnapshot = function(project) {
    const data = workspaceData[project.id]; normalize(data);
    const s = summary(data);
    const base = oldSnapshot(project);
    const required = progress(data);
    const done = required.done;
    let state = base.state;
    if (data.lifecycle === "active" && !data.tasks.length && !s.issues.length && base.deadline.state !== "overdue") state = data.appointments.some(item => item.status === "scheduled") ? "已安排行程" : data.appointments.some(item => item.status === "held") ? "已有行程紀錄" : "待安排任務";
    if (data.lifecycle === "active" && required.total && !s.incomplete.length && !s.changed) state = "已備妥，待對外交付";
    else if (data.lifecycle === "active" && state === "已完成") state = "待確認交付範圍";
    if (data.lifecycle === "completed" && (s.incomplete.length || s.changed)) state = "已交付，有後續變動";
    if (s.changed && data.lifecycle === "active") state = "任務有變動，請再確認";
    return { ...base, progress: required.percent, completed: done, state, blockedTasks: [], currentTask: s.active[0] || null };
  };
  getTaskBlockers = () => []; // Legacy prerequisites are retained as history, not inferred gates.

  getProjectNodes = function(project) {
    const data = workspaceData[project.id]; normalize(data);
    return data.tasks.map((task, index) => ({
      id: task.id.startsWith("task-") ? task.id.slice(5) : task.id, linkedTaskId: task.id,
      type: "task", semanticMain: !task.parentId, x: 400 + index * 220, yOffset: 0,
      label: task.title, date: normalizeDateValue(task.due), current: ["doing", "review"].includes(task.status),
      summary: workCurrent(task), action: workCurrent(task),
      decision: "到任務頁查看問題與決策", next: openLight(data, task)[0]?.title || "開啟任務",
      evidence: data.files.filter(file => file.workIds?.includes(task.id)).map(file => file.name).join("、") || "尚未加入文件"
    }));
  };
  const oldInspector = openInspector;
  openInspector = function(nodeId) {
    const found = getNode(nodeId);
    if (found?.node.linkedTaskId) return openWork(found.project.id, found.node.linkedTaskId);
    // Old links to decisions/issues still lead to their original project context.
    const project = topologyProjects.find(item => item.nodes.some(node => node.id === nodeId));
    if (project) return openProjectRoom(project.id, "records");
    return oldInspector(nodeId);
  };

  renderTopology = function() {
    const paths = [], nodes = [];
    const projectY = new Map();
    const status = mapStatusReader();
    let cursor = 65, projectX = 0, rightEdge = 0;
    const projects = getPortfolioProjects();
    const narrow = workspace.clientWidth < 720;
    // Card sizes leave room for text that keeps its size on screen (--map-title / --map-note in delivery.css): two title lines, a mark and one detail line fit in a row.
    // On the phone goal, tasks and delivery date together are as wide as the screen at the smallest zoom.
    const nodeWidth = narrow ? 228 : 290, goalWidth = narrow ? 176 : 280, inset = narrow ? 16 : 40;
    const step = goalWidth + (narrow ? 28 : 74), row = 120;
    const mergeGap = narrow ? 36 : 74, tail = narrow ? 14 : 30;
    const dateWidth = narrow ? 130 : 158, padding = narrow ? 12 : 44;
    const columnWidth = inset + step + nodeWidth + mergeGap + tail + dateWidth + padding;
    // How many cases stand side by side depends on the width: setView asks again when that changed (the side bar folds, the window grows).
    window.mapColumns = () => getPortfolioProjects().length > 1 && workspace.clientWidth >= columnWidth * 1.25 ? 2 : 1;
    const columns = mapColumnsDrawn = mapColumns();
    const bandGap = 72;
    let bandStart = narrow ? 104 : 65, bandBottom = bandStart, nextColumnX = 0; // the phone's tabs lie over the top of the canvas
    // `urgent`: the way from the case down to something late or with an open problem.
    function connect(x1, y1, x2, y2, key, bend = Math.min(48, (x2 - x1) / 2), urgent = false) {
      paths[urgent ? "push" : "unshift"](`<path data-motion-edge="${e(key)}" data-path-project="${e(key.split("/")[0])}"${urgent ? ' class="is-urgent"' : ""} d="${flowCurve(x1, y1, x2, y2, bend)}"/>`);
    }
    // Each visible subtree exposes one exit, on the same axis as its heading.
    // Route from the middle outward so a returning curve clears the subtrees inside it.
    function joinBranches(branches, y, prefix, gap) {
      const right = branches.reduce((max, branch) => Math.max(max, branch.exitX), 0);
      const spread = branches.at(-1).y - branches[0].y;
      const extraRoom = Math.min(gap, Math.max(0, spread - 3 * row) * .12);
      const joinX = right + gap + extraRoom;
      const center = branches.find(branch => branch.top < y && y < branch.bottom);
      function route(side) {
        let clearance = center?.exitX || 0;
        for (const branch of side) {
          clearance = Math.max(clearance, branch.exitX);
          if (branch.exitX < clearance) {
            connect(branch.exitX, branch.y, clearance, branch.y, prefix + "lead/" + branch.key);
          }
          connect(clearance, branch.y, joinX, y, prefix + branch.key, (joinX - clearance) / 2);
        }
      }
      route(branches.filter(branch => branch.y <= y).reverse());
      route(branches.filter(branch => branch.y > y));
      return joinX;
    }
    function visibleBranches(project, data, siblings, parentId) {
      const limit = visibleCounts.get(parentId) || 4;
      const urgentIn = tasks => tasks.some(task => [task, ...liveBelow(data, task.id)].some(item => status.of(project, item)[0]?.tier === "urgent"));
      const branches = siblings.slice(0, limit).map(task => {
        const kids = liveKids(data, task.id);
        const shown = kids.length && expanded.has(task.id) ? visibleBranches(project, data, kids, task.id) : [];
        const rows = shown.reduce((sum, branch) => sum + branch.rows, 0) || 1;
        return {task, childCount:kids.length, shown, rows, urgent:urgentIn([task])};
      });
      if (siblings.length > limit) branches.push({parentId, remaining:siblings.length - limit, rows:1, hidden:siblings.slice(limit), urgent:urgentIn(siblings.slice(limit))});
      return branches;
    }
    function layoutTask(project, branch, x, width, dated) {
      if (branch.remaining) return moreNode(branch, x, width, project);
      const {task, childCount, shown} = branch;
      const data = workspaceData[project.id];
      const top = cursor, nodeIndex = nodes.length;
      let y, exitX = x + width;
      if (shown.length) {
        const childX = exitX + (narrow ? 28 : 62);
        const childWidth = nodeWidth - (narrow ? 12 : 26);
        const laid = shown.map(child => layoutTask(project, child, childX, childWidth, dated));
        y = (laid[0].y + laid.at(-1).y) / 2;
        laid.forEach(child => connect(exitX, y, child.x, child.y, `${project.id}/${task.id}/${child.key}`, undefined, child.urgent));
        exitX = dated && laid.length > 1
          ? joinBranches(laid, y, `${project.id}/join/${task.id}/`, narrow ? 36 : 60)
          : laid.reduce((max, child) => Math.max(max, child.exitX), exitX);
      } else {
        y = cursor + row / 2;
        cursor += row;
      }
      const mark = mapNodeStatus(status, project, task, childCount > 0 && !expanded.has(task.id));
      const late = mark.own[0]?.kind === "late";
      // The mark names one thing; whatever else is true of this task goes to the detail line.
      const others = mark.own.slice(mark.summed ? 0 : 1).map(item => item.text);
      const delivered = data.lifecycle === "completed" ? data.issues.filter(issue => issue.status === "open" && issue.taskId === task.id).length : 0;
      const info = [mark.summed && others.length ? "這項：" + others.join("、") : others.join(" · "), delivered && delivered + " 個待解決問題", workMeta(task, data, {calendar:late && dueInfo(task).overdue})].filter(Boolean).join(" · ");
      const word = statusName(task.status);
      const spoken = [task.title, mark.text && (mark.summed ? "含底下的任務：" : "") + mark.text, word, info].filter(Boolean).join("，");
      // Before its sub-tasks, so Tab walks the map from a task down to what is under it.
      nodes.splice(nodeIndex, 0, `<article data-motion-key="work/${e(task.id)}" class="d-map-node" data-tier="${mark.tier}" style="--work-node-width:${width}px;left:${x}px;top:${y}px" data-map-project="${e(project.id)}" data-has-issues="${mark.own.some(item => item.kind === "issue")}">
        <button type="button" class="d-map-open" data-delivery-action="open" data-project="${e(project.id)}" data-work="${e(task.id)}" title="${e([task.title, mark.text].filter(Boolean).join("｜"))}" aria-label="${e(spoken)}">${mapMark(mark.tier, mark.text || word)}<strong>${e(task.title)}</strong>${info ? `<small>${e(info)}</small>` : ""}</button>
        ${childCount ? action(`${ic(expanded.has(task.id) ? "minus" : "plus", "sm")} ${childCount}`, "expand", task.id, `aria-expanded="${expanded.has(task.id)}" aria-label="展開或收合 ${e(task.title)} 的子任務"`) : ""}
      </article>`);
      return {x, y, exitX, top, bottom:cursor, key:task.id, urgent:branch.urgent};
    }
    function moreNode({parentId:id, remaining:count, hidden, urgent}, x, width, project) {
      const top = cursor, y = cursor + row / 2; cursor += row;
      const data = workspaceData[project.id], list = status.total(project, hidden.flatMap(task => [task, ...liveBelow(data, task.id)]));
      nodes.push(`<div data-motion-key="more/${e(id)}" class="d-map-more" data-map-project="${e(project.id)}" data-tier="${list[0]?.tier || "normal"}" style="--work-node-width:${width}px;left:${x}px;top:${y}px">${action(`<span>再顯示 ${Math.min(4, count)} 項 · 尚有 ${count} 項</span>${list.length ? mapMark(list[0].tier, mapSummary(list)) : ""}`, "more", id, `data-project="${e(project.id)}"`)}</div>`);
      return {x, y, exitX:x + width, top, bottom:cursor, key:`more/${id}`, urgent};
    }
    for (const [projectIndex, project] of projects.entries()) {
      projectX = projectIndex % columns === 0 ? 0 : nextColumnX;
      const data = workspaceData[project.id]; normalize(data);
      const goalIndex = nodes.length;
      const roots = liveKids(data, "");
      const branches = visibleBranches(project, data, roots, project.id);
      // Let a branch grow around its current position using the space between rows first.
      const extraRows = branches.reduce((sum, branch) => sum + branch.rows - 1, 0);
      cursor = bandStart - Math.min(bandGap - 8, extraRows * row / 2);
      const delivered = data.lifecycle === "completed";
      const deliveryDate = delivered ? data.goal.acceptedAt?.slice(0,10) : data.deadlineDate;
      const workX = projectX + inset + step;
      const laid = branches.map(branch => layoutTask(project, branch, workX, nodeWidth, Boolean(deliveryDate)));
      const label = delivered ? "已對外交付" : "預計交付";
      const y = laid.length ? (laid[0].y + laid.at(-1).y) / 2 : cursor + row / 2;
      if (!laid.length) cursor += row;
      projectY.set(project.id, y);
      const goalX = projectX + inset;
      laid.forEach(child => connect(goalX + goalWidth, y, child.x, child.y, `${project.id}/goal/${child.key}`, undefined, child.urgent));
      const goalMark = mapGoalStatus(status, project);
      const s = summary(data);
      let projectRight = laid.reduce((right, branch) => Math.max(right, branch.exitX), goalX + goalWidth);
      if (deliveryDate) {
        const edgeKey = project.id + "/delivery/";
        const joinX = laid.length ? joinBranches(laid, y, edgeKey, mergeGap) : projectRight;
        const dateX = joinX + tail + (laid.length ? 0 : mergeGap);
        connect(joinX, y, dateX, y, edgeKey + "finish");
        nodes.push(`<button type="button" class="d-delivery-end" data-tier="${delivered ? "normal" : goalMark.deadline}" style="left:${dateX}px;top:${y}px" data-motion-key="delivery/${e(project.id)}" data-map-project="${e(project.id)}" data-has-issues="${Boolean(s.issues.length)}" data-delivery-action="show-delivery" data-project="${e(project.id)}" data-delivery-date="${e(deliveryDate)}" aria-label="${e(project.name)}，${label} ${e(delivered ? dayLabel(deliveryDate) : dueLabel(deliveryDate, data.deadlineTime))}，開啟案件時間軸"><i class="chron-mark ${delivered ? "actual" : "plan"}" aria-hidden="true"></i><span>${label}<time datetime="${e(deliveryDate)}">${e(delivered ? dayLabel(deliveryDate) : dueLabel(deliveryDate, data.deadlineTime))}</time></span></button>`);
        projectRight = dateX + dateWidth;
      }
      rightEdge = Math.max(rightEdge, projectRight);
      const goal = data.goal.title || project.name;
      const required = progress(data);
      const state = getProjectSnapshot(project).state;
      const facts = [goalMark.text ? "" : state, required.total ? required.label : ""].filter(Boolean).join(" · ") || state;
      nodes.splice(goalIndex, 0, `<article data-motion-key="goal/${e(project.id)}" class="d-map-goal" data-tier="${goalMark.tier}" style="--work-node-width:${goalWidth}px;left:${goalX}px;top:${y}px" data-map-project="${e(project.id)}" data-has-issues="${Boolean(s.issues.length)}">
        <button type="button" data-open-project="${e(project.id)}" title="${e([goal, goalMark.text].filter(Boolean).join("｜"))}" aria-label="${e([goal === project.name ? "交付目標" : project.name + "，交付目標", goal, goalMark.text, facts].filter(Boolean).join("，"))}"><span class="d-map-goal-text"><small>${goal === project.name ? "交付目標" : e(project.name)}</small><strong>${e(goal)}</strong>${goalMark.text ? mapMark(goalMark.tier, goalMark.text) : ""}<span class="d-map-facts">${e(facts)}</span></span>${laid.length || deliveryDate ? `<i class="d-map-leader${laid.some(child => child.urgent) ? " is-urgent" : ""}" aria-hidden="true"></i>` : ""}</button>
      </article>`);
      // A wide case only displaces its neighbor in this row.
      nextColumnX = Math.max(columnWidth, projectRight + padding);
      bandBottom = Math.max(bandBottom, cursor + bandGap);
      if (projectIndex % columns === columns - 1) bandStart = bandBottom;
    }
    cursor = bandBottom;
    topologyLayout = { width: rightEdge + padding, height: cursor, projectY };
    mapStage.style.setProperty("--work-node-width", nodeWidth + "px");
    mapStage.style.setProperty("--delivery-end-width", dateWidth + "px");
    mapStage.style.width = `${topologyLayout.width}px`; mapStage.style.height = `${cursor}px`;
    mapStage.innerHTML = `<svg class="topology-svg flow" viewBox="0 0 ${topologyLayout.width} ${cursor}" aria-hidden="true">${paths.join("")}</svg>${nodes.join("")}`;
    updatePortfolioSummary(); updateFocusClasses(); applyTransform();
  };
  const oldFocusClasses = updateFocusClasses;
  updateFocusClasses = function() {
    oldFocusClasses();
    mapStage.querySelectorAll("[data-map-project]").forEach(node => {
      node.classList.toggle("is-muted", Boolean(uiState.focusProjectId && uiState.focusProjectId !== node.dataset.mapProject));
    });
    mapStage.querySelectorAll("[data-path-project]").forEach(path => path.classList.toggle("is-muted", Boolean(uiState.focusProjectId && uiState.focusProjectId !== path.dataset.pathProject)));
  };
  // 只看要注意的: the calm nodes step back further. Nothing is hidden and nothing moves.
  document.addEventListener("click", event => {
    const button = event.target.closest('[data-action="map-alerts"]');
    if (!button) return;
    const on = mapStage.classList.toggle("alerts-only");
    document.querySelectorAll('[data-action="map-alerts"]').forEach(item => item.setAttribute("aria-pressed", String(on)));
  });
  // Tab can reach a node outside the canvas. The browser would scroll the clipped canvas to it, and the pointer would then be off by that much: pan there instead.
  mapViewport.addEventListener("scroll", () => { mapViewport.scrollLeft = mapViewport.scrollTop = 0; });
  let tabbing = false;
  document.addEventListener("keydown", event => { tabbing = event.key === "Tab"; }, true);
  document.addEventListener("pointerdown", () => { tabbing = false; }, true);
  mapStage.addEventListener("focusin", event => {
    if (!tabbing) return;
    mapViewport.scrollLeft = mapViewport.scrollTop = 0;
    const box = event.target.getBoundingClientRect(), view = mapViewport.getBoundingClientRect(), edge = 24, k = appLayoutScale();
    const shift = (from, to, low, high) => from < low ? low - from : to > high ? Math.max(low - from, high - to) : 0;
    const dx = shift(box.left, box.right, view.left + edge, view.right - edge), dy = shift(box.top, box.bottom, view.top + (phoneLayout.matches ? 64 : edge), view.bottom - edge);
    if (!dx && !dy) return;
    uiState.x += dx / k; uiState.y += dy / k; applyTransform();
  });
  const oldAim = aimMap;
  aimMap = function() {
    oldAim();
    const projectId = uiState.focusProjectId;
    if (!projectId || mapAimPending) return;
    const goal = mapStage.querySelector(`.d-map-goal[data-map-project="${CSS.escape(projectId)}"]`);
    if (goal) {
      const end = mapStage.querySelector(`.d-delivery-end[data-map-project="${CSS.escape(projectId)}"]`);
      const center = end ? (end.offsetLeft + end.offsetWidth - goal.offsetLeft) / 2 :
        workspaceData[projectId].tasks.length ? 320 : goal.offsetWidth / 2;
      // A case wider than the screen is brought in as a whole, as far as the smallest zoom goes.
      const fits = Math.max(minMapScale(), (mapViewport.clientWidth - 24) / (center * 2));
      if (uiState.scale > fits) { uiState.scale = fits; uiState.y = mapViewport.clientHeight / 2 - topologyLayout.projectY.get(projectId) * fits; }
      uiState.x = mapViewport.clientWidth / 2 - (parseFloat(goal.style.left) + center) * uiState.scale;
      applyTransform();
    }
  };
  const oldSetView = setView;
  setView = function(view, options) {
    caseOrder = null;
    if (uiState.surface !== "project") renderTopology();
    return oldSetView(view, options);
  };
  // The stored data could not be read: say so plainly and offer the ways back. Never the built-in samples dressed up as the person's cases.
  const unreadableCard = () => `<section class="empty-page w-unreadable" role="alert"><h2>資料無法讀取</h2>
    <p>這台裝置上保存的資料讀不出來，為了保護原始資料，已暫停所有寫入。畫面上不會顯示任何案件，也不會拿範例頂替。</p>
    <p>可以匯入先前的備份還原；也可以先把讀不出來的原始內容下載保存，再另行處理。</p>
    <div class="d-actions"><button type="button" class="primary-action" data-workspace-action="import">匯入備份還原</button>
    <button type="button" class="d-action" data-workspace-action="download-raw">下載原始資料</button></div></section>`;
  window.unreadableCard = unreadableCard;
  // The desktop 案件 tab: each case is a block with its own header (kept in view while its tasks scroll by) and a fold.
  // A case with a lot in it starts folded when there are other cases to reach; what the person chooses is remembered (not saved).
  const caseFold = new Map();
  const caseFoldLabel = (folded, count) => folded ? `展開 ${count} 項任務` : "收合";
  // 「7 天後」「逾期 11 天」: the number is what is read across a room, the words around it stay small. A plain date is one piece.
  const bigDays = text => /\d+ 天/.test(text) ? e(text).replace(/(\d+) 天/, "<b>$1</b> 天") : `<b class="is-words">${e(text)}</b>`;
  // Every state of the whole case, most important first: the sum its node on the map shows, not cut to two.
  function caseMarks(project, reader = mapStatusReader()) {
    const data = workspaceData[project.id];
    if (frozenCase(data)) return [];
    const tasks = liveBelow(data, ""), ids = new Set(tasks.map(task => task.id));
    const days = Math.max(0, ...tasks.flatMap(task => reader.of(project, task)).filter(item => item.kind === "late").map(item => item.days));
    return reader.total(project, tasks, reader.issuesIn(project).filter(issue => !ids.has(issue.taskId)).length).map(item => item.kind === "late" ? { ...item, days } : item);
  }
  const deliveryOf = project => {
    const data = workspaceData[project.id], deadline = getProjectDeadline(project);
    // One way to write how long is left, wherever cases are compared: 「N 天後」 and the date beside it, never a date in the place of the number.
    const calendar = calendarDate(data.deadlineDate, data.deadlineTime), open = !["done", "unscheduled"].includes(deadline.state);
    return { deadline, short: open && deadline.state !== "overdue" && deadline.days > 0 ? `${deadline.days} 天後` : deadline.short, date: open ? calendar : "",
      detail: open ? `${calendar} · ${deadline.label}` : deadline.detail, tier: deadline.state === "overdue" ? "urgent" : deadline.state === "today" ? "attention" : "normal",
      note: open ? calendar + " 交付" : deadline.state === "done" ? deadline.detail : "交付日" };
  };
  // The order of the 案件 list (PROJECT.md 操作規則 13): cases with something late first, the others after them, each by delivery day; then no day yet, then delivered.
  // It is worked out on the way to the page. While one works in the list it stays: ticking off the late task must not make its case jump away.
  let caseOrder = null;
  function casesInOrder(reader) {
    const projects = getPortfolioProjects(), known = caseOrder && caseOrder.length === projects.length && projects.every(project => caseOrder.includes(project.id));
    if (!known) {
      const rank = project => { const { deadline } = deliveryOf(project);
        return deadline.state === "done" ? 3 : deadline.state === "overdue" || caseMarks(project, reader).some(item => item.kind === "late") ? 0 : deadline.state === "unscheduled" ? 2 : 1; };
      const keys = new Map(projects.map(project => [project, [rank(project), getProjectDeadline(project).dueAt]]));
      caseOrder = [...projects].sort((a, b) => { const x = keys.get(a), y = keys.get(b); return x[0] - y[0] || (x[1] === y[1] ? 0 : x[1] - y[1]); }).map(project => project.id);
    }
    return caseOrder.map(id => projects.find(project => project.id === id));
  }
  const caseMarksHTML = (marks, counted = true) => marks.map(item => `<span class="state" data-tier="${item.tier}">${e(item.text)}${counted && item.kind === "late" ? " 項" : ""}</span>`).join("");
  // What the marks cannot say: a case paused, prepared, with changes. 「有逾期任務」「期限接近」「進行中」 are already on the line.
  function caseState(project, marks) {
    const data = workspaceData[project.id], state = getProjectSnapshot(project).state;
    return marks.length && !summary(data).changed && data.lifecycle === "active" || /期限接近|有逾期|^進行中$/.test(state) ? "" : state;
  }
  // The desktop 案件 tab. A case is one unit laid out as on the map: how long until delivery, the case, and its tasks on lines that start from it.
  // The days stand in one column, so the cases can be compared by running down it.
  function portfolioList() {
    if (workspaceUnreadable) return unreadableCard();
    const reader = mapStatusReader(), projects = casesInOrder(reader).filter(project => !uiState.focusProjectId || project.id === uiState.focusProjectId);
    if (!projects.length) return noCasesPage("還沒有案件", "一個案件就是一個交付目標，任務、文件和期限都放在裡面。");
    return `<div class="d-portfolio-list">${projects.map(project => {
      const data = workspaceData[project.id];
      const count = data.tasks.filter(task => !isCancelled(task)).length;
      const folded = caseFold.has(project.id) ? caseFold.get(project.id) : projects.length > 1 && count > 12;
      const required = progress(data), marks = caseMarks(project, reader), { short, tier, note } = deliveryOf(project);
      const quiet = [caseState(project, marks), required.total && required.label].filter(Boolean).join(" · ") || "開啟案件";
      const goal = data.goal.title && data.goal.title !== project.name ? data.goal.title : "";
      return `<section class="d-portfolio-project${folded ? " is-folded" : ""}" data-mobile-case="${e(project.id)}"><div class="d-case-head"><button type="button" class="d-project-link" data-open-project="${e(project.id)}"><span class="d-case-days" data-tier="${tier}"><span>${bigDays(short)}</span><small>${e(note)}</small></span><span class="d-case-name"><strong>${e(project.name)}</strong>${goal ? `<span class="d-case-goal">${e(goal)}</span>` : ""}${marks.length ? `<span class="d-case-marks">${caseMarksHTML(marks)}</span>` : ""}<small>${e(quiet)}</small></span></button>${count ? `<button type="button" class="d-action d-case-fold" data-delivery-action="fold-case" data-project="${e(project.id)}" data-count="${count}" aria-expanded="${!folded}">${caseFoldLabel(folded, count)}</button>` : ""}</div><div class="d-case-works">${workRows(project, children(data), reader, 0, true) || emptyLine("還沒有任務。先寫下第一件要做的事。", data.lifecycle === "active" ? action("新增任務", "home-first", "", `data-project="${e(project.id)}"`) : "")}</div></section>`;
    }).join("")}</div>`;
  }
  renderMobileOverview = function() { leavePage(); mobileOverview.innerHTML = portfolioList(); };
  renderList = function() {
    leavePage();
    if (uiState.view === "mine") { listView.innerHTML = myWorkHome(); joinTitles(); return; }
    if (uiState.view === "cases") { listView.innerHTML = portfolioList(); return; } // same case list the phone shows
    const projects = uiState.focusProjectId ? getPortfolioProjects().filter(project => project.id === uiState.focusProjectId) : getPortfolioProjects();
    if (!projects.length) { listView.innerHTML = workspaceUnreadable ? unreadableCard() : noCasesPage("還沒有日期", "建立案件並填上期限後，會依日期排在這裡。"); return; }
    listView.innerHTML = `${workTimeline.render(projects)}<details class="chron-history"><summary>完整紀錄</summary><div class="event-tree">${projects.map(project => {
      const data = workspaceData[project.id];
      const items = data.activity;
      return `<details class="tree-project" open><summary><strong>${e(project.name)}</strong><span>${e(getProjectSnapshot(project).state)}</span></summary><div class="tree-events">${items.map(item => {
        const issueId = item.id.startsWith("activity-") ? item.id.slice(9) : item.id;
        const linkedIssue = data.issues.find(issue => issue.id === issueId);
        const tab = linkedIssue ? "records" : item.taskId ? "board" : "activity";
        return `<button class="tree-event" type="button" data-open-project-tab="${tab}" data-project-id="${e(project.id)}" data-record-id="${e(linkedIssue?.id || item.taskId || item.id)}"><time>${e(item.at ? whenOf(item) : dayLabel(item.date))}</time><strong>${e(activityLabel(data, item))}</strong><small>${e([byline(item), linkedIssue ? "開啟問題" : "開啟紀錄"].filter(Boolean).join(" · "))}</small></button>`;
      }).join("") || emptyLine("還沒有紀錄。")}</div></details>`;
    }).join("")}</div></details>`;
  };
  const oldAttention = getAttentionItems;
  getAttentionItems = function() {
    const items = oldAttention();
    for (const project of getPortfolioProjects()) {
      const data = workspaceData[project.id];
      if (data.lifecycle !== "completed") for (const item of data.appointments) {
        if (item.status !== "scheduled") continue;
        const due = getDueMeta(item.date, item.time);
        if (due.days === null || due.days < 0 || due.days > 7) continue;
        const work = data.tasks.find(task => task.id === item.taskId);
        items.push({priority:due.days === 0 ? 0 : 1, dueAt:due.dueAt, days:due.days, projectId:project.id, recordId:work?.id || "", appointmentId:item.id,
          kind:"行程", title:item.title, context:[dayLabel(item.date, item.time),work?.title,item.place].filter(Boolean).join(" · ")});
      }
      for (const task of workspaceData[project.id].tasks) {
        if (isCancelled(task)) continue;
        for (const milestone of task.milestones || []) {
          if (milestone.actualDate) continue;
          const due = getDueMeta(milestone.committedDate || milestone.plannedDate);
          if (!["overdue", "today", "soon"].includes(due.state)) continue;
          items.push({ priority: due.state === "overdue" ? 0 : 1, dueAt: due.dueAt, days: due.days, late: due.state === "overdue", projectId: project.id, tab: "board", recordId: task.id, milestoneId: milestone.id, kind: "重要日期", title: milestone.title, context: `${task.title} / ${due.both} / ${milestone.committedDate ? "已約定" : "預計"}` });
        }
      }
    }
    items.push(...attentionTaskItems());
    return items.filter(item => !["completed", "archived"].includes(workspaceData[item.projectId]?.lifecycle)).sort((a, b) => a.priority - b.priority || a.dueAt - b.dueAt);
  };

  function appointmentRow(item, work, projectId, context) {
    const when = dayLabel(item.date, item.time);
    const detail = [when, item.place, context, item.status === "scheduled" && item.date < localISODate() && "尚未記錄結果", item.status === "held" && "已舉行", item.status === "cancelled" && "已取消"].filter(Boolean).join(" · ");
    return `<button type="button" class="d-context-link" data-delivery-action="appointment" data-project="${e(projectId)}" data-work="${e(work?.id || "")}" data-item="${e(item.id)}"><strong>${e(item.title)}</strong><span>${e(detail)}</span></button>`;
  }

  function agenda(project, data, task = null) {
    const upcoming = [], past = [];
    const works = new Map(data.tasks.map(work => [work.id,work]));
    for (const item of data.appointments) {
      if (task && item.taskId !== task.id) continue;
      const work = works.get(item.taskId);
      const html = appointmentRow(item, work, project.id, task ? "" : work?.title || "整個案件");
      (item.status === "scheduled" && item.date >= localISODate() ? upcoming : past).push({date:item.date, time:item.time || "", html});
    }
    if (!task) {
      for (const work of data.tasks.filter(work => !isCancelled(work))) for (const item of work.milestones) {
        if (item.actualDate) continue;
        const date = item.committedDate || item.plannedDate;
        const when = item.committedDate ? "已約定 " + dueLabel(date) : date ? "預計 " + dueLabel(date) : "日期待定";
        upcoming.push({date:date || "9999", time:"", html:`<button type="button" class="d-context-link" data-delivery-action="open-milestone" data-work="${e(work.id)}" data-item="${e(item.id)}"><strong>${e(item.title)}</strong><span>${e([when, work.title, workPeople(work)].filter(Boolean).join(" · "))}</span></button>`});
      }
    }
    const byTime = (a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
    return `<section class="d-section d-agenda${task ? " d-part" : ""}"><div class="d-section-title">${task ? `<div><h4>行程</h4><p class="d-help">有時間地點的安排，例如會面、到場。</p></div>` : "<h3>案件行程</h3>"}${action(task && (normalizeDateValue(task.due) || workAppointment(data, task)) ? "另排行程" : "新增行程", "appointment", task?.id)}</div>
      ${!task && !upcoming.length && !past.length ? emptyLine("還沒有行程。會面、到場這類有時間地點的安排，記在這裡。") : ""}
      ${upcoming.sort(byTime).map(row=>row.html).join("")}
      ${past.length ? `<details><summary>過往與取消的行程 · ${past.length}</summary>${past.sort((a,b)=>byTime(b,a)).map(row=>row.html).join("")}</details>` : ""}</section>`;
  }

  // The state of one exchange beside the task list, in the words of its row on home.
  function briefMark(request, brief, today) {
    const due = brief.check ? "" : brief.waiting ? brief.late : brief.day, [text, tone] = homeTag(brief.late && brief.late < today ? brief.late : due, today);
    const mark = tone === "is-overdue" ? ["urgent", text] : brief.waiting ? ["waiting", waitsFor(brief)] : tone === "is-today" ? ["attention", text] : requestWaitsOnMe(request, brief) ? ["attention", brief.check ? "核對" : "補件"] : null;
    return mark && { text: mark[1], html: `<span class="state" data-tier="${mark[0]}">${mark[0] === "waiting" ? cutHTML(mark[1]) : e(mark[1])}</span> ` };
  }
  // The task itself is late and what it is about has no late day of its own: the row says so, and no second row does.
  function heldToTask(brief, task, today) {
    const late = dueInfo(task).overdue ? normalizeDateValue(task.due) : "";
    if (!late || brief.late && brief.late < today || dueInfo({ due: brief.check ? "" : brief.day, status: "queue" }).overdue) return brief;
    return { ...brief, late, detail: [brief.detail, "任務期限 " + dayLabel(late) + " 已過"].filter(Boolean).join(" · ") };
  }
  // One exchange beside the task list: the same row as on home. There is no button, so what I have to do is in the label or begins the line.
  function briefHTML(task, request, brief, today) {
    const mark = briefMark(request, brief, today), label = mark?.text || "", line = brief.waiting ? waitingRow({ ...brief, whom: waitsFor(brief), label, places: [task.title] }) : askRow({ ...brief, label, shown: [label], places: [task.title] });
    return `<strong>${e(brief.title)}</strong><span>${mark?.html || ""}${waitingNoteHTML(line)}</span>`;
  }
  function overview(project, data) {
    const s = summary(data);
    const today = localISODate();
    const folded = new Set(todayRows(project.id).folded.map(({ row }) => row.briefKey));
    const coordination = data.tasks.filter(taskOpen).flatMap(task =>
      outstandingRequests(data, task).flatMap(request => requestBriefs(data, task, request, today).filter(brief => !folded.has(briefKey(task, request, brief))).map(brief => ({task, request, brief: heldToTask(brief, task, today)}))));
    const spoken = new Set(coordination.flatMap(({task, brief}) => [task.id, brief.sourceLate && brief.sourceId])), overdue = s.overdue.filter(task => !spoken.has(task.id)); // late, and said by a row of its own exchange
    const risks = data.tasks.map(task => dependencyRows(data,task,true)).join("");
    const needsAttention = !frozenCase(data) && (risks || coordination.length || s.issues.length || overdue.length || s.changed);
    const canDeliver = data.tasks.length > 0 && !s.incomplete.length && !s.changed;
    // A goal that only repeats the case name is not shown a second time; its buttons stay.
    const sameGoal = !data.origin; // the goal itself is in the heading, on every tab
    return `<div class="project-surface d-overview">
      ${data.tasks.some(task => task.checklist?.length) ? `<section class="d-legacy-note"><p>這個案件還有舊版小事項（${data.tasks.reduce((sum, task) => sum + (task.checklist?.length || 0), 0)} 項），目前沒有轉成子任務。</p>${action("整併為子任務", "merge-legacy")}</section>` : ""}
      <div class="d-overview-grid"><section><div class="d-section-title"><h3>案件任務</h3><div class="d-actions">${!data.tasks.length && data.lifecycle === "active" && data.appointments.some(item => item.status === "held") ? action("記錄對外交付", "accept-goal") : ""}${action(data.tasks.length ? ic("plus", "sm") + "新增任務" : "新增第一項任務", "create")}</div></div>
      ${workRows(project, children(data), mapStatusReader()) || `<div class="d-empty">還沒有任務。先寫下第一件要做的事。${data.origin ? "<p>延伸自「" + e(originName(data)) + "」</p>" : ""}${data.goal.criteria ? "<p>完成標準：" + e(data.goal.criteria) + "</p>" : ""}</div>`}</section>
      <aside class="d-side">
        ${needsAttention ? `<section class="d-attention"><h3>要處理與跟進</h3>${risks}
          ${overdue.map(task => `<button type="button" class="d-context-link" data-delivery-action="open" data-work="${e(task.id)}"><strong>${e(task.title)}</strong><span><b class="d-late">${dueLabel(task.due, task.dueTime)}</b> · 原訂 ${dateLabel(task.due)} 完成</span></button>`).join("")}
          ${coordination.map(({task, request, brief}) => `<button type="button" class="d-context-link" data-delivery-action="${brief.route === "round-reply" ? "round-reply" : "open-request"}" ${brief.roundId ? 'data-round="' + e(brief.roundId) + '"' : ""} data-work="${e(task.id)}" data-item="${e(request.id)}"${brief.rowId ? ' data-row="' + e(brief.rowId) + '"' : ""}>${briefHTML(task, request, brief, today)}</button>`).join("")}
          ${s.changed ? "<p>已完成的任務中有子任務重新開啟，請確認交付進度。</p>" : ""}${s.issues.length ? action("開啟待解決問題（" + s.issues.length + "）", "issues") : ""}</section>` : ""}
        ${agenda(project, data)}
        ${data.activity.length ? `<section><h3>近期紀錄</h3><div data-recent>${recentRecords(data)}</div></section>` : ""}
      </aside></div>
      ${data.tasks.length || data.lifecycle !== "active" ? `<section class="d-goal-summary${sameGoal ? " is-quiet" : ""}"><div>${sameGoal ? "" : `<p class="d-eyebrow">延伸自「${e(originName(data))}」</p>`}${data.goal.criteria ? `<p>${sameGoal ? "完成標準：" : ""}${e(data.goal.criteria)}</p>` : ""}<div class="d-goal-meta">${data.goal.acceptedAt ? `<span>實際交付 ${dateLabel(data.goal.acceptedAt.slice(0, 10))}</span>` : ""}</div></div><div class="d-actions">${action("設定目標", "goal")}${action("延伸新案", "extend-case")}${data.lifecycle === "completed" || canDeliver ? action(data.lifecycle === "completed" ? "重新開啟案件" : "記錄對外交付", "accept-goal") : ""}</div></section>` : ""}
      ${(data.goal.history || []).some(entry => entry.action === "accept") ? `<details><summary>歷次對外交付</summary>${data.goal.history.filter(entry => entry.action === "accept").map(entry => `<p>${dateLabel(entry.date || entry.at.slice(0,10))} · ${e(entry.recipient || "未記錄對象")} · ${e(entry.result)}</p>${(entry.artifacts || []).map(ref => {
        const version = documentModel.find(ref.documentId)?.versions.find(v => v.id === ref.versionId);
        if (version?.blobId) return `<button type="button" class="d-action" data-workspace-action="open-file" data-file="${e(ref.documentId)}" data-version="${e(ref.versionId)}">${e(ref.name)} ${ic("out", "sm")}</button>`;
        return safeURL(version?.url) ? `<a href="${e(version.url)}" target="_blank" rel="noopener noreferrer">${e(ref.name)} ${ic("out", "sm")}</a>` : e(ref.name);
      }).join("")}`).join("")}</details>` : ""}
    </div>`;
  }
  const recentRecords = data => data.activity.slice(0, 4).map(item => `<p><small>${e([item.at ? whenOf(item) : dayLabel(item.date), item.actor].filter(Boolean).join(" · "))}</small><br>${e(activityLabel(data, item))}</p>`).join("");
  // The sub-tasks of a card, one tap away: how many of the direct ones are done, and each one opens its own page.
  function cardKids(data, task, reader) {
    const project = getProject(uiState.projectId), under = frozenCase(data) ? [] : reader.total(project, liveBelow(data, task.id));
    const live = liveKids(data, task.id);
    if (!live.length) return "";
    const done = live.filter(child => child.status === "done").length;
    return `<details class="d-card-kids"><summary>子任務 ${done}/${live.length}${under.length ? `<span class="d-case-marks">${caseMarksHTML(under)}</span>` : ""}</summary><div class="d-card-kid-list">${live.map(child => {
      const sub = liveKids(data, child.id).length ? progress(data, null, child) : null;
      const mark = taskMark(reader, project, child);
      const meta = [statusName(child.status), workMeta(child, data, { calendar: Boolean(mark?.late) }), sub?.total && `底下 ${sub.done}/${sub.total}`].filter(Boolean).join(" · ");
      return `<button type="button" class="d-card-kid" data-delivery-action="open" data-work="${e(child.id)}"><strong>${e(child.title)}</strong><small>${e(meta)}</small>${markTag(mark)}</button>`;
    }).join("")}</div></details>`;
  }
  // A card's column says its status, so a tag is only there when mapStatusReader has more to say: the same tag as in the lists and on the map.
  function taskCard(task, data, reader = mapStatusReader()) {
    const kids = children(data, task.id), project = getProject(uiState.projectId), mark = taskMark(reader, project, task);
    const more = moreMarks(reader, project, task, mark, false);
    return `<article class="task-card d-board-card" draggable="true" data-task-id="${e(task.id)}" data-record-target="${e(task.id)}"><button class="d-work-link" type="button" data-delivery-action="open" data-work="${e(task.id)}"><h3>${e(task.title)}</h3><p>${e(workCurrent(task))}</p></button>${mark || more ? `<div class="d-card-state">${markTag(mark)}${more}</div>` : ""}<small>${e(workMeta(task, data, { calendar: Boolean(mark?.late) }))}</small>${kids.length ? `<p>${e(belowText(data, task))}</p>` : ""}${cardKids(data, task, reader)}<div class="d-card-footer"><select aria-label="${e(task.title)}的狀態" data-task-move="${e(task.id)}" ${frozenCase(data) ? "disabled" : ""}>${boardColumns.map(column => `<option value="${column.id}" ${column.id === task.status ? "selected" : ""}>${column.label}</option>`).join("")}</select></div></article>`;
  }
  renderTaskCard = taskCard;
  renderProjectBoard = function(project, data) {
    const selected = data.tasks.find(task => task.id === uiState.focusRecordId);
    if (selected) return workDetail(project, data, selected);
    const reader = mapStatusReader(), works = boardTasks(data), cancelledWorks = children(data).filter(isCancelled);
    const folded = cancelledWorks.length ? `<details class="d-cancelled-fold"><summary>已取消 · ${cancelledWorks.length}</summary>${cancelledWorks.map(task => workRow(project, task)).join("")}</details>` : "";
    if (!works.length) return `<div class="project-surface">${emptyPage("還沒有任務", "新增後，可以在這裡看每項任務的狀態。", action("新增任務", "create", "", 'data-primary="true"'))}${folded}</div>`;
    return `<div class="project-surface"><div class="surface-heading"><div><h2>任務板</h2></div>${action(ic("plus", "sm") + "新增任務", "create")}</div><div class="kanban-board d-board">${boardColumns.map(column => `<section class="kanban-column" data-drop-status="${column.id}" ><div class="column-heading"><strong>${column.label}</strong><span>${works.filter(task => task.status === column.id).length}</span></div><p class="d-column-hint">${{ queue: "已安排，尚未開始", doing: "辦理中，含等待資料與補件", review: "已交回，等待核對", done: "已核對完成" }[column.id]}</p><div class="task-stack">${works.filter(task => task.status === column.id).map(task => taskCard(task, data, reader)).join("")}</div></section>`).join("")}</div>${folded}</div>`;
  };
  const oldRoom = renderProjectRoom;
  renderProjectOverview = overview;
  renderProjectRoom = function() {
    const data = workspaceData[uiState.projectId];
    if (!data) return;
    leavePage(); normalize(data); oldRoom(); caseOrder = null;
    const selected = uiState.projectTab === "board" && data.tasks.find(task => task.id === uiState.focusRecordId);
    projectRoom.classList.toggle("reading-work",Boolean(selected));
    if (selected) {
      const copy = projectRoomHeader.querySelector(".project-heading-copy");
      // Case › parent tasks (outermost first) › this task. On a phone only the nearest parent is shown.
      const ancestors = []; for (let up = data.tasks.find(work => work.id === selected.parentId); up && ancestors.length < 12; up = data.tasks.find(work => work.id === up.parentId)) ancestors.unshift(up);
      const trail = ancestors.map((up, index) => `<span class="d-trail-step${index < ancestors.length - 1 ? " d-trail-far" : ""}">${ic("go", "sm")} <button type="button" class="d-trail-link" data-delivery-action="open" data-project="${e(uiState.projectId)}" data-work="${e(up.id)}">${e(up.title)}</button></span>`).join("");
      copy.innerHTML = `<nav class="d-trail" aria-label="所在位置"><button type="button" class="d-case-link" data-project-tab="overview" title="回案件總覽" aria-label="回案件總覽：${e(getProject(uiState.projectId).name)}">${e(getProject(uiState.projectId).name)}</button>${trail}<span class="d-trail-end">${ic("go", "sm")}</span></nav><h1 tabindex="-1">${e(selected.title)}</h1>${markTag(taskMark(mapStatusReader(), getProject(uiState.projectId), selected))}`;
      projectRoomHeader.querySelector(".project-heading-status")?.remove();
    }
    const back = projectRoomHeader.querySelector(".project-back");
    if (selected && back) {
      const parentWork = data.tasks.find(work => work.id === selected.parentId);
      delete back.dataset.action;
      back.dataset.deliveryAction = "work-up";
      back.dataset.work = selected.id;
      back.title = history.state?.fromWork?.timelineOrigin ? "回時間軸" : history.state?.fromWork?.listOrigin ? "回到清單項目" : parentWork ? `返回「${parentWork.title}」` : "返回案件任務";
      back.setAttribute("aria-label", back.title);
      const from = history.state?.fromWork;
      if (from?.listOrigin) {
        const parent = data.tasks.find(work=>work.id===from.work);
        const request = parent?.requests.find(req=>req.id===from.listOrigin.request);
        const item = request?.items?.find(row=>row.id===from.listOrigin.row);
        back.innerHTML = backIcon + " 回到清單";
        back.title = item ? `回「${parent.title}」清單的「${item.title}」` : "回到清單項目";
        back.setAttribute("aria-label",back.title);
        back.classList.add("d-timeline-back");
        if (item) projectRoomHeader.querySelector(".project-heading-copy").insertAdjacentHTML("beforeend",
          `<div class="rl-origin">來自 ${e(parent.title)} / ${e(request.title)} / ${e(item.title)}</div>`);
      }
      if (history.state?.fromWork?.timelineOrigin) { back.innerHTML = backIcon + " 回時間軸"; back.classList.add("d-timeline-back"); }
    }
    const project = getProject(uiState.projectId);
    const summaryLine = projectRoomHeader.querySelector(".project-heading-copy > p:last-child");
    // The heading is the same on every tab, so the tabs under it never jump: name and 交付目標 on the left; on the right what is late, then how long is left.
    if (summaryLine) { summaryLine.className = "project-goal"; summaryLine.textContent = data.goal.title && data.goal.title !== project.name ? "交付目標：" + data.goal.title : "交付目標同案件名稱"; summaryLine.title = summaryLine.textContent; }
    const status = projectRoomHeader.querySelector(".project-heading-status");
    if (status) {
      const required = progress(data), marks = caseMarks(project), late = marks.find(item => item.kind === "late"), { short, detail, tier } = deliveryOf(project), rest = marks.filter(item => item !== late);
      status.querySelector(".project-progress-track")?.remove();
      const line = status.querySelector(".project-status-line"), control = status.querySelector(".project-deadline-control");
      line.querySelector("span").classList.toggle("is-said", Boolean(late) || /期限接近/.test(line.textContent)); // kept for readers; the figures say it
      line.querySelector("strong").innerHTML = e(required.label) + (late ? `<span class="is-said"> · 逾期 ${late.count} 項</span>` : "");
      if (rest.length) line.insertAdjacentHTML("afterbegin", `<span class="d-case-marks">${caseMarksHTML(rest)}</span>`);
      control.dataset.state = tier === "urgent" ? "overdue" : tier === "attention" ? "today" : "calm";
      control.querySelector("strong").innerHTML = bigDays(short);
      control.querySelector("span").lastChild.textContent = " " + detail.replace(/ · 案件期限$/, " 交付").replace(/^案件期限$/, "交付日");
      const figures = document.createElement("div"); figures.className = "project-figures";
      figures.innerHTML = late ? `<p class="figure" data-tier="urgent"><span class="state" data-tier="urgent">逾期</span> <span><b>${late.count}</b> 項</span><small>${late.days ? `最久 ${late.days} 天` : "今天到期，已超時"}</small></p>` : "";
      control.before(figures); figures.prepend(line); figures.append(control);
    }
    if (uiState.projectTab === "overview") projectRoomContent.innerHTML = overview(project, data);
    const tab = projectTabs.querySelector('[data-project-tab="overview"]');
    if (tab) tab.textContent = "案件總覽";
    syncTopCounts(); // the scope tag on 今日／問題 depends on being inside a case
  };
  function workDetail(project, data, task) {
    const s = summary(data, task), reader = mapStatusReader();
    const files = data.files.filter(file => file.workIds.includes(task.id) || file.linkedType === "task" && file.linkedId === task.id);
    const issues = data.issues.filter(issue => issue.taskId === task.id);
    const people = workPeople(task);
    const items = task.requests.filter(request => request.items?.length);
    const total = items.reduce((sum, request) => sum + request.items.length, 0);
    const ready = items.reduce((sum, request) => sum + lists.stats(data, request), 0);
    const timeline = workTimeline.render([project], project.id, task);
    const deadline = normalizeDateValue(task.due);
    const facts = [deadline && "任務期限 " + (taskOpen(task) ? getDueMeta(deadline, task.dueTime).both : dayLabel(deadline)), workAppointmentLabel(workAppointment(data, task))].filter(Boolean).map(e).join(" · ");
    const pendingReview = task.reviewRounds.findLast(round => round.state === "waiting");
    const reviewPanel = task.status === "review" && !reviewable(assignmentOf(task) || {});
    const assigned = assignmentOf(task);
    const who = [assigned?.person ? "負責人：" + assigned.person : "我自己", task.owner && "聯絡窗口：" + task.owner].filter(Boolean).map(e).join(" · ");
    const plainRequests = task.requests.filter(request => !request.items), listRequests = task.requests.filter(request => request.items);
    const hasAppointments = data.appointments.some(item => item.taskId === task.id && item.status !== "cancelled");
    const isOpen = (key, fallback) => groupOpen.has(task.id + "/" + key) ? groupOpen.get(task.id + "/" + key) : fallback;
    const part = (title, help, button, body = "") => `<section class="d-part"><div class="d-section-title"><div><h4>${title}</h4><p class="d-help">${help}</p></div>${button}</div>${body}</section>`;
    const issueRows = issues.map(issue => `<button type="button" class="d-context-link" data-open-project-tab="records" data-project-id="${e(project.id)}" data-record-id="${e(issue.id)}"><strong>${e(issue.title)}</strong><span>${issue.status === "open" ? "未解決" : "已解決"} · 開啟處理與決策</span></button>`).join("");
    const subIssues = s.issues.length > issues.filter(issue => issue.status === "open").length ? `<p class="text-warning">子任務另有待解決問題，可展開查看。</p>` : "";
    const cancelled = isCancelled(task), parentWork = data.tasks.find(item => item.id === task.parentId);
    const canEdit = data.lifecycle === "active";
    const cancelNote = cancelled ? `<section class="d-cancel-note" role="status"><p><strong>已取消</strong>${task.cancelledAt ? "　" + dateLabel(localISODate(new Date(task.cancelledAt))) : ""}${task.cancelReason ? "　原因：" + e(task.cancelReason) : ""}</p><p class="d-help">不計入進度與必要事項，也不會擋住上層任務完成。歷程與文件都保留。</p>${canEdit ? (isCancelled(parentWork) ? `<p class="d-help">上層任務「${e(parentWork.title)}」也已取消，請先恢復上層任務。</p>` : action("恢復這項", "restore-work", task.id, 'data-primary="true"')) : ""}</section>` : "";
    const lightHere = isRemovable(data, task);
    const cancelAction = !canEdit || cancelled || task.status === "done" ? "" : lightHere ? action("移除這項", "remove-step", task.parentId, `data-item="${e(task.id)}" data-project="${e(project.id)}"`) : action("取消這項", "cancel-work", task.id, `data-project="${e(project.id)}"`);
    return `<article class="project-surface d-work-detail${cancelled ? " d-frozen is-cancelled" : ""}" data-record-target="${e(task.id)}">
      ${cancelNote}
      <section class="d-brief">
        <dl class="d-brief-list">
          <div><dt>${task.status === "done" ? "完成結果" : "目前進度"}</dt><dd>${task.detail || task.status === "done" ? `<p class="d-current">${e(task.status === "done" ? task.completionNote || "任務已完成" : task.detail)}</p>` : `<span class="d-help">還沒寫進度</span>`}${task.status === "done" && task.detail ? `<details><summary>完成前的進度</summary><p>${e(task.detail)}</p></details>` : ""}</dd></div>
          <div><dt>完成標準</dt><dd>${task.criteria ? e(task.criteria) : `<span class="d-help">還沒設定${canEdit && !cancelled ? "，可按「編輯任務」補上" : ""}</span>`}</dd></div>
          <div><dt>誰做</dt><dd>${who}${task.status === "done" ? "" : action(assigned ? "調整指派" : "指派", "assign", task.id)}</dd></div>
          <div><dt>期限</dt><dd>${facts ? `<div class="d-work-date"><p>${facts}</p>${deadline && task.status !== "done" ? action("將期限改為行程", "deadline-to-appointment", task.id) : ""}</div>` : `<span class="d-help">未排定</span>`}</dd></div>
          <div><dt>狀態</dt><dd>${cancelled ? badge(task) : `<label class="d-state-control">任務狀態<select data-task-move="${e(task.id)}" ${frozenCase(data) ? "disabled" : ""}>${boardColumns.map(column => `<option value="${column.id}" ${task.status === column.id ? "selected" : ""}>${column.label}</option>`).join("")}</select></label>`}${moreMarks(reader, project, task, taskMark(reader, project, task))}</dd></div>
        </dl>
        ${cancelled ? "" : `<div class="d-actions d-brief-actions">${action("更新進度", "progress", task.id, reviewPanel ? "" : 'data-primary="true"')}${action("編輯任務", "edit", task.id)}${cancelAction ? cancelAction.replace('class="d-action"', 'class="d-action d-cancel-action"') : ""}</div>`}
      </section>
      ${data.tasks.some(work=>work.requests.some(req=>req.items?.some(item=>item.sourceId===task.id))) ? lists.resultCard(data,task) : ""}
      ${dependencyRows(data, task)}
      <div class="d-detail-grid"><div class="d-detail-main">
        ${reviewPanel ? `<section class="d-section d-review-panel"><h3>任務待核對</h3><p>${pendingReview ? `${e(pendingReview.person)} · ${e(pendingReview.request)}<br>${pendingReview.expectedDate ? "預計回覆 " + dateLabel(pendingReview.expectedDate) : ""}` : "此任務待核對，還沒有交件明細。"}</p><div class="d-actions">${action("退回修改", "return", task.id)}${action("確認任務完成", "complete", task.id)}</div></section>` : ""}
        ${task.checklist?.length ? `<section class="d-section d-legacy-steps"><div class="d-section-title"><h3>舊版小事項（尚未整併）</h3>${action("整併為子任務", "merge-legacy", task.id)}</div>${task.checklist.map(step => `<p>${ic(step.done ? "boxon" : "box")}<span class="visually-hidden">${step.done ? "已完成：" : "未完成："}</span> ${e(step.title)}${step.due ? " · " + dateLabel(step.due) : ""}</p>`).join("")}</section>` : ""}
        <section class="d-section d-subtasks"><div class="d-section-title"><h3>子任務</h3><div class="d-actions">${action(ic("plus", "sm") + "子任務", "sub", task.id)}</div></div>${subHint(data, task)}
          ${workRows(project, children(data, task.id), reader, 0)}
        </section>
        ${timeline ? `<section class="d-section d-task-timeline" data-work="${e(task.id)}">${timeline}</section>` : ""}
        <details class="d-group" data-group="people" ${isOpen("people", Boolean(task.requests.length || task.conditions.length || task.legacyDependencies?.length)) ? "open" : ""}><summary>跟人往來<small>${total ? `清單已備妥 ${ready} / ${total} 項 · ` : ""}資料往來、清單、前置條件</small></summary>
          ${part("資料往來", "向對方要資料，或把資料交給對方，每一輪來回記成一筆。", action("新增資料往來", "request", task.id), plainRequests.map(request => requestCard(task, request, data)).join(""))}
          ${part("清單", "這件事要備齊的資料，一項一項核對。", action(ic("plus", "sm") + "清單", "list-new", task.id), listRequests.map(request => requestCard(task, request, data)).join(""))}
          ${part("前置條件", "設定條件＝這件事要等哪個任務完成，才能開始、送出或交付。", action("設定條件", "condition", task.id), task.conditions.map(condition => `<div class="d-condition"><p>${phaseNames[condition.phase]}前須先完成：${e(data.tasks.find(item => item.id === condition.workId)?.title || "原任務已移除")}${conditionNote(data, condition)}</p>${action("解除條件", "remove-condition", task.id, `data-item="${e(condition.id)}" aria-label="解除條件：${e(data.tasks.find(item => item.id === condition.workId)?.title || "原任務已移除")}"`)}</div>`).join("") + (task.legacyDependencies?.length ? `<details><summary>舊版前置關係 · 僅供參考</summary><p>${task.legacyDependencies.map(id => e(data.tasks.find(item => item.id === id)?.title || id)).join("、")}</p><p>未自動轉成限制，可在「前置條件」重新設定。</p></details>` : ""))}
        </details>
        <details class="d-group" data-group="dates" ${isOpen("dates", Boolean(task.milestones.length || hasAppointments || issues.length || s.issues.length || deadline)) ? "open" : ""}><summary>日期與紀錄<small>重要日期、行程、問題、紀錄</small></summary>
          ${part("重要日期", "這件事中途要等的關鍵日子，例如對方預計送出申請的日期。", action("新增重要日期", "milestone", task.id), task.milestones.map(milestone => `<div class="d-milestone"><div><strong>${e(milestone.title)}</strong><p>${e(milestoneDates(milestone))}</p>${milestone.note ? `<p>${e(milestone.note)}</p>` : ""}</div>${action("更新", "milestone", task.id, `data-item="${e(milestone.id)}"`)}</div>`).join(""))}
          ${agenda(project, data, task)}
          ${part("問題", "卡住、需要處理或需要決定的事。", action("記錄問題", "issue", task.id), issueRows + subIssues)}
          <section class="d-part"><div class="d-section-title"><div><h4>紀錄</h4><p class="d-help">自己補一筆這件事的經過。</p></div>${action("新增紀錄", "note", task.id)}</div>
          <details class="d-work-history"><summary>任務紀錄 · ${historyWithBelow(data, task).length}</summary><div class="d-history-list">${historyRows(data, task)}</div>
          ${task.reviewRounds.length ? `<details><summary>任務確認紀錄 · ${task.reviewRounds.length} 輪</summary>${task.reviewRounds.map(round => `<p>${e(round.person)} · ${dateLabel(round.sentAt?.slice(0, 10))}<br>${e(round.request)}<br>${e(round.reply || "還沒有回覆")} · ${e(round.state === "waiting" ? waitText(round.person) : requestNames[round.state] || "舊版紀錄")}</p>`).join("")}</details>` : ""}</details></section>
        </details>
      </div><aside class="d-side">
        <section><div class="d-section-title"><h3>文件與連結</h3>${action("加入文件或連結", "evidence", task.id)}</div>${files.map(file => `<div class="d-evidence"><strong>${e(file.name)}</strong><small>${file.versions.length} 個版本${file.workIds.length > 1 ? ` · ${file.workIds.length} 個任務共用` : ""}</small>${file.url ? `<a href="${e(safeURL(file.url))}" target="_blank" rel="noopener noreferrer">開啟來源 ${ic("out", "sm")}</a>` : `<small>只記了檔名，尚未加入檔案</small>`}<div>${action("新增版本", "version", task.id, `data-item="${e(file.id)}"`)}${action("從任務移除", "unlink", task.id, `data-item="${e(file.id)}"`)}</div></div>`).join("") || `<p>可加入檔案、網址，或從文件庫選取。</p>`}</section>
      </aside></div>
    </article>`;
  }
  function requestCard(task, request, data) {
    if (request.items) return lists.card(data,task,request);
    const rounds = request.rounds || [];
    const itemAttr = `data-item="${e(request.id)}"`;
    const inbound = request.direction === "inbound";
    const primary = request.assignment ? (closedRequest(request) ? "" : reviewable(request) ? action("核對交回的資料", "home-check", task.id, itemAttr + ' data-round="' + e(rounds.at(-1).id) + '"') : action("記錄收件", "home-receive", task.id, itemAttr)) : inbound
      ? (request.state === "preparing" ? action("記錄已索取", "send", task.id, itemAttr) : "") + action(request.state === "revise" ? "記錄補件收件" : "記錄收件", "reply", task.id, itemAttr)
      : request.state === "waiting" ? action("記錄對方回覆", "reply", task.id, itemAttr) : action(["accepted", "cancelled"].includes(request.state) ? "新增一輪" : "記錄送出", "send", task.id, itemAttr);
    const cancel = ["accepted", "cancelled"].includes(request.state) ? "" : action(request.assignment ? "撤回指派" : "結束往來", "cancel-request", task.id, itemAttr);
    const history = rounds.map((round, index) => {
      const artifacts = (round.artifacts || []).map(ref => {
        const file = data.files.find(item => item.id === ref.fileId);
        const version = file?.versions.find(item => item.id === ref.versionId);
        const label = `${e(version?.name || ref.name || "保留的資料紀錄")} (${e(ref.versionLabel)})`;
        return version?.url && safeURL(version.url) ? `<a href="${e(safeURL(version.url))}" target="_blank" rel="noopener noreferrer">${label} ${ic("out", "sm")}</a>` : label;
      }).join("、") || "未附資料";
      return `<div class="d-round"><strong>第 ${index + 1} 輪 · ${inbound ? round.receivedDate ? `收到 ${dateLabel(round.receivedDate)}` : `提出 ${dateLabel(round.sentDate)}` : `送出 ${dateLabel(round.sentDate)}`}</strong><p>${e(round.person || request.person)} · ${e(round.note || "")}</p><p>${artifacts}</p><small>${e(requestName(request, round.state, round.person || request.person))}${!inbound && round.repliedAt ? ` · ${dateLabel(round.replyDate || localISODate(new Date(round.repliedAt)))}` : ""}</small>${round.reply ? `<p>${e(round.reply)}</p>` : ""}</div>`;
    }).join("");
    return `<article class="d-request" data-request-id="${e(request.id)}"><div class="d-section-title"><div><small>${inbound ? "向對方索取" : "送出給對方"} · ${e([requestName(request), !(request.state === "waiting" || inbound && request.state === "revise") && request.person].filter(Boolean).join(" · "))}</small><h4>${e(request.title)}</h4></div><div class="d-actions">${primary}</div></div>
      <p>${e(request.criteria || "")}</p><div class="d-request-dates">${request.due ? `<span>${inbound ? "交件日" : "送出期限"} ${dateLabel(request.due)}</span>` : ""}${!inbound && request.expectedDate ? `<span>預計回覆 ${dateLabel(request.expectedDate)}</span>` : ""}${request.assignment ? e([request.returnTo && "交回給" + request.returnTo, !closedRequest(request) && !reviewable(request) && (request.followOn || request.due) && "跟進日 " + dayLabel(request.followOn || request.due)].filter(Boolean).join(" · ")) : action("調整", "edit-request", task.id, itemAttr)}${cancel}</div>
      ${request.reply ? `<p class="d-result">最新回覆：${e(request.reply)}</p>` : ""}${rounds.length ? `<details><summary>往返紀錄 · ${rounds.length} 輪</summary>${history}</details>` : ""}</article>`;
  }

  function safeURL(value) {
    try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; } catch { return ""; }
  }
  const oldEvidenceContext = evidenceContextLabel;
  evidenceContextLabel = function(data, file) {
    const names = (file.workIds || []).map(id => data.tasks.find(task => task.id === id)?.title).filter(Boolean);
    return names.length ? `共用任務：${names.join("、")}` : oldEvidenceContext(data, file);
  };
  const oldEvidenceItem = renderEvidenceItem;
  renderEvidenceItem = function(file, data) {
    const referenced = data.tasks.some(task => task.requests.some(request => request.rounds.some(round => round.artifacts?.some(ref => ref.fileId === file.id))));
    let markup = oldEvidenceItem(file, data);
    if (referenced) markup = markup.replace(/<button type="button" data-delete-evidence=[\s\S]*?<\/button>/, `<span class="d-help">歷次送出引用中，保留版本紀錄</span>`);
    markup = markup.replace('>編輯</button>', '>新增版本</button>');
    return markup;
  };
  const oldDeleteEvidence = deleteEvidence;
  deleteEvidence = function(evidenceId) {
    const data = workspaceData[uiState.projectId];
    if (data.tasks.some(task => task.requests.some(request => request.rounds.some(round => round.artifacts?.some(ref => ref.fileId === evidenceId))))) return showToast("這份文件有送出紀錄，沒有移除。請改到任務頁按「從任務移除」，當時送出的版本會保留。");
    return oldDeleteEvidence(evidenceId);
  };
  // ---- 「⋯」 on a task row: a menu beside the button, or a bottom sheet on the phone layout (same condition as mobile.css). One at a time.
  // The items carry data-delivery-action, so choosing one runs the very same handler a button on the page would.
  const phoneLayout = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)");
  const rowPop = document.createElement("div"); rowPop.className = "d-row-pop"; rowPop.hidden = true;
  const rowSheet = document.createElement("dialog"); rowSheet.className = "d-row-sheet"; rowSheet.setAttribute("aria-labelledby", "d-row-sheet-title");
  document.body.append(rowPop, rowSheet);
  const rowPopLayer = { element: rowPop, isOpen: () => !rowPop.hidden, close: () => closeRowMenu() };
  openLayers.push(rowPopLayer); watchLayer(rowPopLayer); // 返回 closes it (the sheet is a dialog, which is seen to already)
  let rowMenu = null; // { trigger, id, host } while one is open
  const visibleButton = selector => [...document.querySelectorAll(selector)].find(button => button.getClientRects().length);
  const menuButtonOf = id => visibleButton(`[data-delivery-action="row-menu"][data-work="${CSS.escape(id)}"]`);
  const mapNodeOf = id => !id ? null : visibleButton(`.d-map-open[data-work="${CSS.escape(id)}"]`);
  // A list redrawn under the menu takes its button with it: the menu goes too, never left hanging beside another row.
  const rowMenuWatch = new MutationObserver(() => {
    if (rowMenu && !(rowMenu.trigger.isConnected && rowMenu.trigger.getClientRects().length)) closeRowMenu(rowMenu.host.contains(document.activeElement));
  });
  const rowMenuHTML = (projectId, task, items) => `<div id="d-row-menu" role="menu" aria-label="「${e(task.title)}」的操作">${items.map(item => `${item.last ? '<div role="separator"></div>' : ""}<button type="button" role="menuitem" tabindex="-1" class="d-row-item" data-delivery-action="${item.name}" data-project="${e(projectId)}" data-work="${e(item.work || task.id)}"${item.item ? ` data-item="${e(item.item)}"` : ""}><span>${item.label}</span>${item.hint ? `<small>${item.hint}</small>` : ""}</button>`).join("")}</div>`;
  function openRowMenu(trigger, projectId, task) {
    // Really open: a sheet that was just closed says so only a moment later, and a quick second press must open it again.
    const again = rowMenu?.trigger === trigger && (rowMenu.host === rowSheet ? rowSheet.open : true);
    closeRowMenu(again);
    if (again || !task) return;
    const items = rowActions(workspaceData[projectId], task);
    if (!items.length) return;
    const list = rowMenuHTML(projectId, task, items);
    const sheet = phoneLayout.matches, host = sheet ? rowSheet : rowPop;
    rowMenu = { trigger, id: task.id, parentId: task.parentId, host };
    trigger.setAttribute("aria-expanded", "true"); trigger.setAttribute("aria-controls", "d-row-menu");
    rowPop.innerHTML = rowSheet.innerHTML = "";
    if (sheet) {
      host.innerHTML = `<header><h2 id="d-row-sheet-title">${e(task.title)}</h2><button type="button" data-row-close>關閉</button></header>${list}`;
      host.showModal();
    } else { host.innerHTML = list; host.classList.remove("is-shell"); host.hidden = false; placeRowMenu(); }
    rowMenuWatch.observe(workspace, { childList: true, subtree: true });
    host.querySelector('[role="menuitem"]').focus({ preventScroll: true });
  }
  // ---- Phone: a tap on a map node opens this sheet first, so the map is not lost. Same sheet as 「⋯」; its second button turns it into that very menu.
  const factRow = (name, value) => value ? `<div><dt>${name}</dt><dd>${e(value)}</dd></div>` : "";
  function openMapSheet(trigger, projectId, task) {
    const project = getProject(projectId), data = workspaceData[projectId];
    if (!project || !data) return;
    closeRowMenu(false);
    const reader = mapStatusReader(), name = task ? task.title : data.goal.title || project.name;
    let marks, facts, buttons;
    if (task) {
      const mark = mapNodeStatus(reader, project, task, true), due = normalizeDateValue(task.due), person = assignmentOf(task);
      marks = mark.own.map(item => mapMark(item.tier, item.text)).join("") + (mark.below.length ? mapMark(mark.below[0].tier, "底下：" + mark.below.map(item => item.text).join(" · ")) : "");
      facts = factRow("案件", project.name) + factRow("狀態", statusName(task.status)) + factRow("期限", due ? getDueMeta(due, task.dueTime, task.status === "done").both : "未排定") +
        factRow("負責人", person && person.state !== "cancelled" && person.person || "我") + factRow("聯絡窗口", task.owner);
      buttons = `<button type="button" class="primary-action" data-delivery-action="open" data-project="${e(projectId)}" data-work="${e(task.id)}">開啟任務</button>` +
        (rowActions(data, task).length ? `<button type="button" class="d-action" data-sheet-more aria-haspopup="menu">${moreIcon} 更多操作</button>` : "");
    } else {
      const mark = mapGoalStatus(reader, project), focused = uiState.focusProjectId === projectId;
      marks = mark.text ? mapMark(mark.tier, mark.full) : "";
      facts = (name === project.name ? "" : factRow("案件", project.name)) + factRow("狀態", getProjectSnapshot(project).state) + factRow("預計交付", getProjectSnapshot(project).deadline.both) + factRow("進度", progress(data).total ? progress(data).label : "");
      buttons = `<button type="button" class="primary-action" data-open-project="${e(projectId)}">開啟案件</button><button type="button" class="d-action" ${focused ? 'data-action="clear-focus"' : `data-focus-project="${e(projectId)}"`}>${focused ? "顯示全部案件" : "只看這個案件"}</button>`;
    }
    rowMenu = { trigger, id: task?.id || "", parentId: task?.parentId, host: rowSheet, projectId };
    rowPop.innerHTML = "";
    rowSheet.innerHTML = `<header><h2 id="d-row-sheet-title" tabindex="-1">${e(name)}</h2><button type="button" data-row-close>關閉</button></header><div class="d-map-sheet">${marks ? `<div class="d-map-sheet-marks">${marks}</div>` : ""}<dl>${facts}</dl><div class="d-map-sheet-actions">${buttons}</div></div>`;
    rowSheet.showModal();
    rowMenuWatch.observe(workspace, { childList: true, subtree: true });
    rowSheet.querySelector("h2").focus({ preventScroll: true });
  }
  // On the map itself, so a tap that was really a drag or a pinch has already been stopped by the canvas.
  mapStage.addEventListener("click", event => {
    const node = phoneLayout.matches && event.target.closest(".d-map-open, .d-map-goal [data-open-project]");
    if (!node || !node.getClientRects().length) return; // only while the map is what is on the screen
    event.stopPropagation();
    const projectId = node.dataset.project || node.dataset.openProject;
    openMapSheet(node, projectId, node.dataset.work ? workspaceData[projectId]?.tasks.find(task => task.id === node.dataset.work) : null);
  });
  function closeRowMenu(giveFocusBack = true) {
    if (!rowMenu) return;
    const { trigger, id, host } = rowMenu;
    rowMenu = null; rowMenuWatch.disconnect();
    if (trigger.hasAttribute("aria-expanded")) trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-controls");
    if (host === rowSheet) {
      if (host.open) host.close();
      setTimeout(() => { if (!host.open) host.innerHTML = ""; }, 200); // after the closing fade
    } else { host.hidden = true; host.innerHTML = ""; }
    if (giveFocusBack) (trigger.isConnected ? trigger : menuButtonOf(id) || mapNodeOf(id))?.focus({ preventScroll: true });
  }
  // Fixed to the window, so no scrolling container can cut it off; below the button, or above when there is no room.
  function placeRowMenu() {
    const scale = appLayoutScale(), box = rowMenu.trigger.getBoundingClientRect(), edge = 8;
    const width = innerWidth / scale, height = innerHeight / scale, top = box.top / scale, bottom = box.bottom / scale;
    const below = height - bottom - edge * 2, above = top - edge * 2;
    rowPop.style.maxHeight = "none";
    const up = rowPop.offsetHeight > below && above > below;
    rowPop.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
    rowPop.style.left = `${rowMenu.fromLeft ? box.left / scale : Math.max(edge, Math.min(box.right / scale, width - edge) - rowPop.offsetWidth)}px`;
    rowPop.style.top = `${up ? top - rowPop.offsetHeight - 4 : bottom + 4}px`;
  }
  function followRowMenu(event) {
    if (rowMenu?.host !== rowPop || rowPop.contains(event.target)) return;
    const box = rowMenu.trigger.getBoundingClientRect(), area = rowMenu.trigger.closest("#project-room-content, #list-view")?.getBoundingClientRect();
    if (area && (box.bottom < area.top || box.top > area.bottom)) closeRowMenu();
    else placeRowMenu();
  }
  document.addEventListener("scroll", followRowMenu, { capture: true, passive: true });
  window.addEventListener("resize", () => { if (rowMenu?.host === rowPop) phoneLayout.matches ? closeRowMenu() : placeRowMenu(); });
  phoneLayout.addEventListener("change", () => closeRowMenu());
  window.addEventListener("popstate", () => closeRowMenu(false));
  // A click elsewhere closes the menu and still does what it was for; the keyboard goes back to 「⋯」 unless that click took it to another control.
  document.addEventListener("click", event => {
    if (rowMenu?.host !== rowPop || rowPop.contains(event.target) || rowMenu.trigger.contains(event.target)) return;
    closeRowMenu(!document.activeElement?.matches("a, button:not([role=menuitem]), input, select, textarea, summary"));
  }, true);
  rowSheet.addEventListener("close", () => { if (rowMenu?.host === rowSheet && !rowSheet.open) closeRowMenu(); });
  for (const host of [rowPop, rowSheet]) {
    host.addEventListener("click", event => {
      if (event.target === rowSheet || event.target.closest("[data-row-close]")) return closeRowMenu();
      if (rowMenu && event.target.closest("[data-sheet-more]")) {
        const { projectId, id } = rowMenu, task = workspaceData[projectId].tasks.find(item => item.id === id);
        rowSheet.querySelector(".d-map-sheet").outerHTML = rowMenuHTML(projectId, task, rowActions(workspaceData[projectId], task));
        return rowSheet.querySelector('[role="menuitem"]').focus({ preventScroll: true });
      }
      if (event.target.closest(".d-map-sheet-actions button")) return closeRowMenu(false);
      if (!event.target.closest('[role="menuitem"]') || !rowMenu) return;
      const { id, parentId } = rowMenu;
      closeRowMenu(); // first, so a form that opens now hands the focus back to 「⋯」
      // An action that redraws the list at once (移除、恢復) replaces the button: stay on the row, or on the one above it.
      setTimeout(() => {
        if (document.activeElement !== document.body || topDialog()) return;
        (menuButtonOf(id) || mapNodeOf(id) || mapNodeOf(parentId) || (parentId ? menuButtonOf(parentId) || visibleButton(`[data-delivery-action="sub"][data-work="${CSS.escape(parentId)}"]`) : null))?.focus({ preventScroll: true });
      });
    });
    host.addEventListener("keydown", event => {
      const items = [...host.querySelectorAll('[role="menuitem"]')], at = items.indexOf(document.activeElement);
      const next = { ArrowDown: items[at + 1] || items[0], ArrowUp: items[at - 1] || items.at(-1), Home: items[0], End: items.at(-1) }[event.key];
      if (next) { event.preventDefault(); event.stopPropagation(); return next.focus(); }
      if (host === rowPop && (event.key === "Escape" || event.key === "Tab")) {
        if (event.key === "Escape") event.preventDefault();
        event.stopPropagation(); closeRowMenu(); // Tab then moves on from 「⋯」
      }
    });
  }
  const dialog = document.createElement("dialog");
  dialog.className = "d-dialog"; dialog.lang = "zh-Hant"; dialog.setAttribute("aria-labelledby", "d-dialog-title");
  document.body.append(dialog);
  let submitDialog = null;
  let returnFocus = null;
  let submitting = false;
  function field(label, name, value = "", type = "text", required = false) {
    if (required && !/必填/.test(label)) label += "（必填）";
    const attrs = `name="${name}" id="d-${name}" ${required ? "required" : ""}`;
    return `<label for="d-${name}">${label}${type === "textarea" ? `<textarea ${attrs} rows="3">${e(value)}</textarea>` : `<input ${attrs} type="${type}" value="${e(value)}">`}</label>`;
  }
  function select(label, name, options, value = "") {
    return `<label for="d-${name}">${label}<select id="d-${name}" name="${name}">${options.map(([id, text]) => `<option value="${e(id)}" ${id === value ? "selected" : ""}>${e(text)}</option>`).join("")}</select></label>`;
  }
  // After a save, show the row that was just added: bring it into view (clear of the toast and sticky bars) and mark it briefly.
  // Rows are also added from the case list, which has no open case page.
  const rowSurface = () => uiState.surface === "project" ? projectRoomContent : mobileOverview.hidden ? listView : mobileOverview;
  function revealNewRows(known) {
    requestAnimationFrame(() => {
      const surface = rowSurface();
      const fresh = [...surface.querySelectorAll("[data-work-row]")].filter(row => !known.has(row.dataset.workRow));
      // A sub-task added under a folded row is named by the handler (the row that was folded renders its whole subtree as "new").
      const row = (revealId && surface.querySelector(`[data-work-row="${CSS.escape(revealId)}"]`)) || fresh.at(-1);
      revealId = "";
      if (!row) return;
      const box = row.getBoundingClientRect();
      const top = compactRoomBar() + 64, bottom = innerHeight - (phoneLayout.matches ? 96 : 24); // the message sits at the top on a computer, at the bottom on the phone
      if (box.top < top || box.bottom > bottom) row.scrollIntoView({block:"center", behavior:"instant"});
      row.classList.add("is-new");
      setTimeout(() => row.classList.remove("is-new"), 2400);
    });
  }
  const compactRoomBar = () => document.querySelector(".command-bar")?.getBoundingClientRect().bottom || 0;
  let afterDialogSave;
  let savedToast = ""; // a handler may say where the new item went; falls back to the generic line
  let formCase = ""; // the case page the open form was opened on
  let revealId = ""; // a handler may name the one row to bring into view
  function form(title, intro, content, submit, handler, afterSave = null, dismiss = "取消") {
    if (uiState.surface === "project" && frozenCase(workspaceData[uiState.projectId])) return showToast(frozenMessage);
    afterDialogSave = afterSave; savedToast = ""; revealId = "";
    formCase = uiState.surface === "project" ? uiState.projectId : "";
    returnFocus = document.activeElement;
    dialog.innerHTML = `<form><header><div><h2 tabindex="-1" id="d-dialog-title">${title}</h2></div><button type="button" data-dialog-close aria-label="關閉">${ic("close")}</button></header><p class="d-help">${intro}</p><div class="d-form-fields">${content}</div><p class="d-form-error" role="alert"></p><footer><button type="button" data-dialog-close>${dismiss}</button><button type="submit" class="primary-action">${submit}</button></footer></form>`;
    submitDialog = handler;
    dialog.showModal();
    const focus = matchMedia("(pointer: coarse)").matches ? "#d-dialog-title" : "input,textarea,select";
    dialog.querySelector(focus)?.focus({preventScroll:true});
  }
  dialog.addEventListener("click", event => { if (event.target.closest("[data-dialog-close]")) leaveDialog(dialog); });
  dialog.addEventListener("cancel", event => { if (submitting) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    // Saving redraws the rows: the 「⋯」 the form was opened from is then a new button of the same task.
    const back = returnFocus?.isConnected ? returnFocus : returnFocus?.dataset.deliveryAction === "row-menu" ? menuButtonOf(returnFocus.dataset.work) : returnFocus?.matches(".d-map-open") ? mapNodeOf(returnFocus.dataset.work) : null;
    back?.focus({preventScroll:true});
  });
  dialog.addEventListener("submit", event => {
    event.preventDefault(); if (submitting) return;
    const values = new FormData(event.target);
    const before = window.workspaceManager?.snapshot();
    const knownRows = new Set([...rowSurface().querySelectorAll("[data-work-row]")].map(row => row.dataset.workRow));
    recordBatch = []; lastUndoable = null;
    const settle = () => { submitting = false; dialog.querySelectorAll("button").forEach(button => { button.disabled = false; }); };
    const failure = error => { recordBatch = null; savedToast = ""; settle(); showFormError(dialog, error); };
    const finish = saved => {
      flushRecords();
      // Store first. If the store refuses, undo the in-memory change and keep the form open for a retry.
      if (saved !== alreadySaved && !saveWorkspaceData()) {
        if (before) window.workspaceManager.rollback(before);
        refreshProjectDataSurface();
        return failure(new Error(workspaceSaveError || "這次變更沒有儲存，你填的內容還在這個視窗。請再試一次。"));
      }
      settle(); dialog.close();
      const wrote = lastUndoable, undo = wrote && { label: "復原", run: () => takeBack(projectOf(wrote.data), wrote.id) };
      const told = message => showToast(formCase ? savedMessage(message, formCase) : message, undo);
      // With 復原 beside it, the message says what it is that would be taken back.
      const entry = wrote && wrote.data.activity.find(item => item.id === wrote.id), what = entry && (entry.completes ? `已完成「${wrote.data.tasks.find(item => item.id === entry.completes)?.title}」` : `已記錄「${entry.title}」`);
      if (saved === alreadySaved) told(what || "已儲存");
      else { refreshProjectDataSurface(); told(savedToast || what || "已儲存，所有檢視已同步"); }
      savedToast = "";
      afterDialogSave?.();
      revealNewRows(knownRows);
    };
    try {
      const result = submitDialog(values);
      if (result?.then) { submitting = true; dialog.querySelectorAll("button").forEach(button => { button.disabled = true; }); result.then(finish).catch(failure); }
      else finish(result);
    } catch (error) {
      // Refused half-way: whatever the handler had already changed goes back too, so 取消 leaves nothing behind.
      if (before) window.workspaceManager.rollback(before);
      failure(error);
    }
  });
  function convertDeadlineForm(projectId, task) {
    const data = workspaceData[projectId];
    const date = normalizeDateValue(task.due), time = task.dueTime || "";
    if (!date || task.status === "done") return;
    const candidates = data.appointments.filter(item => item.taskId === task.id && item.date === date && item.status !== "cancelled");
    const when = [date, time].filter(Boolean).join(" ");
    const intro = e(task.title) + " · " + e(when) + "。儲存後，這個日期將從任務期限移至任務行程。";
    const choices = [["", "請選擇"], ...candidates.map(item => [item.id, [item.time, item.title, item.place, item.status === "held" && "已舉行"].filter(Boolean).join(" · ")]),
      ["new", "另建「" + task.title + "」行程"]];
    form("將期限改為行程", intro, candidates.length ? select("這個日期對應哪一筆行程？", "target", choices, "") :
      field("行程時間（選填）", "time", time, "time") + field("地點或線上會議網址（選填）", "place"), "改列為行程", values => {
        const target = candidates.length ? requiredValue(values, "target", "請選擇要使用的行程") : "new";
        const currentData = workspaceData[projectId];
        const current = currentData?.tasks.find(work => work.id === task.id);
        if (!current || normalizeDateValue(current.due) !== date || (current.dueTime || "") !== time || current.status === "done")
          throw Error("任務期限已變更，請重新開啟任務確認日期");
        const existing = currentData.appointments.find(item => item.id === target && item.taskId === current.id && item.date === date && item.status !== "cancelled");
        if (target !== "new" && !existing) throw Error("所選行程已變更，請重新選擇");
        documentModel.mutate(() => {
          const item = existing || {id:uid("appointment"), taskId:current.id, title:current.title, date, time:values.has("time") ? textValue(values,"time") : time, place:textValue(values,"place"), note:"", status:"scheduled"};
          if (!existing) currentData.appointments.push(item);
          const dropped = dueChange("期限", dueText(current.due, current.dueTime), "未排定");
          current.dateAppointmentId = item.id;
          current.due = ""; current.dueTime = "";
          const scheduled = [item.date, item.time].filter(Boolean).join(" "), at = changed("", when, scheduled);
          record(currentData, current, "任務期限改列為行程", (at?.text || when) + " · " + item.title + (existing ? "（沿用既有行程）" : "") + " · " + dropped.text, allChanges(at, dropped));
          flushRecords();
        });
        return alreadySaved;
      });
  }
  function appointmentForm(project, data, task, item) {
    const context = [project.name, task?.title].filter(Boolean).map(e).join(" / ");
    const canFinish = () => item && task && task.status !== "done" && !stillNeeded(data, task) &&
      !task.reviewRounds.some(round => round.state === "waiting") && !summary(data, task).issues.length &&
      !(task.status === "queue" && blockers(data, task, "start").length);
    const choices = [["scheduled","已安排"],["held","已舉行"]];
    if (canFinish()) choices.push(["held-done",(task.criteria ? "已舉行，已對照完成標準並完成「" : "已舉行，同時完成「") + task.title + "」"]);
    choices.push(["cancelled","已取消"]);
    const statusField = item ? select("行程結果", "status", choices, item.status) : "";
    form(item ? "編輯行程" : "新增行程", context,
      field("行程名稱", "title", item?.title, "text", true) +
      field("日期", "date", item?.date || localISODate(), "date", true) +
      field("時間（選填）", "time", item?.time, "time") +
      field("地點或線上會議網址（選填）", "place", item?.place) +
      statusField + (task?.criteria && canFinish() ? `<p class="d-help">「${e(task.title)}」的完成標準：${e(task.criteria)}</p>` : "") +
      `<details class="d-work-options"${item?.note ? " open" : ""}><summary>備註</summary><div>${field("備註（選填）", "note", item?.note, "textarea")}</div></details>`, "儲存行程", values => {
        const title = requiredValue(values, "title", "請填寫行程名稱");
        const date = requiredValue(values, "date", "請填寫行程日期");
        const finishWork = values.get("status") === "held-done";
        const status = finishWork ? "held" : item ? values.get("status") : "scheduled";
        if (finishWork && !canFinish()) throw Error("這項任務還有其他事沒做完，還不能一起完成。請先只記錄行程結果");
        if (status === "held" && date > localISODate()) throw Error("未來的行程無法標記為已舉行");
        const changes = {title, date, status, time:textValue(values,"time"), place:textValue(values,"place"), note:textValue(values,"note")};
        const previous = item && [item.date,item.time].filter(Boolean).join(" ");
        const when = [date, changes.time].filter(Boolean).join(" ");
        const label = item && status === item.status ? "更新" : {scheduled:item ? "重新安排" : "安排",held:"已舉行",cancelled:"取消"}[status];
        if (finishWork) transition(data, task, "done", title + "已舉行", false, { proof: Boolean(changes.note) });
        if (item) Object.assign(item, changes);
        else data.appointments.push({id:uid("appointment"), taskId:task?.id || "", ...changes});
        const at = previous && changed("", previous, when);
        record(data, task, label + "行程：" + title, [at?.text || when, changes.place, changes.note].filter(Boolean).join(" · "), allChanges(at));
      });
    if (item) {
      const url = safeURL(item.place);
      if (url) dialog.querySelector('[name="place"]').closest("label").insertAdjacentHTML("afterend", `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">開啟會議連結 ${ic("out", "sm")}</a>`);
      requireFormChange();
    }
  }
  function requireFormChange() {
    const formElement = dialog.querySelector("form");
    const submit = formElement.querySelector('[type="submit"]');
    const fields = () => JSON.stringify([...new FormData(formElement)]);
    const initial = fields();
    const sync = () => { submit.disabled = fields() === initial; };
    formElement.addEventListener("input", sync);
    formElement.addEventListener("change", sync);
    sync();
  }
  // A value made only of invisible characters (zero-width spaces and the like) is empty; they are left alone inside real text (emoji joiners).
  const textValue = (formData, key) => { const text = String(formData.get(key) || "").trim(); return text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim() ? text : ""; };
  function requiredValue(values, key, message) { const value = textValue(values, key); if (!value) throw new Error(message); return value; }
  function executionField(task) {
    if (task.status === "doing") return "";
    return `<label class="d-check"><input type="checkbox" name="startWork" ${task.status === "queue" ? "checked" : ""}><span>${task.status === "queue" ? "同時開始這項任務" : task.status === "done" ? "重新開啟這項任務，繼續處理" : "將任務移回進行中"}</span></label>`;
  }
  function beginExecution(data, task, values) {
    if (!values.has("startWork") || task.status === "doing") return;
    transition(data, task, "doing", "隨本次執行紀錄開始／繼續任務");
    const waiting = task.reviewRounds.findLast(round => round.state === "waiting");
    if (waiting) Object.assign(waiting, { state: "revise", reply: "任務繼續處理，保留本輪確認紀錄", repliedAt: now() });
  }
  function validateExecution(data, task, values) {
    if (values.has("startWork") && task.status === "queue") ensurePhase(data, task, "start");
  }
  function artifactFields(data, task, previous = []) {
    const selected = new Set(previous.map(ref => ref.fileId));
    const files = [...data.files].sort((a, b) => Number(b.workIds.includes(task.id)) - Number(a.workIds.includes(task.id)));
    const libraryFiles = documentLibrary.documents.filter(doc => !doc.archived && !data.files.some(file => file.documentId === doc.id));
    const libraryPicker = libraryFiles.length ? `<details class="d-library-picker"><summary>從文件庫加入其他文件 · ${libraryFiles.length}</summary><label>搜尋文件<input type="search" data-library-search placeholder="文件名稱或原檔名"></label><div class="docs-picker">${libraryFiles.map(doc => `<label class="d-check" data-library-match="${e([doc.name, doc.subject, ...(doc.aliases || [])].join(" ").toLowerCase())}"><input type="checkbox" name="libraryDocument" value="${e(doc.id)}" data-version="${e(documentModel.current(doc)?.id || "")}"><span>${e(doc.name)}<small>v${doc.versions.findIndex(v => v.id === documentModel.current(doc)?.id) + 1} · 共用原文件</small></span></label>`).join("")}</div></details>` : "";
    const caseFiles = files.map(file => `<label class="d-check"><input type="checkbox" name="artifact" value="${e(file.id)}" data-version="${e(documentModel.current(file)?.id || "")}" ${selected.has(file.id) ? "checked" : ""}><span>${e(file.name)} · v${file.versions.findIndex(v => v.id === documentModel.current(file)?.id) + 1}${file.workIds.includes(task.id) ? "" : " · 案件共用資料"}</span></label>`).join("");
    const chooser = caseFiles ? `<details class="d-work-options" ${selected.size ? "open" : ""}><summary>選擇已有的文件</summary><div>${caseFiles}${libraryPicker}</div></details>` : libraryPicker;
    return `<fieldset><legend>這次使用的文件（選填）</legend>${fileField({ label: "加入檔案", name: "upload", multiple: true })}${chooser}</fieldset>`;
  }
  dialog.addEventListener("input", event => {
    if (event.target.matches("[data-library-search]")) dialog.querySelectorAll("[data-library-match]").forEach(row => { row.hidden = !row.dataset.libraryMatch.includes(event.target.value.trim().toLowerCase()); });
  });
  const alreadySaved = Symbol("persisted");
  function withArtifacts(data, task, values, callback, receiptContext) {
    const ids = values.getAll("artifact");
    const selected = values.getAll("upload").filter(file => file instanceof File && file.name);
    const projectId = Object.keys(workspaceData).find(id => workspaceData[id] === data);
    if (!projectId) throw Error("案件已變更，請重新開啟表單");
    const finish = added => {
      const linked = values.getAll("libraryDocument").map(id => documentModel.link(id, projectId, task.id));
      added = [...added, ...linked];
      const artifacts = [...new Set([...ids, ...added.map(file => file.id)])].map(id => data.files.find(file => file.id === id)).filter(Boolean).map(file => {
        if (!file.workIds.includes(task.id)) file.workIds.push(task.id);
        const selectedVersion = receiptContext && added.some(entry => entry.id === file.id) ? documentModel.current(file)?.id : dialog.querySelector(`[name="artifact"][value="${CSS.escape(file.id)}"]`)?.dataset.version || dialog.querySelector(`[name="libraryDocument"][value="${CSS.escape(file.documentId)}"]`)?.dataset.version;
        const version = selectedVersion ? file.versions.find(v => v.id === selectedVersion) : documentModel.current(file);
        if (!version) throw new Error("所選版本已不存在，請重新選擇文件");
        return { fileId: file.id, versionId: version.id, name: version.name, versionLabel: `v${file.versions.indexOf(version) + 1}` };
      });
      callback(artifacts);
      flushRecords(); // the history entry is part of what gets stored, not something added after it
    };
    if (receiptContext) {
      if (!selected.length) {
        documentModel.mutate(() => finish([]));
        return alreadySaved;
      }
      const context = { projectId, kind: "task", id: task.id, quiet: true, ...receiptContext }; // the receipt entry covers the file save
      return workspaceManager.storeFiles(selected, context, finish).then(() => alreadySaved);
    }
    if (!selected.length) { documentModel.mutate(() => finish([])); return alreadySaved; }
    return workspaceManager.storeFiles(selected, { projectId, kind: "task", id: task.id }, finish).then(() => alreadySaved);
  }
  const closedRequest = request => ["accepted", "cancelled"].includes(request.state);
  const assignmentOf = task => task?.requests?.find(request => request.assignment);
  const reviewable = request => request?.state === "checking";
  // One way to create an assignment, shared by the 「指派」 form and the 「誰做」 field of the add forms.
  function createAssignment(data, task, person, { returnTo = "", due = "", followOn = "" } = {}) {
    const target = { id: uid("request"), assignment: true, direction: "inbound", state: "waiting", rounds: [], title: task.title, person, returnTo: returnTo || "我", due, followOn, expectedDate: due };
    (task.requests ||= []).unshift(target);
    return target;
  }
  // The day something is due back from someone: changed by a new agreement, a request to complete it, or when it is asked for.
  const handInChange = (request, due) => dueChange("交件日", dueText(request.due), dueText(due));
  function assignmentForm(data, task) {
    const priorAssignment = assignmentOf(task);
    const assignment = priorAssignment && !closedRequest(priorAssignment) ? priorAssignment : null;
    form(assignment ? "調整指派" : "指派任務", e(task.title),
      field("負責人", "person", assignment?.person, "text", true) +
      field("約定交件日（選填）", "due", assignment?.due || normalizeDateValue(task.due), "date") +
      '<details><summary>交回對象與跟進日期</summary>' +
      field("交回對象", "returnTo", assignment?.returnTo || assignmentOf(data.tasks.find(parent => parent.id === task.parentId))?.person || "我") +
      field("另訂跟進日", "followOn", assignment?.followOn, "date") + '</details>' +
      (task.status === "queue" ? '<label class="d-check"><input type="checkbox" name="startWork" checked><span>同時開始這項任務</span></label>' : ""),
      "儲存指派", values => {
        validateExecution(data, task, values);
        const person = requiredValue(values, "person", "請填負責人");
        const previous = assignment?.person, moved = assignment && handInChange(assignment, textValue(values, "due"));
        const target = assignment || { id: uid("request"), assignment: true, direction: "inbound", state: "waiting", rounds: [], title: task.title };
        Object.assign(target, { person, returnTo: textValue(values, "returnTo") || "我", due: textValue(values, "due"), followOn: textValue(values, "followOn") });
        target.expectedDate = target.due;
        if (!assignment) task.requests.unshift(target);
        beginExecution(data, task, values);
        const passed = previous && changed("", previous, person);
        record(data, task, passed ? "改派任務" : "設定指派",
          [passed ? passed.text : person, "交回給" + target.returnTo, moved ? moved.text : target.due].filter(Boolean).join(" · "), allChanges(passed, moved));
      });
    if (assignment) requireFormChange();
  }

  function requestOutstanding(data, request) {
    if (request.state === "cancelled") return false;
    if (request.items) {
      if (request.rounds.some(round => round.state === "waiting") || lists.stats(data,request) < request.items.length) return true;
      if (!request.person) return false;
      if (lists.hasNewer(data,request)) return true;
    }
    return !closedRequest(request);
  }

  function stillNeeded(data, task, except) {
    return task.requests.some(r => r !== except && requestOutstanding(data,r)) ||
      progress(data, null, task).pending.length > 0 ||
      blockers(data, task, "deliver").length > 0 || blockers(data, task, "submit").length > 0;
  }

  function receiveAssignment(data, task, request, acceptImmediately = false) {
    if (!["waiting", "revise"].includes(request.state)) return;
    const prior = request.rounds.at(-1)?.artifacts || [];
    const previousFile = prior.length === 1 && data.files.find(file => file.id === prior[0].fileId);
    const currentId = previousFile && documentModel.current(previousFile)?.id;
    const complete = !stillNeeded(data, task, request);
    form("記錄收件", e(request.person) + " 交給 " + e(request.returnTo) + " · " + e(task.title),
      field("實際收件日", "receivedDate", localISODate(), "date", true) +
      select("收件結果", "result", [["checking", "收到，待核對"], ["accepted", complete ? "已核對，完成任務" : "已核對合格，繼續其他任務"]], acceptImmediately ? "accepted" : "checking") +
      finishNote(task, complete) + artifactFields(data, task) + field("收件說明（選填；若要直接記為已核對且沒附文件則必填）", "note", "", "textarea") + (previousFile ? '<label class="d-check"><input type="checkbox" checked name="updatePrior"><span>上傳檔案作為「' + e(previousFile.name) + '」的新版本</span></label>' : ""),
      "記錄收件", values => {
        const receivedDate = requiredValue(values, "receivedDate", "請填實際收件日");
        if (receivedDate > localISODate()) throw Error("收件日不能在未來");
        if (task.status === "queue") ensurePhase(data, task, "start");
        const context = { date: receivedDate };
        if (previousFile && values.has("updatePrior")) Object.assign(context, { fileId: previousFile.id, baseVersionId: currentId });
        return withArtifacts(data, task, values, artifacts => {
          const undo = track(data, task, request), state = textValue(values, "result");
          const note = textValue(values, "note");
          if (state === "accepted" && !artifacts.length && !note) throw new Error("沒有附文件或連結時，請在「收件說明」寫明收到什麼，才能記為已核對合格；或選「收到，待核對」。");
          const round = { id: uid("round"), state, receivedDate, ...(note && { note }), recordedAt: now(), actor: appSettings.me(), person: request.person, artifacts };
          request.rounds.push(round);
          request.state = state;
          if (state === "accepted") Object.assign(round, { repliedAt: now(), replyDate: localISODate() });
          const ready = !stillNeeded(data, task, request);
          transition(data, task, ready ? state === "accepted" ? "done" : "review" : "doing", "收到" + request.person + "交回的" + task.title, false, { proof: Boolean(note || artifacts.length) });
          record(data, task, state === "checking" ? "收到，待核對" : "已收件並核對合格", request.person + " · " + receivedDate, { ...undo(), ...(artifacts.length && { artifacts }) });
        }, context);
      });
    const result = dialog.querySelector('[name="result"]');
    result.addEventListener("change", () => showFinish(result.value === "accepted")); showFinish(result.value === "accepted");
  }
  // Accepting what came in can finish the task with it: then the form says so, with the standard it is held to, as 確認完成 does.
  const finishNote = (task, finishes) => finishes && task.criteria ? `<p class="d-help" data-finishes hidden>「${e(task.title)}」會一併完成。完成標準：${e(task.criteria)}</p>` : "";
  const showFinish = on => { const note = dialog.querySelector("[data-finishes]"); if (note) note.hidden = !on; };

  function checkAssignment(data, task, request, roundId, initialResult = "accepted") {
    const round = request.rounds.at(-1);
    if (!round || round.id !== roundId || !reviewable(request)) return showToast("這一輪已經核對過，沒有重複記錄。請回「我的任務」查看最新進度。");
    const files = round.artifacts.map(ref => {
      const file = data.files.find(item => item.id === ref.fileId);
      const version = file?.versions.find(item => item.id === ref.versionId);
      const label = e(ref.name) + " · " + e(ref.versionLabel);
      if (version?.blobId) return '<button type="button" class="d-action" data-workspace-action="open-file" data-file="' + e(file.documentId) + '" data-version="' + e(version.id) + '">開啟 ' + label + '</button>';
      if (safeURL(version?.url)) return '<a target="_blank" rel="noopener noreferrer" href="' + e(safeURL(version.url)) + '">' + label + ' ' + ic("out", "sm") + '</a>';
      return '<span>' + label + '（只有檔名）</span>';
    }).join("");
    form("核對" + e(task.title), e(round.person) + " · 收到 " + dateLabel(round.receivedDate),
      '<div class="d-actions">' + (files || "這次沒有附文件") + '</div>' +
      select("核對結果", "result", [["accepted", "核對合格"], ["revise", "請補件"]], initialResult) + finishNote(task, !stillNeeded(data, task, request)) +
      '<div data-correction hidden>' + field("補件內容", "reason") + field("補件日（若已約定）", "due", "", "date") + field("另訂跟進日（選填）", "followOn", "", "date") + '</div>',
      "儲存核對結果", values => {
        const revise = textValue(values, "result") === "revise";
        const reason = revise ? requiredValue(values, "reason", "請說明補件內容") : "核對合格";
        const state = revise ? "revise" : "accepted", undo = track(data, task, request), moved = revise && handInChange(request, textValue(values, "due"));
        Object.assign(round, { state, reply: reason, replyDate: localISODate(), repliedAt: now() });
        Object.assign(request, { state, reply: reason });
        if (revise) Object.assign(request, { due: textValue(values, "due"), expectedDate: textValue(values, "due"), followOn: textValue(values, "followOn") });
        transition(data, task, revise || stillNeeded(data, task, request) ? "doing" : "done", reason, false, { proof: Boolean(round.note || round.artifacts?.length) });
        record(data, task, revise ? "請補件" : "本輪核對合格", [reason, moved && moved.text].filter(Boolean).join(" · "), { ...undo(), ...(moved && moved.more) });
      });
    const result = dialog.querySelector('[name="result"]');
    result.addEventListener("change", () => {
      const revise = result.value === "revise";
      dialog.querySelector("[data-correction]").hidden = !revise; showFinish(!revise);
      dialog.querySelector('[name="reason"]').required = revise;
    });
    result.dispatchEvent(new Event("change"));
  }

  function followForm(data, task, request) {
    const due = request.direction === "inbound" ? request.due : request.expectedDate;
    const effectiveDate = request.followOn || due || "";
    form("記錄跟進", e(request.person) + " · " + e(request.title),
      field("下次跟進日", "followOn", effectiveDate, "date") + field("聯絡結果（選填）", "note", "", "textarea"),
      "儲存跟進", values => {
        const date = textValue(values, "followOn");
        const note = textValue(values, "note");
        if (!note && (date || due || "") === effectiveDate) throw Error("請調整下次跟進日或填寫聯絡結果");
        request.followOn = date;
        record(data, task, "跟進「" + request.title + "」", [request.person, note, date && "下次跟進 " + date].filter(Boolean).join(" · "));
      });
    requireFormChange();
  }

  function versionInBrief(refs) {
    const label = refs?.length === 1 && refs[0].versionLabel;
    const number = label && /^v(\d+)$/i.exec(label);
    return number ? "第 " + number[1] + " 版" : "";
  }

  function followTiming(due, followOn, today, inbound) {
    const follow = followOn || due;
    // How late it is stands in the row's label; here only the dates.
    const dates = [due ? (inbound ? "交件日 " : "預計回覆 ") + dayLabel(due) : inbound ? "交件日未定" : "回覆日未定"];
    if (follow === today) due === today ? dates[0] += "，請跟進" : dates.push("今天請跟進");
    else if (follow && follow < today) dates.push(follow === due ? "已過跟進日" : "原訂 " + dayLabel(follow) + " 跟進，已過");
    else if (follow && follow !== due) dates.push(dayLabel(follow) + " 跟進");
    else if (follow) dates.push("當天跟進");
    else dates.push("跟進日未定");
    return dates.join(" · ");
  }

  function outstandingRequests(data, task) {
    return task.requests.filter(req => requestOutstanding(data, req));
  }

  // ---- How a row reads. Its title is the thing itself (取得謄本), on home, in 「今日要處理」 and on the case page: all three are written by these two, so they cannot differ
  // (用語表「等別人的那一列」「輪到我的那一列」). No name or word is said twice: what the title, or an earlier part of the line, already says is left out,
  // and so is a deadline that is the label itself.
  function restOf(title, label, parts) {
    const said = [title];
    return parts.map(text => text && label === "今天" ? text.replace(/^今天請跟進$/, "請跟進").replace(/^(交件日|預計回覆|跟進日) 今天/, "$1當天") : text)
      .filter(text => text && !said.some(known => known.includes(text)) && said.push(text)).join(" · ");
  }
  // One that waits: whom for (or for which task) is in the label, or first in the line below when the label is a date.
  function waitingRow({ title, whom, label, from = "", places = [], detail = "" }) {
    return { title, whom: label === whom ? "" : whom, note: restOf(title, label, [from, ...places, ...detail.split(" · ")]) };
  }
  // One that is mine: what I have to do (`act`) is said once, by the button or the label. Where neither does (`shown` is what the row shows of them), the line below begins with it:
  // `lead` says it, `bare` is the same without.
  function askRow({ title, act = "", lead = "", bare = "", label, shown, places = [], detail = "" }) {
    const own = ["清單期限 ", "期限 ", "交件日 "].map(name => name + label);
    return { title, note: restOf(title, "", [act && !shown.some(text => text.includes(act)) ? lead : bare, ...places, ...detail.split(" · ").filter(text => !own.includes(text))]) };
  }
  const waitingNoteHTML = row => `${row.whom ? cutHTML(row.whom) + (row.note ? " · " : "") : ""}${e(row.note)}`;
  const waitsFor = brief => brief.waitsFor || waitText(brief.contact);
  // What something asked for is called: the task, when that already names it (「取得印章」 for 「印章」) or the request has no name of its own.
  // Several asked for one task keep their own names, or their rows would look the same.
  const plainKind = /^(交件|補件|回覆|確認|核對)$/;
  function askedThing(data, task, req) {
    const alone = outstandingRequests(data, task).length < 2;
    return req.assignment || plainKind.test(req.title.trim()) || alone && task.title.includes(req.title) ? task.title : req.title;
  }
  // The lists that cannot go on before this task has handed something in: said on its own row, for theirs is not listed beside it (see foldRows).
  const neededFor = (data, task) => [...new Set(data.tasks.filter(other => taskOpen(other) && other.id !== task.parentId && (other.requests || []).some(req => req.items && requestOutstanding(data, req)
    && lists.waitsOn(data, req, task.id))).map(other => `「${other.title}」的清單要用`))];
  // Both the case summary and the personal briefing describe the same handoff, by the same title. One that waits on someone is written by waitingRow (`from`: who has already done
  // their part), one that is mine by askRow.
  function requestBrief(data, task, req, today) {
    const person = req.person || "對方";
    const inbound = req.direction === "inbound";
    if (req.items) {
      const next = lists.nextItem(data, req), ready = lists.stats(data, req), name = askedThing(data, task, req);
      const count = "已備妥 " + ready + "/" + req.items.length + " 項", due = req.due && "清單期限 " + dayLabel(req.due);
      if (!next) {
        const unsent = lists.unsent(data, req);
        return {route:"open-request", day:req.due, title:name, cta:"前往送出", act:"送出", lead:"可以送出給" + person, bare:"給" + person,
          detail:[count, unsent.length < req.items.length && unsent.map(item => item.title).join("、"), due].filter(Boolean).join(" · ")};
      }
      const brief = {route:"open-request", cta:"開啟項目", day:req.due, rowId:next.item.id,
        detail:[(req.title === "準備清單" ? "清單" : "「" + req.title + "」") + count, req.person && "送出對象：" + req.person, due].filter(Boolean).join(" · ")};
      const [own, other] = [next.item.title, next.source?.title || ""], same = other && (own.includes(other) || other.includes(own));
      brief.title = same && other.length > own.length ? other : own;
      brief.sourceId = next.source?.id;
      if (next.state === "checking") {
        const version = versionInBrief(next.output?.refs || next.refs), late = next.output && taskOpen(next.source) && dueInfo(next.source).overdue && normalizeDateValue(next.source.due);
        Object.assign(brief, {check:true, act:"核對", cta:"核對項目", lead:"核對" + (version || "內容"), bare:version, late:late || "", sourceLate:Boolean(late)});
        if (late) brief.detail += " · 任務期限 " + dayLabel(late) + " 已過";
      } else if (next.state === "revise") {
        Object.assign(brief, {supply:true, act:"補件", lead:"補件" + (next.item.note ? "：" + next.item.note : ""), bare:next.item.note});
      } else if (next.source) {
        // It waits for a task, not for a person: the title is the list, and the label names the task.
        const closed = isCancelled(next.source) ? "已取消，請改來源任務" : next.source.status === "done" ? "任務已完成，還沒有記錄結果" : "";
        Object.assign(brief, {waiting:true, title:name, waitsFor:"等「" + other + "」交件", from:closed, detail:[count, !same && "項目：" + own, req.person && "送出對象：" + req.person, due].filter(Boolean).join(" · ")});
      } else Object.assign(brief, {act:"準備", lead:"請準備"});
      return brief;
    }
    const title = askedThing(data, task, req);
    if (reviewable(req)) {
      const round = req.rounds.at(-1), from = round.person || person;
      const reviewer = req.returnTo && req.returnTo !== "我" ? req.returnTo : "", version = versionInBrief(round.artifacts);
      return {title, from:from + "已交件，待核對" + version, waiting:!!reviewer, check:true, contact:reviewer, day:round.receivedDate, route:"home-check", act:"核對", lead:"核對" + from + "交來的" + (version || "資料"), bare:from + "交來" + version,
        cta:reviewer ? "記錄核對結果" : "核對交件", detail:"收件日 " + dayLabel(round.receivedDate), roundId:round.id};
    }
    if (req.state === "waiting" || inbound && req.state === "revise") {
      const due = inbound ? req.due : req.expectedDate;
      const follow = req.followOn || due;
      if (req.assignment && req.person === "我") {
        const back = req.returnTo && req.returnTo !== "我" ? "交回給" + req.returnTo : "", again = req.state === "revise";
        return {title, day:due, route:"home-receive", cta:"記錄收件", act:again ? "補件" : "完成", lead:again ? "補件" + (req.reply ? "：" + req.reply : "") : "請完成這項任務", bare:again ? req.reply : "",
          detail:[!again && req.reply, back, due && "交件日 " + dayLabel(due)].filter(Boolean).join(" · ")};
      }
      return {title, waiting:true, contact:req.person, day:follow, route:req.assignment ? "home-receive" : "home-reply",
        late:inbound ? due : "", cta:inbound ? "記錄收件" : "記錄對方回覆", secondary:follow && follow <= today ? "記錄跟進" : "調整跟進日",
        detail:[req.state === "revise" && (req.reply ? "補件：" + req.reply : "補件"), followTiming(due, req.followOn, today, inbound), ...(req.assignment ? neededFor(data, task) : [])].filter(Boolean).join(" · ")};
    }
    const again = req.state === "revise", reply = req.reply ? "：" + req.reply : "";
    return {title, day:req.due, route:"home-send", cta:inbound ? "記錄已索取" : "記錄送出", act:inbound ? "索取" : again ? "修改" : "送出",
      lead:inbound ? "向" + person + "索取" : again ? person + "請你修改" + reply : "準備好後送出給" + person, bare:inbound ? "對象：" + person : "準備給" + person,
      detail:[!again && req.reply, req.due && "期限 " + dayLabel(req.due)].filter(Boolean).join(" · ")};
  }

  function requestBriefs(data, task, req, today) {
    const brief = requestBrief(data, task, req, today);
    if (!req.items) return [brief];
    // Sent more than once to the same person and not answered: still one thing to wait for. The button answers the earliest; the row stays for the rest.
    const byPerson = new Map();
    for (const round of req.rounds.filter(round => round.state === "waiting")) {
      const contact = round.person || req.person || "對方";
      (byPerson.get(contact) || byPerson.set(contact, []).get(contact)).push(round);
    }
    const waiting = [...byPerson].map(([contact, rounds]) => {
      const [round] = rounds, pending = [...new Set(rounds.flatMap(item => (item.items || []).filter(row => !row.response).map(row => row.title)))];
      return {title:askedThing(data, task, req), contact, waiting:true,
        day:req.followOn || req.expectedDate, route:"round-reply", roundId:round.id, cta:"記錄對方回覆",
        detail:[round.sentDate ? dayLabel(round.sentDate) + " 送出確認" : "已送出確認", rounds.length > 1 && "共 " + rounds.length + " 次", req.followOn ? "跟進日 " + dayLabel(req.followOn) : req.expectedDate && "預計回覆 " + dayLabel(req.expectedDate), pending.join("、")].filter(Boolean).join(" · ")};
    });
    if (!waiting.length) return [brief];
    // All of it is sent (`waiting`): then there is nothing for me to send, also when what was sent was written down by an older version and compares as different.
    return lists.nextItem(data, req) || req.state !== "waiting" && lists.hasUnsent(data, req) || lists.hasNewer(data, req) ? [brief, ...waiting] : waiting;
  }

  // The date half of a home row's label (see rowLabel): how urgent its date is.
  // Lateness is dueInfo's call, the same one the case page and the 今日要處理 panel use.
  function homeTag(day, today, lapsed = true, time = "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "")) return ["未排定", ""];
    const info = dueInfo({ due: day, dueTime: time, status: "queue" });
    if (info.overdue && lapsed) return [info.days === 0 ? "已超時" : "逾期 " + -info.days + " 天", "is-overdue"];
    if (day === today) return ["今天", "is-today"];
    return [dayLabel(day), ""];
  }
  // ---- The one rule for the label on a home row and in 「今日要處理」 (用語表 GLOSSARY-UI.md「首頁標籤」):
  // a deadline that is late or today comes first (逾期 N 天／今天), otherwise what I have to do (核對／補件／確認完成) or whom I wait for (等小林),
  // otherwise simply when it is due. The action is always handed back too, so a row that shows a date can still say it elsewhere.
  function rowLabel(dateTag, { following = false, whom = "", check = false, confirm = false, needsMe = false } = {}) {
    const action = following ? whom : check ? "核對" : confirm ? "確認完成" : needsMe ? "補件" : "";
    const [text, tone] = dateTag[1] || !action ? dateTag : [action, ""];
    return { text, tone, action, tier: labelTier(tone, action, following) };
  }
  // The same word has the same colour everywhere (用語表「拓樸圖節點的狀況」): late, mine to handle, waiting on someone, or just a date.
  const labelTier = (tone, action = "", waiting = false) => tone === "is-overdue" ? "urgent" : tone === "is-today" ? "attention" : waiting ? "waiting" : action ? "attention" : "normal";
  // 等〈對象〉 stays on one line: a long name is cut, and is whole in the title and on the task page.
  // `twice`: the button of the row says the same word, so the label is not shown beside it.
  const tagHTML = ([text, tone, tier = labelTier(tone)], twice = false) => `<span class="d-home-due${tone ? " " + tone : ""}" data-tier="${tier}"${twice ? " data-twice" : ""}${tier === "waiting" ? ` title="${e(text)}"${text.startsWith("等「") ? " data-for-task" : ""}` : ""}>${tier === "waiting" ? `<span>${e(text)}</span>` : e(text)}</span>`;
  const cutHTML = text => `<span class="d-home-who" title="${e(text)}">${e(text)}</span>`;
  // Decided by state only (something to check, something sent back to me), never by words a person typed into a title.
  const requestWaitsOnMe = (req, brief) => !brief.waiting && Boolean(brief.check || brief.supply || req.state === "revise");

  // ---- The one list behind 「輪到我 / 我在跟進」 on home and the task rows of 「今日要處理」. Each row says whether it belongs in the
  // priority panel (`urgent`), so the two places can never describe the same work differently.
  const briefKey = (task, req, brief) => [task.id, req.id, brief.rowId || "", brief.roundId || ""].join("/");
  // One thing, one row (PROJECT.md 操作規則 14). A list item that comes from another task is the same thing as that task: while it is awaited, the row of the task says it (whoever does it is
  // who has to be asked); when it is handed in, one check is asked for at a time, the assignment's own before the list's, the list's before the task's 「已交回結果」.
  // What is folded away is still true of its own task: `folded` keeps the row and the task that speaks for it.
  function foldRows(mine, following) {
    const folded = [], all = [...mine, ...following], fold = (list, row, into) => { const at = list.indexOf(row); if (at >= 0) { list.splice(at, 1); folded.push({ row, mine: list === mine, into }); } };
    for (const row of all.filter(item => item.sourceId)) {
      const data = workspaceData[row.projectId], source = data.tasks.find(task => task.id === row.sourceId);
      if (!source || !taskOpen(source) || row.overdue && !row.sourceLate) continue; // its own task is late: that is not said by the other row
      const own = all.filter(item => item !== row && item.projectId === row.projectId && item.taskId === source.id);
      if (following.includes(row)) {
        const ids = new Set([source, ...liveBelow(data, source.id)].map(task => task.id));
        if (all.some(item => item !== row && item.projectId === row.projectId && (ids.has(item.taskId) || (item.covers || []).some(id => ids.has(id))))) fold(following, row, source.id);
      } else if (row.check) {
        if (own.some(item => item.requestId && item.check && !item.sourceId && mine.includes(item))) fold(mine, row, source.id);
        else own.filter(item => item.handedIn).forEach(item => fold(mine, item, row.taskId));
      }
    }
    return folded;
  }
  function todayRows(focusId = "") {
    const mine = [], following = [], todaysAgenda = [], contacts = new Set(), linesShown = new Set(), today = localISODate();
    for (const project of getPortfolioProjects()) {
      const data = workspaceData[project.id];
      if (data.lifecycle === "completed" || focusId && focusId !== project.id) continue;
      for (const item of data.appointments) {
        if (item.date !== today || item.status !== "scheduled") continue;
        const work = data.tasks.find(task => task.id === item.taskId);
        todaysAgenda.push({time:item.time || "", html:appointmentRow(item, work, project.id, [project.name,work?.title].filter(Boolean).join(" · "))});
      }
      const totals = summary(data);
      const first = !data.tasks.length && !data.appointments.some(item => item.status !== "cancelled");
      if (data.lifecycle === "active" && (first || totals.direct.length && !totals.incomplete.length && !totals.changed)) {
        const label = first ? "請安排這個案件的第一項任務。" : "必要任務已完成，實際交付後請登記。";
        const cta = first ? "安排任務" : "記錄交付";
        // Case-level prompts are not task work; the panel already has the case deadline for the same case.
        mine.push({day:data.deadlineDate, caseLevel:true, urgent:false, projectId:project.id, html:`<div class="d-next-ask is-split" data-project="${e(project.id)}"><button type="button" class="d-home-open" data-open-project="${e(project.id)}" aria-label="開啟案件「${e(project.name)}」"></button><span>${label}</span><button type="button" class="d-home-action" data-delivery-action="${first ? "home-first" : "home-deliver"}" data-project="${e(project.id)}">${cta}</button></div>`});
      }
      for (const task of data.tasks) {
        if (isCancelled(task)) continue; // cancelled work asks nothing of anyone
        if (isLight(data, task)) continue; // a plain sub-task is listed on its parent's row
        const finished = task.status === "done"; // closing a work does not end follow-ups or re-opened steps still open on it
        const requests = outstandingRequests(data, task);
        const openSteps = openLight(data, task);
        if (finished && !requests.length && !openSteps.length) continue;
        const waitingOnChildren = progress(data, null, task).pending.length > 0;
        const assignment = assignmentOf(task);
        const parent = data.tasks.find(item => item.id === task.parentId);
        const ownDue = normalizeDateValue(task.due);
        const taskLate = dueInfo(task).overdue ? ownDue : "";
        const where = title => [parent && !isCancelled(parent) && !title.includes(parent.title) && parent.title, !title.includes(task.title) && task.title].filter(Boolean).join(" · ");
        // How a row reads: its tag, whether it is overdue, and whether the priority panel lists it. One place, so rows cannot disagree.
        const describe = (group, day, time, late, opts) => {
          const tag = late ? homeTag(late, today, true) : homeTag(day, today, group === mine, time);
          // The day something was handed back is not a deadline: only the task's own late date may label such a row.
          const dateTag = !opts.received || late ? tag : taskLate ? homeTag(taskLate, today) : ["未排定", ""];
          const label = rowLabel(dateTag, { following: group === following, whom: opts.waitsFor || waitText(opts.who), check: opts.check || opts.kind === "待核對", confirm: opts.confirm, needsMe: opts.needsMe });
          const state = dueInfo({ due: late || day, dueTime: late ? "" : time, status: "queue" });
          const soon = ["overdue", "today", "soon"].includes(state.state);
          const urgent = group === mine ? (!opts.plain && (opts.needsMe || soon)) || Boolean(opts.high) : tag[1] === "is-overdue" || ["overdue", "today"].includes(state.state);
          return { label, overdue: tag[1] === "is-overdue", today: tag[1] === "is-today", days: state.days, urgent, dueAt: state.dueAt === Infinity ? 0 : state.dueAt };
        };
        // opts.names: the step the button completes. opts.fold / opts.under: a control beside the row, and what it unfolds. opts.covers: every step this row speaks for.
        const add = (group, title, day, route, cta, detail = "", extra = "", secondary = "", opts = {}) => {
          const target = `data-project="${e(project.id)}" data-work="${e(task.id)}" ${extra}`;
          let late = opts.late && opts.late < today ? opts.late : "";
          if (opts.fromRequest && !late && taskLate && !dueInfo({ due: day, status: "queue" }).overdue) { late = taskLate; detail = [detail, "任務期限 " + dayLabel(taskLate) + " 已過"].filter(Boolean).join(" · "); }
          const info = describe(group, day, opts.time, late, opts);
          // 我在跟進 says whom one waits for once: in the label, or first in the line below when the label is a date.
          // What is mine says what to do once: by the button, or in the label (in a part of 今日, by its name); the panel has no button and names it in its label.
          const places = [project.name, parent && !isCancelled(parent) && parent.title, task.title], label = info.label.text, waits = group === following, tag = panelLabel({ label: info.label, kind: opts.kind });
          const line = waits ? waitingRow({ title, whom: opts.waitsFor || waitText(opts.who), label, from: opts.from, places, detail }) : opts.act && askRow({ ...opts, title, label, shown: [label, cta], places, detail });
          const context = line ? line.note : [opts.lead, project.name, where(title), detail].filter(Boolean).join(" · "), panelNote = !waits && opts.act ? askRow({ ...opts, title, label: tag, shown: [tag], places, detail }).note : context;
          const twice = !waits && info.label.action === label && cta.includes(label);
          const said = `${tagHTML([label, info.label.tone, info.label.tier], twice)}<span class="d-home-text"><strong>${e(title)}</strong><small>${line ? waitingNoteHTML(line) : e(context)}</small></span>`, does = `${e(cta)}${opts.names ? `<span class="d-home-cut">${e(opts.names)}</span>` : ""}`;
          // What a row does (finish, check, receive, send, reply …) is only ever done by its own button; the rest of the row opens the task (PROJECT.md 首頁的列).
          const row = route !== "open"
            ? `<div class="d-home-row is-split" data-route="${route}" ${target}>${openArea(project.id, opts.opens || task)}${said}<button type="button" class="d-home-action" data-delivery-action="${route}" ${target}${opts.names ? "" : ` aria-label="${e(cta)}：${e(title)}"`}>${does}</button></div>`
            : `<button type="button" class="d-home-row" data-delivery-action="${route}" ${target}>${said}<span class="d-home-action">${does}</span></button>`;
          const followButton = opts.fold || (secondary ? `<button type="button" class="d-home-follow" data-delivery-action="home-follow" ${target}>${secondary}</button>` : "");
          const entry = `<div class="d-home-entry${opts.plain ? " d-home-quiet" : ""}${opts.fold ? " has-fold" : ""}">${row}${followButton}</div>`;
          group.push({day:day || (opts.needsMe ? today : ""), plain:Boolean(opts.plain), urgent:info.urgent, overdue:info.overdue, today:info.today, days:info.days, needsMe:Boolean(opts.needsMe), check:Boolean(opts.check) || opts.kind === "待核對", key:(extra.match(/data-item="([^"]*)"/) || [])[1] || "", dueAt:info.dueAt, projectId:project.id, taskId:task.id,
            requestId:opts.requestId || "", who:opts.who || "", step:route === "home-step", covers:opts.covers || [], whole:Boolean(opts.whole), kind:opts.kind || "", label:info.label, heading:title, note:panelNote, sourceId:opts.sourceId || "", sourceLate:Boolean(opts.sourceLate), briefKey:opts.briefKey || "", waitsFor:opts.waitsFor || "", handedIn:Boolean(opts.handedIn), attTitle:opts.attTitle || title, attContext:[where(opts.attTitle || title), detail].filter(Boolean).join(" / "),
            html:opts.under ? `<div class="d-home-group">${entry}${opts.under}</div>` : entry});
        };
        for (const req of requests) for (const brief of requestBriefs(data, task, req, today)) {
          if (brief.contact) contacts.add(brief.contact);
          const target = 'data-item="' + e(req.id) + '"' +
            (brief.roundId ? ' data-round="' + e(brief.roundId) + '"' : "") +
            (brief.rowId ? ' data-row="' + e(brief.rowId) + '"' : "");
          const needsMe = requestWaitsOnMe(req, brief);
          add(brief.waiting ? following : mine, brief.title, brief.day, brief.route, brief.cta, brief.detail, target, brief.secondary,
            {late:brief.late, who:brief.contact, waitsFor:brief.waitsFor, from:brief.from, act:brief.act, lead:brief.lead, bare:brief.bare, sourceId:brief.sourceId, sourceLate:brief.sourceLate, briefKey:briefKey(task, req, brief), received:brief.route === "home-check", fromRequest:true, needsMe, requestId:req.id, attTitle:req.title, kind:needsMe && brief.check ? "待核對" : requestName(req)});
        }
        // Something of the task's own is waiting besides its sub-tasks (a list, an assignment, a result to check or confirm): that has a row of its own.
        const toConfirm = !finished && assignment?.state === "accepted" && !stillNeeded(data, task, assignment);
        const sentForReview = task.status === "review" && (!assignment || assignment.state === "cancelled"); // always shown, whatever else is open on it
        const whole = openSteps.length > 0 && !requests.length && !toConfirm && !sentForReview && !(task.listOutput && !finished);
        if (openSteps.length) {
          // The plain sub-tasks still open are one row, never a second row beside their task (PROJECT.md 操作規則 14). It carries the task's name:
          // 「ㄎ等 3 項」 told nobody what it was about. Only a single sub-task beside a row the task has anyway keeps its own name.
          // A plain step with no date of its own is held to its task's date, so it is tiered by that date and not dropped to 「其他任務」.
          const all = stepsInOrder(data, task), ordered = all.filter(({step}) => taskOpen(step)), shown = all.filter(({step}) => taskOpen(step) || isFresh(step)), finishedHere = shown.length > ordered.length;
          const first = ordered[0].step, firstDue = normalizeDateValue(first.due), count = openSteps.length, named = whole || count > 1;
          const dayText = step => normalizeDateValue(step.due) ? "期限 " + dayLabel(step.due) : ownDue ? "沿用任務期限 " + dayLabel(ownDue) : "";
          const reopened = finished ? "任務已完成，這項重新開啟" : "";
          // What was just ticked off stays in its place, struck through, with 復原: until the row is folded or the page is left.
          if (finishedHere) linesShown.add(task.id);
          if (!named) {
            add(mine, first.title, ordered[0].day, "home-step", "標記完成", [dayText(first), reopened].filter(Boolean).join(" · "), 'data-item="' + e(first.id) + '"', "", {plain:!ordered[0].day, time:firstDue ? first.dueTime : task.dueTime, kind:"期限", covers:[first.id], opens:first, under: finishedHere ? stepLines(project.id, task, shown.filter(({step}) => !taskOpen(step))) : ""});
          } else {
            // The row is as urgent as the earliest of them, the task itself included.
            const byStep = Boolean(firstDue) && (!ownDue || firstDue <= ownDue), day = byStep ? firstDue : ownDue;
            const contact = String(task.owner || "").trim(), high = whole && !finished && task.priority === "high";
            const detail = [count + " 項子任務未完成", ownDue && "任務期限 " + dayLabel(ownDue), firstDue && `「${first.title}」期限 ${dayLabel(firstDue)}`,
              whole && contact && !/^(我|自己|me)$/i.test(contact) && "聯絡窗口：" + contact, reopened].filter(Boolean).join(" · ");
            const target = `data-project="${e(project.id)}" data-work="${e(task.id)}"`, opened = homeStepsOpen.has(task.id);
            const fold = count > 1 || opened && finishedHere ? `<button type="button" class="d-home-follow" data-delivery-action="home-steps" ${target} aria-expanded="${opened}">${opened ? "收合" : "展開"}${ic(opened ? "up" : "down", "sm")}</button>` : "";
            const lines = opened && (count > 1 || finishedHere) ? shown : shown.filter(({step}) => !taskOpen(step));
            const under = lines.length ? stepLines(project.id, task, lines) : "";
            add(mine, task.title, day, "home-step", count > 1 ? "完成第一項：" : "完成：", detail, `data-item="${e(first.id)}" data-names-task`, "",
              {names:first.title, fold, under, plain:!day, time:byStep ? first.dueTime : task.dueTime, high, kind:high ? "高優先" : "期限", covers:openSteps.map(step => step.id), whole});
          }
        }
        if (finished) continue;
        if (toConfirm) {
          add(mine, task.title, "", "home-complete", "確認完成", assignment.returnTo && assignment.returnTo !== "我" ? "交回給" + assignment.returnTo : "", "", "", {act:"確認完成", lead:"交件已核對合格", bare:"交件已核對合格", needsMe:true, confirm:true, kind:"待確認"});
        }
        if (sentForReview) {
          const review = task.reviewRounds.findLast(round => round.state === "waiting") || task.review;
          const mineToReview = review?.person === "我";
          if (review?.person && !mineToReview) contacts.add(review.person);
          add(mineToReview ? mine : following, task.title, review?.expectedDate, "open", "開啟任務", [!review?.person && "確認人未指定", review?.expectedDate && "預計回覆 " + dayLabel(review.expectedDate)].filter(Boolean).join(" · "), "", "", {act:mineToReview ? "核對" : "", lead:"核對交回的結果", bare:"任務已交回", needsMe:mineToReview, who:mineToReview ? "" : review?.person, from:review?.person ? "已送出確認" : "", kind:"待核對"});
        }
        // The task's own date and what it says stay on home even when it has sub-tasks open under it; with plain ones left, the row above has said it.
        if (!whole && (!assignment || assignment.state === "cancelled") && !requests.length && (!(openSteps.length || waitingOnChildren) || ownDue)) {
          if (task.status === "review") {
            // already shown above
          } else {
            const appointment = workAppointment(data, task);
            const deadline = ownDue;
            if (!deadline && !task.listOutput && appointment?.status === "scheduled" && appointment.date === today) continue;
            const owner = String(task.owner || "").trim();
            // 聯絡窗口 is who the work is dealt with, not who has been asked to do it: it is shown as a fact, never as 「等某人」.
            const contact = owner && !/^(我|自己|me)$/i.test(owner) && !task.listOutput ? owner : "";
            const title = task.title;
            const when = deadline || appointment?.date;
            const detail = [deadline ? "任務期限 " + dayLabel(deadline) : workAppointmentLabel(appointment), contact && "聯絡窗口：" + contact, openSteps.length + (waitingOnChildren ? 1 : 0) && "還有子任務未完成", ...neededFor(data, task)].filter(Boolean).join(" · ");
            // A contact is only who the work is dealt with: nobody has taken it, so it stays 輪到我. 我在跟進 needs an assignment.
            // Everything below is done but the task itself is not marked: say so and offer the one tap, instead of a header that reads N/N with nothing to do.
            const allBelowDone = !task.listOutput && !contact && task.status !== "done" && liveKids(data, task.id).length > 0 && !openSteps.length && !waitingOnChildren;
            if (allBelowDone) { add(mine, title, when, "home-complete", "確認完成", deadline ? "任務期限 " + dayLabel(deadline) : "", "", "", {act:"確認完成", lead:"子任務都做完了", bare:"子任務都做完了", needsMe:true, confirm:true, kind:"待確認"}); continue; }
            add(mine, title, when, "open", "開啟任務", detail, "", "", task.listOutput ? {act:"核對", lead:"核對交回的結果", bare:"結果已交回", handedIn:true, needsMe:true, kind:"待確認", check:true} : contact ? {time:deadline ? task.dueTime : "", kind:"期限"} : {lead:statusName(task.status), plain:!when, time:deadline ? task.dueTime : "", high:task.priority === "high", kind:task.priority === "high" ? "高優先" : "期限"});
          }
        }
      }
    }
    const folded = foldRows(mine, following);
    // Its last sub-task is done and the task asks for something else now (確認完成): the finished lines stand under that row.
    for (const [taskId, projectId] of freshTasks()) {
      const row = !linesShown.has(taskId) && mine.find(item => item.projectId === projectId && item.taskId === taskId);
      if (row) row.html = `<div class="d-home-group">${row.html}${freshLines(projectId, taskId)}</div>`;
    }
    return { mine, following, folded, todaysAgenda, contacts, today };
  }
  // ---- 剛完成的那一列. Ticked off, it stays where it is for as long as one is on this page: a line to say how it was done (可留空), 附檔 and 復原.
  // All of it in the height the row already had, so the next box to tick does not move. Left alone the line folds after a few seconds; 補充說明 opens it again.
  const noteStays = 6000;
  let donePage = "";
  const pageNow = () => JSON.stringify([uiState.surface, uiState.view, uiState.projectId, uiState.surface === "project" && [uiState.projectTab, uiState.focusRecordId], window.mobileWorkspace?.presentation()]);
  function leavePage() {
    const page = pageNow();
    if (page === donePage) return;
    donePage = page;
    for (const [id, state] of justDone) { clearTimeout(state.timer); saveNote(id); } // half a sentence is not lost by going back
    justDone.clear(); homeKept.clear();
  }
  const isFresh = step => step.status === "done" && justDone.has(step.id);
  const freshTasks = () => new Map([...justDone.values()].map(state => [state.parentId, state.projectId]));
  // The plain sub-tasks of a task by date, one without a date held to its task's; the same order before and after ticking.
  function stepsInOrder(data, task) {
    const ownDue = normalizeDateValue(task.due);
    return lightChildren(data, task).map((step, index) => ({ step, index, day: normalizeDateValue(step.due) || ownDue })).sort((a, b) => (a.day || "9999").localeCompare(b.day || "9999") || a.index - b.index);
  }
  const openArea = (projectId, task) => `<button type="button" class="d-home-open" data-delivery-action="open" data-project="${e(projectId)}" data-work="${e(task.id)}" aria-label="開啟「${e(task.title)}」"></button>`;
  function stepLines(projectId, task, list) {
    return `<div class="d-home-substeps">${list.map(({ step }) => {
      const done = step.status === "done", id = "home-tick-" + step.id, due = normalizeDateValue(step.due), day = due ? "期限 " + dayLabel(due) : task.due ? "沿用任務期限 " + dayLabel(normalizeDateValue(task.due)) : "";
      return `<div class="d-home-row d-home-sub${done ? " is-done" : ""}" data-project="${e(projectId)}" data-work="${e(task.id)}" data-item="${e(step.id)}">${openArea(projectId, step)}<label class="d-home-tick-hit"><input type="checkbox" class="d-home-tick" id="${e(id)}" data-delivery-check="${e(step.id)}" data-work="${e(task.id)}" aria-label="完成「${e(step.title)}」" ${done ? "checked" : ""}></label><strong>${e(step.title)}</strong>${done ? doneTools(projectId, step) : `<small>${e(day)}</small><label class="d-home-action" for="${e(id)}">標記完成</label>`}</div>`;
    }).join("")}</div>`;
  }
  function freshLines(projectId, taskId) {
    const data = workspaceData[projectId], task = data?.tasks.find(item => item.id === taskId), list = task ? stepsInOrder(data, task).filter(({ step }) => isFresh(step)) : [];
    return list.length ? stepLines(projectId, task, list) : "";
  }
  const noteLabel = state => state.note ? "說明：" + state.note : state.files ? `附檔 ${state.files}` : "補充說明";
  function doneTools(projectId, step) {
    const state = isFresh(step) && justDone.get(step.id);
    if (!state) return "";
    return `<span class="d-done${state.open ? " is-open" : ""}" data-done="${e(step.id)}"><input type="text" class="d-done-text" maxlength="500" placeholder="完成說明（可留空）" aria-label="「${e(step.title)}」的完成說明（可留空）" value="${e(state.draft)}"><label class="d-done-act d-done-file">附檔<input type="file" class="visually-hidden" multiple aria-label="替「${e(step.title)}」的完成附檔"></label><button type="button" class="d-done-act d-done-more" data-delivery-action="done-note" data-project="${e(projectId)}" data-item="${e(step.id)}" aria-label="補充說明：${e(step.title)}">${e(noteLabel(state))}</button>${undoButton(workspaceData[projectId], { id: state.entryId }, step.title)}</span>`;
  }
  const eachDone = (id, change) => document.querySelectorAll(`[data-done="${CSS.escape(id)}"]`).forEach(change);
  function openNote(id, open) {
    const state = justDone.get(id); if (!state) return;
    clearTimeout(state.timer); state.open = open;
    eachDone(id, el => { el.classList.toggle("is-open", open); el.querySelector(".d-done-more").textContent = noteLabel(state); });
  }
  function restNote(id, ms = noteStays) {
    const state = justDone.get(id); if (!state) return;
    clearTimeout(state.timer); state.timer = setTimeout(() => openNote(id, false), ms);
  }
  // Into the very record of the completion. Nothing is redrawn here: the press that ended the typing is on its way to a button that must still be there.
  function saveNote(id) {
    const state = justDone.get(id), data = workspaceData[state?.projectId], step = data?.tasks.find(item => item.id === id), text = state?.draft.trim();
    if (!step || text === state.note) return;
    begin();
    for (const copy of copiesOf(data, state.entryId)) { copy.detail = state.base + (text ? "：" + text : ""); if (text) copy.note = text; else delete copy.note; }
    step.completionNote = text;
    if (saveWorkspaceData()) { state.note = text; refreshRecords(data); } else if (pendingBefore) window.workspaceManager.rollback(pendingBefore);
    pendingBefore = null;
  }
  function refreshRecords(data) {
    const list = projectRoomContent.querySelector(".d-history-list"), recent = projectRoomContent.querySelector("[data-recent]"), task = data.tasks.find(item => item.id === uiState.focusRecordId);
    if (uiState.surface !== "project" || workspaceData[uiState.projectId] !== data) return;
    if (list && task) list.innerHTML = historyRows(data, task);
    if (recent) recent.innerHTML = recentRecords(data);
  }
  // The file goes to the task the sub-task belongs to, so the sub-task stays a plain one; the record names the version that was there.
  async function attachToDone(id, files) {
    const state = justDone.get(id), data = workspaceData[state?.projectId]; if (!state || !files.length) return;
    clearTimeout(state.timer);
    const had = state.files;
    try {
      await workspaceManager.storeFiles(files, { projectId: state.projectId, kind: "task", id: state.parentId, quiet: true }, added => {
        const refs = added.map(file => { const version = documentModel.current(file); return { fileId: file.id, versionId: version.id, name: version.name, versionLabel: `v${file.versions.indexOf(version) + 1}` }; });
        for (const copy of copiesOf(data, state.entryId)) copy.artifacts = [...(copy.artifacts || []), ...refs.map(ref => ({ ...ref }))];
        state.files = had + refs.length;
      });
      showToast(`已附上${files.length > 1 ? ` ${files.length} 份檔案` : `「${files[0].name}」`}，記在完成的那筆紀錄`);
    } catch (error) { state.files = had; showToast(userMessage(error, { what: "檔案沒有附上", impact: "完成的紀錄沒有變動", next: "請重新選擇檔案再試一次" })); }
    restNote(id);
  }
  document.addEventListener("input", event => {
    const state = event.target.matches(".d-done-text") && justDone.get(event.target.closest("[data-done]").dataset.done);
    if (state) { state.draft = event.target.value; clearTimeout(state.timer); }
  });
  document.addEventListener("change", event => {
    const id = event.target.closest("[data-done]")?.dataset.done; if (!id) return;
    if (event.target.type === "file") attachToDone(id, [...event.target.files]); else saveNote(id);
  });
  document.addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && event.target.matches(".d-done-text")) { event.preventDefault(); event.target.blur(); } });
  for (const type of ["pointerdown", "focusin"]) document.addEventListener(type, event => { const state = justDone.get(event.target.closest?.("[data-done]")?.dataset.done); if (state) clearTimeout(state.timer); });
  // Done typing: it folds soon (not at once, 附檔 beside it may be what is being pressed). Untouched: after the usual while.
  for (const type of ["focusout", "cancel"]) document.addEventListener(type, event => { const id = event.target.closest?.("[data-done]")?.dataset.done, state = justDone.get(id); if (!state) return; if (event.target.matches(".d-done-text")) saveNote(id); if (state.open) restNote(id, state.draft.trim() ? 1500 : noteStays); });
  // Where a row of home stands, so that what is finished can stay there although the task asks for nothing any more.
  function homeSpot(control, projectId, task) {
    const unit = [".d-home-stop", ".d-home-group", ".d-home-entry"].map(name => control.closest(name)).find(Boolean), part = unit?.closest("[data-home-part]");
    if (!part) return null;
    return { projectId, taskId: task.id, part: part.dataset.homePart, reason: unit.closest(".d-home-band")?.dataset.reason || "", index: [...unit.parentElement.children].filter(item => item.matches(".d-home-stop, .d-home-group, .d-home-entry")).indexOf(unit) };
  }
  // The one way a sub-task is ticked or unticked, whichever page it is on.
  function tick(projectId, step, done, control) {
    const data = workspaceData[projectId], focused = control === document.activeElement || control.contains(document.activeElement);
    leavePage(); begin();
    try { toggleLight(data, step, done); } catch (error) { pendingBefore = null; showToast(userMessage(error, { ...unchangedStatus, what: `無法${done ? "完成" : "重新開啟"}「${step.title}」` })); return false; } // blocked by a condition: say so, never a silent no-op
    const entry = toggleLight.last, spot = done && homeSpot(control, projectId, toggleLight.parent), kept = justDone.get(step.id);
    for (const [id, state] of justDone) { clearTimeout(state.timer); if (id !== step.id) state.open = false; }
    if (done) justDone.set(step.id, { projectId, parentId: step.parentId, entryId: entry.id, base: entry.detail, note: "", draft: "", files: 0, open: true }); else justDone.delete(step.id);
    if (spot) homeKept.set(spot.taskId, spot);
    if (!commit()) { if (kept) justDone.set(step.id, kept); else justDone.delete(step.id); if (spot) homeKept.delete(spot.taskId); return false; }
    if (done) restNote(step.id);
    if (focused) (uiState.surface === "project" ? projectRoomContent : listView.hidden ? mobileOverview : listView).querySelector(`input[data-delivery-check="${CSS.escape(step.id)}"]`)?.focus({ preventScroll: true });
    showToast((done ? "已完成「" : "已重新開啟「") + step.title + "」", { label: "復原", run: () => takeBack(projectId, entry.id) });
    return true;
  }
  function takeBack(projectId, entryId) {
    const data = workspaceData[projectId], entry = data?.activity.find(item => item.id === entryId), removed = entry?.undo?.removed || entry?.undo?.file; let task;
    begin();
    try { task = undoDone(data, entryId); } catch (error) { pendingBefore = null; return showToast(userMessage(error, { what: "沒有復原", next: "請開啟任務查看最新狀態" })); }
    if (!commit(entry.completes || entry.reopens ? `已復原，「${task.title}」回到${statusName(task.status)}` : `已復原「${entry.title}」${removed ? "，放回原來的位置" : ""}`)) return;
    for (const [id, state] of justDone) if (state.entryId === entryId) { clearTimeout(state.timer); justDone.delete(id); }
  }
  // The order of home and of the panel: dated rows by date, then what has no date and nobody waiting.
  // In 今日 the late ones lead; then, everywhere, dated rows by date and last what has no date and nobody waiting.
  const lateFirst = (a, b) => (todayReason(b)?.[0] === "overdue") - (todayReason(a)?.[0] === "overdue") || byDay(a, b);
  const byDay = (a, b) => Boolean(a.plain) - Boolean(b.plain) || (a.day || "9999").localeCompare(b.day || "9999");
  // 今日要處理 reads the same rows; only the ones that need attention (late, due soon, waiting on me) are listed.
  // The panel has no button that names the action, so a row labelled by its date also names it: 「逾期 4 天 · 核對」.
  function panelLabel(row) {
    const { text, tone, action } = row.label;
    if (!tone && !action && row.kind === "高優先") return "高優先";
    return [text, action !== text && action].filter(Boolean).join(" · ");
  }
  function attentionTaskItems() {
    const { mine, following } = todayRows();
    return [...mine, ...following].filter(row => row.urgent).map(row => ({ counted: mine.includes(row) && Boolean(todayReason(row)), days: row.days, late: row.overdue, tag: panelLabel(row), tone: row.label.tone, tier: row.label.tier, priority: row.overdue || row.day && row.day <= localISODate() ? 0 : 1, dueAt: row.dueAt, projectId: row.projectId, tab: "board", recordId: row.taskId,
      requestId: row.requestId || undefined, kind: row.requestId ? row.kind : row.overdue ? "逾期" : row.kind || "期限", title: row.attTitle, context: row.attContext, heading: row.heading, note: row.note }));
  }

  // 「今日 N」: what is due today, already late, or handed back for me to check, counted from the same rows as home 「輪到我」.
  // Each row is counted once, in this order: to check (its tag date is when it came back, not a deadline), overdue, due today. Waiting on someone else (我在跟進), future dates,
  // today's appointments, case-level prompts, and work asking me to supply missing items are not part of it.
  // 今日 N = what is in my hands and needs me now. Each row is counted once, for the first reason that fits.
  // A new reason someone can be waiting on me for (an approval, a report handed up) is one more line here.
  const todayReasons = [
    ["toCheck", "核對", row => row.check],
    ["overdue", "逾期", row => row.overdue],
    ["today", "今天到期", row => row.today],
    ["waitingOnMe", "等我處理", row => row.needsMe]
  ];
  const todayReason = row => row.caseLevel ? undefined : todayReasons.find(item => item[2](row));
  function todayCount(projectId = "") {
    const items = [];
    for (const row of todayRows(projectId || "").mine.sort(lateFirst)) {
      const reason = todayReason(row);
      if (reason) items.push({ state: reason[0], label: reason[1], tag: panelLabel(row), tone: row.label.tone, tier: row.label.tier, projectId: row.projectId, taskId: row.taskId, requestId: row.requestId, key: row.key, title: row.attTitle, context: row.attContext, heading: row.heading, note: row.note, days: reason[0] === "overdue" ? Math.max(0, -(row.days ?? 0)) : 0 });
    }
    const count = state => items.filter(item => item.state === state).length;
    return { total: items.length, overdue: count("overdue"), dueToday: count("today"), toCheck: count("toCheck"), waitingOnMe: count("waitingOnMe"), items };
  }
  // What 今日要處理 shows below the counted rows, never part of N: dated within a week (期限、行程、重要日期), and the rest that is worth a look
  // (a case or a key date already late, someone else running late, high priority without a near date). Problems have their own button.
  function beyondToday(projectId = "") {
    const rest = getAttentionItems().filter(item => !item.counted && item.kind !== "問題" && (!projectId || item.projectId === projectId));
    const week = rest.filter(item => !item.late && item.days !== null && item.days >= 0 && item.days <= 7);
    return { week: week.sort((a, b) => a.dueAt - b.dueAt), other: rest.filter(item => !week.includes(item)) };
  }
  // Open problems (問題) of every live case, or of one case.
  function openIssues(projectId = "") {
    return getPortfolioProjects().filter(project => (!projectId || project.id === projectId) && workspaceData[project.id].lifecycle !== "completed")
      .flatMap(project => workspaceData[project.id].issues.filter(issue => issue.status === "open").map(issue => ({ project, issue })));
  }
  const openIssueCount = projectId => openIssues(projectId).length;
  // Not part of 問題 N: problems still open in cases already delivered. The 待解決問題 panel mentions them in one line at the end.
  function deliveredIssues(projectId = "") {
    return getPortfolioProjects().filter(project => (!projectId || project.id === projectId) && workspaceData[project.id].lifecycle === "completed")
      .flatMap(project => workspaceData[project.id].issues.filter(issue => issue.status === "open").map(issue => ({ project, issue })));
  }

  // ---- 拓樸圖 node status. Nothing is judged here: lateness and 今天 are dueInfo's, what waits on me or on someone else are the rows of home
  // (todayRows, worded by rowLabel), problems are openIssues. This only sorts them, most important first, and adds them up for what is folded away.
  const mapKinds = { // kind: [tier, word when counted]; the order is the order of importance
    late: ["urgent", "逾期"], issue: ["urgent", "問題"], today: ["attention", "今天"], check: ["attention", "核對"],
    confirm: ["attention", "確認完成"], supply: ["attention", "補件"], waiting: ["waiting", "等對方"]
  };
  const kindOfAction = { 核對: "check", 確認完成: "confirm", 補件: "supply" };
  const mapStatus = (kind, text, count = 1) => ({ kind, tier: mapKinds[kind][0], text, count });
  function mapStatusReader() {
    const { mine, following, folded } = todayRows(), rowsOf = new Map(), issuesOf = new Map(), own = new Map(), oneThing = new Map(), saidBy = new Map();
    const push = (map, key, value) => (map.get(key) || map.set(key, []).get(key)).push(value);
    for (const row of mine) if (!row.caseLevel && !row.step) push(rowsOf, row.projectId + "/" + row.taskId, { ...row, mine: true });
    // Sub-tasks that share one row of home are one thing in a sum as well, together with their task when the row speaks for that too.
    for (const row of mine) for (const id of row.covers || []) oneThing.set(row.projectId + "/" + id, { task: row.taskId, key: row.whole ? row.taskId : row.covers[0] });
    for (const row of following) push(rowsOf, row.projectId + "/" + row.taskId, row);
    // A row folded into another is as true of its own task as before, but in a sum the two tasks are the one thing they are on home.
    for (const { row, into } of folded) if (!rowsOf.has(row.projectId + "/" + row.taskId)) saidBy.set(row.projectId + "/" + row.taskId, into);
    for (const { row, mine } of folded) push(rowsOf, row.projectId + "/" + row.taskId, { ...row, mine });
    for (const { project, issue } of openIssues()) push(issuesOf, project.id, issue);
    // Everything true of this one task. A plain step has no row of its own: its date speaks for it.
    // The row's label decides, not its date: the day something came back is no deadline (用語表「收件日」不是期限).
    function of(project, task) {
      const key = project.id + "/" + task.id;
      if (own.has(key)) return own.get(key);
      const list = [], rows = rowsOf.get(key) || [], due = dueInfo(task);
      if (workspaceData[project.id].lifecycle !== "completed") {
        const late = [due.overdue && { days: due.days, text: due.short }, ...rows.filter(row => row.label.tone === "is-overdue" && !row.sourceLate).map(row => ({ days: row.days, text: row.label.text }))]
          .filter(Boolean).sort((a, b) => a.days - b.days)[0];
        const problems = (issuesOf.get(project.id) || []).filter(issue => issue.taskId === task.id).length;
        if (late) list.push({ ...mapStatus("late", late.text), days: -late.days });
        if (problems) list.push(mapStatus("issue", "問題 " + problems, problems));
        if (due.state === "today" || rows.some(row => row.mine && row.label.tone === "is-today")) list.push(mapStatus("today", "今天"));
        const asked = new Set(rows.filter(row => row.mine).map(row => kindOfAction[row.label.action]));
        for (const kind of ["check", "confirm", "supply"]) if (asked.has(kind)) list.push(mapStatus(kind, mapKinds[kind][1]));
        const waits = rows.filter(row => !row.mine);
        const people = waits.filter(row => !row.waitsFor).map(row => row.who);
        if (waits.length) list.push(mapStatus("waiting", people.length ? waitText(...people) : waits[0].waitsFor));
      }
      own.set(key, list);
      return list;
    }
    // Added up: each thing once, under its most important status; problems by their own number, so a case adds up to its 問題 N.
    // Asked only about what is below a task (its own row is right there, with its own state), the sub-tasks are counted one by one.
    function total(project, tasks, looseIssues = 0) {
      const counts = new Map(), add = (kind, n) => n && counts.set(kind, (counts.get(kind) || 0) + n);
      const ids = new Set(tasks.map(task => task.id)), order = Object.keys(mapKinds), things = new Map();
      for (const task of tasks) {
        const list = of(project, task);
        add("issue", list.find(item => item.kind === "issue")?.count);
        let one = task.id; for (let next = saidBy.get(project.id + "/" + one); next && ids.has(next); next = saidBy.get(project.id + "/" + one)) one = next;
        const first = list.find(item => item.kind !== "issue" && (one === task.id || item.kind !== "waiting")), shared = oneThing.get(project.id + "/" + task.id);
        const key = shared && ids.has(shared.task) ? shared.key : one, known = things.get(key);
        if (first && (!known || order.indexOf(first.kind) < order.indexOf(known))) things.set(key, first.kind);
      }
      for (const kind of things.values()) add(kind, 1);
      add("issue", looseIssues);
      return Object.keys(mapKinds).filter(kind => counts.has(kind)).map(kind => mapStatus(kind, mapKinds[kind][1] + " " + counts.get(kind), counts.get(kind)));
    }
    const issuesIn = project => issuesOf.get(project.id) || [];
    return { of, total, issuesIn };
  }
  // At most two are named; the rest is one number.
  function mapSummary(list) {
    const rest = list.slice(2).reduce((sum, item) => sum + item.count, 0);
    return [...list.slice(0, 2).map(item => item.text), rest && "另 " + rest].filter(Boolean).join(" · ");
  }
  // What one node says. Folded, it speaks for what is below it as well; unfolded, only for itself.
  function mapNodeStatus(reader, project, task, folded) {
    const data = workspaceData[project.id], own = reader.of(project, task);
    const below = folded ? reader.total(project, liveBelow(data, task.id)) : [];
    const list = below.length ? reader.total(project, [task, ...liveBelow(data, task.id)]) : own;
    return { own, below, tier: list[0]?.tier || "normal", text: below.length ? mapSummary(list) : own[0]?.text || "", summed: below.length > 0 };
  }
  function mapGoalStatus(reader, project) {
    const data = workspaceData[project.id], tasks = liveBelow(data, ""), ids = new Set(tasks.map(task => task.id));
    const list = reader.total(project, tasks, reader.issuesIn(project).filter(issue => !ids.has(issue.taskId)).length);
    const deadline = getProjectSnapshot(project).deadline;
    if (data.lifecycle === "active" && deadline.state === "overdue") list.unshift(mapStatus("late", "案件" + deadline.short));
    return { tier: list[0]?.tier || "normal", text: mapSummary(list), full: list.map(item => item.text).join(" · "), deadline: deadline.state === "overdue" ? "urgent" : deadline.state === "today" ? "attention" : "normal" };
  }
  const liveBelow = (data, id) => liveKids(data, id).flatMap(task => [task, ...liveBelow(data, task.id)]);
  // Text, colour and shape together: ▲ urgent, ● for me to handle, ○ waiting on someone, a small dot when all is well.
  const mapMark = (tier, text) => `<span class="d-map-mark" data-tier="${tier}"><i class="map-glyph" aria-hidden="true"></i><span>${text.includes(" · ") ? text.split(" · ").map((part, index, parts) => `<span>${e(part)}${index < parts.length - 1 ? " ·" : ""}</span>`).join(" ") : e(text)}</span></span>`;

  // The case an extension came from: its id is stored, and the name shown is kept in step when that case is renamed.
  const originName = data => data.origin?.name || getProject(data.origin?.projectId)?.name || "";
  // A line of the list ends at the middle of the title it leads to. How high that is depends on how the words wrap and on what is unfolded under them,
  // so it is measured: at every drawing of the list and whenever its size changes (window, text size, a font that arrives late, the page shown again).
  const homeResize = new ResizeObserver(() => placeJoins());
  function placeJoins() {
    const joins = [...listView.querySelectorAll(".d-home-stop")].map(stop => { const top = stop.getBoundingClientRect(), name = stop.querySelector("strong")?.getBoundingClientRect(); return [stop, top.height && name ? (name.top + name.bottom) / 2 - top.top : 0]; });
    for (const [stop, y] of joins) if (y) stop.style.setProperty("--join", y + "px");
  }
  function joinTitles() {
    homeResize.disconnect(); placeJoins();
    for (const stop of listView.querySelectorAll(".d-home-stop")) homeResize.observe(stop);
  }
  function myWorkHome() {
    if (workspaceUnreadable) return unreadableCard();
    if (!getPortfolioProjects().length) {
      return noCasesPage("建立第一個案件", "輸入案件名稱，即可安排任務與交付日期。");
    }
    const { mine, following, todaysAgenda, contacts } = todayRows(uiState.focusProjectId);
    const { now, later, other, asks } = homeParts(mine);
    following.sort(byDay);
    const count = todayCount(uiState.focusProjectId);
    const reasons = homeReasons.map(([id, name, tier]) => ({ id, name, tier, count: now.filter(row => homeReason(row) === id).length })).filter(item => item.count);
    // The late ones are the headlines, three at most: with more than that nothing would stand out.
    // What was finished here and has no row any more keeps its place until the page is left. It is not counted.
    const kept = [...homeKept.values()].filter(spot => (!uiState.focusProjectId || spot.projectId === uiState.focusProjectId) && !mine.some(row => row.projectId === spot.projectId && row.taskId === spot.taskId)).map(spot => ({ ...spot, html: keptRow(spot) })).filter(spot => spot.html).sort((a, b) => a.index - b.index);
    const keptIn = (part, reason = "") => kept.filter(spot => spot.part === part && spot.reason === reason);
    const withKept = (rows, part, reason) => { const all = [...rows]; for (const spot of keptIn(part, reason)) all.splice(Math.min(spot.index, all.length), 0, spot); return all; };
    const leads = new Set(now.filter(row => homeReason(row) === "late").slice(0, 3));
    const rowHTML = row => leads.has(row) ? row.html.replace('class="d-home-entry', `class="is-lead${row === now[0] ? " is-first" : ""} d-home-entry`).replace(/(<span class="d-home-due[^>]*>)逾期 (\d+) 天/, now.length > 1 ? "$1逾期 <b>$2</b> 天" : "$&") : row.html;
    const list = rows => rows.map(rowHTML).join("");
    // The list is parted by the same reasons the number falls apart into, each part on a line of its own.
    // One thing falls apart into nothing: no lines then, and its row keeps its tag. Red goes as far as the headlines; with twenty late ones it would run down the whole page.
    const parted = now.length + keptIn("today").length + kept.filter(spot => spot.reason).length > 1;
    const today = parted ? homeReasons.map(([id, name, tier]) => ({ id, name, tier, count: reasons.find(item => item.id === id)?.count || 0 })).filter(item => item.count || keptIn("today", item.id).length).map(item => {
      const rows = withKept(now.filter(row => homeReason(row) === item.id), "today", item.id), red = row => item.tier === "urgent" && leads.has(row);
      return `<div class="d-home-band" data-tier="${item.tier}" data-reason="${item.id}"><h3 id="home-${item.id}" tabindex="-1"><span class="state" data-tier="${item.tier}">${item.name}</span> <b>${item.count}</b></h3>${rows.map((row, index) => `<div class="d-home-stop">${index < rows.length - 1 ? trunkLine(rows.slice(index + 1).some(red)) : ""}${branchLine(red(row))}${rowHTML(row)}</div>`).join("")}</div>`;
    }).join("") : list(withKept(now, "today", ""));
    const part = (id, title, rows) => rows.length || keptIn(id).length ? `<div class="d-home-part" data-home-part="${id}"><div class="d-home-tier-line"><p class="d-home-tier">${title}</p><b>${rows.length}</b></div>${list(withKept(rows, id, ""))}</div>` : "";
    const who = [...contacts].slice(0, 2).join("、");
    const jump = (id, label, mark) => '<button class="d-brief-jump" type="button" data-delivery-action="brief-jump" aria-controls="brief-' + id + '">' + e(label) + ic(mark, "sm") + '</button>';
    const toFollow = following.length ? jump("following", "我在跟進 " + following.length + (who ? " · " + who : ""), "down") : "";
    const back = following.length && mine.length ? jump("mine", "返回我的任務", "up") : "";
    const heading = (id, title, n, extra) => `<header class="d-home-heading"><h2 id="brief-${id}" tabindex="-1">${title} <small>${n}</small></h2>${extra}</header>`;
    const agendaHTML = todaysAgenda.length ? `<div class="d-home-agenda"><h2>今日行程</h2>${todaysAgenda.sort((a,b)=>a.time.localeCompare(b.time)).map(row=>row.html).join("")}</div>` : "";
    const fan = reasons.length > 1 ? flowSVG(reasons.map((item, index) => [item, `<path${item.tier === "urgent" ? ' class="is-urgent"' : ""} d="${flowCurve(0, 50, 100, (index + .5) / reasons.length * 100, 50)}"/>`]).sort((a, b) => (a[0].tier === "urgent") - (b[0].tier === "urgent")).map(item => item[1]).join(""), "d-now-fan") : "";
    return `<div class="d-home">
      <div class="d-now${count.total ? "" : " is-zero"}"><button type="button" class="d-now-figure" data-action="open-attention" aria-controls="node-inspector" aria-expanded="${openPanelName() === "今日要處理"}" aria-label="今日 ${count.total} 件：開啟今日要處理"><span class="d-now-name">今日</span> <b class="d-now-number">${count.total}</b></button>${fan}<div class="d-now-reasons">${reasons.map(item => `<button type="button" class="d-now-reason" data-delivery-action="home-reason" data-item="${item.id}"><span class="state" data-tier="${item.tier}">${item.name}</span> <b>${item.count}</b></button>`).join("") || "<p>今天沒有要處理的事。</p>"}</div></div>
      <section class="d-home-mine">${agendaHTML}${heading("mine", "輪到我", count.total, toFollow)}<div data-home-part="today">${today || (later.length || other.length ? "" : emptyLine("目前沒有要處理的事。"))}</div>${part("later", "之後到期", later)}${part("other", "其他任務（沒有期限，也沒有人在等你）", other)}</section>
      <div class="d-home-side">${nextDeliveries(asks, count)}<section class="d-home-following">${heading("following", "我在跟進", following.length, back)}${list(following) || emptyLine("目前沒有要跟進的事。")}</section></div>
    </div>`;
  }
  // Why something is in 今日 N, in the words of its tag. The first of todayReasons that fits, 等我處理 told apart into what it asks for.
  const homeReasons = [["late", "逾期", "urgent"], ["today", "今天", "attention"], ["check", "核對", "attention"], ["confirm", "確認完成", "attention"], ["supply", "補件", "attention"]];
  const homeReason = row => ({ overdue: "late", today: "today", toCheck: "check", waitingOnMe: row.label.action === "確認完成" ? "confirm" : "supply" })[todayReason(row)?.[0]];
  // Every row that is mine is in exactly one of these: counted today, dated but not yet due, the rest, or a word about the case itself.
  function keptRow({ projectId, taskId }) {
    const task = workspaceData[projectId]?.tasks.find(item => item.id === taskId), lines = freshLines(projectId, taskId);
    return lines && `<div class="d-home-group"><div class="d-home-entry"><div class="d-home-row is-split is-kept" data-project="${e(projectId)}" data-work="${e(taskId)}">${openArea(projectId, task)}${tagHTML(["已完成", "", "normal"])}<span class="d-home-text"><strong>${e(task.title)}</strong><small>${e([getProject(projectId)?.name, "子任務都完成了"].filter(Boolean).join(" · "))}</small></span></div></div>${lines}</div>`;
  }
  function homeParts(mine) {
    const rows = [...mine].sort(lateFirst), tasks = rows.filter(row => !row.caseLevel);
    return { now: tasks.filter(todayReason), later: tasks.filter(row => !todayReason(row) && !row.plain && row.day), other: tasks.filter(row => !todayReason(row) && (row.plain || !row.day)), asks: rows.filter(row => row.caseLevel) };
  }
  // 最近的交付: which case is next, how long it has, and how much of 今日 N is in it. The nearest is the largest. A case that itself asks for
  // something (its first task, recording the delivery) is always listed, with that request under it.
  function nextDeliveries(asks, count) {
    const projects = getPortfolioProjects().filter(project => workspaceData[project.id].lifecycle !== "completed" && (!uiState.focusProjectId || uiState.focusProjectId === project.id));
    const dated = projects.filter(project => normalizeDateValue(workspaceData[project.id].deadlineDate)).sort((a, b) => getProjectDeadline(a).dueAt - getProjectDeadline(b).dueAt);
    const near = new Set(dated.slice(0, phoneLayout.matches ? 3 : 4)), askOf = id => asks.find(row => row.projectId === id);
    const shown = [...dated, ...projects.filter(project => !dated.includes(project))].filter(project => near.has(project) || askOf(project.id));
    const mineIn = list => { const ids = new Set(list.map(project => project.id)), items = count.items.filter(item => ids.has(item.projectId)), late = items.filter(item => item.state === "overdue").length;
      return `${items.length ? `<span>輪到我 ${items.length}</span>` : ""}${late ? `<span class="state" data-tier="urgent">逾期 ${late}</span>` : ""}`; };
    if (!shown.length) return "";
    const rest = projects.filter(project => !shown.includes(project));
    return `<div class="d-next" data-home-part="deliveries"><h2>最近的交付</h2>${shown.map(project => { const { short, date, tier } = deliveryOf(project), ask = askOf(project.id);
      return `<div class="d-next-case" data-next-case="${e(project.id)}"><button type="button" class="d-next-row" data-open-project="${e(project.id)}"><span class="d-next-days" data-tier="${tier}">${bigDays(short)}</span><strong>${e(project.name)}</strong><span class="d-next-mine">${date ? `<span>${date}</span>` : ""}${mineIn([project])}</span></button>${ask ? ask.html : ""}</div>`; }).join("")}${rest.length ? `<button type="button" class="d-next-rest" data-delivery-action="all-cases"><span>另 ${rest.length} 個案件</span> <span class="d-next-mine">${mineIn(rest)}</span></button>` : ""}</div>`;
  }
  const redrawHome = () => { if (uiState.surface !== "project" && uiState.view === "mine") renderList(); };
  phoneLayout.addEventListener("change", redrawHome);

  // Typing 「我」 in 「誰做」 means doing it myself, which is the empty case, not an assignment to myself.
  const selfAsEmpty = name => /^(我|我自己|自己)$/.test(name) ? "" : name;
  const whoDoesLabel = "誰做（別人做時填寫，自己做免填）";
  // `cases`: opened from 新增 on a page of no particular case, so the form asks which one. Everything after that is the form a case page opens.
  function workForm(data, task, parentId = "", cases = null) {
    const excluded = new Set(task ? [task.id, ...descendants(data, task.id).map(item => item.id)] : []);
    // Editing an assigned task shows who is doing it; changing the name re-assigns (the same record 「調整指派」 edits).
    const editAssignment = task && assignmentOf(task) && !closedRequest(assignmentOf(task)) ? assignmentOf(task) : null;
    const parentsIn = data => [["", "直接列於案件下"], ...data.tasks.filter(item => !excluded.has(item.id) && (!isCancelled(item) || item.id === task?.parentId)).map(item => [item.id, item.title])];
    const parents = parentsIn(data);
    form(task ? "編輯任務" : parentId ? "新增子任務" : "新增任務", parentId ? "所屬任務：" + e(data.tasks.find(work => work.id === parentId)?.title || "") : "期限可稍後設定。",
      (cases ? select("案件", "caseId", cases.map(project => [project.id, project.name]), cases.find(project => workspaceData[project.id] === data)?.id) : "") +
      field("任務名稱", "title", task?.title, "text", true) +
      field("任務期限（選填）", "due", normalizeDateValue(task?.due), "date") +
      (task ? "" : '<details class="d-work-options"><summary>加入清單</summary><div>' + lists.fields() + '</div></details>') +
      `<details class="d-work-options" ${task ? "open" : ""}><summary>誰做與完成標準</summary><div>` +
      (task ? (editAssignment ? field("負責人（要換人時改這裡）", "assignee", editAssignment.person) : "") + field("聯絡窗口（選填，只是聯絡的人，不是負責人）", "owner", task.owner) : field(whoDoesLabel, "owner", "")) +
      field("完成標準", "criteria", task?.criteria, "textarea") +
      select("任務歸屬", "parentId", parents, task?.parentId || parentId) + field("目前進度", "detail", task?.detail, "textarea") +
      field("任務期限的時間（選填）", "dueTime", task?.dueTime, "time") +
      `<label class="d-check"><input type="checkbox" name="required" ${task?.required !== false ? "checked" : ""}>交付前必須完成這項任務</label></div></details>`, "儲存任務", values => {
        if (cases) { formCase = textValue(values, "caseId"); data = workspaceData[formCase]; if (data?.lifecycle !== "active") throw new Error(caseGoneMessage); }
        const title = requiredValue(values, "title", "請填任務名稱");
        const nextParent = textValue(values, "parentId");
        if (excluded.has(nextParent) || nextParent && !data.tasks.some(item => item.id === nextParent)) throw new Error("請選擇有效的上層任務，不能選自己或自己的子任務");
        if (task && nextParent && values.has("required") && hasPath(data, task.id, nextParent)) throw new Error("這兩項任務會互相等待，請選其他所屬任務");
        // New work: the field is 「誰做」 and becomes an assignment; editing keeps 聯絡窗口 (a contact, not the person doing it) and, for an assigned task, 負責人.
        const assignee = task ? "" : selfAsEmpty(textValue(values, "owner"));
        const updated = { title, parentId: nextParent, criteria: textValue(values, "criteria"), detail: textValue(values, "detail"), owner: task ? textValue(values, "owner") : "", due: textValue(values, "due"), dueTime: textValue(values, "due") ? textValue(values, "dueTime") : "", required: values.has("required") };
        // Use a local: assigning the shared `task` would make a retry after a failed save edit an orphan.
        let saved = task;
        const nextAssignee = editAssignment ? textValue(values, "assignee") : "";
        if (editAssignment && !nextAssignee) throw new Error("要改成自己做，請在任務頁按「撤回指派」");
        const previousParentId = task?.parentId || "", moved = task && dueChange("期限", dueText(task.due, task.dueTime), dueText(updated.due, updated.dueTime));
        const onlyDue = moved && ["title", "parentId", "criteria", "detail", "owner", "required"].every(key => (task[key] ?? "") === updated[key]);
        if (saved) Object.assign(saved, updated);
        else { saved = { id: uid("work"), status: "queue", priority: "normal", ...updated }; data.tasks.push(saved); }
        if (values.has("itemNames")) lists.create(saved,values);
        const parentWork = saved.parentId && data.tasks.find(work => work.id === saved.parentId);
        if (assignee) createAssignment(data, saved, assignee, { returnTo: assignmentOf(parentWork)?.person, due: saved.due });
        normalize(data);
        const previousAssignee = editAssignment && nextAssignee !== editAssignment.person ? editAssignment.person : "";
        if (previousAssignee) editAssignment.person = nextAssignee;
        if (task) {
          const name = id => data.tasks.find(work => work.id === id)?.title || "";
          // A re-parenting says where it came from and where it went; otherwise the log line could not tell the two apart.
          const place = previousParentId !== saved.parentId ? `${title}（所屬由「${name(previousParentId) || "案件最上層"}」改為「${name(saved.parentId) || "案件最上層"}」）` : title;
          record(data, saved, onlyDue ? "調整任務期限" : "編輯任務", onlyDue ? moved.text : [place, moved?.text].filter(Boolean).join(" · "), moved?.more);
        }
        if (previousAssignee) { const passed = changed("", previousAssignee, nextAssignee); record(data, saved, "改派任務", passed.text, passed.more); }
        if (task) savedToast = `已更新任務「${title}」${previousAssignee ? `，負責人改為${nextAssignee}` : ""}。`;
        else {
          record(data, saved, "新增任務：" + title, assignee ? "指派給 " + assignee : "");
          savedToast = `已新增任務「${title}」${parentWork ? `，在「${parentWork.title}」底下` : ""}${assignee ? `，已指派給${assignee}` : ""}。`;
        }
      });
    if (task) requireFormChange();
    if (cases) {
      const picked = dialog.querySelector('[name="caseId"]'), parent = dialog.querySelector('[name="parentId"]');
      picked.addEventListener("change", () => { parent.innerHTML = parentsIn(workspaceData[picked.value]).map(([id, text]) => `<option value="${e(id)}">${e(text)}</option>`).join(""); });
      if (!matchMedia("(pointer: coarse)").matches) dialog.querySelector('[name="title"]').focus({ preventScroll: true });
    }
  }
  // ---- 新增: one button on every page (the phone's is in its toolbar). What it offers, 新增任務 first; inside a case also what only a case can hold.
// i18n:start
  function addMenuItems() {
    const project = uiState.surface === "project" && workspaceData[uiState.projectId]?.lifecycle === "active" ? getProject(uiState.projectId) : null;
    const work = uiState.projectTab === "board" ? uiState.focusRecordId || "" : "", live = getPortfolioProjects().some(item => workspaceData[item.id].lifecycle === "active");
    const newCase = { label: t("add.case"), attrs: 'data-workspace-action="new-project"' };
    return project ? [{ label: t("add.task"), hint: t("add.thisCase"), attrs: 'data-m-action="work"' }, { label: t("add.note"), hint: t(work ? "add.thisTask" : "add.thisCase"), attrs: 'data-m-action="progress"' },
      { label: t("add.event"), attrs: `data-delivery-action="appointment" data-work="${e(work)}"` }, { label: t("add.issue"), attrs: 'data-m-action="issue"' }, { ...newCase, last: true }]
      : [live && { label: t("add.task"), attrs: 'data-delivery-action="create-anywhere"' }, newCase, live && { label: t("add.note"), hint: t("add.pickCase"), attrs: 'data-action="new-event"' }].filter(Boolean);
  }
// i18n:end
  // The top bar's own two menus, 新增 and 個人工作台.
  function openBarMenu(trigger, name, items, fromLeft = false) {
    const again = rowMenu?.trigger === trigger;
    closeRowMenu(again); if (again) return;
    rowMenu = { trigger, id: "", host: rowPop, fromLeft };
    trigger.setAttribute("aria-expanded", "true"); trigger.setAttribute("aria-controls", "d-row-menu");
    rowPop.innerHTML = `<div id="d-row-menu" role="menu" aria-label="${name}">${items.map(item => `${item.last ? '<div role="separator"></div>' : ""}<${item.href ? `a href="${item.href}" target="${item.target}" rel="noopener"` : 'button type="button"'} role="menuitem" tabindex="-1" class="d-row-item" ${item.attrs || ""}><span>${item.label}</span>${item.hint ? `<small>${item.hint}</small>` : ""}${item.icon ? ic(item.icon) : ""}</${item.href ? "a" : "button"}>`).join("")}</div>`;
    rowPop.classList.toggle("is-shell", shell.desk); rowPop.hidden = false; placeRowMenu();
    rowPop.querySelector('[role="menuitem"]').focus({ preventScroll: true });
  }
// i18n:start
  document.addEventListener("click", event => { const opener = event.target.closest('[data-action="add-menu"]'); if (opener) openBarMenu(opener, t("nav.add"), addMenuItems()); });
  document.addEventListener("click", event => { const opener = event.target.closest('[data-action="brand-menu"]'); if (opener) openBarMenu(opener, t("app.name"), [
    { label: t("head.manage"), attrs: 'data-workspace-action="manager"' }, { href: "./glossary.html", target: "_blank", label: t("nav.glossary"), icon: "out" }], true); });
// i18n:end
  function ensurePhase(data, task, phase) {
    const unmet = blockers(data, task, phase);
    if (unmet.length) throw new Error(`${phaseNames[phase]}前仍需完成：${unmet.map(item => data.tasks.find(work => work.id === item.workId)?.title).join("、")}。要放行請先完成它，或到這項任務的「前置條件」移除條件`);
  }
  // The checks a status change must pass. Kept apart so a gesture can explain a refusal before any form opens.
  // handoffOk: an active hand-off is settled by its own receipt form, so the open-request check is left to that form.
  function assertTransition(data, task, nextStatus, handoffOk = false) {
    if (task.status === "queue" && ["doing", "review", "done"].includes(nextStatus)) ensurePhase(data, task, "start");
    if (nextStatus === "review" || nextStatus === "done") {
      ensurePhase(data, task, "submit");
      if (nextStatus === "done") ensurePhase(data, task, "deliver");
      const requiredChildren = progress(data, null, task).pending; // every level below, cancelled and optional ones left out
      if (requiredChildren.length) throw new Error(`必要子任務尚未完成：${requiredChildren.map(item => item.title).join("、")}。要放行請先完成，或把它改為非必要、取消這項`);
    }
    if (nextStatus === "done" && task.requests.some(req=>req.items && lists.stats(data,req)<req.items.length)) throw Error("清單仍有未備妥的項目，請先核對");
    if (nextStatus === "done" && !handoffOk && assignmentOf(task) && task.requests.some(r => requestOutstanding(data,r))) throw Error("仍有未完成的交件，請先核對或結束該項要求");
  }
  // `grounds`: what a completion rests on besides the words of `result`: proof (something was written or attached), artifacts, undo (what else has to go back).
  function transition(data, task, nextStatus, result = "", quiet = false, grounds = {}) {
    assertTransition(data, task, nextStatus);
    const previous = task.status, before = keep(task);
    if (previous === nextStatus) return;
    if (nextStatus === "done" && needsProof(task) && !grounds.proof) throw new Error(proofMessage);
    task.status = nextStatus;
    if (nextStatus === "done") { task.completedAt = now(); task.completionNote = result; }
    else if (previous === "done") { task.previousCompletionNote = task.completionNote; task.completionNote = ""; task.completedAt = ""; }
    if (!quiet) { const move = changed("", statusName(previous), statusName(nextStatus)); record(data, task, move.text, result, { ...move.more, ...(nextStatus !== "done" ? { before } : { completes: task.id, completedAt: task.completedAt, before, ...(task.criteria && { criteria: task.criteria }), ...(grounds.artifacts?.length && { artifacts: grounds.artifacts }), ...(grounds.undo && { undo: grounds.undo }) }) }); }
  }
  const proofMessage = "這項任務完成時必須附依據，請寫下說明或附上文件";
  // ---- 復原 of a completion. The record is not taken away: it is marked 已復原, with who did it, when and from where. So there is still one record for one
  // action, and the slip stays findable. A record keeps what it changed (`before`, `undo`), so this works after a reload as well.
  const doneFields = ["status", "completedAt", "completionNote", "previousCompletionNote"];
  const keep = task => Object.fromEntries(doneFields.filter(key => task[key] !== undefined).map(key => [key, task[key]]));
  const putBack = (task, before) => { for (const key of doneFields) if (key in before) task[key] = before[key]; else delete task[key]; };
  // Does the task still stand as this record left it? Finished again since, or opened by hand: then this record has nothing to take back.
  function stands(data, entry) {
    const task = entry.completes && data.tasks.find(item => item.id === entry.completes);
    return Boolean(task && entry.undo && !entry.undone && task.status === "done" && task.completedAt === entry.completedAt);
  }
  function undoDone(data, entryId) {
    const entry = copiesOf(data, entryId)[0], id = entry?.completes || entry?.reopens, own = id || entry?.taskId, task = data.tasks.find(item => item.id === own);
    const latest = data.activity.find(item => id && (item.completes === id || item.reopens === id) && !item.undone);
    if (!entry || entry.undone || (entry.reopens ? !task || !taskOpen(task) : !undoable(data, entryId)) || id && latest?.id !== entry.id) throw new Error("之後已有新的變更，這一筆不能再復原");
    const mark = which => markUndone(data, which);
    if (entry.undo?.removed) {
      const { step, index } = entry.undo.removed;
      data.tasks.splice(Math.min(index, data.tasks.length), 0, structuredClone(step)); mark(entryId); return step;
    }
    if (entry.undo?.file) {
      const { file, index } = entry.undo.file, back = structuredClone(file);
      back.workIds = (back.workIds || []).filter(work => data.tasks.some(item => item.id === work)); back.issueIds = (back.issueIds || []).filter(issue => data.issues.some(item => item.id === issue));
      data.files.splice(Math.min(index, data.files.length), 0, back); documentModel.hydrate({ case: data }); documentModel.event(documentModel.find(back.documentId), "linked", { projectId: projectOf(data), note: "復原加入案件" }); mark(entryId); return null;
    }
    // Only what was finished on the strength of this: a parent that was closed before, with this still open under it, stays closed.
    if (entry.completes) reopenAbove(data, data.tasks.find(item => item.id === task.parentId), entryId, entry.completedAt);
    else if (entry.reopens) for (const other of data.activity.filter(item => item.because === entryId && !item.undone)) {
      const up = data.tasks.find(item => item.id === other.reopens);
      if (up?.status === "doing") { putBack(up, other.before); mark(other.id); }
    }
    if (id || entry.before.status !== task.status) putBack(task, entry.before);
    if (entry.undo?.request) requestBack(task, entry.undo.request);
    if (entry.undo?.output) { if (entry.undo.output.before) task.listOutput = structuredClone(entry.undo.output.before); else delete task.listOutput; }
    const round = entry.undo?.round && task.reviewRounds.find(item => item.id === entry.undo.round.id), visit = entry.undo?.visit && data.appointments.find(item => item.id === entry.undo.visit);
    if (round) { for (const key of Object.keys(round)) delete round[key]; Object.assign(round, structuredClone(entry.undo.round)); }
    if (visit?.status === "held") visit.status = "scheduled";
    mark(entryId);
    return task;
  }
  const undoneNow = () => ({ actor: appSettings.me(), at: now(), via: place() });
  // The payload has done its work once the record is marked: only the record itself is kept.
  function markUndone(data, id) { for (const copy of copiesOf(data, id)) { copy.undone = undoneNow(); delete copy.undo; } }
  // ---- 復原 of a check, a receipt, something sent, a reply, a withdrawn assignment. `track` is taken before the change and asked after it: what it was, and what
  // it is now. It can be taken back only while it still is as this record left it; whatever was built on it since comes first.
  const flat = value => JSON.stringify(value, (key, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item) ?? "";
  const without = (item, ...keys) => structuredClone(Object.fromEntries(Object.entries(item).filter(([key, value]) => value !== undefined && !keys.includes(key))));
  const requestPart = request => without(request, "rounds", "items", "unfiled"), rowPart = row => without(row, "history");
  // A round is written once and then only answered.
  const repliedTimes = round => [round.repliedAt, ...(round.items || []).map(row => row.response?.at)].filter(Boolean);
  const roundPart = round => [round.state, round.receivedDate || "", ...repliedTimes(round)].join("|");
  function track(data, task, request) {
    const before = keep(task), was = structuredClone(request), reviews = structuredClone(task.reviewRounds || []), find = (list, id) => list?.find(item => item.id === id);
    return () => {
      const round = request.rounds.find(item => flat(item) !== flat(find(was.rounds, item.id))), review = reviews.find(item => flat(item) !== flat(find(task.reviewRounds, item.id)));
      const rows = (request.items || []).filter(item => find(was.items, item.id) && flat(rowPart(item)) !== flat(rowPart(find(was.items, item.id))));
      return { before, undo: { status: task.status, ...(review && { round: review }), request: { id: request.id, before: requestPart(was), after: requestPart(request), count: request.rounds.length,
        ...(round && { round: { id: round.id, before: find(was.rounds, round.id) || null, after: roundPart(round) } }),
        ...(rows.length && { rows: rows.map(item => { const old = find(was.items, item.id); return { id: item.id, before: rowPart(old), after: rowPart(item), log: (item.history || []).slice(old.history?.length || 0).map(line => line.id) }; }) }) } } };
    };
  }
  // The result a task handed back, already looked at by a list elsewhere.
  const reliedOn = (data, outputId) => data.tasks.some(task => (task.requests || []).some(request => (request.items || []).some(item => item.seenOutput === outputId)));
  // Sent on to someone in a list: then the check it went out on is not taken back either.
  const sentOn = (data, outputId) => data.tasks.some(task => (task.requests || []).some(request => request.items && request.rounds.some(round => round.items?.some(item => item.outputId === outputId))));
  function requestStands(data, task, undo) {
    const request = task.requests.find(item => item.id === undo.id), round = undo.round && request?.rounds.find(item => item.id === undo.round.id);
    return Boolean(request && flat(requestPart(request)) === flat(undo.after) && request.rounds.length === undo.count && (!undo.round || round && roundPart(round) === undo.round.after)
      && (undo.rows || []).every(row => { const item = request.items?.find(other => other.id === row.id); return item && flat(rowPart(item)) === flat(row.after); })
      && (!request.assignment || assignmentOf(task) === request) && !(round?.receivedDate && !undo.round.before?.receivedDate && reliedOn(data, round.id)) && !(request.assignment && round && sentOn(data, round.id)));
  }
  function requestBack(task, undo) {
    const request = task.requests.find(item => item.id === undo.id), restore = (item, saved, ...kept) => { for (const key of Object.keys(item)) if (!kept.includes(key)) delete item[key]; Object.assign(item, structuredClone(saved)); };
    restore(request, undo.before, "rounds", "items", "unfiled");
    if (undo.round) {
      const { id, before } = undo.round, round = request.rounds.find(item => item.id === id), old = before ? repliedTimes(before) : [], fresh = repliedTimes(round).filter(at => !old.includes(at));
      documentModel.markUndone(id, event => !before || fresh.includes(event.recordedAt) || event.type === "received" && !before.receivedDate, undoneNow()); // 文件履歷 says the same
      if (before) restore(round, before); else request.rounds.splice(request.rounds.indexOf(round), 1);
    }
    for (const row of undo.rows || []) {
      const item = request.items.find(other => other.id === row.id); restore(item, row.before, "history");
      for (const line of item.history || []) if (row.log.includes(line.id)) line.undone = undoneNow();
    }
  }
  // Can this record still be taken back? Asked wherever 復原 is offered, and again when it is pressed.
  function undoable(data, entryId) {
    const at = data.activity.findIndex(item => item.id === entryId), entry = data.activity[at], undo = entry?.undo;
    if (!undo || entry.undone) return false;
    if (undo.file) return Boolean(documentModel.find(undo.file.file.documentId)) && !data.files.some(file => file.id === undo.file.file.id || file.documentId === undo.file.file.documentId);
    const later = data.activity.slice(0, at).filter(item => !item.undone);
    if (undo.removed) {
      const step = undo.removed.step;
      let up = data.tasks.find(item => item.id === step.parentId);
      if (!up || data.tasks.some(item => item.id === step.id)) return false;
      // Not back under something cancelled, nor an open one under something that was finished without it.
      for (let guard = 0; up && guard < 64; up = data.tasks.find(item => item.id === up.parentId), guard++) if (isCancelled(up) || up.status === "done" && taskOpen(step) && String(up.completedAt || "") >= entry.at) return false;
      return true;
    }
    const task = data.tasks.find(item => item.id === (entry.completes || entry.taskId));
    if (!task || isCancelled(task)) return false;
    if (entry.completes) { if (!stands(data, entry)) return false; }
    else {
      if (task.status !== undo.status) return false;
      if (entry.before.status !== undo.status && (later.some(item => item.before && (item.completes || item.reopens || item.taskId) === task.id) || entry.before.status === "done" && progress(data, null, task).pending.length)) return false;
    }
    if (undo.output && (task.listOutput?.id !== undo.output.after || reliedOn(data, undo.output.after))) return false;
    if (!undo.request) return true;
    if (flat(undo.request.before) !== flat(undo.request.after) && later.some(item => item.undo?.request?.id === undo.request.id)) return false;
    return requestStands(data, task, undo.request);
  }
  // Re-opening something takes every finished task above it back to open: a parent's state follows what is under it.
  function reopenAbove(data, parent, because, since = "") {
    for (let up = parent; up && up.status === "done" && String(up.completedAt || "") >= since; up = data.tasks.find(item => item.id === up.parentId)) {
      const before = keep(up);
      up.previousCompletionNote = up.completionNote; up.completionNote = ""; up.completedAt = ""; up.status = "doing";
      const move = changed("", statusName("done"), statusName("doing")); record(data, up, move.text, "底下的子任務重新開啟", { ...move.more, reopens: up.id, because, before });
    }
  }
  // ---- Cancel / restore / remove. A plain sub-task is removed (nothing hangs on it). Anything else is cancelled:
  // it stays, with its history and attachments, but no longer counts and never blocks its parent.
  function cancelImpact(data, task) {
    const below = descendants(data, task.id).filter(item => taskOpen(item));
    const ids = new Set([task.id, ...below.map(item => item.id)]);
    const all = [task, ...below];
    const appointments = data.appointments.filter(item => ids.has(item.taskId) && item.status === "scheduled");
    const files = data.files.filter(file => (file.workIds || []).some(id => ids.has(id)));
    const requests = all.flatMap(item => (item.requests || []).filter(request => !["accepted", "cancelled"].includes(request.state)));
    const issues = data.issues.filter(issue => issue.status === "open" && ids.has(issue.taskId));
    return { tasks: below, appointments, files, requests, issues };
  }
  function cancelWork(data, task, reason = "") {
    if (isCancelled(task) || task.status === "done") throw new Error("這項任務已經完成或已取消");
    const impact = cancelImpact(data, task), at = now();
    for (const item of [task, ...impact.tasks]) {
      Object.assign(item, { cancelledFrom: item.status, status: "cancelled", cancelledAt: at, cancelledWith: task.id, cancelReason: item === task ? reason : "" });
      for (const request of item.requests || []) {
        if (["accepted", "cancelled"].includes(request.state)) continue;
        Object.assign(request, { cancelledFrom: request.state, cancelledWith: task.id, state: "cancelled" });
        for (const round of request.rounds || []) if (round.state === "waiting" || round.state === "checking") Object.assign(round, { cancelledFrom: round.state, cancelledWith: task.id, state: "cancelled" });
      }
    }
    for (const item of impact.appointments) Object.assign(item, { cancelledFrom: item.status, cancelledWith: task.id, status: "cancelled" });
    record(data, task, "取消任務", [reason, impact.tasks.length && `連動取消 ${impact.tasks.length} 項子任務`, impact.appointments.length && `${impact.appointments.length} 筆行程標為取消`].filter(Boolean).join("；"));
    return impact;
  }
  function restoreWork(data, task) {
    if (!isCancelled(task)) throw new Error("這項任務沒有被取消");
    const parent = data.tasks.find(item => item.id === task.parentId);
    if (isCancelled(parent)) throw new Error(`上層任務「${parent.title}」也已取消，請先恢復上層任務`);
    const root = task.cancelledWith || task.id;
    const group = [task, ...descendants(data, task.id).filter(item => isCancelled(item) && item.cancelledWith === root)];
    for (const item of group) {
      item.status = item.cancelledFrom && item.cancelledFrom !== "cancelled" ? item.cancelledFrom : "queue";
      for (const key of ["cancelledFrom", "cancelledAt", "cancelledWith", "cancelReason"]) delete item[key];
      for (const request of item.requests || []) {
        if (request.cancelledWith !== root || request.state !== "cancelled") continue;
        request.state = request.cancelledFrom; delete request.cancelledFrom; delete request.cancelledWith;
        for (const round of request.rounds || []) if (round.cancelledWith === root) { round.state = round.cancelledFrom; delete round.cancelledFrom; delete round.cancelledWith; }
      }
    }
    for (const item of data.appointments) if (item.cancelledWith === root && item.status === "cancelled") { item.status = item.cancelledFrom || "scheduled"; delete item.cancelledFrom; delete item.cancelledWith; }
    record(data, task, "恢復任務", group.length > 1 ? `連同 ${group.length - 1} 項子任務一起恢復` : "");
    return group;
  }
  // Remove a plain sub-task. It is kept in the record itself, so it can be put back where it was from there, also after a reload.
  function removeLightStep(data, parent, step) {
    if (!isRemovable(data, step)) throw new Error("這項子任務已有內容，請改用「取消這項」");
    const index = data.tasks.indexOf(step);
    data.tasks.splice(index, 1);
    return record(data, parent, "移除子任務", step.title, { undo: { removed: { step: structuredClone(step), index } } });
  }
  // Put a restored-to-before-the-merge case through the merge, by the person's choice.
  function mergeHeldProject(id) {
    const held = heldProjects().filter(item => item !== id);
    if (held.length) localStorage.setItem(subtaskHoldKey, JSON.stringify(held)); else localStorage.removeItem(subtaskHoldKey);
    return migrateChecklists(workspaceData[id]);
  }
  // Tick or untick a plain sub-task: the shared status change, logged as one entry on the parent as before.
  function toggleLight(data, step, done) {
    const parent = data.tasks.find(item => item.id === step.parentId);
    const before = keep(step);
    transition(data, step, done ? "done" : "queue", "", true);
    const entry = record(data, parent, done ? "完成子任務" : "重新開啟子任務", step.title, done ? { completes: step.id, completedAt: step.completedAt, before, undo: {} } : { reopens: step.id, before });
    if (!done) reopenAbove(data, parent, entry?.id);
    toggleLight.last = entry; toggleLight.parent = parent;
    return parent;
  }
  function confirmationForm(data, task, mode, returnStatus = "doing") {
    // One rule everywhere (drag, selector, buttons, home): a hand-over or completion that cannot succeed says why first,
    // instead of opening a form that is certain to be refused.
    if (mode === "review" || mode === "complete") {
      try { assertTransition(data, task, mode === "complete" ? "done" : "review", true); }
      catch (error) { return showToast(userMessage(error, { ...unchangedStatus, what: `無法${mode === "complete" ? "完成" : "送交確認"}「${task.title}」` })); }
    }
    const assignment = assignmentOf(task);
    if (assignment && !closedRequest(assignment)) {
      if (reviewable(assignment)) return checkAssignment(data, task, assignment, assignment.rounds.at(-1).id, mode === "return" ? "revise" : "accepted");
      if (mode === "review" || mode === "complete") return receiveAssignment(data, task, assignment, mode === "complete");
    }
    if (mode === "review") {
      const previous = task.reviewRounds.at(-1);
      form("送交確認", "交回整項任務時使用。個別文件請在「跟人往來」的清單記錄送出。" + (descendants(data, task.id).some(item => taskOpen(item)) ? `必要子任務都已完成；另有 ${descendants(data, task.id).filter(item => taskOpen(item)).length} 個非必要子任務未完成，不影響送交。` : ""),
        field("確認人", "person", previous?.person || "", "text", true) + field("確認事項", "request", previous?.request || task.criteria, "textarea", true) + field("預計回覆日期", "expectedDate", "", "date"), "送出確認", values => {
          const person = requiredValue(values, "person", "請填寫確認對象");
          const request = requiredValue(values, "request", "請填寫確認範圍");
          transition(data, task, "review", `交由 ${person} 確認：${request}`);
          task.reviewRounds.push({ id: uid("review"), person, request, expectedDate: textValue(values, "expectedDate"), state: "waiting", sentAt: now() });
          task.review = { person, request, expectedDate: textValue(values, "expectedDate"), sentAt: now() };
        });
    } else {
      const s = summary(data, task);
      const unfinishedRequests = s.works.flatMap(item => item.requests).filter(item => requestOutstanding(data,item)).length;
      // What is still open below can only be optional here (required ones were refused before this form opened).
      const optionalSteps = descendants(data, task.id).filter(item => taskOpen(item)).length;
            const waitingReview = mode === "complete" ? task.reviewRounds.findLast(item => item.state === "waiting") : null;
      const waitingWho = waitingReview ? (waitingReview.person || "對方") : "";
      const parts = [s.issues.length && `${s.issues.length} 個問題`, unfinishedRequests && `${unfinishedRequests} 項未結協作`, waitingReview && `還在${waitText(waitingReview.person)}確認`].filter(Boolean);
      const reminder = parts.length ? `仍有 ${parts.join("、")}。請先收尾；若不影響本次交付，請在下方說明原因。` : "";
      // Optional sub-tasks never hold a completion back: said once, with the way to take them out of the way, and no reason demanded.
      const optionalNote = optionalSteps ? `另有 ${optionalSteps} 個非必要子任務未完成，不影響完成；完成後它們仍保留。` : "";
      const visit = workAppointment(data, task);
      const proof = mode === "complete" && needsProof(task);
      const offerVisit = mode === "complete" && visit?.status === "scheduled" && visit.date <= localISODate();
      form(mode === "return" ? returnStatus === "queue" ? "撤回確認，移回未開始" : "記錄修改要求" : "確認任務完成", mode === "return" ? `保留本輪回覆，任務回到${statusName(returnStatus)}。之後可再送出新一輪確認。` : (task.criteria ? `依完成標準核對：${e(task.criteria)}。${reminder}${optionalNote}` : `這項任務還沒設定完成標準，將依實際交回的內容確認。${reminder}${optionalNote}`),
        (offerVisit ? '<label class="d-check"><input type="checkbox" name="held"><span>同時記錄「' + e(visit.title) + '」已舉行（' + dateLabel(visit.date) + '）</span></label>' : "") +
        (waitingReview ? select("確認結果", "reviewOutcome", [["confirmed", waitingWho + "已確認，完成任務"], ["skip", "不等" + waitingWho + "回覆，直接結案"]], "confirmed") : "") +
        field(mode === "return" ? "修改要求或撤回原因" : reminder ? "結案原因" : proof ? "完成依據（必填：寫說明，或在下方附文件）" : "完成說明（選填）", "result", "", "textarea", mode === "return" || Boolean(reminder)) + (proof ? artifactFields(data, task) : ""), mode === "return" ? `回到${statusName(returnStatus)}` : "確認完成", values => proof ? withArtifacts(data, task, values, artifacts => settle(values, artifacts)) : settle(values));
      function settle(values, artifacts = []) {
          if (proof && !textValue(values, "result") && !artifacts.length) throw new Error(proofMessage);
          const result = textValue(values, "result") || (mode === "complete" && !reminder ? "已核對合格" : requiredValue(values, "result", "請留下原因"));
          const round = task.reviewRounds.findLast(item => item.state === "waiting"), held = offerVisit && values.has("held");
          transition(data, task, mode === "return" ? returnStatus : "done", result, false, { proof, artifacts, undo: { ...(round && { round: structuredClone(round) }), ...(held && { visit: visit.id }) } });
          if (held) {
            visit.status = "held";
            record(data, task, "已舉行行程：" + visit.title, visit.date);
          }
          if (round && mode === "complete" && textValue(values, "reviewOutcome") === "skip") Object.assign(round, { state: "closed", closeReason: result, closedAt: now() }); // my decision, not their reply
          else if (round) Object.assign(round, { state: mode === "return" ? "revise" : "accepted", reply: result, repliedAt: now() });
      }
    }
  }
  moveTask = function(taskId, nextStatus) {
    const data = workspaceData[uiState.projectId], task = data?.tasks.find(item => item.id === taskId);
    if (!task || !boardColumns.some(item => item.id === nextStatus) || task.status === nextStatus) return;
    if (frozenCase(data)) { renderProjectRoom(); return showToast(frozenMessage); }
    if (isCancelled(task)) { renderProjectRoom(); return showToast(cancelledMessage); }
    if (nextStatus === "review" || nextStatus === "done") {
      renderProjectRoom();
      // Same for the drag and the selector: the reason comes first, before any form. An active hand-off keeps its own
      // receipt form (one step) once the sub-tasks and conditions allow it.
      try { assertTransition(data, task, nextStatus, true); } catch (error) { return showToast(userMessage(error, { ...unchangedStatus, what: `無法移到「${statusName(nextStatus)}」` })); }
      return confirmationForm(data, task, nextStatus === "done" ? "complete" : "review");
    }
    if (task.status === "review") { renderProjectRoom(); return confirmationForm(data, task, "return", nextStatus); }
    if (nextStatus === "queue" && gestureMove) { renderProjectRoom(); return withdrawForm(data, task); }
    begin();
    try { transition(data, task, nextStatus); commit(`已移到「${statusName(nextStatus)}」`); }
    catch (error) { renderProjectRoom(); showToast(userMessage(error, { ...unchangedStatus, what: `無法移到「${statusName(nextStatus)}」` })); }
  };
  let gestureMove = false;
  function withdrawForm(data, task) {
    form("移回未開始", `「${e(task.title)}」會回到「未開始」，已記錄的進度與資料都保留。`, field("原因（選填）", "result", "", "textarea"), "移回未開始", values => transition(data, task, "queue", textValue(values, "result")));
  }
  // Dragging only opens the matching form; nothing is written until that form is saved.
  window.boardGestureMove = (taskId, nextStatus) => { gestureMove = true; try { moveTask(taskId, nextStatus); } finally { gestureMove = false; } };
  (() => {
    const HOLD = 380; let touch = null;
    const clear = () => {
      if (touch) { clearTimeout(touch.timer); touch.card.classList.remove("is-dragging"); }
      document.querySelectorAll(".kanban-column.is-over").forEach(column => column.classList.remove("is-over"));
      touch = null;
    };
    const columnAt = point => document.elementFromPoint(point.clientX, point.clientY)?.closest("[data-drop-status]");
    document.addEventListener("touchstart", event => {
      clear();
      const card = event.touches.length === 1 && event.target.closest?.(".d-board-card[data-task-id]");
      if (!card || event.target.closest("select, input, textarea")) return;
      const point = event.touches[0];
      touch = { card, id: card.dataset.taskId, x: point.clientX, y: point.clientY, active: false };
      touch.timer = setTimeout(() => { if (touch) { touch.active = true; card.classList.add("is-dragging"); } }, HOLD);
    }, { passive: true });
    document.addEventListener("touchmove", event => {
      if (!touch) return;
      const point = event.touches[0];
      if (!touch.active) { if (Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 10) clear(); return; } // an early move is a scroll
      event.preventDefault();
      document.querySelectorAll(".kanban-column.is-over").forEach(column => column.classList.remove("is-over"));
      columnAt(point)?.classList.add("is-over");
      if (point.clientY < 80) scrollBy(0, -16); else if (point.clientY > innerHeight - 80) scrollBy(0, 16);
    }, { passive: false });
    document.addEventListener("touchend", event => {
      if (!touch) return;
      const active = touch.active, id = touch.id, point = event.changedTouches[0], column = active && columnAt(point);
      clear();
      if (!active) return;
      event.preventDefault(); // the long press is not a tap on the card
      if (column) window.boardGestureMove(id, column.dataset.dropStatus);
    });
    document.addEventListener("touchcancel", clear);
    document.addEventListener("contextmenu", event => { if (touch?.active) event.preventDefault(); });
  })();
  openTaskCompletionDialog = taskId => confirmationForm(workspaceData[uiState.projectId], workspaceData[uiState.projectId].tasks.find(item => item.id === taskId), "complete");
  openWorkFlowDialog = (taskId, intent) => {
    const data = workspaceData[uiState.projectId], task = data.tasks.find(item => item.id === taskId);
    if (task) intent === "review" ? confirmationForm(data, task, "review") : openWork(uiState.projectId, taskId);
  };
  const activeWork = () => uiState.surface === "project" && uiState.projectTab === "board" ? workspaceData[uiState.projectId]?.tasks.find(task => task.id === uiState.focusRecordId) : null;
  function progressForm(data, task, mode) {
    // 更新進度 rewrites the 「目前進度」 shown on the task page (and is also logged); 新增紀錄 only adds a note to the log.
    form(mode === "progress" ? "更新任務進度" : "新增任務紀錄",
      mode === "progress" ? `「${e(task.title)}」的「目前進度」會換成下面的內容，原本的文字不保留；這次更新也會記進紀錄。` : `在「${e(task.title)}」的紀錄加一筆備註，不會改動「目前進度」。`,
      field(mode === "progress" ? "目前進度（取代原本的內容）" : "備註內容", "detail", mode === "progress" ? task.detail : "", "textarea", true) + (mode === "progress" ? executionField(task) : ""), mode === "progress" ? "更新目前進度" : "加入紀錄", values => {
      const detail = requiredValue(values, "detail", "請填寫內容");
      if (mode === "progress") { validateExecution(data, task, values); beginExecution(data, task, values); task.detail = detail; }
      record(data, task, mode === "progress" ? "更新現況" : "任務紀錄", detail);
    });
    if (mode === "progress") requireFormChange();
  }
  const oldCapture = openCaptureDialog;
  openCaptureDialog = function(kind, preferredIssueId, preferredTaskId) {
    const data = workspaceData[uiState.projectId], current = activeWork();
    if (frozenCase(data)) return showToast(frozenMessage);
    const taskId = preferredTaskId || current?.id || "";
    const task = data?.tasks.find(item => item.id === taskId);
    if (kind === "task" && data) return workForm(data, null, task?.id || "");
    if (kind === "note" && task) return progressForm(data, task, "note");
    if (kind === "decision" && task && !preferredIssueId && !data.issues.some(issue => issue.taskId === task.id)) { showToast("這項任務還沒有問題，先記下要處理的問題"); kind = "issue"; }
    const result = oldCapture(kind, preferredIssueId, taskId);
    if (kind === "decision" && preferredIssueId) {
      captureIssueField.hidden = true;
      requestAnimationFrame(() => captureForm.elements.title.focus());
    }
    return result;
  };

  function requestForm(data, task, request) {
    form(request ? "編輯資料往來" : "新增資料往來", "",
      select("往來類型", "direction", [["outbound", "送出資料"], ["inbound", "索取資料"]], request?.direction || "outbound") +
      field("資料名稱", "title", request?.title, "text", true) + field("往來對象", "person", request?.person ?? task.owner, "text", true) + field("資料規格或確認事項", "criteria", request?.criteria, "textarea") +
      `<div class="d-form-columns">${field("送出期限", "due", request?.due, "date")}${field("預計回覆", "expectedDate", request?.expectedDate, "date")}</div>` + (request ? '<details class="d-work-options" data-expand-request><summary>拆成清單項目</summary>'+field("每行一項","listLines","","textarea")+'</details>' : ""), "儲存資料往來", values => {
        const direction = request?.rounds.length ? request.direction : textValue(values, "direction");
        const updated = { direction, title: requiredValue(values, "title", "請填要送出或索取的資料"), person: requiredValue(values, "person", "請填寫往來對象"), criteria: textValue(values, "criteria"), due: textValue(values, "due"), expectedDate: direction === "inbound" ? textValue(values, "due") : textValue(values, "expectedDate") };
        const moved = request && direction === "inbound" && request.direction === "inbound" ? handInChange(request, updated.due) : null;
        if (request) {
          Object.assign(request, updated);
          const rows=direction==="outbound" ? lists.newRows(textValue(values,"listLines")) : [];
          if(rows.length) Object.assign(request,{items:rows,state:"preparing"});
        }
        else task.requests.push({ id: uid("request"), state: "preparing", rounds: [], ...updated });
        record(data, task, "更新資料要求", [`${updated.person}：${updated.title}`, moved?.text].filter(Boolean).join(" · "), moved?.more);
      });
    const direction = dialog.querySelector('[name="direction"]');
    direction.disabled = Boolean(request?.rounds.length);
    if (direction.disabled) direction.parentElement.insertAdjacentHTML("afterend", '<p class="d-help">已有往返紀錄，保留原往來類型；不同方向請另建要求。</p>');
    const update = () => {
      const inbound = direction.value === "inbound";
      const expand=dialog.querySelector("[data-expand-request]"); if(expand) expand.hidden=inbound;
      const dueLabel = dialog.querySelector('[name="due"]').parentElement;
      dueLabel.firstChild.textContent = inbound ? "約定交件日" : "送出期限";
      const expected = dialog.querySelector('[name="expectedDate"]');
      expected.disabled = inbound; expected.parentElement.hidden = inbound;
    };
    direction.addEventListener("change", update); update();
  }
  function sendForm(data, task, request) {
    const inbound = request.direction === "inbound";
    form(inbound ? "記錄索取資料" : "記錄送出資料", inbound ? `${e(request.title)} · 索取對象：${e(request.person)}` : `交給 ${e(request.person)} · ${e(request.title)}。這筆紀錄會保留送出當時的版本。`,
      field(inbound ? "實際索取日" : "實際送出日期", "sentDate", localISODate(), "date", true) + field(inbound ? "要求內容／說明" : "這次送出的內容", "note", request.rounds.at(-1)?.note || request.criteria || request.title, "textarea", true) +
      field(inbound ? "約定收件日期" : "預計回覆日", "expectedDate", request.expectedDate || (inbound ? request.due : ""), "date") +
      (inbound ? "" : artifactFields(data, task, request.rounds.at(-1)?.artifacts)) + executionField(task), inbound ? "記錄已索取" : "記錄送出", values => {
        const sentDate = requiredValue(values, "sentDate", "請填寫實際送出日期");
        if (sentDate > localISODate()) throw new Error("實際送出日期不能在未來；尚未送出請調整送出期限");
        const note = requiredValue(values, "note", "請填寫送出內容");
        validateExecution(data, task, values);
        const finish = artifacts => {
          const undo = track(data, task, request), moved = inbound ? handInChange(request, textValue(values, "expectedDate")) : null;
          beginExecution(data, task, values);
          request.rounds.push({ id: uid("round"), state: "waiting", sentDate, person: request.person, recordedAt: now(), actor: appSettings.me(), note, artifacts });
          request.state = "waiting"; request.expectedDate = textValue(values, "expectedDate"); request.followOn = ""; request.reply = "";
          if (inbound) request.due = request.expectedDate;
          record(data, task, `${inbound ? "提出資料要求" : "送出資料"}：${request.title}`, [request.person, sentDate, note, moved?.text].filter(Boolean).join(" · "), { ...undo(), ...(artifacts.length && { artifacts }), ...moved?.more });
        };
        return inbound ? finish([]) : withArtifacts(data, task, values, finish);
      });
  }
  function replyForm(data, task, request) {
    const inbound = request.direction === "inbound";
    form(inbound ? "記錄收件" : "記錄對方回覆", `${e(request.person)} · ${e(request.title)}。只更新這項資料要求，不會自動完成整項任務。`,
      select(inbound ? "收件結果" : "回覆結果", "state", inbound ? [["accepted", "資料已收齊，符合要求"], ["revise", "資料待補，請對方補件"]] : [["accepted", "對方已確認"], ["revise", "退回修改"]]) + field(inbound ? "收件說明或補件原因" : "補充說明／修改要求", "reply", "", "textarea") +
      (inbound ? field("實際收到日期", "receivedDate", localISODate(), "date", true) + artifactFields(data, task) + executionField(task) : field("實際回覆日期", "replyDate", localISODate(), "date")), inbound ? "儲存收件" : "儲存回覆", values => {
        const state = textValue(values, "state");
        const reply = textValue(values, "reply") || (state === "accepted" ? inbound ? "資料已收齊，符合要求" : "對方已確認" : "");
        if (!reply) throw new Error("請說明需要修改或補件的內容");
        if (!["accepted", "revise"].includes(state)) throw new Error("請選擇有效的結果");
        const receivedDate = inbound ? requiredValue(values, "receivedDate", "請填寫收到日期") : "";
        if (receivedDate > localISODate()) throw new Error("實際收到日期不能在未來");
        if (inbound) validateExecution(data, task, values);
        const current = request.rounds.at(-1);
        const replyDate = inbound ? localISODate() : textValue(values, "replyDate") || localISODate();
        if (!parseDueValue(replyDate) || replyDate > localISODate()) throw new Error("請填有效的實際回覆日期，不能在未來");
        if (!inbound && current?.sentDate && replyDate < current.sentDate) throw new Error("回覆日期不能早於本輪送出日期");
        if (!inbound && (!current || current.state !== "waiting")) throw new Error("目前沒有待回覆的交件紀錄");
        const finish = artifacts => {
          const undo = track(data, task, request);
          if (inbound) beginExecution(data, task, values);
          let round = current;
          if (!round || round.state !== "waiting") { round = { id: uid("round"), note: "直接記錄收件", sentDate: "", artifacts: [] }; request.rounds.push(round); }
          Object.assign(round, { state, reply, replyDate, repliedAt: now() }, inbound ? { receivedDate, artifacts, person: request.person } : {}); Object.assign(request, { state, reply, followOn: "" });
          record(data, task, `${inbound ? "收到資料" : "協作回覆"}：${request.title}`, `${request.person} · ${reply}`, { ...undo(), ...(artifacts.length && { artifacts }) });
        };
        return inbound ? withArtifacts(data, task, values, finish) : finish([]);
      });
    const stateField = dialog.querySelector('[name="state"]'), replyField = dialog.querySelector('[name="reply"]');
    const updateReply = () => { replyField.required = stateField.value === "revise"; replyField.placeholder = stateField.value === "revise" ? "請留下修改或補件原因" : "確認結果已由上方選項記錄；沒有補充可留空"; };
    stateField.addEventListener("change", updateReply); updateReply();
  }
  function evidenceForm(data, task) {
    form("加入文件或連結", "同一份文件或來源可以供多項任務使用。新加入的文件會保存原始檔案；舊紀錄可以補上原檔。網址會開啟原始頁面。",
      `<fieldset><legend>使用案件內既有資料</legend>${data.files.map(file => `<label class="d-check"><input type="checkbox" name="file" value="${e(file.id)}" ${file.workIds.includes(task.id) ? "checked" : ""}><span>${e(file.name)}</span></label>`).join("")}</fieldset>` +
      field("或新增來源名稱", "name") + field("來源網址（法規、雲端文件等）", "url", "", "url"), "儲存關聯", values => {
        const url = textValue(values, "url"), name = textValue(values, "name");
        if ((url || name) && (!name || !safeURL(url))) throw new Error("新增來源請填寫名稱與有效的 http／https 網址");
        const ids = new Set(values.getAll("file"));
        for (const file of data.files) {
          file.workIds = file.workIds.filter(id => id !== task.id);
          if (ids.has(file.id)) file.workIds.push(task.id);
          if (!ids.has(file.id) && file.linkedType === "task" && file.linkedId === task.id) { file.linkedType = "project"; file.linkedId = ""; }
        }
        if (url) data.files.push({ id: uid("file"), name, url: safeURL(url), source: "link", date: localISODate(), workIds: [task.id], linkedType: "project", linkedId: "", size: "外部來源", versions: [{ id: uid("version"), name, url: safeURL(url), date: localISODate(), source: "link" }] });
        record(data, task, "更新資料關聯", name || `${ids.size} 份既有資料`);
      });
  }
  function versionForm(data, task, file) {
    form("新增資料版本", "系統會保留歷次網址。若需保存送出時的內容，請另存原始檔案。", field("版本名稱", "name", file.name, "text", true) + field("來源網址", "url", file.url || "", "url") + field("版本變更說明", "note", "", "textarea", true), "新增版本", values => {
      const name = requiredValue(values, "name", "請填寫名稱"), note = requiredValue(values, "note", "請填寫版本變更"), url = textValue(values, "url");
      if (url && !safeURL(url)) throw new Error("請使用 http／https 網址");
      file.versions.push({ id: uid("version"), name, url: safeURL(url), date: localISODate(), note, source: url ? "link" : "local" });
      const doc = documentModel.find(file.documentId);
      if (doc) { doc.currentVersionId = file.versions.at(-1).id; documentModel.event(doc, "updated", { versionId: doc.currentVersionId, note }); }
      file.name = name; file.url = safeURL(url); file.source = url ? "link" : "local"; file.note = note;
      record(data, task, `資料新版本 v${file.versions.length}`, `${name}：${note}`);
    });
  }
  const oldOpenLink = openLinkDialog;
  openLinkDialog = function(kind, id, evidenceId) {
    const data = workspaceData[uiState.projectId];
    const file = data?.files.find(item => item.id === evidenceId);
    if (file) return window.documentUI ? documentUI.update(documentModel.find(file.documentId)) : versionForm(data, null, file);
    if (!kind) { const task = activeWork(); kind = task ? "task" : "project"; id = task?.id || null; }
    return oldOpenLink(kind, id, evidenceId);
  };
  function hasPath(data, start, target, seen = new Set()) {
    if (start === target) return true;
    if (seen.has(start)) return false;
    seen.add(start);
    const item = data.tasks.find(work => work.id === start);
    return [...children(data, start).filter(child => child.required).map(child => child.id), ...(item?.conditions || []).map(condition => condition.workId)].some(id => hasPath(data, id, target, seen));
  }
  function redrawMapAt(anchor) {
    const before = anchor?.getBoundingClientRect();
    renderTopology();
    if (!before) return;
    const sameNode = mapStage.querySelector(`[data-motion-key="${CSS.escape(anchor.dataset.motionKey)}"]`);
    if (!sameNode) return;
    const after = sameNode.getBoundingClientRect();
    uiState.x += (before.left - after.left) / appLayoutScale();
    uiState.y += (before.top - after.top) / appLayoutScale();
    applyTransform();
  }
  // Remember a group the user opened or closed by hand, so a refresh after saving does not undo it.
  document.addEventListener("click", event => {
    const summary = event.target.closest(".d-group > summary");
    const group = summary?.parentElement, taskId = uiState.focusRecordId;
    if (group && taskId) groupOpen.set(taskId + "/" + group.dataset.group, !group.open);
  });
  // A closed case (archived) and a cancelled task are read-only: whatever would change them is refused up front, with the reason.
  const readOnlyActions = new Set(["all-cases", "home-reason", "open", "expand", "row-menu", "more", "work-up", "issues", "open-request", "open-milestone", "brief-jump", "home-steps", "show-delivery", "restore-work", "fold-case"]);
  const changeSelectors = '[data-delivery-action], [data-doc-action], [data-delivery-check], [data-task-move], [data-workspace-action="upload-task"], [data-workspace-action="link-task"], [data-workspace-action="file-version"], [data-action="open-capture"], [data-edit-task-schedule], [data-move-task]';
  function frozenReason(target) {
    const control = target.closest?.(changeSelectors);
    if (!control) return "";
    if (control.dataset.deliveryAction && readOnlyActions.has(control.dataset.deliveryAction)) return "";
    if (uiState.surface === "project" && frozenCase(workspaceData[uiState.projectId]) && control.closest("#project-room")) return frozenMessage;
    if (control.closest(".d-frozen.is-cancelled")) return cancelledMessage;
    return "";
  }
  for (const type of ["click", "change"]) document.addEventListener(type, event => {
    const reason = frozenReason(event.target);
    if (!reason) return;
    event.preventDefault(); event.stopImmediatePropagation();
    showToast(reason);
  }, true);
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-delivery-action]");
    if (!button) return;
    const name = button.dataset.deliveryAction, id = button.dataset.work || "", itemId = button.dataset.item;
    const projectId = button.dataset.project || uiState.projectId;
    if (name === "row-menu") return openRowMenu(button, projectId, workspaceData[projectId]?.tasks.find(work => work.id === id));
    begin();
    if (name === "undo-done") return takeBack(projectId, itemId);
    if (name === "done-note") {
      openNote(itemId, true);
      button.closest("[data-done]").querySelector(".d-done-text").focus({ preventScroll: true });
      return;
    }
    if (name === "show-delivery") {
      openProjectRoom(projectId, "timeline");
      requestAnimationFrame(() => {
        if (uiState.projectId === projectId && uiState.projectTab === "timeline") workTimeline.focusDelivery(projectId, button.dataset.deliveryDate);
      });
      return;
    }
    if (name === "home-steps") {
      if (homeStepsOpen.has(id)) { homeStepsOpen.delete(id); for (const [step, state] of justDone) if (state.parentId === id) { clearTimeout(state.timer); justDone.delete(step); } }
      else homeStepsOpen.add(id);
      renderList();
      listView.querySelector('[data-delivery-action="home-steps"][data-work="' + button.dataset.work + '"]')?.focus({preventScroll:true});
      return;
    }
    if (name === "create-anywhere") {
      const live = getPortfolioProjects().filter(project => workspaceData[project.id].lifecycle === "active");
      const at = live.find(project => project.id === uiState.focusProjectId) || live.find(project => project.id === uiState.projectId) || live[0];
      return at && workForm(workspaceData[at.id], null, "", live);
    }
    if (name === "fold-case") {
      const section = button.closest(".d-portfolio-project"), folded = !section.classList.contains("is-folded");
      caseFold.set(projectId, folded);
      section.classList.toggle("is-folded", folded);
      button.setAttribute("aria-expanded", String(!folded));
      button.textContent = caseFoldLabel(folded, button.dataset.count);
      return;
    }
    if (name === "all-cases") { const tab = document.querySelector(phoneLayout.matches ? '[data-m-view="tree"]' : '.v-side [data-view="cases"]'); return tab.click(); }
    if (name === "home-reason") {
      // To the first row that has this reason: its own heading when the list is parted by reason, else the row.
      const row = document.getElementById("home-" + itemId) || [...listView.querySelectorAll('[data-home-part="today"] .d-home-row')][homeParts(todayRows(uiState.focusProjectId).mine).now.findIndex(item => homeReason(item) === itemId)];
      (row?.querySelector(".d-home-open") || row)?.focus({ preventScroll: true }); row?.scrollIntoView({ block: "center", behavior: "instant" });
      return;
    }
    if (name === "brief-jump") {
      const heading = document.getElementById(button.getAttribute("aria-controls"));
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({block:"start",behavior:"instant"});
      return;
    }
    if (name === "expand") {
      const motion = window.interfaceMotion?.captureMap();
      const treeSurface = uiState.surface === "project" ? projectRoomContent : mobileOverview;
      const rows = window.interfaceMotion?.captureRows(treeSurface);
      const anchor = button.closest(".d-map-node");
      const rowToggle = button.dataset.tree === "row";
      const cancelledRow = rowToggle && Object.values(workspaceData).some(item => item.tasks.some(work => work.id === id && isCancelled(work)));
      const folded = rowToggle ? cancelledRow ? cancelledOpen : collapsedRows : expanded;
      folded.has(id) ? folded.delete(id) : folded.add(id);
      redrawMapAt(anchor); renderMobileOverview();
      // The desktop case list draws the same rows in its own container: redraw it too, or the fold only shows up at the next save.
      const onCaseList = uiState.surface !== "project" && uiState.view === "cases";
      if (onCaseList) renderList();
      if (uiState.surface === "project") renderProjectRoom();
      window.interfaceMotion?.settleMap(motion);
      window.interfaceMotion?.settleRows(treeSurface, rows);
      const surface = uiState.surface === "project" ? projectRoomContent : onCaseList && listView.offsetParent ? listView : mapView.hidden ? mobileOverview : mapStage;
      surface.querySelector(`[data-delivery-action="expand"]${rowToggle ? '[data-tree="row"]' : ":not([data-tree])"}[data-work="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (name === "more") {
      const motion = window.interfaceMotion?.captureMap();
      const previousKeys = new Set([...mapStage.querySelectorAll('[data-motion-key]')].map(node => node.dataset.motionKey));
      const key = (id === projectId ? "goal/" : "work/") + id;
      const anchor = mapStage.querySelector(`[data-motion-key="${CSS.escape(key)}"]`);
      visibleCounts.set(id, (visibleCounts.get(id) || 4) + 4);
      redrawMapAt(anchor);
      window.interfaceMotion?.settleMap(motion);
      const nextControl = mapStage.querySelector(`[data-delivery-action="more"][data-work="${CSS.escape(id)}"]`)
        || [...mapStage.querySelectorAll('[data-motion-key]')].find(node => !previousKeys.has(node.dataset.motionKey))?.querySelector('button');
      nextControl?.focus({ preventScroll: true });
      return;
    }
    if (name === "open") return openProjectRoom(projectId, "board", true, id, null, workTimeline.origin(button));
    if (name === "open-request" || name === "open-milestone") {
      if (uiState.projectId !== projectId || uiState.focusRecordId !== id || uiState.projectTab !== "board")
        openProjectRoom(projectId, "board", true, id, null, workTimeline.origin(button));
      const selector = name === "open-request" ? `[data-request-id="${CSS.escape(itemId)}"]` : `[data-delivery-action="milestone"][data-item="${CSS.escape(itemId)}"]`;
      // Run after the ordinary room-entry focus, which otherwise resets this jump to the top.
      requestAnimationFrame(() => {
        if (uiState.projectId !== projectId || uiState.focusRecordId !== id) return;
        if (button.dataset.row) return lists.focusRow(itemId, button.dataset.row);
        const target = projectRoomContent.querySelector(selector);
        if (target?.matches("[data-list-disclosure]")) target.open=true;
        target?.scrollIntoView({ block: "center", behavior: "instant" });
        const control = target?.matches("button") ? target : target?.querySelector("button");
        control?.focus({ preventScroll: true });
      });
      return;
    }
    const data = workspaceData[projectId]; if (!data) return;
    const task = data.tasks.find(work => work.id === id);
    if (name === "deadline-to-appointment" && task) return convertDeadlineForm(projectId, task);
    if (name === "appointment") {
      const item = itemId && data.appointments.find(event => event.id === itemId);
      if ((itemId && !item) || (id && !task)) return showToast("這筆行程或所屬任務已經不在了，沒有變更任何資料。請回案件頁查看最新內容。");
      return appointmentForm(getProject(projectId), data, task, item);
    }
    if (name === "home-first" || name === "home-deliver") {
      openProjectRoom(projectId,"overview");
      if (name === "home-first") return workForm(data,null);
      return projectRoomContent.querySelector('[data-delivery-action="accept-goal"]')?.click();
    }
    if (name === "list-output" && task) {
      const assignment = assignmentOf(task);
      if (assignment && ["waiting", "revise"].includes(assignment.state)) return receiveAssignment(data, task, assignment);
      if (reviewable(assignment)) return checkAssignment(data, task, assignment, assignment.rounds.at(-1).id);
    }
    if (name.startsWith("list-") && task) return lists.handle(name,data,task,task.requests.find(r=>r.id===itemId),button.dataset.row);
    if (name === "home-step" && task) {
      const step = data.tasks.find(item => item.id === itemId && item.parentId === task.id);
      if (!step || step.status === "done") return;
      // Pressed twice, the second press lands on the button of the next sub-task: it is not meant for that one.
      if (event.detail > 1) return;
      if (!isLight(data, step)) return confirmationForm(data, step, "complete"); // it has got a standard, an assignment … since the page was drawn
      tick(projectId, step, true, button);
      return;
    }
    if (name === "round-reply" && task) {
      const request = task.requests.find(r => r.id === itemId);
      const round = request?.rounds.find(r => r.id === button.dataset.round);
      if (!round || round.state !== "waiting") return showToast("這次送出已有回覆紀錄，沒有重複記錄。請開啟清單查看最新進度。");
      if (request.items) return lists.replyToRound(data, task, request, round, button.dataset.version);
      if (request.direction === "outbound" && request.state === "waiting" && request.rounds.at(-1) === round) return replyForm(data, task, request);
      return showToast("這筆往來已有新的進度，這裡沒有變更。請開啟任務查看最新內容。");
    }
    if (name === "home-complete" && task) return confirmationForm(data, task, "complete");
    if (name === "assign" && task) return assignmentForm(data, task);
    if (name.startsWith("home-") && task) {
      const request = task.requests.find(r => r.id === itemId);
      if (!request || closedRequest(request)) return;
      if (name === "home-follow") return followForm(data, task, request);
      if (name === "home-send") return sendForm(data, task, request);
      if (name === "home-reply") return replyForm(data, task, request);
      if (name === "home-check") return checkAssignment(data, task, request, button.dataset.round);
      if (name === "home-receive") return receiveAssignment(data, task, request);
    }
    if (name === "work-up" && task) {
      const parent = data.tasks.find(work => work.id === task.parentId);
      const from = history.state?.fromWork;
      if (from && (from.timelineOrigin || from.listOrigin || (parent ? from.work === parent.id : !from.work)) && goBack()) return;
      if (parent) openWork(projectId, parent.id);
      else setProjectTab("overview");
      requestAnimationFrame(() => {
        const child = projectRoomContent.querySelector(`[data-delivery-action="open"][data-work="${CSS.escape(id)}"]`);
        child?.scrollIntoView({block:"nearest", behavior:"instant"});
        child?.focus({preventScroll:true});
      });
      return;
    }
    if (name === "issues") return setProjectTab("records");
    if (name === "create") return workForm(data, null, id);
    if (name === "goal") { form("設定交付目標", "請填寫預定交付的結果與交付日期。",
      field("交付目標", "title", data.goal.title || getProject(projectId).name, "text", true) + field("完成標準", "criteria", data.goal.criteria, "textarea") + field("預計交付日期", "due", data.deadlineDate, "date"), "儲存目標", values => {
        const title = requiredValue(values, "title", "請填寫目標"), criteria = textValue(values, "criteria"), onlyDue = title === data.goal.title && criteria === (data.goal.criteria || ""), from = dueText(data.deadlineDate, data.deadlineTime);
        data.goal.title = title; data.goal.criteria = criteria; data.deadlineDate = textValue(values, "due"); data.deadlineLabel = "交付目標"; if (!data.deadlineDate) data.deadlineTime = "";
        const moved = dueChange("交付日", from, dueText(data.deadlineDate, data.deadlineTime));
        record(data, null, moved && onlyDue ? "調整交付日" : "更新交付目標", moved && onlyDue ? moved.text : [title, moved?.text].filter(Boolean).join(" · "), moved?.more);
      });
      if (data.goal.title) requireFormChange(); // saving an unchanged goal is an empty operation
      return; }
    if (name === "extend-case") {
      const source = getProject(projectId);
      // Documents are shared by reference (one library entry, no copy), so the new case sees each one's current version.
      const carryable = data.files.filter(file => !documentModel.find(file.documentId)?.archived && documentModel.current(file));
      const carryFields = carryable.length ? '<fieldset><legend>一併帶入的文件（選填，與原案共用同一份）</legend>' + carryable.map(file =>
        '<label class="d-check"><input type="checkbox" name="carryFile" value="' + e(file.id) + '"><span>' + e(file.name) + ' · v' + (file.versions.indexOf(documentModel.current(file)) + 1) + '</span></label>').join("") + '</fieldset>' : "";
      form("從這個案子延伸新案", "例如調查報告之後客戶委託辦理：新案子會記得是從「" + e(source.name) + "」延伸來的。",
        field("新案件名稱", "name", source.name + "（後續）", "text", true) + field("新案件的交付目標", "goal", "", "text", true) + field("預計交付日期", "due", "", "date") + carryFields, "建立新案", values => {
          const name = requiredValue(values, "name", "請填寫案件名稱"), goal = requiredValue(values, "goal", "請填寫交付目標");
          const carried = values.getAll("carryFile").map(id => carryable.find(file => file.id === id));
          if (carried.some(file => !file)) throw new Error("所選文件已不在原案件，請重新開啟表單");
          // One write for all of it, by the form's own save: the new case, where it came from, its documents, and the source case's note.
          const project = workspaceManager.addProject({ name, goal, due: textValue(values, "due") });
          const created = workspaceData[project.id];
          created.origin = { projectId, name: source.name, at: now() };
          for (const file of carried) documentModel.link(file.documentId, project.id);
          record(created, null, "延伸自既有案件", source.name + (carried.length ? " · 帶入文件：" + carried.map(file => file.name).join("、") : ""));
          record(data, null, "延伸出新案件", project.name);
          afterDialogSave = () => setTimeout(() => openProjectRoom(project.id, "overview"), 400);
        });
      return; }
    if (name === "merge-legacy") {
      return form("整併舊版小事項", "把還原回來的小事項轉成子任務，之後就與其他子任務相同。需要時仍可用「還原到子任務整併前」回到現在這個狀態。", "", "整併為子任務", () => { mergeHeldProject(projectId); normalize(data); record(data, null, "整併舊版小事項", ""); savedToast = "已整併為子任務"; });
    }
    if (name === "accept-goal") {
      const reopening = data.lifecycle === "completed";
      const files = data.files.filter(file => documentModel.current(file));
      const fields = reopening ? field("重新開啟原因", "result", "", "textarea", true) :
        field("交付對象（交給誰）", "recipient", data.goal.recipient || "", "text", true) + field("實際交付日", "deliveredOn", localISODate(), "date", true) +
        (files.length ? '<fieldset><legend>此次交付的文件</legend>' + files.map(file => {
          const version = documentModel.current(file);
          return '<label class="d-check"><input type="checkbox" name="deliveredVersion" value="' + e(version.id) + '"><span>' + e(file.name) + ' · v' + (file.versions.indexOf(version) + 1) + '</span></label>';
        }).join("") + (files.some(file => file.versions.length > 1) ? '<details class="d-work-options"><summary>實際送出的不是現行版？</summary><div>' + files.flatMap(file => file.versions.filter(v => v.id !== documentModel.current(file).id).map(v => '<label class="d-check"><input type="checkbox" name="deliveredVersion" value="' + e(v.id) + '"><span>' + e(file.name) + ' · v' + (file.versions.indexOf(v) + 1) + '（舊版）</span></label>')).join("") + '</div></details>' : "") + '</fieldset>' : "") + field("交付紀錄（選填）", "result", "", "textarea");
      return form(reopening ? "重新開啟案件" : "記錄對外交付", e(data.goal.title), fields, reopening ? "重新開啟" : "確認已交付", values => {
        const result = textValue(values, "result") || "已完成對外交付";
        const s = summary(data);
        if (!reopening && (s.incomplete.length || s.changed)) throw new Error("仍有必要任務未完成，或已完成任務的子任務有變動");
        const date = textValue(values, "deliveredOn");
        if (!reopening && (!date || date > localISODate())) throw Error("請填寫實際交付日");
        const recipient = textValue(values, "recipient");
        const versions = new Set(values.getAll("deliveredVersion"));
        const artifacts = files.flatMap(file => file.versions.filter(v => versions.has(v.id)).map(v => ({documentId:file.documentId,versionId:v.id,name:v.name})));
        data.lifecycle = reopening ? "active" : "completed";
        data.goal.history ||= [];
        data.goal.history.push({ at: now(), date, recipient, artifacts, result, action: reopening ? "reopen" : "accept" });
        if (!reopening) {
          Object.assign(data.goal,{acceptedAt: date, recipient, result});
          for (const ref of artifacts) documentModel.event(documentModel.find(ref.documentId), "provided", {projectId, versionId:ref.versionId, date, person:recipient, note:result});
        }
        record(data, null, reopening ? "重新開啟案件" : "記錄案件交付", [recipient, date, result].filter(Boolean).join(" · "));
      });
    }
    if (!task) return;

    if (name === "edit") return workForm(data, task);
    if (name === "issue") return openCaptureDialog("issue", "", task.id);
    if (name === "complete" || name === "return") return confirmationForm(data, task, name);
    if (name === "progress" || name === "note") return progressForm(data, task, name);
    if (name === "sub" || name === "step") return form("新增子任務", "所屬：" + e(task.title),
      field("子任務名稱", "title", "", "text", true) + field("期限（選填）", "due", "", "date") +
      '<details class="d-work-options"><summary>誰做與完成標準</summary><div>' +
      field(whoDoesLabel, "owner", "") + field("完成標準", "criteria", "", "textarea") + '</div></details>', "新增子任務", values => {
        const title = requiredValue(values, "title", "請填寫子任務名稱");
        const owner = selfAsEmpty(textValue(values, "owner")), criteria = textValue(values, "criteria"), due = textValue(values, "due");
        // 「誰做」 filled = an assignment, the same record the 「指派」 form makes (not started, since this only adds it).
        const created = { id: uid(owner || criteria ? "work" : "step"), status: "queue", priority: "normal", title, parentId: task.id, criteria, detail: "", owner: "", due, dueTime: "", required: true };
        data.tasks.push(created);
        // The new row must be seen: open the row it goes under (and any folded row above it) and point the reveal at it.
        for (let up = task, guard = 0; up && guard < 64; up = data.tasks.find(item => item.id === up.parentId), guard++) collapsedRows.delete(up.id);
        revealId = created.id;
        if (owner) createAssignment(data, created, owner, { returnTo: assignmentOf(task)?.person, due });
        normalize(data); record(data, owner || criteria ? created : task, "新增子任務：" + title, owner ? "指派給 " + owner : "");
        savedToast = `已新增子任務「${title}」，在「${task.title}」底下${owner ? `，已指派給${owner}` : ""}。`;
      });
    if (name === "milestone" || name === "timeline-edit-date") {
      const milestone = task.milestones.find(item => item.id === itemId);
      form(milestone ? "更新重要日期" : "新增重要日期", "已與對方確認的日期填在「約定日期」。辦理後再登記實際日期。",
        field("事件名稱", "title", milestone?.title, "text", true) + field("預計日期", "plannedDate", milestone?.plannedDate, "date") + field("約定日期", "committedDate", milestone?.committedDate, "date") + field("實際發生日期", "actualDate", milestone?.actualDate, "date") + field("說明／日期變更原因", "note", milestone?.note, "textarea"), "儲存日期", values => {
          const title = requiredValue(values, "title", "請填寫事件名稱"), actualDate = textValue(values, "actualDate");
          if (actualDate > localISODate()) throw new Error("實際日期不能在未來，請填入預計或約定日期");
          const updated = { title, plannedDate: textValue(values, "plannedDate"), committedDate: textValue(values, "committedDate"), actualDate, note: textValue(values, "note") };
          if (milestone) Object.assign(milestone, updated); else task.milestones.push({ id: uid("milestone"), ...updated });
          record(data, task, `重要日期：${title}`, `預計 ${updated.plannedDate || "未排定"} / 約定 ${updated.committedDate || "未排定"} / 實際 ${actualDate || "尚未發生"} / ${updated.note}`);
        });
      if (milestone) requireFormChange(); // saving unchanged dates is an empty operation
      return;
    }
    if (name === "remove-step") {
      const item = data.tasks.find(step => step.id === itemId && step.parentId === task.id);
      if (!item || !isRemovable(data, item)) return showToast(hasContentMessage);
      const entry = removeLightStep(data, task, item), onItsPage = uiState.surface === "project" && uiState.focusRecordId === item.id;
      if (!commit()) return;
      if (onItsPage) openWork(projectId, task.id);
      return showToast("已移除子任務「" + item.title + "」", { label: "復原", run: () => takeBack(projectId, entry.id) });
    }
    if (name === "cancel-work") {
      const impact = cancelImpact(data, task);
      const lines = [impact.tasks.length && `底下 ${impact.tasks.length} 項子任務`, impact.appointments.length && `${impact.appointments.length} 筆行程`, impact.requests.length && `${impact.requests.length} 項往來或指派`].filter(Boolean);
      const keeps = [impact.files.length && `${impact.files.length} 份文件`, impact.issues.length && `${impact.issues.length} 個未解決問題`, "歷程與備註"].filter(Boolean);
      return form("取消這項任務", `「${e(task.title)}」${lines.length ? "，" + lines.join("、") + "會一併標為取消" : "會標為已取消"}。${keeps.length ? keeps.join("、") + "保留，不會刪除。" : ""}取消後不計入必要事項、不擋上層任務完成，隨時可以「恢復」。`,
        field("取消原因（選填）", "result", "", "textarea"), "確定取消這項", values => {
          const reason = textValue(values, "result"), parentWork = data.tasks.find(item => item.id === task.parentId);
          const done = cancelWork(data, task, reason);
          const onItsPage = uiState.surface === "project" && uiState.focusRecordId === task.id;
          savedToast = `已取消「${task.title}」${done.tasks.length ? `與底下 ${done.tasks.length} 項子任務` : ""}，${onItsPage && !parentWork ? "可按「恢復這項」還原" : "可在這一列的「更多」選「恢復」還原"}。`;
          if (onItsPage && parentWork) afterDialogSave = () => openWork(projectId, parentWork.id);
        }, null, "返回"); // the confirm button already says 取消, so the way out reads 返回

    }
    if (name === "restore-work") {
      begin();
      try { const group = restoreWork(data, task); commit(group.length > 1 ? `已恢復「${task.title}」與底下 ${group.length - 1} 項子任務` : `已恢復「${task.title}」`); }
      catch (error) { pendingBefore = null; showToast(userMessage(error, { ...unchangedStatus, what: `無法恢復「${task.title}」` })); }
      return;
    }

    if (name === "request" || name === "edit-request") return requestForm(data, task, task.requests.find(request => request.id === itemId));
    if (name === "send") return sendForm(data, task, task.requests.find(request => request.id === itemId));
    if (name === "reply") return replyForm(data, task, task.requests.find(request => request.id === itemId));
    if (name === "cancel-request") {
      const request = task.requests.find(item => item.id === itemId);
      return form(request.assignment ? "撤回指派" : "結束這筆資料往來", request.assignment ? "不再等" + e(request.person) + "交件，保留先前的收件與理由；任務回到由你自行安排，之後可重新指派。" : "例如已改用其他資料，或這項要求不再需要。保留所有往返紀錄。", field(request.assignment ? "撤回原因" : "結束原因", "result", "", "textarea", true), request.assignment ? "撤回指派" : "結束往來", values => {
        const result = requiredValue(values, "result", "請留下原因"), undo = track(data, task, request);
        request.state = "cancelled"; request.reply = result;
        const round = request.rounds.findLast(item => item.state === "waiting");
        if (round) Object.assign(round, { state: "cancelled", reply: result, repliedAt: now() });
        record(data, task, request.assignment ? `撤回指派：${request.person}` : `結束資料要求：${request.title}`, result, undo());
      });
    }
    if (name === "evidence") return evidenceForm(data, task);
    if (name === "unlink") {
      const file = data.files.find(item => item.id === itemId);
      file.workIds = file.workIds.filter(workId => workId !== id);
      if (file.linkedType === "task" && file.linkedId === id) { file.linkedType = "project"; file.linkedId = ""; }
      record(data, task, "取消資料關聯", file.name); return commit("已從任務移除「" + file.name + "」，原始文件與歷次送出紀錄保留");
    }
    if (name === "version") {
      const file = data.files.find(item => item.id === itemId);
      return versionForm(data, task, file);
    }
    if (name === "condition") return form("設定交付條件", "選擇哪項任務必須先完成，以及會影響哪一步。",
      select("適用階段", "phase", Object.entries(phaseNames), "deliver") + select("須先完成的任務", "workId", [["", "請選擇任務"], ...data.tasks.filter(item => item.id !== task.id && !isCancelled(item)).map(item => [item.id, item.title])]) + field("最晚取得日（若已知）", "latest", "", "date"), "設定條件", values => {
        const workId = requiredValue(values, "workId", "請選擇任務"), phase = textValue(values, "phase");
        if (hasPath(data, workId, task.id)) throw new Error("這兩項任務會互相等待，請選擇其他前置任務");
        if (task.conditions.some(item => item.workId === workId && item.phase === phase)) throw new Error("這個條件已存在");
        if (phase === "start" && task.status !== "queue") throw new Error("任務已開始，請設定真正受到影響的送出確認或交付的條件");
        task.conditions.push({ id: uid("condition"), workId, phase, latest: textValue(values, "latest") }); record(data, task, "設定交付條件", `${phaseNames[phase]}前取得 ${data.tasks.find(item => item.id === workId).title}`);
      });
    if (name === "remove-condition") { task.conditions = task.conditions.filter(item => item.id !== itemId); record(data, task, "移除交付條件"); return commit("已移除條件"); }
  });
  document.addEventListener("change", event => {
    const move = event.target.closest("[data-task-move]");
    if (move) return moveTask(move.dataset.taskMove, move.value);
    const input = event.target.closest("[data-delivery-check]"); if (!input) return;
    // The portfolio list has no single open case (uiState.projectId is null there): find the case that owns this step.
    const stepId = input.dataset.deliveryCheck;
    const data = workspaceData[uiState.projectId]?.tasks.some(item => item.id === stepId) ? workspaceData[uiState.projectId] : Object.values(workspaceData).find(item => item.tasks?.some(task => task.id === stepId));
    const step = data?.tasks.find(item => item.id === stepId);
    if (!step) return;
    // A box that disagrees with the saved state (a stale page) is redrawn from the data, never silently ignored.
    if ((step.status === "done") === input.checked) { document.querySelectorAll(`input[data-delivery-check="${step.id}"]`).forEach(box => { box.checked = step.status === "done"; }); return refreshProjectDataSurface(); }
    const done = input.checked;
    if (done && !isLight(data, step)) { input.checked = false; return confirmationForm(data, step, "complete"); }
    if (!tick(projectOf(data), step, done, input)) document.querySelectorAll(`input[data-delivery-check="${CSS.escape(step.id)}"]`).forEach(box => { box.checked = step.status === "done"; });
  });
  // A double press on a box would tick it and untick it again: the second one is dropped.
  document.addEventListener("click", event => {
    const label = event.target.closest?.("label"), box = event.target.matches?.("[data-delivery-check]") ? event.target : label?.control;
    if (event.detail > 1 && box?.matches("[data-delivery-check]")) event.preventDefault();
  }, true);

  // Re-normalize imports and old capture actions before projecting their data.
  const oldRefresh = refreshProjectDataSurface;
  refreshProjectDataSurface = function(...args) { Object.values(workspaceData).forEach(normalize); return oldRefresh(...args); };
  const oldRoute = routeFromLocation;
  routeFromLocation = function() {
    const params = new URLSearchParams(location.hash.slice(1));
    const routeProject = params.get("project");
    const legacyParent = params.get("parent");
    if (!params.get("record") && workspaceData[routeProject]?.tasks.some(task => task.id === legacyParent)) {
      params.delete("parent"); params.set("record", legacyParent);
      history.replaceState(history.state, "", "#" + params);
    }
    const legacyNode = params.get("node");
    if (legacyNode) { const found = getNode(legacyNode); if (found) return openWork(found.project.id, found.node.linkedTaskId); }
    const result = oldRoute();
    const position = history.state?.returnScroll;
    if (position?.timelineOrigin) requestAnimationFrame(() => {
      workTimeline.restore(position.timelineOrigin, position.child);
      if (routeProject) projectRoomContent.scrollTop = position.room;
      window.scrollTo({top:position.page, behavior:"instant"});
    });
    else if (position && routeProject) requestAnimationFrame(() => {
      if (uiState.projectId !== routeProject) return;
      const origin = position.listOrigin;
      if (origin) return lists.focusRow(origin.request,origin.row,position);
      const row = projectRoomContent.querySelector(`[data-delivery-action="open"][data-work="${CSS.escape(position.child)}"]`);
      row?.focus({preventScroll:true});
      projectRoomContent.scrollTop = position.room;
      window.scrollTo({top:position.page, behavior:"instant"});
    });
    return result;
  };
  window.removeEventListener("popstate", oldRoute);
  window.addEventListener("popstate", routeFromLocation);
  const lists = createRequirementLists({form, field, select, action, uid, record, normalize, track, artifactFields, withArtifacts, saved:alreadySaved, flushRecords, dialog, dueText, dueChange});
  // Explicit model API for regression checks; all mutations still go through the same functions.
  // Whether "record external delivery" can be completed now: the same condition the case overview uses to offer it.
  function readyToDeliver(data) {
    if (data.lifecycle !== "active") return false;
    if (!data.tasks.length) return data.appointments.some(item => item.status === "held");
    const s = summary(data);
    return !s.incomplete.length && !s.changed;
  }
  window.deliveryModel = { dueText, dueChange, takeBack, undoable, markUndone, recordUndo, needsProof, undoDone, place, titleOf, whenOf, recordFacts, addMenuItems, caseMarksHTML, caseState, bigDays, deliveryOf, mapStatusReader, taskMark, isUrgentBranch, branchLine, trunkLine, caseMarks, homeRows: () => { const { mine } = todayRows(uiState.focusProjectId), parts = homeParts(mine); return { mine, later: parts.later.length, other: parts.other.length }; }, todayCount, beyondToday, openIssues, openIssueCount, deliveredIssues, subtaskHoldKey, heldProjects, mergeHeldProject, progress, deriveStatus, dueInfo, isCancelled, isRemovable, cancelImpact, cancelWork, restoreWork, removeLightStep, readyToDeliver, normalize, migrateChecklists, isLight, lightChildren, openLight, toggleLight, backupBeforeSubtaskMigration, beforeSubtaskMigration, restoreBeforeSubtaskMigration, subtaskBackupKey, children, descendants, summary, blockers, transition, hasPath, record };
})();
