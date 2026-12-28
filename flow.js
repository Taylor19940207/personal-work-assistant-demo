/* 線的共用語言（design/v3/LANGUAGE.md 第 3 條）：一條路一條線、越接近交付越亮、指到的那條路整條亮起、第一次打開時流向交付。
   拓樸圖（map.js）、時間軸（timeline.js）、任務頁（task-road.js）共用；樣子在 lang.css 第 7 節，顏色在 tokens.css 檔尾。parts.js 之後載入。
   每一段 <path> 都寫明它是誰的：data-task（任務）、data-delivery（案件＝那一次交付）、data-part（in 進來、mid 到子任務、kid 收成一束的一股、out 往交付、stem 進菱形）。 */
const flowLines = window.flowLines = (() => {
  const NS = "http://www.w3.org/2000/svg", calm = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover: hover) and (pointer: fine)"); // 只有真的滑鼠才算「滑過」；手指與筆用點選，鍵盤用焦點
  const rank = { "": 1, x: 0, to: 0, f: 0, p: 1, w: 2, d: 3, u: 4 }, N = v => v.toFixed(1), make = (name, cls = "") => { const el = document.createElementNS(NS, name); if (cls) el.setAttribute("class", cls); return el; };

  // ---------- 漸層：全圖共用幾條，不是一條線一個。前面一大段不動，亮度收在最後一個彎（bend＝彎佔多少），進菱形那一點最亮
  const steps = [[0, 0], [.35, 1], [.6, 2], [.82, 3], [1, 4]];
  const ramp = (id, [x1, y1, x2, y2], bend = .8, kinds = ["f", "d", "lit", "halo"]) => kinds.map(kind => `<linearGradient id="${id}-${kind}" class="flow-ramp is-${kind}" gradientUnits="userSpaceOnUse" x1="${N(x1)}" y1="${N(y1)}" x2="${N(x2)}" y2="${N(y2)}">${steps.map(([at, i]) => `<stop class="at${i}" offset="${(at * bend).toFixed(3)}"/>`).join("")}<stop class="at5" offset="1"/></linearGradient>`).join("");
  const inks = (id, cls) => ` data-ramp="${id}" style="stroke:url(#${id}-${/(^| )d( |$)/.test(cls) ? "d" : "f"})"`;

  // ---------- 畫：一段一個元素，重畫時沿用，只改位置。先畫的在底下（rank），亮起的在線之上、點之下
  function layers(svg) {
    if (svg._flow) return svg._flow; svg.replaceChildren(); const base = make("g", "flow-base"), rows = [0, 1, 2, 3, 4].map(i => base.appendChild(make("g", i === 4 ? "is-late" : ""))), over = make("g", "flow-lit"), marks = make("g", "flow-marks"), defs = make("defs");
    svg.append(base, over, marks, defs); return svg._flow = { rows, marks, defs, segs: new Map(), marked: "", ramps: "" };
  }
  function draw(svg, segs, marks = "", ramps = "") {
    const at = layers(svg), next = new Set(segs.map(seg => seg.key));
    if (at.ramps !== ramps) at.defs.innerHTML = at.ramps = ramps; if (at.marked !== marks) at.marks.innerHTML = at.marked = marks;
    for (const [key, one] of at.segs) if (!next.has(key)) { one.el.remove(); at.segs.delete(key); }
    for (const seg of segs) {
      let one = at.segs.get(seg.key); if (!one) { one = { el: make("path") }; at.segs.set(seg.key, one); const el = one.el; el.dataset.seg = seg.key; if (seg.task) el.dataset.task = seg.task; el.dataset.delivery = seg.delivery; el.dataset.part = seg.part; }
      const el = one.el; if (one.cls !== seg.cls) { el.setAttribute("class", one.cls = seg.cls); at.rows[rank[seg.cls.split(" ")[0]] ?? 0].append(el); }
      if (one.ramp !== seg.ramp) { one.ramp = seg.ramp; if (seg.ramp) { el.dataset.ramp = seg.ramp; el.style.stroke = `url(#${seg.ramp}-${/^d/.test(seg.cls) ? "d" : "f"})`; } else { delete el.dataset.ramp; el.style.stroke = ""; } }
      if (one.d !== seg.d) el.setAttribute("d", one.d = seg.d); seg.el = el;
    }
    return segs;
  }

  // ---------- 亮起：在原來的線上面疊一份，整份淡進淡出（只動一個透明度）。
  // 線旁的光是同一條路底下幾層很淡的寬線（越接近交付越明顯），不用 drop-shadow：濾鏡在整張圖上每換一件就要重算一次，會掉格；全部的路併成一條畫，匯在一起也不會越疊越亮。
  // up：從案件走到這一件（來的路，比較安靜，不發光）；down：從這一件到交付。換到隔壁時舊的慢慢退、新的先到，共用的那一段（進菱形）看不出斷。
  const lit = new WeakMap();
  function light(svg, up = [], down = [], still = false) {
    const root = svg?.querySelector(":scope > .flow-lit"); if (!root) return; const list = [...up.map(el => ["up", el]), ...down.map(el => ["down", el])].filter(([, el]) => el.dataset.seg), says = list.map(([side, el]) => side + el.dataset.seg).join("\n"); let now = lit.get(root);
    if (now?.says !== says) {
      if (now) { const old = now.el; old.classList.remove("on"); for (const el of old.querySelectorAll(".hot")) el.classList.remove("hot"); setTimeout(() => old.remove(), still ? 0 : 260); lit.delete(root); now = null; }
      if (list.length) { const el = make("g", "flow-run"), sides = { up: el.appendChild(make("g", "is-up")), down: el.appendChild(make("g", "is-down")) }, halo = down.length ? [5, 4, 3, 2, 1].map(i => sides.down.appendChild(make("path", "halo h" + i))) : []; now = { says, el, halo, paths: list.map(([side]) => ({ el: sides[side].appendChild(make("path")) })) }; root.append(el); lit.set(root, now); }
      svg.classList.toggle("is-lit", list.length > 0);
    }
    if (!now) return;
    list.forEach(([side, el], i) => { // the same path as the one below it; its place changes while the picture is zoomed
      const one = now.paths[i], twin = one.el, cls = el.getAttribute("class"), d = el.getAttribute("d"), ramp = side === "down" && !/^d/.test(cls) && el.dataset.ramp || "";
      if (one.cls !== cls) { twin.setAttribute("class", (one.cls = cls) + " hot"); for (const name of ["task", "delivery", "part"]) twin.dataset[name] = el.dataset[name] || ""; }
      if (one.d !== d) twin.setAttribute("d", one.d = d); if (one.ramp !== ramp) twin.style.stroke = (one.ramp = ramp) ? `url(#${ramp}-lit)` : "";
    });
    const all = down.filter(el => el.dataset.seg).map(el => el.getAttribute("d")).join(""); if (now.all !== all) { now.all = all; const ramp = down.find(el => el.dataset.ramp)?.dataset.ramp; for (const el of now.halo) { el.setAttribute("d", all); el.style.stroke = ramp ? `url(#${ramp}-halo)` : ""; } }
    if (!now.el.classList.contains("on")) { if (!still) getComputedStyle(now.el).opacity; now.el.classList.add("on"); }
  }
  /* 指標從一列滑到下一列會經過空隙：離開之後等一下才放掉，直接碰到下一件就接過去，不閃。進來不等；一路快速掃過時最多 60ms 換一條，只亮停下來的 */
  function pointer(run) {
    let wait = 0, last = "", at = -1e9; const go = key => { last = key; at = performance.now(); run(key); };
    return (key = "", now = false) => { clearTimeout(wait); if (key === last) return; const rest = now ? 0 : key ? 60 - (performance.now() - at) : 80; rest > 0 ? wait = setTimeout(go, rest, key) : go(key); };
  }

  // ---------- 開場：整張圖同一個速度流向交付；線到了，點才亮；交付最後亮。何時叫由 motion.js 決定，次數在這裡管
  const plans = new Map(), store = "flow-opened-v1", seen = () => { try { return JSON.parse(sessionStorage.getItem(store)) || []; } catch { return []; } }; let kept = null, playing = null;
  const opened = () => kept ||= new Set(seen()), dashed = /(^| )(w|x|to)( |$)/;
  function schedule({ name, root, opts, began }) {
    const plan = plans.get(name)?.(root); if (!plan?.lines.length) return null; for (const item of plan.lines) item.len ??= item.el.getTotalLength();
    const far = Math.max(...plan.lines.map(item => item.at + item.len)), v = Math.max(plan.speed || opts.speed, far / opts.most), passed = performance.now() - began, list = [];
    const run = (el, frames, duration, at, easing = "linear") => { if (!el || at / v + duration < passed) return; const a = el.animate(frames, { duration: Math.max(1, duration), delay: at / v, easing, fill: "backwards" }); a.currentTime = passed; list.push(a); };
    for (const { el, at, len, down, whole } of plan.lines) { // whole: several pieces in one path, uncovered together
      if (whole || dashed.test(el.getAttribute("class") || "")) run(el, [{ clipPath: down ? "inset(-9px -9px 100% -9px)" : "inset(-9px 100% -9px -9px)" }, { clipPath: "inset(-9px -9px -9px -9px)" }], len / v, at);
      else { const dash = `${N(len + 1)}px ${N(len + 9)}px`; run(el, [{ strokeDasharray: dash, strokeDashoffset: `${N(len + 4)}px` }, { strokeDasharray: dash, strokeDashoffset: "0px" }], len / v, at); }
    }
    for (const { el, at } of plan.spots) run(el, [{ opacity: 0 }, { opacity: 1 }], opts.node, at, opts.ease);
    for (const { el, icon, at } of plan.ends) { run(el, [{ opacity: 0 }, { opacity: 1 }], opts.end, at, opts.ease); run(icon, [{ transform: "scale(.8)" }, { transform: "scale(1)" }], opts.end, at, opts.ease); }
    return { list, total: Math.round(Math.max(far / v, ...plan.ends.map(item => item.at / v + opts.end), ...plan.spots.map(item => item.at / v + opts.node))) };
  }
  function open(name, root, opts = {}) {
    if (opened().has(name) || !plans.has(name)) return null; const ease = getComputedStyle(document.documentElement).getPropertyValue("--e-out").trim() || "cubic-bezier(.23, 1, .32, 1)";
    const job = { name, root, opts: { speed: 1.25, most: 1000, node: 240, end: 420, ease, ...opts }, began: performance.now() }; if (calm.matches) { mark(name); return null; }
    const first = schedule(job); if (!first) return null; mark(name); stop(); let done; job.finished = new Promise(resolve => { done = resolve; }); Object.assign(job, first, { done });
    job.timer = setTimeout(stop, job.total + 40); playing = job; return { total: job.total, finished: job.finished, cancel: stop };
  }
  const mark = name => { opened().add(name); try { sessionStorage.setItem(store, JSON.stringify([...kept])); } catch {} };
  function stop() { const job = playing; if (!job) return; playing = null; clearTimeout(job.timer); job.list.forEach(a => a.cancel()); job.done(); } // cancelled = as it stands without any animation: finished
  /* 播放中整張重畫了（字型到了、存檔）：從同一個時間點接下去 */
  function again(name) { if (playing?.name !== name) return; playing.list.forEach(a => a.cancel()); const next = schedule(playing); if (next) playing.list = next.list; else stop(); }
  for (const type of ["pointerdown", "wheel", "keydown", "touchstart"]) addEventListener(type, stop, { capture: true, passive: true }); // a hand on it: it stands there at once
  calm.addEventListener("change", stop);

  // 首頁的小扇子：從今日的數字到每個原因，再走到逾期的幾件
  plans.set("home", root => {
    root ||= document.querySelector("#list-view"); const fan = root?.querySelector(".d-now-fan"); if (!fan?.getClientRects().length) return null; const lines = [...fan.querySelectorAll("path")].map(el => ({ el, at: 0, len: el.getTotalLength() })), far = Math.max(...lines.map(item => item.len));
    const spots = [...root.querySelectorAll(".d-now-reason")].map(el => ({ el, at: far - 12 })), trunk = root.querySelector(".d-home-trunk path"); if (trunk) lines.push({ el: trunk, at: far, len: trunk.getBBox().height, down: true, whole: true }); return { speed: .4, lines, spots, ends: [] };
  });
  return { ramp, inks, draw, light, pointer, fine, linger: 1000, open, again, stop, plan: (name, make) => plans.set(name, make), playing: () => playing?.name || "", forget() { kept = new Set(); try { sessionStorage.removeItem(store); } catch {} } };
})();
