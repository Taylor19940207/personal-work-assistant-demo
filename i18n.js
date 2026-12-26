/* 介面文字。每一種語言一個檔（lang/*.js），同一組鍵；程式裡只寫鍵，不寫字。
   t("nav.mine")                    純文字
   t("data.export.sub", { cases })  {cases} 帶入參數；數字照語言的寫法
   tx("…", {…})                     結果是 HTML：句子裡的 <b> 保留，參數先跳脫
   單複數寫在句子裡：{cases|case|cases}＝一個用前面、其他用後面。整句一起翻，不把字接起來。
   日期、相對日期由 Intl 產生：day()、when()、overdue()。使用者填的內容（案件名、人名）不翻。
   設定值在這台裝置：system（跟隨系統）、zh-Hant、ja、en。沒有選過時是中文：其他頁面的文字還沒抽出來，先不讓畫面自己變成兩種語言。
   換語言時送出 "languagechange-app"，各區塊自己重畫，不用重新載入。 */
const i18n = (() => {
  const languages = ["zh-Hant", "ja", "en"], base = "zh-Hant", tables = {};
  const locales = { "zh-Hant": "zh-TW", ja: "ja-JP", en: "en-US" };
  const match = tag => /^zh\b/i.test(tag) ? "zh-Hant" : languages.find(name => name.split("-")[0] === String(tag).slice(0, 2).toLowerCase());
  const resolve = choice => languages.includes(choice) ? choice : choice === "system" ? (navigator.languages || [navigator.language]).map(match).find(Boolean) || "en" : base;
  const chosen = () => { try { return JSON.parse(localStorage.getItem("personal-assistant-device-v1"))?.language; } catch { return undefined; } };
  let lang = resolve(chosen()), plural, number;
  function use(next) { lang = next; plural = new Intl.PluralRules(locales[lang]); number = new Intl.NumberFormat(locales[lang]); }
  use(lang);
  const text = key => {
    const found = tables[lang]?.[key] ?? tables[base]?.[key];
    if (found === undefined) { console.error("No such text: " + key); return key; }
    return found;
  };
  const escape = value => String(value).replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[c]);
  const fill = (key, params, safe) => text(key).replace(/\{(\w+)(?:\|([^|{}]*)\|([^{}]*))?\}/g, (whole, name, one, other) => {
    const value = params[name];
    if (one !== undefined) return plural.select(Number(value)) === "one" ? one : other;
    if (value === undefined) { console.error(`No value for ${whole} in ${key}`); return ""; }
    return typeof value === "number" ? number.format(value) : safe(value);
  });
  const t = (key, params = {}) => fill(key, params, String), tx = (key, params = {}) => fill(key, params, escape);

  // ---- 日期
  const format = (date, options) => new Intl.DateTimeFormat(locales[lang], options).format(date);
  const asDate = value => value instanceof Date ? value : /^\d{4}-\d\d-\d\d$/.test(value) ? new Date(...value.split("-").map((n, i) => n - (i === 1))) : new Date(value);
  const daysFrom = date => { const now = new Date(); return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000); };
  const first = words => words.charAt(0).toLocaleUpperCase(locales[lang]) + words.slice(1);
  // 月日；不是今年才寫年。
  const calendar = value => { const date = asDate(value); return format(date, { month: "2-digit", day: "2-digit", ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }); };
  // 昨天、今天、明天、後天、N 天後（到 7），其餘寫月日：和 app.js 的 dayLabel 同一條規則。
  function day(value) {
    const date = asDate(value), days = daysFrom(date);
    return days < -1 || days > 7 ? calendar(date) : first(new Intl.RelativeTimeFormat(locales[lang], { numeric: "auto" }).format(days, "day"));
  }
  const clock = value => format(asDate(value), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const when = value => t("date.when", { day: day(value), time: clock(value) });
  const stamp = value => t("date.when", { day: calendar(value), time: clock(value) });
  const overdue = days => t("date.overdue", { n: Math.abs(days) });

  // ---- 給人看的錯誤：訊息照現在的語言，並記得它是我們自己寫的（userMessage 才不會把它當成瀏覽器的錯誤丟掉）。
  const error = (key, params = {}) => Object.assign(new Error(t(key, params)), { said: key });

  // ---- 已經存下的紀錄。資料裡的紀錄一律是中文（舊資料也讀得到），只有我們自己寫的開頭與地名在顯示時換成目前語言；案件名、檔名原樣。
  const recordWords = [ // i18n-data
    ["新增案件：", "record.added"], ["覆蓋案件：", "record.replaced"], ["拿掉案件：", "record.removed"], ["回到還原前的內容：", "record.back"], ["回到整併前的內容：", "record.merged"], // i18n-data
    ["放回案件：", "record.returned"], ["放回已刪除的案件：", "record.returnedDeleted"], ["之後新增、沒有變動：", "record.stay"] // i18n-data
  ];
  const recordWhole = { 還原備份: "record.restore", 還原到子任務整併前: "record.restoreMerge", 只有文件: "record.docsOnly", "還原前的資料讀不出來，已另存": "record.unreadableKept", 沒有拿掉案件: "record.nothingRemoved", 還原當時沒有留下紀錄: "record.noRecord", 設定: "nav.settings", 管理案件: "head.manage" }; // i18n-data
  function record(stored) {
    if (lang === base) return stored;
    return stored.split("；").map(part => { // i18n-data
      if (recordWhole[part]) return t(recordWhole[part]);
      const docs = part.match(/^拿掉 (\d+) 份文件$/), kept = part.match(/^(.+) 另存(的一份)?（(?:約 )?([\d,]+) (千)?字）$/); // i18n-data
      if (docs) return t("record.docsRemoved", { n: Number(docs[1]) });
      if (kept) return t("record.raw", { when: kept[1], size: t(kept[4] ? "raw.sizeK" : "raw.size", { n: Number(kept[3].replace(/,/g, "")) }) });
      const known = recordWords.find(([words]) => part.startsWith(words));
      return known ? t(known[1], { names: part.slice(known[0].length).split("、").join(t("list.comma")) }) : part; // i18n-data
    }).join(t("list.semicolon"));
  }

  function refresh() {
    const next = resolve(chosen());
    if (next === lang) return;
    use(next); document.documentElement.lang = lang;
    dispatchEvent(new Event("languagechange-app"));
  }
  document.documentElement.lang = lang;
  addEventListener("appsettings", refresh); addEventListener("storage", refresh); addEventListener("languagechange", refresh);
  return { add: (name, table) => { tables[name] = { ...tables[name], ...table }; }, t, tx, day, when, stamp, calendar, clock, overdue, error, record, resolve, languages, tables, get lang() { return lang; } };
})();
const { t, tx } = i18n;
/* 靜態 HTML 裡的字：data-t="鍵"，屬性用 data-t-label（aria-label）、data-t-title。 */
function translatePage(root = document) {
  for (const el of root.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll("[data-t-label]")) el.setAttribute("aria-label", t(el.dataset.tLabel));
}
addEventListener("languagechange-app", () => translatePage());
