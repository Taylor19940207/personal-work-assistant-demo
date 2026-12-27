/* 任務頁的線（design/v3/spec-task.md 第 2、3、8 節）。先排版，再量位置畫線；這裡不決定任何內容，只讀 delivery.js 寫在元素上的屬性：
   .road        data-hub 起點的狀況、data-icon 起點的記號、data-whole 整件走完（d）或取消（x）
   .g           data-in／data-out 整組進來與出去的線；收起時 data-bits="進,出,狀況;…"
   .tr .lead0   data-in／data-out 這一股的線，--lv 第幾層
   線的類別在 lang.css：u 通往逾期、d 走完、w 在別人手上、f 還沒走到、x 取消、to 沒有內容。
   桌機起點（.self）與終點（.fin）捲動時停在畫面上，只有接到它們的那幾條跟著重畫。窄到一欄時（手機）改成直著走，沒有東西停住。 */
const taskRoad = (() => {
  const bend = (x1, y1, x2, y2) => Math.abs(y1 - y2) < .75 ? `H${x2.toFixed(1)}` : `C${(x1 + (x2 - x1) * .6).toFixed(1)} ${y1.toFixed(1)} ${(x1 + (x2 - x1) * .4).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  const path = (cls, d, id = "") => ({ z: { u: 3, d: 2, w: 1 }[cls[0]] || 0, html: `<path class="${cls}"${id ? ` data-p="${id}"` : ""} d="${d}"/>` });
  const paint = (host, list) => { host.innerHTML = list.sort((a, b) => a.z - b.z).map(item => item.html).join(""); };
  const range = document.createRange(), $$ = (root, find) => [...root.querySelectorAll(find)];
  let road = null, moving = null, frame = 0, size = "", watch = null;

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
    const [still, live, top] = $$(road, ":scope > .flow > g"), m = measure(), upright = getComputedStyle(road).display !== "grid";
    if (!m.w) return;
    road.querySelector(".flow").setAttribute("viewBox", `0 0 ${m.w} ${m.h}`); size = `${m.w}x${m.h}`; moving = null;
    if (upright) { live.innerHTML = top.innerHTML = ""; return paint(still, phone(m)); }
    // What else is known gives way whole, never as two letters and three dots.
    for (const facts of $$(road, ".tr .fx")) { facts.classList.remove("no"); if (facts.scrollWidth > facts.clientWidth && facts.clientWidth < 54) facts.classList.add("no"); }
    const out = [], put = (...args) => out.push(path(...args)), { box, textEnd, textStart } = m, col = box(road.querySelector(".gs")), hx = box(road.querySelector(".self")).r + 14, end = box(road.querySelector(".ring")).l - 12;
    const split = col.l - Math.min(34, (col.l - hx) * .42), join = col.r + Math.min(34, (end - col.r) * .42), joins = [], entries = [];
    const spine = row => isLead(row) ? box(row).t + 40 : box(row.querySelector(".pt")).y;
    for (const entry of $$(road, ".ent")) { const e = box(entry), b = box(entry.querySelector("button")); entries.push({ l: b.l, r: b.r, y: e.y }); }
    for (const group of $$(road, ".g")) {
      const id = group.dataset.group, go = group.dataset.out, rows = $$(group, ".tr, .lead0"), head = box(group.querySelector("header"));
      if (group.classList.contains("shut")) {
        const y = head.y, x0 = col.l + 20, bits = (group.dataset.bits || "").split(";").filter(Boolean).map(bit => bit.split(",")), step = bits.length > 1 ? Math.min(5, 20 / (bits.length - 1)) : 0;
        joins.push({ id, cls: group.dataset.in, to: [col.l - 6, y] });
        bits.forEach(([a, b, k], i) => { const yi = y + (i - (bits.length - 1) / 2) * step; put(a + " thin", `M${x0} ${y}${bend(x0, y, x0 + 28, yi)}`); put(b + " thin", `M${x0 + 28} ${yi}${bend(x0 + 28, yi, x0 + 60, y)}`); out.push({ z: 9, html: `<circle class="dt k-${k}" cx="${x0 + 28}" cy="${yi}" r="2"/>` }); });
        const from = Math.max(...$$(group, "header > *").filter(seen).map(el => box(el).r)) + 10;
        if (from < join - 4) put(go, `M${from} ${y}H${join}`, id); joins.push({ id, cls: go, from: [join, y] });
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
          put(a + " thin", `M${px} ${spine(up) + (isLead(up) ? 12 : 9)}V${y - 10}Q${px} ${y} ${px + 10} ${y}H${near}`, rid);
        } else put(a, `M${split} ${part}${bend(split, part, Math.min(col.l + 10, near - 1), y)}H${near}`, rid);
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
        if (to - from > 18) put(past, `M${from} ${y}H${to}`, rid);
        put(past, `M${tail} ${y}H${col.r}${bend(col.r, y, join, gather)}`, rid);
      }
      if (on) joins.push({ id, cls: go, from: [join, gather] });
    }
    paint(still, out);
    moving = { hx, end, col, joins, entries, h: m.h, live, top, bare: !joins.length && !entries.length };
    follow();
  }
  // The start and the end stay in view while the middle goes by, so only what leads to them is measured and drawn again.
  function follow() {
    if (!moving || !road.isConnected) return;
    const { box, textEnd } = measure(), { hx, end, col, joins, entries, h, live, top, bare } = moving, whole = road.dataset.whole, title = road.querySelector("h1"), ring = box(road.querySelector(".ring")), out = [], put = (...args) => out.push(path(...args));
    const hy = Math.min(Math.max(box(title).y, 20), h - 20), ex = ring.l, ey = ring.t, tw = textEnd(title), ups = $$(road, ".upr");
    for (const up of ups) {
      const cls = up.dataset.in, y = box(up.querySelector(".pt")).y, x = Math.max(...$$(up, ".nm, .st").filter(el => box(el).t < y && box(el).b > y).map(textEnd)) + 10;
      put(cls, x < hx - 22 ? `M${x} ${y}H${hx - 16}Q${hx} ${y} ${hx} ${y + 16}V${hy - 9}` : `M${hx} ${y}V${hy - 9}`);
    }
    if (!ups.length) put(whole || "f", `M${Math.min(tw + 12, hx - 20)} ${hy}H${hx - 9}`); else if (tw + 12 < hx - 14) put("f", `M${tw + 12} ${hy}H${hx - 9}`);
    for (const e of entries) { put("to", `M${hx + 9} ${hy}${bend(hx + 9, hy, col.l, e.y)}H${e.l}`); put("to", `M${e.r} ${e.y}H${col.r}${bend(col.r, e.y, end, ey)}`); }
    for (const j of joins) j.to ? put(j.cls, `M${hx + 9} ${hy}${bend(hx + 9, hy, ...j.to)}`, j.id) : put(j.cls, `M${j.from[0]} ${j.from[1]}${bend(...j.from, end, ey)}`, j.id);
    if (bare) put(whole || "f", `M${hx + 9} ${hy}${bend(hx + 9, hy, end, ey)}`);
    put(whole || "f", `M${ex + 12} ${ey}H${box(road.querySelector(".dia")).l - 11}`);
    for (const next of $$(road, ".nx button")) { const y = box(next).y; put("f thin", `M${ex} ${ey + 11}V${y - 8}Q${ex} ${y} ${ex + 8} ${y}`); }
    paint(live, out);
    top.innerHTML = `<circle cx="${hx}" cy="${hy}" r="12" class="hub"/><svg x="${hx - 11}" y="${hy - 11}" width="22" height="22" viewBox="0 0 16 16" class="hubm k-${road.dataset.hub}"><use href="#i16-${road.dataset.icon}"/></svg>`;
  }
  // One column: the same road going down. The left line brings one in, the right one takes one to 完成這項 and the delivery.
  function phone({ box, textEnd, w }) {
    const out = [], put = (...args) => out.push(path(...args)), xL = 24, xR = w - 24, y0 = box(road.querySelector(".self")).b + 4, yE = box(road.querySelector(".r0")).y, rows = $$(road, ".tr, .lead0"), whole = road.dataset.whole;
    out.push({ z: 9, html: `<circle class="src" cx="${xL}" cy="${y0}" r="4"/>` });
    for (const row of rows) {
      const pt = box(row.querySelector(".pt")), lv = level(row), lead = isLead(row), y = lead ? box(row).t + 46 : pt.y, x = (pt.l + pt.r) / 2, a = row.dataset.in, b = row.dataset.out, up = lv && rows.slice(0, rows.indexOf(row)).findLast(other => level(other) < lv), from = up ? (box(up.querySelector(".pt")).l + box(up.querySelector(".pt")).r) / 2 : xL;
      put(a === "u" ? "u" : whole === "x" || a === "x" ? "x" : "", `M${from} ${up ? box(up.querySelector(".pt")).y + 10 : y0 + 5}V${y - 12}Q${from} ${y} ${from + 8} ${y}H${Math.max(from + 8, x - (row.querySelector("button.fd") ? 27 : row.querySelector(".pt input") ? 11 : 9))}`);
      if (b === "x") continue;
      const last = lead ? x + 12 : textEnd(row.querySelector(".nm")) + 8, tools = row.querySelector(".d-done"), edge = xR - 12;
      if (!tools && edge - last > 10) put(b === "d" ? "d past" : b, `M${last} ${y}H${edge}`);
      put("f", `M${edge} ${y}Q${xR} ${y} ${xR} ${y + 12}V${yE - 10}`);
    }
    for (const group of $$(road, ".g.shut")) {
      const a = box(group.querySelector("header")), y = a.y, x0 = a.l + 24, bits = (group.dataset.bits || "").split(";").filter(Boolean).map(bit => bit.split(",")), step = bits.length > 1 ? Math.min(5, 18 / (bits.length - 1)) : 0;
      put("", `M${xL} ${y0 + 5}V${y - 12}Q${xL} ${y} ${xL + 6} ${y}`);
      bits.forEach(([, b], i) => { const yi = y + (i - (bits.length - 1) / 2) * step; put(b + " thin", `M${x0} ${y}${bend(x0, y, x0 + 20, yi)}${bend(x0 + 20, yi, x0 + 44, y)}`); });
    }
    for (const entry of $$(road, ".ent")) { const y = box(entry).y, b = box(entry.querySelector("button")); put("to", `M${xL} ${y0 + 5}V${y - 12}Q${xL} ${y} ${xL + 12} ${y}H${b.l}`); if (b.r < xR - 16) put("to", `M${b.r} ${y}H${xR - 12}Q${xR} ${y} ${xR} ${y + 12}V${yE - 10}`); }
    put(whole || "f", `M${xR} ${yE + 10}V${box(road.querySelector(".dia > .ico")).y - 9}`);
    return out;
  }
  const soon = work => { cancelAnimationFrame(frame); frame = requestAnimationFrame(work); };
  // Called when the page has been put together. The rest of the drawing of the page may still take something out of it (read-only), so the lines wait for that, not for the next frame.
  function mount(element) {
    road = element; moving = null; if (!road) return;
    queueMicrotask(draw);
    watch ||= new ResizeObserver(() => { if (road?.isConnected && size !== `${road.offsetWidth}x${road.offsetHeight}`) draw(); });
    watch.disconnect(); watch.observe(road);
  }
  document.addEventListener("scroll", () => { if (moving && road?.isConnected) soon(follow); }, { capture: true, passive: true });
  document.fonts?.addEventListener?.("loadingdone", () => soon(draw));
  addEventListener("languagechange-app", () => soon(draw));
  // The strand one points at comes forward, with the way into its group.
  document.addEventListener("pointerover", event => {
    if (!road?.isConnected) return;
    const row = event.target.closest?.(".road [data-strand]"), ids = row ? [row.dataset.strand, row.closest(".g")?.dataset.group] : [];
    for (const line of $$(road, ".flow [data-p]")) line.classList.toggle("hot", ids.includes(line.dataset.p));
  });
  return { mount, draw };
})();
