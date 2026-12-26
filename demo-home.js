/* 設定裡的預覽：縮小的首頁，用固定的範例，照選的主題、文字大小、語言畫。inert，也不朗讀。
   側欄和真的外殼是同一份（shell.html）；首頁是第二版的樣子（v2.css 的 .v-home）。 */
const demoHome = (() => {
  const compact = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)"), kinds = [["late", 3, "demo.late"], ["today", 1, "demo.due"], ["check", 4, "demo.check"], ["fix", 1, "demo.fix"]];
  let id = 0;
  const btn = (key, cls = "") => `<span class="v-btn ${cls}">${t(key)}</span>`;
  const tag = (kind, words, n) => `<span class="v-tg k-${kind}">${ic(kind, "sg")}<span>${words}${n === undefined ? "" : ` <b>${n}</b>`}</span></span>`;
  // 今日 N 由哪幾種原因組成：線從數字接到每一種。
  function fan(w, h) {
    const name = "v-fan-" + ++id, y = h / 2, at = i => h / kinds.length * (i + .5), line = i => `M0 ${y}C${w * .52} ${y} ${w * .42} ${at(i)} ${w - 6} ${at(i)}`;
    return `<svg class="flow v-fan" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${name}" gradientUnits="userSpaceOnUse" x1="0" x2="${w}"><stop class="g0"/><stop class="g1" offset=".6"/></linearGradient></defs>${kinds.slice(1).map((_, i) => `<path d="${line(i + 1)}" style="--g:url(#${name})"/>`).join("")}<path class="u" d="${line(0)}"/></svg>`;
  }
  const item = (n, action, days = 0, lead = false) => { const late = days ? `<span class="v-due">${tx("demo.lateDays", { n: days })}</span>` : "", text = `<div class="v-tx"><strong>${t("demo.t" + n)}</strong><small>${t("demo.s" + n)}</small></div>`; return `<div class="v-it${lead ? " is-lead" : ""}">${compact.matches ? late + text : text + late}${btn("demo." + action, lead ? "is-pri" : "")}</div>`; };
  const band = (index, rows) => { const [kind, n, key] = kinds[index]; return `<section class="v-band k-${kind}"><div class="v-seg-name">${tag(kind, t(key), n)}</div><div class="v-its">${rows}</div>${kind === "late" && !compact.matches ? '<svg class="flow v-trunk" aria-hidden="true"></svg>' : ""}</section>`; };
  const head = (key, n = "") => `<div class="v-h">${t(key)}${n ? ` <i>${n}</i>` : ""}</div>`;
  const near = (n, days, big) => `<div class="v-near${big ? " is-big" : ""}"><span class="v-dn">${tx("demo.daysLeft", { n: days })}</span><span class="v-tx"><strong>${t("demo.n" + n)}</strong><small>${tx("demo.m" + n)}</small></span></div>`;
  const line = (first, title, sub, actions) => `<div class="v-it">${first}<div class="v-bd"><div class="v-tx"><strong>${t(title)}</strong><small>${t(sub)}</small></div><div class="v-ac">${actions}</div></div></div>`;
  const when = words => `<span class="v-when">${words}</span>`, wait = n => line(tag("wait", t("demo.w" + n)), "demo.f" + n, "demo.g" + n, btn("demo.receive") + `<span class="v-lk">${t("demo.move")}</span>`);
  const home = () => `<div class="v-home"><div class="v-lt"><div class="v-hero"><span>${t("demo.today")}</span><b>9</b>${fan(compact.matches ? 84 : 116, 112)}<ul>${kinds.map(([kind, n, key]) => `<li>${tag(kind, t(key), n)}</li>`).join("")}</ul></div>${head("demo.mine", 9)}
    ${band(0, item(1, "done", 11, true) + item(2, "open", 6) + item(3, "open", 4))}${band(1, item(4, "done"))}${band(2, item(5, "checkItems") + item(6, "checkItems") + item(7, "checkIn") + item(8, "checkItems"))}${band(3, item(9, "openItem"))}</div>
    ${compact.matches ? "" : `<div class="v-rt">${head("demo.near")}${near(1, 4, true)}${near(2, 6)}${near(3, 7)}${near(4, 9)}${head("demo.follow", 2)}<div class="v-plain">${wait(1)}${wait(2)}</div>${head("demo.later", 2)}<div class="v-plain">${line(when("12/29"), "demo.l1", "demo.under", btn("demo.done"))}${line(when("12/30"), "demo.l2", "demo.under", btn("demo.done"))}</div>${head("demo.other", 1)}<div class="v-plain">${line(when(t("demo.noDate")), "demo.l3", "demo.under", btn("demo.done"))}</div></div>`}</div>`;
  const tabs = () => `<div class="v-tabs">${[["mine", "nav.mine"], ["cases", "nav.cases"], ["map", "nav.map"], ["list", "nav.list"], ["more", ""]].map(([name, key], i) => `<span class="${i ? "" : "is-on"}">${ic(name, "", 20)}${key ? t(key) : ""}</span>`).join("")}</div>`;
  const one = (theme, size) => `<div class="v-mi" data-theme="${theme}" data-text="${size}"><div class="v-shell">${compact.matches ? "" : `<div class="v-side">${shell.html({ live: false })}</div>`}<div class="v-page"><div class="v-ph">${t("nav.mine")}</div>${home()}</div>${compact.matches ? tabs() : ""}</div></div>`;
  const mini = (theme, size = "standard") => `<span class="v-mini" inert aria-hidden="true">${theme === "system" ? one("dark", size) + one("light", size) : one(theme, size)}</span>`;
  // After it is on the page: how small, and the lines that are measured.
  function fit(root) {
    for (const box of root.querySelectorAll(".v-mini")) {
      box.style.setProperty("--k", box.clientWidth / (compact.matches ? 390 : 1320));
      for (const side of box.querySelectorAll(".v-side")) { side.querySelector(".v-item").setAttribute("aria-current", "page"); shell.paintMe(side, t("demo.name"), "local"); shell.drawLine(side); }
      for (const svg of box.querySelectorAll(".v-trunk")) {
        const section = svg.parentNode, list = section.querySelector(".v-its"), w = list.offsetLeft, ys = [...list.children].map(el => el.offsetTop + el.offsetHeight / 2);
        svg.setAttribute("width", w); svg.innerHTML = ys.slice(1).map(y => `<path class="u" d="M6 ${ys[0] + 13}V${y - 12}C6 ${y - 4} 10 ${y} 18 ${y}H${w - 6}"/>`).join("");
      }
    }
  }
  return { mini, fit };
})();
