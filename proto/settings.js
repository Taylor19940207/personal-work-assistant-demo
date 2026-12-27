/* Choices about the tool itself, kept apart from the work data. Two records, because they travel differently:
   person = follows the person to every device once there are accounts (theme, name); device = stays here (text size, language, whether the side bar is folded; railPage is what an older version called it).
   applyAppearance (in the head of the page) reads the same records before the first paint. The window for them is settings-window.js. */
(() => {
  const themes = ["dark", "light", "system"], sizes = ["standard", "large"], languages = ["zh-Hant", "system", "ja", "en"], rails = ["", "open", "rail"], hints = ["", "seen"];
  const oneOf = (list, value) => list.includes(value) ? value : list[0];
  const none = {}, plain = value => value && typeof value === "object" && !Array.isArray(value) ? value : none; // folded: which cases of the list are folded, by id (true／false once pressed); map: what is folded and open on 拓樸圖
  const records = {
    person: { key: "personal-assistant-person-v1", read: raw => ({ theme: oneOf(themes, raw.theme), displayName: typeof raw.displayName === "string" ? raw.displayName : "" }) },
    device: { key: "personal-assistant-device-v1", read: raw => ({ textSize: oneOf(sizes, raw.textSize), language: oneOf(languages, raw.language), rail: oneOf(rails, raw.rail ?? raw.railPage), railHint: oneOf(hints, raw.railHint), folded: plain(raw.folded), map: plain(raw.map) }) }
  };
  const stored = key => {
    try { const value = JSON.parse(localStorage.getItem(key)); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
    catch { return {}; }
  };
  const get = who => records[who].read(stored(records[who].key));
  // Returns whether it was stored. Fields this version does not know are kept.
  function set(who, changes) {
    const { key, read } = records[who], known = read({});
    for (const [field, value] of Object.entries(changes)) if (!(field in known) || read({ [field]: value })[field] !== value) throw new Error(`Unknown setting: ${who}.${field}`);
    try { localStorage.setItem(key, JSON.stringify({ ...stored(key), ...changes, ...(who === "person" ? { updatedAt: new Date().toISOString() } : {}) })); }
    catch { return false; }
    applyAppearance();
    dispatchEvent(new Event("appsettings"));
    return true;
  }
  // Whose name goes on a record (紀錄的「誰」): 我的名字, or 我 while there is none (never the word of a language: the screen puts it in words). Written into the record as it is at that moment, never changed afterwards.
  const me = () => get("person").displayName.trim() || "我"; // i18n-data: kept the same in every language; the screen says 我／Me／自分
  window.appSettings = { get, set, me };
  // For a while 我的任務 came in two strengths and the choice was stored here. There is one now: the old value is taken out, the rest of the record stays.
  const { homeFocus, ...device } = stored(records.device.key);
  if (homeFocus !== undefined) try { localStorage.setItem(records.device.key, JSON.stringify(device)); } catch { /* it does no harm there */ }
})();
