/* 開始。其他檔案載入時只定義、只接事件，不畫畫面、不讀網址；到這裡每一部分都在了，才照網址畫第一次。
   先畫再定義的話，網址停在哪一頁就決定會不會用到還沒載入的東西：重新整理有子任務的任務頁曾經因此整個停住。 */
(() => {
  for (const part of ["settingsWindow", "documentModel", "documentUI", "workspaceManager", "deliveryModel", "mobileWorkspace", "interfaceMotion"]) if (!window[part]) throw new Error(`${part} did not load`);
  if (!workspaceLoadError) saveWorkspaceData(); // what older data was brought up to. Unreadable data is left alone; the notice says so
  routeFromLocation(); // the page of the address, with 文件庫 or 設定 over it
  syncTopCounts();
  appFrame.classList.remove("is-booting"); document.querySelector("#boot-note")?.remove(); // until here index.html says what is going on
  syncLayers(); // an extra history entry left from before the reload is kept for 設定, and given up otherwise
  interfaceMotion.begin(); // the first picture is there: its opening, once in this use
})();
