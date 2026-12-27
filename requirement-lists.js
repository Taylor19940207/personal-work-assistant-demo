function workUsesFile(task, fileId) {
  const includes = refs => refs?.some(ref => ref.fileId === fileId);
  return includes(task.listOutput?.refs) || (task.requests || []).some(req =>
    includes(req.unfiled) || req.items?.some(item => includes(item.refs) || item.history?.some(entry=>includes(entry.refs))) ||
    req.rounds?.some(round => includes(round.artifacts)));
}
// A list belongs to one request. Its rows describe expected results, separately from filenames.
function createRequirementLists({ form, field, select, action, uid, record, normalize, track, artifactFields, withArtifacts, saved, flushRecords, dialog, dueText, dueChange }) {
  const e = escapeHTML;
  // Which state an item is in, for the form and for its record: item.*; on a row it is the tag of every other list (itemTag).
  const statuses = () => ({ missing: t("item.missing"), checking: t("item.checking"), revise: t("item.revise"), ready: t("item.ready") });
  function names(text) { return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean); }
  function newRows(text) {
    return names(text).map(title => ({id:uid("item"), title, state:"missing", note:"", refs:[]}));
  }
  function fields() {
    return `${field(t("say.listItems"), "itemNames", "", "textarea")}<details class="d-work-options"><summary>${t("say.listMore")}</summary><div>${field(t("say.listName"), "listTitle")}${field(t("say.sendTo"), "listPerson")}${field(t("say.listDue"), "listDue", "", "date")}</div></details>`;
  }
  function create(task, values) {
    const items = newRows(values.get("itemNames") || "");
    if (!items.length) return;
    const list = {id:uid("request"),title:values.get("listTitle")?.trim() || "準備清單", // i18n-data
      person:values.get("listPerson")?.trim() || "",due:values.get("listDue") || "",state:"preparing",direction:"outbound",rounds:[],items};
    task.requests ||= []; task.requests.push(list);
    return list;
  }
  const listName = req => i18n.constant(req.title);
  function uniq(refs) { return [...new Map(refs.map(ref => [ref.fileId + "/" + ref.versionId,ref])).values()]; }
  const mineToCheck = work => { const to = work?.requests?.find(req => req.assignment)?.returnTo; return !to || to === "我"; }; // i18n-data
  // Handed in and not looked at yet, by me: the check of the hand-in is the one check, a list has none of its own beside it.
  const awaitsCheck = work => { const req = work?.requests?.find(item => item.assignment); return req?.state === "checking" && mineToCheck(work) ? req : null; };
  function workResult(work) {
    if (!work) return null;
    const handoff = work.requests?.find(req => req.assignment)?.rounds.at(-1);
    const received = handoff?.receivedDate && handoff.state !== "revise" ? {id:handoff.id,refs:handoff.artifacts || [],note:handoff.note || "",at:handoff.recordedAt,receivedDate:handoff.receivedDate,
      checkedAt:handoff.state === "accepted" && mineToCheck(work) ? handoff.repliedAt || handoff.recordedAt || "accepted" : ""} : null;
    if (work.listOutput && (!received || work.listOutput.at >= received.at)) return work.listOutput;
    return received;
  }
  function rowView(data,item) {
    const source = data.tasks.find(work => work.id === item.sourceId);
    const output = workResult(source);
    const changed = Boolean(item.sourceId && (output?.id || "") !== (item.seenOutput || ""));
    // 同一份只核對一次: what I accepted as a hand-in is ready here too. Read from that check, never written down a second time, so taking it back (復原) takes it back here.
    // Not for what nobody has looked at (files of the item's own), nor for what I said about the item afterwards.
    const said = item.history?.findLast(entry => !entry.undone)?.at || "", unseen = item.state === "checking" && item.refs?.length > 0;
    const accepted = Boolean(item.sourceId && output?.checkedAt && !unseen && (changed || item.state === "checking" && output.checkedAt > said));
    const state = accepted ? "ready" : changed ? output ? "checking" : "missing" : item.state;
    return {source, output, accepted, state, refs:uniq([...(item.refs || []), ...(output?.refs || [])])};
  }
  function itemSnapshot(data,item) {
    const view=rowView(data,item);
    return {itemId:item.id,title:item.title,note:[item.note,view.output?.note].filter(Boolean).join(" · "),
      sourceId:item.sourceId || "",outputId:view.output?.id || "",approvalId:item.approvalId || "",artifacts:structuredClone(view.refs)};
  }
  function submitted(req,snapshot) {
    const round = req.rounds.findLast(r => r.items?.some(entry => entry.itemId === snapshot.itemId));
    const previous = round?.items.find(entry => entry.itemId === snapshot.itemId);
    if (!previous) return null;
    const {response, ...sent} = previous;
    const state = response?.state || round.state;
    return state !== "revise" && JSON.stringify(sent) === JSON.stringify(snapshot) ? {round, state} : null;
  }
  function unsent(data, req) {
    return req.items.filter(item => rowView(data,item).state === "ready" && !submitted(req,itemSnapshot(data,item)));
  }
  const hasUnsent = (data, req) => unsent(data, req).length > 0;
  // Accepted since the list was sent or closed: it has to go out again.
  const hasNewer = (data, req) => req.items.some(item => rowView(data,item).accepted && !submitted(req,itemSnapshot(data,item)));
  const waitsOn = (data, req, workId) => req.items.some(item => item.sourceId === workId && rowView(data,item).state === "missing");
  function stats(data,req) { return req.items.filter(item => rowView(data,item).state === "ready").length; }
  function nextItem(data, req) {
    const rows = req.items.map(item => ({ item, ...rowView(data, item) }));
    return rows.find(row => row.state === "checking" && row.output)
      || rows.find(row => row.state === "checking")
      || rows.find(row => row.state === "revise")
      || rows.find(row => row.state === "missing" && !row.source)
      || rows.find(row => row.state === "missing");
  }
  function refButton(data,ref,context="") {
    const file = data.files.find(f => f.id === ref.fileId);
    const v = file?.versions.find(v => v.id === ref.versionId);
    const label = e(ref.name || v?.name || t("item.doc")) + " · " + e(ref.versionLabel || (v ? "v"+(file.versions.indexOf(v)+1) : t("item.keptVersion")));
    if (v?.blobId) return `<button type="button" class="d-action" data-workspace-action="open-file" data-file="${e(file.documentId)}" data-version="${e(v.id)}" data-preview-context="${e(context)}">${label}</button>`;
    if (v?.url && /^https?:\/\//i.test(v.url)) return `<a href="${e(v.url)}" target="_blank" rel="noopener noreferrer">${label} ${ic("out", "sm")}</a>`;
    return `<span>${label}</span>`;
  }
  // ---- One list is one group of strands on the task page (delivery.js draws them, all kinds alike). An item that comes from another task is in the state of that task.
  function strand(data, task, req, item) {
    const view = rowView(data, item), { state, source, output, refs, accepted } = view, due = source && deliveryModel.dueInfo(source), person = source?.requests?.find(entry => entry.assignment && !["accepted", "cancelled"].includes(entry.state))?.person;
    const kind = state === "ready" ? "done" : state === "checking" ? "check" : state === "revise" ? "supply" : due?.overdue ? "late" : person ? "waiting" : source && source.status !== "queue" && source.status !== "done" ? source.status === "cancelled" ? "supply" : "doing" : "queue";
    const word = { check: t("state.check"), supply: state === "revise" ? t("state.supply") : t("row.sourceCancelled"), late: due?.short, waiting: person && waitWords(person) }[kind] || "", of = `data-delivery-action="list-item" data-work="${e(task.id)}" data-item="${e(req.id)}" data-row="${e(item.id)}"`;
    const visit = source && state === "missing" && { label: t("task.visit", { name: source.title }), attrs: of.replace("list-item", "list-visit") }, day = source && state === "missing" && normalizeDateValue(source.due);
    const step = item.stepId && data.tasks.find(work => work.id === item.stepId && work.parentId === task.id && work.status !== "done");
    return { id: item.id, kind, s: stateLook(kind).slice(2), word, words: word ? stateWord(kind, e(word), { title: word }) : "", days: kind === "late" ? Math.abs(due.days) : 0, title: item.title,
      note: [state === "ready" && submitted(req, itemSnapshot(data, item)) && t("item.sent"), item.note, source && (output ? t(accepted ? "item.fromChecked" : "item.from", { name: source.title }) : t("state.waitTask", { name: source.title })), output?.note, step?.title, refs.length && t("rec.docs", { n: refs.length })].filter(Boolean).join(" · "),
      about: "", doneWord: t("item.ready"), date: day ? calendarDate(day) : "", act: kind === "done" ? null : visit || { label: t(kind === "check" ? "do.checkItems" : "do.openItem"), attrs: of }, name: of, cls: "rl-item",
      more: key("item", task.id, `data-item="${e(req.id)}" data-row="${e(item.id)}"`, "item/" + item.id, item.title) };
  }
  const key = (part, work, of, menuKey, name) => `<button type="button" class="ib" data-delivery-action="part-menu" data-part="${part}" data-work="${e(work)}" ${of} data-menu-key="${e(menuKey)}" aria-label="${tx("row.more", { name })}" title="${t("row.moreTip")}" aria-haspopup="menu" aria-expanded="false">${ic("more")}</button>`;
  function strands(data, task, req, open) {
    const of = `data-item="${e(req.id)}"`, waiting = req.rounds.map((round, index) => ({ round, index })).filter(({ round }) => round.state === "waiting"), ready = stats(data, req) === req.items.length;
    // Sent and not answered: that is a strand too, in the other one's hands, with the one thing to do about it.
    const sent = waiting.map(({ round, index }) => { const word = waitWords(round.person || req.person); return { id: round.id, kind: "waiting", s: "wait", word, words: stateWord("waiting", e(word), { title: word }), days: 0, title: t("item.sending", { n: index + 1 }), note: [t("task.sentOn", { day: dayLabel(round.sentDate) }), (round.items || []).filter(row => !row.response).map(row => row.title).join(t("list.comma"))].filter(Boolean).join(" · "), about: "", date: normalizeDateValue(req.expectedDate) ? calendarDate(req.expectedDate) : "", extra: true, press: true,
      act: { label: t("do.reply"), attrs: `data-delivery-action="round-reply" data-work="${e(task.id)}" ${of} data-round="${e(round.id)}"` }, name: `data-road="rounds" data-strand-of="${e(req.id)}"` }; });
    return { id: req.id, kind: "list", name: isDefault(req) ? t("task.list") : listName(req), attrs: `data-request-id="${e(req.id)}"`, items: [...req.items.map(item => strand(data, task, req, item)), ...sent], waits: sent.length, rounds: rounds(data, req), form: true, plus: open && t("item.append"),
      note: [req.person, req.due && t("row.due", { day: calendarDate(req.due) }), req.state === "accepted" && t("item.confirmed")].filter(Boolean).join(" · "),
      button: ready && hasUnsent(data, req) && open ? { label: t("do.sent"), attrs: `data-delivery-action="list-submit" data-work="${e(task.id)}" ${of}` } : null, more: key("list", task.id, of, "list/" + req.id, listName(req)) };
  }
  // Every time the list went out and what came back, in order. The marks are those of the time line.
  function rounds(data, req) {
    return req.rounds.flatMap((round, index) => {
      const sent = { day: normalizeDateValue(round.sentDate), kind: "", words: [t("item.sending", { n: index + 1 }), round.person, (round.items || []).map(row => row.title).join(t("list.comma")) || i18n.constant(round.note || "")].filter(Boolean).join(" · "), refs: (round.items || []).flatMap(row => row.artifacts || []).concat(round.artifacts || []) };
      const back = round.items?.some(row => row.response) ? round.items.filter(row => row.response).map(row => ({ day: normalizeDateValue(row.response.date), kind: row.response.state === "revise" ? "u" : "d", words: [row.title, t(row.response.state === "revise" ? "item.sentBack" : "item.confirmed"), row.response.reply].filter(Boolean).join(" · ") }))
        : ["accepted", "revise"].includes(round.state) ? [{ day: normalizeDateValue(round.replyDate), kind: round.state === "revise" ? "u" : "d", words: [t(round.state === "revise" ? "say.sentBack" : "say.theyConfirmed"), i18n.constant(round.reply || "")].filter(Boolean).join(" · ") }] : round.state === "waiting" ? [{ day: normalizeDateValue(req.expectedDate), kind: "o", words: t("task.expectReply") }] : [];
      return [sent, ...back];
    });
  }
  function append(data, task, req, names) {
    const rows = names.map(title => ({ id: uid("item"), title, state: "missing", note: "", refs: [] }));
    req.items.push(...rows); editable(req); record(data, task, said("stored.listItemIn"), listOf(names));
  }
  const isDefault = req => req.title === "準備清單"; // i18n-data: the name a list is stored under when none was given
  // Behind 「⋯」 of a list, or of one of its items.
  function menu(part, data, task, listId, rowId) {
    const req = task.requests.find(entry => entry.id === listId), item = req?.items?.find(entry => entry.id === rowId), of = `data-work="${e(task.id)}" data-item="${e(listId)}"`;
    if (!req?.items) return [];
    const go = (label, name, more = "") => ({ label, attrs: `data-delivery-action="${name}" ${of} ${more}` });
    if (part === "list") return [go(t("item.append"), "list-append"), go(t("item.batch"), "list-batch"), hasUnsent(data, req) && go(t("do.sent"), "list-submit"), req.rounds.length && { label: t("task.rounds", { n: req.rounds.length }), attrs: `data-road="rounds" data-strand-of="${e(req.id)}"` }, req.unfiled?.length && go(t("item.unfiled", { n: req.unfiled.length }), "list-unfiled"), go(t("item.settings"), "list-settings")].filter(Boolean);
    if (!item) return [];
    const { source, refs } = rowView(data, item), row = `data-row="${e(rowId)}"`, context = [task.title, listName(req), item.title].join(" / ");
    const docs = refs.map(ref => {
      const file = data.files.find(entry => entry.id === ref.fileId), version = file?.versions.find(entry => entry.id === ref.versionId), label = e(t("item.openDoc", { name: ref.name || version?.name || t("item.doc") }));
      if (version?.blobId) return { label, attrs: `data-workspace-action="open-file" data-file="${e(file.documentId)}" data-version="${e(version.id)}" data-preview-context="${e(context)}"` };
      return version?.url && /^https?:\/\//i.test(version.url) ? { label, href: e(version.url), target: "_blank", icon: "out" } : null;
    }).filter(Boolean);
    return [go(t("do.openItem"), "list-item", row), ...docs, source && go(e(t("item.visit", { name: source.title })), "list-visit", row), { ...go(t("item.remove"), "list-remove", row), last: true }].filter(Boolean);
  }
  // The case a form writes to is the one its task lives in, not whichever is on screen by then.
  const caseOf = data => Object.keys(workspaceData).find(id => workspaceData[id] === data);
  function editable(req) { if (req.state === "waiting" || req.state === "accepted") req.state="preparing"; }
  function addList(data,task) {
    form(t("say.addList"),e(task.title),fields(),t("item.makeList"),values=>{
      if (!create(task,values)) throw i18n.error("item.needOne");
      record(data,task,said("stored.listAdd"),task.requests.at(-1).title);
    });
  }
  function pin(file) {
    const v=documentModel.current(file);
    return {fileId:file.id,versionId:v.id,name:v.name,versionLabel:"v"+(file.versions.indexOf(v)+1)};
  }
  function rowForm(data,task,req,item) {
    const {source,state}=rowView(data,item);
    const currentId = item.sourceId || "";
    const candidates = data.tasks.filter(work => work.id !== task.id && !related(data, work.id, task.id));
    const choices = [["", t(currentId ? "item.toOwn" : "item.own")]];
    for (const work of candidates) choices.push([work.id, work.title]);
    if (currentId && !candidates.some(work => work.id === currentId)) choices.push([currentId, source?.title || t("say.taskGone")]);
    const delegateValue = "@new-assignment";
    if (!currentId) choices.push([delegateValue, t("item.newAssigned")]);
    const activeStep = data.tasks.find(step => step.id === item.stepId && step.parentId === task.id && taskOpen(step));
    const history = item.history?.length ? '<details class="d-work-options"><summary>'+t("item.history", { n: item.history.length })+'</summary>'+item.history.slice().reverse().map(entry=>
      '<p>'+e(entry.undone ? t("rec.undone", { title: dayLabel(entry.date) }) : dayLabel(entry.date))+' · '+e([statuses()[entry.state], entry.note].filter(Boolean).join(" · "))+'</p>'+entry.refs.map(ref=>refButton(data,ref)).join(" ")).join("")+'</details>' : "";
    const replace = item.refs.length ? select(t("item.docUse"),"replace",[["",t("item.docAnother")],...item.refs.map(ref=>[ref.fileId,t("item.docUpdate", { name: ref.name })])],"") : "";
    form(e(item.title),e([task.title,listName(req)].join(" / ")),
      '<div data-link-preview aria-live="polite"></div>' +
      select(t("item.stateNow"),"rowState",Object.entries(statuses()),state) +
      field(t("item.note"),"rowNote",item.note,"textarea") +
      select(t("item.source"), "source", choices, currentId) +
      '<div data-new-assignment hidden>'+field(t("say.owner"),"assignee")+field(t("say.handInOptional"),"due","","date")+'</div>' +
      '<details class="d-work-options"><summary>'+t("item.addDocs")+'</summary><div>'+artifactFields(data,task)+replace+field(t("say.sourceUrl"),"rowUrl","","url")+
      ((item.refs || []).length ? '<fieldset><legend>'+t("item.keptDocs")+'</legend>'+item.refs.map((ref,i)=>`<label class="d-check"><input type="checkbox" name="keep" value="${i}" checked><span>${e(ref.name)} · ${e(ref.versionLabel)}</span></label>`).join("")+'</fieldset>' : "")+'</div></details>'+
      history + '<details class="d-work-options"><summary>'+t("item.rename")+'</summary>'+field(t("item.name"),"rowTitle",item.title,"text",true)+action(t("item.remove"),"list-remove",task.id,'data-item="'+e(req.id)+'" data-row="'+e(item.id)+'"')+'</details>'+
      (activeStep ? '<p>'+tx("item.mySub", { name: activeStep.title })+'</p>' :
        '<details class="d-work-options"><summary>'+t("item.addSub")+'</summary>'+field(t("say.subName"),"step")+'</details>'),
      t("item.save"),values=>{
        const selectedId = values.get("source");
        const delegate = selectedId === delegateValue;
        const newSource = candidates.find(work => work.id === selectedId) || (selectedId === currentId ? source : null);
        if (selectedId && !delegate && !newSource && selectedId !== currentId) throw i18n.error("item.pickTask");
        const assignee = delegate ? values.get("assignee").trim() : "";
        if (delegate && !assignee) throw i18n.error("say.needOwner");
        const linkedOutput = workResult(newSource);
        const sourceChanged = selectedId !== currentId;
        const stepTitle = (values.get("step") || "").trim();
        const url=String(values.get("rowUrl")||"").trim();
        if(url && !/^https?:\/\//i.test(url)) throw i18n.error("say.httpOnly");
        const title=values.get("rowTitle").trim(); if(!title) throw i18n.error("item.needName");
        let next=values.get("rowState"); const note=values.get("rowNote").trim();
        if(next==="revise" && !note) throw i18n.error("item.needWhat");
        if(newSource && next==="ready" && awaitsCheck(newSource)) throw i18n.error("item.checkFirst", { name: newSource.title });
        if((newSource || delegate) && !linkedOutput && next==="ready") throw i18n.error("item.needHandIn");
        const kept=values.getAll("keep").map(i=>item.refs[Number(i)]);
        const uploading=values.getAll("upload").some(f=>f.name);
        const replaceId=values.get("replace");
        if(replaceId && !uploading) throw i18n.error("item.needVersion");
        const target=data.files.find(file=>file.id===replaceId);
        const context=target ? {fileId:target.id,baseVersionId:documentModel.current(target)?.id} : {};
        const selecting=values.getAll("artifact").length || values.getAll("libraryDocument").length;
        if(!sourceChanged && !stepTitle && !uploading && !selecting && !url && kept.length===item.refs.length && next===state && title===item.title && note===item.note) throw i18n.error("item.noChange");
        return withArtifacts(data,task,values,added=>{
          const undo=track(data,task,req);
          if(url) added.push(pin(documentModel.source({url,projectId:caseOf(data),kind:"task",id:task.id})));
          const updated=uniq([...kept.filter(old=>!added.some(ref=>ref.fileId===old.fileId && ref.versionId!==old.versionId)),...added]);
          const refsChanged=JSON.stringify(updated)!==JSON.stringify(item.refs || []);
          if(refsChanged && next===state && next!=="checking") next="checking";

          let linkedId = selectedId;
          if (delegate) {
            linkedId = uid("work");
            const due = values.get("due");
            data.tasks.push({id:linkedId,title,parentId:task.id,required:true,status:"queue",due,
              requests:[{id:uid("request"),assignment:true,direction:"inbound",state:"waiting",title,person:assignee,returnTo:"我",due,expectedDate:due,rounds:[]}]}); // i18n-data
            normalize(data);
          }
          if (stepTitle) {
            item.stepId = uid("step");
            data.tasks.push({id:item.stepId,title:stepTitle,parentId:task.id,status:"queue",priority:"normal",required:true,owner:"",criteria:"",due:"",dueTime:"",detail:"",requests:[],checklist:[]});
            normalize(data);
          }
          const rowChanged = sourceChanged || title!==item.title || note!==item.note || refsChanged || next!==state;
          if (rowChanged) {
            Object.assign(item,{title,refs:updated,state:next,note,sourceId:linkedId,seenOutput:linkedOutput?.id || ""});
            if (next==="ready") item.approvalId=uid("approval");
            item.history ||= [];
            item.history.push({id:uid("row-event"),date:localISODate(),at:new Date().toISOString(),state:next,note,
              sourceId:linkedId,refs:structuredClone(uniq([...updated,...(linkedOutput?.refs || [])]))});
            editable(req);
          }
          const relationship = sourceChanged ? changed("", source?.title || "自行準備", delegate ? title+"（"+assignee+"）" : newSource?.title || "自行準備") : null; // i18n-data
          record(data,task,listOf([item.title,said({missing:"stored.rMissing",checking:"stored.vReview",revise:"stored.rRevise",ready:"stored.rReady"}[next])],"dot"),[relationship?.piece,note,stepTitle && said("stored.subNamed",{x:stepTitle})],
            {...allChanges(relationship),...(rowChanged && !delegate && !stepTitle ? undo() : {})}); // a task was made along with it: that is not undone by the way
        },context);
      }, () => focusRow(req.id,item.id));
    const editor = dialog.querySelector("form");
    const sourceField = editor.elements.source;
    const stateField = editor.elements.rowState;
    const submit = editor.querySelector('[type="submit"]');
    function preview() {
      const selected = sourceField.value;
      const delegate = selected === delegateValue;
      const work = data.tasks.find(work => work.id === selected);
      const result = workResult(work);
      const retained = item.refs.filter((_,i)=>editor.querySelector('[name="keep"][value="'+i+'"]')?.checked);
      const attachments = uniq([...retained,...(result?.refs || [])]);
      const handedIn = awaitsCheck(work);
      const message = delegate ? "" : handedIn ? t("item.handedIn") : work ? t(result ? "item.result" : "item.waitResult") :
        currentId ? t("item.willOwn") : candidates.length ? "" : t("item.noOther");
      editor.querySelector("[data-link-preview]").innerHTML =
        (message ? "<p>"+e(message)+(result?.note ? " · "+e(result.note) : "")+"</p>" : "")+
        attachments.map(ref=>refButton(data,ref,[task.title,listName(req),item.title].join(" / "))).join(" ")+
        (handedIn ? " "+action(t("do.checkIn"),"home-check",work.id,'data-item="'+e(handedIn.id)+'" data-round="'+e(handedIn.rounds.at(-1).id)+'"') : "");
      const assignment = editor.querySelector("[data-new-assignment]");
      assignment.hidden = !delegate;
      editor.elements.assignee.disabled = !delegate;
      editor.elements.assignee.required = delegate;
      editor.elements.due.disabled = !delegate;
      stateField.querySelector('[value="ready"]').disabled = Boolean((work || delegate) && !result || handedIn);
    }
    preview();
    function signature() {
      return JSON.stringify([...new FormData(editor)].map(([key,val])=>
        [key, val instanceof File ? [val.name,val.size,val.name ? val.lastModified : 0] : val]));
    }
    const initial = signature();
    function syncSave() {
      const missingAssignee = sourceField.value === delegateValue && !editor.elements.assignee.value.trim();
      submit.disabled = missingAssignee || signature() === initial;
    }
    sourceField.addEventListener("change", ()=>{
      const result = workResult(data.tasks.find(work => work.id === sourceField.value));
      const hasMaterial = result || (!sourceField.value && item.refs.length);
      const checked = result?.checkedAt && !item.refs.length;
      const changedLinkState = checked ? "ready" : hasMaterial ? "checking" : "missing";
      stateField.value = sourceField.value === currentId ? state : changedLinkState;
      preview(); syncSave();
    });
    editor.addEventListener("change",event=>{if(event.target.name==="keep") preview();syncSave();});
    editor.addEventListener("input",syncSave);
    syncSave();
  }
  function related(data,from,target,seen=new Set()) {
    if (from===target) return true;
    if(seen.has(from)) return false;
    seen.add(from);
    const work=data.tasks.find(x=>x.id===from);
    const dependencies = [
      ...(work?.requests || []).flatMap(req => (req.items || []).map(item => item.sourceId)),
      ...(work?.conditions || []).map(condition => condition.workId),
      ...data.tasks.filter(child => child.required && child.parentId === from).map(child => child.id)
    ];
    return dependencies.some(id => id && related(data,id,target,seen));
  }
  function focusRow(requestId,rowId,position) {
    const list = projectRoomContent.querySelector(`[data-request-id="${CSS.escape(requestId)}"]`);
    const row = list?.querySelector(`.nm[data-row="${CSS.escape(rowId)}"]`);
    if (!row) return;
    const opening = [];
    for (let el = row.parentElement; el && el !== list.parentElement; el = el.parentElement) {
      if (el.tagName === "DETAILS" && !el.open) {
        opening.push(el); el.classList.add("rl-restoring"); el.open = true;
      }
    }
    // Wait for the expanded row to accept focus and the mobile dialog to unlock scrolling.
    requestAnimationFrame(() => {
      if (!row.isConnected || topDialog()) return;
      if (position) {
        projectRoomContent.scrollTop = position.room;
        window.scrollTo({top:position.page,behavior:"instant"});
      }
      const rect = row.getBoundingClientRect();
      const pane = projectRoomContent.getBoundingClientRect();
      const top = Math.max(0,pane.top,document.querySelector(".m-toolbar")?.getBoundingClientRect().bottom || 0);
      if (rect.top < top || rect.bottom > Math.min(innerHeight,pane.bottom)) row.scrollIntoView({block:"center",behavior:"instant"});
      row.focus({preventScroll:true});
      opening.forEach(el=>el.classList.remove("rl-restoring"));
    });
  }
  function outputForm(data,task){
    form(t("do.receive"),e(task.title),artifactFields(data,task)+field(t("item.url"),"url","","url")+field(t("item.resultNote"),"note","","textarea"),t("do.receive"),values=>{
      const url=values.get("url").trim(),note=values.get("note").trim();
      if(url && !/^https?:\/\//i.test(url)) throw i18n.error("say.httpOnly");
      if(!url && !note && !values.getAll("artifact").length && !values.getAll("libraryDocument").length && !values.getAll("upload").some(f=>f.name)) throw i18n.error("item.needResult");
      return withArtifacts(data,task,values,refs=>{
        if(url) refs.push(pin(documentModel.source({url,projectId:caseOf(data),kind:"task",id:task.id})));
        const before=task.listOutput ? structuredClone(task.listOutput) : null;
        task.listOutput={id:uid("output"),at:new Date().toISOString(),note,refs:uniq(refs)};
        record(data,task,said("stored.resultBack"),note || listOf(refs.map(r=>r.name)),{before:{status:task.status},undo:{status:task.status,output:{before,after:task.listOutput.id}},...(refs.length && {artifacts:uniq(refs)})});
      },{});
    });
  }
  function submitForm(data,task,req){
    const ready=req.items.filter(item=>rowView(data,item).state==="ready");
    if(!ready.length) return showToast(t("item.cantSend"));
    const choices=ready.map(item=>`<label class="d-check"><input type="checkbox" name="submittedItem" value="${e(item.id)}" ${submitted(req,itemSnapshot(data,item)) ? "" : "checked"}><span>${e(item.title)}</span></label>`).join("");
    form(t("do.sent"),e(listName(req)),field(t("say.sendTo"),"recipient",req.person,"text",true)+field(t("say.sentOn"),"date",localISODate(),"date",true)+
      '<fieldset><legend>'+t("item.sendingNow")+'</legend>'+choices+'</fieldset>',t("do.sent"),values=>{
      const date=values.get("date"),person=values.get("recipient").trim();
      if(!date || date>localISODate() || !person) throw i18n.error("item.needWhoWhen");
      const ids=new Set(values.getAll("submittedItem"));
      const items=req.items.filter(item=>ids.has(item.id)).map(item=>{
        if(rowView(data,item).state!=="ready") throw i18n.error("item.resultMoved");
        return itemSnapshot(data,item);
      });
      if(!items.length) throw i18n.error("item.needItems");
      const undo=track(data,task,req);
      req.rounds.push({id:uid("round"),state:"waiting",sentDate:date,recordedAt:new Date().toISOString(),actor:appSettings.me(),person,items,artifacts:uniq(items.flatMap(i=>i.artifacts))});
      req.state=req.items.every(item=>rowView(data,item).state==="ready" && submitted(req,itemSnapshot(data,item))) ? "waiting" : "preparing";
      req.person=person; record(data,task,said("stored.listSent",{x:req.title}),[onDay(date),person,said("stored.nItems",{n:items.length})], undo());
    });
  }
  function batchForm(data,task,req){
    form(t("item.batch"),e(listName(req)),fileField({label:t("item.files"),name:"batch",multiple:true})+fileField({label:t("item.orFolder"),name:"folder",folder:true})+'<div data-map-files></div>',t("item.intoList"),values=>{
      const files=[...dialog.querySelector('[name="batch"]').files,...dialog.querySelector('[name="folder"]').files];
      if(!files.length) throw i18n.error("item.needFiles");
      const targets=files.map((_,i)=>req.items.find(item=>item.id===values.get("map-"+i)));
      const keep=files.map((file,i)=>({file,item:targets[i]})).filter((_,i)=>values.get("map-"+i)!=="skip");
      if(!keep.length) throw i18n.error("item.needKeep");
      return workspaceManager.storeFiles(keep.map(k=>k.file),{projectId:caseOf(data),kind:"task",id:task.id},stored=>{
        stored.forEach((file,i)=>{
          const item=keep[i].item, ref=pin(file);
          if(item) { item.refs=uniq([...item.refs,ref]);item.state="checking"; }
          else req.unfiled=uniq([...(req.unfiled || []),ref]);
        });
        editable(req);record(data,task,said("stored.listBatch"),said("stored.nDocs",{n:keep.length}));flushRecords();
      }).then(()=>saved);
    });
    const inputs=[...dialog.querySelectorAll('input[type="file"]')];
    let visibleFiles=[];
    const render=()=>{
      const prior=new Map(visibleFiles.map((file,i)=>[file,dialog.querySelector('[name="map-'+i+'"]').value]));
      visibleFiles=inputs.flatMap(input=>[...input.files]);
      const options=[["",t("item.later")],...req.items.map(item=>[item.id,item.title]),["skip",t("item.skip")]];
      dialog.querySelector("[data-map-files]").innerHTML=visibleFiles.map((file,i)=>
        select(e(file.webkitRelativePath || file.name),"map-"+i,options,prior.get(file) || "")).join("");
    };
    inputs.forEach(input=>input.onchange=render);
  }
  function handle(name,data,task,req,rowId){
    if(name==="list-new") return addList(data,task);
    if(name==="list-output") return outputForm(data,task);
    if(!req?.items) return;
    const item=req.items.find(i=>i.id===rowId);
    if(name==="list-item" && item) return rowForm(data,task,req,item);
    if(name==="list-visit" && item && data.tasks.some(work=>work.id===item.sourceId))
      return openProjectRoom(uiState.projectId,"board",true,item.sourceId,{request:req.id,row:item.id});
    if(name==="list-remove" && item) {
      dialog.close();
      return form(tx("item.removeTitle", { name: item.title }),t("item.removeKeeps"), "", t("item.removeGo"),()=>{
        if(req.items.length===1 && req.rounds.length) throw i18n.error("item.keepLast");
        req.items=req.items.filter(other=>other.id!==item.id);
        if(!req.items.length)task.requests=task.requests.filter(other=>other.id!==req.id);
        else editable(req);
        record(data,task,said("stored.listItemOut"),item.title);
      });
    }
    if(name==="list-submit") return submitForm(data,task,req);
    if(name==="list-unfiled") return form(t("item.unfiledTitle"),e(listName(req)),
      req.unfiled.map((ref,i)=>select(e(ref.name),"place-"+i,[["",t("item.later")],...req.items.map(item=>[item.id,item.title])],"")).join(""),t("item.saveFiled"),values=>{
        if (!req.unfiled.some((_,i)=>values.get("place-"+i))) throw i18n.error("item.needPlace");
        req.unfiled=req.unfiled.filter((ref,i)=>{
          const item=req.items.find(row=>row.id===values.get("place-"+i));if(!item)return true;
          item.refs=uniq([...item.refs,ref]);item.state="checking";return false;
        });
        editable(req);record(data,task,said("stored.listFiled"),req.title);
      });
    if(name==="list-batch") return batchForm(data,task,req);
    if(name==="list-settings") return form(t("item.settings"),e(task.title),field(t("say.listName"),"title",listName(req),"text",true)+field(t("say.sendTo"),"person",req.person)+field(t("say.listDue"),"due",req.due,"date"),t("item.save"),v=>{
      const typed=v.get("title").trim(), was={title:req.title,person:req.person || "",due:req.due}, next={title:typed===listName(req) ? req.title : typed, // the default name stays the code it is
        person:v.get("person").trim(),due:v.get("due")};
      if (!next.title) throw i18n.error("item.needListName");
      const moved=dueChange("清單期限",dueText(was.due),dueText(next.due)); // i18n-data
      const changes=[changed("清單名稱",was.title,next.title), changed("送出對象",was.person || "未填",next.person || "未填"), moved].filter(Boolean); // i18n-data
      Object.assign(req,next);
      if (changes.length) record(data,task,said("stored.listUpdate"),[was.title===next.title && next.title,...changes.map(change=>change.piece)],allChanges(...changes));
    });
    if(name==="list-append") return form(t("item.append"),e(listName(req)),field(t("say.onePerLine"),"names","","textarea",true),t("item.add"),v=>{
      const rows=newRows(v.get("names")); if(!rows.length) throw i18n.error("item.needOne");
      req.items.push(...rows);editable(req);record(data,task,said("stored.listItemIn"),listOf(rows.map(i=>i.title)));
    });

  }
  function replyToRound(data, task, req, round, versionId) {
    const pending = (round.items || []).filter(row => !row.response);
    const chooseItems = pending.length > 1;
    const fields = chooseItems ? `<fieldset><legend>${t("say.repliedItems")}</legend>${pending.map(row =>
      `<label class="d-check"><input type="checkbox" name="row" value="${e(row.itemId)}" ${!versionId || row.artifacts.some(ref => ref.versionId === versionId) ? "checked" : ""}><span>${e(row.title)}</span></label>`).join("")}</fieldset>` : "";
    form(t("do.reply"), e([listName(req), round.person, round.sentDate && t("say.sentDay", { day: dayLabel(round.sentDate) }), pending.length === 1 && pending[0].title].filter(Boolean).join(" · ")),
      fields + select(t("say.replyResult"), "state", [["accepted",t("say.theyConfirmed")],["revise",t("say.sentBack")]], "accepted") +
      field(t("say.replyOn"), "date", localISODate(), "date", true) + field(t("say.replyNote"), "reply", "", "textarea"), t("say.saveReply"), values => {
        const state = values.get("state"), date = values.get("date"), reply = values.get("reply").trim();
        const rows = chooseItems ? pending.filter(row => values.getAll("row").includes(row.itemId)) : pending;
        if (chooseItems && !rows.length) throw i18n.error("say.pickReplied");
        if (round.state !== "waiting" || rows.some(row => row.response)) throw i18n.error("say.repliedReopen");
        if (!date || date > localISODate() || date < round.sentDate) throw i18n.error("say.replyBetween");
        if (state === "revise" && !reply) throw i18n.error("say.noteChange");
        const at = new Date().toISOString(), undo = track(data, task, req);
        for (const row of rows) {
          const item = req.items.find(item => item.id === row.itemId);
          const current = item && submitted(req, itemSnapshot(data, item))?.round === round;
          row.response = {state, reply, date, at};
          if (state !== "revise" || !current) continue;
          const view = rowView(data, item);
          Object.assign(item, {state:"revise", note:reply, seenOutput:view.output?.id || ""});
          item.history ||= [];
          item.history.push({id:uid("row-event"), date, at, state:"revise", note:reply, refs:structuredClone(view.refs)});
        }
        if (!round.items?.length || round.items.every(row => row.response)) {
          const returned = round.items?.some(row => row.response.state === "revise");
          Object.assign(round, {state:returned ? "revise" : state, reply, replyDate:date, repliedAt:at});
        }
        const batch = rows.map(row => row.title).join("、") || req.title;
        const submittedRows = req.items.map(item => rowView(data,item).state === "ready" && submitted(req,itemSnapshot(data,item)));
        req.state = submittedRows.every(r => r?.state === "accepted") ? "accepted" : submittedRows.every(Boolean) ? "waiting" : "preparing";
        record(data, task, said(state === "revise" ? "stored.sentBack" : "stored.confirmed"), [req.title, batch, reply], undo());
      });
  }
  return {create,fields,strands,append,refButton,workResult,menu,handle,replyToRound,stats,unsent,hasUnsent,hasNewer,waitsOn,nextItem,newRows,focusRow};
}
