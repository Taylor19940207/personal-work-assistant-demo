/* Presentation only: no deferred mutations, duplicate DOM, or pointer locks. */
(() => {
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const easing = "cubic-bezier(.22,.7,.24,1)";
  const running = new Set();
  const slots = new WeakMap();
  const visible = element => element?.isConnected && element.getClientRects().length > 0;
  function animate(element, frames, duration = 180) {
    if (!visible(element) || preference.matches || !element.animate) return;
    slots.get(element)?.cancel();
    const animation = element.animate(frames, { duration, easing });
    slots.set(element, animation); running.add(animation);
    const cleanup = () => { running.delete(animation); if (slots.get(element) === animation) slots.delete(element); };
    animation.addEventListener("finish", cleanup, { once: true });
    animation.addEventListener("cancel", cleanup, { once: true });
    return animation;
  }
  function enter(element, direction = 0) {
    if (appFrame.classList.contains("is-booting")) return; // the first picture simply stands there
    if (matchMedia("(pointer: coarse)").matches) {
      animate(element, [{ opacity: .45 }, { opacity: 1 }]);
      return;
    }
    animate(element, [
      { opacity: .45, translate: direction ? `${direction * 8}px 0` : "0 6px" },
      { opacity: 1, translate: "0 0" }
    ]);
  }
  function captureRows(surface, selector = "[data-work-row]") {
    if (preference.matches || !visible(surface)) return null;
    return new Map([...surface.querySelectorAll(selector)].map(row => [row.dataset.workRow || row.dataset.taskId, row.getBoundingClientRect()]));
  }
  function settleRows(surface, before, selector = "[data-work-row]") {
    if (!before || !visible(surface)) return;
    for (const row of surface.querySelectorAll(selector)) {
      const old = before.get(row.dataset.workRow || row.dataset.taskId), rect = row.getBoundingClientRect();
      if (!old) { enter(row); continue; }
      const x = (old.left - rect.left) / appLayoutScale(), y = (old.top - rect.top) / appLayoutScale();
      if (Math.abs(x) + Math.abs(y) > .5) animate(row, [{ translate: `${x}px ${y}px` }, { translate: "0 0" }], 200);
    }
  }
  window.interfaceMotion = { enter, captureRows, settleRows };

  // Navigate between contexts, but never replay an entrance on a save/re-render.
  const roomKey = () => `${uiState.projectId}/${uiState.projectTab}/${uiState.projectTab === "board" ? uiState.focusRecordId || "" : ""}`;
  let lastRoom = uiState.surface === "project" ? roomKey() : "";
  let lastTab = uiState.projectTab;
  const tabs = ["overview", "timeline", "board", "records", "files", "activity"];
  const renderRoom = renderProjectRoom;
  renderProjectRoom = function(...args) {
    const key = roomKey(), previousTab = lastTab;
    const cards = lastRoom === key ? captureRows(projectRoomContent, ".d-board-card") : null;
    const result = renderRoom(...args);
    if (lastRoom !== key) enter(projectRoomContent.firstElementChild, Math.sign(tabs.indexOf(uiState.projectTab) - tabs.indexOf(previousTab)));
    else settleRows(projectRoomContent, cards, ".d-board-card");
    lastRoom = key; lastTab = uiState.projectTab;
    return result;
  };
  const portfolio = showPortfolioSurface;
  showPortfolioSurface = function(...args) {
    const result = portfolio(...args); lastRoom = "";
    enter(mapView.hidden ? mobileOverview.hidden ? listView : mobileOverview : mapView);
    return result;
  };
  const view = setView;
  setView = function(...args) {
    const before = [mapView.hidden, mobileOverview.hidden, listView.hidden].join();
    const result = view(...args);
    if (uiState.surface !== "project" && before !== [mapView.hidden, mobileOverview.hidden, listView.hidden].join()) {
      enter(mapView.hidden ? mobileOverview.hidden ? listView : mobileOverview : mapView);
    }
    return result;
  };
  // Switching documents is a contextual change; typing/searching is not.
  document.addEventListener("click", event => {
    const action = event.target.closest("[data-doc-action]")?.dataset.docAction;
    if (action === "select") enter(document.querySelector(".docs-detail"), 1);
    if (action === "list") enter(document.querySelector(".docs-browser"), -1);
  });
  preference.addEventListener("change", () => {
    if (!preference.matches) return;
    running.forEach(animation => animation.cancel());
  });
})();
