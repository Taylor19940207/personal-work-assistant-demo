/* 時間軸（design/v3/spec-time.md）。主角是「今天」這條直線：每一件沒完成的事，記號都站在今天上；紅線往左有多長，就是慢了幾天。
   只從資料畫，不存任何東西。三個地方用同一種畫法：全部案件、單一案件（<chron-view>）、任務頁的「時間」（<time-strip>）。
   兩個都是自訂元素：放進頁面就自己畫，寬度、語言、字型、文字大小、日期變了自己重畫；換頁時跟著頁面一起拿掉。
   線的漸層、指到時亮起、開場都是 flow.js 那一套，和拓樸圖同一種：g[data-l] 是一件，裡面每一段寫明任務、交付與哪一段（in＝到今天為止，out＝往交付）。
   x 是真的日期，一天一樣寬。d 是「離今天幾天」，過去是負的。樣子在 time.css。 */
const workTimeline = (() => {
  const e = escapeHTML, dayMs = 86400000, model = () => window.deliveryModel;
  const compact = SidePanel.phone, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const views = new Map(); // what one is looking at, by page: kept while the page is open, never saved

  // ---------- 日子
  const iso = day => new Date(day * dayMs).toISOString().slice(0, 10);
  function dayOf(value) {
    if (!value) return null;
    let s = String(value);
    if (s.includes("T")) { const date = new Date(s); if (!Number.isFinite(+date)) return null; s = localISODate(date); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const day = Date.parse(s + "T00:00:00Z") / dayMs;
    return Number.isFinite(day) && iso(day) === s ? day : null;
  }
  let today = dayOf(localISODate());
  const dateOf = d => new Date((today + d) * dayMs); // read with getUTC…
  const onAxis = d => i18n.monthDay(iso(today + d)), full = d => i18n.calendar(iso(today + d)); // 圖上不寫年，年在尺規上
  const formats = new Map();
  const words = (d, options) => { const key = i18n.lang + JSON.stringify(options); if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat({ "zh-Hant": "zh-Hant-TW", ja: "ja-JP", en: "en-US" }[i18n.lang], { ...options, timeZone: "UTC" })); return formats.get(key).format(dateOf(d)); };
  const weekday = d => words(d, { weekday: "short" });
  const todayWord = () => i18n.day(iso(today)); // the day, not the status 「今天」 (which is 「Due today」 in English)
  const away = d => d === 0 ? todayWord() : t(d > 0 ? "tl.in" : "tl.ago", { n: Math.abs(d) });

  // ---------- 狀況：和其他頁同一個來源（mapStatusReader），這裡只換成線、記號與字
  const order = ["late", "issue", "today", "check", "confirm", "supply", "waiting"], look = kind => kind === "case" ? "k-case" : stateLook(kind);
  const urgent = n => order.includes(n.s);
  const said = (s, html) => html ? stateWord(s, html) : "";
  const big = text => e(text).replace(/\d+/, "<b>$&</b>");

  // ---------- 資料：一個案件、一件任務，和它們的日子
  const put = (n, value, k, title, more = {}) => { const day = dayOf(value); if (day !== null) n.points.push({ d: day - today, k, title, n, ok: more.ok ?? (k === "rec" || k === "is" || k === "fin"), ...more }); };
  function taskNode(c, task, depth, up, reader) {
    const data = c.data, project = c.project, open = task.status !== "done", light = model().isLight(data, task), mark = task.status === "done" ? null : model().taskMark(reader, project, task), due = model().dueInfo(task);
    const n = { id: project.id + "/" + task.id, c, task, up, depth, light, points: [], kids: [], name: task.title, s: !open ? "done" : mark?.kind || (task.status === "queue" ? "queue" : "doing"), said: mark?.text || "", others: mark?.others || [] };
    for (const child of data.tasks) if (child.parentId === task.id && child.status !== "cancelled") n.kids.push(taskNode(c, child, depth + 1, n, reader));
    const dueDay = dayOf(task.due), closed = data.lifecycle === "completed";
    if (open && dueDay !== null) { n.due = dueDay - today; put(n, task.due, "due", t("tl.due"), { ok: false, red: due.overdue }); }
    if (!open) { put(n, task.completedAt, "fin", t("tl.done"), { note: task.completionNote }); n.fin = n.points[0]?.d; if (dueDay !== null) n.due = dueDay - today; }
    if (!light) {
      for (const m of task.milestones || []) {
        const target = { item: m.id, act: "timeline-edit-date" }, days = [m.plannedDate && t("tl.planned", { day: i18n.calendar(m.plannedDate) }), m.committedDate && t("tl.agreed", { day: i18n.calendar(m.committedDate) })].filter(Boolean);
        put(n, m.actualDate || m.committedDate || m.plannedDate, "ms", m.title, { ...target, ok: Boolean(m.actualDate), days: days.length > 1 || m.actualDate ? days : [], note: m.note });
      }
      for (const r of task.requests || []) requestDays(n, r, task);
      for (const r of task.reviewRounds || []) {
        put(n, r.sentAt, "rec", t("tl.toReview"), { note: r.person });
        if (r.state === "waiting") { put(n, r.expectedDate, "back", t("tl.reply"), { ok: false, who: r.person, reply: r.id }); if (n.s === "waiting" && dayOf(r.sentAt) !== null) { n.sent = dayOf(r.sentAt) - today; const back = dayOf(r.expectedDate); if (back !== null) n.back = back - today; } }
        put(n, r.repliedAt, r.state === "revise" ? "is" : "rec", t(r.state === "revise" ? "tl.returned" : "tl.replied"), { note: r.reply });
        if (r.state === "closed") put(n, r.closedAt, "rec", t("tl.closed"), { note: r.closeReason });
      }
      if (task.listOutput) put(n, task.listOutput.at, "rec", t("tl.result"), { note: task.listOutput.note, refs: task.listOutput.refs });
      for (const h of task.history || []) if (inHistory(h, task)) put(n, h.at || h.date, "rec", (h.undone ? t("tl.undone") : "") + recordWords(h, "title"), { note: recordWords(h, "detail"), undone: h.undone });
    }
    if (closed) n.points = n.points.filter(p => p.ok || p.k === "due");
    return n;
  }
  function requestDays(n, r, task) {
    const inbound = r.direction === "inbound", target = { item: r.id, act: "open-request" }, waits = r.state === "waiting" && (r.assignment || !inbound);
    if (!["accepted", "cancelled", "checking"].includes(r.state)) {
      const expecting = r.state === "waiting" && !inbound, due = expecting ? r.expectedDate : r.due, value = dayOf(due);
      if (value !== null && !(r.assignment && due === task.due && !waits)) put(n, due, waits ? "back" : "ms", waits ? t(r.assignment ? "tl.handBack" : "tl.reply") : r.title, { ...target, reply: waits && r.id, ok: false, red: value < today, who: r.person, note: waits && !r.assignment ? r.title : t(r.assignment || inbound ? "tl.handIn" : "tl.sendBy") });
      if (r.followOn && r.followOn !== due) put(n, r.followOn, "ms", t("tl.follow", { name: r.title }), { ...target, ok: false, who: r.person });
      if (n.s === "waiting" && waits) {
        const given = r.assignment && (task.history || []).findLast?.(h => ["設定指派", "改派任務", "改派工作"].includes(h.title)); // i18n-data
        const sent = dayOf(r.rounds?.at(-1)?.sentDate || given?.at || given?.date), at = sent === null ? undefined : sent - today, back = value === null ? undefined : value - today;
        if (n.back === undefined || back !== undefined && back < n.back) { n.back = back ?? n.back; n.sent = at ?? n.sent; }
      }
    }
    for (const [i, round] of (r.rounds || []).entries()) {
      const who = round.person || r.person, nth = (r.rounds.length > 1 || i) && t("tl.round", { n: i + 1 }), base = { ...target, who, nth };
      put(n, round.sentDate, "rec", t(inbound ? "tl.asked" : "tl.sent", { name: r.title }), { ...base, note: round.note, refs: inbound ? [] : round.artifacts });
      put(n, round.receivedDate, "rec", t("tl.got", { name: r.title }), { ...base, refs: round.artifacts });
      const answered = (round.items || []).filter(row => row.response);
      for (const row of answered) put(n, row.response.date, row.response.state === "revise" ? "is" : "rec", t(row.response.state === "revise" ? "tl.backOf" : "tl.okOf", { name: row.title }), { ...base, note: row.response.reply, refs: row.artifacts });
      const key = { revise: "tl.backOf", accepted: "tl.okOf", cancelled: "tl.endOf" }[round.state];
      if (!answered.length && key) put(n, round.replyDate || round.repliedAt, round.state === "revise" ? "is" : "rec", t(key, { name: r.title }), { ...base, note: round.reply, refs: round.artifacts });
    }
  }
  // Which lines of the history are days worth a mark; a step that has a date of its own above is not said twice.
  function inHistory(h, task) {
    if (!h.title) return false;
    const move = changesIn(h, "title").find(change => changeText(change) === h.title);
    const before = move?.to === "已完成" && (!task.completedAt || dayOf(h.at || h.date) !== dayOf(task.completedAt)); // i18n-data
    return before || ["任務紀錄", "工作紀錄", "更新現況", "完成子任務", "重新開啟子任務", "完成步驟", "重新開啟步驟", "設定指派", "改派任務", "改派工作"].includes(h.title) || h.title.startsWith("跟進「") || Boolean(move) && move.to !== "已完成"; // i18n-data
  }
  const caseCache = new WeakMap();
  function caseNode(project, reader) {
    const data = workspaceData[project.id], delivered = data.lifecycle === "completed" || data.lifecycle === "archived" && data.archivedFrom === "completed";
    const c = { id: project.id, isCase: true, project, data, name: project.name, goal: data.goal.title, points: [], kids: [], delivered, paused: data.lifecycle === "paused", active: data.lifecycle === "active", frozen: data.lifecycle === "archived" };
    c.kids = data.tasks.filter(task => !task.parentId && task.status !== "cancelled").map(task => taskNode(c, task, 0, null, reader));
    c.own = { id: project.id + "/", c, s: "case", isOwn: true, name: t("tl.caseLane"), points: [], kids: [], depth: 0 }; // 不屬於任何任務的日子
    const by = new Map(); const walk = n => { by.set(n.task.id, n); n.kids.forEach(walk); }; c.kids.forEach(walk); c.by = by;
    const at = id => by.get(id) || (id && data.tasks.some(task => task.id === id) ? null : c.own); // the dates of a cancelled task go with it
    const accepts = (data.goal.history || []).filter(row => row.action === "accept").map(row => ({ day: row.date || row.at, note: [row.recipient, row.result && i18n.stored(row.result)].filter(Boolean).join(" · "), refs: row.artifacts }));
    if (!accepts.length && data.goal.acceptedAt) accepts.push({ day: data.goal.acceptedAt, note: data.goal.title });
    accepts.forEach((row, i) => put(c.own, row.day, "dlv", accepts.length > 1 || !delivered ? t("tl.nthDelivery", { n: i + 1 }) : t("tl.delivered"), { ok: true, note: row.note, refs: row.refs, last: delivered && i === accepts.length - 1 }));
    c.past = accepts.map(row => dayOf(row.day)).filter(day => day !== null).map(day => day - today); if (delivered) c.past.pop(); c.nth = accepts.length + (delivered ? 0 : 1);
    c.ready = c.active && model().readyToDeliver(data);
    const goalDay = delivered ? dayOf(accepts.at(-1)?.day) ?? dayOf(data.deadlineDate) : dayOf(data.deadlineDate);
    if (goalDay !== null) c.days = goalDay - today;
    c.late = !delivered && getProjectDeadline(project).state === "overdue";
    for (const item of data.appointments || []) if (item.status !== "cancelled" && at(item.taskId)) put(at(item.taskId), item.date, "ap", item.title, { ok: item.status === "held", item: item.id, act: "appointment", time: item.time || "", place: item.place, note: item.note });
    for (const issue of data.issues || []) if (at(issue.taskId)) put(at(issue.taskId), issue.date, "is", issue.title, { note: issue.detail, record: issue.id, tab: "records", issue: true, solved: issue.status !== "open" });
    for (const decision of data.decisions || []) { const issue = (data.issues || []).find(row => row.id === decision.issueId); if (at(issue?.taskId)) put(at(issue?.taskId), decision.date, "rec", t("tl.decision", { name: decision.title }), { note: decision.detail, record: issue?.id || decision.id, tab: "records" }); }
    for (const entry of data.activity || []) if ((entry.kind === "note" || entry.id.startsWith("activity-resolve-")) && at(entry.taskId)) put(at(entry.taskId), entry.date, "rec", (entry.undone ? t("tl.undone") : "") + recordWords(entry, "title"), { note: recordWords(entry, "detail"), refs: entry.versionId ? [{ documentId: entry.documentId, versionId: entry.versionId }] : [], record: entry.id, tab: "activity" });
    for (const n of [c.own, ...by.values()]) settle(n);
    c.gone = c.own.points.filter(p => p.last); c.own.points = c.own.points.filter(p => !p.last); // the last one is the big diamond itself
    return c;
  }
  // The start of a line is the first thing on record (a task has no start day); nothing on record, no line to the left.
  const kindOrder = { due: 0, fin: 0, back: 1 };
  function settle(n) {
    if (n.s === "waiting" && n.due !== undefined && n.due === n.back) { n.points = n.points.filter(p => p.k !== "due"); n.due = undefined; } // the day it is to be handed over is the due date: said once
    n.points.sort((a, b) => a.d - b.d || (kindOrder[a.k] ?? 2) - (kindOrder[b.k] ?? 2) || (a.time || "").localeCompare(b.time || ""));
    const seen = new Map();
    for (const p of n.points) {
      const base = [n.id, today + p.d, p.k, p.item || p.record || ""].join("|"), again = seen.get(base) || 0; seen.set(base, again + 1); p.key = again ? base + "|" + again : base;
      p.txt = p.k === "due" ? onAxis(p.d) : p.k === "fin" ? t("tl.finOn", { day: onAxis(p.d) }) : p.k === "back" ? `${p.title} ${onAxis(p.d)}` : [p.time, p.title].filter(Boolean).join(" ");
    }
    const past = n.points.filter(p => p.d <= 0 && p.ok); n.from = past.length ? past[0].d : undefined;
    if (n.s === "late") { const red = n.points.filter(p => p.red && p.d <= 0); n.lateFrom = red.length ? red[0].d : Math.min(0, n.due ?? 0); }
    if (n.s === "waiting" && n.sent === undefined && n.back !== undefined) n.sent = Math.min(n.back, n.from ?? 0);
    n.last = Math.max(0, ...n.points.map(p => p.d));
  }
  const below = n => n.kids.flatMap(k => [k, ...below(k)]), everyPoint = c => [c.own, ...below(c)].flatMap(n => n.points);
  const worstBelow = n => below(n).filter(k => k.s === "late").sort((a, b) => a.lateFrom - b.lateFrom)[0];

  // ---------- 字寬：先量再排。字級跟著「文字大小」與瀏覽器的字級
  const pen = document.createElement("canvas").getContext("2d"), widths = new Map(); let family = "", F = 1;
  function readType() { const root = document.documentElement, style = getComputedStyle(document.body), next = parseFloat(getComputedStyle(root).fontSize) / 16 * (root.dataset.text === "large" ? 1.125 : 1); if (next !== F || style.fontFamily !== family) { F = next; family = style.fontFamily; widths.clear(); } }
  const wide = (s, px = 12, weight = 400) => { const key = px + "|" + weight + "|" + s; let w = widths.get(key); if (w === undefined) { if (widths.size > 6000) widths.clear(); pen.font = `${weight} ${px * F}px ${family}`; w = Math.ceil(pen.measureText(s).width); widths.set(key, w); } return w; };
  const room = s => wide(s) + 1 + (s.match(/\d/g) || []).length; // 數字等寬，比量到的寬一點
  /* 一列的字互不相碰：要緊的先放，放不下就縮短，再放不下只留記號（滑過與詳情看得到全文） */
  function place(items, bound, busy = [], gap = 10, min = 44) {
    const used = busy.map(b => [...b]), out = [], hit = (l, r) => used.some(([a, b]) => l < b + gap && r > a - gap);
    for (const it of [...items].sort((a, b) => a.pr - b.pr || a.x - b.x)) {
      if (it.x < bound[0] - 4 || it.x > bound[1] + 4) continue;
      const need = room(it.txt); let l = null, wd = need;
      for (let c of [it.x - need / 2, it.x - 4, it.x - need + 4]) { c = Math.max(bound[0], Math.min(bound[1] - need, c)); if (c + need <= bound[1] + 1 && c <= it.x + 4 && c + need >= it.x - 4 && !hit(c, c + need)) { l = c; break; } }
      if (l === null) { let a = bound[0], b = bound[1], ok = true; for (const [p, q] of used) { if (p - gap <= it.x && q + gap >= it.x) ok = false; if (q < it.x) a = Math.max(a, q + gap); if (p > it.x) b = Math.min(b, p - gap); } if (ok && it.pr && b - a >= min * F && b - it.x >= -2 && it.x - a >= -2) { wd = Math.min(need, b - a); l = Math.max(a, Math.min(b - wd, it.x - wd / 2)); if (wd < need && it.short) { const w = room(it.short); l = Math.max(a, Math.min(b - w, it.x - w / 2)); wd = w; it.txt = it.short; } } }
      if (l === null) continue; used.push([l, l + wd]); out.push({ ...it, l, wd });
    }
    return out;
  }
  /* 靠太近的記號併成一個寫著件數的框；期限、完成與交付永遠自己一個 */
  function cluster(points, X, near = 11) {
    const out = [];
    for (const p of points) { const x = X(p.d), q = out.at(-1); if (["due", "fin", "dlv"].includes(p.k)) { out.push({ x, ps: [p], solo: true }); continue; } if (q && !q.solo && x - q.x0 < near) { q.ps.push(p); q.x = (q.x0 + x) / 2; } else out.push({ x, x0: x, ps: [p] }); }
    return out;
  }

  // ---------- 線與記號
  const END = "|end"; // 交付和它的案件同一個代號：後面有這個就是指交付
  const N = v => v.toFixed(1), line = (d, cls) => `<path class="${cls}" d="${d}"/>`;
  const diamond = (x, y, cls = "", r = 7) => line(`M${N(x)} ${N(y - r)}L${N(x + r)} ${N(y)}L${N(x)} ${N(y + r)}L${N(x - r)} ${N(y)}Z`, "goal " + cls);
  /* 一件任務的線 → [[路徑, 類別]…]，tail＝走到哪裡，cls＝之後往交付的那段用哪一種 */
  function strand(n, y, X, end) {
    const out = [], seg = (a, b, cls) => { if (b - a > .5) out.push([`M${N(a)} ${N(y)}H${N(b)}`, cls]); }, now = X(0); let tail = X(n.last), cls = "a";
    if (n.s === "done" && n.fin === undefined && !n.points.length) return { out, tail: 1e9, cls }; // finished, nobody wrote down when: no line to draw
    if (n.s === "done") { const fin = n.fin ?? Math.min(0, n.last), f = X(fin), missed = n.due !== undefined && n.due < fin; seg(X(n.from ?? fin), missed ? X(Math.max(n.due, n.from ?? n.due)) : f, "d"); if (missed) seg(X(n.due), f, "u thin"); tail = f; cls = "d a"; }
    else if (n.s === "late") { if (n.from !== undefined) seg(X(n.from), X(n.lateFrom), "p"); seg(X(n.lateFrom), now, "u"); seg(now, tail, "f"); }
    else if (n.s === "waiting" && n.sent !== undefined) { const sent = Math.min(0, n.sent), back = n.back ?? 0; seg(X(n.from ?? sent), X(sent), "p"); if (back < 0) { seg(X(sent), X(back), "w"); seg(X(back), now, "u w"); } else seg(X(sent), X(back), "w"); seg(X(Math.max(0, back)), tail, "f"); }
    else if (n.isOwn) { const to = end === undefined ? now : X(end); if (n.from !== undefined) seg(X(n.from), to, "p"); if (end === undefined) seg(now, tail, "f"); else tail = to; }
    else { if (n.from !== undefined) seg(X(n.from), now, "p"); seg(now, tail, "f"); }
    if (n.due !== undefined) out.push([`M${N(X(n.due))} ${N(y - 7)}V${N(y + 7)}`, n.s === "done" ? "gate d" : n.points.some(p => p.k === "due" && p.red) ? "gate u" : "gate"]);
    return { out: n.c.paused ? out.map(([d, k]) => [d, k === "f" ? "f hold" : k]) : out, tail, cls: n.c.paused && cls === "a" ? "a hold" : cls };
  }
  // The short stroke of a due date stands under the name when the name is over it, so that it never cuts a letter.
  const clear = (list, y, a, b) => list.map(([d, k, part]) => k.startsWith("gate") && +d.slice(1).split(" ")[0] > a - 3 && +d.slice(1).split(" ")[0] < b + 3 ? [d.replace(/ .*/, ` ${N(y)}V${N(y + 9)}`), k] : [d, k, part]);
  const paths = (list, extra = "") => list.map(([d, cls]) => line(d, cls + (extra && !/gate|goal/.test(cls) ? " " + extra : ""))).join("");
  /* 每一段寫明是誰的、往哪一次交付：in＝到今天為止（來的路），out＝今天之後，join＝彎進交付的那一段（用漸層），sent＝接到早一次交付 */
  const rampOf = c => "t" + c.id.replace(/[^\w-]/g, ""), owned = (list, n, ramp) => list.map(([d, cls, part], i) => /gate|goal/.test(cls) ? line(d, cls) : (part ||= /^(p|d|u)( |$)/.test(cls) ? "in" : "out", `<path class="${cls}" d="${d}" data-seg="${e(n.id)}|${i}" data-task="${e(n.task?.id || "")}" data-delivery="${e(n.c.id)}" data-part="${part}"${part === "join" && ramp ? flowLines.inks(ramp, cls) : ""}/>`)).join("");
  const flowSVG = (lines, tops, defs) => `<g class="flow-base"><g>${lines.join("")}</g></g><g class="flow-lit"></g><g class="flow-marks">${tops.join("")}</g><defs>${defs}</defs>`;
  function markOf(cl, y, open, cls = "", box = true) {
    const p = cl.ps[0]; if (box && p.k === "fin" && p.n.light && !p.n.kids.length) return tickBox(p.n, cl.x, y, cls); // a ticked box stays a box: it can be unticked where it was ticked
    const many = cl.ps.length > 1, red = cl.ps.some(item => item.k === "is" && !item.solved || item.red), kind = many ? "many" + (red ? " red" : "") : `${p.k}${p.ok ? "" : " open"}${p.red ? " red" : ""}${p.solved ? " solved" : ""}`;
    const inner = many ? `<i>${cl.ps.length}</i>` : p.k === "is" ? ic("issue") : p.k === "fin" ? ic("done") : p.k === "due" || p.k === "dlv" ? "" : "<i></i>";
    return `<button type="button" class="tev ${kind}${open ? " on" : ""} ${cls}" style="left:${N(cl.x)}px;top:${N(y)}px" data-tm-ev="${e(p.key)}"${many ? ` data-n="${cl.ps.length}"` : ""} aria-label="${e(cl.ps.map(item => `${full(item.d)} ${item.k === "due" ? t("tl.due") : item.title}${item.red ? " " + i18n.overdue(item.d) : ""}`).join(t("list.comma")))}">${inner}</button>`;
  }
  const tickBox = (n, x, y, cls = "") => `<label class="tnow ${look(n.s)}${n.depth ? " sub1" : ""} ${cls} sq" style="left:${N(x)}px;top:${N(y)}px"><input type="checkbox" data-delivery-check="${e(n.task.id)}" data-work="${e(n.task.parentId)}" aria-label="${tx("row.finish", { name: n.name })}"${n.s === "done" ? " checked" : ""}${n.c.active ? "" : " disabled"}>${ic(n.s === "done" ? "boxon" : "box")}</label>`;
  /* 站在今天上的記號。簡單子任務是可以勾的方框，和其他頁同一個動作 */
  function nowMark(n, x, y, cls = "", { tick = true, quiet = false } = {}) {
    const style = `style="left:${N(x)}px;top:${N(y)}px"`, box = n.light && !n.kids.length, name = `tnow ${look(n.s)}${n.depth ? " sub1" : ""} ${cls}`;
    if (box && tick) return tickBox(n, x, y, cls);
    return quiet ? `<span class="${name}" ${style}>${ic(dotIcon(n.s))}</span>` : `<button type="button" class="${name}" ${style} data-tm-pick="${e(n.id)}" tabindex="-1" aria-label="${e(n.name)}">${ic(dotIcon(n.s))}</button>`;
  }
  const stopMark = (c, x, y) => `<button type="button" class="tstop hotx" style="left:${N(x)}px;top:${N(y)}px" data-tm-pick="${e(c.id)}" aria-label="${t("case.paused")}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5v9M10.5 3.5v9"/></svg></button>`;
  /* 尺規：哪幾天要寫字 → [[天, 字, 類別]…] */
  function ticks(a, b, ppd) {
    const out = [], step = ppd >= 30 * F ? 1 : ppd >= 15 * F ? 2 : ppd >= 5.5 * F ? 7 : 0;
    for (let d = Math.floor(a); d <= b; d++) { const date = dateOf(d), wd = date.getUTCDay(), dm = date.getUTCDate(), we = wd % 6 ? "" : "we"; if (dm === 1) out.push([d, step ? "1" : "", "mon"]); else if (step === 1 || step === 2 && dm % 2 && dm < 31) out.push([d, String(dm), we]); else if (step === 7 && wd === 1) out.push([d, String(dm), dm < 4 || dm > 29 ? "tight" : ""]); }
    return out;
  }
  const stateWords = n => ["queue", "doing", "done"].includes(n.s) ? "" : said(n.s, big(n.said));
  const early = n => n.due === undefined || n.fin === undefined || n.due === n.fin ? "" : t(n.fin < n.due ? "tl.early" : "tl.tardy", { n: Math.abs(n.due - n.fin) });
  const counts = (reader, c, list) => reader.total(c.project, list.map(n => n.task), reader.issuesIn(c.project).filter(issue => !c.by.has(issue.taskId)).length); // the problems of the case itself too: the same number as on the map and in the list

  // ---------- 詳情：一筆、一件、一天。動作都是既有的（delivery.js、workspace.js 的 click 處理）
  const act = (name, label, n, more = "", cls = "") => `<button type="button" class="v-btn${cls}" data-delivery-action="${name}" data-project="${e(n.c.id)}" data-work="${e(n.task?.id || "")}" ${more}>${label}</button>`;
  const entry = (name, label, n, more = "") => `<button type="button" class="ad" data-delivery-action="${name}" data-project="${e(n.c.id)}" data-work="${e(n.task?.id || "")}" ${more}>${ic("plus")}${label}</button>`;
  function files(p) {
    return (p.refs || []).map(ref => {
      const id = ref.documentId || p.n.c.data.files.find(f => f.id === ref.fileId)?.documentId, version = id && documentModel.find(id)?.versions.find(v => v.id === ref.versionId);
      if (!version) return "";
      if (version.blobId) return `<button type="button" class="dcf" data-workspace-action="open-file" data-file="${e(id)}" data-version="${e(version.id)}">${ic("docs")}<span>${e(ref.name || version.name)}</span>${ic("out", "sm")}</button>`;
      const url = normalizeExternalUrl(version.url || "");
      return url ? `<a class="dcf" rel="noopener noreferrer" target="_blank" href="${e(url)}">${ic("docs")}<span>${e(ref.name || version.name)}</span>${ic("out", "sm")}</a>` : "";
    }).join("");
  }
  function pointActions(p, inCase) {
    const n = p.n, c = n.c, item = p.item ? `data-item="${e(p.item)}"` : "", out = [];
    if (p.act === "appointment" && c.active) out.push(act("appointment", t("tl.editEvent"), n, item));
    if (p.act === "timeline-edit-date" && c.active) out.push(act(p.act, t("tl.editDate"), n, item));
    if (p.reply && c.active) out.push(act("reply-date", t(p.title === t("tl.handBack") ? "tl.moveHandIn" : "tl.moveReply"), n, `data-item="${e(p.reply)}"`));
    if (p.act === "open-request") out.push(act(p.act, t("tl.openRequest"), n, item));
    if (p.record) out.push(`<button type="button" class="v-btn" data-open-project-tab="${p.tab}" data-project-id="${e(c.id)}" data-record-id="${e(p.record)}">${t(p.issue ? "tl.openIssue" : "tl.openRecord")}</button>`);
    if (p.k === "due" && c.active) out.push(inCase ? `<button type="button" class="v-btn" data-edit-task-schedule="${e(n.task.id)}">${t("tl.moveDue")}</button>` : act("edit", t("do.edit"), n));
    return out.join("");
  }
  const kindWord = p => p.k === "ap" ? t("tl.event") + (p.d > 0 ? "" : ` · ${t(p.ok ? "over.held" : "over.noResult")}`) : p.k === "ms" ? t("tl.keyDate") : p.k === "back" ? t("tl.agreedDay") : p.k === "is" ? p.issue ? t("state.issue") + (p.solved ? ` · ${t("tl.solved")}` : "") : t("tl.returnedKind") : p.k === "due" ? t("tl.due") : p.k === "fin" ? "" : p.k === "dlv" ? t(p.ok ? "tl.delivered" : "tl.dayOfDelivery") : t("tl.actual");
  function pointRow(p, on, { who = false, inCase = false, acts = true } = {}) {
    const n = p.n, title = p.k === "due" ? t("tl.dueShort") : p.k === "back" ? p.title : [p.time, p.title].filter(Boolean).join(" "), late = p.red ? ` · ${i18n.overdue(p.d)}` : "", facts = [who && !n.isOwn && e(n.name), e(kindWord(p)), e(away(p.d))].filter(Boolean).join(" · ");
    const icon = p.k === "due" ? `<span class="gt${p.red ? " u" : ""}"></span>` : p.k === "dlv" && !p.ok ? `<span class="gl0${p.red ? " u" : ""}"></span>` : markOf({ x: 8, ps: [p] }, 9, false, "", false).replace(/<(\/?)button type="button"/, "<$1span").replace("</button>", "</span>").replace(/ (data-tm-ev|aria-label)="[^"]*"/g, "");
    const extra = [p.who, p.nth, ...(p.days || []), p.place].filter(Boolean).join(" · "), note = on && p.note ? `<p>${e(p.note)}</p>` : "", docs = files(p), buttons = on && acts ? (p.k === "dlv" ? deliveryActions(n.c, inCase) : pointActions(p, inCase)) : "";
    return `<li class="${on ? "on" : ""}"><time>${e(full(p.d))}</time><i aria-hidden="true">${icon}</i><div><button type="button" class="tt${p.red ? " red" : ""}" data-tm-ev="${e(p.key)}" aria-expanded="${on}">${e(title + late)}</button><small>${facts}</small>${extra ? `<small class="s2">${e(extra)}</small>` : ""}${note}${docs ? `<div class="dcs">${docs}</div>` : ""}${buttons ? `<div class="pa">${buttons}</div>` : ""}</div></li>`;
  }
  function pointList(points, open, options) {
    const i = points.findIndex(p => p.d > 0), at = i < 0 ? points.length : i, one = p => pointRow(p, open === p.key, options);
    return `<ul class="dlx">${points.slice(0, at).map(one).join("")}<li class="td">${todayWord()} ${e(full(0))}</li>${points.slice(at).map(one).join("")}</ul>`;
  }
  const deliveryActions = (c, inCase) => [inCase && c.active && `<button type="button" class="v-btn" data-action="open-project-schedule">${t("tl.moveDelivery")}</button>`, c.ready && `<button type="button" class="v-btn is-pri" data-delivery-action="accept-goal" data-project="${e(c.id)}">${t("over.deliver")}</button>`].filter(Boolean).join("");
  function nextAction(n) {
    if (!n.c.active || n.s === "done") return "";
    const task = n.task, asks = task.requests || [], assigned = asks.find(r => r.assignment);
    if (assigned?.state === "checking") return act("home-check", t("do.checkIn"), n, `data-item="${e(assigned.id)}" data-round="${e(assigned.rounds.at(-1).id)}"`, " is-pri");
    if (assigned && ["waiting", "revise"].includes(assigned.state)) return act("home-receive", t("do.receive"), n, `data-item="${e(assigned.id)}"`, " is-pri");
    const reply = asks.find(r => r.state === "waiting" && r.direction !== "inbound" && !r.items);
    if (n.s === "waiting" && reply) return act("home-reply", t("do.reply"), n, `data-item="${e(reply.id)}"`, " is-pri");
    if (n.kids.some(k => k.s !== "done")) return "";
    return n.light ? `<label class="v-btn is-pri"><input type="checkbox" class="v-hide" data-delivery-check="${e(task.id)}" data-work="${e(task.parentId)}">${t("do.finish")}</label>` : act("complete", t("do.finish"), n, "", " is-pri");
  }
  /* 任務與案件的詳情，順序固定：路徑、名稱、狀況 → 按鈕 → 是誰、哪一天 → 底下的任務（全站的任務列）→ 日期 */
  const deliveryFact = c => c.days === undefined ? e(t("date.none")) : `${e(full(c.days))} <span>${e(c.delivered ? (c.nth > 1 ? t("tl.nthDelivery", { n: c.nth }) : t("state.delivered")) : c.paused ? t("case.paused") : c.late ? i18n.overdue(c.days) : away(c.days))}</span>`;
  const under = (title, list) => !list.length ? "" : sectionHTML(title, `<div class="tl0">${list.map(k => taskRow({ kind: k.s, name: k.name, open: `data-tm-pick="${e(k.id)}"`, words: stateWords(k), date: k.s === "done" || k.due === undefined ? "" : onAxis(k.due),
    dot: k.light ? `<label class="d-tree-check-hit pt"><input type="checkbox" class="d-tree-check" data-delivery-check="${e(k.task.id)}" data-work="${e(k.task.parentId)}" aria-label="${tx("row.finish", { name: k.name })}"${k.s === "done" ? " checked" : ""}${k.c.active ? "" : " disabled"}></label>` : "" })).join("")}</div>`, { n: `${list.filter(k => k.s === "done").length}/${list.length}` });
  const dates = (points, adds, view, options) => sectionHTML(t("tl.days"), points.length ? pointList(points, view.ev, options) : `<p class="none">${t("tl.none")}</p>`, { actions: adds ? `<span class="adds">${adds}</span>` : "" });
  function taskPanel(n, view, inCase) {
    const c = n.c, due = dayOf(n.task.due), last = n.due ?? n.back, trail = []; for (let up = n.up; up; up = up.up) trail.unshift(up); trail.unshift(c);
    const marks = [n.said && stateWord(n.s, e(n.said), { mark: true }), ...n.others.map(item => stateWord(item.kind, big(item.text), { mark: true })), n.s === "done" && stateWord("done", t("state.finished"), { mark: true }), c.paused && `<span class="st pz">${t("case.paused")}</span>`].filter(Boolean).join("");
    const main = nextAction(n), left = n.kids.filter(k => k.s !== "done").length, who = (n.task.requests || []).find(req => req.assignment)?.person, days = c.days !== undefined && !c.delivered && !c.paused && n.s !== "done" && due !== null && last > 0 ? c.days - last : undefined;
    const nth = n.s === "done" ? c.past.findIndex(d => d >= n.fin) : -1, adds = !c.active || n.s === "done" ? "" : [due === null && (inCase ? `<button type="button" class="ad" data-edit-task-schedule="${e(n.task.id)}">${ic("plus")}${t("tl.setDue")}</button>` : entry("edit", t("tl.setDue"), n)), entry("milestone", t("tl.keyDate"), n), entry("appointment", t("tl.event"), n)].filter(Boolean).join("");
    return panelHTML({ trail: trail.map(up => [e(up.name), `data-tm-pick="${e(up.id)}"`]), title: e(n.name), marks,
      acts: `${main}${act("open", t("do.open"), n, "", main ? "" : " is-pri")}${c.active && n.s !== "done" ? act("sub", ic("plus") + t("task.sub"), n) : ""}`,
      notes: [!main && left && c.active && n.s !== "done" && t("tl.kidsLeft", { n: left }), nth >= 0 && t("tl.beforeNth", { n: nth + 1 })],
      facts: [[t("task.who"), e(who || t("task.me"))], [t("tl.dueShort"), due === null ? e(t("date.none")) : e(full(due - today))], due === null && n.back !== undefined && [t(who ? "tl.handBack" : "tl.reply"), e(full(n.back))], [t("tl.dayOfDelivery"), deliveryFact(c)], days !== undefined && [t("tl.gap"), e(days < 0 ? t("tl.after", { n: -days }) : t("tl.nDays", { n: days }))]],
      sections: under(t("row.subs"), n.kids) + dates(n.points, adds, view, { inCase }) });
  }
  function casePanel(c, view, inCase, reader) {
    const marks = counts(reader, c, below(c)), required = model().progress(c.data);
    return panelHTML({ title: e(c.name), marks: marks.map(m => stateWord(m.kind, big(m.text), { mark: true })).join("") + (c.paused ? pausedWord() : ""),
      acts: `${c.ready ? act("accept-goal", t("over.deliver"), c.own, "", " is-pri") : ""}${inCase ? "" : `<button type="button" class="v-btn${c.ready ? "" : " is-pri"}" data-open-project="${e(c.id)}">${t("tl.openCase")}</button>`}${c.active ? act("create", ic("plus") + t("do.addTask"), c.own) : ""}${inCase && c.active ? `<button type="button" class="v-btn" data-action="open-project-schedule">${t(c.days === undefined ? "tl.setDelivery" : "tl.moveDelivery")}</button>` : ""}${!inCase && uiState.focusProjectId !== c.id ? `<button type="button" class="lk" data-focus-project="${e(c.id)}">${t("tl.onlyCase")}</button>` : ""}`,
      notes: [c.ready && t("tl.readyText")], facts: [c.goal && [t("case.goal"), e(c.goal)], [t("tl.dayOfDelivery"), deliveryFact(c)], required.total && [t("tl.required"), `${required.done}/${required.total}`]],
      sections: under(t("tl.tasks"), c.kids) + dates(casePoints(c), c.active ? entry("appointment", t("tl.event"), c.own) : "", view, { who: true, inCase }) });
  }
  const pausedWord = () => `<span class="st pz">${t("case.paused")}</span>`;
  function ownPanel(c, view, inCase) {
    const points = casePoints(c).filter(p => p.n === c.own);
    return panelHTML({ trail: [[e(c.name), `data-tm-pick="${e(c.id)}"`]], title: t("tl.caseLane"), marks: c.paused ? pausedWord() : "", notes: [t("tl.caseLaneText")], facts: [[t("tl.dayOfDelivery"), deliveryFact(c)]],
      sections: dates(points, c.active ? entry("appointment", t("tl.event"), c.own) : "", view, { inCase }) });
  }
  // The delivery to come is a day of the case like any other.
  const casePoints = c => [...everyPoint(c), ...c.gone, ...(c.days !== undefined && !c.delivered ? [{ d: c.days, k: "dlv", key: c.id + "/|goal", n: c.own, ok: false, red: c.late, title: t("tl.delivery"), note: c.goal }] : [])].sort((a, b) => a.d - b.d);
  function dayPanel(cases, view, inCase) {
    const day = view.day - today, points = cases.flatMap(casePoints).filter(p => p.d === day), live = cases.filter(c => c.active);
    const add = !live.length ? "" : live.length === 1 ? entry("appointment", t("tl.event"), live[0].own, `data-date="${iso(view.day)}"`) : `<button type="button" class="ad" data-tm-add data-date="${iso(view.day)}" aria-haspopup="menu" aria-expanded="false">${ic("plus")}${t("tl.event")}</button>`;
    return panelHTML({ trail: [[`${e(weekday(day))} · ${e(away(day))}`]], title: e(full(day)), sections: sectionHTML(t("tl.days"), points.length ? `<ul class="dlx">${points.map(p => pointRow(p, view.ev === p.key, { who: true, inCase })).join("")}</ul>` : `<p class="none">${t("tl.emptyDay")}</p>`, { n: points.length || "", actions: add && `<span class="adds">${add}</span>` }) });
  }
  /* 完整紀錄：每一筆，新的在上，照日子分組。去處和案件的「完整紀錄」相同 */
  function logPanel(cases) {
    const rows = cases.flatMap(c => (c.data.activity || []).map((item, i) => ({ c, item, i, day: dayOf(item.at || item.date), at: String(item.at || item.date || "") }))).filter(row => row.day !== null).sort((a, b) => b.day - a.day || b.at.localeCompare(a.at) || a.i - b.i), days = new Map(); for (const row of rows) (days.get(row.day) || days.set(row.day, []).get(row.day)).push(row);
    const one = ({ c, item }) => { const id = item.id.startsWith("activity-") ? item.id.slice(9) : item.id, issue = c.data.issues.find(row => row.id === id), task = c.by.get(item.taskId), tab = issue ? "records" : item.taskId ? "board" : "activity";
      const go = task && !issue ? `data-tm-pick="${e(task.id)}"` : `data-open-project-tab="${tab}" data-project-id="${e(c.id)}" data-record-id="${e(issue?.id || item.taskId || item.id)}"`;
      return `<li><button type="button" ${go}><i><span class="tev ${issue ? "is" : "rec"}" style="left:8px;top:9px">${issue ? ic("issue") : "<i></i>"}</span></i><span><b>${e(recordWords(item, "title"))}</b><small>${e([c.name, task?.name, model().byline(item)].filter(Boolean).join(" · "))}</small></span><time>${item.at ? e(i18n.clock(item.at)) : ""}</time></button></li>`; };
    // Two or more tasks added on one day are one line; it unfolds.
    const added = row => /^新增(子)?任務/.test(row.item.title || ""); // i18n-data
    const day = list => { const many = list.filter(added); if (many.length < 2) return list.map(one).join(""); return list.filter(row => !added(row) || row === many[0]).map(row => row !== many[0] ? one(row) : `<li><details><summary><i><span class="tev rec" style="left:8px;top:9px"><i></i></span></i><b>${t("tl.addedMany", { n: many.length })}</b>${ic("down", "sm")}</summary><ul>${many.map(one).join("")}</ul></details></li>`).join(""); };
    return panelHTML({ trail: [[uiState.focusProjectId ? e(cases[0]?.name || "") : t("head.allCases")]], title: t("tl.log"), cls: "rc",
      sections: [...days].map(([on, list]) => sectionHTML(`${on === today ? `${todayWord()} ` : ""}${e(full(on - today))}`, `<ul>${day(list)}</ul>`, { note: e(weekday(on - today)) })).join("") || `<p class="none">${t("tl.logNone")}</p>` });
  }
  /* 給其他頁用：一件任務（或沒有 workId＝整個案件）的面板內容；找不到＝空字串。ev＝打開的那一筆日子 */
  function detail(projectId, workId = "", { ev = "" } = {}) {
    const project = getProject(projectId); if (!project || !workspaceData[projectId]) return "";
    today = dayOf(localISODate()); const reader = model().mapStatusReader(), c = caseNode(project, reader), n = workId ? c.by.get(workId) : c, inCase = uiState.surface === "project";
    return !n ? "" : n.isCase ? casePanel(n, { ev }, inCase, reader) : taskPanel(n, { ev }, inCase);
  }

  // ==================== 時間軸頁與案件的分頁
  const scales = [["44", "tl.byDay"], ["17", "tl.byWeek"], ["4.6", "tl.byMonth"], ["all", "tl.byAll"]];
  const slack = 180; // px drawn beyond either side while moving
  class ChronView extends HTMLElement {
    connectedCallback() {
      this.view = views.get(this.dataset.chron); if (!this.view) return;
      this.one = this.dataset.scope === "case"; this.lanes = []; this.W = 0; this.pressed = false;
      this.build(); this.width = new ResizeObserver(() => { if (this.clientWidth !== this.seen) this.draw(); }); this.width.observe(this);
      this.away = new AbortController(); const on = (target, type, run, options = {}) => target.addEventListener(type, run, { ...options, signal: this.away.signal });
      on(window, "scroll", () => { if (compact.matches) this.soon(false); }, { passive: true }); on(window, "resize", () => { if (compact.matches && innerHeight !== this.high) { this.high = innerHeight; this.soon(false); } });
      on(window, "keydown", event => { if (event.key === "Escape" && this.opened() && !event.defaultPrevented && !document.querySelector("dialog[open]:not(.tm-sheet), .d-row-pop:not([hidden])") && this.getClientRects().length) this.shut(); });
      on(compact, "change", () => { this.build(); }); this.wire();
    }
    disconnectedCallback() { this.width?.disconnect(); this.away?.abort(); cancelAnimationFrame(this.frame); clearTimeout(this.rest); document.querySelector("#tm-tip")?.remove(); }
    projects() { return this.one ? [getProject(this.dataset.project)].filter(Boolean) : getPortfolioProjects().filter(project => !uiState.focusProjectId || project.id === uiState.focusProjectId); }
    opened() { const v = this.view; return Boolean(v.sel || v.day !== null || v.log); }
    find(id) { for (const c of this.cases) { if (c.id === id) return c; if (id === c.id + "/") return c.own; if (id.startsWith(c.id + "/")) return c.by.get(id.slice(c.id.length + 1)); } }
    /* 資料讀一次；之後拖曳、縮放只重排 */
    build() {
      today = dayOf(localISODate()); this.reader = model().mapStatusReader(); this.cases = this.projects().map(project => caseNode(project, this.reader));
      const v = this.view; this.any = this.cases.some(c => c.days !== undefined || everyPoint(c).length); if (v.sel && !this.find(v.sel)) v.sel = "";
      this.dates = this.cases.flatMap(casePoints); this.has = new Set(this.dates.map(p => p.d)); this.spanOf = null; this.miniFor = "";
      this.high = innerHeight; this.shell(); this.draw();
    }
    shell() {
      if (!this.any) { this.innerHTML = this.blank(); return; }
      const legend = [["u", t("state.late")], ["w", t("state.waiting")], ["gate", t("tl.dueShort")], ["ms", t("tl.agreedDay")]].map(([k, text]) => `<span><svg class="tx-lines" width="18" height="14" aria-hidden="true">${k === "gate" ? line("M9 1V13", "gate") : k === "ms" ? line("M9 3l4 4-4 4-4-4Z", "ms") : line("M0 7H18", k)}</svg>${text}</span>`).join("");
      this.innerHTML = `<div class="tl1"><div class="tm-ax"></div><div class="tm-st" tabindex="0" role="group" aria-label="${t("nav.list")}"><div class="tm-cv"></div></div><footer class="ft2"><div class="lg2">${legend}</div><div class="tm-mini" tabindex="0" role="slider" aria-label="${t("tl.whole")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div><div class="sc"><button type="button" data-tm-alerts aria-pressed="${this.view.alerts}" aria-label="${t("tl.alerts")}">${t(compact.matches ? "tl.alertsShort" : "tl.alerts")}</button><hr>${scales.map(([k, key]) => `<button type="button" data-tm-scale="${k}" aria-label="${t(key)}">${t(compact.matches && k === "all" ? "tl.byAllShort" : key)}</button>`).join("")}</div></footer><button type="button" class="v-btn tm-home" data-tm-home hidden>${t("tl.toToday")}</button></div>`;
      this.st = this.querySelector(".tm-st"); this.cv = this.querySelector(".tm-cv"); this.ax = this.querySelector(".tm-ax"); this.mini = this.querySelector(".tm-mini"); this.seen = undefined;
      this.panel();
    }
    /* 沒有日期：一條走到今天、之後是點線的圖，和下一步 */
    blank() {
      const c = this.cases[0], has = c && this.cases.some(item => item.data.tasks.length), can = !this.one || c?.active;
      const next = !can ? "" : !this.one ? (c ? `<button type="button" class="v-btn is-pri" data-open-project="${e(c.id)}">${t("tl.openCase")}</button>` : `<button type="button" class="v-btn is-pri" data-workspace-action="new-project">${ic("plus")}${t("add.case")}</button>`)
        : has ? `<button type="button" class="v-btn is-pri" data-action="open-project-schedule">${t("tl.setDelivery")}</button><button type="button" class="v-btn" data-delivery-action="appointment" data-project="${e(c.id)}" data-work="">${t("add.event")}</button>` : `<button type="button" class="v-btn is-pri" data-delivery-action="create">${t("do.addFirst")}</button>`;
      return `<div class="e1"><svg class="tx-lines" viewBox="0 0 520 96" width="520" height="96" aria-hidden="true"><path class="p" d="M30 48H200"/><path class="dots" d="M200 48C290 48 270 18 350 18H400C450 18 440 48 478 48M200 48H478M200 48C290 48 270 78 350 78H400C450 78 440 48 478 48"/><path class="now" d="M200 6V90"/><circle cx="200" cy="48" r="4"/>${diamond(486, 48)}</svg><h2>${t("tl.none")}</h2><p>${t(can && this.one && !has ? "tl.noneTasks" : "tl.noneHow")}</p><div class="pa">${next}</div></div>`;
    }
    // ---------- 上下的位置：只看內容，不看現在拖到哪裡，所以拖曳與縮放時列不會跳
    layout() {
      const m = compact.matches, W = this.st.clientWidth, v = this.view, lc = m || this.one ? 0 : W < 860 ? 172 : 206, G = this.G = { m, W, lc, pw: W - lc, u: F }; this.lanes = []; let y = m ? 0 : 14;
      if (!v.shut) this.firstFolds();
      const count = a => a.reduce((n, k) => n + 1 + (v.closed.has(k.id) ? 0 : count(k.kids)), 0);
      for (const c of this.cases) {
        const g = { c, top: y, lanes: [], shut: !this.one && v.shut.has(c.id) }, top = [...(c.own.points.length || c.paused ? [c.own] : []), ...c.kids]; g.tight = count(top) > 12;
        if (m) { g.head = y + 8; y += (this.one ? 6 : g.shut ? 50 : 54) * (this.one ? 1 : F); }
        if (g.shut) {
          const n = top.length, sp = Math.min(m ? 6 : 7, 46 / Math.max(1, n)); y += m ? 4 : 26 * F; g.y0 = y; top.forEach((k, i) => g.lanes.push({ n: k, y: y + i * sp, d: 0 })); y += Math.max(0, n - 1) * sp + (m ? 8 : 12);
          if (!m) y = Math.max(y, g.top + (48 + (wide(c.name, 14, 500) > lc - 82 ? 20 : 0)) * F);
        } else {
          const go = (n, d) => {
            // A row keeps the height it had when one came in: ticking something off must not move the ones below it.
            if (!v.heights.has(n.id)) v.heights.set(n.id, !m && !n.isOwn && n.points.some(p => p.d < 0 || p.d === 0 && p.k !== "due")); const lab = v.heights.get(n.id) && !g.tight, hh = m ? (d ? 48 : 52) : lab ? (d ? 51 : 54) : d ? 28 : 31;
            g.lanes.push({ n, y: y + (m ? 32 : d ? 22 : 24) * F, d, lab }); y += hh * F; if (!v.closed.has(n.id)) n.kids.forEach(k => go(k, d + 1));
          };
          top.forEach(k => go(k, 0)); if (!c.kids.length) y += 44 * F;
        }
        y = Math.max(y, g.top + (m ? 50 : g.shut ? 56 : 78) * F); if (c.ready && !g.shut) { if (m) { g.ready = y + 4; y += 52; } else y = Math.max(y, g.top + 118 * F); } g.bot = y; const own = g.lanes.filter(l => !l.n.isOwn), ls = own.length ? own : g.lanes, mid = ls.length ? (ls[0].y + ls.at(-1).y) / 2 : g.top + 40; g.mid = g.gy = mid; g.ys = null;
        if (c.days !== undefined) { const beyond = g.lanes.filter(l => !g.shut && l.n.last > c.days); if (beyond.length) { const free = []; for (let at = g.top + 24; at < g.bot - 12; at += 4) if (beyond.every(l => at < l.y - 44 || at > l.y + 40)) free.push(at); if (free.length) { g.ys = free; g.mid = g.gy = [...free].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]; } } }
        this.lanes.push(g); y += m ? 10 : this.one ? 0 : 20;
      }
      if (m && !this.one) y += 52; this.H = y + 16;
    }
    /* 第一次打開：先保證每個案件都看得到（收成一束），再依序打開放得下的。之後只由人開合 */
    firstFolds() {
      const v = this.view, high = Math.max(400, this.st.clientHeight || innerHeight - 260); v.shut = new Set(); if (this.one || this.cases.length < 2) return;
      const size = c => c.kids.reduce(function add(sum, n) { return sum + 42 + n.kids.reduce(add, 0); }, 20); let left = high * 1.8 - this.cases.length * 76; const all = this.cases.length * 76 > high;
      this.cases.forEach((c, i) => { const need = size(c) - 76; if (all || i && need > left) v.shut.add(c.id); else left -= Math.max(0, need); });
    }
    // ---------- 左右：v.ppd 一天幾 px，v.left 左緣是哪一天（真的日子，換日時不會跟著跑）
    get ox() { return this.view.left - today; } set ox(d) { this.view.left = d + today; }
    X(d) { return (d - this.ox) * this.view.ppd; }
    range() { if (this.spanOf) return this.spanOf; let a = -2, b = 4; for (const p of this.dates) { a = Math.min(a, p.d); b = Math.max(b, p.d); } for (const c of this.cases) for (const n of below(c)) for (const d of [n.sent, n.back, n.due]) if (d !== undefined) { a = Math.min(a, d); b = Math.max(b, d); } return this.spanOf = [a, b]; }
    restAt() { const G = this.G; return (G.m ? .5 : this.one ? .42 : G.pw < 700 ? .54 : .4) * G.pw; }
    fit() { const G = this.G, [a, b] = this.range(), pad = G.m ? 14 : 34, right = G.m ? 22 : 124 * F, min = G.m ? G.pw * .4 : Math.min(400, G.pw * (G.pw < 700 ? .54 : .44)), r = Math.max(this.restAt() / G.pw * .92, Math.min(.56, -a / (b - a))), x0 = Math.max(min, r * G.pw); this.view.ppd = Math.max(.7, Math.min(64, (x0 - pad) / -a, (G.pw - right - x0) / b)); this.ox = -x0 / this.view.ppd; this.view.mode = "all"; }
    scale(ppd, at = this.restAt(), day = at / this.view.ppd + this.ox) { this.view.ppd = Math.max(.7, Math.min(120, ppd)); this.ox = day - at / this.view.ppd; }
    draw(refit = true) {
      if (!this.any) return; this.seen = this.clientWidth; if (!this.seen || !this.st) return; readType(); this.style.setProperty("--tf", F);
      const v = this.view; this.classList.toggle("with", this.opened() && !compact.matches); this.classList.toggle("tight", this.clientWidth < 1000); if (compact.matches) this.style.setProperty("--tm-top", `calc(var(--m-bar-height) + ${(this.one ? projectTabs : document.querySelector(".m-views"))?.offsetHeight || 0}px)`); // the ruler stops under the tabs, which stand still as well
      const foot = this.querySelector(".ft2"), legend = this.querySelector(".lg2"); legend.className = "lg2"; if (this.mini.clientWidth < 165 || foot.scrollWidth > foot.clientWidth) legend.className = "lg2 hid";
      this.layout();
      // Until someone has moved it, it is laid out for the room there is. After that only 全期 follows the width.
      if (!v.ppd || v.untouched && refit) { this.fit(); if (v.ppd < 9 && !this.G.m) { this.scale(17, this.restAt(), 0); v.mode = "17"; } v.untouched = true; }
      else if (v.mode === "all" && refit) this.fit();
      this.paint();
    }
    // Moving left and right: the drawn layer slides, and is drawn again only when its margin is used up. Zooming: the rows on the screen are drawn at every step.
    // At rest the rows one screen above and below are there as well, so that Tab and reading aloud go on from one to the next.
    soon(moved = true) { if (moved) this.view.untouched = false; this.frame ||= requestAnimationFrame(() => { this.frame = 0; if (this.st?.clientWidth) this.step(); }); clearTimeout(this.rest); this.rest = setTimeout(() => this.settle(), 160); }
    step() {
      const at = this.drawn, v = this.view, dx = (at.ox - this.ox) * v.ppd, [vt, vb] = this.viewport();
      if (!at.loose && dx || at.ppd !== v.ppd || Math.abs(dx) > slack - 20 || vt < at.top || vb > at.bottom || at.glides && vt !== at.vt) return this.paint(true);
      if (dx === at.dx) return; at.dx = dx; for (const el of [this.cv.querySelector(".mv"), this.ax.firstElementChild]) el.style.transform = `translateX(${N(dx)}px)`; this.whole(); this.homeKey();
    }
    settle() { if (this.pressed) { this.rest = setTimeout(() => this.settle(), 160); return; } if (this.isConnected && this.st?.clientWidth && (this.drawn.loose || this.drawn.dx || this.drawn.vt !== this.viewport()[0])) this.paint(); }
    viewport() { if (!this.G.m) return [this.st.scrollTop, this.st.scrollTop + this.st.clientHeight]; const top = this.cv.getBoundingClientRect().top; return [-top, innerHeight - top]; }
    paint(partly = false) {
      const { m, W, lc, pw } = this.G, v = this.view, X = d => this.X(d), T0 = X(0), lines = [], tops = [], html = [], left = [], [vt, vb] = this.viewport(), one = this.one, fun = m ? 40 : 84, side = partly ? slack : 20, margin = partly ? 160 : Math.max(900, vb - vt); this.side = side; this.clusters = new Map(); this.crossed = []; let glides = false;
      const near = (top, bottom) => bottom > vt - margin && top < vb + margin;
      for (const g of this.lanes) {
        const c = g.c; if (!near(g.top - 20, g.bot + 20)) continue;
        const gone = c.days === undefined, xg = gone ? 0 : X(c.days); if (!m && g !== this.lanes[0]) left.push(`<div class="hair" style="top:${N(g.top - 10)}px"></div>`);
        if (!one) left.push(this.caseHead(g, m, lc));
        const lo0 = Math.max(g.top + 24, Math.min(vt + 64, g.bot - 50)), hi0 = Math.min(g.bot - 24, Math.max(vb - 64, g.top + 50)); g.gy = m || g.shut || g.bot - g.top < vb - vt - 80 ? g.mid : (glides = true, Math.max(lo0, Math.min(hi0, g.mid))); if (g.ys && g.gy !== g.mid) { const at = g.gy; g.gy = g.ys.reduce((a, b) => Math.abs(b - at) < Math.abs(a - at) ? b : a); }
        const laneY = g.lanes.find(l => l.n.isOwn)?.y;
        for (const l of g.lanes) this.lane(g, l, { laneY, side, m, W, pw, X, T0, xg, gone, fun, lines, tops, html, show: near(l.y - 40, l.y + 40), vt });
        if (g.shut && !m && g.lanes.length) this.bundleSays(g, T0, pw, html);
        if (!c.kids.length && !g.shut && c.active) html.push(`<div class="ln lft" style="left:${m ? 16 : 6}px;top:${N(g.bot - 34 * F)}px">${act("create", t("do.addTask"), c.own).replace('class="v-btn"', 'class="lk"')}</div>`);
        if (!gone) { if (m || xg <= pw - 112 * F) tops.push(`<g data-goal="${e(c.id)}">${diamond(xg, g.gy, "hotx " + (c.delivered ? "d" : c.paused ? "hold" : c.late ? "u" : ""))}</g>`); if (!m) { if (xg > pw - 112 * F) html.push(this.goalTag(c, `right:0;top:${N(g.gy - 13 * F)}px`, true)); else if (xg > (T0 < pw * .3 ? 470 : -20)) html.push(this.goalTag(c, `left:${N(!c.delivered && xg < T0 && xg + 133 * F > T0 - this.nearName(g) ? T0 + 15 : xg + 15)}px;top:${N(g.gy - 13 * F)}px`)); if (c.ready && !g.shut) { const beside = this.keyBeside(c, xg, pw); html.push(this.deliverKey(c, beside ? `left:${N(beside)}px;top:${N(g.gy - 14 * F)}px` : `${xg > pw - 128 * F ? "right:8px" : `left:${N(xg + 14)}px`};top:${N(g.gy + 40 * F)}px`)); } } else if (g.ready) html.push(this.deliverKey(c, `right:16px;top:${N(g.ready)}px`)); }
      }
      const focused = this.cv.contains(document.activeElement) ? this.nameOf(document.activeElement) : null;
      this.cv.style.height = Math.max(this.H, m ? 0 : this.st.clientHeight) + "px"; this.cv.style.setProperty("--lc", lc + "px"); this.cv.classList.toggle("dim", v.alerts);
      this.cv.innerHTML = `${left.join("")}<div class="plot${lc ? " fade" : ""}"><div class="mv"><div class="txp" style="left:${N(T0 - 260)}px"></div>${this.nowLine(T0)}<svg class="tx-lines" width="${pw}" height="${this.H}" aria-hidden="true">${flowSVG(lines, tops, this.lanes.filter(g => g.c.days !== undefined).map(g => flowLines.ramp(rampOf(g.c), [X(g.c.days) - fun, 0, X(g.c.days) - 7, 0], .9)).join(""))}</svg>${html.join("")}</div></div>${m && !one ? `<button type="button" class="lk recm" data-chron-log style="top:${N(this.H - 58)}px">${t("tl.log")}</button>` : ""}`;
      if (focused) this.cv.querySelector(focused)?.focus({ preventScroll: true });
      this.show1(true); flowLines.again(this.one ? "case-timeline" : "timeline"); this.ruler(); this.whole(); for (const b of this.querySelectorAll("[data-tm-scale]")) b.setAttribute("aria-pressed", String(v.mode === b.dataset.tmScale && (v.mode !== "all" || X(this.range()[1]) <= pw)));
      this.drawn = { ox: this.ox, ppd: v.ppd, dx: 0, loose: partly, top: vt - margin, bottom: Math.max(vb, Math.min(this.H, vb + margin)), vt, glides }; this.homeKey();
    }
    homeKey() {
      const { lc, pw } = this.G, T0 = this.X(0), home = this.querySelector(".tm-home"), off = T0 < 0 ? -1 : T0 > pw ? 1 : 0; home.hidden = !off; home.style.left = off < 0 ? lc + 16 + "px" : "auto"; home.style.right = off > 0 ? "16px" : "auto";
    }
    /* 名稱貼著今天往左佔多寬：已經過去的交付，字不可以蓋到名稱，會蓋到就放到今天右邊 */
    nearName(g) { return g.shut ? 0 : Math.max(0, ...g.lanes.filter(l => Math.abs(l.y - g.gy) < 60 * F).map(l => wide(l.n.name, 13.5, 500) + wide(l.n.said || early(l.n), 12, 500) + 60)); }
    /* 交付在畫面外時，天數貼在右緣，佔多寬 */
    offWidth(c) { return Math.max(wide((c.paused ? t("case.paused") : t(c.days < 0 ? "date.overdueBig" : "date.leftBig", { n: Math.abs(c.days) })).replace(/<[^>]+>/g, "")) + 32 * F, wide(c.paused ? t("tl.wasDue", { day: full(c.days) }) : full(c.days))) + 44 + (c.ready ? 24 * F : 0); }
    /* 「記錄對外交付」在日期右邊；放不下才在下面 */
    keyBeside(c, xg, pw) { const at = xg + 15 + Math.max(58 * F, wide(full(c.days)) + 14) + 14; return xg <= pw - 112 * F && (this.X(0) > pw * .3 || at > 500 * F) && at + wide(t("over.deliver"), 12, 500) + 32 < pw ? at : 0; }
    deliverKey(c, style) { return act("accept-goal", t("over.deliver"), c.own, `style="${style}"`, ` rdy hotx${this.one ? " is-pri" : ""}`); }
    /* 今天這條線。手機上遇到案名就斷開，字不被線穿過 */
    nowLine(T0) {
      const x = N(T0 - .5); if (!this.G.m) return `<div class="txn" style="left:${x}px"></div>`; let at = 0, out = ""; const end = this.one ? this.H : this.H - 64;
      const cuts = [...(this.one ? [] : this.lanes.map(g => [g.head - 4, g.head + 44 * F])), ...this.crossed].sort((a, b) => a[0] - b[0]);
      for (const [from, to] of cuts) { if (from > at) out += `<div class="txn" style="left:${x}px;top:${N(at)}px;bottom:auto;height:${N(from - at)}px"></div>`; at = Math.max(at, to); } return out + `<div class="txn" style="left:${x}px;top:${N(at)}px;bottom:auto;height:${N(Math.max(0, end - at))}px"></div>`;
    }
    nameOf(el) { for (const key of ["data-tm-ev", "data-tm-pick", "data-tm-fold", "data-tm-shut", "data-delivery-check", "data-tm-to"]) if (el.hasAttribute(key)) return `[${key}="${CSS.escape(el.getAttribute(key))}"]${el.className.split(" ")[0] && !el.matches("input") ? "." + el.className.split(" ")[0] : ""}`; return null; }
    caseHead(g, m, lc) {
      const c = g.c, fold = `<button type="button" class="chp" data-tm-shut="${e(c.id)}" aria-expanded="${!g.shut}" aria-label="${e(t(g.shut ? "case.unfold" : "case.fold", { name: c.name, n: c.kids.length }))}">${ic(g.shut ? "plus" : "minus")}${c.kids.length}</button>`, name = `<button type="button" class="cn1" data-tm-pick="${e(c.id)}">${e(c.name)}</button>`;
      if (m) return `<div class="cz" style="top:${N(g.head)}px"><h2>${fold}${name}${c.days === undefined ? "" : this.goalTag(c, "position:static")}</h2></div>`;
      const marks = g.shut ? counts(this.reader, c, below(c)) : [];
      return `<div class="cz" style="top:${N(g.top + 6)}px;width:${lc - 36}px"><h2>${fold}${name}</h2>${g.shut && marks.length ? `<span class="cnt0" role="img" aria-label="${e(marks.map(k => k.text).join(t("list.comma")))}" title="${e(marks.map(k => k.text).join("  "))}">${marks.map(k => `<span class="${look(k.kind)}">${stateIcon(k.kind)}${k.count}</span>`).join("")}</span>` : !g.shut && c.goal ? `<p>${e(c.goal)}</p>` : ""}</div>`;
    }
    goalTag(c, style, off = false) {
      const small = `<small>${e(c.paused ? t("tl.wasDue", { day: full(c.days) }) : full(c.days))}</small>`, to = (off ? `data-tm-to="${c.days}"` : `data-tm-pick="${e(c.id)}"`) + ` aria-label="${e(`${t(c.delivered ? "tl.delivered" : "tl.delivery")} ${full(c.days)}${c.paused ? ` · ${t("case.paused")}` : ""}`)}"`, arrow = off ? ic("go") : "", nth = c.nth > 1 ? t("tl.nthDelivery", { n: c.nth }) : t("state.delivered");
      if (c.paused) return `<button type="button" class="gd hotx${off ? " off" : ""}" ${to} style="${style}"><span class="pz">${t("case.paused")}</span>${this.G.m ? "" : small}</button>`;
      if (this.one && !this.G.m) return `<button type="button" class="gd one hotx${off ? " off" : ""}${c.late ? " u" : ""}" ${to} style="${style}"><span>${c.delivered ? nth : t("tl.goal")}${arrow}</span>${small}</button>`;
      return `<button type="button" class="gd hotx${off ? " off" : ""}${c.delivered ? " d" : c.late ? " u" : ""}" ${to} style="${style}"><span>${c.delivered ? `<b>${nth}</b>` : c.days === 0 ? `<b class="is-words">${todayWord()}</b>` : tx(c.days < 0 ? "date.overdueBig" : "date.leftBig", { n: Math.abs(c.days) })}${arrow}</span>${this.G.m ? "" : small}</button>`;
    }
    /* 收成一束的案件：最要緊的一件貼在束的上面，替底下說話 */
    bundleSays(g, T0, pw, html) {
      const all = below(g.c), top = order.flatMap(s => all.filter(n => n.s === s)).sort((a, b) => order.indexOf(a.s) - order.indexOf(b.s) || (a.lateFrom ?? 0) - (b.lateFrom ?? 0))[0]; if (!top) return;
      const rest = all.filter(urgent).length - 1, right = Math.max(12, pw - Math.min(T0, pw - 6) + 14), middle = T0 > pw * .3;
      html.push(`<div class="ln sm1${middle ? "" : " lft hl"}" style="${middle ? `right:${N(right)}px;max-width:${N(Math.max(120, pw - right - 6))}px` : `left:6px;max-width:${N(Math.min(460, pw * .6))}px`};top:${N(g.y0 - 25 * F)}px"><button type="button" class="nmx" data-tm-pick="${e(top.id)}">${e(top.name)}</button>${stateWords(top)}${rest > 0 && wide(top.name, 13, 500) + 150 < pw - right ? `<small>${t("tl.others", { n: rest })}</small>` : ""}</div>`);
    }
    lane(g, l, { laneY, side, m, W, pw, X, T0, xg, gone, fun, lines, tops, html, show }) {
      const v = this.view, { n, y } = l, { out: base, tail, cls } = strand(n, y, X, n.isOwn && n.c.delivered ? n.c.days : undefined), dim = v.alerts && !urgent(n) ? "" : "hotx", closed = v.closed.has(n.id), over = !gone && tail < 1e9 && tail > xg + 1 && n.s !== "done" && !n.isOwn && !n.c.delivered; let out = base;
      if (over) out.push([`M${N(Math.max(xg, T0))} ${N(y)}H${N(g.shut ? Math.min(tail, Math.max(xg, T0) + 9) : tail)}`, "over"]);
      if (g.shut && over && tail > xg + 10) out = out.map(([d, k, part]) => [k === "f" ? d.replace(/H.*/, `H${N(Math.max(xg, T0))}`) : d, k, part]);
      const under = (g.shut || closed) && n.s !== "late" ? worstBelow(n) : null; if (under) { const xd = X(under.lateFrom); out.push([`M${N(xd)} ${N(y)}H${N(T0)}`, "u"], [`M${N(xd)} ${N(y - 7)}V${N(y + 7)}`, "gate u"]); }
      if (g.shut) out = out.filter(([, k]) => !k.startsWith("gate") || k.includes("u")).map(([d, k, part]) => k.startsWith("gate") ? [d.replace(/M([\d.-]+) .*/, `M$1 ${N(y - 4)}V${N(y + 4)}`), k] : [d, k, part]);
      // 早一次交付之前就完成的，接到那一次；其餘往（最後一次）交付。日子排在交付之後的不接過去
      const sent = n.s === "done" && !g.shut && laneY !== undefined && n.fin !== undefined ? n.c.past.find(d => d >= n.fin) : undefined;
      if (sent !== undefined && m) { /* the names stand over the lines on the phone: it ends at its tick, the panel says with which delivery it went */ }
      else if (sent !== undefined) { const xd = X(sent), x1 = Math.max(tail, xd - 46); out.push([xd - tail > 22 ? `M${N(tail)} ${N(y)}H${N(x1)}C${N(xd - 4)} ${N(y)} ${N(xd)} ${N(y - Math.min(20, (y - laneY) * .4))} ${N(xd)} ${N(laneY + 9)}` : `M${N(tail)} ${N(y)}C${N(xd)} ${N(y)} ${N(xd)} ${N(y - 10)} ${N(xd)} ${N(laneY + 9)}`, "d to", "sent"]); }
      else if (!gone && !over && tail <= xg + 1) { const x1 = Math.max(tail, xg - fun, xg > T0 + 12 ? T0 : -1e9); out.push([Math.abs(y - g.gy) < 1 ? `M${N(tail)} ${N(y)}H${N(xg - 8)}` : xg - x1 > 26 ? `M${N(tail)} ${N(y)}H${N(x1)}C${N(x1 + (xg - x1) * .6)} ${N(y)} ${N(x1 + (xg - x1) * .4)} ${N(g.gy)} ${N(xg - 7)} ${N(g.gy)}` : `M${N(tail)} ${N(y)}C${N(xg + 6)} ${N(y)} ${N(xg)} ${N(y + (g.gy - y) * .3)} ${N(xg)} ${N(g.gy + Math.sign(y - g.gy) * 8)}`, cls + (g.shut ? " thin" : ""), "join"]); }
      const at = lines.length, ramp = gone || n.c.paused ? "" : rampOf(n.c), drawn = list => { lines[at] = `<g data-l="${e(n.id)}">${owned(list.map(([d, k, part]) => [d, k + (dim ? " hotx" : ""), part]), n, ramp)}</g>`; }; drawn(out);
      if (g.shut && n.isOwn) { for (const d of n.c.past) tops.push(diamond(X(d), y, "d hotx", 5)); if (n.c.paused) html.push(stopMark(n.c, T0, y)); return; }
      if (g.shut) { if (n.s !== "done") tops.push(`<g class="${look(n.s)}">${n.s === "late" || under ? `<path class="dt u hotx" d="M${N(T0)} ${N(y - 4)}l4 7h-8z"/>` : `<circle cx="${N(T0)}" cy="${N(y)}" r="2.8" class="dt ${n.s === "waiting" ? "o " : ""}${dim}"/>`}</g>`); return; }
      if (!show) return;
      // 記號與它的字
      const cs = cluster(n.points, X), zone = gone || over ? 1e9 : xg - fun;
      for (const k of cs) { if (k.ps.length > 1) this.clusters.set(k.ps[0].key, k.ps); if (k.x > -side && k.x < pw + side) html.push(markOf(k, y, v.ev && k.ps.some(p => p.key === v.ev), dim)); }
      if (!m) this.laneWords(g, l, cs, { pw, T0, xg, gone, zone, dim, html });
      if (!["done", "case"].includes(n.s) && T0 > -side && T0 < pw + side) html.push(nowMark(n, T0, y, dim)); else if (n.isOwn && n.c.paused && T0 > -side && T0 < pw + side) html.push(stopMark(n.c, T0, y));
      // 名稱：貼在今天左邊；今天拖出畫面時靠在畫面邊上
      const after = Math.round((tail - xg) / v.ppd), fold = n.kids.length ? `<button type="button" class="chp" data-tm-fold="${e(n.id)}" aria-expanded="${!closed}" aria-label="${tx(closed ? "row.unfold" : "row.fold", { name: n.name })}">${ic(closed ? "plus" : "minus")}${n.kids.length}</button>` : "";
      const own = n.isOwn ? (n.c.paused ? `<span class="st pz">${t("case.paused")}</span>` : "") : closed && n.kids.length ? stateWords(n) + counts(this.reader, n.c, below(n)).slice(0, 2).map(k => said(k.kind, e(k.text))).join("") : stateWords(n), extra = n.s === "done" ? early(n) && `<small>${e(early(n))}</small>` : over ? `<small class="aft">${t("tl.after", { n: after })}</small>` : "", says = own + (extra || "");
      const texts = says.split(/<[^>]+>/).filter(Boolean).join(""), parts = (says.match(/class="(st|aft|)/g) || []).length || (extra ? 1 : 0), need = wide(n.name, l.d ? 12.5 : 13.5, 500) + (texts ? wide(texts, 12, 500) + 14 * Math.max(1, parts) : 0) + (fold ? 42 * F : 0) + 6;
      const side0 = Math.min(T0, pw - 6) - 15 - (T0 < pw ? l.d * 18 : 0), mid = y - 13 * F - g.gy, blocked = !m && !gone && xg > pw - 112 * F && (Math.abs(mid - 3 * F) < 30 * F || g.c.ready && Math.abs(mid - 50 * F) < 26 * F), edge = blocked ? Math.min(side0, pw - this.offWidth(g.c)) : side0, min = m ? 16 : this.G.lc ? 24 : 6, space = edge - min, body = `${fold}<button type="button" class="nmx" data-tm-pick="${e(n.id)}"${n.task ? ` data-lane="${e(n.task.id)}"` : ""}>${e(n.name)}</button>${says}`, name = `ln ${look(n.s)}${n.isOwn && !n.c.paused && !n.c.past.length && n.last <= 0 ? " calm" : ""}${l.d ? " sub1" : ""}${v.sel === n.id ? " sel" : ""} ${dim}`, top = m ? y - 30 * F : y - 23 * F;
      const went = sent ?? (n.c.delivered && n.s === "done" && n.fin !== undefined && n.fin <= n.c.days ? n.c.days : undefined), sentX = went === undefined ? 0 : X(went), rightOf = Math.max(Math.min(X(n.fin ?? 0) + 10, sentX - 12), min + need), own2 = went !== undefined && !m && X(n.fin) > min && rightOf < sentX - 7 && rightOf < pw - 8;
      const ends = n.isOwn && n.c.delivered && !m && X(n.c.days) - 50 - min > need && X(n.c.days) < pw;
      if (!m) { const right = ends ? X(n.c.days) - 50 : own2 ? rightOf : need <= space || T0 > pw * .3 ? edge : min + l.d * 14 + need; drawn(clear(out, y, right - need, right)); }
      if (ends) html.push(`<div class="${name}" style="right:${N(pw - X(n.c.days) + 50)}px;top:${N(top)}px">${body}</div>`);
      else if (own2) html.push(`<div class="${name}" style="right:${N(pw - rightOf)}px;max-width:${N(rightOf - min)}px;top:${N(top)}px">${body}</div>`); // its line ends at that delivery, so its name stands at its own tick, not at today
      else if (m && 16 + l.d * 16 + need > T0 - 4) { this.crossed.push([top, top + 24 * F]); }
      if (own2 || ends) return; if (m) html.push(`<div class="${name} lft hl" style="left:${16 + l.d * 16}px;max-width:${W - 32 - l.d * 16}px;top:${N(top)}px">${body}</div>`);
      else if (need <= space || T0 > pw * .3) html.push(`<div class="${name}" style="right:${N(pw - edge)}px;max-width:${N(Math.max(120, space))}px;top:${N(top)}px">${body}</div>`);
      else html.push(`<div class="${name} lft hl" style="left:${min + l.d * 14}px;max-width:${N(Math.min(pw * .6, 460))}px;top:${N(top)}px">${body}</div>`);
    }
    laneWords(g, l, cs, { pw, T0, xg, gone, zone, dim, html }) {
      const { n, y } = l, items = cs.map(k => { const p = k.ps.find(item => item.k === "is") || k.ps.at(-1); return { x: k.x, d: p.d, above: n.isOwn && p.d <= 0, txt: p.txt, short: p.k === "back" ? onAxis(p.d) : "", key: k.ps[0].key, pr: p.k === "due" ? 0 : p.k === "back" ? 1 : p.k === "fin" || p.k === "dlv" ? 2 : p.d > 0 ? 2 : p.k === "is" ? 3 : p.k === "ms" || p.k === "ap" ? 4 : 5, cls: p.red || p.k === "is" && !p.solved ? "red" : p.k === "back" ? "back" : p.k === "dlv" ? "dlv" : p.d >= 0 && !p.ok ? "plan" : "" }; });
      const tagW = 118 * F, taken = gone ? [] : xg > -20 && xg < pw - 112 * F ? [[xg - 10, xg + tagW]] : xg >= pw - 112 * F ? [[pw - this.offWidth(g.c), pw]] : [], keyAt = gone || !g.c.ready || this.keyBeside(g.c, xg, pw) ? [] : xg > pw - 128 * F ? [[pw - this.offWidth(g.c), pw]] : [[xg + 8, xg + 30 + wide(t("over.deliver"), 12, 500)]], near = at => Math.abs(at - g.gy - 9 * F) < 32 * F ? taken : Math.abs(at - g.gy - 50 * F) < 24 * F ? keyAt : [], stick = T0 <= pw * .3;
      const past = l.lab || n.isOwn ? place(items.filter(i => i.d <= 0 && !(n.s === "today" && i.d === 0 && i.pr === 0) && !i.above), [this.G.lc ? 24 : 4, T0 > 60 ? Math.min(pw - 6, T0 - 3) : pw - 6], near(y + 15 * F)) : [], future = items.filter(i => i.d > 0);
      const stuck = stick ? Math.min(pw * .6, 460, wide(n.name, 13.5, 500) + 14 * l.d + (n.kids.length ? 46 : 0) + wide(n.said || early(n) || t("tl.after", { n: 99 }), 12, 500) + 34) + 22 : 0, lo = Math.max(4, T0 + 16, stuck), ahead = place(future.filter(i => i.x <= zone), [lo, Math.min(pw - 6, zone === 1e9 ? pw : Math.max(zone + 36, lo))], near(y - 14 * F));
      for (const i of future.filter(item => item.x > zone)) {
        const wd = Math.min(room(i.txt), 200 * F); let set = false;
        for (const l0 of [i.x - wd - 2, i.x - wd / 2, i.x - 4]) if (l0 >= lo && l0 + wd <= pw - 4 && l0 + wd < Math.max(xg - 14, i.x + 5) && !near(y - 14 * F).some(([p]) => xg >= pw - 112 * F && l0 + wd > p) && !ahead.some(p => p.l < l0 + wd + 10 && p.l + p.wd > l0 - 10)) { ahead.push({ ...i, l: l0, wd }); set = true; break; }
        if (set) continue; const l0 = Math.max(lo, ...ahead.map(p => p.l + p.wd + 10)), left = Math.min(xg - 16, pw - 6, ...(xg >= pw - 112 * F ? near(y - 14 * F).map(([p]) => p - 6) : [])) - l0;
        if (i.short && wide(i.short) + 6 <= left) ahead.push({ ...i, txt: i.short, l: Math.max(l0, Math.min(i.x - wide(i.short) / 2, xg - 20 - wide(i.short))), wd: wide(i.short) + 5 }); else if (left >= 60 && l0 <= i.x && l0 + left >= i.x) ahead.push({ ...i, l: l0, wd: Math.min(wd, left) });
      }
      const given = items.some(i => i.above) ? place(items.filter(i => i.above && i.d <= 0), [this.G.lc ? 24 : 4, Math.min(pw - 6, Math.min(n.c.delivered ? this.X(n.c.days) - 35 : T0, pw - 6) - 30 - wide(n.name, 13.5, 500) - (n.c.paused ? 50 : 0))]).map(i => ({ ...i, top: y - 22 * F })) : []; // the lines of what went out with a delivery come in from below
      for (const [list, top] of [[past, y + 7 * F], [given, y - 22 * F], [ahead, y - 22 * F]]) for (const p of list) html.push(`<button type="button" class="tx-l${p.l < T0 && p.l + p.wd > T0 || p.d > 0 || n.c.past.length ? " hl" : ""} ${p.cls}${this.view.ev === p.key ? " on" : ""} ${dim}" data-tm-ev="${e(p.key)}" tabindex="-1" style="left:${N(p.l)}px;top:${N(top)}px;width:${N(p.wd)}px">${e(p.txt)}</button>`);
    }
    // ---------- 尺規：月在上、日在下，今天的日期大一級
    ruler() {
      const { lc, pw } = this.G, v = this.view, over = this.side > 20 ? this.side : 0, X = d => this.X(d), a = this.ox - over / v.ppd, b = this.ox + (pw + over) / v.ppd, T0 = X(0), out = [], word = todayWord(), todayNo = String(dateOf(0).getUTCDate()), half = wide(word, 12, 500) + wide(todayNo, 26, 300) / 2 + 8; let end = -99;
      for (const [d, s, cls] of ticks(a, b, v.ppd)) { if (!s || cls === "tight") continue; const x = X(d), hw = 9 * F; if (x > T0 - half - hw - 2 && x < T0 + 30 * F || x - hw < end + 3 || x < 8 - over || x > pw - 6 + over) continue; end = x + hw; out.push(`<button type="button" class="dy ${cls}${this.has.has(d) && v.ppd >= 15 ? " has" : ""}" style="left:${N(x)}px" data-tm-day="${d}" aria-label="${e(full(d))}">${s}</button>`); }
      const month = d => { const date = dateOf(d); return [words(d, { month: v.ppd * 30 < 90 ? "short" : "long" }), date.getUTCMonth() === 0 || d <= this.ox + 1 ? String(date.getUTCFullYear()) : ""]; }, firsts = [Math.ceil(a)]; for (let d = Math.ceil(a) + 1; d <= b; d++) if (dateOf(d).getUTCDate() === 1) firsts.push(d);
      let free = -99; firsts.forEach((d, i) => { let [name, year] = month(d); const next = firsts[i + 1] !== undefined ? X(firsts[i + 1] - .5) : 1e9, x = i ? X(d - .5) + 6 : 6 - over * 0; if (x + wide(name + year, 12, 500) + 12 > next) year = ""; const w = wide(name + year, 12, 500) + 8; if (x < free || x + w > pw + over || !i && x + w > next) return; free = x + w + 4; if (i) out.push(`<i class="mt" style="left:${N(X(d - .5))}px"></i>`); out.push(`<span class="mo" style="left:${N(x)}px">${e(name)}${year ? `<small>${year}</small>` : ""}</span>`); });
      if (T0 > -10 - over && T0 < pw + 10 + over) out.push(`<button type="button" class="t0" data-tm-day="0" style="left:${N(T0)}px"><em>${word}</em><b>${todayNo}</b></button>`);
      const held = this.ax.contains(document.activeElement) ? document.activeElement.dataset.tmDay : null; this.ax.innerHTML = `<div class="axc" style="left:${lc}px;width:${pw}px">${out.join("")}</div>` + (this.cur === undefined ? "" : this.curTag()); if (held !== null) this.ax.querySelector(`[data-tm-day="${held}"]`)?.focus({ preventScroll: true });
    }
    curTag() { const { lc, W } = this.G; return `<span class="cur" style="left:${N(Math.min(W - 60, Math.max(60, lc + this.X(this.cur))))}px">${e(full(this.cur))} ${e(weekday(this.cur))} · ${e(away(this.cur))}</span>`; }
    /* 全期間：每一天有幾件事，紅的是過了期限的；框是現在看的範圍 */
    whole() {
      const el = this.mini, W = el.clientWidth, v = this.view, [a0, b0] = this.range(), a = Math.min(a0 - 1, this.ox < a0 ? a0 - 1 : a0), b = b0 + 1, k = W / (b - a), x = d => (d - a) * k; this.mk = k; this.ma = a; if (!W) return;
      const l = Math.max(0, x(this.ox)), w = Math.max(10, Math.min(W, x(this.ox + this.G.pw / v.ppd)) - l), win = `left:${N(Math.min(l, W - 10))}px;width:${N(w)}px`; el.setAttribute("aria-valuenow", String(Math.round(Math.max(0, Math.min(100, l / W * 100))))); el.setAttribute("aria-valuetext", t("date.span", { from: full(Math.ceil(this.ox)), to: full(Math.floor(this.ox + this.G.pw / v.ppd)) }));
      if (this.miniFor === W + "|" + a && el.lastElementChild) { el.lastElementChild.style.cssText = win; return; } this.miniFor = W + "|" + a;
      const n = {}, red = {}; for (const p of this.dates) { if (p.k === "dlv" && !p.ok) continue; n[p.d] = (n[p.d] || 0) + 1; if (p.red) red[p.d] = 1; } const most = Math.max(3, ...Object.values(n)), bw = Math.max(1.5, Math.min(4, k * .5));
      el.innerHTML = `<svg viewBox="0 0 ${W} 30" preserveAspectRatio="none" aria-hidden="true"><path class="g" d="M0 24.5H${W}"/>${Object.entries(n).map(([d, c]) => `<rect${red[d] ? ' class="u"' : ""} x="${N(x(+d) - bw / 2)}" y="${N(20 - 14 * c / most)}" width="${bw}" height="${N(4 + 14 * c / most)}"/>`).join("")}${this.cases.filter(c => c.days !== undefined).map(c => `<path class="m" d="M${N(x(c.days))} 20.5l4 4-4 4-4-4Z"/>`).join("")}<path class="t" d="M${N(x(0))} 2V29"/></svg><div class="win" style="${win}"></div>`;
    }
    // ---------- 詳情：桌機在右側，手機從下方（同一種底部面板，Esc 與返回都關得掉）
    panelHTML() { const v = this.view; if (v.log) return logPanel(this.cases); if (v.day !== null) return dayPanel(this.cases, v, this.one); const n = v.sel && this.find(v.sel); return !n ? "" : n.isOwn ? ownPanel(n.c, v, this.one) : n.isCase ? casePanel(n, v, this.one, this.reader) : taskPanel(n, v, this.one); }
    panel() {
      const v = this.view; let el = this.querySelector("side-panel"); if (!el) this.append(el = document.createElement("side-panel"));
      el.fill(this.panelHTML(), { key: [v.sel, v.day, v.log].join("~"), closed: () => { if (this.opened()) this.shut(false); } });
    }
    /* 手機的面板蓋在圖上：關掉之後，剛才那條路再亮一秒才放掉；這時選了別件就直接換過去 */
    linger(id = "") { clearTimeout(this.lingers); this.trail = id; if (id) this.lingers = setTimeout(() => { this.trail = ""; this.show1(); }, flowLines.linger); }
    show(change, focus) {
      if (change.sel) this.linger();
      const v = this.view, was = this.opened(); if (!was) this.back = focus || this.nameOf(document.activeElement); const log = v.log || v.fromLog && this.opened(); Object.assign(v, { sel: "", ev: "", day: null, log: false }, change); v.fromLog = Boolean(log) && !v.log && this.opened(); document.querySelector(".tm-log")?.setAttribute("aria-pressed", String(v.log)); this.panel(); const width = this.classList.contains("with");
      if (this.any) { if (this.opened() !== width && !compact.matches) this.keepToday(() => this.draw(false)); else this.paint(); }
    }
    /* 詳情打開時圖變窄：今天留在原來的地方，除非會被蓋掉 */
    keepToday(run) { const v = this.view, x = this.X(0), was = this.G.pw; run(); if (x > this.G.pw - 60 && x <= was) { this.ox = -(this.G.pw - 60) / v.ppd; this.paint(); } }
    shut(focus = true) { const back = this.back, v = this.view; if (compact.matches && v.sel) this.linger(v.sel + (v.ev.endsWith("|goal") && !v.sel.includes("/") ? END : "")); this.show({ log: Boolean(v.fromLog) && !v.log }); if (this.opened()) return; if (focus && back) (this.querySelector(back) || this.st)?.focus({ preventScroll: true }); }
    wire() {
      let g = null, moved = false, md = null, pinch = null; const signal = this.away.signal, on = (type, run, options = {}) => this.addEventListener(type, run, { ...options, signal });
      const area = target => target.closest?.(".tm-st, .tm-ax"), inMini = target => target.closest?.(".tm-mini"), across = event => event.clientX - this.st.getBoundingClientRect().left - this.G.lc;
      const clear = () => { if (this.cur === undefined) return; this.cur = undefined; this.querySelector(".tm-cx")?.remove(); this.ax?.querySelector(".cur")?.remove(); };
      on("pointerdown", event => {
        if (!this.any || event.button) return; this.pressed = true;
        if (inMini(event.target)) { this.mini.setPointerCapture(event.pointerId); const d = (event.clientX - this.mini.getBoundingClientRect().left) / this.mk + this.ma, span = this.G.pw / this.view.ppd; md = d > this.ox && d < this.ox + span ? d - this.ox : span / 2; this.view.mode = this.view.mode === "all" ? "" : this.view.mode; this.ox = d - md; this.soon(); return; }
        const at = area(event.target); if (!at || event.target.closest(".cz") || !event.isPrimary) return; g = { x: event.clientX, y: event.clientY, ox: this.ox, sy: this.st.scrollTop, id: event.pointerId, at }; moved = false;
      });
      on("pointermove", event => {
        if (md !== null) { this.ox = (event.clientX - this.mini.getBoundingClientRect().left) / this.mk + this.ma - md; this.soon(); return; }
        if (g && !pinch) { const dx = event.clientX - g.x; if (!moved && Math.hypot(dx, event.clientY - g.y) < 5) return; if (!moved) { moved = true; this.st.classList.add("drag"); g.at.setPointerCapture(g.id); clear(); document.querySelector("#tm-tip")?.remove(); if (this.view.mode === "all") this.view.mode = ""; } this.ox = g.ox - dx / this.view.ppd; if (!this.G.m) this.st.scrollTop = g.sy - (event.clientY - g.y); this.soon(); return; }
        if (!this.any || this.G?.m || event.pointerType === "touch" || !this.st) return; if (!area(event.target)) return clear(); const x = across(event); if (x < 0) return clear(); const d = Math.round(x / this.view.ppd + this.ox); if (d === this.cur) return; clear(); this.cur = d; if (d) { this.cv.querySelector(".mv")?.insertAdjacentHTML("beforeend", `<div class="tm-cx" style="left:${N(this.X(d))}px"></div>`); this.ax.insertAdjacentHTML("beforeend", this.curTag()); }
      });
      const up = () => { g = null; md = null; this.pressed = false; this.st?.classList.remove("drag"); if (moved) setTimeout(() => { moved = false; }); }; on("pointerup", up); on("pointercancel", up); addEventListener("pointerup", () => { this.pressed = false; }, { signal, capture: true }); on("pointerleave", () => { if (!g) clear(); });
      on("click", event => { if (moved && area(event.target)) { event.stopPropagation(); event.preventDefault(); } }, { capture: true });
      // 兩指：放大縮小，兩指中間的那一天不動
      const gap = touches => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY), middle = touches => (touches[0].clientX + touches[1].clientX) / 2 - this.st.getBoundingClientRect().left - this.G.lc;
      on("touchstart", event => { if (event.touches.length === 2 && area(event.target)) { event.preventDefault(); g = null; moved = true; const at = middle(event.touches); pinch = { far: gap(event.touches), ppd: this.view.ppd, day: at / this.view.ppd + this.ox }; } }, { passive: false });
      on("touchmove", event => { if (!pinch || event.touches.length < 2) return; event.preventDefault(); this.view.mode = ""; this.scale(pinch.ppd * gap(event.touches) / Math.max(20, pinch.far), middle(event.touches), pinch.day); this.soon(); }, { passive: false });
      for (const type of ["touchend", "touchcancel"]) on(type, event => { if (pinch && event.touches.length < 2) { pinch = null; setTimeout(() => { moved = false; }, 50); } });
      on("wheel", event => { if (!area(event.target) || !this.any) return; const v = this.view; if (event.ctrlKey || event.metaKey) { event.preventDefault(); v.mode = ""; this.scale(v.ppd * Math.exp(-event.deltaY * .004), across(event)); clear(); this.soon(); } else if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) { event.preventDefault(); if (v.mode === "all") v.mode = ""; this.ox += (event.shiftKey ? event.deltaY || event.deltaX : event.deltaX) / v.ppd; clear(); this.soon(); } }, { passive: false });
      on("scroll", event => { if (event.target === this.st) this.soon(false); }, { capture: true, passive: true });
      on("keydown", event => {
        const v = this.view, k = event.key; if (!this.any || event.ctrlKey || event.metaKey || event.altKey) return;
        if (inMini(event.target) && (k === "ArrowLeft" || k === "ArrowRight")) { event.preventDefault(); if (v.mode === "all") v.mode = ""; this.ox += (k === "ArrowLeft" ? -1 : 1) * this.G.pw / v.ppd * .2; return this.soon(); }
        if (!event.target.closest(".tm-st")) return;
        if (k === "ArrowLeft" || k === "ArrowRight") { event.preventDefault(); if (v.mode === "all") v.mode = ""; this.ox += (k === "ArrowLeft" ? -1 : 1) * this.G.pw / v.ppd * .15; this.soon(); }
        else if (k === "+" || k === "=" || k === "-") { v.mode = ""; this.scale(v.ppd * (k === "-" ? .8 : 1.25)); this.soon(); } else if (k === "0") { this.fit(); this.soon(); }
        else if (k === "ArrowUp" || k === "ArrowDown") { event.preventDefault(); const all = this.lanes.flatMap(row => row.shut ? [] : row.lanes.map(l => l.n.id)), i = all.indexOf(v.sel); if (!all.length) return; const id = all[Math.max(0, Math.min(all.length - 1, i + (k === "ArrowUp" ? -1 : 1)))]; this.show({ sel: id }, ".tm-st"); if (!compact.matches) { this.st.focus({ preventScroll: true }); this.toLane(id); } }
      });
      // 滑鼠（只有真的滑鼠）、鍵盤焦點、選中都亮同一條路；手指沒有滑過
      const over = flowLines.pointer(id => { this.hover = id; this.show1(); }), of = el => { const key = el.dataset.tmEv, p = key && this.point(key); return p ? p.key.endsWith("|goal") ? p.n.c.id + END : p.n.id : el.dataset.tmPick ? el.dataset.tmPick + (el.matches(".gd") ? END : "") : ""; }, end = () => { document.querySelector("#tm-tip")?.remove(); };
      on("mouseover", event => { const el = event.target.closest("[data-tm-pick], [data-tm-ev]"); end(); if (!el || this.G?.m || g || !el.closest(".tm-st")) return over(""); if (flowLines.fine.matches) over(of(el)); const key = el.dataset.tmEv, p = key && this.point(key); tip(el, p ? (el.matches(".many") && this.clusters.get(key) || [p]) : null); });
      on("mouseleave", () => { end(); over(""); });
      on("focusin", event => { const el = event.target.closest(".tm-st :is([data-tm-pick], [data-tm-ev])"), id = el && el.matches(":focus-visible") ? of(el) : ""; if (id === this.keyed) return; this.keyed = id; this.show1(); });
      on("focusout", event => { if (this.keyed && !this.st?.contains(event.relatedTarget) && document.hasFocus()) { this.keyed = ""; this.show1(); } });
      on("click", event => this.press(event));
    }
    /* 指到的那條路亮起，其餘退後，它的交付浮起。指著交付＝每一條進來的；指著案件＝整個案件。不重畫 */
    show1(still = false) {
      const v = this.view, svg = this.cv?.querySelector("svg.tx-lines"); if (!svg) return; const id = this.hover || this.keyed || (v.sel ? v.sel + (v.ev.endsWith("|goal") && !v.sel.includes("/") ? END : "") : this.trail || ""), end = id.endsWith(END), key = end ? id.slice(0, -END.length) : id, whole = key && !key.includes("/"), goal = key.split("/")[0], up = [], down = [];
      for (const g of key ? svg.querySelectorAll(".flow-base g[data-l]") : []) { if (whole ? !g.dataset.l.startsWith(goal + "/") : g.dataset.l !== key) continue; for (const el of g.querySelectorAll("[data-seg]")) { if (el.dataset.part !== "in") down.push(el); else if (!end) up.push(el); } }
      flowLines.light(svg, up, down, still); const joins = down.some(el => el.dataset.part === "join");
      for (const el of svg.querySelectorAll("[data-goal]")) el.classList.toggle("lift", el.dataset.goal === goal && (whole || joins));
    }
    point(key) { return this.dates.find(p => p.key === key); }
    toLane(id) { const l = this.lanes.flatMap(row => row.lanes).find(row => row.n.id === id); if (!l) return; const [a, b] = this.viewport(); if (l.y - 44 < a) this.st.scrollTop = l.y - 60; else if (l.y + 40 > b) this.st.scrollTop = l.y + 60 - this.st.clientHeight; }
    press(event) {
      const v = this.view, on = key => event.target.closest(`[data-tm-${key}]`), value = key => on(key)?.dataset["tm" + key[0].toUpperCase() + key.slice(1)]; let k; document.querySelector("#tm-tip")?.remove();
      if (on("close")) this.shut();
      else if (on("add")) addMenu(on("add"), on("add").dataset.date);
      else if ((k = value("shut")) !== undefined) { v.shut.has(k) ? v.shut.delete(k) : v.shut.add(k); this.layout(); this.paint(); }
      else if ((k = value("fold")) !== undefined) { v.closed.has(k) ? v.closed.delete(k) : v.closed.add(k); this.layout(); this.paint(); }
      else if ((k = value("ev")) !== undefined) { const p = this.point(k); if (!p) return; const inPanel = event.target.closest(".tm-pnl"); if (inPanel) { v.ev = v.ev === k ? "" : k; this.panel(); this.paint(); } else this.show({ sel: p.key.endsWith("|goal") ? p.n.c.id : p.n.id, ev: k }); }
      else if ((k = value("pick")) !== undefined) this.show({ sel: k });
      else if ((k = value("day")) !== undefined) this.show({ day: today + Number(k) });
      else if ((k = value("scale")) !== undefined) { v.untouched = false; if (k === "all") this.fit(); else { this.scale(Number(k), this.restAt(), 0); v.mode = k; } this.paint(); }
      else if ((k = value("to")) !== undefined) { v.untouched = false; this.ox = Number(k) - (this.G.pw - 150 * F) / v.ppd; v.mode = ""; this.paint(); }
      else if (on("home")) { v.untouched = false; this.ox = -this.restAt() / v.ppd; if (v.mode === "all") v.mode = ""; this.paint(); this.st.focus({ preventScroll: true }); }
      else if (on("alerts")) { v.alerts = !v.alerts; on("alerts").setAttribute("aria-pressed", String(v.alerts)); this.paint(); }
    }
  }
  function tip(el, points) {
    const rows = points ? points.map(p => `<span>${e(p.k === "due" ? t("tl.due") : [p.time, p.title].filter(Boolean).join(" "))}</span><small>${e([full(p.d), away(p.d), p.refs?.length && t("tl.docs", { n: p.refs.length })].filter(Boolean).join(" · "))}</small>`).join("") : el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 4 ? `<span>${e(el.textContent)}</span>` : ""; if (!rows) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="tm-tip" class="v2" role="presentation">${rows}</div>`); const box = el.getBoundingClientRect(), p = document.querySelector("#tm-tip"); p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, box.left)) + "px"; p.style.top = (box.bottom + p.offsetHeight + 8 > innerHeight ? box.top - p.offsetHeight - 6 : box.bottom + 6) + "px";
  }
  /* 新增日期：先選哪一種；屬於哪個案件、哪件任務在表單裡選（delivery.js 的 addDateForm）。點著一件任務時直接加到它上面 */
  function addItems(date = "") {
    const all = [...document.querySelectorAll("chron-view")].find(item => item.getClientRects().length), n = all?.view.sel && !date && all.find(all.view.sel), task = n?.task && n.c.active ? n : null, cases = (all?.cases || []).filter(c => c.active); if (!cases.length) return [];
    const at = name => `data-delivery-action="${name}" data-project="${e(task.c.id)}" data-work="${e(task.task.id)}"`, any = kind => `data-delivery-action="add-date" data-kind="${kind}" data-date="${date}"`, open = cases.some(c => below(c).some(k => k.s !== "done")), hint = task ? e(task.name) : "";
    return [{ label: t("tl.event"), hint, attrs: task ? at("appointment") : any("appointment") }, (task || open) && { label: t("tl.keyDate"), hint, attrs: task ? at("milestone") : any("milestone") }, (task ? task.s !== "done" : open) && { label: t("tl.due"), hint, attrs: task ? at("edit") : any("due") }].filter(Boolean);
  }
  function addMenu(trigger, date) { const items = addItems(date); if (items.length) model().openMenu(trigger, t("tl.add"), items); else showToast(t("tl.noActive")); }

  // ==================== 任務頁的「時間」：這件任務一條，底下每一件（含再下一層）各一條；往來與清單是這些線上的事件
  const hasDates = (project, task) => { const c = caseNode(project, model().mapStatusReader()), n = c.by.get(task.id); return Boolean(n && [n, ...below(n)].some(item => item.points.length)); };
  class TimeStrip extends HTMLElement {
    connectedCallback() {
      this.draw(); this.width = new ResizeObserver(() => { if (this.clientWidth !== this.seen) this.draw(); }); this.width.observe(this);
      this.away = new AbortController(); this.addEventListener("click", event => this.press(event), { signal: this.away.signal });
      this.addEventListener("mouseover", event => { document.querySelector("#tm-tip")?.remove(); const el = event.target.closest("[data-tm-ev], .kn > button, .tx-l"); if (!el || compact.matches || el.closest(".dlx")) return; const p = el.dataset.tmEv && this.points?.find(item => item.key === el.dataset.tmEv); tip(el, p ? this.clusters.get(p.key) || [p] : null); }, { signal: this.away.signal });
      this.addEventListener("mouseleave", () => document.querySelector("#tm-tip")?.remove(), { signal: this.away.signal });
    }
    disconnectedCallback() { this.width?.disconnect(); this.away?.abort(); document.querySelector("#tm-tip")?.remove(); }
    get view() { const key = "strip/" + this.dataset.project + "/" + this.dataset.work; if (!views.has(key)) views.set(key, { ev: "", all: false }); return views.get(key); }
    draw() {
      const project = getProject(this.dataset.project), data = project && workspaceData[project.id], task = data?.tasks.find(item => item.id === this.dataset.work); this.seen = this.clientWidth; if (!task) { this.innerHTML = ""; return; }
      today = dayOf(localISODate()); readType(); this.style.setProperty("--tf", F);
      const c = caseNode(project, model().mapStatusReader()), n = c.by.get(task.id) || taskNode(c, task, 0, null, model().mapStatusReader()); if (!c.by.has(task.id)) settle(n); if (!this.seen) return;
      this.innerHTML = this.html(n, this.seen, c);
    }
    html(n, W, c) {
      const kids = below(n), deep = k => (k.depth - n.depth - 1) * 14 * F, all = [n, ...kids].flatMap(k => k.points), G = c.days, inCase = true, v = this.view; this.points = all; this.clusters = new Map();
      if (!all.length) return `<div class="ts-none"><span>${t("tl.none")}</span>${c.active && n.s !== "done" ? `<span class="adds"><button type="button" class="ad" data-edit-task-schedule="${e(n.task.id)}">${ic("plus")}${t("tl.setDue")}</button>${entry("milestone", t("tl.addKeyDate"), n)}</span>` : ""}</div>`;
      const phone = W < 520 * F, goalDay = G === undefined ? "" : phone ? onAxis(G) : full(G), goal = t(c.delivered ? "state.delivered" : "tl.goal"), froms = [n, ...kids].map(k => k.from).filter(d => d !== undefined), a = Math.min(-2, ...froms, ...all.map(p => p.d), G ?? 0), b = Math.max(2, G ?? 0, ...all.map(p => p.d)), R = G === undefined ? 24 : wide(`${goal} ${goalDay}`, 12, 500) + 26, L = 14;
      const wordsOf = k => ["queue", "doing", "done"].includes(k.s) ? "" : k.said, names = kids.length ? Math.min(W * .42, Math.max(...kids.map(k => wide(k.name, 12.5, 500) + wide(wordsOf(k), 12, 500) + 34 + deep(k)))) : 0;
      let ppd = (W - L - R) / (b - a), x0 = L - a * ppd; if (x0 < names + L) { x0 = names + L; ppd = Math.min(ppd, (W - R - x0) / Math.max(1, b)); } const X = d => x0 + d * ppd, xg = G === undefined ? W : X(G);
      const y = 42 * F, kh = (phone ? 34 : 28) * F, rank = k => { const i = order.indexOf(k.s); return k.s === "done" ? 99 : i < 0 ? 9 : i; }, next = k => k.due ?? k.points.find(p => p.d >= 0)?.d ?? 1e9, first = kids.length > 6 && !v.all ? new Set([...kids].sort((p, q) => rank(p) - rank(q) || next(p) - next(q)).slice(0, 6)) : null, shown = first ? kids.filter(k => first.has(k)) : kids, y1 = y + 34 * F, H = shown.length ? y1 + shown.length * kh + (kids.length > 6 ? 24 : 6) * F : y + 26 * F, S = strand(n, y, X), lines = [], html = [];
      const ramp = G === undefined || c.paused ? "" : "s" + n.id.replace(/[^\w-]/g, ""); lines.push(owned([...S.out, ...(G !== undefined && G >= 0 && S.tail < xg ? [[`M${N(S.tail)} ${N(y)}H${N(xg - 8)}`, S.cls, "join"]] : []), ...(G !== undefined && S.tail > xg + 1 && n.s !== "done" && !c.delivered ? [[`M${N(Math.max(xg, X(0)))} ${N(y)}H${N(S.tail)}`, "over"]] : [])], n, ramp)); if (G !== undefined) lines.push(diamond(xg, y, c.delivered ? "d" : c.late ? "u" : ""));
      const cs = cluster(n.points, X, 13), items = cs.map(k => { const p = k.ps.find(item => item.k === "is") || k.ps.at(-1); return { x: k.x, key: k.ps[0].key, txt: p.k === "due" ? `${t("tl.dueShort")} ${p.txt}` : p.txt, pr: p.k === "due" || p.k === "fin" ? 0 : p.k === "back" ? 1 : p.d >= 0 ? 2 : p.k === "is" ? 3 : 4, cls: p.red || p.k === "is" && !p.solved ? "red" : p.k === "back" ? "back" : p.d >= 0 && !p.ok ? "plan" : "" }; });
      // 主線下面先放字，放不下的放上面；逾期的天數直接寫在紅線上
      const bound = [2, G === undefined || xg < X(0) ? W - 2 : xg - 16], sides = (list, busy) => { const T = X(0), left = place(list.filter(i => i.x <= T + .5), [bound[0], Math.min(T - 5, bound[1])], busy, 10, 60), over = place(list.filter(i => !left.some(p => p.key === i.key) && i.x > T - 4), [Math.max(T + 6, bound[0]), bound[1]], busy, 10, 60); return [...left, ...over]; }, under = sides(items, []), rest = items.filter(i => !under.some(p => p.key === i.key)), late = n.s === "late" && n.lateFrom < 0 ? { x: (X(n.lateFrom) + X(0)) / 2, wd: wide(i18n.overdue(n.lateFrom), 14, 500) + 6 } : null; if (late) late.x = Math.max(late.wd / 2 + 6, late.x);
      const above = sides(rest, late ? [[late.x - late.wd / 2, late.x + late.wd / 2]] : []), text = (p, top) => `<button type="button" tabindex="-1" class="tx-l hl ${p.cls}${v.ev === p.key ? " on" : ""}" data-tm-ev="${e(p.key)}" style="left:${N(p.l)}px;top:${N(top)}px;width:${N(p.wd)}px">${e(p.txt)}</button>`;
      for (const k of cs) if (k.ps.length > 1) this.clusters.set(k.ps[0].key, k.ps);
      html.push(...cs.map(k => markOf(k, y, k.ps.some(p => p.key === v.ev))), ...under.map(p => text(p, y + 10 * F)), ...above.map(p => text(p, y - 28 * F))); if (late) html.push(`<span class="gapn k-late" style="left:${N(late.x - late.wd / 2 - 6)}px;width:${N(late.wd + 12)}px;top:${N(y - 27 * F)}px">${tx("date.overdueBig", { n: -n.lateFrom })}</span>`);
      if (n.s !== "done") html.push(nowMark(n, X(0), y, "", { tick: false, quiet: true })); if (G !== undefined) html.push(`<span class="gl" style="left:${N(xg + 13)}px;top:${N(y - 8 * F)}px"><b>${goal} ${e(goalDay)}</b></span>`);
      shown.forEach((k, i) => {
        const ky = y1 + i * kh + kh - 8 * F, s = strand(k, ky, X), pc = cluster(k.points, X, 11), worst = k.s !== "late" && k.kids.length ? worstBelow(k) : null, joins = G !== undefined && G >= 0; if (worst) s.out.push([`M${N(X(worst.lateFrom))} ${N(ky)}H${N(X(0))}`, "u"], [`M${N(X(worst.lateFrom))} ${N(ky - 7)}V${N(ky + 7)}`, "gate u"]);
        const over = wide(k.name, 12.5, 500) + (wordsOf(k) ? wide(wordsOf(k), 12, 500) + 8 : 0), left = X(0) - 15 - deep(k); lines.push(owned([...clear(s.out, ky, left - over, left), ...(joins && s.tail < xg - 30 ? [[`M${N(s.tail)} ${N(ky)}H${N(xg - 30)}C${N(xg - 10)} ${N(ky)} ${N(xg)} ${N(ky)} ${N(xg)} ${N(y + 9)}`, s.cls, "join"]] : [])], k, ramp));
        for (const m of pc) if (m.ps.length > 1) this.clusters.set(m.ps[0].key, m.ps);
        html.push(...pc.map(m => markOf(m, ky, m.ps.some(p => p.key === v.ev))), `<span class="kn ${look(k.s)}" style="right:${N(W - X(0) + 15 + deep(k))}px;max-width:${N(Math.max(60, X(0) - 18 - deep(k)))}px;top:${N(ky - 20 * F)}px"><button type="button" data-delivery-action="open" data-project="${e(c.id)}" data-work="${e(k.task.id)}">${e(k.name)}</button>${stateWords(k)}</span>`);
        if (k.s !== "done") html.push(nowMark(k, X(0), ky, "sub1", { quiet: true })); const ahead = k.points.find(p => p.k === "due" && p.d > 0); if (ahead && k.s !== "done" && X(ahead.d) < xg - 34 - wide(ahead.txt)) html.push(`<span class="tx-l" style="left:${N(X(ahead.d) + 6)}px;top:${N(ky - 19 * F)}px;width:${room(ahead.txt)}px">${e(ahead.txt)}</span>`);
      });
      if (kids.length > 6) html.push(`<button type="button" class="tx-l plan" data-tm-all aria-expanded="${!first}" style="right:${N(W - X(0) + 15)}px;top:${N(H - 20 * F)}px">${first ? t("tl.others", { n: kids.length - 6 }) : t("do.fold")}</button>`);
      const half = wide(todayWord(), 12) + wide(String(dateOf(0).getUTCDate()), 20, 300) + 12, ax = []; let end = -99; for (const [d, s, cls] of ticks(a, b, ppd)) { const lead = !ax.length, month = cls === "mon", word = lead && d <= 0 ? full(d) : lead && !month ? onAxis(d) : month ? words(d, { month: "short" }) : s, hw = wide(word, 12) / 2, x = X(d); if (!word || cls === "tight" || x > X(0) - half - hw && x < X(0) + 20 * F + hw || x - hw < end + 8 || x + hw > W || x - hw < -2 && !lead) continue; end = x + hw; ax.push(`<span${lead || month ? ' class="mon"' : ""} style="left:${N(Math.max(x, hw))}px">${e(word)}</span>`); }
      const open = v.ev && all.find(p => p.key === v.ev), group = open && [...this.clusters.values()].find(ps => ps.includes(open));
      return `<div class="ts"><div class="tx-a">${ax.join("")}<span class="t0" style="left:${N(X(0))}px"><em>${todayWord()}</em><b>${dateOf(0).getUTCDate()}</b></span></div><div class="tx-b" style="height:${N(H)}px"><div class="txp" style="left:${N(Math.max(0, X(0) - 220))}px;width:${N(Math.min(220, X(0)))}px"></div><div class="txn" style="left:${N(X(0) - .5)}px"></div><svg class="tx-lines" width="${W}" height="${N(H)}" aria-hidden="true">${ramp ? `<defs>${flowLines.ramp(ramp, [xg - 72, 0, xg - 7, 0], .9)}</defs>` : ""}${lines.join("")}</svg>${html.join("")}</div>${open ? `<div class="ts-open"><ul class="dlx">${(group || [open]).map(p => pointRow(p, p === open, { who: p.n !== n, inCase })).join("")}</ul><button type="button" class="v-ib" data-tm-close aria-label="${t("common.close")}">${ic("close")}</button></div>` : ""}</div>`;
    }
    press(event) {
      const v = this.view, ev = event.target.closest("[data-tm-ev]"), key = ev?.dataset.tmEv; document.querySelector("#tm-tip")?.remove(); let back;
      if (ev) { const was = v.ev; v.ev = was === key ? "" : key; back = `[data-tm-ev="${CSS.escape(key)}"]`; } else if (event.target.closest("[data-tm-all]")) { v.all = !v.all; back = "[data-tm-all]"; } else if (event.target.closest("[data-tm-close]")) { back = `[data-tm-ev="${CSS.escape(v.ev)}"]`; v.ev = ""; } else return;
      this.draw(); this.querySelector(back)?.focus({ preventScroll: true });
    }
  }
  customElements.define("chron-view", ChronView); customElements.define("time-strip", TimeStrip);
  const addKey = () => `<button type="button" class="v-btn" data-chron-add aria-haspopup="menu" aria-expanded="false">${ic("plus", "sm")}${t("tl.add")}</button>`;
  const strip = (project, task) => `<time-strip class="v2" data-project="${e(project.id)}" data-work="${e(task.id)}"></time-strip>`;

  // 一換語言、字型晚到、文字大小變了，或過了半夜：正在看的那幾個重來一次
  const live = run => { for (const el of document.querySelectorAll("chron-view, time-strip")) if (el.getClientRects().length) run(el); };
  const again = () => { formats.clear(); widths.clear(); live(el => el.build ? el.build() : el.draw()); };
  document.fonts?.ready.then(() => { family = ""; again(); }); addEventListener("languagechange-app", again); addEventListener("appsettings", () => { const was = F; readType(); if (F !== was) live(el => el.draw()); });
  const midnight = () => { if (dayOf(localISODate()) !== today) live(el => { if (el.build) el.build(); else el.draw(); }); }; setInterval(midnight, 30000); document.addEventListener("visibilitychange", midnight);

  /* 開場：整張圖同一個速度往右流；線到了記號才亮，交付最後 */
  for (const name of ["timeline", "case-timeline"]) flowLines.plan(name, root => {
    if (!root?.matches?.("chron-view")) root = [...(root || document).querySelectorAll("chron-view")].find(el => el.getClientRects().length); if (!root?.any || Boolean(root.one) !== (name === "case-timeline")) return null; const plot = root.cv.querySelector(".mv"), view = root.st.getBoundingClientRect(), high = root.G.m ? innerHeight : view.bottom, on = el => { const box = el.getBoundingClientRect(); return box.bottom > (root.G.m ? 0 : view.top) && box.top < high; };
    const paths = [...plot.querySelectorAll(".flow-base [data-seg]")].filter(on).map(el => ({ el, len: el.getTotalLength(), x: el.getPointAtLength(0).x })), from = Math.max(0, Math.min(...paths.map(item => item.x))), arrive = new Map();
    const lines = paths.map(({ el, len, x }) => { const at = x - from, key = el.dataset.delivery; if (el.dataset.part === "join") arrive.set(key, Math.max(arrive.get(key) || 0, at + len)); return { el, len, at }; });
    const today = Math.max(0, root.X(0) - from), spots = [...plot.querySelectorAll(".tev, .tnow, .tx-l, .ln, .tstop")].filter(on).map(el => ({ el, at: el.matches(".ln") ? today : Math.max(0, parseFloat(el.style.left) - from) || 0 }));
    for (const el of plot.querySelectorAll(".flow-base .gate, .flow-marks > :not([data-goal])")) if (on(el)) spots.push({ el, at: Math.max(0, el.getBBox().x - from) }); // the short strokes of the due dates, the points of a folded case
    const ends = [...plot.querySelectorAll("[data-goal]")].filter(on).map(el => ({ el, icon: el.firstElementChild, at: arrive.get(el.dataset.goal) || 0 })), tags = [...plot.querySelectorAll(".gd")].filter(on).map(el => ({ el, at: arrive.get(el.dataset.tmPick) || Math.max(0, ...arrive.values()) }));
    return { lines, spots, ends: [...ends, ...tags] };
  });

  // ---------- 給 app.js、delivery.js 用的
  function render(projects, scope = "all", focus = null) {
    if (focus) return strip(projects[0], focus);
    const one = scope !== "all", key = scope + "/" + (one ? "" : uiState.focusProjectId || ""), old = document.querySelector(`chron-view[data-chron="${CSS.escape(key)}"]`), here = old?.getClientRects().length > 0;
    const view = views.get(key) || { ppd: 0, left: 0, mode: "", alerts: false, shut: null, closed: new Set(), heights: new Map(), sel: "", ev: "", day: null, log: false }; views.set(key, view);
    // Drawn again where one is: all stays. Come in from elsewhere: no panel is open, and the rows are as high as they need to be.
    if (!here) { Object.assign(view, { sel: "", ev: "", day: null, log: false }); view.heights = new Map(); } else view.scroll = old.st?.scrollTop;
    return `<chron-view class="chron v2" data-chron="${e(key)}" data-scope="${one ? "case" : "all"}" data-project="${one ? e(projects[0].id) : ""}"></chron-view>`;
  }
  // Keep what was open as a return destination.
  function origin(button) {
    const root = button.closest("chron-view"); if (!root) return null;
    const { sel, ev, day, log } = root.view; return { scope: root.dataset.chron, sel, ev, day, log, scroll: root.st?.scrollTop || 0 };
  }
  function restore(source, workId) {
    const root = document.querySelector(`chron-view[data-chron="${CSS.escape(source.scope)}"]`); if (!root?.any) return;
    if (source.sel !== undefined && (!source.sel || root.find(source.sel))) root.show({ sel: source.sel, ev: source.ev || "", day: source.day ?? null, log: Boolean(source.log) });
    if (root.st && !compact.matches) root.st.scrollTop = source.scroll || 0; root.paint();
    (root.querySelector(`.tm-pnl [data-delivery-action="open"][data-work="${CSS.escape(workId || "")}"]`) || root.querySelector(`.tm-cv .nmx[data-tm-pick$="/${CSS.escape(workId || "")}"]`))?.focus({ preventScroll: true });
  }
  function focusDelivery(projectId, date) {
    const root = projectRoomContent.querySelector("chron-view"); if (!root?.any) return; const c = root.cases[0], day = dayOf(date), points = casePoints(c).filter(p => p.k === "dlv"), p = points.findLast(item => day !== null && item.d === day - today) || points.at(-1); if (!p) return;
    root.show({ sel: c.id, ev: p.key }); const x = root.X(p.d); if (!compact.matches && (x < 40 || x > root.G.pw - 40)) { root.ox = p.d - (root.G.pw - 150) / root.view.ppd; root.view.mode = ""; root.paint(); }
    root.querySelector(".dlx li.on .tt")?.focus({ preventScroll: true });
  }
  const openLog = () => { const root = [...document.querySelectorAll("chron-view")].find(el => el.getClientRects().length); if (root) root.view.log ? root.shut() : root.show({ log: true }, '[data-chron-log]'); };
  document.addEventListener("click", event => { const add = event.target.closest("[data-chron-add]"); if (add) addMenu(add); else if (event.target.closest("[data-chron-log]")) openLog(); });
  return { render, strip, detail, addKey, addItems, hasDates, origin, restore, focusDelivery };
})();
