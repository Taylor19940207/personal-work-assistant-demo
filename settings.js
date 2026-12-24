/* Choices about the tool itself, kept apart from the work data. Two records, because they travel differently:
   person = follows the person to every device once there are accounts (theme, name); device = stays here (text size).
   applyAppearance (in the head of the page) reads the same records before the first paint. The settings page comes in a later batch. */
(() => {
  const themes = ["dark", "light", "system"], sizes = ["standard", "large"], focuses = [1, 2]; // how strongly 我的任務 puts its one focus forward: 1 restrained, 2 more tension. One of the two goes once the user has picked.
  const oneOf = (list, value) => list.includes(value) ? value : list[0];
  const records = {
    person: { key: "personal-assistant-person-v1", read: raw => ({ theme: oneOf(themes, raw.theme), displayName: typeof raw.displayName === "string" ? raw.displayName : "" }) },
    device: { key: "personal-assistant-device-v1", read: raw => ({ textSize: oneOf(sizes, raw.textSize), homeFocus: oneOf(focuses, raw.homeFocus) }) }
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
  // Whose name goes on a record (紀錄的「誰」): 我的名字, or 我 while there is none. Written into the record as it is at that moment, never changed afterwards.
  const me = () => get("person").displayName.trim() || "我";
  window.appSettings = { get, set, me };
  const asked = Number(new URLSearchParams(location.search).get("focus")); // ?focus=1 or ?focus=2: look at it, and keep it
  if (focuses.includes(asked) && asked !== get("device").homeFocus) set("device", { homeFocus: asked });
})();
