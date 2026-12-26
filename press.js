/* 一次按只算一次。全站只有這一份，在所有其他檔案之前載入，所以在事件一進來的地方（window，捕捉階段）就決定。
   規則：一次按下（滑鼠、觸控、Enter、空白鍵）讓畫面換了東西之後，短時間內同一個位置或同一個鍵的下一次按，是給前一個畫面的，不算，不管落在哪裡。
   「換了東西」不由各個按鈕自己說，而是比較按下前後的樣子（look）：開著哪些視窗、選單、側面板，在哪一頁、哪個案件、哪項任務，存了幾次。
   所以新的按鈕、表單、選單、頁面不用另外接。按住不放（重複的 keydown）永遠只算第一下。
   換個位置、按過別的鍵，或畫面沒有換東西（展開、收合、下一週），照常算。只看人真的按的（isTrusted），程式自己呼叫的 click() 不受影響。 */
const onePress = (() => {
  const gap = 700, tooSoon = 300; // 兩下之間；新東西出來之後，人還來不及看到它
  const near = { mouse: 14, pen: 24, touch: 32 };
  let first = null, dropped = false, droppedKey = "";
  const name = el => [el.id, el.className, el.querySelector("h1, h2")?.textContent, el.querySelectorAll("form").length].join("~");
  function look() {
    const ui = typeof uiState === "undefined" ? {} : uiState, at = typeof uiState === "undefined" ? "" : [ui.surface, ui.view, ui.preferredView, ui.projectId, ui.projectTab, ui.focusRecordId, ui.focusProjectId, ui.selectedNodeId].join("~");
    const saved = typeof workspaceRevision === "undefined" ? 0 : workspaceRevision, panel = document.querySelector("#node-inspector.is-open"), menu = document.querySelector(".d-row-pop:not([hidden]) [role=menu]"), library = document.querySelector(".docs-library");
    return JSON.stringify([at, saved, [...document.querySelectorAll("dialog[open]")].map(name), panel?.dataset.panel ?? "", Boolean(panel), menu ? menu.getAttribute("aria-label") + menu.childElementCount : "", library?.className || "", window.settingsWindow?.address?.() || "", window.mobileWorkspace?.presentation?.() || ""]);
  }
  // 按了會捲到別處的（「我在跟進 2」）也是換了東西；用手指捲的不是按，所以只在真的成為一次點按之後才算。
  const scrolled = () => [scrollY, ...["#list-view", "#project-room-content"].map(name => document.querySelector(name)?.scrollTop || 0)].map(Math.round).join();
  const moved = () => look() !== first.look || first.pressed && scrolled() !== first.scroll;
  const stop = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  const pressable = el => el?.matches?.("button, a, summary, select, input:is([type=checkbox], [type=radio], [type=button], [type=submit], [type=file]), [role=button], [role^=menuitem], [role=tab], [role=option], [role=treeitem], [role=row]");
  // `at` is when the finger went down (event.timeStamp), not when a busy page came to hear of it.
  const again = event => (event.timeStamp - first.at < gap || first.seen && event.timeStamp - first.seen < tooSoon) && moved();
  function begin(event, press) {
    const mine = first = { ...press, at: event.timeStamp, look: look(), scroll: scrolled(), pressed: false, seen: 0 };
    // When what it opened can be seen: after the handlers are through and the page has been painted.
    const seen = () => requestAnimationFrame(() => setTimeout(() => { if (first === mine && !mine.seen && moved()) mine.seen = performance.now(); }));
    addEventListener(press.key ? "keyup" : "click", seen, { once: true }); seen();
  }
  const on = (type, run) => addEventListener(type, event => { if (event.isTrusted) run(event); }, { capture: true, passive: false });

  on("pointerdown", event => {
    if (!event.isPrimary) return;
    droppedKey = "";
    dropped = Boolean(first?.point && Math.hypot(first.x - event.clientX, first.y - event.clientY) <= (near[event.pointerType] || near.mouse) && again(event));
    if (dropped) { first.at = event.timeStamp; stop(event); } else begin(event, { point: true, x: event.clientX, y: event.clientY });
  });
  for (const type of ["mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "touchend"]) on(type, event => { if (dropped) stop(event); else if (type === "click" && first) first.pressed = true; });
  on("touchstart", event => { if (dropped) event.stopImmediatePropagation(); });
  on("keydown", event => {
    if (event.isComposing) return; // 輸入法還在選字
    const key = event.key;
    if (key !== "Enter" && key !== " ") { if (!["Shift", "Control", "Alt", "Meta"].includes(key)) first = null; droppedKey = ""; return; }
    dropped = false;
    if (event.repeat) {
      // 已經換了東西：連放開那一下也不算。還沒換（空白鍵要放開才算按下）：只擋重複，放開照常。頁面本身按住空白鍵捲動不受影響。
      if (droppedKey === key || first?.key === key && look() !== first.look) droppedKey = key; else if (!pressable(event.target)) return;
      return stop(event);
    }
    if (first?.key === key && again(event)) { first.at = event.timeStamp; droppedKey = key; return stop(event); }
    droppedKey = ""; begin(event, { key });
  });
  for (const type of ["keypress", "keyup"]) on(type, event => { if (droppedKey && event.key === droppedKey) { stop(event); if (type === "keyup") droppedKey = ""; } });
  return { look };
})();
