/* 原型用：開關、線、動態。不屬於產品。 */
(() => {
  const items = [["g","細節七項"],["a","A 線（會回應）"],["b","B 分隔線淡出"],["c","C 按鈕光澤"],["d","D 大數字"],["e","E 頁面的光"],["f","F 動態"]];
  const key = "px-proto-v2", root = document.documentElement;
  let on; try { on = JSON.parse(localStorage.getItem(key)) } catch (e) {} on = on || { g: false, a: true, b: true, c: true, d: true, e: true, f: true, k: 1 }; on.l ??= 1; on.lo ??= false;
  const K = () => +on.k || 1, save = () => { try { localStorage.setItem(key, JSON.stringify(on)) } catch (e) {} };
  const apply = () => { items.forEach(([k]) => root.classList.toggle("fx-" + k, !!on[k])); root.classList.toggle("fx-l", !!+on.l); root.classList.toggle("fx-l1", +on.l === 1); root.classList.toggle("fx-l2", +on.l === 2); root.classList.toggle("fx-lo", !!on.lo); root.style.setProperty("--px-k", K()); save(); paint() };
  const bar = document.createElement("div"); bar.id = "px-bar";
  bar.innerHTML = `<b>原型開關</b>` + items.map(([k, n]) => `<label><input type="checkbox" data-k="${k}"${on[k] ? " checked" : ""}>${n}</label>`).join("") + `<label>淺色新設計 <select data-light><option value="0">關（現在）</option><option value="1">靜</option><option value="2">濃</option></select></label><label><input type="checkbox" data-k="lo"${on.lo ? " checked" : ""}>琥珀改橘（顏色待決定）</label><span class="sp">速度</span><select data-speed><option value="1.6">慢</option><option value="1">標準</option><option value="0.7">快</option><option value="4">慢動作（檢查用）</option></select><button class="all" data-replay>重播開場</button><button class="all" data-all="0">全關＝現在的產品</button><button data-theme-flip>換深色／淺色</button><button data-min>收起</button>`;
  bar.querySelector("[data-speed]").value = String(K()); bar.querySelector("[data-light]").value = String(+on.l || 0);
  bar.addEventListener("change", e => { if (e.target.matches("[data-light]")) { on.l = +e.target.value; apply(); return } if (e.target.matches("select")) { on.k = +e.target.value; apply(); return } on[e.target.dataset.k] = e.target.checked; apply() });
  bar.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if ("themeFlip" in b.dataset) { appSettings.set("person", { theme: root.dataset.theme === "light" ? "dark" : "light" }); return } if ("min" in b.dataset) { bar.classList.toggle("min"); b.textContent = bar.classList.contains("min") ? "展開" : "收起"; return } if ("replay" in b.dataset) { seen.clear(); first(true); return } items.forEach(([k]) => on[k] = false); on.l = 0; on.lo = false; bar.querySelector("[data-light]").value = "0"; bar.querySelectorAll("input").forEach(i => i.checked = false); apply() });

  /* —— 換頁的種類：常用切換／往裡走／退回 —— */
  const where = () => { const q = new URLSearchParams(location.hash.slice(1)); return { view: q.get("view") || (q.get("project") ? "" : "mine"), project: q.get("project") || "", work: q.get("work") || q.get("task") || "", tab: q.get("tab") || "", depth: (q.get("project") ? 1 : 0) + (q.get("work") || q.get("task") ? 1 : 0), raw: location.hash } };
  let at = where(), lastKey = 0, flagT;
  addEventListener("keydown", e => { if (!e.target.closest?.("#px-bar")) lastKey = performance.now() }, true);
  const seen = new Set();
  const flag = (cls, ms) => { root.classList.remove("px-swap", "px-in", "px-back", "px-tab"); void root.offsetWidth; root.classList.add(cls); clearTimeout(flagT); flagT = setTimeout(() => root.classList.remove(cls), ms * K() + 60) };
  const moved = () => {
    const now = where(); if (now.raw === at.raw) return; const was = at; at = now;
    if (!on.f) return; if (performance.now() - lastKey < 350) return;            /* 鍵盤觸發的不動 */
    if (now.depth > was.depth) flag("px-in", 240); else if (now.depth < was.depth) flag("px-back", 200);
    else if (now.project && now.project === was.project && now.work === was.work) flag("px-tab", 110); else flag("px-swap", 110);
    first();
  };
  const viewKey = () => at.project ? "room:" + (at.work ? "task" : at.tab || "overview") : "v:" + at.view;
  const first = force => { const k = viewKey(); if (!force && seen.has(k)) return; seen.add(k); if (!on.f) return; root.classList.add("px-first"); setTimeout(() => root.classList.remove("px-first"), 700 * K()); opening = performance.now(); setTimeout(paint, 40) };
  let opening = -1e9;

  /* —— 線 —— */
  const NS = "http://www.w3.org/2000/svg";
  const subs = d => d.split(/(?=M)/).map(s => s.trim()).filter(Boolean);
  const ends = s => { const m = s.match(/-?\d+(?:\.\d+)?/g).map(Number); const sx = m[0], sy = m[1]; const t = document.createElementNS(NS, "path"); t.setAttribute("d", s); const L = t.getTotalLength(), p = t.getPointAtLength(L); return { sx, sy, ex: p.x, ey: p.y, L } };
  const draw = (el, L, delay = 0) => { const v = 1.25, dur = Math.min(1000, Math.max(420, L / v)) * K(); el.style.strokeDasharray = L + " " + L; el.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: dur, delay: delay * K(), easing: "cubic-bezier(.3,.62,.2,1)", fill: "backwards" }).onfinish = () => { el.style.strokeDasharray = "" }; return dur + delay * K() };
  const paint = () => {
    const play = on.f && performance.now() - opening < 400 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = root.dataset.theme !== "light";
    const stage = document.querySelector(".map-stage > svg.flow");
    if (stage && stage.offsetParent !== null) {
      const f = [...stage.querySelectorAll("path.f:not(.thin)")], g0 = stage.querySelector(".px-routes");
      if (!on.a || (!dark && !+on.l)) { g0?.remove(); f.forEach(p => p.style.stroke = ""); }
      else if (!g0 && f.length) {
        const parts = f.flatMap(p => subs(p.getAttribute("d"))).map(s => ({ s, ...ends(s) })), gx = Math.max(...parts.map(p => p.ex));
        let lg = document.getElementById("px-g"); if (!lg) { document.body.insertAdjacentHTML("beforeend", `<svg id="px-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="px-g" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:var(--rt0,rgb(176,198,226));stop-opacity:var(--rto,.2)"/><stop offset=".55" style="stop-color:var(--rt1,rgb(184,204,230));stop-opacity:var(--rto,.3)"/><stop offset=".86" style="stop-color:var(--rt2,rgb(205,220,240));stop-opacity:var(--rto,.62)"/><stop offset="1" style="stop-color:var(--rt3,#fff);stop-opacity:var(--rto,1)"/></linearGradient></defs></svg>`); lg = document.getElementById("px-g") } /* 不放進產品的 svg：產品重畫時會寫進第一個子節點，放在裡面線就停在舊位置 */
        lg.setAttribute("x1", gx - 640); lg.setAttribute("x2", gx);
        const g = document.createElementNS(NS, "g"); g.setAttribute("class", "px-routes");
        parts.forEach(p => { const e = document.createElementNS(NS, "path"); e.setAttribute("d", p.s); e.setAttribute("stroke", "url(#px-g)"); e.dataset.sy = p.sy.toFixed(1); e.dataset.ey = p.ey.toFixed(1); e._L = p.L; g.appendChild(e) });
        f[0].parentNode.insertBefore(g, f[0]); f.forEach(p => p.style.stroke = "transparent");
      }
    }
    if (play) {
      document.querySelectorAll("main svg.flow").forEach(sv => { if (sv.offsetParent === null || sv._pxPlayed) return; sv._pxPlayed = 1; let last = 0;
        sv.querySelectorAll("path").forEach(p => { const s = getComputedStyle(p); if (s.fill !== "none" || s.strokeDasharray !== "none" || s.stroke === "rgba(0, 0, 0, 0)" || p.style.stroke === "transparent") { if (s.strokeDasharray !== "none" && s.fill === "none") p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 * K(), delay: 250 * K(), fill: "backwards" }); return }
          const L = p._L || Math.max(...subs(p.getAttribute("d")).map(x => ends(x).L)); last = Math.max(last, draw(p, L)) });
        const items = sv.parentNode.querySelector(".map-items");
        if (items) { const xs = [...items.children].map(c => parseFloat(c.style.left) || 0), x0 = Math.min(...xs);
          [...items.children].forEach((c, i) => { const end = c.classList.contains("d-delivery-end"), d = end ? last - 160 * K() : Math.min(650, (xs[i] - x0) / 1.25) * K();
            c.animate(end ? [{ opacity: .25, transform: (c.style.transform || "") + " scale(.94)" }, { opacity: 1, transform: c.style.transform || "none" }] : [{ opacity: 0 }, { opacity: 1 }], { duration: (end ? 420 : 240) * K(), delay: Math.max(0, d), easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" }) }) }
      });
    }
    const pnl = document.querySelector(".tm-pnl"); if (pnl && !hadPanel) pnl.classList.add("px-new"); hadPanel = !!pnl;
    document.querySelectorAll(".d-row-pop:not([data-px])").forEach(m => { m.dataset.px = 1; const r = m.getBoundingClientRect(); m.style.transformOrigin = `${Math.max(0, Math.min(r.width, pt.x - r.left))}px ${Math.max(0, Math.min(r.height, pt.y - r.top))}px` });
  };
  let hadPanel = false; const pt = { x: 0, y: 0 };
  addEventListener("pointerdown", e => { pt.x = e.clientX; pt.y = e.clientY }, true);
  /* 滑到一件任務：它到交付的路亮起來 */
  const light = e => { const stage = document.querySelector(".map-stage > svg.flow"), g = stage?.querySelector(".px-routes"); if (!g) return;
    const n = e.target.closest?.(".d-map-open, .d-delivery-end, .d-map-goal"); g.querySelectorAll(".on").forEach(p => p.classList.remove("on")); document.querySelectorAll(".d-delivery-end.px-on").forEach(x => x.classList.remove("px-on"));
    if (!n || e.type === "pointerout" && !e.relatedTarget?.closest?.(".d-map-open, .d-delivery-end, .d-map-goal")) { stage.classList.remove("px-hl"); if (!n) return }
    const y = parseFloat(n.style.top), hit = [...g.children].filter(p => Math.abs((n.classList.contains("d-map-open") ? +p.dataset.sy : +p.dataset.ey) - y) < 1.2);
    if (!hit.length) { stage.classList.remove("px-hl"); return } stage.classList.add("px-hl"); hit.forEach(p => p.classList.add("on"));
    const ey = hit[0].dataset.ey; document.querySelectorAll(root.dataset.theme === "light" ? ".d-delivery-end" : ".map-items .d-delivery-end") /* 終點其實在 .map-ends，深色這裡一直沒亮；深色照舊，已告訴 LINES */.forEach(d => { if (Math.abs(parseFloat(d.style.top) - ey) < 1.2) d.classList.add("px-on") }) };
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) { addEventListener("pointerover", light, true); addEventListener("pointerout", e => { if (!e.relatedTarget?.closest?.(".d-map-open, .d-delivery-end, .d-map-goal")) { document.querySelector(".map-stage > svg.flow")?.classList.remove("px-hl"); document.querySelectorAll(".px-routes .on").forEach(p => p.classList.remove("on")); document.querySelectorAll(".d-delivery-end.px-on").forEach(x => x.classList.remove("px-on")) } }, true) }

  let t; new MutationObserver(() => { moved(); clearTimeout(t); t = setTimeout(paint, 20) }).observe(document.documentElement, { childList: true, subtree: true });
  new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener("hashchange", moved); addEventListener("popstate", () => setTimeout(moved, 0));
  const boot = () => { document.body.appendChild(bar); at = where(); apply(); first() };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", boot) : boot();
})();
