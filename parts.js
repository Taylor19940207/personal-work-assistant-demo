/* 第二版各頁共用的小零件（design/v2/DESIGN-SYSTEM-v2.md 第 5、6 節）。樣子在 pages.css。
   狀況：六種記號＋字。記號一律是圖示，不用樣式畫；同一種狀況在每一頁都從這裡來。
   kind 是程式用的名字：late 逾期、issue 問題、today 今天、check 核對、confirm 確認完成、supply 補件、waiting 等對方、done 完成。 */
const stateKinds = { late: ["urgent", "late"], issue: ["urgent", "issue"], today: ["attention", "today"], check: ["attention", "check"], confirm: ["attention", "check"], supply: ["attention", "fix"], waiting: ["waiting", "wait"], done: ["done", "done"] };
const stateTier = kind => stateKinds[kind]?.[0] || "normal";
const stateIcon = kind => stateKinds[kind] ? ic(stateKinds[kind][1], "sg") : "";
/* ==== 視覺語言第三版（design/v3/LANGUAGE.md）。樣子全在 lang.css；這些函式都回傳 HTML 字串，words／facts 等參數是「已經跳脫過」的 HTML，name／title／label 是純文字。
   kind 除了上面八種，還可以是任務自己的狀態：doing 進行中、queue 未開始、review 待核對、cancelled 已取消。 */
const partText = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/* kind → 顏色的 class（k-late…）。放在列、點、字、線都可以，--k 就是那個顏色。 */
const stateLook = kind => "k-" + ({ confirm: "check", review: "check", supply: "fix", waiting: "wait", cancelled: "cancel" }[kind] || kind || "queue");
const dotIcon = kind => stateKinds[kind]?.[1] || { review: "check", cancelled: "minus" }[kind] || "doing";
/* 點：完整任務的六種記號；進行中與未開始是小點。label 給讀螢幕的人（例如「進行中」）；旁邊已經有字就不用給。big：18（一頁最要緊的那一件） */
const stateDot = (kind, { label = "", big = false } = {}) => `<span class="pt ${stateLook(kind)}${big ? " lg" : ""}"${label ? ` role="img" aria-label="${partText(label)}"` : ' aria-hidden="true"'}>${ic(dotIcon(kind))}</span>`;
/* 狀況的字：接在名稱後面，前面沒有記號（點已經說了）。進行中、未開始、已完成不寫，回傳空字串。mark：旁邊沒有點時才加 12 的記號（第二種狀況、統計） */
const stateWord = (kind, words, { mark = false, name = "", attrs = "", title = "" } = {}) => ["doing", "queue", "done", ""].includes(kind || "") && !mark ? "" : `<span class="st ${stateLook(kind)}${name ? " " + name : ""}" data-kind="${kind}" data-tier="${stateTier(kind)}"${title ? ` title="${partText(title)}"` : ""}${attrs}>${mark ? ic(dotIcon(kind), "sg") : ""}<span>${words}</span></span>`;
/* 一列任務。全站只有這一種。
   kind 狀況（列的顏色、點）｜lv 縮排第幾層｜attrs 列的屬性｜cls 列的 class｜style 列的其他樣式
   fold 開合鈕 HTML（class 要有 fd；沒有子任務就不給）｜dot 點或勾選框 HTML（不給＝照 kind 畫）
   name 名稱｜open 名稱那顆鈕的屬性（整列都按得到）｜tip 滑過整列看到的全文
   words 狀況的字 HTML（stateWord，可以兩個，第二個 mark:true）｜facts 次要字｜act 一顆動作 HTML（class 加 act）｜date 右緣的日期（純文字，不要寫逾期）｜more 更多鈕 HTML（class 加 ib）｜extra 接在日期前的其他 HTML */
const taskRow = ({ kind = "queue", lv = 0, attrs = "", cls = "", style = "", fold = "", dot = "", name = "", open = "", tip = "", words = "", facts = "", act = "", date = "", more = "", extra = "" }) =>
  `<div class="tr ${stateLook(kind)}${cls ? " " + cls : ""}" style="--lv:${lv}${style ? ";" + style : ""}" ${attrs}>${fold || '<span class="fd" aria-hidden="true"></span>'}${dot || stateDot(kind)}<button type="button" class="nm d-work-link" title="${partText(tip || name)}" ${open}><strong>${partText(name)}</strong></button>${words}<small class="fx">${facts}</small>${extra}${act}<span class="du">${partText(date)}</span>${more || '<span class="ib-0" aria-hidden="true"></span>'}</div>`;
/* 倒數。figure 是「<b>7</b> 天後」這樣的 HTML；note 是下面的日期；tone：late 紅、today 黃；xl 一頁最要緊的一個 */
const countHTML = (figure, note = "", { tone = "", xl = false } = {}) => `<span class="cd0${tone === "late" ? " u" : tone === "today" ? " a" : ""}${xl ? " xl" : ""}"><span>${figure}</span>${note ? `<small>${note}</small>` : ""}</span>`;
/* 分段：標題＋件數＋右側動作＋一條細線。沒有內容就不要出現，改給 addKey */
const sectionHTML = (title, body, { n = "", actions = "", note = "", cls = "", attrs = "", level = 3 } = {}) => `<section class="sec${cls ? " " + cls : ""}"${attrs ? " " + attrs : ""}><header><h${level}>${title}</h${level}>${n === "" ? "" : `<i>${n}</i>`}${note ? `<small>${note}</small>` : ""}${actions ? `<span class="rt0">${actions}</span>` : ""}</header>${body}</section>`;
/* 空的東西的入口：文字鍵，排在 <div class="adds"> 裡。attrs 是按下去做什麼（data-delivery-action…） */
const addKey = (label, attrs = "", icon = "plus") => `<button type="button" class="ad" ${attrs}>${ic(icon)}${label}</button>`;
/* 兩行的一件：點｜名稱 狀況｜下面一行說明。整塊是一顆鈕 */
const twoLine = ({ kind = "queue", name = "", words = "", note = "", attrs = "", cls = "" }) => `<button type="button" class="fw ${stateLook(kind)}${cls ? " " + cls : ""}" ${attrs}>${stateDot(kind)}<span class="a"><strong title="${partText(name)}">${partText(name)}</strong>${words}</span><small>${note}</small></button>`;

/* 記號＋字（統計、首頁）：沒有底色。words 是 HTML（數字用 <b>）；name 是另外的 class；attrs 是其他屬性。 */
const stateTag = (kind, words, name = "state", attrs = "") => `<span class="${name} v-tg ${stateLook(kind)}" data-tier="${stateTier(kind)}"${kind ? ` data-kind="${kind}"` : ""}${attrs}>${stateIcon(kind)}<span>${words}</span></span>`;
/* 在等的人：「等小林」。英文只寫名字，前面有空心圓。 */
const waitWords = (...names) => t("state.waitFor", { names: [...new Set(names.filter(Boolean))].join(t("list.comma")) || t("row.other") });
const statusWord = status => t("status." + (["doing", "review", "done", "cancelled"].includes(status) ? status : "queue"));
