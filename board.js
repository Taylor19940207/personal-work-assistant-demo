/* 任務板「匝道」（規格 design/v3/spec-board.md，樣子在 board.css）。
   一束線：一股＝一件任務，由左往右走過四個狀態，停在哪個狀態就在那一欄彎下來。逾期的紅線接到自己的卡。
   這裡只有：怎麼畫、怎麼拿起來。移到某一欄會開哪張表單、為什麼不行，是 delivery.js 的 movePlan（deps.plan）；拖曳、手機長按、「⋯ 移到」都走 move()，存檔前不寫資料。
   版面不自己動：順序、欄寬、最要緊的一件、兩排怎麼分，都在進頁面時決定（visit），之後新來的卡放在那一欄同一級的最前面（逾期的之後、其他列之前），就是表單開著時虛線框的位置。 */
function createTaskBoard(deps) {
  const e = escapeHTML, lanes = boardColumns.map(column => column.id), flowing = ["review", "doing", "queue"]; // 線由上到下：已完成、待核對、進行中、未開始
  const compact = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)"); // the same condition as mobile.css
  const room = document.querySelector("#project-room-content"), HOLD = 380;
  const opened = new Map(); // which cards list their sub-tasks, by the person's own choice; kept while the page is open
  let visit = null, drag = null, put = null, press = null, swallow = false, was = null; // was: where the cards stood before the page is drawn anew
  const motion = () => window.interfaceMotion;

  // ---- 每件任務在板上要說的事。kind：和全站同一個來源（mapStatusReader），沒有要注意的就是它的狀態。
  const order = ["late", "issue", "today", "check", "confirm", "review", "supply", "waiting"];
  function describe(project, data, task, reader) {
    const mark = task.status === "done" ? null : deps.taskMark(reader, project, task), due = deps.dueInfo(task), kids = deps.liveKids(data, task.id), kind = mark?.kind || task.status;
    const lists = deps.requests(task).filter(request => request.items?.length), checking = deps.requests(task).find(request => request.state === "checking" && request.rounds.length);
    return { task, id: task.id, lane: task.status, kind, mark, look: stateLook(kind), late: kind === "late", days: due.days ?? 0, dueAt: due.dueAt, kids, day: normalizeDateValue(task.due),
      list: lists.length ? [lists.reduce((sum, request) => sum + deps.listDone(data, request), 0), lists.reduce((sum, request) => sum + request.items.length, 0)] : null,
      from: kind === "check" && checking ? checking.rounds.at(-1).person || checking.person : "" };
  }
  const attention = item => order.includes(item.kind);
  const thin = item => !attention(item) && !item.kids.length && !item.list;
  const rank = item => order.includes(item.kind) ? order.indexOf(item.kind) : 99;

  // Where something new stands in a column: after what is more pressing, before the rest of its own kind; late ones among themselves by how late.
  function headOf(others, item) {
    const at = other => visit.slots.get(other.id).at, list = [...others].sort((a, b) => at(a) - at(b)), next = list.findIndex(other => rank(other) > rank(item) || rank(other) === rank(item) && !(item.late && other.dueAt <= item.dueAt));
    if (!list.length) return 0; if (next < 0) return at(list.at(-1)) + 1;
    return next ? (at(list[next - 1]) + at(list[next])) / 2 : at(list[0]) - 1;
  }
  // ---- 進頁面時決定一次的事
  function model(project, data) {
    const reader = deps.mapStatusReader(), items = boardTasks(data).map(task => describe(project, data, task, reader));
    if (visit?.id !== project.id) {
      const sorted = [...items].sort((a, b) => rank(a) - rank(b) || a.dueAt - b.dueAt || 0);
      visit = { id: project.id, slots: new Map(sorted.map((item, at) => [item.id, { lane: item.lane, at }])), home: new Map(sorted.map((item, at) => [item.id, { lane: item.lane, at }])), next: sorted.length, spot: null, fresh: new Set(), all: new Set(), few: items.length < 7,
        lead: items.filter(item => item.late && item.lane !== "done").sort((a, b) => a.dueAt - b.dueAt)[0]?.id || "", seen: new Set(), widths: null, left: null };
    }
    const moved = [];
    for (const item of items) {
      const slot = visit.slots.get(item.id);
      if (!slot) { visit.slots.set(item.id, { lane: item.lane, at: visit.next++ }); visit.home.set(item.id, visit.slots.get(item.id)); visit.fresh.add(item.id); }
      else if (slot.lane !== item.lane) moved.push(item);
    }
    // Back where it was, or where its place was shown, or else at the head of its own kind.
    for (const item of moved) { const home = visit.home.get(item.id), spot = visit.spot; visit.slots.set(item.id, home.lane === item.lane ? home : spot?.id === item.id && spot.lane === item.lane ? spot : { lane: item.lane, at: headOf(items.filter(other => other !== item && other.lane === item.lane && !moved.includes(other)), item) }); }
    items.sort((a, b) => visit.slots.get(a.id).at - visit.slots.get(b.id).at);
    return { project, data, reader, items, lane: Object.fromEntries(lanes.map(lane => [lane, items.filter(item => item.lane === lane)])), lead: visit.lead };
  }
  const listed = item => item.kids.length > 0 && (opened.get(item.id) ?? visit.few);
  const tall = items => items.reduce((sum, item) => sum + (thin(item) ? 40 : item.kids.length ? 96 : 70), 0);
  // 欄寬：依件數分；空欄窄；全板最多一欄兩排。有過卡的欄，變空也不縮。
  function plan(view, width) {
    const has = Object.fromEntries(lanes.map(lane => [lane, view.lane[lane].length > 0 || visit.seen.has(lane)])); lanes.forEach(lane => has[lane] && visit.seen.add(lane));
    const two = width >= 1060 && lanes.slice(0, 3).filter(lane => view.lane[lane].length >= 12).sort((a, b) => tall(view.lane[b]) - tall(view.lane[a]))[0] || "";
    const empty = width < 900 ? 118 : 138, full = lanes.filter(lane => has[lane]), rest = width - empty * (4 - full.length), share = lane => lane === two ? 1.85 : 1, unit = full.reduce((sum, lane) => sum + share(lane), 0), cap = full.length < 3 ? 342 : Infinity, widths = {};
    let left = width; for (const lane of lanes) { widths[lane] = has[lane] ? Math.min(cap, rest / unit * share(lane)) : empty; left -= widths[lane]; }
    if (left > 0) widths.done += left;
    return { widths, two };
  }
  function measure(view) {
    if (compact.matches) return visit.widths = null;
    const area = room.querySelector(".bd"), width = area.clientWidth - 72, now = visit.widths;
    if (now?.width === width && now.lang === i18n.lang && !lanes.some(lane => view.lane[lane].length && now.widths[lane] < 200 && !visit.seen.has(lane))) return now;
    return visit.widths = { ...plan(view, width), width, lang: i18n.lang };
  }

  // 卡窄，日期只寫月日（差不多一年以外才寫年）；全日期在滑過的說明裡。今天到期的只寫時間，「今天」已經說了。
  const dayOn = (value, time = "", today = false) => [today ? "" : Math.abs(getDueMeta(value).days) > 300 ? calendarDate(value) : i18n.monthDay(value), String(time || "").slice(0, 5)].filter(Boolean).join(" ");
  // ---- 卡與列
  const bend = (x1, y1, x2, y2) => Math.abs(y1 - y2) < .75 ? `H${x2.toFixed(1)}` : `C${(x1 + (x2 - x1) * .6).toFixed(1)} ${y1.toFixed(1)} ${(x1 + (x2 - x1) * .4).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  const lateBelow = (view, task) => deps.liveBelow(view.data, task.id).some(child => deps.dueInfo(child).overdue);
  // 收起的子任務：一小束，一股一件
  function strands(view, item) {
    const n = item.kids.length, step = n > 1 ? Math.min(4.5, 14 / (n - 1)) : 0, parts = [];
    item.kids.forEach((child, i) => {
      const kind = childKind(view, child), y = 9 + (i - (n - 1) / 2) * step, at = 18 + (n > 6 ? i % 3 * 4 : 0), red = kind === "late" || lateBelow(view, child), into = child.status === "done" ? "d" : red ? "u" : kind === "waiting" ? "w" : "", out = child.status === "done" ? "d" : kind === "waiting" ? "w" : "f";
      parts.push([red ? 2 : 0, `<path class="thin ${into}" d="M1 9${bend(1, 9, 14, y)}H${at}"/><path class="thin ${out}" d="M${at} ${y}H28${bend(28, y, 45, 9)}"/>`], [3, kind === "queue" ? "" : `<circle class="dt ${stateLook(kind)}${kind === "waiting" ? " o" : ""}" cx="${at}" cy="${y}" r="${kind === "late" ? 2.4 : 2}"/>`]);
    });
    return `<svg class="flow${n > 6 ? " lots" : ""}" viewBox="0 0 46 18" aria-hidden="true">${parts.sort((a, b) => a[0] - b[0]).map(part => part[1]).join("")}</svg>`;
  }
  const childKind = (view, child) => child.status !== "done" && deps.taskMark(view.reader, view.project, child, true)?.worst || child.status;
  // 展開的子任務：共用的任務列（taskRow），卡裡沒有開合與「⋯」的位置
  function childRow(view, child) {
    const { data, project, reader } = view, below = deps.liveKids(data, child.id), done = child.status === "done", mark = done ? null : deps.taskMark(reader, project, child, below.length > 0), kind = mark?.kind || child.status, id = e(child.id), day = normalizeDateValue(child.due);
    return taskRow({ kind, name: child.title, open: `data-delivery-action="open" data-work="${id}"`, tip: [child.title, statusWord(child.status), deps.workMeta(child, data)].filter(Boolean).join("\n"),
      dot: deps.isLight(data, child) ? `<label class="d-tree-check-hit pt"><input type="checkbox" class="d-tree-check" data-delivery-check="${id}" data-work="${e(child.parentId)}" aria-label="${tx("row.finish", { name: child.title })}"${done ? " checked" : ""}${deps.frozenCase(data) ? " disabled" : ""}></label>` : stateDot(kind, { label: statusWord(child.status) }),
      words: mark ? deps.markWords(mark) : "", facts: below.length ? e(t("board.below", { done: below.filter(item => item.status === "done").length, total: below.length })) : "", date: mark || done || !day ? "" : dayOn(day, child.dueTime) });
  }
  function facts(view, item) {
    const { data } = view, { task } = item, done = item.lane === "done", handIn = normalizeDateValue(deps.assignmentOf(task)?.due), open = deps.assignmentOf(task) && !deps.closedRequest(deps.assignmentOf(task));
    return [item.day && !done && dayOn(item.day, task.dueTime, item.kind === "today"), item.from && t("board.from", { name: item.from }), open && handIn && handIn !== item.day && t("row.handIn", { day: dayOn(handIn) }), deps.workAppointmentLabel(deps.workAppointment(data, task)),
      task.required === false && t("row.optional"), item.list && t("board.list", { done: item.list[0], total: item.list[1] })].filter(Boolean);
  }
  function card(view, item, ghost = false) {
    const { data, reader, project } = view, { task } = item, small = thin(item), lead = item.id === view.lead && item.late && item.lane !== "done", more = item.mark?.others || [], told = facts(view, item), said = item.mark && !(item.lane === "review" && ["check", "confirm"].includes(item.kind)); // 欄名說過的不再說
    const full = [task.title, deps.workMeta(task, data), deps.workCurrent(task)].filter(Boolean).join("\n"), sign = stateDot(item.kind, { label: said ? "" : item.mark?.text || statusWord(item.lane) }), changed = item.lane === "done" && deps.summary(data, task).changed;
    const name = ghost ? `<span class="t">${e(task.title)}</span>` : `<button type="button" class="t" data-delivery-action="open" data-work="${e(task.id)}" title="${e(full)}">${e(task.title)}</button>`;
    const menu = ghost || data.lifecycle === "archived" ? "" : `<button type="button" class="ib" data-delivery-action="row-menu" data-work="${e(task.id)}" data-project="${e(project.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${tx("row.more", { name: task.title })}">${deps.moreIcon}</button>`;
    const attrs = `class="kd ${item.look}${small && !changed ? " thin" : ""}${lead ? " lead" : ""}${ghost ? " put" : " d-board-card"}"${ghost ? "" : ` data-task-id="${e(task.id)}" data-record-target="${e(task.id)}"`}`;
    if (small && !changed) { const day = item.day && item.lane !== "done" ? dayOn(item.day, task.dueTime) : "", rest = told.filter(text => text !== day); return `<article ${attrs}>${sign}<div class="bx">${name}${rest.length ? `<div class="l">${rest.map(text => `<small>${e(text)}</small>`).join("")}</div>` : ""}</div><span class="du">${e(day)}</span>${menu}</article>`; }
    const first = item.mark && (item.late ? stateWord("late", item.days < 0 ? t("date.overdueBig", { n: -item.days }) : e(item.mark.text), { name: "d-mark" }) : stateWord(item.kind, e(item.mark.text), { name: "d-mark", title: item.mark.text }));
    const line = (said ? first : "") + (changed ? stateWord("supply", t("row.changed"), { mark: true }) : "") + more.map(other => stateWord(other.kind, e(other.text), { mark: true, title: other.text })).join("") + told.map(text => `<small>${e(text)}</small>`).join("");
    const open = listed(item), under = reader.total(project, deps.liveBelow(data, task.id)).map(mark => mark.text).join(t("list.comma")), sum = t("board.subs", { done: item.kids.filter(child => child.status === "done").length, total: item.kids.length });
    const kids = item.kids.length && !ghost ? `<button type="button" class="ks" data-board-kids="${e(task.id)}" aria-expanded="${open}"${under && !open ? ` title="${e(under)}" aria-label="${e(sum + t("list.comma") + under)}"` : ""}>${open ? "" : strands(view, item)}<span>${e(sum)}</span>${ic("down")}</button>${open ? `<div class="kl">${item.kids.map(child => childRow(view, child)).join("")}</div>` : ""}` : "";
    return `<article ${attrs}>${sign}<div class="bx">${name}${line ? `<div class="l">${line}</div>` : ""}${kids}</div>${menu}</article>`;
  }

  // ---- 整頁
  const gap = n => n < 2 ? 9 : Math.max(2.1, Math.min(9, 76 / (n - 1)));
  const deadline = data => { const day = normalizeDateValue(data.deadlineDate), due = getDueMeta(data.deadlineDate, data.deadlineTime); return { words: day ? calendarDate(day) : "", late: data.lifecycle === "active" && due.state === "overdue" }; };
  function laneHTML(view, lane, step) {
    const items = view.lane[lane], small = compact.matches, two = !small && visit.widths?.two === lane, most = lane === "done" ? 12 : 14, limit = two ? most * 2 : most, first = small ? items.length > 8 ? 6 : Infinity : items.length > limit + 2 ? limit : Infinity;
    const shown = visit.all.has(lane) ? items : items.filter((item, index) => index < first || visit.fresh.has(item.id)), ghost = put?.lane === lane ? view.items.find(item => item.id === put.id) : null, cards = shown.map(item => [visit.slots.get(item.id).at, card(view, item), item.id]);
    if (ghost) cards.splice(cards.findIndex(([at]) => at > visit.spot.at) + 1 ? cards.findIndex(([at]) => at > visit.spot.at) : cards.length, 0, [visit.spot.at, card(view, ghost, true), ""]);
    let body = cards.map(([, html]) => html).join("");
    if (two) {
      if (!visit.left) { const heights = shown.map(item => thin(item) ? 34 : listed(item) ? 200 : item.kids.length ? 88 : 62), half = heights.reduce((sum, height) => sum + height + 8, 0) / 2; let sum = 0; const first = shown.filter((item, index) => { const before = sum; sum += heights[index] + 8; return before < half; }); visit.left = { ids: new Set(first.map(item => item.id)), last: Math.max(...first.map(item => visit.slots.get(item.id).at)) }; }
      const inLeft = ([at, , id]) => visit.left.ids.has(id) || at < visit.left.last; // decided once; what comes in stands on the side its place is on
      body = [true, false].map(side => `<div>${cards.filter(entry => inLeft(entry) === side).map(([, html]) => html).join("")}</div>`).join("");
    }
    const more = items.length - shown.length;
    return `<section class="lane${items.length ? "" : " nil"}${two ? " wide" : ""}" data-lane="${lane}" data-drop-status="${lane}" aria-label="${statusWord(lane)}"><header class="lh" title="${t(`status.${lane}Hint`)}" style="--rw:${small || lane === "done" || !items.length ? 12 : (items.length * step + 14).toFixed(1)}px"><h3><b>${items.length}</b><span>${statusWord(lane)}</span></h3></header><div class="stk">${body}${more ? `<button type="button" class="ad mr" data-board-all="${lane}">${ic("down")}${t("board.more", { n: more })}</button>` : ""}</div></section>`;
  }
  function inside(view) {
    const add = (name, main = false) => deps.frozenCase(view.data) ? "" : `<button type="button" class="d-action ${name}" data-delivery-action="create"${main ? ' data-primary="true"' : ""}>${ic("plus", "sm")}${t("do.addTask")}</button>`;
    if (!view.items.length) return `<svg class="flow rv" aria-hidden="true"></svg><div class="n0b"><div><h3>${t("board.none")}</h3><p>${t("board.strands")}</p>${add("", true)}</div></div>`;
    const step = gap(view.items.length);
    return `<svg class="flow rv" aria-hidden="true"></svg>${lanes.map(lane => laneHTML(view, lane, step)).join("")}${compact.matches ? `<div class="dend">${e(deadlineName(view.data))} ${e(deadline(view.data).words)}</div>${add("addm")}` : ""}`;
  }
  function html(project, data) {
    const gone = deps.children(data).filter(deps.isCancelled), again = room.querySelector(".bd")?.dataset.case === project.id && visit?.id === project.id;
    if (!again) visit = was = null; else if (motion()?.acted()) was ||= motion().captureCards(room);
    letGo(false, true);
    const folded = room.querySelector(".bd-gone")?.open && again;
    return `<div class="project-surface bd-page"><h2 class="visually-hidden">${t("tab.board")}</h2><div class="bd" data-case="${e(project.id)}"></div>${gone.length ? `<details class="d-cancelled-fold bd-gone"${folded ? " open" : ""}><summary>${ic("go")}${t("board.cancelled", { n: gone.length })}</summary><div>${gone.map(task => deps.workRow(project, task)).join("")}</div></details>` : ""}</div>`;
  }
  // 畫板：先放字與卡，排好版才量得到位置，再畫線。只換板自己這一塊。
  function drawn(moving = true) { // moving: the cards that stand elsewhere now go there. Not when the window changed size
    const before = moving && (was || motion()?.acted() && motion().captureCards(room)); was = null;
    const area = room.querySelector(".bd"), project = area && getProject(area.dataset.case), data = project && workspaceData[project.id];
    if (!data || uiState.surface !== "project" || uiState.projectId !== project.id) return;
    const keep = room.scrollTop, view = model(project, data), widths = view.items.length ? measure(view) : null;
    if (widths?.two !== visit.two) { visit.two = widths?.two; visit.left = null; }
    area.classList.remove("drag"); area.classList.toggle("is-none", !view.items.length);
    area.style.setProperty("--hy", `${compact.matches ? 0 : 14 + (view.items.length - 1) * gap(view.items.length)}px`);
    area.style.gridTemplateColumns = widths ? lanes.map(lane => widths.widths[lane].toFixed(1) + "px").join(" ") : "";
    area.innerHTML = inside(view); if (room.scrollTop !== keep) room.scrollTop = keep;
    if (put) card$(put.id)?.classList.add("gone");
    area.view = view; river(); if (before) motion().settleCards(room, before, river);
  }
  const card$ = id => room.querySelector(`.bd .kd[data-task-id="${CSS.escape(id)}"]`);
  const lane$ = lane => room.querySelector(`.bd .lane[data-lane="${lane}"]`);

  // ---- 一束線
  const textWidth = text => { const pen = textWidth.pen ||= document.createElement("canvas").getContext("2d"); pen.font = `${getComputedStyle(document.documentElement).fontSize === "16px" ? 12 : 13}px ${getComputedStyle(document.body).fontFamily}`; return pen.measureText(String(text).replace(/\d/g, "0")).width + 4; };
  function river() {
    const area = room.querySelector(".bd"), svg = area?.querySelector(".rv"), view = area?.view; if (!view || !area.getClientRects().length) return;
    const scale = appLayoutScale(), base0 = area.getBoundingClientRect(), box = el => { const rect = el.getBoundingClientRect(); return { x: (rect.left - base0.left) / scale, y: (rect.top - base0.top) / scale, w: rect.width / scale, h: rect.height / scale }; }, W = base0.width / scale, tall = base0.height / scale, small = compact.matches, end0 = deadline(view.data);
    svg.setAttribute("width", W); svg.setAttribute("height", tall);
    const words = (x, y, text) => text ? `<text x="${x}" y="${y}">${e(text)}</text>` : "", goal = (x, y, r) => `<path class="goal${end0.late ? " u" : ""}" d="M${x} ${y - r}l${r} ${r}-${r} ${r}-${r}-${r}Z"/>`;
    if (!view.items.length) {
      const y = 76, right = small ? W - 28 : W - 32 - Math.max(56, textWidth(end0.words)) - 16;
      svg.innerHTML = small ? `<circle class="src" cx="24" cy="${y}" r="3.5"/><path class="to" d="M30 ${y}H${right - 6}"/>${goal(right, y, 6)}` : `<circle class="src" cx="32" cy="${y}" r="3.5"/><path class="to" d="M38 ${y}H${right - 8}"/>${goal(right, y, 8)}${lanes.map((lane, i) => { const x = 88 + i * (right - 88) / 4; return `<circle class="dt k-queue" cx="${x}" cy="${y}" r="3"/><text class="dim" x="${x}" y="${y - 16}">${statusWord(lane)}</text>`; }).join("")}${words(right + 17, y + 4, end0.words)}`;
      return;
    }
    const lined = [...view.lane.done, ...flowing.flatMap(lane => { const items = view.lane[lane]; return [...items.filter(item => !item.late).sort((a, b) => rank(b) - rank(a)), ...items.filter(item => item.late)]; })];
    const n = lined.length, step = small ? Math.min(5, 22 / Math.max(1, n - 1)) : gap(n), parts = [], add = (z, d, name, id = "") => parts.push([z, `<path class="${name}" d="${d}"${id ? ` data-line="${e(id)}"` : ""}/>`]);
    const dot = (item, x, y, r) => parts.push([8, item.late ? `<path class="dt k-late" d="M${x} ${y - r * 1.25}L${x + r * 1.2} ${y + r * .9}H${x - r * 1.2}Z"/>` : `<circle class="dt ${item.look}${item.look === "k-wait" ? " o" : ""}" cx="${x}" cy="${y}" r="${r}"/>`]);
    const name = item => (item.lane === "done" ? "d" : item.late ? "u" : item.look === "k-wait" ? n > 10 ? "w many" : "w" : step < 4 ? "g" : "") + (step < 4 ? " thin" : "");
    const show = () => { svg.innerHTML = parts.sort((a, b) => a[0] - b[0]).map(part => part[1]).join(""); };
    const held = item => drag?.item.id === item.id, farthest = lanes.filter(lane => view.lane[lane].length).at(-1);
    // 紅線接得到的卡：在畫面上、而且在自己那一欄靠線的這一側
    const reach = item => { const el = item.late && !held(item) && card$(item.id); if (!el) return null; const at = box(el); return small || at.x < box(lane$(item.lane)).x + 40 ? { ...at, el } : null; };
    if (small) {
      const at = new Map(lined.map((item, i) => [item.id, 16 + i * step * .9])), foot = box(area.querySelector(".dend"));
      for (const lane of lanes) {
        const head = box(lane$(lane).querySelector(".lh")), y = head.y + 20, items = lined.filter(item => item.lane === lane);
        items.forEach((item, i) => {
          const x = at.get(item.id), back = items.length - 1 - i; if (lane === "done") return add(1, `M${x} 0V${foot.y + 4}C${x} ${foot.y + 14} 30 ${foot.y + 4} 30 ${foot.y + 13}`, name(item));
          const to = reach(item), down = to ? to.y + 21 : y + (back - (items.length - 1) / 2) * Math.min(3.5, 22 / items.length), right = to ? to.x : 52;
          add(to ? 5 : 2, `M${x} 0V${down - 9}Q${x} ${down} ${x + 9} ${down}H${right}`, name(item), item.id); if (!to) dot(item, right, down, items.length < 7 ? 2 : 1.3);
        });
      }
      if (!view.lane.done.length) { const y = box(lane$(farthest).querySelector(".lh")).y + 24; add(0, `M16 ${y}V${foot.y + 4}C16 ${foot.y + 14} 30 ${foot.y + 4} 30 ${foot.y + 13}`, "to"); }
      parts.push([9, goal(30, foot.y + 20, 6)]); return show();
    }
    const H = 14 + (n - 1) * step, yOf = i => 14 + i * step, base = H + 52, middle = yOf((n - 1) / 2), src = 24, end = W - 28 - 17 - Math.max(56, textWidth(end0.words)), at = new Map(lined.map((item, i) => [item.id, i])), laneX = Object.fromEntries(lanes.map(lane => [lane, box(lane$(lane)).x]));
    parts.push([9, `<circle class="src" cx="${src}" cy="${middle}" r="3.5"/>`]);
    const exit = (lane, item) => { const items = lined.filter(other => other.lane === lane), back = items.length - 1 - items.indexOf(item); return [laneX[lane] + 4 + back * step, 12 + back * step]; };
    const start = i => `M${src + 4} ${middle}${bend(src + 4, middle, laneX.queue + 26, yOf(i))}`;
    const route = (item, lane, down) => {
      const i = at.get(item.id), y = yOf(i); if (lane === "done") return `${start(i)}H${end - 60}${bend(end - 60, y, end - 9, middle)}`;
      const [x, r] = exit(lane, item);
      return lane === "queue" ? `M${src + 4} ${middle}C${x - 2} ${middle} ${x} ${middle + 6} ${x} ${H + 12}V${down}` : `${start(i)}H${x - r}Q${x} ${y} ${x} ${y + r}V${down}`;
    };
    for (const lane of lanes) {
      const lates = view.lane[lane].filter(item => item.late), k = lates.length;
      for (const item of view.lane[lane]) {
        if (lane === "done") { add(1, route(item, lane), name(item), item.id); continue; }
        const [x] = exit(lane, item), to = reach(item);
        if (to) {
          const spread = k > 1 ? Math.min(Math.max(step, 5), 14 / (k - 1)) : 0, gutter = laneX[lane] + 4 + (k - 1 - lates.indexOf(item)) * spread, y = to.y + (to.el.classList.contains("lead") ? 24 : 20);
          add(5, `${route(item, lane, base - 6)}C${x} ${base + 6} ${gutter} ${base} ${gutter} ${base + 12}V${y - 8}Q${gutter} ${y} ${gutter + 8} ${y}H${to.x}`, "u", item.id);
        } else { add(item.late ? 4 : 2, route(item, lane, base), name(item) + (held(item) ? " f" : ""), item.id); dot(item, x, base + 1, step > 6 ? 3.2 : step > 3 ? 2 : 1.25); }
      }
      if (view.lane[lane].length) { const line = box(lane$(lane)); add(-1, `M${line.x + (lane === "done" ? 22 : 0)} ${base + .5}H${line.x + line.w}`, "bar"); }
    }
    // 還沒有人走到的那一段：從走得最遠的一欄接到交付
    if (farthest !== "done") { const [x, r] = exit(farthest, lined[0]), y = farthest === "queue" ? middle : yOf(0); add(0, `M${farthest === "queue" ? src + 5 : x - r} ${y}H${end - 60}${bend(end - 60, y, end - 9, middle)}`, "to"); }
    parts.push([9, goal(end, middle, 8) + words(end + 17, middle + 4, end0.words)]);
    // 拖曳中與表單還沒存：這一股的新路，虛線
    const next = drag?.over && drag.plans[drag.over].title ? [drag.item.id, drag.over] : put ? [put.id, put.lane] : null, item = next && view.items.find(other => other.id === next[0]);
    if (item) {
      const lane = next[1], y = yOf(at.get(item.id)), x = laneX[lane] - (lane === "queue" ? 0 : 5);
      if (lane === "done") add(7, route(item, lane), "pv");
      else add(7, `${lane === "queue" ? `M${src + 4} ${middle}C${x} ${middle} ${x} ${middle + 6} ${x} ${H + 12}` : `${start(at.get(item.id))}H${x - 14}Q${x} ${y} ${x} ${y + 14}`}V${base + 24}Q${x} ${base + 32} ${x + 8} ${base + 32}H${laneX[lane] + 22}`, "pv");
    }
    show();
  }

  // ---- 移動一件任務。三條路同一套：先說會開哪張表單或為什麼不行，放開才開表單，存了才動。
  const viewNow = () => room.querySelector(".bd")?.view;
  function move(id, lane) {
    const project = getProject(uiState.projectId), data = project && workspaceData[project.id], task = data?.tasks.find(item => item.id === id);
    if (!task || !lanes.includes(lane)) return;
    if (deps.frozenCase(data)) return showToast(t("say.frozenCase"));
    if (deps.isCancelled(task)) return showToast(t("say.frozenTask"));
    const plan = deps.plan(data, task, lane);
    if (plan.stay) return;
    if (plan.no) return showToast(plan.first ? t("board.refused", { x: statusWord(lane), why: plan.no }) : plan.why);
    const from = task.status; put = null; plan.open();
    if (!deps.dialog.open) return;
    deps.sayMoved(task, from);
    if (!showing()) return;
    const view = viewNow(), item = view.items.find(other => other.id === id); visit.spot = { id, lane, at: visit.home.get(id).lane === lane ? visit.home.get(id).at : headOf(view.lane[lane], item) };
    put = { id, lane }; drawn();
    const { dialog } = deps, help = dialog.querySelector(".d-help");
    if (help && !dialog.querySelector("h2").textContent.includes(task.title)) help.insertAdjacentHTML("beforebegin", `<p class="bd-of">${e(task.title)}</p>`);
    const what = dialog.querySelector('[name="request"]'); if (what && !what.value) what.value = task.title;
    if (compact.matches) return;
    // 開在要去的那一欄，板還看得到
    dialog.classList.add("is-lane"); const place = () => { const spot = lane$(lane)?.querySelector(".put")?.getBoundingClientRect(), scale = appLayoutScale(); if (!spot) return; const wide = innerWidth / scale, high = innerHeight / scale; dialog.style.left = `${Math.max(12, Math.min(wide - dialog.offsetWidth - 20, spot.left / scale))}px`; dialog.style.top = `${Math.max(12, Math.min(high - dialog.offsetHeight - 16, spot.bottom / scale + 8))}px`; };
    place(); move.grow?.disconnect(); move.grow = new ResizeObserver(place); move.grow.observe(dialog);
  }
  deps.dialog.addEventListener("close", () => {
    move.grow?.disconnect(); deps.dialog.classList.remove("is-lane"); deps.dialog.style.left = deps.dialog.style.top = "";
    if (!put) return;
    const { id } = put; put = null; if (showing()) { drawn(); card$(id)?.querySelector(".t")?.focus({ preventScroll: true }); }
  });
  const showing = () => uiState.surface === "project" && uiState.projectTab === "board" && !workspaceData[uiState.projectId]?.tasks.some(task => task.id === uiState.focusRecordId);

  // ---- 拿起來：滑鼠移 5px；手指按住 380ms（先移動 10px 就是捲動）
  function lift(el, x, y) {
    const view = viewNow(), item = view?.items.find(other => other.id === el.dataset.taskId); if (!item || deps.frozenCase(view.data)) return;
    deps.closeMenu();
    const scale = appLayoutScale(), box = el.getBoundingClientRect(), small = compact.matches, fly = el.cloneNode(true);
    drag = { item, el, over: "", dx: small ? 125 : (x - box.left) / scale, dy: small ? 78 : (y - box.top) / scale, plans: Object.fromEntries(lanes.map(lane => [lane, deps.plan(view.data, item.task, lane)])), fly };
    fly.classList.add("bd-fly"); fly.classList.remove("d-board-card"); fly.removeAttribute("data-task-id"); fly.removeAttribute("data-record-target"); fly.setAttribute("aria-hidden", "true"); fly.inert = true;
    fly.style.transformOrigin = `${drag.dx}px ${drag.dy}px`; fly.style.width = `${small ? Math.min(250, box.width / scale) : box.width / scale}px`; document.body.append(fly);
    el.classList.add("gone"); room.querySelector(".bd").classList.add("drag"); document.documentElement.classList.add("is-lifting");
    const say = plan => plan.stay ? ["", t("board.stay")] : plan.no ? [t("board.cant"), plan.no] : [plan.title, t("board.opens")];
    if (small) {
      const tray = drag.tray = document.createElement("div"); tray.className = "bd-tray";
      tray.innerHTML = `<p>${t("board.drop")}</p>${lanes.map(lane => { const plan = drag.plans[lane]; return `<div data-drop-status="${lane}" class="${plan.title ? "" : "no"}"><b>${statusWord(lane)}</b><span>${plan.title || e(say(plan)[1])}</span></div>`; }).join("")}`;
      document.body.append(tray);
    } else for (const lane of lanes) {
      const plan = drag.plans[lane], el = lane$(lane); if (plan.stay) { el.classList.add("from"); continue; }
      const [head, line] = say(plan); el.insertAdjacentHTML("beforeend", `<div class="dz${plan.no ? " no" : ""}" style="--down:${Math.max(0, room.scrollTop - el.querySelector(".lh").offsetHeight + 8)}px"><b>${head}</b>${e(line)}${plan.first ? `<br>${t("board.first")}` : ""}</div>`);
    }
    follow(x, y);
    motion().run(fly, [{ scale: 1 }, { scale: 1.02 }], { time: motion().ms("lift"), moves: true }); if (small) motion().fade(drag.tray, motion().ms("lift"), 0); else for (const zone of room.querySelectorAll(".bd .dz")) motion().fade(zone, motion().ms("lift"), 0);
  }
  function follow(x, y) {
    const { fly } = drag, scale = appLayoutScale(), left = x / scale - drag.dx;
    fly.style.left = `${compact.matches ? Math.max(8, Math.min(innerWidth / scale - 258, left)) : left}px`; fly.style.top = `${y / scale - drag.dy}px`;
    const over = document.elementsFromPoint(x, y).map(el => el.closest(compact.matches ? ".bd-tray [data-drop-status]" : ".bd .lane")).find(Boolean)?.dataset.dropStatus || "";
    if (over === drag.over) return;
    drag.over = over; document.querySelectorAll(".bd .lane, .bd-tray > div").forEach(el => el.classList.toggle("on", el.dataset.dropStatus === over)); river();
  }
  function letGo(go, quiet = false) {
    clearTimeout(press?.timer); press = null; if (!drag) return;
    const { item, over, fly, tray } = drag; drag = null; document.documentElement.classList.remove("is-lifting");
    if (quiet) return fly.remove(), tray?.remove(); // the page is being drawn anew under it
    const at = fly.getBoundingClientRect(); drawn(false); if (go && over) move(item.id, over);
    land(fly, at, item.id); if (tray) { tray.style.pointerEvents = "none"; for (const place of tray.children) place.removeAttribute("data-drop-status"); motion().run(tray, [{ opacity: 1 }, { opacity: 0 }], { time: motion().ms("menu-out"), done: () => tray.remove() }); }
  }
  // 放下：手上的那一張走到它要占的位置（虛線框），或走回原位。表單已經開了，不等它。
  function land(fly, at, id) {
    fly.classList.add("is-landing"); const kept = room.querySelector(".bd .kd.put"), to = kept || card$(id), box = to?.getBoundingClientRect(), scale = appLayoutScale();
    const seen = box?.width && box.bottom > 0 && box.top < innerHeight, back = !kept && seen ? to : null; if (back) back.classList.add("gone");
    motion().run(fly, seen ? [{ translate: "0 0", opacity: 1 }, { opacity: 1, offset: .5 }, { translate: `${(box.left - at.left) / scale}px ${(box.top - at.top) / scale}px`, scale: 1, opacity: back ? 1 : 0 }] : [{ opacity: 1 }, { opacity: 0 }], { time: motion().ms(seen ? "drop" : "menu-out"), moves: true, done: () => { fly.remove(); back?.classList.remove("gone"); } });
  }
  const holdable = target => { const el = target.closest?.(".bd .d-board-card[data-task-id]"); return el && !target.closest(".ib, .ks, .kl, input, select, textarea") ? el : null; };
  addEventListener("pointerdown", event => { swallow = false; if (event.pointerType === "touch" || event.button || !event.isPrimary) return; const el = holdable(event.target); if (el) press = { el, x: event.clientX, y: event.clientY }; });
  addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    if ((drag || press) && !event.buttons) return letGo(false); // let go outside the window
    if (drag) return follow(event.clientX, event.clientY);
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) { const { el, x, y } = press; press = null; if (el.isConnected) { lift(el, x, y); if (drag) follow(event.clientX, event.clientY); } }
    else if (!press) hot(event.target.closest?.(".bd .d-board-card")?.dataset.taskId || "");
  });
  addEventListener("pointerup", event => { if (event.pointerType === "touch") return; if (drag) { swallow = true; setTimeout(() => { swallow = false; }); } letGo(true); }); // the click of this very press comes at once, or never
  addEventListener("pointercancel", event => { if (event.pointerType !== "touch") letGo(false); });
  // The press that carried a card is not a click on whatever is under it.
  addEventListener("click", event => { if (swallow && event.isTrusted) { swallow = false; event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  document.addEventListener("dragstart", event => { if (event.target.closest?.(".bd")) event.preventDefault(); });
  document.addEventListener("touchstart", event => {
    if (drag || press) letGo(false);
    const el = event.touches.length === 1 && holdable(event.target); if (!el) return;
    const { clientX: x, clientY: y } = event.touches[0];
    press = { el, x, y, timer: setTimeout(() => { if (press) { press = null; if (el.isConnected) { lift(el, x, y); navigator.vibrate?.(12); } } }, HOLD) };
  }, { passive: true });
  document.addEventListener("touchmove", event => {
    const point = event.touches[0];
    if (drag) { event.preventDefault(); return follow(point.clientX, point.clientY); }
    if (press && Math.hypot(point.clientX - press.x, point.clientY - press.y) > 10) letGo(false); // an early move is a scroll
  }, { passive: false });
  document.addEventListener("touchend", event => { if (!drag) return letGo(false); const point = event.changedTouches[0]; event.preventDefault(); if (point) follow(point.clientX, point.clientY); letGo(true); }, { passive: false }); // the long press is not a tap on the card
  document.addEventListener("touchcancel", () => letGo(false));
  document.addEventListener("contextmenu", event => { if (drag || press?.timer) event.preventDefault(); });
  addEventListener("keydown", event => { if (event.key === "Escape" && drag) { event.preventDefault(); event.stopImmediatePropagation(); letGo(false); } }, true);
  addEventListener("blur", () => { if (drag) letGo(false); });

  // ---- 看是哪一股：滑過或走到一張卡，它的線變亮
  function hot(id) { if (hot.id === id) return; hot.id = id; for (const line of room.querySelectorAll(".rv [data-line]")) line.classList.toggle("hot", line.dataset.line === id); }
  room.addEventListener("focusin", event => hot(event.target.closest(".bd .d-board-card")?.dataset.taskId || ""));
  room.addEventListener("click", event => {
    // A finger may land anywhere on a card, not only on its name.
    if (compact.matches && event.target.closest(".bd .d-board-card") && !event.target.closest("button, input, label, .kl")) return event.target.closest(".d-board-card").querySelector(".t").click();
    const kids = event.target.closest("[data-board-kids]")?.dataset.boardKids, all = event.target.closest("[data-board-all]")?.dataset.boardAll;
    if (kids) { opened.set(kids, !(opened.get(kids) ?? visit.few)); const old = card$(kids).querySelector(".kl"); drawn(false); const list = card$(kids)?.querySelector(".kl"); if (list) motion().grow(list, { frame: river }); else if (old) motion().shrink([old], ghost => card$(kids).querySelector(".ks").after(ghost), { frame: river }); room.querySelector(`[data-board-kids="${CSS.escape(kids)}"]`)?.focus({ preventScroll: true }); }
    if (all) { const before = new Set([...lane$(all).querySelectorAll(".kd")].map(el => el.dataset.taskId)); visit.all.add(all); drawn(false); for (const el of lane$(all).querySelectorAll(".kd")) if (!before.has(el.dataset.taskId)) motion().fade(el, motion().ms("fold"), 0); [...lane$(all).querySelectorAll(".kd")].find(el => !before.has(el.dataset.taskId))?.querySelector(".t").focus({ preventScroll: true }); }
  });

  // ---- 重畫：只有工作區變寬變窄、換字型、換語言、離開再回來
  let width = 0, frame = 0;
  new ResizeObserver(() => { const now = room.clientWidth; if (now === width) return; width = now; cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (showing() && !drag) drawn(false); }); }).observe(room);
  document.fonts?.addEventListener("loadingdone", () => { if (showing()) river(); });
  new MutationObserver(() => { if (projectRoom.hidden) visit = null; }).observe(projectRoom, { attributes: true, attributeFilter: ["hidden"] });
  return { html, drawn, move, showing };
}
