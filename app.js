const topologyProjects = [
  {
    id: "atelier-site", name: "Atelier 網站重構", color: "#83e8d3", state: "需要注意", tone: "warning", pattern: "solid", y: 170, progress: 62, deadline: "10/29 客戶檢視",
    nodes: [
      { id: "at-brief", x: 300, type: "event", date: "10/18", label: "內容與範圍完成盤點", summary: "將原本 11 個頁面收斂成 6 個主要路徑。", action: "完成內容盤點，刪除重複的服務敘述。", decision: "首頁先回答服務與信任，再進入案例。", next: "進入首頁資訊架構。", evidence: "內容盤點.md、舊站頁面表" },
      { id: "at-ia", x: 535, type: "decision", date: "10/21", label: "資訊架構方向確認", summary: "客戶同意以兩條主要受眾路徑重組內容。", action: "完成兩版資訊架構比較並主持確認。", decision: "保留案例入口，移除產業分類。", next: "開始首頁視覺稿。", evidence: "IA-v3.fig、會議紀錄 10/21" },
      { id: "at-visual", x: 790, type: "event", date: "10/25", label: "首頁視覺稿 v2", summary: "主要構圖已完成，內容與互動方向可以進入檢視。", action: "調整首屏比例與案例段落，補齊手機版狀態。", decision: "維持冷灰編輯感，品牌紅只用於識別。", next: "等待素材補齊後整理檢視版本。", evidence: "homepage-v2.fig、prototype-link" },
      { id: "at-photo", x: 790, yOffset: -72, type: "issue", date: "10/25", label: "商品攝影仍缺 4 張", summary: "缺少的素材集中在案例與商品模組，已影響內容確認。", action: "列出缺圖位置並寄出尺寸需求。", decision: "先用灰階佔位完成版面，不讓整輪停住。", next: "10/27 前收到素材，否則調整 10/29 檢視範圍。", evidence: "素材缺口清單.csv" },
      { id: "at-review", x: 1060, type: "milestone", date: "10/29", label: "客戶檢視", summary: "確認首頁、案例與手機版主要狀態。", action: "準備檢視腳本與未決問題。", decision: "待完成。", next: "依回饋進入前端交付。", evidence: "檢視清單（草稿）", current: true }
    ]
  },
  {
    id: "launch-film", name: "產品發布短片", color: "#b7a9ee", state: "進行中", tone: "success", pattern: "dash", y: 355, progress: 44, deadline: "11/05 最終交付",
    nodes: [
      { id: "lf-script", x: 300, type: "decision", date: "10/19", label: "60 秒腳本鎖定", summary: "文字、鏡頭與產品訊息已對齊。", action: "合併三版腳本並壓縮旁白。", decision: "用使用場景開場，不從產品特寫開始。", next: "進入動態分鏡。", evidence: "script-locked.pdf" },
      { id: "lf-board", x: 555, type: "event", date: "10/24", label: "動態分鏡完成 12 / 18", summary: "前半段節奏成立，後半段資訊密度偏高。", action: "完成主要轉場，標註仍需測試的鏡頭。", decision: "鏡頭 08 改用空間連續轉場。", next: "補齊後六鏡與配樂節點。", evidence: "animatic-v1.mp4" },
      { id: "lf-legal", x: 820, yOffset: 68, type: "issue", date: "10/25", label: "片尾字卡待法務確認", summary: "片尾聲明仍可能改字，影響最後兩秒排版。", action: "已提交兩種安全字數版本。", decision: "動畫先保留可伸縮版面。", next: "10/28 前取得確認。", evidence: "legal-copy-options.pdf" },
      { id: "lf-audio", x: 820, type: "event", date: "10/26", label: "配樂節點標註", summary: "主要節拍與三個情緒轉折已標記。", action: "將節點同步到動態分鏡時間軸。", decision: "保留 0.8 秒靜音作為產品揭示。", next: "完成動態分鏡 v2。", evidence: "music-cues.csv", current: true },
      { id: "lf-final", x: 1110, type: "milestone", date: "11/05", label: "最終交付", summary: "輸出 16:9、9:16 與無字幕版。", action: "待完成。", decision: "待完成。", next: "封存與素材交接。", evidence: "交付規格.md" }
    ]
  },
  {
    id: "studio-system", name: "工作室營運系統", color: "#e4b45d", state: "建立中", tone: "success", pattern: "dot", y: 540, progress: 31, deadline: "11/18 系統上線",
    nodes: [
      { id: "ss-audit", x: 300, type: "event", date: "10/16", label: "三次交付流程盤點", summary: "重複問題集中在需求變更、素材追蹤與尾款。", action: "回看三個專案的報價、信件與交付記錄。", decision: "先統一交付流程，再處理報價自動化。", next: "整理流程骨架。", evidence: "delivery-audit.md" },
      { id: "ss-contract", x: 560, type: "issue", date: "10/22", label: "舊合約版本散落", summary: "目前至少存在五個版本，條款差異沒有記錄。", action: "收集所有合約並標出差異。", decision: "建立單一母版與變更紀錄。", next: "確認最新付款與授權條款。", evidence: "contract-diff.xlsx" },
      { id: "ss-flow", x: 825, type: "event", date: "10/26", label: "交付流程草案", summary: "需求、製作、檢視、交付與回顧已形成一致骨架。", action: "將問題點放回各個流程節點。", decision: "每次檢視只確認一種層級。", next: "測試在下一個真實專案中使用。", evidence: "ops-flow-v1.md", current: true },
      { id: "ss-live", x: 1110, type: "milestone", date: "11/18", label: "系統上線", summary: "模板、資料夾與回顧流程開始正式使用。", action: "待完成。", decision: "待完成。", next: "一個月後回顧。", evidence: "上線清單（草稿）" }
    ]
  },
  {
    id: "research-notes", name: "研究筆記資料庫", color: "#8fa5a8", state: "暫緩", tone: "muted", pattern: "dash", y: 725, progress: 18, deadline: "尚未排定",
    nodes: [
      { id: "rn-source", x: 300, type: "event", date: "10/12", label: "現有來源完成匯入", summary: "34 份研究檔案已集中，但分類仍不一致。", action: "集中散落的 PDF、文章與會議筆記。", decision: "不先搬內容，先定義使用情境。", next: "建立標籤規則。", evidence: "source-index.csv" },
      { id: "rn-tags", x: 570, type: "decision", date: "10/20", label: "標籤規則待重新定義", summary: "原本的主題標籤太細，搜尋成本高於效益。", action: "將 42 個標籤合併成 9 個使用情境。", decision: "等營運系統穩定後再重啟。", next: "暫無下一期限。", evidence: "tag-taxonomy-v2.md", current: true }
    ]
  }
];

