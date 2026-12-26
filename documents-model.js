/* Canonical documents live outside cases. Case files are references, not copies. */
(() => {
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const clone = value => JSON.parse(JSON.stringify(value));
  const fields = ["name", "source", "url", "size", "date", "note", "versions"];
  const find = (id, library = documentLibrary) => library.documents.find(doc => doc.id === id);
  const current = file => {
    const doc = file?.documentId ? find(file.documentId) : file;
    return doc?.versions.find(version => version.id === doc.currentVersionId) || doc?.versions.at(-1);
  };
  function validate(library) {
    if (!library || !Array.isArray(library.documents)) throw i18n.error("say.libraryBad");
    const ids = new Set();
    for (const doc of library.documents) {
      if (!doc || typeof doc.id !== "string" || ids.has(doc.id) || typeof doc.name !== "string" || !Array.isArray(doc.versions) || !doc.versions.length || !Array.isArray(doc.events)) throw i18n.error("say.libraryDouble");
      ids.add(doc.id);
      if (new Set(doc.versions.map(v => v?.id)).size !== doc.versions.length || doc.versions.some(v => !v || typeof v.id !== "string")) throw i18n.error("say.versionBad");
      if (doc.currentVersionId && !doc.versions.some(v => v.id === doc.currentVersionId)) throw i18n.error("say.noCurrent");
      if (doc.events.some(event => !event || typeof event.id !== "string" || event.versionId && !doc.versions.some(v => v.id === event.versionId))) throw i18n.error("say.historyGap");
      doc.aliases ||= [];
    }
  }
  function bind(file, library) {
    if (!find(file.documentId, library)) throw i18n.error("say.docMissing");
    for (const key of fields) {
      delete file[key];
      Object.defineProperty(file, key, { configurable: true, enumerable: false,
        get: () => find(file.documentId, library)?.[key],
        set: value => { const doc = find(file.documentId, library); if (doc) doc[key] = value; }
      });
    }
    file.workIds ||= file.linkedType === "task" && file.linkedId ? [file.linkedId] : [];
    file.issueIds ||= file.linkedType === "issue" && file.linkedId ? [file.linkedId] : [];
    return file;
  }
  function hydrate(data, library = documentLibrary, migration = true) {
    for (const project of Object.values(data)) {
      for (const file of project.files || []) {
        if (!file.documentId) {
          const versions = clone(file.versions?.length ? file.versions : [{ id: `${file.id}-v1`, name: file.name, url: file.url || "", date: file.date, source: file.source || "local" }]);
          const doc = { id: uid("doc"), name: file.name, source: file.source, url: file.url || "", size: file.size || "", date: file.date || "", note: file.note || "", versions, currentVersionId: versions.at(-1).id, aliases: [file.name], events: [] };
          for (const version of versions) doc.events.push({ id: `migration-${version.id}`, type: migration ? "legacy" : "added", versionId: version.id, date: version.date || "", recordedAt: migration ? "" : new Date().toISOString(), note: version.note || (migration ? "既有文件版本；原操作者與實際收件時間未記錄" : "加入文件來源") }); // i18n-data
          library.documents.push(doc); file.documentId = doc.id;
        }
        const migrateIssue = !Array.isArray(file.issueIds);
        bind(file, library);
        if (migrateIssue) for (const issueId of file.issueIds) { const workId = project.issues?.find(issue => issue.id === issueId)?.taskId; if (workId && !file.workIds.includes(workId)) file.workIds.push(workId); }
      }
    }
  }
  function event(doc, type, values = {}) {
    if (values.id && doc.events.some(item => item.id === values.id)) return;
    const entry = { id: uid("doc-event"), type, date: localISODate(), recordedAt: new Date().toISOString(), actor: appSettings.me(), versionId: current(doc)?.id, ...values };
    if (entry.date && (!parseDueValue(entry.date) || entry.date > localISODate())) throw i18n.error("say.badActual");
    if (entry.versionId && !doc.versions.some(v => v.id === entry.versionId)) throw i18n.error("say.versionNone");
    doc.events.push(entry);
    // File operations appear in their work context without changing work status.
    const logNames = { provided: "stored.dSent", received: "stored.dGot", returned: "stored.dBack", confirmed: "stored.dOk", updated: "stored.dUpdate", note: "stored.dNote" };
    if (!entry.requestId && !entry.quiet && logNames[type]) {
      const targets = entry.projectId ? [{ projectId: entry.projectId, workIds: entry.taskId ? [entry.taskId] : [] }] : type === "updated" ? usages(doc.id).map(use => ({ projectId: use.projectId, workIds: use.file.workIds })) : [];
      for (const target of targets) {
        const data = workspaceData[target.projectId]; if (!data) continue;
        const log = { id: uid("activity"), kind: "note", ...recordText(listOf([entry.supersedesId ? said("stored.corrected", { x: said(logNames[type]) }) : said(logNames[type]), doc.name], "dot"), [entry.person, entry.channel, entry.note]), actor: entry.actor, via: deliveryModel.place(), date: entry.date, at: entry.recordedAt, documentId: doc.id, documentEventId: entry.id, versionId: entry.versionId, taskId: entry.taskId || "" }; // i18n-data
        data.activity.unshift(log);
        for (const id of target.workIds || []) { const task = data.tasks.find(item => item.id === id); if (task) { task.history ||= []; task.history.unshift({ ...log, taskId: id, status: task.status }); } }
      }
    }
    return entry;
  }
  function link(documentId, projectId, taskId = "", issueId = "") {
    const doc = find(documentId), data = workspaceData[projectId];
    if (!doc || !data) throw i18n.error("say.docOrCaseGone");
    const issue = issueId ? data.issues.find(item => item.id === issueId) : null;
    if (issueId && !issue) throw i18n.error("say.issueGone");
    taskId ||= issue?.taskId || "";
    if (taskId && !data.tasks.some(task => task.id === taskId)) throw i18n.error("say.taskGone");
    let file = data.files.find(item => item.documentId === documentId);
    const added = !file || taskId && !file.workIds.includes(taskId) || issueId && !file.issueIds?.includes(issueId);
    if (!file) {
      file = { id: uid("file"), documentId, workIds: [], linkedType: issueId ? "issue" : "project", linkedId: issueId || "" };
      data.files.push(file); bind(file, documentLibrary);
    }
    if (taskId && !file.workIds.includes(taskId)) file.workIds.push(taskId);
    file.issueIds ||= [];
    if (issueId && !file.issueIds.includes(issueId)) file.issueIds.push(issueId);
    if (added) event(doc, "linked", { projectId, taskId, issueId, note: `選用於 ${getProject(projectId)?.name || "案件"}` });
    return file;
  }
  function source({ url, name = "", note = "", projectId = "", kind = "project", id = "" }) {
    url = normalizeExternalUrl(url);
    if (!url) throw i18n.error("say.useHttp");
    const matches = documentLibrary.documents.filter(doc => !doc.archived && current(doc)?.url === url);
    let doc = matches.find(item => workspaceData[projectId]?.files.some(file => file.documentId === item.id)) || (matches.length === 1 ? matches[0] : null);
    if (!doc) {
      const version = { id: uid("version"), name: name.trim() || url, url, source: "link", date: localISODate(), note };
      doc = { id: uid("doc"), name: version.name, url, source: "link", size: "外部來源", date: version.date, note, versions: [version], currentVersionId: version.id, aliases: [version.name], events: [] }; // i18n-data
      documentLibrary.documents.push(doc); event(doc, "added", { projectId, note });
    }
    if (!projectId) return doc;
    const file = link(doc.id, projectId, kind === "task" ? id : "", kind === "issue" ? id : "");
    const data = workspaceData[projectId], taskId = kind === "task" ? id : kind === "issue" ? data.issues.find(issue => issue.id === id)?.taskId || "" : "";
    const entry = { id: uid("activity"), evidenceId: file.id, documentId: doc.id, kind: "note", ...recordText(said("stored.source", { x: file.name }), note || url), date: localISODate(), taskId }; // i18n-data
    data.activity.unshift(entry);
    const task = data.tasks.find(item => item.id === taskId);
    if (task) { task.history ||= []; task.history.unshift({ ...entry }); }
    return file;
  }
  function usages(id) {
    return Object.entries(workspaceData).flatMap(([projectId, data]) => data.files.filter(file => file.documentId === id).map(file => ({ projectId, file, name: getProject(projectId)?.name || projectId, archived: data.lifecycle === "archived" })));
  }
  function sync() {
    hydrate(workspaceData, documentLibrary, false);
    for (const [projectId, data] of Object.entries(workspaceData)) {
      for (const task of data.tasks) for (const request of task.requests || []) for (const round of request.rounds || []) {
        for (const ref of round.artifacts || []) {
          const file = data.files.find(file => file.id === ref.fileId);
          const doc = file && find(file.documentId);
          if (!doc || !doc.versions.some(version => version.id === ref.versionId)) continue;
          const base = { projectId, taskId: task.id, requestId: request.id, roundId: round.id, versionId: ref.versionId, person: round.person || request.person || "", channel: "任務協作紀錄", actor: round.actor || "未記錄", recordedAt: round.recordedAt || (request.direction === "inbound" ? round.repliedAt || "" : round.recordedAt || "") }; // i18n-data
          const inbound = request.direction === "inbound";
          const derived = (type, values) => {
            if (type === "receipt_confirmed") {
              const legacy = doc.events.find(item => item.requestId === request.id && item.roundId === round.id && item.versionId === ref.versionId && item.type === "confirmed");
              if (legacy) legacy.type = "receipt_confirmed";
            }
            // Imported copies remap IDs. Match the relationship, not a constructed ID.
            if (doc.events.some(item => item.roundId === round.id && item.versionId === ref.versionId && item.type === type && !item.undone)) return;
            if (doc.events.some(item => item.id === values.id)) values.id += "-" + crypto.randomUUID().slice(0, 8); // taken back before and done again: a line of its own
            return event(doc, type, values);
          };
          if (inbound ? round.receivedDate : round.sentDate) derived(inbound ? "received" : "provided", { ...base, id: `${round.id}-${ref.versionId}-transfer`, date: inbound ? round.receivedDate : round.sentDate, note: round.note || request.title, verification: "manual" });
          let response = round.repliedAt && { state:round.state, at:round.repliedAt, date:round.replyDate, note:round.reply };
          if (round.items?.some(row => row.response)) {
            const rows = round.items.filter(row => row.artifacts.some(artifact => artifact.versionId === ref.versionId));
            response = rows.find(row => row.response?.state === "revise")?.response ||
              (rows.length && rows.every(row => row.response?.state === "accepted") && rows.map(row => row.response).sort((a,b) => b.at.localeCompare(a.at))[0]);
          }
          if (response && ["revise", "accepted"].includes(response.state)) derived(response.state === "revise" ? inbound ? "incomplete" : "returned" : inbound ? "receipt_confirmed" : "confirmed", { ...base, id: `${round.id}-${ref.versionId}-${response.state}`, relatedEventId: doc.events.find(item => item.roundId === round.id && item.versionId === ref.versionId && item.type === (inbound ? "received" : "provided") && !item.undone)?.id || "", recordedAt: response.at, date: response.date || localISODate(new Date(response.at)), note: response.note || response.reply || "", verification: "manual" });
        }
      }
    }
  }
  // The round a task's record took back: what the documents' own history says of it is marked too, not removed.
  function markUndone(roundId, which, mark) {
    for (const doc of documentLibrary.documents) for (const item of doc.events) if (item.roundId === roundId && !item.undone && which(item)) item.undone = { ...mark };
  }
  function snapshot() { sync(); return { projects: projectRegistry(), workspaceData: clone(workspaceData), documentLibrary: clone(documentLibrary), deletionLog: clone(deletionLog) }; }
  function restore(state) {
    if (state.deletionLog) deletionLog.splice(0, deletionLog.length, ...clone(state.deletionLog));
    documentLibrary.documents = clone(state.documentLibrary?.documents || []);
    for (const id of Object.keys(workspaceData)) delete workspaceData[id];
    Object.assign(workspaceData, clone(state.workspaceData)); hydrate(workspaceData);
  }
  function mutate(change) {
    const before = snapshot();
    try { const result = change(); if (!saveWorkspaceData()) throw new Error(workspaceSaveError || t("say.notStored")); refreshProjectDataSurface(); return result; }
    catch (error) { (window.workspaceManager?.rollback || restore)(before); refreshProjectDataSurface(); throw error; }
  }
  function ingest(records, context) {
    const data = context.projectId ? workspaceData[context.projectId] : null;
    const targetFile = context.fileId ? data?.files.find(file => file.id === context.fileId) : null;
    const targetId = context.documentId || targetFile?.documentId;
    if ((context.fileId || context.documentId) && !find(targetId)) throw i18n.error("say.updateDocGone");
    if (targetId && context.baseVersionId && current(find(targetId))?.id !== context.baseVersionId) throw i18n.error("say.docNewer");
    return records.map(body => {
      const matches = documentLibrary.documents.filter(doc => !doc.archived && current(doc)?.sha256 === body.sha256);
      let doc = targetId ? find(targetId) : !context.forceNew && matches.length === 1 ? matches[0] : null;
      const created = !doc;
      if (!doc) { doc = { id: uid("doc"), name: body.name, aliases: [], versions: [], events: [] }; documentLibrary.documents.push(doc); }
      let version = current(doc);
      const changed = version?.sha256 !== body.sha256;
      if (changed) {
        const previous = version, followsFile = !created && previous && doc.name === previous.name; // a name the person chose by hand is kept
        version = { id: uid("version"), name: body.name, blobId: body.id, size: body.size, type: body.type, sha256: body.sha256, date: context.date || localISODate(), createdAt: new Date().toISOString(), source: "stored", note: context.note || "" };
        doc.versions.push(version); doc.currentVersionId = version.id;
        Object.assign(doc, { source: "stored", url: "", size: formatFileSize(body.size), date: version.date });
        if (followsFile) doc.name = body.name; // display the current version's file name; earlier versions keep theirs
      }
      doc.aliases = [...new Set([...(doc.aliases || []), body.name])];
      event(doc, context.eventType || (created ? "added" : changed ? "updated" : "reused"), { quiet: Boolean(context.quiet), date: context.date || localISODate(), versionId: version.id, person: context.person || "", channel: context.channel || "", note: context.note || (changed ? "" : "內容與目前版本相同，沿用已存內容"), originalName: body.name, projectId: context.projectId || "", taskId: context.kind === "task" ? context.id || "" : context.kind === "issue" ? data?.issues.find(issue => issue.id === context.id)?.taskId || "" : "", issueId: context.kind === "issue" ? context.id : "" });
      return data ? link(doc.id, context.projectId, context.kind === "task" ? context.id : "", context.kind === "issue" ? context.id : "") : doc;
    });
  }
  try { validate(documentLibrary); hydrate(workspaceData); }
  catch (error) { workspaceLoadError = (console.warn(error), t("say.libraryUnreadable")); }
  window.documentModel = { find, current, validate, hydrate, event, link, source, usages, sync, markUndone, snapshot, restore, mutate, ingest };
})();
