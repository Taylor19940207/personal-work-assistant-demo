/* 選檔案：全站同一種。fileField({ label, name, multiple, folder }) 給表單用；一列「選擇檔案」按鈕，下面是選到的檔名，每一個都可以移除。
   原生的 <input type="file"> 還在，透明地鋪滿那一列：鍵盤、拖放（含資料夾）、FormData 都照舊。檔案一變就送出 change，和原生的一樣。 */
// i18n:start
let fileFieldCount = 0;
function fileField({ label, name, multiple = false, folder = false }) {
  const id = `file-field-${++fileFieldCount}`;
  return `<div class="v-file" data-file-field><label for="${id}">${label}</label><div class="v-file-row"><span class="v-btn" aria-hidden="true">${ic("import")}<span data-file-choose>${t(folder ? "file.chooseFolder" : "file.choose")}</span></span><span class="v-file-hint" data-file-hint>${t(folder ? "file.noneFolder" : "file.none")}</span><input id="${id}" type="file" name="${name}"${multiple || folder ? " multiple" : ""}${folder ? " webkitdirectory" : ""}></div><ul class="v-file-list" aria-live="polite"></ul></div>`;
}
(() => {
  const chosen = new WeakMap(); // what the field held before: choosing again adds to it, as the list below suggests
  const same = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified && a.webkitRelativePath === b.webkitRelativePath;
  const size = bytes => bytes < 1024 ? t("file.bytes", { n: bytes }) : bytes < 1048576 ? t("file.kilobytes", { n: Math.round(bytes / 1024) }) : t("file.megabytes", { n: (bytes / 1048576).toFixed(1) });
  const hold = (input, files) => { const box = new DataTransfer(); files.forEach(file => box.items.add(file)); input.files = box.files; };
  function draw(input) {
    const field = input.closest("[data-file-field]"), files = [...input.files], folder = input.webkitdirectory;
    chosen.set(input, files);
    field.querySelector("[data-file-choose]").textContent = t(folder ? "file.chooseFolder" : files.length ? input.multiple ? "file.more" : "file.other" : "file.choose");
    field.querySelector("[data-file-hint]").textContent = files.length ? t("file.count", { n: files.length }) : t(folder ? "file.noneFolder" : "file.none");
    field.querySelector("ul").innerHTML = files.map((file, index) => { const name = escapeHTML(file.webkitRelativePath || file.name); return `<li><span title="${name}">${name}</span><small>${size(file.size)}</small><button type="button" class="v-ib" data-file-remove="${index}" aria-label="${t("file.remove", { name })}">${ic("close", "sm")}</button></li>`; }).join("");
  }
  let removing = false;
  document.addEventListener("change", event => {
    const input = event.target; if (input.type !== "file" || !input.closest("[data-file-field]")) return;
    const before = chosen.get(input) || [], now = [...input.files];
    if (!removing && !now.length && before.length) hold(input, before); // the window was closed without choosing
    else if (!removing && input.multiple && before.length) hold(input, [...before.filter(file => !now.some(other => same(file, other))), ...now]);
    draw(input);
  }, true); // before what the form itself does with the files
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-file-remove]"); if (!button) return;
    const field = button.closest("[data-file-field]"), input = field.querySelector("input"), index = Number(button.dataset.fileRemove);
    hold(input, [...input.files].filter((file, at) => at !== index)); removing = true; input.dispatchEvent(new Event("change", { bubbles: true })); removing = false;
    (field.querySelectorAll("[data-file-remove]")[Math.min(index, input.files.length - 1)] || input).focus();
  });
  for (const type of ["dragenter", "dragover", "dragleave", "drop"]) document.addEventListener(type, event => event.target.closest?.(".v-file-row")?.classList.toggle("is-over", type.startsWith("drago") || type === "dragenter"));
})();
// i18n:end
