// Read-only calendar projection. A recorded event and an agreed date can share a day.
const workTimeline = (() => {
  const e = escapeHTML;
  const dayMs = 86400000;
  const labels = { actual: "已發生", current: "現況", plan: "預定", issue: "問題／退回" };
  const states = new Map();
  const scopes = new Map();
  const iso = day => new Date(day * dayMs).toISOString().slice(0, 10);
  const short = day => iso(day).slice(5).replace("-", "/");
  function dayOf(value) {
    if (!value) return null;
    let s = String(value);
    if (s.includes("T")) {
      const date = new Date(s);
      if (!Number.isFinite(+date)) return null;
      s = localISODate(date);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const day = Date.parse(s + "T00:00:00Z") / dayMs;
    return Number.isFinite(day) && iso(day) === s ? day : null;
  }
  function collect(project, focus, today) {
    const data = workspaceData[project.id], events = [];
    function add(task, value, kind, title, note = "", target = {}) {
      const day = dayOf(value);
      if (day !== null) events.push({ project, task, day, kind, title, note, ...target });
    }
    if (!focus) {
      if (data.lifecycle !== "completed") add(null, data.deadlineDate, "plan", "預計對外交付", data.goal.title, {delivery:true});
      const deliveries = (data.goal.history || []).filter(row => row.action === "accept");
      for (const row of deliveries) add(null, row.date || row.at, "actual", "已對外交付", [row.recipient, row.result].filter(Boolean).join(" · "), {refs:row.artifacts,delivery:true});
      if (!deliveries.length) add(null, data.goal.acceptedAt, "actual", "已對外交付", data.goal.title, {delivery:true});
    }
    // A task page shows the task and everything below it; the case page shows every task.
    const inScope = focus ? new Set([focus.id, ...(window.deliveryModel?.descendants(data, focus.id) || []).map(item => item.id)]) : null;
    const dueOf = task => { const info = window.deliveryModel?.dueInfo(task); return {overdue: Boolean(info?.overdue), late: info?.overdue ? info.short : ""}; }; // one judgement of "late" for the whole site
    for (const task of focus ? data.tasks.filter(item => inScope.has(item.id)) : data.tasks) {
      if (task.status === "cancelled") continue; // cancelled work has no dates to keep
      const put = (value, kind, title, note, target) => add(task, value, kind, title, note, target);
      // A plain sub-task has a lane of its own like any other task and says the same things there:
      // its date once (marked late when it is), and 任務已完成 when ticked.
      if (task !== focus && window.deliveryModel?.isLight(data, task)) {
        if (task.status !== "done") put(task.due, "plan", task.title, "任務期限", dueOf(task));
        else put(task.completedAt, "actual", "任務已完成", task.completionNote);
        continue;
      }
      const active = task.status !== "done";
      if (active) put(task.due, "plan", task.title, "任務期限", dueOf(task));
      else put(task.completedAt, "actual", "任務已完成", task.completionNote);
      if (data.lifecycle !== "completed" && data.lifecycle !== "archived" && ["doing","review"].includes(task.status)) {
        const waiting = task.requests.filter(r => ["waiting","revise","checking"].includes(r.state));
        const detail = waiting.map(r => r.state === "checking" || r.state === "revise" && r.direction !== "inbound" ? [r.state === "checking" ? "待核對" : "需修改", r.person, r.title].filter(Boolean).join(" · ") : [waitText(r.person), r.title].filter(Boolean).join(" · "));
        const status=data.lifecycle==="paused" ? "案件暫緩" : task.status === "review" ? "待核對" : "進行中";
        put(iso(today), "current", status, detail.join("／") || task.detail);
      }
      for (const m of task.milestones) {
        const target = {route:"open-milestone", item:m.id};
        const dates = [m.plannedDate && "預計 " + m.plannedDate, m.committedDate && "約定 " + m.committedDate];
        const note = [...dates, m.note].filter(Boolean).join(" · ");
        if (m.actualDate) put(m.actualDate, "actual", m.title, note, target);
        else put(m.committedDate || m.plannedDate, "plan", m.title, note, target);
      }
      for (const r of task.requests) {
        const target = {route:"open-request", item:r.id};
        if (!["accepted","cancelled","checking"].includes(r.state)) {
          const expectingReply = r.state === "waiting" && r.direction !== "inbound";
          const due = expectingReply ? r.expectedDate : r.due;
          const dateLabel = expectingReply ? "預計回覆" : r.assignment ? "約定交件日" : r.direction === "inbound" ? "交件日" : "送出期限";
          if (due && !(r.assignment && due === task.due)) put(due, "plan", r.title, [r.person, dateLabel].filter(Boolean).join(" · "), target);
          if (r.followOn && r.followOn !== due) put(r.followOn, "plan", "跟進 · " + r.title, r.person, target);
        }
        for (const [i, round] of (r.rounds || []).entries()) {
          const who = [round.person || r.person, "第 " + (i+1) + " 輪"].filter(Boolean).join(" · ");
          const received = r.direction === "inbound";
          put(round.sentDate, "actual", (received ? "已索取 · " : "已送出 · ") + r.title, [who,round.note].filter(Boolean).join(" · "), {...target, refs:received ? [] : round.artifacts});
          put(round.receivedDate, "actual", "已收到 · " + r.title, who, {...target, refs:round.artifacts});
          const reply = {revise:"退回修改", accepted:"已確認", cancelled:"已結束"}[round.state];
          if (round.items?.some(row => row.response)) {
            for (const row of round.items.filter(row => row.response)) {
              const response = row.response;
              put(response.date, response.state === "revise" ? "issue" : "actual",
                (response.state === "revise" ? "退回修改" : "已確認") + " · " + row.title,
                [who, response.reply].filter(Boolean).join(" · "), {...target, refs:row.artifacts});
            }
          } else if (reply) put(round.replyDate || round.repliedAt, round.state === "revise" ? "issue" : "actual", reply + " · " + r.title, [who,round.reply].filter(Boolean).join(" · "), {...target, refs:round.artifacts});
        }
      }
      for (const r of task.reviewRounds) {
        put(r.sentAt, "actual", "送出確認", r.person);
        if (r.state === "waiting") put(r.expectedDate, "plan", "預計回覆", r.person);
        put(r.repliedAt, r.state === "revise" ? "issue" : "actual", r.state === "revise" ? "退回修改" : "已回覆", r.reply);
        if (r.state === "closed") put(r.closedAt, "actual", "未等回覆，直接結案", r.closeReason);
      }
      if (task.listOutput) put(task.listOutput.at, "actual", "已交回任務結果", task.listOutput.note, {refs:task.listOutput.refs});
      for (const h of task.history) {
        if (!h.title) continue;
        const move=changesIn(h,"title").find(change=>changeText(change)===h.title);
        const previousCompletion=move?.to==="已完成" && (!task.completedAt || dayOf(h.at || h.date)!==dayOf(task.completedAt));
        if (previousCompletion || ["任務紀錄","工作紀錄","更新現況","完成子任務","重新開啟子任務","完成步驟","重新開啟步驟","設定指派","改派任務","改派工作"].includes(h.title) || h.title.startsWith("跟進「") || move && move.to!=="已完成")
          put(h.at || h.date, "actual", (h.undone ? "已復原：" : "") + recordWords(h,"title"), recordWords(h,"detail"));
      }
    }
    const works = new Map(data.tasks.map(task => [task.id,task]));
    for (const item of data.appointments || []) {
      const task = works.get(item.taskId);
      if (item.status === "cancelled" || focus && !inScope.has(task?.id)) continue;
      add(task, item.date, item.status === "held" ? "actual" : "plan", item.title, [item.place,item.note].filter(Boolean).join(" · "),
        {route:"appointment", item:item.id, time:item.time || ""});
    }
    for (const issue of data.issues) {
      const task = data.tasks.find(t => t.id === issue.taskId);
      if (!focus || inScope.has(task?.id)) add(task, issue.date, "issue", issue.title, issue.detail, {issue:issue.id});
    }
    for (const decision of data.decisions) {
      const issue = data.issues.find(row => row.id === decision.issueId);
      const task = data.tasks.find(row => row.id === issue?.taskId);
      if (!focus || inScope.has(task?.id)) add(task, decision.date, "actual", "決策 · " + decision.title, decision.detail, {record:issue?.id || decision.id, tab:"records"});
    }
    for (const entry of data.activity) {
      // Task and request transitions above already have their own dated source.
      if (entry.kind !== "note" && !entry.id.startsWith("activity-resolve-")) continue;
      const task = data.tasks.find(row => row.id === entry.taskId);
      if (focus && !inScope.has(task?.id)) continue;
      const refs = entry.versionId ? [{documentId:entry.documentId, versionId:entry.versionId}] : [];
      add(task, entry.date, "actual", (entry.undone ? "已復原：" : "") + entry.title, entry.detail, {refs,record:entry.id,tab:"activity"});
    }
    return events;
  }

  // One lane per task, children indented under their parent. `root` null = every top-level task of the case.
  function laneRows(project, root, byLane, rows) {
    const data = workspaceData[project.id], children = new Map();
    const reader = window.deliveryModel?.mapStatusReader(); // the same words as the map and the case page
    for (const task of data.tasks) {
      const parent = task.parentId || "";
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(task);
    }
    const live = parent => (children.get(parent) || []).filter(task => task.status !== "cancelled");
    // `rails`: for each level above, whether its line goes on past this row (and is red: something late is still to come on it).
    function add(task, depth, parent, rails = []) {
      if (task.status === "cancelled") return;
      rows.push({name:task.title, sub:boardColumns.find(c=>c.id===task.status)?.label, mark:window.deliveryModel?.taskMark(reader, project, task), project, task,
        depth, parent, rails, late:Boolean(window.deliveryModel?.isUrgentBranch(reader, project, task)), light:Boolean(task !== root && window.deliveryModel?.isLight(data, task)), events:byLane.get(task) || []});
      const below = live(task.id), late = below.map(child => Boolean(window.deliveryModel?.isUrgentBranch(reader, project, child)));
      below.forEach((child, i) => add(child, depth + 1, task, [...rails, {more:i < below.length - 1, late:late.slice(i + 1).some(Boolean)}]));
    }
    if (root) add(root, 0, null);
    else for (const task of children.get("") || []) add(task, 0, null);
  }

  function render(projects, scope = "all", focus = null) {
    const today = dayOf(localISODate());
    const key = scope + "/" + (focus?.id || "") + (scope === "all" ? "/" + (uiState.focusProjectId || "") : "");
    const events = projects.flatMap(p => collect(p,focus,today));
    const p = projects[0], rows = [];
    const byLane=new Map();
    for (const ev of events) {
      const lane=scope==="all" ? ev.project : ev.task || null;
      if (!byLane.has(lane)) byLane.set(lane,[]);
      byLane.get(lane).push(ev);
    }
    if (scope === "all") {
      { const reader = window.deliveryModel?.mapStatusReader(); for (const project of projects) rows.push({name:project.name, sub:workspaceData[project.id].goal.title, marks:window.deliveryModel?.caseMarks(project, reader), project, events:byLane.get(project) || []}); }
    } else if (focus && workspaceData[p.id].tasks.some(item => item.parentId === focus.id && item.status !== "cancelled")) {
      // A task with sub-tasks reads like the case page: its own lane, then one lane per sub-task beneath it.
      laneRows(p, focus, byLane, rows);
      if (!events.length) return "";
    } else if (focus) {
      for (const [name,kinds] of [["任務進度",["actual","issue"]],["目前狀態",["current"]],["預定事項",["plan"]]]) {
        const group = events.filter(ev => kinds.includes(ev.kind));
        if (group.length) rows.push({name,project:p,events:group});
      }
      if (!events.length) return "";
    } else {
      const caseEvents = byLane.get(null) || [];
      const goal = caseEvents.filter(ev => ev.route !== "appointment");
      const agenda = caseEvents.filter(ev => ev.route === "appointment");
      if (goal.length) rows.push({name:"案件交付與紀錄",project:p,events:goal});
      if (agenda.length) rows.push({name:"案件行程",project:p,events:agenda});
      laneRows(p, null, byLane, rows);
    }
    const meta = {scope,focus,rows,events,today,key,project:p};
    scopes.set(key,meta);
    return '<section class="chron" data-chron="'+e(key)+'">'+chart(meta)+'</section>';
  }
  const stateTag = mark => '<span class="chron-state state" data-tier="'+mark.tier+'">'+e(mark.text)+'</span>';
  function byDateAndTime(a,b) {
    return a.day - b.day || (a.time || "").localeCompare(b.time || "");
  }
  function workPath(project, work) {
    const names = [work.title];
    const tasks = workspaceData[project.id].tasks;
    for (let parent = work.parentId; parent;) {
      const item = tasks.find(task => task.id === parent);
      if (!item) break;
      names.unshift(item.title);
      parent = item.parentId;
    }
    return names.join(" / ");
  }
  function caption(ev, showWork = true) {
    if (ev.route === "appointment") return [ev.time, ev.title].filter(Boolean).join(" ");
    const text = showWork && ev.kind === "current" && ev.task ? ev.task.title : ev.title;
    return ev.overdue ? text + " · " + ev.late : text;
  }
  // An empty timeline says what puts something on it, with the button that does it.
  function emptyNext(meta) {
    const {scope, project} = meta, data = project && workspaceData[project.id];
    if (scope === "all") return project ? '<p class="chron-empty">案件和任務都未排定。開啟案件，替任務填上期限，日期就會出現在這裡。</p>' : '<p class="chron-empty">案件和任務都未排定。</p>';
    if (!data || data.lifecycle !== "active") return "";
    if (!data.tasks.length) return '<p class="chron-empty">先安排任務並填上期限，日期就會出現在這裡。</p><button type="button" class="d-action" data-delivery-action="create">新增第一項任務</button>';
    return '<p class="chron-empty">任務還沒有日期。到案件現況替任務設定期限，或新增行程，就會出現在這裡。</p><button type="button" class="d-action" data-project-tab="overview">回案件現況設定期限</button>';
  }
  function chart(meta, targetEvent) {
    const {scope,focus,rows,events,today,key} = meta;
    const state = states.get(key) || {mode:"all",anchor:today,selected:null};
    states.set(key,state);
    const title = focus ? "任務時間軸" : scope === "all" ? "全局時間軸" : "案件時間軸";
    if (!events.length) return '<h3>'+title+'</h3><p class="chron-empty">還沒有日期。</p>'+emptyNext(meta);
    let start = today, end = today;
    for (const ev of events) { start = Math.min(start,ev.day); end = Math.max(end,ev.day); }
    if (state.mode === "week") {start = state.anchor - (new Date(state.anchor*dayMs).getUTCDay()+6)%7; end = start+6;}
    else if (end-start < 6) { start -= Math.floor((6-(end-start))/2); end=start+6; }
    const span = end-start+1;
    const surface = scope === "all" ? listView : projectRoomContent;
    const width = surface.clientWidth || window.innerWidth;
    const plotWidth = width < 660 ? width - 42 : width * .8 - 48;
    const maxColumns = Math.max(3, Math.min(14, Math.floor(plotWidth / 94)));
    const step = state.mode === "week" ? 1 : Math.ceil(span / maxColumns);
    const count = Math.ceil(span/step);
    // A bin number is meaningful only on the same scale and for the same lane.
    const layout = [start, step, ...rows.map(row => row.task?.id || row.project.id + row.name)].join("|");
    if (layout !== state.layout) state.selected = null;
    state.layout = layout;
    const groupIndex = ev => Math.floor((ev.day-start)/step);
    if (targetEvent) state.selected = {i:groupIndex(targetEvent), row:rows.findIndex(row => row.events.includes(targetEvent))};
    const bins = Array.from({length:count},()=>[]);
    for (const ev of events) if (ev.day>=start && ev.day<=end) bins[groupIndex(ev)].push(ev);
    const peak = Math.max(1,...bins.map(b=>b.length));
    const dateLabel = i => step===1 ? short(start+i) : short(start+i*step)+"–"+short(Math.min(end,start+(i+1)*step-1));
    const todayCol = Math.floor((today-start)/step);
    const modes = '<div class="chron-switch">'+[["all","全部日期"],["week","逐週"]].map(([mode,label])=>'<button type="button" data-chron-mode="'+mode+'" aria-pressed="'+(mode===state.mode)+'">'+label+'</button>').join("")+'</div>';
    const legend = Object.entries(labels).map(([kind,label])=>'<span><i class="chron-mark '+kind+'"></i>'+label+'</span>').join("") +
      (events.some(ev => ev.route === "appointment") ? '<span><i class="chron-mark appointment"></i>行程</span>' : "") +
      (events.some(ev => ev.overdue) ? '<span><i class="chron-mark plan is-overdue"></i>逾期</span>' : "");
    const btn = (name,label,aria=label)=>'<button type="button" data-chron-nav="'+name+'" aria-label="'+aria+'">'+label+'</button>';
    const plot = (html,extra="")=>'<div class="chron-plot '+extra+'">'+(todayCol>=0 && todayCol<count ? '<i class="chron-today" style="--col:'+todayCol+'"></i>' : '')+html+'</div>';
    const axis = bins.map((b,i)=>{
      const from = start+i*step, to = Math.min(end, from+step-1);
      const text = to === from ? short(from) : short(from) + "–" + (iso(from).slice(0,7) === iso(to).slice(0,7) ? iso(to).slice(-2) : short(to));
      const inner = (i===todayCol ? '<em>'+(step===1 ? '今天' : '含今天')+'</em>' : '')+'<span class="chron-period">'+text.replace('–','<wbr>–')+'</span><i style="height:'+Math.round(2+18*b.length/peak)+'px"></i>';
      return b.length ? '<button type="button" class="chron-tick" data-chron-bin="'+i+'" aria-label="'+dateLabel(i)+'，'+b.length+' 項">'+inner+'</button>' : '<span class="chron-tick">'+inner+'</span>';
    }).join("");
    const selection = state.selected;
    // Several things on one day hang on one line that bows out round the words: the map's own curve, there and back.
    const turnLine = '<svg class="flow chron-turn" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M100 0 C0 0,0 0,0 50 C0 100,0 100,100 100"/></svg>';
    function details(events, i, row) {
      if (!selection || selection.i!==i || selection.row!==row || !events.length) return "";
      const items=[...events].sort(byDateAndTime);
      const weekLink=step>1 ? `<button type="button" data-chron-week="${items[0].day}">開啟 ${short(items[0].day)} 該週</button>` : "";
      const heading = items.length === 1 ? calendarDate(iso(items[0].day)) : dateLabel(i) + " · " + items.length + " 項";
      return `<div class="chron-detail"><header><strong>${heading}</strong><span>${weekLink}<button type="button" data-chron-close aria-label="收起事件">收起 ${ic("close", "sm")}</button></span></header>`+items.map(ev=>{
        const work = ev.task;
        const context = [scope === "all" && ev.project.name, work && work !== focus && workPath(ev.project, work)].filter(Boolean).join(" · ");
        const eventKey = e(JSON.stringify([ev.project.id, work?.id, ev.day, ev.kind, ev.item, ev.issue, ev.record, ev.title]));
        const attrs = `data-project="${e(ev.project.id)}" data-work="${e(work?.id || "")}"`;
        const controls = [];
        if (work && work !== focus) controls.push(`<button type="button" data-delivery-action="open" ${attrs}>開啟「${e(work.title)}」任務</button>`);
        if (!work && scope === "all") controls.push(`<button type="button" data-open-project="${e(ev.project.id)}">開啟「${e(ev.project.name)}」案件</button>`);
        if (ev.delivery && ev.kind === "plan" && scope !== "all") controls.push('<button type="button" data-action="open-project-schedule">調整交付日</button>');
        if (ev.delivery && ev.kind === "plan" && scope !== "all" && window.deliveryModel?.readyToDeliver(workspaceData[ev.project.id])) controls.push(`<button type="button" data-delivery-action="accept-goal" data-project="${e(ev.project.id)}">記錄對外交付</button>`);
        if (ev.route === "appointment") controls.push(`<button type="button" data-delivery-action="appointment" ${attrs} data-item="${e(ev.item)}">編輯行程</button>`);
        if (ev.route === "open-milestone") controls.push(`<button type="button" data-delivery-action="timeline-edit-date" ${attrs} data-item="${e(ev.item)}">編輯日期</button>`);
        if (ev.route === "open-request") controls.push(`<button type="button" data-delivery-action="open-request" ${attrs} data-item="${e(ev.item)}">開啟往來紀錄</button>`);
        if (ev.record || ev.issue) controls.push(`<button type="button" data-open-project-tab="${ev.tab || "records"}" data-project-id="${e(ev.project.id)}" data-record-id="${e(ev.record || ev.issue)}">${ev.issue ? "開啟問題" : "開啟原始紀錄"}</button>`);
        const links=(ev.refs || []).map(ref=>{
          const docId=ref.documentId || workspaceData[ev.project.id].files.find(f=>f.id===ref.fileId)?.documentId;
          const version=docId && documentModel.find(docId)?.versions.find(v=>v.id===ref.versionId);
          if (!version) return "";
          if (version.blobId) return '<button type="button" class="chron-file" data-workspace-action="open-file" data-file="'+e(docId)+'" data-version="'+e(version.id)+'">'+e(ref.name || version.name)+' '+ic("out", "sm")+'</button>';
          const url=normalizeExternalUrl(version.url || "");
          return url ? '<a class="chron-file" rel="noopener noreferrer" target="_blank" href="'+e(url)+'">'+e(ref.name || version.name)+' '+ic("out", "sm")+'</a>' : "";
        }).join("");
        const title = ev.kind === "current" && work ? `${work.title} · ${ev.title}` : caption(ev);
        const label = `<i class="chron-mark ${ev.kind}${ev.route === "appointment" ? " appointment" : ""}${ev.overdue ? " is-overdue" : ""}"></i><strong>${e(title)}</strong>`;
        const body = `<div class="chron-reading"><small>${e([ev.route === "appointment" ? (ev.kind === "actual" ? "行程已舉行" : "已安排行程") : labels[ev.kind] + (ev.overdue ? " · 已逾期" : ""),context].filter(Boolean).join(" · "))}</small>${ev.note ? `<p>${e(ev.note)}</p>` : ""}${links}<div class="chron-actions">${controls.join("")}</div></div>`;
        if (items.length === 1) return `<article class="chron-event" tabindex="-1" data-event-key="${eventKey}"><div class="chron-event-title">${label}</div>${body}</article>`;
        return `<details class="chron-event" ${ev === targetEvent ? "open" : ""} data-event-key="${eventKey}"><summary><time>${short(ev.day)}</time>${label}<span>${ic("down", "sm")}</span></summary>${body}</details>`;
      }).join("")+'</div>';
    }
    const lines=rows.map((row,index)=>{
      const groups=new Map();
      for (const ev of row.events) {
        if (ev.day<start || ev.day>end) continue;
        const i=groupIndex(ev);
        if (!groups.has(i)) groups.set(i,[]);
        groups.get(i).push(ev);
      }
      const positions=[...groups.keys()].sort((a,b)=>a-b);
      const progressDates = positions.filter(i => groups.get(i).some(ev => ev.route !== "appointment"));
      const first=progressDates[0],last=progressDates.at(-1);
      // Solid up to today and dashed after it: two pieces end to end, never one on top of the other. From the day something was due to today: red.
      const centre = i => (i+.5)/count*100, piece = (from,to,name="") => to>from ? '<i class="chron-line'+name+'" style="left:'+centre(from)+'%;width:'+(centre(to)-centre(from))+'%"></i>' : '';
      const turn = Math.max(first ?? 0, Math.min(last ?? 0, todayCol)), lateFrom = Math.min(...positions.filter(i => groups.get(i).some(ev => ev.overdue)));
      const lateTo = Math.min(count-1, todayCol), late = lateFrom < lateTo;
      const line = progressDates.length>1 || late ? piece(first, late ? Math.min(lateFrom, turn) : turn) + (late ? piece(lateFrom, lateTo, " is-late") : "") + piece(late ? Math.max(turn, lateTo) : turn, last, " is-ahead") : '';
      const marks=positions.map((i,nextIndex)=>{
        const entries=groups.get(i).sort(byDateAndTime);
        const visible=entries.slice(0,3);
        const room=Math.min(3,(positions[nextIndex+1] ?? count)-i);
        const branches = visible.map((ev, index) => {
          return `<span class="chron-branch"><i class="chron-mark ${ev.kind}${ev.route === "appointment" ? " appointment" : ""}${ev.overdue ? " is-overdue" : ""}"></i><small><span>${e(caption(ev.overdue ? {...ev, overdue:false} : ev, scope === "all"))}${ev.overdue ? ` <b class="chron-late">${e(ev.late)}</b>` : ""}</span></small>${index < visible.length - 1 ? turnLine : ""}</span>`;
        }).join("");
        const overflow = entries.length - visible.length;
        const more = overflow ? `<span class="chron-more">+${overflow} 項</span>` : "";
        const name = dateLabel(i) + " · " + row.name + " · " + entries.map(ev => caption(ev, scope === "all")).join("、");
        const selected = selection?.i === i && selection.row === index;
        return `<button type="button" class="chron-node" style="grid-column:${i+1} / span ${room};--room:${room}" data-chron-bin="${i}" data-chron-row="${index}" aria-label="${e(name)}" aria-expanded="${selected}">${branches}${more}</button>`;
      }).join("");
      const parentLabel = row.parent ? '<small class="chron-parent">' + e(row.parent.title) + '的子任務</small>' : "";
      // The same line and curve as the task tree (delivery.js), one level for each parent.
      const branch = row.parent && row.depth <= 4 ? row.rails.map((rail, level) => rail.more ? deliveryModel.trunkLine(rail.late).replace('<svg ', '<svg style="--level:' + level + '" ') : '').join("") + deliveryModel.branchLine(row.late) : row.parent ? deliveryModel.branchLine(row.late) : "";
      const text = branch + parentLabel + '<strong>' + e(row.name) + '</strong>' + (row.mark ? stateTag(row.mark) : row.task && row.sub ? '<span class="chron-state">'+e(row.sub)+'</span>' : row.sub ? '<small>'+e(row.sub)+'</small>' : '') + (row.marks?.length ? '<span class="d-case-marks">'+deliveryModel.caseMarksHTML(row.marks)+'</span>' : '');
      const route=scope==="all" ? 'data-open-project="'+e(row.project.id)+'"' : row.task ? 'data-delivery-action="open" data-work="'+e(row.task.id)+'" data-project="'+e(row.project.id)+'"' : "";
      const label=route ? '<button type="button" class="chron-label" '+route+'>'+text+'</button>' : '<div class="chron-label">'+text+'</div>';
      const hierarchy = row.parent ? ' data-parent-work="' + e(row.parent.id) + '" style="--depth:' + Math.min(row.depth,4) + '"' : '';
      const rowClass = "chron-row" + (row.light ? " is-light" : "") + (row.task?.status === "done" ? " is-done" : "");
      return '<div class="' + rowClass + '"' + hierarchy + '>'+label+plot(line+marks+(!marks ? '<small class="chron-none">'+(row.events.length ? '本週無事件' : row.light && row.task.status === 'done' ? '已完成' : '尚無日期')+'</small>' : ''))+'</div>'+(selection?.row===index ? details(groups.get(selection.i)||[],selection.i,index) : "");
    }).join("");
    const allDetails=selection?.row===-1 ? details(bins[selection.i]||[],selection.i,-1) : "";
    return '<header class="chron-head"><div><h3>'+title+'</h3><time>'+calendarDate(iso(start))+' — '+calendarDate(iso(end))+'</time></div>'+modes+'</header><div class="chron-toolbar"><div class="chron-legend">'+legend+'</div>'+(state.mode==="week" ? '<div class="chron-nav">'+btn("prev",ic("back"),"上一週")+btn("now","本週")+btn("next",ic("go"),"下一週")+'</div>' : '')+'</div><div class="chron-grid" style="--cols:'+count+'"><div class="chron-row chron-axis"><div class="chron-label"><small>日期分布</small></div>'+plot(axis)+'</div>'+allDetails+lines+'</div>';
  }
  document.addEventListener("click", event=>{
    const control=event.target.closest("[data-chron-mode],[data-chron-nav],[data-chron-close],[data-chron-week],[data-chron-bin]");
    if (!control) return;
    const root=control.closest("[data-chron]"), meta=scopes.get(root.dataset.chron), state=states.get(meta.key);
    const previous = state.selected;
    const d=control.dataset;
    // Replacing a long detail above the clicked row removes height from the
    // scroll surface. Keep the incoming control at its previous screen position.
    const top = control.getBoundingClientRect().top;
    let focusSelector;
    if (d.chronBin!==undefined) {
      const next={i:Number(d.chronBin),row:Number(d.chronRow??-1)};
      state.selected=state.selected?.i===next.i && state.selected.row===next.row ? null : next;
      focusSelector='[data-chron-bin="'+next.i+'"]'+(next.row===-1 ? ':not([data-chron-row])' : '[data-chron-row="'+next.row+'"]');
    } else if (d.chronClose!==undefined) {
      const prev=state.selected;
      focusSelector='[data-chron-bin="'+prev.i+'"]'+(prev.row===-1 ? ':not([data-chron-row])' : '[data-chron-row="'+prev.row+'"]');
      state.selected=null;
    } else {
      if (d.chronWeek) {
        state.mode="week";
        state.anchor=Number(d.chronWeek);
        focusSelector='[data-chron-mode="week"]';
      }
      if (d.chronMode) {state.mode=d.chronMode;focusSelector='[data-chron-mode="'+d.chronMode+'"]';}
      if (d.chronNav) {state.anchor=d.chronNav==="now" ? meta.today : state.anchor+(d.chronNav==="prev"?-7:7);focusSelector='[data-chron-nav="'+d.chronNav+'"]';}
      state.selected=null;
    }
    root.innerHTML=chart(meta);
    const nextControl = root.querySelector(focusSelector);
    nextControl?.focus({preventScroll:true});
    if (d.chronBin !== undefined && nextControl) {
      if (previous && previous.row < Number(d.chronRow ?? -1)) {
        const surface = meta.scope === "all" ? listView : projectRoomContent;
        const scroller = surface.scrollHeight > surface.clientHeight ? surface : document.scrollingElement;
        if (scroller) scroller.scrollTop += (nextControl.getBoundingClientRect().top - top) / appLayoutScale();
      }
      if (state.selected) {
        const panel = root.querySelector(".chron-detail");
        const preview = panel?.querySelector("article.chron-event");
        const available = (meta.scope === "all" ? listView : projectRoomContent).getBoundingClientRect().height;
        const fits = panel && panel.getBoundingClientRect().height < Math.min(innerHeight,available) / 2;
        (preview && fits ? panel : panel?.querySelector("header"))?.scrollIntoView({block:"nearest", behavior:"instant"});
      }
    } else if (d.chronClose !== undefined) {
      nextControl?.scrollIntoView({block:"nearest", behavior:"instant"});
    }
  });
  // Keep the exact day and expanded row as a return destination.
  function origin(button) {
    const root = button.closest(".chron");
    if (!root) return null;
    return {scope:root.dataset.chron, entry:button.closest("[data-event-key]")?.dataset.eventKey ?? null};
  }
  function restore(source, workId) {
    const root = document.querySelector(`[data-chron="${CSS.escape(source.scope)}"]`);
    if (!root) return;
    const entry = source.entry == null ? null : root.querySelector(`[data-event-key="${CSS.escape(source.entry)}"]`);
    if (entry?.matches("details")) entry.open = true;
    const target = entry?.querySelector('[data-delivery-action="open"]') || root.querySelector(`.chron-label[data-work="${CSS.escape(workId)}"]`) || root.querySelector('[aria-expanded="true"][data-chron-bin]');
    target?.focus({preventScroll:true});
  }
  function focusDelivery(projectId, date) {
    const key = projectId + "/";
    const root = projectRoomContent.querySelector(`[data-chron="${CSS.escape(key)}"]`);
    const meta = scopes.get(key);
    const day = dayOf(date);
    const event = meta?.events.findLast(ev => ev.delivery && ev.day === day && ev.kind === (workspaceData[projectId].lifecycle === "completed" ? "actual" : "plan"));
    if (!root || !event) return;
    const state = states.get(key);
    if (state.mode === "week") state.anchor = day;
    root.innerHTML = chart(meta, event);
    const target = root.querySelector(".chron-detail article, .chron-detail details[open] > summary");
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"nearest",behavior:"instant"});
  }
  return {render, origin, restore, focusDelivery};
})();
