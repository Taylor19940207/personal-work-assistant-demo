/* 第二版各頁共用的小零件（design/v2/DESIGN-SYSTEM-v2.md 第 5、6 節）。樣子在 pages.css。
   狀況：六種記號＋字。記號一律是圖示，不用樣式畫；同一種狀況在每一頁都從這裡來。
   kind 是程式用的名字：late 逾期、issue 問題、today 今天、check 核對、confirm 確認完成、supply 補件、waiting 等對方、done 完成。 */
const stateKinds = { late: ["urgent", "late"], issue: ["urgent", "issue"], today: ["attention", "today"], check: ["attention", "check"], confirm: ["attention", "check"], supply: ["attention", "fix"], waiting: ["waiting", "wait"], done: ["done", "done"] };
const stateTier = kind => stateKinds[kind]?.[0] || "normal";
const stateIcon = kind => stateKinds[kind] ? ic(stateKinds[kind][1], "sg") : "";
/* words 是 HTML（數字用 <b>）；name 是另外的 class；attrs 是其他屬性。 */
const stateTag = (kind, words, name = "state", attrs = "") => `<span class="${name} v-tg" data-tier="${stateTier(kind)}"${kind ? ` data-kind="${kind}"` : ""}${attrs}>${stateIcon(kind)}<span>${words}</span></span>`;
/* 在等的人：「等小林」。英文只寫名字，前面有空心圓。 */
const waitWords = (...names) => t("state.waitFor", { names: [...new Set(names.filter(Boolean))].join(t("list.comma")) || t("row.other") });
const statusWord = status => t("status." + (["doing", "review", "done", "cancelled"].includes(status) ? status : "queue"));
