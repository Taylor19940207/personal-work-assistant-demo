/* Delivery model: work is authoritative; the map is a projection, never a source. */
(() => {
  "use strict";
  const e = escapeHTML;
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const now = () => new Date().toISOString();
  const statusName = value => ({ doing: "進行中", review: "待核對", done: "已完成", cancelled: "已取消" })[value] || "未開始"; // i18n-data: how a record keeps it; on the screen it is statusWord
  const phaseNames = ["start", "submit", "deliver"]; // the words: phaseWord
  const expanded = new Set(); // map branches (collapsed by default)
  const collapsedRows = new Set(); // list rows are open by default; only the ones the user folds are remembered here, never saved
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
    if (data.deadlineLabel) data.deadlineLabel = deadlineCode(data.deadlineLabel);
    data.goal ||= { title: "", criteria: "", acceptedAt: "", result: "" };
    migrateChecklists(data);
    for (const task of data.tasks) {
      task.parentId ||= "";
      // An empty due date stays empty; "未排定" is only ever shown, never stored (older saves did store it).
      for (const request of task.requests || []) if (request?.returnTo && request.returnTo !== "我" && i18n.isAny(request.returnTo, "common.me")) request.returnTo = "我"; // i18n-data: once kept in the language of that moment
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
    if (!saved?.entries) throw i18n.error("say.noMergeBackup");
    const current = workspaceManager.snapshot(), nameOf = (list, id) => list.find(project => project.id === id)?.name;
    const older = Object.keys(saved.entries).filter(key => key !== saved.storageKey).sort().at(-1); // stored by a version before 6: no list of cases of its own
    const kept = JSON.parse(saved.entries[saved.storageKey] ?? saved.entries[older] ?? "null");
    const data = kept?.workspaceData || kept;
    if (!data || typeof data !== "object" || Array.isArray(data)) throw i18n.error("say.mergeUnreadable");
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
    if (!data) return { total: 0, done: 0, percent: 0, leaves: [], incomplete: [], pending: [], label: t("case.requiredNone") };
    const top = typeof root === "string" ? data.tasks.find(item => item.id === root) : root;
    const pool = top ? descendants(data, top.id) : data.tasks;
    const leaves = pool.filter(item => !isCancelled(item) && !liveKids(data, item.id).length && requiredPath(data, item, top?.id || ""));
    const incomplete = leaves.filter(item => item.status !== "done");
    const done = leaves.length - incomplete.length;
    // Counting is by the bottom-most items; but a task that has things below it is still finished by saying so,
    // so for "can this be delivered / completed" the required parents that are not marked done are pending too.
    const parents = pool.filter(item => !isCancelled(item) && liveKids(data, item.id).length && item.status !== "done" && requiredPath(data, item, top?.id || ""));
    return { total: leaves.length, done, percent: leaves.length ? Math.round(done / leaves.length * 100) : 0, leaves, incomplete, pending: [...incomplete, ...parents],
      parents: parents.length,
      label: leaves.length ? t("case.requiredSaid", { done, total: leaves.length }) + (!incomplete.length && parents.length ? " · " + t("case.requiredParents", { n: parents.length }) : "") : t("case.requiredNone") };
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
  // What a condition currently asks of the person: by when what comes first is needed, or that it holds nothing up any more.
  function conditionState(data, task, condition) {
    const source = data.tasks.find(item => item.id === condition.workId), deadline = condition.latest || normalizeDateValue(task.due);
    if (!source || source.status === "cancelled") return { source, note: t("task.condFree") };
    return { source, note: source.status === "done" ? "" : deadline ? t("row.latest", { day: calendarDate(deadline) }) : t("row.latestNone") };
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
      const phase = { start: "row.phaseStart", submit: "row.phaseSubmit", deliver: "row.phaseDeliver" }[condition.phase];
      return needRow(atRisk ? "late" : "waiting", t(atRisk ? "row.dueKindRisk" : "row.blocked"), task.title + " · " + t("row.needsFirst", { phase: t(phase), name: source.title }), e(deadline ? t("row.latest", { day: calendarDate(deadline) }) : t("row.latestNone")), `data-delivery-action="open" data-work="${e(source.id)}"`);
    }).join("");
  }
  // One user action leaves one log entry. While a form is submitting, record() collects; flushRecords()
  // then writes a single entry per work: the meaningful event, with any state change appended to it.
  // File saves are dropped here because the document history already holds them.
  let recordBatch = null;
  // Every record says who (我的名字 of that moment), when, and from which page (`via`). `more`: what a completion adds, see transition.
  // `title` and `detail` are pieces (recordText in app.js): what a person typed as it is, what we say by its key.
  function writeRecord(data, task, title, detail = "", more = {}) {
    const words = recordText(title, detail), entry = { id: uid("activity"), kind: "task", actor: appSettings.me(), ...words, date: localISODate(), at: now(), via: place(), taskId: task?.id || "", ...more };
    if (!entry.changes && /→/.test(words.title + words.detail)) entry.changes = []; // arrows, but none of ours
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
    if (openPanel() === "today") return "今日面板";
    if (window.settingsWindow?.isOpen) return "設定"; // i18n-data
    if (uiState.surface === "project") return uiState.projectTab === "board" ? workspaceData[uiState.projectId]?.tasks.some(item => item.id === uiState.focusRecordId) ? "任務頁" : "任務板" : uiState.projectTab === "timeline" ? "時間軸" : "案件頁";
    return { mine: "我的任務", cases: "案件列表", tree: "案件列表", canvas: "拓樸圖", map: "拓樸圖", list: "時間軸", docs: "文件庫" }[window.mobileWorkspace?.presentation() || uiState.view] || "";
  }
  // The same record stands in the case's list and in its task's: whatever is added to it later goes into every copy.
  const copiesOf = (data, id) => [...data.activity, ...data.tasks.flatMap(task => task.history || [])].filter(item => item.id === id);
  // ---- How a record reads, wherever it is listed.
  const titleOf = item => item.undone ? t("rec.undone", { title: recordWords(item, "title") }) : recordWords(item, "title");
  // To the minute, in the time of this device. A document event has a day of its own; the oldest records have no time.
  function whenOf(item) {
    const at = item.at && !item.documentEventId ? new Date(item.at) : null;
    if (!at || isNaN(at)) return dayLabel(String(item.date || item.at || "").slice(0, 10));
    return dayLabel(localISODate(at)) + " " + [at.getHours(), at.getMinutes()].map(n => String(n).padStart(2, "0")).join(":");
  }
  const byline = item => [meShown(item.actor), item.via && t("rec.via", { place: i18n.stored(item.via) })].filter(Boolean).join(" · ");
  function recordFacts(item) {
    const files = (item.artifacts || []).map(ref => `<button type="button" class="d-record-file" data-workspace-action="open-file" data-file="${e(ref.fileId)}" data-version="${e(ref.versionId)}">${e(ref.name)}</button>`).join("");
    return [item.criteria && `<small class="d-record-by">${tx("rec.against", { text: item.criteria })}</small>`, files && `<div class="d-record-files">${t("done.file")} ${files}</div>`, byline(item) && `<small class="d-record-by">${e(byline(item))}</small>`,
      item.undone && `<small class="d-record-by">${tx("rec.undoneWho", { when: whenOf(item.undone), by: byline(item.undone) })}</small>`].filter(Boolean).join("");
  }
  // 任務紀錄. The latest completion that still stands can be taken back from here, long after the toast has gone.
  function historyRows(data, task) {
    const items = historyWithBelow(data, task), last = frozenCase(data) || isCancelled(task) ? null : items.find(item => item.completes && !item.undone);
    const offered = item => frozenCase(data) || isCancelled(task) || item.completes && item !== last ? null : undoable(data, item.id);
    return items.map(item => `<div class="d-history${item.undone ? " is-undone" : ""}"><time>${e(whenOf(item))}</time><div><strong>${e(titleOf(item))}</strong>${item.from ? `<small>${tx("rec.fromSub", { name: item.from })}</small>` : ""}<p>${e(recordWords(item, "detail"))}</p>${recordFacts(item)}</div>${offered(item) ? undoButton(data, item) : ""}</div>`).join("") || emptyLine(t("rec.noneShort"));
  }
  const undoButton = (data, entry, name = data.tasks.find(item => item.id === entry.completes)?.title || "", look = "d-done-act") => `<button type="button" class="${look}" data-delivery-action="undo-done" data-project="${e(projectOf(data))}" data-item="${e(entry.id)}" aria-label="${tx(name ? "rec.undoDone" : "rec.undoThat", { name: name || recordWords(entry, "title") })}">${t("common.undo")}</button>`;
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
  // Which task an entry is about, and whether its own words already say so (`told`).
  function taskOf(item, data = workspaceData[uiState.projectId]) {
    const task = item.taskId && data?.tasks.find(work => work.id === item.taskId); if (!task) return null;
    const names = []; const walk = piece => { if (typeof piece === "string") names.push(piece); else if (piece && typeof piece === "object") Object.values(piece).forEach(walk); };
    if (item.said) walk(item.said); else names.push(...[item.title, ...String(item.detail || "").split(" · ")].flatMap(text => [text, String(text).split("：").slice(1).join("：")]));
    return { id: task.id, title: task.title, told: names.includes(task.title) };
  }
  // How a log line reads in lists: its title, plus the sub-task / short note it is about when the title alone could be any of several.
  function activityLabel(data, item) {
    const note = recordWords(item, "detail").replace(/\s+/g, " ").trim();
    const task = taskOf(item, data);
    // A long note is left out whole rather than cut mid-sentence; the full text is in 完整紀錄.
    const parts = [titleOf(item)];
    if (note && note.length <= 28 && !item.title.includes(note)) parts.push(note);
    const tail = task && !task.told ? t("rec.ofTask", { name: task.title }) : "";
    return parts.join(" · ") + tail;
  }
  function record(data, task, title, detail = "", more = {}) {
    if (recordBatch) recordBatch.push({ data, task, title, detail: pieces(detail), text: recordText(title, detail), more });
    else return writeRecord(data, task, title, detail, more);
  }
  function flushRecords() {
    const batch = recordBatch || []; recordBatch = null;
    const isTransition = item => item.more.changes?.some(change => changeText(change) === item.text.title) && !item.text.detail.includes("改派"); // i18n-data
    const isFileNote = item => /^(保存文件|共用文件更新)/.test(item.text.title); // i18n-data
    const groups = new Map();
    for (const item of batch) { const key = item.data.activity + "|" + (item.task?.id || ""); (groups.get(key) || groups.set(key, []).get(key)).push(item); }
    for (const items of [...groups.values()].reverse()) {
      const meaningful = items.filter(item => !isTransition(item) && !isFileNote(item));
      const primary = meaningful.at(-1) || items.find(item => !isFileNote(item)) || items[0];
      const changes = items.filter(item => item !== primary && isTransition(item)).map(item => item.title);
      const extra = meaningful.filter(item => item !== primary).map(item => item.detail.length ? said("log.colon", { a: item.title, b: listOf(item.detail, "dot") }) : item.title);
      const detail = [...primary.detail, ...extra, changes.length && said("log.aside", { x: listOf(changes, "semicolon") })];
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
      const title = projectRoom.querySelector("h1");
      title?.setAttribute("tabindex", "-1"); title?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior:"instant" });
      return;
    }
    return oldFocusRecord(recordId);
  };
  const frozenMessage = () => t("say.frozenCase");
  const cancelledMessage = () => t("say.frozenTask");
  const hasContentMessage = () => t("say.hasContent");
  const unchangedStatus = () => ({ impact: t("say.statusSame"), next: t("say.reopenTask") });
  const phaseWord = phase => t({ start: "row.phaseStart", submit: "row.phaseSubmit", deliver: "row.phaseDeliver" }[phase]);
  // 自己 is stored as 我; on the screen it is the word of the language.
  const meShown = meName, meStored = name => i18n.isAny(name, "common.me") ? "我" : name; // i18n-data
  // A status nothing has to be said about (進行中, 未開始): the word alone. 已完成 has its mark.
  function badge(task) { return `<span class="d-status v-tg is-calm" data-status="${e(task.status)}">${task.status === "done" ? ic("done", "sg") : ""}<span>${statusWord(task.status)}</span></span>`; }
  function workPeople(task) {
    const person = assignmentOf(task)?.person;
    return [person && t("row.owner", { name: person }), task.owner && t("row.contact", { name: task.owner })].filter(Boolean).join(" · ");
  }
  const workCurrent = task => task.status === "done" ? completionWords(task) || t("status.done") : task.detail || (task.criteria ? t("over.criteria", { text: task.criteria }) : "");
  function action(label, name, id = "", extra = "") {
    return `<button type="button" class="d-action" data-delivery-action="${name}" data-work="${e(id)}" ${extra}>${label}</button>`;
  }
  const dateLabel = value => e(dayLabel(value)); // the site-wide date rule, escaped for HTML
  const dueLabel = (value, time = "") => getDueMeta(value, time).short; // the same rule for a deadline still open: late reads 「逾期 N 天」
  function workAppointment(data, task) {
    return task.dateAppointmentId && data.appointments.find(item => item.id === task.dateAppointmentId && item.taskId === task.id && item.status !== "cancelled");
  }
  function workAppointmentLabel(item) {
    return item ? t(item.status === "held" ? "row.held" : "row.appointment", { day: dayLabel(item.date, item.time) }) : "";
  }
  // A date in a line, or how late it is when it has passed and the work is still open.
  const dueWords = (value, time, key, lateKey) => { const due = getDueMeta(value, time); return due.state !== "overdue" ? t(key, { day: dayLabel(value, time) }) : due.days === 0 && key === "row.taskDue" ? t("row.taskOvertime") : t(lateKey, { n: -due.days }); };
  function workMeta(task, data, { calendar = false } = {}) {
    const due = normalizeDateValue(task.due), assignment = assignmentOf(task), handoff = normalizeDateValue(assignment?.due);
    return [workPeople(task), task.required === false && !isCancelled(task) && t("row.optional"),
      due && (calendar ? t("row.taskDue", { day: calendarDate(due, task.dueTime) }) : taskOpen(task) && !frozenCase(data) ? dueWords(due, task.dueTime, "row.taskDue", "row.taskLate") : t("row.taskDue", { day: dayLabel(due) })),
      workAppointmentLabel(workAppointment(data, task)),
      handoff && handoff !== due && (!frozenCase(data) && requestOutstanding(data, assignment) && !reviewable(assignment) ? dueWords(handoff, "", "row.handIn", "row.handInLate") : t("row.handIn", { day: dayLabel(handoff) }))].filter(Boolean).join(" · ");
  }
  // The facts of a row: as workMeta, but the deadline stands at the right edge (late, the word says by how much) and whoever is waited for is in the word.
  function rowFacts(task, data, mark) {
    const due = normalizeDateValue(task.due), assignment = assignmentOf(task), handoff = normalizeDateValue(assignment?.due), waits = mark?.kind === "waiting" || mark?.others.some(item => item.kind === "waiting");
    return [!waits && assignment?.person, task.owner && t("row.contact", { name: task.owner }), task.required === false && !isCancelled(task) && t("row.optional"), workAppointmentLabel(workAppointment(data, task)),
      handoff && handoff !== due && handoff !== handInOnly(task, mark) && t("row.handIn", { day: dayLabel(handoff) })].filter(Boolean).join(t("list.comma"));
  }
  // Work in someone else's hands that has no deadline of its own: the day they hand it in is the day of the row.
  const handInOnly = (task, mark) => !normalizeDateValue(task.due) && mark?.kind === "waiting" ? normalizeDateValue(assignmentOf(task)?.due) : "";
  function milestoneDates(item) {
    return [item.plannedDate && t("over.planned", { day: dayLabel(item.plannedDate) }), item.committedDate && t("over.committed", { day: dayLabel(item.committedDate) }),
      item.actualDate && t("over.actual", { day: dayLabel(item.actualDate) })].filter(Boolean).join(" · ") || t("over.dateOpen");
  }
  // Explain why an accepted hand-off has not finished the work yet.
  function subHint(data, task) {
    if (task.status === "done") return "";
    const open = progress(data, null, task).pending.length;
    const assignment = assignmentOf(task);
    if (!open || assignment?.state !== "accepted") return "";
    return `<p class="tk-hint">${t("task.subHint", { n: open })}</p>`;
  }
  // Cancelled work is folded by default (you open it to look); everything else is open until the person folds it.
  const cancelledOpen = new Set();
  const rowOpen = task => isCancelled(task) ? cancelledOpen.has(task.id) : !collapsedRows.has(task.id);
// i18n:start
  // What sits below a task, in the words the case header uses: the required items under it, not a count of rows.
  function belowText(data, task) {
    const kids = children(data, task.id);
    if (!kids.length) return "";
    const below = progress(data, null, task), cancelled = kids.filter(isCancelled).length;
    return [below.total && t("row.subShort", { done: below.done, total: below.total }), cancelled && t("row.cancelledCount", { n: cancelled })].filter(Boolean).join(" · ");
  }
  // A task that carries a 應備清單 says how far it is, so a row does not look empty next to a list that is half done.
  function listReady(data, task) {
    const lists_ = (task.requests || []).filter(request => request.items?.length);
    return lists_.length ? { done: lists_.reduce((sum, request) => sum + lists.stats(data, request), 0), total: lists_.reduce((sum, request) => sum + request.items.length, 0) } : null;
  }
  function listProgressText(data, task) { const ready = listReady(data, task); return ready ? t("row.listShort", ready) : ""; }
  const frozenCase = data => data?.lifecycle === "archived";
  // On the board, 「⋯」 is the way to move a task without dragging it. The reason a move cannot be made is said right there.
  function moveActions(data, task) {
    if (!board.showing() || task.parentId || isCancelled(task) || frozenCase(data)) return [];
    return boardColumns.filter(column => column.id !== task.status).map((column, index) => ({ name: "move-task", item: column.id, label: t("board.moveTo", { x: statusWord(column.id) }), hint: e(movePlan(data, task, column.id).no || ""), last: !index }));
  }
  // What 「⋯」 offers on a row: only what can be done right now, with the same conditions as the task page.
  function rowActions(data, task) {
    const moves = moveActions(data, task);
    if (data?.lifecycle !== "active") return moves;
    const parent = data.tasks.find(item => item.id === task.parentId);
    const open = { name: "open", label: t("do.open") };
    if (isCancelled(task)) return isCancelled(parent) ? [] : [open, { name: "restore-work", label: t("do.restoreWork") }];
    // On a cancelled task's own page everything below it is read-only as well.
    if (uiState.surface === "project" && uiState.projectTab === "board" && isCancelled(data.tasks.find(item => item.id === uiState.focusRecordId))) return [];
    const done = task.status === "done";
    return [
      { name: "sub", label: t("do.addSub") }, open,
      { name: "edit", label: t("do.edit"), hint: t("do.editHint") },
      !done && { name: "assign", label: t(assignmentOf(task) ? "do.reassign" : "do.assign") },
      ...moves,
      // A plain sub-task is simply removed (with an undo); anything with content is cancelled instead, and a cancelled one can be brought back.
      isRemovable(data, task) ? { name: "remove-step", label: t("do.remove"), hint: t("do.undoable"), work: task.parentId, item: task.id, last: true }
        : !done && { name: "cancel-work", label: t("do.cancelWork"), last: true }
    ].filter(Boolean);
  }
  // ---- 流向線. Lines say one thing: the way something goes. They are on the map, the time line and, on 我的任務, from the number to its reasons and from 逾期 to each late one
  // (DESIGN-SYSTEM-v2 第 2 節). Whose something is, is said by where it stands, never by a line.
  const flowCurve = (x1, y1, x2, y2, bend) => `M${x1} ${y1} C${x1 + bend} ${y1},${x2 - bend} ${y2},${x2} ${y2}`;
  const lineTo = (d, urgent, name) => `<svg class="flow ${name}${urgent ? " is-late" : ""}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path${urgent ? ' class="is-urgent"' : ""} d="${d}"/></svg>`; // the time line of a task, until it is drawn anew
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
    return { kind: mark.kind, tier: mark.tier, text: mark.text, summed: mark.summed, parts: mark.list, others, rest: others.map(item => item.text), late: mark.own[0]?.kind === "late" };
  }
  // The same in words after a name: the mark in front of the row has said the first, so only a second one brings its own. A sum of what is folded away names two, each in its own colour.
  function markWords(mark) {
    if (!mark) return "";
    const parts = mark.summed && mark.parts.length > 1 ? `<span class="is-sum">${mark.text.split(" · ").map((part, index) => `<i class="${mark.parts[index] && index < 2 ? stateLook(mark.parts[index].kind) : "k-queue"}">${index ? " · " : ""}${e(part)}</i>`).join("")}</span>` : "";
    const first = stateWord(mark.kind, e(mark.text), { name: "d-mark d-status", title: mark.text });
    return (parts ? first.replace(/<span>[^]*<\/span><\/span>$/, parts + "</span>") : first) + (mark.summed ? "" : mark.others.map(item => stateWord(item.kind, e(item.text), { mark: true, name: "d-mark-more" })).join(""));
  }
  const markTag = (mark, name = "") => mark ? stateTag(mark.kind, e(mark.text), `${name ? name + " " : ""}d-mark`, ` title="${e(mark.text)}"`) : "";
  // What else is true besides that one state: of the task itself, and (`below`) of what is under it, counted as everywhere else.
  function moreMarks(reader, project, task, mark, below = true) {
    const data = workspaceData[project.id];
    if (frozenCase(data) || isCancelled(task)) return "";
    const under = below ? reader.total(project, liveBelow(data, task.id)) : [];
    const parts = [mark?.others.length && caseMarksHTML(mark.others, false), summary(data, task).changed && stateTag("supply", t("row.changed")), under.length && `<span class="d-below-marks">${t("row.subs")} ${caseMarksHTML(under)}</span>`].filter(Boolean);
    return parts.length ? `<span class="d-signals">${parts.join("")}</span>` : "";
  }
  const isUrgentBranch = (reader, project, task) => Boolean(reader) && !frozenCase(workspaceData[project.id]) && !isCancelled(task) && [task, ...liveBelow(workspaceData[project.id], task.id)].some(item => reader.of(project, item)[0]?.tier === "urgent"); // the time line's
  // One row of a task, the same in 案件列表, on the case page and on the task page: control, name, what else is known in the same line, state, 「⋯」.
  // Whose it is, is said by how far it stands in (--depth), without a line.
  const workRows = (project, tasks, reader, depth = 0) => tasks.map(task => workRow(project, task, depth, reader)).join("");
  function workRow(project, task, depth = 0, reader = mapStatusReader()) {
    const data = workspaceData[project.id], kids = children(data, task.id), isOpen = rowOpen(task), light = isLight(data, task), cancelled = isCancelled(task), id = e(task.id);
    const mark = taskMark(reader, project, task, kids.length > 0 && !isOpen), kind = mark?.kind || task.status;
    const fold = kids.length ? `<button type="button" class="fd" data-delivery-action="expand" data-work="${id}" data-tree="row" aria-label="${tx(isOpen ? "row.fold" : "row.unfold", { name: task.title })}" aria-expanded="${isOpen}">${isOpen ? foldIcon : openIcon}</button>` : "";
    // A plain sub-task's mark is a box to tick, in the colour of its state; any other task has the mark itself. What the mark means beyond the word beside it, its status, is for who cannot see it.
    const dot = light && !kids.length ? `<label class="d-tree-check-hit pt"><input type="checkbox" class="d-tree-check" data-delivery-check="${id}" data-work="${e(task.parentId)}" aria-label="${tx("row.finish", { name: task.title })}" ${task.status === "done" ? "checked" : ""} ${frozenCase(data) ? "disabled" : ""}></label>` : stateDot(kind, { label: statusWord(task.status) });
    const words = mark ? markWords(mark) : stateWord(kind, e(statusWord(task.status)), { name: "d-status", attrs: ` data-status="${e(task.status)}"` });
    // Just ticked: its date is no longer of use, and the name needs the room.
    const facts = isFresh(task) ? "" : [mark?.summed && mark.rest.length ? t("row.thisOne", { what: mark.rest.join(t("list.comma")) }) : "", belowText(data, task), listProgressText(data, task), rowFacts(task, data, mark), summary(data, task).changed && !frozenCase(data) ? t("row.changed") : ""].filter(Boolean).join(t("list.comma"));
    const due = normalizeDateValue(task.due) || handInOnly(task, mark), date = !due || isFresh(task) || mark?.kind === "today" && !mark.summed && getDueMeta(due).days === 0 ? "" : calendarDate(due, task.dueTime);
    // Everything else that can be done to the row sits behind one 「⋯」; no 「⋯」 when there is nothing to do (read-only case, a task under a cancelled one).
    const more = rowActions(data, task).length ? action(moreIcon, "row-menu", task.id, `data-project="${e(project.id)}" aria-label="${tx("row.more", { name: task.title })}" title="${t("row.moreTip")}" aria-haspopup="menu" aria-expanded="false"`).replace('class="d-action"', 'class="d-row-more ib"') : "";
    const [heldClass, heldStyle] = heldRow(task.id);
    return `<div class="d-tree-item">${taskRow({ kind, lv: Math.min(depth, 8), cls: `d-tree-row${light ? " is-light" : ""}${cancelled ? " is-cancelled" : ""}${heldClass}`, style: heldStyle, attrs: `data-work-row="${id}"`, fold, dot, name: task.title,
      open: `data-delivery-action="open" data-project="${e(project.id)}" data-work="${id}"`, tip: [task.title, [statusWord(task.status), mark?.text, facts, date && t(handInOnly(task, mark) ? "row.handIn" : "row.taskDue", { day: date })].filter(Boolean).join(" · ")].join("\n"), words, facts: e(facts), date, more, extra: doneTools(project.id, task) })}${isOpen ? workRows(project, kids, reader, depth + 1) : ""}</div>`;
  }

