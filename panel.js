/* 全站共用的右側面板（設計裡的 UI.panel，design/v3/LANGUAGE.md「右側詳情」）。時間軸與拓樸圖放的是同一個 <side-panel>，樣子在 time.css 的「詳情」。
   桌機是右側 320 的一欄（放進兩欄的格線），手機是從下方出來的底部面板（<dialog>，返回與 Esc 都關得掉）。
   一律由 panelHTML 組：路徑、名稱、狀況 → 按鈕 → 欄位 → 分段。沒有第二種排法。
   任務與案件的內容由 workTimeline.detail(案件, 任務) 給；裡面的 data-tm-pick、data-tm-ev、data-tm-close 由放面板的那一頁接。 */
class SidePanel extends HTMLElement {
  connectedCallback() { this.classList.add("v2"); } // the buttons are those of the second version, wherever it is put
  /* html 空的＝關掉。key：放的是哪一件；同一件重畫時捲動位置不動。closed：手機上由人關掉時呼叫 */
  fill(html, { key = "", closed = () => {} } = {}) {
    const old = this.firstElementChild, phone = SidePanel.phone.matches, same = this.key === key, top = old?.querySelector(".pc")?.scrollTop || 0, focused = old?.contains(document.activeElement) ? SidePanel.nameOf(document.activeElement) : "";
    if (!html) { this.key = undefined; if (old && !phone) interfaceMotion.panelOut(old); if (old?.open) old.close(); old?.remove(); return; }
    this.key = key; let el = old; const fresh = !el || (el.tagName === "DIALOG") !== phone;
    if (!el || (el.tagName === "DIALOG") !== phone) {
      old?.remove(); el = document.createElement(phone ? "dialog" : "aside"); el.className = phone ? "tm-pnl tm-sheet" : "tm-pnl"; this.append(el);
      if (phone) { el.addEventListener("close", () => { if (el.isConnected && this.key !== undefined) this.closed(); }); el.addEventListener("click", event => { if (event.target === el) el.close(); }); }
    }
    this.closed = closed; el.innerHTML = html; el.setAttribute("aria-label", el.querySelector("h2").textContent);
    if (same) el.querySelector(".pc").scrollTop = top;
    if (fresh || phone && !el.open) interfaceMotion.panelIn(el); // opened, not filled again
    if (phone && !el.open) { el.showModal(); el.querySelector("h2").focus({ preventScroll: true }); }
    if (focused) (el.querySelector(focused) || el.querySelector("h2")).focus({ preventScroll: true });
    const on = el.querySelector("li.on"); if (on && (!same || focused)) on.scrollIntoView({ block: "nearest" });
  }
}
/* 重畫後焦點回到同一顆：照它的 data-* 認 */
SidePanel.nameOf = el => el.matches("h2") ? "h2" : el.localName + Object.entries(el.dataset).map(([name, value]) => `[data-${name.replace(/[A-Z]/g, c => "-" + c.toLowerCase())}="${CSS.escape(value)}"]`).join("");
SidePanel.phone = matchMedia("(max-width: 719px), (pointer: coarse) and (max-width: 1100px)");
customElements.define("side-panel", SidePanel);
/* 面板的內容。title、label、欄位名稱與 HTML 都是已經跳脫過的。
   trail：路徑 [[名稱, 屬性]…]，沒有屬性＝只是字｜marks：狀況的字（stateWord）｜acts：按鈕，第一顆是主要的｜notes：[一句說明…]｜facts：[[名稱, 值]…]｜sections：sectionHTML 的結果｜cls：.pc 另外的 class */
const panelHTML = ({ trail = [], title, marks = "", acts = "", notes = [], facts = [], sections = "", cls = "" }) => {
  const path = trail.map(([name, attrs]) => attrs ? `<button type="button" class="up" ${attrs}>${name}</button>` : `<span class="up">${name}</span>`).join("<i>/</i>"), rows = facts.filter(Boolean);
  return `<header><div>${path && `<span class="trl">${path}</span>`}<h2 class="h2" tabindex="-1">${title}</h2>${marks && `<span class="sts">${marks}</span>`}</div><button type="button" class="v-ib" data-tm-close aria-label="${t("common.close")}">${ic("close")}</button></header>
    <div class="pc${cls && " " + cls}">${acts && `<div class="pa">${acts}</div>`}${notes.filter(Boolean).map(note => `<p class="okn">${note}</p>`).join("")}${rows.length ? `<dl class="fcts">${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>` : ""}${sections}</div>`;
};
