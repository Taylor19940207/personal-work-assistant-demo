/* 拓樸圖（design/v3/spec-map.md、spec-topology.md）。樣子在 map.css；狀況的點與字用 parts.js，右側詳情用全站共用的面板（panel.js、timeline.js 的 detail）。
   一個案件是一束線：每一件任務是一股，從案件分出去、經過自己的點、匯回交付。收合＝把線束攏，展開＝攤開。紅線停在逾期的點。
   位置算在世界座標（倍率 1 時就是 px）；縮放時上下乘 k、左右乘 wideOf(k)（縮小時左右縮得少），字不縮小。
   線：每一件往交付的路是自己的 <path>（data-task、data-delivery、data-part），畫法與亮起在 flow.js；指到、焦點、選中的那條路整條亮。
   拖曳只移動整層；縮放才重畫，同一件沿用原本的元素。畫面外不畫。手機（compactMap）是同一張圖直著走，跟著頁面捲。
   鏡頭在 uiState.scale、x、y。delivery.js 之後、workspace.js 之前載入。 */
const compactMap = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)");
const minMapScale = () => .5;
let renderMap, applyTransform, fitMap, aimMap, setZoom, setZoomAt, mapPoint;
const mapGraph = (() => {
  const e = escapeHTML, model = () => window.deliveryModel, calm = matchMedia("(prefers-reduced-motion: reduce)"), kept = () => appSettings.get("device").map;
  const S = { names: false, alerts: false, cancelled: false, sel: "", ev: "", focus: "", hot: "", keyed: "", after: "", moved: false, fitted: "" };
  const stored = kept(), open = new Set(Array.isArray(stored.open) ? stored.open : []), choice = stored.folded && typeof stored.folded === "object" ? { ...stored.folded } : {}, folded = new Set();
  let cases = [], nodes = new Map(), decided = new Set(), roomFor = "";
  const keep = () => appSettings.set("device", { map: { open: [...open].slice(-300), folded: Object.fromEntries(Object.entries(choice).slice(-200)) } });

  // ==================== 資料：狀況只問 mapStatusReader，和其他頁同一個來源
  const important = new Set(["late", "issue", "today", "check", "confirm", "supply", "waiting"]), quietKinds = new Set(["queue", "doing", "done"]);
  function taskNode(c, task, depth, up, reader) {
    const data = c.data, own = reader.of(c.project, task), cancelled = task.status === "cancelled", done = task.status === "done", mark = done || cancelled ? null : own[0];
    const n = { key: c.key + "/" + task.id, c, task, up, depth, name: task.title, s: cancelled ? "cancelled" : done ? "done" : mark?.kind || task.status || "queue", light: model().isLight(data, task), kids: [] };
    n.said = mark ? [[mark.kind, mark.text], ...own.slice(1).map(item => [item.kind, item.text])] : cancelled ? [["cancelled", t("over.cancelled")]] : own.map(item => [item.kind, item.text]);
    if (n.s === "review") n.said.unshift(["review", statusWord("review")]);
    n.red = !done && !cancelled && own.some(item => item.tier === "urgent");
    const handed = !normalizeDateValue(task.due) && n.s === "waiting" ? normalizeDateValue(task.requests?.find(request => request.assignment)?.due) : "", due = normalizeDateValue(task.due) || handed;
    n.date = !due || done || cancelled || n.s === "today" ? "" : calendarDate(due, handed ? "" : task.dueTime);
    n.leftOpen = data.lifecycle === "completed" ? data.issues.filter(issue => issue.status === "open" && issue.taskId === task.id).length : 0;
    nodes.set(n.key, n);
    for (const child of data.tasks) if (child.parentId === task.id && (S.cancelled || child.status !== "cancelled")) n.kids.push(taskNode(c, child, depth + 1, n, reader));
    const below = n.kids.length ? reader.total(c.project, under(n).filter(k => k.s !== "cancelled").map(k => k.task)) : [], rest = below.slice(2).reduce((sum, item) => sum + item.count, 0);
    n.sum = [...below.slice(0, 2).map(item => [item.kind, item.text]), ...(rest ? [["", t("state.other", { n: rest })]] : [])]; n.sumAll = below;
    n.redBelow = n.kids.some(k => k.red || k.redBelow); n.alertBelow = n.kids.some(k => important.has(k.s) || k.alertBelow);
    return n;
  }
  const under = n => n.kids.flatMap(k => [k, ...under(k)]);
  const calendarOf = value => calendarDate(String(value || "").includes("T") ? localISODate(new Date(value)) : value);
  function caseNode(project, reader) {
    const data = workspaceData[project.id], c = { key: project.id, isCase: true, project, data, name: project.name, goal: data.goal.title || "", kids: [], depth: 0, sum: [] }; nodes.set(c.key, c);
    c.kids = data.tasks.filter(task => !task.parentId && (S.cancelled || task.status !== "cancelled")).map(task => taskNode(c, task, 1, c, reader));
    c.hasCancelled = data.tasks.some(task => task.status === "cancelled");
    const all = under(c).filter(n => n.s !== "cancelled"), ids = new Set(all.map(n => n.task.id)); c.all = all;
    c.loose = reader.issuesIn(project).filter(issue => !ids.has(issue.taskId)).length; c.marks = reader.total(project, all.map(n => n.task), c.loose);
    c.delivered = data.lifecycle === "completed"; c.paused = data.lifecycle === "paused"; c.active = data.lifecycle === "active";
    const accepts = (data.goal.history || []).filter(row => row.action === "accept").map(row => row.date || row.at), given = model().deliveryOf(project), state = given.deadline.state;
    c.past = (c.delivered ? accepts.slice(0, -1) : accepts).filter(Boolean);
    c.none = !c.delivered && state === "unscheduled"; c.late = !c.delivered && !c.paused && state === "overdue"; c.today = !c.delivered && !c.paused && state === "today";
    c.day = c.delivered ? data.goal.acceptedAt || accepts.at(-1) || data.deadlineDate : normalizeDateValue(data.deadlineDate);
    c.figure = c.delivered ? `<b class="is-words">${t("state.delivered")}</b>` : c.paused ? `<b class="is-words">${t("case.paused")}</b>` : given.big;
    const day = c.delivered ? c.day ? calendarOf(c.day) : "" : given.date || (c.day ? calendarDate(c.day, data.deadlineTime) : ""); c.date = c.none ? "" : c.paused && day ? t("tl.wasDue", { day }) : day;
    const need = model().progress(data); c.need = need.total ? tx("case.required", { done: need.done, total: need.total }) : ""; c.needSaid = need.total ? need.label : "";
    c.ready = c.active && model().readyToDeliver(data); c.state = c.ready ? t("snap.ready") : "";
    c.finished = c.kids.length > 0 && c.kids.every(k => k.s === "done");
    return c;
  }
  function read() {
    const reader = model().mapStatusReader(), known = new Set(cases.map(c => c.key)), had = new Map([...nodes].map(([key, n]) => [key, n.kids.length])); nodes = new Map();
    cases = model().casesInOrder(reader).map(project => caseNode(project, reader));
    // What was just added under the picked task shows at once: its line opens. Nothing else opens or folds by itself.
    const picked = nodes.get(S.sel); if (picked && !picked.isCase && known.size && had.has(S.sel) && picked.kids.length > had.get(S.sel)) open.add(S.sel);
    if (S.sel && !nodes.has(S.sel)) S.sel = S.ev = ""; if (S.focus && !nodes.has(S.focus)) S.focus = "";
  }
  const solo = () => uiState.focusProjectId || (cases.length === 1 ? cases[0].key : "");
  const shown = () => { const one = solo(); return one ? cases.filter(c => c.key === one) : cases; };
  const isOpen = n => n.isCase ? solo() === n.key || !folded.has(n.key) : open.has(n.key);
  const words = list => list.map(([kind, text, title]) => kind ? stateWord(kind, e(text), { mark: Boolean(title), title: title || "" }) : `<small>${e(text)}</small>`).join(""); // a third item: too little room for the word, so its mark
  const saidOf = n => quietKinds.has(n.s) && !n.said.length ? [] : n.said, tailOf = n => n.kids.length && !isOpen(n) ? n.sum : [];
  const spokenOf = n => n.isCase ? [n.name, n.goal !== n.name && n.goal && t("case.goalIs", { name: n.goal }), n.marks.map(m => m.text).join(t("list.comma")), n.needSaid, n.state].filter(Boolean).join(t("list.comma"))
    : [n.name, saidOf(n).map(item => item[1]).join(t("list.comma")) || statusWord(n.task.status), tailOf(n).length && t("map.below", { what: n.sumAll.map(m => m.text).join(t("list.comma")) }), n.date && t("row.due", { day: n.date }), n.leftOpen && t("map.leftOpen", { n: n.leftOpen })].filter(Boolean).join(t("list.comma"));

  /* 放得下就寫字；放不下時底下的只留記號與件數（顏色與形狀還在），再放不下就只寫自己的 */
  function fit(own, tail, below, max, px) {
    const marks = below.map(item => [item.kind, String(item.count), item.text]);
    return [[...own, ...tail], [...own, ...marks], [...own, ...marks.slice(0, 1)]].find(list => run(list, px) <= max) || own;
  }

  // ==================== 尺寸與字寬。F 是文字大小的倍數（標準 1）：字、列高、欄寬一起放大
  const pen = document.createElement("canvas").getContext("2d"), widths = new Map(); let family = "", F = 1;
  function readType() { const root = document.documentElement, next = parseFloat(getComputedStyle(root).fontSize) / 16 * (root.dataset.text === "large" ? 1.125 : 1), face = getComputedStyle(document.body).fontFamily; if (next !== F || face !== family) { F = next; family = face; widths.clear(); mapView.style.setProperty("--tf", F); return true; } }
  const wide = (text, px, weight = 400) => { const font = `${weight} ${px}px ${family}`, key = font + text; let w = widths.get(key); if (w === undefined) { if (widths.size > 8000) widths.clear(); pen.font = font; w = pen.measureText(text).width; widths.set(key, w); } return w; };
  const run = (list, px) => list.reduce((sum, [, text, title], i) => sum + (i ? 8 : 0) + Math.min(168, wide(text, px, 500) + 1) + (title ? 17 : 0), 0);
  const base = { x0: 24, chip: 34, two: 64, one: 28, bundle: 64, gapOpen: 34, gapFold: 14, Jn: 44, spin: 48, spinCase: 138, end: 116, past: 0, many: 6 };
  const normal = { label: 144, S: 202, X1: 274, col: 150, fan: 50, J: 84 }, hero = { label: 190, S: 262, X1: 344, col: 160, fan: 54, J: 96 }, slim = { label: 118, S: 176, X1: 228, col: 130, fan: 40, J: 66 };
  let G = {}, L = null, VW = 0, VH = 0, tight = false, two = 64;
  const wideOf = k => k < 1 ? .6 + .4 * k : .5 + .5 * k, textOf = k => k > 1 ? Math.min(1.25, wideOf(k)) : 1;
  const X = d => G.X1 + (d - 1) * (G.col + G.chip + 6 + G.fan), chipX = d => X(d) + G.col, joinOf = d => d === 1 ? G.J : G.Jn;
  const endWidth = c => { const plain = c.figure.replace(/<b[^>]*>[^]*?<\/b>/g, "").trim(), big = c.figure.match(/<b([^>]*)>([^]*?)<\/b>/), head = !big ? 0 : /is-words/.test(big[1]) ? wide(big[2], 14 * F, 500) : wide(big[2], (solo() ? 40 : 26) * F, 300); return 15 + Math.max(head + (plain ? wide(plain, 12 * F) + 10 : 0), wide(c.date, (solo() ? 13 : 12) * F)); };
  function size() {
    VW = mapViewport.clientWidth; VH = mapViewport.clientHeight; const whole = VW + (S.sel && !tight ? 320 : 0); tight = mapView.clientWidth < 1000; mapView.classList.toggle("tight", tight);
    G = { ...base, ...(tight ? slim : solo() ? hero : normal) }; for (const key in G) if (key !== "many") G[key] *= F;
    const most = Math.max(0, ...cases.map(c => c.kids.length)); if (most > 8) { const more = most > 16 ? 72 : 30; G.X1 += more; G.J += more * .6; }
    G.past = Math.max(0, ...shown().map(c => Math.min(3, c.past.length))) * 16; G.end = Math.max(G.end, ...shown().map(c => endWidth(c) + 8)); return whole;
  }
  const pitchOf = kids => kids.length > G.many ? G.one : two, kidsOf = n => isOpen(n) ? n.kids : [];
  const slot = (n, pitch) => { const kids = kidsOf(n); return kids.length ? Math.max(pitch, kids.reduce((sum, k) => sum + slot(k, pitchOf(kids)), 0)) + 12 : pitch; };
  const caseHeight = c => kidsOf(c).length ? Math.max(84 * F, c.kids.reduce((sum, k) => sum + slot(k, pitchOf(c.kids)), 0)) : G.bundle;
  function layout() {
    const y = new Map(), h = new Map(), list = shown(), one = solo() && list[0]; let at = 0, deep = 1; two = G.two;
    if (one && one.kids.length && one.kids.length <= G.many) { const leaves = n => kidsOf(n).length ? n.kids.reduce((sum, k) => sum + leaves(k), 0) : 1; two = Math.min(92 * F, Math.max(G.two, (VH - 180) / leaves(one))); }
    const put = (n, pitch) => { const kids = kidsOf(n), H = slot(n, pitch); deep = Math.max(deep, n.depth); h.set(n.key, kids.length ? Math.max(G.two, H) : H); if (!kids.length) { y.set(n.key, at + H / 2); at += H; return; } const top = at; at += (H - kids.reduce((sum, k) => sum + slot(k, pitchOf(kids)), 0)) / 2; kids.forEach(k => put(k, pitchOf(kids))); y.set(n.key, (y.get(kids[0].key) + y.get(kids.at(-1).key)) / 2); at = top + H; };
    list.forEach((c, i) => { const H = caseHeight(c), kids = kidsOf(c); h.set(c.key, H); if (i) at += kids.length || kidsOf(list[i - 1]).length ? G.gapOpen : G.gapFold; const top = at; if (kids.length) { at += (H - kids.reduce((sum, k) => sum + slot(k, pitchOf(kids)), 0)) / 2; kids.forEach(k => put(k, pitchOf(kids))); y.set(c.key, (y.get(kids[0].key) + y.get(kids.at(-1).key)) / 2); } else y.set(c.key, top + H / 2); at = top + H; });
    const need = deep < 2 ? 0 : X(deep) + (deep === 2 ? 200 : 155) * F + G.J + (deep - 1) * (G.Jn + 6) + 20 + G.end + G.past, few = one && one.kids.length <= G.many;
    let width = Math.max(S.sel && !tight ? Math.min(VW, (VW - uiState.x - G.end) / wideOf(uiState.scale) + G.end) : VW, need); if (few) width = Math.min(width, Math.max(need, (deep < 2 ? 1040 : 1180) * F));
    const XE = width - G.end, J = [0, XE - 18 - G.past]; for (let d = 2; d <= deep; d++) J[d] = J[d - 1] - joinOf(d - 1) - 6;
    return { y, h, height: at, width, XE, J, deep };
  }
  // The delivery never leaves the screen: where it would, it stands at the right edge and the picture slides under it.
  const edge = () => VW - (S.sel && tight ? 320 : 0) - G.end;

  // ==================== 畫
  const N = v => v.toFixed(1);
  const bend = (x1, y1, x2, y2) => Math.abs(y1 - y2) < .75 ? `H${N(x2)}` : `C${N(x1 + (x2 - x1) * .6)} ${N(y1)} ${N(x1 + (x2 - x1) * .4)} ${N(y2)} ${N(x2)} ${N(y2)}`;
  const into = n => n.s === "done" ? "d" : n.red || n.redBelow ? "u" : n.s === "cancelled" ? "x" : n.s === "waiting" ? "w" : "p", outOf = n => n.s === "done" ? "d" : n.s === "waiting" ? "w" : "f";
  const triangle = (x, y, r) => `M${N(x)} ${N(y - r * 1.25)}l${N(r * 1.25)} ${N(r * 2.2)}h${N(-r * 2.5)}Z`, circle = (x, y, r) => `M${N(x - r)} ${N(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const END = "|end"; // a delivery and its case have one key: with this behind it, the delivery is meant
  const linesRoot = document.createElementNS("http://www.w3.org/2000/svg", "svg"), itemsRoot = document.createElement("div"), ends = document.createElement("div"), fade = document.createElement("i");
  linesRoot.setAttribute("class", "flow"); linesRoot.setAttribute("aria-hidden", "true"); itemsRoot.className = "map-items"; ends.className = "map-ends"; ends.id = "map-ends"; fade.className = "map-fade"; fade.hidden = true;
  let quick = false, glide = null; const cam = () => glide || uiState; // while 顯示全圖 or a zoom button glides, uiState is already where it ends
  let show = new Map(), at = { k: 0, y: 0, x: 0 }, strands = new Map(), room = 0, segs = [], segsOf = new Map(); const drawnItems = new Map(), drawnEnds = new Map();
  // One element per thing, kept from drawing to drawing: only its place changes, until what it says does.
  function reconcile(root, known, items) {
    const active = root.contains(document.activeElement) ? document.activeElement : null, had = active?.closest("[data-item]"), inside = active?.matches("input"), next = new Set(items.map(item => item.key));
    for (const [key, one] of known) if (!next.has(key)) { one.el.remove(); known.delete(key); }
    let cursor = root.firstChild; const fresh = []; let html = "";
    for (const item of items) { const one = known.get(item.key); if (!one || one.html !== item.html) { fresh.push(item); html += item.html; } }
    const made = html ? document.createRange().createContextualFragment(html).children : [], els = [...made];
    fresh.forEach((item, i) => { const old = known.get(item.key), el = els[i]; el.dataset.item = item.key; if (old) { if (cursor === old.el) cursor = el; old.el.replaceWith(el); } known.set(item.key, { el, html: item.html }); });
    for (const item of items) { const one = known.get(item.key); if (one.css !== item.css) one.el.style.cssText = one.css = item.css; if (one.el === cursor) cursor = cursor.nextSibling; else root.insertBefore(one.el, cursor); }
    if (had && !had.isConnected) { const el = known.get(had.dataset.item)?.el; (inside && el?.querySelector("input") || el)?.focus({ preventScroll: true }); }
  }
  const chip = (n, on) => `<button type="button" class="map-fold${on ? " on" : ""}" data-map-fold="${e(n.key)}" data-work="${e(n.task?.id || "")}" tabindex="-1" aria-expanded="${on}" aria-label="${e(n.isCase ? t(on ? "case.fold" : "case.unfold", { name: n.name, n: n.kids.length }) : t(on ? "row.fold" : "row.unfold", { name: n.name }))}"><span>${ic(on ? "minus" : "plus")}<b>${n.kids.length}</b></span></button>`;
  const dotOf = (n, box) => box ? `<label class="d-tree-check-hit pt"><input type="checkbox" class="d-tree-check" tabindex="-1" data-delivery-check="${e(n.task.id)}" data-work="${e(n.task.parentId)}" aria-label="${tx("row.finish", { name: n.name })}"${n.s === "done" ? " checked" : ""}${n.c.active ? "" : " disabled"}></label>` : stateDot(n.s);
  function draw() {
    if (!L || !VW) return;
    const k = cam().scale, ty = cam().y, kx = wideOf(k), ts = textOf(k) * F, items = [], dots = new Map(); startSegs(); room = quick ? 30 : Math.max(320, VH * .6);
    const px = x => x * kx, py = n => show.get(n.key) * k, seen = (y, m = 60) => y + ty > -room - m && y + ty < VH + room + m, away = (a, b) => a + ty < -room && b + ty < -room || a + ty > VH + room && b + ty > VH + room;
    const line = (n, cls, d, thin = "", part = "out", kid = null) => seg(n, part, cls + thin, d, kid, part === "out" && /^[fd]$/.test(cls) && !n.c?.paused || part === "stem" && /^[pd]$/.test(cls) && !n.paused ? "map" : "");
    const dot = (cls, d) => dots.set(cls, (dots.get(cls) || "") + d), add = (key, x, y, html, css = "") => items.push({ key, html, css: `left:${N(x)}px;top:${N(y)}px;${css}` });
    const T = { state: 12 * ts, name: 13.5 * ts, one: 13 * ts, low: 12 * ts };
    /* 一束：每一股是一件，股上的點是它的狀況；攤開就是展開後的樣子 */
    const bundle = (x, y, w, spread, kids, owner) => {
      const n = kids.length, step = n > 1 ? Math.min(spread / (n - 1), 9) : 0, r = Math.max(1.5, Math.min(3, step * .55 + .9 || 3));
      kids.forEach((kid, i) => { const yi = y + (i - (n - 1) / 2) * step, cls = into(kid), zig = step && step < 4 && w > 80 ? (i % 3 - 1) * 8 : 0, a = x + w * .42 + zig, b = a + w * .16 - zig, red = kid.red;
        line(owner, cls, `M${N(x)} ${N(y)}${bend(x, y, a, yi)}`, " thin", "kid", kid); line(owner, outOf(kid), `M${N(a)} ${N(yi)}H${N(b)}${bend(b, yi, x + w, y)}`, " thin", "kid", kid);
        if (cls === "u" && !red) { line(owner, "u", `M${N(a)} ${N(yi)}H${N(b + 2)}`, " thin", "kid", kid); dot("z k-late", triangle(b + r + 4, yi, r)); } // late further down: the line goes on through this dot and breaks at the small triangle behind it
        if (red) dot("z k-late", triangle(a, yi, r)); else if (kid.s !== "queue" && kid.s !== "cancelled") dot(stateLook(kid.s) + (kid.s === "waiting" ? " o" : ""), circle(a, yi, kid.s === "done" || kid.s === "doing" ? r * .8 : r)); });
      return x + w;
    };
    /* 同一層 9 件以上：線先並排成一束再一股一股分出去，外側的先轉彎，所以不會擠成一點，也不交叉 */
    const group = (kids, d, sx, yp, jx) => {
      const x = px(X(d)), Jx = px(L.J[d]), J0 = Jx - joinOf(d) * kx, n = kids.length, rib = n > 8, step = rib ? Math.min(3, 54 / (n - 1)) * Math.min(1, .5 + k / 2) : 0, thin = rib ? " thin" : "", far = i => Math.abs(i * 2 - n + 1) / (n - 1);
      const inn = (i, y) => { const b = x - 12, a = sx + 14; if (!rib) return `M${N(sx)} ${N(yp)}${bend(sx, yp, b, y)}`; const m = far(i), sp = b - a, o = yp + (i - (n - 1) / 2) * step, p = a + (1 - m) * sp * .42, q = b - m * sp * .3; return `M${N(sx)} ${N(yp)}${bend(sx, yp, a, o)}H${N(p)}${bend(p, o, q, y)}H${N(b)}`; };
      const outn = (i, y) => { if (!rib) return `H${N(J0)}${bend(J0, y, Jx, jx)}`; const m = far(i), z = Jx - 14, sp = z - J0, o = jx + (i - (n - 1) / 2) * step, p = J0 + m * sp * .3, q = z - (1 - m) * sp * .42; return `H${N(p)}${bend(p, y, q, o)}H${N(z)}${bend(z, o, Jx, jx)}`; };
      kids.forEach((n1, i) => {
        const y = py(n1), kin = n1.kids, on = isOpen(n1) && kin.length > 0; if (!on && away(y, yp)) return;
        const tall = L.h.get(n1.key) * k, lod = tall >= 50 * F ? 2 : tall >= 20 * F ? 1 : 0, ms = (lod === 2 ? 16 : lod ? 14 : 11) * F, g = n1.s === "queue" || n1.s === "doing" ? 5 : ms / 2 + 2, own = saidOf(n1), tail = tailOf(n1); let all = [...own, ...tail];
        const matters = important.has(n1.s) || own.length > 0 && n1.s !== "cancelled" || tail.length > 0, quiet = S.alerts && !matters && !(on && n1.alertBelow), label = S.sel === n1.key || !quiet && (lod > 0 || matters || S.names);
        const cx = px(chipX(d)), max = (kin.length ? cx : J0) - x - 22; if (tail.length && lod === 2) all = fit(own, tail, n1.sumAll, max, T.state); line(n1, into(n1), `${inn(i, y)}H${N(x - g)}`, thin, "in");
        let from = x + g, w = 0, html = "", css = "";
        if (label && lod === 2) { const nw = wide(n1.name, T.name, 500) + 1, said = run(all, T.state); let small = n1.date ? wide(n1.date, T.state) + (all.length ? 8 : 0) + 1 : 0; if (said + small > max) small = 0; w = Math.min(max, Math.max(nw, said + small)); const lines2 = nw > max && tall >= 62 * F;
          html = `<span class="a">${words(all)}${small ? `<small>${e(n1.date)}</small>` : ""}</span><strong class="b${lines2 ? " two" : ""}">${e(n1.name)}</strong>`; }
        else if (label) { const later = kin.length > 0 && !on && all.length > 0, nw = wide(n1.name, lod ? T.one : T.low, 500) + 1, sw = all.length && !later ? run(all, T.state) + 8 : 0; let dw = n1.date && lod && !later ? wide(n1.date, T.state) + 9 : 0; if (nw + sw + dw > max) dw = 0; const nameW = Math.min(nw, Math.max(36, max - sw)); w = Math.min(max, nameW + sw + dw);
          html = `<span class="r"><strong>${e(n1.name)}</strong>${later ? "" : words(all)}${dw ? `<small>${e(n1.date)}</small>` : ""}</span>`; css = `--n:${Math.ceil(nameW)}px;`; from = x + 14 + w + 8; }
        if (seen(y)) { const box = n1.light && lod > 0 && !kin.length && n1.s !== "cancelled", H = lod === 2 ? 44 * F : Math.min(26 * F, Math.max(13, tall));
          add(n1.key, x, y, `<div class="d-map-open map-n ${stateLook(n1.s)} l${lod}${box ? " bx" : ""}${quiet ? " quiet" : ""}${label ? "" : " nn"}" role="treeitem" tabindex="-1" data-map="${e(n1.key)}" data-project="${e(n1.c.key)}" data-work="${e(n1.task.id)}" data-kind="${n1.s}" aria-level="${d + 1}"${kin.length ? ` aria-expanded="${on}"` : ""} aria-label="${e(spokenOf(n1))}">${dotOf(n1, box)}${html}</div>`, `--w:${Math.round(w)}px;--h:${Math.round(H)}px;--m:${ms}px;${css}`); }
        if (n1.s === "cancelled") return line(n1, "x", `M${N(from)} ${N(y)}H${N(Math.max(from, x + 14 + w))}`);
        const oc = outOf(n1); if (!kin.length) return line(n1, oc, `M${N(from)} ${N(y)}${outn(i, y)}`, thin);
        line(n1, n1.redBelow && n1.s !== "done" ? "u" : "p", `M${N(from)} ${N(y)}H${N(cx - 3)}`, "", "mid"); const S2 = cx + G.chip + 3;
        if (seen(y)) add("+" + n1.key, cx, y, chip(n1, on), on ? "" : `width:${N(G.chip + G.spin * Math.max(.8, kx))}px`);
        if (on) { group(kin, d + 1, S2, y, y); return line(n1, oc, `M${N(px(L.J[d + 1]))} ${N(y)}${outn(i, y)}`, thin); }
        const sp = G.spin * Math.max(.8, kx), end = bundle(S2, y, sp, Math.min((lod === 2 ? 34 : lod ? 19 : 9) * F, kin.length * 7), kin, n1); let after = end;
        if (lod < 2 && all.length && label) { const mw = J0 - end - 16; all = fit(own, tail, n1.sumAll, mw, T.state); const sw = Math.min(mw, run(all, T.state)); if (sw > 30) { if (seen(y)) add("=" + n1.key, end + 6, y, `<span class="map-after">${words(all)}</span>`, `max-width:${N(mw)}px`); after = end + 6 + sw + 8; } }
        line(n1, oc, `M${N(after)} ${N(y)}${outn(i, y)}`, thin);
      });
    };
    const last = []; let any = false;
    for (const c of shown()) {
      const y = py(c), H = L.h.get(c.key) * k; if (away(y - H / 2 - 60, y + H / 2 + 60) && !(y - H / 2 + ty < 0 && y + H / 2 + ty > VH)) continue;
      const kids = c.kids, on = isOpen(c) && kids.length > 0, one = Boolean(solo()), xe = px(L.XE), J1 = px(L.J[1]), Sx = px(G.S), cx = Sx - G.chip - 3, x0 = px(G.x0), fin = c.paused ? "f" : c.late ? "u" : c.delivered || c.finished ? "d" : "p";
      const room1 = H + (on ? G.gapOpen : G.gapFold) * k, long = wide(c.name, (one ? 18 : 14) * F, 500) > cx - x0 - 8, big = room1 >= (long ? 100 : 76) * F ? 3 : room1 >= 46 * F ? 2 : 1, facts = [c.state ? e(c.state) : c.need, c.loose && on ? stateWord("issue", e(t("state.counted", { name: t("state.issue"), n: c.loose })), { mark: true }) : ""].filter(Boolean).join(" ");
      if (seen(y, H / 2)) add(c.key, x0, y, `<div class="d-map-goal${one ? " solo" : ""} h${big}" role="treeitem" tabindex="-1" data-map="${e(c.key)}" data-map-project="${e(c.key)}" aria-level="1"${kids.length ? ` aria-expanded="${on}"` : ""} aria-label="${e(spokenOf(c))}"><strong>${e(c.name)}</strong>${c.goal && c.goal !== c.name && big > 1 && !(big === 2 && long) ? `<small>${e(c.goal)}</small>` : ""}${facts && (big > 2 || c.loose && on) ? `<span class="map-facts">${facts}</span>` : ""}</div>`, `width:${N(cx - x0 - 6)}px`);
      if (kids.length && !one) add("+" + c.key, cx, y, chip(c, on), on ? "" : `width:${N(G.chip + G.spinCase * kx)}px`); else dot("src", circle(Sx - 3, y, 3.5));
      const goal = d => line(c, fin, d, " stem", "stem");
      if (on) { group(kids, 1, Sx, y, y); goal(`M${N(J1)} ${N(y)}H${N(xe - 8)}`); }
      else if (kids.length) {
        const end = bundle(Sx, y, G.spinCase * kx, Math.max(16, Math.min(54, kids.length * 9) * Math.min(1, k * 1.1)), kids, c), order = ["late", "issue", "today", "check", "confirm", "supply", "waiting"], worst = c.all.filter(n => important.has(n.s)).sort((a, b) => order.indexOf(a.s) - order.indexOf(b.s) || (a.date && b.date ? String(a.task.due).localeCompare(String(b.task.due)) : 0))[0], rest = c.marks.reduce((sum, m) => sum + m.count, 0) - 1;
        const plain = c.finished || c.delivered ? "done" : "doing", stop = edge() - cam().x, mw = Math.max(60, (xe > stop + 2 ? stop - 66 : xe - 40) - end - 12), widthOf = text => wide(text, 12 * F, 500) + 29; let left = c.marks.length, used = c.marks.reduce((sum, m) => sum + widthOf(m.text), 0); while (left > 1 && used - 12 > mw) used -= widthOf(c.marks[--left].text) - (left === c.marks.length - 1 ? wide(t("state.other", { n: 88 }), 12 * F) + 12 : 0);
        const hidden = c.marks.slice(left).reduce((sum, m) => sum + m.count, 0), marks = c.marks.slice(0, left).map(m => stateWord(m.kind, e(m.text), { mark: true })).join("") + (hidden ? `<small>${t("state.other", { n: hidden })}</small>` : "") || stateWord(plain, t(c.delivered ? "state.delivered" : c.finished ? "state.finished" : "status.doing"), { mark: true }), tall = H >= 40 * F, tx2 = end + 12, line2 = fin === "u" ? "p" : fin;
        add("=" + c.key, tx2, y, `<button type="button" class="map-sum${tall ? "" : " in"}" tabindex="-1" data-map-fold="${e(c.key)}" aria-label="${e(t("case.unfold", { name: c.name, n: kids.length }))}"><span class="a">${marks}${tall || !worst ? "" : `<b>${e(worst.name)}</b>`}</span>${tall && worst ? `<span class="b"><b>${e(worst.name)}</b>${rest > 0 ? `<small>${t("tl.others", { n: rest })}</small>` : ""}</span>` : ""}</button>`, `--mw:${N(mw)}px;--h:${N(Math.min(48 * F, room1))}px`);
        const till = xe - 8 - (c.past.length ? G.past : 0); if (tall) line(c, line2, `M${N(end)} ${N(y)}H${N(xe - 8)}`, " stem", "stem"); else { line(c, line2, `M${N(end)} ${N(y)}H${N(tx2 - 4)}`, " stem", "stem"); const said = c.marks.length ? c.marks.reduce((sum, m) => sum + 29 + wide(m.text, 12 * F, 500), 0) : 90 * F, w = Math.min(tx2 + said + (worst ? wide(worst.name, 12.5 * F, 500) + 2 : 0) + 8, Math.max(tx2 + 60, xe - 40) + 6); if (w < till) line(c, line2, `M${N(w)} ${N(y)}H${N(xe - 8)}`, " stem", "stem"); }
        if (fin === "u") line(c, "u", `M${N(xe - 42)} ${N(y)}H${N(xe - 8)}`, " stem", "stem");
      } else { line(c, "to", `M${N(Sx - 3)} ${N(y)}H${N(xe - 8)}`, "", "stem"); add("0" + c.key, (Sx + Math.min(xe, edge() - cam().x)) / 2, y, `<div class="map-none"><span>${t("map.noTasks")}</span>${c.active ? `<button type="button" class="v-btn" data-delivery-action="create" data-project="${e(c.key)}" data-work="">${ic("plus", "sm")}${t("do.addTask")}</button>` : ""}</div>`); }
      c.past.slice(-3).forEach((day, i, list) => add("d" + i + c.key, xe - 8 - (list.length - i) * 15, y, `<i class="map-given" title="${e(`${t("tl.nthDelivery", { n: c.past.length - list.length + i + 1 })} ${calendarOf(day)}`)}"></i>`));
      if (c.paused) add("|" + c.key, xe - 34, y, `<svg class="map-stop" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5v9M10.5 3.5v9"/></svg>`);
      last.push({ key: c.key, x: xe, html: `<button type="button" class="d-delivery-end${one ? " solo" : ""}${c.paused || c.none ? " is-off" : c.late ? " is-late" : c.today ? " is-today" : ""}${c.delivered ? " is-given" : ""}${room1 < 46 * F ? " small" : ""}" data-map="${e(c.key)}" data-map-end data-map-project="${e(c.key)}" data-delivery-date="${e(c.day || "")}" tabindex="-1" aria-label="${e([c.name, t(c.delivered ? "tl.delivered" : "tl.delivery"), c.figure.replace(/<[^>]*>/g, ""), c.date].filter(Boolean).join(t("list.comma")))}">${ic("goal")}<span>${c.figure}<small>${e(c.date)}</small></span></button>`, css: `top:${N(y)}px;--h:${N(Math.min(56 * F, room1))}px;` }); any = true;
    }
    const marks = [...dots].sort((a, b) => a[0].startsWith("z") - b[0].startsWith("z")).map(([cls, d]) => `<path class="${cls === "src" ? "src" : "dt " + cls.replace("z ", "")}" d="${d}"/>`).join("");
    const bendFrom = px(L.J[1]) - joinOf(1) * kx, goalAt = px(L.XE) - 8; flowLines.draw(linesRoot, segs, marks, flowLines.ramp("map", [bendFrom, 0, goalAt, 0], (px(L.J[1]) - bendFrom) / (goalAt - bendFrom)));
    reconcile(itemsRoot, drawnItems, items); ends.items = last; reconcile(ends, drawnEnds, last); for (const item of last) drawnEnds.get(item.key).x = item.x;
    mapStage.style.setProperty("--ts", ts); at = { k, y: ty, any }; place(); light(true); foot(); flowLines.again("map");
  }
  /* 拖曳：整層移動；只有交付的位置要另外算。拖出已畫的範圍才重畫 */
  function place() {
    const { x, y } = cam(), limit = edge(); mapStage.style.transform = `translate3d(${N(x)}px, ${N(y)}px, 0)`; ends.style.transform = `translate3d(0, ${N(y)}px, 0)`; let docked = false;
    for (const one of drawnEnds.values()) { const dock = one.x + x > limit + 2; if (dock) docked = true; if (one.dock !== dock) one.el.classList.toggle("dock", one.dock = dock); const left = Math.round(Math.min(limit, one.x + x) * 10) / 10; if (one.left !== left || !one.el.style.left) one.el.style.left = (one.left = left) + "px"; }
    fade.hidden = !docked; if (docked) fade.style.left = limit - 78 + "px";
  }
  applyTransform = () => { if (compactMap.matches || !L) return; if (cam().scale !== at.k || Math.abs(cam().y - at.y) > room - 80) draw(); else place(); };
  // While the wheel or two fingers zoom, only what is on the screen is drawn; what lies around it follows once they rest.
  let frame = 0, settle = 0; const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; quick = uiState.scale !== at.k || quick; applyTransform(); if (quick) { clearTimeout(settle); settle = setTimeout(() => { quick = false; if (visible() && !compactMap.matches && L) draw(); }, 140); } }); };

  /* 一段線：誰的、哪一段、往哪一次交付。同一個人同一段沿用同一個元素。kid 是收成一束時裡面那一股的任務 */
  function startSegs() { segs = []; segsOf = new Map(); strands = new Map(); }
  function seg(n, part, cls, d, kid = null, ramp = "") {
    const own = segsOf.get(n.key) || segsOf.set(n.key, []).get(n.key), one = { key: `${n.key}|${part}${own.length}`, part, cls, d, ramp, task: (kid || n).task?.id || "", delivery: n.isCase ? n.key : n.c.key };
    own.push(one); segs.push(one); (strands.get(n.key) || strands.set(n.key, []).get(n.key)).push([cls, d]);
  }
  /* 指到、焦點、選中（右側詳情開著的那一件）：它到交付的整條路亮起，來的路亮得安靜，其餘退後，那顆交付菱形浮起。
     指著交付＝每一條進來的路；指著案件＝整個案件。先看滑鼠，再看鍵盤焦點，再看選中 */
  function light(still = false) {
    const phone = compactMap.matches, id = S.hot || S.keyed || (S.sel ? S.sel + (S.ev === S.sel + "/|goal" ? END : "") : S.after), end = id.endsWith(END), n = nodes.get(end ? id.slice(0, -END.length) : id), way = new Set(), up = [], down = [], take = (list, key, parts) => { for (const one of segsOf.get(key) || []) if (!parts || parts.includes(one.part)) list.push(one); };
    if (n) {
      const c = n.isCase ? n : n.c, below = n.isCase ? under(n) : isOpen(n) ? under(n) : [];
      if (n.isCase) { for (const k of below) { if (!end) take(up, k.key, ["in"]); take(end ? [] : up, k.key, ["mid"]); take(down, k.key, ["kid", "out"]); } take(down, n.key, ["kid"]); }
      else { for (let at = n; at && !at.isCase; at = at.up) { way.add(at.key); take(up, at.key, at === n ? ["in"] : ["in", "mid"]); take(down, at.key, at === n ? ["mid", "kid", "out"] : ["out"]); } for (const k of below) take(down, k.key); }
      take(down, c.key, ["stem"]);
    }
    const goal = n ? (n.isCase ? n : n.c).key : "", els = list => list.map(one => one.el).filter(Boolean);
    if (phone) { for (const box of mapStage.querySelectorAll(".map-case")) { const mine = box.dataset.row === goal; flowLines.light(box.querySelector("svg.flow"), mine ? els(up) : [], mine ? els(down) : [], still); for (const el of box.querySelectorAll(".d-delivery-end")) el.classList.toggle("lift", mine); } for (const el of mapStage.querySelectorAll("li.map-row")) el.classList.toggle("way", way.has(el.dataset.row)); return; }
    flowLines.light(linesRoot, els(up), els(down), still); for (const [key, one] of drawnEnds) one.el.classList.toggle("lift", key === goal);
    for (const [key, one] of drawnItems) { const n = one.el.matches("[data-map]") && nodes.get(key); if (!n) continue; one.el.classList.toggle("way", way.has(key)); one.el.classList.toggle("sel", S.sel === key); one.el.setAttribute("aria-selected", S.sel === key); }
  }
  const point = flowLines.pointer(key => { S.hot = key; light(); });
  /* 開場：從案件的起點量起，每一段接在前一段之後；分成幾股的同時走，最慢的一股到了才進菱形 */
  flowLines.plan("map", () => {
    if (!visible() || !segs.length) return null; const lines = [], spots = [], endsAt = [], phone = compactMap.matches, view = phone ? { top: 0, bottom: innerHeight } : mapViewport.getBoundingClientRect(), on = el => { const box = el?.getBoundingClientRect(); return box && box.bottom > view.top - 40 && box.top < view.bottom + 40; };
    const add = (one, at) => { const len = one.el.getTotalLength(); if (on(one.el)) lines.push({ el: one.el, at, len, down: phone && one.part === "in" }); return at + len; }, x0 = one => one.el.getPointAtLength(0).x, spot = (el, at) => { if (on(el)) spots.push({ el, at }); }; let dots = Infinity;
    const itemOf = key => phone ? null : drawnItems.get(key)?.el, of = (key, part) => (segsOf.get(key) || []).filter(one => one.part === part);
    const walk = (n, start) => { // → when its line comes to where all run together
      let at = start; for (const one of of(n.key, "in")) at = add(one, start); if (phone) { const li = mapStage.querySelector(`li[data-row="${CSS.escape(n.key)}"]`); if (on(li)) for (const el of li.children) spot(el, at); } else spot(itemOf(n.key), at);
      let from = at; for (const one of of(n.key, "mid")) from = add(one, at + 14); spot(itemOf("+" + n.key), from); const kids = of(n.key, "kid"); if (kids.length) { dots = Math.min(dots, from + 34 + 20); from = Math.max(...kids.map(one => add(one, from + 34 + Math.max(0, x0(one) - x0(kids[0]))))); } spot(itemOf("=" + n.key), from);
      if (isOpen(n) && n.kids.length) from = Math.max(from, ...n.kids.map(k => walk(k, phone ? at : from + 34))); let last = from; for (const one of of(n.key, "out")) last = Math.max(last, add(one, from + 14)); return last;
    };
    for (const c of shown()) {
      const kids = of(c.key, "kid"); let far = 0; if (kids.length) { dots = Math.min(dots, 40); far = Math.max(...kids.map(one => add(one, Math.max(0, x0(one) - x0(kids[0]))))); } if (isOpen(c)) far = Math.max(far, ...c.kids.map(k => walk(k, 0))); spot(itemOf("=" + c.key), far);
      let first = null; for (const one of of(c.key, "stem")) { first ??= x0(one); far = Math.max(far, add(one, far + (kids.length ? Math.max(0, x0(one) - first) : 0))); }
      if (phone) { const end = mapStage.querySelector(`.map-case[data-row="${CSS.escape(c.key)}"] .flow-marks > .goal`); if (on(end)) endsAt.push({ el: end, at: far }); }
      const box = phone && mapStage.querySelector(`.map-case[data-row="${CSS.escape(c.key)}"]`), el = phone ? box?.querySelector(".d-delivery-end") : drawnEnds.get(c.key)?.el; if (on(el)) endsAt.push({ el, icon: el.querySelector(".ico"), at: far });
    }
    if (dots < Infinity) for (const el of mapStage.querySelectorAll(".flow-marks > .dt")) spot(el, dots); // the small points of a bundle are one path per kind: they come with the first line that reaches one
    return { lines, spots, ends: endsAt };
  });
  const tipOff = () => document.querySelector("#tm-tip")?.remove();
  function tip(key) {
    tipOff(); const el = drawnItems.get(key)?.el, n = nodes.get(key), name = el?.querySelector("strong"); if (!el || !n) return;
    if (name && name.scrollWidth <= name.clientWidth + 1 && name.scrollHeight <= name.clientHeight + 4 && !(n.isCase && el.querySelector("small")?.scrollHeight > el.querySelector("small")?.clientHeight + 2)) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="tm-tip" class="v2" role="presentation"><span>${e(n.name)}</span><small>${e(n.isCase ? n.goal : [saidOf(n).map(item => item[1]).join(" · ") || statusWord(n.task.status), tailOf(n).map(item => item[1]).join(" · "), n.date].filter(Boolean).join(" · "))}</small></div>`);
    const box = el.getBoundingClientRect(), p = document.querySelector("#tm-tip"); p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, box.left + 12)) + "px"; p.style.top = (box.top - p.offsetHeight - 14 < 8 ? box.top + 28 : box.top - p.offsetHeight - 14) + "px";
  }

  // ==================== 排版之後的過場：220 毫秒，按的那一件留在原處
  let running = 0; const resting = []; const rest = () => { running = 0; mapStage.classList.remove("is-moving"); resting.splice(0).forEach(done => done()); };
  function arrange(anchor = "", still = false) {
    size(); land(); cancelAnimationFrame(running); running = 0; const before = new Map(show), stay = anchor && before.has(anchor) ? uiState.y + before.get(anchor) * uiState.scale : null; L = layout();
    if (!S.moved && !S.sel) uiState.x = Math.max(0, (VW - L.width * wideOf(uiState.scale)) / 2);
    const step = part => { const m = 1 - (1 - part) ** 3; show = new Map(); for (const [key, y] of L.y) { const near = before.has(key) ? key : before.has(nodes.get(key)?.up?.key) ? nodes.get(key).up.key : "", from = near ? before.get(near) : y; show.set(key, from + (y - from) * m); } if (stay !== null && show.has(anchor)) uiState.y = stay - show.get(anchor) * uiState.scale; draw(); };
    if (still || calm.matches || !before.size) { step(1); return rest(); }
    const began = performance.now(), run = now => { const part = Math.min(1, Math.max(0, (now - began) / 220)); step(part); if (part < 1) running = requestAnimationFrame(run); else rest(); }; running = requestAnimationFrame(run);
  }
  const visible = () => !mapView.hidden && uiState.surface === "portfolio";

  // ==================== 鏡頭
  let gliding = 0; const land = () => { cancelAnimationFrame(gliding); gliding = 0; glide = null; };
  function glideFrom(from) {
    land(); if (calm.matches || !from || !visible() || appFrame.classList.contains("is-booting") || ["x", "y", "scale"].every(key => Math.abs(from[key] - uiState[key]) < .001)) { draw(); return rest(); }
    const began = performance.now(), step = now => { const part = Math.min(1, Math.max(0, (now - began) / 200)), m = 1 - (1 - part) ** 3; glide = part < 1 ? { x: from.x + (uiState.x - from.x) * m, y: from.y + (uiState.y - from.y) * m, scale: from.scale + (uiState.scale - from.scale) * m } : null; draw(); if (part < 1) gliding = requestAnimationFrame(step); else { land(); rest(); } }; glide = from; gliding = requestAnimationFrame(step);
  }
  const spot = () => ({ x: cam().x, y: cam().y, scale: cam().scale });
  const takeOver = () => { if (gliding) { Object.assign(uiState, glide); land(); draw(); rest(); } if (running) { cancelAnimationFrame(running); show = new Map(L.y); draw(); rest(); } }; // a hand on the picture goes on from what is on the screen
  mapPoint = (clientX, clientY) => { const box = mapViewport.getBoundingClientRect(); return { x: clientX - box.left, y: clientY - box.top }; };
  fitMap = from => {
    if (compactMap.matches || !mapViewport.clientWidth || !cases.length) return; const whole = size(); L = layout(); const pad = 28;
    const k = Math.max(minMapScale(), Math.min(1, (VH - pad * 2) / L.height, (VW / L.width - .6) / .4)); uiState.scale = k; uiState.x = Math.max(0, (VW - L.width * wideOf(k)) / 2); uiState.y = Math.max(pad, (VH - L.height * k) / 2);
    S.moved = false; S.fitted = sight(whole); show = new Map(L.y); cancelAnimationFrame(running); glideFrom(from);
  };
  const sight = whole => [whole, VH, solo(), cases.map(c => c.key).join()].join("|"); // what the picture was fitted to
  setZoomAt = (next, clientX, clientY, later = false) => {
    if (compactMap.matches || !L) return; const { x, y } = mapPoint(clientX, clientY), k = Math.min(1.6, Math.max(minMapScale(), next)), a = wideOf(uiState.scale), b = wideOf(k);
    uiState.x = x - (x - uiState.x) / a * b; uiState.y = y - (y - uiState.y) / uiState.scale * k; uiState.scale = k; S.moved = true; tipOff(); if (later !== null) later ? soon() : applyTransform();
  };
  setZoom = next => { if (compactMap.matches || !L) return; const from = spot(), box = mapViewport.getBoundingClientRect(); land(); setZoomAt(next, box.left + box.width / 2, box.top + box.height / 2, null); glideFrom(from); };
  /* 第一次打開：先保證每一案都看得到（收成一束），再依序打開放得下的。之後只照使用者按的 */
  function firstFolds() {
    const fresh = cases.filter(c => !decided.has(c.key)); if (!fresh.length) return; const first = !decided.size; fresh.forEach(c => decided.add(c.key)); for (const c of fresh) if (choice[c.key]) folded.add(c.key);
    if (!first) return; const limit = compactMap.matches ? 500 : Math.max(VH * 1.12, (VH - 56) / .84), bundle = G.bundle + G.gapFold, free = fresh.filter(c => choice[c.key] === undefined); free.forEach(c => folded.add(c.key));
    const extra = c => { folded.delete(c.key); const more = caseHeight(c) + G.gapOpen - bundle; folded.add(c.key); return more; }; let all = cases.length * bundle; for (const c of cases) if (!folded.has(c.key)) all += extra(c), folded.delete(c.key);
    for (const c of free) { const more = extra(c); if (cases.length === 1 || all + more - G.gapOpen <= limit) { folded.delete(c.key); all += more; } }
  }
  /* 只看一案：這一案變成主角；放得下就把子任務一起打開 */
  function roomy() { const c = nodes.get(solo()); if (!c || roomFor === c.key) return; roomFor = c.key; size(); two = G.two; for (const n of c.kids) if (n.kids.length && !open.has(n.key)) { open.add(n.key); if (caseHeight(c) > VH - 60) { open.delete(n.key); break; } } }
  aimMap = () => { if (visible() && !compactMap.matches) { size(); if (solo()) roomy(); else roomFor = ""; fitMap(); } else S.moved = false; };

  // ==================== 重畫（資料、語言、頁面換了）
  let typeRead = false;
  renderMap = () => {
    tipOff(); const none = !getPortfolioProjects().length || workspaceUnreadable; if (!visible()) { stale = true; return; } stale = false;
    if (readType() || !typeRead) typeRead = true; read(); if (none || !cases.length) { S.sel = ""; panel(); clear(); return; }
    roomCheck(); size(); firstFolds(); if (!solo()) roomFor = ""; panel(); 
    if (compactMap.matches) return phone(); if (mapStage.classList.contains("is-phone") || !linesRoot.isConnected) desk();
    const whole = size(); if (solo() && roomFor !== solo()) { roomy(); return fitMap(); } if (!S.moved && !S.sel && S.fitted !== sight(whole)) return fitMap(); arrange("", true);
  };
  let stale = true;
  function clear() { mapStage.className = "map-stage"; mapStage.replaceChildren(); mapStage.removeAttribute("style"); ends.remove(); fade.remove(); linesRoot.remove(); drawnItems.clear(); drawnEnds.clear(); itemsRoot.replaceChildren(); ends.replaceChildren(); L = null; show = new Map(); foot(); }
  function desk() { clear(); mapStage.append(linesRoot, itemsRoot); mapViewport.append(fade, ends); S.fitted = ""; }
  let seenAt = "";
  const resized = () => { if (!visible() || !cases.length || !mapViewport.clientWidth) return; if (compactMap.matches !== mapStage.classList.contains("is-phone")) return renderMap(); if (compactMap.matches) return phoneLines(); if (!L) return; const box = [mapViewport.clientWidth, mapViewport.clientHeight].join(); if (box === seenAt) return; seenAt = box;
    const whole = size(); if (!S.moved && !S.sel && S.fitted !== sight(whole)) fitMap(); else arrange("", true); };
  new ResizeObserver(resized).observe(mapViewport);
  // While the app starts, the room can still grow in the same moment the map is drawn in; the observer has then nothing new to tell.
  const roomCheck = () => requestAnimationFrame(() => { if (L && !compactMap.matches && visible() && mapViewport.clientWidth && (VW !== mapViewport.clientWidth || VH !== mapViewport.clientHeight)) { seenAt = ""; resized(); } });
  document.fonts?.ready.then(() => { widths.clear(); if (visible() && cases.length) renderMap(); });
  addEventListener("appsettings", () => { const was = F; readType(); if (F !== was && visible() && cases.length) { S.fitted = ""; renderMap(); } });
  compactMap.addEventListener("change", () => { S.moved = false; if (visible()) renderMap(); });

  // ==================== 右側詳情：全站共用的面板
  const side = document.createElement("side-panel"); side.className = "v2"; mapView.append(side);
  function panel() {
    const n = nodes.get(S.sel), html = n ? workTimeline.detail(n.isCase ? n.key : n.c.key, n.task?.id || "", { ev: S.ev }) : ""; if (n && !html) S.sel = "";
    mapView.classList.toggle("with", Boolean(html)); side.fill(html, { key: S.sel, closed: () => shut(false) });
    // The phone's sheet carries what ⋯ offers on every list: there is no other place for it on the map.
    const close = html && compactMap.matches && n.task && side.querySelector("header [data-tm-close]"); if (close && !close.parentNode.querySelector("[data-delivery-action=row-menu]") && model().canDo(n.c.data, n.task)) close.insertAdjacentHTML("beforebegin", `<button type="button" class="v-ib" data-delivery-action="row-menu" data-project="${e(n.c.key)}" data-work="${e(n.task.id)}" aria-label="${tx("row.more", { name: n.name })}" aria-haspopup="menu" aria-expanded="false">${ic("more")}</button>`);
  }
  new MutationObserver(() => { if (mapView.hidden && compactMap.matches && S.sel) { S.sel = S.ev = ""; panel(); } }).observe(mapView, { attributes: true, attributeFilter: ["hidden"] }); // a sheet does not stay open over the page it led to
  function openPage(key) { const n = nodes.get(key); if (n) openProjectRoom(n.isCase ? n.key : n.c.key, n.isCase ? "overview" : "board", true, n.task?.id || ""); }
  function select(key, { ev = "", from = "map" } = {}) {
    const n = nodes.get(key); if (!n) return; if (n.s === "cancelled") return openPage(key); // nothing to do to it beside the picture: its own page is where it is read and brought back
    linger(); S.sel = S.focus = key; S.ev = ev; for (let up = n.up; up; up = up.up) up.isCase ? folded.delete(up.key) : open.add(up.key); tipOff(); panel(); if (compactMap.matches) return phone(); arrange("", true); reveal(key); if (from === "panel") side.querySelector("h2")?.focus({ preventScroll: true }); else drawnItems.get(key)?.el.focus({ preventScroll: true });
  }
  // The sheet of the phone lies over the picture: once it is gone, the route it covered stays lit for a second more. Whatever is picked meanwhile takes over at once (light() asks for it first).
  let lingers = 0; const linger = (id = "") => { clearTimeout(lingers); S.after = id; if (id) lingers = setTimeout(() => { S.after = ""; if (compactMap.matches && visible()) light(); }, flowLines.linger); };
  function shut(focus = true) { const key = S.sel; if (!key) return; if (compactMap.matches) linger(S.ev === key + "/|goal" ? key + END : key); S.sel = S.ev = ""; panel(); if (compactMap.matches) { phone(); return mapStage.querySelector(`[data-map="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); } if (!visible()) return; arrange("", true); if (focus) drawnItems.get(key)?.el.focus({ preventScroll: true }); }
  function reveal(key) {
    const n = nodes.get(key), y0 = show.get(key); if (y0 === undefined) return; const y = uiState.y + y0 * uiState.scale, pad = 40; if (y < pad) uiState.y += pad - y; if (y > VH - pad) uiState.y -= y - VH + pad;
    if (!n.isCase) { const x = uiState.x + X(n.depth) * wideOf(uiState.scale), right = uiState.x + L.XE * wideOf(uiState.scale) > edge() + 2 ? edge() - 40 : edge() + 112; if (x > right - 180 * F) uiState.x -= x - right + 180 * F; else if (x < 24) uiState.x += 24 - x; } else if (uiState.x < -20) uiState.x = 0; draw();
  }
  function fold(key) { const n = nodes.get(key); if (!n) return; if (n.isCase) { folded.has(key) ? folded.delete(key) : folded.add(key); choice[key] = folded.has(key); } else open.has(key) ? open.delete(key) : open.add(key); keep(); S.focus = key; if (compactMap.matches) { phone(); return mapStage.querySelector(`[data-map-fold="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); } S.moved = true; arrange(key); drawnItems.get("+" + key)?.el.focus({ preventScroll: true }); }

  // ==================== 下緣：圖例、檢視、縮放。字隨語言換，所以在這裡畫
  const footer = mapView.querySelector(".map-guide"); let footFor = "";
  function foot() {
    const cut = cases.some(c => c.hasCancelled), low = !compactMap.matches && L ? [...L.h].some(([key, h]) => !nodes.get(key)?.isCase && h * cam().scale < 20 * F) : false, now = [i18n.lang, cut, S.names, S.alerts, S.cancelled, low].join();
    const zoom = `${Math.round(cam().scale * 100)}%`; if (now !== footFor) {
      footFor = now; const had = footer.contains(document.activeElement) ? document.activeElement.dataset.action : "", key = (name, label, on, off = "") => `<button type="button" class="map-key" data-action="${name}" aria-pressed="${on}"${off}>${label}</button>`;
      footer.innerHTML = `<div class="map-legend" role="group" aria-label="${t("map.legend")}">${[["late", "state.late"], ["issue", "state.issue"], ["today", "state.today"], ["check", "state.check"], ["supply", "state.supply"], ["waiting", "state.waiting"], ["done", "state.finished"]].map(([kind, word]) => stateWord(kind, t(word), { mark: true })).join("")}<span class="st"><svg class="ico sg" aria-hidden="true"><use href="#i16-goal"/></svg><span>${t("map.goal")}</span></span></div>
        <div class="map-keys">${key("map-alerts", t("tl.alerts"), S.alerts)}${key("map-names", t("map.names"), S.names, low || S.names ? "" : " disabled")}${cut ? key("map-cancelled", t("map.cancelled"), S.cancelled) : ""}</div>
        <div class="map-tools" role="group" aria-label="${t("map.zoom")}"><button type="button" class="ib" data-action="zoom-out" aria-label="${t("map.smaller")}">${ic("minus")}</button><output id="zoom-value"></output><button type="button" class="ib" data-action="zoom-in" aria-label="${t("map.larger")}">${ic("plus")}</button><button type="button" class="lk" data-action="fit">${t("map.fit")}</button></div>`;
      if (had) footer.querySelector(`[data-action="${had}"]`)?.focus({ preventScroll: true });
    }
    const said = footer.querySelector("#zoom-value"); if (said.textContent !== zoom) said.textContent = zoom;
    mapViewport.setAttribute("aria-label", t("nav.map")); mapView.setAttribute("aria-label", t("nav.map"));
  }
  document.addEventListener("click", event => { const name = event.target.closest('[data-action^="map-"]')?.dataset.action, what = { "map-alerts": "alerts", "map-names": "names", "map-cancelled": "cancelled" }[name]; if (!what) return; S[what] = !S[what]; if (what === "cancelled") read(); if (compactMap.matches) { phone(); mapStage.querySelector(`[data-action="${name}"]`)?.focus({ preventScroll: true }); } else arrange("", true); });

  // ==================== 手機：同一張圖直著走。左邊的幹線帶進來，右邊的幹線帶到交付；跟著頁面捲，不縮放也不左右拖
  function phone() {
    const cut = cases.some(c => c.hasCancelled), y = scrollY, key = (name, label, on) => `<button type="button" class="map-key" data-action="${name}" aria-pressed="${on}">${label}</button>`;
    const row = n => { const on = isOpen(n) && n.kids.length > 0, all = [...saidOf(n), ...tailOf(n)], quiet = S.alerts && !important.has(n.s) && !all.length && !(on && n.alertBelow), box = n.light && !n.kids.length && n.s !== "cancelled";
      return `<li class="map-row ${stateLook(n.s)}${quiet ? " quiet" : ""}" data-row="${e(n.key)}" style="--d:${n.depth - 1}">${dotOf(n, box)}<button type="button" class="d-map-open" data-map="${e(n.key)}" data-project="${e(n.c.key)}" data-work="${e(n.task.id)}" data-kind="${n.s}" aria-label="${e(spokenOf(n))}"><strong>${e(n.name)}</strong>${all.length || n.date ? `<span>${words(all)}${n.date ? `<small>${e(n.date)}</small>` : ""}</span>` : ""}</button>${n.kids.length ? chip(n, on) : ""}</li>${on ? n.kids.map(row).join("") : ""}`; };
    const end = c => `<span>${c.figure}<small>${e(c.date)}</small></span>`, look = c => c.paused || c.none ? " is-off" : c.late ? " is-late" : c.today ? " is-today" : c.delivered ? " is-given" : "";
    const block = c => { const on = isOpen(c); return `<section class="map-case${on ? " on" : ""}${look(c)}" data-row="${e(c.key)}"><svg class="flow" aria-hidden="true"></svg><header><button type="button" class="d-map-goal" data-map="${e(c.key)}" data-map-project="${e(c.key)}" aria-label="${e(spokenOf(c))}"><strong>${e(c.name)}</strong>${on ? c.goal && c.goal !== c.name ? `<small>${e(c.goal)}</small>` : "" : `<span class="sts">${c.marks.map(m => stateWord(m.kind, m.count, { mark: true, title: m.text })).join("") || stateWord(c.finished || c.delivered ? "done" : "doing", t(c.delivered ? "state.delivered" : c.finished ? "state.finished" : "status.doing"), { mark: true })}</span>`}${on && c.loose ? stateWord("issue", e(t("state.counted", { name: t("state.issue"), n: c.loose })), { mark: true }) : ""}</button>${on ? "" : `<span class="d-delivery-end${look(c)}"><span>${c.figure}</span></span>`}${solo() ? "" : chip(c, on)}</header>${on ? `${c.kids.length ? `<ul>${c.kids.map(row).join("")}</ul>` : `<div class="map-none"><span>${t("map.noTasks")}</span>${c.active ? `<button type="button" class="v-btn" data-delivery-action="create" data-project="${e(c.key)}" data-work="">${ic("plus", "sm")}${t("do.addTask")}</button>` : ""}</div>`}<footer><button type="button" class="d-delivery-end${look(c)}" data-map="${e(c.key)}" data-map-end data-delivery-date="${e(c.day || "")}" aria-label="${e([c.name, t(c.delivered ? "tl.delivered" : "tl.delivery"), c.figure.replace(/<[^>]*>/g, ""), c.date].filter(Boolean).join(t("list.comma")))}">${end(c)}${ic("goal")}</button></footer>` : ""}</section>`; };
    if (!mapStage.classList.contains("is-phone")) clear(); mapStage.className = "map-stage is-phone"; mapStage.removeAttribute("style");
    mapStage.innerHTML = `<div class="map-keys">${key("map-alerts", t("tl.alerts"), S.alerts)}${cut ? key("map-cancelled", t("map.cancelled"), S.cancelled) : ""}<button type="button" class="map-key" data-m-action="help">${t("mob.help")}</button></div>${shown().map(block).join("")}`; phoneLines(); if (scrollY !== y) scrollTo({ top: y, behavior: "instant" });
  }
  function phoneLines() {
    if (!mapStage.classList.contains("is-phone")) return;
    startSegs(); let phoneAt = 0;
    for (const box of mapStage.querySelectorAll(".map-case")) {
      phoneAt++;
      const c = nodes.get(box.dataset.row), R = box.getBoundingClientRect(), svg = box.querySelector("svg.flow"), xL = 16, xR = R.width - 24, out = [], from = segs.length, dot = (r, d, cls) => out.push([r, `<path class="${cls}" d="${d}"/>`]), ramp = c?.paused ? "" : "m" + phoneAt, mid = el => { const r = el.getBoundingClientRect(); return r.top - R.top + r.height / 2; }; if (!c || !R.width) continue;
      svg.setAttribute("viewBox", `0 0 ${R.width} ${R.height}`); svg.style.height = R.height + "px";
      if (!box.classList.contains("on")) { const y = R.height - 19, kids = c.kids, n = kids.length, step = n > 1 ? Math.min(5, 15 / (n - 1)) * 1.4 : 0; kids.forEach((kid, i) => { const yi = y + (i - (n - 1) / 2) * step, cls = into(kid); seg(c, "kid", cls + " thin", `M${xL} ${N(y)}${bend(xL, y, xL + 40, yi)}`, kid); seg(c, "kid", outOf(kid) + " thin", `M${xL + 40} ${N(yi)}H${xL + 56}${bend(xL + 56, yi, xL + 96, y)}`, kid); if (cls === "u") dot(9, kid.red ? triangle(xL + 40, yi, 2.4) : triangle(xL + 50, yi, 2.2), "dt k-late"); if (!kid.red && !["queue", "cancelled"].includes(kid.s)) dot(8, circle(xL + 40, yi, 2), "dt " + stateLook(kid.s) + (kid.s === "waiting" ? " o" : "")); });
        seg(c, "stem", (n ? c.delivered ? "d" : "p" : "to") + " stem", `M${n ? xL + 96 : xL} ${N(y)}H${N(xR - 7)}`, null, n ? ramp : ""); dot(9, `M${N(xR)} ${N(y - 5.5)}l5.5 5.5-5.5 5.5-5.5-5.5Z`, "goal" + (c.late ? " k-late" : c.delivered ? " k-done" : "")); }
      else { const head = box.querySelector("header"), y0 = mid(head) + head.offsetHeight / 2 + 5, yE = mid(box.querySelector("footer .ico")) - 8; dot(9, circle(xL, y0, 3.5), "src"); if (!c.kids.length) seg(c, "stem", "to", `M${xL} ${N(y0 + 4)}V${N(yE - 4)}Q${xL} ${N(yE + 8)} ${xL + 12} ${N(yE + 8)}H${N(xR - 8)}`);
        for (const li of box.querySelectorAll(".map-row")) { const n = nodes.get(li.dataset.row), y = mid(li), d = n.depth - 1, x = xL + 24 + d * 22, from = d ? x - 22 : xL, top = d ? mid(box.querySelector(`[data-row="${CSS.escape(n.up.key)}"]`)) + 11 : y0 + 4, cls = into(n), gap = quietKinds.has(n.s) && n.s !== "done" ? 4 : 9; seg(n, "in", cls === "x" || cls === "d" ? "p" : cls, `M${from} ${N(top)}V${N(y - 12)}Q${from} ${N(y)} ${from + 12} ${N(y)}H${N(x - gap)}`); if (n.s === "cancelled" || isOpen(n) && n.kids.length) continue;
          const cp = li.querySelector(".map-fold > span"), right = el => { const g = document.createRange(); g.selectNodeContents(el); return g.getBoundingClientRect().right - R.left; }, a = cp ? cp.getBoundingClientRect().right - R.left + 5 : Math.max(...[...li.querySelectorAll("strong, .st, small")].map(right)) + 8, oc = outOf(n); if (a < xR - 14) seg(n, "out", "f", `M${N(a)} ${N(y)}H${N(xR - 12)}Q${N(xR)} ${N(y)} ${N(xR)} ${N(y + 12)}V${N(yE)}`, null, ramp); if (oc !== "f") seg(n, "out", oc, `M${N(a)} ${N(y)}H${N(xR - 14)}`); } }
      const yG = box.classList.contains("on") ? mid(box.querySelector("footer .ico")) - 8 : R.height - 19; // the light gathers where the lines run down together, not in the names' own lines: so the ramp runs at a slant
      flowLines.draw(svg, segs.slice(from), out.sort((a, b) => a[0] - b[0]).map(item => item[1]).join(""), ramp ? flowLines.ramp(ramp, box.classList.contains("on") ? [xR - 80, yG - 80, xR, yG] : [xR - 110, yG, xR - 7, yG], .85) : "");
    }
    light(true); flowLines.again("map");
  }

  // ==================== 按、拖、縮放、鍵盤
  let suppress = 0, pressed = null; // what the last press on the picture opened: the panel may come up under the finger, and the second press of a double press is not for it
  mapView.addEventListener("click", event => { if (!pressed || performance.now() - pressed.at > 400 || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 24 || !event.target.closest("side-panel")) return; event.preventDefault(); event.stopPropagation(); }, true);
  mapView.addEventListener("click", event => {
    const on = name => event.target.closest(`[data-${name}]`); let el;
    if (on("tm-close")) return shut(); if (el = on("tm-pick")) { const key = el.dataset.tmPick; return nodes.has(key) ? select(key, { from: "panel" }) : undefined; } if (el = on("tm-ev")) { S.ev = S.ev === el.dataset.tmEv ? "" : el.dataset.tmEv; return panel(); }
    if (event.target.closest("side-panel, .map-guide, .map-empty, [data-delivery-action], [data-action], [data-m-action]") || event.target.closest(".d-tree-check-hit")) return;
    if (el = on("map-fold")) return fold(el.dataset.mapFold); if (el = on("map")) { pressed = event.detail ? { at: performance.now(), x: event.clientX, y: event.clientY, end: el.matches("[data-map-end]") ? el.dataset.map : "" } : null; return select(el.dataset.map, { ev: el.matches("[data-map-end]") && el.dataset.deliveryDate ? el.dataset.map + "/|goal" : "" }); } if (S.sel && !compactMap.matches) shut();
  });
  mapView.addEventListener("dblclick", event => { if (compactMap.matches) return; if (pressed?.end && performance.now() - pressed.at < 600) return openProjectRoom(pressed.end, "timeline"); if (event.target.closest("side-panel, .map-guide, .map-fold, .d-tree-check-hit")) return; const el = event.target.closest("[data-map]"); if (!el) return; openPage(el.dataset.map); });
  mapViewport.addEventListener("pointerover", event => { if (compactMap.matches || event.pointerType === "touch" || !flowLines.fine.matches) return; const el = pointers.size ? null : event.target.closest?.("[data-map]"), key = el ? el.dataset.map + (el.matches("[data-map-end]") ? END : "") : ""; if (key !== S.over) { S.over = key; tip(key); } point(key); });
  mapViewport.addEventListener("pointerleave", () => { S.over = ""; tipOff(); point(""); });
  // The keyboard says the same as the mouse, on the phone's map too. A finger or a click leaves no such focus: what it picked is lit.
  mapView.addEventListener("focusin", event => { const el = event.target.closest(".map-viewport [data-map]"), key = el && event.target.matches(":focus-visible") ? el.dataset.map + (el.matches("[data-map-end]") ? END : "") : ""; if (key === S.keyed) return; S.keyed = key; if (L || compactMap.matches) light(); });

  const pointers = new Map(); let pan = null, pinch = null, moved = false;
  const pair = () => { const [a, b] = [...pointers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }; };
  function rebase() {
    pan = pinch = null;
    if (pointers.size >= 2) { const center = pair(); pinch = { distance: Math.max(1, center.distance), scale: uiState.scale, x: (center.x - uiState.x) / wideOf(uiState.scale), y: (center.y - uiState.y) / uiState.scale }; moved = true; }
    else if (pointers.size === 1) pan = { ...pointers.values().next().value, mapX: uiState.x, mapY: uiState.y };
    uiState.dragging = pointers.size > 0 && moved; mapViewport.classList.toggle("is-panning", uiState.dragging);
  }
  function reset() { if (moved) suppress = performance.now() + 700; pointers.clear(); pan = pinch = null; moved = false; uiState.dragging = false; mapViewport.classList.remove("is-panning"); }
  mapViewport.addEventListener("pointerdown", event => {
    if (compactMap.matches || event.pointerType === "mouse" && event.button !== 0) return; takeOver();
    if (!pointers.size) { moved = false; suppress = 0; } pointers.set(event.pointerId, mapPoint(event.clientX, event.clientY)); rebase();
  });
  mapViewport.addEventListener("pointermove", event => {
    const pointer = pointers.get(event.pointerId); if (!pointer) return; if (event.pointerType === "mouse" && event.isTrusted && !event.buttons) return reset(); Object.assign(pointer, mapPoint(event.clientX, event.clientY));
    if (pinch && pointers.size >= 2) { const center = pair(); uiState.scale = Math.min(1.6, Math.max(minMapScale(), pinch.scale * center.distance / pinch.distance)); uiState.x = center.x - pinch.x * wideOf(uiState.scale); uiState.y = center.y - pinch.y * uiState.scale; }
    else if (pan) { const dx = pointer.x - pan.x, dy = pointer.y - pan.y; if (!moved && Math.hypot(dx, dy) < (event.pointerType === "mouse" ? 4 : 6)) return; if (!moved) { moved = true; S.over = ""; tipOff(); point("", true); } uiState.x = pan.mapX + dx; uiState.y = pan.mapY + dy; } else return;
    if (event.isTrusted && !mapViewport.hasPointerCapture(event.pointerId)) mapViewport.setPointerCapture(event.pointerId); // only once it is a drag: a press stays a press on what is under it
    if (event.cancelable) event.preventDefault(); S.moved = true; uiState.dragging = true; mapViewport.classList.add("is-panning"); soon();
  });
  const lift = event => { if (!pointers.delete(event.pointerId)) return; if (moved) suppress = performance.now() + 700; rebase(); if (!pointers.size) uiState.dragging = false; };
  mapViewport.addEventListener("pointerup", lift); mapViewport.addEventListener("pointercancel", lift); addEventListener("pointerup", lift);
  mapViewport.addEventListener("click", event => { if (event.detail > 0 && (moved && pointers.size || performance.now() < suppress)) { suppress = 0; event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  // Safari sends GestureEvents besides pointer events: its page zoom is cancelled here only.
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) mapViewport.addEventListener(type, event => { if (!compactMap.matches) event.preventDefault(); }, { passive: false });
  mapViewport.addEventListener("touchmove", event => { if (!compactMap.matches && event.touches.length > 1 && event.cancelable) event.preventDefault(); }, { passive: false });
  addEventListener("blur", reset); addEventListener("resize", reset); document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });
  mapViewport.addEventListener("wheel", event => { if (compactMap.matches) return; event.preventDefault(); if (L) takeOver(); const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? mapViewport.clientHeight : 1; setZoomAt(uiState.scale * Math.exp(-event.deltaY * unit * .0016), event.clientX, event.clientY, true); }, { passive: false });
  mapViewport.addEventListener("scroll", () => { if (!compactMap.matches) mapViewport.scrollLeft = mapViewport.scrollTop = 0; }); // the clipped canvas is never scrolled: it is moved

  /* Tab 進圖一次；上下是同一層前後，左右是父子；Enter 詳情，再按一次進到詳情裡；空白鍵勾簡單子任務 */
  mapViewport.addEventListener("focus", () => { if (!compactMap.matches && L && mapViewport.matches(":focus-visible")) go(S.focus && L.y.has(S.focus) ? S.focus : shown()[0]?.key); });
  function go(key) { if (!key) return; S.focus = key; if (S.sel) return select(key); reveal(key); drawnItems.get(key)?.el.focus({ preventScroll: true }); S.keyed = key; light(); tip(key); }
  mapViewport.addEventListener("focusout", event => { if (!mapViewport.contains(event.relatedTarget)) { S.keyed = ""; tipOff(); if (L || compactMap.matches) light(); } });
  mapViewport.addEventListener("keydown", event => {
    if (compactMap.matches || !L || event.metaKey || event.ctrlKey || event.altKey) return; if (event.key === "Tab" && event.shiftKey && event.target !== mapViewport) { mapViewport.tabIndex = -1; setTimeout(() => { mapViewport.tabIndex = 0; }); return; }
    const here = event.target.closest("[data-map], [data-map-fold]"), key = here?.dataset.map || here?.dataset.mapFold || S.focus, n = nodes.get(key), level = [...L.y.keys()].filter(id => nodes.get(id).depth === (n?.depth || 0)).sort((a, b) => L.y.get(a) - L.y.get(b)), i = level.indexOf(key);
    const press = { ArrowDown: () => go(i < 0 ? level[0] : level[i + 1]), ArrowUp: () => go(level[i - 1]), Home: () => go(level[0]), End: () => go(level.at(-1)),
      ArrowRight: () => { if (!n?.kids.length) return; if (!isOpen(n)) return fold(key); go(n.kids[0].key); }, ArrowLeft: () => { if (n && !n.isCase && n.kids.length && isOpen(n)) return fold(key); if (n?.isCase) { if (isOpen(n) && !solo()) fold(key); return; } go(n?.up?.key); },
      Enter: () => { if (event.target.matches("button")) return false; if (n) S.sel === key ? side.querySelector("h2")?.focus() : select(key); }, " ": () => { if (event.target.matches("button, input")) return false; if (n?.light && !n.kids.length) drawnItems.get(key)?.el.querySelector("input")?.click(); } }[event.key];
    if (press && press() !== false) { event.preventDefault(); event.stopPropagation(); }
  });
  document.addEventListener("keydown", event => { if (event.key !== "Escape" || !S.sel || event.defaultPrevented || !visible() || compactMap.matches || document.querySelector("dialog[open], .d-row-pop:not([hidden])") || openPanelName()) return; event.preventDefault(); shut(); });
  mapViewport.tabIndex = 0; mapViewport.setAttribute("role", "tree"); mapStage.setAttribute("role", "presentation");

  return { S, open, folded, select, shut, fold, words: () => ({ nodes, cases }), at: () => ({ L, G, show, F, tight }), wideOf, still: () => running || gliding ? new Promise(done => resting.push(done)) : Promise.resolve(),
    left() { linger(); if (S.sel) { S.sel = S.ev = ""; panel(); } S.over = S.keyed = ""; tipOff(); point("", true); }, shown() { if (stale) renderMap(); }, whole() { if (S.sel) { S.sel = S.ev = ""; panel(); } S.moved = false; if (visible()) fitMap(spot()); },
    blank: `<svg class="flow map-blank" viewBox="0 0 460 80" aria-hidden="true"><path class="src" d="${circle(8, 40, 4)}"/><path class="to" d="M14 40C90 40 70 12 150 12H310C390 12 370 40 440 40M14 40H440M14 40C90 40 70 68 150 68H310C390 68 370 40 440 40"/><path class="goal" d="M448 32.5 455.5 40 448 47.5 440.5 40Z"/></svg>`, strands: () => strands };
})();
renderTopology = () => { updatePortfolioSummary(); renderMap(); };