const workspaceSchemaVersion = 6;
if (window.exampleWorkspace) topologyProjects.length = 0;
const workspaceStorageKey = window.exampleWorkspace ? "personal-assistant-examples-v1" : "personal-assistant-workspaces-v6";
const legacyWorkspaceStorageKey = "personal-assistant-workspaces-v5";
const documentLibrary = { documents: [] };
// What no case can hold, for its own records go with it: cases deleted for good (kind case), originals that could not be read and were deleted (kind raw), and backups
// restored (kind restore; taken back again, the same record is marked `undone`, with the names of the cases that went). Who, when, which.
const deletionLog = [];
// Only whole entries are taken in, from the store or a backup; an older one has none at all.
function readDeletions(list) {
  return (Array.isArray(list) ? list : []).filter(item => item && ["id", "title", "detail", "at"].every(key => typeof item[key] === "string") && !isNaN(new Date(item.at)))
    .map(({ id, kind, title, detail, at, actor, via, date, projectId, undone }) => ({ id, kind: ["restore", "raw"].includes(kind) ? kind : "case", actor: String(actor || ""), title, detail, projectId: String(projectId || ""), date: String(date || at.slice(0, 10)), at, via: String(via || ""),
      ...(kind === "restore" && undone && typeof undone.detail === "string" && typeof undone.at === "string" && !isNaN(new Date(undone.at)) && { undone: { actor: String(undone.actor || ""), at: undone.at, via: String(undone.via || ""), detail: undone.detail } }) }));
}
const builtInProjects = projectRegistry(); // the names of the first cases, which data from before version 6 does not hold
let workspaceLoadError = "", workspaceUnreadable = false;
// ---- Data that could not be read is never thrown away by itself (only 設定 deletes a copy put aside, asked and on record), and it can be fetched wherever the page would otherwise just look empty (PROJECT.md 資料讀不出來).
// While it is unreadable it is where it always was (or under the key of an older version); a restore puts it aside under a key of its own first.
const unreadablePrefix = workspaceStorageKey + "-unreadable-";
function unreadableRaw() {
  const keys = window.exampleWorkspace ? [workspaceStorageKey] : [workspaceStorageKey, legacyWorkspaceStorageKey, ...[4, 3, 2].map(version => "personal-assistant-workspaces-v" + version)];
  return keys.map(key => localStorage.getItem(key)).find(text => text && text !== "null") || "";
}
// Newest first: [{ key, at }].
const keptRaws = () => Object.keys(localStorage).filter(key => key.startsWith(unreadablePrefix)).map(key => ({ key, at: Number(key.slice(unreadablePrefix.length)) || 0 })).sort((a, b) => b.at - a.at);
function projectDefinition(source) {
  if (!source || typeof source.id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(source.id) || ["__proto__", "prototype", "constructor"].includes(source.id) || typeof source.name !== "string" || !source.name.trim()) throw i18n.error("say.projectBad");
  const original = topologyProjects.find(project => project.id === source.id);
  return { id: source.id, name: source.name.trim(), color: /^#[0-9a-f]{6}$/i.test(source.color || "") ? source.color : "#83e8d3", state: "進行中", tone: "success", pattern: "solid", y: 170, progress: 0, deadline: "尚未排定", nodes: original?.nodes || [], isSample: source.isSample === true }; // i18n-data
}
function projectRegistry() { return topologyProjects.map(({ id, name, color, isSample }) => ({ id, name, color, isSample: isSample !== false })); }
// 等〈對象〉: the one way to say that something is in someone else's hands (用語表). Nobody named: 等對方. Here, for the time line is drawn before delivery.js has run.
const waitText = (...names) => "等" + ([...new Set(names.filter(Boolean))].join("、") || "對方"); // i18n-data
// What the date of a case is called: our own two names are stored as what they are (GOAL_NAME, and nothing for 案件期限), only a name someone typed is stored as words.
const GOAL_NAME = "@goal";
const deadlineName = data => data?.deadlineLabel === GOAL_NAME ? t("case.goal") : data?.deadlineLabel || t("case.dueKind");
// Before, the word itself was stored, in the language of that moment. In any of them it is ours.
const deadlineCode = own => i18n.isAny(own, "case.goal") ? GOAL_NAME : i18n.isAny(own, "case.dueKind") ? "" : own;
function emptyWorkspaceData() { return { lifecycle: "active", deadlineDate: "", deadlineTime: "", deadlineLabel: GOAL_NAME, appointments: [], tasks: [], issues: [], decisions: [], files: [], activity: [], timeline: [] }; }
function getPortfolioProjects() { return topologyProjects.filter(project => workspaceData[project.id]?.lifecycle !== "archived"); }
function validateWorkspaceStructure(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw i18n.error("say.caseBad");
  const list = (value, label) => { if (value != null && !Array.isArray(value)) throw i18n.error("say.mustBeList", { name: label }); return value || []; };
  const objects = (value, label) => { const items = list(value, label); if (items.some(item => !item || typeof item !== "object" || Array.isArray(item))) throw i18n.error("say.badItems", { name: label }); return items; };
  if (data.goal != null && (typeof data.goal !== "object" || Array.isArray(data.goal))) throw i18n.error("say.goalBad");
  for (const key of ["tasks", "issues", "decisions", "files", "activity", "timeline"]) objects(data[key], key);
  const appointments = objects(data.appointments, t("panel.event"));
  const appointmentIds = new Set();
  for (const item of appointments) {
    if (!item.id || typeof item.id !== "string" || appointmentIds.has(item.id) || typeof item.title !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !["scheduled","held","cancelled"].includes(item.status)) throw i18n.error("say.eventsBad");
    if (item.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ||
        ["place","note","time","taskId"].some(key => item[key] != null && typeof item[key] !== "string")) throw i18n.error("say.eventBad");
    appointmentIds.add(item.id);
  }
  for (const task of data.tasks || []) {
    if (typeof task.id !== "string" || typeof task.title !== "string") throw i18n.error("say.taskBad");
    for (const key of ["checklist", "reviewRounds", "conditions", "history", "milestones"]) objects(task[key], key);
    list(task.dependsOn, t("say.taskLinks")); list(task.legacyDependencies, t("say.taskLinksOld"));
    for (const request of objects(task.requests, t("say.requests"))) {
      if (typeof request.id !== "string" || !Array.isArray(request.rounds)) throw i18n.error("say.requestBad");
      if (request.items != null) {
        if (!Array.isArray(request.items) || !request.items.length || new Set(request.items.map(item=>item?.id)).size!==request.items.length) throw i18n.error("say.listBad");
        for (const item of objects(request.items,t("say.listItem"))) {
          if (typeof item.id!=="string" || typeof item.title!=="string" || !["missing","checking","revise","ready"].includes(item.state) || !Array.isArray(item.refs)) throw i18n.error("say.listItemBad");
          objects(item.refs,t("say.listVersions")); objects(item.history,t("say.itemHistory"));
        }
        objects(request.unfiled,t("say.unfiled"));
      }
      for (const round of objects(request.rounds, t("say.rounds"))) objects(round.artifacts, t("say.sendDocs"));
    }
  }
  for (const file of data.files || []) {
    if (typeof file.id !== "string" || !file.documentId && typeof file.name !== "string") throw i18n.error("say.docBad");
    list(file.workIds, t("say.docLinks"));
    for (const version of objects(file.versions, t("say.docVersion"))) if (typeof version.id !== "string") throw i18n.error("say.versionNoId");
  }
}
const seedYear = 2026;
// A task still to be worked on: neither finished nor cancelled.
const taskOpen = task => task.status !== "done" && task.status !== "cancelled";
// The cards the task board really shows: top-level tasks that are not cancelled (cancelled ones sit in a folded list).
const boardTasks = data => data.tasks.filter(task => !task.parentId && task.status !== "cancelled");
const taskStatusLabel = status => status === "cancelled" ? t("status.cancelled") : boardColumns.find(column => column.id === status)?.label || status;
const boardColumns = [
  { id: "queue", get label() { return t("status.queue"); }, color: "var(--text-3)" },
  { id: "doing", get label() { return t("status.doing"); }, color: "var(--text-2)" },
  { id: "review", get label() { return t("status.review"); }, color: "var(--attention)" },
  { id: "done", get label() { return t("status.done"); }, color: "var(--done)" }
];

function createWorkspaceSeed() {
  return Object.fromEntries(topologyProjects.map(project => {
    const projectDeadline = seedDeadlineFromText(project.deadline);
    const staticCurrent = project.nodes.find(node => node.current);
    const orderedNodes = [...project.nodes]
      .filter(node => !node.yOffset && new Set(["event", "milestone"]).has(node.type))
      .sort((a, b) => a.x - b.x);
    const tasks = orderedNodes.map(node => ({
      id: `task-${node.id}`,
      title: node.label,
      detail: node.next,
      due: normalizeDateValue(node.date, seedYear),
      dueTime: "",
      priority: node.type === "milestone" ? "high" : node.current ? "medium" : "normal",
      status: staticCurrent && node.id === staticCurrent.id ? "doing" : staticCurrent && node.x < staticCurrent.x ? "done" : "queue"
    }));
    const issues = project.nodes.filter(node => node.type === "issue").map(node => ({
      id: `issue-${node.id}`,
      sourceNodeId: node.id,
      title: node.label,
      detail: node.summary,
      next: node.next,
      status: "open",
      date: normalizeDateValue(node.date, seedYear)
    }));
    const decisions = project.nodes.filter(node => node.type === "decision").map(node => ({
      id: `decision-${node.id}`,
      sourceNodeId: node.id,
      title: node.label,
      detail: node.decision,
      date: normalizeDateValue(node.date, seedYear)
    }));
    const files = project.nodes.filter(node => node.evidence).map(node => ({
      id: `file-${node.id}`,
      name: node.evidence,
      size: "專案證據",
      date: normalizeDateValue(node.date, seedYear),
      source: "seed"
    }));
    const today = localISODate();
    const activity = [...project.nodes]
      .filter(node => node.type !== "milestone" && normalizeDateValue(node.date, seedYear) <= today)
      .sort((a, b) => b.x - a.x)
      .map(node => ({
      id: `activity-${node.id}`,
      kind: node.type === "issue" ? "issue" : node.type === "decision" ? "decision" : "note",
      title: node.label,
      detail: node.action,
      date: normalizeDateValue(node.date, seedYear),
      sourceNodeId: node.id
    }));
    return [project.id, {
      lifecycle: project.state === "暫緩" ? "paused" : "active",
      deadlineDate: projectDeadline.date,
      deadlineTime: "",
      deadlineLabel: projectDeadline.label,
      tasks,
      issues,
      decisions,
      files,
      activity,
      timeline: []
    }];
  }));
}

function migrateProjectData(project, source, fallback) {
  if (source) validateWorkspaceStructure(source);
  const merged = { ...fallback, ...(source && typeof source === "object" ? source : {}) };
  if (source && !source.deliveryModelVersion) delete merged.deliveryModelVersion;
  const shadowTaskIds = new Set(project.nodes
    .filter(node => new Set(["issue", "decision"]).has(node.type))
    .map(node => `task-${node.id}`));
  const normalizeRecordDate = item => ({ ...item, date: normalizeDateValue(item?.date, seedYear) || item?.date || localISODate() });
  merged.lifecycle = new Set(["active", "paused", "completed", "archived"]).has(merged.lifecycle)
    ? merged.lifecycle
    : project.state === "暫緩" ? "paused" : "active";
  merged.deadlineDate = normalizeDateValue(merged.deadlineDate, seedYear);
  merged.deadlineTime = merged.deadlineDate ? String(merged.deadlineTime || "").slice(0, 5) : "";
  merged.tasks = (Array.isArray(merged.tasks) ? merged.tasks : fallback.tasks)
    .filter(task => source?.deliveryModelVersion || !shadowTaskIds.has(task.id))
    .map(task => ({
      ...task,
      dependsOn: Array.isArray(task.dependsOn) ? [...new Set(task.dependsOn.filter(id => typeof id === "string" && id !== task.id))] : [],
      review: task.review && typeof task.review === "object" ? task.review : undefined,
      due: normalizeDateValue(task.due, seedYear) || "",
      completedAt: task.completedAt ? source?.deliveryModelVersion ? task.completedAt : normalizeDateValue(task.completedAt, seedYear) || task.completedAt : undefined
    }));
  merged.issues = (Array.isArray(merged.issues) ? merged.issues : fallback.issues).map(normalizeRecordDate);
  merged.decisions = (Array.isArray(merged.decisions) ? merged.decisions : fallback.decisions).map(normalizeRecordDate);
  merged.files = (Array.isArray(merged.files) ? merged.files : fallback.files).map(normalizeRecordDate);
  const plannedSeedActivityIds = new Set(project.nodes
    .filter(node => node.type === "milestone" || normalizeDateValue(node.date, seedYear) > localISODate())
    .map(node => `activity-${node.id}`));
  merged.activity = (Array.isArray(merged.activity) ? merged.activity : fallback.activity)
    .filter(item => !plannedSeedActivityIds.has(item.id))
    .map(normalizeRecordDate);
  merged.timeline = (Array.isArray(merged.timeline) ? merged.timeline : []).map(normalizeRecordDate);
  return merged;
}

function loadWorkspaceData() {
  const seed = createWorkspaceSeed();
  try {
    const currentPayload = JSON.parse(localStorage.getItem(workspaceStorageKey));
    const legacyPayload = currentPayload || window.exampleWorkspace ? null : JSON.parse(localStorage.getItem(legacyWorkspaceStorageKey)) || JSON.parse(localStorage.getItem("personal-assistant-workspaces-v4")) || JSON.parse(localStorage.getItem("personal-assistant-workspaces-v3")) || JSON.parse(localStorage.getItem("personal-assistant-workspaces-v2"));
    const payload = currentPayload || legacyPayload;
    const saved = payload?.workspaceData || payload;
    if (payload?.documentLibrary) {
      if (!Array.isArray(payload.documentLibrary.documents)) throw i18n.error("say.libraryBad");
      documentLibrary.documents = payload.documentLibrary.documents;
    }
    deletionLog.push(...readDeletions(payload?.deletionLog));
    if (payload != null && (!saved || typeof saved !== "object" || Array.isArray(saved))) throw i18n.error("say.spaceBad");
    if (!saved) {
      topologyProjects.length = 0;
      return {};
    }
    if (Array.isArray(payload.projects)) {
      if (payload.projects.some(project => !Object.hasOwn(saved, project.id))) throw i18n.error("say.spaceGap");
      const definitions = payload.projects.map(projectDefinition);
      for (const definition of definitions) {
        const existing = topologyProjects.find(project => project.id === definition.id);
        if (existing) Object.assign(existing, definition);
        else { topologyProjects.push(definition); seed[definition.id] = emptyWorkspaceData(); }
      }
    }
    // Seed definitions also supply historical map nodes. Only restore cases present on this device.
    for (let i = topologyProjects.length - 1; i >= 0; i--) {
      const id = topologyProjects[i].id;
      if (!Object.hasOwn(saved, id)) {
        delete seed[id];
        topologyProjects.splice(i, 1);
      }
    }
    for (const project of topologyProjects) {
      seed[project.id] = migrateProjectData(project, saved[project.id], seed[project.id]);
    }
  } catch (error) {
    workspaceLoadError = t("save.errorUnreadable");
    // The stored data could not be read: show that, never the built-in samples as if they were the person's own cases.
    workspaceUnreadable = true;
    topologyProjects.length = 0;
    if (documentLibrary?.documents) documentLibrary.documents = [];
    console.warn("Unable to load local workspace data", error);
    return {};
  }
  return seed;
}

// Revision of the stored workspace this tab last read or wrote. A save is refused when another tab has
// stored a newer revision, so a stale tab can never silently overwrite someone else's work.
let workspaceRevision = 0, workspaceSaveError = "", workspaceSaveCause = "";
const readStoredRevision = () => { try { return Number(JSON.parse(localStorage.getItem(workspaceStorageKey))?.revision) || 0; } catch { return 0; } };
const workspaceData = loadWorkspaceData();
workspaceRevision = readStoredRevision();

function saveWorkspaceData() {
  workspaceSaveError = workspaceSaveCause = "";
  if (workspaceLoadError) { workspaceSaveCause = "unreadable"; workspaceSaveError = workspaceLoadError; showToast(workspaceLoadError); return false; }
  if (otherTabAhead()) return false;
  try {
    window.documentModel?.sync();
    // Nothing changed since what is stored: write nothing, so merely opening the page (or saving twice) never bumps the
    // revision and never makes another open tab refuse its next edit.
    const stored = localStorage.getItem(workspaceStorageKey);
    const body = revision => JSON.stringify({ schemaVersion: workspaceSchemaVersion, revision, projects: projectRegistry(), workspaceData, documentLibrary, ...(deletionLog.length && { deletionLog }) });
    if (stored && stored === body(workspaceRevision)) return true;
    const revision = workspaceRevision + 1;
    localStorage.setItem(workspaceStorageKey, body(revision));
    workspaceRevision = revision;
    document.querySelector(".w-conflict:not(.w-example-update)")?.remove(); // it went through: what was wrong is over
    showSaveState("saved");
    return true;
  } catch (error) {
    storeRefused(error);
    return false;
  }
}
// The two reasons a write does not happen, for every action that writes (not only the one above).
function otherTabAhead() {
  if (readStoredRevision() === workspaceRevision) return false;
  workspaceSaveCause = "otherTab";
  workspaceSaveError = t("save.errorOtherTab");
  showToast(workspaceSaveError);
  showTabConflict();
  return true;
}

// i18n:start
// ---- 存了沒. The end of the top bar tells how it stands, and what went wrong stays there until it is over; a toast only tells what was done.
// When devices are kept in step later, that is said here too: one more state in shell.js.
// The words and marks are the shell's (shell.js): the side bar's last row, on the phone the end of the top bar.
let saveStateTimer = 0;
function showSaveState(state) {
  clearTimeout(saveStateTimer);
  shell.setSave(state);
  if (state === "saved") saveStateTimer = setTimeout(() => showSaveState("local"), 2000);
}
// Storing files takes a moment; only when it is long enough to wonder about is it said.
function whileSaving(work) {
  const timer = setTimeout(() => { if (["local", "saved"].includes(shell.saveState)) showSaveState("saving"); }, 400);
  const done = () => { clearTimeout(timer); if (shell.saveState === "saving") showSaveState("local"); };
  work.then(done, done);
  return work;
}
// Nothing is kept of a change that was refused, so there is nothing to send again: this finds out whether storing works now.
function trySavingAgain() {
  const before = workspaceRevision, probe = workspaceStorageKey + "-probe";
  try { localStorage.setItem(probe, "x".repeat(4096)); localStorage.removeItem(probe); }
  catch (error) { console.warn(error); return showToast(t("save.stillFailed")); }
  if (!saveWorkspaceData()) return;
  document.querySelector(".w-save-failed")?.remove();
  if (workspaceRevision === before) showSaveState("local");
  showToast(workspaceRevision === before ? t("save.worksNow") : t("save.savedNow"));
}
function storeRefused(error) {
  console.warn("Unable to save local workspace data", error);
  workspaceSaveCause = "store";
  workspaceSaveError = t("save.errorStore");
  showToast(workspaceSaveError);
  showSaveState("failed");
  showNotice("w-save-failed", "urgent", t("save.failed"), t("save.failedNotice"),
    `<button type="button" class="d-action" data-w-retry>${t("save.retry")}</button><button type="button" class="d-action" data-workspace-action="export-keep">${t("data.export")}</button>`);
}
// i18n:end
// Several stored values that belong together: all of them, or none. `values` is [key, text] in order, text null = remove.
function storeTogether(values) {
  const put = ([key, text]) => text === null ? localStorage.removeItem(key) : localStorage.setItem(key, text);
  const before = values.map(([key]) => [key, localStorage.getItem(key)]);
  let at = 0;
  try { for (; at < values.length; at++) put(values[at]); }
  catch (error) {
    // Newest first, and all removed before anything is put back: the earlier values always fit in the room they had.
    const written = before.slice(0, at).reverse();
    written.forEach(([key]) => localStorage.removeItem(key)); written.forEach(put);
    storeRefused(error);
    throw new Error(workspaceSaveError);
  }
}

// Store the change; if the store refuses, put memory back exactly as it was so nothing looks done when it is not.
function commitOrRollback(before) {
  if (saveWorkspaceData()) return true;
  if (before) window.workspaceManager?.rollback(before);
  refreshProjectDataSurface();
  return false;
}
const takeSnapshot = () => window.workspaceManager?.snapshot();
// The same for an open form: it stays open with what was typed, and says inside itself that nothing was saved.
function saveFromForm(form, before) {
  if (commitOrRollback(before)) return true;
  showFormError(form, new Error(workspaceSaveError));
  return false;
}

// i18n:start
// Tell the person right away when another tab changes the data, before they edit on an old copy.
// A visible, lasting notice (not only a toast) with the way out: reloading takes in what the other tab saved.
function showTabConflict() {
  showSaveState("otherTab");
  showNotice("w-tab-ahead", "attention", t("save.otherTab"), t("save.otherTabNotice"),
    `<button type="button" class="d-action" data-w-reload>${t("save.reload")}</button>`);
}
// i18n:end
// One line under the top bar: the mark, what happened, what to do. It pushes the page down and stays until it is dealt with.
function showNotice(name, tier, words, text, buttons) {
  if (document.querySelector("." + name) || document.querySelector(".w-tab-ahead")) return; // one at a time; another tab being ahead matters most
  document.querySelector(".w-conflict")?.remove();
  const notice = document.createElement("div");
  notice.className = "w-conflict " + name; notice.setAttribute("role", "alert");
  notice.innerHTML = `<span class="state" data-tier="${tier}">${words}</span><span>${text}</span><div class="d-actions">${buttons}</div>`;
  notice.querySelector("[data-w-reload]")?.addEventListener("click", () => location.reload());
  notice.querySelector("[data-w-retry]")?.addEventListener("click", trySavingAgain);
  (shell.desk ? shell.side : shell.bar).after(notice);
  makeRoomForNotice(notice);
}
// Panels and toasts are placed from the top of the window: they start below the notice too, whichever one is there, and go back up with it.
function makeRoomForNotice(notice) {
  new ResizeObserver(() => document.documentElement.style.setProperty("--notice-height", `${document.querySelector(".w-conflict")?.offsetHeight || 0}px`)).observe(notice);
}
window.addEventListener("storage", event => {
  if (event.key === workspaceStorageKey && readStoredRevision() !== workspaceRevision) { showTabConflict(); }
});

// The address says which of the pages it is (#view=cases); 設定 lies over one of them. An address that says nothing known opens 我的任務; an old link to a point on the map (#node=…) the map.
const portfolioViews = ["mine", "cases", "map", "list", "docs"];
const compactMapFirst = () => matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)").matches; // the phone has the cases on its map page
const viewOf = hash => new URLSearchParams(hash.replace("#", "")).get("view");
const initialPortfolioView = (() => {
  const view = viewOf(location.hash), page = !portfolioViews.includes(view) ? "" : !compactMapFirst() ? view : { cases: "map", docs: "mine" }[view] || view; // 文件庫 on the phone lies over the page
  return page || (/[#&]node=/.test(location.hash) ? "map" : !location.hash && new URLSearchParams(location.search).get("view") === "timeline" ? "list" : "mine");
})();
const uiState = {
  scale: 0.85,
  x: 20,
  y: 0,
  view: "map",
  preferredView: initialPortfolioView,
  mobilePreferredView: initialPortfolioView,
  mobileExpandedProjectId: null,
  surface: "portfolio", // portfolio (the four pages) or project (a case). 設定 is a window over either (settings-window.js)
  projectId: null,
  projectTab: "overview",
  focusRecordId: null,
  focusProjectId: null,
  selectedNodeId: null,
  commandSelection: 0,
  dragging: false,
  dragOrigin: null
};

let topologyLayout = {
  width: 1680,
  height: 900,
  projectY: new Map(topologyProjects.map(project => [project.id, project.y]))
};

const mapStage = document.querySelector("#map-stage");
const mapViewport = document.querySelector("#map-viewport");
const mapView = document.querySelector("#map-view");
const mobileOverview = document.querySelector("#mobile-overview");
const listView = document.querySelector("#list-view");
const inspector = document.querySelector("#node-inspector");
const inspectorContent = document.querySelector("#inspector-content");
const zoomValue = document.querySelector("#zoom-value");
const toast = document.querySelector("#toast");
const appFrame = document.querySelector(".app-frame");
const workspace = document.querySelector("#workspace");
const workspaceHeading = document.querySelector(".workspace-heading");
const projectRoom = document.querySelector("#project-room");
const projectRoomHeader = document.querySelector("#project-room-header");
const projectTabs = document.querySelector("#project-tabs");
projectTabs.setAttribute("role", "tablist");
// Arrow keys / Home / End move between the case views (roving tabindex); the view opens as the tab gets focus.
projectTabs.addEventListener("keydown", event => {
  const tabs = [...projectTabs.querySelectorAll("[data-project-tab]")], index = tabs.indexOf(event.target.closest("[data-project-tab]"));
  if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  setProjectTab(tabs[next].dataset.projectTab);
});
const projectRoomContent = document.querySelector("#project-room-content");
const captureDialog = document.querySelector("#capture-dialog");
const captureForm = document.querySelector("#capture-form");
const captureKicker = document.querySelector("#capture-kicker");
const captureDialogTitle = document.querySelector("#capture-dialog-title");
const captureIntro = document.querySelector("#capture-intro");
const captureContext = document.querySelector("#capture-context");
const captureTitleField = document.querySelector("#capture-title-field");
const captureTitleLabel = document.querySelector("#capture-title-label");
const captureDetailLabel = document.querySelector("#capture-detail-label");
const captureDetailHelp = document.querySelector("#capture-detail-help");
const captureFollowupField = document.querySelector("#capture-followup-field");
const captureFollowupLabel = document.querySelector("#capture-followup-label");
const captureFollowupHelp = document.querySelector("#capture-followup-help");
const captureIssueField = document.querySelector("#capture-issue-field");
const captureIssueSelect = document.querySelector("#capture-issue");
const captureIssueSourceField = document.querySelector("#capture-issue-source-field");
const captureIssueSource = document.querySelector("#capture-issue-source");
const captureIssueImpact = document.querySelector("#capture-issue-impact");
const captureNextTaskField = document.querySelector("#capture-next-task-field");
const captureCreateTask = document.querySelector("#capture-create-task");
const captureSubmit = document.querySelector("#capture-submit");
const evidenceInput = document.querySelector("#evidence-input");
const backupInput = document.querySelector("#backup-input");
const commandDialog = document.querySelector("#command-dialog");
const commandInput = document.querySelector("#command-input");
const commandResults = document.querySelector("#command-results");
const todayCountButton = () => document.querySelector("#today-count"), issueCountButton = () => document.querySelector("#issue-count"); // in the side bar or in the phone's top bar, whichever is there
const countScopeAll = shell.bar.querySelector("#count-scope-all");
const caseFilter = document.querySelector("#case-filter");
const caseFilterSelect = document.querySelector("#case-filter-select");
const captureTaskFields = document.querySelector("#capture-task-fields");
const scheduleDialog = document.querySelector("#schedule-dialog");
const scheduleForm = document.querySelector("#schedule-form");
const scheduleTitle = document.querySelector("#schedule-title");
const scheduleProjectFields = document.querySelector("#schedule-project-fields");
const scheduleTaskFields = document.querySelector("#schedule-task-fields");
const linkDialog = document.querySelector("#link-dialog");
const linkForm = document.querySelector("#link-form");
const linkContext = document.querySelector("#link-context");
const linkDialogTitle = document.querySelector("#link-dialog-title");
const linkTitle = document.querySelector("#link-title");
const linkUrl = document.querySelector("#link-url");
let toastTimer;
let inspectorTrigger;
let inspectorTriggerNodeId;
let commandTrigger;
let captureFlow = { mode: "create", issueId: null, taskId: null, projectId: null };
let scheduleFlow = { projectId: null };
let workFlow = { projectId: null };
let evidenceTarget = { kind: "project", id: null };
let linkTarget = { kind: "project", id: null };
let linkFlow = { evidenceId: null };

const capturePresets = () => ({
  task: {
    kicker: t("rec.task"),
    title: t("add.task"),
    intro: t("say.dueAndPriorityLater"),
    titleLabel: t("say.taskName"),
    titlePlaceholder: t("say.egTask"),
    detailLabel: t("say.standardOrNote"),
    detailPlaceholder: t("say.egStandard"),
    detailHelp: "",
    submit: t("add.task")
  },
  issue: {
    kicker: t("nav.issues"),
    title: t("add.issue"),
    intro: "",
    titleLabel: t("say.issueName"),
    titlePlaceholder: t("say.egIssue"),
    detailLabel: t("say.issueText"),
    detailPlaceholder: t("say.issueTextHint"),
    detailHelp: "",
    followupLabel: t("say.issueNext"),
    followupPlaceholder: t("say.egIssueNext"),
    followupHelp: "",
    submit: t("add.issue")
  },
  decision: {
    kicker: t("rec.decision"),
    title: t("rec.addDecision"),
    intro: t("say.decisionHelp"),
    titleLabel: t("say.decisionText"),
    titlePlaceholder: t("say.egDecision"),
    detailLabel: t("say.decisionWhy"),
    detailPlaceholder: t("say.decisionWhyHint"),
    detailHelp: "",
    followupLabel: t("say.decisionNext"),
    followupPlaceholder: t("say.decisionNextHint"),
    followupHelp: "",
    submit: t("rec.addDecision")
  },
  note: {
    kicker: t("say.progress"),
    title: t("add.note"),
    intro: "",
    titleLabel: t("say.progressTitle"),
    titlePlaceholder: t("say.egProgress"),
    detailLabel: t("say.progressText"),
    detailPlaceholder: t("say.egProgressText"),
    detailHelp: "",
    followupLabel: t("say.nextOptional"),
    followupPlaceholder: t("say.egNext"),
    followupHelp: "",
    submit: t("add.note")
  }
});

// ---- 頂列「今日 N」「問題 N」 (every screen, same place). The numbers are deliveryModel.todayCount / openIssueCount and nothing else;
// the panels list exactly those rows. With one case picked, both count that case only and say so on the button.
const TODAY_PANEL = "today", ISSUES_PANEL = "issues"; // which of the two is open; what it is called is its aria-label
const openPanel = () => inspector.classList.contains("is-open") ? inspector.dataset.panel || "" : "";
const openPanelName = () => inspector.classList.contains("is-open") ? inspector.getAttribute("aria-label") : "";
let shownPanelHTML = "";
// i18n:start
function syncTopCounts() {
  if (!window.deliveryModel) return;
  const focused = uiState.focusProjectId ? getProject(uiState.focusProjectId) : null;
  const today = deliveryModel.todayCount(focused?.id), issues = deliveryModel.openIssueCount(focused?.id);
  // Inside a case the numbers still count every case. On the phone a tag after the two buttons says so (after them, so they never move).
  // When the filter is on another case than the open one, that tag gives the case's name, on every layout: 單案 would read as the open one.
  const inCase = uiState.surface === "project";
  const other = inCase && focused && focused.id !== uiState.projectId;
  countScopeAll.hidden = !inCase || Boolean(focused && !other);
  countScopeAll.classList.toggle("is-name", Boolean(other));
  countScopeAll.textContent = other ? focused.name : t("count.allCases");
  countScopeAll.title = other ? t("count.onlyCase", { name: focused.name }) : "";
  const count = (total, late, said) => ({ total, late, scope: focused ? other ? focused.name : t("count.oneCase") : "", scopeApart: Boolean(other), title: focused ? t("count.onlyCase", { name: focused.name }) : "",
    label: focused ? t("count.onlyCaseSaid", { name: focused.name, count: said }) : inCase ? t("count.allCasesSaid", { count: said }) : said });
  shell.setCounts({
    today: count(today.total, today.overdue, today.overdue ? t("count.todayLateSaid", { n: today.total, late: today.overdue }) : t("count.todaySaid", { n: today.total })),
    issues: count(issues, 0, t("count.issuesSaid", { n: issues }))
  });
  // An open panel never shows other rows than the number on its button.
  const panel = openPanel(), html = panel === TODAY_PANEL ? todayPanelHTML() : panel === ISSUES_PANEL ? issuesPanelHTML() : "";
  if (html && html !== shownPanelHTML) {
    const held = inspectorContent.contains(document.activeElement);
    inspectorContent.innerHTML = shownPanelHTML = html; inspector.setAttribute("aria-label", t("panel." + panel));
    if (held) inspector.querySelector(".inspector-close").focus();
  }
}
// i18n:end
function syncTopPanels() {
  const panel = openPanel();
  todayCountButton()?.setAttribute("aria-expanded", String(panel === TODAY_PANEL));
  issueCountButton()?.setAttribute("aria-expanded", String(panel === ISSUES_PANEL));
  listView.querySelector(".d-now-figure")?.setAttribute("aria-expanded", String(panel === TODAY_PANEL));
}

// ---- 單案篩選: one value (uiState.focusProjectId) for 案件, 拓樸圖, 時間軸 and the two counts. On a phone the toolbar holds the same list.
// 我的任務 only shows it while a case is picked, so a shortened list always says why and can be widened there.
// i18n:start
function syncCaseFilter() {
  const projects = getPortfolioProjects();
  if (uiState.focusProjectId && !projects.some(project => project.id === uiState.focusProjectId)) uiState.focusProjectId = null;
  const options = `<option value="">${t("head.allCases")}</option>` + projects.map(project => `<option value="${escapeHTML(project.id)}">${escapeHTML(project.name)}</option>`).join("");
  if (caseFilterSelect.dataset.options !== options) { caseFilterSelect.innerHTML = options; caseFilterSelect.dataset.options = options; }
  caseFilterSelect.value = uiState.focusProjectId || "";
  caseFilter.classList.toggle("is-on", Boolean(uiState.focusProjectId));
  caseFilter.querySelector('[data-action="clear-focus"]').hidden = !uiState.focusProjectId;
  caseFilter.hidden = !projects.length || uiState.view === "mine" && !uiState.focusProjectId;
}
function setCaseFilter(projectId) {
  uiState.focusProjectId = projectId || null;
  syncCaseFilter();
  renderTopology();
  renderList();
  renderMobileOverview();
  aimMap();
  window.mobileWorkspace?.sync();
}
caseFilterSelect.addEventListener("change", () => setCaseFilter(caseFilterSelect.value));
const nameWindow = () => { document.title = window.exampleWorkspace ? t("app.sampleTitle", { name: t("app.name") }) : t("app.name"); }; nameWindow();
addEventListener("languagechange-app", () => { // every page draws itself again, where it is; a message is already said, in the other language: it goes
  clearTimeout(toastTimer); toast.classList.remove("is-visible"); if (!openPanel()) { inspectorContent.innerHTML = ""; inspector.removeAttribute("aria-label"); }
  nameWindow(); syncCaseFilter(); if (uiState.surface === "portfolio") document.querySelector("#workspace-title").textContent = t("nav." + (portfolioViews.includes(uiState.view) ? uiState.view : "map"));
  refreshProjectDataSurface(); syncTopCounts(); updatePortfolioSummary(); if (commandDialog.open) renderCommandResults(commandInput.value);
});


// i18n:end
function seedDeadlineFromText(value = "") {
  const match = String(value).match(/^(\d{1,2})\/(\d{1,2})(?:\s+(.+))?$/);
  if (!match) return { date: "", label: "" };
  return {
    date: `${seedYear}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`,
    label: match[3] || "案件期限"
  };
}

function localISODate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeDateValue(value = "", fallbackYear = new Date().getFullYear()) {
  const raw = String(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const short = raw.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!short) return "";
  return `${fallbackYear}-${short[1].padStart(2, "0")}-${short[2].padStart(2, "0")}`;
}

// ---- The one way a date is written on screen (用語表 GLOSSARY-UI.md「日期」).
// calendarDate: the plain calendar form, MM/DD, with the year only when it is not this year.
// dayLabel: what a person reads: 昨天／今天／明天／後天／N 天後 (up to 7), otherwise the calendar form. 未排定 when empty.
// A deadline that has passed reads 「逾期 N 天」; that is getDueMeta().short, built on dayLabel.
// Stored history text and form fields keep the full YYYY-MM-DD: a relative word would go stale there.
function calendarDate(value, time = "") {
  const parsed = parseDueValue(value, time);
  if (!parsed) return String(value || t("date.none"));
  const text = i18n.calendar(parsed.normalized);
  return parsed.hasTime ? `${text} ${String(time).slice(0, 5)}` : text;
}
// What is written into a record keeps one form, whatever the language of the page is.
const recordDate = (value, time = "") => {
  const parsed = parseDueValue(value, time); if (!parsed) return "未排定"; // i18n-data
  const [year, month, day] = parsed.normalized.split("-");
  return `${Number(year) === new Date().getFullYear() ? "" : `${year}/`}${month}/${day}${parsed.hasTime ? ` ${String(time).slice(0, 5)}` : ""}`;
};
function daysFromToday(parsed) {
  const now = new Date();
  return Math.round((parsed.daySerial - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}
// `alone`: the date is a label of its own (Today); otherwise it stands inside a line (due today). Only English tells the two apart.
function dayLabel(value, time = "", alone = false) {
  const parsed = parseDueValue(value, time);
  if (!parsed) return calendarDate(value);
  const days = daysFromToday(parsed);
  if (days < -1 || days > 7) return calendarDate(value, time);
  const near = i18n.day(parsed.normalized, !alone);
  return parsed.hasTime ? `${near} ${String(time).slice(0, 5)}` : near;
}
const displayDateValue = (value = "") => dayLabel(normalizeDateValue(value, seedYear) || value);

function getISOWeekLabel(date = new Date()) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function parseDueValue(dateValue, timeValue = "") {
  const normalized = normalizeDateValue(dateValue);
  if (!normalized) return null;
  const [year, month, day] = normalized.split("-").map(Number);
  const timeMatch = String(timeValue || "").match(/^(\d{1,2}):(\d{2})/);
  const hour = timeMatch ? Number(timeMatch[1]) : 23;
  const minute = timeMatch ? Number(timeMatch[2]) : 59;
  return {
    normalized,
    hasTime: Boolean(timeMatch),
    date: new Date(year, month - 1, day, hour, minute, 0, 0),
    daySerial: Date.UTC(year, month - 1, day)
  };
}

function getDueMeta(dateValue, timeValue = "", completed = false) {
  const parsed = parseDueValue(dateValue, timeValue);
  if (!parsed) return { state: "unscheduled", days: null, dueAt: Infinity, short: t("date.none"), display: t("date.none"), both: t("date.none") };
  const days = daysFromToday(parsed), dueAt = parsed.date.getTime();
  const calendar = calendarDate(dateValue, timeValue);
  // short: the rule's one label. both: the calendar date and that label, said once when they are the same words.
  const meta = (state, short) => ({ state, days, dueAt, short, display: calendar, both: short === calendar ? short : `${calendar} · ${short}` });
  if (completed) return meta("done", t("state.finished"));
  if (dueAt < Date.now()) return meta("overdue", days === 0 ? t("state.overtime") : i18n.overdue(days));
  return meta(days === 0 ? "today" : days <= 7 ? "soon" : "scheduled", dayLabel(dateValue, timeValue, true));
}

function getProjectDeadline(project) {
  const data = workspaceData[project.id];
  const meta = getDueMeta(data?.deadlineDate, data?.deadlineTime);
  const label = deadlineName(data);
  if (data?.lifecycle === "completed" || data?.lifecycle === "archived" && data.archivedFrom === "completed") {
    return { ...meta, state: "done", short: t("state.delivered"), label, ...(text => ({ display: text, detail: text }))(data.goal?.acceptedAt ? t("case.reallyDelivered", { day: dayLabel(data.goal.acceptedAt.slice(0, 10)) }) : t("case.wasDue", { day: meta.display })) };
  }
  // display stands alone (rule label + what the date is); detail sits next to `short` and only adds what that does not say.
  return { ...meta, label, display: meta.state === "unscheduled" ? t("date.none") : `${meta.short} · ${label}`,
    detail: meta.state === "unscheduled" ? label : meta.short === meta.display ? label : `${meta.display} · ${label}` };
}

function priorityLabel(priority) {
  return priority === "high" ? "高優先" : priority === "medium" ? "中優先" : "一般";
}

function topologyDateLabel(dateValue) {
  const normalized = normalizeDateValue(dateValue);
  if (!normalized) return "未排定";
  const [, month, day] = normalized.split("-");
  return `${Number(month)}/${day}`;
}

function topologyXForDate(dateValue) {
  const target = parseDueValue(dateValue);
  if (!target) return null;
  const serials = [];
  topologyProjects.forEach(project => {
    const data = workspaceData[project.id];
    project.nodes.forEach(node => {
      const linkedTask = data?.tasks.find(task => task.id === `task-${node.id}`);
      const parsed = parseDueValue(linkedTask?.due || node.date);
      if (parsed) serials.push(parsed.daySerial);
    });
    (data?.tasks || []).forEach(task => {
      const parsed = parseDueValue(task.due);
      if (parsed) serials.push(parsed.daySerial);
    });
    const deadline = parseDueValue(data?.deadlineDate);
    if (deadline) serials.push(deadline.daySerial);
    (data?.timeline || []).forEach(node => {
      const parsed = parseDueValue(node.date);
      if (parsed) serials.push(parsed.daySerial);
    });
  });
  if (!serials.length) return 800;
  const min = Math.min(...serials);
  const max = Math.max(...serials);
  if (min === max) return 800;
  return 430 + (target.daySerial - min) / (max - min) * 770;
}

function projectTone(tone) {
  return tone === "danger" ? "var(--danger)" : tone === "warning" ? "var(--warning)" : tone === "success" ? "var(--success)" : "var(--muted)";
}

function estimateTopologyNodeHeight(node) {
  const labelLength = Array.from(String(node.label || "")).length;
  const lines = Math.max(1, Math.min(6, Math.ceil(labelLength / 12)));
  return 54 + (lines - 1) * 16;
}

function markTopologyBranchSides(nodes) {
  const groups = new Map();
  nodes.filter(node => !node.topologyHidden).forEach(node => {
    const key = node.branchBandKey || `${Math.round(Number(node.branchAnchorX) || Number(node.x) || 0)}|${normalizeDateValue(node.date) || "unscheduled"}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(node);
  });
  groups.forEach((group, key) => {
    const above = [];
    const below = [];
    group.forEach(node => {
      let target;
      if (node.type === "issue") target = above.length < 4 ? above : below;
      else target = below.length < 4 ? below : above;
      target.push(node);
      node.branchSide = target === above ? -1 : 1;
      node.branchGroupKey = `${key}|${node.branchSide}`;
    });
  });
}

function applyTopologyDensityCap(nodes, project) {
  const branches = nodes.filter(node => node.topologyBranch).sort((a, b) => {
    const anchorA = Number(a.branchAnchorX) || Number(a.x) || 0;
    const anchorB = Number(b.branchAnchorX) || Number(b.x) || 0;
    return anchorA - anchorB;
  });
  const groups = [];
  branches.forEach(node => {
    const anchorX = Number(node.branchAnchorX) || Number(node.x) || 0;
    let group = groups.at(-1);
    if (!group || anchorX - group.maxAnchor >= 206) {
      group = { minAnchor: anchorX, maxAnchor: anchorX, nodes: [] };
      groups.push(group);
    }
    group.maxAnchor = Math.max(group.maxAnchor, anchorX);
    group.nodes.push(node);
  });

  const aggregateNodes = [];
  groups.forEach((band, bandIndex) => {
    const group = band.nodes;
    const bandKey = `${project.id}-band-${bandIndex}-${Math.round(band.minAnchor)}-${Math.round(band.maxAnchor)}`;
    group.forEach(node => { node.branchBandKey = bandKey; });
    if (group.length <= 8) return;
    const priority = node => node.type === "issue" ? 4 : node.type === "task" && node.taskStatus !== "done" ? 3 : node.type === "decision" ? 2 : 1;
    const ordered = group.map((node, index) => ({ node, index }))
      .sort((a, b) => priority(b.node) - priority(a.node) || a.index - b.index);
    const visibleIds = new Set(ordered.slice(0, 7).map(item => item.node.id));
    const hidden = group.filter(node => !visibleIds.has(node.id));
    hidden.forEach(node => { node.topologyHidden = true; });
    const anchor = [...group].sort((a, b) => (Number(b.branchAnchorX) || Number(b.x)) - (Number(a.branchAnchorX) || Number(a.x)))[0];
    const normalizedDates = group.map(node => normalizeDateValue(node.date)).filter(Boolean).sort();
    const dateLabel = normalizedDates.length && normalizedDates[0] !== normalizedDates.at(-1)
      ? `${topologyDateLabel(normalizedDates[0])}-${topologyDateLabel(normalizedDates.at(-1))}`
      : anchor.date;
    const clusterId = `cluster-${bandKey}`;
    group.forEach(node => { node.topologyClusterId = clusterId; });
    aggregateNodes.push({
      id: clusterId,
      type: "cluster",
      date: dateLabel,
      label: `其餘 ${hidden.length} 項`,
      summary: `這個日期共有 ${group.length} 個分支，圖上先顯示重點。`,
      action: "點開彙總節點可逐筆查看完整內容。",
      decision: "同日紀錄已合併顯示。",
      next: "選擇其中一筆紀錄，或進入案件工作區處理。",
      evidence: "所有項目都可在完整紀錄查看",
      x: Number(anchor.branchAnchorX) || Number(anchor.x),
      branchAnchorX: Number(anchor.branchAnchorX) || Number(anchor.x),
      topologyBranch: true,
      semanticMain: false,
      branchBandKey: bandKey,
      clusterNodeIds: group.map(node => node.id),
      clusterHiddenCount: hidden.length,
      clusterHasIssue: group.some(node => node.type === "issue")
    });
  });
  nodes.push(...aggregateNodes);
}

function assignTopologyBranchRows(nodes) {
  [-1, 1].forEach(side => {
    const rows = [];
    nodes
      .filter(node => node.branchSide === side)
      .sort((a, b) => a.x - b.x || String(a.id).localeCompare(String(b.id)))
      .forEach(node => {
        const start = node.x - 10;
        const end = node.x + 168;
        let row = rows.find(candidate => candidate.lastEnd + 28 <= start);
        if (!row) {
          row = { lastEnd: -Infinity, height: 54, nodes: [] };
          rows.push(row);
        }
        row.lastEnd = end;
        row.height = Math.max(row.height, estimateTopologyNodeHeight(node));
        row.nodes.push(node);
      });

    let edge = 27 + 34;
    rows.forEach(row => {
      const center = edge + row.height / 2;
      row.nodes.forEach(node => { node.yOffset = side * center; });
      edge += row.height + 24;
    });
  });
}

function resolveTopologyMainCollisions(nodes) {
  const accepted = [];
  const priority = node => node.current ? 3 : node.type === "milestone" ? 2 : 1;
  nodes
    .filter(node => !node.topologyBranch)
    .sort((a, b) => priority(b) - priority(a) || a.x - b.x)
    .forEach(node => {
      const start = node.x - 10;
      const end = node.x + 168;
      const collides = accepted.some(item => {
        const itemStart = item.x - 10;
        const itemEnd = item.x + 168;
        return end + 28 > itemStart && itemEnd + 28 > start;
      });
      if (collides) {
        node.topologyBranch = true;
        node.branchAnchorX = node.x;
      } else {
        node.yOffset = 0;
        delete node.branchAnchorX;
        accepted.push(node);
      }
    });
}

function getCurrentTask(data) {
  if (!data || data.lifecycle === "paused" || data.lifecycle === "archived") return null;
  const activeTasks = data.tasks.filter(task => taskOpen(task) && !getTaskBlockers(data, task).length);
  return activeTasks.find(task => task.status === "doing")
    || activeTasks.find(task => task.status === "review")
    || [...activeTasks].sort((a, b) => getDueMeta(a.due, a.dueTime).dueAt - getDueMeta(b.due, b.dueTime).dueAt)[0]
    || null;
}

function getProjectNodes(project, includeFullTimeline = false) {
  const data = workspaceData[project.id];
  const timeline = data?.timeline || [];
  const currentTask = getCurrentTask(data);
  const projectNodes = project.nodes.map(node => {
    const linkedTask = data?.tasks.find(task => task.id === `task-${node.id}`);
    const clone = linkedTask ? { ...node, date: topologyDateLabel(linkedTask.due), current: linkedTask.id === currentTask?.id } : { ...node, current: false };
    if (linkedTask) clone.linkedTaskId = linkedTask.id;
    clone.semanticMain = !node.yOffset;
    clone.topologyBranch = Boolean(node.yOffset);
    return clone;
  });
  if (!currentTask) {
    const fallbackCurrent = project.nodes.find(node => node.current);
    const fallbackClone = fallbackCurrent ? projectNodes.find(node => node.id === fallbackCurrent.id) : null;
    if (fallbackClone) fallbackClone.current = true;
  }
  const deadlineNode = [...projectNodes].reverse().find(node => node.type === "milestone" && !node.topologyBranch);
  if (deadlineNode) {
    deadlineNode.date = topologyDateLabel(data?.deadlineDate);
    deadlineNode.label = data?.deadlineLabel ? deadlineName(data) : deadlineNode.label;
  } else if (data?.deadlineDate) {
    const lastMainNode = projectNodes.filter(node => node.semanticMain).sort((a, b) => a.x - b.x).at(-1);
    projectNodes.push({
      id: `${project.id}-deadline`,
      x: Math.min((lastMainNode?.x || 820) + 270, 1320),
      type: "milestone",
      semanticMain: true,
      topologyBranch: false,
      date: topologyDateLabel(data.deadlineDate),
      label: deadlineName(data),
      summary: "由案件期限設定建立的里程碑。",
      action: "請在案件期限前完成必要任務。",
      decision: "期限可在案件工作區調整。",
      next: "完成期限前的必要任務與確認。",
      evidence: "案件期限設定"
    });
  }
  const baseTaskIds = new Set(project.nodes.map(node => `task-${node.id}`));
  const extraTasks = (data?.tasks || [])
    .filter(task => !baseTaskIds.has(task.id))
    .sort((a, b) => getDueMeta(a.due, a.dueTime).dueAt - getDueMeta(b.due, b.dueTime).dueAt || a.id.localeCompare(b.id));
  const currentBaseNode = projectNodes.find(node => node.current) || projectNodes.filter(node => node.semanticMain).at(-1);
  const taskNodes = extraTasks.map(task => {
    const due = getDueMeta(task.due, task.dueTime, task.status === "done");
    const statusLabel = taskStatusLabel(task.status);
    return {
      id: `task-node-${task.id}`,
      linkedTaskId: task.id,
      x: Math.min((currentBaseNode?.x || 820) + 95, 1260),
      topologyBranch: true,
      semanticMain: false,
      type: "task",
      taskStatus: task.status,
      current: task.id === currentTask?.id,
      date: topologyDateLabel(task.due),
      label: task.title,
      summary: task.detail,
      action: `任務狀態：${statusLabel}。`,
      decision: `優先順序：${priorityLabel(task.priority)}。`,
      next: due.both,
      evidence: "由任務板同步"
    };
  });
  const fullTimeline = timeline.map(node => ({
    ...node,
    x: topologyXForDate(node.date) || node.x,
    branchAnchorX: topologyXForDate(node.date) || node.x,
    topologyBranch: true,
    semanticMain: false
  }));
  const visibleTimeline = includeFullTimeline ? fullTimeline : fullTimeline.slice(-6);
  const displayNodes = [...projectNodes, ...taskNodes, ...visibleTimeline];
  const dateGroups = new Map();
  displayNodes.forEach(node => {
    const dateKey = normalizeDateValue(node.date);
    if (!dateKey) return;
    if (!dateGroups.has(dateKey)) dateGroups.set(dateKey, []);
    dateGroups.get(dateKey).push(node);
  });
  dateGroups.forEach((nodes, dateKey) => {
    const anchorX = topologyXForDate(dateKey);
    nodes.forEach(node => { node.x = anchorX; });
    const mainCandidates = nodes.filter(node => !node.topologyBranch && node.type !== "task");
    const primary = mainCandidates.find(node => node.current) || mainCandidates.find(node => node.type === "milestone") || mainCandidates[0] || null;
    if (primary) {
      primary.yOffset = 0;
      delete primary.branchAnchorX;
    }
    const branches = nodes.filter(node => node !== primary);
    branches.forEach(node => {
      node.x = anchorX;
      node.branchAnchorX = anchorX;
      node.topologyBranch = true;
    });
  });
  const unscheduledBranches = displayNodes.filter(node => node.topologyBranch && !normalizeDateValue(node.date));
  unscheduledBranches.forEach(node => {
    const anchorX = Math.min((currentBaseNode?.x || 820) + 95, 1260);
    node.x = anchorX;
    node.branchAnchorX = anchorX;
  });
  resolveTopologyMainCollisions(displayNodes);
  applyTopologyDensityCap(displayNodes, project);
  markTopologyBranchSides(displayNodes.filter(node => node.topologyBranch));
  assignTopologyBranchRows(displayNodes);
  return displayNodes;
}

function computeTopologyLayout() {
  const projectY = new Map();
  const extents = topologyProjects.map(project => {
    const nodes = getProjectNodes(project).filter(node => !node.topologyHidden);
    let top = 62;
    let bottom = 62;
    nodes.forEach(node => {
      const halfHeight = estimateTopologyNodeHeight(node) / 2 + (node.current || node.type === "issue" ? 16 : 8);
      const offset = Number(node.yOffset) || 0;
      top = Math.max(top, halfHeight - offset);
      bottom = Math.max(bottom, halfHeight + offset);
    });
    return { project, top, bottom };
  });

  let previous = null;
  extents.forEach(extent => {
    const y = previous
      ? previous.y + previous.bottom + extent.top + 72
      : Math.max(170, extent.top + 82);
    projectY.set(extent.project.id, y);
    previous = { ...extent, y };
  });

  const finalHeight = previous ? previous.y + previous.bottom + 110 : 900;
  return { width: 1680, height: Math.max(900, Math.ceil(finalHeight)), projectY };
}

function projectLaneY(project) {
  return topologyLayout.projectY.get(project.id) ?? project.y;
}

function getProjectSnapshot(project) {
  const data = workspaceData[project.id];
  const completed = data.tasks.filter(task => task.status === "done").length;
  const activeTasks = data.tasks.filter(taskOpen);
  const openIssues = data.issues.filter(issue => issue.status === "open");
  const lifecycle = data.lifecycle || (project.state === "暫緩" ? "paused" : "active");
  const taskProgress = data.tasks.length ? Math.round((completed / data.tasks.length) * 100) : project.progress;
  const progress = lifecycle === "paused" ? project.progress : taskProgress;
  const currentTask = getCurrentTask(data);
  const deadline = getProjectDeadline(project);
  const taskDeadlines = activeTasks.map(task => getDueMeta(task.due, task.dueTime));
  const hasOverdueTask = taskDeadlines.some(item => item.state === "overdue");
  const hasNearTask = taskDeadlines.some(item => ["today", "soon"].includes(item.state));
  const blockedTasks = activeTasks.filter(task => getTaskBlockers(data, task).length);
  const isComplete = lifecycle === "completed" || lifecycle === "active" && progress === 100 && openIssues.length === 0;
  let state = "doing", tone = project.tone; // a name for the program; what is read is t("snap." + state)
  if (lifecycle === "paused") { state = "paused"; tone = "muted"; }
  else if (lifecycle === "archived") { state = "archived"; tone = "muted"; }
  else if (isComplete) { state = "done"; tone = "success"; }
  else if (deadline.state === "overdue") { state = "late"; tone = "danger"; }
  else if (hasOverdueTask) { state = "lateTask"; tone = "danger"; }
  else if (blockedTasks.length) { state = "blocked"; tone = "warning"; }
  else if (openIssues.length) { state = "issues"; tone = "warning"; }
  else if (["today", "soon"].includes(deadline.state)) { state = "near"; tone = "warning"; }
  else if (hasNearTask) { state = "nearTask"; tone = "warning"; } // no delivery date is near, only a task
  else if (!activeTasks.length && project.state !== "進行中") state = ""; // i18n-data: the few built-in cases have words of their own
  const lifecycleLabel = lifecycle === "paused" ? t("case.paused") : lifecycle === "completed" ? t("case.stateDone") : lifecycle === "archived" ? t("case.archived") : t("status.doing");
  return { completed, active: activeTasks, blockedTasks, openIssues, progress, currentTask, stateId: state, state: state ? t("snap." + state) : project.state, tone, deadline, hasOverdueTask, hasNearTask, lifecycle, lifecycleLabel };
}

// ---- 空白. A whole page with nothing on it: what is so, what it means, what to do. A section: one line, the button in it.
// i18n:start
const emptyPage = (title, text, actions = "") => `<section class="empty-page"><h2>${title}</h2><p>${text}</p>${actions ? `<div class="d-actions">${actions}</div>` : ""}</section>`;
const emptyLine = (text, action = "") => `<p class="empty">${text}${action}</p>`;
const newCaseButton = () => `<button type="button" class="primary-action" data-workspace-action="new-project">${t("case.create")}</button>`;
const archivedCasesButton = () => `<button type="button" class="d-action" data-workspace-action="archived">${t("case.openArchived")}</button>`;
const exampleLink = () => window.exampleWorkspace ? "" : `<a class="d-action" href="${location.protocol === "file:" && !location.pathname.includes("/dist/") ? "./dist/examples.html" : "./examples.html"}" target="_blank" rel="noopener">${t("case.openExample")} ${ic("out", "sm")}</a>`;
// 案件、拓樸圖、時間軸 without a single live case: the same page, only what it is for differs.
function noCasesPage(title, text) {
  const archived = topologyProjects.length;
  const kept = keptRaws().length > 0, rawButton = kept ? `<button type="button" class="d-action" data-workspace-action="download-raw">${t("form.rawDownload")}</button>` : "";
  if (archived) return emptyPage(t("case.noneActive"), t("case.archivedKept", { n: archived }) + (kept ? " " + t("case.rawKept") : ""), newCaseButton() + archivedCasesButton() + rawButton);
  // Never an empty workspace without a word when there was data that could not be read.
  if (kept) return emptyPage(t("case.rawTitle"), t("case.rawText"), `<button type="button" class="primary-action" data-workspace-action="import">${t("case.importBack")}</button>` + rawButton + newCaseButton().replace("primary-action", "d-action"));
  return emptyPage(title, text, newCaseButton() + exampleLink());
}

// i18n:end
function getNode(nodeId) {
  for (const project of topologyProjects) {
    const node = getProjectNodes(project).find(item => item.id === nodeId)
      || getProjectNodes(project, true).find(item => item.id === nodeId);
    if (node) return { project, node };
  }
  return null;
}

// ---- What went wrong, in the person's words: 發生什麼＋影響＋下一步. Every catch that shows something goes through here.
// Reasons this app throws are written for the person and are kept; browser errors and data-format details go to the
// console only, because their wording means nothing to the person and says nothing about what to do.
const technicalReason = /識別碼|格式不正確|無效項目|必須是清單|資料不完整|清單缺少|損壞/; // i18n-data: judged by the Chinese of what we say (i18n.error keeps its key)
const saidInChinese = error => error?.said ? i18n.tables["zh-Hant"][error.said] : String(error?.message || "");
function plainReason(error) {
  const text = String(error?.message || "").replace(/[。.\s]+$/, "");
  if (error instanceof DOMException || !error?.said && !/[\u4e00-\u9fff]/.test(text)) { console.warn(error); return ""; }
  if (technicalReason.test(saidInChinese(error))) { console.warn(error); return t("error.damaged"); }
  return text; // ours, in the language on the screen
}
// What went wrong, what it did to the data, what to do. A reason that already says one of the last two is not followed by it again.
function userMessage(error, { what = t("say.notDone"), impact = t("say.noChange"), next = t("say.reload") } = {}) {
  const reason = plainReason(error), own = reason && saidInChinese(error);
  const head = /沒有(變動|變更|儲存|加入|還原|刪除|移除|產生)|尚未(加入|還原|儲存)|原始資料|會保留/.test(own) ? t("error.because", { what, reason }) : [t("say.andImpact", { what, impact }), reason && t("error.reason", { reason })].filter(Boolean).join(" "); // i18n-data
  const said = head + (/請|可改用|可用/.test(own) ? "" : " " + t("say.then", { next })); // i18n-data
  return i18n.lang === "en" ? said : said.replace(/([。]) /g, "$1");
}
// The same with keys of lang/*.js.
const saidMessage = (error, whatKey, nextKey = "") => userMessage(error, { what: t(whatKey), ...(nextKey && { next: t(nextKey) }) });
// Inside an open form the reason sits next to the fields, so what to fix is enough; anything unexpected gets the full three parts.
// i18n:start
const formSaveMessages = {
  store: "save.formStore",
  otherTab: "save.formOtherTab",
  unreadable: "save.formUnreadable"
};
// i18n:end
function formMessage(error) {
  if (workspaceSaveError && error?.message === workspaceSaveError) return t(formSaveMessages[workspaceSaveCause]);
  return plainReason(error) && !technicalReason.test(saidInChinese(error)) ? error.message
    : userMessage(error, { what: t("say.notSaved"), impact: t("say.stillInWindow"), next: t("say.pressAgain") });
}

// The one way a form reports a problem: beside its fields, in view, and not a second time in a toast.
function showFormError(form, error) {
  const node = form.querySelector(".d-form-error");
  node.textContent = typeof error === "string" ? error : formMessage(error);
  node.scrollIntoView({ block: "center", behavior: "instant" });
  toast.classList.remove("is-visible");
}
// A form keeps the case it was opened in, wherever a search or 返回 goes meanwhile; its message then says where the entry went.
function savedMessage(message, projectId) {
  const project = getProject(projectId);
  if (!project || uiState.surface === "project" && uiState.projectId === projectId) return message;
  return t("say.savedIn", { message: message.replace(/[。.]$/, ""), name: project.name });
}
const caseGone = "say.caseGone";

// Dialogs live in the browser's top layer, above any z-index, and make everything outside them unusable. So the toast is a
// popover (top layer too) that sits inside whichever dialog is in front: seen, and its 復原 can be pressed.
const openDialogs = [];
const topDialog = () => openDialogs.findLast(dialog => dialog.matches(":modal") && dialog.isConnected);
// What can be pressed in front of the toast: in the dialog, or on the page.
const pressable = "button, a[href], input:not([type=hidden]), select, textarea, summary, label.d-done-file, .d-home-action, [tabindex='0'], .is-new"; // .is-new: the row that was just added
function placeToast(moving = false) {
  if (!toast.classList.contains("is-visible")) return;
  const home = topDialog() || document.body;
  if (toast.parentElement !== home) home.append(toast);
  if (toast.showPopover && !moving) {
    if (toast.matches(":popover-open")) toast.hidePopover();
    toast.showPopover(); // last one shown is in front
  }
  // Its place is the free end of the side bar, above 設定: the same on every page, and nothing there can be pressed. With the side bar folded, on the phone,
  // or when a window reaches over that corner: from the middle of the bottom to the nearest spot where it lies on nothing that can be pressed.
  const view = window.visualViewport, floor = view ? view.offsetTop + view.height : innerHeight, gap = 8; // above the keyboard
  const taken = [...home.querySelectorAll(pressable)].filter(el => !toast.contains(el) && el.checkVisibility({ visibilityProperty: true })).map(el => {
    // Only the part that shows: rows go on under the edge of what they scroll in.
    let { left, right, top, bottom } = el.getBoundingClientRect();
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowY !== "visible") { const box = up.getBoundingClientRect(); left = Math.max(left, box.left); right = Math.min(right, box.right); top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
    return { left, right, top, bottom, weight: el.closest(".d-done, .is-new, .m-views, .command-bar") ? 1000 : el.matches(".d-home-open, .d-home-row, .d-work-link") ? 1 : el.matches("button, a, label, .d-home-action") ? 100 : 1 }; // the whole of a row opens it, its own button is the one to keep clear; // a field can be scrolled free; a button is what one is about to press, 復原 of what was just done most of all
  }).filter(box => box.right > box.left && box.bottom > box.top && box.bottom > 0 && box.top < floor);
  const covers = (left, top, width, height) => taken.reduce((sum, box) => sum + box.weight * Math.max(0, Math.min(box.right + 4, left + width) - Math.max(box.left - 4, left)) * Math.max(0, Math.min(box.bottom + 4, top + height) - Math.max(box.top - 4, top)), 0);
  const put = (left, top) => { toast.style.left = `${Math.round(left)}px`; toast.style.top = `${Math.round(top)}px`; };
  const end = shell.desk && !appFrame.classList.contains("is-rail") && shell.side.querySelector(".v-end").getBoundingClientRect();
  toast.classList.toggle("is-side", Boolean(end));
  if (end) { const top = end.top - gap - toast.offsetHeight; if (!covers(gap, top, toast.offsetWidth, toast.offsetHeight)) return put(gap, top); toast.classList.remove("is-side"); }
  const width = toast.offsetWidth, height = toast.offsetHeight, rest = parseFloat(getComputedStyle(toast).getPropertyValue("--toast-rest")) || 24, middle = (innerWidth - width) / 2, bottom = floor - rest - height;
  if (moving && !covers(toast.offsetLeft, toast.offsetTop, width, height) && toast.offsetTop + height <= floor) return; // still free where it is
  const step = Math.max(24, (innerWidth - width - gap * 2) / 12), across = [middle]; for (let x = step; middle - x >= gap; x += step) across.push(middle + x, middle - x);
  // A phone's page is rows from edge to edge, so there may be no such spot: then where it covers least, in the lower part of the screen, and the page scrolls free of it.
  let best = [middle, bottom], least = Infinity, highest = shell.desk || home !== document.body ? gap : floor * .55;
  for (let top = bottom; top >= highest && least; top -= 6) for (const left of across) { const now = covers(left, top, width, height); if (now < least) { least = now; best = [left, top]; if (!now) break; } }
  put(...best);
}
// What is under it moves when something scrolls, is drawn again, or the window changes size.
let toastFollows = 0;
const followToast = () => { if (toast.classList.contains("is-visible") && !toastFollows) toastFollows = requestAnimationFrame(() => { toastFollows = 0; placeToast(true); }); };
document.addEventListener("scroll", followToast, { capture: true, passive: true });
addEventListener("resize", followToast);
document.addEventListener("toggle", followToast, true);
new MutationObserver(followToast).observe(appFrame, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });
const showModalDialog = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function(...args) {
  this.setAttribute("closedby", "none"); // Esc and the phone's own 返回 go through leaveDialog, never past it
  const result = showModalDialog.apply(this, args);
  openDialogs.splice(0, openDialogs.length, ...openDialogs.filter(dialog => dialog.open && dialog !== this), this);
  placeToast();
  return result;
};
// The moment a dialog closes (button, Esc, or code) or is drawn anew, the toast moves out to what is in front now. Not on the
// "close" event: that one comes a frame or more later, and until then the message fades with the dialog and 復原 is dead.
new MutationObserver(changes => {
  if (!toast.isConnected || changes.some(change => change.type === "attributes" && change.target === toast.parentElement)) placeToast();
}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });

// ---- Leaving what is open. Esc, 返回, a press on the background, × and 取消 are all one question to the dialog in front: leaveDialog.
// A form is compared with what it held when it was opened. Unchanged: it closes. Changed: it asks, in a line of its own.
const formAtOpen = new WeakMap();
const formContents = form => JSON.stringify([...new FormData(form)].map(([name, value]) => [name, value instanceof File ? [value.name, value.size] : value]));
// A form that changes something there already: 儲存 waits until something is different, so an unchanged one is neither stored nor written down. Called by every such form once it is filled in.
const editWatch = new WeakMap();
function needsChange(form) {
  const submit = form.querySelector('[type="submit"]'), start = formContents(form), sync = () => { submit.disabled = formContents(form) === start; };
  editWatch.get(form)?.abort(); const watch = new AbortController(); editWatch.set(form, watch); // the fixed forms of index.html are opened again and again
  for (const type of ["input", "change"]) form.addEventListener(type, sync, { signal: watch.signal });
  sync();
}
const anyForm = form => { editWatch.get(form)?.abort(); form.querySelector('[type="submit"]').disabled = false; }; // the same form, used for something new
// i18n:start
function leaveDialog(dialog) {
  if (!dialog.open || !dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) return; // busy saving
  const form = dialog.querySelector("form");
  if (!form || !formAtOpen.has(form) || formAtOpen.get(form) === formContents(form)) return dialog.close();
  if (form.querySelector(".form-leave")) return;
  const field = form.contains(document.activeElement) ? document.activeElement : null;
  const line = document.createElement("div");
  line.className = "form-leave"; line.setAttribute("role", "alert");
  line.innerHTML = `<span>${t("form.leave")}</span> <button type="button" class="d-action" data-leave-stay>${t("form.stay")}</button> <button type="button" class="d-action" data-leave-discard>${t("form.discard")}</button>`;
  line.querySelector("[data-leave-stay]").onclick = () => { line.remove(); field?.focus(); };
  line.querySelector("[data-leave-discard]").onclick = () => dialog.close();
  form.querySelector(".d-form-error").after(line);
  line.scrollIntoView({ block: "center", behavior: "instant" });
  line.querySelector("[data-leave-stay]").focus({ preventScroll: true });
}
// i18n:end
for (const type of ["input", "submit"]) document.addEventListener(type, event => event.target.closest("form")?.querySelector(".form-leave")?.remove(), true);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.isComposing) return; // Esc inside an input method only drops the half-typed characters
  const dialog = topDialog();
  const menu = openLayers.slice(1).findLast(layer => layer.isOpen() && (!dialog || dialog.contains(layer.element))); // a menu closes wherever the focus is; the panel has its own rule below
  if (menu) { event.preventDefault(); event.stopImmediatePropagation(); return menu.close(); }
  if (!dialog || event.target.type === "search" && event.target.value) return; // the first Esc empties a search field
  event.preventDefault(); event.stopImmediatePropagation();
  if (!event.repeat) leaveDialog(dialog);
}, true);
// Browsers that still close a dialog by themselves (closedby="none" is not known there) come through here.
document.addEventListener("cancel", event => { if (event.isTrusted && event.target instanceof HTMLDialogElement) { event.preventDefault(); leaveDialog(event.target); } }, true);
const onBackground = event => {
  const dialog = topDialog(); if (!dialog || event.target !== dialog) return null;
  if (openLayers.slice(1).some(layer => layer.isOpen() && dialog.contains(layer.element))) return null; // that press only closes the list that is open in the window
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom ? dialog : null;
};
let pressedBackground = null; // the press must start there too: selecting text and letting go outside is not leaving
document.addEventListener("pointerdown", event => { pressedBackground = onBackground(event); }, true);
document.addEventListener("click", event => { if (pressedBackground && onBackground(event) === pressedBackground) leaveDialog(pressedBackground); pressedBackground = null; }, true);

// ---- 返回 closes the top layer and leaves the page alone. While anything is open there is one extra history entry on top of the
// page's own (same address), so 返回 has something to take. It is given up when the last layer closes, however that happens; if
// the app moves on meanwhile, the new page takes its place. Every entry carries its position (`at`), so we know which way a move went.
const openLayers = [{ element: inspector, isOpen: () => inspector.classList.contains("is-open"), close: () => closeInspector() }]; // besides dialogs, back to front
const layerOpen = () => Boolean(topDialog() || openLayers.some(layer => layer.isOpen()));
const readEntry = () => ({ at: history.state?.at || 0, extra: Boolean(history.state?.extra) });
const pageState = state => { const { at, extra, pageURL, ...own } = state || {}; return own; }; // callers spread history.state, ours comes along
const pushEntry = history.pushState.bind(history), replaceEntry = history.replaceState.bind(history);
const owed = new Map(); // what a page's own entry should say, when it was changed while the extra one was on top
// An address typed (or set) by hand makes an entry without a state of ours. It gets one at once, so an empty state always means: just arrived, by hand.
if (!history.state) replaceEntry({ at: 0 }, "", location.href);
// Such an address can come while the extra entry is still being given up (a menu was closed a moment ago): that move then ends on the page before it, and the address would be lost.
// It is remembered until the move is through; also over a reload in between.
const wantedKey = "personal-assistant-wanted-address";
function wantAddress(url) { try { if (url) sessionStorage.setItem(wantedKey, JSON.stringify({ url, at: Date.now() })); else sessionStorage.removeItem(wantedKey); } catch { /* no storage: only the reload in between is not covered */ } }
try {
  const kept = JSON.parse(sessionStorage.getItem(wantedKey) || "null"); wantAddress("");
  if (kept && Date.now() - kept.at < 5000 && kept.url !== location.href) replaceEntry({ at: history.state?.at || 0 }, "", kept.url);
} catch { /* nothing kept */ }
let entry = readEntry(), travel = null;
history.pushState = (state, title, url) => {
  const at = entry.extra ? entry.at : entry.at + 1;
  if (entry.extra) replaceEntry({ ...pageState(state), at }, "", url); else pushEntry({ ...pageState(state), at }, "", url);
  history.scrollRestoration = "auto";
  entry = readEntry();
  for (const key of owed.keys()) if (key >= at) owed.delete(key);
  if (travel) travel.next = { at: entry.at, page: false }; // the extra entry was just being given up: come back up here after that
};
history.replaceState = (state, title, url) => {
  const own = pageState(state);
  replaceEntry({ ...own, at: entry.at, ...(entry.extra ? { extra: true } : {}) }, "", url);
  if (entry.extra) owed.set(entry.at - 1, { state: own, url: location.href });
};
// A move of our own, always to a position, never "so many steps": what is asked for while another move is under way would be counted
// from the wrong place, and one step too many leaves the tool. Position 0 is our first entry; nothing goes below it.
// `page`: it leads to another page, so it is routed like any 返回.
const pageAt = at => at.extra ? at.at - 1 : at.at;
function moveTo(at, page = false) {
  const delta = Math.max(0, at) - readEntry().at;
  if (!delta) return;
  const mine = travel = { at: Math.max(0, at), page, next: null };
  setTimeout(() => { if (travel === mine) { travel = null; wantAddress(""); entry = readEntry(); syncLayers(); } }, 3000); // the browser dropped it
  history.go(delta);
}
// False when there is no such page of ours: the caller then draws where it wants to be instead.
function goBack(steps = 1) {
  const at = pageAt(entry) - steps;
  if (at < 0) return false;
  if (travel) travel.next = { at, page: true }; else moveTo(at, true);
  return true;
}
function syncLayers() {
  if (travel || appFrame.classList.contains("is-booting")) return; // loaded again with 設定 open: it opens when everything is there (start.js), and only then this is asked
  entry = readEntry(); // what the browser says, not what we remember: only an entry marked as ours is ever given up
  if (layerOpen() === entry.extra) return layerAddress();
  if (entry.extra) return moveTo(entry.at - 1);
  history.scrollRestoration = "manual"; // coming back from the extra entry is not a visit: the page stays where it is scrolled
  pushEntry({ ...history.state, at: entry.at + 1, extra: true, pageURL: location.href }, "", location.href);
  entry = readEntry();
  layerAddress();
}
// While 設定 is open the extra entry carries its address (#view=settings&set=…): loaded again, or sent to someone, it opens there. pageURL is the page under it.
function layerAddress() {
  if (travel) return; // an entry changed while a move is under way would cancel the move; it is said on arrival
  const url = window.settingsWindow?.address();
  if (url && readEntry().extra && !location.href.endsWith(url)) replaceEntry(history.state, "", url);
}
// The page the address stands for, without the window that lies over it.
const pageHash = () => viewOf(location.hash) !== "settings" ? location.hash : history.state?.pageURL ? new URL(history.state.pageURL).hash : "";
window.addEventListener("popstate", event => {
  if (!event.state && travel) { // by hand, while a move of ours is under way: drawn now, and put back when the move has ended (below)
    travel.wanted = location.href; wantAddress(location.href); replaceEntry({ at: 0 }, "", location.href);
    return;
  }
  if (travel?.wanted) {
    const url = travel.wanted, landed = readEntry(), kept = landed.extra ? replaceEntry : pushEntry; travel = null;
    kept({ at: landed.extra ? landed.at : landed.at + 1 }, "", url);
    entry = readEntry(); wantAddress(""); history.scrollRestoration = "auto";
    return void setTimeout(syncLayers); // the ordinary handler draws what the address says
  }
  // 設定 is open and the address was changed to another of its categories: the same window, there. 
  if (!event.state && window.settingsWindow?.isOpen && viewOf(location.hash) === "settings") {
    event.stopImmediatePropagation();
    // One entry is enough: back onto the one before, which takes this address (layerAddress), so one 返回 leaves 設定.
    const to = new URLSearchParams(location.hash.slice(1)), mine = travel = { at: entry.at, page: false, next: null };
    setTimeout(() => { if (travel === mine) { travel = null; entry = readEntry(); syncLayers(); } }, 3000);
    settingsWindow.open(to.get("set") || "", to.get("log") || "");
    return history.back();
  }
  if (!event.state) replaceEntry({ at: 0 }, "", location.href);
  const from = entry, own = travel?.at === readEntry().at ? travel : null;
  entry = readEntry(); travel = null;
  if (!entry.extra) {
    history.scrollRestoration = "auto";
    const late = owed.get(entry.at);
    if (late) { owed.delete(entry.at); replaceEntry({ ...late.state, at: entry.at }, "", late.url); }
  }
  const next = own?.next, there = next && next.at === entry.at;
  if (own && (next ? there && next.page : own.page)) return void setTimeout(syncLayers); // routed; tidy up after the page has been drawn
  if (!own && !entry.extra && !layerOpen() && !(from.extra && entry.at === from.at - 1)) return; // an ordinary 返回
  event.stopImmediatePropagation();
  if (next && !there) return moveTo(next.at, next.page);
  if (!own && !entry.extra && layerOpen()) {
    const dialog = topDialog();
    if (dialog?.stepBack?.()) { /* one level up inside it (設定), still open */ } else if (dialog) leaveDialog(dialog); else openLayers.findLast(layer => layer.isOpen()).close();
    // Still something open (or the form is asking): back onto the extra entry. A jump further than one step returns to the page.
    // (A second 返回 can come before the first one is through; `from` is then the page itself, not the extra entry.)
    const home = pageAt(from) + (layerOpen() ? 1 : 0);
    if (home !== entry.at) return moveTo(home);
  }
  syncLayers();
}, true);
// Load the page again from a form. The form closing gives up its extra history entry, and that move would cancel a reload asked for at once
// (the page then stays as it was, over data that is no longer the stored one).
function reloadPage(tries = 100) {
  if (tries && (layerOpen() || travel || readEntry().extra)) setTimeout(() => reloadPage(tries - 1), 30); else location.reload();
}
const layerWatch = new MutationObserver(changes => {
  for (const change of changes) {
    const dialog = change.target.closest("dialog"), form = dialog?.open && dialog.querySelector("form");
    // Read once the handler that opened it is through, so what it filled in counts as the start.
    if (form && (change.attributeName === "open" || !formAtOpen.has(form))) formAtOpen.set(form, formContents(form));
    if (!dialog?.open && change.attributeName === "open") dialog?.querySelector(".form-leave")?.remove();
  }
  syncLayers();
});
layerWatch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
const watchLayer = layer => layerWatch.observe(layer.element, { attributes: true, attributeFilter: ["class", "hidden", "open"] });
openLayers.forEach(watchLayer);
if (entry.extra) owed.set(entry.at - 1, { state: pageState(history.state), url: history.state.pageURL || location.href }); // reloaded with something open

function showToast(message, undoAction = null) {
  clearTimeout(toastTimer);
  const messageNode = document.createElement("span");
  messageNode.textContent = message;
  toast.replaceChildren(messageNode);
  if (undoAction) {
    const undoButton = document.createElement("button");
    undoButton.type = "button";
    undoButton.className = "toast-action";
    undoButton.textContent = undoAction.label || t("common.undo");
    undoButton.addEventListener("click", () => {
      clearTimeout(toastTimer);
      undoAction.run();
    }, { once: true });
    toast.append(undoButton);
  }
  toast.classList.add("is-visible");
  placeToast();
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), Math.max(undoAction ? 5000 : 2500, Math.min(9000, 1000 + String(message).length * 110))); // long enough to read
}

function nodePosition(project, node) {
  const x = Math.min(1420, Math.max(230, Number(node.x) || 300));
  const yOffset = Number(node.yOffset) || 0;
  return { x, y: projectLaneY(project) + yOffset };
}

function projectPath(project) {
  const projectNodes = getProjectNodes(project).filter(node => !node.topologyHidden);
  const mainNodes = projectNodes.filter(node => !node.yOffset).sort((a, b) => a.x - b.x);
  const laneY = projectLaneY(project);
  const startX = 218;
  const endX = Math.max(...projectNodes.map(node => Number(node.x) || startX), 1220) + 80;
  const path = `M ${startX} ${laneY} C ${startX + 35} ${laneY}, ${startX + 45} ${laneY}, ${startX + 70} ${laneY} L ${endX} ${laneY}`;
  const branchGroups = new Map();
  projectNodes.filter(node => node.yOffset).forEach(node => {
    const key = node.branchGroupKey || `${node.branchAnchorX}|${node.branchSide}`;
    if (!branchGroups.has(key)) branchGroups.set(key, []);
    branchGroups.get(key).push(node);
  });
  const branches = [...branchGroups.values()].map(group => {
    const positions = group.map(node => ({ node, ...nodePosition(project, node) }));
    const originXs = [...new Set(group.map(node => Number(node.branchAnchorX) || Number(node.x)))].sort((a, b) => a - b);
    const side = Number(group[0].branchSide) || Math.sign(Number(group[0].yOffset)) || 1;
    const trunkX = Math.max(232, Math.min(...originXs) - 44);
    const nearestY = side < 0 ? Math.max(...positions.map(item => item.y)) : Math.min(...positions.map(item => item.y));
    const farthestY = side < 0 ? Math.min(...positions.map(item => item.y)) : Math.max(...positions.map(item => item.y));
    const approachY = laneY + side * 28;
    const roots = originXs.map(originX => `<path class="topology-branch topology-branch-root" d="M ${originX} ${laneY} C ${originX - 18} ${laneY}, ${trunkX} ${approachY}, ${trunkX} ${nearestY}" />`).join("");
    const trunk = `<path class="topology-branch topology-branch-trunk" d="M ${trunkX} ${nearestY} L ${trunkX} ${farthestY}" />`;
    const stems = positions.map(item => `<path class="topology-branch topology-branch-stem" d="M ${trunkX} ${item.y} L ${item.x} ${item.y}" />`).join("");
    return `${roots}${trunk}${stems}`;
  }).join("");
  return `<g class="topology-path-group" data-project-path="${project.id}"><path class="topology-line" data-pattern="${project.pattern}" d="${path}" />${branches}</g>`;
}

function eventNode(project, node) {
  const pos = nodePosition(project, node);
  const nodeHeight = estimateTopologyNodeHeight(node);
  const nodeType = new Set(["event", "task", "decision", "issue", "milestone", "cluster"]).has(node.type) ? node.type : "event";
  const nodeDate = String(node.date || "未排定");
  const normalizedNodeDate = normalizeDateValue(nodeDate);
  const selected = uiState.selectedNodeId === node.id;
  const muted = uiState.focusProjectId && uiState.focusProjectId !== project.id;
  const issueRecord = nodeType === "issue" ? workspaceData[project.id]?.issues.find(issue => issue.id === (node.linkedRecordId || `issue-${node.id}`)) : null;
  const resolved = issueRecord?.status === "resolved" || nodeType === "task" && node.taskStatus === "done";
  return `
    <button class="event-node ${node.current ? "is-current" : ""} ${selected ? "is-selected" : ""} ${muted ? "is-muted" : ""} ${resolved ? "is-resolved" : ""}"
      type="button" data-node-id="${escapeHTML(node.id)}" data-project-id="${project.id}" data-type="${nodeType}" ${node.clusterHasIssue ? "data-has-issue=\"true\"" : ""}
      style="left:${pos.x - 10}px;top:${pos.y - nodeHeight / 2}px"
      aria-label="${escapeHTML(project.name)}，${escapeHTML(nodeDate)}，${escapeHTML(node.label)}${nodeType === "cluster" ? "，開啟同日完整項目" : ""}${node.current ? "，目前位置" : ""}${resolved ? nodeType === "task" ? "，任務已完成" : "，問題已解決" : ""}">
      <span class="node-mark" aria-hidden="true"></span>
      <span class="node-label">${escapeHTML(node.label)}</span>
      <time class="node-date" ${normalizedNodeDate ? `datetime="${escapeHTML(normalizedNodeDate)}"` : ""}>${escapeHTML(nodeDate)}</time>
    </button>`;
}

function renderTopology() {
  topologyLayout = computeTopologyLayout();
  mapStage.style.width = `${topologyLayout.width}px`;
  mapStage.style.height = `${topologyLayout.height}px`;
  const paths = topologyProjects.map(projectPath).join("");
  const labels = topologyProjects.map(project => {
    const snapshot = getProjectSnapshot(project);
    const laneY = projectLaneY(project);
    return `
      <button class="project-lane-label ${uiState.focusProjectId && uiState.focusProjectId !== project.id ? "is-muted" : ""}"
        type="button" data-focus-project="${project.id}"
        style="top:${laneY - 31}px;--state-color:${projectTone(snapshot.tone)}">
        <strong>${escapeHTML(project.name)}</strong><small>${snapshot.progress}% / ${escapeHTML(snapshot.deadline.display)}</small><span class="lane-state">${escapeHTML(snapshot.state)} · ${snapshot.openIssues.length} 問題 · ${escapeHTML(snapshot.deadline.short)}</span>
      </button>`;
  }).join("");
  const nodes = topologyProjects.flatMap(project => getProjectNodes(project).filter(node => !node.topologyHidden).map(node => eventNode(project, node))).join("");
  const ends = topologyProjects.map(project => {
    const finalNode = getProjectNodes(project).filter(node => !node.topologyHidden && node.type !== "cluster").sort((a, b) => b.x - a.x)[0];
    const snapshot = getProjectSnapshot(project);
    return `<div class="project-end-label" style="left:${Math.min(Math.max(finalNode.x + 205, 1300), 1450)}px;top:${projectLaneY(project) - 27}px"><strong>${escapeHTML(snapshot.state)}</strong><span>${escapeHTML(snapshot.deadline.short)}${snapshot.currentTask ? ` · ${escapeHTML(snapshot.currentTask.title)}` : ""}</span><button type="button" data-open-project="${project.id}">進入案件</button></div>`;
  }).join("");

  mapStage.innerHTML = `<svg class="topology-svg" viewBox="0 0 ${topologyLayout.width} ${topologyLayout.height}" aria-hidden="true">${paths}</svg>${labels}${nodes}${ends}`;
  updatePortfolioSummary();
  updateFocusClasses();
  applyTransform();
}

// i18n:start
// The right end of the page's heading: how many cases run, issues open, dates near. Whole sentences, so every language has its own order.
function showSummary(counts) {
  document.querySelector(".workspace-summary").innerHTML = Object.entries(counts).map(([name, n]) => `<span>${tx("head." + name, { n }).replace("<b>", `<b id="portfolio-${{ active: "project", issues: "issue", dates: "near" }[name]}-count">`)}</span>`).join("");
}
// i18n:end
function updatePortfolioSummary() {} // workspace.js

function updateFocusClasses() {
  document.querySelectorAll("[data-project-path]").forEach(path => {
    const id = path.dataset.projectPath;
    path.classList.toggle("is-focused", uiState.focusProjectId === id);
    path.classList.toggle("is-muted", Boolean(uiState.focusProjectId && uiState.focusProjectId !== id));
  });
  document.querySelectorAll(".event-node").forEach(node => {
    node.classList.toggle("is-muted", issuesOnly && node.dataset.type !== "issue" && node.dataset.hasIssue !== "true");
  });
}

function applyTransform() {
  mapStage.style.setProperty("--map-x", `${uiState.x}px`);
  mapStage.style.setProperty("--map-y", `${uiState.y}px`);
  mapStage.style.setProperty("--map-scale", uiState.scale);
  // What the node text is sized by: in steps (always rounded to the larger text), so a pinch does not lay out every card again on every frame.
  const textScale = String(Math.floor(uiState.scale * 20 + 1e-6) / 20);
  if (mapStage.style.getPropertyValue("--map-text-scale") !== textScale) mapStage.style.setProperty("--map-text-scale", textScale);
  const zoomLevel = uiState.scale < .68 ? "overview" : uiState.scale < .95 ? "context" : "detail";
  const zoomLabel = zoomLevel === "overview" ? "概覽" : zoomLevel === "context" ? "一般" : "細節";
  mapStage.dataset.zoomLevel = zoomLevel;
  mapStage.querySelectorAll(".event-node").forEach(node => {
    const overviewHidden = zoomLevel === "overview"
      && !node.matches(".is-current, .is-selected, [data-type='issue'], [data-type='milestone'], [data-type='cluster']");
    node.tabIndex = overviewHidden ? -1 : 0;
    if (overviewHidden) node.setAttribute("aria-hidden", "true");
    else node.removeAttribute("aria-hidden");
  });
  zoomValue.value = `${Math.round(uiState.scale * 100)}% · ${zoomLabel}`;
  zoomValue.textContent = zoomValue.value;
}

// The desktop may go down to what the former page zoom gave (.55 × .9). The phone never had that zoom: its map is laid out to fill the screen at .55, and smaller cards would only cut more names.
const compactMap = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)");
const minMapScale = () => compactMap.matches ? .55 : .5;
let mapCameraReady = false;
let mapCameraSize = null;
let mapAimPending = false;
let mapColumnsDrawn = 0;
let portfolioScroll = { page: 0, list: 0 };
// Pointer coordinates and DOMRects are visual pixels. Pan, scroll and CSS
// translations are stored in layout pixels. The page has no CSS zoom of its own, so this is 1 unless one is added.
function appLayoutScale() {
  return parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
}

function mapPoint(clientX, clientY) {
  const rect = mapViewport.getBoundingClientRect();
  const scale = appLayoutScale();
  return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
}

function resizeMapCamera() {
  const width = mapViewport.clientWidth, height = mapViewport.clientHeight;
  if (!width || !height) return;
  if (!mapCameraReady || mapAimPending) return aimMap();
  if (mapCameraSize) {
    uiState.x += (width - mapCameraSize.width) / 2;
    uiState.y += (height - mapCameraSize.height) / 2;
  }
  mapCameraSize = { width, height };
  applyTransform();
}

function fitMap() {
  const width = mapViewport.clientWidth, height = mapViewport.clientHeight;
  if (!width || !height) return;
  mapCameraReady = true;
  mapAimPending = false;
  mapCameraSize = { width, height };
  const scaleX = (width - 30) / topologyLayout.width;
  const scaleY = (height - 20) / topologyLayout.height;
  uiState.scale = Math.min(1, Math.max(minMapScale(), Math.min(scaleX, scaleY)));
  uiState.x = Math.max(10, (width - topologyLayout.width * uiState.scale) / 2);
  uiState.y = Math.max(2, (height - topologyLayout.height * uiState.scale) / 2);
  applyTransform();
}

// Point the camera at the picked case, or at everything. The filter can be set while the map is not on screen: then it waits until it is.
// Left as it was aimed: nobody has zoomed or dragged it since.
let mapAimed = null;
const mapUntouched = () => !mapAimed || ["scale", "x", "y"].every(key => Math.abs(uiState[key] - mapAimed[key]) < .01);
const noteAim = () => { mapAimed = { scale: uiState.scale, x: uiState.x, y: uiState.y }; };
function aimMap() { placeMap(); noteAim(); }
function placeMap() {
  const width = mapViewport.clientWidth, height = mapViewport.clientHeight;
  if (!width || !height) { mapAimPending = true; return; }
  const project = getProject(uiState.focusProjectId);
  if (!project) return fitMap();
  mapCameraReady = true;
  mapAimPending = false;
  mapCameraSize = { width, height };
  uiState.scale = Math.max(.78, uiState.scale);
  uiState.y = height / 2 - projectLaneY(project) * uiState.scale;
  applyTransform();
}

function setZoom(nextScale) {
  const rect = mapViewport.getBoundingClientRect();
  setZoomAt(nextScale, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function setZoomAt(nextScale, clientX, clientY) {
  const { x: pointerX, y: pointerY } = mapPoint(clientX, clientY);
  const previous = uiState.scale;
  const worldX = (pointerX - uiState.x) / previous;
  const worldY = (pointerY - uiState.y) / previous;
  uiState.scale = Math.min(1.6, Math.max(minMapScale(), nextScale));
  uiState.x = pointerX - worldX * uiState.scale;
  uiState.y = pointerY - worldY * uiState.scale;
  applyTransform();
}

function setView(view, { persistPreference = true } = {}) {
  const isMobile = window.innerWidth < 720;
  uiState.view = view;
  workspaceHeading.dataset.tab = view;
  if (persistPreference) {
    if (isMobile) uiState.mobilePreferredView = view;
    else uiState.preferredView = view;
  }
  const presentation = window.mobileWorkspace?.presentation();
  const showMap = view === "map" && (presentation ? presentation === "canvas" : !isMobile);
  const showMobileOverview = view === "map" && (presentation ? presentation === "tree" : isMobile);
  const showList = view === "list" || view === "mine" || view === "cases";
  workspaceHeading.hidden = view === "docs"; // 文件庫 has a head of its own (documents-ui.js)
  mapView.hidden = !showMap;
  mobileOverview.hidden = !showMobileOverview;
  listView.hidden = !showList;
  listView.classList.toggle("v-pg", view !== "list"); listView.setAttribute("aria-label", t(view === "mine" ? "page.mine" : view === "cases" ? "nav.cases" : "page.list"));
  appFrame.classList.toggle("is-my-work", view === "mine" && uiState.surface === "portfolio");
  appFrame.classList.toggle("empty-home", view === "mine" && !getPortfolioProjects().length);
  appFrame.classList.toggle("is-list-view", showList && uiState.surface === "portfolio");
  shell.sync(); // before the page is drawn: whether the side bar is folded decides how wide it is
  document.querySelector("#workspace-title").textContent = t("nav." + (portfolioViews.includes(view) ? view : "map"));
  syncCaseFilter();
  window.documentUI?.sync();
  if (showList) renderList();
  if (showMobileOverview) renderMobileOverview();
  window.mobileWorkspace?.sync();
  if (showMap) requestAnimationFrame(() => { if (mapView.hidden || uiState.surface !== "portfolio") return;
    const untouched = mapUntouched();
    if (untouched && window.mapColumns && mapColumnsDrawn !== mapColumns()) { renderTopology(); return aimMap(); } // room for two cases side by side, or no longer. Someone's own zoom and place stay.
    resizeMapCamera(); if (untouched) noteAim();
  });
}

function renderList() {
  const projects = uiState.focusProjectId ? topologyProjects.filter(project => project.id === uiState.focusProjectId) : topologyProjects;
  listView.innerHTML = `<div class="event-tree">${projects.map(project => {
    const snapshot = getProjectSnapshot(project);
    const nodes = getProjectNodes(project, true)
      .filter(node => node.type !== "cluster")
      .sort((a, b) => a.x - b.x);
    return `<details class="tree-project" open>
      <summary><strong>${escapeHTML(project.name)}</strong><span>${snapshot.progress}% / ${escapeHTML(snapshot.state)} / ${escapeHTML(snapshot.deadline.display)}</span></summary>
      <div class="tree-events">${nodes.length ? nodes.map(node => `
        <button class="tree-event" type="button" data-node-id="${escapeHTML(node.id)}" data-type="${escapeHTML(node.type)}">
          <time>${escapeHTML(node.date)}</time><strong>${escapeHTML(node.label)}</strong><small>${node.type === "issue" ? "問題" : node.type === "task" ? "任務" : node.current ? "目前" : "記錄"}</small>
        </button>`).join("") : `<div class="empty-state">這個案件目前沒有問題紀錄</div>`}</div>
    </details>`;
  }).join("")}</div>`;
}

function isOpenIssueNode(project, node) {
  if (node.type !== "issue") return false;
  const issueId = node.linkedRecordId || `issue-${node.id}`;
  return workspaceData[project.id]?.issues.some(issue => issue.id === issueId && issue.status === "open")
    || !workspaceData[project.id]?.issues.some(issue => issue.id === issueId);
}

function mobileNodeKind(project, node) {
  if (node.current) return "目前";
  if (node.type === "issue") return isOpenIssueNode(project, node) ? "待解決問題" : "已處理問題";
  if (node.type === "task") return node.taskStatus === "done" ? "已完成任務" : "任務";
  if (node.type === "milestone") return "里程碑";
  if (node.type === "decision") return "決策";
  return "進度";
}

function mobileProjectNodes(project) {
  const nodes = getProjectNodes(project, true)
    .filter(node => node.type !== "cluster")
    .sort((a, b) => a.x - b.x || String(a.id).localeCompare(String(b.id)));
  const relevant = [];
  const add = node => {
    if (node && !relevant.some(item => item.id === node.id)) relevant.push(node);
  };
  add(nodes.find(node => node.semanticMain));
  nodes.filter(node => node.current).forEach(add);
  nodes.filter(node => isOpenIssueNode(project, node)).slice(0, 2).forEach(add);
  nodes.filter(node => node.type === "task" && node.taskStatus !== "done").slice(0, 2).forEach(add);
  add([...nodes].reverse().find(node => node.type === "milestone"));
  nodes.filter(node => node.semanticMain).forEach(add);
  return relevant.sort((a, b) => a.x - b.x).slice(0, 6);
}

function renderMobileOverview() {
  if (!mobileOverview) return;
  const projects = uiState.focusProjectId
    ? topologyProjects.filter(project => project.id === uiState.focusProjectId)
    : topologyProjects;
  const totalIssues = topologyProjects.reduce((total, project) => total + getProjectSnapshot(project).openIssues.length, 0);
  const attentionCount = getAttentionCount();
  const modeLabel = uiState.focusProjectId ? "查看單一案件" : "全部案件";

  mobileOverview.innerHTML = `
    <div class="mobile-global-heading">
      <div><p class="mono">案件</p><h2>全局狀態</h2></div>
      <span>${escapeHTML(modeLabel)}</span>
    </div>
    <div class="mobile-global-metrics" aria-label="全局摘要">
      <span><b>${topologyProjects.length}</b> 案件</span>
      <span><b class="text-danger">${totalIssues}</b> 待解決問題</span>
      <button type="button" data-action="open-attention"><b class="text-warning">${attentionCount}</b> 需注意</button>
    </div>
    <p class="mobile-global-help">點案件可查看任務、問題和下一個期限。</p>
    <div class="mobile-project-paths">${projects.map(project => {
      const snapshot = getProjectSnapshot(project);
      const nodes = mobileProjectNodes(project);
      const currentNode = getProjectNodes(project, true).find(node => node.current)
        || getProjectNodes(project, true).filter(node => node.semanticMain).at(-1);
      const stateTone = snapshot.tone === "danger" ? "danger" : snapshot.tone === "warning" ? "warning" : snapshot.tone === "success" ? "success" : "neutral";
      const pathLabel = nodes.map(node => `${mobileNodeKind(project, node)}：${node.label}`).join("；") || "尚無路徑節點";
      return `<details class="mobile-path-project" data-mobile-project="${escapeHTML(project.id)}" data-tone="${stateTone}" ${uiState.mobileExpandedProjectId === project.id ? "open" : ""}>
        <summary>
          <span class="mobile-path-title"><strong>${escapeHTML(project.name)}</strong><small>${escapeHTML(snapshot.state)}</small></span>
          <span class="mobile-path-progress"><span><i style="width:${Math.max(2, snapshot.progress)}%"></i></span><b class="mono">${snapshot.progress}%</b></span>
          <span class="mobile-mini-path" role="img" aria-label="${escapeHTML(pathLabel)}">
            <i class="mobile-mini-line" aria-hidden="true"></i>
            ${nodes.map((node, index) => `<i class="mobile-mini-node" data-type="${escapeHTML(node.type)}" data-current="${node.current ? "true" : "false"}" data-open-issue="${isOpenIssueNode(project, node) ? "true" : "false"}" style="--path-position:${nodes.length === 1 ? 50 : 7 + index / (nodes.length - 1) * 86}%" aria-hidden="true"></i>`).join("")}
          </span>
          <span class="mobile-path-now"><small>目前</small><strong>${escapeHTML(currentNode?.label || snapshot.currentTask?.title || "等待下一步")}</strong><time>${escapeHTML(snapshot.deadline.short)}</time></span>
        </summary>
        <div class="mobile-path-detail">
          <div class="mobile-path-facts">
            <span><small>任務</small><b>${snapshot.completed}/${workspaceData[project.id].tasks.length} 完成</b></span>
            <span><small>問題</small><b class="${snapshot.openIssues.length ? "text-danger" : "text-success"}">${snapshot.openIssues.length} 未解</b></span>
            <span><small>案件期限</small><b>${escapeHTML(snapshot.deadline.display)}</b></span>
          </div>
          <div class="mobile-path-events">${nodes.length ? nodes.map(node => `
            <button type="button" data-node-id="${escapeHTML(node.id)}" data-type="${escapeHTML(node.type)}">
              <time>${escapeHTML(node.date || "未排定")}</time>
              <span><strong>${escapeHTML(node.label)}</strong><small>${escapeHTML(mobileNodeKind(project, node))}</small></span>
            </button>`).join("") : `<div class="empty-state">這個檢視下沒有可顯示的節點。</div>`}</div>
          <button class="mobile-enter-project" type="button" data-open-project="${escapeHTML(project.id)}">進入案件工作區</button>
        </div>
      </details>`;
    }).join("")}</div>`;
}

function openClusterInspector(project, cluster) {
  const allNodes = getProjectNodes(project, true);
  const clusteredNodes = (cluster.clusterNodeIds || [])
    .map(nodeId => allNodes.find(node => node.id === nodeId))
    .filter(Boolean);
  inspector.setAttribute("aria-label", `${project.name} ${cluster.date} 同日項目`);
  inspectorTrigger = document.activeElement;
  inspectorTriggerNodeId = cluster.id;
  uiState.selectedNodeId = cluster.id;
  history.replaceState(null, "", `#node=${cluster.id}`);
  inspectorContent.innerHTML = `
    <p class="inspector-project">${escapeHTML(project.name)} / 日期群組</p>
    <h2 class="inspector-title">${escapeHTML(cluster.date)} 的完整內容</h2>
    <div class="inspector-meta"><span>${clusteredNodes.length} 個項目</span><span>${cluster.clusterHiddenCount || 0} 個已收合</span></div>
    <section class="inspector-section"><h3>同日紀錄</h3><p>請選擇要查看的紀錄。</p></section>
    <div class="attention-list cluster-list">${clusteredNodes.map(node => `
      <button class="attention-row cluster-row" type="button" data-node-id="${escapeHTML(node.id)}">
        <span class="attention-kind">${node.type === "issue" ? "問題" : node.type === "task" ? "任務" : node.type === "decision" ? "決策" : "記錄"}</span>
        <strong>${escapeHTML(node.label)}</strong>
        <small>${escapeHTML(node.date)} · 點擊查看完整紀錄</small>
      </button>`).join("")}</div>
    <div class="inspector-actions"><button class="primary-action" type="button" data-open-project="${project.id}">進入案件工作區</button></div>`;
  inspector.classList.add("is-open");
  inspector.setAttribute("aria-hidden", "false");
  inspector.inert = false;
  renderTopology();
  requestAnimationFrame(() => inspector.querySelector(".inspector-close")?.focus());
}

function openInspector(nodeId) {
  const found = getNode(nodeId);
  if (!found) return;
  const { project, node } = found;
  if (node.type === "cluster") return openClusterInspector(project, node);
  inspector.setAttribute("aria-label", `${project.name} 節點詳細資料`);
  inspectorTrigger = document.activeElement;
  inspectorTriggerNodeId = node.topologyHidden && node.topologyClusterId ? node.topologyClusterId : nodeId;
  uiState.selectedNodeId = nodeId;
  history.replaceState(null, "", `#node=${nodeId}`);
  const snapshot = getProjectSnapshot(project);
  const issueRecord = node.type === "issue" ? workspaceData[project.id]?.issues.find(issue => issue.id === (node.linkedRecordId || `issue-${node.id}`)) : null;
  const issueTask = issueRecord ? getIssueTask(workspaceData[project.id], issueRecord) : null;
  const decisionRecord = node.type === "decision" ? workspaceData[project.id]?.decisions.find(decision => decision.id === node.linkedRecordId) : null;
  const decisionIssue = decisionRecord?.issueId ? workspaceData[project.id]?.issues.find(issue => issue.id === decisionRecord.issueId) : null;
  const taskRecord = node.type === "task" && node.linkedTaskId ? workspaceData[project.id]?.tasks.find(task => task.id === node.linkedTaskId) : null;
  const evidenceOwner = issueRecord ? { type: "issue", id: issueRecord.id } : taskRecord ? { type: "task", id: taskRecord.id } : null;
  const relatedEvidence = evidenceOwner ? workspaceData[project.id].files.filter(file => file.linkedType === evidenceOwner.type && file.linkedId === evidenceOwner.id) : [];
  const nodeDecision = issueRecord?.resolution || issueRecord?.response || node.decision;
  const nodeNext = issueRecord?.next || node.next;
  inspectorContent.innerHTML = `
    <p class="inspector-project">${escapeHTML(project.name)} / ${snapshot.progress}%</p>
    <h2 class="inspector-title">${escapeHTML(node.label)}</h2>
    <div class="inspector-meta"><span>${escapeHTML(node.date)}</span><span class="${node.type === "issue" ? "is-issue" : ""}">${node.type === "issue" ? "問題節點" : node.type === "decision" ? "決策節點" : node.type === "milestone" ? "里程碑" : "任務事件"}</span>${node.current ? "<span>目前位置</span>" : ""}</div>
    <section class="inspector-section"><h3>事件摘要</h3><p class="strong-copy">${escapeHTML(node.summary)}</p></section>
    <section class="inspector-section"><h3>辦理情形</h3><p>${escapeHTML(node.action)}</p></section>
    ${issueRecord ? `<section class="inspector-section"><h3>問題範圍</h3><p>${escapeHTML(issueContextLabel(workspaceData[project.id], issueRecord))}</p></section>` : ""}
    ${decisionIssue ? `<section class="inspector-section"><h3>回應的問題</h3><p>${escapeHTML(decisionIssue.title)}</p></section>` : ""}
    <section class="inspector-section"><h3>${issueRecord?.resolution ? "處理結果" : "當時的決定"}</h3><p>${escapeHTML(nodeDecision)}</p></section>
    <section class="inspector-section"><h3>下一步</h3><p>${escapeHTML(nodeNext)}</p></section>
    <section class="inspector-section"><h3>相關資料</h3><p>${escapeHTML(node.evidence)}</p></section>
    <div class="inspector-actions"><button type="button" data-focus-project="${project.id}">只看這個案件</button>${issueTask ? `<button type="button" data-open-project-tab="board" data-project-id="${project.id}" data-record-id="${escapeHTML(issueTask.id)}">相關任務</button>` : ""}${relatedEvidence.length ? `<button type="button" data-open-project-tab="files" data-project-id="${project.id}" data-record-id="${escapeHTML(relatedEvidence[0].id)}">相關資料 ${relatedEvidence.length}</button>` : ""}<button class="primary-action" type="button" ${issueRecord || decisionIssue ? `data-open-project-tab="records" data-project-id="${project.id}" data-record-id="${escapeHTML(issueRecord?.id || decisionIssue.id)}"` : taskRecord ? `data-open-project-tab="board" data-project-id="${project.id}" data-record-id="${escapeHTML(taskRecord.id)}"` : `data-open-project="${project.id}"`}>${issueRecord || decisionIssue ? "開啟處理紀錄" : taskRecord ? "開啟這項任務" : "進入案件工作區"}</button></div>`;
  inspector.classList.add("is-open");
  inspector.setAttribute("aria-hidden", "false");
  inspector.inert = false;
  renderTopology();
  requestAnimationFrame(() => inspector.querySelector(".inspector-close")?.focus());
}

function closeInspector() {
  const wasNodeInspector = Boolean(uiState.selectedNodeId);
  inspector.classList.remove("is-open");
  inspector.setAttribute("aria-hidden", "true");
  inspector.inert = true;
  uiState.selectedNodeId = null;
  if (uiState.surface === "portfolio" && wasNodeInspector) history.replaceState(...portfolioEntry());
  renderTopology();
  if (uiState.surface === "portfolio") {
    renderList();
    renderMobileOverview();
  }
  const restoredTrigger = inspectorTrigger instanceof HTMLElement && inspectorTrigger.isConnected
    ? inspectorTrigger
    : inspectorTrigger?.matches?.(".d-now-figure") ? listView.querySelector(".d-now-figure") // the page was drawn again meanwhile
    : document.querySelector(`[data-node-id="${inspectorTriggerNodeId}"]`);
  if (restoredTrigger?.getClientRects().length || !shell.desk) restoredTrigger?.focus();
  else shell.side.querySelector("[aria-current]")?.focus(); // 今日 is not in the side bar on 我的任務: the page one is on, then
}

function getAttentionItems() {
  const items = [];
  topologyProjects.forEach(project => {
    const data = workspaceData[project.id];
    const projectDeadline = getProjectDeadline(project);
    if (getProjectSnapshot(project).lifecycle === "active" && ["overdue", "today", "soon"].includes(projectDeadline.state)) {
      items.push({
        priority: projectDeadline.state === "overdue" ? 0 : 1,
        dueAt: projectDeadline.dueAt,
        days: projectDeadline.days,
        late: projectDeadline.state === "overdue",
        projectId: project.id,
        tab: "overview",
        type: "case", kind: t(projectDeadline.state === "overdue" ? "case.overdue" : "case.dueKind"),
        title: projectDeadline.label,
        context: projectDeadline.both
      });
    }
    data.issues.filter(issue => issue.status === "open").forEach(issue => items.push({
      priority: 0,
      dueAt: 0,
      projectId: project.id,
      tab: "records",
      recordId: issue.id,
      type: "issue", kind: t("state.issue"),
      title: issue.title,
      context: [issueContextLabel(data, issue), i18n.constant(issue.next || issue.detail)].filter(Boolean).join(" / ")
    }));
    // Task items (late, due soon, waiting on me, sent for review) come from the one list the home screen also reads; see delivery.js.
  });
  return items.sort((a, b) => a.priority - b.priority || a.dueAt - b.dueAt || a.projectId.localeCompare(b.projectId));
}

// The one count behind the 「今日要處理 N」 entry and the panel's own summary, so the two can never disagree.
function getAttentionCount() { return getAttentionItems().length; }

// The two panels behind the top counts share one way in and out: the button toggles its own panel, Esc closes it, and focus goes back to the button.
function showCountPanel(name, html, trigger) {
  if (openPanel() === name && trigger?.matches("#today-count, #issue-count, .d-now-figure")) return closeInspector();
  inspector.setAttribute("aria-label", t("panel." + name)); inspector.dataset.panel = name;
  inspectorTrigger = trigger && !trigger.closest("dialog") ? trigger : document.activeElement;
  inspectorTriggerNodeId = null;
  uiState.selectedNodeId = null;
  if (uiState.surface === "portfolio") history.replaceState(...portfolioEntry());
  inspectorContent.innerHTML = shownPanelHTML = html;
  inspector.classList.add("is-open");
  inspector.setAttribute("aria-hidden", "false");
  inspector.inert = false;
  inspector.scrollTop = 0;
  requestAnimationFrame(() => inspector.querySelector(".inspector-close")?.focus());
}
const panelScope = () => {
  const focused = uiState.focusProjectId && getProject(uiState.focusProjectId);
  return focused ? `<p class="panel-scope">${tx("panel.only", { name: focused.name })} <button type="button" class="d-action" data-action="clear-focus">${t("panel.showAll")}</button></p>` : `<p class="inspector-project">${t("panel.all")}</p>`;
};

// Rows: exactly deliveryModel.todayCount().items, in the words and order of home 「輪到我」. What is dated within a week, or worth a look but not counted, follows in quieter sections.
// i18n:start
function todayPanelHTML() {
  const today = deliveryModel.todayCount(uiState.focusProjectId).items;
  const { week, other } = deliveryModel.beyondToday(uiState.focusProjectId);
  const row = item => {
    const target = item.appointmentId || item.requestId || item.milestoneId;
    const work = item.recordId ?? item.taskId ?? "";
    const navigation = target ? `data-delivery-action="${item.appointmentId ? "appointment" : item.requestId ? "open-request" : "open-milestone"}" data-project="${escapeHTML(item.projectId)}" data-work="${escapeHTML(work)}" data-item="${escapeHTML(target)}"` : `data-open-project-tab="${item.tab || "board"}" data-project-id="${escapeHTML(item.projectId)}" ${work ? `data-record-id="${escapeHTML(work)}"` : ""}`;
    // A label of two parts takes two lines of its own column, the date above what to do or whom one waits for; read out, 「·」 still parts them.
    const label = String(item.tag || item.kind).split(" · ").map((part, index) => `<span>${index ? '<i class="visually-hidden">· </i>' : ""}${escapeHTML(part)}</span>`).join(" ");
    const kind = item.mark || (item.late ? "late" : "");
    return `<button class="attention-row" type="button" ${navigation}>
        <span class="attention-kind v-tg${item.tone ? " " + item.tone : ""}"${kind ? ` data-kind="${kind}"` : ""} data-tier="${item.tier || (item.late ? "urgent" : "normal")}">${stateIcon(kind)}${label}</span>
        <strong>${escapeHTML(item.heading || item.title)}</strong>
        <small>${escapeHTML(item.note || [getProject(item.projectId)?.name, item.context].filter(Boolean).join(" · "))}</small>
      </button>`;
  };
  const more = (id, title, items) => items.length ? `<section class="attention-more" data-panel-section="${id}" aria-labelledby="panel-${id}"><h3 id="panel-${id}">${title} <small>${items.length}</small></h3><div class="attention-list">${items.map(row).join("")}</div></section>` : "";
  return `
    ${panelScope()}<h2 class="inspector-title">${t("panel.today")}</h2>
    ${today.length ? `<div class="attention-summary">${t("panel.todaySum", { n: today.length, cases: new Set(today.map(item => item.projectId)).size })}</div>` : `<div class="attention-summary is-zero"><strong>0</strong></div>`}
    <div class="attention-list" data-panel-section="today">${today.map(row).join("") || emptyLine(t(week.length ? "panel.noneButWeek" : "panel.none"))}</div>
    ${more("week", t("panel.week"), week)}${more("other", t("panel.other"), other)}
    <div class="inspector-actions"><button type="button" data-action="open-command">${t("panel.search")}</button></div>`;
}
function openAttentionPanel(trigger) { showCountPanel(TODAY_PANEL, todayPanelHTML(), trigger); }

function issuesPanelHTML() {
  const rows = deliveryModel.openIssues(uiState.focusProjectId), delivered = deliveryModel.deliveredIssues(uiState.focusProjectId);
  const row = ({ project, issue }) => `<button class="attention-row" type="button" data-open-issues-project="${escapeHTML(project.id)}">
        ${stateTag("issue", t("state.issue"), "attention-kind")}
        <strong>${escapeHTML(issue.title || issue.name || t("panel.unnamed"))}</strong>
        <small>${escapeHTML(project.name)}</small>
      </button>`;
  return `
    ${panelScope()}<h2 class="inspector-title">${t("panel.issues")}</h2>
    <div class="attention-summary${rows.length ? "" : " is-zero"}">${rows.length ? t("panel.issueSum", { n: rows.length }) : "<strong>0</strong>"}</div>
    <div class="attention-list" data-panel-section="issues">${rows.map(row).join("") || emptyLine(t("panel.noIssues"), uiState.surface === "project" && workspaceData[uiState.projectId]?.lifecycle !== "archived" ? `<button type="button" class="d-action" data-action="open-capture" data-capture-kind="issue">${t("rec.addIssue")}</button>` : "")}</div>
    ${delivered.length ? `<details class="attention-more delivered-issues" data-panel-section="delivered"><summary>${t("panel.delivered", { n: delivered.length })}</summary><div class="attention-list">${delivered.map(row).join("")}</div></details>` : ""}`;
}
function openIssuesPanel(trigger) { showCountPanel(ISSUES_PANEL, issuesPanelHTML(), trigger); }

// i18n:end
function openCapturePicker() {
  inspector.setAttribute("aria-label", t("panel.pickCaseLabel")); inspector.dataset.panel = "";
  inspectorTrigger = document.activeElement;
  inspectorTriggerNodeId = null;
  uiState.selectedNodeId = null;
  if (uiState.surface === "portfolio") history.replaceState(...portfolioEntry());
  const rows = topologyProjects.map(project => {
    const snapshot = getProjectSnapshot(project);
    return `<button class="attention-row" type="button" data-capture-project="${project.id}">
      ${snapshot.openIssues.length ? stateTag("issue", t("count.issues", { n: snapshot.openIssues.length }), "attention-kind") : `<span class="attention-kind v-tg" data-tier="normal"><span>${t("find.case")}</span></span>`}
      <strong>${escapeHTML(project.name)}</strong>
      <small>${escapeHTML(snapshot.state)} / ${snapshot.progress}% / ${escapeHTML(snapshot.deadline.display)}</small>
    </button>`;
  }).join("");
  inspectorContent.innerHTML = `
    <h2 class="inspector-title">${t("panel.pickCase")}</h2>
    <section class="inspector-section"><p>${t("panel.pickCaseText")}</p></section>
    <div class="attention-list">${rows}</div>`;
  inspector.classList.add("is-open");
  inspector.setAttribute("aria-hidden", "false");
  inspector.inert = false;
  requestAnimationFrame(() => inspector.querySelector(".attention-row")?.focus());
}

function clearProjectFocus() {
  const inPanel = inspectorContent.contains(document.activeElement), inHeading = caseFilter.contains(document.activeElement);
  setCaseFilter(null);
  // The button that was pressed is gone: keep the keyboard where the person was.
  if (inPanel && openPanelName()) inspector.querySelector(".inspector-close").focus();
  else if (inHeading) (caseFilter.hidden ? todayCountButton() : caseFilterSelect)?.focus();
  showToast(t("say.showingAll"));
}

function chooseCaptureProject(projectId) {
  if (!getProject(projectId)) return;
  openProjectRoom(projectId, "overview");
  requestAnimationFrame(() => openCaptureDialog("note"));
}

function focusProject(projectId) { setCaseFilter(uiState.focusProjectId === projectId ? null : projectId); }

// 顯示全圖: everything back in view, with no node picked and no panel open. The picked case stays picked; 顯示全部案件 is what clears it.
function showWholeMap() {
  const wasNodeInspector = Boolean(uiState.selectedNodeId);
  uiState.selectedNodeId = null;
  inspector.classList.remove("is-open");
  inspector.setAttribute("aria-hidden", "true");
  inspector.inert = true;
  if (wasNodeInspector) { history.replaceState(...portfolioEntry()); renderTopology(); }
  fitMap(); noteAim();
}

// The four pages of the side bar, from a case or task page too. Each is an entry of its own: 返回 goes to the page before, and the address opens it again.
function openPortfolioView(view) {
  const inside = uiState.surface !== "portfolio";
  if (!inside && view === uiState.view) return setView(view);
  if (!inside) portfolioScroll = { page: window.scrollY, list: listView.scrollTop };
  history.replaceState({ ...history.state, ...(inside ? { returnScroll: { page: window.scrollY, room: projectRoomContent.scrollTop, child: uiState.focusRecordId || "" } } : { view: uiState.view, viewScroll: portfolioScroll }) }, "");
  if (inside && openPanelName()) closeInspector();
  uiState.preferredView = view; portfolioScroll = { page: 0, list: 0 };
  // A file added in 文件庫 goes to the case or task one came from; the page says so, and the entry remembers it.
  history.pushState({ surface: "portfolio", view, ...(view === "docs" && { docs: { context: workspaceManager.fileContext() } }) }, "", "#view=" + view);
  if (inside) showPortfolioSurface(); else { setView(view); listView.scrollTop = 0; }
}
// The address of the page itself, when what lay on it (a picked node, a panel) is gone.
const portfolioEntry = () => [{ surface: "portfolio", view: uiState.view }, "", portfolioViews.includes(uiState.view) && uiState.view !== "mine" ? "#view=" + uiState.view : location.pathname + location.search];

// ---- 變更怎麼記、怎麼讀. A record keeps every change it made as { name, from, to } (`changes`); its text says the same as 「期限 12/20 → 12/25」. On the screen
// only those pieces are put into words, by the language file. An arrow someone typed (a title, a name, a note) is theirs and stays as it is.
const changeText = ({ name = "", from, to }) => `${name ? name + " " : ""}${from} → ${to}`;
const changed = (name, from, to) => from === to ? null : { text: changeText({ name, from, to }), piece: { change: { ...(name && { name }), from, to } }, more: { changes: [{ ...(name && { name }), from, to }] } };
const allChanges = (...list) => { const kept = list.filter(Boolean); return Object.assign({}, ...kept.map(item => item.more), { changes: kept.flatMap(item => item.more.changes) }); };
// ---- 系統寫的紀錄存「哪一句＋參數」，不存某一種語言的句子。A title or a detail is made of pieces:
//   "…"            what a person typed (a name, a note): shown as it is, in every language
//   said(key, {…}) a sentence of ours: the key of lang/*.js and what goes into it (again pieces)
//   onDay(value)   a day, with or without a time: written the way of the language
//   { change }     one of the changes above;  listOf([…], by)  several, put together by the language's comma, semicolon …
// The entry keeps the pieces in `said`, and beside them the same in Chinese (`title`, `detail`): for backups read by an older version, and for what compares records.
const said = (key, params) => ({ key, ...(params && { params }) }), onDay = day => day ? { day } : "", listOf = (list, by = "comma") => ({ list: list.filter(Boolean), by });
// i18n:start
const systemWord = value => /^(?:未排定|未填|自行準備|我|未開始|待處理|進行中|待核對|已完成|已取消|一般|中優先|高優先|\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?)$/.test(value) ? i18n.stored(value) : value; // i18n-data: the values of our own a change can have; a name someone typed stays
const changeSaid = change => t(change.name ? "change.named" : "change.plain", { name: i18n.stored(change.name), from: systemWord(change.from), to: systemWord(change.to) });
const between = by => ({ comma: t("list.comma"), semicolon: t("list.semicolon"), dot: " · ", slash: " / " })[by] ?? " · ";
function put(piece, own) { // own: in Chinese, for the record; else on the screen
  if (piece === null || piece === undefined || piece === false) return "";
  if (typeof piece !== "object") return piece;
  if (piece.day) return own ? piece.day : i18n.stored(piece.day);
  if (piece.change) return own ? changeText(piece.change) : changeSaid(piece.change);
  if (Array.isArray(piece.list)) { // what is said beside, in brackets, follows without a dot
    return piece.list.map(item => [put(item, own), !own && item?.key === "log.aside"]).filter(([words]) => words !== "").reduce((all, [words, aside], i) => all + (!i ? "" : aside ? t("list.beforeAside") : between(piece.by)) + words, "");
  }
  if (typeof piece.key !== "string" || !i18n.has(piece.key)) throw new Error("Not a sentence of ours: " + piece.key);
  return t(piece.key, Object.fromEntries(Object.entries(piece.params || {}).map(([name, value]) => [name, put(value, own)])));
}
// i18n:end
const meName = name => name === "本機使用者" ? i18n.stored(name) : i18n.isAny(name, "common.me") ? t("common.me") : name; // i18n-data: 我 is kept, whatever the language; one round of saves kept the word of that moment
// How a task was finished: our own words by their key, what someone typed as it is.
const completionWords = task => task.completionSaid ? String(put(task.completionSaid)) : task.completionNote || "";
const pieces = value => (Array.isArray(value) ? value : [value]).filter(Boolean);
const inOwnWords = value => i18n.inRecord(() => put(Array.isArray(value) ? listOf(value, "dot") : value, true));
// { title, detail, said }: what goes into an entry.
function recordText(title, detail = "") {
  const parts = pieces(detail);
  return { title: String(inOwnWords(title)), detail: String(inOwnWords(parts)), said: { title, detail: parts } };
}
// Records from before `changes`: only what the tool itself could have written is told apart, by its own names and dates. Anything else is left alone.
const oldChangeForms = (() => {
  const day = "(?:未排定|\\d{4}-\\d{2}-\\d{2}(?: \\d{2}:\\d{2})?)", state = "(?:未開始|待處理|進行中|待核對|已完成|已取消)", rank = "(?:一般|中優先|高優先)";
  return [`(?:(期限|交件日|交付日|清單期限) )?(${day}) → (${day})`, `()(${state}) → (${state})`, `(優先順序) (${rank}) → (${rank})`].map(form => new RegExp("^" + form + "$"));
})();
function oldChanges(item, field) {
  const text = String(item[field] ?? ""), one = piece => piece.split(" → ").length === 2;
  const whole = (name, piece) => { const [from, to] = piece.split(" → "); return { name, from, to }; };
  if (field === "detail" && item.title === "案件改名") return one(text) ? [whole("", text)] : [];
  return text.split(/ · |；|（|）/).flatMap((piece, index) => {
    for (const form of oldChangeForms) { const found = piece.match(form); if (found) return [{ name: found[1] || "", from: found[2], to: found[3] }]; }
    if (field !== "detail" || !one(piece)) return [];
    if (!index && ["改派任務", "改派工作", "設定指派"].includes(item.title)) return [whole("", piece)];
    const name = item.title === "更新清單設定" && ["清單名稱", "送出對象"].find(label => piece.startsWith(label + " "));
    return name ? [whole(name, piece.slice(name.length + 1))] : [];
  });
}
const changesIn = (item, field) => item.changes || oldChanges(item, field);
function recordWords(item, field) {
  if (item?.said && field in item.said) try { return String(put(Array.isArray(item.said[field]) ? listOf(item.said[field], "dot") : item.said[field])); } catch (error) { console.warn(error); } // a backup from a newer version: its Chinese is there
  const text = String(item?.[field] ?? ""); if (!text.includes(" → ")) return i18n.stored(text);
  const parts = [text]; // even: still as written; odd: said
  for (const change of changesIn(item, field)) {
    const form = new RegExp("(^| · |；|（)" + changeText(change).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?= · |；|）|$)");
    for (let i = 0; i < parts.length; i += 2) {
      const found = form.exec(parts[i]); if (!found) continue;
      const start = found.index + found[1].length; parts.splice(i, 1, parts[i].slice(0, start), changeSaid(change), parts[i].slice(found.index + found[0].length)); break;
    }
  }
  return parts.map((part, index) => index % 2 ? part : i18n.stored(part).replace(/ · ([（(])$/, (all, open) => index < parts.length - 1 ? t("list.beforeAside") + open : all)).join("");
}
function escapeHTML(value = "") {
  return String(value).replace(/[&<>'"]/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    "\"": "&quot;"
  })[character]);
}

function getProject(projectId) {
  return topologyProjects.find(project => project.id === projectId);
}

function currentDateLabel() {
  return localISODate();
}

function kindLabel(kind) {
  return t("rec." + (["issue", "decision", "task"].includes(kind) ? kind : "note"));
}

function getIssueTask(data, issue) {
  return issue?.taskId ? data.tasks.find(task => task.id === issue.taskId) : null;
}

function issueContextPieces(data, issue) {
  const task = getIssueTask(data, issue);
  return listOf([task ? said("rec.taskIs", { name: task.title }) : said("rec.whole"), said(issue?.impact === "project" ? "rec.hitsCase" : task ? "rec.hitsTask" : "rec.ofCase")], "dot");
}
const issueContextLabel = (data, issue) => put(issueContextPieces(data, issue));

function evidencePlace(data, file) {
  if (file.linkedType === "task") {
    const task = data.tasks.find(item => item.id === file.linkedId);
    return task ? said("rec.taskIs", { name: task.title }) : said("rec.taskGone");
  }
  if (file.linkedType === "issue") {
    const issue = data.issues.find(item => item.id === file.linkedId);
    return issue ? said("rec.issueIs", { name: issue.title }) : said("rec.issueGone");
  }
  return said("rec.whole");
}
function evidenceContextLabel(data, file) { return put(evidencePlace(data, file)); }

function resolveEvidenceTarget(data, target = { kind: "project", id: null }) {
  const validTask = target.kind === "task" && data.tasks.some(task => task.id === target.id);
  const validIssue = target.kind === "issue" && data.issues.some(issue => issue.id === target.id);
  return {
    linkedType: validTask ? "task" : validIssue ? "issue" : "project",
    linkedId: validTask || validIssue ? target.id : ""
  };
}

function normalizeExternalUrl(value = "") {
  const input = String(value).trim();
  if (!input) return "";
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`;
  try {
    const url = new URL(candidate);
    return new Set(["http:", "https:"]).has(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function createNextTaskFromRecord(data, { title, sourceIssueId = "", sourceDecisionId = "", sourceTaskId = "" }) {
  const nextTitle = String(title || "").trim();
  if (!nextTitle) return null;
  const task = {
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: nextTitle,
    detail: "", // where it came from is in sourceDecisionId／sourceTaskId, not in words of ours in a field a person writes in
    due: "",
    dueTime: "",
    priority: "normal",
    status: "queue",
    sourceIssueId,
    sourceDecisionId,
    sourceTaskId
  };
  if (data.deliveryModelVersion) {
    task.parentId = data.issues.find(issue => issue.id === sourceIssueId)?.taskId || sourceTaskId || "";
    task.required = true;
  }
  data.tasks.push(task);
  return task;
}

function openProjectRoom(projectId, tab = "overview", pushRoute = true, focusRecordId = "", listOrigin = null, timelineOrigin = null) {
  const project = getProject(projectId);
  if (!project) return;
  const isAlreadyProjectDepth = uiState.surface === "project";
  const sameCase = isAlreadyProjectDepth && uiState.projectId === projectId;
  const targetWork = tab === "board" && workspaceData[projectId]?.tasks.find(work => work.id === focusRecordId);
  const drilling = pushRoute && sameCase && targetWork && (listOrigin ||
    targetWork.parentId === uiState.focusRecordId && uiState.projectTab === "board" ||
    !uiState.focusRecordId && ["overview", "timeline", "board"].includes(uiState.projectTab)
  );
  const previous = { tab: uiState.projectTab, work: uiState.focusRecordId || "", listOrigin, timelineOrigin };
  if (drilling || timelineOrigin) {
    history.replaceState({ ...history.state, returnScroll: { page: scrollY, room: projectRoomContent.scrollTop, child: focusRecordId, listOrigin, timelineOrigin } }, "");
  }
  if (uiState.surface === "portfolio") portfolioScroll = { page: window.scrollY, list: listView.scrollTop };
  // The entry one leaves says which page it was: from the case one may go on to another page, and 返回 twice must not show that one here.
  if (pushRoute && uiState.surface === "portfolio" && shell.desk && !history.state?.view) history.replaceState({ ...history.state, surface: "portfolio", view: uiState.view }, "");
  const allowedTabs = new Set(["overview", "timeline", "board", "records", "files", "activity"]);
  if (!allowedTabs.has(tab)) tab = "overview";
  uiState.surface = "project";
  uiState.projectId = projectId;
  uiState.projectTab = tab;
  uiState.focusRecordId = focusRecordId;
  window.settingsWindow?.close();
  mapView.hidden = true;
  mobileOverview.hidden = true;
  listView.hidden = true;
  workspaceHeading.hidden = true;
  projectRoom.hidden = false;
  workspace.classList.add("is-project-depth");
  appFrame.classList.add("is-project-depth");
  shell.sync(); window.documentUI?.sync();
  appFrame.classList.remove("is-list-view", "is-my-work", "empty-home");
  inspector.classList.remove("is-open");
  inspector.setAttribute("aria-hidden", "true");
  inspector.inert = true;
  const recordRoute = focusRecordId ? `&record=${encodeURIComponent(focusRecordId)}` : "";
  if (pushRoute) {
    const oldDepth = history.state?.projectDepth ?? (history.state?.returnToPortfolio ? 1 : 0);
    const state = { surface: "project", projectId, returnToPortfolio: !isAlreadyProjectDepth || Boolean(history.state?.returnToPortfolio),
      projectDepth: isAlreadyProjectDepth ? oldDepth + (drilling ? 1 : 0) : 1, fromWork: drilling || timelineOrigin ? previous : null };

    const route = `#project=${projectId}&tab=${tab}${recordRoute}`;
    if (isAlreadyProjectDepth && !drilling) history.replaceState(state, "", route);
    else history.pushState(state, "", route);
  }
  renderProjectRoom();
  if (!sameCase && !focusRecordId) {
    projectRoomContent.scrollTop = 0;
    projectRoom.scrollTop = 0;
    window.scrollTo({top:0, behavior:"instant"});
  }
  requestAnimationFrame(() => {
    if (focusRecordId) focusProjectRecord(focusRecordId);
    else projectRoom.querySelector("h1")?.focus?.();
  });
}

function showPortfolioSurface() {
  uiState.surface = "portfolio";
  uiState.projectId = null;
  uiState.view = window.innerWidth < 720 ? uiState.mobilePreferredView : uiState.preferredView; shell.sync(); // first: how wide the page is decides how the map is laid out
  projectRoom.hidden = true;
  workspaceHeading.hidden = false;
  workspace.classList.remove("is-project-depth");
  appFrame.classList.remove("is-project-depth");
  renderTopology();
  renderList();
  renderMobileOverview();
  setView(window.innerWidth < 720 ? uiState.mobilePreferredView : uiState.preferredView, { persistPreference: false });
  requestAnimationFrame(() => { if (uiState.surface === "portfolio") { window.scrollTo({ top: portfolioScroll.page, behavior: "instant" }); listView.scrollTop = portfolioScroll.list; } });
}

function leaveProjectRoom() {
  if (!(history.state?.surface === "project" && history.state?.returnToPortfolio && goBack(history.state.projectDepth || 1))) {
    history.replaceState(...portfolioEntry());
    showPortfolioSurface();
  }
}

function setProjectTab(tab, updateRoute = true) {
  uiState.projectTab = tab;
  uiState.focusRecordId = null;
  renderProjectRoom();
  if (updateRoute) history.replaceState({ projectDepth: history.state?.projectDepth, surface: "project", projectId: uiState.projectId, returnToPortfolio: Boolean(history.state?.returnToPortfolio) }, "", `#project=${uiState.projectId}&tab=${tab}`);
  requestAnimationFrame(() => projectTabs.querySelector(`[data-project-tab="${tab}"]`)?.focus());
}

function focusProjectRecord(recordId) {
  const target = projectRoomContent.querySelector(`[data-record-target="${CSS.escape(recordId)}"]`);
  if (!target) return projectRoom.querySelector("h1")?.focus?.();
  target.setAttribute("tabindex", "-1");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const roomRect = projectRoomContent.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  if (projectRoomContent.scrollHeight > projectRoomContent.clientHeight) {
    projectRoomContent.scrollTo({ top: projectRoomContent.scrollTop + (targetRect.top - roomRect.top - roomRect.height / 2 + targetRect.height / 2) / appLayoutScale(), behavior: reducedMotion ? "auto" : "smooth" });
  } else {
    window.scrollTo({ top: window.scrollY + targetRect.top - 120, behavior: reducedMotion ? "auto" : "smooth" });
  }
  target.focus({ preventScroll: true });
  target.classList.add("is-targeted");
  window.setTimeout(() => target.classList.remove("is-targeted"), 1800);
}

// Drawn, never typed (icons.js): a typed arrow or dots come out of whatever font the device has.
const backIcon = ic("back"), openIcon = ic("go"), foldIcon = ic("down");
const moreIcon = ic("more");
// i18n:start
// The head of a case (DESIGN-SYSTEM-v2 第 8 節): the line every page has (way back, 案件 / name, what one does to the whole case), then the summary (交付目標 and the states at the
// left, what is late and how long is left at the right), then the tabs. It is the same on every tab, so the tabs never jump. delivery.js fills the summary; a task has a head of its own.
function renderProjectRoom() {
  const project = getProject(uiState.projectId), data = workspaceData[uiState.projectId];
  if (!project || !data) return;
  const tabs = [["overview"], ["timeline"], ["board", boardTasks(data).length], ["records", data.issues.filter(issue => issue.status === "open").length], ["files", data.files.length], ["activity", data.activity.length]];
  projectRoomHeader.innerHTML = `<div class="project-heading-main">
      <button class="project-back" type="button" data-action="leave-project" aria-label="${t("case.back")}">${backIcon}</button>
      <div class="project-heading-copy"><p class="project-breadcrumb"><button type="button" data-action="case-list" title="${t("case.toCases")}">${t("nav.cases")}</button></p><h1 tabindex="-1">${escapeHTML(project.name)}</h1></div>
    </div>
    <div class="project-heading-status"></div>`;
  projectTabs.setAttribute("aria-label", t("tab.label"));
  projectTabs.innerHTML = tabs.map(([id, count]) => `<button class="project-tab${uiState.projectTab === id ? " is-active" : ""}" type="button" role="tab" id="project-tab-${id}" data-project-tab="${id}" aria-selected="${uiState.projectTab === id}" aria-controls="project-room-content" tabindex="${uiState.projectTab === id ? 0 : -1}">${t("tab." + id)}${count === undefined ? "" : ` <small>${count}</small>`}</button>`).join("");
  projectRoomContent.setAttribute("role", "tabpanel");
  projectRoomContent.setAttribute("aria-labelledby", `project-tab-${uiState.projectTab}`);
  if (uiState.projectTab === "overview") projectRoomContent.innerHTML = renderProjectOverview(project, data);
  if (uiState.projectTab === "timeline") projectRoomContent.innerHTML = renderProjectTimeline(project, data);
  if (uiState.projectTab === "board") projectRoomContent.innerHTML = renderProjectBoard(project, data);
  if (uiState.projectTab === "records") projectRoomContent.innerHTML = renderProjectRecords(data);
  if (uiState.projectTab === "files") projectRoomContent.innerHTML = renderProjectFiles(data);
  if (uiState.projectTab === "activity") projectRoomContent.innerHTML = renderProjectActivity(data);
}

function renderProjectTimeline(project) {
  return `<div class="project-surface d-timeline-tab">${workTimeline.render([project], project.id)}</div>`;
}

function renderProjectOverview() {} // these three are delivery.js's
function renderProjectBoard() {}
function renderTaskCard() {}

function renderProjectRecords(data) {
  const issues = [...data.issues].sort((a, b) => a.status !== b.status ? a.status === "open" ? -1 : 1 : b.id.localeCompare(a.id));
  const linkedDecisionIds = new Set();
  const issueThreads = issues.map(issue => {
    const linkedDecisions = data.decisions.filter(decision => decision.issueId === issue.id).sort((a, b) => b.id.localeCompare(a.id));
    const issueEvidence = data.files.filter(file => file.issueIds?.includes(issue.id) || file.linkedType === "issue" && file.linkedId === issue.id);
    linkedDecisions.forEach(decision => linkedDecisionIds.add(decision.id));
    return `<section class="issue-thread">
      ${renderRecordRow({ ...issue, kind: "issue", context: issueContextLabel(data, issue), evidenceCount: issueEvidence.length, evidenceFirstId: issueEvidence[0]?.id || "", nextTaskTitle: issue.nextTaskId ? data.tasks.find(task => task.id === issue.nextTaskId)?.title || "" : "" }, { source: "record", deletable: true })}
      <div class="issue-decisions">
        <div class="issue-decisions-heading"><div><span>${t("rec.decisions")}</span> <small>${linkedDecisions.length ? t("rec.linked", { n: linkedDecisions.length }) : t("rec.noDecisions")}</small></div><button class="d-action" type="button" data-decision-for="${escapeHTML(issue.id)}">${t("rec.addDecision")}</button></div>
        ${linkedDecisions.map(decision => renderRecordRow({ ...decision, kind: "decision", nextTaskTitle: decision.nextTaskId ? data.tasks.find(task => task.id === decision.nextTaskId)?.title || "" : "" }, { source: "record", deletable: true, nested: true })).join("")}
      </div>
    </section>`;
  }).join("");
  const loose = data.decisions.filter(decision => !linkedDecisionIds.has(decision.id));
  return `<div class="project-surface">
    <div class="surface-heading"><div><h2>${t("tab.records")}</h2></div><div class="surface-actions"><button class="primary-action" type="button" data-action="open-capture" data-capture-kind="issue">${t("rec.addIssue")}</button><button class="secondary-action" type="button" data-action="open-capture" data-capture-kind="decision" ${data.issues.length ? "" : "hidden"}>${t("rec.addDecision")}</button></div></div>
    <div class="records-layout">
      <div class="issue-thread-list">${issueThreads || emptyLine(t("rec.noIssues"))}${loose.length ? `<section class="legacy-decisions"><div class="legacy-decisions-heading"><span>${t("rec.loose")}</span> <small>${t("rec.looseText")}</small></div>${loose.map(item => renderRecordRow({ ...item, kind: "decision" }, { source: "record", deletable: true })).join("")}</section>` : ""}</div>
      <aside class="project-context-rail"><section class="context-section"><h3>${t("rec.stats")}</h3><p>${[t("rec.statIssues", { n: data.issues.filter(item => item.status === "open").length }), t("rec.statDecisions", { n: data.decisions.filter(item => item.issueId).length }), loose.length && t("rec.statLoose", { n: loose.length })].filter(Boolean).join("<br>")}</p></section></aside>
    </div>
  </div>`;
}

function renderRecordRow(item, { source = "activity", deletable = false, nested = false, undo = "" } = {}) {
  const issue = source === "record" && item.kind === "issue", act = (words, attrs, look = "record-state") => `<button class="${look}" type="button" ${attrs}>${words}</button>`;
  const stateAction = issue ? act(t(item.status === "open" ? "rec.solve" : "rec.reopen"), `data-toggle-issue="${escapeHTML(item.id)}"`) : "";
  const evidenceAction = issue ? (item.evidenceCount ? act(t("rec.docs", { n: item.evidenceCount }), `data-open-project-tab="files" data-project-id="${escapeHTML(uiState.projectId)}" data-record-id="${escapeHTML(item.evidenceFirstId)}"`) : "") + act(t("rec.addDoc"), `data-add-evidence-for="${escapeHTML(item.id)}" data-evidence-kind="issue"`) + act(t("rec.addLink"), `data-add-link-for="${escapeHTML(item.id)}" data-link-kind="issue"`) : "";
  const deleteAction = deletable ? act(t("rec.delete"), `data-delete-record="${escapeHTML(item.id)}" data-delete-kind="${escapeHTML(item.kind)}" data-delete-source="${source}" aria-label="${tx("rec.deleteLabel", { name: item.title })}"`, "record-delete") : "";
  const actions = stateAction || evidenceAction || deleteAction || undo ? `<div class="record-actions">${undo}${stateAction}${evidenceAction}${deleteAction}</div>` : "";
  const resolution = item.resolution ? `<div class="record-resolution"><span>${t("rec.result")}</span><p>${escapeHTML(item.resolution)}</p></div>` : "";
  const context = item.context ? `<span class="record-context">${escapeHTML(item.context)}</span>${item.taskId ? act(t("rec.openTask"), `data-open-project-tab="board" data-project-id="${escapeHTML(uiState.projectId)}" data-record-id="${escapeHTML(item.taskId)}"`) : ""}` : "";
  const nextTask = item.nextTaskTitle ? `<div class="record-next-task"><span>${t("rec.nextMade")}</span><p>${escapeHTML(item.nextTaskTitle)}</p></div>` : "";
  const of = source === "activity" ? deliveryModel.taskOf(item) : null;
  const recordId = source === "record" ? ` id="record-${escapeHTML(item.id)}" data-record-target="${escapeHTML(item.id)}"` : "";
  return `<article class="record-row ${nested ? "is-nested" : ""}" data-kind="${escapeHTML(item.kind)}"${of ? ` data-task="${escapeHTML(of.id)}"` : ""}${recordId}><time datetime="${escapeHTML(normalizeDateValue(item.date, seedYear))}">${escapeHTML(source === "activity" && item.at ? deliveryModel.whenOf(item) : displayDateValue(item.date))}</time><span class="record-kind">${kindLabel(item.kind)}</span><div class="record-copy"><strong>${escapeHTML(source === "record" ? item.title : deliveryModel.titleOf(item))}</strong>${of && !of.told ? `<span class="record-task">${escapeHTML(of.title)}</span>` : ""}${context}<p>${escapeHTML(source === "record" ? i18n.constant(item.detail) : recordWords(item, "detail"))}${item.next ? " " + tx("rec.next", { what: i18n.constant(item.next) }) : ""}</p>${source === "activity" ? deliveryModel.recordFacts(item) : ""}${nextTask}${resolution}${actions}</div></article>`;
}
// i18n:end

function renderEvidenceItem(file, data) {
  const safeUrl = file.source === "link" ? normalizeExternalUrl(file.url) : "";
  const sourceLabel = file.source === "link" ? safeUrl ? "外部連結" : "連結無效" : file.source === "local" ? "本機加入" : "相關文件";
  const title = safeUrl
    ? `<a class="evidence-title" href="${escapeHTML(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(file.name)}</a>`
    : `<strong>${escapeHTML(file.name)}</strong>`;
  const note = file.note ? `<p class="evidence-note">${escapeHTML(file.note)}</p>` : "";
  const linkMeta = safeUrl ? `<p class="evidence-url">${escapeHTML(safeUrl)}</p>` : "";
  const openAction = safeUrl ? `<a class="evidence-open" href="${escapeHTML(safeUrl)}" target="_blank" rel="noopener noreferrer">開啟頁面 ${ic("out", "sm")}</a><button class="evidence-edit" type="button" data-edit-link="${escapeHTML(file.id)}">編輯</button>` : "";
  return `<article id="record-${escapeHTML(file.id)}" class="evidence-item" data-record-target="${escapeHTML(file.id)}">${title}<p>${escapeHTML(file.size || "資料")} · ${escapeHTML(evidenceContextLabel(data, file))}</p>${note}${linkMeta}<small>${escapeHTML(displayDateValue(file.date))} · ${sourceLabel}</small><div class="evidence-actions">${openAction}<button type="button" data-delete-evidence="${escapeHTML(file.id)}" aria-label="移除文件：${escapeHTML(file.name)}">移除</button></div></article>`;
}

function renderProjectFiles() {} // workspace.js

// i18n:start
function renderProjectActivity(data) {
  return `<div class="project-surface">
    <div class="surface-heading"><div><h2>${t("tab.activity")}</h2><p>${t("rec.activityText")}</p></div><div class="surface-actions"><button class="primary-action" type="button" data-action="open-capture" data-capture-kind="note">${t("rec.addNote")}</button></div></div>
    <div class="record-list">${data.activity.map(item => renderRecordRow(item, { source: "activity", deletable: /^activity-(issue|decision|note)-\d+$/.test(item.id), undo: deliveryModel.recordUndo(data, item) })).join("") || emptyLine(t("rec.none"))}</div>
  </div>`;
}
// i18n:end

function refreshProjectDataSurface() {
  renderTopology();
  renderList();
  renderMobileOverview();
  if (uiState.surface === "project") renderProjectRoom();
  deliveryModel.holdAbove();
  window.settingsWindow?.render();
}

function deleteRecord(kind, recordId, source) {
  const projectId = uiState.projectId;
  const data = workspaceData[projectId];
  if (!data) return;
  const before = takeSnapshot();
  // For 復原 in the message only, held in memory: what is deleted leaves its name behind, not its text.
  const lists = ["issues", "decisions", "activity", "timeline"], was = Object.fromEntries(lists.map(key => [key, [...data[key]]]));
  const wasTasks = data.tasks.map(({ id, history, sourceIssueId, sourceDecisionId }) => ({ id, history: [...(history || [])], sourceIssueId, sourceDecisionId }));
  const wasFiles = data.files.map(({ id, issueIds, linkedType, linkedId, previousIssueId }) => ({ id, issueIds, linkedType, linkedId, previousIssueId }));
  let record;
  let linkedRecordId = recordId;
  let cascadedDecisionIds = [], cascadedNames = [];

  if (source === "activity") {
    record = data.activity.find(item => item.id === recordId);
    if (!record) return;
    linkedRecordId = recordId.replace(/^activity-/, "");
    if (kind === "issue") data.issues = data.issues.filter(item => item.id !== linkedRecordId);
    if (kind === "decision") data.decisions = data.decisions.filter(item => item.id !== linkedRecordId);
    data.activity = data.activity.filter(item => item.id !== recordId && item.id !== `activity-${linkedRecordId}`);
  } else {
    const collection = kind === "issue" ? "issues" : "decisions";
    record = data[collection].find(item => item.id === recordId);
    if (!record) return;
    data[collection] = data[collection].filter(item => item.id !== recordId);
    // Match by id. Only records without their own activity entry fall back to title and date, and then just one entry.
    const ownEntry = data.activity.some(item => item.id === `activity-${recordId}`);
    let legacyRemoved = ownEntry;
    data.activity = data.activity.filter(item => {
      if (item.id === `activity-${recordId}`) return false;
      if (!legacyRemoved && item.kind === kind && item.title === record.title && item.date === record.date) { legacyRemoved = true; return false; }
      return true;
    });
  }

  if (kind === "issue") {
    cascadedNames = data.decisions.filter(item => item.issueId === linkedRecordId).map(item => item.title);
    cascadedDecisionIds = data.decisions.filter(item => item.issueId === linkedRecordId).map(item => item.id);
    const cascadedSet = new Set(cascadedDecisionIds);
    data.decisions = data.decisions.filter(item => !cascadedSet.has(item.id));
    data.activity = data.activity.filter(item => !cascadedSet.has(item.id.replace(/^activity-/, "")));
    data.files = data.files.map(file => file.issueIds?.includes(linkedRecordId) || file.linkedType === "issue" && file.linkedId === linkedRecordId
      ? { ...file, issueIds: (file.issueIds || []).filter(id => id !== linkedRecordId), ...(file.linkedType === "issue" && file.linkedId === linkedRecordId ? { linkedType: "project", linkedId: "" } : {}), previousIssueId: linkedRecordId }
      : file);
    data.tasks.forEach(task => {
      if (task.sourceIssueId === linkedRecordId) task.sourceIssueId = "";
      if (cascadedSet.has(task.sourceDecisionId)) task.sourceDecisionId = "";
    });
  }
  if (kind === "decision") data.tasks.forEach(task => { if (task.sourceDecisionId === linkedRecordId) task.sourceDecisionId = ""; });
  const removedRecordIds = new Set([linkedRecordId, ...cascadedDecisionIds]);
  data.timeline = data.timeline.filter(node => !removedRecordIds.has(node.linkedRecordId));
  // The same records stand in the task's own list: they go from there too.
  const left = new Set(data.activity.map(item => item.id)), gone = new Set(was.activity.filter(item => !left.has(item.id)).map(item => item.id));
  data.tasks.forEach(task => { if (task.history?.some(item => gone.has(item.id))) task.history = task.history.filter(item => !gone.has(item.id)); });
  const trace = deliveryModel.record(data, null, said({ issue: "stored.issueGone", decision: "stored.decisionGone" }[kind] || "stored.noteGone", { x: record.title }), cascadedNames.length ? said("stored.decisionsGone", { x: listOf(cascadedNames) }) : "", { kind });
  if (!commitOrRollback(before)) return;
  refreshProjectDataSurface(projectId);
  showToast(t("say.deleted", { name: record.title, n: cascadedDecisionIds.length ? t("say.deletedWith", { n: cascadedDecisionIds.length }) : "" }), {
    label: t("common.undo"),
    run: () => {
      const data = workspaceData[projectId], before = takeSnapshot(); if (!data) return;
      for (const key of lists) data[key] = putBackInto(data[key], was[key]);
      for (const old of wasTasks) { const task = data.tasks.find(item => item.id === old.id); if (task) { task.history = putBackInto(task.history || [], old.history); for (const key of ["sourceIssueId", "sourceDecisionId"]) if (old[key]) task[key] = old[key]; } }
      for (const old of wasFiles) { const file = data.files.find(item => item.id === old.id); if (file) for (const key of ["issueIds", "linkedType", "linkedId", "previousIssueId"]) if (old[key] === undefined) delete file[key]; else file[key] = old[key]; }
      deliveryModel.markUndone(data, trace.id);
      if (!commitOrRollback(before)) return;
      refreshProjectDataSurface(projectId);
      showToast(t("say.deleteUndone"));
    }
  });
}
// What is missing goes back beside the neighbour it had; whatever came in meanwhile stays.
function putBackInto(now, was) {
  const list = [...now];
  for (let i = was.length - 1; i >= 0; i--) {
    if (list.some(item => item.id === was[i].id)) continue;
    const next = i + 1 < was.length ? list.findIndex(item => item.id === was[i + 1].id) : -1;
    list.splice(next < 0 ? list.length : next, 0, was[i]);
  }
  return list;
}

function getTaskBlockers(data, task) {
  return (Array.isArray(task.dependsOn) ? task.dependsOn : []).map(id => data.tasks.find(item => item.id === id) || { id, title: "找不到的前置任務", status: "missing" }).filter(item => item.status !== "done");
}

function dependencyReaches(data, startId, targetId, visited = new Set()) {
  if (startId === targetId) return true;
  if (visited.has(startId)) return false;
  visited.add(startId);
  const task = data.tasks.find(item => item.id === startId);
  return (Array.isArray(task?.dependsOn) ? task.dependsOn : []).some(id => dependencyReaches(data, id, targetId, visited));
}

let workFlowIntent = "edit";
const workFlowDialog = document.querySelector("#work-flow-dialog");
const workFlowForm = document.querySelector("#work-flow-form");

function openWorkFlowDialog(taskId, intent = "edit") {
  const data = workspaceData[uiState.projectId];
  const task = data?.tasks.find(item => item.id === taskId);
  if (!task) return;
  workFlowIntent = intent;
  workFlow = { projectId: uiState.projectId };
  workFlowForm.reset();
  workFlowForm.elements.taskId.value = task.id;
  document.querySelector("#work-dependency-section").hidden = intent === "review";
  document.querySelector("#work-dependency-section").open = intent !== "review";
  document.querySelector("#work-dependency-count").textContent = (task.dependsOn || []).length ? `${task.dependsOn.length} 項已關聯` : "未設定";
  document.querySelector("#work-flow-title").textContent = intent === "review" ? "送交確認" : "任務關係與確認";
  document.querySelector("#work-flow-context").textContent = task.title;
  workFlowForm.querySelector(".d-form-error").textContent = "";
  const linkedIds = new Set(task.dependsOn || []);
  const satisfied = data.tasks.filter(item => linkedIds.has(item.id) && item.status === "done");
  const candidates = data.tasks.filter(item => item.id !== task.id && item.status !== "done" && !dependencyReaches(data, item.id, task.id) && (task.status === "queue" || linkedIds.has(item.id)));
  document.querySelector("#work-dependencies").innerHTML =
    (satisfied.length ? `<div class="field-help">已滿足的前置關係：${satisfied.map(item => escapeHTML(item.title)).join("、")}</div>` : "") +
    (candidates.map(item => `<label class="work-dependency-option"><input type="checkbox" name="dependency" value="${escapeHTML(item.id)}" ${linkedIds.has(item.id) ? "checked" : ""} /><span>${escapeHTML(item.title)}<small>${linkedIds.has(item.id) ? "正在等待" : "設為開始前必須完成的任務"}</small></span></label>`).join("") || `<p class="field-help">${task.status === "done" ? "此任務已完成，無需新增前置任務。" : task.status !== "queue" ? "此任務已開始，這裡僅顯示已建立的前置關係。" : "目前沒有可新增的前置任務。"}</p>`);
  for (const [field, key] of [["reviewPerson", "person"], ["reviewRequest", "request"], ["reviewDate", "expectedDate"], ["reviewReply", "reply"]]) workFlowForm.elements[field].value = task.review?.[key] || "";
  workFlowForm.elements.reviewPerson.required = intent === "review" || task.status === "review";
  workFlowForm.elements.reviewRequest.required = intent === "review" || task.status === "review";
  workFlowForm.querySelector('[type="submit"]').textContent = intent === "review" ? "送交確認" : "儲存任務流程";
  workFlowDialog.showModal();
}

workFlowForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = workspaceData[workFlow.projectId];
  if (!data) return showFormError(workFlowForm, t(caseGone));
  const form = new FormData(workFlowForm);
  const task = data?.tasks.find(item => item.id === form.get("taskId"));
  if (!task) return;
  // Confirmation must preserve relations; completed prerequisites are history, not new choices.
  const dependsOn = workFlowIntent === "review" ? [...(task.dependsOn || [])] : [...new Set([
    ...(task.dependsOn || []).filter(id => data.tasks.find(item => item.id === id)?.status === "done"),
    ...form.getAll("dependency")
  ])];
  if (dependsOn.some(id => !data.tasks.some(item => item.id === id) || dependencyReaches(data, id, task.id))) {
    showFormError(workFlowForm, "這個前置關係會形成循環，請重新選擇。");
    return;
  }
  const blockers = getTaskBlockers(data, { dependsOn });
  if (blockers.length && (task.status !== "queue" || workFlowIntent === "review")) {
    showFormError(workFlowForm, "這項任務已開始，不能加入尚未完成的前置任務。請先把狀態改回「未開始」。");
    return;
  }
  const review = { person: String(form.get("reviewPerson") || "").trim(), request: String(form.get("reviewRequest") || "").trim(), expectedDate: normalizeDateValue(form.get("reviewDate") || ""), reply: String(form.get("reviewReply") || "").trim(), updatedAt: new Date().toISOString() };
  if ((workFlowIntent === "review" || task.status === "review") && (!review.person || !review.request)) {
    showFormError(workFlowForm, "請填寫確認對象與需要確認的內容。");
    return;
  }
  const before = takeSnapshot();
  task.dependsOn = dependsOn;
  task.review = { ...task.review, ...review };
  if (workFlowIntent === "review") {
    if (task.status === "done") {
      task.previousCompletionNote = task.completionNote || "";
      task.completionNote = "";
      task.completedAt = "";
    }
    task.status = "review";
    task.review.sentAt = new Date().toISOString();
    delete task.review.confirmedAt;
    delete task.review.result;
  }
  data.activity.unshift({ id: `activity-flow-${Date.now()}`, kind: "task", title: `${workFlowIntent === "review" ? "送交確認" : "更新任務流程"}：${task.title}`, detail: `前置任務：${dependsOn.map(id => data.tasks.find(item => item.id === id).title).join("、") || "無"}${review.person ? ` / 確認對象：${review.person}` : ""}${review.request ? ` / 確認內容：${review.request}` : ""}${review.reply ? ` / 最新回覆：${review.reply}` : ""}`, date: currentDateLabel() });
  if (!saveFromForm(workFlowForm, before)) return;
  workFlowDialog.close();
  refreshProjectDataSurface();
  showToast(savedMessage(workFlowIntent === "review" ? "已送交確認，任務狀態改為「待核對」" : "任務流程已更新", workFlow.projectId));
});

function moveTask(taskId, nextStatus) {
  const data = workspaceData[uiState.projectId];
  const task = data?.tasks.find(item => item.id === taskId);
  const column = boardColumns.find(item => item.id === nextStatus);
  if (!task || !column || task.status === nextStatus) return;
  if (task.status === "done" && data.tasks.some(item => item.status === "done" && dependencyReaches(data, item.id, task.id) && item.id !== task.id)) {
    renderProjectRoom();
    showToast("狀態沒有變更：後續任務已完成，而且要靠這一項。請先重新開啟後續任務。");
    return;
  }
  if (nextStatus !== "queue" && getTaskBlockers(data, task).length) {
    renderProjectRoom();
    showToast("狀態沒有變更：前置任務還沒完成。請先完成前置任務。");
    return;
  }
  if (nextStatus === "review") return openWorkFlowDialog(taskId, "review");
  if (nextStatus === "done") {
    if (uiState.surface === "project") renderProjectRoom();
    return openTaskCompletionDialog(taskId);
  }
  const before = takeSnapshot();
  const wasCompleted = task.status === "done";
  task.status = nextStatus;
  if (wasCompleted) {
    task.previousCompletionNote = task.completionNote || task.previousCompletionNote || "";
    task.completionNote = "";
    task.completedAt = "";
  }
  data.activity.unshift({ id: `activity-${Date.now()}`, kind: "task", title: `${wasCompleted ? "重新開啟任務" : "移動任務"}：${task.title}`, detail: `任務已移至「${column.label}」。`, date: currentDateLabel() });
  if (!commitOrRollback(before)) return;
  refreshProjectDataSurface();
  showToast(`已移至「${column.label}」`);
}

function openTaskCompletionDialog(taskId) {
  const data = workspaceData[uiState.projectId];
  const task = data?.tasks.find(item => item.id === taskId);
  if (!task) return;
  if (getTaskBlockers(data, task).length) {
    showToast(t("say.blockedByPrior"));
    return;
  }
  const openIssues = data.issues.filter(issue => issue.taskId === taskId && issue.status === "open");
  if (openIssues.length) {
    openProjectRoom(uiState.projectId, "records", true, openIssues[0].id);
    showToast(t("say.blockedByIssues", { n: openIssues.length }));
    return;
  }
  captureFlow = { mode: "complete-task", issueId: null, taskId, projectId: uiState.projectId };
  captureForm.reset();
  captureForm.querySelector(".d-form-error").textContent = "";
  captureForm.elements.kind.value = "task";
  configureCaptureForm("task");
  captureKicker.textContent = t("say.confirmTask");
  captureDialogTitle.textContent = t("say.confirmDone");
  captureIntro.textContent = t("say.confirmTaskHelp");
  captureContext.hidden = false;
  captureContext.innerHTML = `<strong>${escapeHTML(task.title)}</strong><span>${escapeHTML(task.detail)}</span>`;
  captureTitleField.hidden = true;
  captureForm.elements.title.disabled = true;
  captureDetailLabel.textContent = t("say.doneNoteMust");
  captureForm.elements.detail.placeholder = t("say.doneNoteHint");
  captureForm.elements.detail.required = true;
  captureDetailHelp.textContent = "";
  captureFollowupField.hidden = false;
  captureForm.elements.followup.disabled = false;
  captureFollowupLabel.textContent = t("say.afterOptional");
  captureForm.elements.followup.placeholder = t("say.afterHint");
  captureFollowupHelp.textContent = t("say.afterHelp");
  captureNextTaskField.hidden = false;
  captureCreateTask.disabled = false;
  captureTaskFields.hidden = true;
  captureTaskFields.querySelectorAll("input, select").forEach(control => { control.disabled = true; });
  captureSubmit.textContent = t("say.finishTask");
  if (typeof captureDialog.showModal === "function") captureDialog.showModal();
  else captureDialog.setAttribute("open", "");
  requestAnimationFrame(() => captureForm.elements.detail.focus());
}

function toggleIssue(issueId) {
  const data = workspaceData[uiState.projectId];
  const issue = data?.issues.find(item => item.id === issueId);
  if (!issue) return;
  if (issue.status === "open") return openIssueResolutionDialog(issueId);
  const before = takeSnapshot();
  issue.status = "open";
  deliveryModel.record(data, data.tasks.find(task => task.id === issue.taskId), said("stored.issueReopen", { x: issue.title }), issue.resolution || issue.detail, { kind: "issue" });
  if (!commitOrRollback(before)) return;
  refreshProjectDataSurface();
  showToast(t("say.issueReopened"));
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function addEvidenceFiles(files) {
  const data = workspaceData[uiState.projectId];
  if (!data || !files.length) return;
  const { linkedType, linkedId } = resolveEvidenceTarget(data, evidenceTarget);
  const before = takeSnapshot();
  [...files].forEach((file, index) => {
    const evidence = { id: `file-${Date.now()}-${index}`, name: file.name, size: formatFileSize(file.size), date: currentDateLabel(), source: "local", linkedType, linkedId };
    data.files.push(evidence);
    data.activity.unshift({ id: `activity-file-${Date.now()}-${index}`, evidenceId: evidence.id, kind: "note", ...recordText(said("stored.fileIn", { x: file.name }), [evidencePlace(data, evidence), said("stored.keptHere", { x: formatFileSize(file.size) })]), date: currentDateLabel() });
  });
  evidenceTarget = { kind: "project", id: null };
  if (!commitOrRollback(before)) return;
  refreshProjectDataSurface();
  showToast(t("say.filesAdded", { n: files.length }));
}

function chooseEvidenceFiles(kind = "project", id = null) {
  evidenceTarget = { kind, id };
  evidenceInput.click();
}

function openLinkDialog(kind = "project", id = null, evidenceId = "") {
  const data = workspaceData[uiState.projectId];
  if (!data) return;
  const existing = evidenceId ? data.files.find(file => file.id === evidenceId && file.source === "link") : null;
  linkFlow = { evidenceId: existing?.id || null, projectId: uiState.projectId };
  linkTarget = existing ? { kind: existing.linkedType || "project", id: existing.linkedId || null } : { kind, id };
  const target = resolveEvidenceTarget(data, linkTarget);
  linkTarget = { kind: target.linkedType, id: target.linkedId || null };
  linkForm.reset();
  linkForm.querySelector(".d-form-error").textContent = "";
  linkUrl.setCustomValidity("");
  linkDialogTitle.textContent = existing ? t("say.editLink") : t("say.newLink");
  if (existing) {
    linkForm.elements.title.value = existing.name || "";
    linkForm.elements.url.value = existing.url || "";
    linkForm.elements.note.value = existing.note || "";
  }
  const contextLabel = evidenceContextLabel(data, target);
  linkContext.innerHTML = `<strong>${escapeHTML(contextLabel)}</strong><span>${t("say.linkWhere")}</span>`;
  if (existing) needsChange(linkForm); else anyForm(linkForm);
  if (typeof linkDialog.showModal === "function") linkDialog.showModal();
  else linkDialog.setAttribute("open", "");
  requestAnimationFrame(() => (existing ? linkTitle : linkUrl).focus());
}

function closeLinkDialog() {
  if (typeof linkDialog.close === "function") linkDialog.close();
  else linkDialog.removeAttribute("open");
}

function deleteEvidence(evidenceId) {
  const data = workspaceData[uiState.projectId];
  const evidence = data?.files.find(file => file.id === evidenceId);
  if (!data || !evidence) return;
  const before = takeSnapshot();
  const backupFiles = [...data.files];
  const backupActivity = [...data.activity];
  data.files = data.files.filter(file => file.id !== evidenceId);
  data.activity = data.activity.filter(item => item.evidenceId !== evidenceId);
  if (!commitOrRollback(before)) return;
  refreshProjectDataSurface();
  showToast(t("say.removed", { name: evidence.name }), {
    label: t("common.undo"),
    run: () => {
      const kept = { files: data.files, activity: data.activity };
      data.files = backupFiles;
      data.activity = backupActivity;
      if (!saveWorkspaceData()) { Object.assign(data, kept); refreshProjectDataSurface(); return; }
      refreshProjectDataSurface();
      showToast(t("say.removeUndone"));
    }
  });
}

function populateDecisionIssues(preferredIssueId = "", preferredTaskId = "") {
  const data = workspaceData[uiState.projectId];
  const issues = [...(data?.issues || [])].filter(issue => !preferredTaskId || issue.taskId === preferredTaskId || issue.id === preferredIssueId).sort((a, b) => {
    if (a.status !== b.status) return a.status === "open" ? -1 : 1;
    return b.id.localeCompare(a.id);
  });
  captureIssueSelect.innerHTML = issues.map(issue => `<option value="${escapeHTML(issue.id)}">${issue.status === "open" ? t("say.open") : t("say.solved")} · ${escapeHTML(issue.title)}</option>`).join("");
  const selectedId = issues.some(issue => issue.id === preferredIssueId) ? preferredIssueId : issues[0]?.id || "";
  captureIssueSelect.value = selectedId;
  updateDecisionIssueContext();
  return issues.length;
}

function populateIssueSources(preferredTaskId = "") {
  const data = workspaceData[uiState.projectId];
  const tasks = data?.tasks || [];
  captureIssueSource.innerHTML = `<option value="project">${t("rec.whole")}</option>${tasks.map(task => `<option value="task:${escapeHTML(task.id)}">${t("rec.task")} · ${escapeHTML(task.title)}</option>`).join("")}`;
  captureIssueSource.value = tasks.some(task => task.id === preferredTaskId) ? `task:${preferredTaskId}` : "project";
  syncIssueImpactToSource();
}

function syncIssueImpactToSource() {
  const isTaskIssue = captureIssueSource.value.startsWith("task:");
  const localOption = captureIssueImpact.querySelector('option[value="local"]');
  if (localOption) localOption.disabled = !isTaskIssue;
  captureIssueImpact.value = isTaskIssue ? "local" : "project";
}

function updateDecisionIssueContext() {
  if (captureForm.elements.kind.value !== "decision") return;
  const issue = workspaceData[captureFlow.projectId]?.issues.find(item => item.id === captureIssueSelect.value);
  if (!issue) {
    captureContext.hidden = true;
    captureContext.textContent = "";
    return;
  }
  captureContext.hidden = false;
  captureContext.innerHTML = `<strong>${escapeHTML(issue.title)}</strong><span>${escapeHTML(issueContextLabel(workspaceData[captureFlow.projectId], issue))} · ${escapeHTML(i18n.constant(issue.detail))}${issue.next ? ` · ${t("say.nextIs", { x: escapeHTML(i18n.constant(issue.next)) })}` : ""}</span>`;
}

function openCaptureDialog(kind = "task", preferredIssueId = "", preferredTaskId = "") {
  if (!capturePresets()[kind]) kind = "note";
  if (kind === "decision" && !workspaceData[uiState.projectId]?.issues.length) {
    showToast(t("say.noIssueToLink"));
    kind = "issue";
  }
  captureFlow = { mode: "create", issueId: null, taskId: preferredTaskId || null, projectId: uiState.projectId };
  captureForm.reset();
  captureForm.querySelector(".d-form-error").textContent = "";
  captureForm.elements.kind.value = kind;
  configureCaptureForm(kind);
  if (kind === "decision") populateDecisionIssues(preferredIssueId, preferredTaskId);
  if (kind === "issue") populateIssueSources(preferredTaskId);
  if (typeof captureDialog.showModal === "function") captureDialog.showModal();
  else captureDialog.setAttribute("open", "");
  requestAnimationFrame(() => (kind === "decision" ? captureIssueSelect : captureForm.elements.title).focus());
}

function openIssueResolutionDialog(issueId) {
  const data = workspaceData[uiState.projectId];
  const issue = data?.issues.find(item => item.id === issueId);
  if (!issue) return;
  const linkedDecisions = data.decisions.filter(item => item.issueId === issueId).sort((a, b) => b.id.localeCompare(a.id));
  const latestDecision = linkedDecisions[0];
  captureFlow = { mode: "resolve-issue", issueId, projectId: uiState.projectId };
  captureForm.reset();
  captureForm.querySelector(".d-form-error").textContent = "";
  captureForm.elements.kind.value = "issue";
  configureCaptureForm("issue");
  captureKicker.textContent = t("say.solve");
  captureDialogTitle.textContent = t("say.solveTitle");
  captureIntro.textContent = linkedDecisions.length
    ? t("say.solveWith", { n: linkedDecisions.length })
    : t("say.solveHelp");
  captureContext.hidden = false;
  captureContext.innerHTML = `<strong>${escapeHTML(issue.title)}</strong><span>${escapeHTML(i18n.constant(issue.detail))}${latestDecision ? ` · ${t("say.lastDecision", { name: escapeHTML(latestDecision.title) })}` : ""}</span>`;
  captureTitleField.hidden = true;
  captureForm.elements.title.disabled = true;
  captureDetailLabel.textContent = linkedDecisions.length ? t("say.resultMust") : t("say.solveMust");
  captureForm.elements.detail.placeholder = linkedDecisions.length ? t("say.resultHint") : t("say.solveHint");
  captureForm.elements.detail.required = true;
  captureDetailHelp.textContent = "";
  captureFollowupLabel.textContent = t("say.watchOptional");
  captureForm.elements.followup.placeholder = t("say.watchHint");
  captureFollowupHelp.textContent = "";
  captureNextTaskField.hidden = false;
  captureCreateTask.disabled = false;
  captureSubmit.textContent = t("say.solveGo");
  if (typeof captureDialog.showModal === "function") captureDialog.showModal();
  else captureDialog.setAttribute("open", "");
  requestAnimationFrame(() => captureForm.elements.detail.focus());
}

function closeCaptureDialog() {
  if (typeof captureDialog.close === "function") captureDialog.close();
  else captureDialog.removeAttribute("open");
}

function configureCaptureForm(kind = captureForm.elements.kind.value) {
  const preset = capturePresets()[kind] || capturePresets().note;
  captureKicker.textContent = preset.kicker;
  captureDialogTitle.textContent = preset.title;
  captureIntro.textContent = preset.intro;
  captureContext.hidden = true;
  captureContext.textContent = "";
  captureIssueField.hidden = kind !== "decision";
  captureIssueSelect.disabled = kind !== "decision";
  captureIssueSelect.required = kind === "decision";
  const isCreatingIssue = kind === "issue" && captureFlow.mode === "create";
  captureIssueSourceField.hidden = !isCreatingIssue;
  captureIssueSource.disabled = !isCreatingIssue;
  captureIssueImpact.disabled = !isCreatingIssue;
  captureNextTaskField.hidden = kind !== "decision";
  captureCreateTask.disabled = kind !== "decision";
  captureTitleField.hidden = false;
  captureForm.elements.title.disabled = false;
  captureForm.elements.title.required = true;
  captureTitleLabel.textContent = t("manage.required", { label: preset.titleLabel });
  captureForm.elements.title.placeholder = preset.titlePlaceholder;
  captureDetailLabel.textContent = preset.detailLabel;
  captureForm.elements.detail.placeholder = preset.detailPlaceholder;
  captureForm.elements.detail.required = false;
  captureDetailHelp.textContent = preset.detailHelp;
  captureSubmit.textContent = preset.submit;

  const hasFollowup = Boolean(preset.followupLabel);
  captureFollowupField.hidden = !hasFollowup;
  captureForm.elements.followup.disabled = !hasFollowup;
  captureFollowupLabel.textContent = preset.followupLabel || t("say.next");
  captureForm.elements.followup.placeholder = preset.followupPlaceholder || "";
  captureFollowupHelp.textContent = preset.followupHelp || "";

  captureTaskFields.hidden = kind !== "task";
  captureTaskFields.querySelectorAll("input, select").forEach(control => { control.disabled = kind !== "task"; });
}

function openScheduleDialog(scope, itemId = "") {
  const project = getProject(uiState.projectId);
  const data = workspaceData[uiState.projectId];
  if (!project || !data) return;
  scheduleFlow = { projectId: uiState.projectId };
  scheduleForm.reset();
  scheduleForm.querySelector(".d-form-error").textContent = "";
  scheduleForm.elements.scope.value = scope;
  scheduleForm.elements.itemId.value = itemId;
  const isProject = scope === "project";
  scheduleProjectFields.hidden = !isProject;
  scheduleTaskFields.hidden = isProject;
  scheduleProjectFields.querySelectorAll("input, select").forEach(control => { control.disabled = !isProject; });
  scheduleTaskFields.querySelectorAll("input, select").forEach(control => { control.disabled = isProject; });

  if (isProject) {
    scheduleTitle.textContent = t("say.dueOf", { name: project.name });
    scheduleForm.elements.dueDate.value = normalizeDateValue(data.deadlineDate);
    scheduleForm.elements.dueTime.value = data.deadlineTime || "";
    scheduleForm.elements.deadlineLabel.value = deadlineName(data);
  } else {
    const task = data.tasks.find(item => item.id === itemId);
    if (!task) return;
    scheduleTitle.textContent = t("say.timeOf", { name: task.title });
    scheduleForm.elements.dueDate.value = normalizeDateValue(task.due);
    scheduleForm.elements.dueTime.value = task.dueTime || "";
    scheduleForm.elements.priority.value = task.priority || "normal";
  }
  needsChange(scheduleForm);
  if (typeof scheduleDialog.showModal === "function") scheduleDialog.showModal();
  else scheduleDialog.setAttribute("open", "");
  requestAnimationFrame(() => scheduleForm.elements.dueDate.focus());
}

function closeScheduleDialog() {
  if (typeof scheduleDialog.close === "function") scheduleDialog.close();
  else scheduleDialog.removeAttribute("open");
}

// "A / B": the names above a task, so a result for a sub-task says whose it is.
function taskTrail(data, task) {
  const names = [];
  for (let up = data.tasks.find(item => item.id === task.parentId), guard = 0; up && guard < 64; up = data.tasks.find(item => item.id === up.parentId), guard++) names.unshift(up.title);
  return names.join(" / ");
}

// i18n:start
function getCommandCatalog() {
  const commands = [["help", "glossary"], ["command", "settings"], ["command", "attention"], ["data", "export"], ["data", "import"]].map(([kind, action]) => ({ kind: t("find." + kind), title: t("find." + action), detail: t(`find.${action}Text`), action }));
  topologyProjects.forEach(project => {
    const data = workspaceData[project.id], snapshot = getProjectSnapshot(project), frozen = data?.lifecycle === "archived"; // still searchable, but every one of its results says so
    const where = frozen ? t("case.archivedMark", { name: project.name }) : project.name, detail = (...parts) => parts.filter(Boolean).join(" / ");
    commands.push({ type: "case", kind: t("find.case"), title: project.name, detail: detail(frozen && t("find.archived"), snapshot.state, `${snapshot.progress}%`, snapshot.deadline.display), projectId: project.id, tab: "overview" });
    commands.push({ kind: t("find.quick"), title: t("find.addTo", { name: project.name }), detail: t("find.addToText"), captureProjectId: project.id });
    // A task is already listed below as a 任務; its map node would be the same result twice.
    getProjectNodes(project, true).filter(node => node.type !== "cluster" && !node.linkedTaskId).forEach(node => commands.push({ kind: t(node.type === "issue" ? "find.issueNode" : "find.node"), title: node.label, detail: detail(where, node.date), nodeId: node.id }));
    data.tasks.forEach(task => {
      const trail = taskTrail(data, task);
      commands.push({ kind: t("find.task"), title: task.title, detail: detail(where, trail && t("find.belongs", { name: trail }), statusWord(task.status), getDueMeta(task.due, task.dueTime, task.status === "done").both), projectId: project.id, tab: "board", recordId: task.id });
    });
    data.issues.forEach(issue => commands.push({ kind: t(issue.status === "open" ? "find.issueOpen" : "find.issueDone"), title: issue.title, detail: detail(where, issueContextLabel(data, issue)), projectId: project.id, tab: "records", recordId: issue.id }));
    data.files.forEach(file => commands.push({ kind: t(file.source === "link" ? "find.link" : "find.data"), title: file.name, detail: detail(where, evidenceContextLabel(data, file), file.note, file.url), projectId: project.id, tab: "files", recordId: file.id }));
  });
  return commands;
}
// i18n:end

let visibleCommandItems = [];

// i18n:start
function renderCommandResults(query = "") {
  const normalized = query.trim().toLocaleLowerCase("zh-Hant");
  const catalog = getCommandCatalog();
  const matches = normalized
    ? catalog.filter(item => `${item.kind} ${item.title} ${item.detail}`.toLocaleLowerCase("zh-Hant").includes(normalized))
    : catalog.filter(item => item.action || item.type === "case");
  visibleCommandItems = matches.slice(0, 12);
  const hiddenCount = matches.length - visibleCommandItems.length;
  uiState.commandSelection = Math.min(uiState.commandSelection, Math.max(0, visibleCommandItems.length - 1));
  commandResults.innerHTML = visibleCommandItems.length ? visibleCommandItems.map((item, index) => `
    <button class="command-result ${index === uiState.commandSelection ? "is-selected" : ""}" type="button" data-command-index="${index}">
      <span>${escapeHTML(item.kind)}</span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.detail)}</small>
    </button>`).join("") + (hiddenCount ? `<div class="command-more" role="status">${t("find.more", { n: hiddenCount })}</div>` : "") : `<div class="command-empty"><strong>${tx("find.none", { name: commandInput.value.trim() })}</strong><span>${t("find.noneText")}</span><div class="d-actions"><button type="button" class="d-action" data-command-clear>${t("find.clear")}</button></div></div>`;
  const selectedResult = commandResults.querySelector(".is-selected");
  if (selectedResult) {
    const containerRect = commandResults.getBoundingClientRect();
    const selectedRect = selectedResult.getBoundingClientRect();
    if (selectedRect.top < containerRect.top) commandResults.scrollTop -= (containerRect.top - selectedRect.top) / appLayoutScale();
    else if (selectedRect.bottom > containerRect.bottom) commandResults.scrollTop += (selectedRect.bottom - containerRect.bottom) / appLayoutScale();
  }
}

// i18n:end
function openCommandDialog(initialQuery = "") {
  commandTrigger = document.activeElement;
  commandInput.value = initialQuery;
  uiState.commandSelection = 0;
  renderCommandResults(initialQuery);
  if (typeof commandDialog.showModal === "function") commandDialog.showModal();
  else commandDialog.setAttribute("open", "");
  requestAnimationFrame(() => commandInput.focus());
}

function closeCommandDialog() {
  if (typeof commandDialog.close === "function") commandDialog.close();
  else commandDialog.removeAttribute("open");
  if (commandTrigger instanceof HTMLElement && commandTrigger.isConnected) commandTrigger.focus();
}

function executeCommand(item) {
  if (!item) return;
  closeCommandDialog();
  // Going somewhere is fine with a form open (the form keeps its own case). What would wipe that form, or swap its data, waits.
  if ((item.captureProjectId || item.action === "import") && document.querySelector('dialog:modal form [type="submit"]'))
    return showToast(t("find.formOpen"));
  if (item.action === "glossary") return window.open("./glossary.html", "_blank", "noopener");
  if (item.action === "settings") return settingsWindow.open();
  if (item.action === "attention") return openAttentionPanel();
  if (item.action === "export") return exportWorkspaceBackup();
  if (item.action === "import") return backupInput.click();
  if (item.captureProjectId) {
    openProjectRoom(item.captureProjectId, "overview");
    return requestAnimationFrame(() => openCaptureDialog("note"));
  }
  if (item.nodeId) {
    if (uiState.surface !== "portfolio") showPortfolioSurface();
    return openInspector(item.nodeId);
  }
  if (item.projectId) return openProjectRoom(item.projectId, item.tab || "overview", true, item.recordId || "");
}

function exportWorkspaceBackup() {
  const payload = JSON.stringify({ version: workspaceSchemaVersion, schemaVersion: workspaceSchemaVersion, exportedAt: new Date().toISOString(), workspaceData }, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `personal-assistant-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  showToast(t("say.exported"));
}

async function importWorkspaceBackup(file) {
  try {
    const parsed = JSON.parse(await file.text());
    const incoming = parsed.workspaceData || parsed;
    let imported = 0;
    const before = takeSnapshot();
    topologyProjects.forEach(project => {
      const candidate = incoming?.[project.id];
      if (!candidate || !["tasks", "issues", "decisions", "files", "activity"].every(key => Array.isArray(candidate[key]))) return;
      workspaceData[project.id] = migrateProjectData(project, candidate, workspaceData[project.id]);
      imported += 1;
    });
    if (!imported) throw new Error("No compatible project data");
    if (!commitOrRollback(before)) return;
    refreshProjectDataSurface();
    showToast(t("say.imported", { x: imported }));
  } catch (error) {
    console.warn("Unable to import workspace backup", error);
    showToast(t("say.notRestored"));
  }
}

function appendTimelineNode(projectId, record, kind) {
  if (!new Set(["issue", "decision", "note"]).has(kind)) return;
  const project = getProject(projectId);
  const data = workspaceData[projectId];
  const current = getProjectNodes(project, true).find(node => node.current)
    || getProjectNodes(project, true).filter(node => node.semanticMain).at(-1)
    || project.nodes.at(-1) || { x: 0 };
  const ordinal = data.timeline.length;
  const direction = kind === "issue" ? -1 : 1;
  data.timeline.push({
    id: `timeline-${record.id}`,
    linkedRecordId: record.id,
    issueId: record.issueId || "",
    linkedTaskId: record.taskId || "",
    impact: record.impact || "",
    x: Math.min(current.x + 55 + (ordinal % 3) * 95, 1320),
    yOffset: direction * (72 + Math.floor(ordinal / 3) * 48),
    type: kind === "note" ? "event" : kind,
    date: record.date,
    label: record.title,
    summary: record.detail,
    action: record.detail,
    decision: kind === "decision" ? record.detail : kind === "issue" && record.response ? record.response : "尚未形成決策。",
    next: record.next || "回到案件工作區確認下一步。",
    evidence: "由案件紀錄建立"
  });
}

// #view=settings&set=data: 設定 over the page it was opened on (loaded again), or over 我的任務 (a link).
function openSettingsAddress() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.get("view") !== "settings" || !window.settingsWindow || settingsWindow.isOpen) return; // open already: see popstate
  if (!entry.extra) history.replaceState({ surface: "portfolio", view: uiState.view }, "", location.pathname + location.search);
  settingsWindow.open(params.get("set") || "", params.get("log") || "");
}
function routeFromLocation() {
  const params = new URLSearchParams(pageHash().replace("#", ""));
  const projectId = params.get("project");
  if (projectId && getProject(projectId)) {
    openProjectRoom(projectId, params.get("tab") || "overview", false, params.get("record") || "");
    return openSettingsAddress();
  }
  const view = params.get("view") || history.state?.view;
  if (portfolioViews.includes(view)) { if (!compactMap.matches) uiState.preferredView = view; }
  else if (location.hash.length > 1 && !params.has("node") && viewOf(location.hash) !== "settings") uiState.preferredView = uiState.mobilePreferredView = "mine"; // not an address of ours
  if (history.state?.viewScroll) portfolioScroll = history.state.viewScroll;
  showPortfolioSurface();
  openSettingsAddress(); window.documentUI?.openAddress();
  const nodeId = params.get("node");
  if (nodeId && getNode(nodeId)) openInspector(nodeId);
}

document.addEventListener("click", event => {
  const commandResult = event.target.closest("[data-command-index]");
  if (commandResult) return executeCommand(visibleCommandItems[Number(commandResult.dataset.commandIndex)]);

  const nodeButton = event.target.closest("[data-node-id]");
  if (nodeButton) return openInspector(nodeButton.dataset.nodeId);

  const projectTabLink = event.target.closest("[data-open-project-tab]");
  if (projectTabLink) return openProjectRoom(projectTabLink.dataset.projectId, projectTabLink.dataset.openProjectTab, true, projectTabLink.dataset.recordId || "");

  const openProjectButton = event.target.closest("[data-open-project]");
  if (openProjectButton) return openProjectRoom(openProjectButton.dataset.openProject);

  const projectTabButton = event.target.closest("[data-project-tab]");
  if (projectTabButton) return setProjectTab(projectTabButton.dataset.projectTab);

  const deleteRecordButton = event.target.closest("[data-delete-record]");
  if (deleteRecordButton) return deleteRecord(deleteRecordButton.dataset.deleteKind, deleteRecordButton.dataset.deleteRecord, deleteRecordButton.dataset.deleteSource);

  const issueButton = event.target.closest("[data-toggle-issue]");
  if (issueButton) return toggleIssue(issueButton.dataset.toggleIssue);

  const taskIssueButton = event.target.closest("[data-report-task-issue]");
  if (taskIssueButton) return openCaptureDialog("issue", "", taskIssueButton.dataset.reportTaskIssue);

  const evidenceButton = event.target.closest("[data-add-evidence-for]");
  if (evidenceButton) return chooseEvidenceFiles(evidenceButton.dataset.evidenceKind, evidenceButton.dataset.addEvidenceFor);

  const linkButton = event.target.closest("[data-add-link-for]");
  if (linkButton) return openLinkDialog(linkButton.dataset.linkKind, linkButton.dataset.addLinkFor);

  const editLinkButton = event.target.closest("[data-edit-link]");
  if (editLinkButton) return openLinkDialog("project", null, editLinkButton.dataset.editLink);

  const deleteEvidenceButton = event.target.closest("[data-delete-evidence]");
  if (deleteEvidenceButton) return deleteEvidence(deleteEvidenceButton.dataset.deleteEvidence);

  const decisionForButton = event.target.closest("[data-decision-for]");
  if (decisionForButton) return openCaptureDialog("decision", decisionForButton.dataset.decisionFor);

  const taskScheduleButton = event.target.closest("[data-edit-task-schedule]");
  if (taskScheduleButton) return openScheduleDialog("task", taskScheduleButton.dataset.editTaskSchedule);
  const flowButton = event.target.closest("[data-edit-work-flow]");
  if (flowButton) return openWorkFlowDialog(flowButton.dataset.editWorkFlow);

  const issuesRow = event.target.closest("[data-open-issues-project]");
  if (issuesRow) { const id = issuesRow.dataset.openIssuesProject; closeInspector(); openProjectRoom(id, "records"); return; }
  const captureProjectButton = event.target.closest("[data-capture-project]");
  if (captureProjectButton) return chooseCaptureProject(captureProjectButton.dataset.captureProject);

  const focusButton = event.target.closest("[data-focus-project]");
  if (focusButton) return focusProject(focusButton.dataset.focusProject);

  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a link: opens in a tab of its own
    event.preventDefault();
    return openPortfolioView(viewButton.dataset.view);
  }

  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "zoom-in") setZoom(uiState.scale + .1);
  if (action === "zoom-out") setZoom(uiState.scale - .1);
  if (action === "fit") showWholeMap();
  if (action === "close-inspector") closeInspector();
  if (action === "open-attention") openAttentionPanel(event.target.closest("[data-action]"));
  if (action === "open-issues") openIssuesPanel(event.target.closest("[data-action]"));
  if (action === "open-command") openCommandDialog();
  if (action === "close-command") closeCommandDialog();
  if (action === "leave-project") leaveProjectRoom();
  if (action === "case-list") openPortfolioView("cases");
  if (action === "open-capture") openCaptureDialog(event.target.closest("[data-capture-kind]")?.dataset.captureKind || "task");
  if (action === "close-capture") leaveDialog(captureDialog);
  if (action === "open-project-schedule") openScheduleDialog("project");
  if (action === "close-schedule") leaveDialog(scheduleDialog);
  if (action === "close-work-flow") leaveDialog(workFlowDialog);
  if (action === "choose-files") chooseEvidenceFiles();
  if (action === "open-link") openLinkDialog();
  if (action === "close-link") leaveDialog(linkDialog);
  if (action === "new-event") openCapturePicker();
  if (action === "clear-focus") clearProjectFocus();
});

document.addEventListener("change", event => {
  if (event.target === captureIssueSelect) return updateDecisionIssueContext();
  if (event.target === captureIssueSource) return syncIssueImpactToSource();
  const moveSelect = event.target.closest("[data-move-task]");
  if (moveSelect) moveTask(moveSelect.dataset.moveTask, moveSelect.value);
});

document.addEventListener("toggle", event => {
  const openedProject = event.target.closest?.(".mobile-path-project");
  if (!openedProject || !openedProject.isConnected) return;
  if (!openedProject.open) {
    if (uiState.mobileExpandedProjectId === openedProject.dataset.mobileProject) uiState.mobileExpandedProjectId = null;
    return;
  }
  uiState.mobileExpandedProjectId = openedProject.dataset.mobileProject;
  mobileOverview.querySelectorAll(".mobile-path-project[open]").forEach(project => {
    if (project !== openedProject) project.open = false;
  });
}, true);

document.addEventListener("dragstart", event => {
  const task = event.target.closest("[data-task-id]");
  if (!task || event.target.closest("select, button")) return;
  task.classList.add("is-dragging");
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", task.dataset.taskId);
});

document.addEventListener("dragend", event => {
  event.target.closest("[data-task-id]")?.classList.remove("is-dragging");
  document.querySelectorAll(".kanban-column.is-over").forEach(column => column.classList.remove("is-over"));
});

document.addEventListener("dragover", event => {
  const evidenceDrop = event.target.closest(".evidence-drop");
  if (evidenceDrop && Array.from(event.dataTransfer.types).includes("Files")) {
    event.preventDefault();
    evidenceDrop.classList.add("is-over");
    return;
  }
  const column = event.target.closest("[data-drop-status]");
  if (!column) return;
  event.preventDefault();
  document.querySelectorAll(".kanban-column.is-over").forEach(item => item.classList.remove("is-over"));
  column.classList.add("is-over");
});

document.addEventListener("drop", event => {
  const evidenceDrop = event.target.closest(".evidence-drop");
  if (evidenceDrop && event.dataTransfer.files.length) {
    event.preventDefault();
    evidenceDrop.classList.remove("is-over");
    evidenceTarget = { kind: evidenceDrop.dataset.evidenceKind || "project", id: evidenceDrop.dataset.evidenceId || null };
    addEvidenceFiles(event.dataTransfer.files);
    return;
  }
  const column = event.target.closest("[data-drop-status]");
  if (!column) return;
  event.preventDefault();
  (window.boardGestureMove || moveTask)(event.dataTransfer.getData("text/plain"), column.dataset.dropStatus);
});

evidenceInput.addEventListener("change", () => {
  addEvidenceFiles(evidenceInput.files);
  evidenceInput.value = "";
});

backupInput.addEventListener("change", () => {
  const file = backupInput.files?.[0];
  if (file) importWorkspaceBackup(file);
  backupInput.value = "";
});

linkForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = workspaceData[linkFlow.projectId];
  if (!data) return showFormError(linkForm, t(caseGone));
  const formData = new FormData(linkForm);
  const title = String(formData.get("title") || "").trim();
  const url = normalizeExternalUrl(formData.get("url"));
  const note = String(formData.get("note") || "").trim();

  if (!url) {
    linkUrl.setCustomValidity(t("say.needUrl"));
    linkUrl.reportValidity();
    return;
  }
  linkUrl.setCustomValidity("");
  if (!linkFlow.evidenceId && window.documentModel) {
    try {
      documentModel.mutate(() => {
        documentModel.source({ url, name: title, note, projectId: linkFlow.projectId, ...linkTarget });
      });
      closeLinkDialog(); showToast(savedMessage(t("say.sourceAdded"), linkFlow.projectId));
    } catch (error) { showFormError(linkForm, error); }
    return;
  }
  if (data.files.some(file => file.id !== linkFlow.evidenceId && file.source === "link" && normalizeExternalUrl(file.url) === url)) {
    showFormError(linkForm, t("say.sameLink"));
    linkUrl.focus();
    return;
  }
  const before = takeSnapshot();
  const existing = linkFlow.evidenceId ? data.files.find(file => file.id === linkFlow.evidenceId && file.source === "link") : null;
  const { linkedType, linkedId } = resolveEvidenceTarget(data, linkTarget);
  const evidence = existing || { id: `link-${Date.now()}`, size: "網頁連結", date: currentDateLabel(), source: "link", linkedType, linkedId }; // i18n-data
  Object.assign(evidence, { name: title, url, note, linkedType, linkedId });
  if (!existing) data.files.push(evidence);
  data.activity.unshift({ id: `activity-link-${Date.now()}`, evidenceId: evidence.id, kind: "note", ...recordText(said(existing ? "stored.linkEdit" : "stored.linkIn", { x: title }), [evidencePlace(data, evidence), note || url]), date: currentDateLabel() });
  if (!saveFromForm(linkForm, before)) return;
  closeLinkDialog();
  refreshProjectDataSurface();
  showToast(savedMessage(existing ? t("say.linkUpdated") : t("say.linkSaved"), linkFlow.projectId));
});

linkUrl.addEventListener("input", () => linkUrl.setCustomValidity(""));

commandResults.addEventListener("click", event => {
  if (!event.target.closest("[data-command-clear]")) return;
  commandInput.value = ""; commandInput.dispatchEvent(new Event("input")); commandInput.focus();
});
commandInput.addEventListener("input", () => {
  uiState.commandSelection = 0;
  renderCommandResults(commandInput.value);
});

commandInput.addEventListener("keydown", event => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    uiState.commandSelection = Math.min(Math.max(0, visibleCommandItems.length - 1), uiState.commandSelection + 1);
    renderCommandResults(commandInput.value);
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    uiState.commandSelection = Math.max(0, uiState.commandSelection - 1);
    renderCommandResults(commandInput.value);
  }
  if (event.key === "Enter") {
    event.preventDefault();
    executeCommand(visibleCommandItems[uiState.commandSelection]);
  }
});

captureForm.addEventListener("submit", event => {
  event.preventDefault();
  const formData = new FormData(captureForm);
  const kind = formData.get("kind");
  const title = String(formData.get("title") || "").trim();
  const detail = String(formData.get("detail") || "").trim();
  const followup = String(formData.get("followup") || "").trim();
  const issueId = String(formData.get("issueId") || "").trim();
  const issueSource = String(formData.get("issueSource") || "project");
  const requestedImpact = String(formData.get("issueImpact") || "project");
  const createTask = formData.get("createTask") === "on";
  const dueDate = normalizeDateValue(formData.get("dueDate") || "");
  const dueTime = String(formData.get("dueTime") || "").slice(0, 5);
  const requestedPriority = String(formData.get("priority") || "normal");
  const priority = new Set(["normal", "medium", "high"]).has(requestedPriority) ? requestedPriority : "normal";
  const projectId = captureFlow.projectId, data = workspaceData[projectId];
  if (!data) return showFormError(captureForm, t(caseGone));
  const before = takeSnapshot();

  if (captureFlow.mode === "complete-task") {
    const task = data.tasks.find(item => item.id === captureFlow.taskId);
    if (!task || !detail) return;
    if (getTaskBlockers(data, task).length || data.issues.some(issue => issue.taskId === task.id && issue.status === "open")) {
      showFormError(captureForm, t("say.taskBlocked"));
      return;
    }
    if (createTask && !followup) {
      showFormError(captureForm, t("say.needNext"));
      captureForm.elements.followup.focus();
      return;
    }
    task.status = "done";
    task.completionNote = detail;
    task.completedAt = currentDateLabel();
    if (task.review) task.review = { ...task.review, result: detail, confirmedAt: new Date().toISOString() };
    const nextTask = createTask ? createNextTaskFromRecord(data, { title: followup, sourceTaskId: task.id, sourceIssueId: task.sourceIssueId || "" }) : null;
    data.activity.unshift({ id: `activity-complete-${task.id}-${Date.now()}`, kind: "task", ...recordText(said("stored.taskDone", { x: task.title }), [detail, nextTask ? said("stored.nextMadeOf", { x: nextTask.title }) : followup && said("stored.after", { x: followup })]), date: currentDateLabel() });
    if (!saveFromForm(captureForm, before)) return;
    closeCaptureDialog();
    refreshProjectDataSurface();
    showToast(savedMessage(nextTask ? t("say.doneWithNext") : t("say.doneKept"), projectId));
    return;
  }

  if (captureFlow.mode === "resolve-issue") {
    const issue = data.issues.find(item => item.id === captureFlow.issueId);
    if (!issue || !detail) return;
    if (createTask && !followup) {
      showFormError(captureForm, t("say.needAfter"));
      captureForm.elements.followup.focus();
      return;
    }
    issue.status = "resolved";
    issue.resolution = detail;
    if (followup) issue.next = followup;
    const nextTask = createTask ? createNextTaskFromRecord(data, { title: followup, sourceIssueId: issue.id, sourceTaskId: issue.taskId || "" }) : null;
    if (nextTask) issue.nextTaskId = nextTask.id;
    const linkedNode = data.timeline.find(node => node.linkedRecordId === issue.id);
    if (linkedNode) {
      linkedNode.decision = detail;
      linkedNode.next = followup || "處理完成，保留紀錄供後續回顧。"; // i18n-data
    }
    // The time line finds it by this id.
    deliveryModel.record(data, data.tasks.find(task => task.id === issue.taskId), said("stored.issueSolved", { x: issue.title }),
      [detail, followup && said("stored.after", { x: followup }), nextTask && said("stored.nextMade")], { id: `activity-resolve-${Date.now()}`, kind: "issue" });
    if (!saveFromForm(captureForm, before)) return;
    closeCaptureDialog();
    refreshProjectDataSurface();
    showToast(savedMessage(nextTask ? t("say.solvedWithNext") : t("say.solvedSaved"), projectId));
    return;
  }

  if (!title) return;
  if (kind === "decision" && createTask && !followup) {
    showFormError(captureForm, t("say.needNext"));
    captureForm.elements.followup.focus();
    return;
  }
  const id = `${kind}-${Date.now()}`;
  const date = currentDateLabel();
  let timelineRecord = null;
  if (kind === "task") data.tasks.push({ id, title, detail: detail || "尚未補充說明", due: dueDate || "", dueTime, priority, status: "queue" }); // i18n-data
  if (kind === "issue") {
    const requestedTaskId = issueSource.startsWith("task:") ? issueSource.slice(5) : "";
    const linkedTask = data.tasks.find(item => item.id === requestedTaskId);
    const scope = linkedTask ? "task" : "project";
    const impact = scope === "task" && requestedImpact === "local" ? "local" : "project";
    timelineRecord = { id, title, detail: detail || "尚未補充說明", response: followup, next: followup || "待確認下一步", status: "open", date, scope, taskId: linkedTask?.id || "", impact }; // i18n-data
    data.issues.unshift(timelineRecord);
  }
  if (kind === "decision") {
    const linkedIssue = data.issues.find(item => item.id === issueId);
    if (!linkedIssue) {
      showFormError(captureForm, t("say.needIssue"));
      captureIssueSelect.focus();
      return;
    }
    timelineRecord = { id, title, detail: detail || "尚未補充理由", next: followup, date, issueId }; // i18n-data
    data.decisions.unshift(timelineRecord);
    const nextTask = createTask ? createNextTaskFromRecord(data, { title: followup, sourceIssueId: issueId, sourceDecisionId: id }) : null;
    if (nextTask) timelineRecord.nextTaskId = nextTask.id;
  }
  if (kind === "note") timelineRecord = { id, title, detail: detail || "已新增紀錄。", next: followup, date };
  if (timelineRecord) appendTimelineNode(projectId, timelineRecord, kind);
  const linkedIssue = kind === "decision" ? data.issues.find(item => item.id === issueId) : null;
  const activityDetail = kind === "task"
    ? [detail || said("stored.noDetail"), onDay(deliveryModel.dueText(dueDate, dueTime)), said("stored." + { high: "vHigh", medium: "vMedium", normal: "vNormal" }[priority])]
    : [linkedIssue ? said("stored.answers", { x: linkedIssue.title }) : kind === "issue" ? issueContextPieces(data, timelineRecord) : "", detail || said("stored.noteAdded"), followup && said("stored.next", { x: followup }), kind === "decision" && timelineRecord?.nextTaskId && said("stored.nextMade")];
  const activityTaskId = kind === "issue" ? timelineRecord.taskId : linkedIssue?.taskId || "";
  // Its id is that of the problem, decision or note: deleting one finds the other by it.
  deliveryModel.record(data, data.tasks.find(task => task.id === activityTaskId), title, activityDetail, { id: `activity-${id}`, kind });
  if (!saveFromForm(captureForm, before)) return;
  closeCaptureDialog();
  refreshProjectDataSurface();
  showToast(savedMessage(t("say.added", { x: kindLabel(kind) }), projectId));
});

scheduleForm.addEventListener("submit", event => {
  event.preventDefault();
  const formData = new FormData(scheduleForm);
  const scope = String(formData.get("scope") || "");
  const itemId = String(formData.get("itemId") || "");
  const dueDate = normalizeDateValue(formData.get("dueDate") || "");
  const dueTime = String(formData.get("dueTime") || "").slice(0, 5);
  const projectId = scheduleFlow.projectId, data = workspaceData[projectId];
  if (!data) return showFormError(scheduleForm, t(caseGone));
  const before = takeSnapshot();

  if (scope === "project") {
    const typed = String(formData.get("deadlineLabel") || "").trim(), label = typed === deadlineName(data) ? data.deadlineLabel || "" : typed; // our own two names are kept as what they are, not as a word
    const moved = deliveryModel.dueChange("交付日", deliveryModel.dueText(data.deadlineDate, data.deadlineTime), deliveryModel.dueText(dueDate, dueTime));
    const renamed = label !== (data.deadlineLabel || "") ? label ? said("stored.dueNamed", { x: label }) : said("stored.dueNamed", { x: said("case.dueKind") }) : "";
    if (!moved && !renamed) return closeScheduleDialog(); // the form waits for a change; this is for whoever calls it another way
    data.deadlineDate = dueDate;
    data.deadlineTime = dueDate ? dueTime : "";
    data.deadlineLabel = label;
    const project = getProject(projectId);
    const deadlineNode = project ? [...project.nodes].reverse().find(node => node.type === "milestone" && !node.yOffset) : null;
    const deadlineTask = deadlineNode ? data.tasks.find(task => task.id === `task-${deadlineNode.id}`) : null;
    if (deadlineTask && !data.deliveryModelVersion) {
      deadlineTask.due = dueDate || "";
      deadlineTask.dueTime = dueDate ? dueTime : "";
    }
    deliveryModel.record(data, null, said("stored.deliveryMoved"), [moved?.piece, renamed], { kind: "note", ...moved?.more });
  } else if (scope === "task") {
    const task = data.tasks.find(item => item.id === itemId);
    if (!task) return;
    const requestedPriority = String(formData.get("priority") || "normal");
    const priority = new Set(["normal", "medium", "high"]).has(requestedPriority) ? requestedPriority : "normal";
    const moved = deliveryModel.dueChange("期限", deliveryModel.dueText(task.due, task.dueTime), deliveryModel.dueText(dueDate, dueTime));
    const ranked = changed("優先順序", priorityLabel(task.priority || "normal"), priorityLabel(priority));
    if (!moved && !ranked) return closeScheduleDialog();
    task.due = dueDate || "";
    task.dueTime = dueDate ? dueTime : "";
    task.priority = priority;
    const project = getProject(projectId);
    const deadlineNode = project ? [...project.nodes].reverse().find(node => node.type === "milestone" && !node.yOffset) : null;
    if (!data.deliveryModelVersion && deadlineNode && task.id === `task-${deadlineNode.id}`) {
      data.deadlineDate = dueDate;
      data.deadlineTime = dueDate ? dueTime : "";
    }
    deliveryModel.record(data, task, said(moved ? "stored.dueMoved" : "stored.rankMoved"), [moved?.piece, ranked?.piece], allChanges(moved, ranked));
  } else return;

  if (!saveFromForm(scheduleForm, before)) return;
  closeScheduleDialog();
  refreshProjectDataSurface();
  showToast(savedMessage(t(scope === "project" ? "say.caseDueSaved" : "say.taskDueSaved"), projectId));
});

// The canvas owns its gestures; the surrounding reading/forms keep native zoom.
(() => {
  const pointers = new Map();
  let pan = null, pinch = null, moved = false, suppressUntil = 0;
  const point = event => mapPoint(event.clientX, event.clientY);
  function pair() {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  function rebase() {
    pan = pinch = null;
    if (pointers.size >= 2) {
      const center = pair();
      pinch = { distance: Math.max(1, center.distance), scale: uiState.scale,
        worldX: (center.x - uiState.x) / uiState.scale,
        worldY: (center.y - uiState.y) / uiState.scale };
      moved = true;
    } else if (pointers.size === 1) {
      const pointer = pointers.values().next().value;
      pan = { ...pointer, mapX: uiState.x, mapY: uiState.y };
    }
    uiState.dragging = pointers.size > 0 && moved;
    mapViewport.classList.toggle("is-panning", uiState.dragging);
  }
  function reset() {
    const captured = [...pointers.entries()];
    if (moved) suppressUntil = performance.now() + 700;
    pointers.clear(); pan = pinch = null; moved = false;
    uiState.dragging = false; uiState.dragOrigin = null;
    mapViewport.classList.remove("is-panning");
    captured.forEach(([id, pointer]) => {
      if (pointer.target.hasPointerCapture?.(id)) pointer.target.releasePointerCapture(id);
    });
  }
  mapViewport.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && (event.button !== 0 || event.target.closest("button, a, input, select, textarea"))) return;
    if (!pointers.size) { moved = false; suppressUntil = 0; }
    // Capturing on the original element preserves ordinary taps on node buttons.
    const target = event.target;
    pointers.set(event.pointerId, { ...point(event), target });
    if (event.isTrusted) target.setPointerCapture?.(event.pointerId);
    rebase();
  });
  mapViewport.addEventListener("pointermove", event => {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    Object.assign(pointer, point(event));
    if (pinch && pointers.size >= 2) {
      const center = pair();
      uiState.scale = Math.min(1.6, Math.max(minMapScale(), pinch.scale * center.distance / pinch.distance));
      uiState.x = center.x - pinch.worldX * uiState.scale;
      uiState.y = center.y - pinch.worldY * uiState.scale;
    } else if (pan) {
      const dx = pointer.x - pan.x, dy = pointer.y - pan.y;
      if (!moved && Math.hypot(dx, dy) < (event.pointerType === "mouse" ? 2 : 6)) return;
      moved = true;
      uiState.x = pan.mapX + dx; uiState.y = pan.mapY + dy;
    } else return;
    if (event.cancelable) event.preventDefault();
    uiState.dragging = true; mapViewport.classList.add("is-panning");
    applyTransform();
  });
  function end(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    pointers.delete(event.pointerId);
    if (moved) suppressUntil = performance.now() + 700;
    if (pointer.target.hasPointerCapture?.(event.pointerId)) pointer.target.releasePointerCapture(event.pointerId);
    rebase();
  }
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => mapViewport.addEventListener(type, end));
  mapViewport.addEventListener("click", event => {
    if (event.detail > 0 && (moved && pointers.size || performance.now() < suppressUntil)) {
      event.preventDefault(); event.stopImmediatePropagation();
    }
  }, true);
  // Safari can dispatch GestureEvents in addition to pointer events. Cancel its
  // default page zoom, while pointer events above remain the single camera owner.
  ["gesturestart", "gesturechange", "gestureend"].forEach(type => {
    mapViewport.addEventListener(type, event => event.preventDefault(), { passive: false });
  });
  mapViewport.addEventListener("touchmove", event => {
    if (event.touches.length > 1 && event.cancelable) event.preventDefault();
  }, { passive: false });
  window.addEventListener("blur", reset);
  window.addEventListener("resize", reset);
  document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });
})();

mapViewport.addEventListener("wheel", event => {
  event.preventDefault();
  const deltaMultiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? mapViewport.clientHeight : 1;
  const deltaY = event.deltaY * deltaMultiplier;
  const zoomFactor = Math.exp(-deltaY * .0016);
  setZoomAt(uiState.scale * zoomFactor, event.clientX, event.clientY);
}, { passive: false });

document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (commandDialog.open) closeCommandDialog();
    else openCommandDialog();
    return;
  }
  if (event.target.matches?.("input, textarea, select")) return; // the document itself can be what the key goes to
  if (event.key === "Escape" && openPanelName() && !topDialog()) return closeInspector();
  if (uiState.surface !== "portfolio") return;
  if ((event.key === "+" || event.key === "=") && !event.metaKey && !event.ctrlKey) setZoom(uiState.scale + .1);
  if (event.key === "-" && !event.metaKey && !event.ctrlKey) setZoom(uiState.scale - .1);
  if (event.key === "0" && !event.metaKey && !event.ctrlKey) showWholeMap();
});

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (uiState.surface !== "project") setView(window.innerWidth < 720 ? uiState.mobilePreferredView : uiState.preferredView, { persistPreference: false });
  }, 120);
});

window.addEventListener("popstate", routeFromLocation);

// delivery.js normalizes the delivery model before the first save and render.

// The two count buttons say whether their panel is open, however it was opened or closed.
new MutationObserver(syncTopPanels).observe(inspector, { attributes: true, attributeFilter: ["class", "aria-label"] });
