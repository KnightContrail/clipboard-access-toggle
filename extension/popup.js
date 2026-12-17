const $ = id => document.getElementById(id);
const siteEl = $("site"), pausedEl = $("paused"), filterEl = $("filter");
let host = "", wild = "";

function show(view) {
  $("mainView").hidden = view !== "main";
  $("siteDialog").hidden = view !== "site";
}

async function render() {
  const st = await Sites.get();
  const entries = Sites.effective(st);
  const match = host ? Sites.matchFor(host, entries) : null;

  siteEl.checked = !!match;
  siteEl.disabled = !host || (match && (match.managed || match.pattern !== host)) || (!match && !st.policy.allowUserSites);
  pausedEl.checked = st.paused;
  $("pauseRow").hidden = !st.policy.allowPause;

  let status = "";
  if (host) {
    if (st.paused) status = "Paused: no site can read the clipboard.";
    else if (match && match.managed) status = "Trusted by your organization.";
    else if (match && match.pattern !== host) status = `Trusted through ${match.pattern}. Change it in settings.`;
    else if (match) status = "Active on this site. Reload the page after trusting it.";
    else if (!st.policy.allowUserSites) status = "Your organization manages trusted sites.";
    else status = "Not trusted: Firefox's normal paste prompt applies.";
  }
  $("status").textContent = status;
  $("activity").textContent = match ? Sites.activityText(Sites.activityFor(host, st.activity)) : "";

  $("count").textContent = entries.length;
  filterEl.hidden = entries.length <= 5;
  Sites.renderList($("list"), entries, {
    filter: filterEl.value,
    onRemove: async p => { await Sites.remove(p); render(); }
  });
}

async function init() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  try { const u = new URL(tab.url); host = /^https?:$/.test(u.protocol) ? u.hostname : ""; }
  catch { host = ""; }
  $("host").textContent = host || "(not a web page)";
  wild = host ? Sites.wildcardFor(host) : "";
  await render();
  show("main");
}

siteEl.addEventListener("change", async () => {
  if (siteEl.checked) {
    siteEl.checked = false;
    const st = await Sites.get();
    $("risk").hidden = st.riskAccepted;
    $("scopeHost").textContent = host;
    $("scopeWild").textContent = wild;
    $("scopeWildRow").hidden = !wild;
    document.querySelector('input[name=scope][value=host]').checked = true;
    show("site");
  } else {
    await Sites.remove(host);
    render();
  }
});
$("siteYes").addEventListener("click", async () => {
  const scope = document.querySelector("input[name=scope]:checked").value;
  await Sites.add(scope === "wild" && wild ? wild : host);
  await render();
  show("main");
});
$("siteNo").addEventListener("click", () => show("main"));

pausedEl.addEventListener("change", async () => {
  await browser.storage.local.set({ paused: pausedEl.checked });
  render();
});
filterEl.addEventListener("input", render);
$("openSettings").addEventListener("click", e => {
  e.preventDefault();
  browser.runtime.openOptionsPage();
  window.close();
});

init();
