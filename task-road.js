/* 任務頁的線（design/v3/spec-task.md 第 2、3、8 節）。先排版，再量位置畫線；這裡不決定任何內容，只讀 delivery.js 寫在元素上的屬性：
   .road        data-hub 起點的狀況、data-icon 起點的記號、data-whole 整件走完（d）或取消（x）
   .g           data-in／data-out 整組進來與出去的線；收起時 data-bits="進,出,狀況;…"
   .tr .lead0   data-in／data-out 這一股的線，--lv 第幾層
   每一段線寫明是誰的（data-task、data-delivery、data-part），漸層、亮起、開場都是 flow.js 那一套，和拓樸圖一樣。
   線的類別在 lang.css：u 通往逾期、d 走完、w 在別人手上、f 還沒走到、x 取消、to 沒有內容。
   桌機起點（.self）與終點（.fin）捲動時停在畫面上，只有接到它們的那幾條跟著重畫。窄到一欄時（手機）改成直著走，沒有東西停住。 */
const taskRoad = (() => {
  const bend = (x1, y1, x2, y2) => Math.abs(y1 - y2) < .75 ? `H${x2.toFixed(1)}` : `C${(x1 + (x2 - x1) * .6).toFixed(1)} ${y1.toFixed(1)} ${(x1 + (x2 - x1) * .4).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  /* 一段線：own 是誰的（row:列、g:組、self 起點、end 終點、ent: 空的入口、next 接下去的），part 是哪一段（in 來的路、out 往交付、stem 進菱形）。沒有取消的 out 與 stem 用漸層 */
  const seg = (list, own, part, cls, d, plain = false) => { const n = list.filter(one => one.own === own && one.part === part).length, task = own.startsWith("row:") ? own.slice(4) : road.dataset.task; list.push({ key: `${own}|${part}${n}`, own, part, cls, d, task, delivery: road.dataset.delivery, ramp: !plain && part !== "in" && /^[fd]( |$)/.test(cls) && !/thin/.test(cls) ? "road" : "" }); };
  const range = document.createRange(), $$ = (root, find) => [...root.querySelectorAll(find)];
  let road = null, moving = null, frame = 0, size = "", watch = null, still = [], live = [], dots = "", ramps = "";

  function measure() {
    const zero = road.getBoundingClientRect(), scale = zero.width / road.offsetWidth || 1; // the size of the text (設定) may be a zoom of the whole
    const box = el => { const r = el.getBoundingClientRect(); return { l: (r.left - zero.left) / scale, r: (r.right - zero.left) / scale, t: (r.top - zero.top) / scale, b: (r.bottom - zero.top) / scale, y: ((r.top + r.bottom) / 2 - zero.top) / scale }; };
    const textEnd = el => { range.selectNodeContents(el.querySelector(":scope > strong") || el); // the words themselves: a name that has a line of its own is as wide as the row
      return Math.min((range.getBoundingClientRect().right - zero.left) / scale, box(el).r); };
    const textStart = el => { range.selectNodeContents(el); return (range.getBoundingClientRect().left - zero.left) / scale; };
    return { box, textEnd, textStart, w: road.offsetWidth, h: road.offsetHeight };
  }
  const level = row => Number(row.style.getPropertyValue("--lv")) || 0, isLead = row => row.classList.contains("lead0"), idOf = row => row.dataset.strand;
  const seen = el => el.offsetWidth > 0;

  function draw() {
    if (!road?.isConnected) return;
    const m = measure(), upright = getComputedStyle(road).display !== "grid";
    if (!m.w) return;
    road.querySelector(".flow").setAttribute("viewBox", `0 0 ${m.w} ${m.h}`); size = `${m.w}x${m.h}`; moving = null;
    waitForRows();
    if (upright) { live = []; still = phone(m); return paint(); }
    // What else is known gives way whole, never as two letters and three dots.
    for (const facts of $$(road, ".tr .fx")) { facts.classList.remove("no"); if (facts.scrollWidth > facts.clientWidth && facts.clientWidth < 54) facts.classList.add("no"); }
    const out = [], put = (...args) => seg(out, ...args), { box, textEnd, textStart } = m; dots = ""; const col = box(road.querySelector(".gs")), hx = box(road.querySelector(".self")).r + 14, end = box(road.querySelector(".ring")).l - 12;
    const split = col.l - Math.min(34, (col.l - hx) * .42), join = col.r + Math.min(34, (end - col.r) * .42), joins = [], entries = [];
    const spine = row => isLead(row) ? box(row).t + 40 : box(row.querySelector(".pt")).y;
    for (const entry of $$(road, ".ent")) { const e = box(entry), b = box(entry.querySelector("button")); entries.push({ l: b.l, r: b.r, y: e.y }); }
    for (const group of $$(road, ".g")) {
      const id = group.dataset.group, go = group.dataset.out, rows = $$(group, ".tr, .lead0"), head = box(group.querySelector("header"));
      if (group.classList.contains("shut")) {
        const y = head.y, x0 = col.l + 20, bits = (group.dataset.bits || "").split(";").filter(Boolean).map(bit => bit.split(",")), step = bits.length > 1 ? Math.min(5, 20 / (bits.length - 1)) : 0;
        joins.push({ id, cls: group.dataset.in, to: [col.l - 6, y] });
        bits.forEach(([a, b, k], i) => { const yi = y + (i - (bits.length - 1) / 2) * step; put("g:" + id, "in", a + " thin", `M${x0} ${y}${bend(x0, y, x0 + 28, yi)}`); put("g:" + id, "out", b + " thin", `M${x0 + 28} ${yi}${bend(x0 + 28, yi, x0 + 60, y)}`); dots += `<circle class="dt k-${k}" cx="${x0 + 28}" cy="${yi}" r="2"/>`; });
        const from = Math.max(...$$(group, "header > *").filter(seen).map(el => box(el).r)) + 10;
        if (from < join - 4) put("g:" + id, "out", go, `M${from} ${y}H${join}`); joins.push({ id, cls: go, from: [join, y] });
        continue;
      }
      const tops = rows.filter(row => !level(row)); if (!tops.length) continue;
      const ys = tops.map(spine), lead = tops.find(isLead), gather = (ys[0] + ys.at(-1)) / 2, part = lead ? spine(lead) : gather;
      joins.push({ id, cls: group.dataset.in, to: [split, part] });
      let on = false;
      for (const row of rows) {
        const lv = level(row), y = spine(row), pt = box(row.querySelector(".pt")), a = row.dataset.in, b = row.dataset.out, rid = idOf(row), lead0 = isLead(row), fold = row.querySelector("button.fd"), small = /k-(queue|doing)/.test(row.className) && !row.querySelector(".pt input");
        const near = pt.l + (fold ? -23 : small ? 6 : 1);
        if (lv) {
          const up = rows.slice(0, rows.indexOf(row)).findLast(other => level(other) < lv), p = box(up.querySelector(".pt")), px = (p.l + p.r) / 2;
          put("row:" + rid, "in", a + " thin", `M${px} ${spine(up) + (isLead(up) ? 12 : 9)}V${y - 10}Q${px} ${y} ${px + 10} ${y}H${near}`);
        } else put("row:" + rid, "in", a, `M${split} ${part}${bend(split, part, Math.min(col.l + 10, near - 1), y)}H${near}`);
        if (row.classList.contains("k-cancel")) continue;
        on = true;
        const past = b === "d" ? "d past" : b, level0 = el => seen(el) && Math.abs(box(el).y - y) < 14, keys = lead0 ? box(row.querySelector(".b")) : null, under = lead0 && keys.t > box(row).t + 60;
        let from, to, tail;
        if (lead0) { from = pt.r + 1; to = under ? col.r : keys.l - 8; tail = under ? col.r - 1 : keys.r + 3; }
        else {
          from = Math.max(textEnd(row.querySelector(".nm")), ...$$(row, ".st, .fx").filter(el => el.textContent && level0(el) && !el.classList.contains("no")).map(textEnd)) + 10; // the name always: written on two lines its middle is lower than the point
          const stops = $$(row, ".act, .du, .ib, .d-done").filter(el => level0(el) && (!el.classList.contains("du") || el.textContent)); // where the line has to stop
          to = Math.min(box(row).r, ...stops.map(el => el.classList.contains("du") ? textStart(el) : box(el).l)) - 10; tail = box(row).r - 1;
        }
        if (to - from > 18) put("row:" + rid, "out", past, `M${from} ${y}H${to}`);
        put("row:" + rid, "out", past, `M${tail} ${y}H${col.r}${bend(col.r, y, join, gather)}`);
      }
      if (on) joins.push({ id, cls: go, from: [join, gather] });
    }
    still = out; const goal = box(road.querySelector(".dia > .ico")).l - 1; ramps = flowLines.ramp("road", [join, 0, goal, 0], (end - join) / (goal - join));
    moving = { hx, end, col, joins, entries, h: m.h, bare: !joins.length && !entries.length };
    follow();
  }
  // The start and the end stay in view while the middle goes by, so only what leads to them is measured and drawn again.
  function follow() {
    if (!moving || !road.isConnected) return;
    const { box, textEnd } = measure(), { hx, end, col, joins, entries, h, bare } = moving, whole = road.dataset.whole, title = road.querySelector("h1"), ring = box(road.querySelector(".ring")), out = [], put = (...args) => seg(out, ...args);
    const hy = Math.min(Math.max(box(title).y, 20), h - 20), ex = ring.l, ey = ring.t, tw = textEnd(title), ups = $$(road, ".upr");
    for (const up of ups) {
      const cls = up.dataset.in, y = box(up.querySelector(".pt")).y, x = Math.max(...$$(up, ".nm, .st").filter(el => box(el).t < y && box(el).b > y).map(textEnd)) + 10;
      put("self", "in", cls, x < hx - 22 ? `M${x} ${y}H${hx - 16}Q${hx} ${y} ${hx} ${y + 16}V${hy - 9}` : `M${hx} ${y}V${hy - 9}`);
    }
    if (!ups.length) put("self", "in", whole || "f", `M${Math.min(tw + 12, hx - 20)} ${hy}H${hx - 9}`); else if (tw + 12 < hx - 14) put("self", "in", "f", `M${tw + 12} ${hy}H${hx - 9}`);
    for (const [i, e] of entries.entries()) { put("ent:" + i, "in", "to", `M${hx + 9} ${hy}${bend(hx + 9, hy, col.l, e.y)}H${e.l}`); put("ent:" + i, "out", "to", `M${e.r} ${e.y}H${col.r}${bend(col.r, e.y, end, ey)}`); }
    for (const j of joins) j.to ? put("g:" + j.id, "in", j.cls, `M${hx + 9} ${hy}${bend(hx + 9, hy, ...j.to)}`) : put("g:" + j.id, "out", j.cls, `M${j.from[0]} ${j.from[1]}${bend(...j.from, end, ey)}`);
    if (bare) put("end", "out", whole || "f", `M${hx + 9} ${hy}${bend(hx + 9, hy, end, ey)}`);
    put("end", "stem", (whole || "f") + " stem", `M${ex + 12} ${ey}H${box(road.querySelector(".dia")).l - 11}`);
    for (const next of $$(road, ".nx button")) { const y = box(next).y; put("next", "next", "f thin", `M${ex} ${ey + 11}V${y - 8}Q${ex} ${y} ${ex + 8} ${y}`); }
    live = out; paint(`<circle cx="${hx}" cy="${hy}" r="12" class="hub"/><svg x="${hx - 11}" y="${hy - 11}" width="22" height="22" viewBox="0 0 16 16" class="hubm k-${road.dataset.hub}"><use href="#i16-${road.dataset.icon}"/></svg>`);
  }
  const svgOf = () => road?.querySelector(":scope > .flow");
  function paint(top = "") { flowLines.draw(svgOf(), [...still, ...live], dots + top, ramps); show(true); flowLines.again("task"); }
  // 開場時列還在往上浮：先照現在的位置畫，浮完再量一次
  let rising = null; function waitForRows() { if (rising) return; const list = $$(road, ".tr, .lead0").flatMap(row => row.getAnimations()).filter(one => one.playState === "running" && one.effect.getKeyframes().some(frame => frame.translate !== undefined)); if (list.length) rising = Promise.allSettled(list.map(one => one.finished)).then(() => { rising = null; soon(draw); }); }

  // ==================== 亮起：滑鼠指著、鍵盤焦點停在、或更多操作開著的那一股，它到交付的整條路；指著收起的一組＝整組；指著完成或交付＝每一條進來的路
  let hot = "", keyed = "", picked = "";
  function show(calm = false) {
    const svg = svgOf(); if (!svg) return; const id = hot || keyed || picked, all = [...still, ...live], up = [], down = [], take = (list, own, ...parts) => { for (const one of all) if (one.own === own && parts.includes(one.part)) list.push(one.el); }; let known = false;
    if (id === "goal") { known = true; for (const one of all) if (["out", "stem"].includes(one.part)) down.push(one.el); }
    else if (id) {
      const row = id.startsWith("row:") ? $$(road, "[data-strand]").find(el => "row:" + idOf(el) === id) : null, group = row ? row.closest(".g") : $$(road, ".g").find(el => "g:" + el.dataset.group === id); known = Boolean(row || group);
      if (known) take(up, "self", "in"); if (group) take(up, "g:" + group.dataset.group, "in");
      if (row) { const rows = $$(group, "[data-strand]"); let lv = level(row); take(up, id, "in"); for (const over of rows.slice(0, rows.indexOf(row)).reverse()) if (level(over) < lv) { lv = level(over); take(up, "row:" + idOf(over), "in"); } take(down, id, "out"); }
      if (group && !row?.classList.contains("k-cancel")) take(down, "g:" + group.dataset.group, "out");
      if (known && !row?.classList.contains("k-cancel")) take(down, "end", "out", "stem");
    }
    flowLines.light(svg, up, down, calm); road.querySelector(".dia")?.classList.toggle("lift", known && down.length > 0);
  }
  const point = flowLines.pointer(id => { hot = id; show(); });
  const under = target => { const at = target.closest?.(".road [data-strand], .road .g.shut > header, .road :is(.ring, .dia)"); return !at || !road?.contains(at) ? "" : at.dataset.strand !== undefined ? "row:" + idOf(at) : at.localName === "header" ? "g:" + at.parentElement.dataset.group : "goal"; };
  /* 開場：從這件任務出發，經過每一股匯進「完成這項」，最後到交付 */
  flowLines.plan("task", () => {
    if (!road?.isConnected || !road.offsetWidth || !still.length && !live.length) return null; const lines = [], spots = [], ends = [], down = !moving, on = el => { const box = el.getBoundingClientRect(); return box.bottom > 0 && box.top < innerHeight; }, all = [...still, ...live], of = (own, part) => all.filter(one => one.own === own && one.part === part);
    const add = (one, at) => { const len = one.el.getTotalLength(); if (on(one.el)) lines.push({ el: one.el, at, len, down: down && one.part === "in" }); return at + len; }, x0 = one => one.el.getPointAtLength(0).x, spot = (el, at) => { if (el && on(el)) spots.push({ el, at }); }, after = (list, from) => list.reduce((most, one) => Math.max(most, add(one, from + Math.max(0, x0(one) - x0(list[0])))), from);
    const hub = Math.max(0, ...of("self", "in").map(one => add(one, 0))); for (const el of $$(svgOf(), ".hub, .hubm")) spot(el, hub); let join = hub;
    for (const group of $$(road, ".g")) {
      const own = "g:" + group.dataset.group, shut = group.classList.contains("shut"), ins = of(own, "in"), outs = of(own, "out"), first = ins.filter(one => !/thin/.test(one.cls)), bits = ins.filter(one => /thin/.test(one.cls)); let to = Math.max(hub, ...first.map(one => add(one, hub)));
      if (shut) { if (bits.length) to = Math.max(...bits.map(one => add(one, to))); spot(group.querySelector("header"), to); join = Math.max(join, after(outs, to)); continue; }
      const seen = []; let most = to;
      for (const row of $$(group, "[data-strand]")) { const lv = level(row), up = seen.findLast(one => one.lv < lv), from = up ? up.at : to, at = Math.max(from, ...of("row:" + idOf(row), "in").map(one => add(one, from))); seen.push({ lv, at }); spot(row, at); most = Math.max(most, after(of("row:" + idOf(row), "out"), at + 14)); }
      join = Math.max(join, after(outs, most));
    }
    $$(road, ".ent").forEach((el, i) => { const at = Math.max(hub, ...of("ent:" + i, "in").map(one => add(one, hub))); spot(el, at); join = Math.max(join, after(of("ent:" + i, "out"), at + 14)); });
    join = Math.max(join, after(of("end", "out"), join)); spot(road.querySelector(".end0 .ring") || road.querySelector(".ring"), join); for (const el of $$(svgOf(), ".flow-marks > .dt")) spot(el, hub + 60);
    const goal = after(of("end", "stem"), join + 22), dia = road.querySelector(".dia"); for (const one of of("next", "next")) add(one, join); spot(road.querySelector(".nx"), join + 30); if (dia && on(dia)) ends.push({ el: dia, icon: dia.querySelector(".gm"), at: goal });
    return { lines, spots, ends };
  });
  // One column: the same road going down. The left line brings one in, the right one takes one to 完成這項 and the delivery.
  function phone({ box, textEnd, w }) {
    const out = [], put = (...args) => seg(out, ...args), xL = 24, xR = w - 24, y0 = box(road.querySelector(".self")).b + 4, yE = box(road.querySelector(".r0")).y, rows = $$(road, ".tr, .lead0"), whole = road.dataset.whole;
    dots = `<circle class="src" cx="${xL}" cy="${y0}" r="4"/>`; const yG = box(road.querySelector(".dia > .ico")).y - 9; ramps = flowLines.ramp("road", [xR - 80, yG - 80, xR, yG], .85); // at a slant, as on the map: the names' own lines stay quiet
    for (const row of rows) {
      const pt = box(row.querySelector(".pt")), lv = level(row), lead = isLead(row), y = lead ? box(row).t + 46 : pt.y, x = (pt.l + pt.r) / 2, a = row.dataset.in, b = row.dataset.out, up = lv && rows.slice(0, rows.indexOf(row)).findLast(other => level(other) < lv), from = up ? (box(up.querySelector(".pt")).l + box(up.querySelector(".pt")).r) / 2 : xL;
      const own = "row:" + idOf(row); put(own, "in", a === "u" ? "u" : whole === "x" || a === "x" ? "x" : "", `M${from} ${up ? box(up.querySelector(".pt")).y + 10 : y0 + 5}V${y - 12}Q${from} ${y} ${from + 8} ${y}H${Math.max(from + 8, x - (row.querySelector("button.fd") ? 27 : row.querySelector(".pt input") ? 11 : 9))}`);
      if (b === "x") continue;
      const last = lead ? x + 12 : textEnd(row.querySelector(".nm")) + 8, tools = row.querySelector(".d-done"), edge = xR - 12;
      if (!tools && edge - last > 10) put(own, "out", b === "d" ? "d past" : b, `M${last} ${y}H${edge}`, true);
      put(own, "out", "f", `M${edge} ${y}Q${xR} ${y} ${xR} ${y + 12}V${yE - 10}`);
    }
    for (const group of $$(road, ".g.shut")) {
      const a = box(group.querySelector("header")), y = a.y, x0 = a.l + 24, bits = (group.dataset.bits || "").split(";").filter(Boolean).map(bit => bit.split(",")), step = bits.length > 1 ? Math.min(5, 18 / (bits.length - 1)) : 0;
      const own = "g:" + group.dataset.group; put(own, "in", "", `M${xL} ${y0 + 5}V${y - 12}Q${xL} ${y} ${xL + 6} ${y}`);
      bits.forEach(([, b], i) => { const yi = y + (i - (bits.length - 1) / 2) * step; put(own, "out", b + " thin", `M${x0} ${y}${bend(x0, y, x0 + 20, yi)}${bend(x0 + 20, yi, x0 + 44, y)}`); });
    }
    for (const [i, entry] of $$(road, ".ent").entries()) { const y = box(entry).y, b = box(entry.querySelector("button")); put("ent:" + i, "in", "to", `M${xL} ${y0 + 5}V${y - 12}Q${xL} ${y} ${xL + 12} ${y}H${b.l}`); if (b.r < xR - 16) put("ent:" + i, "out", "to", `M${b.r} ${y}H${xR - 12}Q${xR} ${y} ${xR} ${y + 12}V${yE - 10}`); }
    put("end", "stem", (whole || "f") + " stem", `M${xR} ${yE + 10}V${yG}`);
    return out;
  }
  let menus = null; // the strand whose ⋯ is open is the one picked here: on a finger that is the only one there is
  const soon = work => { cancelAnimationFrame(frame); frame = requestAnimationFrame(work); };
  // Called when the page has been put together. The rest of the drawing of the page may still take something out of it (read-only), so the lines wait for that, not for the next frame.
  function mount(element) {
    road = element; moving = null; hot = keyed = picked = ""; still = []; live = []; if (!road) return;
    queueMicrotask(draw);
    watch ||= new ResizeObserver(() => { if (road?.isConnected && size !== `${road.offsetWidth}x${road.offsetHeight}`) draw(); });
    watch.disconnect(); watch.observe(road); menus ||= new MutationObserver(() => { const id = road?.isConnected ? under(road.querySelector('[data-strand] [aria-haspopup="menu"][aria-expanded="true"]') || road) : ""; if (id !== picked) { picked = id; show(); } });
    menus.disconnect(); menus.observe(road, { subtree: true, attributes: true, attributeFilter: ["aria-expanded"] });
  }
  document.addEventListener("scroll", () => { if (moving && road?.isConnected) soon(follow); }, { capture: true, passive: true });
  document.fonts?.addEventListener?.("loadingdone", () => soon(draw));
  addEventListener("languagechange-app", () => soon(draw));
  document.addEventListener("pointerover", event => { if (road?.isConnected && event.pointerType !== "touch" && flowLines.fine.matches) point(under(event.target)); });
  document.documentElement.addEventListener("pointerleave", () => point(""));
  document.addEventListener("focusin", event => { if (!road?.isConnected) return; const id = event.target.matches(":focus-visible") ? under(event.target) : ""; if (id !== keyed) { keyed = id; show(); } });
  document.addEventListener("focusout", event => { if (keyed && !event.relatedTarget && document.hasFocus()) { keyed = ""; show(); } });
  return { mount, draw };
})();
