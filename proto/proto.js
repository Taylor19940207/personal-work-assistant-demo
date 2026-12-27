/* 原型用：開關＋線的漸層＋開頁動態。不屬於產品。 */
(() => {
  const items = [["g","細節七項（方塊鈕、選中底色、小籤、搜尋、虛線框、卡片、左下角）"],["a","A 線有方向"],["b","B 分隔線淡出"],["c","C 按鈕光澤"],["d","D 大數字（加重）"],["e","E 頁面的光（加重）"],["f","F 動態"]];
  const key = "px-proto-v1", root = document.documentElement;
  let on; try { on = JSON.parse(localStorage.getItem(key)) } catch (e) {} on = on || Object.fromEntries(items.map(([k]) => [k, true]));
  const apply = () => { items.forEach(([k]) => root.classList.toggle("fx-" + k, !!on[k])); try { localStorage.setItem(key, JSON.stringify(on)) } catch (e) {} paint(true) };
  const bar = document.createElement("div"); bar.id = "px-bar";
  bar.innerHTML = `<b>原型開關</b>` + items.map(([k, n]) => `<label><input type="checkbox" data-k="${k}"${on[k] ? " checked" : ""}>${n.replace(/（.*/, "")}</label>`).join("") + `<button class="all" data-all="1">全開</button><button class="all" data-all="0">全關（＝現在的產品）</button><button data-min>收起</button>`;
  bar.addEventListener("change", e => { on[e.target.dataset.k] = e.target.checked; apply() });
  bar.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if ("min" in b.dataset) { bar.classList.toggle("min"); b.textContent = bar.classList.contains("min") ? "展開" : "收起"; return } items.forEach(([k]) => on[k] = b.dataset.all === "1"); bar.querySelectorAll("input").forEach(i => i.checked = on[i.dataset.k]); apply() });
  items.forEach(([k, n], i) => bar.querySelectorAll("label")[i].title = n);
  let entering = 0;
  const enter = () => { entering = Date.now(); root.classList.add("px-enter"); setTimeout(() => root.classList.remove("px-enter"), 700) };
  const paint = force => {
    document.querySelectorAll("main svg.flow").forEach(sv => {
      if (sv.classList.contains("d-now-fan") || sv.closest(".kd")) return;
      const paths = [...sv.querySelectorAll("path")]; if (paths.length < 3) return;
      if (on.a && !sv.querySelector("#px-g")) {
        let w = 0; try { w = sv.getBBox().width + sv.getBBox().x } catch (e) {} if (!w) return;
        sv.insertAdjacentHTML("afterbegin", `<defs><linearGradient id="px-g" gradientUnits="userSpaceOnUse" x1="${w * .2}" x2="${w * .97}"><stop offset="0" stop-color="rgb(176,198,226)" stop-opacity=".2"/><stop offset=".68" stop-color="rgb(190,208,232)" stop-opacity=".46"/><stop offset="1" stop-color="#fff" stop-opacity=".98"/></linearGradient></defs>`);
      }
      paths.forEach(p => {
        const s = getComputedStyle(p), plain = s.strokeDasharray === "none" || p.classList.contains("px-draw") , red = /255, 10[0-9]|190, 40/.test(s.stroke) && !p.dataset.px;
        if (!p.dataset.pxSeen) { p.dataset.pxSeen = 1; p.dataset.pxPlain = plain && s.fill === "none" ? 1 : ""; p.dataset.pxRed = red ? 1 : ""; }
        if (p.dataset.pxPlain && !p.dataset.pxRed) p.style.stroke = on.a && root.dataset.theme !== "light" ? "url(#px-g)" : "";
        if (on.f && p.dataset.pxPlain && Date.now() - entering < 500 && !p.classList.contains("px-draw")) { p.setAttribute("pathLength", "1"); p.classList.add("px-draw") }
      });
    });
  };
  let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(paint, 30) }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener("hashchange", enter); addEventListener("popstate", enter);
  const push = history.pushState; history.pushState = function () { const r = push.apply(this, arguments); enter(); return r };
  const boot = () => { document.body.appendChild(bar); apply(); enter(); paint() };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", boot) : boot();
})();