// i18n:end
  const oldSnapshot = getProjectSnapshot;
  getProjectSnapshot = function(project) {
    const data = workspaceData[project.id]; normalize(data);
    const s = summary(data);
    const base = oldSnapshot(project);
    const required = progress(data);
    const done = required.done;
    let id = base.stateId; // a name for the program; what is read is t("snap." + id)
    if (data.lifecycle === "active" && !data.tasks.length && !s.issues.length && base.deadline.state !== "overdue") id = data.appointments.some(item => item.status === "scheduled") ? "hasEvent" : data.appointments.some(item => item.status === "held") ? "hadEvent" : "noTasks";
    if (data.lifecycle === "active" && required.total && !s.incomplete.length && !s.changed) id = "ready";
    else if (data.lifecycle === "active" && id === "done") id = "scope";
    if (data.lifecycle === "completed" && (s.incomplete.length || s.changed)) id = "afterwards";
    if (s.changed && data.lifecycle === "active") id = "changed";
    return { ...base, progress: required.percent, completed: done, stateId: id, state: id ? t("snap." + id) : base.state, blockedTasks: [], currentTask: s.active[0] || null };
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
    window.mapColumns = (more = 0) => getPortfolioProjects().length > 1 && workspace.clientWidth + more >= columnWidth * 1.05 ? 2 : 1; // two at half size read as well as one at half size, and show twice as much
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
      const word = statusWord(task.status);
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
// i18n:start
  const unreadableCard = () => `<section class="empty-page w-unreadable" role="alert"><h2>${t("case.unreadable")}</h2>
    <p>${t("case.unreadableText")}</p>
    <p>${t("case.unreadableNext")}</p>
    <div class="d-actions"><button type="button" class="primary-action" data-workspace-action="import">${t("case.importBack")}</button>
    <button type="button" class="d-action" data-workspace-action="download-raw">${t("form.rawDownload")}</button></div></section>`;
  window.unreadableCard = unreadableCard;
  // The desktop 案件 tab: each case is a block with its own header (kept in view while its tasks scroll by) and a fold.
  // A case with a lot in it starts folded when there are other cases to reach; what the person chooses is remembered (not saved).
  // Folded or not, once it was pressed: kept on this device, so the list is after loading what it was before.
  const caseFold = () => appSettings.get("device").folded;
  // Every state of the whole case, most important first: the sum its node on the map shows, not cut to two.
  function caseMarks(project, reader = mapStatusReader()) {
    const data = workspaceData[project.id];
    if (frozenCase(data)) return [];
    const tasks = liveBelow(data, ""), ids = new Set(tasks.map(task => task.id));
    const days = Math.max(0, ...tasks.flatMap(task => reader.of(project, task)).filter(item => item.kind === "late").map(item => item.days));
    return reader.total(project, tasks, reader.issuesIn(project).filter(issue => !ids.has(issue.taskId)).length).map(item => item.kind === "late" ? { ...item, days } : item);
  }
  // How long a case has: `short` in words, `big` the same with the number to be made large, `date` the day itself. One way to write it wherever cases are compared:
  // 「N 天後」 and the date beside it, never a date in the place of the number.
  const deliveryOf = project => {
    const data = workspaceData[project.id], deadline = getProjectDeadline(project), open = !["done", "unscheduled"].includes(deadline.state), n = deadline.days;
    const calendar = calendarDate(data.deadlineDate, data.deadlineTime), counted = open && (deadline.state === "overdue" ? n < 0 && "date.overdueBig" : n > 0 && "date.leftBig");
    return { deadline, short: open && deadline.state !== "overdue" && n > 0 ? t("date.left", { n }) : deadline.short, big: counted ? t(counted, { n: Math.abs(n) }) : `<b class="is-words">${e(deadline.short)}</b>`, date: open ? calendar : "",
      figure: counted ? t(n < 0 ? "case.dueLateFig" : "case.leftFig", { n: Math.abs(n) }) : `<b class="is-words">${e(open ? t("case.dueDelivery", { day: deadline.short }) : deadline.short)}</b>`,
      tier: deadline.state === "overdue" ? "urgent" : deadline.state === "today" ? "attention" : "normal", note: open ? calendar : deadline.state === "done" ? deadline.detail : t("case.delivery") };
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
  const caseMarksHTML = marks => marks.map(item => stateWord(item.kind, e(item.text).replace(/ (\d+)$/, " <b>$1</b>"), { mark: true })).join(""); // the count in white, the word in its colour
  // What the marks cannot say: a case paused, prepared, with changes. 「有逾期任務」「期限接近」「進行中」 are already on the line.
  function caseState(project, marks) {
    const data = workspaceData[project.id], { state, stateId } = getProjectSnapshot(project);
    return marks.length && !summary(data).changed && data.lifecycle === "active" || ["near", "nearTask", "lateTask", "doing"].includes(stateId) ? "" : state;
  }
  const requiredTag = data => { const { done, total } = progress(data); return total ? `<span class="d-required">${t("case.required", { done, total })}</span>` : ""; };
  // 案件列表: a case is one group. Its head has the fold, name and 交付目標, its states, 必要事項 and how long is left; its tasks are the rows under it.
  function portfolioList() {
    if (workspaceUnreadable) return unreadableCard();
    const reader = mapStatusReader(), projects = casesInOrder(reader).filter(project => !uiState.focusProjectId || project.id === uiState.focusProjectId);
    if (!projects.length) return noCasesPage(t("case.none"), t("case.noneText"));
    return `<div class="d-portfolio-list">${projects.map(project => {
      const data = workspaceData[project.id], count = data.tasks.filter(task => !isCancelled(task)).length;
      const folded = typeof caseFold()[project.id] === "boolean" ? caseFold()[project.id] : projects.length > 1 && count > 12;
      const marks = caseMarks(project, reader), { big, tier, note } = deliveryOf(project), state = caseState(project, marks);
      const goal = data.goal.title && data.goal.title !== project.name ? data.goal.title : "";
      return `<section class="d-portfolio-project v-pn${folded ? " is-folded" : ""}" data-mobile-case="${e(project.id)}"><div class="d-case-head">${count ? `<button type="button" class="d-case-fold" data-delivery-action="fold-case" data-project="${e(project.id)}" data-count="${count}" aria-expanded="${!folded}" aria-label="${tx(folded ? "case.unfold" : "case.fold", { name: project.name, n: count })}">${folded ? openIcon : foldIcon}</button>` : '<span class="d-case-fold" aria-hidden="true"></span>'}<button type="button" class="d-project-link" data-open-project="${e(project.id)}"><span class="d-case-name"><strong>${e(project.name)}</strong>${goal ? `<small class="d-case-goal">${e(goal)}</small>` : ""}</span>${marks.length ? `<span class="d-case-marks">${caseMarksHTML(marks)}</span>` : ""}${state ? `<span class="d-case-state">${e(state)}</span>` : ""}${requiredTag(data)}<span class="d-case-days" data-tier="${tier}"><span>${big}</span><small>${e(note)}</small></span></button></div><div class="d-case-works">${workRows(project, children(data), reader) || emptyLine(t("case.noTasks"), data.lifecycle === "active" ? action(t("do.addTask"), "home-first", "", `data-project="${e(project.id)}"`) : "")}</div></section>`;
    }).join("")}</div>`;
  }
// i18n:end
  renderMobileOverview = function() { leavePage(); mobileOverview.innerHTML = portfolioList(); };
  renderList = function() {
    leavePage();
    listView.lang = i18n.lang;
    if (uiState.view === "mine") { listView.innerHTML = myWorkHome(); drawHomeLines(); return; }
    if (uiState.view === "cases") { listView.innerHTML = portfolioList(); return; } // same case list the phone shows
    const projects = uiState.focusProjectId ? getPortfolioProjects().filter(project => project.id === uiState.focusProjectId) : getPortfolioProjects();
    if (!projects.length) { listView.innerHTML = workspaceUnreadable ? unreadableCard() : noCasesPage(t("tl.none"), t("tl.noneCases")); return; }
    listView.innerHTML = workTimeline.render(projects); // 完整紀錄 is in its right-hand panel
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
          type:"event", kind:t("panel.event"), title:item.title, context:[dayLabel(item.date, item.time),work?.title,item.place].filter(Boolean).join(" · ")});
      }
      for (const task of workspaceData[project.id].tasks) {
        if (isCancelled(task)) continue;
        for (const milestone of task.milestones || []) {
          if (milestone.actualDate) continue;
          const due = getDueMeta(milestone.committedDate || milestone.plannedDate);
          if (!["overdue", "today", "soon"].includes(due.state)) continue;
          items.push({ priority: due.state === "overdue" ? 0 : 1, dueAt: due.dueAt, days: due.days, late: due.state === "overdue", projectId: project.id, tab: "board", recordId: task.id, milestoneId: milestone.id, type: "milestone", kind: t("panel.milestone"), title: milestone.title, context: `${task.title} / ${due.both} / ${t(milestone.committedDate ? "panel.committed" : "panel.planned")}` });
        }
      }
    }
    items.push(...attentionTaskItems());
    return items.filter(item => !["completed", "archived"].includes(workspaceData[item.projectId]?.lifecycle)).sort((a, b) => a.priority - b.priority || a.dueAt - b.dueAt);
  };

  function appointmentRow(item, work, projectId, context) {
    const when = dayLabel(item.date, item.time);
    const detail = [when, item.place, context, item.status === "scheduled" && item.date < localISODate() && t("over.noResult"), item.status === "held" && t("over.held"), item.status === "cancelled" && t("over.cancelled")].filter(Boolean).join(" · ");
    return twoLine({ kind: item.status === "cancelled" ? "cancelled" : "doing", name: item.title, note: e(detail), attrs: `data-delivery-action="appointment" data-project="${e(projectId)}" data-work="${e(work?.id || "")}" data-item="${e(item.id)}"`, cls: "d-context-link" });
  }

  function agenda(project, data) {
    const upcoming = [], past = [];
    const works = new Map(data.tasks.map(work => [work.id,work]));
    for (const item of data.appointments) {
      const work = works.get(item.taskId);
      const html = appointmentRow(item, work, project.id, work?.title || t("over.wholeCase"));
      (item.status === "scheduled" && item.date >= localISODate() ? upcoming : past).push({date:item.date, time:item.time || "", html});
    }
    {
      for (const work of data.tasks.filter(work => !isCancelled(work))) for (const item of work.milestones) {
        if (item.actualDate) continue;
        const date = item.committedDate || item.plannedDate;
        const when = date ? t(item.committedDate ? "over.committed" : "over.planned", { day: getDueMeta(date).state === "overdue" ? dueLabel(date) : dayLabel(date) }) : t("over.dateOpen");
        upcoming.push({date:date || "9999", time:"", html:twoLine({ kind: date && getDueMeta(date).state === "overdue" ? "late" : "doing", name: item.title, note: e([when, work.title, workPeople(work)].filter(Boolean).join(" · ")), attrs: `data-delivery-action="open-milestone" data-work="${e(work.id)}" data-item="${e(item.id)}"`, cls: "d-context-link" })});
      }
    }
    const byTime = (a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
    const old = past.length ? `<details><summary>${t("over.pastEvents", { n: past.length })}</summary>${past.sort((a,b)=>byTime(b,a)).map(row=>row.html).join("")}</details>` : "";
    if (!upcoming.length && !past.length) return ""; // nothing yet: one key among those at the end, not an empty part
    return sectionHTML(t("over.agenda"), upcoming.sort(byTime).map(row=>row.html).join("") + old, { cls: "d-agenda", actions: addKey(t("over.addEvent"), 'data-delivery-action="appointment" data-work=""') });
  }

// i18n:start
  // The state of one exchange beside the task list, in the words of its row on home.
  function briefMark(request, brief, today) {
    const due = brief.check ? "" : brief.waiting ? brief.late : brief.day, [text, tone] = homeTag(brief.late && brief.late < today ? brief.late : due, today);
    const mark = tone === "is-overdue" ? ["late", text] : brief.waiting ? ["waiting", waitsFor(brief)] : tone === "is-today" ? ["today", text] : requestWaitsOnMe(request, brief) ? [brief.check ? "check" : "supply", t(brief.check ? "state.check" : "state.supply")] : null;
    return mark && { kind: mark[0], text: mark[1], html: stateTag(mark[0], e(mark[1]), "state", ` title="${e(mark[1])}"`) };
  }
  // The task itself is late and what it is about has no late day of its own: the row says so, and no second row does.
  function heldToTask(brief, task, today) {
    const late = dueInfo(task).overdue ? normalizeDateValue(task.due) : "";
    if (!late || brief.late && brief.late < today || dueInfo({ due: brief.check ? "" : brief.day, status: "queue" }).overdue) return brief;
    return { ...brief, late, detail: [brief.detail, t("row.taskPassed", { day: dayLabel(late) })].filter(Boolean).join(" · ") };
  }
  // One exchange beside the task list: the same row as on home. There is no button, so what I have to do is in the label or begins the line.
  // kind and label: its state (the mark in front, the word after the name); note is HTML.
  const needRow = (kind, label, title, note, attrs) => twoLine({ kind: kind || "doing", name: title, words: label ? stateWord(kind, e(label), { title: label }) : "", note, attrs, cls: "d-context-link" });
  function briefRow(task, request, brief, today) {
    const mark = briefMark(request, brief, today), label = mark?.text || "", line = brief.waiting ? waitingRow({ ...brief, whom: waitsFor(brief), label, places: [task.title] }) : askRow({ ...brief, label, kinds: [mark?.kind], places: [task.title] });
    return needRow(mark?.kind, label, brief.title, waitingNoteHTML(line), `data-delivery-action="${brief.route === "round-reply" ? "round-reply" : "open-request"}" ${brief.roundId ? 'data-round="' + e(brief.roundId) + '"' : ""} data-work="${e(task.id)}" data-item="${e(request.id)}"${brief.rowId ? ' data-row="' + e(brief.rowId) + '"' : ""}`);
  }
  function overview(project, data) {
    const s = summary(data);
    const today = localISODate();
    const folded = new Set(todayRows(project.id).folded.map(({ row }) => row.briefKey));
    const coordination = data.tasks.filter(taskOpen).flatMap(task =>
      outstandingRequests(data, task).flatMap(request => requestBriefs(data, task, request, today).filter(brief => !folded.has(briefKey(task, request, brief))).map(brief => ({task, request, brief: heldToTask(brief, task, today)})))).map((item, index) => ({ ...item, rank: [mapKinds.indexOf(briefMark(item.request, item.brief, today)?.kind), index] })).sort((a, b) => (a.rank[0] + 99) % 99 - (b.rank[0] + 99) % 99 || a.rank[1] - b.rank[1]); // the most pressing first, as everywhere
    const spoken = new Set(coordination.flatMap(({task, brief}) => [task.id, brief.sourceLate && brief.sourceId])), overdue = s.overdue.filter(task => !spoken.has(task.id)).sort((a, b) => dueInfo(a).dueAt - dueInfo(b).dueAt); // late, and said by a row of its own exchange
    const risks = data.tasks.map(task => dependencyRows(data,task,true)).join("");
    const needsAttention = !frozenCase(data) && (risks || coordination.length || s.issues.length || overdue.length || s.changed);
    const canDeliver = data.tasks.length > 0 && !s.incomplete.length && !s.changed;
    const events = agenda(project, data), said = data.tasks.length || data.lifecycle !== "active" ? [data.origin && `<p>${tx("over.extended", { name: originName(data) })}</p>`, data.goal.criteria && `<p>${tx("over.criteria", { text: data.goal.criteria })}</p>`, data.goal.acceptedAt && `<p>${t("over.deliveredOn", { day: dayLabel(data.goal.acceptedAt.slice(0, 10)) })}</p>`].filter(Boolean).join("") : "";
    const count = overdue.length + coordination.length, small = data.tasks.reduce((sum, task) => sum + (task.checklist?.length || 0), 0);
    return `<div class="project-surface d-overview">
      ${small ? `<section class="d-legacy-note"><p>${t("over.legacy", { n: small })}</p>${action(t("over.merge"), "merge-legacy")}</section>` : ""}
      <div class="ov"><div class="ov-main">${sectionHTML(t("over.tasks"), workRows(project, children(data), mapStatusReader()) ? `<div class="tl0">${workRows(project, children(data), mapStatusReader())}</div>` : `<div class="empty"><p>${t("case.noTasks")}</p>${data.origin ? "<p>" + tx("over.extended", { name: originName(data) }) + "</p>" : ""}${data.goal.criteria ? "<p>" + tx("over.criteria", { text: data.goal.criteria }) + "</p>" : ""}<div class="d-actions">${data.lifecycle === "active" ? action(ic("plus", "sm") + t("do.addFirst"), "create", "", 'data-primary="true"') : ""}${data.lifecycle === "active" && data.appointments.some(item => item.status === "held") ? action(t("over.deliver"), "accept-goal") : ""}</div></div>`, { n: data.tasks.filter(task => !isCancelled(task)).length || "", actions: data.tasks.length && data.lifecycle === "active" ? addKey(t("do.addTask"), 'data-delivery-action="create" data-work=""').replace('class="ad"', 'class="ad is-phone-add"') : "" })}
        ${said ? `<div class="d-goal-summary">${said}</div>` : ""}</div>
      <aside class="d-side">
        ${needsAttention ? sectionHTML(t("over.needs"), `${risks}
          ${overdue.map(task => needRow("late", dueLabel(task.due, task.dueTime), task.title, tx("over.wasDue", { day: calendarDate(task.due) }), `data-delivery-action="open" data-work="${e(task.id)}"`)).join("")}
          ${coordination.map(({task, request, brief}) => briefRow(task, request, brief, today)).join("")}
          ${s.changed ? `<p class="empty">${t("over.reopened")}</p>` : ""}${s.issues.length ? `<div class="adds">${addKey(t("over.openIssues", { n: s.issues.length }), 'data-delivery-action="issues" data-work=""', "issue")}</div>` : ""}`, { cls: "d-attention", n: count || "" }) : ""}
        ${events}
        ${data.activity.length ? sectionHTML(t("over.recent"), `<div data-recent>${recentRecords(data)}</div>`, { cls: "d-recent" }) : ""}
        ${data.tasks.length || data.lifecycle !== "active" || !events ? `<div class="adds">${events ? "" : addKey(t("over.addEvent"), 'data-delivery-action="appointment" data-work=""')}${data.tasks.length || data.lifecycle !== "active" ? addKey(t("case.setGoal"), 'data-delivery-action="goal" data-work=""') + addKey(t("over.extend"), 'data-delivery-action="extend-case" data-work=""') + (data.lifecycle === "completed" || canDeliver ? addKey(t(data.lifecycle === "completed" ? "over.reopenCase" : "over.deliver"), 'data-delivery-action="accept-goal" data-work=""', data.lifecycle === "completed" ? "undo" : "done") : "") : ""}</div>` : ""}
      </aside></div>
      ${(data.goal.history || []).some(entry => entry.action === "accept") ? `<details><summary>${t("over.deliveries")}</summary>${data.goal.history.filter(entry => entry.action === "accept").map(entry => `<p>${dateLabel(entry.date || entry.at.slice(0,10))} · ${e(entry.recipient || t("over.noRecipient"))} · ${e(i18n.constant(entry.result))}</p>${(entry.artifacts || []).map(ref => {
        const version = documentModel.find(ref.documentId)?.versions.find(v => v.id === ref.versionId);
        if (version?.blobId) return `<button type="button" class="d-action" data-workspace-action="open-file" data-file="${e(ref.documentId)}" data-version="${e(ref.versionId)}">${e(ref.name)} ${ic("out", "sm")}</button>`;
        return safeURL(version?.url) ? `<a href="${e(version.url)}" target="_blank" rel="noopener noreferrer">${e(ref.name)} ${ic("out", "sm")}</a>` : e(ref.name);
      }).join("")}`).join("")}</details>` : ""}
    </div>`;
  }
  const recentRecords = data => data.activity.slice(0, 4).map(item => `<p><small>${e([item.at ? whenOf(item) : dayLabel(item.date), meShown(item.actor)].filter(Boolean).join(" · "))}</small><br>${e(activityLabel(data, item))}</p>`).join("");
  // 任務板: what it looks like and how a card is picked up is board.js; which form a move opens, and why one cannot be made, is movePlan below.
  renderProjectBoard = function(project, data) {
    const selected = data.tasks.find(task => task.id === uiState.focusRecordId);
    return selected ? workDetail(project, data, selected) : board.html(project, data);
  };
// i18n:end
  const oldRoom = renderProjectRoom;
  renderProjectOverview = overview;
  renderProjectRoom = function() {
    const data = workspaceData[uiState.projectId];
    if (!data) return;
    leavePage(); normalize(data);
    // The same task drawn again: one is where one was. (The time strip measures itself on its way in, when the page is short for a moment, and the browser would move up.)
    const stay = road && road.id === uiState.focusRecordId && [projectRoomContent.scrollTop, scrollY];
    oldRoom(); caseOrder = null;
    if (stay) { if (projectRoomContent.scrollTop !== stay[0]) projectRoomContent.scrollTop = stay[0]; if (scrollY !== stay[1]) window.scrollTo({ top: stay[1], behavior: "instant" }); } board.drawn();
    const selected = uiState.projectTab === "board" && data.tasks.find(task => task.id === uiState.focusRecordId);
    projectRoom.classList.toggle("reading-work",Boolean(selected));
    if (selected) {
      const copy = projectRoomHeader.querySelector(".project-heading-copy");
      // Case › parent tasks (outermost first) › this task. On a phone only the nearest parent is shown.
      const ancestors = []; for (let up = data.tasks.find(work => work.id === selected.parentId); up && ancestors.length < 12; up = data.tasks.find(work => work.id === up.parentId)) ancestors.unshift(up);
      projectRoomHeader.querySelector(".tk-acts")?.remove();
      const name = getProject(uiState.projectId).name, slash = '<span class="d-trail-sep" aria-hidden="true">/</span>';
      const trail = ancestors.map((up, index) => `<span class="d-trail-step${index < ancestors.length - 1 ? " d-trail-far" : ""}">${slash}<button type="button" class="d-trail-link" data-delivery-action="open" data-project="${e(uiState.projectId)}" data-work="${e(up.id)}">${e(up.title)}</button></span>`).join("");
const keys = data.lifecycle !== "active" ? "" : `<span class="tk-acts">${selected.status === "done" || isCancelled(selected) ? "" : `<button type="button" class="v-btn" data-delivery-action="progress" data-work="${e(selected.id)}">${t("task.update")}</button><button type="button" class="v-btn" data-delivery-action="edit" data-work="${e(selected.id)}">${t("do.edit")}</button>`}${partItems("task", data, selected).length ? partMenu("task", selected.id, t("row.more", { name: selected.title })) : ""}</span>`;
      copy.innerHTML = `<nav class="d-trail" aria-label="${t("task.trail")}"><button type="button" class="d-trail-all" data-action="case-list" title="${t("case.toCases")}">${t("nav.cases")}</button><span class="d-trail-sep d-trail-all" aria-hidden="true">/</span><button type="button" class="d-case-link" data-project-tab="overview" title="${t("task.toCase")}" aria-label="${tx("task.toCaseOf", { name })}">${e(name)}</button>${trail}</nav>`; copy.insertAdjacentHTML("afterend", keys);
      projectRoomHeader.querySelector(".project-heading-status")?.remove();
    }
    const back = projectRoomHeader.querySelector(".project-back");
    if (selected && back) {
      const parentWork = data.tasks.find(work => work.id === selected.parentId);
      delete back.dataset.action;
      back.dataset.deliveryAction = "work-up";
      back.dataset.work = selected.id;
      back.title = history.state?.fromWork?.timelineOrigin ? t("mob.toTimeline") : history.state?.fromWork?.listOrigin ? t("mob.toListItem") : parentWork ? t("mob.toParent", { name: parentWork.title }) : t("mob.toTasks");
      back.setAttribute("aria-label", back.title);
      const from = history.state?.fromWork;
      if (from?.listOrigin) {
        const parent = data.tasks.find(work=>work.id===from.work);
        const request = parent?.requests.find(req=>req.id===from.listOrigin.request);
        const item = request?.items?.find(row=>row.id===from.listOrigin.row);
        back.innerHTML = backIcon + " " + t("mob.toList");
        back.title = item ? t("task.backToRow", { task: parent.title, item: item.title }) : t("mob.toListItem");
        back.setAttribute("aria-label",back.title);
        back.classList.add("d-timeline-back");
        if (item) projectRoomHeader.querySelector(".project-heading-copy").insertAdjacentHTML("beforeend",
          `<div class="rl-origin">${tx("task.cameFrom", { path: [parent.title, i18n.constant(request.title), item.title].join(" / ") })}</div>`);
      }
      if (history.state?.fromWork?.timelineOrigin) { back.innerHTML = backIcon + " " + t("mob.toTimeline"); back.classList.add("d-timeline-back"); }
    }
    const project = getProject(uiState.projectId), status = projectRoomHeader.querySelector(".project-heading-status");
    projectRoom.lang = projectRoomHeader.lang = projectTabs.lang = i18n.lang;
    // The summary is the same on every tab, so the tabs under it never jump: 交付目標 and the states at the left; at the right what is late, then how long is left.
    if (status) {
      const marks = caseMarks(project), late = marks.find(item => item.kind === "late"), rest = marks.filter(item => item !== late), { big, note, tier } = deliveryOf(project), state = caseState(project, marks), goal = data.goal.title && data.goal.title !== project.name ? data.goal.title : "";
      status.innerHTML = `<div class="project-case-line"><p class="project-goal" title="${e(goal)}"><small>${t("case.goal")}</small> <b>${e(goal || t("case.goalSame"))}</b></p><div class="project-status-line"><span class="is-said">${e([getProjectSnapshot(project).state, late?.text].filter(Boolean).join(" · "))}</span>${rest.length ? `<span class="d-case-marks">${caseMarksHTML(rest)}</span>` : ""}${state ? `<span class="d-case-state">${e(state)}</span>` : ""}${requiredTag(data) || `<span class="d-required">${t("case.requiredNone")}</span>`}</div></div>
        <div class="project-figures">${late ? `<p class="figure" data-tier="urgent"><span>${t("case.lateFig", { n: late.count })}</span><small>${late.days ? t("case.lateMost", { n: late.days }) : t("case.lateToday")}</small></p>` : ""}
          <div class="project-deadline-control" data-state="${tier === "urgent" ? "overdue" : tier === "attention" ? "today" : "calm"}"><p class="figure" data-tier="${tier}"><strong>${big}</strong><small>${e(note)}</small></p><button type="button" data-action="open-project-schedule">${t("case.moveDue")}</button></div></div>`;
    }
    if (selected) taskRoad.mount(projectRoomContent.querySelector(".road"));
    // 「新增任務」 stands at the right end of the tabs, the same place on every tab of a case (the tabs scroll by themselves where there is no room, it stays).
    if (!selected && data.lifecycle === "active") projectTabs.insertAdjacentHTML("beforeend", `<span class="tac" role="presentation">${uiState.projectTab === "timeline" ? workTimeline.addKey() : ""}${action(ic("plus", "sm") + t("do.addTask"), "create")}</span>`);
    syncTopCounts(); // the scope tag on 今日／問題 depends on being inside a case
  };
// i18n:start
  // Why a step cannot be taken yet stands beside it in the list, before it is chosen.
  const statusOptions = (data, task) => boardColumns.map(column => `<option value="${column.id}" ${column.id === task.status ? "selected" : ""} data-hint="${e(column.id === task.status ? "" : movePlan(data, task, column.id).no || "")}">${statusWord(column.id)}</option>`).join("");
  // ---- 任務頁 (design/v3/spec-task.md). The task seen close up on the map: a line comes in from what has to be done first, parts into one strand for each thing there is
  // to do, and runs together again in 完成這項 and the delivery. Every strand is a row one works in; task-road.js only draws the lines between them.
  // `road` is what one has open on this visit. It is made up on the way in (leavePage drops it), so nothing changes place while one works.
  let road = null;
  const look = kind => stateLook(kind).slice(2), strandDone = strand => strand.s === "done", strandLive = strand => strand.s !== "cancel";
  const strandsIn = strand => [strand, ...(strand.kids || []).flatMap(strandsIn)];
  const strandAct = (label, name, work, more = "") => ({ label, attrs: `data-delivery-action="${name}" data-work="${e(work)}" ${more}` });
  // A button that opens a menu of its own part (partItems): 「⋯」 of a row, 「＋」 of a section. `key` finds the new one after the page is redrawn.
  const partMenu = (part, id, label, more = "", { look = "ib", text = "", key = part } = {}) => `<button type="button" class="${look}" data-delivery-action="part-menu" data-part="${part}" data-work="${e(id)}" data-menu-key="${e(key)}" ${more}${text ? "" : ` aria-label="${e(label)}" title="${e(label)}"`} aria-haspopup="menu" aria-expanded="false">${text || ic("more")}</button>`;
  // The state in words after a name; with its mark where no point beside it has one (a second state, or no point at all).
  const said_ = (kind, words, mark = false) => words ? stateWord(kind, e(words), { mark, title: words }) : "";
  const keyOf = (act, first = false) => act ? `<button type="button" class="v-btn act${first ? " is-pri" : ""}" ${act.attrs}>${e(act.label)}</button>` : "";

  // A sub-task as a strand: its state is the one every other page gives it.
  function taskStrand(project, data, work, reader) {
    const kids = children(data, work.id), open = rowOpen(work), light = isLight(data, work), mark = taskMark(reader, project, work, kids.length > 0 && !open), asg = assignmentOf(work), offers = rowActions(data, work);
    const kind = mark?.kind || work.status, s = look(kind), first = mark && reader.of(project, work)[0], due = normalizeDateValue(work.due), others = mark?.summed ? [] : mark?.others || [], day = due || handInOnly(work, mark), fresh = isFresh(work);
    const act = s === "done" || s === "cancel" || frozenCase(data) ? null : light ? strandAct(t("do.finish"), "home-step", work.parentId, `data-item="${e(work.id)}" data-project="${e(project.id)}"`)
      : reviewable(asg) ? strandAct(t("do.checkIn"), "home-check", work.id, `data-item="${e(asg.id)}" data-round="${e(asg.rounds.at(-1).id)}"`)
      : asg && ["waiting", "revise"].includes(asg.state) ? strandAct(t("do.receive"), "home-receive", work.id, `data-item="${e(asg.id)}"`)
      : mark?.kind === "confirm" ? strandAct(t("say.confirmDone"), "complete", work.id) : strandAct(t("do.open"), "open", work.id);
    return { id: work.id, work, kind, s, light, words: mark ? markWords(mark) : said_(kind, isCancelled(work) || work.status === "review" ? statusWord(work.status) : ""), word: mark?.text || "", days: mark?.kind === "late" && !mark.summed ? first?.days || 0 : 0, others, title: work.title,
      note: fresh ? "" : [mark?.summed && mark.rest.length ? t("row.thisOne", { what: mark.rest.join(t("list.comma")) }) : "", belowText(data, work), listProgressText(data, work), rowFacts(work, data, mark), summary(data, work).changed && !frozenCase(data) && t("row.changed")].filter(Boolean).join(" · "),
      about: workMeta(work, data, { calendar: true }), date: s === "done" || s === "cancel" || !day || s === "today" && getDueMeta(day).days === 0 ? "" : calendarDate(day, work.dueTime), act,
      name: `data-delivery-action="open" data-project="${e(project.id)}" data-work="${e(work.id)}"`, attrs: `data-work-row="${e(work.id)}"`, cls: `d-tree-row${light ? " is-light" : ""}`, required: work.required !== false,
      more: offers.length ? `<button type="button" class="ib" data-delivery-action="row-menu" data-work="${e(work.id)}" data-project="${e(project.id)}" aria-label="${tx("row.more", { name: work.title })}" title="${t("row.moreTip")}" aria-haspopup="menu" aria-expanded="false">${ic("more")}</button>` : "",
      kids: kids.map(kid => taskStrand(project, data, kid, reader)), open, fold: kids.length ? `data-delivery-action="expand" data-tree="row" data-work="${e(work.id)}"` : "" };
  }
  // One exchange as a strand. What is next is its one button; every round is a line under it, when it is opened.
  function requestStrand(data, task, request) {
    const inbound = request.direction === "inbound", closed = closedRequest(request), of = `data-item="${e(request.id)}"`, today = localISODate(), state = roundWords(request, request.state, request.person);
    const brief = !closed && taskOpen(task) && !frozenCase(data) && requestOutstanding(data, request) && requestBriefs(data, task, request, today)[0], mark = brief && briefMark(request, brief, today);
    const kind = request.state === "accepted" ? "done" : request.state === "cancelled" ? "cancelled" : mark ? mark.kind : ["waiting", "revise"].includes(request.state) && (inbound || request.state === "waiting") ? "waiting" : request.state === "revise" ? "supply" : "queue", s = look(kind), word = s === "done" || s === "queue" ? "" : mark?.text || state;
    const due = normalizeDateValue(inbound ? request.due : request.expectedDate || request.due), follow = !closed && normalizeDateValue(request.followOn), rounds = roundLines(data, request);
    const act = closed || frozenCase(data) ? null : inbound && request.state === "preparing" ? strandAct(t("do.asked"), "send", task.id, of) : inbound ? strandAct(t(request.state === "revise" ? "task.receiveMore" : "do.receive"), "reply", task.id, of) : request.state === "waiting" ? strandAct(t("do.reply"), "reply", task.id, of) : strandAct(t("do.sent"), "send", task.id, of);
    return { id: request.id, kind, s, word, words: said_(kind, word), days: mark?.kind === "late" ? Math.abs(dueInfo({ due: brief.late || brief.day, status: "queue" }).days) : 0, title: request.title,
      note: [state !== word && !mark?.text?.includes(state) && s !== "done" && state, !word.includes(request.person) && t(inbound ? "row.askedOf" : "row.givenTo", { name: request.person }), request.rounds?.length > 1 && t("task.round", { n: request.rounds.length }), follow && (follow === today ? t("row.followToday") : t("row.followOn", { day: dayLabel(follow) }))].filter(Boolean).join(" · "),
      about: [request.criteria, request.reply && t("task.lastReply", { text: i18n.constant(request.reply) })].filter(Boolean).join(" · "), date: s === "today" || closed || !due ? "" : calendarDate(due), act, attrs: `data-request-id="${e(request.id)}"`,
      more: partItems("request", data, task, { item: request.id }).length ? partMenu("request", task.id, t("row.more", { name: request.title }), of, { key: "request/" + request.id }) : "", rounds, name: rounds.length ? `data-road="rounds" data-strand-of="${e(request.id)}"` : frozenCase(data) ? "disabled" : `data-delivery-action="edit-request" data-work="${e(task.id)}" ${of}` };
  }
  // Every round of an exchange in the order it went: sent or asked for, what came back, and what is still expected. The marks are those of the time line.
  function roundLines(data, request) {
    const inbound = request.direction === "inbound", lines = [], add = (day, kind, words, refs = []) => lines.push({ day: normalizeDateValue(day), kind, words, refs });
    (request.rounds || []).forEach((round, index) => {
      const n = t("task.round", { n: index + 1 }), who = round.person || request.person, note = i18n.constant(round.note || ""), reply = i18n.constant(round.reply || "");
      if (round.sentDate) add(round.sentDate, "", [n, t(inbound ? "task.asked" : "task.sentTo", { name: who }), !round.receivedDate && note].filter(Boolean).join(" · "), inbound ? [] : round.artifacts);
      if (round.receivedDate) add(round.receivedDate, "", [n, t("task.cameFromWho", { name: who }), note].filter(Boolean).join(" · "), round.artifacts);
      if (round.repliedAt || ["accepted", "revise", "cancelled"].includes(round.state)) add(round.replyDate || (round.repliedAt ? localISODate(new Date(round.repliedAt)) : round.receivedDate || ""), round.state === "revise" ? "u" : round.state === "accepted" ? "d" : "", [roundWords(request, round.state, who), reply].filter(Boolean).join(" · "));
    });
    const next = !closedRequest(request) && ["waiting", "revise"].includes(request.state) && (request.followOn || (inbound ? request.due : request.expectedDate) || request.due);
    if (next) add(next, "o", t(inbound ? "task.expectIn" : "task.expectReply"));
    // What exactly was asked, and an answer no round has kept: a finger cannot hover for them, so they are lines too.
    const reply = i18n.constant(request.reply || ""); if (reply && !lines.some(line => line.words.includes(reply))) add("", "", t("task.lastReply", { text: reply }));
    if (request.criteria) lines.unshift({ day: "", kind: "", words: t("task.spec", { text: request.criteria }), refs: [] });
    return lines;
  }
  const roundsHTML = (data, lines, lv = 0) => `<ol class="rd" style="--lv:${lv}">${lines.map(line => `<li><time>${line.day ? e(calendarDate(line.day)) : ""}</time><i class="${line.kind}"></i><span>${e(line.words)}${line.refs?.length ? " " + line.refs.map(ref => lists.refButton(data, ref)).join(" ") : ""}</span></li>`).join("")}</ol>`;

  // What was handed in for the whole task, while it waits for my word and after. Before anything came in there is no strand: whom one waits for is said at the task itself.
  function resultStrand(data, task) {
    const asg = assignmentOf(task), round = asg?.rounds.at(-1), output = lists.workResult(task), waiting = task.reviewRounds.findLast(item => item.state === "waiting"), of = asg && `data-item="${e(asg.id)}" data-round="${e(round?.id || "")}"`, rounds = asg ? roundLines(data, { ...asg, followOn: "", due: "", expectedDate: "", reply: "", criteria: "" }) : [];
    const base = { id: "result", name: rounds.length ? 'data-road="rounds" data-strand-of="result"' : `data-delivery-action="list-output" data-work="${e(task.id)}"`, rounds, docs: output?.refs?.map(ref => lists.refButton(data, ref, task.title + " / " + t("item.result"))).join(" ") || "" };
    if (reviewable(asg)) return { ...base, kind: "check", s: "check", word: t("state.check"), title: [t("item.result"), versionInBrief(round.artifacts)].filter(Boolean).join(" · "), note: [t("row.handedIn", { name: round.person || asg.person, version: "" }).split(/[，,、]/)[0], round.receivedDate && t("row.received", { day: dayLabel(round.receivedDate) }), round.artifacts?.length && t("rec.docs", { n: round.artifacts.length }), i18n.constant(round.note || "")].filter(Boolean).join(" · "),
      act: strandAct(t("do.checkIn"), "home-check", task.id, of), second: strandAct(t("task.sendBack"), "home-check", task.id, of + ' data-result="revise"') };
    if (task.status === "review") return { ...base, kind: "check", s: "check", word: t("state.check"), title: waiting?.request || t("task.toReview"), note: waiting ? [waiting.person, waiting.expectedDate && t("row.expected", { day: dayLabel(waiting.expectedDate) })].filter(Boolean).join(" · ") : t("task.noHandIn"),
      act: strandAct(t("say.confirmDone"), "complete", task.id), second: strandAct(t("task.sendBack"), "return", task.id) };
    if (!output) return null;
    const came = output.receivedDate ? t("row.received", { day: dayLabel(output.receivedDate) }) : output.at ? t("item.loggedOn", { day: dayLabel(localISODate(new Date(output.at))) }) : "";
    return { ...base, kind: "done", s: "done", word: "", title: t("item.result"), note: [came, i18n.constant(output.note || "")].filter(Boolean).join(" · "), more: taskOpen(task) && !frozenCase(data) ? partMenu("result", task.id, t("row.more", { name: t("item.result") })) : "" };
  }
  function strandGroups(project, data, task, reader) {
    const groups = [], result = resultStrand(data, task), kids = children(data, task.id), people = task.requests.filter(request => !request.items && !request.assignment), open = data.lifecycle === "active" && !isCancelled(task);
    if (result) groups.push({ id: "result", kind: "result", name: t("item.result"), items: [result] });
    if (kids.length || road.form === "subs") groups.push({ id: "subs", kind: "subs", name: t("row.subs"), items: kids.map(kid => taskStrand(project, data, kid, reader)), plus: open && t("do.addSub"), form: true });
    if (task.checklist?.length) groups.push({ id: "legacy", kind: "legacy", name: t("task.legacy"), items: task.checklist.map(step => ({ id: step.id, kind: step.done ? "done" : "queue", s: step.done ? "done" : "queue", word: "", title: step.title, note: "", date: step.due ? dayLabel(step.due) : "", name: "disabled", extra: true })), button: open && strandAct(t("over.merge"), "merge-legacy", task.id) });
    for (const request of task.requests.filter(item => item.items)) groups.push(lists.strands(data, task, request, open));
    if (people.length) groups.push({ id: "people", kind: "people", name: t("task.people"), items: people.map(request => requestStrand(data, task, request)), plus: open && t("say.addRequest"), plusAttrs: `data-delivery-action="request" data-work="${e(task.id)}"` });
    // On a task that is cancelled, or in a closed case, nothing is late or waited for any more: only what was done still counts.
    const calm = strand => ({ ...strand, ...(strandDone(strand) || !strandLive(strand) ? {} : { kind: "queue", s: "queue", word: "", words: "", days: 0, others: [] }), kids: strand.kids?.map(calm) });
    return isCancelled(task) || frozenCase(data) ? groups.map(group => ({ ...group, items: group.items.map(calm) })) : groups;
  }
  // The one strand that cannot wait longest: late (the longest first), today, to check, to supply, waiting, under way, not begun. Chosen on the way in and never again.
  const strandRank = ["late", "issue", "today", "check", "fix", "wait", "doing", "queue"];
  function leadOf(task, groups) {
    if (["done", "cancelled"].includes(task.status)) return "";
    const tops = groups.filter(group => group.kind !== "legacy").flatMap(group => group.items), result = tops.find(item => item.id === "result" && item.s === "check");
    return result ? "result" : tops.filter(item => strandRank.includes(item.s)).sort((a, b) => strandRank.indexOf(a.s) - strandRank.indexOf(b.s) || (b.days || 0) - (a.days || 0))[0]?.id || "";
  }
  // What the lines are told: how a strand goes in (red: something late is down there) and how it goes on.
  const lineIn = (strand, off) => off && !strandDone(strand) ? "x" : strandDone(strand) ? "d" : strandsIn(strand).some(item => item.s === "late") ? "u" : strand.s === "cancel" ? "x" : strand.s === "wait" ? "w" : "";
  const lineOut = (strand, off) => off || strand.s === "cancel" ? "x" : strandDone(strand) ? "d" : strand.s === "wait" ? "w" : "f";
  const strandPoint = (strand, off) => strand.light ? `<label class="d-tree-check-hit pt"><input type="checkbox" class="d-tree-check" data-delivery-check="${e(strand.id)}" data-work="${e(strand.work.parentId)}" aria-label="${tx("row.finish", { name: strand.title })}" ${strand.s === "done" ? "checked" : ""} ${off ? "disabled" : ""}></label>` : stateDot(strand.kind, { label: strandDone(strand) ? strand.doneWord || t("status.done") : strand.word || statusWord(strand.kind) });
  function strandRow(project, data, strand, off, lv = 0) {
    const rounds = strand.rounds || [], kids = strand.kids || [], open = strand.fold ? strand.open : road.rounds.has(strand.id), tools = strand.work ? doneTools(project.id, strand.work) : "", lead = strand.id === road.lead, more = off ? "" : strand.more || "";
    const below = (rounds.length && open ? roundsHTML(data, rounds, lv) : "") + (kids.length && open ? kids.map(kid => strandRow(project, data, kid, off, lv + 1)).join("") : ""), tip = [strand.title, [strand.word, strand.note, strand.about].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
    const line = `data-strand="${e(strand.id)}" data-in="${lineIn(strand, off)}" data-out="${lineOut(strand, off)}" ${strand.attrs || ""}`, act = off ? null : strand.act;
    const fold = kids.length || rounds.length ? `<button type="button" class="fd" ${strand.fold || `data-road="rounds" data-strand-of="${e(strand.id)}"`} aria-expanded="${open}" aria-label="${tx(open ? "row.fold" : "row.unfold", { name: strand.title })}">${ic("down")}</button>` : "";
    if (lead) {
      const second = strand.others?.length ? said_(strand.others[0].kind, strand.others[0].text, true) : "", top = strand.kind === "late" && strand.days ? t("date.overdueBig", { n: strand.days }) : `<span class="wd2">${e(strand.word || statusWord(strandDone(strand) ? "done" : strand.kind))}</span>`;
      return `<div class="lead0 ${stateLook(strand.kind)}" ${line}${held?.lead ? ` style="min-height:${held.lead}px"` : ""}>${fold}${strandPoint(strand, off)}<div class="a"><span>${top}</span>${second}${strand.date ? `<small>${t("row.due", { day: e(strand.date) })}</small>` : ""}</div><div class="n"><button type="button" class="nm" title="${e(tip)}" ${strand.name}>${e(strand.title)}</button>${(strand.note ? `<small title="${e(tip)}">${e(strand.note)}</small>` : "")}${strand.docs ? `<small class="docs">${strand.docs}</small>` : ""}</div><div class="b">${tools}${keyOf(act, true)}${act ? keyOf(strand.second) : ""}${more}</div></div>${below}`;
    }
    const button = act && (strand.press || !strand.light && ["late", "issue", "today", "check", "fix"].includes(strand.s)) ? keyOf(act) : "", [heldClass, heldStyle] = strand.work ? heldRow(strand.id) : ["", ""];
    return taskRow({ kind: strand.kind, lv, cls: (strand.cls || "") + (tools ? " has-tools" : "") + heldClass, style: heldStyle, attrs: line, fold, dot: strandPoint(strand, off), name: strand.title, open: strand.name, tip, words: strand.words || "", facts: e(strand.note || ""), act: button, date: strand.date || "", more, extra: tools }) + below;
  }
  function strandGroup(project, data, task, group, off) {
    const shut = road.shut.has(group.id), live = group.items.filter(strandLive).filter(item => !item.extra), ready = live.filter(strandDone).length, all = group.items.flatMap(strandsIn);
    const counts = new Map(); for (const item of all) if (strandRank.slice(0, 6).includes(item.s)) counts.set(item.kind, (counts.get(item.kind) || 0) + 1);
    const sums = shut ? `<span class="sts">${[...counts].map(([kind, n]) => stateWord(kind, `${t("state." + kind)} <b>${n}</b>`, { mark: true })).join("")}</span>` : "";
    const strands = shut ? ` data-bits="${e(group.items.map(item => [lineIn(item, off), lineOut(item, off), item.s].join(",")).join(";"))}"` : "", plus = !off && group.plus ? `<button type="button" class="ib" ${group.plusAttrs || `data-road="add" data-group="${e(group.id)}"`} aria-label="${e(group.plus)}" title="${e(group.plus)}">${ic("plus")}</button>` : "";
    const cls = live.length && ready === live.length ? "d" : off ? "x" : group.items.some(item => lineIn(item) === "u") ? "u" : live.length && live.every(item => item.s === "wait" || strandDone(item)) ? "w" : "";
    return `<section class="g${shut ? " shut" : ""}" data-group="${e(group.id)}" data-in="${cls}" data-out="${off ? "x" : cls === "d" ? "d" : "f"}"${strands} ${group.attrs || ""} aria-label="${e(group.name)}"><header><button type="button" class="fd" data-road="fold" data-group="${e(group.id)}" aria-expanded="${!shut}" aria-label="${tx(shut ? "row.unfold" : "row.fold", { name: group.name })}">${ic("down")}</button><h2>${e(group.name)}${live.length && group.kind !== "result" ? ` <i>${ready}/${live.length}</i>` : ""}</h2>${group.note ? `<small title="${e(group.note)}">${e(group.note)}</small>` : ""}${sums}${plus}${!off && group.button ? `${keyOf(group.button)}` : ""}${off ? "" : group.more || ""}</header>${shut ? "" : group.items.map(item => strandRow(project, data, item, off)).join("") + (group.rounds?.length && road.rounds.has(group.id) ? roundsHTML(data, group.rounds) : "")}${road.form === group.id && !shut ? `<div class="nf"><input type="text" class="fi" id="tk-new" maxlength="500" autocomplete="off" placeholder="${t("task.typeName")}" aria-label="${e(group.plus || group.name)}">${group.kind === "subs" ? `<button type="button" class="ad" data-road="more-fields">${t("task.moreFields")}</button>` : ""}</div>` : ""}</section>`;
  }
  // Left: the task itself. What can be changed is pressed; what is not written yet is one line of keys.
  function roadSelf(project, data, task, mark, s, off, fixed) {
    const asg = assignmentOf(task), deadline = normalizeDateValue(task.due), handIn = normalizeDateValue(asg?.due), event = workAppointment(data, task), done = task.status === "done", parent = data.tasks.find(item => item.id === task.parentId);
    const fact = (label, value, attrs) => fixed || !attrs ? `<span class="ft0"><small>${label}</small><span>${value}</span></span>` : `<button type="button" class="ft0" ${attrs}><small>${label}</small><span>${value}</span>${ic("down")}</button>`, edit = name => `data-delivery-action="edit" data-work="${e(task.id)}" data-field="${name}"`;
    const conditions = task.conditions.map(condition => {
      const { source, note } = conditionState(data, task, condition), name = source?.title || t("say.taskGone"), up = source && taskMark(mapStatusReader(), project, source), risk = source && taskOpen(source) && !fixed && (condition.latest || deadline) && (condition.latest || deadline) <= localISODate(), kind = !source ? "cancelled" : up?.kind || source.status, k = look(kind);
      return `<div class="upr ${stateLook(kind)}" data-in="${k === "done" ? "d" : k === "wait" ? "w" : "f"}">${stateDot(kind, { label: up?.text || statusWord(kind) })}${source ? `<button type="button" class="nm" data-delivery-action="open" data-work="${e(source.id)}" title="${e(name)}">${e(name)}</button>` : `<span class="nm">${e(name)}</span>`}${said_(kind, k === "cancel" ? t(source ? "status.cancelled" : "task.gone") : up?.text || "")}<small title="${e(note)}">${risk ? `<b class="k-late">${t("row.dueKindRisk")}</b> · ` : ""}${t({ start: "task.upStart", submit: "task.upSubmit", deliver: "task.upDeliver" }[condition.phase] || "task.upDeliver")}${condition.latest && k !== "done" && k !== "cancel" ? " · " + e(note) : ""}</small>${fixed ? "" : `<button type="button" class="ib" data-delivery-action="remove-condition" data-work="${e(task.id)}" data-item="${e(condition.id)}" aria-label="${tx("task.condOffLabel", { name })}" title="${t("task.condOff")}">${ic("close")}</button>`}</div>`;
    }).join("");
    const states = [mark && said_(mark.kind, mark.text), ...(mark?.others || []).map(item => said_(item.kind, item.text, true)), s.changed && !frozenCase(data) && said_("supply", t("row.changed"), true)].filter(Boolean).join("");
    const when = [deadline && (taskOpen(task) && !fixed ? getDueMeta(deadline, task.dueTime).both : calendarDate(deadline, task.dueTime)), workAppointmentLabel(event)].filter(Boolean).join(" · "), subs = subHint(data, task);
    const cancelled = isCancelled(task) ? `<div class="off" role="status"><b>${e([task.cancelledAt ? t("task.cancelledOn", { day: dayLabel(localISODate(new Date(task.cancelledAt))) }) : t("status.cancelled"), task.cancelReason].filter(Boolean).join(" · "))}</b><p>${t("task.cancelMeans")}</p>${data.lifecycle !== "active" ? "" : isCancelled(parent) ? `<p>${tx("task.parentToo", { name: parent.title })}</p>` : `<button type="button" class="v-btn" data-delivery-action="restore-work" data-work="${e(task.id)}">${ic("undo")}${t("task.restore")}</button>`}</div>` : "";
    const status = fixed ? fact(t("task.status"), statusWord(task.status)) : `<label class="ft0 sel0"><small>${t("task.status")}</small><select data-task-move="${e(task.id)}" aria-label="${t("task.statusLabel")}">${statusOptions(data, task)}</select>${ic("down")}</label>`;
    const waitsIn = asg && ["waiting", "revise"].includes(asg.state) || !asg && !lists.workResult(task) && data.tasks.some(work => work.requests.some(request => request.items?.some(item => item.sourceId === task.id)));
    const adds = fixed ? "" : [waitsIn && addKey(t("do.receive"), asg ? `data-delivery-action="home-receive" data-work="${e(task.id)}" data-item="${e(asg.id)}"` : `data-delivery-action="list-output" data-work="${e(task.id)}"`), !deadline && !event && addKey(t("task.setDue"), edit("due")), !task.criteria && addKey(t("task.writeStandard"), edit("criteria")), !task.detail && !done && addKey(t("task.writeNow"), `data-delivery-action="progress" data-work="${e(task.id)}"`), !task.conditions.length && addKey(t("task.setCondition"), `data-delivery-action="condition" data-work="${e(task.id)}"`)].filter(Boolean).join("");
    const text = (label, words, attrs) => words ? `<div class="wd0"><small>${label}</small>${fixed || !attrs ? `<p>${e(words)}</p>` : `<button type="button" ${attrs}><p>${e(words)}</p></button>`}</div>` : "";
    return `<div class="self"><div class="stick">${conditions ? `<div class="ups"><small>${t("task.conditions")}</small>${conditions}</div>` : ""}
      <h1 id="tk-title" tabindex="-1">${e(task.title)}</h1>${cancelled || `<div class="sf">${states ? `<span class="ft0 own">${states}</span>` : ""}${status}${fact(t("task.who"), e(asg && !["cancelled"].includes(asg.state) ? asg.person : t("task.me")), done ? "" : `data-delivery-action="assign" data-work="${e(task.id)}"`)}${handIn && handIn !== deadline ? fact(t("task.handIn"), e(calendarDate(handIn)), done ? "" : `data-delivery-action="assign" data-work="${e(task.id)}"`) : ""}${task.owner ? fact(t("task.contact"), e(task.owner), edit("owner")) : ""}${when ? fact(t("task.due"), e(when), edit("due")) : ""}</div>`}
      ${done ? text(t("task.result"), completionWords(task) || t("task.finished")) : ""}${text(t(done ? "task.before" : "task.now"), task.detail, done ? "" : `data-delivery-action="progress" data-work="${e(task.id)}"`)}${text(t("manage.criteria"), task.criteria, edit("criteria"))}${subs}${adds ? `<div class="adds">${adds}</div>` : ""}</div></div>`;
  }
  // Right: the strands run together in 完成這項, and from there to the delivery.
  function roadEnd(project, data, task, groups, s, off, fixed, timed) {
    const tops = groups.flatMap(group => group.items).filter(item => !item.extra && strandLive(item) && item.required !== false && item.id !== "result"), open = tops.filter(item => !strandDone(item)).length + groups.reduce((sum, group) => sum + (group.waits || 0), 0);
    const done = task.status === "done" && !s.changed, asg = assignmentOf(task), waits = asg && ["waiting", "revise"].includes(asg.state), blocked = ["start", "submit", "deliver"].some(phase => (phase !== "start" || task.status === "queue") && blockers(data, task, phase).length), review = task.status === "review" || reviewable(asg);
    const can = !fixed && task.status !== "done" && !open && !waits && !blocked && !review, { deadline } = deliveryOf(project), day = data.deadlineDate, n = deadline.days, late = deadline.state === "overdue";
    const next = off ? [] : data.tasks.filter(other => other.id !== task.id && !isCancelled(other) && (other.requests.some(request => request.items?.some(item => item.sourceId === task.id)) || other.conditions.some(condition => condition.workId === task.id)));
    const says = off ? "" : done ? task.completedAt ? e(calendarDate(localISODate(new Date(task.completedAt)))) : "" : open ? t("task.toGo", { n: open }) : waits ? e(waitWords(asg.person)) : blocked ? t("task.needsFirst") : review ? "" : t(tops.length ? "task.allIn" : "task.canFinish");
    const reopen = task.status === "done" && data.lifecycle === "active" ? `<button type="button" class="v-lk" data-delivery-action="reopen" data-work="${e(task.id)}">${t("rec.reopen")}</button>` : "";
    return `<div class="fin"><div class="stick"><div class="end0"><div class="ring${done ? " d" : ""}">${done ? ic("done", "r0") : '<svg class="ico r0" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="var(--page, var(--f-page))" stroke="currentColor" stroke-width="1.5"/></svg>'}<div class="a">${says}</div><div class="c">${off ? `<small>${t("status.cancelled")}</small>` : done || reopen ? `<b>${t("status.done")}</b>${reopen}` : can ? `<button type="button" class="v-btn${road.lead && groups.some(group => group.items.some(item => item.id === road.lead && !strandDone(item))) ? "" : " is-pri"}" data-delivery-action="complete" data-work="${e(task.id)}">${t("do.finish")}</button>` : `<b>${t("task.finishThis")}</b>`}</div></div>
      <div class="dia"><small>${t("task.delivery")}</small>${ic("goal", "gm")}${countHTML(day && deadline.state !== "done" && n ? t(late ? "date.overdueBig" : "date.leftBig", { n: Math.abs(n) }) : `<b class="is-words">${e(day ? deadline.short : t("date.none"))}</b>`, day && !timed ? e(calendarDate(day, data.deadlineTime)) : "", { tone: late ? "late" : "" })}</div>${next.length ? `<div class="nx"><small>${t("task.next")}</small>${next.map(other => `<button type="button" data-delivery-action="open" data-work="${e(other.id)}" title="${e(other.requests.some(request => request.items?.some(item => item.sourceId === task.id)) ? t("item.resultFor", { name: other.title }) : other.title)}">${e(other.title)}</button>`).join("")}</div>` : ""}</div></div></div>`;
  }
  // Below the road: when it all happens, the documents, and what was written down.
  function roadRecords(project, data, task, s, off) {
    const rows = [], own = data.issues.filter(issue => issue.taskId === task.id), day = value => `<time>${value ? e(calendarDate(value)) : t("over.dateOpen")}</time>`, asg = assignmentOf(task);
    for (const issue of own) rows.push(`<div class="fr">${day(normalizeDateValue(issue.date))}<button type="button" class="nm" data-open-project-tab="records" data-project-id="${e(project.id)}" data-record-id="${e(issue.id)}">${e(issue.title)}</button><small></small>${said_(issue.status === "open" ? "issue" : "cancelled", `${t("rec.issue")} · ${t(issue.status === "open" ? "task.unsolved" : "task.solved")}`, issue.status === "open")}</div>`);
    // A key date nobody has set a day for has no place on the time line; here it can still be opened.
    for (const item of task.milestones) if (!item.actualDate && !item.committedDate && !item.plannedDate) rows.push(`<div class="fr">${day("")}<button type="button" class="nm" data-delivery-action="milestone" data-work="${e(task.id)}" data-item="${e(item.id)}">${e(item.title)}</button><small>${e([t("task.keyDate"), item.note].filter(Boolean).join(" · "))}</small></div>`);
    const fold = (name, words, count, body, cls = "") => `<details class="fold0${cls}" data-fold="${name}"${road.folds.has(name) ? " open" : ""}><summary>${ic("go")}${words}${count === "" ? "" : ` <i>${count}</i>`}</summary>${body}</details>`, log = historyWithBelow(data, task).length;
    const below = s.issues.length > own.filter(issue => issue.status === "open").length ? `<p class="tk-hint">${t("task.issuesBelow")}</p>` : "", passes = asg && !lists.workResult(task) && !reviewable(asg) ? roundLines(data, asg) : [];
    const folds = [log && fold("log", t("task.log"), log, `<div class="d-history-list">${historyRows(data, task)}</div>`, " d-work-history"),
      passes.length && fold("passes", t("task.passes"), asg.rounds.length || "", roundsHTML(data, passes)),
      task.reviewRounds.length && fold("reviews", t("task.reviews", { n: "" }).trim(), task.reviewRounds.length, task.reviewRounds.map(round => `<p>${e([round.person, dayLabel(round.sentAt?.slice(0, 10)), round.request, round.reply || (round.state === "waiting" ? "" : t("task.noReply")), roundWords({}, round.state, round.person)].filter(Boolean).join(" · "))}</p>`).join("")),
      task.legacyDependencies?.length && fold("old", t("task.oldConditions"), "", `<p>${task.legacyDependencies.map(id => e(data.tasks.find(item => item.id === id)?.title || id)).join(t("list.comma"))}</p><p>${t("task.oldConditionsText")}</p>`)].filter(Boolean).join("");
    return rows.length || below || folds ? `<section class="sec d-dates"><header><h2>${t("task.records")}</h2>${off ? "" : `<span class="rt0">${partMenu("dates", task.id, "", "", { look: "ad", text: ic("plus") + t("task.addDates") })}</span>`}</header>${rows.join("")}${below}${folds}</section>` : "";
  }
  function workDetail(project, data, task) {
    if (road?.id !== task.id) road = { id: task.id, shut: new Set(), rounds: new Set(), folds: new Set(), form: "" };
    const reader = mapStatusReader(), s = summary(data, task), mark = taskMark(reader, project, task), cancelled = isCancelled(task), off = cancelled || data.lifecycle !== "active", fixed = off || task.status === "done", groups = strandGroups(project, data, task, reader);
    if (road.lead === undefined) {
      road.lead = off ? "" : leadOf(task, groups);
      if (assignmentOf(task)?.rounds.length > 1) road.rounds.add("result"); // sent back before: what was wrong the last time is what one checks against
      if (task.status !== "done") for (const group of groups) if (group.kind !== "subs" && group.kind !== "result" && !group.rounds?.some(line => line.kind === "o") && group.items.length && group.items.every(strandDone)) road.shut.add(group.id);
    }
    const timed = workTimeline.hasDates ? workTimeline.hasDates(project, task) : Boolean(normalizeDateValue(task.due) || task.milestones.length || data.appointments.some(item => item.taskId === task.id)), time = timed ? workTimeline.strip ? workTimeline.strip(project, task) : workTimeline.render([project], project.id, task) : "";
    const missing = fixed ? [] : [!groups.some(group => group.kind === "subs") && ["do.addSub", "task.whySub", 'data-road="add" data-group="subs"'], !groups.some(group => group.kind === "list") && ["say.addList", "task.whyList", `data-delivery-action="list-new" data-work="${e(task.id)}"`], !groups.some(group => group.kind === "people") && ["say.addRequest", "task.whyAsk", `data-delivery-action="request" data-work="${e(task.id)}"`]].filter(Boolean);
    const strands = groups.length ? groups.map(group => strandGroup(project, data, task, group, off)).join("") + (missing.length ? `<div class="adds">${missing.map(([label, , attrs]) => addKey(t(label), attrs)).join("")}</div>` : "") : missing.map(([label, why, attrs]) => `<div class="ent"><button type="button" ${attrs}>${ic("plus")}<b>${t(label)}</b><small>${t(why)}</small></button></div>`).join("");
    const hub = look(cancelled ? "cancelled" : s.changed && !frozenCase(data) ? "supply" : task.status === "done" ? "done" : mark?.kind || task.status), files = window.workspaceManager?.taskFiles(project, data, task, off) || "", records = roadRecords(project, data, task, s, off), every = groups.flatMap(group => group.items.flatMap(strandsIn)).length;
    const adds = off ? "" : [!files && partMenu("docs", task.id, "", "", { look: "ad", text: ic("plus") + t("rec.addDoc") }), !records && partMenu("dates", task.id, "", "", { look: "ad", text: ic("plus") + t("task.addDates") })].filter(Boolean).join("");
    return `<article class="project-surface d-work-detail v2 tk${cancelled ? " d-frozen is-cancelled" : ""}${off ? "" : " evidence-drop"}" data-record-target="${e(task.id)}"${off ? "" : ` data-evidence-kind="task" data-evidence-id="${e(task.id)}"`}>
      <section class="road${every <= 6 ? " roomy short" : ""}${cancelled ? " is-off" : ""}" data-hub="${hub}" data-icon="${{ queue: "doing", cancel: "minus" }[hub] || hub}" data-whole="${off ? "x" : hub === "done" ? "d" : ""}" aria-labelledby="tk-title"><svg class="flow" aria-hidden="true"><g></g><g></g><g></g></svg>${roadSelf(project, data, task, mark, s, off, fixed)}<div class="gs">${strands}</div>${roadEnd(project, data, task, groups, s, off, fixed, timed)}</section>
      <div class="low">${time ? `<section class="tk-time" aria-label="${t("task.time")}">${time}</section>` : ""}${files || records ? `<div class="cols">${files}${records}</div>` : ""}${adds ? `<div class="adds">${adds}</div>` : ""}</div>
    </article>`;
  }
  // The controls of the road itself. They only change what is open here, never the data.
  const redrawRoad = find => { renderProjectRoom(); if (find) projectRoomContent.querySelector(find)?.focus({ preventScroll: true }); };
  document.addEventListener("click", event => {
    const key = event.target.closest("[data-road]"); if (!key || !road) return;
    const name = key.dataset.road, group = key.dataset.group, at = value => `[data-group="${CSS.escape(value)}"]`, turn = (set, value) => set.has(value) ? set.delete(value) : set.add(value);
    if (name === "fold") { turn(road.shut, group); return redrawRoad(`[data-road="fold"]${at(group)}`); }
    if (name === "rounds") { const id = key.dataset.strandOf; turn(road.rounds, id); return redrawRoad(`[data-road="rounds"][data-strand-of="${CSS.escape(id)}"]`); }
    if (name === "add") { road.form = road.form === group ? "" : group; road.shut.delete(group); return redrawRoad(road.form ? "#tk-new" : `[data-road="add"]${at(group)}`); }
    if (name === "more-fields") {
      const typed = projectRoomContent.querySelector("#tk-new")?.value.trim() || "", data = workspaceData[uiState.projectId], task = data?.tasks.find(work => work.id === road.id); if (!task) return;
      road.form = ""; subForm(data, task); dialog.querySelector('[name="title"]').value = typed; dialog.querySelector("details.d-work-options").open = true;
    }
  });
  // Typed one after another: Enter puts it in and leaves the field ready for the next, several pasted lines are several rows, Esc or leaving it empty closes it.
  function addTyped(names) {
    const data = workspaceData[uiState.projectId], task = data?.tasks.find(work => work.id === road?.id), list = task?.requests.find(request => request.id === road.form); if (!task || !names.length) return;
    begin();
    if (list) lists.append(data, task, list, names);
    else { for (const title of names) data.tasks.push({ id: uid("step"), status: "queue", priority: "normal", title, parentId: task.id, criteria: "", detail: "", owner: "", due: "", dueTime: "", required: true }); normalize(data); record(data, task, said("stored.subAdd", { x: listOf(names) }), ""); }
    if (commit()) projectRoomContent.querySelector("#tk-new")?.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", event => {
    if (event.target.id !== "tk-new" || event.isComposing) return;
    if (event.key === "Escape") { const group = road.form; road.form = ""; event.stopPropagation(); return redrawRoad(`[data-road="add"][data-group="${CSS.escape(group)}"]`); }
    if (event.key === "Enter") { event.preventDefault(); if (!event.repeat && event.target.value.trim()) addTyped([event.target.value.trim()]); }
  });
  document.addEventListener("paste", event => {
    if (event.target.id !== "tk-new") return;
    const names = (event.clipboardData?.getData("text") || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean); if (names.length < 2) return;
    event.preventDefault(); addTyped(names);
  });
  document.addEventListener("focusout", event => {
    if (event.target.id !== "tk-new" || event.target.value.trim()) return;
    setTimeout(() => { const field = projectRoomContent.querySelector("#tk-new"); if (field && !field.value.trim() && document.activeElement !== field && !topDialog()) { road.form = ""; const at = document.activeElement; if (at === document.body) renderProjectRoom(); else field.closest(".nf").remove(), taskRoad.draw(); } }, 200);
  });
  document.addEventListener("toggle", event => { const name = event.target.dataset?.fold; if (road && name && event.target.closest(".tk")) event.target.open ? road.folds.add(name) : road.folds.delete(name); }, true);
  // What a round, or the whole exchange, has come to.
  function roundWords(request, state, person) {
    const inbound = request.direction === "inbound";
    if (state === "waiting") return waitWords(person);
    if (state === "revise") return inbound ? t("task.waitMore", { who: person || t("row.other") }) : t("task.xRevise");
    return t({ checking: "status.review", preparing: inbound ? "task.xToAsk" : "task.xPreparing", accepted: inbound ? "task.xGotAll" : "task.xAccepted", cancelled: "task.xEnded", closed: "task.xEnded" }[state] || "task.xOld");
  }
  // What the menus of the task page offer: each item runs the handler a button on the page would.
  function partItems(part, data, task, { item = "", row = "" } = {}) {
    const go = (label, name, more = "", rest = {}) => ({ label, attrs: `data-delivery-action="${name}" data-work="${e(task.id)}" ${more}`, ...rest }), of = `data-item="${e(item)}"`;
    if (frozenCase(data)) return [];
    if (part === "task") {
      const asg = assignmentOf(task), waits = asg && ["waiting", "revise"].includes(asg.state), done = task.status === "done", due = normalizeDateValue(task.due), project = `data-project="${e(projectOf(data))}"`;
      if (data.lifecycle !== "active") return [];
      if (isCancelled(task)) return isCancelled(data.tasks.find(work => work.id === task.parentId)) ? [] : [go(t("task.restore"), "restore-work", project)];
      return [(done || phoneLayout.matches) && go(t("do.edit"), "edit"), !done && phoneLayout.matches && go(t("task.update"), "progress"), done && go(t("rec.reopen"), "reopen"), !done && go(t(asg ? "do.reassign" : "do.assign"), "assign"),
        waits && go(t("do.receive"), "home-receive", `data-item="${e(asg.id)}"`), waits && go(t("do.moveFollow"), "home-follow", `data-item="${e(asg.id)}"`), waits && go(t("say.withdraw"), "cancel-request", `data-item="${e(asg.id)}"`),
        !done && due && go(t("say.dueToEventTitle"), "deadline-to-appointment"), !done && go(t("task.setCondition"), "condition"), go(t("say.addList"), "list-new"), go(t("say.addRequest"), "request"),
        !done && (isRemovable(data, task) ? { label: t("task.removeThis"), hint: t("do.undoable"), last: true, attrs: `data-delivery-action="remove-step" data-work="${e(task.parentId)}" data-item="${e(task.id)}" ${project}` } : go(t("do.cancelWork"), "cancel-work", project, { last: true }))].filter(Boolean);
    }
    if (part === "result") return [go(t("item.receiveAgain"), "list-output")];
    if (part === "dates") return [go(t("say.addMilestone"), "milestone"), go(t(normalizeDateValue(task.due) || workAppointment(data, task) ? "task.otherEvent" : "over.addEvent"), "appointment"), go(t("rec.addIssue"), "issue"), go(t("rec.addNote"), "note")];
    if (part === "docs") return [{ label: t("file.choose"), hint: t("task.dropToo"), attrs: `data-workspace-action="upload-task" data-work="${e(task.id)}" data-evidence-kind="task" data-evidence-id="${e(task.id)}"` }, { label: t("file.fromLibrary"), attrs: `data-doc-action="choose" data-work="${e(task.id)}"` }, { label: t("say.addLink"), attrs: `data-workspace-action="link-task" data-work="${e(task.id)}"` }];
    if (part === "file") { const file = data.files.find(entry => entry.id === item); return file ? [{ label: t("file.trail"), attrs: `data-doc-action="select" data-document="${e(file.documentId)}"` }, { label: t("file.update"), attrs: `data-workspace-action="file-version" data-file="${e(file.id)}"` }, { label: t("file.provide"), attrs: `data-doc-action="provide" data-document="${e(file.documentId)}"` }, go(t("say.takeOff"), "unlink", of, { last: true })] : []; }
    if (part === "request") {
      const request = task.requests.find(entry => entry.id === item), closed = closedRequest(request), rounds = request.rounds?.length;
      return [closed && go(t(request.direction === "inbound" ? "do.asked" : "task.anotherRound"), "send", of), !closed && ["waiting", "revise"].includes(request.state) && go(t("do.moveFollow"), "home-follow", of), go(t("task.adjust"), "edit-request", of), rounds && { label: t("task.rounds", { n: rounds }), attrs: `data-road="rounds" data-strand-of="${e(request.id)}"` }, !closed && go(t("say.endGo"), "cancel-request", of, { last: true })].filter(Boolean);
    }
    return lists.menu(part, data, task, item, row);
  }
// i18n:end

  function safeURL(value) {
    try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; } catch { return ""; }
  }
  const oldEvidenceContext = evidenceContextLabel;
  evidenceContextLabel = function(data, file) {
    const names = (file.workIds || []).map(id => data.tasks.find(task => task.id === id)?.title).filter(Boolean);
    return names.length ? t("file.sharedBy", { names: names.join(t("list.comma")) }) : oldEvidenceContext(data, file);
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
    if (data.tasks.some(task => task.requests.some(request => request.rounds.some(round => round.artifacts?.some(ref => ref.fileId === evidenceId))))) return showToast(t("say.docSent"));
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
  const partMenuOf = key => key ? visibleButton(`[data-delivery-action="part-menu"][data-menu-key="${CSS.escape(key)}"]`) : null;
  const mapNodeOf = id => !id ? null : visibleButton(`.d-map-open[data-work="${CSS.escape(id)}"]`);
  // A list redrawn under the menu takes its button with it: the menu goes too, never left hanging beside another row.
  const rowMenuWatch = new MutationObserver(() => {
    if (rowMenu && !(rowMenu.trigger.isConnected && rowMenu.trigger.getClientRects().length)) closeRowMenu(rowMenu.host.contains(document.activeElement));
  });
  const rowMenuHTML = (projectId, task, items) => `<div id="d-row-menu" role="menu" aria-label="${tx("row.menu", { name: task.title })}">${items.map(item => `${item.last ? '<div role="separator"></div>' : ""}<button type="button" role="menuitem" tabindex="-1" class="d-row-item" data-delivery-action="${item.name}" data-project="${e(projectId)}" data-work="${e(item.work || task.id)}"${item.item ? ` data-item="${e(item.item)}"` : ""}><span>${item.label}</span>${item.hint ? `<small>${item.hint}</small>` : ""}</button>`).join("")}</div>`;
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
      host.innerHTML = `<header><h2 id="d-row-sheet-title">${e(task.title)}</h2><button type="button" data-row-close>${t("common.close")}</button></header>${list}`;
      host.showModal();
    } else { openPop(list); }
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
      facts = factRow("案件", project.name) + factRow("狀態", statusWord(task.status)) + factRow("期限", due ? getDueMeta(due, task.dueTime, task.status === "done").both : "未排定") +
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
  // Every list that opens beside something is this one element: ⋯, ＋, the workspace, and what a select offers. In a window (dialog) it is put into that window, above it.
  function openPop(html) {
    const dialog = rowMenu.trigger.closest("dialog");
    rowPop.innerHTML = html;
    if (dialog) { dialog.append(rowPop); rowPop.popover = "manual"; }
    rowPop.hidden = false; if (dialog) rowPop.showPopover?.();
    placeRowMenu();
  }
  function closeRowMenu(giveFocusBack = true) {
    if (!rowMenu) return;
    const { trigger, id, host, menuKey } = rowMenu;
    rowMenu = null; rowMenuWatch.disconnect();
    if (trigger.hasAttribute("aria-expanded")) trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-controls");
    if (host === rowSheet) {
      if (host.open) host.close();
      setTimeout(() => { if (!host.open) host.innerHTML = ""; }, 200); // after the closing fade
    } else { host.hidden = true; host.innerHTML = ""; if (host.parentElement !== document.body) { host.popover = null; document.body.append(host); } }
    if (giveFocusBack) (trigger.isConnected ? trigger : partMenuOf(menuKey) || menuButtonOf(id) || mapNodeOf(id))?.focus({ preventScroll: true });
  }
  // Fixed to the window, so no scrolling container can cut it off; below the button, or above when there is no room.
  function placeRowMenu() {
    const scale = appLayoutScale(), box = rowMenu.trigger.getBoundingClientRect(), edge = 8;
    const width = innerWidth / scale, height = innerHeight / scale, top = box.top / scale, bottom = box.bottom / scale;
    const below = height - bottom - edge * 2, above = top - edge * 2;
    rowPop.style.maxHeight = "none"; rowPop.style.minWidth = rowMenu.pick ? `${box.width / scale}px` : "";
    const up = rowPop.offsetHeight > below && above > below;
    rowPop.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
    rowPop.style.left = `${rowMenu.fromLeft ? Math.max(edge, Math.min(box.left / scale, width - edge - rowPop.offsetWidth)) : Math.max(edge, Math.min(box.right / scale, width - edge) - rowPop.offsetWidth)}px`;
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
      const { id, parentId, menuKey } = rowMenu;
      closeRowMenu(); // first, so a form that opens now hands the focus back to 「⋯」
      // An action that redraws the list at once (移除、恢復) replaces the button: stay on the row, or on the one above it.
      setTimeout(() => {
        if (document.activeElement !== document.body || topDialog()) return;
        (partMenuOf(menuKey) || menuButtonOf(id) || mapNodeOf(id) || mapNodeOf(parentId) || (parentId ? menuButtonOf(parentId) || visibleButton(`[data-delivery-action="sub"][data-work="${CSS.escape(parentId)}"]`) : null))?.focus({ preventScroll: true });
      });
    });
    host.addEventListener("keydown", event => {
      const items = [...host.querySelectorAll('[role^="menuitem"]')], at = items.indexOf(document.activeElement);
      const next = { ArrowDown: items[at + 1] || items[0], ArrowUp: items[at - 1] || items.at(-1), Home: items[0], End: items.at(-1) }[event.key];
      if (next) { event.preventDefault(); event.stopPropagation(); return next.focus(); }
      if (host === rowPop && (event.key === "Escape" || event.key === "Tab")) {
        if (event.key === "Escape") event.preventDefault();
        event.stopPropagation(); closeRowMenu(); // Tab then moves on from 「⋯」
      } else if (rowMenu?.pick && event.key.length === 1 && event.key !== " ") { // the first letters of a name, as in any list
        rowMenu.typed = (performance.now() - (rowMenu.typedAt || 0) < 800 ? rowMenu.typed : "") + event.key.toLowerCase(); rowMenu.typedAt = performance.now();
        items.find(item => item.textContent.trim().toLowerCase().startsWith(rowMenu.typed))?.focus();
      }
    });
  }
  const dialog = document.createElement("dialog");
  dialog.className = "d-dialog"; dialog.setAttribute("aria-labelledby", "d-dialog-title");
  document.body.append(dialog);
  let submitDialog = null;
  let returnFocus = null;
  let submitting = false;
  function field(label, name, value = "", type = "text", required = false) {
    if (required && !label.includes(t("form.mustTell"))) label = t("manage.required", { label });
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
      const top = compactRoomBar() + 64, bottom = innerHeight - 24;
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
  function form(title, intro, content, submit, handler, afterSave = null, dismiss = t("common.cancel")) {
    if (uiState.surface === "project" && frozenCase(workspaceData[uiState.projectId])) return showToast(frozenMessage());
    afterDialogSave = afterSave; savedToast = ""; revealId = "";
    formCase = uiState.surface === "project" ? uiState.projectId : "";
    returnFocus = document.activeElement;
    dialog.innerHTML = `<form><header><div><h2 tabindex="-1" id="d-dialog-title">${title}</h2></div><button type="button" data-dialog-close aria-label="${t("common.close")}">${ic("close")}</button></header><p class="d-help">${intro}</p><div class="d-form-fields">${content}</div><p class="d-form-error" role="alert"></p><footer><button type="button" data-dialog-close>${dismiss}</button><button type="submit" class="primary-action">${submit}</button></footer></form>`;
    submitDialog = handler;
    dialog.showModal();
    const focus = matchMedia("(pointer: coarse)").matches ? "#d-dialog-title" : "input,textarea,select";
    dialog.querySelector(focus)?.focus({preventScroll:true});
  }
  dialog.addEventListener("click", event => { if (event.target.closest("[data-dialog-close]")) leaveDialog(dialog); });
  dialog.addEventListener("cancel", event => { if (submitting) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    // Saving redraws the rows: the 「⋯」 the form was opened from is then a new button of the same task.
    const back = returnFocus?.isConnected ? returnFocus : returnFocus?.dataset.deliveryAction === "row-menu" ? menuButtonOf(returnFocus.dataset.work) : returnFocus?.dataset.menuKey ? partMenuOf(returnFocus.dataset.menuKey) : returnFocus?.matches(".d-map-open") ? mapNodeOf(returnFocus.dataset.work) : null;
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
        return failure(new Error(workspaceSaveError || t("say.notSavedHere")));
      }
      settle(); dialog.close();
      const wrote = lastUndoable, undo = wrote && { label: t("common.undo"), run: () => takeBack(projectOf(wrote.data), wrote.id) };
      const told = message => showToast(formCase ? savedMessage(message, formCase) : message, undo);
      // With 復原 beside it, the message says what it is that would be taken back.
      const entry = wrote && wrote.data.activity.find(item => item.id === wrote.id), what = entry && (entry.completes ? t("done.said", { name: wrote.data.tasks.find(item => item.id === entry.completes)?.title }) : t("say.logged", { name: recordWords(entry, "title") }));
      if (saved === alreadySaved) told(savedToast || what || t("save.saved"));
      else { refreshProjectDataSurface(); told(savedToast || what || t("say.savedAll")); }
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
    const intro = tx("say.dueToEvent", { name: task.title, day: when });
    const choices = [["", t("say.pick")], ...candidates.map(item => [item.id, [item.time, item.title, item.place, item.status === "held" && t("over.held")].filter(Boolean).join(" · ")]),
      ["new", t("say.newEventFor", { name: task.title })]];
    form(t("say.dueToEventTitle"), intro, candidates.length ? select(t("say.whichEvent"), "target", choices, "") :
      field(t("say.eventTime"), "time", time, "time") + field(t("say.eventPlace"), "place"), t("say.makeEvent"), values => {
        const target = candidates.length ? requiredValue(values, "target", "say.pickEvent") : "new";
        const currentData = workspaceData[projectId];
        const current = currentData?.tasks.find(work => work.id === task.id);
        if (!current || normalizeDateValue(current.due) !== date || (current.dueTime || "") !== time || current.status === "done")
          throw i18n.error("say.dueChanged");
        const existing = currentData.appointments.find(item => item.id === target && item.taskId === current.id && item.date === date && item.status !== "cancelled");
        if (target !== "new" && !existing) throw i18n.error("say.eventChanged");
        documentModel.mutate(() => {
          const item = existing || {id:uid("appointment"), taskId:current.id, title:current.title, date, time:values.has("time") ? textValue(values,"time") : time, place:textValue(values,"place"), note:"", status:"scheduled"};
          if (!existing) currentData.appointments.push(item);
          const dropped = dueChange("期限", dueText(current.due, current.dueTime), "未排定");
          current.dateAppointmentId = item.id;
          current.due = ""; current.dueTime = "";
          const scheduled = [item.date, item.time].filter(Boolean).join(" "), at = changed("", when, scheduled);
          record(currentData, current, said("stored.dueToEvent"), [at?.piece || onDay(when), existing ? said("stored.eventReused", { x: item.title }) : item.title, dropped.piece], allChanges(at, dropped));
          flushRecords();
        });
        return alreadySaved;
      });
  }
  function appointmentForm(project, data, task, item, date = "", owners = "") { // `date`: the day one was looking at; `owners`: chosen in the form (新增日期 on 時間軸)
    const context = owners ? "" : [project.name, task?.title].filter(Boolean).map(e).join(" / ");
    const canFinish = () => item && task && task.status !== "done" && !stillNeeded(data, task) &&
      !task.reviewRounds.some(round => round.state === "waiting") && !summary(data, task).issues.length &&
      !(task.status === "queue" && blockers(data, task, "start").length);
    const choices = [["scheduled",t("say.eventPlanned")],["held",t("over.held")]];
    if (canFinish()) choices.push(["held-done", task.criteria ? t("say.heldFinishChecked", { name: task.title }) : t("say.heldFinish", { name: task.title })]);
    choices.push(["cancelled",t("status.cancelled")]);
    const statusField = item ? select(t("say.eventResult"), "status", choices, item.status) : "";
    form(item ? t("say.editEvent") : t("add.event"), context,
      `${owners}${field(t("say.eventName"), "title", item?.title, "text", true)}${field(t("say.date"), "date", item?.date || date || localISODate(), "date", true)}${field(t("say.timeOptional"), "time", item?.time, "time")}${field(t("say.eventPlace"), "place", item?.place)}${statusField}${task?.criteria && canFinish() ? `<p class="d-help">${tx("say.standardOf", { name: task.title, x: task.criteria })}</p>` : ""}<details class="d-work-options"${item?.note ? " open" : ""}><summary>${t("say.remark")}</summary><div>${field(t("say.remarkOptional"), "note", item?.note, "textarea")}</div></details>`, t("say.saveEvent"), values => {
        if (owners) [data, task] = ownerIn(values);
        const title = requiredValue(values, "title", "say.needEventName");
        const date = requiredValue(values, "date", "say.needEventDate");
        const finishWork = values.get("status") === "held-done";
        const status = finishWork ? "held" : item ? values.get("status") : "scheduled";
        if (finishWork && !canFinish()) throw i18n.error("say.eventOnly");
        if (status === "held" && date > localISODate()) throw i18n.error("say.eventFuture");
        const changes = {title, date, status, time:textValue(values,"time"), place:textValue(values,"place"), note:textValue(values,"note")};
        const previous = item && [item.date,item.time].filter(Boolean).join(" ");
        const when = [date, changes.time].filter(Boolean).join(" ");
        const label = item && status === item.status ? "stored.eventEdit" : {scheduled:item ? "stored.eventMove" : "stored.eventAdd",held:"stored.eventHeld",cancelled:"stored.eventCancel"}[status];
        if (finishWork) transition(data, task, "done", said("log.wasHeld", { x: title }), false, { proof: Boolean(changes.note) });
        if (item) Object.assign(item, changes);
        else data.appointments.push({id:uid("appointment"), taskId:task?.id || "", ...changes});
        const at = previous && changed("", previous, when);
        record(data, task, said(label, { x: title }), [at?.piece || onDay(when), changes.place, changes.note], allChanges(at));
      });
    if (item) {
      const url = safeURL(item.place);
      if (url) dialog.querySelector('[name="place"]').closest("label").insertAdjacentHTML("afterend", `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${t("say.openMeeting")} ${ic("out", "sm")}</a>`);
      requireFormChange();
    }
  }
  function milestoneForm(data, task, milestone, date = "", owners = "") {
    form(milestone ? t("say.editMilestone") : t("say.addMilestone"), t("say.milestoneHelp"),
      owners + field(t("say.milestoneName"), "title", milestone?.title, "text", true) + field(t("say.plannedOn"), "plannedDate", milestone?.plannedDate || date, "date") + field(t("say.agreedOn"), "committedDate", milestone?.committedDate, "date") + field(t("say.actualOn"), "actualDate", milestone?.actualDate, "date") + field(t("say.milestoneNote"), "note", milestone?.note, "textarea"), t("say.saveDate"), values => {
        if (owners) [data, task] = ownerIn(values);
        const title = requiredValue(values, "title", "say.needMilestone"), actualDate = textValue(values, "actualDate");
        if (actualDate > localISODate()) throw i18n.error("say.actualFuture");
        const updated = { title, plannedDate: textValue(values, "plannedDate"), committedDate: textValue(values, "committedDate"), actualDate, note: textValue(values, "note") };
        if (milestone) Object.assign(milestone, updated); else task.milestones.push({ id: uid("milestone"), ...updated });
        record(data, task, said("stored.keyDate", { x: title }), listOf([said("stored.planned", { day: onDay(updated.plannedDate) || said("stored.vNone") }), said("stored.agreed", { day: onDay(updated.committedDate) || said("stored.vNone") }), said("stored.actual", { day: onDay(actualDate) || said("stored.notYet") }), updated.note], "slash"));
      });
    if (milestone) requireFormChange(); // saving unchanged dates is an empty operation
  }
  // ---- 新增日期 (時間軸): what it belongs to is chosen in the form. The value is 「case/task」; without a task it is the case's own.
  const ownerField = (projects, withCase) => select(t("tl.belongs"), "owner", projects.flatMap(project => { const data = workspaceData[project.id], lead = projects.length > 1 ? project.name + " / " : "", rows = (parent, trail) => liveKids(data, parent).flatMap(task => [...(task.status === "done" ? [] : [[project.id + "/" + task.id, lead + trail + task.title]]), ...rows(task.id, trail + task.title + " / ")]); return [...(withCase ? [[project.id + "/", projects.length > 1 ? project.name : t("tl.caseLane")]] : []), ...rows("", "")]; }));
  function ownerIn(values) { const [projectId, id] = String(values.get("owner") || "").split("/"), data = workspaceData[projectId], task = data?.tasks.find(item => item.id === id); if (!data || id && !task) throw i18n.error("say.eventGone"); return [data, task]; }
  function addDateForm(kind, date) {
    const one = uiState.surface === "project" && uiState.projectId, projects = getPortfolioProjects().filter(project => workspaceData[project.id].lifecycle === "active" && (one ? project.id === one : !uiState.focusProjectId || project.id === uiState.focusProjectId)), at = projects[0]; if (!at) return;
    if (kind === "appointment") return appointmentForm(at, workspaceData[at.id], null, null, date, ownerField(projects, true));
    if (kind === "milestone") return milestoneForm(null, null, null, date, ownerField(projects, false));
    form(t("tl.setDue"), "", ownerField(projects, false) + field(t("tl.due"), "due", date || localISODate(), "date", true), t("say.saveDate"), values => {
      const [data, task] = ownerIn(values), due = requiredValue(values, "due", "say.needEventDate"), moved = dueChange("期限", dueText(task.due, task.dueTime), dueText(due, task.dueTime)); // i18n-data
      if (!moved) throw i18n.error("tl.sameDue");
      task.due = due; record(data, task, said("stored.dueMoved"), [moved.piece], allChanges(moved));
    });
  }
  const requireFormChange = () => needsChange(dialog.querySelector("form"));
  // A value made only of invisible characters (zero-width spaces and the like) is empty; they are left alone inside real text (emoji joiners).
  const textValue = (formData, key) => { const text = String(formData.get(key) || "").trim(); return text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim() ? text : ""; };
  function requiredValue(values, name, key) { const value = textValue(values, name); if (!value) throw i18n.error(key); return value; } // `key`: what to say, in the language files
  function executionField(task) {
    if (task.status === "doing") return "";
    return `<label class="d-check"><input type="checkbox" name="startWork" ${task.status === "queue" ? "checked" : ""}><span>${task.status === "queue" ? t("say.startToo") : task.status === "done" ? t("say.reopenToo") : t("say.backToDoing")}</span></label>`;
  }
  function beginExecution(data, task, values) {
    if (!values.has("startWork") || task.status === "doing") return;
    transition(data, task, "doing", said("stored.startedWith"));
    const waiting = task.reviewRounds.findLast(round => round.state === "waiting");
    if (waiting) Object.assign(waiting, { state: "revise", reply: "任務繼續處理，保留本輪確認紀錄", repliedAt: now() }); // i18n-data
  }
  function validateExecution(data, task, values) {
    if (values.has("startWork") && task.status === "queue") ensurePhase(data, task, "start");
  }
  function artifactFields(data, task, previous = []) {
    const selected = new Set(previous.map(ref => ref.fileId));
    const files = [...data.files].sort((a, b) => Number(b.workIds.includes(task.id)) - Number(a.workIds.includes(task.id)));
    const libraryFiles = documentLibrary.documents.filter(doc => !doc.archived && !data.files.some(file => file.documentId === doc.id));
    const libraryPicker = libraryFiles.length ? `<details class="d-library-picker"><summary>${tx("say.moreFromLibrary", { n: libraryFiles.length })}</summary><label>${t("say.findDocs")}<input type="search" data-library-search placeholder="${t("say.findDocsHint")}"></label><div class="docs-picker">${libraryFiles.map(doc => `<label class="d-check" data-library-match="${e([doc.name, doc.subject, ...(doc.aliases || [])].join(" ").toLowerCase())}"><input type="checkbox" name="libraryDocument" value="${e(doc.id)}" data-version="${e(documentModel.current(doc)?.id || "")}"><span>${e(doc.name)}<small>${tx("say.sharedOriginal", { n: doc.versions.findIndex(v => v.id === documentModel.current(doc)?.id) + 1 })}</small></span></label>`).join("")}</div></details>` : "";
    const caseFiles = files.map(file => `<label class="d-check"><input type="checkbox" name="artifact" value="${e(file.id)}" data-version="${e(documentModel.current(file)?.id || "")}" ${selected.has(file.id) ? "checked" : ""}><span>${e(file.name)} · v${file.versions.findIndex(v => v.id === documentModel.current(file)?.id) + 1}${file.workIds.includes(task.id) ? "" : ` · ${t("say.caseShared")}`}</span></label>`).join("");
    const chooser = caseFiles ? `<details class="d-work-options" ${selected.size ? "open" : ""}><summary>${t("say.pickExisting")}</summary><div>${caseFiles}${libraryPicker}</div></details>` : libraryPicker;
    return `<fieldset><legend>${t("say.docsUsed")}</legend>${fileField({ label: t("say.addFiles"), name: "upload", multiple: true })}${chooser}</fieldset>`;
  }
  dialog.addEventListener("input", event => {
    if (event.target.matches("[data-library-search]")) dialog.querySelectorAll("[data-library-match]").forEach(row => { row.hidden = !row.dataset.libraryMatch.includes(event.target.value.trim().toLowerCase()); });
  });
  const alreadySaved = Symbol("persisted");
  function withArtifacts(data, task, values, callback, receiptContext) {
    const ids = values.getAll("artifact");
    const selected = values.getAll("upload").filter(file => file instanceof File && file.name);
    const projectId = Object.keys(workspaceData).find(id => workspaceData[id] === data);
    if (!projectId) throw i18n.error("say.caseChanged");
    const finish = added => {
      const linked = values.getAll("libraryDocument").map(id => documentModel.link(id, projectId, task.id));
      added = [...added, ...linked];
      const artifacts = [...new Set([...ids, ...added.map(file => file.id)])].map(id => data.files.find(file => file.id === id)).filter(Boolean).map(file => {
        if (!file.workIds.includes(task.id)) file.workIds.push(task.id);
        const selectedVersion = receiptContext && added.some(entry => entry.id === file.id) ? documentModel.current(file)?.id : dialog.querySelector(`[name="artifact"][value="${CSS.escape(file.id)}"]`)?.dataset.version || dialog.querySelector(`[name="libraryDocument"][value="${CSS.escape(file.documentId)}"]`)?.dataset.version;
        const version = selectedVersion ? file.versions.find(v => v.id === selectedVersion) : documentModel.current(file);
        if (!version) throw i18n.error("say.versionGone");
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
    const target = { id: uid("request"), assignment: true, direction: "inbound", state: "waiting", rounds: [], title: task.title, person, returnTo: meStored(returnTo) || "我", due, followOn, expectedDate: due };
    (task.requests ||= []).unshift(target);
    return target;
  }
  // The day something is due back from someone: changed by a new agreement, a request to complete it, or when it is asked for.
  const handInChange = (request, due) => dueChange("交件日", dueText(request.due), dueText(due));
  function assignmentForm(data, task) {
    const priorAssignment = assignmentOf(task);
    const assignment = priorAssignment && !closedRequest(priorAssignment) ? priorAssignment : null;
    form(assignment ? t("do.reassign") : t("say.assign"), e(task.title),
      `${field(t("say.owner"), "person", assignment?.person, "text", true)}${field(t("say.handInOptional"), "due", assignment?.due || normalizeDateValue(task.due), "date")}<details><summary>${t("say.returnAndFollow")}</summary>${field(t("say.returnTo"), "returnTo", meShown(assignment?.returnTo || assignmentOf(data.tasks.find(parent => parent.id === task.parentId))?.person || t("common.me")))}${field(t("say.ownFollow"), "followOn", assignment?.followOn, "date")}</details>${task.status === "queue" ? `<label class="d-check"><input type="checkbox" name="startWork" checked><span>${t("say.startToo")}</span></label>` : ""}`,
      t("say.saveAssign"), values => {
        validateExecution(data, task, values);
        const person = requiredValue(values, "person", "say.needOwner");
        const previous = assignment?.person, moved = assignment && handInChange(assignment, textValue(values, "due"));
        const target = assignment || { id: uid("request"), assignment: true, direction: "inbound", state: "waiting", rounds: [], title: task.title };
        Object.assign(target, { person, returnTo: meStored(textValue(values, "returnTo")) || "我", due: textValue(values, "due"), followOn: textValue(values, "followOn") });
        target.expectedDate = target.due;
        if (!assignment) task.requests.unshift(target);
        beginExecution(data, task, values);
        const passed = previous && changed("", previous, person);
        record(data, task, said(passed ? "stored.assignMoved" : "stored.assignSet"),
          [passed ? passed.piece : person, target.returnTo === "我" ? said("stored.returnToMe") : said("stored.returnTo", { x: target.returnTo }), moved ? moved.piece : onDay(target.due)], allChanges(passed, moved));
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
    form(t("do.receive"), tx("say.handover", { who: request.person, x: meShown(request.returnTo), name: task.title }),
      field(t("say.receivedOn"), "receivedDate", localISODate(), "date", true) +
      select(t("say.receiveResult"), "result", [["checking", t("say.gotToCheck")], ["accepted", complete ? t("say.okFinish") : t("say.okContinue")]], acceptImmediately ? "accepted" : "checking") +
      finishNote(task, complete) + artifactFields(data, task) + field(t("say.receiveNote"), "note", "", "textarea") + (previousFile ? `<label class="d-check"><input type="checkbox" checked name="updatePrior"><span>${tx("say.asNewVersion", { name: previousFile.name })}</span></label>` : ""),
      t("do.receive"), values => {
        const receivedDate = requiredValue(values, "receivedDate", "say.needReceived");
        if (receivedDate > localISODate()) throw i18n.error("say.receivedFuture");
        if (task.status === "queue") ensurePhase(data, task, "start");
        const context = { date: receivedDate };
        if (previousFile && values.has("updatePrior")) Object.assign(context, { fileId: previousFile.id, baseVersionId: currentId });
        return withArtifacts(data, task, values, artifacts => {
          const undo = track(data, task, request), state = textValue(values, "result");
          const note = textValue(values, "note");
          if (state === "accepted" && !artifacts.length && !note) throw i18n.error("say.receiveProof");
          const round = { id: uid("round"), state, receivedDate, ...(note && { note }), recordedAt: now(), actor: appSettings.me(), person: request.person, artifacts };
          request.rounds.push(round);
          request.state = state;
          if (state === "accepted") Object.assign(round, { repliedAt: now(), replyDate: localISODate() });
          const ready = !stillNeeded(data, task, request);
          transition(data, task, ready ? state === "accepted" ? "done" : "review" : "doing", said("stored.cameBack", { who: request.person, what: task.title }), false, { proof: Boolean(note || artifacts.length) });
          record(data, task, said(state === "checking" ? "stored.receivedCheck" : "stored.receivedOk"), [request.person, onDay(receivedDate)], { ...undo(), ...(artifacts.length && { artifacts }) });
        }, context);
      });
    const result = dialog.querySelector('[name="result"]');
    result.addEventListener("change", () => showFinish(result.value === "accepted")); showFinish(result.value === "accepted");
  }
  // Accepting what came in can finish the task with it: then the form says so, with the standard it is held to, as 確認完成 does.
  const finishNote = (task, finishes) => finishes && task.criteria ? `<p class="d-help" data-finishes hidden>${tx("say.finishesToo", { name: task.title, x: task.criteria })}</p>` : "";
  const showFinish = on => { const note = dialog.querySelector("[data-finishes]"); if (note) note.hidden = !on; };

  function checkAssignment(data, task, request, roundId, initialResult = "accepted") {
    const round = request.rounds.at(-1);
    if (!round || round.id !== roundId || !reviewable(request)) return showToast(t("say.alreadyChecked"));
    const files = round.artifacts.map(ref => {
      const file = data.files.find(item => item.id === ref.fileId);
      const version = file?.versions.find(item => item.id === ref.versionId);
      const label = e(ref.name) + " · " + e(ref.versionLabel);
      if (version?.blobId) return `<button type="button" class="d-action" data-workspace-action="open-file" data-file="${e(file.documentId)}" data-version="${e(version.id)}">${t("find.open")} ${label}</button>`;
      if (safeURL(version?.url)) return '<a target="_blank" rel="noopener noreferrer" href="' + e(safeURL(version.url)) + '">' + label + ' ' + ic("out", "sm") + '</a>';
      return `<span>${label}${t("say.nameOnly")}</span>`;
    }).join("");
    form(tx("say.checkThat", { name: task.title }), tx("say.gotFrom", { who: round.person, day: i18n.day(round.receivedDate, true) }),
      '<div class="d-actions">' + (files || t("say.noDocs")) + '</div>' +
      select(t("say.checkResult"), "result", [["accepted", t("say.accepted")], ["revise", t("say.askMore")]], initialResult) + finishNote(task, !stillNeeded(data, task, request)) +
      '<div data-correction hidden>' + field(t("say.supplyWhat"), "reason") + field(t("say.supplyDue"), "due", "", "date") + field(t("say.ownFollowOptional"), "followOn", "", "date") + '</div>',
      t("say.saveCheck"), values => {
        const revise = textValue(values, "result") === "revise";
        const reason = revise ? requiredValue(values, "reason", "say.needSupplyWhat") : "核對合格", because = revise ? reason : said("stored.accepted"); // i18n-data: `reason` is the answer kept with the round, `because` what the record says
        const state = revise ? "revise" : "accepted", undo = track(data, task, request), moved = revise && handInChange(request, textValue(values, "due"));
        Object.assign(round, { state, reply: reason, replyDate: localISODate(), repliedAt: now() });
        Object.assign(request, { state, reply: reason });
        if (revise) Object.assign(request, { due: textValue(values, "due"), expectedDate: textValue(values, "due"), followOn: textValue(values, "followOn") });
        transition(data, task, revise || stillNeeded(data, task, request) ? "doing" : "done", because, false, { proof: Boolean(round.note || round.artifacts?.length) });
        record(data, task, said(revise ? "stored.askFix" : "stored.roundOk"), [because, moved && moved.piece], { ...undo(), ...(moved && moved.more) });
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
    form(t("do.follow"), e(request.person) + " · " + e(request.title),
      field(t("say.nextFollow"), "followOn", effectiveDate, "date") + field(t("say.contactResult"), "note", "", "textarea"),
      t("say.saveFollow"), values => {
        const date = textValue(values, "followOn");
        const note = textValue(values, "note");
        if (!note && (date || due || "") === effectiveDate) throw i18n.error("say.followChange");
        request.followOn = date;
        record(data, task, said("stored.follow", { x: request.title }), [request.person, note, date && said("stored.nextFollow", { x: onDay(date) })]);
      });
    requireFormChange();
  }

// i18n:start
  const isMe = name => /^(我|自己|me)$/i.test(name); // i18n-data: what people write for themselves
  function versionInBrief(refs) {
    const label = refs?.length === 1 && refs[0].versionLabel, number = label && /^v(\d+)$/i.exec(label);
    return number ? t("row.version", { n: Number(number[1]) }) : "";
  }

  function followTiming(due, followOn, today, inbound) {
    const follow = followOn || due;
    // How late it is stands in the row's label; here only the dates.
    const dates = [due ? t(inbound ? "row.handIn" : "row.expected", { day: dayLabel(due) }) : t(inbound ? "row.handInNone" : "row.expectedNone")];
    if (follow === today) due === today ? dates[0] = t("row.pleaseFollow", { date: dates[0] }) : dates.push(t("row.followToday"));
    else if (follow && follow < today) dates.push(follow === due ? t("row.followPassed") : t("row.followWas", { day: dayLabel(follow) }));
    else if (follow && follow !== due) dates.push(t("row.follow", { day: dayLabel(follow) }));
    else if (follow) dates.push(t("row.followSame"));
    else dates.push(t("row.followNone"));
    return dates.join(" · ");
  }

  function outstandingRequests(data, task) {
    return task.requests.filter(req => requestOutstanding(data, req));
  }

  // ---- How a row reads. Its title is the thing itself (取得謄本), on home, in 「今日要處理」 and on the case page: all three are written by these two, so they cannot differ
  // (用語表「等別人的那一列」「輪到我的那一列」). No name or word is said twice: what the title, or an earlier part of the line, already says is left out,
  // and so is a deadline that is the label itself.
  // Under the label 今天 a date of today is not written out again: 「交件日當天」, not 「交件日 今天」.
  function restOf(title, label, parts) {
    const said = [title], now = dayLabel(localISODate()), again = label === t("state.today") ? [["row.handIn", "row.handInSame"], ["row.expected", "row.expectedSame"], ["row.followOn", "row.followOnSame"]].map(([key, same]) => [t(key, { day: now }), t(same)]) : [];
    const shorter = text => { if (again.length && text === t("row.followToday")) return t("row.followNow"); const found = again.find(([words]) => text.startsWith(words)); return found ? found[1] + text.slice(found[0].length) : text; };
    return parts.map(text => text && shorter(text)).filter(text => text && !said.some(known => known.includes(text)) && said.push(text)).join(" · ");
  }
  // One that waits: whom for (or for which task) is in the label, or first in the line below when the label is a date.
  // `project` (on home and in the panel) always comes first, what matters least last: a line that is too long is cut there.
  function waitingRow({ title, whom, label, project = "", from = "", places = [], detail = "" }) {
    return { title, whom: label === whom ? "" : whom, note: restOf(title, label, [project, from, ...detail.split(" · "), ...places]) };
  }
  // One that is mine: what I have to do (`act`) is said once, by the button or the label (`kinds`: the names of what the row shows). Where neither does, the line below
  // begins with it: `lead` says it, `bare` is the same without.
  const saidBy = { check: ["check", "do.checkItems", "do.checkIn", "do.checkRecord"], supply: ["supply"], confirm: ["confirm", "do.confirm"], send: ["do.sendGo", "do.sent"], ask: ["do.asked"] };
  function askRow({ title, act = "", lead = "", bare = "", version = "", label, kinds, project = "", places = [], detail = "" }) {
    const own = ["row.listDue", "row.due", "row.handIn"].map(key => t(key, { day: label }).toLowerCase());
    return { title, note: restOf(title, "", [project, act && !kinds.some(kind => saidBy[act]?.includes(kind)) ? lead : bare, ...detail.split(" · ").filter(text => !own.includes(text.toLowerCase())), version, ...places]) };
  }
  const waitingNoteHTML = row => `${row.whom ? cutHTML(row.whom) + (row.note ? " · " : "") : ""}${e(row.note)}`;
  const waitsFor = brief => brief.waitsFor || waitWords(brief.contact);
  // What something asked for is called: the task, when that already names it (「取得印章」 for 「印章」) or the request has no name of its own.
  // Several asked for one task keep their own names, or their rows would look the same.
  const plainKind = /^(交件|補件|回覆|確認|核對)$/; // i18n-data: how the tool itself names a request without a name
  function askedThing(data, task, req) {
    const alone = outstandingRequests(data, task).length < 2;
    return req.assignment || plainKind.test(req.title.trim()) || alone && task.title.includes(req.title) ? task.title : req.title;
  }
  // The lists that cannot go on before this task has handed something in: said on its own row, for theirs is not listed beside it (see foldRows).
  const neededFor = (data, task) => [...new Set(data.tasks.filter(other => taskOpen(other) && other.id !== task.parentId && (other.requests || []).some(req => req.items && requestOutstanding(data, req)
    && lists.waitsOn(data, req, task.id))).map(other => t("row.listNeeds", { name: other.title })))];
  // Both the case summary and the personal briefing describe the same handoff, by the same title. One that waits on someone is written by waitingRow (`from`: who has already done
  // their part), one that is mine by askRow.
  // `act` and `cta` are names (saidBy, the keys of the buttons); everything else is words.
  function requestBrief(data, task, req, today) {
    const person = req.person || t("row.other");
    const inbound = req.direction === "inbound", me = name => name === "我"; // i18n-data
    if (req.items) {
      const next = lists.nextItem(data, req), done = lists.stats(data, req), total = req.items.length, name = askedThing(data, task, req);
      const count = t("row.ready", { done, total }), due = req.due && t("row.listDue", { day: dayLabel(req.due) }), sendTo = req.person && t("row.sendTo", { name: req.person });
      if (!next) {
        const unsent = lists.unsent(data, req);
        return {route:"open-request", day:req.due, title:name, cta:"do.sendGo", act:"send", lead:t("row.canSend", { name: person }), bare:t("row.givenTo", { name: person }),
          detail:[count, unsent.length < req.items.length && unsent.map(item => item.title).join(t("list.comma")), due].filter(Boolean).join(" · ")};
      }
      const ready = t(req.due ? "row.ready" : "row.listReady", { done, total }), listed = task.requests.filter(other => other.items && requestOutstanding(data, other)).length > 1 && req.title !== "準備清單" ? t("row.listReadyOf", { name: req.title, done, total }) : ready; // i18n-data: the name a list has until someone gives it one
      const brief = {route:"open-request", cta:"do.openItem", day:req.due, rowId:next.item.id,
        detail:[listed, sendTo, due].filter(Boolean).join(" · ")};
      const [own, other] = [next.item.title, next.source?.title || ""], same = other && (own.includes(other) || other.includes(own));
      brief.title = same && other.length > own.length ? other : own;
      brief.sourceId = next.source?.id;
      if (next.state === "checking") {
        const version = versionInBrief(next.output?.refs || next.refs), late = next.output && taskOpen(next.source) && dueInfo(next.source).overdue && normalizeDateValue(next.source.due);
        Object.assign(brief, {check:true, act:"check", cta:"do.checkItems", lead:version ? t("row.checkVersion", { what: version }) : t("row.checkContent"), version, late:late || "", sourceLate:Boolean(late)});
        if (late) brief.detail += " · " + t("row.taskPassed", { day: dayLabel(late) });
      } else if (next.state === "revise") {
        Object.assign(brief, {supply:true, detail:[sendTo, due].filter(Boolean).join(" · "), rest:listed, act:"supply", lead:next.item.note ? t("row.supplyThis", { what: next.item.note }) : t("row.supply"), bare:next.item.note});
      } else if (next.source) {
        // It waits for a task, not for a person: the title is the list, and the label names the task.
        const closed = isCancelled(next.source) ? t("row.sourceCancelled") : next.source.status === "done" ? t("row.sourceDone") : "";
        Object.assign(brief, {waiting:true, title:name, waitsFor:t("state.waitTask", { name: other }), from:closed, detail:[count, !same && t("row.item", { name: own }), sendTo, due].filter(Boolean).join(" · ")});
      } else Object.assign(brief, {act:"prepare", lead:t("row.prepare")});
      return brief;
    }
    const title = askedThing(data, task, req);
    if (reviewable(req)) {
      const round = req.rounds.at(-1), from = round.person || person;
      const reviewer = req.returnTo && !me(req.returnTo) ? req.returnTo : "", version = versionInBrief(round.artifacts), what = version || t("row.documents");
      return {title, from:t("row.handedIn", { name: from, version }).trim(), waiting:!!reviewer, check:true, contact:reviewer, day:round.receivedDate, route:"home-check", act:"check", lead:t("row.checkFrom", { name: from, what }), bare:t("row.fromVersion", { name: from, what }),
        cta:reviewer ? "do.checkRecord" : "do.checkIn", detail:t("row.received", { day: dayLabel(round.receivedDate) }), roundId:round.id};
    }
    if (req.state === "waiting" || inbound && req.state === "revise") {
      const due = inbound ? req.due : req.expectedDate, follow = req.followOn || due;
      if (req.assignment && me(req.person)) {
        const back = req.returnTo && !me(req.returnTo) ? t("row.returnTo", { name: req.returnTo }) : "", again = req.state === "revise";
        return {title, day:due, route:"home-receive", cta:"do.receive", act:again ? "supply" : "finish", lead:again ? req.reply ? t("row.supplyThis", { what: req.reply }) : t("row.supply") : t("row.pleaseFinish"), bare:again ? req.reply : "",
          detail:[!again && req.reply, back, due && t("row.handIn", { day: dayLabel(due) })].filter(Boolean).join(" · ")};
      }
      return {title, waiting:true, contact:req.person, day:follow, route:req.assignment ? "home-receive" : "home-reply",
        late:inbound ? due : "", cta:inbound ? "do.receive" : "do.reply", secondary:follow && follow <= today ? "do.follow" : "do.moveFollow",
        detail:[req.state === "revise" && (req.reply ? t("row.supplyThis", { what: req.reply }) : t("row.supply")), followTiming(due, req.followOn, today, inbound), ...(req.assignment ? neededFor(data, task) : [])].filter(Boolean).join(" · ")};
    }
    const again = req.state === "revise";
    return {title, day:req.due, route:"home-send", cta:inbound ? "do.asked" : "do.sent", act:inbound ? "ask" : again ? "change" : "send",
      lead:inbound ? t("row.askFrom", { name: person }) : again ? req.reply ? t("row.changeAskedThat", { name: person, what: req.reply }) : t("row.changeAsked", { name: person }) : t("row.sendWhenReady", { name: person }), bare:t(inbound ? "row.askedOf" : "row.prepareFor", { name: person }),
      detail:[!again && req.reply, req.due && t("row.due", { day: dayLabel(req.due) })].filter(Boolean).join(" · ")};
  }

  function requestBriefs(data, task, req, today) {
    const brief = requestBrief(data, task, req, today);
    if (!req.items) return [brief];
    // Sent more than once to the same person and not answered: still one thing to wait for. The button answers the earliest; the row stays for the rest.
    const byPerson = new Map();
    for (const round of req.rounds.filter(round => round.state === "waiting")) {
      const contact = round.person || req.person || t("row.other");
      (byPerson.get(contact) || byPerson.set(contact, []).get(contact)).push(round);
    }
    const waiting = [...byPerson].map(([contact, rounds]) => {
      const [round] = rounds, pending = [...new Set(rounds.flatMap(item => (item.items || []).filter(row => !row.response).map(row => row.title)))];
      return {title:askedThing(data, task, req), contact, waiting:true,
        day:req.followOn || req.expectedDate, route:"round-reply", roundId:round.id, cta:"do.reply",
        detail:[round.sentDate ? t("row.sentDay", { day: dayLabel(round.sentDate) }) : t("row.sentOut"), rounds.length > 1 && t("row.times", { n: rounds.length }), req.followOn ? t("row.followOn", { day: dayLabel(req.followOn) }) : req.expectedDate && t("row.expected", { day: dayLabel(req.expectedDate) }), pending.join(t("list.comma"))].filter(Boolean).join(" · ")};
    });
    if (!waiting.length) return [brief];
    // All of it is sent (`waiting`): then there is nothing for me to send, also when what was sent was written down by an older version and compares as different.
    return lists.nextItem(data, req) || req.state !== "waiting" && lists.hasUnsent(data, req) || lists.hasNewer(data, req) ? [brief, ...waiting] : waiting;
  }

  // The date half of a home row's label (see rowLabel): how urgent its date is.
  // Lateness is dueInfo's call, the same one the case page and the 今日要處理 panel use.
  function homeTag(day, today, lapsed = true, time = "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "")) return [t("date.none"), ""];
    const info = dueInfo({ due: day, dueTime: time, status: "queue" });
    if (info.overdue && lapsed) return [info.days === 0 ? t("state.overtime") : i18n.overdue(info.days), "is-overdue"];
    if (day === today) return [t("state.today"), "is-today"];
    return [dayLabel(day, "", true), ""];
  }
  // ---- The one rule for the label on a home row and in 「今日要處理」 (用語表 GLOSSARY-UI.md「首頁標籤」):
  // a deadline that is late or today comes first (逾期 N 天／今天), otherwise what I have to do (核對／補件／確認完成) or whom I wait for (等小林),
  // otherwise simply when it is due. `kind` is the state the label shows, `action` the other half (its name) that a row with a date can still say elsewhere.
  function rowLabel(dateTag, { following = false, whom = "", check = false, confirm = false, needsMe = false } = {}) {
    const action = following ? "waiting" : check ? "check" : confirm ? "confirm" : needsMe ? "supply" : "", actionText = following ? whom : action && t("state." + action);
    const [text, tone] = dateTag[1] || !action ? dateTag : [actionText, ""], kind = tone === "is-overdue" ? "late" : tone === "is-today" ? "today" : action;
    return { text, tone, kind, action, actionText, tier: stateTier(kind) };
  }
  // 等〈對象〉 stays on one line: a long name is cut, and is whole in the title and on the task page.
  // `twice`: the button of the row says the same word, so the label is not shown beside it.
  const tagHTML = ({ text, tone = "", kind = "" }, twice = false, forTask = false) => stateTag(kind, e(text), `d-home-due${tone ? " " + tone : ""}`, `${twice ? " data-twice" : ""}${kind === "waiting" ? ` title="${e(text)}"${forTask ? " data-for-task" : ""}` : ""}`);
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
    const mine = [], following = [], todaysAgenda = [], linesShown = new Set(), today = localISODate();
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
        const label = t(first ? "row.caseFirst" : "row.caseReady"), cta = t(first ? "do.planTask" : "do.deliver");
        // Case-level prompts are not task work; the panel already has the case deadline for the same case.
        mine.push({day:data.deadlineDate, caseLevel:true, urgent:false, projectId:project.id, html:`<div class="d-next-ask is-split" data-project="${e(project.id)}"><button type="button" class="d-home-open" data-open-project="${e(project.id)}" aria-label="${tx("row.openCase", { name: project.name })}"></button><span>${label}</span><button type="button" class="d-home-action" data-delivery-action="${first ? "home-first" : "home-deliver"}" data-project="${e(project.id)}">${cta}</button></div>`});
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
          const dateTag = !opts.received || late ? tag : taskLate ? homeTag(taskLate, today) : [t("date.none"), ""];
          const label = rowLabel(dateTag, { following: group === following, whom: opts.waitsFor || waitWords(opts.who), check: opts.check, confirm: opts.confirm, needsMe: opts.needsMe });
          const state = dueInfo({ due: late || day, dueTime: late ? "" : time, status: "queue" });
          const soon = ["overdue", "today", "soon"].includes(state.state);
          const urgent = group === mine ? (!opts.plain && (opts.needsMe || soon)) || Boolean(opts.high) : tag[1] === "is-overdue" || ["overdue", "today"].includes(state.state);
          return { label, overdue: tag[1] === "is-overdue", today: tag[1] === "is-today", days: state.days, urgent, dueAt: state.dueAt === Infinity ? 0 : state.dueAt };
        };
        // opts.names: the step the button completes. opts.fold / opts.under: a control beside the row, and what it unfolds. opts.covers: every step this row speaks for.
        const add = (group, title, day, route, cta, detail = "", extra = "", secondary = "", opts = {}) => {
          const target = `data-project="${e(project.id)}" data-work="${e(task.id)}" ${extra}`;
          let late = opts.late && opts.late < today ? opts.late : "";
          if (opts.fromRequest && !late && taskLate && !dueInfo({ due: day, status: "queue" }).overdue) { late = taskLate; detail = [detail, t("row.taskPassed", { day: dayLabel(taskLate) })].filter(Boolean).join(" · "); }
          const info = describe(group, day, opts.time, late, opts);
          // 我在跟進 says whom one waits for once: in the label, or first in the line below when the label is a date.
          // What is mine says what to do once: by the button, or in the label (in a part of 今日, by its name); the panel has no button and names it in its label.
          const places = [task.title, parent && !isCancelled(parent) && parent.title], label = info.label.text, waits = group === following;
          // On home the line below is one line: what is only worth knowing on the task's own page (`rest`, whose step it is, a follow-up on the very day) is in the title and in the panel.
          const full = [detail, opts.rest].filter(Boolean).join(" · "), brief = detail.split(" · ").filter(text => text !== t("row.followSame")).join(" · ");
          const lineOf = (places, detail) => waits ? waitingRow({ title, whom: opts.waitsFor || waitWords(opts.who), label, project: project.name, from: opts.from, places, detail }) : opts.act && askRow({ ...opts, title, label, kinds: [info.label.kind, cta], project: project.name, places, detail });
          const line = lineOf([], brief), whole = lineOf(places, full);
          const context = line ? line.note : [project.name, where(title), detail, opts.lead].filter(Boolean).join(" · "), panelNote = !waits && opts.act ? askRow({ ...opts, title, label, kinds: [info.label.action], project: project.name, places, detail: full }).note : whole ? whole.note : [context, opts.rest].filter(Boolean).join(" · ");
          const twice = !waits && Boolean(info.label.action) && info.label.kind === info.label.action && Boolean(saidBy[info.label.action]?.includes(cta)), words = t(cta);
          const tag = tagHTML(info.label, twice, Boolean(opts.waitsFor)), lineTag = Boolean(info.label.kind), step = route === "home-step" && !opts.names && (extra.match(/data-item="([^"]*)"/) || [])[1];
          // In front the mark of its state (for a plain sub-task the box that finishes it); after the name the state in words; a date that is no state begins the line below.
          const mark = step ? `<label class="d-home-mark pt ${stateLook(info.label.kind)}"><input type="checkbox" class="d-home-tick d-tree-check" data-delivery-check="${step}" data-work="${e(task.id)}" aria-label="${tx("row.finish", { name: title })}"></label>` : `<span class="d-home-mark pt ${stateLook(info.label.kind)}" aria-hidden="true">${ic(dotIcon(info.label.kind))}</span>`;
          const text = `<span class="d-home-text">${mark}<span class="d-home-line"><strong>${e(title)}</strong>${lineTag ? tag : ""}</span><small title="${e([whole?.whom, whole ? whole.note : panelNote].filter(Boolean).join(" · "))}">${lineTag ? "" : tag + " "}${line ? waitingNoteHTML(line) : e(lineTag ? context : context.split(" · ").filter(part => part === project.name || !part.endsWith(label)).join(" · "))}</small></span>`, does = `${e(words)}${opts.names ? `<span class="d-home-cut">${e(opts.names)}</span>` : ""}`;
          const followButton = opts.fold || (secondary ? `<button type="button" class="d-home-follow" data-delivery-action="home-follow" ${target}>${t(secondary)}</button>` : "");
          // What a row does (finish, check, receive, send, reply …) is only ever done by its own button; the rest of the row opens the task (PROJECT.md 首頁的列).
          const row = route !== "open"
            ? `<div class="d-home-row is-split" data-route="${route}" ${target}>${openArea(project.id, opts.opens || task, info.label.kind === "waiting" ? info.label.text : "")}<span class="d-home-body">${text}<span class="d-home-acts"><button type="button" class="d-home-action" data-delivery-action="${route}" ${target}${opts.names ? ` title="${e(words + opts.names)}"` : ` aria-label="${tx("row.act", { act: words, name: title })}"`}>${does}</button>${followButton}</span></span></div>`
            : `<button type="button" class="d-home-row" data-delivery-action="${route}" ${target}><span class="d-home-body">${text}<span class="d-home-acts"><span class="d-home-action">${does}</span></span></span></button>`;
          const entry = `<div class="d-home-entry${opts.plain ? " d-home-quiet" : ""}${opts.fold ? " has-fold" : ""}">${row}</div>`;
          group.push({day:day || (opts.needsMe ? today : ""), plain:Boolean(opts.plain), urgent:info.urgent, overdue:info.overdue, today:info.today, days:info.days, needsMe:Boolean(opts.needsMe), check:Boolean(opts.check), key:(extra.match(/data-item="([^"]*)"/) || [])[1] || "", dueAt:info.dueAt, projectId:project.id, taskId:task.id,
            requestId:opts.requestId || "", who:opts.who || "", step:route === "home-step", covers:opts.covers || [], whole:Boolean(opts.whole), kind:opts.kind || "", high:Boolean(opts.high), label:info.label, heading:title, note:panelNote, sourceId:opts.sourceId || "", sourceLate:Boolean(opts.sourceLate), briefKey:opts.briefKey || "", waitsFor:opts.waitsFor || "", handedIn:Boolean(opts.handedIn), attTitle:opts.attTitle || title, attContext:[where(opts.attTitle || title), detail].filter(Boolean).join(" / "),
            html:opts.under ? `<div class="d-home-group">${entry}${opts.under}</div>` : entry});
        };
        for (const req of requests) for (const brief of requestBriefs(data, task, req, today)) {
          const target = 'data-item="' + e(req.id) + '"' +
            (brief.roundId ? ' data-round="' + e(brief.roundId) + '"' : "") +
            (brief.rowId ? ' data-row="' + e(brief.rowId) + '"' : "");
          const needsMe = requestWaitsOnMe(req, brief);
          add(brief.waiting ? following : mine, brief.title, brief.day, brief.route, brief.cta, brief.detail, target, brief.secondary,
            {late:brief.late, who:brief.contact, waitsFor:brief.waitsFor, from:brief.from, act:brief.act, lead:brief.lead, bare:brief.bare, sourceId:brief.sourceId, sourceLate:brief.sourceLate, briefKey:briefKey(task, req, brief), received:brief.route === "home-check", fromRequest:true, needsMe, check:needsMe && brief.check, version:brief.version, rest:brief.rest, requestId:req.id, attTitle:req.title, kind:needsMe && brief.check ? t("status.review") : roundWords(req, req.state, req.person)});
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
          const dayText = step => normalizeDateValue(step.due) ? t("row.due", { day: dayLabel(step.due) }) : ownDue ? t("row.dueInherited", { day: dayLabel(ownDue) }) : "";
          const reopened = finished ? t("row.reopened") : "";
          // What was just ticked off stays in its place, struck through, with 復原: until the row is folded or the page is left.
          if (finishedHere) linesShown.add(task.id);
          if (!named) {
            add(mine, first.title, ordered[0].day, "home-step", "do.finish", [dayText(first), reopened].filter(Boolean).join(" · "), 'data-item="' + e(first.id) + '"', "", {plain:!ordered[0].day, time:firstDue ? first.dueTime : task.dueTime, kind:t("panel.dueKind"), covers:[first.id], opens:first, under: finishedHere ? stepLines(project.id, task, shown.filter(({step}) => !taskOpen(step))) : ""});
          } else {
            // The row is as urgent as the earliest of them, the task itself included.
            const byStep = Boolean(firstDue) && (!ownDue || firstDue <= ownDue), day = byStep ? firstDue : ownDue;
            const contact = String(task.owner || "").trim(), high = whole && !finished && task.priority === "high";
            const detail = [t("row.stepsLeft", { n: count }), ownDue && t("row.taskDue", { day: dayLabel(ownDue) }), firstDue && byStep && t("row.dueOf", { name: first.title, day: dayLabel(firstDue) }),
              whole && contact && !isMe(contact) && t("row.contact", { name: contact }), reopened].filter(Boolean).join(" · ");
            const target = `data-project="${e(project.id)}" data-work="${e(task.id)}"`, opened = homeStepsOpen.has(task.id);
            const fold = count > 1 || opened && finishedHere ? `<button type="button" class="d-home-follow" data-delivery-action="home-steps" ${target} aria-expanded="${opened}">${t(opened ? "do.fold" : "do.unfold")}${ic(opened ? "up" : "down", "sm")}</button>` : "";
            const lines = opened && (count > 1 || finishedHere) ? shown : shown.filter(({step}) => !taskOpen(step));
            const under = lines.length ? stepLines(project.id, task, lines) : "";
            add(mine, task.title, day, "home-step", count > 1 ? "do.finishFirst" : "do.finishThis", detail, `data-item="${e(first.id)}" data-names-task`, "",
              {names:first.title, fold, under, rest:firstDue && !byStep ? t("row.dueOf", { name: first.title, day: dayLabel(firstDue) }) : "", plain:!day, time:byStep ? first.dueTime : task.dueTime, high, kind:t(high ? "state.highPriority" : "panel.dueKind"), covers:openSteps.map(step => step.id), whole});
          }
        }
        if (finished) continue;
        if (toConfirm) {
          add(mine, task.title, "", "home-complete", "do.confirm", assignment.returnTo && assignment.returnTo !== "我" ? t("row.returnTo", { name: assignment.returnTo }) : "", "", "", {act:"confirm", lead:t("row.acceptedHandIn"), bare:t("row.acceptedHandIn"), needsMe:true, confirm:true, kind:t("state.confirm")}); // i18n-data
        }
        if (sentForReview) {
          const review = task.reviewRounds.findLast(round => round.state === "waiting") || task.review;
          const mineToReview = review?.person === "我"; // i18n-data
          add(mineToReview ? mine : following, task.title, review?.expectedDate, "open", "do.open", [!review?.person && t("row.noReviewer"), review?.expectedDate && t("row.expected", { day: dayLabel(review.expectedDate) })].filter(Boolean).join(" · "), "", "", {act:mineToReview ? "check" : "", lead:t("row.checkResult"), bare:t("row.taskHandedIn"), needsMe:mineToReview, check:true, who:mineToReview ? "" : review?.person, from:review?.person ? t("row.sentOut") : "", kind:t("status.review")});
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
            const contact = owner && !isMe(owner) && !task.listOutput ? owner : "";
            const title = task.title;
            const when = deadline || appointment?.date;
            const detail = [deadline ? t("row.taskDue", { day: dayLabel(deadline) }) : workAppointmentLabel(appointment), contact && t("row.contact", { name: contact }), openSteps.length + (waitingOnChildren ? 1 : 0) && t("row.stepsOpen"), ...neededFor(data, task)].filter(Boolean).join(" · ");
            // A contact is only who the work is dealt with: nobody has taken it, so it stays 輪到我. 我在跟進 needs an assignment.
            // Everything below is done but the task itself is not marked: say so and offer the one tap, instead of a header that reads N/N with nothing to do.
            const allBelowDone = !task.listOutput && !contact && task.status !== "done" && liveKids(data, task.id).length > 0 && !openSteps.length && !waitingOnChildren;
            if (allBelowDone) { add(mine, title, when, "home-complete", "do.confirm", deadline ? t("row.taskDue", { day: dayLabel(deadline) }) : "", "", "", {act:"confirm", lead:t("row.stepsDone"), bare:t("row.stepsDone"), needsMe:true, confirm:true, kind:t("state.confirm")}); continue; }
            add(mine, title, when, "open", "do.open", detail, "", "", task.listOutput ? {act:"check", lead:t("row.checkResult"), bare:t("row.resultHandedIn"), handedIn:true, needsMe:true, kind:t("status.review"), check:true} : contact ? {time:deadline ? task.dueTime : "", kind:t("panel.dueKind")} : {lead:statusWord(task.status), plain:!when, time:deadline ? task.dueTime : "", high:task.priority === "high", kind:t(task.priority === "high" ? "state.highPriority" : "panel.dueKind")});
          }
        }
      }
    }
    const folded = foldRows(mine, following);
    // Its last sub-task is done and the task asks for something else now (確認完成): the same row, so the finished lines stand under it. What the task asks for besides
    // (something to check) is another row, which was there before: then the lines stay by themselves where the sub-task was (see homeKept).
    for (const [taskId, projectId] of freshTasks()) {
      const row = !linesShown.has(taskId) && mine.find(item => item.projectId === projectId && item.taskId === taskId && !item.requestId);
      if (row) { linesShown.add(taskId); row.html = `<div class="d-home-group">${row.html}${freshLines(projectId, taskId)}</div>`; }
    }
    for (const row of mine) row.linesHere = linesShown.has(row.taskId) && !row.requestId;
    return { mine, following, folded, todaysAgenda, today };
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
    justDone.clear(); homeKept.clear(); letGo(); road = null;
  }
  // 勾完一項，頁面上沒有一列移動：勾之前量下每一列（和它們上面的頁首、任務摘要）多高，離開這一頁之前照那個高度畫。
  // 勾完的那一列剛好那麼高，名稱、說明欄、復原在裡面排；別的列與頁首只是不會變矮。視窗寬度一變就不再照舊高度。
  let held = null;
  // 在這些列上面、會因為少一項而變矮的：頁首、任務摘要，手機上還有「要處理與跟進」。
  const aboveRows = () => uiState.surface !== "project" ? [] : [["head", projectRoomHeader.querySelector(".project-heading-status")], ...[".d-attention"].map(name => [name, projectRoomContent.querySelector(name)])].filter(([, el]) => el);
  function holdHeights() {
    const rows = new Map(); let first = Infinity;
    for (const row of document.querySelectorAll(".d-tree-row[data-work-row]")) {
      const { height, top } = row.getBoundingClientRect(); if (!height) continue;
      first = Math.min(first, top);
      const name = row.querySelector(".nm"); rows.set(row.dataset.workRow, { height, lines: name ? Math.max(1, Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight))) : 1 });
    }
    const home = new Map(homeRows().map(([id, el]) => [id, { height: el.getBoundingClientRect().height, acts: el.closest(".has-fold") && el.querySelector(".d-home-acts")?.getBoundingClientRect().width }]));
    held = { width: innerWidth, rows, home, lead: projectRoomContent.querySelector(".lead0")?.getBoundingClientRect().height, above: new Map(aboveRows().map(([name, el]) => [name, el.getBoundingClientRect()]).filter(([, box]) => box.bottom <= first + 1).map(([name, box]) => [name, box.height])) };
  }
  const homeRows = () => { const seen = new Set(); return [...document.querySelectorAll(".d-home-stop .d-home-row[data-work]:not(.d-home-sub)")].filter(el => el.checkVisibility()).map(el => [el.dataset.work + "/" + el.querySelector("strong").textContent, el]).filter(([key]) => !seen.has(key) && seen.add(key)); }; // known by its name: the button of a merged row goes on to the next step, and two rows can be of one task
  function holdAbove() {
    if (!held) return;
    for (const [id, el] of homeRows()) if (held.home.has(id)) { const { height, acts } = held.home.get(id), now = el.querySelector(".d-home-acts"); el.style.minHeight = height + "px"; if (acts && now) { now.style.width = acts + "px"; now.classList.add("is-held"); el.closest(".d-home-entry").classList.add("has-fold"); } } // the next step's name takes no more width than the last one's did
    for (const [name, el] of aboveRows()) if (held.above.has(name)) { el.style.minHeight = held.above.get(name) + "px"; if (name === "head" && !phoneLayout.matches) el.style.height = el.style.minHeight; } // a new mark takes a second line: there is room for it in the padding
  }
  function letGo() {
    if (!held) return;
    held = null; for (const [, el] of [...aboveRows(), ...homeRows()]) { el.style.minHeight = el.style.height = ""; const acts = el.querySelector(".d-home-acts.is-held"); if (acts) { acts.style.width = ""; acts.classList.remove("is-held"); } }
    document.querySelectorAll(".d-tree-row.is-held").forEach(row => { row.classList.remove("is-held"); for (const name of ["--held", "--lines"]) row.style.removeProperty(name); });
  }
  const heldRow = id => { const row = held?.rows.get(id); return row ? [" is-held", `--held:${row.height}px;--lines:${row.lines}`] : ["", ""]; };
  window.addEventListener("resize", () => { if (held && held.width !== innerWidth) letGo(); });
  const isFresh = step => step.status === "done" && justDone.has(step.id);
  const freshTasks = () => new Map([...justDone.values()].map(state => [state.parentId, state.projectId]));
  // The plain sub-tasks of a task by date, one without a date held to its task's; the same order before and after ticking.
  function stepsInOrder(data, task) {
    const ownDue = normalizeDateValue(task.due);
    return lightChildren(data, task).map((step, index) => ({ step, index, day: normalizeDateValue(step.due) || ownDue })).sort((a, b) => (a.day || "9999").localeCompare(b.day || "9999") || a.index - b.index);
  }
  const openArea = (projectId, task, tip = "") => `<button type="button" class="d-home-open"${tip ? ` title="${e(tip)}"` : ""} data-delivery-action="open" data-project="${e(projectId)}" data-work="${e(task.id)}" aria-label="${tx("row.openTask", { name: task.title })}"></button>`;
  function stepLines(projectId, task, list) {
    return `<div class="d-home-substeps">${list.map(({ step }) => {
      const done = step.status === "done", id = "home-tick-" + step.id, due = normalizeDateValue(step.due), day = due ? t("row.due", { day: dayLabel(due) }) : task.due ? t("row.dueInherited", { day: dayLabel(normalizeDateValue(task.due)) }) : "";
      return `<div class="d-home-row d-home-sub${done ? " is-done" : ""}" data-project="${e(projectId)}" data-work="${e(task.id)}" data-item="${e(step.id)}">${openArea(projectId, step)}<label class="d-home-tick-hit"><input type="checkbox" class="d-home-tick" id="${e(id)}" data-delivery-check="${e(step.id)}" data-work="${e(task.id)}" aria-label="${tx("row.finish", { name: step.title })}" ${done ? "checked" : ""}></label><strong>${e(step.title)}</strong>${done ? doneTools(projectId, step) : `<small>${e(day)}</small><label class="d-home-action" for="${e(id)}">${t("do.finish")}</label>`}</div>`;
    }).join("")}</div>`;
  }
  function freshLines(projectId, taskId) {
    const data = workspaceData[projectId], task = data?.tasks.find(item => item.id === taskId), list = task ? stepsInOrder(data, task).filter(({ step }) => isFresh(step)) : [];
    return list.length ? stepLines(projectId, task, list) : "";
  }
  const noteLabel = state => state.note ? t("done.noteIs", { note: state.note }) : state.files ? t("done.files", { n: state.files }) : t("done.add");
  function doneTools(projectId, step) {
    const state = isFresh(step) && justDone.get(step.id);
    if (!state) return "";
    return `<span class="d-done${state.open ? " is-open" : ""}" data-done="${e(step.id)}"><input type="text" class="d-done-text" maxlength="500" placeholder="${t("done.placeholder")}" aria-label="${tx("done.label", { name: step.title })}" value="${e(state.draft)}"><label class="d-done-act d-done-file">${t("done.file")}<input type="file" class="visually-hidden" multiple aria-label="${tx("done.fileLabel", { name: step.title })}"></label><button type="button" class="d-done-act d-done-more" data-delivery-action="done-note" data-project="${e(projectId)}" data-item="${e(step.id)}" aria-label="${tx("done.addLabel", { name: step.title })}">${e(noteLabel(state))}</button>${undoButton(workspaceData[projectId], { id: state.entryId }, step.title)}</span>`;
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
    for (const copy of copiesOf(data, state.entryId)) { copy.detail = state.base + (text ? "：" + text : ""); copy.said = { ...copy.said, detail: [text ? said("log.colon", { a: state.base, b: text }) : state.base] }; if (text) copy.note = text; else delete copy.note; }
    step.completionNote = text; delete step.completionSaid;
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
      showToast(files.length > 1 ? t("done.attachedMany", { n: files.length }) : t("done.attached", { name: files[0].name }));
    } catch (error) { state.files = had; showToast(userMessage(error, { what: t("say.notAttached"), impact: t("say.entrySame"), next: t("say.pickAgain") })); } //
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
    const was = homeKept.get(task.id);
    return { projectId, taskId: task.id, named: Boolean(was?.named || unit.querySelector("[data-names-task]") || !unit.querySelector('[data-route="home-step"]')), height: Math.round(unit.getBoundingClientRect().height), part: part.dataset.homePart, reason: unit.closest(".d-home-band")?.dataset.reason || "", index: [...unit.parentElement.children].filter(item => item.matches(".d-home-stop, .d-home-group, .d-home-entry")).indexOf(unit) };
  }
  // The one way a sub-task is ticked or unticked, whichever page it is on.
  function tick(projectId, step, done, control) {
    const data = workspaceData[projectId], focused = control === document.activeElement || control.contains(document.activeElement);
    const from = [".road", "time-strip"].find(part => control.closest(part)); // a task page shows a sub-task twice
    leavePage(); begin();
    try { toggleLight(data, step, done); } catch (error) { pendingBefore = null; showToast(userMessage(error, { ...unchangedStatus(), what: t(done ? "say.cantFinish" : "say.cantReopen", { name: step.title }) })); return false; } // blocked by a condition: say so, never a silent no-op
    const entry = toggleLight.last, spot = done && homeSpot(control, projectId, toggleLight.parent), kept = justDone.get(step.id);
    for (const [id, state] of justDone) { clearTimeout(state.timer); if (id !== step.id) state.open = false; }
    if (done) justDone.set(step.id, { projectId, parentId: step.parentId, entryId: entry.id, base: entry.detail, note: "", draft: "", files: 0, open: true }); else justDone.delete(step.id);
    if (spot) homeKept.set(spot.taskId, spot);
    holdHeights();
    if (!commit()) { if (kept) justDone.set(step.id, kept); else justDone.delete(step.id); if (spot) homeKept.delete(spot.taskId); return false; }
    if (done) restNote(step.id);
    // The button that names the next thing keeps the focus, as it keeps its place under the pointer; a box keeps its own.
    const check = `input[data-delivery-check="${CSS.escape(step.id)}"]`, named = control.dataset.deliveryAction;
    if (focused) { const at = from && projectRoomContent.querySelector(from) || (uiState.surface === "project" ? projectRoomContent  : listView.hidden ? mobileOverview : listView); (named && at.querySelector(`button[data-delivery-action="${named}"][data-work="${CSS.escape(step.parentId)}"]`) || at.querySelector(check))?.focus({ preventScroll: true }); }
    showToast(t(done ? "done.said" : "done.reopened", { name: step.title }), { label: t("common.undo"), run: () => takeBack(projectId, entry.id) });
    return true;
  }
  function takeBack(projectId, entryId) {
    const data = workspaceData[projectId], entry = data?.activity.find(item => item.id === entryId), removed = entry?.undo?.removed || entry?.undo?.file; let task;
    begin();
    try { task = undoDone(data, entryId); } catch (error) { pendingBefore = null; return showToast(userMessage(error, { what: t("say.notUndone"), next: t("say.seeTask") })); } //
    if (!commit(entry.completes || entry.reopens ? t("done.takenBack", { name: task.title, status: statusWord(task.status) }) : t(removed ? "done.takenBackRemoved" : "done.takenBackRecord", { name: recordWords(entry, "title") }))) return;
    for (const [id, state] of justDone) if (state.entryId === entryId) { clearTimeout(state.timer); justDone.delete(id); if (![...justDone.values()].some(other => other.parentId === state.parentId)) homeKept.delete(state.parentId); }
  }
  // The order of home and of the panel: dated rows by date, then what has no date and nobody waiting.
  // In 今日 the late ones lead; then, everywhere, dated rows by date and last what has no date and nobody waiting.
  const lateFirst = (a, b) => (todayReason(b)?.[0] === "overdue") - (todayReason(a)?.[0] === "overdue") || byDay(a, b);
  const byDay = (a, b) => Boolean(a.plain) - Boolean(b.plain) || (a.day || "9999").localeCompare(b.day || "9999");
  // 今日要處理 reads the same rows; only the ones that need attention (late, due soon, waiting on me) are listed.
  // The panel has no button that names the action, so a row labelled by its date also names it: 「逾期 4 天 · 核對」.
  function panelLabel(row) {
    const { text, tone, action, actionText } = row.label;
    if (!tone && !action && row.high) return t("state.highPriority");
    return [text, actionText !== text && actionText].filter(Boolean).join(" · ");
  }
  function attentionTaskItems() {
    const { mine, following } = todayRows();
    return [...mine, ...following].filter(row => row.urgent).map(row => ({ counted: mine.includes(row) && Boolean(todayReason(row)), days: row.days, late: row.overdue, type: "task", dated: row.overdue || row.kind === t("panel.dueKind"), tag: panelLabel(row), tone: row.label.tone, mark: row.label.kind, tier: row.label.tier, priority: row.overdue || row.day && row.day <= localISODate() ? 0 : 1, dueAt: row.dueAt, projectId: row.projectId, tab: "board", recordId: row.taskId,
      requestId: row.requestId || undefined, kind: row.requestId ? row.kind : row.overdue ? t("state.late") : row.kind || t("panel.dueKind"), title: row.attTitle, context: row.attContext, heading: row.heading, note: row.note }));
  }

  // 「今日 N」: what is due today, already late, or handed back for me to check, counted from the same rows as home 「輪到我」.
  // Each row is counted once, in this order: to check (its tag date is when it came back, not a deadline), overdue, due today. Waiting on someone else (我在跟進), future dates,
  // today's appointments, case-level prompts, and work asking me to supply missing items are not part of it.
  // 今日 N = what is in my hands and needs me now. Each row is counted once, for the first reason that fits.
  // A new reason someone can be waiting on me for (an approval, a report handed up) is one more line here.
  const todayReasons = [
    ["toCheck", "state.check", row => row.check],
    ["overdue", "state.late", row => row.overdue],
    ["today", "state.today", row => row.today],
    ["waitingOnMe", "state.supply", row => row.needsMe]
  ];
  const todayReason = row => row.caseLevel ? undefined : todayReasons.find(item => item[2](row));
  function todayCount(projectId = "") {
    const items = [];
    const inOrder = homeParts(todayRows(projectId || "").mine).now; // the parts of home, in their order: the panel is the same list
    for (const row of homeReasons.flatMap(id => inOrder.filter(item => homeReason(item) === id))) {
      const reason = todayReason(row);
      if (reason) items.push({ state: reason[0], label: t(reason[1]), tag: panelLabel(row), tone: row.label.tone, mark: row.label.kind, tier: row.label.tier, projectId: row.projectId, taskId: row.taskId, requestId: row.requestId, key: row.key, title: row.attTitle, context: row.attContext, heading: row.heading, note: row.note, days: reason[0] === "overdue" ? Math.max(0, -(row.days ?? 0)) : 0 });
    }
    const count = state => items.filter(item => item.state === state).length;
    return { total: items.length, overdue: count("overdue"), dueToday: count("today"), toCheck: count("toCheck"), waitingOnMe: count("waitingOnMe"), items };
  }
  // What 今日要處理 shows below the counted rows, never part of N: dated within a week (期限、行程、重要日期), and the rest that is worth a look
  // (a case or a key date already late, someone else running late, high priority without a near date). Problems have their own button.
  function beyondToday(projectId = "") {
    const rest = getAttentionItems().filter(item => !item.counted && item.type !== "issue" && (!projectId || item.projectId === projectId));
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
  const mapKinds = ["late", "issue", "today", "check", "confirm", "supply", "waiting"]; // in the order of importance; the words are state.*
  const mapStatus = (kind, text, count = 1) => ({ kind, tier: stateTier(kind), text, count });
  const counted = (kind, n) => mapStatus(kind, t("state.counted", { name: t("state." + kind), n }), n);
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
        if (problems) list.push(counted("issue", problems));
        if (due.state === "today" || rows.some(row => row.mine && row.label.tone === "is-today")) list.push(mapStatus("today", t("state.today")));
        const asked = new Set(rows.filter(row => row.mine).map(row => row.label.action));
        for (const kind of ["check", "confirm", "supply"]) if (asked.has(kind)) list.push(mapStatus(kind, t("state." + kind)));
        const waits = rows.filter(row => !row.mine);
        const people = waits.filter(row => !row.waitsFor).map(row => row.who);
        if (waits.length) list.push(mapStatus("waiting", people.length ? waitWords(...people) : waits[0].waitsFor));
      }
      own.set(key, list);
      return list;
    }
    // Added up: each thing once, under its most important status; problems by their own number, so a case adds up to its 問題 N.
    // Asked only about what is below a task (its own row is right there, with its own state), the sub-tasks are counted one by one.
    function total(project, tasks, looseIssues = 0) {
      const counts = new Map(), add = (kind, n) => n && counts.set(kind, (counts.get(kind) || 0) + n);
      const ids = new Set(tasks.map(task => task.id)), order = mapKinds, things = new Map();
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
      return mapKinds.filter(kind => counts.has(kind)).map(kind => counted(kind, counts.get(kind)));
    }
    const issuesIn = project => issuesOf.get(project.id) || [];
    return { of, total, issuesIn };
  }
  // At most two are named; the rest is one number.
  function mapSummary(list) {
    const rest = list.slice(2).reduce((sum, item) => sum + item.count, 0);
    return [...list.slice(0, 2).map(item => item.text), rest && t("state.other", { n: rest })].filter(Boolean).join(" · ");
  }
  // What one node says. Folded, it speaks for what is below it as well; unfolded, only for itself.
  function mapNodeStatus(reader, project, task, folded) {
    const data = workspaceData[project.id], own = reader.of(project, task);
    const below = folded ? reader.total(project, liveBelow(data, task.id)) : [];
    const list = below.length ? reader.total(project, [task, ...liveBelow(data, task.id)]) : own;
    return { own, below, list, kind: list[0]?.kind || "", tier: list[0]?.tier || "normal", text: below.length ? mapSummary(list) : own[0]?.text || "", summed: below.length > 0 };
  }
  function mapGoalStatus(reader, project) {
    const data = workspaceData[project.id], tasks = liveBelow(data, ""), ids = new Set(tasks.map(task => task.id));
    const list = reader.total(project, tasks, reader.issuesIn(project).filter(issue => !ids.has(issue.taskId)).length);
    const deadline = getProjectSnapshot(project).deadline;
    if (data.lifecycle === "active" && deadline.state === "overdue") list.unshift(mapStatus("late", deadline.days < 0 ? t("case.lateBy", { n: -deadline.days }) : t("case.overdue")));
    return { tier: list[0]?.tier || "normal", text: mapSummary(list), full: list.map(item => item.text).join(" · "), deadline: deadline.state === "overdue" ? "urgent" : deadline.state === "today" ? "attention" : "normal" };
  }
  const liveBelow = (data, id) => liveKids(data, id).flatMap(task => [task, ...liveBelow(data, task.id)]);
  // Text, colour and shape together: ▲ urgent, ● for me to handle, ○ waiting on someone, a small dot when all is well.
  const mapMark = (tier, text) => `<span class="d-map-mark" data-tier="${tier}"><i class="map-glyph" aria-hidden="true"></i><span>${text.includes(" · ") ? text.split(" · ").map((part, index, parts) => `<span>${e(part)}${index < parts.length - 1 ? " ·" : ""}</span>`).join(" ") : e(text)}</span></span>`;

  // The case an extension came from: its id is stored, and the name shown is kept in step when that case is renamed.
  const originName = data => data.origin?.name || getProject(data.origin?.projectId)?.name || "";
  // The red line of 我的任務 goes from 逾期 to the late ones after the first (the first stands beside the word). It ends at the middle of each row; how high that is depends on
  // how the words wrap and on what is unfolded, so it is measured: at every drawing of the list and whenever its size changes (window, text size, a font that arrives late).
  const homeResize = new ResizeObserver(() => placeHomeLines());
  function placeHomeLines() {
    for (const svg of listView.querySelectorAll(".d-home-trunk")) {
      const band = svg.parentNode, box = band.getBoundingClientRect(), name = band.querySelector("h3"), marks = [...band.querySelectorAll(".d-home-stop.is-lead .d-home-row:not(.d-home-sub, .is-kept) .d-home-mark > :is(.ico, input)")];
      if (!svg.getClientRects().length || !marks.length) { svg.innerHTML = ""; continue; }
      // One line out of 「逾期 N」, a trunk, and to the left of each mark; one path, or it is brighter where two lie on each other.
      const words = document.createRange(); words.selectNodeContents(name); const from = words.getBoundingClientRect();
      const x0 = Math.round(from.right - box.left) + 8, ends = marks.map(mark => { const at = mark.getBoundingClientRect(); return [Math.round(at.left - box.left) - 4, Math.round((at.top + at.height / 2 - box.top) * 2) / 2]; });
      const top = from.top + from.height / 2 - box.top, first = ends[0], straight = Math.abs(first[1] - top) < 9, y0 = straight ? first[1] : Math.round(top), x = Math.max(x0 + 2, first[0] - 16), last = ends.at(-1);
      svg.style.width = Math.max(...ends.map(end => end[0])) + "px";
      const d = [straight ? `M${x0} ${y0}H${first[0]}` : `M${x0} ${y0}H${x}`, ends.length > 1 || !straight ? `M${x} ${y0}V${last[1] - 12}` : "", ...ends.slice(straight ? 1 : 0).map(([end, y]) => `M${x} ${y - 12}Q${x} ${y} ${Math.min(end, x + 12)} ${y}H${end}`)].join("");
      svg.innerHTML = `<path class="is-urgent" d="${d}"/>`;
    }
  }
  function drawHomeLines() {
    homeResize.disconnect(); placeHomeLines();
    for (const stop of listView.querySelectorAll(".d-home-band[data-reason=late] .d-home-stop")) homeResize.observe(stop);
  }
  // From the number to each of its reasons. The colour runs from the accent at the number to that of a line; the way to 逾期 is red.
  function homeFan(reasons) {
    const phone = phoneLayout.matches, step = phone ? 44 : 28, width = phone ? 84 : 116, height = reasons.length * step, middle = height / 2, at = index => step * (index + .5); // on the phone each reason is as high as a finger needs
    const line = (item, index) => `<path${item.id === "late" ? ' class="is-urgent"' : ' style="stroke:url(#d-now-line)"'} d="${Math.abs(at(index) - middle) < 1 ? `M0 ${middle}H${width - 6}` : `M0 ${middle}C${width * .52} ${middle} ${width * .42} ${at(index)} ${width - 6} ${at(index)}`}"/>`;
    return `<svg class="flow d-now-fan" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><defs><linearGradient id="d-now-line" gradientUnits="userSpaceOnUse" x1="0" x2="${width}"><stop class="g0"/><stop class="g1" offset=".6"/></linearGradient></defs>${reasons.map(line).reverse().join("")}</svg>`;
  }
  // 我的任務. Left, only what is asked of me today: the number, why, and the list in the same parts. Right, what comes: 最近的交付, 我在跟進, 之後到期, 其他任務. On the phone one under the other.
  function myWorkHome() {
    if (workspaceUnreadable) return unreadableCard();
    if (!getPortfolioProjects().length) return noCasesPage(t("home.firstTitle"), t("home.firstText"));
    const { mine, following, todaysAgenda } = todayRows(uiState.focusProjectId);
    const { now, later, other, asks } = homeParts(mine);
    following.sort(byDay);
    const count = todayCount(uiState.focusProjectId);
    const reasons = homeReasons.map(id => ({ id, count: now.filter(row => homeReason(row) === id).length })).filter(item => item.count);
    // What was finished here and has no row any more keeps its place until the page is left. It is not counted.
    // A row that has more to press (the next step, 確認完成) keeps its place too, although its reason may be another one now: the numbers say what is true, the row does not run away.
    const kept = [...homeKept.values()].filter(spot => (!uiState.focusProjectId || spot.projectId === uiState.focusProjectId) && freshLines(spot.projectId, spot.taskId)).map(spot => {
      const row = mine.find(item => item.projectId === spot.projectId && item.taskId === spot.taskId && item.linesHere);
      return row ? { ...row, part: spot.part, reason: spot.reason, index: spot.index, row } : { ...spot, html: keptRow(spot) };
    }).filter(spot => spot.html).sort((a, b) => a.index - b.index), pinned = new Set(kept.map(spot => spot.row).filter(Boolean));
    const keptIn = (part, reason = "") => kept.filter(spot => spot.part === part && spot.reason === reason);
    const withKept = (rows, part, reason) => { const all = rows.filter(row => !pinned.has(row)); for (const spot of keptIn(part, reason)) all.splice(Math.min(spot.index, all.length), 0, spot); return all; };
    // Three late ones at most are on the red line, the first of them is the headline: with more than that nothing would stand out.
    const lateAll = withKept(now.filter(row => homeReason(row) === "late"), "today", "late").map(item => item.row || item), stillLate = row => now.includes(row) && homeReason(row) === "late", leads = new Set(lateAll.filter(stillLate).slice(0, 3)), head = stillLate(lateAll[0]) ? lateAll[0] : null; // the headline finished: nobody else moves up into its place while one is here
    const today = homeReasons.map(id => ({ id, count: reasons.find(item => item.id === id)?.count || 0, rows: withKept(now.filter(row => homeReason(row) === id), "today", id) })).filter(item => item.rows.length).map(item =>
      `<div class="d-home-band" data-tier="${stateTier(item.id)}" data-reason="${item.id}"><h3 id="home-${item.id}" tabindex="-1" class="${stateLook(item.id)}">${t("state." + item.id)}${item.count ? ` <b>${item.count}</b>` : ""}</h3><div class="d-home-its">${item.rows.map(row => `<div class="d-home-stop${leads.has(row.row || row) ? ` is-lead${(row.row || row) === head ? " is-first" : ""}` : row.row ? " is-moved" : ""}">${(row.row || row) === head ? bigLate(row) : row.html}</div>`).join("")}</div>${item.id === "late" ? '<svg class="flow d-home-trunk" aria-hidden="true"></svg>' : ""}</div>`).join("");
    const heading = (id, title, n, extra = "") => `<header class="d-home-heading"><h2 id="brief-${id}" tabindex="-1">${title} <small>${n}</small></h2>${extra}</header>`;
    const part = (id, title, rows, help = "") => rows.some(row => !pinned.has(row)) || keptIn(id).length ? `<section class="d-home-part" data-home-part="${id}"><header class="d-home-heading"><h2 class="d-home-tier"${help ? ` title="${help}"` : ""}>${title} <small>${rows.length}</small></h2></header><div class="d-home-plain">${withKept(rows, id, "").map(row => row.html).join("")}</div></section>` : "";
    const jump = (id, label, mark) => `<button class="d-brief-jump" type="button" data-delivery-action="brief-jump" aria-controls="brief-${id}">${label}${ic(mark, "sm")}</button>`;
    const agendaHTML = todaysAgenda.length ? `<div class="d-home-agenda"><h2>${t("home.agenda")}</h2>${todaysAgenda.sort((a,b)=>a.time.localeCompare(b.time)).map(row=>row.html).join("")}</div>` : "";
    return `<div class="d-home">
      <section class="d-home-mine"><div class="d-now${count.total ? "" : " is-zero"}"><button type="button" class="d-now-figure" data-action="open-attention" aria-controls="node-inspector" aria-expanded="${openPanel() === "today"}" aria-label="${t("home.todayLabel", { n: count.total })}"><span class="d-now-name">${t("home.today")}</span> <b class="d-now-number">${count.total}</b></button>${reasons.length > 1 ? homeFan(reasons) : ""}<div class="d-now-reasons">${reasons.map(item => `<button type="button" class="d-now-reason" data-delivery-action="home-reason" data-item="${item.id}">${stateTag(item.id, `${t("state." + item.id)} <b>${item.count}</b>`)}</button>`).join("") || `<p>${t("home.nothing")}</p>`}</div></div>
        ${agendaHTML}${heading("mine", t("home.mine"), count.total, following.length ? jump("following", t("home.followingJump", { n: following.length }), "down") : "")}<div class="d-home-today" data-home-part="today">${today || emptyLine(t("home.empty"))}</div></section>
      <div class="d-home-side">${nextDeliveries(asks, count)}<section class="d-home-following">${heading("following", t("home.following"), following.length, following.length && mine.length ? jump("mine", t("home.back"), "up") : "")}<div class="d-home-plain">${following.map(row => row.html).join("") || emptyLine(t("home.followingNone"))}</div></section>
        ${part("later", t("home.later"), later)}${part("other", t("home.other"), other, t("home.otherHelp"))}</div>
    </div>`;
  }
  // The headline says its days large.
  const bigLate = row => row.days < 0 ? row.html.replace(/(<span class="d-home-due[^>]*>)(<svg.*?<\/svg>)?<span>.*?<\/span>/, (whole, open, icon = "") => `${open}${icon}<span>${t("date.overdueBig", { n: -row.days })}</span>`) : row.html;
  // Why something is in 今日 N, in the words of its tag. The first of todayReasons that fits, 等我處理 told apart into what it asks for.
  const homeReasons = ["late", "today", "check", "confirm", "supply"];
  const homeReason = row => ({ overdue: "late", today: "today", toCheck: "check", waitingOnMe: row.label.action === "confirm" ? "confirm" : "supply" })[todayReason(row)?.[0]];
  // Every row that is mine is in exactly one of these: counted today, dated but not yet due, the rest, or a word about the case itself.
  function keptRow({ projectId, taskId, named, height }) {
    const task = workspaceData[projectId]?.tasks.find(item => item.id === taskId), lines = freshLines(projectId, taskId);
    // Only the one sub-task was listed here (its task has another row of its own): its line is all there is to keep, as high as the row was.
    if (lines && !named) return `<div class="d-home-group is-line" style="min-height:${height}px">${lines}</div>`;
    return lines && `<div class="d-home-group"><div class="d-home-entry"><div class="d-home-row is-split is-kept" data-project="${e(projectId)}" data-work="${e(taskId)}">${openArea(projectId, task)}<span class="d-home-body"><span class="d-home-text"><span class="d-home-mark pt k-done" aria-hidden="true">${ic("done")}</span><span class="d-home-line"><strong>${e(task.title)}</strong>${stateTag("done", t("state.finished"), "d-home-due")}</span><small>${e([getProject(projectId)?.name, t("row.stepsFinished")].filter(Boolean).join(" · "))}</small></span></span></div></div>${lines}</div>`;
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
      return { late: late ? stateWord("late", t("home.lateCount", { n: late })) : "", mine: items.length ? t("home.mineCount", { n: items.length }) : "" }; };
    if (!shown.length) return "";
    const rest = projects.filter(project => !shown.includes(project)), line = parts => `<span class="d-next-mine">${parts.filter(Boolean).join(" · ")}</span>`;
    return `<div class="d-next" data-home-part="deliveries"><h2>${t("home.deliveries")}</h2>${shown.map(project => { const { big, date, tier } = deliveryOf(project), ask = askOf(project.id);
      return `<div class="d-next-case" data-next-case="${e(project.id)}"><button type="button" class="d-next-row" data-open-project="${e(project.id)}"><span class="d-next-days" data-tier="${tier}">${big}</span><span class="d-next-text"><strong>${e(project.name)}</strong> ${mineIn([project]).late} ${line([date, mineIn([project]).mine])}</span></button>${ask ? ask.html : ""}</div>`; }).join("")}${rest.length ? `<button type="button" class="d-next-rest" data-delivery-action="all-cases"><span>${t("home.moreCases", { n: rest.length })}</span> ${mineIn(rest).late} ${line([mineIn(rest).mine])}</button>` : ""}</div>`;
  }
// i18n:end
  const redrawHome = () => { if (uiState.surface !== "project" && uiState.view === "mine") renderList(); };
  phoneLayout.addEventListener("change", redrawHome);

  // Typing 「我」 in 「誰做」 means doing it myself, which is the empty case, not an assignment to myself.
  const selfAsEmpty = name => /^(我|我自己|自己|me|myself|自分)$/i.test(name) ? "" : name;
  const whoDoesLabel = () => t("say.whoDoes");
  // `cases`: opened from 新增 on a page of no particular case, so the form asks which one. Everything after that is the form a case page opens.
  function workForm(data, task, parentId = "", cases = null) {
    const excluded = new Set(task ? [task.id, ...descendants(data, task.id).map(item => item.id)] : []);
    // Editing an assigned task shows who is doing it; changing the name re-assigns (the same record 「調整指派」 edits).
    const editAssignment = task && assignmentOf(task) && !closedRequest(assignmentOf(task)) ? assignmentOf(task) : null;
    const parentsIn = data => [["", t("say.underCase")], ...data.tasks.filter(item => !excluded.has(item.id) && (!isCancelled(item) || item.id === task?.parentId)).map(item => [item.id, item.title])];
    const parents = parentsIn(data);
    form(task ? t("do.edit") : parentId ? t("do.addSub") : t("add.task"), parentId ? tx("say.underTask", { name: data.tasks.find(work => work.id === parentId)?.title || "" }) : t("say.dueLater"),
      `${cases ? select(t("nav.cases"), "caseId", cases.map(project => [project.id, project.name]), cases.find(project => workspaceData[project.id] === data)?.id) : ""}${field(t("say.taskName"), "title", task?.title, "text", true)}${field(t("say.taskDueOptional"), "due", normalizeDateValue(task?.due), "date")}${task ? "" : `<details class="d-work-options"><summary>${t("say.addList")}</summary><div>${lists.fields()}</div></details>`}<details class="d-work-options" ${task ? "open" : ""}><summary>${t("say.whoAndStandard")}</summary><div>${task ? (editAssignment ? field(t("say.ownerChange"), "assignee", editAssignment.person) : "") + field(t("say.contactOptional"), "owner", task.owner) : field(whoDoesLabel(), "owner", "")}${field(t("manage.criteria"), "criteria", task?.criteria, "textarea")}${select(t("say.taskPlace"), "parentId", parents, task?.parentId || parentId)}${field(t("say.progressNow"), "detail", task?.detail, "textarea")}${field(t("say.dueTimeOptional"), "dueTime", task?.dueTime, "time")}<label class="d-check"><input type="checkbox" name="required" ${task?.required !== false ? "checked" : ""}>${t("say.mustBeDone")}</label></div></details>`, t("say.saveTask"), values => {
        if (cases) { formCase = textValue(values, "caseId"); data = workspaceData[formCase]; if (data?.lifecycle !== "active") throw i18n.error(caseGone); }
        const title = requiredValue(values, "title", "say.needTaskName");
        const nextParent = textValue(values, "parentId");
        if (excluded.has(nextParent) || nextParent && !data.tasks.some(item => item.id === nextParent)) throw i18n.error("say.badParent");
        if (task && nextParent && values.has("required") && hasPath(data, task.id, nextParent)) throw i18n.error("say.parentLoop");
        // New work: the field is 「誰做」 and becomes an assignment; editing keeps 聯絡窗口 (a contact, not the person doing it) and, for an assigned task, 負責人.
        const assignee = task ? "" : selfAsEmpty(textValue(values, "owner"));
        const updated = { title, parentId: nextParent, criteria: textValue(values, "criteria"), detail: textValue(values, "detail"), owner: task ? textValue(values, "owner") : "", due: textValue(values, "due"), dueTime: textValue(values, "due") ? textValue(values, "dueTime") : "", required: values.has("required") };
        // Use a local: assigning the shared `task` would make a retry after a failed save edit an orphan.
        let saved = task;
        const nextAssignee = editAssignment ? textValue(values, "assignee") : "";
        if (editAssignment && !nextAssignee) throw i18n.error("say.unassignThere");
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
          const place = previousParentId !== saved.parentId ? said("stored.placeMoved", { x: title, from: name(previousParentId) || said("stored.caseTop"), to: name(saved.parentId) || said("stored.caseTop") }) : title;
          record(data, saved, said(onlyDue ? "stored.dueMoved" : "stored.taskEdit"), onlyDue ? moved.piece : [place, moved?.piece], moved?.more);
        }
        if (previousAssignee) { const passed = changed("", previousAssignee, nextAssignee); record(data, saved, said("stored.assignMoved"), passed.piece, passed.more); }
        if (task) savedToast = previousAssignee ? t("say.taskSavedOwner", { name: title, who: nextAssignee }) : t("say.taskSaved", { name: title });
        else {
          record(data, saved, said("stored.taskAdd", { x: title }), assignee ? said("stored.assignedTo", { x: assignee }) : "");
          savedToast = parentWork ? assignee ? t("say.taskAddedUnderTo", { name: title, name2: parentWork.title, who: assignee }) : t("say.taskAddedUnder", { name: title, name2: parentWork.title }) : assignee ? t("say.taskAddedTo", { name: title, who: assignee }) : t("say.taskAdded", { name: title });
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
    const dates = phoneLayout.matches && (project ? uiState.projectTab === "timeline" : uiState.surface === "portfolio" && uiState.view === "list") ? workTimeline.addItems() : []; // the phone has no page head to put 新增日期 in
    if (dates.length) return [{ label: t("add.task"), hint: project ? t("add.thisCase") : "", attrs: project ? 'data-m-action="work"' : 'data-delivery-action="create-anywhere"' }, ...dates, { ...newCase, last: true }];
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
    openPop(menuHTML(name, items));
    rowPop.querySelector('[role="menuitem"]').focus({ preventScroll: true });
  }
  const menuHTML = (name, items) => `<div id="d-row-menu" role="menu" aria-label="${name}">${items.map(item => `${item.last ? '<div role="separator"></div>' : ""}<${item.href ? `a href="${item.href}" target="${item.target}" rel="noopener"` : 'button type="button"'} role="menuitem" tabindex="-1" class="d-row-item" ${item.attrs || ""}><span>${item.label}</span>${item.hint ? `<small>${item.hint}</small>` : ""}${item.icon ? ic(item.icon) : ""}</${item.href ? "a" : "button"}>`).join("")}</div>`;
  // The menus of the task page (partItems): beside the button, on the phone from the bottom edge, as 「⋯」 of a row.
  function openItemsMenu(trigger, part, data, task) {
    const again = rowMenu?.trigger === trigger && (rowMenu.host === rowSheet ? rowSheet.open : true), items = again ? [] : partItems(part, data, task, { item: trigger.dataset.item, row: trigger.dataset.row }), name = trigger.getAttribute("aria-label") || trigger.textContent.trim();
    closeRowMenu(again); if (!items.length) return;
    const sheet = phoneLayout.matches, list = menuHTML(e(name), items);
    rowMenu = { trigger, id: "", host: sheet ? rowSheet : rowPop, menuKey: trigger.dataset.menuKey };
    trigger.setAttribute("aria-expanded", "true"); trigger.setAttribute("aria-controls", "d-row-menu");
    rowPop.innerHTML = rowSheet.innerHTML = "";
    if (sheet) { rowSheet.innerHTML = `<header><h2 id="d-row-sheet-title">${e(name)}</h2><button type="button" data-row-close>${t("common.close")}</button></header>${list}`; rowSheet.showModal(); } else openPop(list);
    rowMenuWatch.observe(workspace, { childList: true, subtree: true });
    rowMenu.host.querySelector('[role="menuitem"]').focus({ preventScroll: true });
  }
  // A select stays a select (its value, its label, the form it is in); only the list it opens is ours, the same as every other menu. The phone keeps its own wheel.
  function openPick(select, byPointer = false) {
    const again = rowMenu?.trigger === select; closeRowMenu(again); if (again || select.disabled) return;
    rowMenu = { trigger: select, id: "", host: rowPop, fromLeft: true, pick: true };
    const name = select.getAttribute("aria-label") || [...(select.labels || [])].map(label => [...label.childNodes].filter(node => node !== select && !node.contains?.(select)).map(node => node.textContent).join("").trim()).find(Boolean) || "";
    openPop(`<div id="d-row-menu" role="menu" aria-label="${e(name)}">${[...select.options].map((option, index) => option.hidden ? "" : `<button type="button" role="menuitemradio" aria-checked="${option.selected}" tabindex="-1" class="d-row-item" data-pick="${index}"${option.disabled ? " disabled" : ""}><span>${e(option.textContent)}</span>${option.dataset.hint ? `<small>${e(option.dataset.hint)}</small>` : ""}${option.selected ? ic("tick") : ""}</button>`).join("")}</div>`);
    const here = rowPop.querySelector('[aria-checked="true"]') || rowPop.querySelector("button"); here?.focus({ preventScroll: true, focusVisible: !byPointer }); here?.scrollIntoView({ block: "nearest" });
  }
  rowPop.addEventListener("click", event => {
    const item = event.target.closest("[data-pick]"); if (!item || !rowMenu?.pick) return;
    const select = rowMenu.trigger, index = Number(item.dataset.pick), changed = select.selectedIndex !== index;
    event.stopPropagation(); closeRowMenu();
    if (!changed) return;
    select.selectedIndex = index;
    for (const type of ["input", "change"]) select.dispatchEvent(new Event(type, { bubbles: true }));
  });
  const ownList = event => event.target instanceof HTMLSelectElement && !event.target.multiple && !phoneLayout.matches ? event.target : null;
  document.addEventListener("mousedown", event => { const select = event.button === 0 && ownList(event); if (select) { event.preventDefault(); select.focus({ preventScroll: true }); openPick(select, true); } });
  document.addEventListener("keydown", event => { const select = !event.ctrlKey && !event.metaKey && ["Enter", " ", "ArrowDown", "ArrowUp", "F4"].includes(event.key) && ownList(event); if (select) { event.preventDefault(); if (!event.repeat) openPick(select); } });
  document.addEventListener("close", event => { if (rowMenu && event.target instanceof HTMLDialogElement && event.target.contains(rowPop)) closeRowMenu(false); }, true);
// i18n:start
  document.addEventListener("click", event => { const opener = event.target.closest('[data-action="add-menu"]'); if (opener) openBarMenu(opener, t("nav.add"), addMenuItems()); });
  document.addEventListener("click", event => { const opener = event.target.closest('[data-action="brand-menu"]'); if (opener) openBarMenu(opener, t("app.name"), [
    { label: t("head.manage"), attrs: 'data-workspace-action="manager"' }, { href: "./glossary.html", target: "_blank", label: t("nav.glossary"), icon: "out" }], true); });
// i18n:end
  function ensurePhase(data, task, phase) {
    const unmet = blockers(data, task, phase);
    if (unmet.length) throw i18n.error("say.phaseBlocked", { x: phaseWord(phase), name: unmet.map(item => data.tasks.find(work => work.id === item.workId)?.title).join(t("list.comma")) });
  }
  // The checks a status change must pass. Kept apart so a gesture can explain a refusal before any form opens.
  // handoffOk: an active hand-off is settled by its own receipt form, so the open-request check is left to that form.
  function assertTransition(data, task, nextStatus, handoffOk = false) {
    if (task.status === "queue" && ["doing", "review", "done"].includes(nextStatus)) ensurePhase(data, task, "start");
    if (nextStatus === "review" || nextStatus === "done") {
      ensurePhase(data, task, "submit");
      if (nextStatus === "done") ensurePhase(data, task, "deliver");
      const requiredChildren = progress(data, null, task).pending; // every level below, cancelled and optional ones left out
      if (requiredChildren.length) throw i18n.error("say.stepsBlocked", { name: requiredChildren.map(item => item.title).join(t("list.comma")) });
    }
    if (nextStatus === "done" && task.requests.some(req=>req.items && lists.stats(data,req)<req.items.length)) throw i18n.error("say.listOpen");
    if (nextStatus === "done" && !handoffOk && assignmentOf(task) && task.requests.some(r => requestOutstanding(data,r))) throw i18n.error("say.handInOpen");
  }
  // `grounds`: what a completion rests on besides the words of `result`: proof (something was written or attached), artifacts, undo (what else has to go back).
  function transition(data, task, nextStatus, result = "", quiet = false, grounds = {}) {
    assertTransition(data, task, nextStatus);
    const previous = task.status, before = keep(task);
    if (previous === nextStatus) return;
    if (nextStatus === "done" && needsProof(task) && !grounds.proof) throw i18n.error("say.proof");
    task.status = nextStatus;
    if (nextStatus === "done") { task.completedAt = now(); task.completionNote = String(inOwnWords(result)); if (typeof result === "string") delete task.completionSaid; else task.completionSaid = result; }
    else if (previous === "done") { task.previousCompletionNote = task.completionNote; task.completionNote = ""; delete task.completionSaid; task.completedAt = ""; }
    if (!quiet) { const move = changed("", statusName(previous), statusName(nextStatus)); record(data, task, move.piece, result, { ...allChanges(move, ...(grounds.also || [])), ...(nextStatus !== "done" ? { before, ...(grounds.undo && { undo: { status: nextStatus, ...grounds.undo } }) } : { completes: task.id, completedAt: task.completedAt, before, ...(task.criteria && { criteria: task.criteria }), ...(grounds.artifacts?.length && { artifacts: grounds.artifacts }), ...(grounds.undo && { undo: grounds.undo }) }) }); }
  }
    // ---- 復原 of a completion. The record is not taken away: it is marked 已復原, with who did it, when and from where. So there is still one record for one
  // action, and the slip stays findable. A record keeps what it changed (`before`, `undo`), so this works after a reload as well.
  const doneFields = ["status", "completedAt", "completionNote", "completionSaid", "previousCompletionNote"];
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
    if (!entry || entry.undone || (entry.reopens ? !task || !taskOpen(task) : !undoable(data, entryId)) || id && latest?.id !== entry.id) throw i18n.error("say.tooLate");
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
    if (entry.undo?.due) [task.due, task.dueTime] = entry.undo.due.before;
    if (entry.undo?.assigned) task.requests = task.requests.filter(item => item.id !== entry.undo.assigned.id);
    if (entry.undo?.sent) { task.reviewRounds = task.reviewRounds.filter(item => item.id !== entry.undo.sent); if (entry.undo.review) task.review = structuredClone(entry.undo.review); else delete task.review; }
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
    // What the form of a move wrote besides the status: only while nobody has built on it.
    if (undo.due && flat([task.due || "", task.dueTime || ""]) !== flat(undo.due.after)) return false;
    if (undo.assigned) { const given = task.requests.find(item => item.id === undo.assigned.id); if (!given || flat(given) !== flat(undo.assigned)) return false; }
    if (undo.sent && (task.reviewRounds.at(-1)?.id !== undo.sent || task.reviewRounds.at(-1).state !== "waiting")) return false;
    if (undo.output && (task.listOutput?.id !== undo.output.after || reliedOn(data, undo.output.after))) return false;
    if (!undo.request) return true;
    if (flat(undo.request.before) !== flat(undo.request.after) && later.some(item => item.undo?.request?.id === undo.request.id)) return false;
    return requestStands(data, task, undo.request);
  }
  // Re-opening something takes every finished task above it back to open: a parent's state follows what is under it.
  function reopenAbove(data, parent, because, since = "") {
    for (let up = parent; up && up.status === "done" && String(up.completedAt || "") >= since; up = data.tasks.find(item => item.id === up.parentId)) {
      const before = keep(up);
      up.previousCompletionNote = up.completionNote; up.completionNote = ""; delete up.completionSaid; up.completedAt = ""; up.status = "doing";
      const move = changed("", statusName("done"), statusName("doing")); record(data, up, move.piece, said("stored.subReopened"), { ...move.more, reopens: up.id, because, before });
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
    if (isCancelled(task) || task.status === "done") throw i18n.error("say.alreadyClosed");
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
    record(data, task, said("stored.taskCancel"), listOf([reason, impact.tasks.length && said("stored.cancelBelow", { x: impact.tasks.length }), impact.appointments.length && said("stored.cancelEvents", { x: impact.appointments.length })], "semicolon"));
    return impact;
  }
  function restoreWork(data, task) {
    if (!isCancelled(task)) throw i18n.error("say.notCancelled");
    const parent = data.tasks.find(item => item.id === task.parentId);
    if (isCancelled(parent)) throw i18n.error("say.parentCancelled", { name: parent.title });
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
    record(data, task, said("stored.taskRestore"), group.length > 1 ? said("stored.restoreBelow", { x: group.length - 1 }) : "");
    return group;
  }
  // Remove a plain sub-task. It is kept in the record itself, so it can be put back where it was from there, also after a reload.
  function removeLightStep(data, parent, step) {
    if (!isRemovable(data, step)) throw i18n.error("say.hasContentShort");
    const index = data.tasks.indexOf(step);
    data.tasks.splice(index, 1);
    return record(data, parent, said("stored.subRemove"), step.title, { undo: { removed: { step: structuredClone(step), index } } });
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
    const entry = record(data, parent, said(done ? "stored.subDone" : "stored.subReopen"), step.title, done ? { completes: step.id, completedAt: step.completedAt, before, undo: {} } : { reopens: step.id, before });
    if (!done) reopenAbove(data, parent, entry?.id);
    toggleLight.last = entry; toggleLight.parent = parent;
    return parent;
  }
  function confirmationForm(data, task, mode, returnStatus = "doing") {
    // One rule everywhere (drag, selector, buttons, home): a hand-over or completion that cannot succeed says why first,
    // instead of opening a form that is certain to be refused.
    if (mode === "review" || mode === "complete") {
      try { assertTransition(data, task, mode === "complete" ? "done" : "review", true); }
      catch (error) { return showToast(userMessage(error, { ...unchangedStatus(), what: mode === "complete" ? t("say.cantFinish", { name: task.title }) : t("say.cantSubmit", { name: task.title }) })); }
    }
    const assignment = assignmentOf(task);
    if (assignment && !closedRequest(assignment)) {
      if (reviewable(assignment)) return checkAssignment(data, task, assignment, assignment.rounds.at(-1).id, mode === "return" ? "revise" : "accepted");
      if (mode === "review" || mode === "complete") return receiveAssignment(data, task, assignment, mode === "complete");
    }
    if (mode === "review") {
      const previous = task.reviewRounds.at(-1), optionalLeft = descendants(data, task.id).filter(item => taskOpen(item)).length;
      form(t("row.phaseSubmit"), i18n.sentences(t("say.submitHelp"), optionalLeft && t("say.submitOptional", { x: optionalLeft })),
        field(t("say.reviewer"), "person", previous?.person || "", "text", true) + field(t("say.reviewWhat"), "request", previous?.request || task.criteria, "textarea", true) + field(t("say.replyBy"), "expectedDate", "", "date"), t("say.submitGo"), values => {
          const person = requiredValue(values, "person", "say.needReviewer");
          const request = requiredValue(values, "request", "say.needReviewWhat");
          const sent = uid("review");
          transition(data, task, "review", said("stored.handedTo", { who: person, what: request }), false, { undo: { sent, review: structuredClone(task.review || null) } });
          task.reviewRounds.push({ id: sent, person, request, expectedDate: textValue(values, "expectedDate"), state: "waiting", sentAt: now() });
          task.review = { person, request, expectedDate: textValue(values, "expectedDate"), sentAt: now() };
        });
    } else {
      const s = summary(data, task);
      const unfinishedRequests = s.works.flatMap(item => item.requests).filter(item => requestOutstanding(data,item)).length;
      // What is still open below can only be optional here (required ones were refused before this form opened).
      const optionalSteps = descendants(data, task.id).filter(item => taskOpen(item)).length;
            const waitingReview = mode === "complete" ? task.reviewRounds.findLast(item => item.state === "waiting") : null;
      const waitingWho = waitingReview ? (waitingReview.person || t("row.other")) : "";
      const parts = [s.issues.length && t("say.issuesN", { n: s.issues.length }), unfinishedRequests && t("say.requestsN", { x: unfinishedRequests }), waitingReview && t("say.replyOpen", { who: waitingReview.person || t("row.other") })].filter(Boolean);
      const reminder = parts.length ? t("say.stillOpen", { x: parts.join(t("list.comma")) }) : "";
      // Optional sub-tasks never hold a completion back: said once, with the way to take them out of the way, and no reason demanded.
      const optionalNote = optionalSteps ? t("say.optionalOpen", { x: optionalSteps }) : "";
      const visit = workAppointment(data, task);
      const proof = mode === "complete" && needsProof(task);
      const offerVisit = mode === "complete" && visit?.status === "scheduled" && visit.date <= localISODate();
      form(mode === "return" ? returnStatus === "queue" ? t("say.withdrawReview") : t("say.logChange") : t("say.confirmDone"), mode === "return" ? t("say.returnHelp", { x: statusWord(returnStatus) }) : e(i18n.sentences(task.criteria ? t("say.checkAgainst", { x: task.criteria }) : t("say.noStandard"), reminder, optionalNote)),
        (offerVisit ? `<label class="d-check"><input type="checkbox" name="held"><span>${tx("say.heldToo", { name: visit.title, day: i18n.day(visit.date, true) })}</span></label>` : "") +
        (waitingReview ? select(t("say.confirmResult"), "reviewOutcome", [["confirmed", t("say.theyOk", { x: waitingWho })], ["skip", t("say.dontWait", { x: waitingWho })]], "confirmed") : "") +
        field(mode === "return" ? t("say.whyReturn") : reminder ? t("say.whyClose") : proof ? t("say.proofField") : t("say.doneNote"), "result", "", "textarea", mode === "return" || Boolean(reminder)) + (proof ? artifactFields(data, task) : ""), mode === "return" ? t("say.backTo", { x: statusWord(returnStatus) }) : t("state.confirm"), values => proof ? withArtifacts(data, task, values, artifacts => settle(values, artifacts)) : settle(values));
      function settle(values, artifacts = []) {
          if (proof && !textValue(values, "result") && !artifacts.length) throw i18n.error("say.proof");
          const fine = mode === "complete" && !reminder ? said("stored.checkedOk") : "";
          const result = textValue(values, "result") || fine || (requiredValue(values, "result", "say.needReason"));
          const round = task.reviewRounds.findLast(item => item.state === "waiting"), held = offerVisit && values.has("held");
          transition(data, task, mode === "return" ? returnStatus : "done", result, false, { proof, artifacts, undo: { ...(round && { round: structuredClone(round) }), ...(held && { visit: visit.id }) } });
          if (held) {
            visit.status = "held";
            record(data, task, said("stored.eventHeld", { x: visit.title }), onDay(visit.date));
          }
          if (round && mode === "complete" && textValue(values, "reviewOutcome") === "skip") Object.assign(round, { state: "closed", closeReason: result, closedAt: now() }); // my decision, not their reply
          else if (round) Object.assign(round, { state: mode === "return" ? "revise" : "accepted", reply: result, repliedAt: now() });
      }
    }
  }
  moveTask = function(taskId, nextStatus) {
    const data = workspaceData[uiState.projectId], task = data?.tasks.find(item => item.id === taskId);
    if (!task || !boardColumns.some(item => item.id === nextStatus) || task.status === nextStatus) return;
    if (frozenCase(data)) { renderProjectRoom(); return showToast(frozenMessage()); }
    if (isCancelled(task)) { renderProjectRoom(); return showToast(cancelledMessage()); }
    if (nextStatus === "review" || nextStatus === "done") {
      renderProjectRoom();
      // Same for the drag and the selector: the reason comes first, before any form. An active hand-off keeps its own
      // receipt form (one step) once the sub-tasks and conditions allow it.
      try { assertTransition(data, task, nextStatus, true); } catch (error) { return showToast(userMessage(error, { ...unchangedStatus(), what: t("say.cantMove", { x: statusWord(nextStatus) }) })); }
      return confirmationForm(data, task, nextStatus === "done" ? "complete" : "review");
    }
    if (task.status === "review") { renderProjectRoom(); return confirmationForm(data, task, "return", nextStatus); }
    begin();
    try { transition(data, task, nextStatus, "", false, { undo: {} }); const entry = data.activity[0]; if (commit()) showToast(t("say.movedTo", { x: statusWord(nextStatus) }), undoable(data, entry.id) ? { label: t("common.undo"), run: () => takeBack(projectOf(data), entry.id) } : null); }
    catch (error) { renderProjectRoom(); showToast(userMessage(error, { ...unchangedStatus(), what: t("say.cantMove", { x: statusWord(nextStatus) }) })); }
  };
  // 開始進行, 重新開啟, 移回未開始: the three moves that had no form of their own. Like every other form, nothing is written before it is saved.
  function startForm(data, task) {
    const assignment = assignmentOf(task), given = assignment && !closedRequest(assignment) ? assignment : null, due = [normalizeDateValue(task.due), task.dueTime || ""];
    form(t("board.fStart"), given ? tx("board.givenTo", { who: given.person }) : t("board.savedMoves"), (given ? "" : field(t("board.who"), "owner", t("common.me"))) + field(t("say.dueOptional"), "due", due[0], "date"), t("board.fStart"), values => {
      const person = given ? "" : selfAsEmpty(textValue(values, "owner")), day = textValue(values, "due"), after = [day, day ? due[1] : ""], moved = day !== due[0] && dueChange("期限", dueText(...due), dueText(...after)); // i18n-data
      ensurePhase(data, task, "start");
      const assigned = person && createAssignment(data, task, person, { due: day });
      if (moved) [task.due, task.dueTime] = after;
      normalize(data);
      transition(data, task, "doing", [assigned && said("stored.assignedTo", { x: person }), moved && moved.piece], false, { also: moved ? [moved] : [], undo: { ...(moved && { due: { before: due, after } }), ...(assigned && { assigned: structuredClone(assigned) }) } });
    });
  }
  const reasonForm = (data, task, next, title) => form(title, t("board.keeps"), field(t("say.reasonOptional"), "result", "", "textarea"), title, values => transition(data, task, next, textValue(values, "result"), false, { undo: {} }));
  // What a move would do, asked before anything is moved: the form it opens (`title`, `open`), or why it cannot be made (`no` in a few words, `why` in full).
  // The same answer for dragging, for a long press and for 「⋯」.
  function movePlan(data, task, next) {
    if (task.status === next) return { stay: true };
    const ends = next === "review" || next === "done";
    try { ends ? assertTransition(data, task, next, true) : next === "doing" && task.status === "queue" && ensurePhase(data, task, "start"); }
    catch (error) {
      const open = progress(data, null, task).pending.length, short = task.requests.reduce((sum, request) => sum + (request.items ? request.items.length - lists.stats(data, request) : 0), 0);
      const no = error.said === "say.stepsBlocked" ? t("board.needSubs", { n: open }) : error.said === "say.listOpen" ? t("board.needList", { n: short }) : error.said === "say.phaseBlocked" ? t("task.needsFirst") : error.message;
      return { no, first: /stepsBlocked|listOpen/.test(error.said), why: userMessage(error, { ...unchangedStatus(), what: t("say.cantMove", { x: statusWord(next) }) }) };
    }
    const assignment = assignmentOf(task), active = assignment && !closedRequest(assignment);
    if (active && reviewable(assignment) && (ends || task.status === "review")) return { title: t("board.fCheck"), open: () => checkAssignment(data, task, assignment, assignment.rounds.at(-1).id, ends ? "accepted" : "revise") };
    if (active && ends) return { title: t("do.receive"), open: () => receiveAssignment(data, task, assignment, next === "done") };
    if (ends) return { title: t(next === "done" ? "say.confirmDone" : "row.phaseSubmit"), open: () => confirmationForm(data, task, next === "done" ? "complete" : "review") };
    if (task.status === "review") return { title: t(next === "queue" ? "say.withdrawReview" : "say.logChange"), open: () => confirmationForm(data, task, "return", next) };
    if (task.status === "done") return { title: t("board.fReopen"), open: () => reasonForm(data, task, next, t("board.fReopen")) };
    if (next === "queue") return { title: t("say.backToQueue"), open: () => reasonForm(data, task, next, t("say.backToQueue")) };
    return { title: t("board.fStart"), open: () => startForm(data, task) };
  }
  // Dragging only opens the matching form; nothing is written until that form is saved.
  window.boardGestureMove = (taskId, nextStatus) => board.move(taskId, nextStatus);
  // The message after the form of a move says where the task went, wherever its answer has put it.
  const sayMoved = (task, from) => { const handler = submitDialog, said = () => { if (task.status !== from) savedToast = t("board.moved", { name: task.title, x: statusWord(task.status) }); }; submitDialog = values => { const result = handler(values); if (result?.then) return result.then(saved => { said(); return saved; }); said(); return result; }; };
  openTaskCompletionDialog = taskId => confirmationForm(workspaceData[uiState.projectId], workspaceData[uiState.projectId].tasks.find(item => item.id === taskId), "complete");
  openWorkFlowDialog = (taskId, intent) => {
    const data = workspaceData[uiState.projectId], task = data.tasks.find(item => item.id === taskId);
    if (task) intent === "review" ? confirmationForm(data, task, "review") : openWork(uiState.projectId, taskId);
  };
  const activeWork = () => uiState.surface === "project" && uiState.projectTab === "board" ? workspaceData[uiState.projectId]?.tasks.find(task => task.id === uiState.focusRecordId) : null;
  function progressForm(data, task, mode) {
    // 更新進度 rewrites the 「目前進度」 shown on the task page (and is also logged); 新增紀錄 only adds a note to the log.
    form(mode === "progress" ? t("say.updateProgress") : t("say.addTaskNote"),
      mode === "progress" ? tx("say.progressHelp", { name: task.title }) : tx("say.noteHelp", { name: task.title }),
      field(mode === "progress" ? t("say.progressField") : t("say.noteField"), "detail", mode === "progress" ? task.detail : "", "textarea", true) + (mode === "progress" ? executionField(task) : ""), mode === "progress" ? t("say.progressGo") : t("say.noteGo"), values => {
      const detail = requiredValue(values, "detail", "say.needContent");
      if (mode === "progress") { validateExecution(data, task, values); beginExecution(data, task, values); task.detail = detail; }
      record(data, task, said(mode === "progress" ? "stored.nowUpdate" : "stored.taskNote"), detail);
    });
    if (mode === "progress") requireFormChange();
  }
  const oldCapture = openCaptureDialog;
  openCaptureDialog = function(kind, preferredIssueId, preferredTaskId) {
    const data = workspaceData[uiState.projectId], current = activeWork();
    if (frozenCase(data)) return showToast(frozenMessage());
    const taskId = preferredTaskId || current?.id || "";
    const task = data?.tasks.find(item => item.id === taskId);
    if (kind === "task" && data) return workForm(data, null, task?.id || "");
    if (kind === "note" && task) return progressForm(data, task, "note");
    if (kind === "decision" && task && !preferredIssueId && !data.issues.some(issue => issue.taskId === task.id)) { showToast(t("say.issueFirst")); kind = "issue"; }
    const result = oldCapture(kind, preferredIssueId, taskId);
    if (kind === "decision" && preferredIssueId) {
      captureIssueField.hidden = true;
      requestAnimationFrame(() => captureForm.elements.title.focus());
    }
    return result;
  };

  function requestForm(data, task, request) {
    form(request ? t("say.editRequest") : t("say.addRequest"), "",
      select(t("say.requestKind"), "direction", [["outbound", t("say.sendDocs")], ["inbound", t("say.askDocs")]], request?.direction || "outbound") +
      field(t("say.docsName"), "title", request?.title, "text", true) + field(t("say.otherSide"), "person", request?.person ?? task.owner, "text", true) + field(t("say.docsSpec"), "criteria", request?.criteria, "textarea") +
      `<div class="d-form-columns">${field(t("say.sendBy"), "due", request?.due, "date")}${field(t("say.replyExpected"), "expectedDate", request?.expectedDate, "date")}</div>` + (request ? `<details class="d-work-options" data-expand-request><summary>${t("say.splitList")}</summary>${field(t("say.onePerLine"),"listLines","","textarea")}</details>` : ""), t("say.saveRequest"), values => {
        const direction = request?.rounds.length ? request.direction : textValue(values, "direction");
        const updated = { direction, title: requiredValue(values, "title", "say.needDocsName"), person: requiredValue(values, "person", "say.needOther"), criteria: textValue(values, "criteria"), due: textValue(values, "due"), expectedDate: direction === "inbound" ? textValue(values, "due") : textValue(values, "expectedDate") };
        const moved = request && direction === "inbound" && request.direction === "inbound" ? handInChange(request, updated.due) : null;
        if (request) {
          Object.assign(request, updated);
          const rows=direction==="outbound" ? lists.newRows(textValue(values,"listLines")) : [];
          if(rows.length) Object.assign(request,{items:rows,state:"preparing"});
        }
        else task.requests.push({ id: uid("request"), state: "preparing", rounds: [], ...updated });
        record(data, task, said("stored.askUpdate"), [said("log.colon", { a: updated.person, b: updated.title }), moved?.piece], moved?.more);
      });
    const direction = dialog.querySelector('[name="direction"]');
    direction.disabled = Boolean(request?.rounds.length);
    if (direction.disabled) direction.parentElement.insertAdjacentHTML("afterend", `<p class="d-help">${t("say.kindFixed")}</p>`);
    const update = () => {
      const inbound = direction.value === "inbound";
      const expand=dialog.querySelector("[data-expand-request]"); if(expand) expand.hidden=inbound;
      const dueLabel = dialog.querySelector('[name="due"]').parentElement;
      dueLabel.firstChild.textContent = inbound ? t("say.handIn") : t("say.sendBy");
      const expected = dialog.querySelector('[name="expectedDate"]');
      expected.disabled = inbound; expected.parentElement.hidden = inbound;
    };
    direction.addEventListener("change", update); update();
    if (request) requireFormChange();
  }
  function sendForm(data, task, request) {
    const inbound = request.direction === "inbound";
    form(inbound ? t("say.logAsk") : t("say.logSend"), inbound ? tx("say.askedOf", { name: request.title, who: request.person }) : tx("say.sentTo", { who: request.person, name: request.title }),
      field(inbound ? t("say.askedOn") : t("say.sentOn"), "sentDate", localISODate(), "date", true) + field(inbound ? t("say.askWhat") : t("say.sentWhat"), "note", request.rounds.at(-1)?.note || request.criteria || request.title, "textarea", true) +
      field(inbound ? t("say.agreedReceive") : t("say.replyDay"), "expectedDate", request.expectedDate || (inbound ? request.due : ""), "date") +
      (inbound ? "" : artifactFields(data, task, request.rounds.at(-1)?.artifacts)) + executionField(task), inbound ? t("do.asked") : t("do.sent"), values => {
        const sentDate = requiredValue(values, "sentDate", "say.needSentOn");
        if (sentDate > localISODate()) throw i18n.error("say.sentFuture");
        const note = requiredValue(values, "note", "say.needSentWhat");
        validateExecution(data, task, values);
        const finish = artifacts => {
          const undo = track(data, task, request), moved = inbound ? handInChange(request, textValue(values, "expectedDate")) : null;
          beginExecution(data, task, values);
          request.rounds.push({ id: uid("round"), state: "waiting", sentDate, person: request.person, recordedAt: now(), actor: appSettings.me(), note, artifacts });
          request.state = "waiting"; request.expectedDate = textValue(values, "expectedDate"); request.followOn = ""; request.reply = "";
          if (inbound) request.due = request.expectedDate;
          record(data, task, said(inbound ? "stored.askMade" : "stored.sent", { x: request.title }), [request.person, onDay(sentDate), note, moved?.piece], { ...undo(), ...(artifacts.length && { artifacts }), ...moved?.more });
        };
        return inbound ? finish([]) : withArtifacts(data, task, values, finish);
      });
  }
  function replyForm(data, task, request) {
    const inbound = request.direction === "inbound";
    form(inbound ? t("do.receive") : t("do.reply"), tx("say.replyHelp", { who: request.person, name: request.title }),
      select(inbound ? t("say.receiveResult") : t("say.replyResult"), "state", inbound ? [["accepted", t("say.gotAll")], ["revise", t("say.gotPart")]] : [["accepted", t("say.theyConfirmed")], ["revise", t("say.sentBack")]]) + field(inbound ? t("say.receiveOrSupply") : t("say.moreOrChange"), "reply", "", "textarea") +
      (inbound ? field(t("say.gotOn"), "receivedDate", localISODate(), "date", true) + artifactFields(data, task) + executionField(task) : field(t("say.repliedOn"), "replyDate", localISODate(), "date")), inbound ? t("say.saveReceive") : t("say.saveReply"), values => {
        const state = textValue(values, "state");
        // What the choice above says is kept as a code (its words in Chinese), what the person wrote as it is.
        const typed = textValue(values, "reply"), chosen = state === "accepted" ? said(inbound ? "stored.gotAll" : "stored.confirmed") : null, reply = typed || (chosen ? i18n.inRecord(() => t(chosen.key)) : "");
        if (!reply) throw i18n.error("say.needChangeWhat");
        if (!["accepted", "revise"].includes(state)) throw i18n.error("say.badResult");
        const receivedDate = inbound ? requiredValue(values, "receivedDate", "say.needGotOn") : "";
        if (receivedDate > localISODate()) throw i18n.error("say.gotFuture");
        if (inbound) validateExecution(data, task, values);
        const current = request.rounds.at(-1);
        const replyDate = inbound ? localISODate() : textValue(values, "replyDate") || localISODate();
        if (!parseDueValue(replyDate) || replyDate > localISODate()) throw i18n.error("say.badReplyDate");
        if (!inbound && current?.sentDate && replyDate < current.sentDate) throw i18n.error("say.replyTooEarly");
        if (!inbound && (!current || current.state !== "waiting")) throw i18n.error("say.noOpenReply");
        const finish = artifacts => {
          const undo = track(data, task, request);
          if (inbound) beginExecution(data, task, values);
          let round = current;
          if (!round || round.state !== "waiting") { round = { id: uid("round"), note: "直接記錄收件", // i18n-data
            sentDate: "", artifacts: [] }; request.rounds.push(round); }
          Object.assign(round, { state, reply, replyDate, repliedAt: now() }, inbound ? { receivedDate, artifacts, person: request.person } : {}); Object.assign(request, { state, reply, followOn: "" });
          record(data, task, said(inbound ? "stored.got" : "stored.reply", { x: request.title }), [request.person, typed || chosen], { ...undo(), ...(artifacts.length && { artifacts }) });
        };
        return inbound ? withArtifacts(data, task, values, finish) : finish([]);
      });
    const stateField = dialog.querySelector('[name="state"]'), replyField = dialog.querySelector('[name="reply"]');
    const updateReply = () => { replyField.required = stateField.value === "revise"; replyField.placeholder = stateField.value === "revise" ? t("say.needWhyChange") : t("say.replyNoteHint"); };
    stateField.addEventListener("change", updateReply); updateReply();
  }
  function evidenceForm(data, task) {
    form(t("say.addDocs"), t("say.addDocsHelp"),
      `<fieldset><legend>${t("say.useCaseDocs")}</legend>${data.files.map(file => `<label class="d-check"><input type="checkbox" name="file" value="${e(file.id)}" ${file.workIds.includes(task.id) ? "checked" : ""}><span>${e(file.name)}</span></label>`).join("")}</fieldset>${field(t("say.newSource"), "name")}${field(t("say.sourceUrlHint"), "url", "", "url")}`, t("say.saveLink"), values => {
        const url = textValue(values, "url"), name = textValue(values, "name");
        if ((url || name) && (!name || !safeURL(url))) throw i18n.error("say.needSource");
        const ids = new Set(values.getAll("file"));
        for (const file of data.files) {
          file.workIds = file.workIds.filter(id => id !== task.id);
          if (ids.has(file.id)) file.workIds.push(task.id);
          if (!ids.has(file.id) && file.linkedType === "task" && file.linkedId === task.id) { file.linkedType = "project"; file.linkedId = ""; }
        }
        if (url) data.files.push({ id: uid("file"), name, url: safeURL(url), source: "link", date: localISODate(), workIds: [task.id], linkedType: "project", linkedId: "", size: "外部來源", versions: [{ id: uid("version"), name, url: safeURL(url), date: localISODate(), source: "link" }] }); // i18n-data
        record(data, task, said("stored.linkUpdate"), name || said("stored.existingDocs", { n: ids.size }));
      });
  }
  function versionForm(data, task, file) {
    form(t("say.newVersionTitle"), t("say.versionHelp"), field(t("say.versionName"), "name", file.name, "text", true) + field(t("say.sourceUrl"), "url", file.url || "", "url") + field(t("say.versionNote"), "note", "", "textarea", true), t("say.addVersion"), values => {
      const name = requiredValue(values, "name", "say.needName"), note = requiredValue(values, "note", "say.needVersionNote"), url = textValue(values, "url");
      if (url && !safeURL(url)) throw i18n.error("say.httpOnly");
      file.versions.push({ id: uid("version"), name, url: safeURL(url), date: localISODate(), note, source: url ? "link" : "local" });
      const doc = documentModel.find(file.documentId);
      if (doc) { doc.currentVersionId = file.versions.at(-1).id; documentModel.event(doc, "updated", { versionId: doc.currentVersionId, note }); }
      file.name = name; file.url = safeURL(url); file.source = url ? "link" : "local"; file.note = note;
      record(data, task, said("stored.newVersion", { x: "v" + file.versions.length }), said("log.colon", { a: name, b: note }));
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
  // A sub-task with everything it can have. The road adds a plain one by its name alone.
  function subForm(data, task) {
    return form(t("do.addSub"), tx("say.belongsTo", { name: task.title }),
      `${field(t("say.subName"), "title", "", "text", true)}${field(t("say.dueOptional"), "due", "", "date")}<details class="d-work-options"><summary>${t("say.whoAndStandard")}</summary><div>${field(whoDoesLabel(), "owner", "")}${field(t("manage.criteria"), "criteria", "", "textarea")}</div></details>`, t("do.addSub"), values => {
        const title = requiredValue(values, "title", "say.needSubName");
        const owner = selfAsEmpty(textValue(values, "owner")), criteria = textValue(values, "criteria"), due = textValue(values, "due");
        // 「誰做」 filled = an assignment, the same record the 「指派」 form makes (not started, since this only adds it).
        const created = { id: uid(owner || criteria ? "work" : "step"), status: "queue", priority: "normal", title, parentId: task.id, criteria, detail: "", owner: "", due, dueTime: "", required: true };
        data.tasks.push(created);
        // The new row must be seen: open the row it goes under (and any folded row above it) and point the reveal at it.
        for (let up = task, guard = 0; up && guard < 64; up = data.tasks.find(item => item.id === up.parentId), guard++) collapsedRows.delete(up.id);
        revealId = created.id;
        if (owner) createAssignment(data, created, owner, { returnTo: assignmentOf(task)?.person, due });
        normalize(data); record(data, owner || criteria ? created : task, said("stored.subAdd", { x: title }), owner ? said("stored.assignedTo", { x: owner }) : "");
        savedToast = owner ? t("say.subAddedTo", { name: title, name2: task.title, x: owner }) : t("say.subAdded", { name: title, name2: task.title });
      });
  }
  // A form opened from one value goes straight to that value.
  function toField(name) {
    const field = name && dialog.querySelector(`[name="${name}"]`); if (!field) return;
    for (let up = field.closest("details"); up; up = up.parentElement.closest("details")) up.open = true;
    if (!matchMedia("(pointer: coarse)").matches) field.focus({ preventScroll: true }); field.scrollIntoView({ block: "center", behavior: "instant" });
  }
  // A closed case (archived) and a cancelled task are read-only: whatever would change them is refused up front, with the reason.
  const readOnlyActions = new Set(["all-cases", "home-reason", "open", "expand", "row-menu", "more", "work-up", "issues", "open-request", "open-milestone", "brief-jump", "home-steps", "show-delivery", "restore-work", "fold-case"]);
  const changeSelectors = '[data-delivery-action], [data-doc-action], [data-delivery-check], [data-task-move], [data-workspace-action="upload-task"], [data-workspace-action="link-task"], [data-workspace-action="file-version"], [data-action="open-capture"], [data-edit-task-schedule], [data-move-task]';
  function frozenReason(target) {
    const control = target.closest?.(changeSelectors);
    if (!control) return "";
    if (control.dataset.deliveryAction && readOnlyActions.has(control.dataset.deliveryAction)) return "";
    if (uiState.surface === "project" && frozenCase(workspaceData[uiState.projectId]) && control.closest("#project-room")) return frozenMessage();
    if (control.closest(".d-frozen.is-cancelled")) return cancelledMessage();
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
    if (name === "part-menu") { const data = workspaceData[uiState.projectId], task = data?.tasks.find(work => work.id === id); return task && openItemsMenu(button, button.dataset.part, data, task); }
    if (name === "move-task") return board.move(id, itemId);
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
      if (homeStepsOpen.has(id)) { homeStepsOpen.delete(id); for (const [step, state] of justDone) if (state.parentId === id) { clearTimeout(state.timer); justDone.delete(step); homeKept.delete(id); } }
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
      const { [projectId]: before, ...others } = caseFold(); appSettings.set("device", { folded: Object.fromEntries([...Object.entries(others).slice(-199), [projectId, folded]]) }); // the last ones pressed; deleted cases fall out by themselves
      section.classList.toggle("is-folded", folded);
      button.setAttribute("aria-expanded", String(!folded));
      const name = getProject(projectId).name; button.innerHTML = folded ? openIcon : foldIcon; button.setAttribute("aria-label", folded ? t("case.unfold", { name, n: Number(button.dataset.count) }) : t("case.fold", { name }));
      return;
    }
    if (name === "all-cases") { const tab = document.querySelector(phoneLayout.matches ? '[data-m-view="tree"]' : '.v-side [data-view="cases"]'); return tab.click(); }
    if (name === "home-reason") {
      // To the first row that has this reason: its own heading when the list is parted by reason, else the row.
      const first = homeParts(todayRows(uiState.focusProjectId).mine).now.find(item => homeReason(item) === itemId), row = document.getElementById("home-" + itemId) || first && listView.querySelector(`[data-home-part="today"] .d-home-row[data-work="${CSS.escape(first.taskId)}"]:not(.d-home-sub)`);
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
        if (road?.shut.delete(itemId)) renderProjectRoom(); // a list that was put together to a strand opens for what one came for
        if (button.dataset.row) return lists.focusRow(itemId, button.dataset.row);
        const target = projectRoomContent.querySelector(selector);
        target?.scrollIntoView({ block: "center", behavior: "instant" });
        const control = target?.matches("button") ? target : target?.querySelector(".nm") || target?.querySelector("button");
        control?.focus({ preventScroll: true });
      });
      return;
    }
    if (name === "add-date") return addDateForm(button.dataset.kind, button.dataset.date);
    const data = workspaceData[projectId]; if (!data) return;
    const task = data.tasks.find(work => work.id === id);
    if (name === "deadline-to-appointment" && task) return convertDeadlineForm(projectId, task);
    if (name === "appointment") {
      const item = itemId && data.appointments.find(event => event.id === itemId);
      if ((itemId && !item) || (id && !task)) return showToast(t("say.eventGone"));
      return appointmentForm(getProject(projectId), data, task, item, button.dataset.date);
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
      if (!isLight(data, step)) return confirmationForm(data, step, "complete"); // it has got a standard, an assignment … since the page was drawn
      tick(projectId, step, true, button);
      return;
    }
    if (name === "round-reply" && task) {
      const request = task.requests.find(r => r.id === itemId);
      const round = request?.rounds.find(r => r.id === button.dataset.round);
      if (!round || round.state !== "waiting") return showToast(t("say.alreadyReplied"));
      if (request.items) return lists.replyToRound(data, task, request, round, button.dataset.version);
      if (request.direction === "outbound" && request.state === "waiting" && request.rounds.at(-1) === round) return replyForm(data, task, request);
      return showToast(t("say.requestMoved"));
    }
    if (name === "home-complete" && task) return confirmationForm(data, task, "complete");
    if (name === "assign" && task) return assignmentForm(data, task);
    if (name.startsWith("home-") && task) {
      const request = task.requests.find(r => r.id === itemId);
      if (!request || closedRequest(request)) return;
      if (name === "home-follow") return followForm(data, task, request);
      if (name === "home-send") return sendForm(data, task, request);
      if (name === "home-reply") return replyForm(data, task, request);
      if (name === "home-check") return checkAssignment(data, task, request, button.dataset.round, button.dataset.result || "accepted");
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
    if (name === "goal") { form(t("say.goalTitle"), t("say.goalHelp"),
      field(t("case.goal"), "title", data.goal.title || getProject(projectId).name, "text", true) + field(t("manage.criteria"), "criteria", data.goal.criteria, "textarea") + field(t("say.goalDue"), "due", data.deadlineDate, "date"), t("say.saveGoal"), values => {
        const title = requiredValue(values, "title", "say.needGoal"), criteria = textValue(values, "criteria"), onlyDue = title === data.goal.title && criteria === (data.goal.criteria || ""), from = dueText(data.deadlineDate, data.deadlineTime);
        data.goal.title = title; data.goal.criteria = criteria; data.deadlineDate = textValue(values, "due"); data.deadlineLabel = GOAL_NAME; if (!data.deadlineDate) data.deadlineTime = "";
        const moved = dueChange("交付日", from, dueText(data.deadlineDate, data.deadlineTime));
        record(data, null, said(moved && onlyDue ? "stored.deliveryMoved" : "stored.goalUpdate"), moved && onlyDue ? moved.piece : [title, moved?.piece], moved?.more);
      });
      if (data.goal.title) requireFormChange(); // saving an unchanged goal is an empty operation
      return; }
    if (name === "extend-case") {
      const source = getProject(projectId);
      // Documents are shared by reference (one library entry, no copy), so the new case sees each one's current version.
      const carryable = data.files.filter(file => !documentModel.find(file.documentId)?.archived && documentModel.current(file));
      const carryFields = carryable.length ? `<fieldset><legend>${t("say.carryDocs")}</legend>${carryable.map(file =>
        '<label class="d-check"><input type="checkbox" name="carryFile" value="' + e(file.id) + '"><span>' + e(file.name) + ' · v' + (file.versions.indexOf(documentModel.current(file)) + 1) + '</span></label>').join("")}</fieldset>` : "";
      form(t("say.extendTitle"), tx("say.extendHelp", { name: source.name }),
        field(t("say.newCaseName"), "name", source.name + " 2", "text", true) + field(t("say.newCaseGoal"), "goal", "", "text", true) + field(t("say.goalDue"), "due", "", "date") + carryFields, t("say.createCase"), values => {
          const name = requiredValue(values, "name", "say.needCaseName"), goal = requiredValue(values, "goal", "say.needCaseGoal");
          const carried = values.getAll("carryFile").map(id => carryable.find(file => file.id === id));
          if (carried.some(file => !file)) throw i18n.error("say.docsLeftCase");
          // One write for all of it, by the form's own save: the new case, where it came from, its documents, and the source case's note.
          const project = workspaceManager.addProject({ name, goal, due: textValue(values, "due") });
          const created = workspaceData[project.id];
          created.origin = { projectId, name: source.name, at: now() };
          for (const file of carried) documentModel.link(file.documentId, project.id);
          record(created, null, said("stored.extendedFrom"), [source.name, carried.length && said("stored.carried", { x: listOf(carried.map(file => file.name)) })]);
          record(data, null, said("stored.extendedTo"), project.name);
          afterDialogSave = () => setTimeout(() => openProjectRoom(project.id, "overview"), 400);
        });
      return; }
    if (name === "merge-legacy") {
      return form(t("say.mergeTitle"), t("say.mergeHelp"), "", t("over.merge"), () => { mergeHeldProject(projectId); normalize(data); record(data, null, said("stored.merged")); savedToast = t("say.merged"); });
    }
    if (name === "accept-goal") {
      const reopening = data.lifecycle === "completed";
      const files = data.files.filter(file => documentModel.current(file));
      const fields = reopening ? field(t("say.whyReopen"), "result", "", "textarea", true) :
        field(t("say.recipient"), "recipient", data.goal.recipient || "", "text", true) + field(t("say.deliveredOn"), "deliveredOn", localISODate(), "date", true) +
        (files.length ? `<fieldset><legend>${t("say.deliveredDocs")}</legend>${files.map(file => {
          const version = documentModel.current(file);
          return '<label class="d-check"><input type="checkbox" name="deliveredVersion" value="' + e(version.id) + '"><span>' + e(file.name) + ' · v' + (file.versions.indexOf(version) + 1) + '</span></label>';
        }).join("")}${files.some(file => file.versions.length > 1) ? `<details class="d-work-options"><summary>${t("say.otherVersion")}</summary><div>${files.flatMap(file => file.versions.filter(v => v.id !== documentModel.current(file).id).map(v => `<label class="d-check"><input type="checkbox" name="deliveredVersion" value="${e(v.id)}"><span>${tx("say.oldVersion", { name: file.name, n: file.versions.indexOf(v) + 1 })}</span></label>`)).join("")}</div></details>` : ""}</fieldset>` : "") + field(t("say.deliveryNote"), "result", "", "textarea");
      return form(reopening ? t("over.reopenCase") : t("over.deliver"), e(data.goal.title), fields, reopening ? t("rec.reopen") : t("say.deliveredGo"), values => {
        const result = textValue(values, "result") || "已完成對外交付"; // i18n-data: kept with the delivery
        const s = summary(data);
        if (!reopening && (s.incomplete.length || s.changed)) throw i18n.error("say.notDeliverable");
        const date = textValue(values, "deliveredOn");
        if (!reopening && (!date || date > localISODate())) throw i18n.error("say.needDelivered");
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
        record(data, null, said(reopening ? "stored.caseReopen" : "stored.caseDeliver"), [recipient, onDay(date), textValue(values, "result") || said("stored.delivered")]);
      });
    }
    if (!task) return;

    if (name === "reopen") return moveTask(task.id, "doing");
    if (name === "edit") { workForm(data, task); return toField(button.dataset.field); }
    if (name === "issue") return openCaptureDialog("issue", "", task.id);
    if (name === "complete" || name === "return") return confirmationForm(data, task, name);
    if (name === "progress" || name === "note") return progressForm(data, task, name);
    if (name === "sub" || name === "step") return subForm(data, task);
    if (name === "milestone" || name === "timeline-edit-date") {
      milestoneForm(data, task, task.milestones.find(item => item.id === itemId));
      return;
    }
    if (name === "remove-step") {
      const item = data.tasks.find(step => step.id === itemId && step.parentId === task.id);
      if (!item || !isRemovable(data, item)) return showToast(hasContentMessage());
      const entry = removeLightStep(data, task, item), onItsPage = uiState.surface === "project" && uiState.focusRecordId === item.id;
      if (!commit()) return;
      if (onItsPage) openWork(projectId, task.id);
      return showToast(t("say.subRemoved", { name: item.title }), { label: t("common.undo"), run: () => takeBack(projectId, entry.id) });
    }
    if (name === "cancel-work") {
      const impact = cancelImpact(data, task);
      const lines = [impact.tasks.length && t("say.subsN", { n: impact.tasks.length }), impact.appointments.length && t("say.eventsN", { n: impact.appointments.length }), impact.requests.length && t("say.exchangesN", { n: impact.requests.length })].filter(Boolean);
      const keeps = [impact.files.length && t("rec.docs", { n: impact.files.length }), impact.issues.length && t("say.unsolvedN", { n: impact.issues.length }), t("say.historyNotes")].filter(Boolean);
      return form(t("say.cancelTitle"), e(i18n.sentences(lines.length ? t("say.cancelWith", { name: task.title, x: lines.join(t("list.comma")) }) : t("say.cancelAlone", { name: task.title }), t("say.cancelKeeps", { x: keeps.join(t("list.comma")) }), t("say.cancelHelp"))),
        field(t("say.cancelReason"), "result", "", "textarea"), t("say.cancelGo"), values => {
          const reason = textValue(values, "result"), parentWork = data.tasks.find(item => item.id === task.parentId);
          const done = cancelWork(data, task, reason);
          const onItsPage = uiState.surface === "project" && uiState.focusRecordId === task.id;
          const gone = done.tasks.length ? t("say.cancelledWith", { name: task.title, n: done.tasks.length }) : t("say.cancelled", { name: task.title });
          savedToast = onItsPage && !parentWork ? t("say.undoHere", { x: gone }) : t("say.undoInRow", { x: gone });
          if (onItsPage && parentWork) afterDialogSave = () => openWork(projectId, parentWork.id);
        }, null, t("set.back")); // the confirm button already says 取消, so the way out reads 返回

    }
    if (name === "restore-work") {
      begin();
      try { const group = restoreWork(data, task); commit(group.length > 1 ? t("say.restoredWith", { name: task.title, n: group.length - 1 }) : t("say.restored", { name: task.title })); }
      catch (error) { pendingBefore = null; showToast(userMessage(error, { ...unchangedStatus(), what: t("say.cantRestore", { name: task.title }) })); }
      return;
    }

    if (name === "request" || name === "edit-request") return requestForm(data, task, task.requests.find(request => request.id === itemId));
    if (name === "send") return sendForm(data, task, task.requests.find(request => request.id === itemId));
    if (name === "reply") return replyForm(data, task, task.requests.find(request => request.id === itemId));
    if (name === "cancel-request") {
      const request = task.requests.find(item => item.id === itemId);
      return form(request.assignment ? t("say.withdraw") : t("say.endRequest"), request.assignment ? tx("say.withdrawHelp", { who: request.person }) : t("say.endHelp"), field(request.assignment ? t("say.whyWithdraw") : t("say.whyEnd"), "result", "", "textarea", true), request.assignment ? t("say.withdraw") : t("say.endGo"), values => {
        const result = requiredValue(values, "result", "say.needReason"), undo = track(data, task, request);
        request.state = "cancelled"; request.reply = result;
        const round = request.rounds.findLast(item => item.state === "waiting");
        if (round) Object.assign(round, { state: "cancelled", reply: result, repliedAt: now() });
        record(data, task, request.assignment ? said("stored.assignBack", { x: request.person }) : said("stored.askEnd", { x: request.title }), result, undo());
      });
    }
    if (name === "evidence") return evidenceForm(data, task);
    if (name === "unlink") {
      const file = data.files.find(item => item.id === itemId);
      file.workIds = file.workIds.filter(workId => workId !== id);
      if (file.linkedType === "task" && file.linkedId === id) { file.linkedType = "project"; file.linkedId = ""; }
      record(data, task, said("stored.linkRemove"), file.name); return commit(t("say.unlinked", { name: file.name }));
    }
    if (name === "version") {
      const file = data.files.find(item => item.id === itemId);
      return versionForm(data, task, file);
    }
    if (name === "condition") return form(t("say.conditionTitle"), t("say.conditionHelp"),
      select(t("say.conditionPhase"), "phase", phaseNames.map(phase => [phase, phaseWord(phase)]), "deliver") + select(t("say.conditionTask"), "workId", [["", t("say.pickTask")], ...data.tasks.filter(item => item.id !== task.id && !isCancelled(item)).map(item => [item.id, item.title])]) + field(t("say.latestBy"), "latest", "", "date"), t("say.setCondition"), values => {
        const workId = requiredValue(values, "workId", "say.pickTask"), phase = textValue(values, "phase");
        if (hasPath(data, workId, task.id)) throw i18n.error("say.conditionLoop");
        if (task.conditions.some(item => item.workId === workId && item.phase === phase)) throw i18n.error("say.conditionExists");
        if (phase === "start" && task.status !== "queue") throw i18n.error("say.conditionStarted");
        task.conditions.push({ id: uid("condition"), workId, phase, latest: textValue(values, "latest") }); record(data, task, said("stored.condSet"), said("stored.condBefore", { phase: said({ start: "stored.phStart", submit: "stored.phSubmit", deliver: "stored.phDeliver" }[phase]), x: data.tasks.find(item => item.id === workId).title }));
      });
    if (name === "remove-condition") { task.conditions = task.conditions.filter(item => item.id !== itemId); record(data, task, said("stored.condRemove")); return commit(t("say.conditionGone")); }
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
  const board = createTaskBoard({ children, liveKids, liveBelow, isCancelled, isLight, progress, dueInfo, mapStatusReader, taskMark, markWords, assignmentOf, closedRequest: request => closedRequest(request), workRow, workMeta, workCurrent, workAppointment, workAppointmentLabel, frozenCase, summary, requests: task => task.requests || [], listDone: (data, request) => lists.stats(data, request), moreIcon, dialog, plan: (data, task, to) => movePlan(data, task, to), sayMoved: (task, from) => sayMoved(task, from), closeMenu: () => closeRowMenu(false) });
  // Explicit model API for regression checks; all mutations still go through the same functions.
  // Whether "record external delivery" can be completed now: the same condition the case overview uses to offer it.
  function readyToDeliver(data) {
    if (data.lifecycle !== "active") return false;
    if (!data.tasks.length) return data.appointments.some(item => item.status === "held");
    const s = summary(data);
    return !s.incomplete.length && !s.changed;
  }
  window.deliveryModel = { openMenu: openBarMenu, byline, holdAbove, taskOf, dueText, dueChange, takeBack, undoable, markUndone, recordUndo, needsProof, undoDone, place, titleOf, whenOf, recordFacts, addMenuItems, caseMarksHTML, caseState, requiredTag, deliveryOf, mapStatusReader, taskMark, isUrgentBranch, branchLine, trunkLine, caseMarks, homeRows: () => { const { mine } = todayRows(uiState.focusProjectId), parts = homeParts(mine); return { mine, later: parts.later.length, other: parts.other.length }; }, todayCount, beyondToday, openIssues, openIssueCount, deliveredIssues, subtaskHoldKey, heldProjects, mergeHeldProject, progress, deriveStatus, dueInfo, isCancelled, isRemovable, cancelImpact, cancelWork, restoreWork, removeLightStep, readyToDeliver, normalize, migrateChecklists, isLight, lightChildren, openLight, toggleLight, backupBeforeSubtaskMigration, beforeSubtaskMigration, restoreBeforeSubtaskMigration, subtaskBackupKey, children, descendants, summary, blockers, transition, hasPath, record };
})();
