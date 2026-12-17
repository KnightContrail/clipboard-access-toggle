const $ = id => document.getElementById(id);
const siteEl = $("site"), filterEl = $("filter");
let host = "", wild = "";

function show(view) {
  $("mainView").hidden = view !== "main";
  $("siteDialog").hidden = view !== "site";
  if (view === "site") $("siteYes").focus();
}

async function render() {
  const st = await Sites.get();
  const entries = Sites.effective(st);
  const match = host ? Sites.matchFor(host, entries) : null;

  siteEl.checked = !!match;
  siteEl.disabled = !host || (match && (match.managed || match.pattern !== host)) || (!match && !st.policy.allowUserSites);
  $("pausedBar").hidden = !st.paused;
  $("pauseBtn").hidden = !st.policy.allowPause || st.paused;

  let status = "", icon = "";
  if (host) {
    if (st.paused && match) [status, icon] = ["Paused. Firefox’s normal paste prompt applies", "i-paused"];
    else if (match && match.managed) [status, icon] = ["Trusted by your organization", "i-managed"];
    else if (match && match.pattern !== host) [status, icon] = [`Trusted through ${match.pattern}. Change it in Settings`, "i-trusted"];
    else if (match) [status, icon] = ["Trusted. Reload the page after changing this", "i-trusted"];
    else if (!st.policy.allowUserSites) [status, icon] = ["Your organization manages trusted sites", "i-managed"];
    else [status, icon] = ["Not trusted. Firefox’s normal paste prompt applies", "i-untrusted"];
  }
  $("status").textContent = status;
  $("statusIcon").className = "sym " + icon;
  $("statusRow").hidden = !status;
  $("activity").textContent = match ? Sites.activityText(Sites.activityFor(host, st.activity)) : "";
  $("activityRow").hidden = !match;

  $("count").textContent = entries.length;
  $("filterWrap").hidden = entries.length <= 5;
  Sites.renderList($("list"), entries, {
    filter: filterEl.value,
    onRemove: async p => {
      const undo = await Sites.remove(p);
      render();
      Toast.show(`${p} was removed`, async () => { await undo(); render(); });
    }
  });
}

async function init() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  try { const u = new URL(tab.url); host = /^https?:$/.test(u.protocol) ? u.hostname : ""; }
  catch { host = ""; }
  $("host").textContent = host || "Not available on this page";
  wild = host ? Sites.wildcardFor(host) : "";
  await render();
  show("main");
}

siteEl.addEventListener("change", async () => {
  if (siteEl.checked) {
    // Trusting a site lets it read the clipboard right away, so it's confirmed first.
    siteEl.checked = false;
    const st = await Sites.get();
    $("risk").hidden = st.riskAccepted;
    $("riskShort").hidden = !st.riskAccepted;
    $("scopeHost").textContent = host;
    $("scopeWild").textContent = wild;
    $("scopeWildRow").hidden = !wild;
    document.querySelector('input[name=scope][value=host]').checked = true;
    show("site");
  } else {
    const undo = await Sites.remove(host);
    render();
    Toast.show(`${host} is no longer trusted`, async () => { await undo(); render(); });
  }
});
$("siteYes").addEventListener("click", async () => {
  const scope = document.querySelector("input[name=scope]:checked").value;
  const pattern = scope === "wild" && wild ? wild : host;
  const undo = await Sites.add(pattern);
  await render();
  show("main");
  Toast.show(`${pattern} is now trusted`, async () => { await undo(); render(); });
});
$("siteNo").addEventListener("click", () => show("main"));
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("siteDialog").hidden) { e.preventDefault(); show("main"); } });

$("pauseBtn").addEventListener("click", async () => {
  await browser.storage.local.set({ paused: true });
  render();
});
$("resumeBtn").addEventListener("click", async () => {
  await browser.storage.local.set({ paused: false });
  render();
});
filterEl.addEventListener("input", render);
$("openSettings").addEventListener("click", () => {
  browser.runtime.openOptionsPage();
  window.close();
});

init();
