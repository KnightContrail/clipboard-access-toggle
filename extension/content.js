// Runs in every page and frame. Only acts when this site is trusted and access isn't paused.
(() => {
  const host = location.hostname;
  let active = false;

  function matches(h, pattern) {
    if (pattern.startsWith("*.")) { const base = pattern.slice(2); return h === base || h.endsWith("." + base); }
    return h === pattern;
  }

  function update(s) {
    const policy = Object.assign({ trustedSites: [], allowUserSites: true, allowPause: true }, s.policy || {});
    const list = [...policy.trustedSites, ...(policy.allowUserSites ? (s.sites || []) : [])];
    const paused = !!s.paused && policy.allowPause;
    active = !paused && list.some(p => matches(host, p));
  }
  const load = () => browser.storage.local.get(["paused", "sites", "policy"]).then(update);
  load();
  browser.storage.onChanged.addListener((c, area) => {
    if (area === "local" && (c.paused || c.sites || c.policy)) load();
  });

  // Logs that a read happened (time and count only, never the contents).
  const logRead = () => browser.runtime.sendMessage({ type: "read" }).catch(() => {});

  const page = window.wrappedJSObject;
  if (!page.navigator || !page.navigator.clipboard || !page.Clipboard) return;
  const pageClip = page.navigator.clipboard;
  const proto = page.Clipboard.prototype;
  const origReadText = proto.readText;
  const origRead = proto.read;

  exportFunction(function readText() {
    if (!active) return origReadText.call(pageClip);
    return new page.Promise(exportFunction((resolve, reject) => {
      navigator.clipboard.readText().then(
        t => { logRead(); resolve(t); },
        e => reject(new page.DOMException(String(e && e.message || e), "NotAllowedError")));
    }, window));
  }, pageClip, { defineAs: "readText" });

  if (origRead && page.ClipboardItem) {
    exportFunction(function read() {
      if (!active) return origRead.call(pageClip);
      return new page.Promise(exportFunction((resolve, reject) => {
        navigator.clipboard.readText().then(t => {
          logRead();
          const blob = new page.Blob(cloneInto([t], window), cloneInto({ type: "text/plain" }, window));
          const item = new page.ClipboardItem(cloneInto({ "text/plain": blob }, window, { wrapReflectors: true }));
          resolve(cloneInto([item], window, { wrapReflectors: true }));
        }, e => reject(new page.DOMException(String(e && e.message || e), "NotAllowedError")));
      }, window));
    }, pageClip, { defineAs: "read" });
  }
})();
