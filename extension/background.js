// Loads the organization policy, keeps per-tab badges, and records read activity.
let st = null;
let activity = {};
let flushTimer = null;

function hostOf(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname : ""; }
  catch { return ""; }
}

function refreshBadge(tab) {
  if (!st || !tab || tab.id == null) return;
  const h = hostOf(tab.url);
  const on = !!h && !st.paused && !!Sites.matchFor(h, Sites.effective(st));
  browser.browserAction.setBadgeText({ tabId: tab.id, text: on ? "ON" : "" });
  browser.browserAction.setBadgeBackgroundColor({ tabId: tab.id, color: "#2e7d32" });
}

async function refreshAll() {
  st = await Sites.get();
  for (const tab of await browser.tabs.query({})) refreshBadge(tab);
}

// Enterprise policy (policies.json, Group Policy/Intune, registry or macOS profile:
// 3rdparty → Extensions → <this add-on's ID>).
// Registry and ADMX deliver true/false as 1/0 and lists as arrays of numbered values,
// so values are normalized here.
function policyBool(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v === "string") return !/^(false|0|no|off)$/i.test(v.trim());
  return !!v;
}
function policyList(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") return Object.values(v);        // {"1": "...", "2": "..."}
  if (typeof v === "string") return v.split(/[\s,;]+/);           // "a.com, *.b.com"
  return [];
}

async function loadPolicy() {
  let m = {};
  try { m = (await browser.storage.managed.get()) || {}; } catch { m = {}; }
  const policy = {
    trustedSites: [...new Set(policyList(m.trustedSites).map(Sites.parsePattern).filter(Boolean))],
    allowUserSites: policyBool(m.allowUserSites, true),
    allowPause: policyBool(m.allowPause, true),
    managed: Object.keys(m).length > 0
  };
  await browser.storage.local.set({ policy });
}

async function start() {
  await loadPolicy();
  activity = (await browser.storage.local.get("activity")).activity || {};
  await refreshAll();
}
start();

browser.storage.onChanged.addListener((c, area) => {
  if (area !== "local") return;
  if (c.activity) {
    const nv = c.activity.newValue || {};
    if (!Object.keys(nv).length) {            // cleared in settings
      activity = {};
      clearTimeout(flushTimer);
      flushTimer = null;
    } else if (!flushTimer) {
      activity = nv;
    }
  }
  refreshAll();
});
browser.tabs.onUpdated.addListener((id, info, tab) => { if (info.url || info.status) refreshBadge(tab); });
browser.tabs.onActivated.addListener(({ tabId }) => browser.tabs.get(tabId).then(refreshBadge));

// Activity: time and count only, never clipboard contents, never from private windows.
// Saved at most every 3 seconds.
browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type !== "read" || !sender.url) return;
  if (sender.tab && sender.tab.incognito) return; // never record activity from private windows
  const host = hostOf(sender.url);
  if (!host) return;
  const a = activity[host] || { count: 0, last: 0 };
  a.count += 1;
  a.last = Date.now();
  activity[host] = a;
  if (!flushTimer) {
    flushTimer = setTimeout(async () => {
      await browser.storage.local.set({ activity });
      flushTimer = null;
    }, 3000);
  }
});
